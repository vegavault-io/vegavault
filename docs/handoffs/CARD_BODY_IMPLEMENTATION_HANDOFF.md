# VegaVault — Claude Code handoff: swap placeholder bodies → actual source text (D-030)

> **Do this in the codebase.** The compliance posture changed (D-030; `COMPLIANCE.md` §0.5, §2.1;
> `CARD_BODY_FULLTEXT_SPEC.md`): every record card shows the **actual text of the source record**, as the
> source's *attributed* content, served **per-record from Supabase**. Three sources are still on
> **placeholder / AI-generated / facts-only** bodies and must be swapped to real text: **GEIPAN, Italy AM,
> Canada post-1975**. war.gov, Blue Book, and UK already carry real text — leave them.
>
> Follow `CLAUDE.md` invariants (esp. #2 cite + link, #3 append-only ids, #4 as rewritten, #6 files↔DB agree).
> **Verify by running** (Playwright + `msedge`) — do not report success from plausible code.

---

## 0. Current state (verified 2026-07-17)

`body_long` / `body_long_source` / `body_long_as_of` already exist on `uap_records` (migration `008`), pushed by
`scripts/push-card-bodies.mjs` through the `update_card_bodies(recs jsonb)` RPC. Per-source today:

| Source | Now (`body_long_source`) | Text origin now | Target | Action |
|---|---|---|---|---|
| war-gov (222) | `source-text-pd` | vault OCR full text / AARO fallback | same | ✅ none |
| blue-book (553) | `source-text-pd` | NARA record-card transcriptions | same | ✅ none |
| uk-tna (456) | `source-text-ogl` | TNA catalogue description verbatim | same | ✅ none |
| **geipan (1,120)** | **`vegavault-generated`** | AI write-up from facts | **`source-text-reserved`** | **SWAP → real GEIPAN text** |
| **italy-am (459)** | **`vegavault-generated`** | AI write-up from facts | **`source-text-reserved`** | **SWAP → real AM text** |
| **canada-lac (2,357)** | `source-text-pd` (≤1975) + **`vegavault-generated`** (>1975) | transcription + AI write-up | `source-text-pd` + **`source-text-reserved`** | **SWAP the >1975 half → real scan text** |

New vocabulary value: **`source-text-reserved`** = the source's actual text, rights-reserved, reproduced under
non-commercial fair-use + notice-and-takedown (D-030). `body_long_source` is a plain `text` column (no CHECK
constraint), so **no DDL is needed** — just start writing the new value and **retire `vegavault-generated`**.

---

## 1. GEIPAN — real case text (the main one)

**The text is already on disk.** `dataSets/sources/geipan/export_cas_2026-06-25.xlsx` (gitignored) has 19 columns;
the two narrative columns are:
- **`Détails`** — the observation narrative (what was reported).
- **`Identification`** — GEIPAN/CNES's analysis / conclusion.

These are exactly the CNES-copyrighted columns that `build-geipan-data.mjs` currently **drops on purpose**
(header comment "The narrative columns … are NEVER copied"). Under D-030 that restriction is lifted.

**Build a body pack** `dataSets/uap/card-bodies/geipan-bodies.json` (DB-only, **gitignored** — never in
`git/data`), keyed by `sourceRecordId` (`ID Etude de Cas`), for the **C+D records already in the crosswalk**
(`dataSets/uap/crosswalk/geipan.json`). Each body =

```
Détails:  <Détails column, verbatim>

Identification (GEIPAN/CNES): <Identification column, verbatim>

Classification: <A–D gloss>          ← our one-line fact gloss, marked as ours
```

- Set `body_long_source = "source-text-reserved"`.
- Keep the **CNES notice verbatim** on the card (already carried via the source-pill tooltip, D-022) and the
  **deep link** to the case page.
- **Do not** re-host any GEIPAN PDF/image; only the text columns go into the DB.
- Scope stays **C+D only** (D-018) — do not resurrect A/B.

**Edits:**
- `scripts/build-geipan-data.mjs` — either extend it to also emit `geipan-bodies.json` from `Détails`+`Identification`,
  or add a sibling `scripts/build-geipan-bodies.mjs`. Update the header comment + the `LICENSE` const + the inline
  `// OUR OWN words — never GEIPAN's narrative` note to reflect D-030 (facts-only is retired; text now carried
  under fair-use + takedown, CNES © acknowledged).
- `scripts/push-card-bodies.mjs` — the GEIPAN loop currently reads a *generated* pack and writes
  `vegavault-generated`; point it at the new actual-text pack and write `source-text-reserved`.

---

## 2. Italy AM — real case text

Source text is already mirrored: `dataSets/sources/italy-am/` (31 PDFs, `pdf-manifest.json`, `pdftotext -layout`
text layers, `curated-cases.json`). Build/rebuild `dataSets/uap/card-bodies/italy-bodies.json` from the **actual AM
case text** for each entry (an English gloss may follow, **clearly marked as VegaVault's**, not blended into the
source text). `body_long_source = "source-text-reserved"`; deep-link the AM PDF; do not re-host it.

- **Caveat:** the 1972–1990 archive's text layer ends mid-1985 — 1986–1990 pages are image-only. Those records get
  **facts + an honest note** ("source page is image-only; see the linked AM PDF") until phase-2 OCR — never fabricate.
- `scripts/push-card-bodies.mjs` — Italy loop → actual-text pack, `source-text-reserved`.

---

## 3. Canada — real scan text for post-1975

`canada-bodies.json` entries are `{t:'pd'|'gen', body}`. The `'gen'` (post-1975 Crown-copyright) bodies are AI
write-ups — replace them with the **actual LAC scan transcription** (OCR the item's images under
`dataSets/sources/canada-lac/raw/`, same as the ≤1975 `'pd'` transcriptions).

- `scripts/push-card-bodies.mjs` — map `t:'pd'` → `source-text-pd` (unchanged) and the post-1975 transcriptions →
  **`source-text-reserved`** (was `vegavault-generated`). Credit "Records courtesy of Library and Archives Canada";
  deep-link the item; no scan re-hosting (thumbnails only).

---

## 4. Retire `vegavault-generated`

After the three swaps, **no row should carry `vegavault-generated`.** Re-push all three sources so the column
flips, then confirm `select count(*) from uap_records where body_long_source = 'vegavault-generated'` returns **0**.
Delete or regenerate the old generated packs so a future build can't reintroduce them.

**Push lifecycle (grant → push → REVOKE — CLAUDE.md gotcha).** `update_card_bodies` was revoked from `anon` after
the last seed. Re-grant, push, revoke:

```sql
grant execute on function public.update_card_bodies(jsonb) to anon;   -- open window
-- node scripts/push-card-bodies.mjs        (verify counts in the same session)
revoke execute on function public.update_card_bodies(jsonb) from anon; -- close window
```

`git/data` blobs stay **pin/fact-tier** — body text is **DB-only**. Do not write `body_long` into `git/data`.

---

## 5. Chat agent + app copy

- **`supabase/functions/chat-agent/index.ts`** — the SYSTEM prompt says *"GEIPAN cards are thin by design
  (educational-use compliance): summarize facts, and point users to the … link for narratives."* Replace with:
  GEIPAN cards now carry the **full case text** (`Détails` + `Identification`) as CNES's attributed content; still
  cite `source_url`; keep the provenance-honesty line ("records OF REPORTS, not confirmations"). **Redeploy** the
  edge function after editing.
- **`git/index.html`** (Terms) — add a **"Rights & takedown"** clause: *"VegaVault reproduces public records and
  cites/links each to its source. Rights-holders may request removal or correction at **team@vegavault.io**."*
  Soften §9/§2's "open, public-domain and openly-licensed sources" to also cover **public records reproduced under
  fair use with attribution**. (Then rebuild wiki + deploy.)

---

## 6. Docs to reconcile (drop facts-only / generated language)

- `dataSets/SOURCES.md` — Decisions #1 (GEIPAN facts-only) and Standing policy wording; GEIPAN + Chile rows.
- `supabase/migrations/006_unhide_geipan.sql` and `008_…sql` — the record-only **comments** ("narrative columns
  never leave the build script" / "Track 2 … AI-assisted write-up") — annotate as superseded by D-030.
- `DATA_SOURCES_HANDOFF.md` §B, `CONDITIONAL_SOURCES_HANDOFF.md` (Chile mirrors the GEIPAN posture),
  `RECORD_SCOPE_FILTER_SPEC.md` (scope stays; only the body-rights wording changes).

---

## 7. Invariants — do not break

- **Body text DB-only**, served **per-record on demand**; **no bulk export**, none committed to the repo.
- **Bulk source archives stay gitignored/local**; secrets out of the repo; Cesium ion token domain-restricted.
- **CNES notice verbatim** on every GEIPAN card; every card deep-links its source; **`newMints: 0`** (append-only ids).
- **Files ↔ DB agree** (pins from `git/data`, bodies from Supabase).
- **Never fabricate** — thin source ⇒ short honest body, never padded.

---

## 8. Verify by running (Playwright + `msedge`)

1. **Coverage:** every record has a non-empty `body_long`; **0** rows are `vegavault-generated`.
2. **GEIPAN:** open a C and a D card — body shows the real `Détails` + `Identification` text (matches the xlsx),
   CNES notice present, deep-link resolves.
3. **Italy:** a card shows the AM case text; a 1986–1990 record shows the honest image-only note (no invention).
4. **Canada:** a ≤1975 card = `source-text-pd`; a >1975 card = `source-text-reserved` from the scan transcription.
5. **US/UK unchanged:** war.gov/Blue Book/UK bodies still present and correct.
6. **No bulk endpoint** returns the corpus; `git/data` carries no body text; deep-links resolve; DB↔files agree.

---

## 9. Acceptance criteria

- GEIPAN, Italy, Canada-post-1975 bodies are the **source's actual text**, `source-text-reserved`, attributed +
  deep-linked, with required notices; **no `vegavault-generated` rows remain**.
- war.gov / Blue Book / UK unchanged (`source-text-pd` / `-ogl`).
- Chat prompt, app Terms, and the docs in §6 reconciled to D-030.
- `CHANGELOG.md` updated; the D-030 "Open" items closed as done.

---

## 10. NOT in this handoff (separate work)

- **war.gov tranche 3 + 4 ingestion** (releases 3 and the **4th tranche, published 2026-07-10** — 40 files/19
  videos: 23 DoW UAP videos, Project Sign + Blue Book records, 1955 CIA analyses, 1949 Los Alamos conference, 2015
  Pantex incident, FBI correspondence, NASA STS-80). We are on releases 1–2 (222 records). Its own handoff.
- **New countries** (Chile SEFAA is the launch-ready one). Its own handoff.
