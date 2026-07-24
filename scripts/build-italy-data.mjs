// build-italy-data.mjs — Aeronautica Militare OVNI archive layer (ITA-####).
//
// Source: dataSets/sources/italy-am/curated-cases.json — the reviewed,
// committed curation of every sighting entry in the AM's published archive
// PDFs (1972–present; see pdf-manifest.json + scripts/italy/). The AM
// publishes the reports that remained unidentified after its evaluation —
// the same posture as the Blue Book unknowns layer. Glosses are our own
// English sentences recomposed from the tables' factual fields.
//
// Geocoding: cached Nominatim (place + provincia, countrycodes=it);
// unresolved -> honest card-only. Geocoding © OpenStreetMap contributors.
//
// Usage: node scripts/build-italy-data.mjs [--dry-run]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { enrich } from './lib/geo-enrich.mjs';
import { geocodePlaces, cacheKey } from './lib/nominatim-geocode.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'dataSets', 'sources', 'italy-am');
const CROSSWALK_PATH = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'italy-am.json');
const OUT_JSON = join(ROOT, 'git', 'data', 'uap-italy.json');
const OUT_GEOJSON = join(ROOT, 'git', 'data', 'uap-italy.geojson');
const DRY = process.argv.includes('--dry-run');

const SOURCE = 'italy-am';
const PAGE = 'https://www.aeronautica.difesa.it/ovni/';
const LICENSE = 'Italian MOD public reporting archive — facts + our own gloss, non-commercial';

const data = JSON.parse(readFileSync(join(SRC, 'curated-cases.json'), 'utf8'));
const manifest = JSON.parse(readFileSync(join(SRC, 'pdf-manifest.json'), 'utf8'));
const pdfUrl = Object.fromEntries(manifest.pdfs.map((p) => [p.file, p.url]));
const SOURCE_AS_OF = data._meta.curated;

// crosswalk (append-only): source id = curatorId
mkdirSync(dirname(CROSSWALK_PATH), { recursive: true });
const crosswalk = existsSync(CROSSWALK_PATH) ? JSON.parse(readFileSync(CROSSWALK_PATH, 'utf8')) : {};
let nextN = Object.values(crosswalk).reduce((m, g) => Math.max(m, +g.split('-')[1]), 0) + 1;
let newMints = 0;
for (const c of data.cases) {
  if (!crosswalk[c.curatorId]) { crosswalk[c.curatorId] = `ITA-${String(nextN++).padStart(4, '0')}`; newMints++; }
}

// Compound AM place strings defeat a verbatim gazetteer query ("Rovereto -
// Monte Stivo (TN)", "Fraz. Roselle", "Località varie (…)"). Candidate
// generation (2026-07-16): try the verbatim place first (cache-compatible),
// then progressively simplified forms; records that still miss fall back to
// the PROVINCIA's own representative point at region precision.
const PROVINCIA_NAMES = {
  AG: 'Agrigento', AL: 'Alessandria', AN: 'Ancona', AO: 'Aosta', AP: 'Ascoli Piceno', AQ: "L'Aquila",
  AR: 'Arezzo', AT: 'Asti', AV: 'Avellino', BA: 'Bari', BG: 'Bergamo', BI: 'Biella', BL: 'Belluno',
  BN: 'Benevento', BO: 'Bologna', BR: 'Brindisi', BS: 'Brescia', BT: 'Barletta-Andria-Trani', BZ: 'Bolzano',
  CA: 'Cagliari', CB: 'Campobasso', CE: 'Caserta', CH: 'Chieti', CL: 'Caltanissetta', CN: 'Cuneo',
  CO: 'Como', CR: 'Cremona', CS: 'Cosenza', CT: 'Catania', CZ: 'Catanzaro', EN: 'Enna', FC: 'Forlì-Cesena',
  FE: 'Ferrara', FG: 'Foggia', FI: 'Firenze', FM: 'Fermo', FR: 'Frosinone', GE: 'Genova', GO: 'Gorizia',
  GR: 'Grosseto', IM: 'Imperia', IS: 'Isernia', KR: 'Crotone', LC: 'Lecco', LE: 'Lecce', LI: 'Livorno',
  LO: 'Lodi', LT: 'Latina', LU: 'Lucca', MB: 'Monza e Brianza', MC: 'Macerata', ME: 'Messina',
  MI: 'Milano', MN: 'Mantova', MO: 'Modena', MS: 'Massa-Carrara', MT: 'Matera', NA: 'Napoli',
  NO: 'Novara', NU: 'Nuoro', OR: 'Oristano', PA: 'Palermo', PC: 'Piacenza', PD: 'Padova', PE: 'Pescara',
  PG: 'Perugia', PI: 'Pisa', PN: 'Pordenone', PO: 'Prato', PR: 'Parma', PT: 'Pistoia', PU: 'Pesaro e Urbino',
  PV: 'Pavia', PZ: 'Potenza', RA: 'Ravenna', RC: 'Reggio Calabria', RE: 'Reggio Emilia', RG: 'Ragusa',
  RI: 'Rieti', RM: 'Roma', RN: 'Rimini', RO: 'Rovigo', SA: 'Salerno', SI: 'Siena', SO: 'Sondrio',
  SP: 'La Spezia', SR: 'Siracusa', SS: 'Sassari', SV: 'Savona', TA: 'Taranto', TE: 'Teramo', TN: 'Trento',
  TO: 'Torino', TP: 'Trapani', TR: 'Terni', TS: 'Trieste', TV: 'Treviso', UD: 'Udine', VA: 'Varese',
  VB: 'Verbano-Cusio-Ossola', VC: 'Vercelli', VE: 'Venezia', VI: 'Vicenza', VR: 'Verona', VT: 'Viterbo',
};
function italyCandidates(place) {
  const out = [place];
  let s = place.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();   // drop parentheticals
  if (s && s !== place) out.push(s);
  // split compounds; each segment tried on its own, most specific last-first
  const segs = s.split(/\s+-\s+|\s+e\s+|\s*\/\s*/).map((x) => x.trim()).filter(Boolean);
  for (const seg of segs) if (!out.includes(seg)) out.push(seg);
  // strip locality prefixes that aren't part of the gazetteer name
  for (const seg of [...out]) {
    const stripped = seg.replace(/^(Agro|Fraz\.?|Frazione|Loc\.?|Localit[àa](?:\s+varie)?|Quartiere|Pendici(?:\s+del|\s+di)?|Zona|Aeroporto\s+di|Litorale\s+di)\s+/i, '').trim();
    if (stripped && stripped !== seg && !out.includes(stripped)) out.push(stripped);
  }
  return out.filter(Boolean);
}

// geocode unique candidate+provincia pairs (cached)
const queries = [];
for (const c of data.cases) {
  if (c.place) for (const cand of italyCandidates(c.place)) queries.push({ place: cand, admin: c.provincia || '', cc: 'it' });
  if (c.provincia && PROVINCIA_NAMES[c.provincia]) queries.push({ place: PROVINCIA_NAMES[c.provincia], admin: '', cc: 'it' });
}
const geocoded = await geocodePlaces(queries);

const records = {};
for (const c of data.cases) {
  const gislink = crosswalk[c.curatorId];
  let lat = null, lng = null, precision = 'none', geoSource = 'none';
  if (c.place) {
    for (const cand of italyCandidates(c.place)) {
      const hit = geocoded.get(cacheKey(cand, c.provincia || '', 'it'));
      if (hit) { lat = hit.lat; lng = hit.lng; precision = 'city'; geoSource = 'nominatim'; break; }
    }
  }
  if (lat == null && c.provincia && PROVINCIA_NAMES[c.provincia]) {
    const hit = geocoded.get(cacheKey(PROVINCIA_NAMES[c.provincia], '', 'it'));
    if (hit) { lat = hit.lat; lng = hit.lng; precision = 'region'; geoSource = 'nominatim'; }
  }
  const geo = enrich({ lat, lng, forceCountry: 'IT' });
  const locName = c.place ? `${c.place}${c.provincia ? ' (' + c.provincia + ')' : ''}` : null;
  records[gislink] = {
    gislink,
    title: `AM OVNI report — ${locName || 'location unrecorded'} (${c.date})`,
    source: SOURCE,
    sourceRecordId: c.curatorId,
    agency: 'Aeronautica Militare (Italy)',
    recordType: 'case',
    eventDate: c.date,
    eventPrecision: c.date.length === 10 ? 'day' : (c.date.length === 7 ? 'month' : 'year'),
    locationName: locName,
    lat, lng, geoPrecision: precision, geoSource,
    isoCountry: geo.isoCountry || 'IT', regionCode: geo.regionCode,
    domain: 'air',
    classification: 'Published as unidentified (OVNI) by the Aeronautica Militare',
    summary: c.gloss,
    media: [],
    sourceUrl: pdfUrl[c.sourcePdf] || PAGE,
    sourceAsOf: SOURCE_AS_OF,
    license: LICENSE,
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
};
console.log('[build-italy]', JSON.stringify(meta));
if (!DRY) {
  writeFileSync(CROSSWALK_PATH, JSON.stringify(crosswalk, null, 1));
  writeFileSync(OUT_JSON, JSON.stringify({ _meta: meta, records }));
  writeFileSync(OUT_GEOJSON, JSON.stringify({ type: 'FeatureCollection', features }));
  console.log(`[build-italy] wrote uap-italy.json (${(JSON.stringify(records).length / 1024).toFixed(0)} KB) + ${features.length} features`);
}
