// fetch-institution-places.mjs — Google Places (New) enrichment for the 145
// institutions (fcATLAS Content/fetch-entity-places.mjs pattern, adapted).
//
// Reads git/data/institutions-rows.json, queries places:searchText once per
// institution (name + country hint, locationBias from the hand-authored HQ
// coords when present), caches EVERY response — hits and notFound — to
// scripts/cache/google-places/<gislink>.json (committed; re-runs are free,
// delete a cache file to pay-to-refresh), and writes the flattened results to
// git/data/institution-places.json for build-institutions.mjs to merge.
//
// Requires: GOOGLE_PLACES_API_KEY env var, GCP project with "Places API (New)"
// enabled (the legacy Places API returns REQUEST_DENIED). Bills at the Text
// Search Enterprise SKU (~$0.035/place — phone+website are Enterprise fields);
// a full cold run over 145 institutions ≈ $5.
//
// Usage:
//   GOOGLE_PLACES_API_KEY=AIza… node scripts/fetch-institution-places.mjs [--limit=N] [--gislink=INST-0096] [--dry]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROWS = join(ROOT, 'git', 'data', 'institutions-rows.json');
const CACHE_DIR = join(ROOT, 'scripts', 'cache', 'google-places');
const OUT = join(ROOT, 'git', 'data', 'institution-places.json');

const KEY = process.env.GOOGLE_PLACES_API_KEY;
const DRY = process.argv.includes('--dry');
const LIMIT = +((process.argv.find(a => a.startsWith('--limit=')) || '').split('=')[1] || 0);
const ONLY = (process.argv.find(a => a.startsWith('--gislink=')) || '').split('=')[1] || null;
if (!KEY && !DRY) { console.error('ERROR: GOOGLE_PLACES_API_KEY env var not set (use --dry to preview queries)'); process.exit(2); }

// fcATLAS dropped rating/hours from the mask on 2026-06-19 (not shown on
// cards); phone+website are what put the call on the Enterprise SKU anyway.
const FIELD_MASK = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.location',
  'places.businessStatus', 'places.types',
  'places.nationalPhoneNumber', 'places.internationalPhoneNumber', 'places.websiteUri',
  'places.googleMapsUri',
].join(',');

const COUNTRY_NAMES = { US: 'USA', FR: 'France', GB: 'United Kingdom', CA: 'Canada', IT: 'Italy', DE: 'Germany', AU: 'Australia', JP: 'Japan', CN: 'China', RU: 'Russia', CL: 'Chile', AR: 'Argentina', BR: 'Brazil', SE: 'Sweden', NO: 'Norway', NL: 'Netherlands', CH: 'Switzerland', AT: 'Austria', ES: 'Spain', PR: 'Puerto Rico' };

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function searchText(row) {
  const query = [row.name, COUNTRY_NAMES[row.iso_country] || row.iso_country].filter(Boolean).join(', ');
  const body = { textQuery: query, maxResultCount: 1 };
  // The hand-authored HQ coordinate is a strong hint — bias the search there.
  if (typeof row.lat === 'number' && typeof row.lng === 'number') {
    body.locationBias = { circle: { center: { latitude: row.lat, longitude: row.lng }, radius: 30000 } };
  }
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY, 'X-Goog-FieldMask': FIELD_MASK },
    body: JSON.stringify(body),
  });
  return { status: r.status, json: await r.json().catch(() => ({})), query };
}

function flatten(place) {
  return {
    place_id: place.id || null,
    matched_name: place.displayName?.text || null,
    address: place.formattedAddress || null,
    phone: place.nationalPhoneNumber || place.internationalPhoneNumber || null,
    website: place.websiteUri || null,
    maps_url: place.googleMapsUri || null,
    business_status: place.businessStatus || null,
  };
}

mkdirSync(CACHE_DIR, { recursive: true });
const rows = JSON.parse(readFileSync(ROWS, 'utf8'));
let list = rows;
if (ONLY) list = list.filter(r => r.gislink === ONLY);
if (LIMIT) list = list.slice(0, LIMIT);

const out = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
let hits = 0, misses = 0, calls = 0, cost = 0;
for (const row of list) {
  const cacheFile = join(CACHE_DIR, row.gislink + '.json');
  let cached = null;
  if (existsSync(cacheFile)) cached = JSON.parse(readFileSync(cacheFile, 'utf8'));
  if (!cached) {
    if (DRY) { console.log('[dry]', row.gislink, '→', [row.name, COUNTRY_NAMES[row.iso_country] || row.iso_country].filter(Boolean).join(', ')); continue; }
    try {
      const { status, json, query } = await searchText(row);
      calls++; cost += 0.035;
      if (status === 200 && json.places && json.places.length) {
        cached = { place: json.places[0], query_used: query, fetched_at: new Date().toISOString() };
      } else if (status === 200) {
        cached = { notFound: true, query: query, fetched_at: new Date().toISOString() };
      } else if (status === 401 || status === 403) {
        // Transient after key edits (edge propagation) — do NOT cache; retry next run.
        console.warn(row.gislink, 'auth error', status, JSON.stringify(json).slice(0, 200));
        await sleep(1500);
        continue;
      } else {
        console.warn(row.gislink, 'HTTP', status, JSON.stringify(json).slice(0, 200));
        await sleep(500);
        continue;
      }
      writeFileSync(cacheFile, JSON.stringify(cached));
      await sleep(200);
    } catch (e) {
      console.warn(row.gislink, 'failed:', e.message);
      await sleep(1000);
      continue;
    }
  }
  if (cached.place) { out[row.gislink] = flatten(cached.place); hits++; }
  else { misses++; }
}

if (!DRY) {
  writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log(`[institution-places] ${hits} matched, ${misses} not found, ${calls} API calls (~$${cost.toFixed(2)}) → ${OUT.replace(ROOT, '.')}`);
  console.log('[institution-places] next: node scripts/build-institutions.mjs && grant→node scripts/push-regions-to-supabase.mjs→revoke');
}
