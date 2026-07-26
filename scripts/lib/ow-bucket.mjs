// The off-world bucket classifier. ONE copy.
//
// This used to live twice in the wiki (parent-message-handler and
// region-picker, each carrying a "KEEP IN SYNC" comment). Both copies are
// gone: off-world buckets are real `region_code` values on the records,
// written by build-uap-data.mjs, so nothing classifies at display time.
//
// THREE buckets again (Troy, 2026-07-24: "seperate lunar orbit and Moon
// records to have a lunar orbit folder too") — reversing the 2026-07-23
// two-bucket consolidation now that each bucket has its own folder chip on
// the globe: EARTH ORBIT rides the Earth ring, LUNAR ORBIT rides the lunar
// ring, MOON RECORDS sits on the lunar surface with the Apollo-site pins.
// The split rule is the original one (2026-07-22): the -VM#### series is
// Apollo SURFACE imagery; everything else lunar is mission audio and
// debriefing, which files under orbit. (OW-OS "Other Space" stays folded
// into lunar orbit: D-058.)
//
// The bucket is a DISPLAY grouping, not a coordinate claim — invariant 1 is
// not in play. These records carry no lat/lng and never will.

export const OW_BUCKETS = ['OW-EO', 'OW-LO', 'OW-LS'];

export const OW_NAMES = {
    'OW-EO': 'Earth Orbit',
    'OW-LO': 'Lunar Orbit',
    'OW-LS': 'Moon Records',
};

/**
 * @param {{domain?: string, sourceRecordId?: string}} r a built record
 * @returns {'OW-EO'|'OW-LO'|'OW-LS'|null} null for anything on Earth
 */
export function owBucket(r) {
    if (!r) return null;
    if (r.domain === 'space') return 'OW-EO';
    if (r.domain !== 'lunar') return null;
    if (/-VM\d/i.test(String(r.sourceRecordId || ''))) return 'OW-LS';
    return 'OW-LO';
}
