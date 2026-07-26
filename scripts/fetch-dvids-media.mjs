// fetch-dvids-media.mjs — resolve a poster thumbnail for each DVIDS asset
// referenced by war.gov records (Tier 1 accurate thumbnail; D-036).
//
// war.gov's own thumbnails are Akamai-blocked to automation (D-006, still true
// 2026-07-20 even for a headless real browser), but the SAME record's video/
// audio lives on DVIDS, whose CloudFront poster frames hotlink cleanly with
// `Access-Control-Allow-Origin: *`. This resolves the poster URL per DVIDS id
// once and caches it; the poster is HOTLINKED at render time (zero bytes in
// git/). Public domain (DVIDS = US Gov, COMPLIANCE §1/§2). No media bytes fetched
// or committed — only a URL string. robots.txt allows /video/; /download/ is not
// touched.
//
// Usage:
//   node scripts/fetch-dvids-media.mjs            # resolve missing, cache
//   node scripts/fetch-dvids-media.mjs --check    # HEAD every cached poster
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WGV = join(ROOT, 'git', 'data', 'uap-wargov.json');
const CACHE = join(ROOT, 'scripts', 'cache', 'dvids');
mkdirSync(CACHE, { recursive: true });

const UA = 'VegaVaultBot/1.0 (+https://vegavault.io; non-commercial UAP records atlas)';
const CHECK = process.argv.includes('--check');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function dvidsIds() {
  const d = JSON.parse(readFileSync(WGV, 'utf8'));
  const recs = d.records || d;
  const ids = new Set();
  for (const r of Object.values(recs)) {
    for (const m of (r.media || [])) {
      const mm = /dvidshub\.net\/video\/(\d+)/.exec(m.url || '');
      if (mm) ids.add(mm[1]);
    }
  }
  return [...ids];
}

function extractPoster(html) {
  // Prefer og:image (a clean 1000w frame); fall back to any thumbs/frames JPG.
  let m = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html)
       || /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i.exec(html);
  if (m && /^https?:\/\//.test(m[1])) return m[1];
  m = /https:\/\/[a-z0-9]+\.cloudfront\.net\/thumbs\/frames\/[^"'\s]+\.jpg/i.exec(html);
  return m ? m[0] : null;
}

async function resolveOne(id) {
  const url = `https://www.dvidshub.net/video/${id}`;
  const r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
  if (!r.ok) return { id, found: false, status: r.status };
  const poster = extractPoster(await r.text());
  return poster ? { id, found: true, poster, page: r.url } : { id, found: false, status: 'no-poster' };
}

async function headOk(u) {
  try { const r = await fetch(u, { method: 'GET', headers: { 'User-Agent': UA, Range: 'bytes=0-0' } }); return r.status; }
  catch { return 0; }
}

if (CHECK) {
  const files = readdirSync(CACHE).filter(f => f.endsWith('.json'));
  let bad = 0;
  for (const f of files) {
    const c = JSON.parse(readFileSync(join(CACHE, f), 'utf8'));
    if (!c.found) continue;
    const s = await headOk(c.poster);
    if (s < 200 || s >= 400) { bad++; console.log(`ROT ${s}  ${c.id}  ${c.poster}`); }
    await sleep(300);
  }
  console.log(bad ? `\n${bad} poster(s) rotted` : `\nall cached posters OK`);
  process.exit(bad ? 1 : 0);
}

const ids = dvidsIds();
let resolved = 0, missing = 0, cached = 0;
for (const id of ids) {
  const cf = join(CACHE, `${id}.json`);
  if (existsSync(cf)) { cached++; continue; }
  const rec = await resolveOne(id);
  writeFileSync(cf, JSON.stringify(rec, null, 2));
  if (rec.found) resolved++; else { missing++; console.log(`  no poster: ${id} (${rec.status})`); }
  await sleep(1000); // 1 req/s
}
console.log(`DVIDS posters — ${ids.length} ids: ${resolved} newly resolved, ${cached} cached, ${missing} without a poster`);
