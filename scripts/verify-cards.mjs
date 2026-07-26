#!/usr/bin/env node
// VegaVault CARD-panel verification harness
// ----------------------------------------------------------------------------
// There is no test suite; the house rule is "verify by running". This drives the
// real app in headless msedge and asserts on the two panels a reader meets first:
// the Catalog card's nation-of-incident breakdown, and the reports table that
// mounts on both the Catalog and every region card.
//
//   node scripts/serve-git.mjs 8090      # in another terminal
//   node scripts/verify-cards.mjs
//   node scripts/verify-cards.mjs --headed
//
// Exit 0 = clean, 1 = findings, 2 = could not run.
//
// The load-bearing assertions are the ones a screenshot would NOT catch:
//  · the reports table asks Supabase for 12 rows (not 25) — a CSS-only "looks
//    right" would still be shipping 25 rows over the wire;
//  · the nation panel's counts come from geo_code rows, i.e. WHERE THE INCIDENT
//    HAPPENED, not from by_source (who reported it). Those two numbers are
//    equal for five of seven sources, so an eyeball cannot tell them apart —
//    only the request URL can.

import { chromium } from 'playwright-core';

const ARGV = process.argv.slice(2);
const HEADED = ARGV.includes('--headed');
const BASE = (ARGV.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://127.0.0.1:8090';

const findings = [];
const fail = (id, detail) => { findings.push({ id, detail }); console.log(`  FAIL  ${id} — ${detail}`); };
const pass = (id, detail = '') => console.log(`  ok    ${id}${detail ? ' — ' + detail : ''}`);

async function ensureServer() {
  try {
    const res = await fetch(BASE + '/index.html');
    if (!res.ok) throw new Error('status ' + res.status);
  } catch (e) {
    console.error(`\nCannot reach ${BASE} (${e.message}).\nStart it with:  node scripts/serve-git.mjs 8090\n`);
    process.exit(2);
  }
}

const wikiFrame = async (page) => {
  for (let i = 0; i < 60; i++) {
    const f = page.frames().find(fr => /vegavaultwiki/.test(fr.url()));
    if (f) return f;
    await page.waitForTimeout(500);
  }
  return null;
};

async function main() {
  await ensureServer();
  const browser = await chromium.launch({ channel: 'msedge', headless: !HEADED });
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });

  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e && e.message || e)));
  page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });
  // A bare "Failed to load resource" console line carries no URL, which makes it
  // unactionable; requestfailed does, so pair them.
  const failedReqs = [];
  page.on('requestfailed', r => failedReqs.push(`${r.url()} (${(r.failure() || {}).errorText || '?'})`));

  // Watch the wire — this is how we tell the two axes apart.
  const restCalls = [];
  page.on('request', r => {
    const u = r.url();
    if (/\/rest\/v1\//.test(u)) restCalls.push(u);
  });

  console.log(`\nVegaVault card verification — ${BASE}\n`);
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });

  const frame = await wikiFrame(page);
  if (!frame) { console.error('Wiki iframe never appeared.'); await browser.close(); process.exit(2); }

  // The Catalog card is the boot card; give the dashboard + table time to hydrate.
  await page.waitForTimeout(9000);

  // ---- 1. Nation-of-incident panel -----------------------------------------
  const dash = await frame.evaluate(() => {
    const m = document.querySelector('.vv-region-dash[data-geo="WORLD"]');
    if (!m) return { missing: true };
    const rows = [...m.querySelectorAll('div')].filter(d => d.getAttribute('role') === 'button');
    return {
      header: (m.textContent.match(/Records by nation of incident/) || [])[0] || null,
      rowCount: rows.length,
      firstLabel: rows[0] ? rows[0].firstChild.textContent.trim() : null,
      firstCount: rows[0] ? rows[0].lastChild.textContent.trim() : null,
      flags: m.querySelectorAll('img[src^="flags/flag-"]').length,
      flagsInsideTrack: [...m.querySelectorAll('img[src^="flags/flag-"]')]
        .filter(i => i.parentElement && i.parentElement.style.position === 'relative').length,
      staleDecade: /Records by decade/.test(m.textContent),
      staleGov: /Department of War/.test(m.textContent),
    };
  });

  if (dash.missing) fail('nation-panel', 'no .vv-region-dash[data-geo=WORLD] mount found');
  else {
    dash.header ? pass('nation-panel-header') : fail('nation-panel-header', 'header text absent');
    dash.rowCount >= 5
      ? pass('nation-panel-rows', `${dash.rowCount} nations, top = ${dash.firstLabel} ${dash.firstCount}`)
      : fail('nation-panel-rows', `only ${dash.rowCount} rows rendered`);
    dash.flags > 0 && dash.flags === dash.flagsInsideTrack
      ? pass('nation-panel-flags', `${dash.flags} flags, all on the bar`)
      : fail('nation-panel-flags', `${dash.flags} flags, ${dash.flagsInsideTrack} on the bar`);
    dash.staleDecade ? fail('decade-panel-removed', 'decade panel still rendering') : pass('decade-panel-removed');
    dash.staleGov ? fail('gov-panel-removed', 'governments panel still rendering') : pass('gov-panel-removed');
    // A country name that is still a bare ISO code means Intl.DisplayNames fell back.
    /^[A-Z]{2}$/.test(dash.firstLabel || '')
      ? fail('nation-names', `label is a raw ISO code (${dash.firstLabel}) — Intl.DisplayNames unavailable`)
      : pass('nation-names', dash.firstLabel);
  }

  // ---- 2. Reports table ----------------------------------------------------
  const rrt = await frame.evaluate(() => {
    const w = document.querySelector('.vv-region-reports[data-geo="WORLD"] .vv-rrt-wrap');
    if (!w) return { missing: true };
    return {
      headers: [...w.querySelectorAll('.vv-rrt-th .vv-rrt-th-lbl')].map(e => e.textContent.trim()),
      grips: w.querySelectorAll('.vv-rrt-grip').length,
      fixedLayout: getComputedStyle(w.querySelector('table.vv-rrt')).tableLayout,
      rowCount: w.querySelectorAll('tr.vv-rrt-row').length,
      statusWord: (w.querySelector('.vv-rrt-title') || {}).textContent || null,
      statusReady: !!(w.querySelector('.vv-rrt-title') || {}).classList?.contains('is-ready'),
      tdPadTop: (() => {
        const td = w.querySelector('tr.vv-rrt-row td');
        return td ? getComputedStyle(td).paddingTop : null;
      })(),
      typeChips: w.querySelectorAll('.vv-rrt-type').length,
      info: (w.querySelector('.vv-rrt-info') || {}).textContent || null,
    };
  });

  if (rrt.missing) fail('reports-table', 'no .vv-rrt-wrap on the Catalog card');
  else {
    const want = ['Title', 'Types', 'Date'];
    JSON.stringify(rrt.headers) === JSON.stringify(want)
      ? pass('reports-columns', rrt.headers.join(' | '))
      : fail('reports-columns', `got [${rrt.headers.join(', ')}], want [${want.join(', ')}]`);
    rrt.rowCount > 0 && rrt.rowCount <= 12
      ? pass('reports-page-size', `${rrt.rowCount} rows`)
      : fail('reports-page-size', `${rrt.rowCount} rows rendered (cap is 12)`);
    rrt.tdPadTop === '0px' ? pass('reports-row-padding', 'no vertical padding') : fail('reports-row-padding', `padding-top ${rrt.tdPadTop}`);
    rrt.grips === 3 ? pass('reports-resizable', '3 grips') : fail('reports-resizable', `${rrt.grips} grips`);
    rrt.fixedLayout === 'fixed' ? pass('reports-fixed-layout') : fail('reports-fixed-layout', rrt.fixedLayout);
    /Available Records List:/.test(rrt.statusWord || '') && rrt.statusReady
      ? pass('reports-status-green', rrt.statusWord.trim())
      : fail('reports-status-green', `status = "${(rrt.statusWord || '').trim()}", is-ready=${rrt.statusReady}`);
    rrt.typeChips > 0 ? pass('reports-type-chips', `${rrt.typeChips} chips`) : fail('reports-type-chips', 'no type chips rendered');
  }

  // ---- 3. The wire: page size + which axis the counts came from -------------
  const pageReq = restCalls.find(u => /uap_records/.test(u) && /limit=/.test(u));
  if (!pageReq) fail('wire-page-limit', 'no uap_records page request observed');
  else /limit=12(&|$)/.test(pageReq)
    ? pass('wire-page-limit', 'limit=12')
    : fail('wire-page-limit', `request was ${pageReq.replace(/^.*\?/, '?').slice(0, 120)}`);

  const nationReq = restCalls.find(u => /vw_region_dashboard/.test(u) && /select=geo_code,total/.test(u));
  nationReq
    ? pass('wire-incident-axis', 'nation counts read from geo_code rows (where it happened)')
    : fail('wire-incident-axis', 'nation panel did not query geo_code totals — counts may be by_source');

  // ---- 4. Region card: dashboard collapsed, reports table present -----------
  await page.evaluate(() => { window.location.hash = 'flyto-record:GEO-FR'; });
  await page.waitForTimeout(7000);
  const region = await frame.evaluate(() => {
    const m = document.querySelector('.vv-region-dash[data-geo="FR"]');
    const t = document.querySelector('.vv-region-reports[data-geo="FR"] .vv-rrt-wrap');
    return {
      dashPresent: !!m,
      dashHidden: m ? getComputedStyle(m).display === 'none' : null,
      dashText: m ? m.textContent.trim().slice(0, 60) : null,
      tablePresent: !!t,
      rows: t ? t.querySelectorAll('tr.vv-rrt-row').length : 0,
      titleCount: !!document.querySelector('.vv-title-count'),
    };
  });
  if (!region.dashPresent) fail('region-card', 'FR region card never mounted');
  else {
    region.dashHidden ? pass('region-dash-collapsed') : fail('region-dash-collapsed', `still visible: "${region.dashText}"`);
    region.tablePresent && region.rows > 0 && region.rows <= 12
      ? pass('region-reports-panel', `${region.rows} rows`)
      : fail('region-reports-panel', `table=${region.tablePresent} rows=${region.rows}`);
    region.titleCount ? pass('region-title-count', 'title-bar count still injected') : fail('region-title-count', 'title-bar count lost');
  }

  // ---- 4b. Record card structure: dash { tiles | fields , paper } → brief ----
  // CAN-00577 carries several real thumbnails; GEI-0026 is a placeholder tile AND
  // has a language toggle, which is the case that can collide with the summary's
  // right bracket once the columns stopped being equal thirds.
  for (const gis of ['CAN-00577', 'GEI-0026']) {
    await page.evaluate(g => { window.location.hash = 'flyto-record:' + g; }, gis);
    await page.waitForTimeout(6000);
    const card = await frame.evaluate(() => {
      const c = document.querySelector('.vv-card');
      if (!c) return { missing: true };
      const dash = c.querySelector('.vv-card-dash');
      const head = dash && dash.querySelector('.vv-card-head');
      const doc = c.querySelector('.vv-card-doc');
      const brief = c.querySelector('.vv-card-summary');
      const files = dash && dash.querySelector('.vv-card-files');
      const grid = dash && dash.querySelector('.vv-card-grid');
      const img = files && files.querySelector('.vv-card-file > img');
      const r = e => e ? e.getBoundingClientRect() : null;
      return {
        hasDash: !!dash,
        tilesInDash: !!files,
        paperInDash: !!(dash && doc && dash.contains(doc)),
        briefOutsideDash: !!(brief && dash && !dash.contains(brief)),
        briefAfterDash: !!(brief && dash && (dash.compareDocumentPosition(brief) & Node.DOCUMENT_POSITION_FOLLOWING)),
        // the ask: tile art height tracks the field-list height
        headH: head ? Math.round(r(head).height) : 0,
        gridH: grid ? Math.round(r(grid).height) : 0,
        filesH: files ? Math.round(r(files).height) : 0,
        imgH: img ? Math.round(r(img).height) : 0,
        tileCount: files ? files.querySelectorAll('.vv-card-file').length : 0,
        docBg: doc ? getComputedStyle(doc).backgroundColor : null,
        docCols: doc ? getComputedStyle(doc.querySelector('summary')).gridTemplateColumns : null,
        phTiles: c.querySelectorAll('.vv-card-file-ph').length,
        phBlurred: [...c.querySelectorAll('.vv-card-file-ph > img')]
          .filter(i => getComputedStyle(i).filter !== 'none').length,
      };
    });
    if (card.missing) { fail(`card-${gis}`, 'no .vv-card rendered'); continue; }
    card.hasDash && card.paperInDash ? pass(`card-${gis}-dash`, 'paper is the dash footer')
      : fail(`card-${gis}-dash`, `dash=${card.hasDash} paperInDash=${card.paperInDash}`);
    card.briefOutsideDash && card.briefAfterDash
      ? pass(`card-${gis}-brief`, 'brief is the only body block, below the dash')
      : fail(`card-${gis}-brief`, `outside=${card.briefOutsideDash} after=${card.briefAfterDash}`);
    if (card.tileCount) {
      // The shelf must match the FIELDS' height — that is the requirement, and it
      // is also the direction test: if the tiles were driving the row instead, the
      // two would still be equal, so pair it with the height guard below.
      Math.abs(card.filesH - card.gridH) <= 3
        ? pass(`card-${gis}-tiles-fill`, `${card.tileCount} tile(s), shelf ${card.filesH}px = fields ${card.gridH}px, img ${card.imgH}px`)
        : fail(`card-${gis}-tiles-fill`, `shelf ${card.filesH}px vs fields ${card.gridH}px`);
      // REGRESSION GUARD: tiles must not set the height. Six Canada scans measured
      // a 975px dash when the shelf was in normal flow.
      card.headH < 500 ? pass(`card-${gis}-dash-height`, `head ${card.headH}px`)
                       : fail(`card-${gis}-dash-height`, `head ${card.headH}px — tiles are driving the row again`);
      card.imgH !== 66 ? pass(`card-${gis}-tiles-not-fixed`, `${card.imgH}px`)
                       : fail(`card-${gis}-tiles-not-fixed`, 'still the old hard 66px');
      // LEGIBILITY FLOOR: filling the panel must never shrink art below a size
      // that still reads as a thumbnail. Four Canada scans hit 23px before the
      // row floor was raised.
      card.imgH >= 40 ? pass(`card-${gis}-tiles-legible`, `${card.imgH}px tall`)
                      : fail(`card-${gis}-tiles-legible`, `art shrank to ${card.imgH}px`);
    }
    card.phBlurred === 0 ? pass(`card-${gis}-ph-sharp`, `${card.phTiles} placeholder(s), none blurred`)
                         : fail(`card-${gis}-ph-sharp`, `${card.phBlurred} placeholder tiles still blurred`);
    /^rgb\(188, 174, 146\)/.test(card.docBg || '') ? pass(`card-${gis}-paper-dark`, card.docBg)
                                                   : fail(`card-${gis}-paper-dark`, `bg = ${card.docBg}`);
  }

  // ---- 4c. The mobile clip: "RENDER SOURCE TEXT:" must not ellipsize ---------
  await page.setViewportSize({ width: 390, height: 840 });
  await page.waitForTimeout(2500);
  const clip = await frame.evaluate(() => {
    const w = document.querySelector('.vv-card-doc .vv-doc-words');
    const s = document.querySelector('.vv-card-doc > summary');
    const bar = document.querySelector('.vv-doc-langbar');
    if (!w) return { missing: true };
    const wr = w.getBoundingClientRect(), br = bar ? bar.getBoundingClientRect() : null;
    return {
      clipped: w.scrollWidth > w.clientWidth + 1,
      scrollW: w.scrollWidth, clientW: w.clientWidth,
      cols: s ? getComputedStyle(s).gridTemplateColumns : null,
      // the right bracket must not slide under the absolutely-positioned langbar
      overlapsLangbar: br ? (wr.right > br.left) : false,
    };
  });
  if (clip.missing) fail('mobile-label-clip', 'no .vv-doc-words found at 390px');
  else {
    clip.clipped ? fail('mobile-label-clip', `label clipped: scrollWidth ${clip.scrollW} > clientWidth ${clip.clientW} (cols ${clip.cols})`)
                 : pass('mobile-label-clip', `full label at 390px (cols ${clip.cols})`);
    clip.overlapsLangbar ? fail('mobile-langbar-overlap', 'label runs under the language buttons')
                         : pass('mobile-langbar-overlap');
  }
  await page.setViewportSize({ width: 1440, height: 950 });

  // ---- 5. No page errors ---------------------------------------------------
  if (failedReqs.length) console.log('  note  failed requests:\n' + [...new Set(failedReqs)].map(u => '          ' + u).join('\n'));
  // Same noise floor the globe/arcade harnesses use: 127.0.0.1:3002 is a dev
  // event stream absent in prod, and Stadia 401s on non-allowlisted hosts.
  const NOISE = /ResizeObserver|favicon|Stadia|401|stamen|tile|127\.0\.0\.1:3002|ERR_CONNECTION_REFUSED|Failed to load resource/i;
  const real = pageErrors.filter(e => !NOISE.test(e));
  real.length === 0 ? pass('no-page-errors') : fail('no-page-errors', `${real.length}: ${real.slice(0, 3).join(' | ')}`);

  await browser.close();
  console.log(`\n${findings.length === 0 ? 'CLEAN' : findings.length + ' FINDING(S)'}\n`);
  process.exit(findings.length ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(2); });
