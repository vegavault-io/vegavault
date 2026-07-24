// build-geipan-bodies.mjs — D-030 actual-text body pack for GEIPAN C+D cards.
//
// Emits dataSets/uap/card-bodies/geipan-bodies.json (GITIGNORED — rights-
// reserved text is DB-only, never committed / never in git/data) keyed by
// sourceRecordId ("ID Etude de Cas"), for the C+D records already in the
// crosswalk. Each body carries the source's ACTUAL text as CNES's attributed
// content (COMPLIANCE.md §0.5, §2.1; D-030 — non-commercial fair-use +
// notice-and-takedown), followed by our one-line classification gloss,
// explicitly marked as VegaVault's:
//
//   Détails: <"Détails" column, verbatim>
//
//   Identification (GEIPAN/CNES): <"Identification" column, verbatim>
//
//   Classification (VegaVault note): <A–D gloss>
//
// The CNES notice stays on the card verbatim (renderer, D-022); the deep link
// stays on the record. Scope stays C+D only (D-018).
//
// Usage: node scripts/build-geipan-bodies.mjs
import { createRequire } from 'module';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const XLSX = require('c:/Users/rtnal/Nextcloud/teluric/fcATLAS/node_modules/xlsx');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const IN_XLSX = join(ROOT, 'dataSets', 'sources', 'geipan', 'export_cas_2026-06-25.xlsx');
const CROSSWALK = JSON.parse(readFileSync(join(ROOT, 'dataSets', 'uap', 'crosswalk', 'geipan.json'), 'utf8'));
const OUT = join(ROOT, 'dataSets', 'uap', 'card-bodies', 'geipan-bodies.json');

// mirrors CLASS_GLOSS in build-geipan-data.mjs so cards read consistently
const CLASS_GLOSS = {
  A: 'A — fully identified after investigation',
  B: 'B — probably identified',
  C: 'C — unidentified for lack of data',
  D: 'D — unidentified after full investigation',
};

const wb = XLSX.readFile(IN_XLSX);
const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: null });

const bodies = {};
let cd = 0, noText = 0, notInCrosswalk = 0;
for (const r of rows) {
  const id = String(r['ID Etude de Cas']);
  const cls = (r['Classification'] || '').toString().trim().toUpperCase();
  if (!/^(C|D)/.test(cls)) continue; // C+D scope only (D-018)
  cd++;
  if (!CROSSWALK[id]) { notInCrosswalk++; continue; }
  const details = (r['Détails'] || '').toString().trim();
  const ident = (r['Identification'] || '').toString().trim();
  if (!details && !ident) { noText++; continue; }
  const parts = [];
  if (details) parts.push(`Détails: ${details}`);
  if (ident) parts.push(`Identification (GEIPAN/CNES): ${ident}`);
  parts.push(`Classification (VegaVault note): ${CLASS_GLOSS[cls] || cls}`);
  bodies[id] = parts.join('\n\n');
}

const lens = Object.values(bodies).map((b) => b.length).sort((a, b) => a - b);
const meta = {
  generated: new Date().toISOString().slice(0, 10),
  source: 'geipan',
  cases: Object.keys(bodies).length,
  note: 'Actual GEIPAN case text (Détails + Identification), © CNES, reproduced as attributed content under D-030 (non-commercial fair-use + notice-and-takedown). DB-only — this file is gitignored and must never be committed or copied into git/data.',
};
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ _meta: meta, bodies }, null, 1));
console.log(JSON.stringify({
  ...meta, cdRows: cd, noText, notInCrosswalk,
  minLen: lens[0], medianLen: lens[Math.floor(lens.length / 2)], maxLen: lens[lens.length - 1],
}));
