# Decisions

Why things are the way they are. **Check here before "fixing" something that looks wrong** — several of the
oddest-looking choices are load-bearing, and at least one was already re-litigated once at real cost.

Format: one entry per decision. `Status: accepted | superseded | revisit`.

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
   had `far = 0`, i.e. no distance gate at any altitude. They now follow the one-pin model; the count
   reaches the boot view as a **HUD chip** (`⌂ INSTITUTIONS · 132`, live from the layer) that opens the
   Applied Research panel. **D1 asked for "one institution representative" on the globe; that has no honest
   form** — any single position for a set of 132 is invented (invariant 1), and there is no Applied Research
   gislink to open. The chip is the compliant reading. The five source folders already carry the
   institutions that *are* record sources.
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
**Status:** accepted · **do not re-litigate** · 2026-07-13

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
**Status:** accepted + shipped (owner decision 2026-07-17) · product · builds on D-030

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
