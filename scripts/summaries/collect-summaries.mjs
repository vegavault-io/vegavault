// collect-summaries.mjs — merge the per-batch summary outputs (_work/out) into one
// committed pack per source (dataSets/uap/summaries/<source>.json), with QA.
// Reports batches that are missing, malformed, or short on gislinks so they can be
// re-run. The packs are VegaVault-authored factual summaries (facts aren't
// copyrightable) — committed as the source of truth.
//
// Usage: node scripts/summaries/collect-summaries.mjs
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const IN = join(ROOT, 'dataSets', 'uap', 'summaries', '_work', 'in');
const OUT = join(ROOT, 'dataSets', 'uap', 'summaries', '_work', 'out');
const PACK_DIR = join(ROOT, 'dataSets', 'uap', 'summaries');

const manifest = JSON.parse(readFileSync(join(IN, 'manifest.json'), 'utf8'));
const packs = {};           // source -> { gislink: summary }
const missing = [], malformed = [], shortfall = [];
let total = 0, filled = 0;

for (const b of manifest) {
  const source = b.source;
  const name = b.file.split('/').pop();
  const inRecs = JSON.parse(readFileSync(join(ROOT, b.file), 'utf8'));
  const outPath = join(OUT, source, name);
  packs[source] ||= {};
  if (!existsSync(outPath)) { missing.push(`${source}/${name}`); continue; }
  let obj;
  try {
    // some agent writes carry a UTF-8 BOM or ```json fences — strip both; the JSON is fine
    const raw = readFileSync(outPath, 'utf8').replace(/^﻿/, '').trim()
      .replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    obj = JSON.parse(raw);
  } catch { malformed.push(`${source}/${name}`); continue; }
  let got = 0;
  for (const rec of inRecs) {
    total++;
    const s = obj[rec.gislink];
    if (typeof s === 'string' && s.trim().length >= 10) { packs[source][rec.gislink] = s.trim(); filled++; got++; }
  }
  if (got < inRecs.length) shortfall.push(`${source}/${name} (${got}/${inRecs.length})`);
}

mkdirSync(PACK_DIR, { recursive: true });
const meta = {};
for (const [source, map] of Object.entries(packs)) {
  const lens = Object.values(map).map((s) => s.split(/\s+/).length);
  const avg = lens.length ? Math.round(lens.reduce((a, b) => a + b, 0) / lens.length) : 0;
  const over = lens.filter((w) => w > 110).length;
  writeFileSync(join(PACK_DIR, `${source}.json`), JSON.stringify({ _meta: { source, count: Object.keys(map).length, avgWords: avg, over110w: over, generated: '2026-07-24', method: 'Haiku 4.5 factual distillation of the source record text; <=~90 words, shorter when thinner, no invention.' }, summaries: map }, null, 1));
  meta[source] = { count: Object.keys(map).length, avgWords: avg, over110w: over };
}

console.log(`[collect] ${filled}/${total} summaries across ${Object.keys(packs).length} sources`);
console.log(JSON.stringify(meta, null, 1));
if (missing.length) console.log(`\nMISSING batches (${missing.length}):`, missing.join(' '));
if (malformed.length) console.log(`\nMALFORMED batches (${malformed.length}):`, malformed.join(' '));
if (shortfall.length) console.log(`\nSHORTFALL batches (${shortfall.length}):`, shortfall.join(' '));
if (missing.length || malformed.length || shortfall.length) { console.log('\n-> re-run the listed batches, then collect again.'); process.exitCode = 2; }
