// export-bodies.mjs — pull every record's body + key metadata from Supabase and
// write them as small per-source batch files for the summary-generation workflow.
// Runs the read here (Bash), so the body text never transits an LLM context. The
// generated batch files live under dataSets/uap/summaries/_work/in/ (gitignored).
//
// Anon can still SELECT body_long today (the phase-2 lockdown, migration
// 2026-07-24-001, is not applied yet). If it ever is, swap the fetch to the
// service key or the get_record_body RPC.
//
// Usage: node scripts/summaries/export-bodies.mjs [--batch 30] [--source geipan]
import { writeFileSync, mkdirSync, rmSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = join(ROOT, 'dataSets', 'uap', 'summaries', '_work', 'in');

const SUPABASE_URL = 'https://sdrueohedxvmagtrfmfd.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNkcnVlb2hlZHh2bWFndHJmbWZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MTU1NzYsImV4cCI6MjA5OTQ5MTU3Nn0.9p-uF8NSf7RVDE28dtb8zzNaF97sbRpR0drSYlW3U5A';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i !== -1 ? process.argv[i + 1] : d; };
const BATCH = +arg('--batch', 30);
const ONLY = arg('--source', null);
// war.gov bodies run ~20k chars of messy OCR; the summary only needs the top.
const CAP = { 'war-gov': 2000 };

const COLS = 'gislink,source,title,event_date,location_name,class_code,uap_domain,summary,body_long,body_long_en';

async function fetchAll() {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    let path = `${SUPABASE_URL}/rest/v1/uap_records?select=${COLS}&order=gislink.asc&limit=1000&offset=${offset}`;
    if (ONLY) path += `&source=eq.${ONLY}`;
    const r = await fetch(path, { headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + ANON_KEY } });
    if (!r.ok) throw new Error(`HTTP ${r.status} at offset ${offset}: ${await r.text()}`);
    const page = await r.json();
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

const rows = await fetchAll();
console.log(`[export] ${rows.length} records`);

// group by source, shape to the minimal record the summary agent needs
const bySource = {};
for (const r of rows) {
  const body = r.body_long || r.body_long_en || '';
  const cap = CAP[r.source];
  (bySource[r.source] ||= []).push({
    gislink: r.gislink,
    source: r.source,
    title: r.title || null,
    date: r.event_date || null,
    place: r.location_name || null,
    klass: r.class_code || null,
    domain: r.uap_domain || null,
    hasBody: !!body,
    body: cap && body.length > cap ? body.slice(0, cap) : body,
  });
}

if (existsSync(OUT_DIR)) rmSync(OUT_DIR, { recursive: true, force: true });
mkdirSync(OUT_DIR, { recursive: true });

const manifest = [];
for (const [source, recs] of Object.entries(bySource)) {
  const dir = join(OUT_DIR, source);
  mkdirSync(dir, { recursive: true });
  for (let i = 0, n = 0; i < recs.length; i += BATCH, n++) {
    const slice = recs.slice(i, i + BATCH);
    const name = `${source}-${String(n).padStart(3, '0')}.json`;
    writeFileSync(join(dir, name), JSON.stringify(slice));
    manifest.push({ source, file: join('dataSets/uap/summaries/_work/in', source, name).replace(/\\/g, '/'), count: slice.length });
  }
  console.log(`  ${source}: ${recs.length} recs -> ${Math.ceil(recs.length / BATCH)} batches`);
}
writeFileSync(join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log(`[export] ${manifest.length} batch files; manifest at _work/in/manifest.json`);
