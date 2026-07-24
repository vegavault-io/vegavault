// Make the deploy AUTHORITATIVE: what is on disk is what goes live, deletions included.
//
// Why this exists. Netlify's build workspace (/opt/build/repo) PERSISTS between
// deploys, and our upload is unpacked ON TOP of it. A file deleted locally therefore
// keeps living in that workspace and keeps getting published — silently, forever.
// dashboard.html and two fcATLAS-era icons were still being served days after they
// were deleted, across several clean deploys. Redirecting the stale URLs only hides
// the symptom; this removes them.
//
// How. scripts/deploy.mjs writes netlify-manifest.txt (exactly the files we intend to
// publish) immediately before the upload. Anything in the workspace that is not in
// that manifest is a leftover, and is deleted here, at build time.
//
// Fail-safe by design: no manifest -> FAIL the build rather than guess. A suspicious
// prune (more extras than files we meant to publish) -> FAIL. We would rather ship
// nothing than ship the wrong thing.
import { readFileSync, readdirSync, statSync, unlinkSync, rmdirSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const MANIFEST = 'netlify-manifest.txt';
const SELF = 'netlify-prune.mjs';
const SKIP_DIRS = new Set(['.git', '.netlify', 'node_modules', '.cache']);

if (!existsSync(MANIFEST)) {
  console.error(
    `\n[prune] FATAL: ${MANIFEST} is missing.\n\n` +
    `        Deploy with:  node scripts/deploy.mjs\n\n` +
    `        Without the manifest this build cannot tell your files apart from stale\n` +
    `        ones left behind in Netlify's persistent build workspace, so it refuses\n` +
    `        to publish. See docs/RUNBOOK.md §3.\n`
  );
  process.exit(1);
}

const want = new Set(
  readFileSync(MANIFEST, 'utf8').split('\n').map(s => s.trim()).filter(Boolean)
);

if (want.size < 20) {
  console.error(`\n[prune] FATAL: ${MANIFEST} lists only ${want.size} files — it is truncated or corrupt.\n`);
  process.exit(1);
}

const found = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) walk(join(dir, e.name));
    } else {
      found.push(relative(ROOT, join(dir, e.name)).split('\\').join('/'));
    }
  }
})(ROOT);

const extras = found.filter(f => f !== MANIFEST && f !== SELF && !want.has(f));

if (extras.length > want.size) {
  console.error(
    `\n[prune] FATAL: would delete ${extras.length} files but only ${want.size} are meant to be\n` +
    `        published. That is not a stale-workspace cleanup, that is a bad manifest.\n`
  );
  process.exit(1);
}

console.log(`[prune] manifest: ${want.size} files · workspace: ${found.length} files`);
for (const f of extras) {
  try { unlinkSync(join(ROOT, f)); console.log(`[prune] removed stale: ${f}`); }
  catch (e) { console.warn(`[prune] could not remove ${f}: ${e.message}`); }
}
console.log(extras.length ? `[prune] ${extras.length} stale file(s) removed.` : '[prune] workspace already clean.');

// Drop now-empty directories the prune left behind (deepest first).
const dirs = new Set();
for (const f of extras) {
  const parts = f.split('/');
  for (let i = parts.length - 1; i > 0; i--) dirs.add(parts.slice(0, i).join('/'));
}
for (const d of [...dirs].sort((a, b) => b.length - a.length)) {
  try { rmdirSync(join(ROOT, d)); console.log(`[prune] removed empty dir: ${d}`); } catch { /* not empty — fine */ }
}

// The manifest and this pruner are build inputs, not site content.
for (const f of [MANIFEST, SELF]) {
  try { unlinkSync(join(ROOT, f)); } catch { /* already gone */ }
}
