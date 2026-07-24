# VegaVault — Full-text card bodies (Claude Code spec)

> Goal: **every record's expandable "paper" body carries the ACTUAL text of the source record**, presented as the source's *attributed* content, deep-linked, with any required notice. **One policy, not two** — the earlier Track-2 AI-generated stand-ins and the 5-gram originality guard are **retired** (D-030). Follows `CLAUDE.md` invariants — especially **every record cites its source** and **never fabricate** (a paragraph of body text is a factual claim, exactly like a coordinate).

## 0. The rule (compliance spine — see COMPLIANCE.md §0.5, D-030)

- **Show the source's actual record text on every card**, as *the source's content* (labelled + deep-linked) — never passed off as VegaVault's own writing.
- Rights are handled **source-by-source**, not by withholding text:
  - **Public domain** — US-federal §105 (war.gov, Blue Book) and PD-by-age (Canada ≤ 1975): full verbatim text as of right.
  - **Openly licensed** — UK / TNA catalogue descriptions (OGL v3.0): full text + the OGL notice.
  - **Rights-reserved** — GEIPAN/CNES, Italy AM, modern Canada/foreign: reproduce as the source's attributed content under **non-commercial, educational fair-use / fair-dealing**; **acknowledge the source's copyright** (GEIPAN: CNES notice verbatim); handle objections by **notice-and-takedown** (team@vegavault.io).
- **Delivery model (required, and a compliance mitigant):** body text lives in **Supabase** and is served **per-record on demand** when a specific card opens. **No bulk export, no downloadable corpus, no source text committed to the repo** — bulk archives stay gitignored/local. Nothing exposes a *substantial part* of a source DB to the public (the EU database-right concern).
- **Never fabricate.** If a source record is thin, the body is **short and honest** — never padded, never invented. Our own brief gloss/translation is allowed but must be clearly marked as ours, distinct from the source text.
- **Language (D-032):** the body **defaults to English**. For non-English sources (GEIPAN FR, Italy IT, Chile ES) the default view is a VegaVault **English translation** (`body_long_en`) — a clearly-marked derivative, never passed off as the source's words — with the **original attributed source text** (`bodyLong`) one toggle away; a per-card language pill + topbar EN/FR/IT selector switch between them. A translation is VegaVault-authored (it doesn't reproduce the source's expression), but the original is always preserved and accessible.

Field additions (build output + Supabase `uap_records`): `bodyLong` (text = the source record text), `bodyLongSource` (`"source-text-pd"` | `"source-text-ogl"` | `"source-text-reserved"`), `bodyLongAsOf`, plus `body_long_en` (VegaVault English translation) + `body_long_lang` (original language) per **D-032**.

---

## 1. Per-source ingestion (all → actual text)

- **war.gov / PURSUE (222):** the AARO assessment text (already carried as `summary`, median ~960 / max ~2,311 chars) is public domain → map into `bodyLong`, `bodyLongSource="source-text-pd"`. Field mapping only.
- **Blue Book (553):** US-gov public domain. **OCR the NARA-digitized Record Cards** (sanitized series NAID 597821) → `bodyLong`; attribution "records courtesy of NARA"; the card links the original scan for authoritative reading (OCR imperfect). `source-text-pd`.
- **Canada — LAC (≈5,400):** **OCR the LAC document images** → `bodyLong`. Per-record date gate: **≤1975 → `source-text-pd`**; **post-1975 → `source-text-reserved`** (fair-use + takedown). Attribution "Records courtesy of Library and Archives Canada."
- **UK — MoD via TNA Discovery (456):** reproduce the Discovery **catalogue description verbatim** → `bodyLong`, `source-text-ogl`, with the mandatory notice *"Contains public sector information licensed under the Open Government Licence v3.0."* Page images stay untouched (not fetched / not re-hosted).
- **GEIPAN C+D (1,120):** the **GEIPAN case text** → `bodyLong`, `source-text-reserved`; **CNES notice verbatim**; deep-link the case page. **`build-geipan-data.mjs` must STOP dropping the narrative columns** — the old facts-only cut is retired (D-030).
- **Italy — AM (456):** the **AM case / PDF text** → `bodyLong`, `source-text-reserved`; add an English gloss where useful (clearly marked as ours); deep-link the AM PDF (PDFs not re-hosted).
- **Chile — SEFAA / DGAC (252, Relato only):** the **SEFAA case text (Spanish)** → `bodyLong`, `source-text-reserved`; deep-link the SEFAA/DGAC case; source copyright acknowledged; **English default via D-032** (Spanish original one toggle away); CL-#### (shipped 2026-07-17, D-034).

---

## 2. Attribution + notices on every body

- Body opens with a **provenance line** naming the source + deep-link, e.g. *"Source record — [NARA / LAC / TNA (OGL v3.0) / GEIPAN (© CNES) / Aeronautica Militare] —"*.
- **Required notices carried:** the UK OGL sentence on TNA cards; the **CNES notice verbatim** on GEIPAN cards (via the source-pill tooltip per D-022, plus the standing Terms statement).
- Any VegaVault gloss/translation is marked as **ours**, visually distinct from the source text.

---

## 3. Card template + storage

- Add `bodyLong` / `bodyLongSource` / `bodyLongAsOf` to each `scripts/build-*.mjs` output and to Supabase `uap_records`.
- `$__custom_parent-message-handler.tid` renders `bodyLong` as the expandable body, prefixed by the provenance line + any required notice.
- Keep `summary` for the finder/list preview; `bodyLong` is the expanded card only, **fetched per-record** (no bulk endpoint).

---

## 4. Compliance + docs (reconcile to D-030)

- **`COMPLIANCE.md`:** §0.5 posture + §2/§4/§6/§7/§8 (done this session).
- **`DATA_SOURCES_HANDOFF.md` / `CONDITIONAL_SOURCES_HANDOFF.md`:** note every card carries the source's **actual text**; **remove facts-only / two-track wording.**
- **`dataSets/SOURCES.md` standing policy:** *"Every card carries the source record's actual text, attributed + deep-linked, with required notices; served per-record from the DB; rights-reserved sources under non-commercial fair-use + notice-and-takedown (team@vegavault.io)."*
- **`DECISIONS.md`:** D-030 (done).
- Retire the old **two-track / AI-generated / originality-guard** language wherever it still appears (chat-agent SYSTEM prompt, specs, migration comments).

---

## 5. Verify by running (Playwright + `msedge`)

- **Coverage:** every record has a non-empty `bodyLong`; `bodyLongSource` set correctly per rights class.
- **Integrity:** PD/OGL bodies match their source; GEIPAN / Italy / Canada carry the **source text** + required notice + deep-link; **no fabricated specifics**; the per-record fetch works and **no bulk endpoint exposes the corpus**.
- `git/data` ↔ Supabase agree; deep-links resolve.

---

## 6. Acceptance criteria

- Every card's expandable body is the **source record's actual text**, attributed + deep-linked, with required notices.
- **No AI-generated stand-in text**; the originality guard is removed.
- Rights-reserved bodies **acknowledge the source's copyright** and are removable/restrictable on request (team@vegavault.io).
- Source text is **DB-served per record**; none is committed to the public repo; bulk archives gitignored.
- `COMPLIANCE.md`, `SOURCES.md`, `DATA_SOURCES_HANDOFF.md`, `CONDITIONAL_SOURCES_HANDOFF.md`, `CHANGELOG.md`, `DECISIONS.md` reconciled to D-030.
