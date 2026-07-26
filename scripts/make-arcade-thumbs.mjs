#!/usr/bin/env node
// Generate the arcade chooser's preview thumbnails FROM THE REAL GAMES.
// ----------------------------------------------------------------------------
//   node scripts/serve-git.mjs 8090      # in another terminal
//   node scripts/make-arcade-thumbs.mjs
//   node scripts/make-arcade-thumbs.mjs petri debris     # just these
//
// Output: git/games/thumbs/<slug>.png
//
// WHY generated and not drawn: a hand-made icon drifts away from the game the
// first time the art changes, and then the chooser is advertising something
// that no longer exists. Re-running this is the maintenance story — if a game
// gets re-themed, regenerate rather than redraw.
//
// The capture viewport is deliberately SMALL (360x300). The games are all
// responsive and verified down to 360x480, so they lay out honestly at this
// size. deviceScaleFactor is then set BELOW 1 so the page still lays out at
// 360 CSS px — a size the games are known-good at — while rasterising at
// two-thirds of that. That is the whole size-reduction strategy: no image
// tooling, no resampling step, and the layout is never asked to do something
// it was not tested at. Output is ~352x264 (4:3, see the clip below);
// displayed at 148-232px wide that is still comfortably retina.

import { chromium } from 'playwright-core';
import { mkdir, readdir, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', 'git', 'games', 'thumbs');
const BASE = 'http://127.0.0.1:8090';

// Per-game recipe for a representative frame. The goal is the game's CHARACTER
// at a glance, not a high score: enough state on screen that the thumbnail
// reads as that game and no other.
const PLAN = {
  // Cells scattered around the eyepiece, some prey some threat.
  petri:  { keys: [], mouse: [[250, 120], [120, 200]], settle: 2600 },
  // Mid-bloom on a pad, waveform live.
  tones:  { keys: ['1', '4', '2'], gap: 260, settle: 260 },
  // Blocks seated on the core plus a couple inbound.
  cipher: { keys: ['ArrowLeft', 'ArrowRight'], gap: 400, settle: 6500 },
  // A board with a real spread of carriers and decoded values.
  decode: { keys: ['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','ArrowLeft','ArrowUp','ArrowRight','ArrowDown','ArrowLeft','ArrowUp','ArrowRight'], gap: 130, settle: 700 },
  // Down a corridor, so the shelving banding and the fog both read.
  // STACKS draws only SURVEYED ground — an unexplored level is a black frame.
  // Drive a real circuit so the thumbnail shows racking, not fog.
  stacks: {
    keys: ['d','d','s','s','d','s','a','s','d','d','w','d','s','s','a','a'],
    gap: 300, settle: 1000,
  },
  // Wave 1 holds only a few large chunks, which reads as an empty black frame
  // at 78px. Firing repeatedly SPLITS them, so the thumbnail shows a field with
  // something in it — sweep the aim between shots so the hits land.
  debris: {
    keys: [' ', 'ArrowLeft', ' ', 'ArrowLeft', ' ', 'ArrowRight', ' ', 'ArrowRight',
           ' ', 'ArrowUp', ' ', 'ArrowLeft', ' '],
    gap: 240, settle: 1100,
  },
};

const slugs = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PLAN);

try {
  const res = await fetch(BASE + '/index.html');
  if (!res.ok) throw new Error('status ' + res.status);
} catch (e) {
  console.error(`\nCannot reach ${BASE} (${e.message}).`);
  console.error('Start it first:  node scripts/serve-git.mjs 8090\n');
  process.exit(2);
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });

for (const slug of slugs) {
  const plan = PLAN[slug];
  if (!plan) { console.log('skip (no plan):', slug); continue; }

  const ctx = await browser.newContext({ viewport: { width: 360, height: 300 }, deviceScaleFactor: 2 / 3 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));

  try {
    await page.goto(`${BASE}/games/${slug}/index.html`, { waitUntil: 'load', timeout: 15000 });
    await page.waitForTimeout(500);

    const btn = page.locator('.vv-overlay button').first();
    if (await btn.count()) await btn.click().catch(() => {});
    await page.waitForTimeout(400);

    for (const k of plan.keys) { await page.keyboard.press(k); await page.waitForTimeout(plan.gap || 200); }
    for (const [x, y] of plan.mouse || []) { await page.mouse.move(x, y); await page.waitForTimeout(500); }
    await page.waitForTimeout(plan.settle || 800);

    // If the bot managed to end the run, restart — a game-over screen is not a
    // preview of the game, and several of these clear their field on death.
    const over = await page.locator('.vv-overlay.is-open').count();
    if (over) {
      await page.locator('.vv-overlay button').first().click().catch(() => {});
      await page.waitForTimeout(1400);
    }

    // Hide the overlay for the shot (it may still be mid-fade) and clip to the
    // FIELD, so the HUD chrome does not eat the thumbnail. 3:2, centred.
    await page.addStyleTag({ content: '.vv-overlay{display:none !important}' });
    await page.waitForTimeout(200);

    const clip = await page.evaluate(() => {
      const f = document.querySelector('.vv-field');
      const r = f.getBoundingClientRect();
      // 4:3 to match the poster frame (Troy, 2026-07-25 — the tiles went from
      // 2:3 portrait to 4:3 landscape, "half the height they are"). Capturing
      // at the frame's own ratio is the point: object-fit: cover crops whatever
      // does not match, and at 3:2 in a 4:3 box it was throwing away a slice of
      // every screenshot's sides for no reason.
      const aspect = 4 / 3;
      let w = r.width, h = w / aspect;
      if (h > r.height) { h = r.height; w = h * aspect; }
      return {
        x: Math.round(r.x + (r.width - w) / 2),
        y: Math.round(r.y + (r.height - h) / 2),
        width: Math.round(w),
        height: Math.round(h),
      };
    });

    const path = join(OUT, `${slug}.png`);
    await page.screenshot({ path, clip });
    const size = (await stat(path)).size;
    console.log(`${slug.padEnd(7)} ${clip.width}x${clip.height}  ${(size / 1024).toFixed(1)} KB${errs.length ? '  ERRORS: ' + errs[0] : ''}`);
  } catch (e) {
    console.log(`${slug.padEnd(7)} FAILED — ${e.message}`);
  } finally {
    await ctx.close();
  }
}

await browser.close();

const files = await readdir(OUT);
let total = 0;
for (const f of files) total += (await stat(join(OUT, f))).size;
console.log(`\n${files.length} thumbnails, ${(total / 1024).toFixed(1)} KB total → git/games/thumbs/`);
