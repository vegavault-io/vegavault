// push-summaries.mjs — push every source's summary pack to uap_records via the
// update_summaries RPC. Follows the standing grant->push->revoke ritual: the RPC is
// service_role-only at rest, so grant EXECUTE to anon in the DB first, run this, then
// revoke (RUNBOOK). Idempotent (updates by gislink).
//
// Usage: node scripts/summaries/push-summaries.mjs
import { readFileSync, existsSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PACK_DIR = join(ROOT, 'dataSets', 'uap', 'summaries');
const SUPABASE_URL = 'https://sdrueohedxvmagtrfmfd.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNkcnVlb2hlZHh2bWFndHJmbWZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MTU1NzYsImV4cCI6MjA5OTQ5MTU3Nn0.9p-uF8NSf7RVDE28dtb8zzNaF97sbRpR0drSYlW3U5A';
const BATCH = 500;

const rows = [];
for (const f of readdirSync(PACK_DIR).filter((f) => f.endsWith('.json'))) {
  const pack = JSON.parse(readFileSync(join(PACK_DIR, f), 'utf8'));
  for (const [gislink, summary] of Object.entries(pack.summaries || {})) rows.push({ gislink, summary });
}
console.log(`[push-summaries] ${rows.length} summaries`);

for (let i = 0; i < rows.length; i += BATCH) {
  const chunk = rows.slice(i, i + BATCH);
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/update_summaries`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ recs: chunk }),
  });
  if (!r.ok) { console.error(`[push-summaries] batch ${i / BATCH + 1} HTTP ${r.status}: ${await r.text()}`); process.exit(1); }
  console.log(`[push-summaries] batch ${i / BATCH + 1} ok (${Math.min(i + BATCH, rows.length)} total, updated ${await r.text()})`);
}
console.log('[push-summaries] done');
