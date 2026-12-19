/* TT HOME MOBILE WIDGET DOCK v1
   Consolidates the Home corner floating widgets on phones (<=768px) into one
   yellow-on-black toggle pill (bottom-right, above the phone quick-links dock #ttx-dock)
   that opens a vertical tray. Desktop (>=769px) is never touched: the widgets are only
   moved into the tray while the mobile query matches, and are put back exactly where
   they were when the viewport grows past 768px.
   Deploy (Footer Code Injection, like neon-cross/ttnc.js):
     <script defer src="https://therapytoaster.github.io/tt-live/mobile-dock/tt-mobile-dock.js?v=1"><\/script>
   The script loads tt-mobile-dock.css from its own folder. Idempotent.
   v2: the Nearest Chipotle finder (#ttcl) leaves the mobile Home tray and is hidden on mobile Home;
   on mobile Fat Coty's Food Reviews (/food-reviews) the same finder is mounted instead (same markup,
   same home-trim/ttcl-css.css + ttcl-js.js from GitHub Pages). Desktop (>=769px) is unchanged everywhere.
   Skips the Squarespace editor iframe and /config. ASCII only. */
(function () {
  'use strict';
  var D = document, W = window;
  if (W.__ttMobileDock) return; W.__ttMobileDock = 1;
  try { if (W.self !== W.top) return; } catch (e) { return; }
  var path = (location.pathname || '/').replace(/\/+$/, '') || '/';
  if (/\/config(\/|$)/.test(path)) return;

  var MQ = '(max-width: 768px)';
  var mq = W.matchMedia ? W.matchMedia(MQ) : null;
  var HTML = D.documentElement;

  /* widgets gathered into the tray, in tray order */
  var ITEMS = [
    { id: 'ttmp', label: 'Toaster Radio' },
    { id: 'tt-carols-root', label: 'Toaster Carols' },
    { id: 'ttx-chip', label: 'Shake + tilt' },
    { id: 'ttpa', label: 'Now playing' }
  ];
  var home = {};      /* id -> { parent, next } original location */
  var btn = null, tray = null, list = null, open = false, active = false;
  var mo = null, pending = 0;

  function scriptBase() {
    var s = D.currentScript || D.querySelector('script[src*="mobile-dock/tt-mobile-dock.js"]');
    var src = s && s.src ? s.src : '';
    return src ? src.replace(/[^\/]*(\?.*)?$/, '') : 'https://therapytoaster.github.io/tt-live/mobile-dock/';
  }
  function injectCss() {
    if (D.getElementById('tt-mdock-css')) return;
    var l = D.createElement('link');
    l.id = 'tt-mdock-css'; l.rel = 'stylesheet';
    l.href = scriptBase() + 'tt-mobile-dock.css?v=2';
    (D.head || HTML).appendChild(l);
  }

  var ICON = '<svg viewBox="0 0 26 22" aria-hidden="true" focusable="false">' +
    '<rect class="ttmd-body" x="2.5" y="8.5" width="21" height="12" rx="3" fill="#FFD400"/>' +
    '<rect x="5.5" y="11" width="6" height="2" rx=".6" fill="#000"/><rect x="14.5" y="11" width="6" height="2" rx=".6" fill="#000"/>' +
    '<rect x="6" y="16" width="14" height="1.8" rx=".9" fill="#000" opacity=".35"/>' +
    '<rect x="8" y="3" width="10" height="4" rx="1.5" fill="#FFD400" opacity=".9"/></svg>';

  function build() {
    if (btn) return;
    btn = D.createElement('button');
    btn.type = 'button'; btn.id = 'tt-mdock-btn';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'tt-mdock-tray');
    btn.setAttribute('aria-label', 'Open widgets: Toaster Radio, Toaster Carols');
    btn.innerHTML = ICON + '<span class="ttmd-lbl">Widgets</span><span class="ttmd-dot" aria-hidden="true"></span>';
    tray = D.createElement('div');
    tray.id = 'tt-mdock-tray';
    tray.setAttribute('role', 'region');
    tray.setAttribute('aria-label', 'Widgets');
    tray.innerHTML = '<div class="ttmd-hd"><span>Widgets</span></div><div class="ttmd-list"></div>';
    list = tray.querySelector('.ttmd-list');
    btn.addEventListener('click', function () { setOpen(!open); });
    D.addEventListener('keydown', function (e) {
      if (open && (e.key === 'Escape' || e.key === 'Esc')) { setOpen(false); btn.focus({ preventScroll: true }); }
    });
    D.addEventListener('pointerdown', function (e) {
      if (!open) return;
      var t = e.target;
      if (tray.contains(t) || btn.contains(t)) return;
      setOpen(false);
    }, true);
  }

  function setOpen(v) {
    open = !!v;
    HTML.classList.toggle('tt-mdock-open', open);
    if (btn) {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', (open ? 'Close' : 'Open') + ' widgets: Toaster Radio, Toaster Carols');
    }
    if (tray) { tray.setAttribute('aria-hidden', open ? 'false' : 'true'); tray.inert = !open; }
  }

  function remember(el) {
    if (home[el.id]) return;
    home[el.id] = { parent: el.parentNode, next: el.nextSibling };
  }
  function adopt() {
    if (!active || !list) return;
    var anchor = null;
    for (var i = 0; i < ITEMS.length; i++) {
      var el = D.getElementById(ITEMS[i].id);
      if (!el || el === tray || el === btn) continue;
      if (el.parentNode === list) { anchor = el; continue; }
      remember(el);
      if (anchor && anchor.nextSibling) list.insertBefore(el, anchor.nextSibling);
      else if (anchor) list.appendChild(el);
      else list.insertBefore(el, list.firstChild);
      anchor = el;
    }
    /* keep tray order identical to ITEMS order */
    var ref = null;
    for (var j = ITEMS.length - 1; j >= 0; j--) {
      var e2 = D.getElementById(ITEMS[j].id);
      if (e2 && e2.parentNode === list) { if (ref) list.insertBefore(e2, ref); ref = e2; }
    }
    updatePlaying();
  }
  function restore() {
    for (var id in home) {
      if (!Object.prototype.hasOwnProperty.call(home, id)) continue;
      var el = D.getElementById(id), h = home[id];
      if (!el || !tray || !tray.contains(el)) continue;
      var p = h.parent && h.parent.isConnected ? h.parent : D.body;
      if (h.next && h.next.parentNode === p) p.insertBefore(el, h.next); else p.appendChild(el);
    }
    home = {};
  }
  function updatePlaying() {
    if (!btn) return;
    var on = false;
    var a = D.querySelectorAll('#ttmp audio, #tt-carols-root.ttcr-on');
    for (var i = 0; i < a.length; i++) { if (a[i].tagName !== 'AUDIO' || !a[i].paused) { on = true; break; } }
    btn.classList.toggle('ttmd-playing', on);
  }

  function activate() {
    if (active) return;
    active = true;
    injectCss(); build();
    if (!btn.parentNode) D.body.appendChild(btn);
    if (!tray.parentNode) D.body.appendChild(tray);
    HTML.classList.add('tt-mdock-on');
    setOpen(false);
    adopt();
    if (W.MutationObserver && !mo) {
      mo = new MutationObserver(function () {
        if (!active || pending) return;
        pending = W.setTimeout(function () { pending = 0; adopt(); }, 120);
      });
      mo.observe(D.body, { childList: true, subtree: false });
      mo.observe(HTML, { attributes: true, attributeFilter: ['class'] });
    }
    D.addEventListener('play', updatePlaying, true);
    D.addEventListener('pause', updatePlaying, true);
  }
  function deactivate() {
    if (!active) return;
    setOpen(false);
    active = false;
    restore();
    HTML.classList.remove('tt-mdock-on');
    if (btn && btn.parentNode) btn.parentNode.removeChild(btn);
    if (tray && tray.parentNode) tray.parentNode.removeChild(tray);
  }
  function curPath() { return (location.pathname || '/').replace(/\/+$/, '') || '/'; }
  function isHome() { var p = curPath(); return p === '/' || p === '/home'; }
  function isMobile() { return mq ? mq.matches : W.innerWidth <= 768; }
  function sync() {
    if (!D.body) return;
    if (isHome() && isMobile()) activate(); else deactivate();
  }

  /* ---- v2: Nearest Chipotle finder on mobile Fat Coty's Food Reviews (/food-reviews) ----
     Exact copy of the Home Code block markup ("TT Chipotle finder v1"), styled and driven by the
     same home-trim/ttcl-css.css + ttcl-js.js, so it behaves exactly like the Home finder
     (pill -> card -> "Find my Chipotle", Nominatim -> Photon -> Overpass, Google Maps fallback). */
  var FOOD_PATH = '/food-reviews';
  var TTCL_BASE = 'https://therapytoaster.github.io/tt-live/home-trim/';
  var TTCL_HTML =
    '<div class="ttcl-wrap">' +
    '<section class="ttcl-card" id="ttcl-card" aria-label="Nearest Chipotle for @fatcoty">' +
    '<div class="ttcl-hd"><div class="ttcl-ttl"><span class="ttcl-k">\uD83C\uDF2F Nearest Chipotle</span><span class="ttcl-for">for <a href="https://x.com/fatcoty" target="_blank" rel="noopener">@fatcoty</a></span></div><button type="button" class="ttcl-x" aria-label="Minimize Chipotle finder" title="Minimize">\u2013</button></div>' +
    '<button type="button" class="ttcl-go">Find my Chipotle \uD83C\uDF2F</button>' +
    '<div class="ttcl-out" aria-live="polite"></div>' +
    '<p class="ttcl-fun">Burrito radar calibrated by <a href="https://x.com/fatcoty" target="_blank" rel="noopener">@fatcoty</a>, certified bowl inspector. Guac is extra, the vibes are free \uD83E\uDD51</p>' +
    '<p class="ttcl-fine">Your location is used once, only when you tap, to search OpenStreetMap. Map data \u00A9 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>.</p>' +
    '</section>' +
    '<button type="button" class="ttcl-pill" aria-controls="ttcl-card" aria-expanded="false">\uD83C\uDF2F <span class="ttcl-pl">Nearest </span><span>Chipotle</span></button>' +
    '</div>';
  var foodRoot = null, foodMo = null, foodPending = 0;

  function foodWanted() { return curPath() === FOOD_PATH && isMobile(); }
  function foodMount() {
    if (!D.body || !foodWanted()) return;
    HTML.classList.add('tt-mdock-food');
    var ex = D.getElementById('ttcl');
    if (ex) {
      if (ex === foodRoot && !ex.getAttribute('data-ready')) foodInit(ex);
      foodWatch();
      return;
    }
    if (!D.getElementById('ttcl-css')) {
      var l = D.createElement('link');
      l.id = 'ttcl-css'; l.rel = 'stylesheet';
      l.href = TTCL_BASE + 'ttcl-css.css?v=895f86ca';
      (D.head || HTML).appendChild(l);
    }
    var root = D.createElement('div');
    root.id = 'ttcl'; root.className = 'ttcl-closed';
    root.setAttribute('data-nosnippet', '');
    root.setAttribute('data-ttmd-food', '1');
    root.innerHTML = TTCL_HTML;
    foodRoot = root;
    D.body.appendChild(root);
    foodInit(root);
    foodWatch();
  }
  function foodInit(root) {
    /* ttcl-js.js binds itself to #ttcl when it runs and marks it data-ready */
    if (root.getAttribute('data-ready') || root.getAttribute('data-ttmd-loading')) return;
    root.setAttribute('data-ttmd-loading', '1');
    var s = D.createElement('script');
    s.id = 'ttcl-js'; s.async = false;
    s.src = TTCL_BASE + 'ttcl-js.js?v=f20161df';
    s.onload = s.onerror = function () {
      root.removeAttribute('data-ttmd-loading');
      if (s.parentNode) s.parentNode.removeChild(s);
    };
    (D.body || HTML).appendChild(s);
  }
  function foodUnmount() {
    HTML.classList.remove('tt-mdock-food');
    if (foodRoot && foodRoot.parentNode) foodRoot.parentNode.removeChild(foodRoot);
    foodRoot = null;
  }
  function foodSync() {
    if (!D.body) return;
    if (foodWanted()) foodMount(); else foodUnmount();
    sync();
  }
  function foodWatch() {
    /* the site's soft page swaps can drop body-level widgets; put ours back while still on /food-reviews */
    if (foodMo || !W.MutationObserver) return;
    foodMo = new MutationObserver(function () {
      if (foodPending) return;
      foodPending = W.setTimeout(function () { foodPending = 0; if (foodWanted() && !D.getElementById('ttcl')) foodMount(); }, 150);
    });
    foodMo.observe(D.body, { childList: true });
  }

  function start() {
    foodSync();
    if (mq) { if (mq.addEventListener) mq.addEventListener('change', foodSync); else if (mq.addListener) mq.addListener(foodSync); }
    W.addEventListener('resize', foodSync);
    W.addEventListener('orientationchange', function () { W.setTimeout(foodSync, 150); });
    W.addEventListener('popstate', function () { W.setTimeout(foodSync, 50); });
    D.addEventListener('ttpa:navigated', function () { W.setTimeout(foodSync, 50); });
    /* late-mounted widgets (Carols load async); also catches soft navigations */
    var n = 0, t = W.setInterval(function () { if (active) adopt(); foodSync(); if (++n > 40) W.clearInterval(t); }, 500);
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();
})();
