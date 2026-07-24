# Georgia (country GE) vs Georgia (US state, US-GA) — mismap audit

**Date:** 2026-07-16 · **Scope:** all six `git/data/uap-*.json` outputs (war-gov, blue-book,
GEIPAN, canada-lac, italy-am, uk-tna), plus the name maps, the zexiro geocache, the Nominatim
cache, and the enrich path in `scripts/lib/geo-enrich.mjs`.

**Method.** Scanned every record whose location fields (`locationName` / `region` / `country` /
`departement` / `state` / `province` / `place`) match `/g[eé]orgi/i`, every record with
`isoCountry === 'GE'`, and every record with `regionCode === 'US-GA'`. Location TEXT is
authoritative for which Georgia is meant; coordinates were bbox-checked against
US-GA (lat 30.3..35.1, lng -85.7..-80.7) and country GE (lat 41.0..43.6, lng 40.0..46.8).
15 Georgia-related records exist across all sources; GEIPAN, Italy and UK have none.

## Finding: exactly ONE mismapped record

### WGV-0154 — was US-GA, is the country of Georgia (FIXED)

| | before | after |
|---|---|---|
| lat/lng | 32.3293809, -83.1137366 (US state centroid) | 42.0, 43.5 (country-grade centroid, PIP-verified inside GE) |
| isoCountry / regionCode | `US` / `US-GA` | `GE` / `null` |
| geoPrecision / geoSource | `country` / `zexiro-geocache` | `country` / `manual` |

**Evidence.** Title: *"State Department UAP Cable 003, **Tbilisi, Georgia**, October 30, 2001"*.
Summary: the Oct 28–29 2001 incident alleged by the **Georgian Foreign Ministry** that Russian
aircraft violated Georgian airspace and bombed the **Kodori Gorge** (Abkhazia, Georgia) — Russians
suggested UFOs. Unambiguously the Caucasus republic.

**Root cause.** The zexiro source record's `incident_location` is the bare string `"Georgia"`, and
the upstream zexiro geocache entry `geocache["Georgia"]` is `{"country":"us","lat":32.3293809,
"lng":-83.1137366}` — the US state centroid. `resolveCoords` in `scripts/build-uap-data.mjs`
consults the geocache before the gazetteer supplement, so the wrong pin rode in, and PIP then
(correctly, for that wrong pin) attributed US / US-GA. Only this one zexiro record uses the
`"Georgia"` geocache entry, so the string is per-record disambiguable.

**Fix (pipeline level).** One row in `dataSets/uap/geo-overrides.csv` (the designed mechanism that
outranks the geocache; the supplement never fires here because the geocache HITS):
`State_Department_UAP_Cable_003_Tbilisi_Georgia_October_30_2001,42.0,43.5,country,,…`.
The coordinate is a hand country-grade centroid following the gazetteer-supplement's documented
hand-centroid pattern (`"USSR": 61/90`, `"Texas": 31.4/-99.3`; blessed by D-029 §2), PIP-verified
inside the committed GE polygon (`pointToCountry(42.0, 43.5) === 'GE'`), so iso attribution comes
from PIP, not from a hand label. No coordinate was invented for a location-less record (D-002):
the record states a country, and it gets that country's representative point at honest
`country` precision — the exact treatment every other bare-country war-gov record gets.
Nominatim was tried first as a query aid but its settlement-oriented `city=` pass returns POIs
("Diplomat Georgia" business, "Georgia Trust", Abkhazia's admin relation) for country-name
queries; no junk probe entries were left in `scripts/cache/nominatim-geocodes.json`.

## Everything else checked out — 14 true positives, no action

| gislink | locationName | iso / region | pin check | verdict |
|---|---|---|---|---|
| BB-00055 | Fort Benning, Georgia | US / US-GA | in US-GA bbox | correct |
| BB-00228 | Marietta, Georgia | US / US-GA | in US-GA bbox | correct |
| BB-00244 | Warner Robins, Georgia | US / US-GA | in US-GA bbox | correct |
| BB-00265 | Fayetteville, Georgia | US / US-GA | in US-GA bbox | correct |
| BB-00283 | Albany, Georgia Area | US / US-GA | in US-GA bbox | correct |
| BB-00316 | Athens, Georgia | US / US-GA | in US-GA bbox | correct |
| BB-00392 | Robins AFB, Georgia | US / US-GA | in US-GA bbox | correct |
| BB-00552 | Newton, Georgia | US / US-GA | in US-GA bbox | correct |
| BB-00039 | Redstone Arsenal, Georgia | US / **US-AL** | at the arsenal, Huntsville AL | correct — deliberate supplement correction ("source says Georgia; the arsenal is in Huntsville, Alabama"); display text keeps the source's wording |
| CAN-01114/01121/01123/01124/01134 | Georgia Strait, British Columbia | CA / — | Strait of Georgia, BC (49.39, -124.07) | correct — Canadian strait, nothing to do with either Georgia |

## Systemic checks (why this can't silently recur)

- **`dataSets/uap/geo/name-to-iso.json` has NO `georgia` key** — and that is correct, not a gap.
  The file deliberately omits bare US-state names (`texas`, `new mexico` are also absent even
  though those strings occur as war-gov locations); an ambiguous bare `georgia → GE` entry could
  hijack a future pinless US record, and `georgia → US` would hijack a country record. Absence
  forces per-record resolution (overrides/supplement), which is the safe failure mode. Do not add one.
- **Pinless Blue Book path is safe.** For a pinless record `"X, Georgia"`, `enrich()` finds no
  country (`nameToIsoCountry("X, Georgia")` → null since only whole-string keys exist), then
  `build-bluebook-data.mjs` applies the documented US default for the USAF domestic index and
  `parseBlueBookState` maps the `, Georgia` tail via `US_STATE_NAMES` → `US-GA`. Verified:
  `parseBlueBookState('Waycross, Georgia') === 'US-GA'`, `nameToIsoCountry('Georgia') === null`.
  (Currently all 9 Blue Book Georgia records are pinned anyway.)
- **Pinned records answer to PIP** (D-029 ride-along fix), so a pin in the wrong Georgia would
  flip iso/region with it — which is exactly how WGV-0154's mislabel manifested, and why fixing
  the pin fixes the attribution.
- **Nominatim cache:** the only Georgia-ish entry a builder uses is
  `"georgia strait|british columbia|ca"` → Strait of Georgia, Canada. Correct.
- **Caucasus text sweep:** zero records in any source mention Tbilisi / Kutaisi / Batumi /
  Abkhazia / Kodori / Caucasus outside WGV-0154 itself.

## Post-fix verification (2026-07-16)

- `node scripts/build-uap-data.mjs` → **`newMints: 0`**, records 222, mappable 154 (unchanged —
  the pin moved, none added or removed).
- `node scripts/build-regions.mjs` → floors pass (US 518 ≥ 500); regions delta is exactly:
  `US` 519→518 (war-gov 39→38), `US-GA` 9→8 (blue-book only), `GE` minted
  (`{"total":1,"bySource":{"war-gov":1}}`, name/centroid/bounds from the committed world
  boundaries).
- Parsed-content diff vs HEAD: the ONLY changed record in `uap-wargov.json` and the only changed
  feature in `uap-wargov.geojson` is WGV-0154; no other source file was rebuilt or touched.
- Re-audit of all six files: 15 Georgia-related records, **0 mismaps**.

## For the main session (Supabase sync NOT run from here)

Records whose `iso_country` / `region_code` / coords changed and need verification after the
next seed window:

- **WGV-0154** — coords 32.3293809,-83.1137366 → **42.0,43.5**; iso_country US → **GE**;
  region_code US-GA → **null**; geo_source zexiro-geocache → **manual** (geo_precision stays
  `country`). Region rollups: US-GA count 9→8, US 519→518, new GE country entry.

That is the complete list — one record.
