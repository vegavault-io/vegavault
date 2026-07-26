/* ============================================================================
   VEGA VAULT ARCADE — generative ambient bed
   ----------------------------------------------------------------------------
   A shared, tiny music engine. Every game gets a distinct CONFIG, not a
   distinct file: one place to fix the sound, six different results.

   WHY GENERATIVE AND NOT A TRACK. "Public domain" and "unique" pull against
   each other — a genuinely public-domain track is by definition one somebody
   else already made and everybody else can use. Synthesis sidesteps it: this
   is our own output, carries no licence, is literally never the same twice
   (the note choices are random walks over a scale), and costs 0 bytes against
   an arcade that is 138 KB in total. It also matches how TONES already makes
   sound, so the arcade has one audio story rather than two.

   USAGE
     var amb = VVAmbient.create(ctx, master, VVAmbient.PRESETS.petri);
     amb.start();                 // after the first user gesture
     amb.setMuted(true);          // follows the game's own mute
     amb.stop();                  // on teardown

   The caller owns the AudioContext and the master gain. This module never
   creates a context — autoplay policy means only a gesture handler may do
   that, and that is the game's job, not ours.
   ========================================================================== */

(function (root) {
  'use strict';

  // Equal temperament from a root. Scales are semitone offsets; staying on a
  // scale is what keeps a random walk from sounding like a fault condition.
  function hz(rootHz, semitones) {
    return rootHz * Math.pow(2, semitones / 12);
  }

  var SCALES = {
    // Minor pentatonic — no semitone clashes, so any two notes sound intentional.
    pentMinor: [0, 3, 5, 7, 10],
    // Lydian-ish, open and unresolved. Reads as "vast".
    lydian:    [0, 2, 4, 7, 9, 11],
    // Dorian: minor but not mournful. Warm rather than sad.
    dorian:    [0, 2, 3, 5, 7, 9, 10],
    // Whole tone: no leading tone at all, so it never resolves. Unmoored.
    whole:     [0, 2, 4, 6, 8, 10],
    // Just fifths and octaves. Hollow, architectural.
    hollow:    [0, 7, 12, 19]
  };

  /* Per-game character. Everything a game may want to differ, differs here. */
  var PRESETS = {
    // Warm, wet, biological. Slow and unhurried — you are watching a culture.
    petri: {
      root: 110.00, scale: SCALES.dorian, octaves: [0, 12, 24],
      padWave: 'sine', padVoices: 3, padDetune: 6, padGain: 0.20,
      filterBase: 420, filterSweep: 260, filterRate: 0.035,
      noteWave: 'sine', noteGain: 0.075, noteAttack: 0.9, noteRelease: 3.4,
      minGap: 3.2, maxGap: 7.5, noise: 0.010, noiseFilter: 700, drift: 0.5
    },
    // Sparse, resonant, expectant. Must leave room for the five tones —
    // deliberately thin and low so it never competes with the phrase.
    tones: {
      root: 87.31, scale: SCALES.lydian, octaves: [0, 12],
      padWave: 'triangle', padVoices: 2, padDetune: 4, padGain: 0.13,
      filterBase: 340, filterSweep: 180, filterRate: 0.022,
      noteWave: 'sine', noteGain: 0.050, noteAttack: 1.4, noteRelease: 5.0,
      minGap: 6.0, maxGap: 12.0, noise: 0.006, noiseFilter: 500, drift: 0.3
    },
    // Mechanical and cold. Low pulse like a machine idling under load.
    cipher: {
      root: 73.42, scale: SCALES.pentMinor, octaves: [0, 12],
      padWave: 'sawtooth', padVoices: 2, padDetune: 9, padGain: 0.11,
      filterBase: 240, filterSweep: 150, filterRate: 0.05,
      noteWave: 'triangle', noteGain: 0.055, noteAttack: 0.35, noteRelease: 2.2,
      minGap: 2.6, maxGap: 6.0, noise: 0.013, noiseFilter: 340, drift: 0.4,
      pulse: { rate: 0.72, gain: 0.055, freq: 46 }
    },
    // Minimal and digital. Short, clean, widely spaced — a quiet terminal.
    decode: {
      root: 98.00, scale: SCALES.pentMinor, octaves: [12, 24],
      padWave: 'sine', padVoices: 2, padDetune: 3, padGain: 0.10,
      filterBase: 520, filterSweep: 200, filterRate: 0.028,
      noteWave: 'triangle', noteGain: 0.045, noteAttack: 0.02, noteRelease: 1.6,
      minGap: 3.8, maxGap: 9.0, noise: 0.004, noiseFilter: 900, drift: 0.25
    },
    // Deep building hum: fluorescent ballast, distant air handling. The noise
    // bed carries this one, not the notes.
    stacks: {
      root: 61.74, scale: SCALES.hollow, octaves: [0, 12],
      padWave: 'sawtooth', padVoices: 3, padDetune: 5, padGain: 0.15,
      filterBase: 180, filterSweep: 90, filterRate: 0.017,
      noteWave: 'sine', noteGain: 0.042, noteAttack: 1.8, noteRelease: 5.5,
      minGap: 7.0, maxGap: 15.0, noise: 0.030, noiseFilter: 260, drift: 0.6,
      hum: { freq: 100, gain: 0.020 }
    },
    // Cold, wide, unresolved. Whole-tone so nothing ever arrives.
    debris: {
      root: 65.41, scale: SCALES.whole, octaves: [0, 12, 24],
      padWave: 'triangle', padVoices: 3, padDetune: 7, padGain: 0.14,
      filterBase: 300, filterSweep: 240, filterRate: 0.012,
      noteWave: 'sine', noteGain: 0.052, noteAttack: 2.2, noteRelease: 6.5,
      minGap: 5.5, maxGap: 12.0, noise: 0.016, noiseFilter: 420, drift: 0.7
    }
  };

  function create(ctx, destination, cfg) {
    if (!ctx || !cfg) return null;

    var bus = ctx.createGain();
    bus.gain.value = 0;                    // faded in by start()
    bus.connect(destination || ctx.destination);

    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cfg.filterBase;
    lp.Q.value = 0.7;
    lp.connect(bus);

    var live = [];      // continuous nodes, stopped on stop()
    var timer = null;
    var running = false;
    var muted = false;
    var lfoPhase = Math.random() * Math.PI * 2;
    var lfoTimer = null;

    function track(node) { live.push(node); return node; }

    /* ── the pad: continuous detuned voices, the floor of the whole bed ── */
    function buildPad() {
      for (var v = 0; v < cfg.padVoices; v++) {
        var o = ctx.createOscillator();
        o.type = cfg.padWave;
        // Spread voices across the configured octaves so the pad has depth
        // rather than being one thick unison.
        var oct = cfg.octaves[v % cfg.octaves.length];
        o.frequency.value = hz(cfg.root, oct);
        o.detune.value = (v - (cfg.padVoices - 1) / 2) * cfg.padDetune;
        var g = ctx.createGain();
        g.gain.value = cfg.padGain / cfg.padVoices;
        o.connect(g); g.connect(lp);
        o.start();
        track(o); track(g);
      }

      if (cfg.hum) {
        // A mains-ish hum for rooms that should feel electrically alive.
        var h = ctx.createOscillator();
        h.type = 'sine';
        h.frequency.value = cfg.hum.freq;
        var hg = ctx.createGain();
        hg.gain.value = cfg.hum.gain;
        h.connect(hg); hg.connect(bus);
        h.start();
        track(h); track(hg);
      }

      if (cfg.pulse) {
        // A slow machine pulse: a low sine gated by an LFO on its gain.
        var p = ctx.createOscillator();
        p.type = 'sine';
        p.frequency.value = cfg.pulse.freq;
        var pg = ctx.createGain();
        pg.gain.value = 0;
        var lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = cfg.pulse.rate;
        var lfoAmp = ctx.createGain();
        lfoAmp.gain.value = cfg.pulse.gain / 2;
        var off = ctx.createConstantSource();
        off.offset.value = cfg.pulse.gain / 2;
        lfo.connect(lfoAmp); lfoAmp.connect(pg.gain);
        off.connect(pg.gain);
        p.connect(pg); pg.connect(lp);
        p.start(); lfo.start(); off.start();
        track(p); track(pg); track(lfo); track(lfoAmp); track(off);
      }
    }

    /* ── noise bed: air, room tone, the sound of a space being a space ── */
    function buildNoise() {
      if (!cfg.noise) return;
      var len = Math.floor(ctx.sampleRate * 2);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      // Brown-ish noise: integrated white, which sits far lower than white and
      // reads as air rather than hiss.
      var last = 0;
      for (var i = 0; i < len; i++) {
        var w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      var nf = ctx.createBiquadFilter();
      nf.type = 'lowpass';
      nf.frequency.value = cfg.noiseFilter;
      var ng = ctx.createGain();
      ng.gain.value = cfg.noise;
      src.connect(nf); nf.connect(ng); ng.connect(bus);
      src.start();
      track(src); track(nf); track(ng);
    }

    /* ── melodic voice: a random walk over the scale, sparsely ──────────── */
    function note() {
      if (!running) return;
      var t = ctx.currentTime;
      var deg = cfg.scale[Math.floor(Math.random() * cfg.scale.length)];
      var oct = cfg.octaves[Math.floor(Math.random() * cfg.octaves.length)];
      var f = hz(cfg.root, deg + oct + 12);

      var o = ctx.createOscillator();
      o.type = cfg.noteWave;
      o.frequency.value = f;
      // A touch of detune per note so repeats are never quite identical.
      o.detune.value = (Math.random() * 2 - 1) * 7;

      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(cfg.noteGain, t + cfg.noteAttack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + cfg.noteAttack + cfg.noteRelease);

      var f2 = ctx.createBiquadFilter();
      f2.type = 'lowpass';
      f2.frequency.value = cfg.filterBase * 2.2;

      o.connect(f2); f2.connect(g); g.connect(bus);
      o.start(t);
      o.stop(t + cfg.noteAttack + cfg.noteRelease + 0.1);
      // Disconnect on ended or the graph grows without bound over a long
      // session — the classic WebAudio leak.
      o.onended = function () {
        try { o.disconnect(); f2.disconnect(); g.disconnect(); } catch (e) {}
      };

      schedule();
    }

    function schedule() {
      if (!running) return;
      var gap = cfg.minGap + Math.random() * (cfg.maxGap - cfg.minGap);
      timer = setTimeout(note, gap * 1000);
    }

    /* ── slow filter drift: the bed must never sit still ─────────────────── */
    function drift() {
      if (!running) return;
      lfoPhase += cfg.filterRate * 0.6;
      var target = cfg.filterBase + Math.sin(lfoPhase) * cfg.filterSweep;
      try {
        lp.frequency.setTargetAtTime(Math.max(60, target), ctx.currentTime, 1.2);
      } catch (e) {}
      lfoTimer = setTimeout(drift, 600);
    }

    return {
      start: function () {
        if (running) return;
        running = true;
        buildPad();
        buildNoise();
        // Long fade-in: an ambient bed that arrives abruptly announces itself,
        // which is the opposite of the job.
        var t = ctx.currentTime;
        bus.gain.cancelScheduledValues(t);
        bus.gain.setValueAtTime(0.0001, t);
        bus.gain.exponentialRampToValueAtTime(muted ? 0.0001 : 1, t + 4.0);
        schedule();
        drift();
      },
      setMuted: function (m) {
        muted = !!m;
        var t = ctx.currentTime;
        bus.gain.cancelScheduledValues(t);
        bus.gain.setTargetAtTime(muted ? 0.0001 : 1, t, 0.25);
      },
      isMuted: function () { return muted; },
      stop: function () {
        running = false;
        if (timer) { clearTimeout(timer); timer = null; }
        if (lfoTimer) { clearTimeout(lfoTimer); lfoTimer = null; }
        var t = ctx.currentTime;
        try {
          bus.gain.cancelScheduledValues(t);
          bus.gain.setTargetAtTime(0.0001, t, 0.3);
        } catch (e) {}
        // Let the fade finish before tearing the graph down, or stopping
        // clicks audibly.
        setTimeout(function () {
          for (var i = 0; i < live.length; i++) {
            try { if (live[i].stop) live[i].stop(); } catch (e) {}
            try { live[i].disconnect(); } catch (e) {}
          }
          live.length = 0;
        }, 700);
      }
    };
  }

  root.VVAmbient = { create: create, PRESETS: PRESETS, SCALES: SCALES };
})(window);
