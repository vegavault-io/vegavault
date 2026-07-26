// push-metadata-bodies.mjs — push the derived (metadata-based) bodies for the
// body-less records to uap_records via update_card_bodies, tagged
// body_long_source='metadata-derived' (a flag the renderer never surfaces; the reader
// sees a normal expandable body). Reads two packs:
//   metadata-derived-bodies.json    — the thin structured metadata records (scripted)
//   documented-derived-bodies.json  — the researched, cited accounts for famous cases
//
// Grant->push->revoke ritual on update_card_bodies (service_role-only at rest).
// Usage: node scripts/summaries/push-metadata-bodies.mjs
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CB = join(ROOT, 'dataSets', 'uap', 'card-bodies');
const SUPABASE_URL = 'https://sdrueohedxvmagtrfmfd.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNkcnVlb2hlZHh2bWFndHJmbWZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MTU1NzYsImV4cCI6MjA5OTQ5MTU3Nn0.9p-uF8NSf7RVDE28dtb8zzNaF97sbRpR0drSYlW3U5A';

const rows = [];
for (const f of ['metadata-derived-bodies.json', 'documented-derived-bodies.json']) {
  const p = join(CB, f);
  if (!existsSync(p)) { console.warn(`  ${f} absent — skipped`); continue; }
  const pack = JSON.parse(readFileSync(p, 'utf8'));
  for (const [gislink, body] of Object.entries(pack.bodies || {})) {
    if (typeof body === 'string' && body.trim().length >= 10)
      rows.push({ gislink, body_long: body.trim(), body_long_source: 'metadata-derived', body_long_as_of: '2026-07-24' });
  }
}
console.log(`[push-metadata-bodies] ${rows.length} derived bodies`);

const BATCH = 300;
for (let i = 0; i < rows.length; i += BATCH) {
  const chunk = rows.slice(i, i + BATCH);
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/update_card_bodies`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ recs: chunk }),
  });
  if (!r.ok) { console.error(`[push-metadata-bodies] batch ${i / BATCH + 1} HTTP ${r.status}: ${await r.text()}`); process.exit(1); }
  console.log(`[push-metadata-bodies] batch ${i / BATCH + 1} ok (${Math.min(i + BATCH, rows.length)} total)`);
}
console.log('[push-metadata-bodies] done');
