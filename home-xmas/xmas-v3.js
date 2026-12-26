/*! ttxmas v3 — Christmas theme stays OFF (removed Dec 26, 2026 at Coty's request).
   Now acts as the Home-only loader for the year-round neon theme:
   https://therapytoaster.github.io/tt-live/home-neon/neon-v1.js?v=1
   The Home code block (ttxmas-boot) still loads this file, so no Squarespace change is needed.
   Runs only on / and /home (or localhost previews). Clears any leftover ttxmas nodes/classes.
*/
(function (W, D) {
  'use strict';
  if (W.ttXmasRun) return;
  W.ttXmasRun = 1;
  try {
    var nodes = D.querySelectorAll('#ttxmas-root,#ttxmas-snow,#ttxmas-sleigh,#ttxmas-sleigh-wrap,.ttxmas-hat');
    for (var i = 0; i < nodes.length; i++) { if (nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]); }
    var st = D.getElementById('ttxmas-css');
    if (st && st.parentNode) st.parentNode.removeChild(st);
    if (D.documentElement) {
      D.documentElement.classList.remove('ttxmas-on', 'ttxmas-park', 'ttxmas-reduced');
      D.documentElement.style.removeProperty('--ttxmas-root-h');
    }
    if (D.body) D.body.classList.remove('ttxmas-on');
  } catch (e) {}

  var path = (W.location.pathname || '/').replace(/\/+$/, '');
  var host = W.location.hostname || '';
  var local = /^(localhost|127\.0\.0\.1)$/.test(host);
  if (path !== '' && path !== '/home' && !local) return;

  var FALLBACK = 'https://therapytoaster.github.io/tt-live/home-neon/neon-v1.js?v=1';
  var SRC = '';
  try { SRC = (D.currentScript && D.currentScript.src) || ''; } catch (e) {}
  if (!SRC) {
    var me = D.getElementById('ttxmas-src');
    if (me && me.src) SRC = me.src;
  }
  var url = FALLBACK;
  try { if (SRC) url = new URL('../home-neon/neon-v1.js?v=1', SRC).href; } catch (e) { url = FALLBACK; }
  if (D.getElementById('ttneon-src')) return;
  var s = D.createElement('script');
  s.id = 'ttneon-src';
  s.async = true;
  s.src = url;
  s.onerror = function () {
    if (s.src !== FALLBACK && /^https?:/.test(SRC) && SRC.indexOf('therapytoaster.github.io') < 0) {
      /* local/preview copy missing next to this file: fall back to the hosted file */
      var f = D.createElement('script');
      f.async = true;
      f.src = FALLBACK;
      (D.head || D.documentElement).appendChild(f);
    }
  };
  (D.head || D.documentElement).appendChild(s);
})(window, document);
