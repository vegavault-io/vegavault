#!/usr/bin/env node
// fcATLAS Tiddler Audit
// ----------------------------------------------------------------------------
// Static lint over wiki-folder/tiddlers/ that flags orphan / superseded /
// transient tiddlers BEFORE they get baked into the production wiki. The build
// (build-local.ps1) bundles every .tid with no include/exclude filter, so dead
// files ship to fostercareatlas.us unless someone notices. This catches them.
//
//   npm run audit:tiddlers
//
// Warn-only by design: exit 0 unless a HIGH-severity finding exists (currently
// only duplicate titles — a genuine nondeterministic-bundling hazard). MEDIUM /
// LOW / INFO are advisory and never fail the run. JSON+MD reports in
// scripts/output/. See memory feedback_orphan_tiddlers.md.

import { writeFile, mkdir, readdir, readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join, basename, sep } from 'node:path';

// ---------------------------------------------------------------------------
// Paths (mirror audit-colors.mjs Windows-path resolution)
// ---------------------------------------------------------------------------
const projectRoot = resolve(new URL('..', import.meta.url).pathname.replace(/^\/(\w):/, '$1:'));
const tiddlersDir = join(projectRoot, 'wiki-folder', 'tiddlers');
const outputDir = join(projectRoot, 'scripts', 'output');

// Naming patterns that almost always mean authoring scratch / backup leftovers.
const SCRATCH_PATTERNS = [
  /\(restored\)/i,
  /\(copy\)/i,
  /^New Tiddler( \d+)?$/i,
  /^Draft of /i,
  /\.bak$/i,
  /^untitled/i,
  /^test\b/i,
  /\btmp\b/i,
];
// A trailing " <n>" (TiddlyWiki's duplicate suffix) is only suspicious when the base
// title without it also exists — otherwise "GA DFCS Region 2", "Foundation 2" etc. are
// legitimate names, not copies.

const findings = [];
function record(f) { findings.push(f); }

// ---------------------------------------------------------------------------
// Recursive .tid walk
// ---------------------------------------------------------------------------
async function walk(dir, acc) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return acc;
  }
  for (const ent of entries) {
    const full = join(dir, ent.name);
    if (ent.isDirectory()) {
      await walk(full, acc);
    } else if (ent.isFile() && ent.name.endsWith('.tid')) {
      acc.push(full);
    }
  }
  return acc;
}

// Parse a .tid file: the leading "key: value" lines (up to the first blank
// line) are the field block; the rest is the body. Returns { title, tags, body }.
function parseTid(raw, filePath) {
  const norm = raw.replace(/\r\n/g, '\n');
  const firstBlank = norm.indexOf('\n\n');
  const headerBlock = firstBlank === -1 ? norm : norm.slice(0, firstBlank);
  const body = firstBlank === -1 ? '' : norm.slice(firstBlank + 2);

  const fields = {};
  // Only treat the header block as fields if its first line looks like a field.
  // (Some root files are field-less wikitext; TiddlyWiki then titles them by filename.)
  const headerLines = headerBlock.split('\n');
  // A field line is "name:" optionally followed by a space + value. The value may be
  // empty (e.g. "list-before:" or an untagged "tags:") — those must NOT stop parsing,
  // or fields below them (like tags:/title:) get missed.
  const FIELD_RE = /^([A-Za-z][\w.-]*):(?:\s(.*))?$/;
  let looksLikeFields = FIELD_RE.test(headerLines[0] || '');
  if (looksLikeFields) {
    for (const line of headerLines) {
      const m = line.match(FIELD_RE);
      if (m) fields[m[1].toLowerCase()] = m[2] || '';
      else break;
    }
  }

  // Title fallback: filename without .tid, with $__ -> $:/ and _ -> /
  let title = fields.title;
  if (!title) {
    title = basename(filePath, '.tid').replace(/^\$__/, '$:/').replace(/_/g, '/');
  }
  return { title, tags: fields.tags || '', gislink: (fields.gislink || '').trim(), body: looksLikeFields ? body : norm };
}

// ---------------------------------------------------------------------------
// Report formatting
// ---------------------------------------------------------------------------
const SEV_ORDER = { high: 0, medium: 1, low: 2, info: 3 };

function buildSummary() {
  const bySeverity = { high: 0, medium: 0, low: 0, info: 0 };
  const byClass = {};
  for (const f of findings) {
    bySeverity[f.severity] = (bySeverity[f.severity] || 0) + 1;
    byClass[f.class] = (byClass[f.class] || 0) + 1;
  }
  return { total: findings.length, bySeverity, byClass };
}

function buildMarkdown(summary, runMeta) {
  const lines = [];
  lines.push('# Tiddler Audit Report', '');
  lines.push(`- **Run at:** ${runMeta.timestamp}`);
  lines.push(`- **Scanned:** ${runMeta.scanned} .tid files in \`wiki-folder/tiddlers/\``);
  lines.push(`- **Findings:** ${summary.total} (high: ${summary.bySeverity.high}, medium: ${summary.bySeverity.medium}, low: ${summary.bySeverity.low}, info: ${summary.bySeverity.info})`);
  lines.push('');
  if (summary.total === 0) {
    lines.push('No orphan / superseded / transient tiddlers detected.');
    return lines.join('\n');
  }
  const grouped = {};
  for (const f of findings) (grouped[f.class] = grouped[f.class] || []).push(f);
  for (const [cls, items] of Object.entries(grouped)) {
    lines.push(`## ${cls} (${items.length}) — severity: ${items[0].severity}`, '');
    for (const f of items) {
      lines.push(`- \`${f.file}\` — ${f.note}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  if (!existsSync(tiddlersDir)) {
    console.error(`[audit:tiddlers] tiddlers dir not found: ${tiddlersDir}`);
    process.exit(2);
  }
  if (!existsSync(outputDir)) await mkdir(outputDir, { recursive: true });

  const files = await walk(tiddlersDir, []);
  const records = [];
  const titleToFiles = new Map();   // title -> [relPath, ...]
  const titleSet = new Set();       // all titles present

  for (const full of files) {
    const rel = full.slice(tiddlersDir.length + 1);
    let raw;
    try { raw = await readFile(full, 'utf8'); } catch { continue; }
    const { title, tags, gislink, body } = parseTid(raw, full);
    records.push({ rel, file: basename(full), title, tags, gislink, body, isRoot: !rel.includes(sep) });
    titleSet.add(title);
    if (!titleToFiles.has(title)) titleToFiles.set(title, []);
    titleToFiles.get(title).push(rel);
  }

  // Check 1 — duplicate titles. Two files -> same tiddler = last-write-wins bundling.
  // Split by kind: system/UI ($:/...) collisions are the orphan-superseded hazard this
  // lint exists to stop (HIGH, fails the run). Plain-title collisions are content
  // tiddlers in different subfolders clobbering each other — a real data-integrity bug,
  // but a separate remediation (rename to be unique), so report it MEDIUM (advisory).
  for (const [title, paths] of titleToFiles) {
    if (paths.length <= 1) continue;
    const isSystem = title.startsWith('$:/');
    record({
      class: isSystem ? 'duplicate-title-system' : 'duplicate-title-content',
      severity: 'high',
      file: paths.join('  ||  '),
      note: `${paths.length} files declare title "${title}" — bundling is nondeterministic, one silently overwrites the other; ${isSystem ? 'keep one, delete the rest' : 'dedupe or disambiguate (see scripts/fix-duplicate-titles.mjs)'}`,
    });
  }

  // Check 1b — gislink collisions (HIGH). A gislink is the marker↔card key; two tiddlers
  // sharing one means the Cesium marker opens only the first. EXCEPT a bare FIPS shared
  // only among base-geography (root-level county/independent-city) tiddlers, which is the
  // legitimate Census case (e.g. 51760 = Richmond County + Richmond City). Flag a
  // domain-suffixed gislink shared by >1, or a bare FIPS held by any non-root (domain) tiddler.
  const byGislink = new Map();
  for (const r of records) { if (!r.gislink) continue; if (!byGislink.has(r.gislink)) byGislink.set(r.gislink, []); byGislink.get(r.gislink).push(r); }
  for (const [gl, group] of byGislink) {
    if (group.length <= 1) continue;
    const bareFips = /^\d{2,5}$/.test(gl);
    if (bareFips && group.every((r) => r.isRoot)) continue; // legit county/city share
    record({
      class: 'gislink-collision',
      severity: 'high',
      file: group.map((r) => r.rel).join('  ||  '),
      note: `${group.length} tiddlers share gislink "${gl}" — its marker opens only the first; give each a unique gislink (see scripts/fix-gislink-collisions.mjs)`,
    });
  }

  // Build a corpus index for reference lookups (Check 3 + 5).
  // Map each record's body once; reference = title substring appears in some OTHER body.
  const referencedTitles = new Set();
  for (const r of records) {
    if (!r.body) continue;
    // Cheap pass: only test titles we care about against this body below.
  }
  function isReferencedElsewhere(title, ownRel) {
    if (!title) return false;
    for (const r of records) {
      if (r.rel === ownRel) continue;
      if (r.body && r.body.includes(title)) return true;
    }
    return false;
  }

  for (const r of records) {
    const isState = r.title.startsWith('$:/state/') || r.file.startsWith('$__state_');

    // Check 2 — transient UI state shipped to prod (MEDIUM).
    if (isState) {
      record({
        class: 'transient-state',
        severity: 'medium',
        file: r.rel,
        note: `transient UI state ("${r.title}") regenerates at runtime — should not be committed/shipped`,
      });
    }

    // Check 3 — orphan fold-state pointing at a tiddler that no longer exists (MEDIUM).
    const fold = r.title.match(/^\$:\/state\/folded\/(.+)$/);
    if (fold && !titleSet.has(fold[1])) {
      record({
        class: 'orphan-fold-state',
        severity: 'medium',
        file: r.rel,
        note: `fold-state for "${fold[1]}", which has no tiddler — leftover from a deleted tiddler`,
      });
    }

    // Check 4 — scratch / backup naming (LOW). Plus a TW duplicate suffix " <n>" only
    // when the base title (without it) also exists.
    const dupSuffix = r.title.match(/^(.+) \d+$/);
    if (SCRATCH_PATTERNS.some((re) => re.test(r.title) || re.test(r.file.replace(/\.tid$/, ''))) ||
        (dupSuffix && titleSet.has(dupSuffix[1]))) {
      record({
        class: 'scratch-naming',
        severity: 'low',
        file: r.rel,
        note: `name "${r.title}" matches an authoring-scratch / backup pattern — verify it is intentional`,
      });
    }

    // Check 4b — orphan visibility config for a deleted custom button (MEDIUM). Only
    // custom targets ($:/custom/...); core buttons legitimately have no .tid file.
    const vis = r.title.match(/^\$:\/config\/ViewToolbarButtons\/Visibility\/(\$:\/custom\/.+)$/);
    if (vis && !titleSet.has(vis[1])) {
      record({
        class: 'orphan-visibility-config',
        severity: 'medium',
        file: r.rel,
        note: `visibility config for "${vis[1]}", which has no tiddler — leftover from a deleted button`,
      });
    }

    // Check 5 — untagged $:/custom/* UI not referenced anywhere (INFO, heuristic).
    if (r.title.startsWith('$:/custom/') && !r.tags.trim() && !isReferencedElsewhere(r.title, r.rel)) {
      record({
        class: 'unreferenced-custom-ui',
        severity: 'info',
        file: r.rel,
        note: `untagged custom UI ("${r.title}") not transcluded or referenced by any other tiddler — possible orphan (needs human judgment)`,
      });
    }
  }

  findings.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);

  const summary = buildSummary();
  const runMeta = { timestamp: new Date().toISOString(), scanned: files.length };
  await writeFile(join(outputDir, 'tiddler-audit.json'),
    JSON.stringify({ runMeta, summary, findings }, null, 2));
  await writeFile(join(outputDir, 'tiddler-audit.md'), buildMarkdown(summary, runMeta));

  console.log('');
  console.log(`[audit:tiddlers] Scanned ${files.length} .tid files`);
  console.log(`[audit:tiddlers] Findings: ${summary.total} (high: ${summary.bySeverity.high}, medium: ${summary.bySeverity.medium}, low: ${summary.bySeverity.low}, info: ${summary.bySeverity.info})`);
  for (const [cls, n] of Object.entries(summary.byClass)) console.log(`  - ${cls}: ${n}`);
  console.log(`[audit:tiddlers] Reports: scripts/output/tiddler-audit.{json,md}`);

  // Warn-only: fail the run only on HIGH (duplicate titles).
  process.exit(summary.bySeverity.high > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('[audit:tiddlers] FATAL:', err);
  process.exit(3);
});
