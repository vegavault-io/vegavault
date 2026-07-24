#!/usr/bin/env node
// SessionStart hook: orients every session (human-driven or agent) before it
// touches anything: the invariants, the open work, and where the docs are.
// stdout from this hook is injected into the session's context.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function openItems() {
  const p = join(ROOT, 'docs', 'CHANGELOG.md');
  if (!existsSync(p)) return [];
  const md = readFileSync(p, 'utf8');
  const start = md.indexOf('## Open');
  if (start === -1) return [];
  const end = md.indexOf('\n## ', start + 4);
  const block = md.slice(start, end === -1 ? undefined : end);
  return block.split('\n').filter(l => /^- \[ \]/.test(l.trim())).map(l => l.trim().replace(/^- \[ \]\s*/, ''));
}

const open = openItems();

console.log(`
════ VegaVault ════════════════════════════════════════════════════════════════
Public atlas of declassified UAP records on a Cesium globe, cards in a
TiddlyWiki iframe. Every record cites its source. Live counts come from the
Catalog card; never hardcode totals.

INVARIANTS (details: docs/DECISIONS.md):
  1. Coordinates come from the source or a gazetteer, never guessed.
     Unlocated records are card-only.
  2. Every record cites its source, and the link resolves.
  3. gislink ids are append-only. Builds print newMints; it must be 0.
  4. Source rights and required notices follow COMPLIANCE.md.
  5. Cards are identical across sources. Same fields, same order.
  6. Files and DB must agree: change a build script -> push to Supabase.

BEFORE FIXING SOMETHING THAT LOOKS WRONG: read docs/DECISIONS.md. Several
odd-looking things are deliberate (D-003 alias order, D-006 war.gov thumbnails)
and were already re-litigated at real cost.

GOTCHAS: rebuild the wiki from PowerShell (bash fails SILENTLY); deploy ONLY via
"node scripts/deploy.mjs" (Netlify's workspace persists, so a deleted file keeps
being served unless the manifest prunes it); a new Supabase table needs explicit
REVOKE (RLS alone is not enough).

VERIFY BY RUNNING. No test suite; drive the app headlessly, collect pageerrors.

WHEN YOU CHANGE ANYTHING: add an entry to docs/CHANGELOG.md before you finish.
The next session starts from what you wrote down.
${open.length ? `\nOPEN WORK (docs/CHANGELOG.md):\n${open.slice(0, 8).map(i => '  · ' + i.replace(/\*\*/g, '')).join('\n')}` : ''}
═══════════════════════════════════════════════════════════════════════════════
`.trim());
