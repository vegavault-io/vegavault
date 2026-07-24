# Changelog

What changed, when, and why. **Every session that touches this codebase adds an entry.**
Newest first. Format: `## YYYY-MM-DD — headline`, then what changed, then anything a future session must know.

---

## Open

Things known to be undone. Claim one by putting your name/session next to it.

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

**Infrastructure**
- [ ] Push-to-main deploys, BUT the CI prune uses the committed `git/netlify-manifest.txt` — adding or
      deleting files under `git/` without regenerating + committing the manifest (`node scripts/deploy.mjs`,
      no args) makes the build silently delete the new files (seen 2026-07-15, b13bbca). Candidate real fix:
      have the CI build regenerate the manifest itself instead of trusting the committed copy.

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
