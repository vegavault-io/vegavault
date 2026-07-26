// derive-thin-bodies.mjs — for the body-less Blue Book cases that are NOT in the
// documented (researched) set, build a concise structured metadata record. These
// cases are absent from every digitized set and have no documentation beyond their
// own metadata, so the "record" is honestly just that metadata, formatted as a record
// (distinct from the narrative summary, and adding the UNIDENTIFIED disposition).
// Tagged body_long_source='metadata-derived' (a flag the renderer never surfaces).
//
// The ~16 documented cases are excluded here — their researched bodies come from the
// derived-transcriptions workflow and are merged in by push-metadata-bodies.mjs.
//
// Usage: node scripts/summaries/derive-thin-bodies.mjs
import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'dataSets', 'uap', 'card-bodies', 'metadata-derived-bodies.json');
const SUPABASE_URL = 'https://sdrueohedxvmagtrfmfd.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNkcnVlb2hlZHh2bWFndHJmbWZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MTU1NzYsImV4cCI6MjA5OTQ5MTU3Nn0.9p-uF8NSf7RVDE28dtb8zzNaF97sbRpR0drSYlW3U5A';

// documented cases (researched separately) — do NOT template these
const DOCUMENTED = new Set(['BB-00005','BB-00020','BB-00071','BB-00140','BB-00150','BB-00183','BB-00188','BB-00239','BB-00268','BB-00318','BB-00404','BB-00405']);

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
function fmtDate(d) {
  if (!d) return null;
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) { const y = d.match(/^(\d{4})/); return y ? y[1] : d; }
  return `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}`;
}

const url = `${SUPABASE_URL}/rest/v1/uap_records?select=gislink,case_number,event_date,location_name&source=eq.blue-book&body_long=is.null&body_long_en=is.null&limit=1000`;
const r = await fetch(url, { headers: { apikey: ANON_KEY, Authorization: 'Bearer ' + ANON_KEY } });
if (!r.ok) { console.error('fetch failed', r.status, await r.text()); process.exit(1); }
const rows = (await r.json()).filter((x) => !DOCUMENTED.has(x.gislink));

const bodies = {};
for (const x of rows) {
  const parts = [
    'Project Blue Book record',
    x.case_number ? `Case #${x.case_number}` : null,
  ].filter(Boolean).join(' — ') + '.';
  const loc = x.location_name ? `Location: ${x.location_name}.` : '';
  const date = fmtDate(x.event_date) ? `Date: ${fmtDate(x.event_date)}.` : '';
  bodies[x.gislink] = [
    `${parts} ${loc} ${date}`.replace(/\s+/g, ' ').trim(),
    'Investigating service: U.S. Air Force (Project Blue Book).',
    'Disposition: UNIDENTIFIED — the sighting remained unexplained after Air Force investigation.',
  ].join('\n');
}

writeFileSync(OUT, JSON.stringify({ _meta: { source: 'blue-book', track: 'metadata-derived', count: Object.keys(bodies).length, generated: '2026-07-24', method: 'Structured metadata record for Blue Book unknowns absent from every digitized case-file set; facts limited to case number, place, date, and the UNIDENTIFIED disposition. No document exists; nothing invented.' }, bodies }, null, 1));
console.log(`[derive-thin] ${Object.keys(bodies).length} metadata records written to metadata-derived-bodies.json (documented cases excluded)`);
