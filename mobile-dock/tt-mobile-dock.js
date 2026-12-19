/* TT HOME MOBILE WIDGET DOCK v1
   Originally consolidated the Home corner floating widgets on phones (<=768px) into one
   yellow-on-black "Widgets" toggle pill that opened a vertical tray.
   Deploy (Footer Code Injection, like neon-cross/ttnc.js):
     <script defer src="https://therapytoaster.github.io/tt-live/mobile-dock/tt-mobile-dock.js?v=1"><\/script>
   The script loads tt-mobile-dock.css from its own folder. Idempotent.
   v2: the Nearest Chipotle finder (#ttcl) leaves the mobile Home tray and is hidden on mobile Home;
   on mobile Fat Coty's Food Reviews (/food-reviews) the same finder is mounted instead (same markup,
   same home-trim/ttcl-css.css + ttcl-js.js from GitHub Pages). Desktop (>=769px) is unchanged everywhere.
   v3: the "Widgets" button and tray are removed entirely. On mobile Home (<=768px) only Toaster Carols
   (#tt-carols-root) stays, floating bottom-right above the phone quick-links dock; Toaster Radio (#ttmp),
   Shake + tilt (#ttx-chip) and the Chipotle finder (#ttcl) are hidden there. Mobile /food-reviews keeps
   its Chipotle pill. Desktop (>=769px) is unchanged everywhere.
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
  var active = false;

  function scriptBase() {
    var s = D.currentScript || D.querySelector('script[src*="mobile-dock/tt-mobile-dock.js"]');
    var src = s && s.src ? s.src : '';
    return src ? src.replace(/[^\/]*(\?.*)?$/, '') : 'https://therapytoaster.github.io/tt-live/mobile-dock/';
  }
  function injectCss() {
    if (D.getElementById('tt-mdock-css')) return;
    var l = D.createElement('link');
    l.id = 'tt-mdock-css'; l.rel = 'stylesheet';
    l.href = scriptBase() + 'tt-mobile-dock.css?v=3';
    (D.head || HTML).appendChild(l);
  }

  /* v3: no Widgets button / tray is built any more. html.tt-mdock-on only marks
     "mobile Home", where the CSS hides the other floating widgets and pins
     Toaster Carols bottom-right. Nothing is moved in the DOM. */
  function activate() {
    if (active) return;
    active = true;
    injectCss();
    HTML.classList.add('tt-mdock-on');
  }
  function deactivate() {
    if (!active) return;
    active = false;
    HTML.classList.remove('tt-mdock-on', 'tt-mdock-open');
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
    /* catches soft navigations */
    var n = 0, t = W.setInterval(function () { foodSync(); if (++n > 40) W.clearInterval(t); }, 500);
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();
})();
