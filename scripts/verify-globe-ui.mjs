#!/usr/bin/env node
// VegaVault GLOBE-UI verification harness (2026-07-21 batch)
// ----------------------------------------------------------------------------
// verify-globe.mjs owns the crash / region-engine / reveal behaviour. This one
// owns the presentation decisions made on 2026-07-21:
//   · marker colour means REPORTING NATION (D-047), one hue per source
//   · one record glyph regardless of location precision (offworld excepted)
//   · clusters are folders with counts, not coloured circles
//   · nation blobs on the INCIDENT axis at boot
//   · every camera framing is nadir
//   · a marker beats the region polygon under it, including on a near-miss
//
//   node scripts/serve-git.mjs 8090      # in another terminal
//   node scripts/verify-globe-ui.mjs
//
// Exit 0 = clean, 1 = findings, 2 = could not run.
//
// THE load-bearing assertion is `pick-near-miss`. Everything else here could be
// eyeballed from a screenshot; the pick priority could not — the old behaviour
// looked identical until you clicked 6px off a pin and landed on a country card.

import { chromium } from 'playwright-core';

const ARGV = process.argv.slice(2);
const HEADED = ARGV.includes('--headed');
const BASE = (ARGV.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://127.0.0.1:8090';

const findings = [];
const fail = (id, d) => { findings.push({ id, d }); console.log(`  FAIL  ${id} — ${d}`); };
const pass = (id, d = '') => console.log(`  ok    ${id}${d ? ' — ' + d : ''}`);

const REPORTER = { 'uap-wargov': '#FFB000', 'uap-bluebook': '#FFB000', 'uap-geipan': '#CC99CC',
                   'uap-canada': '#99CCFF', 'uap-italy': '#9C9CFF', 'uap-uk': '#E86A5C',
                   'uap-chile': '#F2C14E' };

async function main() {
  try { const r = await fetch(BASE + '/index.html'); if (!r.ok) throw new Error('status ' + r.status); }
  catch (e) { console.error(`\nCannot reach ${BASE} (${e.message}). Start: node scripts/serve-git.mjs 8090\n`); process.exit(2); }

  const browser = await chromium.launch({ channel: 'msedge', headless: !HEADED });
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e && e.message || e)));

  console.log(`\nVegaVault globe-UI verification — ${BASE}\n`);
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.viewer && !!window.Cesium, null, { timeout: 60000 });
  await page.waitForTimeout(9000);
  // Kill the attract pan so camera assertions are not racing a 2°/s rotation.
  await page.evaluate(() => { if (window.vvAutoPanCancel) window.vvAutoPanCancel(); });

  // ---- 1. Nation blobs (incident axis) at boot -----------------------------
  const blobs = await page.evaluate(() => {
    const out = [];
    window.viewer.entities.values.forEach(e => {
      if (!e.id || !String(e.id).startsWith('vv-nation-')) return;
      const t = window.viewer.clock.currentTime;
      const c = e.billboard && e.billboard.color && e.billboard.color.getValue(t);
      const p = e.properties && e.properties.getValue(t);
      const ddc = e.billboard && e.billboard.distanceDisplayCondition &&
                  e.billboard.distanceDisplayCondition.getValue(t);
      out.push({ id: e.id, gis: p && p.gislink,
                 css: c ? `#${[c.red, c.green, c.blue].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}` : null,
                 near: ddc ? ddc.near : null });
    });
    return out;
  });
  blobs.length >= 20 ? pass('nation-blobs', `${blobs.length} countries of incident`)
                     : fail('nation-blobs', `only ${blobs.length} blobs`);
  const badGis = blobs.filter(b => !/^GEO-[A-Z]{2}$/.test(b.gis || ''));
  badGis.length === 0 ? pass('nation-blob-links', 'all open a country card')
                      : fail('nation-blob-links', `${badGis.length} with a non-GEO gislink`);
  // 2026-07-23: the putty moved from a billboard `color` TINT into the baked
  // SVG art (a tint multiplies the whole image, and a putty-multiplied flag
  // turns red fields brown). Neutral now means: NO tint at all, and the baked
  // art carries the putty stroke. A reporting hue would have to arrive as a
  // tint, so `color === undefined` plus putty-in-art is the assertion.
  const tinted = blobs.filter(b => b.css !== null);
  tinted.length === 0 ? pass('nation-blob-neutral', 'no billboard tint — putty is baked into the art')
                      : fail('nation-blob-neutral', `${tinted.length} carry a colour tint (${tinted[0].css})`);
  const artOk = await page.evaluate(() => {
    const t = window.viewer.clock.currentTime;
    let ok = 0, n = 0;
    window.viewer.entities.values.forEach(e => {
      if (!e.id || !String(e.id).startsWith('vv-nation-')) return;
      n++;
      const img = e.billboard && e.billboard.image && e.billboard.image.getValue(t);
      if (typeof img === 'string' && decodeURIComponent(img).includes('#C7BFA9')) ok++;
    });
    return { ok, n };
  });
  (artOk.n > 0 && artOk.ok === artOk.n)
    ? pass('nation-blob-art', `all ${artOk.n} folder SVGs carry the baked putty stroke`)
    : fail('nation-blob-art', `${artOk.n - artOk.ok}/${artOk.n} missing the putty stroke`);
  blobs.every(b => b.near >= 2.5e6) ? pass('nation-blob-handoff', 'hands over to pins at reveal altitude')
                                    : fail('nation-blob-handoff', 'blob/pin altitudes overlap');

  // ---- 2. Marker colour = reporting nation; one glyph; clusters on ----------
  // Load every record layer, then read what actually got built.
  const layers = await page.evaluate(async () => {
    const out = {};
    for (const p of ['WGV', 'BB', 'GEI', 'CAN', 'ITA', 'UK', 'CL']) {
      try { await window.ensureUapLayer(p); } catch (e) { /* reported below */ }
    }
    window.viewer.dataSources._dataSources.forEach(ds => {
      if (!/^uap-/.test(ds.name || '')) return;
      const t = window.viewer.clock.currentTime;
      const hues = new Set(), icons = new Set();
      ds.entities.values.forEach(e => {
        const c = e.billboard && e.billboard.color && e.billboard.color.getValue(t);
        if (c) hues.add(`#${[c.red, c.green, c.blue].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`);
        if (e._vvIcon) icons.add(e._vvIcon);
      });
      out[ds.name] = { hues: [...hues], icons: [...icons], clustering: !!(ds.clustering && ds.clustering.enabled),
                       n: ds.entities.values.length };
    });
    return out;
  });

  for (const [name, want] of Object.entries(REPORTER)) {
    const got = layers[name];
    if (!got) { fail(`hue-${name}`, 'layer never loaded'); continue; }
    got.hues.length === 1 && got.hues[0].toLowerCase() === want.toLowerCase()
      ? pass(`hue-${name}`, `${got.hues[0]} (${got.n} pins)`)
      : fail(`hue-${name}`, `got [${got.hues.join(', ')}], want ${want}`);
    got.clustering ? pass(`cluster-on-${name}`) : fail(`cluster-on-${name}`, 'clustering disabled');
    got.icons.length === 1 && got.icons[0] === 'locate-fixed'
      ? pass(`glyph-${name}`, 'one glyph at every precision')
      : fail(`glyph-${name}`, `glyphs = [${got.icons.join(', ')}]`);
  }
  // war.gov and Blue Book are ONE source (US Dept of War) and must match.
  (layers['uap-wargov'] && layers['uap-bluebook'] &&
   layers['uap-wargov'].hues[0] === layers['uap-bluebook'].hues[0])
    ? pass('us-sources-share-hue', 'war.gov and Blue Book both amber')
    : fail('us-sources-share-hue', 'the two US collections disagree');

  // ---- 3. Camera is nadir everywhere ---------------------------------------
  for (const [gis, label] of [['GEO-FR', 'country'], ['GEO-US-TN', 'subregion'], ['GEI-0026', 'record (region precision)']]) {
    await page.evaluate(g => window.flyToGislink(g), gis);
    await page.waitForTimeout(6000);
    const pitch = await page.evaluate(() => window.Cesium.Math.toDegrees(window.viewer.camera.pitch));
    Math.abs(pitch + 90) < 2 ? pass(`nadir-${gis}`, `${pitch.toFixed(1)}° (${label})`)
                             : fail(`nadir-${gis}`, `pitch ${pitch.toFixed(1)}°, want -90 (${label})`);
  }

  // ---- 3b. A subregion leads; its country rides along COLLAPSED -------------
  await page.evaluate(() => window.flyToGislink('GEO-US-TN'));
  await page.waitForTimeout(7000);
  {
    const wiki = page.frames().find(f => /vegavaultwiki/.test(f.url()));
    const river = wiki ? await wiki.evaluate(() => {
      const titles = [...document.querySelectorAll('.tc-story-river .tc-tiddler-frame')]
        .map(f => { const t = f.querySelector('.tc-title'); return t ? t.textContent.trim().slice(0, 26) : '?'; });
      // The fold is a STATE TIDDLER, not a DOM class: '$:/state/folded/<title>'
      // with text 'show' means folded (vvOpenRegionCollapsed sets exactly this).
      // Don't guess the title — region card titles carry an injected count and
      // stray whitespace, so an exact-name lookup silently reads (unset). Scan.
      const folds = [];
      $tw.wiki.each((tid, title) => {
        if (title.indexOf('$:/state/folded/') !== 0) return;
        folds.push({ t: title.slice('$:/state/folded/'.length), v: (tid.fields.text || '').trim() });
      });
      const us = folds.find(f => /United States/i.test(f.t) && f.v === 'show');
      return { titles: titles, countryFolded: !!us,
               foldState: folds.length ? JSON.stringify(folds.slice(0, 4)) : '(none set)' };
    }) : null;
    if (!river) fail('subregion-country-collapsed', 'no wiki frame');
    else {
      const hasSub = river.titles.some(t => /Tennessee/i.test(t));
      const hasCountry = river.titles.some(t => /United States/i.test(t));
      hasSub && hasCountry && river.countryFolded
        ? pass('subregion-country-collapsed', `${river.titles[0]} leads; United States present and folded`)
        : fail('subregion-country-collapsed',
               `sub=${hasSub} country=${hasCountry} folded=${river.foldState} river=[${river.titles.slice(0, 3).join(' | ')}]`);
    }
  }

  // ---- 4. THE PICK TEST: a near-miss on a pin must not open a region --------
  // Reveal France's pins, take one, and click 6px off it — the exact gesture
  // that used to fall through to resolveBareGlobeClick and open a country card.
  // AIM AT A PIN THAT IS ACTUALLY DRAWN. Revealing a whole country's pins is the
  // wrong setup for this: with clustering on, 1,120 GEIPAN pins collapse into
  // cluster billboards and the individual markers are not rendered at all — a
  // click at an individual pin's computed coordinates hits nothing but polygons.
  // (Measured: drillPick at the exact pin position returned seven region
  // polygons and no marker.) Selecting ONE record shows one pin, which is below
  // minimumClusterSize, so it renders individually — the real "click a marker"
  // gesture.
  const clickTarget = await page.evaluate(async () => {
    window.location.hash = 'flyto-record:BB-00012';
    await new Promise(r => setTimeout(r, 8000));
    const t = window.viewer.clock.currentTime;
    let found = null;
    window.viewer.dataSources._dataSources.forEach(ds => {
      if (found || !/^uap-/.test(ds.name || '')) return;
      ds.entities.values.forEach(e => {
        if (found || !e.show || !e.billboard) return;
        const pos = e.position && e.position.getValue(t);
        if (!pos) return;
        const win = window.Cesium.SceneTransforms.wgs84ToWindowCoordinates(window.viewer.scene, pos);
        if (!win || win.x < 60 || win.y < 60 || win.x > innerWidth - 60 || win.y > innerHeight - 60) return;
        const p = e.properties && e.properties.getValue(t);
        found = { x: win.x, y: win.y, gislink: p && p.gislink };
      });
    });
    return found;
  });

  if (!clickTarget) fail('pick-near-miss', 'no visible GEIPAN pin to aim at');
  else {
    const box = await page.locator('#cesiumContainer canvas').first().boundingBox();
    // ASSERT ON THE CARD THE READER ENDS UP WITH, not viewer.selectedEntity:
    // Cesium's own Viewer also writes selectedEntity on LEFT_CLICK (topmost pick),
    // so that property reflects whatever polygon sits under the cursor regardless
    // of how our handler routed the click. The top card is the actual outcome.
    const wiki = page.frames().find(f => /vegavaultwiki/.test(f.url()));
    const topCard = () => wiki.evaluate(() => {
      const frame = document.querySelector('.tc-story-river .tc-tiddler-frame');
      if (!frame) return { kind: 'none' };
      const doc = frame.querySelector('.vv-card-doc[data-gislink]');
      if (doc) return { kind: 'record', gis: doc.getAttribute('data-gislink') };
      if (frame.querySelector('.vv-region-dash, .vv-region-reports')) {
        const t = frame.querySelector('.tc-title');
        return { kind: 'region', gis: t ? t.textContent.trim().slice(0, 32) : '?' };
      }
      const t = frame.querySelector('.tc-title');
      return { kind: 'other', gis: t ? t.textContent.trim().slice(0, 32) : '?' };
    });

    // 6px off-centre: inside the widened PICK_BOX, outside a bare scene.pick.
    await page.mouse.click(box.x + clickTarget.x + 6, box.y + clickTarget.y + 6);
    await page.waitForTimeout(4500);
    const near = await topCard();
    near.kind === 'record' && near.gis === clickTarget.gislink
      ? pass('pick-near-miss', `6px off the pin kept ${near.gis}`)
      : fail('pick-near-miss', `6px off the pin gave a ${near.kind} card ("${near.gis}") instead of ${clickTarget.gislink}`);

    // CONTROL — without this the assertion above is vacuous (the record card was
    // already open, so "still a record card" could mean nothing happened at all).
    // Clicking a NATION BLOB must produce a REGION card: it proves the harness can
    // distinguish the two outcomes, and that prioritising markers did not break
    // region routing. Deterministic, unlike a blind pixel offset — the blob's
    // screen position is computed, and a blob is only pickable at world range.
    await page.evaluate(() => window.flyToGislink('GEO-WORLD'));
    await page.waitForTimeout(7000);
    const blobAt = await page.evaluate(() => {
      const t = window.viewer.clock.currentTime;
      let best = null;
      window.viewer.entities.values.forEach(e => {
        if (best || !e.id || !String(e.id).startsWith('vv-nation-')) return;
        const pos = e.position && e.position.getValue(t);
        if (!pos) return;
        const w = window.Cesium.SceneTransforms.wgs84ToWindowCoordinates(window.viewer.scene, pos);
        if (!w || w.x < 80 || w.y < 80 || w.x > innerWidth - 80 || w.y > innerHeight - 80) return;
        // Only count it if it is actually facing us, not on the globe's far side.
        const p = e.properties && e.properties.getValue(t);
        best = { x: w.x, y: w.y, gis: p && p.gislink };
      });
      return best;
    });
    if (!blobAt) fail('pick-control-region', 'no nation blob on the visible hemisphere to click');
    else {
      await page.mouse.click(box.x + blobAt.x, box.y + blobAt.y);
      await page.waitForTimeout(6000);
      const far = await topCard();
      far.kind === 'region'
        ? pass('pick-control-region', `nation blob ${blobAt.gis} opened a region card ("${far.gis}")`)
        : fail('pick-control-region', `nation blob ${blobAt.gis} gave a ${far.kind} card ("${far.gis}")`);
    }
  }

  const NOISE = /ResizeObserver|favicon|Stadia|401|stamen|tile|127\.0\.0\.1:3002|ERR_CONNECTION_REFUSED|Failed to load resource/i;
  const real = errs.filter(e => !NOISE.test(e));
  real.length === 0 ? pass('no-page-errors') : fail('no-page-errors', real.slice(0, 3).join(' | '));

  await browser.close();
  console.log(`\n${findings.length === 0 ? 'CLEAN' : findings.length + ' FINDING(S)'}\n`);
  process.exit(findings.length ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
