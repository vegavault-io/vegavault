/* ============================================================================
   DECODE — signal fragment reconstruction
   ----------------------------------------------------------------------------
   Clean-room implementation of the Threes-family shift-and-merge mechanic.

   The two rules that define this family (and separate it from 2048):
     · 1+2=3, then like merges like from 3 upward. 1+1 and 2+2 are inert.
     · Every tile shifts AT MOST ONE CELL per move.

   There is no simulation loop here on purpose — the game is turn-based, so
   state changes only on input. All timing is CSS transitions plus a small set
   of tracked cleanup timers, which are flushed (not dropped) when the tab is
   hidden so nothing is left mid-animation on return.
   ========================================================================== */
(function () {
  'use strict';

  var SIZE = 4;
  var CELLS = SIZE * SIZE;
  var BEST_KEY = 'vv.decode.best';
  var AUDIO_KEY = 'vv.decode.audio';

  var SLIDE_MS = 110;   // must match the .dc-tile transform transition
  var SWIPE_MIN = 22;   // px before a drag counts as a direction

  /* EM bands, climbing as the fragment decodes. Purely a read-aid. */
  var BANDS = ['LF', 'MF', 'HF', 'VHF', 'UHF', 'SHF', 'EHF', 'THZ',
               'IR', 'VIS', 'UV', 'X', 'GAM'];

  // ── dom ─────────────────────────────────────────────────────────────────
  var field   = document.getElementById('field');
  var board   = document.getElementById('board');
  var elScore = document.getElementById('score');
  var elBest  = document.getElementById('best');
  var elNext  = document.getElementById('next');
  var btnAudio= document.getElementById('audio');
  var btnReset= document.getElementById('reset');
  var ov      = document.getElementById('ov');
  var ovTitle = document.getElementById('ov-title');
  var ovSub   = document.getElementById('ov-sub');
  var ovStat  = document.getElementById('ov-stat');
  var ovRules = document.getElementById('ov-rules');
  var ovLegend= document.getElementById('ov-legend');
  var ovBtn   = document.getElementById('ov-btn');

  // ── state ───────────────────────────────────────────────────────────────
  var cells = new Array(CELLS).fill(null); // tile objects, index = r*4+c
  var deck = [];
  var nextVal = 1;
  var score = 0;
  var best = 0;
  var running = false;
  var nextId = 1;
  var slots = [];
  var timers = new Set();   // pending cleanup callbacks, flushable
  var geom = { size: 320, cell: 74, gap: 7, pad: 7 };

  // ── storage (throws in some privacy modes) ──────────────────────────────
  function readStore(k, fallback) {
    try {
      var v = window.localStorage.getItem(k);
      return v === null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function writeStore(k, v) {
    try { window.localStorage.setItem(k, String(v)); } catch (e) { /* ignore */ }
  }

  // ── tracked timers ──────────────────────────────────────────────────────
  function later(fn, ms) {
    var rec = { fn: fn, id: 0 };
    rec.id = window.setTimeout(function () {
      timers.delete(rec);
      fn();
    }, ms);
    timers.add(rec);
    return rec;
  }
  /** Run every pending cleanup NOW. Used on hide and on reset so a restart
      can never inherit a half-finished move from the previous game. */
  function flushTimers() {
    var pending = Array.from(timers);
    timers.clear();
    for (var i = 0; i < pending.length; i++) {
      window.clearTimeout(pending[i].id);
      try { pending[i].fn(); } catch (e) { /* cleanup is best-effort */ }
    }
  }

  // ── value semantics ─────────────────────────────────────────────────────
  function canMerge(a, b) {
    if (a === 1 && b === 2) return true;
    if (a === 2 && b === 1) return true;
    return a >= 3 && a === b;
  }

  /** Classic Threes scoring: 3^(log2(v/3)+1). Carriers are worth nothing. */
  function tileScore(v) {
    if (v < 3) return 0;
    return Math.pow(3, Math.round(Math.log2(v / 3)) + 1);
  }

  function boardScore() {
    var s = 0;
    for (var i = 0; i < CELLS; i++) if (cells[i]) s += tileScore(cells[i].v);
    return s;
  }

  function maxValue() {
    var m = 0;
    for (var i = 0; i < CELLS; i++) if (cells[i] && cells[i].v > m) m = cells[i].v;
    return m;
  }

  function tier(v) { return Math.round(Math.log2(v / 3)); }

  function palette(v) {
    if (v === 1) return { fg: '#99CCFF', bg: 'rgba(153,204,255,0.07)', bd: 'rgba(153,204,255,0.34)' };
    if (v === 2) return { fg: '#E86A5C', bg: 'rgba(232,106,92,0.07)', bd: 'rgba(232,106,92,0.34)' };
    // The amber ramp: dim ember at 3, full phosphor by the eighth band.
    var t = Math.min(1, tier(v) / 7);
    var r = Math.round(185 + (255 - 185) * t);
    var g = Math.round(133 + (194 - 133) * t);
    var b = Math.round(42 + (77 - 42) * t);
    return {
      fg: 'rgb(' + r + ',' + g + ',' + b + ')',
      bg: 'rgba(255,176,0,' + (0.045 + 0.075 * t).toFixed(3) + ')',
      bd: 'rgba(255,176,0,' + (0.20 + 0.50 * t).toFixed(3) + ')'
    };
  }

  function bandName(v) {
    if (v < 3) return '';
    return BANDS[tier(v)] || '';
  }

  // ── line geometry: leading → trailing cell indices for each direction ───
  function lineCells(dir, i) {
    var out = [];
    var k;
    for (k = 0; k < SIZE; k++) {
      if (dir === 'left')  out.push(i * SIZE + k);
      if (dir === 'right') out.push(i * SIZE + (SIZE - 1 - k));
      if (dir === 'up')    out.push(k * SIZE + i);
      if (dir === 'down')  out.push((SIZE - 1 - k) * SIZE + i);
    }
    return out;
  }

  // ── deck ────────────────────────────────────────────────────────────────
  function refillDeck() {
    deck = [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3];
    for (var i = deck.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
  }

  function drawNext() {
    // Once the board carries real signal, the transmitter occasionally sends
    // a decoded fragment instead of a raw carrier.
    var mx = maxValue();
    if (mx >= 48 && Math.random() < 1 / 21) {
      var opts = [];
      for (var v = 6; v <= mx / 8; v *= 2) opts.push(v);
      if (opts.length) return opts[Math.floor(Math.random() * opts.length)];
    }
    if (!deck.length) refillDeck();
    return deck.pop();
  }

  // ── layout ──────────────────────────────────────────────────────────────
  function measure() {
    var r = field.getBoundingClientRect();
    var size = Math.max(180, Math.min(520, Math.min(r.width, r.height) - 24));
    var gap = Math.max(4, Math.min(10, Math.round(size * 0.022)));
    var cell = Math.floor((size - gap * (SIZE + 1)) / SIZE);
    // Re-derive size from the floored cell so the frame hugs the grid exactly.
    var exact = cell * SIZE + gap * (SIZE + 1);
    geom = { size: exact, cell: cell, gap: gap, pad: gap };
    board.style.width = exact + 'px';
    board.style.height = exact + 'px';
  }

  function cellX(idx) { return geom.pad + (idx % SIZE) * (geom.cell + geom.gap); }
  function cellY(idx) { return geom.pad + Math.floor(idx / SIZE) * (geom.cell + geom.gap); }

  function numFontPx(v) {
    var d = String(v).length;
    var f = d <= 1 ? 0.42 : d === 2 ? 0.38 : d === 3 ? 0.30 : d === 4 ? 0.235 : 0.19;
    return Math.max(10, Math.round(geom.cell * f));
  }

  function layoutSlot(el, idx) {
    el.style.width = geom.cell + 'px';
    el.style.height = geom.cell + 'px';
    el.style.transform = 'translate(' + cellX(idx) + 'px,' + cellY(idx) + 'px)';
  }

  function place(tile, idx) {
    tile.el.style.transform = 'translate(' + cellX(idx) + 'px,' + cellY(idx) + 'px)';
    tile.el.dataset.idx = String(idx);   // keeps the DOM inspectable/testable
  }

  function sizeTile(tile) {
    tile.el.style.width = geom.cell + 'px';
    tile.el.style.height = geom.cell + 'px';
    tile.el.style.fontSize = numFontPx(tile.v) + 'px';
    tile.el.classList.toggle('is-compact', geom.cell < 62);
  }

  function relayout() {
    measure();
    for (var i = 0; i < CELLS; i++) layoutSlot(slots[i], i);
    for (var j = 0; j < CELLS; j++) {
      if (!cells[j]) continue;
      // Suppress the slide transition while resizing — a resize is not a move.
      var el = cells[j].el;
      el.style.transition = 'none';
      sizeTile(cells[j]);
      place(cells[j], j);
      void el.offsetWidth;
      el.style.transition = '';
    }
  }

  // ── tile dom ────────────────────────────────────────────────────────────
  function paint(tile) {
    var p = palette(tile.v);
    tile.el.style.setProperty('--tv-fg', p.fg);
    tile.el.style.setProperty('--tv-bg', p.bg);
    tile.el.style.setProperty('--tv-bd', p.bd);
    tile.el.dataset.v = String(tile.v);
    tile.num.textContent = String(tile.v);
    var band = bandName(tile.v);
    tile.band.textContent = band;
    tile.band.style.display = band ? '' : 'none';
    sizeTile(tile);
  }

  function makeTile(v, idx, isNew) {
    var el = document.createElement('div');
    el.className = 'dc-tile';
    var num = document.createElement('span');
    num.className = 'dc-num';
    var band = document.createElement('span');
    band.className = 'dc-band';
    el.appendChild(num);
    el.appendChild(band);

    var tile = { id: nextId++, v: v, el: el, num: num, band: band };
    paint(tile);
    place(tile, idx);              // set before insertion: no phantom slide
    if (isNew) el.classList.add('is-new');
    board.appendChild(el);
    if (isNew) later(function () { el.classList.remove('is-new'); }, 160);
    return tile;
  }

  function pulse(tile) {
    tile.el.classList.remove('is-merged');
    void tile.el.offsetWidth;
    tile.el.classList.add('is-merged');
    later(function () { tile.el.classList.remove('is-merged'); }, 170);
  }

  /* The apex glow marks the leading fragment. Below 12 the board is still all
     noise and half the tiles tie for the lead — glowing them all just makes
     the grid loud and points at nothing, so the glow starts at 12. */
  function markApex() {
    var mx = maxValue();
    var lit = mx >= 12;
    for (var i = 0; i < CELLS; i++) {
      if (!cells[i]) continue;
      cells[i].el.classList.toggle('is-apex', lit && cells[i].v === mx);
    }
  }

  // ── hud ─────────────────────────────────────────────────────────────────
  function paintNextPreview() {
    var p = palette(nextVal);
    elNext.style.setProperty('--tv-fg', p.fg);
    elNext.style.setProperty('--tv-bg', p.bg);
    elNext.style.setProperty('--tv-bd', p.bd);
    elNext.textContent = String(nextVal);
  }

  function syncHud() {
    score = boardScore();
    elScore.textContent = String(score);
    if (score > best) {
      best = score;
      writeStore(BEST_KEY, best);
    }
    elBest.textContent = String(best);
    paintNextPreview();
  }

  // ── moves ───────────────────────────────────────────────────────────────
  /** Resolve one shift. Returns null if illegal, otherwise a description of
      what happened so the caller can animate and spawn. */
  function resolve(dir, commit) {
    var movedLines = [];
    var absorbed = [];   // tiles that must slide under a survivor and die
    var merged = [];     // survivors that should pulse
    var i, k;

    for (i = 0; i < SIZE; i++) {
      var line = lineCells(dir, i);
      var lineMoved = false;
      for (k = 0; k < SIZE - 1; k++) {
        var a = line[k], b = line[k + 1];
        var ta = cells[a], tb = cells[b];
        if (!tb) continue;
        if (!ta) {
          if (commit) { cells[a] = tb; cells[b] = null; place(tb, a); }
          lineMoved = true;
        } else if (canMerge(ta.v, tb.v)) {
          if (commit) {
            ta.v = ta.v + tb.v;
            paint(ta);
            cells[b] = null;
            place(tb, a);
            tb.el.classList.remove('is-apex');   // must not out-stack its survivor
            tb.el.classList.add('is-doomed');
            absorbed.push(tb);
            merged.push(ta);
          }
          lineMoved = true;
        }
        if (!commit && lineMoved) break;  // legality only needs one witness
      }
      if (lineMoved) movedLines.push(line);
    }

    if (!movedLines.length) return null;
    return { lines: movedLines, absorbed: absorbed, merged: merged };
  }

  function canMove(dir) { return resolve(dir, false) !== null; }

  function anyMove() {
    return canMove('left') || canMove('right') || canMove('up') || canMove('down');
  }

  function shake() {
    board.classList.remove('is-shake');
    void board.offsetWidth;
    board.classList.add('is-shake');
    later(function () { board.classList.remove('is-shake'); }, 200);
  }

  function move(dir) {
    if (!running) return;
    var res = resolve(dir, true);
    if (!res) { shake(); return; }

    // Retire absorbed tiles once their slide has landed.
    res.absorbed.forEach(function (t) {
      later(function () {
        if (t.el.parentNode) t.el.parentNode.removeChild(t.el);
      }, SLIDE_MS + 20);
    });
    res.merged.forEach(pulse);

    // The new fragment enters from the trailing edge of a line that vacated.
    var openings = res.lines
      .map(function (line) { return line[SIZE - 1]; })
      .filter(function (idx) { return !cells[idx]; });

    if (openings.length) {
      var idx = openings[Math.floor(Math.random() * openings.length)];
      cells[idx] = makeTile(nextVal, idx, true);
      nextVal = drawNext();
    }

    markApex();
    syncHud();
    sound(res.merged.length ? 'merge' : 'slide', res.merged);

    if (!anyMove()) later(gameOver, 220);
  }

  // ── audio (WebAudio only, muted by default) ─────────────────────────────
  var audioOn = readStore(AUDIO_KEY, '0') === '1';
  var actx = null, master = null, amb = null;

  // The ambient bed is gated on the same AUDIO OFF/ON control as the blips, and
  // that control is OFF by default. So nothing is built — not even the context —
  // until the player asks for audio; enabling brings the bed in, disabling
  // takes it back out. There is no second toggle.
  function bedTry() {
    if (amb || !audioOn || !actx || !master || !window.VVAmbient) return;
    // Starting against a suspended context is silence that looks like a bug.
    if (actx.state !== 'running') return;
    amb = VVAmbient.create(actx, master, VVAmbient.PRESETS.decode);
    if (amb) amb.start();
  }

  function ensureAudio() {
    if (!audioOn) return;
    if (!actx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        actx = new AC();
        master = actx.createGain();
        master.gain.value = 0.12;
        master.connect(actx.destination);
        actx.addEventListener('statechange', bedTry);
      } catch (e) { actx = null; return; }
    }
    if (actx.state === 'suspended') actx.resume().catch(function () {});
    bedTry();
  }

  function blip(freq, type, peak, dur) {
    if (!audioOn || !actx || actx.state === 'closed') return;
    var t0 = actx.currentTime;
    var osc = actx.createOscillator();
    var g = actx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function sound(kind, merged) {
    if (!audioOn) return;
    ensureAudio();
    if (!actx) return;
    if (actx.state === 'suspended') actx.resume().catch(function () {});
    if (kind === 'merge') {
      var top = 0;
      merged.forEach(function (t) { if (t.v > top) top = t.v; });
      var n = Math.min(8, Math.max(0, tier(top)));
      blip(392 * Math.pow(2, n / 6), 'sine', 0.5, 0.16);
    } else {
      blip(196, 'triangle', 0.22, 0.05);
    }
  }

  function syncAudioBtn() {
    var stateWord = document.getElementById('audio-state');
    if (stateWord) stateWord.textContent = audioOn ? ' On' : ' Off';
    btnAudio.setAttribute('aria-pressed', audioOn ? 'true' : 'false');
    btnAudio.classList.toggle('is-primary', audioOn);
  }

  // ── lifecycle ───────────────────────────────────────────────────────────
  function clearBoard() {
    flushTimers();
    for (var i = 0; i < CELLS; i++) {
      if (cells[i] && cells[i].el.parentNode) cells[i].el.parentNode.removeChild(cells[i].el);
      cells[i] = null;
    }
    // Sweep any element still mid-removal from a previous game.
    var stale = board.querySelectorAll('.dc-tile');
    for (var j = 0; j < stale.length; j++) stale[j].parentNode.removeChild(stale[j]);
  }

  function start() {
    clearBoard();
    refillDeck();
    measure();

    var order = [];
    for (var i = 0; i < CELLS; i++) order.push(i);
    for (var s = order.length - 1; s > 0; s--) {
      var j = Math.floor(Math.random() * (s + 1));
      var t = order[s]; order[s] = order[j]; order[j] = t;
    }
    for (var k = 0; k < 9; k++) {
      if (!deck.length) refillDeck();
      var idx = order[k];
      cells[idx] = makeTile(deck.pop(), idx, true);
    }

    nextVal = drawNext();
    running = true;
    markApex();
    syncHud();
    closeOverlay();
  }

  function gameOver() {
    running = false;
    var mx = maxValue();
    ovTitle.textContent = 'SIGNAL LOST';
    ovSub.textContent = 'No shift resolves. The matrix is saturated.';
    ovStat.hidden = false;
    ovStat.textContent = 'Score ' + score + '  ·  Largest Fragment ' + mx +
                         (bandName(mx) ? ' (' + bandName(mx) + ')' : '');
    ovRules.hidden = true;
    ovLegend.hidden = true;
    ovBtn.textContent = 'Retry';
    openOverlay();
  }

  function openOverlay() {
    ov.classList.add('is-open');
    ovBtn.focus();
  }

  function closeOverlay() {
    ov.classList.remove('is-open');
  }

  // ── input ───────────────────────────────────────────────────────────────
  var KEYS = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    a: 'left', d: 'right', w: 'up', s: 'down',
    A: 'left', D: 'right', W: 'up', S: 'down'
  };

  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var dir = KEYS[e.key];
    if (!dir) return;
    e.preventDefault();          // never on Tab — Tab is not in the map
    move(dir);
  }, { passive: false });

  var drag = null;

  field.addEventListener('pointerdown', function (e) {
    if (!running) return;
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
    try { field.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });

  function endDrag(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.x;
    var dy = e.clientY - drag.y;
    drag = null;
    try { field.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
    else move(dy > 0 ? 'down' : 'up');
  }

  field.addEventListener('pointerup', endDrag);
  field.addEventListener('pointercancel', function () { drag = null; });

  // Keep the page from scrolling under a swipe.
  field.addEventListener('touchmove', function (e) {
    if (e.cancelable) e.preventDefault();
  }, { passive: false });

  ovBtn.addEventListener('click', function () {
    ensureAudio();
    start();
  });

  btnReset.addEventListener('click', function () {
    ensureAudio();
    start();
  });

  btnAudio.addEventListener('click', function () {
    audioOn = !audioOn;
    writeStore(AUDIO_KEY, audioOn ? '1' : '0');
    syncAudioBtn();
    // Only an already-built bed gets setMuted: on the very first enable we want
    // start()'s slow fade-in, not setMuted's quarter-second one.
    var built = !!amb;
    if (audioOn) { ensureAudio(); sound('slide', []); }
    if (built) amb.setMuted(!audioOn);
  });

  // A torn-down game must leave nothing scheduling notes forever.
  window.addEventListener('pagehide', function () {
    if (amb) { amb.stop(); amb = null; }
  });

  // Nothing simulates between turns, so "pause" means: settle the board now,
  // so a hidden tab cannot come back with a half-finished move on screen.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) flushTimers();
  });
  window.addEventListener('blur', function () { drag = null; });

  // ── boot ────────────────────────────────────────────────────────────────
  for (var i = 0; i < CELLS; i++) {
    var slot = document.createElement('div');
    slot.className = 'dc-slot';
    board.appendChild(slot);
    slots.push(slot);
  }

  best = parseInt(readStore(BEST_KEY, '0'), 10);
  if (!isFinite(best) || best < 0) best = 0;
  elBest.textContent = String(best);

  syncAudioBtn();
  measure();
  for (var q = 0; q < CELLS; q++) layoutSlot(slots[q], q);
  nextVal = 1;
  paintNextPreview();

  if (window.ResizeObserver) {
    new ResizeObserver(function () { relayout(); }).observe(field);
  } else {
    window.addEventListener('resize', relayout);
  }
})();
