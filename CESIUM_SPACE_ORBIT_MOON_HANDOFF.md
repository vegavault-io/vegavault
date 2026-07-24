# Cesium — Space / Orbit / Moon Behaviors — Implementation Handoff (VegaVault / uap)

> **Status:** Rewritten to match the *actual* `uap` codebase (was written against a hypothetical Vite + TypeScript app). Read §0 before touching code — several assumptions in the original draft are wrong for this project.

**Scope:** add these camera behaviors to the live VegaVault globe: (1) fly to Earth coordinates at any altitude, (2) fly to an orbital record, **draw its orbit line, and zoom out to frame it**, (3) fly to the **Moon** / lunar coordinates, (4) a clean deep-space look. Out of scope: the data pipeline internals, the wiki, the styling system — except where this feature must touch them (called out explicitly).

**Deliverable:** a new browser script `git/space.js` (classic `<script>`, **not** an ES module) that exposes the API in §8 on a `window.VVSpace` namespace, wired into the existing `showUapScene()` flow. Plus the Cesium version bump and the `satellite.js` include described in §1.

---

## 0. READ FIRST — how this project actually works

The original handoff assumed a bundled Vite + TypeScript app (`src/globe/space.ts`, `import.meta.env.VITE_CESIUM_ION_TOKEN`, `import * as satellite from 'satellite.js'`). **None of that exists here.** The reality:

| Draft assumed | Reality in `uap` |
|---|---|
| Vite + TS, `src/` tree, bundler | **Vanilla JS, no bundler, no build step.** Netlify publishes `git/` as-is (`netlify.toml`: `command = ""`, `skip_processing = true`). |
| ES modules, `import`/`export` | **Classic scripts** loaded via `<script defer>`. `Cesium`, `satellite`, `supabase`, `Split` are **globals**. `export`/`import` will throw. |
| `src/globe/space.ts` | No such file. New code goes in **`git/space.js`** and is referenced from `git/index.html`. |
| `import.meta.env.VITE_CESIUM_ION_TOKEN` | Token is already set **globally** at `git/vegavault.js:5` (`Cesium.Ion.defaultAccessToken = '…'`, account `troy_teluric`). Do **not** re-set it. |
| You create a `Viewer` | The app already has **one persistent viewer**: `window.viewer = new Cesium.Viewer('cesiumContainer', …)` at `git/vegavault.js:210`. Reuse it. |
| CesiumJS ≥ 1.118 | Project ships **1.117** via CDN (`git/index.html:49-50`). The Moon path needs ≥ 1.118 — **this is a required version bump** (§1). |
| `satellite.js` importable | Not present anywhere. Must be added as a **CDN global** (§1). |
| Amber orbit line, "style later" | Domain colors already exist: `UAP_DOMAIN_COLORS` at `git/vegavault.js:329`. Use them. |

**Single-file app.** `git/vegavault.js` is ~5,340 lines in one classic script. `git/index.html` is ~9,600 lines and contains all the auth/wiki/UI inline scripts. Keep new logic in `git/space.js` so it stays reviewable; only touch `vegavault.js` at the integration seam (§3) and `index.html` for the two `<script>`/CDN edits (§1).

### The data reality (important — the orbit path has no live input yet)

Offworld records **exist**, but only as **source documents**, e.g. `dataSets/sources/uap-disclosure-archive/vault/Releases/NASA-UAP-D2, Apollo 17 Transcript, 1972.md` (`incident_location: Moon`, `agency: NASA`). The air/sea/**space**/**lunar** taxonomy is already wired through the **UI**:

- Domain pills (air/sea/space/lunar) in `wiki-folder/tiddlers/$__custom_uap-pills.tid`.
- Dashboard labels `DOMAIN_LABELS = { air, sea, space:'Space (orbital)', lunar }` in `wiki-folder/tiddlers/$__custom_vega-dashboard.tid`.
- Colors `UAP_DOMAIN_COLORS` in `git/vegavault.js:329`.

But those offworld records currently have **no gislink, no coordinates, and no TLE/orbital elements**, and the build scripts don't emit them as offworld — e.g. `scripts/build-hatch-data.mjs` hardcodes `domain: 'air'`. The pinned GeoJSON layers (`git/data/uap-wargov.geojson`, `uap-bluebook.geojson`, `uap-geipan.geojson`) contain **only `air` and `sea`** today.

This is deliberate, per `wiki-folder/tiddlers/Catalogue.tid`:

> *"Offworld records (orbital/lunar) carry no globe pin — location honesty over fake coordinates."*

**So this feature is the honest-visualization answer to that constraint.** An orbital record should get a real **orbit line** (true geometry from a TLE), and a lunar record should be flown to on an **actual Moon** (a real lunar coordinate) — never a fake Earth ground pin. Implementing §4/§6 is what lets these records finally earn a gislink and a finder fly-to, replacing today's "card only" fallback (`git/vegavault.js:459`).

Because there is no live TLE/coordinate feed yet, **build and demo against sample data** (ISS TLE for orbit; a known lunar coordinate such as Apollo 17 Taurus–Littrow ≈ 20.19°N, 30.77°E, or Apollo 11 ≈ 0.67°N, 23.47°E for the Moon). The schema/pipeline work to feed real data is listed in §6 as a separate, explicit task — don't let the demo hide it.

---

## 1. Prerequisites & one-time setup (do these first)

**1a. Bump CesiumJS to ≥ 1.118** — the Moon / non-WGS84 ellipsoid path (`Cesium.Ellipsoid.MOON`, `Cesium.Ellipsoid.default`) landed in the 2024 line and does **not** exist in 1.117. Edit both lines in `git/index.html` (≈ lines 49-50):

```html
<!-- was 1.117 -->
<script defer src="https://cesium.com/downloads/cesiumjs/releases/1.131/Build/Cesium/Cesium.js"></script>
<link href="https://cesium.com/downloads/cesiumjs/releases/1.131/Build/Cesium/Widgets/widgets.css" rel="stylesheet">
```

Pin **one specific** recent release (verify the newest on cesium.com; `1.131` shown as a placeholder — use whatever is current and ≥ 1.118). This upgrade crosses ~14+ Cesium releases against a 5,340-line app, so **regression-test the whole globe**, not just the new feature: base map switching (Stadia layers), OSM buildings, World Terrain, clustering, `flyTo`/`zoomTo` calls throughout `vegavault.js`, the render-error suppression (`scene.rethrowRenderErrors = false`), and the wiki iframe postMessage flyto flow. Keep the `defer` and the `Cesium → Split → vegavault.js` order intact.

**1b. Add `satellite.js` (SGP4 propagation) as a CDN global.** It is not in the project. Add near the other libs in `git/index.html` (after Cesium, before `vegavault.js`; `defer` so it stays ordered):

```html
<!-- SGP4 TLE propagation for orbital records. Exposes global `satellite`. -->
<script defer src="https://cdn.jsdelivr.net/npm/satellite.js@5.0.0/dist/satellite.min.js"></script>
```

No CSP blocks this — `git/_headers` sets no `Content-Security-Policy`, and the app already loads from `cdn.jsdelivr.net` (supabase-js). Pin the version.

**1c. Ion token — already global, don't touch it.** `git/vegavault.js:5` sets `Cesium.Ion.defaultAccessToken`. Everything Ion (terrain, OSM buildings, and the Moon terrain below) authenticates through it. `git/space.js` must **not** re-assign it.

**1d. Cesium Moon Terrain asset.** For a real lunar surface, add **"Cesium Moon Terrain"** (terrain + imagery, free) to the **`troy_teluric`** ion account's Asset Library and note its asset id (commonly **2684829** — verify in *this* account; don't hardcode a guessed id). Only needed if you implement the full-Moon path in §6 (path B). The lightweight path (§6, path A) needs no new asset.

**1e. Load order / globals.** `git/space.js` is a **classic** script that reads `window.viewer`, global `Cesium`, and global `satellite`. Add it to `git/index.html` **after** `vegavault.js` (≈ line 3967) so `window.viewer` and `window.showUapScene` exist:

```html
<script defer src="vegavault.js"></script>
<script defer src="space.js"></script>   <!-- new -->
```

---

## 2. Fly to Earth coordinates (any altitude)  *(browser JS)*

`camera.flyTo`'s `destination` is a 3D point; `height` can be ground, orbit, or deep space. Note: the app's viewer is **not** `scene3DOnly` and `requestRenderMode` is `false`, so animated flights render continuously without manual `scene.requestRender()`.

```js
// git/space.js — everything hangs off window.VVSpace (no imports/exports).
window.VVSpace = (function () {
  'use strict';
  const C = Cesium;                      // global from the CDN
  const v = () => window.viewer;         // the one persistent Earth viewer (vegavault.js:210)

  function flyToLatLon(lng, lat, heightMeters = 0, opts = {}) {
    const { pitchDeg = -55, durationSec = 2.5 } = opts;
    v().camera.flyTo({
      destination: C.Cartesian3.fromDegrees(lng, lat, heightMeters),
      orientation: { heading: 0, pitch: C.Math.toRadians(pitchDeg), roll: 0 },
      duration: durationSec,
      easingFunction: C.EasingFunction.QUADRATIC_IN_OUT,
    });
  }
  // ground pin → flyToLatLon(-95, 40, 0)
  // "into orbit" over a spot → flyToLatLon(-95, 40, 700_000)
  // pulled way out → flyToLatLon(-95, 40, 25_000_000)
```

*(The rest of §3–§7 continue inside this same IIFE; the closing `return {…}; })();` is in §8.)*

---

## 3. Integration seam — where the app calls this

The existing entry point is **`showUapScene(gislink)`** at `git/vegavault.js:446` (exposed as `window.showUapScene` at :489), called from **`flyToGislink()`** (:2912) for any `^(WGV|BB|GEI|HAT|INST)-\d+$` id. Today it finds the entity by `gislink`, highlights the point, and `viewer.flyTo`s it; **offworld/unlocated records return `false` at :459 (card only).**

Branch on the record's **domain** (the honest signal — not the gislink prefix). Inside `showUapScene`, after `props` is read:

```js
// git/vegavault.js — inside showUapScene(gislink), after resolving `target`/`props`.
// props.domain is one of: 'air' | 'sea' | 'space' | 'lunar'  (UAP_DOMAIN_COLORS, :329)

if (props.domain === 'space' && props.tle1 && props.tle2) {
  // Orbital record: draw the real orbit instead of a fake ground pin.
  window.VVSpace.showOrbitalRecord(gislink, props);   // see §4
  return true;
}
if (props.domain === 'lunar') {
  window.VVSpace.showLunarRecord(gislink, props);      // see §6
  return true;
}
// air/sea (or space with no TLE yet) fall through to the existing pin flyTo below.
```

`showOrbitalRecord` / `showLunarRecord` are thin wrappers in `git/space.js` that call the primitives in §4/§6. Keep the wiki card behavior unchanged — `flyToGislink` already fires `navigateWikiByGislink(gislink, true)` in parallel (≈ :2927), which stays correct for offworld records.

**Reuse, don't duplicate, what's already there:**
- `UAP_DOMAIN_COLORS` (`:329`) — `air:#FFB000`, `sea:#99CCFF`, `space:#9C9CFF` (periwinkle), `lunar:#C7BFA9` (putty). Color the orbit line with `space`, not a new amber.
- `viewer.scene.skyAtmosphere.show = false` is **already set** (`:1081`) — the globe is already atmosphere-off; §7 should toggle *relative to* the app's current look, not assume defaults.
- `viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY)` is **already used** (`:1342`) as the camera-reset idiom — match it when leaving the inertial frame (§5).
- `UAP_PIN_SIZE` / `UAP_PIN_SIZE_SELECTED` and the `colorBy:'domain'` styling (≈ :392) are the existing point conventions.

---

## 4. Orbit: propagate → draw the line → zoom out to it  *(browser JS)*

Uses the global `satellite` (§1b). Same algorithm as the draft, de-TypeScripted and reading the app's viewer.

```js
  function addSatelliteFromTLE(tle1, tle2, opts = {}) {
    const {
      name = 'SAT',
      color = C.Color.fromCssColorString('#9C9CFF'), // UAP_DOMAIN_COLORS.space
      samples = 720,
    } = opts;
    const satrec = satellite.twoline2satrec(tle1, tle2);
    const periodSec = ((2 * Math.PI) / satrec.no) * 60;   // no = rad/min

    const start = C.JulianDate.now();
    const stop = C.JulianDate.addSeconds(start, periodSec, new C.JulianDate());
    const clk = v().clock;
    clk.startTime = start.clone();
    clk.stopTime = stop.clone();
    clk.currentTime = start.clone();
    clk.clockRange = C.ClockRange.LOOP_STOP;
    clk.multiplier = 60;

    const position = new C.SampledPositionProperty();
    for (let i = 0; i <= samples; i++) {
      const t = C.JulianDate.addSeconds(start, (i / samples) * periodSec, new C.JulianDate());
      const jsDate = C.JulianDate.toDate(t);
      const pv = satellite.propagate(satrec, jsDate);
      if (!pv.position) continue;                          // guard null
      const gmst = satellite.gstime(jsDate);
      const geo = satellite.eciToGeodetic(pv.position, gmst);
      const cart = C.Cartesian3.fromRadians(geo.longitude, geo.latitude, geo.height * 1000); // km→m
      position.addSample(t, cart);
    }
    position.setInterpolationOptions({
      interpolationDegree: 5,
      interpolationAlgorithm: C.LagrangePolynomialApproximation,
    });

    const entity = v().entities.add({
      name,
      availability: new C.TimeIntervalCollection([new C.TimeInterval({ start, stop })]),
      position,
      point: { pixelSize: 8, color },
      path: {   // the orbit line: full ellipse = lead + trail = one period
        resolution: 120, leadTime: periodSec / 2, trailTime: periodSec / 2, width: 2,
        material: new C.PolylineGlowMaterialProperty({ glowPower: 0.15, color }),
      },
    });
    return { entity, start, periodSec };
  }

  function orbitBoundingSphere(entity, start, periodSec) {
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const t = C.JulianDate.addSeconds(start, (i / 64) * periodSec, new C.JulianDate());
      const p = entity.position && entity.position.getValue(t);
      if (p) pts.push(p);
    }
    return C.BoundingSphere.fromPoints(pts);   // needs ≥1 sample — guard upstream
  }

  function frameSphere(sphere, opts = {}) {
    const { headingDeg = 0, pitchDeg = -30, range = 0 } = opts;
    v().camera.flyToBoundingSphere(sphere, {
      offset: new C.HeadingPitchRange(
        C.Math.toRadians(headingDeg), C.Math.toRadians(pitchDeg), range || sphere.radius * 3.2),
      duration: 2.0,
    });
  }

  function zoomToOrbit(entity, start, periodSec) {
    frameSphere(orbitBoundingSphere(entity, start, periodSec), { pitchDeg: -35 });
  }

  const focusEntity = (entity) => v().flyTo(entity);   // simple bounding-sphere fit

  // §3 wrapper: orbital record → draw orbit, go inertial, frame it.
  function showOrbitalRecord(gislink, props) {
    const { entity, start, periodSec } =
      addSatelliteFromTLE(props.tle1, props.tle2, { name: props.name || gislink });
    enableInertialFrame(true);            // §5 — clean ellipse
    zoomToOrbit(entity, start, periodSec);
    v().shouldAnimate = true;             // walk the point around the line (app default is false)
    return entity;
  }
```

Follow the object instead of framing it: `viewer.trackedEntity = entity;` (`undefined` to release). Note the app sets `shouldAnimate: false` on the viewer (`:210`); flip it on for orbit playback, and consider restoring it when leaving the orbital view.

---

## 5. Inertial (ICRF) frame — clean orbit ellipse  *(browser JS)*

Earth-fixed scene smears an orbit into a spiral; render inertial so it draws as a stable ellipse. **Reconcile with the existing camera-reset at `vegavault.js:1342`** — when disabling, reset with `Matrix4.IDENTITY` exactly as the app already does elsewhere.

```js
  function enableInertialFrame(enabled) {
    const viewer = v();
    if (viewer._icrfHandler) {
      viewer.scene.postUpdate.removeEventListener(viewer._icrfHandler);
      viewer._icrfHandler = null;
    }
    if (!enabled) { viewer.camera.lookAtTransform(C.Matrix4.IDENTITY); return; }
    const handler = (scene, time) => {
      if (scene.mode !== C.SceneMode.SCENE3D) return;   // 3D only
      if (viewer.trackedEntity) return;                 // don't fight tracking
      const icrfToFixed = C.Transforms.computeIcrfToFixedMatrix(time);
      if (!C.defined(icrfToFixed)) return;
      const offset = C.Cartesian3.clone(viewer.camera.position);
      const transform = C.Matrix4.fromRotationTranslation(icrfToFixed);
      viewer.camera.lookAtTransform(transform, offset);
    };
    viewer._icrfHandler = handler;
    viewer.scene.postUpdate.addEventListener(handler);
  }
```

Turn on when an orbit is the focus; turn off when returning to any ground/region view (the finder's air/sea/region navigation). The app's `sceneModePicker` is disabled but `scene3DOnly` is `false`, so still guard on `SCENE3D`.

---

## 6. Moon: fly to lunar records  *(decision required — don't blindly port the draft)*

The draft's `createMoonViewer` sets `Cesium.Ellipsoid.default = Cesium.Ellipsoid.MOON` **globally, before constructing a viewer**. This app has **one long-lived Earth (WGS84) viewer** (`:210`) with terrain, OSM buildings, Stadia base maps, Split.js panes, a wiki iframe, and Supabase auth all bound to it. **Swapping the global default ellipsoid on the live page will break the Earth globe.** Pick one:

**Path A — lightweight, recommended for v1 (no lunar surface, no new asset, no ellipsoid swap).** Keep the Earth viewer. `scene.moon` already renders the real Moon at its ephemeris position (sun/moon effects exist near `:1090`). Fly toward it:

```js
  function showLunarRecord(gislink, props) {
    setDeepSpaceLook(true);                                  // §7
    // Place/reuse a marker at the Moon's real ephemeris position and frame it.
    // computeMoonPositionInEarthInertialFrame returns an INERTIAL position, so either
    // (a) view it with enableInertialFrame(true) on, or (b) transform it to the fixed
    // frame each frame via Transforms.computeIcrfToFixedMatrix. Simplest robust option:
    // point the camera at scene.moon's rendered position. Illustrative — verify at runtime.
    const e = v().entities.getById('vv-moon') || v().entities.add({
      id: 'vv-moon',
      position: new C.CallbackProperty((time) => {
        const inertial = C.Simon1994PlanetaryPositions
          .computeMoonPositionInEarthInertialFrame(time);
        const toFixed = C.Transforms.computeIcrfToFixedMatrix(time);
        return toFixed ? C.Matrix3.multiplyByVector(toFixed, inertial, new C.Cartesian3())
                       : inertial;                      // fallback near epochs w/o data
      }, false),
      point: { pixelSize: 10, color: C.Color.fromCssColorString('#C7BFA9') }, // lunar putty
    });
    v().flyTo(e, { duration: 3.0 });
    return e;
  }
```

You get an honest "fly toward the Moon" for lunar records (Apollo 17 et al.) without a lunar globe. Good enough to give offworld records a real destination and a gislink. (The ICRF→fixed transform above keeps the marker on the real Moon while the scene is Earth-fixed; drop it if you call this inside the inertial frame.)

**Path B — full lunar globe (separate route/page, its own viewer).** If you want lunar terrain and selenographic coordinates, build it on a **dedicated page** (e.g. `git/moon.html` + a small `git/moon.js`) with its **own** viewer, so `Ellipsoid.default = MOON` is set for that page only and never contends with the Earth globe:

```js
  async function createMoonViewer(containerId) {
    C.Ellipsoid.default = C.Ellipsoid.MOON;                 // page-local; safe here
    const MOON_ASSET_ID = 2684829;                          // verify in troy_teluric ion account
    const terrainProvider = await C.CesiumTerrainProvider.fromIonAssetId(MOON_ASSET_ID);
    const moon = new C.Viewer(containerId, {
      terrainProvider, baseLayer: false, skyAtmosphere: false,
      baseLayerPicker: false, geocoder: false, timeline: false, animation: false,
    });
    moon.scene.globe.enableLighting = true;
    return moon;
  }
  function flyToMoonLatLon(moon, lng, lat, heightMeters = 50_000) {
    moon.camera.flyTo({ destination: C.Cartesian3.fromDegrees(lng, lat, heightMeters), duration: 2.5 });
  }
  // Apollo 17 (Taurus–Littrow): flyToMoonLatLon(moon, 30.77, 20.19, 30_000)
```

**Recommendation:** ship **Path A** now (satisfies "location honesty" and unblocks lunar gislinks); treat Path B as a follow-up feature on its own route. Do **not** put two ellipsoids on the main page.

### Data work to make §4/§6 real (separate task — currently missing)

To drive these from actual records rather than demo constants, someone must:
1. **Assign gislinks** to the offworld source records (they don't have them yet) so `flyToGislink`/`showUapScene` can address them.
2. **Add fields to the offworld record schema + build output:** for `space`, `tle1`/`tle2` (or classical orbital elements); for `lunar`, a selenographic `lng`/`lat` (e.g. landing/observation site). Today the frontmatter (e.g. Apollo 17: `id, title, agency, type, release_date, incident_date, incident_location, …`) has none of these, and `scripts/build-*.mjs` emit `domain:'air'` with no orbital fields (see `scripts/build-hatch-data.mjs:111`).
3. **Emit `domain:'space'|'lunar'`** for those records in whichever `scripts/build-*.mjs` produces them, and include them in the layer GeoJSON so `showUapScene` finds an entity (or, for pin-less records, feed props straight from the finder).

Until that lands, wire §3 to fall back to the current "card only" behavior when `tle1/tle2` (space) or `lng/lat` (lunar) are absent — never invent coordinates (respects `Catalogue.tid`).

---

## 7. Deep-space look  *(browser JS — relative to the app's current state)*

The globe already runs atmosphere-off (`:1081`). Make this a reversible toggle rather than an absolute setter:

```js
  function setDeepSpaceLook(on) {
    const s = v().scene;
    s.skyAtmosphere.show = !on;              // app already defaults this off (:1081)
    s.globe.showGroundAtmosphere = !on;
    s.skyBox.show = true;                    // stars
    s.sun.show = true;
    s.moon.show = true;
    s.screenSpaceCameraController.maximumZoomDistance = on ? 5.0e8 : undefined; // pull far out
  }
```

When returning to a ground/region view, call `setDeepSpaceLook(false)` **and** `enableInertialFrame(false)`.

---

## 8. Module API (implement these on `window.VVSpace`)

```
// git/space.js  →  window.VVSpace = { … }
flyToLatLon(lng, lat, height, opts)                       // §2  air/sea/any altitude
focusEntity(entity)  /  frameSphere(sphere, opts)         // §4  select/frame
addSatelliteFromTLE(tle1, tle2, opts) → {entity,start,periodSec}   // §4  orbit + line
orbitBoundingSphere(entity, start, periodSec) / zoomToOrbit(...)   // §4  zoom-to-orbit
enableInertialFrame(enabled)                              // §5  clean ellipse
showOrbitalRecord(gislink, props) / showLunarRecord(gislink, props) // §3 wrappers
createMoonViewer(containerId) / flyToMoonLatLon(moon,…)   // §6  Path B only (separate page)
setDeepSpaceLook(on)                                      // §7  starfield toggle
```

Close the IIFE by returning these:

```js
  return { flyToLatLon, focusEntity, frameSphere, addSatelliteFromTLE, orbitBoundingSphere,
           zoomToOrbit, enableInertialFrame, showOrbitalRecord, showLunarRecord,
           createMoonViewer, flyToMoonLatLon, setDeepSpaceLook };
})();
```

**Wiring by record domain** (the actual dispatch is in `showUapScene`, §3):
- `air` / `sea` → existing pin `viewer.flyTo` (unchanged).
- `space` with `tle1/tle2` → `showOrbitalRecord` (`addSatelliteFromTLE` → `enableInertialFrame(true)` → `zoomToOrbit`); without a TLE → existing card-only fallback.
- `lunar` → `showLunarRecord` (Path A) or the dedicated Moon route (Path B).

---

## 9. Acceptance criteria

- Cesium bumped to ≥ 1.118 in `git/index.html`; the existing globe (base maps, OSM buildings, terrain, clustering, finder fly-tos, wiki iframe flyto) still works — **regression pass required**.
- `satellite.js` global loads; `window.VVSpace` is defined after `vegavault.js`.
- `VVSpace.flyToLatLon` flies smoothly to ground, orbit-altitude, and deep-space heights.
- `VVSpace.addSatelliteFromTLE` (demo: ISS TLE) renders a glowing periwinkle **orbit line**; `viewer.shouldAnimate = true` walks the point around it.
- `VVSpace.zoomToOrbit` pulls back and **frames the whole ellipse**.
- `VVSpace.enableInertialFrame(true)` → **clean stable ellipse** (not a smeared spiral); `false` resets via `Matrix4.IDENTITY` and ground view behaves normally.
- A `space` record with a TLE, routed through `showUapScene`, draws its orbit instead of returning card-only.
- Lunar path (A): a `lunar` record flies toward the real Moon with the deep-space look. (B, if built: `createMoonViewer` on its own page shows lunar terrain and flies to Apollo 17.)
- `setDeepSpaceLook(true)` → black, star-boxed view with Earth lit; `false` restores the normal globe.

---

## 10. Gotchas & notes (project-specific)

- **No build step.** Edits to `git/*.js` / `git/index.html` are the deploy (`netlify.toml`). `git/_headers` sets JS `Cache-Control: max-age=0, must-revalidate`, so new/changed files are picked up without cache-busting query strings.
- **No CSP** in `_headers`, so the CDN adds are fine — but keep versions **pinned** (Cesium, satellite.js) for reproducible deploys.
- **Globals only.** No `import`/`export` in `space.js`. Rely on `window.viewer`, `Cesium`, `satellite`. The file must load **after** `vegavault.js`.
- **Don't re-set the Ion token** (`vegavault.js:5`) and don't create a second Earth viewer.
- **Ellipsoid.default is global** — Path B lives on its own page for that reason (§6).
- **ICRF** only works in `SceneMode.SCENE3D` and must yield to `trackedEntity`; disable with `Matrix4.IDENTITY` to match `vegavault.js:1342`.
- **satellite.js units:** `eciToGeodetic` returns radians + kilometers — multiply height by 1000; guard null `pv.position`.
- **`BoundingSphere.fromPoints` needs ≥ 1 sample** — guard when a record has no propagable orbit.
- **TLE validity** is near its epoch; for historical incident dates the orbit line is illustrative, not precise — fine for this product, but say so in the wiki card.
- **`shouldAnimate` / `requestRenderMode`:** viewer is created with `shouldAnimate:false`, `requestRenderMode:false` (`:210`). Flip `shouldAnimate` on for orbit playback; you do **not** need manual `requestRender` since render mode is continuous.
- **Render-error suppression:** the app sets `scene.rethrowRenderErrors = false` and `showRenderLoopErrors:false`. If your orbit entity throws inside a clock tick, it'll be swallowed — watch the console listener at `vegavault.js` (`scene.renderError`).

---

## 11. Reference implementations

- Cesium **"Satellites"** and **CZML/ICRF** Sandcastle demos (canonical orbit + inertial-frame patterns).
- `github.com/Flowm/satvis` — TLE orbit viz + pass prediction with Cesium.
- `github.com/KhaledSharif/cesium-satellites` — orbits from a TLE list.
- Cesium docs: [Control the Camera](https://cesium.com/learn/cesiumjs-learn/cesiumjs-camera/) · [Space Features wiki](https://github.com/CesiumGS/cesium/wiki/Space-Features) · [Cesium Moon Terrain](https://cesium.com/blog/2024/08/06/introducing-cesium-moon-terrain/).

### Project file map (where things live)

- **Site root (Netlify publish):** `git/` — `index.html`, `vegavault.js`, `data/`, `netlify.toml`, `_headers`, `_redirects`.
- **New feature code:** `git/space.js` (create) + 3 edits in `git/index.html` (Cesium version ×2, satellite.js add, space.js add).
- **Integration seam:** `git/vegavault.js` — `showUapScene` (:446, exposed :489), `flyToGislink` (:2912), `UAP_DOMAIN_COLORS` (:329), viewer (:210), Ion token (:5), atmosphere (:1081), camera reset (:1342).
- **Domain taxonomy (UI):** `wiki-folder/tiddlers/$__custom_uap-pills.tid`, `$__custom_uap-finder-handler.tid`, `$__custom_vega-dashboard.tid`.
- **Offworld source records:** `dataSets/sources/uap-disclosure-archive/vault/Releases/*.md` (e.g. Apollo 17).
- **Build scripts (add offworld fields here):** `scripts/build-*.mjs` (e.g. `build-hatch-data.mjs`, `build-uap-data.mjs`, `build-bluebook-data.mjs`, `build-geipan-data.mjs`).

---

*Scope: Cesium camera space/orbit/Moon behaviors for the VegaVault `uap` globe. Orbit line and pins use the existing `UAP_DOMAIN_COLORS` (space `#9C9CFF`, lunar `#C7BFA9`); no separate token system needed.*
