// build-communities.mjs — uap_communities.csv -> git/data/uap-communities.json.
// The Get Involved pill's finder data: a curated LINK-OUT directory of UAP
// communities/organizations. These are never ingested as records — no gislinks,
// no pins, no cards (SOURCES.md "link-out reference" tier). The wiki fetches
// the JSON lazily on first pill click and filters it client-side by the
// card's geo-code.
//
// Geo strategy mirrors the record builders: PIP via geo-enrich is the
// authority (every non-online row carries coords). regionCode (US-XX / FR-NN)
// is only kept when the CSV says the coords are city-precision — the
// country-centroid rows (geo precision "country") must not inherit the state
// their centroid happens to fall in (US centroid = Kansas).
//
// Usage: node scripts/build-communities.mjs
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { enrich } from './lib/geo-enrich.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'uap_communities.csv');
const OUT = join(ROOT, 'git', 'data', 'uap-communities.json');

// Type -> dropdown group. Unknown types fail the build (loud, not silent).
const GROUPS = [
  // Civilian Reporting leads: with the Report a Sighting pill retired, this
  // group is where a visitor finds NUFORC/MUFON/etc. to file a report.
  { key: 'reporting', label: 'Civilian Reporting', types: ['reporting-center'] },
  { key: 'research', label: 'Research Networks', types: ['research-network'] },
  { key: 'science', label: 'Science & Academia', types: ['scientific', 'academic'] },
  { key: 'advocacy', label: 'Advocacy & Disclosure', types: ['advocacy'] },
  { key: 'experiencer', label: 'Experiencer Support', types: ['experiencer'] },
  { key: 'archives', label: 'Museums & Archives', types: ['museum'] },
  { key: 'conferences', label: 'Conferences', types: ['conference'] },
  { key: 'government', label: 'Government Programs', types: ['government'] },
  { key: 'online', label: 'Online Communities', types: ['subreddit', 'forum', 'x-community', 'discord', 'facebook-group'] },
];
const TYPE_TO_GROUP = {};
for (const g of GROUPS) for (const t of g.types) TYPE_TO_GROUP[t] = g.key;

// Suppressed from the shipped directory (rows stay curated in the CSV):
// research/science orgs live under Applied Research ▸ Institutions (the
// 145-row institutions catalog) — carrying them here doubled them up in
// Get Involved (Troy, 2026-07-16).
const SUPPRESS = new Set(['research', 'science', 'government']);   // government retired from Get Involved (Troy, 2026-07-24)

const SCOPES = new Set(['local', 'national', 'international', 'global']);

// ---- tiny CSV parser (quoted fields, "" escapes, CRLF) ----
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQ = false;
      } else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(f => f.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some(f => f.trim() !== '')) rows.push(row);
  return rows;
}

const rows = parseCsv(readFileSync(SRC, 'utf8').replace(/^﻿/, ''));
const header = rows.shift().map(h => h.trim());
const col = name => {
  const i = header.indexOf(name);
  if (i === -1) throw new Error(`missing column: ${name}`);
  return i;
};
const C = {
  name: col('Name'), type: col('Type'), hq: col('Location (HQ)'), country: col('Country'),
  lat: col('Lat'), lng: col('Lng'), precision: col('Geo precision'), url: col('URL'),
  served: col('Regions served'), scope: col('Scope'), notes: col('Notes'),
};

const entries = [];
const problems = [];
let suppressed = 0;
for (const r of rows) {
  const name = r[C.name].trim();
  const type = r[C.type].trim();
  const group = TYPE_TO_GROUP[type];
  if (!group) { problems.push(`${name}: unknown type "${type}"`); continue; }
  if (SUPPRESS.has(group)) { suppressed++; continue; }
  const url = r[C.url].trim();
  if (!/^https?:\/\//.test(url)) { problems.push(`${name}: bad url "${url}"`); continue; }
  const scope = r[C.scope].trim().toLowerCase();
  if (!SCOPES.has(scope)) { problems.push(`${name}: unknown scope "${scope}"`); continue; }

  const lat = parseFloat(r[C.lat]), lng = parseFloat(r[C.lng]);
  const hasGeo = Number.isFinite(lat) && Number.isFinite(lng);
  const precision = r[C.precision].trim().toLowerCase();
  if (!['city', 'country', 'online'].includes(precision)) {
    problems.push(`${name}: unknown geo precision "${precision}"`); continue;
  }
  // "USA (rotates)" -> "USA"; "Online" is not a country
  const countryName = r[C.country].trim().replace(/\s*\(.*\)$/, '');
  const geo = enrich({
    lat: hasGeo ? lat : undefined,
    lng: hasGeo ? lng : undefined,
    countryName: countryName.toLowerCase() === 'online' ? null : countryName,
  });

  // Reachability guard: a local/national org that resolves no country can
  // never surface on any region card (it fails every section filter in the
  // pill), only in the Catalog's grouped menu. Online-group entries are
  // exempt — they render in every card's "Online communities" section.
  if (group !== 'online' && (scope === 'local' || scope === 'national') && !geo.isoCountry) {
    problems.push(`${name}: scope "${scope}" but no resolvable country — invisible on every region card`);
    continue;
  }

  let note = r[C.notes].trim();
  const unverified = /\(unverified\)/i.test(note);
  note = note.replace(/\s*\(unverified\)/gi, '').trim();

  const hq = r[C.hq].trim();
  const e = {
    name,
    group,
    type,
    scope,
    url,
  };
  if (hq && hq.toLowerCase() !== 'online') e.hq = hq;
  if (geo.isoCountry) e.iso = geo.isoCountry;
  // Only city-precision coords may claim a subregion (see header comment).
  if (geo.regionCode && precision === 'city') e.region = geo.regionCode;
  const served = r[C.served].trim();
  if (served) e.served = served;
  if (note) e.note = note;
  if (unverified) e.unverified = true;
  entries.push(e);
}

if (problems.length) {
  for (const p of problems) console.error(`[build-communities] REJECTED ${p}`);
  throw new Error(`${problems.length} rows rejected — fix the CSV`);
}
// Floor was 90 before the research/science suppression removed 36 rows.
if (entries.length < 55) throw new Error(`suspiciously few entries: ${entries.length}`);

const out = {
  _meta: {
    source: 'uap_communities.csv',
    built: new Date().toISOString().slice(0, 10),
    count: entries.length,
    note: 'Link-out directory for the Get Involved pill. Not records — no gislinks, no pins.',
  },
  groups: GROUPS.filter(g => !SUPPRESS.has(g.key)).map(g => ({ key: g.key, label: g.label })),
  entries,
};
writeFileSync(OUT, JSON.stringify(out));

const byGroup = {};
for (const e of entries) byGroup[e.group] = (byGroup[e.group] || 0) + 1;
const withIso = entries.filter(e => e.iso).length;
const withRegion = entries.filter(e => e.region).length;
console.log(`[build-communities] wrote ${OUT.replace(ROOT, '.')} — ${entries.length} entries (${(JSON.stringify(out).length / 1024).toFixed(1)} KB)`);
console.log(`[build-communities] groups: ${GROUPS.filter(g => !SUPPRESS.has(g.key)).map(g => `${g.key}=${byGroup[g.key] || 0}`).join(' ')} (suppressed research/science: ${suppressed})`);
console.log(`[build-communities] iso-tagged: ${withIso} · subregion-tagged: ${withRegion} · online/global-only: ${entries.length - withIso}`);
console.log(`[build-communities] countries: ${[...new Set(entries.map(e => e.iso).filter(Boolean))].sort().join(' ')}`);
