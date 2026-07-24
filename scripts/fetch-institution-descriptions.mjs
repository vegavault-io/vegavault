// fetch-institution-descriptions.mjs — robust card-body descriptions for the
// 145 institutions from Wikipedia REST summaries (CC BY-SA 4.0, attributed
// per-card via description_source_* fields — see COMPLIANCE.md §5).
//
// MATCHING GATE (mirrors the strictness of gate-institution-places.mjs):
// a description is accepted ONLY when we are confident the article is THE SAME
// organization/program as the institution row:
//   1. Candidate titles are hand-curated (ALIASES) or conservatively derived
//      from the row name — never fuzzy search, never a bare generic token.
//   2. The REST summary must be type 'standard' (disambiguation pages rejected).
//   3. The extract must clear a per-inst_type domain plausibility regex
//      (a broadband-router "Sky Hub" or an electric-co "Robertson" never passes).
//   4. Redirect collisions are deduped: if two rows resolve to the same article
//      (GEPAN/SEPRA → GEIPAN), only the row whose name matches the article
//      keeps it; the rest are skipped — a missing description is fine, a wrong
//      one is not.
//   5. HARD_SKIP: rows that are internal instruments/roles/holdings of another
//      entity ("AARO sensor suites", "NARA UAP Records Collection") are never
//      attempted; a parent-org article is not the same entity.
//
// Outputs:
//   dataSets/uap/institution-descriptions.json          (keyed by gislink)
//   dataSets/uap/geo/institution-descriptions-review.md (full audit list)
// Cache: scripts/cache/wikipedia-summaries/ (raw REST responses; delete to refetch)
//
// Usage: node scripts/fetch-institution-descriptions.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROWS = JSON.parse(readFileSync(join(ROOT, 'git', 'data', 'institutions-rows.json'), 'utf8'));
const OUT_JSON = join(ROOT, 'dataSets', 'uap', 'institution-descriptions.json');
const OUT_REVIEW = join(ROOT, 'dataSets', 'uap', 'geo', 'institution-descriptions-review.md');
const CACHE_DIR = join(ROOT, 'scripts', 'cache', 'wikipedia-summaries');
mkdirSync(CACHE_DIR, { recursive: true });

const RETRIEVED = '2026-07-16';
const UA = 'VegaVaultInstitutionDescriptions/1.0 (https://vegavault.io; team@vegavault.io)';
const PAUSE_MS = 300; // polite pacing for the REST API

// ---- hand-curated candidate titles (priority order). Rows absent here get
// conservative derived candidates (full cleaned name; head before — / →).
const ALIASES = {
  'INST-0004': ['Green fireballs'],                     // 'Project Twinkle' is a disambig; its only UFO link is this article, which covers the project
  'INST-0007': ['Project Blue Book Special Report No. 14'],
  'INST-0008': ['Condon Committee'],
  'INST-0009': ['Advanced Aerospace Weapon System Applications Program', 'AAWSAP'],
  'INST-0010': ['Advanced Aerospace Threat Identification Program', 'AATIP'],
  'INST-0011': ['Unidentified Aerial Phenomena Task Force'],
  'INST-0012': ['Airborne Object Identification and Management Synchronization Group', 'AOIMSG'],
  'INST-0013': ['All-domain Anomaly Resolution Office'],
  'INST-0015': ['NASA Unidentified Anomalous Phenomena Independent Study Team'],
  'INST-0020': ['Unidentified Anomalous Phenomena Caucus', 'House UAP Caucus'],
  'INST-0021': ['Project Magnet (Canada)', 'Project Magnet (UFO)'], // bare title is a disambig
  'INST-0030': ['UFO desk'],
  'INST-0034': ['Ghost rockets'],                       // phenomenon article; covers the Swedish military investigation
  'INST-0035': ['Belgian UFO wave'],                    // phenomenon article; covers the F-16 scramble + official report
  'INST-0039': ['Operação Prato', 'Operation Prato', 'Operation Saucer', 'Colares UFO flap'],
  'INST-0041': ['Night of the UFOs'],                   // CINDACTA-the-ATC-org article would not be the UAP program; only the event page is attempted
  'INST-0043': ['CEFAA', 'Committee for Studies of Anomalous Aerial Phenomena'],
  'INST-0045': ['CRIDOVNI', 'Comisión Receptora e Investigadora de Denuncias de Objetos Voladores No Identificados'],
  'INST-0046': ['Comisión de Estudio de Fenómenos Aeroespaciales'],
  'INST-0054': ['Harvard University'],
  'INST-0055': ['Pennsylvania State University'],
  'INST-0056': ['University of Würzburg'],
  'INST-0057': ['University of St Andrews'],
  'INST-0058': ['University of California, Berkeley'],
  'INST-0059': ['University of California, San Diego'],
  'INST-0060': ['University of California, Los Angeles'],
  'INST-0063': ['University at Albany, SUNY'],
  'INST-0064': ['University of California, Santa Barbara'],
  'INST-0065': ['University of Manchester'],
  'INST-0066': ['University of Colorado Boulder'],
  'INST-0067': ['Ohio State University'],
  'INST-0069': ['Green Bank Telescope'],
  'INST-0070': ['Very Large Array'],                    // row is "VLA + COSMIC"; the facility article is the same entity
  'INST-0072': ['Five-hundred-meter Aperture Spherical Telescope'],
  'INST-0073': ['Parkes Observatory'],
  'INST-0074': ['MeerKAT'],
  'INST-0078': ['Lovell Telescope'],
  'INST-0079': ['LOFAR', 'Low-Frequency Array'],
  'INST-0080': ['Ohio State University Radio Observatory', 'Big Ear'],
  'INST-0081': ['Nançay Radio Observatory'],           // site org; 'NenuFAR' redirects into the LOFAR article (different program)
  'INST-0083': ['PANOSETI', 'Panoramic SETI'],
  'INST-0084': ['VERITAS', 'Very Energetic Radiation Imaging Telescope Array System'],
  'INST-0086': ['Laser SETI', 'LaserSETI'],
  'INST-0087': ['Trillion Planet Survey'],
  'INST-0094': ['Square Kilometre Array'],
  'INST-0098': ['Breakthrough Listen'],
  'INST-0099': ['The SETI League', 'SETI League'],
  'INST-0100': ['METI International', 'METI (organization)'],
  'INST-0103': ['UK SETI Research Network'],
  'INST-0105': ['SETI@home'],
  'INST-0106': ['Penn State Extraterrestrial Intelligence Center', 'PSETI Center'],
  'INST-0108': ['The Galileo Project'],                 // 'Galileo Project'/'Galileo project' is NASA's Jupiter program — a namesake
  'INST-0109': ['UAPx'],
  'INST-0110': ['Scientific Coalition for UAP Studies'],
  'INST-0111': ['The Sol Foundation', 'Sol Foundation'],
  'INST-0113': ['Americans for Safe Aerospace'],
  'INST-0114': ['VASCO project', 'Vanishing and Appearing Sources during a Century of Observations'],
  'INST-0115': ['National Aviation Reporting Center on Anomalous Phenomena', 'NARCAP'],
  'INST-0116': ['Society for UAP Studies'],
  'INST-0117': ['Project Hessdalen', 'Hessdalen lights'], // project may live inside the phenomenon article
  'INST-0118': ['National Institute for Discovery Science'],
  'INST-0119': ['Bigelow Aerospace Advanced Space Studies', 'BAASS'],
  'INST-0120': ['National Investigations Committee On Aerial Phenomena', 'NICAP'],
  'INST-0121': ['Aerial Phenomena Research Organization'],
  'INST-0122': ['Center for UFO Studies'],
  'INST-0123': ['Mutual UFO Network'],
  'INST-0124': ['National UFO Reporting Center'],
  'INST-0126': ['Fund for UFO Research'],
  'INST-0127': ['China UFO Research Association'],
  'INST-0128': ['British UFO Research Association'],
  'INST-0129': ['Centro Italiano Studi Ufologici'],
  'INST-0130': ['Groupe d\'étude des phénomènes aérospatiaux'], // never bare "GEPA"
  'INST-0131': ['Société belge d\'étude des phénomènes spatiaux', 'SOBEPS'],
  'INST-0134': ['CENAP', 'Centrales Erforschungsnetz außergewöhnlicher Himmelsphänomene'],
  'INST-0135': ['Gesellschaft zur Erforschung des UFO-Phänomens'], // never bare "GEP"
  'INST-0136': ['DEGUFO', 'Deutschsprachige Gesellschaft für UFO-Forschung'],
  'INST-0137': ['Archives for the Unexplained'],
  'INST-0139': ['Ufology Research of Manitoba', 'Canadian UFO Survey'],
  'INST-0140': ['Victorian UFO Research Society'],
  'INST-0142': ['Centre d\'Estudis Interplanetaris'],
  'INST-0143': ['IAA SETI Permanent Committee', 'SETI Permanent Committee'],
};

// ---- rows never attempted: internal instruments/roles/collections of another
// entity, or bare generic names with a dangerous enwiki namesake. A parent-org
// or namesake article is NOT the same entity — skip beats wrong.
const HARD_SKIP = {
  'INST-0014': 'report series, not an organization; the 2021 "Preliminary Assessment" article covers a single report, not the annual series',
  'INST-0016': 'coordination role inside NASA, not an organization; no same-entity article',
  'INST-0017': 'records collection inside NARA; the NARA article is a different entity',
  'INST-0018': 'new declassification initiative; no stable same-entity article yet',
  'INST-0019': 'reporting channel inside the FAA, not an organization',
  'INST-0023': 'stewardship function inside the NRC; the NRC article is a different entity',
  'INST-0024': 'UFO holdings inside Library and Archives Canada; the LAC article is a different entity',
  'INST-0040': 'records program inside the Arquivo Nacional; the archive article is a different entity',
  'INST-0050': 'UAP study by the observatory; the Main Astronomical Observatory article is a different entity',
  'INST-0088': 'instrument station of Project Hessdalen (article assigned to INST-0117)',
  'INST-0089': 'instrument of the Galileo Project (article assigned to INST-0108)',
  'INST-0090': 'university instrument; no same-entity article',
  'INST-0091': 'sensor kit of UAPx (org row is INST-0109)',
  'INST-0092': 'no article on the UAP sensor project; enwiki namesake is a broadband router — skip beats wrong',
  'INST-0095': 'internal AARO sensor program; no same-entity article',
  'INST-0138': 'no article on the organization; enwiki "UFO Sweden" is a 2022 feature film — namesake, skip beats wrong',
};

// ---- accepted-but-wrong resolved titles (adjudicated by hand after review):
// candidate redirected to a DIFFERENT entity (usually the parent org).
const REJECT_RESOLVED = {
  'INST-0111': ['Garry Nolan'],       // founder's biography ≠ the foundation
  'INST-0119': ['Bigelow Aerospace'], // parent company ≠ BAASS the study contractor
};

// Resolved titles that are generic topic articles, never a specific
// organization/program — any candidate redirecting here is rejected for
// every row (e.g. AOIMSG → 'Unidentified flying object').
const GENERIC_TITLES = new Set([
  'unidentified flying object', 'ufology', 'unidentified anomalous phenomena',
  'united states ufo files', 'ufo sightings', 'list of reported ufo sightings',
].map(t => t));

// ---- per-inst_type plausibility: extract/description/title must look like the
// same domain, or the match is rejected outright.
const DOMAIN_RX = {
  gov: /(UFO|UAP|unidentified|flying saucer|flying object|aerial phenomen|anomal|saucer|ghost rocket|fireball|Blue Book|extraterrestrial)/i,
  academic: /(university|college|institute)/i,
  observatory: /(telescope|observator|radio|antenna|astronom|interferometer|array|SETI|optical|aperture)/i,
  seti: /(SETI|extraterrestrial|technosignature|astrobiolog|interstellar|planetary|space|radio|astronom)/i,
  research: /(UFO|UAP|unidentified|anomal|extraterrestrial|technosignature|aerial phenomen|Hessdalen|astronom|astrophys)/i,
  civilian: /(UFO|UAP|unidentified|ufolog|aerial phenomen|anomal|saucer|fortean)/i,
  governance: /(SETI|astronaut|astronom|scientific|anomal|extraterrestrial)/i,
};

// ---- helpers ----
function cleanName(name) {
  return String(name || '')
    .replace(/[""«»]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function derivedCandidates(name) {
  const full = cleanName(name);
  const head = cleanName(full.split(/\s*(?:—|→|\/)\s*/)[0]);
  const ok = t => t && (t.split(' ').length >= 2 || (t.length >= 5 && t === t.toUpperCase()));
  const out = [];
  for (const t of [full, head]) if (ok(t) && !out.includes(t)) out.push(t);
  return out;
}
function trimExtract(text) {
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= 900) return t;
  const cut = t.slice(0, 900);
  // last sentence terminator followed by whitespace inside the window
  let end = -1;
  const re = /[.!?]["')\]]?\s/g;
  let m;
  while ((m = re.exec(cut)) !== null) end = m.index + m[0].length - 1;
  return end > 200 ? cut.slice(0, end).trim() : cut.slice(0, cut.lastIndexOf(' ')).trim() + '…';
}
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));

let lastFetch = 0;
async function summary(title) {
  const cacheFile = join(CACHE_DIR, encodeURIComponent(title).replace(/%/g, '_') + '.json');
  if (existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, 'utf8'));
  const wait = lastFetch + PAUSE_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastFetch = Date.now();
  const url = 'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_'));
  let rec;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA, Accept: 'application/json' } });
    rec = { status: res.status, body: res.ok ? await res.json() : null };
  } catch (e) {
    rec = { status: 0, error: String(e) };
  }
  writeFileSync(cacheFile, JSON.stringify(rec));
  return rec;
}

// ---- main ----
const accepted = {};   // gislink -> {entry, resolvedTitle, candidate, exact, row}
const skipped = {};    // gislink -> reason
for (const row of ROWS) {
  const g = row.gislink;
  if (HARD_SKIP[g]) { skipped[g] = 'hard-skip: ' + HARD_SKIP[g]; continue; }
  const candidates = ALIASES[g] || derivedCandidates(row.name);
  if (!candidates.length) { skipped[g] = 'no safe candidate title derivable from name'; continue; }
  let reason = 'no article found for: ' + candidates.join(' | ');
  let hit = null;
  for (const cand of candidates) {
    const rec = await summary(cand);
    if (rec.status !== 200 || !rec.body) { continue; }
    const b = rec.body;
    if (b.type !== 'standard') { reason = `'${b.title}' is type '${b.type}' — rejected (disambiguation/other)`; continue; }
    if ((REJECT_RESOLVED[g] || []).some(t => norm(t) === norm(b.title))) {
      reason = `candidate '${cand}' resolved to '${b.title}' — adjudicated as a different entity (parent org/namesake)`;
      continue;
    }
    if (GENERIC_TITLES.has(norm(b.title))) {
      reason = `candidate '${cand}' resolved to generic topic article '${b.title}' — not a specific organization/program`;
      continue;
    }
    const hay = [b.title, b.description, b.extract].join(' ');
    const rx = DOMAIN_RX[row.inst_type];
    if (rx && !rx.test(hay)) {
      reason = `'${b.title}' failed ${row.inst_type} domain plausibility — likely a namesake (desc: ${String(b.description || '').slice(0, 60)})`;
      continue;
    }
    const text = trimExtract(b.extract);
    if (text.length < 40) { reason = `'${b.title}' extract too thin (${text.length} chars)`; continue; }
    hit = {
      row, candidate: cand, resolvedTitle: b.title,
      exact: norm(b.title) === norm(cand),
      entry: {
        text,
        sourceTitle: b.title,
        sourceUrl: b.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(b.title.replace(/ /g, '_'))}`,
        license: 'CC BY-SA 4.0',
        retrieved: RETRIEVED,
      },
    };
    break;
  }
  if (hit) accepted[g] = hit; else skipped[g] = reason;
}

// ---- redirect-collision dedupe: one article, one row ----
const byTitle = {};
for (const [g, h] of Object.entries(accepted)) (byTitle[norm(h.resolvedTitle)] ||= []).push(g);
for (const [t, gs] of Object.entries(byTitle)) {
  if (gs.length < 2) continue;
  // keep: exact title match first, then best name similarity to the article title
  const score = g => (accepted[g].exact ? 100 : 0) +
    (norm(accepted[g].row.name).includes(t) || t.includes(norm(accepted[g].row.name)) ? 10 : 0);
  gs.sort((a, b) => score(b) - score(a) || a.localeCompare(b));
  const keep = gs[0];
  for (const g of gs.slice(1)) {
    skipped[g] = `redirects to '${accepted[g].resolvedTitle}' — already assigned to ${keep} (${accepted[keep].row.name}); a shared article would describe a different program`;
    delete accepted[g];
  }
}

// ---- outputs ----
const outJson = {};
for (const g of Object.keys(accepted).sort()) outJson[g] = accepted[g].entry;
writeFileSync(OUT_JSON, JSON.stringify(outJson, null, 1));

const lines = [
  '# Institution descriptions — Wikipedia match review',
  '',
  `Generated ${RETRIEVED} by \`scripts/fetch-institution-descriptions.mjs\`.`,
  'Source: en.wikipedia.org REST `/page/summary/` (extracts CC BY-SA 4.0, attributed per card).',
  'Gate: curated candidate titles only (no fuzzy search); summary type must be `standard`;',
  'per-inst_type domain plausibility regex; redirect-collision dedupe; hard-skips for',
  'internal instruments/roles/collections. Skip beats wrong.',
  '',
  'Deliberate phenomenon/event-article matches (the row is the investigation/program of',
  'exactly that phenomenon and the article covers it): INST-0004 → Green fireballs,',
  'INST-0034 → Ghost rockets, INST-0035 → Belgian UFO wave, INST-0041 → 1986 Brazilian',
  'UFO incident, INST-0117 → Hessdalen lights.',
  '',
  `**${Object.keys(accepted).length} MATCHED / ${Object.keys(skipped).length} SKIPPED of ${ROWS.length}**`,
  '',
];
for (const row of ROWS) {
  const g = row.gislink;
  if (accepted[g]) {
    const h = accepted[g];
    const via = h.exact ? '' : ` (via redirect from "${h.candidate}")`;
    lines.push(`- **${g} ${row.name}** — MATCHED → [${h.resolvedTitle}](${h.entry.sourceUrl})${via}`);
    lines.push(`  > ${h.entry.text.slice(0, 80)}…`);
  } else {
    lines.push(`- ${g} ${row.name} — SKIPPED: ${skipped[g]}`);
  }
}
writeFileSync(OUT_REVIEW, lines.join('\n') + '\n');

console.log(`[descriptions] matched ${Object.keys(accepted).length}, skipped ${Object.keys(skipped).length} (of ${ROWS.length})`);
console.log(`[descriptions] wrote ${OUT_JSON.replace(ROOT, '.')} and ${OUT_REVIEW.replace(ROOT, '.')}`);
