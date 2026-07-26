// build-institutions.mjs — parse the verified UAP & SETI Organizations Catalog
// (dataSets/sources/UAP_SETI_Organizations_Catalog.md) into the institutions
// layer: INST-#### gislinks (append-only crosswalk), hand-authored coordinates,
// ISO country + US/FR subregion enrichment, and two outputs:
//   git/data/institutions.geojson    — pins (card-only entries excluded)
//   git/data/institutions-rows.json  — Supabase seed rows
// §9 (negative findings / exclusions) is deliberately NOT ingested.
//
// Usage: node scripts/build-institutions.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { pointToUsState, pointToFrDept, normalizeName } from './lib/geo-enrich.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = join(ROOT, 'dataSets', 'sources', 'UAP_SETI_Organizations_Catalog.md');
const COORDS = JSON.parse(readFileSync(join(ROOT, 'dataSets', 'uap', 'geo', 'institution-coords.json'), 'utf8'));
const CROSSWALK_PATH = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'institutions.json');
const OUT_GEOJSON = join(ROOT, 'git', 'data', 'institutions.geojson');
const OUT_ROWS = join(ROOT, 'git', 'data', 'institutions-rows.json');

// section number -> { instType, colMap } ; colMap gives the index (0-based, after
// splitting the row on '|') of each field for that section's table schema.
const SECTIONS = {
  1: { type: 'gov', country: () => 'US', cols: { name: 0, years: 1, status: 2, parent: 3, blurb: 4, src: 5 } },
  2: { type: 'gov', cols: { name: 0, country: 1, years: 2, status: 3, parent: 4, blurb: 5, src: 6 } },
  3: { type: 'academic', cols: { name: 0, blurb: 1, country: 2, parent: 3, status: 4, src: 5 } },
  4: { type: 'observatory', cols: { name: 0, country: 1, parent: 2, status: 3, blurb: 4, src: 5 } },
  5: { type: 'seti', cols: { name: 0, country: 1, years: 2, status: 3, blurb: 4, src: 5 } },
  6: { type: 'research', cols: { name: 0, country: 1, years: 2, status: 3, blurb: 4, src: 5 } },
  7: { type: 'civilian', cols: { name: 0, country: 1, years: 2, status: 3, blurb: 4, src: 5 } },
  8: { type: 'governance', cols: { name: 0, country: 1, years: 2, status: 3, blurb: 4, src: 5 } },
  // 11 = media/documentation channels (2026-07-25). Same column schema as 7;
  // they are storytellers, not research bodies, so they carry their own type.
  11: { type: 'media', cols: { name: 0, country: 1, years: 2, status: 3, blurb: 4, src: 5 } },
};

const COUNTRY_MAP = {
  usa: 'US', 'usa (pr)': 'US', 'usa (ohio)': 'US', 'usa (az)': 'US', "usa/int'l": 'US', 'usa/int l': 'US',
  uk: 'GB', canada: 'CA', france: 'FR', spain: 'ES', italy: 'IT', sweden: 'SE', 'sweden/int l': 'SE',
  belgium: 'BE', denmark: 'DK', norway: 'NO', brazil: 'BR', chile: 'CL', peru: 'PE', uruguay: 'UY',
  argentina: 'AR', ussr: 'RU', russia: 'RU', ukraine: 'UA', australia: 'AU', 'new zealand': 'NZ',
  japan: 'JP', germany: 'DE', china: 'CN', 'netherlands/eu': 'NL', 'south africa': 'ZA',
};

function isoFor(raw) {
  if (!raw) return null;
  const n = normalizeName(raw);
  if (COUNTRY_MAP[n] !== undefined) return COUNTRY_MAP[n];
  // strip scope suffixes like "USA/int'l", "Int'l (…)": try the part before '/'
  const first = normalizeName(String(raw).split('/')[0]);
  return COUNTRY_MAP[first] ?? null;
}

function statusFor(cell) {
  if (/🟢|🔨/.test(cell)) return 'active';
  if (/🟡/.test(cell)) return 'dormant';
  return 'defunct';
}

function clean(cell) {
  return String(cell || '')
    .replace(/\*\*/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstUrl(row) {
  const m = row.match(/\((https?:\/\/[^)]+)\)/);
  return m ? m[1] : null;
}

// ---- parse ----
const md = readFileSync(CATALOG, 'utf8').split(/\r?\n/);
let section = null;
const parsed = [];
const seen = new Set();
for (const line of md) {
  const h = line.match(/^## (\d+)\./);
  if (h) { section = SECTIONS[+h[1]] || null; continue; }
  if (!section || !line.startsWith('|')) continue;
  const cells = line.split('|').slice(1, -1).map(s => s.trim());
  if (cells.length < 4) continue;
  if (/^[-\s:]+$/.test(cells[0])) continue;                    // separator row
  if (/^(Name|Institution|Facility)$/i.test(clean(cells[0]))) continue; // header row
  const c = section.cols;
  const name = clean(cells[c.name]);
  if (!name) continue;
  const key = normalizeName(name);
  if (seen.has(key)) continue;                                  // cross-listed orgs: first section wins
  seen.add(key);
  const statusCell = cells[c.status] || '';
  parsed.push({
    name,
    instType: section.type,
    status: statusFor(statusCell),
    years: clean(c.years != null ? cells[c.years] : (statusCell.replace(/🟢|⚫|🟡|🔨/g, ''))) || null,
    parentOrg: c.parent != null ? clean(cells[c.parent]) || null : null,
    isoCountry: section.country ? section.country() : isoFor(cells[c.country]),
    blurb: c.blurb != null ? clean(cells[c.blurb]) || null : null,
    url: firstUrl(line),
  });
}
console.log(`[build-institutions] parsed ${parsed.length} unique organizations`);
if (parsed.length < 100) throw new Error('parse suspiciously small — check catalog table schemas');

// ---- crosswalk ----
mkdirSync(dirname(CROSSWALK_PATH), { recursive: true });
const crosswalk = existsSync(CROSSWALK_PATH) ? JSON.parse(readFileSync(CROSSWALK_PATH, 'utf8')) : {};
let nextN = Object.values(crosswalk).reduce((m, g) => Math.max(m, +g.split('-')[1]), 0) + 1;
let newMints = 0;
for (const p of parsed) {
  const key = normalizeName(p.name);
  if (!crosswalk[key]) { crosswalk[key] = `INST-${String(nextN++).padStart(4, '0')}`; newMints++; }
}

// ---- coords + enrichment + outputs ----
const coordsByKey = {};
for (const [name, ll] of Object.entries(COORDS)) {
  if (name.startsWith('_')) continue;
  coordsByKey[normalizeName(name)] = ll;
}
// Google Places enrichment (scripts/fetch-institution-places.mjs writes this;
// absent file = all-null enrichment columns, build still succeeds).
// fcATLAS lesson: the CURATED website wins (Places fuzzy-matches co-located
// tenants); Google wins for address/phone/maps (fields the catalog lacks).
const PLACES_PATH = join(ROOT, 'git', 'data', 'institution-places.json');
const PLACES = existsSync(PLACES_PATH) ? JSON.parse(readFileSync(PLACES_PATH, 'utf8')) : {};
// Wikipedia description enrichment (scripts/fetch-institution-descriptions.mjs
// writes this, gate documented there + in the review report; absent file =
// no description fields, build still succeeds). Extracts are CC BY-SA 4.0 —
// the description_source_* fields carry the per-card attribution (COMPLIANCE.md §5).
const DESC_PATH = join(ROOT, 'dataSets', 'uap', 'institution-descriptions.json');
const DESCS = existsSync(DESC_PATH) ? JSON.parse(readFileSync(DESC_PATH, 'utf8')) : {};

const rows = [];
const features = [];
let pinned = 0;
let enriched = 0;
let described = 0;
for (const p of parsed) {
  const key = normalizeName(p.name);
  const gislink = crosswalk[key];
  const ll = coordsByKey[key] || null;
  const lat = ll ? ll[0] : null, lng = ll ? ll[1] : null;
  let regionCode = null;
  if (ll && p.isoCountry === 'US') regionCode = pointToUsState(lat, lng);
  if (ll && p.isoCountry === 'FR') regionCode = pointToFrDept(lat, lng);
  const gp = PLACES[gislink] || {};
  if (gp.place_id) enriched++;
  const d = DESCS[gislink] || null;
  if (d) described++;
  rows.push({
    gislink, name: p.name, inst_type: p.instType, status: p.status, years: p.years,
    parent_org: p.parentOrg, iso_country: p.isoCountry, region_code: regionCode,
    lat, lng, url: p.url || gp.website || null, blurb: p.blurb, catalog_section: p.instType,
    address: gp.address || null, phone: gp.phone || null, maps_url: gp.maps_url || null,
    place_id: gp.place_id || null, business_status: gp.business_status || null,
    ...(d ? {
      description: d.text,
      description_source_title: d.sourceTitle,
      description_source_url: d.sourceUrl,
      description_license: d.license,
    } : {}),
  });
  if (ll) {
    pinned++;
    features.push({
      type: 'Feature',
      properties: { gislink, name: p.name, source: 'institutions', instType: p.instType, status: p.status },
      geometry: { type: 'Point', coordinates: [lng, lat] },
    });
  }
}

writeFileSync(CROSSWALK_PATH, JSON.stringify(crosswalk, null, 1));
writeFileSync(OUT_ROWS, JSON.stringify(rows));
writeFileSync(OUT_GEOJSON, JSON.stringify({ type: 'FeatureCollection', features }));
const byType = {};
rows.forEach(r => byType[r.inst_type] = (byType[r.inst_type] || 0) + 1);
console.log(`[build-institutions] ${rows.length} rows (${pinned} pinned, ${rows.length - pinned} card-only, ${enriched} Places-enriched, ${described} Wikipedia-described), newMints=${newMints}`);
console.log('[build-institutions] by type:', JSON.stringify(byType));
console.log('[build-institutions] unpinned:', rows.filter(r => r.lat === null).map(r => r.name).join(' | '));
