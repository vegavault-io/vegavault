#!/usr/bin/env node
// VegaVault globe verification harness
// ----------------------------------------------------------------------------
// There is no test suite; the house rule is "verify by running". This drives the
// real app in headless msedge, collects pageerrors, and asserts on state a user
// would actually experience.
//
//   node scripts/serve-git.mjs 8090      # in another terminal
//   npm run verify:globe                 # boot + flyto path matrix
//   npm run verify:soak                  # crash measurement (default 6 min)
//   npm run verify:globe -- --headed     # watch it drive
//
// Exit 0 = clean, 1 = findings, 2 = could not run.
//
// WHY playwright-core + channel msedge: Edge is already installed, so no browser
// binaries are downloaded. WHY a served URL and not file://: the app fetch()es
// its data files, which file:// blocks.
//
// NOTE: scripts/audit-colors.mjs is an fcATLAS leftover — its appUrl and Cesium
// checkpoints target the legacy FIPS engine (CONUS/county), not the REGION_*
// engine. Do not mistake it for a VegaVault harness.

import { chromium } from 'playwright-core';
import { writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'output');

const ARGV = process.argv.slice(2);
const HEADED = ARGV.includes('--headed');
const SOAK = ARGV.includes('--soak');
const SOAK_MINUTES = Number((ARGV.find(a => a.startsWith('--minutes=')) || '').split('=')[1]) || 6;
const RACE_TRIALS = Number((ARGV.find(a => a.startsWith('--race-trials=')) || '').split('=')[1]) || 5;
const URL = (ARGV.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://127.0.0.1:8090/index.html';

const findings = [];
const fail = (id, detail) => { findings.push({ id, detail }); console.log(`  FAIL  ${id} — ${detail}`); };
const pass = (id, detail = '') => console.log(`  ok    ${id}${detail ? ' — ' + detail : ''}`);

// Console noise that is environmental, not a globe defect. Filtered so a real
// regression stands out instead of drowning. Verified 2026-07-18 as the ONLY
// two sources of boot noise: a local dev event stream, and the chat edge
// function 401ing without a session. Keep this list short and justified.
const BENIGN = [
  /127\.0\.0\.1:3002\/events/,          // dev event stream, absent in prod
  /functions\/v1\/chat-agent/,          // chat needs a session the harness has none of
  /ERR_CONNECTION_REFUSED/,             // same dev stream, retried
  /status of 401/,                      // the chat-agent 401 above, as console text (carries no URL)
];
const isBenign = t => BENIGN.some(r => r.test(t));

// ---------------------------------------------------------------------------
// Preflight
// ---------------------------------------------------------------------------
async function ensureServer() {
  try {
    const res = await fetch(URL, { method: 'GET' });
    if (!res.ok) throw new Error('status ' + res.status);
  } catch (err) {
    console.error('\n[verify:globe] App not reachable at', URL);
    console.error('  Reason:', err.message);
    console.error('\n  Start the static server in another terminal:');
    console.error('    node scripts/serve-git.mjs 8090\n');
    process.exit(2);
  }
}

// ---------------------------------------------------------------------------
// In-page instrumentation. Installed before any app script runs so it can see
// the very first frames.
// ---------------------------------------------------------------------------
const INSTRUMENT = `(() => {
  // Frame cadence: the honest smoothness signal. A continuously-rendering globe
  // posts a frame every ~16ms forever; an idle event-driven one posts none.
  window.__vvFrames = [];
  let last = performance.now();
  const tick = () => {
    const now = performance.now();
    window.__vvFrames.push(now - last);
    last = now;
    if (window.__vvFrames.length > 20000) window.__vvFrames.splice(0, 10000);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  window.__vvErrors = [];
  window.addEventListener('error', e => window.__vvErrors.push(String(e.message)));
})();`;

// Sample the live scene. Read-only: this must never mutate app state.
const SAMPLE = `(() => {
  const v = window.viewer;
  if (!v) return { ok: false };
  const frames = window.__vvFrames || [];
  const recent = frames.slice(-600);
  const sorted = recent.slice().sort((a, b) => a - b);
  const pct = p => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : null;

  let dsEntities = 0, dsVisible = 0;
  const sources = [];
  for (let i = 0; i < v.dataSources.length; i++) {
    const d = v.dataSources.get(i);
    const vals = d.entities.values;
    let vis = 0;
    for (const e of vals) if (e.show !== false) vis++;
    dsEntities += vals.length; dsVisible += vis;
    sources.push({ name: d.name, n: vals.length, visible: vis, vvVisible: d._vvVisible });
  }
  let rootVisible = 0;
  for (const e of v.entities.values) if (e.show !== false) rootVisible++;

  const mem = performance.memory || {};
  return {
    ok: true,
    t: Math.round(performance.now()),
    heapMB: mem.usedJSHeapSize ? +(mem.usedJSHeapSize / 1048576).toFixed(1) : null,
    frameCount: frames.length,
    frameMedian: pct(0.5), frameP95: pct(0.95),
    primitives: v.scene.primitives.length,
    groundPrimitives: v.scene.groundPrimitives.length,
    rootEntities: v.entities.values.length,
    rootVisible,
    dsEntities, dsVisible, sources,
    autoPanAlive: !!window.vvAutoPanCancel,
    shouldAnimate: v.clock.shouldAnimate,
    clockMultiplier: v.clock.multiplier,
    requestRenderMode: v.scene.requestRenderMode,
    frameNumber: v.scene.frameState.frameNumber,
    useDefaultRenderLoop: v.useDefaultRenderLoop,
    cameraHeight: Math.round(v.camera.positionCartographic.height),
    cameraLon: +Cesium.Math.toDegrees(v.camera.positionCartographic.longitude).toFixed(3),
    cameraLat: +Cesium.Math.toDegrees(v.camera.positionCartographic.latitude).toFixed(3),
    pageErrors: (window.__vvErrors || []).length,
  };
})()`;

// Count live instances of a Cesium class via CDP. This is the measurement that
// caught the original retention bug (GroundPrimitive 6->35 over four navs), so
// it is the one that can confirm or refute a leak rather than assume it.
async function countInstances(cdp, expr) {
  try {
    const { result } = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: false });
    if (!result || !result.objectId) return null;
    const { objects } = await cdp.send('Runtime.queryObjects', { prototypeObjectId: result.objectId });
    const { result: len } = await cdp.send('Runtime.callFunctionOn', {
      objectId: objects.objectId, functionDeclaration: 'function(){return this.length}', returnByValue: true,
    });
    return len.value;
  } catch { return null; }
}

async function retention(cdp) {
  await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
  return {
    GroundPrimitive: await countInstances(cdp, 'Cesium.GroundPrimitive.prototype'),
    GeometryInstance: await countInstances(cdp, 'Cesium.GeometryInstance.prototype'),
    Primitive: await countInstances(cdp, 'Cesium.Primitive.prototype'),
    Entity: await countInstances(cdp, 'Cesium.Entity.prototype'),
    BillboardCollection: await countInstances(cdp, 'Cesium.BillboardCollection.prototype'),
  };
}

// ---------------------------------------------------------------------------
async function boot() {
  const browser = await chromium.launch({ channel: 'msedge', headless: !HEADED });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text().slice(0, 300);
    if (!isBenign(t)) errors.push('console: ' + t);
  });
  page.on('requestfailed', r => { if (!isBenign(r.url())) errors.push('requestfailed: ' + r.url().split('?')[0]); });

  await page.addInitScript(INSTRUMENT);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.enable').catch(() => {});

  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.viewer && !!window.Cesium, null, { timeout: 60000 });
  // initializeApplication fires at +500ms then awaits WGV + INST; give the boot
  // Catalog card time to route through GEO-WORLD too.
  await page.waitForTimeout(10000);
  return { browser, page, cdp, errors };
}

// ---------------------------------------------------------------------------
// SOAK — measure the crash instead of assuming its mechanism.
// ---------------------------------------------------------------------------
async function runSoak() {
  console.log(`\n[verify:globe] SOAK ${SOAK_MINUTES} min — idle boot scene, untouched.\n`);
  const { browser, page, cdp, errors } = await boot();

  const series = [];
  const t0 = Date.now();
  const first = await page.evaluate(SAMPLE);
  const firstRet = await retention(cdp);
  series.push({ min: 0, ...first, ...firstRet });
  console.log('  t=0min   heap=' + first.heapMB + 'MB  gp=' + firstRet.GroundPrimitive +
    '  gi=' + firstRet.GeometryInstance + '  ent=' + firstRet.Entity +
    '  frame~' + first.frameMedian + 'ms  autoPan=' + first.autoPanAlive);

  while ((Date.now() - t0) / 60000 < SOAK_MINUTES) {
    await page.waitForTimeout(30000);
    const min = +((Date.now() - t0) / 60000).toFixed(1);
    let s;
    try { s = await page.evaluate(SAMPLE); }
    catch (e) { fail('soak-page-died', `page stopped responding at ${min}min: ${e.message}`); break; }
    const ret = await retention(cdp);
    series.push({ min, ...s, ...ret });
    console.log('  t=' + String(min).padStart(4) + 'min heap=' + s.heapMB + 'MB  gp=' + ret.GroundPrimitive +
      '  gi=' + ret.GeometryInstance + '  ent=' + ret.Entity +
      '  frame#' + s.frameNumber + '  lon=' + s.cameraLon + '  autoPan=' + s.autoPanAlive);
  }

  // ---- verdicts -----------------------------------------------------------
  const a = series[0], z = series[series.length - 1];
  if (z && a) {
    // Heap: post-GC growth on a scene where the user did nothing is the signal.
    // Some growth is normal (tile cache); unbounded growth is the crash.
    const grow = z.heapMB - a.heapMB;
    const pctGrow = a.heapMB ? (grow / a.heapMB) * 100 : 0;
    if (grow > 150 || pctGrow > 100) fail('heap-growth', `+${grow.toFixed(1)}MB (${pctGrow.toFixed(0)}%) over ${z.min}min on an IDLE scene`);
    else pass('heap-growth', `+${grow.toFixed(1)}MB over ${z.min}min`);

    for (const k of ['GroundPrimitive', 'GeometryInstance', 'Primitive', 'BillboardCollection']) {
      if (a[k] == null || z[k] == null) continue;
      // Nothing navigates during a soak, so ANY growth here is churn that is
      // not being released — exactly the retention-fix failure signature.
      if (z[k] > a[k] * 1.5 && z[k] - a[k] > 4) fail('retention-' + k, `${k} ${a[k]} -> ${z[k]} with no navigation`);
      else pass('retention-' + k, `${a[k]} -> ${z[k]}`);
    }

    if (z.frameP95 > 60) fail('frame-p95', `p95 frame ${z.frameP95}ms at t=${z.min}min (target <33ms)`);
    else pass('frame-p95', `${z.frameP95}ms`);

    // THE crash assertion. Cesium's frameNumber must keep advancing; our own
    // rAF instrumentation does NOT stop when Cesium's render loop dies, so
    // frameMedian stays a healthy ~18ms straight through a total freeze.
    let frozeAt = null;
    for (let i = 1; i < series.length; i++) {
      if (series[i].frameNumber != null && series[i].frameNumber === series[i - 1].frameNumber) { frozeAt = series[i].min; break; }
    }
    if (frozeAt != null) fail('render-loop-frozen', `Cesium frameNumber stopped advancing at t=${frozeAt}min — the globe is frozen (useDefaultRenderLoop=${z.useDefaultRenderLoop})`);
    else pass('render-loop-alive', `frameNumber advanced across all ${series.length} samples`);

    // Camera drift is the user-visible proxy: while attract mode is alive the
    // globe must keep turning. It stopping is what "it crashed" looks like.
    const lonFrozen = series.slice(-4);
    if (lonFrozen.length === 4 && lonFrozen.every(x => x.cameraLon === lonFrozen[0].cameraLon) && z.autoPanAlive)
      fail('attract-pan-stalled', `camera stuck at lon ${z.cameraLon} for the last 2min while autoPan reports alive`);

    // The attract-mode finding: GEO-WORLD is exempt from the cancel, so an
    // untouched globe should still be panning after minutes. Recorded, not
    // failed — this documents current behaviour for the before/after diff.
    console.log('\n  attract mode still alive after ' + z.min + 'min: ' + z.autoPanAlive +
      '  (clock ' + z.clockMultiplier + 'x, shouldAnimate=' + z.shouldAnimate + ')');
    console.log('  camera drifted lon ' + a.cameraLon + ' -> ' + z.cameraLon);
  }

  errors.slice(0, 15).forEach(e => fail('page-error', e));

  await mkdir(OUT, { recursive: true });
  const p = join(OUT, 'soak-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json');
  await writeFile(p, JSON.stringify({ url: URL, minutes: SOAK_MINUTES, series, errors, findings }, null, 2));
  console.log('\n  report: ' + p);

  await browser.close();
}

// ---------------------------------------------------------------------------
// BOOT + FLYTO MATRIX
// ---------------------------------------------------------------------------
// Every path a user has to reach a flyto. The assertion that matters most is
// that the CAMERA ACTUALLY MOVED: FM-1 is invisible otherwise, because the card
// opens and the polygon paints while the camera silently stays put.
const FLYTO_PATHS = [
  { id: 'geo-us', gislink: 'GEO-US', expectMove: true, note: 'country WITH regions.json bounds' },
  { id: 'geo-fr', gislink: 'GEO-FR', expectMove: true, note: 'country with FR subregion drill' },
  { id: 'geo-ca', gislink: 'GEO-CA', expectMove: true, note: 'country, source-folder target' },
  { id: 'geo-cl', gislink: 'GEO-CL', expectMove: true, note: 'Chile — in GOV_GEOS' },
  { id: 'geo-ru', gislink: 'GEO-RU', expectMove: true, note: 'antimeridian bounds' },
  { id: 'geo-nz', gislink: 'GEO-NZ', expectMove: true, note: 'antimeridian bounds' },
  { id: 'geo-br', gislink: 'GEO-BR', expectMove: false, note: 'FM-1: record-less, NO bounds — camera never moves today' },
  { id: 'geo-au', gislink: 'GEO-AU', expectMove: false, note: 'FM-1: record-less' },
  { id: 'geo-us-tn', gislink: 'GEO-US-TN', expectMove: true, note: 'subregion (US 52/52 covered)' },
  { id: 'geo-fr-31', gislink: 'GEO-FR-31', expectMove: true, note: 'subregion (FR 96/96 covered)' },
  { id: 'geo-world', gislink: 'GEO-WORLD', expectMove: true, note: 'boot card; exempt from attract cancel' },
  // Park away from home first: GEO-WORLD and GEO-OW-EO both end in flyHome, so
  // testing them back to back measures "already there", not a broken flight.
  { id: 'park-jp', gislink: 'GEO-JP', expectMove: true, note: 'park off-home before the offworld flights' },
  { id: 'ow-eo', gislink: 'GEO-OW-EO', expectMove: true, note: 'offworld: arms orbit tracks (flyHome)' },
  { id: 'ow-lo', gislink: 'GEO-OW-LO', expectMove: true, note: 'offworld: lunar visit (orbit bucket)' },
  { id: 'ow-ls', gislink: 'GEO-OW-LS', expectMove: false, note: 'offworld: Moon Records — same lunar visit, scene no-op while already there' },
];

const CAM = `(() => {
  const c = window.viewer.camera.positionCartographic;
  return {
    lon: Cesium.Math.toDegrees(c.longitude),
    lat: Cesium.Math.toDegrees(c.latitude),
    h: c.height,
    frame: window.viewer.scene.frameState.frameNumber,
    loop: window.viewer.useDefaultRenderLoop,
  };
})()`;

async function navigate(page, gislink) {
  const before = await page.evaluate(CAM);
  await page.evaluate(g => { window.location.hash = 'flyto-record:' + g; }, gislink);
  await page.waitForTimeout(4000); // flights are 1.6s; allow paint + card
  const after = await page.evaluate(CAM);
  // DEGREES. 2.0 deg is far above float noise and far below any real country
  // hop, and the attract pan is dead by here (killAttract runs before the
  // matrix), so nothing but an actual flight can satisfy it.
  const dLon = Math.abs(after.lon - before.lon), dLat = Math.abs(after.lat - before.lat);
  const dH = Math.abs(after.h - before.h) / Math.max(1, before.h);
  return {
    before, after,
    moved: dLon > 2.0 || dLat > 2.0 || dH > 0.05,
    renderAlive: after.frame > before.frame && after.loop !== false,
  };
}

async function runVerify() {
  console.log('\n[verify:globe] BOOT + FLYTO MATRIX\n');
  const { browser, page, cdp, errors } = await boot();

  const s = await page.evaluate(SAMPLE);
  console.log('  boot: rootEntities=' + s.rootEntities + ' (visible ' + s.rootVisible + ')' +
    '  dsEntities=' + s.dsEntities + ' (visible ' + s.dsVisible + ')' +
    '  requestRenderMode=' + s.requestRenderMode);
  s.sources.forEach(x => console.log('        ' + String(x.name).padEnd(22) + ' n=' + String(x.n).padStart(5) + '  visible=' + x.visible));
  console.log('');

  if (!s.autoPanAlive) pass('attract-mode-boot', 'already cancelled');
  else console.log('  note: attract mode alive at boot (expected pre-fix; GEO-WORLD is exempt)\n');

  // The attract pan must not be able to manufacture a "moved" verdict.
  await page.evaluate(() => { if (window.vvAutoPanCancel) window.vvAutoPanCancel(); });
  await page.waitForTimeout(500);
  console.log('  flyto matrix (attract pan killed first; asserting the CAMERA actually moved):');
  const matrix = [];
  for (const p of FLYTO_PATHS) {
    let r;
    try { r = await navigate(page, p.gislink); }
    catch (e) { fail('flyto-' + p.id, 'threw: ' + e.message); continue; }
    matrix.push({ ...p, moved: r.moved });
    const tag = r.moved ? 'moved  ' : 'STATIC ';
    const ok = r.moved === p.expectMove;
    console.log(`    ${ok ? 'ok  ' : 'DIFF'}  ${p.gislink.padEnd(12)} ${tag} ${r.renderAlive ? '' : '[RENDER LOOP DEAD] '}${p.note}`);
    if (!ok && p.expectMove) fail('flyto-' + p.id, `camera did not move for ${p.gislink} (${p.note})`);
    if (!r.renderAlive) { fail('render-loop-dead', `frameNumber stopped advancing at ${p.gislink} — every later row is meaningless`); break; }
  }

  // FM-2: fire two navigations one tick apart; the FINAL state must match the
  // SECOND. Unserialized, the loser's camera flight can win.
  // FM-2 is NON-DETERMINISTIC — one trial proves nothing either way (observed
  // settling on JP one run and on the superseded US nav the next). Repeat it,
  // resetting to a known pose each time so trials are independent.
  console.log(`
  adversarial: rapid double-navigation (FM-2 race) x${RACE_TRIALS}`);
  const raceLosses = [];
  for (let i = 0; i < RACE_TRIALS; i++) {
    // Drive the ENGINE, not the hash. handleFlyToHash schedules a 100ms
    // replaceState that clears the hash, so a pair issued 60ms apart loses the
    // SECOND one entirely -- the test would then measure the hash plumbing and
    // report an engine race that isn't there (verified 2026-07-18: 5/5 correct
    // via showRegionScene, 4/5 "lost" via the hash). A globe click calls
    // flyToGislink directly, which is what this models.
    await page.evaluate(() => window.showRegionScene('GEO-WORLD'));
    await page.waitForTimeout(2500);
    await page.evaluate(() => { window.showRegionScene('GEO-US'); });
    await page.waitForTimeout(60);
    await page.evaluate(() => { window.showRegionScene('GEO-JP'); });
    await page.waitForTimeout(6500);
    const r = await page.evaluate(() => ({
      lon: +Cesium.Math.toDegrees(window.viewer.camera.positionCartographic.longitude).toFixed(2),
      focused: window.vvRegionProbe ? window.vvRegionProbe.focusedCountry() : null,
    }));
    const wonByJP = r.lon > 100 && r.lon < 170;   // Japan ~138E vs US ~-98
    console.log(`    trial ${i + 1}: lon ${String(r.lon).padStart(8)}  focused=${r.focused}  ${wonByJP ? 'JP (correct)' : 'LOST TO SUPERSEDED NAV'}`);
    if (!wonByJP) raceLosses.push({ trial: i + 1, ...r });
  }
  if (raceLosses.length) fail('race-double-nav', `${raceLosses.length}/${RACE_TRIALS} trials settled on the SUPERSEDED nav (FM-2)`);
  else pass('race-double-nav', `${RACE_TRIALS}/${RACE_TRIALS} trials settled on the later nav`);

  // D3: record-less regions must be non-destinations at BOTH levels, and must
  // paint recessive. vvHasRecords is the single predicate both the click gates
  // and the paint consult, so asserting it covers both.
  console.log('\n  D3: recede + unpick (record-less regions)');
  const d3 = await page.evaluate(() => {
    const want = { US: true, FR: true, CA: true, CL: true, GB: true,
                   BR: false, AU: false, NG: false,
                   'US-TN': true, 'US-CT': false, 'US-PR': false, 'US-RI': false, 'FR-31': true };
    const bad = [];
    for (const [code, expect] of Object.entries(want)) {
      const got = window.vvHasRecords ? window.vvHasRecords(code) : null;
      if (got !== expect) bad.push(`${code}: expected ${expect}, got ${got}`);
    }
    const alpha = {};
    for (let i = 0; i < window.viewer.dataSources.length; i++) {
      const d = window.viewer.dataSources.get(i);
      if (d.name !== 'region-world') continue;
      const t = window.viewer.clock.currentTime;
      for (const e of d.entities.values) {
        if (!e.polygon || !e.properties) continue;
        const pr = e.properties.getValue(t);
        if ((pr.iso === 'US' || pr.iso === 'BR') && alpha[pr.iso] === undefined)
          alpha[pr.iso] = +e.polygon.material.color.getValue(t).alpha.toFixed(3);
      }
    }
    return { bad, alpha };
  });
  if (d3.bad.length) fail('d3-predicate', d3.bad.join('; '));
  else pass('d3-predicate', '13/13 codes classified correctly (incl. US-CT/PR/RI receding)');
  // Only meaningful on the ambient/world paint; a focused nav recolours these.
  if (d3.alpha.BR !== undefined && d3.alpha.US !== undefined && !(d3.alpha.BR < d3.alpha.US))
    fail('d3-paint', `record-less BR alpha ${d3.alpha.BR} is not below record-bearing US alpha ${d3.alpha.US}`);
  else pass('d3-paint', `US ${d3.alpha.US} vs BR ${d3.alpha.BR}`);

  // Pin reveal: selection-driven and zoom-driven, plus the interaction with the
  // one-pin model (deselecting a record must drop back to REVEALED, not hidden).
  console.log('\n  pin reveal');
  const visiblePins = () => page.evaluate(() => {
    const v = window.viewer; let vis = 0;
    for (let i = 0; i < v.dataSources.length; i++) {
      const d = v.dataSources.get(i);
      if (!/^uap-/.test(d.name || '')) continue;
      for (const e of d.entities.values) if (e.show === true) vis++;
    }
    return { vis, iso: window.vvRevealProbe ? window.vvRevealProbe.iso() : null };
  });
  const REVEAL = [
    { gislink: 'GEO-CA', iso: 'CA', min: 2000, note: 'blue-book + canada-lac' },
    { gislink: 'GEO-FR', iso: 'FR', min: 1000, note: 'geipan' },
    { gislink: 'GEO-CL', iso: 'CL', min: 200, note: 'chile-sefaa (was unreachable pre-fix)' },
    // regionCode is null for 4 of 7 sources, so a subregion reveals its PARENT.
    { gislink: 'GEO-US-TN', iso: 'US', min: 400, note: 'subregion -> parent country' },
  ];
  for (const r of REVEAL) {
    await page.evaluate(g => { window.location.hash = 'flyto-record:' + g; }, r.gislink);
    await page.waitForTimeout(6000);
    const st = await visiblePins();
    const ok = st.iso === r.iso && st.vis >= r.min;
    console.log(`    ${ok ? 'ok  ' : 'FAIL'}  ${r.gislink.padEnd(12)} ${String(st.vis).padStart(5)} pins  iso=${st.iso}  ${r.note}`);
    if (!ok) fail('reveal-' + r.gislink, `expected iso ${r.iso} and >=${r.min} pins, got iso=${st.iso} vis=${st.vis}`);
  }
  await page.evaluate(() => { window.location.hash = 'flyto-record:GEO-WORLD'; });
  await page.waitForTimeout(4000);
  const cleared = await visiblePins();
  if (cleared.vis !== 0 || cleared.iso !== null) fail('reveal-clear', `GEO-WORLD left ${cleared.vis} pins revealed (iso=${cleared.iso})`);
  else pass('reveal-clear', 'GEO-WORLD drops every revealed pin');

  // SOLO-TARGET MODE (Troy, 2026-07-24, REVERSES the old reveal-survives-
  // record contract): while a record is selected, everything but its one
  // target stands down; deselecting restores the reveal in full.
  await page.evaluate(() => { window.location.hash = 'flyto-record:GEO-CL'; });
  await page.waitForTimeout(5500);
  const beforeRec = await visiblePins();
  await page.evaluate(() => { window.location.hash = 'flyto-record:CL-0105'; });
  await page.waitForTimeout(4000);
  const duringRec = await visiblePins();
  const blobsDuring = await page.evaluate(() =>
    window.viewer.entities.values.filter(e => String(e.id).indexOf('vv-nation-') === 0 && e.show).length);
  if (duringRec.vis !== 1) fail('solo-target', `expected exactly the ONE selected pin visible, got ${duringRec.vis}`);
  else if (blobsDuring !== 0) fail('solo-target', `${blobsDuring} nation folders still visible during a record selection`);
  else pass('solo-target', `record selection leaves 1 pin visible and 0 nation folders (was ${beforeRec.vis} pins)`);
  await page.evaluate(() => { window.location.hash = 'flyto-record:GEO-CL'; });
  await page.waitForTimeout(5500);
  const afterRec = await visiblePins();
  if (afterRec.vis < beforeRec.vis) fail('solo-restores', `reveal dropped from ${beforeRec.vis} to ${afterRec.vis} after deselecting`);
  else pass('solo-restores', `${beforeRec.vis} -> ${afterRec.vis} across a select+deselect — solo mode restores the reveal`);

  // FM-4: GEO-FR, then a country-precision record elsewhere, then read focus.
  console.log('\n  adversarial: vvFocusedCountry staleness (FM-4)');
  await page.evaluate(() => { window.location.hash = 'flyto-record:GEO-FR'; });
  await page.waitForTimeout(3500);
  const f1 = await page.evaluate(() => window.vvRegionProbe && window.vvRegionProbe.focusedCountry());
  await page.evaluate(() => { window.location.hash = 'flyto-record:GEO-BR'; });
  await page.waitForTimeout(3500);
  const f2 = await page.evaluate(() => window.vvRegionProbe && window.vvRegionProbe.focusedCountry());
  console.log(`    focusedCountry after GEO-FR = ${f1}, after GEO-BR = ${f2}`);
  if (f2 !== 'BR') fail('fm4-stale-focus', `focusedCountry is "${f2}" after navigating to GEO-BR (record-less country)`);
  else pass('fm4-stale-focus', 'tracks the last nav');

  errors.slice(0, 15).forEach(e => fail('page-error', e));

  await mkdir(OUT, { recursive: true });
  const p = join(OUT, 'verify-globe-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json');
  await writeFile(p, JSON.stringify({ url: URL, boot: s, matrix, findings, errors }, null, 2));
  console.log('\n  report: ' + p);

  await browser.close();
}

// ---------------------------------------------------------------------------
await ensureServer();
if (SOAK) await runSoak(); else await runVerify();

console.log('\n' + '='.repeat(70));
if (findings.length) {
  console.log(`FINDINGS: ${findings.length}`);
  process.exit(1);
}
console.log('CLEAN');
process.exit(0);
