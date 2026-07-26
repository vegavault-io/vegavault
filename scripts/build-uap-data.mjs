// build-uap-data.mjs — VegaVault first-light data pipeline (war.gov / PURSUE)
//
// Reads the zexiro/uap-disclosure-archive mirror (primary index) + the
// vfp2/pursue-ufo-files index (link enrichment), mints stable WGV-#### gislinks
// via an append-only crosswalk, geocodes incident locations (overrides >
// zexiro geocache > supplemental gazetteer), and emits:
//   git/data/uap.json      — record map keyed by gislink (cards + finder)
//   git/data/uap.geojson   — Point features for coordinate-bearing records
//   dataSets/uap/crosswalk/war-gov.json — source_record_id -> gislink (frozen)
//
// Usage: node scripts/build-uap-data.mjs [--dry-run]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { enrich } from './lib/geo-enrich.mjs';
import { owBucket } from './lib/ow-bucket.mjs';
import { oceanBucket } from './lib/ocean-bucket.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ZEX = join(ROOT, 'dataSets', 'sources', 'uap-disclosure-archive');
const VFP = join(ROOT, 'dataSets', 'sources', 'pursue-ufo-files');
const UAPDATA = join(ROOT, 'dataSets', 'uap');
const CROSSWALK_PATH = join(UAPDATA, 'crosswalk', 'war-gov.json');
const OVERRIDES_PATH = join(UAPDATA, 'geo-overrides.csv');
const SUPPLEMENT_PATH = join(UAPDATA, 'gazetteer-supplement.json');
const OUT_JSON = join(ROOT, 'git', 'data', 'uap-wargov.json');
const OUT_GEOJSON = join(ROOT, 'git', 'data', 'uap-wargov.geojson');

const DRY = process.argv.includes('--dry-run');
const SOURCE = 'war-gov';
const SOURCE_AS_OF = '2026-07-12'; // date the zexiro/vfp2 mirrors were cloned
const LICENSE = 'public-domain (17 U.S.C. §105, US Government work)';

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// ---------- load sources ----------
const zex = JSON.parse(readFileSync(join(ZEX, 'raw', 'records.json'), 'utf8'));
const geocache = JSON.parse(readFileSync(join(ZEX, 'raw', 'sightings', 'geocache.json'), 'utf8'));
const vfp = JSON.parse(readFileSync(join(VFP, 'data', 'records.json'), 'utf8'));
const supplement = existsSync(SUPPLEMENT_PATH) ? JSON.parse(readFileSync(SUPPLEMENT_PATH, 'utf8')) : {};
const vfpByTitle = new Map(vfp.map(r => [norm(r.title), r]));

// Tier-1 accurate thumbnails (D-036): DVIDS poster frame per video/audio asset.
// war.gov's own thumbnails are Akamai-blocked (D-006) but the SAME record's DVIDS
// video hotlinks a CloudFront poster with ACAO:* — resolved once by
// scripts/fetch-dvids-media.mjs into scripts/cache/dvids/<id>.json. PD (§105), a
// URL string only (no bytes committed). Missing cache → no thumb → placeholder.
const DVIDS_CACHE = join(ROOT, 'scripts', 'cache', 'dvids');
function dvidsPoster(id) {
  const f = join(DVIDS_CACHE, `${id}.json`);
  if (!existsSync(f)) return null;
  try { const c = JSON.parse(readFileSync(f, 'utf8')); return c.found ? c.poster : null; }
  catch { return null; }
}

// Tier-1 accurate thumbnail for war.gov DOCUMENT/IMAGE records (D-006 closed
// 2026-07-21): the record's own war.gov modal_image, self-hosted at
// git/thumbnails/wargov/<gislink>.webp (headed-fetched past Akamai, resized
// <=50 KB by scripts/fetch-wargov-thumbs.mjs). Same-origin committed path — no
// hotlink (Akamai won't serve a browser-less client). PD (§105). Missing file ->
// no thumb -> placeholder.
const WARGOV_THUMBS = join(ROOT, 'git', 'thumbnails', 'wargov');
function wargovThumb(gislink) {
  return existsSync(join(WARGOV_THUMBS, `${gislink}.webp`)) ? `thumbnails/wargov/${gislink}.webp` : null;
}

// ---------- manual overrides (win over everything) ----------
// CSV: source-record-id,lat,lng,geo-precision,uap-domain,note
const overrides = new Map();
if (existsSync(OVERRIDES_PATH)) {
  const lines = readFileSync(OVERRIDES_PATH, 'utf8').split(/\r?\n/).slice(1).filter(l => l.trim() && !l.startsWith('#'));
  for (const line of lines) {
    const [srid, lat, lng, precision, domain, note] = line.split(',').map(s => s.trim());
    overrides.set(srid, {
      lat: lat === '' ? null : +lat, lng: lng === '' ? null : +lng,
      precision: precision || null, domain: domain || null, note,
    });
  }
}

// ---------- crosswalk (append-only; ids frozen at first sight) ----------
mkdirSync(dirname(CROSSWALK_PATH), { recursive: true });
const crosswalk = existsSync(CROSSWALK_PATH) ? JSON.parse(readFileSync(CROSSWALK_PATH, 'utf8')) : {};
let nextN = Object.values(crosswalk).reduce((m, g) => Math.max(m, +g.split('-')[1]), 0) + 1;
// deterministic mint order for NEW records: release, then title
const minted = [...zex].sort((a, b) => (a.release || '').localeCompare(b.release || '') || a.title.localeCompare(b.title));
let newMints = 0;
for (const r of minted) {
  if (!crosswalk[r.id]) { crosswalk[r.id] = `WGV-${String(nextN++).padStart(4, '0')}`; newMints++; }
}

// ---------- normalization helpers ----------
function parseDate(s) {
  if (!s || s === 'N/A') return { date: null, precision: null };
  const m = String(s).match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return { date: String(s), precision: 'text' };
  let [, mo, d, y] = m.map(Number);
  y = y < 100 ? (y <= 30 ? 2000 + y : 1900 + y) : y;
  return { date: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, precision: 'day' };
}

const ORBITAL = /\b(low earth orbit|orbit|gemini|reentry|re-entry|skylab|space shuttle|iss)\b/i;
const LUNAR = /\b(lunar|moon|apollo)\b/i;
const SEA = /\b(sea|ocean|gulf|strait|atlantic|pacific(?! time)|mediterranean|arabian|aegean|persian|channel|bay)\b/i;

function classifyDomain(rec) {
  const hay = `${rec.title} ${rec.incident_location} ${rec.blurb || ''}`.slice(0, 800);
  const loc = rec.incident_location || '';
  if (LUNAR.test(loc) || LUNAR.test(rec.title)) return 'lunar';
  if (ORBITAL.test(loc) || ORBITAL.test(rec.title)) return 'space';
  if (SEA.test(loc)) return 'sea';
  if (LUNAR.test(hay)) return 'lunar';
  return 'air';
}

function geoPrecisionFor(loc) {
  if (/,/.test(loc)) return 'city';
  if (SEA.test(loc) || /\b(zone|command|region|east|west|north(?:ern)?|south(?:ern)?|middle|states)\b/i.test(loc)) return 'region';
  return 'country';
}

function resolveCoords(rec, domain) {
  const loc = rec.incident_location;
  const ov = overrides.get(rec.id);
  if (ov && ov.lat !== null) return { lat: ov.lat, lng: ov.lng, precision: ov.precision || 'exact', source: 'manual' };
  if (ov && ov.precision === 'none') return { lat: null, lng: null, precision: 'none', source: 'manual' };
  if (domain === 'space') return { lat: null, lng: null, precision: 'orbital', source: 'rule' };
  if (domain === 'lunar') return { lat: null, lng: null, precision: 'lunar', source: 'rule' };
  if (!loc || loc === 'N/A') return { lat: null, lng: null, precision: 'none', source: 'none' };
  const hit = geocache[loc];
  if (hit && typeof hit.lat === 'number') return { lat: hit.lat, lng: hit.lng, precision: geoPrecisionFor(loc), source: 'zexiro-geocache' };
  const sup = supplement[loc];
  if (sup && typeof sup.lat === 'number') return { lat: sup.lat, lng: sup.lng, precision: sup.precision || 'region', source: 'gazetteer-supplement' };
  return { lat: null, lng: null, precision: 'none', source: 'none' };
}

// ---------- build records ----------
const records = {};
const unresolvedLocs = new Map();
for (const r of zex) {
  const gislink = crosswalk[r.id];
  const { date: eventDate, precision: eventPrecision } = parseDate(r.incident_date);
  const domain = classifyDomain(r);
  const geo = resolveCoords(r, domain);
  if (geo.precision === 'none' && r.incident_location && r.incident_location !== 'N/A') {
    unresolvedLocs.set(r.incident_location, (unresolvedLocs.get(r.incident_location) || 0) + 1);
  }
  // The source's `type` describes the CONTAINER, and war.gov ships some
  // photographs inside PDF wrappers: the "FBI Photo B0xx" series (24) and the
  // PANTEX "Enhanced Imagery" record arrive typed as documents while the "FBI
  // Photo A0xx" series is typed IMG. The card tile art keys on CONTENT kind,
  // so photo-titled records classify as images regardless of wrapper (the
  // \b guards keep "photographic"-style analysis documents out; verified
  // zero false positives across all 222 titles, 2026-07-16).
  const isPhotoTitle = /\bphotos?\b|\bimagery\b/i.test(r.title || '');
  // AUD is a real source type (8 mission audio excerpts, Mercury through
  // Apollo) that previously fell through to 'document' while its DVIDS link
  // was typed 'video' - the card drew video art for audio (WGV-0216 report,
  // 2026-07-16). DVIDS hosts the audio in a video wrapper; the CONTENT is
  // audio, and content kind drives the tile art.
  const recordType = r.type === 'VID' ? 'video'
    : r.type === 'AUD' ? 'audio'
    : (r.type === 'IMG' || isPhotoTitle) ? 'image' : 'document';
  const media = [];
  if (r.pdf_image_link) media.push({ type: (recordType === 'video' || recordType === 'audio') ? 'document' : recordType, url: r.pdf_image_link });
  if (r.dvids_video_id && String(r.dvids_video_id).length > 2) {
    const poster = dvidsPoster(String(r.dvids_video_id));
    const m = { type: recordType === 'audio' ? 'audio' : 'video', url: `https://www.dvidshub.net/video/${r.dvids_video_id}` };
    if (poster) m.thumb = poster; // Tier-1 accurate poster (hotlinked, PD)
    media.push(m);
  }
  const vfpMatch = vfpByTitle.get(norm(r.title));
  if (!media.length && vfpMatch && vfpMatch.pdf_link) media.push({ type: recordType, url: vfpMatch.pdf_link });
  const sourceUrl = (media[0] && media[0].url) || 'https://www.war.gov/ufo/';
  // war.gov-hosted thumbnail image. Only war.gov ships per-record images; every
  // other source falls back to a format icon in the normalized dashboard.
  const thumbnail = (r.modal_image || '').trim() || null;
  // Attach the self-hosted war.gov thumbnail to the primary (doc/image) media
  // entry when it has no thumb yet (video/audio already carry a DVIDS poster).
  if (media[0] && !media[0].thumb) {
    const wt = wargovThumb(gislink);
    if (wt) media[0].thumb = wt;
  }

  records[gislink] = {
    gislink,
    title: r.title,
    source: SOURCE,
    sourceRecordId: r.id,
    agency: r.agency,
    recordType,
    release: r.release || null,
    releaseDate: r.release_date || null,
    eventDate, eventPrecision,
    locationName: (r.incident_location && r.incident_location !== 'N/A') ? r.incident_location : null,
    lat: geo.lat, lng: geo.lng,
    geoPrecision: geo.precision, geoSource: geo.source,
    // Country assignment: offworld gets none; region-precision pins (CENTCOM,
    // 'Middle East' centroids) are too vague for PIP — name-map only, so
    // CENTCOM→null but 'Western United States'→US. City/country precision PIPs.
    // Off-world records get a regionCode (their display bucket) but NEVER an
    // isoCountry — an iso_country would fold them into a country's totals and
    // list them in that country's reports table. The bucket makes them a real
    // region the standard card can query, instead of a classification the wiki
    // had to redo at display time.
    // Sea records take the same shape one level down: international water has no
    // owning country, so enrich() returns null/null and they fell out of every
    // region card. oceanBucket gives them the OC ("Oceanic") display bucket —
    // still isoCountry null, since no nation claims open water (2026-07-25).
    ...(domain === 'space' || domain === 'lunar'
      ? { isoCountry: null, regionCode: owBucket({ domain, sourceRecordId: r.id }) }
      : (({ isoCountry, regionCode }) => (
          !isoCountry && !regionCode && domain === 'sea'
            ? { isoCountry: null, regionCode: oceanBucket({ domain, isoCountry }) }
            : { isoCountry, regionCode }
        ))(
          enrich({
            lat: geo.precision === 'region' ? null : geo.lat,
            lng: geo.precision === 'region' ? null : geo.lng,
            locationName: (r.incident_location && r.incident_location !== 'N/A') ? r.incident_location : null,
          }))),
    domain,
    summary: (r.blurb || '').trim(),
    media,
    thumbnail,
    sourceUrl,
    sourceAsOf: SOURCE_AS_OF,
    license: LICENSE,
  };
}

// ---------- geojson (mappable records only, deterministic collision spread) ----------
const byCoord = new Map();
const features = [];
for (const rec of Object.values(records)) {
  if (typeof rec.lat !== 'number') continue;
  const key = `${rec.lat.toFixed(4)},${rec.lng.toFixed(4)}`;
  const n = byCoord.get(key) || 0;
  byCoord.set(key, n + 1);
  // spread stacked pins (shared centroid) on a small deterministic ring so each is clickable
  let lat = rec.lat, lng = rec.lng, jittered = false;
  if (n > 0) {
    const angle = (n * 137.5) * Math.PI / 180; // golden-angle spiral
    const rad = 0.25 + 0.06 * n;
    lat += rad * Math.sin(angle); lng += rad * Math.cos(angle);
    jittered = true;
  }
  features.push({
    type: 'Feature',
    properties: {
      gislink: rec.gislink, record: rec.gislink, name: rec.title,
      agency: rec.agency, domain: rec.domain, release: rec.release,
      geoPrecision: rec.geoPrecision, recordType: rec.recordType,
      decade: rec.eventDate ? `${rec.eventDate.slice(0, 3)}0s` : null,
      jittered,
      isoCountry: rec.isoCountry, regionCode: rec.regionCode,
      // The pin's own claim, verbatim ("CENTCOM", "Middle East", a city…).
      // The shell needs it at click time: AOR records have no regionCode to
      // solo, and the camera frames a named-command VIEW box matched against
      // exactly this string (vvAorViewRect).
      locationName: rec.locationName || null,
    },
    geometry: { type: 'Point', coordinates: [+lng.toFixed(5), +lat.toFixed(5)] },
  });
}

// ---------- emit ----------
const meta = {
  source: SOURCE, sourceAsOf: SOURCE_AS_OF, builtFrom: 'zexiro/uap-disclosure-archive + vfp2/pursue-ufo-files',
  records: Object.keys(records).length, mappable: features.length,
  wikiOnly: Object.keys(records).length - features.length, newMints,
};
console.log('[build-uap-data]', JSON.stringify(meta, null, 2));
if (unresolvedLocs.size) {
  console.log('[build-uap-data] unresolved locations (add to gazetteer-supplement.json or geo-overrides.csv):');
  [...unresolvedLocs.entries()].sort((a, b) => b[1] - a[1]).forEach(([l, n]) => console.log(`   ${n}× ${l}`));
}
const domains = {};
Object.values(records).forEach(r => domains[r.domain] = (domains[r.domain] || 0) + 1);
console.log('[build-uap-data] domains:', JSON.stringify(domains));

if (!DRY) {
  mkdirSync(dirname(OUT_JSON), { recursive: true });
  writeFileSync(CROSSWALK_PATH, JSON.stringify(crosswalk, null, 1));
  writeFileSync(OUT_JSON, JSON.stringify({ _meta: meta, records }));
  writeFileSync(OUT_GEOJSON, JSON.stringify({ type: 'FeatureCollection', features }));
  console.log(`[build-uap-data] wrote ${OUT_JSON} (${(JSON.stringify({ _meta: meta, records }).length / 1024).toFixed(0)} KB), ${OUT_GEOJSON} (${features.length} features), crosswalk (${Object.keys(crosswalk).length} ids)`);
} else {
  console.log('[build-uap-data] dry run — nothing written');
}
