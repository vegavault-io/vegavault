// patch-data-summaries.mjs — overlay the summary packs into the committed
// git/data/uap-*.json record maps, so the files match the DB (invariant 6) after the
// summary rewrite. Idempotent. Run after collect-summaries and before committing.
//
// This is the file-side of the same overlay the build scripts should apply going
// forward; patching here keeps git/data current without needing every source's raw
// archive present locally to rebuild.
//
// Usage: node scripts/summaries/patch-data-summaries.mjs
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA = join(ROOT, 'git', 'data');
const PACK_DIR = join(ROOT, 'dataSets', 'uap', 'summaries');

const MAP = {
  'war-gov': 'uap-wargov.json',
  'blue-book': 'uap-bluebook.json',
  'canada-lac': 'uap-canada.json',
  'italy-am': 'uap-italy.json',
  'uk-tna': 'uap-uk.json',
  'chile-sefaa': 'uap-chile.json',
  'geipan': 'uap-geipan.json',
};

let patched = 0, missing = 0;
for (const [source, file] of Object.entries(MAP)) {
  const packPath = join(PACK_DIR, `${source}.json`);
  const dataPath = join(DATA, file);
  if (!existsSync(packPath)) { console.warn(`  no pack for ${source} — skipped`); continue; }
  if (!existsSync(dataPath)) { console.warn(`  no data file ${file} — skipped`); continue; }
  const pack = JSON.parse(readFileSync(packPath, 'utf8')).summaries || {};
  const data = JSON.parse(readFileSync(dataPath, 'utf8'));
  let n = 0, miss = 0;
  for (const rec of Object.values(data.records || {})) {
    const s = pack[rec.gislink];
    if (s) { rec.summary = s; n++; } else { miss++; }
  }
  writeFileSync(dataPath, JSON.stringify(data));
  console.log(`  ${source}: patched ${n} summaries into ${file}${miss ? ` (${miss} without a pack entry, left as-is)` : ''}`);
  patched += n; missing += miss;
}
console.log(`[patch-data] ${patched} summaries overlaid; ${missing} records had no pack entry`);
