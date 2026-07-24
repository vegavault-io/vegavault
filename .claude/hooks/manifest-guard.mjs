#!/usr/bin/env node
// Stop hook — never let a stale publish manifest reach a deploy.
//
// git/netlify-manifest.txt is what makes a deletion actually take effect (D-013):
// the build deletes anything in Netlify's sticky workspace that is not in it. That
// cuts both ways — if the manifest is STALE, a file you just ADDED is not in it, and
// the build would delete your new file from the deploy. Silently.
//
// So: if git/ no longer matches the manifest, block and say so. Self-resolving —
// `node scripts/deploy.mjs` rewrites it and this passes.
//
// Exit 0 = allow stop. Exit 2 = block, stderr goes back to the agent.
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBLISH = join(ROOT, 'git');
const MANIFEST = join(PUBLISH, 'netlify-manifest.txt');

const SKIP_DIRS = new Set(['.git', '.netlify', 'node_modules', '.cache']);
const SKIP_FILES = new Set(['netlify-manifest.txt', 'netlify-prune.mjs']);

let payload = {};
try {
  const raw = readFileSync(0, 'utf8');
  if (raw.trim()) payload = JSON.parse(raw);
} catch { /* no stdin */ }

if (payload.stop_hook_active) process.exit(0);
if (!existsSync(PUBLISH) || !existsSync(MANIFEST)) process.exit(0);   // nothing to check

const sessionId = payload.session_id || 'unknown';
const markerDir = join(ROOT, '.claude', '.state');
const marker = join(markerDir, `manifest-nagged-${sessionId}`);
if (existsSync(marker)) process.exit(0);                              // never loop

const onDisk = [];
(function walk(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(join(dir, e.name)); continue; }
    const rel = relative(PUBLISH, join(dir, e.name)).split('\\').join('/');
    if (!SKIP_FILES.has(rel)) onDisk.push(rel);
  }
})(PUBLISH);

const listed = new Set(readFileSync(MANIFEST, 'utf8').split('\n').map(s => s.trim()).filter(Boolean));
const actual = new Set(onDisk);

const missing = [...actual].filter(f => !listed.has(f));   // new files the manifest doesn't know -> WOULD BE DELETED
const removed = [...listed].filter(f => !actual.has(f));   // deleted files still listed -> would not be pruned

if (!missing.length && !removed.length) process.exit(0);

try { mkdirSync(markerDir, { recursive: true }); writeFileSync(marker, 'x'); } catch {}

process.stderr.write(
  `git/netlify-manifest.txt is out of date — regenerate it before deploying:\n\n` +
  `    node scripts/deploy.mjs\n\n` +
  (missing.length
    ? `  ${missing.length} file(s) exist but are NOT in the manifest. Deploying now would DELETE them\n` +
      `  from the site (the build prunes anything unlisted):\n` +
      missing.slice(0, 8).map(f => `      + git/${f}`).join('\n') + '\n'
    : '') +
  (removed.length
    ? `  ${removed.length} file(s) are listed but no longer exist; they would not be pruned:\n` +
      removed.slice(0, 8).map(f => `      - git/${f}`).join('\n') + '\n'
    : '') +
  `\n  Why this matters: see docs/DECISIONS.md D-013.\n`
);
process.exit(2);
