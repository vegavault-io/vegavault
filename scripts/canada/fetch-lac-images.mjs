// fetch-lac-images.mjs — mirror the digitized document images of the frozen
// LAC "Canada's UFOs" database (stage 0b; run AFTER fetch-lac-db.mjs — same
// host, same 2 s single-connection pace; never run both at once).
//
// Flow per item page already mirrored in raw/items/: extract its image-viewer
// link (001057-119.02-e.php?…), fetch that page, extract the real <img> src,
// download the image to raw/images/<isn>-<page>.<ext> (gitignored). The
// committed fetch manifest doubles as the preservation index.
//
// These page images are the Track-1 OCR source for records dated ≤1975
// (Crown copyright expired) and the fact source for later records
// (CARD_BODY_FULLTEXT_SPEC) — and they are the part of the dying host nothing
// else backs up at item granularity.
//
// Usage: node scripts/canada/fetch-lac-images.mjs [--limit N]
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, renameSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BASE = 'https://www.collectionscanada.gc.ca';
const SRC = join(ROOT, 'dataSets', 'sources', 'canada-lac');
const ITEMS_DIR = join(SRC, 'raw', 'items');
const IMAGES_DIR = join(SRC, 'raw', 'images');
const VIEWERS_DIR = join(SRC, 'raw', 'viewers');
const MANIFEST_PATH = join(SRC, 'manifests', 'image-manifest.json');
const UA = 'VegaVault-Archive/1.0 (non-commercial preservation of the archived LAC UFO database; rtnall@gmail.com)';
const DELAY_MS = 2000;
const LIMIT = (() => { const i = process.argv.indexOf('--limit'); return i !== -1 ? +process.argv[i + 1] : Infinity; })();

mkdirSync(IMAGES_DIR, { recursive: true });
mkdirSync(VIEWERS_DIR, { recursive: true });
const manifest = existsSync(MANIFEST_PATH) ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) : { _meta: { started: new Date().toISOString() }, images: {} };
let dirty = 0;
const saveManifest = () => {
  const tmp = MANIFEST_PATH + '.tmp';
  writeFileSync(tmp, JSON.stringify(manifest, null, 1));
  renameSync(tmp, MANIFEST_PATH);
  dirty = 0;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  await sleep(DELAY_MS);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      if (res.status === 404) return null;
    } catch { /* retry */ }
    await sleep(DELAY_MS * (attempt + 2));
  }
  return null;
}

const items = readdirSync(ITEMS_DIR).filter((f) => /^\d+-\d+\.html$/.test(f));
console.log(`[lac-images] ${items.length} item pages; mirroring their document images`);

let n = 0, ok = 0, missing = 0, fail = 0, skipped = 0;
for (const f of items) {
  const id = f.replace('.html', '');
  if (manifest.images[id] && manifest.images[id].status === 200) { skipped++; continue; }
  if (n++ >= LIMIT) break;
  const html = readFileSync(join(ITEMS_DIR, f), 'utf8');
  const viewer = (html.match(/001057-119\.02-e\.php\?[^"'<>]*/) || [])[0];
  if (!viewer) { manifest.images[id] = { status: 'no-viewer-link' }; missing++; continue; }
  const viewerPath = join(VIEWERS_DIR, `${id}.html`);
  let viewerText;
  if (existsSync(viewerPath)) {
    viewerText = readFileSync(viewerPath, 'utf8'); // saved by a prior run — no refetch
  } else {
    const viewerHtml = await get(`${BASE}/databases/ufo/${viewer.replace(/&amp;/g, '&')}`);
    if (!viewerHtml) { manifest.images[id] = { status: 'viewer-fetch-failed' }; fail++; continue; }
    viewerText = viewerHtml.toString('utf8');
    writeFileSync(viewerPath, viewerHtml); // keep — reruns then skip the refetch
  }
  // The actual scan is served from a separate data host
  // (data2.collectionscanada.gc.ca/e/e110/e00….jpg) — everything under
  // /000/001/ on the main host is site chrome (banners, share icons).
  const m2 = viewerText.match(/https?:\/\/data\d*\.collectionscanada\.gc\.ca\/[^"']+\.(?:jpe?g|gif|png|tiff?)/i);
  if (!m2) { manifest.images[id] = { status: 'no-image-src' }; missing++; continue; }
  const src = m2[0];
  const img = await get(src);
  if (!img) { manifest.images[id] = { status: 'image-fetch-failed', src }; fail++; continue; }
  const ext = (src.match(/\.(jpe?g|png|gif|tiff?)(\?|$)/i) || [, 'jpg'])[1].toLowerCase();
  const file = `${id}.${ext}`;
  writeFileSync(join(IMAGES_DIR, file), img);
  manifest.images[id] = { status: 200, src, file, bytes: img.length, sha1: createHash('sha1').update(img).digest('hex'), fetchedAt: new Date().toISOString() };
  ok++;
  if (++dirty >= 25) saveManifest();
  if ((ok + fail + missing) % 100 === 0) console.log(`[lac-images] ${ok + fail + missing}/${items.length - skipped} (ok ${ok}, missing ${missing}, fail ${fail})`);
}
manifest._meta.finished = new Date().toISOString();
manifest._meta.summary = { items: items.length, ok, missing, fail, skipped };
saveManifest();
console.log(`[lac-images] DONE: ${ok} images mirrored, ${missing} without scans, ${fail} failed (re-run to retry), ${skipped} already present`);
