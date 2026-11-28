/*! tt-ttdg-fx — Daily Glitch card background + toaster-pop SFX for therapytoaster.com Home.
   Background modes (window.ttTtdgFx.set / ?ttdgbg=): crt (default), coil, drift.
   Pop sound plays only on a #ttdg-pop tap (never autoplay). prefers-reduced-motion: static bg, sound still on tap.
*/
(function (W, D) {
  if (W.ttTtdgFxOk) return;
  W.ttTtdgFxOk = 1;
  var P = (location.pathname || '/').replace(/\/+$/, '');
  if (P !== '' && P !== '/home' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;

  var YEL = '#FFD400', MODES = { crt: 1, coil: 1, drift: 1 };
  var mqReduce = W.matchMedia('(prefers-reduced-motion: reduce)');
  var ac = null, box = null, fx = null, mode = 'crt';

  function $(s, r) { return (r || D).querySelector(s); }

  function wanted() {
    try {
      var q = new URLSearchParams(location.search).get('ttdgbg');
      if (q && MODES[q]) return q;
    } catch (e) {}
    if (W.ttTtdgBg && MODES[W.ttTtdgBg]) return W.ttTtdgBg;
    return 'crt';
  }

  function css() {
    if ($('#tt-ttdg-fx-css')) return;
    var s = D.createElement('style');
    s.id = 'tt-ttdg-fx-css';
    s.textContent =
      '#tt-notice .ttdg-box{background:#07080c!important}' +
      '#tt-notice .ttdg-box>.ttdg-tape,#tt-notice .ttdg-box>.ttdg-hd,#tt-notice .ttdg-box>.ttdg-main,#tt-notice .ttdg-box>.ttdg-ctl,#tt-notice .ttdg-box>.ttdg-bonus,#tt-notice .ttdg-box>.ttdg-scan{position:relative;z-index:2}' +
      '#tt-notice .ttdg-box>.ttdg-scan{z-index:3}' +
      '#tt-notice .ttdg-fx{position:absolute;inset:0;z-index:0;pointer-events:none;overflow:hidden;border-radius:inherit}' +
      '#tt-notice .ttdg-fx>*{position:absolute;inset:0;pointer-events:none}' +
      /* shared dark field + edge vignette so quote text stays readable */
      '#tt-notice .ttdg-fx-base{background:radial-gradient(120% 80% at 50% 120%,rgba(255,212,0,.10),transparent 42%),radial-gradient(80% 70% at 100% 0,rgba(0,240,255,.07),transparent 50%),radial-gradient(70% 70% at 0 0,rgba(255,40,60,.07),transparent 50%),linear-gradient(180deg,#0b0d14 0%,#07080c 55%,#120c00 100%)}' +
      '#tt-notice .ttdg-fx-vig{background:radial-gradient(70% 80% at 40% 45%,rgba(0,0,0,.15),rgba(0,0,0,.55) 100%);}' +
      /* CRT / VHS (default) */
      '#tt-notice .ttdg-fx-bands{background:repeating-linear-gradient(180deg,transparent 0 28px,rgba(0,240,255,.045) 28px 30px,transparent 30px 62px,rgba(255,40,60,.04) 62px 64px,transparent 64px 98px,rgba(255,212,0,.05) 98px 101px);background-size:100% 200%;animation:ttdgBands 18s linear infinite;opacity:.85}' +
      '#tt-notice .ttdg-fx-lines{background:repeating-linear-gradient(0deg,rgba(255,255,255,.05) 0 1px,transparent 1px 3px);opacity:.55}' +
      '#tt-notice .ttdg-fx-sweep{background:linear-gradient(180deg,transparent 0,rgba(255,212,0,.07) 48%,rgba(255,255,255,.10) 50%,rgba(0,240,255,.06) 52%,transparent 100%);background-size:100% 220%;animation:ttdgSweep 7.5s ease-in-out infinite;opacity:.8}' +
      '#tt-notice .ttdg-fx-tear{height:9%;top:auto;bottom:32%;background:linear-gradient(90deg,rgba(0,240,255,.18),rgba(255,212,0,.08),rgba(255,40,60,.16));mix-blend-mode:screen;opacity:0;animation:ttdgTear 9s steps(2,end) infinite}' +
      /* neon grid + coil */
      '#tt-notice .ttdg-fx-grid{background-image:linear-gradient(rgba(255,212,0,.13) 1px,transparent 1px),linear-gradient(90deg,rgba(255,212,0,.13) 1px,transparent 1px);background-size:36px 36px;background-position:0 0;transform:perspective(420px) rotateX(58deg) translateY(28%) scale(1.6);transform-origin:50% 100%;mask-image:linear-gradient(180deg,transparent 0%,#000 45%,#000 100%);-webkit-mask-image:linear-gradient(180deg,transparent 0%,#000 45%,#000 100%);animation:ttdgGrid 16s linear infinite;opacity:.55}' +
      '#tt-notice .ttdg-fx-coil{background:radial-gradient(ellipse 80% 35% at 50% 112%,rgba(255,212,0,.28),rgba(255,120,0,.08) 42%,transparent 70%),repeating-radial-gradient(ellipse 70% 22% at 50% 118%,rgba(255,212,0,.0) 0 10px,rgba(255,212,0,.16) 12px,rgba(255,80,0,.0) 18px);animation:ttdgCoil 3.6s ease-in-out infinite;opacity:.9}' +
      /* drifting toast + skulls */
      '#tt-notice .ttdg-fx-drift i{position:absolute;display:block;opacity:.11;color:#FFD400;filter:drop-shadow(-2px 0 #0ff) drop-shadow(2px 0 #ff283c);animation:ttdgDrift linear infinite}' +
      '#tt-notice .ttdg-fx[data-mode="crt"] .ttdg-fx-grid,#tt-notice .ttdg-fx[data-mode="crt"] .ttdg-fx-coil,#tt-notice .ttdg-fx[data-mode="crt"] .ttdg-fx-drift{display:none}' +
      '#tt-notice .ttdg-fx[data-mode="coil"] .ttdg-fx-bands,#tt-notice .ttdg-fx[data-mode="coil"] .ttdg-fx-sweep,#tt-notice .ttdg-fx[data-mode="coil"] .ttdg-fx-tear,#tt-notice .ttdg-fx[data-mode="coil"] .ttdg-fx-drift{display:none}' +
      '#tt-notice .ttdg-fx[data-mode="drift"] .ttdg-fx-grid,#tt-notice .ttdg-fx[data-mode="drift"] .ttdg-fx-coil,#tt-notice .ttdg-fx[data-mode="drift"] .ttdg-fx-tear,#tt-notice .ttdg-fx[data-mode="drift"] .ttdg-fx-bands{display:none}' +
      '@keyframes ttdgBands{to{background-position:0 100%}}' +
      '@keyframes ttdgSweep{0%,100%{background-position:0 -10%}50%{background-position:0 110%}}' +
      '@keyframes ttdgTear{0%,86%,100%{opacity:0;transform:translate(0,0)}88%{opacity:.55;transform:translate(6px,0)}90%{opacity:.2;transform:translate(-8px,3px)}92%{opacity:.4;transform:translate(3px,-2px)}94%{opacity:0}}' +
      '@keyframes ttdgGrid{to{background-position:0 36px}}' +
      '@keyframes ttdgCoil{0%,100%{opacity:.7;filter:brightness(1)}50%{opacity:1;filter:brightness(1.25)}}' +
      '@keyframes ttdgDrift{0%{transform:translate(-10%,8%) rotate(0deg)}100%{transform:translate(110%,-18%) rotate(22deg)}}' +
      '@media (prefers-reduced-motion:reduce){' +
        '#tt-notice .ttdg-fx-bands,#tt-notice .ttdg-fx-sweep,#tt-notice .ttdg-fx-tear,#tt-notice .ttdg-fx-grid,#tt-notice .ttdg-fx-coil,#tt-notice .ttdg-fx-drift i{animation:none!important}' +
        '#tt-notice .ttdg-fx-coil{opacity:.85;filter:none}' +
        '#tt-notice .ttdg-fx-bands{background-position:0 0}' +
      '}';
    (D.head || D.documentElement).appendChild(s);
  }

  function toastSvg() {
    return '<svg viewBox="0 0 32 36" width="32" height="36" fill="currentColor" aria-hidden="true"><rect x="6" y="8" width="20" height="24" rx="6"/><rect x="10" y="2" width="12" height="10" rx="5"/></svg>';
  }
  function skullSvg() {
    return '<svg viewBox="0 0 32 32" width="32" height="32" fill="currentColor" aria-hidden="true"><path d="M16 2C8 2 3 8 3 15c0 5 2.2 8.2 5.5 10.2V28a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2.8c3.3-2 5.5-5.2 5.5-10.2C29 8 24 2 16 2z"/><circle cx="11" cy="15" r="3" fill="#07080c"/><circle cx="21" cy="15" r="3" fill="#07080c"/></svg>';
  }

  function mountDrift(layer) {
    var specs = [
      { k: 't', s: 52, t: '8%', l: '-8%', d: '22s', delay: '-4s', o: .12 },
      { k: 's', s: 36, t: '58%', l: '10%', d: '28s', delay: '-11s', o: .1 },
      { k: 't', s: 28, t: '30%', l: '55%', d: '19s', delay: '-7s', o: .09 },
      { k: 's', s: 64, t: '6%', l: '70%', d: '32s', delay: '-18s', o: .08 },
      { k: 't', s: 40, t: '70%', l: '-4%', d: '24s', delay: '-15s', o: .1 }
    ];
    layer.innerHTML = '';
    specs.forEach(function (sp) {
      var i = D.createElement('i');
      i.innerHTML = sp.k === 't' ? toastSvg() : skullSvg();
      i.style.cssText = 'top:' + sp.t + ';left:' + sp.l + ';width:' + sp.s + 'px;height:' + sp.s + 'px;opacity:' + sp.o + ';animation-duration:' + sp.d + ';animation-delay:' + sp.delay;
      layer.appendChild(i);
    });
  }

  function apply(m) {
    if (!MODES[m]) m = 'crt';
    mode = m;
    if (fx) fx.setAttribute('data-mode', mode);
    try { D.documentElement.setAttribute('data-ttdgbg', mode); } catch (e) {}
  }

  function mount() {
    var root = $('#tt-notice');
    box = root && $('.ttdg-box', root);
    if (!box) return false;
    css();
    fx = $('.ttdg-fx', box);
    if (!fx) {
      fx = D.createElement('div');
      fx.className = 'ttdg-fx';
      fx.setAttribute('aria-hidden', 'true');
      fx.innerHTML =
        '<div class="ttdg-fx-base"></div>' +
        '<div class="ttdg-fx-bands"></div>' +
        '<div class="ttdg-fx-grid"></div>' +
        '<div class="ttdg-fx-coil"></div>' +
        '<div class="ttdg-fx-drift"></div>' +
        '<div class="ttdg-fx-lines"></div>' +
        '<div class="ttdg-fx-sweep"></div>' +
        '<div class="ttdg-fx-tear"></div>' +
        '<div class="ttdg-fx-vig"></div>';
      box.insertBefore(fx, box.firstChild);
      mountDrift($('.ttdg-fx-drift', fx));
    }
    apply(wanted());
    return true;
  }

  /* ---------- toaster pop SFX (Web Audio, tap only) ---------- */
  function ctx() {
    var AC = W.AudioContext || W.webkitAudioContext;
    if (!AC) return null;
    if (!ac) ac = new AC();
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  function env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  function noiseBuf(c, sec) {
    var n = Math.floor(c.sampleRate * sec), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), i;
    for (i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  /* Metallic spring clunk/thwip + a light ding. Same graph is used to bounce a preview WAV. */
  function playPop(c, t0) {
    if (t0 == null) t0 = c.currentTime + 0.012;
    var master = c.createGain();
    master.gain.value = 0.9;
    master.connect(c.destination);

    /* 1) latch click — short bright noise */
    var n1 = c.createBufferSource(); n1.buffer = noiseBuf(c, 0.08);
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800; hp.Q.value = 0.7;
    var g1 = c.createGain(); env(g1, t0, 0.004, 0.55, 0.045);
    n1.connect(hp); hp.connect(g1); g1.connect(master);
    n1.start(t0); n1.stop(t0 + 0.06);

    /* 2) body clunk — low metallic thud */
    [95, 170, 255].forEach(function (f, i) {
      var o = c.createOscillator(); o.type = i ? 'triangle' : 'sine'; o.frequency.value = f;
      var g = c.createGain(); env(g, t0 + 0.008, 0.008, i ? 0.22 : 0.45, 0.16 + i * 0.04);
      o.connect(g); g.connect(master); o.start(t0 + 0.008); o.stop(t0 + 0.22);
    });

    /* 3) spring thwip — rising then falling metallic chirp + filtered noise */
    var n2 = c.createBufferSource(); n2.buffer = noiseBuf(c, 0.22);
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 6;
    bp.frequency.setValueAtTime(500, t0 + 0.03);
    bp.frequency.exponentialRampToValueAtTime(2200, t0 + 0.09);
    bp.frequency.exponentialRampToValueAtTime(700, t0 + 0.2);
    var g2 = c.createGain(); env(g2, t0 + 0.03, 0.012, 0.4, 0.2);
    n2.connect(bp); bp.connect(g2); g2.connect(master);
    n2.start(t0 + 0.03); n2.stop(t0 + 0.24);

    var spr = c.createOscillator(); spr.type = 'triangle';
    spr.frequency.setValueAtTime(380, t0 + 0.03);
    spr.frequency.exponentialRampToValueAtTime(1400, t0 + 0.08);
    spr.frequency.exponentialRampToValueAtTime(420, t0 + 0.22);
    var gs = c.createGain(); env(gs, t0 + 0.03, 0.01, 0.18, 0.2);
    spr.connect(gs); gs.connect(master); spr.start(t0 + 0.03); spr.stop(t0 + 0.24);

    /* 4) light ding — soft high bell after the pop */
    var dingAt = t0 + 0.13;
    [2093, 3136, 4186].forEach(function (f, i) {
      var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      var g = c.createGain(); env(g, dingAt, 0.008, i === 0 ? 0.16 : 0.07, 0.45 - i * 0.06);
      o.connect(g); g.connect(master); o.start(dingAt); o.stop(dingAt + 0.5);
    });
    return 0.7;
  }

  function pop() {
    try {
      var c = ctx();
      if (!c) return;
      playPop(c);
    } catch (e) {}
  }

  function bind() {
    D.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('#ttdg-pop')) pop();
    }, true);
  }

  function boot() {
    if (!mount()) {
      if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot);
      else setTimeout(boot, 400);
      return;
    }
    bind();
  }

  W.ttTtdgFx = {
    set: apply,
    modes: function () { return ['crt', 'coil', 'drift']; },
    mode: function () { return mode; },
    pop: pop,
    playPop: playPop,
    ctx: ctx
  };

  boot();
})(window, document);
