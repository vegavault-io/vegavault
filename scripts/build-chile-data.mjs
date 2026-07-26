// build-chile-data.mjs — Chile SEFAA/DGAC anomalous-phenomena layer (CL-####).
//
// Scope: RELATO ONLY (owner decision 2026-07-17). SEFAA has no "unexplained
// after investigation" tier; Relato = testimony closed for lack of investigable
// evidence — the closest analogue to the atlas's insufficient-data editorial
// scope (like GEIPAN-C). Identified / Explicado / Falso / Extranjero are dropped
// but keep their minted CL ids reserved in the append-only crosswalk, so a later
// SEFAA reclassification resurfaces under its original id.
//
// Rights (Bucket C — foreign gov, rights-unstated, INGEST_CHILE_NASA_FAA §1):
// case text reproduced as SEFAA's attributed content under non-commercial
// fair-use + notice-and-takedown (D-030). The Spanish narrative is DB-only
// (chile-bodies.json, gitignored) with an English translation (D-032); the
// public git/data blob carries facts + our own English gloss only.
//
// Coordinates: many SEFAA reports print an explicit study coordinate in DMS —
// those pin exactly (geoSource 'sefaa-report'). Otherwise the place is geocoded
// via the shared cached Nominatim pass (© OSM). No confident location → card-only.
//
// Input: scratchpad extraction outputs merged by the assemble step into
// dataSets/sources/chile-sefaa/cases.json. Usage: node scripts/build-chile-data.mjs [--dry-run]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { geocodePlaces, cacheKey } from './lib/nominatim-geocode.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'dataSets', 'sources', 'chile-sefaa');
const CROSSWALK_PATH = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'chile-sefaa.json');
const OUT_JSON = join(ROOT, 'git', 'data', 'uap-chile.json');
const OUT_GEOJSON = join(ROOT, 'git', 'data', 'uap-chile.geojson');
const BODIES_PATH = join(ROOT, 'dataSets', 'uap', 'card-bodies', 'chile-bodies.json');
const DRY = process.argv.includes('--dry-run');

const SOURCE = 'chile-sefaa';
const SOURCE_AS_OF = '2026-07-17';
const LICENSE = 'SEFAA / DGAC (Chile) — case text reproduced as attributed content under non-commercial fair-use + notice-and-takedown (D-030); facts tier in the public repo';

// Representative points for region-level fallback (approx centroids).
const REGION_PT = {
  'arica y parinacota': [-18.48, -69.9], 'tarapaca': [-20.2, -69.4], 'antofagasta': [-23.65, -69.4],
  'atacama': [-27.5, -70.0], 'coquimbo': [-30.0, -71.0], 'valparaiso': [-33.05, -71.0],
  'metropolitana': [-33.45, -70.66], 'ohiggins': [-34.5, -71.0], 'maule': [-35.6, -71.6],
  'nuble': [-36.7, -72.1], 'biobio': [-37.3, -72.5], 'araucania': [-38.7, -72.6],
  'los rios': [-39.8, -72.7], 'los lagos': [-41.5, -72.9], 'aysen': [-45.6, -72.1],
  'magallanes': [-53.0, -71.0],
};
const rnorm = (s) => (s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/^(region( de| del)?|de|del)\s+/g, '').replace(/[^a-z ]/g, '').trim();

// tolerant Chilean sighting-date parse -> ISO where possible, else keep raw year
function parseDate(raw) {
  if (!raw) return { iso: null, prec: 'none' };
  const s = String(raw).trim();
  let m = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/); // DD-MM-YYYY
  if (m) return { iso: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, prec: 'day' };
  m = s.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/); // YYYY-MM-DD
  if (m) return { iso: `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`, prec: 'day' };
  const MES = { enero: '01', febrero: '02', marzo: '03', abril: '04', mayo: '05', junio: '06', julio: '07', agosto: '08', septiembre: '09', setiembre: '09', octubre: '10', noviembre: '11', diciembre: '12' };
  m = s.toLowerCase().match(/(\d{1,2})?\s*(?:de\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s*(?:de\s+)?(\d{4})/);
  if (m) return m[1] ? { iso: `${m[3]}-${MES[m[2]]}-${m[1].padStart(2, '0')}`, prec: 'day' } : { iso: `${m[3]}-${MES[m[2]]}`, prec: 'month' };
  const y = s.match(/\b(19\d{2}|20\d{2})\b/); // first plausible year
  if (y) return { iso: y[1], prec: 'year' };
  return { iso: null, prec: 'none' };
}

const cases = JSON.parse(readFileSync(join(SRC, 'cases.json'), 'utf8')).cases;
const manifest = JSON.parse(readFileSync(join(SRC, 'manifests', 'fetch-manifest.json'), 'utf8'));
const urlByFile = {};
for (const [url, e] of Object.entries(manifest.pdfs)) if (e.file) urlByFile[e.file.split('/').pop()] = url;

// D-045: once we re-host the case PDFs on Supabase Storage (SEFAA's own URLs are
// ~69% dead), scripts/chile/upload-pdfs-to-storage.mjs writes gislink -> public URL
// here. When present it overrides the SEFAA URL, so links always resolve and the
// viewer can open them in-app. Absent → the SEFAA URL is used (may 404).
const STORAGE_MAP_PATH = join(ROOT, 'dataSets', 'uap', 'chile-storage-map.json');
const storageMap = existsSync(STORAGE_MAP_PATH) ? JSON.parse(readFileSync(STORAGE_MAP_PATH, 'utf8')) : {};

const RELATO = cases.filter((c) => rnorm(c.classification) === 'relato');

// crosswalk (append-only): id = caso number (fallback to file)
mkdirSync(dirname(CROSSWALK_PATH), { recursive: true });
const crosswalk = existsSync(CROSSWALK_PATH) ? JSON.parse(readFileSync(CROSSWALK_PATH, 'utf8')) : {};
let nextN = Object.values(crosswalk).reduce((m, g) => Math.max(m, +g.split('-')[1]), 0) + 1;
let newMints = 0;
const key = (c) => `caso-${c.caso || c.file}`;
// mint for ALL classified cases so dropped ids stay reserved (append-only)
for (const c of cases.sort((a, b) => key(a).localeCompare(key(b)))) {
  if (!crosswalk[key(c)]) { crosswalk[key(c)] = `CL-${String(nextN++).padStart(4, '0')}`; newMints++; }
}

// geocode Relato places lacking explicit coords (cached Nominatim, Chile)
const queries = [];
for (const c of RELATO) if (!(c.lat && c.lng) && c.place) queries.push({ place: c.place, admin: c.region || '', cc: 'cl' });
const geocoded = await geocodePlaces(queries);

const records = {};
const bodies = {};
for (const c of RELATO) {
  const gislink = crosswalk[key(c)];
  const d = parseDate(c.date);
  let lat = null, lng = null, precision = 'none', geoSource = 'none';
  if (typeof c.lat === 'number' && typeof c.lng === 'number' && Math.abs(c.lat) <= 90 && Math.abs(c.lng) <= 180) {
    lat = c.lat; lng = c.lng; precision = 'exact'; geoSource = 'sefaa-report';
  } else if (c.place) {
    const hit = geocoded.get(cacheKey(c.place, c.region || '', 'cl'));
    if (hit) { lat = hit.lat; lng = hit.lng; precision = 'city'; geoSource = 'nominatim'; }
  }
  if (lat == null && c.region && REGION_PT[rnorm(c.region)]) {
    [lat, lng] = REGION_PT[rnorm(c.region)]; precision = 'region'; geoSource = 'region-centroid';
  }
  const locName = c.place ? `${c.place}${c.region ? ', ' + c.region : ''}` : (c.region || null);
  const gloss = `A sighting reported to Chile's SEFAA/DGAC${locName ? ` near ${locName}` : ''}${c.date ? ` (${c.date})` : ''}, classified “Relato” (testimony recorded without a determined explanation).`;
  records[gislink] = {
    gislink,
    title: `SEFAA report ${c.caso || ''}`.trim() + (locName ? ` — ${locName}` : ''),
    source: SOURCE,
    sourceRecordId: key(c),
    agency: 'SEFAA / DGAC (Chile)',
    recordType: 'case',
    eventDate: d.iso,
    eventPrecision: d.prec,
    locationName: locName,
    lat, lng, geoPrecision: precision, geoSource,
    isoCountry: 'CL', regionCode: null,
    domain: 'air',
    classification: 'Relato (testimony) — SEFAA/DGAC',
    caseNumber: c.caso || null,
    summary: gloss,
    // Bucket C (D-030): the SEFAA PDF is rights-reserved and cannot be shown
    // faithfully, so the card shows a DEGRADED teaser (Tier 2, D-036) — a
    // blurred+sliced page-1 render that entices the click without substituting.
    // Generated by degrade-teasers.mjs from the local PDF (basename of sourceUrl);
    // here we only assign the deterministic path. No PDF → no teaser → placeholder.
    media: (storageMap[gislink] || urlByFile[c.file])
      ? [{ type: 'document', url: storageMap[gislink] || urlByFile[c.file], thumb: `thumbnails/teasers/${gislink}.webp` }]
      : [],
    sourceUrl: storageMap[gislink] || urlByFile[c.file] || null,
    sourceAsOf: SOURCE_AS_OF,
    license: LICENSE,
  };
  if (c.narrative && c.narrative.trim().length > 40) bodies[key(c)] = c.narrative.trim();
}

// geojson with the shared golden-angle collision spread
const byCoord = new Map();
const features = [];
for (const rec of Object.values(records)) {
  if (typeof rec.lat !== 'number') continue;
  const k = `${rec.lat.toFixed(4)},${rec.lng.toFixed(4)}`;
  const n = byCoord.get(k) || 0; byCoord.set(k, n + 1);
  let lat = rec.lat, lng = rec.lng, jittered = false;
  if (n > 0) { const a = (n * 137.5) * Math.PI / 180, r = 0.12 + 0.03 * n; lat += r * Math.sin(a); lng += r * Math.cos(a); jittered = true; }
  features.push({
    type: 'Feature',
    properties: {
      gislink: rec.gislink, name: rec.title, source: SOURCE, domain: rec.domain,
      geoPrecision: rec.geoPrecision, decade: rec.eventDate ? `${rec.eventDate.slice(0, 3)}0s` : null, jittered,
      isoCountry: rec.isoCountry, regionCode: rec.regionCode,
    },
    geometry: { type: 'Point', coordinates: [+lng.toFixed(5), +lat.toFixed(5)] },
  });
}

const meta = {
  source: SOURCE, sourceAsOf: SOURCE_AS_OF, scope: 'Relato only',
  casesTotal: cases.length, relato: RELATO.length,
  records: Object.keys(records).length, mappable: features.length,
  exactCoords: Object.values(records).filter((r) => r.geoSource === 'sefaa-report').length,
  wikiOnly: Object.keys(records).length - features.length, newMints,
};
console.log('[build-chile]', JSON.stringify(meta));
if (!DRY) {
  writeFileSync(CROSSWALK_PATH, JSON.stringify(crosswalk, null, 1));
  writeFileSync(OUT_JSON, JSON.stringify({ _meta: meta, records }));
  writeFileSync(OUT_GEOJSON, JSON.stringify({ type: 'FeatureCollection', features }));
  mkdirSync(dirname(BODIES_PATH), { recursive: true });
  writeFileSync(BODIES_PATH, JSON.stringify({ _meta: { generated: SOURCE_AS_OF, source: SOURCE, cases: Object.keys(bodies).length, note: 'SEFAA case narratives (Spanish), © SEFAA/DGAC, attributed content under D-030. GITIGNORED — DB-only.' }, bodies }, null, 1));
  console.log(`[build-chile] wrote uap-chile.json + ${features.length} features + ${Object.keys(bodies).length} bodies`);
}
