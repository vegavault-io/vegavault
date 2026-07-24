# VegaVault — Conditional Sources (next-wave ingests) — Claude Code handoff

> The `CONDITIONAL` sources from `dataSets/SOURCES.md`: each passes the inclusion gate **with a named constraint**. Build them **individually, when prioritized** — they are independent of the `DATA_SOURCES_HANDOFF.md` (A–F) work. Follows `CLAUDE.md` invariants.

## Global rules (recap — full version in `DATA_SOURCES_HANDOFF.md` §1)

Every source below uses the same discipline:

- **Facts + our own gloss + a deep link + attribution.** Extract non-copyrightable facts (date, place, category, case id); write our own one-line gloss; **do not republish the source's narrative/analysis text verbatim** unless it's clearly public domain; deep-link to the source; carry a provenance caption.
- **Never invent a coordinate.** Real location → geocode to a pin; aviation-/region-generalized or none → **card-only**, the card says why. Region-centroid pins say so.
- **`gislink` ids append-only** (suggested prefixes below; owner confirms). **Files ↔ Supabase agree.** **Mirror fragile sources locally** to `dataSets/sources/<x>/`. Thumbnails only (≤50 KB) — never re-host bulk scans/PDF/video; link out.
- **Resolve/queue terms before public exposure:** unstated or Crown/foreign terms → add a **courtesy permission email** to the `SOURCES.md` pre-deploy checklist.
- Per-source builder `scripts/build-<source>-data.mjs` → `git/data/uap-<source>.json` + `.geojson`; seed Supabase `uap_records` via `scripts/push-uap-to-supabase.mjs` (re-grant RPC → seed → REVOKE). Rebuild wiki from PowerShell; verify by running (Playwright + `msedge`); deploy `node scripts/deploy.mjs`; leave a CHANGELOG + DECISIONS trail.

**Priority:** 1 Canada (urgent) → 2 Chile → 3 Italy → 4 UK → 5 Brazil → 6 Zenodo (opportunistic) → NASA ASRS (defer) → FAA (defer/FOIA). *(UK and Brazil promoted from DEFER → active per owner, 2026-07.)*

---

## Project stage & rights posture (applies to every source here — and to GEIPAN)

**Current stage: pre-launch proof-of-concept — ~2 users, not publicly promoted.** At this scale the use is de-minimis private/educational copying and the enforcement/harm surface is effectively nil. Therefore:

- **Permission / courtesy emails** (CNES/GEIPAN, Chile SEFAA, Canada LAC, and any rights-constrained body) are a **HARD GATE before public launch or promotion — not required at POC stage.** Queue them; send before the atlas goes public or drives real traffic.
- **GEIPAN (cross-ref `DATA_SOURCES_HANDOFF.md` §B; body rule superseded by D-030 2026-07-17 — actual case text now shown as attributed content):** kept **live as the C+D layer (1,120 of 3,368** — A/B excluded 2026-07-15 per the record-scope standing policy in `dataSets/SOURCES.md`**)** — the earlier hide is **withdrawn**. Same discipline (facts + own gloss, deep-link, CNES notice verbatim, **no re-hosting**). At POC scale it sits under this same private-copying posture; the CNES email is on the pre-public-launch gate.
- **Honesty flag (keep the record accurate):** a *publicly reachable URL* is technically "published" regardless of user count, so "private copying" isn't a clean legal label for a live public site. It doesn't matter at POC scale, but to actually **rely on the copie-privée / private-use exception, keep the POC access-gated** (auth, `noindex`, unlisted) until the permission emails are answered — that converts the pragmatic stance into a real one.

This is a risk-tolerance posture for a prototype, recorded honestly — not a determination that the use is licensed.

---

## 1. Canada — LAC "Canada's UFOs" (`CAN-####`) — URGENT

- **Source:** Library and Archives Canada archived database — `https://www.collectionscanada.gc.ca/databases/ufo/`. ~4,500 sightings / ~9,500 digitized pages, **1947–1995**, from DND, RCMP, Transport Canada, NRC.
- **Rights (materially easier than GEIPAN):** **Crown copyright**, not US-style PD — but the term is ~**50 years**, so most **pre-~1975 records are likely public domain by age**; Canada has **no EU sui-generis database right** (bulk fact extraction is well-footed) and **fair dealing** (research/education) applies. Frame use as **non-commercial**. **Read each item's rights flag** (some marked "Copyright: Expired" vs "Crown") and carry it on the record. Courtesy note to LAC on the checklist. *(Not legal advice — confirm per item.)*
- **Preflight:** the DB is **frozen/ARCHIVED and its infrastructure is decommissioning — mirror FIRST.** Map the URL structure before scraping: search page `001057-100.01-e.php` (province filter `q4=<PROV>`, paging `sk=`), item page `001057-119.01-e.php?isn_id_nbr=…&record_id=…`, image page `001057-119.02-e.php`. Confirm it still resolves; capture the Internet Archive mirror `archive.org/details/CanadaUFO` as backup.
- **Acquire:** paced, polite scrape (respect rate limits) across provinces/years → per-sighting record: date, place, province, summary snippet, **item deep-link URL**, rights flag, associated image ids. Mirror raw to `dataSets/sources/canada-lac/`.
- **Map:** own gloss title/summary (facts are free; don't lift LAC's transcription verbatim for in-copyright items); `sourceUrl` = LAC item deep link; geocode place/province → pins; general policy/procedure files with no sighting location → card-only. Thumbnails ≤50 KB only.
- **Effort/priority:** one scraper, **medium effort, HIGH urgency** (~4,500 mappable pins; infra dying). **Do this first.**

## 2. Chile — SEFAA/DGAC (`CHL-####`)

- **Source:** `https://sefaa.dgac.gob.cl/` — public case database, graded **A / B / C / D (D1, D2)**, **2018+** HTML posts + per-case PDFs (incl. the 2014 El Bosque Navy FLIR case). ~1,675 cumulative received; only 2018+ published online.
- **Rights:** **no license statement** on the site (only a privacy policy) — rights *unstated*. Safer than GEIPAN's explicit ban, but still: **facts + own gloss only, cite + link the PDFs, don't re-host**, SEFAA/DGAC attribution; courtesy email on the checklist.
- **Acquire:** small scrape of the case index (year-tag nav) → per-case page/PDF; extract date, location, **category (A–D / D1 / D2)**, brief. **Record scope (mandatory, Standing policy 8 in `dataSets/SOURCES.md`): ingest categories C + D (incl. D1/D2) only — drop A + B (identified/probably identified), exactly like GEIPAN.**
- **Map:** Chilean locations → pins (geocode); own English gloss (don't copy their analysis text); `sourceUrl` = SEFAA case/PDF.
- **Effort/priority:** small, clean, mappable. **Second.**

## 3. Italy — Aeronautica Militare (`ITA-####`)

- **Source:** Italian Air Force UAP list — **140 unexplained cases (2001–2019)**, published as annual PDFs + a web list.
- **Rights:** Italian MOD public data (EU public-sector-reuse framework likely applies); cite + link; own gloss.
- **Acquire:** **hand-curate the ~140** from the annual PDFs — date, location, short description. Small enough to do and verify by hand (no scraper needed).
- **Map:** Italian locations → pins; `sourceUrl` = the AM page/PDF.
- **Effort/priority:** smallest of the batch. **Third** (quick win).

## 4. NASA ASRS (`ASRS-####`) — defer / card-only

- **Source:** `https://asrs.arc.nasa.gov/search/database.html` — NASA Aviation Safety Reporting System; **public domain** (US gov), de-identified pilot narratives; CSV export. Only **~13 UAP-tagged events**, and reports are **de-identified with no coordinates** (generalized to ARTCC/airport + altitude/phase).
- **Acquire:** query the DB for UAP/UFO narratives, export CSV (trivial).
- **Map:** **no reliable point → card-only**, or approximate airspace-region pins **clearly labeled** as region-level (never a fake precise coordinate). Best as a small "pilot reports" text tier.
- **Effort/priority:** trivial to pull, **low value** (tiny, unmappable). **Keep deferred** unless the aviation angle is wanted.

## 5. Zenodo / figshare (`ZEN-####`) — opportunistic, case-by-case

- **Not a bulk source** — a scattering of individual dossiers and re-packages. **Gate each dataset on three tests:**
  1. **Novelty (G5):** not a re-aggregation of a source you already have. *Skip:* the "PURSUE Files" (= your war.gov set) and `richgel999/ufo_data` (= Hatch, which you dropped).
  2. **License:** CC0 / CC BY / CC BY-SA — attribute, and honor **share-alike** for BY-SA-derived text.
  3. **Structure:** case-level and geocodable.
- **Acquire:** search Zenodo/figshare for UAP datasets; for each that passes, ingest its case(s) as **individual pinned cards** (date/location/coords + link + CC attribution). Example that qualifies: a single Sept-2024 Friesenheim-Oberweier (Germany) sighting dossier with imagery.
- **Effort/priority:** low volume, high curation — **do ad hoc**, not as a project.

## 6. FAA (`FAA-####`) — defer / FOIA-only

- **Source:** The FAA does **not** systematically track UAP; relevant material is **mostly FOIA-only** (ATC audio/transcripts, pilot reports) and the FAA historically **refers UAP callers to NUFORC**. Public domain (US gov), but no bulk export or API and **limited public data**.
- **Acquire:** FOIA requests for specific incidents (ATC recordings/reports), or link-out to already-released FOIA documents. Slow, manual, per-incident.
- **Map:** incident-level pin only where a report gives a location; otherwise card-only. Very low volume.
- **Effort/priority:** **high effort (FOIA latency, manual) for low yield → DEFER/watch.** Realistic use: an **overlay/link-out on specific marquee incidents** where FAA ATC audio exists, not a standalone layer.

## 7. UK — MoD → The National Archives (`UK-####`) — promoted from DEFER → active

- **Source:** UK Ministry of Defence UFO files, released via **The National Archives (TNA)** — **209 files / >11,000 sighting reports, 1959–2007**. Catalogue metadata via **TNA Discovery**; bulk page images via the Internet Archive **"British UFO Files"** (233 PDFs) mirror.
- **Rights (Canada-like):** **Crown copyright** — OGL v3.0 covers only the guide/catalogue text; page images need a TNA Image Library licence beyond news use. UK Crown copyright ~**50 years**, so **pre-~1975 records are likely PD by age**; UK **fair dealing** (research) applies. Non-commercial framing; **no re-hosting page scans** (thumbnails ≤50 KB) — link to TNA/IA. Mirror the IA PDFs locally.
- **Acquire (two tracks):**
  1. **Metadata ingest** from TNA Discovery — file reference (`DEFE 24/…`, `AIR 2/…`), date range, description → deep-link the Discovery record. Broad, low-risk.
  2. **Notable-case cards** curated from the released files (via the IA mirror): Rendlesham Forest (Dec 1980), Lakenheath–Bentwaters (1956), Berwyn Mountains (1974), Cosford/Pennine (1993) — facts + own gloss + geocode + deep-link.
- **Map:** notable cases → pins (e.g. Rendlesham/Suffolk); policy/correspondence files → card-only/metadata link. Full per-sighting extraction across >11k reports is a page-tier OCR project — do metadata + marquee cases first, OCR later.
- **Effort/priority:** medium; start with Discovery metadata + marquee cases. **Fourth.**

## 8. Brazil — Air Force / Fundo OVNI (`BR-####`) — promoted from DEFER → active

- **Source:** Brazilian Air Force (FAB) UFO dossiers deposited at the **Arquivo Nacional**, accessible via **SIAN** (Sistema de Informações do Arquivo Nacional, gov.br) — **~924 dossiers**. Civilian **CBU** (Comissão Brasileira de Ufólogos) as cross-reference.
- **Rights:** Brazilian public government records under the **Lei de Acesso à Informação**; cite + link the SIAN/Arquivo Nacional record; own gloss.
- **Acquire (two tracks):**
  1. **Marquee cases first:** Operação Prato (1977–78, Colares, Pará — the Amazon "chupa-chupa"), the **"Noite Oficial dos UFOs"** (19 May 1986, FAB jet scramble), Varginha (1996) — facts + own gloss + geocode + deep-link.
  2. **Dossier metadata** via SIAN (gov.br **login-gated, per-file**) — authenticate, pull dossier title/date/location/reference + link; pace the per-file access.
- **Map:** marquee cases → pins (Colares ≈ −0.93, −48.29; Varginha ≈ −21.55, −45.43); located dossiers → pins; others → card-only.
- **Effort/priority:** medium; SIAN login-gating slows bulk, so marquee cases + dossier metadata first. **Fifth.**

---

## Register + acceptance (per source, as each is built)

- Update `dataSets/SOURCES.md`: flip the source's verdict to `INGESTED` with an as-of date and the constraint honored; keep courtesy emails (LAC, SEFAA) on the pre-deploy checklist.
- **Acceptance:** facts + own gloss only (no verbatim in-copyright text); every card deep-links to the source; geocoded where a real location exists, honest card-only otherwise; append-only ids; `git/data/*.json` ↔ `*.geojson` ↔ Supabase `uap_records` agree; fragile sources mirrored locally; CHANGELOG + DECISIONS updated.
- **Counts discipline:** report per source; no cross-source grand totals without a crosswalk.
