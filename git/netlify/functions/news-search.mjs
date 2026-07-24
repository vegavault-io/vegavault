// Vega Vault news-search - UAP coverage via Google News RSS.
//
// Contract (unchanged from the fcATLAS-era client):
//   GET /.netlify/functions/news-search?scope=national
//   GET /.netlify/functions/news-search?scope=state&state=<GEO-CODE>&stateName=<Display Name>
//   -> { news: [{title,url,source,source_domain,summary,published_at,age_days}],
//        statewide_supplement: [], meta: {...} }
//
// Pipeline: Google News RSS (broad UAP query, when:365d, region name appended
// for region scope) -> optional Claude Haiku pass (dedupe syndication, drop
// entertainment/tabloid chaff, 1-line summaries) -> Netlify Blobs cache.
// Without ANTHROPIC_API_KEY the raw parsed list ships with title-dedupe and
// empty summaries — degraded but functional.
//
// Env (Netlify site settings): ANTHROPIC_API_KEY (optional but recommended).

import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";

const CACHE_VERSION = "vv1";
const CACHE_TTL_MS = 90 * 24 * 3600 * 1000;
const MAX_ITEMS_TO_SYNTHESIZE = 90;
const TIMEOUTS = { rss: 12000, claude: 20000 };

const UAP_TERMS = '("UAP" OR "unidentified anomalous phenomena" OR "unidentified aerial phenomena" OR "UFO sighting" OR AARO OR GEIPAN)';

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error(`${label} timed out after ${ms}ms`)), ms)),
  ]);
}
const sha = (s) => createHash("sha256").update(s).digest("hex");
function decodeEntities(s) {
  if (!s) return "";
  return String(s)
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'").replace(/&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}
const stripCdata = (s) => {
  const m = String(s || "").match(/<!\[CDATA\[([\s\S]*?)\]\]>/);
  return m ? m[1] : String(s || "");
};
const hostnameFromUrl = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const ageDays = (iso) => {
  const t = Date.parse(iso || "");
  return isNaN(t) ? null : Math.floor((Date.now() - t) / 86400000);
};

function parseGoogleNewsRss(xml) {
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = itemRegex.exec(xml)) !== null) {
    const block = m[1];
    const titleClean = decodeEntities(stripCdata((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "")).trim();
    const link = decodeEntities(stripCdata((block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || "")).trim();
    const pubDate = ((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || "").trim();
    const srcM = block.match(/<source(?:\s+url="([^"]*)")?[^>]*>([\s\S]*?)<\/source>/);
    const sourceUrl = srcM ? srcM[1] : "";
    const sourceName = srcM ? decodeEntities(stripCdata(srcM[2])).trim() : "";
    let title = titleClean;
    if (sourceName && title.endsWith(` - ${sourceName}`)) title = title.slice(0, -(` - ${sourceName}`.length)).trim();
    let iso = null;
    if (pubDate) { const t = new Date(pubDate); if (!isNaN(t)) iso = t.toISOString(); }
    items.push({
      title,
      source: sourceName,
      source_domain: hostnameFromUrl(sourceUrl) || hostnameFromUrl(link),
      url: link,
      published_at: iso,
    });
  }
  return items;
}

async function fetchGoogleNews(regionName, contextQ) {
  let q = UAP_TERMS;
  // Card context (e.g. an institution's name) outranks the region phrase -
  // it IS the subject the reader has open.
  if (contextQ) q += ` "${contextQ}"`;
  else if (regionName) q += ` "${regionName}"`;
  const params = new URLSearchParams({ q: `${q} when:365d`, hl: "en-US", gl: "US", ceid: "US:en" });
  const url = `https://news.google.com/rss/search?${params}`;
  const res = await withTimeout(fetch(url, {
    headers: {
      Accept: "application/rss+xml, application/xml, text/xml; q=0.9, */*; q=0.8",
      "User-Agent": "VegaVault-news/1.0 (+https://vegavault.io)",
    },
  }), TIMEOUTS.rss, "google_news");
  return parseGoogleNewsRss(await res.text());
}

// Fallback dedupe when Claude is unavailable: normalized-title collapse.
function titleDedupe(items) {
  const seen = new Set();
  const out = [];
  for (const it of items) {
    const key = it.title.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(/\s+/).slice(0, 8).join(" ");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...it, summary: "" });
  }
  return out;
}

async function synthesizeWithClaude(items, scopeLabel, apiKey) {
  if (!apiKey) return { items: titleDedupe(items), skipped: "no-anthropic-env" };
  if (!items.length) return { items: [] };
  const limited = items.slice(0, MAX_ITEMS_TO_SYNTHESIZE);
  const prompt = `You are curating news items for Vega Vault - a public, non-commercial atlas of declassified and authoritative UAP (unidentified anomalous phenomena) records. The audience wants sober coverage of government disclosure, science, and policy.

Scope of this batch: ${scopeLabel}.

Input is ${limited.length} news items from Google News (title, publisher, date). Your job:

1. **Dedupe**: collapse the same story republished across syndicates; keep the most authoritative or earliest source.
2. **Keep on-topic**: keep items about UAP/UFO government hearings, disclosure, FOIA releases, AARO/Pentagon/NASA/GEIPAN activity, military encounters, scientific studies, detection instrumentation, credible regional sighting coverage by news outlets, and UAP policy/legislation.
   **OMIT**: entertainment coverage (films, TV shows, games, celebrity opinions), horoscope/paranormal-adjacent listicles, obvious tabloid clickbait ("aliens spotted at Walmart"), anniversary rehashes with no new information, and stories where UFO/UAP is only a passing metaphor.
3. **Relevance-rank**: most relevant to ${scopeLabel} UAP coverage first (ordering decides survival under the cap).
4. **Summary**: one sentence (≤140 chars) per kept item, plain language, no editorializing, no exclamation points.

Return ONLY a JSON array, no prose, no markdown fences. Elements: { "index": <0-based input index>, "summary": "<≤140 chars>" }.

Input items:
${JSON.stringify(limited.map((i, idx) => ({ idx, title: i.title, publisher: i.source || i.source_domain, date: i.published_at ? i.published_at.slice(0, 10) : "" })), null, 2)}`;

  const r = await withTimeout(fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: "claude-haiku-4-5", max_tokens: 6000, messages: [{ role: "user", content: prompt }] }),
  }), TIMEOUTS.claude, "claude");
  if (!r.ok) {
    console.error("[news-search] claude", r.status, (await r.text().catch(() => "")).slice(0, 200));
    return { items: titleDedupe(limited), error: `claude ${r.status}` };
  }
  const data = await r.json();
  const text = (data.content || []).reverse().find((b) => b.type === "text");
  let parsed;
  try {
    const match = text && text.text.match(/\[[\s\S]*\]/);
    parsed = JSON.parse(match[0]);
  } catch {
    return { items: titleDedupe(limited), error: "parse-failed" };
  }
  const out = [];
  for (const row of parsed) {
    const src = typeof row.index === "number" && limited[row.index];
    if (src) out.push({ ...src, summary: String(row.summary || "").slice(0, 200) });
  }
  return { items: out };
}

const sortByDateDesc = (items) => items.slice().sort((a, b) => {
  const ta = Date.parse(a.published_at || "") || -Infinity;
  const tb = Date.parse(b.published_at || "") || -Infinity;
  return tb - ta;
});

export default async (req) => {
  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") === "state" ? "state" : "national";
  const geoCode = url.searchParams.get("state") || "";
  const regionName = url.searchParams.get("stateName") || "";
  // Card-context phrase (institution name etc.) - bounded, quotes stripped so
  // it embeds safely as one quoted Google News phrase.
  const contextQ = (url.searchParams.get("q") || "").replace(/["\n\r]/g, "").trim().slice(0, 80);
  const scopeLabel = contextQ || (scope === "state" ? (regionName || geoCode) : "worldwide");
  const headers = { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" };

  const store = getStore("news-cache");
  const cacheKey = sha([CACHE_VERSION, scope, geoCode, regionName, contextQ].join("|"));

  let cached = null;
  try { cached = await store.get(cacheKey, { type: "json" }); } catch {}
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    const news = (cached.news || []).map((i) => ({ ...i, age_days: ageDays(i.published_at) }));
    return new Response(JSON.stringify({ news, statewide_supplement: [], meta: { cache: "hit" } }), { headers });
  }

  try {
    const raw = await fetchGoogleNews(scope === "state" ? (regionName || geoCode) : "", contextQ);
    const synth = await synthesizeWithClaude(raw, scopeLabel === "worldwide" ? "worldwide coverage" : scopeLabel, process.env.ANTHROPIC_API_KEY || "");
    const news = sortByDateDesc(synth.items);
    try { await store.setJSON(cacheKey, { fetchedAt: Date.now(), news }); } catch (e) { console.warn("[news-search] cache write failed:", e.message); }
    const out = news.map((i) => ({ ...i, age_days: ageDays(i.published_at) }));
    return new Response(JSON.stringify({
      news: out,
      statewide_supplement: [],
      meta: { cache: "miss", raw_count: raw.length, kept: out.length, synth: synth.skipped || synth.error || "claude" },
    }), { headers });
  } catch (e) {
    console.error("[news-search] failed:", e);
    if (cached) {
      const news = (cached.news || []).map((i) => ({ ...i, age_days: ageDays(i.published_at) }));
      return new Response(JSON.stringify({ news, statewide_supplement: [], meta: { cache: "stale-fallback" } }), { headers });
    }
    return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers });
  }
};
