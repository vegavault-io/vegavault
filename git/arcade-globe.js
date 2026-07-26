// arcade-globe.js — a small, safe overlay API letting an arcade game drive the globe.
//
// Classic script (no modules), loaded by index.html after vegavault.js. Reads the
// globals `Cesium` and `window.viewer`; everything hangs off window.VVArcadeGlobe.
// This file may evaluate while the globe is still booting, so EVERY entry point is
// a silent no-op until available() is true.
//
// ===========================================================================
// WHY THIS FILE IS SO CONSERVATIVE — read docs/DECISIONS.md D-035 and D-039 §5
// before changing anything below.
//
// Render-loop errors here are SILENT by design (showRenderLoopErrors:false at
// vegavault.js:234, rethrowRenderErrors=false at :273). A mistake does not throw
// a visible error — the globe freezes or blanks minutes later, and the watchdog
// burns its 8 recoveries first. The three rules that follow are measured, not
// stylistic:
//
//   1. NEVER flip `show`/`width`, or assign a new `material`, on terrain-clamped
//      ground geometry. Cesium's ground batches are keyed by value, so any of
//      those MOVES the entity between batches and re-tessellates it; the churned
//      GroundPrimitives/GeometryInstances stay reachable (measured
//      GeometryInstance 1,432 -> 8,428, ~200-320 MB retained PER navigation,
//      climbing to renderer OOM). The one rebuild-free recolour channel is
//      vvBindPaintChannel/vvSetMatColor in vegavault.js (~:1007): a
//      CallbackProperty reading a mutated state object stashed on the graphics as
//      `_vvColorState`. litCountry/litContinent write to THAT SAME state object.
//      They do not create a second channel, and if the channel is absent on a
//      graphics object they do nothing rather than falling back to a material
//      assignment.
//   2. Every polygon sets arcType GEODESIC AT CREATION. The GeoJSON default
//      (RHUMB) froze the boot globe 12/12 via RangeError in
//      computeRhumbLineSubdivision. We create no polygons at all here, which is
//      the strongest form of compliance; polylines below are NOT clamped.
//   3. Billboards and non-clamped entities are EXEMPT from the retention
//      constraint (D-039 §5). They are therefore the primitive of choice for
//      every transient game object — a billboard `show` flip is safe.
//
// Everything transient we add lives on ONE dedicated CustomDataSource
// ('vv-arcade'), so end() can drop the lot in a single call and cannot miss a
// stray entity. Recoloured region polygons are the only thing we mutate in
// place, and each one is snapshotted the first time it is touched.
// ===========================================================================

window.VVArcadeGlobe = (function () {
    'use strict';

    var DS_NAME = 'vv-arcade';
    var BEAM_ALT = 1.2e6;          // top of a beam, metres
    var BEAM_MS = 1200;            // in-and-out duration
    var FADE_MS = 600;             // litCountry ease-in
    var MARK_NEAR = 0.0;
    var MARK_FAR = 4.0e7;          // gate everything (D-035 note 4: far=0 is a documented failure)

    // ---- state -------------------------------------------------------------
    var active = false;
    var slug = null;
    var ds = null;                 // our CustomDataSource, created on begin()
    var ticking = false;           // is our single preUpdate listener attached?
    var animators = [];            // { fn(nowMs) -> bool keepGoing }
    var painted = [];              // { st, orig }  — snapshot of every colour we changed
    var marks = [];                // { entity, tag, dieAt }
    var hidden = [];               // { ds, show } — record layers we hid, to restore
    var camSnap = null;            // camera pose at begin(), restored on end()
    var flownTo = null;            // last region flown to, so we fly once per stage

    /* The archive's own content, hidden for the duration of a game. These are
       BILLBOARD + LABEL datasources, not terrain-clamped ground geometry, so
       flipping `show` on them is safe — the retention constraint that bans
       show-flipping (D-035) applies to clamped polygons, and D-039 §5 carves
       billboards out explicitly. `region-world` is NOT in this list and must
       never be: hiding it that way is the exact documented failure. */
    var RECORD_LAYERS = ['uap-wargov', 'institutions'];

    /* The source-folder chips do NOT live in a datasource — they are added
       straight to viewer.entities (vegavault.js ~:2767), so hiding datasources
       alone leaves six record counters floating over the game board. Matched by
       id prefix. The one other root entity is the ambient orbit track, which is
       scenery rather than a record and stays: on a globe cleared for a game it
       reads as the sky still turning, and DEBRIS in particular wants it. */
    var RECORD_ENTITY_PREFIX = 'vv-srcfolder-';
    var seq = 0;

    // Hidden-tab clock, same idiom as vvMarkerMotion (vegavault.js ~:1451): a
    // restored tab must not teleport every animation forward by the gap.
    var hiddenAt = null, hiddenTotal = 0;
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) hiddenAt = performance.now();
        else if (hiddenAt != null) { hiddenTotal += performance.now() - hiddenAt; hiddenAt = null; }
    });
    function clock() { return (hiddenAt != null ? hiddenAt : performance.now()) - hiddenTotal; }

    // ---- guards ------------------------------------------------------------
    function viewer() { return window.viewer; }
    function ready() {
        return !!(window.Cesium && window.viewer && window.viewer.scene && !window.viewer.isDestroyed());
    }
    /** The WORLD region layer, by the name ensureRegionLayer gives it. Null until loaded. */
    function worldDs() {
        if (!ready()) return null;
        try {
            var all = viewer().dataSources;
            for (var i = 0; i < all.length; i++) if (all.get(i).name === 'region-world') return all.get(i);
        } catch (e) { /* viewer torn down mid-call */ }
        return null;
    }
    function available() { return !!(ready() && worldDs()); }

    function color(css, alpha) {
        var c;
        try { c = Cesium.Color.fromCssColorString(css || '#5AC8E0'); } catch (e) { c = null; }
        if (!c) c = Cesium.Color.fromCssColorString('#5AC8E0');
        return (typeof alpha === 'number') ? c.withAlpha(alpha) : c;
    }

    // ---- the ONE scheduler -------------------------------------------------
    // All animation goes through a single scene.preUpdate listener (the
    // installBootAutoPan idiom, vegavault.js ~:2796). dt is clamped and hidden
    // frames do no work.
    function tick() {
        if (!ready()) return;
        if (document.hidden) return;
        var now = clock();
        for (var i = animators.length - 1; i >= 0; i--) {
            var keep = true;
            try { keep = animators[i](now); } catch (e) { keep = false; }
            if (!keep) animators.splice(i, 1);
        }
        for (var j = marks.length - 1; j >= 0; j--) {
            if (marks[j].dieAt != null && now >= marks[j].dieAt) {
                dropEntity(marks[j].entity);
                marks.splice(j, 1);
            }
        }
    }
    function startTicking() {
        if (ticking || !ready()) return;
        viewer().scene.preUpdate.addEventListener(tick);
        ticking = true;
    }
    function stopTicking() {
        if (!ticking) return;
        try { viewer().scene.preUpdate.removeEventListener(tick); } catch (e) { /* torn down */ }
        ticking = false;
    }
    function animate(fn) { animators.push(fn); startTicking(); }

    // ---- our own entity bucket --------------------------------------------
    // Created ONCE and reused for the life of the page, deliberately. Adding and
    // removing a CustomDataSource per begin()/end() makes DataSourceDisplay build
    // and drop a whole visualizer set each time, and the dropped
    // BillboardCollections stayed reachable: measured 3 -> 8 over 25 begin/end
    // cycles under forced GC, i.e. unbounded. One persistent, EMPTY datasource
    // costs nothing and leaks nothing. end() empties it rather than removing it —
    // an empty datasource draws nothing and is not residue a user can see.
    function ensureDs() {
        if (!ready()) return null;
        if (ds) return ds;
        try {
            ds = new Cesium.CustomDataSource(DS_NAME);
            viewer().dataSources.add(ds);
        } catch (e) { ds = null; }
        return ds;
    }
    function addEntity(opts) {
        var d = ensureDs();
        if (!d) return null;
        try { return d.entities.add(opts); } catch (e) { return null; }
    }
    function dropEntity(e) {
        if (!e || !ds) return;
        try { ds.entities.remove(e); } catch (err) { /* already gone */ }
    }

    // ---- the paint channel (rule 1) ---------------------------------------
    // We write to the SAME `_vvColorState` object vvBindPaintChannel installed.
    // No material assignment, no show flip, no width write — nothing that could
    // fire definitionChanged on clamped ground geometry.
    function channelOf(graphics) {
        return (graphics && graphics._vvColorState) ? graphics._vvColorState : null;
    }
    function snapshot(st) {
        for (var i = 0; i < painted.length; i++) if (painted[i].st === st) return;
        painted.push({ st: st, orig: Cesium.Color.clone(st.c) });
    }
    /** Set a bound channel's colour, snapshotting the original exactly once. */
    function paint(graphics, c) {
        var st = channelOf(graphics);
        if (!st) return false;          // unbound graphics: do NOT fall back to material assignment
        snapshot(st);
        Cesium.Color.clone(c, st.c);
        return true;
    }
    function restoreAllPaint() {
        for (var i = 0; i < painted.length; i++) {
            try { Cesium.Color.clone(painted[i].orig, painted[i].st.c); } catch (e) { /* channel gone */ }
        }
        painted.length = 0;
    }

    /** The polygon + outline polyline graphics belonging to one ISO, from the WORLD layer. */
    function graphicsFor(iso) {
        var d = worldDs();
        if (!d || !iso) return null;
        var out = { polygon: null, polyline: null };
        try {
            var time = viewer().clock.currentTime;
            var vals = d.entities.values;
            for (var i = 0; i < vals.length; i++) {
                var e = vals[i];
                var p = e.properties && e.properties.getValue(time);
                if (!p) continue;
                if (e.polygon && p.iso === iso) out.polygon = e.polygon;
                else if (e.polyline && p.vvOutlineFor === iso) out.polyline = e.polyline;
            }
        } catch (err) { return null; }
        return (out.polygon || out.polyline) ? out : null;
    }

    // ---- continents --------------------------------------------------------
    var continentsPromise = null;
    function loadContinents() {
        if (!continentsPromise) {
            continentsPromise = fetch('data/continents.json')
                .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
                .catch(function (e) { continentsPromise = null; throw e; });
        }
        return continentsPromise;
    }

    // ---- boundaries / centroid --------------------------------------------
    var boundaryPromise = null;
    var centroidCache = {};
    function loadBoundaries() {
        if (!boundaryPromise) {
            boundaryPromise = fetch('data/boundaries/world-countries.geojson')
                .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
                .then(function (gj) {
                    // Representative point = area-weighted centroid of the LARGEST ring.
                    // The bounding-box centre is wrong in the ways that show: it puts the
                    // US in Kansas (Alaska + Hawaii drag the box) and Indonesia in the sea.
                    (gj.features || []).forEach(function (f) {
                        var iso = f.properties && f.properties.iso;
                        if (!iso) return;
                        var c = ringCentroid(f.geometry);
                        if (c) centroidCache[iso] = c;
                    });
                    return centroidCache;
                })
                .catch(function (e) { boundaryPromise = null; throw e; });
        }
        return boundaryPromise;
    }
    function ringCentroid(geom) {
        if (!geom) return null;
        var polys = geom.type === 'Polygon' ? [geom.coordinates]
            : geom.type === 'MultiPolygon' ? geom.coordinates : null;
        if (!polys) return null;
        var best = null, bestArea = -1;
        for (var i = 0; i < polys.length; i++) {
            var ring = polys[i] && polys[i][0];
            if (!ring || ring.length < 3) continue;
            var a = 0, cx = 0, cy = 0;
            for (var j = 0, k = ring.length - 1; j < ring.length; k = j++) {
                var x0 = ring[k][0], y0 = ring[k][1], x1 = ring[j][0], y1 = ring[j][1];
                var f = x0 * y1 - x1 * y0;
                a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
            }
            a *= 0.5;
            var area = Math.abs(a);
            if (area <= 1e-12 || area <= bestArea) continue;
            bestArea = area;
            best = [cx / (6 * a), cy / (6 * a)];
        }
        return best;
    }
    /** Representative point for a country: [lng, lat], or null until boundaries load. */
    function centroid(iso) {
        if (centroidCache[iso]) return centroidCache[iso].slice();
        loadBoundaries().catch(function () { /* offline: centroid stays null */ });
        return null;
    }

    // ---- glyph billboards (rule 3: the safe primitive) ---------------------
    // Drawn to an offscreen canvas and handed to Cesium as the canvas itself —
    // no image fetches, so a mark can never be blocked or slow.
    var glyphCache = {};
    function glyphCanvas(glyph, css) {
        var key = glyph + '|' + css;
        if (glyphCache[key]) return glyphCache[key];
        var size = 64;
        var cv = document.createElement('canvas');
        cv.width = cv.height = size;
        var g = cv.getContext('2d');
        if (!g) return null;
        g.clearRect(0, 0, size, size);
        g.beginPath();
        g.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
        g.fillStyle = 'rgba(5, 7, 10, 0.72)';
        g.fill();
        g.lineWidth = 2.5;
        g.strokeStyle = css;
        g.stroke();
        g.font = '600 30px "IBM Plex Mono", ui-monospace, monospace';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = css;
        g.fillText(String(glyph == null ? '*' : glyph).slice(0, 2), size / 2, size / 2 + 1);
        glyphCache[key] = cv;
        return cv;
    }

    // ===================== public API ======================================

    /** Enter game-overlay mode. Safe to call twice; a second call re-tags. */
    function begin(gameSlug) {
        if (!available()) return false;
        slug = gameSlug || 'arcade';
        active = true;
        ensureDs();
        hideRecords();
        snapCamera();
        flownTo = null;
        // Warm the continent data NOW. flyToContinent resolves it before it can
        // move the camera, and on a cold cache that delay swallowed the very
        // first flight of a run — measured: stage 1 never left the boot view,
        // the camera merely kept drifting under attract mode, and the first
        // continent the player unlocked was the one they did not get shown.
        loadContinents();
        loadBoundaries().catch(function () { /* offline: flights degrade to none */ });
        startTicking();
        return true;
    }

    /* Clear the archive off the globe for the duration of a game. A board with
       154 record pins and 132 institution pins scattered over it is not a board
       — and leaving them up muddles the two modes the app is trying to keep
       distinct. Their prior `show` is remembered rather than assumed true, so a
       layer the user had already toggled off stays off afterwards. */
    function hideRecords() {
        var v = viewer();
        if (!v) return;
        for (var i = 0; i < v.dataSources.length; i++) {
            var d = v.dataSources.get(i);
            if (!d || RECORD_LAYERS.indexOf(d.name) === -1) continue;
            hidden.push({ ds: d, show: d.show });
            try { d.show = false; } catch (e) { /* torn down mid-flight */ }
        }
        // ...and the root-level source-folder chips.
        try {
            var ents = v.entities.values;
            for (var j = 0; j < ents.length; j++) {
                var e = ents[j];
                if (String(e.id).indexOf(RECORD_ENTITY_PREFIX) !== 0) continue;
                hidden.push({ ent: e, show: e.show });
                e.show = false;
            }
        } catch (e2) { /* entity collection mutating; skip */ }
    }

    function showRecords() {
        for (var i = 0; i < hidden.length; i++) {
            var h = hidden[i];
            try { (h.ds || h.ent).show = h.show; } catch (e) { /* gone */ }
        }
        hidden.length = 0;
    }

    function snapCamera() {
        var v = viewer();
        if (!v || camSnap) return;
        try {
            var c = v.camera;
            camSnap = {
                destination: window.Cesium.Cartesian3.clone(c.positionWC, new window.Cesium.Cartesian3()),
                heading: c.heading, pitch: c.pitch, roll: c.roll
            };
        } catch (e) { camSnap = null; }
    }

    function restoreCamera() {
        var v = viewer();
        if (!v || !camSnap) { camSnap = null; return; }
        try {
            v.camera.flyTo({
                destination: camSnap.destination,
                orientation: { heading: camSnap.heading, pitch: camSnap.pitch, roll: camSnap.roll },
                duration: 1.1
            });
        } catch (e) { /* a camera we cannot restore is not worth throwing over */ }
        camSnap = null;
    }

    /**
     * Fly to a region as it comes online. Throttled by CALLER-SUPPLIED key —
     * flying on every country would be unusable, so the shell passes a key that
     * only changes when a new continent starts.
     * opts: { key, height }
     */
    function flyTo(lng, lat, opts) {
        if (!active || !available()) return false;
        opts = opts || {};
        var key = opts.key == null ? (lng + ',' + lat) : String(opts.key);
        if (key === flownTo) return false;      // already looking at it
        flownTo = key;
        var v = viewer();
        try {
            // Cancel attract mode first, or its per-frame camera.rotate fights
            // the flight and the globe visibly stutters.
            if (window.vvAutoPanCancel) window.vvAutoPanCancel();
            v.camera.flyTo({
                destination: window.Cesium.Cartesian3.fromDegrees(
                    lng, lat, typeof opts.height === 'number' ? opts.height : 1.4e7),
                duration: typeof opts.duration === 'number' ? opts.duration : 1.8
            });
        } catch (e) { return false; }
        return true;
    }

    /** Fly to a continent's mean position, from the countries we already have. */
    function flyToContinent(code, opts) {
        if (!active || !available()) return false;
        opts = opts || {};
        if (String(opts.key || code) === flownTo) return false;
        Promise.all([loadContinents(), loadBoundaries()]).then(function (res) {
            if (!active) return;
            var doc = res[0];
            var c = doc && doc.continents && doc.continents[code];
            if (!c || !c.iso || !c.iso.length) return;
            var sx = 0, sy = 0, sz = 0, n = 0;
            for (var i = 0; i < c.iso.length; i++) {
                var p = centroid(c.iso[i]);
                if (!p) continue;
                // Average on the SPHERE, not in degrees: a continent spanning
                // the antimeridian (Oceania does) averages to the wrong side of
                // the planet if you mean the raw longitudes.
                var la = p[1] * Math.PI / 180, lo = p[0] * Math.PI / 180;
                sx += Math.cos(la) * Math.cos(lo);
                sy += Math.cos(la) * Math.sin(lo);
                sz += Math.sin(la);
                n++;
            }
            if (!n) return;
            var lon = Math.atan2(sy / n, sx / n) * 180 / Math.PI;
            var hyp = Math.sqrt((sx / n) * (sx / n) + (sy / n) * (sy / n));
            var lat = Math.atan2(sz / n, hyp) * 180 / Math.PI;
            flyTo(lon, lat, { key: opts.key || code, height: opts.height || 1.6e7 });
        });
        return true;
    }

    /**
     * Restore the globe exactly as it was. THE most important function here:
     * leaving residue on the archive's globe after a game exits is the worst
     * failure mode. Every entity we added is removed with its whole datasource,
     * every colour we changed is restored from its snapshot, and the single
     * preUpdate listener is detached. Idempotent and never throws.
     */
    function end() {
        animators.length = 0;
        marks.length = 0;
        restoreAllPaint();
        showRecords();
        restoreCamera();
        flownTo = null;
        stopTicking();
        // Empty the bucket, do NOT remove it — see ensureDs for the measurement.
        if (ds) { try { ds.entities.removeAll(); } catch (e) { /* torn down */ } }
        active = false;
        slug = null;
        return true;
    }

    /**
     * Light one country through the existing paint channel.
     * opts: { color, alpha, fade }. fade eases the alpha in over ~600 ms via the
     * scheduler — a value write per frame, zero geometry churn.
     */
    function litCountry(iso, opts) {
        if (!active || !available()) return false;
        var g = graphicsFor(iso);
        if (!g) return false;
        opts = opts || {};
        var target = color(opts.color, typeof opts.alpha === 'number' ? opts.alpha : 0.45);
        var fadeMs = opts.fade === false ? 0 : (typeof opts.fade === 'number' ? opts.fade : FADE_MS);

        if (!fadeMs) {
            if (g.polygon) paint(g.polygon, target);
            if (g.polyline) paint(g.polyline, target.withAlpha(Math.min(1, target.alpha + 0.4)));
            return true;
        }
        // Snapshot now so `from` is the pre-game colour even if the ease is cut short.
        var fromFill = g.polygon && channelOf(g.polygon) ? Cesium.Color.clone(channelOf(g.polygon).c) : null;
        if (g.polygon) paint(g.polygon, fromFill || target);
        var fromLine = g.polyline && channelOf(g.polyline) ? Cesium.Color.clone(channelOf(g.polyline).c) : null;
        if (g.polyline) paint(g.polyline, fromLine || target);
        var t0 = clock();
        var lineTarget = target.withAlpha(Math.min(1, target.alpha + 0.4));
        var scratch = new Cesium.Color();
        animate(function (now) {
            var k = Math.min(1, (now - t0) / fadeMs);
            var e = k * k * (3 - 2 * k);   // smoothstep
            if (g.polygon && fromFill) paint(g.polygon, Cesium.Color.lerp(fromFill, target, e, scratch));
            if (g.polyline && fromLine) paint(g.polyline, Cesium.Color.lerp(fromLine, lineTarget, e, scratch));
            return k < 1;
        });
        return true;
    }

    /**
     * Light a fraction t (0..1) of a continent's countries.
     * The iso list is taken in FILE ORDER (continents.json is sorted and stable),
     * so the lit prefix only ever grows as t grows: repeated calls are monotonic
     * and cannot flicker.
     */
    function litContinent(code, t, opts) {
        if (!active || !available()) return false;
        var frac = Math.max(0, Math.min(1, typeof t === 'number' ? t : 1));
        loadContinents().then(function (doc) {
            if (!active) return;
            var c = doc && doc.continents && doc.continents[code];
            if (!c || !c.iso) return;
            var n = Math.round(c.iso.length * frac);
            for (var i = 0; i < n; i++) litCountry(c.iso[i], opts);
        }).catch(function () { /* continents.json missing: silent no-op */ });
        return true;
    }

    /**
     * A vertical polyline from a country's centroid up to ~1.2e6 m, animated in
     * and out over ~1.2 s. NOT terrain-clamped, so it is exempt from the ground-
     * batch constraint — but the animation still runs through the colour channel
     * (alpha), never through `width`, which would rebuild the polyline batch.
     */
    function beam(iso, opts) {
        if (!active || !available()) return false;
        opts = opts || {};
        var start = function (lnglat) {
            if (!active || !lnglat) return;
            var base = color(opts.color, 1.0);
            var alt = typeof opts.alt === 'number' ? opts.alt : BEAM_ALT;
            var dur = typeof opts.duration === 'number' ? opts.duration : BEAM_MS;
            var st = { c: base.withAlpha(0.0) };
            var e = addEntity({
                polyline: {
                    positions: Cesium.Cartesian3.fromDegreesArrayHeights([
                        lnglat[0], lnglat[1], 0,
                        lnglat[0], lnglat[1], alt,
                    ]),
                    width: typeof opts.width === 'number' ? opts.width : 2.5,
                    clampToGround: false,
                    material: new Cesium.ColorMaterialProperty(
                        new Cesium.CallbackProperty(function () { return st.c; }, false)),
                    distanceDisplayCondition: new Cesium.DistanceDisplayCondition(MARK_NEAR, MARK_FAR),
                },
            });
            if (!e) return;
            var t0 = clock();
            animate(function (now) {
                var k = (now - t0) / dur;
                if (k >= 1) { dropEntity(e); return false; }
                // triangular in/out on ALPHA only — no width or show writes
                var a = k < 0.5 ? k * 2 : (1 - k) * 2;
                Cesium.Color.clone(base.withAlpha(a * (typeof opts.alpha === 'number' ? opts.alpha : 0.9)), st.c);
                return true;
            });
        };
        var c = centroid(iso);
        if (c) start(c);
        else loadBoundaries().then(function () { start(centroid(iso)); }).catch(function () { /* no beam */ });
        return true;
    }

    /**
     * A BILLBOARD at a position, optionally at altitude. The safe primitive —
     * prefer it for everything transient.
     * opts: { glyph, color, alt, scale, ttl, tag }
     */
    function mark(lng, lat, opts) {
        if (!active || !available()) return null;
        if (typeof lng !== 'number' || typeof lat !== 'number') return null;
        opts = opts || {};
        var css = (opts.color || '#5AC8E0');
        var cv = glyphCanvas(opts.glyph == null ? '*' : opts.glyph, css);
        if (!cv) return null;
        var e = addEntity({
            position: Cesium.Cartesian3.fromDegrees(lng, lat, typeof opts.alt === 'number' ? opts.alt : 0),
            billboard: {
                image: cv,
                scale: typeof opts.scale === 'number' ? opts.scale : 0.55,
                verticalOrigin: Cesium.VerticalOrigin.CENTER,
                horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
                // Rule 4: nothing gets an ungated far plane.
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(MARK_NEAR, MARK_FAR),
            },
            properties: { vvArcadeTag: opts.tag || 'default', vvArcadeSeq: ++seq },
        });
        if (!e) return null;
        marks.push({
            entity: e,
            tag: opts.tag || 'default',
            dieAt: typeof opts.ttl === 'number' ? clock() + opts.ttl : null,
        });
        startTicking();
        return e;
    }

    /** A simple circular polyline at altitude, for orbital sectors. Non-clamped. */
    function orbitRing(alt, opts) {
        if (!active || !available()) return null;
        opts = opts || {};
        var a = typeof alt === 'number' ? alt : 8.0e5;
        var inc = typeof opts.inclination === 'number' ? opts.inclination : 0;
        var steps = 128, pts = [];
        for (var i = 0; i <= steps; i++) {
            var th = (i / steps) * 360;
            // A great circle tilted by `inc`, sampled in degrees — enough for a
            // decorative sector ring, and cheap.
            var lng = th - 180;
            var lat = inc * Math.sin(Cesium.Math.toRadians(th));
            pts.push(lng, lat, a);
        }
        var e = addEntity({
            polyline: {
                positions: Cesium.Cartesian3.fromDegreesArrayHeights(pts),
                width: typeof opts.width === 'number' ? opts.width : 1.6,
                clampToGround: false,
                material: new Cesium.ColorMaterialProperty(color(opts.color, typeof opts.alpha === 'number' ? opts.alpha : 0.6)),
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(MARK_NEAR, MARK_FAR),
            },
            properties: { vvArcadeTag: opts.tag || 'orbit' },
        });
        if (e) marks.push({ entity: e, tag: opts.tag || 'orbit', dieAt: typeof opts.ttl === 'number' ? clock() + opts.ttl : null });
        return e;
    }

    /** Remove marks by tag (all of ours when tag is omitted). */
    function clearMarks(tag) {
        for (var i = marks.length - 1; i >= 0; i--) {
            if (tag == null || marks[i].tag === tag) {
                dropEntity(marks[i].entity);
                marks.splice(i, 1);
            }
        }
        return true;
    }

    return {
        available: available,
        begin: begin,
        end: end,
        litCountry: litCountry,
        litContinent: litContinent,
        beam: beam,
        mark: mark,
        orbitRing: orbitRing,
        clearMarks: clearMarks,
        centroid: centroid,
        flyTo: flyTo,
        flyToContinent: flyToContinent,
        // Read-only probe, same pattern as window.vvRegionProbe — the headless
        // harness reads these; they mutate nothing.
        _probe: function () {
            return {
                active: active, slug: slug, ticking: ticking,
                hiddenLayers: hidden.length, flownTo: flownTo,
                animators: animators.length, marks: marks.length,
                painted: painted.length,
                entities: ds ? ds.entities.values.length : 0,
            };
        },
    };
})();
