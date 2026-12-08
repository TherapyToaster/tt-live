/* TT Toaster Carols v1 - therapytoaster.com Home, Christmas 2026.
 * One self-contained script: a floating TOASTER CAROLS play/pause pill plus a
 * generated 8-bit "toaster glitching out" Christmas loop (Web Audio API only:
 * oscillators + a noise drum kit, no audio files, no recordings).
 * Public-domain tunes only: Jingle Bells (Pierpont 1857), Carol of the Bells
 * (Leontovych 1916), Deck the Halls (trad. Welsh), We Wish You a Merry Christmas
 * (trad. English). Original chiptune arrangement.
 *
 * - Sound starts ONLY after a tap/click/Enter/Space. Never autoplays.
 * - Removes itself (renders nothing) after 2026-12-25 23:59:59 America/New_York
 *   = 2026-12-26T04:59:59Z, and also removes itself live if the clock passes it.
 * - Idempotent: guard window.__ttCarols, one root #tt-carols-root, CSS prefix ttcr-.
 * - Plays one thing at a time: pauses other <audio>/<video> that make sound, and
 *   it stops the Home "Vibes" synth (#ttbgm) via its data-ttbgm-stop hook.
 */
(function () {
  'use strict';
  if (window.__ttCarols) return;
  var CUTOFF = Date.UTC(2026, 11, 26, 4, 59, 59); /* 2026-12-26T04:59:59Z */
  var VOL = 0.35;
  var BPM = 120, BEAT = 60 / BPM;

  /* ================= composition (all times in beats) ================= */
  var NN = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midi(s) {
    var m = /^([A-G])([#b]?)(-?\d)$/.exec(s);
    return 12 * (+m[3] + 1) + NN[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  /* "E4:1 E4:.5 r:1" -> [{b,d,m}] (m=null for rest) */
  function seq(str, tr) {
    var out = [], b = 0;
    str.split(/\s+/).forEach(function (tok) {
      if (!tok) return;
      var p = tok.split(':'), d = parseFloat(p[1]);
      if (p[0] !== 'r') out.push({ b: b, d: d, m: midi(p[0]) + (tr || 0) });
      b += d;
    });
    return out;
  }
  var CH = { /* chord = root pitch class, minor? */
    C: [0, 0], F: [5, 0], G: [7, 0], D: [2, 0], A: [9, 0], Em: [4, 1], Gm: [7, 1], Eb: [3, 0], Bb: [10, 0], Dm: [2, 1], Am: [9, 1], Bm: [11, 1]
  };
  var SECTIONS = [
    { n: 'intro', bpb: 4, bars: 2, tonic: 0, ding: 96,
      lead: '', prog: 'C C', arp: [0, 2], drums: 'bells',
      fx: 'riser' },
    { n: 'jingle', bpb: 4, bars: 16, tonic: 0, ding: 96, prog: 'C C C C F F G G C C C C F F G C',
      lead: 'E4:1 E4:1 E4:2  E4:1 E4:1 E4:2  E4:1 G4:1 C4:1.5 D4:.5  E4:4  ' +
            'F4:1 F4:1 F4:1.5 F4:.5  F4:1 E4:1 E4:1 E4:.5 E4:.5  E4:1 D4:1 D4:1 E4:1  D4:2 G4:2  ' +
            'E4:1 E4:1 E4:2  E4:1 E4:1 E4:2  E4:1 G4:1 C4:1.5 D4:.5  E4:4  ' +
            'F4:1 F4:1 F4:1.5 F4:.5  F4:1 E4:1 E4:1 E4:.5 E4:.5  G4:1 G4:1 F4:1 D4:1  C4:4',
      glitch: { 3: 's', 7: 'd', 11: 's', 15: 'dc' }, arp: [8, 16], drums: 'full', drumsFrom: 2 },
    { n: 'carol', bpb: 3, bars: 8, tonic: 7, ding: 91, prog: 'Gm Gm Gm Gm Eb Eb D D',
      lead: 'Bb4:1 A4:.5 Bb4:.5 G4:1  Bb4:1 A4:.5 Bb4:.5 G4:1  Bb4:1 A4:.5 Bb4:.5 G4:1  Bb4:1 A4:.5 Bb4:.5 G4:1  ' +
            'Bb4:1 A4:.5 Bb4:.5 G4:1  Bb4:1 A4:.5 Bb4:.5 G4:1  Bb4:1 A4:.5 Bb4:.5 G4:1  Bb4:1 A4:.5 Bb4:.5 G4:1',
      high: 'r:12  D5:3 D5:3 C5:3 D5:3',
      glitch: { 6: 'sc', 7: 'dc' }, arp: [4, 8], drums: 'waltzSoft', drumsFrom: 4, bass: true },
    { n: 'deck', bpb: 4, bars: 8, tonic: 2, ding: 98, prog: 'D D G D A D G A', tr: 2, ph: 0,
      lead: 'G4:1.5 F4:.5 E4:1 D4:1  C4:1 D4:1 E4:1 C4:1  D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5  C4:1 B3:1 C4:2  ' +
            'G4:1 A4:.5 B4:.5 C5:1 B4:.5 A4:.5  G4:1 A4:.5 G4:.5 F4:1 E4:1  D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5  C4:1 B3:1 C4:2',
      glitch: { 3: 's', 7: 'dc' }, arp: [4, 8], drums: 'full', drumsFrom: 0 },
    { n: 'wish', bpb: 3, bars: 9, tonic: 7, ding: 91, prog: 'G G G C Em Am D G G G' /* 9 bars incl. pickup bar */,
      lead: 'r:2 D4:1  G4:1 G4:.5 A4:.5 G4:.5 F#4:.5  E4:1 E4:1 E4:1  A4:1 A4:.5 B4:.5 A4:.5 G4:.5  F#4:1 D4:1 D4:1  ' +
            'B4:1 B4:.5 C5:.5 B4:.5 A4:.5  G4:1 E4:1 D4:.5 D4:.5  E4:1 A4:1 F#4:1  G4:3',
      glitch: { 4: 's', 8: 'dc' }, arp: null, drums: 'waltz', drumsFrom: 1, wprog: true },
    { n: 'outro', bpb: 4, bars: 1, tonic: 0, ding: 96, prog: 'G', lead: '', arp: null, drums: 'bells', fx: 'tapestop' }
  ];
  /* chord progression for the 3/4 Wish section (bars 0..8): pickup bar, then 8 bars */
  var WISH_PROG = ['G', 'G', 'G', 'C', 'G', 'Em', 'Am', 'D', 'G'];
  SECTIONS[4].prog = WISH_PROG.join(' ');

  var rngSeed = 20261225;
  function rnd() { rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0; return rngSeed / 4294967296; }

  /* compile everything to a sorted list of events {b, k, ...} */
  var EV = [], TOTAL = 0;
  (function compile() {
    var off = 0;
    SECTIONS.forEach(function (S) {
      var bars = S.bars, bpb = S.bpb, len = bars * bpb, tr = S.tr || 0;
      var tonic = 12 * 8 + S.tonic; /* ding pitch class base (octave 7) */
      EV.push({ b: off, k: 'pop' });
      EV.push({ b: off + 0.16, k: 'ding', m: S.ding });
      if (S.fx === 'riser') EV.push({ b: off, k: 'riser', d: len });
      if (S.fx === 'tapestop') EV.push({ b: off + 0.5, k: 'tapestop', d: 2.5 });
      /* sleigh bells: offbeat 8ths, little 16th shakes at bar ends */
      for (var bi = 0; bi < bars; bi++) {
        for (var q = 0; q < bpb; q++) {
          EV.push({ b: off + bi * bpb + q, k: 'bell', v: 0.9 });
          EV.push({ b: off + bi * bpb + q + 0.5, k: 'bell', v: 0.55 });
        }
        if (bi % 4 === 3) { EV.push({ b: off + (bi + 1) * bpb - 0.25, k: 'bell', v: 0.5 }); EV.push({ b: off + (bi + 1) * bpb - 0.75, k: 'bell', v: 0.5 }); }
      }
      /* lead */
      var gl = S.glitch || {};
      seq(S.lead, tr).forEach(function (n) {
        var bar = Math.floor(n.b / bpb);
        var g = gl[bar] || '';
        var ev = { b: off + n.b, k: 'lead', m: n.m, d: n.d, g: g };
        EV.push(ev);
      });
      /* high counter-line (Carol of the Bells) */
      if (S.high) seq(S.high, tr).forEach(function (n) { EV.push({ b: off + n.b, k: 'high', m: n.m, d: n.d }); });
      /* chords: bass + arps */
      var prog = S.prog.split(/\s+/);
      for (var bar2 = 0; bar2 < bars; bar2++) {
        var cn = prog[bar2]; if (!cn) continue;
        var c = CH[cn], root = c[0] + 36 + tr, third = root + (c[1] ? 3 : 4), fifth = root + 7;
        if (S.n === 'deck') { root = CH[cn][0] + 36; third = root + (c[1] ? 3 : 4); fifth = root + 7; } /* deck chords are already named in D major */
        var b0 = off + bar2 * bpb;
        if (S.n === 'wish') { /* oom-pah-pah */
          if (bar2 === 0) continue;
          EV.push({ b: b0, k: 'bass', m: root, d: 0.9 });
          EV.push({ b: b0 + 1, k: 'stab', m: [third + 12, fifth + 12], d: 0.4 });
          EV.push({ b: b0 + 2, k: 'stab', m: [third + 12, fifth + 12], d: 0.4 });
        } else if (S.n === 'carol') {
          if (bar2 >= 4) { EV.push({ b: b0, k: 'bass', m: root, d: 1.6 }); EV.push({ b: b0 + 2, k: 'bass', m: root + 7, d: 0.8 }); }
          else EV.push({ b: b0, k: 'bass', m: root, d: 2.6 });
        } else if (S.n === 'intro' || S.n === 'outro') {
          /* none */
        } else {
          for (var q2 = 0; q2 < 4; q2++) EV.push({ b: b0 + q2, k: 'bass', m: (q2 % 2 ? fifth : root) + 12, d: 0.42 });
        }
        if (S.arp && bar2 >= S.arp[0] && bar2 < S.arp[1] || S.n === 'intro') {
          var pat = [root + 24, third + 24, fifth + 24, root + 36, fifth + 24, third + 24];
          var steps = bpb * 4;
          if (S.n === 'intro') pat = [root + 24, third + 24, fifth + 24, root + 36];
          for (var s = 0; s < steps; s++) {
            if (S.n === 'carol' && s % 2) continue;
            EV.push({ b: b0 + s * 0.25, k: 'arp', m: pat[s % pat.length], d: 0.2, v: (s % 4 === 0) ? 1 : 0.7 });
          }
        }
        /* drums */
        var dm = S.drums, from = S.drumsFrom || 0;
        if (bar2 >= from) {
          if (dm === 'full') {
            EV.push({ b: b0, k: 'kick' }); EV.push({ b: b0 + 2, k: 'kick' });
            if (bar2 % 2) EV.push({ b: b0 + 3.5, k: 'kick' });
            EV.push({ b: b0 + 1, k: 'snare' }); EV.push({ b: b0 + 3, k: 'snare' });
            for (var h = 0; h < 8; h++) EV.push({ b: b0 + h * 0.5 + 0.25, k: 'hat', v: h % 2 ? 1 : 0.6 });
          } else if (dm === 'waltz' || dm === 'waltzSoft') {
            EV.push({ b: b0, k: 'kick' });
            EV.push({ b: b0 + 1, k: 'hat', v: 1 }); EV.push({ b: b0 + 2, k: 'hat', v: 1 });
            if (dm === 'waltz' && bar2 % 2) EV.push({ b: b0 + 2, k: 'snare' });
          }
        }
      }
      off += len;
    });
    TOTAL = off;
    EV.sort(function (a, b) { return a.b - b.b; });
  })();
  var SONG_SECONDS = TOTAL * BEAT;

  /* ================= synth rig (works on live + offline contexts) ================= */
  function makeRig(ctx, vol) {
    var rig = { ctx: ctx };
    var master = ctx.createGain(); master.gain.value = 0;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.16;
    var lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; lp.Q.value = 0.4;
    var mix = ctx.createGain(); mix.gain.value = 1.7;
    mix.connect(lp); lp.connect(comp); comp.connect(master); master.connect(ctx.destination);
    rig.master = master; rig.mix = mix; rig.vol = vol;
    /* bitcrush bus: amplitude quantiser (WaveShaper staircase) */
    var crush = ctx.createWaveShaper(), cv = new Float32Array(4097), lv = 12;
    for (var i = 0; i < cv.length; i++) { var x = i / 2048 - 1; cv[i] = Math.round(x * lv) / lv; }
    crush.curve = cv; crush.oversample = 'none';
    var cg = ctx.createGain(); cg.gain.value = 0.9;
    crush.connect(cg); cg.connect(mix);
    rig.crush = crush;
    /* noise buffer */
    var nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), nd = nb.getChannelData(0), s = 12345;
    for (var j = 0; j < nd.length; j++) { s = (s * 1664525 + 1013904223) >>> 0; nd[j] = s / 2147483648 - 1; }
    rig.noise = nb;
    /* pulse waves */
    function pulse(d) {
      var re = new Float32Array(65), im = new Float32Array(65);
      for (var n = 1; n < 65; n++) re[n] = 2 * Math.sin(n * Math.PI * d) / (n * Math.PI);
      return ctx.createPeriodicWave(re, im);
    }
    rig.w25 = pulse(0.25); rig.w50 = pulse(0.5); rig.w125 = pulse(0.125);
    return rig;
  }
  function tone(rig, t, m, dur, vol, wave, dest, cents, dive) {
    var c = rig.ctx, o = c.createOscillator(), g = c.createGain();
    if (typeof wave === 'string') o.type = wave; else o.setPeriodicWave(wave);
    o.frequency.setValueAtTime(hz(m), t);
    if (cents) o.detune.setValueAtTime(cents, t);
    if (dive) { o.detune.setValueAtTime(cents || 0, t + dur * 0.2); o.detune.linearRampToValueAtTime(-1100, t + dur); }
    var e = t + dur;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    if (dur < 0.24) { g.gain.exponentialRampToValueAtTime(0.0001, e); }
    else { g.gain.exponentialRampToValueAtTime(vol * 0.62, t + 0.2); g.gain.setValueAtTime(vol * 0.62, e - 0.03); g.gain.linearRampToValueAtTime(0.0001, e + 0.012); }
    o.connect(g); g.connect(dest || rig.mix);
    o.start(t); o.stop(e + 0.03);
  }
  function noiseHit(rig, t, dur, type, f, q, vol, dest, off) {
    var c = rig.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = rig.noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q || 0.7;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest || rig.mix);
    s.start(t, off || 0, dur + 0.02);
  }
  var DRUM = {
    kick: function (r, t) {
      var c = r.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g); g.connect(r.mix); o.start(t); o.stop(t + 0.22);
    },
    snare: function (r, t) {
      noiseHit(r, t, 0.13, 'bandpass', 1900, 0.8, 0.2, null, 0.1);
      tone(r, t, 55, 0.07, 0.12, 'triangle');
    },
    hat: function (r, t, v) { noiseHit(r, t, 0.035, 'highpass', 7600, 0.7, 0.05 * (v || 1), null, 0.3); },
    bell: function (r, t, v) { /* sleigh bell: shimmer noise + 3 inharmonic partials, two quick strikes */
      v = v || 1;
      for (var i = 0; i < 2; i++) {
        var tt = t + i * 0.021, vv = v * (i ? 0.55 : 1);
        noiseHit(r, tt, 0.09, 'bandpass', 6300 + i * 700, 3, 0.07 * vv, null, 0.5 + i * 0.1);
        [3520, 5230, 7040].forEach(function (f, k) {
          var c = r.ctx, o = c.createOscillator(), g = c.createGain();
          o.type = 'sine'; o.frequency.value = f * (1 + i * 0.012);
          g.gain.setValueAtTime(0.0001, tt); g.gain.linearRampToValueAtTime(0.012 * vv / (k + 1), tt + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.1);
          o.connect(g); g.connect(r.mix); o.start(tt); o.stop(tt + 0.12);
        });
      }
    },
    pop: function (r, t) { /* toaster lever "ka-chunk" + spring */
      var c = r.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.09);
      g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g); g.connect(r.mix); o.start(t); o.stop(t + 0.14);
      noiseHit(r, t, 0.035, 'lowpass', 1100, 0.7, 0.18, null, 0.2);
      tone(r, t + 0.07, 79, 0.05, 0.05, 'square');
    },
    ding: function (r, t, m) { /* toaster "ding!" */
      var c = r.ctx;
      [[1, 0.2, 1.5], [2.756, 0.07, 0.6], [5.404, 0.03, 0.25]].forEach(function (p) {
        var o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = hz(m) * p[0];
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(p[1], t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
        o.connect(g); g.connect(r.mix); o.start(t); o.stop(t + p[2] + 0.05);
      });
    }
  };
  var STUT_CENTS = [0, -35, 60, -1200, 25, -70, 1200, -15];
  function playEv(rig, ev, t) {
    switch (ev.k) {
      case 'lead': {
        var g = ev.g || '', crush = g.indexOf('c') > -1, dest = crush ? rig.crush : rig.mix, d = ev.d * BEAT * 0.97;
        if (g.indexOf('s') > -1) { /* detune stutter: retrigger the note in 1/8-beat slices, each slice pitched differently */
          var n = Math.max(2, Math.round(ev.d * 4)), sl = BEAT / 2;
          for (var i = 0; i < Math.min(n, 16); i++) tone(rig, t + i * sl * 0.5, ev.m, sl * 0.42, 0.2 * (1 - i / 24), rig.w25, rig.crush, STUT_CENTS[i % 8]);
        } else tone(rig, t, ev.m, d, 0.19, rig.w25, dest, 0, g.indexOf('d') > -1);
        break; }
      case 'high': tone(rig, t, ev.m, ev.d * BEAT * 0.95, 0.07, 'triangle'); break;
      case 'bass': tone(rig, t, ev.m, ev.d * BEAT, 0.3, 'triangle'); break;
      case 'stab': ev.m.forEach(function (m) { tone(rig, t, m, ev.d * BEAT, 0.07, rig.w25); }); break;
      case 'arp': tone(rig, t, ev.m, ev.d * BEAT, 0.055 * ev.v, rig.w125); break;
      case 'kick': DRUM.kick(rig, t); break;
      case 'snare': DRUM.snare(rig, t); break;
      case 'hat': DRUM.hat(rig, t, ev.v); break;
      case 'bell': DRUM.bell(rig, t, ev.v); break;
      case 'pop': DRUM.pop(rig, t); break;
      case 'ding': DRUM.ding(rig, t, ev.m); break;
      case 'riser': { /* rising glitchy chirp-run into the first tune */
        var steps = 16, sp = ev.d * BEAT / steps;
        for (var j = 0; j < steps; j++) tone(rig, t + j * sp, 72 + (j % 4) * 4 + Math.floor(j / 4) * 3, sp * 0.8, 0.06, rig.w125, rig.crush, (j % 3) * 40 - 40);
        break; }
      case 'tapestop': { /* toaster winds down, then dings back to the top of the loop */
        var c = rig.ctx, o = c.createOscillator(), g2 = c.createGain();
        o.type = 'square'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(40, t + ev.d * BEAT);
        g2.gain.setValueAtTime(0.07, t); g2.gain.exponentialRampToValueAtTime(0.0001, t + ev.d * BEAT);
        o.connect(g2); g2.connect(rig.crush); o.start(t); o.stop(t + ev.d * BEAT + 0.05);
        break; }
    }
  }

  /* ================= live player ================= */
  var ctx = null, rig = null, timer = null, idx = 0, loopT0 = 0, playing = false, destroyed = false, suspendTO = 0;
  var LOOK = 2.2;
  function pump() {
    if (!ctx || !playing) return;
    var horizon = ctx.currentTime + LOOK, now = ctx.currentTime;
    var guard = 0;
    for (;;) {
      var ev = EV[idx], t = loopT0 + ev.b * BEAT;
      if (t > horizon || guard++ > 4000) break;
      if (t >= now - 0.05) { try { playEv(rig, ev, t); } catch (e) { } }
      idx++;
      if (idx >= EV.length) { idx = 0; loopT0 += TOTAL * BEAT; }
    }
  }
  function pauseOthers() {
    var l = document.querySelectorAll('audio,video');
    for (var i = 0; i < l.length; i++) {
      var m = l[i];
      try {
        if (m.paused) continue;
        if (m.tagName === 'VIDEO' && (m.muted || m.volume === 0)) continue; /* silent background videos keep running */
        m.pause();
      } catch (e) { }
    }
  }
  function ui() {
    if (!btn) return;
    btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    root.className = playing ? 'ttcr-on' : '';
    btn.title = playing ? 'Pause Toaster Carols' : 'Play Toaster Carols (Christmas music)';
  }
  function play() {
    if (destroyed || playing) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    pauseOthers();
    clearTimeout(suspendTO);
    try {
      if (!ctx) {
        ctx = new AC();
        rig = makeRig(ctx, VOL);
        idx = 0; loopT0 = ctx.currentTime + 0.12;
      }
      var r = ctx.resume && ctx.resume();
      if (r && r.catch) r.catch(function () { });
      rig.master.gain.cancelScheduledValues(ctx.currentTime);
      rig.master.gain.setValueAtTime(rig.master.gain.value, ctx.currentTime);
      rig.master.gain.linearRampToValueAtTime(VOL, ctx.currentTime + 0.15);
      playing = true;
      clearInterval(timer); timer = setInterval(pump, 150); pump();
    } catch (e) { playing = false; }
    ui();
  }
  function pause() {
    if (!playing) return;
    playing = false; ui();
    try {
      var t = ctx.currentTime;
      rig.master.gain.cancelScheduledValues(t);
      rig.master.gain.setValueAtTime(rig.master.gain.value, t);
      rig.master.gain.linearRampToValueAtTime(0, t + 0.12);
      suspendTO = setTimeout(function () { if (!playing && ctx && ctx.suspend) ctx.suspend(); }, 220);
    } catch (e) { }
  }
  function toggle() { playing ? pause() : play(); }

  function renderOffline(seconds, startBeat) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, sr = 44100;
    var oc = new OAC(2, Math.ceil(sr * seconds), sr), r = makeRig(oc, VOL), sb = startBeat || 0, endB = sb + seconds / BEAT;
    r.master.gain.value = VOL;
    for (var loop = 0; loop < 3; loop++) {
      for (var i = 0; i < EV.length; i++) {
        var b = EV[i].b + loop * TOTAL;
        if (b < sb - 0.0001 || b >= endB) continue;
        playEv(r, EV[i], (b - sb) * BEAT);
      }
    }
    return oc.startRendering();
  }

  /* ================= UI ================= */
  var root = null, btn = null;
  var CSS = '' +
    '#tt-carols-root{position:fixed;z-index:9985;left:50%;bottom:18px;transform:translateX(-50%);margin:0;padding:0;pointer-events:none;font:700 13px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '#tt-carols-root *{box-sizing:border-box}' +
    '#tt-carols-root .ttcr-btn{pointer-events:auto;position:relative;display:inline-flex;align-items:center;gap:9px;margin:0;padding:6px 14px 6px 10px;min-height:40px;background:#000;color:#FFD400;border:2px solid #FFD400;border-radius:999px;font:inherit;font-size:13px;letter-spacing:.09em;text-transform:uppercase;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;box-shadow:-2px 0 0 #FF2D55,2px 0 0 #00E5FF,0 6px 18px rgba(0,0,0,.55);text-shadow:-1px 0 #FF2D55,1px 0 #00E5FF}' +
    '#tt-carols-root .ttcr-btn:hover{background:#140f00}' +
    '#tt-carols-root .ttcr-btn:focus-visible{outline:3px solid #fff;outline-offset:3px}' +
    '#tt-carols-root .ttcr-ic{display:block;width:26px;height:22px;flex:none;filter:drop-shadow(-1px 0 0 #00E5FF) drop-shadow(1px 0 0 #FF2D55)}' +
    '#tt-carols-root .ttcr-tx{display:block;position:relative}' +
    '#tt-carols-root .ttcr-st{display:grid;place-items:center;width:20px;height:20px;flex:none;border-radius:50%;background:#FFD400;color:#000;text-shadow:none}' +
    '#tt-carols-root .ttcr-st i{display:block;width:0;height:0;border-style:solid;border-width:5px 0 5px 8px;border-color:transparent transparent transparent #000;margin-left:2px}' +
    '#tt-carols-root.ttcr-on .ttcr-st i{width:8px;height:10px;border:0;margin:0;background:linear-gradient(90deg,#000 0 3px,transparent 3px 5px,#000 5px 8px)}' +
    '#tt-carols-root .ttcr-eq{display:none;align-items:flex-end;gap:2px;height:14px;flex:none}' +
    '#tt-carols-root .ttcr-eq b{display:block;width:3px;height:6px;background:#FFD400;box-shadow:-1px 0 #FF2D55,1px 0 #00E5FF}' +
    '#tt-carols-root.ttcr-on .ttcr-eq{display:inline-flex}' +
    '#tt-carols-root.ttcr-on .ttcr-eq b:nth-child(1){animation:ttcr-eq 0.55s steps(4) infinite}' +
    '#tt-carols-root.ttcr-on .ttcr-eq b:nth-child(2){animation:ttcr-eq 0.43s steps(4) infinite .1s}' +
    '#tt-carols-root.ttcr-on .ttcr-eq b:nth-child(3){animation:ttcr-eq 0.67s steps(4) infinite .2s}' +
    '@keyframes ttcr-eq{0%{height:3px}50%{height:14px}100%{height:5px}}' +
    '#tt-carols-root .ttcr-btn{animation:ttcr-glitch 5.5s steps(1) infinite}' +
    '#tt-carols-root.ttcr-on .ttcr-btn{animation:ttcr-glitch 2.2s steps(1) infinite}' +
    '@keyframes ttcr-glitch{0%,92%,100%{transform:none;clip-path:none}93%{transform:translate(-2px,0);clip-path:inset(0 0 55% 0)}94%{transform:translate(2px,0);clip-path:inset(45% 0 0 0)}95%{transform:translate(0,0);clip-path:none}97%{transform:translate(1px,-1px)}}' +
    '@media (min-width:821px) and (max-width:1199px){#tt-carols-root{left:auto;right:134px;bottom:16px;transform:none}}' +
    '@media (max-width:820px){#tt-carols-root{left:auto;right:12px;bottom:calc(92px + env(safe-area-inset-bottom,0px));transform:none}}' +
    '@media (max-width:600px){#tt-carols-root{bottom:calc(144px + env(safe-area-inset-bottom,0px))}#tt-carols-root .ttcr-btn{font-size:12px;letter-spacing:.07em;min-height:44px}}' +
    '@media (prefers-reduced-motion:reduce){#tt-carols-root .ttcr-btn,#tt-carols-root.ttcr-on .ttcr-btn,#tt-carols-root.ttcr-on .ttcr-eq b{animation:none!important}#tt-carols-root.ttcr-on .ttcr-eq b:nth-child(1){height:10px}#tt-carols-root.ttcr-on .ttcr-eq b:nth-child(2){height:14px}#tt-carols-root.ttcr-on .ttcr-eq b:nth-child(3){height:7px}}';
  /* tiny toaster wearing a Santa hat (inline SVG, 26x22) */
  var ICON = '<svg class="ttcr-ic" viewBox="0 0 26 22" aria-hidden="true" focusable="false">' +
    '<rect x="2.5" y="10.5" width="19" height="10" rx="3" fill="#FFD400"/>' +
    '<rect x="5.5" y="12.3" width="5.2" height="1.8" rx=".6" fill="#000"/><rect x="13.3" y="12.3" width="5.2" height="1.8" rx=".6" fill="#000"/>' +
    '<rect x="21.4" y="13.4" width="2.6" height="2.4" rx="1" fill="#fff"/>' +
    '<rect x="5" y="17" width="12" height="1.6" rx=".8" fill="#000" opacity=".28"/>' +
    '<path d="M4.4 10.6 C5.2 5.2 10.8 1.6 17.4 4.2 L19.4 10.6 Z" fill="#E10B22"/>' +
    '<rect x="3.2" y="8.9" width="17.6" height="3" rx="1.5" fill="#fff"/>' +
    '<circle cx="18.6" cy="3.6" r="2.3" fill="#fff"/></svg>';

  function mount() {
    if (destroyed || document.getElementById('tt-carols-root')) return;
    var st = document.createElement('style'); st.id = 'tt-carols-css'; st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
    root = document.createElement('div'); root.id = 'tt-carols-root';
    root.innerHTML = '<button type="button" class="ttcr-btn" aria-pressed="false" aria-label="Toaster Carols Christmas music" data-ttbgm-stop="1">' +
      ICON + '<span class="ttcr-tx">Toaster Carols</span><span class="ttcr-eq" aria-hidden="true"><b></b><b></b><b></b></span><span class="ttcr-st" aria-hidden="true"><i></i></span></button>';
    document.body.appendChild(root); /* on <body> so position:fixed is never trapped by a transformed Squarespace wrapper */
    btn = root.firstChild;
    btn.addEventListener('click', function () { toggle(); });
    ui();
  }
  function destroy() {
    if (destroyed) return;
    destroyed = true; pause();
    clearInterval(timer);
    document.removeEventListener('play', onOtherPlay, true);
    document.removeEventListener('click', onVibesClick, true);
    try { if (root && root.parentNode) root.parentNode.removeChild(root); } catch (e) { }
    try { var s = document.getElementById('tt-carols-css'); if (s) s.parentNode.removeChild(s); } catch (e) { }
    setTimeout(function () { try { if (ctx && ctx.close) ctx.close(); } catch (e) { } }, 400);
  }
  /* one sound at a time: another audible player starting, or the Home Vibes pill, pauses the carols */
  function onOtherPlay(e) {
    var t = e.target;
    if (!playing || !t || (t.tagName !== 'AUDIO' && t.tagName !== 'VIDEO')) return;
    if (t.tagName === 'VIDEO' && (t.muted || t.volume === 0)) return;
    pause();
  }
  function onVibesClick(e) {
    var t = e.target;
    if (playing && t && t.closest && t.closest('#ttbgm')) pause();
  }

  window.__ttCarols = {
    version: 1, cutoff: CUTOFF, bpm: BPM, songSeconds: SONG_SECONDS, songBeats: TOTAL, volume: VOL,
    play: play, pause: pause, toggle: toggle, destroy: destroy,
    isPlaying: function () { return playing; },
    renderOffline: renderOffline
  };

  if (Date.now() > CUTOFF) { destroyed = true; return; } /* after Christmas Day: render nothing */
  document.addEventListener('play', onOtherPlay, true);
  document.addEventListener('click', onVibesClick, true);
  var left = CUTOFF - Date.now();
  if (left < 2147483000) setTimeout(destroy, left + 1000);
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
