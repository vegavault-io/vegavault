// census-classifications.mjs — survey SEFAA case-PDF classifications so the
// owner can set the ingest scope (INGEST_CHILE_NASA_FAA_HANDOFF §1 requires a
// C+D-style scope, but the site's real taxonomy must be measured, not assumed).
//
// Extracts each mirrored PDF's text (pdftotext -layout), pulls the form fields
// (Caso N°, fechas, lugar, región, estado, clasificación) and the closing
// "Caso clasificado como X" line, and writes a committed census:
// dataSets/sources/chile-sefaa/classification-census.json
//
// Usage: node scripts/chile/census-classifications.mjs
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
import { tmpdir } from 'os';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PDFS = join(ROOT, 'dataSets', 'sources', 'chile-sefaa', 'raw', 'pdfs');
const OUT = join(ROOT, 'dataSets', 'sources', 'chile-sefaa', 'classification-census.json');
const TXT = join(tmpdir(), 'sefaa-census');
mkdirSync(TXT, { recursive: true });

const field = (s, re) => { const m = s.match(re); return m ? m[1].replace(/\s+/g, ' ').trim() : null; };

const cases = {};
const classCounts = {};
let parsed = 0, noText = 0, noClass = 0;
const files = readdirSync(PDFS).filter((f) => f.endsWith('.pdf'));
for (const f of files) {
  const txtPath = join(TXT, f.replace(/\.pdf$/, '.txt'));
  try {
    if (!existsSync(txtPath)) execFileSync('pdftotext', ['-layout', join(PDFS, f), txtPath], { stdio: 'pipe' });
  } catch { noText++; continue; }
  const s = readFileSync(txtPath, 'latin1');
  if (s.trim().length < 50) { noText++; continue; }
  const caso = field(s, /Caso\s+N[°º�]?\s*:?\s*(\d+)/i) || f.match(/CASO-N._?-?(\d+)/i)?.[1] || null;
  // ONLY the closing sentence is authoritative ("Caso [fue] clasificado como X",
  // also "se clasifica como X"); the Clasificación: form box is usually empty
  // and grabbing past it pollutes the census. Normalize quotes and trim
  // trailing clauses ('"FALSO" ANTE LA FALTA DE…' -> FALSO).
  const closing = field(s, /[Cc]aso(?:\s+\w+){0,3}?\s+clasificad[oa]\s+como\s+([^\n.]+)/)
    || field(s, /clasificaci[oó�]n\s+como\s+([^\n.]+)/i)
    || field(s, /[Ss]e\s+clasific[oó�]\s+(?:al|el)\s+caso\s+como\s+([^\n.]+)/)
    || field(s, /clasificad[oa]\s+como\s+([^\n.]+)/i)
    || field(s, /se\s+clasifica(?:r[áa])?\s+como\s+([^\n.]+)/i);
  let bucket = '(none stated)';
  if (closing) {
    bucket = closing.toUpperCase()
      .replace(/["“”«»']/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      // cut trailing subordinate clauses after the classification token(s)
      .replace(/\s+(ANTE|DEBIDO|POR|YA QUE|DADO|SEG[UÚ�]N|EN|AL|,).*$/, '')
      .trim();
    if (!bucket) bucket = '(none stated)';
  }
  const estado = field(s, /Resoluci[oó�]n\s*:?\s*\n?\s*([A-Za-z�]+)/);
  classCounts[bucket] = (classCounts[bucket] || 0) + 1;
  if (bucket === '(none stated)') noClass++;
  cases[f] = {
    caso,
    fecha: field(s, /Fecha\s*\n?\s*Reporte?\s*:?\s*([\d-\/]+)/i) || field(s, /Fecha\s+(\d{2}-\d{2}-\d{4})/),
    lugar: field(s, /Lugar\s*:?\s*([^\n]{0,60})/),
    clasificacion: bucket,
    estado,
  };
  parsed++;
}

writeFileSync(OUT, JSON.stringify({
  _meta: { generated: new Date().toISOString().slice(0, 10), pdfs: files.length, parsed, noText, noClass },
  classCounts: Object.fromEntries(Object.entries(classCounts).sort((a, b) => b[1] - a[1])),
  cases,
}, null, 1));
console.log(JSON.stringify({ pdfs: files.length, parsed, noText, noClass }));
console.log('top classifications:');
for (const [k, v] of Object.entries(classCounts).sort((a, b) => b[1] - a[1]).slice(0, 20)) console.log(`  ${v}\t${k}`);
