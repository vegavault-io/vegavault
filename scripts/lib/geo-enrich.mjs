// geo-enrich.mjs — shared geographic enrichment for the per-source builders.
//
// Strategy: point-in-polygon against the committed boundary files is the
// AUTHORITY whenever a record has coordinates (all Hatch/GEIPAN, most BB/WGV);
// name-based mappings are the fallback for coordinate-less records and for
// coastal points the coarse 110m polygons miss. Subregions (US states,
// FR départements) resolve by PIP only when the country is US/FR.
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BOUNDS_DIR = join(ROOT, 'git', 'data', 'boundaries');
const NAME_TO_ISO_PATH = join(ROOT, 'dataSets', 'uap', 'geo', 'name-to-iso.json');

function loadFc(file, codeProp) {
  const fc = JSON.parse(readFileSync(join(BOUNDS_DIR, file), 'utf8'));
  return fc.features.map(f => {
    const rings = [];
    const g = f.geometry;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    let minX = 180, minY = 90, maxX = -180, maxY = -90;
    for (const poly of polys) {
      for (const [x, y] of poly[0]) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      rings.push(poly); // [outer, ...holes]
    }
    return { code: f.properties[codeProp], name: f.properties.name, polys: rings, bbox: [minX, minY, maxX, maxY] };
  });
}

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

function inFeature(x, y, feat) {
  const [minX, minY, maxX, maxY] = feat.bbox;
  if (x < minX || x > maxX || y < minY || y > maxY) return false;
  for (const poly of feat.polys) {
    if (inRing(x, y, poly[0])) {
      let inHole = false;
      for (let h = 1; h < poly.length; h++) if (inRing(x, y, poly[h])) { inHole = true; break; }
      if (!inHole) return true;
    }
  }
  return false;
}

let worldFeats = null, usFeats = null, frFeats = null, nameToIso = null, frNameToCode = null;

function ensureLoaded() {
  if (worldFeats) return;
  worldFeats = loadFc('world-countries.geojson', 'iso');
  usFeats = loadFc('us-states.geojson', 'code');
  frFeats = loadFc('fr-departements.geojson', 'code');
  nameToIso = existsSync(NAME_TO_ISO_PATH) ? JSON.parse(readFileSync(NAME_TO_ISO_PATH, 'utf8')) : {};
  frNameToCode = {};
  for (const f of frFeats) frNameToCode[normalizeName(f.name)] = f.code;
}

export function normalizeName(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

export function pointToCountry(lat, lng) {
  ensureLoaded();
  for (const f of worldFeats) if (inFeature(lng, lat, f)) return f.code;
  return null;
}

export function pointToUsState(lat, lng) {
  ensureLoaded();
  for (const f of usFeats) if (inFeature(lng, lat, f)) return f.code;
  return null;
}

export function pointToFrDept(lat, lng) {
  ensureLoaded();
  for (const f of frFeats) if (inFeature(lng, lat, f)) return f.code;
  return null;
}

export function nameToIsoCountry(name) {
  ensureLoaded();
  if (!name) return null;
  return nameToIso[name] ?? nameToIso[normalizeName(name)] ?? null;
}

export function frDeptNameToCode(name) {
  ensureLoaded();
  return frNameToCode[normalizeName(name)] || null;
}

const US_STATE_NAMES = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO',
  connecticut: 'CT', delaware: 'DE', 'district of columbia': 'DC', florida: 'FL', georgia: 'GA',
  hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY',
  louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH',
  'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND',
  ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'puerto rico': 'PR', 'rhode island': 'RI',
  'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT',
  virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
};

/** 'Portland, Oregon' / 'Muroc AFB, California' -> 'US-OR' / 'US-CA' */
export function parseBlueBookState(locationName) {
  if (!locationName) return null;
  const parts = String(locationName).split(',');
  if (parts.length < 2) return null;
  const state = US_STATE_NAMES[normalizeName(parts[parts.length - 1])];
  return state ? `US-${state}` : null;
}

/**
 * Full enrichment for one record. Returns { isoCountry, regionCode } (nullable).
 * Offworld records (geoPrecision lunar/orbital or no coords+no hints) stay null.
 */
export function enrich({ lat, lng, countryName, locationName, frDeptName, forceCountry }) {
  ensureLoaded();
  let iso = forceCountry || null;
  const hasGeo = typeof lat === 'number' && typeof lng === 'number';
  if (!iso && hasGeo) iso = pointToCountry(lat, lng);
  if (!iso && countryName) iso = nameToIsoCountry(countryName);
  if (!iso && locationName) iso = nameToIsoCountry(locationName);
  let regionCode = null;
  if (iso === 'US') {
    if (hasGeo) regionCode = pointToUsState(lat, lng);
    if (!regionCode && locationName) regionCode = parseBlueBookState(locationName);
  } else if (iso === 'FR') {
    if (frDeptName) regionCode = frDeptNameToCode(frDeptName);
    if (!regionCode && hasGeo) regionCode = pointToFrDept(lat, lng);
  }
  return { isoCountry: iso, regionCode };
}
