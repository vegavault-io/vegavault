// Vega Vault research-search — UAP academic literature via OpenAlex.
//
// Contract (fcATLAS-era client):
//   GET /.netlify/functions/research-search?scope=national
//   -> { research: [{title,url,publication,authors,year,summary,tags,doi}] }
// Content is global regardless of scope (fcATLAS precedent — the scope param
// is accepted and ignored).
//
// Three parallel OpenAlex phrase queries (their search filter has no OR),
// merged, deduped by work id, ordered NEWEST FIRST by publication_date
// (relevance as tiebreak). The per-query fetch is also date-sorted so the
// pool holds the newest matching works, not the relevance top-50. The exact
// phrase filter is what keeps acronym collisions ("UFO-like nanoparticles")
// out — quoted title_and_abstract.search never matches them, so date
// ordering is safe where pure citation sorting once wasn't.
// Free, keyless; `mailto` puts us in OpenAlex's polite pool.
// Cache: Netlify Blobs, 14 days.

import { getStore } from "@netlify/blobs";

const CACHE_VERSION = "vv3";   // vv2 cached the relevance ordering
const CACHE_TTL_MS = 14 * 24 * 3600 * 1000;
const MAILTO = "team@vegavault.io";
const PHRASES = [
  "unidentified aerial phenomena",
  "unidentified anomalous phenomena",
  "unidentified flying objects",
];

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error(`${label} timed out after ${ms}ms`)), ms)),
  ]);
}

// OpenAlex ships abstracts as an inverted index; rebuild the text.
function abstractFromInverted(inv) {
  if (!inv) return "";
  const words = [];
  for (const [word, positions] of Object.entries(inv)) {
    for (const p of positions) words[p] = word;
  }
  const text = words.filter(Boolean).join(" ");
  return text.length > 300 ? text.slice(0, 297).replace(/\s+\S*$/, "") + "…" : text;
}

function mapWork(w) {
  const authorsArr = (w.authorships || []).map((a) => a.author && a.author.display_name).filter(Boolean);
  const authors = authorsArr.length > 3 ? authorsArr.slice(0, 3).join(", ") + " et al." : authorsArr.join(", ");
  const doi = w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//, "") : null;
  const url = w.doi || (w.primary_location && w.primary_location.landing_page_url) || w.id;
  const publication = (w.primary_location && w.primary_location.source && w.primary_location.source.display_name) || null;
  const tags = (w.topics || w.concepts || []).slice(0, 5).map((t) => t.display_name).filter(Boolean);
  return {
    _id: w.id,
    _cited: w.cited_by_count || 0,
    _rel: w.relevance_score || 0,
    _date: w.publication_date || (w.publication_year ? `${w.publication_year}-01-01` : ""),
    title: w.display_name || "(untitled)",
    url,
    doi,
    publication,
    authors: authors || null,
    year: w.publication_year || null,
    summary: abstractFromInverted(w.abstract_inverted_index),
    tags,
  };
}

async function queryOpenAlex(phrase) {
  const params = new URLSearchParams({
    filter: `title_and_abstract.search:"${phrase}"`,
    "per-page": "50",
    sort: "publication_date:desc",
    mailto: MAILTO,
  });
  const r = await withTimeout(fetch(`https://api.openalex.org/works?${params}`, {
    headers: { "User-Agent": `VegaVault-research/1.0 (mailto:${MAILTO})` },
  }), 12000, "openalex");
  if (!r.ok) throw new Error(`openalex ${r.status}`);
  const data = await r.json();
  return (data.results || []).map(mapWork);
}

export default async (req) => {
  const headers = { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" };
  const store = getStore("research-cache");
  const cacheKey = `research-${CACHE_VERSION}`;

  let cached = null;
  try { cached = await store.get(cacheKey, { type: "json" }); } catch {}
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return new Response(JSON.stringify({ research: cached.research, meta: { cache: "hit" } }), { headers });
  }

  try {
    const batches = await Promise.allSettled(PHRASES.map(queryOpenAlex));
    const byId = new Map();
    for (const b of batches) {
      if (b.status !== "fulfilled") continue;
      for (const w of b.value) {
        const prev = byId.get(w._id);
        if (!prev || w._rel > prev._rel) byId.set(w._id, w);
      }
    }
    if (!byId.size) throw new Error("all OpenAlex queries failed");
    const research = [...byId.values()]
      .sort((a, b) => (b._date < a._date ? -1 : b._date > a._date ? 1 : 0) || (b._rel - a._rel) || (b._cited - a._cited))
      .map(({ _id, _cited, _rel, _date, ...rest }) => rest);
    try { await store.setJSON(cacheKey, { fetchedAt: Date.now(), research }); } catch (e) { console.warn("[research-search] cache write failed:", e.message); }
    return new Response(JSON.stringify({ research, meta: { cache: "miss", count: research.length } }), { headers });
  } catch (e) {
    console.error("[research-search] failed:", e);
    if (cached) return new Response(JSON.stringify({ research: cached.research, meta: { cache: "stale-fallback" } }), { headers });
    return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers });
  }
};
