// build-hatch-data.mjs — Larry Hatch *U* database layer (HAT-#####)
//
// Source: dataSets/sources/hatch/hatch_data.csv — the Adam Kehoe MIT re-release
// (18,123 cases, 593 BCE–2003 CE, lat/lng on every row), mirrored locally
// 2026-07-12 because the upstream repo is dormant. Family permission documented
// (see dataSets/SOURCES.md).
//
// SCALE DESIGN: 18k records exceed the tiddler-per-record budget, so this layer
// is DYNAMIC — no .tid files. Records are sharded into git/data/uap-hatch/r<k>.json
// (2,000 records per shard, shard index derivable from the gislink number), and
// the wiki materializes a transient card on demand. One geojson drives the pins
// (clustered client-side).
//
// Usage: node scripts/build-hatch-data.mjs [--dry-run]
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { enrich } from './lib/geo-enrich.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const IN_CSV = join(ROOT, 'dataSets', 'sources', 'hatch', 'hatch_data.csv');
const CROSSWALK_PATH = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'hatch.json');
const OUT_DIR = join(ROOT, 'git', 'data', 'uap-hatch');
const OUT_GEOJSON = join(ROOT, 'git', 'data', 'uap-hatch.geojson');
const DRY = process.argv.includes('--dry-run');

const SOURCE = 'hatch-u';
const SOURCE_AS_OF = '2021-01-10'; // Kehoe re-release date (repo dormant since)
const LICENSE = 'MIT (Adam Kehoe re-release, 2021); underlying compilation © 1994–2002 Larry Hatch, shared with documented family permission';
const SHARD_SIZE = 2000;

// --- minimal RFC-4180-ish CSV parser (quoted fields, embedded commas/quotes/newlines) ---
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const raw = parseCsv(readFileSync(IN_CSV, 'utf8'));
const header = raw[0];
const idx = Object.fromEntries(header.map((h, i) => [h, i]));
const data = raw.slice(1);
console.log(`[build-hatch] parsed ${data.length} rows, ${header.length} columns`);

// crosswalk keyed by the CSV's stable numeric id
mkdirSync(dirname(CROSSWALK_PATH), { recursive: true });
const crosswalk = existsSync(CROSSWALK_PATH) ? JSON.parse(readFileSync(CROSSWALK_PATH, 'utf8')) : {};
let nextN = Object.values(crosswalk).reduce((m, g) => Math.max(m, +g.split('-')[1]), 0) + 1;
let newMints = 0;
const minted = [...data].sort((a, b) => (+a[idx.id]) - (+b[idx.id]));
for (const r of minted) {
  const id = String(r[idx.id]);
  if (!crosswalk[id]) { crosswalk[id] = `HAT-${String(nextN++).padStart(5, '0')}`; newMints++; }
}

const val = (r, k) => { const v = r[idx[k]]; return v === '' || v === undefined ? null : v; };
const num = (r, k) => { const v = val(r, k); const n = v === null ? NaN : +v; return Number.isFinite(n) ? n : null; };

const shards = new Map(); // shardKey -> {gislink: record}
const features = [];
const byCoord = new Map();
let mappable = 0;
const seen = new Set();
for (const r of data) {
  const id = String(r[idx.id]);
  if (seen.has(id)) continue;
  seen.add(id);
  const gislink = crosswalk[id];
  const n = +gislink.split('-')[1];
  const shardKey = Math.floor((n - 1) / SHARD_SIZE);
  const year = num(r, 'year');
  const month = num(r, 'month'), day = num(r, 'day');
  const eventDate = year === null ? null
    : (month ? `${year < 0 ? '-' + String(-year).padStart(4, '0') : String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}${day ? '-' + String(day).padStart(2, '0') : ''}` : String(year));
  const lat = num(r, 'latitude'), lng = num(r, 'longitude');
  const hasGeo = lat !== null && lng !== null && !(lat === 0 && lng === 0);
  const location = [val(r, 'location'), val(r, 'stateOrProvince'), val(r, 'country')].filter(Boolean).join(', ');

  const geo = enrich({
    lat: hasGeo ? lat : null, lng: hasGeo ? lng : null,
    countryName: val(r, 'country'),
  });
  const rec = {
    gislink,
    title: `${val(r, 'location') || 'Unknown location'}${year !== null ? ` (${year < 0 ? Math.abs(year) + ' BCE' : year})` : ''} — Hatch #${id}`,
    source: SOURCE,
    sourceRecordId: id,
    agency: 'Larry Hatch *U* database (civilian compilation)',
    recordType: 'case',
    eventDate,
    locationName: location || null,
    country: val(r, 'country'), continent: val(r, 'continent'),
    isoCountry: geo.isoCountry, regionCode: geo.regionCode,
    lat: hasGeo ? lat : null, lng: hasGeo ? lng : null,
    geoPrecision: hasGeo ? 'city' : 'none', geoSource: hasGeo ? 'hatch-db' : 'none',
    domain: 'air',
    description: val(r, 'description'),   // Hatch's terse telegraphic text (MIT re-release)
    duration: val(r, 'duration'),
    credibility: num(r, 'credibility'), strangeness: num(r, 'strangeness'),
    elevation: num(r, 'elevation'),
    ref: val(r, 'ref'),
    sourceUrl: 'https://github.com/adam-kehoe/hatch_database',
    sourceAsOf: SOURCE_AS_OF,
    license: LICENSE,
  };
  if (!shards.has(shardKey)) shards.set(shardKey, {});
  shards.get(shardKey)[gislink] = rec;

  if (hasGeo) {
    mappable++;
    const key = `${lat.toFixed(3)},${lng.toFixed(3)}`;
    const c = byCoord.get(key) || 0;
    byCoord.set(key, c + 1);
    let plat = lat, plng = lng;
    if (c > 0) {
      const angle = (c * 137.5) * Math.PI / 180;
      const rad = 0.02 + 0.008 * c;
      plat += rad * Math.sin(angle); plng += rad * Math.cos(angle);
    }
    features.push({
      type: 'Feature',
      properties: { gislink, source: SOURCE, year: year, decade: year !== null && year > 0 ? `${String(year).slice(0, 3)}0s` : null, isoCountry: geo.isoCountry, regionCode: geo.regionCode },
      geometry: { type: 'Point', coordinates: [+plng.toFixed(4), +plat.toFixed(4)] },
    });
  }
}

const total = [...shards.values()].reduce((s, o) => s + Object.keys(o).length, 0);
const meta = { source: SOURCE, sourceAsOf: SOURCE_AS_OF, records: total, mappable, wikiOnly: total - mappable, newMints, shards: shards.size, shardSize: SHARD_SIZE };
console.log('[build-hatch]', JSON.stringify(meta));

if (!DRY) {
  writeFileSync(CROSSWALK_PATH, JSON.stringify(crosswalk));
  if (existsSync(OUT_DIR)) for (const f of readdirSync(OUT_DIR)) rmSync(join(OUT_DIR, f));
  mkdirSync(OUT_DIR, { recursive: true });
  let bytes = 0;
  for (const [k, obj] of [...shards.entries()].sort((a, b) => a[0] - b[0])) {
    const s = JSON.stringify({ _meta: { source: SOURCE, shard: k, shardSize: SHARD_SIZE }, records: obj });
    bytes += s.length;
    writeFileSync(join(OUT_DIR, `r${k}.json`), s);
  }
  const gj = JSON.stringify({ type: 'FeatureCollection', features });
  writeFileSync(OUT_GEOJSON, gj);
  console.log(`[build-hatch] wrote ${shards.size} shards (${(bytes / 1024 / 1024).toFixed(1)} MB total) + uap-hatch.geojson (${(gj.length / 1024 / 1024).toFixed(1)} MB, ${features.length} features)`);
}
