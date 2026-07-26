#!/usr/bin/env node
// VegaVault arcade verification harness
// ----------------------------------------------------------------------------
// There is no test suite; the house rule is "verify by running". This drives the
// real arcade in headless msedge — both each game standalone and each game
// launched through the shell's #arcade-modal — collecting pageerrors and
// asserting on state a user would actually experience.
//
//   node scripts/serve-git.mjs 8090      # in another terminal
//   node scripts/verify-arcade.mjs
//   node scripts/verify-arcade.mjs --headed        # watch it drive
//   node scripts/verify-arcade.mjs --game=petri    # one game only
//
// Exit 0 = clean, 1 = findings, 2 = could not run.
//
// WHY it checks pixels and not just "no error": a canvas game that renders
// nothing while throwing nothing is the failure mode that actually ships. Every
// game here must prove it drew something that varies.

import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'output', 'arcade');

const ARGV = process.argv.slice(2);
const HEADED = ARGV.includes('--headed');
const BASE = (ARGV.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://127.0.0.1:8090';
const ONLY = (ARGV.find(a => a.startsWith('--game=')) || '').split('=')[1] || null;

const GAMES = [
  { slug: 'petri',  keys: ['w', 'a', 's', 'd'],                       surface: 'canvas' },
  { slug: 'tones',  keys: ['1', '2', '3', '4', '5'],                  surface: 'canvas' },
  { slug: 'cipher', keys: ['ArrowLeft', 'ArrowRight', 'a', 'd'],      surface: 'canvas' },
  { slug: 'decode', keys: ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'], surface: 'dom' },
  // touch:true opts a game into checkTouch(). It is a flag rather than a
  // default because that check asserts on world MOVEMENT after a drag, which
  // only means something for a game steered by dragging — decode's DOM tiles
  // would be held to a contract they do not have.
  { slug: 'stacks', keys: ['w', 'a', 's', 'd'],                       surface: 'canvas', touch: true },
  { slug: 'debris', keys: ['ArrowLeft', 'ArrowUp', 'ArrowRight', ' '], surface: 'canvas' },
].filter(g => !ONLY || g.slug === ONLY);

const findings = [];
const fail = (id, detail) => { findings.push({ id, detail }); console.log(`  FAIL  ${id} — ${detail}`); };
const pass = (id, detail = '') => console.log(`  ok    ${id}${detail ? ' — ' + detail : ''}`);

// Fonts are the ONLY permitted third-party origin. Anything else is a finding:
// these games must work offline-ish and must not phone home.
const ALLOWED_HOSTS = [/^https:\/\/fonts\.googleapis\.com/, /^https:\/\/fonts\.gstatic\.com/];

async function ensureServer() {
  try {
    const res = await fetch(BASE + '/index.html');
    if (!res.ok) throw new Error('status ' + res.status);
  } catch (e) {
    console.error(`\nCannot reach ${BASE} (${e.message}).`);
    console.error('Start it first:  node scripts/serve-git.mjs 8090\n');
    process.exit(2);
  }
}

// Attach error collection to a page. Returns the live arrays.
function watch(page) {
  const errors = [];
  const requests = [];
  page.on('pageerror', e => errors.push('pageerror: ' + (e && e.message ? e.message : String(e))));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('request', r => {
    const u = r.url();
    if (u.startsWith(BASE) || u.startsWith('data:') || u.startsWith('blob:') || u === 'about:blank') return;
    requests.push(u);
  });
  return { errors, requests };
}

// Does this surface actually show something? For canvas we sample the backing
// store and require real variance; for DOM we require rendered tiles with size.
async function surfaceIsAlive(frame, kind) {
  return frame.evaluate((k) => {
    if (k === 'canvas') {
      const c = document.querySelector('canvas');
      if (!c) return { ok: false, why: 'no canvas element' };
      if (!c.width || !c.height) return { ok: false, why: `canvas backing store is ${c.width}x${c.height}` };
      const ctx = c.getContext('2d');
      if (!ctx) return { ok: false, why: 'no 2d context (webgl game?)' };
      // Sample the WHOLE canvas, not a top-left 400x400 crop. Games that draw
      // centrally (tones' pads and blooms sit mid-canvas) read as blank from
      // the corner alone — measured 1 colour in the crop vs 33 across the full
      // buffer on the same frame.
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const seen = new Set();
      for (let i = 0; i < d.length; i += 4 * 97) {
        seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
        if (seen.size > 12) break;
      }
      return seen.size > 3
        ? { ok: true, why: `${seen.size}+ distinct sampled colours` }
        : { ok: false, why: `canvas is near-uniform (${seen.size} colours) — drew nothing` };
    }
    const tiles = [...document.querySelectorAll('[class*="tile"], [data-tile], [data-value]')]
      .filter(el => el.getBoundingClientRect().width > 4);
    return tiles.length
      ? { ok: true, why: `${tiles.length} rendered tiles` }
      : { ok: false, why: 'no rendered tiles found' };
  }, kind);
}

// Assert on a RUNNING game, not on whatever state the bot drifted into.
// Driving random keys can legitimately end a run (tones' EXCHANGE fails on a
// wrong answer, petri dies on a larger cell), and a game-over screen clears
// its field by design — so sampling then measures nothing useful. Restart
// first if an overlay is up, then sample.
async function ensureRunning(frame) {
  const ov = frame.locator('.vv-overlay.is-open');
  if (await ov.count()) {
    await startGame(frame);
    await frame.waitForTimeout(600);
  }
}

// Click whatever starts the game. The overlay button is the contract.
async function startGame(frame) {
  const btn = frame.locator('.vv-overlay.is-open button, .vv-overlay button').first();
  if (await btn.count()) {
    await btn.click({ timeout: 3000 }).catch(() => {});
    return true;
  }
  await frame.locator('body').click({ position: { x: 40, y: 40 } }).catch(() => {});
  return false;
}

// --- 1. each game standalone ------------------------------------------------
async function checkStandalone(browser, game) {
  console.log(`\n[standalone] ${game.slug}`);
  const ctx = await browser.newContext({ viewport: { width: 760, height: 560 } });
  const page = await ctx.newPage();
  const { errors, requests } = watch(page);

  try {
    const res = await page.goto(`${BASE}/games/${game.slug}/index.html`, { waitUntil: 'load', timeout: 15000 });
    if (!res || !res.ok()) { fail(`${game.slug}:load`, `HTTP ${res ? res.status() : 'no response'}`); return; }

    await page.waitForTimeout(400);
    await startGame(page);
    for (const k of game.keys) { await page.keyboard.press(k); await page.waitForTimeout(90); }
    await page.mouse.move(380, 300);
    await page.mouse.click(380, 300);
    await page.waitForTimeout(2200);

    await ensureRunning(page);
    const alive = await surfaceIsAlive(page, game.surface);
    alive.ok ? pass(`${game.slug}:renders`, alive.why) : fail(`${game.slug}:renders`, alive.why);

    // Responsive: the game must survive being squeezed and stretched.
    for (const vp of [{ width: 360, height: 480 }, { width: 1200, height: 800 }, { width: 760, height: 560 }]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(500);
      await ensureRunning(page);
      const a = await surfaceIsAlive(page, game.surface);
      a.ok ? pass(`${game.slug}:resize ${vp.width}x${vp.height}`)
           : fail(`${game.slug}:resize ${vp.width}x${vp.height}`, a.why);
    }

    // Restart twice, then measure the frame rate. A leaked RAF loop on restart
    // is the most common bug in this kind of code and shows up as a doubled
    // callback count over a fixed wall-clock window.
    for (let i = 0; i < 2; i++) {
      await startGame(page);
      await page.waitForTimeout(500);
    }
    const fps = await page.evaluate(() => new Promise(resolve => {
      let n = 0;
      const t0 = performance.now();
      const tick = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(tick); else resolve(n); };
      requestAnimationFrame(tick);
    }));
    // One RAF chain tops out near the display rate. Well past that means the
    // page is servicing more than one loop.
    fps > 130 ? fail(`${game.slug}:raf-leak`, `${fps} rAF callbacks/s after 2 restarts — a loop leaked`)
              : pass(`${game.slug}:raf-leak`, `${fps} callbacks/s`);

    // Input mashing must not throw or wedge the game.
    const before = errors.length;
    for (let i = 0; i < 36; i++) await page.keyboard.press(game.keys[i % game.keys.length], { delay: 8 });
    await page.waitForTimeout(600);
    errors.length > before ? fail(`${game.slug}:mash`, errors.slice(before).join(' | '))
                           : pass(`${game.slug}:mash`, '36 rapid keys clean');

    // Backgrounding must not teleport the sim or kill the loop.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(1200);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(700);
    await ensureRunning(page);
    const afterHide = await surfaceIsAlive(page, game.surface);
    afterHide.ok ? pass(`${game.slug}:visibility`) : fail(`${game.slug}:visibility`, afterHide.why);

    await mkdir(OUT, { recursive: true });
    await page.screenshot({ path: join(OUT, `${game.slug}.png`) });

    const stray = requests.filter(u => !ALLOWED_HOSTS.some(r => r.test(u)));
    stray.length ? fail(`${game.slug}:network`, `off-origin request(s): ${[...new Set(stray)].join(', ')}`)
                 : pass(`${game.slug}:network`, 'fonts only');

    errors.length ? fail(`${game.slug}:errors`, [...new Set(errors)].slice(0, 4).join(' | '))
                  : pass(`${game.slug}:errors`, 'clean');
  } catch (e) {
    fail(`${game.slug}:threw`, e.message);
  } finally {
    await ctx.close();
  }
}

// --- 2. localStorage hostile mode -------------------------------------------
// Privacy modes make localStorage throw on access. A game that assumes it works
// dies at import time and shows a blank panel.
async function checkStorageHostile(browser, game) {
  const ctx = await browser.newContext({ viewport: { width: 760, height: 560 } });
  await ctx.addInitScript(() => {
    const boom = () => { throw new DOMException('denied', 'SecurityError'); };
    try {
      Object.defineProperty(window, 'localStorage', {
        configurable: true,
        get() { return { getItem: boom, setItem: boom, removeItem: boom, clear: boom }; }
      });
    } catch (e) { /* engine refused the override; test is a no-op then */ }
  });
  const page = await ctx.newPage();
  const { errors } = watch(page);
  try {
    await page.goto(`${BASE}/games/${game.slug}/index.html`, { waitUntil: 'load', timeout: 15000 });
    await page.waitForTimeout(400);
    await startGame(page);
    await page.waitForTimeout(1200);
    await ensureRunning(page);
    const alive = await surfaceIsAlive(page, game.surface);
    (alive.ok && !errors.length)
      ? pass(`${game.slug}:no-storage`, 'runs without localStorage')
      : fail(`${game.slug}:no-storage`, alive.ok ? errors.slice(0, 2).join(' | ') : alive.why);
  } catch (e) {
    fail(`${game.slug}:no-storage`, e.message);
  } finally {
    await ctx.close();
  }
}

// --- 2b. touch: a phone context, and a drag that must move the RIGHT way ----
// Until this existed the harness never set hasTouch, never set isMobile and
// never dragged — so a game whose entire control scheme is a thumb could ship
// with its axes inverted and every check here would still have gone green.
//
// Playwright's touchscreen API only taps, so a HELD drag is driven with
// mouse.down/move/up. That is not a cheat: these games bind ONE unified
// pointer path (pointerdown/move/up) precisely so touch and mouse cannot
// diverge, and the only mouse-specific guard is `e.button !== 0`, which a
// synthetic primary-button drag satisfies. What is being exercised is the real
// handler.
//
// The assertion that earns its keep is not "it moved" — it is that the DRAGGED
// AXIS DOMINATES. A swapped x/y still moves; only |Δmajor| > 2·|Δminor|
// catches it.
async function checkTouch(browser, game) {
  if (!game.touch) return;
  console.log(`\n[touch] ${game.slug} — 390x780, hasTouch, isMobile`);
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 780 },
    hasTouch: true,
    isMobile: true,          // Chromium-only; the harness launches msedge
    deviceScaleFactor: 3,
  });
  const page = await ctx.newPage();
  const { errors } = watch(page);

  try {
    await page.goto(`${BASE}/games/${game.slug}/index.html`, { waitUntil: 'load', timeout: 15000 });
    await page.waitForTimeout(400);
    await startGame(page);
    await page.waitForTimeout(400);

    const hooked = await page.evaluate(() => !!window.__vvStacks);
    if (!hooked) { fail(`${game.slug}:touch-hook`, 'no __vvStacks test hook — cannot assert direction'); return; }

    // up / down / left / right, as [name, unitX, unitY, majorAxis, minorAxis].
    const DIRS = [
      ['up',    0, -1, 'py', 'px'],
      ['down',  0,  1, 'py', 'px'],
      ['left', -1,  0, 'px', 'py'],
      ['right', 1,  0, 'px', 'py'],
    ];

    for (const [name, ux, uy, major, minor] of DIRS) {
      // Place the drone somewhere it can ACTUALLY fly the tested direction.
      // Spawn is (1.5,1.5) — the top-left corner cell — so a naive drag up or
      // left is stopped by racking after 0.24 cells and the test reads as an
      // inverted axis when the control is fine. Find a 3-cell clear run first.
      const at = await page.evaluate(({ ux, uy }) => {
        const S = window.__vvStacks.state, T = window.__vvStacks;
        for (let y = 1; y < S.gh - 1; y++) {
          for (let x = 1; x < S.gw - 1; x++) {
            if (T.tileAt(x, y) !== 0) continue;
            let run = 0;
            for (let k = 1; k <= 3; k++) { if (T.tileAt(x + ux * k, y + uy * k) === 0) run++; else break; }
            if (run < 3) continue;
            S.px = x + 0.5; S.py = y + 0.5; S.vx = 0; S.vy = 0;
            return { x, y };
          }
        }
        return null;
      }, { ux, uy });
      if (!at) { fail(`${game.slug}:touch-${name}`, 'no 3-cell clear run on this floorplan'); continue; }
      await page.waitForTimeout(150);

      const a = await page.evaluate(() => {
        const S = window.__vvStacks.state; return { px: S.px, py: S.py };
      });

      // ~90px over 6 steps, held ~700ms, then released — a real thumb drag,
      // not a flick, so the anchored stick has time to accelerate the drone.
      const cx = 195, cy = 400, dx = ux * 90, dy = uy * 90;
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      for (let i = 1; i <= 6; i++) {
        await page.mouse.move(cx + dx * i / 6, cy + dy * i / 6);
        await page.waitForTimeout(20);
      }
      await page.waitForTimeout(700);
      await page.mouse.up();

      const b = await page.evaluate(() => {
        const S = window.__vvStacks.state; return { px: S.px, py: S.py };
      });
      const dMaj = b[major] - a[major], dMin = b[minor] - a[minor];
      const wanted = (name === 'up' || name === 'left') ? -1 : 1;
      const okDir = wanted > 0 ? dMaj > 0.3 : dMaj < -0.3;
      const okDom = Math.abs(dMaj) > 2 * Math.abs(dMin);
      const detail = `d${major}=${dMaj.toFixed(2)} d${minor}=${dMin.toFixed(2)} from cell ${at.x},${at.y}`;
      (okDir && okDom)
        ? pass(`${game.slug}:touch-${name}`, detail)
        : fail(`${game.slug}:touch-${name}`,
               `${detail} — ${!okDir ? 'moved the WRONG way (inverted axis?)' : 'the other axis dominated (swapped axes?)'}`);
    }

    // --- stacks-specific invariants, asserted on the phone viewport ---------

    // Fog must be bounded BOTH ways. The upper bound is the one that matters:
    // it is what catches a future maintainer replacing the shadowcast with a
    // plain radius, which would reveal through racking and stop the maze being
    // a maze. Nothing else here would notice that.
    const seenOf = () => page.evaluate(() => {
      const S = window.__vvStacks.state;
      let s = 0, v = 0;
      for (const x of S.seen) s += x;
      for (const x of S.vis) v += x;
      return { seen: s, vis: v, len: S.seen.length };
    });
    // Rebuild first: the direction drags above teleport the drone across the
    // floorplan and survey most of it, so measuring growth from THAT baseline
    // measures nothing. Fog has to be watched from a fresh, unsurveyed level.
    await page.evaluate(() => window.__vvStacks.buildLevel(1));
    await page.waitForTimeout(200);
    const f0 = await seenOf();
    // Sample the SENSOR, not the pathfinder. Earlier versions drove the drone
    // with a greedy explorer and asserted that the surveyed count grew. That
    // measured navigation luck: identical code scored 79 tiles, 53 tiles and
    // 24 tiles on three consecutive runs, because whether a greedy driver
    // escapes a random maze in 13 s is a coin flip. The sensor was never the
    // variable. So: place the drone at open cells spread across the floorplan
    // and assert each placement reveals ground. Deterministic, and it tests
    // the thing this check exists for.
    const probe = await page.evaluate(() => {
      const T = window.__vvStacks, S = T.state;
      const open = [];
      for (let y = 1; y < S.gh; y += 2) {
        for (let x = 1; x < S.gw; x += 2) if (T.tileAt(x, y) === 0) open.push([x, y]);
      }
      // Spread the samples rather than taking the first few, which cluster
      // near spawn and would all reveal the same pocket.
      const picks = [];
      for (let i = 0; i < 5 && open.length; i++) {
        picks.push(open[Math.floor(i * (open.length - 1) / 4)]);
      }
      const steps = [];
      for (const [x, y] of picks) {
        S.px = x + 0.5; S.py = y + 0.5;
        T.sense ? T.sense() : null;
        let v = 0; for (const b of S.vis) v += b;
        let sn = 0; for (const b of S.seen) sn += b;
        steps.push({ at: [x, y], vis: v, seen: sn });
      }
      return { steps: steps, len: S.seen.length };
    });
    await page.waitForTimeout(200);
    const f1 = await seenOf();
    const weakest = probe.steps.reduce((m, s2) => Math.min(m, s2.vis), 1e9);
    const grew = f1.seen > f0.seen * 1.5;
    (grew && weakest >= 3)
      ? pass(`${game.slug}:fog-reveals`,
             `${f0.seen} → ${f1.seen} tiles over ${probe.steps.length} placements, weakest sees ${weakest}`)
      : fail(`${game.slug}:fog-reveals`,
             `seen ${f0.seen} → ${f1.seen}, weakest placement sees ${weakest} tiles — the sensor is not revealing`);
    f1.seen < f1.len * 0.55
      ? pass(`${game.slug}:fog-bounded`, `${(f1.seen / f1.len * 100).toFixed(1)}% of the level surveyed`)
      : fail(`${game.slug}:fog-bounded`,
             `${(f1.seen / f1.len * 100).toFixed(1)}% surveyed — the shadowcast is exposing the level`);

    // Racking must actually block sight: count cells inside the sensor radius
    // that are NOT currently visible. A plain radius would leave zero.
    const shadowed = await page.evaluate(() => {
      const S = window.__vvStacks.state;
      const R = window.__vvStacks.consts.SENSOR_R;
      const cx = S.px | 0, cy = S.py | 0;
      let inRange = 0, dark = 0;
      for (let y = 0; y < S.gh; y++) for (let x = 0; x < S.gw; x++) {
        const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
        if (d2 > R * R || d2 < 4) continue;
        inRange++;
        if (!S.vis[y * S.gw + x]) dark++;
      }
      return { inRange, dark };
    });
    shadowed.dark > 0
      ? pass(`${game.slug}:sight-blocked`, `${shadowed.dark}/${shadowed.inRange} in-range cells in shadow`)
      : fail(`${game.slug}:sight-blocked`,
             `every one of ${shadowed.inRange} in-range cells is visible — racking is not blocking sight`);

    // Level 2 must not open blind. The drone respawns in the SAME cell every
    // level, so a missing sense() invalidation makes the next floor open
    // completely unscanned — silently, looking like the sensor died.
    await page.evaluate(() => window.__vvStacks.descend());
    await page.waitForTimeout(700);
    const l2 = await seenOf();
    (l2.seen > 8 && l2.vis > 8)
      ? pass(`${game.slug}:next-level-sensed`, `seen=${l2.seen} vis=${l2.vis} on arrival`)
      : fail(`${game.slug}:next-level-sensed`, `level 2 opened with seen=${l2.seen} vis=${l2.vis} — sense() was not invalidated`);

    // The tunnelling invariant, read off the game rather than off a comment.
    const c = await page.evaluate(() => window.__vvStacks.consts);
    (c.MAX_SPD * c.DT_CLAMP < c.RADIUS)
      ? pass(`${game.slug}:no-tunnelling`, `${c.MAX_SPD}*${c.DT_CLAMP}=${(c.MAX_SPD * c.DT_CLAMP).toFixed(3)} < ${c.RADIUS}`)
      : fail(`${game.slug}:no-tunnelling`,
             `MAX_SPD*DT_CLAMP = ${(c.MAX_SPD * c.DT_CLAMP).toFixed(3)} >= RADIUS ${c.RADIUS} — a long frame can step through racking`);

    // Reaching the egress must advance the level AND leave the drone inside
    // the grid. T_EXIT is deliberately passable, so this is the guard on that.
    const exit = await page.evaluate(async () => {
      const S = window.__vvStacks.state;
      const was = S.level;
      S.px = S.exitX; S.py = S.exitY; S.vx = 0; S.vy = 0;
      await new Promise(r => setTimeout(r, 400));
      return { was, now: S.level, px: S.px, py: S.py, gw: S.gw, gh: S.gh };
    });
    const inside = exit.px > 0 && exit.py > 0 && exit.px < exit.gw && exit.py < exit.gh;
    (exit.now === exit.was + 1 && inside)
      ? pass(`${game.slug}:exit`, `level ${exit.was} → ${exit.now}, position inside the grid`)
      : fail(`${game.slug}:exit`, `level ${exit.was} → ${exit.now}, at ${exit.px.toFixed(2)},${exit.py.toFixed(2)} in ${exit.gw}x${exit.gh}`);

    // Ramming racking must never put the drone inside or through it.
    await page.evaluate(() => { window.__vvStacks.buildLevel(1); });
    const breaches = [];
    for (const k of ['w', 'a', 's', 'd']) {
      await page.keyboard.down(k);
      for (let i = 0; i < 12; i++) {
        const r = await page.evaluate(() => {
          const S = window.__vvStacks.state;
          return { px: S.px, py: S.py, t: window.__vvStacks.tileAt(S.px | 0, S.py | 0) };
        });
        if (r.t === 1) breaches.push(`inside racking at ${r.px.toFixed(2)},${r.py.toFixed(2)}`);
        await page.waitForTimeout(50);
      }
      await page.keyboard.up(k);
    }
    breaches.length
      ? fail(`${game.slug}:collision`, breaches.slice(0, 3).join(' | '))
      : pass(`${game.slug}:collision`, 'never inside racking while ramming it from four sides');

    // The soft-lock that already shipped once: hide the tab so the run holds,
    // then start a NEW run rather than resuming. It must accept input — proved
    // by measuring movement, not by the absence of an overlay.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(400);
    const heldShown = await page.evaluate(() => !!document.querySelector('.vv-overlay.is-open'));
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.locator('#btn-new').click().catch(() => {});
    await page.waitForTimeout(200);
    const s0 = await page.evaluate(() => { const S = window.__vvStacks.state; return { px: S.px, py: S.py, pw: S.power }; });
    await page.keyboard.down('s'); await page.waitForTimeout(700); await page.keyboard.up('s');
    const s1 = await page.evaluate(() => { const S = window.__vvStacks.state; return { px: S.px, py: S.py, pw: S.power }; });
    const flew = Math.hypot(s1.px - s0.px, s1.py - s0.py);
    (heldShown && flew > 0.2 && s1.pw < s0.pw)
      ? pass(`${game.slug}:new-after-hold`, `flew ${flew.toFixed(2)} cells, power ${s0.pw.toFixed(1)} → ${s1.pw.toFixed(1)}`)
      : fail(`${game.slug}:new-after-hold`,
             `held-overlay=${heldShown}, moved ${flew.toFixed(2)} cells, power ${s0.pw.toFixed(1)} → ${s1.pw.toFixed(1)} — New after a hold is soft-locked`);

    await ensureRunning(page);
    const alive = await surfaceIsAlive(page, game.surface);
    alive.ok ? pass(`${game.slug}:touch-renders`, alive.why) : fail(`${game.slug}:touch-renders`, alive.why);

    await mkdir(OUT, { recursive: true });
    await page.screenshot({ path: join(OUT, `${game.slug}-touch.png`) });

    errors.length ? fail(`${game.slug}:touch-errors`, [...new Set(errors)].slice(0, 4).join(' | '))
                  : pass(`${game.slug}:touch-errors`, 'clean on a phone viewport');
  } catch (e) {
    fail(`${game.slug}:touch-threw`, e.message);
  } finally {
    await ctx.close();
  }
}

// --- 3. the shell: sidebar chooser, full-pane launch, VAULT exit -----------
// The arcade is NOT a modal. Its chooser is a drop-down sidebar panel inside
// the wiki; a selected game takes over the whole wiki pane below the topbar.
async function checkShell(browser) {
  console.log('\n[shell] sidebar chooser + full-pane game');
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  const { errors } = watch(page);

  try {
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => {
      const f = document.getElementById('wikiFrame');
      return f && f.contentDocument && f.contentDocument.querySelector('.tc-tab-arcade');
    }, null, { timeout: 25000 }).catch(() => fail('shell:pill', 'the arcade pill never rendered'));
    await page.waitForTimeout(1500);

    await page.waitForFunction(() => !!window.vvArcade, null, { timeout: 10000 })
      .catch(() => fail('shell:controller', 'window.vvArcade never appeared'));

    // The wiki must lead the split — a game takes over this pane.
    const split = await page.evaluate(() => {
      const w = document.getElementById('split-wiki').getBoundingClientRect().width;
      const c = document.getElementById('split-cesium').getBoundingClientRect().width;
      return Math.round(w / (w + c) * 100);
    });
    (split >= 57 && split <= 63)
      ? pass('shell:split', `wiki pane at ${split}%`)
      : fail('shell:split', `wiki pane is ${split}%, expected ~60%`);

    const wiki = () => page.frames().find(f => f.url().includes('vegavaultwiki'));

    // The pill opens a drop-down sidebar panel, NOT a modal.
    await wiki().locator('.tc-tab-arcade').click();
    await page.waitForTimeout(900);
    const panel = await wiki().evaluate(() => {
      const sb = document.querySelector('.tc-sidebar-scrollable');
      return {
        open: !!sb && sb.getBoundingClientRect().height > 20,
        tab: sb ? [...sb.classList].find(c => c.startsWith('sidebar-tab-')) : null,
        cards: document.querySelectorAll('.vv-arc-card').length,
      };
    });
    (panel.open && panel.tab === 'sidebar-tab-arcade')
      ? pass('shell:dropdown', 'arcade panel drops down in the sidebar')
      : fail('shell:dropdown', JSON.stringify(panel));
    panel.cards === GAMES.length || ONLY
      ? pass('shell:cards', `${panel.cards} cards`)
      : fail('shell:cards', `expected ${GAMES.length} cards, found ${panel.cards}`);

    const noModal = await page.evaluate(() => !document.getElementById('arcade-modal'));
    noModal ? pass('shell:no-modal', 'the old modal is gone')
            : fail('shell:no-modal', '#arcade-modal still exists — the chooser should be a sidebar panel');

    for (const game of GAMES) {
      // Re-open the panel (launching collapses it, by design).
      const stillOpen = await wiki().evaluate(() =>
        !!document.querySelector('.vv-arc-card') &&
        document.querySelector('.tc-sidebar-scrollable')?.getBoundingClientRect().height > 20);
      if (!stillOpen) {
        await wiki().locator('.tc-tab-arcade').click();
        await page.waitForTimeout(700);
      }

      // Case-insensitive: the name is authored Title Case and uppercased by
      // CSS, so a :text-is("petri") match silently falls through to card #1.
      const card = wiki().locator('.vv-arc-card')
        .filter({ hasText: new RegExp('^\\s*' + game.slug, 'i') }).first();
      const n = await card.count();
      if (n) await card.click(); else await wiki().locator('.vv-arc-card').first().click();
      await page.waitForTimeout(1800);

      const frame = page.frames().find(f => f.url().includes(`/games/${game.slug}/`));
      if (!frame) { fail(`shell:${game.slug}:frame`, 'game frame never loaded'); continue; }

      // It must fill the WHOLE wiki pane, topbar strip included. This used to
      // demand topOffset === 32 — the stage started below the wiki topbar so
      // that topbar's VAULT pill stayed reachable. That cost a second stacked
      // bar, and the design changed (2026-07-19): the stage is inset:0 and the
      // parent injects its own VAULT into the game's HUD row. The topbar must
      // be COVERED, not merely overlapped, so it is sampled too — a game that
      // leaves a live strip of wiki chrome showing is the old layout returning.
      const geom = await page.evaluate(() => {
        const st = document.getElementById('arcade-stage').getBoundingClientRect();
        const pane = document.getElementById('split-wiki').getBoundingClientRect();
        const stripHits = [];
        for (const fx of [0.05, 0.35, 0.65, 0.95]) {
          const h = document.elementFromPoint(pane.x + pane.width * fx, pane.y + 8);
          stripHits.push(h ? h.id || h.tagName : 'null');
        }
        return {
          playing: document.body.classList.contains('vv-arcade-playing'),
          fillsWidth: Math.abs(st.width - pane.width) < 2,
          topOffset: Math.round(st.y - pane.y),
          fillsRest: Math.abs((st.height + (st.y - pane.y)) - pane.height) < 2,
          // Every sample across the topbar strip must land on the stage.
          topbarCovered: stripHits.every(h => h === 'arcade-frame' || h === 'arcade-stage' || h === 'arcade-bar'),
          stripHits,
        };
      });
      (geom.playing && geom.fillsWidth && geom.fillsRest && geom.topOffset === 0 && geom.topbarCovered)
        ? pass(`shell:${game.slug}:fills-pane`, 'fills the whole wiki pane, topbar covered')
        : fail(`shell:${game.slug}:fills-pane`, JSON.stringify(geom));

      // THE control row. The exit X and the game's own HUD buttons share one
      // row, and no two of them may overlap. This is the regression this
      // check exists for: the reserve is handed to the game as a padding-right,
      // and padding alone does not stop a nowrap flex row from OVERFLOWING it —
      // measured at a 537px pane, petri's Mute ran 108px past the reserve and
      // straight under the exit X. Pairwise-empty intersection, plus a hit test
      // on every control, is the only assertion that catches that.
      const row = await page.evaluate(() => {
        const fr = document.getElementById('arcade-frame');
        const fb = fr.getBoundingClientRect();
        const boxes = [];
        for (const id of ['arcade-exit']) {
          const el = document.getElementById(id);
          if (!el) return { err: `no #${id}` };
          const b = el.getBoundingClientRect();
          const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
          boxes.push({ n: id, x: b.x, y: b.y, w: b.width, h: b.height,
                       ok: !!(hit && (hit === el || el.contains(hit))) });
        }
        try {
          const d = fr.contentDocument;
          for (const el of d.querySelectorAll('.vv-hud button, .vv-hud .vv-btn')) {
            const b = el.getBoundingClientRect();
            if (b.width < 2 || b.height < 2) continue;
            const hit = d.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
            boxes.push({ n: 'game:' + (el.textContent.trim().slice(0, 8) || 'btn'),
                         x: fb.x + b.x, y: fb.y + b.y, w: b.width, h: b.height,
                         ok: !!(hit && (hit === el || el.contains(hit))) });
          }
        } catch (e) { return { err: 'game document unreadable: ' + e.message }; }
        const clashes = [];
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          if (ox > 0.5 && oy > 0.5) clashes.push(`${a.n}∩${b.n} ${ox.toFixed(0)}x${oy.toFixed(0)}`);
        }
        return { clashes, dead: boxes.filter(b => !b.ok).map(b => b.n), n: boxes.length };
      });
      (!row.err && !row.clashes.length && !row.dead.length)
        ? pass(`shell:${game.slug}:control-row`, `${row.n} controls, one row, no overlap`)
        : fail(`shell:${game.slug}:control-row`,
               row.err || `overlap:[${row.clashes.join(', ')}] unhittable:[${row.dead.join(', ')}]`);

      // The Oracle must not sit on top of the game.
      const chatClear = await page.evaluate(() =>
        !document.getElementById('chat-panel')?.classList.contains('open'));
      chatClear ? pass(`shell:${game.slug}:chat-clear`, 'Oracle collapsed')
                : fail(`shell:${game.slug}:chat-clear`, 'the chat panel covers the game');

      await startGame(frame);
      await page.waitForTimeout(1400);
      await ensureRunning(frame);
      const alive = await surfaceIsAlive(frame, game.surface);
      alive.ok ? pass(`shell:${game.slug}:renders`, alive.why) : fail(`shell:${game.slug}:renders`, alive.why);

      // The exit X lives in the PARENT, over the stage — one implementation no
      // game can forget. It must be present, on top, and actually clickable
      // (the game iframe sits directly beneath it).
      const exitOk = await page.evaluate(() => {
        const b = document.getElementById('arcade-exit');
        if (!b) return { ok: false, why: 'no #arcade-exit' };
        const r = b.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) return { ok: false, why: 'zero-sized' };
        const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return { ok: !!(hit && (hit === b || b.contains(hit))), why: hit ? hit.tagName + '#' + hit.id : 'nothing at point' };
      });
      exitOk.ok ? pass(`shell:${game.slug}:exit-button`, 'exit X present and hittable')
                : fail(`shell:${game.slug}:exit-button`, exitOk.why);

      // Escape exits and MUST tear the document down.
      await page.keyboard.press('Escape');
      await page.waitForTimeout(600);
      const after = await page.evaluate(() => ({
        playing: document.body.classList.contains('vv-arcade-playing'),
        src: document.getElementById('arcade-frame').getAttribute('src'),
      }));
      (!after.playing && (after.src === 'about:blank' || !after.src))
        ? pass(`shell:${game.slug}:escape`, 'exits and tears the game down')
        : fail(`shell:${game.slug}:escape`, JSON.stringify(after));
    }

    await mkdir(OUT, { recursive: true });
    await page.screenshot({ path: join(OUT, 'shell.png') });

    const real = errors.filter(t => !/chat-agent|401|ERR_CONNECTION_REFUSED|127\.0\.0\.1:3002|stadia|Failed to load resource/i.test(t));
    real.length ? fail('shell:errors', [...new Set(real)].slice(0, 4).join(' | ')) : pass('shell:errors', 'clean');
  } catch (e) {
    fail('shell:threw', e.message);
  } finally {
    await ctx.close();
  }
}

// --- 3a. the control row, on a NARROW pane -----------------------------------
// checkShell() runs at 1400px, where the wiki pane is ~837px and every game's
// HUD fits beside the shell's cluster with room to spare — the overlap bug was
// invisible there and shipped "verified". It only appears once the game's own
// stats + buttons exceed the pane minus the reserve, so the row is re-checked
// at a width where that is true. 900px viewport => a 537px pane, which is what
// the failure was first measured at. If this ever costs too much, shrink the
// game list, not the width.
async function checkControlRowNarrow(browser) {
  console.log('\n[row] control row on a narrow pane (900px)');
  const ctx = await browser.newContext({ viewport: { width: 900, height: 900 } });
  const page = await ctx.newPage();
  try {
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() =>
      document.getElementById('wikiFrame')?.contentDocument?.querySelector('.tc-tab-arcade'),
      null, { timeout: 25000 });
    await page.waitForTimeout(1800);
    const wiki = () => page.frames().find(f => f.url().includes('vegavaultwiki'));

    for (const game of GAMES) {
      const shelfUp = await wiki().evaluate(() => !!document.querySelector('.vv-arc-card') &&
        document.querySelector('.tc-sidebar-scrollable')?.getBoundingClientRect().height > 20);
      if (!shelfUp) { await wiki().locator('.tc-tab-arcade').click(); await page.waitForTimeout(800); }
      const card = wiki().locator('.vv-arc-card')
        .filter({ hasText: new RegExp('^\\s*' + game.slug, 'i') }).first();
      if (await card.count()) await card.click(); else await wiki().locator('.vv-arc-card').first().click();
      await page.waitForTimeout(1800);

      const frame = page.frames().find(f => f.url().includes(`/games/${game.slug}/`));
      if (!frame) { fail(`row:${game.slug}`, 'game frame never loaded'); continue; }
      await startGame(frame);
      await page.waitForTimeout(900);

      const r = await page.evaluate(() => {
        const fr = document.getElementById('arcade-frame');
        const fb = fr.getBoundingClientRect();
        const boxes = [];
        for (const id of ['arcade-exit']) {
          const el = document.getElementById(id); if (!el) return { err: 'no #' + id };
          const b = el.getBoundingClientRect();
          const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
          boxes.push({ n: id, x: b.x, y: b.y, w: b.width, h: b.height, ok: !!(hit && (hit === el || el.contains(hit))) });
        }
        let paneW = 0;
        try {
          const d = fr.contentDocument;
          paneW = Math.round(fb.width);
          for (const el of d.querySelectorAll('.vv-hud button, .vv-hud .vv-btn')) {
            const b = el.getBoundingClientRect();
            if (b.width < 2 || b.height < 2) continue;
            const hit = d.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
            boxes.push({ n: 'game:' + (el.textContent.trim().slice(0, 8) || 'btn'),
                         x: fb.x + b.x, y: fb.y + b.y, w: b.width, h: b.height,
                         ok: !!(hit && (hit === el || el.contains(hit))) });
          }
        } catch (e) { return { err: 'game document unreadable' }; }
        const clashes = [];
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
          const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          if (ox > 0.5 && oy > 0.5) clashes.push(`${a.n}∩${b.n} ${ox.toFixed(0)}x${oy.toFixed(0)}`);
        }
        return { clashes, dead: boxes.filter(b => !b.ok).map(b => b.n), n: boxes.length, paneW };
      });
      (!r.err && !r.clashes.length && !r.dead.length)
        ? pass(`row:${game.slug}`, `${r.n} controls clear on a ${r.paneW}px pane`)
        : fail(`row:${game.slug}`, r.err || `overlap:[${r.clashes.join(', ')}] unhittable:[${r.dead.join(', ')}]`);

      await page.keyboard.press('Escape');
      await page.waitForTimeout(600);
    }
  } catch (e) {
    fail('row:threw', e.message);
  } finally {
    await ctx.close();
  }
}

// --- 3b. the ARCADE ⇄ VAULT swap must leave nothing behind --------------------
// A game can paint the globe (VVArcadeGlobe). The archive's globe is the
// product; residue left on it after a game exits is the worst failure this
// feature can produce, and it is silent — Cesium's render errors are suppressed
// by design, so a churned ground batch does not throw, it just retains memory
// and eventually blanks. This snapshots the globe before a game, plays one,
// exits, and demands the globe be measurably identical.
async function checkModeSwap(browser) {
  console.log('\n[swap] arcade ⇄ vault');
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  const { errors } = watch(page);

  // Everything a game could plausibly disturb, read straight off the scene.
  const probe = () => page.evaluate(() => {
    const v = window.viewer;
    if (!v) return null;
    let ds = 0, ents = 0;
    for (let i = 0; i < v.dataSources.length; i++) ds += v.dataSources.get(i).entities.values.length;
    ents = v.entities.values.length;
    const cam = v.camera;
    return {
      dataSourceEntities: ds,
      rootEntities: ents,
      primitives: v.scene.primitives.length,
      groundPrimitives: v.scene.groundPrimitives.length,
      clockMultiplier: v.clock.multiplier,
      shouldAnimate: v.clock.shouldAnimate,
      camHeight: Math.round(cam.positionCartographic.height / 1000),
      // _probe is the module's read-only surface, mirroring window.vvRegionProbe.
      overlay: (window.VVArcadeGlobe && window.VVArcadeGlobe._probe)
        ? window.VVArcadeGlobe._probe() : null,
    };
  });

  try {
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => {
      const f = document.getElementById('wikiFrame');
      return window.viewer && f && f.contentDocument && f.contentDocument.querySelector('.tc-tab-arcade');
    }, null, { timeout: 30000 }).catch(() => {});
    // Let the boot settle: region layers load async and would otherwise be
    // counted as "residue" simply for arriving late.
    await page.waitForTimeout(6000);

    const before = await probe();
    if (!before) { fail('swap:viewer', 'window.viewer never appeared'); return; }

    const wiki = () => page.frames().find(f => f.url().includes('vegavaultwiki'));
    const slug = GAMES[0].slug;

    await wiki().locator('.tc-tab-arcade').click();
    await page.waitForTimeout(800);
    await wiki().locator('.vv-arc-card').first().click();
    await page.waitForTimeout(2500);

    const gf = page.frames().find(f => f.url().includes('/games/'));
    if (gf) { await startGame(gf); await page.waitForTimeout(2500); }

    // Exit via the parent-owned X — the path a user actually takes.
    await page.locator('#arcade-exit').click();
    await page.waitForTimeout(2500);

    const after = await probe();
    const drift = [];
    for (const k of ['dataSourceEntities', 'rootEntities', 'primitives', 'groundPrimitives', 'clockMultiplier', 'shouldAnimate']) {
      if (before[k] !== after[k]) drift.push(`${k} ${before[k]} → ${after[k]}`);
    }
    drift.length ? fail('swap:no-residue', `globe not restored: ${drift.join(', ')}`)
                 : pass('swap:no-residue', `globe identical (${after.dataSourceEntities} entities, ${after.groundPrimitives} ground primitives)`);

    const ov = after.overlay;
    (!ov || (!ov.active && !ov.ticking && ov.entities === 0 && ov.painted === 0 && ov.marks === 0))
      ? pass('swap:overlay-off', ov ? 'overlay inactive, nothing painted, no entities' : 'overlay not loaded')
      : fail('swap:overlay-off', `VVArcadeGlobe residue: ${JSON.stringify(ov)}`);

    // The game's document — and with it its rAF loop and AudioContext — must be
    // gone, not merely hidden. A bed still playing behind the archive would be
    // both obvious and awful.
    const torn = await page.evaluate(() => {
      const f = document.getElementById('arcade-frame');
      const src = f.getAttribute('src');
      let live = false;
      try { live = !!(f.contentDocument && f.contentDocument.querySelector('canvas, .vv-stage')); } catch (e) {}
      return { src, live, playing: document.body.classList.contains('vv-arcade-playing') };
    });
    (!torn.live && !torn.playing && (torn.src === 'about:blank' || !torn.src))
      ? pass('swap:game-torn-down', 'game document destroyed on exit')
      : fail('swap:game-torn-down', JSON.stringify(torn));

    // And back again — a swap that only works once is not a swap.
    await wiki().locator('.tc-tab-arcade').click();
    await page.waitForTimeout(700);
    await wiki().locator('.vv-arc-card').first().click();
    await page.waitForTimeout(2200);
    await page.locator('#arcade-exit').click();
    await page.waitForTimeout(2200);

    const after2 = await probe();
    const drift2 = ['dataSourceEntities', 'rootEntities', 'primitives', 'groundPrimitives']
      .filter(k => before[k] !== after2[k])
      .map(k => `${k} ${before[k]} → ${after2[k]}`);
    drift2.length ? fail('swap:repeatable', `residue after a second cycle: ${drift2.join(', ')}`)
                  : pass('swap:repeatable', 'two full cycles leave the globe unchanged');

    const real = errors.filter(t => !/chat-agent|401|ERR_CONNECTION_REFUSED|127\.0\.0\.1:3002|stadia|Failed to load resource/i.test(t));
    real.length ? fail('swap:errors', [...new Set(real)].slice(0, 3).join(' | ')) : pass('swap:errors', 'clean');

    await mkdir(OUT, { recursive: true });
    await page.screenshot({ path: join(OUT, 'swap.png') });
  } catch (e) {
    fail('swap:threw', e.message);
  } finally {
    await ctx.close();
  }
}

// --- 4. the topbar Arcade pill: word → icon → gone, and it still opens -------
// The pill lives in the WIKI iframe and reaches the shell by postMessage, so
// this exercises the full relay, not just the button's own markup.
async function checkTopbar(browser) {
  console.log('\n[topbar] arcade pill');
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await ctx.newPage();
  watch(page);

  const readPill = async () => {
    const wiki = page.frames().find(f => f.url().includes('vegavaultwiki'));
    if (!wiki) return null;
    return wiki.evaluate(() => {
      const b = document.querySelector('.tc-tab-arcade');
      if (!b) return { present: false };
      const label = b.querySelector('.tc-tab-label');
      const icon = b.querySelector('.tc-tab-icon');
      const vis = el => !!el && getComputedStyle(el).display !== 'none';
      const cs = getComputedStyle(b);
      return {
        present: true,
        gone: b.classList.contains('disappeared') || cs.display === 'none',
        labelShown: vis(label),
        iconShown: vis(icon),
        bordered: cs.borderStyle !== 'none' && parseFloat(cs.borderWidth) > 0,
        // One lamp, centred on the button, present in every state.
        led: !!b.querySelector(':scope > .tc-arcade-led-dot'),
        ledCentred: (() => {
          const d = b.querySelector('.tc-arcade-led-dot');
          if (!d) return false;
          const br = b.getBoundingClientRect(), dr = d.getBoundingClientRect();
          return Math.abs((dr.x + dr.width / 2) - (br.x + br.width / 2)) < 2
              && Math.abs((dr.y + dr.height / 2) - (br.y + br.height / 2)) < 2;
        })(),
      };
    });
  };

  try {
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => {
      const f = document.getElementById('wikiFrame');
      return f && f.contentDocument && f.contentDocument.querySelector('.tc-tab-arcade');
    }, null, { timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1200);

    // Wide: the word shows, and it is a pill (bordered), not a bare icon.
    const wide = await readPill();
    if (!wide || !wide.present) { fail('topbar:present', '.tc-tab-arcade not in the topbar'); return; }
    wide.labelShown ? pass('topbar:wide-label', 'word visible at 1400px')
                    : fail('topbar:wide-label', 'label hidden at full width');
    wide.bordered ? pass('topbar:pill', 'rendered as a bordered pill')
                  : fail('topbar:pill', 'no border — not rendering as a pill');
    (wide.led && wide.ledCentred)
      ? pass('topbar:led', 'lamp present and centred on the button')
      : fail('topbar:led', `lamp present:${wide.led} centred:${wide.ledCentred}`);

    // Narrow: word out, gamepad glyph in. NB the breakpoint is on the WIKI
    // IFRAME's width, not the viewport, and the two do not track each other
    // monotonically (a 1400px viewport gives the wiki ~837px; 800px gives
    // ~477px; below 768px the app goes portrait and the wiki takes the FULL
    // viewport width again, which is wider, not narrower). 800 is the viewport
    // that genuinely squeezes the wiki pane past the 520px threshold.
    await page.setViewportSize({ width: 800, height: 900 });
    await page.waitForTimeout(900);
    const narrow = await readPill();
    (narrow && !narrow.labelShown && narrow.iconShown)
      ? pass('topbar:iconified', 'collapses to the gamepad glyph')
      : fail('topbar:iconified', `expected icon-only, got ${JSON.stringify(narrow)}`);

    // Back to wide: the cascade must be reversible, not one-way.
    await page.setViewportSize({ width: 1400, height: 900 });
    await page.waitForTimeout(900);
    const restored = await readPill();
    (restored && restored.labelShown)
      ? pass('topbar:reversible', 'word returns when there is room')
      : fail('topbar:reversible', `label did not come back: ${JSON.stringify(restored)}`);

    // The pill opens the drop-down sidebar panel — not a modal, not a relay.
    const wiki = page.frames().find(f => f.url().includes('vegavaultwiki'));
    if (!wiki) { fail('topbar:frame', 'wiki frame not found'); return; }
    await wiki.locator('.tc-tab-arcade').click();
    await page.waitForTimeout(800);
    const dropped = await wiki.evaluate(() => {
      const sb = document.querySelector('.tc-sidebar-scrollable');
      return !!sb && sb.getBoundingClientRect().height > 20 &&
             document.querySelectorAll('.vv-arc-card').length > 0;
    });
    dropped ? pass('topbar:opens-panel', 'pill drops the arcade panel down')
            : fail('topbar:opens-panel', 'clicking the pill did not open the sidebar panel');

    // It stays ARCADE while only the chooser is open — VAULT means "a game is
    // running", not "the panel is showing".
    const stillArcade = await wiki.evaluate(() =>
      document.querySelector('.tc-tab-arcade')?.innerText.trim().replace(/\s+/g, ''));
    stillArcade === 'ARCADE'
      ? pass('topbar:panel-not-vault', 'still ARCADE with only the chooser open')
      : fail('topbar:panel-not-vault', `expected ARCADE, got ${stillArcade}`);

    // Launch a game: NOW it must become VAULT, and VAULT must exit.
    await wiki.locator('.vv-arc-card').first().click();
    await page.waitForTimeout(1800);
    const vault = await wiki.evaluate(() => {
      const b = document.querySelector('.tc-tab-arcade');
      return b ? { text: b.innerText.trim().replace(/\s+/g, ''), back: b.classList.contains('tc-tab-arcade-back') } : null;
    });
    (vault && vault.text === 'VAULT' && vault.back)
      ? pass('topbar:becomes-vault', 'pill reads VAULT while a game runs')
      : fail('topbar:becomes-vault', `expected VAULT, got ${JSON.stringify(vault)}`);

    // The wiki topbar's own pill is COVERED while a game runs — the stage is
    // inset:0 now. So the control the user actually presses is the shell's
    // #arcade-exit in the game's HUD row; that is what has to exit, and the
    // wiki pill's job is only to reset its label to ARCADE afterwards. Nothing
    // else asserts that reset, which is why this check survives even though
    // row:* already proves the X is hittable.
    // (This check used to click the wiki pill and time out against the stage.
    // A companion 'vault-present' check was dropped with the VAULT pill.)
    try {
      await page.locator('#arcade-exit').click({ timeout: 8000 });
      await page.waitForTimeout(900);
      const after = await page.evaluate(() => ({
        playing: document.body.classList.contains('vv-arcade-playing'),
        src: document.getElementById('arcade-frame').getAttribute('src'),
      }));
      const back = await wiki.evaluate(() =>
        document.querySelector('.tc-tab-arcade')?.innerText.trim().replace(/\s+/g, ''));
      (!after.playing && (after.src === 'about:blank' || !after.src) && back === 'ARCADE')
        ? pass('topbar:vault-exits', 'the X exits the game and the wiki pill resets to ARCADE')
        : fail('topbar:vault-exits', `${JSON.stringify(after)} label:${back}`);
    } catch (e) {
      fail('topbar:vault-exits', 'the exit X is not clickable: ' + e.message.split('\n')[0]);
    }

    await mkdir(OUT, { recursive: true });
    await page.screenshot({ path: join(OUT, 'topbar.png') });
  } catch (e) {
    fail('topbar:threw', e.message);
  } finally {
    await ctx.close();
  }
}

// ---------------------------------------------------------------------------
(async function main() {
  await ensureServer();
  console.log(`\nVegaVault arcade verification — ${BASE}`);
  console.log(`games: ${GAMES.map(g => g.slug).join(', ')}`);

  const browser = await chromium.launch({ channel: 'msedge', headless: !HEADED });
  try {
    for (const g of GAMES) {
      await checkStandalone(browser, g);
      await checkStorageHostile(browser, g);
      await checkTouch(browser, g);
    }
    await checkShell(browser);
    await checkControlRowNarrow(browser);
    await checkModeSwap(browser);
    await checkTopbar(browser);
  } finally {
    await browser.close();
  }

  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, 'findings.json'), JSON.stringify(findings, null, 2));

  console.log(`\n${'─'.repeat(60)}`);
  if (findings.length) {
    console.log(`${findings.length} finding(s):`);
    for (const f of findings) console.log(`  · ${f.id} — ${f.detail}`);
    console.log(`\nscreenshots + findings.json → scripts/output/arcade/`);
    process.exit(1);
  }
  console.log('clean — arcade verified');
  console.log(`screenshots → scripts/output/arcade/`);
  process.exit(0);
})();
