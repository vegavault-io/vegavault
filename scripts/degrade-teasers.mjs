// degrade-teasers.mjs — Tier-2 degraded teasers for rights-reserved records (D-036).
//
// For sources we may NOT show faithfully (bucket C: Chile SEFAA, Canada LAC >1975),
// render the record's own page-1 to a heavily-degraded "blur + slice" teaser: the
// whole page gaussian-blurred (text unreadable) with a sharp ~30% sliver and an
// amber hairline (VV-ICD-001 redacted-file look). This is NON-SUBSTITUTIVE and
// entices the click through to the source (COMPLIANCE §0.5 fair-use posture),
// never a faithful copy. Output: git/thumbnails/teasers/<gislink>.webp (~2–8 KB,
// within SOURCES.md Standing Policy 1's ≤50 KB thumbnail carve-out).
//
// Source assets are read LOCALLY from the gitignored mirrors (never re-fetched):
//   Chile  — the SEFAA PDF (dataSets/sources/chile-sefaa), via the fetch manifest.
//   Canada — the LAC page scan (dataSets/sources/canada-lac/raw/images/<isn>-<page>.jpg).
// Which records get a teaser is decided by the build scripts, which set the
// media thumb to `thumbnails/teasers/<gislink>.webp`; this script fills those in.
//
// Usage:
//   node scripts/degrade-teasers.mjs                 # generate missing
//   node scripts/degrade-teasers.mjs --force         # regenerate all
//   node scripts/degrade-teasers.mjs --source chile  # one source
//   node scripts/degrade-teasers.mjs --limit 5       # smoke test
import { readFileSync, existsSync, mkdirSync, writeFileSync, rmSync } from 'fs';
import { join, dirname, basename } from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'git', 'thumbnails', 'teasers');
const TMP = join(ROOT, '.vvtmp-teasers');
mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });

const arg = (k) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : null; };
const FORCE = process.argv.includes('--force');
const ONLY = arg('--source');
const LIMIT = arg('--limit') ? +arg('--limit') : Infinity;

// ---- the Python degrade worker (recipe E: blur + slice + amber hairline) ----
// One reusable script; called per image. Keeps Pillow work out of Node.
const PY = join(TMP, '_degrade.py');
// UNIFORM MOSAIC (Troy 2026-07-21): the earlier blur+slice (sharp sliver + blurred
// rest) read as a half-loaded image. A uniform pixelation reads as deliberately
// censored/redacted — never as "still loading" — while staying non-substitutive
// (text unreadable). Slight blur softens the blocks; a faint darken sits it on-theme.
writeFileSync(PY, `import sys
from PIL import Image, ImageFilter
src, dst = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGB")
w = 400
im = im.resize((w, max(1, round(w*im.height/im.width))), Image.LANCZOS)
bw = max(1, w // 16)
small = im.resize((bw, max(1, round(bw*im.height/im.width))), Image.BILINEAR)
out = small.resize(im.size, Image.NEAREST).filter(ImageFilter.GaussianBlur(1.1))
out = Image.blend(out, Image.new("RGB", out.size, (18, 20, 25)), 0.16)
out.save(dst, "WEBP", quality=62, method=6)
`);

function pdfPage1ToPng(pdf, outPrefix) {
  // -r 80 low DPI is itself a quality cap; first page only.
  execFileSync('pdftoppm', ['-jpeg', '-r', '80', '-f', '1', '-l', '1', pdf, outPrefix], { stdio: 'ignore' });
  // pdftoppm appends -1 / -01 depending on page count width
  for (const suffix of ['-1.jpg', '-01.jpg', '-001.jpg']) {
    const p = outPrefix + suffix;
    if (existsSync(p)) return p;
  }
  return null;
}

function degrade(srcImg, gislink) {
  const dst = join(OUT, `${gislink}.webp`);
  execFileSync('python', [PY, srcImg, dst], { stdio: 'ignore' });
  return dst;
}

// ---- Chile: gislink -> local PDF via the fetch manifest ----
function chileJobs() {
  const recs = JSON.parse(readFileSync(join(ROOT, 'git', 'data', 'uap-chile.json'), 'utf8')).records;
  const man = JSON.parse(readFileSync(join(ROOT, 'dataSets', 'sources', 'chile-sefaa', 'manifests', 'fetch-manifest.json'), 'utf8')).pdfs;
  const url2file = {};
  for (const [u, e] of Object.entries(man)) if (e && e.file) url2file[u] = e.file;
  const jobs = [];
  for (const r of Object.values(recs)) {
    for (const m of (r.media || [])) {
      if (!String(m.thumb || '').startsWith('thumbnails/teasers')) continue;
      const rel = url2file[m.url];
      const pdf = rel && join(ROOT, 'dataSets', 'sources', 'chile-sefaa', rel);
      if (pdf && existsSync(pdf)) jobs.push({ gislink: r.gislink, kind: 'pdf', src: pdf });
    }
  }
  return jobs;
}

// ---- Canada: gislink -> local scan via isn/page in the viewer url ----
function canadaJobs() {
  const recs = JSON.parse(readFileSync(join(ROOT, 'git', 'data', 'uap-canada.json'), 'utf8')).records;
  const dir = join(ROOT, 'dataSets', 'sources', 'canada-lac', 'raw', 'images');
  const jobs = [];
  for (const r of Object.values(recs)) {
    for (const m of (r.media || [])) {
      if (!String(m.thumb || '').startsWith('thumbnails/teasers')) continue;
      const mm = /isn_id_nbr=(\d+).*?page_id_nbr=(\d+)/.exec(m.url || '');
      if (!mm) continue;
      const scan = join(dir, `${mm[1]}-${mm[2]}.jpg`);
      if (existsSync(scan)) jobs.push({ gislink: r.gislink, kind: 'img', src: scan });
    }
  }
  return jobs;
}

let jobs = [];
if (!ONLY || ONLY === 'chile') jobs = jobs.concat(chileJobs());
if (!ONLY || ONLY === 'canada') jobs = jobs.concat(canadaJobs());
jobs = jobs.slice(0, LIMIT);

let made = 0, skipped = 0, failed = 0;
for (const j of jobs) {
  const dst = join(OUT, `${j.gislink}.webp`);
  if (!FORCE && existsSync(dst)) { skipped++; continue; }
  try {
    let img = j.src;
    if (j.kind === 'pdf') {
      const png = pdfPage1ToPng(j.src, join(TMP, j.gislink));
      if (!png) { failed++; continue; }
      img = png;
    }
    degrade(img, j.gislink);
    made++;
    if (made % 100 === 0) console.log(`  ${made} generated…`);
  } catch (e) {
    failed++;
    console.log(`  FAIL ${j.gislink}: ${String(e.message || e).slice(0, 80)}`);
  }
}
try { rmSync(TMP, { recursive: true, force: true }); } catch {}
console.log(`teasers — ${made} generated, ${skipped} already present, ${failed} failed (of ${jobs.length} jobs)`);
