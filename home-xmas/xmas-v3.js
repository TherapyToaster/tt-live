/*! ttxmas v3 — Therapy Toaster Home Christmas theme (with Toaster Town).
   v3: the Merry Toastmas strip stays at the very top of Home and the Squarespace header (caution-stripe
   ticker, logo, menu) is docked right below it (#header top = strip height, --ttxmas-root-h), so the
   announcement-bar ticker is fully visible and nothing collides. Slimmer strip on phones.
   Everything else is unchanged from v2.
   Self-contained. Date-gated: hides and does not run on or after
   2027-01-01T00:00:00 America/New_York (2027-01-01T05:00:00Z).
   CSS prefix: ttxmas-. Visible text says "Twitter" never (n/a here).
   Snow: white/soft-yellow flakes + a few cyan/red glitch flakes and pixel
   squares, plus toast crumbs and skulls. Single canvas, pauses when hidden.
   Prefers-reduced-motion: no fly, no snow, lights stay on (no twinkle).
   Force / park for previews: ?ttxmas=1 or ?ttxmas=park
*/
(function (W, D) {
  'use strict';
  if (W.ttXmasRun) return;
  W.ttXmasRun = 1;

  var END = Date.parse('2027-01-01T05:00:00.000Z');
  var Q = W.location.search || '';
  var force = /(?:\?|&)ttxmas=(1|on|park|yes)\b/.test(Q);
  var parkQ = /(?:\?|&)ttxmas=park\b/.test(Q);
  if (!force && Date.now() >= END) return;

  var path = (W.location.pathname || '/').replace(/\/+$/, '');
  var host = W.location.hostname || '';
  var local = /^(localhost|127\.0\.0\.1)$/.test(host);
  if (path !== '' && path !== '/home' && !local) return;

  var reduced = false;
  try {
    reduced = !!(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (e) {}
  var park = parkQ || reduced;

  var SRC = (D.currentScript && D.currentScript.src) ||
    'https://therapytoaster.github.io/tt-live/home-xmas/xmas.js';
  var ASSET = (function () {
    try { return new URL('assets/', SRC).href; }
    catch (e) { return 'https://therapytoaster.github.io/tt-live/home-xmas/assets/'; }
  })();
  var SLEIGH_WEBP = ASSET + 'sleigh.webp';
  var SLEIGH_PNG = ASSET + 'sleigh.png';

  var CSS = '' +
    'html.ttxmas-on{--ttxmas-y:#FFD400;--ttxmas-r:#e01010;--ttxmas-c:#00e8ff;--ttxmas-root-h:62px}' +
    /* v3: dock the Squarespace header (ticker + logo + menu) directly under the strip instead of under it */
    'html.ttxmas-on #header{top:var(--ttxmas-root-h,62px)!important}' +
    '#ttxmas-root{position:relative;z-index:35;background:#000;color:#FFD400;' +
      'font-family:inherit;border-bottom:2px solid #FFD400;' +
      'box-shadow:0 2px 0 rgba(0,232,255,.7),0 4px 0 rgba(176,0,0,.75)}' +
    '#ttxmas-root .ttxmas-lights{display:flex;align-items:flex-start;justify-content:space-between;' +
      'height:18px;padding:0 8px;overflow:hidden;pointer-events:none;background:#000}' +
    '#ttxmas-root .ttxmas-wire{position:absolute;left:0;right:0;top:7px;height:2px;' +
      'background:linear-gradient(90deg,#1a1a1a,#555,#1a1a1a);opacity:.85;pointer-events:none}' +
    '#ttxmas-root .ttxmas-bulb{width:10px;height:12px;margin-top:2px;border-radius:50% 50% 45% 45%;' +
      'flex:none;position:relative;box-shadow:0 0 8px currentColor;opacity:.95}' +
    '#ttxmas-root .ttxmas-bulb:nth-child(3n){color:#FFD400;background:#FFD400}' +
    '#ttxmas-root .ttxmas-bulb:nth-child(3n+1){color:#e01010;background:#e01010}' +
    '#ttxmas-root .ttxmas-bulb:nth-child(3n+2){color:#00e8ff;background:#00e8ff}' +
    '#ttxmas-root .ttxmas-bulb::before{content:"";position:absolute;left:50%;top:-3px;width:4px;height:4px;' +
      'margin-left:-2px;background:#666;border-radius:1px}' +
    '#ttxmas-root .ttxmas-banner{display:flex;align-items:center;justify-content:center;gap:12px 18px;' +
      'flex-wrap:wrap;padding:8px 14px 10px;text-decoration:none!important;color:#FFD400!important;' +
      'text-align:center;line-height:1.15}' +
    '#ttxmas-root .ttxmas-kicker{font-size:10px;letter-spacing:.16em;text-transform:uppercase;opacity:.8;font-weight:700}' +
    '#ttxmas-root .ttxmas-title{font-weight:800;letter-spacing:.08em;text-transform:uppercase;font-size:20px;' +
      'text-shadow:-2px 0 rgba(0,232,255,.9),2px 0 rgba(176,0,0,.9)}' +
    '#ttxmas-root .ttxmas-go{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;' +
      'background:#FFD400;color:#000!important;padding:5px 11px;border-radius:999px;white-space:nowrap}' +
    '#ttxmas-root .ttxmas-banner:hover .ttxmas-go,#ttxmas-root .ttxmas-banner:focus-visible .ttxmas-go{background:#fff}' +
    '#ttxmas-root .ttxmas-banner:focus-visible{outline:3px solid #FFD400;outline-offset:3px}' +
    '#ttxmas-snow{position:fixed;inset:0;width:100%;height:100%;z-index:8;pointer-events:none;' +
      'display:block;background:transparent;mix-blend-mode:screen}' +
    '#ttxmas-sleigh-wrap{position:fixed;top:var(--ttxmas-sleigh-top,122px);left:0;' +
      'width:min(640px,78vw);z-index:42;pointer-events:none;will-change:transform;' +
      'animation:ttxmas-fly 24s linear infinite}' +
    '#ttxmas-sleigh{width:100%;height:auto;display:block;pointer-events:none;' +
      'animation:ttxmas-bob 2.8s ease-in-out infinite alternate;' +
      'filter:drop-shadow(0 10px 10px rgba(0,0,0,.55)) drop-shadow(0 0 8px rgba(255,212,0,.22))}' +
    '@keyframes ttxmas-fly{0%{transform:translate3d(-105%,0,0)}100%{transform:translate3d(105vw,0,0)}}' +
    '@keyframes ttxmas-bob{from{transform:translateY(0)}to{transform:translateY(7px)}}' +
    '@keyframes ttxmas-twinkle{0%,100%{opacity:1;filter:brightness(1)}40%{opacity:.35;filter:brightness(.7)}70%{opacity:1;filter:brightness(1.35)}}' +
    'html.ttxmas-on:not(.ttxmas-park):not(.ttxmas-reduced) #ttxmas-root .ttxmas-bulb{animation:ttxmas-twinkle 1.8s ease-in-out infinite}' +
    'html.ttxmas-on:not(.ttxmas-park):not(.ttxmas-reduced) #ttxmas-root .ttxmas-bulb:nth-child(3n+1){animation-delay:.3s}' +
    'html.ttxmas-on:not(.ttxmas-park):not(.ttxmas-reduced) #ttxmas-root .ttxmas-bulb:nth-child(3n+2){animation-delay:.7s}' +
    'html.ttxmas-on:not(.ttxmas-park):not(.ttxmas-reduced) #ttxmas-root .ttxmas-bulb:nth-child(3n){animation-delay:1.1s}' +
    'html.ttxmas-park #ttxmas-sleigh-wrap,html.ttxmas-reduced #ttxmas-sleigh-wrap{' +
      'animation:none;left:50%;transform:translateX(-50%);width:min(700px,90vw);top:var(--ttxmas-sleigh-top,128px)}' +
    'html.ttxmas-park #ttxmas-sleigh,html.ttxmas-reduced #ttxmas-sleigh{animation:none}' +
    'html.ttxmas-reduced #ttxmas-snow{display:none}' +
    /* Hats are attached in JS to visible nodes only (Squarespace hides a second header). */
    '.ttxmas-hat{position:absolute;z-index:3;pointer-events:none;width:18px;height:18px;' +
      'top:-9px;left:6px;background:url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 16 16\'>' +
      '<path d=\'M2 11h12l-2.1-7.2C11.4 2.3 10.2 1.4 8.7 1.5 6.4 1.6 5 3.6 4.4 5.8L2 11z\' fill=\'%23e01010\'/>' +
      '<path d=\'M4.8 5.2l6.6-1.2-1.2-3.1C9.8.3 8.9-.1 8 0 6.4.2 5.5 1.8 4.8 5.2z\' fill=\'%23e01010\'/>' +
      '<circle cx=\'11.6\' cy=\'1.6\' r=\'1.7\' fill=\'%23FFD400\'/>' +
      '<rect x=\'1.2\' y=\'10.2\' width=\'13.6\' height=\'3.2\' rx=\'1.4\' fill=\'%23f4f4f4\'/>' +
      '</svg>") no-repeat center / contain}' +
    '.ttxmas-hat.ttxmas-hat-title{width:20px;height:20px;top:-15px;left:-12px}' +
    '.ttxmas-hat.ttxmas-hat-tile{width:20px;height:20px;top:-8px;left:10px}' +
    '@media (max-width:600px){' +
      '#ttxmas-root .ttxmas-title{font-size:16px}' +
      '#ttxmas-root .ttxmas-kicker{display:none}' +
      '#ttxmas-root .ttxmas-banner{gap:8px;padding:4px 10px 6px;flex-wrap:nowrap}' +
      '#ttxmas-root .ttxmas-lights{height:14px}' +
      '#ttxmas-root .ttxmas-bulb{width:8px;height:10px;margin-top:1px}' +
      '#ttxmas-root .ttxmas-title{font-size:14px;letter-spacing:.06em}' +
      '#ttxmas-root .ttxmas-go{font-size:10px;padding:4px 9px}' +
      'html.ttxmas-on{--ttxmas-root-h:44px}' +
      '#ttxmas-sleigh-wrap{width:min(380px,92vw)}' +
      'html.ttxmas-park #ttxmas-sleigh-wrap,html.ttxmas-reduced #ttxmas-sleigh-wrap{width:min(400px,94vw);top:var(--ttxmas-sleigh-top,112px)}' +
      '.ttxmas-hat.ttxmas-hat-title{width:18px;height:18px;top:-14px;left:-15px}' +
    '}' +
    '@media (prefers-reduced-motion:reduce){' +
      '#ttxmas-sleigh-wrap,#ttxmas-sleigh,#ttxmas-root .ttxmas-bulb{animation:none!important}' +
      '#ttxmas-snow{display:none!important}' +
    '}';

  function injectCss() {
    if (D.getElementById('ttxmas-css')) return;
    var st = D.createElement('style');
    st.id = 'ttxmas-css';
    st.textContent = CSS;
    (D.head || D.documentElement).appendChild(st);
  }

  function placeRoot() {
    var root = D.getElementById('ttxmas-root');
    if (root) return root;
    root = D.createElement('div');
    root.id = 'ttxmas-root';
    root.setAttribute('data-ttxmas', '1');

    var lights = D.createElement('div');
    lights.className = 'ttxmas-lights';
    lights.setAttribute('aria-hidden', 'true');
    var wire = D.createElement('div');
    wire.className = 'ttxmas-wire';
    lights.appendChild(wire);
    var n = (W.innerWidth && W.innerWidth < 600) ? 16 : 28;
    var i;
    for (i = 0; i < n; i++) {
      var b = D.createElement('span');
      b.className = 'ttxmas-bulb';
      lights.appendChild(b);
    }

    var a = D.createElement('a');
    a.className = 'ttxmas-banner';
    a.href = '/town';
    a.setAttribute('aria-label', 'Merry Toastmas — visit Toaster Town. Theme ends January 1, 2027.');
    a.innerHTML = '<span class="ttxmas-kicker">Toaster Town</span>' +
      '<span class="ttxmas-title">Merry Toastmas</span>' +
      '<span class="ttxmas-go">Visit the town &#8599;</span>';

    root.appendChild(lights);
    root.appendChild(a);

    var header = D.getElementById('header') || D.querySelector('header.header') || D.querySelector('.header');
    if (header && header.parentNode) {
      header.parentNode.insertBefore(root, header.nextSibling);
    } else if (D.body) {
      D.body.insertBefore(root, D.body.firstChild);
    }
    return root;
  }

  function placeSleigh() {
    if (D.getElementById('ttxmas-sleigh-wrap')) return;
    var wrap = D.createElement('div');
    wrap.id = 'ttxmas-sleigh-wrap';
    wrap.setAttribute('aria-hidden', 'true');
    var img = D.createElement('img');
    img.id = 'ttxmas-sleigh';
    img.alt = '';
    img.decoding = 'async';
    img.setAttribute('draggable', 'false');
    /* webp with png fallback */
    if (img.closest) { /* no-op keep old browsers happy */ }
    wrap.appendChild(img);
    (D.body || D.documentElement).appendChild(wrap);

    function ok() { img.removeEventListener('error', onErr); }
    function onErr() {
      img.removeEventListener('error', onErr);
      if (img.src.indexOf('sleigh.png') === -1) img.src = SLEIGH_PNG;
    }
    img.addEventListener('error', onErr);
    img.addEventListener('load', ok, { once: true });
    img.src = SLEIGH_WEBP;
    positionSleigh();
  }

  /* v3: publish the strip height so #header can dock right under it */
  function syncRootH() {
    var root = D.getElementById('ttxmas-root');
    if (!root) return;
    try {
      var h = Math.round(root.getBoundingClientRect().height);
      if (h > 0) D.documentElement.style.setProperty('--ttxmas-root-h', h + 'px');
    } catch (e) {}
    positionSleigh();
  }

  function positionSleigh() {
    var header = D.getElementById('header');
    var root = D.getElementById('ttxmas-root');
    var top = 110;
    try {
      var y = 0;
      if (header) {
        var hr = header.getBoundingClientRect();
        y = Math.max(y, hr.bottom);
      }
      if (root) {
        var rr = root.getBoundingClientRect();
        y = Math.max(y, rr.bottom);
      }
      /* sit just under the banner, with a little air so the hat clears it */
      top = Math.max(96, Math.round(y + (W.innerWidth < 600 ? 6 : 10)));
    } catch (e) {}
    D.documentElement.style.setProperty('--ttxmas-sleigh-top', top + 'px');
  }

  /* Crumb/skull bits plus real snowflakes (white / soft-yellow, a few cyan/red
     glitch flakes with a slight RGB split, and pixel squares). One canvas.
     ~40 particles desktop / ~20 mobile. Pauses when the tab is hidden. */
  function startSnow() {
    if (reduced) return;
    if (D.getElementById('ttxmas-snow')) return;
    var cv = D.createElement('canvas');
    cv.id = 'ttxmas-snow';
    cv.setAttribute('aria-hidden', 'true');
    (D.body || D.documentElement).appendChild(cv);
    var ctx = cv.getContext('2d', { alpha: true });
    if (!ctx) return;

    var bits = [];
    var w = 0, h = 0, dpr = 1, raf = 0, last = 0;

    function resize() {
      dpr = Math.min(W.devicePixelRatio || 1, (W.innerWidth < 700) ? 1.25 : 1.5);
      w = W.innerWidth || 320;
      h = W.innerHeight || 480;
      cv.width = Math.max(1, Math.round(w * dpr));
      cv.height = Math.max(1, Math.round(h * dpr));
      cv.style.width = w + 'px';
      cv.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      seed(false);
    }

    function cap() {
      return (w < 600) ? 20 : 40;
    }

    function kindFor(i, n) {
      /* Mix: mostly real flakes, some pixel squares, a few glitch flakes,
         plus a handful of toast crumbs and skulls. */
      var t = i / n;
      if (i % 7 === 0 && i > 0) return 'glitch';
      if (i % 5 === 0) return 'pixel';
      if (i === n - 1 || i === n - 2) return 'skull';
      if (i === n - 3 || i === n - 4 || (n > 24 && i === n - 5)) return 'toast';
      return (Math.random() < 0.35) ? 'yellow' : 'white';
    }

    function seed(reset) {
      var n = cap();
      if (!reset && bits.length === n) return;
      var i, old = bits, keep = Math.min(old.length, n);
      bits = [];
      for (i = 0; i < n; i++) {
        if (!reset && i < keep) bits.push(old[i]);
        else bits.push(flake(true, kindFor(i, n)));
      }
    }

    function flake(anywhere, kind) {
      kind = kind || 'white';
      var real = (kind === 'white' || kind === 'yellow' || kind === 'glitch' || kind === 'pixel');
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -16,
        r: real ? (3.2 + Math.random() * 5.0) : (kind === 'skull' ? (4 + Math.random() * 4.2) : (2.4 + Math.random() * 3.4)),
        vy: real ? (12 + Math.random() * 22) : (14 + Math.random() * 26),
        vx: real ? (-8 + Math.random() * 16) : (-12 + Math.random() * 24),
        rot: Math.random() * Math.PI * 2,
        vr: (-0.7 + Math.random() * 1.4) * (real ? 0.55 : 0.9),
        kind: kind,
        a: real ? (0.55 + Math.random() * 0.4) : (0.45 + Math.random() * 0.5),
        drift: 0.6 + Math.random() * 1.1
      };
    }

    function drawToast(g, f) {
      var s = f.r;
      g.rotate(f.rot);
      g.fillStyle = 'rgba(255,212,0,' + f.a + ')';
      g.strokeStyle = 'rgba(0,0,0,' + (f.a * 0.55) + ')';
      g.lineWidth = 0.8;
      g.beginPath();
      g.roundRect ? g.roundRect(-s, -s * 0.7, s * 2, s * 1.4, s * 0.35) :
        (g.rect(-s, -s * 0.7, s * 2, s * 1.4));
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(0,0,0,' + (f.a * 0.25) + ')';
      g.beginPath();
      g.arc(-s * 0.3, 0, s * 0.22, 0, Math.PI * 2);
      g.arc(s * 0.35, s * 0.15, s * 0.16, 0, Math.PI * 2);
      g.fill();
    }

    function drawSkull(g, f) {
      var s = f.r;
      g.rotate(f.rot * 0.35);
      g.fillStyle = 'rgba(255,212,0,' + (f.a * 0.9) + ')';
      g.beginPath();
      g.arc(0, -s * 0.15, s * 0.85, Math.PI, 0);
      g.lineTo(s * 0.7, s * 0.55);
      g.lineTo(-s * 0.7, s * 0.55);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(0,0,0,' + (0.75 * f.a) + ')';
      g.beginPath();
      g.ellipse(-s * 0.32, -s * 0.12, s * 0.22, s * 0.26, 0, 0, Math.PI * 2);
      g.ellipse(s * 0.32, -s * 0.12, s * 0.22, s * 0.26, 0, 0, Math.PI * 2);
      g.fill();
      g.fillRect(-s * 0.08, s * 0.18, s * 0.16, s * 0.28);
    }

    function drawFlake(g, f, color, alpha) {
      var s = f.r;
      var a = (alpha != null) ? alpha : f.a;
      g.strokeStyle = color;
      g.globalAlpha = a;
      g.lineWidth = Math.max(0.9, s * 0.26);
      g.lineCap = 'round';
      var i, ang;
      g.beginPath();
      for (i = 0; i < 6; i++) {
        ang = f.rot + i * Math.PI / 3;
        g.moveTo(0, 0);
        g.lineTo(Math.cos(ang) * s, Math.sin(ang) * s);
        g.moveTo(Math.cos(ang) * s * 0.45, Math.sin(ang) * s * 0.45);
        g.lineTo(Math.cos(ang + 0.35) * s * 0.72, Math.sin(ang + 0.35) * s * 0.72);
        g.moveTo(Math.cos(ang) * s * 0.45, Math.sin(ang) * s * 0.45);
        g.lineTo(Math.cos(ang - 0.35) * s * 0.72, Math.sin(ang - 0.35) * s * 0.72);
      }
      g.stroke();
      g.globalAlpha = 1;
    }

    function drawPixel(g, f) {
      var s = Math.max(2, f.r * 0.85);
      g.rotate(Math.round(f.rot / (Math.PI / 2)) * (Math.PI / 2));
      g.fillStyle = 'rgba(255,212,0,' + f.a + ')';
      g.fillRect(-s, -s, s * 2, s * 2);
      g.fillStyle = 'rgba(255,255,255,' + (f.a * 0.55) + ')';
      g.fillRect(-s, -s, s, s);
    }

    function drawGlitch(g, f) {
      g.save();
      g.translate(-1.3, 0.4);
      drawFlake(g, f, 'rgba(0,232,255,1)', f.a * 0.7);
      g.restore();
      g.save();
      g.translate(1.3, -0.4);
      drawFlake(g, f, 'rgba(224,16,16,1)', f.a * 0.7);
      g.restore();
      drawFlake(g, f, 'rgba(255,255,255,1)', f.a * 0.9);
    }

    function tick(now) {
      raf = 0;
      if (D.hidden) { last = now; return; }
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      ctx.clearRect(0, 0, w, h);
      var i, f, n = bits.length;
      for (i = 0; i < n; i++) {
        f = bits[i];
        f.y += f.vy * dt;
        f.x += f.vx * dt + Math.sin((now / 900) + i * 0.7) * 10 * f.drift * dt;
        f.rot += f.vr * dt;
        if (f.y - 18 > h) {
          bits[i] = flake(false, f.kind);
          bits[i].y = -16;
          f = bits[i];
        }
        if (f.x < -22) f.x = w + 10;
        if (f.x > w + 22) f.x = -10;
        ctx.save();
        ctx.translate(f.x, f.y);
        if (f.kind === 'toast') drawToast(ctx, f);
        else if (f.kind === 'skull') drawSkull(ctx, f);
        else if (f.kind === 'pixel') drawPixel(ctx, f);
        else if (f.kind === 'glitch') drawGlitch(ctx, f);
        else if (f.kind === 'yellow') drawFlake(ctx, f, 'rgba(255,212,0,1)', f.a);
        else drawFlake(ctx, f, 'rgba(255,255,255,1)', f.a);
        ctx.restore();
      }
      raf = W.requestAnimationFrame(tick);
    }

    function onVis() {
      if (D.hidden) {
        if (raf) W.cancelAnimationFrame(raf);
        raf = 0;
        last = 0;
      } else if (!raf) {
        raf = W.requestAnimationFrame(tick);
      }
    }

    W.addEventListener('resize', resize, { passive: true });
    D.addEventListener('visibilitychange', onVis);
    resize();
    raf = W.requestAnimationFrame(tick);
  }

  function visible(el) {
    if (!el) return false;
    var r, st;
    try {
      r = el.getBoundingClientRect();
      st = W.getComputedStyle(el);
    } catch (e) { return false; }
    if (r.width < 10 || r.height < 8) return false;
    if (r.bottom < 0 || r.top > (W.innerHeight || 800)) return false;
    if (st.visibility === 'hidden' || st.display === 'none' || st.opacity === '0') return false;
    return true;
  }

  function hatOn(el, cls) {
    if (!el || el.querySelector(':scope > .ttxmas-hat')) return;
    var st = W.getComputedStyle(el);
    if (st.position === 'static') el.style.position = 'relative';
    var h = D.createElement('span');
    h.className = 'ttxmas-hat' + (cls ? ' ' + cls : '');
    h.setAttribute('aria-hidden', 'true');
    el.appendChild(h);
  }

  function placeHats() {
    var seen = [];
    function consider(el, cls) {
      if (!visible(el)) return;
      var r = el.getBoundingClientRect();
      /* Skip collapsed Squarespace header clones that sit under the Toastmas banner. */
      var root = D.getElementById('ttxmas-root');
      var minTop = 48;
      if (root) {
        var rb = root.getBoundingClientRect();
        minTop = Math.max(minTop, rb.bottom - 4);
      }
      if (r.top + 6 < minTop) return;
      if (cls === 'ttxmas-hat-title' && (r.width < 80 || r.height < 16)) return;
      if (cls === 'ttxmas-hat-tile' && (r.width < 40 || r.height < 16)) return;
      var key = cls + ':' + Math.round(r.left / 4) + 'x' + Math.round(r.top / 4);
      if (seen.indexOf(key) >= 0) return;
      seen.push(key);
      hatOn(el, cls);
    }
    var i, nodes;
    nodes = D.querySelectorAll('a[href="/town"], a[href="https://www.therapytoaster.com/town"], a[href="https://therapytoaster.com/town"]');
    for (i = 0; i < nodes.length; i++) consider(nodes[i], 'ttxmas-hat-tile');
    nodes = D.querySelectorAll('.header-title-text, .header-title a, .header-title-logo');
    for (i = 0; i < nodes.length; i++) consider(nodes[i], 'ttxmas-hat-title');
  }

  function startCutoffWatch() {
    /* Recheck occasionally so a tab left open past midnight NY time actually stops. */
    var id = W.setInterval(function () {
      if (force) return;
      if (Date.now() >= END) {
        W.clearInterval(id);
        teardown();
      }
    }, 30000);
  }

  function teardown() {
    var el;
    ['ttxmas-root', 'ttxmas-snow', 'ttxmas-sleigh-wrap', 'ttxmas-css'].forEach(function (id) {
      el = D.getElementById(id);
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    D.documentElement.classList.remove('ttxmas-on', 'ttxmas-park', 'ttxmas-reduced');
    D.documentElement.style.removeProperty('--ttxmas-root-h');
  }

  function go() {
    D.documentElement.classList.add('ttxmas-on');
    if (park) D.documentElement.classList.add(reduced ? 'ttxmas-reduced' : 'ttxmas-park');
    if (parkQ) D.documentElement.classList.add('ttxmas-park');
    injectCss();
    placeRoot();
    placeSleigh();
    startSnow();
    placeHats();
    W.setTimeout(placeHats, 700);
    W.setTimeout(placeHats, 1800);
    startCutoffWatch();
    syncRootH();
    W.addEventListener('resize', syncRootH, { passive: true });
    W.addEventListener('load', syncRootH);
    if (D.fonts && D.fonts.ready) D.fonts.ready.then(syncRootH);
    try {
      var rootEl = D.getElementById('ttxmas-root');
      if (rootEl && W.ResizeObserver) new W.ResizeObserver(syncRootH).observe(rootEl);
    } catch (e) {}
    /* header can shift after fonts / live bar */
    W.setTimeout(syncRootH, 400);
    W.setTimeout(syncRootH, 1400);
  }

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', go);
  else go();
})(window, document);
