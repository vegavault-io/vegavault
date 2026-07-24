// build-regions.mjs — aggregate enriched records into git/data/regions.json.
// Runs AFTER the four build-*-data.mjs scripts. Emits one entry per region:
// WORLD, every country with >=1 record, all US states, all FR départements.
// Bounds are DISPLAY bounds (with manual overrides for antimeridian/huge
// countries) so the shell camera bounds-fits sensibly.
//
// Usage: node scripts/build-regions.mjs
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'git', 'data');
const BOUNDS_DIR = join(DATA, 'boundaries');
const OUT = join(DATA, 'regions.json');

// [west, south, east, north] display-bounds overrides
const BOUNDS_OVERRIDES = {
  US: [-125, 24, -66, 50],   // CONUS
  RU: [27, 41, 145, 72],     // mainland sweep, no antimeridian
  FR: [-5.5, 41, 10, 51.5],  // métropole
  NZ: [166, -47.5, 179, -34],
  FJ: [176, -20, 180, -15],
  CA: [-140, 42, -52, 70],
  WORLD: null,
};

const SUBDIVISION_TERMS = { US: 'State', FR: 'Département' };

function featBounds(geometry) {
  let minX = 180, minY = 90, maxX = -180, maxY = -90;
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  for (const poly of polys) for (const [x, y] of poly[0]) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

// ---- load boundaries for names/centroids/bounds ----
const world = JSON.parse(readFileSync(join(BOUNDS_DIR, 'world-countries.geojson'), 'utf8'));
const usStates = JSON.parse(readFileSync(join(BOUNDS_DIR, 'us-states.geojson'), 'utf8'));
const frDepts = JSON.parse(readFileSync(join(BOUNDS_DIR, 'fr-departements.geojson'), 'utf8'));

// ---- load all enriched records ----
// (Hatch removed 2026-07-14; Canada/Italy/UK added 2026-07-15. A listed file
// that is missing is a loud skip, not a crash — but the coverage assertions
// below only apply to sources that actually loaded.)
const SOURCE_FILES = ['uap-wargov.json', 'uap-bluebook.json', 'uap-geipan.json', 'uap-canada.json', 'uap-italy.json', 'uap-uk.json', 'uap-chile.json'];
const records = [];
const loadedSources = new Set();
for (const f of SOURCE_FILES) {
  const p = join(DATA, f);
  if (!existsSync(p)) { console.warn(`[build-regions] WARNING: ${f} missing — skipped`); continue; }
  const d = JSON.parse(readFileSync(p, 'utf8'));
  const src = d._meta.source;
  loadedSources.add(src);
  for (const r of Object.values(d.records)) records.push({ src, iso: r.isoCountry ?? null, reg: r.regionCode ?? null });
}
console.log(`[build-regions] ${records.length} records loaded from ${loadedSources.size} sources`);

// ---- aggregate counts ----
const countryCounts = new Map(); // iso -> {total, bySource}
const regionCounts = new Map();  // regionCode -> {total, bySource}
let unassigned = 0;
for (const r of records) {
  if (!r.iso) { unassigned++; continue; }
  if (!countryCounts.has(r.iso)) countryCounts.set(r.iso, { total: 0, bySource: {} });
  const c = countryCounts.get(r.iso);
  c.total++; c.bySource[r.src] = (c.bySource[r.src] || 0) + 1;
  if (r.reg) {
    if (!regionCounts.has(r.reg)) regionCounts.set(r.reg, { total: 0, bySource: {} });
    const s = regionCounts.get(r.reg);
    s.total++; s.bySource[r.src] = (s.bySource[r.src] || 0) + 1;
  }
}

// ---- coverage assertions ----
// Per-source floors, checked only when that source loaded (post-Hatch reality:
// war-gov+blue-book put ~600 in the US; geipan C+D-only ~1,120 in FR (record
// scope: A/B excluded); canada-lac ~4,000+ in CA; uk-tna ~450 in GB;
// italy-am ~250 in IT).
const FLOORS = [
  ['war-gov', 'US', 500], ['geipan', 'FR', 1000],
  // CA recalibrated 2026-07-15: the handoff's "~4,500 sightings" was an
  // estimate; the mirrored DB yields 2,357 dated sighting events from 5,493
  // item pages (571 undated pages honestly excluded — see uap-canada _meta).
  ['canada-lac', 'CA', 2000], ['uk-tna', 'GB', 400], ['italy-am', 'IT', 200],
  // chile-sefaa Relato-only: 252 records, ~249 mappable to CL.
  ['chile-sefaa', 'CL', 200],
];
const usTotal = countryCounts.get('US')?.total || 0;
const frTotal = countryCounts.get('FR')?.total || 0;
console.log(`[build-regions] US=${usTotal} FR=${frTotal} countries=${countryCounts.size} unassigned=${unassigned} (${(unassigned / records.length * 100).toFixed(1)}%)`);
for (const [src, iso, floor] of FLOORS) {
  if (!loadedSources.has(src)) continue;
  const got = countryCounts.get(iso)?.total || 0;
  if (got < floor) throw new Error(`${iso} total suspiciously low with ${src} loaded: ${got} < ${floor}`);
}
// 7% recalibrated 2026-07-15: the GEIPAN C+D scope cut removed 2,248 records,
// all FR-assigned, shrinking the denominator (147 unassigned = 5.2% of 2,810,
// same absolute set that was 2.9% of 5,058 before).
if (unassigned / records.length > 0.07) throw new Error(`unassigned fraction too high: ${unassigned}`);

// ---- emit regions ----
const regions = {
  WORLD: {
    name: 'Catalogue', level: 'world', parent: null, subdivisionTerm: 'Country',
    centroid: null, bounds: null,
    counts: { total: records.length, unassigned },
  },
};
for (const f of world.features) {
  const iso = f.properties.iso;
  const counts = countryCounts.get(iso);
  if (!counts) continue; // only countries with records
  const b = BOUNDS_OVERRIDES[iso] || featBounds(f.geometry);
  regions[iso] = {
    name: f.properties.name, level: 'country', parent: 'WORLD',
    subdivisionTerm: SUBDIVISION_TERMS[iso] || null,
    centroid: [+((b[0] + b[2]) / 2).toFixed(3), +((b[1] + b[3]) / 2).toFixed(3)],
    bounds: b.map(v => +v.toFixed(3)),
    counts,
  };
}
// countries with records but no polygon match (shouldn't happen; keep honest)
for (const [iso, counts] of countryCounts) {
  if (!regions[iso]) {
    console.warn(`[build-regions] country ${iso} has ${counts.total} records but no boundary feature`);
    regions[iso] = { name: iso, level: 'country', parent: 'WORLD', subdivisionTerm: null, centroid: null, bounds: null, counts };
  }
}
for (const f of usStates.features) {
  const code = f.properties.code;
  const b = featBounds(f.geometry);
  regions[code] = {
    name: f.properties.name, level: 'subregion', parent: 'US', subdivisionTerm: null,
    centroid: [+((b[0] + b[2]) / 2).toFixed(3), +((b[1] + b[3]) / 2).toFixed(3)],
    bounds: b.map(v => +v.toFixed(3)),
    counts: regionCounts.get(code) || { total: 0, bySource: {} },
  };
}
// Alaska crosses the antimeridian — clamp to a sane display box
regions['US-AK'].bounds = [-170, 52, -130, 72];
regions['US-AK'].centroid = [-150, 62];
for (const f of frDepts.features) {
  const code = f.properties.code;
  const b = featBounds(f.geometry);
  regions[code] = {
    name: f.properties.name, level: 'subregion', parent: 'FR', subdivisionTerm: null,
    centroid: [+((b[0] + b[2]) / 2).toFixed(3), +((b[1] + b[3]) / 2).toFixed(3)],
    bounds: b.map(v => +v.toFixed(3)),
    counts: regionCounts.get(code) || { total: 0, bySource: {} },
  };
}

writeFileSync(OUT, JSON.stringify(regions));
const nCountries = Object.values(regions).filter(r => r.level === 'country').length;
const nSub = Object.values(regions).filter(r => r.level === 'subregion').length;
console.log(`[build-regions] wrote regions.json: 1 world + ${nCountries} countries + ${nSub} subregions (${(JSON.stringify(regions).length / 1024).toFixed(0)} KB)`);
console.log('[build-regions] top countries:', [...countryCounts.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 8).map(([k, v]) => `${k}=${v.total}`).join(' '));
