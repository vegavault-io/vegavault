# VegaVault — Record Scope: unexplained + insufficient-data only (Claude Code spec)

> Codifies the atlas's record-scope rule and makes the one change it requires today (**GEIPAN → C+D**). Follows `CLAUDE.md` invariants (esp. **append-only `gislink`** and **files ↔ Supabase agree**).

## 0. The rule (canonical — apply to every source, now and future)

**The atlas shows only records whose disposition is *unexplained/unidentified* OR *insufficient data* ("unidentified for lack of data"). EXCLUDE anything classified *identified / explained / probably-identified* (known object, aircraft, balloon, astronomical, satellite, hoax, etc.).**

Sources that carry **no disposition classification** — disclosure documents, archival report records — are kept **in full**; there is nothing to adjudicate, so no filter applies.

## 1. Audit of current implementations (already done — for reference)

Value distributions pulled from the live `git/data/*.json`:

| Source | Classification field | Distribution | Verdict |
|---|---|---|---|
| **Blue Book** `uap-bluebook.json` (553) | `classification` | all `"UNKNOWN (unexplained after USAF investigation)"` | ✅ compliant — unknowns-only, no change |
| **GEIPAN** `uap-geipan.json` (3,368) | `classCode` | `A 942 · B 1,306 · C 1,014 · D 106` | ❌ **includes explained A+B (2,248)** → §2 |
| **Italy** `uap-italy.json` (459) | `classification` | all `"Published as unidentified (OVNI) by the Aeronautica Militare"` | ✅ compliant — no change |
| **UK** `uap-uk.json` (456) | none | catalogue records, no disposition | ✅ keep all — no change |
| **war.gov** `uap-wargov.json` (222) | none | disclosure documents, no disposition | ✅ keep all — no change |
| **Institutions** (145) | n/a | orgs/programs, not sightings | ✅ n/a |

**Only GEIPAN requires a data change.** Everything else already follows the rule.

## 2. The change — GEIPAN → C + D only

**Filter GEIPAN to `classCode ∈ {C, D}`.** Result: **3,368 → 1,120** (C 1,014 + D 106); drop **A (942) + B (1,306) = 2,248** explained cases.

- **Where:** `scripts/build-geipan-data.mjs` — after building the record set, **emit only records with `classCode` of `C` or `D`** into `git/data/uap-geipan.json` and `uap-geipan.geojson` (and the finder/geojson pins follow).
- **Append-only `gislink` (critical):** read the existing `dataSets/uap/crosswalk/geipan.json`; **keep the existing `GEI-####` ids unchanged** for every retained C/D record — do **not** renumber the C+D set. Simply **omit** the A/B records. `newMints` must be **0** (nothing added; this is a policy removal). The dropped A/B ids are **retired** — deep links to them will 404, which is acceptable (deliberate removal), but the C/D ids must be byte-for-byte the same as before.
- **Supabase:** re-seed `uap_records` for `source=geipan` — delete the A/B rows (or truncate the geipan rows and re-seed the 1,120). Confirm `git/data` counts == Supabase count == 1,120.
- **Discipline unchanged:** facts + own gloss only, deep-link every card, CNES notice verbatim, no re-hosting.
- **Compliance bonus (record it):** extraction drops from 3,368 to **1,120 (~33% of the catalog)**, materially shrinking the EU **database-right "substantial part"** exposure — a real reduction in the one risk that governs GEIPAN. Note in `DECISIONS.md` and `COMPLIANCE.md`.

## 3. Codify the rule for the not-yet-built / future sources

- **Chile — SEFAA/DGAC** (same `A/B/C/D`, with `D1/D2`): ingest **C + D only** (drop A + B), exactly like GEIPAN. Update `CONDITIONAL_SOURCES_HANDOFF.md` §2.
- **Canada — LAC** and **Brazil — Fundo OVNI** (archival report records, no disposition): **keep all** — nothing to adjudicate.
- **Any new classified source:** keep unexplained + insufficient-data, drop identified/explained.
- Add this rule to the **Standing policies** in `dataSets/SOURCES.md` so every future ingest inherits it.

## 4. Doc updates (keep the record consistent)

- **`dataSets/SOURCES.md`:** GEIPAN row → **1,120 (C+D)**; add the scope rule to Standing policies; Chile note → C+D.
- **`COMPLIANCE.md`:** GEIPAN count 3,368 → **1,120**; add the "reduced database-right extraction" note.
- **`DATA_SOURCES_HANDOFF.md` §B:** GEIPAN = the **C+D layer (1,120)** (facts-only body rule superseded by D-030 — cards now carry the actual case text; the C+D scope itself is unchanged).
- **`CONDITIONAL_SOURCES_HANDOFF.md`:** Chile SEFAA → C+D.

## 5. Verify by running (Playwright + `msedge`)

- GEIPAN finder count and geojson feature count reflect **1,120**; **no `classCode` A or B** appears anywhere (`uap-geipan.json`, `uap-geipan.geojson`, Supabase).
- **Retained C/D `GEI-####` ids are unchanged** — spot-check several against the pre-change crosswalk; a known-good GEI deep link that is class C or D still resolves.
- Other sources' counts and ids are untouched (Blue Book 553, Italy 459, UK 456, war.gov 222).
- `git/data` ↔ Supabase agree; no invented coordinates.

## 6. Acceptance criteria

- GEIPAN = **1,120** records, `classCode ∈ {C, D}` only; A/B fully removed from json, geojson, and Supabase.
- Existing C/D gislinks preserved (append-only; `newMints` = 0; no renumbering).
- Blue Book, Italy, UK, war.gov, Institutions **unchanged** (already compliant).
- Scope rule added to `SOURCES.md` standing policies; Chile flagged C+D for its build.
- `SOURCES.md`, `COMPLIANCE.md`, `DATA_SOURCES_HANDOFF.md`, `CONDITIONAL_SOURCES_HANDOFF.md`, `CHANGELOG.md`, `DECISIONS.md` updated.
