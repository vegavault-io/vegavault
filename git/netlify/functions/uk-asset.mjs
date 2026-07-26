// VegaVault uk-asset — per-record, short-lived signed URLs for UK / TNA page images.
//
//   GET /.netlify/functions/uk-asset?gislink=UK-0001
//   -> { gislink, count, ttl, pages: [ { n, thumb, full } ] }
//
// WHY THIS FUNCTION EXISTS AT ALL
// Chile (D-045) put its re-hosted PDFs in a PUBLIC bucket and baked the public URL
// into the build (dataSets/uap/chile-storage-map.json -> uap_records.source_url), so
// nothing ever had to sign anything and this file has no precedent to copy. UK page
// images are a different rights posture (owner decision 2026-07-21): they go in a
// PRIVATE bucket and are only ever handed to a reader who has actually opened the
// record. That makes a public URL impossible and a BAKED signed URL wrong twice over —
// it would expire (rotting git/data + the DB row) and it would leak, because
// uap_records is anon-SELECT for the whole world. So the URL has to be minted per
// request, which needs the service_role key, which cannot ship in the client. A
// server-side seam is the only honest implementation, and Netlify functions are the
// established place for one here (news-search / research-search / issue-notify).
//
// THE GATE. This is also the ONLY authority on "does this record have stored images".
// It answers by LISTING the bucket, so it cannot be wrong the way a mirrored index
// can: no objects -> pages: [] -> the card renders its ordinary link-out tile. Nothing
// upstream invents a URL, and a record whose images we do not hold never claims to
// have any. Same answer (200, empty) when the key is unset — an unconfigured deploy
// degrades to today's behaviour instead of a broken tile.
//
// PRIVACY. Bucket `uk-tna` is public:false with ZERO policies on storage.objects, so
// anon/authenticated get nothing: measured 2026-07-21 — anon list -> [], anon sign ->
// 404, /object/public/... -> "Bucket not found", anon upload -> RLS 403. The service
// key never leaves this process; only the signed URL does.

import { getStore } from "@netlify/blobs";

const SUPABASE_URL = "https://sdrueohedxvmagtrfmfd.supabase.co";
const BUCKET = "uk-tna";
// Object keys, written by scripts/uk/mirror-page-images.mjs:
//   <gislink>/t<NNN>.jpg  clean TNA thumbnail (from /image/getthumbnail, unwatermarked)
//   <gislink>/p<NNN>.jpg  full page (from /image/getimage, TNA-watermarked)
const KEY_RE = /^([tp])(\d{1,4})\.jpg$/i;

// 6 hours. The wiki materializes a card's HTML ONCE and never re-renders it, so a URL
// that dies mid-session would leave a live card holding dead <img> src values; the TTL
// has to outlast a long reading session, not a request. The token grants read of one
// object in a private bucket and nothing else, and an expired one degrades to the
// kind-placeholder through the tile's existing data-ph fallback.
const SIGN_TTL = 6 * 3600;
// The card shelf is a few tiles wide (a 6-scan Canada record already measured a 975px
// dash), and a TNA file can run to 400+ pages. Cap hard; ?limit= can raise it for a
// future page browser, never past MAX_PAGES.
const DEFAULT_PAGES = 5;
const MAX_PAGES = 24;
const LIST_TTL_MS = 10 * 60 * 1000;   // listing is cacheable; signatures never are

const svcHeaders = (key) => ({ apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" });

async function listRecordObjects(key, gislink) {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/list/${BUCKET}`, {
    method: "POST",
    headers: svcHeaders(key),
    body: JSON.stringify({ prefix: gislink + "/", limit: 1000, sortBy: { column: "name", order: "asc" } }),
  });
  if (!r.ok) throw new Error(`storage list ${r.status}`);
  const rows = await r.json();
  // Storage returns pseudo-folders as rows with a null id; only real objects count.
  // NAMES COME BACK RELATIVE TO THE PREFIX ("p0001.jpg", not "UK-0117/p0001.jpg").
  // Everything downstream — the page pairing's slice() and the sign endpoint —
  // needs the FULL key, so re-attach the prefix here, at the one boundary where
  // the two shapes meet. Returning the relative names made the pairing slice off
  // a prefix that was not there ("p0001.jpg".slice(8) -> "jpg"), so every real
  // object was skipped and the signer answered count:0 over a populated bucket.
  return (Array.isArray(rows) ? rows : [])
    .filter((o) => o && o.id && KEY_RE.test(o.name))
    .map((o) => gislink + "/" + o.name);
}

async function signPaths(key, paths) {
  if (!paths.length) return {};
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/${BUCKET}`, {
    method: "POST",
    headers: svcHeaders(key),
    body: JSON.stringify({ expiresIn: SIGN_TTL, paths }),
  });
  if (!r.ok) throw new Error(`storage sign ${r.status}`);
  const rows = await r.json();
  const out = {};
  for (const row of Array.isArray(rows) ? rows : []) {
    const signed = row && (row.signedURL || row.signedUrl);
    if (!row || row.error || !signed) continue;
    // storage-js returns the signature as a path (/object/sign/<bucket>/<key>?token=…);
    // some versions return it absolute. Accept both rather than assume.
    out[row.path] = /^https?:/i.test(signed) ? signed : SUPABASE_URL + "/storage/v1" + signed;
  }
  return out;
}

export default async (req) => {
  // no-store: the response body carries capability tokens. Nothing shared may keep it.
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "private, no-store",
  };
  const url = new URL(req.url);
  const gislink = (url.searchParams.get("gislink") || "").trim().toUpperCase();
  const want = Math.min(MAX_PAGES, Math.max(1, +url.searchParams.get("limit") || DEFAULT_PAGES));

  // The prefix goes straight into a storage path, so it is whitelisted, not escaped.
  if (!/^UK-\d{4,5}$/.test(gislink)) {
    return new Response(JSON.stringify({ error: "bad gislink" }), { status: 400, headers });
  }

  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!key) {
    console.warn("[uk-asset] SUPABASE_SERVICE_KEY unset — serving the empty (link-out) answer");
    return new Response(JSON.stringify({ gislink, count: 0, pages: [], reason: "unconfigured" }), { headers });
  }

  try {
    let names = null;
    const store = getStore("uk-asset-list");
    // v2: the v1 entries hold the RELATIVE names (and, worse, cached empty lists
    // from the prefix-slice bug) for LIST_TTL_MS — a key bump orphans them all at
    // once instead of waiting ten minutes per record for the truth to reappear.
    const cacheKey = `v2-${BUCKET}-${gislink}`;
    try {
      const c = await store.get(cacheKey, { type: "json" });
      if (c && Date.now() - c.at < LIST_TTL_MS) names = c.names;
    } catch { /* Blobs unavailable locally — just list */ }
    if (!names) {
      names = await listRecordObjects(key, gislink);
      try { await store.setJSON(cacheKey, { at: Date.now(), names }); } catch { /* non-fatal */ }
    }

    // Pair t<NNN>/p<NNN> into pages. A page needs at least one of the two; where only
    // the thumbnail is held, it is also what the tile opens — we never point a tile at
    // an object we do not have.
    const byPage = new Map();
    for (const name of names) {
      const m = KEY_RE.exec(name.slice(gislink.length + 1));
      if (!m) continue;
      const n = +m[2];
      const e = byPage.get(n) || { n };
      e[m[1].toLowerCase() === "t" ? "thumbKey" : "fullKey"] = name;
      byPage.set(n, e);
    }
    const pages = [...byPage.values()].sort((a, b) => a.n - b.n).slice(0, want);
    if (!pages.length) return new Response(JSON.stringify({ gislink, count: 0, pages: [] }), { headers });

    const signed = await signPaths(key, [...new Set(pages.flatMap((p) => [p.thumbKey, p.fullKey].filter(Boolean)))]);
    const out = [];
    for (const p of pages) {
      const thumb = signed[p.thumbKey] || null;
      const full = signed[p.fullKey] || null;
      if (!thumb && !full) continue;          // signing failed for this page — omit it entirely
      out.push({ n: p.n, thumb: thumb || full, full: full || thumb });
    }
    return new Response(JSON.stringify({ gislink, count: byPage.size, ttl: SIGN_TTL, pages: out }), { headers });
  } catch (e) {
    // A Storage outage must not put a broken tile on a card: fall back to "no images",
    // which is the state 456 of the 456 UK records are in anyway.
    console.error("[uk-asset] failed:", e);
    return new Response(JSON.stringify({ gislink, count: 0, pages: [], error: String(e.message || e) }), { headers });
  }
};
