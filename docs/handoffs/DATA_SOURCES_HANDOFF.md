# VegaVault — Data Sources: Ingest & Changes (single Claude Code handoff)

> One consolidated handoff for the current data-source work. **Supersedes and replaces** the individual specs (`BLUEBOOK_701_INGEST_SPEC.md`, `INSTITUTIONS_AARO_HRR_ENRICHMENT_SPEC.md` — removed). Read **§1 (global rules) once — it applies to every task.** Follows `CLAUDE.md` invariants and `dataSets/SOURCES.md`.
>
> Not in scope here (separate workstreams, left as their own files): `CESIUM_SPACE_ORBIT_MOON_HANDOFF.md`, `NORMALIZED_DASHBOARD_SPEC.md`, `COMPLIANCE.md`.

## 0. What changes

| # | Task | Net effect |
|---|---|---|
| A | **Drop Hatch** | Remove the 18,123 `HAT-#####` layer entirely |
| B | **Keep GEIPAN live** | Facts-only `GEI-####` layer stays visible (reversal of the earlier hide) — accepted-risk; **scoped 2026-07-15 to classes C+D only (1,120 of 3,368)** per the record-scope standing policy; see §B |
| C | **Blue Book → 701** | Replace 553 NICAP unknowns with the official **701 Unidentified**, disposition-filtered, NARA-linked |
| D | **AARO → Institutions** | Use HRR Vol I (public domain) to expand + re-source the Institutions layer (not an incident source) |
| E | **Wikidata glue** | Attach CC0 Wikidata QIDs to Institutions (+ optional incidents); enrichment field, not a layer |
| F | **Reconcile SOURCES.md** | Make the register match A–E |

Suggested order: A → B → C → D → E → F, then one build/verify/deploy.

## 1. Global rules (apply to every task below — stated once)

**Invariants (`CLAUDE.md`):**
- **Never invent a coordinate.** No confident location → no pin, `geoPrecision: 'none'`, the card says why (offworld/unlocated = card-only).
- **Every record cites its source and the link resolves.**
- **`gislink` ids are append-only.** Builds print `newMints`; it must be 0 unless genuinely adding records. Each task below states its expected mints. Never renumber or silently drop existing ids — deep links depend on them.
- **Cards are identical across sources** (same fields/order; sources differ only in which fields fill + the provenance footer).
- **Files and DB must agree.** Static `git/data/*.json` + `*.geojson` (globe/finder) and Supabase `uap_records` (cards/chat) must not contradict each other.

**Pipeline & where things are wired:**
- Per-source builders: `scripts/build-<source>-data.mjs` → `git/data/uap-<source>.json` (rich, keyed by `gislink`) + `uap-<source>.geojson` (thin pins); id ledger in `dataSets/uap/crosswalk/<source>.json`.
- Supabase seed: `scripts/push-uap-to-supabase.mjs` → `uap_records` (gislink PK, `source` column, RLS anon-read-only) via the `seed_uap_records(jsonb)` RPC — **re-grant to anon, seed, then REVOKE**.
- Layer config: `UAP_LAYERS` in `git/vegavault.js` (~line 339, keyed by prefix `WGV/BB/GEI/HAT`).
- Finder: `wiki-folder/tiddlers/$__custom_uap-finder-handler.tid` (+ pills in `$__custom_uap-pills.tid`).
- Dashboard labels: `$__custom_vega-dashboard.tid` (`SOURCE_LABELS`, `DOMAIN_LABELS`).
- Card render (per-source templates): `$__custom_parent-message-handler.tid`.

**Build / verify / deploy / trail (do once, after all tasks):**
- Rebuild wiki from **PowerShell**: `wiki-folder/build-local.ps1` — confirm the change is in `git/vegavaultwiki.html` (bash invocation can silently no-op).
- **Verify by running** (no test suite): Playwright + `msedge`, collect `pageerror`s, assert on the DOM a user sees.
- Deploy: `node scripts/deploy.mjs` (fix any `//proxy/` double slash; GitLab push ≠ deploy — push **and** deploy).
- **Leave the trail:** a `docs/CHANGELOG.md` entry and a `docs/DECISIONS.md` ADR per change.

---

## A. Drop Hatch (`HAT`)

Remove the Hatch layer completely — 18k terse catalog rows with no narratives and third-party `ref` citations; out of scope.

- **Data:** delete `git/data/uap-hatch/` (all shards) and `git/data/uap-hatch.geojson`. Retire `scripts/build-hatch-data.mjs` from the build pipeline.
- **App wiring:** remove the `HAT` entry in `UAP_LAYERS` (`vegavault.js`); the `hatch-u` label in `$__custom_vega-dashboard.tid`; the Hatch branch in the card template (`$__custom_parent-message-handler.tid`); the Hatch option in the finder.
- **Supabase:** delete `uap_records` where `source = 'hatch-u'`.
- **Sweep for dangling refs:** `marker-styles.json` / `domain-assets.json`, crosswalks, any hardcoded counts. Remove `18,123` / update the `22,266` total everywhere.
- **Expected:** no new mints; a large deletion. CHANGELOG + DECISIONS (dropped: no narrative content, third-party references).

## B. GEIPAN (`GEI`) — keep the layer LIVE (reversal of the earlier hide)

> **[SUPERSEDED in part, 2026-07-17 — D-030 / `CARD_BODY_IMPLEMENTATION_HANDOFF.md`:** the facts-only
> body rule below is retired; GEI cards now carry the actual case text (Détails + Identification) as
> CNES's attributed content, DB-only, notice-and-takedown. Scope (C+D), deep links, and the verbatim
> CNES notice are unchanged.]**

**Decision:** GEIPAN stays **in and visible** as the **C+D facts-only layer (1,120 records** = C 1,014 + D 106**)**. The earlier "hide pending permission" is **withdrawn**. **Record scope (2026-07-15, `RECORD_SCOPE_FILTER_SPEC.md` → SOURCES.md Standing policy 8):** classes A/B (identified/probably identified, 2,248 cases) are **excluded** — the atlas carries only unexplained + insufficient-data records. Their `GEI-####` ids are retired but stay reserved in the append-only crosswalk, so a case GEIPAN later reclassifies to C/D resurfaces under its original id. Extraction is now ~33% of the catalog, materially shrinking the EU database-right exposure below.

**Rationale (record accurately in the ADR — this is an accepted-risk call, NOT a public-domain determination):** GEIPAN is publicly *viewable* but is **© CNES, all-rights-reserved**, and — unlike Canada's Crown records — it is covered by the **EU sui-generis database right**, which specifically restricts extracting a substantial part of a *public* database (France also has no fair-use/-dealing; the data is current, so nothing ages out). A peer scan shows US/non-commercial reusers publish GEIPAN cases with attribution + deep-link (some even re-host images) with **no observed CNES enforcement**; enforcement risk is assessed **low**, and we are **knowingly accepting the residual database-right exposure**. Precedent ≠ permission — do not record this as "public domain" or "same as Canada."

**Guardrails that MUST hold:**
- **Facts + our own gloss only** — never render GEIPAN's narrative/analysis text verbatim (show the class code + our own gloss). One-word category tokens (`phenomenon`, `caseType`) are non-copyrightable facts and MAY render — owner ruling 2026-07-15, recorded in DECISIONS D-016.
- **Deep-link every card** to its GEIPAN case page; **no re-hosting** of GEIPAN images/PDFs (we stay stricter than peers who re-host).
- **CNES notice verbatim** on every GEI card: *"ce document est extrait du site Internet GEIPAN. Informations protégées - Tous droits réservés © CNES (année)."*
- Educational framing in the app About; **courtesy permission email to CNES stays on the pre-deploy checklist** (converts arguable → authorized; still worth sending).

**Data/build:** `git/data/uap-geipan.*`, `scripts/build-geipan-data.mjs`, and `uap_records` where `source=geipan` stay live/seeded. CHANGELOG + DECISIONS: record the reversal + the accepted-risk basis.

## C. Blue Book → official 701 (disposition-filtered, NARA-linked)

Redefine the `blue-book` layer as Project Blue Book's official **Unidentified (701)** cases, selected by the record's own **disposition** (a fact in a public-domain record), each deep-linked to its NARA case file. Explained cases out of scope. **The Sparks ~2,200 catalog is rejected** (individual © compilation; his set is analytical re-selection).

**C.0 Preflight (do first, report back before coding):** inspect the disposition source —
```
node -e 'const j=require("./dataSets/sources/uap-disclosure-archive/raw/sightings/blue_book/sightings.json");
const a=Array.isArray(j)?j:(j.records||j.sightings||Object.values(j));
const keys=new Set();a.slice(0,500).forEach(o=>Object.keys(o).forEach(k=>keys.add(k)));console.log("fields:",[...keys].join(", "));
for(const f of ["conclusion","disposition","category","evaluation","classification","status"]){const r=[...keys].find(k=>k.toLowerCase()===f);if(r){const c={};a.forEach(o=>{const v=o[r]??"(null)";c[v]=(c[v]||0)+1});console.log(r+":",JSON.stringify(c))}}'
```
Report the disposition field + value counts, confirm the path, then proceed. (The raw mirror is gitignored; re-point/clone it if absent.)

- **Disposition source:** your own `sightings.json` (how the current 553 were selected). Fallback: a compiled/OCR'd Blue Book set with the evaluation column, or OCR the ~701 Record Cards. **NARA raw catalog metadata does NOT expose disposition** — it's on the scanned card.
- **Filter:** keep `Unidentified`/`Unknown` → the **701 (include all 701)**. Optional flagged tier `Insufficient Data` behind `INCLUDE_INSUFFICIENT_DATA` (default **off**; tag `subtype:"insufficient-data"`, never counted as unknowns). Drop Astronomical/Aircraft/Balloon/Satellite/Other/Hoax. Reconcile the count to 701; explain drift.
- **NARA deep-links:** resolve `naId` per case via the NARA Catalog API (search by date/location/case number) → `https://catalog.archives.gov/id/<naId>`; unresolved → link the series level and note it.
- **gislink reconciliation (append-only):** the current 553 are NICAP-derived — an *overlapping but different* set from the 701. Match on case number, else `date+place`, against `dataSets/uap/crosswalk/blue-book.json`. In both → keep id; in 701 not present → mint (append); **currently present but not official-701 → do not delete/renumber silently — emit a review report, default to retaining flagged `subtype:"nicap-not-official-701"`**.
- **Fields:** own gloss `title`/`summary` (e.g. `USAF Blue Book unknown — <place> (<date>)`); `classification: "Unidentified (USAF Project Blue Book)"`; store `disposition`; `caseNumber`, `eventDate`, location, `naraUrl`; `license: public-domain (US Gov, 17 U.S.C. §105)`. Geocode via gazetteer/geocache; unlocated = card-only.

## D. AARO → Institutions enrichment (Historical Record Report Vol I)

AARO is **not an incident source** (its case resolutions overlap war.gov). Use its **HRR Vol I** (public domain) to expand and re-source the **Institutions** layer.

- **Get it:** fetch `https://media.defense.gov/2024/Mar/08/2003409233/-1/-1/0/DOPSR-CLEARED-508-COMPLIANT-HRRV1-08-MAR-2024-FINAL.PDF` (aaro.mil is Akamai-walled; the media.defense.gov copy is fetchable) → mirror to `dataSets/sources/aaro-hrr/HRR_Vol_1_2024.pdf`.
- **Rights:** public domain (§105) — you **may quote directly** (no facts-only tightrope). Re-sourcing Wikipedia (CC BY-SA) blurbs to this report is a **compliance win** (sheds share-alike).
- **Extract** the ~two dozen USG UAP programs → `name`, `years`, sponsoring agency, **home installation**, own one-line gloss, HRR page citation. Seed list (verify against the PDF, don't trust blindly):

  | Program | Years | Home installation |
  |---|---|---|
  | Project SAUCER/SIGN | 1948 | Wright-Patterson AFB, OH |
  | Project GRUDGE | 1949 | Wright-Patterson AFB |
  | Project BLUE BOOK | 1952–69 | Wright-Patterson AFB |
  | Project TWINKLE | 1950–51 | Holloman AFB, NM |
  | Robertson Panel | 1953 | CIA, Washington DC |
  | Battelle / Special Report 14 | 1952–55 | Columbus, OH |
  | Condon Committee (U. Colorado) | 1966–68 | Boulder, CO |
  | UAP Task Force (UAPTF) | 2020 | ONI, Suitland MD |
  | AOIMSG | 2021 | The Pentagon |
  | AARO | 2022– | The Pentagon |
  | AAWSAP | 2008–10 | DIA / Las Vegas NV |
  | AATIP | ~2010–12 | DIA, Washington DC |
  | Kona Blue (proposed) | 2011 | DHS, Washington DC |

- **Reconcile `INST-####` (append-only):** match existing (Sign/Grudge/Blue Book likely present) → keep id, **replace blurb + swap Wikipedia `url` → HRR citation, set `license` PD**; new ones → mint appended. Geocode home installation via gazetteer; site-less panels → card-only. Record the CC BY-SA reduction in `COMPLIANCE.md`.

## E. Wikidata — entity-linking glue (CC0)

**Not a pin/records layer.** Attach canonical **Wikidata QIDs** to existing entities and optionally pull structured attributes. CC0 → no attribution, compliance-clean.

- **Primary target: Institutions.** For each Institution (the existing ~145 + the new HRR programs), resolve its **QID** via the Wikidata API `wbsearchentities` (by label) or SPARQL by sitelink/label; store a `wikidata` field (e.g. `Q1349097` for Project Blue Book). Add a "View on Wikidata / Wikipedia" link on the card.
- **Optional enrichment:** SPARQL-pull `P625` (coordinates), `P571` (inception), `P576` (dissolved), external identifiers to **verify/fill** our coords/years — but our own/authoritative values win on conflict; never overwrite a good coord with a worse one, and never invent.
- **Endpoint:** `https://query.wikidata.org/sparql?format=json` (GET; or `Accept: application/sparql-results+json`). Example — given a QID, fetch label/coords/inception:
  ```sparql
  SELECT ?label ?coord ?inception WHERE {
    wd:Q1349097 rdfs:label ?label FILTER(lang(?label)="en").
    OPTIONAL { wd:Q1349097 wdt:P625 ?coord. }
    OPTIONAL { wd:Q1349097 wdt:P571 ?inception. }
  }
  ```
- **Optional incidents:** a small curated set of notable, Wikidata-notable incidents (e.g. Roswell, Rendlesham Forest, USS Nimitz "Tic-Tac", Phoenix Lights) could carry QIDs as **entity links**, but these are not currently records — treat as a separate, optional curated add, not a bulk pull.
- **gislink:** no new records — this is a **field add** (`wikidata`) on existing entities + an optional card link. No mints unless you choose to add incident entities (curate + append if so).

## F. Reconcile `dataSets/SOURCES.md`

Update the register to match A–E: Hatch **dropped**; GEIPAN **live** (C+D facts-only layer, 1,120 records, accepted-risk — see §B; the earlier hide is withdrawn); Blue Book = **official 701** (disposition-filtered, NARA-linked; Sparks rejected on copyright); AARO = **Institutions enrichment via HRR Vol I** (not an incident source); Wikidata = **entity-linking glue (CC0)**. Fix the delivery-architecture/counts section (remove Hatch from the active set — **GEIPAN stays active**; drop stale totals). Keep the pre-deploy checklist (CNES courtesy email; NUFORC only if consent).

---

## Consolidated acceptance criteria

- **Hatch** fully removed (files, `UAP_LAYERS`, dashboard, finder, card template, Supabase); no dangling refs; counts updated.
- **GEIPAN** live as the C+D facts-only layer (1,120; A/B excluded per the record-scope standing policy); no verbatim narrative text (one-word category tokens permitted per D-016), every card deep-linked with the CNES notice, no re-hosted assets; accepted-risk recorded in DECISIONS; CNES courtesy email still on the checklist.
- **Blue Book** = all **701** Unidentified, disposition-selected, each NARA-linked; existing ids preserved; review report produced for NICAP-only leftovers; optional insufficient-data tier only if flagged and tagged.
- **Institutions** expanded with the HRR programs and re-sourced Wikipedia→HRR (public domain); each pinned to its installation or honest card-only; CC BY-SA exposure reduced.
- **Wikidata** QIDs attached to Institutions (+ optional incidents); pulled coords/years only fill/verify, never overwrite good data; CC0, no attribution.
- All `git/data/*.json` ↔ `*.geojson` ↔ Supabase `uap_records` agree; no invented coordinates.
- `SOURCES.md`, `COMPLIANCE.md`, `CHANGELOG.md`, `DECISIONS.md` updated.
