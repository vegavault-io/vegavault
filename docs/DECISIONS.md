# Decisions

Why things are the way they are. **Check here before "fixing" something that looks wrong** — several of the
oddest-looking choices are load-bearing, and at least one was already re-litigated once at real cost.

Format: one entry per decision. `Status: accepted | superseded | revisit`.

---

## D-045 — Chile SEFAA case PDFs are re-hosted on our own Supabase Storage
**Status:** accepted (owner decision 2026-07-21) · legal + infra · **prepared, pending the upload** · extends D-030

**Context.** SEFAA reorganizes its WordPress `uploads/` folders constantly, so the case-PDF URLs rot —
measured **~69% dead (404)** on 2026-07-21, and the URLs in our own mirror manifest are already stale too.
The source link is the only route to the full document (we show a degraded teaser + the SEFAA text), and it
mostly 404s. We hold all **1,513** case PDFs in the local mirror (`dataSets/sources/chile-sefaa/raw/pdfs/`,
gitignored) — the content isn't lost, only the source's links.

**Decision (owner).** Re-host the **252 shipped** case PDFs on **our own Supabase Storage** (public bucket
`chile-sefaa`) so the links always resolve and the in-app viewer can open them. This is **bucket C**
(rights-reserved; Chile has no §105 equivalent), so it is a **larger fair-use bet than the D-030 text
posture** — a whole document rather than attributed text. It rests on the same rationale (non-commercial,
educational, attributed, deep-linked, already-public, notice-and-takedown at team@vegavault.io) and is a
**documented risk-tolerance call**, not a claim of licence. An IP-attorney glance before any real public push
is warranted (as COMPLIANCE.md already flags for the rights-reserved sources).

**Why Storage, not `git/`.** 252 PDFs = **101 MB** (all 1,513 ≈ 600 MB) — far past the "never commit media"
rule and the deploy's re-walk-everything mechanics (D-012/D-013). Supabase is already wired, the free tier
covers it, and a public bucket serves the PDFs with CORS so the D-044 viewer fetches→blobs them into the
browser's native PDF viewer. This is the project's first use of Storage; it does **not** re-open the bucket/CDN
question for *media at large* (that stays D-006's parked call) — it's a scoped, per-source rights decision.

**Mechanics (prepared).** `scripts/chile/upload-pdfs-to-storage.mjs` creates the bucket and uploads the PDFs,
writing `dataSets/uap/chile-storage-map.json` (gislink → public URL). `build-chile-data.mjs` reads that map and
points `source_url` + the tile at the bucket when present; the viewer treats any `*.supabase.co/storage/` URL
as in-app (`frameKind: asset`). **Credential-gated:** the upload needs the `service_role` key (dashboard-only,
RUNBOOK §4), so the owner runs the script; until then the SEFAA URL is used and Chile tiles open externally
(often 404). Takedown handling is the existing team@vegavault.io valve — on objection, drop the bucket copy and
fall back to facts + link.

---

## D-044 — A record's source opens IN the Cesium pane (record-viewport mode), not a new tab
**Status:** accepted (owner decision 2026-07-21) · product · builds on D-043, the board-panel pattern

**Context.** Source tiles opened the external document in a new browser tab, leaving the atlas. The owner
wanted the source shown **in-app**, "as stripped down as compliantly possible," with a way to close it and to
download the files we can provide.

**Decision.** A left-click on a source tile opens an 8th overlay in the Cesium pane (the `#record-viewer`,
same species as the six board panels) instead of a new tab; the split grows the map pane to **70%**
(record-viewport mode — width on desktop, height on mobile). A red **X** closes it and restores the map. Modified
and middle clicks keep the new-tab behaviour, and the tile's `href` stays for no-JS.

1. **Embed the document, not the wrapper — where it displays inline.** The viewer frames a `frameUrl`: the
   record's direct scan (LAC) or a DVIDS **/video/embed/** (plays), which render immediately. Sources whose own
   page is a JS SPA (`catalog.archives.gov` frames white) or whose asset is delivered as a download
   (NARA `s3.amazonaws.com` sends `Content-Disposition: attachment`) or that set `X-Frame-Options`
   (war.gov/Akamai, `aeronautica.difesa.it`) are on a **no-frame list** and show a clean *"this source doesn't
   allow embedding — open at the source ↗"* card instead of a blank frame or a spurious download. Measured, not
   assumed (2026-07-21).
2. **Download only for files we may provide.** The header carries a download button **only** for public-domain
   direct files — war.gov PDFs/images (§105) and NARA scans (§105, which S3 serves as attachments, so they save
   cleanly). Rights-reserved sources (GEIPAN/Italy/Chile/Canada>1975/UK) get **no** download — consistent with
   the D-030 posture (show/link, don't redistribute the file).
3. **Framing is navigation, not republication.** The user's own browser loads the source directly (referrer
   stripped, sandboxed); we neither copy nor modify it, and we respect every source's `X-Frame-Options` by
   falling back. This is the compliance line — "stripped down" means *show the source's own document*, never a
   proxied/altered copy (which cross-origin SOP forbids anyway).

**Scope.** Wired for source **tiles** (`.vv-card-file`). The Agency source pill and Case-№ link still open in a
new tab — a deliberate v1 boundary (those are landing pages, mostly SPA/XFO, i.e. fallback-only anyway).

**Consequence.** New `#record-viewer` panel + `openRecordViewer/closeRecordViewer` in `git/index.html`; a
delegated tile-click → `postMessage('open-record-viewer')` in `parent-message-handler.tid`; tiles carry
`data-frame`/`data-dl`/`data-viewer-title`. Verified headless: LAC frames its scan inline; NARA/war.gov show the
fallback + download; **no spurious downloads; 0 pageerrors**; pane grows to 70% and restores on close.

---

## D-043 — Card tiles show the record's OWN media in three tiers (accurate / degraded teaser / placeholder)
**Status:** accepted (owner decision 2026-07-20) · product + legal · builds on D-020, amends its "previews are impossible" premise; does NOT re-litigate D-006

**Context.** D-020 gave every tile a stylized SVG placeholder "because real previews are impossible
(war.gov blocks hotlinking — D-006; NARA/TNA/GEIPAN/AM serve no thumbnails)." That premise was measured
and is **false for the sources that actually hold the media.** Probed 2026-07-20 with a foreign
Referer/Origin (what a browser from vegavault.io sends): **DVIDS** CloudFront posters, **NARA**
`NARAprodstorage` S3 scans, and **LAC** `data2.collectionscanada.gc.ca` page scans all return `200/206`
with `Access-Control-Allow-Origin: *` — freely hotlinkable. Only **war.gov's own Akamai edge** still
`403`s (D-006 stands, unchanged). Separately, the compliance bar is the **source's terms**, not our
internal "never re-host" reflex: SOURCES.md Standing Policy 1 already permits committing **≤50 KB
thumbnails**, and PD sources (§105 / expired) carry no reproduction limit at all. The goal is to
**entice the click through to the source** — which is exactly COMPLIANCE §0.5's fair-use posture
(attributed, linked, drives traffic back), made visual.

**Decision.** Each tile resolves to one of three tiers, decided in the BUILD; the renderer is uniform.
1. **Tier 1 — accurate thumbnail (hotlinked, zero bytes committed).** The record's own image shown
   faithfully, for **public-domain** sources only: DVIDS video/audio posters (war-gov, 96 records),
   NARA Blue Book scans (320), LAC ≤1975 scans (PD by age). Resolved once by
   `scripts/fetch-dvids-media.mjs` (DVIDS og:image) / `scripts/bluebook` chunk map (NARA S3) / the
   committed LAC `image-manifest.json` (`http`→`https`); attached as `media[].thumb` (a URL string).
2. **Tier 2 — degraded teaser (committed ~2–8 KB webp).** For **rights-reserved** records we hold
   locally but may not show faithfully (Chile SEFAA 252, Canada LAC >1975 846): a **blur + slice**
   render of page 1 (`scripts/degrade-teasers.mjs`, poppler + Pillow) — the whole page gaussian-blurred
   (text unreadable) with a sharp ~30% sliver and an amber hairline (VV-ICD-001 redacted-file look).
   Non-substitutive and transformative — a *stronger* fair-use posture than a faithful thumbnail, not a
   workaround — and within Standing Policy 1's ≤50 KB carve-out. Committed under
   `git/thumbnails/teasers/<gislink>.webp`. Source assets are read from the gitignored local mirrors,
   never re-fetched; **no source PDF/video is re-hosted.**
3. **Tier 3 — placeholder (unchanged).** No obtainable/permitted asset → the D-020 SVG: war.gov's own
   docs/images (Akamai, D-006), GEIPAN (CNES serves no image; rights-reserved), UK-TNA (OGL covers
   catalogue metadata but **excludes page images** — TNA's own term), Italy AM (consolidated PDFs, no
   clean per-record page — deferred).

**Amendment to D-020.** The placeholder SVG is now also the **runtime fallback**: a Tier-1 external
thumb the source blocks/404s reverts to it, so a card can never show a broken image. TiddlyWiki strips
inline `onerror=` at render, so the fallback rides a `data-ph` attribute swapped by one delegated
capture-phase `error` listener in `parent-message-handler.tid`. D-020's reserved `audio` tile art is
now moot for war-gov (audio records carry a DVIDS poster). Tier-2 teaser tiles carry a `title=`
"Blurred preview — opens the full record at the source" (the honesty disclosure; the visible blur
already signals it) and a `vv-card-file-teaser` class.

**This is NOT a re-litigation of D-006.** D-006 is about war.gov's Akamai edge and its 136 thumbnails,
which remain unreachable and untouched here. DVIDS/NARA/LAC are different hosts with measured-different
postures. **Hotlinking ≠ re-hosting** (Tier 1 commits no bytes); the Tier-2 teasers are new derivative
works, not copies of the source asset, and sit inside the existing ≤50 KB thumbnail allowance.

**Rights.** Tier 1 = bucket A (PD, §105 / expired) — no exposure. Tier 2 = bucket C — the teaser is a
lesser, transformative reproduction under the same §0.5 non-commercial fair-use + notice-and-takedown
posture that already shows these sources' full text; the post-1975 Canada set is the owner's
risk-tolerance call, made here. A single general **non-endorsement + purpose statement** (non-commercial,
educational, editorial, entertainment; Open Collective funded) lives in Terms §9 with echoes in About
and Credits — stated ONCE per the D-022/§0.5 "one place, not per-card" discipline; it satisfies the
DVIDS "no implied DoW endorsement" obligation generally rather than as a per-card badge.

**Consequence.** ~2,773 records (54%) that showed stylized art now show their actual document or a
degraded teaser of it, each deep-linking the source. Media enrichment ships in the `media` jsonb
(no schema change); the card reads it from Supabase, so the build data change requires a push to
`uap_records` (files-and-DB-must-agree). Builds still report **`newMints: 0`** — this is metadata
enrichment; no id moved.

---

## D-042 — The source pill moves into the card as the Agency row; tiles go left and fit
**Status:** accepted (owner decision 2026-07-20) · product · amends D-022 §3, builds on D-020/D-024/D-025

**Context.** Record cards carried a tag band above the body holding two things — an incident-region
button and the "Country | Agency" source pill — while the file tiles sat to the *right* of the
dashboard grid in a `nowrap` column. Two problems: the band cost a row of chrome for two controls, and
the tile column was unbounded. Tile art was a fixed 76px tall with `width: auto`, so each tile's width
came from its aspect variant (57–182px, a 3.2× spread), and a 6-scan Canada record — 153 of those
exist — stacked to ~590px beside a ~134px grid.

**Decision.**
1. **Tiles move LEFT of the fields and become a fixed 152px shelf**, so the grid's left edge lands in
   the same place on every card. The art now fills a uniform box (`object-fit: cover`) and steps down
   by count: 1 tile full-width at 84px, 2 at 54px, 3–4 two-up at 42px, 5–6 three-up at 34px. The 6-tile
   worst case is 104px against a 123px grid — it no longer outgrows the fields beside it.
2. **The record tag band is gone.** The region button is removed outright and the source pill moves
   into the dashboard as the **Agency row**. The band is collapsed with
   `[data-tags~="UAPRecord"] .tc-tags-wrapper { display: none }` — scoped with `~=` so region and
   institution cards keep theirs, which still hold live pills.
3. **Every tile carries its agency's favicon**, defaulting to the host the tile opens and overridable
   via `favHost` where the originating agency differs (NASA films served from DVIDS). This generalises
   what was a single hardcoded NASA case, under the existing D-025 §4 favicon posture.

**The Agency `<dd>` is load-bearing and must not be simplified to text.** The pill's tooltip was the
only record-card delivery of the **CNES verbatim notice** and the **UK OGL v3.0 sentence** outside the
source-text panel, and D-041 leans on it being present whether or not the panel is opened. The
replacement carries all four payloads the pill did: the D-022 "Country | Agency" label, the canonical
`source_url` (D-025, war-gov overridden to the PURSUE page), the favicon, and `title=provTooltip(n)`.

**Two things that look like tidying and are not:**
- **`.vv-card-file > img` needs the direct-child combinator.** The caption contains an `<img>` too (the
  favicon), and a bare `.vv-card-file img` sized *that* to 152×84 — a one-line caption measured 97px
  tall. Caught by measuring the box, not by reading the CSS.
- **`n.agency` was not a duplicate of the source label.** It is free per-row DB text, often more
  specific ("NASA" on a war-gov record), and is now dropped from the grid on record cards. It still
  reaches the reader through the tile captions and their favicons. Institutions keep the plain Agency
  row — they are business listings with no source pill (D-024).

**Regression fixed 2026-07-20.** The sealed-panel work (D-041) made the docShell call an unconditional
`else`, which handed every **institution** card an inert "NO SOURCE TEXT ON FILE" panel — institutions
are business listings and must carry no source panel (D-024). Guarded with `if (n.src === 'institution')
{ /* no panel */ }`. Region/off-world/Catalogue cards never reach cardBody(), so that one branch covers
every panel-less card type. `verify-render.mjs` now asserts the institution card has zero panels.

**Not done:** captions clip at 3-up, so multi-tile cards show a short label ("Scan 3") with the full
one in the `title`. If tiles ever get narrower than ~46px, the caption stops carrying its D-020
disclosure and only the tooltip would — check that before shrinking further.

### Amendment, same day — Case on every record card, and what links where

**Every RECORD card carries a `Case` row, and it links to the page ABOUT the record.** It used to
appear only `if (n.externalId)` and to link at `tiles[0].url` — i.e. at the *file*. Two consequences
Troy found on `FBI Photo B019`: 75 war.gov records and all 252 Chile records rendered **no Case row at
all** (war-gov's id is parsed from the title by two regexes that those FBI photo sets match neither of,
and Chile had no branch), and where the row did appear it pointed at a raw PNG rather than at anything
describing the record.

The division is now: **Case → the authoritative page** (`n.sourceUrl`, i.e. D-025's canonical landing
page including the war-gov override to DoW PURSUE — which matters most exactly where `source_url` is a
bare asset); **thumbnails → the actual image/document**. A fallback on `case_number || source_record_id`
(non-null on all 5,419 rows, verified) guarantees the row exists; underscores are stripped because
`FBI_Photo_B019` is a machine key being shown to a reader.

**Region cards are exempt and already were.** Their body is a different path entirely — a stats
dashboard plus the reports table — and carries neither a Case row nor a source-text panel. Verified by
driving the app across Region, OffWorldRegion and Catalogue: zero of each. Nothing was removed;
`verify-render.mjs` now asserts it stays that way, because `cardBody()` is shared by records and
institutions and wiring the region path into it would be an easy accident.

**Tile tooltips are the destination URL and nothing else.** This deliberately drops the D-020 line
("the art is an illustrative placeholder, not a preview") from the tooltip; that disclosure now rests
on the caption alone. Owner's call — the reader seeing exactly what they are about to open is the more
provenance-first trade.

**`escUrlAttr`, not `esc`, for a URL in a `title`.** TW attribute values are raw (D-020 §2), so `esc()`
put a literal `&amp;` in the tooltip of every &-bearing URL — Canada's viewer links carry three query
params each. Caught by the harness asserting `tooltip === href`, not by reading the code.

---

## D-041 — Source text is click-gated: the panel ships sealed, and asking for it is the interaction
**Status:** accepted (owner decision 2026-07-19, shipped 2026-07-20) · product + legal · builds on D-030/D-032

**Context.** D-030 put each source's actual text on every card and D-032 made English the default. Both
shipped as an always-present `<details>` that arrived *already open* on short bodies
(`startOpen = enText.length <= 900`). Troy wanted retrieving a declassified record to feel like
retrieving it: a sealed panel reading `<:// RENDER SOURCE TEXT...click here>`, a blink, then the text.

**Decision.** The panel is sealed on every card load, the body is fetched **on the click**, and the
theatre is the delivery posture rather than decoration.

1. **Fetch split.** `fetchUapRecord` takes an explicit 38-column `CARD_COLS` projection; `fetchRecordBody()`
   is the only place `body_long`/`body_long_en` are ever requested. The cheap `body_long_source` and
   `body_long_lang` stay on the card fetch — the first is a presence flag (non-null exactly when
   `body_long` is), the second says whether a translation exists and in which language, so the sealed
   header can be built correctly without a byte of text.
2. **This is COMPLIANCE §0.5 made literal, and NOT a fix for Open #1.** "Per-record, on demand" is now
   true of the interaction, not just the query shape. But `uap_records` remains anon-readable, so the
   bulk-extraction finding stands. What this buys is the **seam**: bodies can move behind a single-record
   RPC by editing one function.
3. **Every card carries the panel.** The old gate also required `body_long !== summary`, which hid it on
   534 records (451 UK OGL descriptions, 83 war.gov PD bodies) whose real source text merely equalled
   their summary line. Gate is now `body_long_source`; the duplicate summary paragraph is hidden
   client-side after the body lands. The 237 records with genuinely no text get an inert
   `<:// NO SOURCE TEXT ON FILE>` — **never their `summary`**, which is VegaVault-assembled from fields.
4. **`<details>` kept, language control inside `<summary>`.** Replacing it with a button+region was
   considered and rejected once the reveal became a mask sweep (no height animation needed). The nested
   interactive control is the known cost, mitigated by `stopPropagation` (which covers keyboard, since
   Enter/Space on a button dispatches a bubbling click). Residual AT risk accepted.
5a. **The header is paper, not a terminal strip — and the strip was tried.** This first shipped as a dark
   slate bar in the arcade palette (amber phosphor, chrome-grey type) deliberately colliding the CRT system
   with the parchment: "the machine hands you the document." Seen in place it read as two design systems
   stacked, and Troy reverted it the same day. The header now uses the panel's own aged stock and typewriter
   ink, so the panel is a single object. **The `<://` marker survives in paper ink** — it reads as a telex
   instruction stamped on the document rather than a machine bezel over it. The cue ends in a **colon** with
   the trailing `>` dropped, and the ellipsis is **bold and blinks in every live state**, not just while
   fetching: on a sealed panel it is the thing that says there is more here. The inert `empty` state has
   neither colon nor ellipsis — both promise something is coming. **Do not restore the slate bar.**

   **Superseded 2026-07-20 (same day) — the cue is now a full-width terminal line.** `<//` pins hard
   left, `>` hard right, the words centre in the gap, and the language control sits **outside** the `>`.
   Only the words are underlined: a shrink-wrapped `inline-block` with its own bottom border, so the
   rule is exactly label-width and never runs under the brackets or the cursor. Per state — `sealed`:
   `RENDER SOURCE TEXT:` + a blinking pipe; `rendering`: `RENDERING TEXT` with a blinking ellipsis
   **replacing** the colon (no pipe); `open`: `Source text:` in real letter-case (the summary's
   uppercase is undone for it), **static — no cursor, ellipsis, or underline, nothing blinking**;
   `empty` inert as before. Whatever blinks runs `vvDocOn`; the two brackets run `vvDocAlt` at the same
   900ms `steps(1, end)`, a half-cycle out of phase, so the brackets pulse **against** the cursor and
   rule, not with them. The rule blinks via border-colour, never opacity on the text. The brackets are
   HTML in `docShell`, which sidesteps the CSS double-slash italic trap; the labels carry no slash so
   `.vv-doc-words::before` needs no escape.

   **Refined again 2026-07-20.** The three pieces sit in an equal-thirds grid — `<//` centred in the
   left third, the words in the middle, `>` centred in the right third (the language control is
   absolutely positioned past the `>`, kept out of the grid so it cannot add a fourth column). And the
   **underline now blinks WITH the brackets**, not with the cursor: `vvDocRule`'s phase is flipped to
   match `vvDocAlt`, so `<//`, `>` and the rule pulse together, opposite the pipe/ellipsis.

### Amendment, same day — the Location "?" hints, trimmed

The Location row's "?" hint carried four different notes; three-quarters were noise. Kept: the **UK
ministry-file** note (452 cards — the row shows a country but the record is a file covering many
reports, so without it the card silently implies an incident location it does not have; invariant 1)
and the **`geoAliases`** notes (a combatant command's AOR, a time zone). Dropped: the **region/country
centroid** note (429 cards — D-001 prose repeating what the geo-precision marker and the map already
show) and the **war-gov "not stated"** note (52 cards — the Location row already reads "Not stated in
release", so the "?" said it twice). Net 933 → ~600. **The survivors survive for a reason** — do not
read the remaining inconsistency as an oversight and finish removing them.

5. **Wording — settled in three passes, and the last one matters.** Shipped as
   `RENDER SOURCE TEXT` / `RENDERING TEXT` / `SOURCE TEXT RENDERED` (Troy, 2026-07-20). The drafts before
   it were `EXTRACT ORIGINAL SOURCE TEXT`, then `EXTRACT SOURCE TEXT`.
   - `ORIGINAL` went first: it is a false promise on the 1,865 records where the panel opens to a
     VegaVault translation — precisely what D-032 forbids.
   - `EXTRACT` went second, and the reason outlives the aesthetics: **VegaVault does not extract anything
     at read time.** The text was extracted during ingest (OCR, bulk exports, transcription); the panel
     only *renders* what the database already holds. "Extract" also collides with the exact word the
     GEIPAN/CNES licence and the EU database right use for the thing we must be seen not to be doing
     (COMPLIANCE §0.5, §4). `render` describes the actual operation and carries no such freight.
   **Do not revert to "extract" for flavour.** The internals follow the copy — `renderBody()`,
   `RENDER_MIN_MS`, `data-state="rendering"`, `verify-render.mjs` — so a change of verb is a rename,
   not a string edit. The `[EN|FR]` control is visible **while sealed** so the reader knows which
   language they are about to get before they ask.

**Why click-gating does not weaken invariant 4.** The mandatory notices do not live in the panel alone:
`provTooltip()` writes the GEIPAN CNES verbatim and the UK OGL v3.0 sentence into the tiddler's
`source-prov` field at materialize time, and they ride the source pill on every card whether or not
anyone opens the panel (D-022). The panel-side copies are a second delivery, not the only one.

**The panel carries the copyright line ONLY, at the bottom** (Troy, 2026-07-20). Two sentences were cut:
the D-032 derivative marker ("English translation by VegaVault; the original … text is available above"),
which explained what the two language buttons say by existing; and "reproduced as attributed content from
the linked archive document", which said out loud what the panel's existence already says. What remains is
bare copyright — `Source text © Aeronautica Militare (Italia).` and equivalents.

**The derivative marking itself is not gone**, because English that does not say it is ours is the one
thing D-032 actually forbids. It moved to the `EN` button's `title` — D-023's own prescription ("if a
surface needs the caveat again, put it in a tooltip") and the same move D-022 made for provenance prose.
It is readable while the panel is still sealed, so the reader is marked *before* they read rather than
after. `verify-render.mjs` asserts both halves: the tooltip carries it, and the prose has not crept back.

**Two things here are not style choices and must not be "tidied":**
1. **GEIPAN's notice is not trimmed.** The French sentence is CNES's mandatory verbatim wording
   (COMPLIANCE §0.5). Shortening it breaks a licence term, not a house rule.
2. **The notice sits below the text but OUTSIDE `.vv-doc-scroll`.** Inside that `max-height:340px` box it
   would scroll past the fold, which is how the CNES notice was already unreachable on long GEIPAN cards
   before this change. Bottom-of-panel is a placement; bottom-of-scroller is a compliance bug.

**Do not re-add explanatory paragraphs here.** The reader's model is: the card body is our short factual
gloss; the rendered panel is the source's own text, and it owes the rightsholder a notice, not the reader
an explanation.

**The panel holds NO VegaVault prose at all — enforced in the data, not the renderer** (Troy,
2026-07-20). Two sources had our writing stored *inside* `body_long`: Italy's trailing
`VegaVault gloss (English, ours):` paragraph (459 rows, byte-identical to that record's `summary`) and
GEIPAN's `Classification (VegaVault note):` line (1,120 rows, identical to the card's Detail row via
`GEIPAN_CLASS_GLOSS`). Both were stripped from Supabase. They were duplication *and* a category error:
a field that D-030 defines as the source's actual text was carrying ours.

Three things follow, and the third is the trap:
1. Bare copyright only in the notice — no `Source text ©` prefix, no "reproduced as attributed content".
2. **Canada stays a courtesy credit, not a `©` line.** Its ≤1975 records are public domain by age, so
   asserting copyright over them would be a false claim, which is invariant 1 territory.
3. **There is no committed generator for these bodies.** They came from gitignored body packs, so an
   ingest re-run would silently restore the prose. `verify-render.mjs` asserts `no-vv-prose` on every
   panel precisely because nothing in the repo prevents that regression.

**The tension to keep an eye on.** D-023 is "the cards should be dense, not apologetic," and this does put
one action between a researcher and the primary content. Bounded by a 600 ms floor + 700 ms sweep and an
instant second render. If it ever reads as friction rather than ritual, the cheapest retreat is
`data-state="sealed"` → auto-render on open for a source or a user preference — the state machine already
supports it. **Do not retreat by restoring `startOpen`;** that heuristic is gone deliberately.

**Superseded by this entry:** the `startOpen = enText.length <= 900` behaviour, the `body_long !== summary`
panel gate, and the on-paper `.vv-doc-langbar` position (it moved from inside the body to the header).

---

## D-035 — The boot freeze was `arcType: RHUMB` on the region fills; the mechanism was measured, not reasoned
**Status:** accepted · 2026-07-18

**Context.** "The globe crashes after a few minutes." Three prior investigations converged on load: the
unbounded boot attract pan, a 60× looping clock with five orbit tracks, 132 always-visible institution
pins, and 572 `isConstant:false` paint callbacks. All plausible. All wrong.

**What measurement showed.** A new harness (`scripts/verify-globe.mjs`) reproduced it deterministically —
an idle, untouched globe freezes at ~2–3 min, **12/12 trials**, always with exactly **9**
`RangeError: Too many properties to enumerate` thrown from `computeRhumbLineSubdivision`. Nine is not a
coincidence: `installRenderLoopWatchdog` (`:1258`) has `MAX_RECOVERIES = 8`. It recovers eight times, gives
up by design, and `useDefaultRenderLoop` stays `false` forever. `showRenderLoopErrors:false` (`:234`) and
`rethrowRenderErrors=false` (`:273`) make the whole thing silent.

Memory was **flat throughout** — heap ~285 MB, `GroundPrimitive` 6, `GeometryInstance` 1432, unchanged
across the freeze. A 19-nav storm showed 6→17 and 1432→3272 then **flat** for 16 more navigations.

**Decisions.**
1. **`entity.polygon.arcType = Cesium.ArcType.GEODESIC`** on every region fill, set **at load** in
   `ensureRegionLayer`. `GeoJsonDataSource` defaults GeoJSON polygons to `ArcType.RHUMB` (verified: reads
   back as `2`), which routes tessellation through the throwing path. GEODESIC is Cesium's own default for
   non-GeoJSON polygons; at country vertex density the edge difference is invisible.
   **It must be set before the batch builds** — mutating `arcType` afterwards does not rebuild the
   geometry, which produced a false negative in one arm of the experiment.
2. **These hypotheses are REFUTED — do not re-run them.** Antarctica's 360°-span ring (removed its
   outlines: still froze; removed its fills: still froze); world terrain (forced `EllipsoidTerrainProvider`:
   still froze — `GroundPolylineGeometry` subdivides on the ellipsoid too, so that A/B never touched the
   failing path); all 286 outline polylines (still froze); the paint channel (all 286 fills pinned to
   **constant** colors: still froze — `vvBindPaintChannel` is **not** implicated and the retention fix is
   untouched); a single bad ring (bisection: first 143 fills froze, last 143 froze — no culprit exists).
3. **The load-reduction work is decluttering, not crash-fixing.** Trimming orbits and institutions (D-036)
   is worth doing on its own merits; it does not address this and must not be credited with doing so.

**Consequence.** 6 min idle, **zero** render errors, camera circled the globe 3×, `frameNumber` 4,051 →
22,064. Anyone who "simplifies" the arcType line away reintroduces a silent, permanent freeze that no
error surface reports. `vegavault.js:294` also enables world terrain while `:1521-1524` still comments
`TERRAIN … DISABLED` — stale and misleading, but **not** the cause.

---

## D-036 — Membership is the corpus boundary: record-less regions recede and are unpickable
**Status:** accepted · 2026-07-18 · extends D-019, amends D-026.1 and D-026.2

**Context.** 136 of 175 painted countries had no `regions.json` bounds, so clicking them painted the
polygon and opened a card while the camera **silently never moved** — two of three confirmations that the
click registered, and no journey. D-019 prunes record-less regions deliberately, so this was never a data
gap to backfill.

**Decisions.**
1. **The predicate is presence AND count, not presence alone.** `US-CT`, `US-PR` and `US-RI` carry a
   `regions.json` key *and* full bounds while holding **zero records**; keying on presence would leave
   those three flying to an empty card — the same dead end, one level down. `vvHasRecords()` is the single
   predicate the paint and both click gates consult. It **fails open**: if the index never loads,
   everything stays a destination rather than the globe going inert.
2. **Recede, don't hide.** Record-less regions keep their geography (outline α .38 vs .55) and lose their
   fill (α .04 vs .16). The map still reads as a map; the corpus boundary becomes visible.
   *Amended 2026-07-18 (Troy): the sibling greys are now TRUE NEUTRAL — `#D8D8D8` and `#999999`, was
   `#D5D8DC` and `#94989F`. Those carried a cool cast (blue +7 and +11 over red) which at low alpha over
   the dark basemap made the lighten/darken read as a navy tint rather than plain dimming. Luminance is
   held (216 and 153) so the D-026.1 contrast bump is intact. **Do not "harmonise" these back toward the
   basemap hue — neutral is the point.** Note the globe's own `baseColor` is `#0A1628`, blue +30, so a
   scene with no basemap imagery will still look navy; that is the missing tiles, not these greys.*
3. **Gate the CLICK, not the geometry.** Transparent terrain-clamped ground geometry stays pickable, and
   the retention fix forbids flipping `show` or `width` to hide it. Both chokepoints — the polygon pick and
   `resolveBareGlobeClick` — consult the predicate.
4. **A refused click still explains itself.** `vvNoticeNoRecords()` shows a transient "No records from
   {region} yet". Silence reads as breakage; this says the *corpus* is the limit, not the click — the same
   honesty D-023 applies to the Location row. The name comes from the boundary layer's own `name` property,
   not a second table that could drift.
5. **Deep links are unchanged.** Only clicks are gated; `#flyto-record:GEO-BR` behaves as before (D-019's
   404-by-design stance).

**Consequence.** No dead clicks anywhere on the globe. If a source later gives Brazil records,
`build-regions` emits it and it becomes a destination automatically — no code change.

---

## D-037 — Government rows/folders encode their target INSIDE `flyto-record:`; a new hash verb would be fatal
**Status:** accepted · 2026-07-18 · supersedes the FM-7 behaviour of D-028.2

**Context.** Four of five government rows announced a bare `INST-*` id, which matched the record branch in
`flyToGislink` and **returned before any region was painted** — the agency card opened and the globe never
moved. Chile was in `GOV_GEOS` but absent from `SOURCE_AGENCY`, so identical-looking rows behaved
differently (CA and CL painted; US/FR/IT/GB did not). Separately, the UK row pointed at **`INST-0053`,
which is Japan's** Ministry of Defense (Tokyo, 139.73/35.69) — a live invariant-2 violation.

**Decisions.**
1. **A compound `GOV:<ISO>:<INST-id>` token rides inside the existing `#flyto-record:` verb.** A dedicated
   `flyto-gov:` verb is **fatal**: seven sites key on the `flyto-record:` literal, and a new verb misses the
   popstate guard, hijacking every government click to `GEO-WORLD`. The globe paints and flies the country;
   the agency card opens on top; the wiki keeps inserting the country card collapsed.
2. **`GB → INST-0030`** (MoD "UFO desk", London, defunct 2009 — the actual `uk-tna` archive holder).
3. **`GOV_GEOS` is derived from `SOURCE_ISO`**, and the record-prefix test is derived from `UAP_LAYERS` via
   `uapPrefixOf()`. Both hand-kept lists had already drifted — the prefix regex omitted `CL` (so **all 249
   Chile records fell to legacy handling and could never show a pin**) while still carrying the deleted
   `HAT`. Deriving makes that class of bug impossible.
4. **Chile gains a source folder** at INST-0043's own coordinates (SEFAA/DGAC, Santiago), read from
   `institutions.geojson` — not invented.

**Consequence.** All six governments paint, fly and open their agency card. Adding a source to
`UAP_LAYERS` wires its navigation automatically.

---

## D-038 — Region navigation is serialized on its own chain; institutions leave the boot globe
**Status:** accepted · 2026-07-18 · amends D-026.2

**Context.** Two rapid region navigations interleave: `showRegionScene` has five `await` points and
`flyToGislink` calls it fire-and-forget. Measured — `GEO-US` then `GEO-JP` 60 ms apart settled on **US**,
the superseded nav, with `focusedCountry=US`. It is **non-deterministic**: a different run settled
correctly, which is why a single trial proves nothing and the harness now runs five.

**Decisions.**
1. **`serializeRegion` gives region navigation its own promise chain**, separate from the legacy FIPS
   `serializeNavigation` (sharing one would make a county switch block a country flight). It is applied
   **before the export** — wrapping beside the legacy handlers would leave `window.showRegionScene` and the
   `flyToGislink` call site bound to the raw function, i.e. exactly the paths the race appears on.
   The staleness check is **threaded into `flyToRegionBounds`**, because the camera race lives in the
   callee: run A parks on the regions-index await while B overtakes it.
   *(The premise that `showRegionScene` was out of scope was false — `vegavault.js` is one
   `DOMContentLoaded` body and the two are siblings. The indentation misleads.)*
2. **`vvFocusedCountry` is written next to the paint**, not before the early returns. It previously pointed
   at countries the camera never reached whenever a layer failed to load.
3. **Institutions are no longer the boot marker layer.** All 132 drew at once and **54** (gov + governance)
   had `far = 0`, i.e. no distance gate at any altitude. They now follow the one-pin model. **D1 asked for
   "one institution representative" on the globe; that has no honest form** — any single position for a set
   of 132 is invented (invariant 1), and there is no Applied Research gislink to open. The five source
   folders already carry the institutions that *are* record sources.
   *Amended 2026-07-18 (Troy): the HUD count chip this originally shipped with (`⌂ INSTITUTIONS · 132`)
   is **removed**. Institutions are simply absent from the globe and its chrome; the Applied Research pill
   remains the way in. The invariant-1 reasoning above is unchanged — it is still why there is no pin.*
4. **Boot arms ONE orbit track** (`{limit:1}`); the `GEO-OW-EO` card still arms all five via `{rearm:true}`
   — that card's subject *is* the orbital regime, so capping inside `showAmbientOrbits` would gut it.
   `clearAmbientOrbits` now **latches**: attract mode's terminator is one-shot, and a cancel arriving while
   `loadOffworld()` is still in flight previously no-opped on the empty list, letting the tracks arm
   afterwards with no surviving terminator.

**Consequence.** Boot = 6 source folders + 1 orbit track + country outlines + the HUD chip; 5/5 race trials
settle on the later navigation.

---

## D-040 — Attract mode is bounded: a visible-time budget plus a boot grace window
**Status:** accepted · 2026-07-18 · supersedes D-026.2's cancellation rule

**Context.** Attract mode had three exits — canvas `pointerdown`/`wheel`/`touchstart`, or a navigation to
anything other than `GEO-WORLD`/`CONUS` — and **none of them was time**. Because the wiki's boot Catalog
card always announces `GEO-WORLD`, the one navigation that reliably happens was the one permanently
exempted from ending it. A visitor who read the card without touching the canvas got a 2°/s pan and a 60×
clock for the life of the tab. Measured before this change: `autoPanAlive` still true at **7 minutes**,
camera having circled the globe three times.

**Decisions.**
1. **A 45 s budget measured in VISIBLE time.** A backgrounded tab neither pans nor spends budget — rAF is
   throttled there, so counting hidden time would let a tab restored after a few minutes return to an
   already-expired attract mode, or resume with a stale `last` and jump the camera. `visibilitychange`
   resets the delta origin rather than banking the hidden gap as one huge `dt`.
2. **The `GEO-WORLD`/`CONUS` exemption becomes a boot GRACE WINDOW (8 s from load), not a value test.**
   The boot card still gets its pass; after the window, returning to the world view is a real navigation
   and ends attract mode like any other. This is the case the permanent exemption could never handle.
3. **The budget cancels the PAN only.** It deliberately does not clear the single ambient orbit track:
   that track is part of the D1 boot roster, not attract decoration, and removing it would empty the
   opening frame of its Earth-orbit representative. The clock keeps animating one track.

**Consequence — and an honest limit.** This stops perpetual camera motion, and with it the continuous
terrain/tile streaming and ground-batch churn that was the *vehicle* for the D-035 freeze. It does **not**
make the idle globe cheap: `requestRenderMode` is still `false`, so every frame renders unconditionally
whether or not anything moved. Anyone claiming this fixed idle CPU/GPU cost is overstating it — the lever
for that is `requestRenderMode`, which is a separate change needing its own soak (the paint channel's
`isConstant:false` callbacks are the hard part; see D-035's refutation list before assuming they leak).

---

## D-039 — Pin reveal is country-grain, driven by `regions.json`'s own `bySource`
**Status:** accepted · 2026-07-18

**Context.** The one-pin model shows exactly one record at a time — right for a card view, but it makes
the corpus invisible until you already know what you are looking for. Every record entity was born
`show = false`, so the configured `EntityCluster` had never once painted a bubble.

**Decisions.**
1. **Which source layers to load for a region comes from `regions.json`'s `counts.bySource`** — the same
   file the D-036 predicate reads. Each layer declares its `source` key **on its own `UAP_LAYERS` entry**,
   so the mapping lives inside the object it describes. Two hand-kept parallel lists is exactly how
   `GOV_GEOS`/`SOURCE_AGENCY` drifted (D-037).
2. **The grain is COUNTRY, and that is a data fact, not laziness.** `isoCountry` is populated on every
   source; `regionCode` is **100 % null for canada-lac, italy-am, uk-tna and chile-sefaa** — only geipan
   (96 FR départements) and blue-book (49 US states) carry it. A subregion selection therefore reveals its
   **parent country**; keying on `regionCode` would silently reveal nothing for four of seven sources.
   If a future ingest populates `regionCode`, tighten this — do not tighten it before.
3. **`moveEnd`, debounced — not `camera.changed`, and not the dead `setupDomainZoomListener`.** A
   wheel-tick-rate trigger would thrash thousands of `show` flips and could start a multi-megabyte source
   fetch on every notch.
4. **A selection owns its pins until it is left.** Fitting a large country (Canada, Russia) parks the
   camera *above* the reveal height, so a height-only rule destroyed the reveal the selection had just
   created. Free-zoom reveals still drop on zoom-out; selection reveals drop on `GEO-WORLD`/off-world.
   The `bySelection` flag must be set **after** `vvClearRevealedPins()`, which resets it — setting it
   first leaves the load window unprotected.
5. **Revealing is a billboard `show` flip**, which is what the one-pin model already does. It is **not**
   the terrain-clamped ground geometry the retention fix (D-035 context) governs, so this does not touch
   that constraint. `hideActiveUapMarker` honours `_vvRevealed` so deselecting a record drops back to
   revealed, not hidden.

**Consequence.** CA 2,352 · FR 1,120 · CL 250 · US-TN 514 (parent) · `GEO-WORLD` 0. Clustering is live for
the first time. A 6-min soak with the reveal engine present is clean, retention counters flat.

**Testing note.** Do **not** drive rapid-navigation tests through `location.hash`: `handleFlyToHash`
schedules a 100 ms `replaceState` that clears the hash, so a second navigation issued inside that window
is swallowed before `flyToGislink` sees it. A hash-driven race test reported a 4/5 engine race that does
not exist (5/5 correct via `showRegionScene`). Real user paths call `flyToGislink` directly.

---

## D-034 — Chile SEFAA is ingested as a "Relato only" layer
**Status:** accepted + shipped (owner decision 2026-07-17) · scope

**Context.** The Chile handoff assumed SEFAA graded cases A–D like GEIPAN, and planned a C+D ingest. The
classification census over 1,332 mirrored case PDFs killed that premise: **SEFAA has no A–D grades and no
"unexplained after investigation" tier.** Cases close as **Relato** (testimony recorded without a determined
explanation — not investigated for lack of evidence), Explicado / Probablemente Explicado / Resuelto
(identified), Falso (false / no contact), Extranjero (foreign object — satellite, aircraft), or Astronómico.

**Decision.** Ingest **Relato only** (252 records) — the closest analogue to the atlas's insufficient-data
editorial scope (like GEIPAN-C, D-018). Everything identified/false/foreign is dropped, but ALL classified
cases keep a minted `CL-####` id reserved in the append-only crosswalk (D-008), so a later SEFAA
reclassification resurfaces under its original id. There is deliberately **no Chilean "unexplained after
investigation" record** — SEFAA does not produce that category; Relato is honestly labeled as testimony.

**Notes.** Many SEFAA reports print an explicit study coordinate in DMS → **105 of 252 pin exactly**
(geoSource 'sefaa-report'), the rest via cached Nominatim or a region centroid (D-002 honesty preserved).
Rights = Bucket C (foreign gov, rights-unstated): the Spanish case text is attributed content under D-030
(DB-only, English default via D-032); the public blob carries facts + our own English gloss. `regionCode`
is null for now (Chilean región boundaries + PIP are a later follow-up).

---

## D-001 — Records are not baked into the wiki
**Status:** accepted · 2026-07-12

**Context.** 22,266 records. The fcATLAS lineage baked every card into the wiki HTML as a tiddler.

**Decision.** Bake nothing. Cards materialize on demand from Supabase, keyed by `gislink`, and the
materialized tiddler *is* the session cache.

**Consequences.** The wiki stays ~10 MB instead of hundreds. First open of a card costs one REST round trip.
A record can be corrected in the DB without rebuilding the wiki. **The cost:** the DB and the static files are
two consumers of one truth and *must be kept in sync* (see D-005).

---

## D-002 — Never invent a coordinate
**Status:** accepted · load-bearing · 2026-07-12

**Context.** Roughly 1% of records have no usable location. The tempting fix is a country/region centroid so
everything is mappable.

**Decision.** A record with no location gets **no pin**, and its card says so, in words, with the reason.
Offworld records read "Earth orbit" / "Lunar". Combatant commands read "U.S. Central Command (AOR)".
Region-precision pins carry an explicit note: *"Pin sits at a region-level centroid … not an exact incident
position."*

**Why this is not negotiable.** The product's only asset is that a reader can trust it. A dot on a map is a
factual claim. Inventing one to avoid an empty state trades away the entire reason the archive exists.

---

## D-003 — The alias table is consulted BEFORE the coordinate test
**Status:** accepted · subtle · 2026-07-13

**Context.** `CENTCOM`, `NORTHCOM`, `EUCOM`, `AFRICOM`, `INDOPACOM` and `Pacific Time Zone` appear as
`location_name` on 41 war.gov records — and the build *does* assign them crude region centroids so they can be
pinned.

**Decision.** In `normalizeRow()`, check `geo-aliases.json` **before** the "has coordinates" branch. Aliased
tokens resolve to a categorical label with **coordinates dropped**.

**Why.** Take the coordinate branch first and the card renders a bare "CENTCOM" sitting on a point in the
Persian Gulf — implying a precision the source never gave. A combatant command is a *responsibility area*, not
a place. ("Pacific Time Zone" was worse: its centroid landed in the South Pacific.)

**If you reorder these branches you will silently reintroduce the bug.**

---

## D-004 — Environment is a hidden tag, not a column
**Status:** accepted · 2026-07-13

**Decision.** No air/sea/space/lunar field on the card. Environment rides on **`location`** (what the reader
sees: "Earth orbit", "Mediterranean Sea") plus a hidden **`env`** tag (`surface|sea|earth-orbit|lunar|non-geo`)
that drives the globe and the filters.

**Why.** A "type" column is a machine's category leaking into a human's reading. "Where did it happen?" is the
question a reader actually has, and the honest answer to it already encodes the environment.

---

## D-005 — Static files AND Supabase (two paths, on purpose)
**Status:** accepted · 2026-07-12

**Decision.** Globe pins + finder lists read static JSON/GeoJSON. Cards + chat + region stats read Supabase.

**Why.** Bulk pin data wants one cacheable fetch, not 22k round trips. Per-record cards want a lookup, not a
40 MB download. Aggregates want SQL.

**The trap.** They must agree. A Blue Book domain fix once changed 4 records in the files while the DB kept
saying `sea` — the card contradicted its own pin. **Any build-script change to record data requires a push.**

---

## D-006 — war.gov thumbnails are unreachable; we render icons
**Status:** ~~accepted · do not re-litigate~~ → **CLOSED (2026-07-21): the 136 are self-hosted and shown.**

> **CLOSED (2026-07-21).** Done. `scripts/fetch-wargov-thumbs.mjs` headed-fetched all 136 past Akamai (a
> **headed** msedge gets `200`; headless/curl get `403`), `scripts/resize-wargov-thumbs.py` resized each to a
> ≤50 KB webp committed under `git/thumbnails/wargov/<gislink>.webp` (2.7 MB total), and `build-uap-data.mjs`
> wires each onto its record's primary (doc/image) media entry as the **Tier-1 accurate** thumbnail (D-043).
> The war.gov document/image cards now show their actual declassified scan; verified on the WGV-0163 Sandia
> card. To refresh: re-run the fetch (headed) → `build-uap-data.mjs` → push → deploy. The `REMOTE_THUMBS`
> era is over. The revisit reasoning that got us here is kept below.

> **Revisit (2026-07-21).** Both premises this rested on have changed, so the "do not re-litigate" is lifted.
> **(1) The storage objection is void.** "Self-hosting collides with never-commit-media" was wrong: SOURCES.md
> Standing Policy 1 always permitted committing **≤50 KB thumbnails** (they are metadata, not bulk media), and
> D-043 built exactly the location (`git/thumbnails/`) and the resize pipeline (Pillow). No bucket/CDN needed.
> **(2) The acquisition objection is solvable on this machine.** war.gov's Akamai edge does **headless/bot
> detection**, not a blanket block — measured 2026-07-21: curl and *headless* msedge get `403`, but a **headed**
> msedge (real window) gets `200 image/jpeg`, both by direct navigation and by a session-primed subresource
> fetch after loading `war.gov/ufo/`. So the 136 can be fetched with a headed Playwright run on a machine with a
> display, resized to ≤50 KB webp, committed under `git/thumbnails/wargov/<gislink>.webp`, and shown as the
> **Tier-1 accurate** thumbnail on the war.gov document/image cards (which are the ones still on the placeholder
> after D-043 — their video/audio siblings already get DVIDS posters). This is the same shape as the D-043
> DVIDS/NARA/LAC work, minus the hotlink (these are committed, since Akamai won't serve a browser-less client).
> **What remains is not a decision — it's the headed-fetch batch itself** (pops a browser window on the operator's
> machine). Do that and D-006 closes; the `REMOTE_THUMBS` flag flips.

**Context.** 136 of 222 war.gov records carry a `modal_image` thumbnail URL. Showing them would be nice.

**What was tried, and what happened.**
1. Direct cross-site `<img>` → war.gov's Akamai edge returns an HTML **403**; the browser then blocks it
   outright (`ERR_BLOCKED_BY_ORB`).
2. Netlify rewrite proxy (`/wg-thumb/* → war.gov`) → **403**: Akamai blocks datacenter IPs.
3. Direct server-side fetch → works *briefly*, then the **IP is blocked** after a short burst — eventually even
   the PDF `source_url` started 403ing.

**Decision.** Keep the thumbnail URLs in the data as **provenance**; render a **format icon** on every card.
`REMOTE_THUMBS` (dashboard-era flag) documents the switch.

**The only real fix** is self-hosting the 136 images — a storage decision that collides with the standing
"never commit media" rule. Needs a bucket/CDN, not another proxy attempt.

**Note:** links *to* war.gov still work fine — those are top-level navigations from a real browser, which
Akamai serves normally. Only subresource/automated fetches are blocked.

---

## D-007 — The normalized schema lives in the CARDS, not a separate page
**Status:** accepted · supersedes an earlier misread · 2026-07-13

**Context.** `NORMALIZED_DASHBOARD_SPEC.md` was first implemented as a standalone `/records` table page.

**Decision.** That was a misread of the requirement. The spec's job is to **standardize the wiki card bodies**
across all five sources — one dense template, same fields in the same order, so a reader learns the layout once
and can then scan a war.gov document, a GEIPAN case and a Hatch entry with equal fluency. The standalone page
was removed; `normalizeRow()` + `cardBody()` in `parent-message-handler.tid` are the implementation.

**Consequence.** Sources may differ *only* in which fields they can fill, and in their provenance footer.
Adding a source must not add a layout.

---

## D-008 — `gislink` ids are append-only
**Status:** accepted · load-bearing · 2026-07-12

**Decision.** Ids are frozen in `dataSets/uap/crosswalk/*.json` (source id → gislink) and never renumbered.
Every build reports `newMints`.

**Why.** `gislink` is a public identifier: it is in deep links, share URLs, and the chat's answers. Renumbering
silently breaks all of them. `newMints > 0` when you did not add records means a source id shifted — treat it
as an incident, not a build detail.

---

## D-009 — GEIPAN is indexed, never republished
**Status:** ~~accepted~~ **SUPERSEDED by D-030 (2026-07-17)** · legal · 2026-06

> **Superseded.** The owner reversed this posture on 2026-07-17: GEIPAN case text is now reproduced in full as
> CNES's *attributed* content under non-commercial fair-use + notice-and-takedown (D-030; COMPLIANCE.md §0.5).
> The facts-only rule below is historical — kept for the record.

**Decision (historical).** Bare facts + our own gloss + a deep link + the CNES notice verbatim. The narrative
columns from the export are **never** published.

**Why (historical).** Our right to use GEIPAN at all rests on the French educational-use exception
(*"copie privée ou à visée éducative"*). Widening what a GEIPAN card shows is not a UI change — it reopens the
licensing question.

---

## D-010 — Sea records shade a basin instead of trusting a point
**Status:** accepted · 2026-07-13

**Decision.** A sea record's honest location is a **named body of water**, resolved by point-in-polygon against
Natural Earth's marine polygons; selecting it **shades that basin** on the globe.

**Why.** The source says "Mediterranean Sea", and the build stores a centroid so it can be pinned. Shading the
basin shows the *coarse truth* rather than letting the centroid imply a precise position — the same honesty
principle as D-002, expressed cartographically.

---

## D-011 — The chat must not answer from memory
**Status:** accepted · 2026-07-13

**Decision.** ARCHIVIST answers only from tool calls against the live DB, and when its tool rounds run out it
is forced to answer with `tool_choice:none` rather than emitting nothing.

**Why (the actual bug).** The original tools could not express "GEIPAN class D" — there was no `class_code`
filter — so the model free-text-searched for "class D" forever, exhausted its rounds, and returned a dead-end
message. **When the chat is dumb, suspect the tool schema before the model.** A tool that cannot express the
question guarantees a bad answer.

---

## D-012 — The whole working tree is versioned; `git/` is the publish directory
**Status:** accepted · 2026-07-13 (resolved same day it was raised)

**Context.** The Git repo used to contain **only `git/`** — the deploy artifact. `wiki-folder/`, `scripts/`,
`dataSets/`, `docs/` and `supabase/` were Nextcloud-synced and unversioned. The *built* wiki was in Git but its
*source tiddlers* were not, so **a collaborator could not change a card.**

**Decision.** The repo root moved up one level: the whole working tree is now versioned, and `git/` is simply
the directory Netlify publishes (the deploy CLI runs from `git/`, whose `netlify.toml` says `publish = "."`).
Git detected the moves as renames, so history is intact.

**Excluded on purpose:** `dataSets/sources/pursue-ufo-files/` and `uap-disclosure-archive/` are **other people's
repos** that we clone locally as build inputs. Vendoring them would commit a broken gitlink. Cloning them is a
RUNBOOK step. Raw media stays out (`.gitignore`) — builders read it locally and emit small JSON into `git/data/`.

**Consequence.** A collaborator can now clone the repo and change a card, a build script, or the chat agent.

---

## D-013 — The deploy is authoritative; a manifest prunes Netlify's sticky workspace
**Status:** accepted · 2026-07-13

**Context.** Deleting a file did not unpublish it. `dashboard.html`, `dashboard.js` and two fcATLAS-era icons
kept serving **200** for days after deletion, across several clean deploys — so the site was still serving old
branding we believed we had purged.

**Root cause (measured, not guessed).** A diagnostic build that published its own `find` listing showed the
build workspace is `/opt/build/repo`, it **persists between deploys**, and our upload is unpacked *on top of
it* — 164 leftover files were sitting there, including a stale `.git` from before the repo was restructured.
Netlify does not publish dot-directories, so `.git` was not exposed (verified: `/.git/config` → 404), but every
non-dot leftover was live.

**First attempt (wrong).** Forced redirects (`/dashboard.html / 301!`). That hides two of the four files and
fixes nothing — the stale bytes are still in the deploy, and the next deletion silently repeats the bug.

**Decision.** Make the deploy authoritative. `scripts/deploy.mjs` writes `git/netlify-manifest.txt` (exactly the
files we intend to publish) immediately before the upload; `git/netlify-prune.mjs` runs as the build command and
deletes anything in the workspace that is not in the manifest. Neither file is published.

**Fail-safe, deliberately.** A missing, truncated (<20 entries), or implausible (more extras than wanted)
manifest **fails the build**. We would rather ship nothing than ship the wrong thing. If you deploy without
`scripts/deploy.mjs`, the build stops and tells you.

**The manifest cuts both ways — and that is closed too.** A *stale* manifest is dangerous in the opposite
direction: a file you just ADDED would not be listed, so the build would prune your new file out of the deploy.
Silently. So the `Stop` hook (`.claude/hooks/manifest-guard.mjs`) blocks any session that leaves `git/` out of
sync with the manifest, naming the files that would have been deleted. Self-resolving: run `scripts/deploy.mjs`.

**Consequence.** `git/` on disk == what is live. Deletions take effect, additions survive, and neither depends
on anyone remembering a step.

---

## D-014 — Blue Book cards deep-link their own NARA case file; unmatched cases fall back honestly
**Status:** accepted · 2026-07-14

**Context.** All 553 Blue Book cards shared one `source_url` — the NICAP unknowns index page — and a
generic archives.gov topic link that never reached the DB. The actual primary records exist: NARA digitized
the sanitized Project Blue Book case files (series NAID 597821) per incident, and its own bulk S3 drop ships
a series-level catalog export embedding all 10,622 file units with "«Place», «Month Year»" titles and
month-granularity coverage dates. No API key, no scraping: one anonymous S3 GET (plus one comma repair —
NARA's export generator omits a comma between two array elements; the fetch script repairs mechanically and
aborts on anything unexpected).

**Decision.** The source of record for the layer is the NARA case file. `scripts/bluebook/fetch-catalog-naids.mjs`
ingests the catalog export; `scripts/bluebook/build-naid-crosswalk.mjs` matches our records by normalized
place + month (tiers: exact place-month, typo-tolerant fuzzy at edit distance ≤2 within the same state+month,
city+month ignoring the state/country segment). Matches land in the frozen append-only
`dataSets/uap/crosswalk/blue-book-naid.json`; `source_url` becomes `catalog.archives.gov/id/<naId>`;
the NICAP link moves to `index_url` (index/geocoding credit).

**What is deliberately NOT matched.** Titles carry no day. Several sightings can share a city and month, some
titles are illegible microfilm, and the digitized set (10,622) is smaller than the program (12,618) — so an
adjacent-month or same-place hit is a guess, and we do not guess (per the coordinates precedent, D-002 class).
Result: 313 case-linked, 240 series-linked with an on-card note. The 38 single-candidate near-misses are listed
in `dataSets/uap/bluebook-nara/crosswalk-ambiguities.md`; a human who opens the scan and confirms it can accept
one via `naid-overrides.json` (tier `manual`, note required). Phase 2 — OCR of the per-case record cards — will
provide day-level keys and dispositions, close most of the 240, and enable the official-701 rebuild.

**Consequence.** A Blue Book card is one click from the digitized government file about that exact incident;
the incident-number hypothesis was tested and rejected (0/4 agreement on already-matched cases), so nobody
re-tries it without new evidence; and the unmatched tail is visible work, not silent debt.

## D-015 — Sighting intake is a directory group, not a button
**Status:** accepted · 2026-07-15

**Context.** After the in-house report pipeline was torn down (2026-07-14), the standalone
"Report a Sighting ↗" pill linked every region card straight to NUFORC's form. That put one external
organization in the UI chrome as if it were part of the product, and hid every other intake channel
(MUFON and its chapters, the national reporting bodies abroad) three levels deep under Research Networks.

**Decision.** The pill is gone. Reporting lives in the Get Involved directory as its own group,
**Civilian Reporting** (`type: reporting-center` in `uap_communities.csv`), listed first because it is the
action a visitor most likely wants. Membership test: the organization's primary public-facing function is
*receiving citizen sighting reports or maintaining a public sightings database* — NUFORC, MUFON + its four
state chapters + MUFON Canada, Enigma Labs, Ufology Research (Canadian UFO Survey), PSICAN, Aerial Phenomena
Investigations, BUFORA, GEP, UFO-Sverige, SUFOI, UFO Meldpunt Nederland, AUFORN, UfoRSA (18 rows).
Government intake offices (GEIPAN, CEFAA, …) stay under Government Programs — who runs the desk matters
more than the desk itself. VegaVault still collects nothing (the torn-down pipeline stays torn down).

**Consequence.** No single org is privileged in the chrome; a visitor in Germany or Australia finds their
national reporting body, not just NUFORC; and reclassifying an org is a one-cell CSV edit + rebuild, not UI work.

---

## D-016 — GEIPAN runs live at POC scale; one-word category tokens are facts; no access gating
**Status:** accepted (owner decisions 2026-07-15) · **partially superseded by D-030 (2026-07-17):** the
facts-only limit in point 2 / the Consequence is lifted — GEIPAN cards now show the full case text as CNES's
attributed content under fair-use + takedown. The live-at-POC, tokens-are-facts, and no-access-gating decisions stand.

**Context.** Migration 004 hid GEIPAN from every list/aggregate surface pending the CNES permission
email. The owner's posture handoffs (CONDITIONAL_SOURCES_HANDOFF "Project stage & rights posture",
DATA_SOURCES_HANDOFF §B) withdraw that hide: the project is a pre-launch, non-commercial,
OSC-funded proof-of-concept (~2 users), and at that scale the facts-only index runs live while the
CNES courtesy/permission email remains a HARD GATE before public launch or promotion.

**Decisions.**
1. **Un-hide applied** (migration 006): `visible_uap_records` loses its `WHERE source <> 'geipan'`;
   GEI layer restored in `UAP_LAYERS` (African-Violet `#CC99CC`); `'geipan'` back in the pills
   `SOURCE_ORDER`; chat SYSTEM/enums list three public sources. World visible total 775 → 4,143.
2. **One-word category tokens render.** Earlier session docs said GEIPAN's `phenomenon`/`caseType`
   must never render verbatim; the owner never made that rule and overrules it: a one-word category
   value is a non-copyrightable fact. The card keeps its Phenomenon row. What stays forbidden is
   GEIPAN's narrative/analysis prose (D-009 unchanged: the narrative columns never leave the build
   script). DATA_SOURCES_HANDOFF §B and COMPLIANCE.md §2 amended to match.
3. **No POC access-gating.** COMPLIANCE/handoff floated auth/noindex/unlisted to strengthen the
   private-copying framing; the owner declines — the site stays public and indexable at POC scale.
   This is a recorded risk-tolerance stance, not a licensing determination.

**Consequence.** France lights up (3,368 cases, 3,243 with département codes) with zero reseeding —
the rows never left the DB. Every GEI card still deep-links its CNES case page, carries the verbatim
CNES notice, and shows only facts plus our own gloss.

---

## D-017 — Three national-archive sources: Canada mirrored-then-ingested, Italy curated, UK metadata-first
**Status:** accepted · 2026-07-15

**Context.** CONDITIONAL_SOURCES_HANDOFF activated the next-wave ingests. Live verification
(2026-07-15) corrected it in places: LAC's records carry NO per-item rights flag; the IA "CanadaUFO"
item is an unstructured FOIA PDF dump, not a DB mirror; TNA's Discovery API needs no auth and its
metadata is OGL v3.0 while its page images are excluded from free reuse; the AM archive spans
1972–2026 (not "140 cases 2001–2019"). Chile (no grading scheme exists; ~116 roundup posts),
Brazil (F5 bot-wall + CAPTCHA on SIAN; OvniBrasil.org unlicensed), and Zenodo (Blue Book-era
double-count risk) were deferred with reasons recorded in SOURCES.md.

**Decisions.**
1. **Canada (`canada-lac`, CAN-#####): bytes before ingest.** The frozen DB was defensively
   mirrored first (5,493 item pages; committed preservation manifest; 2 s pace, honest UA,
   AI-branded-bot rules respected). Rights are DATE-BASED per record: ≤1975 = Crown copyright
   expired (public domain by age); later = Crown ©, bare facts + our own gloss. `sourceUrl` is the
   archived item page while it lives; `indexUrl` is the new-platform MIKAN search as the durable
   fallback (one builder edit flips them when the old host dies).
2. **Italy (`italy-am`, ITA-####): the AM's own published archive is the selection.** Every entry
   the Air Force published as unidentified (1972–2026), curated from its PDFs into a committed,
   reviewable curated-cases.json with our own English glosses. Known gap recorded: the 1972–1990
   volume's text layer dies mid-1985 (image-only pages -> phase-2 OCR).
3. **UK (`uk-tna`, UK-####): metadata-first, marquee-pinned.** 452 OPEN Discovery catalogue records
   ship card-only (a covering-date range cannot honestly pin); 205 closed/retained records are
   excluded so every link resolves. Four marquee cases (Rendlesham, Lakenheath–Bentwaters, Berwyn,
   Cosford) are ordinary UK-#### records WITH pins, each deep-linking the verified open file whose
   covering dates hold its documents. OGL attribution sentence rides on every card.
4. **Geocoding: cached Nominatim** (new `scripts/lib/nominatim-geocode.mjs`) — 1 req/s, identified
   UA, committed cache including negative results; unresolved places are honest card-only records.
   "Geocoding © OpenStreetMap contributors" credited on cards and in the credits panel.

**Consequence.** The atlas covers four countries' national archives; the dying Canadian interface
survives locally regardless of LAC's decommission schedule; and every new record obeys the standing
invariants (append-only ids, facts + own gloss, resolving deep links, never-invented coordinates).

---

## D-018 — Record scope: unexplained + insufficient-data only; GEIPAN cut to C+D (3,368 → 1,120)
**Status:** accepted · 2026-07-15 (`RECORD_SCOPE_FILTER_SPEC.md`)

**Context.** The atlas's identity is unresolved records, but GEIPAN was ingested whole — including
2,248 cases GEIPAN itself classifies as identified (A, 942) or probably identified (B, 1,306).
Carrying a foreign agency's *solved* cases adds nothing to the product and maximizes the one risk
that governs GEIPAN: EU sui-generis database-right exposure scales with how much of the catalog we
extract.

**Decisions.**
1. **Standing scope rule** (SOURCES.md Standing policy 8): show only records whose disposition is
   *unexplained/unidentified* or *insufficient data*; exclude *identified / explained /
   probably-identified*. Sources with no disposition classification (war.gov, UK TNA, Canada LAC,
   Brazil Fundo OVNI — disclosure/archival records) are kept in full: nothing to adjudicate.
   Chile SEFAA inherits C+D-only for its future build.
2. **GEIPAN → C+D only**: `build-geipan-data.mjs` emits classes C (1,014) + D (106) = 1,120;
   A/B are dropped from `uap-geipan.json`, `uap-geipan.geojson`, and Supabase (migration 007
   deleted the 2,248 rows). Retained ids verified byte-identical to pre-change; `newMints` 0.
3. **A/B ids retired, not recycled.** The crosswalk keeps all 3,368 entries — the minting loop
   still covers A/B rows — so a case GEIPAN later *reclassifies* to C/D resurfaces under its
   original `GEI-####`. Deep links to dropped A/B ids 404 by design (deliberate removal).
4. **Blue Book unaffected but bound.** Its 553 are already unknowns-only; the phase-2 official-701
   selection (D-014) is itself a disposition filter and stays consistent with this rule. Italy
   (published-as-unidentified) and UK/war.gov (no dispositions) already comply.

**Consequence.** GEIPAN extraction drops to ~33% of the catalog — a material reduction of the
database-right "substantial part" exposure (recorded in COMPLIANCE.md §2/§4/§6). World visible
total 4,143 → 1,895 (war-gov 222 + blue-book 553 + geipan 1,120); FR total 1,120. Every future
classified source inherits the scope rule at ingest time instead of relitigating it.

---

## D-019 — The regions table mirrors regions.json exactly; DB rows for record-less regions are pruned
**Status:** accepted · 2026-07-15 (migrations 008 + 009)

**Context.** Two leftovers surfaced during D-018: Italy (459) and UK (456) existed only in `git/data`
(never seeded — cards/chat/dashboard empty for them), and the `regions` table carried 122 rows for
countries whose only records were Hatch (deleted in migration 004; `seed_regions` upserts and never
deletes, so they lingered while `regions.json` rebuilds dropped them).

**Decisions.**
1. **Italy/UK seeded** via the standard grant→seed→revoke ritual (migration record 008). No frontend
   work — chat enum, card templates, and pill orders already carried both sources; the gap was data.
2. **`regions` mirrors `regions.json`** — the same files-↔-DB invariant records already follow. The
   122 stale rows were deleted (migration record 009) after verifying zero `uap_records` references.
   GEO-XX deep links to pruned regions 404 by design (the D-018 deliberate-removal stance); a region
   is re-minted automatically the moment a source gives it records, because `build-regions` only emits
   regions with records and the seed re-adds whatever the file holds.

**Consequence.** `uap_records` = 2,810 across five sources; region-picker counts (static file) and
dashboard counts (live view) tell the same story for the first time since Hatch was dropped. Anyone
tempted to "restore" the missing GEO-TZ-style rows should instead give those regions records.

---

## D-020 — Record/institution cards parse with `\rules only html entity`; placeholder tiles stand in for unavailable previews
**Status:** accepted · 2026-07-15

**Context.** Two related judgement calls from the pseudo-thumbnail session.

(1) Card bodies are HTML strings stored as `text/vnd.tiddlywiki` tiddlers, so TiddlyWiki's inline
wikitext rules ran *inside* the esc()'d markup. esc() covers HTML (`& < > "`) but not wikitext
(`'' // ,, ~~ ^^ [[…]] {{…}}`): two live Blue Book cards (BB-00417, BB-00521) had summaries with
`,,` that opened an unclosed `<sub>` and swallowed the rest of the card, and `{{…}}` in any future
OCR'd `body_long` would have *transcluded arbitrary wiki content into a block labeled "Source text"*
— a provenance violation, not just a rendering bug.

(2) Every card now shows placeholder tiles for its source documents. Real previews are impossible
(war.gov blocks hotlinking, D-006; NARA/TNA/GEIPAN/AM serve no thumbnails), so the tiles are honest
stand-ins: stylized SVG art by file *kind* (document/report/video/photo), never content.

**Decisions.**
1. `cardBody()` output starts with the pragma **`\rules only html entity`** — HTML elements and
   character entities keep parsing; every other wikitext rule is off. Region cards build a different
   body that *intentionally* uses wikitext headings/italics and keep default rules. Do not "simplify"
   the two paths into one.
2. TW attribute values are **raw** (`parseStringLiteral` never decodes entities). URLs in `href`
   go through `escUrlAttr()` (only `"` → `%22`) — using esc() there would corrupt `&`-bearing URLs
   into literal `&amp;`. Tooltip prose (title attrs) is written unescaped-entity-free for the same
   reason. If you add an attribute that carries data, think in TW-raw terms, not HTML terms.
3. Tile art kind maps from the file's nature (war.gov `media[].type`; Blue Book/GEIPAN → report;
   PDFs/catalogue pages → document). `audio`/`radar` SVGs exist unused, reserved for future sources.
   Aspect variant = gislink hash + tile index — deterministic (cards are session-cached tiddlers;
   `Math.random()` would make reopened cards disagree with themselves).
   *Amended 2026-07-16 (Troy):* **institution cards carry NO tile** — their link is an organization's
   website, not a source record; tiles exist to indicate what kinds of records are behind a card, and
   document art on a homepage link misstated that. The original "Official site" tile is removed, and
   `fileTiles()` returns early for institutions so the record-only fallback can't re-add one.
   Canada (canada-lac) got its explicit branch the same day: document art, "Document (LAC)", linking
   the archived item page that carries the digitized scan.
4. Disclosure that the art is illustrative rides in the caption ("what it opens") + tooltip ("tile
   art is an illustrative placeholder, not a preview"). Accepted risk: the art imitates scan/FLIR
   aesthetics and a skimming reader could mistake it for a real preview; if that surfaces, add a
   visible marker rather than removing the tiles.

**Consequence.** Summaries/body text render byte-faithful to the source (the `,,` cards healed);
the first archive URL with a query string will work instead of silently mangling; every record card
gains at least one document tile without a single external image request (36 same-origin SVGs,
~150 KB total, lazy-loaded).

---

## D-021 — Canada's record grain is the sighting event; full-text card bodies are DB-tier (Phase A)
**Status:** accepted · 2026-07-15

**Context.** Two findings from landing the Canada layer and CARD_BODY_FULLTEXT_SPEC Phase A:
(1) LAC's `isn_id_nbr` and MIKAN numbers are file/collection identifiers (77 and 6 uniques across
5,493 item pages) — neither identifies a sighting; each item page carries its own sighting date and
location. (2) Full-text bodies are large (the biggest war.gov document text is a 116-page OCR), and
the `git/data` blobs have a ~3 MB ceiling that Canada alone would breach.

**Decisions.**
1. **Canada records = sighting events**: item pages grouped by (sighting date | place | province);
   the deterministic group key is the append-only crosswalk id. 2,357 records (1,910 pinned via
   cached Nominatim, 447 honest card-only; 1,511 public-domain by age at the ≤1975 Crown line);
   571 undated pages are preserved in the mirror and counted in `_meta.pagesUnassigned`, not
   recordized — phase-2 OCR may recover dates. A tolerant date parser (month names, two-digit
   years, ranges → first day, obvious typos) recovered 193 of 227 messy hand-typed dates; the rest
   are never guessed. The LAC file citation (Record No.) rides in `case_number`; MIKAN drives only
   the new-platform `index_url` fallback.
2. **`body_long` lives in the DB only** (with `body_long_source` = 'source-text-pd' |
   'source-text-ogl' | 'vegavault-generated', and `body_long_as_of`). Cards fetch per-gislink, so
   size is irrelevant there; the `git/data` blobs stay pin/fact-tier. This bounds the files↔DB
   invariant: pins, dates, links and licenses must agree everywhere; long-form body text is
   card-tier content that exists only where cards read (Supabase), updated via the
   `update_card_bodies(jsonb)` RPC under the standard grant→push→revoke window (migration 008).
3. **Track-1 shipped**: war-gov bodies are the source's actual PD text — the full vault document
   text where the `source_urls` join hits (139/222), the AARO assessment otherwise; uk-tna bodies
   are the OGL catalogue descriptions verbatim with the mandatory OGL attribution sentence.
   Track-2 (generated bodies for GEIPAN/Italy/Canada-post-1975) is later phases, per the spec's
   no-verbatim/no-fabrication guardrails.

**Consequence.** Canada's 2,357 cards deep-link the archived LAC item pages while they live (the
MIKAN fallback survives the decommission); 674 cards already read as documents rather than stubs;
and the body pipeline has a single, revocable write path.

---

## D-022 — Source naming "Country | Agency"; Blue Book + war.gov present as ONE US source; provenance moves to the source pill
**Status:** accepted · 2026-07-16 (Troy's punch list)

**Context.** Source labels had drifted per surface ('war.gov / PURSUE', 'Blue Book unknowns',
'GEIPAN / CNES', …) and Blue Book/war.gov read as two sources when both are US Department of War
records. Cards also carried three layers of source chrome (grid Source row, provenance footer,
GEIPAN notice paragraph) that Troy wants consolidated.

**Decisions.**
1. **Display names are "Country | Agency"** everywhere a source is named: United States |
   Department of War (war-gov AND blue-book) · France | Centre National d'Études Spatiales ·
   Canada | Library and Archives Canada · Italy | Aeronautica Militare · United Kingdom | Ministry
   of Defence. One map in `vega-dashboard.tid` (`SOURCE_LABELS`, shared via `window.vvDash`), one
   in the handler (`SOURCE_META`).
2. **The US consolidation is display/navigation-level ONLY.** `source` keys, gislink prefixes,
   crosswalks, per-collection provenance prose, globe pin colors, and the chat's tool enums are
   unchanged. Sources pill: one US pill, count summed, dropdown via PostgREST
   `source=in.(war-gov,blue-book)`. Catalog dashboard: "By source" renamed **"By country"**, US
   collections summed display-side (`mergedByCountry`). Region cards drop the tab (a country's own
   card showing one bar of itself said nothing).
3. **Record cards carry two tag pills** (injected by region-pills from tiddler fields set at
   materialize time): the **incident region** (label from the regions table via `placeName`;
   click navigates to `GEO-<US/FR subregion or country>`) and the **source** (opens `source_url`;
   its tooltip carries the FULL provenance prose — and on GEIPAN cards the mandatory CNES notice,
   EN + FR verbatim). The grid's Source row, the provenance footer, the GEIPAN CTA, and the visible
   notice paragraph are all retired from record cards; institutions (no pills, no tiles) keep the
   Source row + footer. Site Terms carry the standing legal text (COMPLIANCE.md §5 updated).
4. The chat-agent system prompt still describes six collections — accurate, since the DB is
   unchanged; aligning its display phrasing is deferred (server redeploy).

**Consequence.** A reader sees one vocabulary everywhere: pills, dashboard bars, card pills.
Anyone tempted to "merge blue-book into war-gov" at the data layer should re-read decision 2 —
the collections stay separate on purpose (different archives, different provenance, different
deep-link shapes).

---

## D-023 — Pin-caveat notes retired; location honesty lives in the Location row
**Status:** accepted · 2026-07-16 (Troy's punch list)

**Context.** Cards carried italic note paragraphs ("Pin sits at a region-level centroid…",
"No ground pin — draws its mission orbit…", the Blue Book series-fallback note). Troy: remove them
all — the cards should be dense, not apologetic.

**Decision.** `pinNote()` and both `vv-card-note` emissions are deleted (CSS too). The honesty
duty of invariant 1 ("no location → no pin → the card says why") is now discharged by the
**Location row itself**: it still reads "Earth orbit" / "Lunar" / "U.S. Central Command (AOR)" /
a place name, and alias locations keep the `?` hint tooltip with the alias note. The Blue Book
series-fallback disclosure survives in the source pill's provenance tooltip ("Digitized case files
live in … NAID 597821") and the tile caption ("Blue Book series (NARA)"). `geo_precision` stays in
the data and on tiddler fields — only the prose paragraph is gone. Do not resurrect the notes;
if a surface needs the caveat again, put it in a tooltip.

---

## D-024 — Institutions are business listings; Google Places enrichment is build-time, cached, and precision-gated
**Status:** accepted · load-bearing gate · 2026-07-16

**Context.** Institution cards showed a generic "Institutions" source row + a provenance footer. Troy
wanted them to read like real business listings — the org's own website as the source, plus address /
phone / hours where the org is a real place — the way fcATLAS enriches agencies from Google Places.

**Decisions.**
1. **Card shape.** Institution cards lead with a **Website** row (host + favicon, links the org site),
   then **Address** (→ Google Maps) and **Phone** rows when enrichment has them. No "Institutions" source
   row, no provenance footer (records and institutions now diverge on purpose — see D-022). Invariant 5
   ("cards identical across sources") holds *within* the record family; institutions are the deliberate
   exception, because they are organisations, not sighting reports.
2. **Enrichment is BUILD-TIME, cached, keyed by gislink** (fcATLAS `fetch-entity-places` pattern):
   `fetch-institution-places.mjs` calls Places API (New) `places:searchText` once per institution
   (name + country, locationBias from the hand-authored HQ coord), caches every response — hits AND
   `notFound` — under `scripts/cache/google-places/` (committed; re-runs free). Cards read the flattened
   result from Supabase; Google is never hit at runtime.
3. **The gate is the whole point.** Places fuzzy-matches historical UAP *programs/panels* (not physical
   places) to unrelated namesake businesses — "Project Blue Book" → *Bluebook EHR*, "Robertson Panel" →
   *Robertson Electric*, "AATIP" → *USAPAT*. A wrong phone/address on a provenance-first card is a false
   claim. `gate-institution-places.mjs` re-derives the enrichment from cache and accepts a match **only
   when it is BOTH near the hand-authored HQ coordinate AND name-similar** (prefix-aware token overlap),
   plus a small hand blocklist for near-coordinate namesakes. **37 of 145 accepted** — universities, named
   radio observatories, SETI orgs, GEIPAN, LAC, Planetary Society; the rest keep their curated card.
   **Prefer under-enriching (a missing address, harmless) to over-enriching (a wrong one, a false claim).
   Do not loosen the gate.**
4. **Schema on the DB, recorded in the repo.** `institutions` gained `address/phone/maps_url/place_id/
   business_status`; `seed_institutions(jsonb)` was re-created with them (applied via the Supabase MCP;
   `supabase/migrations/010_institution_places.sql` is the record). Grants stay revoked (grant→seed→revoke).

**Consequence.** ~$5 per full cold run (Enterprise SKU, phone+website); re-runs are free from cache.
Refresh a stale place by deleting its cache file. The build merges gracefully when the enrichment file is
absent (all-null columns), so a checkout without the cache still builds.

---

## D-025 — Elected officials + international leaders come from authoritative datasets; every card URL gets a favicon
**Status:** accepted · 2026-07-16

**Context.** Get Involved should surface who represents a region, and cards with an external URL felt
anonymous.

**Decisions.**
1. **US officials** — trimmed from the sibling fcATLAS elected-officials dataset
   (`import-elected-officials.mjs`): national executive + congressional leadership + per-state federal
   delegations + governors. County/legislature detail dropped (VegaVault has no county cards).
2. **International officials** — **Wikidata (CC0)**, not a scrape: `build-officials-intl.mjs` SPARQL-queries
   head of state (P35) + head of government (P6) for the 20 `regions.json` countries. Each country's entry
   is followed by a **curated "find your representatives" roster link** — the national legislature's member
   directory (the international analogue of the US roster links). Wikidata is authoritative and
   self-correcting, and every entry links out for verification; regenerate deliberately (leaders change).
3. **Get Involved is one accordion on every region card** (was a flat dropdown on country/state) — one child
   per community group, region-scoped and sectioned by reach. Elected Officials rides as a child on region
   cards only (US dataset on US cards; Wikidata + roster on other countries) — **never on the Catalogue.**
4. **Favicons everywhere a card has a URL** — DuckDuckGo icon service (`icons.duckduckgo.com/ip3/<host>.ico`),
   no key, `referrerpolicy="no-referrer"`, hidden on error. Institution Website/Address rows, the record
   source pill, and every link-out dropdown row.

**Consequence.** No runtime dependency on Google/political APIs. The one gotcha: a source PILL points at the
source's **canonical landing page**, not the individual asset — war-gov `source_url` is often a DVIDS video
or a raw PDF (those belong on the file tiles), so the war-gov source pill is overridden to the DoW PURSUE
page `https://www.war.gov/UFO/` in `normalizeRow` (`CANONICAL_SOURCE`). Other sources' `source_url` already
is the record's catalogue entry.

## D-026 - The ambient world is the baseline globe; boot runs an attract mode
**Status:** accepted · 2026-07-16

**Context.** "No poly fills or outlines are loading" - the world/boot view hid every region layer BY DESIGN
(the old GEO-WORLD branch), and the sibling styling that did paint after drilling into a country
(fill α0.10, hairline α0.35 outlines) read as nothing over the dark basemap. Runtime CDP diagnosis showed
the region engine itself healthy (286 outlines, fills painting).

**Decisions.**
1. **Country outlines are always on.** `vvShowAmbientWorld()` paints the WORLD layer all-sibling and shows
   it at boot, on GEO-WORLD, and on GEO-OW-*; navigating into a country focuses it as before. Contrast
   bumped (sibling fill α0.16, outlines α0.55 at 1.4px) - verified legible by screenshot.
2. **Boot attract mode.** Until the user touches the globe or navigates anywhere real, the camera pans
   slowly (2°/s) and the offworld orbit tracks from `offworld.json` render with their satellites animating
   along them at 60× (`VVSpace.showAmbientOrbits`). Institutions are the boot marker layer - all 132
   visible, labels gated to regional zoom (DistanceDisplayCondition under ~2,000 km). One touch or one
   `flyToGislink` (GEO-WORLD/CONUS exempt - the boot Catalog card routes through it) cancels both,
   permanently for the session.
3. The per-feature outline builder is try/catch-hardened so one malformed hierarchy can never null the
   whole layer again.

## D-027 - Marker icons and motion encode location precision (Lucide billboards)
**Status:** accepted · 2026-07-16

**Context.** Every record was an identical colored dot regardless of whether its position was a real fix
or a country centroid - the map asserted precision the data doesn't have (D-001/D-002 honesty).

**Decisions.**
1. **Icon = precision bucket.** Inline Lucide SVG billboards (data-URIs, stroke white tinted by the
   existing per-source/per-domain hue; no fetched files, nothing for the deploy manifest):
   `locate-fixed` for geoPrecision exact|city (city is the dominant class - 3,871 records - and no city
   polygons exist, so it counts as point-grade); `locate-off` **with baked glow** for region|country
   centroids; `satellite` for orbital records (the point tracking the orbit line); `crosshair` for lunar;
   institutions by type - `landmark` (gov|governance), `satellite-dish` (seti), `telescope` with a custom
   dome base (observatory), `university` (academic|research|civilian).
2. **Centroid records light their region.** While a region|country-precision record's card is open, the
   polygon it refers to paints solo (green α0.22, siblings invisible) via `vvShowRecordRegion` -
   regionCode → US/FR sublayer, isoCountry → WORLD layer, neither → icon only (the CENTCOM case). Cleared
   back to the ambient world when the selection moves on; `showRegionScene` repaints everything it
   touches, so GEO navigation needs no coordination.
3. **The selected pin is alive.** `vvMarkerMotion`: exact|city records drift within ~280 m of their anchor
   (incommensurate sines, net-zero mean); region|country records WANDER INSIDE their polygon (bbox
   rejection-sampling against the committed boundaries, 8 s half-life easing). Motion mirrors the icon's
   honesty. One entity animates at a time; the wall clock freezes while the tab is hidden.

## D-028 - Dashboard: live count in the title bar; Governments/Decade; drill is WORLD-only
**Status:** accepted · 2026-07-16

**Context.** The KPI tiles ate a third of the Catalog card to say three numbers; "By source" (renamed
"By country" in D-022) and "By decade" were flat lists; "By domain" earned no clicks.

**Decisions.**
1. **The record count lives in the title bar** - "Catalog | 5,167 records found", injected by the
   dashboard script (which already holds the row) into the title h2; re-injected on every scan because TW
   refreshes drop foreign DOM. Region cards get the same ("Canada | 2,357 records found"); subregion cards
   also name their parent ("Alaska | United States"). KPI tiles deleted; the institutions count survives
   on the Applied Research pill.
2. **Tabs are Governments + Decade** (By domain removed). Government rows click through to their country
   card via the announce pattern (`SOURCE_ISO` map; label maps are derived so a rename can't break clicks).
3. **The decade drill-down is WORLD-only.** A decade row expands (accordion) into per-government GREEN
   bars for that decade - data straight from the already-cached per-country `vw_region_dashboard` rows, NO
   schema change. Drill sums undershoot the decade bar because unattributed records are world-only -
   expected, do not "fix" (never invent attribution). Region cards render plain decade bars under a
   "Records by decade" header with no tab chrome (a single tab is dead UI).
4. **Desktop split is map-first 40/60** (wiki/cesium; was 67/33), including board-close restores. Card
   chrome (fine perimeter outlines + hover glow) moved from amber to the Alidade-dark green family
   (#78C39A at α0.4) - amber stays for interactive accents. Brand is **"Vega Vault"** (two words) in all
   user-facing text; domains, hashtags, UA tokens, and `[VegaVault]` log prefixes (documented grep
   anchors) keep the one-word form.

## D-029 - Location-resolution wave: parse what the source states, fall back to the region, never invent
**Status:** accepted · 2026-07-16

**Context.** 1,102 non-offworld records had no pin; most carried a perfectly good location string the
pipeline never understood (D-002 forbids inventing coordinates - it says nothing against READING them).

**Decisions.**
1. **Canada** - 516 item pages carry the province inside `place` ("Fort Smith, NWT") with an empty
   province field; those were never even geocoded. `parseCanadaPlace` extracts the tail (alias table for
   NFLD/NWT/PEI/Ont/Sask… spellings) for GEOCODING AND DISPLAY ONLY - the grouping key stays raw
   (crosswalk identity frozen, `newMints: 0` gate). Typo corrections live in
   `dataSets/uap/geo/canada-place-aliases.json` (query aids; Nominatim supplies every coordinate).
   Unresolved-but-province-known records pin the PROVINCE's representative point at region precision.
2. **Blue Book** - raw ship/aircraft positions parse directly (`parsed-position`, 8 records); ~75 curated
   `gazetteer-supplement.json` entries resolve AFBs (Muroc→Edwards, Fairfield-Suisun→Travis…), foreign
   bases, OCR typos ("lllinois", "Witchita"), and directional offsets (anchor town at region precision);
   3 hand region centroids (Operation Mainbrace → North Sea) follow the file's documented pattern.
   "Denver, California [sic]" stays card-only - the source itself flags the contradiction.
   **Ride-along iso fix:** `forceCountry:'US'` had mislabeled every pinned foreign case as US; attribution
   is now PIP-first (pinless non-sea records keep the US default of a USAF domestic index). US dashboard
   counts shift accordingly. Case #682 "Marrowhode Lake" corrected to **Marrowbone Lake, Tennessee**
   (transcription error) and pinned.
3. **Italy** - compound AM place strings generate candidate queries (parentheticals dropped, dash/e
   splits, Fraz./Località/Monte prefixes stripped); still-unresolved records pin their PROVINCIA's
   representative point at region precision (the sigla→name table is a query aid only).
4. **uk-tna stays card-only BY DESIGN** - file-level records cannot honestly pin a sighting; the card now
   says so ("Ministry file covering multiple reports - no single incident location"). **war-gov's 48
   location-less records stay unpinned** with "Not stated in release" (the agency is US; the incident
   isn't necessarily - iso stays null). Region-precision pins now carry the D-001-promised Location-row
   hint ("Pin sits at a region-level centroid…").

---

## D-032 — English is the default card-body language; the original source text stays one toggle away
**Status:** accepted + shipped (owner decision 2026-07-17) · product · builds on D-030 ·
**amended by D-041 (2026-07-20):** the requirement to mark the English as a VegaVault derivative stands,
but it is no longer a paragraph in the panel — it rides the `EN` button's tooltip. The panel body carries
copyright/attribution only. See D-041.

**Context.** D-030 put each source's ACTUAL text on every card, so GEIPAN cards read French and Italy cards
read Italian (the attributed record). The owner wants the atlas readable in English by default. GEIPAN/CNES
publishes no English: the bulk export is French-only (no English columns) and the site's `/en/cas/…` pages 404
(the English site is a translated UI shell; case narratives are authored in French). So English must be a
VegaVault translation — but the original stays, to preserve the D-030 attributed-source posture.

**Decision.** English by default, original one click away.
- `body_long` keeps the original attributed text (unchanged, D-030). `body_long_en` holds the VegaVault English
  translation (null where the body is already English); `body_long_lang` is the original's language code.
- The Source-text panel shows `body_long_en` by default, with a per-card language pill that swaps to the
  original, and a topbar EN/FR/IT selector that sets a global preference (localStorage). A translation is a
  marked derivative ("English translation by VegaVault; the original … text is available above"), not passed off
  as the source's words.
- 1,613 translations pushed (GEIPAN 1,120 FR, Italy 459 IT, ~34 French Canadian docs). Migration 013 adds the
  columns, re-creates the view, and extends `update_card_bodies` (re-locked per D-031). `translations.json` is
  gitignored/DB-only, like the reserved body packs.

**Not done (future):** Spanish/other target languages (the topbar lists only languages we hold content for —
EN + the originals FR/IT); a live machine-translation layer. The per-card toggle + EN default is the shipped scope.

## D-033 — Region cards list their records in-body (paginated table), at every level including the Catalogue
**Status:** accepted + shipped (owner decision 2026-07-17) · product

**Context.** Off-world cards (`GEO-OW-*`) list their records directly in the card body (`.vv-ow-list`); region
cards did not — the only way to browse a region's records was the Sources pill's floating dropdown (capped at
150, no sort, no pagination), and that per-source dropdown is hidden on the Catalogue (region-pills, 2026-07-16:
the By-country dashboard already carries the per-source story). No decision prohibited listing records on the
Catalogue. The owner wants "a little file system lookup on the card" — a record listing on region cards **at
all levels**.

**Decision.** Every region card (WORLD/Catalogue, country, subregion) renders an in-body **reports table**
beneath the stats dashboard: paginated, sortable, filterable, styled as typewritten file names.
- New RawMarkup component `$:/custom/region-reports-table` hydrates `<div class="vv-region-reports" data-geo>`
  mounts (same observer/`data-vv-init` lifecycle as the dashboard). Off-world cards keep their own baked
  `.vv-ow-list` (6–7 records, static) — this table is the Supabase-paged equivalent for the larger regions.
- Columns are the six-source-dense fields: File № (`gislink`) · Title · Source · Type · Date · Location
  (`—` when absent). Queries `uap_records` directly (like `region-pills`, NOT `visible_uap_records`).
- **Pagination via PostgREST `offset`/`limit` + `Prefer: count=exact`** (reading `content-range`) — previously
  unused; the anon role already permits both. Page size 25. Sort = server-side `order=`; filters = server-side
  `ilike`/`in.()`/`eq.`. Level inferred from geo-code shape (WORLD → no filter; `XX` → `iso_country`; `XX-YY`
  → `region_code`, which exists for US/FR only). war-gov's 147 country-less records surface only on WORLD.
- On the Catalogue this is a **new surface**, not a revival of the hidden Sources pill (which stays hidden —
  the By-country dashboard still covers per-source aggregates there). The table is unified/cross-source, so it
  doesn't duplicate that per-source pill.

**Typography.** New Google Font **Special Elite** (font-loader + index.html, kept identical) for the File №
column — the "typewritten file name". Data cells stay IBM Plex Mono. The same pairing is applied to the
record-card paper panel (`.vv-card-doc`): heading/`summary` → Special Elite, document prose body → IBM Plex Mono.

**Not done (future):** cross-source "all records" listing is the table's default (source is a filter, not a
split); a count-aware shared `sb()` helper (the table reads `content-range` inline for now).

## D-031 — Every anon-exposed write RPC must revoke EXECUTE from PUBLIC (a grant/revoke-to-anon cycle is not enough)
**Status:** accepted + fixed (Claude Code 2026-07-17) · security

**Context.** During the D-030 body push, the post-seed `revoke execute … from anon` on `update_card_bodies` left
`has_function_privilege('anon', …)` still **true**. The ACL showed why: `{=X/postgres, …, authenticated=X/postgres,
…}` — the empty grantee `=X/` is **PUBLIC**. Postgres grants `EXECUTE` to PUBLIC by default when a function is
created, and migration 008 created `update_card_bodies` without revoking it. Because `anon ∈ PUBLIC`, **anyone
holding the public anon key (it ships in the site JS) could overwrite any card's `body_long`.** The
grant→push→revoke-to-anon ritual we relied on was a no-op the whole time — PUBLIC was the open door.

**Decision / fix.** Revoke `EXECUTE` from `public` **and** `authenticated` **and** `anon`, leaving only
`{postgres, service_role}` — the same clean ACL the other four RPCs already had (`seed_uap_records`,
`update_record_geo`, `seed_regions`, `seed_institutions` were audited and were **not** affected). Recorded in
migration `012`. The grant/revoke-to-anon window still works for future pushes (anon gets an explicit grant, then
loses it) — it just is no longer undermined by a standing PUBLIC grant.

**Rule going forward.** Any new `security definer` write RPC MUST `revoke execute on function … from public` at
creation. Audit for the hole with:
`select proname, proacl from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proacl::text like '%=X/%';`
Any row whose ACL contains `=X/` grants EXECUTE to PUBLIC. (Reinforces the anon-lockdown security posture: default
grants are dangerous; RLS alone is insufficient; lock every new object explicitly.)

## D-030 — Records show the source's actual text (public-records posture); notice-and-takedown replaces permission emails
**Status:** accepted (owner decision 2026-07-17) · legal · **supersedes D-009**, partially supersedes D-016

**Context.** Prior posture (D-009, D-016) limited rights-reserved sources — GEIPAN above all — to facts + our own
gloss, and gated public launch on courtesy/permission emails (CNES/SEFAA/LAC). The owner reversed this: every
record's expandable "paper" body now carries the **actual text of the source record**, presented as the source's
*attributed* content — a larger, better-organized subset of what public mirrors already host.

**Decision.**
1. **Full source text on every card.** US-federal (war.gov, Blue Book) and PD-by-age (Canada ≤1975) carry text as
   public domain; UK/TNA descriptions under OGL v3.0; **rights-reserved sources (GEIPAN/CNES, Italy AM, modern
   Canada/foreign) are reproduced as the source's attributed content under non-commercial, educational fair-use /
   fair-dealing.** Copyright is **acknowledged**, not denied (GEIPAN keeps the CNES notice verbatim). The retired
   Track-2 AI-generated stand-ins (old CARD_BODY_FULLTEXT_SPEC) are gone — no synthetic text stands in for a real record.
2. **Delivery model is the mitigant.** Source text lives in **Supabase** and is served **per-record, on demand**
   when a specific card opens. There is **no bulk export, no downloadable corpus, and no source text committed to the
   public repo** — nothing exposes a *substantial part* of any source database to the public (the precise act the EU
   sui-generis database right targets). Bulk archives stay gitignored/local; secrets stay out of the repo.
3. **Notice-and-takedown replaces permission emails.** We do NOT pre-clear by emailing rights bodies. We publish a
   rights/takedown contact — **team@vegavault.io** — in the app Terms and act promptly on any good-faith request to
   remove, restrict, or correct a source's content (falling back to facts + deep-link), logging it here + in the
   source register. The `PERMISSION_EMAILS.md` drafts are retained but not sent.

**Why it's defensible (documented, not a licence claim).** These are public records published *as* public records;
facts are free (Feist); a site's Terms bind its service, not the records; the project is non-commercial (OSC
sponsorship, public ledger) with no market substitution; everything is attributed and deep-linked back to the source;
full mirrors already exist publicly. "Publicly accessible ≠ public domain," so for rights-reserved sources this rests
on **fair-use + reactive takedown** — an accepted, documented **risk-tolerance** stance, not a determination that the
text is uncopyrighted.

**Consequences.**
- CLAUDE.md invariant #4 rewritten; D-009 superseded; D-016 point-2 facts-only limit lifted (its other decisions stand).
- COMPLIANCE.md §0.5 documents the full posture; §2/§4/§6/§7/§8 updated; the permission-email launch gate is removed.
- **Downstream reconciliation (Claude Code):** swap placeholder/generated bodies → actual source text in the build
  scripts + Supabase; update the chat-agent SYSTEM prompt, `build-geipan-data.mjs` (stop dropping narrative columns),
  `dataSets/SOURCES.md` standing policy, `DATA_SOURCES_HANDOFF.md` / `CONDITIONAL_SOURCES_HANDOFF.md`, migration 006
  comment, `RECORD_SCOPE_FILTER_SPEC.md`. The C+D scope (D-018) stays — it's editorial, not a copyright device.
- App Terms should add a "Rights & takedown" clause (team@vegavault.io) and stop implying the corpus is exclusively
  public-domain / openly-licensed.

**The honest caveat.** GEIPAN's narrative + the EU database right are the real residual exposure; this posture
manages, not eliminates, it. An IP-attorney glance on the rights-reserved sources is worth doing before any real
public push.

**Implementation (Claude Code, 2026-07-17).** All downstream reconciliation above is done. 4,930 bodies pushed
(`source-text-reserved` 2,425 = GEIPAN 1,120 + Italy 459 + Canada >1975 846; `source-text-pd` 2,053 = war.gov 222 +
Blue Book 320 + Canada ≤1975 1,511; `source-text-ogl` 452 = UK). **`vegavault-generated` = 0 rows** (verified).
GEIPAN bodies = real `Détails` + `Identification` (© CNES) via the gitignored `geipan-bodies.json`; Italy = the AM
archive's own field values verbatim (459/459 extracted — 408 from `pdftotext -layout`, 42 by page-image vision for
character-scrambled PDFs, 1 by hand after a curation fix); Canada = faithful scan transcriptions of all 2,357
records (tiered Haiku-read + Sonnet-escalation vision pass over 3,876 mirrored LAC scans; PD/reserved split by the
50-year Crown term). Rights-reserved packs (`geipan-`, `italy-`, `canada-bodies-reserved.json`) are gitignored —
DB-only, no bulk export; the PD packs stay committed. Renderer drops the `vegavault-generated` LLM-paragraph
treatment and adds AM/LAC attribution notes; chat-agent redeployed (v17); Terms carry the Rights & takedown clause.
See **D-031** for the security hole this work surfaced.

---

## D-041 — The arcade is clean-room, sandboxed, and stores nothing server-side
**Status:** accepted · 2026-07-19

**Context.** Vega Vault gained an arcade: four small games behind an Off-duty terminal. The obvious move was
to port the four games from fcATLAS's "ATLAS ARCADE" (`8ec6e39`, Jan 2026), which had already been built,
themed once, and then deleted five days later in `2301eee`. A licence audit killed that plan, and the
post-mortem on *why* the original died shaped the rest.

**Decisions.**

1. **Every game is written from scratch. No original code was ported.** The four originals audited as:
   hextris **GPL-3.0**, pond **GPL-3.0**, free-threes **GPLv2+**, patatap MIT/ISC. Three of four are
   copyleft. Serving a modified GPL game from vegavault.io is distribution of a derivative work, which
   would oblige us to licence those derivatives GPL and offer their source — a standing commitment on a
   public product, taken on for a novelty feature. Mere-aggregation would probably spare the rest of the
   site, but "probably" is not a licensing posture. Clean-room also turned out to be *better on every other
   axis*: **128 KB total vs 37 MB**, and complete control of the theming, which was the actual requirement
   — PETRI/TONES/CIPHER/DECODE are re-conceptions, not recolours, so a fork would have been rewritten
   anyway. **Do not "just vendor hextris" later.** The size and the theming are consequences of this
   choice, not accidents.
   *Corollary for additions:* verify the LICENSE file by reading it. `ehmorris/lunar-lander` is the most
   recommended browser lunar lander on the web and ships **no licence at all** — GitHub's licence field is
   `null`, i.e. all rights reserved. A GitHub listing is not a licence.

2. **TONES synthesises; it does not sample.** Its five Close Encounters tones (G4/A4/F4/F3/C4) are WebAudio
   oscillator pairs through a lowpass and an ADSR. The original shipped 185 mp3s across seven palettes —
   11 MB, and 89% of the whole arcade's weight. Synthesis is smaller, themeable, and closer to the source
   material: CE3K is pure tones from a synthesiser, not samples.

3. **No server-side save state. localStorage only.** The original arcade spent six commits in a single day
   (`41303a5`…`5eb9c5d`, 2026-01-12) fighting cross-origin `postMessage` save-state into Supabase, never
   got it reliable, and was deleted four days later. Threes' save never worked at all. A per-user score
   table is not worth a second run at that, and it would drag auth into a feature that must work signed-out.
   If cloud scores are ever wanted, they are a *new* design starting from `saved_items` + `savedStore`
   (`index.html:8008`), not a revival of `game_progress`.

4. **The game iframe is torn down with `about:blank`, never `removeAttribute('src')`.** Removing the
   attribute does **not** unload the current document: the game keeps its rAF loop and AudioContext alive
   behind a closed modal, still animating and still audible. An explicit `about:blank` navigation is the
   only teardown that cannot be got wrong. Not `src=''` either — an empty src re-resolves to the current
   page in some engines and would nest the whole app inside itself.

5. ~~**The arcade reuses `fcModal`; it does not invent a surface.**~~ **SUPERSEDED 2026-07-19 (same day)
   by D-041.9 — the arcade is not a modal at all.** Kept here because the reasoning below is still correct
   about `fcModal` itself, and because someone reading only the summary might otherwise "restore" it.
   Original text: Living inside `#fc-modal-layer` inherits
   the focus trap, capture-phase Escape, backdrop, background-`inert` and modal stacking already built and
   debugged there. The one addition is a window-capture Escape listener that returns to the chooser instead
   of closing outright — window capture fires before `fcModal`'s document-capture listener, so it wins the
   key without racing it. Escape *inside* the game is forwarded by attaching a listener to the frame's
   `contentDocument` on load: key events in a child document never reach the parent, so without that,
   Escape is simply dead while playing.

6. **The arcade is the one modal that leaves the wiki topbar live — and that takes two changes, not one.**
   The topbar's ARCADE pill becomes VAULT while the arcade is open, so it must stay clickable. Making that
   work required BOTH `body.vv-arcade-open #fc-modal-layer { top: 32px }` and lifting `inert` off
   `#split-wiki` in `vvArcade.open`. Two traps here, both of which cost a debugging round:
   - `#fc-modal-layer` is `inset: 0` with **no `pointer-events: none`**, so the layer swallows clicks by
     itself even where the backdrop is visually transparent. Offsetting only `#fc-modal-backdrop` is not
     enough — the layer must move.
   - **Raising the topbar's `z-index` cannot work.** The topbar lives inside the wiki iframe, and iframe
     content can never paint above parent content, whatever its z-index. If a future change needs some
     other wiki chrome to sit above a parent overlay, the overlay has to move; the iframe cannot rise.

7. **Blur does not pause a game; `document.hidden` does.** Every game runs in an iframe inside
   `#arcade-modal`, so clicking any parent chrome blurs the game while it is still fully on screen. Pausing
   there reads as a hang — a TONES exchange would stop mid-phrase with the readout still saying
   TRANSMITTING. Blur still *releases held keys and notes* (otherwise a key-down survives the focus change
   as a stuck tone); it just no longer stops the simulation.

8. **A `pagehide` handler without a `pageshow` handler is a latent dead game.** After a bfcache restore
   (back-navigation; standard on iOS Safari) the page returns visually intact with its rAF loop cancelled
   and nothing to restart it — no error, no console output, just a frozen picture. Measured at 60.0 → 0.0
   rAF/s across the transition. Three of the four games shipped with this before it was caught. If you add
   `pagehide` to a game, add `pageshow` in the same commit, and guard the restart so the initial-load
   `pageshow` cannot spawn a second loop.

**Consequence.** The arcade carries no third-party licence obligations, adds ~128 KB to the publish set,
works signed-out, and cannot leak a running game behind a dismissed modal. The cost is that the four games
are ours to maintain — which is the trade we wanted, since the theming was the point.

9. **The arcade is not a modal. The chooser is a drop-down sidebar panel; a game takes the whole wiki
   pane.** (Troy, 2026-07-19 — supersedes D-041.5 and D-041.6.) A modal was the wrong shape twice over: it
   dimmed the archive to show a side room, and it capped the game at 940px on a 1400px screen. Now:
   - The chooser is `$:/custom/SideBar/Arcade`, a normal `$:/tags/SideBar` tab, opened by the topbar pill's
     ordinary `toggle-tab`. It costs no new surface at all — the sidebar drop-down already existed.
   - A launched game is `#arcade-stage`, absolutely positioned inside `#split-wiki` at `inset: 32px 0 0 0`.
     The 32px is the wiki topbar, left uncovered **on purpose**: the pill there becomes VAULT and is the way
     out. A game that covers its own exit is a trap.
   - The wiki leads the split at 60% (`LANDSCAPE_SPLIT_DEFAULT`), because a game now takes over that pane.
   - Launching collapses the Oracle chat (z-index 1100, above the stage) via `window.vvCloseChat`.
   The whole cross-frame surface is two messages: `arcade-launch-game {slug}` and `arcade-exit`. The
   `pointer-events`/`inert` gymnastics D-041.6 needed are gone with the modal — that is the point.

**Verification.** `npm run verify:arcade` (`scripts/verify-arcade.mjs`) drives every game standalone AND
through the shell, plus the topbar pill. It asserts on **pixels**, not just the absence of errors: a canvas
game that renders nothing while throwing nothing is the failure mode that actually ships. It also checks for
leaked rAF loops after two restarts, three viewport sizes, a `localStorage`-throws mode, off-origin requests,
and the full ARCADE⇄VAULT toggle. Two lessons are baked into the harness itself: sample the WHOLE canvas
(a top-left crop read TONES as blank — 1 colour in the crop vs 33 across the buffer on the same frame), and
restart the game before asserting it renders (driving random keys legitimately ends a run, and a game-over
screen clears its field by design, so sampling then measures nothing).

---

## D-042 — PETRI's dish is a VIEWER onto an infinite plane, not a container

**Date** 2026-07-19 · **Status** accepted · **Supersedes** the bounded-dish world model shipped in D-041.

**The problem.** The original PETRI was a bounded circular world: player and organisms shared one fixed
disc of radius `WORLD_R = 480`, both clamped to it. As the run progressed the organisms grew, the fixed
area filled, and the player ran out of anywhere to be. **The loss was imposed by the geometry rather than
earned** — you did not misjudge a threat, you simply ran out of dish. The old code even carried a soft
radius-compression curve (`R_SOFT`/`R_MAX`) whose only job was to stop a large cell overrunning the rim and
triggering a mass-runaway through the rim-clamp mirror. That curve was a symptom.

**The model now.**
- The world is **unbounded**. No wall, no rim clamp, no wrap. Surviving is steering, and you can always run.
- The circle is a round **eyepiece**: a viewport that everything is clipped to. Outside it is the well and
  the instrument's hairline rim.
- A **camera** eases toward the player (`CAM_K = 4.2`) rather than locking to it; the lag gives weight.
- The eyepiece **zooms out** as the specimen grows — `viewR = 480 · (r/r₀)^0.75`, sub-linear so growth is
  still felt in frame but never fills it. This is what makes an indefinite run possible, and it is why
  `radiusOf` is now an honest `R_K·√mass` again with the compression curve deleted.

**Consequences that are not obvious, and were each measured.**

1. **Motion on a featureless plane is invisible.** Three world-anchored references fix it: a graticule
   (hairline `#3B3E43` at 0.30 alpha) whose spacing doubles with the zoom so it never collapses to haze;
   world-anchored drifting motes; and a sparser parallax layer at depth 0.45, generated from a positional
   hash so an infinite plane costs no storage. The reticle and rim ticks stay welded to the **viewer**.
   That contrast — instrument still, graticule sliding — is the whole illusion. Judged: the parallax layer
   helps rather than muddies, but only at 0.11 alpha and 2× the grid pitch.
2. **Population must be maintained against the VIEW, not the despawn radius.** Counting every organism out
   to the 2.4·viewR despawn shell satisfies the target with organisms the player will never see, and the
   eyepiece goes empty while the number looks healthy. Counting only within 1.6·viewR fixed it
   (measured in-view: 5–13 → 10–17 while sprinting).
3. **Spawn placement must be biased toward travel.** A uniformly-placed spawn ring loses half its arrivals
   instantly to a sprinting player. `ringAngle()` biases toward the velocity vector in proportion to speed.
4. **The threat side empties itself.** Standing organisms slide from threat to prey as the player grows, so
   the ratio alone is not enough — there is a hard floor (`threatCount < 7` forces a threat spawn).
   Without it, a soak reached mass 188 with 3 threats against 35 prey.
5. **Speeds must be scaled by `(r/r₀)^0.85`.** Once the viewer has zoomed out, unscaled world speeds make a
   large specimen appear to crawl. Motes are exempt and drawn at a **fixed apparent size** — they are grain
   in the optics, not objects with a mass.
6. **Pursuit is now fair.** Because flight is always available, larger organisms commit (`o.hunt`,
   0.30–0.95, strengthening with proximity inside 0.85·viewR). A soak that previously ran forever now dies
   at mass ~117. That is the intended tension, not a regression.

**The growth bloom.** Each absorb emits a second membrane **outline** — stroked, never filled, amber —
which expands past the body and fades. Reach and lifetime scale with mass gained, so a big absorb reads
bigger. Pooled at 12 with the oldest shifted out, so rapid feeding overlaps rather than being suppressed.

**Audio.** PETRI had none. It now creates its AudioContext on the first user gesture (every entry point
calls `audioBoot()`), runs `VVAmbient.PRESETS.petri` through the game's own master gain, and adds two small
effects. **One** mute governs bed and effects — `setMuted` forwards to `amb.setMuted`. The bed is started
only once the context reports `'running'`; starting against a suspended context produces silence that looks
exactly like a bug.

**What NOT to undo.** The zoom is not a bug and not "the camera drifting" — without it a large specimen
fills the eyepiece and the geometry problem returns in a new costume. The rim is decoration; do not
re-add a clamp against it.

---

## D-043 — Games drive the globe through the existing paint channel, and CIPHER unlocks on score
**Status:** accepted · 2026-07-19 · extends D-041

**Context.** The arcade gained a purpose beyond diversion: a game's progress now animates the
globe — CIPHER "discloses" the world country by country, with the Moon as an eighth and final
stage. That puts game code within reach of the one asset the product cannot afford to break.

**Decisions.**

1. **A game never touches Cesium and never sees a coordinate.** It posts
   `{type:'arcade-progress', slug, stage, frac, best, state}` to its parent and the SHELL decides
   what the globe does. Stages are shared across games: 1–7 are the continents in
   `data/continents.json`, 8 is the Moon. A game can therefore be rewritten, or run standalone at
   `games/<slug>/index.html` with no parent at all, with zero risk to the archive's globe.

2. **`VVArcadeGlobe` recolours ONLY through the existing `vvBindPaintChannel` state object,** and
   **refuses to act on unbound graphics rather than falling back to a material assignment.** That
   refusal is the load-bearing part: a fallback would silently reintroduce the exact ground-batch
   churn D-035 measured at 200–320 MB retained per navigation. It creates no polygons at all,
   which is the strongest available form of the arcType-GEODESIC rule — you cannot get `arcType`
   wrong on geometry you never make. Transient objects are billboards and non-clamped polylines,
   which D-039 §5 establishes as exempt.

3. **`end()` is the function that matters, and it runs BEFORE the frame teardown.** Ordering it
   first means an exception while destroying the game document cannot strand paint on the globe.
   Residue on the archive's globe after a game exits is the worst outcome this feature can
   produce, and it would be silent — render errors are suppressed by design.

4. **One `CustomDataSource`, created once, emptied on `end()` — never removed.** Creating and
   removing one per cycle keeps Cesium's dropped visualiser `BillboardCollection`s reachable:
   measured 3 → 8 over 25 cycles and climbing. The cost is an empty `vv-arcade` datasource living
   for the page's lifetime. A reviewer checking "the datasource list is identical" rather than
   "the entity count is identical" will see it; it holds zero entities and draws nothing.

5. **CIPHER unlocks on SCORE, not time** (Troy, 2026-07-19), replacing 12 tiers of 15 s. 175
   countries at 40 points each, then 1,500 more for the lunar array. Continents are ordered
   fewest-countries-first, so the pacing curve is derived from real data rather than tuned — and
   difficulty rides the stage, so scoring faster means meeting a faster mechanism. The old design
   capped all difficulty at 2:45 regardless of skill; this one has no ceiling.

6. **Server-side progress is now safe, and this is the D-041.3 exception it anticipated.** D-041.3
   banned reviving `game_progress` because the original failed on cross-origin `postMessage`
   save-state from a sandboxed iframe — six commits in one day, never reliable. That failure mode
   is gone: the PARENT owns the stage *and* the Supabase client, so the game posts a progress
   event and the parent does the write with a client it already holds. Structurally different.
   **Games stay fully playable signed out** — localStorage is the primary write path and the cloud
   is a mirror; if Supabase is unreachable nothing user-visible fails.

**Consequence.** A game can light the world without being able to harm it. The guard is
`swap:no-residue` in `verify-arcade.mjs`, which snapshots the globe, plays a game that paints all
350 country graphics, exits, and demands entity and primitive counts be identical — twice running.

## D-044 — Game chrome over the globe is DOM, generated in-house, and one system for six games
**Status:** accepted · 2026-07-19 · extends D-041, D-043

**Context.** A running game needed two pieces of chrome over the Cesium pane: a per-game banner
saying what is being unlocked and how far along it is, and an arrival scene for reaching stage 8.
Both are decoration on top of the one asset the product cannot afford to break.

**Decisions.**

1. **Chrome over the globe is DOM and 2D canvas. It is never a Cesium entity.** A caption and an
   ending are not worth a single entry in the entity budget, and anything drawn through Cesium
   inherits every constraint in D-035/D-039 §5 — clamped-geometry batching, arcType, the
   paint-channel rule — for zero benefit. Being outside Cesium entirely is also what makes
   `swap:no-residue` true *by construction* rather than by inspection: chrome that never creates an
   entity cannot leave one behind.

2. **One banner system, six games. Games differ by hue and strapline, never by layout.** The
   per-game accent arrives as a CSS custom property (`--g`, reusing `STAGE_HUES`) and tints exactly
   two things: the codename and the progress rail. Six bespoke banners would be six things to
   maintain, would drift, and would make the arcade read as six products rather than one.

3. **The chrome has no lifecycle of its own.** It is shown by `launch()`, hidden by `exit()` and
   updated by `progress()` — the functions that already exist. A parallel lifecycle is how you end
   up with a caption still on the globe after the game that owned it is gone.

4. **The banner and the arrival scene update BEFORE `progress()`'s `G.available()` guard.** They
   are DOM and do not need the globe. Putting them after the guard means a globe that is still
   booting silently costs the player the only thing telling them where they are.

5. **The arrival planet is generated here, not vendored.** `marian42/proceduralart` and
   `wwwtyro/space-3d` would each put a licence obligation and a payload back into a feature that
   currently has neither. D-041.1's record — zero third-party obligations, 0 bytes of assets — was
   bought by rewriting four games from scratch; it is not worth spending on a background. A seeded
   canvas planet is a few hundred lines.

6. **The ending is seeded and reproducible, and it says it is the arcade.** Same seed → same world
   and same designation. The name is a survey-plate catalogue designation ("VV-2700 EGERIA-8 c"),
   not a fantasy one, and the scene carries a quiet line stating it is a generated world and not an
   archive record. This app's posture is provenance over spectacle; a game ending may carry a
   little wonder but must never read as the archive claiming a discovery.

7. **The starfield is blended in JS and snapped to whole pixels.** Not a style choice — measured.
   From bit-identical input (identical `geom`, identical seeded star array, reduced-motion so the
   loop provably was not running) the canvas still differed between shows: fractional coordinates
   antialias a star over four pixels, and the faintest then sit within a rounding step of the
   background, so they appeared in one render and vanished in the next. Snapping to integers left
   17 px differing by ≤2/255 from `globalAlpha` compositing; doing the blend against the known flat
   background took it to 0 of 25,600. If reproducibility is a property you claim, translucent
   sub-pixel fills will quietly take it away from you.

**Consequence.** The globe gains game-aware chrome that cannot damage it, and the arcade keeps its
clean-room record. The guard is unchanged: `swap:no-residue` must stay green, and it does.

---

## D-045 — Arcade input is designed for a thumb first; STACKS is top-down because rotation is not
**Status:** accepted · 2026-07-20 · first decision record about arcade input

**Context.** STACKS shipped as a first-person raycaster. It played well with a keyboard and
was close to unusable on a phone. There was no decision record about arcade input at all —
the only place the reasoning existed was a code comment.

**Decisions.**

1. **Camera rotation is the control that does not survive a touchscreen.** You cannot steer a
   first-person view with a thumb: rotation and translation compete for the same gesture, and
   whichever loses is the one the player wanted. STACKS is top-down so that screen X is world X
   and screen Y is world Y — a drag maps onto movement with no basis to rotate through. This is
   a control decision before it is an art decision.

2. **The anchored relative stick is the house touch control.** Anchor set wherever the finger
   lands, ~70px to full throw, ~0.11 deadzone, `setPointerCapture` so a drag leaving the element
   keeps steering, and ONE unified Pointer Events path — never separate `touch*` and `mouse*`
   handlers, because the browser synthesises a mouse event after a touch and a single tap fires
   twice. Anchoring is the load-bearing part: an absolute control puts the finger on top of the
   thing being steered.

3. **Do not use absolute-position steering.** It has no touch equivalent of hover, and it
   occludes the target. PETRI and DEBRIS both do this today and both should be moved onto the
   stick. Do not add a third instance.

4. **Sight is a sensor, not a lamp.** Shadowcasting rather than a radial reveal: a radius shows
   through solid racking and the maze stops being a maze. Two tiers — lit now, and a dimmer
   *recorded plan* for what was scanned — because a torch has no memory and a drone does.

5. **`T_EXIT` is deliberately not solid, and making it solid breaks the game.** The drone would
   halt `0.5 + RADIUS = 0.76` cells from the exit centre while the trigger radius is 0.62, so
   every level would become uncompletable — silently, presenting as "the exit doesn't work".
   Guarded instead with a tile test and a grid-interior clamp.

6. **A verification harness must exercise touch, and must assert DIRECTION.** Before this change
   `verify-arcade.mjs` had never set `hasTouch`, never tapped and never dragged — so a broken
   touch control could ship unnoticed on a change made *for* touch. `checkTouch()` asserts the
   dragged axis moved the right way AND dominates the other; "did it move" passes with the axes
   swapped.

7. **Do not assert on emergent behaviour when you can assert on the mechanism.** The fog check
   originally drove a greedy explorer and required the surveyed count to grow — it measured
   whether a pathfinder escapes a random maze in the time allowed, scoring 79, 53 and 24 tiles
   on three consecutive runs of unchanged code. It now places the drone at fixed open cells and
   asserts each placement reveals ground. The general rule: a flaky assertion is usually testing
   something adjacent to what it claims.

**Consequence.** STACKS is playable one-handed, the arcade has a stated input doctrine, and the
harness can see the class of defect this change existed to prevent. Outstanding, not fixed here:
`#arcade-exit` is a 24×24px target at 0.62 opacity with no mobile override; `launch()` ignores
`portraitRevealMode`, so launching over an open board gives the game a ~137px strip; and PETRI
and DEBRIS still steer absolutely.

---

## D-046 — In arcade mode the game HUD is the topbar; the chat launcher lives on the catalog title
**Status:** accepted · 2026-07-20 · amends D-045, supersedes the old #arcade-stage rationale

**Context.** A launched game used to sit below the wiki's 32px topbar and draw its own HUD
under that — two stacked bars — and the parent's exit X was absolutely positioned top-right,
landing on the game's own Mute/New. The floating chat FAB sat bottom-left over whatever was
there. Troy wanted one bar, and the chat off the content.

**Decisions.**

1. **The stage covers the whole pane (inset 0) and the game's `.vv-hud` becomes the single
   control bar.** The parent injects VAULT + the exit X into that same row via reserved
   space handed to the same-origin iframe as `--vv-embed-reserve`. This EXPLICITLY REVERSES
   the old `#arcade-stage` comment — "start below the topbar so the VAULT button stays
   reachable, a game that covers its own exit is a trap." The trap is still avoided, but by
   putting the exit IN the row, not the row out of the game's way. Anyone reading the old
   rationale would be tempted to undo this; don't.

2. **The reserve must let the row WRAP, not just pad.** A padding-right on a `nowrap` flex
   row whose `margin-left:auto` spacer has already collapsed does nothing once the content
   exceeds the box — the row overflows straight back under the parent cluster. This is why
   the overlap bug survived the first fix: it was only ever measured at 1400px where
   everything fit. `flex-wrap: wrap` is the actual fix. **Verify control-row overlap at a
   NARROW pane (≤900px), not just a wide one.**

3. **The chat launcher is the Catalogue card's title mascot, not a floating disc.** "In the
   way all the time" was the report — a fixed disc bottom-left sits on the arcade shelf and
   the record table. The mascot is a wikitext `<img>`, so a delegated click posts `open-chat`
   to the shell; the topbar wordmark stays a persistent second launcher, so nothing is
   stranded when the Catalogue title scrolls away. The panel closes with its own Hide button.

4. **Fullscreen needs live user activation, so it fires from the launch gesture** with a
   one-shot pointer/key fallback for the postMessage path, and a `fullscreenchange` reconcile
   so an OS-level Escape does not desync. It fails silently, never throws.

5. **One-surface gradient dissolves into the GAME's field, not Cesium.** The stage is in
   `#split-wiki`; Cesium renders in the sibling pane; they never overlap. The bar reaching the
   field colour is honest one-surface within the game pane. Matching real Cesium stars would
   need the stage to span both panes — deliberately not done here.

**Consequence.** A game reads as the whole app with one bar, the exit is unmissable and
never overlaps, and no chat chrome floats over content. The guard is `shell:*:control-row` in
the harness, which now asserts empty rect intersections at a narrow pane — the width the build
agents never tested and where the bug actually lived.

---

## D-047 — Where it happened and who reported it are two axes; the region axis is the app's spine
**Status:** accepted · 2026-07-21 · governs the catalog/region panels and the (pending) globe work

**Context.** The corpus stores both facts and had never contrasted them. `iso_country` / `region_code` are
the **incident** location; `source` / `agency` are the **reporting** body. Because five of the seven sources
are single-country (GEIPAN→FR, Canada→CA, Italy→IT, Chile→CL, UK→GB), the two coincide there and the
conflation was invisible. It is not invisible in the other two: **Blue Book spans 25 incident countries**
despite being one US programme, and war.gov's incidents are mostly foreign (SY 10, IQ 8, GR 3, DE 2 …).

A "Governments" panel on the catalog card was therefore answering a *different question* from the map right
next to it, in the same visual language (bars + flags), with no cue that the axis had changed.

**Decisions.**

1. **The default orientation of the app is WHERE IT HAPPENED.** Boot, the globe, the catalog's headline
   panel, the region cards and the reports table's geo filter all key on incident location. The catalog's
   nation panel is explicitly titled *"Records by nation of incident"* — the axis is named, not implied.

2. **The reporting axis is reached deliberately, never mixed into the region view.** It lives on the
   agency's own card, entered from the globe's source folders or a region card's Sources pills. A nation's
   region card and that nation's *agency* card are different cards and must stay different.

3. **No new columns.** Both facts are already stored; this is a display decision. Anyone tempted to add
   `reporting_country` should first note that it is derivable from `source` via the existing `SOURCE_ISO`
   map, and that adding it would create a second place for the two to disagree — the exact failure D-037
   fixed by deriving `GOV_GEOS` from `SOURCE_ISO`.

4. **The Sources pills stay on region cards.** They look like the panel that was removed, but they are the
   sanctioned route to the reporting axis, and they carry provenance (invariant 2). Removing them because
   they resemble the deleted Governments panel would strand the reporting axis.

**Consequence.** The catalog no longer presents two axes as one. The cost is that agency access is now
two clicks (globe folder, or region → Sources) rather than a panel on the boot card — accepted, because a
panel that silently switches the meaning of "country" is worse than an extra click.

**Camera carve-out — DECIDED (Troy, 2026-07-21): Earth-orbit stays oblique.** Everything else is nadir:
globe, regions, records, markers, and the lunar *surface* approach. The **Earth-orbit** view keeps its
−35° framing inside the ICRF frame lock (`space.js` `lookAtTransform`) because the reader is meant to
watch the ellipse turn — straight down flattens an inclined orbit into a plain loop and the orbital
geometry, the only thing that view exists to show, stops being legible. This is the single exception in
the app; do not "tidy" it away for consistency.

---

## D-048 — The precision signal moved from the ICON to motion + geometry
**Status:** accepted · 2026-07-21 · amends D-001's presentation, not its principle

**Context.** Record markers used two glyphs: `locate-fixed` for a point-quality position, and
`locate-off` (plus a glow) for a record pinned to a region/country centroid. That second glyph was
D-001's honesty mechanism on the map — the visible admission that we do not know where inside the region
the sighting was. Troy, 2026-07-21: *"markers should be the same regardless if the location is known or
not, with the exceptions for offworld."*

Taken literally that reads like deleting an honesty affordance, which invariant 1 forbids. It is not,
because three other signals now carry it — and carry it better.

**Decisions.**

1. **One glyph for every on-Earth record.** `vvIconFor` returns `locate-fixed` unconditionally for
   record layers. Offworld keeps `crosshair` / `capsule` (space.js); institutions keep their type glyphs
   (they are business listings, D-024).

2. **The precision is stated by MOTION, GEOMETRY and WORDS instead:**
   - the pin **wanders its whole polygon** while selected (`vvMarkerMotion.startWander`) — it was already
     doing this; it is now the primary signal rather than a reinforcement;
   - that polygon is drawn as an **outline with no fill**, and the camera **frames the whole of it**, so
     the reader sees the actual area of attribution;
   - the card's **Location row still says it in words** (D-023).

   A roaming pin inside a drawn boundary says "somewhere in here" more plainly than a second glyph did.
   The old arrangement said it twice, and the second glyph had a real cost: an unlocated record looked
   like a different KIND of record rather than the same kind known less precisely.

3. **Do not restore the glyph without removing one of the three signals** — otherwise the map is back to
   saying the same thing twice. If you restore it because you found D-001 and not this ADR, note that
   D-001's requirement is that the imprecision be *visible*, not that it be visible *as an icon*.

4. **Colour is now provenance, never a record attribute.** Every marker takes its reporting nation's hue
   (`vvReporterColor`). war.gov's per-domain tinting is retired: it was the one layer whose colour
   answered a different question from every other layer's, which is exactly the conflation D-047 removed
   from the cards.

**Nation blobs and invariant 1.** The boot globe carries one folder per country of incident with its
record count, positioned at the centre of that country's own bounds from `regions.json`. That is a
**label anchor for an aggregate** — the way a country name is set on a paper map — not a record
coordinate. It asserts nothing about any individual sighting, it is drawn putty rather than in any
reporting hue, and clicking it opens the COUNTRY card, never a record. The records inside it keep their
own coordinates and their own treatment above. This is not an invented coordinate and should not be
"fixed" as one.

**Consequence.** The map has one visual vocabulary: position = where it happened, colour = who reported
it, motion + outline = how precisely we know. The cost is that domain (air/sea/space/lunar) is no longer
legible at a glance on the globe; it remains on every card.

---

## D-049 — The UK tile opens Discovery, because that is the only route that can show the record
**Status:** accepted · 2026-07-21 (evening) · supersedes the same-day beta-catalogue retarget

**Context.** Earlier on 2026-07-21 the UK tile was retargeted from
`discovery.nationalarchives.gov.uk/details/r/<id>` to `beta.nationalarchives.gov.uk/catalogue/id/<id>`,
on the reading that Discovery served a bot challenge and a login wall while beta loaded cleanly for
everyone. Troy had hit a blank page and *"max challenge attempts exceeded"* on Discovery, which seemed
to confirm it.

**What re-measurement showed.** Both hosts, same record id (C10130119 = UK-0117), real headed browser,
virgin profile, zero cookies — i.e. our actual anonymous reader:

| | nav status | renders | image | sign-in needed |
|---|---|---|---|---|
| `discovery…/details/r/<id>` | 202, challenge **solves itself** | yes, full page | **yes** — one click on *"Preview an image of this record."* → page 1 at 2479×3508 | **no** |
| `beta…/catalogue/id/<id>` | 200, no challenge | yes | **no viewer exists on the page** | no |

Beta's "How to view it" / "Other ways to view it" are in-page anchors that dead-end at a button pointing
back to the Discovery URL. `DCSext.signedin` read `"Not signed-in"` throughout on Discovery; TNA's
sign-in offer is for the **un-watermarked £3.50 PDF download**, not for viewing.

**Decisions.**

1. **The tile opens Discovery.** `tnaUrl()` normalises either host's id form to
   `discovery…/details/r/<id>`. Beta cost the reader an extra hop to arrive at exactly that page and
   could never show them the record, so "loads cleanly" was buying nothing.

2. **The earlier "login wall" finding is retracted.** The 202-plus-stub is what a NON-browser client
   gets; a browser passes the challenge. Troy's failure was our own 657-id sweep having tripped TNA's
   mitigation for his IP — a self-inflicted, temporary condition, not the reader's experience. Anyone
   probing this again should probe the way a reader arrives: headed browser, fresh profile, one load.

3. **No URL renders the image on load, and none can be constructed.** `details.min.js` preventDefaults
   `#imageViewerLink` and bootstraps the Angular viewer *inside* the click handler;
   `image-viewer.min.js` reads no `location.hash`, `location.search` or `URLSearchParams`; and
   `/image/getimage` returns 403 on top-level navigation (with or without a referer, before or after a
   session exists) and will not load as a cross-origin `<img>`. **One click after load is the ceiling.**
   Do not invent a deep link, and do not read "images are anonymously viewable" as licence to re-host
   them — that is still barred by TNA's own carve-out for *"images downloaded from our Discovery
   service"* (CHANGELOG 2026-07-21, "UK thumbnails").

4. **The tile must not promise an image.** `records.json` carries no `digitised` flag, and the
   "Digital copy of…" title is not a proxy for one (C14703137 has a viewer without matching it). Any
   future "page images inside" affordance has to be gated on `digitised: true` from
   `/API/records/v1/details/<id>`, or it will promise scans on records that have none — an invariant-1
   problem wearing different clothes.

**Consequence.** UK records are one click from their actual pages again, for a reader with no account.
The rewrite stays display-time, so `sourceUrl` remains canonical and deleting `tnaUrl()` degrades
safely to the stored URL.

---

## D-050 — The cislunar ring is an illustrative diagram with an honest bearing
**Status:** SUPERSEDED by D-056 the same day (2026-07-22) — the ring was removed and replaced
by a DOM Moon control. The reasoning below about *measuring* placement rather than eyeballing it
survives and was the direct cause of the replacement; the ring itself did not.
**Originally accepted:** 2026-07-22

**Context.** The globe had no route to the Moon. The lunar views existed (`GEO-OW-LO` →
`showLunarRecord`) but were reachable only through the wiki's region picker — nothing on the opening
frame said "there is somewhere else to go." Troy asked for a visible orbit encircling Earth and the
Moon, clickable to reach the lunar view, carrying a capsule that stays on screen.

**The problem.** A true-scale Earth–Moon ellipse cannot be drawn in the frame it has to live in. The
Moon is 384,400 km out; the boot camera sits at 12,674 km. Worse, the globe pane is only 40% of the
split, so at boot the canvas is ~557×900 with a 60° fovy — horizontal reach at Earth's distance is
about **1.07 Earth radii**, barely wider than Earth itself. An honest transfer ellipse would render as
two stray lines leaving the frame, with the capsule off-screen roughly 90% of every lap.

**Decision (Troy, 2026-07-22): draw an illustrative halo, sized by measurement, aimed truthfully.**

1. **The scale is a diagram; the direction is a fact.** The apoapsis is aimed at the Moon's *real*
   bearing, recomputed every frame from `Simon1994PlanetaryPositions.computeMoonPositionInEarthInertial
   Frame` and projected inertial→fixed exactly as the Moon marker is. The one thing the ring asserts —
   which way the Moon is — is true. The size is openly not, and the label says `CISLUNAR · ILLUSTRATIVE`
   at boot altitude, in the same idiom `showOrbitalRecord` already uses for the TLE tracks.
2. **This does not breach invariant 1.** "Never invent a coordinate" governs *records* — a pin that
   claims an event happened at a place. The ring carries no record, no date and no report; it is a
   navigation control, closer to the nation blobs than to a pin. `space.js`'s own header ("we never
   invent coordinates") reads as forbidding this, which is why it is written down here: the rule is
   about location claims, not about chrome that points somewhere.
3. **The geometry was measured, not eyeballed.** Sweeping candidates against the real boot camera, the
   fraction of a lap the capsule stays in frame went 2.50/0.42 → 64%, 2.00/0.35 → 84%, 1.70/0.30 → 99%,
   **1.55/0.25 → 100%**. That is the largest ellipse that keeps the capsule on screen for the whole
   loop, so it holds as much reach-toward-the-Moon as "always visible" permits. Apoapsis is 1.67×
   periapsis, so it still reads as a transfer rather than a ring, and periapsis clears the surface by
   ~1,000 km. **If you retune it, re-measure — do not trust the eye at 1400px.**
4. **The capsule is driven by `performance.now()`, not `viewer.clock`.** This is the load-bearing
   choice. `exitSpaceMode` sets `shouldAnimate = false` and `clearAmbientOrbits` sets `multiplier = 1.0`;
   a clock-driven capsule looks perfect at boot and is then frozen forever by the first navigation.
   Wall-clock phase is immune to both and loops seamlessly with no interval to run off the end of.
5. **Its entities live in their own array** (`cislunarEntities`), touched by neither `exitSpaceMode` nor
   `clearAmbientOrbits`. Precedent: D-040.3 keeps the single ambient track alive past the attract budget
   for the same reason — this is navigation, not attract decoration.
6. **`disableDepthTestDistance: POSITIVE_INFINITY`** on the capsule, so it does not sink behind the
   globe on the far half of the ring. This departs from the house idiom (`vegavault.js` :575, where
   far-side *pins* hide on purpose). A pin that hides is telling you it is on the other side of the
   world; a navigation control that hides is just missing.
7. **Boot roster goes 1 orbit entity → 3**, against D-038's deliberate 5→1 cut. Accepted: that cut was
   about 54 institution pins with `far = 0` crowding the frame, and one always-on navigation affordance
   is not that. Verified stable — `swap:no-residue` reports an unchanged 858 entities across two full
   arcade cycles.

**Known limit, stated rather than hidden.** On a phone in the 70/30 portrait split the globe pane is a
~390×231 strip whose vertical reach (~6,520 km) is barely Earth's own radius — **Earth is clipped there
too**. Measured 52% of the lap on screen at 390×780 against 100% on desktop. No ring that still reads as
cislunar can be fully in frame there; shrinking it far enough would put it below Earth's radius and it
would stop meaning anything. The lap was shortened to 32 s so any off-screen stretch caps at ~15 s,
which is the part of "loops back on as soon as it moves off" that is actually within our control.

---

## D-051 — The globe is north-up: `constrainedAxis`, no free-look, no pinch-tilt
**Status:** accepted · 2026-07-22

**Context.** Dragging the globe tipped the horizon. Roll accumulated until the view headed toward
upside-down, and nothing brought it back.

**Root cause.** `camera.constrainedAxis` was never set anywhere in the app — grep returned zero matches.
Without it Cesium runs an unconstrained trackball: `pan3D` rotates about `cross(p0, p1)`, and composing
those rotations is non-commutative, so every drag leaves a little residual roll that never cancels.

**Decision.** `viewer.scene.camera.constrainedAxis = Cesium.Cartesian3.UNIT_Z` at viewer setup, plus two
consistent follow-ons: `enableLook = false` (the intent already existed at :2355 but was stranded inside
the dead `ENABLE_CAMERA_RESTRICTIONS` branch), and `PINCH` dropped from `tiltEventTypes` — it was also in
`zoomEventTypes`, so every pinch both zoomed *and* tilted, which is much of how touch got tipped.

**It cannot conflict with D-047.** `constrainedAxis` is ignored while `camera.transform !==
Matrix4.IDENTITY`, which is exactly the state `enableInertialFrame(true)` installs. The Earth-orbit view
keeps its −35° oblique framing inside the ICRF lock, untouched. Verified, not assumed.

**Verified.** Roll measured **0.00°** after 12 varied off-axis drags (previously it drifted monotonically).

---

## D-052 — Off-world gislinks are always destinations
**Status:** accepted · 2026-07-22

**Context.** Found while wiring D-050: clicking *any* `GEO-OW-*` entity died in a "No records from
OW-LO yet" toast and never navigated.

**Root cause.** `vvHasRecords()` builds its set from `data/regions.json`, which holds `WORLD` plus Earth
ISO codes and **zero `OW-*` keys** — the off-world buckets are wiki-side display groupings computed by
`owBucket()`, not rows in that file. So D3's record-less-region gate rejected every off-world click.
Measured directly: `vvHasRecords('OW-LO') === false`.

**This was live and shipped.** The Moon marker (`space.js` "Clicking the Moon marker opens the Lunar
Orbit region card") and the ambient orbit tracks both set a gislink specifically to be clickable, and
neither had ever worked. Two affordances whose own comments described behaviour they did not have.

**Decision.** Exempt `OW-*` from the gate: `if (!/^OW-/.test(geoCode) && !vvHasRecords(geoCode))`. The
record-less-region rule is about Earth polygons painted recessive because they hold nothing; the
off-world buckets are always destinations. One condition, and it repairs the Moon marker and the orbit
tracks along with the new ring.

**Lesson worth keeping.** A comment asserting an entity is clickable is not evidence that it is. Both
of these read as working code for months. Click the thing.

---

## D-053 — Every orbit track wears the capsule; there is no satellite glyph offworld
**Status:** accepted · 2026-07-22 · sharpens D-048.1

**Context.** `addSatelliteFromTLE` computed `iconName` — satellite for the ISS, capsule for everything
else — and then threw the result away on a hardcoded `spaceMarker('satellite', color)`. So all five TLE
tracks drew the satellite and the capsule branch was unreachable dead code.

**Decision (Troy, 2026-07-22: "make them all use the capsule glyph").** `spaceMarker('capsule', color)`,
unconditional. The ISS branch is deleted rather than wired up, because the hardcode was not the only
thing wrong with it: the app documents its offworld glyph vocabulary in three places — `vegavault.js`
:347 (*"capsule: offworld orbital records"*), :418 (*"Offworld keeps its own glyphs (crosshair /
capsule)"*) and D-048.1 (*"Offworld keeps `crosshair` / `capsule`"*) — and **none of them admit a
satellite at all.** The dead branch was the anomaly; removing it makes the code agree with the ADR
instead of quietly contradicting it.

**If an ISS record is ever added,** it gets the capsule like everything else unless this is revisited
deliberately. That is the intended reading of "one glyph per regime", not an oversight.

**Verified by running,** because this glyph had never rendered on the globe once: the data URL decodes
to the capsule path and paints 238 non-transparent px at 44×44 (a malformed glyph would have silently
removed the marker from all five tracks); all 5 tracks report capsule / 0 satellite through the real
`showAmbientOrbits({rearm:true})` route; the Moon keeps its crosshair and the cislunar capsule (D-050)
is untouched.

---

## D-054 — Orbit tracks are closed inertial polylines, not `path` graphics
**Status:** accepted · 2026-07-22

**Context.** Troy: *"make the earth orbit ones use complete orbits like the lunar one you just made;
and put the capsule glyph on it, it does not render now."* Both halves were real, and both had causes
that reading the code would not have found.

**Fault 1 — the samples were in the wrong frame.** `addSatelliteFromTLE` ran SGP4 output through
`eciToGeodetic()` → `Cartesian3.fromRadians()`, i.e. Earth-**fixed**. Earth turns ~22.5° during a
90-minute orbit, so one period of fixed-frame samples traces an open spiral, not a closed ellipse. It
only ever *looked* like an ellipse in the record view, because that view locks the camera to ICRF and
the lock hides the smear. At boot, with no lock, it was a spiral.

**Fault 2 — the arc was clipped by `availability`.** `leadTime`/`trailTime` were ±half a period against
a one-period availability window, so near either end of the loop the drawn arc ran off the window and
stopped. Measured mid-loop: `trailTime` reached ~39 minutes *before* `availability.start`.

**Decision.** Sample one period of real SGP4 in the **inertial** frame once, keep the points, and rotate
them to fixed per frame with `computeIcrfToFixedMatrix` — the same thing `showLunarRecord` does for the
Moon. The whole loop is drawn every frame, so it is complete in every camera mode, with no availability
window to clip it and no lead/trail arithmetic to get wrong.

**Consequences worth knowing.**
- Motion moved to `performance.now()`, so `viewer.clock` now drives **nothing** on the globe. The clock
  save/restore blocks in `clearAmbientOrbits` and `exitSpaceMode` were dead afterwards and were removed,
  along with the shared `maxPeriod` window that used to make four of the five tracks loop at a fifth
  mission's period.
- `orbitBoundingSphere` had to change with it. It sampled the marker across 64 JulianDates; a wall-clock
  property returns the same point for all of them, giving a radius-0 sphere and a camera flight into the
  middle of the planet. It now frames from the track's own geometry.

---

## D-055 — The orbit capsule ignores depth, because it was drawing nothing at all
**Status:** accepted · 2026-07-22 · completes D-053

**Context.** D-053 put the capsule glyph on every orbit track and claimed it verified. **That
verification was wrong** and is worth recording as a method failure, not just a bug. It asserted
`entity.billboard.image.getValue(t) === vvIconDataUrl('capsule')` — a **property read**. A property
being set says nothing about pixels reaching the screen.

**What measurement actually showed.** A pixel A/B around the marker's own projected point: **0 pixels**
changed when the billboard was hidden. `scene.pick` and `drillPick` at that point returned nothing.

**Root cause.** These are LOW orbits — Gemini VII sits at ~305 km, a radius of ~6,680 km against Earth's
6,371 km — so half of every track is behind the planet from any viewpoint. Cesium depth-tests billboards
by default (`disableDepthTestDistance = 0`), so the capsule was simply on the far side.

**Decision.** `disableDepthTestDistance = POSITIVE_INFINITY` on orbit-track billboards. This is the same
departure from the house idiom that D-050 made for the Moon, and the same justification: a record pin
that hides behind the globe is telling you it is on the other side of the world; a capsule that hides is
just missing. After the change the same A/B measured **509 px**.

**The rule this leaves behind.** *Every visual claim must be backed by a pixel or pick measurement.*
A property read is evidence that code ran, not that a user can see anything.

---

## D-056 — The route to the Moon is a DOM control, not a scene object
**Status:** accepted · 2026-07-22 · supersedes D-050

**Context.** D-050 built a cislunar ring as the globe's route to the lunar views. Troy replaced it the
same day: *"do away with the new lunar one and instead, just have a largish moon glyph off to the side
that triggers the flyto the moon instead of the orbit doing that."*

**Decision.** A `#moon-nav` button — lucide crescent at 34px against the 22px record markers, in the
established lunar putty — pinned to the top-right of the globe pane. Click routes through
`window.flyToGislink('GEO-OW-LO')`, the same destination a click on the Moon marker reaches, so there is
one route to the lunar view rather than two.

**Why DOM and not a Cesium entity.** D-050's own measurements are the argument. The ring was an entity,
and in the 70/30 portrait split it managed only **52%** on-screen, because the globe pane there is a
390×231 strip vertically shorter than Earth's own radius. **A navigation control that is sometimes
off-screen is not a control.** DOM is reachable at every viewport, costs nothing against the boot entity
budget (D-038), makes no coordinate claim at all (invariant 1), and D-044.1 already establishes that
chrome over the globe is DOM. It also sits outside the lunar hide sweep (D-057) for free.

**What was lost, honestly.** The ring's apoapsis tracked the Moon's true bearing, so it pointed at where
the Moon actually was. A fixed-position button says nothing about direction. That was the ring's one
genuinely honest property and it is gone; the trade was reliability, and it was the owner's call.

---

## D-057 — Earth goes dark while the Moon has the stage
**Status:** accepted · 2026-07-22

**Context.** Troy: *"today the earth features show through the moon when it comes into focus in front of
the earth; everything on earth should hide when we go to the moon."*

**Root cause, measured — and it is not what it looks like.** At the Moon (camera 419,822 km)
`scene.globe.show` was still `true`, and all 39 nation blobs, 6 source folders and the 572-entity
`region-world` layer projected **into** the canvas. At that range Earth is a few pixels across, so
everything anchored to it piles onto the same spot: a knot of folder glyphs sitting exactly where the
Moon should be. **No depth test was losing a fight** — the content was simply still being drawn.

**Decision.** `setEarthVisible(false)` on entering a lunar view, saving prior state: globe off, every
non-space entity hidden, every datasource hidden. The Moon marker and any armed orbit track are spared.
Restored in `exitSpaceMode`, which every route out already calls.

**The restore runs BEFORE `exitSpaceMode`'s early-return guard**, deliberately. Earth being hidden is the
one piece of state that must never survive that call — if it ever drifted out of step with `active`, the
guard would strand the user on a black screen with no way back.

**Only the lunar views call it.** Earth-orbit keeps its planet, because the orbit goes around it; Other
Space is framed with Earth deliberately in shot.

**Region layers are NOT touched, and that took a correction.** The first cut hid *every* datasource,
including `region-world` and its 572 terrain-clamped entities. D-035 forbids exactly that: for ground
geometry, neither `ds.show` nor per-entity `show` may flip, because Cesium's geometry updaters read
`show=false` as "disable the fill/outline", which drops the instance from its batch and re-tessellates
everything on the way back. Colour-alpha is the only rebuild-free channel there. The first verification
missed it — it proved the frame *looked* right and restored, and never measured the rebuild.

They need no hiding at all. **Measured at boot range, where Earth fills the pane:** the region layer
paints **74,391 px with the globe on and exactly 0 with it off**, and `drillPick` returns no region
entity at seven probe points with the globe off. Clamped geometry renders against the globe as its
classification target, so one boolean removes it — visually and for picking. Entity `show` flips on the
billboards are fine, being outside the retention rule by D-039 §5.

**The measurement had to move to do this.** At lunar range Earth is 26 px wide and the region layer's
contribution sits at the noise floor, which is why an attempt to settle it there was inconclusive. Test
where the signal is, not where the bug is.

**A harness lesson, recorded because it nearly produced a false failure.** The first verification
asserted the globe came back "identical to boot" and failed 3/8. The assertion was wrong, not the code:
navigating to a country is *supposed* to clear the ambient orbit track (D-038/D-040) and lazily load that
country's layers. The correct invariant is narrower — **nothing the sweep hid may still be hidden.**

---

## D-058 — Off-world buckets are real regions; one card template, three buckets
**Status:** accepted · 2026-07-22 · **partially supersedes D-033** (its off-world clause only)

**Context.** Troy: *"the offworld cards use a different template than other regional cards. it should use
the same one instead so it has the same records list and logic."* The observation was right; the
diagnosis needed correcting, and the fix was in the data, not the markup.

**What was actually happening.** There were two renderers in `$__custom_parent-message-handler.tid`:
`ensureRegionTiddler()` wrote two empty mount divs that four RawMarkup scripts hydrated, and
`materializeOffworldRegionCard()` wrote fully-baked HTML and **deliberately omitted `geo-code`**. That
omission was the whole switch — every regional hydrator keys on `geo-code` or the `Region` tag, so all
four declined. It was the same slot with the hydrators opted out, not a second template.

**The real blocker was data.** The 20 off-world records carried `region_code = NULL`, and `regions.json`
had zero `OW-*` keys. The buckets existed only as a runtime JS classifier, duplicated in two wiki files,
each carrying a "KEEP IN SYNC" comment. The regional card had nothing to query.

**Decision — promote the buckets to real regions.**
1. `owBucket` moves to `scripts/lib/ow-bucket.mjs`, ONE copy, running at **build time**. Both wiki
   duplicates deleted.
2. `build-uap-data.mjs` writes `regionCode` on off-world records — and **never `isoCountry`**, which
   would fold them into a country's totals and reports table.
3. `build-regions.mjs` emits `OW-EO`/`OW-LO`/`OW-LS` at `level: 'subregion'`, `parent: 'WORLD'`, with
   **no centroid and no bounds**. They are the only regions with no geometry, deliberately: there is
   nowhere on Earth to point at, and inventing one would be invariant 1 exactly.
4. The `GEO-OW-*` branch is deleted. The existing region regex already matched `GEO-OW-EO`
   (`[A-Z]{2}` = OW, `-[A-Z0-9]{1,3}` = -EO), so removing the branch was the entire routing change.

**`level: 'subregion'` is load-bearing, and was verified rather than assumed.** `vw_region_dashboard`'s
definition is not in the repo; read via `pg_get_viewdef`, it joins on
`CASE r.level WHEN 'world' THEN true WHEN 'country' THEN iso_country = geo_code ELSE region_code = geo_code END`.
Any non-world/non-country level lands in the catch-all `ELSE` and matches `region_code`. **No migration
was needed** — this was the single largest risk in the plan and it evaporated on reading the DDL.

**Three buckets, not four (Troy).** `OW-OS` "Other Space" held exactly one record — the Apollo 17
cislunar audio of 1972-12-07 — and a whole card for one record read as broken. It files under Lunar
Orbit now. Strictly the recording was made in cislunar space rather than lunar orbit; that precision is
traded for a card that does not look like a stub, and the trade is recorded here rather than hidden.

**The four blurbs are dropped (Troy).** They were the only content the off-world card had that the
regional template cannot express. Adding a `blurb` column to `regions` was the alternative and was
declined.

**This violated no invariant, and must not be described as if it did.** CLAUDE.md invariant 5 governs
RECORD cards (the `cardBody()` path); region cards are a third family that never reaches it. The case
for unifying was consistency and dead-code removal — about 90 lines deleted — not compliance.

**A build-script bug this surfaced.** `build-regions.mjs` counted regions *inside* the country guard
(`if (!r.iso) { unassigned++; continue; }`), so records with a region and no country never reached the
region counter and the off-world regions reported 0. Region counting is now independent of country.
For Earth this changes nothing — a `US-CA` record always carries iso `US` — and that was verified: the
rebuild added 3 keys and changed **0** existing ones.

---

## D-059 — The reports table has a compact mode below ten records
**Status:** accepted · 2026-07-22

**Context.** The regional reports table has a search box, two filter selects and a 12-row pager, built
for regions holding hundreds of records. Off-world cards hold 7, 7 and 6.

**Decision.** Below `COMPACT_MAX = 10` the table drops its filters, column headers and pager and renders
as a plain list. Three controls that filter nothing and a pager for a single page read as scaffolding.

**Keyed on the COUNT, not on the region** — deliberately. This arrived with the off-world work but is
not an off-world special case: most countries in the archive hold under ten records and every one had
the same problem. One rule, and small country cards improve for free.

**Guarded against two failure modes.** It only engages when the filters are empty, so (a) a search that
narrows a large region to 3 hits keeps the search box rather than having the control vanish under the
user mid-use, and (b) the mode cannot oscillate, since in compact mode the filters are hidden and the
returned total is always the unfiltered one.

---

## D-060 — Lists you can see replace pickers you had to open
**Status:** accepted · 2026-07-22 (evening)

**Context.** Troy: make the by-nation table "three columns that are just pill buttons with the flag,
country name, and the number of records"; add the off-world regions to it; "eliminate the choose
location button"; on country cards "list the subregions in 3 columns with counts, remove the
county/region picker"; and "remove the records list from the catalog card."

**Decisions.**
1. **The Catalogue's by-nation panel is a 3-column grid of pill buttons** (flag · name · count),
   count-descending, rendered by `$:/custom/vega-dashboard` from ONE cached fetch of every
   `vw_region_dashboard` row. The bar-chart rows are gone. **The three off-world regions ride in the
   same sorted order** — they are regions of incident like any other — wearing the regime glyphs from
   the card title bars (Lucide globe / moon, lunar putty), because there is no flag file for them and
   never will be: there is no country to have a flag OF, and inventing one would be a small lie.
2. **Country cards get the SAME grid over their subregions**, alphabetical (a place list, not a
   leaderboard), zero-count entries dimmed, state/département flags included (all 148 exist). The panel
   collapses on countries with no subregion rows.
3. **Both pickers are deleted, not hidden.** `$:/custom/region-picker` shrank from 255 lines to a
   hygiene script: hide the raw Region tag pill, hide the parent-code tags, relay geolocation. The
   grids are the picker now — the off-world section of the old dropdown had ALREADY become redundant
   the same day when the buckets became real regions (D-058).
4. **The Catalogue card carries no records list.** Paging 5,419 records twelve at a time on the world
   card answered no question a reader has at that altitude; the by-nation grid IS the world view, and
   each pill opens a card whose reports table carries the list meaningfully. Country/subregion/
   off-world cards keep their tables.

**Risk accepted, stated.** The nation grid now scales the Catalogue card's height with the country
count (42 pills ≈ 14 rows). At 96 French départements the subregion grid is ~32 rows — long, but it is
the card's actual content and the story river scrolls; the picker hid that length behind a click
without making it smaller.

---

## D-061 — Controls close the card from the bottom; the Oracle is a terminal strip
**Status:** accepted · 2026-07-22 (evening)

**Context.** Troy: move Applied Research (+children), Get Involved (+children) and In the News "to the
footer of the active/expanded card"; "put all of the footer buttons that appear with the chatbox as
footer buttons on the catalog card"; make the chat "a solid black terminal strip from edge to edge
across the wiki panel, with the chat input appearing as a command entry on an old terminal"; keep the
mascot on it at the Catalogue title-bar mascot's size; and swap that title-bar mascot to a close X
while the chat is open.

**Decisions.**
1. **`.vv-card-footer`** — a band appended to the card FRAME (after the body), created idempotently by
   whichever script reaches the card first (`region-pills` or `floating-footer`). AR / GI / News mount
   there; **Sources stays in the tag row**, which Troy did not ask to move. Institution cards get the
   same treatment for their News pill. The accordion's close-others scope widened from the container to
   the whole card, so one band at a time holds across both containers. Folded cards fold the footer
   (`:has(.tc-tiddler-body[hidden])`), mirroring the tag-row rule.
2. **Footer-anchored dropdowns flip upward.** `buildDropdown` anchors `position:fixed` menus at
   `top: r.bottom + 6` with no vertical clamp — correct for a pill near the top, off-screen for a pill
   at the bottom. Direction now follows where the button SITS (lower 45% of the viewport → anchor by
   `bottom`, growth goes up), decided WITHOUT measuring the menu: its rows load async, so at decision
   time it is only the "Loading…" stub and its height would lie. Clamped ≥ 8px.
3. **The old floating footer is retired.** Its six buttons (About/App/Help/Arcade/Terms/Credits) are the
   Catalogue card's footer now, in a full-width right-justified sub-row (`.vv-cat-links`) under the
   pills. The chat binding died with the strip — these are app chrome, visible whether or not the chat
   is up.
4. **The chat is a solid-black terminal strip** pinned edge-to-edge across the LIVE `#split-wiki` rect
   (a Split.js pane — read per open, plus a ResizeObserver for gutter drags; it used to anchor to the
   `display:none` FAB, which is why every open landed a 380px card at left:16/top:10). Bottom-anchored:
   a terminal reads bottom-up, and the top of the pane keeps the Catalogue title bar visible — which
   matters because that is where the close control lives. Input = amber `>` prompt + bare monospace
   entry on black with an amber caret; the box chrome went — on a terminal the LINE is the affordance.
   Black in both themes: a CRT does not have a light mode.
5. **The title-bar mascot is a toggle with honest state.** The shell already broadcasts
   `chat-open-state` on every open/close; the bridge mirrors it onto **`document.body`** (`vv-chat-open`)
   — a body class survives story-river re-renders where a class on the recreated span silently
   vanishes. CSS hides the img and draws a ✕ in the same 32px box (nothing reflows; the click target
   does not move). The click posts `close-chat` when open — a NEW, ADDITIVE shell message, because
   `open-chat` is open-only by design and three separate launchers rely on that; making it a toggle
   would have changed all three.
6. **The strip's mascot grew 26→32px** to match the title-bar mascot, and stays decorative
   (`pointer-events:none`) — closing is the X's job, one control per verb.

---

## D-062 — Two off-world buckets; the Moon round-trip is a pair of folder chips
**Status:** accepted · 2026-07-23 · partially supersedes D-058 (bucket count), completes D-056

**Context.** Troy: *"consolidate all lunar records. so we have 3 main types now — Earth Records, Earth
Orbit Records, and Lunar Records"*; the Moon button should be *"outlined in the folder shape"* with a
count; the Moon view needs an *"earth records"* twin; and clicking the Moon marker *"just moves the
earth which is far away so it makes the moon jump and disappear."*

**Decisions.**
1. **OW-LS folded into OW-LO, renamed 'Lunar Records' (13).** The orbit/surface split traded a pair of
   6–7 record cards for a distinction no reader asked for — imagery-vs-audio is already told by each
   record's format glyph. `owBucket` is two buckets now. Files + DB moved together (invariant 6);
   `newMints` 0; US/FR/WORLD totals untouched.
2. **The nav chips are folder-shaped** — the archive's own vocabulary: folder outline, a full-moon disc
   with maria (not the crescent; that stays the CARD glyph), the live count from the same regions.json
   the nation folders read, label LUNAR RECORDS. At the Moon it swaps for EARTH RECORDS (WORLD minus the
   two off-world buckets = 5,399), which flies home. Both sit at **z-index 4, deliberately UNDER the
   listing boards (z 5)** — the chip used to float over the research board's close button.
3. **Navigating to the lunar view while standing in it is a scene NO-OP.** The old path tore everything
   down first — `exitSpaceMode` removed `vv-moon` (it lives in `orbitEntities`), un-hid Earth, reset the
   deep-space look — then rebuilt it mid-flight: the jump-and-disappear Troy saw. `space.js` now tracks
   `activeMode` ('lunar'|'orbit'|null) and `showRegionSceneRaw` returns early when the destination is
   the mode it is already in. Verified: a second GEO-OW-LO keeps the SAME `vv-moon` entity.

---

## D-063 — The globe speaks one folder language, scaled to the ground it stands for
**Status:** accepted · 2026-07-23 · reverses D-055's depth override; extends D-038

**Decisions, all Troy's asks of 2026-07-23.**
1. **Source folders no longer draw at boot.** Two folder vocabularies (colored per-source chips + putty
   nation chips) on one globe read as clutter. The function survives for any future source view;
   arcade-globe's srcfolder sweep becomes a harmless no-op.
2. **Nation folders carry their country's FLAG and scale to its footprint.** The flag is inlined as a
   base64 data URI *inside* the folder SVG — an SVG loaded as an image refuses external hrefs, so a
   plain path silently renders an empty box. The putty moved from the billboard `color` tint INTO the
   art: a tint multiplies the whole image and turns red flag fields brown. Size = sqrt-mapped geometric
   mean of the country's bounds, clamped 26–60px (RU/US cap at 60; CH sits at 26) — uniform 52px chips
   drew Luxembourg as large as Russia.
3. **The orbit capsule is depth-tested again.** D-055 set `disableDepthTestDistance=∞` because the
   capsule measured 0 px — but the real fix was the closed-polyline rewrite (D-054). With the whole
   track always drawn, a capsule that ducks behind the planet reads as an object in orbit; one that
   shines through the globe reads as a rendering bug. Records: the LED (below) keeps ∞ — it marks the
   SELECTED record and must never be invisible.
4. **The open record's map target carries a slow-pulsing LED** — a point entity breathing 4→7px between
   theme cyan #99CCFF and purple #CC99CC over 2.6s, on `performance.now()` (immune to viewer.clock, the
   D-050 lesson). Position is a CallbackProperty over the marker's own position, so it rides the
   wander/drift for free. Added after `uapSelectedEntity = target`, removed at the TOP of
   `hideActiveUapMarker` before its early return — the one choke-point pair every selection path
   funnels through, and decoration must never outlive the state that justifies it.
5. **AOR records frame a named-command VIEW box instead of the 250 km pin shot.** The 82 combatant-
   command records carry no regionCode/isoCountry, so there is no outline to solo, and the wandering
   marker left frame before the old flight landed. `VV_AOR_VIEWS` maps CENTCOM/NORTHCOM/EUCOM/AFRICOM/
   INDOPACOM (+ 'Middle East', 'North America') to camera rectangles — **framing only**: nothing is
   painted, the record stays icon-only, no coordinate is asserted (invariant 1). The geojson now carries
   `locationName` per feature so the shell can match the name at click time.

---

## D-064 — The terminal is the machine; the card is the document
**Status:** accepted · 2026-07-23 · extends D-060/D-061

**The batch, each item Troy's.**
1. **AR / Get Involved / In the News are Catalogue-only.** On country and institution cards they
   repeated the same worldwide directories under a local title. While the chat terminal covers the
   Catalogue footer, the same buttons MIRROR to the bottom of the GLOBE pane (`#vv-globe-links`, z 4,
   under the boards): modals/news/research post same-window messages the shell already handles; Get
   Involved closes the terminal and opens the Catalogue's own band via a new `open-get-involved` wiki
   case — its content lives there and nowhere else.
2. **The chat terminal**: black from the FIRST paint (the loading-overlay override block still carried
   the glass-era slate and applied while the loader was up — the panel loaded slate and snapped to
   black); height 334→234; pinned to the SCREEN's bottom edge in every mode including both mobile
   orientations (the floating corner card and the landscape full-screen sheet are gone); the welcome is
   a row-by-row cascade — all seven tips as terminal lines, then the four quick-start buttons (one per
   row), then the note, each popping in at 160ms intervals via steps(1,end) (output ARRIVES, it does
   not fade). Mission line: "VegaVault is a free and fun Earth-based catalog of declassified UAP
   records to encourage curiosity, learning, and civic engagement." The title-bar close control is a
   labelled button now — ✕ CLOSE CHAT TERMINAL, cut like LOG IN, colored like the red close family.
3. **The source-text panel: black strip above, paper below.** The collapsed cue is a solid black
   terminal strip — `<// TRANSCRIBE RECORD: |` left-justified, amber, no underline (the vvDocRule blink
   died with the rule). This is NOT the 07-20 slate bar coming back: that put machine chrome over the
   paper's own header; this makes the strip the terminal and the page a document that comes down OUT of
   it — the page is deliberately narrower than the strip, and its first line sets in Special Elite a
   step larger, a typed form-header over the fill-in.
4. **An expanded record card wears the amber locate-fixed target in its title bar** — the same glyph
   its pin wears on the map, so the open card and its marker visibly answer each other; folded cards
   keep the format folder. Wikitext branch on `<<isFolded>>` — the title bar re-renders on fold, so no
   CSS state machinery.
5. **Re-expanding a region card re-flies the globe.** `$:/state/flyto-gislink` had NO consumer — two
   comments referenced "the watcher" and nobody ever wrote it; fold-actions set write-only dead state.
   The watcher now exists (parent-message-handler): fires on EXPAND only (fold-actions runs in both
   directions, and flying away from a card the user just closed would be backwards), honors
   `__fcSuppressFlyto`, deletes after consumption.
6. **Record-card hygiene**: the Canada "Crown copyright — facts + our own gloss" Detail row is gone
   (licensing metadata in a record field's clothes; the story still ships in the Agency tooltip and the
   panel courtesy note, where D-030's attribution actually lives). The Agency favicon moved to Google
   s2 (DuckDuckGo ip3 404s on collectionscanada.gc.ca and TiddlyWiki strips inline onerror — an
   invisible blank chip; s2 answers every host). Placeholder tiles are a uniform glitch wash (the
   3/4-blur + sharp sliver read as a corrupted file on a tile with no real image behind it; the sliver
   recipe STAYS on Tier-2 teasers, where it is D-036 disclosure doing its job), the type glyph sits
   bottom-right with no backing plate, and the NO PREVIEW tag is gone. The pseudo pre-topbar gained the
   Arcade pill + LED it was missing.

---

## D-065 — The Moon is a globe you can spin: the camera pivots on the Moon, not Earth
**Status:** accepted · 2026-07-23 · narrows D-047's lunar-nadir note (Troy's own later ask)

**Context.** Troy: *"can we do the moon as a different 'globe' with moon surface? so it has orbiting
capsules and can be spun like the earth? I told you that the moon flies off screen because it is
positioned by the globe and the globe is way far behind it so any little touch jumps the camera far
away from the moon image."*

**His diagnosis was exactly right, and it named the missing half of the earlier fix.** The visible Moon
was never the problem — Cesium's `scene.moon` has always been a real textured lunar sphere at true
scale and ephemeris position. The problem was the CAMERA: its pivot stayed at Earth's centre, 384,000
km behind the Moon, so every drag swung the view on an Earth-length arm — a one-degree rotation at that
radius is a ~6,700 km camera displacement relative to the Moon. The 07-23 morning guard stopped the
click-teardown flash; it did nothing for camera manipulation.

**Decisions.**
1. **`camera.lookAt(moonPos, offset)` on arrival** re-seats the pivot ON the Moon — the same
   transform-lock mechanic as the Earth-orbit ICRF view (D-047's carve-out; `constrainedAxis` is inert
   under a transform, so the two never fight). Drag now orbits the Moon; wheel zooms toward it.
   Measured: after four hard drags the Moon's centre projects at the IDENTICAL pixel (298,475), and the
   camera stays ~10,500 km from the Moon instead of swinging on the Earth arm. The pivot position is
   read once — with `viewer.clock` parked (all orbit motion is wall-clock since D-054), the Moon's
   Earth-fixed position is static, so a static transform cannot drift.
2. **A lunar zoom floor.** In pivot mode the controller's zoom floor measures from the PIVOT — the
   Moon's centre — and Earth's 100 m surface floor let the wheel drive the camera INSIDE the Moon
   (measured: 10,500 km → 0). `minimumZoomDistance` is raised to 2,140 km (radius 1,737 + ~400) on
   taking the pivot and restored to 100 m in `exitSpaceMode`.
3. **An ILLUSTRATIVE capsule orbit around the Moon** — the lunar twin of the Earth-orbit tracks, so the
   Moon-as-globe has the same life around it. The radius is a diagram (2.5 lunar radii; Apollo CSM
   parking orbits sat ~110 km up, which would hug the limb invisibly at globe framing) and the label
   says LUNAR ORBIT · ILLUSTRATIVE — the D-050 idiom, still the rule for drawn geometry that is not a
   measurement. Wall-clock lap; depth-tested (D-063): ducking behind the lunar sphere for the far half
   of the lap is what sells the orbit. Both entities live in `orbitEntities`, so `exitSpaceMode`
   removes them with the marker.
4. **The framing is NADIR (−90°), same as Earth.** An oblique −22° shipped for a few hours on the
   theory that a spinnable globe reads better as a body in space; Troy reversed it the same day
   ("make it nadir like the earth"), which re-aligns with D-047's original "90 degrees above globe OR
   MOON". The spin is unaffected — the pivot is the Moon at any pitch. One rule everywhere: nadir,
   with the Earth-orbit ICRF view as the single oblique exception.

5. **Full-round illumination (same day).** Earth looks uniformly lit because the globe IGNORES scene
   lighting (an unlit texture); scene.moon is honestly sun-lit, so half of it was in night — which at
   region-view framing just read as a broken black disc. While the lunar view is up, the scene light
   becomes a CAMERA HEADLIGHT (a DirectionalLight tracking camera.directionWC per frame): whatever face
   you spin to is the lit face. Globally safe — the globe ignores scene.light and no glTF models render
   here. Exit restores SunLight and `onlySunLighting`, so the ambient boot Moon (a distant dot) keeps
   its real phase. Measured: five samples across the disc all lit; SunLight verified restored.
6. **Arcade launches come home first (same day).** Launching a game from the lunar view started the
   board over a hidden Earth with the camera pivoting the Moon — "it got stuck." launch() now calls
   exitSpaceMode() + flyHome before the game takes the globe. Measured: launch from the Moon lands the
   game over Earth at boot altitude with the pivot released, and the light restores.

**Verified by measurement** (8/8 + 5/5 follow-up): pivot transform taken on arrival and released on exit
(`Matrix4.IDENTITY` both directions confirmed); Moon pixel-stationary under drag; camera distance sane;
capsule circling at ~1,350 km per 2 s; zoom floor honoured (10,500 → 2,140 km); ring + capsule removed
and Earth restored on EARTH RECORDS.

---

## D-066 — The Moon parked beside Earth: a permanent mini-world, not a mode
**Status:** accepted · 2026-07-23 · supersedes D-062's lunar nav chips; narrows D-065 §2/§3/§5

**Context.** Troy: *"put the orbit closer to the moon like the earth orbits are close to the earth.
make it so the moon has a folder on it and the items spread out as you zoom toward it like on earth.
use the same target glyph as the ones on earth just cyan instead of amber and do the same to the wiki
card title glyph for lunar... instead of a button, can the moon just be right next to earth?
earth-to-moon distance doesnt need to be to scale."*

**Decisions.**
1. **The Moon lives at 2.05e7 m from Earth's centre (3.22 Re) — real ephemeris bearing, true
   1,737 km radius, distance compressed ~19× and never claimed otherwise.** This is a navigation
   diagram in the D-049 sense, not a record coordinate: the RECORDS' positions are the real
   selenographic Apollo-site coordinates from offworld.json, drawn on the sphere's surface. Only the
   Earth–Moon gap is compressed, exactly what Troy licensed. At true scale the Moon was a
   sub-pixel dot 60 Re out and the "beside Earth" reading is impossible.
2. **The Moon is a place, not a mode.** Sphere, folder chip, orbit ring, and pins are PERSISTENT
   root-collection residents (like nation folders); the `#moon-nav`/`#earth-nav` DOM buttons
   (D-062) are gone. Navigation is the map itself: chip ⇄ pins by DistanceDisplayCondition at
   4.2e6 m, sphere and ring clickable (`GEO-OW-LO`), pins clickable (their record gislinks).
   `exitSpaceMode` no longer touches any of it.
3. **The sphere is a raw synchronous `Primitive`, and it is built only after
   `Transforms.computeIcrfToFixedMatrix` returns.** Three measured, invisible failures force both
   halves: static entity geometry never renders here (async workers never deliver with CDN-loaded
   Cesium — `ready:true`, zero pixels); dynamic entity geometry (CallbackProperty position) drops
   `ImageMaterialProperty` (white sphere); and a primitive built before the ICRF data streams in
   bakes the inertial-fallback position — half an Earth-rotation wrong — into its one-time
   modelMatrix while every CallbackProperty consumer self-heals. `initLunarWorld` self-retries at
   300 ms until the matrix exists; lights apply immediately (no flash of the real moon). Do not
   "simplify" the sphere back to an entity — both entity paths are proven dead ends in this app.
4. **The D-065 headlight is now PERMANENT and `scene.moon` is hidden for good.** A mini-moon at
   boot must be lit from every angle at boot; Earth's globe ignores `scene.light`, no glTF renders
   here, and two moons would be a lie. (D-065 §5's exit-restore of SunLight is superseded.)
5. **Camera numbers are MEASURED in the real 597 px pane, not derived.** Arrival pitch **+90°**
   (ENU up at the Moon points away from Earth; −90 parked the camera over the far side and every
   record — all near-side Apollo sites — hid behind the sphere). Handoff 4.2e6: all 13 pins inside
   the frame at the reveal. Zoom floor 3.9e6: 13/13 pins on screen at 3,900 km, 6 at 3,600, zero at
   3,300 — max zoom must not shed the records. Ring at 2.05e6 (~310 km up, the LEO look), still
   labelled ILLUSTRATIVE (D-050).
6. **Lunar records wear CYAN (#99CCFF) where Earth records wear amber** — map pins (locate-fixed
   target glyph) and expanded card title glyphs both, so a lunar card behaves and reads exactly
   like an Earth record card with one hue swapped.
7. **Texture: NASA SVS "CGI Moon Kit" LROC 1k, self-hosted** (`git/textures/lunar-lroc-1k.jpg`,
   136 KB, public domain — svs.gsfc.nasa.gov/4720). Self-hosted because WebGL fails cross-origin
   textures SILENTLY to white; 1k because Cesium's own moonSmall.jpg blurred out at the zoom floor.

**Verified by measurement (17/17 + 4/4):** sphere present AND textured by pixel samples (lit, grey,
varied, not white — the property-only harness passed 15/15 while the sphere was invisible, twice);
13 pins on screen at floor zoom; near-side facing dot 0.92; chip-first arrival; handoff honoured;
cyan pin + cyan card title; surface drill-picks resolve GEO-OW-LO at four points; pivot released and
world persistent after returning home.

---

## D-067 — The Moon is a camera companion: a HUD slot when roaming, a fixed visit when pivoting
**Status:** accepted · 2026-07-24 · supersedes D-066 §1 (ephemeris bearing) and §3's ICRF gate; extends §2
**Amended same day (Troy):** HUD range 1.35e7 → **2.4e7** — the Moon now sits BEYOND Earth ("a bit smaller, behind the earth") with a measured ~2° of sky off the limb at boot; corner fractions 0.74/0.70. §1's in-frame/yield/return mechanics unchanged.

**Context.** Troy, from his phone: *"on mobile, it is too difficult to find an nav to and around the
moon... can the moon be locked into the view always? like it moves with the camera so it is always in
the frame when zoomed far enough from earth? situated to look nice in a corner?"* D-066's real
ephemeris bearing meant the Moon could sit anywhere on a 360° circle — off-frame or behind Earth for
most boots, invisible on a 217 px mobile strip. A bearing nobody can perceive lost to a Moon nobody
could find.

**Decisions.**
1. **HUD mode (default):** the whole lunar world (sphere, folders, ring, pins) rides an upper-right
   corner slot — a ray through frustum fractions (0.60, 0.58) at a FIXED 13,500 km camera range, so
   the disc holds a constant ~7° and is IN FRAME AT BOOT on desktop and phone (measured both). An
   exponential lerp glides it; per-frame `Primitive.modelMatrix` moves the sphere (geometry baked
   at the origin — this also retires D-066's ICRF boot gate, since nothing reads the ephemeris).
   The slot YIELDS when its sightline is blocked by Earth (ray-sphere test) — zoomed into a country
   there is no Moon — and returns on pull-back. The near side still faces Earth (the tidal-lock
   frame recomputes from the anchor).
2. **Visit mode:** any lunar navigation freezes the world at 20,500 km from Earth's centre ALONG THE
   USER'S CURRENT SIGHTLINE to it, and the camera flies there. NOT the HUD slot itself: that can sit
   ~9,000 km from Earth's centre, and the +90° near-side arrival backs the camera 6,500 km
   Earth-ward of the target — from the HUD slot that is INSIDE the planet. Freezing at visit range
   preserves every D-066 measurement unchanged (handoff 4.2e6, zoom floor 3.9e6, pitch +90).
   `exitSpaceMode` releases the freeze; the Moon glides home to its corner.
3. **Honesty budget:** the sphere's radius and the pins' selenographic coordinates stay TRUE; the
   POSITION is now openly a UI slot (a diagram, D-049/D-050 class — the ring already says
   ILLUSTRATIVE, and no record coordinate depends on where the sphere floats). Invariant 1 governs
   records; it is untouched.
4. **The Earth-orbit world is persistent for the same reason** (initEarthOrbitWorld): one
   representative track + folder chip that survive navigation, height-gated below 4,500 km camera
   altitude. The attract-mode ambient set (showAmbientOrbits) still exists for the OW-EO card and
   now dedupes against the persistent track's TLE.

**Verified by measurement:** desktop 15/15 (corner projection at boot, rides pans/zoom-outs, yields
in-country, returns, visit at 20,500 km with camera outside Earth, textured pixels, 6/6 pins at
floor, surface picks, home resume) and on the physical phone (Moon on the 360×217 strip, visit lit,
all folders + counts).

---

## D-068 — The navigation epoch: the expanded card's asset is always flown to and left
**Status:** accepted · 2026-07-24 · ports fcATLAS's serializeNavigation; touches every camera path

**Context.** Troy: *"optimize flytos between cards, records, regions, etc, back and forth all
potential user paths to make sure the expanded/active card's gis asset is always flown to and left.
reference fcatlas for how you did this before."* A four-agent recon mapped both apps and produced a
16-item gap list; fcATLAS's core idea — one serialized navigation chain with a generation token,
latest wins — existed here for REGIONS only (serializeRegion). Records ran unserialized.

**Decisions (the contract, then the mechanisms).**
- **The contract:** whatever card is expanded, its gislink's asset is the camera's destination, and
  once landed the camera STAYS until the next navigation. No path may leave the two out of step.
- `showUapScene` runs under a shared **navigation epoch** (`vvSceneEpoch`); every await re-checks
  it, and `showRegionSceneRaw` bumps it so cross-engine bursts resolve latest-wins.
- `selectedEntityChanged`'s 200 m hop DEFERS to gislink markers — the designed record framing owns
  those flights.
- **Close-promotion:** closing the ACTIVE card expands the next survivor and emits ITS flight
  (story-order-manager); closing a background card emits nothing.
- **`history.state.fcFlyto` is stamped in flyToGislink itself** — every path records its target, so
  Back/Forward and the arcade's exit re-sync read the truth, not the last hash navigation.
- **Arcade:** off-world launches come home with `flyHome(0)` BEFORE the camera snapshot; exit
  re-flies the stamped target. (The 1 s flight put a mid-air point in the snapshot; restoring it
  parked the camera at a spot no navigation chose.)
- `suppressFlyto(gislink)` is scoped: only the echoed navigation is muted, never a user's expand of
  a different card. The flyto watcher retries once at 250 ms when a fold-state read lands inside
  story-order-manager's collapse batch — a late flight beats a missing one.
- Geolocation's delayed subregion hop checks `vvNavSeq` (synchronous flyToGislink entry counter)
  and yields to anything newer.
- Legacy dead ends were repaired, not preserved: location-search → GEO-US, pre-topbar Home →
  Catalogue + GEO-WORLD, `$__macros_autoFlyTo.js` deleted.

**Accepted, documented, not "fixed":** cluster clicks move the camera without opening a card (they
are a zoom affordance); the boot-grace attract exemption (D-046 class) can briefly leave the world
card over a drifting camera; a GOV: chip's first click frames the country while re-expanding the
same institution card flies to its pin — each card's OWN asset rule holds in both cases.

**Verified by measurement (8/8):** strip/footer swap, latest-wins on record bursts, region-over-
record bursts, close-promotion (survivor flown to and left), arcade home-instant + exit re-sync.

---

## D-069 — Focus discipline: the globe shows what the active card is about, and only that
**Status:** accepted · 2026-07-24 · reverses the reveal-survives-record behaviour verify-globe used to assert

**Context.** Troy: *"make it so the big nation folder goes away when the nation is opened displaying
the sunflowers and report targets, etc. and hide everything but the one target when a record is
selected unless it moves around a region those get the outlines"* — plus *"tapping earth when in
moon mode does not return to earth... the globe tap should bring it back."* Three symptoms of one
missing rule: the globe kept showing layers the active card had already superseded.

**Decisions.**
1. **A nation's folder stands down while its records are out.** Opening/revealing a country hides
   `vv-nation-<ISO>` (fitting a large country parks the camera above the folder's DDC near-bound,
   so the 60px chip used to sit on top of the very pins it had handed over to); clearing the reveal
   restores it.
2. **Solo-target mode: selecting a record hides every other marker** — revealed pins, always-visible
   institution pins, all nation folders — leaving the one target, its LED, and (for region-precision
   wanderers) the solo region outline. Restoration is a RECOMPUTE from `_vvRevealed` /
   `_vvAlwaysVisible`, not a saved list, and runs unconditionally at the top of hideActiveUapMarker
   (the one deselect funnel). The zoom-reveal sweep updates FLAGS only while solo is up — it used to
   land right after the record's own flight and re-show 250 pins over the solo.
3. **From the lunar view, any tap that reaches Earth comes home.** Open ocean and records-less
   countries fly GEO-WORLD (they used to resolve to NOTHING or a D3 toast, stranding the user at
   the Moon); a country with records navigates to its card, which exits the lunar view anyway.
4. **Found under the new checks and fixed in passing:** the agency favicon asked the icon service
   for OUR OWN infrastructure's favicon on records whose asset link rides the Supabase proxy
   (Chile) — a guaranteed 404 and a wrong provenance icon. Infrastructure hosts now render no icon.
   Also: the old `reveal-survives-record` harness check had been passing VACUOUSLY for days — it
   selected `CL-0001`, a gislink that does not exist, so "nothing changed" counted as success. The
   replacement (solo-target / solo-restores) selects a real record and asserts both directions.

**Verified by measurement:** verify-globe CLEAN (solo-target: 250 → 1 visible pin + 0 nation
folders during selection; solo-restores: 250 back after deselect), moon-HUD 17/17 (incl. the
Earth-tap return from the far side, landing on a records country), flyto+footer 8/8, arcade clean.

## D-070 — The public GitHub repo is a squashed snapshot with rights-risk paths excluded
**Status:** accepted · 2026-07-23/24 · owner-directed publish; exclusions are the session's compliance calls

**Context.** Troy created the `vegavault-io` GitHub account and asked for the open-source repo
(an OSC fiscal-hosting prerequisite, COMPLIANCE §7/§8). A pre-publication audit (CHANGELOG
2026-07-19) found rights-reserved source text tracked in the tree AND in all 87 commits of
history: the GEIPAN export xlsx (© CNES `Détails`/`Témoignage` narrative columns), Italy AM
extracted text, Google Places responses (redistribution restricted by Google's terms), raw
Wikipedia CC BY-SA extracts (copyleft under our MIT LICENSE), and the dropped Hatch dataset.

**Decision.** `github.com/vegavault-io/vegavault` carries a **single squashed "Initial public
release" commit** (from `main` @ 0e7e593) — NOT the private history — with those paths pruned,
plus `PERMISSION_EMAILS.md` withheld (unsent legal-strategy drafts + a named CNES employee's
personal email). The private GitLab repo keeps full history and remains `origin`/the deploy
source. Public-repo commits are authored `VegaVault <team@vegavault.io>`.

**Consequences.**
- **Never push the private history (or the excluded paths) to GitHub.** Deleting later does not
  un-publish: forks and GitHub's object store retain it. The exclusion list lives in the
  initial-release commit message and CHANGELOG "## Open".
- The public repo does not auto-update; on promotion to `main`, refresh it by re-archiving
  `main`, pruning the same paths, and pushing.
- Squashing costs public history/blame — accepted; provenance of the *records* is the product,
  not provenance of the code.
- Publishing does NOT fix the anon bulk-export of `uap_records.body_long*` (CHANGELOG "## Open"
  finding 1) — that is a production Supabase + client change, still open.

## D-071 — COMPLIANCE.md is the single compliance authority; other docs map to it
**Status:** accepted · 2026-07-24 · owner-directed docs consolidation

**Context.** Troy: compliance reasoning had been restated, with drift, across README, CONTRIBUTING (both),
CLAUDE.md, DATA.md §5, SOURCES.md, and the session banner. Several restatements were stale (facts-only
GEIPAN posture predating D-030, Hatch described as active, a hardcoded record count in the banner) and the
voice was subjective ("provenance over spectacle", "actual text", "our own gloss", rhetorical framing).

**Decision.** COMPLIANCE.md is rewritten as the one authority: model, rights buckets with the bucket-C
rationale recorded once, takedown, per-source obligations, software licences, repository policy (D-070),
attribution checklist, funding, known gaps (including the anon bulk-read gap, stated as a gap, not papered
over), reference links. Every other document links to COMPLIANCE.md instead of explaining rights.
Doc voice repo-wide: objective and directive, no em dashes, "summary"/"translation" instead of "gloss",
no unverifiable claims (a card does not "say why" it has no pin; it shows a location label).

**Consequences.**
- Do not re-inline compliance reasoning into other docs; add to COMPLIANCE.md and link.
- Do not restate the takedown contact outside the app About/Terms and COMPLIANCE.md §3.
- DECISIONS.md and CHANGELOG.md are history and are not retro-edited for voice.
- No document may claim per-record-only delivery until the anon bulk-read gap (COMPLIANCE.md §9) is fixed.
- SOURCES.md remains the register (verdicts, terms, counts, acquisition); COMPLIANCE.md §4 carries the
  obligations. A new source updates both.

---

## D-070 — ARCHIVIST is public; the product speaks one language (the 2026-07-24 UI batch)
**Status:** accepted · 2026-07-24 · reverses D-065 §1's free lunar spin; retires the Credits modal and the Applied Research parent

**Context.** Troy's ~25-item pass over the chat, footers, modals, cards and globe. The individually
notable decisions:

1. **The chat is open to anonymous visitors.** chat-agent's platform verify_jwt gate 401'd everyone
   without a session — the client's "trouble connecting" was an auth wall, not a fault. The gate is
   OFF (explicitly requested); the tradeoff is priced in: a per-IP sliding-window rate limit
   (12/min) inside the function, message length caps, and the model's own max_tokens. The function
   fronts a paid API; if abuse appears, tighten the limiter first, not the gate. The repo copy of
   the function must track deployments.
2. **The chat renders as a terminal, and the tutorial IS the controls.** No bubbles; user lines
   prompt-prefixed; agent in a distinct phosphor. The tutorial rows are the real location and save
   controls restyled from the topbar — pressing them acts. If a tutorial row cannot BE its control,
   it does not belong in the tutorial.
3. **Institutions is a section, not a dropdown.** A baked index card (INST-INDEX) in the Catalogue
   tile recipe; opening it is a globe SCENE (all markers out, tiers lifted, folders down) that the
   normal reveal lifecycle folds on the next navigation. Its pins are owned bySelection — the
   scene's own flyHome must not trigger the zoom-out teardown (measured failure, masked once by a
   dead render loop).
4. **Names: never an ellipsis on a nation.** Space-constrained UI swaps to the AUTHORITATIVE short
   form — ISO 3166-1 alpha-3 for nations, agency acronyms for the Country|Agency rows ('USA |
   AARO') — via data-short + overflow detection, not truncation. war-gov's agency is AARO now;
   blue-book keeps Department of War because that attribution is historical fact.
5. **One About.** Credits folded in; OpenCollective references removed everywhere until the
   collective actually exists; no em dashes; the modal opens with the same mission sentence the
   welcome message uses. Stale open-credits-modal messages route to About.
6. **The lunar visit is zoom-only** (reverses D-065 §1's "spin the Moon"): the near-side arrival
   shows every record, and free rotation only ever hid them (Troy: "you zoom in and see no
   markers"). Earth interaction is restored on exit.
7. **Reveal is a viewport SET, not a point** (extends D-069): every record-bearing nation
   intersecting the view (≤8) reveals, and each revealed nation's folder stands down.

**Trap canonized:** board panels hide #cesiumContainer and the render loop IDLES until the board's
own close path restores it. Anything — harness or feature — that hides a board without its close
function leaves the globe frozen: flights never complete, moveEnd never fires, and everything
DOM-side keeps passing. Assert on frameState.frameNumber advancing when in doubt.

**Verified by measurement:** 21/21 batch harness + 8/8 + 17/17 + verify-globe/-ui CLEAN + arcade
clean on desktop; 5/5 on the physical phone including a live ARCHIVIST tool-call round-trip.

## D-072 — Card body text is served per record by a SECURITY DEFINER RPC; the table's body columns leave the anon surface
**Status:** accepted · 2026-07-24 · closes COMPLIANCE §8's High gap (Open finding 1) once phase 2 lands

**Context.** COMPLIANCE §0.5 rests the GEIPAN EU-database-right argument on "per-record delivery,
no bulk export" — and the system as built did not satisfy it: `uap_records` carried `body_long` /
`body_long_en` as anon-SELECTable columns, so the whole © CNES C+D catalog came down in two
paginated requests (verified live 2026-07-23). `db-max-rows` caps a page, not the corpus.

**Decision.** Per-record delivery becomes a mechanism, not a claim:
1. `get_record_body(p_gislink)` — STABLE (PostgREST GET), SECURITY DEFINER (reads what anon
   cannot), one row by primary key, ACL set explicitly at creation (D-031). The FIRST
   deliberately anon-executable function; the seed/update RPCs stay `{postgres, service_role}`.
2. Phase 2 (after the RPC client is in production): anon/authenticated lose table-wide SELECT and
   get an explicit 38-column grant — everything except `body_long`, `body_long_en`. The three
   cheap `body_long_source/as_of/lang` flags stay readable: the sealed panel header needs
   presence + language before any click (CARD_COLS contract).
3. The ONLY client change is the seam: `fetchRecordBody` calls the RPC. Same response shape,
   both languages in one call (D-032's no-refetch toggle is preserved by construction).

**Why not the alternatives.** A column-less view for anon means migrating every reader and
keeping two surfaces in sync forever; an edge function adds a runtime and a cold start to the
hottest interactive path for the same privilege boundary the RPC draws in one place. The view
needs no change at all because `visible_uap_records` is `security_invoker = true` — base-table
column privileges govern it, and its one server-side consumer (chat-agent) holds the service key.

**Sequencing is part of the decision.** Preprod and production share one database (owner-accepted,
D-013-era), so the column revoke is global the instant it runs: RPC first, client to production
second, revoke third. Rollback is a one-line column re-grant, no deploy.

**Accepted residual.** A scraper can still walk the RPC one gislink at a time. That is per-record
delivery — the thing §0.5 promises — not bulk export; nothing serves a substantial part of the
corpus in one act. Rate limiting beyond `db-max-rows` was considered and deferred.

## D-073 — Blue Book NAID recovery: normalizer v2 + mandatory scan verification + rejectNaIds (amends D-014)
**Status:** accepted · 2026-07-24 · extends D-014, does not overturn it

**Context.** D-014 matched 320/553 Blue Book cards to their own NARA case file by normalized place+month
and left 233 on the honest series link. Reported as a bug ("a swath of cards go to id/597821"). Most of the
233 are genuinely absent from the digitized sanitized series (10,622 units < the 12,618-case program), but a
recoverable slice existed: our normalizer missed catalog spellings, and the ambiguous cases had never been
adjudicated against the scans.

**Decision.** Recover only what a record card proves, at day level, no guessing:
1. **Normalizer v2** extends the SAME deterministic tiers (place-month / fuzzy≤2 / city-month). New rules,
   each from a proven miss: period-as-comma before a full word ("Phoenix. Arizona"); `fld`→field, `apb`→air
   force base; and comma-less "«city» «state»" tails peel a trailing state token ("LOUISVILLE KY", "Hickam
   Field Hawaii"). Uniqueness is unchanged, so a bad normalization can only *fail* to match — never mint a
   wrong link.
2. **Every new match is verified against its NARA record-card scan before it ships.** v2's 24 auto-proposals
   ran 18 confirmed / 6 refuted (the card showed a different day); the ambiguous queue was adjudicated the
   same way (17 day-level assignments, 3 left unmatched, 6 still ambiguous). Same-file supporting documents
   (AF Form 112, teletypes, questionnaires) and microfilm frame order are admissible day-level evidence.
3. **`rejectNaIds`** (new field in `naid-overrides.json`): a scan-refuted (record, unit) pair is pinned so the
   deterministic tiers can never re-claim that unit on a later rerun. `naId:null` alone only suppressed the
   probables report — the tiers would happily re-match the refuted unit (measured: 6 v2 exacts were refuted).
   A record may reject one unit and still match a *different* one (BB-00232 rejected the 17-Sep Tucson unit
   and matched the 6-Sep one).

Result: 357 matched, 196 series-linked, each recovered case carrying a scan-transcribed body. Frozen/append-only
holds (0 existing matches changed).

**What is NOT recoverable, and why the count stops at 196.** The residual are absent from the digitized series,
not an OCR backlog — no scan exists to read. Confirmed exhaustively for the flagship Arrey NM case (Blue Book
Unknown #358, the C.B. Moore / White Sands theodolite sighting): zero units under any place, date, or keyword.
The incident-number hypothesis stays dead — catalog "Incident Number: 358" is a *Tucson* May-1949 case, and the
live crosswalk still reports 0/N agreement between NARA incident numbers and our NICAP case numbers. Nobody
retries incident-number matching without new evidence (D-014 stands).

**Consequence.** The recoverable tail is now worked, not just visible. Closing the last 196 needs NARA to
digitize more of the series (outside our control), or the official-701 rebuild for the 6 residual ambiguous
and the suspected-date-typo set — a separate, owner-scoped effort.

## D-074 — Every card's summary is a ~90-word factual paragraph; the body is the record (or a derived record for the thin tail)
**Status:** accepted · 2026-07-24 · owner-directed · scopes a reversal of D-030's "no synthetic text" for body-less records

**Context.** Summaries had drifted per source — a 15-word Blue Book template, a 64-char UK stub, the entire
937-char AARO assessment copied verbatim on war.gov (identical to its own body). The owner set one model:
the **summary** is a succinct factual paragraph (~90 words, shorter when the facts are genuinely thinner,
never padded), and the **expandable body** is the source record itself — or, where no real document exists,
a **derived record**.

**Decision.**
1. **Summaries (all 5,419).** Regenerated as ~90-word factual distillations of each record's own source
   text, on **Haiku 4.5** (distilling given text is low-reasoning; this was the cost lever — the whole
   corpus cost ~13M Haiku tokens vs a projected ~$200–450 on Opus). The prompt distinguishes sightings
   (who/what/where/when/disposition) from documents and correspondence (summarize what the file is, not an
   invented sighting), and enforces "less when there's less" — a bare catalogue stub gets one honest
   sentence. Packs are committed (facts are not copyrightable); pushed by `update_summaries` and overlaid
   into git/data.
2. **Derived transcriptions for the 200 body-less records** (196 Blue Book absent from NARA's digitized
   series + 4 UK). These get a body built from **real metadata + genuinely cited facts** (per-case research
   capped to the ~30–40 documented cases; the obscure remainder stay short and metadata-based). They are
   tagged `body_long_source='metadata-derived'` — a flag the renderer never surfaces, so the reader is not
   told "this is synthetic," but we can always find and redo them. **This reverses D-030's blanket "no
   AI-generated stand-in text" for the thin tail**, on the owner's explicit call. The guardrail held by the
   agent regardless: the derived body is assembled only from facts that are real and sourced — never
   invented witnesses, shapes, times, or conclusions — so it never tells the public that a government
   record says something it does not.

**Consequence.** Summary and body are now distinct registers everywhere: a short factual account vs the
document (or a cited derived account). D-030 still governs every record that HAS a real document; the
`metadata-derived` tag marks the deliberate exceptions. If the provenance framing of derived bodies is ever
revisited, that tag is the handle.

---

## D-075 — The Earth-orbit folder is a fixed HUD companion with an ILLUSTRATIVE ring; the real SGP4 orbit loads per record (reverses D-054)
**Status:** accepted · 2026-07-25 · owner-directed · **reverses D-054** (the honest mission-accurate boot orbit)

**Context.** Since D-054/D-067 the Earth-orbit folder rode a real, SGP4-propagated satellite track that
circled the whole globe — a deliberate "honest orbit" (illustrative, but mission-accurate). Two problems the
owner wanted fixed: (1) the folder swung around the globe and, on the far side, drew *through* the Earth
(the chip's `disableDepthTestDistance:Infinity` with no behind-globe check); (2) as a moving world-orbit it
never read as a stable, tappable affordance the way the Moon's screen-fixed HUD folder does.

**Decision (owner).** Make the Earth-orbit folder a **fixed HUD companion in the lower-left corner**, the
mirror of the Moon's screen-right slot, circled by a **decorative ILLUSTRATIVE ring + capsule** (the twin of
the lunar `addLunarOrbitRing`). The **real SGP4 orbit is not shown ambiently at all** anymore — it loads
**only when an individual orbital record card is opened** (`showOrbitalRecord`, unchanged). The **OW-EO
card** is illustrative-only: it no longer calls `showAmbientOrbits`, it just frames the persistent HUD
folder + ring. Off-world folders also now **scale with their record count** (`owFolderScale`) so a 6–7-record
bucket reads much smaller than a nation.

**Why this reverses D-054.** D-054 chose a real SGP4 ring for honesty. The owner's judgement: the ambient
boot orbit's honesty wasn't worth the behind-globe artifact and the moving-target folder, *and* the real
orbit is still available where it matters most — on the specific satellite's own record card. So the ambient
layer becomes a labelled ILLUSTRATIVE diagram; the mission-accurate track is per-record, on demand.

**Consequence.** `initEarthOrbitWorld` no longer mints the persistent SGP4 track (`vv-orbit-*` count is 0 at
boot); the folder anchors to a `cornerSlot`-driven `earthOrbitAnchor` and hides via the slot's Earth-clear
check (which structurally removes the behind-globe bug — a HUD in a clear slot can't draw through the globe).
New persistent entities `vv-earth-orbit-ring` / `vv-earth-orbit-capsule` live in `earthOrbitEnts`. Anyone
re-adding an ambient real orbit, or "restoring" the honest boot ring, should read this and D-054 first.
Exact lower-left placement, ring radius, and the folder-scale curve are visual tuning values, not decisions.

---

## D-076 — Map colour is two hues: amber record markers, cyan folders/clusters (reverses D-047)
**Status:** accepted · 2026-07-25 · owner-directed · **reverses D-047** (reporting-nation hue axis)

**Context.** D-047 gave each reporting nation a distinct marker hue (US amber, FR mauve, CA cyan, IT
periwinkle, GB red, CL gold) so a marker's colour said *who filed it* while its position said *where*. In
practice that meant six colours to keep, a legend to learn, and — after the 2026-07-25 target/folder work —
a muddle of hues competing with the amber target LED and the cyan off-world chips.

**Decision (owner).** Collapse to two colours: **amber for every national record marker**, **cyan for every
folder and cluster** (top-level nation flag folders, dynamic map clusters, agency source folders).
Institutions keep their own putty hue. The who-filed-it colour axis is retired; the source is still named on
every card and in the record list.

**Consequence.** `VV_REPORTER_COLORS` is gone; `vvReporterColor` returns amber for national layers and
`cfg.color` otherwise; `styleUapCluster`, `VV_SOURCE_FOLDERS`, and `vvNationFolderDataUrl` all draw cyan.
Anyone wanting per-nation hues back should read this and D-047 first. The selected-target amber highlight
(R3) is now redundant for national markers (already amber) but still distinguishes a selected institution.

---

## D-077 — The Moon spins again in visit mode; the lunar capsule drops its ILLUSTRATIVE caption
**Status:** accepted · 2026-07-25 · owner-directed · **restores D-065**, reverses the 2026-07-24 zoom-only lock

**Context.** D-065 gave the Moon a free spin in visit mode. On 2026-07-24 the owner asked for the opposite —
*"lock the moon so you cannot rotate it to make the markers go out of view when it is center"* — so
`showLunarRecord` set `enableRotate/enableTilt/enableLook = false` and the visit became zoom-only, always
facing the near side where the Apollo records are. On 2026-07-25 the owner asked for the spin back:
*"make it so it can be moved, spun not locked to the one part."*

**Decision (owner).** Visit mode is free to spin again: `enableRotate` and `enableTilt` are on, so dragging
orbits the camera around the Moon and the far side is reachable. `enableLook` stays **off** — it swings the
view direction instead of the pivot and only disorients. Arrival still faces the near side (pitch +90°), and
the measured 3.9e6 zoom floor and the folder ⇄ pin distance gates are unchanged. Separately, the
`ILLUSTRATIVE ORBIT` caption is removed from the lunar capsule: it hung over the Moon in visit mode. The
ring is still a diagram — the caveat remains on the Earth-orbit **record** labels (`showOrbitalRecord`),
where a reader could mistake a drawn arc for a real ephemeris.

**Consequence.** The known cost of the spin is exactly what the 2026-07-24 lock was protecting against: a
reader can rotate the near-side markers out of frame and has to drag back. That is accepted. Anyone tempted
to re-lock it should read this entry and D-065 first — it has now been flipped twice.

---

## D-078 — The shipped corpus has exactly one authority; SOURCES.md is an evaluation register, not a manifest
**Status:** accepted · 2026-07-25 · prompted by an external review that the docs misled

**Context.** An outside reviewer read the public repo and reported that the atlas ships a **Larry Hatch *U*
layer of 18,123 records — "roughly 70% of everything"** — and built its headline risk on it ("70% of the
atlas depends on unwritten permission"). Hatch was deleted from the product on **2026-07-14** (migration
`004_remove_hatch_hide_geipan`). The reviewer was not careless: `dataSets/SOURCES.md` still carried the
verdict `INGESTED` for Hatch, `README.md` links that file as the canonical *Source Register*, its verdict
vocabulary makes `INGESTED` mean "live", and it had no status or removal marker. Its count column also mixes
units, so Canada read as 5,493 (upstream *item pages*) rather than 2,357 shipped records, and Chile — which
does ship — was still marked `CONDITIONAL … when built`. The reviewer's table matched that file 7/7,
including the absence of Chile. The staleness had been logged as *"stale, minor"* in the CHANGELOG; it was
the single artifact that produced a wrong public assessment of the project.

**Decision.**
1. **One count authority: the Catalog card**, which reads `vw_region_dashboard` live. No document states a
   corpus total. `docs/DATA.md` and `docs/ARCHITECTURE.md` now say so and no longer defer counts to
   SOURCES.md; the `uap_records` row count is un-hardcoded.
2. **`dataSets/SOURCES.md` is an EVALUATION REGISTER, not a shipping manifest.** Every row must be true of
   the *product* at the moment it is read: a source that leaves the build leaves the register (Hatch's row is
   deleted, taking with it the "documented family permission" claim already removed from the README as
   false), and a source that ships is marked `INGESTED` with its **shipped record count** (Chile, 252).
   Where a count is an upstream unit (pages, files, cases), it is labelled as such next to the shipped count.
3. **Historical specs are banner-marked**, not silently left to read as current
   (`docs/specs/NORMALIZED_DASHBOARD_SPEC.md`).

**Consequence.** A doc that describes the corpus is now a release surface: removing a source means editing
the register in the same change, not "later". The `HAT-#####` gislink block stays retired-but-reserved
(invariant 3, ids are append-only), and the inert builder/crosswalk stay as recorded. If a future reader
finds a source listed here that is not in `select distinct source from uap_records`, that is a bug in this
file, not a feature of the product.

---

## D-079 — ARCHIVIST may only name records the archive holds; NUFORC and Hatch are permanently out
**Status:** accepted · 2026-07-25 · owner-directed · closes two recommendations from the 2026-07-25 external review

**Context.** The review's sharpest product risk was the assistant: an LLM answering questions about a
misinformation-saturated topic, on a product whose whole claim is source discipline. Two of its other
recommendations were to pursue written permission for **NUFORC** (~180k reports, would multiply the corpus)
and for **Hatch** (which it wrongly believed was 70% of the atlas — see D-078).

**Decision.**
1. **Record-id validation, enforced in the edge function.** The system prompt already said *"NEVER invent
   records, ids, dates, or statistics"*; that was instruction, not guarantee. `stripUnknownRecordIds()` now
   runs on the reply **before it is saved or streamed**: every `BB-/CAN-/CL-/GEI-/ITA-/UK-/WGV-/INST-` id is
   checked against `uap_records` / `institutions`, and anything the archive does not hold is replaced with
   `(unverified id removed)` and logged. If the check itself errors, the text passes through unchanged and
   the failure is logged loudly — we do not silently vouch for unverified ids.
   **Why it became urgent:** the same day, record ids in chat answers became *clickable links*. A
   hallucinated id would have rendered as a confident citation-shaped button that opens nothing. The feature
   raised the cost of the failure, so the guarantee had to become structural.
2. **NUFORC: `EXCLUDE`, permanently (owner).** Earlier notes deferred a written-consent request "until the
   platform is built". The platform is built; the request will **not** be sent. Its terms bar scraping and
   reproduction, and that settles it. The register no longer carries an outreach path.
3. **Hatch: out for good (owner).** Removed from the product 2026-07-14, row deleted from the register
   2026-07-25 (D-078), and **no permission will be sought**. The reviewer's "get it in writing — 70% depends
   on it" is moot: it is 0% of the corpus.

**Consequence.** Neither NUFORC nor Hatch is a live option; a future reviewer or session proposing them is
re-opening a settled owner decision and should be pointed here. The `HAT-#####` ids stay retired-but-reserved
(invariant 3). The validator is the one place that decides whether a named record is real — if the id
families ever change, update `RECORD_ID_RE` there and in the shell's `linkifyRecordIds`.

## D-080 — File tiles are branded by the record's AGENCY, never by whoever is hosting the bytes

**Context.** D-020 already said "brand by agency, not platform", but only NASA was actually treated
that way. Every other war-gov tile fell back to the HOST: `'DVIDS'` for video and audio (war.gov's
media is distributed through DoD's DVIDS) and `'war.gov'` for documents. Troy, 2026-07-25: *"make
sure dvids does not show anywhere; it should say the agency. i see it in thumbnail labels."*

A multi-agent sweep confirmed four user-visible surfaces, and refuted several plausible ones (every
DVIDS occurrence in `git/vegavaultwiki.html` is a JS comment inside a `<script>`, not rendered):

| Surface | Reach |
|---|---|
| Tile caption `Video (DVIDS)` | 66 single-media war-gov cards |
| In-pane viewer header (`data-viewer-title`) | 88 war-gov rows |
| Tile caption `Document (war.gov)` — a domain, not an agency | 80 cards |
| ARCHIVIST pasting `https://www.dvidshub.net/video/…` as visible link text | any chat reply citing a war-gov `source_url` |

**Decision.** `AGENCY_SHORT` maps the record's own `agency` to an acronym, and the tile says that.
Fallback is `AARO` — the office that runs the PURSUE release — so an agency-less row is still
attributable to a body rather than to a server. In the chat agent, the prompt forbids naming the
platform and `brandByAgency()` enforces it, rewriting any `dvidshub.net` URL to the DoW PURSUE
landing page (where the source pill already points, D-025). The filter runs before `saveMessage`,
not on the way out: the transcript is replayed verbatim on reload, so an outbound-only filter would
leak on the way back in.

**Why acronyms and not the agency's name.** The caption strip is 83–113px with
`text-overflow: ellipsis`. `Document (war.gov)` needed 142px and never painted its closing bracket
at ANY viewport width — spelling out "Office of the Director of National Intelligence" would have
been worse than what it replaced. The seven values are the complete set (`select agency, count(*)
from uap_records where source='war-gov' group by agency`).

**Not changed, deliberately.** The tile's hover tooltip is still the destination URL, so hovering a
war-gov video tile shows a dvidshub.net address. Troy asked for exactly that on 2026-07-24 ("it
should just have the url it goes to on hover"), and hiding where a link actually goes is worse than
naming the platform. Flagged rather than silently reversed.

---

## D-081 — The Case chip leaves inline layout; a line-height can never fix a baseline overhang

**Context.** Troy reported the Case chip's bottom border missing on 2026-07-24 ("missing its bottom
outline"). The fix shipped that day — `display: inline-block` + an explicit `line-height` — and on
2026-07-25 he reported it again ("case field needs a bottom edge outline line"). The border was
declared the whole time.

**Why the first fix could not work.** An inline-block still sits ON THE TEXT BASELINE. The chip's box
is `10.5px × 1.45` + 2px padding + 2px border ≈ 19.2px and hangs ~5.5–6px below its own baseline,
while the `dd`'s `13px/1.35` strut reserves ~5.4px under the baseline. The last ~1px — exactly the
border — fell outside the row box, and the next grid row (`gap: 3px`) painted over it. Adding
line-height changes the overhang; it cannot remove the baseline.

**Decision.** `.vv-card-grid dd:has(> .vv-card-eid)` becomes a flex container. A flex item has no
baseline alignment to overhang: its margin box is laid out whole and the grid row grows to contain
it. Scoped with `:has()` so other rows keep inline flow — Location's value and its round hint must
stay on one text line. `vertical-align: middle` remains as the no-`:has()` fallback.

**Rule this generalises to.** When a bordered box is clipped at one edge inside text, the question is
whether it is participating in baseline layout at all. Reach for the display mode, not the metrics.

---

## D-082 — A subregion wears a flag only if it has one of its own

**Context.** Troy, 2026-07-25: *"take the French flags off the French subregion buttons on the France
cards."* All 96 `git/flags/flag-FR-*.svg` are byte-identical to `flag-FR.svg` — one md5 across the
whole set. The France card was wearing the same tricolore 96 times.

**Decision.** `SUBREGION_FLAG_IS_JUST_THE_NATIONAL_FLAG = { FR: 1 }` drops the flag slot for that
country's subregion pills. US state flags are genuinely distinct (52 unique hashes) and stay. The
test before adding a country: `md5sum git/flags/flag-XX-*.svg | awk '{print $1}' | sort -u | wc -l`
— a result of 1 means every subregion shows the same picture.

Separately, the flag `error` handler now hides the whole 16px SLOT rather than just the `<img>`. Only
FR and US ship subregion flag files at all, so every other country's subregion pills were reserving
space for a picture that was never going to arrive and indenting their names against nothing.

**Consequence.** A flagless pill is narrow enough to pack more columns, so flagless subregion grids
use `auto-fill` instead of the fixed three. France went from 3 columns × 32 rows to 7 × 14.

---

## D-083 — When tiles would scroll, the row grows; the fields spread into it

**Context.** The card head is deliberately sized by the FIELDS, with the tile grid taken out of flow
so it cannot drive the height — sized the other way round, a 6-scan Canada record measured a 975px
dash. The shelf then scrolls when it does not fit. Troy, 2026-07-25: *"if there are multiple file
thumbnails on a record card, space the dashboard fields vertically so the files do not need to be
scrolled to see all of the thumbnails."*

**Decision.** `fitShelves()` measures the tile grid's `scrollHeight` against the shelf's
`clientHeight` and, when it overflows, sets a `min-height` on the head and stamps `.vv-shelf-fitted`,
which switches the field grid to `align-content: space-between`. The inversion still holds by
default; it is suspended only when it would hide content.

**Measured, not computed.** The tile grid is `auto-fill`, so its column count comes from the resolved
shelf width, which comes from how wide the reader has dragged the pane. No arithmetic survives a
drag. The pass clears its own previous `min-height` before measuring — otherwise the row keeps the
height it was given and can never shrink back when the tiles reflow into more columns.

---

## D-084 — The public mirror is refreshed by classifying the delta, not by re-applying the old exclusion list

**Status:** accepted · 2026-07-26 · owner-directed refresh; the classification is this session's compliance work

**Context.** Troy asked for the public repo to be mirrored. It turned out to be a snapshot of `main` @
0e7e593 (2026-07-18), eight days and 1,740 files behind the deploy source. That drift is what let an
outside reviewer assess the project from stale documents (D-078).

D-070 says to refresh by "re-archiving `main`, pruning the same paths, and pushing". Following that
literally would have published 1,740 files, and five of the categories in them **did not exist** when
the exclusion list was written. A five-way audit of the delta found:

| Bucket | Verdict |
|---|---|
| `git/thumbnails/teasers/` (1,098) | **Exclude.** 846 post-1975 Canada LAC (Crown copyright) + 252 Chile SEFAA. Bucket C rests on "displayed one record at a time"; a git repo is bulk delivery by construction. |
| `git/thumbnails/wargov/`, `ph/`, root SVGs (178) | Publish. §105 public domain and our own synthetic artwork. |
| `dataSets/uap/summaries/` + committed packs | Publish. VegaVault-authored English, already shipping in `git/data/uap-*.json`. |
| `scripts/cache/dvids/` (85) | Publish. Not an API payload: four fields per file, all bare URL strings. Survived two adversarial challenges. |
| `dataSets/sources/*` | Exclude, except `italy-am/curated-cases.json` and `pdf-manifest.json`. |
| `scripts/fetch-uk-images.mjs` + its migration | Withhold while the TNA licence enquiry is open. |

**Decision.** Refreshing the mirror means computing the delta against the published tree and classifying
every bucket in it on its own terms. **Absence from the exclusion list is not clearance**; the list is
dated to the tree it was written against. COMPLIANCE §6 now prunes by named path, records that fact
about itself, and carries a standing rule that nothing automating an authenticated third-party session
is ever published or committed.

**Consequences.**
- The audit is not optional overhead. It found a rights-reserved category (`teasers/`) that a literal
  reading of D-070 would have published irreversibly.
- Excluding `teasers/` costs nothing operationally: GitHub is not the deploy source, so the app is
  unaffected and only a clone's tiles are missing, and a clone cannot run without credentials anyway.
- The audit also found three statements in COMPLIANCE that had become false (the no-re-hosting rule,
  the UK TNA row, the card-body-packs line). Corrected in the same pass. A compliance document that
  describes something the code no longer does is worse than no document.
- `git/thumbnails/teasers/` and the UK page-image code remain the owner's call to publish later.

---
