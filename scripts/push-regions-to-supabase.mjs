// push-regions-to-supabase.mjs — seed the region tier:
//  1. update iso_country/region_code on every uap_records row (update_record_geo RPC)
//  2. upsert git/data/regions.json into the regions table (seed_regions RPC)
//  3. upsert institutions (seed_institutions RPC) if git/data/institutions-rows.json exists
// RPC grants follow the grant→seed→revoke lifecycle (revoke via migration after).
// Usage: node scripts/push-regions-to-supabase.mjs
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'git', 'data');
const SUPABASE_URL = 'https://sdrueohedxvmagtrfmfd.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNkcnVlb2hlZHh2bWFndHJmbWZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MTU1NzYsImV4cCI6MjA5OTQ5MTU3Nn0.9p-uF8NSf7RVDE28dtb8zzNaF97sbRpR0drSYlW3U5A';

async function rpc(fn, body) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${fn}: HTTP ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

// 1. record geo updates (Hatch removed 2026-07-14; CA/IT/UK added 2026-07-15)
const geoRows = [];
for (const f of ['uap-wargov.json', 'uap-bluebook.json', 'uap-geipan.json', 'uap-canada.json', 'uap-italy.json', 'uap-uk.json', 'uap-chile.json']) {
  const p = join(DATA, f);
  if (!existsSync(p)) { console.warn(`[push-regions] WARNING: ${f} missing — skipped`); continue; }
  const d = JSON.parse(readFileSync(p, 'utf8'));
  for (const r of Object.values(d.records)) geoRows.push({ gislink: r.gislink, iso_country: r.isoCountry ?? null, region_code: r.regionCode ?? null });
}
let updated = 0;
for (let i = 0; i < geoRows.length; i += 1000) {
  updated += await rpc('update_record_geo', { recs: geoRows.slice(i, i + 1000) });
}
console.log(`[push-regions] record geo updated: ${updated}/${geoRows.length}`);

// 2. regions
const regions = JSON.parse(readFileSync(join(DATA, 'regions.json'), 'utf8'));
const regionRows = Object.entries(regions).map(([geo_code, r]) => ({
  geo_code, name: r.name, level: r.level, parent: r.parent,
  subdivision_term: r.subdivisionTerm ?? null,
  centroid: r.centroid ?? null, bounds: r.bounds ?? null,
  total: r.counts?.total ?? 0, by_source: r.counts?.bySource ?? null,
}));
const nRegions = await rpc('seed_regions', { recs: regionRows });
console.log(`[push-regions] regions seeded: ${nRegions}`);

// 3. institutions (optional until Phase 6 build exists)
const instPath = join(DATA, 'institutions-rows.json');
if (existsSync(instPath)) {
  const rows = JSON.parse(readFileSync(instPath, 'utf8'));
  const nInst = await rpc('seed_institutions', { recs: rows });
  console.log(`[push-regions] institutions seeded: ${nInst}`);
} else {
  console.log('[push-regions] no institutions-rows.json yet — skipped');
}
console.log('[push-regions] done');
