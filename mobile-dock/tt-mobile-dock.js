/* TT HOME MOBILE WIDGET DOCK v1
   Consolidates the Home corner floating widgets on phones (<=768px) into one
   yellow-on-black toggle pill (bottom-right, above the phone quick-links dock #ttx-dock)
   that opens a vertical tray. Desktop (>=769px) is never touched: the widgets are only
   moved into the tray while the mobile query matches, and are put back exactly where
   they were when the viewport grows past 768px.
   Deploy (Footer Code Injection, like neon-cross/ttnc.js):
     <script defer src="https://therapytoaster.github.io/tt-live/mobile-dock/tt-mobile-dock.js?v=1"><\/script>
   The script loads tt-mobile-dock.css from its own folder. Home only. Idempotent.
   Skips the Squarespace editor iframe and /config. ASCII only. */
(function () {
  'use strict';
  var D = document, W = window;
  if (W.__ttMobileDock) return; W.__ttMobileDock = 1;
  try { if (W.self !== W.top) return; } catch (e) { return; }
  var path = (location.pathname || '/').replace(/\/+$/, '') || '/';
  if (/\/config(\/|$)/.test(path)) return;
  if (!(path === '/' || path === '/home')) return;

  var MQ = '(max-width: 768px)';
  var mq = W.matchMedia ? W.matchMedia(MQ) : null;
  var HTML = D.documentElement;

  /* widgets gathered into the tray, in tray order */
  var ITEMS = [
    { id: 'ttmp', label: 'Toaster Radio' },
    { id: 'tt-carols-root', label: 'Toaster Carols' },
    { id: 'ttcl', label: 'Nearest Chipotle' },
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
    l.href = scriptBase() + 'tt-mobile-dock.css?v=1';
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
    btn.setAttribute('aria-label', 'Open widgets: Toaster Radio, Toaster Carols, Nearest Chipotle');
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
      btn.setAttribute('aria-label', (open ? 'Close' : 'Open') + ' widgets: Toaster Radio, Toaster Carols, Nearest Chipotle');
    }
    if (tray) { tray.setAttribute('aria-hidden', open ? 'false' : 'true'); tray.inert = !open; }
    if (open && tray) {
      /* Chipotle card should be usable right away */
      var c = D.getElementById('ttcl');
      if (c && tray.contains(c)) c.classList.remove('ttcl-closed');
    }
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
  function sync() {
    if (!D.body) return;
    if (mq ? mq.matches : W.innerWidth <= 768) activate(); else deactivate();
  }
  function start() {
    sync();
    if (mq) { if (mq.addEventListener) mq.addEventListener('change', sync); else if (mq.addListener) mq.addListener(sync); }
    W.addEventListener('resize', sync);
    W.addEventListener('orientationchange', function () { W.setTimeout(sync, 150); });
    /* late-mounted widgets (Chipotle / Carols load async) */
    var n = 0, t = W.setInterval(function () { if (active) adopt(); if (++n > 40) W.clearInterval(t); }, 500);
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();
})();
