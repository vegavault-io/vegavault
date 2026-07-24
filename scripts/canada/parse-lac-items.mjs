// parse-lac-items.mjs — parse the mirrored LAC item pages into a compact,
// committed dataset: dataSets/sources/canada-lac/items.json.
//
// Input: raw/items/<isn>-<page>.html (from fetch-lac-db.mjs, gitignored) +
// manifests/fetch-manifest.json (for the original URL per item).
// One entry per ITEM PAGE; the builder groups pages by isn into sightings.
// Dates are M/D/YYYY on the source (verified: "10/17/1952" can only be
// month-first); rows where the parse is impossible keep the raw string.
//
// Usage: node scripts/canada/parse-lac-items.mjs
import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = join(ROOT, 'dataSets', 'sources', 'canada-lac');
const ITEMS_DIR = join(SRC, 'raw', 'items');
const OUT = join(SRC, 'items.json');

const manifest = JSON.parse(readFileSync(join(SRC, 'manifests', 'fetch-manifest.json'), 'utf8'));
const urlByKey = {};
for (const [k, v] of Object.entries(manifest.fetches)) if (k.startsWith('item:')) urlByKey[k.slice(5)] = v.url;

const FIELD_RE = /genapp_item_display_label">\s*([^<]+?):\s*<\/div>\s*<div class="genapp_item_display_data">\s*([\s\S]*?)<\/div>/g;

// Dates were typed by hand across five decades of clerks: M/D/YYYY dominates,
// but month names ("July 24, 1970"), two-digit years, ranges ("5/12-13/1970"),
// month- or year-only entries, and typos ("7/26/11965", "10/5/968", "3/7//1969")
// all occur. Returns { iso, precision } with iso as YYYY-MM-DD / YYYY-MM / YYYY,
// or null when nothing trustworthy can be read (never guess).
const MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, ocotber: 10, november: 11, december: 12 };
const fixYear = (y) => {
  if (/^\d{5}$/.test(y)) y = y.replace(/^1(19\d\d)$/, '$1').replace(/^(19\d\d)\d$/, '$1'); // 11965 -> 1965
  if (/^9\d\d$/.test(y)) y = '1' + y;                                                      // 968 -> 1968
  if (/^\d{2}$/.test(y)) y = (+y <= 30 ? '20' : '19') + y;                                 // 68 -> 1968
  const n = +y;
  return n >= 1900 && n <= 2005 ? n : null;
};
const parseDate = (s) => {
  s = (s || '').trim().replace(/["']/g, '');
  if (!s) return null;
  // numeric M/D/Y (tolerating doubled slashes and day-ranges: take the first day)
  let m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\s*-\s*\d{1,2})?\/+(\d{2,5})/);
  if (m) {
    const mo = +m[1], d = +m[2], y = fixYear(m[3]);
    if (y && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)
      return { iso: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, precision: 'day' };
  }
  m = s.match(/^(\d{1,2})\/(\d{2,5})$/); // M/YYYY
  if (m) {
    const mo = +m[1], y = fixYear(m[2]);
    if (y && mo >= 1 && mo <= 12) return { iso: `${y}-${String(mo).padStart(2, '0')}`, precision: 'month' };
  }
  // "July 24, 1970" / "24 July, 1970" / "May, 1971" / "February 1970"
  m = s.toLowerCase().match(/^(?:mid-?\s*)?(?:(\d{1,2})[,\s]+)?([a-z]+)\.?[,\s]+(?:(\d{1,2})[,\s]+)?(\d{4})/);
  if (m && MONTHS[m[2]]) {
    const y = fixYear(m[4]);
    const d = +(m[1] || m[3] || 0);
    if (y && d >= 1 && d <= 31) return { iso: `${y}-${String(MONTHS[m[2]]).padStart(2, '0')}-${String(d).padStart(2, '0')}`, precision: 'day' };
    if (y) return { iso: `${y}-${String(MONTHS[m[2]]).padStart(2, '0')}`, precision: 'month' };
  }
  m = s.match(/^(19\d\d|20\d\d)$/); // bare year
  if (m) return { iso: m[1], precision: 'year' };
  return null;
};

const items = [];
let unparsed = 0;
for (const f of readdirSync(ITEMS_DIR).filter((f) => /^\d+-\d+\.html$/.test(f))) {
  const html = readFileSync(join(ITEMS_DIR, f), 'utf8');
  const fields = {};
  let m;
  FIELD_RE.lastIndex = 0;
  while ((m = FIELD_RE.exec(html))) fields[m[1].trim()] = m[2].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  if (!fields['Document Title'] && !fields['Location']) { unparsed++; continue; }
  const [isn, page] = f.replace('.html', '').split('-');
  // The page's own record_id (its canonical URL params) is embedded in its
  // internal links — sturdier than joining the fetch manifest mid-run.
  const rid = (html.match(/record_id=(\d+-\d+-\d+)/) || [])[1];
  const loc = fields['Location'] || '';
  const locMatch = loc.match(/^(.*?),\s*([A-Z]{2})$/); // "Teepee Creek District, AB"
  const sd = parseDate(fields['Sighting Date']);
  const dd = parseDate(fields['Document Date']);
  items.push({
    isn: +isn,
    page: +page,
    title: fields['Document Title'] || null,
    sightingDate: sd ? sd.iso : null,
    sightingDatePrecision: sd ? sd.precision : null,
    sightingDateRaw: fields['Sighting Date'] || null,
    documentDate: dd ? dd.iso : null,
    place: locMatch ? locMatch[1].trim() : (loc || null),
    province: locMatch ? locMatch[2] : null,
    recordGroup: fields['Record Group'] || null,
    recordSeries: fields['Record Series'] || null,
    recordNumber: fields['Record Number'] || null,
    mikan: fields['MIKAN No'] || null,
    itemUrl: urlByKey[`${isn}-${page}`]
      || (rid ? `https://www.collectionscanada.gc.ca/databases/ufo/001057-119.01-e.php?isn_id_nbr=${isn}&page_id_nbr=${page}&record_id=${rid}` : null),
  });
}
items.sort((a, b) => a.isn - b.isn || a.page - b.page);

const sightings = new Set(items.map((i) => i.isn));
const meta = {
  parsed: new Date().toISOString().slice(0, 10),
  itemPages: items.length,
  unparsedPages: unparsed,
  uniqueFiles: sightings.size, // isn = file/collection id, NOT a sighting id
  withSightingDate: items.filter((i) => i.sightingDate).length,
  withProvince: items.filter((i) => i.province).length,
};
writeFileSync(OUT, JSON.stringify({ _meta: meta, items }));
console.log('[parse-lac]', JSON.stringify(meta));
