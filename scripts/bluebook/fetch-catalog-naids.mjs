// fetch-catalog-naids.mjs — NARA catalog file units for the sanitized Blue Book
// case-file series (NAID 597821).
//
// Source: NARA's own bulk UAP drop on public S3 ships a series-level catalog
// export (JSON/catalog-export-597821.json, ~90 MB) that embeds ALL child file
// units — one per case, titled "«Place», «Month Year»" with month-granularity
// coverage dates. Anonymous GET; no API key needed. The export has a generator
// bug (missing commas between some array elements) which we repair before
// parsing.
//
// Emits a compact committed catalog keyed by naId:
//   dataSets/sources/nara-bluebook/catalog/file-units-597821.json
//   units[naId] = { t: title, m: "YYYY-MM"|"YYYY"|null (coverage start),
//                   me: coverage end when it differs, n: digital object count }
// The raw export is cached under raw/ (gitignored — regenerable from S3).
//
// Usage: node scripts/bluebook/fetch-catalog-naids.mjs [--refetch]
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const RAW_DIR = join(ROOT, 'dataSets', 'sources', 'nara-bluebook', 'raw');
const OUT_DIR = join(ROOT, 'dataSets', 'sources', 'nara-bluebook', 'catalog');
const RAW_PATH = join(RAW_DIR, 'catalog-export-597821.json');
const OUT_PATH = join(OUT_DIR, 'file-units-597821.json');
const EXPORT_URL = 'https://s3.amazonaws.com/NARAprodstorage/lz/bulk-downloads/uaps/JSON/catalog-export-597821.json';
const SERIES_NAID = 597821;
const REFETCH = process.argv.includes('--refetch');

mkdirSync(RAW_DIR, { recursive: true });
mkdirSync(OUT_DIR, { recursive: true });

// -- fetch (cache the raw export; it is a static 2024 drop) -------------------
if (REFETCH || !existsSync(RAW_PATH)) {
  console.log('[fetch-catalog] downloading', EXPORT_URL);
  const res = await fetch(EXPORT_URL);
  if (!res.ok) { console.error(`[fetch-catalog] HTTP ${res.status}`); process.exit(1); }
  const body = Buffer.from(await res.arrayBuffer());
  const expect = +res.headers.get('content-length');
  if (expect && body.length !== expect) {
    console.error(`[fetch-catalog] truncated download: ${body.length}/${expect} bytes`); process.exit(1);
  }
  writeFileSync(RAW_PATH, body);
}
console.log(`[fetch-catalog] raw export: ${(statSync(RAW_PATH).size / 1048576).toFixed(1)} MB`);

// -- repair + parse -----------------------------------------------------------
// NARA's export generator occasionally omits the comma between two array
// elements ("}\n  {" at the record boundary). Repair iteratively: on a parse
// error, verify the bytes around the failure are exactly a }…{ boundary and
// insert the comma; anything else is a genuinely unknown corruption -> abort.
let text = readFileSync(RAW_PATH, 'utf8');
let repairs = 0, units;
for (;;) {
  try { units = JSON.parse(text); break; }
  catch (e) {
    const pos = +(e.message.match(/position (\d+)/) || [])[1];
    const brace = pos ? text.lastIndexOf('}', pos) : -1;
    if (brace === -1 || !/^\s*\{/.test(text.slice(brace + 1, pos + 5)) || repairs > 200) {
      console.error('[fetch-catalog] unrepairable JSON:', e.message); process.exit(1);
    }
    text = text.slice(0, brace + 1) + ',' + text.slice(brace + 1);
    repairs++;
  }
}

// -- compact ------------------------------------------------------------------
const ym = (d) => d ? (d.month ? `${d.year}-${String(d.month).padStart(2, '0')}` : String(d.year)) : null;
const out = {};
let dupes = 0;
for (const u of units) {
  if (u.levelOfDescription !== 'fileUnit' || !u.naId) continue;
  if (out[u.naId]) { dupes++; continue; }
  const m = ym(u.coverageStartDate);
  const me = ym(u.coverageEndDate);
  out[u.naId] = {
    t: u.title || null,
    m,
    ...(me && me !== m ? { me } : {}),
    n: (u.digitalObjects || []).length,
  };
}

const naids = Object.keys(out);
const withMonth = naids.filter((k) => out[k].m && out[k].m.length === 7).length;
const blank = naids.filter((k) => /\[BLANK\]/i.test(out[k].t || '')).length;
const meta = {
  series: SERIES_NAID,
  seriesTitle: 'Sanitized Version of Project Blue Book Case Files on Sightings of Unidentified Flying Objects',
  exportUrl: EXPORT_URL,
  exportLastModified: '2024-06-25', // x-amz-meta-s3b-last-modified on the S3 object
  fetched: new Date().toISOString().slice(0, 10),
  repairs,
  fileUnits: naids.length,
  withCoverageMonth: withMonth,
  blankTitles: blank,
  dupes,
};
writeFileSync(OUT_PATH, JSON.stringify({ _meta: meta, units: out }));
console.log('[fetch-catalog]', JSON.stringify(meta));
console.log(`[fetch-catalog] wrote ${OUT_PATH} (${(statSync(OUT_PATH).size / 1048576).toFixed(2)} MB)`);
