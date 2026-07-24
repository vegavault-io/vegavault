// geocode-candidates.mjs - Blue Book pinless-name geocoding proposals.
//
// 86 unique location strings on the 98 pinless Blue Book records miss the
// zexiro geocache (AFBs, foreign bases, OCR typos, directional offsets). This
// helper resolves them through the shared cached Nominatim client using a
// HAND-CURATED query table (the query text fixes the typo/adds the country;
// the COORDINATE always comes from the gazetteer - never from memory, D-002).
// Output is a review file; nothing ships until a human merges accepted rows
// into dataSets/uap/gazetteer-supplement.json (see --merge).
//
// Usage: node scripts/geocode-candidates.mjs            (fetch + write review file)
//        node scripts/geocode-candidates.mjs --merge    (merge resolved rows into the supplement)
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { geocodePlaces, cacheKey } from './lib/nominatim-geocode.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SUPPLEMENT_PATH = join(ROOT, 'dataSets', 'uap', 'gazetteer-supplement.json');
const REVIEW_PATH = join(ROOT, 'dataSets', 'uap', 'geo', 'bluebook-geocode-review.json');

// sourceName (EXACT locationName as it appears post-correction in the build)
//   -> { q, admin, cc, precision, note? }  - query aid only
// precision: 'city' for a resolvable settlement/facility; 'region' for
// directional offsets / multi-place spans (pin = named anchor, honest note).
const QUERIES = {
  // --- OCR typos / spelling drift (US settlements) -------------------------
  'Annandle, Virginia':               { q: 'Annandale', admin: 'Virginia', cc: 'us', precision: 'city' },
  'Bentor Harbor, Michigan':          { q: 'Benton Harbor', admin: 'Michigan', cc: 'us', precision: 'city' },
  'Chicago, lllinois':                { q: 'Chicago', admin: 'Illinois', cc: 'us', precision: 'city' },
  'Copemiah, Michigan':               { q: 'Copemish', admin: 'Michigan', cc: 'us', precision: 'city' },
  'Cortex, Florida':                  { q: 'Cortez', admin: 'Florida', cc: 'us', precision: 'city' },
  'Elberton, Alabama':                { q: 'Elberta', admin: 'Alabama', cc: 'us', precision: 'region', note: 'no Elberton exists in Alabama; nearest match Elberta AL - region-grade on purpose' },
  'Forth Smith, Arkansas':            { q: 'Fort Smith', admin: 'Arkansas', cc: 'us', precision: 'city' },
  'Lake Kishkonoug, Wisconsin':       { q: 'Lake Koshkonong', admin: 'Wisconsin', cc: 'us', precision: 'city' },
  'Leveland, Texas':                  { q: 'Levelland', admin: 'Texas', cc: 'us', precision: 'city' },
  'Lock Raven Dam, Maryland':         { q: 'Loch Raven Reservoir', admin: 'Maryland', cc: 'us', precision: 'city' },
  'Marrowbone Lake, Tennessee':       { q: 'Marrowbone Lake', admin: 'Tennessee', cc: 'us', precision: 'city' },
  'Merced, Calffornia':               { q: 'Merced', admin: 'California', cc: 'us', precision: 'city' },
  'Neffesville, Pennsylvania':        { q: 'Neffsville', admin: 'Pennsylvania', cc: 'us', precision: 'city' },
  'Oldtown, Florida':                 { q: 'Old Town', admin: 'Florida', cc: 'us', precision: 'city' },
  'Onawa, lowa':                      { q: 'Onawa', admin: 'Iowa', cc: 'us', precision: 'city' },
  'Point Muga, California':           { q: 'Point Mugu', admin: 'California', cc: 'us', precision: 'city' },
  'Queen Annes City, Maryland':       { q: 'Queen Anne', admin: 'Maryland', cc: 'us', precision: 'city' },
  'Rodio, New Mexico':                { q: 'Rodeo', admin: 'New Mexico', cc: 'us', precision: 'city' },
  'Scotch Plain, New Jersey':         { q: 'Scotch Plains', admin: 'New Jersey', cc: 'us', precision: 'city' },
  'South Brookville, Maine':          { q: 'Brooksville', admin: 'Maine', cc: 'us', precision: 'region' },
  'Texahoma, Oklahoma':               { q: 'Texhoma', admin: 'Oklahoma', cc: 'us', precision: 'city' },
  'Witchita, Kansas':                 { q: 'Wichita', admin: 'Kansas', cc: 'us', precision: 'city' },
  'Cheffy Creek, New York':           { q: 'Cheffy Creek', admin: 'New York', cc: 'us', precision: 'city' },
  'Telephone Ridge, Oregon':          { q: 'Telephone Ridge', admin: 'Oregon', cc: 'us', precision: 'city' },
  // --- US bases / facilities ------------------------------------------------
  'Andrews AFB, Washington, D.C.':    { q: 'Andrews Air Force Base', admin: 'Maryland', cc: 'us', precision: 'city' },
  'Washington, D.C.; Andrews AFB':    { q: 'Washington', admin: 'District of Columbia', cc: 'us', precision: 'city' },
  'Bunker Hill AFB , Indiana':        { q: 'Grissom Air Reserve Base', admin: 'Indiana', cc: 'us', precision: 'city', note: 'Bunker Hill AFB renamed Grissom 1968' },
  'Cold Bay AFS, Alaska':             { q: 'Cold Bay', admin: 'Alaska', cc: 'us', precision: 'city' },
  'Fairfield-Suisan AFB, California': { q: 'Travis Air Force Base', admin: 'California', cc: 'us', precision: 'city', note: 'Fairfield-Suisun AFB renamed Travis 1951' },
  'Killeen Base, Camp Hood, Texas':   { q: 'Killeen', admin: 'Texas', cc: 'us', precision: 'city' },
  'Ladd AFB, Alaska':                 { q: 'Fort Wainwright', admin: 'Alaska', cc: 'us', precision: 'city', note: 'Ladd AFB became Fort Wainwright 1961' },
  'Lake Charles AFB, Louisiana':      { q: 'Lake Charles', admin: 'Louisiana', cc: 'us', precision: 'city' },
  'Langley APB, Virginia':            { q: 'Langley Air Force Base', admin: 'Virginia', cc: 'us', precision: 'city' },
  'Larson AFB, Washington':           { q: 'Moses Lake', admin: 'Washington', cc: 'us', precision: 'city', note: 'Larson AFB sat at Moses Lake' },
  'Lockbourne AFB, Ohio':             { q: 'Lockbourne', admin: 'Ohio', cc: 'us', precision: 'city' },
  'Miramar NAS, California':          { q: 'Miramar, San Diego', admin: 'California', cc: 'us', precision: 'city' },
  'Muroc AFB, California':            { q: 'Edwards Air Force Base', admin: 'California', cc: 'us', precision: 'city', note: 'Muroc AAF renamed Edwards 1950' },
  'Olmsted AFB, Pennsylvania':        { q: 'Harrisburg International Airport', admin: 'Pennsylvania', cc: 'us', precision: 'city', note: 'Olmsted AFB is today HIA/Middletown' },
  'Pope AFB, North Carolina':         { q: 'Pope Army Airfield', admin: 'North Carolina', cc: 'us', precision: 'city' },
  'Redstone Arsenal, Georgia':        { q: 'Redstone Arsenal', admin: 'Alabama', cc: 'us', precision: 'city', note: 'source says Georgia; the arsenal is in Huntsville, Alabama' },
  'Richards, Gebaur AB, Missouri':    { q: 'Richards-Gebaur Memorial Airport', admin: 'Missouri', cc: 'us', precision: 'city' },
  'Selfridge AFB, Michigan':          { q: 'Selfridge Air National Guard Base', admin: 'Michigan', cc: 'us', precision: 'city' },
  'Suffolk County AFB, New York':     { q: 'Westhampton Beach', admin: 'New York', cc: 'us', precision: 'city', note: 'Suffolk County AFB = Westhampton Beach, Long Island' },
  'Yuma Test Station, Arizona':       { q: 'Yuma Proving Ground', admin: 'Arizona', cc: 'us', precision: 'city' },
  // --- foreign bases / places ------------------------------------------------
  'Erding Air Depot, Germany':        { q: 'Erding', admin: '', cc: 'de', precision: 'city' },
  'Goose AFB, Labrador':              { q: 'Happy Valley-Goose Bay', admin: '', cc: 'ca', precision: 'city' },
  'Haneda AFB, Japan':                { q: 'Haneda Airport', admin: '', cc: 'jp', precision: 'city' },
  'Kadena APB, Okinawa':              { q: 'Kadena', admin: '', cc: 'jp', precision: 'city' },
  'Marrakech, Morrocco':              { q: 'Marrakech', admin: '', cc: 'ma', precision: 'city' },
  'Misawa AFB, Japan':                { q: 'Misawa', admin: '', cc: 'jp', precision: 'city' },
  'Miyako Jima Air Station, Japan':   { q: 'Miyakojima', admin: '', cc: 'jp', precision: 'city' },
  'Nagoya, Honshu, Japan':            { q: 'Nagoya', admin: '', cc: 'jp', precision: 'city' },
  'Nanyika, Kenya, Africa':           { q: 'Nanyuki', admin: '', cc: 'ke', precision: 'city' },
  'Nouasseur, French Morocco':        { q: 'Nouaceur', admin: '', cc: 'ma', precision: 'city' },
  'Rabat, French Morocco':            { q: 'Rabat', admin: '', cc: 'ma', precision: 'city' },
  'Ramstein AFB, Germany':            { q: 'Ramstein-Miesenbach', admin: '', cc: 'de', precision: 'city' },
  'Simiutak, Greenland':              { q: 'Simiutaq', admin: '', cc: 'gl', precision: 'region' },
  'St. Calen, Switzerland':           { q: 'St. Gallen', admin: '', cc: 'ch', precision: 'city' },
  'Wheelus AFB, Tripoli':             { q: 'Tripoli', admin: '', cc: 'ly', precision: 'city' },
  'Lagarfiot River, Iceland':         { q: 'Lagarfljót', admin: '', cc: 'is', precision: 'region' },
  'Air radar, Bermuda':               { q: 'Bermuda', admin: '', cc: 'bm', precision: 'region' },
  // --- directional offsets (anchor town, region-grade by honesty) -----------
  '15 miles south of Houghton':          { q: 'Houghton', admin: 'Michigan', cc: 'us', precision: 'region' },
  '20 miles south of Quartsite, Arizona':{ q: 'Quartzsite', admin: 'Arizona', cc: 'us', precision: 'region' },
  '60 miles east of St. Louis, Missouri':{ q: 'St. Louis', admin: 'Missouri', cc: 'us', precision: 'region' },
  'Near Owensboro, Kentucky':            { q: 'Owensboro', admin: 'Kentucky', cc: 'us', precision: 'region' },
  'North of Goodland, Kansas':           { q: 'Goodland', admin: 'Kansas', cc: 'us', precision: 'region' },
  'South of Fort Worth, Texas':          { q: 'Fort Worth', admin: 'Texas', cc: 'us', precision: 'region' },
  'WSW of Biloxi, Mississippi':          { q: 'Biloxi', admin: 'Mississippi', cc: 'us', precision: 'region' },
  'South of Kyushu, Japan':              { q: 'Kagoshima', admin: '', cc: 'jp', precision: 'region' },
  // --- multi-place spans (anchor first-named, region-grade) -----------------
  'Boston-Provincetown, Massachusetts':  { q: 'Boston', admin: 'Massachusetts', cc: 'us', precision: 'region' },
  'Clinton, Iowa--Littleton, Illinois':  { q: 'Clinton', admin: 'Iowa', cc: 'us', precision: 'region' },
  'Galesburg, Moline, Illinois':         { q: 'Galesburg', admin: 'Illinois', cc: 'us', precision: 'region' },
  'Clasgow and Opheim, Montana':         { q: 'Glasgow', admin: 'Montana', cc: 'us', precision: 'region' },
  'Merrick, Long Island, New York':      { q: 'Merrick', admin: 'New York', cc: 'us', precision: 'city' },
};

// Hand-authored REGION CENTROIDS (the documented pattern of this supplement
// file - crude region anchors, precision 'region'): places no gazetteer can
// answer but whose region is stated by the record itself.
const HAND_REGIONS = {
  '200 miles east of Dover (Atlantic)': { lat: 39.0, lng: -71.5, precision: 'region' },
  'Japan, Korea Area':                  { lat: 36.5, lng: 132.0, precision: 'region' },
  'Operation Mainbrace':                { lat: 57.0, lng: 3.0, precision: 'region', note: 'NATO North Sea exercise, Sep 1952' },
};
// Deliberately card-only: 'Denver, California [sic]' - the source itself flags
// the contradiction; no honest pin exists.

const MERGE = process.argv.includes('--merge');

const queries = Object.values(QUERIES).map((v) => ({ place: v.q, admin: v.admin, cc: v.cc }));
const geocoded = await geocodePlaces(queries);

const review = {};
let resolved = 0;
for (const [name, v] of Object.entries(QUERIES)) {
  const hit = geocoded.get(cacheKey(v.q, v.admin, v.cc));
  review[name] = { query: `${v.q}${v.admin ? ', ' + v.admin : ''} [${v.cc}]`, precision: v.precision, note: v.note || null, result: hit || null };
  if (hit) resolved++;
}
console.log(`[geocode-candidates] ${resolved}/${Object.keys(QUERIES).length} resolved (+${Object.keys(HAND_REGIONS).length} hand regions)`);

if (!MERGE) {
  writeFileSync(REVIEW_PATH, JSON.stringify(review, null, 1));
  console.log(`[geocode-candidates] review file: ${REVIEW_PATH} - inspect displayName/coords, then re-run with --merge`);
} else {
  const supplement = JSON.parse(readFileSync(SUPPLEMENT_PATH, 'utf8'));
  let added = 0;
  for (const [name, r] of Object.entries(review)) {
    if (!r.result) { console.warn(`  SKIP (unresolved): ${name}`); continue; }
    supplement[name] = { lat: r.result.lat, lng: r.result.lng, precision: r.precision, ...(r.note ? { note: r.note } : {}) };
    added++;
  }
  for (const [name, v] of Object.entries(HAND_REGIONS)) { supplement[name] = v; added++; }
  writeFileSync(SUPPLEMENT_PATH, JSON.stringify(supplement, null, 2));
  console.log(`[geocode-candidates] merged ${added} entries into gazetteer-supplement.json`);
}
