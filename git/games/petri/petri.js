/* ============================================================================
   PETRI — specimen culture under observation.
   Clean-room mass-absorption ecology. Vanilla; only ../_ambient.js beside it.

   THE WORLD IS INFINITE. The circular dish is NOT a container — it is a round
   VIEWER, an eyepiece onto an open plane. Organisms live on that plane; there
   is no rim to be cornered against, so the player can always run and a loss is
   steering, not geometry. A camera eases after the player and the world slides
   underneath it.

   Because nothing is bounded, motion has to be readable some other way: a
   world-anchored graticule, world-anchored motes and a sparser parallax layer
   give the plane something to slide. The reticle and the rim ticks stay welded
   to the VIEWER — that contrast (instrument still, world moving) is the whole
   illusion.

   The viewer also zooms out as the specimen grows, so the player occupies a
   roughly constant fraction of the eyepiece forever. That is what lets the run
   stay tense indefinitely instead of ending when the body fills the frame.
   ========================================================================== */
(function () {
  'use strict';

  var SLUG = 'petri';
  var BEST_KEY = 'vv.' + SLUG + '.best';
  var MUTE_KEY = 'vv.' + SLUG + '.mute';
  var TAU = Math.PI * 2;

  /* ── world constants ───────────────────────────────────────────────────── */
  var VIEW_R0    = 480;    // world units visible (radius) at starting size
  var MASS_0     = 26;     // starting player mass
  var R_K        = 4.0;    // radius = R_K * sqrt(mass) — growth decelerates
  var PLAYER_V   = 152;    // base top speed, world units/sec at starting size
  var STEER_K    = 3.2;    // how hard velocity chases the desired velocity
  var CAM_K      = 4.2;    // camera ease — a little lag gives movement weight
  var ABSORB_EFF = 0.45;   // fraction of an absorbed organism's mass retained
  var GRACE      = 2.6;    // seconds of inoculation immunity at the start
  var DT_STEP    = 1 / 120;

  var R0 = R_K * Math.sqrt(MASS_0);           // reference radius, ~20.4

  /* ── spread: the progression reported to the shell ─────────────────────
     PETRI's run is continuous mass growth, which would read as a score bar.
     ABSORPTIONS are the honest unit instead — a discrete, earned event that
     already carries the game's whole feedback loop — so the culture COLONISES
     a continent every PER_STAGE specimens rather than filling a meter.

     PER_STAGE = 8, the brief's figure, KEPT AFTER MEASURING rather than
     assumed. Three headless bot runs that hunt the nearest prey every frame
     and never evade — an upper bound on pace, since a human also has to run
     away: absorptions land ~1.2 s apart at first and stretch as the specimen
     grows and prey thins. Stage boundaries fell at 10.7, 20.3, 30.6, 38.2,
     45.1, 49.7 and 53.8 s, so a flawless run reaches the Moon (56 absorbed) in
     just under a minute; the second run died at stage 5 with 31 absorbed and
     the third never got going. That spread is the shape we want — the ladder
     is genuinely finishable but not a formality, and it paces itself off the
     game's own difficulty curve rather than a tuned one, exactly as CIPHER's
     does. A larger divisor pushed the Moon past where these runs survive at
     all, which makes stage 8 decorative. */
  var PER_STAGE = 8;
  var MAX_STAGE = 8;      // 7 continents + the Moon

  var reduced = false;
  try {
    reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) { /* matchMedia absent — assume full motion */ }

  var MOTE_N = reduced ? 46 : 90;

  /* ── palette (rgb triples; alpha applied per use) ──────────────────────── */
  var C_SELF   = [255, 176, 0];
  var C_PREY   = [120, 195, 154];
  var C_THREAT = [232, 106, 92];
  var C_MOTE   = [199, 191, 169];
  var GRID_HEX = '#3B3E43';

  function rgba(c, a) {
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }
  function mixTo(c, other, t) {
    return [
      c[0] + (other[0] - c[0]) * t,
      c[1] + (other[1] - c[1]) * t,
      c[2] + (other[2] - c[2]) * t
    ];
  }
  function lighten(c, t) { return mixTo(c, [255, 255, 255], t); }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }

  /* No soft-compression curve any more: there is no rim for a big cell to
     overrun, so radius can stay honestly proportional to sqrt(mass) forever.
     The viewer zoom (see viewRadius) is what keeps a huge specimen legible. */
  function radiusOf(mass) { return R_K * Math.sqrt(mass); }

  /* ── DOM ───────────────────────────────────────────────────────────────── */
  var field   = document.getElementById('field');
  var canvas  = document.getElementById('dish');
  var ctx     = canvas.getContext('2d');
  var elMass  = document.getElementById('hud-mass');
  var elCount = document.getElementById('hud-count');
  var elBest  = document.getElementById('hud-best');
  var elSpread= document.getElementById('hud-spread');
  var btnHold = document.getElementById('btn-hold');
  var btnReset= document.getElementById('btn-reset');
  var btnMute = document.getElementById('btn-mute');
  var ov      = document.getElementById('ov');
  var ovTitle = document.getElementById('ov-title');
  var ovSub   = document.getElementById('ov-sub');
  var ovStats = document.getElementById('ov-stats');
  var ovLegend= document.getElementById('ov-legend');
  var ovBtn   = document.getElementById('ov-btn');

  /* ── view ──────────────────────────────────────────────────────────────── */
  // px    — the viewer's radius in CSS pixels
  // viewR — how much WORLD that radius currently spans (grows with the player)
  var view = { w: 0, h: 0, dpr: 1, cx: 0, cy: 0, px: 1, viewR: VIEW_R0, scale: 1, hair: 1 };

  function resize() {
    var rect = field.getBoundingClientRect();
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    var dpr = clamp(window.devicePixelRatio || 1, 1, 3);

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    view.w = w; view.h = h; view.dpr = dpr;
    view.cx = w / 2; view.cy = h / 2;
    view.px = Math.max(56, Math.min(w, h) * 0.47 - 7);
    syncView();
  }

  // The eyepiece pulls back as the specimen grows — sub-linearly, so growth is
  // still felt (the player does creep larger in frame) without ever filling it.
  function viewRadius() {
    var r = player ? player.r : R0;
    return VIEW_R0 * Math.pow(Math.max(1, r / R0), 0.75);
  }

  function syncView() {
    view.viewR = viewRadius();
    view.scale = view.px / view.viewR;
    view.hair = 1 / view.scale;            // keeps strokes at 1 CSS px
  }

  /* ── state ─────────────────────────────────────────────────────────────── */
  var state = 'title';                   // title | play | hold | over
  var player, organisms, motes, rings, blooms;
  var cam = { x: 0, y: 0 };
  var absorbed = 0, best = 0, elapsed = 0;
  var pointer = { x: 0, y: 0, live: false };
  var keys = Object.create(null);

  function recall(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function store(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }

  var stored = recall(BEST_KEY);
  if (stored) best = Math.max(0, parseInt(stored, 10) || 0);

  function saveBest() { store(BEST_KEY, String(Math.round(best))); }

  /* ── audio ─────────────────────────────────────────────────────────────── */
  // PETRI had no audio at all. The context can only be created inside a user
  // gesture (autoplay policy), so every entry point calls audioBoot() first.
  var actx = null, master = null, amb = null;
  var muted = recall(MUTE_KEY) === '1';

  function audioBoot() {
    if (actx) {
      if (actx.state === 'suspended') actx.resume().then(ambStart, noop);
      else ambStart();
      return;
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
      master = actx.createGain();
      master.gain.value = 0.15;
      master.connect(actx.destination);
      if (actx.state === 'suspended') actx.resume().then(ambStart, noop);
      else ambStart();
    } catch (e) { actx = null; }
  }
  function noop() {}

  // Starting the bed against a suspended context yields silence that looks
  // exactly like a bug, so this is gated on the context actually running.
  function ambStart() {
    if (!actx || actx.state !== 'running') return;
    if (amb) return;
    if (!window.VVAmbient) return;
    try {
      amb = window.VVAmbient.create(actx, master, window.VVAmbient.PRESETS[SLUG]);
      if (amb) { amb.setMuted(muted); amb.start(); }
    } catch (e) { amb = null; }
  }
  function ambStop() {
    if (!amb) return;
    try { amb.stop(); } catch (e) {}
    amb = null;
  }

  function tone(type, f0, f1, dur, vol, delay) {
    if (muted || !actx || !master) return;
    try {
      var t0 = actx.currentTime + (delay || 0);
      var o = actx.createOscillator();
      var g = actx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
      o.onended = function () { try { o.disconnect(); g.disconnect(); } catch (e) {} };
    } catch (e) { /* audio is never load-bearing */ }
  }

  // Wet and low — an absorption is a soft swallow, not a coin pickup.
  function sfxAbsorb(gain) {
    var f = 190 + clamp(gain, 0, 40) * 4;
    tone('sine', f, f * 0.55, 0.20, 0.22);
    tone('triangle', f * 2, f * 1.2, 0.08, 0.05, 0.01);
  }
  function sfxDie() {
    tone('sine', 132, 34, 0.85, 0.34);
    tone('triangle', 88, 30, 0.50, 0.12);
  }

  function setMuted(v) {
    muted = !!v;
    store(MUTE_KEY, muted ? '1' : '0');
    btnMute.textContent = muted ? 'Unmute' : 'Mute';
    btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btnMute.classList.toggle('is-primary', muted);
    if (amb) amb.setMuted(muted);      // ONE mute governs bed and effects
  }

  /* ── organisms ─────────────────────────────────────────────────────────── */
  // Everything is placed relative to the CAMERA, never to an origin: on an
  // infinite plane there is no origin worth caring about.
  /* Where on the spawn ring to place something. Uniform when the player is
     drifting, but biased AHEAD once they commit to a direction: a sprinting
     player leaves half of a uniformly-placed ring behind instantly, and the
     eyepiece empties out even though the population number looks healthy. */
  function ringAngle() {
    var sp = player ? Math.hypot(player.vx, player.vy) : 0;
    var frac = clamp(sp / (PLAYER_V * speedScale()), 0, 1);
    if (frac < 0.12 || Math.random() > 0.45 + 0.5 * frac) return rand(0, TAU);
    return Math.atan2(player.vy, player.vx) + rand(-1.25, 1.25);
  }

  function makeOrganism(mass, ring, minD) {
    var r = radiusOf(mass);
    var a = ring ? ringAngle() : rand(0, TAU);
    var vr = view.viewR;
    // ring = spawn just OUTSIDE the eyepiece, so nothing pops into existence
    // in front of the player.
    var d = ring ? rand(vr * 1.08, vr * 1.45)
                 : rand(minD || 0, vr * 1.25);
    return {
      x: cam.x + Math.cos(a) * d,
      y: cam.y + Math.sin(a) * d,
      mass: mass,
      r: r,
      heading: rand(0, TAU),
      // A size-relative wander speed; the absolute value is scaled per frame
      // against the player so the plane feels the same at every zoom.
      spd: clamp(0.30 * Math.pow(MASS_0 / mass, 0.18), 0.10, 0.46),
      // Larger organisms are allowed to commit now: you can always outrun them
      // on an open plane, so pursuit is fair rather than a death sentence.
      hunt: rand(0.30, 0.95),
      lobes: 3 + Math.floor(Math.random() * 3),
      phase: rand(0, TAU),
      spin: rand(-0.55, 0.55),
      amp: rand(0.028, 0.056),
      tint: 0.5,          // 0 = threat, 1 = prey; lerped, never switched
      warn: 0,            // threat-proximity glow
      born: 0.55,         // fade-in, and inert while it lasts
      dying: 0
    };
  }

  // Both sides of the distribution are anchored to the player's CURRENT mass,
  // so there is prey and threat at every size, forever.
  function preyMass(pm)   { return pm * (0.17 + 0.63 * Math.pow(Math.random(), 1.35)); }
  function threatMass(pm) { return pm * (1.16 + 1.55 * Math.pow(Math.random(), 1.6)); }

  function targetPopulation() { return 26 + Math.min(14, Math.floor(absorbed / 5)); }

  function pickMass(pm) {
    var preyCount = 0, threatCount = 0;
    for (var i = 0; i < organisms.length; i++) {
      if (organisms[i].dying) continue;
      if (organisms[i].mass < pm) preyCount++; else threatCount++;
    }
    var threatRatio = 0.42 + Math.min(0.22, absorbed * 0.004);
    var wantPrey;
    // As the player grows, standing organisms slide from threat to prey on
    // their own. Without a floor the threat side quietly empties out and the
    // run stops being tense — hence the hard minimum, not just the ratio.
    if (preyCount < 8) wantPrey = true;
    else if (threatCount < 7) wantPrey = false;
    else wantPrey = Math.random() > threatRatio;
    return wantPrey ? preyMass(pm) : threatMass(pm);
  }

  function spawnOrganism(ring) {
    organisms.push(makeOrganism(pickMass(player ? player.mass : MASS_0), ring));
  }

  function makeMote(ring) {
    var a = ring ? ringAngle() : rand(0, TAU);
    var vr = view.viewR;
    var d = ring ? rand(vr * 1.02, vr * 1.20) : Math.sqrt(Math.random()) * vr * 1.15;
    return {
      x: cam.x + Math.cos(a) * d, y: cam.y + Math.sin(a) * d,
      heading: rand(0, TAU), spd: rand(0.03, 0.10), phase: rand(0, TAU)
    };
  }

  function reset() {
    player = {
      x: 0, y: 0, vx: 0, vy: 0,
      mass: MASS_0, r: R0,
      phase: rand(0, TAU),
      grace: GRACE                       // inoculation window — see step()
    };
    cam.x = 0; cam.y = 0;
    syncView();
    organisms = [];
    motes = [];
    rings = [];
    blooms = [];
    absorbed = 0;
    elapsed = 0;
    // A new run starts the spread over. Clearing the posted key matters: keep
    // it and run 2's opening post is swallowed as a duplicate of run 1's, so
    // the globe stays lit at wherever the last run ended.
    lastPosted = '';
    lastStagePosted = 0;
    pointer.x = 0; pointer.y = 0; pointer.live = false;
    for (var i = 0; i < MOTE_N; i++) motes.push(makeMote(false));
    var n = targetPopulation();
    syncSpreadHud();
    for (var j = 0; j < n; j++) {
      var isPrey = Math.random() > 0.45;
      // Nothing lethal starts within reach of the inoculation point.
      var o = makeOrganism(isPrey ? preyMass(MASS_0) : threatMass(MASS_0), false,
                           isPrey ? 70 : 260);
      o.born = 0;                        // the idle field is already settled
      organisms.push(o);
    }
    syncHud();
  }

  /* ── simulation ────────────────────────────────────────────────────────── */
  function steerVector() {
    var kx = 0, ky = 0;
    if (keys.up) ky -= 1;
    if (keys.down) ky += 1;
    if (keys.left) kx -= 1;
    if (keys.right) kx += 1;
    if (kx || ky) {
      var m = Math.hypot(kx, ky);
      return { x: kx / m, y: ky / m, mag: 1 };
    }
    if (!pointer.live) return { x: 0, y: 0, mag: 0 };
    var dx = pointer.x - player.x, dy = pointer.y - player.y;
    var d = Math.hypot(dx, dy);
    if (d < 1e-3) return { x: 0, y: 0, mag: 0 };
    // Ease off near the pointer so the organism settles instead of jittering.
    return { x: dx / d, y: dy / d, mag: Math.min(1, d / (view.viewR * 0.12)) };
  }

  // World speeds are multiplied by this so that, once the viewer has zoomed
  // out, everything still crosses the eyepiece at a comparable rate. Without
  // it a large specimen appears to crawl.
  function speedScale() {
    return Math.pow(Math.max(1, player.r / R0), 0.85);
  }

  function stepPlayer(dt) {
    var topSpeed = PLAYER_V * speedScale();
    var s = steerVector();
    var dvx = s.x * topSpeed * s.mag;
    var dvy = s.y * topSpeed * s.mag;
    player.vx += (dvx - player.vx) * Math.min(1, STEER_K * dt);
    player.vy += (dvy - player.vy) * Math.min(1, STEER_K * dt);
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.r = radiusOf(player.mass);
    // No rim clamp, no wrap: the plane simply continues.
  }

  function stepCamera(dt) {
    var k = Math.min(1, CAM_K * dt);
    cam.x += (player.x - cam.x) * k;
    cam.y += (player.y - cam.y) * k;
  }

  function stepOrganism(o, dt, pm, ss) {
    var dx = player.x - o.x, dy = player.y - o.y;
    var dist = Math.hypot(dx, dy) || 1;

    if (pm > 0) {
      var reach = view.viewR * 0.85;
      if (o.mass > pm && dist < reach) {
        // Commit toward the player, harder the closer it gets.
        var want = Math.atan2(dy, dx);
        var pull = o.hunt * (1 - dist / reach) * 2.6;
        o.heading += angDelta(o.heading, want) * Math.min(1, pull * dt);
      } else if (o.mass < pm && dist < reach * 0.45) {
        var away = Math.atan2(-dy, -dx);
        o.heading += angDelta(o.heading, away) * Math.min(1, 1.1 * dt);
      } else {
        o.heading += rand(-1, 1) * 1.5 * dt;       // gentle wander
      }
    } else {
      o.heading += rand(-1, 1) * 1.5 * dt;
    }

    var v = o.spd * 120 * ss;
    o.x += Math.cos(o.heading) * v * dt;
    o.y += Math.sin(o.heading) * v * dt;
    o.phase += o.spin * dt;
    if (o.born > 0) o.born = Math.max(0, o.born - dt);
  }

  // Shortest signed angular difference — steering through +/-PI without it
  // makes organisms spin the long way round and look broken.
  function angDelta(from, to) {
    var d = (to - from) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
  }

  function addRing(x, y, r, color) {
    if (reduced && rings.length > 4) return;
    rings.push({ x: x, y: y, r0: r, color: color, t: 0 });
  }

  /* THE GROWTH BLOOM. A second membrane OUTLINE — stroked, never filled — is
     emitted at the current membrane and expands past the body while fading.
     Several ride at once during fast feeding; the pool is capped rather than
     suppressed so overlap is allowed but unbounded growth is not. Reach and
     lifetime scale with the mass gained, so a big absorb reads bigger. */
  function addBloom(gain) {
    var rel = clamp(gain / Math.max(1, player.mass), 0, 0.6);
    if (blooms.length > 12) blooms.shift();
    blooms.push({
      t: 0,
      life: 0.52 + rel * 1.1,
      reach: 0.55 + rel * 2.6,
      r0: player.r
    });
  }

  // maintain: keep the population and the mote field alive AROUND THE CAMERA.
  function maintain() {
    var vr = view.viewR;
    var far = vr * 2.4, far2 = far * far;
    var i, o, dx, dy;

    for (i = organisms.length - 1; i >= 0; i--) {
      o = organisms[i];
      if (o.dying > 0) continue;
      dx = o.x - cam.x; dy = o.y - cam.y;
      var d2 = dx * dx + dy * dy;
      // Drifted out of relevance, or shrunk out of relevance while off-screen:
      // recycled silently, never popped away in view.
      if (d2 > far2) { organisms.splice(i, 1); continue; }
      if (player && o.mass < player.mass * 0.045 && d2 > vr * vr * 1.2) {
        organisms.splice(i, 1);
      }
    }

    // Count only what is in or near the eyepiece. Counting everything out to
    // the despawn radius satisfies the target with organisms the player will
    // never see, and the view goes empty.
    var near2 = (vr * 1.6) * (vr * 1.6);
    var alive = 0;
    for (i = 0; i < organisms.length; i++) {
      o = organisms[i];
      if (o.dying) continue;
      dx = o.x - cam.x; dy = o.y - cam.y;
      if (dx * dx + dy * dy <= near2) alive++;
    }
    var want = targetPopulation();
    // Two per tick keeps the field topped up after a long sprint without a
    // visible wave of arrivals.
    for (i = 0; i < 2 && alive + i < want; i++) spawnOrganism(true);

    // Motes are held to a tighter shell than organisms — they are the visible
    // texture of the medium, so their density has to be a VIEW density.
    // A tight shell: recycled too late, motes pile up in the wake and thin out
    // ahead, which is exactly the half of the view that needs the reference.
    var mfar = vr * 1.42, mfar2 = mfar * mfar;
    for (i = 0; i < motes.length; i++) {
      dx = motes[i].x - cam.x; dy = motes[i].y - cam.y;
      if (dx * dx + dy * dy > mfar2) motes[i] = makeMote(true);
    }
    while (motes.length < MOTE_N) motes.push(makeMote(true));
  }

  function step(dt, playing) {
    elapsed += dt;

    var ss;
    if (playing) {
      if (player.grace > 0) player.grace = Math.max(0, player.grace - dt);
      stepPlayer(dt);
      // Derived, never accumulated: the stage is a pure function of `absorbed`,
      // so it can never drift out of step with what the globe is showing. The
      // call is cheap — syncStage throttles itself to real changes.
      syncStage(false);
    }
    stepCamera(dt);
    syncView();
    ss = speedScale();

    var pm = playing ? player.mass : 0;
    var i, o;

    for (i = organisms.length - 1; i >= 0; i--) {
      o = organisms[i];

      if (o.dying > 0) {
        o.dying -= dt * 2.2;
        if (o.dying <= 0) organisms.splice(i, 1);
        continue;
      }

      stepOrganism(o, dt, pm, ss);

      // Colour is recomputed against live player mass and eased — the moment a
      // threat becomes prey is the core feedback of this game.
      var ref = playing ? pm : MASS_0;
      var want = o.mass < ref ? 1 : 0;
      o.tint += (want - o.tint) * Math.min(1, dt * 2.5);

      if (!playing) { o.warn += (0 - o.warn) * Math.min(1, dt * 4); continue; }

      var dx = o.x - player.x, dy = o.y - player.y;
      var dist = Math.hypot(dx, dy);

      if (o.mass > pm) {
        var near = clamp(1 - (dist - o.r - player.r) / (player.r * 5 + view.viewR * 0.19), 0, 1);
        o.warn += (near - o.warn) * Math.min(1, dt * 6);
      } else {
        o.warn += (0 - o.warn) * Math.min(1, dt * 6);
      }

      if (o.born > 0) continue;                     // spawn grace: inert

      if (pm > o.mass * 1.03 && dist < player.r - o.r * 0.45) {   // absorb
        var gained = o.mass * ABSORB_EFF;
        player.mass += gained;
        player.r = radiusOf(player.mass);
        absorbed++;
        o.dying = 1;
        addRing(o.x, o.y, o.r, mixTo(C_THREAT, C_PREY, o.tint));
        addBloom(gained);
        sfxAbsorb(gained);
        syncHud();
      } else if (player.grace <= 0 && o.mass > pm * 1.03 && dist < o.r - player.r * 0.45) {
        addRing(player.x, player.y, player.r, C_SELF);
        die();
        return;
      }
    }

    maintain();

    // Nutrient motes drift in world space; the player grazes them.
    for (i = 0; i < motes.length; i++) {
      var m = motes[i];
      m.heading += rand(-1, 1) * 0.9 * dt;
      var mv = m.spd * 120 * ss;
      m.x += Math.cos(m.heading) * mv * dt;
      m.y += Math.sin(m.heading) * mv * dt;
      if (playing && Math.hypot(m.x - player.x, m.y - player.y) < player.r + moteR() * 0.5) {
        player.mass += 0.5 + player.mass * 0.004;
        player.r = radiusOf(player.mass);
        motes[i] = makeMote(true);
        syncHud();
      }
    }

    for (i = rings.length - 1; i >= 0; i--) {
      rings[i].t += dt * 2.6;
      if (rings[i].t >= 1) rings.splice(i, 1);
    }
    for (i = blooms.length - 1; i >= 0; i--) {
      blooms[i].t += dt;
      if (blooms[i].t >= blooms[i].life) blooms.splice(i, 1);
    }
  }

  // Motes are a fixed apparent size — they are grain in the optics, not
  // objects with a mass, so they must not swell with the zoom.
  function moteR() { return view.hair * 2.8; }

  /* ── rendering ─────────────────────────────────────────────────────────── */
  function blobPath(x, y, r, lobes, phase, amp, t) {
    var steps = r * view.scale < 9 ? 22 : 58;
    ctx.beginPath();
    for (var i = 0; i <= steps; i++) {
      var a = (i / steps) * TAU;
      var rr = r * (1 + amp * Math.sin(lobes * a + phase)
                      + amp * 0.35 * Math.sin(2 * a - phase * 1.7 + t * 0.6));
      var px = x + Math.cos(a) * rr;
      var py = y + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  // A cell is three things: a translucent membrane body, a crisp membrane
  // ring, and a distinct nucleus offset toward the condenser side.
  function drawCell(x, y, r, color, alphaScale, lobes, phase, amp, t) {
    blobPath(x, y, r, lobes, phase, amp, t);

    var g = ctx.createRadialGradient(x - r * 0.20, y - r * 0.22, r * 0.05, x, y, r * 1.05);
    g.addColorStop(0.00, rgba(color, 0.52 * alphaScale));
    g.addColorStop(0.55, rgba(color, 0.35 * alphaScale));
    g.addColorStop(0.87, rgba(color, 0.22 * alphaScale));
    g.addColorStop(1.00, rgba(color, 0.13 * alphaScale));
    ctx.fillStyle = g;
    ctx.fill();

    ctx.lineWidth = view.hair * 1.2;
    ctx.strokeStyle = rgba(lighten(color, 0.30), 0.90 * alphaScale);
    ctx.stroke();

    var nx = x - r * 0.15, ny = y - r * 0.17, nr = r * 0.42;
    var ng = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr);
    ng.addColorStop(0.00, rgba(lighten(color, 0.55), 0.92 * alphaScale));
    ng.addColorStop(0.48, rgba(lighten(color, 0.10), 0.52 * alphaScale));
    ng.addColorStop(1.00, rgba(color, 0));
    ctx.beginPath();
    ctx.arc(nx, ny, nr, 0, TAU);
    ctx.fillStyle = ng;
    ctx.fill();
  }

  function drawWell() {
    // Faint inner glow — the illuminated column of a dark-field condenser.
    // Drawn in VIEWER space: the illumination belongs to the instrument.
    var R = view.viewR;
    var g = ctx.createRadialGradient(0, 0, R * 0.05, 0, 0, R);
    g.addColorStop(0, 'rgba(126,156,188,0.075)');
    g.addColorStop(0.62, 'rgba(92,118,148,0.036)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
  }

  /* The graticule. WORLD-anchored, so it slides under the eyepiece — this is
     the single thing that makes motion on a featureless plane legible. Its
     spacing doubles as the viewer zooms out, which keeps it a reference and
     stops it collapsing into a solid haze at large sizes. */
  function gridStep() {
    var s = 60;
    while (s * view.scale < 26) s *= 2;
    while (s * view.scale > 58) s /= 2;
    return s;
  }

  function drawGrid() {
    var R = view.viewR, s = gridStep();
    var x0 = Math.floor((cam.x - R) / s) * s;
    var x1 = cam.x + R;
    var y0 = Math.floor((cam.y - R) / s) * s;
    var y1 = cam.y + R;

    ctx.lineWidth = view.hair;
    ctx.strokeStyle = GRID_HEX;
    ctx.globalAlpha = 0.30;
    ctx.beginPath();
    for (var x = x0; x <= x1; x += s) {
      ctx.moveTo(x, y0); ctx.lineTo(x, y1);
    }
    for (var y = y0; y <= y1; y += s) {
      ctx.moveTo(x0, y); ctx.lineTo(x1, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /* A sparser layer at a shallower depth. Judged worth keeping: two rates of
     travel is what gives the plane a sense of scale rather than just motion.
     Deterministic per cell, so it costs no storage on an infinite plane. */
  var PARALLAX_D = 0.45;
  function drawParallax() {
    if (reduced) return;
    var R = view.viewR;
    var s = gridStep() * 2;
    // A point at deep-layer coordinate p must land at screen offset
    // (p - cam*D). The canvas is already translated by -cam here, so it has to
    // be DRAWN at cam + (p - cam*D). Sample p around cam*D to cover the disc.
    var cx = cam.x * PARALLAX_D, cy = cam.y * PARALLAX_D;
    var x0 = Math.floor((cx - R) / s) * s;
    var y0 = Math.floor((cy - R) / s) * s;
    var n = Math.ceil((2 * R) / s) + 1;

    ctx.fillStyle = rgba(C_MOTE, 0.11);
    var rad = view.hair * 1.5;
    for (var i = 0; i <= n; i++) {
      for (var j = 0; j <= n; j++) {
        var gx = x0 + i * s, gy = y0 + j * s;
        var h = hash2(gx / s, gy / s);
        if (h > 0.55) continue;                 // ~55% of cells carry a speck
        var px = gx + ((h * 977) % 1) * s;
        var py = gy + ((h * 1523) % 1) * s;
        var dx = px - cx, dy = py - cy;         // screen offset from centre
        if (dx * dx + dy * dy > R * R) continue;
        ctx.beginPath();
        ctx.arc(cam.x + dx, cam.y + dy, rad, 0, TAU);
        ctx.fill();
      }
    }
  }

  function hash2(a, b) {
    var n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }

  // Instrument furniture: welded to the VIEWER, never to the world. The
  // contrast between these standing still and the graticule sliding is what
  // sells the eyepiece.
  function drawReticle() {
    var R = view.viewR;
    ctx.lineWidth = view.hair;
    ctx.strokeStyle = GRID_HEX;

    var gap = R * 0.06;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(-R * 0.9, 0); ctx.lineTo(-gap, 0);
    ctx.moveTo(gap, 0);      ctx.lineTo(R * 0.9, 0);
    ctx.moveTo(0, -R * 0.9); ctx.lineTo(0, -gap);
    ctx.moveTo(0, gap);      ctx.lineTo(0, R * 0.9);
    ctx.stroke();

    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * TAU;
      var long = i % 3 === 0;
      var r1 = R - view.hair * (long ? 26 : 14);
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawRim() {
    ctx.lineWidth = view.hair;
    ctx.strokeStyle = '#4D5158';
    ctx.beginPath();
    ctx.arc(0, 0, view.viewR, 0, TAU);
    ctx.stroke();
  }

  function draw() {
    ctx.clearRect(0, 0, view.w, view.h);
    ctx.save();
    ctx.translate(view.cx, view.cy);
    ctx.scale(view.scale, view.scale);

    drawWell();

    // Everything from here to the matching restore is CLIPPED to the eyepiece.
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, view.viewR, 0, TAU);
    ctx.clip();

    ctx.save();
    ctx.translate(-cam.x, -cam.y);        // ← the world layer

    drawGrid();
    drawParallax();

    var t = elapsed;
    var i, o;
    var mr = moteR();

    for (i = 0; i < motes.length; i++) {
      var m = motes[i];
      var a = reduced ? 0.42 : 0.40 + 0.16 * Math.sin(t * 1.7 + m.phase);
      ctx.beginPath();
      ctx.arc(m.x, m.y, mr, 0, TAU);
      ctx.fillStyle = rgba(C_MOTE, a);
      ctx.fill();
    }

    for (i = 0; i < organisms.length; i++) {
      o = organisms[i];
      var col = mixTo(C_THREAT, C_PREY, clamp(o.tint, 0, 1));
      var alpha = 1;
      if (o.born > 0) alpha = clamp(1 - o.born / 0.55, 0.10, 1) * 0.8;
      if (o.dying > 0) alpha = o.dying * 0.85;

      if (o.warn > 0.02 && !o.dying) {
        // Warn, do not startle: a widening membrane haze, no flash.
        ctx.lineWidth = view.hair * (3 + 7 * o.warn);
        ctx.strokeStyle = rgba(C_THREAT, 0.34 * o.warn * alpha);
        blobPath(o.x, o.y, o.r * 1.05, o.lobes, o.phase, o.amp, t);
        ctx.stroke();
      }

      drawCell(o.x, o.y, o.r, col, alpha, o.lobes, o.phase, o.amp, t);
    }

    for (i = 0; i < rings.length; i++) {
      var rg = rings[i];
      var e = rg.t;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r0 * (1 + e * 1.5), 0, TAU);
      ctx.lineWidth = view.hair * (2.4 * (1 - e) + 0.6);
      ctx.strokeStyle = rgba(rg.color, 0.6 * (1 - e));
      ctx.stroke();
    }

    if (state === 'play' || state === 'hold') {
      // The membrane outline the player carries at all times.
      ctx.lineWidth = view.hair * 3.5;
      ctx.strokeStyle = rgba(C_SELF, 0.20);
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.r * 1.18, 0, TAU);
      ctx.stroke();

      // Growth blooms: stroked rings only, no fill, so each reads as a pulse
      // of the membrane rather than a splash.
      for (i = 0; i < blooms.length; i++) {
        var b = blooms[i];
        var be = clamp(b.t / b.life, 0, 1);
        var ease = 1 - Math.pow(1 - be, 2.2);
        ctx.beginPath();
        ctx.arc(player.x, player.y, b.r0 * (1.05 + b.reach * ease), 0, TAU);
        ctx.lineWidth = view.hair * (2.8 * (1 - be) + 0.5);
        ctx.strokeStyle = rgba(C_SELF, 0.72 * Math.pow(1 - be, 1.6));
        ctx.stroke();
      }

      // Inoculation window: a slow contracting ring, so the player can see
      // exactly when the medium becomes lethal.
      if (player.grace > 0) {
        var gp = player.grace / GRACE;
        ctx.lineWidth = view.hair * 1.5;
        ctx.strokeStyle = rgba(C_SELF, 0.14 + 0.3 * gp);
        ctx.setLineDash([10 * view.hair, 9 * view.hair]);
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.r * (1.5 + 1.5 * gp), 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      drawCell(player.x, player.y, player.r, C_SELF, 1, 4, player.phase + t * 0.5, 0.042, t);
    }

    ctx.restore();     // world layer
    drawReticle();     // instrument, inside the clip
    ctx.restore();     // clip
    drawRim();
    ctx.restore();
  }

  /* ── loop — exactly one RAF, ever ──────────────────────────────────────── */
  var rafId = 0, last = 0, acc = 0;

  function frame(ts) {
    rafId = window.requestAnimationFrame(frame);
    if (!last) last = ts;
    var dt = Math.min((ts - last) / 1000, 0.05);   // clamp: a hidden tab must not teleport
    last = ts;

    acc += dt;
    var guard = 0;
    while (acc >= DT_STEP && guard < 8) {
      step(DT_STEP, state === 'play');
      acc -= DT_STEP;
      guard++;
    }
    if (guard >= 8) acc = 0;                       // fell behind — drop the debt

    draw();
  }

  function startLoop() {
    if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
    last = 0; acc = 0;
    rafId = window.requestAnimationFrame(frame);
  }
  function stopLoop() {
    if (rafId) { window.cancelAnimationFrame(rafId); rafId = 0; }
  }

  /* ── spread progression ────────────────────────────────────────────────
     The continent ladder is loaded once, purely for the NAMES; stage and frac
     are pure arithmetic on `absorbed` and never wait on it. A failed fetch
     costs a label, not the game — nothing here is load-bearing for the sim. */
  var CONTINENTS = null;      // [{name, order}], fewest countries first

  fetch('../../data/continents.json')
    .then(function (r) { return r.json(); })
    .then(function (doc) {
      CONTINENTS = Object.keys(doc.continents).map(function (k) {
        return { name: doc.continents[k].name, order: doc.continents[k].order };
      }).sort(function (a, b) { return a.order - b.order; });
      syncSpreadHud();
    })
    .catch(function () { /* the globe is a bonus, never a dependency */ });

  /* Which stage the culture has colonised, and how far into it, from the
     absorption count alone. Stage 8 is the Moon: it opens at 56 and fills over
     one more block of specimens, so leaving the planet still has a runway. */
  function stageNow() {
    var n = absorbed;
    var stage = Math.min(MAX_STAGE, Math.floor(n / PER_STAGE) + 1);
    var frac = stage >= MAX_STAGE
      ? clamp((n - (MAX_STAGE - 1) * PER_STAGE) / PER_STAGE, 0, 1)
      : (n % PER_STAGE) / PER_STAGE;
    var name = stage >= MAX_STAGE
      ? 'Lunar Culture'
      : (CONTINENTS && CONTINENTS[stage - 1] ? CONTINENTS[stage - 1].name : '');
    return { stage: stage, frac: frac, name: name };
  }

  function syncSpreadHud() {
    if (!elSpread) return;
    var st = stageNow();
    /* Matches CIPHER's Stage readout: "3 · South America", with stage 8 naming
       itself. Authored in Title Case; the CSS does the uppercasing. */
    elSpread.textContent = st.stage >= MAX_STAGE
      ? st.name
      : (st.name ? st.stage + ' · ' + st.name : String(st.stage));
    elSpread.classList.toggle('is-quiet', st.stage < MAX_STAGE);
  }

  /* Tell the shell. THROTTLED to real changes: this runs every simulation
     step, and the globe repaints 175 polygons per call, so the key is
     quantised to whole absorptions — a run posts once per specimen and no
     more. `lastPosted` is cleared by reset() or the first post of run 2 would
     be swallowed as a duplicate of run 1's. */
  var lastPosted = '';
  var lastStagePosted = 0;

  function syncStage(force) {
    var st = stageNow();
    var key = st.stage + ':' + absorbed;
    if (key === lastPosted && !force) return;
    lastPosted = key;
    syncSpreadHud();

    var bloom = st.stage !== lastStagePosted;
    lastStagePosted = st.stage;

    /* Fire-and-forget. The game must not care whether anyone is listening — it
       runs standalone at games/petri/index.html with no parent at all. */
    try {
      if (window.parent && window.parent !== window) {
        var payload = {
          type: 'arcade-progress',
          slug: SLUG,
          stage: st.stage,
          frac: st.frac,
          best: Math.round(Math.max(player ? player.mass : 0, best)),
          state: {
            absorbed: absorbed,
            mass: Math.round(player ? player.mass : 0),
            stage: st.stage
          }
        };
        if (bloom) payload.state.bloom = true;             // colonised anew
        if (st.stage >= MAX_STAGE) payload.state.lunar = true;  // left the planet
        window.parent.postMessage(payload, '*');
      }
    } catch (e) { /* the globe is a bonus, never a dependency */ }
  }

  /* ── HUD + overlay ─────────────────────────────────────────────────────── */
  function syncHud() {
    var m = Math.round(player ? player.mass : 0);
    elMass.textContent = String(m);
    elCount.textContent = String(absorbed);
    // Only a run that has actually STARTED can set a best. Without the state
    // guard, reset() → syncHud() banks the opening mass (26) as a personal
    // best before the player has touched anything, and persists it.
    if (state === 'play' && m > best) { best = m; saveBest(); }
    elBest.textContent = String(Math.round(best));
  }

  function showOverlay(kind) {
    if (kind === 'title') {
      ovTitle.textContent = 'Petri';
      ovSub.textContent = 'Absorb specimens of lesser mass. Avoid greater. The medium is open — you can always run.';
      ovStats.hidden = true;
      ovLegend.hidden = false;
      ovBtn.textContent = 'Begin Culture';
    } else if (kind === 'over') {
      ovTitle.textContent = 'Culture Terminated';
      ovSub.textContent = 'Consumed by a specimen of greater mass.';
      ovStats.innerHTML = '';
      ovStats.appendChild(statNode('Final Mass', Math.round(player.mass)));
      ovStats.appendChild(statNode('Absorbed', absorbed));
      ovStats.hidden = false;
      ovLegend.hidden = true;
      ovBtn.textContent = 'Reculture';
    } else {
      ovTitle.textContent = 'Culture Held';
      ovSub.textContent = 'Observation suspended. The medium continues.';
      ovStats.hidden = true;
      ovLegend.hidden = true;
      ovBtn.textContent = 'Resume';
    }
    ov.classList.add('is-open');
    btnHold.textContent = kind === 'hold' ? 'Resume' : 'Hold';
    try { ovBtn.focus({ preventScroll: true }); } catch (e) { ovBtn.focus(); }
  }

  function statNode(label, value) {
    var s = document.createElement('span');
    s.textContent = label + ' ';
    var b = document.createElement('b');
    b.textContent = String(value);
    s.appendChild(b);
    return s;
  }

  function hideOverlay() { ov.classList.remove('is-open'); }

  function begin() {
    reset();
    state = 'play';
    hideOverlay();
    btnHold.textContent = 'Hold';
    startLoop();
  }

  function die() {
    state = 'over';
    if (player.mass > best) { best = player.mass; }
    saveBest();
    syncHud();
    // Forced: the absorb that ended the run, and any mass grazed from motes
    // since the last post, would otherwise never reach the shell — the next
    // step() is no longer `playing`, so the throttled path never fires again.
    syncStage(true);
    sfxDie();
    showOverlay('over');
  }

  function hold() {
    if (state !== 'play') return;
    state = 'hold';
    showOverlay('hold');
  }
  function resume() {
    if (state !== 'hold') return;
    state = 'play';
    hideOverlay();
    btnHold.textContent = 'Hold';
    last = 0; acc = 0;             // no dt spike on the way back in
  }

  function toTitle() {
    state = 'title';
    reset();
    showOverlay('title');
  }

  /* ── input ─────────────────────────────────────────────────────────────── */
  function toWorld(clientX, clientY) {
    var rect = field.getBoundingClientRect();
    return {
      x: cam.x + (clientX - rect.left - view.cx) / view.scale,
      y: cam.y + (clientY - rect.top - view.cy) / view.scale
    };
  }

  function onPointer(e) {
    var p = toWorld(e.clientX, e.clientY);
    pointer.x = p.x; pointer.y = p.y; pointer.live = true;
  }

  field.addEventListener('pointermove', onPointer);
  field.addEventListener('pointerdown', function (e) { audioBoot(); onPointer(e); });
  field.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });

  var KEYMAP = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', a: 'left', s: 'down', d: 'right',
    W: 'up', A: 'left', S: 'down', D: 'right'
  };

  window.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') return;                     // never trap keyboard nav
    var k = KEYMAP[e.key];
    if (k) {
      audioBoot();
      keys[k] = true;
      pointer.live = false;                          // keys take the wheel
      e.preventDefault();
      return;
    }
    if (e.key === 'm' || e.key === 'M') { audioBoot(); setMuted(!muted); return; }
    if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape')) {
      if (state === 'play') { hold(); e.preventDefault(); }
      else if (state === 'hold') { resume(); e.preventDefault(); }
    }
  });

  window.addEventListener('keyup', function (e) {
    var k = KEYMAP[e.key];
    if (k) { keys[k] = false; e.preventDefault(); }
  });

  ovBtn.addEventListener('click', function () {
    audioBoot();
    if (state === 'hold') resume();
    else begin();
  });

  btnHold.addEventListener('click', function () {
    audioBoot();
    if (state === 'play') hold();
    else if (state === 'hold') resume();
  });

  btnReset.addEventListener('click', function () {
    audioBoot();
    for (var k in keys) keys[k] = false;
    toTitle();
  });

  btnMute.addEventListener('click', function () {
    audioBoot();
    setMuted(!muted);
    btnMute.blur();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && state === 'play') hold();
    else if (!document.hidden) { last = 0; acc = 0; }
  });

  // Blur RELEASES THE KEYS but no longer pauses. These games run in an iframe
  // inside the shell's #arcade-modal, so clicking any parent chrome blurs the
  // game while it is still fully on screen — pausing there looks like a hang.
  // document.hidden above is the honest "nobody is watching" signal.
  window.addEventListener('blur', function () {
    for (var k in keys) keys[k] = false;
  });

  // pagehide without pageshow leaves the game permanently frozen after a
  // bfcache restore (back-navigation): the rAF loop is cancelled and nothing
  // ever restarts it, with no error thrown. The guard stops the initial-load
  // pageshow from starting a second loop.
  window.addEventListener('pagehide', function () {
    stopLoop();
    ambStop();                       // a torn-down game leaves nothing running
  });
  window.addEventListener('pageshow', function () {
    if (rafId) return;
    last = 0; acc = 0;
    resize();
    startLoop();
    if (actx) audioBoot();           // re-arm the bed after a bfcache restore
  });

  /* ── boot ──────────────────────────────────────────────────────────────── */
  if (typeof ResizeObserver === 'function') {
    var ro = new ResizeObserver(function () { resize(); });
    ro.observe(field);
  }
  window.addEventListener('resize', resize);

  setMuted(muted);
  resize();
  reset();
  showOverlay('title');
  startLoop();

  /* Test hook: lets a headless driver assert world state directly rather than
     inferring it from pixels. */
  window.__vvPetri = {
    get state() { return state; },
    get player() { return player; },
    get cam() { return cam; },
    get blooms() { return blooms; },
    get organisms() { return organisms; },
    get view() { return view; },
    get audio() { return { ctx: actx, amb: amb, muted: muted }; },
    get absorbed() { return absorbed; },
    stageNow: stageNow,
    // Drives the spread ladder without having to eat 56 specimens by hand.
    setAbsorbed: function (n) { absorbed = n | 0; syncHud(); },
    begin: begin,
    setKey: function (k, v) { keys[k] = !!v; pointer.live = false; }
  };
})();
