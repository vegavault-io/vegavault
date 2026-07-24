// fetch-am-pdfs.mjs — mirror the Aeronautica Militare OVNI archive PDFs.
//
// The Italian Air Force publishes its UAP reporting archive as per-year PDFs
// (1972–present) plus "Categoria D" (unidentified) annexes on
// https://www.aeronautica.difesa.it/ovni/. The committed
// dataSets/sources/italy-am/pdf-manifest.json lists every PDF linked from that
// page (assembled from the live page 2026-07-15); this script downloads them
// next to it. The PDFs themselves are gitignored (dataSets/sources/**/*.pdf);
// sha1s recorded back into the manifest make the mirror verifiable.
//
// Note: downloads go through curl, not Node fetch — the host's TLS stack
// rejects undici's handshake ("fetch failed") while curl negotiates fine.
//
// Usage: node scripts/italy/fetch-am-pdfs.mjs
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto';
import { execFileSync } from 'child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = join(ROOT, 'dataSets', 'sources', 'italy-am');
const MANIFEST_PATH = join(SRC, 'pdf-manifest.json');
const UA = 'VegaVault-Archive/1.0 (non-commercial; rtnall@gmail.com)';

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
let ok = 0, skipped = 0, failed = 0;
for (const entry of manifest.pdfs) {
  const dest = join(SRC, entry.file);
  if (existsSync(dest) && entry.sha1) { skipped++; continue; }
  await new Promise((r) => setTimeout(r, 1000));
  try {
    execFileSync('curl', ['-sf', '-A', UA, '-o', dest, entry.url], { stdio: 'pipe' });
    const buf = readFileSync(dest);
    if (!buf.length || !buf.subarray(0, 5).toString().startsWith('%PDF')) throw new Error('not a PDF');
    entry.bytes = buf.length;
    entry.sha1 = createHash('sha1').update(buf).digest('hex');
    entry.fetchedAt = new Date().toISOString();
    ok++;
    console.log(`[italy-am] ${entry.file} (${(buf.length / 1024).toFixed(0)} KB)`);
  } catch (e) {
    entry.error = String(e);
    failed++;
    console.error(`[italy-am] FAILED ${entry.file}: ${e}`);
  }
}
writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 1));
console.log(`[italy-am] done: ${ok} fetched, ${skipped} already present, ${failed} failed`);
