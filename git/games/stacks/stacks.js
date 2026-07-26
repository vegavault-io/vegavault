/* ============================================================================
   STACKS — a top-down drone survey of deep storage.  Vega Vault arcade.
   ----------------------------------------------------------------------------
   Clean-room canvas 2D. The maze is a tile grid where odd/odd coordinates are
   cells and everything between them is racking; a randomised DFS carves it,
   then a handful of extra walls come out so the floorplan has loops. The exit
   is the cell furthest from spawn by BFS.

   The view is straight down from a hovering drone. That is a control decision
   before it is an art decision: first person needs camera ROTATION, and
   rotation is the one control that does not survive a thumb. Overhead removes
   the camera axis entirely, so a drag maps straight onto movement — screen X is
   world X, screen Y is world Y, and there is no basis to rotate through.

   Sight is a sensor, not a lamp: sense() is recursive symmetric shadowcasting,
   so racking blocks line of sight and the maze stays a maze. It is recomputed
   only when the drone changes cell, not per frame.
   ========================================================================== */

(function () {
  'use strict';

  /* ── constants ──────────────────────────────────────────────────────── */

  var SLUG     = 'stacks';
  var BEST_KEY = 'vv.' + SLUG + '.best';
  var MUTE_KEY = 'vv.' + SLUG + '.mute';

  var TAU = Math.PI * 2;

  var DT_CLAMP = 0.05;    // a backgrounded tab must not teleport the sim

  /* tile values */
  var T_OPEN = 0, T_WALL = 1, T_EXIT = 2;

  /* flight — accelerate and damp; nothing snaps cell to cell */
  var RADIUS   = 0.26;    // drone collision radius, in cells
  /* INVARIANT: MAX_SPD * DT_CLAMP < RADIUS  (4.2 * 0.05 = 0.21 < 0.26).
     boxed() samples the corners of the body at a point in time; violate this
     and on a long frame a fast drone steps clean through a rack corner. */
  var MAX_SPD  = 4.2;     // cells per second
  var ACCEL    = 22;
  var DAMP     = 3.2;     /* exponential velocity decay per second. The old 8
                             settled in ~0.12 s, which is a person stopping;
                             3.2 leaves ~0.3 s of glide, and that momentum is
                             the whole difference between a drone and a cursor. */

  /* power budget — the run's clock, 0..100. Raised with MAX_SPD so a faster
     drone does not simply make every level cheaper. */
  var POWER_MAX   = 100;
  var POWER_LOW   = 22;   // below this the readout turns alert
  var CACHE_POWER = 9;
  var DRAIN_BASE  = 1.9;
  var DRAIN_STEP  = 0.09; // per level

  /* sensor + camera */
  var SENSOR_R = 8;       // shadowcast radius, in cells
  var CAM_LAG  = 9;       // camera ease rate; ~0.3 s to settle on the drone

  /* The slate ladder, hashed per cell so a long run of racking is not one flat
     plane. */
  var WALL_TINTS = [[59, 62, 67], [68, 71, 77], [77, 81, 88]];
  var VOID       = [4, 7, 11];
  var CACHE_RGB  = '120,195,154';

  /* ── tiny helpers ───────────────────────────────────────────────────── */

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function store(key, val) {
    try { window.localStorage.setItem(key, val); } catch (e) { /* private mode */ }
  }
  function recall(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  var reduceMotion = false;
  try {
    reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) { /* older engines */ }

  /* ── DOM ────────────────────────────────────────────────────────────── */

  var field    = document.getElementById('field');
  var cv       = document.getElementById('cv');
  var ctx      = cv.getContext('2d');
  var ov       = document.getElementById('ov');
  var ovTitle  = document.getElementById('ov-title');
  var ovSub    = document.getElementById('ov-sub');
  var ovStat   = document.getElementById('ov-stat');
  var ovKey    = document.getElementById('ov-key');
  var ovLegend = document.getElementById('ov-legend');
  var btnStart = document.getElementById('btn-start');
  var btnMute  = document.getElementById('btn-mute');
  var btnNew   = document.getElementById('btn-new');
  var elLevel  = document.getElementById('hud-level');
  var elPower  = document.getElementById('hud-power');
  var elCaches = document.getElementById('hud-caches');
  var elBest   = document.getElementById('hud-best');

  /* ── audio (synthesised; no files) ──────────────────────────────────── */

  var actx = null, master = null, noiseBuf = null, amb = null;
  var muted = recall(MUTE_KEY) === '1';

  function noop() {}

  /* The generative bed (../_ambient.js) hangs off `master`, so the mute below
     already governs its level. Its preset is the building itself: hollow fifths
     under a mains hum and a lot of low air — the room, not a tune. Starting it
     against a suspended context is silence that looks like a bug, so it is
     gated on the context actually running. */
  function bedTry() {
    if (amb || !actx || !master || !window.VVAmbient) return;
    if (actx.state !== 'running') return;
    amb = window.VVAmbient.create(actx, master, window.VVAmbient.PRESETS.stacks);
    if (!amb) return;
    amb.setMuted(muted);
    amb.start();
  }

  function audioBoot() {
    if (actx) {
      if (actx.state === 'suspended') { actx.resume().catch(noop); }
      bedTry();
      return;
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
      master = actx.createGain();
      master.gain.value = 0.14;
      master.connect(actx.destination);

      /* A quarter-second of white noise, looped and bandpassed into the rotor
         hum. One buffer, allocated once. */
      noiseBuf = actx.createBuffer(1, (actx.sampleRate * 0.25) | 0, actx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

      actx.addEventListener('statechange', bedTry);
      actx.addEventListener('statechange', rotorTry);
      if (actx.state === 'suspended') { actx.resume().catch(noop); }
    } catch (e) { actx = null; }
    bedTry();
  }

  function tone(type, f0, f1, dur, vol, delay) {
    if (muted || !actx) return;
    try {
      var t0 = actx.currentTime + (delay || 0);
      var o = actx.createOscillator();
      var g = actx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    } catch (e) { /* audio is never load-bearing */ }
  }

  /* Rotors: one persistent looping noise source through a bandpass, whose gain
     and cutoff ride speed. A hovering drone is a CONTINUOUS sound — the old
     per-step footfall trigger had nothing to fire on once there were no feet.
     Gated on the context actually running, the same way bedTry() is, because
     starting a loop against a suspended context is silence that looks like a
     bug. */
  var rotorSrc = null, rotorFilt = null, rotorGain = null;

  function rotorTry() {
    if (rotorSrc || !actx || !master || !noiseBuf) return;
    if (actx.state !== 'running') return;
    try {
      rotorSrc = actx.createBufferSource();
      rotorFilt = actx.createBiquadFilter();
      rotorGain = actx.createGain();
      rotorSrc.buffer = noiseBuf;
      rotorSrc.loop = true;
      rotorFilt.type = 'bandpass';
      rotorFilt.frequency.value = 320;
      rotorFilt.Q.value = 1.6;
      rotorGain.gain.value = 0;
      rotorSrc.connect(rotorFilt); rotorFilt.connect(rotorGain); rotorGain.connect(master);
      rotorSrc.start(0);
    } catch (e) { rotorSrc = null; }
  }

  function rotorLevel(spd) {
    rotorTry();
    if (!rotorGain || !actx) return;
    try {
      var k = Math.min(1, spd / MAX_SPD);
      var t = actx.currentTime;
      rotorGain.gain.setTargetAtTime(muted ? 0 : (0.05 + k * 0.16), t, 0.09);
      rotorFilt.frequency.setTargetAtTime(300 + k * 520, t, 0.09);
    } catch (e) { /* audio is never load-bearing */ }
  }

  function rotorStop() {
    if (!rotorGain || !actx) return;
    try { rotorGain.gain.setTargetAtTime(0, actx.currentTime, 0.05); } catch (e) {}
  }

  function sfxCache() {
    tone('sine', 520, 990, 0.17, 0.34);
    tone('triangle', 1040, 1480, 0.10, 0.09, 0.015);
  }
  function sfxDescend() {
    tone('sine', 150, 58, 0.75, 0.42);
    tone('square', 74, 41, 0.34, 0.09, 0.03);
  }
  function sfxLost() {
    tone('sine', 96, 28, 1.25, 0.46);
    tone('triangle', 62, 24, 0.80, 0.12, 0.05);
  }

  function setMuted(v) {
    muted = !!v;
    store(MUTE_KEY, muted ? '1' : '0');
    btnMute.textContent = muted ? 'Unmute' : 'Mute';
    btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btnMute.classList.toggle('is-primary', muted);
    /* One mute governs everything — the bed and the rotors follow the same
       control rather than each getting a toggle of its own. */
    if (amb) amb.setMuted(muted);
    if (muted) rotorStop();
  }

  /* ── state ──────────────────────────────────────────────────────────── */

  var S = {
    phase: 'title',        // title | play | lost
    started: false,        // a best is only ever banked from a real run
    level: 1,
    caches: 0,             // collected this run
    best: parseInt(recall(BEST_KEY), 10) || 0,
    power: POWER_MAX,

    gw: 0, gh: 0,
    map: null,             // Uint8Array, T_OPEN | T_WALL | T_EXIT
    seen: null,            // Uint8Array, surveyed once — the recorded plan
    vis:  null,            // Uint8Array, in the sensor's line of sight RIGHT NOW
    exitX: 0, exitY: 0,    // door tile centre
    caching: [],           // {x, y, got}

    px: 1.5, py: 1.5,      // position, in cells
    vx: 0, vy: 0,
    ang: 0,                // DERIVED: slewed toward the velocity heading, visual only
    tiltX: 0, tiltY: 0,    // airframe attitude, low-passed toward INPUT

    camX: 1.5, camY: 1.5,  // eased camera centre, in cells
    sweep: 0,              // sensor sweep arc phase, in radians

    bob: 0,                // hover bob, in pixels
    banner: 0,             // seconds of level-title left on screen
    bannerText: '',
    flash: 0               // amber wash on descent
  };

  /* ── maze generation ────────────────────────────────────────────────── */

  function cellsForLevel(n) { return Math.min(6 + n * 2, 20); }

  function idx(x, y) { return y * S.gw + x; }
  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= S.gw || y >= S.gh) return T_WALL;
    return S.map[y * S.gw + x];
  }

  /* Randomised depth-first carve. Cells live at odd/odd; the tile between two
     cells is the wall that comes out when they are joined. */
  function carve(cells) {
    var gw = cells * 2 + 1;
    var m = new Uint8Array(gw * gw);
    m.fill(T_WALL);

    var st = [1, 1];
    m[1 * gw + 1] = T_OPEN;

    while (st.length) {
      var y = st.pop(), x = st.pop();
      var n = [];
      if (x > 2       && m[y * gw + x - 2]) n.push(0);
      if (x < gw - 3  && m[y * gw + x + 2]) n.push(1);
      if (y > 2       && m[(y - 2) * gw + x]) n.push(2);
      if (y < gw - 3  && m[(y + 2) * gw + x]) n.push(3);
      if (!n.length) continue;

      st.push(x, y);                       // more neighbours may remain later
      var d = n[(Math.random() * n.length) | 0];
      var nx = x + (d === 0 ? -2 : d === 1 ? 2 : 0);
      var ny = y + (d === 2 ? -2 : d === 3 ? 2 : 0);
      m[((y + ny) >> 1) * gw + ((x + nx) >> 1)] = T_OPEN;
      m[ny * gw + nx] = T_OPEN;
      st.push(nx, ny);
    }

    /* A perfect maze is one long tedious corridor to backtrack. Knock a few
       shared walls out so the floorplan has loops and a wrong turn is cheap. */
    var want = Math.max(2, Math.round(cells * cells * 0.07));
    for (var t = 0; t < want * 24 && want > 0; t++) {
      var x2 = 1 + ((Math.random() * (gw - 2)) | 0);
      var y2 = 1 + ((Math.random() * (gw - 2)) | 0);
      if ((x2 % 2 === 0) === (y2 % 2 === 0)) continue;   // pillar or cell, not a shared wall
      if (m[y2 * gw + x2] !== T_WALL) continue;
      m[y2 * gw + x2] = T_OPEN;
      want--;
    }

    return { gw: gw, gh: gw, map: m };
  }

  /* Flood the open tiles from spawn; the furthest CELL is where the egress
     goes, and the distances double as the placement gate for caches. */
  function flood(m, gw, gh, sx, sy) {
    var dist = new Int32Array(gw * gh);
    dist.fill(-1);
    var q = [sx, sy], head = 0;
    dist[sy * gw + sx] = 0;
    while (head < q.length) {
      var x = q[head++], y = q[head++];
      var d = dist[y * gw + x] + 1;
      for (var k = 0; k < 4; k++) {
        var nx = x + (k === 0 ? -1 : k === 1 ? 1 : 0);
        var ny = y + (k === 2 ? -1 : k === 3 ? 1 : 0);
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        var ii = ny * gw + nx;
        if (m[ii] !== T_OPEN || dist[ii] >= 0) continue;
        dist[ii] = d;
        q.push(nx, ny);
      }
    }
    return dist;
  }

  function buildLevel(n) {
    var g = carve(cellsForLevel(n));
    S.gw = g.gw; S.gh = g.gh; S.map = g.map;
    S.seen = new Uint8Array(g.gw * g.gh);
    S.vis  = new Uint8Array(g.gw * g.gh);

    var dist = flood(S.map, S.gw, S.gh, 1, 1);

    /* Rank the reachable cells by distance from spawn, furthest first. */
    var cells = [];
    for (var y = 1; y < S.gh; y += 2) {
      for (var x = 1; x < S.gw; x += 2) {
        var d = dist[idx(x, y)];
        if (d >= 0) cells.push([x, y, d]);
      }
    }
    cells.sort(function (a, b) { return b[2] - a[2]; });

    /* The egress is a wall tile hanging off the furthest cell — a lit doorway
       set into the racking, not a hole in the floor. Walk down the ranking
       until a cell is found that still has a wall to put one in; after the loop
       knock-out a far cell can occasionally be open on all four sides. */
    S.exitX = -1;
    for (var c = 0; c < cells.length && S.exitX < 0; c++) {
      for (var k = 0; k < 4; k++) {
        var wx = cells[c][0] + (k === 0 ? -1 : k === 1 ? 1 : 0);
        var wy = cells[c][1] + (k === 2 ? -1 : k === 3 ? 1 : 0);
        if (tileAt(wx, wy) !== T_WALL) continue;
        S.map[idx(wx, wy)] = T_EXIT;
        S.exitX = wx + 0.5;
        S.exitY = wy + 0.5;
        break;
      }
    }

    /* Record caches, spread through the middle and far reaches. Never on the
       spawn cell and never in the exit's own cell — both are free loot. */
    S.caching.length = 0;
    var want = Math.min(3 + Math.floor(n / 2), 8);
    var pool = [];
    for (var p = 0; p < cells.length; p++) {
      if (cells[p][2] >= 3 && p > 0) pool.push(cells[p]);
    }
    for (var w = 0; w < want && pool.length; w++) {
      var pick = (Math.random() * pool.length) | 0;
      var cell = pool.splice(pick, 1)[0];
      S.caching.push({ x: cell[0] + 0.5, y: cell[1] + 0.5, got: false });
    }

    /* Nose down whichever aisle is actually open. Purely cosmetic now — the
       drone flies on world axes — but it stops the sprite starting sideways. */
    S.px = 1.5; S.py = 1.5;
    S.vx = 0; S.vy = 0;
    S.ang = tileAt(2, 1) === T_OPEN ? 0 : Math.PI / 2;
    S.tiltX = 0; S.tiltY = 0;
    S.bob = 0;

    /* The camera has no history on a new floorplan; easing in from the last
       level's corner would fly the viewport across the map on arrival. */
    S.camX = S.px; S.camY = S.py;

    /* MUST invalidate. Every level spawns the drone in the SAME cell (1,1), so
       without this sense() sees an unchanged cell, early-returns, and level 2
       opens completely unscanned — silently, looking like the sensor died. */
    senseCX = senseCY = -1;
    sense();
  }

  /* ── flow ───────────────────────────────────────────────────────────── */

  function closeOverlay() { ov.classList.remove('is-open'); }

  function openOverlay(title, sub, stat, btnLabel, showKey) {
    ovTitle.textContent = title;
    ovSub.textContent = sub;
    if (stat) { ovStat.textContent = stat; ovStat.classList.remove('sk-hidden'); }
    else { ovStat.classList.add('sk-hidden'); }
    ovKey.classList.toggle('sk-hidden', !showKey);
    ovLegend.classList.toggle('sk-hidden', !showKey);
    btnStart.textContent = btnLabel;
    ov.classList.add('is-open');
  }

  /* Power ticks down continuously, so this runs every frame. Writing four
     unchanged strings into the DOM 60 times a second is pure churn — cache the
     last rendered value and only touch a node when its readout actually moved. */
  var hudWas = { lv: -1, pw: -1, ca: -1, bs: -1, low: null };

  function syncHud() {
    if (hudWas.lv !== S.level)  { hudWas.lv = S.level;  elLevel.textContent  = String(S.level); }
    if (hudWas.ca !== S.caches) { hudWas.ca = S.caches; elCaches.textContent = String(S.caches); }
    if (hudWas.bs !== S.best)   { hudWas.bs = S.best;   elBest.textContent   = String(S.best); }

    var pw = Math.max(0, Math.ceil(S.power));
    if (hudWas.pw !== pw) { hudWas.pw = pw; elPower.textContent = pw + '%'; }

    var low = S.power <= POWER_LOW;
    if (hudWas.low !== low) { hudWas.low = low; elPower.classList.toggle('is-low', low); }
  }

  function bankBest() {
    if (!S.started) return;              // never write the opening value
    if (S.level > S.best) {
      S.best = S.level;
      store(BEST_KEY, String(S.best));
    }
  }

  /* ── shell progress (D-043) ─────────────────────────────────────────────
     The shell's strapline for stacks is "Records recovered", which settles the
     semantics: the STAGE is the level, and the FRACTION is how much of this
     level's records have actually been recovered. Consequence worth knowing —
     the shell fires its arrival scene at stage >= 8 && frac >= 1, so contact
     means CLEARING every cache on level 8, not merely reaching it. */
  var MAX_STAGE = 8;
  var lastPosted = '';

  function stageNow() {
    var total = S.caching.length;
    var got = 0;
    for (var i = 0; i < total; i++) if (S.caching[i].got) got++;
    return {
      stage: Math.min(MAX_STAGE, S.level),
      frac: total ? clamp(got / total, 0, 1) : 0
    };
  }

  function syncStage() {
    var st = stageNow();
    /* Throttled to real changes: the shell repaints a region's worth of
       polygons per message. S.caches is in the key as well as the stage
       because the two stop moving together past level 8. */
    var key = st.stage + ':' + S.caches;
    if (key === lastPosted) return;
    lastPosted = key;

    /* Fire-and-forget. The game must not care whether anyone is listening — it
       runs standalone at games/stacks/index.html with no parent at all. */
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'arcade-progress', slug: SLUG,
          stage: st.stage, frac: st.frac,
          best: Math.max(S.level, S.best),
          state: { level: S.level, caches: S.caches }
        }, '*');
      }
    } catch (e) { /* the globe is a bonus, never a dependency */ }
  }

  function resetRun() {
    /* A new run must never begin paused. `New` is in the HUD and stays live
       while the Facility Held overlay is up, so starting a run from there used
       to close the overlay, set phase to play, and leave `held` set — a game
       that renders, accepts no input and drains no power, with nothing on
       screen to say why. Clear the hold here rather than in the button handler
       so every future caller of resetRun is safe too. */
    held = false;
    lastT = 0;

    /* Run 2 starts at exactly the stage/cache count run 1 last posted, so
       without clearing this its first progress post is swallowed as a
       duplicate and the shell keeps painting the previous run's state. */
    lastPosted = '';

    S.phase = 'play';
    S.started = true;
    S.level = 1;
    S.caches = 0;
    S.power = POWER_MAX;
    S.banner = 2.2;
    S.bannerText = 'Level 01';
    S.flash = 0;
    buildLevel(1);
    /* No bankBest() here. Level 1 is where every run begins, so banking it on
       Enter would show "Best 1" before the player has done anything — a score
       for pressing a button. A best is earned by advancing or by losing at a
       level actually reached. */
    syncHud();
    syncStage();
    closeOverlay();
  }

  function descend() {
    S.level++;
    S.power = Math.min(POWER_MAX, S.power + 34);
    S.banner = 2.2;
    S.bannerText = 'Level ' + (S.level < 10 ? '0' : '') + S.level;
    S.flash = 1;
    buildLevel(S.level);
    bankBest();
    syncHud();
    syncStage();
    sfxDescend();
  }

  function lose() {
    if (S.phase === 'lost') return;
    S.phase = 'lost';
    S.power = 0;
    bankBest();
    syncHud();
    syncStage();
    rotorStop();
    sfxLost();
    openOverlay('Power Lost', 'The drone went down with the egress still unfound.',
                'Level ' + S.level + ' · Caches ' + S.caches + ' · Best ' + S.best,
                'Re-enter', false);
    btnStart.focus();
  }

  /* ── layout ─────────────────────────────────────────────────────────── */

  var dpr = 1;
  var vw = 0, vh = 0;      // CSS pixels
  var P  = 32;             // pixels per cell — deliberately NOT rounded, see below

  function layout() {
    var rect = field.getBoundingClientRect();
    var w = Math.max(80, Math.round(rect.width));
    var h = Math.max(80, Math.round(rect.height));
    dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));

    cv.style.width  = w + 'px';
    cv.style.height = h + 'px';
    cv.width  = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    vw = w; vh = h;

    /* Frame about 11 cells on the short axis, then refuse to frame more than
       the sensor can actually reach — a wide pane showing 20 cells of which 8
       are lit is mostly empty floor. Do NOT round P: every rect on screen is
       derived from the one sx()/sy() projection below, so adjacent tiles share
       an edge exactly even at fractional scale. Rounding P instead leaves
       seams. */
    P = clamp(Math.min(w, h) / 11, 26, 64);
    P = Math.max(P, w / (SENSOR_R * 2 + 4));
  }

  /* ── camera ─────────────────────────────────────────────────────────── */

  /* Everything on screen goes through these two, and only these two. Deriving
     each rect from the same projection is what keeps adjacent tiles sharing an
     edge exactly when P is fractional. */
  function sx(wx) { return (wx - S.camX) * P + vw / 2; }
  function sy(wy) { return (wy - S.camY) * P + vh / 2; }

  function easeCamera(dt) {
    if (!S.map) return;
    var k = 1 - Math.exp(-dt * CAM_LAG);
    S.camX += (S.px - S.camX) * k;
    S.camY += (S.py - S.camY) * k;

    /* Clamp the CAMERA, never the drone — the drone must stay free to fly into
       a corner. And special-case a map narrower than the viewport: clamp(v, lo,
       hi) with lo > hi pins to lo, which would jam the whole floorplan against
       one edge. Level 1 on a wide pane is exactly that case. */
    var hvx = (vw / 2) / P, hvy = (vh / 2) / P;
    S.camX = (S.gw <= hvx * 2) ? S.gw / 2 : clamp(S.camX, hvx, S.gw - hvx);
    S.camY = (S.gh <= hvy * 2) ? S.gh / 2 : clamp(S.camY, hvy, S.gh - hvy);
  }

  /* ── the sensor — recursive symmetric shadowcasting ──────────────────── */

  function markSeen(x, y) {
    if (x < 0 || y < 0 || x >= S.gw || y >= S.gh) return;
    S.seen[y * S.gw + x] = 1;
  }

  function opaque(x, y) { return tileAt(x, y) === T_WALL || tileAt(x, y) === T_EXIT; }

  function lit(x, y) {
    if (x < 0 || y < 0 || x >= S.gw || y >= S.gh) return;
    S.vis[y * S.gw + x] = 1;
    S.seen[y * S.gw + x] = 1;
  }

  /* The eight octant transforms, as [xx, xy, yx, yy]. */
  var OCT = [[1, 0, 0, 1], [0, 1, 1, 0], [0, -1, 1, 0], [-1, 0, 0, 1],
             [-1, 0, 0, -1], [0, -1, -1, 0], [0, 1, -1, 0], [1, 0, 0, -1]];

  function castLight(cx, cy, row, start, end, oct) {
    if (start < end) return;
    var xx = oct[0], xy = oct[1], yx = oct[2], yy = oct[3];
    var newStart = start;

    for (var j = row; j <= SENSOR_R; j++) {
      var blocked = false;
      for (var dx = -j, dy = -j; dx <= 0; dx++) {
        var lSlope = (dx - 0.5) / (dy + 0.5);
        var rSlope = (dx + 0.5) / (dy - 0.5);
        if (start < rSlope) continue;
        if (end > lSlope) break;

        var mx = cx + dx * xx + dy * xy;
        var my = cy + dx * yx + dy * yy;
        if (dx * dx + dy * dy <= SENSOR_R * SENSOR_R) {
          /* Blocking tiles are marked visible THEMSELVES, so the racking that
             bounds a lit aisle draws rather than leaving the aisle floating in
             a void of its own outline. */
          lit(mx, my);
        }

        if (blocked) {
          if (opaque(mx, my)) { newStart = rSlope; continue; }
          blocked = false;
          start = newStart;
        } else if (opaque(mx, my) && j < SENSOR_R) {
          blocked = true;
          castLight(cx, cy, j + 1, start, lSlope, oct);
          newStart = rSlope;
        }
      }
      if (blocked) break;
    }
  }

  /* Recomputed only when the drone changes CELL — about four times a second at
     top speed, under ~200 tiles a pass. Per-frame would be pure waste; the set
     cannot change while the drone stays in one cell. */
  var senseCX = -1, senseCY = -1;

  function sense() {
    var cx = S.px | 0, cy = S.py | 0;
    if (cx === senseCX && cy === senseCY) return;
    senseCX = cx; senseCY = cy;

    S.vis.fill(0);
    lit(cx, cy);
    for (var o = 0; o < 8; o++) castLight(cx, cy, 1, 1.0, 0.0, OCT[o]);
  }

  /* ── render — straight down ─────────────────────────────────────────── */

  function shade(rgb, k) {
    /* Fade toward the void rather than toward black, so an unlit corner sits on
       the same ground as the field's own vignette. */
    var r = Math.round(rgb[0] * k + VOID[0] * (1 - k));
    var g = Math.round(rgb[1] * k + VOID[1] * (1 - k));
    var b = Math.round(rgb[2] * k + VOID[2] * (1 - k));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function wallLike(x, y) { var t = tileAt(x, y); return t === T_WALL || t === T_EXIT; }

  /* NO offscreen cache, deliberately. Culled to the visible rect, the measured
     WORST case — level 8 (41x41) with the whole floorplan force-revealed — is
     ~1280 fillRect/frame at 390x780 and ~1240 at 1200x800, and both held 62
     frames in a 1 s window. Real play surveys a fraction of that. A cache would
     buy nothing here: a tile's appearance depends on live S.vis, so it could
     only ever hold the dim tier, while adding a four-way invalidation contract.
     If it is ever genuinely needed: cache the DIM tier only, and invalidate it
     from inside sense() — that is the one place the dim set can change. */
  function render() {
    ctx.clearRect(0, 0, vw, vh);
    ctx.fillStyle = '#04070B';
    ctx.fillRect(0, 0, vw, vh);
    if (!S.map) return;

    var x0 = Math.max(0, Math.floor(S.camX - (vw / 2) / P) - 1);
    var x1 = Math.min(S.gw - 1, Math.ceil(S.camX + (vw / 2) / P) + 1);
    var y0 = Math.max(0, Math.floor(S.camY - (vh / 2) / P) - 1);
    var y1 = Math.min(S.gh - 1, Math.ceil(S.camY + (vh / 2) / P) + 1);

    var x, y, i, t, px0, py0, pw, ph;

    /* 1 + 2. Floor and racking, one pass. Two tiers with different visual
       grammar — that difference is what reads as a SENSOR rather than a torch:
       what the drone can see now is lit and solid, what it merely remembers is
       flat putty line-work. A recorded plan, not a dim room. */
    for (y = y0; y <= y1; y++) {
      py0 = sy(y); ph = sy(y + 1) - py0;
      for (x = x0; x <= x1; x++) {
        i = y * S.gw + x;
        if (!S.seen[i]) continue;
        px0 = sx(x); pw = sx(x + 1) - px0;
        t = S.map[i];

        if (!S.vis[i]) { drawRemembered(px0, py0, pw, ph, t); continue; }

        /* Modulated by LIVE float distance, so movement inside a cell still
           breathes and the once-per-cell sense() update never pops. */
        var dx = x + 0.5 - S.px, dy = y + 0.5 - S.py;
        var a = clamp(1 - Math.sqrt(dx * dx + dy * dy) / (SENSOR_R + 1.5), 0.30, 1);

        if (t === T_WALL)      drawRack(px0, py0, pw, ph, x, y, a);
        else if (t === T_EXIT) drawEgress(px0, py0, pw, ph, a);
        else {
          ctx.fillStyle = shade([15, 18, 23], 0.35 + a * 0.65);
          ctx.fillRect(px0, py0, pw, ph);
        }
      }
    }

    drawExitGlow();
    drawCaches();
    drawDrone();
    drawSweep();
    drawSurvey();
    drawBanner();

    if (S.flash > 0.001) {
      ctx.fillStyle = 'rgba(255,176,0,' + (0.20 * S.flash) + ')';
      ctx.fillRect(0, 0, vw, vh);
    }
    if (S.phase === 'lost') {
      ctx.fillStyle = 'rgba(4,7,11,0.55)';
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  /* Surveyed but out of sight: flat putty, one hairline, no shading at all. */
  function drawRemembered(x, y, w, h, t) {
    if (t === T_OPEN) {
      ctx.fillStyle = 'rgba(199,191,169,0.05)';
      ctx.fillRect(x, y, w, h);
      return;
    }
    ctx.fillStyle = t === T_EXIT ? 'rgba(255,176,0,0.14)' : 'rgba(199,191,169,0.11)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = t === T_EXIT ? 'rgba(255,176,0,0.42)' : 'rgba(199,191,169,0.32)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  /* Racking, seen from above. Longitudinal bright lines are the shelf uprights,
     perpendicular ticks are the bay divisions, and ONE consistent light
     direction (top-left) turns a square into an object with height — a 1px
     light edge top and left, a 2px dark drop bottom and right. That drop is the
     cheapest cue in the file and it does most of the work. */
  function drawRack(x, y, w, h, mx, my, a) {
    var tint = WALL_TINTS[(((mx * 73856093) ^ (my * 19349663)) >>> 0) % WALL_TINTS.length];
    ctx.fillStyle = shade(tint, a);
    ctx.fillRect(x, y, w, h);

    var runH = wallLike(mx - 1, my) || wallLike(mx + 1, my);
    var runV = wallLike(mx, my - 1) || wallLike(mx, my + 1);
    var lw = Math.max(1, w * 0.045);

    ctx.fillStyle = 'rgba(233,235,238,' + (0.13 * a) + ')';
    if (runH) {                                   // uprights along the run
      ctx.fillRect(x, y + h * 0.30, w, lw);
      ctx.fillRect(x, y + h * 0.70 - lw, w, lw);
    }
    if (runV) {
      ctx.fillRect(x + w * 0.30, y, lw, h);
      ctx.fillRect(x + w * 0.70 - lw, y, lw, h);
    }
    ctx.fillStyle = 'rgba(4,7,11,' + (0.42 * a + 0.10) + ')';
    if (runH && w > 14) ctx.fillRect(x + w * 0.5 - lw * 0.5, y + h * 0.22, lw, h * 0.56);
    if (runV && h > 14) ctx.fillRect(x + w * 0.22, y + h * 0.5 - lw * 0.5, w * 0.56, lw);

    ctx.fillStyle = 'rgba(233,235,238,' + (0.16 * a) + ')';
    ctx.fillRect(x, y, w, 1);
    ctx.fillRect(x, y, 1, h);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x, y + h - 2, w, 2);
    ctx.fillRect(x + w - 2, y, 2, h);
  }

  function drawEgress(x, y, w, h, a) {
    ctx.fillStyle = 'rgb(' + Math.round(40 * a + 8) + ',' +
                             Math.round(28 * a + 8) + ',' +
                             Math.round(10 * a + 11) + ')';
    ctx.fillRect(x, y, w, h);
    var in2 = w * 0.16;
    ctx.fillStyle = 'rgba(255,194,77,' + (0.30 + 0.58 * a) + ')';
    ctx.fillRect(x + in2, y + in2, w - in2 * 2, h - in2 * 2);
  }

  function drawExitGlow() {
    if (S.exitX < 0) return;
    var ex = S.exitX | 0, ey = S.exitY | 0;
    if (!S.seen[ey * S.gw + ex]) return;         // never a solution, only a record
    var cx = sx(S.exitX), cy = sy(S.exitY);
    var r = P * 2.4;
    var lit = S.vis[ey * S.gw + ex] ? 1 : 0.45;
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,176,0,' + (0.30 * lit) + ')');
    g.addColorStop(0.45, 'rgba(255,176,0,' + (0.11 * lit) + ')');
    g.addColorStop(1, 'rgba(255,176,0,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawCaches() {
    for (var i = 0; i < S.caching.length; i++) {
      var c = S.caching[i];
      if (c.got) continue;
      var ci = (c.y | 0) * S.gw + (c.x | 0);
      if (!S.vis[ci]) continue;
      var bob = reduceMotion ? 0 : Math.sin(now * 1.6 + c.x * 3 + c.y * 5) * 0.05;
      drawCacheGlyph(sx(c.x), sy(c.y) + bob * P, P * 0.30, 1);
    }
  }

  /* The drone. Its SHADOW is drawn after the racking, so it falls across the
     shelving — which only something flying above everything can do, and is what
     sells the hover in one fill. */
  function drawDrone() {
    var cx = sx(S.px), cy = sy(S.py);
    var body = P * 0.34;
    var lift = reduceMotion ? 0 : S.bob;

    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(cx + P * 0.20 + S.tiltX * P * 0.10, cy + P * 0.20 + S.tiltY * P * 0.10,
                body * 1.15, body * 1.15, 0, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.translate(cx - S.tiltX * P * 0.06, cy - S.tiltY * P * 0.06 - lift);
    ctx.rotate(S.ang);

    ctx.strokeStyle = 'rgba(233,235,238,0.72)';
    ctx.lineWidth = Math.max(1.5, body * 0.17);
    var arm = body * 0.92;
    var k, ax, ay;
    ctx.beginPath();
    for (k = 0; k < 4; k++) {
      var th = Math.PI / 4 + k * Math.PI / 2;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(th) * arm, Math.sin(th) * arm);
    }
    ctx.stroke();

    /* Rotor discs, each with one fast bright arc — the arc is the only thing on
       screen moving faster than the drone, and that is the read. */
    var spin = reduceMotion ? 0 : now * 22;
    for (k = 0; k < 4; k++) {
      var t2 = Math.PI / 4 + k * Math.PI / 2;
      ax = Math.cos(t2) * arm; ay = Math.sin(t2) * arm;
      ctx.beginPath();
      ctx.arc(ax, ay, body * 0.52, 0, TAU);
      ctx.fillStyle = 'rgba(199,191,169,0.13)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ax, ay, body * 0.52, spin + k * 1.7, spin + k * 1.7 + 1.1);
      ctx.strokeStyle = 'rgba(233,235,238,0.85)';
      ctx.lineWidth = Math.max(1, body * 0.11);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(0, 0, body * 0.46, 0, TAU);
    ctx.fillStyle = 'rgba(255,176,0,0.87)';
    ctx.fill();
    /* A nose mark, so heading is legible even at a standstill. */
    ctx.beginPath();
    ctx.moveTo(body * 0.44, 0);
    ctx.lineTo(-body * 0.12, -body * 0.26);
    ctx.lineTo(-body * 0.12, body * 0.26);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,194,77,0.9)';
    ctx.fill();
    ctx.restore();
  }

  function drawSweep() {
    if (reduceMotion) return;
    /* A trailing head rather than one flat stroke: a bare arc out in unsurveyed
       black reads as a stray line, a tapering one reads as something rotating. */
    var r = SENSOR_R * 0.94 * P;
    var cx = sx(S.px), cy = sy(S.py);
    ctx.save();
    ctx.lineWidth = 2;
    for (var i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, S.sweep - i * 0.16, S.sweep - i * 0.16 + 0.17);
      ctx.strokeStyle = 'rgba(120,195,154,' + (0.20 - i * 0.045) + ')';
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCacheGlyph(cx, cy, size, fog) {
    /* Halo first — it is what catches the eye four aisles away. */
    var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 2.2);
    g.addColorStop(0, 'rgba(' + CACHE_RGB + ',' + (0.20 * fog) + ')');
    g.addColorStop(0.45, 'rgba(' + CACHE_RGB + ',' + (0.07 * fog) + ')');
    g.addColorStop(1, 'rgba(' + CACHE_RGB + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - size * 2.2, cy - size * 2.2, size * 4.4, size * 4.4);

    /* The glyph itself: a record card, ruled. Billboarded by construction —
       it is drawn screen-aligned, so it always faces the viewer. */
    var w = size * 0.86, h = size * 1.12;
    var x = cx - w / 2, y = cy - h / 2;

    ctx.fillStyle = 'rgba(' + CACHE_RGB + ',' + (0.16 * fog) + ')';
    ctx.fillRect(x, y, w, h);

    ctx.lineWidth = Math.max(1, size * 0.07);
    ctx.strokeStyle = 'rgba(' + CACHE_RGB + ',' + (0.9 * fog) + ')';
    ctx.strokeRect(x, y, w, h);

    if (h < 9) return;
    ctx.fillStyle = 'rgba(' + CACHE_RGB + ',' + (0.62 * fog) + ')';
    var rule = Math.max(1, h * 0.055);
    for (var r = 0; r < 3; r++) {
      ctx.fillRect(x + w * 0.18, y + h * (0.28 + r * 0.2), w * 0.64, rule);
    }
  }
  /* ── survey plan (the re-roled minimap) ─────────────────────────────── */

  /* The main view now IS a floorplan, so a second floorplan competing with it
     would be noise. This shows only what the main view CANNOT: the whole
     footprint at once, where the egress is, where remembered caches are — and
     one strokeRect marking the main view's current viewport, which is the
     single line that turns it from a competitor into a companion instrument.
     Cell size is a FLOAT: floored, a 41x41 grid at level 8 quantised to 2px. */
  function drawSurvey() {
    if (!S.map) return;

    var box = Math.min(148, vw * 0.26, vh * 0.30);
    var cell = box / Math.max(S.gw, S.gh);
    var mw = cell * S.gw, mh = cell * S.gh;
    /* BOTTOM-RIGHT, not top-left. The drone spawns at cell (1,1) — the map's
       top-left — and at level 1 the camera is clamped hard against that corner,
       so a panel at 10,10 sits directly on top of the drone for the opening
       seconds of every single run. Measured at 760x527: camX pins to hvx 7.93
       and camY to hvy 5.50, putting the drone up-left of centre and squarely
       under the old placement. The drone can of course reach this corner too,
       but it has to fly there, whereas it always STARTS in the other one. */
    var ox = vw - mw - 10, oy = vh - mh - 10;

    /* The main view's own ground is #04070B, so the old rgba(4,7,11,0.72) panel
       was invisible against it — measured: the instrument did not read as an
       instrument at all. It needs to sit ABOVE the field, not match it. */
    ctx.fillStyle = 'rgba(26,29,34,0.88)';
    ctx.fillRect(ox, oy, mw, mh);

    /* Everything below is clipped to the panel. The viewport rect in particular
       is larger than the whole plan whenever the pane frames more cells than
       the map has — unclipped it drew a stray rectangle across the field. */
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, mw, mh);
    ctx.clip();

    /* Surveyed footprint only — a record of where the drone has been, never a
       solution to where it has not. Racking detail is cut entirely. */
    ctx.fillStyle = 'rgba(199,191,169,0.16)';
    for (var y = 0; y < S.gh; y++) {
      for (var x = 0; x < S.gw; x++) {
        var i = y * S.gw + x;
        if (!S.seen[i] || S.map[i] !== T_OPEN) continue;
        ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.5, cell + 0.5);
      }
    }

    var pip = Math.max(2, cell * 1.6);

    if (S.exitX >= 0 && S.seen[(S.exitY | 0) * S.gw + (S.exitX | 0)]) {
      ctx.fillStyle = 'rgba(255,176,0,0.87)';
      ctx.fillRect(ox + S.exitX * cell - pip / 2, oy + S.exitY * cell - pip / 2, pip, pip);
    }

    ctx.fillStyle = 'rgba(' + CACHE_RGB + ',0.85)';
    for (var k = 0; k < S.caching.length; k++) {
      var c = S.caching[k];
      if (c.got || !S.seen[(c.y | 0) * S.gw + (c.x | 0)]) continue;
      ctx.fillRect(ox + c.x * cell - pip / 2, oy + c.y * cell - pip / 2, pip, pip);
    }

    /* The main view's footprint on the plan. */
    var hvx = (vw / 2) / P, hvy = (vh / 2) / P;
    ctx.strokeStyle = 'rgba(233,235,238,0.30)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + (S.camX - hvx) * cell, oy + (S.camY - hvy) * cell,
                   hvx * 2 * cell, hvy * 2 * cell);

    ctx.beginPath();
    ctx.arc(ox + S.px * cell, oy + S.py * cell, Math.max(2, cell * 0.9), 0, TAU);
    ctx.fillStyle = 'rgba(255,176,0,0.87)';
    ctx.fill();

    ctx.restore();

    ctx.strokeStyle = '#3B3E43';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + 0.5, oy + 0.5, mw - 1, mh - 1);
  }

  function drawBanner() {
    if (S.banner <= 0) return;
    var a = clamp(S.banner / 0.6, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,176,0,0.87)';
    ctx.font = '600 13px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillText(S.bannerText.toUpperCase(), vw / 2, vh * 0.24);
    ctx.fillStyle = 'rgba(148,152,159,0.8)';
    ctx.font = '500 9.5px "IBM Plex Mono", ui-monospace, monospace';
    ctx.fillText('DEEP STORAGE · LOCATE EGRESS', vw / 2, vh * 0.24 + 17);
    ctx.restore();
  }

  /* ── simulation ─────────────────────────────────────────────────────── */

  var keys = Object.create(null);
  var joyOn = false, joyAX = 0, joyAY = 0, joyCX = 0, joyCY = 0;
  var now = 0;              // seconds since boot; drives the idle bobs

  /* T_EXIT is deliberately NOT solid, and must stay that way. Making it solid
     is the obvious tidy-up and it breaks the game: the drone would stop
     0.5 + RADIUS = 0.76 cells from the tile centre while the descent trigger is
     0.62, so the level becomes UNCOMPLETABLE — silently, presenting as "the
     exit doesn't work". The trigger is widened to a tile test and the position
     is clamped to the grid interior instead; see update(). */
  function solid(x, y) { return tileAt(x | 0, y | 0) === T_WALL; }

  /* Sample the four corners of the drone's body; resolving one axis at a time
     against this is what lets it slide along racking instead of sticking. */
  function boxed(x, y) {
    return solid(x - RADIUS, y - RADIUS) || solid(x + RADIUS, y - RADIUS) ||
           solid(x - RADIUS, y + RADIUS) || solid(x + RADIUS, y + RADIUS);
  }

  function update(dt) {
    now += dt;

    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt / 0.5);
    if (S.banner > 0) S.banner = Math.max(0, S.banner - dt);

    /* The sensor sweep and the camera keep running under the title card and the
       lost card, so neither ever presents a frozen instrument. */
    if (!reduceMotion) S.sweep = (S.sweep + dt * (TAU / 2.6)) % TAU;
    easeCamera(dt);

    if (S.phase !== 'play') return;

    /* ── input ── two axes, no basis rotation. Screen X is world X and screen Y
       is world Y, so there is nothing to rotate the input through. */
    var ix = 0, iy = 0;
    if (keys.w) iy -= 1;
    if (keys.s) iy += 1;
    if (keys.a) ix -= 1;
    if (keys.d) ix += 1;

    if (joyOn) {
      var jx = (joyCX - joyAX) / 70, jy = (joyCY - joyAY) / 70;
      if (Math.abs(jx) > 0.11) ix += clamp(jx, -1, 1);
      /* PLUS, not minus. In the first-person build this was `fwd -= jy` because
         drag-up had to mean ADVANCE along the view axis. Overhead, screen Y IS
         world Y: drag down moves down. Carrying the old sign across inverts the
         control on precisely the device this redesign exists for. */
      if (Math.abs(jy) > 0.11) iy += clamp(jy, -1, 1);
    }

    /* Normalise the input magnitude. Unnormalised, W+D gave √2 the acceleration
       of W alone — a latent bug in the first-person build that diagonal flight
       here would make obvious. */
    var im = Math.sqrt(ix * ix + iy * iy);
    if (im > 1) { ix /= im; iy /= im; im = 1; }

    /* ── motion ── */
    S.vx += ix * ACCEL * dt;
    S.vy += iy * ACCEL * dt;

    var decay = Math.exp(-dt * DAMP);
    S.vx *= decay;
    S.vy *= decay;

    var spd = Math.sqrt(S.vx * S.vx + S.vy * S.vy);
    if (spd > MAX_SPD) { S.vx = S.vx / spd * MAX_SPD; S.vy = S.vy / spd * MAX_SPD; spd = MAX_SPD; }

    var nx = S.px + S.vx * dt;
    if (!boxed(nx, S.py)) S.px = nx; else S.vx = 0;
    var ny = S.py + S.vy * dt;
    if (!boxed(S.px, ny)) S.py = ny; else S.vy = 0;

    /* Belt and braces on the resolve: the exit tile is passable, so without
       this a drone that flew into a border exit could leave the grid. Clamping
       to the interior makes out-of-bounds structurally impossible rather than
       relying on every tile around the rim being T_WALL. */
    S.px = clamp(S.px, RADIUS, S.gw - RADIUS);
    S.py = clamp(S.py, RADIUS, S.gh - RADIUS);

    sense();

    /* ── attitude — visual only ── */
    /* S.ang is demoted to a derived value: the heading the airframe is slewed
       toward once it is actually moving. It buys a nosed sprite and the title
       pan for three lines and steers nothing. */
    if (spd > 0.25) {
      var want = Math.atan2(S.vy, S.vx);
      var d = want - S.ang;
      while (d > Math.PI) d -= TAU;
      while (d < -Math.PI) d += TAU;
      S.ang += d * Math.min(1, dt * 7);
    }
    /* Tilt tracks INPUT, not velocity — a quadrotor pitches to brake as well as
       to accelerate, and tracking velocity would lose exactly that. */
    var tk = Math.min(1, dt * 6);
    S.tiltX += (ix - S.tiltX) * tk;
    S.tiltY += (iy - S.tiltY) * tk;

    rotorLevel(spd);
    S.bob = reduceMotion ? 0 : Math.sin(now * 2.4) * (1.5 + spd * 0.22);

    /* ── budget ── */
    S.power -= (DRAIN_BASE + (S.level - 1) * DRAIN_STEP) * dt;
    if (S.power <= 0) { lose(); return; }

    /* ── pickups and egress ── */
    for (var i = 0; i < S.caching.length; i++) {
      var k = S.caching[i];
      if (k.got) continue;
      var kdx = k.x - S.px, kdy = k.y - S.py;
      if (kdx * kdx + kdy * kdy < 0.20) {
        k.got = true;
        S.caches++;
        S.power = Math.min(POWER_MAX, S.power + CACHE_POWER);
        sfxCache();
        syncStage();
      }
    }

    /* The tile test is what makes the egress reachable at all — see solid(). */
    if (S.exitX >= 0) {
      var edx = S.exitX - S.px, edy = S.exitY - S.py;
      if (tileAt(S.px | 0, S.py | 0) === T_EXIT ||
          edx * edx + edy * edy < 0.62 * 0.62) { descend(); return; }
    }

    syncHud();
  }

  /* ── main loop — exactly one RAF, ever ──────────────────────────────── */

  var raf = null;
  var lastT = 0;
  var held = false;         // paused by tab-hide only

  function frame(ts) {
    raf = window.requestAnimationFrame(frame);
    if (!lastT) lastT = ts;
    var dt = (ts - lastT) / 1000;
    lastT = ts;
    if (dt < 0) dt = 0;
    if (dt > DT_CLAMP) dt = DT_CLAMP;
    if (!held) update(dt);
    render();
  }

  function startLoop() {
    if (raf !== null) return;   // never leak a second loop
    lastT = 0;
    raf = window.requestAnimationFrame(frame);
  }
  function stopLoop() {
    if (raf !== null) { window.cancelAnimationFrame(raf); raf = null; }
  }

  function setHeld(v) {
    /* Only a live run can be held; otherwise a tab-hide on the title screen
       would leave `held` set and swallow the next Enter. */
    if (v && S.phase !== 'play') return;
    if (v === held) return;
    held = v;
    lastT = 0;                  // no dt spike on resume
    if (v) {
      openOverlay('Facility Held', 'Attention lost. The drone is holding station.',
                  null, 'Resume', false);
    } else {
      closeOverlay();
    }
  }

  function releaseKeys() {
    for (var k in keys) keys[k] = false;
    joyOn = false;
  }

  /* ── input ──────────────────────────────────────────────────────────── */

  function enter() {
    audioBoot();
    if (held) { setHeld(false); return; }
    if (S.phase === 'play') { closeOverlay(); return; }
    resetRun();
  }

  btnStart.addEventListener('click', enter);

  btnNew.addEventListener('click', function () {
    audioBoot();
    bankBest();
    resetRun();
    btnNew.blur();
  });

  btnMute.addEventListener('click', function () {
    audioBoot();
    setMuted(!muted);
    btnMute.blur();
  });

  function keyName(e) {
    var k = e.key;
    /* One verb now: fly. The arrows are the four world directions rather than
       two of them plus turn, so 'ql'/'er' are gone with the camera axis. */
    if (k === 'ArrowUp'    || k === 'w' || k === 'W') return 'w';
    if (k === 'ArrowDown'  || k === 's' || k === 'S') return 's';
    if (k === 'ArrowLeft'  || k === 'a' || k === 'A') return 'a';
    if (k === 'ArrowRight' || k === 'd' || k === 'D') return 'd';
    return null;
  }

  window.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;

    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
      e.preventDefault();
    }

    var n = keyName(e);
    if (n) { audioBoot(); keys[n] = true; return; }

    if (k === 'm' || k === 'M') { audioBoot(); setMuted(!muted); return; }

    if (k === ' ' || k === 'Enter') {
      /* Let a focused <button> handle its own activation. */
      if (e.target && e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      if (S.phase !== 'play' || held) enter();
    }
  }, { passive: false });

  window.addEventListener('keyup', function (e) {
    var n = keyName(e);
    if (n) keys[n] = false;
    if (e.key === ' ') e.preventDefault();
  }, { passive: false });

  /* One unified pointer path — handling touch* AND mouse* separately makes a
     single tap fire twice, because the browser synthesises a mouse event after
     the touch. The drag behaves as an analogue stick anchored wherever the
     finger lands: 70px throw, 0.11 deadzone, and now both axes map straight
     onto world movement — no turn axis at all. This control was already the
     best in the arcade; the redesign is what finally lets it be honest. */

  var pId = null;

  field.addEventListener('pointerdown', function (e) {
    audioBoot();
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pId = e.pointerId;
    joyOn = true;
    joyAX = joyCX = e.clientX;
    joyAY = joyCY = e.clientY;
    try { field.setPointerCapture(pId); } catch (err) { /* not fatal */ }
  });

  field.addEventListener('pointermove', function (e) {
    if (pId === null || e.pointerId !== pId) return;
    joyCX = e.clientX;
    joyCY = e.clientY;
  });

  function endPointer(e) {
    if (pId === null || e.pointerId !== pId) return;
    try { field.releasePointerCapture(pId); } catch (err) { /* already gone */ }
    pId = null;
    joyOn = false;
  }
  field.addEventListener('pointerup', endPointer);
  field.addEventListener('pointercancel', endPointer);

  /* Belt and braces with CSS touch-action: the page must never scroll or
     rubber-band under a drag across the field. */
  field.addEventListener('touchmove', function (e) {
    e.preventDefault();
  }, { passive: false });

  /* ── lifecycle ──────────────────────────────────────────────────────── */

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) setHeld(true);
  });
  // Deliberately NOT pausing on blur. The game runs in an iframe inside the
  // shell's #arcade-modal, so clicking any parent chrome blurs it while it is
  // still fully visible — pausing there reads as a hang. Held keys are still
  // released, or a key-down survives the focus change as a stuck input.
  window.addEventListener('blur', releaseKeys);

  // pagehide without pageshow leaves the game permanently frozen after a
  // bfcache restore (back-navigation): the loop is cancelled and nothing ever
  // restarts it, silently. startLoop already refuses to double-start, so the
  // initial-load pageshow is harmless.
  window.addEventListener('pagehide', stopLoop);
  window.addEventListener('pageshow', function () {
    lastT = 0;
    layout();
    startLoop();
  });

  var ro = new ResizeObserver(function () { layout(); });
  ro.observe(field);
  window.addEventListener('resize', layout);

  /* ── boot ───────────────────────────────────────────────────────────── */

  setMuted(muted);
  layout();
  buildLevel(1);              // the title card sits over a live corridor
  syncHud();
  /* Must match index.html's #ov-sub — this call overwrites it on boot, so the
     two drifting apart shows the stale one for the first frames. */
  openOverlay('Stacks',
              'Deep storage, seen from above. Fly the survey drone to the egress ' +
              'before its cell runs flat.',
              null, 'Enter', true);
  startLoop();

  /* Test hook: lets a headless driver assert the floorplan and the run state
     directly, rather than inferring them from pixels. */
  window.__vvStacks = {
    state: S, enter: enter, tileAt: tileAt,
    buildLevel: buildLevel, descend: descend, lose: lose,
    stageNow: stageNow, syncStage: syncStage, sense: sense,
    /* Exposed so a driver can assert the tunnelling invariant rather than
       trusting the comment beside MAX_SPD. */
    consts: { MAX_SPD: MAX_SPD, DT_CLAMP: DT_CLAMP, RADIUS: RADIUS, SENSOR_R: SENSOR_R }
  };

})();
