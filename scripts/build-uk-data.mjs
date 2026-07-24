// build-uk-data.mjs — UK MoD UFO files layer (UK-####).
//
// Two record types from one source (The National Archives, Kew):
//   case — 4 hand-curated marquee incidents (dataSets/sources/uk-tna/
//          marquee-cases.json) with precise pins and our own gloss.
//   file — TNA Discovery catalogue records of MoD UFO files (records.json,
//          harvested by scripts/uk/fetch-tna-discovery.mjs). File-level
//          covering dates cannot honestly pin a sighting -> card-only.
// Only OPEN records ship (closureStatus 'O') so every deep link resolves;
// the build logs what it excluded.
//
// Rights: catalogue metadata is reusable under the Open Government Licence
// v3.0 (attribution required — carried in `license` and the card's
// provenance). Page images are NOT freely reusable and are never fetched or
// re-hosted; cards link out to the Discovery record.
//
// Usage: node scripts/build-uk-data.mjs [--dry-run]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { enrich } from './lib/geo-enrich.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'dataSets', 'sources', 'uk-tna');
const CROSSWALK_PATH = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'uk-tna.json');
const OUT_JSON = join(ROOT, 'git', 'data', 'uap-uk.json');
const OUT_GEOJSON = join(ROOT, 'git', 'data', 'uap-uk.geojson');
const DRY = process.argv.includes('--dry-run');

const SOURCE = 'uk-tna';
const LICENSE_META = 'Open Government Licence v3.0 (TNA catalogue metadata); Crown copyright records';
const DISCOVERY = 'https://discovery.nationalarchives.gov.uk/details/r/';

const harvest = JSON.parse(readFileSync(join(SRC, 'records.json'), 'utf8'));
const marquee = JSON.parse(readFileSync(join(SRC, 'marquee-cases.json'), 'utf8'));
const SOURCE_AS_OF = harvest._meta.fetched;

const open = harvest.records.filter((r) => r.closureStatus === 'O');
const excluded = harvest.records.length - open.length;
console.log(`[build-uk] ${harvest.records.length} harvested file records; shipping ${open.length} open, excluding ${excluded} closed/retained`);

// crosswalk (append-only, frozen ids). Source ids: marquee curatorId, files C-id.
mkdirSync(dirname(CROSSWALK_PATH), { recursive: true });
const crosswalk = existsSync(CROSSWALK_PATH) ? JSON.parse(readFileSync(CROSSWALK_PATH, 'utf8')) : {};
let nextN = Object.values(crosswalk).reduce((m, g) => Math.max(m, +g.split('-')[1]), 0) + 1;
let newMints = 0;
const mintOrder = [
  ...marquee.cases.map((c) => c.curatorId),
  ...open.map((r) => r.id).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
];
for (const id of mintOrder) {
  if (!crosswalk[id]) { crosswalk[id] = `UK-${String(nextN++).padStart(4, '0')}`; newMints++; }
}

// DD/MM/YYYY -> ISO
const iso = (d) => {
  const m = (d || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

const records = {};

for (const c of marquee.cases) {
  const gislink = crosswalk[c.curatorId];
  const geo = enrich({ lat: c.lat, lng: c.lng, forceCountry: 'GB' });
  records[gislink] = {
    gislink,
    title: c.name,
    source: SOURCE,
    sourceRecordId: c.curatorId,
    agency: 'UK Ministry of Defence',
    recordType: 'case',
    caseNumber: c.reference,
    eventDate: c.date,
    locationName: c.place,
    lat: c.lat, lng: c.lng, geoPrecision: 'exact', geoSource: 'curated',
    isoCountry: geo.isoCountry, regionCode: geo.regionCode,
    domain: 'air',
    summary: c.gloss,
    media: [],
    sourceUrl: DISCOVERY + c.discoveryId,
    sourceAsOf: marquee._meta.curated,
    license: LICENSE_META,
  };
}

for (const r of open) {
  const gislink = crosswalk[r.id];
  const start = iso(r.startDate);
  records[gislink] = {
    gislink,
    title: `${r.reference} — ${(r.title || 'UFO file').replace(/\s+/g, ' ').trim()}`,
    source: SOURCE,
    sourceRecordId: r.id,
    agency: 'UK Ministry of Defence',
    recordType: 'file',
    caseNumber: r.reference,
    eventDate: start,
    eventPrecision: 'range',
    coveringDates: r.coveringDates || null,
    locationName: null,
    lat: null, lng: null, geoPrecision: 'none', geoSource: 'none',
    isoCountry: 'GB', regionCode: null,
    domain: 'air',
    // The Discovery description is OGL-licensed catalogue metadata — quotable.
    summary: r.description && r.description !== r.title ? r.description : null,
    media: [],
    sourceUrl: DISCOVERY + r.id,
    sourceAsOf: SOURCE_AS_OF,
    license: LICENSE_META,
  };
}

// geojson: marquee pins only (file records are honestly card-only)
const features = Object.values(records).filter((r) => typeof r.lat === 'number').map((rec) => ({
  type: 'Feature',
  properties: {
    gislink: rec.gislink, name: rec.title, source: SOURCE, domain: rec.domain,
    geoPrecision: rec.geoPrecision, decade: rec.eventDate ? `${rec.eventDate.slice(0, 3)}0s` : null,
    jittered: false, isoCountry: rec.isoCountry, regionCode: rec.regionCode,
  },
  geometry: { type: 'Point', coordinates: [rec.lng, rec.lat] },
}));

const meta = {
  source: SOURCE, sourceAsOf: SOURCE_AS_OF,
  records: Object.keys(records).length, mappable: features.length,
  wikiOnly: Object.keys(records).length - features.length,
  newMints, excludedClosed: excluded,
};
console.log('[build-uk]', JSON.stringify(meta));
if (!DRY) {
  writeFileSync(CROSSWALK_PATH, JSON.stringify(crosswalk, null, 1));
  writeFileSync(OUT_JSON, JSON.stringify({ _meta: meta, records }));
  writeFileSync(OUT_GEOJSON, JSON.stringify({ type: 'FeatureCollection', features }));
  console.log(`[build-uk] wrote uap-uk.json (${(JSON.stringify(records).length / 1024).toFixed(0)} KB) + ${features.length} features`);
}
