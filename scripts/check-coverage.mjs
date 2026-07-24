#!/usr/bin/env node
// fcATLAS Coverage Validator
// ----------------------------------------------------------------------------
// Validates the national finder datasets in git/data/*.json for jurisdiction
// completeness and county-level depth, plus the wiki tiddler geography layer
// (county/state cards by gislink, forbidden legacy fields). Generalizes the
// old nutrition-only check-all-states.js with a per-domain rule engine, FAIL
// vs WARN severities, a console summary table, JSON + optional markdown reports.
//
//   node scripts/check-coverage.mjs                 run all domains
//   node scripts/check-coverage.mjs --domain healthcare
//   node scripts/check-coverage.mjs --report        also write coverage-report.md
//
// Exit 1 if any FAIL-level rule breaks (missing jurisdictions where 56 expected,
// county coverage below floor, dangling FIPS, forbidden tiddler fields).
// Exit 0 otherwise (warnings allowed). Known-gap domains (independence,
// education, bill-of-rights) report but NEVER fail — they are tracked roadmap
// work and are marked WARN in the report.
//
// No dependencies; plain Node ESM. Style mirrors scripts/audit-tiddlers.mjs.

import { writeFile, mkdir, readFile, readdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

// ---------------------------------------------------------------------------
// Paths (mirror audit-tiddlers.mjs Windows-path resolution)
// ---------------------------------------------------------------------------
const projectRoot = resolve(new URL('..', import.meta.url).pathname.replace(/^\/(\w):/, '$1:'));
const dataDir = join(projectRoot, 'git', 'data');
const tiddlersDir = join(projectRoot, 'wiki-folder', 'tiddlers');
const outputDir = join(projectRoot, 'scripts', 'output');
const fipsLookupPath = join(projectRoot, 'dataSets', 'ATLASdata', 'US', 'county-fips-lookup.json');

// ---------------------------------------------------------------------------
// Expected-county reference.
// ----------------------------------------------------------------------------
// dataSets/ATLASdata/US/county-fips-lookup.json is the authoritative source the
// Oracle indexer (scripts/index-content.js ~line 36) uses. Its shape:
//   { metadata, stateFipsToAbbr:{ "47":"TN", ... },
//     stateAbbrToFips:{ "TN":"47", ... },
//     byStateAbbr:{ "TN": { "anderson":"47001", "anderson county":"47001", ... } } }
// byStateAbbr maps multiple county-name variants to the same 5-digit FIPS, so
// the EXPECTED county set per state is the set of DISTINCT FIPS values.
// We use this (Census national_county.txt, 3,235 counties) as the authority for
// the >=95% coverage floor — it is the same reference the rest of the project
// resolves county names against. UM (US Minor Outlying Islands, FIPS prefix 74)
// is present in the lookup but is NOT a fcATLAS jurisdiction and is excluded.
// ---------------------------------------------------------------------------
const TERRITORIES = ['PR', 'VI', 'GU', 'AS', 'MP'];
const EXCLUDE_ABBR = new Set(['UM']); // US Minor Outlying Islands — not a jurisdiction

let FIPS = { byStateAbbr: {}, stateAbbrToFips: {}, stateFipsToAbbr: {} };
function loadFips() {
  if (!existsSync(fipsLookupPath)) {
    console.error(`[check-coverage] FATAL: county-fips-lookup.json not found at ${fipsLookupPath}`);
    process.exit(2);
  }
  FIPS = JSON.parse(readFileSync(fipsLookupPath, 'utf8'));
}

// Distinct expected 5-digit FIPS for a jurisdiction abbr (empty set if unknown).
function expectedCountyFips(abbr) {
  const tbl = FIPS.byStateAbbr[abbr];
  if (!tbl) return new Set();
  return new Set(Object.values(tbl));
}
function expectedCount(abbr) { return expectedCountyFips(abbr).size; }

// The canonical 56 jurisdictions (50 states + DC + 5 territories).
function jurisdictions56() {
  return Object.keys(FIPS.byStateAbbr)
    .filter((a) => !EXCLUDE_ABBR.has(a))
    .sort();
}
function statePrefix(abbr) { return FIPS.stateAbbrToFips[abbr]; }
const COUNTY_FLOOR = 0.95; // >=95% county coverage

// ---------------------------------------------------------------------------
// Result accumulation
// ---------------------------------------------------------------------------
// Each domain produces { domain, knownGap, jurisdictions, jurisdictionsExpected,
//   countyDepth (string), gaps:[strings], issues:[{severity,msg}], status }.
// status: 'PASS' | 'WARN' | 'FAIL'.
const domainResults = [];

function loadData(file) {
  const p = join(dataDir, file);
  if (!existsSync(p)) return null;
  try { return JSON.parse(readFileSync(p, 'utf8')); }
  catch (e) { return { __parseError: e.message }; }
}

// Find county keys (5-digit FIPS) in a {} map, excluding the _statewide sentinel.
function countyKeys(obj) {
  if (!obj || typeof obj !== 'object') return [];
  return Object.keys(obj).filter((k) => k !== '_statewide');
}

// Dangling = a county key whose 2-digit prefix does not match the state's FIPS,
// or which is not a valid 5-digit numeric key.
function danglingFips(abbr, keys) {
  const prefix = statePrefix(abbr);
  const bad = [];
  for (const k of keys) {
    if (!/^\d{5}$/.test(k)) { bad.push(k); continue; }
    if (k.slice(0, 2) !== prefix) bad.push(k);
  }
  return bad;
}

// County coverage ratio against the expected set (state-level jurisdictions
// with 0 expected counties return ratio 1 so they never trip the floor).
// `ratio` is the raw (uncapped) value used for the floor test. `capped` is
// clamped to 1.0 for the summary average so an over-granular outlier (e.g. GU
// ships 19 villages where the Census lookup has 1 FIPS) can't inflate the mean.
function coverage(abbr, keys) {
  const exp = expectedCount(abbr);
  if (exp === 0) return { ratio: 1, capped: 1, found: keys.length, expected: 0 };
  // Only count keys that actually belong to the state for the ratio.
  const valid = keys.filter((k) => /^\d{5}$/.test(k) && k.slice(0, 2) === statePrefix(abbr));
  const ratio = valid.length / exp;
  return { ratio, capped: Math.min(1, ratio), found: valid.length, expected: exp };
}

// ---------------------------------------------------------------------------
// Per-domain validators
// ---------------------------------------------------------------------------
function pushResult(r) {
  // Roll up severity into status.
  const hasFail = r.issues.some((i) => i.severity === 'fail');
  const hasWarn = r.issues.some((i) => i.severity === 'warn');
  r.status = r.knownGap ? (hasWarn || true ? 'WARN' : 'PASS')
    : hasFail ? 'FAIL' : hasWarn ? 'WARN' : 'PASS';
  // Known-gap domains are always at most WARN.
  if (r.knownGap) r.status = 'WARN';
  domainResults.push(r);
}

const ALL = jurisdictions56;

function validateHealthcare() {
  const data = loadData('healthcare-finders.json');
  const r = { domain: 'healthcare', knownGap: false, issues: [], gaps: [], jurisdictionsExpected: 56 };
  if (!data || data.__parseError) {
    r.issues.push({ severity: 'fail', msg: `cannot load healthcare-finders.json: ${data ? data.__parseError : 'missing'}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  const states = Object.keys(data).filter((k) => k !== '_national');
  r.jurisdictions = states.length;
  if (!data._national) r.issues.push({ severity: 'fail', msg: 'missing _national block' });

  const missing = ALL().filter((a) => !data[a]);
  if (missing.length) r.issues.push({ severity: 'fail', msg: `${missing.length} jurisdiction(s) missing: ${missing.join(', ')}` });
  for (const m of missing) r.gaps.push(`missing jurisdiction: ${m}`);

  let totalCounty = 0; let depthSum = 0; let depthN = 0;
  for (const abbr of ALL()) {
    const st = data[abbr]; if (!st) continue;
    if (!Array.isArray(st.state) || st.state.length < 3)
      r.issues.push({ severity: 'fail', msg: `${abbr}: state[] has ${st.state ? st.state.length : 0} entries (need >=3)` });
    const keys = countyKeys(st.counties);
    totalCounty += keys.length;
    const dangle = danglingFips(abbr, keys);
    if (dangle.length) {
      r.issues.push({ severity: 'fail', msg: `${abbr}: ${dangle.length} dangling county FIPS (e.g. ${dangle.slice(0, 3).join(', ')})` });
      r.gaps.push(`${abbr}: dangling FIPS ${dangle.slice(0, 5).join(', ')}${dangle.length > 5 ? ` +${dangle.length - 5}` : ''}`);
    }
    const cov = coverage(abbr, keys);
    depthSum += cov.capped; depthN++;
    if (cov.ratio < COUNTY_FLOOR) {
      r.issues.push({ severity: 'fail', msg: `${abbr}: county coverage ${cov.found}/${cov.expected} (${(cov.ratio * 100).toFixed(0)}%) below 95%` });
      r.gaps.push(`${abbr}: ${cov.found}/${cov.expected} counties (${(cov.ratio * 100).toFixed(0)}%)`);
    }
  }
  r.countyDepth = `${totalCounty} entries, avg ${(depthSum / Math.max(1, depthN) * 100).toFixed(0)}%`;
  pushResult(r);
}

function validateChildcare() {
  const data = loadData('childcare-assistance.json');
  const r = { domain: 'childcare', knownGap: false, issues: [], gaps: [], jurisdictionsExpected: 56 };
  if (!data || data.__parseError) {
    r.issues.push({ severity: 'fail', msg: `cannot load childcare-assistance.json: ${data ? data.__parseError : 'missing'}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  const states = Object.keys(data).filter((k) => k !== '_national');
  r.jurisdictions = states.length;
  if (!data._national) r.issues.push({ severity: 'fail', msg: 'missing _national block' });

  const missing = ALL().filter((a) => !data[a]);
  if (missing.length) r.issues.push({ severity: 'fail', msg: `${missing.length} jurisdiction(s) missing: ${missing.join(', ')}` });
  for (const m of missing) r.gaps.push(`missing jurisdiction: ${m}`);

  let totalCounty = 0; let depthSum = 0; let depthN = 0; const noProviders = [];
  for (const abbr of ALL()) {
    const st = data[abbr]; if (!st) continue;
    for (const k of ['ccap', 'headStart', 'prek']) {
      if (!Array.isArray(st[k]) || st[k].length < 1)
        r.issues.push({ severity: 'fail', msg: `${abbr}: ${k}[] empty or missing` });
    }
    if (!st.ccrr || typeof st.ccrr !== 'object')
      r.issues.push({ severity: 'fail', msg: `${abbr}: ccrr{} missing` });
    else if (!st.ccrr._statewide)
      r.issues.push({ severity: 'warn', msg: `${abbr}: ccrr._statewide missing` });
    if (!Array.isArray(st.providers) || st.providers.length === 0) noProviders.push(abbr);

    const keys = countyKeys(st.ccrr);
    totalCounty += keys.length;
    const dangle = danglingFips(abbr, keys);
    if (dangle.length) {
      r.issues.push({ severity: 'fail', msg: `${abbr}: ${dangle.length} dangling ccrr FIPS (e.g. ${dangle.slice(0, 3).join(', ')})` });
      r.gaps.push(`${abbr}: dangling FIPS ${dangle.slice(0, 5).join(', ')}${dangle.length > 5 ? ` +${dangle.length - 5}` : ''}`);
    }
    const cov = coverage(abbr, keys);
    depthSum += cov.capped; depthN++;
    if (cov.ratio < COUNTY_FLOOR) {
      r.issues.push({ severity: 'fail', msg: `${abbr}: ccrr coverage ${cov.found}/${cov.expected} (${(cov.ratio * 100).toFixed(0)}%) below 95%` });
      r.gaps.push(`${abbr}: ${cov.found}/${cov.expected} ccrr counties (${(cov.ratio * 100).toFixed(0)}%)`);
    }
  }
  if (noProviders.length)
    r.issues.push({ severity: 'warn', msg: `${noProviders.length} jurisdiction(s) without providers[]: ${noProviders.join(', ')}` });
  r.countyDepth = `${totalCounty} ccrr, avg ${(depthSum / Math.max(1, depthN) * 100).toFixed(0)}%`;
  pushResult(r);
}

function validateNutrition() {
  const data = loadData('nutrition-finders.json');
  const r = { domain: 'nutrition', knownGap: false, issues: [], gaps: [], jurisdictionsExpected: 56 };
  if (!data || data.__parseError) {
    r.issues.push({ severity: 'fail', msg: `cannot load nutrition-finders.json: ${data ? data.__parseError : 'missing'}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  const states = Object.keys(data).filter((k) => k !== '_national');
  r.jurisdictions = states.length;

  const missing = ALL().filter((a) => !data[a]);
  if (missing.length) r.issues.push({ severity: 'fail', msg: `${missing.length} jurisdiction(s) missing: ${missing.join(', ')}` });
  for (const m of missing) r.gaps.push(`missing jurisdiction: ${m}`);

  let totalCounty = 0; let depthSum = 0; let depthN = 0;
  for (const abbr of ALL()) {
    const st = data[abbr]; if (!st) continue;
    // schoolMeals is required everywhere. wic/snap are required for the 50 states
    // + DC + PR, but AS/GU/MP/VI run NAP block grants instead of standard
    // WIC/SNAP and legitimately ship empty wic[]/snap[] (verified 2026-06-11),
    // so for those four it is WARN, not FAIL.
    const isNapTerritory = ['AS', 'GU', 'MP', 'VI'].includes(abbr);
    if (!Array.isArray(st.schoolMeals) || st.schoolMeals.length < 1)
      r.issues.push({ severity: 'fail', msg: `${abbr}: schoolMeals[] empty or missing` });
    for (const k of ['wic', 'snap']) {
      if (!Array.isArray(st[k]) || st[k].length < 1)
        r.issues.push({ severity: isNapTerritory ? 'warn' : 'fail', msg: `${abbr}: ${k}[] empty or missing${isNapTerritory ? ' (NAP territory)' : ''}` });
    }
    if (!st.foodBanks || typeof st.foodBanks !== 'object')
      r.issues.push({ severity: 'fail', msg: `${abbr}: foodBanks{} missing` });

    const keys = countyKeys(st.foodBanks);
    totalCounty += keys.length;
    const dangle = danglingFips(abbr, keys);
    if (dangle.length) {
      r.issues.push({ severity: 'fail', msg: `${abbr}: ${dangle.length} dangling foodBanks FIPS (e.g. ${dangle.slice(0, 3).join(', ')})` });
      r.gaps.push(`${abbr}: dangling FIPS ${dangle.slice(0, 5).join(', ')}${dangle.length > 5 ? ` +${dangle.length - 5}` : ''}`);
    }
    // Territories are state-level in nutrition (foodBanks served via _statewide
    // entry, no per-county mapping). Exempt them from the county floor.
    if (!TERRITORIES.includes(abbr)) {
      const cov = coverage(abbr, keys);
      depthSum += cov.capped; depthN++;
      if (cov.ratio < COUNTY_FLOOR) {
        r.issues.push({ severity: 'fail', msg: `${abbr}: foodBanks coverage ${cov.found}/${cov.expected} (${(cov.ratio * 100).toFixed(0)}%) below 95%` });
        r.gaps.push(`${abbr}: ${cov.found}/${cov.expected} foodBanks counties (${(cov.ratio * 100).toFixed(0)}%)`);
      }
    }
  }
  r.countyDepth = `${totalCounty} foodBanks, avg ${(depthSum / Math.max(1, depthN) * 100).toFixed(0)}% (terr. state-level)`;
  pushResult(r);
}

function validateIndependence() {
  const data = loadData('independence-resources.json');
  const r = { domain: 'independence', knownGap: true, issues: [], gaps: [], jurisdictionsExpected: 56 };
  if (!data || data.__parseError) {
    r.issues.push({ severity: 'warn', msg: `cannot load independence-resources.json: ${data ? data.__parseError : 'missing'}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  if (!data._national) r.issues.push({ severity: 'warn', msg: 'missing _national block' });
  const states = Object.keys(data).filter((k) => k !== '_national');
  r.jurisdictions = states.length;
  const present = ALL().filter((a) => data[a]);
  const missing = ALL().filter((a) => !data[a]);
  const pct = (present.length / 56 * 100).toFixed(0);
  r.issues.push({ severity: 'warn', msg: `${present.length}/56 jurisdictions present (${pct}%) — known gap, building out` });
  for (const m of missing) r.gaps.push(`not yet built: ${m}`);

  let depthSum = 0; let depthN = 0;
  for (const abbr of present) {
    const st = data[abbr];
    if (!Array.isArray(st.state) || st.state.length < 8)
      r.issues.push({ severity: 'warn', msg: `${abbr}: state[] has ${st.state ? st.state.length : 0} entries (target >=8)` });
    const keys = countyKeys(st.counties);
    const cov = coverage(abbr, keys);
    depthSum += cov.capped; depthN++;
    if (cov.ratio < 0.60)
      r.issues.push({ severity: 'warn', msg: `${abbr}: county coverage ${cov.found}/${cov.expected} (${(cov.ratio * 100).toFixed(0)}%) below 60% target` });
  }
  r.countyDepth = `${present.length}/56 present, avg ${(depthSum / Math.max(1, depthN) * 100).toFixed(0)}% counties`;
  pushResult(r);
}

function validateEducation() {
  const data = loadData('education-finders.json');
  const r = { domain: 'education', knownGap: true, issues: [], gaps: [], jurisdictionsExpected: 56 };
  if (!data || data.__parseError) {
    r.issues.push({ severity: 'warn', msg: `cannot load education-finders.json: ${data ? data.__parseError : 'missing'}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  const states = Object.keys(data).filter((k) => k !== '_national');
  r.jurisdictions = states.length;
  let withCounties = 0;
  for (const abbr of states) {
    const st = data[abbr];
    if (st && countyKeys(st.counties).length > 0) withCounties++;
  }
  const missing = ALL().filter((a) => !data[a]);
  r.issues.push({ severity: 'warn', msg: `report-only stub: ${states.length}/56 jurisdictions, ${withCounties} with county entries` });
  for (const m of missing) r.gaps.push(`not present: ${m}`);
  r.countyDepth = `${withCounties} states with county entries (stub)`;
  pushResult(r);
}

function validateHomeVisiting() {
  const data = loadData('home-visiting.json');
  const r = { domain: 'home-visiting', knownGap: false, issues: [], gaps: [], jurisdictionsExpected: 56 };
  if (!data || data.__parseError) {
    r.issues.push({ severity: 'fail', msg: `cannot load home-visiting.json: ${data ? data.__parseError : 'missing'}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  if (!Array.isArray(data._national) || data._national.length === 0)
    r.issues.push({ severity: 'fail', msg: 'missing or empty _national[] block' });
  const states = Object.keys(data).filter((k) => k !== '_national');
  r.jurisdictions = states.length;

  const missing = ALL().filter((a) => !data[a]);
  if (missing.length) r.issues.push({ severity: 'fail', msg: `${missing.length} jurisdiction(s) missing: ${missing.join(', ')}` });
  for (const m of missing) r.gaps.push(`missing jurisdiction: ${m}`);

  // Home visiting is intentionally SPARSE — only NFN/HANDS/MIHP publish county
  // service areas; the rest is state-presence or national-network. No county
  // floor. But every jurisdiction must have a name, any county FIPS present must
  // be valid + in-state, and a missing stateProgram is a WARN (filled by the
  // MIECHV research pass), never a FAIL.
  let totalCounty = 0; const noProgram = [];
  for (const abbr of ALL()) {
    const st = data[abbr]; if (!st) continue;
    if (!st.name) r.issues.push({ severity: 'fail', msg: `${abbr}: missing name` });
    if (!st.stateProgram) noProgram.push(abbr);
    const keys = countyKeys(st.counties);
    totalCounty += keys.length;
    const dangle = danglingFips(abbr, keys);
    if (dangle.length) {
      r.issues.push({ severity: 'fail', msg: `${abbr}: ${dangle.length} dangling county FIPS (e.g. ${dangle.slice(0, 3).join(', ')})` });
      r.gaps.push(`${abbr}: dangling FIPS ${dangle.slice(0, 5).join(', ')}${dangle.length > 5 ? ` +${dangle.length - 5}` : ''}`);
    }
  }
  if (noProgram.length)
    r.issues.push({ severity: 'warn', msg: `${noProgram.length} jurisdiction(s) without a stateProgram: ${noProgram.join(', ')}` });
  r.countyDepth = `${totalCounty} county entries (sparse by design); ${56 - noProgram.length}/56 with state program`;
  pushResult(r);
}

// Crisis hotlines: data is { _meta, _national:[...], ST:[...] } where each ST is an ARRAY of
// lines (category, coverage, optional fips). Intentionally SPARSE — crisis categories vary wildly
// by jurisdiction, so there is NO county floor. Structural + FIPS-integrity checks only; a
// jurisdiction lacking the new emergency_housing category is a WARN (never a FAIL).
function validateHotlines() {
  const data = loadData('hotlines.json');
  const r = { domain: 'hotlines', knownGap: false, issues: [], gaps: [], jurisdictionsExpected: 56 };
  if (!data || data.__parseError) {
    r.issues.push({ severity: 'fail', msg: `cannot load hotlines.json: ${data ? data.__parseError : 'missing'}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  if (!Array.isArray(data._national) || data._national.length === 0)
    r.issues.push({ severity: 'fail', msg: 'missing or empty _national[] block' });
  if (!data._meta || !Array.isArray(data._meta.categoryOrder) || !data._meta.categoryLabels)
    r.issues.push({ severity: 'fail', msg: 'missing _meta.categoryOrder / categoryLabels (handler needs these)' });

  const states = Object.keys(data).filter((k) => k !== '_national' && k !== '_meta');
  r.jurisdictions = states.length;
  const missing = ALL().filter((a) => !data[a]);
  if (missing.length) r.issues.push({ severity: 'fail', msg: `${missing.length} jurisdiction(s) missing: ${missing.join(', ')}` });
  for (const m of missing) r.gaps.push(`missing jurisdiction: ${m}`);

  let subFips = 0, ehCount = 0; const noEH = [];
  for (const abbr of ALL()) {
    const arr = data[abbr]; if (!Array.isArray(arr)) continue;
    arr.forEach((e, i) => {
      if (!e.name) r.issues.push({ severity: 'fail', msg: `${abbr}[${i}]: entry missing name` });
      if (!e.category) r.issues.push({ severity: 'fail', msg: `${abbr}: entry "${e.name || i}" missing category` });
      else if (!data._meta || !data._meta.categoryLabels || !data._meta.categoryLabels[e.category])
        r.issues.push({ severity: 'warn', msg: `${abbr}: entry "${e.name}" has unlabeled category "${e.category}"` });
    });
    const fipsKeys = [];
    arr.forEach((e) => { if (Array.isArray(e.fips)) e.fips.forEach((f) => fipsKeys.push(f)); });
    subFips += fipsKeys.length;
    const dangle = danglingFips(abbr, fipsKeys);
    if (dangle.length) {
      r.issues.push({ severity: 'fail', msg: `${abbr}: ${dangle.length} dangling sub-state FIPS (e.g. ${dangle.slice(0, 3).join(', ')})` });
      r.gaps.push(`${abbr}: dangling FIPS ${dangle.slice(0, 5).join(', ')}${dangle.length > 5 ? ` +${dangle.length - 5}` : ''}`);
    }
    if (arr.some((e) => e.category === 'emergency_housing')) ehCount++; else noEH.push(abbr);
  }
  if (noEH.length)
    r.issues.push({ severity: 'warn', msg: `${noEH.length} jurisdiction(s) without an emergency_housing line: ${noEH.join(', ')}` });
  r.countyDepth = `${subFips} sub-state FIPS refs (sparse by design); emergency_housing in ${ehCount}/56`;
  pushResult(r);
}

// Vital Records: data is { _meta, _national:[...], ST:[...] } where each ST is an ARRAY of
// government offices (coverage state|county|city, issuesBirth, optional fips on county/city rows).
// Intentionally SPARSE — county depth is best-effort for delegating states and county cards inherit
// the state office, so there is NO county floor. Structural + FIPS-integrity checks; a jurisdiction
// lacking a central state-office row is a WARN (every jurisdiction should have one), never a FAIL.
function validateVitalRecords() {
  const data = loadData('vital-records.json');
  const r = { domain: 'vital-records', knownGap: false, issues: [], gaps: [], jurisdictionsExpected: 56 };
  if (!data || data.__parseError) {
    r.issues.push({ severity: 'fail', msg: `cannot load vital-records.json: ${data ? data.__parseError : 'missing'}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  if (!Array.isArray(data._national) || data._national.length === 0)
    r.issues.push({ severity: 'fail', msg: 'missing or empty _national[] block' });

  const states = Object.keys(data).filter((k) => k !== '_national' && k !== '_meta');
  r.jurisdictions = states.length;
  const missing = ALL().filter((a) => !data[a]);
  if (missing.length) r.issues.push({ severity: 'fail', msg: `${missing.length} jurisdiction(s) missing: ${missing.join(', ')}` });
  for (const m of missing) r.gaps.push(`missing jurisdiction: ${m}`);

  let subFips = 0, birthYes = 0; const noStateOffice = [];
  for (const abbr of ALL()) {
    const arr = data[abbr]; if (!Array.isArray(arr)) continue;
    if (!arr.some((e) => e.coverage === 'state')) noStateOffice.push(abbr);
    arr.forEach((e, i) => {
      if (!e.name) r.issues.push({ severity: 'fail', msg: `${abbr}[${i}]: entry missing name` });
      if (e.issuesBirth === 'yes') birthYes++;
    });
    const fipsKeys = [];
    arr.forEach((e) => { if (Array.isArray(e.fips)) e.fips.forEach((f) => fipsKeys.push(f)); });
    subFips += fipsKeys.length;
    const dangle = danglingFips(abbr, fipsKeys);
    if (dangle.length) {
      r.issues.push({ severity: 'fail', msg: `${abbr}: ${dangle.length} dangling sub-state FIPS (e.g. ${dangle.slice(0, 3).join(', ')})` });
      r.gaps.push(`${abbr}: dangling FIPS ${dangle.slice(0, 5).join(', ')}${dangle.length > 5 ? ` +${dangle.length - 5}` : ''}`);
    }
  }
  if (noStateOffice.length)
    r.issues.push({ severity: 'warn', msg: `${noStateOffice.length} jurisdiction(s) without a central state-office row: ${noStateOffice.join(', ')}` });
  r.countyDepth = `${subFips} sub-state FIPS refs (sparse by design); ${56 - noStateOffice.length}/56 with a central office; ${birthYes} state/local offices issue birth certs`;
  pushResult(r);
}

function validateEarlyIntervention() {
  const data = loadData('early-intervention.json');
  const r = { domain: 'early-intervention', knownGap: false, issues: [], gaps: [], jurisdictionsExpected: 56 };
  if (!data || data.__parseError) {
    r.issues.push({ severity: 'fail', msg: `cannot load early-intervention.json: ${data ? data.__parseError : 'missing'}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  if (!Array.isArray(data._national) || data._national.length === 0)
    r.issues.push({ severity: 'fail', msg: 'missing or empty _national[] block' });
  const states = Object.keys(data).filter((k) => k !== '_national');
  r.jurisdictions = states.length;

  const missing = ALL().filter((a) => !data[a]);
  if (missing.length) r.issues.push({ severity: 'fail', msg: `${missing.length} jurisdiction(s) missing: ${missing.join(', ')}` });
  for (const m of missing) r.gaps.push(`missing jurisdiction: ${m}`);

  // Every Part C program is STATEWIDE — no county depth. Each jurisdiction needs a
  // name, a program with a name + URL, and an agency. referral/phone are optional.
  // unverified program URLs (bot-hostile gov hosts) are a WARN, never a FAIL.
  const unverified = [];
  for (const abbr of ALL()) {
    const st = data[abbr]; if (!st) continue;
    if (!st.name) r.issues.push({ severity: 'fail', msg: `${abbr}: missing name` });
    if (!st.program || !st.program.name || !st.program.url)
      r.issues.push({ severity: 'fail', msg: `${abbr}: program name/url missing` });
    else if (!st.program.agency)
      r.issues.push({ severity: 'warn', msg: `${abbr}: program agency missing` });
    if (st.program && st.program.verified === false) unverified.push(abbr);
  }
  if (unverified.length)
    r.issues.push({ severity: 'warn', msg: `${unverified.length} program URL(s) unverified at last build (bot-hostile hosts): ${unverified.join(', ')}` });
  const withReferral = ALL().filter((a) => data[a] && data[a].referral).length;
  const withPhone = ALL().filter((a) => data[a] && data[a].phone).length;
  r.countyDepth = `statewide programs only; ${withReferral}/56 with referral link, ${withPhone}/56 with phone`;
  pushResult(r);
}

function validateFosterAdopt() {
  const data = loadData('foster-adopt.json');
  const r = { domain: 'foster-adopt', knownGap: false, issues: [], gaps: [], jurisdictionsExpected: 56 };
  if (!data || data.__parseError) {
    r.issues.push({ severity: 'fail', msg: `cannot load foster-adopt.json: ${data ? data.__parseError : 'missing'}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  if (!data._national) r.issues.push({ severity: 'fail', msg: 'missing _national block' });
  const states = Object.keys(data).filter((k) => k !== '_national');
  r.jurisdictions = states.length;
  const missing = ALL().filter((a) => !data[a]);
  if (missing.length) r.issues.push({ severity: 'fail', msg: `${missing.length} jurisdiction(s) missing: ${missing.join(', ')}` });
  for (const m of missing) r.gaps.push(`missing jurisdiction: ${m}`);

  for (const abbr of ALL()) {
    const st = data[abbr]; if (!st) continue;
    if (!st.agency) r.issues.push({ severity: 'fail', msg: `${abbr}: agency missing` });
    if (!Array.isArray(st.foster) || st.foster.length < 1) r.issues.push({ severity: 'fail', msg: `${abbr}: foster[] empty` });
    if (!Array.isArray(st.adopt) || st.adopt.length < 1) r.issues.push({ severity: 'fail', msg: `${abbr}: adopt[] empty` });
  }
  r.countyDepth = 'state-level only';
  pushResult(r);
}

function validateBillOfRights() {
  const data = loadData('bill-of-rights.json');
  const r = { domain: 'bill-of-rights', knownGap: true, issues: [], gaps: [], jurisdictionsExpected: 53 };
  if (!data || data.__parseError) {
    r.issues.push({ severity: 'warn', msg: `cannot load bill-of-rights.json: ${data ? data.__parseError : 'missing'}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  const states = Object.keys(data).filter((k) => k !== '_national');
  r.jurisdictions = states.length;
  const cat = { fosterParent: 0, fosterYouth: 0, birthParent: 0 };
  for (const abbr of states) {
    const st = data[abbr];
    for (const c of Object.keys(cat)) {
      if (Array.isArray(st[c]) && st[c].length > 0) cat[c]++;
    }
  }
  r.issues.push({ severity: 'warn', msg: `report-only: ${states.length} jurisdictions (53 expected); fosterParent ${cat.fosterParent}, fosterYouth ${cat.fosterYouth}, birthParent ${cat.birthParent}` });
  const missing = ALL().filter((a) => !data[a]);
  for (const m of missing) r.gaps.push(`not present: ${m}`);
  r.countyDepth = `FP ${cat.fosterParent} / FY ${cat.fosterYouth} / BP ${cat.birthParent}`;
  pushResult(r);
}

function validateElectedOfficials() {
  const data = loadData('elected-officials.json');
  const r = { domain: 'elected-officials', knownGap: false, issues: [], gaps: [], jurisdictionsExpected: 56 };
  if (!data || data.__parseError) {
    r.issues.push({ severity: 'fail', msg: `cannot load elected-officials.json: ${data ? data.__parseError : 'missing'}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  if (!data._national) r.issues.push({ severity: 'fail', msg: 'missing _national block' });
  const states = Object.keys(data).filter((k) => k !== '_national');
  r.jurisdictions = states.length;
  const missing = ALL().filter((a) => !data[a]);
  if (missing.length) r.issues.push({ severity: 'fail', msg: `${missing.length} jurisdiction(s) missing: ${missing.join(', ')}` });
  for (const m of missing) r.gaps.push(`missing jurisdiction: ${m}`);

  let depthSum = 0; let depthN = 0; const noLeg = [];
  for (const abbr of ALL()) {
    const st = data[abbr]; if (!st) continue;
    if (!st.federal || typeof st.federal !== 'object')
      r.issues.push({ severity: 'fail', msg: `${abbr}: federal{} missing` });
    if (!st.state || typeof st.state !== 'object')
      r.issues.push({ severity: 'fail', msg: `${abbr}: state{} missing` });

    // State legislator count (senate + house). 0 -> WARN (Nebraska unicameral
    // not yet populated; DC + territories have no state legislature).
    const senate = (st.state && Array.isArray(st.state.senate)) ? st.state.senate.length : 0;
    const house = (st.state && Array.isArray(st.state.house)) ? st.state.house.length : 0;
    if (senate + house === 0) noLeg.push(abbr);

    // byCounty coverage >=95% for the 50 states + DC (territories exempt).
    const keys = countyKeys(st.byCounty);
    const dangle = danglingFips(abbr, keys);
    if (dangle.length)
      r.issues.push({ severity: 'fail', msg: `${abbr}: ${dangle.length} dangling byCounty FIPS (e.g. ${dangle.slice(0, 3).join(', ')})` });
    if (!TERRITORIES.includes(abbr)) {
      const cov = coverage(abbr, keys);
      depthSum += cov.capped; depthN++;
      if (cov.ratio < COUNTY_FLOOR) {
        r.issues.push({ severity: 'fail', msg: `${abbr}: byCounty coverage ${cov.found}/${cov.expected} (${(cov.ratio * 100).toFixed(0)}%) below 95%` });
        r.gaps.push(`${abbr}: ${cov.found}/${cov.expected} byCounty (${(cov.ratio * 100).toFixed(0)}%)`);
      }
    }
  }
  if (noLeg.length)
    r.issues.push({ severity: 'warn', msg: `${noLeg.length} jurisdiction(s) with 0 state legislators: ${noLeg.join(', ')} (Nebraska/DC/territory class)` });
  r.countyDepth = `byCounty avg ${(depthSum / Math.max(1, depthN) * 100).toFixed(0)}% (states+DC)`;
  pushResult(r);
}

// ---------------------------------------------------------------------------
// Wiki tiddler checks (separate result, always FAIL-capable)
// ---------------------------------------------------------------------------
const FORBIDDEN_FIELDS = ['county-seat', 'cesium-asset-id', 'population'];
const FORBIDDEN_RE = new RegExp(`^(?:${FORBIDDEN_FIELDS.join('|')}):`, 'm');

async function walkTid(dir, acc) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return acc; }
  for (const ent of entries) {
    const full = join(dir, ent.name);
    if (ent.isDirectory()) await walkTid(full, acc);
    else if (ent.isFile() && ent.name.endsWith('.tid')) acc.push(full);
  }
  return acc;
}

async function validateTiddlers() {
  const r = { domain: 'wiki-tiddlers', knownGap: false, issues: [], gaps: [], jurisdictionsExpected: 56 };
  if (!existsSync(tiddlersDir)) {
    r.issues.push({ severity: 'fail', msg: `tiddlers dir not found: ${tiddlersDir}` });
    r.jurisdictions = 0; r.countyDepth = '—'; return pushResult(r);
  }
  const files = await walkTid(tiddlersDir, []);
  let county5 = 0; let state2 = 0; let forbidden = 0;
  const byPrefix = {};
  const forbiddenFiles = [];
  for (const f of files) {
    let raw;
    try { raw = await readFile(f, 'utf8'); } catch { continue; }
    const head = raw.replace(/\r\n/g, '\n').split('\n\n')[0];
    // County card = gislink is EXACTLY a 5-digit FIPS (value end-of-line). The
    // trailing $ is essential: domain cards (47037-CASA, 47037-JuvCourt,
    // 47037-PA-1) start with 5 digits and would otherwise inflate the count.
    const m5 = head.match(/^gislink:\s*(\d{5})\s*$/m);
    if (m5) { county5++; const p = m5[1].slice(0, 2); byPrefix[p] = (byPrefix[p] || 0) + 1; }
    const m2 = head.match(/^gislink:\s*(\d{2})\s*$/m);
    if (m2) state2++;
    if (FORBIDDEN_RE.test(head)) { forbidden++; forbiddenFiles.push(f.slice(projectRoot.length + 1)); }
  }

  // County cards >= 3,140.
  if (county5 < 3140)
    r.issues.push({ severity: 'fail', msg: `only ${county5} county cards (5-digit gislink); expected >=3140` });
  // Every state prefix that should have county cards must have >=1. The four
  // NAP micro-territories (AS/GU/MP/VI) were never built out with per-district
  // geography tiddlers (verified 2026-06-11 — they exist only at the state/
  // _statewide level), so a 0 there is WARN, not FAIL. Any of the 50 states +
  // DC + PR with 0 county cards is a real regression -> FAIL.
  const NO_COUNTY_CARD_TERRITORIES = new Set(['AS', 'GU', 'MP', 'VI']);
  const expectedPrefixes = jurisdictions56().map(statePrefix);
  const zeroPrefixes = expectedPrefixes.filter((p) => !byPrefix[p]);
  if (zeroPrefixes.length) {
    const abbrs = zeroPrefixes.map((p) => FIPS.stateFipsToAbbr[p] || p);
    const failAbbrs = abbrs.filter((a) => !NO_COUNTY_CARD_TERRITORIES.has(a));
    const warnAbbrs = abbrs.filter((a) => NO_COUNTY_CARD_TERRITORIES.has(a));
    if (failAbbrs.length)
      r.issues.push({ severity: 'fail', msg: `${failAbbrs.length} state prefix(es) with 0 county cards: ${failAbbrs.join(', ')}` });
    if (warnAbbrs.length)
      r.issues.push({ severity: 'warn', msg: `${warnAbbrs.length} micro-territory(ies) with 0 county cards (state-level only): ${warnAbbrs.join(', ')}` });
    for (const a of abbrs) r.gaps.push(`0 county cards: ${a}${NO_COUNTY_CARD_TERRITORIES.has(a) ? ' (state-level territory)' : ''}`);
  }
  // State cards: 56 with 2-digit gislink.
  if (state2 !== 56)
    r.issues.push({ severity: state2 < 56 ? 'fail' : 'warn', msg: `${state2} state cards (2-digit gislink); expected 56` });
  // Forbidden legacy fields removed 2026-06-11.
  if (forbidden > 0) {
    r.issues.push({ severity: 'fail', msg: `${forbidden} tiddler(s) still carry forbidden legacy field(s) (${FORBIDDEN_FIELDS.join('/')})` });
    for (const ff of forbiddenFiles.slice(0, 20)) r.gaps.push(`forbidden field: ${ff}`);
    if (forbiddenFiles.length > 20) r.gaps.push(`+${forbiddenFiles.length - 20} more forbidden-field tiddlers`);
  }

  r.jurisdictions = state2;
  r.countyDepth = `${county5} county cards, ${state2} state cards, ${forbidden} forbidden-field`;
  r._byPrefix = byPrefix; r._totalTid = files.length;
  pushResult(r);
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------
const STATUS_ICON = { PASS: 'PASS', WARN: 'WARN ⚠', FAIL: 'FAIL ✗' };

function consoleSummary() {
  console.log('');
  console.log('  Domain              Jurisdictions   County depth                         Status');
  console.log('  ' + '-'.repeat(94));
  for (const r of domainResults) {
    const dom = r.domain.padEnd(18);
    const jur = `${r.jurisdictions}/${r.jurisdictionsExpected}`.padEnd(15);
    const depth = (r.countyDepth || '').slice(0, 35).padEnd(36);
    const status = STATUS_ICON[r.status] || r.status;
    console.log(`  ${dom}  ${jur} ${depth} ${status}`);
  }
  console.log('  ' + '-'.repeat(94));
}

function capList(arr, cap = 20) {
  if (arr.length <= cap) return arr.slice();
  return arr.slice(0, cap).concat([`+${arr.length - cap} more`]);
}

function buildMarkdown(runMeta) {
  const lines = [];
  lines.push('# fcATLAS Coverage Report', '');
  lines.push(`- **Run at:** ${runMeta.timestamp}`);
  lines.push(`- **County reference:** \`dataSets/ATLASdata/US/county-fips-lookup.json\` (Census national_county.txt, distinct FIPS per jurisdiction)`);
  lines.push(`- **County floor:** ${(COUNTY_FLOOR * 100).toFixed(0)}% (territories exempt where noted)`);
  lines.push('');
  lines.push('| Domain | Jurisdictions | County depth | Gaps | Status |');
  lines.push('|---|---|---|---|---|');
  for (const r of domainResults) {
    const gapCount = r.gaps.length;
    const mark = r.knownGap ? ' ⚠ (known gap)' : '';
    lines.push(`| ${r.domain}${mark} | ${r.jurisdictions}/${r.jurisdictionsExpected} | ${r.countyDepth || '—'} | ${gapCount} | ${r.status} |`);
  }
  lines.push('');
  lines.push('## Detail', '');
  for (const r of domainResults) {
    lines.push(`### ${r.domain} — ${r.status}${r.knownGap ? ' ⚠ (known gap, never fails)' : ''}`, '');
    if (r.issues.length === 0) {
      lines.push('- No issues.', '');
    } else {
      for (const i of r.issues) lines.push(`- **${i.severity.toUpperCase()}** — ${i.msg}`);
      lines.push('');
    }
    if (r.gaps.length) {
      lines.push('Gaps:');
      for (const g of capList(r.gaps)) lines.push(`- ${g}`);
      lines.push('');
    }
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
const DOMAIN_FNS = {
  healthcare: validateHealthcare,
  childcare: validateChildcare,
  nutrition: validateNutrition,
  independence: validateIndependence,
  education: validateEducation,
  'foster-adopt': validateFosterAdopt,
  'home-visiting': validateHomeVisiting,
  'early-intervention': validateEarlyIntervention,
  hotlines: validateHotlines,
  'vital-records': validateVitalRecords,
  'bill-of-rights': validateBillOfRights,
  'elected-officials': validateElectedOfficials,
};

async function main() {
  const args = process.argv.slice(2);
  const wantReport = args.includes('--report');
  const domIdx = args.indexOf('--domain');
  const onlyDomain = domIdx !== -1 ? args[domIdx + 1] : null;

  loadFips();
  if (!existsSync(outputDir)) await mkdir(outputDir, { recursive: true });

  if (onlyDomain) {
    if (!DOMAIN_FNS[onlyDomain]) {
      console.error(`[check-coverage] unknown domain "${onlyDomain}". Valid: ${Object.keys(DOMAIN_FNS).join(', ')}`);
      process.exit(2);
    }
    DOMAIN_FNS[onlyDomain]();
  } else {
    for (const fn of Object.values(DOMAIN_FNS)) fn();
    await validateTiddlers();
  }

  consoleSummary();

  // Per-domain warning / failure detail to console.
  for (const r of domainResults) {
    const fails = r.issues.filter((i) => i.severity === 'fail');
    const warns = r.issues.filter((i) => i.severity === 'warn');
    if (fails.length && !r.knownGap) {
      console.log(`\n  [${r.domain}] FAIL:`);
      for (const f of fails.slice(0, 20)) console.log(`    ✗ ${f.msg}`);
      if (fails.length > 20) console.log(`    +${fails.length - 20} more`);
    }
    if (warns.length) {
      console.log(`\n  [${r.domain}] WARN:`);
      for (const w of warns.slice(0, 20)) console.log(`    ⚠ ${w.msg}`);
    }
  }

  const runMeta = { timestamp: new Date().toISOString(), domainsRun: onlyDomain || 'all' };
  const anyFail = domainResults.some((r) => r.status === 'FAIL');
  const out = {
    runMeta,
    overall: anyFail ? 'FAIL' : (domainResults.some((r) => r.status === 'WARN') ? 'WARN' : 'PASS'),
    domains: domainResults.map((r) => ({
      domain: r.domain, knownGap: r.knownGap, status: r.status,
      jurisdictions: r.jurisdictions, jurisdictionsExpected: r.jurisdictionsExpected,
      countyDepth: r.countyDepth, gaps: r.gaps, issues: r.issues,
    })),
  };
  await writeFile(join(outputDir, 'coverage-report.json'), JSON.stringify(out, null, 2));
  let reportNote = 'scripts/output/coverage-report.json';
  if (wantReport) {
    await writeFile(join(outputDir, 'coverage-report.md'), buildMarkdown(runMeta));
    reportNote += ', scripts/output/coverage-report.md';
  }

  console.log('');
  console.log(`[check-coverage] Overall: ${out.overall}`);
  console.log(`[check-coverage] Reports: ${reportNote}`);
  console.log('');

  process.exit(anyFail ? 1 : 0);
}

main().catch((err) => {
  console.error('[check-coverage] FATAL:', err);
  process.exit(3);
});
