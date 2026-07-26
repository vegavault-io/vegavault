# Source Register and Inclusion Gate

Register of record sources: gate verdicts, terms as verified, counts, acquisition paths. Rights posture
and per-source obligations: [COMPLIANCE.md](../COMPLIANCE.md). Terms were fetched and quoted live
2026-07-12; ⚠ marks verdicts that verification changed.

Counts are unit-sensitive (cases, files, pages, and sightings differ) and carry as-of dates. Never sum
across sources; every ingested record carries `source`, `source-record-id`, `source-as-of`.

## The inclusion gate

A source must pass all six to be ingested as a **record source** (pins + cards). Failing sources can still be **link-out references** (cited on cards, never ingested).

| # | Criterion | Test |
|---|-----------|------|
| G1 | **Provenance** | Government/archive origin, or an aggregate with documented sourcing. |
| G2 | **Terms** | Acquisition & redistribution must not violate ToS/IP terms. Content *license flavor* (e.g. NC clauses) is recorded, not gated on (personal, non-commercial project); but no-scraping clauses, paywalls, and explicit republication bans DO gate. |
| G3 | **Access** | A programmatic or one-time-bulk acquisition path exists (bulk ZIP, S3, export endpoint, maintained mirror). Per-page manual viewers fail. |
| G4 | **Structure** | Case-level records mappable to the canonical schema; some geocodability. Page-tier scans need OCR+NER first (defer, don't fail). |
| G5 | **Independence** | Must not re-aggregate other included sources (double-count risk). |
| G6 | **Sustainability** | Refreshable with an as-of date; provenance citable; not a one-off of murky origin. |

**This register lists what the atlas SHIPS.** Every row is a live record source, verdict `INGESTED`,
with its shipped record count. Sources that were evaluated and not ingested are no longer carried here
(2026-07-25): the organisations behind them are findable as **Institutions** on the globe and in the
**Get Involved** directory, and the decisions that excluded them live in
[docs/DECISIONS.md](../docs/DECISIONS.md) (D-078, D-079). A source that leaves the build leaves this file.

---

## Tier 0; Ingested today (first light)

| Source | Operator | Connection | Terms | Records | Verdict |
|---|---|---|---|---|---|
| **war.gov / PURSUE** (via zexiro mirror) | US DoW multi-agency (DoW/AARO, FBI, NASA, State, CIA, DoE, ODNI) | `git clone --filter=blob:none` + `--no-cone` sparse of `zexiro/uap-disclosure-archive`; primary index `raw/records.json`; geocoding seeded by its `raw/sightings/geocache.json` | Content **public domain** (17 U.S.C. §105); mirror code MIT (Louis Wharmby); its `ATTRIBUTION.md` prescribes per-document agency credit; followed on every card | **222 records** (releases 1–2; WARUFO tracks ~334 across 01–04; release 3 not yet mirrored) → 154 pinned / 68 card-only | `INGESTED` |
| **vfp2/pursue-ufo-files** | Dave Morin (community) | `git clone --depth 1`; `data/records.json` | MIT | 161 (release 1; link enrichment only; weak 25/222 title join) | `INGESTED` (secondary) |
|; direct war.gov ZIPs | US DoW | Document ZIPs behind Akamai bot wall (headless browser needed); video ZIPs direct on CloudFront; robots.txt permits | Public domain | ~14 GB media, releases 01–03 | **Media never ingested**; link-out (war.gov canonical, DVIDS for video) |

## Tier 1; US government

| Source | Connection (✓ = exercised live 2026-07-12) | Terms (verified) | Records (as-of) | Verdict |
|---|---|---|---|---|
| **Project Blue Book** | Via NARA series above; 553-case NICAP-derived unknowns list from zexiro, geocoded via its correlations (455/553). **Per-case NARA deep links (2026-07-14):** the series-level `catalog-export-597821.json` in the S3 drop embeds all 10,622 sanitized file units with "«Place», «Month Year»" titles; matched by place+month to 313/553 records (`dataSets/uap/crosswalk/blue-book-naid.json`; ambiguity report + manual-override queue in `dataSets/uap/bluebook-nara/`); the rest link the series page honestly | Public domain | ~12,618 cases / 701 unexplained | `INGESTED` (2026-07-12, NARA-linked 2026-07-14); unknowns subset live as `BB-#####` (553 records, 455 pinned, 313 case-linked); full NARA set remains `INCLUDE` for later |

## Tier 2; International government

| Source | Connection (✓ = exercised live) | Terms (verified) | Records (as-of) | Verdict |
|---|---|---|---|---|
| **GEIPAN** (CNES, France) | ✓ **Bulk XLSX export exercised end-to-end**: two unauthenticated endpoints on the case-search page (`/en/cnes/export/cas` = 1.83 MB cases file, `/en/cnes/export/temoignages` = testimonies). **19 columns incl. Latitude/Longitude; geocoding ships with the data.** Snapshot preserved: `dataSets/sources/geipan/export_cas_2026-06-25.xlsx` | ⚠ **NOT CC BY-NC-ND** (doc claim outdated; likely pre-2021 site). Current mentions légales: all-rights-reserved © CNES; reproduction/extraction allowed only for **private copying** or **educational use** with mandatory notice *"ce document est extrait du site Internet GEIPAN. Informations protégées - Tous droits réservés © CNES (année)"*. Educational use with that notice verbatim is the basis relied on. Rights posture, delivery and notices: [COMPLIANCE.md](../COMPLIANCE.md) §2/§4 — this register records the source's terms, not the legal position | ✓ **3,368 cases** (25 Jun 2026): A=942 · B=1,306 · C=1,014 · **D=106 unexplained**; stats page and export row-count independently agree | `INGESTED` (2026-07-12) as the **thin layer** per Decisions #1; **scoped to C+D only 2026-07-15** (Standing policy 8); **1,120 `GEI-####` cards (1,120 pinned)** = C 1,014 + D 106; A/B (identified, 2,248) excluded, their ids retired-but-reserved in the crosswalk. Body text per [COMPLIANCE.md](../COMPLIANCE.md) §2; CNES notice verbatim on every card; deep-links to GEIPAN case pages. Extraction is ~33% of the catalog |
| **UK MoD → TNA** | ✓ **Discovery API works, no auth** (verified 2026-07-15): `/API/search/records?sps.searchQuery=…&sps.recordSeries=…` paged JSON (reference, description, covering dates, closure status); harvested UFO/"flying saucer" hits across DEFE 24/31, AIR 2/20, PREM → `dataSets/sources/uk-tna/records.json`. IA "British UFO Files" (233 PDFs, verified) = link-out reference only | ✓ Catalogue **metadata is OGL v3.0** (attribution sentence required; carried on every card); **Discovery page images are excluded from free reuse** (never fetched/re-hosted) | ✓ 657 file-level records harvested (452 open, 205 closed/retained excluded from the layer) | `INGESTED` (2026-07-15); 456 `UK-####` records live: 452 open catalogue files (card-only; honest covering-date ranges) + 4 pinned marquee cases (Rendlesham DEFE 24/1948/1, Lakenheath AIR 20/9994, Berwyn AIR 2/19083, Cosford DEFE 24/1959/1); page-image OCR remains a phase-2 project |
| **Canada; LAC "Canada's UFOs"** | ✓ **Defensively mirrored 2026-07-15** (`scripts/canada/fetch-lac-db.mjs`; the DB is officially ARCHIVED on decommissioning infrastructure): results pages `001057-110.01-e.php?q4=<PROV>&sk=` (13 province values parsed from the form) + every item page `001057-119.01-e.php` → `dataSets/sources/canada-lac/raw/` (gitignored) with a **committed preservation manifest**; 5,493 item pages discovered. Parsed compact `items.json` committed. robots: generic UA allowed (2 s pace honored), AI-branded bots disallowed | ⚠ **No per-item rights flag exists** (earlier claim wrong); posture is date-based: Crown ~50 yr ⇒ records ≤1975 PD by age; later = Crown ©, bucket C per [COMPLIANCE.md](../COMPLIANCE.md) §2 | ~5,493 digitized item pages (upstream unit) / sightings grouped by `isn` — **2,357 records shipped**; MIKAN numbers stored as the join key to LAC's new Collection Search | `INGESTED` (2026-07-15); `CAN-#####` layer; sourceUrl = archived item page, indexUrl = new-platform MIKAN search fallback; geocoded via cached Nominatim (© OSM contributors), unresolved = honest card-only |
| **Chile; SEFAA (DGAC)** | ✓ Live and current (monthly case posts through Jun 2026); cases = monthly HTML posts + per-case PDFs, **2018+ only**; year-tag nav; no CSV/API | ✓ **No reuse/licence statement exists on the site** (only a privacy policy); rights unstated | ✓ 1,675 cumulative cases *received* as of Sept 2021 (DGAC article); site only publishes 2018+ | `INGESTED` (2026-07-17); `CL-####` layer, **252 records shipped**; rights unstated ⇒ cite + deep-link each case PDF rather than re-host. Scope is **"Relato" class only** (D-034) — SEFAA publishes no A/B/C/D grading, so the GEIPAN-style C+D split does not apply |
| **Italy; Aeronautica Militare** | ✓ All 31 archive PDFs mirrored 2026-07-15 from `aeronautica.difesa.it/ovni/` (committed `pdf-manifest.json` + sha1s; node fetch fails on the host's TLS; curl used). Text layers extracted (`pdftotext -layout`); a supervised 27-agent pass curated every sighting entry → committed `curated-cases.json` | ✓ MOD public reporting archive; no explicit licence on the page; bucket C, English summaries, deep-link each case's own PDF | ✓ **459 published-as-unidentified entries 1972–2026** (old "140 / 2001–2019" claim stale). Caveat: the 1972–1990 archive's text layer ends mid-1985; 1986–1990 pages are image-only (phase-2 OCR) | `INGESTED` (2026-07-15); `ITA-####` layer; geocoded via cached Nominatim (© OSM contributors) |

## Community directory (link-out tier)

`uap_communities.csv` (repo root, curated 2026-07-14) → `scripts/build-communities.mjs` → `git/data/uap-communities.json`, powering the **Get Involved** pill on Region cards. 57 organizations/communities: MUFON + state chapters, scientific/academic groups (SCU, Galileo Project, Sol Foundation), advocacy, experiencer support, museums/archives, conferences, government programs, and online communities (subreddits, forums).

**Not a record source and not gated**; the inclusion gate governs ingested records; these are pure link-out references: no gislinks, no pins, no cards, nothing re-hosted. Each row cites only its own public URL. Rows the curation pass couldn't confirm carry an `unverified` flag, displayed on the row. This does not touch the record-source verdicts above; NUFORC/MUFON/Enigma stay `EXCLUDE` as record sources; linking out to their sites is exactly the sanctioned fallback.

## Standing decisions

1. **GEIPAN**: posture and notices per [COMPLIANCE.md](../COMPLIANCE.md) §2/§4 (D-030); scope is C+D
   only (D-018); body text is DB-only and never committed; every card deep-links its GEIPAN case page.
   Backstop, untested: CNES is an EPIC under the French CRPA open-data framework.
2. **Canada LAC**: mirrored 2026-07-15 before decommissioning; rights split per record
   ([COMPLIANCE.md](../COMPLIANCE.md) §4).

## Pre-public-deploy checklist


## Delivery architecture (2026-07-13; all-dynamic)

No record tiddlers are baked into the wiki. Every card materializes on demand (live counts on the
Catalog card; never hardcoded here):

- **Record store** = the app's own Supabase project **`uap-atlas`** (`sdrueohedxvmagtrfmfd`, us-west-1, $10/mo, org `troy@teluric.io's Org`). One table `uap_records` (gislink PK, source column, RLS anon-read-only). Seeded by `scripts/push-uap-to-supabase.mjs` via a `seed_uap_records(jsonb)` RPC whose anon grant was **revoked after seeding** (re-grant via migration to re-seed).
- **Cards**: `parent-message-handler.tid` fetches `?gislink=eq.<X>` with the anon key on first navigation, renders a per-source template (war.gov media links / Blue Book / GEIPAN full text + notice / …), and adds a transient tiddler; the session cache. Since D-030 the GEIPAN narrative ships in the DB (`body_long`); the git/data blobs stay facts-tier.
- **Lazy static JSON** stays for what it's good at: globe geojson per source (lazy Cesium layers, clustered) and finder lists (`uap-*.json`, fetched once per pill and cached).
- Wiki HTML is flat: it no longer scales with record count, so the ~13k-tiddler ceiling is irrelevant.

## Standing policies (apply to every source)

1. **Media link-out**: never re-host source video or PDF bulk. Thumbnails per
   [COMPLIANCE.md](../COMPLIANCE.md) §2 (D-043): public-domain sources hotlink the holding host;
   rights-reserved records held locally get a committed degraded teaser of 50 KB or less under
   `git/thumbnails/teasers/`; neither path re-hosts a source asset.
2. **Attribution**; per-document agency credit (zexiro `ATTRIBUTION.md` model); provenance caption on every card (`source-url`, `license`, `source-as-of`); GEIPAN cards additionally carry the mandatory CNES notice.
3. **No silent merges**; precedence: government office > national archive > aggregator; merges recorded in `dataSets/uap/crosswalk/same-as.json`; manual confirm for marquee cases.
4. **Geocoding honesty**; overrides + `geo-precision`; offworld/unlocated = card-only; region-centroid pins say so on the card.
5. **Counts discipline**; dashboards group by source; no cross-source grand totals without a crosswalk.
6. **Scale ceilings** (fcATLAS production evidence); ≤~1k features per Ion asset; ≤~13k baked tiddlers per wiki (beyond: JSON-only records + curated cards); ≤~3 MB per externalized JSON blob.
7. **Mirror fragile sources locally**; zexiro/vfp2 are single-maintainer repos; LAC DB is mid-decommission. `dataSets/sources/` is the local archive of record.
8. **Record scope; unexplained + insufficient-data only.** The atlas shows only records whose disposition is *unexplained/unidentified* OR *insufficient data* ("unidentified for lack of data"); EXCLUDE anything classified *identified / explained / probably-identified* (known object, aircraft, balloon, astronomical, satellite, hoax, …). GEIPAN ⇒ classes C+D only (A/B dropped, 2026-07-15); Chile SEFAA ⇒ **"Relato" class only** (D-034; SEFAA publishes no A/B/C/D grading). Sources that carry **no disposition classification** (disclosure documents, archival report records; war.gov, UK TNA, Canada LAC, Brazil Fundo OVNI) are kept **in full**: nothing to adjudicate, no filter applies. Excluded records keep their crosswalk ids reserved (append-only) so a later reclassification resurfaces under the original gislink.
9. **Card bodies**: every record card carries the source's text per [COMPLIANCE.md](../COMPLIANCE.md)
   §2. Non-English sources default to a labeled English translation (`body_long_en`, D-032) with the
   original one toggle away. Public-domain body packs are committed under `dataSets/uap/card-bodies/`;
   rights-reserved packs are DB-only and gitignored. Generated stand-in bodies are retired (D-030).

## Work queue

Current open work: [docs/CHANGELOG.md](../docs/CHANGELOG.md) under Open.
