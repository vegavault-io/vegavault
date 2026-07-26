#!/usr/bin/env node
// uk-sweep-fetch.mjs — the FETCH half of the UK transcription sweep.
// ----------------------------------------------------------------------------
// The sweep is split in two on purpose: this script talks to TNA (slow, paced,
// one browser) while the READ half runs as workflow vision agents over the
// fetched pages. Splitting them means TNA pacing never throttles the readers
// and a reader failure never re-downloads a page.
//
// For each UK record, oldest-first:
//   1. digitised? (records API, cached in the census file) — false => skip forever
//   2. already checkpointed at >= max-pages or full? => skip
//   3. fetch up to --max-pages page images into  <scratch>/<iaid>/pNNNN.jpg
//   4. write <scratch>/<iaid>/READY.json  ({iaid, gislink, reference, pagesTotal, fetched})
// The reader picks up READY dirs, transcribes, merges checkpoints, and DELETES
// the dir — so disk usage stays bounded at roughly one wave of images.
//
// Pacing: one request at a time, --gap (default 1100 ms) between requests —
// ~0.9/s against TNA's welcomed 3,000 per 5 min, identifying UA. The census
// probe, the enumeration and every page fetch all ride the same pace.
//
// Resumable EVERYWHERE: census entries, enumeration cache (shared with the
// other two UK scripts), existing checkpoints, and READY dirs all short-
// circuit. Kill it anytime; rerun continues.
//
//   node scripts/uk-sweep-fetch.mjs --limit=8               # one wave
//   node scripts/uk-sweep-fetch.mjs --limit=40 --max-pages=24
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ARGV = process.argv.slice(2);
const flag = (n, d = '') => { const m = ARGV.find(a => a.startsWith(`--${n}=`)); return m === undefined ? d : m.slice(n.length + 3); };
const LIMIT = Number(flag('limit', 8)) || 8;
const MAX_PAGES = Number(flag('max-pages', 24)) || 24;
const GAP_MS = Number(flag('gap', 1100)) || 1100;
const SCRATCH = resolve(flag('scratch',
  'C:/Users/rtnal/AppData/Local/Temp/claude/c--Users-rtnal-Nextcloud-teluric-vegavault/44113c5d-c12e-4b2b-90f5-8987ab99a6d2/scratchpad/uk-sweep'));
const PROFILE = resolve(flag('profile',
  'C:/Users/rtnal/AppData/Local/Temp/claude/c--Users-rtnal-Nextcloud-teluric-vegavault/44113c5d-c12e-4b2b-90f5-8987ab99a6d2/scratchpad/tna-profile'));

const DISCOVERY = 'https://discovery.nationalarchives.gov.uk';
const SRC = join(ROOT, 'dataSets', 'sources', 'uk-tna', 'records.json');
const CROSSWALK = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'uk-tna.json');
const INDEX_DIR = join(ROOT, 'dataSets', 'sources', 'uk-tna', 'raw', 'image-index');
const TEXT_DIR = join(ROOT, 'dataSets', 'sources', 'uk-tna', 'raw', 'page-texts');
const CENSUS = join(ROOT, 'dataSets', 'sources', 'uk-tna', 'raw', 'digitised-census.json');

const nap = (ms) => new Promise(r => setTimeout(r, ms));
let last = 0;
async function paced() { const w = last + GAP_MS - Date.now(); if (w > 0) await nap(w); last = Date.now(); }

// Three consecutive TNA anomalies (5xx, timeout, challenge stub) end the run.
// One is weather; three in a row is the WAF saying no, and the polite response
// is to leave, not to keep knocking at any pace.
let anomalies = 0;
function anomaly(what) {
  anomalies++;
  console.log(`[uk-sweep-fetch] TNA anomaly ${anomalies}/3: ${what}`);
  if (anomalies >= 3) { throw new Error('TNA is challenging this client — parking the sweep; re-run after a long backoff.'); }
}
function calm() { anomalies = 0; }

const crosswalk = JSON.parse(readFileSync(CROSSWALK, 'utf8'));
const records = JSON.parse(readFileSync(SRC, 'utf8')).records
  .filter(r => r.id && crosswalk[r.id])
  .map(r => ({ iaid: r.id, gislink: crosswalk[r.id], reference: r.reference }));
const census = existsSync(CENSUS) ? JSON.parse(readFileSync(CENSUS, 'utf8')) : {};

mkdirSync(SCRATCH, { recursive: true });
mkdirSync(dirname(CENSUS), { recursive: true });

const ctx = await chromium.launchPersistentContext(PROFILE, { channel: 'msedge', headless: false, viewport: { width: 1100, height: 750 } });
const page = ctx.pages()[0] || await ctx.newPage();
await page.goto(`${DISCOVERY}/details/r/C10130119`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await nap(4000);

async function get(url, headers) { await paced(); return page.request.get(url, { headers }); }

let fetched = 0, skippedDone = 0, skippedUndig = 0, ready = 0;
try {
  for (const rec of records) {
    if (ready >= LIMIT) break;

    // Checkpoint says done (or not digitised)? Never touch TNA for it again.
    const chkPath = join(TEXT_DIR, `${rec.iaid}.json`);
    if (existsSync(chkPath)) {
      const chk = JSON.parse(readFileSync(chkPath, 'utf8'));
      if (chk.digitised === false) { skippedUndig++; continue; }
      const want = Math.min(MAX_PAGES, chk.pagesTotal || MAX_PAGES);
      let have = 0; for (let n = 1; chk.pages && chk.pages[String(n)]; n++) have++;
      if (have >= want) { skippedDone++; continue; }
    }
    const dir = join(SCRATCH, rec.iaid);
    if (existsSync(join(dir, 'READY.json'))) { ready++; continue; }   // fetched, awaiting a reader

    // Census (cached): the records API's digitised flag is the authority — the
    // "Digital copy of…" title heuristic was measured unreliable.
    // WAF-AWARE: their challenge stub answers 200 with an empty/HTML body, which
    // crashed the run as a JSON parse error. A stub is an ANOMALY, not data —
    // count it, leave the census entry unset for a later pass, and after three
    // in a row STOP THE RUN: at that point TNA is telling us to go away, and
    // continuing to knock is the thing the resource hard-stop forbids.
    if (!(rec.iaid in census)) {
      const r = await get(`${DISCOVERY}/API/records/v1/details/${rec.iaid}`, { Accept: 'application/json' });
      let dig = null;
      try { if (r.ok()) dig = (await r.json()).digitised === true; else anomaly(`census HTTP ${r.status()}`); }
      catch { anomaly('census challenge stub (non-JSON 200)'); }
      if (dig !== null) { census[rec.iaid] = dig; writeFileSync(CENSUS, JSON.stringify(census)); }
      else continue;   // unknown this run; a later pass re-asks
    }
    if (census[rec.iaid] === false) { skippedUndig++; continue; }

    // Enumeration (shared cache with the other UK scripts).
    let pages;
    const cached = join(INDEX_DIR, `${rec.iaid}.json`);
    if (existsSync(cached)) pages = JSON.parse(readFileSync(cached, 'utf8')).pages;
    else {
      const r = await get(`${DISCOVERY}/image/getthumbnail/${rec.iaid}`, { Accept: 'application/json' });
      if (!r.ok()) { anomaly(`enumerate HTTP ${r.status()} (${rec.gislink})`); continue; }
      try { pages = JSON.parse(await r.text()).map(e => ({ id: e.id, imageUrl: e.imageUrl })); }
      catch { anomaly(`enumerate challenge stub (${rec.gislink})`); continue; }
      calm();
      mkdirSync(INDEX_DIR, { recursive: true });
      writeFileSync(cached, JSON.stringify({ iaid: rec.iaid, fetched: new Date().toISOString(), pages }));
    }
    if (!pages.length) { census[rec.iaid] = false; writeFileSync(CENSUS, JSON.stringify(census)); skippedUndig++; continue; }

    const take = Math.min(MAX_PAGES, pages.length);
    mkdirSync(dir, { recursive: true });
    let ok = 0;
    for (let n = 1; n <= take; n++) {
      const out = join(dir, `p${String(n).padStart(4, '0')}.jpg`);
      if (existsSync(out)) { ok++; continue; }
      const r = await get(DISCOVERY + pages[n - 1].imageUrl, { Referer: `${DISCOVERY}/details/r/${rec.iaid}` });
      if (!r.ok()) { anomaly(`p${n} HTTP ${r.status()} (${rec.gislink})`); break; }
      writeFileSync(out, await r.body());
      calm(); ok++; fetched++;
    }
    if (ok === take) {
      writeFileSync(join(dir, 'READY.json'), JSON.stringify({
        iaid: rec.iaid, gislink: rec.gislink, reference: rec.reference,
        pagesTotal: pages.length, fetched: take,
      }));
      ready++;
      console.log(`[${rec.gislink}] ${rec.reference} — ${take}/${pages.length} page(s) READY`);
    }
  }
} finally {
  await ctx.close().catch(() => {});
}
console.log(`\n[uk-sweep-fetch] ready dirs this run: ${ready} · pages fetched: ${fetched} · ` +
            `already-done: ${skippedDone} · not-digitised: ${skippedUndig}`);
