/*! ttgal-ticker v1 — makes "The 3D Art Gallery" the LEAD item of the caution-stripe scroller
   (Squarespace announcement bar, sitewide). Adds one clickable item in front of the existing
   "Welcome to this..." text; nothing is removed. Skips /art-gallery itself and the editor iframe.
   Load from Footer Code Injection after gottem-box-v1.js:
     <script src="https://therapytoaster.github.io/tt-live/home-gallery/ttgal-ticker-v1.js?v=1" defer></script> */
(function () {
  var W = window, D = document;
  /* ttgal v1.1 — Home card #ttgal: upgrade the 3-wing row to all 4 wings (2x2) with the live gallery counts.
     Counts follow art-gallery itself: pieces of the cross-chain (_x) artists are moved out of their chain wing
     into The Crossroads, nothing duplicated, so the 4 wings sum to the gallery total.
     Glitch Chamber 303 · Collector's Archive 211 · Skull Vault 584 · The Crossroads 332 = 1,430 (Dec 14 data, live Dec 19).
     Placed before the ticker's duplicate/iframe/art-gallery early returns, so it also runs in the
     Squarespace editor preview iframe. Only touches #ttgal. Idempotent. */
  var G4 = [
    ['#9b5cff', 'ETH', 'Glitch Chamber', 303],
    ['#2c7bff', 'TEZ', 'Collector\'s Archive', 211],
    ['#14f195', 'SOL', 'Skull Vault', 584],
    ['#FF2BD6', 'XR', 'Crossroads', 332]
  ];
  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function card4css() {
    if (D.getElementById('ttgal-4-css')) return;
    var s = D.createElement('style');
    s.id = 'ttgal-4-css';
    /* same rules as ttgal-v1.css, repeated here so the 2x2 layout holds even if a cached older CSS is served */
    s.textContent = '#ttgal.gl-4 .gl-wings{grid-template-columns:repeat(2,minmax(0,1fr))}' +
      '#ttgal.gl-4 .gl-w{padding:7px 8px 8px}' +
      '@media (max-width:520px){#ttgal.gl-4 .gl-wings{gap:6px}#ttgal.gl-4 .gl-w{padding:6px 5px 7px}' +
      '#ttgal.gl-4 .gl-wn{font-size:13px}#ttgal.gl-4 .gl-wc{font-size:9px;letter-spacing:.16em}#ttgal.gl-4 .gl-wp{font-size:9px;letter-spacing:.06em}}';
    (D.head || D.documentElement).appendChild(s);
  }
  function upgradeCard() {
    var card = D.getElementById('ttgal');
    if (!card || card.getAttribute('data-gl4') === '1') return !!card;
    var box = card.querySelector('.gl-wings');
    if (!box) return false;
    try {
      card4css();
      var total = 0, html = '';
      for (var i = 0; i < G4.length; i++) {
        var w = G4[i]; total += w[3];
        html += '<span class="gl-w" style="--wc:' + w[0] + '"><span class="gl-wc">' + w[1] + '</span>' +
          '<span class="gl-wn">' + w[2] + '</span><span class="gl-wp">' + fmt(w[3]) + ' pieces</span></span>';
      }
      box.innerHTML = html;
      var b = card.querySelector('.gl-sub b');
      if (b) b.textContent = fmt(total);
      card.setAttribute('aria-label', 'The 3D Art Gallery. Walk through four wings: the Ethereum and Base Glitch Chamber, ' +
        'the Tezos Collector\'s Archive, the Solana Skull Vault and The Crossroads for cross-chain artists, ' +
        fmt(total) + ' pieces in all. Enter the gallery.');
      card.className += (card.className ? ' ' : '') + 'gl-4';
      card.setAttribute('data-gl4', '1');
    } catch (e) {}
    return true;
  }
  function cardGo() {
    if (upgradeCard() || !/^\/?$|^\/home\/?$/i.test(location.pathname || '/')) return;
    var n = 0, t = setInterval(function () { if (upgradeCard() || ++n > 40) clearInterval(t); }, 250);
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', cardGo); else cardGo();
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
