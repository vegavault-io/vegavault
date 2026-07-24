// build-officials-intl.mjs — major national leaders for every country in
// regions.json, from Wikidata (CC0, authoritative), plus a curated
// "find your representatives" roster link per country.
//
// Head of state (P35) + head of government (P6), current holders (truthy
// values), with each person's official website (P856) or English Wikipedia
// article as the link. One SPARQL query, polite UA, result cached to
// git/data/officials-intl.json (regenerate deliberately — Wikidata changes
// as governments change).
//
// Usage: node scripts/build-officials-intl.mjs
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const REGIONS = join(ROOT, 'git', 'data', 'regions.json');
const OUT = join(ROOT, 'git', 'data', 'officials-intl.json');
const ENDPOINT = 'https://query.wikidata.org/sparql';
const UA = 'VegaVault/1.0 (https://vegavault.io; team@vegavault.io) build-officials-intl';

// Authoritative "find your representatives" roster per country — the national
// legislature's member directory / finder (the international analogue of the
// US state-legislature roster links). Hand-curated for the 20 countries in
// regions.json; a country without one simply shows leaders + no roster link.
const ROSTER = {
  US: ['U.S. Congress — find your members', 'https://www.congress.gov/members/find-your-member'],
  CA: ['Parliament of Canada — find your MP', 'https://www.ourcommons.ca/members/en'],
  GB: ['UK Parliament — find your MP', 'https://members.parliament.uk/members/commons'],
  FR: ['Assemblée nationale — les députés', 'https://www.assemblee-nationale.fr/dyn/vos-deputes'],
  DE: ['Deutscher Bundestag — Abgeordnete', 'https://www.bundestag.de/abgeordnete'],
  IT: ['Camera dei deputati — deputati', 'https://www.camera.it/leg19/28'],
  NL: ['Tweede Kamer — Kamerleden', 'https://www.tweedekamer.nl/kamerleden_en_commissies/alle_kamerleden'],
  GR: ['Hellenic Parliament — members', 'https://www.hellenicparliament.gr/en/Vouleftes/'],
  JP: ['National Diet — House of Representatives', 'https://www.shugiin.go.jp/internet/itdb_english.nsf/html/statics/member/mem_e.htm'],
  MX: ['Cámara de Diputados — diputados', 'https://web.diputados.gob.mx/inicio/tusDiputados'],
  RU: ['State Duma — deputies', 'http://duma.gov.ru/en/duma/deputies/'],
  AE: ['Federal National Council — members', 'https://www.almajlis.gov.ae/en/Members'],
  IR: ['Islamic Consultative Assembly', 'https://en.parliran.ir/'],
  IQ: ['Council of Representatives of Iraq', 'https://ar.parliament.iq/'],
  SY: ['People’s Assembly of Syria', 'http://parliament.gov.sy/'],
  KZ: ['Parliament of Kazakhstan — Mazhilis', 'https://www.parlam.kz/en/mazhilis'],
  TM: ['Assembly of Turkmenistan (Mejlis)', 'https://mejlis.gov.tm/'],
  AZ: ['National Assembly of Azerbaijan (Milli Majlis)', 'https://meclis.gov.az/?lang=en'],
  PG: ['National Parliament of Papua New Guinea', 'https://www.parliament.gov.pg/members-of-parliament'],
  DJ: ['Assemblée nationale de Djibouti', 'https://assemblee-nationale.dj/'],
};

const regions = JSON.parse(readFileSync(REGIONS, 'utf8'));
const isoCodes = Object.entries(regions).filter(([, v]) => v.level === 'country').map(([k]) => k);

const query = `
SELECT ?iso ?role ?person ?personLabel ?site ?article WHERE {
  VALUES ?iso { ${isoCodes.map(c => '"' + c + '"').join(' ')} }
  ?country wdt:P297 ?iso .
  VALUES (?prop ?role) { (wdt:P35 "hos") (wdt:P6 "hog") }
  ?country ?prop ?person .
  OPTIONAL { ?person wdt:P856 ?site . }
  OPTIONAL { ?article schema:about ?person ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en" . }
}`;

const TITLES = { hos: 'Head of State', hog: 'Head of Government' };

const url = ENDPOINT + '?format=json&query=' + encodeURIComponent(query);
const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' } });
if (!r.ok) { console.error('[officials-intl] SPARQL HTTP', r.status, await r.text().catch(() => '')); process.exit(1); }
const data = await r.json();

const out = { _meta: { source: 'Wikidata (CC0) — head of state (P35) + head of government (P6); rosters curated', built: new Date().toISOString().slice(0, 10) } };
// De-dup per (iso, role): prefer the entry that has an official website.
const pick = {};
for (const b of data.results.bindings) {
  const iso = b.iso.value, role = b.role.value;
  const key = iso + '|' + role;
  const entry = {
    name: b.personLabel?.value || null,
    title: TITLES[role],
    url: b.site?.value || b.article?.value || null,
  };
  if (!entry.name || /^Q\d+$/.test(entry.name)) continue;   // unlabeled
  if (!pick[key] || (b.site && !pick[key]._hasSite)) { entry._hasSite = !!b.site; pick[key] = entry; }
}
let n = 0;
for (const iso of isoCodes) {
  const officials = [];
  for (const role of ['hos', 'hog']) {
    const e = pick[iso + '|' + role];
    if (e) { delete e._hasSite; officials.push(e); }
  }
  const roster = ROSTER[iso] ? { label: ROSTER[iso][0], url: ROSTER[iso][1] } : null;
  if (officials.length || roster) { out[iso] = { officials, roster }; n++; }
}
writeFileSync(OUT, JSON.stringify(out));
console.log(`[officials-intl] wrote ${OUT.replace(ROOT, '.')} — ${n}/${isoCodes.length} countries`);
for (const iso of isoCodes) if (out[iso]) console.log('  ' + iso + ':', (out[iso].officials || []).map(o => o.title.replace('Head of ', '') + '=' + o.name).join(', ') || '(no leaders)', out[iso].roster ? '+roster' : '');
