// arcade-scene.js — the arrival scene: what a player sees on reaching stage 8.
//
// Classic script (no modules), loaded by index.html next to arcade-globe.js.
// Everything hangs off window.VVArcadeScene = { show, hide, isOpen }.
//
// ===========================================================================
// WHY THIS DRAWS ITS OWN PLANET
//
// D-041.1: the arcade carries ZERO third-party licence obligations and 0 bytes
// of vendored assets. That record was bought at real cost (four games rewritten
// from scratch rather than forking copyleft originals) and it is cheap to keep:
// marian42/proceduralart and wwwtyro/space-3d are both lovely and both would
// put a licence file back into a product that currently has none for this
// feature. A canvas planet is a few hundred lines. Do not vendor one later.
//
// It is also NOT a Cesium scene. This is chrome over the globe pane — DOM and a
// 2D canvas — so it cannot touch the entity budget, cannot create clamped
// geometry, and cannot leave residue on the archive's globe (D-043.3). The
// swap:no-residue guard in verify-arcade.mjs stays true by construction.
//
// TONE. This is a game ending, so a little wonder is allowed. It is NOT the
// archive claiming a discovery: the world is generated, the name is a
// catalogue-style designation rather than a fantasy one, and the scene says so
// in as many words. Provenance over spectacle applies to the flourishes too.
// ===========================================================================

window.VVArcadeScene = (function () {
    'use strict';

    // ---- deterministic randomness ------------------------------------------
    // mulberry32: 32-bit, seeded, no dependencies. The same seed must always
    // give the same world AND the same name — the scene is reproducible, which
    // is how everything else in this app works.
    function rng(seed) {
        var a = (seed >>> 0) || 1;
        return function () {
            a |= 0; a = (a + 0x6D2B79F5) | 0;
            var t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    function pick(r, arr) { return arr[Math.floor(r() * arr.length) % arr.length]; }
    function range(r, lo, hi) { return lo + r() * (hi - lo); }

    // ---- the designation ----------------------------------------------------
    // Survey-plate register: a plate/field number and a catalogue entry. It
    // should read like something copied off a record, not out of a novel.
    var FIELDS = [
        'CERES', 'VESTA', 'PALLAS', 'HYGIEA', 'THULE', 'METIS', 'IRIS', 'JUNO',
        'LETO', 'EGERIA', 'DAPHNE', 'AURORA', 'KALLIOPE', 'THISBE', 'BAMBERGA',
        'DEMBOWSKA', 'EUPHROSYNE', 'INTERAMNIA', 'DAVIDA', 'SYLVIA'
    ];
    function designate(seed) {
        var r = rng(seed ^ 0x9E3779B9);
        var plate = 1000 + Math.floor(r() * 9000);
        var field = pick(r, FIELDS);
        var entry = 1 + Math.floor(r() * 12);
        var suffix = pick(r, ['b', 'c', 'd', 'e']);
        return 'VV-' + plate + ' ' + field + '-' + entry + ' ' + suffix;
    }

    // ---- seamless value noise ----------------------------------------------
    // Wraps in x so the equirectangular texture has no seam at the date line.
    function lattice(r, w, h) {
        var v = new Float32Array(w * h);
        for (var i = 0; i < v.length; i++) v[i] = r();
        return { w: w, h: h, v: v };
    }
    function sample(g, x, y) {
        var fx = x * g.w, fy = y * g.h;
        var x0 = Math.floor(fx), y0 = Math.floor(fy);
        var tx = fx - x0, ty = fy - y0;
        tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);   // smoothstep
        var xa = ((x0 % g.w) + g.w) % g.w, xb = (xa + 1) % g.w;
        var ya = Math.min(Math.max(y0, 0), g.h - 1), yb = Math.min(ya + 1, g.h - 1);
        var v00 = g.v[ya * g.w + xa], v10 = g.v[ya * g.w + xb];
        var v01 = g.v[yb * g.w + xa], v11 = g.v[yb * g.w + xb];
        return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
    }
    function fbm(grids, x, y) {
        var sum = 0, amp = 1, norm = 0;
        for (var i = 0; i < grids.length; i++) {
            sum += amp * sample(grids[i], x, y);
            norm += amp; amp *= 0.5;
        }
        return sum / norm;
    }

    function mix(a, b, t) {
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }

    // ---- the world ----------------------------------------------------------
    // Two archetypes off the same machinery: a terrestrial (ocean / land /
    // ice caps) and a banded gas world. One system, two readings — the same
    // reasoning as the banner: variety by parameter, never by bespoke code.
    var TW = 384, TH = 192;

    function buildWorld(seed) {
        var r = rng(seed);
        var banded = r() < 0.42;
        var grids = [lattice(r, 6, 4), lattice(r, 12, 8), lattice(r, 24, 16), lattice(r, 48, 32)];
        var cloudGrids = [lattice(r, 8, 5), lattice(r, 20, 12), lattice(r, 40, 24)];

        // Palettes stay in the app's cool/desaturated register — no candy hues.
        var hueShift = r();
        var deep  = [range(r, 8, 26),  range(r, 24, 52),  range(r, 52, 96)];
        var shoal = [range(r, 22, 52), range(r, 66, 108), range(r, 110, 158)];
        var land  = [range(r, 62, 104), range(r, 78, 118), range(r, 62, 96)];
        var high  = [range(r, 128, 170), range(r, 126, 160), range(r, 112, 142)];
        if (hueShift > 0.62) {                 // an arid world
            land = [range(r, 128, 162), range(r, 98, 126), range(r, 70, 96)];
            high = [range(r, 176, 206), range(r, 156, 184), range(r, 128, 156)];
        }
        var bandA = [range(r, 150, 196), range(r, 132, 172), range(r, 104, 140)];
        var bandB = [range(r, 78, 112),  range(r, 66, 96),   range(r, 56, 84)];

        var sea = range(r, 0.42, 0.56);
        var bandFreq = range(r, 6, 13);
        var bandWarp = range(r, 0.5, 1.5);
        var iceLat = range(r, 0.72, 0.9);
        // Kept low, and lower again on a banded world: a thick deck over bands
        // turns the whole disc milky and erases both the banding and the
        // terminator, which are the two things that make it read as a sphere.
        var cloudAmt = range(r, 0.08, 0.24) * (banded ? 0.45 : 1);

        var tex = new Uint8ClampedArray(TW * TH * 3);
        for (var y = 0; y < TH; y++) {
            var v = (y + 0.5) / TH;
            var lat = (v - 0.5) * Math.PI;                 // -PI/2 .. PI/2
            var latAbs = Math.abs(Math.sin(lat));
            for (var x = 0; x < TW; x++) {
                var u = (x + 0.5) / TW;
                var n = fbm(grids, u, v);
                var c;
                if (banded) {
                    var b = 0.5 + 0.5 * Math.sin(lat * bandFreq + (n - 0.5) * bandWarp * 6);
                    c = mix(bandB, bandA, b * b);
                } else {
                    if (n < sea) {
                        c = mix(deep, shoal, Math.max(0, n / sea));
                    } else {
                        var t = (n - sea) / (1 - sea);
                        c = t < 0.62 ? mix(land, high, t / 0.62) : high;
                    }
                    // Ice caps, softened by the terrain noise so the edge is not
                    // a latitude line.
                    var ice = (latAbs - iceLat + (n - 0.5) * 0.12) / (1 - iceLat);
                    if (ice > 0) c = mix(c, [226, 232, 238], Math.min(1, ice * 1.6));
                }
                // Cloud deck on top of either archetype.
                var cl = fbm(cloudGrids, u + 0.31, v);
                var ca = Math.max(0, (cl - (1 - cloudAmt)) / Math.max(0.001, cloudAmt));
                if (ca > 0) c = mix(c, [214, 220, 227], Math.min(1, ca * 0.85));

                var o = (y * TW + x) * 3;
                tex[o] = c[0]; tex[o + 1] = c[1]; tex[o + 2] = c[2];
            }
        }

        return {
            tex: tex,
            banded: banded,
            hasRing: r() < 0.45,
            ringTilt: range(r, 0.14, 0.34),
            ringInner: range(r, 1.32, 1.5),
            ringOuter: range(r, 1.8, 2.25),
            ringHue: [range(r, 150, 195), range(r, 140, 178), range(r, 118, 152)],
            atmo: [range(r, 90, 150), range(r, 150, 200), range(r, 210, 255)],
            spin: range(r, 0.008, 0.02) * (r() < 0.2 ? -1 : 1),
            tiltDeg: range(r, -18, 18),
            stars: (function () {
                var out = [];
                for (var i = 0; i < 260; i++) {
                    out.push({ x: r(), y: r(), s: r(), p: r() * Math.PI * 2, w: 0.4 + r() * 1.4 });
                }
                return out;
            })()
        };
    }

    // ---- DOM ----------------------------------------------------------------
    var host = null, root = null, canvas = null, ctx = null, btn = null;
    var world = null, open = false, raf = 0, t0 = 0;
    var geom = null;          // per-pixel sphere projection, rebuilt on resize
    var discCv = null, discCtx = null, discImg = null;
    var reduced = false;

    function prefersReduced() {
        try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
        catch (e) { return false; }
    }

    function build() {
        if (root) return;
        host = document.getElementById('split-cesium') || document.body;
        root = document.createElement('div');
        root.id = 'vv-arcade-scene';
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-label', 'Arcade: contact');
        root.setAttribute('hidden', '');
        root.innerHTML =
            '<canvas class="vvas-canvas" aria-hidden="true"></canvas>' +
            '<div class="vvas-body">' +
                '<div class="vvas-eyebrow">Contact</div>' +
                '<h2 class="vvas-title">GREETINGS FROM <span class="vvas-name"></span></h2>' +
                '<p class="vvas-sub">A signal was received. Contact has been made.</p>' +
                '<p class="vvas-note">Arcade. A procedurally generated world, not an archive record.</p>' +
                '<button type="button" class="vvas-dismiss">Dismiss</button>' +
            '</div>';
        host.appendChild(root);
        canvas = root.querySelector('.vvas-canvas');
        ctx = canvas.getContext('2d');
        btn = root.querySelector('.vvas-dismiss');
        btn.addEventListener('click', hide);
        // Capture, on the ROOT: the shell's window-level Escape handler yields
        // to us via isOpen(), so this is the only listener that acts on the key
        // while the scene is up.
        root.addEventListener('keydown', onKey, true);
        document.addEventListener('keydown', onKey, true);
        window.addEventListener('resize', onResize);
        injectCSS();
    }

    function onKey(e) {
        if (!open || e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        hide();
    }

    function onResize() { if (open) { layout(); if (reduced) draw(0); } }

    // Precompute, per disc pixel, its texture row, its base longitude and its
    // lambert term. Doing this once per resize means a frame is a texture
    // lookup and a multiply — no trig in the animation loop.
    function layout() {
        var w = Math.max(1, host.clientWidth || root.clientWidth || 640);
        var h = Math.max(1, host.clientHeight || root.clientHeight || 480);
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';

        // The disc is sized off BOTH axes and sits in the top third, because the
        // copy block below it is fixed at 50% of the pane. Sizing off
        // min(w,h) alone put the planet's lower limb straight through the
        // "CONTACT" eyebrow on a tall narrow pane.
        var R = Math.max(44, Math.min(w * 0.19, h * 0.15)) * dpr;
        var cx = canvas.width * 0.5;
        var cy = canvas.height * 0.29;
        var D = Math.ceil(R * 2) + 2;

        // Light from upper-left; the terminator, the rim and the ring shading
        // all read from this same vector, or the scene falls apart.
        var lx = -0.62, ly = -0.40, lz = 0.62;
        var ll = Math.hypot(lx, ly, lz); lx /= ll; ly /= ll; lz /= ll;

        var n = D * D;
        var g = {
            R: R, cx: cx, cy: cy, D: D, dpr: dpr, w: canvas.width, h: canvas.height,
            lx: lx, ly: ly,
            row: new Int16Array(n), lon: new Float32Array(n),
            light: new Float32Array(n), alpha: new Float32Array(n)
        };
        for (var py = 0; py < D; py++) {
            var ny = (py + 0.5 - D / 2) / R;
            for (var px = 0; px < D; px++) {
                var i = py * D + px;
                var nx = (px + 0.5 - D / 2) / R;
                var q = nx * nx + ny * ny;
                if (q >= 1) { g.alpha[i] = 0; continue; }
                var nz = Math.sqrt(1 - q);
                var d = Math.sqrt(q);
                // 1px feathered limb — a hard cut reads as a polygon.
                g.alpha[i] = Math.min(1, (1 - d) * R);
                var lam = nx * lx + ny * ly + nz * lz;
                // Soft terminator: a gamma-eased lambert plus a floor of
                // starlight, so the night side reads as a shape rather than a
                // hole punched in the starfield.
                g.light[i] = 0.055 + 0.945 * (lam <= 0 ? 0 : Math.pow(Math.min(1, lam), 0.8));
                g.lon[i] = Math.atan2(nx, nz) / (Math.PI * 2);
                var v = Math.acos(Math.max(-1, Math.min(1, ny))) / Math.PI;
                g.row[i] = Math.min(TH - 1, Math.max(0, Math.round(v * TH)));
            }
        }
        geom = g;

        if (!discCv) { discCv = document.createElement('canvas'); discCtx = discCv.getContext('2d'); }
        discCv.width = D; discCv.height = D;
        discImg = discCtx.createImageData(D, D);
    }

    function drawPlanet(rot) {
        var g = geom, tex = world.tex, data = discImg.data;
        var n = g.D * g.D;
        for (var i = 0; i < n; i++) {
            var a = g.alpha[i];
            var o = i * 4;
            if (a <= 0) { data[o + 3] = 0; continue; }
            var u = g.lon[i] + rot;
            u = u - Math.floor(u);
            var tx = (u * TW) | 0; if (tx >= TW) tx = TW - 1;
            var to = (g.row[i] * TW + tx) * 3;
            var l = g.light[i];
            data[o]     = tex[to] * l;
            data[o + 1] = tex[to + 1] * l;
            data[o + 2] = tex[to + 2] * l;
            data[o + 3] = a * 255;
        }
        discCtx.putImageData(discImg, 0, 0);
        ctx.drawImage(discCv, g.cx - g.D / 2, g.cy - g.D / 2);
    }

    function drawRing(front) {
        var g = geom, w = world;
        ctx.save();
        if (front) { ctx.beginPath(); ctx.rect(0, g.cy, g.w, g.h - g.cy); ctx.clip(); }
        ctx.translate(g.cx, g.cy);
        ctx.rotate(w.tiltDeg * Math.PI / 180);
        var steps = 9;
        for (var i = 0; i < steps; i++) {
            var t = i / (steps - 1);
            var rr = (w.ringInner + (w.ringOuter - w.ringInner) * t) * g.R;
            // Gaps: a flat annulus reads as a sticker.
            var a = 0.16 * (0.35 + 0.65 * Math.abs(Math.sin(t * 7.3 + 1.1)));
            ctx.beginPath();
            ctx.ellipse(0, 0, rr, rr * w.ringTilt, 0, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(' + (w.ringHue[0] | 0) + ',' + (w.ringHue[1] | 0) + ',' + (w.ringHue[2] | 0) + ',' + a.toFixed(3) + ')';
            ctx.lineWidth = Math.max(1, g.R * 0.045);
            ctx.stroke();
        }
        ctx.restore();
    }

    var BG = [4, 7, 11];            // #04070B — the scene's void
    var STAR = [233, 235, 238];

    function drawStars(tMs) {
        var g = geom, list = world.stars;
        ctx.fillStyle = '#04070B';
        ctx.fillRect(0, 0, g.w, g.h);
        // Stars are drawn as OPAQUE fills of a colour blended in JS, on whole
        // pixels — not as translucent fills at fractional coordinates. Both
        // parts are load-bearing for reproducibility, and both were measured:
        // fractional coordinates antialias a star across four pixels and the
        // faintest then sit within a rounding step of the background (they
        // appeared in one render and vanished in the next from bit-identical
        // input), and `globalAlpha` compositing was still ±2/255 on ~17 px per
        // frame across canvas reallocations. Doing the blend ourselves against
        // the known flat background removes the rasteriser from the answer, so
        // the same seed gives the same pixels exactly. It is also free.
        for (var i = 0; i < list.length; i++) {
            var s = list[i];
            var tw = reduced ? 0.75 : (0.62 + 0.38 * Math.sin(tMs * 0.0012 + s.p));
            var a = (0.22 + 0.78 * s.s) * tw;
            var r = (BG[0] + (STAR[0] - BG[0]) * a) | 0;
            var gg = (BG[1] + (STAR[1] - BG[1]) * a) | 0;
            var bb = (BG[2] + (STAR[2] - BG[2]) * a) | 0;
            ctx.fillStyle = 'rgb(' + r + ',' + gg + ',' + bb + ')';
            var sz = Math.max(1, Math.round(s.w * g.dpr));
            ctx.fillRect(Math.floor(s.x * g.w), Math.floor(s.y * g.h), sz, sz);
        }
    }

    // A THIN rim, not a halo. Two passes: a tight band hugging the limb, and a
    // much fainter bloom offset toward the light. A single wide gradient
    // centred on the disc reads as a glowing blob and swamps the terminator —
    // the atmosphere should be a line, with the bloom only hinted.
    function drawRim() {
        var g = geom, a = world.atmo;
        var rgb = (a[0] | 0) + ',' + (a[1] | 0) + ',' + (a[2] | 0);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        var band = ctx.createRadialGradient(g.cx, g.cy, g.R * 0.93, g.cx, g.cy, g.R * 1.10);
        band.addColorStop(0.00, 'rgba(' + rgb + ',0)');
        band.addColorStop(0.45, 'rgba(' + rgb + ',0.34)');
        band.addColorStop(0.62, 'rgba(' + rgb + ',0.16)');
        band.addColorStop(1.00, 'rgba(' + rgb + ',0)');
        ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R * 1.11, 0, Math.PI * 2);
        ctx.fillStyle = band; ctx.fill();

        // Bloom, biased to the lit limb so it agrees with the terminator.
        var bx = g.cx + g.lx * g.R * 0.30, by = g.cy + g.ly * g.R * 0.30;
        var bloom = ctx.createRadialGradient(bx, by, g.R * 0.85, bx, by, g.R * 1.34);
        bloom.addColorStop(0, 'rgba(' + rgb + ',0.10)');
        bloom.addColorStop(1, 'rgba(' + rgb + ',0)');
        ctx.beginPath(); ctx.arc(bx, by, g.R * 1.35, 0, Math.PI * 2);
        ctx.fillStyle = bloom; ctx.fill();

        ctx.restore();
    }

    function draw(tMs) {
        if (!geom || !world) return;
        drawStars(tMs);
        if (world.hasRing) drawRing(false);
        drawPlanet(reduced ? 0.18 : (tMs * 0.001 * world.spin));
        drawRim();
        if (world.hasRing) drawRing(true);
    }

    function loop(now) {
        if (!open) return;                     // belt and braces; hide() cancels
        draw(now - t0);
        raf = requestAnimationFrame(loop);
    }

    // ---- API ----------------------------------------------------------------
    function show(slug, seed) {
        build();
        var s = (typeof seed === 'number' && isFinite(seed)) ? (seed >>> 0) : 1;
        world = buildWorld(s);
        root.querySelector('.vvas-name').textContent = designate(s);
        root.style.setProperty('--vvas-hue', hueFor(slug));
        root.classList.add('is-open');
        root.removeAttribute('hidden');
        open = true;
        reduced = prefersReduced();
        layout();
        t0 = performance.now();
        if (reduced) {
            draw(0);                            // one static frame, no loop
        } else {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(loop);
        }
        try { btn.focus({ preventScroll: true }); } catch (e) {}
    }

    function hide() {
        if (!open) return;
        open = false;
        // Stop the loop BEFORE tearing anything else down. A rAF left running
        // behind a dismissed scene is invisible and permanent — it would burn a
        // frame's worth of work per tick for the rest of the session, on the
        // same pane as the archive's globe.
        cancelAnimationFrame(raf);
        raf = 0;
        if (root) {
            root.classList.remove('is-open');
            root.setAttribute('hidden', '');
        }
        world = null;
    }

    function isOpen() { return !!open; }

    function hueFor(slug) {
        var H = {
            petri: '#78C39A', tones: '#99CCFF',
            cipher: 'rgba(255,176,0,0.87)', decode: 'rgba(255,176,0,0.87)',
            stacks: '#C7BFA9', debris: '#E86A5C'
        };
        return H[slug] || 'rgba(255,176,0,0.87)';
    }

    // ---- CSS ----------------------------------------------------------------
    // Injected rather than living in index.html so the scene is one file to
    // read. Same tokens as games/_arcade.css.
    function injectCSS() {
        if (document.getElementById('vv-arcade-scene-css')) return;
        var st = document.createElement('style');
        st.id = 'vv-arcade-scene-css';
        st.textContent = [
            '#vv-arcade-scene{position:absolute;inset:0;z-index:40;display:flex;align-items:center;',
            'justify-content:center;background:#04070B;opacity:0;transition:opacity 150ms cubic-bezier(0.2,0.7,0.2,1);}',
            '#vv-arcade-scene[hidden]{display:none;}',
            '#vv-arcade-scene.is-open{opacity:1;}',
            '#vv-arcade-scene .vvas-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;}',
            // Pinned at 50%, matching the disc geometry in layout(): the planet
            // occupies the top third and the copy the middle. Both halves of
            // that agreement are load-bearing — change one and check the other.
            '#vv-arcade-scene .vvas-body{position:absolute;left:0;right:0;top:50%;z-index:1;padding:0 22px;',
            'text-align:center;pointer-events:auto;}',
            '#vv-arcade-scene .vvas-eyebrow{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:10px;',
            'letter-spacing:0.22em;text-transform:uppercase;color:var(--vvas-hue,rgba(255,176,0,0.87));margin-bottom:8px;}',
            '#vv-arcade-scene .vvas-title{font-family:"Chakra Petch",sans-serif;font-weight:700;font-size:clamp(17px,2.4vw,27px);',
            'letter-spacing:0.04em;color:#E9EBEE;margin:0 0 8px;text-transform:uppercase;text-wrap:balance;}',
            // text-transform:none, so the trailing companion letter stays
            // lowercase — that is the catalogue convention ("Kepler-442 b"),
            // and it is the detail that makes the designation read as a record.
            '#vv-arcade-scene .vvas-name{color:var(--vvas-hue,rgba(255,176,0,0.87));white-space:nowrap;text-transform:none;display:block;}',
            '#vv-arcade-scene .vvas-sub{font-family:"Public Sans",sans-serif;font-size:13px;color:#C3C7CD;margin:0 0 14px;}',
            '#vv-arcade-scene .vvas-note{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:9.5px;',
            'letter-spacing:0.08em;text-transform:uppercase;color:#71757C;margin:0 0 16px;}',
            '#vv-arcade-scene .vvas-dismiss{font-family:"Chakra Petch",sans-serif;font-weight:600;font-size:12px;',
            'letter-spacing:0.09em;text-transform:uppercase;padding:7px 20px;border-radius:3px;cursor:pointer;',
            'color:#E9EBEE;background:rgba(27,29,33,0.7);border:1px solid #4D5158;',
            'transition:background 120ms cubic-bezier(0.2,0.7,0.2,1),border-color 120ms cubic-bezier(0.2,0.7,0.2,1);}',
            '#vv-arcade-scene .vvas-dismiss:hover{background:rgba(255,176,0,0.08);border-color:rgba(255,176,0,0.4);}',
            '#vv-arcade-scene .vvas-dismiss:focus-visible{outline:none;border-color:rgba(255,176,0,0.87);',
            'box-shadow:0 0 0 2px rgba(255,176,0,0.15);}',
            '@media (prefers-reduced-motion: reduce){#vv-arcade-scene{transition:none;}}'
        ].join('');
        document.head.appendChild(st);
    }

    return { show: show, hide: hide, isOpen: isOpen };
})();
