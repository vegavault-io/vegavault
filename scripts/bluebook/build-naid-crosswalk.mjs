// build-naid-crosswalk.mjs — match our 553 Blue Book records to their NARA
// catalog file units (sanitized series 597821), by place + month.
//
// Catalog side: file-units-597821.json — titles like "Hamburg, New York,
// June 1947" with month-granularity coverage dates (no day, no case number:
// day-level keys only exist on the scanned record card, which is the phase-2
// OCR job). Our side: day-precision eventDate + "City, State" locationName.
// So the join key is normalized place + YYYY-MM, with tiers:
//   place-month  unique (place, month) match on both sides
//   fuzzy        same state+month, city within edit distance 2 (typo class)
//   city-month   unique city+month match ignoring the state/country segment
// Normalizer v2 (2026-07-24, D-014 amendment): comma-less places peel a
// trailing state token ("Hickam Field Hawaii", "LOUISVILLE KY", and ours-side
// period typos like "Phoenix. Arizona" whose period dies in normPlace), plus
// fld->field and apb->air force base. Same deterministic tiers; the
// uniqueness requirement is unchanged, so a mis-peel can only no-match.
// Anything with multiple candidates on either side is NOT guessed — several
// sightings in one city in one month cannot be told apart without the card —
// and lands in the ambiguity report with its candidates listed.
//
// Output: dataSets/uap/crosswalk/blue-book-naid.json (frozen, append-only:
// existing gislink entries are never reassigned; rerun only adds) and
// dataSets/uap/bluebook-nara/crosswalk-ambiguities.md (review report). The
// report also lists "probable" candidates (unique adjacent-month hits, unique
// place hits with illegible month) — those are NOT auto-matched; a human (or a
// supervised scan-reading session) adjudicates them into
// dataSets/uap/bluebook-nara/naid-overrides.json:
//   "BB-00072": { "naId": 28940327, "note": "card shows 24 Dec 51" }   accept
//   "BB-00053": { "naId": null,     "note": "file is the 1947 case" }  reject
// Accepts apply as tier "manual"; rejects stay series-fallback but stop being
// listed as probables (they move to the report's Adjudicated section).
//
// Usage: node scripts/bluebook/build-naid-crosswalk.mjs [--dry-run]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ZEX = join(ROOT, 'dataSets', 'sources', 'uap-disclosure-archive');
const CATALOG_PATH = join(ROOT, 'dataSets', 'sources', 'nara-bluebook', 'catalog', 'file-units-597821.json');
const GISLINK_XWALK = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'blue-book.json');
const OUT_PATH = join(ROOT, 'dataSets', 'uap', 'crosswalk', 'blue-book-naid.json');
const REPORT_DIR = join(ROOT, 'dataSets', 'uap', 'bluebook-nara');
const REPORT_PATH = join(REPORT_DIR, 'crosswalk-ambiguities.md');
const OVERRIDES_PATH = join(REPORT_DIR, 'naid-overrides.json');
const DRY = process.argv.includes('--dry-run');

const MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };

// Old-style AP state abbreviations as they appear in the USAF file titles
// ("Tempe, Ariz", "Las Cruces, N. M.", "Oak Ridge, Tenn"), keyed by their
// post-normalization form (periods already stripped to spaces).
const STATES = {
  'ala': 'alabama', 'ariz': 'arizona', 'ark': 'arkansas', 'calif': 'california', 'cal': 'california',
  'colo': 'colorado', 'conn': 'connecticut', 'del': 'delaware', 'fla': 'florida', 'ga': 'georgia',
  'ill': 'illinois', 'ind': 'indiana', 'kans': 'kansas', 'kan': 'kansas', 'ky': 'kentucky',
  'la': 'louisiana', 'md': 'maryland', 'mass': 'massachusetts', 'mich': 'michigan', 'minn': 'minnesota',
  'miss': 'mississippi', 'mo': 'missouri', 'mont': 'montana', 'neb': 'nebraska', 'nebr': 'nebraska',
  'nev': 'nevada', 'n h': 'new hampshire', 'n j': 'new jersey', 'n m': 'new mexico', 'n mex': 'new mexico',
  'n y': 'new york', 'n c': 'north carolina', 'n d': 'north dakota', 'n dak': 'north dakota',
  'okla': 'oklahoma', 'ore': 'oregon', 'oreg': 'oregon', 'pa': 'pennsylvania', 'penn': 'pennsylvania',
  'penna': 'pennsylvania', 'r i': 'rhode island', 's c': 'south carolina', 's d': 'south dakota',
  's dak': 'south dakota', 'tenn': 'tennessee', 'tex': 'texas', 'vt': 'vermont', 'va': 'virginia',
  'w va': 'west virginia', 'wash': 'washington', 'wis': 'wisconsin', 'wisc': 'wisconsin', 'wyo': 'wyoming',
  'me': 'maine', 'o': 'ohio', 'ia': 'iowa', 'ida': 'idaho', 'ut': 'utah',
};
const expandState = (s) => (s && STATES[s]) || s;

// Full state names, for peeling a trailing state token off comma-less places
// (normalizer v2, 2026-07-24). Both corpora write places without the comma:
// ours "Hickam Field Hawaii" / "Phoenix. Arizona" (the period dies in
// normPlace, leaving a comma-less string), the catalog "LOUISVILLE KY, July
// 1952". v1 parsed all of these as a state-less city, so the join key never
// lined up and provably-present units (28929989 Phoenix Oct-47, 28932824
// Hickam Jan-49) went unmatched. A false peel cannot mint a wrong match: the
// tiers still demand a unique place+month agreement on both sides, so a bad
// split only yields a no-match, exactly like v1.
const FULL_STATES = new Set([...Object.values(STATES),
  'alaska', 'arizona', 'california', 'colorado', 'connecticut', 'delaware', 'florida',
  'georgia', 'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky',
  'louisiana', 'maine', 'maryland', 'massachusetts', 'michigan', 'minnesota',
  'mississippi', 'missouri', 'montana', 'nebraska', 'nevada', 'new hampshire',
  'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio',
  'oklahoma', 'oregon', 'pennsylvania', 'rhode island', 'south carolina',
  'south dakota', 'tennessee', 'texas', 'utah', 'vermont', 'virginia', 'washington',
  'west virginia', 'wisconsin', 'wyoming', 'district of columbia',
]);

// -- normalization ------------------------------------------------------------
const normPlace = (s) => (s || '')
  .normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLowerCase()
  .replace(/\([^)]*\)/g, ' ')
  .replace(/\bafb\b\.?/g, 'air force base')
  .replace(/\bapb\b\.?/g, 'air force base') // AFB struck as APB in both corpora ("Kadena APB", "Langley APB")
  .replace(/\bafs\b\.?/g, 'air force station')
  .replace(/\bfld\b\.?/g, 'field')          // catalog "Hickam Fld, Hawaii"
  .replace(/\bmt\.?\b/g, 'mount')
  .replace(/\bft\.?\b/g, 'fort')
  .replace(/\bst\.?\b/g, 'saint')
  .replace(/\bpt\.?\b/g, 'point')
  .replace(/[^a-z0-9,]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

// split "city[, state/country]" on the LAST comma of the normalized string;
// comma-less strings try to peel a trailing state token (v2) before giving up
const splitPlace = (norm) => {
  const i = norm.lastIndexOf(',');
  if (i === -1) {
    const toks = norm.split(' ');
    for (let n = Math.min(3, toks.length - 1); n >= 1; n--) {
      const tail = toks.slice(-n).join(' ');
      const full = STATES[tail] || (FULL_STATES.has(tail) ? tail : null);
      if (full) return { city: toks.slice(0, -n).join(' '), state: full };
    }
    return { city: norm.replace(/,/g, ' ').replace(/\s+/g, ' ').trim(), state: null };
  }
  return {
    city: norm.slice(0, i).replace(/,/g, ' ').replace(/\s+/g, ' ').trim(),
    state: norm.slice(i + 1).trim() || null,
  };
};

const editDistance = (a, b) => {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
};

// catalog title "«place segments», «Month Year»[ - Incident Number: N]"
// -> { place, ym, incident }
const parseTitle = (t) => {
  if (!t || /^\[BLANK\]/i.test(t)) return null;
  let incident = null;
  t = t.replace(/\s*-\s*Incident Number:?\s*(.*)$/i, (_, num) => {
    const d = num.match(/^(\d+)/);
    if (d) incident = +d[1];
    return '';
  });
  const parts = t.split(',').map((p) => p.trim());
  let ym = null;
  const last = parts[parts.length - 1] || '';
  const m = last.match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (m && MONTHS[m[1].toLowerCase()]) {
    ym = `${m[2]}-${String(MONTHS[m[1].toLowerCase()]).padStart(2, '0')}`;
    parts.pop();
  } else if (/\[Illegible\]/i.test(last) || /^\d{4}$/.test(last)) {
    const y = last.match(/(\d{4})/);
    ym = y ? y[1] : null; // year-only or unknown
    parts.pop();
  }
  return { place: parts.join(', '), ym, incident };
};

// -- load ---------------------------------------------------------------------
const catalog = JSON.parse(readFileSync(CATALOG_PATH, 'utf8'));
const sightings = JSON.parse(readFileSync(join(ZEX, 'raw', 'sightings', 'blue_book', 'sightings.json'), 'utf8'));
const gislinkBySourceId = JSON.parse(readFileSync(GISLINK_XWALK, 'utf8'));
const existing = existsSync(OUT_PATH) ? JSON.parse(readFileSync(OUT_PATH, 'utf8')) : { _meta: {}, matches: {} };
const overrides = existsSync(OVERRIDES_PATH) ? JSON.parse(readFileSync(OVERRIDES_PATH, 'utf8')) : {};

// catalog indexes: exact key, by-month for fuzzy passes, by-place for the
// probables report (includes units whose month is illegible/absent)
const byKey = new Map();      // "city|state|YYYY-MM" -> [naId]
const byMonth = new Map();    // "YYYY-MM" -> [{naId, city, state}]
const byPlace = new Map();    // "city|state" -> [{naId, ym|null}]
for (const [naId, u] of Object.entries(catalog.units)) {
  const parsed = parseTitle(u.t);
  if (!parsed) continue;
  const ym = (u.m && u.m.length === 7) ? u.m : (parsed.ym && parsed.ym.length === 7 ? parsed.ym : null);
  const { city, state } = splitPlace(normPlace(parsed.place));
  if (!city || /\[illegible\]/i.test(city)) continue;
  const st = expandState(state) || '';
  const placeKey = `${city}|${st}`;
  if (!byPlace.has(placeKey)) byPlace.set(placeKey, []);
  byPlace.get(placeKey).push({ naId, ym });
  if (!ym) continue; // no usable month -> probables-only
  const key = `${placeKey}|${ym}`;
  if (!byKey.has(key)) byKey.set(key, []);
  byKey.get(key).push(naId);
  if (!byMonth.has(ym)) byMonth.set(ym, []);
  byMonth.get(ym).push({ naId, city, state: st });
}
const shiftMonth = (ym, d) => {
  let [y, m] = ym.split('-').map(Number);
  m += d; if (m === 0) { m = 12; y--; } if (m === 13) { m = 1; y++; }
  return `${y}-${String(m).padStart(2, '0')}`;
};

// our side: gislink -> { city, state, ym }
const ours = [];
const oursPerKey = new Map();
for (const s of sightings) {
  const gislink = gislinkBySourceId[s.id];
  if (!gislink) { console.warn('no gislink for', s.id); continue; }
  const ym = (s.occurred_at || '').slice(0, 7);
  const { city, state } = splitPlace(normPlace((s.location && s.location.name) || ''));
  const rec = { gislink, city, state: expandState(state), ym: ym.length === 7 ? ym : null, raw: (s.location && s.location.name) || '', date: s.occurred_at, caseNumber: s.raw && s.raw.case_number };
  ours.push(rec);
  if (rec.city && rec.ym) {
    const key = `${rec.city}|${rec.state || ''}|${rec.ym}`;
    oursPerKey.set(key, (oursPerKey.get(key) || 0) + 1);
  }
}

// -- match --------------------------------------------------------------------
const matches = {};           // gislink -> {naId, tier, title}
const ambiguous = [];         // {gislink, reason, candidates[]}
const unmatched = [];
const claimed = new Set(Object.values(existing.matches || {}).map((m) => String(m.naId)));

const claim = (rec, naId, tier) => {
  matches[rec.gislink] = { naId: +naId, tier, title: catalog.units[naId].t };
  claimed.add(String(naId));
};

for (const rec of ours) {
  if (existing.matches && existing.matches[rec.gislink]) { // frozen: never reassign
    matches[rec.gislink] = existing.matches[rec.gislink];
    continue;
  }
  const override = overrides[rec.gislink]; // human-adjudicated (see naid-overrides.json)
  if (override && override.naId != null) {
    const naId = String(override.naId);
    if (!catalog.units[naId]) { console.error(`override for ${rec.gislink} names unknown naId ${naId}`); process.exit(1); }
    claim(rec, naId, 'manual');
    continue;
  }
  const adjudicatedReject = override && override.naId == null;
  // Per-naId rejects (2026-07-24): a scan-adjudicated "this unit is NOT this
  // case" must survive reruns. naId:null alone only suppresses probables — the
  // deterministic tiers would happily re-claim the same wrong unit next run
  // (measured: 6 v2 exact matches were scan-refuted). rejectNaIds pins the
  // refusal to the refuted unit without blocking a DIFFERENT unit from
  // matching later (BB-00258's real October card was found exactly this way).
  const rejectedNaIds = new Set(((override && override.rejectNaIds) || []).map(String));
  if (!rec.city || !rec.ym) { unmatched.push({ ...rec, reason: 'no usable place/month on our side' }); continue; }
  const key = `${rec.city}|${rec.state || ''}|${rec.ym}`;
  const exact = (byKey.get(key) || []).filter((n) => !claimed.has(String(n)) && !rejectedNaIds.has(String(n)));
  if (exact.length === 1 && oursPerKey.get(key) === 1) { claim(rec, exact[0], 'place-month'); continue; }
  if (exact.length >= 1) {
    ambiguous.push({ ...rec, reason: `${exact.length} catalog unit(s) and ${oursPerKey.get(key)} of our record(s) share "${rec.city}, ${rec.state || ''} ${rec.ym}"`, candidates: exact.map((n) => ({ naId: n, title: catalog.units[n].t })) });
    continue;
  }
  // fuzzy: same month, same state, city edit distance <= 2
  const month = (byMonth.get(rec.ym) || []).filter((c) => !rejectedNaIds.has(String(c.naId)));
  const fuzzy = month.filter((c) => !claimed.has(String(c.naId)) && c.state === rec.state && editDistance(c.city, rec.city) <= 2);
  if (fuzzy.length === 1) { claim(rec, fuzzy[0].naId, 'fuzzy'); continue; }
  if (fuzzy.length > 1) {
    ambiguous.push({ ...rec, reason: 'multiple fuzzy candidates', candidates: fuzzy.map((c) => ({ naId: c.naId, title: catalog.units[c.naId].t })) });
    continue;
  }
  // city-month, ignoring state/country segment (foreign + differently-qualified names)
  const cityOnly = month.filter((c) => !claimed.has(String(c.naId)) && (c.city === rec.city || editDistance(c.city, rec.city) <= 1));
  if (cityOnly.length === 1) { claim(rec, cityOnly[0].naId, 'city-month'); continue; }
  if (cityOnly.length > 1) {
    ambiguous.push({ ...rec, reason: 'multiple city-month candidates (state segment differs)', candidates: cityOnly.map((c) => ({ naId: c.naId, title: catalog.units[c.naId].t })) });
    continue;
  }
  // no match — but record "probable" candidates for human adjudication:
  // a unique hit in an adjacent month (filing-date drift), or a unique
  // same-place unit whose month is illegible. Never auto-matched.
  const place = (byPlace.get(`${rec.city}|${rec.state || ''}`) || []).filter((c) => !claimed.has(String(c.naId)) && !rejectedNaIds.has(String(c.naId)));
  const adjacent = place.filter((c) => c.ym === shiftMonth(rec.ym, 1) || c.ym === shiftMonth(rec.ym, -1));
  const monthless = place.filter((c) => !c.ym);
  let probable = null;
  if (!adjudicatedReject) {
    if (adjacent.length === 1) probable = { kind: 'adjacent-month', naId: adjacent[0].naId };
    else if (adjacent.length === 0 && monthless.length === 1) probable = { kind: 'place-unique-illegible-month', naId: monthless[0].naId };
  }
  unmatched.push({ ...rec, reason: 'no catalog unit with this place+month', probable, adjudicated: adjudicatedReject ? (override.note || 'reviewed — candidate rejected') : null });
}

// -- incident-number validation -------------------------------------------------
// Early-era titles carry "Incident Number: N". If that numbering equals our
// caseNumber (checked on the records already matched by place), it becomes a
// usable extra key; report agreement before anyone enables such a tier.
{
  let both = 0, agree = 0;
  for (const [gislink, m] of Object.entries(matches)) {
    const rec = ours.find((r) => r.gislink === gislink);
    const parsed = parseTitle(m.title || (catalog.units[m.naId] && catalog.units[m.naId].t) || '');
    if (rec && parsed && parsed.incident != null && rec.caseNumber) {
      both++;
      if (+rec.caseNumber === parsed.incident) agree++;
    }
  }
  console.log(`[naid-crosswalk] incident-number validation: ${agree}/${both} matched records agree with our case numbers`);
}

// -- report + write -------------------------------------------------------------
const tierCounts = {};
for (const m of Object.values(matches)) tierCounts[m.tier] = (tierCounts[m.tier] || 0) + 1;
const meta = {
  built: new Date().toISOString().slice(0, 10),
  catalogSeries: 597821,
  catalogUnits: Object.keys(catalog.units).length,
  ourRecords: ours.length,
  matched: Object.keys(matches).length,
  tiers: tierCounts,
  ambiguous: ambiguous.length,
  unmatched: unmatched.length,
};
console.log('[naid-crosswalk]', JSON.stringify(meta, null, 1));

const probables = unmatched.filter((u) => u.probable);
const md = [
  '# Blue Book → NARA NAID crosswalk — ambiguity & miss report', '',
  `Built ${meta.built} against catalog export of series 597821 (${meta.catalogUnits} file units).`,
  `Matched ${meta.matched}/${meta.ourRecords} (${JSON.stringify(tierCounts)}). The cases below get the`,
  'series-level fallback link (https://catalog.archives.gov/id/597821) until phase-2 record-card OCR',
  'provides day-level keys. **Never resolve these by guessing.**', '',
  `## Probable (${probables.length}) — one plausible candidate; adjudicate by opening the file`, '',
  'To accept one, verify the scanned file at the candidate URL actually describes the case,',
  'then add `"<gislink>": { "naId": <naId>, "note": "<what you checked>" }` to naid-overrides.json',
  'and re-run this script.', '',
  ...probables.map((u) => `- **${u.gislink}** ${u.raw} ${u.date} (case #${u.caseNumber}) — ${u.probable.kind}: naId ${u.probable.naId} "${(catalog.units[u.probable.naId] || {}).t}" → https://catalog.archives.gov/id/${u.probable.naId}`),
  '', `## Adjudicated — probables reviewed against the scans, candidate rejected (${unmatched.filter((u) => u.adjudicated).length})`, '',
  ...unmatched.filter((u) => u.adjudicated).map((u) => `- **${u.gislink}** ${u.raw} ${u.date} (case #${u.caseNumber}) — ${u.adjudicated}`),
  '', `## Ambiguous (${ambiguous.length}) — candidates exist but cannot be told apart`, '',
  ...ambiguous.map((a) => `- **${a.gislink}** ${a.raw} ${a.date} (case #${a.caseNumber}) — ${a.reason}\n${(a.candidates || []).map((c) => `  - naId ${c.naId}: ${c.title}`).join('\n')}`),
  '', `## Unmatched (${unmatched.filter((u) => !u.probable && !u.adjudicated).length}) — no candidate in the sanitized digitized set`, '',
  ...unmatched.filter((u) => !u.probable && !u.adjudicated).map((u) => `- **${u.gislink}** ${u.raw} ${u.date} (case #${u.caseNumber}) — ${u.reason}`),
  '',
].join('\n');

if (!DRY) {
  mkdirSync(dirname(OUT_PATH), { recursive: true });
  mkdirSync(REPORT_DIR, { recursive: true });
  writeFileSync(OUT_PATH, JSON.stringify({ _meta: meta, matches }, null, 1));
  writeFileSync(REPORT_PATH, md);
  console.log(`[naid-crosswalk] wrote ${OUT_PATH} + ambiguity report (${ambiguous.length} ambiguous, ${unmatched.length} unmatched)`);
}
