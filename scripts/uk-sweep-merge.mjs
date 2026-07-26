#!/usr/bin/env node
// uk-sweep-merge.mjs — the MERGE step of the UK transcription sweep.
// ----------------------------------------------------------------------------
// Takes a reader workflow's journal.jsonl (each result = {iaid, pages:[{n,text}]}),
// merges the pages into the per-record checkpoints that build-uk-bodies assembles
// from, and DELETES each merged record's scratch image dir — the images were
// transient input (TNA terms: we publish transcription, never the images), and
// deleting here is what keeps the sweep's disk footprint at ~one wave.
//
// Tier safety mirrors build-uk-bodies: a page already held at an equal-or-higher
// tier is never overwritten, so re-running a wave's merge is idempotent and a
// supervised fable read can never be clobbered by a sweep.
//
//   node scripts/uk-sweep-merge.mjs --journal=<path to journal.jsonl> [--tier=sonnet]
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'fs';
import { join, dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ARGV = process.argv.slice(2);
const flag = (n, d = '') => { const m = ARGV.find(a => a.startsWith(`--${n}=`)); return m === undefined ? d : m.slice(n.length + 3); };
const JOURNAL = resolve(flag('journal', ''));
const TIER = flag('tier', 'sonnet');
const SCRATCH = resolve(flag('scratch',
  'C:/Users/rtnal/AppData/Local/Temp/claude/c--Users-rtnal-Nextcloud-teluric-vegavault/44113c5d-c12e-4b2b-90f5-8987ab99a6d2/scratchpad/uk-sweep'));
const TEXT_DIR = join(ROOT, 'dataSets', 'sources', 'uk-tna', 'raw', 'page-texts');
const TIER_RANK = { haiku: 0, sonnet: 1, fable: 2 };
const TODAY = new Date().toISOString().slice(0, 10);

if (!JOURNAL || !existsSync(JOURNAL)) { console.error('pass --journal=<workflow journal.jsonl>'); process.exit(1); }
if (!(TIER in TIER_RANK)) { console.error(`--tier must be one of ${Object.keys(TIER_RANK).join('/')}`); process.exit(1); }

mkdirSync(TEXT_DIR, { recursive: true });

let merged = 0, pagesIn = 0, pagesSkippedTier = 0, cleaned = 0, bad = 0;
for (const line of readFileSync(JOURNAL, 'utf8').trim().split('\n')) {
  let j; try { j = JSON.parse(line); } catch { continue; }
  if (j.type !== 'result') continue;
  const v = j.value && j.value.iaid ? j.value : (j.result && j.result.iaid ? j.result : null);
  if (!v || !Array.isArray(v.pages) || !v.pages.length) { bad++; continue; }

  const readyPath = join(SCRATCH, v.iaid, 'READY.json');
  if (!existsSync(readyPath)) { console.warn(`[merge] ${v.iaid}: no READY.json — merging without pagesTotal refresh`); }
  const meta = existsSync(readyPath) ? JSON.parse(readFileSync(readyPath, 'utf8')) : null;

  const chkPath = join(TEXT_DIR, `${v.iaid}.json`);
  const chk = existsSync(chkPath)
    ? JSON.parse(readFileSync(chkPath, 'utf8'))
    : { iaid: v.iaid, gislink: meta && meta.gislink, reference: meta && meta.reference, pages: {} };
  if (meta) { chk.gislink = meta.gislink; chk.reference = meta.reference; chk.pagesTotal = meta.pagesTotal; chk.digitised = true; }

  for (const p of v.pages) {
    if (!p || !Number.isInteger(p.n) || typeof p.text !== 'string' || !p.text.trim()) continue;
    const ex = chk.pages[String(p.n)];
    if (ex && TIER_RANK[ex.r] >= TIER_RANK[TIER]) { pagesSkippedTier++; continue; }
    chk.pages[String(p.n)] = { r: TIER, at: TODAY, text: p.text };
    pagesIn++;
  }
  writeFileSync(chkPath, JSON.stringify(chk, null, 1));
  merged++;

  // Images were transient input; the checkpoint is the durable artifact.
  const dir = join(SCRATCH, v.iaid);
  if (existsSync(dir)) { rmSync(dir, { recursive: true, force: true }); cleaned++; }
}

console.log(`[uk-sweep-merge] records merged: ${merged} · pages written: ${pagesIn} · ` +
            `pages left at higher tier: ${pagesSkippedTier} · scratch dirs deleted: ${cleaned} · malformed results: ${bad}`);
console.log('[uk-sweep-merge] next: node scripts/build-uk-bodies.mjs --limit=657   (keyless assemble-only)');
