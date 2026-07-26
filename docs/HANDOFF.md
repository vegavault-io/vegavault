# Session resume point — Globe/UI batch (written 2026-07-24)

**Status: the batch is being executed in the originating session and landed on `main` per group. This file
is a persistent insurance record** — if that session dies (compaction/crash) or someone else picks it up,
this is the resume point; nothing is lost. It is not a "stop and hand off" — work continues live.

Read this first, then [CLAUDE.md](../CLAUDE.md) → [docs/ARCHITECTURE.md](ARCHITECTURE.md) →
[docs/DECISIONS.md](DECISIONS.md). **ultracode is ON** (use workflows for substantive work; correctness
over cost). The durable *detailed* record of shipped work is [docs/CHANGELOG.md](CHANGELOG.md); this file
is the working plan + context on top of it. Delete it once the whole batch is committed and validated.

## Progress (as of 2026-07-25) — all on `preprod`, not yet promoted to `main`

- **DONE + validated on preprod:** Group 1 (chrome cleanups), Group 2 (buttons → Catalog title bar + chat
  header; globe strip retired), Group 3 (record-list density), Group 4 **R3** (target amber-on-select),
  Group 4 **R2** (Moon lit-crescent → `flat:true`; owner-confirmed it was lighting, NOT the ring), Group 4
  **R1 partial** (three off-world text labels dropped + earth-orbit folder now uses the `'orbit'` glyph).
  See CHANGELOG for each.
- **REMAINING — two big pieces:**
  1. **R1 folder repositioning** (this section, R1 below): the earth-orbit folder still rides its real
     SGP4 **world orbit**. Making it a **fixed screen-left HUD** with an orbiting capsule ring +
     behind-globe occlusion is a substantial `space.js` refactor AND **reverses D-054** (the honest
     mission-accurate Earth-orbit ring) — needs an ADR.
     **OWNER-CONFIRMED DESIGN (2026-07-25):** the illustrative orbit is what the earth-orbit **folder**
     and the **OW-EO card** show (fixed-left folder + decorative capsule ring); the **real SGP4** orbit
     loads **only when an individual orbital record card is selected** (keep `showOrbitalRecord`). So drop
     the persistent/ambient real boot orbit the folder rode, and re-point the OW-EO card path
     (`vegavault.js` ~1668) at the illustrative ring instead of `showAmbientOrbits`' real-track set.
  2. **Group 5 — oceanic** (R10 below): `region_code` on the sea records → Pacific + Atlantic folders +
     an "Oceanic" region card. Data + scene + DB + wiki card.

---

## Current state (all verified live, safe to start clean)

- `preprod` @ **83a593c**, `main` @ **b8ecb3a** (promoted to prod). Working tree has **no uncommitted
  tracked changes**.
- **Prod (vegavault.io) verified healthy** post-promotion: record bodies load via the `get_record_body`
  RPC (200, real transcription — the DB body-lockdown + seam work under a locked table), catalog stats
  render (no "Stats unavailable"), the open-in-tab toast and the region-card Sources pill are gone, zero
  pageerrors. Same checks pass on an emulated iPhone (390×844).
- Untracked scratch files exist in the tree (`docs/SPEC-newswire.md`, `docs/SPEC-social.md`,
  `gen-summaries.js`, `gen_summaries.js`, `summaries.json`, `scripts/gen-summaries.mjs`,
  `scripts/_basket.mjs`, `vegavault.code-workspace`). **Not mine, not part of this batch — leave them.**

**Shipped earlier this session (context, so you don't redo it):** bulk-download lockdown → per-record
RPC, exploit now 401, COMPLIANCE §8 closed (**D-072**); Blue Book recovery 320→357 matched (**D-073**);
card content unification — 5,419 summaries + 200 derived transcriptions, no empty panels (**D-074**);
TiddlyWiki `beforeunload` prompt suppressed; series-fallback cards link the NICAP metadata source;
transcription "print-out" reveal; toast + Sources-pill removal. **The "print out the paper" request is
DONE** — do not redo it.

---

## The batch (sequenced for iterative validation — do a group, verify, then the next)

Verbatim owner intent is quoted so nuance isn't lost to paraphrase.

### Group 1 — Card/chrome cleanups (low-risk, fast)
- **Remove the edit button from all cards** — every card type (record / region-state / institution).
  `build-local.ps1` already hides *some* admin edit UI for production; find and remove the rest at the
  render sites (parent-message-handler.tid, region-pills.tid, ViewTemplate/custom-title, etc.).
- **Remove "explore the statistics" from the chatbot** and anywhere else. *"that is a residual feature
  from a predecessor app."*
- **Remove the "stats" section from off-world cards** (earth-orbit / lunar record cards). Identify how
  off-world cards branch in the renderer.
- **Remove the document-type glyph from thumbnails.** *"the document type glyph gets cut off, remove it
  from thumbnails"* + *"check the ones that have ever had it for one that got smashed in a lower layer or
  sum."*

### Group 2 — Header relocations
Final owner wording (it changed twice — this is the settled version):
- **About / DL App / Help / Terms → the catalog card's title bar (header).** Remove these buttons from the
  globe-pane footer AND the catalog-card footer.
- **Get Involved / Research Library / Institutions / In the News → one row inside the chatbot header,
  between the mascot and the close button.** *"put the get involved research library institutions and 'in
  the news' as buttons in between the mascot and close button of the chatbot, keeping them on one row."*
- **Get Involved's target card shows links only, NO markers.** *"do not display the markers for the get
  involved; those are links only we dont hae cards for them"* — the card lists the sub-parents as headers
  with their listings as plain links.

### Group 3 — Record-list density (visual + emulated-mobile check)
- **Filter/sort row and pagination row each as tall as the title row, sitting tightly right above the
  list.** *"make the 'available records list' and filter/sort row to be as tall as the title row and sit
  right above it tightly"* + *"same for the pagination controls."*
- **Density:** *"narrow the characters and reduce the spacing"*; **columns sized to their contents so most
  of each title is visible.** Check on emulated mobile.
- Lives in `wiki-folder/tiddlers/$__custom_region-reports-table.tid` + CSS in
  `$__custom_stylesheet_vegavault.tid`.

### Group 4 — Globe scene (the centerpiece; sequence internally, verify visually each step)
Verbatim: *"make the earth orbit folder sit to the left of the globe and not move, just the capsule moves
and do not use the label 'earth orbit'. do the same for the lunar orbit and take the text label off moon
records. make the capsule move around the moon. the moon has a strange arch along the bottom making it
look like another sphere is behind it."* + *"the target for LAC UAR/N81/140-146 ↗ on the map is cyan not
amber; make the earth orbit folder use an earth orbit glyph"* + *"and it is not getting occluded by the
globe when it goes behind it."*
- Off-world folders **fixed-position** (earth-orbit fixed at screen-left; the **capsule** orbits — around
  the earth-orbit folder and around the **Moon**).
- **Drop the three labels:** "earth orbit", "lunar orbit", "moon records".
- **Earth-orbit glyph** on the earth-orbit folder.
- **Occlusion fix:** the folder must be hidden when it passes behind the globe.
- **Moon "arch" fix.** CONFIRMED this session: the arch is the **lunar orbit ring**, not a hidden sphere
  — `LUNAR_RING_R` (2.05e6) vs `MOON_R` (1.7374e6), tilted ~18°; the depth-tested lower arc reads as a
  second sphere behind the Moon at bottom-left. Fix the ring's lower arc (occlude/soften/drop), don't hunt
  for a phantom sphere.
- **LAC target cyan→amber:** the Canada record `UAR/N81/140-146` renders a cyan map target; make it amber
  like the rest. Find where marker/target color is chosen per source/record.

### Group 5 — Oceanic
*"the oceanic ones need a region wiki card and a folder sitting on the globe over the Pacific and Atlantic
oceans (so one is always visible) that says 'oceanic'."*
- **Data:** assign `region_code` to the sea records currently `region_code: null` — **~10 Blue Book + ~32
  war-gov** records over ocean. Split into a Pacific group and an Atlantic group so a folder is always
  on-screen.
- **Scene:** two ocean folders (Pacific + Atlantic) — clone the **fixed-position nation-blob template at
  `git/vegavault.js:3307-3352`**; each folder groups its sea records and opens the region card.
- **Wiki:** an "Oceanic" region card.
- Remember invariant 1: coordinates come from source/gazetteer, never guessed. These records stay
  card-only where unlocated; the folder is a *grouping* affordance, and the Location row uses a categorical
  alias (D-023) — do not invent lat/lng.

---

## File map (ground truth held from this session)

| Concern | Where |
|---|---|
| Cesium globe, gislink click→card, region folders, **nation-blob template** | `git/vegavault.js` (blob template **3307-3352**) |
| Off-world scene: earth-orbit/lunar folders, capsule, Moon, `LUNAR_RING_R`/`MOON_R`, labels | `git/space.js` |
| Marine/ocean helpers | `git/marine.js` |
| Main shell: globe pane, catalog card, chatbot, footer buttons, thumbnails | `git/index.html` |
| Card renderer (record + region + institution) | `wiki-folder/tiddlers/$__custom_parent-message-handler.tid` |
| Region-card pills | `wiki-folder/tiddlers/$__custom_region-pills.tid` |
| Available-records list / filter-sort / pagination | `wiki-folder/tiddlers/$__custom_region-reports-table.tid` |
| Dashboard | `wiki-folder/tiddlers/$__custom_vega-dashboard.tid` |
| Footer buttons (About/DL/Help/Terms) | `wiki-folder/tiddlers/$__custom_floating-footer.tid` + `git/index.html` |
| Wiki CSS | `wiki-folder/tiddlers/$__custom_stylesheet_vegavault.tid` |
| Record data the globe reads (region_code lives here) | `git/data/uap-*.json` |

> **A read-only recon fan-out (`wf_fcd834d0-1ea`) ran this session** to produce an exact per-area edit map
> (file:line targets, current behavior, edit plan, risks). Its results are appended at the bottom of this
> file under **"Precise edit map"**. If that section still says *pending*, the recon didn't finish in the
> old session — read the files above directly.

---

## Invariants & gotchas that constrain this batch

- **Rebuild the wiki from PowerShell:** `wiki-folder/build-local.ps1`. Invoking from bash can fail
  silently — confirm your change landed in `git/vegavaultwiki.html`. (Any tiddler edit needs a rebuild;
  `git/index.html` and `git/*.js` are served directly, no rebuild.)
- **Branch discipline:** work on `preprod`; it auto-deploys to preprod--vegavault.netlify.app. `main` is
  the release branch — a push there deploys prod in ~12s with no gate. Promotion is owner-gated:
  `git checkout main && git merge --no-ff preprod && git push origin main`. **Before any `main` push**,
  re-run `node scripts/deploy.mjs` (no args) and commit `git/netlify-manifest.txt` **only if its content
  changed** (ignore CRLF-only churn — verify with `diff <(git show HEAD:… | tr -d '\r') <(tr -d '\r' < …)`).
- **Stage explicit paths, never `git add -A`** — Troy edits this same tree in parallel. Stage only files
  you changed.
- **No Claude/Anthropic attribution in commits.** Commit messages via the **Bash** tool need a bash
  here-doc (`git commit -F - << 'EOF'`), NOT PowerShell `@'…'@` (that leaves a stray `@` in the subject).
- **Never commit media.** Coordinates come from source/gazetteer, never guessed (invariant 1). Every
  record cites its source (invariant 2). `gislink` ids are append-only — builds must print `newMints: 0`
  unless records were added (invariant 3).
- **Files and DB must agree** (invariant 6): the globe reads static JSON; cards/chat read Supabase. If you
  change a record's `region_code` in a build script/JSON, push it to Supabase too. New write-RPCs follow
  the grant→push→revoke ritual (RUNBOOK §5); the DB is shared by preprod and prod (changes are instant-
  global — order matters).
- **Read [docs/DECISIONS.md](DECISIONS.md) before "fixing" anything that looks wrong** — several odd-
  looking things are deliberate (D-013 manifest prune, D-014 honest fallback, D-023 location aliases,
  D-024 institution cards, D-032 translation toggle).

---

## How to verify (there is no test suite — drive the app)

- Headless Playwright with **`playwright-core`** (not `playwright`), `chromium.launch({channel:'msedge'})`.
- Load `http://localhost:8090/index.html` (local static server on 8090) or the preprod URL; wait ~9–11s
  for the Cesium scene + wiki iframe; collect `page.on('pageerror')`; assert on the DOM.
- The wiki lives in an iframe — find it with `page.frames().find(f => /vegavaultwiki/.test(f.url()))`.
- Trigger cards/regions via `location.hash` (`flyto-record:BB-00001`, `flyto-region:GEO-US`,
  `flyto-region:WORLD`).
- **Give mobile card renders ~6s** (a 3.5s wait false-fails "no card"). Collapsed panels return `''` from
  `innerText` — use `textContent`, or actually expand first.
- Body-load check: expand a record's paper, watch for the `get_record_body` response **200**, then read
  `.vv-doc-scroll` `textContent`.
- Emulated iPhone: `newPage({viewport:{width:390,height:844}, isMobile:true, hasTouch:true, userAgent:…})`.

---

## Leave the trail (required before ending the batch session)

1. Add a [docs/CHANGELOG.md](CHANGELOG.md) entry per group (the changelog-guard hook enforces it); move
   finished items out of `## Open`, add discovered ones in.
2. Add an ADR to [docs/DECISIONS.md](DECISIONS.md) for any judgement call someone might undo (the off-
   world fixed-folder model, the oceanic grouping scheme, the ring-arch fix).
3. Delete this HANDOFF.md once the batch is committed.

---

## Precise edit map (from recon `wf_fcd834d0-1ea`)

_Generated from the 10-agent recon fan-out (994k tokens, 0 errors). File paths are repo-relative._

### R1. Off-world scene (git/space.js) — earth-orbit & lunar folders, capsule orbits, labels, glyphs, occlusion. Integration seam in git/vegavault.js.

**Current state**

All off-world entities live in git/space.js (window.VVSpace). Integration hooks are in git/vegavault.js.

(a) FOLDER POSITIONING — the two regimes differ fundamentally:
- EARTH-ORBIT folder `vv-earth-orbit-chip` (space.js:250-279) is WORLD-SPACE and MOVING. Its position is a CallbackProperty that returns `track.entity.position.getValue(...)` (space.js:256-258) — i.e. it RIDES the capsule of a persistent SGP4 orbit that circles the whole Earth. It is NOT screen-fixed; it swings around the globe with the capsule. Built by initEarthOrbitWorld (230-302), which first mints the persistent real-orbit track via addSatelliteFromTLE({persistent:true,ambient:true}) at 244-248. Extra visibility gate: a preUpdate handler (287-295) hides it below camera height 4.5e6.
- MOON folder `vv-moon` (671-696) is CAMERA/SCREEN-FIXED. position = CallbackProperty(moonCenter) (673); moonCenter (504-511) returns moonAnchor, glided every frame by the anchor updater (639-667) toward cornerSlot(camera).pos. cornerSlot (479-502) places it at a fixed fraction of the view frustum — upper-right, MOON_CORNER_X=0.74 / MOON_CORNER_Y=0.70 (line 459). This is the HUD-companion pattern the task wants for earth-orbit (but at screen-LEFT).
- LUNAR-ORBIT folder `vv-moon-orbit-chip` (879-900) is world-space relative to the Moon: position = ringPointNearestEarth (858-878), a point on the lunar ring, so it tracks moonCenter.

(b) CAPSULE ENTITY + ORBIT ANIMATION:
- Earth capsules come from addSatelliteFromTLE (64-146): real SGP4 ellipse sampled into ICRF `eci[]`, capsule position = CallbackProperty(capsuleAt) (92-97, wired at 103), animated off performance.now()/lapMs (line 91). Billboard art via spaceMarker('capsule',color) (133). The persistent boot capsule (the one the earth-orbit folder rides) is this track from 244-248.
- Lunar capsule `vv-moon-orbit-capsule` (901-922): position = CallbackProperty(ringPoint((performance.now()/LAP_MS)%1)) (904-906), LAP_MS=40000 (818). Ring geometry in addLunarOrbitRing (815-925): ringPoint (821-837), R=LUNAR_RING_R=2.05e6 (467), 18° incl (819), centered on moonCenter (823). This is already the "capsule orbits the Moon" the task references — keep it.

(c) THE THREE TEXT LABELS to drop:
- 'EARTH ORBIT' — space.js:268 (label block 267-278 on vv-earth-orbit-chip).
- 'MOON RECORDS' — space.js:686 (label block 684-695 on vv-moon).
- 'LUNAR ORBIT' — space.js:890 (label block 889-899 on vv-moon-orbit-chip).
(Separate, NOT among the three: per-capsule mission-name labels in addSatelliteFromTLE 118-131, and the 'ILLUSTRATIVE ORBIT' caveat at 910.)

(d) FOLDER GLYPH assignment: owFolderDataUrl(glyph,count) (541-562) renders the folder SVG with one of three glyphs defined at 543-556: 'moon' (disc+craters), 'orbit' (orbit rings), 'capsule'. The earth-orbit chip currently uses the 'capsule' glyph — space.js:261 and again on count refresh at :283. The 'orbit' glyph (rings, 549-552) already exists but is used by the LUNAR orbit chip (884, refreshed 703). So an "earth-orbit glyph" = the existing 'orbit' glyph.

(e) DEPTH-TEST / OCCLUSION:
- All folder chips set disableDepthTestDistance = Number.POSITIVE_INFINITY → never occluded, always drawn on top: earth-orbit chip billboard 264 & label 276; moon chip 681 & 693; moon-orbit chip 887 & 898.
- Capsules are DEPTH-TESTED (default; deliberate per comments 134-140 for Earth capsules and 923-924 for the lunar capsule) so they duck behind the globe/Moon.
- THE BUG: the earth-orbit chip has no behind-globe check, yet it rides a world orbit, so for the far half of every lap it is physically behind Earth but still painted on top (disableDepthTest=Infinity) → "folder shows through the globe". The Moon avoids this because cornerSlot returns clear=false when the sightline is blocked by Earth (489-499) and the anchor updater hides moonPrimRef + lunarEnts (657-661); the earth-orbit chip has only the 4.5e6 height gate (287-295), no clear-check.

**Files**
- `git/space.js` — 64-146 (capsule factory), 230-302 (earth-orbit folder+track), 459/479-511 (HUD slot+anchor), 541-562 (glyphs), 639-667 (moon anchor updater), 671-696 (moon folder), 815-925 (lunar ring+capsule+folder) — Primary. All off-world entities. Earth-orbit world initEarthOrbitWorld; Moon world initLunarWorld; addSatelliteFromTLE; addLunarOrbitRing; cornerSlot/moonCenter HUD pattern; owFolderDataUrl glyphs.
- `git/vegavault.js` — 1668-1671 (OW-EO card arm), 3182-3187 (boot arm init*World), 4344-4363 (marker click), 4386-4394 (OW- click exemption), 4594-4597 (clearAmbientOrbits on nav) — Integration seam only. Boot-arms the two worlds; OW-EO card re-arm; click routing for GEO-OW-EO. No layout change needed if new ents keep gislink GEO-OW-EO.

**Edit plan**

All edits in git/space.js unless noted. Goal: earth-orbit folder becomes a fixed screen-LEFT HUD companion (mirror of the Moon's screen-right HUD) with a small capsule ring around it; keep the Moon's existing orbiting capsule; drop three labels; give earth-orbit the 'orbit' glyph; fix occlusion.

1) FIXED SCREEN-LEFT SLOT (mirror the Moon HUD):
- Near line 459 add EO_CORNER_X (negative, e.g. -0.74) / EO_CORNER_Y and EO_CAM_DIST constants.
- Generalize cornerSlot(camera) (479-502) to cornerSlot(camera, cornerX, cornerY, camDist) — it already multiplies camera.rightWC by MOON_CORNER_X, so a NEGATIVE X yields screen-left. Update the Moon caller (648) to pass MOON_CORNER_X/Y/MOON_CAM_DIST.
- Add module state mirroring moonAnchor/moonShown/lastAnchorMs (470-475): earthOrbitAnchor, earthOrbitShown, lastEOAnchorMs.
- In initEarthOrbitWorld (230-302): REPLACE the chip position CallbackProperty at 256-258 (which reads track.entity.position) with a CallbackProperty that returns earthOrbitAnchor (a new earthOrbitCenter() helper, clone of moonCenter 504-511). Add a scene.preUpdate updater (clone of 639-667) that glides earthOrbitAnchor toward cornerSlot(camera, EO_CORNER_X, EO_CORNER_Y, EO_CAM_DIST).pos and toggles earthOrbitShown + earthOrbitEnts show from slot.clear. DELETE the 4.5e6 height-gate updater (287-295) — slot.clear replaces it.

2) CAPSULE ORBITS THE FOLDER (replace the world-space Earth orbit):
- Write addEarthOrbitRing() modeled on addLunarOrbitRing (815-925): a polyline ring + a capsule (CallbackProperty ringPoint((performance.now()/LAP_MS)%1)) whose ring center is earthOrbitAnchor (as addLunarOrbitRing centers on moonCenter at 823) with a small R. Give the ring, ring-capsule, and chip properties.gislink 'GEO-OW-EO' (chip already has it at 252; match the track's 104 and the lunar ring's 841/903) so taps open the Earth Orbit card. Push these into earthOrbitEnts so they stay persistent.
- DROP the persistent full-Earth SGP4 track minted at 244-248 (it is what makes the folder circle Earth and is the occlusion source). Remove or gate the persistentTleKeys[...] write at 243 accordingly (it exists only to stop showAmbientOrbits doubling that track — see risks).

3) GLYPH: change 'capsule' → 'orbit' at space.js:261 and :283 (owFolderDataUrl('orbit', ...)).

4) DROP THE THREE LABELS: delete the `label:{...}` blocks (keep billboards): earth-orbit chip 267-278; moon chip 684-695; moon-orbit chip 889-899.

5) MOON CAPSULE: no change — vv-moon-orbit-capsule (901-922) already orbits the Moon.

6) OCCLUSION: with step 1+2 the earth-orbit folder is a left HUD that hides via slot.clear instead of drawing through the globe. Keep disableDepthTestDistance=Infinity on the chip billboard (264) so the clear HUD chip isn't clipped by the limb (same as the Moon at 681). Leave the new ring-capsule depth-tested (default spaceMarker billboard) so it ducks if it ever crosses the globe.

7) INTEGRATION (git/vegavault.js): confirm the OW-EO card path at 1668-1671 (showAmbientOrbits({rearm:true}) + flyHome) still behaves; boot arm at 3182-3183 (initEarthOrbitWorld) unchanged; click routing for 'GEO-OW-EO' at 4344-4363 and the OW- exemption at 4386-4394 already handle the chip/ring gislink — no change needed if the new ents carry 'GEO-OW-EO'.

**Risks:** - setEarthVisible (space.js:388-422) hides every entity except ids matching /^vv-(moon|orbit-)/ (line 397). 'vv-earth-orbit-chip' does NOT match, so in the Moon (Earth-hidden) view the earth-orbit HUD folder is hidden while the world track (vv-orbit-...) stays. If the left HUD folder should sit beside the Moon, adjust the regex/ids; new ring/capsule ids must be chosen so exitSpaceMode (973) and clearAmbientOrbits (207-219) don't remove them — keep them in earthOrbitEnts (persistent), never orbitEntities/ambientEntities.
- Dropping the persistent SGP4 track (244-248) changes persistentTleKeys de-dup (176, 229, 243). showAmbientOrbits (157-205) skips TLEs in persistentTleKeys; if the persistent track is gone, the OW-EO card's 5-track world-space set (subject = the orbital regime) will now include what used to be de-duped. Confirm the OW-EO card still reads correctly.
- orbitBoundingSphere/zoomToOrbit (304-337) frame from a real track's _vvEci; the boot folder no longer needs framing, but verify nothing calls zoomToOrbit on the removed persistent track.
- Honesty framing: space.js:7-13 and the D-054 closed-polyline decision treat the Earth orbit as a REAL SGP4 ring (ILLUSTRATIVE but mission-accurate). Replacing it with a decorative mini-ring around a HUD folder is a values change — needs an ADR (docs/DECISIONS.md) per CLAUDE.md.

**Unknowns / owner calls:** - Exact screen-left placement: mirror the Moon's 0.74/0.70 to -0.74/0.70, or a different fraction? And should the earth-orbit folder and the Moon be visible SIMULTANEOUSLY (both HUD corners) or is that visual crowding unacceptable? Owner call.
- Keep or drop the real world-space SGP4 Earth orbit entirely? "capsule orbits it [the folder]" implies replace with a small ring around the fixed folder, but that discards the documented honest-orbit visualization. Confirm intent before deleting 244-248.
- "capsule also orbits the Moon" — read as KEEP the existing vv-moon-orbit-capsule (901-922). Confirm no second capsule is wanted.
- Remove the 4.5e6 height-gate (287-295) in favor of slot.clear, matching the Moon? Assumed yes; confirm the folder should vanish only when the left sightline is blocked, not by zoom depth.
- Should the Moon folder also move (task says "make folders fixed-position") or is it already correct at screen-right? It is already screen-fixed; only its label is dropped.


### R2. Moon rendering + the lunar "arch" (the illustrative lunar-orbit ring) in git/space.js — why its lower arc reads as a second sphere behind the Moon at bottom-left.

**Current state**

GEOMETRY / RADII
- MOON_R = 1.7374e6 m (git/space.js:444) — true lunar radius. The Moon is a single textured sphere: a Cesium `Primitive` built from `EllipsoidGeometry` with radii (MOON_R, MOON_R, MOON_R) (git/space.js:606-629; radii at :609), textured via `MaterialAppearance` → `Material.fromType('Image', {image:'textures/lunar-lroc-1k.jpg'})` (:617-626), `asynchronous:false`. It is baked at the origin; position + tidal-lock orientation ride `moonPrimRef.modelMatrix`, rewritten every frame by the anchor updater (:638-667). In HUD mode the whole world glides to an upper-right corner slot and is shown/hidden as a unit (:657-660).
- LUNAR_RING_R = 2.05e6 m (git/space.js:467), commented "~310 km up — hugs the Moon like LEO hugs Earth."

The ring ("arch") is built in addLunarOrbitRing() (git/space.js:815-925):
- R = LUNAR_RING_R (:818); INCL = 18° (:819, `C.Math.toRadians(18)`).
- ringPoint(frac) (:821-837): plane spanned by u (perp to the Earth→Moon axis) and w (= w0 tilted 18° toward the radial `up`). Full 2π circle of radius R centered on moonCenter().
- SEG = 96 (:838). The ring entity `vv-moon-orbit` is a `polyline` (:839-851): positions from a per-frame CallbackProperty (:843-847), width 2 (:848), material `PolylineGlowMaterialProperty({glowPower:0.15, color:LUNAR_COLOR})` where LUNAR_COLOR = '#C7BFA9' (:849, defined :20). No arcType set → Cesium default GEODESIC.
- A capsule point rides the ring (:901-922) and the "LUNAR ORBIT" folder chip anchors to the ring point nearest Earth (:858-900).

WHY THE LOWER ARC READS AS A SECOND SPHERE
Root cause is the radius ratio, not a code bug. LUNAR_RING_R / MOON_R = 2.05e6 / 1.7374e6 = 1.18. The ring sits only ~313 km (18% of the disc radius) outside the surface. Projected to screen the ring is a near-concentric ellipse whose rim runs just outside the Moon's circular silhouette. The lower-left segment of that ellipse traces a curve parallel to and hugging the Moon's lower-left limb — visually identical to the lit limb of a slightly larger sphere sitting behind the Moon. Three factors compound it:
1) Ratio (certain, depth-independent): even the NEAR (front) lower arc pokes out ~18% past the limb, drawing a limb-concentric crescent.
2) Material: `PolylineGlowMaterialProperty` blooms the 2px line into a soft luminous band (:849), so it reads as a lit edge/atmosphere rather than a thin orbit line.
3) Occlusion of the FAR arc: whether the back half of the ellipse is hidden by the Moon depends on the Moon primitive writing depth. Its appearance is left at `MaterialAppearance` defaults (`translucent` defaults to true → typically no depth-write), while the glow polyline is also translucent. If the far arc is not occluded, the full ellipse paints over the disc, completing the concentric-halo/"second sphere" read. The code comments at git/space.js:923-924 and :714 ASSERT depth-testing hides the far half/pins (D-063 §3), so this factor is contested and needs a runtime check (see unknowns).
The bottom-LEFT specificity: the Moon sits in the upper-right HUD slot with Earth mid-frame; the 18° tilt dips the ring's lower arc toward the frame interior (Earthward/lower-left), which is exactly where the near lower arc protrudes most from behind the disc.

Comparison anchor: the Earth-orbit ring (initEarthOrbitWorld, :230-295; track from real SGP4 in addSatelliteFromTLE, :64-224) does NOT show this because a LEO track is a small fraction of Earth's radius away and Earth's disc is huge — the ring never runs concentric with the limb the way the tight lunar ring does.

**Files**
- `git/space.js` — 444, 467, 606-629, 638-667, 815-925 — Primary. MOON_R (:444), LUNAR_RING_R (:467), Moon primitive+appearance (:606-629), anchor/show updater (:638-667), addLunarOrbitRing with INCL 18deg / ringPoint / glow polyline / capsule (:815-925). All candidate edits land here.
- `git/space.js` — 230-295 — Comparison context: Earth-orbit ring (initEarthOrbitWorld) — why the same polyline pattern does not misread against Earth's large disc.
- `docs/DECISIONS.md` — 2424-2542, 2562-2648 — Read-only context. D-063 (one folder language; the :923-924 'depth-tested far half' claim), D-066 (Troy asked for a close-in ring, cyan pins, mini-Moon beside Earth), D-067 (HUD slot / smaller Moon beyond Earth). Any ring change touches D-066; log an ADR.

**Edit plan**

Do NOT decide — these are the candidate edits, each with exact anchor + change. They are largely independent and can be combined.

OPTION A — Push the ring off the limb (attacks factor 1, the root ratio). git/space.js:467, change `const LUNAR_RING_R = 2.05e6;` to ~2.6e6–2.9e6 (≈1.5–1.67× MOON_R). The ellipse then clears the disc and reads as an orbit, not a limb. Tradeoff: directly contradicts Troy's D-066 ask ("put the orbit closer to the moon like the earth orbits are close to the earth") and the "~310 km up / LEO look" comment; re-opens a settled design point. Also the ring extends further past the disc, using more corner room. Update the two adjacent comments (:467, :810-813) if changed.

OPTION B — Open the ellipse with more tilt (softens factor 1). git/space.js:819, change `const INCL = C.Math.toRadians(18);` to ~35-45°. A more open ellipse reads as a tilted ring rather than a concentric halo. Tradeoff: partial only — near the u-axis crossings (left/right, cos term) the rim still hugs the limb; may push the top/bottom of the ellipse toward the frame edge; still tight because ratio is unchanged.

OPTION C — Make the Moon occlude the far/lower arc (attacks factor 3, most physically-correct). git/space.js:617, change `appearance: new C.MaterialAppearance({ material: ... })` to add `translucent: false` so the Moon writes depth and the back half of the ring (and back pins/capsule) is culled — leaving only a front arc that ducks behind the sphere, which is what "sells the orbit" per the :923-924 comment. Tradeoff: must verify the Image material still renders correctly opaque (opaque render state differs); confirm it does not change the pins'/capsule's current behavior. If the far arc is ALREADY occluded at runtime, this is a no-op and the artifact is purely factors 1+2.

OPTION D — Calm the glow (attacks factor 2, cheap partial). git/space.js:849, lower `glowPower:0.15` toward ~0.05, or replace `PolylineGlowMaterialProperty` with `new C.ColorMaterialProperty(LUNAR_COLOR)` for a crisp thin line. Tradeoff: removes the bloom that mimics a lit limb but does not fix the concentric-with-limb geometry; less "pretty."

OPTION E — Suppress just the occluded/limb-hugging segments (targeted, higher complexity). In the positions CallbackProperty git/space.js:843-847, skip (or, via a per-vertex-color polyline, fade) the segments whose direction is within a small angle of the Moon's limb as seen from the camera (dot(ringPointDir, cameraDir) test). Tradeoff: per-frame cost; a single glow polyline cannot vary alpha per vertex, so fading needs a switch to `PolylineColorAppearance`/per-vertex color or splitting into multiple polylines — a larger change than the one-liners above.

OPTION F — Drop the ring polyline entirely (most reliable removal). Remove the `vv-moon-orbit` entity block git/space.js:839-851 and keep the capsule (:901-922) + "LUNAR ORBIT" folder chip (:879-900). Motion still reads from the moving capsule and the OW-LO bucket/folder is preserved. Tradeoff: reverses Troy's D-066 ring; loses the static orbit diagram.

Recommended pairing to VERIFY first (not to decide): confirm factor 3 empirically (Option C's premise), then the smallest cosmetic fix is likely Option A or C alone. Present A/C/F as the real choices to the owner.

**Risks:** - Options A/B/F reverse or narrow prior owner decisions (D-066 close-in ring; the '~310 km/LEO look' intent). These are design reversals, not bug fixes — owner's call per CLAUDE.md.
- Option C toggles the Moon appearance to opaque; MaterialAppearance opaque uses a different render state. Must confirm the LROC image still textures correctly and that the pins'/capsule's currently-claimed depth behavior (:714, :923-924) is unchanged, not accidentally broken.
- The ring positions are a per-frame CallbackProperty (:843-847) already; Option E adds work to that hot path each frame.
- Any edit must be verified in the real app (Playwright + msedge per CLAUDE.md 'Verify by running'), not from code inspection — the artifact is a pixel-level read.
- Per D-063 §3 add/append: gislink ids are append-only; none of these edits touch ids, but dropping the ring entity (Option F) leaves the OW-LO bucket reachable only via the capsule/folder chip — confirm the OW-LO folder still resolves.

**Unknowns / owner calls:** 1) DEPTH OCCLUSION — the decisive ambiguity. The Moon primitive uses `MaterialAppearance` with no explicit `translucent`/renderState (git/space.js:617), so it inherits the default (translucent=true), which normally does not write depth — implying the ring's far arc is NOT occluded and paints over the disc. But comments at :923-924 and :714 (and D-063 §3) assert depth-testing DOES hide the far half/back pins. These conflict. Resolve by running headless (Playwright + msedge): inspect whether the back arc of `vv-moon-orbit` paints over the Moon disc, and whether a far-side pin is hidden. That determines whether factor 3 is real and whether Option C is needed or a no-op.
2) arcType: the ring polyline sets no arcType (:842-850) → Cesium default GEODESIC, which densifies along the EARTH ellipsoid. At the Moon (~3.8e8 m above Earth's surface) this could subtly warp the ring vs a straight/RHUMB interpolation. With 96 dense short segments the effect is likely small, but it is unverified; if the ellipse looks bowed, add `arcType: C.ArcType.NONE`.
3) Which contribution dominates the actual pixels (ratio vs glow vs non-occlusion) can only be ranked by toggling each in the running app; this recon establishes the mechanism, not the per-factor weighting.
4) Owner intent: Troy explicitly wanted a close-in ring (D-066). Whether "fix" means keep-the-ring-but-declutter (A/B/C/D/E) or remove-it (F) is a product decision, not inferable from code.


### R3. Marker/target color for the Canada LAC record UAR/N81/140-146 renders cyan (#99CCFF) instead of amber

**Current state**

The record UAR/N81/140-146 is an ordinary Earth-located Canada LAC record (source `canada-lac`). It lives in `git/data/uap-canada.json` (case numbers like `UAR/N65/001-036`; real lat/lng, geoPrecision city), which builds to `data/uap-canada.geojson` and loads as the CAN layer (`git/vegavault.js:488`). It has NO per-record color field — record marker hue is chosen strictly PER LAYER (per reporting nation), not per record. space.js is NOT in this record's path; space.js's `#99CCFF` (`LUNAR_PIN_CYAN`, git/space.js:468) is for Apollo/lunar pins and only coincidentally shares the hex.

Color path: `ensureUapLayer` computes the layer hue once — `const css = vvReporterColor(cfg)` (`git/vegavault.js:578`) — and applies it to every entity's billboard at `git/vegavault.js:589` (`color: Cesium.Color.fromCssColorString(css)`). Clusters get the same hue at `git/vegavault.js:534` / `:543`.

`vvReporterColor` (`git/vegavault.js:466-468`) maps `cfg.source` → nation ISO via `VV_SOURCE_REPORTER` (`git/vegavault.js:461-464`: `'canada-lac' → 'CA'`) → `VV_REPORTER_COLORS` (`git/vegavault.js:451-458`). `VV_REPORTER_COLORS.CA = '#99CCFF'` (Anakiwa ice / cyan) at `git/vegavault.js:454`. So every Canada marker and cluster is cyan by design — the "reporting nation = hue" axis split of 2026-07-21 documented at `git/vegavault.js:439-458`.

On selection (`showUapScene`, `git/vegavault.js:726-744`) the target billboard is only scaled to 1.8 and un-gated — it is NOT recolored — so the opened "target" keeps the cyan layer hue. The pulsing target LED added at `git/vegavault.js:761` uses `LED_CYAN = '#99CCFF'`, the identical hex to Canada's marker hue, so a selected Canada record reads entirely cyan (glyph + LED share the color), whereas a US record's amber glyph contrasts against the cyan/green LED.

**Files**
- `git/vegavault.js` — 451-458 — VV_REPORTER_COLORS table — CA:'#99CCFF' at line 454 is the exact color to change to '#FFB000'
- `git/vegavault.js` — 461-468 — VV_SOURCE_REPORTER maps 'canada-lac'→'CA'; vvReporterColor resolves the layer hue
- `git/vegavault.js` — 578-589 — ensureUapLayer applies vvReporterColor as billboard.color per marker (line 589)
- `git/vegavault.js` — 530-543 — styleUapCluster applies the same vvReporterColor to the cluster folder (line 534/543)
- `git/vegavault.js` — 726-744 — showUapScene selection block — scales target but does NOT recolor it; alternate fix site if selection-only amber is wanted
- `git/vegavault.js` — 488 — CAN layer fallback color '#99CCFF' — keep in sync
- `git/vegavault.js` — 3208 — Canada nation-folder pin color '#99CCFF' — keep in sync
- `git/data/uap-canada.json` — 1 — Source data for the record; confirms canada-lac source, no per-record color field
- `git/space.js` — 468 — LUNAR_PIN_CYAN '#99CCFF' — same hex, unrelated to Canada; do not touch

**Edit plan**

Single controlling change: in `VV_REPORTER_COLORS` at `git/vegavault.js:454`, change `CA: '#99CCFF',` to `CA: '#FFB000',`. This is the one source of truth feeding both the per-marker billboard tint (line 589 via `vvReporterColor`) and the cluster tint (line 534), so it turns every Canada marker, cluster, and the selected target amber (same as US).

For visual consistency (these do not drive the target glyph but would otherwise leave Canada's source folder/fallback cyan), keep the two other Canada-specific `#99CCFF` in sync: the CAN layer fallback `color` at `git/vegavault.js:488`, and the Canada nation-folder pin `color` in `VV_SOURCE_FOLDERS` at `git/vegavault.js:3208` (`{ iso: 'CA', gislink: 'GEO-CA', ... color: '#99CCFF', keys: ['canada-lac'] }`).

Do NOT touch the other `#99CCFF` occurrences — they are unrelated: `UAP_DOMAIN_COLORS.sea` (`git/vegavault.js:344`), `LED_CYAN` (`git/vegavault.js:761`), and `LUNAR_PIN_CYAN` (`git/space.js:468`).

**Risks:** Setting CA to #FFB000 makes Canada visually identical to the US (both amber), which reverses part of the deliberate 2026-07-21 "reporting nation = distinct hue" decision documented in-code at git/vegavault.js:439-458 (the D-047 axis split: position=where it happened, color=who filed it). CLAUDE.md invariant #5 and the "read DECISIONS before fixing what looks wrong" warning apply — this is exactly the kind of change that was chosen on purpose. Also note the collision that likely triggered the report: Canada's marker hue #99CCFF equals LED_CYAN #99CCFF (line 761), so the target LED gives no contrast on a Canada glyph; changing CA to amber fixes that as a side effect.

**Unknowns / owner calls:** "Amber like the others" is ambiguous: the ONLY amber nation today is the US (war-gov + blue-book); FR/IT/GB/CL each keep their own distinct hue. So literally the ask is "amber like the US." Owner must decide between two readings: (a) Canada should permanently match US amber → change VV_REPORTER_COLORS.CA (line 454), reversing the per-nation identity for Canada; or (b) the SELECTED target should be amber for every nation (nation hue only for unselected/cluster markers) → instead recolor target.billboard.color in the selection block (git/vegavault.js:727-732) and restore it in hideActiveUapMarker; or (c) the real complaint is only the cyan-glyph/cyan-LED collision → change LED_CYAN (line 761) or Canada's hue to break the #99CCFF overlap. Confirm intent before editing, since (a) undoes a documented decision.


### R4. Relocate the four app-chrome buttons (About / DL App / Help / Terms) into the Catalogue card's title bar, and delete both footer instances (globe-pane mirror + catalog-card footer row).

**Current state**

The four buttons exist in exactly TWO places (grep across the repo, excluding the built vegavaultwiki.html, confirms only these two source files carry them).

CATALOG-CARD FOOTER (wiki side) — `wiki-folder/tiddlers/$__custom_floating-footer.tid`:
- `inject()` at lines 52-91 finds the Catalogue frame (`findCatalogueFrame()`, lines 44-50, matches `.tc-tiddler-frame[data-tiddler-title="Catalogue"]`), ensures/creates `.vv-card-footer` (lines 55-60), then builds a `<div class="vv-cat-links">` (line 61-62) whose innerHTML is the four `<button class="ff-btn">` — About `data-action="about"` (64-66), App `data-action="get-app"` with a download SVG (67-70) [this is the "DL App" button], Help `data-action="help"` (71-73), Terms `data-action="terms"` (74). Row-level click handler at 76-89 maps actions to `sendToParent('open-about-modal' | 'open-getapp-modal' | ('open-chat',{chips:'help'}) | 'open-terms-modal')`. `footer.appendChild(row)` at line 90. Re-injection is driven by a MutationObserver on `.tc-story-river` (init(), lines 93-97); guard at line 54 (`frame.querySelector('.vv-cat-links')`).
- Styling: `$__custom_stylesheet_vegavault.tid` — `.vv-cat-links` (bare, NOT scoped) lines 13178-13185 (`flex:0 0 100%` full-width sub-row); `.vv-card-footer .ff-btn` lines 13222-13255 (amber-phosphor pill recipe); hidden when folded (13165-13167) and when chat open (`body.vv-chat-open .vv-card-footer` 13173-13175).

GLOBE-PANE MIRROR (shell side) — `git/index.html`:
- DOM `#vv-globe-links` (lines 3002-3018). First row `.vv-globe-links-row` (3006-3011) = content links (Institutions/Research Library/Get Involved/In the News) — KEEP. Second row `.vv-globe-links-row` (3012-3017) = the four app-chrome buttons About/App/Help/Terms with `data-glink="about|get-app|help|terms"` — this is the globe-pane instance to remove.
- Styling: `#vv-globe-links` + `.vv-globe-links-row` + `.ff-btn` at lines 3583-3620 (flex-column of two rows, own amber recipe restated for the shell).
- Behavior/handlers: `wireGlobeLinks()` IIFE (4991-5022) shows the strip only while `#chat-panel.open` (sync at 4995-4997) and routes clicks (switch 5005-5020). The four cases to remove: `about`→post('open-about-modal') 5015, `get-app`→post('open-getapp-modal') 5016, `help`→post('open-chat',{chips:'help'}) 5017, `terms`→post('open-terms-modal') 5018.
- Parent receiver: `window.addEventListener('message')` at 4251-... handles `open-getapp-modal`(4254→openGetApp()), `open-terms-modal`(4255), `open-about-modal`(4258). These MUST STAY — the relocated title-bar buttons still postMessage these to the parent.

CATALOG TITLE BAR (the move target) — `wiki-folder/tiddlers/$__custom_ViewTemplate_custom-title.tid` renders, for every card, `<div class="tc-tiddler-title custom-title-bar"><div class="tc-titlebar">` containing `<button class="tc-titlebar-fold-area">`(icon+`<h2 class="tc-title home-title">`, opened line 30, closed `</$button>` line 193) then `<span class="tc-tiddler-controls">`(edit/save/share/close, lines 194-200). Catalogue tiddler is `Catalogue.tid` (custom-title "Catalog", geo-code WORLD; footer comment at lines 15-16 points to floating-footer). Title-bar CSS: `.tc-titlebar` is `display:flex; align-items:center; height:24px; overflow:hidden` (stylesheet 1879-1895); `.tc-titlebar-fold-area` has `flex:1` (2000-2008); `.tc-tiddler-controls` `margin-left:auto; flex-shrink:0` (2245-2255); Catalogue's close button is force-hidden (2304-2306), and save/share are ViewTemplate-guarded off for Catalogue (custom-title.tid 197-198), so the controls cluster on the Catalogue card is nearly empty.

**Files**
- `wiki-folder/tiddlers/$__custom_floating-footer.tid` — 52-91 (inject); 9-25 (comment); 44-50 (findCatalogueFrame); 93-97 (observer) — Catalog-card footer injector to retarget onto the title bar
- `git/index.html` — 3002-3018 (globe-links DOM); 3012-3017 (row to remove); 3583-3620 (globe CSS); 4991-5022 (wireGlobeLinks); 5015-5018 (cases to remove); 4251-4258 (parent handlers — KEEP) — Globe-pane mirror DOM + click routing to delete the four buttons from
- `wiki-folder/tiddlers/$__custom_ViewTemplate_custom-title.tid` — 28-29 (titlebar open); 30/193 (fold-area button); 194-200 (controls) — Shared title-bar template — the .tc-titlebar mount target structure
- `wiki-folder/tiddlers/Catalogue.tid` — 1-16 — The Catalogue (WORLD) tiddler whose title bar receives the buttons
- `wiki-folder/tiddlers/$__custom_stylesheet_vegavault.tid` — 13178-13185 (.vv-cat-links); 13222-13255 (.vv-card-footer .ff-btn); 1879-1895 (.tc-titlebar); 2000-2008 (fold-area); 2245-2255 (controls); 2304-2306 (Catalogue close hidden) — CSS: re-scope bare .vv-cat-links and add title-bar .ff-btn styling
- `wiki-folder/tiddlers/$__custom_region-pills.tid` — 505-520 — Also creates .vv-card-footer (ensureCardFooter) — unaffected, footer still holds region pills

**Edit plan**

1) MOVE THE MOUNT (wiki) — `$__custom_floating-footer.tid`, `inject()` lines 52-91. Replace the footer lookup/creation (lines 55-60) and the final append (line 90). Keep the `row` build + click handler (61-89) UNCHANGED. New body: after the `.vv-cat-links` guard (line 54), do `var titlebar = frame.querySelector('.tc-titlebar'); if (!titlebar) return;` (the title bar always renders — never create it). Then at the end, insert the row as a DIRECT child of `.tc-titlebar` BEFORE the controls cluster so it can't nest inside the fold-area button (which would toggle fold): `var controls = titlebar.querySelector('.tc-tiddler-controls'); if (controls) titlebar.insertBefore(row, controls); else titlebar.appendChild(row);`. The MutationObserver (init, 93-97) already re-injects on title-bar re-render (fold reads isFolded); the guard at line 54 keeps it idempotent. Update the header comment block (9-25) which currently says "the CATALOGUE CARD's footer / .vv-card-footer band" to state the buttons now ride in the Catalogue title bar.

2) NEW TITLE-BAR CSS (wiki) — `$__custom_stylesheet_vegavault.tid`. (a) The bare `.vv-cat-links` rule at 13178-13185 (`flex:0 0 100%`) will now leak into the title bar and force a 100%-width row inside a 24px flex bar — re-scope it to `.vv-card-footer .vv-cat-links` OR override it. (b) Add title-bar-scoped rules since `.vv-card-footer .ff-btn` (13222-13255) no longer matches: add `.tc-titlebar .vv-cat-links { display:flex; gap:4px; align-items:center; flex:0 0 auto; margin-left:auto; overflow:hidden; }` and `.tc-titlebar .ff-btn { … }` replicating the pill recipe (height:20px, 0 8px padding, 10px Chakra Petch 600 uppercase, amber colors, radius 3px) plus `:hover`, mirroring the globe recipe at index.html 3603-3619. Scope tight to `.tc-tiddler-frame[data-tiddler-title="Catalogue"] .tc-titlebar` if you want them Catalogue-only at the CSS layer (the JS already injects only there). Consider `.tc-titlebar-fold-area{flex:0 1 auto}` on the Catalogue card so the title stops hogging space and the buttons don't get shoved fully right.

3) REMOVE GLOBE-PANE INSTANCE (shell) — `git/index.html`: delete the entire second `<div class="vv-globe-links-row">…</div>` block (lines 3012-3017); keep the first row (3006-3011). Update the "Two NEAT ROWS" comment at 3003-3005 to "one row" (and optionally simplify `#vv-globe-links{flex-direction:column}` at 3590 now that a single row remains — not required). In `wireGlobeLinks()` delete the four switch cases at 5015-5018 (`about`/`get-app`/`help`/`terms`); keep `research`(5006)/`news`(5007)/`involved`(5008-5014)/`institutions`(5019).

4) DO NOT TOUCH: the parent `message` handler cases `open-getapp-modal`/`open-terms-modal`/`open-about-modal` (index.html 4254-4258) and `openGetApp()` — the relocated buttons still post those. Leave `body.vv-chat-open .vv-card-footer{display:none}` (stylesheet 13173) — the footer still holds region pills.

**Risks:** See risks field.

**Unknowns / owner calls:** Verify by running (Playwright + msedge) that with `#chat-panel.open` the Catalogue title bar stays uncovered — the terminal is `.chat-panel{bottom:0; height:234px}` (index.html 2310-2321), a bottom strip, so the top title bar should remain visible/clickable; confirm the Catalogue card is scrolled such that its title bar isn't itself under the strip. Owner decision: should the relocated buttons stay Catalogue-only, or should the title-bar treatment apply to other cards too (the ViewTemplate is shared, but the JS injector is Catalogue-scoped — keep it Catalogue-only unless told otherwise). Also confirm desired left/right placement within the title bar (before vs after controls; centered vs right-aligned) — editPlan assumes right-aligned before the near-empty controls cluster. The "DL App" wording in the task maps to the existing button labeled "App" (`data-action/get-app` → openGetApp download modal); confirm the label text should read "App" (current) vs "DL App".


### R5. Chatbot header row — insert Get Involved / Research Library / Institutions / In the News between mascot and close button (git/index.html)

**Current state**

CHAT HEADER (insertion target): git/index.html:3400-3404. The `#chat-panel` header is `.chat-header` (3401) with exactly two children — the mascot SVG `<svg class="chat-header-mascot">` (3402) and the close button `<button id="chat-close" class="chat-close">✕</button>` (3403). `.chat-header` CSS at 2361-2378 is `display:flex; align-items:center; justify-content:space-between` — space-between assumes two children (mascot hard-left, close hard-right). Mascot has `pointer-events:none` (2581). Panel width is 380px desktop (`.chat-panel` width, 2317), pinned to the wiki-pane rect by positionPanel().

WHERE THE FOUR ITEMS LIVE TODAY: They exist in TWO places.
(1) PRIMARY — the Catalogue card region-pills in the wiki: wiki-folder/tiddlers/$__custom_region-pills.tid. Institutions pill → `announce('INST-INDEX')` (599); Research Library pill → `postToParent({type:'show-research-panel', scope:'national', stateAbbr:'', stateName:'', orgs:null})` (603-608); In the News pill → `postToParent({type:'show-news-panel', scope:'national',...})` (490-495); Get Involved → `makeGroup(...,'Get Involved',...)` communities-finder dropdown (551). NOTE: the floating-footer tiddler ($__custom_floating-footer.tid) holds ONLY the app-chrome row (About/App/Help/Terms), not these four.
(2) MIRROR in the shell — `#vv-globe-links` at git/index.html:3002-3018, a globe-pane strip shown ONLY while the chat terminal is open (the terminal covers the wiki footer). Row 1 (3006-3011) is exactly the four content buttons `<button class="ff-btn" data-glink="institutions|research|involved|news">`; row 2 (3012-3017) is the app-chrome buttons. CSS: `#vv-globe-links` 3583-3620, `.ff-btn` recipe scoped `#vv-globe-links .ff-btn` at 3603-3618 (height 20px, padding 0 8px, font 600 10px Chakra Petch, uppercase, amber-on-dark).

HANDLERS for the four (the delegated switch in the `wireGlobeLinks` IIFE, git/index.html:4991-5022; click bound only to `#vv-globe-links` at 4998; switch at 5005-5020):
- institutions → `window.flyToGislink('INST-INDEX')` (5019). flyToGislink defined git/vegavault.js:4570, exposed `window.flyToGislink=` at vegavault.js:4669. Flies globe to the institutions index marker.
- research → `window.postMessage({type:'show-research-panel', scope:'national', stateAbbr:'', stateName:'', orgs:null}, origin)` (5006). Opens the Research Library board panel.
- involved → `window.vvCloseChat()` then `sendToWiki('open-get-involved')` (5008-5014). Closes the terminal, tells the wiki frame to open+scroll the Catalogue's Get Involved band. vvCloseChat exposed at index.html:9972; sendToWiki is a hoisted fn at index.html:4968.
- news → `window.postMessage({type:'show-news-panel', scope:'national', stateAbbr:'', stateName:''}, origin)` (5007). Opens the In the News board panel.

DRAG GOTCHA: `.chat-header` is a FAB drag handle. Its pointerdown listener (git/index.html:10644-10651) starts a drag + calls setPointerCapture on the header for any target EXCEPT `#chat-close` (guarded at 10646). Any new button placed inside the header must be excluded the same way or its press will be captured by the header.

**Files**
- `git/index.html` — 3401-3404 — Insertion target: .chat-header (mascot 3402, close 3403) — add the four-button nav row between them
- `git/index.html` — 3002-3018 — Current mirror of the four items (#vv-globe-links content row 3006-3011); source of the reusable data-glink markup; candidate for dedupe removal
- `git/index.html` — 4991-5022 — wireGlobeLinks IIFE — the delegated data-glink click switch (5005-5020) with the exact open-handler for each item; rebind to also cover .chat-header-nav
- `git/index.html` — 3583-3620 — .ff-btn visual recipe (scoped to #vv-globe-links); broaden selector to .chat-header-nav and add .chat-header-nav container CSS
- `git/index.html` — 10644-10651 — chat-header pointerdown drag handler; add .chat-header-nav to the drag-exclusion guard at 10646 alongside #chat-close
- `git/index.html` — 2310-2378 — .chat-panel width 380px (2317) and .chat-header flex/space-between (2361-2378) — governs whether four pills fit on one row
- `git/vegavault.js` — 4570,4669 — flyToGislink defined and exposed as window.flyToGislink (institutions handler target)
- `wiki-folder/tiddlers/$__custom_region-pills.tid` — 490-608 — PRIMARY source of the four items as Catalogue-card pills; confirms handler parity (announce INST-INDEX, show-research-panel, show-news-panel, Get Involved group)
- `wiki-folder/tiddlers/$__custom_floating-footer.tid` — 63-89 — Catalogue footer app-chrome buttons only (About/App/Help/Terms) — confirms the four content items do NOT live here

**Edit plan**

All edits in git/index.html. Reuse the existing `data-glink` handler — no new open logic needed.

1) MARKUP — insert between line 3402 (mascot) and line 3403 (close), inside `.chat-header`. Add one flex row carrying the four buttons in the requested order, reusing the existing `data-glink` contract so the switch applies verbatim:
   `<div class="chat-header-nav">`
   `  <button type="button" class="ff-btn" data-glink="involved">Get Involved</button>`
   `  <button type="button" class="ff-btn" data-glink="research">Research Library</button>`
   `  <button type="button" class="ff-btn" data-glink="institutions">Institutions</button>`
   `  <button type="button" class="ff-btn" data-glink="news">In the News</button>`
   `</div>`

2) CLICK HANDLER — in the `wireGlobeLinks` IIFE (4991-5022): the delegated click at 4998 (`strip.addEventListener('click', fn)`) currently only binds `#vv-globe-links`. Extract the callback (the `function(e){ const btn=e.target.closest('.ff-btn'); ... switch(act){...} }` at 4998-5021) into a named function, then bind it to BOTH the strip and the header nav, e.g. add `const nav=document.querySelector('.chat-header-nav'); if(nav) nav.addEventListener('click', onGlinkClick);`. The switch (5005-5020) already reads `data-glink` and calls window.flyToGislink / postMessage / vvCloseChat+sendToWiki — all in scope at this point via lazy `window.` lookups and the hoisted sendToWiki, so it works unchanged for the header buttons.

3) CSS — near the `#vv-globe-links` block (3583-3620): add `.chat-header-nav { display:flex; gap:4px; align-items:center; flex-wrap:nowrap; min-width:0; }` and broaden the `.ff-btn` visual recipe to reach the header by changing the selector at 3603 from `#vv-globe-links .ff-btn` to `#vv-globe-links .ff-btn, .chat-header-nav .ff-btn` (and the `:hover` at 3615 likewise). Because `.chat-header` is `justify-content:space-between`, the new middle child sits between mascot (left) and close (right); if mascot+nav should stay grouped left, wrap the mascot and `.chat-header-nav` in a single left flex container instead.

4) DRAG GUARD — in the header pointerdown listener at git/index.html:10646, add a sibling to the existing `#chat-close` guard: `if (e.target.closest('.chat-header-nav')) return;` so pressing a nav button never starts a FAB drag or captures the pointer.

5) (Owner call) Remove the now-duplicate content row `#vv-globe-links` rows at 3006-3011 (leave the app-chrome row 3012-3017). That mirror row is visible only while the chat is open — the exact state in which the new header nav is also visible — so it becomes redundant. Leaving it duplicates the four items. Flagged, not assumed.

**Risks:** HORIZONTAL FIT is the main risk: .chat-panel is 380px wide (2317). Four uppercase Chakra Petch pills — "Research Library" is widest — plus the 32px mascot and the close X will very likely overflow one non-wrapping row on desktop. Mitigations (owner call): shorten labels, drop to ~9px font, icon-only, or allow wrap on narrow panels (mobile is a full-width bottom sheet, so it has more room). LAYOUT: .chat-header uses justify-content:space-between assuming two children; adding a third (the nav) puts it in the middle rather than adjacent to the mascot — if mascot+nav should read as one left group, wrap them together. DRAG: without edit-plan step 4 the header's pointer-capture will swallow nav-button presses (same failure the #chat-close guard already prevents). DEDUP: if the #vv-globe-links content row (3006-3011) is left in place, the four items appear twice whenever the chat is open.

**Unknowns / owner calls:** 1) Fit/labels: task-stated order is Get Involved / Research Library / Institutions / In the News (differs from the current mirror order Institutions / Research Library / Get Involved / In the News); confirm order and whether labels may be shortened to fit 380px. 2) Whether to remove the now-redundant content row from #vv-globe-links (3006-3011). 3) Get Involved's handler closes the chat (vvCloseChat) then opens the wiki band — confirm that closing the terminal is still desired when the button is launched from inside the terminal's own header. 4) Whether the header binding should reuse the existing wireGlobeLinks switch (recommended) or get its own duplicate handler.


### R6. Edit ("suggest-edit" pencil) button on every card — all render sites

**Current state**

The per-card "Edit" control is the pencil button $:/custom/ui/Buttons/suggest-edit, NOT TiddlyWiki's core edit button. It opens the Oracle chat in correction/addition mode via a tm-open-edit-chat message.

DEFINITION (button + pencil SVG): wiki-folder/tiddlers/$__custom_ui_Buttons_suggest-edit.tid — <$button class="tc-btn-invisible tc-suggest-edit-button" tooltip="Edit"> at line 29, pencil <svg> at line 31, <$action-sendmessage $message="tm-open-edit-chat" ...> at line 30. Tagged $:/tags/ViewToolbar (line 6); self-guards OUT of the SearchResults card via !title[$:/custom/SearchResults] at line 28 — so it renders on every card EXCEPT search results.

RENDER SITES (two title templates, each EXPLICITLY transcludes the button; neither iterates $:/tags/ViewToolbar, so the ViewToolbar tag is vestigial — the two transclusions put the pencil on cards):
- Site A (primary card template) — wiki-folder/tiddlers/$__custom_ViewTemplate_custom-title.tid line 196: {{||$:/custom/ui/Buttons/suggest-edit}} inside <span class="tc-tiddler-controls"> (opened line 194; stale comment line 195). Filter at line 26 covers record cards (UAPRecord), institution cards (Institution), region/country/state/county cards (geo-code/county/RegionalOffice/CountyOffice), Applied Research cards, and the Catalogue (geo-code WORLD). Fires on essentially all real cards.
- Site B (fallback title template) — wiki-folder/tiddlers/$__core_ui_ViewTemplate_title.tid line 55: {{||$:/custom/ui/Buttons/suggest-edit}}{{||...save-tiddler}}{{||...share-tiddler}}{{||$:/core/ui/Buttons/close}}. Filter at line 27 is the complement (!has[custom-title]!has[geo-code]!tag[UAPRecord]!tag[Institution]) — any non-card tiddler in the story river. Rare in prod (StoryList=[[Catalogue]]) but still a render site.

BUILD-SCRIPT NOTE (important): wiki-folder/build-local.ps1 hides the OLD core edit button $:/core/ui/Buttons/edit (visibility->hide lines 29 & 201-205; tag stripped line 24) and Create-ProductionCustomTitle (lines 174-188) regex-strips {{||$:/core/ui/Buttons/edit}} from custom-title. BUT custom-title now contains {{||$:/custom/ui/Buttons/suggest-edit}}, not that string — so the regex at line 185 is a DEAD no-op and the suggest-edit pencil is NOT hidden by the production build; it ships to prod. Removal must be done at the SOURCE templates, not the build script.

DOWNSTREAM (wired to the button, NOT render sites; go dead-but-harmless after removal): wiki-folder/tiddlers/$__custom_parent-action-bridge.tid lines 84-95 forwards tm-open-edit-chat -> parent open-chat chips:edit; git/index.html per-card edit chat flow (editContext line 9819-9821; chips==='edit' branch lines 10336-10404). CSS: $__custom_stylesheet_vegavault.tid line 2294 (folded-card visibility) and 13826-13840 (icon color) become dead selectors. Built artifact git/vegavaultwiki.html (e.g. line 6958) is regenerated by build-local.ps1.</parameter>
<parameter name="files">[{"path": "wiki-folder/tiddlers/$__custom_ui_Buttons_suggest-edit.tid", "lines": "28-33", "role": "Button definition: pencil SVG + tm-open-edit-chat action; tagged $:/tags/ViewToolbar; self-excludes SearchResults. Optional delete."}, {"path": "wiki-folder/tiddlers/$__custom_ViewTemplate_custom-title.tid", "lines": "194-200", "role": "PRIMARY render site A: line 196 transcludes the pencil into tc-tiddler-controls on all record/institution/region/county/research/Catalogue cards. Delete line 196."}, {"path": "wiki-folder/tiddlers/$__core_ui_ViewTemplate_title.tid", "lines": "48-55", "role": "Fallback render site B: line 55 transcludes the pencil on non-card tiddlers. Delete the suggest-edit segment of line 55."}, {"path": "wiki-folder/build-local.ps1", "lines": "174-188, 24-30, 201-212", "role": "Production build hides the OLD core edit button; its Create-ProductionCustomTitle regex targets $:/core/ui/Buttons/edit which is no longer in custom-title: DEAD no-op, does NOT hide the suggest-edit pencil, which ships to prod."}, {"path": "wiki-folder/tiddlers/$__custom_stylesheet_vegavault.tid", "lines": "2294, 13826-13840", "role": ".tc-suggest-edit-button CSS (folded-card visibility + icon color): becomes dead selectors after removal; optional cleanup."}, {"path": "wiki-folder/tiddlers/$__custom_parent-action-bridge.tid", "lines": "84-95", "role": "Downstream, not a render site: forwards tm-open-edit-chat to the parent as open-chat chips:edit."}, {"path": "git/index.html", "lines": "9819-9821, 10336-10404", "role": "Downstream, not a render site: parent shell per-card edit chat flow (editContext). Dead but harmless after removal."}, {"path": "git/vegavaultwiki.html", "lines": "6958", "role": "Built artifact containing the button; regenerated by build-local.ps1 - do not hand-edit."}]

**Edit plan**

Remove the Edit pencil from ALL cards by deleting the two explicit transclusions (both required; editing only custom-title leaves the pencil on non-card tiddlers via the core title override):

1. wiki-folder/tiddlers/$__custom_ViewTemplate_custom-title.tid line 196 — delete the whole line `{{||$:/custom/ui/Buttons/suggest-edit}}`. Keep save/share/close lines 197-199. Optionally fix stale comment line 195 ("edit, star, share, close" -> "star, share, close").

2. wiki-folder/tiddlers/$__core_ui_ViewTemplate_title.tid line 55 — delete only the leading `{{||$:/custom/ui/Buttons/suggest-edit}}` segment, keeping `{{||$:/custom/ui/Buttons/save-tiddler}}{{||$:/custom/ui/Buttons/share-tiddler}}{{||$:/core/ui/Buttons/close}}`.

3. Optional cleanup (not needed for the button to vanish, since nothing iterates the ViewToolbar tag once transclusions are gone): delete definition wiki-folder/tiddlers/$__custom_ui_Buttons_suggest-edit.tid; remove dead .tc-suggest-edit-button CSS (stylesheet line 2294 selector + block 13826-13840); remove the dead Create-ProductionCustomTitle handling in build-local.ps1 (lines 174-188 and its call at line 212) since it targets a string that no longer exists.

4. Rebuild via wiki-folder/build-local.ps1 from PowerShell (bash can fail silently per CLAUDE.md), then confirm `{{||$:/custom/ui/Buttons/suggest-edit}}` and `tc-suggest-edit-button` are absent from git/vegavaultwiki.html.

Minimal change = steps 1 and 2.

**Risks:** Two sites must both change; editing only custom-title.tid leaves the pencil on any tiddler rendered by the core title override (site B). Removing the definition tiddler is safe ONLY because neither title template iterates $:/tags/ViewToolbar (both use explicit transclusion) — verified. The button def already self-excludes SearchResults, so removal has no effect there. Removing the pencil orphans the tm-open-edit-chat -> open-chat(chips:edit) -> editContext path (parent-action-bridge + index.html); it goes dead without erroring. The button's own doc comment and the folded-visibility CSS (stylesheet line 2294) note the title-bar control cluster keeps constant width so the title stays centered on fold/unfold — removing one control shifts cluster width, so verify title centering on folded vs expanded cards afterward. Must rebuild via build-local.ps1 from PowerShell and confirm the string is gone from git/vegavaultwiki.html.

**Unknowns / owner calls:** Whether the downstream edit-chat flow (parent-action-bridge handler + index.html editContext branch) should also be removed or left dormant — owner call; leaving it is harmless. Whether the dead Create-ProductionCustomTitle block and the $:/core/ui/Buttons/edit hide steps in build-local.ps1 should be cleaned up now (they target a string that no longer exists) or left alone. The task's "edit button on all cards" is the suggest-edit pencil — the only per-card edit affordance; the core $:/core/ui/Buttons/edit is already hidden in production and no longer transcluded anywhere.


### R7. Removing the "explore the statistics" chat affordance and the off-world stats section

**Current state**

TWO SEPARATE THINGS, in two files.

A) "Explore the statistics" — a chat quick-start button (residual predecessor feature). Everywhere it appears, all in git/index.html:
- git/index.html:3410 — the button itself, one of 4 in the `.chat-quickstart` grid (grid spans 3408-3413): `<button type="button" class="chat-quickstart-btn" data-quickstart="data" data-prompt="Which countries have the most UAP records, and from which sources?">…Explore the statistics</button>`.
- git/index.html:10202 — `CANNED_TEXT.data`: the instant reply text the button renders ("Every region card - world, country, and subregion - has a dashboard of its records…"). CANNED_TEXT block is 10200-10204.
- git/index.html:10207 — `const QUICKSTART_CANNED = { resources: 1, data: 1, howto: 1, report: 1 };` — the `data:1` entry flags it for the instant-canned path.
- git/index.html:10210-10227 — `handleQuickstart(key, prompt)` renders `CANNED_TEXT[key]`; wired via delegated click at 10735-10745 (`btn.dataset.quickstart` → handleQuickstart).
The button is the ONLY user-visible occurrence; the "statistic" hit in git/vegavaultwiki.html:7120 is an unrelated TiddlyWiki core tiddler ("Displays performance statistics…"), not this button. The chat panel is itself marked "Vessel: hidden — FC assistant disabled" (index.html:3399) but launchOnboarding still opens it on load.

B) The off-world "stats" section — the `.vv-region-dash` panel on region cards (Earth Orbit / Lunar Orbit / Moon Records buckets; there is no separate "record card" stats section — individual record cards built by cardBody() have no stats block).
- Renderer: wiki-folder/tiddlers/$__custom_vega-dashboard.tid, function `render(mount, row)` at lines 301-332. This is what fills `.vv-region-dash`. Branching:
  · line 305: `row.geo_code === 'WORLD'` → nation grid (Catalog).
  · line 316: `row.level === 'country'` → subregion grid (header "Records by …").
  · lines 327-331 (else): subregion AND off-world → `mount.style.display='none'` — NO stats panel. Header comment at 24-25 states the intent: "Subregion/off-world cards: nothing."
- Off-world regions carry `level:'subregion', parent:'WORLD'` (scripts/build-regions.mjs:178-184, esp. line 180), so they are NOT `level==='country'` and fall straight into the collapse else-branch.
- The `.vv-region-dash` mount is nonetheless INJECTED into every materialized region card body (off-world included) at wiki-folder/tiddlers/$__custom_parent-message-handler.tid:1454 inside `ensureRegionTiddler`; it briefly shows "Loading stats…" (vega-dashboard.tid:403) before the renderer hides it. The reports table `.vv-region-reports` is injected on the next line (1455).
- `injectTitleCount` (vega-dashboard.tid:278-296, called at 408) appends the bare record count `| N` to the off-world title bar — that is the title count, distinct from the stats panel.

CRITICAL: the off-world stats section is ALREADY suppressed (display:none) by the renderer. There is no VISIBLE off-world stats section to remove — only a hidden, empty `.vv-region-dash` div that flashes "Loading stats…" then collapses.

**Files**
- `git/index.html` — 3410 (button); 3408-3413 (quickstart grid); 10202 (CANNED_TEXT.data); 10207 (QUICKSTART_CANNED.data); 10210-10227 (handleQuickstart); 10735-10745 (delegated click) — Holds the 'Explore the statistics' affordance — button + its canned-reply machinery. Direct edit target.
- `wiki-folder/tiddlers/$__custom_vega-dashboard.tid` — 301-332 (render/branch); 305 WORLD; 316 country; 327-331 else=collapse off-world; 24-25 & 403 (Loading stats); 278-296/408 (title count) — The renderer that decides the stats panel. Off-world already hits the collapse else-branch; documents the branching. Likely no edit needed here.
- `wiki-folder/tiddlers/$__custom_parent-message-handler.tid` — 1448-1455 (ensureRegionTiddler body); 1454 (.vv-region-dash inject); 1455 (.vv-region-reports); 1508-1514 (off-world falls through like any region) — Injects the hidden stats mount into off-world region cards. Edit line 1454 to gate on non-OW to fully remove the mount. Requires wiki rebuild.
- `scripts/build-regions.mjs` — 178-184 (off-world defs, level:'subregion' at 180); 164-177 (rationale) — Context: proves off-world regions are level 'subregion' → why the renderer already collapses their stats. No edit.

**Edit plan**

A) Remove "Explore the statistics" everywhere (git/index.html — direct edit, no rebuild):
1. Delete the whole button element at git/index.html:3410 (`data-quickstart="data"` … "Explore the statistics"). The grid at 3408-3413 then holds 3 buttons; `.chat-quickstart` is `grid-template-columns:1fr` (3346) so no layout fix needed.
2. Remove the now-dead `data:` entry from `CANNED_TEXT` (git/index.html:10202) and drop `data: 1,` from `QUICKSTART_CANNED` (git/index.html:10207). handleQuickstart needs no change (it only ever runs for keys that still have a button). Optionally trim the CANNED_TEXT header comment (10196-10199) so it no longer enumerates a "data"/statistics button.

B) Off-world stats section — the branch that decides it is vega-dashboard.tid render():
- No renderer change is required for correctness: off-world already lands in the collapse else-branch (vega-dashboard.tid:327-331) because build-regions.mjs:180 gives them level 'subregion'. The visible outcome ("no stats on off-world") is already met.
- To actually STOP EMITTING the hidden panel specifically on off-world cards (removes the empty div + the "Loading stats…" flash), edit wiki-folder/tiddlers/$__custom_parent-message-handler.tid:1454 in `ensureRegionTiddler`: gate the `body.push('<div class="vv-region-dash" data-geo="'+geo2+'" …>')` on off-world, e.g. wrap it in `if (geo2.indexOf('OW-') !== 0) { … }`. Leave line 1455 (`.vv-region-reports`) untouched so the reports table still renders. The `'OW-'` prefix scopes this to off-world only (Earth subregions like US states, also level 'subregion', keep their existing—also-collapsed—mount, matching the task's "specifically off-world" wording).
- This is a wiki tiddler edit: it does NOT take effect until the wiki is rebuilt from PowerShell (`wiki-folder/build-local.ps1`), which regenerates git/vegavaultwiki.html. bash invocation can fail silently (per CLAUDE.md).

**Risks:** Low. (A) index.html edits are isolated to the disabled/hidden chat welcome; removing one of four quickstart buttons and its dead canned entry cannot break other keys. (B) Gating line 1454 only omits an already-hidden empty div for OW- cards; the reports table (1455) and title count are untouched. Main operational risk is the CLAUDE.md gotcha: the tiddler change silently does nothing unless the wiki is rebuilt via build-local.ps1 (PowerShell, not bash) and the result confirmed in git/vegavaultwiki.html. No Supabase/DB change involved (view/branching logic is client-side).

**Unknowns / owner calls:** 1. The task's premise ("stats section that renders on off-world cards") does not match the code: off-world cards ALREADY show no stats panel (collapsed at vega-dashboard.tid:327-331; intent documented at 24-25). Confirm with the owner what is actually being seen — options: (a) they mean the hidden empty `.vv-region-dash` div / brief "Loading stats…" flash → fix at parent-message-handler.tid:1454; (b) they mean the `| N` record count appended to the off-world title bar by injectTitleCount (vega-dashboard.tid:292-294) — that IS a "stat" but is present on every region card, removing it for off-world only would need a geo_code OW- guard there; (c) something they saw pre-2026-07-22 before off-world was unified into materializeRegionCard (per the note at parent-message-handler.tid:1508-1514).
2. "Record cards" vs "region cards": there is no stats section on individual off-world RECORD cards (cardBody() has none). If they truly mean per-record cards, there is nothing to remove — needs owner clarification.
3. Scope of removal for the chat entry: whether to also delete the dead CANNED_TEXT.data / QUICKSTART_CANNED.data (recommended for "everywhere") or leave them as harmless dead code.


### R8. Clipped document-type glyph on card source-document thumbnails (placeholder tiles)

**Current state**

The doc-type glyph is NOT a DOM element or CSS pseudo-element. There is no `::before`/`::after`, no `data-kind`, no overlay span — a targeted grep for `vv-card-file-ph::`, `vv-card-file::after/before`, `data-kind`, `vv-tile-glyph` returned zero matches. The glyph is BAKED INTO the pixels of the six placeholder images `git/thumbnails/ph/<kind>.webp` (kinds: document, report, video, photo, audio, radar — all six files present on disk).

WHERE IT IS DRAWN (the actual glyph): `scripts/make-placeholder-tiles.py`. Canvas is 320x200 (W,H at line 19). Each kind's glyph is a Pillow vector routine (`g_document` line 62 … `g_radar` line 91), rendered by `_shadowed(d, fn, GX, GY)` inside the generation loop at line 107. Position is the BOTTOM-RIGHT corner: `GX, GY = W - 34, H - 30` (line 103) — i.e. center at (286,170) on a 320x200 sheet, so the glyph sits only ~34px from the right edge and ~30px from the bottom. Output saved line 109.

HOW IT REACHES THE TILE: `wiki-folder/tiddlers/$__custom_parent-message-handler.tid`, function `fileTilesHtml` (starts line 944). The placeholder path is built at line 972 (`'thumbnails/ph/' + pk + '.webp'`, kind guarded at line 971) and chosen as the img src at line 983 when the tile has no real thumb (`isPh = !t.thumb`, line 1000). The `<img>` is emitted at line 1039. The only children of `.vv-card-file` are that `<img>`, `<span class="vv-tile-led">` (line 1040), and `<span class="vv-card-file-cap">` (line 1044) — no glyph element.

WHY IT CLIPS: `$__custom_stylesheet_vegavault.tid` line 14168 — `.vv-card-file > img { ... object-fit: cover; ... }`. In the dashboard shelf the image is stretched to fill the tile's share of panel height: line 14176 `.vv-card-shelf .vv-card-file > img { height: auto; flex: 1 1 0; min-height: 0; }` (still object-fit:cover). `cover` scales the 320x200 (1.6 aspect) sheet to FILL a variable-aspect tile box and crops the overflow. When a tile is taller/narrower than 1.6 the left/right are cropped and the near-right glyph is cut off the right edge; when shorter/wider the top/bottom are cropped and the bottom glyph is cut off — exactly the reported symptom. The generator comment at lines 100-102 asserts the inset is 'far enough that object-fit:cover keeps it visible', but that assumption fails for the aspect ratios the shelf actually produces.

WHY THERE'S NO 'contain' SAFETY NET: an earlier rule `.vv-card-file-ph { object-fit: contain }` used to keep the whole placeholder (glyph included) visible. It was DELETED in the 2026-07-21 recipe-E amendment (CHANGELOG line 1283: 'the centred glyph survives the crop, so the earlier -ph { contain } rule is gone'). Confirmed: the only `-ph` img rule left is line 14192 `.vv-card-file-ph.is-loading > img, .vv-card-file-ph > img { filter: none; }` — it does NOT restore object-fit. So placeholders now crop like photos, and the corner glyph clips.

**Files**
- `scripts/make-placeholder-tiles.py` — 105-110 (draw), 103 (GX,GY position), 62-98 (glyph routines), 58-60 (_shadowed) — Where the glyph is actually drawn — bakes the amber kind glyph bottom-right into each git/thumbnails/ph/<kind>.webp. Edit line 107 to remove; re-run to regenerate.
- `git/thumbnails/ph/document.webp` — binary (6 files: document/report/video/photo/audio/radar) — The placeholder images that CONTAIN the baked glyph. Regenerated by the script; these are the pixels the tile shows.
- `wiki-folder/tiddlers/$__custom_parent-message-handler.tid` — 944-1050 (fileTilesHtml); 972 (placeholder path), 983 (img src for isPh), 1000 (isPh flag), 1039 (<img> emit) — Emits the tile <img> that renders the placeholder webp. No glyph element here; only the src pointing at thumbnails/ph/<kind>.webp.
- `wiki-folder/tiddlers/$__custom_stylesheet_vegavault.tid` — 14168 (.vv-card-file > img object-fit:cover), 14176 (shelf variant), 14192 (.vv-card-file-ph filter:none — no object-fit) — object-fit:cover is what CROPS the sheet and clips the corner glyph; the old -ph object-fit:contain safety rule is gone.
- `docs/CHANGELOG.md` — 1275-1284 (recipe-E amendment), 1316 (retired -ph contain), 493 (glitch-wash, glyph bottom-right) — History: confirms the glyph moved into the baked webp bottom-right and the -ph{contain} crop-guard was deliberately removed.

**Edit plan**

GOAL = remove the doc-type glyph from thumbnails. Because the glyph is raster pixels inside the webp (not CSS/DOM), the only real removal is at the generator:

PRIMARY CHANGE — `scripts/make-placeholder-tiles.py`, line 107: remove the glyph draw. In the loop (lines 105-110) delete the line `_shadowed(d, fn, GX, GY)` so each tile is just the glitch-wash paper (`paper()`), no glyph. The now-dead code can also be removed for cleanliness: `_shadowed` (58-60), the `g_*` functions (62-95), the `GLYPHS` dict (97-98), and `GX, GY` (103); the loop then iterates a fixed kind list. Then RE-RUN the script (`python scripts/make-placeholder-tiles.py`) to regenerate all six `git/thumbnails/ph/<kind>.webp`. No CSS, HTML, or wiki rebuild is required — the tiles reference the same six paths (line 972); only the pixels change. This keeps the intended glitch-wash background and drops only the file-type glyph.

MINIMAL vs TIDY: minimal = just delete line 107 and re-run (six now-identical glyph-free webps, ~1.3-2.2KB each). Tidy = since all six become identical, collapse to one file — but that requires editing `parent-message-handler.tid` line 972 to a single constant path; not necessary and adds a wiki rebuild, so prefer the minimal path unless the owner asks to dedupe.

NO CSS FIX ALONE CAN DO THIS: `object-fit: contain` on `.vv-card-file-ph > img` (line 14192) would stop the CLIPPING but would still SHOW the glyph (whole). Removing the glyph is strictly an image-regeneration task.

POST-CHANGE HOUSEKEEPING: `git/netlify-manifest.txt` lists the six webp paths; re-run `node scripts/deploy.mjs` before any main push so the manifest hashes refresh (paths unchanged, so no prune). The baked `git/vegavaultwiki.html` references the paths, not the pixels — no wiki rebuild needed for the glyph removal.

**Risks:** Regenerating requires Python + Pillow; if unavailable in the working env the webps can't be rebuilt in-repo. CLAUDE.md says 'never commit media' but that targets multi-GB raw archives — these ~1.3-2.2KB webps are already committed, so committing regenerated ones matches existing practice. The generator is deterministic (seeded rng 1947), so a re-run is byte-stable. `git/netlify-manifest.txt` (D-013 prune-manifest) references the six paths; run `node scripts/deploy.mjs` before a main push to refresh hashes. No wiki rebuild needed (only pixels change). Verify per CLAUDE.md by driving the app headlessly and eyeballing a placeholder-tile record (e.g. GEIPAN→report, UK→document) to confirm the glyph is gone and the wash still reads.

**Unknowns / owner calls:** 1) 'Smashed in a lower layer': no such mechanism exists. The glyph is base-layer image pixels; the LED (z-index 3/4) and caption sit above it, but nothing occludes the glyph via stacking. The clipping is a hard CROP by object-fit:cover, not a z-order/overflow smash. Confirm with owner whether 'lower layer' just describes the corner-crop or something they saw elsewhere. 2) Scope of removal: the task says remove the GLYPH — implying keep the glitch-wash paper texture. If the owner instead wants a fully plain/neutral placeholder, that's a larger change to paper(). 3) Whether to collapse the six now-identical files into one (handler edit + wiki rebuild) or leave six glyph-free copies (minimal). Owner's call."


### R9. Region reports table (.vv-region-reports) — filter/sort row, pagination row, and title/header row heights + density in $__custom_region-reports-table.tid and its CSS in $__custom_stylesheet_vegavault.tid

**Current state**

DOM (buildShell, $__custom_region-reports-table.tid:221-341): .vv-rrt-wrap contains, top-to-bottom, .vv-rrt-head (the FILTER/SORT row: .vv-rrt-title "Available Records List:" + .vv-rrt-dots + .vv-rrt-filters holding .vv-rrt-search and two .vv-rrt-sel), then .vv-rrt-scroll > table.vv-rrt (colgroup of 3 <col>, thead > tr of three .vv-rrt-th = the TITLE/header row, tbody.vv-rrt-body of tr.vv-rrt-row = the list), then .vv-rrt-foot (the PAGINATION row: prev / .vv-rrt-info / next).

Heights and density (stylesheet $__custom_stylesheet_vegavault.tid):
- Filter/sort row .vv-rrt-head @14509-14510: padding 7px 9px, gap 8px, border-bottom 1px → ~36px tall. Its controls .vv-rrt-search/.vv-rrt-sel @14519-14520 are font 11px, padding 3px 6px, 1px border (~22px). Status word .vv-rrt-title @14512-14513 font 500 11px uppercase letter-spacing .16em; .vv-rrt-dots @14515-14516 same .16em.
- TITLE/header row .vv-rrt-th @14531-14533: padding 4px 8px, font 10px (normal line-height), border-bottom 1px, letter-spacing .06em, uppercase → ~22px. This is the shortest of the three and is the reference height.
- List rows .vv-rrt td @14545-14546: padding 0 8px, line-height 1.95 (~22px/row) — density comes from line-height alone; title cell .vv-rrt-ttl @14547 has no letter-spacing, nowrap+ellipsis. Type chip .vv-rrt-type @14550-14552 font-size 10px, padding 0 5px, LH 1.5. Date .vv-rrt-dat @14553 letter-spacing .03em.
- Pagination row .vv-rrt-foot @14556-14557: padding 7px 9px, gap 14px, border-top 1px → ~36px. Buttons .vv-rrt-pg @14558-14560 font 10.5px, padding 3px 10px, letter-spacing .04em; info .vv-rrt-info @14578 font 10.5px.
- Outer gap: .vv-rrt-wrap @14507 margin 8px 0 0.

Column widths (JS COLS, $__custom_region-reports-table.tid:90-95): title w:null (auto/absorbs slack, cls vv-rrt-ttl), record_type w:148 (vv-rrt-typ), event_date w:128 (vv-rrt-dat); MIN_COL_PX=56. Applied to <col> as col.style.width under table-layout:fixed (line 275-280), so these govern layout. Compact mode .vv-rrt-wrap.is-compact @14568-14570 hides filters, foot, and thead for ≤10-record regions, so all changes below affect only regions with >10 records.

**Files**
- `wiki-folder/tiddlers/$__custom_region-reports-table.tid` — 90-95 (COLS widths, MIN_COL_PX), 221-341 (buildShell markup), 275-280 (col width applied) — Renderer: DOM/build + column width defaults (COLS array, applied to <col> under table-layout:fixed)
- `wiki-folder/tiddlers/$__custom_stylesheet_vegavault.tid` — 14507-14508 wrap; 14509-14510 head; 14512-14516 title/dots; 14519-14520 search/sel; 14531-14533 th; 14545-14547 td/ttl; 14550-14553 type/dat; 14556-14560 foot/pg; 14568-14574 compact; 14578 info — All heights/padding/font/letter-spacing for head, thead th, td rows, foot, controls

**Edit plan**

Target: shrink the filter/sort row and pagination row to the ~22px height of the .vv-rrt-th title row, tighten them onto the list, narrow the glyphs, reduce row spacing, and give the Title column the freed width.

CSS ($__custom_stylesheet_vegavault.tid):
1. .vv-rrt-head @14510: change `padding: 7px 9px` → `padding: 2px 9px` and `gap: 8px` → `gap: 6px`. Drops the filter row from ~36px toward ~22px.
2. .vv-rrt-search, .vv-rrt-sel @14520: change `padding: 3px 6px` → `padding: 1px 6px` so the control cluster fits the shorter head (keep font 11px).
3. .vv-rrt-title @14512: change `letter-spacing: .16em` → `.06em` (main "narrow the characters" lever; font-stretch has no effect on IBM Plex Mono). .vv-rrt-dots @14515-14516: change `.16em` → `.06em` and (if the dots reflow) trim `min-width: 22px` → `16px`.
4. .vv-rrt-th @14532: change `letter-spacing: .06em` → `.02em` to narrow the header labels so column titles read tighter.
5. .vv-rrt-ttl @14547: add `letter-spacing: -0.01em;` so more of each record title fits before the ellipsis.
6. .vv-rrt td @14546: change `line-height: 1.95` → `1.65` to reduce per-row spacing/density (keep tall enough for the 10px type chip at LH 1.5 and as a tap target).
7. .vv-rrt-foot @14557: change `padding: 7px 9px` → `padding: 2px 9px` and `gap: 14px` → `gap: 12px`. .vv-rrt-pg @14560: change `padding: 3px 10px` → `padding: 1px 10px`. Brings the pager to ~22px matching the title row.

JS column sizing ($__custom_region-reports-table.tid, COLS @90-94): size the two fixed columns to their content so Title absorbs the slack:
8. record_type entry @92: change `w: 148` → `w: 96` (chips like CASE/DOCUMENT are short).
9. event_date entry @93: change `w: 128` → `w: 100` (fits "26 OCT 1966" at 11.5px mono + padding). Title stays w:null and gains ~80px, so most of each title is visible. Leave MIN_COL_PX=56 (@95).

**Risks:** All heights are computed (font line-height + padding + 1px borders), not fixed px — after editing, verify in a >10-record region that head, thead, and foot visually align to the same band; nudge padding by 1px if a control's intrinsic height still dominates. font-stretch:condensed does NOT narrow IBM Plex Mono (no condensed face is bundled) — only letter-spacing narrows glyphs; do not add font-stretch expecting an effect. Reducing td line-height too far (below ~1.5) collides with the .vv-rrt-type chip (LH 1.5, 10px) and shrinks the row tap target. Column widths are drag-resizable (MIN_COL_PX=56) and gislink deep-links are unaffected (columns are display-only), so narrowing typ/dat is cosmetic and safe. Changes are invisible in compact mode (≤10 records) since filters/foot/thead are hidden there. Rebuild the wiki from PowerShell (wiki-folder/build-local.ps1) and confirm the change landed in git/vegavaultwiki.html.

**Unknowns / owner calls:** "The card TITLE row" is mildly ambiguous: it most plausibly means the thead column-header row (.vv-rrt-th, ~22px) which is the reference the filter/foot rows should match — but it could mean the per-record title cell (.vv-rrt-ttl inside .vv-rrt-row, whose height is set by .vv-rrt td line-height 1.95). Both currently resolve to ~22px, so matching either gives the same target; owner should confirm which is the intended reference before finalizing exact padding. Exact final w: values for the Types/Date columns depend on the longest real content (e.g. a record carrying multiple type chips could exceed 96px) — 96/100 are content-fit estimates; confirm against a live wide region and bump if chips wrap or dates clip.


### R10. Oceanic sea-record grouping — two ocean folders + region card, cloned from the nation-blob / source-folder machinery in git/vegavault.js

**Current state**

DATA COUNT (confirmed): records with `domain === 'sea'` AND `regionCode == null` = 10 Blue Book + 32 war-gov = 42 (matches the ~10 BB / ~32 war-gov estimate). Of the 10 BB, 9 have `isoCountry == null`; BB-00040 ("North Atlantic", @14.05,-83.75) has `isoCountry: "NI"` so it is already folded under Nicaragua's nation blob. All 32 war-gov sea records have both isoCountry and regionCode null. All 42 carry real lat/lng from the source (they render as ocean pins today via the WGV/BB geojson), so — unlike off-world records — an ocean-centroid label anchor is legitimate under invariant 1 (same footing as nation blobs). A strict longitude split is Pacific 14 / Atlantic 8 / Indian-Ocean+Persian-Gulf+Mediterranean 20 — the 20 CENTCOM-AOR records do NOT fall cleanly into Pacific or Atlantic. The field is `regionCode` (camelCase in JSON) / `region_code` (Supabase); "region_code null" in the brief = these.

FIELD/PIPELINE: region_code is written at build time. war-gov: scripts/build-uap-data.mjs:205-212 (ternary — space/lunar get owBucket, everything else incl. sea goes through enrich() which returns null/null for ocean coords). Blue Book: scripts/build-bluebook-data.mjs:147-157 (domain via isSea(); enrich(); the `!geo.isoCountry && domain !== 'sea'` guard deliberately leaves sea records iso-null/region-null). regions.json is aggregated by scripts/build-regions.mjs — regionCounts tallies by `r.reg` INDEPENDENTLY of country (lines 74-78), but regions are only EMITTED for countries, US states, FR départements, and the OW_NAMES loop (178-184); a novel OC-* code would be counted but not emitted. Supabase is seeded generically by scripts/push-regions-to-supabase.mjs (update_record_geo for records:32; seed_regions for regions.json:41-49) — no per-region hardcoding.

OFF-WORLD PRECEDENT (the exact pattern to mirror): scripts/lib/ow-bucket.mjs defines OW_BUCKETS/OW_NAMES + owBucket(); OW-EO/OW-LO/OW-LS are level 'subregion', parent 'WORLD', centroid/bounds null (regions.json). build-regions.mjs:164-186 emits them; the load-bearing note at 169-177 documents vw_region_dashboard's join: `CASE level WHEN 'world'… WHEN 'country' THEN iso_country=geo_code ELSE region_code=geo_code` — so any non-world/non-country level matches region_code. Because these have no Earth position, their folder chips live in git/space.js (initEarthOrbitWorld/initLunarWorld, riding satellites) — NOT the right template for oceans.

FOLDER TEMPLATES in git/vegavault.js: (a) NATION BLOBS — vvNationFolderDataUrl(count,iso) 3281-3305, vvShowNationBlobs() 3307-3352 (called at 3352). Reads counts from regions.json via getRegionsIndex() (3309), but only builds for codes matching `/^[A-Z]{2}$/` (3312) so "OC-PO" is skipped; also bakes a flag + country-bounds scaling not wanted for oceans; billboard uses `position: Cesium.Cartesian3.fromDegrees(...)`, `properties:{gislink:'GEO-'+code}` (3332), DistanceDisplayCondition(2.6e6,1e12) handoff to pins (3344). (b) SOURCE FOLDERS — VV_SOURCE_FOLDERS defs array 3205-3219, vvFolderCountDataUrl(count) 3220-3226, vvShowSourceFolders() 3227-3255 (NOT called at boot, 3256). This is the closer structural fit: a hardcoded array of {gislink,lng,lat,color} at FIXED positions, count chip, `properties:{gislink}` click target, DistanceDisplayCondition(6.5e6,1e12).

REGION-CARD KEYING (no wiki change needed): cards are materialized on demand from Supabase `regions` keyed by geo_code — parent-message-handler.tid:1416-1422 (fetchRegionRow), 1428-1483 (ensureRegionTiddler strips `GEO-`), 1484-1490 (materializeRegionCard). The dispatch gate at line 300 `/^GEO-(WORLD|[A-Z]{2}(-[A-Z0-9]{1,3})?)$/` ALREADY matches GEO-OC, GEO-OC-PO, GEO-OC-AO (the comment at 301-306 confirms OW-* rides this same branch). Click routing: a billboard's `properties.gislink` is picked and sent to flyToGislink (git/vegavault.js:4651-4664 → showRegionScene + navigateWikiByGislink). Two shell spots special-case off-world by `/^OW-/`: showRegionSceneRaw:1653 (WORLD/OW keep ambient world, skip boundary layer) and the subregion-collapse regex flyToGislink:4661 `/^GEO-(?!OW-)([A-Z]{2})-/`.

**Files**
- `git/vegavault.js` — 3205-3255 — SOURCE-FOLDER template (fixed-position defs + count chip + gislink click target + DistanceDisplayCondition) — closest structural clone for two ocean folders
- `git/vegavault.js` — 3281-3352 — NATION-BLOB template the brief named — count-from-regions.json + billboard.add + 2.6e6 handoff; vvShowNationBlobs called at 3352 (insert vvShowOceanFolders() call right after)
- `git/vegavault.js` — 1650-1685 — showRegionSceneRaw — off-world `/^OW-/` bypass of boundary loading; extend to OC-* (add ocean fly-to-bounds arm)
- `git/vegavault.js` — 4651-4664 — flyToGislink region routing + subregion-collapse regex 4661 that would emit GEO-OC parent
- `wiki-folder/tiddlers/$__custom_parent-message-handler.tid` — 300-309, 1416-1490 — Region-card dispatch gate (regex already matches GEO-OC/-PO/-AO) + materializeRegionCard from Supabase regions.geo_code — NO change needed
- `scripts/lib/ow-bucket.mjs` — 1-39 — Off-world bucket classifier to mirror as a new scripts/lib/ocean-bucket.mjs
- `scripts/build-regions.mjs` — 74-78, 164-186 — regionCounts tallies by reg independently; OW_NAMES emit loop to clone for OC regions (with centroid/bounds)
- `scripts/build-uap-data.mjs` — 205-212 — war-gov region_code assignment ternary — add a domain==='sea' arm calling oceanBucket
- `scripts/build-bluebook-data.mjs` — 147-157 — Blue Book domain/iso assignment — add oceanBucket for sea records after enrich()
- `scripts/push-regions-to-supabase.mjs` — 27-49 — Generic push of region_code + regions.json to Supabase — re-run, no code change (invariant 6)
- `git/data/uap-bluebook.json` — records BB-00248/00260/00290/00330/00432/00469/00485/00488/00518 (+BB-00040) — 10 domain=sea regionCode-null BB records (9 iso-null; BB-00040 iso=NI)
- `git/data/uap-wargov.json` — 32 domain=sea records WGV-0035..0221 — 32 domain=sea regionCode-null war-gov records (all iso-null)
- `git/data/regions.json` — OW-EO/OW-LS/OW-LO entries — Shape reference for new OC-PO/OC-AO region entries (level 'subregion', parent 'WORLD')

**Edit plan**

Recommended region_code values: mirror OW-* — two subregion buckets `OC-PO` (name "Pacific Ocean") and `OC-AO` (name "Atlantic Ocean"), level 'subregion', parent 'WORLD'. This yields two card-queryable regions via the existing wiki path exactly like OW-EO/OW-LO/OW-LS. (Alternative if the brief's singular "Oceanic card" is literal: one bucket `OC` name "Oceanic", both folders target GEO-OC. Decide — see unknowns.)

DATA/BUILD CHANGES:
1. NEW scripts/lib/ocean-bucket.mjs (parallel to ow-bucket.mjs): export OC_BUCKETS=['OC-PO','OC-AO'], OC_NAMES, and `oceanBucket(r)` returning OC-PO/OC-AO/null. Split by locationName name-map (coords are shared centroids so lng is coarse): "Pacific|Sea of Japan|East China Sea|Yellow Sea"→OC-PO; "Atlantic|Mediterranean|Aegean"→OC-AO; the 20 Persian-Gulf/Arabian/Indian-Ocean records need an explicit owner rule (fold into OC-PO as Indo-Pacific/INDOPACOM is the defensible default).
2. scripts/build-bluebook-data.mjs:153-157 — after `const geo = enrich(...)`, insert `if (domain === 'sea' && !geo.regionCode) geo.regionCode = oceanBucket({ locationName: locName, lng });` and import oceanBucket at top (near line 19). Leaves BB-00040 (iso NI) under Nicaragua unless you also null its iso.
3. scripts/build-uap-data.mjs:205-212 — change the ternary so `domain === 'sea'` takes a dedicated arm `{ isoCountry: null, regionCode: oceanBucket({ locationName: r.incident_location, lng: geo.lng }) }` instead of falling through enrich(); import oceanBucket near line 16.
4. scripts/build-regions.mjs — add an emit loop for OC regions modeled on the OW_NAMES loop (178-184) but WITH centroid/bounds (oceans have display positions, e.g. OC-PO centroid [-150,0] bounds [120,-60,-70,60] antimeridian-clamped; OC-AO centroid [-30,25] bounds [-80,-50,20,60]); import OC_NAMES from ocean-bucket.mjs (line 11). regionCounts already tallies OC-* (74-78) so counts come free.
5. scripts/push-regions-to-supabase.mjs — NO change; re-run it to push new region_code on the 42 records + the new regions.json rows (invariant 6). newMints stays 0 (region_code is a field, not a gislink — no invariant-3 risk).

SHELL CHANGES (git/vegavault.js):
6. NEW `vvShowOceanFolders()` — clone the body of vvShowNationBlobs (3307-3352): read counts from getRegionsIndex() (`idx['OC-PO'].counts.total`), but iterate a small fixed defs array `[{code:'OC-PO',lng:-150,lat:0},{code:'OC-AO',lng:-30,lat:25}]`, use vvFolderCountDataUrl(count) (no flag), `id:'vv-ocean-'+code`, `position: Cesium.Cartesian3.fromDegrees(def.lng,def.lat)`, `properties:{gislink:'GEO-'+code}`, DistanceDisplayCondition(2.6e6,1e12) for the far-zoom→pins handoff. Call it once, right after `vvShowNationBlobs();` at line 3352. "One always visible" is satisfied by the two opposite-basin positions.
7. showRegionSceneRaw:1653 — change `code === 'WORLD' || /^OW-/.test(code)` to also admit OC-*, OR add a dedicated OC branch above it. OC should NOT load a boundary layer (there is no 'OC' polygon; 1686-1694 would `return false`); it should keep ambient world and fly to the ocean bounds from regions.json so the sea pins reveal. Simplest: `if (code === 'WORLD' || /^(OW|OC)-/.test(code))` plus, inside, an OC arm that flyTo the region's bounds instead of flyHome.
8. flyToGislink:4661 — `/^GEO-(?!OW-)([A-Z]{2})-/` will match GEO-OC-PO and open a collapsed GEO-OC parent. If you keep the two-bucket scheme with NO umbrella card, change to `/^GEO-(?!O[WC]-)([A-Z]{2})-/`; if you want the "Oceanic" umbrella card, leave it and create a GEO-OC region row.

Verify by running: rebuild wiki from PowerShell (wiki-folder/build-local.ps1), re-run the four build scripts + push-regions, then drive headlessly and assert the two ocean billboards pick to GEO-OC-PO/GEO-OC-AO and that the region card materializes with a nonzero count.

**Risks:** (1) Invariant 6 (files & DB must agree): the globe reads regions.json counts and the folder chip's number, while the card/reports read Supabase; both the new region_code on 42 records AND the new regions.json rows must be pushed via push-regions-to-supabase.mjs or the folder count and card count will disagree. (2) Invariant 1: ocean-centroid folder positions are label anchors for an aggregate (like nation blobs, justified at 3269-3274) — the individual sea pins keep their own source coords; do not repin records to the centroid. (3) showRegionSceneRaw returns false for an unknown layerKey (1694) — without the OC branch at 1653 an OC-* click flies nowhere. (4) build-regions.mjs coverage assertions (85-110) are per-country floors + a 7% unassigned cap; moving 42 sea records out of `unassigned` (WORLD.unassigned currently 156) only lowers that fraction, so no assertion breaks. (5) newMints must stay 0 — region_code is a field not an id, so no gislink shifts (invariant 3 safe). (6) marine.js water-body shading fires on individual sea-record cards and is cleared on region nav (1638); unaffected but worth a smoke test.

**Unknowns / owner calls:** (A) CARD COUNT — the brief says "two ocean folders + AN 'Oceanic' region wiki card" (singular). Two clean designs: (i) mirror OW exactly = two sibling cards Pacific Ocean/Atlantic Ocean (region_codes OC-PO, OC-AO), each folder opens its own; (ii) one umbrella "Oceanic" card (region_code OC) with both folders targeting GEO-OC. Owner must pick — it changes the region_code scheme and the flyToGislink:4661 regex. (B) THE INDIAN-OCEAN 20 — 20 of 42 sea records (Mediterranean/Aegean/Arabian Gulf/Arabian Sea/Gulf of Oman/Aden/Strait of Hormuz, all CENTCOM-AOR war-gov) are neither Pacific nor Atlantic. A two-way Pacific/Atlantic split forces a rule: fold Indian Ocean into Pacific (Indo-Pacific/INDOPACOM — defensible, gives Pacific 34 / Atlantic 8), OR split Mediterranean+Aegean→Atlantic and Arabian/Gulf→Pacific, OR keep one "Oceanic" bucket. Owner call. (C) BB-00040 ("North Atlantic", isoCountry NI @ Nicaragua's Caribbean coast) is regionCode-null but iso-tagged, so it's already under Nicaragua's blob; decide whether to leave it there (recommended — it's coastal, not open-ocean) or null iso and pull it into OC-AO. (D) Folder positions/bounds for OC-PO cross the antimeridian — confirm the clamp values so the far-zoom camera fly-to frames the ocean sensibly (same class of override as US-AK at build-regions.mjs:151).

