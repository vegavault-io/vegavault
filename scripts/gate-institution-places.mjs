// gate-institution-places.mjs — re-derive git/data/institution-places.json
// from the cached Places responses with a PRECISION GATE. No API calls.
//
// Why: Places fuzzy-matches historical UAP programs/panels/committees (which
// are not physical places) to unrelated namesake businesses ("Project Blue
// Book" -> "Bluebook EHR", "Robertson Panel" -> "Robertson Electric"). Putting
// a wrong phone/address on a provenance-first card is a false claim. A match is
// accepted ONLY when it is BOTH near the hand-authored HQ coordinate AND
// name-similar — the two independent signals a real place clears and a
// namesake business does not.
//
// Usage:  node scripts/gate-institution-places.mjs [--report]
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = join(ROOT, 'scripts', 'cache', 'google-places');
const ROWS = join(ROOT, 'git', 'data', 'institutions-rows.json');
const OUT = join(ROOT, 'git', 'data', 'institution-places.json');
const REPORT = process.argv.includes('--report');

const STOP = new Set(['the', 'of', 'for', 'and', 'a', 'an', 'de', 'di', 'du', 'la', 'le', 'el',
  'inc', 'llc', 'ltd', 'corp', 'corporation', 'co', 'group', 'project', 'office', 'program',
  'programme', 'committee', 'panel', 'commission', 'investigation', 'investigations', 'study',
  'department', 'dept', 'network', 'center', 'centre', 'institute', 'institution', 'organization',
  'society', 'association', 'foundation', 'fund', 'research', 'university', 'univ', 'college',
  'observatory', 'telescope', 'us', 'usa', 'national', 'international']);

function toks(s) {
  return String(s || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/).filter(t => t && !STOP.has(t));
}
// share = fraction of the institution's distinctive tokens present (prefix-aware)
// in the matched name — abbreviations like "penn"⊂"pennsylvania" still count.
function nameShare(instName, matchedName) {
  const a = toks(instName), b = toks(matchedName);
  if (!a.length) return 0;
  let hit = 0;
  for (const t of a) {
    if (b.some(u => u === t || (t.length >= 4 && (u.startsWith(t) || t.startsWith(u))))) hit++;
  }
  return hit / a.length;
}
function haversine(a, b, c, d) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (c - a) * r, dLng = (d - b) * r;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

// Hand-adjudicated false accepts — near-coordinate namesakes that clear the
// automatic gate but are the WRONG entity (a ghost-tour company for the Ghost
// Rockets case, an insurance council for COBEPS, a driving school for DOSAAF,
// a tourism site for Project Hessdalen, generic "Ministry of Defense", …).
// Matched by name substring; better a curated card than a wrong phone number.
const BLOCK_NAME = [
  'Ghost Rockets', 'Sky Canada', 'COBEPS', 'DOSAAF', 'CEFAe', 'Setka',
  'Ejército del Aire', 'Ministry of Defense UAP protocol', 'Project Hessdalen AMS' === '' ? '' : null,
].filter(Boolean);
// Project Hessdalen (→ "Visit Hessdalen" tourism) is blocked, but its sibling
// "Project Hessdalen AMS" (→ the real automatic measurement station) is kept,
// so match the bad one exactly rather than by the shared prefix.
const BLOCK_EXACT = new Set(['Project Hessdalen']);
function blocked(name) {
  if (BLOCK_EXACT.has(name)) return true;
  return BLOCK_NAME.some(b => name.indexOf(b) !== -1);
}

const rows = JSON.parse(readFileSync(ROWS, 'utf8'));
const byId = {}; rows.forEach(r => byId[r.gislink] = r);

const out = {};
const accepted = [], rejected = [];
for (const file of readdirSync(CACHE_DIR)) {
  if (!file.endsWith('.json')) continue;
  const gislink = file.replace('.json', '');
  const row = byId[gislink];
  if (!row) continue;
  const cached = JSON.parse(readFileSync(join(CACHE_DIR, file), 'utf8'));
  if (!cached.place) { rejected.push([gislink, row.name, 'notFound', '']); continue; }
  const p = cached.place;
  const matched = p.displayName?.text || '';
  const share = nameShare(row.name, matched);
  let dist = null;
  if (typeof row.lat === 'number' && p.location) {
    dist = haversine(row.lat, row.lng, p.location.latitude, p.location.longitude);
  }
  // Accept: near the HQ coord AND at least a weak name overlap (abbreviations),
  // OR — for the coord-less card-only orgs — a strong name match.
  const nearAndNamed = dist != null && dist <= 30 && share >= 0.34;
  const strongName = dist == null && share >= 0.7;
  const veryStrong = share >= 0.85 && (dist == null || dist <= 60);
  const accept = (nearAndNamed || strongName || veryStrong) && !blocked(row.name);
  const why = `share=${share.toFixed(2)} dist=${dist == null ? '—' : dist.toFixed(0) + 'km'}`;
  if (accept) {
    out[gislink] = {
      place_id: p.id || null,
      matched_name: matched || null,
      address: p.formattedAddress || null,
      phone: p.nationalPhoneNumber || p.internationalPhoneNumber || null,
      website: p.websiteUri || null,
      maps_url: p.googleMapsUri || null,
      business_status: p.businessStatus || null,
    };
    accepted.push([gislink, row.name, matched, why]);
  } else {
    rejected.push([gislink, row.name, matched, why]);
  }
}

writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`[gate] accepted ${accepted.length}, rejected ${rejected.length} → ${OUT.replace(ROOT, '.')}`);
if (REPORT) {
  console.log('\n=== ACCEPTED ===');
  accepted.sort((a, b) => a[1].localeCompare(b[1])).forEach(([g, n, m, w]) => console.log(`  ${n}  →  ${m}   [${w}]`));
  console.log('\n=== REJECTED (kept curated-only) ===');
  rejected.sort((a, b) => a[1].localeCompare(b[1])).forEach(([g, n, m, w]) => console.log(`  ${n}  ✗  ${m}   [${w}]`));
}
