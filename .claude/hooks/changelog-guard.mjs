#!/usr/bin/env node
// Stop hook — the trail is not optional.
//
// If code/data/docs-worthy files changed but docs/CHANGELOG.md was NOT touched
// since, block the stop once and tell the agent to log it. This is self-resolving:
// updating CHANGELOG.md makes it newer than the changed files and the hook passes.
//
// Exit 0 = allow stop. Exit 2 = block, and stderr goes back to the agent.
import { readFileSync, existsSync, statSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CHANGELOG = join(ROOT, 'docs', 'CHANGELOG.md');

// Watched trees. The built wiki is excluded — it is an artifact, not a change.
const WATCH = [
  ['git', ['.js', '.html', '.json', '.toml']],
  ['wiki-folder/tiddlers', ['.tid', '.js']],
  ['scripts', ['.mjs', '.js']],
  ['supabase/functions', ['.ts']],
];
const IGNORE = new Set(['vegavaultwiki.html']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'data', 'output', 'icons', 'flags']);

function newestChange() {
  let newest = 0, who = null;
  for (const [rel, exts] of WATCH) {
    const base = join(ROOT, rel);
    if (!existsSync(base)) continue;
    const walk = (dir) => {
      let entries;
      try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of entries) {
        if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(join(dir, e.name)); continue; }
        if (IGNORE.has(e.name) || !exts.includes(extname(e.name))) continue;
        const p = join(dir, e.name);
        try {
          const m = statSync(p).mtimeMs;
          if (m > newest) { newest = m; who = p.slice(ROOT.length + 1); }
        } catch { /* transient */ }
      }
    };
    walk(base);
  }
  return { newest, who };
}

// Read the hook payload (session_id lets us block at most once per session, so a
// stubborn state can never trap the agent in a loop).
let payload = {};
try {
  const raw = readFileSync(0, 'utf8');
  if (raw.trim()) payload = JSON.parse(raw);
} catch { /* no stdin — fine */ }

const sessionId = payload.session_id || 'unknown';
const markerDir = join(ROOT, '.claude', '.state');
const marker = join(markerDir, `nagged-${sessionId}`);

if (payload.stop_hook_active || existsSync(marker)) process.exit(0);

const { newest, who } = newestChange();
if (!newest) process.exit(0);

const logged = existsSync(CHANGELOG) ? statSync(CHANGELOG).mtimeMs : 0;

// 2-minute slack: a changelog written just before a final formatting tweak still counts.
if (logged + 120_000 >= newest) process.exit(0);

try { mkdirSync(markerDir, { recursive: true }); writeFileSync(marker, new Date(newest).toISOString()); } catch {}

process.stderr.write(
  `You changed ${who} but did not update docs/CHANGELOG.md.\n\n` +
  `Add an entry now (newest first, under a "## YYYY-MM-DD — headline" heading):\n` +
  `  · what changed and why\n` +
  `  · anything the next session must know\n` +
  `  · move anything you finished out of "## Open"; add anything you discovered into it\n\n` +
  `If you made a judgement call someone might later undo, add an ADR to docs/DECISIONS.md too.\n` +
  `The next session — human or model — starts from what you write down.\n`
);
process.exit(2);
