/* TT RADIO BG v2 - Toaster Radio (/music) only.
   Deploy: upload radio-bg/ to TherapyToaster/tt-live, then add ONE tag to Squarespace Footer Code Injection:
     <script defer src="https://therapytoaster.github.io/tt-live/radio-bg/tt-radio-bg.js?v=2"></script>
   The script loads tt-radio-bg.css from the same folder and does nothing on any page except /music
   (also handles Squarespace AJAX navigation into and out of /music). */
(function () {
  'use strict';
  if (window.__ttRadioBg2) return;
  window.__ttRadioBg2 = 1;
  try { if (window.top !== window.self) return; } catch (e) { return; } /* skip Squarespace editor frame */

  var D = document, W = window;
  var SELF = (D.currentScript && D.currentScript.src) || '';
  var BASE = SELF ? SELF.replace(/[^\/]*(\?.*)?$/, '') : 'https://therapytoaster.github.io/tt-live/radio-bg/';

  function onMusic() {
    var p = (location.pathname || '/').replace(/\/+$/, '').toLowerCase();
    return p === '/music' || p.indexOf('/music/') === 0;
  }

  var wrap = null, cv = null, x = null, raf = 0, last = 0, t0 = 0, running = false;
  var VW = 0, VH = 0, DPR = 1, bars = [], dust = [], mobile = false;
  var RM = W.matchMedia ? W.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var energy = 0.45;

  function reduced() { return !!(RM && RM.matches); }

  function ensureCss() {
    if (D.getElementById('tt-rbg2-css')) return;
    var l = D.createElement('link');
    l.id = 'tt-rbg2-css'; l.rel = 'stylesheet'; l.href = BASE + 'tt-radio-bg.css?v=2';
    (D.head || D.documentElement).appendChild(l);
  }

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function build() {
    mobile = VW < 700;
    var n = Math.max(24, Math.min(mobile ? 40 : 96, Math.round(VW / (mobile ? 10 : 14))));
    bars = [];
    for (var i = 0; i < n; i++) bars.push({ p: rnd(0, 6.283), f: rnd(0.6, 1.8), g: rnd(0.5, 1), q: rnd(0, 6.283) });
    var m = mobile ? 26 : 60;
    dust = [];
    for (var j = 0; j < m; j++) dust.push({ x: rnd(0, VW), y: rnd(0, VH), r: rnd(0.6, 1.9), v: rnd(4, 14), d: rnd(0, 6.283), a: rnd(0.30, 0.80), amber: Math.random() < 0.35 });
  }

  function size() {
    mobile = W.innerWidth < 700;
    DPR = Math.min(W.devicePixelRatio || 1, mobile ? 1.5 : 1.75);
    VW = W.innerWidth; VH = W.innerHeight;
    cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
    x.setTransform(DPR, 0, 0, DPR, 0, 0);
    build();
  }

  function isPlaying() {
    var m = D.getElementById('tt-mus');
    if (m && m.classList.contains('tm-playing')) return true;
    var a = D.querySelectorAll('#tt-mus audio, #tt-mus video');
    for (var i = 0; i < a.length; i++) if (!a[i].paused && !a[i].ended) return true;
    return false;
  }

  function drawGrid(t) {
    /* drifting perspective studio floor in the lower part of the screen */
    var hz = VH * 0.70, cx = VW / 2, span = VW * 1.6;
    var lines = mobile ? 9 : 15;
    x.lineWidth = 1;
    x.strokeStyle = 'rgba(255,196,40,0.16)';
    x.beginPath();
    var off = ((t * 0.06) % 1);
    for (var r = 0; r < 9; r++) {
      var k = (r + off) / 9;              /* 0 at horizon -> 1 at bottom */
      var y = hz + Math.pow(k, 2.1) * (VH - hz);
      x.moveTo(0, y + 0.5); x.lineTo(VW, y + 0.5);
    }
    for (var i = -lines; i <= lines; i++) {
      var xb = cx + (i / lines) * span;
      x.moveTo(cx + (i / lines) * VW * 0.08, hz);
      x.lineTo(xb, VH);
    }
    x.stroke();
    /* horizon glow line */
    var g = x.createLinearGradient(0, 0, VW, 0);
    g.addColorStop(0, 'rgba(255,150,30,0)');
    g.addColorStop(0.5, 'rgba(255,196,40,' + (0.34 + 0.10 * Math.sin(t * 0.7)).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,150,30,0)');
    x.fillStyle = g;
    x.fillRect(0, hz, VW, 1.5);
  }

  function drawEq(t, base, maxH, alpha, mirrorTop) {
    var n = bars.length, bw = VW / n, gap = Math.max(2, bw * 0.32);
    for (var i = 0; i < n; i++) {
      var b = bars[i];
      var e = 0.5 + 0.5 * Math.sin(t * b.f * (1.1 + energy) + b.p);
      var e2 = 0.5 + 0.5 * Math.sin(t * b.f * 0.47 + b.q);
      var env = 0.35 + 0.65 * Math.pow(Math.sin(((i + 0.5) / n) * Math.PI), 0.8);
      var h = Math.max(3, maxH * env * b.g * (0.18 + 0.82 * (e * 0.62 + e2 * 0.38)) * (0.55 + 0.45 * energy));
      var bx = i * bw + gap / 2, bwid = bw - gap;
      var grd = x.createLinearGradient(0, base, 0, mirrorTop ? base + h : base - h);
      grd.addColorStop(0, 'rgba(255,212,0,' + (alpha * 1.0).toFixed(3) + ')');
      grd.addColorStop(0.65, 'rgba(255,170,30,' + (alpha * 0.55).toFixed(3) + ')');
      grd.addColorStop(1, 'rgba(255,130,20,0)');
      x.fillStyle = grd;
      if (mirrorTop) x.fillRect(bx, base, bwid, h); else x.fillRect(bx, base - h, bwid, h);
      /* glowing cap */
      x.fillStyle = 'rgba(255,232,120,' + (alpha * 1.25).toFixed(3) + ')';
      if (mirrorTop) x.fillRect(bx, base + h - 2, bwid, 2); else x.fillRect(bx, base - h, bwid, 2);
    }
  }

  function drawWaves(t) {
    var L = [
      { c: '255,212,0', a: 0.62, k: 1.0, s: 0.55, y: 0.40, w: 1.8 },
      { c: '255,176,40', a: 0.48, k: 1.6, s: -0.38, y: 0.47, w: 1.4 },
      { c: '255,140,20', a: 0.36, k: 2.3, s: 0.27, y: 0.54, w: 1.2 }
    ];
    var step = mobile ? 8 : 6;
    for (var q = 0; q < L.length; q++) {
      var c = L[q], base = VH * c.y, amp = VH * (mobile ? 0.035 : 0.045) * (0.7 + 0.6 * energy);
      x.beginPath();
      for (var px = 0; px <= VW + step; px += step) {
        var u = px / VW * 6.2832;
        var y = base
          + Math.sin(u * c.k * 1.5 + t * c.s * 2.2) * amp * Math.sin(u * 0.5 + t * 0.23 + q)
          + Math.sin(u * c.k * 4.0 - t * (0.9 + q * 0.3)) * amp * 0.22
          + Math.sin(u * 0.8 + t * 0.15) * amp * 0.35;
        if (px === 0) x.moveTo(px, y); else x.lineTo(px, y);
      }
      /* neon glow: wide faint stroke + thin bright core */
      x.lineJoin = 'round';
      x.strokeStyle = 'rgba(' + c.c + ',' + (c.a * 0.30).toFixed(3) + ')';
      x.lineWidth = c.w * 5; x.stroke();
      x.strokeStyle = 'rgba(' + c.c + ',' + c.a.toFixed(3) + ')';
      x.lineWidth = c.w; x.stroke();
    }
  }

  function drawDust(t, dt) {
    for (var j = 0; j < dust.length; j++) {
      var p = dust[j];
      p.y -= p.v * dt; if (p.y < -4) { p.y = VH + 4; p.x = rnd(0, VW); }
      var px = p.x + Math.sin(t * 0.35 + p.d) * 10;
      var tw = 0.65 + 0.35 * Math.sin(t * 1.3 + p.d * 2);
      x.beginPath();
      x.fillStyle = p.amber ? 'rgba(255,170,40,' + (p.a * tw).toFixed(3) + ')' : 'rgba(255,212,0,' + (p.a * tw).toFixed(3) + ')';
      x.arc(px, p.y, p.r, 0, 6.2832);
      x.fill();
    }
  }

  function draw(t, dt) {
    x.clearRect(0, 0, VW, VH);
    var tgt = isPlaying() ? 1 : 0.5;
    energy += (tgt - energy) * Math.min(1, dt * 1.8);
    drawGrid(t);
    drawDust(t, dt);
    drawWaves(t);
    /* equalizer glow along the bottom + a faint mirrored strip at the top under the header */
    drawEq(t, VH, VH * (mobile ? 0.22 : 0.28), 0.55, false);
    if (!mobile) drawEq(t * 0.9 + 3, 0, VH * 0.07, 0.16, true);
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    if (!last) last = now;
    var dt = Math.min(0.05, (now - last) / 1000);
    if (now - last >= 15.5) { last = now; draw((now - t0) / 1000, dt); }
    raf = W.requestAnimationFrame(frame);
  }
  function start() {
    if (!wrap || D.hidden) return;
    if (reduced()) { running = false; draw(4, 0.016); return; }
    if (running) return;
    running = true; last = 0;
    raf = W.requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    if (raf) { W.cancelAnimationFrame(raf); raf = 0; }
  }

  var rt = 0;
  function onResize() {
    clearTimeout(rt);
    rt = setTimeout(function () { if (!wrap) return; size(); if (reduced() || !running) draw(4, 0.016); }, 150);
  }
  function onVis() { if (D.hidden) stop(); else start(); }
  function onRM() { if (!wrap) return; stop(); start(); }

  function mount() {
    if (wrap || !D.body) return;
    ensureCss();
    D.documentElement.classList.add('tt-rbg2');
    wrap = D.createElement('div');
    wrap.id = 'tt-rbg2';
    wrap.setAttribute('aria-hidden', 'true');
    cv = D.createElement('canvas');
    var vig = D.createElement('div'); vig.className = 'tt-rbg2-vig';
    var scan = D.createElement('div'); scan.className = 'tt-rbg2-scan';
    wrap.appendChild(cv); wrap.appendChild(vig); wrap.appendChild(scan);
    D.body.insertBefore(wrap, D.body.firstChild);
    x = cv.getContext('2d');
    if (!x) return;
    t0 = performance.now();
    size();
    W.addEventListener('resize', onResize);
    D.addEventListener('visibilitychange', onVis);
    if (RM) { if (RM.addEventListener) RM.addEventListener('change', onRM); else if (RM.addListener) RM.addListener(onRM); }
    start();
  }

  function unmount() {
    if (!wrap) return;
    stop();
    W.removeEventListener('resize', onResize);
    D.removeEventListener('visibilitychange', onVis);
    if (RM) { if (RM.removeEventListener) RM.removeEventListener('change', onRM); else if (RM.removeListener) RM.removeListener(onRM); }
    if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    wrap = null; cv = null; x = null;
    D.documentElement.classList.remove('tt-rbg2');
  }

  function sync() {
    if (onMusic()) { if (D.body) mount(); else D.addEventListener('DOMContentLoaded', mount, { once: true }); }
    else unmount();
  }

  /* Squarespace 7.1 AJAX page loads: re-check the path after each navigation */
  function hookNav() {
    ['pushState', 'replaceState'].forEach(function (fn) {
      var orig = history[fn];
      if (typeof orig !== 'function' || orig.__ttRbg2) return;
      var wrapped = function () { var r = orig.apply(this, arguments); setTimeout(sync, 0); return r; };
      wrapped.__ttRbg2 = 1;
      history[fn] = wrapped;
    });
    W.addEventListener('popstate', function () { setTimeout(sync, 0); });
    W.addEventListener('mercury:load', sync);
    /* safety net: if the backdrop was removed by a page swap, or path changed, resync */
    setInterval(function () {
      if (onMusic() && (!wrap || !wrap.isConnected)) { wrap = null; sync(); }
      else if (!onMusic() && wrap) unmount();
    }, 1000);
  }

  hookNav();
  sync();
})();
