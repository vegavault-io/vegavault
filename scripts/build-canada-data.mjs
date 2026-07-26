// build-canada-data.mjs — Library and Archives Canada "Canada's UFOs" layer
// (CAN-#####).
//
// Source: dataSets/sources/canada-lac/items.json (parsed from our defensive
// mirror of the frozen LAC database — see scripts/canada/). The record grain
// is the SIGHTING EVENT: item pages grouped by (sighting date | place |
// province). `isn` turned out to be a file/collection id (77 uniques across
// 5,493 pages) and MIKAN a collection number (6 uniques) — neither identifies
// a sighting. Pages with no readable sighting date stay OUT of the record
// layer (they are preserved in the mirror; counted in _meta.pagesUnassigned).
//
// Rights (date-based; the source exposes no per-item rights flag): Canadian
// Crown copyright runs ~50 years, so records dated ≤1975 are public domain by
// age; later records carry a Crown-copyright fair-dealing posture. We publish
// bare facts + our own gloss either way (never LAC's transcription text).
//
// Geocoding: cached Nominatim (scripts/lib/nominatim-geocode.mjs) on
// place+province; unresolved -> honest card-only. Geocoding © OpenStreetMap
// contributors.
//
// Usage: node scripts/build-canada-data.mjs [--dry-run]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { enrich } from './lib/geo-enrich.mjs';
import { geocodePlaces, cacheKey } from './lib/nominatim-geocode.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'dataSets', 'sources', 'canada-lac');
const CROSSWALK_PATH = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'canada-lac.json');
const OUT_JSON = join(ROOT, 'git', 'data', 'uap-canada.json');
const OUT_GEOJSON = join(ROOT, 'git', 'data', 'uap-canada.geojson');
const DRY = process.argv.includes('--dry-run');

const SOURCE = 'canada-lac';
const OLD_BASE = 'https://www.collectionscanada.gc.ca/databases/ufo/001057-119.01-e.php';
const NEW_SEARCH = 'https://recherche-collection-search.bac-lac.gc.ca/eng/Home/Search?q=';

const PROVINCE_NAMES = {
  AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick',
  NFLD: 'Newfoundland and Labrador', NWT: 'Northwest Territories', NS: 'Nova Scotia',
  Nunavut: 'Nunavut', ON: 'Ontario', PEI: 'Prince Edward Island', QC: 'Quebec',
  SK: 'Saskatchewan', YT: 'Yukon',
};

// 516 item pages carry the province INSIDE `place` ("Fort Smith, NWT") with an
// empty province field - those groups were never even geocoded (2026-07-16).
// The tail spellings observed in the data map to province codes here. Parsing
// affects GEOCODING + DISPLAY ONLY: the grouping key (record identity) is
// computed from the raw fields above and must never change (newMints gate).
const PROV_ALIASES = {
  nfld: 'NFLD', newfoundland: 'NFLD', 'newfoundland and labrador': 'NFLD', labrador: 'NFLD',
  nwt: 'NWT', 'n w t': 'NWT', 'northwest territories': 'NWT',
  pei: 'PEI', 'p e i': 'PEI', 'prince edward island': 'PEI',
  ont: 'ON', on: 'ON', ontario: 'ON',
  que: 'QC', quebec: 'QC', pq: 'QC',
  sask: 'SK', saskatchewan: 'SK',
  alta: 'AB', alberta: 'AB',
  man: 'MB', manitoba: 'MB',
  bc: 'BC', 'b c': 'BC', 'british columbia': 'BC',
  nb: 'NB', 'n b': 'NB', 'new brunswick': 'NB',
  ns: 'NS', 'n s': 'NS', 'nova scotia': 'NS',
  yukon: 'YT', yt: 'YT', nunavut: 'Nunavut',
};
const normTail = (s) => s.toLowerCase().replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim();
function parseCanadaPlace(place, province) {
  if (province || !place) return { placeClean: place || null, provClean: province || null };
  const m = place.match(/^(.*?),\s*([A-Za-z.' ]+?)\s*$/);
  if (m) {
    const code = PROV_ALIASES[normTail(m[2])];
    if (code) return { placeClean: m[1].trim(), provClean: code };
  }
  return { placeClean: place, provClean: null };
}
// Curated corrections for typos/historic spellings in the source ("Clagary").
// Keys are normalized place strings; values are the modern queryable name.
// Applied to the GEOCODING QUERY only - locationName keeps the source spelling.
const PLACE_ALIAS_PATH = join(ROOT, 'dataSets', 'uap', 'geo', 'canada-place-aliases.json');
const placeAliases = existsSync(PLACE_ALIAS_PATH) ? JSON.parse(readFileSync(PLACE_ALIAS_PATH, 'utf8')) : {};
const normPlace = (s) => (s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
function queryPlace(placeClean) {
  if (!placeClean) return null;
  // "Vidor Dist." / "Inuvik Detachment" - the suffix defeats the gazetteer.
  const stripped = placeClean.replace(/\s+(Dist\.?|District|Detachment|Area|Region)$/i, '').trim();
  return placeAliases[normPlace(stripped)] || stripped;
}

const data = JSON.parse(readFileSync(join(SRC, 'items.json'), 'utf8'));
const SOURCE_AS_OF = data._meta.parsed;

// Tier-1/Tier-2 thumbnails (D-036). LAC serves each digitized page over https
// with ACAO:* — hotlinkable. image-manifest.json (committed) already maps
// <isn>-<page> -> the direct scan URL, fetched 2026-07-16. ≤1975 pages are PD by
// age → shown ACCURATE (Tier 1, hotlinked). >1975 pages are Crown © → shown as a
// single DEGRADED teaser (Tier 2) generated from the local scan by
// scripts/degrade-teasers.mjs; here we only assign the deterministic teaser path.
const IMG_MANIFEST_PATH = join(SRC, 'manifests', 'image-manifest.json');
const imScan = existsSync(IMG_MANIFEST_PATH) ? (JSON.parse(readFileSync(IMG_MANIFEST_PATH, 'utf8')).images || {}) : {};
function lacScanHttps(pg) {
  const e = imScan[`${pg.isn}-${pg.page}`];
  return (e && e.status === 200 && e.src) ? String(e.src).replace(/^http:/, 'https:') : null;
}

// group item pages by (sighting date | place | province) -> one sighting record
const slug = (s) => (s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const groups = new Map();
let pagesUnassigned = 0;
for (const it of data.items) {
  if (!it.sightingDate) { pagesUnassigned++; continue; }
  const key = `${it.sightingDate}|${slug(it.place) || 'unrecorded'}|${it.province || ''}`;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(it);
}

// crosswalk (append-only): source id = the deterministic sighting key
mkdirSync(dirname(CROSSWALK_PATH), { recursive: true });
const crosswalk = existsSync(CROSSWALK_PATH) ? JSON.parse(readFileSync(CROSSWALK_PATH, 'utf8')) : {};
let nextN = Object.values(crosswalk).reduce((m, g) => Math.max(m, +g.split('-')[1]), 0) + 1;
let newMints = 0;
for (const key of [...groups.keys()].sort()) {
  if (!crosswalk[key]) { crosswalk[key] = `CAN-${String(nextN++).padStart(5, '0')}`; newMints++; }
}

// geocode unique place+province pairs (cached; only misses hit the network).
// Embedded-province places are parsed first; unresolved-but-province-known
// records fall back to the PROVINCE's own representative point (region
// precision) - honest coarse truth instead of no pin at all.
const queries = [];
for (const pages of groups.values()) {
  const p = pages[0];
  const { placeClean, provClean } = parseCanadaPlace(p.place, p.province);
  const qp = queryPlace(placeClean);
  if (qp && provClean) queries.push({ place: qp, admin: PROVINCE_NAMES[provClean] || provClean, cc: 'ca' });
  if (provClean) queries.push({ place: PROVINCE_NAMES[provClean] || provClean, admin: '', cc: 'ca' });
}
const geocoded = await geocodePlaces(queries);

const records = {};
for (const [key, pages] of groups) {
  const gislink = crosswalk[key];
  const p = pages[0];
  const year = p.sightingDate ? +p.sightingDate.slice(0, 4) : (p.documentDate ? +p.documentDate.slice(0, 4) : null);
  const pd = year != null && year <= 1975;
  const { placeClean, provClean } = parseCanadaPlace(p.place, p.province);
  let lat = null, lng = null, precision = 'none', geoSource = 'none';
  const qp = queryPlace(placeClean);
  if (qp && provClean) {
    const hit = geocoded.get(cacheKey(qp, PROVINCE_NAMES[provClean] || provClean, 'ca'));
    if (hit) { lat = hit.lat; lng = hit.lng; precision = 'city'; geoSource = 'nominatim'; }
  }
  if (lat == null && provClean) {
    const hit = geocoded.get(cacheKey(PROVINCE_NAMES[provClean] || provClean, '', 'ca'));
    if (hit) { lat = hit.lat; lng = hit.lng; precision = 'region'; geoSource = 'nominatim'; }
  }
  const geo = enrich({ lat, lng, forceCountry: 'CA' });
  const provName = provClean ? (PROVINCE_NAMES[provClean] || provClean) : null;
  const locName = placeClean ? `${placeClean}${provName ? ', ' + provName : ''}` : provName || null;
  records[gislink] = {
    gislink,
    title: `LAC UFO sighting — ${locName || 'location unrecorded'}${p.sightingDate ? ` (${p.sightingDate})` : ''}`,
    source: SOURCE,
    sourceRecordId: key,
    agency: p.recordGroup || 'Government of Canada',
    recordType: 'case',
    caseNumber: p.recordNumber || null,   // the LAC file citation (MIKAN is per-collection)
    eventDate: p.sightingDate || null,
    eventPrecision: p.sightingDatePrecision || null,
    locationName: locName,
    lat, lng, geoPrecision: precision, geoSource,
    isoCountry: geo.isoCountry || 'CA', regionCode: geo.regionCode,
    domain: 'air',
    summary: `A sighting of unidentified aerial object(s)${locName ? ` near ${locName}` : ''}${p.sightingDate ? ` on ${p.sightingDate}` : ''} was reported to Canadian authorities; ${pages.length} digitized document page${pages.length === 1 ? '' : 's'} from the ${p.recordGroup || 'government'} files are held by Library and Archives Canada.`,
    // One image per digitized page (capped), pointing at LAC's image VIEWER
    // (001057-119.02 — the item page's "View image" link; same params). The
    // card's file tiles open these; the Source badge keeps the item page.
    // ≤1975 (pd): each tile carries its ACCURATE scan (Tier 1, hotlinked).
    // >1975: ONE tile with a DEGRADED teaser (Tier 2) — the viewer url keeps the
    // isn/page params so degrade-teasers.mjs can find the local scan to render.
    media: pd
      ? pages.slice(0, 6).filter((pg) => pg.itemUrl).map((pg) => {
          const m = { type: 'image', url: pg.itemUrl.replace('001057-119.01-e.php', '001057-119.02-e.php') };
          const s = lacScanHttps(pg);
          if (s) m.thumb = s;
          return m;
        })
      : (() => {
          const p0 = pages.find((pg) => pg.itemUrl) || p;
          return [{ type: 'image', url: (p0.itemUrl || `${OLD_BASE}?isn_id_nbr=${p0.isn}&page_id_nbr=${p0.page}`).replace('001057-119.01-e.php', '001057-119.02-e.php'), thumb: `thumbnails/teasers/${gislink}.webp` }];
        })(),
    sourceUrl: p.itemUrl || `${OLD_BASE}?isn_id_nbr=${p.isn}&page_id_nbr=${p.page}`,
    indexUrl: p.mikan ? NEW_SEARCH + encodeURIComponent(p.mikan) : null,
    docPages: pages.length,
    sourceAsOf: SOURCE_AS_OF,
    license: pd
      ? 'Canadian Crown copyright expired (50-year term) — public domain by age'
      : 'Crown copyright (Canada) — facts + our own gloss under non-commercial fair dealing',
  };
}

// geojson with the shared golden-angle collision spread
const byCoord = new Map();
const features = [];
for (const rec of Object.values(records)) {
  if (typeof rec.lat !== 'number') continue;
  const key = `${rec.lat.toFixed(4)},${rec.lng.toFixed(4)}`;
  const n = byCoord.get(key) || 0;
  byCoord.set(key, n + 1);
  let lat = rec.lat, lng = rec.lng, jittered = false;
  if (n > 0) {
    const angle = (n * 137.5) * Math.PI / 180;
    const rad = 0.12 + 0.03 * n;
    lat += rad * Math.sin(angle); lng += rad * Math.cos(angle);
    jittered = true;
  }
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
  source: SOURCE, sourceAsOf: SOURCE_AS_OF,
  records: Object.keys(records).length, mappable: features.length,
  wikiOnly: Object.keys(records).length - features.length, newMints,
  publicDomainByAge: Object.values(records).filter((r) => /public domain/.test(r.license)).length,
  pagesUnassigned,
};
console.log('[build-canada]', JSON.stringify(meta));
if (!DRY) {
  writeFileSync(CROSSWALK_PATH, JSON.stringify(crosswalk, null, 1));
  writeFileSync(OUT_JSON, JSON.stringify({ _meta: meta, records }));
  writeFileSync(OUT_GEOJSON, JSON.stringify({ type: 'FeatureCollection', features }));
  console.log(`[build-canada] wrote uap-canada.json (${(JSON.stringify(records).length / 1048576).toFixed(2)} MB) + ${features.length} features`);
}
