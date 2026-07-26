// The OCEANIC bucket classifier. ONE copy — the sea twin of ow-bucket.mjs.
//
// Sea records happen in international water: they carry real lat/lng from the
// source, but no country owns the spot, so `enrich()` leaves both isoCountry and
// regionCode null and they fall out of every region card — 41 records reachable
// only by finding their pin on open ocean.
//
// ONE bucket, not two (Troy, 2026-07-25: "a folder sitting on the globe over the
// Pacific and Atlantic oceans (so one is always visible) that says 'oceanic'").
// TWO FOLDERS, one card: the Pacific and Atlantic chips are two label anchors for
// the same aggregate, so whichever hemisphere faces the camera, one is on screen.
// A Pacific/Atlantic SPLIT was considered and rejected: 20 of the 41 are
// CENTCOM-AOR water (Mediterranean, Aegean, Arabian Gulf, Gulf of Oman, Aden,
// Strait of Hormuz, Arabian Sea) that belongs to neither basin, and inventing a
// rule to force them into one would be a claim the sources do not make.
//
// The bucket is a DISPLAY grouping, not a coordinate claim — invariant 1 is not
// in play. Each record keeps its own source coordinates; the folders sit at ocean
// centroids as label anchors for the group, exactly like the nation blobs.
//
// COASTAL records are deliberately NOT swept in: a sea-domain record that already
// carries an isoCountry (BB-00040, "North Atlantic" off Nicaragua's Caribbean
// coast) stays under its nation's folder. Only open-water, country-less records
// bucket here.

// The code is OC-IW ("international waters"), NOT a bare "OC": a two-letter code
// is how the whole app spells "country". `geoFilter` in region-reports-table
// queries iso_country for any /^[A-Z]{2}$/ code (so "OC" returned zero records),
// and vvShowNationBlobs builds a flag folder for every 2-letter region. Using the
// XX-YY subregion shape that OW-* already uses makes the ocean region flow through
// the region_code paths for free. The NAME the reader sees is "Oceanic".
export const OC_BUCKETS = ['OC-IW'];

export const OC_NAMES = {
    'OC-IW': 'Oceanic',
};

/**
 * @param {{domain?: string, isoCountry?: string|null}} r a built record
 * @returns {'OC-IW'|null} null for anything that is not open-water sea
 */
export function oceanBucket(r) {
    if (!r || r.domain !== 'sea') return null;
    if (r.isoCountry) return null;   // coastal: its nation already claims it
    return 'OC-IW';
}
