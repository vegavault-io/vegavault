#!/usr/bin/env node
// fcATLAS Color Audit
// ----------------------------------------------------------------------------
// Drives the live app via Playwright, samples computed CSS + Cesium entity
// colors, and writes a structured report. Re-run after any palette change.
//
//   npm run audit:colors            # headless
//   npm run audit:colors -- --headed  # watch the browser drive itself
//
// Exit code 0 = clean, 1 = findings. JSON+MD reports in scripts/output/.

import { chromium } from 'playwright';
import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import {
  PALETTE, FORBIDDEN_HEXES, IGNORED_SELECTOR_FRAGMENTS,
  DOM_CHECKPOINTS, CESIUM_CHECKPOINTS, DARK_MODE_SUBSET_IDS,
  RUNTIME, guessSourceFile,
} from './audit-colors.config.mjs';

const HEADED = process.argv.includes('--headed');
const findings = [];

function record({ class: cls, severity = 'medium', id, where, frame, saw, expected, note }) {
  findings.push({
    class: cls,
    severity,
    id,
    where,
    frame,
    saw,
    expected,
    note,
    sourceGuess: guessSourceFile(id || where, frame),
  });
}

// ---------------------------------------------------------------------------
// Pre-flight: wiki server must be reachable.
// ---------------------------------------------------------------------------
async function ensureWikiReachable() {
  try {
    // TiddlyWiki's serve command doesn't answer HEAD (returns 404), so use GET.
    const res = await fetch(RUNTIME.wikiHealthUrl, { method: 'GET' });
    if (!res.ok) throw new Error(`status ${res.status}`);
  } catch (err) {
    console.error('\n[audit:colors] Wiki dev server not reachable at', RUNTIME.wikiHealthUrl);
    console.error('  Reason:', err.message);
    console.error('\n  Start it in another terminal:');
    console.error('    cd C:\\Users\\rtnal\\Nextcloud\\teluric\\fcATLAS\\wiki-folder');
    console.error('    npx tiddlywiki . --listen port=8080 "readers=(anon)" "writers=(anon)"');
    console.error('\n  Then re-run: npm run audit:colors\n');
    process.exit(2);
  }
}

// ---------------------------------------------------------------------------
// In-page helpers (run inside the browser context, must be self-contained)
// ---------------------------------------------------------------------------

// Convert rgb(r, g, b) or rgba(r, g, b, a) → lowercase #rrggbb. Returns null if
// fully transparent (alpha 0) so we don't flag invisible colors.
const RGB_TO_HEX_FN = `
  function rgbToHex(s) {
    if (!s || s === 'transparent' || s === 'none') return null;
    const m = s.match(/rgba?\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)(?:\\s*,\\s*([0-9.]+))?\\s*\\)/);
    if (!m) return null;
    if (m[4] !== undefined && parseFloat(m[4]) === 0) return null;
    const toHex = (n) => Number(n).toString(16).padStart(2, '0');
    return ('#' + toHex(m[1]) + toHex(m[2]) + toHex(m[3])).toLowerCase();
  }
`;

// Walk a document (Document or ShadowRoot iframe document) and collect every
// computed color across the inspected CSS properties. Returns an array of
// { selector, prop, hex } entries for any hex that matches the forbidden set.
async function scanDocumentForForbiddenHexes(frame, forbiddenList, ignoredFragments) {
  const result = await frame.evaluate(
    ({ forbiddenList, ignoredFragments, rgbToHexSrc }) => {
      eval(rgbToHexSrc);
      const FORBIDDEN = new Set(forbiddenList);
      const props = ['color', 'background-color', 'border-top-color', 'border-right-color',
                     'border-bottom-color', 'border-left-color', 'outline-color', 'fill', 'stroke'];
      const hits = [];
      const all = document.querySelectorAll('*');

      const cssPath = (el) => {
        // Short, stable-ish selector path
        if (!el || el === document) return '';
        if (el.id) return '#' + el.id;
        const tag = el.tagName.toLowerCase();
        const cls = el.classList && el.classList.length ? '.' + Array.from(el.classList).slice(0, 3).join('.') : '';
        return tag + cls;
      };

      outer: for (const el of all) {
        const path = cssPath(el);
        for (const frag of ignoredFragments) {
          if (path.includes(frag)) continue outer;
        }
        const cs = getComputedStyle(el);
        for (const prop of props) {
          const v = cs.getPropertyValue(prop);
          const hex = rgbToHex(v);
          if (hex && FORBIDDEN.has(hex)) {
            hits.push({ selector: path, prop, hex });
            if (hits.length > 200) return hits; // safety cap
          }
        }
      }
      return hits;
    },
    { forbiddenList: Array.from(forbiddenList), ignoredFragments, rgbToHexSrc: RGB_TO_HEX_FN }
  );
  return result;
}

async function checkDomCheckpoint(parent, wiki, cp) {
  const frame = cp.frame === 'wiki' ? wiki : parent;
  const observed = await frame.evaluate(
    ({ selector, prop, rgbToHexSrc }) => {
      eval(rgbToHexSrc);
      const el = document.querySelector(selector);
      if (!el) return { found: false };
      const v = getComputedStyle(el).getPropertyValue(prop);
      return { found: true, raw: v, hex: rgbToHex(v) };
    },
    { selector: cp.selector, prop: cp.prop, rgbToHexSrc: RGB_TO_HEX_FN }
  );

  if (!observed.found) {
    if (cp.optional) return; // not present is fine
    record({
      class: 'dom-checkpoint',
      severity: 'low',
      id: cp.id,
      where: `${cp.frame}: ${cp.selector}`,
      frame: cp.frame,
      saw: '(element not found)',
      expected: cp.expectedAny.join(' or '),
    });
    return;
  }

  const sawHex = observed.hex;
  const expectedSet = new Set(cp.expectedAny.map((h) => h.toLowerCase()));
  if (!sawHex) {
    // transparent/none — only failure if we expected a real color
    record({
      class: 'dom-checkpoint',
      severity: 'low',
      id: cp.id,
      where: `${cp.frame}: ${cp.selector}`,
      frame: cp.frame,
      saw: observed.raw || 'transparent',
      expected: cp.expectedAny.join(' or '),
    });
    return;
  }
  if (!expectedSet.has(sawHex)) {
    record({
      class: 'dom-checkpoint',
      severity: 'medium',
      id: cp.id,
      where: `${cp.frame}: ${cp.selector} { ${cp.prop} }`,
      frame: cp.frame,
      saw: sawHex.toUpperCase(),
      expected: cp.expectedAny.join(' or '),
    });
  }
}

// ---------------------------------------------------------------------------
// Cesium sampling — runs inside the parent frame, returns entity colors.
// ---------------------------------------------------------------------------
async function sampleCesiumColor(page, mode, arg) {
  return page.evaluate(
    ({ mode, arg }) => {
      try {
        if (!window.viewer) return { error: 'window.viewer not defined' };

        const toHex = (cesiumColor) => {
          if (!cesiumColor) return null;
          const c = cesiumColor.red !== undefined ? cesiumColor :
                    (cesiumColor.getValue ? cesiumColor.getValue() : cesiumColor);
          if (!c || c.red === undefined) return null;
          const r = Math.round(c.red * 255), g = Math.round(c.green * 255), b = Math.round(c.blue * 255);
          return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase();
        };

        const readPolyline = (entity) => {
          if (!entity || !entity.polyline) return null;
          const mat = entity.polyline.material;
          if (!mat) return null;
          // SimpleMaterial / Color
          const col = mat.color || mat._color;
          if (!col) return null;
          return toHex(col.getValue ? col.getValue(window.viewer.clock.currentTime) : col);
        };

        if (mode === 'conusOutline') {
          // Find first dataSource with polyline entities at the national level
          const sources = window.viewer.dataSources;
          for (let i = 0; i < sources.length; i++) {
            const ds = sources.get(i);
            if (!ds || !ds.entities) continue;
            for (const ent of ds.entities.values) {
              const hex = readPolyline(ent);
              if (hex) return { hex };
            }
          }
          return { error: 'no polyline entity found in any dataSource' };
        }

        if (mode === 'countyOutline') {
          const map = window.countyOutlineMap || {};
          const ent = map[arg];
          if (!ent) return { error: `countyOutlineMap[${arg}] missing — state may not be loaded yet` };
          const hex = readPolyline(ent);
          return hex ? { hex } : { error: 'entity has no polyline material color' };
        }

        return { error: `unknown sample mode: ${mode}` };
      } catch (err) {
        return { error: err.message || String(err) };
      }
    },
    { mode, arg }
  );
}

async function runCesiumCheckpoint(page, cp) {
  // Drive setup
  if (cp.setup) {
    const setupResult = await page.evaluate(
      ({ action, arg }) => {
        try {
          if (action === 'switchState' && typeof window.switchState === 'function') {
            window.switchState(arg);
            return { ok: true };
          }
          if (action === 'switchCounty' && typeof window.switchCounty === 'function') {
            window.switchCounty(arg);
            return { ok: true };
          }
          if (action === 'goToConus' && typeof window.goToConus === 'function') {
            window.goToConus();
            return { ok: true };
          }
          return { ok: false, error: `window.${action} not callable` };
        } catch (err) {
          return { ok: false, error: err.message };
        }
      },
      cp.setup
    );

    if (!setupResult.ok) {
      record({
        class: 'cesium',
        severity: 'low',
        id: cp.id,
        where: cp.description,
        frame: 'parent',
        saw: `setup failed: ${setupResult.error}`,
        expected: cp.expected,
        note: 'Cesium hook missing — script can\'t test this checkpoint until window.* is exposed.',
      });
      return;
    }

    // Wait for navigation to settle
    await page.waitForTimeout(RUNTIME.navigationSettleMs);
  }

  const sampled = await sampleCesiumColor(page, cp.sample, cp.sampleArg);

  if (sampled.error) {
    record({
      class: 'cesium',
      severity: 'low',
      id: cp.id,
      where: cp.description,
      frame: 'parent',
      saw: `(error: ${sampled.error})`,
      expected: cp.expected,
    });
    return;
  }
  if (sampled.hex.toLowerCase() !== cp.expected.toLowerCase()) {
    record({
      class: 'cesium',
      severity: 'high',
      id: cp.id,
      where: cp.description,
      frame: 'parent',
      saw: sampled.hex,
      expected: cp.expected,
    });
  }
}

// ---------------------------------------------------------------------------
// Report formatting
// ---------------------------------------------------------------------------
function buildSummary() {
  const total = findings.length;
  const bySeverity = { high: 0, medium: 0, low: 0 };
  const byClass = {};
  for (const f of findings) {
    bySeverity[f.severity] = (bySeverity[f.severity] || 0) + 1;
    byClass[f.class] = (byClass[f.class] || 0) + 1;
  }
  return { total, bySeverity, byClass };
}

function buildMarkdown(summary, runMeta) {
  const lines = [];
  lines.push(`# Color Audit Report`);
  lines.push('');
  lines.push(`- **Run at:** ${runMeta.timestamp}`);
  lines.push(`- **App URL:** ${RUNTIME.appUrl}`);
  lines.push(`- **Mode:** ${HEADED ? 'headed' : 'headless'}`);
  lines.push(`- **Findings:** ${summary.total} (high: ${summary.bySeverity.high}, medium: ${summary.bySeverity.medium}, low: ${summary.bySeverity.low})`);
  lines.push('');

  if (summary.total === 0) {
    lines.push('✅ **No findings.** Live app colors match the expected palette.');
    return lines.join('\n');
  }

  // Group by class
  const grouped = {};
  for (const f of findings) {
    (grouped[f.class] = grouped[f.class] || []).push(f);
  }
  for (const [cls, items] of Object.entries(grouped)) {
    lines.push(`## ${cls} (${items.length})`);
    lines.push('');
    items.forEach((f, i) => {
      lines.push(`### ${i + 1}. ${f.id || f.where} _(severity: ${f.severity})_`);
      lines.push(`- **Where:** ${f.where}`);
      lines.push(`- **Saw:** \`${f.saw}\``);
      lines.push(`- **Expected:** \`${f.expected}\``);
      lines.push(`- **Likely source:** ${f.sourceGuess}`);
      if (f.note) lines.push(`- **Note:** ${f.note}`);
      lines.push('');
    });
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  await ensureWikiReachable();

  const projectRoot = resolve(new URL('..', import.meta.url).pathname.replace(/^\/(\w):/, '$1:'));
  const outputDir = resolve(projectRoot, RUNTIME.outputDir);
  if (!existsSync(outputDir)) await mkdir(outputDir, { recursive: true });

  const browser = await chromium.launch({
    headless: !HEADED,
    args: ['--disable-web-security'], // parent (file://) introspecting wiki iframe (http://) cross-origin
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  console.log(`[audit:colors] Navigating to ${RUNTIME.appUrl}`);
  await page.goto(RUNTIME.appUrl);

  // Wait for the Cesium viewer to initialize
  console.log('[audit:colors] Waiting for window.viewer...');
  await page.waitForFunction(() => typeof window.viewer !== 'undefined' && window.viewer !== null,
    { timeout: RUNTIME.viewerReadyTimeoutMs });

  // Allow state preload to finish (best-effort — don't block on it)
  console.log('[audit:colors] Waiting for state asset preload (best-effort)...');
  await page.waitForFunction(
    () => window.stateAssetCache && window.stateAssetCache.preloadComplete === true,
    { timeout: RUNTIME.preloadTimeoutMs }
  ).catch(() => console.log('  (preload not complete within timeout — proceeding anyway)'));

  // Locate the wiki iframe
  const wikiFrame = page.frames().find((f) => f.url().includes(':8080') || f.url().includes('fcATLASwiki'));
  if (!wikiFrame) {
    console.warn('[audit:colors] WARNING: wiki iframe not found — DOM checkpoints in "wiki" frame will be skipped.');
  }

  // -------------------------------------------------------------------------
  // Audit class 1 — forbidden hex hunt
  // -------------------------------------------------------------------------
  console.log('[audit:colors] Class 1: forbidden-hex hunt (parent frame)...');
  const parentHits = await scanDocumentForForbiddenHexes(page, FORBIDDEN_HEXES, IGNORED_SELECTOR_FRAGMENTS);
  for (const h of parentHits) {
    record({
      class: 'forbidden-hex',
      severity: 'high',
      id: `${h.selector}#${h.prop}`,
      where: `parent: ${h.selector} { ${h.prop} }`,
      frame: 'parent',
      saw: h.hex.toUpperCase(),
      expected: 'no Teluric-era hex',
    });
  }

  if (wikiFrame) {
    console.log('[audit:colors] Class 1: forbidden-hex hunt (wiki iframe)...');
    const wikiHits = await scanDocumentForForbiddenHexes(wikiFrame, FORBIDDEN_HEXES, IGNORED_SELECTOR_FRAGMENTS);
    for (const h of wikiHits) {
      record({
        class: 'forbidden-hex',
        severity: 'high',
        id: `${h.selector}#${h.prop}`,
        where: `wiki: ${h.selector} { ${h.prop} }`,
        frame: 'wiki',
        saw: h.hex.toUpperCase(),
        expected: 'no Teluric-era hex',
      });
    }
  }

  // -------------------------------------------------------------------------
  // Audit class 2 — per-element expected hex
  // -------------------------------------------------------------------------
  console.log('[audit:colors] Class 2: DOM checkpoints (light mode)...');
  for (const cp of DOM_CHECKPOINTS) {
    if (cp.frame === 'wiki' && !wikiFrame) continue;
    await checkDomCheckpoint(page, wikiFrame, cp);
  }

  // -------------------------------------------------------------------------
  // Audit class 3 — Cesium entity color sampling
  // -------------------------------------------------------------------------
  console.log('[audit:colors] Class 3: Cesium entity colors...');
  for (const cp of CESIUM_CHECKPOINTS) {
    await runCesiumCheckpoint(page, cp);
  }

  // -------------------------------------------------------------------------
  // Audit class 4 — dark mode subset
  // -------------------------------------------------------------------------
  if (wikiFrame) {
    console.log('[audit:colors] Class 4: dark mode toggle + re-scan...');
    const toggled = await wikiFrame.evaluate(() => {
      if (typeof window.fcatlasToggleDarkMode === 'function') {
        window.fcatlasToggleDarkMode();
        return true;
      }
      return false;
    }).catch(() => false);

    if (toggled) {
      await page.waitForTimeout(700); // let transitions complete
      const darkHits = await scanDocumentForForbiddenHexes(wikiFrame, FORBIDDEN_HEXES, IGNORED_SELECTOR_FRAGMENTS);
      for (const h of darkHits) {
        record({
          class: 'forbidden-hex-dark-mode',
          severity: 'medium',
          id: `${h.selector}#${h.prop}`,
          where: `wiki (dark): ${h.selector} { ${h.prop} }`,
          frame: 'wiki',
          saw: h.hex.toUpperCase(),
          expected: 'no Teluric-era hex (dark mode)',
        });
      }
      // Toggle back so the session ends in light mode
      await wikiFrame.evaluate(() => window.fcatlasToggleDarkMode && window.fcatlasToggleDarkMode()).catch(() => {});
    } else {
      console.log('  (window.fcatlasToggleDarkMode unavailable — skipping)');
    }
  }

  await browser.close();

  // -------------------------------------------------------------------------
  // Emit reports
  // -------------------------------------------------------------------------
  const summary = buildSummary();
  const runMeta = { timestamp: new Date().toISOString() };
  const jsonPath = join(outputDir, 'color-audit.json');
  const mdPath = join(outputDir, 'color-audit.md');

  await writeFile(jsonPath, JSON.stringify({
    runMeta,
    summary,
    palette: PALETTE,
    findings,
  }, null, 2));

  await writeFile(mdPath, buildMarkdown(summary, runMeta));

  console.log('');
  console.log(`[audit:colors] Findings: ${summary.total} (high: ${summary.bySeverity.high}, medium: ${summary.bySeverity.medium}, low: ${summary.bySeverity.low})`);
  console.log(`[audit:colors] Reports:`);
  console.log(`  ${jsonPath}`);
  console.log(`  ${mdPath}`);

  process.exit(summary.total === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('[audit:colors] FATAL:', err);
  process.exit(3);
});
