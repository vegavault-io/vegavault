// fetch-boundaries.mjs — one-time acquisition of region boundary geojson.
// Outputs are committed to git/data/boundaries/ with normalized properties:
//   world-countries.geojson   props { iso, name }          (ISO 3166-1 alpha-2)
//   us-states.geojson         props { code: 'US-XX', name } (ISO 3166-2:US)
//   fr-departements.geojson   props { code: 'FR-NN', name } (INSEE / ISO 3166-2:FR)
//
// Sources: Natural Earth 110m admin-0 (public domain); Eric Celeste's Census
// 20m states mirror (public domain); gregoiredavid/france-geojson simplified
// départements (Etalab licence ouverte).
//
// Usage: node scripts/fetch-boundaries.mjs
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'git', 'data', 'boundaries');
mkdirSync(OUT, { recursive: true });

async function fetchJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return r.json();
}

// NE quirk: ISO_A2 is "-99" for France, Norway, and a few others; ISO_A2_EH has
// the sane value. Belt-and-suspenders fixups by name for anything still off.
const ISO_FIXUPS = { France: 'FR', Norway: 'NO', Kosovo: 'XK', Somaliland: null, 'N. Cyprus': null };

console.log('[boundaries] world: Natural Earth 110m admin-0…');
const ne = await fetchJson('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson');
const world = {
  type: 'FeatureCollection',
  features: ne.features.map(f => {
    const p = f.properties;
    let iso = p.ISO_A2_EH && p.ISO_A2_EH !== '-99' ? p.ISO_A2_EH
      : p.ISO_A2 && p.ISO_A2 !== '-99' ? p.ISO_A2 : null;
    const name = p.NAME_EN || p.NAME || p.ADMIN;
    if (!iso && name in ISO_FIXUPS) iso = ISO_FIXUPS[name];
    return { type: 'Feature', properties: { iso, name }, geometry: f.geometry };
  }).filter(f => f.properties.iso),
};
writeFileSync(join(OUT, 'world-countries.geojson'), JSON.stringify(world));
console.log(`[boundaries] world-countries.geojson: ${world.features.length} countries, ${(JSON.stringify(world).length / 1024).toFixed(0)} KB`);
const frCheck = world.features.find(f => f.properties.iso === 'FR');
const noCheck = world.features.find(f => f.properties.iso === 'NO');
if (!frCheck || !noCheck) throw new Error('ISO_A2_EH fixup failed: FR or NO missing');

console.log('[boundaries] US states: Census 20m…');
const us = await fetchJson('https://eric.clst.org/assets/wiki/uploads/Stuff/gz_2010_us_040_00_20m.json');
const FIPS_TO_USPS = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC',
  '12': 'FL', '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN', '19': 'IA', '20': 'KS', '21': 'KY',
  '22': 'LA', '23': 'ME', '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS', '29': 'MO', '30': 'MT',
  '31': 'NE', '32': 'NV', '33': 'NH', '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND', '39': 'OH',
  '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI', '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT',
  '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI', '56': 'WY', '72': 'PR',
};
const usOut = {
  type: 'FeatureCollection',
  features: us.features.map(f => {
    const usps = FIPS_TO_USPS[f.properties.STATE];
    return usps ? { type: 'Feature', properties: { code: `US-${usps}`, name: f.properties.NAME }, geometry: f.geometry } : null;
  }).filter(Boolean),
};
writeFileSync(join(OUT, 'us-states.geojson'), JSON.stringify(usOut));
console.log(`[boundaries] us-states.geojson: ${usOut.features.length} states, ${(JSON.stringify(usOut).length / 1024).toFixed(0)} KB`);

console.log('[boundaries] FR départements: france-geojson (simplified)…');
const fr = await fetchJson('https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/departements-version-simplifiee.geojson');
const frOut = {
  type: 'FeatureCollection',
  features: fr.features.map(f => ({
    type: 'Feature',
    properties: { code: `FR-${f.properties.code}`, name: f.properties.nom },
    geometry: f.geometry,
  })),
};
writeFileSync(join(OUT, 'fr-departements.geojson'), JSON.stringify(frOut));
console.log(`[boundaries] fr-departements.geojson: ${frOut.features.length} départements, ${(JSON.stringify(frOut).length / 1024).toFixed(0)} KB`);
console.log('[boundaries] done');
