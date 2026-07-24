# Data

Where every record comes from, what we are allowed to do with it, how it is built, and how to add or enrich a
source. The authoritative per-source register (licence, ToS, volume, contact) is
[dataSets/SOURCES.md](../dataSets/SOURCES.md) — this doc is the *pipeline*.

---

## 1. The inclusion gate

A source gets in only if **all four** hold. This is not bureaucracy; it is the thing that makes the archive
citable.

1. **Authoritative or documented.** A government release, an official archive, or a compilation with a
   documented provenance chain. Not a forum scrape.
2. **Legally usable.** Public domain, an open licence, or a specific exception we can name *and satisfy*
   (GEIPAN's educational-use clause, Hatch's family permission).
3. **Per-record provenance.** Every record must carry an id that resolves to a real page/document at the
   source. If we cannot link back to it, we cannot publish it.
4. **Stable identity.** Records must have a source id we can freeze a `gislink` against.

Sources that fail today: NUFORC (ToS forbids republication — an email request is queued, see SOURCES.md),
AARO's own portal (Akamai-walled, no bulk export).

---

## 2. The sources

| Key | Records | What | Licence / basis | Build script |
|---|---|---|---|---|
| `war-gov` | 222 | US Dept of War **PURSUE** releases 1–2 (documents, imagery, DVIDS video) | Public domain (US Gov) | `build-uap-data.mjs` |
| `blue-book` | 553 | USAF **Project Blue Book** cases closed as **UNKNOWN**; each card deep-links its own digitized case file in the NARA catalog (sanitized series NAID 597821) where matched — 313 case-linked, 240 series-linked (see `dataSets/uap/bluebook-nara/`) | Public domain (US Gov, 17 U.S.C. §105) | `build-bluebook-data.mjs` (+ `scripts/bluebook/fetch-catalog-naids.mjs`, `build-naid-crosswalk.mjs`) |
| `geipan` | 1,120 | **GEIPAN / CNES** (France) case files, **classes C+D only** (C 1,014 + D 106; A/B excluded 2026-07-15 per the record-scope standing policy, D-018 — the 3,368-case snapshot stays local). Restored to the public app 2026-07-15 (D-016; facts-only card discipline unchanged) | © CNES — *educational-use exception*, see §5 | `build-geipan-data.mjs` |
| `hatch-u` | 0 | Larry Hatch **\*U\*** — **removed 2026-07-14** (migration 004; re-seedable from dataSets + crosswalk if it returns) | MIT re-release (A. Kehoe) | retired |
| `canada-lac` | 2,357 | **Library and Archives Canada** "Canada's UFOs" (1947–1995), mirrored before decommissioning; record grain = sighting event (pages grouped by date+place — `isn`/MIKAN turned out to be file/collection ids); LAC file citation in `case_number`; 571 undated pages preserved in the mirror but not recordized | ≤1975 PD by age (Crown 50-yr; 1,511 records); later Crown © facts-only | `build-canada-data.mjs` |
| `italy-am` | 459 | **Aeronautica Militare** OVNI archive 1972–2026, entries the AM published as unidentified; curated from its own PDFs | Italian MOD public archive; facts + own gloss | `build-italy-data.mjs` |
| `uk-tna` | 456 | **UK MoD UFO files** at The National Archives: 452 open catalogue records (card-only) + 4 pinned marquee cases | Metadata OGL v3.0 (attributed); images never re-hosted | `build-uk-data.mjs` |
| `institutions` | 145 | UAP/SETI organisations, programmes, observatories | Compiled; each entry links to its official page | `build-institutions.mjs` |
| `regions` | 168 | World → countries-with-records → all US states / FR départements (table mirrors `regions.json` exactly — D-019) | ISO 3166 + Natural Earth | `build-regions.mjs` |

**Public archive: 5,167 records in `uap_records`, all visible (2,357 canada-lac + 1,120 geipan + 553 blue-book + 459 italy-am + 456 uk-tna + 222 war-gov) + 145 institutions. 2,573 records carry full-text bodies (222 war-gov PD + 320 blue-book record-card transcriptions PD + 452 uk-tna OGL Track-1; 1,120 geipan + 459 italy-am generated Track-2 — CARD_BODY_FULLTEXT_SPEC Phases A+B; committed under `dataSets/uap/card-bodies/`).**

---

## 3. The pipeline

```
dataSets/sources/<source>/       raw, as fetched. NEVER edited by hand.
        │
        ▼  scripts/build-<source>-data.mjs
        │     1. read raw
        │     2. freeze ids   → dataSets/uap/crosswalk/<source>.json   (append-only)
        │     3. geo-enrich   → scripts/lib/geo-enrich.mjs  (PIP against real boundaries)
        │     4. classify     → domain (air/sea/space/lunar), precision, iso_country, region_code
        │     5. emit
        ▼
git/data/<source>.json       ← RICH: keyed by gislink, every field. Cards/finders read this.
git/data/<source>.geojson    ← THIN: map pins only. The globe reads this.
        │
        ▼  scripts/push-uap-to-supabase.mjs
Supabase uap_records          ← what the CARDS and the CHAT actually read.
```

### Run a build

```bash
node scripts/build-uap-data.mjs        # war.gov
node scripts/build-bluebook-data.mjs
node scripts/build-geipan-data.mjs
node scripts/build-canada-data.mjs     # LAC mirror -> CAN-##### (cached Nominatim geocode)
node scripts/build-italy-data.mjs      # AM curated cases -> ITA-####
node scripts/build-uk-data.mjs         # TNA Discovery harvest + marquee -> UK-####
node scripts/build-institutions.mjs
node scripts/build-regions.mjs         # AFTER all source builds
```

Every build prints a summary. **Check `newMints`.**

```json
{"source":"war-gov","records":222,"mappable":154,"wikiOnly":68,"newMints":0}
```

- `newMints: 0` → ids are frozen, nothing renumbered. **This is what you want.**
- `newMints: > 0` → you added records (fine, if intended) **or a source id changed and you just renumbered
  existing records, silently breaking every deep link to them** (not fine). If you did not expect it, stop.
- `wikiOnly` → records with no coordinates. They get a card, no pin, and the card says why. This is correct
  behaviour, not a gap to be filled with a guess.

### Push to Supabase

```bash
node scripts/push-uap-to-supabase.mjs        # needs a service key; see RUNBOOK
node scripts/push-regions-to-supabase.mjs
```

### Institution enrichment — Google Places (D-024)

Institution cards are **business listings**: website (curated `url`), plus address / phone / Google-Maps
link from Google Places. Build-time, cached, gated. **The gate is load-bearing** — Places fuzzy-matches
historical UAP *programs/panels* to unrelated namesake businesses ("Project Blue Book" → *Bluebook EHR*), so
a wrong phone on a card is a false claim. Never loosen it without re-reading D-024.

```bash
# 1. fetch (one-time cost; caches every response, hits AND notFound, per gislink)
GOOGLE_PLACES_API_KEY=AIza… node scripts/fetch-institution-places.mjs   # ~145 calls ≈ $5, needs "Places API (New)"
# 2. gate: re-derive git/data/institution-places.json from cache — accepts a match
#    ONLY when near the HQ coord AND name-similar, + a hand blocklist. FREE, re-runnable.
node scripts/gate-institution-places.mjs --report      # 37/145 accepted
# 3. merge into rows + seed (grant → seed → revoke; only the institutions RPC)
node scripts/build-institutions.mjs
#    grant execute on seed_institutions to anon;  POST the rows to rpc/seed_institutions;  revoke.
```
Cache lives at `scripts/cache/google-places/<gislink>.json` (committed — re-runs cost nothing; delete a file
to pay-to-refresh it). Live DB columns `address/phone/maps_url/place_id/business_status` (migration record
`supabase/migrations/010_institution_places.sql`).

### Elected officials (Get Involved)

- **US** — `git/data/elected-officials.json`, trimmed from the sibling fcATLAS dataset by
  `scripts/import-elected-officials.mjs` (national executive + congressional leadership + per-state federal
  delegations + governors; byCounty/legislatures dropped). Rides as a Get Involved child on US region cards.
- **International** — `git/data/officials-intl.json` from **Wikidata** (CC0) via
  `scripts/build-officials-intl.mjs` (head of state P35 + head of government P6 for the 20 `regions.json`
  countries), each followed by a curated national "find your representatives" roster link. Non-US region
  cards. Regenerate deliberately — leaders change with elections.

> **The files and the DB must agree.** They are two consumers of the same truth (globe reads files, cards read
> DB). If you change a record in a build script, push it. A one-line fix that skips the push produces a card
> that contradicts its own pin.

---

## 4. Field schema

### `uap_records` (Supabase) / `git/data/<source>.json`

| Field | Notes |
|---|---|
| `gislink` | **PK.** Permanent public id. Append-only. |
| `source` | `war-gov` \| `blue-book` \| `geipan` \| `canada-lac` \| `italy-am` \| `uk-tna` |
| `source_record_id` | the source's own id — the thing the crosswalk freezes against |
| `title` | source's title (still contains the source's own id — the card splits it out) |
| `agency` | |
| `record_type` | `document` \| `image` \| `video` \| `case` |
| `event_date` | **date of incident**. May be null. Hatch goes to 593 BCE (negative years). |
| `release_date` | **date of report/release** — war.gov only. Null elsewhere; *do not fabricate*. |
| `location_name` | as the source gives it — including non-geographic tokens (`CENTCOM`) |
| `lat`, `lng` | null when the source gives no location. **Never invented.** |
| `geo_precision` | `exact` \| `city` \| `region` \| `orbital` \| `lunar` \| `none` — drives the card's honesty note |
| `uap_domain` | `air` \| `sea` \| `space` \| `lunar` |
| `iso_country`, `region_code` | ISO 3166; region-precision pins get name-map only (a centroid is too vague to PIP) |
| `summary` / `description` | narrative |
| `class_code` | **GEIPAN only** — A/B/C/D |
| `credibility`, `strangeness` | **Hatch only** — 0–15 each |
| `case_number` | Blue Book (USAF case no.) · Canada (MIKAN no.) · UK (TNA reference) |
| `media` | jsonb: `[{type,url}]` — war.gov documents/videos |
| `source_url` | the record's real page. **Must resolve.** Blue Book: the case's own NARA catalog entry (`catalog.archives.gov/id/<naId>`), or the sanitized series page when unmatched |
| `nara_naid`, `nara_match` | **Blue Book only** — the matched file-unit NAID and how it was linked (`case` \| `series`). `series` renders an honest fallback note on the card |
| `index_url` | **Blue Book only** — the NICAP unknowns list the layer is indexed from (geocoding credit) |
| `license`, `source_as_of` | provenance |

### Reference data (`git/data/`)

| File | What | Used by |
|---|---|---|
| `geo-aliases.json` | non-geographic tokens → categorical labels (`CENTCOM` → "U.S. Central Command (AOR)") | card Location |
| `marine.geojson` | 296 named seas/gulfs/straits (Natural Earth 10m) | sea-row naming + globe shading |
| `boundaries/*.geojson` | world countries, US states, FR départements | geo-enrichment (PIP), region layers |

---

## 5. Compliance: the parts you must not "simplify"

### GEIPAN — indexed, not republished
Our right to use GEIPAN rests on the French *"copie privée ou à visée éducative"* exception. The terms of that
bargain, encoded in the build and the card:

- Publish **bare facts + our own gloss** (date, commune, class code, our plain-English class explanation).
- **Never republish the narrative columns** from the export. Ever.
- Every GEIPAN card **deep-links** to the case at cnes-geipan.fr.
- Every GEIPAN card carries the CNES notice **verbatim**:
  > « ce document est extrait du site Internet GEIPAN. Informations protégées - Tous droits réservés © CNES (2026) »

If you find yourself widening what a GEIPAN card shows, you are re-opening a licensing question, not making a
UI improvement.

### Hatch — attribution is the permission
The *U* database is used via Adam Kehoe's MIT re-release **with documented family permission**. Cards keep
Hatch's original telegraphic description style and name him. Don't launder the attribution.

### war.gov — public domain, but Akamai-walled
Records are public domain. The *images* are not reachable: war.gov's Akamai edge 403s cross-site `<img>`
hotlinks (browser then blocks with `ERR_BLOCKED_BY_ORB`), 403s datacenter proxies (a Netlify rewrite fails),
and IP-blocks direct fetches after a short burst. **We keep the thumbnail URLs as provenance and render format
icons instead.** Don't re-litigate this; see [DECISIONS.md](DECISIONS.md#d-006). Fixing it means self-hosting
the 136 images, which is a storage decision.

---

## 6. How to add a new source

1. **Gate it.** Walk §1. Record the verdict, licence, ToS quote, and volume in
   [dataSets/SOURCES.md](../dataSets/SOURCES.md). If it fails, write down *why* — that record is valuable.
2. **Land the raw data** under `dataSets/sources/<name>/`. Never hand-edit it.
3. **Pick a prefix** (`XYZ-####`) and add it to the `gislink` table in
   [ARCHITECTURE.md](ARCHITECTURE.md#2-gislink--the-spine). It must not collide.
4. **Write `scripts/build-<name>-data.mjs`.** Copy the closest existing builder. It must:
   - freeze ids into `dataSets/uap/crosswalk/<name>.json` and report `newMints`
   - call `geo-enrich` for coordinates → `iso_country` / `region_code`
   - emit both the rich `.json` and the thin `.geojson`
   - **leave `lat`/`lng` null when the source has no location** (do not geocode a guess)
5. **Teach the card.** In `$__custom_parent-message-handler.tid`:
   - add the source to `SOURCE_META` (label + css class)
   - add its id-split rule in `normalizeRow()` (§4a of the spec)
   - add its `detail` line and its `provenance()` footer
   - **do not add a new layout.** Same fields, same order. That is the whole point.
6. **Add a layer** in `vegavault.js` (`UAP_LAYERS`) + a finder pill.
7. **Push to Supabase**, then verify a card, a pin, and a chat answer all agree.
8. **Log it** in [CHANGELOG.md](CHANGELOG.md) and add an ADR to [DECISIONS.md](DECISIONS.md) if you made a
   judgement call.

## 7. How to enrich an existing source

Enrichment = *more truth per record*, never *more records that look truthy*.

Good enrichment, roughly in order of value:

- **Coordinates for `wikiOnly` records** — but only from a real gazetteer/geocoder with a precision label.
  A city-precision hit is enrichment; a country centroid pretending to be an incident site is a lie.
- **Report dates** for sources that have them upstream (only war.gov does today).
- **Media links** — more documents per record.
- **Better `location_name` parsing** — e.g. Blue Book's 98 ungeocoded rows are mostly typo'd place names
  ("Witchita, Kansas") and raw DMS strings (`41'N-35'W (Atlantic)`). Parsing those *correctly* is real work
  worth doing; parsing them *approximately* is worse than leaving them.
- **New alias entries** in `geo-aliases.json` when a source uses a non-geographic token.

After any enrichment: rebuild → check `newMints: 0` → push to Supabase → spot-check a card.
