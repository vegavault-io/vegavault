/* ============================================================================
   TONES — five-tone exchange (Vega Vault arcade)
   Clean-room implementation. Zero dependencies, zero audio files: every note
   is synthesised on a lazily-created AudioContext.

   The visual envelope and the audio envelope are the same shape, computed
   twice — once analytically for the pad glow (on the paused-able game clock),
   once as WebAudio automation. Sound and light are one event.
   ========================================================================== */
(function () {
  'use strict';

  // ── the motif: G4 A4 F4 F3 C4 ────────────────────────────────────────────
  var PADS = [
    { name: 'G4', freq: 392.00, key: '1', hue: '255,176,0'   },
    { name: 'A4', freq: 440.00, key: '2', hue: '120,195,154' },
    { name: 'F4', freq: 349.23, key: '3', hue: '153,204,255' },
    { name: 'F3', freq: 174.61, key: '4', hue: '204,153,204' },
    { name: 'C4', freq: 261.63, key: '5', hue: '156,156,255' }
  ];

  var N = PADS.length;
  var SLUG = 'tones';
  var STORE_KEY = 'vv.' + SLUG + '.best';

  /* ── the shared arcade ladder ────────────────────────────────────────────
     Every game in the arcade reports the same eight stages, so the player
     learns the progression once: seven continents fewest-countries-first
     (Antarctica 2 · Oceania 7 · South America 13 · North America 18 ·
     Europe 39 · Asia 46 · Africa 50), then the Moon. See D-043.

     TONES' progression is phrase LENGTH. Three correct echoes light a
     continent, so the array reaches the Moon at a phrase of 21 — hard, but
     a length real players do reach. */
  var PER_STAGE = 3;
  var MAX_STAGE = 8;

  // Transmission pacing. Slower than feels necessary — that is the point.
  var NOTE_MS = 420, GAP_MS = 220, LEAD_MS = 460, HANDOVER_MS = 540, GROW_MS = 900;

  // Shared envelope shape. R is the release time-constant (tau), in seconds.
  var ENV = { A: 0.015, D: 0.12, S: 0.58, R: 0.20 };
  var PEAK = 0.55, SUS = PEAK * ENV.S;      // audio gain per voice
  var MIN_HOLD = 0.18;                       // a tap still sings

  // ── DOM ──────────────────────────────────────────────────────────────────
  var field   = document.getElementById('field');
  var cv      = document.getElementById('cv');
  var padsEl  = document.getElementById('pads');
  var statusEl= document.getElementById('status');
  var marksEl = document.getElementById('marks');
  var seqValEl= document.getElementById('seqVal');
  var bestEl  = document.getElementById('bestVal');
  var sigEl   = document.getElementById('sigVal');
  var modeBtn = document.getElementById('modeBtn');
  var modeVal = document.getElementById('modeVal');
  var muteBtn = document.getElementById('muteBtn');
  var muteVal = document.getElementById('muteVal');
  var ov      = document.getElementById('ov');
  var ovTitle = document.getElementById('ovTitle');
  var ovSub   = document.getElementById('ovSub');
  var ovStat  = document.getElementById('ovStat');
  var ovModes = document.getElementById('ovModes');
  var startBtn= document.getElementById('startBtn');

  var ctx = cv.getContext('2d');
  var reduceMotion = false;
  try {
    var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reduceMotion = mq.matches;
    if (mq.addEventListener) mq.addEventListener('change', function (e) { reduceMotion = e.matches; });
  } catch (e) { /* matchMedia unavailable */ }

  // ── persistence ──────────────────────────────────────────────────────────
  function loadBest() {
    try { return parseInt(localStorage.getItem(STORE_KEY), 10) || 0; } catch (e) { return 0; }
  }
  function saveBest(v) {
    try { localStorage.setItem(STORE_KEY, String(v)); } catch (e) { /* private mode */ }
  }

  // ── state ────────────────────────────────────────────────────────────────
  var mode = 'exchange';           // 'exchange' | 'free'
  var phase = 'idle';              // 'idle' | 'transmit' | 'await' | 'lost'
  var seq = [];
  var answerIdx = 0;
  var sentIdx = -1;                // how much of the phrase the array has sent
  var best = loadBest();
  var muted = false;
  var paused = false;
  var running = false;             // a session has been started

  var clock = 0;                   // ms, pause-aware — drives visuals + scheduling
  var queue = [];                  // {at, fn}
  var rings = [];
  var wavePhase = 0;

  // Per-pad envelope mirrors, plus the live audio voice.
  var envs = [];
  var voices = [];
  var padEls = [];
  var padParts = [];
  var padCentres = [];
  var lastStyled = [];
  for (var i = 0; i < N; i++) {
    envs.push({ active: false, t0: 0, rel: null, relLvl: 0 });
    voices.push(null);
    padCentres.push({ x: 0, y: 0, w: 0 });
    lastStyled.push(false);
  }

  // ── audio ────────────────────────────────────────────────────────────────
  var ac = null, master = null, amb = null;

  // The ambient bed hangs off `master`, so the mute below already governs its
  // level; setMuted() is still called so the bed's own fade matches ours rather
  // than being cut off mid-note by the master gain collapsing.
  function bedTry() {
    if (!ac || !master || !window.VVAmbient) return;
    // Starting against a suspended context yields silence that looks like a
    // bug — wait for the resume to actually land.
    if (ac.state !== 'running') return;
    if (!amb) {
      amb = VVAmbient.create(ac, master, VVAmbient.PRESETS.tones);
      if (!amb) return;
      amb.setMuted(muted);
      amb.start();
    }
  }

  // Called from every gesture handler. resume() is issued unconditionally:
  // autoplay policy starts the context suspended, and mobile browsers can
  // re-suspend it later — a no-op when already running is the cheap side of
  // that trade.
  function ensureAudio() {
    if (!ac) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        ac = new AC();
        master = ac.createGain();
        master.gain.value = muted ? 0.0001 : 0.22;
        master.connect(ac.destination);
        ac.addEventListener('statechange', bedTry);
      } catch (e) { ac = null; master = null; return; }
    }
    if (ac.resume) { try { ac.resume().catch(function () {}); } catch (e) {} }
    bedTry();
  }

  function audioOn(idx) {
    if (!ac || !master) return null;
    var now = ac.currentTime;
    var f = PADS[idx].freq;
    var g, lp, o1, o2;
    try {
      g  = ac.createGain();
      lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2500, now);
      lp.Q.value = 0.6;
      o1 = ac.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f; o1.detune.value = -3;
      o2 = ac.createOscillator(); o2.type = 'sine';     o2.frequency.value = f; o2.detune.value =  3;
      o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(PEAK, now + ENV.A);
      g.gain.linearRampToValueAtTime(SUS,  now + ENV.A + ENV.D);
      o1.start(now); o2.start(now);
    } catch (e) { return null; }
    return { o1: o1, o2: o2, lp: lp, g: g, start: now, stopped: false };
  }

  function audioOff(v) {
    if (!v || v.stopped || !ac) return;
    v.stopped = true;
    var t = Math.max(ac.currentTime, v.start + MIN_HOLD);
    try {
      v.g.gain.cancelScheduledValues(t);
      v.g.gain.setValueAtTime(SUS, t);
      v.g.gain.setTargetAtTime(0.0001, t, ENV.R);
      v.o1.stop(t + 0.9);
      v.o2.stop(t + 0.9);
      v.o1.onended = function () {
        try { v.o1.disconnect(); v.o2.disconnect(); v.lp.disconnect(); v.g.disconnect(); } catch (e) {}
      };
    } catch (e) { /* already stopped */ }
  }

  // A short, low, deliberately unresolved pair — the array losing the thread.
  function errorTone() {
    if (!ac || !master) return;
    var now = ac.currentTime;
    [110, 116.5].forEach(function (f) {
      try {
        var o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
        var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
        var g = ac.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.30, now + 0.02);
        g.gain.setTargetAtTime(0.0001, now + 0.06, 0.16);
        o.connect(lp); lp.connect(g); g.connect(master);
        o.start(now); o.stop(now + 0.9);
        o.onended = function () { try { o.disconnect(); lp.disconnect(); g.disconnect(); } catch (e) {} };
      } catch (e) {}
    });
  }

  // ── envelope maths (visual mirror of the audio automation) ───────────────
  function envAmp(v, tSec) {
    if (!v.active) return 0;
    if (v.rel === null) {
      var t = tSec - v.t0;
      if (t < 0) return 0;
      if (t < ENV.A) return t / ENV.A;
      var d = t - ENV.A;
      if (d < ENV.D) return 1 - (1 - ENV.S) * (d / ENV.D);
      return ENV.S;
    }
    var a = v.relLvl * Math.exp(-(tSec - v.rel) / ENV.R);
    if (a < 0.004) { v.active = false; return 0; }
    return a;
  }

  // ── note on / off ────────────────────────────────────────────────────────
  function noteOn(idx) {
    var v = envs[idx];
    v.active = true;
    v.t0 = clock / 1000;
    v.rel = null;
    v.relLvl = 0;
    if (voices[idx]) audioOff(voices[idx]);
    voices[idx] = audioOn(idx);
    spawnRing(idx);
  }

  function noteOff(idx) {
    var v = envs[idx];
    if (v.active && v.rel === null) {
      v.relLvl = envAmp(v, clock / 1000);
      v.rel = clock / 1000;
    }
    if (voices[idx]) { audioOff(voices[idx]); voices[idx] = null; }
  }

  function releaseAll() {
    for (var i = 0; i < N; i++) noteOff(i);
    held = {};
    heldKeys = {};
  }

  function spawnRing(idx) {
    if (reduceMotion) return;
    if (rings.length > 24) rings.shift();
    rings.push({ i: idx, t0: clock });
  }

  // A stage advancing gets the ring vocabulary TONES already speaks — three
  // staggered blooms from the centre of the field, in the disclosure amber,
  // dimmer than a note's own ring so the tones stay the loudest thing on screen.
  // No banner, no modal: the array simply reaches further.
  function spawnStageBloom() {
    if (reduceMotion) return;
    for (var k = 0; k < 3; k++) rings.push({ i: -1, t0: clock + k * 150 });
  }

  // ── scheduler (runs on the pause-aware clock, so a hidden tab holds) ─────
  function schedule(delay, fn) { queue.push({ at: clock + delay, fn: fn }); }
  function clearQueue() { queue.length = 0; }

  function pumpQueue() {
    if (!queue.length) return;
    for (var i = 0; i < queue.length; i++) {
      if (queue[i].at <= clock) {
        var fn = queue[i].fn;
        queue.splice(i, 1); i--;
        fn();
      }
    }
  }

  // ── HUD / readout ────────────────────────────────────────────────────────
  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = 'tn-status' + (kind ? ' is-' + kind : '');
  }

  function renderMarks() {
    var want = (mode === 'exchange' && running) ? seq.length : 0;
    while (marksEl.children.length > want) marksEl.removeChild(marksEl.lastChild);
    while (marksEl.children.length < want) {
      var d = document.createElement('span');
      d.className = 'tn-mark';
      marksEl.appendChild(d);
    }
    for (var i = 0; i < marksEl.children.length; i++) {
      var cls = 'tn-mark';
      if ((phase === 'await' || phase === 'grow') && i < answerIdx) cls += ' is-echo';
      else if (phase === 'transmit' && i <= sentIdx) cls += ' is-sent';
      marksEl.children[i].className = cls;
    }
  }

  function syncHud() {
    var live = mode === 'exchange' && running;
    seqValEl.textContent = live ? String(seq.length) : '—';
    bestEl.textContent = String(best);
    modeVal.textContent = mode === 'exchange' ? 'Exchange' : 'Free';
    // Stage 8 names itself; the seven below it read "3 · SOUTH AMERICA", so the
    // rung and the place are both legible at a glance. Matches CIPHER's Stage.
    if (sigEl) {
      var st = live ? stageNow() : null;
      sigEl.textContent = !st ? '—'
        : (st.stage >= MAX_STAGE ? 'Contact'
          : (st.name ? st.stage + ' · ' + st.name : String(st.stage)));
      sigEl.classList.toggle('is-quiet', !st || st.stage < MAX_STAGE);
    }
    renderMarks();
  }

  function lockPads(locked) {
    padsEl.classList.toggle('is-locked', locked);
  }

  // ── overlay ──────────────────────────────────────────────────────────────
  function openOverlay(kind) {
    if (kind === 'lost') {
      ovTitle.textContent = 'Transmission Lost';
      ovSub.textContent = 'The phrase broke. The array is waiting to begin again.';
      ovStat.hidden = false;
      ovStat.textContent = 'Length reached ' + seq.length + ' · Best ' + best;
      ovModes.hidden = true;
      startBtn.textContent = 'Retry';
    } else {
      ovTitle.textContent = 'Tones';
      ovSub.textContent = 'Five tones. The array transmits; you answer.';
      ovStat.hidden = true;
      ovModes.hidden = false;
      startBtn.textContent = 'Begin';
    }
    ov.classList.add('is-open');
    try { startBtn.focus(); } catch (e) {}
  }

  function closeOverlay() { ov.classList.remove('is-open'); }

  // ── transmission progression (drives the shell's globe) ──────────────────

  // Continent names are cosmetic: they label the HUD readout and nothing else.
  // The ladder itself is pure arithmetic on seq.length, so a failed fetch costs
  // a word in the HUD, never the game and never the posted stage.
  var CONTINENTS = null;   // [{name}], fewest countries first

  fetch('../../data/continents.json')
    .then(function (r) { return r.json(); })
    .then(function (doc) {
      CONTINENTS = Object.keys(doc.continents).map(function (k) {
        return { name: doc.continents[k].name, order: doc.continents[k].order };
      }).sort(function (a, b) { return a.order - b.order; });
      syncHud();
    })
    .catch(function () { /* the globe is a bonus, never a dependency */ });

  // Stage and fraction from phrase length alone — a pure function, so the HUD,
  // the canvas cue and the globe can never drift out of step with each other.
  //
  // Past 21 the stage CLAMPS at 8 and the fraction pins at 1 rather than
  // wrapping. Letting `frac` restart every third tone after contact would send
  // the shell a progress bar that visibly runs backwards on a run that is still
  // going forwards.
  function stageNow() {
    var len = seq.length;
    var raw = Math.floor(len / PER_STAGE) + 1;
    if (raw > MAX_STAGE) return { stage: MAX_STAGE, frac: 1, name: 'Contact' };
    var frac = (len % PER_STAGE) / PER_STAGE;
    if (raw === MAX_STAGE) return { stage: MAX_STAGE, frac: frac, name: 'Contact' };
    return { stage: raw, frac: frac, name: CONTINENTS ? CONTINENTS[raw - 1].name : '' };
  }

  // Posting is keyed to stage + phrase length, so the same state is never sent
  // twice. Both are reset on a new run — otherwise the first post of run 2 looks
  // like a duplicate of the last post of run 1 and is silently swallowed.
  var lastPosted = '';
  var beamedStage = 0;

  function resetProgress() {
    lastPosted = '';
    beamedStage = 0;
  }

  function postProgress() {
    var st = stageNow();
    var key = st.stage + ':' + seq.length;
    if (key === lastPosted) return st;
    lastPosted = key;

    // A NEW continent has just come online — the shell fires a beam for that,
    // rather than only tinting. This is first contact, not territory.
    var beam = st.stage !== beamedStage;
    if (beam) {
      beamedStage = st.stage;
      spawnStageBloom();
    }
    syncHud();

    // Fire-and-forget. TONES runs standalone at games/tones/index.html with no
    // parent at all, and a missing parent must cost exactly nothing.
    try {
      if (window.parent && window.parent !== window) {
        var state = { phrase: seq.length, stage: st.stage };
        if (beam) state.beam = true;
        if (st.stage >= MAX_STAGE) state.contact = true;
        window.parent.postMessage({
          type: 'arcade-progress',
          slug: SLUG,
          stage: st.stage,
          frac: st.frac,
          best: Math.max(seq.length, best),
          state: state
        }, '*');
      }
    } catch (e) { /* the globe is a bonus, never a dependency */ }
    return st;
  }

  // ── exchange flow ────────────────────────────────────────────────────────
  function randPad() { return Math.floor(Math.random() * N); }

  function startSession() {
    ensureAudio();
    clearQueue();
    releaseAll();
    running = true;
    resetProgress();
    closeOverlay();
    if (mode === 'free') {
      phase = 'idle';
      seq = [];
      lockPads(false);
      setStatus('Free · Instrument', 'array');
      syncHud();
      return;
    }
    seq = [randPad()];
    answerIdx = 0;
    beginTransmit();
    syncHud();
  }

  function beginTransmit() {
    phase = 'transmit';
    sentIdx = -1;
    answerIdx = 0;
    lockPads(true);
    setStatus('Transmitting', 'array');
    renderMarks();
    clearQueue();
    var t = LEAD_MS;
    seq.forEach(function (pad, idx) {
      schedule(t, function () {
        sentIdx = idx;
        noteOn(pad);
        renderMarks();
      });
      schedule(t + NOTE_MS, function () { noteOff(pad); });
      t += NOTE_MS + GAP_MS;
    });
    schedule(t + HANDOVER_MS, function () {
      phase = 'await';
      answerIdx = 0;
      lockPads(false);
      setStatus('Awaiting Response · 0 / ' + seq.length, 'live');
      renderMarks();
    });
  }

  function awaitLabel() {
    setStatus('Awaiting Response · ' + answerIdx + ' / ' + seq.length, 'live');
  }

  function judge(idx) {
    if (seq[answerIdx] === idx) {
      answerIdx++;
      renderMarks();
      if (answerIdx >= seq.length) {
        if (seq.length > best) { best = seq.length; saveBest(best); }
        // A completed echo is already a discrete event, so this needs no
        // throttling beyond postProgress refusing to repeat itself.
        postProgress();
        phase = 'grow';
        lockPads(true);
        setStatus('Acknowledged', 'array');
        syncHud();
        clearQueue();
        schedule(GROW_MS, function () {
          seq.push(randPad());
          syncHud();
          beginTransmit();
        });
      } else {
        awaitLabel();
      }
    } else {
      fail();
    }
  }

  function fail() {
    phase = 'lost';
    running = false;
    clearQueue();
    lockPads(true);
    setStatus('Transmission Lost', 'lost');
    errorTone();
    // Let the error tone land before the overlay. Re-check the phase: the
    // player may have switched modes inside that gap.
    window.setTimeout(function () { if (phase === 'lost') openOverlay('lost'); }, 620);
  }

  // ── input ────────────────────────────────────────────────────────────────
  var held = {};        // pointerId -> pad index
  var heldKeys = {};    // key -> pad index

  function canPlay() {
    if (!running) return false;
    if (mode === 'free') return true;
    return phase === 'await';
  }

  function press(idx) {
    ensureAudio();
    if (!canPlay()) return;
    if (envs[idx].active && envs[idx].rel === null) return;   // already down
    noteOn(idx);
    if (mode === 'exchange' && phase === 'await') judge(idx);
  }

  function release(idx) {
    noteOff(idx);
  }

  function buildPads() {
    PADS.forEach(function (p, idx) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tn-pad';
      b.style.setProperty('--tn-h', p.hue);
      b.setAttribute('aria-label', 'Pad ' + (idx + 1) + ', ' + p.name);

      var lamp = document.createElement('span');
      lamp.className = 'tn-pad-lamp';
      b.appendChild(lamp);

      var note = document.createElement('span');
      note.className = 'tn-pad-note';
      note.textContent = p.name;

      var key = document.createElement('span');
      key.className = 'tn-pad-key';
      key.textContent = p.key;

      b.appendChild(note);
      b.appendChild(key);

      b.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        held[e.pointerId] = idx;
        press(idx);
      });

      // Keyboard-activated clicks report detail 0; pointer clicks are already
      // handled by pointerdown, so only the keyboard path gets through here.
      b.addEventListener('click', function (e) {
        if (e.detail !== 0) return;
        press(idx);
        window.setTimeout(function () { release(idx); }, 280);
      });

      padsEl.appendChild(b);
      padEls.push(b);
      padParts.push({ lamp: lamp, note: note });
    });
  }

  function endPointer(e) {
    if (!(e.pointerId in held)) return;
    var idx = held[e.pointerId];
    delete held[e.pointerId];
    release(idx);
  }

  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);

  window.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var n = PADS.findIndex(function (p) { return p.key === e.key; });
    if (n < 0) return;
    e.preventDefault();
    if (e.repeat) return;
    if (heldKeys[e.key] !== undefined) return;
    heldKeys[e.key] = n;
    press(n);
  });

  window.addEventListener('keyup', function (e) {
    if (heldKeys[e.key] === undefined) return;
    var n = heldKeys[e.key];
    delete heldKeys[e.key];
    release(n);
  });

  field.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });

  // ── controls ─────────────────────────────────────────────────────────────
  startBtn.addEventListener('click', startSession);

  modeBtn.addEventListener('click', function () {
    ensureAudio();
    mode = (mode === 'exchange') ? 'free' : 'exchange';
    clearQueue();
    releaseAll();
    seq = [];
    answerIdx = 0;
    sentIdx = -1;
    resetProgress();
    if (mode === 'free') {
      phase = 'idle';
      running = true;
      lockPads(false);
      closeOverlay();
      setStatus('Free · Instrument', 'array');
    } else {
      phase = 'idle';
      running = false;
      lockPads(true);
      setStatus('Standby');
      openOverlay('start');
    }
    syncHud();
  });

  muteBtn.addEventListener('click', function () {
    ensureAudio();
    muted = !muted;
    muteVal.textContent = muted ? 'Muted' : 'On';
    muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    muteBtn.classList.toggle('is-primary', !muted);
    if (master && ac) {
      try { master.gain.setTargetAtTime(muted ? 0.0001 : 0.22, ac.currentTime, 0.02); } catch (e) {}
    }
    if (amb) amb.setMuted(muted);
  });

  // A torn-down game must leave nothing scheduling notes forever.
  window.addEventListener('pagehide', function () {
    if (amb) { amb.stop(); amb = null; }
  });

  // ── pause ────────────────────────────────────────────────────────────────
  function goPaused() {
    if (paused) return;
    paused = true;
    releaseAll();
  }
  function goResumed() { paused = false; }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) goPaused(); else goResumed();
  });
  // Deliberately NOT pausing on blur. This runs in an iframe inside the shell's
  // #arcade-modal, so clicking any parent chrome blurs it while the panel is
  // still fully on screen — and an EXCHANGE would stop mid-phrase with the
  // readout still saying TRANSMITTING, which reads as a hang. document.hidden
  // above is the honest "nobody is watching" signal. Releasing held notes on
  // blur still matters, or a key-down survives the focus change as a stuck tone.
  window.addEventListener('blur', releaseAll);

  // ── canvas sizing ────────────────────────────────────────────────────────
  var W = 0, H = 0, dpr = 1;

  function resize() {
    var r = field.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    measurePads();
  }

  function measurePads() {
    var fr = field.getBoundingClientRect();
    for (var i = 0; i < padEls.length; i++) {
      var pr = padEls[i].getBoundingClientRect();
      padCentres[i].x = pr.left - fr.left + pr.width / 2;
      padCentres[i].y = pr.top - fr.top + pr.height / 2;
      padCentres[i].w = pr.width;
    }
  }

  var ro = new ResizeObserver(function () { resize(); });

  // ── render ───────────────────────────────────────────────────────────────
  function stripHeight() { return W < 460 ? 56 : 62; }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    var tSec = clock / 1000;

    // Live amplitudes, and the blended hue of whatever is sounding.
    var amps = [], total = 0, rr = 0, gg = 0, bb = 0;
    for (var i = 0; i < N; i++) {
      var a = envAmp(envs[i], tSec);
      amps.push(a);
      if (a > 0) {
        total += a;
        var h = PADS[i].hue.split(',');
        rr += parseFloat(h[0]) * a; gg += parseFloat(h[1]) * a; bb += parseFloat(h[2]) * a;
      }
    }
    var lit = total > 0.001;
    if (lit) { rr /= total; gg /= total; bb /= total; }
    else { rr = 195; gg = 199; bb = 205; }

    // Rings — one per note, from the pad that sounded it.
    var maxR = Math.max(W, H) * 0.55;
    for (var k = rings.length - 1; k >= 0; k--) {
      // Stage blooms are staggered, so some are not born yet. Skip, do not cull.
      var age = (clock - rings[k].t0) / 1300;
      if (age < 0) continue;
      if (age >= 1) { rings.splice(k, 1); continue; }
      var isStage = rings[k].i < 0;
      var c = isStage ? { x: W / 2, y: (H - stripHeight()) / 2 } : padCentres[rings[k].i];
      var e = 1 - Math.pow(1 - age, 3);
      var rad = 8 + e * maxR;
      ctx.beginPath();
      ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
      ctx.strokeStyle = isStage
        ? 'rgba(255,176,0,' + (0.22 * (1 - age)).toFixed(3) + ')'
        : 'rgba(' + PADS[rings[k].i].hue + ',' + (0.34 * (1 - age)).toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Instrument strip: the summed waveform of the sounding voices, with a
    // level meter per tone sitting directly under the pad that owns it.
    var sh = stripHeight();
    var y0 = H - sh;
    var meterBase = H - 8;
    var meterMax = sh * 0.30;

    ctx.fillStyle = 'rgba(20,23,27,0.55)';
    ctx.fillRect(0, y0, W, sh);
    ctx.fillStyle = '#3B3E43';
    ctx.fillRect(0, y0, W, 1);

    ctx.fillStyle = '#2C2F34';
    for (var x = 0; x < W; x += 40) ctx.fillRect(x, y0 + 1, 1, 4);
    ctx.fillRect(0, meterBase + 1, W, 1);

    var mid = y0 + sh * 0.36;
    var span = sh * 0.22;
    var norm = Math.max(1, total);
    if (!reduceMotion) wavePhase += dt * 0.00004;

    ctx.beginPath();
    var step = W > 900 ? 2 : 1;
    for (var px = 0; px <= W; px += step) {
      var t = (px / W) * 0.024 + wavePhase;
      var s = 0;
      for (var j = 0; j < N; j++) {
        if (amps[j] > 0.001) s += amps[j] * Math.sin(2 * Math.PI * PADS[j].freq * t);
      }
      s = s / norm;
      var y = mid - s * span;
      if (px === 0) ctx.moveTo(px, y); else ctx.lineTo(px, y);
    }
    ctx.strokeStyle = 'rgba(' + Math.round(rr) + ',' + Math.round(gg) + ',' + Math.round(bb) + ',' +
                      (lit ? 0.82 : 0.22) + ')';
    ctx.lineWidth = lit ? 1.4 : 1;
    ctx.stroke();

    // Level meters — each one tracks its own pad's x, so the meter and the
    // tone are visibly the same object.
    for (var m = 0; m < N; m++) {
      var lvl = amps[m];
      var bw = Math.max(12, Math.min(48, padCentres[m].w * 0.5));
      var bx = padCentres[m].x - bw / 2;
      ctx.fillStyle = 'rgba(' + PADS[m].hue + ',' + (0.13 + lvl * 0.67).toFixed(3) + ')';
      var bh = 2 + lvl * meterMax;
      ctx.fillRect(bx, meterBase - bh, bw, bh);
    }

    // Pad glow, driven by the same envelope as the sound.
    for (var p = 0; p < N; p++) {
      var el = padEls[p];
      var a2 = amps[p];
      if (a2 > 0.003) {
        var hue = PADS[p].hue;
        el.style.background = 'rgba(' + hue + ',' + (0.045 + a2 * 0.42).toFixed(3) + ')';
        el.style.borderColor = 'rgba(' + hue + ',' + (0.24 + a2 * 0.72).toFixed(3) + ')';
        el.style.boxShadow = '0 0 ' + (a2 * 26).toFixed(1) + 'px rgba(' + hue + ',' + (a2 * 0.3).toFixed(3) + ')';
        padParts[p].lamp.style.background = 'rgba(' + hue + ',' + (0.30 + a2 * 0.7).toFixed(3) + ')';
        padParts[p].note.style.color = 'rgba(233,235,238,' + (0.6 + a2 * 0.4).toFixed(3) + ')';
        lastStyled[p] = true;
      } else if (lastStyled[p]) {
        el.style.background = '';
        el.style.borderColor = '';
        el.style.boxShadow = '';
        padParts[p].lamp.style.background = '';
        padParts[p].note.style.color = '';
        lastStyled[p] = false;
      }
    }
  }

  // ── the single loop ──────────────────────────────────────────────────────
  var rafId = 0, last = 0;

  function frame(ts) {
    rafId = requestAnimationFrame(frame);
    var dt = last ? Math.min(ts - last, 50) : 16.7;
    last = ts;
    if (paused) dt = 0;
    clock += dt;
    pumpQueue();
    draw(dt);
  }

  window.addEventListener('pagehide', function () {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    try { ro.disconnect(); } catch (e) {}
  });

  // bfcache restores this page without re-running the script, so the loop we
  // cancelled on pagehide stays cancelled: the game comes back looking intact
  // and is completely frozen, with nothing thrown. Restart it.
  window.addEventListener('pageshow', function () {
    if (rafId) return;
    try { ro.observe(field); } catch (e) {}
    resize();
    releaseAll();          // drop anything stranded mid-note by the hide
    last = 0;              // do not bill the hidden interval to dt
    rafId = requestAnimationFrame(frame);
  });

  // ── boot ─────────────────────────────────────────────────────────────────
  buildPads();
  lockPads(true);
  setStatus('Standby');
  syncHud();
  resize();
  ro.observe(field);
  window.addEventListener('resize', resize);
  rafId = requestAnimationFrame(frame);

  /* Test hook: lets a headless driver walk the phrase length across the whole
     ladder through the REAL state and the REAL post path, rather than
     re-implementing the arithmetic in the test and proving nothing. */
  window.__vvTones = {
    stageNow: stageNow,
    post: postProgress,
    reset: resetProgress,
    setPhrase: function (n) {
      seq.length = 0;
      for (var i = 0; i < n; i++) seq.push(0);
      running = true;
      syncHud();
    },
    get phrase() { return seq.length; },
    get pads() { return seq.slice(); },
    get phase() { return phase; }
  };
})();
