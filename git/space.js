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
    let activeMode = null;         // 'lunar' | 'orbit' | null — which one
    let offworldPromise = null;    // lazy-cached data/offworld.json
    let orbitEntities = [];        // record-view entities we own and must clean up
    let ambientEntities = [];      // boot "attract mode" orbit entities (separate lifecycle)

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
    // opts.ambient: boot attract-mode variant — the entity lands in
    // ambientEntities (separate lifecycle) and its label is distance-gated.
    function addSatelliteFromTLE(tle1, tle2, opts) {
        opts = opts || {};
        const color = opts.color || SPACE_COLOR;
        const satrec = satellite.twoline2satrec(tle1, tle2);
        const periodSec = ((2 * Math.PI) / satrec.no) * 60;   // satrec.no = rad/min
        const start = opts.start || C.JulianDate.now();

        // One period of real SGP4, in metres, INERTIAL. 180 segments is plenty
        // for a smooth ellipse and keeps the per-frame rotation cheap.
        const SEG = 180;
        const eci = [];
        for (let i = 0; i <= SEG; i++) {
            const t = C.JulianDate.addSeconds(start, (i / SEG) * periodSec, new C.JulianDate());
            const pv = satellite.propagate(satrec, C.JulianDate.toDate(t));
            if (!pv || !pv.position) continue;
            eci.push(new C.Cartesian3(pv.position.x * 1000, pv.position.y * 1000, pv.position.z * 1000));
        }
        if (eci.length < 8) return null;   // propagation failed — draw nothing rather than a stub

        function icrfToFixed(p, time) {
            const M = C.Transforms.computeIcrfToFixedMatrix(time);
            return M ? C.Matrix3.multiplyByVector(M, p, new C.Cartesian3()) : C.Cartesian3.clone(p);
        }
        // 60x real time, which is what the old clock multiplier meant. Driven by
        // WALL CLOCK, not viewer.clock: exitSpaceMode sets shouldAnimate=false
        // and clearAmbientOrbits resets multiplier, either of which would freeze
        // every capsule on the first navigation (the D-050 lesson, applied here).
        const lapMs = (periodSec / 60) * 1000;
        function capsuleAt(time) {
            const f = ((performance.now() / lapMs) % 1) * (eci.length - 1);
            const i = Math.floor(f);
            const p = C.Cartesian3.lerp(eci[i], eci[Math.min(i + 1, eci.length - 1)], f - i, new C.Cartesian3());
            return icrfToFixed(p, time);
        }

        const entity = v().entities.add(Object.assign({
            id: 'vv-orbit-' + (opts.name || 'sat').replace(/\W+/g, '-') + '-' + Date.now(),
            name: opts.name || 'SAT',
            // Click-through: ambient tracks open the Earth Orbit region card;
            // record-view tracks re-open their record (vegavault.js pick path).
            properties: { gislink: opts.gislink || 'GEO-OW-EO' },
            position: new C.CallbackProperty(capsuleAt, false),
            polyline: {
                // The COMPLETE orbit, redrawn every frame. No availability
                // window to be clipped by and no lead/trail arithmetic to get
                // wrong — the whole loop is always on screen.
                positions: new C.CallbackProperty(function (time) {
                    const M = C.Transforms.computeIcrfToFixedMatrix(time);
                    if (!M) return eci.slice();
                    return eci.map(p => C.Matrix3.multiplyByVector(M, p, new C.Cartesian3()));
                }, false),
                width: 2,
                material: new C.PolylineGlowMaterialProperty({ glowPower: 0.15, color }),
            },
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
            // Every orbit track wears the capsule, unconditionally (D-053).
        }, spaceMarker('capsule', color)));
        // Depth-tested, DELIBERATELY (Troy, 2026-07-23: "I can see the capsule
        // through the globe when it is behind it"). D-055 briefly set
        // disableDepthTestDistance=Infinity because the capsule was drawing
        // zero pixels — but the real fix for that was the closed-polyline
        // rewrite (D-054); with the whole track always drawn, a capsule that
        // ducks behind the planet for the far half of its lap reads as an
        // object in orbit, not as a missing marker. Reverses D-055's override.
        entity._vvEci = eci;   // orbitBoundingSphere frames from these
        // Persistent tracks (the boot Earth-orbit world) are managed by their
        // creator — neither exitSpaceMode nor clearAmbientOrbits may remove them.
        if (!opts.persistent) (opts.ambient ? ambientEntities : orbitEntities).push(entity);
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
                // The persistent boot track already draws this orbit — arming
                // it again would overlay two identical rings and capsules.
                if (seen[key] || persistentTleKeys[key]) return;
                seen[key] = true; entries.push(e);
            });
            if (!entries.length) return false;
            if (opts.limit > 0) entries.length = Math.min(entries.length, opts.limit);
            // No clock setup any more. Every track now draws its whole orbit
            // every frame and animates its capsule off performance.now(), so
            // viewer.clock drives nothing on the globe — and the shared
            // maxPeriod window that used to force four of the five tracks to
            // loop at another mission's period is gone with it.
            const start = C.JulianDate.now();
            // Each track wears its own theme hue (VV-ICD-001 accents; red is
            // reserved for alerts, putty for institutions) so the boot view
            // reads as distinct missions, not one tangled ribbon.
            var AMBIENT_COLORS = ['#9C9CFF', '#99CCFF', '#CC99CC', '#78C39A', '#FFB000']
                .map(function (c) { return C.Color.fromCssColorString(c); });
            entries.forEach(function (e, i) {
                addSatelliteFromTLE(e.tle1, e.tle2, {
                    ambient: true, start: start,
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
        // No clock to restore: orbit motion is wall-clock now, so arming the
        // tracks never touched viewer.clock in the first place.
        console.log('[VVSpace] ambient orbits cleared');
    }

    // ---- The PERSISTENT Earth-orbit world (D-067) -----------------------------
    // One representative track + an EARTH ORBIT folder chip with the bucket
    // count, "just like other sections" (Troy, 2026-07-24). PERSISTENT, unlike
    // the ambient attract tracks: it survives navigation and returns whenever
    // the camera pulls back out — same lifecycle as the nation folders and
    // the Moon. Height-gated so a country view isn't slashed by a ring.
    let earthOrbitEnts = [];
    let earthOrbitShown = true;
    const persistentTleKeys = {};
    function initEarthOrbitWorld() {
        const viewer = v();
        if (!viewer) return false;
        if (earthOrbitEnts.length) return true;
        // A REAL orbit around EARTH, and the folder rides it at the lower-left
        // (Troy, 2026-07-25: "the earth orbit folder should be on an actual earth
        // orbit staying on the bottom left, the orbit should cross down there").
        // The ring is centred on Earth and tilted off the camera's own axes, so it
        // always reads as an orbit sweeping through the lower-left of frame while
        // the folder sits ON it — not a chip floating in a corner. The far half
        // ducks behind the globe (depth-tested), which is what sells the orbit.
        // Still ILLUSTRATIVE: the real SGP4 track loads only with a record card
        // (showOrbitalRecord) — D-075.
        const scene = viewer.scene;
        const chip = viewer.entities.add({
            id: 'vv-earth-orbit-chip',
            properties: { gislink: 'GEO-OW-EO' },
            // Lower-LEFT point of the ring, recomputed per frame from the camera.
            // Lower-LEFT, but weighted toward the bottom: the extreme-left point of
            // an Earth-sized ring sits past the pane edge and the chip gets clipped.
            position: new C.CallbackProperty(function () {
                return ringPointToward(earthRingPoint, -0.5, -1, true);
            }, false),
            billboard: {
                image: owFolderDataUrl('orbit', 7),
                scale: owScaleProp('OW-EO'),
                width: 52, height: 42,
                verticalOrigin: C.VerticalOrigin.CENTER,
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
            },
        });
        earthOrbitEnts = [chip];
        addEarthOrbitRing();   // the ring + its capsule → earthOrbitEnts
        fetch('data/regions.json').then(function (r) { return r.json(); }).then(function (idx) {
            const n = idx['OW-EO'] && idx['OW-EO'].counts && idx['OW-EO'].counts.total;
            if (n && chip.billboard) { owCounts['OW-EO'] = n; chip.billboard.image = owFolderDataUrl('orbit', n); }
        }).catch(function () { /* fallback count stands */ });
        // Height gate: below ~4,500 km the camera is inside a country view and an
        // Earth-sized ring would slash across the sky. It returns on pull-back.
        scene.preUpdate.addEventListener(function () {
            const h = scene.camera.positionCartographic ? scene.camera.positionCartographic.height : 1e8;
            const show = h > 4.5e6;
            if (show !== earthOrbitShown) {
                earthOrbitShown = show;
                earthOrbitEnts.forEach(function (e) { e.show = show; });
            }
        });
        console.log('[VVSpace] earth-orbit world armed: Earth ring + folder riding its lower-left');
        return true;
    }

    // A point on an orbit ring chosen by where it lands ON SCREEN: sample the ring
    // and keep the point furthest along the camera's right/up axes. wantRight/-1 =
    // screen-left, wantUp/-1 = screen-down. This is what parks the Earth folder at
    // the ring's lower-left and the lunar folder at its upper-left, whatever the
    // camera is doing (2026-07-25).
    function ringPointToward(ringFn, wantRight, wantUp, nearSideOnly) {
        const viewer = v();
        if (!viewer) return ringFn(0);
        const cam = viewer.scene.camera;
        let best = null, bestScore = -Infinity;
        for (let i = 0; i < 48; i++) {
            const p = ringFn(i / 48);
            if (!p) continue;
            // The chip is drawn depth-test-free so it stays crisp, which means a
            // far-side point would show THROUGH the planet. Only consider arc
            // that faces the camera (Troy, 2026-07-25).
            if (nearSideOnly && !nearSideOfEarth(p)) continue;
            const rel = C.Cartesian3.subtract(p, cam.positionWC, new C.Cartesian3());
            const score = wantRight * C.Cartesian3.dot(rel, cam.rightWC)
                        + wantUp * C.Cartesian3.dot(rel, cam.upWC);
            if (score > bestScore) { bestScore = score; best = p; }
        }
        return best || ringFn(0);
    }

    // The illustrative Earth orbit: a circle of radius EO_RING_R about Earth's
    // CENTRE, held in EARTH'S OWN FRAME — an inclined orbit skewed off the
    // equator, the way a real one sits (Troy, 2026-07-25: "skewed and closer to
    // the equator sort of"). It used to be built from the camera's axes, which
    // made it a ring pasted on the view rather than a path around the planet: it
    // never crossed the equator and never changed as you flew around the globe.
    // Now the equatorial plane spans (x, y) and the orbit tips out of it by
    // EO_INCL toward the pole; the folder still finds the lower-left of whatever
    // arc faces the camera, so the chip keeps its corner.
    function earthRingPoint(frac) {
        const u = C.Cartesian3.UNIT_X;
        const w = C.Cartesian3.normalize(
            C.Cartesian3.add(
                C.Cartesian3.multiplyByScalar(C.Cartesian3.UNIT_Y, Math.cos(EO_INCL), new C.Cartesian3()),
                C.Cartesian3.multiplyByScalar(C.Cartesian3.UNIT_Z, Math.sin(EO_INCL), new C.Cartesian3()),
                new C.Cartesian3()), new C.Cartesian3());
        const t = frac * 2 * Math.PI;
        return C.Cartesian3.add(
            C.Cartesian3.multiplyByScalar(u, EO_RING_R * Math.cos(t), new C.Cartesian3()),
            C.Cartesian3.multiplyByScalar(w, EO_RING_R * Math.sin(t), new C.Cartesian3()),
            new C.Cartesian3());
    }

    /** True when p is on the camera's side of Earth (not occluded by the globe). */
    function nearSideOfEarth(p) {
        const viewer = v();
        if (!viewer) return true;
        const cam = viewer.scene.camera.positionWC;
        // The point faces the camera when it sits on the camera's half-space of
        // the plane through Earth's centre perpendicular to the view ray.
        return C.Cartesian3.dot(p, C.Cartesian3.normalize(cam, new C.Cartesian3())) > -6.0e5;
    }

    // The illustrative Earth orbit: the ring polyline + its capsule, both drawn
    // from earthRingPoint (a circle about EARTH'S CENTRE, camera-tilted). Depth-
    // tested, so the far half ducks behind the globe — that is what reads as an
    // orbit rather than a halo. Persistent: lives in earthOrbitEnts, so
    // exitSpaceMode / clearAmbientOrbits never remove it.
    function addEarthOrbitRing() {
        const viewer = v();
        if (viewer.entities.getById('vv-earth-orbit-ring')) return;
        const LAP_MS = 26000;
        const SEG = 96;
        earthOrbitEnts.push(viewer.entities.add({
            id: 'vv-earth-orbit-ring',
            properties: { gislink: 'GEO-OW-EO' },
            polyline: {
                positions: new C.CallbackProperty(function () {
                    const pts = [];
                    for (let i = 0; i <= SEG; i++) { const p = earthRingPoint(i / SEG); if (p) pts.push(p); }
                    return pts;
                }, false),
                width: 2,
                arcType: C.ArcType.NONE,   // a straight-line polygon in space, not draped on the ellipsoid
                material: new C.PolylineGlowMaterialProperty({ glowPower: 0.15, color: SPACE_COLOR }),
            },
        }));
        earthOrbitEnts.push(viewer.entities.add(Object.assign({
            id: 'vv-earth-orbit-capsule',
            properties: { gislink: 'GEO-OW-EO' },
            position: new C.CallbackProperty(function () {
                return earthRingPoint((performance.now() / LAP_MS) % 1);
            }, false),
        }, spaceMarker('capsule', SPACE_COLOR))));
    }

    function orbitBoundingSphere(entity, start, periodSec) {
        // Frame from the TRACK, not by sampling the marker over time. The marker
        // is a wall-clock CallbackProperty now, so asking it for 64 different
        // JulianDates returns 64 copies of wherever it happens to be — a sphere
        // of radius ~0, and a camera flight into the middle of the planet.
        const now = v().clock.currentTime;
        let pts = null;
        if (entity.polyline && entity.polyline.positions) {
            pts = entity.polyline.positions.getValue(now);
        }
        if ((!pts || !pts.length) && entity._vvEci) {
            const M = C.Transforms.computeIcrfToFixedMatrix(now);
            pts = M ? entity._vvEci.map(p => C.Matrix3.multiplyByVector(M, p, new C.Cartesian3()))
                    : entity._vvEci.slice();
        }
        if (!pts || !pts.length) return null;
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
        // scene.moon stays HIDDEN — the mini-moon beside Earth replaced it
        // (initLunarWorld), and two moons would be a lie.
        // App default is POSITIVE_INFINITY (vegavault.js :925/:957) — restore that,
        // not `undefined`.
        s.screenSpaceCameraController.maximumZoomDistance = on ? 5.0e8 : Number.POSITIVE_INFINITY;
    }

    // ---- Hide Earth while the Moon has the stage ----------------------------
    // Measured at the Moon (camera 419,822 km): globe.show was still true, and
    // all 39 nation blobs, 6 source folders and the 572-entity region-world
    // layer projected INTO the canvas — because at that range Earth is a few
    // pixels wide, so everything anchored to it piles onto the same spot. That
    // is the "earth features show through the moon" the user sees: a knot of
    // folder glyphs sitting where the Moon should be.
    //
    // Saves prior visibility and puts it back, so a return to the globe is
    // exactly what it was. Entity `show` flips are billboard-level and so are
    // outside the terrain-clamped retention constraint (D-039 §5); the region
    // layer is left to its own alpha-0 idiom by simply hiding its datasource
    // rather than repainting materials (D-035).
    let earthHidden = null;
    function setEarthVisible(on) {
        const viewer = v();
        if (!viewer) return;
        if (!on) {
            if (earthHidden) return;                       // already hidden
            earthHidden = { globe: viewer.scene.globe.show, ents: [], ds: [] };
            viewer.scene.globe.show = false;
            viewer.entities.values.forEach(function (e) {
                // Ours stay: the Moon marker, and any orbit track still armed.
                if (e.id && /^vv-(moon|orbit-)/.test(e.id)) return;
                earthHidden.ents.push([e, e.show]);
                e.show = false;
            });
            for (let i = 0; i < viewer.dataSources.length; i++) {
                const d = viewer.dataSources.get(i);
                // REGION LAYERS ARE OFF LIMITS. D-035: for terrain-clamped
                // ground geometry, neither ds.show nor per-entity show may
                // flip — Cesium's geometry updaters treat show=false as
                // "disable the fill/outline", which drops the instance from its
                // batch and re-tessellates all 572 of them on the way back.
                // Colour-alpha is the only rebuild-free channel there.
                // They need no hiding anyway: they are clamped to the globe, and
                // the globe is off. Measured below.
                if (/^region-/.test(d.name || '')) continue;
                earthHidden.ds.push([d, d.show]);
                d.show = false;
            }
            return;
        }
        if (!earthHidden) return;
        viewer.scene.globe.show = earthHidden.globe;
        earthHidden.ents.forEach(function (p) { try { p[0].show = p[1]; } catch (e) {} });
        earthHidden.ds.forEach(function (p) { try { p[0].show = p[1]; } catch (e) {} });
        earthHidden = null;
    }

    // ---- THE MOON, PARKED BESIDE EARTH (Troy, 2026-07-23) --------------------
    // "instead of a button, can the moon just be right next to earth?
    //  earth-to-moon distance doesnt need to be to scale"
    //
    // The Moon is OUR OWN textured sphere, not Cesium's scene.moon — and since
    // D-067 it is a CAMERA COMPANION, not a fixed body: Troy, 2026-07-24,
    // "can the moon be locked into the view always? like it moves with the
    // camera so it is always in the frame when zoomed far enough from earth?
    // situated to look nice in a corner." So:
    //   TRUE  — its RADIUS (1,737 km) and the records' Apollo-site
    //           selenographic coordinates drawn on it,
    //   FALSE — its position: an upper-right HUD slot that rides the camera
    //           whenever the slot's sightline clears Earth's limb, and a
    //           fixed "visit" spot 20,500 km out while you are pivoting it.
    //           A diagram, same argument as D-050/D-063 §5 — the ring already
    //           says ILLUSTRATIVE, and no record coordinate depends on where
    //           the sphere floats (invariant 1 untouched).
    // D-066's "real ephemeris bearing" is superseded: a bearing nobody can
    // perceive lost to a Moon nobody could FIND — on the phone the real
    // bearing parked it off-frame or behind Earth most of the day.
    const MOON_R = 1.7374e6;              // true lunar radius, metres
    // Camera→Moon in HUD mode. 2.4e7, BEYOND Earth (Troy, 2026-07-24: "a bit
    // smaller, situating it behind the earth so there is some space between
    // earth and moon"): the boot camera sits ~1.3e7 from Earth's centre, so
    // at 2.4e7 the Moon is depth-behind the planet with a measured sky gap
    // off the limb, holding a smaller ~4° disc. (Was 1.35e7 — in FRONT of
    // Earth, ~7.4°, and it crowded the corner.)
    const MOON_CAM_DIST = 2.4e7;
    const MOON_VISIT_DIST = 2.05e7;       // Earth-centre→Moon while visiting (pivot mode)
    // HUD slot: fractions of the frustum half-tangents, upper-right. 0.74/0.70
    // measured against BOTH requirements: the whole disc + folder label stay
    // inside the frame (desktop pane and mobile strip), AND the disc clears
    // Earth's limb with ~2° of sky at boot zoom — at 0.60/0.58 the smaller
    // behind-Earth Moon sat 2° INSIDE the limb, half-eaten by the planet,
    // and at 0.70/0.66 the gap was a 3 px sliver on the phone.
    const MOON_CORNER_X = 0.74, MOON_CORNER_Y = 0.70;
    // The illustrative Earth orbit (Troy, 2026-07-25). A real ring about Earth's
    // centre — radius ~1,200 km up, so it clears the limb and reads as an orbit —
    // tilted off the camera axes so it always sweeps through the lower-left, where
    // the folder rides it. The real SGP4 track still loads per record card (D-075).
    const EO_RING_R = 7.6e6;                    // Earth radius 6.371e6 + ~1,200 km
    // Orbit INCLINATION off the equator (Troy, 2026-07-25: "skewed and closer to
    // the equator sort of"). This is now a real orbital element in Earth's frame,
    // not a lean relative to the camera: 38° reads clearly skewed while still
    // hugging the equatorial band, and it crosses the equator twice like an orbit
    // should. The lunar ring keeps its own 18° in the Moon's frame; the two are
    // no longer expressed in comparable numbers, and should not be.
    const EO_INCL = C.Math.toRadians(38);
    // Off-world folders scale with their record count (Troy, 2026-07-25): a
    // 6–7-record bucket should read much smaller than a 2,000-record nation.
    // ~0.5 at the low end, ramping toward ~1.0 near a few thousand records.
    function owFolderScale(count) {
        count = Math.max(1, count || 1);
        return 0.35 + 0.6 * Math.min(1, Math.log10(count) / 3.4);
    }
    // Counts drive the scale, so they live here rather than being baked into the
    // billboard at creation — regions.json patches them in a moment later.
    const owCounts = { 'OW-EO': 7, 'OW-LO': 7, 'OW-LS': 6 };
    // ZOOM BOOST (Troy, 2026-07-25: "the smaller folders should get a little
    // bigger on zoom to be seen"). A Cesium billboard is a constant pixel size,
    // so zooming in never made these easier to see — and count-scaling had taken
    // the small buckets down to ~0.5. This lifts them up to 1.6x as the camera
    // comes in, and leaves them at their honest relative size when pulled back,
    // where the size comparison against a nation folder is the point. Camera
    // HEIGHT, not distance-to-billboard: the lunar chips are pinned a fixed
    // distance from the camera by cornerSlot, so scaleByDistance cannot see zoom.
    const OW_ZOOM_FAR = 2.5e7, OW_ZOOM_NEAR = 3.0e6, OW_ZOOM_MAX = 1.6;
    function owZoomBoost() {
        const viewer = v();
        if (!viewer) return 1;
        const c = viewer.scene.camera.positionCartographic;
        const h = c ? c.height : OW_ZOOM_FAR;
        const t = Math.min(1, Math.max(0, (OW_ZOOM_FAR - h) / (OW_ZOOM_FAR - OW_ZOOM_NEAR)));
        return 1 + (OW_ZOOM_MAX - 1) * t;
    }
    /** Live scale for an off-world folder: count-derived size x zoom boost. */
    function owScaleProp(key) {
        return new C.CallbackProperty(function () {
            return owFolderScale(owCounts[key]) * owZoomBoost();
        }, false);
    }
    // Folder ⇄ pins camera distance. 4.2e6, not lower: the globe pane is
    // narrow (~20° half-FOV horizontally), and the Apollo sites sit 17–31°
    // off the sub-Earth point — at 4.2e6 the WHOLE pin field is inside the
    // frame the moment it reveals; hand off closer and the outer sites are
    // born cropped. (In HUD mode the camera is 13,500 km out, so the chip
    // shows; the handoff only plays during a visit.)
    const MOON_HANDOFF = 4.2e6;
    const LUNAR_RING_R = 2.05e6;          // ~310 km up — hugs the Moon like LEO hugs Earth
    const LUNAR_PIN_CYAN = C.Color.fromCssColorString('#99CCFF');

    let moonAnchor = null;          // where the Moon IS this frame (world-fixed, smoothed)
    let moonShown = true;           // HUD slot clear of Earth?
    let lunarVisitTarget = null;    // frozen destination while activeMode === 'lunar'
    let lunarEnts = [];             // chip + ring + ring-chip + capsule + pins (show-toggled)
    let moonPrimRef = null;
    let lastAnchorMs = 0;
    let earthOrbitAnchor = null;    // screen-left HUD anchor (world-fixed, smoothed)
    let lastEOAnchorMs = 0;
    let earthChipRef = null;        // the way home while visiting the Moon
    // Lower-LEFT, opposite the Moon's upper-right slot, so it reads as "behind"
    // the Moon rather than crowding it.
    const EARTH_CHIP_X = -0.74, EARTH_CHIP_Y = -0.62;

    // A small Earth for the corner chip: ocean disc + two landmass smudges and a
    // meridian, in the app's cyan. Deliberately a GLYPH, not the textured globe —
    // it is a nav control, and a mini photo-real Earth would read as the planet
    // itself sitting beside the Moon at the wrong scale.
    function earthChipDataUrl() {
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="92" height="92" viewBox="0 0 24 24">' +
            '<circle cx="12" cy="12" r="9.2" fill="rgba(20,30,46,0.92)" stroke="#99CCFF" stroke-width="1.4"/>' +
            '<ellipse cx="12" cy="12" rx="9.2" ry="3.6" fill="none" stroke="#99CCFF" stroke-width="0.7" opacity="0.55"/>' +
            '<path d="M6.6 8.4c1.5-.5 2.6.4 3.6.1s1.4-1.3 2.6-.9.9 1.9.2 2.5-2.4.3-3.3 1-1.1 1.9-2.3 1.6-1.6-1.6-1.4-2.6.1-1.5.6-1.7Z" fill="#99CCFF" opacity="0.75"/>' +
            '<path d="M14.4 13.1c1.1-.3 2.2.2 2.5 1.1s-.4 2-1.3 2.6-1.6 1.4-2.3 1-.4-1.6-.1-2.4.4-2.1 1.2-2.3Z" fill="#99CCFF" opacity="0.75"/>' +
            '</svg>';
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

    // The HUD slot: a world position MOON_CAM_DIST out along the ray through
    // the upper-right of the frame, plus whether that sightline clears Earth.
    function cornerSlot(camera, cornerX, cornerY, camDist) {
        if (cornerX === undefined) cornerX = MOON_CORNER_X;
        if (cornerY === undefined) cornerY = MOON_CORNER_Y;
        camDist = camDist || MOON_CAM_DIST;
        const fr = camera.frustum;
        const tanV = Math.tan((fr.fovy || 1.0) / 2);
        const tanH = tanV * (fr.aspectRatio || 1);
        const dir = C.Cartesian3.clone(camera.directionWC);
        C.Cartesian3.add(dir, C.Cartesian3.multiplyByScalar(camera.rightWC, tanH * cornerX, new C.Cartesian3()), dir);
        C.Cartesian3.add(dir, C.Cartesian3.multiplyByScalar(camera.upWC, tanV * cornerY, new C.Cartesian3()), dir);
        C.Cartesian3.normalize(dir, dir);
        const pos = C.Cartesian3.add(camera.positionWC,
            C.Cartesian3.multiplyByScalar(dir, camDist, new C.Cartesian3()), new C.Cartesian3());
        // Clear iff the ray misses Earth's sphere, or hits it beyond the Moon.
        const camPos = camera.positionWC;
        const t = -C.Cartesian3.dot(camPos, dir);
        let clear = true;
        if (t > 0) {
            const closest = C.Cartesian3.add(camPos, C.Cartesian3.multiplyByScalar(dir, t, new C.Cartesian3()), new C.Cartesian3());
            const perp = C.Cartesian3.magnitude(closest);
            if (perp < 6.55e6) {
                const hit = t - Math.sqrt(Math.max(0, 6.371e6 * 6.371e6 - perp * perp));
                clear = hit > camDist;   // Earth is behind the slot → still fine
            }
        }
        return { pos: pos, clear: clear };
    }

    function moonCenter() {
        if (!moonAnchor) {
            const viewer = v();
            moonAnchor = viewer ? cornerSlot(viewer.scene.camera).pos
                                : new C.Cartesian3(MOON_VISIT_DIST, 0, 0);
        }
        return C.Cartesian3.clone(moonAnchor);
    }

    // The Earth-orbit folder's screen-left anchor — mirror of moonCenter().
    function earthOrbitCenter() {
        if (!earthOrbitAnchor) {
            const viewer = v();
            earthOrbitAnchor = viewer ? cornerSlot(viewer.scene.camera, EO_CORNER_X, EO_CORNER_Y, EO_CAM_DIST).pos
                                      : new C.Cartesian3(-MOON_VISIT_DIST, 0, 0);
        }
        return C.Cartesian3.clone(earthOrbitAnchor);
    }

    // Tidally-locked lunar frame: +x toward Earth (the near side, selenographic
    // 0°), +z = Earth's north projected off that axis. Recomputed per frame —
    // the anchor moves with the camera, but the near side keeps facing Earth.
    function moonFrame() {
        const c = moonCenter();
        const x = C.Cartesian3.negate(C.Cartesian3.normalize(c, new C.Cartesian3()), new C.Cartesian3());
        let z = C.Cartesian3.subtract(C.Cartesian3.UNIT_Z,
            C.Cartesian3.multiplyByScalar(x, C.Cartesian3.dot(C.Cartesian3.UNIT_Z, x), new C.Cartesian3()),
            new C.Cartesian3());
        C.Cartesian3.normalize(z, z);
        const y = C.Cartesian3.cross(z, x, new C.Cartesian3());
        return { c: c, x: x, y: y, z: z };
    }
    function selenoToFixed(latDeg, lngDeg, radius) {
        const f = moonFrame();
        const lat = C.Math.toRadians(latDeg), lng = C.Math.toRadians(lngDeg);
        const px = C.Cartesian3.multiplyByScalar(f.x, radius * Math.cos(lat) * Math.cos(lng), new C.Cartesian3());
        const py = C.Cartesian3.multiplyByScalar(f.y, radius * Math.cos(lat) * Math.sin(lng), new C.Cartesian3());
        const pz = C.Cartesian3.multiplyByScalar(f.z, radius * Math.sin(lat), new C.Cartesian3());
        return C.Cartesian3.add(f.c,
            C.Cartesian3.add(px, C.Cartesian3.add(py, pz, new C.Cartesian3()), new C.Cartesian3()),
            new C.Cartesian3());
    }

    // Folder chip art for the off-world sections — the nation-folder recipe
    // with a regime glyph where a country's flag would sit: 'moon' (disc +
    // craters), 'orbit' (orbit rings), 'capsule' (the D-048.1 off-world
    // glyph). Numbers in the folder, "just like other sections" (Troy).
    function owFolderDataUrl(glyph, count) {
        const label = Number(count).toLocaleString('en-US');
        const GLYPHS = {
            moon:
                '<circle cx="15" cy="10.6" r="3.4" fill="none" stroke="#C7BFA9" stroke-width="0.9"/>' +
                '<circle cx="13.9" cy="9.6" r="0.85" fill="none" stroke="#C7BFA9" stroke-width="0.5" opacity="0.75"/>' +
                '<circle cx="16.3" cy="10.4" r="0.55" fill="none" stroke="#C7BFA9" stroke-width="0.5" opacity="0.75"/>' +
                '<circle cx="14.8" cy="12.1" r="0.65" fill="none" stroke="#C7BFA9" stroke-width="0.5" opacity="0.7"/>',
            orbit:
                '<circle cx="15" cy="10.6" r="1.15" fill="none" stroke="#C7BFA9" stroke-width="0.8"/>' +
                '<ellipse cx="15" cy="10.6" rx="4.2" ry="1.7" fill="none" stroke="#C7BFA9" stroke-width="0.7" transform="rotate(-18 15 10.6)"/>' +
                '<circle cx="18.6" cy="9" r="0.7" fill="#C7BFA9"/>',
            capsule:
                '<path d="M13.2 7.2h3.6l1.5 4.4a3.3 3.3 0 0 1-6.6 0Z" fill="none" stroke="#C7BFA9" stroke-width="0.9" stroke-linejoin="round"/>' +
                '<path d="M13.4 13.9l-0.8 1.6M16.6 13.9l0.8 1.6" stroke="#C7BFA9" stroke-width="0.7" stroke-linecap="round"/>',
        };
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="96" viewBox="0 0 30 24">' +
            '<path d="M25 22a2.5 2.5 0 0 0 2.5-2.5V7.5A2.5 2.5 0 0 0 25 5h-9.6a2.5 2.5 0 0 1-2.1-1.1l-.9-1.3A2.5 2.5 0 0 0 10.3 1.5H5A2.5 2.5 0 0 0 2.5 4v15.5A2.5 2.5 0 0 0 5 22Z" fill="rgba(20,22,26,0.88)" stroke="#C7BFA9" stroke-width="1.4" stroke-linejoin="round"/>' +
            (GLYPHS[glyph] || GLYPHS.moon) +
            '<text x="15" y="19.6" text-anchor="middle" font-family="Consolas,Menlo,monospace" font-weight="700" font-size="5.6" fill="#C7BFA9">' + label + '</text></svg>';
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

    // Boot the lunar world: sphere + folder chip + close-in orbit ring +
    // record pins. All PERSISTENT root entities — the folder ⇄ pins handoff is
    // pure DistanceDisplayCondition, no mode required, exactly like the nation
    // folders. Called once from initializeApplication (vegavault.js).
    let lunarWorldReady = false, lunarLightsReady = false;
    function initLunarWorld() {
        const viewer = v();
        if (!viewer) return false;
        if (lunarWorldReady) return true;
        const scene = viewer.scene;

        // PERMANENT camera headlight (Troy: no dark side, at boot too). Earth
        // is untouched — the globe ignores scene.light — and no glTF models
        // render in this scene. The REAL scene.moon at 384,000 km hides for
        // good: the mini-moon is the Moon here, and two moons would be a lie.
        // Applied BEFORE the ICRF gate below so no flash of the real moon.
        if (!lunarLightsReady) {
            lunarLightsReady = true;
            if (scene.moon) scene.moon.show = false;
            scene.light = new C.DirectionalLight({ direction: C.Cartesian3.clone(scene.camera.directionWC) });
            scene.preUpdate.addEventListener(function () {
                C.Cartesian3.clone(scene.camera.directionWC, scene.light.direction);
            });
        }

        lunarWorldReady = true;

        // The sphere: a raw synchronous Primitive, NOT an entity ellipsoid.
        // Entity ellipsoids with a constant position are "static geometry",
        // which Cesium builds in its task-processor web workers — and with the
        // library loaded from the cesium.com CDN those workers never deliver
        // here, so the entity version silently never rendered AT ALL (measured:
        // entity present, material set, zero pixels; a plain red test entity
        // drew nothing either). A CallbackProperty position dodges the workers
        // but lands on the per-frame dynamic path, which dropped the image
        // material and drew a bare WHITE sphere. asynchronous:false builds the
        // geometry once on the main thread — no workers, no dynamic path —
        // and is the one construction measured to render textured (D-066).
        // Geometry is baked at the ORIGIN; position + tidal-lock orientation
        // ride Primitive.modelMatrix, rewritten each frame by the anchor
        // updater below (D-067) — which also retires D-066's ICRF boot gate:
        // nothing here depends on the ephemeris any more.
        moonPrimRef = scene.primitives.add(new C.Primitive({
            geometryInstances: new C.GeometryInstance({
                geometry: new C.EllipsoidGeometry({
                    radii: new C.Cartesian3(MOON_R, MOON_R, MOON_R),
                    vertexFormat: C.MaterialAppearance.MaterialSupport.TEXTURED.vertexFormat,
                }),
                // pickAt() (vegavault.js) resolves clicks via id.properties
                // .getValue().gislink — hand it an entity-shaped shim so a tap
                // on the lunar SURFACE opens Moon Records (the surface bucket).
                id: { vvMoonSurface: true, properties: { getValue: function () { return { gislink: 'GEO-OW-LS' }; } } },
            }),
            appearance: new C.MaterialAppearance({
                // flat:true renders the LROC image unlit (Troy, 2026-07-25). Without
                // it MaterialAppearance defaults to lit, and Cesium's sun direction
                // painted a bright crescent along the sun-facing (bottom) limb on top
                // of the already-full-disc texture — it read as a second sphere stuck
                // to the Moon's bottom. The texture is a full-moon photo; it wants no
                // extra shading.
                flat: true,
                material: C.Material.fromType('Image', {
                    // SELF-HOSTED (git/textures/, 136KB): NASA SVS "CGI Moon
                    // Kit" LROC color map, 1024×512 (svs.gsfc.nasa.gov/4720,
                    // public domain — NASA). Self-hosted because a cross-origin
                    // texture WebGL cannot ingest fails SILENTLY to a white
                    // sphere; 1k because Cesium's own moonSmall.jpg went to
                    // blur at the zoom floor.
                    image: 'textures/lunar-lroc-1k.jpg',
                }),
            }),
            asynchronous: false,
        }));
        moonPrimRef.vvId = 'vv-moon-globe';   // findable in scene.primitives (harness + debugging)

        // THE ANCHOR UPDATER — the Moon rides the camera (D-067). HUD mode:
        // glide toward the upper-right corner slot, hidden whenever that
        // sightline is blocked by Earth (zoomed into a country there IS no
        // corner room — the Moon returns as you pull back out). Visit mode
        // (activeMode === 'lunar'): glide out to the frozen visit position
        // and stay there while the camera pivots the Moon.
        const rotScratch = new C.Matrix3();
        scene.preUpdate.addEventListener(function () {
            if (!moonPrimRef) return;
            const now = performance.now();
            const dt = Math.min(0.1, lastAnchorMs ? (now - lastAnchorMs) / 1000 : 0.016);
            lastAnchorMs = now;
            let target, show;
            if (activeMode === 'lunar' && lunarVisitTarget) {
                target = lunarVisitTarget; show = true;
            } else {
                const slot = cornerSlot(scene.camera);
                target = slot.pos; show = slot.clear;
            }
            if (!moonAnchor) moonAnchor = C.Cartesian3.clone(target);
            // Exponential glide: fast enough to feel attached, slow enough
            // not to jitter. Visit transitions get a gentler constant so the
            // Moon visibly sails out as the camera flies to meet it.
            const k = (activeMode === 'lunar') ? 2.4 : 6.0;
            C.Cartesian3.lerp(moonAnchor, target, 1 - Math.exp(-k * dt), moonAnchor);
            if (show !== moonShown) {
                moonShown = show;
                moonPrimRef.show = show;
                lunarEnts.forEach(function (e) { e.show = show; });
            }
            // Earth's corner chip lives only inside the Moon visit — it is the
            // way back, and on the HUD the real globe is right there to tap.
            if (earthChipRef) earthChipRef.show = (activeMode === 'lunar');
            const f = moonFrame();
            C.Matrix3.setColumn(rotScratch, 0, f.x, rotScratch);
            C.Matrix3.setColumn(rotScratch, 1, f.y, rotScratch);
            C.Matrix3.setColumn(rotScratch, 2, f.z, rotScratch);
            moonPrimRef.modelMatrix = C.Matrix4.fromRotationTranslation(rotScratch, moonAnchor);
        });

        // The Moon's folder — the SURFACE bucket, count from the same
        // regions.json the nation folders read; 6 is only the fallback.
        const chip = viewer.entities.add({
            id: 'vv-moon',
            position: new C.CallbackProperty(moonCenter, false),
            properties: { gislink: 'GEO-OW-LS' },
            billboard: {
                image: owFolderDataUrl('moon', 6),
                scale: owScaleProp('OW-LS'),
                width: 52, height: 42,
                verticalOrigin: C.VerticalOrigin.CENTER,
                // ON the Moon (Troy, 2026-07-25): the surface bucket's folder sits
                // on the disc it stands for, at the Moon's centre. A nav chip the
                // sphere must not swallow — D-056 depth reasoning.
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
                distanceDisplayCondition: new C.DistanceDisplayCondition(MOON_HANDOFF, 1e12),
            },
        });
        lunarEnts.push(chip);

        // EARTH, parked in a corner during the Moon visit (Troy, 2026-07-25:
        // "the earth should be moved behind the moon in a corner when in moon
        // mode so it can be tapped to go back to it"). Arrival looks AWAY from
        // Earth (pitch +90 puts it behind the camera), so the globe itself is
        // unpickable and the existing lunar Earth-tap branch in vegavault.js can
        // never fire. This chip is the way home: gislink GEO-WORLD, so the normal
        // region routing handles the tap with no special case. It exists only
        // while activeMode === 'lunar' (the anchor updater below toggles it), and
        // is NOT in lunarEnts — those hide with the Moon's HUD slot.
        earthChipRef = viewer.entities.add({
            id: 'vv-earth-chip',
            show: false,
            properties: { gislink: 'GEO-WORLD' },
            position: new C.CallbackProperty(function () {
                const cam = v().scene.camera;
                return cornerSlot(cam, EARTH_CHIP_X, EARTH_CHIP_Y, MOON_CAM_DIST).pos;
            }, false),
            billboard: {
                image: earthChipDataUrl(),
                width: 46, height: 46,
                verticalOrigin: C.VerticalOrigin.CENTER,
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
            },
            label: {
                text: 'EARTH',
                font: '600 9px "IBM Plex Mono", monospace',
                fillColor: C.Color.fromCssColorString('#99CCFF'),
                outlineColor: C.Color.fromCssColorString('#05070A'),
                outlineWidth: 3,
                style: C.LabelStyle.FILL_AND_OUTLINE,
                verticalOrigin: C.VerticalOrigin.TOP,
                pixelOffset: new C.Cartesian2(0, 26),
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
            },
        });

        fetch('data/regions.json').then(function (r) { return r.json(); }).then(function (idx) {
            const ls = idx['OW-LS'] && idx['OW-LS'].counts && idx['OW-LS'].counts.total;
            if (ls && chip.billboard) { owCounts['OW-LS'] = ls; chip.billboard.image = owFolderDataUrl('moon', ls); }
            const lo = idx['OW-LO'] && idx['OW-LO'].counts && idx['OW-LO'].counts.total;
            const oc = viewer.entities.getById('vv-moon-orbit-chip');
            if (lo && oc && oc.billboard) { owCounts['OW-LO'] = lo; oc.billboard.image = owFolderDataUrl('orbit', lo); }
        }).catch(function () { /* fallback counts stand */ });

        addLunarOrbitRing();

        // Record pins at the REAL Apollo sites, cyan targets (Troy: "the same
        // target glyph as the ones on earth just cyan instead of amber").
        // SURFACE records only since the 2026-07-24 re-split — the 7 orbit
        // docs/audio belong to the LUNAR ORBIT folder on the ring, not to a
        // site pin (pinning a transcript of an orbital pass to a landing site
        // was the least honest pixel in the old view). Same-site records fan
        // out ~2°; depth-tested: a far-side pin hides behind the Moon.
        loadOffworld().then(function (data) {
            const bySite = {};
            Object.keys(data).forEach(function (k) {
                if (k.charAt(0) === '_') return;
                const rec = data[k];
                if (rec.kind !== 'moon' || typeof rec.selenoLat !== 'number') return;
                if (rec.regionCode !== 'OW-LS') return;
                const key = rec.selenoLat + ',' + rec.selenoLng;
                (bySite[key] = bySite[key] || []).push({ gislink: k, rec: rec });
            });
            const pinImg = window.vvIconDataUrl ? window.vvIconDataUrl('locate-fixed', false) : null;
            Object.keys(bySite).forEach(function (key) {
                const group = bySite[key];
                group.forEach(function (item, i) {
                    const n = group.length;
                    const a = (i / Math.max(1, n)) * 2 * Math.PI;
                    const dLat = n > 1 ? 2.1 * Math.sin(a) : 0;
                    const dLng = n > 1 ? 2.1 * Math.cos(a) : 0;
                    lunarEnts.push(viewer.entities.add(Object.assign({
                        id: 'vv-lunar-pin-' + item.gislink,
                        position: new C.CallbackProperty(function () {
                            return selenoToFixed(item.rec.selenoLat + dLat, item.rec.selenoLng + dLng, MOON_R + 9000);
                        }, false),
                        properties: { gislink: item.gislink },
                    }, pinImg ? { billboard: {
                        image: pinImg, width: 22, height: 22,
                        color: LUNAR_PIN_CYAN,
                        verticalOrigin: C.VerticalOrigin.CENTER,
                        distanceDisplayCondition: new C.DistanceDisplayCondition(0, MOON_HANDOFF),
                    } } : { point: {
                        pixelSize: 9, color: LUNAR_PIN_CYAN,
                        distanceDisplayCondition: new C.DistanceDisplayCondition(0, MOON_HANDOFF),
                    } })));
                });
            });
            console.log('[VVSpace] lunar world armed: sphere + folders + ring + pins');
        }).catch(function (e) { console.warn('[VVSpace] lunar pins unavailable:', e); });
        return true;
    }

    // ---- The lunar REGION view: fly to the mini-moon and pivot on it ---------
    function showLunarRecord(gislink, entry) {
        initLunarWorld();
        setDeepSpaceLook(true);
        const viewer = v();
        // The VISIT position: 20,500 km out from Earth's centre along the
        // user's current sightline to the HUD Moon. NOT the HUD slot itself —
        // that can sit as little as ~9,000 km from Earth's centre, and the
        // +90° arrival below backs the camera 6,500 km toward Earth from the
        // target, which from the HUD slot would put it INSIDE the planet.
        // The anchor updater glides the Moon out while the camera flies in.
        const dir = C.Cartesian3.normalize(moonCenter(), new C.Cartesian3());
        lunarVisitTarget = C.Cartesian3.multiplyByScalar(dir, MOON_VISIT_DIST, new C.Cartesian3());
        active = true;
        activeMode = 'lunar';   // BEFORE the flight: freezes HUD tracking on the visit spot
        // NADIR, like Earth (Troy). Range starts above the folder⇄pins handoff
        // so arrival shows the folders; zooming in fans the records out.
        // Pitch +90, not -90: the ENU up at the Moon points AWAY from Earth,
        // so -90 parked the camera over the FAR side — and every Apollo site
        // is on the NEAR side, hidden behind the sphere. +90 arrives over the
        // Earth-facing hemisphere, where the records are.
        const MOON_VIEW = new C.HeadingPitchRange(0, C.Math.toRadians(90), 6.5e6);
        viewer.camera.flyToBoundingSphere(new C.BoundingSphere(lunarVisitTarget, MOON_R * 1.4), {
            offset: MOON_VIEW,
            duration: 2.2,
            complete: function () {
                // Only take the pivot if we are still in the lunar view — a 2s
                // flight is plenty of time to navigate elsewhere.
                if (!active || activeMode !== 'lunar' || !lunarVisitTarget) return;
                // Land the glide exactly, then pivot ON the Moon — FREE TO SPIN
                // again (Troy, 2026-07-25: "make it so it can be moved, spun not
                // locked to the one part"), restoring D-065 and reversing the
                // 2026-07-24 zoom-only lock. Drag orbits the camera around the
                // Moon, so the far side is reachable; the arrival still faces the
                // near side where every record lives, and the folder ⇄ pin
                // distance gates are unchanged. enableLook stays OFF: that swings
                // the view direction rather than the pivot and just disorients.
                moonAnchor = C.Cartesian3.clone(lunarVisitTarget);
                v().camera.lookAt(lunarVisitTarget, MOON_VIEW);
                const ctl = v().scene.screenSpaceCameraController;
                ctl.enableRotate = true;
                ctl.enableTilt = true;
                ctl.enableLook = false;
                // Zoom floor measured from the PIVOT (the Moon's centre) —
                // Earth's 100m floor let the wheel drive inside the sphere.
                // 3.9e6, measured, not derived: swept the range in the real
                // pane (597px wide — FOV-starved horizontally) and counted
                // pins on screen: 13/13 at 3,900 km, 6 at 3,600, ZERO at
                // 3,300. Max zoom must not be the place where every record
                // has slid off the frame; at 3.9e6 the disc already fills
                // the pane's height, so nothing is lost.
                v().scene.screenSpaceCameraController.minimumZoomDistance = 3.9e6;
            },
        });
        return true;
    }

    // The capsule orbit around the Moon — CLOSE-IN now (Troy, 2026-07-23:
    // "put the orbit closer to the moon like the earth orbits are close to the
    // earth"): ~310 km up, the LEO look. Still a diagram against the real
    // ~110 km Apollo parking orbits, so the label keeps saying ILLUSTRATIVE.
    // Persistent, like the Earth ambient track — it is the lunar sky turning.
    function addLunarOrbitRing() {
        const viewer = v();
        if (viewer.entities.getById('vv-moon-orbit')) return;
        const R = LUNAR_RING_R;
        const INCL = C.Math.toRadians(18);    // a little tilt so the ring reads in 3D
        const LAP_MS = 40000;
        function ringPoint(frac) {
            const c = moonCenter();
            const up = C.Cartesian3.normalize(c, new C.Cartesian3());   // Earth-ward axis
            let u = C.Cartesian3.cross(up, C.Cartesian3.UNIT_Z, new C.Cartesian3());
            if (C.Cartesian3.magnitude(u) < 1e-6) u = C.Cartesian3.clone(C.Cartesian3.UNIT_X);
            C.Cartesian3.normalize(u, u);
            const w0 = C.Cartesian3.normalize(C.Cartesian3.cross(up, u, new C.Cartesian3()), new C.Cartesian3());
            const w = C.Cartesian3.add(
                C.Cartesian3.multiplyByScalar(w0, Math.cos(INCL), new C.Cartesian3()),
                C.Cartesian3.multiplyByScalar(up, Math.sin(INCL), new C.Cartesian3()),
                new C.Cartesian3());
            const t = frac * 2 * Math.PI;
            return C.Cartesian3.add(c, C.Cartesian3.add(
                C.Cartesian3.multiplyByScalar(u, R * Math.cos(t), new C.Cartesian3()),
                C.Cartesian3.multiplyByScalar(w, R * Math.sin(t), new C.Cartesian3()),
                new C.Cartesian3()), new C.Cartesian3());
        }
        const SEG = 96;
        lunarEnts.push(viewer.entities.add({
            id: 'vv-moon-orbit',
            properties: { gislink: 'GEO-OW-LO' },
            polyline: {
                positions: new C.CallbackProperty(function () {
                    const pts = [];
                    for (let i = 0; i <= SEG; i++) { const p = ringPoint(i / SEG); if (p) pts.push(p); }
                    return pts;
                }, false),
                width: 2,
                material: new C.PolylineGlowMaterialProperty({ glowPower: 0.15, color: LUNAR_COLOR }),
            },
        }));
        // The LUNAR ORBIT folder — the orbit bucket's chip, anchored to the
        // ring point NEAREST EARTH: with the Moon in the upper-right HUD slot
        // and Earth mid-frame, that point always faces the frame's interior
        // (a fixed ring phase parked it half off-screen — measured). The 7
        // orbit docs/audio file HERE, not on surface pins (2026-07-24
        // re-split). Count refreshed from regions.json by initLunarWorld.
        function ringPointNearestEarth() {
            const c = moonCenter();
            const up = C.Cartesian3.normalize(c, new C.Cartesian3());
            let u = C.Cartesian3.cross(up, C.Cartesian3.UNIT_Z, new C.Cartesian3());
            if (C.Cartesian3.magnitude(u) < 1e-6) u = C.Cartesian3.clone(C.Cartesian3.UNIT_X);
            C.Cartesian3.normalize(u, u);
            const w0 = C.Cartesian3.normalize(C.Cartesian3.cross(up, u, new C.Cartesian3()), new C.Cartesian3());
            const w = C.Cartesian3.add(
                C.Cartesian3.multiplyByScalar(w0, Math.cos(INCL), new C.Cartesian3()),
                C.Cartesian3.multiplyByScalar(up, Math.sin(INCL), new C.Cartesian3()),
                new C.Cartesian3());
            // Project the Earthward direction (-c) onto the ring plane (u,w).
            const toEarth = C.Cartesian3.negate(up, new C.Cartesian3());
            const proj = C.Cartesian3.add(
                C.Cartesian3.multiplyByScalar(u, C.Cartesian3.dot(toEarth, u), new C.Cartesian3()),
                C.Cartesian3.multiplyByScalar(w, C.Cartesian3.dot(toEarth, w), new C.Cartesian3()),
                new C.Cartesian3());
            if (C.Cartesian3.magnitude(proj) < 1e-6) return ringPoint(0);
            C.Cartesian3.normalize(proj, proj);
            return C.Cartesian3.add(c, C.Cartesian3.multiplyByScalar(proj, R, new C.Cartesian3()), new C.Cartesian3());
        }
        lunarEnts.push(viewer.entities.add({
            id: 'vv-moon-orbit-chip',
            properties: { gislink: 'GEO-OW-LO' },
            // The ring's UPPER-LEFT point (Troy, 2026-07-25) — the folder belongs to
            // the lunar orbit, so it rides the ring where it naturally passes at its
            // tilt, above and left of the disc. (Was the Earth-nearest point.)
            position: new C.CallbackProperty(function () {
                return ringPointToward(ringPoint, -1, 1);
            }, false),
            billboard: {
                image: owFolderDataUrl('orbit', 7),
                scale: owScaleProp('OW-LO'),
                width: 52, height: 42,
                // TOP origin + a downward nudge hangs the chip BENEATH the ring, so
                // the orbit arcs cleanly OVER it (Troy, 2026-07-25). Anchored on the
                // line, the chip covered the very ring it names.
                verticalOrigin: C.VerticalOrigin.TOP,
                pixelOffset: new C.Cartesian2(0, 6),
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
            },
        }));
        lunarEnts.push(viewer.entities.add(Object.assign({
            id: 'vv-moon-orbit-capsule',
            properties: { gislink: 'GEO-OW-LO' },
            position: new C.CallbackProperty(function () {
                return ringPoint((performance.now() / LAP_MS) % 1);
            }, false),
            // No "ILLUSTRATIVE ORBIT" caption on the lunar capsule (Troy,
            // 2026-07-25): it hung over the Moon in visit mode. The ring is still
            // a diagram, not a measurement — the caveat stays on the Earth-orbit
            // RECORD labels (see showOrbitalRecord), where a reader could mistake
            // a drawn arc for a real ephemeris.
        }, spaceMarker('capsule', LUNAR_COLOR))));
        // Depth-tested (D-063): ducking behind the lunar sphere for the far
        // half of the lap is what sells the orbit.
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
        activeMode = 'orbit';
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
        // BEFORE the guard, deliberately. Earth being hidden is the one piece of
        // state that must never survive this call — if it ever got out of step
        // with `active`, the early return would strand the user on a black
        // screen with no way back.
        setEarthVisible(true);
        if (!active && !orbitEntities.length) return;
        const viewer = v();
        orbitEntities.forEach(function (e) { try { viewer.entities.remove(e); } catch (err) {} });
        orbitEntities = [];
        viewer.trackedEntity = undefined;
        enableInertialFrame(false);                       // Matrix4.IDENTITY reset (app idiom)
        setDeepSpaceLook(false);
        // Earth's own zoom floor back (the lunar pivot raised it to clear the
        // Moon's radius; leaving it raised would stop street-level zoom here).
        viewer.scene.screenSpaceCameraController.minimumZoomDistance = 100;
        // The lunar zoom-only lock ends with the visit.
        viewer.scene.screenSpaceCameraController.enableRotate = true;
        viewer.scene.screenSpaceCameraController.enableTilt = true;
        viewer.scene.screenSpaceCameraController.enableLook = false;   // house default (north-up)
        active = false;
        activeMode = null;
        // Release the visit spot: the anchor updater resumes HUD tracking and
        // the Moon glides back to its corner slot on the next frames (D-067).
        lunarVisitTarget = null;
        console.log('[VVSpace] space mode exited — globe restored');
    }

    const isActive = function () { return active; };
    const getActiveMode = function () { return activeMode; };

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
        setEarthVisible: setEarthVisible,
        exitSpaceMode: exitSpaceMode,
        initLunarWorld: initLunarWorld,
        initEarthOrbitWorld: initEarthOrbitWorld,
        isActive: isActive,
        activeMode: getActiveMode,
    };
})();
