#!/usr/bin/env node
// VegaVault RENDER-panel verification harness
// ----------------------------------------------------------------------------
// There is no test suite; the house rule is "verify by running". This drives the
// real app in headless msedge and asserts on the source-text panel a user
// actually sees, across every shape the corpus takes.
//
//   node scripts/serve-git.mjs 8090      # in another terminal
//   node scripts/verify-render.mjs
//   node scripts/verify-render.mjs --headed
//   node scripts/verify-render.mjs --only=geipan-fr
//
// Exit 0 = clean, 1 = findings, 2 = could not run.
//
// THE load-bearing assertion is `no-body-before-click`: the whole point of the
// change is that source text leaves the database only when a reader asks for it
// (COMPLIANCE §0.5 per-record delivery). A panel that looks right but prefetched
// its text has silently undone that, and nothing on screen would show it. So we
// watch the wire, not the DOM, for that one.

import { chromium } from 'playwright-core';

const ARGV = process.argv.slice(2);
const HEADED = ARGV.includes('--headed');
const BASE = (ARGV.find(a => a.startsWith('--url=')) || '').split('=')[1] || 'http://127.0.0.1:8090';
const ONLY = (ARGV.find(a => a.startsWith('--only=')) || '').split('=')[1] || null;

// One row per shape the corpus actually takes. These gislinks were picked from
// production by query, not by guess — see docs/CHANGELOG.md for the counts.
const MATRIX = [
  { id: 'canada-en',  gislink: 'CAN-00577', lang: null, panel: true,  note: 'English-origin baseline; no language buttons' },
  { id: 'geipan-fr',  gislink: 'GEI-0026',  lang: 'fr', panel: true,  note: 'French; EN default + FR toggle; CNES notice' },
  { id: 'italy-it',   gislink: 'ITA-0408',  lang: 'it', panel: true,  note: 'Italian; AM attribution note' },
  { id: 'chile-es',   gislink: 'CL-0131',   lang: 'es', panel: true,  note: 'Spanish — single paragraph, the sweep case' },
  { id: 'uk-dup',     gislink: 'UK-0117',   lang: null, panel: true,  note: 'was suppressed (body===summary); panel now present' },
  { id: 'wargov-dup', gislink: 'WGV-0165',  lang: null, panel: true,  note: 'same, war.gov PD side' },
  { id: 'bb-derived', gislink: 'BB-00121',  lang: null, panel: true,  note: 'metadata-derived body (D-074) — sealed and opens; no empty panels remain' },
  { id: 'monster',    gislink: 'WGV-0010',  lang: null, panel: true,  note: '2,827 paragraphs — CAP + sweep ceiling' },
].filter(r => !ONLY || r.id === ONLY);

const findings = [];
const fail = (id, detail) => { findings.push({ id, detail }); console.log(`  FAIL  ${id} — ${detail}`); };
const pass = (id, detail = '') => console.log(`  ok    ${id}${detail ? ' — ' + detail : ''}`);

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

// Body text travels ONLY through the single-record RPC (2026-07-24-001 lockdown).
// The legacy direct-column pattern stays as a canary: if client code ever regresses
// to selecting body_long off uap_records, the no-body-before-click assertions
// must still see it.
const isBodyRequest = (url) => /rpc\/get_record_body/.test(url) ||
  (/uap_records/.test(url) && /body_long(?!_source|_as_of|_lang)/.test(decodeURIComponent(url)));

function wikiFrame(page) {
  return page.frames().find(f => /vegavaultwiki/.test(f.url())) || null;
}

// The panel lives in the iframe; everything below reads it there. This is a
// STRING expression handed to evaluate() — not a function, or evaluate returns
// the source text of the template instead of the object it describes.
const PANEL = `(() => {
  const p = document.querySelector('.vv-card-doc');
  if (!p) return null;
  const cue = p.querySelector('.vv-doc-cue');
  const cs = cue ? getComputedStyle(cue, '::before') : null;
  return {
    state: p.getAttribute('data-state'),
    open: p.hasAttribute('open'),
    gislink: p.getAttribute('data-gislink'),
    origLang: p.getAttribute('data-orig-lang'),
    langBtns: Array.from(p.querySelectorAll('.vv-doc-langbtn')).map(b => b.getAttribute('data-lang')),
    activeLang: (p.querySelector('.vv-doc-langbtn.is-active') || {}).dataset ? p.querySelector('.vv-doc-langbtn.is-active').getAttribute('data-lang') : null,
    cueBefore: cs ? cs.content : null,
    paras: p.querySelectorAll('.vv-doc-scroll p').length,
    // the truncation note is also a <p> in the scroller, so the CAP assertion
    // has to count the TEXT paragraphs or it reads 401 on a correctly-capped body
    textParas: p.querySelectorAll('.vv-doc-scroll .vv-doc-text p').length,
    truncNote: /truncated for display/i.test((p.querySelector('.vv-doc-scroll') || {}).textContent || ''),
    textLen: (p.querySelector('.vv-doc-scroll') || {}).textContent ? p.querySelector('.vv-doc-scroll').textContent.length : 0,
    scrollText: (p.querySelector('.vv-doc-scroll') || {}).textContent || '',
    notes: p.querySelectorAll('.vv-doc-notes .vv-card-doc-note').length,
    notesText: (p.querySelector('.vv-doc-notes') || {}).textContent || '',
    enTitle: (p.querySelector('.vv-doc-langbtn[data-lang="en"]') || {}).title || '',
    summaryHidden: (() => { const c = p.closest('.vv-card'); const s = c && c.querySelector('.vv-card-summary'); return s ? s.hidden : null; })(),
    revealing: p.classList.contains('is-revealing'),
    // Card-level facts, read from the same card the panel belongs to.
    card: (() => {
      const c = p.closest('.vv-card'); if (!c) return null;
      const eid = c.querySelector('.vv-card-eid');
      const tile = c.querySelector('.vv-card-file');
      const head = c.querySelector('.vv-card-head');
      const files = head && head.querySelector('.vv-card-files');
      const grid = head && head.querySelector('.vv-card-grid');
      return {
        caseText: eid ? eid.textContent.trim() : null,
        caseHref: eid ? eid.getAttribute('href') : null,
        tileHref: tile ? tile.getAttribute('href') : null,
        tileTitle: tile ? tile.getAttribute('title') : null,
        tileFavicons: c.querySelectorAll('.vv-tile-fav').length,
        tiles: c.querySelectorAll('.vv-card-file').length,
        tilesFirst: !!(head && head.firstElementChild && head.firstElementChild.classList.contains('vv-card-files')),
        filesH: files ? Math.round(files.getBoundingClientRect().height) : 0,
        gridH: grid ? Math.round(grid.getBoundingClientRect().height) : 0,
        clippedCaps: [...c.querySelectorAll('.vv-card-file-cap')].filter(x => x.scrollWidth > x.clientWidth + 1).length,
        agencyIsSourceLink: !!c.querySelector('.vv-card-source[href]'),
        agencyTitleLen: (c.querySelector('.vv-card-source') || {}).title ? c.querySelector('.vv-card-source').title.length : 0,
      };
    })(),
  };
})()`;

async function gotoCard(page, gislink) {
  await page.evaluate(g => { window.location.hash = 'flyto-record:' + g; }, gislink);
  // card materializes after a Supabase round trip + the flight
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(250);
    const f = wikiFrame(page);
    if (!f) continue;
    const p = await f.evaluate(PANEL).catch(() => null);
    if (p && p.gislink === gislink) return p;
  }
  return null;
}

async function run() {
  await ensureServer();
  const browser = await chromium.launch({ channel: 'msedge', headless: !HEADED });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));

  const bodyReqs = [];
  page.on('request', r => { if (isBodyRequest(r.url())) bodyReqs.push({ url: r.url(), t: Date.now() }); });

  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(9000); // globe boot + wiki iframe

  console.log('\n[verify:render] SOURCE-TEXT PANEL MATRIX\n');

  for (const row of MATRIX) {
    console.log(`\n— ${row.id}  (${row.gislink})  ${row.note}`);
    const before = bodyReqs.length;

    const p = await gotoCard(page, row.gislink);
    if (!p) { fail(`${row.id}/card`, 'card never materialized'); continue; }

    // 1. the panel exists at all — "every card gets the panel"
    if (!row.panel) { pass(`${row.id}/panel`, 'not expected'); }
    else pass(`${row.id}/panel`, `state=${p.state}`);

    // 2. sealed (or inert) on arrival — never pre-opened
    const wantState = row.empty ? 'empty' : 'sealed';
    if (p.state !== wantState) fail(`${row.id}/sealed`, `expected data-state="${wantState}", got "${p.state}"`);
    else pass(`${row.id}/sealed`);
    if (p.open) fail(`${row.id}/closed`, 'panel arrived already open');

    // 3. THE assertion: no source text on the wire before the click
    if (bodyReqs.length > before) fail(`${row.id}/no-body-before-click`, `${bodyReqs.length - before} body request(s) fired without a click`);
    else pass(`${row.id}/no-body-before-click`);

    // 3b. CARD LAYOUT (D-042). Every record card must be citable and must not let
    //     its tile shelf tower over the fields beside it.
    const c = p.card;
    if (!c) fail(`${row.id}/card-shape`, 'no .vv-card around the panel');
    else {
      // "there should be a CASE field ... on every card" — 75 war.gov records and
      // all 252 Chile ones had none before D-042.
      if (!c.caseText) fail(`${row.id}/case-field`, 'no Case row on this card');
      else pass(`${row.id}/case-field`, c.caseText);
      // Case cites the page ABOUT the record; the tile opens the asset.
      if (!c.caseHref) fail(`${row.id}/case-link`, `Case "${c.caseText}" links nowhere`);
      else pass(`${row.id}/case-link`);
      // Agency row must still be the source link carrying the provenance tooltip —
      // that title is the CNES/OGL delivery D-041 depends on.
      if (!c.agencyIsSourceLink) fail(`${row.id}/agency-link`, 'Agency row is not a source link');
      else if (c.agencyTitleLen < 40) fail(`${row.id}/agency-tooltip`, `provenance tooltip is only ${c.agencyTitleLen} chars`);
      else pass(`${row.id}/agency-link`, `tooltip ${c.agencyTitleLen} chars`);
      // Tiles left, favicon on every one, tooltip is the destination URL.
      if (!c.tilesFirst) fail(`${row.id}/tiles-left`, 'tiles are not the first child of .vv-card-head');
      else pass(`${row.id}/tiles-left`, `${c.tiles} tile(s)`);
      if (c.tiles && c.tileFavicons !== c.tiles) fail(`${row.id}/tile-favicons`, `${c.tileFavicons}/${c.tiles} tiles have a favicon`);
      else pass(`${row.id}/tile-favicons`);
      if (c.tiles && c.tileTitle !== c.tileHref) fail(`${row.id}/tile-tooltip`, `tooltip is not the URL: "${c.tileTitle}"`);
      else pass(`${row.id}/tile-tooltip`);
      // The whole point of the resize: the shelf must not run longer than the fields.
      if (c.filesH > c.gridH + 8) fail(`${row.id}/tiles-fit`, `tile shelf ${c.filesH}px vs ${c.gridH}px grid`);
      else pass(`${row.id}/tiles-fit`, `${c.filesH}px <= ${c.gridH}px`);
      if (c.clippedCaps) fail(`${row.id}/caption-clip`, `${c.clippedCaps} caption(s) clipped`);
      else pass(`${row.id}/caption-clip`);
    }

    // 4. language control reflects the record, not a hardcoded list
    if (row.lang) {
      const want = ['en', row.lang];
      if (JSON.stringify(p.langBtns) !== JSON.stringify(want)) fail(`${row.id}/langbar`, `expected ${JSON.stringify(want)}, got ${JSON.stringify(p.langBtns)}`);
      else pass(`${row.id}/langbar`, p.langBtns.join('/'));
    } else if (p.langBtns.length) {
      fail(`${row.id}/langbar`, `English-origin record showed ${JSON.stringify(p.langBtns)}`);
    } else pass(`${row.id}/langbar`, 'none, correct');

    const f = wikiFrame(page);

    if (row.empty) {
      // inert: clicking must not open it and must not hit the network
      await f.click('.vv-card-doc > summary').catch(() => {});
      await page.waitForTimeout(600);
      const q = await f.evaluate(PANEL);
      if (q.open || q.state !== 'empty') fail(`${row.id}/inert`, `opened: state=${q.state} open=${q.open}`);
      else pass(`${row.id}/inert`);
      if (bodyReqs.length > before) fail(`${row.id}/inert-no-fetch`, 'empty panel still fetched a body');
      else pass(`${row.id}/inert-no-fetch`);
      continue;
    }

    // 5. click → rendering → open
    await f.click('.vv-card-doc > summary');
    await page.waitForTimeout(150);
    const mid = await f.evaluate(PANEL);
    if (mid.state !== 'rendering' && mid.state !== 'open') fail(`${row.id}/rendering`, `state=${mid.state}`);
    else pass(`${row.id}/rendering`, mid.state);

    let out = null;
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(250);
      out = await f.evaluate(PANEL);
      if (out.state === 'open' || out.state === 'failed') break;
    }
    if (!out || out.state !== 'open') { fail(`${row.id}/open`, `ended in state=${out && out.state}`); continue; }
    pass(`${row.id}/open`);

    // 6. the fetch happened, exactly once, on the click
    const fired = bodyReqs.length - before;
    if (fired !== 1) fail(`${row.id}/one-fetch`, `${fired} body requests (expected 1)`);
    else pass(`${row.id}/one-fetch`);

    // 7. there is actually text
    if (out.textLen < 10) fail(`${row.id}/text`, `only ${out.textLen} chars rendered`);
    else pass(`${row.id}/text`, `${out.paras} para / ${out.textLen} chars`);

    // 7b. THE PANEL IS THE SOURCE'S WORDS, NOT OURS. Italy carried a trailing
    //     "VegaVault gloss (English, ours):" paragraph and GEIPAN a
    //     "Classification (VegaVault note):" line — both duplicating what the card
    //     body already said, both stripped from Supabase 2026-07-20. If either
    //     comes back, an ingest re-added our prose to a panel labelled source text.
    if (/VegaVault/i.test(out.scrollText)) fail(`${row.id}/no-vv-prose`, 'VegaVault-authored text is inside the source-text panel');
    else pass(`${row.id}/no-vv-prose`);

    // 8. CAP holds on the monster, and it SAYS it truncated. A body silently cut
    //    from 2,827 paragraphs to 400 with no note is the archive lying by omission.
    if (row.id === 'monster') {
      if (out.textParas > 400) fail(`${row.id}/cap`, `${out.textParas} text paragraphs escaped BODY_CAP`);
      else pass(`${row.id}/cap`, `${out.textParas} <= 400`);
      if (!out.truncNote) fail(`${row.id}/trunc-note`, 'truncated without saying so');
      else pass(`${row.id}/trunc-note`);
    }

    // 9. the 534 duplicate-summary records hide the now-redundant paragraph
    if (row.id === 'uk-dup' || row.id === 'wargov-dup') {
      if (out.summaryHidden !== true) fail(`${row.id}/dedupe`, `summary paragraph still visible (hidden=${out.summaryHidden})`);
      else pass(`${row.id}/dedupe`);
    }

    // 10. D-032 derivative marking. It lives on the EN button's tooltip, not as a
    //     paragraph in the panel (D-023: dense, not apologetic). It must still
    //     EXIST somewhere — English that does not say it is ours is the one thing
    //     D-032 actually forbids. Asserted on the sealed panel too, since the
    //     tooltip is readable before anyone renders anything.
    if (row.lang) {
      if (!/translation by VegaVault/i.test(out.enTitle)) fail(`${row.id}/d032-marking`, `EN tooltip does not mark the derivative: "${out.enTitle}"`);
      else pass(`${row.id}/d032-marking`);
      // and the panel must NOT have gone back to explaining it in prose
      if (/translation by VegaVault/i.test(out.notesText)) fail(`${row.id}/no-prose-caveat`, 'the derivative sentence is back in the panel body');
      else pass(`${row.id}/no-prose-caveat`);
    }
    // GEIPAN keeps the CNES notice verbatim
    if (row.id === 'geipan-fr') {
      if (!/CNES/.test(out.notesText)) fail(`${row.id}/cnes`, 'CNES notice missing from the panel');
      else pass(`${row.id}/cnes`);
    }

    // 11. second render is instant and does not refetch
    const beforeReopen = bodyReqs.length;
    await f.click('.vv-card-doc > summary');   // collapse
    await page.waitForTimeout(200);
    await f.click('.vv-card-doc > summary');   // reopen
    await page.waitForTimeout(400);
    if (bodyReqs.length > beforeReopen) fail(`${row.id}/no-refetch`, 'reopening refetched the body');
    else pass(`${row.id}/no-refetch`);
  }

  // 12. reseal: render a card, go elsewhere, come back — it must be sealed again
  console.log('\n— reseal');
  await gotoCard(page, 'GEI-0026');
  let f = wikiFrame(page);
  await f.click('.vv-card-doc > summary');
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(250); const q = await f.evaluate(PANEL); if (q.state === 'open') break; }
  await gotoCard(page, 'ITA-0408');
  const back = await gotoCard(page, 'GEI-0026');
  if (!back) fail('reseal/return', 'card did not come back');
  else if (back.state !== 'sealed') fail('reseal', `returned in state="${back.state}" with ${back.paras} paragraphs still rendered`);
  else pass('reseal', 'sealed again on return');

  // 12b. REGION CARDS CARRY NEITHER (Troy, 2026-07-20). They are a different body
  //      path — a stats dashboard plus the reports table — and have never had a
  //      source-text panel or a Case row. Asserted so that stays true: cardBody()
  //      is shared by records and institutions, and it would be easy to wire the
  //      region path into it by accident.
  console.log('\n— region cards');
  for (const geo of ['GEO-US', 'GEO-OW-EO', 'GEO-WORLD']) {
    await page.evaluate(g => { window.location.hash = 'flyto-record:' + g; }, geo);
    await page.waitForTimeout(4500);
    const rf = wikiFrame(page);
    const bad = await rf.evaluate(() => [...document.querySelectorAll('.tc-tiddler-frame')]
      .filter(fr => /Region/i.test(fr.getAttribute('data-tags') || ''))
      .map(fr => ({
        t: fr.getAttribute('data-tiddler-title'),
        panels: fr.querySelectorAll('.vv-card-doc').length,
        cases: [...fr.querySelectorAll('.vv-card-grid dt')].filter(d => /case/i.test(d.textContent)).length,
      }))
      .filter(x => x.panels || x.cases));
    if (bad.length) fail(`region/${geo}`, `region card grew a panel or Case row: ${JSON.stringify(bad)}`);
    else pass(`region/${geo}`, 'no panel, no Case row');
  }

  // 12c. INSTITUTIONS CARRY NO SOURCE-TEXT PANEL (D-024 — they are business
  //      listings, not reproduced records). They DO go through cardBody(), so
  //      unlike region cards the guard is a real `if (n.src === 'institution')`
  //      branch; the sealed-panel work briefly regressed this into an inert
  //      "NO SOURCE TEXT ON FILE" panel on every institution. Assert it stays gone.
  console.log('\n— institution card');
  await page.evaluate(() => { window.location.hash = 'flyto-record:INST-0015'; });
  await page.waitForTimeout(4500);
  const instPanels = await wikiFrame(page).evaluate(() => {
    const fr = [...document.querySelectorAll('.tc-tiddler-frame')]
      .find(f => /Institution/i.test(f.getAttribute('data-tags') || ''));
    return fr ? fr.querySelectorAll('.vv-card-doc').length : -1;
  });
  if (instPanels === -1) fail('institution/found', 'institution card never materialized');
  else if (instPanels > 0) fail('institution/no-panel', `institution card has ${instPanels} source-text panel(s)`);
  else pass('institution/no-panel');

  // 13. nothing threw, anywhere
  if (errors.length) fail('pageerrors', `${errors.length}: ` + errors.slice(0, 4).join(' | '));
  else pass('pageerrors', 'none');

  await browser.close();

  console.log('\n' + '='.repeat(64));
  if (findings.length) {
    console.log(`FINDINGS: ${findings.length}`);
    findings.forEach(x => console.log(`  - ${x.id}: ${x.detail}`));
    process.exit(1);
  }
  console.log('CLEAN — every panel sealed on arrival, no source text on the wire before a click.');
  process.exit(0);
}

run().catch(e => { console.error(e); process.exit(2); });
