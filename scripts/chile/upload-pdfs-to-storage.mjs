// upload-pdfs-to-storage.mjs — re-host the shipped Chile SEFAA case PDFs on Supabase
// Storage so their links always resolve (SEFAA's own URLs are ~69% dead), and so the
// in-app viewer can open them (D-045). Bucket C (rights-reserved) served under the
// D-030 non-commercial fair-use + notice-and-takedown posture — see D-045 / COMPLIANCE.
//
// Uploads each shipped case PDF from the local mirror to a PUBLIC `chile-sefaa`
// bucket and writes dataSets/uap/chile-storage-map.json (gislink -> public URL).
// Then `build-chile-data.mjs` points source_url at the bucket; re-run build + push
// + deploy. Idempotent (skips existing).
//
// AUTH: needs the service_role key (dashboard → Settings → API Keys → Legacy →
// reveal `service_role`). A temporary anon-INSERT RLS policy was tried and does NOT
// work: Supabase Storage rejects anon uploads in a SECURITY DEFINER path regardless of
// the policy, and the MCP role can't disable RLS on storage.objects (not owner). So the
// service_role key (which bypasses RLS) is required. Run:
//   $env:SUPABASE_SERVICE_KEY="eyJ…"; node scripts/chile/upload-pdfs-to-storage.mjs   (PowerShell)
// The public bucket `chile-sefaa` is already created (via the Supabase MCP, 2026-07-21).
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SUPABASE_URL = 'https://sdrueohedxvmagtrfmfd.supabase.co';
const KEY = process.env.SUPABASE_SERVICE_KEY;
const BUCKET = 'chile-sefaa';
const MAP_OUT = join(ROOT, 'dataSets', 'uap', 'chile-storage-map.json');
if (!KEY) { console.error('Set SUPABASE_SERVICE_KEY (service_role; anon is rejected by Storage). See the header.'); process.exit(1); }
const H = { apikey: KEY, Authorization: 'Bearer ' + KEY };

async function ensureBucket() { /* bucket already created via the MCP; nothing to do */ }

function shippedPdfs() {
  const man = JSON.parse(readFileSync(join(ROOT, 'dataSets', 'sources', 'chile-sefaa', 'manifests', 'fetch-manifest.json'), 'utf8')).pdfs;
  const url2file = {}; for (const [u, e] of Object.entries(man)) if (e && e.file) url2file[u] = e.file;
  const recs = JSON.parse(readFileSync(join(ROOT, 'git', 'data', 'uap-chile.json'), 'utf8')).records;
  const jobs = [];
  for (const r of Object.values(recs)) {
    const rel = url2file[r.sourceUrl];
    const pdf = rel && join(ROOT, 'dataSets', 'sources', 'chile-sefaa', rel);
    if (pdf && existsSync(pdf)) jobs.push({ gislink: r.gislink, pdf, key: r.gislink + '.pdf' });
  }
  return jobs;
}

await ensureBucket();
const jobs = shippedPdfs();
console.log(`uploading ${jobs.length} Chile PDFs to storage/${BUCKET} …`);
const map = existsSync(MAP_OUT) ? JSON.parse(readFileSync(MAP_OUT, 'utf8')) : {};
let up = 0, skip = 0, fail = 0;
for (const j of jobs) {
  const pub = `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${j.key}`;
  if (map[j.gislink]) { skip++; continue; }
  const body = readFileSync(j.pdf);
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${j.key}`, {
    method: 'POST', headers: { ...H, 'Content-Type': 'application/pdf', 'x-upsert': 'true' }, body,
  });
  if (r.ok) { map[j.gislink] = pub; up++; if (up % 25 === 0) console.log(`  ${up} uploaded…`); }
  else { fail++; console.log(`  FAIL ${j.gislink}: ${r.status} ${(await r.text()).slice(0, 120)}`); }
}
writeFileSync(MAP_OUT, JSON.stringify(map, null, 2));
console.log(`done: ${up} uploaded, ${skip} already present, ${fail} failed → ${MAP_OUT}`);
console.log('Next: node scripts/build-chile-data.mjs (picks up the map) → push → deploy.');
