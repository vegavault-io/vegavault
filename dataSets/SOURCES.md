# VegaVault — Source Register & Inclusion Gate

Compiled 2026-07-12 from `UAP_Records_Master_Reference.md` (same-day research), the ingested mirrors on disk, and a **live 8-agent verification sweep run 2026-07-12** (terms pages fetched and quoted, exports exercised end-to-end, counts re-checked). Verification changed several verdicts — see ⚠ markers.

Counts are **unit-sensitive** (cases ≠ files ≠ pages ≠ sightings) and carry as-of dates. Never sum across sources; every ingested record carries `source`, `source-record-id`, `source-as-of`.

## The inclusion gate

A source must pass all six to be ingested as a **record source** (pins + cards). Failing sources can still be **link-out references** (cited on cards, never ingested).

| # | Criterion | Test |
|---|-----------|------|
| G1 | **Provenance** | Government/archive origin, or an aggregate with documented sourcing. |
| G2 | **Terms** | Acquisition & redistribution must not violate ToS/IP terms. Content *license flavor* (e.g. NC clauses) is recorded, not gated on (personal, non-commercial project) — but no-scraping clauses, paywalls, and explicit republication bans DO gate. |
| G3 | **Access** | A programmatic or one-time-bulk acquisition path exists (bulk ZIP, S3, export endpoint, maintained mirror). Per-page manual viewers fail. |
| G4 | **Structure** | Case-level records mappable to the canonical schema; some geocodability. Page-tier scans need OCR+NER first (defer, don't fail). |
| G5 | **Independence** | Must not re-aggregate other included sources (double-count risk). |
| G6 | **Sustainability** | Refreshable with an as-of date; provenance citable; not a one-off of murky origin. |

**Verdicts:** `INGESTED` · `INCLUDE` (passes, queued) · `CONDITIONAL` (passes with named constraint) · `DEFER` (blocked on effort/format) · `EXCLUDE` (fails gate; link-out only)

**The big compliance pattern (from verification):** US government sources are public-domain and frictionless; foreign government sources are easy to *acquire* but murky to *republish*; civilian aggregators are ToS-hostile across the board (every one of NUFORC / MUFON / Enigma / UFODNA fails G2/G3) — the **Hatch *U*** database is the lone clean civilian set.

---

## Tier 0 — Ingested today (first light)

| Source | Operator | Connection | Terms | Records | Verdict |
|---|---|---|---|---|---|
| **war.gov / PURSUE** (via zexiro mirror) | US DoW multi-agency (DoW/AARO, FBI, NASA, State, CIA, DoE, ODNI) | `git clone --filter=blob:none` + `--no-cone` sparse of `zexiro/uap-disclosure-archive`; primary index `raw/records.json`; geocoding seeded by its `raw/sightings/geocache.json` | Content **public domain** (17 U.S.C. §105); mirror code MIT (Louis Wharmby); its `ATTRIBUTION.md` prescribes per-document agency credit — followed on every card | **222 records** (releases 1–2; WARUFO tracks ~334 across 01–04; release 3 not yet mirrored) → 154 pinned / 68 card-only | `INGESTED` |
| **vfp2/pursue-ufo-files** | Dave Morin (community) | `git clone --depth 1`; `data/records.json` | MIT | 161 (release 1; link enrichment only — weak 25/222 title join) | `INGESTED` (secondary) |
| — direct war.gov ZIPs | US DoW | Document ZIPs behind Akamai bot wall (headless browser needed); video ZIPs direct on CloudFront; robots.txt permits | Public domain | ~14 GB media, releases 01–03 | **Media never ingested** — link-out (war.gov canonical, DVIDS for video) |

## Tier 1 — US government (authoritative spine)

| Source | Connection (✓ = exercised live 2026-07-12) | Terms (verified) | Records (as-of) | Verdict |
|---|---|---|---|---|
| **NARA UAP bulk download** | ✓ Public S3, **anonymous ListObjectsV2 works** (`s3.amazonaws.com/NARAprodstorage/?list-type=2&prefix=lz/bulk-downloads/uaps/`) — whole tree programmatically enumerable; ZIPs + per-record `catalog-export-<naId>.json`; page states "at least three times a year" updates, last 2025-04-24 | Public domain (US gov works); **per-record JSON carries machine-readable `useRestriction` rights flags** (some AV items "Restricted - Possibly: Copyright") → rights-filter at ingest | ~800 GB–1 TB visible (largest: sanitized Blue Book case files ~679 GB/10 ZIPs; Blue Book stills 36.5 GB; Air Intel Reports 33.7 GB) | `INCLUDE` — the spine; cherry-pick metadata JSON + Blue Book first; never bulk-mirror |
| **Project Blue Book** | Via NARA series above; 553-case NICAP-derived unknowns list from zexiro, geocoded via its correlations (455/553). **Per-case NARA deep links (2026-07-14):** the series-level `catalog-export-597821.json` in the S3 drop embeds all 10,622 sanitized file units with "«Place», «Month Year»" titles — matched by place+month to 313/553 records (`dataSets/uap/crosswalk/blue-book-naid.json`; ambiguity report + manual-override queue in `dataSets/uap/bluebook-nara/`); the rest link the series page honestly | Public domain | ~12,618 cases / 701 unexplained | `INGESTED` (2026-07-12, NARA-linked 2026-07-14) — unknowns subset live as `BB-#####` (553 records, 455 pinned, 313 case-linked); full NARA set remains `INCLUDE` for later |
| **AARO** (aaro.mil) | ⚠ Akamai TLS-fingerprint wall 403s all scripted clients (curl + WebFetch) — **manual/browser-automation acquisition only** (same pattern as war.gov docs); PDF case-resolution reports + analytical papers | Public domain (DoD works) | ~1,600–1,800 catalogued cases (analysis layer) | `INCLUDE` as **overlay** on cards ("what the government concluded"), not a pin layer |
| **ODNI/AARO annual reports** | Direct PDF | Public domain | Aggregate stats (FY2024: 757 new reports) | `INCLUDE` as stats tier |
| **NUFORC** | ⚠ **No official export exists** (doc was wrong — Data Bank is browse-only, no download buttons anywhere). Bulk historically by emailing the CTO. Mirrors are frozen snapshots: HF `kcimc/NUFORC` = 147,890 reports (Jan 2024 scrape; card admits "true license may actually be significantly more restrictive" than its MIT tag); `timothyrenner` repo ~110k, unmaintained since 2024-05, README itself warns NUFORC ToS "forbid both scraping and distributing the data" | ✓ ToS quoted (nuforc.org/terms): scraping banned **for any purpose** (not just commercial); site copyright notice bans "use or reproduction **within any application** without written consent" — an atlas is exactly that | **180,000+** (nuforc.org/about-us, 2026-07-12) — doc's ~110k/~90k-geocoded figures were mirror artifacts, 30–40% low | ⚠ `EXCLUDE pending written consent` (was CONDITIONAL) — clean path: email webmaster@ufocenter.com / CTO Christian Stepien; about page says data "is made available to experienced UFO investigators and researchers" |
| **The Black Vault** | Site archive (FOIA compilations incl. CIA collection, Australia compilation) | Underlying docs PD; compilation is the operator's | 100,000s of document units | `EXCLUDE` as records (G5: re-hosts what we take from origin) — link-out reference |
| **NASA ASRS** | Online DB search, CSV/XLS export ≤10k rows | Public domain | UAP-topic subset; de-identified, no precise coords | `CONDITIONAL` — text corpus only; defer until search tier exists |
| **FAA** | Mostly FOIA-only | Public domain | Limited public data | `DEFER` — watch |

## Tier 2 — International government

| Source | Connection (✓ = exercised live) | Terms (verified) | Records (as-of) | Verdict |
|---|---|---|---|---|
| **GEIPAN** (CNES, France) | ✓ **Bulk XLSX export exercised end-to-end**: two unauthenticated endpoints on the case-search page (`/en/cnes/export/cas` = 1.83 MB cases file, `/en/cnes/export/temoignages` = testimonies). **19 columns incl. Latitude/Longitude — geocoding ships with the data.** Snapshot preserved: `dataSets/sources/geipan/export_cas_2026-06-25.xlsx` | ⚠ **NOT CC BY-NC-ND** (doc claim outdated — likely pre-2021 site). Current mentions légales: all-rights-reserved © CNES; reproduction/extraction allowed only for **private copying** or **educational use** with mandatory notice *"ce document est extrait du site Internet GEIPAN. Informations protégées - Tous droits réservés © CNES (année)"*. Private/local use is covered; **public republication is not licensed** (untested fallback: French CRPA/Loi Lemaire public-sector-information argument) | ✓ **3,368 cases** (25 Jun 2026): A=942 · B=1,306 · C=1,014 · **D=106 unexplained** — stats page and export row-count independently agree | `INGESTED` (2026-07-12) as the **thin layer** per Decisions #1; **scoped to C+D only 2026-07-15** (Standing policy 8) — **1,120 `GEI-####` cards (1,120 pinned)** = C 1,014 + D 106; A/B (identified, 2,248) excluded, their ids retired-but-reserved in the crosswalk. Bare facts + own gloss only, CNES notice verbatim on every card, deep-links to GEIPAN case pages; deploy-time courtesy email still on the checklist. Extraction is now ~33% of the catalog — materially less EU database-right exposure |
| **UK MoD → TNA** | ✓ **Discovery API works, no auth** (verified 2026-07-15): `/API/search/records?sps.searchQuery=…&sps.recordSeries=…` paged JSON (reference, description, covering dates, closure status); harvested UFO/"flying saucer" hits across DEFE 24/31, AIR 2/20, PREM → `dataSets/sources/uk-tna/records.json`. IA "British UFO Files" (233 PDFs, verified) = link-out reference only | ✓ Catalogue **metadata is OGL v3.0** (attribution sentence required — carried on every card); **Discovery page images are excluded from free reuse** (never fetched/re-hosted) | ✓ 657 file-level records harvested (452 open, 205 closed/retained excluded from the layer) | `INGESTED` (2026-07-15) — 456 `UK-####` records live: 452 open catalogue files (card-only; honest covering-date ranges) + 4 pinned marquee cases (Rendlesham DEFE 24/1948/1, Lakenheath AIR 20/9994, Berwyn AIR 2/19083, Cosford DEFE 24/1959/1); page-image OCR remains a phase-2 project |
| **Canada — LAC "Canada's UFOs"** | ✓ **Defensively mirrored 2026-07-15** (`scripts/canada/fetch-lac-db.mjs`; the DB is officially ARCHIVED on decommissioning infrastructure): results pages `001057-110.01-e.php?q4=<PROV>&sk=` (13 province values parsed from the form) + every item page `001057-119.01-e.php` → `dataSets/sources/canada-lac/raw/` (gitignored) with a **committed preservation manifest**; 5,493 item pages discovered. Parsed compact `items.json` committed. robots: generic UA allowed (2 s pace honored), AI-branded bots disallowed | ⚠ **No per-item rights flag exists** (earlier claim wrong) — posture is date-based: Crown ~50 yr ⇒ records ≤1975 PD by age; later = Crown ©, facts + own gloss under non-commercial fair dealing. LAC courtesy note on the pre-launch checklist | ~5,493 digitized item pages / sightings grouped by `isn`; MIKAN numbers stored as the join key to LAC's new Collection Search | `INGESTED` (2026-07-15) — `CAN-#####` layer; sourceUrl = archived item page, indexUrl = new-platform MIKAN search fallback; geocoded via cached Nominatim (© OSM contributors), unresolved = honest card-only |
| **Chile — SEFAA (DGAC)** | ✓ Live and current (monthly case posts through Jun 2026); cases = monthly HTML posts + per-case PDFs, **2018+ only**; year-tag nav; no CSV/API | ✓ **No reuse/licence statement exists on the site** (only a privacy policy) — rights unstated | ✓ 1,675 cumulative cases *received* as of Sept 2021 (DGAC article); site only publishes 2018+ | `CONDITIONAL` (upgraded from DEFER) — small polite scrape of post index + PDFs is trivially feasible; rights unstated ⇒ cite + link PDFs rather than re-host. **Ingest C+D only** (drop A+B) per Standing policy 8, exactly like GEIPAN |
| Spain — Biblioteca Virtual de Defensa | Per-file PDF viewer | MOD public | 80 expedientes / ~1,900 pages | `DEFER` — small, page-tier |
| Sweden — AFU | Mostly physical/onsite | Reuse by arrangement | ~20,000 obs; ~2,000 Armed Forces cases | `DEFER` — G3 fail today |
| Belgium — COBEPS | PDF reports/books | Research-org materials | 1,282 notifications, 456 unexplained (1989–90 wave) | `DEFER` — marquee-case cards only |
| **Italy — Aeronautica Militare** | ✓ All 31 archive PDFs mirrored 2026-07-15 from `aeronautica.difesa.it/ovni/` (committed `pdf-manifest.json` + sha1s; node fetch fails on the host's TLS — curl used). Text layers extracted (`pdftotext -layout`); a supervised 27-agent pass curated every sighting entry → committed `curated-cases.json` | ✓ MOD public reporting archive; no explicit licence on the page — facts + our own English glosses, deep-link each case's own PDF | ✓ **459 published-as-unidentified entries 1972–2026** (old "140 / 2001–2019" claim stale). Caveat: the 1972–1990 archive's text layer ends mid-1985 — 1986–1990 pages are image-only (phase-2 OCR) | `INGESTED` (2026-07-15) — `ITA-####` layer; geocoded via cached Nominatim (© OSM contributors) |
| Denmark — SUFOI release | Bulk scans on Internet Archive | SUFOI/public | ~15,000 sightings | `DEFER` — bulk exists but page-tier |
| Norway — Digitalarkivet | Image viewer | Archive public | 296 pages | `DEFER` — tiny |
| Canadian UFO Survey (Rutkowski) | Annual PDFs; raw DB withheld | Copyright reserved | >26,000 cumulative | `EXCLUDE` as records — stats citations only |
| Brazil — Fundo OVNI (SIAN) | Gov.br login, per-file | Public archive w/ login | ~924 dossiers | `DEFER` — marquee cases (Op. Prato, 1986 Night) as curated cards first |
| Uruguay — CRIDOVNI | No public DB | — | 1,570 denuncias, 47 unexplained | `EXCLUDE` as records — stats + link-out |
| Argentina — CIAE | Annual PDFs 2015–25 | Gov public | >300, all identified | `DEFER` |
| Peru / Mexico / China / Japan | Nothing published / private copyright | — | — | `EXCLUDE` — nothing ingestible |
| Australia — NAA | Via Black Vault compilation (~7,700 pages) | NAA public; compilation Black Vault's | pages | `DEFER` — page-tier |
| New Zealand — NZDF | Scanned PDF, some embargoed to 2050 | Crown | 2,010 pages / 15 vols | `DEFER` |
| USSR Setka / KGB Blue Folder | Unreleased / circulating copies | Provenance murky | ~3,000 / 124 pages | `EXCLUDE` / `DEFER` (G6) |
| EuroUFO index | Web index, no bulk | Per-org | 3,000+ | `DEFER` — partner, not bulk source |

## Tier 3 — Aggregators & civilian databases

| Source | Connection (✓ = exercised live) | Terms (verified) | Records | Verdict |
|---|---|---|---|---|
| **Larry Hatch *U*** | ✓ **Downloaded and row-counted end-to-end**: `github.com/adam-kehoe/hatch_database` — `hatch_data.csv` (7.2 MB) + `hatch_data.json` (16.5 MB). **Exactly 18,123 rows verified; lat/lng on all rows; elevation on ~62%.** Kehoe blog is dead (DNS gone) but data outlived it. Richer re-decode + original `U.RND` binary at `richgel999/ufo_data`. Repo dormant since 2021 → **mirrored locally**: `dataSets/sources/hatch/hatch_data.csv` | ✓ MIT (re-publisher, © 2021 Adam Kehoe); underlying compilation © 1994–2002 Larry Hatch, redistribution resting on **documented family permission** (nephew w/ power of attorney via Isaac Koi; corroborated by David Marler, Nat'l UFO Historical Records Center) — verbal, not written, but attested in two independent repos | 18,123 cases, 593 BCE–2003 CE | `INGESTED` (2026-07-12) — `HAT-#####`, 18,120 pinned; **dynamic cards** (no baked tiddlers — materialized from 10 JSON shards on demand) + clustered pins; the platform's first over-wiki-budget layer |
| **UFODNA** | ⚠ **Now gated**: query DB + document library demand a "clearance code"; advertised CSV/KML export unreachable; `/terms` and `/robots.txt` both 404 — **no terms of any kind exist**; only contact is a personal Gmail. Also hosts "non-human DNA" pseudoscience — credibility concern | None stated (hard G2 fail) | 345,543+ reports / 507,438+ docs (self-reported, matches doc) — explicitly re-aggregates Blue Book/FBI/CIA + civilian catalogs | `EXCLUDE` (hardened) — three stacking blockers: no terms, gated data, aggregator-of-aggregators (G5). Go to its primary sources instead |
| **MUFON CMS** | ✓ Paywalled: Basic $59.88/yr → Researcher $399.88/yr; CMS search is an Enhanced ($119.88/yr) benefit; unauthenticated endpoint 403s | ✓ Search-DB T&C quoted: downloading anything to distribute "free or monetized, in any medium, without our express written consent is forbidden" — **even non-commercial redistribution banned** | ⚠ **145,000 cases** (MUFON's own Nov 2025 article; doc's 100k+ outdated) | `EXCLUDE` — G2+G3 fail. Alternate research avenue: "Worldwide UFO Database (MUFON)" collection at Rice University archives |
| **Enigma Labs** | ⚠ View-only web/app; promised API never materialized; no export | ✓ ToS (updated 23 Jun 2026) bans all automated collection without prior written consent; submissions license runs to Enigma only. The 2022 "free to query" blog pledge is not a license | ⚠ **56K sightings** reported (homepage 2026-07-12; doc's 25k+ outdated); "2K high-signal events" is the current curated metric (~14.6k-approved figure no longer published) | `EXCLUDE` pending negotiated access (hello@enigmalabs.io) — link-out only |
| Wikidata UAP items | SPARQL/API | **CC0** | small/sparse | `INCLUDE` as glue (entity linking) |
| Zenodo / figshare | Direct download | CC BY-SA typical | tiny | `CONDITIONAL` — case-by-case |
| Vallée–Aubeck "Wonders in the Sky" | Book | Copyrighted | 500+ historical cases | `EXCLUDE` — bibliography link-out |

## Tier 4 — Instrumented / scientific (different modality)

| Source | Status | Verdict |
|---|---|---|
| Galileo Project (Harvard) | ~500k trajectories; paper in review; no public download | `DEFER` — watch |
| VASCO | ~300k transients; open papers; astronomical | `DEFER` |
| UFODATA / UAPx | Sensor projects, no catalog | `DEFER` |

---

## Community directory (link-out tier)

`uap_communities.csv` (repo root, curated 2026-07-14) → `scripts/build-communities.mjs` → `git/data/uap-communities.json`, powering the **Get Involved** pill on Region cards. 98 organizations/communities: MUFON + state chapters, scientific/academic groups (SCU, Galileo Project, Sol Foundation), advocacy, experiencer support, museums/archives, conferences, government programs, and online communities (subreddits, forums).

**Not a record source and not gated** — the inclusion gate governs ingested records; these are pure link-out references: no gislinks, no pins, no cards, nothing re-hosted. Each row cites only its own public URL. Rows the curation pass couldn't confirm carry an `unverified` flag, displayed on the row. This does not touch the record-source verdicts above — NUFORC/MUFON/Enigma stay `EXCLUDE` as record sources; linking out to their sites is exactly the sanctioned fallback.

## Decisions (Troy, 2026-07-12)

1. **GEIPAN — ~~facts-only~~ SUPERSEDED by D-030 (2026-07-17, COMPLIANCE.md §0.5/§2.1).** The original 2026-07-12 ruling (kept for the record): the mentions légales prohibit reproduction/extraction *"en dehors du cadre strictement limité à l'exception de copie privée ou **à visée éducative**"*, with the mandatory notice *"« ce document est extrait du site Internet GEIPAN. Informations protégées - Tous droits réservés © CNES (+ année publication) »"* — which produced the facts-only thin-card design. **Under D-030 the cards now carry the actual case text (Détails + Identification) as CNES's attributed content**, under a non-commercial fair-use posture with **notice-and-takedown** (team@vegavault.io) instead of pre-clearance. What survives from the original ruling:
   - **Deep-link every card** to its GEIPAN case page — GEIPAN remains the canonical destination.
   - **Mandatory CNES notice verbatim on every GEI card**, CNES © acknowledged next to the text.
   - **No bulk export**: body text is DB-only, served per-record on demand; never committed to the (public) repo; no PDF/image re-hosting. The C+D scope (1,120 of 3,368) stays as an editorial choice (D-018) and keeps extraction well under the catalog.
   - Backstop unchanged: CNES is an EPIC under the French CRPA open-data framework (untested).
2. **NUFORC — email deferred** until everything else is built (Troy's call). Stays `EXCLUDE pending written consent`; the ask joins the pre-deploy checklist.
3. **Canada preservation urgency** — still open: the LAC database is archived on dying infrastructure. If Canada matters, scrape the ~9,500 item pages soon (politely, paced), even if the layer ships later; resolve Crown terms before public exposure.

## Pre-public-deploy checklist (permissions batch)

- ~~Email CNES/GEIPAN~~ — **superseded by D-030 (2026-07-17):** notice-and-takedown (team@vegavault.io) replaces pre-clearance; no permission emails for public-record sources
- [ ] Email NUFORC (webmaster@ufocenter.com / CTO Christian Stepien) — researcher-access request for the report data (NUFORC is a private database, not a public record — still consent-gated, unaffected by D-030)
- ~~Resolve LAC Crown-copyright terms~~ — **resolved:** ≤1975 PD by age (50-year Crown term); post-1975 carried as attributed Crown content under D-030 notice-and-takedown

## Delivery architecture (2026-07-13 — all-dynamic)

**No record tiddlers are baked into the wiki.** Every card (every record, every source — live counts on the Catalog card, never hardcoded here) materializes on demand, fcATLAS-style:

- **Record store** = the app's own Supabase project **`uap-atlas`** (`sdrueohedxvmagtrfmfd`, us-west-1, $10/mo, org `troy@teluric.io's Org`). One table `uap_records` (gislink PK, source column, RLS anon-read-only). Seeded by `scripts/push-uap-to-supabase.mjs` via a `seed_uap_records(jsonb)` RPC whose anon grant was **revoked after seeding** (re-grant via migration to re-seed).
- **Cards**: `parent-message-handler.tid` fetches `?gislink=eq.<X>` with the anon key on first navigation, renders a per-source template (war.gov media links / Blue Book / GEIPAN full text + notice / …), and adds a transient tiddler — the session cache. Since D-030 the GEIPAN narrative ships in the DB (`body_long`, per-record on demand, no bulk export); the git/data blobs stay facts-tier.
- **Lazy static JSON** stays for what it's good at: globe geojson per source (lazy Cesium layers, clustered) and finder lists (`uap-*.json` + hatch shards, fetched once per pill and cached).
- Wiki HTML: **4.6 MB flat** — no longer scales with record count; the ~13k-tiddler ceiling is irrelevant.

## Standing policies (apply to every source)

1. **Media link-out** — never re-host source video/PDF bulk. Only ≤50 KB thumbnails may ever be committed.
2. **Attribution** — per-document agency credit (zexiro `ATTRIBUTION.md` model); provenance caption on every card (`source-url`, `license`, `source-as-of`); GEIPAN cards additionally carry the mandatory CNES notice.
3. **No silent merges** — authority ranking (government office > national archive > aggregator); merges recorded in `dataSets/uap/crosswalk/same-as.json`; manual confirm for marquee cases.
4. **Geocoding honesty** — overrides + `geo-precision`; offworld/unlocated = card-only; region-centroid pins say so on the card.
5. **Counts discipline** — dashboards group by source; no cross-source grand totals without a crosswalk.
6. **Scale ceilings** (fcATLAS production evidence) — ≤~1k features per Ion asset; ≤~13k baked tiddlers per wiki (beyond: JSON-only records + curated cards); ≤~3 MB per externalized JSON blob.
7. **Mirror fragile sources locally** — Hatch repo dormant since 2021 (mirrored ✓); zexiro/vfp2 are single-maintainer repos; LAC DB is mid-decommission. `dataSets/sources/` is the local archive of record.
8. **Record scope — unexplained + insufficient-data only.** The atlas shows only records whose disposition is *unexplained/unidentified* OR *insufficient data* ("unidentified for lack of data"); EXCLUDE anything classified *identified / explained / probably-identified* (known object, aircraft, balloon, astronomical, satellite, hoax, …). GEIPAN ⇒ classes C+D only (A/B dropped, 2026-07-15); Chile SEFAA ⇒ C+D only when built. Sources that carry **no disposition classification** (disclosure documents, archival report records — war.gov, UK TNA, Canada LAC, Brazil Fundo OVNI) are kept **in full**: nothing to adjudicate, no filter applies. Excluded records keep their crosswalk ids reserved (append-only) so a later reclassification resurfaces under the original gislink.
9. **Card bodies — two tracks by rights (CARD_BODY_FULLTEXT_SPEC, D-021).** Every record card carries a long-form `body_long`. Public-domain/OGL sources use the source's ACTUAL text, attributed (war.gov §105, UK TNA OGL descriptions, Canada ≤1975 Crown-expired when OCR'd). Rights-reserved sources (GEIPAN, Italy AM, Canada >1975) use an **original, project-authored AI-assisted write-up** composed only from verifiable source facts — never verbatim or close-paraphrase (originality-guarded), never invented; length follows facts. The card labels each track ("Source text …" vs "VegaVault summary — compiled with AI assistance…"). Generated bodies are committed in `dataSets/uap/card-bodies/`; a permission grant (CNES/AM emails) promotes a source to actual text.

## Ingestion order (post-first-light, updated by verification)

1. **Hatch *U*** (18,123, **already downloaded & verified**, coords on every row) — `HAT-#####`; first sharding exercise (~19 decade shards)
2. **Blue Book unknowns** (553, in hand from zexiro) — `BB-#####`; place-name geocoding via existing cache
3. **GEIPAN** (1,120 = C+D of the 3,368-case snapshot in hand, ships coordinates) — `GEI-####`; ingested; scoped per Standing policy 8
4. **AARO overlay** on existing war.gov cards (manual/browser PDF acquisition — Akamai wall)
5. **NARA Blue Book full** (~12.6k) — S3-enumerable, per-record rights flags; OCR/metadata project. (Step 1 done 2026-07-14: 10,622 sanitized file units ingested from `catalog-export-597821.json`, per-case deep links live on the 553. Remaining: record-card OCR → dispositions → official-701 selection + on-card narrative text.)
6. **Canada LAC** (~4,500 sightings) — preservation scrape, terms pending
7. **NUFORC** — only if written consent obtained
