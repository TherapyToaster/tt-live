/*! ttgal-ticker v1 — makes "The 3D Art Gallery" the LEAD item of the caution-stripe scroller
   (Squarespace announcement bar, sitewide). Adds one clickable item in front of the existing
   "Welcome to this..." text; nothing is removed. Skips /art-gallery itself and the editor iframe.
   Load from Footer Code Injection after gottem-box-v1.js:
     <script src="https://therapytoaster.github.io/tt-live/home-gallery/ttgal-ticker-v1.js?v=1" defer></script> */
(function () {
  var W = window, D = document;
  if (W.__ttGalTicker) return;
  W.__ttGalTicker = 1;
  try { if (W.self !== W.top) return; } catch (e) { return; }
  var P = (location.pathname || '/').replace(/\/+$/, '');
  if (/^\/art-gallery(\/|$)/i.test(P)) return;

  var SEL = '#announcement-bar-text-inner-id p, .sqs-announcement-bar-text-inner p';
  var RM = W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)');

  function css() {
    if (D.getElementById('ttgal-tick-css')) return;
    var s = D.createElement('style');
    s.id = 'ttgal-tick-css';
    s.textContent =
      '.sqs-announcement-bar-text-inner p.tt-gtk-p{display:inline-flex!important;flex-flow:row nowrap!important;align-items:baseline!important}' +
      '.sqs-announcement-bar-text-inner p.tt-gtk-p>strong{order:-1;position:relative;display:block;flex:none;white-space:nowrap;pointer-events:none;padding-right:clamp(18px,2.4vw,36px)}' +
      '.sqs-announcement-bar-text-inner p a.tt-gtk{order:-2;position:relative;display:block;flex:none;white-space:nowrap;' +
        'pointer-events:auto!important;cursor:pointer;text-decoration:none!important;font-weight:700;' +
        'font-size:clamp(20px,3.2vw,36px)!important;letter-spacing:.06em;text-transform:none;color:#FFD400!important;' +
        'text-shadow:0 0 10px rgba(255,212,0,.7);padding-right:clamp(18px,2.4vw,36px)}' +
      '.sqs-announcement-bar-text-inner p a.tt-gtk *{font-size:inherit!important;color:inherit!important;letter-spacing:inherit}' +
      '.sqs-announcement-bar-text-inner p a.tt-gtk .tt-gtk-new{display:inline-block;margin-right:.45em;padding:0 .35em;border-radius:3px;' +
        'background:#FFD400;color:#000!important;text-shadow:none;font-weight:900;letter-spacing:.12em}' +
      '.sqs-announcement-bar-text-inner p a.tt-gtk .tt-gtk-go{display:inline-block;margin-left:.5em;padding:0 .55em;border-radius:999px;' +
        'background:#FFD400;color:#000!important;text-shadow:none;font-weight:900;letter-spacing:.08em;font-size:.72em!important;vertical-align:.1em}' +
      '.sqs-announcement-bar-text-inner p a.tt-gtk:hover,.sqs-announcement-bar-text-inner p a.tt-gtk:focus-visible{' +
        'text-shadow:-3px 0 #00edff,3px 0 #ff37cf,0 0 14px #FFD400;outline:none}' +
      '@media (prefers-reduced-motion:reduce){.sqs-announcement-bar-text-inner p.tt-gtk-p{display:block!important}.sqs-announcement-bar-text-inner p a.tt-gtk{display:block;padding:0 0 .25em}}';
    (D.head || D.documentElement).appendChild(s);
  }

  var base = 0, lastW = 0;
  function retime(p) {
    /* keep the original scroll speed: the loop is 31s for the original width, so scale with added width */
    if (RM && RM.matches) return;
    var w = p.scrollWidth, a = p.querySelector('a.tt-gtk');
    if (!a || !w) return;
    var added = a.getBoundingClientRect().width + 20;
    if (w - added < 100 || Math.abs(w - lastW) < 2) return;
    lastW = w;
    var dur = Math.round(31 * w / (w - added));
    p.style.setProperty('animation-duration', dur + 's,2.6s', 'important');
  }

  function put() {
    var p = D.querySelector(SEL);
    if (!p) return false;
    if (p.querySelector('a.tt-gtk')) return true;
    css();
    var a = D.createElement('a');
    a.className = 'tt-gtk';
    a.href = '/art-gallery';
    a.setAttribute('aria-label', 'New: The 3D Art Gallery is open. Walk in.');
    a.innerHTML = '<span class="tt-gtk-new">NEW</span>' +
      '<span class="tt-gtk-t">\uD83D\uDDBC\uFE0F The 3D Art Gallery is open \u2014 walk right in</span>' +
      '<span class="tt-gtk-go">ENTER \u25B6</span>';
    a.addEventListener('click', function (e) { e.stopPropagation(); });
    p.className += (p.className ? ' ' : '') + 'tt-gtk-p';
    p.insertBefore(a, p.firstChild);
    retime(p);
    W.addEventListener('resize', function () { lastW = 0; retime(p); });
    if (D.fonts && D.fonts.ready) D.fonts.ready.then(function () { lastW = 0; retime(p); });
    return true;
  }

  function go() {
    if (put()) return;
    var n = 0, t = setInterval(function () { if (put() || ++n > 40) clearInterval(t); }, 250);
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', go); else go();
})();
