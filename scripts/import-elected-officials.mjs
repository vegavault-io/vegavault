// import-elected-officials.mjs — trim fcATLAS's elected-officials dataset for
// the VegaVault Get Involved menu.
//
// Source: the sibling fcATLAS repo's git/data/elected-officials.json (2.9 MB,
// regenerated there by fcATLAS scripts/elected-officials/). VegaVault has no
// county cards, so we keep only what its menus show:
//   _national: executive + congressional leadership
//   per state: federal delegation (senators + representatives) + governor
// dropping byCounty and the state legislatures (~2.7 MB of it).
//
// Usage: node scripts/import-elected-officials.mjs
// Skips gracefully when the fcATLAS checkout isn't present (other machines);
// the committed git/data/elected-officials.json is the runtime artifact.
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, '..', 'fcATLAS', 'git', 'data', 'elected-officials.json');
const OUT = join(ROOT, 'git', 'data', 'elected-officials.json');

if (!existsSync(SRC)) {
  console.error('[officials] fcATLAS source not found at', SRC, '— keeping the committed copy.');
  process.exit(existsSync(OUT) ? 0 : 1);
}

const src = JSON.parse(readFileSync(SRC, 'utf8'));
const out = { _meta: { source: 'fcATLAS elected-officials dataset (trimmed: national + federal delegations + governors)', imported: new Date().toISOString().slice(0, 10) } };
out._national = {
  executive: src._national?.executive || [],
  leadership: src._national?.leadership || [],
};
let states = 0;
for (const [code, v] of Object.entries(src)) {
  if (code.startsWith('_') || !v || typeof v !== 'object') continue;
  const entry = {};
  if (v.federal) entry.federal = { senators: v.federal.senators || [], representatives: v.federal.representatives || [] };
  if (v.state && v.state.governor) entry.governor = v.state.governor;
  if (Object.keys(entry).length) { out[code] = entry; states++; }
}
writeFileSync(OUT, JSON.stringify(out));
console.log(`[officials] wrote ${OUT.replace(ROOT, '.')} — ${states} states, ${(JSON.stringify(out).length / 1024).toFixed(0)} KB`);
