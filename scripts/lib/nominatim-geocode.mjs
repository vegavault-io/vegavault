// nominatim-geocode.mjs — shared, cached, polite Nominatim geocoder for
// build-time place resolution (Canada LAC, Italy AM, …).
//
// Policy compliance (operations.osmfoundation.org/policies/nominatim/):
// max 1 req/s (we run 1.1 s spacing, sequential), identifying UA with contact,
// results cached so re-runs make ZERO requests. The cache is COMMITTED at
// scripts/cache/nominatim-geocodes.json (precedent: closet-geocodes.json) —
// including negative results, so unresolvable 1950s place spellings aren't
// retried forever. Attribution: "Geocoding © OpenStreetMap contributors"
// (carried on the consuming source's provenance + COMPLIANCE.md).
//
// API: geocodePlaces([{ place, admin, cc }]) -> Map key -> {lat,lng,displayName}|null
//   place — locality name ("Alvinston"), admin — province/region text or code
//   ("ON"), cc — ISO 3166-1 alpha-2 lowercase country filter ("ca").
// Keys are normalize(place)|normalize(admin)|cc — the caller uses cacheKey()
// to look results up.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const CACHE_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', 'cache', 'nominatim-geocodes.json');
const UA = 'VegaVault-Build/1.0 (non-commercial atlas build; rtnall@gmail.com)';
const PACE_MS = 1100;

const norm = (s) => (s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
export const cacheKey = (place, admin, cc) => `${norm(place)}|${norm(admin)}|${cc}`;

export async function geocodePlaces(queries, { log = console.log } = {}) {
  mkdirSync(dirname(CACHE_PATH), { recursive: true });
  const cache = existsSync(CACHE_PATH) ? JSON.parse(readFileSync(CACHE_PATH, 'utf8')) : {};
  const out = new Map();
  const misses = [];
  const seen = new Set();
  for (const q of queries) {
    const key = cacheKey(q.place, q.admin, q.cc);
    if (key in cache) out.set(key, cache[key]);
    else if (!seen.has(key)) { seen.add(key); misses.push({ ...q, key }); }
  }
  log(`[nominatim] ${queries.length} queries → ${out.size} cached, ${misses.length} to fetch (~${Math.ceil(misses.length * PACE_MS / 60000)} min)`);

  let n = 0;
  for (const q of misses) {
    await new Promise((r) => setTimeout(r, PACE_MS));
    let hit = null;
    try {
      // structured query first; free-form "place, admin" fallback
      for (const params of [
        `city=${encodeURIComponent(q.place)}&state=${encodeURIComponent(q.admin || '')}`,
        `q=${encodeURIComponent(q.place + (q.admin ? ', ' + q.admin : ''))}`,
      ]) {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}&countrycodes=${q.cc}&format=jsonv2&limit=1`, {
          headers: { 'User-Agent': UA } });
        if (res.status === 429) { log('[nominatim] 429 — backing off 30 s'); await new Promise((r) => setTimeout(r, 30000)); }
        if (!res.ok) continue;
        const rows = await res.json();
        if (rows.length) {
          hit = { lat: +(+rows[0].lat).toFixed(5), lng: +(+rows[0].lon).toFixed(5), displayName: rows[0].display_name, placeRank: rows[0].place_rank, fetchedAt: new Date().toISOString().slice(0, 10) };
          break;
        }
        await new Promise((r) => setTimeout(r, PACE_MS));
      }
    } catch (e) { log(`[nominatim] error for "${q.place}": ${e}`); }
    cache[q.key] = hit; // negative results cached too
    out.set(q.key, hit);
    if (++n % 25 === 0) { writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 1)); log(`[nominatim] ${n}/${misses.length} fetched`); }
  }
  writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 1));
  const resolved = [...out.values()].filter(Boolean).length;
  log(`[nominatim] done: ${resolved}/${out.size} unique places resolved`);
  return out;
}
