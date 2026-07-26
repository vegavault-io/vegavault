/* ============================================================================
   CIPHER — vault lock tumbler alignment.  Vega Vault arcade.
   ----------------------------------------------------------------------------
   Clean-room implementation. Six approach lanes are fixed in WORLD space; the
   hexagonal core rotates beneath them. Stacks are stored per ABSOLUTE face and
   never reordered — rotation only changes (a) the render angle and (b) the
   lane -> face mapping. Rotating the data instead of the view is the classic
   bug in this genre; see faceForLane().
   ========================================================================== */

(function () {
  'use strict';

  /* ── constants ──────────────────────────────────────────────────────── */

  var SLUG     = 'cipher';
  var BEST_KEY = 'vv.' + SLUG + '.best';
  var MUTE_KEY = 'vv.' + SLUG + '.mute';

  var DEG   = Math.PI / 180;
  var TAU   = Math.PI * 2;
  var TAN30 = Math.tan(30 * DEG);
  var COS30 = Math.cos(30 * DEG);

  var FACES      = 6;
  var MAX_STACK  = 5;      // a 6th block on any face jams the lock
  var MATCH_RUN  = 3;      // contiguous same-colour blocks that seat
  var ROT_DUR    = 0.13;   // seconds for one 60-degree servo step
  /* ── disclosure: the progression is SCORE-driven, not a clock ──────────
     Every seated tumbler releases another country's records. 175 countries
     across seven continents, then the Moon as an eighth and final stage.
     Continents are unlocked FEWEST-COUNTRIES-FIRST (the order lives in
     data/continents.json, derived from the real counts): Antarctica 2,
     Oceania 7, South America 13, North America 18, Europe 39, Asia 46,
     Africa 50. So the first continents fall quickly and the pace escalates
     on its own — nothing about that curve is hand-tuned, it falls out of how
     many countries each continent actually has.

     COUNTRY_COST is the one dial. At 40, a plain three-block seat (60 points)
     discloses one and a half countries, the world takes 7,000, and the lunar
     array another 1,500 on top. */
  var COUNTRY_COST = 40;
  var MOON_COST    = 1500;   // beyond the full 175
  var MAX_STAGE    = 8;      // 7 continents + the Moon
  var DT_CLAMP   = 0.05;   // a backgrounded tab must not teleport the sim

  /* Four tumbler hues, straight from the shared palette. */
  var COLORS = [
    [255, 176, 0],    // amber
    [120, 195, 154],  // green
    [153, 204, 255],  // blue
    [232, 106, 92]    // red
  ];

  var FILL = [], STROKE = [], BRIGHT = [];
  for (var ci = 0; ci < COLORS.length; ci++) {
    var c = COLORS[ci];
    FILL[ci]   = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.16)';
    STROKE[ci] = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.8)';
    BRIGHT[ci] = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',1)';
  }

  /* ── tiny helpers ───────────────────────────────────────────────────── */

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function store(key, val) {
    try { window.localStorage.setItem(key, val); } catch (e) { /* private mode */ }
  }
  function recall(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }

  /* cubic-bezier(0.2, 0.7, 0.2, 1) — the house servo curve, solved exactly so
     canvas motion matches the CSS transitions elsewhere in the app. */
  function bez(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    var x1 = 0.2, x2 = 0.2, y1 = 0.7, y2 = 1.0;
    var u = t, i, x, d;
    for (i = 0; i < 6; i++) {
      var mu = 1 - u;
      x = 3 * mu * mu * u * x1 + 3 * mu * u * u * x2 + u * u * u;
      d = 3 * mu * mu * (x1) + 6 * mu * u * (x2 - x1) + 3 * u * u * (1 - x2);
      if (d < 1e-6) break;
      var nx = x - t;
      if (Math.abs(nx) < 1e-5) break;
      u = clamp(u - nx / d, 0, 1);
    }
    var m = 1 - u;
    return 3 * m * m * u * y1 + 3 * m * u * u * y2 + u * u * u;
  }

  /* ── DOM ────────────────────────────────────────────────────────────── */

  var field    = document.getElementById('field');
  var cv       = document.getElementById('cv');
  var ctx      = cv.getContext('2d');
  var ov       = document.getElementById('ov');
  var ovTitle  = document.getElementById('ov-title');
  var ovSub    = document.getElementById('ov-sub');
  var ovStat   = document.getElementById('ov-stat');
  var ovSw     = document.getElementById('ov-swatches');
  var ovLegend = document.getElementById('ov-legend');
  var btnStart = document.getElementById('btn-start');
  var btnMute  = document.getElementById('btn-mute');
  var elScore  = document.getElementById('hud-score');
  var elBest   = document.getElementById('hud-best');
  var elCasc   = document.getElementById('hud-cascade');
  var elDisc   = document.getElementById('hud-disclosed');
  var elStage  = document.getElementById('hud-stage');
  var elCascSt = document.getElementById('hud-cascade-stat');

  /* ── audio (synthesised; no files) ──────────────────────────────────── */

  var actx = null, master = null, amb = null, muted = recall(MUTE_KEY) === '1';

  /* The bed hangs off `master`, alongside the blips, so one volume governs
     everything. Its slow pulse (0.72 Hz) is free-running and an octave-and-a-
     half below the 190→150 Hz rotate blip, so it reads as a floor under the
     mechanism rather than a beat the player might try to rotate in time with. */
  function bedTry() {
    if (amb || !actx || !master || !window.VVAmbient) return;
    /* Starting against a suspended context is silence that looks like a bug. */
    if (actx.state !== 'running') return;
    amb = VVAmbient.create(actx, master, VVAmbient.PRESETS.cipher);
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
      master.gain.value = 0.15;
      master.connect(actx.destination);
      actx.addEventListener('statechange', bedTry);
      if (actx.state === 'suspended') { actx.resume().catch(noop); }
    } catch (e) { actx = null; }
    bedTry();
  }
  function noop() {}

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

  function sfxRotate() { tone('square', 190, 150, 0.035, 0.22); }

  /* Rising, pentatonic — each cascade step climbs the ladder. */
  var LADDER = [0, 3, 5, 7, 10, 12, 15, 19, 22, 24];
  function sfxSeat(step) {
    var st = LADDER[Math.min(step, LADDER.length - 1)];
    var f = 330 * Math.pow(2, st / 12);
    tone('sine', f, f * 1.5, 0.20, 0.36);
    tone('triangle', f * 2, f * 2, 0.09, 0.10, 0.01);
  }
  function sfxJam() {
    tone('sine', 110, 42, 0.55, 0.5);
    tone('square', 74, 38, 0.30, 0.14);
  }

  function setMuted(v) {
    muted = !!v;
    store(MUTE_KEY, muted ? '1' : '0');
    btnMute.textContent = muted ? 'Unmute' : 'Mute';
    btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    btnMute.classList.toggle('is-primary', muted);
    /* One mute governs everything — the bed follows the same control as the
       blips rather than getting a toggle of its own. */
    if (amb) amb.setMuted(muted);
  }

  /* ── state ──────────────────────────────────────────────────────────── */

  var S = {
    phase: 'title',        // title | play | hold | jam
    score: 0,
    best:  parseInt(recall(BEST_KEY), 10) || 0,
    level: 1,
    stage: 1,          // 1-7 continents, 8 the Moon
    frac: 0,           // progress through the current stage
    stageName: '',
    stacks: [[], [], [], [], [], []],   // ABSOLUTE face index -> blocks, inner first
    falling: [],
    flashes: [],
    coreStep: 0,           // integer 60-degree detents, the logical truth
    angle: 0,              // rendered radians, chases coreStep
    rotFrom: 0, rotTo: 0, rotT: 1,
    spawnT: 0,
    cascade: 1,
    cascadeT: 0,
    jamT: 0,
    corePulse: 0
  };

  var geo = { cx: 0, cy: 0, R0: 40, gap: 4, T: 16, pad: 2, spawnR: 300, avail: 160 };

  /* The one mapping that matters. Face k renders at (k*60 + coreStep*60)
     degrees; a block in world lane j therefore meets face (j - coreStep). */
  function faceForLane(j) {
    return ((j - S.coreStep) % FACES + FACES) % FACES;
  }

  function landingRadius(face) {
    return geo.R0 + geo.gap + S.stacks[face].length * geo.T;
  }

  /* ── layout ─────────────────────────────────────────────────────────── */

  var dpr = 1;
  var laidOut = false;

  function layout() {
    var prevAvail = geo.avail;
    var rect = field.getBoundingClientRect();
    var w = Math.max(80, Math.round(rect.width));
    var h = Math.max(80, Math.round(rect.height));
    dpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));

    cv.style.width  = w + 'px';
    cv.style.height = h + 'px';
    cv.width  = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var avail = Math.min(w, h) / 2 - 10;
    geo.avail = avail;
    geo.cx = w / 2;
    geo.cy = h / 2;
    geo.R0  = avail * 0.21;
    geo.gap = avail * 0.022;
    geo.T   = avail * 0.112;
    geo.pad = Math.max(1.2, avail * 0.012);
    /* Just past the corner of a jammed stack — far enough to be off-field on
       the diagonals, close enough that a block is not invisible for seconds. */
    geo.spawnR = avail * 1.22;
    /* Tangential half-width at the seat. A true hexagonal ring would widen
       with radius as ri*tan30, which turns the outer rings — and anything
       still falling — into vast slabs. Blocks instead keep a near-constant
       width with a slight outward taper, so the assembly reads as six stacks
       of machined pins around the core. */
    geo.W0 = (geo.R0 + geo.gap) * TAN30;

    /* Everything seated is re-derived from `geo` every frame, but a falling
       block's radius (and a flash's) is stored in absolute pixels. Leave them
       alone across a resize and the field rescales underneath them: grow the
       window and a just-spawned block is suddenly 30% of the way in and lands
       almost at once; shrink it and the block sits off-field for seconds.
       Rescale so each keeps its FRACTION of the approach. */
    if (laidOut && prevAvail > 0 && avail !== prevAvail) {
      var k = avail / prevAvail;
      for (var q = 0; q < S.falling.length; q++) S.falling[q].r *= k;
      for (var fq = 0; fq < S.flashes.length; fq++) S.flashes[fq].ri *= k;
    }
    laidOut = true;
  }

  var WIDEN = 0.38;   // outermost ring is 38% wider than the seat

  function halfWidthAt(r) {
    var r0 = geo.R0 + geo.gap;
    var t = clamp((r - r0) / (MAX_STACK * geo.T), 0, 1);
    return Math.max(1, geo.W0 * (1 + WIDEN * t) - geo.pad);
  }

  /* ── geometry drawing primitives ────────────────────────────────────── */

  /* A hexagon of the given APOTHEM, rotated so a face centre sits at `rot`. */
  function hexPath(R, rot) {
    var rv = R / COS30;
    ctx.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = rot + (30 + 60 * i) * DEG;
      var x = geo.cx + Math.cos(a) * rv;
      var y = geo.cy + Math.sin(a) * rv;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  /* One tumbler: a flat trapezoid between apothems ri..ro, centred on `ang`,
     laterally inset so neighbours read as discrete machined parts. */
  function tumblerPath(ang, ri, ro, shrink) {
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var hi = halfWidthAt(ri);
    var ho = halfWidthAt(ro);
    if (shrink && shrink !== 1) {
      var mid = (ri + ro) / 2;
      ri = mid + (ri - mid) * shrink;
      ro = mid + (ro - mid) * shrink;
      hi *= shrink; ho *= shrink;
    }
    function px(r, hh) { return geo.cx + ca * r - sa * hh; }
    function py(r, hh) { return geo.cy + sa * r + ca * hh; }
    ctx.beginPath();
    ctx.moveTo(px(ri, -hi), py(ri, -hi));
    ctx.lineTo(px(ri,  hi), py(ri,  hi));
    ctx.lineTo(px(ro,  ho), py(ro,  ho));
    ctx.lineTo(px(ro, -ho), py(ro, -ho));
    ctx.closePath();
  }

  /* ── game flow ──────────────────────────────────────────────────────── */

  function resetGame() {
    S.phase = 'play';
    S.score = 0;
    S.stage = 1;
    S.frac = 0;
    S.stageName = '';
    lastPosted = '';
    S.stacks = [[], [], [], [], [], []];
    S.falling.length = 0;
    S.flashes.length = 0;
    S.coreStep = 0;
    S.angle = 0;
    S.rotFrom = 0; S.rotTo = 0; S.rotT = 1;
    S.spawnT = 0.55;
    S.cascade = 1;
    S.cascadeT = 0;
    S.jamT = 0;
    S.corePulse = 0;
    syncHud();
    closeOverlay();
  }

  function closeOverlay() { ov.classList.remove('is-open'); }

  function openOverlay(title, sub, stat, btnLabel, showKey) {
    ovTitle.textContent = title;
    ovSub.textContent = sub;
    if (stat) { ovStat.textContent = stat; ovStat.classList.remove('cf-hidden'); }
    else { ovStat.classList.add('cf-hidden'); }
    ovSw.classList.toggle('cf-hidden', !showKey);
    ovLegend.classList.toggle('cf-hidden', !showKey);
    btnStart.textContent = btnLabel;
    ov.classList.add('is-open');
  }

  function syncHud() {
    elScore.textContent = String(S.score);
    elBest.textContent  = String(S.best);
    var st = stageNow();
    elDisc.textContent = st.done + ' / ' + st.of;
    /* Stage 8 names itself; the seven before it read as "3 · SOUTH AMERICA",
       so the ladder position and the place are both legible at a glance. */
    elStage.textContent = st.stage >= MAX_STAGE
      ? 'Lunar Array'
      : (st.name ? st.stage + ' · ' + st.name : String(st.stage));
    elStage.classList.toggle('is-quiet', st.stage < MAX_STAGE);
    var show = S.cascadeT > 0 && S.cascade > 1;
    elCascSt.classList.toggle('cf-hidden', !show);
    if (show) elCasc.textContent = '×' + S.cascade;
  }

  function jam() {
    if (S.phase === 'jam') return;
    S.phase = 'jam';
    S.jamT = 0;
    S.corePulse = 1;
    sfxJam();
    if (S.score > S.best) { S.best = S.score; store(BEST_KEY, String(S.best)); }
    syncHud();
    openOverlay('Lock Jammed', 'A face exceeded tolerance. The mechanism seized.',
                'Score ' + S.score + ' · Best ' + S.best, 'Reset Mechanism', false);
    btnStart.focus();
  }

  /* ── rotation ───────────────────────────────────────────────────────── */

  function rotate(dir) {
    /* `held` matters as much as `phase`: the pointer path already refused to
       rotate a held mechanism, but the keyboard path did not, so arrow keys
       spun the core while the overlay read "the assembly is stationary". */
    if (S.phase !== 'play' || held) return;
    S.coreStep += dir;
    S.rotFrom = S.angle;
    S.rotTo = S.coreStep * 60 * DEG;
    S.rotT = 0;
    sfxRotate();
  }

  /* ── spawning ───────────────────────────────────────────────────────── */

  /* ── disclosure progression ───────────────────────────────────────────
     The continent ladder is loaded once; until it arrives the game is fully
     playable and simply reports stage 1. Nothing here is load-bearing for
     the mechanism — a failed fetch costs the globe animation, not the game. */
  var CONTINENTS = null;     // [{code, name, count, upTo}], fewest first
  var TOTAL_COUNTRIES = 175; // replaced by the real total once loaded

  fetch('../../data/continents.json')
    .then(function (r) { return r.json(); })
    .then(function (doc) {
      var list = Object.keys(doc.continents).map(function (k) {
        return { code: k, name: doc.continents[k].name, count: doc.continents[k].iso.length,
                 order: doc.continents[k].order };
      }).sort(function (a, b) { return a.order - b.order; });
      var acc = 0;
      for (var i = 0; i < list.length; i++) { acc += list[i].count; list[i].upTo = acc; }
      TOTAL_COUNTRIES = acc;
      CONTINENTS = list;
      syncHud();
    })
    .catch(function () { /* globe animation is optional; the game is not */ });

  function disclosed() {
    return Math.min(TOTAL_COUNTRIES, Math.floor(S.score / COUNTRY_COST));
  }

  /* Which stage the player is IN, and how far through it, from score alone.
     Returns stage 8 once every country is disclosed and the lunar array is
     being funded. */
  function stageNow() {
    var n = disclosed();
    if (!CONTINENTS) return { stage: 1, frac: 0, name: '', done: n, of: TOTAL_COUNTRIES };
    if (n >= TOTAL_COUNTRIES) {
      var over = S.score - TOTAL_COUNTRIES * COUNTRY_COST;
      return { stage: MAX_STAGE, frac: clamp(over / MOON_COST, 0, 1), name: 'Lunar Array',
               done: n, of: TOTAL_COUNTRIES };
    }
    for (var i = 0; i < CONTINENTS.length; i++) {
      if (n < CONTINENTS[i].upTo) {
        var base = CONTINENTS[i].upTo - CONTINENTS[i].count;
        return { stage: i + 1, frac: (n - base) / CONTINENTS[i].count, name: CONTINENTS[i].name,
                 done: n, of: TOTAL_COUNTRIES };
      }
    }
    return { stage: CONTINENTS.length, frac: 1, name: CONTINENTS[CONTINENTS.length - 1].name,
             done: n, of: TOTAL_COUNTRIES };
  }

  /* Recompute the stage and, when it has visibly moved, tell the shell so the
     globe can light the next country. Posting is THROTTLED to real changes:
     this runs every frame, and the globe repaints 175 polygons per call. The
     key is quantised to whole countries, so a run that scores steadily posts
     once per country disclosed and no more. */
  var lastPosted = '';

  function syncStage() {
    var st = stageNow();
    S.stage = st.stage;
    S.frac = st.frac;
    S.stageName = st.name;

    var key = st.stage + ':' + st.done;
    if (key === lastPosted) return;
    lastPosted = key;
    syncHud();

    /* Fire-and-forget. The game must not care whether anyone is listening —
       it runs standalone at games/cipher/index.html with no parent at all. */
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'arcade-progress',
          slug: SLUG,
          stage: st.stage,
          frac: st.frac,
          best: Math.max(S.score, S.best),
          state: { disclosed: st.done, of: st.of, stage: st.stage }
        }, '*');
      }
    } catch (e) { /* the globe is a bonus, never a dependency */ }
  }

  /* Difficulty now rides the STAGE, not a clock. A player who scores faster
     meets a faster mechanism — which is the whole point of moving off time. */
  function spawnInterval() {
    return Math.max(0.46, 1.25 - (S.stage - 1) * 0.11);
  }
  function fallSpeed() {
    return geo.avail * (0.42 + (S.stage - 1) * 0.075);
  }

  function pickColor() {
    /* Bias toward a colour already sitting on top of some face: a purely
       uniform draw makes runs of three rare enough to feel arbitrary. */
    if (Math.random() < 0.55) {
      var tops = [];
      for (var k = 0; k < FACES; k++) {
        var st = S.stacks[k];
        if (st.length) tops.push(st[st.length - 1].c);
      }
      if (tops.length) return tops[(Math.random() * tops.length) | 0];
    }
    return (Math.random() * COLORS.length) | 0;
  }

  function spawn() {
    var lane = (Math.random() * FACES) | 0;
    S.falling.push({ lane: lane, c: pickColor(), r: geo.spawnR });
  }

  /* ── seating and cascades ───────────────────────────────────────────── */

  /* ONE pass: clear every run of >= MATCH_RUN contiguous same-colour blocks
     that exists in the CURRENT arrangement, and stop. Runs that only become
     adjacent because of this clear are deliberately left for the next pass —
     that is what makes them a cascade rather than part of the same seat.
     Returns the number of blocks removed. */
  function seatFace(face) {
    var st = S.stacks[face];
    if (st.length < MATCH_RUN) return 0;

    var runs = [], i = 0, j, n, q;
    while (i < st.length) {
      j = i + 1;
      while (j < st.length && st[j].c === st[i].c) j++;
      if (j - i >= MATCH_RUN) runs.push([i, j - i]);
      i = j;
    }
    if (!runs.length) return 0;

    var base = geo.R0 + geo.gap, removed = 0;
    for (q = 0; q < runs.length; q++) {
      for (n = 0; n < runs[q][1]; n++) {
        var idx = runs[q][0] + n;
        S.flashes.push({
          face: face, c: st[idx].c,
          ri: base + (idx + st[idx].slide) * geo.T,
          t: 0
        });
      }
      removed += runs[q][1];
    }

    /* Splice outermost run first so the inner runs' indices stay valid. */
    for (q = runs.length - 1; q >= 0; q--) {
      var at = runs[q][0], len = runs[q][1];
      st.splice(at, len);
      /* Everything outboard of the gap settles inward by `len` rings. */
      for (var m = at; m < st.length; m++) st[m].slide += len;
    }
    return removed;
  }

  function resolveBoard() {
    var step = 0;
    for (;;) {
      var cleared = 0;
      for (var k = 0; k < FACES; k++) cleared += seatFace(k);
      if (!cleared) break;
      step++;
      S.score += cleared * 20 * step;
      sfxSeat(step);
      if (step > 1) {
        S.cascade = step;
        S.cascadeT = 1.6;
      }
      if (step > 24) break; // paranoia; seatFace always shrinks the stack
    }
    if (step) syncHud();
    return step;
  }

  function land(block, face) {
    S.stacks[face].push({ c: block.c, slide: 0 });
    resolveBoard();
    if (S.stacks[face].length > MAX_STACK) jam();
  }

  /* ── simulation ─────────────────────────────────────────────────────── */

  var laneBuf = [];

  function update(dt) {
    /* Rotation runs even after a jam so the failure state settles cleanly. */
    if (S.rotT < 1) {
      S.rotT = Math.min(1, S.rotT + dt / ROT_DUR);
      S.angle = S.rotFrom + (S.rotTo - S.rotFrom) * bez(S.rotT);
    }

    /* Settle animation for blocks that dropped inward after a seat. */
    var decay = Math.exp(-dt * 15);
    for (var k = 0; k < FACES; k++) {
      var st = S.stacks[k];
      for (var i = 0; i < st.length; i++) {
        if (st[i].slide > 0.001) st[i].slide *= decay; else st[i].slide = 0;
      }
    }

    for (var f = S.flashes.length - 1; f >= 0; f--) {
      S.flashes[f].t += dt / 0.32;
      if (S.flashes[f].t >= 1) S.flashes.splice(f, 1);
    }

    if (S.cascadeT > 0) {
      S.cascadeT -= dt;
      if (S.cascadeT <= 0) { S.cascade = 1; syncHud(); }
    }
    if (S.corePulse > 0) S.corePulse = Math.max(0, S.corePulse - dt / 0.9);

    if (S.phase !== 'play') { S.jamT += dt; return; }

    /* Difficulty is derived, not accumulated: the stage is a pure function of
       score, so it can never drift out of step with what the globe is showing. */
    syncStage();

    S.spawnT -= dt;
    if (S.spawnT <= 0) { spawn(); S.spawnT += spawnInterval(); }

    var v = fallSpeed() * dt;
    for (var b = 0; b < S.falling.length; b++) S.falling[b].r -= v;

    /* Landing, lane by lane. Two blocks in one lane must not interpenetrate,
       so the second one's floor is the first one's back edge. */
    for (var lane = 0; lane < FACES; lane++) {
      laneBuf.length = 0;
      for (var q = 0; q < S.falling.length; q++) {
        if (S.falling[q].lane === lane) laneBuf.push(S.falling[q]);
      }
      if (!laneBuf.length) continue;
      laneBuf.sort(function (a, c) { return a.r - c.r; });

      var face = faceForLane(lane);
      var floor = landingRadius(face);

      for (var z = 0; z < laneBuf.length; z++) {
        var blk = laneBuf[z];
        if (blk.r <= floor) {
          var at = S.falling.indexOf(blk);
          if (at >= 0) S.falling.splice(at, 1);
          land(blk, face);
          if (S.phase !== 'play') break;
          floor = landingRadius(face);
        } else {
          blk.r = Math.max(blk.r, floor);
          floor = blk.r + geo.T;
        }
      }
      if (S.phase !== 'play') break;
    }
  }

  /* ── render ─────────────────────────────────────────────────────────── */

  function render() {
    var w = cv.width / dpr, h = cv.height / dpr;
    ctx.clearRect(0, 0, w, h);

    var dead = S.phase === 'jam';
    var innerR = geo.R0 + geo.gap;

    /* 1. Approach lanes — faint radial guides so a landing can be read. */
    ctx.lineWidth = 1;
    for (var j = 0; j < FACES; j++) {
      var a = j * 60 * DEG;
      var x0 = geo.cx + Math.cos(a) * (innerR + geo.T * 0.2);
      var y0 = geo.cy + Math.sin(a) * (innerR + geo.T * 0.2);
      var x1 = geo.cx + Math.cos(a) * geo.spawnR;
      var y1 = geo.cy + Math.sin(a) * geo.spawnR;
      ctx.strokeStyle = 'rgba(163,177,196,0.045)';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }

    /* 2. Seat ring — the plate the innermost tumbler rests against. */
    ctx.strokeStyle = dead ? 'rgba(59,62,67,0.5)' : '#3B3E43';
    hexPath(innerR, S.angle);
    ctx.stroke();

    /* 3. The core. */
    drawCore(dead);

    /* 4. The next free slot on each face — an empty seat, so the player can
       read how much tolerance is left before that face jams. */
    if (!dead) {
      for (var e = 0; e < FACES; e++) {
        var len = S.stacks[e].length;
        if (len >= MAX_STACK) continue;
        var ea = (e * 60) * DEG + S.angle;
        var eri = innerR + len * geo.T;
        tumblerPath(ea, eri, eri + geo.T - geo.pad * 1.4, 1);
        ctx.strokeStyle = len === MAX_STACK - 1
          ? 'rgba(232,106,92,0.17)'          // last slot — the jam warning
          : 'rgba(195,199,205,0.05)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    /* 5. Seated tumblers, drawn at their FACE's render angle. */
    for (var k = 0; k < FACES; k++) {
      var ang = (k * 60) * DEG + S.angle;
      var st = S.stacks[k];
      for (var i = 0; i < st.length; i++) {
        var pos = i + st[i].slide;
        var ri = innerR + pos * geo.T;
        var ro = ri + geo.T - geo.pad * 1.4;
        drawTumbler(ang, ri, ro, st[i].c, dead ? 0.42 : 1, 1);
      }
    }

    /* 6. Falling tumblers, drawn along their fixed WORLD lane. */
    for (var b = 0; b < S.falling.length; b++) {
      var fb = S.falling[b];
      var fa = fb.lane * 60 * DEG;
      var fri = fb.r;
      var fro = fri + geo.T - geo.pad * 1.4;
      /* Fade in on approach, but never so faint that an incoming tumbler can
         be mistaken for an empty seat outline. */
      var fade = clamp((geo.spawnR - fb.r) / (geo.avail * 0.30), 0.34, 1);
      drawTumbler(fa, fri, fro, fb.c, fade * (dead ? 0.42 : 1), 1);
    }

    /* 7. Seat flashes — white-hot, then collapse inward and fade. */
    for (var f = 0; f < S.flashes.length; f++) {
      var fl = S.flashes[f];
      var t = fl.t;
      var ang2 = (fl.face * 60) * DEG + S.angle;
      var hot = clamp(1 - t * 2.4, 0, 1);
      var alpha = clamp(1 - t, 0, 1);
      var ri2 = fl.ri - geo.T * 0.55 * t * t;
      var ro2 = ri2 + geo.T - geo.pad * 1.4;
      tumblerPath(ang2, ri2, ro2, 1 - 0.28 * t);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.08 + 0.80 * hot) * alpha + ')';
      ctx.fill();
      ctx.lineWidth = hot > 0.4 ? 1.5 : 1;
      ctx.strokeStyle = hot > 0.2
        ? 'rgba(255,255,255,' + alpha + ')'
        : 'rgba(' + COLORS[fl.c][0] + ',' + COLORS[fl.c][1] + ',' + COLORS[fl.c][2] + ',' + alpha * 0.8 + ')';
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    /* 8. Jam veil — desaturate the whole mechanism. */
    if (dead) {
      ctx.fillStyle = 'rgba(28,29,32,0.42)';
      ctx.fillRect(0, 0, w, h);
    }
  }

  function drawTumbler(ang, ri, ro, c, alpha, shrink) {
    ctx.globalAlpha = alpha;
    tumblerPath(ang, ri, ro, shrink);
    ctx.fillStyle = FILL[c];
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = STROKE[c];
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawCore(dead) {
    var R = geo.R0;

    /* Lit from within. */
    var g = ctx.createRadialGradient(geo.cx, geo.cy, 0, geo.cx, geo.cy, R);
    if (dead) {
      g.addColorStop(0, 'rgba(232,106,92,' + (0.14 + 0.30 * S.corePulse) + ')');
      g.addColorStop(1, 'rgba(232,106,92,0)');
    } else {
      g.addColorStop(0, 'rgba(255,176,0,0.16)');
      g.addColorStop(0.55, 'rgba(255,176,0,0.05)');
      g.addColorStop(1, 'rgba(255,176,0,0)');
    }

    hexPath(R, S.angle);
    ctx.fillStyle = '#14171B';
    ctx.fill();
    ctx.fillStyle = g;
    ctx.fill();

    ctx.lineWidth = 1;
    ctx.strokeStyle = dead
      ? 'rgba(232,106,92,' + (0.45 + 0.5 * S.corePulse) + ')'
      : '#4D5158';
    ctx.stroke();

    /* Concentric index hexagon. */
    hexPath(R * 0.40, S.angle);
    ctx.strokeStyle = dead ? 'rgba(232,106,92,0.22)' : 'rgba(255,176,0,0.14)';
    ctx.stroke();

    /* Dial ticks — these rotate with the core, so the servo step is legible
       even when every face is empty. Face 0 is keyed in amber. */
    for (var i = 0; i < 12; i++) {
      var a = S.angle + i * 30 * DEG;
      var isFace = (i % 2) === 0;
      var keyed = i === 0;
      var r0 = R * (isFace ? 0.70 : 0.78);
      var r1 = R * 0.91;
      ctx.strokeStyle = dead
        ? 'rgba(195,199,205,0.10)'
        : (keyed ? 'rgba(255,176,0,0.72)' : (isFace ? 'rgba(195,199,205,0.30)' : 'rgba(195,199,205,0.14)'));
      ctx.lineWidth = keyed ? 1.5 : 1;
      ctx.beginPath();
      ctx.moveTo(geo.cx + Math.cos(a) * r0, geo.cy + Math.sin(a) * r0);
      ctx.lineTo(geo.cx + Math.cos(a) * r1, geo.cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    ctx.lineWidth = 1;

    /* Ramp arc — time to the next speed tier. Fixed to the frame, not the
       core: it is the mechanism's clock, not part of the tumbler assembly. */
    var pr = clamp(S.frac, 0, 1);
    var ar = R * 0.56;
    ctx.beginPath();
    ctx.arc(geo.cx, geo.cy, ar, 0, TAU);
    ctx.strokeStyle = 'rgba(195,199,205,0.16)';
    ctx.stroke();
    if (pr > 0.001 && !dead) {
      ctx.beginPath();
      ctx.arc(geo.cx, geo.cy, ar, -Math.PI / 2, -Math.PI / 2 + pr * TAU);
      ctx.strokeStyle = S.stage >= MAX_STAGE ? 'rgba(153,204,255,0.7)' : 'rgba(255,176,0,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.lineWidth = 1;
    }
  }

  /* ── main loop — exactly one RAF, ever ──────────────────────────────── */

  var raf = null;
  var lastT = 0;
  var held = false;   // paused by tab-hide / blur / P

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
    /* Only a live run can be held. Otherwise a stray window blur on the title
       screen would leave `held` set and swallow the next Engage. */
    if (v && S.phase !== 'play') return;
    if (v === held) return;
    held = v;
    lastT = 0;   // no dt spike on resume
    if (v && S.phase === 'play') {
      openOverlay('Mechanism Held', 'Focus lost. The assembly is stationary.', null, 'Resume', false);
    } else if (!v && S.phase === 'play') {
      closeOverlay();
    }
  }

  /* ── input ──────────────────────────────────────────────────────────── */

  function engage() {
    audioBoot();
    if (held) { setHeld(false); return; }
    if (S.phase === 'play') { closeOverlay(); return; }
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

    if (k === 'ArrowLeft'  || k === 'a' || k === 'A') { audioBoot(); rotate(-1); return; }
    if (k === 'ArrowRight' || k === 'd' || k === 'D') { audioBoot(); rotate(1);  return; }

    if (k === 'm' || k === 'M') { audioBoot(); setMuted(!muted); return; }

    if (k === 'p' || k === 'P') {
      if (S.phase === 'play') setHeld(!held);
      return;
    }

    if (k === ' ' || k === 'Enter') {
      /* Let a focused <button> handle its own activation. */
      if (e.target && e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      if (S.phase !== 'play' || held) engage();
    }
  }, { passive: false });

  window.addEventListener('keyup', function (e) {
    if (e.key === ' ') e.preventDefault();
  }, { passive: false });

  /* One unified pointer path. Handling touch* AND mouse* separately makes a
     single tap fire twice, because the browser synthesises a mouse event after
     the touch. Mouse rotates on press (a lock should answer immediately);
     touch and pen resolve on release, where a swipe can be told from a tap. */

  var pStartX = 0, pStartY = 0, pId = null;

  function halfField(clientX) {
    var r = field.getBoundingClientRect();
    return clientX - r.left < r.width / 2 ? -1 : 1;
  }

  field.addEventListener('pointerdown', function (e) {
    audioBoot();
    if (S.phase !== 'play' || held) return;
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      rotate(halfField(e.clientX));
      return;
    }
    pId = e.pointerId;
    pStartX = e.clientX;
    pStartY = e.clientY;
  });

  field.addEventListener('pointerup', function (e) {
    if (pId === null || e.pointerId !== pId) return;
    pId = null;
    if (S.phase !== 'play' || held) return;
    var dx = e.clientX - pStartX, dy = e.clientY - pStartY;
    if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy)) {
      rotate(dx > 0 ? 1 : -1);           // horizontal swipe
    } else if (Math.abs(dx) < 18 && Math.abs(dy) < 18) {
      rotate(halfField(e.clientX));      // tap
    }
  });

  field.addEventListener('pointercancel', function () { pId = null; });

  /* Belt and braces with CSS touch-action: the page must never scroll or
     rubber-band under a swipe across the mechanism. */
  field.addEventListener('touchmove', function (e) {
    e.preventDefault();
  }, { passive: false });

  /* ── lifecycle ──────────────────────────────────────────────────────── */

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) setHeld(true);
  });
  // Deliberately NOT pausing on blur. The game runs in an iframe inside the
  // shell's #arcade-modal, so clicking any parent chrome blurs it while it is
  // still fully visible — pausing there reads as a hang. document.hidden above
  // is the honest "nobody is watching" signal.

  // pagehide without pageshow leaves the game permanently frozen after a
  // bfcache restore (back-navigation): the loop is cancelled and nothing ever
  // restarts it, silently. startLoop already refuses to double-start, so the
  // initial-load pageshow is harmless.
  window.addEventListener('pagehide', function () {
    stopLoop();
    if (amb) { amb.stop(); amb = null; }
  });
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
  syncHud();
  openOverlay('Cipher', 'Align the tumblers. Three of a kind seats the lock.',
              null, 'Engage', true);
  startLoop();

  /* Test hook: lets a headless driver assert the lane -> face mapping and the
     board state directly, rather than inferring them from pixels. */
  window.__vvCipher = {
    state: S, geo: geo, faceForLane: faceForLane,
    rotate: rotate, engage: engage, spawn: spawn,
    resolveBoard: resolveBoard
  };

})();
