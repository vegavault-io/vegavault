// push-uap-to-supabase.mjs — seed ALL record sources into the uap-atlas Supabase
// project's uap_records table (the dynamic-card store).
//
// Reads the per-source build outputs (git/data/uap-*.json), normalizes to one
// row shape, and POSTs batches of 1,000 to the seed_uap_records RPC.
// Idempotent (upsert by gislink). Run the build-*-data.mjs scripts first.
// (Hatch was removed 2026-07-14 — migration 004. GEIPAN was hidden by 004 and
// un-hidden by 006; since 007 the build emits classes C+D only, so this seeds
// the 1,120-record C+D layer. NOTE: upsert never deletes — a scope cut like
// 007's A/B removal needs its own DELETE migration.)
//
// NOTE: the RPC's anon grant is revoked after initial seeding (see SOURCES.md);
// re-seeding needs the grant re-applied via migration first.
//
// Usage: node scripts/push-uap-to-supabase.mjs
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'git', 'data');

const SUPABASE_URL = 'https://sdrueohedxvmagtrfmfd.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNkcnVlb2hlZHh2bWFndHJmbWZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MTU1NzYsImV4cCI6MjA5OTQ5MTU3Nn0.9p-uF8NSf7RVDE28dtb8zzNaF97sbRpR0drSYlW3U5A';
const BATCH = 1000;

const rows = [];

function base(rec, source) {
  return {
    gislink: rec.gislink,
    source,
    source_record_id: String(rec.sourceRecordId),
    title: rec.title,
    agency: rec.agency || null,
    record_type: rec.recordType || 'case',
    event_date: rec.eventDate ? String(rec.eventDate) : null,
    location_name: rec.locationName || null,
    lat: typeof rec.lat === 'number' ? rec.lat : null,
    lng: typeof rec.lng === 'number' ? rec.lng : null,
    geo_precision: rec.geoPrecision || 'none',
    uap_domain: rec.domain || 'air',
    class_code: rec.classCode || null,
    case_number: rec.caseNumber ? String(rec.caseNumber) : null,
    release: rec.release || null,
    summary: rec.summary || null,
    description: rec.description || null,
    duration: rec.duration || null,
    credibility: rec.credibility ?? null,
    strangeness: rec.strangeness ?? null,
    phenomenon: rec.phenomenon || null,
    case_type: rec.caseType || null,
    departement: rec.departement || null,
    region: rec.region || null,
    country: rec.country || null,
    media: rec.media && rec.media.length ? rec.media : null,
    source_url: rec.sourceUrl || null,
    source_as_of: rec.sourceAsOf || null,
    license: rec.license || null,
    nara_naid: rec.naraNaid ? String(rec.naraNaid) : null,
    nara_match: rec.naraMatch || null,
    index_url: rec.indexUrl || null,
  };
}

// Full-record sources (Canada/Italy/UK added 2026-07-15). A listed file that
// is missing is a loud skip, not a crash (Canada's build hasn't run yet).
for (const [file, source] of [
  ['uap-wargov.json', 'war-gov'],
  ['uap-bluebook.json', 'blue-book'],
  ['uap-canada.json', 'canada-lac'],
  ['uap-italy.json', 'italy-am'],
  ['uap-uk.json', 'uk-tna'],
  ['uap-chile.json', 'chile-sefaa'],
]) {
  const p = join(DATA, file);
  if (!existsSync(p)) { console.warn(`[push-uap] WARNING: ${file} missing — skipped`); continue; }
  const d = JSON.parse(readFileSync(p, 'utf8'));
  for (const rec of Object.values(d.records)) rows.push(base(rec, source));
}

// GEIPAN: slim records — constants live in _meta; reconstruct row fields.
{
  const d = JSON.parse(readFileSync(join(DATA, 'uap-geipan.json'), 'utf8'));
  const m = d._meta;
  for (const rec of Object.values(d.records)) {
    const row = base(rec, 'geipan');
    row.agency = m.agency;
    row.source_url = m.caseUrlPrefix + encodeURIComponent(rec.sourceRecordId);
    row.source_as_of = m.sourceAsOf;
    row.license = 'educational-use (© CNES, all rights reserved)';
    rows.push(row);
  }
}

console.log(`[push-uap] ${rows.length} rows to seed`);

let seeded = 0;
for (let i = 0; i < rows.length; i += BATCH) {
  const batch = rows.slice(i, i + BATCH);
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/seed_uap_records`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: ANON_KEY,
      Authorization: `Bearer ${ANON_KEY}`,
    },
    body: JSON.stringify({ recs: batch }),
  });
  if (!res.ok) {
    console.error(`[push-uap] batch ${i / BATCH} FAILED: HTTP ${res.status}`, (await res.text()).slice(0, 400));
    process.exit(1);
  }
  seeded += await res.json();
  console.log(`[push-uap] batch ${i / BATCH + 1}/${Math.ceil(rows.length / BATCH)} ok (${seeded} total)`);
}
console.log(`[push-uap] done: ${seeded} rows upserted`);
