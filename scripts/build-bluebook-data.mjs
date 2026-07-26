// build-bluebook-data.mjs — Project Blue Book "unknowns" layer (BB-#####)
//
// Source: zexiro mirror's NICAP-derived list of the Blue Book cases that USAF
// officially closed as UNKNOWN (raw/sightings/blue_book/sightings.json, 553),
// geocoded via the mirror's correlations.json (455 carry lat/lng for the same ids).
// Public domain (US government records; NICAP list is a factual index).
//
// Per-case NARA links (2026-07-14): each record's sourceUrl deep-links its own
// case file in the NARA catalog via dataSets/uap/crosswalk/blue-book-naid.json
// (built by scripts/bluebook/build-naid-crosswalk.mjs against the sanitized
// series NAID 597821). Unmatched cases fall back to the series page with
// naraMatch:'series' — the card renders an honest note for those. The NICAP
// index link moves to indexUrl (geocoding/index credit).
//
// Usage: node scripts/build-bluebook-data.mjs [--dry-run]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { enrich, parseBlueBookState } from './lib/geo-enrich.mjs';
import { oceanBucket } from './lib/ocean-bucket.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ZEX = join(ROOT, 'dataSets', 'sources', 'uap-disclosure-archive');
const CROSSWALK_PATH = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'blue-book.json');
const OUT_JSON = join(ROOT, 'git', 'data', 'uap-bluebook.json');
const OUT_GEOJSON = join(ROOT, 'git', 'data', 'uap-bluebook.geojson');
const DRY = process.argv.includes('--dry-run');

const SOURCE = 'blue-book';
const SOURCE_AS_OF = '2026-05-10'; // zexiro fetched_at
const LICENSE = 'public-domain (US Government records; USAF Project Blue Book)';

const NAID_XWALK_PATH = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'blue-book-naid.json');
const NARA_SERIES_URL = 'https://catalog.archives.gov/id/597821';

const sightings = JSON.parse(readFileSync(join(ZEX, 'raw', 'sightings', 'blue_book', 'sightings.json'), 'utf8'));
const naidXwalk = existsSync(NAID_XWALK_PATH) ? JSON.parse(readFileSync(NAID_XWALK_PATH, 'utf8')).matches : {};

// Summary overlay (content unification, 2026-07-24): the ~90-word factual summaries
// live in a committed pack keyed by gislink; use them for `summary` so a rebuild does
// not clobber them back to the old templated line. Fallback = the source summary.
const SUMMARY_PACK = join(ROOT, 'dataSets', 'uap', 'summaries', 'blue-book.json');
const summaryPack = existsSync(SUMMARY_PACK) ? JSON.parse(readFileSync(SUMMARY_PACK, 'utf8')).summaries : {};

// Tier-1 accurate thumbnail (D-036): the record's own NARA scan (page 1). NARA's
// public S3 (NARAprodstorage) serves the digitized page with ACAO:* — hotlinkable,
// unlike war.gov's Akamai edge (D-006). PD (§105). URL string only, no bytes
// committed. record-card-manifest gives naId->pages; naid-chunk-map gives the
// bucket chunk (both under dataSets/…/nara-bluebook, built by scripts/bluebook/).
const NARA_S3 = 'https://s3.amazonaws.com/NARAprodstorage/lz/bulk-downloads/uaps/textual-and-microfilm/597821-images-';
const RCM_PATH = join(ROOT, 'dataSets', 'sources', 'nara-bluebook', 'manifests', 'record-card-manifest.json');
const CHUNK_PATH = join(ROOT, 'dataSets', 'uap', 'bluebook-nara', 'naid-chunk-map.json');
const rcm = existsSync(RCM_PATH) ? (JSON.parse(readFileSync(RCM_PATH, 'utf8')).cases || {}) : {};
const naidChunk = existsSync(CHUNK_PATH) ? JSON.parse(readFileSync(CHUNK_PATH, 'utf8')) : {};
function naraScan(naId) {
  const c = rcm[String(naId)], chunk = naidChunk[String(naId)];
  if (!c || !c.pages || !c.pages.length || !chunk) return null;
  // Chunk-5 (302xxx) folders ship JPEG-2000 on S3; browsers can't render .jp2,
  // so a case whose pages are all jp2 gets no thumb (placeholder tile, D-020)
  // while keeping its case link. Local jpg conversions exist only on disk.
  const page = c.pages.find((p) => /\.(jpe?g|png)$/i.test(p));
  return page ? `${NARA_S3}${chunk}/${naId}/${page}` : null;
}
const corr = JSON.parse(readFileSync(join(ZEX, 'raw', 'sightings', 'correlations.json'), 'utf8'));
const geocache = JSON.parse(readFileSync(join(ZEX, 'raw', 'sightings', 'geocache.json'), 'utf8'));
const supplement = JSON.parse(readFileSync(join(ROOT, 'dataSets', 'uap', 'gazetteer-supplement.json'), 'utf8'));

// correlations: keyed object; official.id === sighting.id, official.location may carry lat/lng
const geoById = new Map();
for (const v of Object.values(corr)) {
  const o = v.official;
  if (o && o.source === 'blue_book' && o.location && typeof o.location.lat === 'number') {
    geoById.set(o.id, o.location);
  }
}

// crosswalk (append-only, frozen ids)
mkdirSync(dirname(CROSSWALK_PATH), { recursive: true });
const crosswalk = existsSync(CROSSWALK_PATH) ? JSON.parse(readFileSync(CROSSWALK_PATH, 'utf8')) : {};
let nextN = Object.values(crosswalk).reduce((m, g) => Math.max(m, +g.split('-')[1]), 0) + 1;
let newMints = 0;
const seen = new Set();
const minted = [...sightings].sort((a, b) => (+a.source_id) - (+b.source_id) || a.id.localeCompare(b.id));
for (const s of minted) {
  if (seen.has(s.id)) { console.warn('duplicate source id skipped:', s.id); continue; }
  seen.add(s.id);
  if (!crosswalk[s.id]) { crosswalk[s.id] = `BB-${String(nextN++).padStart(5, '0')}`; newMints++; }
}

// Source-data corrections (NICAP/zexiro transcription errors), applied to the
// record's DISPLAY strings (title/locationName/summary) - the crosswalk keys
// on s.id, so identity is untouched. Each entry documents the evidence.
const TEXT_CORRECTIONS = {
  // Case #682, 1950-03-29: "Marrowhode Lake" is a transcription error - the
  // real place is Marrowbone Lake, Davidson County, Tennessee (user-reported
  // 2026-07-16; no "Marrowhode" exists in any Tennessee gazetteer).
  'blue_book:682': { from: /Marrowhode Lake/g, to: 'Marrowbone Lake' },
};
function applyCorrection(id, s) {
  const c = TEXT_CORRECTIONS[id];
  return (c && s) ? s.replace(c.from, c.to) : s;
}

// Raw ship/aircraft positions ("41'N-35'W (Atlantic)", "37' 25' N 132' 25' E")
// - the apostrophes are degree/minute marks mangled in transcription. Parsed
// directly; minutes present -> city-grade, degrees only -> region-grade.
const DMS_RE = /(\d{1,3})\s*[-°'’"]*\s*(\d{1,2})?\s*["'’]*\s*(N|S)\b[^\dA-Z]*(\d{1,3})\s*[-°'’"]*\s*(\d{1,2})?\s*["'’]*\s*(E|W)\b/i;
function parseDms(name) {
  if (!name) return null;
  const m = DMS_RE.exec(name);
  if (!m) return null;
  const lat = (+m[1] + (m[2] ? +m[2] / 60 : 0)) * (m[3].toUpperCase() === 'S' ? -1 : 1);
  const lng = (+m[4] + (m[5] ? +m[5] / 60 : 0)) * (m[6].toUpperCase() === 'W' ? -1 : 1);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat: +lat.toFixed(4), lng: +lng.toFixed(4), precision: (m[2] || m[5]) ? 'city' : 'region' };
}

const SEA = /\b(sea|ocean|gulf|strait|atlantic|pacific|mediterranean|bay)\b/i;
// A water word inside a SETTLEMENT name is part of a place on land, not a body of
// water: "North Bay, Ontario", "Goose Bay, Labrador", "Ocean Springs, Mississippi"
// and "Cold Bay AFS, Alaska" are towns, and a bare /\bbay\b/ wrongly flew them out
// to sea. The tell is a comma-separated administrative region after the name. A
// parenthetical water body ("41'N-35'W (Atlantic)") is still a genuine over-water
// position, so it survives the guard.
const SETTLEMENT = /,\s*\w/;
const PAREN_WATER = /\((sea|ocean|atlantic|pacific|gulf|mediterranean)[^)]*\)/i;
const isSea = (name) => !!name && SEA.test(name) && (!SETTLEMENT.test(name) || PAREN_WATER.test(name));

const records = {};
const dedupe = new Set();
for (const s of sightings) {
  if (dedupe.has(s.id)) continue;
  dedupe.add(s.id);
  const gislink = crosswalk[s.id];
  const rawLocName = (s.location && s.location.name) || null;
  const locName = applyCorrection(s.id, rawLocName);
  let lat = null, lng = null, precision = 'none', geoSource = 'none';
  const g = geoById.get(s.id);
  const dms = parseDms(rawLocName);
  if (g) { lat = g.lat; lng = g.lng; precision = 'city'; geoSource = 'zexiro-correlations'; }
  else if (rawLocName && geocache[rawLocName] && typeof geocache[rawLocName].lat === 'number') {
    ({ lat, lng } = geocache[rawLocName]); precision = 'city'; geoSource = 'zexiro-geocache';
  } else if (dms) {
    ({ lat, lng, precision } = dms); geoSource = 'parsed-position';
  } else if (locName && supplement[locName]) {
    ({ lat, lng } = supplement[locName]); precision = supplement[locName].precision || 'region'; geoSource = 'gazetteer-supplement';
  }
  const domain = isSea(locName) ? 'sea' : 'air';
  // PIP-first country attribution (2026-07-16): forceCountry:'US' mislabeled
  // 45 pinned foreign cases (Santiago, New Delhi, Kadena…) as isoCountry US.
  // Pinned records answer to the polygon they sit in; pinless non-sea records
  // keep the US default (a USAF domestic index) with the state parsed from
  // the location text when possible.
  const geo = enrich({ lat, lng, locationName: locName });
  if (!geo.isoCountry && domain !== 'sea') {
    geo.isoCountry = 'US';
    if (!geo.regionCode) geo.regionCode = parseBlueBookState(locName);
  }
  // Open-water cases get the OC ("Oceanic") display bucket so they are reachable
  // from a card instead of only as a pin on empty sea (2026-07-25). Coastal sea
  // cases that already carry a country (BB-00040 off Nicaragua) keep their nation.
  if (!geo.regionCode) {
    const oc = oceanBucket({ domain, isoCountry: geo.isoCountry });
    if (oc) geo.regionCode = oc;
  }
  const naid = naidXwalk[gislink]; // {naId, tier, title} or undefined
  records[gislink] = {
    gislink,
    title: applyCorrection(s.id, s.title), // "USAF Blue Book case #N - Place (date)" - factual label
    source: SOURCE,
    sourceRecordId: s.id,
    agency: 'US Air Force (Project Blue Book)',
    recordType: 'case',
    caseNumber: s.raw && s.raw.case_number,
    eventDate: s.occurred_at || null,
    eventPrecision: s.occurred_at_precision || null,
    locationName: locName,
    lat, lng, geoPrecision: precision, geoSource,
    isoCountry: geo.isoCountry, regionCode: geo.regionCode,
    domain,
    classification: 'UNKNOWN (unexplained after USAF investigation)',
    summary: summaryPack[gislink] || applyCorrection(s.id, s.summary || ''),
    // media carries the Tier-1 NARA scan thumb (page 1) when this case has a
    // digitized record card; the tile still LINKS to the catalog page (sourceUrl).
    // Empty when unmatched — the tile falls back to the placeholder (D-020).
    media: naid && naraScan(naid.naId)
      ? [{ type: 'report', url: naid ? `https://catalog.archives.gov/id/${naid.naId}` : NARA_SERIES_URL, thumb: naraScan(naid.naId) }]
      : [],
    // The source of record is the NARA case file. Matched cases deep-link it;
    // the rest link the sanitized series page (naraMatch 'series' -> honest
    // card note). NICAP's list remains credited as the index via indexUrl.
    sourceUrl: naid ? `https://catalog.archives.gov/id/${naid.naId}` : NARA_SERIES_URL,
    naraNaid: naid ? naid.naId : null,
    naraMatch: naid ? 'case' : 'series',
    indexUrl: s.source_url || null,
    sourceAsOf: SOURCE_AS_OF,
    license: LICENSE,
  };
}

// geojson with the golden-angle collision spread (same rule as wargov)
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

const withNaid = Object.values(records).filter((r) => r.naraNaid).length;
const meta = {
  source: SOURCE, sourceAsOf: SOURCE_AS_OF,
  records: Object.keys(records).length, mappable: features.length,
  wikiOnly: Object.keys(records).length - features.length, newMints,
  withNaid, seriesFallback: Object.keys(records).length - withNaid,
};
console.log('[build-bluebook]', JSON.stringify(meta));
if (!DRY) {
  writeFileSync(CROSSWALK_PATH, JSON.stringify(crosswalk, null, 1));
  writeFileSync(OUT_JSON, JSON.stringify({ _meta: meta, records }));
  writeFileSync(OUT_GEOJSON, JSON.stringify({ type: 'FeatureCollection', features }));
  console.log(`[build-bluebook] wrote uap-bluebook.json (${(JSON.stringify(records).length / 1024).toFixed(0)} KB) + ${features.length} features`);
}
