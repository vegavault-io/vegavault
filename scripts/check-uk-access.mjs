#!/usr/bin/env node
// Which UK (TNA Discovery) records are viewable by an ANONYMOUS visitor?
// ----------------------------------------------------------------------------
// A UK tile links straight out to discovery.nationalarchives.gov.uk. Some of
// those records are CLOSED: the page answers "Restricted — You are not permitted
// to view this content." Our card had no way to know, so it sent readers to a
// dead end that looked like our bug (Troy, 2026-07-21: "loads a blank white page
// and then says max challenge attempts exceeded").
//
// MUST BE A REAL BROWSER. Discovery answers plain fetch() with HTTP 202 and a
// tiny JS bot-challenge stub carrying no <title> at all — so a fetch-based sweep
// classifies EVERY record as "open" and is worthless. Measured 2026-07-21: the
// known-restricted C10130119 came back "open" via fetch and "Restricted - The
// National Archives" via Playwright. That challenge is also the origin of the
// "max challenge attempts exceeded" page: the browser runs it and sometimes
// loses. Only an engine that executes the challenge sees the truth.
//
// THE CLASSIFIER FAILS CLOSED. A page whose title never resolves is 'error',
// never 'open'. Two earlier versions of this sweep reported "0 restricted" from
// 429 stubs and 202 challenge stubs respectively; both were silent false
// negatives, which is the worst possible outcome for a data-quality survey.
//
// ANONYMOUS is the right test, not signed-in: our visitors have no TNA account,
// and TNA's free sign-in grants ACCESS for private study/research/education —
// it is not a republication licence and it is not something we can hand a reader.
//
// TNA EXPLICITLY WELCOMES THIS SWEEP. Their policy on use of website and
// catalogue data: "We welcome anyone searching our website and our catalogue,
// archiving the website or indexing it for search engines, and we encourage the
// downloading of data for re-use." Conditions are 3,000 requests per 5 minutes
// and a user agent identifying us with contact details. Both honoured below;
// do not raise CONCURRENCY without re-reading that policy.
//
//   node scripts/check-uk-access.mjs             # full sweep (~10 min)
//   node scripts/check-uk-access.mjs --limit=12  # smoke test
//
// Writes dataSets/sources/uk-tna/access.json → { id: 'open'|'restricted'|'error' }.

import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright-core';

const ARGV = process.argv.slice(2);
const LIMIT = Number((ARGV.find(a => a.startsWith('--limit=')) || '').split('=')[1]) || 0;

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ' +
           'Chrome/131.0.0.0 Safari/537.36 VegaVaultBot/1.0 (+https://vegavault.io; team@vegavault.io)';
const CONCURRENCY = 3;    // ~1.2 req/s aggregate — far inside 3,000 per 5 min
const GAP_MS = 700;

const SRC = 'dataSets/sources/uk-tna/records.json';
const OUT = 'dataSets/sources/uk-tna/access.json';

const rows = JSON.parse(fs.readFileSync(SRC, 'utf8')).records.filter(r => r.id);
const work = LIMIT ? rows.slice(0, LIMIT) : rows;
console.log(`Checking ${work.length} TNA records anonymously in a real browser (${CONCURRENCY} contexts)…\n`);

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const result = {};
const counts = { open: 0, restricted: 0, error: 0 };
let i = 0, done = 0;

async function classify(page, id) {
  await page.goto('https://discovery.nationalarchives.gov.uk/details/r/' + id,
    { waitUntil: 'domcontentloaded', timeout: 45000 });
  // Wait for the bot-challenge to hand over to the real document: a resolved
  // page always has a non-empty <title>. Fail closed if it never arrives.
  try {
    await page.waitForFunction(() => document.title && document.title.trim().length > 0,
      null, { timeout: 20000 });
  } catch { return 'error'; }
  const title = await page.title();
  if (/^Restricted/i.test(title.trim())) return 'restricted';
  const denied = await page.evaluate(() =>
    /not permitted to view this content/i.test(document.body ? document.body.innerText : ''));
  return denied ? 'restricted' : 'open';
}

async function worker(n) {
  const ctx = await browser.newContext({ userAgent: UA });
  const page = await ctx.newPage();
  // Images/fonts/css are irrelevant to the verdict and are most of the bytes —
  // skipping them is lighter on TNA as well as faster for us.
  await page.route('**/*', r =>
    ['image', 'font', 'stylesheet', 'media'].includes(r.request().resourceType()) ? r.abort() : r.continue());
  while (i < work.length) {
    const r = work[i++];
    try { result[r.id] = await classify(page, r.id); }
    catch { result[r.id] = 'error'; }
    counts[result[r.id]]++;
    if (++done % 25 === 0) {
      console.log(`  … ${done}/${work.length}  restricted=${counts.restricted} error=${counts.error}`);
      fs.writeFileSync(OUT, JSON.stringify(result));   // checkpoint; sweep is long
    }
    await new Promise(res => setTimeout(res, GAP_MS));
  }
  await ctx.close();
}

await Promise.all(Array.from({ length: CONCURRENCY }, (_, n) => worker(n)));
await browser.close();

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(result));

console.log(`\nopen        ${counts.open}`);
console.log(`RESTRICTED  ${counts.restricted}`);
console.log(`errors      ${counts.error}`);
console.log(`\nwrote ${OUT}`);
if (counts.error > work.length * 0.02) {
  console.log('WARNING: >2% errors — the restricted count is provisional, re-run the errors.');
}
