// push-card-bodies.mjs — full-text card bodies (CARD_BODY_FULLTEXT_SPEC, D-030).
//
// Assembles `body_long` for every source and updates Supabase via the
// update_card_bodies RPC (grant→push→revoke window). One policy (D-030):
// every card carries the source's ACTUAL text, attributed and deep-linked.
//
//   war-gov     source-text-pd        vault OCR full text / AARO fallback
//   blue-book   source-text-pd        NARA record-card transcriptions
//   canada-lac  source-text-pd        LAC scan transcriptions (≤1975, PD by age)
//   canada-lac  source-text-reserved  LAC scan transcriptions (>1975 Crown ©)
//   uk-tna      source-text-ogl       TNA catalogue description (OGL v3.0)
//   geipan      source-text-reserved  Détails + Identification, © CNES
//   italy-am    source-text-reserved  AM archive field values, verbatim
//   italy-am    vegavault-facts       clearly-marked facts note where the
//                                     archive page defeated extraction
//
// Rights-reserved packs are GITIGNORED (DB-only, per-record on demand — no
// bulk export, COMPLIANCE §0.5/§2.1); PD packs stay committed. Body text
// never enters the git/data blobs. `vegavault-generated` is retired (D-030).
//
// Usage: node scripts/push-card-bodies.mjs [--dry-run]
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'git', 'data');
const VAULT = join(ROOT, 'dataSets', 'sources', 'uap-disclosure-archive', 'vault', 'Releases');
const SUPABASE_URL = 'https://sdrueohedxvmagtrfmfd.supabase.co';
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNkcnVlb2hlZHh2bWFndHJmbWZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MTU1NzYsImV4cCI6MjA5OTQ5MTU3Nn0.9p-uF8NSf7RVDE28dtb8zzNaF97sbRpR0drSYlW3U5A';
const AS_OF = new Date().toISOString().slice(0, 10);
const DRY = process.argv.includes('--dry-run');

const rows = [];

// ---- English translations (D-032) ------------------------------------------
// translations.json (GITIGNORED, DB-only) keyed by "<source>:<sourceRecordId>":
// { lang, en }. Non-English bodies get body_long_en (the English translation,
// default display) + body_long_lang (the original's language). English sources
// leave both null → the renderer shows body_long as-is, no toggle.
const xlatePath = join(ROOT, 'dataSets', 'uap', 'card-bodies', 'translations.json');
const XLATE = existsSync(xlatePath) ? JSON.parse(readFileSync(xlatePath, 'utf8')).tr : {};
console.log(`[card-bodies] translations: ${Object.keys(XLATE).length} English translations loaded`);
const xl = (source, srid) => {
  const e = XLATE[`${source}:${String(srid)}`];
  return e ? { body_long_en: e.en, body_long_lang: e.lang } : { body_long_en: null, body_long_lang: null };
};

// ---- war.gov: vault full text by source_urls join; AARO blurb fallback ------
const normUrl = (u) => decodeURIComponent(String(u || '')).toLowerCase().replace(/\s+/g, ' ').trim();
const vaultByUrl = new Map();
for (const f of readdirSync(VAULT).filter((f) => f.endsWith('.md'))) {
  const raw = readFileSync(join(VAULT, f), 'utf8').replace(/\r\n/g, '\n');
  const fm = raw.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!fm) continue;
  const urls = [...fm[1].matchAll(/"(https?:\/\/[^"]+)"/g)].map((m) => normUrl(m[1]));
  const body = raw.slice(fm[0].length).trim();
  if (!body) continue;
  for (const u of urls) vaultByUrl.set(u, body);
}
console.log(`[card-bodies] vault index: ${vaultByUrl.size} source urls across 162 release files`);

{
  const d = JSON.parse(readFileSync(join(DATA, 'uap-wargov.json'), 'utf8'));
  let full = 0, blurb = 0, none = 0;
  for (const rec of Object.values(d.records)) {
    const vault = vaultByUrl.get(normUrl(rec.sourceUrl));
    const body = vault || rec.summary || null;
    if (!body) { none++; continue; }
    vault ? full++ : blurb++;
    rows.push({ gislink: rec.gislink, body_long: body, body_long_source: 'source-text-pd', body_long_as_of: AS_OF });
  }
  console.log(`[card-bodies] war-gov: ${full} full vault texts + ${blurb} AARO-assessment fallbacks (${none} empty)`);
}

// ---- uk-tna: page transcriptions (pack), OGL catalogue description fallback -
// uk-bodies.json is built by scripts/build-uk-bodies.mjs — full-file
// transcriptions of the TNA page images, published as TEXT under TNA's own
// terms ("written content from a Crown copyright public record may be
// published by transcription, without charge"). Both tracks are OGL text, so
// both push as source-text-ogl; the pack fills progressively, and records it
// has not reached yet keep their catalogue description.
{
  const d = JSON.parse(readFileSync(join(DATA, 'uap-uk.json'), 'utf8'));
  const p = join(ROOT, 'dataSets', 'uap', 'card-bodies', 'uk-bodies.json');
  const pack = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
  let full = 0, desc = 0;
  for (const rec of Object.values(d.records)) {
    // marquee cases carry our own gloss in summary — that is project text, not
    // OGL source text; only file records are Track-1 for the UK.
    if (rec.recordType !== 'file') continue;
    const entry = pack?.bodies?.[String(rec.sourceRecordId)];
    const body = entry ? entry.body : (rec.summary || rec.title || null);
    if (!body) continue;
    entry ? full++ : desc++;
    rows.push({
      gislink: rec.gislink, body_long: body, body_long_source: 'source-text-ogl',
      body_long_as_of: entry ? pack._meta.generated : AS_OF,
    });
  }
  console.log(`[card-bodies] uk-tna: ${full} page transcriptions + ${desc} catalogue-description fallbacks (OGL)`);
}

// ---- Track 1: Blue Book record-card transcriptions --------------------------
// Faithful transcriptions of the PD Project 10073 record cards (Phase C),
// committed in card-bodies/bluebook-bodies.json keyed by sourceRecordId.
{
  const p = join(ROOT, 'dataSets', 'uap', 'card-bodies', 'bluebook-bodies.json');
  if (existsSync(p)) {
    const pack = JSON.parse(readFileSync(p, 'utf8'));
    const d = JSON.parse(readFileSync(join(DATA, 'uap-bluebook.json'), 'utf8'));
    let n = 0;
    for (const rec of Object.values(d.records)) {
      const body = pack.bodies[String(rec.sourceRecordId)];
      if (!body) continue;
      rows.push({ gislink: rec.gislink, body_long: body, body_long_source: 'source-text-pd', body_long_as_of: pack._meta.generated });
      n++;
    }
    console.log(`[card-bodies] blue-book: ${n} record-card transcriptions (PD)`);
  } else {
    console.warn('[card-bodies] WARNING: bluebook-bodies.json missing — Blue Book skipped');
  }
}

// ---- Canada: LAC scan transcriptions, both copyright eras -------------------
// D-030: every record gets a faithful transcription. ≤1975 sightings are PD by
// age (Crown 50-year term) → committed pack canada-bodies.json, source-text-pd.
// Post-1975 Crown-copyright transcriptions → GITIGNORED canada-bodies-reserved
// .json, source-text-reserved (attributed content, notice-and-takedown). Both
// packs: bodies keyed by sourceRecordId, each {t:'pd'|'gen', r:<reader tier>, body}.
for (const [file, label] of [
  ['canada-bodies.json', 'PD ≤1975'],
  ['canada-bodies-reserved.json', 'reserved >1975'],
]) {
  const p = join(ROOT, 'dataSets', 'uap', 'card-bodies', file);
  if (!existsSync(p)) { console.warn(`[card-bodies] WARNING: ${file} missing — Canada ${label} skipped`); continue; }
  const pack = JSON.parse(readFileSync(p, 'utf8'));
  const d = JSON.parse(readFileSync(join(DATA, 'uap-canada.json'), 'utf8'));
  let n = 0;
  for (const rec of Object.values(d.records)) {
    const entry = pack.bodies[String(rec.sourceRecordId)];
    if (!entry) continue;
    rows.push({
      gislink: rec.gislink,
      body_long: entry.body,
      body_long_source: entry.t === 'pd' ? 'source-text-pd' : 'source-text-reserved',
      body_long_as_of: pack._meta.generated,
      ...xl('canada-lac', rec.sourceRecordId),
    });
    n++;
  }
  console.log(`[card-bodies] canada-lac ${label}: ${n} scan transcriptions`);
}

// ---- GEIPAN: actual case text (Détails + Identification), © CNES ------------
// D-030: the source's own narrative reproduced as CNES's attributed content
// (non-commercial fair-use + notice-and-takedown, COMPLIANCE §0.5/§2.1).
// Pack built by scripts/build-geipan-bodies.mjs — GITIGNORED, DB-only.
{
  const p = join(ROOT, 'dataSets', 'uap', 'card-bodies', 'geipan-bodies.json');
  if (existsSync(p)) {
    const pack = JSON.parse(readFileSync(p, 'utf8'));
    const d = JSON.parse(readFileSync(join(DATA, 'uap-geipan.json'), 'utf8'));
    let n = 0;
    for (const rec of Object.values(d.records)) {
      const body = pack.bodies[String(rec.sourceRecordId)];
      if (!body) continue;
      rows.push({ gislink: rec.gislink, body_long: body, body_long_source: 'source-text-reserved', body_long_as_of: pack._meta.generated, ...xl('geipan', rec.sourceRecordId) });
      n++;
    }
    console.log(`[card-bodies] geipan: ${n} actual-text bodies (source-text-reserved)`);
  } else console.warn('[card-bodies] WARNING: geipan-bodies.json missing — GEIPAN skipped');
}

// ---- Italy AM: actual case fields from the archive ---------------------------
// D-030: the source's own field values, verbatim Italian (source-text-reserved).
// Cases whose archive pages defeated both text-layer and vision extraction get
// a clearly-marked VegaVault facts note (vegavault-facts) — never fabricated
// source text. Pack entries: {kind:'source'|'facts', body}. GITIGNORED, DB-only.
{
  const p = join(ROOT, 'dataSets', 'uap', 'card-bodies', 'italy-bodies.json');
  if (existsSync(p)) {
    const pack = JSON.parse(readFileSync(p, 'utf8'));
    const d = JSON.parse(readFileSync(join(DATA, 'uap-italy.json'), 'utf8'));
    let src = 0, facts = 0;
    for (const rec of Object.values(d.records)) {
      const e = pack.bodies[String(rec.sourceRecordId)];
      if (!e) continue;
      e.kind === 'source' ? src++ : facts++;
      rows.push({
        gislink: rec.gislink,
        body_long: e.body,
        body_long_source: e.kind === 'source' ? 'source-text-reserved' : 'vegavault-facts',
        body_long_as_of: pack._meta.generated,
        ...xl('italy-am', rec.sourceRecordId),
      });
    }
    console.log(`[card-bodies] italy-am: ${src} actual-text bodies + ${facts} facts-note fallbacks`);
  } else console.warn('[card-bodies] WARNING: italy-bodies.json missing — Italy skipped');
}

// ---- Chile SEFAA: Spanish case narratives, © SEFAA/DGAC ---------------------
// D-030 Bucket C: the source's own text as attributed content (source-text-
// reserved), DB-only, English default via body_long_en (D-032). Pack built by
// scripts/build-chile-data.mjs — GITIGNORED.
{
  const p = join(ROOT, 'dataSets', 'uap', 'card-bodies', 'chile-bodies.json');
  if (existsSync(p)) {
    const pack = JSON.parse(readFileSync(p, 'utf8'));
    const d = JSON.parse(readFileSync(join(DATA, 'uap-chile.json'), 'utf8'));
    let n = 0;
    for (const rec of Object.values(d.records)) {
      const body = pack.bodies[String(rec.sourceRecordId)];
      if (!body) continue;
      rows.push({ gislink: rec.gislink, body_long: body, body_long_source: 'source-text-reserved', body_long_as_of: pack._meta.generated, ...xl('chile-sefaa', rec.sourceRecordId) });
      n++;
    }
    console.log(`[card-bodies] chile-sefaa: ${n} case narratives (source-text-reserved)`);
  } else console.warn('[card-bodies] WARNING: chile-bodies.json missing — Chile skipped');
}

console.log(`[card-bodies] ${rows.length} bodies to push`);
if (DRY) process.exit(0);

let updated = 0;
for (let i = 0; i < rows.length; i += 100) {
  const batch = rows.slice(i, i + 100);
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/update_card_bodies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
    body: JSON.stringify({ recs: batch }),
  });
  if (!res.ok) {
    console.error(`[card-bodies] batch ${i / 100} FAILED: HTTP ${res.status}`, (await res.text()).slice(0, 300));
    process.exit(1);
  }
  updated += await res.json();
  console.log(`[card-bodies] batch ${i / 100 + 1}/${Math.ceil(rows.length / 100)} ok (${updated} total)`);
}
console.log(`[card-bodies] done: ${updated} rows updated`);
