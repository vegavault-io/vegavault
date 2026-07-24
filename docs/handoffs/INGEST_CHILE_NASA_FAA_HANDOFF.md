# VegaVault — Claude Code handoff: ingest Chile SEFAA + NASA ASRS + FAA/US-gov (D-030)

> Three queued sources. Build each as its own `scripts/build-<src>-data.mjs` → `git/data/uap-<src>.json` +
> `.geojson` → seed Supabase `uap_records`. **New posture (D-030):** card bodies carry the **actual source
> text** (COMPLIANCE §0.5/§2.1), served **per-record from the DB** — NOT the old facts-only gloss.
> Follow `CLAUDE.md` invariants: append-only `gislink`s, files↔DB agree, never invent a coordinate,
> notice-and-takedown via **team@vegavault.io**, no permission emails.
> **Supersedes** the pre-D-030 Chile/ASRS/FAA specs in `CONDITIONAL_SOURCES_HANDOFF.md` §2/§4/§6.

## Rights bucket per source (COMPLIANCE §2.1)

- **Chile SEFAA → Bucket C** (foreign-gov, rights-unstated): full case text as SEFAA's *attributed* content under non-commercial fair-use + takedown; deep-link the PDF; no re-hosting; "© SEFAA/DGAC" acknowledged.
- **NASA ASRS → Bucket A** (US-gov PD, 17 U.S.C. §105): full narrative verbatim, as of right.
- **FAA / US-gov UAP → Bucket A** (US-gov PD): but see §3 — the high-value path is **NARA/AARO**, not FAA FOIA.

---

## 1. Chile — SEFAA / DGAC (`CL-####`) — DO FIRST (launch-ready)

**Source.** https://sefaa.dgac.gob.cl/ — DGAC's anomalous-phenomena section. WordPress site; **monthly case
posts** at date-URLs (e.g. `/2026/07/06/casos-junio-2026/`), **live through at least June 2026**. Each monthly
post lists that month's cases; cases carry a grade **A / B / C / D (D1, D2)**; resolved/identified cases live under
the **`casos-resueltos`** category. ~1,675 cumulative received; **2018+ published online.**

**Scope (mandatory — Standing policy 8, like GEIPAN).** Ingest **C + D (incl. D1/D2) only.** Drop A/B and
everything under **`casos-resueltos`** (identified). Reserve dropped ids in the crosswalk (append-only) so a later
reclassification resurfaces under its original id.

**Rights (Bucket C).** No licence on the site (privacy policy only). Under D-030: reproduce the **actual case
text** as SEFAA's attributed content; deep-link the case post/PDF; **do not re-host PDFs**; carry "SEFAA / DGAC
(Chile)" attribution + a © line; removable on request via team@vegavault.io. **No permission email** (reactive).

**Acquire.** Polite paced scrape (identified UA, honor robots, cache): walk the year-tag / monthly-post index →
each case → extract **date, location (región/comuna), category A–D/D1/D2, the case narrative text, the per-case
PDF URL.** Mirror raw to `dataSets/sources/chile-sefaa/` (gitignored). Narrative → **DB-only** `body_long`,
`body_long_source = 'source-text-reserved'`.

**Map.** Geocode Chilean place → pin (cached Nominatim, © OSM); no confident location → **card-only** with the
reason (never invent). `sourceUrl` = the SEFAA case post / PDF.

**IDs / effort.** `CL-####` (owner confirms prefix), append-only. Small, clean, mappable — **highest-ROI new
country; ship first.**

---

## 2. NASA ASRS (`ASRS-####`) — small PD "pilot reports" tier

**Source.** ASRS Database Online — https://asrs.arc.nasa.gov/search/database.html. **Public domain** (NASA/US-gov).
Exports to CSV/XLS (≤10,000 rows/download). Confidential, **de-identified** narratives + expert-coded fields. The
UAP subset is **small (~13 events)** — there is no formal "UAP" tag; find them by narrative search
(`UAP`, `UFO`, `unidentified`, `unconventional`) plus the known NARCAP-cited set.

**Rights (Bucket A).** PD → reproduce the **full narrative verbatim** (`body_long_source = 'source-text-pd'`);
credit "NASA Aviation Safety Reporting System"; no endorsement.

**Acquire.** Query the DB for the UAP narratives; export CSV; keep the **ACN** (Accession Number) as
`sourceRecordId`; `sourceUrl` = the ASRS record / relevant Report Set page.

**Map — the honest constraint.** ASRS is **de-identified: no coordinates**; locations are generalized to
ARTCC / airport / phase-of-flight + altitude. → **card-only**, or an explicit **region-level pin at the
airport/ARTCC centroid, labelled "region-level, not an exact position"** (D-002 / D-029). Never fake a precise point.

**Scope.** No A–D disposition → keep all UAP-matched reports (nothing to adjudicate, like war.gov/UK). **Trivial to
pull, tiny volume** — ship as a labelled pilot-reports text tier.

---

## 3. FAA / US-gov UAP (`FAA-####`) — reframe: NARA / AARO, not FAA FOIA

**Reality check (updated 2026-07).** The FAA does **not** publish a UAP database; its material was historically
**FOIA-only** (ATC audio, pilot reports), and it long referred callers to NUFORC. **The picture changed:**

- The **FY2024 NDAA** ordered DoD, ODNI, **FAA**, NRC et al. to transfer **all** UAP records to **NARA by
  30 Sep 2025**; the first waves completed by Aug 2025 and **NARA is publishing them on a rolling basis** in the
  National Archives Catalog (PD).
- **AARO's consolidated database** (**1,652 reports** as of Oct 2024, FY2024 Consolidated Annual Report) is the
  richest unclassified US-gov UAP aggregate (PD).
- FAA Notices **N7110.800 / N7210.970** (eff. Oct 2025) route new UAP observations through the **Domestic Events
  Network** into that federal record.

**So, for "FAA," do this instead of FOIA-chasing:**

1. **Best value — NARA UAP catalog ingest (its own handoff).** Treat the **NARA UAP records** (now including
   FAA/DoD/ODNI/NRC transfers) as a US-gov **Bucket A / PD** metadata+text source: ingest catalog records
   (title, agency, date, place-if-stated, NARA deep-link + text). **Dedup gate (G5):** exclude anything already in
   the war.gov/PURSUE layer or Blue Book (NARA overlaps both). Bigger scope → flag to owner as a separate handoff.
2. **AARO consolidated cases** — where AARO's public reports give located, unclassified cases, ingest as PD cards
   (the report's own text; deep-link the AARO PDF).
3. **FAA proper** — only **marquee link-out overlays** on specific incidents where FAA ATC audio/report exists;
   `FAA-####` per concrete located incident; otherwise skip. **Not a bulk layer.**

**Prior art (note, don't ingest): openuap.space** already does a "spatial archive of public US-gov UAP records,
verbatim." Useful as a benchmark and a reminder that our edge is **provenance + geography + one card layout.**

---

## Shared build + acceptance (all three)

- Per-source `scripts/build-<src>-data.mjs` → `git/data/uap-<src>.json` + `.geojson`; **bodies pushed DB-only**
  via `update_card_bodies` (grant → push → **REVOKE** window); `git/data` stays pin/fact-tier (no body text).
- **Bodies = actual source text** (D-030): Chile `source-text-reserved`; ASRS / NARA / AARO `source-text-pd`.
  Per-record on demand; **no bulk export**; source text never committed to the repo.
- Geocode via cached Nominatim (© OSM contributors); **never invent a coordinate**; region-level pins say so.
- Append-only `gislink`s (`newMints` nonzero **only** for genuinely new records); mirror fragile sources locally
  (gitignored); thumbnails ≤50 KB, never re-host PDFs/scans.
- Register in `dataSets/SOURCES.md` (flip verdict → `INGESTED` + as-of + scope honored); add the new source(s) to
  the **chat-agent** enum + SYSTEM prompt (and redeploy the edge function); **Playwright + `msedge`** verify
  (bodies show real text, deep-links resolve, DB↔files agree, pins honest, `newMints` as expected);
  **CHANGELOG + DECISIONS** trail; rebuild wiki (PowerShell) + `node scripts/deploy.mjs`.

## Priority

**Chile SEFAA first** (clean, mappable, launch-ready) → **NASA ASRS** (tiny, trivial, PD quick win) →
**FAA reframed as NARA/AARO** (own handoff; highest US-gov value but bigger scope; dedup vs war.gov). The C+D scope
applies to **Chile** (graded source); ASRS/NARA/AARO have no A–D disposition → kept in full, like war.gov/UK/Canada.
