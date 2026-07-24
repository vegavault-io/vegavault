// build-geipan-data.mjs — GEIPAN thin layer (GEI-####)
//
// COMPLIANCE (D-030, COMPLIANCE.md §0.5/§2.1 — supersedes the facts-only rule):
// This script still emits ONLY bare facts (id, date, place, classification,
// coordinates) plus our own gloss into the PUBLIC git/data blob — narrative
// text never ships in the repo. The narrative columns ("Détails",
// "Identification") ARE now reproduced as CNES's attributed content, but only
// via the DB-only, gitignored body pack (scripts/build-geipan-bodies.mjs →
// update_card_bodies RPC), under non-commercial fair-use + notice-and-takedown
// with CNES © acknowledged. Every card deep-links to the GEIPAN case page and
// carries the CNES notice verbatim.
//
// Source: dataSets/sources/geipan/export_cas_2026-06-25.xlsx (official bulk
// export, fetched 2026-07-12 from cnes-geipan.fr /en/cnes/export/cas).
//
// Usage: node scripts/build-geipan-data.mjs [--dry-run]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import { enrich } from './lib/geo-enrich.mjs';

const require = createRequire(import.meta.url);
const XLSX = require('c:/Users/rtnal/Nextcloud/teluric/fcATLAS/node_modules/xlsx');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const IN_XLSX = join(ROOT, 'dataSets', 'sources', 'geipan', 'export_cas_2026-06-25.xlsx');
const CROSSWALK_PATH = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'geipan.json');
const OUT_JSON = join(ROOT, 'git', 'data', 'uap-geipan.json');
const OUT_GEOJSON = join(ROOT, 'git', 'data', 'uap-geipan.geojson');
const DRY = process.argv.includes('--dry-run');

const SOURCE = 'geipan';
const SOURCE_AS_OF = '2026-06-25'; // export file Last-Modified
const LICENSE = 'Tous droits réservés © CNES — case text reproduced as attributed CNES content with the mandatory notice (non-commercial fair-use + notice-and-takedown, D-030); facts tier in the public repo';
const CNES_NOTICE = 'ce document est extrait du site Internet GEIPAN. Informations protégées - Tous droits réservés © CNES (2026)';

const CLASS_GLOSS = {
  A: 'A — fully identified after investigation',
  B: 'B — probably identified',
  C: 'C — unidentified for lack of data',
  D: 'D — unidentified after full investigation',
};

// RECORD SCOPE (standing policy, dataSets/SOURCES.md): the atlas carries only
// unexplained (D) and insufficient-data (C) cases; identified/probably-identified
// (A/B) are excluded. A/B ids still get minted in the crosswalk so a case GEIPAN
// later reclassifies to C/D resurfaces under its original, stable gislink.
const KEEP_CLASSES = new Set(['C', 'D']);

const wb = XLSX.readFile(IN_XLSX);
const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null });

// crosswalk
mkdirSync(dirname(CROSSWALK_PATH), { recursive: true });
const crosswalk = existsSync(CROSSWALK_PATH) ? JSON.parse(readFileSync(CROSSWALK_PATH, 'utf8')) : {};
let nextN = Object.values(crosswalk).reduce((m, g) => Math.max(m, +g.split('-')[1]), 0) + 1;
let newMints = 0;
const minted = [...rows].sort((a, b) => String(a['ID Etude de Cas']).localeCompare(String(b['ID Etude de Cas'])));
for (const r of minted) {
  const id = String(r['ID Etude de Cas']);
  if (!crosswalk[id]) { crosswalk[id] = `GEI-${String(nextN++).padStart(4, '0')}`; newMints++; }
}

function parseFrDate(s) {
  if (!s) return null;
  const m = String(s).match(/(\d{2})[./](\d{2})[./](\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}

// commune name extracted from the case title's leading "PLACE (dd)" — a bare fact
function placeFromTitle(t) {
  if (!t) return null;
  const m = String(t).replace(/^\[[^\]]*\]\s*/, '').match(/^([^(]+)\(/);
  return m ? m[1].trim() : null;
}

const records = {};
const dedupe = new Set();
const droppedByClass = {};
for (const r of rows) {
  const id = String(r['ID Etude de Cas']);
  if (dedupe.has(id)) continue;
  dedupe.add(id);
  const gislink = crosswalk[id];
  const cls = (r['Classification'] || '').toString().trim().toUpperCase();
  if (!KEEP_CLASSES.has(cls)) {
    droppedByClass[cls || '?'] = (droppedByClass[cls || '?'] || 0) + 1;
    continue;
  }
  const date = parseFrDate(r["Date d'observation"]) || (r['Année'] ? String(r['Année']) : null);
  const dept = r['Département'] || null;
  const region = r['Région'] || null;
  const place = placeFromTitle(r['Titre du Cas']);
  const lat = typeof r['Latitude'] === 'number' ? r['Latitude'] : parseFloat(r['Latitude']);
  const lng = typeof r['Longitude'] === 'number' ? r['Longitude'] : parseFloat(r['Longitude']);
  const hasGeo = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);

  // Self-authored English gloss from bare facts only.
  const gloss = `GEIPAN case ${id}: observation${place ? ` at ${place}` : ''}${dept ? ` (${dept}${region ? ', ' + region : ''})` : ''}${date ? ` on ${date}` : ''}; classified ${CLASS_GLOSS[cls] || cls || 'unclassified'} by GEIPAN/CNES.`;

  const geo = enrich({
    lat: hasGeo ? lat : null, lng: hasGeo ? lng : null,
    forceCountry: 'FR', frDeptName: dept,
  });
  // Constants (agency, license, CNES notice, sourceAsOf, class gloss, case-URL
  // prefix) live once in _meta — keeps the blob under the 3 MB ceiling.
  records[gislink] = {
    gislink,
    title: `GEIPAN ${id}${place ? ` — ${place}` : ''}`,
    sourceRecordId: id,
    eventDate: date,
    locationName: [place, dept].filter(Boolean).join(', ') || null,
    departement: dept, region,
    isoCountry: geo.isoCountry, regionCode: geo.regionCode,
    lat: hasGeo ? lat : null, lng: hasGeo ? lng : null,
    geoPrecision: hasGeo ? 'city' : 'none',
    classCode: cls || null,
    phenomenon: r['Phénomène'] || null,
    caseType: r['Type de cas'] || null,
    summary: gloss,                     // OUR OWN words — never GEIPAN's narrative
  };
}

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
    const rad = 0.04 + 0.012 * n; // communes are dense; small spread
    lat += rad * Math.sin(angle); lng += rad * Math.cos(angle);
    jittered = true;
  }
  features.push({
    type: 'Feature',
    properties: {
      gislink: rec.gislink, name: rec.title, source: SOURCE, domain: 'air',
      classCode: rec.classCode, geoPrecision: rec.geoPrecision,
      decade: rec.eventDate ? `${String(rec.eventDate).slice(0, 3)}0s` : null, jittered,
      isoCountry: rec.isoCountry, regionCode: rec.regionCode,
    },
    geometry: { type: 'Point', coordinates: [+lng.toFixed(5), +lat.toFixed(5)] },
  });
}

const meta = {
  source: SOURCE, sourceAsOf: SOURCE_AS_OF,
  agency: 'GEIPAN / CNES (France)', domain: 'air',
  license: LICENSE, cnesNotice: CNES_NOTICE,
  classGloss: CLASS_GLOSS,
  recordScope: 'C+D only — unexplained + insufficient data; A/B (identified) excluded by standing policy',
  caseUrlPrefix: 'https://www.cnes-geipan.fr/fr/cas/',
  records: Object.keys(records).length, mappable: features.length,
  wikiOnly: Object.keys(records).length - features.length, newMints,
};
console.log('[build-geipan]', JSON.stringify(meta));
const classes = {};
Object.values(records).forEach(r => classes[r.classCode || '?'] = (classes[r.classCode || '?'] || 0) + 1);
console.log('[build-geipan] classes:', JSON.stringify(classes));
console.log('[build-geipan] dropped (out of scope):', JSON.stringify(droppedByClass));
if (!DRY) {
  writeFileSync(CROSSWALK_PATH, JSON.stringify(crosswalk, null, 1));
  writeFileSync(OUT_JSON, JSON.stringify({ _meta: meta, records }));
  writeFileSync(OUT_GEOJSON, JSON.stringify({ type: 'FeatureCollection', features }));
  console.log(`[build-geipan] wrote uap-geipan.json (${(JSON.stringify(records).length / 1024).toFixed(0)} KB) + ${features.length} features`);
}
