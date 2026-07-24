// fetch-sefaa.mjs — defensive mirror of the SEFAA/DGAC anomalous-phenomena
// corpus (https://sefaa.dgac.gob.cl, INGEST_CHILE_NASA_FAA_HANDOFF §1).
//
// Enumerates ALL posts via the open WordPress REST API, saves the raw post
// JSON, extracts every linked case PDF (wp-content/uploads/*.pdf) and mirrors
// the PDFs. Raw mirror is GITIGNORED; the manifest is COMMITTED (preservation
// index — like Canada LAC, the source is not regenerable from our side).
//
// Pacing: 2,000 ms between every request, single connection, identified UA.
// Resumable: existing files are skipped; the manifest is rewritten atomically
// after every download.
//
// Usage: node scripts/chile/fetch-sefaa.mjs
import { mkdirSync, writeFileSync, existsSync, renameSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = 'https://sefaa.dgac.gob.cl';
const OUT = join(ROOT, 'dataSets', 'sources', 'chile-sefaa');
const RAW_POSTS = join(OUT, 'raw', 'posts');
const RAW_PDFS = join(OUT, 'raw', 'pdfs');
const MANIFEST = join(OUT, 'manifests', 'fetch-manifest.json');
const UA = 'VegaVault-Archive/1.0 (non-commercial preservation; rtnall@gmail.com)';
const PACE_MS = 2000;

for (const d of [RAW_POSTS, RAW_PDFS, dirname(MANIFEST)]) mkdirSync(d, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url, type = 'json') => {
  await sleep(PACE_MS);
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return type === 'json' ? res.json() : Buffer.from(await res.arrayBuffer());
};

const manifest = existsSync(MANIFEST)
  ? JSON.parse(readFileSync(MANIFEST, 'utf8'))
  : { started: new Date().toISOString().slice(0, 10), categories: null, posts: {}, pdfs: {} };
const saveManifest = () => {
  // The repo lives inside a Nextcloud-synced folder; the sync client briefly
  // locks files it is uploading, making rename throw EPERM. Retry with backoff.
  writeFileSync(MANIFEST + '.tmp', JSON.stringify(manifest, null, 1));
  for (let i = 0; ; i++) {
    try { renameSync(MANIFEST + '.tmp', MANIFEST); return; } catch (e) {
      if (e.code !== 'EPERM' || i >= 10) throw e;
      const until = Date.now() + 300 * (i + 1);
      while (Date.now() < until); // sync, but rare and brief
    }
  }
};

// 1. categories (id -> slug), so scope decisions can key off real ids later
if (!manifest.categories) {
  const cats = await get(`${BASE}/wp-json/wp/v2/categories?per_page=100`);
  manifest.categories = Object.fromEntries(cats.map((c) => [c.id, { slug: c.slug, count: c.count }]));
  saveManifest();
}
console.log('[sefaa] categories:', Object.values(manifest.categories).map((c) => `${c.slug}(${c.count})`).join(' '));

// 2. all posts, paged
let page = 1, newPosts = 0;
for (;;) {
  let posts;
  try {
    posts = await get(`${BASE}/wp-json/wp/v2/posts?per_page=100&page=${page}&orderby=date&order=asc`);
  } catch (e) {
    if (String(e).includes('HTTP 400')) break; // past the last page
    throw e;
  }
  if (!posts.length) break;
  for (const p of posts) {
    const file = join(RAW_POSTS, `${p.id}.json`);
    if (!existsSync(file)) { writeFileSync(file, JSON.stringify(p, null, 1)); newPosts++; }
    const pdfs = [...new Set([...(p.content?.rendered || '').matchAll(/href="(https?:\/\/sefaa\.dgac\.gob\.cl\/wp-content\/uploads\/[^"]+?\.pdf)"/gi)].map((m) => m[1]))];
    manifest.posts[p.id] = { slug: p.slug, date: p.date, link: p.link, categories: p.categories, pdfs };
    for (const u of pdfs) if (!manifest.pdfs[u]) manifest.pdfs[u] = { status: 'pending' };
  }
  saveManifest();
  console.log(`[sefaa] posts page ${page}: ${posts.length} posts (${newPosts} new so far)`);
  if (posts.length < 100) break;
  page++;
}

// 3. mirror the PDFs
const pending = Object.entries(manifest.pdfs).filter(([, v]) => v.status !== 'ok');
console.log(`[sefaa] ${Object.keys(manifest.pdfs).length} PDFs total, ${pending.length} to fetch`);
let ok = 0, fail = 0;
for (const [url, entry] of pending) {
  const name = decodeURIComponent(url.split('/').pop()).replace(/[^\w.\-]+/g, '_');
  const file = join(RAW_PDFS, name);
  try {
    if (!existsSync(file)) {
      const buf = await get(url, 'buf');
      if (buf.length < 1000) throw new Error(`suspiciously small (${buf.length} B)`);
      writeFileSync(file, buf);
    }
    Object.assign(entry, { status: 'ok', file: `raw/pdfs/${name}`, bytes: (existsSync(file) ? readFileSync(file).length : 0) });
    ok++;
  } catch (e) {
    Object.assign(entry, { status: 'fail', error: String(e).slice(0, 200) });
    fail++;
    console.warn(`[sefaa] FAIL ${name}: ${e}`);
  }
  if ((ok + fail) % 25 === 0) { saveManifest(); console.log(`[sefaa] pdfs ${ok + fail}/${pending.length} (${fail} failed)`); }
}
manifest.finished = new Date().toISOString();
saveManifest();
console.log(`[sefaa] done: ${Object.keys(manifest.posts).length} posts, ${ok} PDFs fetched, ${fail} failed`);
