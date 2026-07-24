// space.js — VegaVault offworld camera behaviors (VV space/orbit/Moon handoff, Path A).
//
// Classic script (no modules). Loads AFTER vegavault.js; reads the globals
// `Cesium`, `satellite` (satellite.js CDN), and `window.viewer`. Everything
// hangs off window.VVSpace.
//
// Honest visualization for card-only offworld records:
//   orbit records -> real SGP4 orbit line (ILLUSTRATIVE: mission-accurate
//                    inclination/altitude/period, epoch near mission date),
//                    rendered as a clean ellipse in the inertial (ICRF) frame.
//   lunar records -> fly toward the actual Moon at its live ephemeris position.
// Records with no offworld.json entry keep the card-only fallback — we never
// invent coordinates (Catalogue.tid: "location honesty over fake coordinates").
window.VVSpace = (function () {
    'use strict';
    const C = Cesium;
    const v = () => window.viewer;

    const SPACE_COLOR = C.Color.fromCssColorString('#9C9CFF'); // UAP_DOMAIN_COLORS.space
    const LUNAR_COLOR = C.Color.fromCssColorString('#C7BFA9'); // UAP_DOMAIN_COLORS.lunar

    let active = false;            // any space mode engaged (orbit or moon)
    let offworldPromise = null;    // lazy-cached data/offworld.json
    let orbitEntities = [];        // record-view entities we own and must clean up
    let savedClock = null;         // clock state to restore on exit
    let ambientEntities = [];      // boot "attract mode" orbit entities (separate lifecycle)
    let ambientClockSaved = null;

    // Markers: satellite icon tracking along an orbit, crosshair at the Moon
    // (falls back to the original dots if vegavault.js's icon factory is gone).
    function spaceMarker(iconName, color) {
        if (window.vvIconDataUrl) {
            return { billboard: {
                image: window.vvIconDataUrl(iconName, false),
                width: 22, height: 22, color: color,
                verticalOrigin: C.VerticalOrigin.CENTER,
            } };
        }
        return { point: { pixelSize: 9, color: color, outlineColor: C.Color.fromCssColorString('#05070A'), outlineWidth: 1.5 } };
    }

    function loadOffworld() {
        if (!offworldPromise) {
            offworldPromise = fetch('data/offworld.json')
                .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
                .catch(e => { offworldPromise = null; throw e; });
        }
        return offworldPromise;
    }

    // ---- §2: fly to Earth coordinates at any altitude -----------------------
    function flyToLatLon(lng, lat, heightMeters, opts) {
        opts = opts || {};
        v().camera.flyTo({
            destination: C.Cartesian3.fromDegrees(lng, lat, heightMeters || 0),
            orientation: { heading: 0, pitch: C.Math.toRadians(opts.pitchDeg != null ? opts.pitchDeg : -55), roll: 0 },
            duration: opts.durationSec != null ? opts.durationSec : 2.5,
            easingFunction: C.EasingFunction.QUADRATIC_IN_OUT,
        });
    }

    // ---- §4: orbit from TLE --------------------------------------------------
    // opts.ambient: boot attract-mode variant - the caller owns the clock, the
    // entity lands in ambientEntities, and sampling covers opts.windowSec (a
    // shared loop window) instead of one period.
    function addSatelliteFromTLE(tle1, tle2, opts) {
        opts = opts || {};
        const color = opts.color || SPACE_COLOR;
        const satrec = satellite.twoline2satrec(tle1, tle2);
        const periodSec = ((2 * Math.PI) / satrec.no) * 60;   // satrec.no = rad/min
        const windowSec = opts.windowSec || periodSec;
        const samples = opts.samples || Math.max(720, Math.round(720 * windowSec / periodSec));

        const start = opts.start || C.JulianDate.now();
        const stop = C.JulianDate.addSeconds(start, windowSec, new C.JulianDate());
        if (!opts.ambient) {
            const clk = v().clock;
            savedClock = savedClock || {
                startTime: clk.startTime.clone(), stopTime: clk.stopTime.clone(),
                currentTime: clk.currentTime.clone(), clockRange: clk.clockRange, multiplier: clk.multiplier,
            };
            clk.startTime = start.clone();
            clk.stopTime = stop.clone();
            clk.currentTime = start.clone();
            clk.clockRange = C.ClockRange.LOOP_STOP;
            clk.multiplier = 60;
        }

        const position = new C.SampledPositionProperty();
        for (let i = 0; i <= samples; i++) {
            const t = C.JulianDate.addSeconds(start, (i / samples) * windowSec, new C.JulianDate());
            const jsDate = C.JulianDate.toDate(t);
            const pv = satellite.propagate(satrec, jsDate);
            if (!pv || !pv.position) continue;
            const gmst = satellite.gstime(jsDate);
            const geo = satellite.eciToGeodetic(pv.position, gmst);
            position.addSample(t, C.Cartesian3.fromRadians(geo.longitude, geo.latitude, geo.height * 1000));
        }
        position.setInterpolationOptions({
            interpolationDegree: 5,
            interpolationAlgorithm: C.LagrangePolynomialApproximation,
        });

        // ISS reports get the satellite glyph; every other orbital record is a
        // capsule-era crewed mission and gets the capsule (none are ISS today).
        const iconName = /\bISS\b|international space station/i.test(opts.name || '') ? 'satellite' : 'capsule';
        const entity = v().entities.add(Object.assign({
            id: 'vv-orbit-' + (opts.name || 'sat').replace(/\W+/g, '-') + '-' + Date.now(),
            name: opts.name || 'SAT',
            // Click-through: ambient tracks open the Earth Orbit region card;
            // record-view tracks re-open their record (vegavault.js pick path).
            properties: { gislink: opts.gislink || 'GEO-OW-EO' },
            availability: new C.TimeIntervalCollection([new C.TimeInterval({ start, stop })]),
            position,
            label: Object.assign({
                text: String(opts.label || opts.name || '').slice(0, 44),
                font: '500 11px "IBM Plex Mono", monospace',
                fillColor: C.Color.fromCssColorString('#E0E9F1'),
                outlineColor: C.Color.fromCssColorString('#05070A'),
                outlineWidth: 3,
                style: C.LabelStyle.FILL_AND_OUTLINE,
                verticalOrigin: C.VerticalOrigin.BOTTOM,
                pixelOffset: new C.Cartesian2(0, -12),
            }, opts.ambient ? {
                // Boot attract mode: the track speaks for itself; text only
                // appears once the camera closes in (or on the record view).
                distanceDisplayCondition: new C.DistanceDisplayCondition(0.0, 1.0e7),
            } : {}),
            path: {   // full ellipse = lead + trail = one period
                resolution: 120,
                leadTime: periodSec / 2,
                trailTime: periodSec / 2,
                width: 2,
                material: new C.PolylineGlowMaterialProperty({ glowPower: 0.15, color }),
            },
        }, spaceMarker('satellite', color)));
        (opts.ambient ? ambientEntities : orbitEntities).push(entity);
        return { entity, start, periodSec };
    }

    // ---- Ambient orbits (boot attract mode, 2026-07-16) ----------------------
    // All unique orbit tracks from offworld.json render at load with their
    // satellite markers animating along them (60x). Cleared permanently on the
    // first real navigation (vegavault.js hooks clearAmbientOrbits there).
    // opts.limit caps how many tracks arm. The BOOT caller passes {limit:1}
    // (D1: one representative per asset type); the GEO-OW-EO card passes
    // nothing and keeps all five, because that card's whole subject is the
    // orbital regime — capping inside this function would gut it.
    let ambientSuppressed = false;
    function showAmbientOrbits(opts) {
        opts = opts || {};
        if (opts.rearm) ambientSuppressed = false;   // the OW-EO card owns its regime
        if (ambientSuppressed) return Promise.resolve(false);
        if (ambientEntities.length || active) return Promise.resolve(false);
        return loadOffworld().then(function (data) {
            // Re-check AFTER the fetch: attract mode can be cancelled during it,
            // and without this the tracks arm behind a terminator that already
            // ran and can never run again.
            if (ambientSuppressed) return false;
            if (ambientEntities.length || active) return false;   // raced a record view
            const seen = {}; const entries = [];
            Object.keys(data).forEach(function (k) {
                if (k.charAt(0) === '_') return;
                const e = data[k];
                if (!e || e.kind !== 'orbit' || !e.tle1 || !e.tle2) return;
                const key = e.tle1 + '|' + e.tle2;
                if (seen[key]) return;
                seen[key] = true; entries.push(e);
            });
            if (!entries.length) return false;
            if (opts.limit > 0) entries.length = Math.min(entries.length, opts.limit);
            let maxPeriod = 0;
            entries.forEach(function (e) {
                const satrec = satellite.twoline2satrec(e.tle1, e.tle2);
                maxPeriod = Math.max(maxPeriod, ((2 * Math.PI) / satrec.no) * 60);
            });
            const clk = v().clock;
            ambientClockSaved = {
                startTime: clk.startTime.clone(), stopTime: clk.stopTime.clone(),
                clockRange: clk.clockRange, multiplier: clk.multiplier, shouldAnimate: clk.shouldAnimate,
            };
            const start = C.JulianDate.now();
            clk.startTime = start.clone();
            clk.stopTime = C.JulianDate.addSeconds(start, maxPeriod, new C.JulianDate());
            clk.currentTime = start.clone();
            clk.clockRange = C.ClockRange.LOOP_STOP;
            clk.multiplier = 60;
            clk.shouldAnimate = true;
            // Each track wears its own theme hue (VV-ICD-001 accents; red is
            // reserved for alerts, putty for institutions) so the boot view
            // reads as distinct missions, not one tangled ribbon.
            var AMBIENT_COLORS = ['#9C9CFF', '#99CCFF', '#CC99CC', '#78C39A', '#FFB000']
                .map(function (c) { return C.Color.fromCssColorString(c); });
            entries.forEach(function (e, i) {
                addSatelliteFromTLE(e.tle1, e.tle2, {
                    ambient: true, start: start, windowSec: maxPeriod,
                    name: e.name, label: e.name,
                    color: AMBIENT_COLORS[i % AMBIENT_COLORS.length],
                });
            });
            console.log('[VVSpace] ambient orbits armed: ' + entries.length + ' tracks');
            return true;
        }).catch(function (e) {
            console.warn('[VVSpace] ambient orbits unavailable:', e);
            return false;
        });
    }

    function clearAmbientOrbits(opts) {
        // Latch by default: attract mode's terminator is one-shot, so a cancel
        // arriving while loadOffworld() is still in flight must ALSO prevent the
        // tracks from arming later. The OW-EO card re-arms via {rearm:true}.
        if (!opts || !opts.rearm) ambientSuppressed = true;
        if (!ambientEntities.length) return;
        const viewer = v();
        ambientEntities.forEach(function (e) { try { viewer.entities.remove(e); } catch (err) {} });
        ambientEntities = [];
        if (ambientClockSaved) {
            const clk = viewer.clock;
            clk.startTime = ambientClockSaved.startTime;
            clk.stopTime = ambientClockSaved.stopTime;
            clk.currentTime = C.JulianDate.now();
            clk.clockRange = ambientClockSaved.clockRange;
            clk.multiplier = 1.0;
            clk.shouldAnimate = ambientClockSaved.shouldAnimate;
            ambientClockSaved = null;
        }
        console.log('[VVSpace] ambient orbits cleared');
    }

    function orbitBoundingSphere(entity, start, periodSec) {
        const pts = [];
        for (let i = 0; i <= 64; i++) {
            const t = C.JulianDate.addSeconds(start, (i / 64) * periodSec, new C.JulianDate());
            const p = entity.position && entity.position.getValue(t);
            if (p) pts.push(p);
        }
        if (!pts.length) return null;
        return C.BoundingSphere.fromPoints(pts);
    }

    function frameSphere(sphere, opts) {
        opts = opts || {};
        v().camera.flyToBoundingSphere(sphere, {
            offset: new C.HeadingPitchRange(
                C.Math.toRadians(opts.headingDeg || 0),
                C.Math.toRadians(opts.pitchDeg != null ? opts.pitchDeg : -30),
                opts.range || sphere.radius * 3.2),
            duration: 2.0,
        });
    }

    function zoomToOrbit(entity, start, periodSec) {
        const sphere = orbitBoundingSphere(entity, start, periodSec);
        if (sphere) frameSphere(sphere, { pitchDeg: -35 });
    }

    // ---- §5: inertial (ICRF) frame — clean orbit ellipse --------------------
    function enableInertialFrame(enabled) {
        const viewer = v();
        if (viewer._icrfHandler) {
            viewer.scene.postUpdate.removeEventListener(viewer._icrfHandler);
            viewer._icrfHandler = null;
        }
        if (!enabled) { viewer.camera.lookAtTransform(C.Matrix4.IDENTITY); return; }
        const handler = function (scene, time) {
            if (scene.mode !== C.SceneMode.SCENE3D) return;
            if (viewer.trackedEntity) return;
            const icrfToFixed = C.Transforms.computeIcrfToFixedMatrix(time);
            if (!C.defined(icrfToFixed)) return;
            const offset = C.Cartesian3.clone(viewer.camera.position);
            const transform = C.Matrix4.fromRotationTranslation(icrfToFixed);
            viewer.camera.lookAtTransform(transform, offset);
        };
        viewer._icrfHandler = handler;
        viewer.scene.postUpdate.addEventListener(handler);
    }

    // ---- §7: deep-space look (relative to the app's atmosphere-off default) --
    function setDeepSpaceLook(on) {
        const s = v().scene;
        // skyAtmosphere/groundAtmosphere are ALREADY off app-wide (vegavault.js
        // ~:1079-1081); leave them off in both states.
        if (s.skyBox) s.skyBox.show = true;         // stars stay on
        if (s.sun) s.sun.show = true;
        if (s.moon) s.moon.show = true;
        // App default is POSITIVE_INFINITY (vegavault.js :925/:957) — restore that,
        // not `undefined`.
        s.screenSpaceCameraController.maximumZoomDistance = on ? 5.0e8 : Number.POSITIVE_INFINITY;
    }

    // ---- Moon (Path A): fly toward the real ephemeris Moon ------------------
    function showLunarRecord(gislink, entry) {
        setDeepSpaceLook(true);
        const viewer = v();
        let e = viewer.entities.getById('vv-moon');
        if (!e) {
            e = viewer.entities.add(Object.assign({
                id: 'vv-moon',
                // Clicking the Moon marker opens the Lunar Orbit region card.
                properties: { gislink: 'GEO-OW-LO' },
                position: new C.CallbackProperty(function (time) {
                    const inertial = C.Simon1994PlanetaryPositions
                        .computeMoonPositionInEarthInertialFrame(time, new C.Cartesian3());
                    const toFixed = C.Transforms.computeIcrfToFixedMatrix(time);
                    return toFixed
                        ? C.Matrix3.multiplyByVector(toFixed, inertial, new C.Cartesian3())
                        : inertial;
                }, false),
                label: {
                    text: (entry && entry.site) ? String(entry.site).slice(0, 44) : 'THE MOON',
                    font: '500 11px "IBM Plex Mono", monospace',
                    fillColor: C.Color.fromCssColorString('#E0E9F1'),
                    outlineColor: C.Color.fromCssColorString('#05070A'),
                    outlineWidth: 3,
                    style: C.LabelStyle.FILL_AND_OUTLINE,
                    verticalOrigin: C.VerticalOrigin.BOTTOM,
                    pixelOffset: new C.Cartesian2(0, -14),
                },
            }, spaceMarker('crosshair', LUNAR_COLOR)));
            orbitEntities.push(e);
        } else if (entry && entry.site && e.label) {
            e.label.text = String(entry.site).slice(0, 44);
        }
        // Frame the Moon generously — a bare flyTo on a point entity frames far
        // too tight. ~4,000 km radius sphere at the Moon's current position.
        const now = viewer.clock.currentTime;
        const pos = e.position.getValue(now);
        if (pos) {
            viewer.camera.flyToBoundingSphere(new C.BoundingSphere(pos, 4.0e6), {
                offset: new C.HeadingPitchRange(0, C.Math.toRadians(-15), 2.6e7),
                duration: 3.0,
            });
        }
        active = true;
        return true;
    }

    // ---- Orbit wrapper -------------------------------------------------------
    function showOrbitalRecord(gislink, entry) {
        const r = addSatelliteFromTLE(entry.tle1, entry.tle2, {
            name: entry.name || gislink,
            label: (entry.name || gislink) + (entry.illustrative ? ' · ILLUSTRATIVE ORBIT' : ''),
            gislink: gislink,
        });
        setDeepSpaceLook(true);
        enableInertialFrame(true);
        zoomToOrbit(r.entity, r.start, r.periodSec);
        v().clock.shouldAnimate = true;
        active = true;
        return true;
    }

    // ---- Dispatcher (the integration seam calls this) ------------------------
    // Returns a promise of true when the record was handled offworld.
    function showOffworldRecord(gislink) {
        return loadOffworld().then(function (data) {
            const entry = data[gislink];
            if (!entry) return false;                     // card-only fallback stands
            clearAmbientOrbits();                         // attract mode yields to the record view
            exitSpaceMode();                              // clean slate between offworld views
            if (entry.kind === 'orbit' && entry.tle1 && entry.tle2) {
                return showOrbitalRecord(gislink, entry);
            }
            if (entry.kind === 'moon') {
                return showLunarRecord(gislink, entry);
            }
            return false;
        }).catch(function (e) {
            console.warn('[VVSpace] offworld data unavailable:', e);
            return false;
        });
    }

    // ---- Exit: restore the normal globe --------------------------------------
    function exitSpaceMode() {
        if (!active && !orbitEntities.length) return;
        const viewer = v();
        orbitEntities.forEach(function (e) { try { viewer.entities.remove(e); } catch (err) {} });
        orbitEntities = [];
        viewer.trackedEntity = undefined;
        enableInertialFrame(false);                       // Matrix4.IDENTITY reset (app idiom)
        setDeepSpaceLook(false);
        if (savedClock) {
            const clk = viewer.clock;
            clk.startTime = savedClock.startTime;
            clk.stopTime = savedClock.stopTime;
            clk.currentTime = C.JulianDate.now();
            clk.clockRange = savedClock.clockRange;
            clk.multiplier = 1.0;
            savedClock = null;
        }
        viewer.clock.shouldAnimate = false;               // app default (viewer :238)
        active = false;
        console.log('[VVSpace] space mode exited — globe restored');
    }

    const isActive = function () { return active; };

    console.log('[VVSpace] offworld camera module armed');
    return {
        flyToLatLon: flyToLatLon,
        addSatelliteFromTLE: addSatelliteFromTLE,
        orbitBoundingSphere: orbitBoundingSphere,
        frameSphere: frameSphere,
        zoomToOrbit: zoomToOrbit,
        enableInertialFrame: enableInertialFrame,
        setDeepSpaceLook: setDeepSpaceLook,
        showOrbitalRecord: showOrbitalRecord,
        showLunarRecord: showLunarRecord,
        showOffworldRecord: showOffworldRecord,
        showAmbientOrbits: showAmbientOrbits,
        clearAmbientOrbits: clearAmbientOrbits,
        exitSpaceMode: exitSpaceMode,
        isActive: isActive,
    };
})();
