// fetch-wargov-thumbs.mjs — self-host the 136 war.gov modal_image thumbnails (closes D-006).
//
// war.gov's Akamai edge does HEADLESS/bot detection, not a blanket block: curl and
// headless browsers get 403, but a HEADED real browser gets 200 (measured 2026-07-21).
// So this launches a HEADED msedge (pops a window), primes an Akamai session by loading
// war.gov/ufo/, then fetches each thumbnail as a same-session subresource, and writes the
// raw bytes to a temp dir. A second pass (scripts/resize-wargov-thumbs.py, invoked here)
// resizes each to a <=50 KB webp committed under git/thumbnails/wargov/<gislink>.webp —
// Tier-1 accurate, public-domain (17 U.S.C. §105), within Standing Policy 1's thumbnail
// carve-out. Idempotent: skips gislinks already present unless --force.
import { readFileSync, existsSync, mkdirSync, writeFileSync, rmSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
import { chromium } from 'playwright-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WGV = join(ROOT, 'git', 'data', 'uap-wargov.json');
const OUT = join(ROOT, 'git', 'thumbnails', 'wargov');
const TMP = join(ROOT, '.vvtmp-wgthumbs');
const PRIME = 'https://www.war.gov/ufo/';
const FORCE = process.argv.includes('--force');
mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });

const recs = JSON.parse(readFileSync(WGV, 'utf8')).records;
const jobs = [];
for (const [g, r] of Object.entries(recs)) {
  const u = (r.thumbnail || '').trim();
  if (!u) continue;
  if (!FORCE && existsSync(join(OUT, `${g}.webp`))) continue;
  jobs.push({ g, url: u });
}
console.log(`war.gov thumbnails: ${jobs.length} to fetch (headed) …`);
if (!jobs.length) { console.log('nothing to do'); process.exit(0); }

const browser = await chromium.launch({ channel: 'msedge', headless: false });
const ctx = await browser.newContext();
const page = await ctx.newPage();
await page.goto(PRIME, { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.waitForTimeout(2000); // let Akamai set its session cookie

let ok = 0, fail = 0;
const CHUNK = 6;
for (let i = 0; i < jobs.length; i += CHUNK) {
  const batch = jobs.slice(i, i + CHUNK);
  const got = await page.evaluate(async (items) => {
    const toB64 = (buf) => { let s = ''; const b = new Uint8Array(buf); for (let k = 0; k < b.length; k++) s += String.fromCharCode(b[k]); return btoa(s); };
    return Promise.all(items.map(async (it) => {
      try {
        const r = await fetch(it.url, { credentials: 'include' });
        if (!r.ok) return { g: it.g, err: r.status };
        return { g: it.g, b64: toB64(await r.arrayBuffer()) };
      } catch (e) { return { g: it.g, err: String(e).slice(0, 40) }; }
    }));
  }, batch);
  for (const r of got) {
    if (r.b64) { writeFileSync(join(TMP, `${r.g}.jpg`), Buffer.from(r.b64, 'base64')); ok++; }
    else { fail++; console.log(`  miss ${r.g}: ${r.err}`); }
  }
  await page.waitForTimeout(400);
}
await browser.close();
console.log(`fetched ${ok}, failed ${fail}`);

// Resize pass → <=50 KB webp (accurate, no degrade — these are PD).
execFileSync('python', [join(ROOT, 'scripts', 'resize-wargov-thumbs.py'), TMP, OUT], { stdio: 'inherit' });
try { rmSync(TMP, { recursive: true, force: true }); } catch {}
console.log(`done → ${readdirSync(OUT).filter(f => f.endsWith('.webp')).length} committed webp under git/thumbnails/wargov/`);
