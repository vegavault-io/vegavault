// fetch-lac-db.mjs — defensive mirror of Library and Archives Canada's frozen
// "Canada's UFOs: Search the Archives" database.
//
// The DB (collectionscanada.gc.ca/databases/ufo/) is officially ARCHIVED
// ("will not be altered or updated") on legacy infrastructure at decommission
// risk — this pulls every result page and every item page to local disk BEFORE
// any parsing/ingest work. Bytes first; structure later (parse-lac-items.mjs).
//
// Endpoints (verified live 2026-07-15):
//   form    001057-100.01-e.php                    (q4 <select> = province values)
//   results 001057-110.01-e.php?q4=<PROV>&sk=<offset>&interval=25
//   item    001057-119.01-e.php?isn_id_nbr=<n>&page_id_nbr=<n>&record_id=<i>-<p>-<d>
//
// Politeness: robots.txt allows generic UAs (AI-branded bots are disallowed;
// Googlebot gets crawl-delay 2) — we identify honestly as an archival tool,
// fetch sequentially on one connection, and match the 2 s pace.
//
// Raw HTML lands in dataSets/sources/canada-lac/raw/{results,items}/ (GITIGNORED).
// The manifest (manifests/fetch-manifest.json) IS COMMITTED — unlike the NARA
// mirrors, LAC raw is not regenerable once the host dies, so the manifest is a
// preservation index (url, file, status, bytes, sha1, fetchedAt). Resumable:
// entries with status 200 are skipped on re-run.
//
// Usage: node scripts/canada/fetch-lac-db.mjs [--limit N]   (limit = item cap, for testing)
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = 'https://www.collectionscanada.gc.ca/databases/ufo/';
const SRC = join(ROOT, 'dataSets', 'sources', 'canada-lac');
const RAW_RESULTS = join(SRC, 'raw', 'results');
const RAW_ITEMS = join(SRC, 'raw', 'items');
const MANIFEST_PATH = join(SRC, 'manifests', 'fetch-manifest.json');
const UA = 'VegaVault-Archive/1.0 (non-commercial preservation of the archived LAC UFO database; rtnall@gmail.com)';
const DELAY_MS = 2000;
const INTERVAL = 25; // results page size — the form's verified default
const LIMIT = (() => { const i = process.argv.indexOf('--limit'); return i !== -1 ? +process.argv[i + 1] : Infinity; })();

for (const d of [RAW_RESULTS, RAW_ITEMS, dirname(MANIFEST_PATH)]) mkdirSync(d, { recursive: true });

const manifest = existsSync(MANIFEST_PATH) ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) : { _meta: { base: BASE, started: new Date().toISOString() }, fetches: {} };
let dirty = 0;
const saveManifest = () => {
  // atomic: write to a temp name then rename over the old file
  const tmp = MANIFEST_PATH + '.tmp';
  writeFileSync(tmp, JSON.stringify(manifest, null, 1));
  renameSync(tmp, MANIFEST_PATH);
  dirty = 0;
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha1 = (buf) => createHash('sha1').update(buf).digest('hex');

// One paced GET. Returns the body text (also persisted), or null on hard failure.
async function fetchTo(url, file, key) {
  const prior = manifest.fetches[key];
  if (prior && prior.status === 200) {
    return existsSync(file) ? readFileSync(file, 'utf8') : null; // already mirrored
  }
  await sleep(DELAY_MS);
  let status = 0, body = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      status = res.status;
      if (res.ok) { body = Buffer.from(await res.arrayBuffer()); break; }
    } catch { status = -1; }
    await sleep(DELAY_MS * (attempt + 2)); // backoff on failure
  }
  if (body) writeFileSync(file, body);
  manifest.fetches[key] = {
    url, file: file.slice(SRC.length + 1).split('\\').join('/'),
    status, bytes: body ? body.length : 0, sha1: body ? sha1(body) : null,
    fetchedAt: new Date().toISOString(),
  };
  if (++dirty >= 20) saveManifest();
  return body ? body.toString('utf8') : null;
}

// ---- 1. discover the province filter values from the search form -------------
console.log('[lac-mirror] fetching search form for q4 options…');
const form = await fetchTo(BASE + '001057-100.01-e.php', join(RAW_RESULTS, '_form.html'), 'form');
if (!form) { console.error('[lac-mirror] FATAL: search form unreachable'); saveManifest(); process.exit(1); }
const q4Block = form.match(/<select[^>]*name="?q4"?[^>]*>([\s\S]*?)<\/select>/i);
const provinces = q4Block
  ? [...q4Block[1].matchAll(/<option[^>]*value="([^"]*)"/gi)].map((m) => m[1]).filter((v) => v !== '')
  : [];
console.log(`[lac-mirror] q4 options (${provinces.length}):`, provinces.join(', ') || '(none — will page unfiltered only)');

// ---- 2. page every province's results (plus one unfiltered pass) -------------
const itemParams = new Map(); // "isn-page" -> {isn, page, recordId}
// Returns THIS page's item ids (for end-of-results detection): the legacy app
// repeats the tail page for any sk beyond the end, so "same ids as the previous
// page" — not "no ids" — is the real termination signal.
const harvestItems = (html) => {
  const ids = [];
  for (const m of html.matchAll(/001057-119\.01-e\.php\?[^"']*isn_id_nbr=(\d+)[^"']*page_id_nbr=(\d+)[^"']*record_id=([\w-]+)/g)) {
    ids.push(`${m[1]}-${m[2]}`);
    itemParams.set(`${m[1]}-${m[2]}`, { isn: m[1], page: m[2], recordId: m[3] });
  }
  return ids.sort().join(',');
};

for (const prov of ['', ...provinces]) {
  let prevPageIds = null, done = 0;
  for (let sk = 0; done < 2; sk += INTERVAL) {
    const url = `${BASE}001057-110.01-e.php?q4=${encodeURIComponent(prov)}&sk=${sk}&interval=${INTERVAL}`;
    const key = `results:${prov || 'ALL'}:${sk}`;
    const file = join(RAW_RESULTS, `${prov || 'ALL'}-${String(sk).padStart(6, '0')}.html`);
    const html = await fetchTo(url, file, key);
    const pageIds = html ? harvestItems(html) : '';
    if (!html || pageIds === '' || pageIds === prevPageIds) done++;
    else done = 0;
    prevPageIds = pageIds || prevPageIds;
    if (sk % (INTERVAL * 20) === 0) console.log(`[lac-mirror] results ${prov || 'ALL'} sk=${sk} → ${itemParams.size} items known`);
  }
  console.log(`[lac-mirror] ${prov || 'ALL'} pass complete → ${itemParams.size} cumulative`);
}
saveManifest();
console.log(`[lac-mirror] result paging done: ${itemParams.size} unique item pages discovered`);

// ---- 3. fetch every item page -------------------------------------------------
let n = 0, ok = 0, fail = 0;
for (const [id, p] of itemParams) {
  if (n++ >= LIMIT) break;
  const url = `${BASE}001057-119.01-e.php?isn_id_nbr=${p.isn}&page_id_nbr=${p.page}&record_id=${p.recordId}`;
  const html = await fetchTo(url, join(RAW_ITEMS, `${id}.html`), `item:${id}`);
  html ? ok++ : fail++;
  if (n % 100 === 0) { console.log(`[lac-mirror] items ${n}/${itemParams.size} (ok ${ok}, fail ${fail})`); saveManifest(); }
}
manifest._meta.finished = new Date().toISOString();
manifest._meta.items = { discovered: itemParams.size, fetched: ok, failed: fail };
saveManifest();
console.log(`[lac-mirror] DONE: ${ok}/${itemParams.size} item pages mirrored (${fail} failed — re-run to retry)`);
