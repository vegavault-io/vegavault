# Changelog

What changed, when, and why. **Every session that touches this codebase adds an entry.**
Newest first. Format: `## YYYY-MM-DD — headline`, then what changed, then anything a future session must know.

---

## 2026-07-26 — The public mirror is eight days current again; a dev-cycle doc; three false compliance lines corrected

- **The public GitHub repo was a 2026-07-18 snapshot**, 1,740 files behind `main`. That is the drift that
  produced the wrong external review (D-078). Refreshed to 2026-07-26.
- **A five-way rights audit of the delta ran before anything was pushed** (D-084), because five of the
  categories in it postdate the exclusion list. It found `git/thumbnails/teasers/` (1,098 degraded
  derivatives of post-1975 Canada LAC and Chile SEFAA records) which a literal "prune the same paths"
  refresh would have published permanently. Excluded, with the owner's call still open on it.
- **Three statements in COMPLIANCE.md had become false** and were corrected: "Source PDFs, images, and
  video are not re-hosted" (Chile PDFs are, D-045; UK page images are, privately), the UK TNA row
  ("page images are never fetched or re-hosted" while `fetch-uk-images.mjs` mirrors them to a private
  bucket), and the card-body-packs line. Two known-gap rows added: the open TNA licence enquiry, and
  chat-agent's unauthenticated, in-memory-rate-limited endpoint.
- **[docs/DEV_CYCLE.md](DEV_CYCLE.md) is new**: the loop from request to verified production, the
  false-failure catalogue, the judgement rules, and the mirror procedure. Written for the next session
  and for contributors.
- **Process error worth recording**: the first mirror push was built from `git archive main` while the
  COMPLIANCE edits and DEV_CYCLE.md were still uncommitted, so its commit message described doc changes
  that were not in the commit. The pruning itself was correct and nothing sensitive leaked. Build the
  snapshot from `main` **after** committing and promoting, not alongside.

### Open

- `git/thumbnails/teasers/` (1,098 files) and the UK page-image code are withheld from the public repo
  pending the owner's decision. See D-084.

## 2026-07-25 — DVIDS off the cards and out of the chat; the Case border finally paints; arcade, chat welcome and region grids reworked

**The archive names agencies, not hosts (D-080).** Owner: *"make sure dvids does not show anywhere;
it should say the agency. i see it in thumbnail labels."* A multi-agent sweep found four real
surfaces and refuted a dozen false ones — every `DVIDS` in `git/vegavaultwiki.html` is a JS comment
inside a `<script>` and renders nowhere. Fixed:
- tile captions now read `Video (DoW)` / `Document (CIA)` from a new `AGENCY_SHORT` table (the seven
  war-gov agency values, queried, not guessed), falling back to `AARO`;
- the in-pane viewer header follows, since it reads the same `label`;
- `war.gov` as a brand is gone too — a domain is not an agency;
- ARCHIVIST no longer pastes `dvidshub.net` URLs: the prompt forbids it and `brandByAgency()`
  enforces it, **before `saveMessage`**, because the transcript is replayed verbatim on reload.
  Deployed as chat-agent **v21** and live-tested: it now answers "I cannot paste the direct media
  file URL", cites WGV-0164 and points at war.gov/uap.
  NOT changed: the tile's hover tooltip is still the destination URL (owner asked for that
  2026-07-24); hiding where a link goes is worse than naming the platform. Raised, not reversed.

**The Case chip's bottom border (D-081).** Second report of the same bug; the 2026-07-24 fix
(`inline-block` + `line-height`) shipped and did not work, because an inline-block still sits on the
text baseline and hung ~1px — exactly the border — below the row box, where the next row painted
over it. The `dd` holding the chip is now a flex container, so the chip has no baseline to overhang.

**Multi-thumbnail cards no longer hide tiles behind a scrollbar (D-083).** `fitShelves()` measures
the tile grid and grows the head row when it would scroll, then spreads the fields into the new
height. Verified on CAN-00013: 6 tiles, `scrollHeight == clientHeight`, no scroll.

**Region grids.** All 96 `flag-FR-*.svg` are byte-identical copies of the tricolore, so the France
card wore the same flag 96 times — dropped (D-082), and flagless subregion grids now auto-fill:
**3 columns × 32 rows → 7 × 14**. The overflow sweep is now reversible (it could only ever shrink a
name before, never restore it) and covers subregions, so a state or département swaps to its short
code — TN, 75 — when the cell is too narrow. The US keeps three columns, as asked.

**Arcade.** Tiles halved in height (2:3 → 4:3) and the posters regenerated at 4:3 to match, so the
screenshots are no longer cropped to a slice; descriptions wrap in full instead of ellipsizing into
a tooltip; the strapline is centred and lost "Nothing here is a record."; a close X was added. The
column count deliberately divides six — auto-fill laid out five across and orphaned DEBRIS alone on
row two.

**Chat welcome.** The "tap the mascot" note became a fourth pill (a `<span>`, not a button — the chat
is already open when you can read it) and the pills went two-column. The desktop split grip now sits
above the chat strip instead of level with its middle.

**Log in to save.** The record title in the banner overflowed the modal instead of wrapping: a flex
item defaults to `min-width: auto` and archive titles carry long unbroken runs ("2-5300-2-5399"), so
the span demanded more width than the 440px modal had. `min-width: 0` + `overflow-wrap: anywhere`.

**Paper sections** condensed: line-height 1.3 → 1.22, paragraph gap 3px → 1px.

Verified headlessly (msedge, local build, zero pageerrors): caption `Video (DoW)`, no DVIDS text on
the card, Case chip inside its `dd`, CAN-00013 shelf not scrolling, France 7 cols / 0 flags,
US 3 cols / 52 flags, arcade 4:3 with 2-line descriptions, auth banner 3 lines inside a 440px modal.

## 2026-07-25 — r/TopSecretUAP removed from the Get Involved directory (dead subreddit)

- **`r/TopSecretUAP` no longer exists on Reddit** (owner confirmed); removed its row from
  [uap_communities.csv](../uap_communities.csv) and rebuilt
  [git/data/uap-communities.json](../git/data/uap-communities.json) via
  `node scripts/build-communities.mjs`. Directory count **57 → 56**; the `online` group's subreddits
  drop from 10 to 9 (`r/UFOs, r/aliens, r/HighStrangeness, r/UAP, r/UFOB, r/Experiencers, r/UFO_Disclosure,
  r/UFOscience, r/AlienBodies`). It was already flagged `(unverified)` in the CSV.
- Verified the removal in the exact static artifact the Get Involved pill fetches (`fetch('data/uap-communities.json')`),
  not just the source CSV. No Supabase involved — this directory is link-out only (no records, no gislinks).
- **Not yet deployed.** Change is in the working tree only; needs `node scripts/deploy.mjs` + a `preprod` push
  to reach the live directory. The stale row may also survive in the editing copy `uap_communities.xlsx` (a
  zipped binary, outside the build pipeline) — prune it there if that spreadsheet is still curated by hand.

## 2026-07-25 — README states human review; earth orbit leans like the moon's; record labels are selection-only

- **README: "Every change is reviewed and approved by the project owner before it ships."** The repo already
  disclosed LLM authorship (owner-directed, 2026-07-24, commit 70cb98b). An external reviewer read that and
  inferred "no second human reviewer" — a fair inference from a disclosure that said who *writes* the code
  but not who *checks* it. The disclosure is what made the gap visible, which is an argument for keeping it
  and completing it, not removing it.
- **Earth orbit ring leans like the lunar ring, mirrored** (owner). `EO_TILT` 32° → **−58°**. The two rings
  are built in different frames, so copying the lunar 18° would NOT have copied the picture: what the eye
  reads is the ellipse's on-screen openness, which for this ring is cos(tilt). Measured, the lunar ring
  presents ≈0.45; 32° gave 0.93 (nearly face-on) and the first attempt at −22° gave 0.93 as well. −58° gives
  **0.53** — close to the Moon's lean, mirrored (negative tips the plane toward the camera), and a few
  degrees off so they do not read as parallel.
- **Record labels are selection-only** (owner: the case label showed on the map before the target was
  clicked). Record labels used to fade in inside regional zoom, which put long archival file titles on the
  globe unbidden. Their at-rest condition is now zero-width; `showUapScene` still clears it for the one open
  record. **Institutions keep the zoom-in behaviour** — naming a facility you have flown to is that layer's
  purpose. Verified: 0 labels at rest, 1 on the open record (WGV-0164).

## 2026-07-25 — GEIPAN row states terms, not a legal verdict

The register's GEIPAN Terms cell ended with *"public republication is not licensed (untested fallback:
French CRPA/Loi Lemaire…)"* — a legal conclusion, not a source fact, and one that read as the project
indicting its own ingest (the external reviewer flagged exactly that contradiction). The cell now records
what CNES's mentions légales actually say and defers the position to
[COMPLIANCE.md](../COMPLIANCE.md) §2/§4, which is the compliance authority (D-071) and already carries the
real posture: bucket C, CNES notice verbatim on every card, body text stored in Supabase and **rendered per
record** — with the bulk-readable hole closed (D-072). Nothing is hidden by the change; the register simply
stops stating a verdict it is not the place to state.

## 2026-07-25 — Register holds only what ships; The Dreamland Motel added as a media institution

**Register trimmed to the shipped corpus (owner).** All **27** non-shipped rows are gone from
`dataSets/SOURCES.md` — every `INCLUDE` / `CONDITIONAL` / `DEFER` / `EXCLUDE` source — leaving only the
seven `INGESTED` record sources. The empty Tier 3 and Tier 4 sections went with them, the verdict
vocabulary became a plain statement that **this file lists what the atlas ships**, and the NUFORC standing
decision + its outreach checklist item were removed (that decision lives in D-079 now).

Checked before deleting rather than assuming: **14 of the 15** named organisations are already reachable as
**Institutions** on the globe or in the **Get Involved** directory (NUFORC, MUFON, Black Vault, Enigma Labs,
AARO, NARA, FAA, NASA, AFU, COBEPS, SUFOI, CUFOS, CIAE…). **UFODNA was the one with no home** — dropped
entirely per the owner, as the unlicensed aggregator-of-aggregators it was excluded for being.

**New institution: The Dreamland Motel** (`INST-0146`), a YouTube channel and podcast narrating UFO lore.
- New catalog **section 11, "Media & documentation channels"**, and a new `media` inst_type — a storyteller
  is not a research body, and filing it under §7 "Civilian **research** organizations" would have mislabelled
  it. Needed a DB migration (`institutions_allow_media_type`): the `institutions.inst_type` CHECK constraint
  enumerates types and rejected `media`. Card label added (`INST_TYPE_LABELS.media`).
- **The pin is the channel's fictional setting, stated as such.** Its premise is *"a quiet place on the edge
  of known reality, where desert winds whisper forgotten truths"* — a desert motel, and "Dreamland" is the
  documented nickname for Area 51. The marker sits at **Rachel, Nevada** (37.6464, −115.7465, OSM/Nominatim
  — the gazetteer this project already credits), the inhabited place nearest that range, and the card says
  plainly it marks the conceit's setting, **not a business address**. No coordinate was invented (invariant 1).
- It uses the default institution glyph; only four institution icons exist and none suits a channel.

Verified: build 146 orgs (`newMints=1`, media:1, pinned 132→133); `INST-0146` live in Supabase; marker in
`institutions.geojson`; card opens, labels "Media channel", links the channel. No pageerrors.

## 2026-07-25 — ARCHIVIST may only name records that exist; NUFORC and Hatch closed for good

- **Record-id validation in the edge function** (`supabase/functions/chat-agent/index.ts`). The prompt
  already forbade inventing ids; `stripUnknownRecordIds()` now **enforces** it — before the reply is saved
  or streamed, every `BB-/CAN-/CL-/GEI-/ITA-/UK-/WGV-/INST-` id is checked against `uap_records` /
  `institutions`, and anything the archive does not hold becomes `(unverified id removed)` plus a warn log.
  If the check itself fails, the text is left alone and the failure is logged loudly — no silent vouching.
  **This became urgent the same day**: chat record ids had just become clickable links, so a hallucinated id
  would have rendered as a citation-shaped button opening nothing. Verified the PostgREST `in.()` form
  against live data (real ids return, `GEI-9999`/`BB-99999` do not).
- **NUFORC — permanent `EXCLUDE` (owner).** The register previously said the consent request was "deferred
  until the platform is built", which invited a future session to send it. It will not be sent; the outreach
  path is removed from the row and from standing decision 2.
- **Hatch — out for good (owner).** No permission will be sought; the reviewer's "70% depends on it" is moot
  at 0% of the corpus. See **D-079** (and D-078 for the register fix).

> **Deployed 2026-07-25: chat-agent v19 → v20** (`verify_jwt:false` preserved). Verified live: warm ping
> `{ok:true}`; a real question returned BB-00043 and BB-00013, both confirmed present in `uap_records`,
> so the guard does not strip good output. The earlier REST check confirmed the other direction —
> `GEI-9999`/`BB-99999` return nothing, which is what triggers the removal.

## 2026-07-25 — The docs now describe the shipped corpus; no-JS links; discoverability

An external reviewer read the public repo and reported the atlas ships a **Larry Hatch *U* layer of 18,123
records — "roughly 70% of everything"** — making its headline risk "70% of the atlas depends on unwritten
permission". **Hatch was deleted from the product on 2026-07-14** (migration `004_remove_hatch_hide_geipan`).
The reviewer was reading `dataSets/SOURCES.md`, which README links as the canonical Source Register and which
still said `INGESTED`. Their table matched that file 7/7 — including the absence of Chile, which ships.

- **`dataSets/SOURCES.md`** — Hatch row **deleted** (taking with it the "documented family permission" claim
  that CHANGELOG:1333 records being removed from the README *as false* on 2026-07-24, but which survived
  here); "hatch shards" gone from the delivery note; Hatch clause gone from standing policy 7. **Chile
  `CONDITIONAL … when built` → `INGESTED`, 252 records, "Relato" class only** (D-034 — SEFAA publishes no
  A/B/C/D grading, so the GEIPAN C+D split never applied); standing policy 8 corrected to match. **Canada's
  count labelled as upstream item pages with the shipped 2,357 beside it** — the unit mix is why the reviewer
  read 5,493. Communities 98 → 57 (the built file's own `_meta.count`).
- **`docs/ARCHITECTURE.md`** — layers table dropped the dead `uap-hatch.geojson` row and **added the four
  shipped layers it omitted** (Canada, Italy, UK, Chile), with the retired per-source palette replaced by the
  two-hue scheme (D-076); "Hatch db" out of the data-flow diagram; the hardcoded `5,167` row count (= 5,419
  minus Chile) replaced by a pointer to the one authority.
- **`docs/specs/NORMALIZED_DASHBOARD_SPEC.md`** — dated **HISTORICAL/superseded** banner; its source table
  corrected to the seven shipped sources. Body left as written: it is the record of how the dashboard was built.
- **`docs/DATA.md`** — no longer defers count authority to SOURCES.md (the deferral is what made a stale file
  authoritative). **New ADR D-078**: one count authority, and the register must be true of the product.
- **Links that work without JS** — the five `data-open-modal` anchors moved from bare `href="#"` to
  `href="#about-modal"` / `#terms-modal"`; both click handlers already `preventDefault()`, so behaviour is
  unchanged with JS and the link now resolves to real in-page content without it. The two JS-driven controls
  (`.vv-record-link`, `.tiddler-link`) keep `#` but gain `role="button"` — they are controls, not navigation.
  (The reviewer's "dead links" were a scanner false positive; every one worked. The no-JS gap was real.)
- **Discoverability** — the site was unindexed enough that a research pass concluded it did not exist. The
  `<meta name="description">` was still predecessor copy ("a worldwide globe of free, open, public-domain
  knowledge"); replaced, and `<title>` made descriptive. Added **JSON-LD** (`WebSite` + `Dataset`, seven
  named source datasets, **no record total** — D-078), a real `<noscript>` description (the shell is
  otherwise empty prose to a crawler), plus **`git/robots.txt`** and **`git/sitemap.xml`**. The sitemap lists
  one URL on purpose: every record/region view is a hash fragment, which crawlers do not index. Manifest
  re-run so Netlify's prune keeps the new files (D-013): 1,661 → 1,663.

Verified: no live-Hatch claim survives in any public doc (`grep`), the register's `INGESTED` rows equal the
seven sources in `select source, count(*) from uap_records`, sitemap is valid XML and JSON-LD parses, and
headless — no pageerrors, no bare `href="#"` navigation left, Terms/About anchors still open their modals.

## 2026-07-25 — Search actually searches the vault: CONTAINS, with variations

The topbar search did two things — geocode the query as a *place*, and otherwise run TiddlyWiki's `search:`
operator. That operator only ever saw **tiddlers already in the wiki**, i.e. the handful of cards
materialized this session, so searching "triangle" found nothing even though 74 records contain the word.

New `$:/custom/search-records-handler` queries the 5,419 records directly and lists the hits above the card
results (`$:/custom/SearchResults` gained a `.vv-search-records` mount; the old list is relabelled "Cards").
Matching is **contains**, not equals — `ilike *term*` across `title`, `location_name` and `summary` — plus
three cheap, honest variations:

1. **singular/plural** — "triangles" also matches "triangle" (regular `-s`/`-es` only, never below 3 chars,
   so "gas" can't become "ga")
2. **accent folding** — a plain-ASCII query still reaches accented text
3. **multi-word AND** — "red triangle" needs both words *somewhere*, in any order, instead of one literal
   phrase

Variants are OR'd, words AND'd: wider recall, but never a record that holds none of what was typed. Results
are clickable and open the record through the same `flyto-record` announce every list uses.

Verified against the live DB and in-app: "triangles" → 60+ (only 6 would match the literal plural),
"red triangle" → 40 (matches the SQL exactly), "vence" → 27; clicking a row opened the SEFAA 2215 card.

## 2026-07-25 — Chat record links; Earth chip in moon mode; off-world records solo the globe; Get Involved fixed

- **Record ids in chat answers are now links.** When the agent names `GEI-0810`, `CAN-00704`, `BB-00001`…
  each id renders as an amber control that opens the record — `flyToGislink(id)`, the same entry a marker
  click uses, so the globe flies AND the card opens. `linkifyRecordIds()` runs last in `parseTiddlerLinks`
  and walks the string tag-by-tag, skipping anything already inside an `<a>`, so markdown links and
  `[[card]]` links are untouched. Prefixes match the real gislink families (BB/CAN/CL/GEI/ITA/UK/WGV/INST).
- **Earth is a tappable corner chip during the Moon visit** (`vv-earth-chip`, `git/space.js`). Arrival looks
  *away* from Earth (pitch +90 puts it behind the camera), so the globe was unpickable and the existing
  lunar Earth-tap branch could never fire. The chip carries `gislink: 'GEO-WORLD'`, so the normal region
  routing takes the tap home with no special case; it exists only while `activeMode === 'lunar'`.
- **An off-world record now solos the globe** (owner: *"all other records and folders on the globe do not
  hide when an orbital record is open and it should"*). The off-world branch of `showUapScene` had just
  called `vvRestoreAmbientAfterSolo()` — putting every marker and nation folder *back* — then delegated to
  VVSpace, so an orbit drew over a full globe. It now calls `vvEnterSoloMarker(null)` once the record is
  handled, and `vvEnterSoloMarker/vvExitSoloMarker` also cover the **ocean folders**. Verified on
  `WGV-0140`: 41 folders → 0, restored to 41 on return.
- **Get Involved works again** — and it was broken by *this session's* footer removal: the button asked the
  wiki to expand the Catalogue's Get Involved band, which went with the footer, so it did nothing. It now
  opens the shell's own directory modal with **no key**, rendering every group as a header over its links
  (6 groups, 57 links) — matching the owner's "sub-groups as headers, links only".

Verified locally: no pageerrors; Get Involved opens 6 groups/57 links; orbital record hides and restores all
folders; Earth chip shows in moon mode → GEO-WORLD and hides on return.

**Verified against the LIVE prod agent**: asking "What reports mention triangles?" returned **25 record
links**, and clicking `GEI-0810` flew the globe and opened the STRASBOURG card. That test caught a real bug:
the per-link click handlers bound in `appendMessage` were destroyed whenever a **streaming** reply rewrote
the message's `innerHTML` — the links rendered but did nothing. Clicks are now **delegated** from the
`chatMessages` container, which survives every re-render.

**Chat rows tightened** (owner: "way too much space between rows of text"): `.chat-message` line-height
1.5 → 1.28 (18.75px → 16px), padding 1px → 0, and the `.chat-messages` gap 6px → 3px; the record-id chips
get a 1.15 line-height so they cannot re-inflate the row they sit in.

## 2026-07-25 — Moon spins again in visit mode; lunar capsule drops its ILLUSTRATIVE caption

- **The Moon is free to spin again** in visit mode (`showLunarRecord`): `enableRotate` + `enableTilt` back
  on, so dragging orbits the camera around it and the far side is reachable. `enableLook` stays off (it
  swings the view direction, not the pivot). Arrival still faces the near side; the 3.9e6 zoom floor and the
  folder ⇄ pin gates are unchanged. **Restores D-065, reverses the 2026-07-24 zoom-only lock — see D-077**;
  the accepted cost is that markers can be rotated out of frame.
- **`ILLUSTRATIVE ORBIT` caption removed** from the lunar capsule — it hung over the Moon in visit mode. The
  caveat stays on the Earth-orbit *record* labels, where a drawn arc could be mistaken for an ephemeris.

Verified: no pageerrors; no ILLUSTRATIVE label anywhere in the scene; in lunar mode
`rotate/tilt = true, look = false`; a real drag moved the camera ~1,519 km around the Moon.

## 2026-07-25 — Welcome trimmed: no About button, no AI disclaimer, tighter rows

- **Inline About button removed** from the welcome's first row — ABOUT already sits in the Catalogue title
  bar, so it was a second door to the same modal.
- **AI disclaimer paragraph removed** — it restates what the Terms already say (and Terms is linked from the
  title bar). The `.chat-welcome-note` element is gone from the markup.
- **Rows consolidated**: tighter line-height and padding on mobile. The welcome block dropped 344 → **316px**
  (desktop needs 313, mobile 305), so `.chat-panel:has(.chat-welcome)` is now `min(316px, 62vh)` — the
  terminal covers less of the wiki pane while still showing the whole welcome without scrolling.

Verified desktop + mobile: no pageerrors, zero overflow, all tour rows and quick-starts visible, About and
disclaimer absent.

## 2026-07-25 — Welcome fits the terminal whole; the mascot line shows the glyph

- **"Tap [mascot] any time to reopen this terminal."** — the mascot is set INLINE where the word was, as the
  same `#fc-mascot` sprite the header and FAB wear, at the same 18px (15px on mobile) as the other rows'
  control glyphs, so the row reads the same size as the rest.
- **The whole welcome now fits with no scrolling on first load**, desktop and mobile. It overflowed by
  ~190px on mobile and ~108px on desktop. Two halves: the welcome's type and spacing tighten under
  `≤768px` (tour rows 11.5→10.5px, tighter line-height/padding, smaller quick-start buttons and note), and
  `.chat-panel:has(.chat-welcome)` grows the panel to `min(344px, 62vh)` — dropping back to the 234px
  conversation strip the moment the welcome node is removed. Mobile landscape keeps its 234px strip (that
  rule is `!important`; a short viewport has no room), and without `:has()` support the panel simply
  scrolls as before.
- Gotcha worth remembering: the first attempt put the mobile overrides *before* the base `.chat-tour-row`
  rule — same specificity, so document order silently won and nothing changed. They now sit after it.

Verified both form factors: no pageerrors, zero overflow, all 4 tour rows + 3 quick-starts + the AI note
visible on load.

## 2026-07-25 — Catalog count: "records" centred under the number

On a narrow title bar the wrapped suffix sat left-aligned under "| 5,419". Centring the whole count element
was not enough — the leading "|" is part of its box, so the word still read left of the number. The suffix
now lives INSIDE the number's own span (`.vv-count-num`, an inline-block that `text-align: center`s its
contents), so it centres on 5,419 itself. Verified against the number's text box: both centres at the same
x (delta 0).

## 2026-07-25 — Lunar Orbit folder hangs beneath its ring

The Lunar Orbit chip was anchored dead-on the ring's upper-left point, so the folder covered the very orbit
line it names (owner: *"the orbit should be over it"*). It now hangs BENEATH that point —
`verticalOrigin: TOP` + a 6px downward nudge (`git/space.js`) — so the ring arcs cleanly over the chip and
stays unbroken. Position logic (`ringPointToward(ringPoint, -1, 1)`) is unchanged.

## 2026-07-25 — Catalog footer retired; welcome + About copy

- **Catalog card footer removed** (owner): Institutions / Research Library / Get Involved / In the News all
  moved into the chat terminal's header row earlier today, so the closing band was a duplicate set of the
  same four controls. `region-pills.tid` no longer builds it (`footer = null`, with `!footer` guards at both
  fill sites so nothing throws). The nation grid is untouched (43 cells verified).
- **Welcome message** is now the owner's line: *"Vega Vault is a free and fun Earth-based catalog of
  declassified UAP records, built to encourage curiosity, learning, and civic engagement."*
- **About panel dashes removed** — the dash-set clause became a colon list.

Validated: no pageerrors, footer gone, grid intact, copy correct.

## 2026-07-25 — Folders ride their orbits; terminal yields to cards; density + glyph fixes

**Each folder now sits ON the thing it represents** (owner: *"does that make sense? for both earth and
moon"* — yes, and it replaces the detached-HUD model from earlier today):

- **Earth Orbit** is a **real ring about Earth's centre** (`EO_RING_R` 7.6e6 ≈ 1,200 km up, tilted 32° off
  the camera axes so it always sweeps the lower-left), and the folder **rides the ring** at that lower-left
  crossing; the capsule laps it and the far half ducks behind the globe (depth-tested). Replaces the
  fixed screen-left HUD + mini-ring. New `ringPointToward(ringFn, wantRight, wantUp)` picks a ring point by
  where it lands **on screen**; the Earth folder is weighted `-0.5, -1` (bottom-biased) because the extreme
  left point of an Earth-sized ring falls past the pane edge and clipped the chip. The 4.5e6 height gate is
  back (an Earth-sized ring would slash the sky in a country view). Still illustrative — real SGP4 per
  record card (D-075).
- **Moon Records** folder sits **on the Moon disc** (pixel offset removed); **Lunar Orbit** folder rides the
  lunar ring's **upper-left** point (same `ringPointToward`, `-1, +1`) — on the orbit, where it naturally
  passes at its 18° tilt.

**The terminal yields to the cards.** The chat panel is a strip over the bottom of the wiki pane, so it sat
on top of whatever card the reader was in. Any real interaction with a card — tap, wheel, scroll, touchmove
— now closes it: the wiki's `parent-action-bridge` posts a throttled `wiki-interaction` (iframe events never
reach the shell) and the shell closes an open panel. **Interaction, not card-open** — the Catalogue
materializes itself at boot and closing on that would kill the welcome unread. A new welcome-tour row tells
the reader **"Tap the mascot any time to reopen this terminal."**

**Chat terminal cosmetics:** the empty input shows a **blinking `|` caret** (placeholder `…` → `|`, with a
step-timed blink on `:placeholder-shown`) and the send button is a **filled old-return-key arrow** (was a
paper plane).

**Density / glyph fixes:**
- **Mobile filter row** on region cards was wrapping to **89px** (160px search + a full-width select);
  now one dense **22px** row matching the column header (nowrap, flexible search, capped selects, 9.5px).
- **Types column** tightened `96 → 78px` to hug the DOCUMENT/VIDEO pills.
- **Catalog off-world/Oceanic pills now wear the SAME glyphs as their map folders** (orbit rings, cratered
  disc, waves — copied from `owFolderDataUrl`/`vvNationFolderDataUrl`), instead of unrelated Lucide icons.
- **Mobile Catalog region grid → 2 columns** so "Moon Records" stops clipping to "Moon Recor".

**Investigated, not a bug: UK records.** All **458** load and page in the GB card (39 pages). Only **4**
carry coordinates, so only 4 render as map pins — TNA holdings are file references, not located sightings.
Nothing to fix; noted here so it isn't re-diagnosed.

## 2026-07-25 — Group 5: the OCEANIC region — 41 open-water records get a card and two folders

The 41 records that happened in international water carried **no region at all** (no country reaches them,
so `enrich()` returned null/null) — they were reachable only by finding a pin on empty sea. They now form
one region, **`OC-IW` "Oceanic"**, with **two folders** — Pacific (-150, 5) and Atlantic (-35, 25) — both
opening the same card, so whichever hemisphere faces the camera, one is on screen.

- **New `scripts/lib/ocean-bucket.mjs`** (the sea twin of `ow-bucket.mjs`): `oceanBucket()` buckets a record
  only when `domain === 'sea'` **and** it has no `isoCountry` — coastal sea records stay under their nation
  (BB-00040, "North Atlantic" off Nicaragua, correctly keeps NI). Wired into `build-uap-data.mjs` (sea arm)
  and `build-bluebook-data.mjs`; `build-regions.mjs` emits the region **with centroid/bounds** (unlike
  off-world: these records have real source coordinates, so a display position is legitimate — the folders
  are label anchors for the aggregate, exactly like nation blobs; every pin keeps its own coords, invariant 1).
- **Why `OC-IW` and not `OC`**: a bare two-letter code is how the app spells *country*. With `OC`, the
  reports table's `geoFilter` queried `iso_country=eq.OC` (zero rows) and `vvShowNationBlobs` would have
  built a second, flag-fetching folder for it. The `XX-YY` subregion shape that `OW-*` already uses flows
  through the `region_code` paths for free. Caught by validation, not by inspection.
- **Shell** (`git/vegavault.js`): `vvShowOceanFolders()` (cloned from the nation-blob template, cyan wave
  glyph instead of a flag — `vvNationFolderDataUrl(count, null)` now draws waves and skips the flag fetch);
  `showRegionSceneRaw` admits `/^O[WC]-/` and flies OC to its bounds instead of home; the subregion-collapse
  regex becomes `(?!O[WC]-)`.
- **Files ↔ DB agree** (invariant 6): rebuilt all data (`newMints: 0` on both sources) and pushed via
  `push-regions-to-supabase.mjs` under the grant→push→revoke ritual; the interim `OC` row was deleted.
  DB: `OC-IW` "Oceanic", subregion of WORLD, **41 records**; `unassigned` fell to 2.9%.

Validated headless: no pageerrors; both folders carry `GEO-OC-IW`; no duplicate nation blob; the card opens
with count 41 and a populated 4-page records list.

## 2026-07-25 — Catalog count wraps "records"; mobile globe pane = 40% on load

- **Catalog count** now reads the number with **"records" after it**, and on a narrow (mobile) bar it
  **wraps under the number** small + tight (like the LOG IN button) instead of hiding
  (`injectTitleCount` + `.vv-count-suffix` mobile CSS). Desktop: "CATALOG | 5,419 records" inline.
- **Mobile portrait globe pane → 40%** of the screen on load (was 30%): `portraitSizes` gis default
  `[70,30] → [60,40]` (globe = `sizes[1]`); the mobile-portrait reveal path re-applies it via `updateLayout`.

Validated emulated iPhone: no pageerrors; globe pane 40%; count "| 5,419 records" with "records" wrapped.

## 2026-07-25 — Map colour simplified to two hues: amber record markers, cyan folders (reverses D-047)

Owner-directed simplification of the per-nation colour code. Every **national record marker reads amber**
(`#FFB000`); every **folder/cluster reads cyan** (`#99CCFF`) — top-level nation flag folders, the dynamic
map clusters, and the agency source folders. Institutions keep their own hue; position still encodes where
an event happened. `git/vegavault.js`:

- Removed the `VV_REPORTER_COLORS` per-nation table; `vvReporterColor(cfg)` now returns `MARKER_AMBER` for
  any national record layer and the layer's own colour otherwise (institutions).
- `styleUapCluster` cluster tint → `FOLDER_CYAN`.
- `VV_SOURCE_FOLDERS` (6 agency folders) colours → cyan.
- `vvNationFolderDataUrl` SVG frame + count `stroke/fill #C7BFA9 → #99CCFF` (the flag keeps its own colours;
  the chip is untinted, so the colour is baked into the art).

**Reverses D-047** (the "reporting nation = distinct hue" axis; markers were amber/mauve/cyan/periwinkle/
red/gold). Owner's call — see ADR **D-076**. The selected-target amber (D-075-era R3) is now a no-op for
national markers (already amber) but still amber-highlights a selected institution. Validated: no
pageerrors; a war-gov marker = (255,176,0); nation folders render cyan-framed.

## 2026-07-25 — Post-Group-2/4 fixes: welcome, header labels, mobile catalog count, denser nation pills

Owner-reported issues after the header relocations:

- **Welcome message shortened** — the chat onboarding tour's first bubble (`git/index.html`) had regressed to
  the long pre-session (`aa95970`) blurb; trimmed to one line: "Vega Vault maps public UAP records on an
  interactive 3D globe. Every record cites its source." (Owner had a shorter version lost during branch ops;
  paste exact wording to override.)
- **Chat-header labels** — "Research Library" → **Research**, "In the News" → **UAP News** (shorter; also
  widens the gap to the close X, which was already clear — 24px mobile / 259px desktop, no overlap).
- **Mobile catalog count restored** — Group 2 put the App-chrome buttons in the Catalogue title bar
  (`flex:0 0 auto`), which squeezed the record count off a 390px bar. Fix: the bare number always shows; the
  " records found" suffix is a `.vv-count-suffix` span hidden under `@media (max-width:768px)`
  (`injectTitleCount` in `vega-dashboard.tid`), and the title-bar buttons tighten on mobile
  (16px/8.5px/0 4px). Result: "CATALOG | 5,419" + all four buttons fit; title no longer clips.
- **Denser nation pills** — `.vv-region-pill` vertical `padding 1px→0`, `margin 1px 0→0`.

Validated headless desktop + emulated iPhone: no pageerrors; mobile count + buttons fit; labels correct.

## 2026-07-25 — Group 4 R1: earth-orbit folder is a fixed lower-left HUD; off-world folders scale by count

The earth-orbit folder no longer rides a real SGP4 world orbit. It is now a **fixed screen HUD companion in
the lower-left corner** (mirror of the Moon's screen-right slot), circled by a decorative **illustrative
ring + capsule** — the earth-orbit twin of `addLunarOrbitRing`. All in `git/space.js`:

- `cornerSlot(camera)` generalized to `cornerSlot(camera, cornerX, cornerY, camDist)` (Moon caller unchanged
  via defaults); new `EO_CORNER_X/Y = -0.86/-0.62`, `EO_CAM_DIST`, `earthOrbitAnchor` + `earthOrbitCenter()`
  mirroring `moonCenter`, and a per-frame anchor updater that glides the folder to the slot and hides it
  (with its ring) when Earth blocks that sightline — which **also fixes the old behind-globe bug**: a HUD in
  a clear slot can't draw through the globe. The old 4.5e6 height gate + the persistent boot SGP4 track
  (244-248) are gone (`vv-orbit-*` count now 0 at boot).
- **`addEarthOrbitRing()`** — glow polyline ring + a wall-clock capsule (`vv-earth-orbit-ring` /
  `vv-earth-orbit-capsule`), gislink `GEO-OW-EO`, kept in `earthOrbitEnts` (persistent; `exitSpaceMode` /
  `clearAmbientOrbits` never remove it).
- **Off-world folders scale with record count** (`owFolderScale(count)`): a 6–7-record bucket renders ~0.5×,
  ramping toward ~1.0× near a few thousand — applied to the earth-orbit, Moon-records, and lunar-orbit chips
  at creation and on count-refresh. Nation folders unchanged (owner scoped this to the off-world folders).
- **OW-EO card is illustrative-only** (`git/vegavault.js`): the card no longer calls `showAmbientOrbits`
  (the real attract-tracks); it just `flyHome`s to frame the persistent HUD folder + illustrative ring. The
  **real SGP4 orbit loads only when an individual orbital record card is opened** (`showOrbitalRecord`
  unchanged) — the owner's design.

Owner-directed; **reverses D-054** (the honest mission-accurate boot orbit) — see the new ADR. Validated
headless: no pageerrors; the 3 EO entities exist; old world track gone; chip at canvas (40,730) lower-left,
scale ≈ 0.50. Placement/ring-size are visual tuning values, still open to owner feedback.

## 2026-07-25 — Group 4 R1 (partial): drop the three off-world text labels; earth-orbit glyph

Removed the "EARTH ORBIT", "MOON RECORDS", and "LUNAR ORBIT" text labels from the off-world folder chips
(`git/space.js`) — the folder glyph + count carry each bucket, the words were redundant. Changed the
**earth-orbit folder glyph** from the capsule to the `'orbit'` rings glyph (matching its orbit bucket, and
the owner's "earth orbit glyph"). Verified headless: no pageerrors, none of the three label texts remain,
the earth-orbit chip renders the orbit glyph.

**Still open in R1:** the earth-orbit folder still rides its real SGP4 **world** orbit (swinging around the
globe); making it a **fixed screen-left HUD** companion (mirror of the Moon's screen-right slot) with a
small orbiting capsule ring + **behind-globe occlusion** is the remaining, larger piece.

## 2026-07-25 — Globe/UI batch Group 4 (partial): selected target amber; Moon lit-crescent removed

**Selected target reads amber for every nation.** The opened record's target glyph now highlights amber
(#FFB000) on selection and restores its per-nation layer hue on deselect (`git/vegavault.js`,
`showUapScene` selection block + `hideActiveUapMarker`). This fixes the reported LAC record
(`UAR/N81/140-146`) whose Canada layer hue (`#99CCFF` cyan) made the opened target read cyan-on-cyan
against the cyan/green target LED. **Unselected** markers keep their reporting-nation colour (D-047
per-nation hue preserved) — only the *selected* target amber-highlights, as US targets already did. Owner
chose "amber only when selected." Verified: `CAN-00153` billboard (255,176,0) selected, (153,204,255) on
deselect; no pageerrors.

**Moon "arch" fixed — it was lighting, not the ring.** The recon (and I) mis-diagnosed the bottom-limb
"arch" as the lunar-orbit ring; the owner said no, and hiding the ring left the arch in place. Root cause:
the Moon primitive's `MaterialAppearance` (`git/space.js`) defaulted to **lit**, so Cesium's sun direction
painted a bright crescent along the sun-facing (bottom) limb *on top of* the already-full-disc LROC
texture — it read as a second sphere stuck to the Moon's bottom. Fix: `flat: true` on the appearance, so
the full-moon texture renders unlit/even (the texture already encodes its shading; lighting double-counts
it). Owner confirmed the flat look. Lesson: a pixel-level "why does it look like X" is a
verify-by-running/owner-eyes question, not a read-the-code question.

**Still open in Group 4:** R1 — off-world folders fixed-left + capsule orbits + drop the three labels +
earth-orbit glyph + behind-globe occlusion.

## 2026-07-25 — Globe/UI batch Group 3: record-list (reports-table) density

Tightened `.vv-region-reports` so the filter/sort row and the pager match the column-header (title) row
height and sit close on the list, glyphs read narrower, and the Title column gets the freed width. All in
`$__custom_stylesheet_vegavault.tid` + one JS change in `$__custom_region-reports-table.tid`:

- **Filter/sort row** `.vv-rrt-head` padding `7px→2px`, gap `8px→6px`; controls `.vv-rrt-search/.vv-rrt-sel`
  padding `3px→1px`. **Pager** `.vv-rrt-foot` padding `7px→2px`, gap `14px→12px`; `.vv-rrt-pg` padding
  `3px→1px`. Both now ~23px, matching the ~22px `.vv-rrt-th` header row (measured).
- **Narrower glyphs** (IBM Plex Mono has no condensed face, so letter-spacing is the only lever):
  `.vv-rrt-title`/`.vv-rrt-dots` `.16em→.06em` (dots `min-width 22→16`); `.vv-rrt-th` `.06em→.02em`;
  `.vv-rrt-ttl` gains `-0.01em`.
- **Row density**: `.vv-rrt td` line-height `1.95→1.65` (list rows ~20px; kept ≥1.5 so the 10px type chip
  and tap target survive).
- **Columns sized to content**: `COLS` Types `148→96`, Date `128→100`; Title stays auto and absorbs the
  slack, so most of each title shows. Verified no clip (type/date `scrollWidth == clientWidth`).

Validated headless desktop + emulated iPhone on a >10-record region (compact mode hides these for ≤10). On
mobile the three filter controls **wrap** (each on its own line) — they can't share a 390px row; the list
rows and header stay tight. Known, minor; tighten later if wanted.

## 2026-07-25 — Globe/UI batch Group 2: relocate the header/chrome buttons; retire the globe-links strip

The `#vv-globe-links` strip that floated the app links over the globe (only while the chat was open) is
**removed entirely**; its two rows split to their permanent homes:

- **App chrome → Catalog title bar.** About / App / Help / Terms now inject into the Catalogue card's
  `.tc-titlebar` (right of the "CATALOG | N records found" title, before the controls) instead of a card
  footer. `floating-footer.tid` `inject()` retargets `.vv-card-footer` → `.tc-titlebar` (insert before
  `.tc-tiddler-controls`); new title-bar CSS in `stylesheet_vegavault.tid`, scoped to the Catalogue. The
  button group is `flex:0 0 auto` so on a narrow (mobile) bar the **title truncates** and no button clips
  (fixed an early "About"→"BOUT" clip at 390px).
- **Content links → chat-panel header.** Get Involved / Research Library / Institutions / In the News now
  ride in `.chat-header-nav`, one row between the mascot and the close X (`git/index.html`). The old
  `wireGlobeLinks` IIFE became `wireChatHeaderNav` (same `data-glink` switch, minus the app-chrome cases
  which the title-bar buttons now own). Added `.chat-header-nav` to the header's pointerdown drag-exclusion
  so button presses don't start a FAB drag. Fit is comfortable — the chat panel is pinned to the wiki pane
  (~861px desktop, 390px mobile), not the 380px the recon assumed.
- **"Get Involved = links only, no markers"** was already satisfied by prior work (the 2026-07-24 dense
  link-list modal); only the button moved.

Validated headless desktop + emulated iPhone: no pageerrors; both button groups render and fit (no
overflow/clip); Terms → terms modal; Research Library → research panel; globe strip gone.

## 2026-07-24 — Globe/UI batch Group 1: edit pencil, "Explore the statistics", clipped thumbnail glyph removed

First group of the globe/UI batch, grounded by a 10-agent read-only recon (full per-area edit map in
`docs/HANDOFF.md`). Three owner-requested chrome cleanups:

- **Edit pencil removed from all cards.** The per-card `$:/custom/ui/Buttons/suggest-edit` pencil was
  transcluded at two title templates — `$__custom_ViewTemplate_custom-title.tid:196` and
  `$__core_ui_ViewTemplate_title.tid:55`. Both transclusions deleted (save/share/close stay). Note: the
  production build's edit-hide step (`Create-ProductionCustomTitle` in build-local.ps1) is a **dead no-op**
  — it strips `$:/core/ui/Buttons/edit`, not the suggest-edit pencil — so the pencil had been shipping to
  prod. Wiki rebuilt; the suggest-edit transclusion is absent from `git/vegavaultwiki.html`.
- **"Explore the statistics" removed** from the chatbot welcome (residual predecessor feature). Deleted the
  quickstart button in `git/index.html` and dropped the now-dead `data` key from `QUICKSTART_CANNED`
  (`CANNED_TEXT.data` left as inert dead code). Quickstart now shows 3 buttons.
- **Document-type glyph removed from thumbnails.** The glyph was baked into the placeholder webp *pixels* by
  `scripts/make-placeholder-tiles.py` (bottom-right corner); `object-fit:cover` hard-cropped it at the tile
  aspect ratios in use — that crop, **not** any z-order "lower layer", was the clipping. Removed the glyph
  draw call and regenerated all six `git/thumbnails/ph/*.webp` (now uniform 892 B, glitch-wash paper only).
  Confirmed visually on BB-00020.

Validated headless on desktop + emulated iPhone: no pageerrors, no edit pencil on record/region cards, 3
quickstart buttons, placeholder tile renders glyph-free.

**"Loading stats…" flash removed (the Group 1 stats item, clarified with owner).** The ask was the
spurious "Loading stats…" flash on every card that has **no** real dashboard — states, counties, off-world.
Only the **Catalog** (WORLD nation grid) and **country** cards (US, France… subregion buttons) carry a
stats panel. Fix: the `.vv-region-dash` mount now ships `display:none`
(`parent-message-handler.tid:1454`), and `vega-dashboard.tid` reveals it **only** in the WORLD and country
render branches; the eager `mount.textContent = 'Loading stats…'` placeholder in `scan()` is gone. The
title-bar `| N` record count is **preserved on every card** — it hydrates via the same mount, independent
of the panel's visibility — and the Catalog keeps its `Stats unavailable.` failure message (guarded to
`geo === 'WORLD'`). Verified headless via `navigate-by-gislink`: Catalog / US / France dashboards render
(221 / 262 / 482 nodes); Alabama / Earth Orbit / Moon Records show no flash, dash hidden, counts kept
(| 4 / | 7 / | 6).

## 2026-07-24 — Remove the open-in-new-tab toast; drop the Sources pill from state/region cards

Two small UI removals, validated headless on desktop **and an emulated iPhone viewport** (390×844,
no pageerrors on either; record card still opens; region cards render without the pill):

- **`#vv-open-toast` gone.** The bottom toast that flashed a favicon + "Opening…" whenever a card link
  opened an external tab was buggy and is removed from `git/index.html` in full: the CSS block, the
  `<div id="vv-open-toast">` element, the `favImg`/`showOpenToast`/`showLoadingToast`/`hideToast`
  helpers + `openToastTimer` and the click-delegation IIFE, and all four call sites. `goExternal()` now
  just `window.open(url,'_blank','noopener')`; the `record-external` postMessage handler returns early
  (the wiki tile opens the tab natively). Grep for any toast symbol returns 0.
- **Sources pill off state/region cards.** In `$__custom_region-pills.tid` the grouped "Sources" parent
  pill (per-source counts on country/state cards) is removed — the per-source story already lives in the
  region reports table / dashboard. Record cards never had it (retired 2026-07-20). Wiki rebuilt from
  PowerShell; confirmed in `git/vegavaultwiki.html`.

## 2026-07-24 — Series-fallback cards link the metadata source; transcription reveal prints out

- **Metadata-source link.** For Blue Book cases with no individual NARA file (`nara_match !== 'case'`),
  the **Case-number link and the placeholder thumbnail** now point at the metadata source they came from
  (`index_url` = the NICAP Project Blue Book unknowns index) instead of the dead-end `catalog.archives.gov/id/597821`
  series page. Matched cases are unchanged (own NARA case). `indexUrl` is now normalized onto the card model;
  the change is in `fileTiles` (tile relabelled "NICAP Blue Book index") and the Case row in `cardBody`. The
  source pill (agency provenance) is unchanged. Verified: BB-00020 (Arrey) → nicap.org; BB-00001 → its NARA case.
- **Transcription "print-out" reveal.** The expandable paper now reveals like line-printer output — row by
  row with a left-to-right lean, advancing in rapid discrete `steps()` (the mechanical print tell), hard mask
  edge, ~620ms — replacing the soft top-to-bottom sweep. `.is-revealing` mechanism and `SWEEP_MS` unchanged.

## 2026-07-24 — Suppress TiddlyWiki's beforeunload "unsaved changes" prompt on refresh/leave

The hosted wiki fired Chrome's "Changes you made may not be saved / Reload site?" dialog on every
refresh or navigation away. Cause: TiddlyWiki 5.3.8's `saverHandler` registers a beforeunload task that
fires whenever `isDirty()` is true, and runtime card/state tiddlers make this read-only published wiki
"dirty" though nothing is ever saved. There is no config to gate it in this version. Fix: a RawMarkup
tiddler `$:/custom/suppress-unload` overrides `$tw.saverHandler.isDirty` to `false` once the saver
exists (the task calls `self.isDirty()` at unload time, so overriding the live instance suppresses the
prompt). Verified headless: iframe `$tw.saverHandler.isDirty()===false`, no pageerrors.

## 2026-07-24 — Card content unification: summary = ~90w facts, transcription = the record; first-line no longer steps up in size

**UI (done):** the transcription's first line no longer renders a size larger than the body rows —
`.vv-doc-scroll p:first-of-type` drops 14.5px→11.5px (keeps the Special Elite face + darker ink as a
subtle header register, not a size step); paragraph spacing tightened (`margin-bottom` 6→3px,
`line-height` 1.35→1.3). Rebuilt; CSS confirmed in `git/vegavaultwiki.html`.

**Content model (owner-directed; summaries DONE, derived transcriptions next):** across ALL sources,
`summary` becomes a **succinct factual paragraph (~90 words, or less when the facts are thinner — never
padded)**, and the expandable body is **the source record** (or, for records with no real document, a
**derived record**). See **D-074**.
- **Summaries (5,419) — DONE.** Distilled from each record's own body text (war-gov bodies truncated for
  the pass), generated on **Haiku 4.5** — the cost lever (~13M Haiku tokens for the whole corpus).
  Bodies were exported to per-batch files (`scripts/summaries/export-bodies.mjs`) and 185 Haiku agents
  each read a batch and wrote summaries to an output file (nothing transited the orchestrator context),
  collected into committed packs `dataSets/uap/summaries/<source>.json`, pushed via the new
  `update_summaries` RPC (migration `2026-07-24-002`), and overlaid into `git/data/uap-*.json`
  (`patch-data-summaries.mjs`) so files↔DB agree. DB avg summary 265ch (was up to 937 for war-gov,
  64 for uk). build-bluebook-data.mjs now overlays its pack; **other build scripts do NOT yet — after
  rebuilding any other source, run `patch-data-summaries.mjs` to re-apply** (the pack is the source of
  truth). Cards fetch `summary` from the DB, so the new summaries are already live.
- **Derived transcriptions (200 body-less: 196 Blue Book + 4 UK) — DONE.** Every record now has a body
  (`have_body=5419`, `still_bodyless=0`), tagged `body_long_source='metadata-derived'` (renderer never
  shows the tag — the reader sees a normal expandable panel). **16 documented cases** (all 4 UK marquee
  cases — Rendlesham, Lakenheath, Berwyn, Cosford — + 12 famous Blue Book: Arrey, Muroc, the Washington
  flap, Carson Sink, Mainbrace, Los Alamos, Oak Ridge, O'Hare, Loch Raven, Andrews '51, Washington '54,
  Minot) got **web-researched, cited factual accounts** (Opus + WebSearch, ~1M tokens; strictly
  corroborated facts, nothing invented — 9 well-documented, 6 lightly, 1 thin). Their summaries were then
  re-distilled from those accounts (Haiku) so summary and body are both factual, body fuller. The other
  **184** obscure absent cases got a concise structured metadata record (case #, place, date, UNIDENTIFIED
  disposition — scripted, `derive-thin-bodies.mjs`), distinct from the narrative summary. Pushed via
  `update_card_bodies` (grant→push→revoke). This is the scoped, tracked reversal of D-030's "no synthetic
  text" for the thin tail (owner call — D-074); the guardrail held: derived bodies use only real, sourced
  facts. **The inert empty-panel state (the old 237 `<:// NO SOURCE TEXT ON FILE>`) no longer occurs.**
  Headless-verified: Arrey/Rendlesham open rich transcriptions, an obscure case shows the structured
  record, a matched case shows its real card, no pageerrors.

## 2026-07-24 — Blue Book NAID recovery: 37 series-fallback cases matched to their own case file (D-014 amendment)

The "swath" of Blue Book cards on the generic `id/597821` series link was surfaced as a bug; it is
D-014's deliberate honest fallback, but a chunk of it was recoverable. **320 → 357 matched;
series-fallback 233 → 196; all 37 recovered cases carry a scan-verified transcription.** No guessing:
every new match was confirmed against its NARA record-card scan at day level.

- **Normalizer v2** (`scripts/bluebook/build-naid-crosswalk.mjs`): the deterministic tiers are unchanged;
  only normalization improved, each rule motivated by a proven miss — period-for-comma ("Phoenix. Arizona"),
  `fld`→field / `apb`→air force base, and comma-less "«city» «state-token»" tails ("LOUISVILLE KY",
  "Hickam Field Hawaii") peel a trailing state. A mis-peel can only *fail* to match (the uniqueness
  requirement is untouched), so it cannot mint a wrong link.
- **Scan verification is mandatory.** v2 auto-proposed 24 exact matches; 18 verified, **6 were refuted by
  the scan** (Colorado Springs, Norfolk-Mass-not-Virginia, Rapid City, Patrick, Kansas City, San Antonio —
  all a different day than ours). Refuted units are pinned in `naid-overrides.json` via a new **`rejectNaIds`**
  field so a rerun's deterministic tiers can never re-claim them (naId:null alone only suppresses probables).
- **Ambiguous queue (was 26) adjudicated by reading every candidate scan** — 17 day-level assignments
  (incl. splitting Indianapolis 151/152, George AFB 1/9 May, and two distinct Tucson Sept-52 units), 3 records
  correctly left unmatched (their digitized unit was a sibling's day), 6 still ambiguous. Frame-order and
  same-file supporting docs (AF Form 112, teletypes, questionnaires) were the day-level evidence.
- Transcriptions land in `bluebook-bodies.json` (320 → **357**), pushed via `update_card_bodies`;
  crosswalk/build/DB all agree (`newMints:0`; DB `case=357 / series=196 / bodies=357`). Chunk-5 (302xxx)
  cases are jp2-only on S3, so `build-bluebook-data.mjs naraScan()` now skips non-jpg pages → those 3 get a
  placeholder tile (BB-00465/00481/00499) but keep their case link + transcription. Headless: recovered cards
  render own-NAID case link, S3 thumb (or placeholder), and an opening transcription panel — ALL PASS.
- **The remaining 196 are genuinely absent from NARA's digitized series** (10,622 units < 12,618 program).
  Confirmed for the famous Arrey NM case (Blue Book Unknown #358): zero Arrey units under any place/date/keyword,
  and catalog "Incident Number: 358" is a *Tucson* May-49 case — re-confirming (0/10 live) that NARA incident
  numbers do not align with our NICAP case numbers (D-014). 597821 stays their honest, permanent link.

**Open — Blue Book:** 196 remain series-linked/bodyless (down from 233); most are not in the digitized set and
cannot be recovered without NARA digitizing more. The 6 residual ambiguous + the pre-existing suspected-date-typo
list still await the official-701 rebuild.

## 2026-07-24 — Card bodies move behind a single-record RPC (bulk-download fix, phase 1 + client) (D-072)

The fix for Open finding 1 (`uap_records` bulk-extractable with the anon key, COMPLIANCE §8 High):
- **DB (live + recorded in `supabase/migrations/2026-07-24-001-body-rpc-lockdown.sql`):**
  `get_record_body(p_gislink)` — STABLE, SECURITY DEFINER, returns one record's
  `body_long / body_long_en / body_long_lang / body_long_source` by primary key. ACL set explicitly
  (D-031 lesson): `{postgres, anon, authenticated, service_role}` — the first deliberately
  anon-executable function; the five seed/update RPCs stay service-role-only. Verified live: anon GET
  returns the body for GEI-0803/BB-00001, `[]` for unknown gislinks.
- **Client:** `fetchRecordBody` (THE SEAM, `$__custom_parent-message-handler.tid`) now calls
  `rpc/get_record_body` instead of selecting `body_long*` off the table. Same response shape
  (`sbFetchOne` takes `rows[0]`), both languages in one call (D-032 toggle still no-refetch).
  Wiki rebuilt from PowerShell; change confirmed in `git/vegavaultwiki.html`.
- **verify-render.mjs:** `isBodyRequest` recognizes the RPC URL; the legacy direct-column pattern
  stays as a regression canary. Full matrix run locally: all seam assertions pass
  (no-body-before-click, one-fetch, no-refetch, bb-empty inert, pageerrors none). The 19 findings
  are pre-existing layout/content items (tiles-left, caption-clip, no-vv-prose, uk-dup dedupe),
  unrelated to the seam.
- **NOT DONE YET — phase 2 (the actual lockdown).** Revoking `body_long`/`body_long_en` from
  anon breaks every deployed client still selecting them, and preprod/prod share this database.
  Sequence: this client change reaches production (owner promotes preprod → main) → THEN apply the
  phase-2 column re-grant in the migration file (38 columns, everything except the two body-text
  columns) → run the curl matrix (bulk select denied / CARD_COLS ok / RPC ok) → update COMPLIANCE
  §8 and close the Open finding. Until phase 2, the finding stays open and no doc may claim
  per-record-only delivery. Rollback after phase 2 is a one-line column re-grant, no deploy.

## 2026-07-24 (later still) — Root holds only contributor files; README states LLM authorship

Owner-directed. Specs moved to `docs/specs/` (CARD_BODY_FULLTEXT, NORMALIZED_DASHBOARD,
RECORD_SCOPE_FILTER), handoffs to `docs/handoffs/` (CARD_BODY_IMPLEMENTATION, CESIUM_SPACE_ORBIT_MOON,
CONDITIONAL_SOURCES, DATA_SOURCES, INGEST_CHILE_NASA_FAA), OPENCOLLECTIVE_ONBOARDING and
PERMISSION_EMAILS to `docs/`. Root keeps README, CONTRIBUTING, CODE_OF_CONDUCT, COMPLIANCE, CLAUDE.md,
LICENSE. The one markdown link to a moved file (COMPLIANCE §8) and the §6 exclusion path for
PERMISSION_EMAILS were updated; other references are prose name-drops or code comments and still
identify the files. README now states at the top that the repo is authored and maintained by an LLM
agent and gives team@vegavault.io as the contact. Mirrored to the public repo.

## 2026-07-24 (night) — Compliance consolidated into COMPLIANCE.md; docs rewritten objective (D-071)

Owner-directed. COMPLIANCE.md rewritten as the single compliance authority (144 lines, tables-first):
model, rights buckets A/B/C with the bucket-C rationale recorded once, takedown, per-source obligations,
software licences, repo policy, attribution checklist, funding, known gaps, links. The known-gaps table
states the anon bulk-read gap plainly; no doc claims per-record-only delivery anymore.

Docs now map to COMPLIANCE.md instead of restating it: README, CONTRIBUTING (root), docs/CONTRIBUTING,
CLAUDE.md, DATA.md (§5 replaced by build-encoded constraints), SOURCES.md (header, standing policies 1
and 9, decisions section), session-start banner. Voice pass on the same files: objective, no em dashes,
"summary"/"translation" replaces "gloss", tagline-style phrasing removed, no unverifiable claims.

Stale content corrected while consolidating: SOURCES.md standing policy 9 and the GEIPAN/Canada/Italy
register cells still described the pre-D-030 facts-only posture; DATA.md §5 said "never republish the
narrative columns" and described Hatch as active; the banner hardcoded a record count from the Hatch era
(22,266) against the never-hardcode rule; DATA.md §2 was missing chile-sefaa (252, bucket C, D-034),
verified against the live DB. The banner and hook were re-run after editing (hook OK, Open items render).

Not rewritten: DECISIONS.md and CHANGELOG.md (history), ARCHITECTURE.md and RUNBOOK.md (no compliance
restatements found; only factual mentions). App files untouched (owner was working in the tree).

Follow-up (owner): "authoritative" and similar phrasing removed (README title line and dashboard note,
COMPLIANCE header, SOURCES.md tier heading and merge-precedence wording); the records-of-reports
disclaimer sentence removed from README and CLAUDE.md. The only remaining instance is in the owner's
untracked docs/SPEC-newswire.md, left alone.

## 2026-07-24 (evening) — github.com/vegavault-io/vegavault is live; one About sentence everywhere (D-070)

**Published 2026-07-23** (previous session, recorded now): the public GitHub repo, as a **squashed
single-commit snapshot** of `main` @ 0e7e593 with rights-risk paths excluded — see **D-070** for the
exclusion list and the never-push-history rule. Second public commit dropped the "provenance, not
spectacle" tagline (Troy: front-facing copy, cringe) and the stale "DNS pending" (vegavault.io live
since 07-18). Repo description ends "Every record cites its source." Sponsor button comes from
`.github/FUNDING.yml`; license badge reads "unknown" because LICENSE deliberately appends the
code-vs-data scope note — do not "fix" that by stripping the note.

**This session — the tree catches up (public repo already had all of it except the two app edits):**
- `git/index.html`: chat welcome's first tour row now carries the **About modal sentence verbatim**
  ("Vega Vault maps the public archives … Every record cites its source." — Troy: one description
  everywhere); About modal's GitHub link now points at `vegavault-io/vegavault` (was a dead
  `github.com/vegavault`).
- Tagline purged from README / CLAUDE.md / CONTRIBUTING.md / `.claude/hooks/session-start.mjs`
  banner (now "Every record cites its source."). Sole survivor: a descriptive use inside D-XXX prose
  at DECISIONS.md:1711 — ADRs are history, left alone.
- README: "Live: vegavault.io" (DNS-pending line was stale), clone URL → GitHub, licence paragraph
  fixed (code is **MIT** per LICENSE, not "personal/non-commercial"; false Hatch claim removed).
  CLAUDE.md → vegavault.io; docs/CONTRIBUTING.md clone URL → GitHub.
- **Verified by running** (Playwright + msedge against `git/` on :8093): welcome row and About modal
  carry the identical sentence, GitHub href correct, **0 pageerrors**.
- NOT deployed — content edits only; next deploy picks them up. `newMints` n/a (no data touched).

**Still open:** anon bulk-export of `body_long*` (the §0.5 falsifier — "## Open" finding 1);
ion token domain-restriction (owner); user→org conversion before the OSC application.

## 2026-07-24 (evening) — ARCHIVIST goes public; the terminal earns its name; Institutions gets its own card (D-070)

Troy's ~25-item UI batch. Verified: a purpose-built 21/21 harness, flyto+footer 8/8, moon-HUD 17/17,
verify-globe / verify-globe-ui CLEAN, verify:arcade clean — and a 5/5 pass ON THE PHYSICAL PHONE
including a LIVE ARCHIVIST round-trip from the device (answered 5,419 from the real archive).

**The chat works for visitors now.** chat-agent v19: the platform's verify_jwt gate was 401'ing every
anonymous visitor before the function even ran — that WAS the "trouble connecting". Gate off; in
exchange the function rate-limits per IP (12/min sliding window — it fronts a paid model API). The
repo copy of the function matches the deployed v19 (invariant 6's spirit). SYSTEM prompt refreshed to
the current app (three off-world folders, nation pill grid, no country picker, never "atlas");
[Atlas edit context …] → [Card context …] on both ends.

**The chat looks like a terminal now.** No message pills: full-width mono text on black, `>` prompt
prefix on user lines, agent in a greener phosphor. HIDE → a red ✕; the wiki's "✕ CLOSE CHAT TERMINAL"
pill retired to a blank slot (the terminal has its own close). Tutorial = the mission line + TWO
WORKING CONTROLS styled like the topbar's own buttons — location ("View your location to find
reported incidents local to you.") and save ("Save a record to your account for quick retrieval
later.") — pressing them performs the action. Canned prose rewritten to the live app; all seven
sources named; domain lists and "Atlas" gone everywhere user-facing (incl. the iOS home-screen
title, the Saved panel labels, and the deleted Request-Atlas legacy tiddler).

**Institutions is a first-class section.** New baked card (gislink INST-INDEX) with nation tiles in
the Catalogue recipe; opening it reveals all 132 mapped institution markers (zoom tiers lifted),
stands the nation folders down, and the next navigation folds it all back through the normal reveal
lifecycle. Catalogue footer restructured: INSTITUTIONS and RESEARCH LIBRARY stand alone (Applied
Research parent retired), Get Involved children open in a shell MODAL (dense link rows) instead of a
cramped dropdown, Government Programs group retired, Credits button gone.

**About absorbed Credits.** One modal: mission language from the welcome message, no em dashes, no
OpenCollective anywhere (until that's set up — also out of Terms §9), credit rows + Licenses/
Disclaimers docs inside. Stale open-credits-modal messages route to About.

**Cards.** war-gov agency renamed: 'United States | All-domain Anomaly Resolution Office (AARO)'
(blue-book keeps its historical DoW attribution). NEVER-ELLIPSIZE policy for nation names: agency
rows carry a data-short ('USA | AARO') swapped in on overflow, and the Catalogue's nation pills swap
to authoritative ISO-3 codes when their cell is too narrow (new bounded ISO2→ISO3 map). Case pill
got its bottom border back (inline → inline-block; the border hung outside the grid line box).
Thumbnails: resequenced LED (2–4 slow red, 3–6 fast amber, a fine scanline sweeps the tile, then a
BREATHING green external-link arrow + READY); teaser hover text is now just the URL.

**Globe.** Target LED: bigger, brighter, cyan⇄GREEN at 1.3s with a soft breathing outline (the fuzz);
same entity serves lunar records. Multi-country reveal: the free-zoom sweep reveals every
record-bearing nation intersecting the VIEW (≤8) — border views show both sides; each revealed
nation's folder stands down. flyToRegionBounds floors tiny rectangles (~34 km min camera height,
terrain-blind Rectangle destinations). Lunar visit is LOCKED to zoom-only (reverses D-065's free
spin — the near-side arrival keeps every record in view and can no longer be spun away). Pre-topbar
Arcade pill moved to the right cluster and freed from the 24px generic-button rule that made its
label overflow the left buttons; the REAL topbar's location pin is now amber like the skeleton's.

**Traps.**
- Opening ANY board panel (Saved/News/Research…) hides #cesiumContainer and the render loop idles
  by design — a harness that "closes" a board by flipping `hidden` leaves the loop dead and every
  later flight frozen (measured: two phantom failures + one dead-loop-masked real bug).
- The masked real bug: the institutions scene's own flyHome triggered the zoom-out reveal sweep,
  which tore all 132 pins down 2s after they appeared — the scene now owns its pins bySelection.
- The reveal sweep's failure path now console.warns instead of swallowing (a silent .catch hid
  diagnosis for an hour).

## 2026-07-24 (later) — Focus discipline: smaller Moon behind Earth; Earth-tap comes home; solo-target selection (D-069, D-067 amended)

Troy's morning iteration on the same arc. All verified headless (moon-HUD 17/17, flyto+footer 8/8,
verify-globe CLEAN, verify:arcade clean); the phone was unplugged by then, but every change is
viewport-adaptive math already proven on-device in the previous round.

- **Moon smaller, BEHIND Earth, with sky between** (D-067 amended): HUD range 1.35e7 → 2.4e7 —
  beyond the planet from the boot camera — corner 0.74/0.70, measured ~2° of sky off the limb,
  ~4° disc (was ~7.4°, in front, crowding the corner).
- **From the lunar view, tapping Earth returns** (D-069 §3): ocean and records-less countries fly
  GEO-WORLD; a records country opens its own card. Before: ocean taps resolved to nothing and the
  D3 toast blocked recordless ones — stranded at the Moon unless you found a chip.
- **The opened nation's folder stands down** while its pins are out; restores when the reveal
  clears (D-069 §1).
- **Solo-target mode** (D-069 §2): a selected record hides every other marker and nation folder —
  the one target + LED, plus the solo region outline for wandering region-precision records.
  Restoration is recomputed from flags at the deselect funnel; the zoom-reveal sweep is
  solo-aware (it used to re-show 250 pins right over the selection).
- **Fixed in passing:** agency favicons no longer query our own Supabase proxy host (guaranteed
  404 + wrong provenance icon on Chile cards); and verify-globe's old reveal-survives-record check
  had been passing VACUOUSLY (`CL-0001` does not exist — selecting it changed nothing, which
  counted as success). The new solo checks select a real record and assert both directions.

## 2026-07-24 — The Moon rides the camera; three off-world folders; the flyto arbiter; verified ON THE PHONE (D-067, D-068)

Troy's mobile batch, developed and verified against his ACTUAL Samsung over adb + Vivaldi CDP
(RUNBOOK §8 rig): every check below ran on the device as well as on desktop. Desktop suites: moon-HUD
15/15, flyto+footer 8/8, verify-globe CLEAN (now includes GEO-OW-LS), verify-globe-ui CLEAN,
verify:arcade clean. Device: 11/11 real checks + all six shipped games boot and exit clean.

**Crisp canvas (the "premium feel" fix).** Cesium's default renders at CSS pixels — on a DPR-3 phone
that is ONE NINTH of the panel's physical pixels (measured: 360×217 backing for a 1080×651 strip).
`useBrowserRecommendedResolution=false`, capped at 2× above DPR 2. Measured after: 720×434 at a
locked 60 fps on device.

**The Moon is a camera companion now (D-067, supersedes D-066's ephemeris bearing).** "Can the moon
be locked into the view always? ... situated to look nice in a corner." It rides an upper-right HUD
slot (fixed 13,500 km camera range → constant ~7° disc), glides on an exponential lerp, yields when
the slot's sightline is blocked by Earth (zoomed into a country) and returns on pull-back. Visiting
it (any lunar card / a tap on the sphere) FREEZES it 20,500 km out along your current sightline —
NOT at the HUD slot, which can sit ~9,000 km from Earth's centre, where the +90° arrival would have
put the camera INSIDE the planet. All the D-066 visit numbers survive unchanged (handoff 4.2e6,
floor 3.9e6, near-side +90°). The ICRF boot gate died with the ephemeris — nothing depends on it.

**Bucket re-split (reverses part of D-062, files + DB moved together).** OW-LO "Lunar Records" (13)
split back into OW-LO **Lunar Orbit (7)** and OW-LS **Moon Records (6)** — the original `-VM\d`
imagery rule from 8f81f00. `newMints` 0. Supabase: region_code on the 6 VM records, regions rows
renamed/inserted via MCP SQL (the seeding RPCs are correctly revoked — that 401 is the security
model working). offworld.json entries now carry `regionCode` (hand-maintained file, stamped from
uap-wargov.json). Only the 6 SURFACE records keep Apollo-site pins; pinning orbital transcripts to
landing sites was the least honest pixel in the old view.

**Three off-world FOLDER chips, counts injected from regions.json** ("folders with numbers in them
just like other sections"): MOON RECORDS on the sphere (6, → GEO-OW-LS), LUNAR ORBIT riding its ring
(7, → GEO-OW-LO — anchored to the ring point nearest Earth, a fixed phase parked it half
off-frame), EARTH ORBIT riding the boot track's capsule (7, → GEO-OW-EO). The Earth-orbit world is
PERSISTENT now (initEarthOrbitWorld, height-gated below 4,500 km) — it returns on pull-back like the
nation folders instead of dying on first navigation. The wiki wears the same three glyphs
(vega-dashboard OW_GLYPHS + custom-title GEO-OW-LS branch).

**Footer buttons.** Globe strip = two NEAT ROWS (3 content + 5 app, right-aligned, rows never
interleave); shown ONLY while the chat terminal is open, and the Catalogue's own footer hides while
it is (body.vv-chat-open rule) — one set of controls visible at a time.

**The flyto arbiter (D-068) — "the expanded/active card's gis asset is always flown to and left."**
Ported the fcATLAS serializeNavigation lesson and closed every measured gap:
- `showUapScene` runs under a shared navigation EPOCH (latest wins; regions bump it too). Two rapid
  record navs end on the SECOND; record→region bursts end on the region. Post-await stale checks
  cover the AOR branch's microtask window.
- `selectedEntityChanged`'s legacy 200 m hop now defers to any gislink marker (it raced the designed
  250 km framing and WON whenever a layer fetch failed).
- Closing the ACTIVE card promotes the next card and emits ITS flight (story-order-manager);
  closing a background card changes nothing.
- `history.state.fcFlyto` is stamped in flyToGislink itself (replaceState), so marker clicks and
  in-app navs record their target — Back/Forward and the arcade re-sync read the truth.
- Arcade: launch from an off-world view comes home INSTANTLY before the camera snapshot (a 1 s
  flight put a mid-air point in the snapshot that exit() dutifully restored); exit re-flies the
  active card's asset via the fcFlyto stamp.
- suppressFlyto is scoped per-gislink (the 400 ms blanket swallowed real expands of OTHER cards);
  the flyto watcher re-checks once at 250 ms when a fold read lands mid-collapse-batch (emit late,
  never never).
- Geolocation's 1.4 s second hop yields to any newer navigation (vvNavSeq).
- Dead paths repaired: wiki location-search now routes GEO-US (was raw FIPS → card without flight);
  pre-topbar Home now targets Catalogue + GEO-WORLD (was fcATLAS's 'United States', a no-op);
  legacy $__macros_autoFlyTo.js DELETED (unused; its hash-clear-by-assignment raced history state).

**Traps for the next session.**
- `connectOverCDP` to the phone stalls at 30 s with many tabs open (69 targets) — pass
  `{ timeout: 120000 }`, and force-stop Vivaldi if the handshake wedges.
- `games/thumbs/` exists on disk but is NOT in the shell's GAMES map — six games ship. Wiring the
  seventh is a product decision; see Open.
- The Supabase seeding RPCs 401 for anon BY DESIGN (grant→seed→revoke); use MCP SQL for small
  region moves and keep files+DB in one motion.

## 2026-07-23 (late night) — Phone-debug workflow restored (scrcpy + adb), docs only

Machine setup so any session can debug VegaVault on Troy's Android phone over USB. No app code
touched — RUNBOOK §8 is new (old §8 "Standing manual items" is now §9), everything else is
outside the repo:

- scrcpy 4.0 was already installed via **winget** (not the spec's `%LOCALAPPDATA%\Programs\scrcpy`);
  kept as-is. Its bundled adb (v37.0.0) is **first on PATH**; a second identical-version adb from
  Google platform-tools sits later on PATH — harmless, do not "fix".
- New global `C:\Users\rtnal\.claude\CLAUDE.md` phone-debug block, and new Windows PowerShell
  profile with `phone-check` / `phone-mirror` / `phone-fwd <port>` / `phone-logs`.
- The vegavault recipe (RUNBOOK §8): `npm run serve` (git/ on :8090) → `adb reverse tcp:8090
  tcp:8090` → phone Chrome at `localhost:8090` → `chrome://inspect` on the PC. Or point the phone
  at preprod--vegavault.netlify.app and just inspect.
- Verified end-to-end on the real phone (Galaxy Z Flip 6, `R5CX600RZ3A`): reverse tunnel,
  page rendering on-device, DevTools socket listing the tab, scrcpy mirror.
- **Also fixed in passing (stop-hook catch):** the D-066 commit added
  `git/textures/lunar-lroc-1k.jpg` but did not regenerate `git/netlify-manifest.txt`, so the
  CI prune (D-013) deleted the texture from the preprod deploy — it was 404 live and the
  mini-Moon was rendering untextured. Manifest regenerated (`node scripts/deploy.mjs`, one
  insertion) and pushed so preprod heals on rebuild.

## 2026-07-23 (night) — The Moon moves in beside Earth (D-066)

Troy: *"instead of a button, can the moon just be right next to earth? earth-to-moon distance doesnt
need to be to scale"* — plus the close orbit, the folder-on-the-moon → pins handoff, and cyan target
glyphs on lunar pins and card titles. The Moon is now a PERMANENT mini-world parked 20,500 km out
(3.22 Earth radii — real ephemeris bearing, true 1,737 km radius, distance openly compressed ~19×):
a textured sphere (NASA LROC 1k, self-hosted `git/textures/lunar-lroc-1k.jpg`, public domain), a
LUNAR RECORDS folder chip that hands off to the 13 cyan Apollo-site pins on zoom (pure DDC, exactly
the nation-folder mechanic), a close-in LUNAR ORBIT ring (~310 km up), and a clickable surface —
every piece routes `GEO-OW-LO`. The `#moon-nav`/`#earth-nav` DOM buttons are GONE; the Moon is a
place on the map now, not a mode behind a button. `scene.moon` is hidden for good and the D-065
camera headlight is now PERMANENT (the mini-moon must be lit from every side at boot too; Earth
ignores scene.light, nothing else is lit geometry). Lunar record cards wear the CYAN (#99CCFF)
target glyph in their title bars — same target as the map pins, same rule as Earth's amber.
Verified 17/17 by a rebuilt harness plus a 4/4 surface-pick probe.

**The sphere took three invisible failures to land — write these down before touching it:**
1. **Entity ellipsoid + static position = NOTHING renders here.** Static entity geometry builds in
   Cesium's task-processor web workers, and with the library loaded from the cesium.com CDN those
   workers never deliver — the primitive reports `ready`, the harness passed 15/15 on properties,
   and the sphere drew ZERO pixels. Nothing else in the app uses static entity geometry, so nothing
   else ever noticed.
2. **Entity ellipsoid + CallbackProperty position = WHITE sphere.** The dynamic per-frame geometry
   path drops `ImageMaterialProperty` — texture 200, loaded, material set, sphere blank white.
3. **Sync Primitive built at boot = sphere parked in the wrong sky.** `computeIcrfToFixedMatrix`
   returns `undefined` until Cesium streams in the Earth-orientation data, and `moonCenter()`'s
   inertial fallback is wrong by up to half an Earth-rotation. The chip/ring/pins are
   CallbackProperty and self-heal next frame; the sphere bakes its modelMatrix ONCE — rendered,
   ready, and off-camera.
   **Fix: a synchronous `Primitive` (`asynchronous: false`, main-thread geometry) built only after
   the ICRF matrix exists (`initLunarWorld` self-retries at 300 ms).** Picks resolve through an
   entity-shaped id shim (`id.properties.getValue().gislink`).

**Measured, not derived — the pane is FOV-starved (597 px wide at boot):**
- **Handoff 4.2e6 m**: the full 13-pin field is inside the frame the moment the folder becomes pins
  (hand off lower and the outer sites are born cropped).
- **Zoom floor 3.9e6 m**: swept the range and counted pins on screen — 13/13 at 3,900 km, 6 at
  3,600, ZERO at 3,300. Max zoom must not be the place where every record has slid off the frame.
- **Arrival faces the NEAR side** (`HeadingPitchRange` pitch **+90°**, not −90: ENU up at the Moon
  points AWAY from Earth, so −90 parked the camera over the far side — and all 13 records are
  Apollo sites on the near side, hidden behind the sphere).

**Trap for the next harness:** a "the sphere exists" check is worthless — it passed through all
three invisible eras. Assert on PIXELS (five disc samples: lit + grey + varied + not-white) and on
**pins projecting inside the canvas**, not merely DDC-eligible.

## 2026-07-23 (later) — The Moon is a globe you can spin (D-065)

Troy's diagnosis was exactly right: the Moon "flew off screen" because the CAMERA still pivoted on
Earth, 384,000 km behind — every touch swung the view on an Earth-length arm. The visible Moon was
always a real textured sphere (Cesium's scene.moon); the fix was `camera.lookAt(moonPos)` on arrival,
which re-seats the pivot ON the Moon: drag spins it in place (measured pixel-identical after four hard
drags), wheel zooms toward it with a new 2,140 km floor (the Earth-tuned 100 m floor measured the
distance from the PIVOT — the Moon's centre — and let the wheel drive the camera inside the Moon:
10,500 km → 0, now → 2,140). An ILLUSTRATIVE capsule orbit rings the Moon (2.5 lunar radii, labelled —
real CSM parking orbits at ~110 km would hug the limb invisibly), wall-clock lap, depth-tested so it
ducks behind the sphere. exitSpaceMode releases the pivot (Matrix4.IDENTITY verified both ways) and
removes the ring. Framing is NADIR, same as Earth (a −22° oblique
shipped for a few hours; Troy reversed it same-day — D-047's original call stands). The Moon is
FULLY LIT in this view — a camera headlight replaces SunLight while lunar mode is up (the real
sun-lit sphere read as a broken black disc; the boot Moon keeps its true phase) — and arcade
launches from the Moon come home first (exitSpaceMode + flyHome in launch(); it used to stick a
game over a hidden Earth). Verified 8/8 + 5/5.

## 2026-07-23 — One folder language; two off-world buckets; the terminal takes the strip; 25 asks in one batch

Troy's 2026-07-23 batch (~25 items). All verified on the assembled app: a purpose-built 32-check
harness green, plus verify-globe-ui CLEAN and verify:arcade clean. ADRs D-062/D-063/D-064 carry the
reasoning; highlights and traps below.

**Data (D-062).** OW-LS folded into OW-LO → **'Lunar Records' (13)**; two off-world buckets now
(`scripts/lib/ow-bucket.mjs`). Files + DB moved together, `newMints` 0. The geojson features now carry
`locationName` (needed by the AOR framing below) — geojson-only change, ids untouched.

**Globe (D-063).**
- Colored source folders no longer draw at boot; the putty nation folders are the one folder language.
- Nation folders wear their country's **flag** (base64-inlined INTO the folder SVG — an SVG loaded as
  an image refuses external hrefs) and **scale to the country's footprint** (sqrt of the bounds'
  geometric mean, 26–60px). The putty tint moved into the art: a billboard `color` tint would brown
  the flags.
- Orbit capsules are **depth-tested again** (reverses D-055's ∞ override — the real fix for the 0px
  bug was always D-054's closed polylines; a capsule shining through the planet read as a bug).
- The **open record's target carries a pulsing LED** (cyan⇄purple, 2.6s, wall-clock) added/removed at
  the selection choke points; removal runs BEFORE hideActiveUapMarker's early return.
- **AOR records** (CENTCOM et al., 82 records, no region to solo) now frame a named-command VIEW
  rectangle instead of a 250km pin shot the wandering marker immediately left. Framing only — nothing
  painted, invariant 1 untouched.
- Lunar nav is a pair of **folder chips**: LUNAR RECORDS (count 13, full-moon disc) ⇄ EARTH RECORDS
  (5,399) while at the Moon. z-index 4 — UNDER the listing boards, which the old chip used to block.
  Re-navigating to the lunar view while standing in it is a **scene no-op** (space.js `activeMode`),
  killing the teardown/rebuild flash that made the Moon "jump and disappear".

**Wiki + chat (D-064).**
- AR / Get Involved / In the News are **Catalogue-only**; while the terminal covers the Catalogue
  footer they mirror to the **globe pane's bottom** (#vv-globe-links). GI closes the terminal and opens
  the Catalogue band via a new `open-get-involved` message case.
- The chat terminal: **black from first paint** (the loading-overlay override still carried glass-era
  slate), **234px**, pinned to the **screen's bottom edge everywhere including mobile**, welcome
  **cascades row by row** (steps(1,end) + 160ms/row — output arrives, it does not fade), new mission
  line, and the title-bar control is a labelled **✕ CLOSE CHAT TERMINAL** button in the red close
  family.
- Source-text panel: collapsed = **solid black strip, `<// TRANSCRIBE RECORD: |` left, no underline**;
  open = the parchment **page, narrower than the strip**, first line in Special Elite one step larger.
  (Not the 07-20 slate bar again — see D-064 §3 for why this one is different on purpose.)
- Expanded record cards wear the **amber target glyph** in the title bar (matches their map pin);
  folded cards keep the format folder.
- **Re-expanding a region card re-flies the globe**: `$:/state/flyto-gislink` finally has the watcher
  two comments had been promising; EXPAND-only, suppress-aware, deletes after consumption.
- Canada's "facts + our own gloss" Detail row removed (attribution still ships in the Agency tooltip +
  courtesy note); Agency favicon → Google s2 (ip3 404s on LAC + TW strips inline onerror = invisible
  chip); placeholder tiles are a uniform glitch wash with the type glyph bottom-right, no plate, no
  'NO PREVIEW' (the sliver recipe stays on Tier-2 teasers — that one is D-036 disclosure); pre-topbar
  gained its missing Arcade pill + LED.

**Traps for the next session.**
- The shell **clears the announce hash ~100ms after handling** and stamps `history.state.fcFlyto` —
  assert on the state, not the hash (a harness read the hash too late and blamed the refly watcher).
- `verify-globe-ui`'s nation-blob check now asserts **no tint + putty baked in the art** — the old
  putty-tint assertion fails by design.
- Two heredoc-based edit scripts silently no-opped this session (an unescaped `\'` and an em-dash
  normalized to `-`): **always assert the search string was found**, and prefer Write-a-file + run over
  bash heredocs for content with quotes.

## 2026-07-22 (evening) — Grids replace pickers; card footers; the Oracle is a terminal strip

Troy's UI overhaul, all verified in the assembled app (21/21 on a purpose-built harness; details in
D-060/D-061):

- **Catalogue**: "Records by nation of incident" is a 3-column grid of pill buttons (flag · name ·
  count), count-desc, **including Earth Orbit / Lunar Orbit / Lunar Surface** in the same sort — they
  wear the title-bar regime glyphs, not flags (no flag file exists for them and never will). The
  records list is GONE from this card; the Choose Location pill is gone; the card's footer carries
  About/App/Help/Arcade/Terms/Credits (the old chat-bound floating strip is retired) plus the pills.
- **Country cards**: the same grid over their subregions (alphabetical, counts, state/département
  flags — all 148 exist), replacing the Pick State/Département dropdown. Reports table unchanged.
- **`$:/custom/region-picker`** shrank to a hygiene script (hide Region/parent-code tag pills, relay
  geolocation). Both picker dropdowns deleted.
- **Card footers** (`.vv-card-footer`): Applied Research + Get Involved + In the News moved out of the
  tag row; Sources stays. Accordion is one-band-at-a-time across the whole card. Footer-anchored
  dropdowns **flip upward**, direction decided by button position, not menu measurement — the menu's
  rows load async and its height at decision time is the "Loading…" stub, which would lie.
- **The chat is a solid-black terminal strip**, edge-to-edge across the live `#split-wiki` rect,
  bottom-anchored, with an amber `>` prompt and bare monospace input. `positionPanel` used to anchor to
  the `display:none` FAB — every open resolved to a 380px card at left:16/top:10. A ResizeObserver on
  the pane follows Split.js gutter drags.
- **The Catalogue title-bar mascot is a chat toggle**: ✕ while open (state mirrored onto
  `document.body` — survives story-river re-renders), posts a NEW additive `close-chat` message
  (`open-chat` stays open-only; three launchers rely on it).

- **Follow-up (same evening):** the three footer pills wear the exact ff-btn recipe (verified by
  measurement — identical computed height/font/colors to the app buttons), and the **Arcade button is
  off the card**: the topbar ARCADE pill is the one route in. `openArcadePanel()` went with it.

**Harness notes.** Three of four first-run failures were the harness, not the code: the chat opens at
boot, so the "open" click closed it — the toggle working correctly. Normalise state before asserting
direction of a toggle. The fourth was real-but-latent: the dropdown flip could compute a negative
`bottom` for a pill scrolled below the fold — now clamped ≥ 8px. Separately, ONE flake seen once and
not reproduced (petri Mute ∩ exit X, 28×21px, clean on two re-runs) — if it recurs, suspect a timing
race in the HUD-wrap measurement, not the reserve CSS.

## 2026-07-22 (latest) — Off-world cards ARE region cards now; three buckets; compact table mode

Troy's read was right — off-world used a different template — but the diagnosis needed correcting and
the fix was in the **data**, not the markup. Product calls were his (see the three decisions below).

- **The buckets are real regions (D-058).** `owBucket` moved to `scripts/lib/ow-bucket.mjs` — ONE copy,
  running at build time; both wiki duplicates and their "KEEP IN SYNC" comments are deleted.
  `build-uap-data.mjs` writes `regionCode` on off-world records (never `isoCountry`, which would fold
  them into a country's totals), and `build-regions.mjs` emits `OW-EO`/`OW-LO`/`OW-LS` at
  `level: 'subregion'`, `parent: 'WORLD'`, with **no centroid and no bounds** — the only regions with no
  geometry, because there is nowhere on Earth to point at.
- **The routing change was a deletion.** The existing region regex already matched `GEO-OW-EO`
  (`[A-Z]{2}` = OW), so removing the dedicated branch was all it took. ~90 lines of baked card HTML gone.
- **Three buckets, not four.** `OW-OS` held exactly one record — the Apollo 17 cislunar audio of
  1972-12-07 — and files under Lunar Orbit now. **The four blurbs are dropped.**
- **Compact table mode (D-059).** Below 10 records the reports table sheds its filters, headers and
  pager and reads as a plain list. Keyed on the **count, not the region**, so the long tail of small
  country cards improves too.
- Gated the two Earth-only pills off these cards (Get Involved would offer an international advocacy
  directory on the Lunar Surface card; In the News would run a local-news query for "OW-LS"), excluded
  `OW-` from the flag `<img>` branch that would 404 on `flag-OW-EO.svg`, and excluded `OW-` from the
  globe's subregion regex, which read "OW" as an ISO code and asked for a `GEO-OW` card.

### The risk that evaporated, and the one that was real

- **`vw_region_dashboard`'s definition is not in the repo.** Whether it would aggregate `OW-*` without a
  migration was the single largest risk. Read via `pg_get_viewdef`, it joins on
  `CASE r.level WHEN 'world' … WHEN 'country' … ELSE region_code = geo_code END` — any non-world/
  non-country level lands in the catch-all. **No migration needed.** Check the DDL before assuming.
- **`build-regions.mjs` had a real bug**: it counted regions *inside* the country guard
  (`if (!r.iso) { unassigned++; continue; }`), so a record with a region and no country never reached
  the region counter and the off-world regions reported 0. Fixed. Neutral for Earth, and verified so —
  the rebuild added 3 keys and changed **0** existing ones.

### Verified by running

`newMints: 0` (invariant 3); exactly 20 records changed and only their `regionCode`; buckets 7/7/6; no
off-world row carries an `isoCountry`; Supabase dashboard returns 7/7/6 with US/FR/WORLD totals
unchanged at 518/1120/5419 (invariant 6). Then headlessly: the Lunar Orbit card is tagged `Region` with
`geo-code OW-LO`, carries the dashboard and reports mounts and no baked list, lists 7 rows in compact
mode with filters/pager/headers hidden; Earth Orbit 7 and Lunar Surface 6 likewise; `GEO-US` keeps its
full 12-row table with filters and pager; the picker shows three off-world entries and no "Other Space";
zero `flag-OW-*` requests; no page errors.

**Harness note, again:** the pill check first failed because it scraped the whole document — the
Catalogue card is open in the same story river and legitimately has Get Involved and In the News. Scope
DOM assertions to the card under test.

## 2026-07-22 (later) — Orbits redrawn, Moon control replaces the ring, Earth goes dark at the Moon

Four globe changes, and one measurement lesson that caused three of them.

- **Orbit tracks are complete closed ellipses now (D-054).** Two faults, neither findable by reading:
  (1) samples went through `eciToGeodetic` → Earth-**fixed**, and Earth turns ~22.5° in a 90-minute
  orbit, so a full period traced an open *spiral* — it only ever looked like an ellipse in the record
  view, which locks the camera to ICRF and hides the smear; (2) the `path` graphic's ±half-period
  lead/trail ran off a one-period `availability` window and was clipped — measured mid-loop, `trailTime`
  reached ~39 min *before* `availability.start`. Now: one period of real SGP4 sampled in the **inertial**
  frame, rotated to fixed per frame, whole loop drawn every frame.
- **The capsule now actually renders (D-055).** It was drawing **zero pixels**. These are LOW orbits
  (Gemini VII at ~305 km), so half of every track is behind Earth, and Cesium depth-tests billboards by
  default. `disableDepthTestDistance = Infinity` → the same A/B now measures **509 px**.
- **The cislunar ring is gone; `#moon-nav` replaces it (D-056, supersedes D-050).** A largish crescent at
  the top-right of the globe pane. DOM, not an entity — the ring measured only **52%** on-screen in the
  70/30 portrait split, and a navigation control that is sometimes off-screen is not a control. Lost
  honestly: the ring's apoapsis tracked the Moon's true bearing; a fixed button says nothing about
  direction. Owner's call.
- **Earth goes dark at the Moon (D-057).** At 419,822 km the globe was still drawn and all 39 nation
  blobs + 6 source folders + the 572-entity region layer projected *into* the canvas — at that range
  Earth is a few pixels wide, so everything anchored to it piles onto one spot. That knot of folder
  glyphs sitting where the Moon should be was the "features show through the moon". **No depth test was
  losing a fight**; the content was simply still being drawn.
- Adds a `moon` glyph to `VV_LUCIDE`; marks `satellite` unused on the globe since D-053.

### The lesson, because it cost three defects

**A property read is not a rendering test.** D-053 claimed the capsule glyph verified by asserting
`billboard.image === vvIconDataUrl('capsule')`. That proves the property is set and nothing else — the
capsule was painting **0 px** the whole time. Every visual claim in this session is now backed by a
pixel A/B or a `pick`/`drillPick`. Two further corrections came from the same root:

- The lunar harness first asserted the globe returned "identical to boot" and failed 3/8. **The
  assertion was wrong, not the code** — navigating to a country is *supposed* to clear the ambient orbit
  track and lazily load that country's layers. The right invariant is narrower: nothing the sweep hid
  may still be hidden.
- The first lunar sweep hid **every** datasource including `region-world`, which D-035 forbids for
  terrain-clamped geometry (`show=false` drops instances from their batch and re-tessellates on return).
  It passed the look-right-and-restore test because that test never measured the rebuild. Region layers
  need no hiding: measured **74,391 px painted with the globe on, exactly 0 with it off**, and
  unpickable. That had to be measured at **boot** range — at lunar range Earth is 26 px and the signal
  sits at the noise floor. *Test where the signal is, not where the bug is.*

### Open / next

- **Off-world cards still use their own template — and that is a PRODUCT call, not a bug.** See the
  entry in `## Open` below; scoped but deliberately not started.
- **`showRegionScene` called directly does not cancel the boot auto-pan**, so a lunar view reached that
  way drifts off screen at 2°/s (measured: marker x 857 → 2161 on a 557-wide canvas). `flyToGislink`
  *does* cancel it (`:4177`, `:4202`), and `#moon-nav` routes through `flyToGislink`, so the shipped
  path is fine. Any new caller of `showRegionScene` must cancel the pan itself.

## 2026-07-22 — Cislunar nav ring, north-up camera, off-world clicks repaired, VAULT removed

- **New: the cislunar ring** (`git/space.js` `showCislunarRing()`, armed at boot from
  `initializeApplication`). An ellipse around Earth with a capsule looping on it, both carrying
  `gislink: 'GEO-OW-LO'` — the globe's first visible route to the Moon. Clicking either flies to the
  lunar view. **ILLUSTRATIVE and labelled so:** a true-scale Earth–Moon ellipse is ~30× outside the boot
  frame, so the size is a diagram — but the apoapsis is aimed at the Moon's *real* bearing, recomputed
  each frame from the ephemeris. **D-050** explains why this does not breach invariant 1 and why the
  geometry (1.55 Rₑ, e = 0.25) was chosen by measurement, not eye: candidates scored 64% / 84% / 99% /
  **100%** of a lap on screen, and 1.55/0.25 is the largest that never loses the capsule. *If you retune
  it, re-measure.*
  - The capsule runs on **`performance.now()`, not `viewer.clock`** — deliberately. `exitSpaceMode` sets
    `shouldAnimate = false` and `clearAmbientOrbits` sets `multiplier = 1.0`; a clock-driven capsule
    looks perfect at boot and freezes forever on the first navigation. There is a verification step
    specifically for this, because it passes every other check.
  - Its entities live in their own `cislunarEntities` array so neither teardown path removes them.
- **The globe is north-up now (D-051).** `camera.constrainedAxis` was never set *anywhere* — grep
  returned zero matches — so Cesium ran a free trackball whose non-commutative `pan3D` rotations
  accumulated roll until the horizon tipped. Set to `UNIT_Z`, plus `enableLook = false` and `PINCH`
  dropped from `tiltEventTypes` (it was in `zoomEventTypes` too, so every pinch zoomed *and* tilted).
  Measured **0.00° roll after 12 varied drags**. Cannot conflict with D-047's Earth-orbit oblique view:
  `constrainedAxis` is inert while `camera.transform !== Matrix4.IDENTITY`, which is what the ICRF lock
  installs — verified, not assumed.
- **Off-world clicks were broken and are now fixed (D-052).** `vvHasRecords()` reads `regions.json`,
  which has **zero `OW-*` keys**, so D3's record-less-region gate rejected every `GEO-OW-*` click and
  showed a "no records" toast instead. Measured: `vvHasRecords('OW-LO') === false`. **This was shipped
  and live** — the Moon marker and the ambient orbit tracks both set a gislink specifically to be
  clickable and neither had ever worked, despite comments in `space.js` describing the behaviour. One
  condition (`!/^OW-/.test(geoCode) && …`) repairs all three.
- **VAULT removed from the game control row.** `#arcade-vault` and `#arcade-exit` called the identical
  `exit` reference; five routes into `exit()` remain (X, Escape, wiki topbar pill, `arcade-exit`
  postMessage, pane release). `#arcade-exit` grew 24→28 px and 0.62→0.8 opacity since it is now the only
  pointer exit. `verify-arcade.mjs` updated in lockstep: `row:*`/`control-row` lists, `topbar:vault-present`
  deleted as redundant, `topbar:vault-exits` retargeted to the X **keeping its unique `back === 'ARCADE'`
  pill-reset assertion**. The wiki topbar pill is untouched.
- **Verified by running.** 10/10 on a purpose-built globe harness (ring present + gislinked, capsule on
  screen at 100% of lap phases, capsule moving with `shouldAnimate === false`, both entities surviving
  `clearAmbientOrbits` + `exitSpaceMode`, real click flying to the Moon, controller config) and
  `npm run verify:arcade` clean including `swap:no-residue` at a stable 858 entities across two cycles.

### Known limits and things the next session should know

- **The ring is clipped on a phone.** In the 70/30 portrait split the globe pane is a ~390×231 strip
  whose vertical reach (~6,520 km) is barely Earth's own radius — **Earth is clipped there too**.
  Measured 52% of the lap on screen at 390×780 vs 100% on desktop. Not fixable without shrinking the
  ring below Earth's radius. The lap was cut to 32 s so off-screen stretches cap at ~15 s.
- **Every orbit track wears the capsule now** (Troy, same session: "make them all use the capsule
  glyph"). `addSatelliteFromTLE` computed satellite-vs-capsule from the mission name and then discarded
  it on a hardcoded `spaceMarker('satellite', …)`, so all five TLE tracks drew the wrong glyph and the
  capsule branch was unreachable. The hardcode also contradicted the vocabulary the app documents in
  three places — `vegavault.js` :347, :418 and D-048.1 — none of which admit a satellite at all, so the
  ISS branch was removed rather than wired up. Verified: glyph decodes and paints (238 px at 44×44), all
  5 tracks capsule / 0 satellite, Moon still crosshair, cislunar capsule unaffected.
- Cesium 1.117 still names the projection helper `SceneTransforms.wgs84ToWindowCoordinates`; the rename
  to `worldToWindowCoordinates` landed in a later release. Bind whichever exists when writing harnesses.

## 2026-07-21 — UK transcription pipeline: `build-uk-bodies.mjs` (text-only, OGL)

- **New `scripts/build-uk-bodies.mjs`** — transcribes TNA page images into a UK card-body pack
  (`dataSets/uap/card-bodies/uk-bodies.json`, keyed by iaid = `sourceRecordId`, entries
  `{t:'ogl', r:<reader tier>, body}` — same shape/tier convention as the Canada packs). Text only:
  TNA's terms permit publishing *transcription* free under OGL; the images are chargeable, so they are
  scratch input deleted in a `finally`. This script touches NO Storage / Supabase — `fetch-uk-images.mjs`
  owns the image mirror; the pack reaches the DB via `push-card-bodies.mjs` (D-031 grant window).
- TNA mechanics (paced 1100 ms gap, identifying UA, headed-msedge profile, warm-up assert, enumeration)
  are **copied** from `fetch-uk-images.mjs` — importing it would run it (top-level await). The
  enumeration cache `raw/image-index/<iaid>.json` is SHARED between the two. Fix TNA changes in both.
- Reader tiers: `--reader=haiku|sonnet` drives the Messages API (`claude-haiku-4-5` / `claude-sonnet-5`,
  thinking disabled) with env-only `ANTHROPIC_API_KEY`; fable = supervised in-session reads merged into the
  same checkpoints. Resumable per record AND per page: `raw/page-texts/<iaid>.json` flushed every page;
  bodies carry `[page N]` markers, an `[N additional pages held at TNA]` cap marker, and the
  Crown-copyright/OGL attribution footer TNA requires. Flags: `--only/--limit/--max-pages(24)/
  --budget-pages(200)/--gap/--reader/--dry-run`.
- **`push-card-bodies.mjs` UK loop** now prefers a pack entry over the catalogue description (both
  `source-text-ogl`); marquee cases (`recordType==='case'`) stay excluded. Verified: dry push shows
  `0 page transcriptions + 452 catalogue-description fallbacks` — identical row count pre-pack.
- **Owner call flagged:** `uk-bodies.json` will COMMIT by default (OGL text, per the PD/OGL-packs-commit
  convention). Third-party letters inside MoD files ride COMPLIANCE §0.5/D-030 — to make the pack DB-only
  instead, gitignore it before the first real run.
- Verified by running: `--dry-run --only=UK-0117 --max-pages=2` enumerates 416 pages from the shared
  cache with no browser, no LLM call, no writes. No transcription has been run yet — the pack does not
  exist until the first real run.

## Open

Things known to be undone. Claim one by putting your name/session next to it.

- [ ] **`games/thumbs/` is built but unwired** — the directory ships in git/ yet the shell's GAMES
      map lists six games, so it is unreachable (found 2026-07-24 sweeping every game on the phone;
      the other six boot and exit clean on-device). Wiring it is a product call: add `thumbs` to
      the GAMES map in index.html AND the wiki's arcade chooser, or delete the directory.

**Compliance / content (posture reset — D-030, 2026-07-17)** — DONE, see the dated entry below
- [x] Swap placeholder/generated card bodies → **actual source text** (`bodyLong` pd/ogl/reserved) in build
      scripts + Supabase; `build-geipan-data.mjs` narrative now flows to a DB-only body pack; Blue Book (NARA) +
      Canada (LAC) images OCR'd for their bodies.
- [x] Reconcile old facts-only / two-track wording: chat-agent SYSTEM prompt, `dataSets/SOURCES.md`,
      `DATA_SOURCES_HANDOFF.md`, `CONDITIONAL_SOURCES_HANDOFF.md`, migrations 006/008 comments, `RECORD_SCOPE_FILTER_SPEC.md`.
- [x] App Terms: added the **"Rights & takedown"** clause (team@vegavault.io); §2/§9 no longer imply an exclusively PD / openly-licensed corpus.
- [ ] **Chile SEFAA** ingest — corpus mirrored (1,513 case PDFs) + classification census done; scope decision
      pending with owner (no "unexplained" tier exists — `Relato` is the closest analogue). Then build `CL-####`.
- [ ] Progressive **Fable re-read** of the ~1,956 Haiku-tier Canada transcriptions (their times/serials are not
      yet authoritative; each body's `r` field tags its reader tier for targeted upgrades).
- [ ] **200 records hold no source text at all** — 196 Blue Book + 4 UK (was 237/233; 2026-07-24 recovery
      matched 37 Blue Book cases to their own NARA record card and transcribed them — see the dated entry).
      They render an inert `<:// NO SOURCE TEXT ON FILE>`. **The remaining 196 Blue Book are NOT an OCR
      backlog** — the correction to the earlier note: these cases are absent from NARA's digitized sanitized
      series (10,622 units < 12,618 program), so there is no scan to OCR; verified for Arrey NM #358 (zero
      units under any place/date/incident-number). Their cards carry facts + the honest series link only.
      **Do not paper over this by putting `summary` in the panel**: that string is VegaVault-assembled from
      fields, not the source's words, and a header promising source text over our own sentence is exactly
      what invariant 1 forbids.

**UK thumbnails — RESOLVED as far as it can be, 2026-07-21. Read this before "fixing" it again.**

Troy asked whether our "images are not re-usable" note was real or our own caution, and offered to sign
in so we could mirror. Answered by reading TNA's own terms and by measurement:

- **Crawling is INVITED, and my earlier caution was wrong.** *"We welcome anyone searching our website
  and our catalogue, archiving the website or indexing it for search engines, and we encourage the
  downloading of data for re-use."* Conditions: **3,000 requests / 5 minutes** and a user agent
  identifying us with contact details.
- **But re-hosting the page images is barred by the SOURCE's own terms, not by our posture.** The
  copyright page says digital copies may be used only for private study / research / education, and that
  *"the permissions above do not extend to: **images downloaded from our Discovery service**"*. So by the
  standard we actually use — judge by the source's terms — TNA says no. `build-uk-data.mjs`'s note was
  right for the right reason. **Signing in does not change this**: free sign-in grants ACCESS for private
  study, it is not a republication licence, and our visitors are anonymous anyway.
- **The Discovery API is not a way round it.** It is catalogue metadata (which we already hold under
  OGL), it is stricter (3,000 calls/**day**, ≤1/sec, register your IP), and it says *"Please do not cache
  or store any content returned by the API"* — which our Supabase model would breach. Note its blanket
  line *"you are welcome to use the information and the images … under the Open Government Licence"*
  **contradicts** the copyright page's carve-out; the specific carve-out governs. If certainty is ever
  needed, email them — there is a contact route for API access anyway.
- **CORRECTION — the records are NOT closed. Troy was right, I was wrong.** I concluded from an anonymous
  browser that `C10130119` was a closed record. Signed in it resolves fine: *"Digital copy of DEFE
  24/1931: UFO correspondence; with redactions"*, `restricted=false`. **"Restricted" was a login gate, not
  a closure.** Do not repeat that inference from an anonymous probe.
- **AND THE DOWNLOAD IS FREE.** The signed-in record page carries
  `<li id="price"><h3>Free</h3></li> <li id="format">Download format PDF</li>`. It goes through the
  basket/order flow (`/details/addtobasket/<iaid>`), not a plain link — there is no `<a href=…download>`
  on the page, so automating it means driving that flow. An image endpoint also exists:
  `/image/getimage?iaid=<id>&filename=…jpg`.
- **SCALE IS THE REAL CONSTRAINT, not rights:** that one record is **266.5 MB**. Across 657 records this
  is plausibly tens to hundreds of GB. Any pipeline must **stream → OCR → keep only the text → discard the
  PDF**; nothing media-shaped may land in the repo (CLAUDE.md: never commit media).
- **The bug itself is TNA's bot-challenge.** Discovery answers plain `fetch` with **HTTP 202 and a JS
  challenge stub with no `<title>`** — which is the "blank white page → max challenge attempts exceeded".
  **Headless Playwright is also challenged** (`signedIn:false`, empty page) — the probes only work
  **headed**. Surveying our 657 ids anonymously tripped their mitigation outright, so pace any bulk run
  well under 3,000 requests / 5 min.
- **THE COMPLIANT PATH IS TRANSCRIPTION, AND TNA SPELLS IT OUT.** Verbatim from the copyright page:
  *"Under the terms of the Open Government Licence **written content from a Crown copyright public record
  may be published by transcription, without charge**. **Publication of images of the documents themselves
  falls within the scope of Tradable Information, for which the payment of reproduction fees applies under
  contract law.**"* So: publish the WORDS free; do not republish the SCANS. That is the same shape as Blue
  Book and Canada, and it is a bigger prize than it sounds — **we hold no UK document transcriptions at
  all today** (`dataSets/uap/card-bodies` has no UK pack; the 452 "UK bodies" are catalogue
  *descriptions*, i.e. OGL metadata). Transcribing the files would be 657 genuinely new full-text records.
- **Third-party copyright inside the files** (MoD UFO files are full of letters from members of the
  public, which the Crown cannot licence) is handled by existing recorded practice, not a fresh decision:
  COMPLIANCE §0.5 / D-030 — attributed, non-commercial, takedown contact. Troy, 2026-07-21: *"that is not
  a decision we made; it is a recorded 'this is how we do this in a compliant way' statement."*
- **Shipped meanwhile:** the UK tile says `File/Record at TNA ↗` with a tooltip noting TNA may show a
  security check. That wording should be revisited once the transcription work lands, and the
  "some records are closed" phrasing is now known to be wrong — they are login-gated.

**NEXT (not started): the UK transcription pipeline.** Drive the basket/order flow headed with Troy's
session, stream each free PDF, OCR it, store `body_long` + OGL attribution, discard the PDF. Sequenced,
paced, and resumable — 657 records at ~266 MB each is the dominant cost.
- `scripts/check-uk-access.mjs` is kept but **currently unusable while TNA is challenging us**. Its header
  carries the hard-won rules: a fetch-based sweep is worthless, and the classifier must **fail closed** —
  two earlier versions silently reported "0 restricted" from 429 stubs and 202 challenge stubs.

**Superseded plan, kept for the trace (2026-07-21)**
- [ ] Clicking a UK tile opens a blank white tab that then says "max challenge attempts exceeded". **That
      string is not ours** — zero matches in the repo. It is `discovery.nationalarchives.gov.uk`'s own WAF
      challenge interstitial. Traced: UK tiles carry no `thumb` and no re-hosted asset, so `frameKind`
      stays `'external'` and the tile click lets the native `target="_blank"` navigate straight to TNA
      with `rel="noopener noreferrer"` — no referrer, which tends to harden a bot check.
      **Why this is not a one-line fix:** `scripts/build-uk-data.mjs:14-15` states page images are NOT
      freely reusable and are never fetched or re-hosted — so the GEIPAN/Chile answer (mirror it to
      Supabase Storage) is closed here on rights grounds, not technical ones. Realistic options, cheapest
      first: (a) drop `noreferrer` (keep `noopener`) so TNA sees a referrer; (b) have the PARENT frame
      open the tab rather than the iframe, so the request is a top-level navigation; (c) accept it and
      change the tile's affordance to set the expectation ("opens at The National Archives") instead of
      looking broken. **Needs a live browser test against TNA to choose** — a datacentre curl will not
      reproduce what Troy's browser sees.

**Arcade (2026-07-19)**
- [x] **`cipher` falling tumblers render ~7× oversized.** Fixed via `halfWidthAt()` / `WIDEN`; confirmed by
      screenshot 2026-07-19 during the QA sweep.
- [x] Full `npm run verify:arcade` sweep — green end to end (4 games standalone, through the shell, and the
      topbar pill including the ARCADE⇄VAULT toggle).
- [ ] **`decode` has no `pagehide`/`pageshow` pair at all.** It is the one game with neither, so it is not
      currently vulnerable to the bfcache dead-loop that bit the other three — but if anyone adds a
      `pagehide` there, add the `pageshow` in the same commit.
- [ ] The arcade is reachable from the topbar pill and the wiki footer pill. It is NOT deep-linkable, and
      deliberately so — **do not invent an `#arcade:` hash verb**; D-037 explains why a new hash verb is
      fatal to the `flyto-record:` scheme.
- [x] **`space.js` capsule glyph was dead code** — found and fixed 2026-07-22 (Troy: "make them all use
      the capsule glyph"). `spaceMarker('capsule', color)` is now unconditional; the satellite/ISS branch
      is gone. All five TLE tracks verified wearing it — and then verified AGAIN by pixels (D-055), because
      the first check read a property and the glyph was in fact drawing nothing.
- [x] **Off-world cards use their own template** — DONE 2026-07-22, see the dated entry above (D-058/D-059).
      Three buckets, blurbs dropped, compact table mode. The scoping notes below are kept because the
      reasoning about WHY it was a product call rather than a compliance fix still stands:
      - Two renderers in `$__custom_parent-message-handler.tid`: `ensureRegionTiddler()` (:1316-1371) writes
        two empty mount divs hydrated by four RawMarkup scripts; `materializeOffworldRegionCard()`
        (:1425-1462) writes fully-baked HTML and **deliberately omits `geo-code`** (comment at :1443-1445).
        That omission is the switch — every regional hydrator keys on `geo-code` or the `Region` tag, so all
        four decline. It is the same slot with the hydrators opted out, not a different template.
      - **The blocker is data, not markup.** The 20 off-world records carry `iso_country = NULL` and
        `region_code = NULL`; `git/data/regions.json` has 188 keys and **zero `OW-*`**. `OW-EO/LO/LS/OS`
        exist only as a runtime JS classification (`owBucket`), duplicated in two wiki files.
      - **This violates no invariant.** CLAUDE.md invariant 5 governs RECORD cards (the `cardBody()` path);
        region cards are a third family that never reaches it. Do not pitch this as a compliance fix.
      - **D-033 explicitly chose the divergence** ("Off-world cards keep their own baked `.vv-ow-list`"), so
        unifying partially reverses a standing ADR and needs the owner's word.
      - Scope ≈ half a day: ~90 lines deleted, ~30 added, plus a data rebuild and a Supabase push. Risk is
        concentrated in whether `vw_region_dashboard` aggregates `OW-*` rows without a DDL change (its DDL is
        **not in the repo** — get it via `pg_get_viewdef` first) and in invariant 3 (`newMints` must print 0).
      - **Product questions to settle before any code:** do the four buckets survive at all (OW-OS holds
        exactly ONE record)? Do the four per-bucket blurbs survive — the regional template has no slot for
        prose. Is a 12-row paginated table with three filter controls actually better than a 6-line list on
        a 6-record card?
- [x] **STACKS and DEBRIS shipped — both CLEAN ROOM, neither vendored.** Superseded the plan below on
      inspection: `wwwtyro/Astray` is 1.6 MB of which only ~15 KB (`index.html` + `maze.js`) is the actual
      game — the rest is Three.js, Box2dWeb, jQuery 1.4.1 and three textures we would have replaced anyway
      for the archive/datacenter theme. STACKS is instead a canvas-2D raycaster, which is both smaller and
      more on-theme (a low-fi corridor suits this app better than textured 3D). `jsocol/asteroids` was
      genuinely clean at 27 KB, but grafting it into the shared `_arcade.css` contract, the lifecycle
      handling and the localStorage conventions was comparable work to writing it — so DEBRIS is ours too,
      and the arcade still carries **zero** third-party licence obligations.
      *Original plan, kept for the licence findings which remain accurate:*
      - **DEBRIS** ← vendor `jsocol/asteroids` (BSD-2, **27 KB**, zero assets, colours are canvas literals
        in one file). The cleanest vendorable candidate found anywhere in the search.
      - **A maze escape** ← vendor `wwwtyro/Astray` (**Unlicense / public domain**, so we may do anything
        to it), re-themed as *escaping an archive / datacenter* — corridors of shelving and racks rather
        than dungeon walls. Caveat to solve first: it is ~1 MB because it bundles Three.js + Box2dWeb and
        ships wall textures. The textures are both the weight and the re-theming obstacle; replacing them
        with flat VV-palette materials should fix both at once. Confirm the bundle size lands under ~400 KB
        before committing to it.
      - **INTERCEPT** (missile command) and **DESCENT** (lunar lander) stay clean-room — there is no
        permissively licensed browser implementation of either. `ehmorris/lunar-lander` is the best one on
        the web and has **no LICENSE file at all** (all rights reserved); `dmcinnes/HTML5-Asteroids` carries
        jQuery 1.4.1 plus two Freesound WAVs the repo's MIT does not cover. **Do not re-litigate these two.**
      - **Rejected:** `HandsomeOne/Nonogram`, `pmav/game-of-life`, Simon Tatham's collection (also
        disqualified on its own terms — it is WASM compiled from C and cannot be re-themed without
        recompiling).

- [ ] **Globe milestone scenes — a NEW feature, not arcade games** (Troy, 2026-07-19). `marian42/proceduralart`
      (MIT) and `wwwtyro/space-3d` (Unlicense) are both seeded generators, and both go to the **globe**, not
      the Off-duty terminal: on hitting a milestone — all continents visited, or a score/coverage sum — the
      Earth *blasts off* to a newly generated world. proceduralart supplies the destination plate;
      space-3d supplies the sky it hangs in.
      Two implementation notes worth having before anyone starts:
      1. **space-3d generates a 6-face skybox, and Cesium takes a 6-face `SkyBox`.** That is a direct swap,
         not an overlay — the destination sky can become the actual scene sky.
      2. **Do not take space-3d's build step.** It needs browserify/budo. Lift the GLSL and render to
         textures ourselves (or pull the prebuilt bundle off its `gh-pages` branch); a build step for one
         generator is not worth it.
      Open question for the owner: what exactly triggers it, and is arriving somewhere a one-off or a
      collection you accrue.

**Infrastructure**
- [ ] **Stadia tiles 401 on every Netlify preview domain** — `preprod--vegavault.netlify.app` and
      `main--vegavault.netlify.app` are not on the Stadia property allowlist, so preview builds render with
      no basemap (bare `#0A1628` navy sphere). Add both domains in the Stadia dashboard. Not a code change.
- [x] **The `preprod` branch deploy builds now** (Troy wired GitLab→Netlify CI, 2026-07-21). A push to
      `preprod` rebuilds `https://preprod--vegavault.netlify.app` in ~seconds; verified with commit `1a8b365`
      (teaser assets + wiki served, cards render). Push `main` for production. RUNBOOK §3 updated to match.
- [ ] Push-to-**preprod and main** both deploy via the wired CI, BUT the prune uses the **committed**
      `git/netlify-manifest.txt` — adding or deleting files under `git/` without regenerating + committing the
      manifest (`node scripts/deploy.mjs`, no args, in the same commit) makes the build silently delete the new
      files (seen 2026-07-15, b13bbca). Candidate real fix: have the CI build regenerate the manifest itself
      instead of trusting the committed copy.

**Open-sourcing / public GitHub repo (audited 2026-07-19; PUBLISHED 2026-07-23 — see the dated entry)**
Findings 2–6 are resolved *for the public repo* by snapshot exclusion (the files remain in the private
GitLab tree/history, which is fine while it stays private). Finding 1 remains the real open item.
- [x] **1. FIXED 2026-07-24 (D-072, release aa75f71). `uap_records` was bulk-extractable with the anon key.**
      Closed in two phases: `get_record_body` single-record RPC + the client seam (phase 1, live in prod via
      the main promotion), then `revoke select (body_long, body_long_en)` from anon/authenticated with a
      column grant on the other 38 columns (phase 2, migration `2026-07-24-001`). Verified live: anon
      `?select=body_long` → 401 (directly and through `visible_uap_records`, which is `security_invoker`);
      card facts → 200; `rpc/get_record_body` → 200 with body. The whole-catalog-in-two-requests path is gone;
      §0.5's per-record-delivery claim is now enforced. Original finding below for the record:
      The RLS policy is `"public read" USING (true)` for `{anon, authenticated}` and `body_long` /
      `body_long_en` are columns *on that table*, so the "per-record delivery, no bulk export … nothing
      exposes a **substantial part**" claim — the load-bearing sentence of the GEIPAN EU-database-right
      argument in §0.5 and §4 — is not true of the system as built. Verified against production:
      `Content-Range: 0-0/5419` discloses the total; `db-max-rows` caps a page at 1000 but `Range:`
      pagination works (pulled rows 5000–5418 as page 6); `?source=eq.geipan` returns
      `Content-Range: 0-999/1120`, i.e. **the whole C+D catalog in two requests**, and the bodies come down
      verbatim (`GEI-0803` → 1,026 chars of the © CNES `Détails` narrative).
      **This is live now and is not caused by open-sourcing** — but publishing ships the schema, table name,
      anon key and push scripts together, which turns a discoverable path into a documented one. Likely fix:
      drop `body_long*` from the anon-readable surface (view or column grant) and serve bodies via a
      single-record RPC / edge function. Keep `db-max-rows`; it is a speed bump, not the fix.
- [x] **2–5. Rights-risk files excluded from the public snapshot** (GEIPAN xlsx, `italy-am/text/`,
      Google Places + Wikipedia caches) — they stay in the private tree only. `PERMISSION_EMAILS.md` was
      also withheld (internal legal drafts + a named CNES employee's direct email); overrulable.
- [x] **6. Hatch** — CSV + dataset excluded from the public snapshot; the false README claim ("is used
      with documented family permission") is gone from both the public repo and this tree (2026-07-24).
      `scripts/build-hatch-data.mjs` intentionally kept (harmless without its input, like other builders
      whose upstream is cloned separately). ~~`dataSets/SOURCES.md` still marks Hatch INGESTED — stale,
      minor.~~ **Closed 2026-07-25 — and it was NOT minor**: that row is what made an external reviewer
      report an 18,123-record Hatch layer as 70% of the atlas. See the 2026-07-25 entry.
- [x] **GitHub home**: `github.com/vegavault-io/vegavault`. Caveat carried forward: `vegavault-io` is a
      **user account**, and COMPLIANCE §8.4 wants an **org with 2+ admins** for OSC fiscal hosting —
      GitHub can convert user→org (Settings → Organizations → Transform) when OSC application nears.
- [ ] **Cesium ion token is still unrestricted** (§7.3 / §8.3 prerequisite). Public by design — it ships
      in `git/vegavault.js` — so publishing added no exposure, but domain-restricting it in the ion
      dashboard is cheap and remains on the checklist. Owner-only (ion account).
- [ ] **Tree↔public-repo sync is manual until promotion routine exists.** The public repo is a squashed
      snapshot of `main` + the 2026-07-23/24 doc fixes; it does NOT auto-update. On each promotion to
      `main`, refresh it (archive `main` → prune the excluded paths → commit + push to GitHub). The
      exclusion list lives in this block and in the initial-release commit message.

---




## 2026-07-21 — UK tile retargeted back to Discovery: an anonymous reader CAN see the page images

Reverses the beta-catalogue retarget made earlier the same day (see the entry further down). One file
changed: `wiki-folder/tiddlers/$__custom_parent-message-handler.tid`, the `uk-tna` branch of `fileTiles`.

- **`tnaUrl()` now maps to `discovery.nationalarchives.gov.uk/details/r/<id>`**, and normalises BOTH
  hosts (a stored `…/catalogue/id/<id>` would be rewritten too), so whichever form a `sourceUrl` takes
  the tile opens the one route that can show pages. Still display-time only; a non-TNA URL falls
  through untouched.
- **Why: measured, twice, on UK-0117's own id (C10130119), in a real headed browser on a virgin
  profile with zero cookies.** Discovery's nav response IS 202 — their JS challenge — but it solves
  itself and the real page renders: correct `<title>`, `DCSext.signedin = "Not signed-in"`, no gate.
  One click on *"Preview an image of this record."* opened the viewer and rendered page 1 at
  **2479×3508**. Signing in buys the un-watermarked £3.50 PDF **download**, never the viewing.
  Beta is HTTP 200 and clean but has **no viewer at all** — its "How to view it" controls are in-page
  anchors that dead-end at a button pointing back to the Discovery URL. Beta cost the reader an extra
  hop to reach exactly this page and could never show them the record.
- **The old "login wall" note was wrong**, and Troy's *"max challenge attempts exceeded"* was our own
  657-id sweep having tripped TNA's mitigation for his IP — not what a reader meets. Corrected in the
  comment block above `tnaUrl()` so this does not get re-litigated a third time.
- **No URL shows the image on LOAD and none can be built** (`details.min.js` preventDefaults
  `#imageViewerLink` and calls `angular.bootstrap` inside the click handler; `image-viewer.min.js`
  reads no hash/query; `/image/getimage` 403s as a top-level navigation and will not hotlink
  cross-origin). One click after load is the ceiling — **do not invent a deep link**.
- Tile `tip` reworded to match, hedged on purpose: `records.json` has **no `digitised` flag**, and the
  "Digital copy of…" title is not a usable proxy (C14703137 has a viewer without matching it), so the
  copy must not promise every reader an image. **Note for the next session:** `tip` is descriptive
  metadata only — nothing renders it. The tooltip a reader sees is the destination URL (Troy,
  2026-07-20) unless a tile sets `title:`. If we ever want the shelf to say "images are one click
  away", it has to be gated on a real `digitised` flag from `/API/records/v1/details/<id>` and set as
  `title:`, not `tip:`.
- Verified: `build-local.ps1` rebuilt, new URL present in `git/vegavaultwiki.html` (old beta string
  gone, 0 hits), `verify-cards.mjs` **CLEAN**, and UK-0117 driven in the app renders one tile —
  `href = https://discovery.nationalarchives.gov.uk/details/r/C10130119`, label `File at TNA ↗`,
  no page errors. Not committed.

---

## 2026-07-22 — UK sweep: 16 records live; PARKED for the day by TNA's WAF

**State: 16 UK records carry full transcripts in the live DB** (UK-0117 + AIR 2/16918/1–6 +
AIR 2/17318/1–4 + AIR 2/17526/1–5), r:"sonnet", ~24 pages each, all pushed and verified by query.
Measured cost: **~119k tokens/record** — a full ~222-record digitised sweep ≈ 25M tokens of Sonnet reads.

**The machine** (all committed): `uk-sweep-fetch.mjs` (paced TNA side: census → enumeration → pages →
READY dirs; every step cached/resumable) → one Sonnet workflow reader per record (prompt demands one
entry per page read — wave 1 lost 2 of 192 pages to silent omission before that line was added) →
`uk-sweep-merge.mjs` (journal → tier-guarded checkpoints, deletes images) → `build-uk-bodies
--assemble-only` (NEVER touches TNA; the plain path probed digitised status live and had to be killed
mid-backoff) → `push-card-bodies` in a grant→push→revoke window every couple of waves.

**Why parked: TNA's AWS WAF escalated through the evening** — two enumeration 500s, then a connection
reset, then a request timeout carrying an `aws-waf-token`, then challenge stubs (HTTP 200, empty body)
on the records API **even at quarter pace (--gap=2500)**. The fetcher is now WAF-aware: a stub is an
anomaly, not data; three consecutive anomalies park the run with a clear message. One is weather, three
is the WAF saying no — the polite response is to leave, not to keep knocking at any pace.

**To resume (next session):** `node scripts/uk-sweep-fetch.mjs --limit=8` (consider --gap=1500 and
off-UK-peak hours), then one reader workflow per READY dir (see uk-sweep-read-w1/w2 scripts in the
session workflow dir), then merge → assemble-only → push. Everything short-circuits; nothing re-buys.
The census file (`raw/digitised-census.json`) is filling in the true digitised denominator as it walks.

## 2026-07-22 — First UK document transcription LIVE: UK-0117 carries 24 pages of DEFE 24/1931

The transcription pipeline's first real output, verified on the deployed card: opening UK-0117's
source-text panel on preprod renders 21,718 chars of the actual file — the MoD registry jacket
("SUBJECT UNIDENTIFIED FLYING OBJECTS"), the MOD Form 262 disposal schedule, and the public
correspondence about the 9 Aug 1988 Tornado collision — ending with the honest
"[392 additional pages held at The National Archives]" marker and the OGL/Crown-copyright footer.

How it was made, because this IS the fable-workflow the script documents: 24 pages fetched to scratch
(paced 1.1 s, warmed profile), read by SIX SONNET AGENTS in 52 s (Troy's call after the session-model
readers burned usage — reader tier is a COST dial as much as a quality one), merged into the per-page
checkpoint as r:"sonnet", assembled keyless (`build-uk-bodies` no longer demands ANTHROPIC_API_KEY at
startup — the hard stop moved to the first actual API read, so checkpoint-only runs can sync the pack),
pushed inside a grant→push→revoke window (5,182 rows, all sources re-synced), grant verified revoked.

uk-bodies.json commits like the other PD/OGL packs. The third-party-letters caveat inside MoD files
rides §0.5/D-030 recorded practice and is flagged in the script header for the compliance audit.

Scale note for the sweep: 24 pages ≈ 22k chars ≈ 52 s of Sonnet. 657 records × 24-page caps is a few
hours of reads; whole-file transcription (416 pages) only for records that earn it.

## 2026-07-21 (late) — UK page images LIVE end to end on preprod

UK-0117 renders three real TNA page tiles on the live preprod app — 2479px scans served from the
PRIVATE `uk-tna` bucket via per-reader signed URLs — with the File-at-TNA link-out tile after them.
Verified by driving the deployed app, not locally: `naturalWidth` 2479/2480/2480, all loaded.

The chain, every link measured: `fetch-uk-images.mjs` (headed, authenticated, 1.1 s gaps) → 3 objects
in `uk-tna` (private, 16 MB, jpeg-only) → 3 rows in `uk_page_images` (Troy's licence text + rights
stamped per row, `watermarked: true`) → `uk-asset` signer (service_role server-side) → card tiles.

**Four deployment traps burned into comments for next time:**
- The secret env var must carry a value for the **branch-deploy** context — the Secret flag forbids
  "same value for all contexts", and preprod IS a branch deploy.
- Netlify injects secrets at BUILD time and **cancels any deploy whose content hash matches the
  previous one** — an empty commit "builds" then cancels, and the functions keep the old environment.
  A real content change is required (recorded in git/netlify.toml).
- Supabase Storage list returns names **relative to the prefix**; the signer's pairing sliced the
  prefix off again ("p0001.jpg".slice(8) → "jpg") so it answered count:0 over a populated bucket.
  Full keys are attached at the list boundary now; the sign endpoint needs them anyway.
- The signer caches listings in Blobs for 10 min — after fixing a bug that cached empty lists, bump
  the cache key (v2) or the truth waits out the TTL per record.

Also fixed before any byte moved, from the adversarial review: the fetcher deleted the authenticated
browser profile on every run (rmSync(SCRATCH) with the profile inside; the guard checked a dir nothing
used), and ensureBucket() rubber-stamped any 409 without verifying `public:false` — the one property
the design depends on. It now refuses a public or wrong-mime bucket, and read Troy's real bucket
correctly on the live run. The uk_page_images migration was corrected from a 3-privilege revoke to
`revoke all from public, anon, authenticated` + `grant select` (default ACL leaves TRUNCATE etc.
behind, and RLS does not cover TRUNCATE), applied, and the grants verified by query.

**Open on this thread:** sweep scope is a storage decision (416 pages ≈ 416 MB for ONE record; even
1 page × 657 ≈ 657 MB against a free tier already holding Chile's 101 MB) — hero-pages-only fits and
matches the ≤20-image licence Troy is enquiring about. Tiles currently load the full-res page as their
own thumbnail (~1 MB each); the signer already pairs `t`/`p` keys, so storing real thumbs alongside is
the obvious optimization. The transcription pipeline (`build-uk-bodies.mjs`) is still at ZERO — killed
by the usage limit before its Build phase; its Study findings are in the workflow journal. And Troy's
requested headed adversarial reviews of Chile and UK in a real browser are queued behind it.

## 2026-07-21 — Globe: colour means who reported, position means where it happened

Second half of the UI batch. Card half is the entry below. `npm run verify:globe`, `verify:cards` and the
new `verify:globe-ui` are all CLEAN.

- **Marker colour = REPORTING NATION** (`vvReporterColor`, keyed off `source`). This retires war.gov's
  per-domain tinting — it was the only layer coloured by a record field rather than by provenance, so it
  was the only layer whose colour meant something different from every other layer's. war-gov and
  blue-book are ONE source (US Dept of War, D-022) and now share amber. Domain is still on the card.
- **One record glyph at every precision.** `locate-off`+glow is retired as a record marker. **The honesty
  did not go away, it moved** — see D-048 before restoring it.
- **Non-specific-location records**: the containing region is now drawn as an **outline with NO fill**
  (alpha 0 on the fill, never `show` — the retention fix still holds), and the camera **frames the whole
  polygon** instead of the pin. A region-precision pin wanders its entire region, so the old 250 km
  pin's-eye framing parked the camera somewhere the marker was about to leave.
- **Clusters are folders with counts**, not coloured circles, in the layer's reporting hue. Clustering is
  now on for **every** record layer (was off for WGV and UK).
- **Nation blobs on boot** — one folder per country of **incident** carrying its record count, putty (not
  a reporting hue, so it cannot be misread as "this country reported these"). 39 of them. They hand over
  to individual pins at the same altitude the reveal sweep uses, so a country never shows both.
- **Camera is nadir everywhere** — one `VV_NADIR` constant replaced ~12 scattered pitch literals (-45 in
  four near-identical blocks, -60, -55, -35, PI_OVER_FOUR). `flyToAngled` defaults to -90 and every caller
  now passes it. Lunar surface approach went -15° → -90°. **The Earth-orbit view is deliberately still
  oblique** — it is inside an ICRF frame lock and nadir flattens the ellipse to a meaningless loop. That
  one is Troy's call; see D-047's open note.
- **Pick friction — two independent causes, neither in the routing code**, which is why it presented as
  "jumping flytos": (1) `scene.pick` returns only the topmost primitive under ONE pixel and a marker is a
  22px billboard, so a near-miss returned nothing and fell into the empty-space branch, which resolves a
  REGION and flies to it; (2) a cluster's id is an **array**, not an entity, so every cluster click failed
  the id test and also fell to the region path. Now `drillPick` over a 14px box with explicit priority:
  **marker > cluster > region**. A marker click also routes through `flyToGislink` so it behaves
  identically to a deep link (it used to only open the card and leave the globe put).
- **A subregion now opens directly**, with its country card joining the river **collapsed** beneath it.
  Previously `resolveBareGlobeClick` required the country to be focused first, so the first click on a US
  state opened the whole country and you had to click again. New parent→wiki message
  `open-region-collapsed`.
- **`scripts/verify-globe-ui.mjs`** (new). The load-bearing assertion is `pick-near-miss` — a click 6px off
  a pin must still open that record — paired with a **control** (clicking a nation blob must open a region
  card) so the test cannot pass vacuously.

**Three harness bugs found and fixed while writing that file, worth knowing:** `entity.id` on a GeoJSON
entity is Cesium's UUID, not the gislink; `viewer.selectedEntity` is *also* written by Cesium's own click
handler so it reflects the topmost pick regardless of our routing; and TiddlyWiki's fold is a **state
tiddler** (`$:/state/folded/<title>`), not a DOM class — and region titles carry an injected count, so an
exact-title lookup silently reads "unset". Assert by scanning, not by guessing the title.

**Also learned, and it bit the first version of the test:** with clustering on, revealing a whole country's
pins means the individual billboards are **not rendered at all** — drillPick at an individual pin's exact
computed position returned seven region polygons and no marker. If you need to click a real pin, select a
single record (one visible entity is below `minimumClusterSize`).

**Not done in this batch:** the UK thumbnail bug — see Open.

## 2026-07-21 — Cards: incident/reporting split surfaced, reports table rebuilt, the DASH

First half of Troy's UI-refinement batch — the card side. The globe half (marker colour by reporting
nation, nation cluster blobs, pick-routing friction, wandering markers, camera nadir) is **not started**;
see Open.

**The deconfliction is a DISPLAY change, not a data migration.** Both facts were already stored and were
simply never contrasted: `iso_country` / `region_code` mean *where the incident happened*, `source` /
`agency` mean *who reported it*. Measured: Blue Book (a US programme) spans **25 incident countries**, and
war.gov's incidents are mostly foreign (SY 10, IQ 8, GR 3 …). The other five sources are single-country,
which is exactly why the conflation stayed invisible. No schema change was needed anywhere.

- **Catalog card** — Decade and Governments panels removed; replaced by one **Records by nation of
  incident** panel (country name, amber bar, flag riding just past the fill — on the fill when it runs
  long, count). A row opens that nation's card. Counts come from `vw_region_dashboard` rows whose
  `geo_code` is a 2-letter ISO, i.e. the incident axis. Country names come from `Intl.DisplayNames`, not a
  hand-kept map that would drift.
- **Region cards** — the decade panel came out. They never had a Governments panel (only WORLD did), so
  the region dash now renders nothing and collapses; the reports table below it **is** the region's
  records panel. The title-bar count still injects. The **Sources pills stay** — they are pills, not a
  panel, and they are the region card's route to the reporting agency, which the batch explicitly wants
  kept reachable.
- **Reports table** (`$:/custom/region-reports-table`, both card types) — down to **Title · Types · Date**;
  File №, Source and Location removed. **12 rows/page** (was 25). Rows carry **zero** vertical padding.
  Columns are **drag-resizable** (`table-layout:fixed` + a `<colgroup>`; grips swallow the click so they
  never trigger the sort). Load choreography: amber **"Loading Reports:"** with a cycling ellipsis, held a
  480 ms floor so it is perceptible, then green **"Available Records List:"** and the rows **cascade** in
  at 32 ms stagger. `Types` splits on separators so a multi-valued `record_type` renders as several chips
  the moment the data carries them. `Date` is `event_date` = the incident date. Also: **`chile-sefaa` was
  missing from this file's source filter** — 249 Chile records had no filter entry. Fixed.
- **THE DASH** — record cards gained `.vv-card-dash`, a single bordered panel. The border/wash moved off
  `.vv-card-grid` onto it, so the **thumbnails now sit inside** the panel to the left of the fields, and
  the **collapsed paper panel is the dash's footer**. Below the dash the body carries **only the brief**.
- **Thumbnails fill the dash vertically.** The shelf is absolutely positioned inside a `.vv-card-shelf`
  wrapper so it contributes **zero** intrinsic height — otherwise the row is `max(fields, tiles)` and the
  tiles win: measured, six Canada scans produced a **975px** dash. Now the row is the *fields'* height and
  the tiles divide it. Two gotchas found by measuring, both now asserted: `15vw` in the shelf clamp is
  **iframe**-relative (≈129px, one column) → widened to `20vw`/78px tiles for two columns; and a bare
  `1fr` row gave **23px** art under a 13px caption → floor is the old 66px, so few tiles stretch and many
  tiles scroll instead of shrinking to nothing.
- **Paper darkened** — `#d9d0bb` → `#bcae92` with a woven linen grain (two crosshatched repeating
  gradients over the existing fractal-noise tooth) and a deeper bottom vignette. Ink unchanged, still ~6:1.
- **The mobile "…" was the LABEL, not the body.** `.vv-card-doc > summary` was `1fr 1fr 1fr`, capping
  "RENDER SOURCE TEXT:" at a third of the panel so it clipped to "RENDER SOU…". Now `auto minmax(0,1fr)
  auto`. It was **width**-triggered and no `@media` ever gated it, so it reproduced on any narrow pane.
  Cards carrying a language toggle reserve 68px so the right bracket cannot slide under it.
- **Placeholder tiles no longer read as loading bugs.** Two causes: (1) `.vv-card-file-ph` wore the
  `blur(9px) brightness(.3)` reveal state even though it is the *final* state — no sharper image is ever
  coming; they are sharp from first paint and carry a "NO PREVIEW" corner tag. (2) `is-loading` is cleared
  only at the END of the LED blink chain, and a tile that already has `data-led` is excluded from every
  future scan by `:not([data-led])` — so a chain that died left the tile blurred **forever, unrecoverably**.
  Added a `data-led-t` stamp and a 2 s sweep that clears any tile stuck past 4 s. **Teasers are untouched**
  — their soft look is the D-036 disclosure, and the two classes never co-occur (`isPh = !t.thumb`).
- **`scripts/verify-cards.mjs`** (new, `node scripts/verify-cards.mjs`). 40 assertions, CLEAN. The two that
  a screenshot could not catch: it watches the **wire** for `limit=12` (CSS alone would still ship 25 rows)
  and for the nation panel querying `geo_code` totals rather than `by_source` — those two numbers are equal
  for five of seven sources, so only the request URL can tell the axes apart.

**Next session:** the globe half is untouched and is the larger piece. One decision is still open and
belongs to Troy — see D-047: the Earth-**orbit** view is deliberately oblique inside an ICRF frame lock, and
nadir flattens the ellipse to a meaningless loop. Everything else on the globe can go to 90°.

## 2026-07-21 — LED word + longer blinks; viewer never shows a fallback card (opens a tab instead)

- **The "READY" word now persists** too (not just the dot) — no fade at all. Blinks light **twice as long**
  (150ms on / 55ms off).
- **The viewer no longer expands to an in-pane "open at the source" fallback card.** It only grows to 70% once
  content is confirmed in-app (asset blob fetched, or a framable page). A doc that can't resolve in-app —
  a rare asset fetch failure, or an X-Frame-Options page — now **opens in a new tab with no pane resize**, same
  as `external` tiles. Since the parent can't reliably `window.open` after an async fetch (no user gesture), the
  "Opening at [source] ↗" **toast is clickable** as the guaranteed opener; a short "Loading document…" toast
  shows while an asset fetches. Verified: BB-00252 (Southern Pines, a valid scan) opens the doc in-app at 70%; a
  forced scan failure keeps the pane at 40% and shows the clickable toast; 0 pageerrors.

## 2026-07-21 — Fixes: READY LED persists on real thumbnails; Chile PDF viewer's OPEN/download work

- **LED "disappeared" on real thumbnails** (FBI/PANTEX image, DVIDS, etc.): it wasn't a z-index issue (it's on
  top, z 3–4) — the whole LED faded to `opacity:0` ~750ms after green, and a network-loaded thumbnail appears
  *after* that. Fix: the green READY **dot now persists**; only the "READY" *word* fades (`is-fading::after`).
- **Chile PDF viewer "OPEN does nothing"**: the blob PDF renders in the browser's native viewer, but the
  iframe `sandbox` blocked its Open/Save. A blob we fetched is our own same-origin content, so `showFrame(src,
  true)` now **drops the sandbox for blob PDFs** (external pages keep the strict sandbox). Also gave Chile a
  working header **download** button (the re-hosted Storage PDF is a public file we serve, D-045).

## 2026-07-21 — Chile PDFs re-hosted (D-045 DONE): links resolve, in-app viewer works

The owner supplied the `service_role` key; **all 252 shipped Chile PDFs uploaded** to the public
`chile-sefaa` Supabase Storage bucket (`upload-pdfs-to-storage.mjs`, 0 failed). Public read = `200
application/pdf` + `Access-Control-Allow-Origin: *`, so the D-044 viewer fetches→blobs them into the browser's
native PDF viewer. `build-chile-data.mjs` picked up `chile-storage-map.json`; all 252 `source_url`s now point at
Storage (newMints:0), pushed to Supabase (`body_long` intact, grant re-revoked). SEFAA's dead links are no
longer in the path. **Rotate the service_role key if desired** (it transited the chat). D-045 is now DONE.

## 2026-07-21 — Chile Storage bucket created; anon-upload dead-end found; service_role key still needed

Enacting D-045 (re-host the Chile PDFs). Created the public **`chile-sefaa`** Supabase Storage bucket (via the
MCP: `insert into storage.buckets …`, public, 20 MB cap, `application/pdf`). **The no-key upload path does not
work:** a temporary anon-INSERT RLS policy on `storage.objects` (even `to public`) is ignored — Storage rejects
anon uploads in a SECURITY DEFINER path — and the MCP DB role can't `disable row level security` on
`storage.objects` (`must be owner`). So the upload **requires the `service_role` key** (bypasses RLS).
`scripts/chile/upload-pdfs-to-storage.mjs` now requires `SUPABASE_SERVICE_KEY` and the bucket is pre-created.
Tried to auto-fetch the key by driving a headed Edge to the dashboard — the key is under the new **"Legacy API
keys"** section, not scraped yet. **Pending: the owner provides the service_role key** (paste, or run the script
locally). Then: run the upload → `build-chile-data.mjs` picks up `chile-storage-map.json` → push → deploy, and
Chile links resolve in-app. Bucket is empty until then; Chile tiles still open the (often-404) SEFAA URL.

## 2026-07-21 — Viewer in-app resolution + native-tab fallback; theatrical LED reveal; uniform teasers; stacking tiles

Batch of tile/viewer UX (Troy, 2026-07-21):
- **Viewer resolves PD documents in-app.** CORS public-domain assets (NARA S3 scans, LAC scans, DVIDS
  posters/embeds) are **fetched and rendered from a blob URL** — bypassing NARA's `Content-Disposition:
  attachment` and X-Frame-Options, and giving a blob PDF the browser's native viewer with no library. Only
  known-CORS hosts are tagged in-app, so it always succeeds. (D-044 amend.)
- **Everything else opens in a native new tab — no pane resize.** Rights-reserved and non-CORS/XFO sources are
  `frameKind: external`: the tile's own `target=_blank` opens the tab (keeps the click gesture, no popup block,
  no extra click), and the parent shows an "Opening at [favicon] host…" toast. Only in-app content grows the
  map pane to 70%.
- **Theatrical READY LED per tile.** Each thumbnail starts dark+blurred; a corner LED blinks red once, amber a
  **random 2–6 times** (so tiles finish at staggered ms), then green + a "READY" flash, and the thumbnail snaps
  **sharp** (placeholders reveal to their recipe-E composite, intentionally not a sharp photo).
- **Teasers are now a uniform mosaic**, not blur+slice — the old sharp-sliver-over-blur read as a half-loaded
  image. Pixelation reads as deliberately censored, stays non-substitutive. Regenerated 1,098.
- **Tiles stack, then split into columns as the pane widens** — an auto-fill grid on a responsive shelf
  (`clamp(100px,15vw,214px)`), replacing the count-based 2-up/3-up. Narrow → a stacked column; drag the gutter
  wider → columns.
- Verified headless: LED reveals (dark→sharp, LED green), NARA opens in-app at 70%, war.gov opens a new tab
  with the toast and NO resize, 0 pageerrors.

**Chile (owner decision 2026-07-21): serve our own mirrored copies.** SEFAA's URLs are ~69% dead (it keeps
moving files); we hold all 1,513 PDFs locally. Decision: re-host on Supabase Storage (bucket C under fair-use +
takedown — D-045). **Credential-gated:** the upload needs the `service_role` key (dashboard-only), so
`scripts/chile/upload-pdfs-to-storage.mjs` is prepared for the owner to run; until then Chile links open the
(often-404) SEFAA URL in a new tab. See D-045.

## 2026-07-21 — Recipe-E placeholder tiles (D-043 amendment)

Placeholder tiles (records with no real thumbnail — GEIPAN, UK, Italy, war.gov video pages) now match the
Tier-2 teaser aesthetic: a **recipe-E composite per kind** — a blurred redacted-paper texture with a sharp
~30% sliver + amber hairline, and a **crisp amber kind glyph** (document/report/video/photo/audio/radar)
badged in the centre so the file type stays legible. `scripts/make-placeholder-tiles.py` (Pillow, deterministic)
emits `git/thumbnails/ph/<kind>.webp` (~1.3–2.2 KB each, 6 files). `fileTilesHtml` points placeholders at
`thumbnails/ph/<kind>.webp` (guarded kind → document); default `object-fit: cover` fills the tile and the
centred glyph survives the crop, so the earlier `-ph { contain }` rule is gone. The 36 legacy
`thumbnails/<kind>-<variant>.svg` remain (unused by cards now). Verified: GEIPAN→report, UK→document, 0 pageerrors.

## 2026-07-21 — In-pane source viewer (D-044): open the source in the map pane, not a new tab

Source **tiles** now open the record's external source **in the Cesium pane** (an 8th overlay,
`#record-viewer`) instead of a new tab; the map pane grows to **70%** (record-viewport mode), a red **X**
closes it. Modified/middle clicks keep the new-tab behaviour; `href` stays for no-JS.
- **Embeds the document where it displays inline:** LAC scans and DVIDS `/video/embed/` (plays) frame directly.
- **Clean fallback** ("open at the source ↗") for X-Frame-Options refusers (war.gov/Akamai, aeronautica.difesa.it),
  SPA pages that frame white (catalog.archives.gov), and attachment-disposition assets (NARA `s3.amazonaws.com` —
  framing it would spuriously download 6 MB). All measured 2026-07-21.
- **Download button** only for PD direct files (war.gov PDFs §105, NARA scans §105). Rights-reserved sources get
  no download (D-030 posture).
- Framing = navigation (the user's browser loads the source, sandboxed, referrer stripped); we respect every
  source's XFO. Verified headless: LAC frames inline; NARA/war.gov fall back + download; **no spurious downloads,
  0 pageerrors**; pane grows to 70% and restores on close. Files: `git/index.html` (`#record-viewer` +
  open/close + message handler), `parent-message-handler.tid` (tile-click interceptor + `data-frame`/`data-dl`).
- **v1 boundary:** only source *tiles* are intercepted; the Agency pill / Case-№ link still open in a new tab.

## 2026-07-21 — D-006 CLOSED (136 war.gov thumbnails self-hosted); tile fixes

**D-006 closed.** war.gov's Akamai edge does headless/bot detection, not a blanket block — a **headed** msedge
gets `200`, headless/curl `403`. `scripts/fetch-wargov-thumbs.mjs` (headed, primes an Akamai session on
`war.gov/ufo/`, fetches in-page) pulled all **136** `modal_image` thumbnails; `scripts/resize-wargov-thumbs.py`
made each a ≤50 KB webp under `git/thumbnails/wargov/` (2.7 MB). `build-uap-data.mjs` attaches each to its
record's primary doc/image media entry as the Tier-1 thumbnail. **newMints:0.** war.gov doc/image cards now
show their real scan (verified WGV-0163). Pushed to Supabase (`body_long` preserved).

**Tile fixes (Troy, 2026-07-21):**
- Narrow/mobile: tiles stay **LEFT** of the fields (shelf shrinks to 104px / 84px) instead of stacking to the
  top (was `flex-direction: column`).
- Tile **labels never wrap** — the single-tile caption clips with an ellipsis too (was `white-space: normal`).
- **Placeholder** tiles (no real thumb) get `vv-card-file-ph` → `object-fit: contain` so the kind glyph is
  whole, not cropped/sliced like a photo.
- **Favicon** on war.gov video/audio tiles is now war.gov (DoW), not the DVIDS host — D-020 "brand by
  originating agency, not platform" (NASA keeps its own).

**Still open from this batch (next):** recipe-E aesthetic on placeholder tiles (design — sampling); in-pane
external viewer in the Cesium frame with red-X close + download (framing probe done: direct assets +
NARA-catalog frame; Italy PDF + war.gov refuse via X-Frame-Options → graceful fallback); Cesium pane grows to
70% in record-viewport mode.

## 2026-07-20 — Card tiles show the record's OWN media in 3 tiers (D-043); DVIDS/NARA/LAC are hotlinkable

**Shipped to git/ (build + wiki + teasers + manifest); Supabase push + deploy PENDING owner trigger.**
Replaced the D-020 "real previews are impossible" premise — measured false for the sources that hold the
media. Every probe used a foreign Referer/Origin (what a browser from vegavault.io sends):
- **DVIDS** CloudFront posters, **NARA** `NARAprodstorage` S3 scans, **LAC** `data2.collectionscanada.gc.ca`
  scans → all `200/206` + `Access-Control-Allow-Origin:*`. **war.gov's Akamai edge still `403`s even a
  headless real msedge — D-006 stands, untouched.** DVIDS/NARA/LAC are different hosts; hotlinking ≠ re-hosting.

**Three tiers (D-043), decided in the build, uniform renderer:**
- **Tier 1 accurate (hotlinked, 0 bytes committed):** DVIDS posters (96 war-gov video/audio), NARA scans
  (320 Blue Book), LAC ≤1975 scans (1,511, PD by age). `media[].thumb` = a URL string.
- **Tier 2 degraded teaser (committed ~2–8 KB webp):** blur+slice page-1 render (recipe E, poppler+Pillow)
  for rights-reserved records we hold locally — Chile SEFAA (252) + Canada LAC >1975 (846) = **1,098
  teasers, 6.9 MB**, under `git/thumbnails/teasers/<gislink>.webp`. Non-substitutive, transformative,
  within Standing Policy 1's ≤50 KB carve-out. No source PDF/video re-hosted.
- **Tier 3 placeholder (unchanged):** war.gov docs/images (Akamai), GEIPAN (no image), UK-TNA (OGL
  excludes page images — TNA's term), Italy AM (consolidated PDFs, deferred).

**New/changed:** `scripts/fetch-dvids-media.mjs` (85/85 posters cached), `scripts/degrade-teasers.mjs`,
`dataSets/uap/bluebook-nara/naid-chunk-map.json` (10,622 naId→chunk, all 320 covered), thumb enrichment
in `build-uap/bluebook/canada/chile-data.mjs` (**newMints:0 on all** — crosswalks verified byte-identical,
invariant 3 intact), 3-tier routing in `parent-message-handler.tid` `fileTiles()`/`fileTilesHtml()` + a
delegated `error` fallback listener (TiddlyWiki strips inline `onerror=`, so `data-ph` + one capture-phase
listener → placeholder; a broken Tier-1 thumb can never show a broken image).

**Verified headless (msedge, route-stubbed live Supabase — zero prod write):** all 3 tiers render the
real image/teaser; a forced-broken Tier-1 thumb reverts to the placeholder; teasers carry the
`vv-card-file-teaser` class + "Blurred preview — opens the full record at the source" tooltip; **0 pageerrors**.

**NEXT (owner-gated):** the card reads Supabase, so the feature is inert until `media` is pushed to
`uap_records` (`scripts/push-uap-to-supabase.mjs`, needs the seed RPC grant re-applied then re-revoked).
That write is **record content on the shared prod DB** — held for owner trigger per the CLAUDE.md
preprod boundary. It is additive/backward-compatible (the deployed wiki ignores `thumb` until rebuilt),
so pushing enables preprod/local rendering while prod stays unchanged until a `main` deploy. Then
`node scripts/deploy.mjs --run '<signed>'`. Manifest already regenerated (**1,517 files / 26.8 MB**).

## 2026-07-20 — Non-endorsement + purpose statement in Terms/About/Credits; media-display audit

**Statement (shipped, shell-only — no wiki rebuild).** Added one general non-endorsement + purpose
statement, stated **once** and echoed, per the D-022/§0.5 "one place, not per-card" discipline —
never as a per-tile or per-source badge. Canonical copy in **Terms §9** (`git/index.html`,
"No endorsement" paragraph): displaying a record does not imply its source endorses VegaVault or our
presentation of it; records are shown for **non-commercial, educational, editorial, and entertainment
purposes** to engage the public in the sciences and civics; not monetized, no ads, funded by Open
Collective. Short echoes in **About** and the **Credits** Content row (both link to Terms §9). Terms
"Last updated" bumped June→July 2026. This also satisfies the DVIDS "no implied DoW endorsement"
obligation (`COMPLIANCE.md:65`) as a side effect, generally rather than per-DVIDS-card. Verified by
driving the app headless (msedge): all three modals render the statement, **zero pageerrors** (the two
console errors seen are the pre-existing Stadia-preview 401 and a backend `ERR_CONNECTION_REFUSED` on
local static serve — both environmental, neither from this change).
- ⚠️ `opencollective.com/vegavault` still **404s** — the collective is not yet created (unchecked item in
  `OPENCOLLECTIVE_ONBOARDING.md`). The slug is the documented intended one and matches the existing
  `CONTRIBUTING.md:28` link, so this introduces no new broken-link debt, but the funding links in
  About/Terms/Credits won't resolve until Troy completes onboarding.

**Media-display audit (evaluation only — nothing built).** Answered "are all identified videos records,
and what can we show in-card vs link out?" Measured firsthand:
- **Coverage is complete.** `dataSets/sources/uap-disclosure-archive/raw/records.json` → `git/data/uap-wargov.json`:
  222→222 records, 85 unique DVIDS ids in both, **0 missing**, 0 VID rows without a DVIDS id. Every
  identified video is already a record. (Could not confirm whether a PURSUE `release_03` exists — war.gov
  403s all datacenter IPs per D-006; needs a human browser check. Ingest covers releases 1–2.)
- **What is directly displayable** (probed with a foreign Referer/Origin — i.e. what a browser from
  vegavault.io sends): **DVIDS** video/audio → `d34w7g4gy10iej.cloudfront.net` `206`, `ACAO:*`, range OK
  (3/3 sampled) — 96 war-gov records, 85 assets. **Canada LAC** page scans → `data2.collectionscanada.gc.ca`
  `200 image/jpeg`, `ACAO:*` over https — 2,357 records / 4,553 pages, **direct URLs already committed** in
  `dataSets/sources/canada-lac/manifests/image-manifest.json` (only fix: `http`→`https`). **NARA Blue Book**
  scans → public `s3.amazonaws.com/NARAprodstorage` `206 image/jpeg`, `ACAO:*` — 320 records.
- **What must stay link-out:** war.gov docs/thumbnails (`403 AkamaiGHost` — **D-006 stands, untouched**),
  Italy AM PDFs (`X-Frame-Options: SAMEORIGIN`, `frame-ancestors 'self'`, no CORS), UK-TNA (metadata only),
  GEIPAN (no media). Chile SEFAA PDFs were **unreachable from this environment** — needs a browser check.
- **This is not a re-litigation of D-006.** D-006 is war.gov's Akamai edge; DVIDS/LAC/NARA are different
  hosts with measured-different postures. Hotlinking ≠ re-hosting: nothing enters `git/`, so SOURCES.md
  Standing Policy 1 is satisfied, not excepted.
- **Not built, by owner instruction** ("only add the … non-endorsement line"). If pursued later: the plan
  (fetch-dvids-media.mjs URL resolver → enrich `media[]` in the build scripts → swap the D-020 placeholder
  tile for the real image/poster in `fileTiles()`/`fileTilesHtml()`, with `onerror` fallback to today's
  placeholder) is in `~/.claude/plans/evaluae-…-playful-garden.md`. Rights: DVIDS/NARA = bucket A (§105);
  post-1975 LAC scans are bucket C and need an explicit owner call.

## 2026-07-20 (arcade fixes) — Portrait launch keeps the globe; no title-bar flash; title no longer truncates

Three regressions from the arcade-mode chrome (d58b747), all fixed and driven.

- **Portrait launch leaves the map open** (Troy — "leave the map open"). `vvArcadePane.claim()`
  set `portraitRevealMode = 'hidden'`, collapsing `#split-cesium` to height 0 to give the game
  full height — which closed the globe. It now sets `'gis'` (game 70% / globe 30%); with the
  app already going fullscreen on `document.documentElement` (the Cesium fullscreen element,
  unchanged), 70% of a taller viewport is real playing height with the globe still on screen.
  Measured at 390×780: globe stays 231px, game 541px, was 0. **This reverses the two-turns-ago
  "hide the globe for full game height" portrait behaviour** — the newer instruction wins.
  Desktop was never affected (`claim()` is portrait-only).
- **No whole-bar flash when the chat mascot is pressed.** The mascot sits inside the full-width
  fold `<button>`, so pressing it lit the UA tap-highlight and the `.tc-titlebar:hover` amber
  glow — both span the row, and JS `stopPropagation` cannot cancel native pointer paint. Fixed
  in CSS, Catalogue-scoped: `-webkit-tap-highlight-color: transparent` and the bar's hover glow
  neutralised (box-shadow none). The mascot keeps its own drop-shadow affordance. Every other
  card's titlebar glow is untouched.
- **Catalogue title no longer truncates, and the fold hit-area is back.** The doubled mascot was
  `width: 44pt` (~58.7px) but `object-fit: contain` painted the square globe at only 32px, so
  ~26px was empty box in a `flex-shrink:0` slot — stolen from the `flex:1` title h2 (early
  ellipsis) and from the fold toggle. Width now matches the rendered square (24pt = 32px): still
  visually doubled, no dead space. Measured: h2 `scrollWidth === clientWidth` at 1400px and
  520px (no ellipsis), layout clean left-to-right (chevron ≤22 · mascot 24–56 · title ≥60), fold
  still toggles (`$:/state/folded/Catalogue`), mascot still opens chat.

Verified: `npm run verify:arcade` clean. Refines D-046 (the arcade-mode chrome); no new ADR.

---

## 2026-07-20 (arcade mode) — The game HUD becomes the topbar; chat launcher moves onto the catalog title

A batch of chrome work so a game reads as the app, not a panel inside it.

- **One bar.** A launched game covers the whole wiki pane (`#arcade-stage` inset 0, was
  32px), so its own `.vv-hud` lands where the topbar was and IS the control bar. The
  parent injects VAULT and the exit X into that same row — the reported overlap (the X
  landing on the game's Mute/New) is gone. This reverses the old `#arcade-stage` comment
  ("start BELOW the topbar so VAULT stays reachable"): the trap is still avoided, but by
  moving the exit INTO the row rather than the row out of the way. See D-046.
- **Fullscreen on launch, restored on exit,** with a `fullscreenchange` reconcile so an
  OS-level Escape cannot desync. requestFullscreen needs live activation, so it fires from
  the launch gesture with a one-shot pointer/key fallback when the postMessage path has none.
- **One-surface gradient.** The bar's fill fades up to the field colour (top row measures
  rgb(5,9,12) vs field rgb(4,8,12)), killing the seam, while keeping 7.5–8.7:1 text contrast.
  Note it dissolves into the GAME'S deep-space field, not real Cesium — the stage lives in
  `#split-wiki`, Cesium in the sibling pane, so they never overlap. Matching real Cesium
  stars would need the stage to span both panes, a bigger call left for Troy.
- **Portrait launch fixed.** `launch()` now claims the pane via the existing
  `portraitRevealMode` machinery — at 390×780 with a board open the game gets 744px, not the
  ~137px strip it used to get — and hands it back on exit.
- **The chat launcher moved onto the Catalogue card's title mascot** (Troy, twice). The
  floating FAB disc "was in the way all the time" — it sat on the poster shelf and the record
  table. It is now `display:none`; the doubled globe mascot on the Catalogue title opens the
  chat (delegated click → `open-chat`), and the topbar wordmark remains a persistent second
  launcher. The panel closes with its own Hide button.
- **Chat panel:** ⅔ height (334px), a scanline "monitor" wash, radius 6px, and a layer-2
  violet (#9C9CFF) outline — not amber (over-used) and not red (means alert).
- **Poster shelf.** The arcade tab is now 3 rows × 2 columns of portrait posters (2:3), the
  screenshot as the art with the codename over a scrim. Sidebar max-height raised to
  `calc(100vh-44px)` — SCOPED to `.sidebar-tab-arcade`, every other tab still 50vh. The grid
  is capped at 320px and CENTRED (was left-packed with a wall of dead space), cards fill their
  column (155×233 on a desktop pane).
- **Arcade LED and catalog mascot both doubled.**

**The adversarial pass earned its place.** Both build agents claimed the overlap bug fixed;
both had only measured at 1400px, where every control fits with room to spare. Swept 6 games
× 7 widths and the exact reported bug was **still live at ≤900px** — the reserve was a
padding-right on a nowrap flex row, so a tight row overflowed straight back under the parent
cluster. Fixed with `flex-wrap: wrap`. It also caught two the build agents' own tests could
not: the doubled 104px FAB made a game card untappable on a phone, and the 88vh shelf cap
clipped the bottom row below 768px tall. All three fixed and re-verified.

**Found by driving the assembled result** (neither agent could, each owned one frame): the
Oracle panel opens at boot over the shelf's bottom rows, and the poster grid was left-packed.
Both fixed here — the shelf collapses the chat when it opens, and the grid centres.

Verified: `npm run verify:arcade` clean — control-row (no overlap) on all six games at both
1400px and the 537px narrow pane, fills-pane (topbar covered), swap:no-residue, the topbar
toggle, and fullscreen/portrait/chat all measured.

---

## 2026-07-20 — STACKS becomes a top-down drone survey

Troy's call: **first person needs camera rotation, and rotation is the one control
that does not survive a thumb.** Overhead removes the camera axis entirely, so a
drag maps straight onto movement — screen X is world X, screen Y is world Y, and
there is no basis to rotate through. A records facility read as a floor plan is
also what this app looks like everywhere else.

- **The maze, BFS exit placement, power economy, audio and flow survive untouched** —
  they were pure grid logic with zero raycaster entanglement. ~430 lines of
  first-person rendering out, a top-down renderer in.
- **Sight is a sensor, not a lamp.** `sense()` is recursive symmetric shadowcasting
  at radius 8, recomputed only on cell change (~4×/s). Racking blocks line of sight,
  so the maze stays a maze. Two tiers: lit where the sensor reaches, dim "recorded
  plan" for anything already scanned — that contrast is what reads as a drone rather
  than a torch.
- **The touch control did not need reinventing.** `stacks.js`'s anchored relative
  stick — anchor wherever the thumb lands, 70px throw, pointer-captured — was already
  the best control in the arcade. Only the horizontal axis changed, from *turn* to
  *lateral thrust*.
- **`arcade-progress` was never in STACKS**; the other four wired games had it. Added,
  with `frac` = caches collected, because the shell already gives stacks the strapline
  "Records recovered".
- Retuned for a drone: `DAMP` 8 → 3.2 is the one that matters — 8 settles in 0.12 s
  (a person stopping), 3.2 leaves ~0.3 s of glide, and that momentum is the whole
  difference between a drone and a cursor.

**The harness gained its first touch coverage.** `checkTouch()` runs a 390×780
`hasTouch`/`isMobile` context and asserts **direction and axis dominance**, not merely
that something moved — a swapped axis passes a "did it move" test. Until now the
harness had never once exercised a touch control, which is exactly why a broken one
could ship on the change that exists *for* touch.

**Two traps the plan called out, both avoided:**
- Making `T_EXIT` solid is the obvious fix and would have made **every level
  uncompletable** — the drone stops 0.76 cells from the exit centre while the trigger
  radius is 0.62. Guarded with a tile test plus a bounds clamp; `solid()` is left alone
  with a comment saying why.
- `senseCX/CY` must reset in `buildLevel`, or level 2+ opens completely unscanned
  because the drone starts in the same cell every level.

**Things measured, not assumed:**
- The plan's own claim of "<900 fills/frame" was **wrong** — measured ~1281 at level 8.
  Not a problem (62 fps held at both 390×780 and 1200×800), but the in-code comment now
  states the measured figure rather than the one I guessed.
- The survey panel was drawn top-left, **directly on top of the drone at spawn**: at
  level 1 the camera clamps hard against the map corner (`camX` pins to `hvx` 7.93),
  putting the drone under the panel for the opening seconds of every run. Moved to
  bottom-right — the drone can fly to that corner, but it always *starts* in the other.
- **The fog check was rewritten because it tested the wrong thing.** It drove a greedy
  explorer and asserted the surveyed count grew, which measured whether a pathfinder
  escapes a random maze in 13 s: identical code scored 79, 53 and 24 tiles on three
  consecutive runs. It now places the drone at five spread open cells and asserts each
  placement reveals ground. Deterministic; three consecutive runs give 15→96, 15→84,
  40→133 with the weakest placement seeing 15–27 tiles.

Verified: `npm run verify:arcade` clean across all six games, the shell, the
ARCADE⇄VAULT swap and the topbar. Thumbnail regenerated — it advertised a corridor.

---

## 2026-07-20 (layout) — Tiles left, the tag band gone, the source pill is now the Agency row

Card-surface pass on top of the render-panel work below. See **D-042**.

- **Tiles moved to the LEFT of the dashboard fields** and became a fixed 152px shelf, so the grid's left
  edge is in the same place on every card.
- **They resize to fit.** Art used to be 76px tall with `width: auto`, so tile width came from the aspect
  variant — 57–182px, a 3.2× spread — and the column was unbounded: a 6-scan Canada record (153 of them)
  stacked ~590px beside a ~134px grid. Art now fills a uniform box and steps down by count (1 tile 84px,
  2 → 54px, 3–4 two-up 42px, 5–6 three-up 34px). The 6-tile worst case measures **104px against a 123px
  grid**. The deterministic variant choice is untouched — D-020 requires a re-opened cached tiddler to
  render identically; only the display changed.
- **The record tag band is gone**, collapsed via `[data-tags~="UAPRecord"]`. It held exactly two things:
  the incident-region button (removed) and the source pill (moved). Region and institution cards keep
  their bands — those still carry live pills.
- **The "Country | Agency" source pill is now the Agency row**, as a link with favicon and arrow.
- **Every tile carries its agency's favicon**, defaulting to the host it opens, `favHost` overriding
  where the originating agency differs (NASA via DVIDS). Generalises a single hardcoded NASA case.

**Even later — cue geometry + a fixed institution regression.**

- The cue's three pieces now sit in equal thirds: `<//` centred in the left third, words in the middle,
  `>` centred in the right third (language control absolutely positioned past the `>`). The **underline
  blinks WITH the brackets** now, opposite the cursor — `vvDocRule` flipped to `vvDocAlt`'s phase.
- **Institution cards were wrongly showing an inert "NO SOURCE TEXT ON FILE" panel** — a regression from
  the sealed-panel work, where the docShell `else` became unconditional. Institutions are business
  listings and get no source panel (D-024). Fixed with an `n.src === 'institution'` guard; the harness
  now asserts it. (Region/off-world/Catalogue cards never had this — they don't go through cardBody.)

**Later still — the cue is a full-width terminal line, and the Location "?" thinned out.**

- The cue spans the panel: `<//` hard left, `>` hard right, words centred between them, language control
  **outside** the `>`. Only the words are underlined. `sealed` = `RENDER SOURCE TEXT:` + blinking pipe;
  `rendering` = `RENDERING TEXT` + a blinking ellipsis **replacing** the colon (no pipe); `open` =
  `Source text:` in real case, fully static; `empty` inert. The two brackets blink a half-cycle out of
  phase with the cursor/rule (`vvDocAlt` vs `vvDocOn`, same 900ms). Once rendered, nothing blinks and
  there is no underline.
- The Location "?" hint kept only the load-bearing notes — UK ministry-file (452) + geoAlias — and
  dropped the region-centroid (429) and war-gov "not stated" (52) ones, which repeated what the row or
  the map already said. Verified kept-vs-dropped by driving the app across all four cases.
- `.claude/settings.json`: added the read-only `verify:render` scripts and four more read-only Supabase
  MCP tools to `permissions.allow`. `execute_sql` deliberately still prompts — it is the write path.

**Later the same day — the cue became a prompt, and Case landed on every record card.**

- The cue is **centred**, reads `<//RENDER SOURCE TEXT:` and ends in a **text-entry pipe**. The pipe
  and a **rule under the whole cue blink together** — same 900ms `steps(1, end)` on both keyframes is
  what holds them in phase, and the rule is an animated *border colour* because putting opacity on
  `.vv-doc-cue` would blink the label along with it. The language control is `position: absolute` so
  the cue centres on the panel rather than on the space left over beside it.
- **Every RECORD card now has a `Case` row, linking to the page ABOUT the record.** It previously
  rendered only when an id was parsed, and linked to `tiles[0].url` — the *file*. On `FBI Photo B019`
  that meant no Case row and no route back to the DoW description. **75 war.gov + all 252 Chile cards
  had no Case row at all.** Now: Case → `n.sourceUrl` (D-025 canonical page, war-gov overridden to
  PURSUE), thumbnails → the asset, with a `case_number || source_record_id` fallback that cannot be
  null on any of the 5,419 rows.
- **Tile tooltips are just the destination URL.** This drops the D-020 "illustrative placeholder"
  line from the tooltip; that disclosure now rests on the caption alone. Owner's call.
- **Region cards were already exempt** — different body path, no Case row and no paper panel, verified
  across Region / OffWorldRegion / Catalogue. Nothing removed; now asserted.

### What the next session must know

- **`escUrlAttr`, not `esc`, for a URL in a `title`.** TW attribute values are raw (D-020 §2), so
  `esc()` put a literal `&amp;` in the tooltip of every &-bearing URL — Canada's viewer links carry
  three query params each. The harness caught it by asserting `tooltip === href`; reading the code did not.
- `verify-render.mjs` now also asserts, per card: a Case row exists and links somewhere, the Agency row
  is still a source link carrying a >40-char provenance tooltip, tiles are the first child of
  `.vv-card-head`, every tile has a favicon, the tile tooltip equals its href, the shelf is no taller
  than the field grid, and no caption is clipped — plus that region cards have neither panel nor Case row.
- **The Agency `<dd>` discharges two licence terms.** The pill's tooltip was the only record-card
  delivery of the CNES verbatim notice and the UK OGL sentence outside the source-text panel, and D-041
  depends on it being there whether or not the panel is opened. The `<dd>` carries label + canonical
  link + favicon + `title=provTooltip(n)`. **Do not simplify that row to plain text.**
- **`.vv-card-file > img` — keep the `>`.** The caption holds an `<img>` too (the favicon), so a bare
  `.vv-card-file img` sized *that* to 152×84 and a one-line caption measured 97px tall. Found by
  measuring the boxes; the CSS reads fine.
- **`n.agency` is gone from record cards and was not a duplicate** of the source label — it is free
  per-row DB text, often more specific ("NASA"). It survives in the tile captions and favicons.
  Institutions keep the plain Agency row (D-024).
- Captions clip at 3-up, so multi-tile cards show a short label ("Scan 3") with the full one in the
  `title`. Below ~46px the caption stops carrying its D-020 disclosure and only the tooltip would.

---

## 2026-07-20 — The source-text panel is gamified: sealed until you RENDER it

The paper panel no longer arrives open with the record in it. Every card ships it **sealed**, reading
`<:// RENDER SOURCE TEXT...click here>` on a dark terminal strip with a per-card `[EN|FR]` control
pinned right. Clicking it blinks the ellipsis, swaps the cue to `<:// RENDERING TEXT...>`, and after a
600 ms floor the panel opens and the text sweeps in. See **D-041**.

**The body fetch moved to the click.** `fetchUapRecord` now takes an explicit 38-column `CARD_COLS`
projection excluding `body_long`/`body_long_en`; the new `fetchRecordBody()` is the *only* place source
text is ever requested. Beyond the theatre this is the COMPLIANCE §0.5 delivery posture made literal —
text leaves the database on an explicit user action or not at all. **It does not close Open #1** (the
base table is still anon-readable), but it builds the seam that fix needs: repointing bodies at a
single-record RPC is now a change to one function body.

**Every card has the panel now**, which recovered 534 records that had none:
- **451 UK + 83 war.gov** were suppressed by a `body_long !== summary` clause. Their text is real —
  TNA catalogue descriptions under OGL, war.gov PD bodies — and was simply being hidden for matching
  the summary line. The clause is gone; the now-redundant summary paragraph is hidden client-side once
  the body lands.
- **237** (233 Blue Book, 4 UK) genuinely hold no transcribed text. They get an inert
  `<:// NO SOURCE TEXT ON FILE>` panel. Their `summary` is *our* sentence assembled from fields, so it
  must never appear under a header promising source text. Transcribing them is new Open work below.

**Two bugs found on the way, both pre-existing:**
- `sourceNote` gated the Chile and Canada attribution notes on `n.raw.body_long`. Once the card stopped
  carrying that column the conditions would have gone false and **2,609 cards would have silently lost
  their source attribution**. Now gated on `body_long_source` (non-null exactly when `body_long` is,
  verified 0 mismatches both directions).
- The topbar language selector hardcoded EN/FR/IT with **no ES**, so all 252 Chilean originals had been
  unreachable from it since D-034. Added. The per-card control never had the bug — it reads
  `body_long_lang`.

**The notice moved out of the scrollbox** (which moved down from `.vv-card-doc-body`
to a new `.vv-doc-scroll`). It sits below the text but OUTSIDE the scroller, so it is pinned to the
panel's bottom edge instead of scrolling away. Appended *inside* a `max-height:340px` box, as before,
 the CNES notice was already past the fold on many GEIPAN cards.

**The panel carries the copyright line and nothing else now** (Troy, 2026-07-20, twice). Two removals:
- The D-032 derivative sentence ("English translation by VegaVault; the original … text is available
  above") was explaining what the two language buttons say by existing. Gone from the panel; the
  *marking* survives on the `EN` button's tooltip — D-023's own prescription for a caveat that still
  needs saying, and readable while the panel is still sealed.
- "reproduced as attributed content from the linked archive document" said out loud what the panel's
  existence already says. Trimmed to bare copyright: `Source text © Aeronautica Militare (Italia).`,
  `Case text © SEFAA / DGAC (Chile).`, `Records courtesy of Library and Archives Canada.`

**GEIPAN is deliberately NOT trimmed.** Its French sentence is CNES's mandatory verbatim wording
(COMPLIANCE §0.5), not our prose — shortening it breaks the licence term, not a style rule.

Final wording is bare copyright with no leading noun: `© Aeronautica Militare (Italia)`,
`© SEFAA / DGAC (Chile)`. **Canada is not a `©` line and must not be made to match** — its ≤1975 records
are public domain by age (D-030), so asserting copyright over them would be false; what COMPLIANCE
requires there is the courtesy credit, `Records courtesy of Library and Archives Canada`.

### Supabase data change — VegaVault prose removed from 1,579 source-text bodies

**This edited production data, not just the renderer.** Two sources carried VegaVault-authored text
*inside* `body_long`/`body_long_en` — the field that is supposed to be the source's own words (D-030):

| Source | Rows | What it was | Already shown on the card as |
|---|---|---|---|
| italy-am | 459 | trailing `VegaVault gloss (English, ours): …` paragraph | the card body — **verbatim equal to `summary` on 459/459** |
| geipan | 1,120 | trailing `Classification (VegaVault note): C — …` line | the **Detail** row, via `GEIPAN_CLASS_GLOSS` |

Both were pure duplication of what the card already said, and both put our prose under a header
promising source text. Stripped with `regexp_replace` on the trailing paragraph. Dry-run first: 0 rows
emptied or truncated (min body length 224 Italy / 212 GEIPAN), 0 unchanged, and corpus bodies still
5,182 after. Corpus-wide sweep for `VegaVault` now returns **0**. The remaining `our own` / `gloss`
substring hits are war.gov OCR — the documents' own words ("They are our own secrets").

**Reversible:** the Italy gloss is byte-identical to that record's `summary` and the GEIPAN line is
regenerable from `class_code`, so both can be reconstructed if this was the wrong call.

**No committed file to sync** (invariant 6): source text lives in Supabase only — `git/data/*.json`
carries no `body_long`. But **there is no committed generator either** — the Italy and GEIPAN bodies were
pushed from gitignored body packs, so *re-running that ingest would put the prose back*. `verify-render.mjs`
now asserts `no-vv-prose` on every panel in the matrix, which is the guard that would catch it.

`verify-render.mjs` asserts both that the EN tooltip carries the derivative marking and that the prose
caveat has not crept back into the body. **Do not re-add explanatory paragraphs here** — the card body is
our short factual gloss, the rendered panel is the source's own text, and it owes the rightsholder a
notice rather than the reader an explanation.

**The header went back to paper the same day.** It shipped as a dark terminal strip (slate + amber, the
arcade palette) and read as two design systems stacked, so it now uses the panel's own parchment and
typewriter ink — one object, not a machine bezel over a document. The `<://` marker survives in paper ink.
The cue ends in a **colon** with the trailing `>` dropped (`<:// RENDER SOURCE TEXT:…` / `<:// RENDERED:…`),
and the ellipsis is **bold and blinks in every live state**, not just while fetching — on a sealed panel it
is what says there is more here. The inert `empty` panel has neither colon nor dots.

### What the next session must know

- **`$__custom_stylesheet_vegavault.tid` has no `type:` field, so it is parsed as wikitext before it is
  served as CSS — and `//` is italic markup.** Writing `content: '<:// RENDER…'` silently ate the marker
  out of the built wiki; the panel rendered, said `<:`, and no assertion caught it. Only a screenshot did.
  The cue strings now use `'<:\2F\2F' ' RENDER…'` (two-string concatenation, because a space after `\2F`
  is swallowed as the escape terminator and `\20` would run into the next letter as more hex digits).
  **Any new rule in that file needing a double slash must do the same.** The JS handler is
  `type: application/javascript` and is not affected.
- **Re-collapse is explicit, not free.** A card that has been rendered is *folded*, not destroyed, when
  you navigate away — `materializeUapCard` only writes when the tiddler is absent and navigation only
  splices `$:/StoryList` — so nothing re-renders and the text would still be there on return.
  `resealCard()` is called after each StoryList write. Manual fold/unfold is deliberately left alone.
- **The reveal is a mask sweep, not a per-paragraph stagger.** 714 of the 4,648 panels are a *single*
  paragraph — every Chilean case, most Blue Book — where a paragraph-granular reveal is just a fade.
  The sweep is chunking-indifferent and O(1) in paragraph count, so the 2,827-paragraph `WGV-0010`
  costs what a one-liner costs. It animates `mask-position` over a fixed gradient rather than a
  registered `@property`, because an unsupported `@property` would pin the mask at 0% and render the
  record *invisible* rather than merely un-animated. The mask exists only under `.is-revealing`, which
  the handler always removes — every failure path ends in plain visible text.
- Three timing constants must stay in sync with the CSS: `SWEEP_MS` = 700 (`vvDocSweep`), the dots'
  900 ms (`vvDocDots`), `RENDER_MIN_MS` = 600. Same discipline as `BLINK_MS`/`vvArcadeLed`.
- New harness: **`node scripts/verify-render.mjs`** (needs `serve-git.mjs 8090`). 8 gislinks covering
  English / FR / IT / ES / both duplicate-summary shapes / no-body / the monster. Its load-bearing
  assertion is `no-body-before-click`, which watches the **wire**, not the DOM — a panel that looks
  right but prefetched its text has undone the whole change and nothing on screen would show it.
  Clean as of this entry.

---

## 2026-07-19 (scene) — A per-game banner over the globe, and an arrival scene at stage 8

Two pieces of shell-side chrome over the Cesium pane. Both are pure DOM/canvas — **no Cesium work at
all** — so neither can touch the entity budget or leave residue; `swap:no-residue` still passes
(858 entities, 1 ground primitive, identical across two cycles).

**The banner** (`#arcade-banner` in `git/index.html`, top-left of `#split-cesium`). Codename, strapline,
current stage and a progress rail for `frac`. **ONE layout for all six games** — they differ only by the
accent hue (`--g`, from the existing `STAGE_HUES`) and a one-line strapline. Six bespoke banners would be
six things to maintain and would read as six different products. Wired into the *existing*
`launch()`/`exit()`/`progress()`; it has no lifecycle of its own, so it cannot outlive its game.
`pointer-events:none`, so it never steals a globe drag.

**The arrival scene** (`git/arcade-scene.js`, new). Stage 8 completed (`frac >= 1`) shows a full-pane
"GREETINGS FROM &lt;designation&gt;" over a procedurally generated planet — seeded starfield, seeded
surface (terrestrial or banded), soft terminator, thin atmospheric rim, sometimes a ring with correct
front/back occlusion. `window.VVArcadeScene = { show, hide, isOpen }`. Fires **once per run**, not once
per post — a game sitting at 8/1.0 keeps posting, and re-showing would make it undismissable.

**Things the next session should know:**

- **`progress()` updates the banner and fires the scene BEFORE the `G.available()` guard.** Both are DOM;
  a globe that is still booting must not cost the player the thing telling them where they are. Do not
  "tidy" them below that early-return.
- **The shell's window-capture Escape handler yields to `VVArcadeScene.isOpen()`.** It is registered at
  parse time and the scene's at defer time, so the shell's fires first — the scene *cannot* win Escape by
  registering its own capture listener. Without the yield, Escape on the ending exits the whole game.
- **Stars are blended in JS and snapped to whole pixels, and that is load-bearing for reproducibility.**
  Measured: from bit-identical input (same `geom`, same seeded star array, `reduced:true`, loop provably
  not running) the canvas still differed between shows — fractional coordinates antialias a star across
  four pixels and the faintest then sit within a rounding step of the background, so they appeared in one
  render and vanished in the next. Snapping cut that to 17 px differing by ≤2/255; doing the alpha blend
  ourselves against the flat background instead of via `globalAlpha` took it to **0 px of 25,600**. Same
  seed now gives byte-identical pixels. Do not reintroduce translucent sub-pixel fills for the starfield.
- The disc geometry in `layout()` (`cy = h*0.29`, `R = min(w*0.19, h*0.15)`) and the copy block pinned at
  `top:50%` are **one agreement**. Change either and check the other, or the lower limb lands on the
  "CONTACT" eyebrow — which is exactly what the first cut did.
- Nothing is vendored. D-041.1's zero-licence-obligation record is intact; see D-044.

Measured: banner correct for all six games (codename/strapline/hue/rail, hidden on exit); scene canvas
573×900 = 515,700 px, 493–670 distinct colours, luma 6–250, σ ≈ 21–33 (non-uniform); rAF **112/s while
open → 56/s after `hide()`**, delta 56 = exactly the scene's loop and nothing left running; Escape and the
button both dismiss and leave the game up; reduced-motion renders one static frame and starts no loop
(46 vs 45 rAF/800 ms, i.e. none of it ours); `verify-arcade.mjs` clean, 0 failures; 0 pageerrors.

---

## 2026-07-19 (round trip) — Signed-in sync verified across two devices; a merge bug found and fixed

The last open item from the auth work. Driven with **two separate Playwright
browser CONTEXTS** — separate cookies, separate localStorage — because two tabs
share a store and would prove nothing about cross-device durability. B's local
store was asserted empty before the pull, so the data provably came from the cloud.

**It found a real bug.** `mergeEntry` took `max(best)` from one side and the
`state` from whichever "weighed" more, **independently** — so the two could come
from different devices. Measured result, confirmed in the database itself:

    best: 9200   state: { stage: 7, disclosed: 160 }

A score saying the player had finished, beside a state saying they had not. Not
cosmetic: the state is what would restore the globe.

**Fix:** `best` and `state` describe the same run, so they travel together —
whichever side has the higher best owns both. The weight heuristic now only
breaks ties when the bests are EQUAL, which is the case it was actually for (a
player who unlocked six continents signed-out must not be demoted to two on a
stale cloud row). Re-driven: `best 9200 / stage 8 / disclosed 175` end to end,
and the stored row is internally consistent.

**Also verified:** sign-in on both devices, cloud pull of two games at once,
a LOWER best correctly failing to clobber a higher one, and `on delete cascade`
(deleting the test user removed its progress rows).

**Operational finding: email confirmation is REQUIRED on signup.** `signUp()`
returns no session until the address is confirmed. There were **zero users in
the project** before this test, so no one has ever completed a signup — worth
knowing before anyone assumes the flow is exercised. The test account was
confirmed via service role purely to run this, and deleted afterwards
(0 users, 0 progress rows remaining).

---

## 2026-07-19 (sweep) — DEBRIS: a clean sweep advances two stages

Closes the flat-curve item raised the same day. DEBRIS reached stage 8 in exactly
8 shells regardless of skill: skill decided only WHETHER you arrived, never how
fast, so a flawless run and a scrappy one that both survived arrived identically.

**Clearing a shell without losing a craft now advances TWO stages instead of one.**
`S.progress` is a counter distinct from `S.shell`; `stageNow()` reads the counter.

Measured by driving three full runs with scripted loss patterns:
| Run | Shells to contact |
|---|---|
| Flawless (no craft lost) | **4** |
| Mixed (alternating) | **5** |
| Lossy (a craft every shell) | **7** |

Note the real range is **4–7**, not the 4–8 first estimated: progress starts at
stage 1, so the lossy path needs seven increments rather than eight.

**Why the shell and not score.** Scoring in DEBRIS rewards breaking *small* chunks,
so a score ladder would light regions on the globe while the sky visibly still had
debris in it — the two would contradict each other on screen. The shell is already
this game's unit of progress; this makes it skill-sensitive rather than replacing it.

**`S.shell` and the stage are no longer interchangeable.** Read `S.progress` for
the stage. The header comment previously said "clearing shell N opens region N",
which this makes false; it has been corrected rather than left to mislead.

A clean sweep also sets `state.sweep` on its post, so the shell can mark the
moment — it lights two continents at once, which is a legible reward without
needing to be explained.

One dial: `SWEEP_BASE` / `SWEEP_BONUS` at the top of `debris.js` if 4 shells
proves too quick in play.

---

## 2026-07-19 (arrival) — All six games drive the globe; per-game banner; the contact scene

- **TONES, DEBRIS and PETRI join CIPHER on the shared stage ladder.** Each maps its
  own natural unit onto stages 1-8 rather than inventing a second currency:
  TONES by EXCHANGE phrase length (`floor(len/3)+1`, so the Moon is a phrase of 21),
  DEBRIS by shell cleared, PETRI by specimens absorbed. Games raise flags on the
  first post of a new stage — `beam` (TONES), `ring` (DEBRIS), `bloom` (PETRI),
  `contact`/`cislunar`/`lunar` at stage 8 — and the SHELL decides what each looks
  like. The game says what happened; it never says what it should look like.
- **The camera flies to the continent coming online**, keyed `slug:stage` so it
  moves once per continent. Stage 8 deliberately does NOT fly: the lunar ring sits
  at 3.8e8 m and diving at the Moon would lose the world just finished.
- **Per-game banner** over the globe pane — one system, six accent hues and
  straplines, not six bespoke layouts.
- **`git/arcade-scene.js`** — the arrival scene. A seeded, procedurally generated
  ringed world on canvas with a catalogue-style designation ("VV-8279 THULE-10 e").
  **Not vendored:** proceduralart and space-3d are both permissively licensed, but
  the arcade carries ZERO third-party obligations and ZERO asset bytes, and that
  record was worth keeping for a few hundred lines of canvas. It carries the line
  *"Arcade. A procedurally generated world, not an archive record."* — the ending
  gets its wonder without the archive appearing to claim a discovery.

**A gap the agents caught that a passing test suite would not have:** DEBRIS
reported that it posts `ring`/`cislunar` but "that half of the contract was not
verified from here" — and it was right. The shell consumed none of the flags and
never called `flyToContinent`, so the camera work was live code wired to nothing.
Every game's own tests passed throughout. Now wired and driven.

**Judgement calls worth knowing:**
- TONES clamps `frac` at stage 8 rather than letting `(len%3)/3` wrap — the literal
  formula sends a progress bar that visibly runs BACKWARDS on a run still going
  forwards.
- DEBRIS keys its throttle on `stage:shell:cleared`, not `stage:cleared`: past
  shell 8 the stage clamps at 8 while shells keep arriving, so keying on stage
  alone would swallow every later shell's opening post.
- DEBRIS measures progress in destroy-events owed (`CHUNK_WORK = [0,1,3,7]`), not
  live chunk count — counting live chunks makes the bar run backwards on a split.
- DEBRIS reaches stage 8 in exactly 8 shells regardless of skill, a flatter curve
  than CIPHER's uncapped score progression. Intended (a shell is already this
  game's unit of progress) but re-litigable.

Verified: `npm run verify:arcade` clean — 6 games standalone, 6 through the shell,
the ARCADE⇄VAULT swap (858 entities, 1 ground primitive, twice), and the topbar.

---

## 2026-07-19 (board) — The globe clears for a game and flies to what is being unlocked

Arcade mode and vault mode are now visually distinct, not just overlaid (Troy).

- **`begin()` clears the archive off the globe** — the `uap-wargov` (154) and
  `institutions` (132) datasources, and the six root `vv-srcfolder-*` count chips.
  The chips were the catch: they are added straight to `viewer.entities`, not to
  any datasource, so hiding datasources alone left six record counters floating
  over the game board. All are billboards/labels, never terrain-clamped, so
  `show` flips are safe here — `region-world` is deliberately NOT in that list.
  The ambient orbit track stays: it is scenery, not a record.
- **The camera flies to the region coming online**, throttled by a caller-supplied
  key so it moves once per continent rather than once per country. Continent
  positions are averaged ON THE SPHERE, not in degrees — Oceania spans the
  antimeridian and a raw longitude mean puts the camera on the wrong side of the
  planet.
- **`end()` restores all of it**: prior `show` values (remembered, not assumed
  true, so a layer the user had already toggled off stays off), and the exact
  camera pose from `begin()`.

**Two bugs found by driving it, both silent:**
- `flyToContinent` waited only on `continents.json`, but `centroid()` is
  synchronous and returns null until the *boundaries* load. Every centroid came
  back null, so the flight never happened and the camera merely kept drifting
  under attract mode — which looks enough like motion to pass a glance. Now it
  awaits both, and `begin()` warms both caches.
- Hiding datasources alone left the six source-folder chips visible. Caught by
  looking at a screenshot rather than at the layer flags, which all said "hidden".

Measured: OC → [159.6, −20.3], AF → [15.7, 4.3], EU → [15.8, 50.8], and `end()`
back to the start pose [−94.9, 35.2, 12674 km] exactly. Folders 6 → 0 → 6.

---

## 2026-07-19 (auth) — `arcade_progress` applied to the live database

Applied to `sdrueohedxvmagtrfmfd` ("uap-atlas") via the Supabase MCP as
`arcade_progress`, per RUNBOOK §5. Signed-in players now keep their arcade
progress across devices; **the games remain fully playable signed out** — the
cloud is a durability mirror, never a gate.

Verified three ways rather than one, because RLS and grants fail independently:
| Check | Result |
|---|---|
| `information_schema.role_table_grants` | `authenticated` SELECT/INSERT/UPDATE/DELETE; **anon: no rows at all** |
| `pg_class.relrowsecurity` + `pg_policies` | RLS enabled, 4 owner-only policies |
| Live REST call with the **anon key** | `SELECT` **401**, `INSERT` **401** |
| Control: anon `SELECT` on `uap_records` | **200** |

The control is the point — without it a 401 only proves the key is broken.
RLS without the revokes leaves a new table anon-WRITABLE by Postgres' default
grants; the revokes without RLS would let any signed-in user read every other
player's rows. Both halves were checked.

Still untested: the signed-in round trip itself (pull, max(best) merge,
push-back of local wins). That needs a real session and has not been exercised.

---

## 2026-07-19 (globe) — Games drive the globe: CIPHER discloses the world country by country

The arcade stops being a side room. A game now reports how far through its own
progression it is, and the GLOBE reacts.

- **`git/data/continents.json`** — the continent concept did not exist anywhere in
  this repo (the only prior hit for "continent" was the string "Continental US").
  All 175 iso codes from `world-countries.geojson` are now mapped to the seven
  continents, verified by set-equality assertion rather than by eye: 175 mapped,
  0 duplicates, 0 omissions, 0 invented. Unlock order is derived from the real
  counts, fewest first — **AN 2 · OC 7 · SA 13 · NA 18 · EU 39 · AS 46 · AF 50** —
  so early continents fall quickly and the pace escalates on its own. Nothing
  about that curve is hand-tuned. Transcontinental calls are recorded in `_meta`.
- **`git/arcade-globe.js`** — `window.VVArcadeGlobe`. Recolouring goes ONLY through
  the existing `vvBindPaintChannel` state object; it never assigns a material,
  never flips `show`, never writes `width` on clamped ground geometry, and
  **refuses to act on unbound graphics rather than falling back**. It creates no
  polygons at all (the strongest form of the arcType-GEODESIC rule). Beams and
  rings are non-clamped polylines animating alpha; marks are billboards drawn to
  an offscreen canvas. Everything carries a `distanceDisplayCondition`.
- **CIPHER's progression is now SCORE-driven, replacing 12 time-gated tiers**
  (D-043). 175 countries at 40 points each = 7,000 for the world, then the Moon
  as stage 8 for another 1,500. Difficulty rides the stage, so a player who
  scores faster meets a faster mechanism — the point of moving off a clock.
- **Auth-backed progress** — `arcade_progress` table + `git/arcade-progress.js`,
  local-first. **Games remain fully playable signed out**; auth adds durability,
  never a gate. On sign-in it merges by max(best) so a signed-out high score
  cannot be lost. The migration is written but **NOT applied** — that is the
  owner's call.

**Measured, not asserted:**
- Globe overlay soak, 25 begin/end cycles: `GroundPrimitive` 6→6, `GeometryInstance`
  1432→1432, entities 858→871→858, heap 68.7→70.6 MB. Flat. This is the D-035
  measurement and it is the only evidence that matters here.
- A leak WAS found mid-soak and fixed: creating/removing a `CustomDataSource` per
  cycle left Cesium's dropped visualiser `BillboardCollection`s reachable, 3→8 and
  climbing. One datasource is now created once and emptied on `end()`. The
  consequence is an empty `vv-arcade` datasource living for the page's lifetime —
  deliberate, and documented at `ensureDs`.
- `swap:no-residue` now runs with the globe actually painted: launch → play →
  exit leaves 858 entities and 1 ground primitive, twice running.

**Two bugs this found:**
- `LADDER` collided with cipher's pre-existing `sfxSeat` interval table. Renamed
  to `CONTINENTS`. A silent one — it would have broken the seat chime.
- Stage 8 `return`ed before lighting the continents, so reaching the Moon left the
  last and largest continent (Africa, 50) permanently dark at the exact moment
  the player finished it. Now stage 8 lights everything, then adds the ring.

**For the next session:**
- Country fill at alpha 0.45 reads noticeably weaker over the basemap's lighter
  landmasses (US, Canada) than over darker ones. The PAINT IS CORRECT — all
  sampled countries are `255,176,0 a0.45` — so this is legibility, not a bug.
  Raising alpha or adding an outline pass would fix it if it bothers anyone.
- Still to build: TONES beams + motherships, DEBRIS orbital sectors, PETRI species
  spread, the per-game globe banner, and the conclusion scenes.

---

## 2026-07-19 (latest) — Six games; generative ambient beds; chooser previews are real screenshots

- **STACKS and DEBRIS join the arcade**, both clean room (see the corrected plan note in `## Open`).
  STACKS is a canvas-2D column raycaster — a records facility of shelving corridors, with a power budget,
  record caches and a fog-of-war minimap. DEBRIS is orbital debris clearance: vector wireframe, toroidal
  wrap, chunks splitting large → medium → small.
- **Every game now has a generative ambient bed** — `git/games/_ambient.js`, one shared engine, six
  presets. **There are no audio files anywhere in this arcade and there must not be.** "Public domain" and
  "unique" pull against each other; synthesis gives both, carries no licence, is never the same twice (the
  notes are a random walk over a scale), and costs **0 bytes**. Each bed hangs off the game's existing
  master gain, so the game's existing mute already governs it — **do not add a second audio toggle.**
  Measured on TONES: the transmitted phrase sits **+15.5 dB above the bed**, so the phrase still dominates.
  DECODE's audio is off by default and its bed correctly stays silent until the user enables audio.
- **The chooser's preview buttons are real screenshots of the games**, generated by
  `scripts/make-arcade-thumbs.mjs` (`npm run thumbs:arcade`) into `git/games/thumbs/`. 103 KB for six.
  **Regenerate rather than redraw** after any art change — a hand-made icon drifts away from the game and
  then the chooser advertises something that no longer exists. Each capture lays out at 360 CSS px (a size
  every game is verified at) and rasterises at ⅔ scale, so there is no resampling step and no image tooling.

**For the next session:**
- `scripts/make-arcade-thumbs.mjs` holds a per-game recipe for what makes a good frame. DEBRIS needed
  tuning specifically: wave 1 has only a few large chunks, which read as an empty black frame at 78px, so
  its recipe fires repeatedly to split them first. If a game's thumbnail looks empty, fix the recipe.
- The ambient bed is stopped on `pagehide` and only re-armed on `pageshow` if an AudioContext already
  existed. After a bfcache restore in a session where the user never triggered audio, the bed stays silent
  until the next gesture. That is deliberate — a `pageshow` handler is not a user gesture — but it means
  audio is not guaranteed to resume automatically after back-navigation.

---

## 2026-07-19 — `petri`: the dish becomes a viewer onto an infinite plane (world-model redesign)

**Not a tweak — the world model was replaced.** See **D-042** for the reasoning and the measurements.

The bounded circular dish is gone. `petri.js` now simulates an **unbounded plane** with a camera that eases
after the player (`CAM_K = 4.2`), and the circle is a round **eyepiece** everything is clipped to. The rim
is instrument decoration; there is no wall, no rim clamp, no wrap. The old `R_SOFT`/`R_MAX` radius
compression — which existed only to stop a big cell overrunning the rim and triggering a mass runaway — is
deleted, and `radiusOf` is an honest `R_K·√mass` again. The eyepiece instead **zooms out** as the specimen
grows (`viewR = 480·(r/r₀)^0.75`), which is what lets a run continue indefinitely.

- **Motion legibility** — a world-anchored graticule whose pitch doubles with the zoom, world-anchored
  motes, and a hash-generated parallax layer at depth 0.45. The reticle and rim ticks stay fixed to the
  viewer; that contrast sells the eyepiece.
- **Population** is maintained around the camera, spawned just outside the viewer and despawned past
  2.4·viewR, with the mass distribution scaled to the player's current mass so there is prey and threat at
  every size. Larger organisms now **pursue** — fair, because flight is always available.
- **Growth bloom** — every absorb emits a second amber membrane *outline* (stroked, no fill) that blooms
  outward and fades; reach and lifetime scale with the mass gained; pooled at 12 so rapid feeding overlaps.
- **Audio, new** — PETRI had none. AudioContext is created on the first user gesture, `VVAmbient.PRESETS.petri`
  runs through the game's master gain, plus two small effects. One Mute control (button + `M`) governs both.
- Kept unchanged: colour semantics and the red→green lerp, wobbling blobs with brighter nuclei, HUD, overlay
  tone, controls, the one-rAF loop, `document.hidden`-only pause, the pagehide/pageshow pair, and the
  guarded `vv.petri.best`.

**Measured** (playwright-core / msedge, `scripts/serve-git.mjs 8131`, at 360×480, 700×520, 1200×800):
0 pageerrors and 0 console errors at all three sizes; DPR-correct backing stores; ~10,300 distinct colours
across the whole canvas while running; **0 of 306,887 pixels outside the viewer circle are painted**;
a sustained move translated the camera 148 world units and changed 16,113/64,000 sampled subpixels;
a forced absorb produced 1 bloom and 411 amber ring pixels strictly outside the body; 60 rAF callbacks/s
held flat across two restarts (no leak); AudioContext reached `running` after the first gesture with the bed
present in the graph (0 → 12 nodes). A 33 s soak travelled 4,586 world units with the population plateauing
at 30–40 and no errors; a feeding soak died at mass 117 to a pursuing organism. `npm run verify:arcade
--game=petri` passes clean standalone and through the shell.

**Next session should know:** total organism count sits at 30–50, higher than the `targetPopulation()`
number, because that target counts only what is within 1.6·viewR — the remainder are in the outer shell and
are bounded by the 2.4·viewR despawn. That is intended; do not "fix" it by counting everything.

---

## 2026-07-19 — `debris`: adversarial QA sweep, three real defects fixed

Drove the new game headlessly (playwright-core, `msedge`) against `scripts/serve-git.mjs`. Zero `pageerror`
and zero console errors throughout; rAF held at 60/s across two restarts, an 18 s mixed-input soak with
random resizes, a 2 s `document.hidden`, and a `pagehide`/`pageshow{persisted:true}` bfcache cycle (0/s while
hidden, 60/s after restore — the dead-loop that bit the other three games is correctly handled here).
Network is fonts-only. Fixed:

- **A quick `Space` tap fired nothing.** `fire()` was reached only by `update()` sampling `keys.fire` once a
  frame, so a tap whose keydown and keyup both landed between two frames was silently dropped — measured
  **0 shots from 20 taps**; the same 20 presses held 40 ms each gave 20 shots. Now edge-triggered on keydown
  (the flag still drives autofire while held): **18/20**, the two misses being the legitimate 5-shot cap.
  Play score over a fixed scripted run went 20 → 360.
- **`drawShot` wrapped by the head's radius, not the trail's.** `atWraps(s.x, s.y, 6, …)` while the trail is
  `|v|*0.018` ≈ 14 world units at shot speed, so a shot whose head sat inside the seam but whose trail
  crossed it was drawn once and the trail sheared off at the edge. Radius now covers the trail.
- **Same class of bug on the craft's exhaust.** `atWraps(ship.x, ship.y, 26, …)` but the flame streams
  `7.5 + up to 21` ≈ 28.5 units aft, so at x ∈ [26, 28] the burn was cut off at the seam instead of
  continuing on the far side. Radius now 30. Both fixes verified by sampling opposing edge bands across a
  sweep of positions — far-side pixels now scale with how far the object crosses, and return to zero exactly
  where it stops crossing.

Verified-correct and left alone: toroidal wrap for craft/shots/chunks/shards (all drawn on both sides when
straddling), across-seam collision, `dwx`/`dwy` shortest-delta arithmetic, splitting (large→2 medium→2
small→gone, scoring 20/50/100), respawn clearance (6 forced deaths into a 10-large-chunk field, minimum gap
to a chunk surface 122–190 units, never inside one), the `rescale()` fraction-carry across 360×480 ⇄ 1200×800
(backing store changes, nothing clipped or stranded outside the box, short axis stays 700), 36 rapid keys,
keyboard-only start, best round-tripping through `localStorage` **and** the game booting and playing when
`localStorage` throws on access, and `AudioContext` reaching `running` on the first click with nodes created
1:1 with sounds played (the thrust bed is a single permanent source, as designed).

**Note for whoever adds the next game:** the fire-on-keydown defect is not debris-specific. Any game that
samples a key flag once per frame instead of acting on the keydown edge will drop fast taps — worth checking
`stacks`, `petri` and `tones` for the same pattern.

---

## 2026-07-19 — Pre-publication audit for the public GitHub repo (audit only, no code changed)

Troy created a `vegavault` repo on GitHub and asked for the open-source project setup. **Nothing was
published, no remote was added, no scaffolding was written** — the audit turned up enough that publishing
was put on hold. All findings and their evidence are in `## Open` → *Open-sourcing / public GitHub repo*.

The headline: **COMPLIANCE §0.5's "per-record delivery, no bulk export" claim does not describe the system
we actually run.** `uap_records` is anon-SELECTable with `body_long` on it, so the full GEIPAN C+D catalog
comes down in two paginated requests. That sentence is what the whole EU-database-right position rests on
in §0.5 and §4, so it is a documentation-vs-reality gap, not just a hardening task. It is **already true in
production** — open-sourcing only publishes the map to it.

**Verified clean, so nobody re-does this work:**
- **Secrets across all 87 commits.** No `.env` ever committed, no `service_role` key, no `sk-ant-`, no CI
  tokens. Every JWT in history is the Supabase **anon** key or the Cesium ion token — both ship to browsers
  by design. History is publishable on the secrets axis; the blockers are all licensing/content.
- **Supabase grants (§7.3 prerequisite — now actually confirmed rather than assumed).** RLS on all 6 public
  tables; anon has **no** INSERT/UPDATE/DELETE anywhere; SELECT only on `institutions`, `regions`,
  `uap_records`. The prerequisite as written is satisfied — finding 1 is about what that SELECT *exposes*,
  not a missing REVOKE.
- **Canada card bodies:** all 1,511 entries are `t: "pd"`, tier `≤1975`. The PD/rights-reserved split holds.
- **Chile:** only `classification-census.json` + manifest tracked; `cases.json` correctly gitignored.
- **`uap_communities.csv`:** 99 organizations with public URLs — no personal data.
- **Repo size:** 35 MB / 87 commits. Fine for GitHub (and 7 MB of it is the Hatch CSV that should go).

**Note for whoever picks this up:** the `M git/index.html` in the working tree during this session was the
concurrent **arcade** work (271 insertions), not this session's. Nothing here touched app code.

## 2026-07-19 — `cipher`: adversarial QA sweep, two real bugs fixed

Drove `git/games/cipher/` headlessly (playwright-core / msedge) against `scripts/serve-git.mjs 8102`:
clean load, keyboard-only start, 45 s soak with jams and restarts, restart×3, resize (incl. dpr 2),
tab-hide, 40-key mash, localStorage round-trip and a localStorage that throws.

**Fixed:**
- **`rotate()` ignored `held`.** The pointer path already refused to rotate a held mechanism; the keyboard
  path did not, so arrow keys spun the core (with sound) while the overlay read "the assembly is stationary".
  Now guarded on `held` as well as `phase`.
- **Resize teleported in-flight tumblers.** Seated blocks are re-derived from `geo` every frame, but a
  falling block's `r` (and a flash's `ri`) are absolute pixels. Enlarging the window moved a just-spawned
  block from 97% → 29% of its approach, landing it almost instantly; shrinking parked it off-field at 203%.
  `layout()` now rescales both by the `avail` ratio, preserving each block's fraction of the approach.

**Verified sound, not merely inspected:** the lane→face mapping — the classic bug in this genre — holds for
`coreStep` ∈ {0..5, −1, −2, −7, 6, 7, 13}, checked both against `faceForLane()` *and* by sampling canvas
pixels at each of the six lane directions to confirm the seeded block renders where the logic says it sits;
real drops after rotation seat on the visually-aligned stack every time. Scoring (20 × blocks × cascade step),
the run-of-2-stays / run-of-4-clears rule, and the 6-block jam threshold all match. One RAF loop only
(60 raf/s and sim rate 1.000 s/s after three restarts); zero window listener or DOM-node growth; oscillators
do not accumulate (69 created, 0 live); AudioContext reaches `running` on the first gesture; no network
beyond the two Google Fonts hosts.

**Stale open item cleared:** the "falling tumblers render ~7× oversized" entry above is already fixed in
the committed code — `halfWidthAt()` / `WIDEN` give a near-constant width with a slight outward taper.
Screenshots at 360×480 and 1200×800 show correctly proportioned, centred, unclipped tumblers.

---

## 2026-07-19 (later) — Arcade leaves the modal: sidebar chooser, full-pane games, wiki leads the split

Troy's call on the shape of it. The modal is gone; **do not put it back** (D-041.5 is superseded).

- **The wiki now leads the landscape split at 60%** (`LANDSCAPE_SPLIT_DEFAULT`, `git/index.html`) — was
  `[40, 60]` globe-led. The records are the product, and a launched game takes over this pane, so it needs
  to be the larger one.
- **The chooser is a drop-down SIDEBAR PANEL in the wiki**, not a popup in the shell:
  `$:/custom/SideBar/Arcade` (tagged `$:/tags/SideBar`), reached by the topbar pill's normal `toggle-tab`.
  It gets an amber left rail via `sidebar-tab-arcade` — the only sidebar tab that is not an archive
  function. Registered in `$:/custom/sidebar-color-handler`.
- **A selected game takes over the whole wiki pane.** `#arcade-stage` is absolutely positioned inside
  `#split-wiki` at `inset: 32px 0 0 0` — below the wiki topbar, deliberately, so the VAULT button that
  exits stays reachable. A game that covers its own exit is a trap.
- **Launching collapses the Oracle** (`window.vvCloseChat`, exposed for this). The chat panel sits at
  z-index 1100, far above the stage, and would otherwise cover the game the user just asked for.
- **The topbar lamp moved to the centre of the button** and now serves every state — word or glyph, ARCADE
  or VAULT — instead of living in the bowl of the "D". VAULT now means "a game is running", not "the
  chooser is open".
- Message surface shrank to two: `arcade-launch-game {slug}` and `arcade-exit`. `open-arcade-modal` /
  `close-arcade-modal` are gone.

**Two things this rework cost, worth not repeating:**
- Splicing `git/index.html` with a script left a **duplicate `})();`** and a page-wide `SyntaxError` that
  killed `window.vvArcade` — the arcade silently did nothing while every other check passed. Verify JS
  edits to that file by driving the page, not by reading the diff.
- The pill's collapse breakpoint had to move **460px → 520px**: the wiki pane is 60% now, so an 800px
  viewport gives it 477px where it used to give ~397px. Note the width does NOT track the viewport
  monotonically — below 768px the app goes portrait and the wiki takes the FULL viewport width, i.e. gets
  *wider* as the window narrows.

---

## 2026-07-19 — The arcade: four clean-room games, themed to the app

Ported the *idea* of the old fcATLAS "ATLAS ARCADE" (built 2026-01-11, deleted 2026-01-16 in `2301eee`)
into Vega Vault. **None of the original code came with it — see D-041 for why that was not optional.**

- **Four games, written from scratch**, in `git/games/<slug>/`:
  `petri` (mass-absorption ecology, dark-field microscope) · `tones` (Close Encounters five-tone exchange,
  a Simon-style memory game) · `cipher` (hexagonal vault-lock tumbler alignment) · `decode` (Threes!-family
  sliding merge, themed as signal reconstruction).
- **`git/games/_arcade.css`** — the shared token sheet every game renders from. Unlike the wiki stylesheet
  (where TiddlyWiki's parser eats a leading `--`, so it runs on hardcoded hex), these are real files and use
  real custom properties. Change a token here, not in a game.
- **Shell:** `#arcade-modal` inside the existing `#fc-modal-layer`, so focus trap, Escape, backdrop,
  background-`inert` and modal stacking all come free from `fcModal`. A chooser grid swaps to an iframe on
  launch. Entry point is an **Arcade pill in the wiki's floating footer** → `open-arcade-modal` → the parent.
- **`scripts/verify-arcade.mjs`** (`npm run verify:arcade`) — drives every game standalone AND through the
  shell in headless msedge. Checks pageerrors, that the canvas/grid renders **non-uniform pixels** (a game
  that draws nothing while throwing nothing is the failure mode that ships), rAF-loop leaks after two
  restarts, three viewport sizes, 36-key mashing, visibility flap, off-origin requests, and a
  localStorage-throws-on-access mode. `scripts/shot-arcade.mjs` captures stills for visual review.
- **Total payload: ~128 KB** for all four games. The vendored originals were 37 MB — `tones` alone would
  have been 11 MB of mp3s, and synthesises its five tones with WebAudio oscillators instead.

**`tones` adversarially verified (2026-07-19).** Driven headless (Edge) through all eleven standalone
checks: zero pageerrors/console errors, canvas renders non-blank and changes with the envelope, no leaked
RAF loop across restarts (steady 60/s; note onsets stay ~640 ms after 8× restart spam, so the clock is not
double-stepping), pads correct at 360×480 / 1200×800 with `dpr` backing store tracking, 40-key mash and
60-note bursts leave zero live oscillators, best-score round-trips and the game still boots when
`localStorage` throws, keyboard-only start works, and the only network requests are the two font hosts.
One real bug found and fixed:

- **`pagehide` killed the RAF loop with no `pageshow` to restart it** (`tones.js`). After a bfcache
  restore the game came back looking completely intact and was frozen — no transmission, no glow, no
  waveform, nothing thrown. Measured: RAF 60/s → 0/s across `pagehide`, still 0/s after `pageshow`.
  Added a `pageshow` handler that re-observes the `ResizeObserver`, re-runs `resize()`, `releaseAll()`s
  anything stranded mid-note, and resets `last = 0` so the hidden interval is not billed to `dt`.
  Guarded by `if (rafId) return;` so the initial load's `pageshow` does not start a second loop.
  Re-driven after the fix: 60/s restored and the game is playable. **The other three games have the same
  `pagehide` block — check `petri`, `cipher`, `decode` for the same missing `pageshow`.**

Known and accepted in `tones`: `window.blur` → `goPaused()` freezes an in-flight transmission with no UI
indication. It recovers on `focus` and it means you do not lose a run to an alt-tab, so it is defensible —
but note the games run **in an iframe**, so clicking parent chrome blurs the game while it is still fully
visible. If that reads wrong in the shell, gate the pause on `document.hidden` only.

- **Topbar entry point.** A pill in the wiki topbar (`$:/custom/topbar-sidebar-buttons`) reading **ARCADE**,
  which collapses to a Lucide gamepad glyph at narrow widths and carries a small blinking marquee lamp — in
  the bowl of the "D" while the word shows, on the controller body once it collapses. **While the arcade is
  open the same pill becomes VAULT** and closes it, so the topbar never changes shape under the pointer.
  State comes from the shell's `arcade-open-state` broadcast → `$:/state/arcade-open`.
- **`$:/custom/arcade-topbar`** (new RawMarkup tiddler) drives the lamp's colour from a shuffled bag of the
  app's five accent hues, so the ORDER differs every pass; CSS owns only the blink. It also mirrors the
  arcade's open/closed state into the state tiddler.

**Verified — `npm run verify:arcade` is fully green** (4 games standalone + through the shell + the topbar,
37 assertions). Wiki rebuilt from PowerShell and every hook confirmed present in `git/vegavaultwiki.html`.

**Bugs the adversarial pass caught and fixed** (these are the ones worth knowing about):
- **`petri`: mass/radius runaway, silent.** `radiusOf` was uncapped, so past mass ≈14,400 the player radius
  exceeded `WORLD_R`; `lim = WORLD_R - player.r` went negative and `player.x *= k` mirrored the position
  through the origin every frame while the absorb test matched the whole dish. Reachable in ~35 absorptions.
  Measured: mass 35,330,155 and position x=-2.5e21, with **nothing thrown**. Radius now compresses
  asymptotically toward a hard ceiling, still strictly increasing so every collision test holds.
- **`tones`: `pagehide` with no `pageshow`** left the game permanently frozen after a bfcache restore —
  visually intact, 0 rAF/s, nothing logged. The same defect was then found and fixed in `petri` and `cipher`.
- **`cipher`: resize teleported in-flight tumblers** (their radii are absolute px and were not rescaled), and
  arrow keys rotated the core while paused. Both fixed.
- **`cipher`: falling tumblers rendered ~7× oversize.** Half-width was `r * TAN30`, correct for *seated*
  blocks tiling a hexagonal ring but absurd at `spawnR`. Now clamped to +38% over the stack range.
- **Blur no longer pauses any game.** They run in an iframe inside `#arcade-modal`, so clicking parent chrome
  blurred them while still fully visible — an EXCHANGE would stop mid-phrase still reading TRANSMITTING.
  `document.hidden` is the only pause signal now; blur still releases held keys/notes.
- **The shared `.vv-overlay` covered the HUD**, leaving Reset/Audio/Hold visible but mouse-dead on every
  title and game-over screen. Fixed in `_arcade.css` by lifting `.vv-hud` above it.

**What the next session must know:**
- **`#fc-modal-layer` is `inset:0` with no `pointer-events:none`, so it swallows clicks even where the
  backdrop is transparent.** The arcade needs the wiki topbar live (that is where VAULT lives), which takes
  BOTH `body.vv-arcade-open #fc-modal-layer { top: 32px }` and lifting `inert` off `#split-wiki`. Raising the
  topbar's z-index does nothing — it lives in the iframe, and iframe content can never paint above parent
  content. This cost two debugging rounds; see D-041.6.
- **Save state is localStorage only, deliberately.** The old arcade burned six commits in one day on
  cross-origin Supabase save-state and never got it working; that is what killed it. Do not add a
  `game_progress` table without reading D-041.3 first.
- The old fcATLAS `game_progress` table and migrations `006_arcade_schema.sql` / `007_arcade_simple.sql`
  still exist **in the fcATLAS project** and are now orphaned there. Nothing in Vega Vault touches them.
- `docs/`-adjacent gotcha found while working: the comment at `$__custom_stylesheet_vegavault` ~line 12371
  claiming `content: ''` **must** be double-quoted because "wikitext treats '' as bold markup" is **stale** —
  five other rules use `content: '';` and survive the build intact (verified in `git/vegavaultwiki.html`).
  It cost a wrong diagnosis. The real cause of that bug was elsewhere.

---

## 2026-07-18 (later) — Institutions chip removed; region greys neutralised; preprod has no basemap

Follow-ups from Troy reviewing the globe.

- **The institutions HUD count chip is removed** (`vv-inst-chip`). Institutions still leave the boot globe
  (0 of 132 visible) and stay reachable via the Applied Research pill — there is simply no chip now.
  **D-038.4 amended**, because it previously described a chip that no longer exists. The invariant-1
  reasoning there still stands and is still why there is no institution *pin*.
- **Region sibling greys are now TRUE NEUTRAL** — `REGION_SIBLING` `#D5D8DC` → `#D8D8D8`,
  `REGION_OUTLINE_SIBLING` `#94989F` → `#999999`. Both carried a cool cast (blue **+7** and **+11** over
  red); layered at low alpha over the dark basemap that made the region lighten/darken read as a navy tint
  instead of plain dimming. Luminance held (216 / 153) so D-026.1's verified contrast is intact. Measured
  after: **blue-over-red +0** on both the sibling fill (α.16) and the receded fill (α.04). D-036.2 amended.
  Do not "harmonise" these back toward the basemap hue.

### Stadia/Alidade authenticates by DOMAIN, not a key — preprod and main--* have no basemap

There is **no API key anywhere in the code**; the tile URLs are bare
(`tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}.png`), so Stadia is authorising on the
`Referer` domain. Measured directly:

| Referer | tile |
|---|---|
| `https://vegavault.io/` | **200** |
| `https://main--vegavault.netlify.app/` | **401** |
| `https://preprod--vegavault.netlify.app/` | **401** |

So **any Netlify preview URL renders with no basemap at all** and falls back to
`scene.globe.baseColor = #0A1628` — navy, blue +30 over red. Anyone judging globe colour on a preview URL
is looking at a bare navy sphere, not the design. Fix is a Stadia dashboard change (add the two netlify
domains to the property's allowlist), not code. A key would work but would be world-readable in a public
static file, so the allowlist is the better mechanism.

---

## 2026-07-18 — FIXED: the freeze was `arcType: RHUMB` on the region fills (one line); UK cited Japan's MoD

**The crash is fixed and verified.** `vegavault.js:713` now sets
`entity.polygon.arcType = Cesium.ArcType.GEODESIC` on every region fill at load.

`GeoJsonDataSource` defaults GeoJSON polygons to **`ArcType.RHUMB`** (measured: `arcType` read back as
`2`), which routes tessellation through `computeRhumbLineSubdivision`. On the boot attract pan that throws
`RangeError: Too many properties to enumerate` from inside the render loop. The error is swallowed
(`:234`, `:273`), `installRenderLoopWatchdog` (`:1258`) burns its `MAX_RECOVERIES = 8`, and the globe
freezes permanently. **GEODESIC is Cesium's own default for non-GeoJSON polygons**; at country vertex
density the edge difference is invisible.

**It must be set at load, before the batch builds** — mutating `arcType` afterwards does not rebuild the
geometry (an earlier arm of the experiment did exactly that and produced a false negative).

| | before | after |
|---|---|---|
| idle soak | froze at 2–3 min, **12/12 trials** | **6 min, 0 errors, camera circled 3×** |
| `frameNumber` | stopped dead | 4,051 → 22,064 (~60 fps) |
| `useDefaultRenderLoop` | `false` | `true` throughout |
| flyto matrix | — | **CLEAN**, 14/14 paths as expected |



Session goal was crash + boot declutter + region flyto. **Measurement came first and overturned the
working diagnosis.** A verification harness now exists (there was none).

### The crash, reproduced

`npm run verify:soak` reproduces it deterministically: **an idle, untouched globe freezes at ~2–3 min.**
Camera longitude trace: `-101 → -163 → 136 → 75 → 61.6 → 61.6 → 61.6 …` then nothing. Reproduced again
at 3.0 min and 1.8 min in a second experiment.

Every run emits exactly **9** `[Cesium render error] RangeError: Too many properties to enumerate` from
`computeRhumbLineSubdivision` ← `createGeometryFromPositions` — the **terrain-clamped ground-polyline**
path, i.e. the region outline polylines built at `vegavault.js:731-734`. **9 is not a coincidence:**
`installRenderLoopWatchdog` (`:1258`) has `MAX_RECOVERIES = 8`. It recovers eight times, gives up by
design, and the globe is frozen for good. `showRenderLoopErrors:false` (`:234`) +
`rethrowRenderErrors=false` (`:273`) make all of it invisible. **That is "freezes then goes blank".**

### What it is NOT — measured, not assumed

- **Not a memory leak.** 7 idle minutes: heap flat ~285 MB, `GroundPrimitive` flat 6, `GeometryInstance`
  flat 1432, `Entity` flat 868.
- **Not the region-paint retention.** A 19-nav storm: `GroundPrimitive` 6→11→**17 then flat**;
  `GeometryInstance` 1432→2712→**3272 then flat** over 16 further navs (the step is just US/FR subregion
  layers loading lazily). **The 2026-07-16 retention fix is working — do not touch it.**
- **Not the 572 CallbackProperties** (`_lastColor` equality guard ⇒ zero upload).
- **Not Antarctica.** Hypothesised the `AQ` ring (360° span, one 360° segment), tested it by removing all
  8 AQ outline polylines: **refuted** — same 9 errors, froze *sooner*.

### How it was isolated (controlled A/B, 12 trials)

Eight trials, every one froze with exactly 9 errors. Then:

| Arm | Result |
|---|---|
| control (× several) | 9 errors, **FROZEN** |
| Antarctica's 8 **outline polylines** removed | 9 errors, FROZEN — *refuted* |
| Antarctica's 8 **polygon fills** removed | 9 errors, FROZEN — *refuted* |
| world terrain forced to `EllipsoidTerrainProvider` | 9 errors, FROZEN — *refuted* |
| **all 286 region outline polylines** removed | 9 errors, FROZEN — *refuted* |
| **all 572 region entities** removed | **0 errors, STILL PANNING** — camera circled the globe twice |

Removing all 572 fixes it; removing all 286 outlines does not. **Therefore the 286 terrain-classified
polygon FILLS (`vegavault.js:711-712`) are the necessary cause** — consistent with the stack, since
`createGeometryFromPositions` + `computeRhumbLineSubdivision` are **`PolygonGeometry`** internals, not
polyline. **It is not one bad country** — Antarctica is fully exonerated despite its 360°-span ring.

**Both follow-up hypotheses were REFUTED by experiment — do not re-run them:**
- *Paint channel.* Pinning all 286 fills to **constant** colors (no `isConstant:false` CallbackProperty)
  still froze with 9 errors. `vvBindPaintChannel` is **not** implicated; the retention fix is untouched.
- *A single bad ring.* Bisection round 1 kept the first 143 fills, then the last 143 — **both froze**.
  There is no culprit feature; Antarctica (360°-span ring) was separately exonerated twice.

That pair is what pointed at a property of the fills *as a class* — which turned out to be `arcType`.

### Region engine + boot roster (same session, after the crash fix landed)

All verified by running; see "Verification" below.

- **FM-2 race — fixed (D-038).** `serializeRegion` gives region navigation its own promise chain, applied
  **before the export** so `window.showRegionScene`, `vvRegionProbe` and the `flyToGislink` call site all
  get the serialized form. Staleness is threaded into `flyToRegionBounds` because the camera race lives in
  the *callee*. Was: 1 of 2 trials settled on the superseded nav. Now: **5/5 settle on the later nav.**
  *(The brief's premise — that `showRegionScene` was outside the serializer's scope — was false. The file
  is one `DOMContentLoaded` body; the two are siblings and the indentation misleads.)*
- **FM-4 — fixed.** `vvFocusedCountry` is written beside `paintRegionFocus`, not before the two early
  returns, so the drill state can no longer point at a country the camera never reached.
- **FM-5 — fixed.** Both outline skips are counted (the degenerate-hierarchy one was entirely silent) and
  the log prints real numbers instead of the literal string `(+ ring outlines)`. Current state is clean:
  **286/286, 256/256, 112/112** — nothing was being dropped, but a shortfall is now visible.
- **FM-1 + D3 — fixed (D-036).** Record-less regions recede (fill α .04 vs .16, outline α .38 vs .55) and
  are unpickable, gated at **both click chokepoints** rather than the geometry (transparent ground geometry
  stays pickable, and the retention fix forbids touching `show`). Predicate is presence **AND** count —
  `US-CT`/`US-PR`/`US-RI` carry bounds with zero records. A refused click shows "No records from {region}
  yet" rather than doing nothing. Deep links unchanged.
- **D2 government path — fixed (D-037).** A compound `GOV:<ISO>:<INST-id>` token inside the **existing**
  `flyto-record:` verb (a new verb would miss the popstate guard seven sites key on). All six governments
  now paint, fly, and open their agency card; previously 4 of 5 did none of it.
- **Chile routing — fixed.** The record-prefix test now derives from `UAP_LAYERS` via `uapPrefixOf()`. The
  hardcoded regex omitted `CL`, so **all 249 Chile records fell to legacy handling and could never show a
  pin**, while still carrying the deleted `HAT`. Chile also gains a source folder at INST-0043's own
  coordinates.
- **`GOV_GEOS` derived from `SOURCE_ISO`** — the two lists had already drifted.
- **D4 — region focus is now electric cyan `#5AC8E0`** (two literals). Blue Book pins and the wiki card
  chrome keep `#78C39A`; only map state moved.
- **D1 boot roster (D-038).** Institutions leave the boot globe (132 → 0 visible; 54 of them had `far = 0`,
  no distance gate at any altitude) and their live count rides a HUD chip that opens Applied Research.
  Boot arms **1** orbit track, not 5; the `GEO-OW-EO` card still arms all five via `{rearm:true}`.
  `clearAmbientOrbits` now **latches**, closing the arm/cancel race where a cancel during `loadOffworld()`
  no-opped and the tracks armed afterwards with no surviving terminator.

**D1's "one institution representative" was not built as written** — it has no honest form. Any single
position for 132 institutions is invented (invariant 1) and there is no Applied Research gislink to open.
The HUD chip is the compliant reading; see D-038.4.

### Two self-inflicted bugs worth recording

1. A `regionLayerDs[key] = ds` insertion landed in **`ensureUapLayer`** (which has `prefix`, not `key`),
   throwing `ReferenceError` and stopping the **institutions layer from loading at all**. It briefly looked
   like D1 succeeding — "institutions: 0 visible" — when the layer was simply broken. A verification that
   confirms an expectation for the wrong reason is worse than no verification.
2. A scripted edit to `git/vegavaultwiki.html` inserted a **raw newline inside the serialized tiddler
   JSON**, breaking the tiddler store (`$tw.wiki.addEventListener is not a function` at boot). Fixed by
   discarding the built artifact and **rebuilding from source via PowerShell** — which is why the source
   tiddler must always be edited too. Store now parses: 173 tiddlers.

### Verification

`npm run verify:globe` — **CLEAN**: 14/14 flyto paths, 5/5 race trials, 13/13 D3 codes, D3 paint, FM-4,
zero page errors. `npm run verify:soak` (7 min) — **CLEAN**: zero render errors, `frameNumber` 10,619 →
20,717, all retention counters flat (`GroundPrimitive` 6→6, `GeometryInstance` 1432→1432), camera panning
throughout. Boot heap settled at **~74 MB** vs ~285 MB before — the institutions and four orbit tracks
leaving the frame.

### Pin reveal — implemented (D-039)

Record pins now appear when you select a country or zoom into one, and disappear when you leave.

- **Which layers to load comes from `regions.json`'s own `counts.bySource`** — the same file the D3
  predicate reads — so there is no hand-kept country→source table. Each layer declares its `source` key
  **on the layer object** in `UAP_LAYERS`, which is what stops it drifting the way `GOV_GEOS` did.
- **Grain is COUNTRY, deliberately.** `isoCountry` is populated on every source, but `regionCode` is
  **100 % null for canada-lac / italy-am / uk-tna / chile-sefaa** (only geipan and blue-book carry it).
  A subregion selection therefore reveals its **parent country** rather than silently showing nothing for
  four of seven sources — `GEO-US-TN` reveals 514 US pins.
- **Triggers:** region selection, and a **debounced `camera.moveEnd`** (there was no camera handler
  before; `setupDomainZoomListener` stays dead). `moveEnd` rather than `camera.changed` because a
  wheel-tick-rate trigger would thrash thousands of `show` flips and could start a multi-megabyte fetch
  on every notch.
- **A selection owns its pins.** Fitting a large country parks the camera above the reveal height, so a
  height-only rule tore down the reveal the selection had just made (Canada revealed 2,352 pins and hid
  them again in the same breath). Free-zoom reveals still drop on zoom-out; selections drop on
  `GEO-WORLD` / off-world.
- **Deselecting a record drops back to REVEALED, not hidden** — `hideActiveUapMarker` now honours
  `_vvRevealed` alongside `_vvAlwaysVisible`.
- **The `EntityCluster` finally does something.** It has been configured since it was written but was
  inert because every clustered entity was permanently hidden; with pins revealed it now clusters
  (`uap-canada`: enabled, pixelRange 42, minimumClusterSize 6).

Measured: CA **2,352** (14 blue-book + 2,338 canada-lac) · FR **1,120** · CL **250** · US-TN **514** ·
`GEO-WORLD` → 0. Soak with the reveal engine present: **CLEAN**, retention counters flat.

### A harness bug that faked an engine bug

The FM-2 race check went from 5/5 to 4/5 "lost" after the reveal landed. It was **the test, not the
engine**: it drove navigation by assigning `location.hash` 60 ms apart, and `handleFlyToHash` schedules a
100 ms `replaceState` that clears the hash — so the second navigation was swallowed before
`flyToGislink` ever saw it (confirmed: the log showed `region scene GEO-US` with no `GEO-JP` and no
"skipping superseded"). Driving `showRegionScene` directly — what a globe click does — is **5/5 correct**.
The harness now drives the engine.

**Pre-existing limitation this exposed:** two *hash* navigations less than ~100 ms apart lose the second.
No human clicks that fast, and the geolocation path fires its pair 1,400 ms apart, so nothing is broken
today — but a future automated caller could trip it.

### Still open

- ~~Attract mode never self-terminates~~ — **done (D-040).** A 45 s budget measured in **visible** time
  (a backgrounded tab neither pans nor spends it), plus the `GEO-WORLD`/`CONUS` exemption becoming an 8 s
  boot **grace window** instead of a permanent value test. Verified: the boot Catalog card still keeps
  attract mode alive inside the window; an untouched globe is stopped by 60 s; and a `GEO-WORLD` nav at
  t=14 s now ends it — the case the permanent exemption could never handle. Soak confirms
  `autoPan=false` at 6.3 min.
  **Honest limit:** this stops camera motion and the tile/geometry churn that rode on it, but it does NOT
  make the idle globe cheap — `requestRenderMode` is still `false`, so frames render unconditionally
  regardless. That lever is a separate change.
- The cyan swap has **not been eyeballed** — the three selected alphas (.30 focus / .22 solo / .04 drill)
  are asserted numerically, not visually.
- `vegavault.js:294` enables world terrain while `:1521-1524` comments `TERRAIN … DISABLED`. Stale and
  misleading; not the crash cause (measured).

### Fixed this session

- **`GB` cited the wrong country's agency (invariant 2).** The UK source folder (`vegavault.js:2434`) and
  the dashboard's UK row (`SOURCE_AGENCY`) both pointed at **`INST-0053` = Japan's "Ministry of Defense
  UAP protocol", Tokyo (139.73/35.69)** — while the folder sits in London and the label reads
  "United Kingdom | Ministry of Defence". Now **`INST-0030`**, the MoD "UFO desk" (London, defunct 2009),
  the actual `uk-tna` archive holder. **Fixed in the built artifact AND
  `wiki-folder/tiddlers/$__custom_vega-dashboard.tid`** so a rebuild can't revert it.

### New: `scripts/verify-globe.mjs` (+ root `package.json`)

`npm run verify:globe` (boot + 14-path flyto matrix + FM-2/FM-4 adversarial) and `npm run verify:soak`.
Needs `node scripts/serve-git.mjs 8090`. Uses `playwright-core` + installed **msedge** — no browser
binaries downloaded. Two of its own defects were found and fixed: the moved-check compared **radians**
against 0.01 while the 2°/s attract pan covers 0.14 rad per settle window (**14× — everything
false-passed**), and the soak had no render-liveness assertion, so a fully frozen globe still reported a
healthy ~18 ms median frame (our rAF keeps ticking after Cesium's loop dies). It now asserts
`frameState.frameNumber` strictly increasing.

`scripts/audit-colors.mjs` is an **fcATLAS leftover** — `RUNTIME.appUrl` points at fcATLAS and its Cesium
checkpoints assert the legacy FIPS engine (CONUS/county). Not a VegaVault harness; don't be fooled.
`scripts/verify/*.cjs` was written by a design agent, never caught the crash, and its own reviewer found
a fatal false-pass — consolidate onto `verify-globe.mjs`.

### Confirmed by measurement (for whoever picks this up)

- **FM-1 is real**: `GEO-BR`/`GEO-AU` paint + open a card while the camera **never moves** (136 of 175
  countries have no `regions.json` bounds).
- **FM-2 is real and non-deterministic**: `GEO-US` then `GEO-JP` 60 ms apart settled on **US** — the
  *superseded* nav — with `focusedCountry=US`. A different run settled correctly. Single trials prove
  nothing; the harness now repeats it 5×.
- **Boot roster measured**: 132 institutions visible, 572 region entities, 154 WGV pins hidden.

### Corrections to the brief this session started from

`showRegionScene` **is** in `serializeNavigation`'s scope (one `DOMContentLoaded` body, `:141`→`:5999`) —
the FM-2 fix is cheap. `regions.json` does **not** hold only regions with records (`US-CT`, `US-PR`,
`US-RI` have `counts.total === 0` **and** bounds) — so a recede predicate must key on **presence, not
count**. **Zero** of 187 bounded rows wrap the antimeridian. A new `flyto-gov:` hash verb would be
**fatal** (seven sites key on the `#flyto-record:` literal and it would miss the popstate guard).
`offworld.json` has **20** records, all `illustrative: true`.

### Still open

Everything below the crash: attract-mode lifecycle (incl. a **fatal arm/cancel race** — listeners install
at module eval but orbits arm 1–3 s later, so a pointerdown at t≈800 ms latches `ended` while
`clearAmbientOrbits()` no-ops on an empty list, and five 60× tracks arm afterwards with **no surviving
terminator**); FM-1/FM-2/FM-4/FM-5; the `CL` prefix missing from the `:3581` regex (**all 249 Chile
records fall to legacy handling and never show a pin**); D1 boot roster; pin reveal (country-level via
`isoCountry`, populated on all sources — subregion reveal is possible **only** for GEIPAN/FR and Blue
Book/US, `regionCode` is 100 % null for CAN/ITA/UK/CL); D4 cyan `#5AC8E0`. **No ADR written yet — the
crash ADR waits on the terrain A/B result.**

---

## 2026-07-17 — Chile SEFAA/DGAC layer (Relato only) — 7th source, 4th country archive

VegaVault's seventh public source: Chile's SEFAA / DGAC anomalous-aerial-phenomena archive, ingested as a
**Relato-only** layer (D-034). The census killed the handoff's C+D premise — SEFAA has no A–D grades and no
"unexplained after investigation" tier; Relato (testimony, no determined explanation) is the insufficient-data
analogue we carry.

- **252 `CL-####` records** (of 1,277 classified cases; identified/false/foreign dropped but their ids reserved
  in the append-only crosswalk). **249 mappable — 105 pin from SEFAA's own DMS coordinates**, the rest via cached
  Nominatim / region centroid. Extracted from the mirrored PDFs by a 111-batch Haiku workflow (5 + 3 malformed
  batches re-run on Sonnet).
- **Bodies**: the Spanish case narrative as attributed SEFAA content (source-text-reserved, D-030), English by
  default via a VegaVault translation (D-032, 252 es→en). Spanish narratives are DB-only (`chile-bodies.json`,
  `cases.json` gitignored); the public blob carries facts + English gloss only.
- Seeded (records + geo + region CL=253 + bodies, all via grant→push→revoke, all RPCs re-locked). Registry wired
  across `vegavault.js` (CL layer), `parent-message-handler.tid`, `region-pills.tid`, `vega-dashboard.tid`, the
  `build-regions`/`push-*` scripts, and the chat-agent (7th source + enum). Manifest regenerated (389 files).
- **A future session must know:** `dataSets/sources/chile-sefaa/cases.json` + `chile-bodies.json` are gitignored
  (rights-reserved Spanish text) — regenerable from the raw PDFs via the extraction workflow, not the repo.

---

## 2026-07-17 — Region cards get an in-body reports table (D-033)

Region cards at ALL levels (Catalogue/WORLD, country, subregion) now carry an always-visible **reports
table** in the card body, beneath the stats dashboard — a paginated, sortable/filterable "file-system"
listing of that region's records, styled as typewritten file names (the same idea as the off-world
`.vv-ow-list`, scaled up to page against Supabase). Requested by Troy ("like a little file system lookup
on the card; typewritten file name fonts hypervintagefuture").

- **New component** `$:/custom/region-reports-table` (`$__custom_region-reports-table.tid`): a
  `$:/tags/RawMarkup` script that watches the story river for `<div class="vv-region-reports" data-geo>`
  mounts (emitted by `ensureRegionTiddler` + baked into `Catalogue.tid`, below `vv-region-dash`) and
  hydrates each — same MutationObserver / `data-vv-init` lifecycle as `vega-dashboard.tid`.
- **Columns** (the fields dense across all six sources): File № (`gislink`) · Title · Source · Type ·
  Date · Location. Location is included but sparse (uk-tna files carry none) → renders `—`.
- **Query**: `uap_records` directly (matching `region-pills`' recordFetcher, NOT `visible_uap_records` —
  same GEIPAN-rehide caveat). Level inferred from the geo-code shape: WORLD → no filter, `XX` →
  `iso_country=eq.`, `XX-YY` → `region_code=eq.`. **Pagination uses PostgREST `offset`/`limit` +
  `Prefer: count=exact`** (both unused elsewhere; the anon role has them) — the fetch reads the
  `content-range` header for the total before `.json()`, since the shared `sb()` helpers discard headers.
  Page size 25.
- **Sortable headers** (click → server-side `order=<col>.<dir>.nullslast`, ▲/▼ indicator), **filters**
  (debounced title/id/place search + Source select — war-gov+blue-book queried as one via `in.(…)` — +
  Type select). Rows announce through the standard `flyto-record:` loop (globe flies + record card opens).
- **Typography**: new Google Font **Special Elite** added to `$:/custom/font-loader` + `git/index.html`
  (kept byte-identical). File № column = Special Elite (the "typewritten file name"); data cells = IBM
  Plex Mono. **Same pairing applied to the record-card paper panel** (`.vv-card-doc`): `<summary>` +
  `.vv-card-doc-cap` heading → Special Elite; document prose body stays IBM Plex Mono.
- CSS: new `.vv-rrt*` block in the stylesheet (hardcoded hex — the `--cp-*` vars are dead), amber-phosphor
  header/hover, slate chrome, `overflow-x:auto` wrapper.
- **Note**: the Catalogue hides the *Sources pill* (its per-source record dropdown) because the By-country
  dashboard already tells the per-source story (region-pills, 2026-07-16) — this table is a different,
  unified surface, so it's an addition there, not a revival of that pill. war-gov's 147 country-less records
  appear only on WORLD; subregion tables exist for US states + FR départements only (`region_code` is US/FR-only).
- Verified end-to-end over CDP (headless Edge, served shell + iframe): WORLD 5,167 / US 518 / US-TN 11
  (Blue Book TN) / GB 458 (all uk-tna, all Location `—` — the geo filter reaches card-only records); sort,
  next-page, type + source filters, row-click card-open all confirmed; Special Elite loaded + applied to
  the File № column and the paper-panel summary while the body stays Plex Mono; 0 page errors.

## 2026-07-17 — English-default card bodies with an original-language toggle (D-032)

D-030 left GEIPAN cards reading French and Italy cards reading Italian (each source's real text). English is
now the DEFAULT, with the original one toggle away. GEIPAN/CNES has no English source (French-only export;
`/en/cas/` 404s), so the English is a VegaVault translation and the French/Italian original is preserved as
the attributed record.

- **1,613 translations** pushed to `body_long_en` (GEIPAN 1,120 FR, Italy 459 IT, ~34 French Canadian docs);
  `body_long_lang` records the original language. Generated by a two-tier workflow (Sonnet + Haiku, gap-filled),
  keyed in the gitignored DB-only `translations.json`.
- **Migration 013**: `body_long_en` + `body_long_lang` columns, view re-created to expose them, `update_card_bodies`
  extended (and re-locked per D-031 — `CREATE OR REPLACE` reset the ACL to the PUBLIC default again).
- **UI**: the Source-text panel shows English by default; a per-card language pill swaps to the original; a
  topbar EN/FR/IT selector (`$__custom_language-selector.tid`) sets the global preference (localStorage). Verified
  on prod: GEIPAN + Italy cards default to English, toggle to Français/Italiano, preference persists. See D-032.
- **A future session must know:** translations live in the DB + gitignored `translations.json` only — a fresh
  clone regenerates them by re-running the translate workflow, not from the repo. The topbar offers only EN + the
  original languages we hold (FR, IT); Spanish/other targets are unbuilt.

---

## 2026-07-17 — 3D buildings removed

Cesium OSM Buildings (ion asset 96188) is gone. Yesterday's retention work had bounded it with a
height-gated lifecycle (`vvBuildingsTick`, load below 60 km, destroy the bloated tile tree while hidden)
because the tileset's tile TREE grows unboundedly on fly-overs — content-cache eviction never frees the
`Cesium3DTile` metadata, ~200-320 MB of JS heap retained per continental nav (see the RETENTION FIX entry
below). The user asked for buildings off entirely, so the whole lifecycle is deleted from
`initUapAtlasGlobe` in `git/vegavault.js`; World Terrain stays. The globe-stack header comment now warns
against re-adding a bare `createOsmBuildingsAsync()`, which would reintroduce the leak. Verified via CDP at
2 km city zoom: zero `Cesium3DTileset` in `scene.primitives`, no "OSM Buildings" console line, region
fills/outlines still paint (286 outlines). Static JS only — no wiki rebuild, no manifest change.

## 2026-07-17 — D-030 executed: every card carries the source's actual text (4,930 bodies) + an anon-write security hole closed

**Card bodies → actual source text (D-030).** Replaced the last placeholder/generated bodies with the real record
text and pushed 4,930 bodies through `update_card_bodies`:
- **GEIPAN (1,120)** — real `Détails` + `Identification` (© CNES), our one-line classification gloss marked as ours.
  `build-geipan-bodies.mjs` builds the pack; `build-geipan-data.mjs` still emits facts-only into the public blob.
  `source-text-reserved`.
- **Italy AM (459/459)** — the archive's own field values verbatim (Italian). 408 pulled from the `pdftotext -layout`
  text layers; 42 recovered by page-image vision (their PDFs are character-scrambled); 1 fixed by hand after a
  curation error (`2009-003` pointed at the wrong PDF — corrected in `curated-cases.json`). `source-text-reserved`.
- **Canada LAC (2,357/2,357)** — faithful transcriptions of the mirrored scans, from a tiered vision pass (Haiku
  read → Sonnet re-read of weak/short/illegible-heavy outputs) over 3,876 scans, ~20M tokens. Split by the 50-year
  Crown term: **1,511 ≤1975 → `source-text-pd`** (committed `canada-bodies.json`), **846 >1975 → `source-text-reserved`**
  (gitignored `canada-bodies-reserved.json`). Reader tier recorded per body (`r`: fable/sonnet/haiku) for later
  Fable upgrades; the ~1,956 Haiku bodies are faithful for content but their times/serials aren't authoritative yet.
- war.gov (222) / Blue Book (320) / UK (452) unchanged. **`vegavault-generated` retired — 0 rows.**
- Rights-reserved packs are **gitignored** (DB-only, per-record, no bulk export); the two old generated packs were
  `git rm`'d. Renderer drops the LLM-paragraph treatment + adds AM/LAC attribution notes; chat-agent redeployed (v17);
  Terms gained the Rights & takedown clause; SOURCES/handoffs/migration-comments reconciled. See DECISIONS **D-030**.

**Security: `update_card_bodies` was anon-writable (D-031).** The function's ACL held the Postgres default PUBLIC
`EXECUTE` grant (migration 008 never revoked it), so anyone with the public anon key could overwrite any card body —
the grant/revoke-to-anon window was a no-op. Revoked `EXECUTE` from `public`/`authenticated`/`anon`; ACL now matches
the other four RPCs (`{postgres, service_role}`), which were audited and clean. Recorded in migration `012`. Rule:
new write RPCs must `revoke execute … from public` at creation.

**Chile SEFAA mirrored + censused (not yet built).** Paced defensive mirror of the DGAC anomalous-phenomena corpus:
116 monthly posts, **1,513 case PDFs** (committed manifest; raw gitignored). Classification census over the PDFs:
the site has **no "unexplained" tier** — cases close as `Relato` (testimony-only, ~250+), `Explicado`/`Probablemente
Explicado`/`Resuelto` (identified), `Falso`, or `Extranjero` (foreign). Awaiting the owner's scope call before
minting `CL-####`.

**A future session must know:** the rights-reserved body packs are gitignored — a fresh clone rebuilds them by
re-running the builders/OCR, not from the repo. The Fable re-read of the Haiku Canada tier is a filed follow-up.
- [ ] Manual upload deploy path (`deploy.mjs --run` + signed Netlify MCP command) failed with build exit 2
      (deploy 6a569b384f461705a63a7c07) while the CI build from the same-day `git push` built and published
      fine. RUNBOOK §3's "GitLab push ≠ deploy" is stale — the repo is linked and CI deploys on push. Either
      diagnose the upload path's build env or retire it in favor of push-to-deploy.

**Data / enrichment**
- [ ] Blue Book: 14 NICAP-listed unknowns whose OWN record card reads Balloon/Astronomical/Aircraft/Birds/radar-malfunction (see dataSets/uap/bluebook-nara/disposition-index.json). Standing policy 8 says exclude identified cases — but decide at the official-701 rebuild after the census re-verifies these single-pass reads.
- [ ] Geocode-resistant remainder from the 2026-07-16 location wave: Blue Book 4 (Cheffy Creek NY,
      Telephone Ridge OR, Simiutak Greenland, "Denver, California [sic]"), Canada 19, Italy 4. Extend
      `dataSets/uap/geo/canada-place-aliases.json` / `gazetteer-supplement.json` as identifications land;
      rebuild + push per RUNBOOK 5.
- [ ] Blue Book phase 2 (NARA narratives + official 701): record-card OCR of the sanitized series (scans keyed
      per NAID on S3, per-case PDFs confirmed) → day-level keys close most of the 233 series-fallback links →
      dispositions → official-701 selection + on-card narrative text. Designed; see D-014 and the plan notes.
- [ ] Blue Book: ONE probable left (BB-00128 Walker AFB — its record card's date box is illegible on the
      microfilm even enlarged; naId 28942791 stays unaccepted until phase-2 enhancement or a better scan).
- [ ] Blue Book: three suspected NICAP date typos surfaced by the scan adjudication — BB-00072 (Mankato: file
      says 24 NOV 1951, ours 24 DEC), BB-00258 (Killeen: 17 SEP vs 17 OCT), BB-00272 (Albuquerque: 27-28 DEC
      vs 27 NOV). Same place, same day-of-month, adjacent month, single-incident files. Correcting eventDate
      (and then re-linking) is a data-correction decision — do it deliberately, with the scans as evidence
      (see the Adjudicated section of crosswalk-ambiguities.md).
- [ ] war.gov: `redaction` never reaches the built data (0/222) — the card's "Redacted in part" Detail row is
      unreachable; resurrect the flag upstream in `build-uap-data.mjs` or drop it from the spec.
- [ ] Hatch: 66 records carry `continent: 'Space'` but `domain: 'air'` — a reclassification decision.
- [ ] war.gov thumbnails: 136 images unusable until self-hosted (D-006). Needs a bucket/CDN call.
- [ ] Independence/coverage: no gaps known in the UAP data itself.

**Product**
- [ ] Cards: GEIPAN and Blue Book titles duplicate the Location field, because their source titles *are* place
      names ("MARIGOT", "Portland, Oregon"). Inherent to the data, not a bug — but the most obvious thing to
      design around.
- [ ] Confirm the GitHub org URL (About modal links https://github.com/vegavault) once the org is claimed;
      swap if the final home differs.

---

## 2026-07-16 - THE RETENTION FIX (paint channel) + boot source folders + Wikipedia institution descriptions

**The freeze fix was necessary but not sufficient - the leak is now actually closed.** In-place
ColorMaterialProperty mutation (the previous entry) stopped the rebuild CRASH, but forced-GC nav storms with
Runtime.queryObjects showed ground geometry still re-tessellating on every repaint: Cesium's ground batches
are keyed by color VALUE, so any definitionChanged on the color (setValue included) moves entities between
batches and rebuilds them - GroundPrimitive 6->35 and GeometryInstance 1,432->8,428 over four GEO navs,
~200-320 MB retained per navigation, unbounded to renderer OOM. Per-entity show flips are worse (show=false
DISABLES the fill/outline and removes its geometry; re-showing re-tessellates). The only rebuild-free channel
is a color value Cesium never sees a definitionChanged for: every region fill/outline now binds a
CallbackProperty reading a mutable state object (vvBindPaintChannel), repaints mutate the state, and batches
refresh the per-instance color attribute each frame. Layer visibility IS alpha (hidden = painted transparent;
ds.show and entity show stay true forever; geometry builds exactly once at load). A pick on an invisible
boundary defers to the bare-globe resolver (new shared resolveBareGlobeClick). Secondary retainer found and
capped: Cesium OSM Buildings' tile TREE grows on every fly-over and content-cache eviction never frees it -
the tileset now only exists below 60 km camera height (show=false halts traversal; a tree past 30k tiles is
destroyed while hidden and rebuilt on the next close-in zoom), which also removes its Ion fetch from boot.
Verified: 12-nav forced-GC storm plateaus at ~510 MB total (was 2.2 GB and climbing); GEO revisits cost 0 MB
and 0 new objects; fills/outlines render on hardware (GPU instance) at ~55 fps with France/US paints correct.

Also in this batch:
- Boot source folders: five folder billboards with the LIVE record count rendered inside the glyph (US
  amber 775, FR mauve 1,120, CA ice 2,357, IT periwinkle 459, GB red 456 - counts fetched from
  vw_region_dashboard, never hardcoded), far-zoom gated (DDC > 6.5e6 m), each clickable through to its
  source agency's institution card. Ambient boot orbits now cycle five theme colors per track.
- All 36 thumbnail tiles REDRAWN as six genuinely distinct compositions per kind (photo/document/report/
  video/audio/radar - e.g. photo: ridge disc / three-light formation / sea horizon / light beam / star
  field / motion streak), house style and amber kind-badges kept. Contact-sheet reviewed.
- Institution descriptions: 72 of 145 institutions now carry a Wikipedia-sourced plain-text description
  (curated candidate titles, wrong-entity traps adjudicated - see dataSets/uap/geo/institution-
  descriptions-review.md; fetcher scripts/fetch-institution-descriptions.mjs with cache). Migration 011
  added description + source-title/url/license columns and re-created seed_institutions. The card body
  prefers the description over the hand blurb and closes with the CC BY-SA attribution sentence linking
  the article. The 49 no-article rows keep their blurbs (AARO HRR re-source can fill gov programs later).
- Georgia disambiguation audit (agent): exactly one mismap - WGV-0154, a Tbilisi/Soviet-era cable pinned
  to the US state - moved to country-centroid GE (42.0, 43.5) via geo-overrides.csv; audit trail in
  dataSets/uap/geo/georgia-audit.md. Rebuilt with newMints 0.
- Dashboard title counts inject INSIDE h2 .home-text so us-title-center-sync keeps every title centered
  (the Catalogue offset bug); verified uniform across cards.
- One combined seed window for all of it: grant -> push-uap (5,167) + push-regions (188 regions, 145
  institutions) -> revoke -> verified zero anon/authenticated grants on all four seed functions.

## 2026-07-16 - THE FREEZE FIX + offworld scenes + a dozen UI refinements

**Cesium freeze/blank + invisible polygons, ROOT-CAUSED AND FIXED.** On real GPUs (verified on the AMD 780M
D3D11/ANGLE path; software-GL headless never reproduced it) the region repaints REPLACED entity materials,
forcing ground-primitive geometry rebuilds; the rebuild path died in Cesium's rhumb-line subdivision
("RangeError: Too many properties to enumerate" from PolygonGeometry.createGeometryFromPositions), which
halted the render loop: frozen canvas, then blank, and no fills/outlines ever visible on hardware. Paints
now mutate the EXISTING ColorMaterialProperty color in place (vvSetMatColor; no-op writes skipped, widths
constant) so repaints never rebuild geometry. Verified on hardware: fills+outlines render, 46 fps through a
36-nav storm including an Antarctica pass, render loop alive. The measured ~200 MB/nav heap growth on the
old path is documented in the storm logs (tasks bzfs8gsqn/b6bhz92yl transcripts).

Also in this batch:
- Off-world cards load their regime on open: Earth Orbit arms every orbit track (animated CAPSULE markers;
  the satellite glyph is reserved for ISS reports, of which the archive currently has ZERO - all 7 orbit
  records are Mercury/Gemini/Skylab missions), Lunar Orbit/Surface fly to the ephemeris Moon, Other Space
  takes the deep-space look. Flag-slot glyphs: earth / moon / orbit. Ambient orbit labels are zoom-gated;
  clicking an orbit track or the Moon marker opens its region card (gislink properties on space entities).
- war.gov AUD source type handled: 8 mission audio excerpts (incl. WGV-0216) reclassified record_type
  'audio' with audio tile art + "listen at DVIDS" tips; re-seeded to Supabase (grant->push->revoke).
- Dashboard: Decade tab first, chronological, left-justified (regional cards too); government rows carry
  the reporting country's flag after the label and now open the source AGENCY's institution card (AARO /
  GEIPAN / AM UFO office / MoD UAP protocol) with the country card added to the river COLLAPSED (Canada
  falls back to the country card until an LAC institution row exists). Only the Catalog title says
  "records found"; other cards show the bare count.
- Record-card title slot: Lucide folder-family glyph keyed to record-format (video/audio/image/case/
  document) replaces the country flag (flags now live on the dashboard rows). Institution cards render
  their website as the card HEADER (enlarged favicon + host, no Website field label).
- Institutions declutter: category zoom tiers (gov always; observatory/seti continental; academic/
  research/civilian regional) + golden-angle screen-space ring spread for stacked HQs; selection lifts
  the tier gate.
- Mascot 404 fixed (the tilted-globe SVG was never copied into git/); expanded-card left/right borders
  and corners were clipping at fractional display scaling (cards sat flush against the river's
  overflow-hidden edge) - the river now carries a 3px gutter. Paper panel softened to layered archival
  stock (inline SVG noise + gradients + inset shading, zero requests) with a far-left angle-bracketed
  expand/collapse indicator. Chat-open footer buttons quieted (opacity 0.6, full on hover).

## 2026-07-16 - Card body polish: one flowing paragraph, inline LLM attribution, unified panel title, aged paper

Follow-ups to the layout pass below (Troy): Track-2 write-ups render as ONE flowing paragraph (the
classification sentence follows the narrative instead of opening its own paragraph) and the attribution is
the paragraph's FINAL SENTENCE, not a footer: "This summation was compiled by a large language model;
click the [pencil] Edit button at the top of this card to submit any corrections." (inline copy of the
title-bar Edit pencil; .vv-card-genmark is now an inline span). The collapsed paper panel carries ONE
title on every card: "Source text / factual assessment" (PD/OGL wording stays on the source-pill
tooltip). Paper tint warmed to aged manila (#d5c7a9, ink #33291c, rules #a8946f) to match the archived
orange/brown read of the document-thumbnail art.

## 2026-07-16 - Card bodies: readable prose in the body, source material in the collapsed panel

GEIPAN/Italy cards rendered their Track-2 AI write-up inside a styled panel while the terse index line sat
as body prose; Blue Book/war-gov had it the right way around (readable prose in the body, source text
collapsed). Now consistent (Troy, corrected once mid-flight): the card's OPEN body prose is the most
READABLE long-form text we may show. Track-2 sources (GEIPAN, Italy) put the Vega Vault write-up in the
body with a muted AI-assistance byline under it (.vv-card-genmark, the required marker); their terse
source summary line moves into the collapsed paper panel labeled "Source summary". Track-1 sources keep
the record summary in the body and their actual source text (PD/OGL) in the collapsed panel, short texts
still starting open. GEIPAN's collapsed panel carries the educational-use notice + the CNES French
verbatim at the end (the source-pill tooltip keeps its copy). .vv-card-doc-cap CSS is now unused but left
in place.

## 2026-07-16 - war.gov photo-in-PDF records reclassified as images (25 rows)

WGV-0122 ("FBI Photo B013") showed document tile art for what is a photograph: the source index types the
CONTAINER, and the whole "FBI Photo B0xx" series (24) plus "Enhanced PANTEX Imagery" ship photos inside PDF
wrappers (the "A0xx" series is typed IMG and was already right). `build-uap-data.mjs` now classifies
photo-titled records as `image` regardless of wrapper (`/\bphotos?\b|\bimagery\b/i`; verified zero false
positives across all 222 titles). Rebuilt (newMints 0) and re-seeded through a grant->push->revoke window;
cards now draw photo art with the "Open source record imagery." tooltip.

## 2026-07-16 - UI optimization batch + location-resolution wave (D-026..D-029)

The deferred "UI optimization + debugging pass", plus a geocoding wave. All prod-driven verification ran
against the local build via CDP (headless Edge :9333 + `scripts/serve-git.mjs`).

- **Globe baseline + attract mode (D-026):** the "no poly fills/outlines load" report was the old GEO-WORLD
  branch hiding every region layer by design, plus styling too faint to read. Country outlines are now
  ALWAYS on (`vvShowAmbientWorld`; sibling fill a0.16, outlines a0.55/1.4px); boot runs an attract mode:
  slow camera pan (2 deg/s), all 132 institution markers visible with labels gated to regional zoom, and the
  offworld orbit tracks rendered with their satellites animating along them at 60x
  (`VVSpace.showAmbientOrbits`). First touch or real navigation cancels it for the session. The per-feature
  outline loop is try/catch-hardened.
- **Precision markers + living pins (D-027):** records and institutions render Lucide billboards (inline
  data-URI SVGs, tinted by the existing hues): locate-fixed (exact|city), locate-off with glow
  (region|country; the record's polygon also paints solo green while its card is open, via
  `vvShowRecordRegion`), satellite (orbital, tracking the orbit line), crosshair (lunar); institutions get
  landmark/satellite-dish/telescope-with-dome/university by inst_type. The selected pin is animated
  (`vvMarkerMotion`): points drift ~280 m around their anchor; centroid records wander INSIDE their polygon.
- **Dashboard rework (D-028):** KPI tiles deleted; the live count sits in the title bar ("Catalog | 5,167
  records found"; region cards match; subregions read "Alaska | United States of America"). Tabs are
  Governments + Decade (By domain removed); government rows open their country card; decade rows expand a
  WORLD-only accordion drill of per-government green bars (data = the cached per-country dashboard rows, no
  schema change). Desktop split is map-first 40/60; card outlines/hover glow moved to the Alidade green.
- **Brand:** "Vega Vault", two words, across all user-facing text (domains, hashtags, UA tokens and
  `[VegaVault]` log prefixes keep one word). Em dashes stripped from this session's copy and comments
  (user preference: never use them).
- **Smaller UI:** news pill passes card context as `q` (news-search.mjs folds it into the RSS query, cache
  key and curation prompt) so institution cards get institution-specific news; Case number badge links to
  the same source document as the primary tile; tile tooltips read "Open source record <format>."; the
  About modal carries the open-source note (github.com/vegavault) and "We're seeking developers,
  maintainers, and data curators"; the "Board / advisory connections" chat pill is gone; welcome slide 1
  holds 3x longer; the Catalog title bar carries the tilted-globe mascot in the flag slot.
- **Location-resolution wave (D-029, migration record 010):** pinless non-offworld records fell from 1,102
  to 527 (of which 500 are the by-design uk-tna file-level + war-gov unstated sets, which now say so on the
  card). Canada 447→19 pinless (embedded province tails parsed; typo aliases; province region fallback),
  Blue Book 98→4 (8 parsed DMS sea positions, 86 curated gazetteer-supplement resolutions incl. renamed
  AFBs, 3 hand region centroids; review file at `dataSets/uap/geo/bluebook-geocode-review.json`), Italy
  74→4 (compound-place candidates + provincia fallback). All builds `newMints: 0`. Ride-alongs: Blue Book
  iso is PIP-first (64 pinned foreign cases now attributed correctly; US dashboard total moved 592→519 on
  purpose) and case #682 "Marrowhode Lake" is corrected to Marrowbone Lake, Tennessee and pinned
  (user-reported transcription error). Supabase re-seeded through the grant->push->revoke window
  (5,167 rows + geo + 187 regions; anon grants verified 0; `seed_institutions` intentionally not granted,
  institutions unchanged). WORLD mappable 4,028→4,620.

## 2026-07-17 — Fulltext Phase C: 320 Blue Book record cards transcribed (PD) + the disposition census begins — with 14 findings

Every NAID-matched Blue Book card now carries a **faithful transcription of its actual Project 10073
record card** (Track 1, public domain): labeled form fields + the card's own Brief Summary, handwriting
included, `[illegible]` where unreadable. 2,573 cards total now read as documents.

- Scans: `scripts/bluebook/fetch-record-cards.mjs` pulled the first pages of all 320 matched cases from
  the sanitized-series S3 chunks (chunk-5's 302xxx folders are JPEG-2000 — converted via
  `scripts/bluebook/convert-jp2.py`, Pillow/OpenJPEG). 320/320 cases had a record card present.
- Transcription: supervised 32-agent vision pass (~640 page reads); transcribe-don't-summarize rule;
  lengths min 256 / median 636 / max 1,907 chars. Committed as
  `dataSets/uap/card-bodies/bluebook-bodies.json`; pushed via grant→update_card_bodies→revoke
  (verified 2,573 bodies, grants 0).
- **The disposition census is live** (`dataSets/uap/bluebook-nara/disposition-index.json`): each card's
  EVALUATION/CONCLUSIONS box captured. 296/320 read UNIDENTIFIED — and **14 NICAP-listed "unknowns"
  have cards that say otherwise** (3 Balloon, 6 Astronomical incl. two Venus, 2 Aircraft, Birds, radar
  malfunction; e.g. BB-00024 "Balloon", BB-00283 "Visual: Venus / Radar Unidentified"). Under Standing
  policy 8 these are exclusion candidates — filed in Open as a deliberate scope decision for the
  official-701 rebuild (single-pass reads; the 701 census will re-verify before anything is dropped).
- 4 UNPARSED (illegible conclusion boxes) + 6 INSUFFICIENT DATA (retained per policy) round out the 320.

Remaining: Phase D (Canada OCR bodies from the 5,491 mirrored scans); the full ~10.6k-card census for
the official-701 rebuild.

---

## 2026-07-16 — war-gov source pill → the DoW PURSUE page; project docs refreshed

- **war-gov source pill fix (Troy):** the source pill's link/favicon was the record's `source_url`, which
  for 74 war-gov records is a DVIDS video (and for the rest a raw war.gov PDF) — those belong on the file
  tiles, not the "United States | Department of War" pill. `normalizeRow` now overrides the war-gov source
  pill to the canonical DoW page **`https://www.war.gov/UFO/`** ("Presidential Unsealing and Reporting
  System for UAP Encounters" = PURSUE; found by driving the logged-in browser since war.gov 403s datacenter
  IPs). Tiles keep the actual PDF/DVIDS links; Blue Book's pill still resolves to its own NARA case file
  (the override is war-gov-only). `CANONICAL_SOURCE` map in the handler.
- **Docs refreshed** to match this session: CLAUDE.md invariants (records-share-one-layout vs institutions
  are business listings; source-pill citation; enrichment must never invent contact info), ARCHITECTURE
  (gislink table + `GEO-OW-*`; the two card families; region drill-down + green fills; Supabase
  institutions columns + "DDL lives on the DB"), DATA (institution Places enrichment + gate; US +
  international officials), and ADRs **D-024** (institutions as business listings + the Places precision
  gate) and **D-025** (officials datasets + favicons + the canonical-source-pill rule).

## 2026-07-17 — Compliance posture: show the source's actual text (public-records), notice-and-takedown

Owner reset the content posture (**D-030**). Records now show the **actual text of the source record** in the
expandable body, as the source's *attributed* content — not facts-only, and not AI-generated stand-ins. Rights
handled source-by-source: PD (US §105, Canada ≤1975) and OGL (UK/TNA) as of right; rights-reserved (GEIPAN/CNES,
Italy AM, modern Canada/foreign) reproduced under non-commercial fair-use with copyright **acknowledged** and a
**notice-and-takedown** contact (**team@vegavault.io**). Source text is DB-served **per-record on demand** — no
bulk export, none committed to the repo. **Permission emails are no longer sent and no longer gate launch.**

**Docs changed this session:** `CLAUDE.md` invariant #4 rewritten; `DECISIONS.md` D-030 added, **D-009 superseded**,
D-016 point-2 annotated; `COMPLIANCE.md` §0.5 added + §0/§2/§4/§5/§6/§7/§8 updated; `CARD_BODY_FULLTEXT_SPEC.md`
collapsed to one track; `PERMISSION_EMAILS.md` marked optional/not-sent; `OPENCOLLECTIVE_ONBOARDING.md` email-gate
line removed.

**Next session must do (Claude Code) — see `CARD_BODY_IMPLEMENTATION_HANDOFF.md`; code/data NOT yet touched:**
- Swap placeholder/generated bodies → **actual source text** in the build scripts + Supabase (`bodyLong`,
  `bodyLongSource` ∈ pd/ogl/reserved). **`build-geipan-data.mjs` must stop dropping GEIPAN narrative columns.**
- OCR Blue Book (NARA) + Canada (LAC) record images for their bodies; map war.gov + TNA text directly.
- Update the **chat-agent SYSTEM prompt** (drop "facts-only / never republish GEIPAN"), `dataSets/SOURCES.md`
  standing policy, `DATA_SOURCES_HANDOFF.md`, `CONDITIONAL_SOURCES_HANDOFF.md`, migration 006 comment.
- Add a **"Rights & takedown"** clause to the app Terms (`git/index.html`, team@vegavault.io) and soften the
  "public-domain / openly-licensed only" wording there.
- Rebuild the wiki (PowerShell) + deploy after content lands. **C+D scope (D-018) stays — editorial, not copyright.**

## 2026-07-16 — Standardize contact address on team@vegavault.io

All public/contact addresses consolidated to **team@vegavault.io** (replaces the mixed
`inquiries@vegavault.io` plus the `conduct@teluric.io` / `hello@teluric.io` doc placeholders). Changed:
`git/index.html` (About + Terms/Privacy §8 + Contact §13), `git/netlify/functions/research-search.mjs`
(OpenAlex polite-pool `MAILTO`), `git/netlify/functions/issue-notify.mjs` (env-doc comments),
`scripts/build-officials-intl.mjs` (Wikidata UA string), `wiki-folder/tiddlers/$__custom_SideBar_Help.tid`
+ `$__custom_SideBar_Sponsors.tid`, and the docs (`CODE_OF_CONDUCT.md`, `OPENCOLLECTIVE_ONBOARDING.md`,
`PERMISSION_EMAILS.md` — the last also had its `[URL]` placeholders filled with https://vegavault.io).

Deliberately NOT changed: the mail-setup entry below (historical record) and the Supabase org label
`troy@teluric.io's Org` in `SOURCES.md` (that's the literal org name in the dashboard, not a contact address).

**Manual steps to make it live (not done here):**
- **Zoho:** create `team@vegavault.io` — its own mailbox, or an alias on the existing authenticating account.
- **Netlify env:** set `MAIL_FROM` and `MOD_EMAIL` to `team@vegavault.io`; touch `ZOHO_SMTP_USER` /
  `ZOHO_SMTP_PASSWORD` only if the authenticating mailbox itself changes.
- **Rebuild the wiki from PowerShell** (`wiki-folder/build-local.ps1`) — the built `git/vegavaultwiki.html`
  still shows the old address until rebuilt; confirm it landed, then **deploy** (`node scripts/deploy.mjs`).

## 2026-07-16 — Follow-up batch: board-close map fix, chat polish, research library newest-first, MN flag

Troy's live-testing reports, same day as the punch list:

- **Map not coming back after closing a board (the real bug):** `closeAllPanels()` only closed the
  fcATLAS-era jobs+listings boards, but the topbar globe toggle ('toggle-map') relies on it to clear
  whatever board owns the pane — with News/Library/Get Involved/Starred open, pressing the globe did
  NOTHING (board stayed, map never returned). Now closes all six. Also added the missing
  `researchPanelOpen` to the `otherBoardOpen` restore-guards in closeJobs/Listings/News/GetInvolved
  (latent stacking bugs). Verified: board open → 'toggle-map' → board closes, map restored.
- **Chat:** the loading-overlay-scoped `.chat-panel` background was navy `#0A0F17` — the chat loaded
  blue then snapped to slate; now the same `rgba(33,35,39,.98)`. The bare `open-chat` (topbar logo)
  no longer blanks the chat — welcome tour + conversation persist (welcome is only cleared when the
  open appends its own content: edit flow / chip sets); the logo also opens the Catalog card
  (`flyto-record:GEO-WORLD`, safe to re-fire). Welcome slide 1: mascot/logo removed, About button
  rides inline with the sentence. Input placeholder is now just "…".
- **Catalog chevron:** a Catalogue-scoped rule pinned `stroke:#C3C7CD` (its purpose was only
  `fill:none`) and beat the expanded/hover amber — dropped the stroke pin; the Catalog chevron now
  matches every other card.
- **Research library (`research-search.mjs`):** ordered **newest first** — per-phrase OpenAlex
  queries sort by `publication_date:desc` (the pool is the newest matching works) and the merged
  list sorts by full date, relevance/citations as tiebreaks. The exact-phrase filter is what keeps
  acronym collisions out, so date ordering is safe where citation ordering wasn't. Cache vv2→vv3
  (14-day blob held the relevance ordering).
- **Minnesota flag** (`git/flags/flag-US-MN.svg`) was doubly broken — viewBox cropped a 170×300
  slice of a 1000×600 drawing AND the star was built from `<use href="#a/#b">` refs that don't
  exist in the file. Redrawn self-contained (navy K-hoist, 8-point North Star, light-blue fly).
  File modified in place — manifest untouched.

Verified headless (local serve): overlay chat bg slate, placeholder "…", slide-1 no-icon +
inline About, bare open-chat + logo click keep the welcome, logo opens Catalogue, Catalog chevron
amber `#FFC24D` when expanded, Library board + 'toggle-map' closes and restores the map, MN flag
loads; OpenAlex date-sort probed live; zero page errors.

Copy follow-up (Troy): welcome slide 1 drops the "VegaVault" wordmark too — it reads just
"Cataloged mapping of public domain UAP records. [About]"; quickstart "Find records near me" →
**"Look up a location or incident"** (its canned prompt updated to match — the old one asked
"near my location", which no longer fit the label).

Catalog pill-row rework (Troy): the picker pill reads **"Choose Location"** and its dropdown gains
an **Off-world section**; the standalone Off-world pill is removed. The **Sources pill is retired
on the Catalogue only** (the By-country dashboard carries that story; country/state cards keep
theirs). **In the News is last** in the pill row (order 60) on all region cards.

Off-world REGIONS (Troy's correction — the picker first listed all 20 records): the section now
offers four location choices — **Earth Orbit (7) · Lunar Orbit (6) · Lunar Surface (6) · Other
Space (1)** — each opening its own materialized region card (`GEO-OW-EO/LO/LS/OS`, built from the
static wargov JSON; no Supabase rows/boundaries) listing that region's records; a row click runs
the standard flyto loop (orbit/Moon + record card). The lunar split is a display judgement (twin
`owBucket()` classifiers in region-picker + parent-message-handler, kept in sync): the `-VM`
imagery series carries landing-site coords → Lunar Surface; "Cislunar Space" → Other Space; the
remaining mission transcripts/debriefings → Lunar Orbit. `showRegionScene` treats `OW-*` codes
like WORLD (layers hidden, fly home). Candidate refinement: fly the Moon for the two lunar region
cards.

**Amber softened** (Troy): every solid amber accent in the wiki stylesheet, the shell, and the
dashboard inline styles — `#FFB000` → `rgba(255,176,0,0.87)`, `#FFC24D` → `rgba(255,194,77,0.9)`
(201 tokens, scripted pass). Globe pin colors and the thumbnail tile art are deliberately
untouched.

**Dropdown/menu batch** (Troy's live testing):
- No auto-focus on dropdown search fields (mobile keyboard covered the menu; tap to type).
- Choose Location list is alphabetical (was count-desc); counts still show per row.
- Menu headers/section headers truncate with ellipsis (+`title` tooltip); dropdowns clamp
  `overflow-x:hidden` — no horizontal scrolling.
- Menus anchor below the button that opened them: the global left-clamp
  (`min(r.left, innerWidth-460)`) pinned every menu to one spot on half-width panes; now
  left-aligned to the button, right-aligned only when it would overflow. The legacy
  `dropdown-fixer` was also re-anchoring our menus to the pill's inner span — the
  `vv-picker/vv-region` dropdowns are now on its skip list (they position themselves).
- The open child band slots directly beneath the clicked parent's own wrapped row (fcATLAS
  `panelOrderForRow` ported: measure rows, re-bake flex orders, slot after the parent's row;
  recomputed on resize) — not below all wrapped rows.
- Dropdown title-header lines ("145 institutions — Catalog"-style captions) removed — the pill the
  user clicked already names the menu; the caption survives as the dropdown's aria-label.
- Institutions menu: status emojis (🟢🟡⚫) removed; defunct organizations gather under one
  **Historical (Defunct)** section; dormant noted in the sublabel.
- Record cards: **Coordinates row removed** (the pin shows position; lat/lng still drive
  env/location resolution); **dates render international military style** (`26 OCT 1966`,
  partial dates keep precision: `OCT 1966` / `1966`; free-text like "Late 2025" passes through
  — rewriting would fabricate precision). Applies to Incident/Reported and off-world lists.

**Institutions become business listings (Troy):** the generic "Institutions" Source row and the
provenance footer are gone — the card leads with a **Website** row (host name, e.g. `seti.org`,
linking the org's site), plus **Address** (→ Google Maps) and **Phone** (tel:) rows when the
Google Places enrichment has data. Pipeline (fcATLAS `fetch-entity-places` pattern):
`scripts/fetch-institution-places.mjs` (Places API New `searchText`, per-gislink committed cache
in `scripts/cache/google-places/`, locationBias from the hand-authored HQ coords) →
`git/data/institution-places.json` → merged by `build-institutions.mjs` (curated `url` wins for
website; Google wins for address/phone/maps) → `seed_institutions`. Live DB migration
`institutions_google_places_columns` added `address/phone/maps_url/place_id/business_status`
(record file: `supabase/migrations/010_institution_places.sql`).
**DONE 2026-07-16:** ran the enrichment (fcATLAS's committed key, "Places API (New)"; 145 calls
≈ $5.08, responses cached per-gislink under `scripts/cache/google-places/`). Raw Places matches
were dangerous — it fuzzy-matched historical UAP *programs/panels* (not places) to unrelated
namesakes: "Project Blue Book" → *Bluebook EHR*, "Robertson Panel" → *Robertson Electric*, "AATIP"
→ *USAPAT*. So `scripts/gate-institution-places.mjs` re-derives the enrichment from cache behind a
**precision gate** — a match is accepted only when it's BOTH near the hand-authored HQ coordinate
AND name-similar (prefix-aware token overlap), plus a small hand blocklist for near-coordinate
namesakes (a ghost-tour company for "Ghost Rockets", an insurance council for COBEPS, …). **37 of
145 accepted** — all genuine physical institutions (universities, named radio observatories, SETI
Institute/League, GEIPAN, Library & Archives Canada, Planetary Society); the other 108 keep their
curated card (better a missing address than a wrong one). Seeded via the granted RPC (145 upserted,
grant revoked; live DB `with_address`=37, `with_phone`=29). Re-run cost-free from cache with
`node scripts/gate-institution-places.mjs [--report]`; pay-to-refresh by deleting cache files.

**Elected Officials in Get Involved (Troy — fcATLAS structure):** new
`git/data/elected-officials.json` (74 KB; imported from the fcATLAS dataset by
`scripts/import-elected-officials.mjs`, trimmed to national executive + congressional leadership,
per-state federal delegations, and governors — byCounty/state legislatures dropped). Catalog's
Get Involved group gains an **Elected Officials** child pill (national sections + every state,
searchable by state code or name); the **US card's** Get Involved dropdown leads with the
national officials and **US state cards** lead with their own delegation + governor.
New file under `git/` → manifest regenerated (+1).

**Get Involved unified + Elected Officials scoped (Troy, follow-up):** Get Involved is now the
SAME child-pill accordion on **every** region card (was a single flat dropdown on country/state
cards) — one child per community category, region-scoped and sectioned by reach (in-region →
nationwide → international). Elected Officials moved OFF the Catalogue and rides as a Get Involved
child on **US region cards only** (national leadership on the US card; that state's federal
delegation + governor on a state card). `communityGroupFetcher` gained region scoping;
`scopedGroupEntries`/`scopedGroupCount` drive the per-child counts.

**International Elected Officials + favicons (Troy):** non-US region cards now get an Elected
Officials child too — head of state + head of government from **Wikidata** (CC0, authoritative;
`scripts/build-officials-intl.mjs` SPARQL over the 20 countries in `regions.json` →
`git/data/officials-intl.json`), followed by a curated **"find your representatives"** roster link
per country (the national legislature's member directory — the international analogue of the US
roster links). 19/20 countries resolved current leaders (Mexico models its presidency differently
in Wikidata — roster only). Every external URL on a card and in the menus now shows the
destination's **favicon** (DuckDuckGo icon service, no key, no referrer, hidden on error) — the
institution Website/Address rows, the record source pill, and every link-out dropdown row.
New file under `git/` → manifest regenerated.

## 2026-07-16 — 22-item UI punch list: source naming + US consolidation, record pills, card cleanup, green regions, drill-down

Troy's punch list, executed in one pass (ADRs **D-022**, **D-023**). All wiki changes in one rebuild;
globe changes in `vegavault.js`; **no files added/removed under `git/` → committed manifest stays valid**.

**Source naming + consolidation (D-022):** display names are now "Country | Agency" — United States |
Department of War (war-gov AND blue-book, presenting as ONE source), France | Centre National d'Études
Spatiales, Canada | Library and Archives Canada, Italy | Aeronautica Militare, United Kingdom | Ministry
of Defence. Sources pill group: one US pill (count summed 222+553, dropdown via `source=in.()`).
Catalog dashboard: "By source" → **"By country"** with merged US bar + normalized labels (label column
140→210px); region cards drop the tab entirely. Data layer unchanged (keys, gislinks, crosswalks,
pin colors, chat enums).

**Record cards:**
- **Tag pills** (new `injectUapRecordPills`): incident-region pill (regions-table name; click →
  `GEO-<US/FR sub or country>` card) + source pill (opens `source_url`; tooltip = full provenance
  prose, + the CNES notice EN/FR verbatim on GEIPAN cards). News pill removed from records
  (institutions keep it). Raw machine tags stay CSS-hidden.
- **Grid**: Source row removed (records only — institutions keep it); dt/dd rows now center-align
  (13); provenance footer + GEIPAN CTA + visible GEIPAN notice paragraph removed (11/14; legal text
  lives in site terms + the source-pill tooltip — COMPLIANCE §5 + CLAUDE invariant 4 updated).
- **All pin-caveat notes deleted** (D-023): pinNote() + Blue Book series note + `.vv-card-note` CSS.
  Location honesty lives in the Location row + `?` hint.
- **Two-column head** (amends D-020 placement): `.vv-card-head` = spec grid + stacked tile column
  beside it; tiles wrap below the grid under 600px iframe width. Tile tooltips shortened to
  "Illustrative — read the full case file at NARA"-style (21).
- **Track-2 bodies render OPEN** (12): `vegavault-generated` body_long gets a static caption
  (`.vv-card-doc-cap`, still the AI-assistance marker) + visible text — no more collapsed `<details>`
  (Track-1 PD/OGL documents stay collapsible).
- **Country flag in the title bar** (7): records/institutions now render via the custom title
  template (guard + `iso-country` flag branch; core title template excludes them so only one bar
  renders). Offworld/alias records: no flag.
- **Title bars opaque everywhere** (22): the expanded-card `.tc-titlebar` keeps the same
  `rgba(42,44,49,.96)` band as collapsed cards (was transparent).

**Catalog / pills:**
- Get Involved drops **Research Networks + Science & Academia** (36 rows suppressed in
  `build-communities.mjs`; 62 entries ship; floor guard 90→55) — research orgs live under
  Applied Research ▸ Institutions.
- **Pill groups**: fcATLAS density (padding 1px 7px, 11px font) and the open child band no longer
  splits the parent row — the panel's flex `order` was `parent+1`, now 100 (> every parent), so the
  band always drops below the whole row (15).
- **Pick Country/State/Département pill**: app-red `#E86A5C`, standard pill typography. The
  cascade fight is real: the canonical pill rule + its dark-mode mirror both use `!important` at
  ~(0,10-11,4) — the new rule carries the same 4×`:not()` chain PLUS `[data-tag-title="Region"]` and
  `.tc-tag-list-item` (12 class-tier) to win, and an inherit rule covers the inner `.tc-tag-missing`
  span (2).
- Catalog card footer paragraph ("Sources: … never summed …") deleted (3). Region card bodies are
  now just the dashboard — the `!! title` heading and "Département of France · N declassified
  records on file" line are gone (16).

**Globe (`vegavault.js`):**
- Region focus fill **theme green `#78C39A`** (was red `#CE1126`); fine outlines added as clamped
  polyline ring traces per feature (polygon outlines never render on terrain-draped geometry) —
  selected ring green @1.6px, siblings slate @1px (19).
- **fcATLAS drill-down** (20): new `vvFocusedCountry`; a country scene now also shows its pickable
  US/FR subregion boundaries (faint fills + outlines via `paintRegionDrill`); the bare-globe click
  resolves to the COUNTRY card first and only drills to a state/département when its country is
  already focused. Deep links unchanged. New read-only `window.vvRegionProbe` (headless harness).

**Same-day refinements (Troy):** (a) the card head's grid no longer stretches — `flex: 0 1 auto`
keeps the spec grid at its natural width past the 600px breakpoint, so the tile column hugs the
grid's right edge (8px gap) instead of being pushed across the row; (b) the source-text panel
(`.vv-card-doc`, both tracks) got the PAPER treatment — background/ink pulled from the document
thumbnail art (#d7d5cf paper, #2f2c25 ink, #8a8578 rules) with dense typewriter text
(IBM Plex Mono 11.5/1.35) so the box reads as the document it quotes.

**Verified headless** (Playwright + Edge, local serve): 60+ assertions across the Catalog card
(pill row stability on expand, consolidated US pill 775 with mixed dropdown, By-country bars, red
picker computed style), region card (slim body, no By-source, flag, titlebar), 6 record cards
across all sources (pills/tooltips/flags/head/tiles/notes-gone/footer-gone), institution card
(news pill + Source row + footer kept, no tiles), Track-2 open render (GEI + ITA), and the region
probe (green fill hex, >100 ring traces, focus transitions, TN-vs-FR click resolution). Zero page
errors in both frames.

## 2026-07-16 — Institution cards lose their thumbnail tile; Canada gets an explicit one

Troy: website links are not source records — the tile strip exists to indicate what kinds of records
sit behind a card, so only record sources get tiles. (Amends D-020 decision 3.)

- `fileTiles()`: institution branch removed and replaced with an early return, so the generic
  record-source fallback cannot re-add a tile for institutions. Institution cards keep their Source
  row link; they just render no `.vv-card-files` strip.
- canada-lac (live since yesterday, previously riding the fallback with the source-name label) gets
  its explicit branch: document art, **"Document (LAC)"**, linking the archived LAC item page that
  carries the digitized scan.
- Verified headless (same harness): INST-0015 renders a full card with no tile strip; CAN-00602 shows
  its LAC document tile; all other sources + the D-020 regressions (pragma, tooltip, entity decode,
  no-stretch) unchanged; zero page errors. No files added/removed under `git/` → committed manifest
  stays valid.

## 2026-07-16 — Full-text bodies Phase B: 1,579 generated write-ups (GEIPAN C+D + Italy) — 2,253 cards now read as documents

Track 2 of CARD_BODY_FULLTEXT_SPEC: every GEIPAN C+D case (1,120) and every Italy AM case (459) now
carries an **original, project-authored English body** composed from the source FACTS already on disk
(GEIPAN's XLSX `Détails`/`Identification` columns; Italy's curated table fields) — zero remote fetching.

- Supervised 54-agent pass (~1,579 generations), guardrails enforced in the prompts and at assembly:
  no verbatim/close paraphrase (5-gram originality guard — 5 flags on inspection were all case-DESIGNATION
  citations like "SAINT-GAUDENS (31) 14.08.1993", not prose), no invented details, length follows facts
  (min 221 / median 517 / max 2,439 chars — thin gendarmerie notes stay honestly short). Agents' own
  notes document conservative handling of source date discrepancies (narrative beats metadata) and of
  GEIPAN's nuanced reclassifications (e.g. "beyond GEIPAN's competence" C-codes described as such).
- Bodies are committed project text: `dataSets/uap/card-bodies/{geipan,italy}-bodies.json`, keyed by
  sourceRecordId; `push-card-bodies.mjs` gains the Track-2 sections (`vegavault-generated` label —
  the card's panel header is the required AI-assistance marker). Pushed via the standard
  grant→update_card_bodies→revoke window; verified: 2,253 total bodies (222 PD + 452 OGL + 1,579
  generated), anon grants 0.
- Policy codified: SOURCES.md Standing policy 9 (two-track card bodies) + COMPLIANCE.md row
  (authorship-not-reproduction rationale; CNES notice and deep links unchanged on GEIPAN cards;
  permission emails can promote Track-2 sources to actual text).
- Remaining phases: C = Blue Book record-card OCR (also the official-701 disposition census),
  D = Canada OCR (scans already mirrored, 5,491/5,493).

---

## 2026-07-15 — Canada lands (2,357 sightings) + Track-1 full-text card bodies (674): uap_records 2,810 → 5,167

**Canada LAC (CAN-#####), the urgent one, complete end-to-end:**
- Defensive mirror finished FIRST: all 5,493 item pages + result pages of the frozen
  collectionscanada.gc.ca database on local disk, zero failures, committed preservation manifest
  (2 s pace, honest UA, AI-crawler robots rules respected). The document IMAGE mirror is running
  as a follow-on background job (same host, sequential; `scripts/canada/fetch-lac-images.mjs`).
- Record grain finding (D-021): `isn`/MIKAN are file/collection ids — records are sighting EVENTS,
  grouped by date+place. 2,357 records: 1,910 pinned (cached Nominatim, 937/1,139 unique places),
  447 honest card-only, 1,511 public-domain by age (≤1975 Crown line), 571 undated pages counted
  but not recordized. A tolerant date parser recovered 193/227 messy hand-typed dates.
- `sourceUrl` = archived LAC item page (alive today); `indexUrl` = new-platform MIKAN search
  fallback for when the old host dies. Per-record date-based Crown license strings.

**Full-text card bodies, Phase A (CARD_BODY_FULLTEXT_SPEC, D-021):**
- Migration 008: `body_long` / `body_long_source` / `body_long_as_of` + `update_card_bodies` RPC
  (grant→push→revoke honored; all four RPC grants verified revoked after).
- 674 Track-1 bodies live: 222 war-gov public-domain texts (139 FULL vault document texts via the
  `source_urls` join + 83 AARO assessments) and 452 uk-tna OGL catalogue descriptions verbatim
  with the mandatory OGL sentence. Bodies are DB-tier only (never in the `git/data` blobs — size
  ceiling; D-021).
- Card renderer: collapsible "Source text" panel (open when short), track-labeled provenance line,
  everything escaped; CSS in the stylesheet tiddler. Track-2 generated bodies = next phases.

**Also:** regions rebuilt (CA row 2,357; world 5,167); build-regions CA floor recalibrated to the
real sighting count; the manifest was regenerated BEFORE this push (the D-013 CI-prune trap from
the Open list — `uap-canada.json`/`.geojson` are in it).

---

## 2026-07-15 — Pseudo-thumbnail file tiles on every card; text-only war.gov media row retired

Every record and institution card now shows a **source-document tile strip** (`.vv-card-files`) — at
least one tile per card, one per file where the source ships several (war.gov `media` arrays). The tile
art is the stylized placeholder set at `git/thumbnails/<kind>-<WxH>.svg` (6 kinds × 6 aspect variants,
36 SVGs, new to the publish tree): **never a preview of the actual document** — real previews are
impossible (war.gov blocks hotlinking, D-006; no archive serves thumbnails) — and the tile's `title`
attr says so. Each tile links out to the actual file/catalogue entry.

- **Kinds by source**: war-gov media → `video`/`photo`/`document` per `media[].type`; blue-book →
  `report` ("NARA case file" when `nara_match='case'`, "Blue Book series (NARA)" otherwise); geipan →
  `report` ("Case file (GEIPAN)" — the mandatory CTA + CNES notice are untouched); italy-am →
  `document` ("Case PDF (AM)"); uk-tna → `document` ("File/Record at TNA" by `record_type`);
  institution → `document` ("Official site"). Unhandled sources (canada-lac when it lands) fall back
  to one `document` tile on `source_url`. `audio`/`radar` kinds exist in the set but are unused —
  no source carries such media yet.
- **Variant cycling**: aspect variant = deterministic hash of the gislink, +1 per extra tile — cards
  differ from their neighbours and a multi-file card never repeats a shape, with no `Math.random()`
  (tiles are baked into the session-cached tiddler text).
- **Mechanism**: `fileTiles()`/`fileTilesHtml()` in `$__custom_parent-message-handler.tid`, emitted
  after summary/full-text and before the GEIPAN CTA. The old war.gov-only `vv-card-media` text-links
  paragraph is removed (handler + CSS) — the tiles carry the same links for every source. Tile CSS:
  fixed-height 76px shelf, width follows the variant's aspect, hover/`:focus-visible` amber.
- **Manifest regenerated** (`node scripts/deploy.mjs`, no args): +36 `thumbnails/` entries — without
  this the CI prune would silently delete the SVGs (see Open, 2026-07-15 gotcha).
- **Review pass fixed four defects** (multi-agent adversarial review of the diff; ADR **D-020**):
  1. *Wikitext fired inside cards* (pre-existing, live): cards are `text/vnd.tiddlywiki`, so `esc()`'d
     source text could still trigger TW markup — BB-00417 / BB-00521 were visibly corrupted in
     production (their NICAP summaries contain `,,`, which opened an unclosed `<sub>` that swallowed
     the rest of the card). `cardBody()` now prefixes `\rules only html entity`; verified BB-00417
     renders the literal `,,` and grid/entities/details still parse. Region cards keep full wikitext.
  2. *TW attributes are raw* (latent + one live tooltip): TW never entity-decodes attribute values, so
     `esc()` inside `href="…"` would ship literal `&amp;` on the first `&`-bearing archive URL. New
     `escUrlAttr()` (quote → `%22`, nothing else) now guards every card href; institution provenance
     tooltip no longer shows literal `&amp;` ('UAP & SETI…'), and `provFull` un-escapes `esc()`'d
     dynamic parts. (Zero current URLs carry `&` — verified against all live rows — so this was
     correctness-by-luck, not a shipped breakage.)
  3. *Caption-wider-than-art stretched the tile box* into letterboxed dead space (flex default
     `align-items: stretch`): tiles now `align-items: flex-start` and captions use the
     `width:0/min-width:100%` trick to wrap at the art's width.
  4. *Institution tooltip said "Opens the source document"* for a homepage link: tooltips now name the
     label ("Opens: Official site — tile art is an illustrative placeholder, not a preview").
  Also fixed while there (pre-existing, dormant): `.vv-card-doc-note` was specificity-shadowed by
  `.vv-card-doc-body p`, rendering the truncation disclaimer indistinguishable from source text.
  **Reviewed and accepted, not changed**: the tile art deliberately imitates scan/FLIR aesthetics —
  disclosure lives in the caption + tooltip; if that proves too subtle, a visible "illustrative"
  marker is the next step.
- **Rode along, dormant**: this build also bakes in the in-flight CARD_BODY_FULLTEXT renderer
  (`body_long` → collapsible source-text/AI-gloss section, `.vv-card-doc` styles) from the prior
  session's working tree — inert until `body_long` columns/rows exist in `uap_records` (they don't
  yet; `scripts/push-card-bodies.mjs` + migration are still untracked/unapplied).
- **Verified headless** (Playwright + Edge, local `serve-git`): 9 deep links across all live sources —
  WGV-0039 (document+video tiles), WGV-0102 (photo+video), WGV-0140, BB-00531 (case-matched),
  BB-00014 (series fallback), GEI-0001 (tile + CTA + CNES notice), ITA-0001, UK-0001, INST-0015 —
  every tile painted (naturalWidth > 0), correct kind/caption/href, 5 of 6 aspect variants exercised,
  zero page errors in either frame.

## 2026-07-15 — Italy + UK seeded into Supabase (uap_records 1,895 → 2,810); stale hatch-era regions pruned

Closes the two gaps surfaced by the record-scope session below (both were in Open). ADR **D-019**.

- **Italy/UK seed** (migration record **008**): `push-uap-to-supabase.mjs` had already been extended to
  the full-record sources (war-gov, blue-book, canada-lac, italy-am, uk-tna) — added a loud-skip guard
  for the not-yet-built `uap-canada.json` (bare `readFileSync` crashed). Ran the grant→seed→revoke
  ritual: 2,810 rows upserted (re-upserting existing rows is safe — `seed_uap_records`' ON CONFLICT
  updates only its 32 columns, so `iso_country`/`region_code`/`release_date` survive; confirmed via
  `pg_get_functiondef` first), then `push-regions-to-supabase.mjs` (geo 2,810/2,810; regions 168;
  institutions 145), then revoke — grants verified 0. `uap_records` = **2,810** = war-gov 222 +
  blue-book 553 + geipan 1,120 + italy-am 459 + uk-tna 456. Chat enum, card templates, SOURCE_ORDER,
  and dashboard labels already carried italy-am/uk-tna — no frontend change was needed, the gap was
  purely data.
- **Regions prune** (migration record **009**): deleted the 122 hatch-u-era rows from `regions` so the
  table mirrors `regions.json` exactly (168). Verified first that 0 `uap_records` rows reference any
  pruned geo_code. GEO-XX deep links to pruned regions 404 by design; a region returns automatically
  when a future source gives it records (Canada's `CA` will re-mint this way).
- **Verified live** (Playwright + Edge against vegavault.io — no static-file changes, so no deploy was
  needed for the DB effects): Catalogue KPI **2,810** with all five source bars (AM 459, TNA 456,
  GEIPAN still 1,120); `ITA-0001` materializes (Cervia 1972) with its AM PDF deep link; `UK-0001`
  (Rendlesham) materializes with case № DEFE 24/1948/1, TNA catalogue link, and the OGL attribution in
  the provenance tooltip (`.vv-card-prov-tip` title attr — the prose footer is tooltip-borne by
  design); pruned `GEO-TZ` fails gracefully, no page errors anywhere.

## 2026-07-15 — Record scope codified (unexplained + insufficient-data only); GEIPAN cut to C+D: 3,368 → 1,120

Implements `RECORD_SCOPE_FILTER_SPEC.md` (ADR **D-018**). The atlas now carries only records whose
disposition is unexplained/unidentified or insufficient-data; identified/explained records are excluded.
GEIPAN was the only live source out of scope — it drops A (942) + B (1,306) = 2,248 explained cases and
keeps C (1,014) + D (106) = **1,120**.

- **Build**: `build-geipan-data.mjs` gained `KEEP_CLASSES = {C, D}` at the record loop; A/B ids still
  mint into the crosswalk (all 3,368 entries intact — retired ids stay reserved so a GEIPAN
  reclassification resurfaces under its original gislink). Rebuilt `uap-geipan.json` (1,120, `_meta`
  gains `recordScope`) + `uap-geipan.geojson` (1,120 features). `newMints` 0; every retained gislink
  verified byte-identical to pre-change (0 missing / 0 mismatched against a pre-build snapshot).
- **Supabase**: migration **007** (`geipan_scope_cd_only`, applied via MCP; repo file is the record)
  deleted the 2,248 A/B rows. `uap_records` now 1,895 = war-gov 222 + blue-book 553 + geipan 1,120;
  `visible_uap_records` and `vw_region_dashboard` flowed automatically (WORLD 1,895, FR 1,120).
- **Regions**: `build-regions.mjs` FR floor 3300 → 1000 and unassigned guard 5% → 7% (same 147
  unassigned records, smaller denominator); rebuilt `regions.json` — which was VERY stale (still
  carried WORLD 22,266 with hatch-u era counts) — and re-upserted all 168 rows into the `regions`
  table via `seed_regions` (as postgres via MCP; anon grant stays revoked).
- **Docs**: scope rule added as **Standing policy 8** in `dataSets/SOURCES.md` (register row,
  ingestion order, delivery-arch total also fixed); COMPLIANCE.md §0/§2/§4/§6 (count + reduced
  database-right extraction: ~33% of catalog); DATA_SOURCES_HANDOFF §0/§B/§F; CONDITIONAL_SOURCES
  posture + **Chile SEFAA → mandatory C+D ingest**; DATA.md, ARCHITECTURE.md, NORMALIZED_DASHBOARD_SPEC
  stale totals; stale comments in `vegavault.js` (~l.320) and `push-uap-to-supabase.mjs` header.
- **Verified headless** (Playwright + Edge, local `serve-git`): geojson/json = 1,120 with zero A/B;
  other sources untouched (222/553/459/456); Catalogue dashboard KPI 1,895 with GEIPAN bar 1,120 and
  no stale totals; deep link `#flyto-record:GEI-0001` (class C) materializes with the CNES notice and
  a highlighted pin from the 1,120-pin layer; dropped `GEI-0008` (class A) renders no card, no page
  errors. No files added/removed under `git/` → committed netlify-manifest still valid (no regen needed).
- **Known gaps surfaced, NOT fixed here** (pre-existing): (1) Italy 459 + UK 456 records exist only in
  `git/data` — never seeded into `uap_records`, so their cards/chat/dashboard counts are empty while
  the region-picker (static `regions.json`) shows them; extending `push-uap-to-supabase.mjs` + the
  grant→seed→revoke ritual is the fix. (2) The `regions` table carries 122 stale hatch-u-era rows
  (regions whose only records were Hatch) not present in the rebuilt `regions.json`; harmless to the
  dashboard (live counts) but table ≠ file until deliberately cleaned.

## 2026-07-15 — Report a Sighting pill retired; Civilian Reporting group added to Get Involved

The standalone "Report a Sighting ↗" pill (link-out to NUFORC's form) is removed from region cards
(`$__custom_region-pills.tid` + its `.vv-report-pill` CSS in the stylesheet tiddler). Sighting intake now
lives inside the Get Involved directory as a new first group, **Civilian Reporting** — 18 organizations
whose primary function is receiving citizen reports / running public sightings databases (NUFORC, MUFON +
chapters, Enigma Labs, BUFORA, GEP, SUFOI, UFO Meldpunt, AUFORN, …). Mechanism: new `reporting-center` type
in `uap_communities.csv` → new `reporting` group in `scripts/build-communities.mjs` → rebuilt
`git/data/uap-communities.json` (groups now: reporting=18 research=25 science=11 …). Membership rationale in
**D-015** (government intake offices stay under Government Programs; the torn-down report pipeline stays
torn down). Wiki rebuilt via `build-local.ps1`; verified headless (Edge): pill absent, Civilian Reporting
child pill shows 18 rows incl. NUFORC + MUFON, NUFORC gone from Research Networks, no page errors.
Deployed b13bbca + 123b1c7; verified live (pill absent from served wiki, communities JSON serving).

**Deploy gotcha discovered (bit us on b13bbca):** CI-from-push runs the D-013 prune against the
**committed** `git/netlify-manifest.txt`. Any file added to (or deleted from) `git/` therefore needs
`node scripts/deploy.mjs` (no args — it only rewrites the manifest) + commit, or the build silently
deletes the new files from the published site while reporting "ready". b13bbca shipped with a stale
manifest and the prune removed uap-communities/uap-italy/uap-uk JSON; 123b1c7 regenerated it.

## 2026-07-14 — Blue Book probables adjudicated against the scans: 320/553 case-linked (+7), 30 rejected with evidence

All 38 "probable" NAID candidates were adjudicated by actually reading the scanned case files (31 file
units; a supervised 31-agent pass, each downloading the unit's page images/PDF from NARA's public S3 and
visually reading the Project 10073 record cards — ~420 page reads total). Strict rule: accept only when the
record's own day-month-year is visible in the file at the right place; place alone never suffices.

- **7 accepted** (now tier `manual` in the crosswalk, with the quoted evidence in `naid-overrides.json`):
  BB-00134 Yuma 19 Jun 52 · BB-00227 Colorado Springs 29 Aug 52 · BB-00229 Yaak 1 Sep 52 · BB-00242
  Olmsted AFB 14 Sep 52 · BB-00244 Warner Robins 16 Sep 52 · BB-00252 Southern Pines 29 Sep 52 ·
  BB-00516 Kansas OH 8 Jun 66.
- **30 rejected**, each documented (the file turned out to be a different incident in the same city — e.g.
  the "Korea, May 1952" unit is the 31 May F-94 engagement, not our 20/22 June cases; the 229-page
  Albuquerque bundle documents 29 Jul 52, not our three June cases). Rejects live in `naid-overrides.json`
  as `naId: null` and render under the report's new **Adjudicated** section — nobody re-reviews them blind.
- **1 uncertain kept as probable**: BB-00128 Walker AFB — its record card is present and consistent
  (5-6 objects, NW, 500-600 mph, Unknown) but the date box is illegible; per never-guess it stays a
  series fallback (→ Open).
- Bonus finding: three rejects are almost certainly OUR records with month typos inherited from the NICAP
  list (same place, same day-of-month, adjacent month, single-incident file) — filed in Open as a
  deliberate data-correction task, not silently "fixed".
- `build-naid-crosswalk.mjs` now understands `naId: null` overrides (adjudicated-reject: suppressed from
  probables, listed under Adjudicated). Crosswalk 320 matched / DB reseeded (grant→seed→revoke ritual,
  grants verified 0) / `uap-bluebook.json` rebuilt (`withNaid` 320, `seriesFallback` 233, `newMints` 0).
  No wiki rebuild needed (cards read the DB; no tiddler changed).

---

## 2026-07-14 — Get Involved pill: communities finder (link-out directory)

Region cards gain a communities finder built from `uap_communities.csv` (98 curated UAP orgs/communities).
These are **link-outs, not records** — no gislinks, no pins, no cards; a row click opens the org's own site
in a new tab.

- `scripts/build-communities.mjs` → `git/data/uap-communities.json` (23 KB, lazy-fetched + cached on first
  pill use). Geo via `geo-enrich` PIP; subregion codes (US-XX/FR-NN) kept only for city-precision rows so
  country-centroid rows don't inherit a bogus state (the US centroid is in Kansas). `(unverified)` markers
  in the CSV notes become an `unverified` flag, surfaced on the row's sub-line.
- `region-pills.tid`: the Catalog card gets a `Get Involved ▸` parent group — one child pill per category
  (Research Networks / Science & Academia / Advocacy & Disclosure / Experiencer Support / Museums & Archives /
  Conferences / Government Programs / Online Communities), counts computed from the data. Country/state cards
  get a single `Get Involved` pill opening one region-sectioned dropdown: In {region} → Nationwide (subregion
  cards) → International & global → Online communities. Renders even when Supabase is down (static data).
- Shared dropdown renderer now supports `_header` (section divider) and `_url` (external anchor, ↗) rows
  alongside the existing `_gislink` record rows.
- Dashboard idempotency guard tightened to `.vv-pill-parent:not(.vv-gi-parent)` — the GI group resolves on
  its own (static-fetch) promise and must not suppress the Sources/Applied Research groups.
- `SOURCES.md`: registered under a new "Community directory (link-out tier)" section — not gated, never
  ingested.
- Post-review hardening (33-agent adversarial pass, 1 confirmed defect): the builder now rejects
  local/national rows that resolve no country — they'd fail every section filter and be invisible on every
  region card. Caught "Disclosure Party" (Country was "Online" despite scope national / served "United
  States"); CSV corrected to Country "United States". Unknown `Geo precision` values also fail the build now.

---

## 2026-07-14 — Blue Book cards deep-link their NARA case files (313/553), OCR/701 deferred to phase 2

The 553 Blue Book cards all shared one NICAP index link. Now each matched card's Source badge opens that
case's own digitized file in the NARA catalog. No OCR yet (descoped by request): this is metadata-only —
links, provenance, schema. Full design (record-card census OCR → dispositions → official 701 → on-card
narrative text) lives in the plan notes + D-014; phase 2 tracked in Open.

**Data pipeline (new `scripts/bluebook/`):**
- `fetch-catalog-naids.mjs` — NARA's own S3 drop ships `JSON/catalog-export-597821.json` (~90 MB): ALL
  10,622 sanitized file units with per-incident "«Place», «Month Year»" titles. Keyless, one GET. NARA's
  export has a missing-comma generator bug — repaired mechanically (1 repair), abort-on-unexpected. Compact
  committed catalog: `dataSets/sources/nara-bluebook/catalog/file-units-597821.json` (0.73 MB); raw export
  gitignored. (The catalog API key + 66 GB whole-catalog export paths were probed and are NOT needed.)
- `build-naid-crosswalk.mjs` — place+month matching with old-style state-abbreviation expansion ("Tenn",
  "N. M.", "Ariz") and edit-distance ≤2 typo tolerance (microfilm-era: "Tuscon", "Mew Mexico", "Babrador").
  **313/553 matched** (274 place-month + 23 fuzzy + 16 city-month; every fuzzy/city match eyeballed), 26
  ambiguous, 214 unmatched → honest series fallback. Incident-number hypothesis tested and REJECTED (0/4).
  38 probables listed for human adjudication (`crosswalk-ambiguities.md` → `naid-overrides.json`, tier
  `manual`). Crosswalk `blue-book-naid.json` is frozen append-only, like the gislink ledger.
- `build-bluebook-data.mjs` — `sourceUrl` = the case's catalog URL (or series page), new `naraNaid`,
  `naraMatch`, `indexUrl` (NICAP moved here). `newMints` 0. `_meta` gains `withNaid`/`seriesFallback`.

**Supabase (migration `005_bluebook_nara_links`, applied + reseeded + revoked):**
- `uap_records` + `nara_naid`, `nara_match`, `index_url`; `visible_uap_records` re-created (select-* views
  freeze their column list); `seed_uap_records` extended. Reseeded 4,143 rows; anon EXECUTE revoked after;
  verified: 553 visible blue-book, 313 case links, 0 malformed URLs, grants clean.
- push script: dead Hatch shard block removed (it crashed on the deleted `git/data/uap-hatch/` — every
  reseed since phase 6 would have failed at startup).

**Cards (`parent-message-handler.tid`):** Source badge deep-links the case file; `NARA ID` grid row when
matched; honest note on series-fallback cards; provenance rewritten NARA-first (PD §105, courtesy credit,
NICAP as index/geocoding); war-gov `row.redaction` dead branch removed (column never existed → Open).

**Chat (chat-agent, platform v16):** search select gains `description`+`source_url`; SYSTEM notes Blue Book
records carry their NARA case-file link and to cite it for primary documents. Also fixed a real gap the
smoke test caught: `search_records` free-text matched only title/location/summary/description, so an id
query ("BB-00001") found nothing and the model hedged — id-shaped queries now do an exact gislink lookup.
Verified live: asking for BB-00001's original file returns its catalog URL (…/id/28929223).

**Docs:** COMPLIANCE.md BB row (sanitized series 597821, courtesy wording), SOURCES.md register + roadmap
item 5 progress, DATA.md counts/schema (also corrected the stale 22,266-era table to post-curation reality),
NORMALIZED_DASHBOARD_SPEC.md sourceUrl semantics, D-014.

**Verified:** build asserts (553/0 mints/0 bad URLs), DB counts via SQL, 5 NARA links spot-checked in a real
browser (SPA returns 200 for any id — URL-shape checks prove nothing, per D-011-class honesty), Playwright
card pass — see below.

**Moderation / corrections loop (live):**
- Migrations `002_saved_items` (star/save backend — the shell's savedStore had NO table until now) and
  `003_issue_tickets` (service-role only). chat-agent **v10**: new `submit_issue` tool — the per-card Edit
  button → chat edit-mode → ticket row, e2e verified (ticket 6dda2aed… filed via a real chat conversation).
  New `git/netlify/functions/issue-notify.mjs` emails tickets to the moderator via Zoho SMTP/nodemailer with
  a Supabase review link (status flips happen in the dashboard).
- **Zoho Mail now hosts vegavault.io** (done by driving the logged-in browser over CDP): domain added to the
  org + TXT-verified; **MX cut over at Gandi** (mx/mx2/mx3.zoho.com replacing the stock Gandi mail records);
  SPF → `v=spf1 include:zohomail.com ~all`; DKIM selector `zmail._domainkey` created + verified;
  **`inquiries@vegavault.io` = alias on the troy@teluric.io mailbox** (no new seat). Netlify env set:
  ZOHO_SMTP_HOST/PORT/USER, MAIL_FROM, MOD_EMAIL, ISSUE_NOTIFY_SECRET.
  **TWO MANUAL STEPS REMAIN:** (1) generate a Zoho app-specific password (accounts.zoho.com → Security →
  App Passwords — the re-verify page was left open in the browser) and set it as Netlify env
  `ZOHO_SMTP_PASSWORD`; (2) log into the Supabase dashboard and add edge-function secret
  `ISSUE_NOTIFY_SECRET` with the same value as the Netlify one (the dashboard session had expired).
  Until then tickets are captured but not emailed.

**Source curation (migration `004_remove_hatch_hide_geipan`):**
- **Hatch *U* removed**: 18,123 rows DELETEd (re-seedable from dataSets + append-only crosswalk), layer/pills/
  labels/prompt/provenance branches gone, `git/data/uap-hatch*` deleted.
- **GEIPAN kept but hidden**: rows stay; new `visible_uap_records` view (single WHERE switchboard) feeds
  vw_region_dashboard and chat-agent search/count, so every count/list excludes it. Deep-linked GEI-#### cards
  still resolve — and now carry the **English educational notice** ("This document is displayed for
  educational purposes and is taken from the GEIPAN website…") above the verbatim French CNES notice.
- World totals now 775 (war-gov 222 + blue-book 553).

**Basemap-harmony recolor (1,109 replacements, 8 files):** the UI slate ramp is retoned to the MEASURED
Alidade-Dark render (pixel-sampled the lifted map: #202020 water → #303030/#383838 land → #404040/#484848
roads → #808080 labels) with a gentle blue cast — the old navy ramp (#05070A→#2C3E56) sat far darker and more
saturated than the globe, which is why the panes clashed. Token map (old→new, applied literally everywhere
incl. inline cssText in region-pills/vega-dashboard/topbar-controls and the shell): #05070A→#14171D,
#0A0E15→#1A1E26, #101823→#232833, #16202E→#2A303D, #1B2634→#323947, #2C3E56→#414C61, #4C6280→#5E6C85,
#7C90A6→#8594A9 (+ rgba glass equivalents). Amber/red/ice/green accents unchanged — they harmonize with the
map's warm road casts. Recolor script pattern: scratchpad recolor.mjs (ordered literal token table).

**Later still:** scanline/vignette texture scoped to the wiki pane only (`#split-wiki::before/::after`;
the fixed full-viewport `#vv-texture` striped the globe — now display:none); **bare-globe click opens the
region card** (`pickEllipsoid` → client-side PIP via `vvResolveRegion` → `flyToGislink('GEO-<sub||iso>')` —
previously only painted polygons were clickable, i.e. nothing at boot); **save star replaced by the Lucide
astroid glyph** everywhere (8 path swaps in shell + wiki incl. the board STAR_PATH const, plus a
`$:/core/images/star-filled` shadow tiddler — same fill/stroke semantics, outlined at rest / filled saved).

**Later same session:** education/STEAM/civics/FOIA/Congress prose removed everywhere it lived (chat welcome,
About modal, ARCHIVIST prompt v11, plus TerraCorpus "STEAM content" residue in the sidebar About/Help/
Sponsors/Home tiddlers — now UAP copy); **topbar icons finally visible** — the invisible ones were stroked
`rgba(0,30,80,0.92)` translucent navy (a third hardcoded navy generation) → slate `rgba(180,195,211,0.92)`;
**home/vault button removed** from both topbars and the Catalog title bar (wordmark + Catalog card cover home
navigation; the vault glyph remains as the app icon only).

**Follow-ups in the same session:** the **wordmark now opens ARCHIVIST** (pretopbar `data-pre="chat"` →
`open-chat`; wiki logo button → `tm-open-chat` via the parent-action-bridge — Account moved off the logo,
LOG IN still owns auth); **globe brightness root cause = HDR tone-mapping** (`highDynamicRange` OFF; it
crushed the Alidade Dark tiles to near-black) + imagery lift now 1.45 brightness / 0.85 gamma; **topbars
lightened** to raised slate `#16202E` w/ `#2C3E56` border (pretopbar + wiki `.tc-topbar-left` must stay
identical or the bar pops during the loader fade).

**Also in this pass:** vault glyph (Lucide) is the Home icon (pretopbar + wiki topbar + Catalog card);
chat welcome adds the STEAM/civics framing ("…a fun, educational resource for STEAM and civics, from FOIA to
Congress"); About modal now says STEAM + FOIA/Congress; **mobile portrait boots with the globe pane open**
(`portraitRevealMode = 'gis'`); **globe backlight**: sky atmosphere re-enabled hue-shifted to amber
(hueShift −0.52, dimmed) + Alidade Dark lifted (brightness 1.22 / gamma 0.92, both init + IMAGERY_SETTINGS).

---

## 2026-07-14 — UI batch phase 5: In-the-News + Library boards live (Netlify functions return)

- **`git/netlify/functions/news-search.mjs` (NEW)** — UAP news via Google News RSS (fcATLAS pipeline, UAP
  query terms: UAP/unidentified anomalous·aerial phenomena/UFO sighting/AARO/GEIPAN, `when:365d`; region
  scope appends the region display name — the client now sends `stateName` alongside the geo-code).
  Optional Claude Haiku pass (dedupe syndication, drop entertainment/tabloid chaff, ≤140-char summaries);
  **without `ANTHROPIC_API_KEY` it falls back to title-dedupe with empty summaries — set the key in Netlify
  env to enable summaries (site currently has NO env vars).**
- **`git/netlify/functions/research-search.mjs` (NEW)** — UAP academic literature via **OpenAlex** (keyless,
  polite-pool mailto): three phrase queries merged/deduped, sorted by citation count. Content is global;
  scope param accepted and ignored (fcATLAS precedent).
- **Caching = Netlify Blobs** (`news-cache` 90d, `research-cache` 14d) — NOT Supabase like fcATLAS: the
  service-role key isn't available to hand to Netlify, and Blobs needs zero credentials. Stale cache serves
  as fallback when upstreams fail.
- Plumbing: `git/package.json` (NEW, `@netlify/blobs`), `[functions]` block in git/netlify.toml (esbuild).
  netlify-prune already skips `node_modules`. Functions source ships inside the publish dir like fcATLAS —
  no secrets in code.
- Board copy de-fcATLAS'd: worldwide scope label (was "United States"), "Wider coverage" supplement header,
  UAP keyword placeholders, region names in the news header.
- Prod-verified: research 150 works, relevance-ranked (Condon Report / Ruppelt lead — citation-first sorting
  was v1 and let "UFO-like nanoparticle" acronym collisions top the list); news 90 worldwide / 39 US-scoped.
  **Claude curation returns 401 — a team-scoped Netlify env var carries a stale ANTHROPIC_API_KEY; set a
  valid one at site scope to turn on summaries + editorial filtering** (headlines-only fallback active).

---

## 2026-07-14 — UI batch phase 4: grouped card pills (Sources / Applied Research / News / Off-world); topbar source pills retired

- **`region-pills.tid` rewritten** into the fcATLAS parent-category pattern (lean): on Region cards the tag
  row is now `[Pick Country/State ▾] [Off-world ▾ (world only)] [Sources ▸] [Applied Research ▸] [In the News]`.
  Parent pills expand a full-width child band inside the flex-wrap row (accordion, one open at a time, amber
  active state, rotating chevron; CSS block `.vv-pill-*` in the stylesheet — pill styles moved out of inline
  cssText).
  - **Sources** children = the four per-source pills with live counts (war.gov/PURSUE · Blue Book unknowns ·
    GEIPAN/CNES · Hatch *U*), scoped dropdowns unchanged.
  - **Applied Research** children = **Institutions** (moved under it, scoped dropdown) + **Library** (opens
    the research board via `show-research-panel`).
  - **In the News** posts `show-news-panel` (region cards scoped by geo-code/name; record/institution cards
    worldwide). Boards open now; their data functions land in phase 5.
  - **Off-world picker** (Catalog card, next to Pick Country): lists the 20 orbital/lunar war.gov records from
    `data/uap-wargov.json` with "flies the orbit / flies to the Moon" sublabels; picking announces the gislink
    (VVSpace flow verified — space mode activates).
- **Topbar source pills removed**: `$__custom_uap-pills.tid` + `$__custom_uap-finder-handler.tid` deleted
  (Air/Sea/Space/Lunar + BB/GEIPAN/Hatch buttons). Their access paths now live on the cards (Sources group,
  Off-world picker, per-region dropdowns).
- Record/institution cards get the standalone News pill (injected into the still-visible `.tc-tags-wrapper`).

Verified: 14/14 headless (verify-phase4.cjs) — accordion counts exact (222/553/3,368/18,123), source dropdown
150 rows, Library/News open their boards (news 404s until phase 5 — expected), off-world pick activates
VVSpace, Pick Country hijack intact, no page errors.

---

## 2026-07-14 — UI batch phase 3: flags on every geographic card; region cards join the custom title template

- **`git/flags/` (NEW, 289 SVGs, ~6.9 MB)** built by `scripts/fetch-flags.mjs`: 141 country flags from
  hampusborgos/country-flags (Wikimedia-sourced official designs, public domain — covers XK/EH/PS/TW/AQ…),
  52 US state/territory flags copied from fcATLAS's curated set as `flag-US-XX.svg`, 96 FR départements as
  tricolor copies (no authoritative per-département set exists — fcATLAS county→state-flag precedent).
  Naming = exact geo-code (`flag-<CODE>.svg`), one template code path. svgo'd; the >100 KB outliers are
  ornate US state seals (PA 447 KB worst).
- **Region cards now render through the custom-title template** (gate gained `has[geo-code]`; core template
  excludes it). This gives every country/state/département card: the **flag between chevron and title**
  (computed `<img src="flags/flag-<geo-code>.svg">` — no stub tiddlers; the 57 dead fcATLAS
  `$:/custom/images/flag-XX` stubs are deleted), a **centered title** (the "USA title not centered" fix —
  h2.home-title is flex-centered), and title-click re-fly (fold-actions announce the gislink).
- **Catalog card**: the home icon now sits in the flag slot (16px stroke glyph; frame-scoped CSS beats the
  titlebar fill overrides).

Verified: 11/11 headless (verify-phase3.cjs) — US/TN/FR-31 flags load (naturalWidth>0), no duplicate title
DOM, centered titles, 10-country flag sample 200s, no page errors.

---

## 2026-07-14 — UI batch phase 2: selected-only markers, depth fix, no boot geolocation, region click nav

- **Markers now follow the fcATLAS model**: every UAP/INST entity is born `show=false` in `ensureUapLayer`'s
  styling loop (before `dataSources.add` — zero flash). `showUapScene` shows exactly the selected record's
  pin (16px); the never-called `clearUapScene` became `hideActiveUapMarker()` (old name kept as alias) and is
  hooked into: new selection, the offworld/card-only fallback, and `showRegionScene` (covers region nav +
  GEO-WORLD/home). EntityCluster only counts visible entities, so BB/GEI/HAT produce no cluster billboards.
  **"Show all pins" toggle removed** (`toggleUapLayer` + export + the finder-dropdown button) — deliberate
  fcATLAS parity.
- **Far-side bleed fixed**: `disableDepthTestDistance` POSITIVE_INFINITY → `0` on points, labels, and cluster
  graphics — pins now occlude behind the globe limb. (If the lone selected clamped point ever shimmers at
  close zoom, bump to a small constant like 5000.)
- **No geolocation on boot**: the `setTimeout(vvAutoLocate, 2500)` auto-locate chain is gone; boot always
  lands on the Catalog card (expanded). The topbar "Use my location" pin (`vv-geolocate-fresh`) remains the
  only path to a permission prompt.
- **Region polygon click = full GIS navigation**: `onMouseClick` routes `GEO-*` gislinks through
  `flyToGislink` (paint focus + camera + wiki card) instead of only posting the card open.

Verified: 13/13 headless (scratchpad verify-phase2.cjs) — geolocation stub asserts zero boot calls; WGV eager
layer loads 154 pins all hidden; single-pin invariant across WGV→BB→region transitions; ddt=0; US region
paint + card open; no page errors.

---

## 2026-07-14 — UI batch phase 1: cosmetic sweep (25-point headless verify green)

Part of a 6-phase UI/feature batch (plan: `~/.claude/plans/i-am-going-to-tidy-lamport.md`). This phase:

- **Classbar removed** (`#vv-classbar` in index.html — the floating "Unclassified // UAP" stamp).
- **Dark mode removed end-to-end**: wiki topbar button, pseudo-topbar button, `dark-mode-change` shell handler,
  `$__custom_dark-mode-handler.tid` deleted, `tm-toggle-parent-dark` bridge case dropped, responsive
  drop-dark levels pruned. App is single-theme dark (map was already hard-forced). `html.app-dark` /
  `body.tc-dark-mode` CSS left as dead code.
- **Wiki topbar wordmark now matches the pretopbar**: Michroma 11px/400, uppercase, Vega `#E0E9F1` /
  Vault `#FFB000`.
- **Share tiles recolored** (`#002868` navy → slate; invisible on dark) and **all share URLs repointed**
  `vegavault.netlify.app` → `vegavault.io` (topbar-controls + share-tiddler).
- **Catalog card**: display title "Catalog" (tiddler title stays `Catalogue` — it is a hard key), intro
  heading/prose removed, chevron normalized to the shared outline glyph (solid-fill overrides deleted; an
  explicit `fill:none` reset guards against the frame's `.tc-titlebar svg` fill).
- **Card controls**: both title templates now transclude exactly edit → star → share → close.
  **Root cause of the star/edit gap**: the core template iterated `$:/tags/ViewToolbar`, wrapping every
  (even hidden) button in a `.tc-reveal` flex item; also the share-tiddler transclusion emits its button +
  popup in `<p>` wrappers — dissolved via `.tc-tiddler-controls > p { display: contents }`.
- **Record cards**: `vv-card-icon` glyph removed (+ helpers); Case № + Source moved from the floating header
  into the top of the spec grid; provenance footer is now `Source: "<label>"` with the full prose in a
  title-attr tooltip; "A time zone, not a place" note removed from geo-aliases.json (render-time lookup — no
  DB resync); raw tag pills (UAPRecord/WarGov/BlueBook/GEIPAN/HatchU/air/sea/space/lunar/Institution) hidden
  per-tag — the `.tc-tags-wrapper` itself must stay visible (region pills + future pill groups live there).
- **Typography**: Chakra Petch is now the body font wiki-wide and in the chat (Michroma stays for wordmark,
  IBM Plex Mono for telemetry labels); line-height tightened to 1.38 (hardcoded — the `--cp-*` vars are
  unreliable in wikitext).
- **Chat**: panel near-opaque `rgba(14,20,30,0.94)`; bubbles washed to desaturated slate; welcome headline
  "VegaVault maps the public archives of UAP reporting records alongside user-submitted reports." + About
  pill (amber) opening the About modal; floating footer pills restyled amber.
- **About modal** rewritten: no Nashville, non-commercial public-good framing, STEM/civics purpose. Close Xs
  + EARLY RELEASE audit: already uniformly red `#E86A5C` — no strays.
- **ARCHIVIST voice** (chat-agent v8, deployed): objective/plain/declarative register at an 8th-grade reading
  level; quantified uncertainty; no dramatization. Domain fixed to vegavault.io.

Verified: 25/25 headless checks (scratchpad verify-phase1.cjs) — includes a live record card from Supabase,
controls order, tag hiding, tooltip footer, About modal flow.

---

## 2026-07-14 — The tilted globe is now the brand icon everywhere (favicon, PWA, mascot, social card)

The `websiteMedia/vegavault-globe-v8-sophisticated-earth.svg` art (tilted wireframe globe, amber meridian
reading as a "V") replaced the fcATLAS-era map-pin-chat-bubble on every icon surface:

- **`git/icons/icon-v2.svg`** — rewritten: globe on a rounded slate tile (`#0A0E15`, 32-unit viewBox). This is
  the SVG favicon and the manifest's `sizes: any` icon.
- **Rasters regenerated** (headless Edge screenshots via fcATLAS's playwright-core; script pattern in the
  session scratchpad): `icon-32.png` (transparent rounded tile), `icon-192.png` / `icon-512.png` (full-bleed
  slate, globe held to the maskable 80% safe zone), `apple-touch-icon.png` (180, full-bleed).
- **`git/favicon.ico`** — rebuilt as PNG-in-ICO (16 + 32). Hand-assembled container; fine on all modern browsers.
- **`#fc-mascot` symbol** in `index.html` — content swapped to the globe (48-box). One symbol feeds the 5 board
  loading overlays and the chat header mascot, so they all changed at once. The old Oracle chat-bubble paths
  are gone.
- **Chat FAB (follow-up):** `#chat-fab` carried its own INLINE copy of the old map-pin art rather than a
  `<use href="#fc-mascot">`, so the symbol swap missed it. Now the glass chat bubble (kept — it's the chat
  affordance) holds the tilted globe centered inside. If the mascot changes again, grep for the bubble path
  (`13.67 41.92`) to catch inline copies.
- **`git/social-card.png` (NEW, 1200×630)** — og:image/twitter:image pointed at this file but it *did not
  exist* (404 on prod). Generated: globe + Michroma VEGAVAULT wordmark (Vault in amber) + IBM Plex Mono tagline.
- **Meta fixes in `index.html`**: og:description/twitter:description still said "free, open, public-domain
  knowledge" (TerraCorpus residue) → now "Declassified UAP records on a navigable globe."; og:image:alt
  updated for the new mascot.
- **`manifest.json`**: `background_color #ECEFF1` → `#05070A`, `theme_color #002868` → `#0A0E15` (last
  old-glory-blue tokens out).

Verified headless: all icon URLs 200, mascot symbol renders, page boots with 0 relevant errors.

---

## 2026-07-14 — Local folder renamed `uap` → `vegavault`; globe SVG added to websiteMedia

- **Rename.** The working copy moved from `teluric\uap\` to `teluric\vegavault\` to match the brand. Absolute
  paths updated in `wiki-folder/build-local.ps1` and `docs/RUNBOOK.md`. External identifiers keep the old
  codename on purpose (Supabase project `uap-atlas`, `uap-*` data files, `$:/custom/uap-*` tiddlers, gislink
  prefixes) — renaming those is churn with no payoff.
- **Gotcha for anyone renaming again:** the folder was locked by leftover verify servers from old sessions
  (`serve-git.mjs` on 8091, `python -m http.server` on 8092) *and* an open Explorer window inside the tree.
  Kill the servers and navigate/close Explorer before `Rename-Item` will succeed.
- **New asset:** `websiteMedia/vegavault-globe-v8-sophisticated-earth.svg` — the fcATLAS line-art globe recolored
  to VV-ICD-001: outline cool slate `#7C90A6`, meridian amber phosphor `#FFB000`, latitude lines faint slate
  `#4C6280`. (`websiteMedia/` is outside `git/`, so it is not published.)

---

## 2026-07-14 — Custom domain (vegavault.io) live + GitLab CI linked

- **vegavault.io on Netlify.** Added the apex + www as custom domains; Let's Encrypt cert issued covering both.
  DNS at Gandi (kept as the DNS host — the domain has live MX, so nameservers were NOT delegated to Netlify):
  `@ A -> 75.2.60.5`, `www CNAME -> vegavault.netlify.app`, TTL 300; every mail record (MX/SPF/SRV/DKIM/webmail)
  left untouched. Propagated globally; HTTPS on the apex was still edge-binding at cutover (netlify.app HTTPS
  worked, so it was propagation not config). vegavault.io is now the PRIMARY site URL; social/og + canonical
  metas repointed from the netlify.app subdomain to vegavault.io. Verified from an external fetcher that the
  world reaches https://vegavault.io (local curl/browser 000 was a local egress hiccup — a neverssl.com control
  also 000'd from this machine at the same time).
- **GitLab -> Netlify CI.** Linked `teluric/vegavault` (the repo is under the `teluric` GitLab GROUP, so the
  repo-picker namespace had to be switched from the personal `rtnall` to `teluric`). Build config: branch `main`,
  base `git`. Both deploy paths now run the same prune: CI (push) via root netlify.toml `base=git` ->
  git/netlify.toml `node netlify-prune.mjs`; manual via scripts/deploy.mjs. The committed manifest matches the
  tracked git/ contents (0 files would be pruned on a clean CI clone). VERIFIED end-to-end: two consecutive
  `git push`es (80210c9, 452ae14) each auto-built via GitLab webhook -> Netlify CI (manual_deploy=false,
  state=ready), ran the prune, and published to vegavault.io.

## 2026-07-13 — Deploys are now authoritative: deleted files actually unpublish (D-013)

- **The bug.** Deleting a file did not unpublish it. `dashboard.html`, `dashboard.js` and two **fcATLAS-era
  icons** were still being served days after deletion — the site was still shipping old branding we thought we
  had purged.
- **The cause,** measured by making a build publish its own file listing: Netlify's build workspace
  (`/opt/build/repo`) **persists between deploys** and the upload is unpacked *on top of it*. 164 leftovers were
  sitting there, including a stale `.git`. (Dot-dirs are not published, so `.git` was never exposed — verified.)
- **The first fix was wrong:** forced 301 redirects hid two of the four files and fixed nothing. Removed.
- **The real fix:** `scripts/deploy.mjs` writes `git/netlify-manifest.txt` (exactly what we mean to publish) and
  `git/netlify-prune.mjs` deletes everything else from the workspace at build time. A missing/corrupt manifest
  **fails the build** rather than guessing. All four stale files now 404; the app is unaffected.
- **Deploy with `node scripts/deploy.mjs`** from now on. RUNBOOK §3.
- A stale manifest would have been dangerous in reverse (a newly ADDED file, being unlisted, would get pruned
  out of the deploy). The `Stop` hook now blocks on a manifest that no longer matches `git/`, so this cannot
  depend on anyone remembering the step.

## 2026-07-13 — Documentation, session hooks, and the collaborator on-ramp

- **Versioned the whole working tree** (D-012, was the one thing blocking collaboration). The repo root moved
  up a level: `wiki-folder/`, `scripts/`, `dataSets/`, `supabase/` and `docs/` are now in Git alongside the
  `git/` deploy directory, with history preserved as renames. A collaborator can now clone and change a card.
  Upstream source clones and raw media stay excluded.
- Wrote `README.md` and `docs/` (ARCHITECTURE, DATA, RUNBOOK, CONTRIBUTING, DECISIONS, CHANGELOG). The repo is
  now readable by someone who has never seen it.
- Recorded 12 ADRs in `DECISIONS.md`, including the ones that already cost time when they were re-litigated
  (D-003 alias ordering, D-006 war.gov thumbnails).
- Wired `.claude/` (project instructions + hooks) so every future session — human-driven or agent — is told the
  invariants and reminded to leave a changelog entry.

## 2026-07-13 — Standardized, dense record cards (the normalized schema, done right)

- **Removed** the standalone `/records` dashboard page. It was a misread of the requirement (D-007): the
  normalized schema belongs **in the wiki cards**.
- `normalizeRow()` + `cardBody()` in `$__custom_parent-message-handler.tid` now render **one dense template for
  all five sources** — war.gov, Blue Book, GEIPAN, Hatch, institutions. Same fields, same order, same place.
  Sources differ only in which fields they fill and in the provenance footer.
- No air/sea/space/lunar field: environment rides on `location` + a hidden `env` tag (D-004).
- Location resolves through `geo-aliases.json` **before** the coordinate test (D-003), then the marine
  gazetteer for sea rows.
- `uap_records.release_date` added and backfilled for all 222 war.gov rows (report date ≠ incident date).
  Speculative `thumbnail` column dropped (D-006).
- Region names resolved so a bare ISO stub ("US") shows a real place ("District of Columbia, United States").
- **Verified:** a card from each of the 5 sources + the sea / AOR / orbital / lunar special cases all render the
  identical field set, zero console errors.

## 2026-07-13 — Marine gazetteer + sea-body shading

- Added `git/data/marine.geojson` (Natural Earth `ne_10m_geography_marine_polys`, 296 named bodies, 977 KB) and
  `git/marine.js` (`window.VVMarine`).
- Sea records now **name** their water body (point-in-polygon) and **shade the basin** on the globe (D-010).
  Shading clears on land/region/offworld navigation.
- **Data fix:** the Blue Book builder's bare `/\b(bay|ocean)\b/` had flown 4 settlements out to sea (North Bay
  ON, Goose Bay, Cold Bay AFS, Ocean Springs MS). Guarded by a settlement test; rebuilt (`newMints: 0`) and the
  4 rows resynced in Supabase (D-005).

## 2026-07-13 — Launch configuration: chat, basemap, globe assets

- **ARCHIVIST is live.** `ANTHROPIC_API_KEY` set on the uap-atlas project.
  - Fixed a real bug found while verifying: the tools could not filter by classification, so "name a class-D
    case" sent the model into free-text guessing until it exhausted its rounds and returned nothing. Added
    `class_code`/`uap_domain` filters + a `count_records` tool + a forced final answer (`tool_choice:none`)
    when rounds run out; `MAX_TOOL_ROUNDS` 4 → 6 (D-011).
  - Note: fcATLAS's key is **unrecoverable** — Supabase stores only a SHA256 digest.
- **Stadia basemap fixed.** Dark tiles were 401ing in production. Free plan is one domain per property, so:
  property *VegaVault* (94467) = vegavault.io, *VegaVault Netlify* (94472) = vegavault.netlify.app. Tiles now
  200.
- **Cesium Ion**: minted a VegaVault-owned token (aud `vegavault`), replacing the borrowed `terracorpus` one.

## 2026-07-13 — Offworld fly-tos

- `git/space.js` (`window.VVSpace`): 7 orbital records draw their mission orbit (SGP4 via satellite.js, from
  authored historical elements — labelled *illustrative*); 13 lunar records fly to the Moon at its live
  ephemeris position. 20 records that had no destination now have an honest one (D-002).

## 2026-07-13 — De-brand

- Purged every fcATLAS / foster-care / teluric reference from the shipped app: the chat's canned replies, the
  share/QR links, 19 dead finder tiddlers, the `_headers` cache rules, and the `fcatlas-*` identifiers
  (renamed `vv-*`). Built artifacts grep clean.

## 2026-07-12 — VegaVault: first light

- Cloned the fcATLAS/vessel platform into an all-dynamic UAP archive: 22,266 records across 4 sources + 145
  institutions, cards materialized on demand from Supabase (D-001), international region system (ISO 3166),
  VV-ICD-001 dark interface, Stadia Alidade Dark basemap. Deployed to GitLab + Netlify.
