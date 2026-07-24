#!/usr/bin/env node
// Fetch/assemble the flag SVG set for every geographic card -> git/flags/.
//
// Naming: flag-<GEO-CODE>.svg, exactly matching the `geo-code` field on the
// card (flag-US.svg, flag-US-TN.svg, flag-FR-31.svg) — one code path in the
// title template, zero runtime fallback logic.
//
// Sources:
//   countries      hampusborgos/country-flags (Wikimedia-sourced official
//                  designs, public domain, ISO-named; covers XK/EH/PS/TW/…)
//   US subregions  copied from the sibling fcATLAS repo's curated set
//                  (50 states + DC + territories, nibsbin/us-state-flags-svg
//                  provenance for the states)
//   FR subregions  the fetched French tricolor, duplicated per département
//                  (no authoritative per-département flag set exists —
//                  mirrors fcATLAS's county→state-flag precedent)
//   WORLD          no file (the Catalog card shows the home icon instead)
//
// Usage: node scripts/fetch-flags.mjs

import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, statSync, readdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REGIONS = join(ROOT, 'git', 'data', 'regions.json');
const OUT = join(ROOT, 'git', 'flags');
const FCATLAS_FLAGS = 'C:/Users/rtnal/Nextcloud/teluric/fcATLAS/git/flags';
const CDN = 'https://raw.githubusercontent.com/hampusborgos/country-flags/main/svg/';

const regions = JSON.parse(readFileSync(REGIONS, 'utf8'));
const codes = Object.keys(regions).filter(c => c !== 'WORLD');
const countries = codes.filter(c => /^[A-Z]{2}$/.test(c));
const usSubs = codes.filter(c => /^US-/.test(c));
const frSubs = codes.filter(c => /^FR-/.test(c));
console.log(`regions: ${countries.length} countries, ${usSubs.length} US-*, ${frSubs.length} FR-*`);

mkdirSync(OUT, { recursive: true });
const missing = [];
let fetched = 0, copied = 0, big = [];

// --- countries ---------------------------------------------------------------
for (const code of countries) {
  const dest = join(OUT, `flag-${code}.svg`);
  if (existsSync(dest)) { continue; }
  const url = CDN + code.toLowerCase() + '.svg';
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const svg = await r.text();
    if (!svg.trimStart().startsWith('<')) throw new Error('not svg');
    writeFileSync(dest, svg);
    fetched++;
    process.stdout.write(`  ${code} ${svg.length}B\n`);
  } catch (e) {
    missing.push(`${code}: ${e.message}`);
  }
}

// --- US subregions from fcATLAS ------------------------------------------------
if (!existsSync(FCATLAS_FLAGS)) {
  console.error(`FATAL: fcATLAS flag dir missing (${FCATLAS_FLAGS}). US state flags come from there`);
  console.error('       (upstream fallback: github nibsbin/us-state-flags-svg for the 50 states).');
  process.exit(1);
}
for (const code of usSubs) {
  const abbr = code.slice(3); // US-TN -> TN
  const src = join(FCATLAS_FLAGS, `flag-${abbr}.svg`);
  const dest = join(OUT, `flag-${code}.svg`);
  if (existsSync(dest)) continue;
  if (!existsSync(src)) { missing.push(`${code}: no fcATLAS flag-${abbr}.svg`); continue; }
  copyFileSync(src, dest);
  copied++;
}

// --- FR subregions = tricolor copies ------------------------------------------
const frFlag = join(OUT, 'flag-FR.svg');
if (!existsSync(frFlag)) { console.error('FATAL: flag-FR.svg missing — country pass failed?'); process.exit(1); }
const tricolor = readFileSync(frFlag);
for (const code of frSubs) {
  const dest = join(OUT, `flag-${code}.svg`);
  if (!existsSync(dest)) { writeFileSync(dest, tricolor); copied++; }
}

// --- report --------------------------------------------------------------------
for (const f of readdirSync(OUT)) {
  const kb = statSync(join(OUT, f)).size / 1024;
  if (kb > 100) big.push(`${f} ${Math.round(kb)}KB`);
}
const total = readdirSync(OUT).length;
const bytes = readdirSync(OUT).reduce((s, f) => s + statSync(join(OUT, f)).size, 0);
console.log(`\nflags: ${total} files, ${(bytes / 1048576).toFixed(1)} MB (${fetched} fetched, ${copied} copied)`);
if (big.length) console.log(`>100KB (${big.length}): ${big.join(', ')}`);
if (missing.length) {
  console.error(`\nMISSING (${missing.length}):\n  ` + missing.join('\n  '));
  process.exit(1);
}
console.log('coverage: COMPLETE');
