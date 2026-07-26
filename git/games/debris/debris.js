/* ============================================================================
   DEBRIS — orbital debris clearance.  Vega Vault arcade.
   ----------------------------------------------------------------------------
   Clean-room implementation. The shell is a TORUS: every position is taken
   modulo the world box, and every distance is the SHORTEST wrapped delta, never
   the raw difference. Anything within its own radius of an edge is also drawn
   on the opposite side (see atWraps) — an object that vanishes at one edge and
   pops out of the other is the classic tell that a wrap was only half done.

   The simulation lives in a fixed WORLD box whose shorter axis is always
   SHORT_SIDE units, so the craft handles identically at 360x480 and 1200x800:
   the view scales, the physics never do.
   ========================================================================== */

(function () {
  'use strict';

  /* ── constants ──────────────────────────────────────────────────────── */

  var SLUG     = 'debris';
  var BEST_KEY = 'vv.' + SLUG + '.best';
  var MUTE_KEY = 'vv.' + SLUG + '.mute';

  var TAU      = Math.PI * 2;
  var DT_CLAMP = 0.05;          // a backgrounded tab must not teleport the sim

  var SHORT_SIDE = 700;         // world units across the shorter field axis

  var TURN_RATE  = 3.5;         // rad/s
  var THRUST_ACC = 430;         // world units/s^2
  var DAMPING    = 0.62;        // exponential velocity bleed per second
  var SPEED_MAX  = 480;
  var CRAFT_R    = 9.5;
  var CRAFT_N    = 3;
  /* An extra craft every 5,000. Without one a good run ends abruptly on the
     third loss rather than extending, which is the whole reason the genre
     awards them. 5,000 is roughly 100 small chunks — reachable but earned. */
  var EXTRA_EVERY = 5000;

  var SHOT_V     = 560;
  var SHOT_LIFE  = 0.82;
  var SHOT_MAX   = 5;
  var SHOT_COOL  = 0.19;

  var HYPER_COOL   = 0.9;
  var INVULN       = 2.0;       // materialisation immunity, seconds
  var RESPAWN_HOLD = 0.9;       // beat between loss and the next craft
  var RESPAWN_WAIT = 3.0;       // ... but never stall the run longer than this
  var CLEAR_R      = 120;       // clearance a fresh craft needs around it

  /* Size 3 large, 2 medium, 1 small. Index 0 is unused so `size` reads as a
     rank rather than an offset. Value falls with scale as well as size, so a
     small chunk reads as further out on the scope even before you judge it. */
  var SIZE_R     = [0, 14, 26, 46];
  var SIZE_SCORE = [0, 100, 50, 20];
  var SIZE_VMUL  = [0, 1.36, 1.0, 0.72];
  var SIZE_INK   = ['', '#71757C', '#94989F', '#C3C7CD'];
  var CHUNK_V0   = 44;          // world units/s at shell 1

  var SHARD_CAP  = 240;

  /* ── disclosure: the shell IS the ladder ───────────────────────────────
     Every game in the arcade reports the same eight stages, so a player learns
     the progression once. Here the unit is the SHELL — already what this game
     is built around — rather than a second currency invented for the globe.
     Clearing a shell advances at least one stage, and a clean one advances two
     (see CLEAN SWEEP below), so stage and shell number are NOT interchangeable:
     read S.progress, never S.shell, when you want the stage. Regions arrive
     fewest-countries-first (the order lives in
     data/continents.json, derived from the real counts): Antarctica 2, Oceania
     7, South America 13, North America 18, Europe 39, Asia 46, Africa 50, then
     cislunar space as an eighth and final stage.

     Theme: you are clearing debris so contact can happen. A cleared shell is a
     region that can be reached, not a region taken.

     CLEAN SWEEP. Clearing a shell without losing a craft advances TWO stages
     instead of one, so contact arrives in 4-8 shells rather than always 8.
     Without it, skill decided only WHETHER you got there, never how fast: a
     flawless run and a scrappy one that both survived arrived identically.
     This keeps the shell as the unit of progress — bolting a score ladder
     alongside it would light regions on the globe while the sky visibly still
     had debris in it — and the payoff is legible without explanation, because
     a clean sweep lights two continents at once.

     One dial: raise SWEEP_BASE if 4 shells proves too quick in play. */
  var MAX_STAGE  = 8;
  var SWEEP_BASE = 1;   // stages per shell cleared
  var SWEEP_BONUS = 1;  // extra stages for clearing it without a loss

  /* Destroy-events still owed by one chunk of each size: a large breaks into
     two mediums into four smalls, so 1+2+4. Progress through a shell is
     measured in this work rather than in live chunk COUNT, which rises when a
     chunk splits and would run the bar backwards. */
  var CHUNK_WORK = [0, 1, 3, 7];

  var AMBER      = 'rgba(255,176,0,0.87)';
  var AMBER_HI   = 'rgba(255,194,77,0.9)';

  var reduced = false;
  try {
    reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) { /* matchMedia absent — assume full motion */ }

  /* ── tiny helpers ───────────────────────────────────────────────────── */

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function noop() {}

  function store(key, val) {
    try { window.localStorage.setItem(key, val); } catch (e) { /* private mode */ }
  }
  function recall(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  /* Signed angle difference folded into (-PI, PI]. */
  function angDiff(a) {
    a = (a + Math.PI) % TAU;
    if (a < 0) a += TAU;
    return a - Math.PI;
  }

  /* ── DOM ────────────────────────────────────────────────────────────── */

  var field    = document.getElementById('field');
  var cv       = document.getElementById('cv');
  var ctx      = cv.getContext('2d');
  var ov       = document.getElementById('ov');
  var ovTitle  = document.getElementById('ov-title');
  var ovSub    = document.getElementById('ov-sub');
  var ovStat   = document.getElementById('ov-stat');
  var ovLegend = document.getElementById('ov-legend');
  var btnStart = document.getElementById('btn-start');
  var btnMute  = document.getElementById('btn-mute');
  var elScore  = document.getElementById('hud-score');
  var elShell  = document.getElementById('hud-shell');
  var elSector = document.getElementById('hud-sector');
  var elBest   = document.getElementById('hud-best');
  var elLives  = document.getElementById('hud-lives');

  /* ── audio (synthesised; no files) ──────────────────────────────────── */

  var actx = null, master = null, noiseBuf = null, amb = null;
  var thrustGain = null, thrustOn = false;
  var muted = recall(MUTE_KEY) === '1';

  /* The generative bed (../_ambient.js) hangs off `master`, so the mute below
     already governs it. Whole-tone and unresolved on purpose: nothing in this
     preset ever arrives anywhere, which is the right feeling for a decaying
     orbital shell. Gated on the context actually running — starting against a
     suspended one is silence that looks like a bug. */
  function bedTry() {
    if (amb || !actx || !master || !window.VVAmbient) return;
    if (actx.state !== 'running') return;
    amb = window.VVAmbient.create(actx, master, window.VVAmbient.PRESETS.debris);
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
      master.gain.value = 0.15;      // this one gets busy — keep the bus low
      master.connect(actx.destination);
      noiseBuf = makeNoise();
      startThrustBed();
      actx.addEventListener('statechange', bedTry);
      if (actx.state === 'suspended') { actx.resume().catch(noop); }
    } catch (e) { actx = null; }
    bedTry();
  }

  function makeNoise() {
    var n = Math.floor(actx.sampleRate * 1.2);
    var buf = actx.createBuffer(1, n, actx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  /* One filtered noise burst. Everything percussive in this game is this
     function with a different filter — it is what makes a hit and a shot sound
     like the same instrument at different sizes. */
  function burst(type, f0, f1, q, dur, vol) {
    if (muted || !actx || !noiseBuf) return;
    try {
      var t0 = actx.currentTime;
      var s = actx.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = true;
      s.playbackRate.value = rand(0.75, 1.3);
      var f = actx.createBiquadFilter();
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(f0, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
      var g = actx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(f); f.connect(g); g.connect(master);
      s.start(t0);
      s.stop(t0 + dur + 0.03);
    } catch (e) { /* audio is never load-bearing */ }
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
    } catch (e) { /* ignore */ }
  }

  /* The thrust rumble is one permanently-running low-passed noise bed whose
     gain is ramped. Spawning a source per thrust press clicks audibly and
     leaks nodes when the key is feathered. */
  function startThrustBed() {
    try {
      var s = actx.createBufferSource();
      s.buffer = noiseBuf;
      s.loop = true;
      var f = actx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 190;
      f.Q.value = 0.9;
      thrustGain = actx.createGain();
      thrustGain.gain.value = 0;
      s.connect(f); f.connect(thrustGain); thrustGain.connect(master);
      s.start();
    } catch (e) { thrustGain = null; }
  }

  function setThrust(on) {
    if (on === thrustOn) return;
    thrustOn = on;
    if (!actx || !thrustGain) return;
    try {
      thrustGain.gain.setTargetAtTime(
        (on && !muted) ? 0.55 : 0, actx.currentTime, on ? 0.05 : 0.09);
    } catch (e) { /* ignore */ }
  }

  function sfxFire()  { burst('bandpass', 1750, 700, 1.4, 0.09, 0.30); }
  function sfxHyper() { burst('bandpass', 2400, 260, 3.0, 0.22, 0.24); tone('sine', 880, 130, 0.20, 0.16); }

  function sfxBreak(size) {
    var f0  = size === 3 ? 300 : (size === 2 ? 470 : 720);
    var dur = size === 3 ? 0.34 : (size === 2 ? 0.24 : 0.16);
    burst('lowpass', f0, f0 * 0.34, 0.9, dur, 0.45);
  }

  /* Rising and unmistakable — it must not read as another chunk breaking. */
  function sfxExtra() {
    tone('sine',     440, 880, 0.16, 0.30);
    tone('triangle', 660, 1320, 0.20, 0.16, 0.09);
  }

  function sfxLost() {
    tone('square', 208, 208, 0.16, 0.30);
    tone('square', 139, 104, 0.42, 0.26, 0.17);
  }

  function sfxShell() {
    tone('sine', 392, 392, 0.13, 0.24);
    tone('sine', 587, 587, 0.24, 0.22, 0.12);
  }

  function setMuted(v) {
    muted = !!v;
    store(MUTE_KEY, muted ? '1' : '0');
    btnMute.textContent = muted ? 'Unmute' : 'Mute';
    btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btnMute.classList.toggle('is-primary', muted);
    /* One mute governs everything — the bed follows the same control as the
       bursts and the thrust rumble rather than getting a toggle of its own. */
    if (amb) amb.setMuted(muted);
    if (actx && thrustGain) {
      try {
        thrustGain.gain.setTargetAtTime(
          (thrustOn && !muted) ? 0.55 : 0, actx.currentTime, 0.05);
      } catch (e) { /* ignore */ }
    }
  }

  /* ── world / view ───────────────────────────────────────────────────── */

  var W = { w: SHORT_SIDE, h: SHORT_SIDE, px: 0, py: 0, scale: 1 };
  var dpr = 1;
  var laidOut = false;

  function layout() {
    var rect = field.getBoundingClientRect();
    var w = Math.max(80, Math.round(rect.width));
    var h = Math.max(80, Math.round(rect.height));
    dpr = clamp(window.devicePixelRatio || 1, 1, 3);

    cv.style.width  = w + 'px';
    cv.style.height = h + 'px';
    cv.width  = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var prevW = W.w, prevH = W.h;
    if (w >= h) { W.h = SHORT_SIDE; W.w = SHORT_SIDE * (w / h); }
    else        { W.w = SHORT_SIDE; W.h = SHORT_SIDE * (h / w); }
    W.px = w; W.py = h;
    W.scale = w / W.w;

    /* The world box changes shape with the field's aspect. Positions are
       absolute world units, so leaving them alone across a resize strands
       everything outside the new box until it drifts back — chunks the player
       cannot see or shoot, and a shell that never clears. Carry each body's
       FRACTION of the box instead. */
    if (laidOut && (W.w !== prevW || W.h !== prevH)) {
      rescale(W.w / prevW, W.h / prevH);
    }
    laidOut = true;
  }

  function rescale(kx, ky) {
    var lists = [S.chunks, S.shots, S.shards], i, j, o;
    for (i = 0; i < lists.length; i++) {
      for (j = 0; j < lists[i].length; j++) {
        o = lists[i][j];
        o.x *= kx; o.y *= ky;
      }
    }
    ship.x *= kx; ship.y *= ky;
  }

  /* ── toroidal geometry ──────────────────────────────────────────────── */

  function wrapPos(o) {
    o.x -= Math.floor(o.x / W.w) * W.w;
    o.y -= Math.floor(o.y / W.h) * W.h;
  }

  /* Shortest wrapped delta — the only correct way to ask "how far apart" on a
     torus. Raw subtraction makes two objects hugging opposite edges read as a
     full field apart, so shots pass through them and collisions never fire. */
  function dwx(a, b) {
    var d = a - b;
    if (d >  W.w * 0.5) d -= W.w;
    else if (d < -W.w * 0.5) d += W.w;
    return d;
  }
  function dwy(a, b) {
    var d = a - b;
    if (d >  W.h * 0.5) d -= W.h;
    else if (d < -W.h * 0.5) d += W.h;
    return d;
  }
  function wrapDist2(ax, ay, bx, by) {
    var dx = dwx(ax, bx), dy = dwy(ay, by);
    return dx * dx + dy * dy;
  }

  /* Invoke fn at every image of (x, y) that can touch the viewport — the body
     itself plus its mirror across whichever edges it straddles. Up to four
     draws for a chunk sitting in a corner. */
  var XS = [0, 0], YS = [0, 0];
  function atWraps(x, y, r, fn) {
    var nx = 1, ny = 1, i, j;
    XS[0] = x;
    if (x - r < 0) { XS[1] = x + W.w; nx = 2; }
    else if (x + r > W.w) { XS[1] = x - W.w; nx = 2; }
    YS[0] = y;
    if (y - r < 0) { YS[1] = y + W.h; ny = 2; }
    else if (y + r > W.h) { YS[1] = y - W.h; ny = 2; }
    for (i = 0; i < nx; i++) for (j = 0; j < ny; j++) fn(XS[i], YS[j]);
  }

  /* ── state ──────────────────────────────────────────────────────────── */

  var ship = {
    x: 0, y: 0, vx: 0, vy: 0, ang: -Math.PI / 2,
    alive: false, invuln: 0, thrust: false, flare: 0
  };

  var S = {
    phase: 'title',       // title | play | respawn | shell | over
    score: 0,
    best:  parseInt(recall(BEST_KEY), 10) || 0,
    shell: 1,
    shellWork: 0,     // total destroy-events this shell is worth
    progress: 1,      // STAGE progress, which is no longer just the shell number
    lostThisShell: 0, // craft lost since this shell opened — 0 means a clean sweep
    lastSweepClean: false,
    cleared: 0,       // chunks destroyed across the whole run
    stage: 1,
    frac: 0,
    stageName: '',
    craft: CRAFT_N,
    nextExtra: EXTRA_EVERY,
    extraFlash: 0,
    chunks: [],
    shots:  [],
    shards: [],
    respawnT: 0,
    shellT: 0,
    fireT: 0,
    hyperT: 0,
    sweep: 0
  };

  /* ── chunks ─────────────────────────────────────────────────────────── */

  /* Irregular closed polygon, 8-11 vertices at jittered radii, generated per
     chunk so no two returns are alike. */
  function makeChunk(x, y, size) {
    var n = 8 + (Math.random() * 4 | 0);
    var verts = [];
    for (var i = 0; i < n; i++) verts.push(rand(0.68, 1.12));
    return {
      x: x, y: y, vx: 0, vy: 0,
      size: size,
      r: SIZE_R[size],
      verts: verts,
      ang: rand(0, TAU),
      spin: rand(-1.0, 1.0) * (size === 1 ? 1.7 : (size === 2 ? 1.2 : 1))
    };
  }

  function shellSpeed() {
    return CHUNK_V0 * Math.min(1 + (S.shell - 1) * 0.09, 1.85);
  }

  function driftChunk(c, mul) {
    var a = rand(0, TAU);
    var sp = shellSpeed() * SIZE_VMUL[c.size] * rand(0.7, 1.3) * (mul || 1);
    c.vx = Math.cos(a) * sp;
    c.vy = Math.sin(a) * sp;
  }

  function spawnShell() {
    var n = Math.min(3 + S.shell, 10);
    var safe = 190 * 190;
    for (var i = 0; i < n; i++) {
      var x = 0, y = 0, tries = 0;
      do {
        x = Math.random() * W.w;
        y = Math.random() * W.h;
        tries++;
      } while (tries < 40 && wrapDist2(x, y, ship.x, ship.y) < safe);
      var c = makeChunk(x, y, 3);
      driftChunk(c);
      S.chunks.push(c);
    }
    /* Captured at spawn, not recomputed: this is the DENOMINATOR for the whole
       shell, and deriving it from the live list later would shrink as chunks
       are destroyed and pin the fraction near zero forever. */
    S.shellWork = n * CHUNK_WORK[3];
    ringPending = true;
  }

  /* ── progression reporting ──────────────────────────────────────────────
     The continent ladder is loaded once; until it arrives the game is fully
     playable and simply reports the stage without a name. Nothing here is
     load-bearing for the sweep — a failed fetch costs the globe animation, not
     the game. */
  var CONTINENTS = null;     // [{name, count}], fewest countries first

  fetch('../../data/continents.json')
    .then(function (r) { return r.json(); })
    .then(function (doc) {
      CONTINENTS = Object.keys(doc.continents).map(function (k) {
        return { name: doc.continents[k].name, order: doc.continents[k].order };
      }).sort(function (a, b) { return a.order - b.order; });
      syncHud();
    })
    .catch(function () { /* globe animation is optional; the game is not */ });

  function remainingWork() {
    var w = 0;
    for (var i = 0; i < S.chunks.length; i++) w += CHUNK_WORK[S.chunks[i].size];
    return w;
  }

  function stageNow() {
    var stage = Math.min(MAX_STAGE, S.progress);
    var total = S.shellWork || 1;
    var name = '';
    if (stage >= MAX_STAGE) name = 'Cislunar';
    else if (CONTINENTS && CONTINENTS[stage - 1]) name = CONTINENTS[stage - 1].name;
    return { stage: stage, frac: clamp(1 - remainingWork() / total, 0, 1), name: name };
  }

  /* Posting is THROTTLED to real changes. The shell repaints a region's worth of
     polygons per message, so this is driven off the DISCRETE events that move
     progress — a chunk destroyed, a shell opened — and keyed on stage plus the
     run's cleared count so a repeat can never get through. */
  var lastPosted = '';
  var ringPending = false;

  function syncStage() {
    var st = stageNow();
    S.stage = st.stage;
    S.frac = st.frac;
    S.stageName = st.name;

    /* `shell` is in the key as well as `stage` because the two stop moving
       together past shell 8 — the stage clamps there while shells keep coming,
       and without it every later shell's opening post would be swallowed as a
       duplicate and its ring never sent. */
    var key = st.stage + ':' + S.shell + ':' + S.cleared;
    void S.progress;   // stage already encodes it; kept explicit for readers
    if (key === lastPosted) return;
    lastPosted = key;
    syncHud();

    var state = { shell: S.shell, cleared: S.cleared, stage: st.stage };
    /* A new shell adds an orbital ring at its stage; the flag rides the FIRST
       post of that shell only. */
    if (ringPending) {
      state.ring = true;
      if (S.lastSweepClean) state.sweep = true;   // two continents at once
      ringPending = false;
    }
    if (st.stage >= MAX_STAGE) state.cislunar = true;

    /* Fire-and-forget. The game must not care whether anyone is listening — it
       runs standalone at games/debris/index.html with no parent at all. */
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'arcade-progress',
          slug: SLUG,
          stage: st.stage,
          frac: st.frac,
          best: Math.max(S.score, S.best),
          state: state
        }, '*');
      }
    } catch (e) { /* the globe is a bonus, never a dependency */ }
  }

  /* ── shards — a broken chunk flies apart along its own edges ─────────── */

  function pushShard(sh) {
    S.shards.push(sh);
    if (S.shards.length > SHARD_CAP) S.shards.splice(0, S.shards.length - SHARD_CAP);
  }

  function shatterChunk(c) {
    var n = c.verts.length;
    for (var i = 0; i < n; i++) {
      var j = (i + 1) % n;
      var a0 = c.ang + (i / n) * TAU, a1 = c.ang + (j / n) * TAU;
      var ax = Math.cos(a0) * c.r * c.verts[i], ay = Math.sin(a0) * c.r * c.verts[i];
      var bx = Math.cos(a1) * c.r * c.verts[j], by = Math.sin(a1) * c.r * c.verts[j];
      var mx = (ax + bx) / 2, my = (ay + by) / 2;
      var m = Math.sqrt(mx * mx + my * my) || 1;
      var sp = rand(24, 62);
      pushShard({
        x: c.x + mx, y: c.y + my,
        vx: c.vx + (mx / m) * sp, vy: c.vy + (my / m) * sp,
        ax: ax - mx, ay: ay - my, bx: bx - mx, by: by - my,
        ang: 0, spin: rand(-2.6, 2.6),
        t: 0, life: rand(0.5, 0.85),
        ink: SIZE_INK[c.size]
      });
    }
  }

  /* The craft breaks the same way — its own three edges, in amber. */
  var HULL = [[15, 0], [-11, 8.6], [-5.8, 0], [-11, -8.6]];

  function shatterCraft() {
    var ca = Math.cos(ship.ang), sa = Math.sin(ship.ang);
    for (var i = 0; i < HULL.length; i++) {
      var p = HULL[i], q = HULL[(i + 1) % HULL.length];
      var px = p[0] * ca - p[1] * sa, py = p[0] * sa + p[1] * ca;
      var qx = q[0] * ca - q[1] * sa, qy = q[0] * sa + q[1] * ca;
      var mx = (px + qx) / 2, my = (py + qy) / 2;
      var m = Math.sqrt(mx * mx + my * my) || 1;
      var sp = rand(30, 80);
      pushShard({
        x: ship.x + mx, y: ship.y + my,
        vx: ship.vx * 0.4 + (mx / m) * sp, vy: ship.vy * 0.4 + (my / m) * sp,
        ax: px - mx, ay: py - my, bx: qx - mx, by: qy - my,
        ang: 0, spin: rand(-3.4, 3.4),
        t: 0, life: rand(0.7, 1.1),
        ink: AMBER
      });
    }
  }

  /* ── game flow ──────────────────────────────────────────────────────── */

  function closeOverlay() { ov.classList.remove('is-open'); }

  function openOverlay(title, sub, stat, btnLabel, showLegend) {
    ovTitle.textContent = title;
    ovSub.textContent = sub;
    if (stat) { ovStat.textContent = stat; ovStat.classList.remove('db-hidden'); }
    else { ovStat.classList.add('db-hidden'); }
    ovLegend.classList.toggle('db-hidden', !showLegend);
    btnStart.textContent = btnLabel;
    ov.classList.add('is-open');
  }

  var CRAFT_SVG =
    '<svg viewBox="0 0 12 14" width="9" height="11" aria-hidden="true" focusable="false">' +
    '<path d="M6 1 L10.6 12.6 L6 9.7 L1.4 12.6 Z" fill="none" stroke="currentColor" ' +
    'stroke-width="1.2" stroke-linejoin="round"/></svg>';

  /* syncHud runs on every hit, so the craft row is rebuilt only when the count
     actually moves — reflowing four SVGs several times a second is wasted work
     and makes the aria-live region announce itself constantly. */
  var livesShown = -1;

  function syncHud() {
    elScore.textContent = String(S.score);
    elShell.textContent = String(S.shell);
    elBest.textContent  = String(S.best);
    /* Stage 8 names itself; the seven before it read as "3 · SOUTH AMERICA", so
       the ladder position and the region being cleared are both legible. */
    var st = stageNow();
    elSector.textContent = st.stage >= MAX_STAGE
      ? 'Cislunar'
      : (st.name ? st.stage + ' · ' + st.name : String(st.stage));
    elSector.classList.toggle('is-quiet', st.stage < MAX_STAGE);
    if (S.craft === livesShown) return;
    livesShown = S.craft;
    var html = '';
    /* The rack grows past CRAFT_N once extras are earned — a fixed 3 slots
       would silently hide every craft the player was awarded. */
    var slots = Math.max(CRAFT_N, S.craft);
    for (var i = 0; i < slots; i++) {
      html += '<span class="db-craft' + (i < S.craft ? '' : ' is-spent') + '">' + CRAFT_SVG + '</span>';
    }
    elLives.innerHTML = html;
    elLives.setAttribute('aria-label', S.craft + ' craft remaining');
  }

  /* A `while`, not an `if`: a cascade of small chunks can cross two thresholds
     in a single frame, and awarding only one would quietly swallow the second. */
  function awardExtra() {
    while (S.score >= S.nextExtra) {
      S.craft++;
      S.nextExtra += EXTRA_EVERY;
      S.extraFlash = 1;
      livesShown = -1;          // force the HUD to re-render a wider rack
      sfxExtra();
    }
  }

  /* Only ever bank a best from a run that actually started — resetGame is the
     only caller that sets phase 'play', and this is only reached from scoring. */
  function bankBest() {
    if (S.score > S.best) { S.best = S.score; store(BEST_KEY, String(S.best)); }
  }

  function placeCraft(x, y) {
    ship.x = x; ship.y = y;
    ship.vx = 0; ship.vy = 0;
    ship.ang = -Math.PI / 2;
    ship.alive = true;
    ship.invuln = INVULN;
    ship.thrust = false;
  }

  /* A fresh craft must not materialise inside a chunk, or the player loses two
     in a row through no fault of their own. Centre first, then sample. */
  function findClearSpot() {
    var cand = [W.w / 2, W.h / 2], i, k;
    for (k = 0; k < 40; k++) {
      var x = k === 0 ? cand[0] : rand(W.w * 0.1, W.w * 0.9);
      var y = k === 0 ? cand[1] : rand(W.h * 0.1, W.h * 0.9);
      var ok = true;
      for (i = 0; i < S.chunks.length; i++) {
        var c = S.chunks[i];
        var need = CLEAR_R + c.r;
        if (wrapDist2(x, y, c.x, c.y) < need * need) { ok = false; break; }
      }
      if (ok) return { x: x, y: y };
    }
    return null;
  }

  function resetGame() {
    S.phase  = 'play';
    S.score  = 0;
    S.shell  = 1;
    S.shellWork = 0;
    S.cleared = 0;
    S.progress = 1;
    S.lostThisShell = 0;
    S.lastSweepClean = false;
    S.stage = 1;
    S.frac = 0;
    /* Reset the posted-key cache too, or run 2's opening post is identical to
       run 1's and gets swallowed — the globe would stay dark until the first
       chunk broke. */
    lastPosted = '';
    ringPending = false;
    S.craft  = CRAFT_N;
    S.nextExtra = EXTRA_EVERY;
    S.extraFlash = 0;
    livesShown = -1;          // the rack may have grown last run; force a redraw
    S.chunks.length = 0;
    S.shots.length  = 0;
    S.shards.length = 0;
    S.respawnT = 0;
    S.shellT = 0;
    S.fireT = 0;
    S.hyperT = 0;
    placeCraft(W.w / 2, W.h / 2);
    spawnShell();
    syncHud();
    syncStage();
    closeOverlay();
    btnStart.blur();
  }

  function gameOver() {
    S.phase = 'over';
    setThrust(false);
    bankBest();
    syncHud();
    openOverlay('Craft Lost',
                'All craft expended. The shell is still decaying.',
                'Score ' + S.score + ' · Shells ' + (S.shell - 1) + ' · Best ' + S.best,
                'Relaunch', false);
    btnStart.focus();
  }

  function loseCraft() {
    if (!ship.alive) return;
    ship.alive = false;
    ship.thrust = false;
    setThrust(false);
    shatterCraft();
    sfxLost();
    S.craft--;
    S.lostThisShell++;
    syncHud();
    if (S.craft <= 0) gameOver();
    else { S.phase = 'respawn'; S.respawnT = 0; }
  }

  /* ── actions ────────────────────────────────────────────────────────── */

  function fire() {
    if (!ship.alive || S.fireT > 0 || S.shots.length >= SHOT_MAX) return;
    S.fireT = SHOT_COOL;
    var ca = Math.cos(ship.ang), sa = Math.sin(ship.ang);
    S.shots.push({
      x: ship.x + ca * 15, y: ship.y + sa * 15,
      vx: ca * SHOT_V + ship.vx * 0.45,
      vy: sa * SHOT_V + ship.vy * 0.45,
      t: 0
    });
    sfxFire();
  }

  /* Unchecked jump — materialising inside a chunk is the risk you take, and it
     is stated in the legend. */
  function hyperspace() {
    if (!ship.alive || S.hyperT > 0) return;
    S.hyperT = HYPER_COOL;
    shatterCraft();
    ship.x = rand(0, W.w);
    ship.y = rand(0, W.h);
    ship.vx = 0; ship.vy = 0;
    sfxHyper();
  }

  function splitChunk(idx) {
    var c = S.chunks[idx];
    S.chunks.splice(idx, 1);
    shatterChunk(c);
    sfxBreak(c.size);
    S.score += SIZE_SCORE[c.size];
    S.cleared++;
    awardExtra();
    bankBest();
    syncHud();

    if (c.size <= 1) { syncStage(); return; }
    var base = Math.atan2(c.vy, c.vx);
    var sp = Math.sqrt(c.vx * c.vx + c.vy * c.vy) * 1.2;
    for (var k = 0; k < 2; k++) {
      var a = base + (k ? 0.62 : -0.62) + rand(-0.22, 0.22);
      var speed = sp + rand(8, 22);
      var child = makeChunk(c.x + Math.cos(a) * c.r * 0.35,
                            c.y + Math.sin(a) * c.r * 0.35, c.size - 1);
      child.vx = Math.cos(a) * speed;
      child.vy = Math.sin(a) * speed;
      wrapPos(child);
      S.chunks.push(child);
    }
    /* Only once the children exist. Posting between the parent's removal and
       their arrival reports a shell briefly emptier than it is, and the globe
       would light a region that then un-lights. */
    syncStage();
  }

  /* ── input state ────────────────────────────────────────────────────── */

  var keys = Object.create(null);
  var hyperLatch = false;

  /* One unified pointer path. Handling touch* AND mouse* separately makes a
     single tap fire twice, because the browser synthesises a mouse event after
     the touch. Holding steers and thrusts; a quick tap fires; a second pointer
     arriving mid-hold is the two-finger jump. */
  var ptr = { id: null, x: 0, y: 0, t: 0, moved: false, extra: false };

  function pointerActive() { return ptr.id !== null; }

  /* ── simulation ─────────────────────────────────────────────────────── */

  function stepShip(dt) {
    var turn = 0;
    if (keys.left)  turn -= 1;
    if (keys.right) turn += 1;

    var wantThrust = !!keys.up;

    /* A held pointer overrides the keyboard: the craft servos toward the touch
       point and burns once it is roughly aligned. Aiming only while a pointer
       is DOWN keeps one predictable rule for mouse and touch alike. */
    if (pointerActive() && !ptr.extra) {
      var tx = dwx(ptr.x, ship.x), ty = dwy(ptr.y, ship.y);
      if (tx * tx + ty * ty > 4) {
        var d = angDiff(Math.atan2(ty, tx) - ship.ang);
        var step = TURN_RATE * dt;
        ship.ang += clamp(d, -step, step);
        turn = 0;
        if (Math.abs(d) < 0.55 && (ptr.moved || performance.now() - ptr.t > 160)) {
          wantThrust = true;
        }
      }
    }

    ship.ang += turn * TURN_RATE * dt;
    if (ship.ang > Math.PI || ship.ang < -Math.PI) ship.ang = angDiff(ship.ang);

    ship.thrust = wantThrust;
    if (wantThrust) {
      ship.vx += Math.cos(ship.ang) * THRUST_ACC * dt;
      ship.vy += Math.sin(ship.ang) * THRUST_ACC * dt;
    }

    /* Slight damping: pure Newtonian drift is authentic and unflyable. */
    var k = Math.exp(-DAMPING * dt);
    ship.vx *= k; ship.vy *= k;

    var sp = Math.sqrt(ship.vx * ship.vx + ship.vy * ship.vy);
    if (sp > SPEED_MAX) { ship.vx *= SPEED_MAX / sp; ship.vy *= SPEED_MAX / sp; }

    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    wrapPos(ship);

    ship.flare = reduced ? 0.7 : rand(0.45, 1);
    if (ship.invuln > 0) ship.invuln = Math.max(0, ship.invuln - dt);
  }

  function update(dt) {
    S.sweep = (S.sweep + dt * (TAU / 7)) % TAU;
    if (S.extraFlash > 0) S.extraFlash = Math.max(0, S.extraFlash - dt * 0.55);

    if (S.fireT  > 0) S.fireT  = Math.max(0, S.fireT  - dt);
    if (S.hyperT > 0) S.hyperT = Math.max(0, S.hyperT - dt);

    var i, j, c;

    /* Shards outlive the run — they are how a failure reads. */
    for (i = S.shards.length - 1; i >= 0; i--) {
      var sh = S.shards[i];
      sh.t += dt;
      if (sh.t >= sh.life) { S.shards.splice(i, 1); continue; }
      sh.x += sh.vx * dt; sh.y += sh.vy * dt;
      sh.ang += sh.spin * dt;
      var kd = Math.exp(-1.1 * dt);
      sh.vx *= kd; sh.vy *= kd;
      wrapPos(sh);
    }

    if (S.phase === 'title' || S.phase === 'over') { setThrust(false); return; }

    if (ship.alive) {
      stepShip(dt);
      if (keys.fire) fire();
      setThrust(ship.thrust);
    } else {
      setThrust(false);
    }

    for (i = 0; i < S.chunks.length; i++) {
      c = S.chunks[i];
      c.x += c.vx * dt; c.y += c.vy * dt;
      c.ang += c.spin * dt;
      wrapPos(c);
    }

    for (i = S.shots.length - 1; i >= 0; i--) {
      var s = S.shots[i];
      s.t += dt;
      if (s.t >= SHOT_LIFE) { S.shots.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      wrapPos(s);
    }

    /* Shots vs chunks. Walk shots outermost so a split can safely mutate the
       chunk list underneath. */
    for (i = S.shots.length - 1; i >= 0; i--) {
      var sc = S.shots[i];
      for (j = 0; j < S.chunks.length; j++) {
        c = S.chunks[j];
        var hit = c.r * 0.92;
        if (wrapDist2(sc.x, sc.y, c.x, c.y) < hit * hit) {
          S.shots.splice(i, 1);
          splitChunk(j);
          break;
        }
      }
    }

    if (ship.alive && ship.invuln <= 0) {
      for (j = 0; j < S.chunks.length; j++) {
        c = S.chunks[j];
        var need = c.r * 0.86 + CRAFT_R;
        if (wrapDist2(ship.x, ship.y, c.x, c.y) < need * need) {
          loseCraft();
          break;
        }
      }
    }

    if (S.phase === 'respawn') {
      S.respawnT += dt;
      if (S.respawnT >= RESPAWN_HOLD) {
        var spot = findClearSpot();
        if (spot) { placeCraft(spot.x, spot.y); S.phase = 'play'; }
        else if (S.respawnT >= RESPAWN_WAIT) {
          placeCraft(W.w / 2, W.h / 2);
          S.phase = 'play';
        }
      }
    }

    if (S.phase === 'play' && !S.chunks.length) {
      S.phase = 'shell';
      S.shellT = 0;
      sfxShell();
    }

    if (S.phase === 'shell') {
      S.shellT += dt;
      if (S.shellT >= 1.5) {
        /* Judge the sweep BEFORE the counter is reset by spawnShell(). */
        S.lastSweepClean = S.lostThisShell === 0;
        S.progress += SWEEP_BASE + (S.lastSweepClean ? SWEEP_BONUS : 0);
        S.lostThisShell = 0;
        S.shell++;
        syncHud();
        spawnShell();
        syncStage();
        S.phase = 'play';
      }
    }
  }

  /* ── render ─────────────────────────────────────────────────────────── */

  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W.px, W.py);

    /* World transform. Hairlines are authored in world units and divided back
       out, so a stroke is 1 CSS px at every field size. */
    ctx.scale(W.scale, W.scale);
    var hair = 1 / W.scale;
    ctx.lineWidth = hair;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    drawGraticule(hair);
    if (!reduced) drawSweep(hair);

    var i;
    for (i = 0; i < S.chunks.length; i++) drawChunk(S.chunks[i], hair);
    for (i = 0; i < S.shards.length; i++) drawShard(S.shards[i], hair);
    for (i = 0; i < S.shots.length; i++)  drawShot(S.shots[i], hair);
    if (ship.alive) drawCraft(hair);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBanner();
  }

  /* Faint raster. On a wrapping field there is no frame to read motion
     against — the graticule is what makes drift and the wrap legible.
     The cell size is snapped to an integer division of each axis so the raster
     tiles seamlessly across the wrap; a fixed cell leaves a ragged half-cell at
     the seam, which is exactly where the eye is checking that the wrap is
     honest. */
  function drawGraticule(hair) {
    var nx = Math.max(2, Math.round(W.w / (SHORT_SIDE / 4)));
    var ny = Math.max(2, Math.round(W.h / (SHORT_SIDE / 4)));
    var cx = W.w / nx, cy = W.h / ny;
    ctx.strokeStyle = 'rgba(150,172,196,0.035)';
    ctx.lineWidth = hair;
    ctx.beginPath();
    for (var i = 1; i < nx; i++) { ctx.moveTo(i * cx, 0); ctx.lineTo(i * cx, W.h); }
    for (var j = 1; j < ny; j++) { ctx.moveTo(0, j * cy); ctx.lineTo(W.w, j * cy); }
    ctx.stroke();
  }

  /* Phosphor decay behind the sweep line. A single flat wedge has a hard
     trailing edge that reads as a rendering artifact rather than as afterglow,
     so the trail is banded and each band is faded off; the bands overlap by a
     hair to keep antialiasing from leaving seams between them. */
  var SWEEP_BANDS = 9;
  var SWEEP_SPAN  = 0.62;

  function drawSweep(hair) {
    var cx = W.w / 2, cy = W.h / 2;
    var R = Math.sqrt(cx * cx + cy * cy);
    var a = S.sweep;

    for (var i = 0; i < SWEEP_BANDS; i++) {
      var f = 1 - i / SWEEP_BANDS;
      var t0 = a - SWEEP_SPAN * (i + 1) / SWEEP_BANDS;
      var t1 = a - SWEEP_SPAN * i / SWEEP_BANDS + 0.006;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, t0, t1);
      ctx.closePath();
      ctx.fillStyle = 'rgba(150,172,196,' + (0.016 * f * f).toFixed(4) + ')';
      ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    ctx.strokeStyle = 'rgba(150,172,196,0.065)';
    ctx.lineWidth = hair;
    ctx.stroke();
  }

  function drawChunk(c, hair) {
    ctx.strokeStyle = SIZE_INK[c.size];
    ctx.lineWidth = hair;
    var n = c.verts.length;
    atWraps(c.x, c.y, c.r * 1.15, function (x, y) {
      ctx.beginPath();
      for (var i = 0; i < n; i++) {
        var a = c.ang + (i / n) * TAU;
        var rr = c.r * c.verts[i];
        var px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    });
  }

  function drawShard(sh, hair) {
    var f = 1 - sh.t / sh.life;
    var ca = Math.cos(sh.ang), sa = Math.sin(sh.ang);
    var ax = sh.ax * ca - sh.ay * sa, ay = sh.ax * sa + sh.ay * ca;
    var bx = sh.bx * ca - sh.by * sa, by = sh.bx * sa + sh.by * ca;
    var span = Math.max(Math.abs(ax), Math.abs(ay), Math.abs(bx), Math.abs(by));
    ctx.globalAlpha = f * f;
    ctx.strokeStyle = sh.ink;
    ctx.lineWidth = hair;
    atWraps(sh.x, sh.y, span, function (x, y) {
      ctx.beginPath();
      ctx.moveTo(x + ax, y + ay);
      ctx.lineTo(x + bx, y + by);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }

  function drawShot(s, hair) {
    var f = 1 - s.t / SHOT_LIFE;
    var tx = s.vx * 0.018, ty = s.vy * 0.018;
    /* The wrap radius has to cover the TRAIL, not just the head. A shot whose
       head sits inside the seam but whose trail crosses it would otherwise be
       drawn once only, and the trail would be sheared off at the edge instead
       of continuing on the far side. The trail is |v|*0.018 world units, which
       at full shot speed is well over twice the head's own radius. */
    var reach = Math.max(6, Math.sqrt(tx * tx + ty * ty) + 2);
    atWraps(s.x, s.y, reach, function (x, y) {
      /* lineWidth is re-set per image, not once outside: the second wrap image
         would otherwise inherit the fat point width set by the first. */
      ctx.lineWidth = hair;
      ctx.strokeStyle = 'rgba(255,176,0,' + (0.30 * f).toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(x - tx, y - ty);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.strokeStyle = AMBER_HI;
      ctx.beginPath();
      ctx.moveTo(x - hair * 0.8, y);
      ctx.lineTo(x + hair * 0.8, y);
      ctx.lineWidth = hair * 2.2;
      ctx.stroke();
    });
    ctx.lineWidth = hair;
  }

  function drawCraft(hair) {
    /* Materialisation blink. Amber is a verb: the craft is only fully lit when
       it is fully live. */
    var a = 1;
    if (ship.invuln > 0) a = (Math.sin(ship.invuln * 22) > 0) ? 0.9 : 0.26;
    var ca = Math.cos(ship.ang), sa = Math.sin(ship.ang);
    var flare = ship.flare;

    ctx.globalAlpha = a;
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = hair;

    /* 30, not the hull's own 15: the exhaust streams 7.5 + up to 21 units aft
       of centre, so a craft close enough to a seam for its flame to cross it
       must still be drawn on both sides — otherwise the burn is cut off at the
       edge, which is exactly where the eye is checking the wrap is honest. */
    atWraps(ship.x, ship.y, 30, function (x, y) {
      ctx.beginPath();
      for (var i = 0; i < HULL.length; i++) {
        var p = HULL[i];
        var px = x + p[0] * ca - p[1] * sa;
        var py = y + p[0] * sa + p[1] * ca;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();

      /* Exhaust — one short line, re-flickered every frame. The flicker is
         what makes the burn read as live rather than as a fixed decoration. */
      if (ship.thrust) {
        var len = 8 + flare * 13;
        var bx = x - 7.5 * ca, by = y - 7.5 * sa;
        ctx.strokeStyle = 'rgba(255,194,77,' + (0.35 + flare * 0.5).toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - ca * len, by - sa * len);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,176,0,' + (0.18 + flare * 0.22).toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(x - 9.4 * ca - 4 * sa, y - 9.4 * sa + 4 * ca);
        ctx.lineTo(bx - ca * len * 0.55, by - sa * len * 0.55);
        ctx.moveTo(x - 9.4 * ca + 4 * sa, y - 9.4 * sa - 4 * ca);
        ctx.lineTo(bx - ca * len * 0.55, by - sa * len * 0.55);
        ctx.stroke();
        ctx.strokeStyle = AMBER;
      }
    });
    ctx.globalAlpha = 1;
  }

  /* Field-centre callouts, drawn in CSS px so the type never scales oddly. */
  function drawBanner() {
    var text = null, alpha = 0.85, y = 0.5;
    if (S.phase === 'shell') text = 'Shell ' + (S.shell + 1) + ' Inbound';
    else if (S.phase === 'respawn' && S.craft > 0) text = 'Materialising';
    /* An award announces itself over whatever else is on screen — it is the one
       piece of good news this game ever gives and must not be missed while the
       player is watching a chunk break. Sits above centre so it cannot collide
       with a concurrent shell or respawn banner. */
    if (S.extraFlash > 0) {
      text = 'Craft Awarded';
      alpha = 0.35 + 0.55 * S.extraFlash;
      y = 0.38;
    }
    if (!text) return;

    ctx.font = '600 11px "IBM Plex Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(185,133,42,' + alpha.toFixed(3) + ')';
    var s = text.toUpperCase().split('').join(' ');
    ctx.fillText(s, W.px / 2, W.py * y);
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  }

  /* ── main loop — exactly one RAF, ever ──────────────────────────────── */

  var raf = null;
  var lastT = 0;
  var held = false;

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

  function inRun() {
    return S.phase === 'play' || S.phase === 'respawn' || S.phase === 'shell';
  }

  function setHeld(v) {
    /* Only a live run can be held. Otherwise a stray hide on the title screen
       would leave `held` set and swallow the next Begin Sweep. */
    if (v && !inRun()) return;
    if (v === held) return;
    held = v;
    lastT = 0;   // no dt spike on resume
    if (v) {
      releaseKeys();
      setThrust(false);
      openOverlay('Sweep Held', 'Tracking suspended. The shell is stationary.',
                  null, 'Resume', false);
    } else {
      closeOverlay();
    }
  }

  function releaseKeys() {
    keys.left = keys.right = keys.up = keys.fire = false;
    hyperLatch = false;
    ptr.id = null;
    ptr.extra = false;
    setThrust(false);
  }

  /* ── input ──────────────────────────────────────────────────────────── */

  function engage() {
    audioBoot();
    if (held) { setHeld(false); return; }
    if (inRun()) { closeOverlay(); return; }
    resetGame();
  }

  btnStart.addEventListener('click', engage);

  btnMute.addEventListener('click', function () {
    audioBoot();
    setMuted(!muted);
    btnMute.blur();
  });

  window.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;

    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
      e.preventDefault();
    }

    if (k === 'ArrowLeft'  || k === 'a' || k === 'A') { audioBoot(); keys.left = true; return; }
    if (k === 'ArrowRight' || k === 'd' || k === 'D') { audioBoot(); keys.right = true; return; }
    if (k === 'ArrowUp'    || k === 'w' || k === 'W') { audioBoot(); keys.up = true; return; }

    if (k === 'Shift' || k === 'h' || k === 'H') {
      audioBoot();
      if (!hyperLatch && inRun() && !held) { hyperLatch = true; hyperspace(); }
      return;
    }

    if (k === 'm' || k === 'M') { audioBoot(); setMuted(!muted); return; }

    if (k === 'p' || k === 'P') {
      if (inRun()) setHeld(!held);
      return;
    }

    if (k === ' ' || k === 'Enter') {
      /* Let a focused <button> handle its own activation. */
      if (e.target && e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      if (!inRun() || held) { engage(); return; }
      /* Fire on the EDGE, not by sampling keys.fire in update(). A tap whose
         keydown and keyup both land between two frames never has its flag
         observed, and the shot is silently dropped — the flag alone still
         drives autofire while the key is held. */
      if (k === ' ') { audioBoot(); keys.fire = true; fire(); }
    }
  }, { passive: false });

  window.addEventListener('keyup', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft'  || k === 'a' || k === 'A') keys.left = false;
    if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
    if (k === 'ArrowUp'    || k === 'w' || k === 'W') keys.up = false;
    if (k === 'Shift' || k === 'h' || k === 'H') hyperLatch = false;
    if (k === ' ') { keys.fire = false; e.preventDefault(); }
  }, { passive: false });

  function toWorld(clientX, clientY) {
    var r = field.getBoundingClientRect();
    ptr.x = (clientX - r.left) / W.scale;
    ptr.y = (clientY - r.top) / W.scale;
  }

  field.addEventListener('pointerdown', function (e) {
    audioBoot();
    if (!inRun() || held) return;

    /* A second pointer arriving mid-hold is the jump gesture. `extra` also
       suspends steering, so the jump does not come with a lurch. */
    if (ptr.id !== null && e.pointerId !== ptr.id) {
      ptr.extra = true;
      hyperspace();
      return;
    }

    if (e.pointerType === 'mouse' && e.button === 1) { hyperspace(); return; }
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    ptr.id = e.pointerId;
    ptr.t = performance.now();
    ptr.moved = false;
    ptr.extra = false;
    toWorld(e.clientX, e.clientY);
    if (field.setPointerCapture) { try { field.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
  });

  field.addEventListener('pointermove', function (e) {
    if (ptr.id === null || e.pointerId !== ptr.id) return;
    var r = field.getBoundingClientRect();
    var nx = (e.clientX - r.left) / W.scale, ny = (e.clientY - r.top) / W.scale;
    if (Math.abs(nx - ptr.x) > 4 || Math.abs(ny - ptr.y) > 4) ptr.moved = true;
    ptr.x = nx; ptr.y = ny;
  });

  function endPointer(e) {
    if (ptr.id === null || e.pointerId !== ptr.id) return;
    var quick = performance.now() - ptr.t < 240;
    var wasExtra = ptr.extra;
    ptr.id = null;
    ptr.extra = false;
    if (!inRun() || held) return;
    if (quick && !ptr.moved && !wasExtra) fire();
  }

  field.addEventListener('pointerup', endPointer);
  field.addEventListener('pointercancel', function () { ptr.id = null; ptr.extra = false; });

  /* Belt and braces with CSS touch-action: the page must never scroll or
     rubber-band under a drag across the scope. */
  field.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });

  /* ── lifecycle ──────────────────────────────────────────────────────── */

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) setHeld(true);
  });

  // Deliberately NOT pausing on blur. The game runs in an iframe inside the
  // shell's arcade modal, so clicking any parent chrome blurs it while it is
  // still fully visible — pausing there reads as a hang. Held keys are released
  // instead, so nothing is stuck down when focus comes back.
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
  ship.x = W.w / 2;
  ship.y = W.h / 2;
  syncHud();
  openOverlay('Debris',
              'Orbital debris clearance. Break it down until the shell is clear.',
              null, 'Begin Sweep', true);
  startLoop();

  /* Test hook: lets a headless driver assert wrap arithmetic and board state
     directly, rather than inferring them from pixels. */
  window.__vvDebris = {
    state: S, world: W, ship: ship,
    engage: engage, fire: fire, hyperspace: hyperspace,
    dwx: dwx, dwy: dwy, findClearSpot: findClearSpot,
    stageNow: stageNow, syncStage: syncStage, spawnShell: spawnShell,
    splitChunk: splitChunk, makeChunk: makeChunk, awardExtra: awardExtra
  };

})();
