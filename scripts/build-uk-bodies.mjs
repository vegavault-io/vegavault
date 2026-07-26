#!/usr/bin/env node
// build-uk-bodies.mjs — transcribe TNA (UK) record page images into the
// uk-bodies.json card-body pack. TEXT is the only durable output.
// ----------------------------------------------------------------------------
// WHY. 657 harvested UK records ship with only their one-sentence OGL
// catalogue description as body text, while Blue Book and Canada cards carry
// full transcriptions. TNA's terms, verbatim: "written content from a Crown
// copyright public record may be published by transcription, without charge"
// (OGL). Publishing the IMAGES is chargeable — so page images are TRANSIENT
// INPUT here: fetched to scratch, read once, deleted in a finally block.
// Nothing this script writes durably is media.
//
// RELATIONSHIP TO fetch-uk-images.mjs. That script owns the image mirror (the
// private uk-tna bucket, the uk_page_images table, uk-image-map.json). THIS
// script never touches Storage or Supabase at all — the pack it writes reaches
// the DB through the existing scripts/push-card-bodies.mjs UK loop, inside the
// D-031 grant window. The TNA mechanics are COPIED from fetch-uk-images.mjs
// rather than imported, because that file executes its whole run at module top
// level — importing it would start a fetch run. Copied verbatim: the flag
// parser, paced() request serialization (--gap 1100 ms, well under TNA's
// welcomed 3,000 req/5 min), tnaGet(), isDigitised(), enumeratePages()
// (SHARING the same raw/image-index cache so an 8.5 MB enumeration is never
// re-downloaded by either script), the identifying UA, the headed-msedge
// persistent profile (headless is bot-challenged), the warm-up title
// assertion, and the scratch-outside-the-repo guards. If TNA tightens
// something, fix it in both files.
//
// HOW TRANSCRIPTION HAPPENS. Same convention as the Canada pack (CHANGELOG
// 2026-07-17): a tiered Claude vision read per page, tagged r = reader tier
// (fable/sonnet/haiku) so weak tiers can be progressively re-read later. This
// script drives the haiku/sonnet tiers through the Messages API with
// ANTHROPIC_API_KEY from the environment — env-only, exactly like
// SUPABASE_SERVICE_KEY in the image fetcher; it never lives in the repo.
// Fable-tier entries come from supervised in-session reads merged into the
// same per-page checkpoints; this script skips any page a higher pass already
// transcribed. House rules ride in the prompt: transcribe-don't-summarize,
// [illegible]/[redacted]/[signed]/[stamp: …]/[struck: …] annotations, and the
// all-over "The National Archives" watermark is never transcribed.
//
// RESUMABLE PER RECORD AND PER PAGE. A 416-page file WILL be interrupted.
// Every transcribed page is flushed immediately to
// dataSets/sources/uk-tna/raw/page-texts/<iaid>.json (under raw/ => gitignored
// cache, same placement as the enumeration index); a re-run resumes at the
// first missing page. The pack entry is re-assembled from the checkpoint after
// every run, so a partial file still yields an honest body ending in
// "[N additional pages held at The National Archives]".
//
// COST CONTROL. --max-pages (default 24) caps pages per record;
// --budget-pages (default 200) caps LLM page-reads per run so a sweep cannot
// silently become a 400-page TNA session. Raising --max-pages later RESUMES a
// record rather than redoing it.
//
// ATTRIBUTION. TNA require the source identified and Crown copyright
// acknowledged; every body carries a footer naming the piece reference, TNA
// Kew, Crown copyright, and the OGL v3.0 statement. body_long_source stays
// 'source-text-ogl' (vocabulary of migration 012).
//
// COMMIT POSTURE. By the .gitignore convention PD/OGL packs are committed
// (bluebook, canada ≤1975) — uk-bodies.json follows that and will commit by
// default. Caveat flagged for the owner: third-party letters inside MoD files
// ride the COMPLIANCE §0.5 / D-030 posture; if that call changes, add the pack
// to .gitignore and it becomes DB-only like the reserved packs.
//
//   node scripts/build-uk-bodies.mjs --dry-run --only=UK-0117 --max-pages=2
//   ANTHROPIC_API_KEY=… node scripts/build-uk-bodies.mjs --only=UK-0117 --max-pages=24
//   ANTHROPIC_API_KEY=… node scripts/build-uk-bodies.mjs --limit=20 --budget-pages=100
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmSync } from 'fs';
import { join, dirname, resolve, sep } from 'path';
import { fileURLToPath } from 'url';
import os from 'os';
import { chromium } from 'playwright-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const ARGV = process.argv.slice(2);
const flag = (n, d = '') => {
  const m = ARGV.find((a) => a.startsWith(`--${n}=`));
  return m === undefined ? d : m.slice(n.length + 3);
};
const DRY = ARGV.includes('--dry-run');
const LIMIT = Number(flag('limit', 0)) || 0;
const ONLY = flag('only', '').trim();
const MAX_PAGES = Number(flag('max-pages', 24)) || 24;
const GAP_MS = Number(flag('gap', 1100)) || 1100;
const BUDGET_PAGES = Number(flag('budget-pages', 200)) || 200;
const READER = flag('reader', 'haiku').trim();
const ASSEMBLE_ONLY = ARGV.includes('--assemble-only');
const SCRATCH = resolve(flag('scratch', join(os.tmpdir(), 'vegavault-uk-tna')));
const PROFILE = resolve(flag('profile', process.env.TNA_PROFILE || join(SCRATCH, 'tna-profile')));
// Distinct from fetch-uk-images' 'pages' subdir so the two scripts' finally
// blocks can never delete each other's in-flight bytes.
const IMG_SCRATCH = join(SCRATCH, 'body-pages');

const DISCOVERY = 'https://discovery.nationalarchives.gov.uk';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ' +
           'Chrome/131.0.0.0 Safari/537.36 VegaVaultBot/1.0 (+https://vegavault.io; team@vegavault.io)';

const SRC = join(ROOT, 'dataSets', 'sources', 'uk-tna', 'records.json');
const CROSSWALK = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'uk-tna.json');
// READ-ONLY digitised hint — that file belongs to fetch-uk-images.mjs.
const IMAGE_MAP = join(ROOT, 'dataSets', 'uap', 'uk-image-map.json');
// Shared with fetch-uk-images.mjs: one enumeration download serves both.
const INDEX_DIR = join(ROOT, 'dataSets', 'sources', 'uk-tna', 'raw', 'image-index');
// Per-page transcription checkpoints (text only). raw/ => gitignored cache;
// the durable artifact is the pack, which preserves the work in git.
const TEXT_DIR = join(ROOT, 'dataSets', 'sources', 'uk-tna', 'raw', 'page-texts');
const PACK_OUT = join(ROOT, 'dataSets', 'uap', 'card-bodies', 'uk-bodies.json');

const TODAY = new Date().toISOString().slice(0, 10);

// Reader tiers, per the Canada convention. fable is deliberately absent: that
// tier is a supervised in-session pass writing into the same checkpoints, not
// an API model this script drives.
const MODELS = {
  haiku: { id: 'claude-haiku-4-5' },
  // Sonnet 5 runs ADAPTIVE thinking when the field is omitted — pure token
  // spend on a literal read, so it is explicitly disabled here.
  sonnet: { id: 'claude-sonnet-5', thinking: { type: 'disabled' } },
};
const TIER_RANK = { haiku: 0, sonnet: 1, fable: 2 };

const SYSTEM_PROMPT =
  'You transcribe scanned pages of UK Ministry of Defence UFO files held at The National Archives. ' +
  'Produce a faithful transcription of the page — never a summary or paraphrase.\n' +
  'Rules:\n' +
  '- Transcribe every word: letterheads, reference numbers, dates, addressees, subject lines, tables, marginal notes.\n' +
  '- Preserve reading order; keep line breaks where they carry meaning (headers, forms, tables, lists).\n' +
  '- [illegible] for text you cannot read; [redacted] for blacked/whited-out passages.\n' +
  '- [signed] for signatures; [stamp: ...] for stamps; [struck: ...] for struck-through text; ' +
  '[handwritten: ...] only for handwritten annotations set apart from the typed text.\n' +
  "- The page carries a repeated 'The National Archives' watermark; it is not part of the record — never transcribe it.\n" +
  '- If the page is blank (or watermark-only), output exactly: [blank page]\n' +
  '- Do not translate. Output ONLY the transcription — no preamble, no commentary, no code fences.';

const nap = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- guards ----
if (!MODELS[READER]) {
  console.error(`--reader must be one of: ${Object.keys(MODELS).join(', ')} (fable-tier reads are in-session, not API).`);
  process.exit(1);
}
// The key is demanded at the first actual API read, not at startup: a run whose
// pages are all already checkpointed (the fable workflow — supervised in-session
// reads merged into raw/page-texts) has no API work, and it must be able to
// assemble + sync the pack without a key. Refusing keyless runs up front made
// the fable path impossible, which is the path the Blue Book 320 were made by.
if (!DRY && !process.env.ANTHROPIC_API_KEY) {
  console.log('[uk-bodies] no ANTHROPIC_API_KEY — assemble-only: checkpointed pages sync to the pack; any page needing an API read will fail loudly.');
}
// A stray scratch path inside the repo would put JPEGs under git. Cheap assert.
// Case-INsensitive: Windows paths compare equal regardless of case, so a
// differently-cased --scratch inside the repo walked straight past the old
// case-sensitive startsWith (review minor, both scripts).
if (SCRATCH.toLowerCase() === ROOT.toLowerCase() || SCRATCH.toLowerCase().startsWith((ROOT + sep).toLowerCase())) {
  console.error(`--scratch must be OUTSIDE the repo (got ${SCRATCH}). Images are never written into git.`);
  process.exit(1);
}
if (PROFILE === IMG_SCRATCH || PROFILE.startsWith(IMG_SCRATCH + sep)) {
  console.error('--profile must not live under the page scratch dir; it is deleted on exit.');
  process.exit(1);
}

// ----------------------------------------------------------------- work -----
const harvest = JSON.parse(readFileSync(SRC, 'utf8'));
const crosswalk = JSON.parse(readFileSync(CROSSWALK, 'utf8'));
// Same shipping gate as fetch-uk-images.mjs / build-uk-data.mjs: closed
// records have no card. The 4 marquee cases are not in this join at all
// (their sourceRecordIds are uk-marquee-N, never a TNA iaid), so their
// project-gloss bodies cannot be touched by this pack.
let work = harvest.records
  .filter((r) => r.id && r.closureStatus === 'O' && crosswalk[r.id])
  .map((r) => ({ iaid: r.id, gislink: crosswalk[r.id], reference: r.reference, title: r.title }));
if (ONLY) work = work.filter((r) => r.iaid === ONLY || r.gislink === ONLY);
if (!work.length) { console.error(ONLY ? `No shipped record matches --only=${ONLY}` : 'No work.'); process.exit(1); }
if (LIMIT) work = work.slice(0, LIMIT);

const imageMap = existsSync(IMAGE_MAP) ? JSON.parse(readFileSync(IMAGE_MAP, 'utf8')) : { records: {} };
const pack = existsSync(PACK_OUT) ? JSON.parse(readFileSync(PACK_OUT, 'utf8')) : { _meta: {}, bodies: {} };
pack.bodies ||= {};

console.log(`[uk-bodies] ${work.length} record(s); max ${MAX_PAGES} pages each; budget ${BUDGET_PAGES} page-reads; ` +
            `gap ${GAP_MS}ms; reader ${READER} (${MODELS[READER].id})${DRY ? '  [DRY RUN]' : ''}`);
console.log(`[uk-bodies] pack ${PACK_OUT}`);

// ------------------------------------------------------------------ tna -----
// Copied from fetch-uk-images.mjs (see header for why not imported).
let lastReq = 0;
async function paced(fn) {
  const wait = GAP_MS - (Date.now() - lastReq);
  if (wait > 0) await nap(wait);
  try { return await fn(); } finally { lastReq = Date.now(); }
}

// Lazy: the browser only launches when a request must actually reach TNA. A
// run whose enumerations are all cached (and pages already transcribed, or a
// dry run) never opens a window.
let ctx = null;
async function ensureBrowser(iaid) {
  if (ctx) return;
  mkdirSync(SCRATCH, { recursive: true });
  ctx = await chromium.launchPersistentContext(PROFILE, {
    channel: 'msedge', headless: false, userAgent: UA, viewport: { width: 1280, height: 900 },
  });
  // One navigation to warm/prove the profile: a resolved details page has a
  // non-empty <title>; a bot-challenge stub has none. Fail loudly here rather
  // than misreading challenge HTML as a record for the next hour.
  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(`${DISCOVERY}/details/r/${iaid}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  let title = '';
  try {
    await page.waitForFunction(() => document.title && document.title.trim().length > 0, null, { timeout: 30000 });
    title = (await page.title()).trim();
  } catch { /* handled below */ }
  if (!title) throw new Error('TNA never resolved a page title — bot challenge unsolved; is the browser really headed?');
  console.log(`[uk-bodies] profile ok — "${title.slice(0, 80)}"`);
  lastReq = Date.now();
}

const tnaGet = (url, headers = {}) => paced(() =>
  ctx.request.get(url, { headers: { 'User-Agent': UA, Referer: DISCOVERY + '/', ...headers }, timeout: 120000 }));

async function isDigitised(iaid) {
  try {
    const r = await tnaGet(`${DISCOVERY}/API/records/v1/details/${iaid}`, { Accept: 'application/json' });
    if (!r.ok()) return null;                       // unknown -> caller proceeds
    const j = await r.json();
    return typeof j.digitised === 'boolean' ? j.digitised : null;
  } catch { return null; }
}

// The Angular viewer's own endpoint: a flat array in page order, each entry
// carrying a ready-made imageUrl. 8.5 MB for a 416-page file (inlined base64
// thumbnails), hence the on-disk cache — shared with fetch-uk-images.mjs.
async function enumeratePages(iaid) {
  const cached = join(INDEX_DIR, `${iaid}.json`);
  if (existsSync(cached)) return JSON.parse(readFileSync(cached, 'utf8')).pages;
  await ensureBrowser(iaid);
  const r = await tnaGet(`${DISCOVERY}/image/getthumbnail/${iaid}`, { Accept: 'application/json' });
  if (!r.ok()) throw new Error(`getthumbnail ${r.status()}`);
  const txt = await r.text();
  const pages = JSON.parse(txt).map((e) => ({ id: e.id, imageUrl: e.imageUrl }));
  // Cache EVEN IN DRY (review finding 2): the enumeration is index metadata, not
  // media, and skipping the write meant every repeated dry run re-downloaded the
  // same 8.5 MB from TNA — a "dry" sweep was a real headed TNA session each time.
  mkdirSync(INDEX_DIR, { recursive: true });
  writeFileSync(cached, JSON.stringify({ iaid, fetched: new Date().toISOString(), pages }));
  dryColdFetches++;
  console.log(`  enumerated ${pages.length} pages (${(txt.length / 1e6).toFixed(1)} MB of json)`);
  return pages;
}

// --------------------------------------------------------------- reader -----
async function transcribe(bytes, pageNo, pagesTotal, reference) {
  // The startup guard was relaxed for assemble-only runs; the hard stop lives
  // here, at the moment an API read is genuinely about to happen.
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('page needs an API read but ANTHROPIC_API_KEY is unset (assemble-only run reached untranscribed pages)');
  }
  const model = MODELS[READER];
  const body = {
    model: model.id,
    max_tokens: 8000,
    system: SYSTEM_PROMPT,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: bytes.toString('base64') } },
        { type: 'text', text: `Transcribe this page (page ${pageNo} of ${pagesTotal}, file ${reference}).` },
      ],
    }],
  };
  if (model.thinking) body.thinking = model.thinking;

  const BACKOFF = [2000, 8000, 20000];
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch (e) {
      if (attempt >= BACKOFF.length) throw e;
      await nap(BACKOFF[attempt]); continue;
    }
    if (res.status === 429 || res.status >= 500) {
      if (attempt >= BACKOFF.length) throw new Error(`api ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const ra = Number(res.headers.get('retry-after'));
      await nap(ra > 0 ? ra * 1000 : BACKOFF[attempt]); continue;
    }
    if (!res.ok) throw new Error(`api ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const msg = await res.json();
    if (msg.stop_reason === 'refusal') throw new Error('reader refused the page');
    let text = (msg.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    if (!text) throw new Error('reader returned no text');
    // Honest marker over silent loss; a re-read at a higher tier can replace it.
    if (msg.stop_reason === 'max_tokens') text += '\n[page transcription truncated]';
    return text;
  }
}

// ----------------------------------------------------------------- pack -----
// Body = pages in order with the Canada-style [page N] markers, an honest cap
// marker when the file has more pages than we transcribed, and the attribution
// footer TNA's transcription terms require (source identified, Crown copyright
// acknowledged, OGL statement).
function assemble(chk) {
  const nums = [];
  for (let n = 1; chk.pages[String(n)]; n++) nums.push(n);
  if (!nums.length) return null;
  let body = nums
    .map((n) => (n === 1 ? '' : `\n\n[page ${n}]\n`) + chk.pages[String(n)].text)
    .join('');
  const remaining = (chk.pagesTotal || nums.length) - nums.length;
  if (remaining > 0) body += `\n\n[${remaining} additional page${remaining === 1 ? '' : 's'} held at The National Archives]`;
  body += `\n\n—\nTranscribed from ${chk.reference}, The National Archives, Kew (Crown copyright). ` +
          'Contains public sector information licensed under the Open Government Licence v3.0.';
  const r = nums.reduce(
    (lo, n) => (TIER_RANK[chk.pages[String(n)].r] < TIER_RANK[lo] ? chk.pages[String(n)].r : lo),
    chk.pages['1'].r,
  );
  return { t: 'ogl', r, body };
}

function writePack() {
  pack._meta = {
    generated: TODAY,
    source: 'uk-tna',
    note: 'Faithful transcriptions of TNA Discovery page images. TNA terms: written content from a ' +
          'Crown copyright public record may be published by transcription, without charge (OGL); the ' +
          'images themselves are excluded from OGL and are never republished by this pipeline. ' +
          'r = reader tier (fable/sonnet/haiku); haiku-tier bodies are queued for progressive re-reads. ' +
          'Bodies carry [page N] markers and an OGL/Crown-copyright attribution footer.',
    tier: 'source-text-ogl',
    cases: Object.keys(pack.bodies).length,
  };
  writeFileSync(PACK_OUT, JSON.stringify(pack, null, 1));
}

// Re-assembles the entry from the checkpoint and writes the pack only when the
// result actually changed — keeps pack and checkpoints agreeing even after a
// crash between flushes, without churning the file on every skip.
function syncPack(rec, chk) {
  const entry = assemble(chk);
  if (!entry) return false;
  const prev = pack.bodies[rec.iaid];
  if (prev && prev.body === entry.body && prev.r === entry.r) return false;
  pack.bodies[rec.iaid] = entry;
  writePack();
  return true;
}

// ------------------------------------------------------------------ run -----
let transcribedPages = 0, skipped = 0, failed = 0, packUpdates = 0, budgetUsed = 0, stoppedForBudget = false, dryColdFetches = 0;

try {
  for (const rec of work) {
    if (stoppedForBudget) break;

    const chkPath = join(TEXT_DIR, `${rec.iaid}.json`);
    // --assemble-only: sync existing checkpoints into the pack and NOTHING else —
    // no browser, no TNA traffic, no API reads. This is the sweep's merge step's
    // companion; without it, an innocent-looking `--limit=657` assembly pass
    // probed TNA for the digitised status of every unchecked record — live
    // traffic from the one mode that should never produce any (it did, during a
    // declared backoff, and had to be killed).
    if (ASSEMBLE_ONLY) {
      if (!existsSync(chkPath)) { skipped++; continue; }
      const chk = JSON.parse(readFileSync(chkPath, 'utf8'));
      if (chk.pages && Object.keys(chk.pages).length && syncPack(rec, chk)) packUpdates++;
      else skipped++;
      continue;
    }

    const chk = existsSync(chkPath)
      ? JSON.parse(readFileSync(chkPath, 'utf8'))
      : { iaid: rec.iaid, gislink: rec.gislink, reference: rec.reference, pages: {} };
    chk.pages ||= {};
    if (chk.digitised === false) { skipped++; continue; }

    // Digitised gate, cheapest source first: own checkpoint -> the image
    // fetcher's map (read-only) -> one small records-API request.
    if (chk.digitised === undefined) {
      const hint = imageMap.records?.[rec.gislink]?.digitised;
      if (hint === false) {
        chk.digitised = false;
        if (!DRY) { mkdirSync(TEXT_DIR, { recursive: true }); writeFileSync(chkPath, JSON.stringify(chk, null, 1)); }
        skipped++; continue;
      }
      if (hint === true) chk.digitised = true;
    }
    if (chk.digitised === undefined) {
      await ensureBrowser(rec.iaid);
      const dig = await isDigitised(rec.iaid);
      if (dig === false) {
        console.log(`[${rec.gislink}] ${rec.reference} — not digitised, no page images exist`);
        chk.digitised = false;
        if (!DRY) { mkdirSync(TEXT_DIR, { recursive: true }); writeFileSync(chkPath, JSON.stringify(chk, null, 1)); }
        skipped++; continue;
      }
      if (dig === true) chk.digitised = true;      // null -> unknown, proceed like the fetcher
    }

    let pages;
    try { pages = await enumeratePages(rec.iaid); }
    catch (e) { console.log(`[${rec.gislink}] FAIL enumerate: ${e.message}`); failed++; continue; }
    chk.pagesTotal = pages.length;

    const target = Math.min(MAX_PAGES, pages.length);
    // PER-PAGE work list, not a contiguous-prefix scan (review finding 1). The
    // prefix walk assumed pages always fill from p1, but a supervised fable read
    // merged into the checkpoint can legitimately cover, say, p5–p10 of a 416-page
    // file — the old loop then re-fetched those pages from TNA, re-paid the API
    // read, and OVERWROTE fable text with haiku text, with assemble() reporting
    // the downgraded tier as if intended. A page is work iff it is missing OR
    // held at a LOWER tier than this run's reader — which is also what makes the
    // advertised progressive re-read real (finding 3): --reader=sonnet over a
    // haiku checkpoint upgrades those pages; an equal/higher tier is never
    // touched, so accidental re-spend stays impossible in the safe direction.
    const work = [];
    for (let n = 1; n <= target; n++) {
      const ex = chk.pages[String(n)];
      if (!ex || TIER_RANK[ex.r] < TIER_RANK[READER]) work.push(n);
    }

    if (!work.length) {
      console.log(`[${rec.gislink}] ${rec.reference} — all ${target} page(s) already at ${READER}-or-better, skipping`);
      if (!DRY && syncPack(rec, chk)) packUpdates++;
      skipped++; continue;
    }

    console.log(`[${rec.gislink}] ${rec.reference} (${rec.iaid}) — ${pages.length} page(s) in file, ` +
                `${work.length} to do (p${work[0]}…p${work[work.length - 1]}), target ${target}`);

    if (DRY) {
      const take = Math.min(work.length, BUDGET_PAGES - budgetUsed);
      console.log(`  would fetch ${take} page(s) to scratch and transcribe with ` +
                  `${MODELS[READER].id} (r="${READER}"); pack entry key "${rec.iaid}"`);
      budgetUsed += take;
      if (budgetUsed >= BUDGET_PAGES) {
        console.log(`[uk-bodies] page budget of ${BUDGET_PAGES} reached — a real run would stop cleanly here.`);
        stoppedForBudget = true;
      }
      continue;
    }

    const tmpDir = join(IMG_SCRATCH, rec.iaid);   // under IMG_SCRATCH: the finally block below deletes it
    try {
      mkdirSync(tmpDir, { recursive: true });
      mkdirSync(TEXT_DIR, { recursive: true });

      for (const pageNo of work) {
        if (budgetUsed >= BUDGET_PAGES) { stoppedForBudget = true; break; }

        await ensureBrowser(rec.iaid);
        const resp = await tnaGet(DISCOVERY + pages[pageNo - 1].imageUrl,
          { Referer: `${DISCOVERY}/details/r/${rec.iaid}` });
        if (!resp.ok()) { console.log(`  FAIL p${pageNo}: HTTP ${resp.status()}`); failed++; break; }
        const bytes = await resp.body();
        // The Messages API caps images ~5 MB; TNA masters run ~1 MB, so this
        // only trips on something unexpected — fail loudly, not mysteriously.
        if (bytes.length > 4.5e6) { console.log(`  FAIL p${pageNo}: ${(bytes.length / 1e6).toFixed(1)} MB exceeds the vision size cap`); failed++; break; }

        // The image lives ONLY in memory (review minor: the scratch write was
        // dead weight — transcribe() reads the buffer, nothing ever read the
        // file, and it sat on disk for the whole multi-second API call).
        const text = await transcribe(bytes, pageNo, pages.length, rec.reference);

        chk.pages[String(pageNo)] = { r: READER, at: TODAY, text };
        // Flush every page: an interrupted 416-page file resumes at the next
        // page instead of re-buying today's reads.
        writeFileSync(chkPath, JSON.stringify(chk, null, 1));
        transcribedPages++; budgetUsed++;
        console.log(`  p${pageNo}/${target} transcribed (${text.length} chars)`);
      }
    } catch (e) {
      failed++;
      console.log(`  FAIL ${rec.gislink}: ${e.message}`);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });   // no image survives on disk
    }

    if (syncPack(rec, chk)) packUpdates++;

    if (stoppedForBudget) {
      console.log(`[uk-bodies] page budget of ${BUDGET_PAGES} reached — stopping cleanly. ` +
                  'Re-run to resume; checkpoints and the pack are already flushed.');
    }
  }
} finally {
  if (ctx) await ctx.close().catch(() => {});
  // ONLY the page bytes. PROFILE lives beside this dir under SCRATCH and must
  // survive — TNA's mitigation has been tripped once already; re-warming the
  // challenge-solved profile is a real cost.
  rmSync(IMG_SCRATCH, { recursive: true, force: true });
}

console.log(`\n[uk-bodies] ${DRY ? 'PLAN' : 'done'}: ${transcribedPages} page(s) transcribed, ` +
            `${packUpdates} pack entr${packUpdates === 1 ? 'y' : 'ies'} updated, ${skipped} record(s) skipped, ${failed} failure(s)`);
if (!DRY) {
  console.log(`[uk-bodies] pack: ${PACK_OUT} (${Object.keys(pack.bodies).length} bodies) · checkpoints: ${TEXT_DIR}`);
  console.log('[uk-bodies] to reach the cards: node scripts/push-card-bodies.mjs inside the D-031 grant window.');
}
// Honest dry-run epilogue (review finding 2): "nothing fetched" was false the
// moment an enumeration cache was cold — a dry sweep over 657 uncached records
// is a real headed TNA session, and the reader deserves to know that happened.
if (DRY) console.log(dryColdFetches
  ? `[uk-bodies] dry run — nothing transcribed or written to the pack, BUT ${dryColdFetches} cold enumeration(s) were fetched from TNA (now cached).`
  : '[uk-bodies] dry run — nothing fetched, transcribed, or written (all enumerations served from cache).');
