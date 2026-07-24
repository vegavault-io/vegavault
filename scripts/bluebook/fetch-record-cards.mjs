// fetch-record-cards.mjs — pull the first pages (the Project 10073 record
// card sits at/near page 1) of every NAID-matched Blue Book case from NARA's
// public S3 sanitized-series image chunks.
//
// Inputs: dataSets/uap/crosswalk/blue-book-naid.json (320 matches) + a
// naId->chunk map (%TEMP%/naid-chunk-map.json, rebuilt by the caller when
// stale). Output: dataSets/sources/nara-bluebook/scans/<naId>/<page>.jpg
// (gitignored) + a committed manifest. Feeds CARD_BODY_FULLTEXT Phase C
// (Track-1 PD transcriptions) and the official-701 disposition census.
//
// Usage: node scripts/bluebook/fetch-record-cards.mjs [--pages N]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCANS = join(ROOT, 'dataSets', 'sources', 'nara-bluebook', 'scans');
const MANIFEST_PATH = join(ROOT, 'dataSets', 'sources', 'nara-bluebook', 'manifests', 'record-card-manifest.json');
const S3 = 'https://s3.amazonaws.com/NARAprodstorage/';
const BASE = 'lz/bulk-downloads/uaps/textual-and-microfilm/';
const PAGES = (() => { const i = process.argv.indexOf('--pages'); return i !== -1 ? +process.argv[i + 1] : 2; })();

const xw = JSON.parse(readFileSync(join(ROOT, 'dataSets', 'uap', 'crosswalk', 'blue-book-naid.json'), 'utf8')).matches;
const chunkMap = JSON.parse(readFileSync(join(process.env.TEMP, 'naid-chunk-map.json'), 'utf8'));
mkdirSync(dirname(MANIFEST_PATH), { recursive: true });
const manifest = existsSync(MANIFEST_PATH) ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) : { cases: {} };

const listPages = async (naId) => {
  const prefix = `${BASE}597821-images-${chunkMap[naId]}/${naId}/`;
  const r = await fetch(`${S3}?list-type=2&prefix=${encodeURIComponent(prefix)}&max-keys=${PAGES + 3}`);
  const t = await r.text();
  // chunk-5 (302xxx NAIDs) folders ship JPEG-2000 (.jp2) — converted to .jpg
  // after download by scripts/bluebook/convert-jp2.py (Pillow has OpenJPEG).
  return [...t.matchAll(/<Key>([^<]+\.(?:jpg|jpeg|png|jp2))<\/Key>/gi)].map((m) => m[1]).sort().slice(0, PAGES);
};

const jobs = Object.entries(xw).map(([gislink, m]) => ({ gislink, naId: String(m.naId) }));
let done = 0, fetched = 0, skipped = 0;
const workers = Array.from({ length: 5 }, async () => {
  for (;;) {
    const job = jobs.shift();
    if (!job) return;
    if (manifest.cases[job.naId] && manifest.cases[job.naId].pages && manifest.cases[job.naId].pages.length) { skipped++; done++; continue; }
    try {
      const keys = await listPages(job.naId);
      const dir = join(SCANS, job.naId);
      mkdirSync(dir, { recursive: true });
      const pages = [];
      for (const key of keys) {
        const file = key.split('/').pop();
        const dest = join(dir, file);
        if (!existsSync(dest)) {
          const res = await fetch(S3 + key);
          if (!res.ok) continue;
          writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
        }
        pages.push(file);
      }
      manifest.cases[job.naId] = { gislink: job.gislink, pages, fetchedAt: new Date().toISOString().slice(0, 10) };
      fetched++;
    } catch (e) {
      manifest.cases[job.naId] = { gislink: job.gislink, error: String(e).slice(0, 120) };
    }
    if (++done % 50 === 0) {
      console.log(`[record-cards] ${done} cases (${fetched} fetched, ${skipped} cached)`);
      writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 1));
    }
  }
});
await Promise.all(workers);
writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 1));
const ok = Object.values(manifest.cases).filter((c) => c.pages && c.pages.length).length;
console.log(`[record-cards] DONE: ${ok}/${Object.keys(xw).length} cases have scans (${fetched} new, ${skipped} cached)`);
