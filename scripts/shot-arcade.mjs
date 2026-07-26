#!/usr/bin/env node
// Capture live gameplay stills for visual review (not a test — a camera).
//   node scripts/shot-arcade.mjs [slug ...]
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), 'output', 'arcade');
const BASE = 'http://127.0.0.1:8090';
const PLAN = {
  // Only surveyed ground is drawn, so explore before shooting or the frame is fog.
  stacks: { keys: ['d','d','s','s','d','s','a','s','d','d','w','d','s','s','a','a'], gap: 300, wait: 1000 },
  petri:  { keys: ['d', 'd', 's'], mouse: [[520, 240], [300, 380]], wait: 2600 },
  tones:  { keys: ['1', '3', '2', '5', '4', '1'], wait: 1500 },
  cipher: { keys: ['ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowLeft'], wait: 5200 },
  decode: { keys: ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'], wait: 900 },
};

const slugs = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PLAN);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
await mkdir(OUT, { recursive: true });

for (const slug of slugs) {
  const plan = PLAN[slug] || { keys: [], wait: 2000 };
  const ctx = await browser.newContext({ viewport: { width: 760, height: 560 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  try {
    await page.goto(`${BASE}/games/${slug}/index.html`, { waitUntil: 'load' });
    await page.waitForTimeout(700);
    const btn = page.locator('.vv-overlay button').first();
    if (await btn.count()) await btn.click().catch(() => {});
    await page.waitForTimeout(500);
    for (const k of plan.keys) { await page.keyboard.press(k); await page.waitForTimeout(230); }
    for (const [x, y] of plan.mouse || []) { await page.mouse.move(x, y); await page.waitForTimeout(400); }
    await page.waitForTimeout(plan.wait);
    // Suppress the overlay so the still shows the FIELD, not an 82%-dimmed
    // version of it behind a title card. Purely a camera trick.
    if (!process.argv.includes('--overlay')) {
      await page.addStyleTag({ content: '.vv-overlay{display:none !important}' });
      await page.waitForTimeout(250);
    }
    await page.screenshot({ path: join(OUT, `live-${slug}.png`) });
    console.log('shot', slug);
  } catch (e) {
    console.log('FAILED', slug, e.message);
  } finally {
    await ctx.close();
  }
}
await browser.close();
