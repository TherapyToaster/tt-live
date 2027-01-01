/*! ttneon v8 — Therapy Toaster Home year-round neon theme (Mr. Toasty).
   Top neon LED strip, neon section dividers, synthwave road grid + cruising Cybertruck,
   Easter eggs (click the Cybertruck / mini toaster) and a compact Vibe Switcher.
   Loaded by home-xmas/xmas-v3.js (the Home ttxmas-boot tag). Home only: / and /home.
   CSS prefix ttneon-. Vibe choice persists in localStorage "tt_home_neon_vibe".
   prefers-reduced-motion: lights stay on without chasing, truck parked, no bursts/glitch shake.
   Decorative layers are pointer-events:none; only the truck, toaster, switcher, Butter Sold Here sign and pill links are clickable.
   v2 (Dec 27, 2026): each vibe transforms the whole Home page (ambient backdrop, card neon, headings,
   dividers, LEDs, road + Cybertruck), with a mode-switch pulse and a color-coded switcher pill. Off = stock site.
   v3 (Dec 27, 2026): chunky top neon LED bar (dark mounting rail, glowing tube, big white-core bulbs, downward wash);
   the page is pushed down by the bar height so the announcement ticker and nav stay clear. Off removes the spacing.
   v8 (Dec 31, 2026): Butter Sold Here sign links to the shop.
   v7 (Dec 31, 2026): animated Butter Sold Here neon sign above Live from the Toaster.
   v6 (Dec 29, 2026): toaster click launches random physics toast: varied launch angles/speeds, edge ricochets with crumb bursts,
   six burst flavors (cannon, volley, fountain, pinball, popcorn, spiral), mini/giant slices, neon glitch toast and skulls.
   v5 (Dec 29, 2026): toaster click launches a full-screen wave of spinning toast, crumbs and sparks.
   v4 (Dec 29, 2026): clearly labeled two-line Vibe Switcher with action text, active mode and four mode indicators.
*/
(function (W, D) {
  'use strict';
  if (W.ttNeonRun) return;
  W.ttNeonRun = 1;

  var path = (W.location.pathname || '/').replace(/\/+$/, '');
  var host = W.location.hostname || '';
  var local = /^(localhost|127\.0\.0\.1)$/.test(host);
  if (path !== '' && path !== '/home' && !local) return;

  var KEY = 'tt_home_neon_vibe';
  var MODES = ['yellow', 'cyber', 'rgb', 'off'];
  var NAMES = { yellow: 'Toasty Yellow', cyber: 'Cyberpunk', rgb: 'Glitch RGB', off: 'Off' };
  var MARS = 'https://therapytoaster.github.io/games/cybertruck-then-mars/';
  var TOWN = '/town';

  var reduced = false;
  try { reduced = !!(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}

  function readMode() {
    try {
      var v = W.localStorage.getItem(KEY);
      if (MODES.indexOf(v) >= 0) return v;
    } catch (e) {}
    return 'yellow';
  }
  function saveMode(v) { try { W.localStorage.setItem(KEY, v); } catch (e) {} }
  var mode = readMode();

  /* ---------------- SVG art ---------------- */
  function skullSVG(cls, fill) {
    return '<svg class="' + cls + '" viewBox="0 0 24 26" aria-hidden="true" focusable="false">' +
      '<path d="M12 1.5C6.2 1.5 2.5 5.4 2.5 10.6c0 3 1.3 5.2 3.2 6.6v3.6c0 1 .8 1.7 1.7 1.7h9.2c.9 0 1.7-.7 1.7-1.7v-3.6c1.9-1.4 3.2-3.6 3.2-6.6C21.5 5.4 17.8 1.5 12 1.5z" fill="' + fill + '"/>' +
      '<ellipse cx="8.2" cy="11" rx="2.6" ry="3" fill="#0a0a0a"/><ellipse cx="15.8" cy="11" rx="2.6" ry="3" fill="#0a0a0a"/>' +
      '<path d="M12 14.6l-1.3 2.6h2.6z" fill="#0a0a0a"/>' +
      '<path d="M9.2 19.2v3M12 19.2v3M14.8 19.2v3" stroke="#0a0a0a" stroke-width="1"/>' +
      '</svg>';
  }
  function toastSVG(cls) {
    return '<svg class="' + cls + '" viewBox="0 0 26 26" aria-hidden="true" focusable="false">' +
      '<path d="M5 9.5C5 5.6 8.2 3 13 3s8 2.6 8 6.5c0 1.6-.8 2.6-1.6 3.2V22c0 .6-.4 1-1 1H7.6c-.6 0-1-.4-1-1v-9.3C5.8 12.1 5 11.1 5 9.5z" fill="#f6c453" stroke="#7a4a12" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<path d="M7.6 10c0-2.6 2.2-4.3 5.4-4.3s5.4 1.7 5.4 4.3c0 1-.5 1.7-1.1 2.1V20H8.7v-7.9C8.1 11.7 7.6 11 7.6 10z" fill="#ffe6a3"/>' +
      '</svg>';
  }
  function toasterSVG() {
    return '<svg viewBox="0 0 32 30" aria-hidden="true" focusable="false">' +
      '<path class="ttneon-toast-slice" d="M10 12C10 8.6 12.4 7 16 7s6 1.6 6 5c0 1-.4 1.6-.9 2H10.9c-.5-.4-.9-1-.9-2z" fill="#f6c453" stroke="#7a4a12" stroke-width="1"/>' +
      '<rect x="4" y="12" width="24" height="14" rx="3" fill="#151515" stroke="currentColor" stroke-width="1.8"/>' +
      '<rect x="9" y="13" width="14" height="2.2" rx="1" fill="#000"/>' +
      '<circle cx="23.5" cy="20" r="1.6" fill="currentColor"/>' +
      '<path d="M8 26v2M24 26v2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M28 16h2.5v4H28" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
      '</svg>';
  }

  function wheel(cx) {
    var cy = 121, s = '';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="25" fill="#070707" stroke="#1d1f22" stroke-width="2"/>';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="15.5" fill="#15171a" stroke="#9ea4aa" stroke-width="1.6"/>';
    s += '<g class="ttneon-spokes">';
    for (var k = 0; k < 6; k++) {
      var a = (k * 60) * Math.PI / 180;
      var x1 = cx + Math.cos(a) * 4.5, y1 = cy + Math.sin(a) * 4.5;
      var x2 = cx + Math.cos(a) * 14.5, y2 = cy + Math.sin(a) * 14.5;
      s += '<path d="M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'L' + x2.toFixed(1) + ' ' + y2.toFixed(1) + '" stroke="#c9ced3" stroke-width="2.6" stroke-linecap="round"/>';
    }
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="4.6" fill="#2a2d31" stroke="#e3e7ea" stroke-width="1.2"/>';
    s += '</g>';
    /* tire tread ticks */
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="21.5" fill="none" stroke="#2b2d30" stroke-width="1.2" stroke-dasharray="3 4"/>';
    return s;
  }

  function truckSVG() {
    var body = 'M14 108 L14 66 L176 27 L262 30 L372 76 L384 84 L384 108 L352 108 L346 95 L334 87 L318 84 L302 87 L290 95 L284 108 L166 108 L160 95 L148 87 L132 84 L116 87 L104 95 L98 108 Z';
    return '<svg class="ttneon-truck-svg" viewBox="0 0 470 160" aria-hidden="true" focusable="false">' +
      '<defs>' +
        '<linearGradient id="ttneon-steel" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#f4f6f8"/><stop offset=".28" stop-color="#c9ced3"/><stop offset=".55" stop-color="#9aa0a6"/>' +
          '<stop offset=".8" stop-color="#c3c8cd"/><stop offset="1" stop-color="#6f757b"/>' +
        '</linearGradient>' +
        '<linearGradient id="ttneon-steel2" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0" stop-color="#8b9197"/><stop offset=".5" stop-color="#dfe3e6"/><stop offset="1" stop-color="#a4aab0"/>' +
        '</linearGradient>' +
        '<linearGradient id="ttneon-glass" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0" stop-color="#1b2230"/><stop offset="1" stop-color="#05070b"/>' +
        '</linearGradient>' +
        '<linearGradient id="ttneon-beam" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0" stop-color="#ffffff" stop-opacity=".85"/><stop offset=".25" stop-color="var(--ttn-hi)" stop-opacity=".45"/><stop offset="1" stop-color="var(--ttn-hi)" stop-opacity="0"/>' +
        '</linearGradient>' +
        '<radialGradient id="ttneon-under" cx=".5" cy=".5" r=".5">' +
          '<stop offset="0" stop-color="var(--ttn-u)" stop-opacity=".95"/><stop offset=".55" stop-color="var(--ttn-u)" stop-opacity=".45"/><stop offset="1" stop-color="var(--ttn-u)" stop-opacity="0"/>' +
        '</radialGradient>' +
        '<clipPath id="ttneon-bodyclip"><path d="' + body + '"/></clipPath>' +
      '</defs>' +
      /* headlight beam cone */
      '<path class="ttneon-beam" d="M386 77 L470 50 L470 138 L386 89 Z" fill="url(#ttneon-beam)"/>' +
      /* neon underglow cast on the road */
      '<ellipse class="ttneon-under" cx="196" cy="143" rx="190" ry="13" fill="url(#ttneon-under)"/>' +
      '<ellipse cx="196" cy="145" rx="170" ry="5" fill="#000" opacity=".55"/>' +
      /* wheels */
      wheel(132) + wheel(318) +
      /* body */
      '<path d="' + body + '" fill="url(#ttneon-steel)" stroke="#2b2f33" stroke-width="2" stroke-linejoin="miter"/>' +
      '<path class="ttneon-rim" d="' + body + '" fill="none" stroke="#00F0FF" stroke-width="2.6" stroke-linejoin="miter"/>' +
      '<g clip-path="url(#ttneon-bodyclip)">' +
        /* facet shading: sail panel highlight, door shading, lower rocker */
        '<path d="M14 66 L176 27 L262 30 L236 62 L120 70 L14 80 Z" fill="#ffffff" opacity=".22"/>' +
        '<path d="M176 27 L262 30 L372 76 L300 70 L236 62 Z" fill="#ffffff" opacity=".10"/>' +
        '<path d="M14 96 L384 92 L384 108 L14 108 Z" fill="#3d4247" opacity=".45"/>' +
        '<path d="M120 70 L236 62 L300 70 L372 76" fill="none" stroke="#5d6369" stroke-width="1.4" opacity=".8"/>' +
        '<path d="M236 62 L226 108" stroke="#4a4f54" stroke-width="1.4" opacity=".8"/>' +
        '<path d="M120 70 L112 108" stroke="#4a4f54" stroke-width="1.2" opacity=".6"/>' +
        '<path d="M300 70 L306 100" stroke="#4a4f54" stroke-width="1.2" opacity=".6"/>' +
        /* dark geometric wheel arches */
        '<path d="M96 110 L102 92 L116 82 L132 79 L148 82 L162 92 L168 110 Z" fill="#0c0d0f" stroke="#3a3e42" stroke-width="1.2"/>' +
        '<path d="M282 110 L288 92 L302 82 L318 79 L334 82 L348 92 L354 110 Z" fill="#0c0d0f" stroke="#3a3e42" stroke-width="1.2"/>' +
      '</g>' +
      /* windows: angled tinted glass following the wedge */
      '<path d="M126 65 L177 34 L236 36 L236 60 Z" fill="url(#ttneon-glass)" stroke="#3b4148" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<path d="M242 36.5 L259 37 L330 66 L242 60 Z" fill="url(#ttneon-glass)" stroke="#3b4148" stroke-width="1.4" stroke-linejoin="round"/>' +
      '<path d="M134 62 L176 38" stroke="#8fd8ff" stroke-width="1.4" opacity=".35" stroke-linecap="round"/>' +
      '<path d="M250 40 L290 56" stroke="#8fd8ff" stroke-width="1.2" opacity=".28" stroke-linecap="round"/>' +
      /* door handles */
      '<path d="M196 72 L214 71" stroke="#3a3f44" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M252 72 L270 72" stroke="#3a3f44" stroke-width="2.2" stroke-linecap="round"/>' +
      /* Mr. Toasty yellow skull badge on the door */
      '<g transform="translate(160 68) scale(1.08)">' + skullSVG('ttneon-badge', '#FFD400').replace('<svg ', '<svg width="24" height="26" ') + '</g>' +
      /* bed tonneau lines */
      '<path d="M26 70 L112 52 M30 78 L114 61" stroke="#6d7379" stroke-width="1" opacity=".55"/>' +
      /* front LED lightbar */
      '<path class="ttneon-lightbar-glow" d="M372 75 L385 82" stroke="var(--ttn-hi)" stroke-width="9" stroke-linecap="round" opacity=".55"/>' +
      '<path class="ttneon-lightbar" d="M372 75 L385 82" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>' +
      /* rear red taillight bar */
      '<path class="ttneon-tail" d="M14 70 L14 84" stroke="#ff2a2a" stroke-width="3.4" stroke-linecap="round"/>' +
      '<path d="M14 70 L14 84" stroke="#ff2a2a" stroke-width="9" stroke-linecap="round" opacity=".35"/>' +
      /* neon side skirt line */
      '<path class="ttneon-skirt" d="M168 106 L282 106" stroke="var(--ttn-u)" stroke-width="2.4" stroke-linecap="round"/>' +
      '</svg>';
  }

  /* ---------------- CSS ---------------- */
  var CSS = '' +
  'html.ttneon-on{--ttn-a:#FFD400;--ttn-b:#fff4c2;--ttn-c:#ffb000;--ttn-u:#FFD400;--ttn-hi:#fff7d6;--ttn-grid:#FFD400;--ttn-grid2:#ff9d00}' +
  'html.ttneon-on[data-ttneon="cyber"]{--ttn-a:#00F0FF;--ttn-b:#FF2A85;--ttn-c:#FFD400;--ttn-u:#FF2A85;--ttn-hi:#d8fbff;--ttn-grid:#00F0FF;--ttn-grid2:#FF2A85}' +
  'html.ttneon-on[data-ttneon="rgb"]{--ttn-a:#ff3bd4;--ttn-b:#00f0ff;--ttn-c:#FFD400;--ttn-u:#7a5cff;--ttn-hi:#ffffff;--ttn-grid:#00f0ff;--ttn-grid2:#ff3bd4}' +

  /* top LED strip */
  '#ttneon-top{position:fixed;left:0;right:0;top:0;height:9px;z-index:10001;pointer-events:none;overflow:hidden;' +
    'background:linear-gradient(180deg,#050505,#0d0d0d);box-shadow:0 1px 0 rgba(255,255,255,.06),0 3px 14px -2px var(--ttn-a);' +
    'animation:ttneon-power 1.4s ease-out both}' +
  '#ttneon-top .ttneon-leds{position:absolute;inset:0;display:flex;align-items:center;justify-content:space-between;padding:0 3px}' +
  '#ttneon-top i{display:block;flex:none;width:16px;height:4px;border-radius:2px;background:var(--ttn-a);' +
    'box-shadow:0 0 4px var(--ttn-a),0 0 9px var(--ttn-a);opacity:.55;animation:ttneon-chase 2.4s linear infinite;animation-delay:calc(var(--i) * -0.06s)}' +
  '#ttneon-top i:nth-child(9n+5){background:var(--ttn-b);box-shadow:0 0 4px var(--ttn-b),0 0 9px var(--ttn-b)}' +
  '#ttneon-top i:nth-child(9n){background:var(--ttn-c);box-shadow:0 0 4px var(--ttn-c),0 0 9px var(--ttn-c)}' +
  '#ttneon-top .ttneon-sweep{position:absolute;top:0;bottom:0;width:18%;left:-20%;' +
    'background:linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent);mix-blend-mode:screen;animation:ttneon-sweep 3.6s linear infinite}' +
  '@keyframes ttneon-chase{0%,100%{opacity:.38}6%{opacity:1}18%{opacity:.38}}' +
  '@keyframes ttneon-sweep{0%{left:-20%}100%{left:102%}}' +
  '@keyframes ttneon-power{0%{opacity:0;filter:brightness(3)}12%{opacity:.2}20%{opacity:0}32%{opacity:1}40%{opacity:.35}52%{opacity:1}100%{opacity:1}}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top i,html.ttneon-on[data-ttneon="rgb"] .ttneon-div i{animation-name:ttneon-chase,ttneon-hue;animation-duration:2.4s,6s;animation-timing-function:linear,linear;animation-iteration-count:infinite,infinite}' +
  '@keyframes ttneon-hue{0%{filter:hue-rotate(0deg)}100%{filter:hue-rotate(360deg)}}' +
  '@media (max-width:767px){#ttneon-top{height:7px}#ttneon-top i{width:11px;height:3px}}' +

  /* section dividers */
  '.ttneon-div{position:relative;display:block;width:100%;height:34px;margin:0;padding:0;pointer-events:none;overflow:visible;z-index:3;' +
    'background:radial-gradient(ellipse 40% 100% at 50% 50%,color-mix(in srgb,var(--ttn-a) 22%,transparent),transparent 70%)}' +
  '.ttneon-div .ttneon-line{position:absolute;left:6%;right:6%;top:50%;height:3px;margin-top:-1.5px;border-radius:2px;' +
    'background:linear-gradient(90deg,transparent,var(--ttn-a) 12%,var(--ttn-b) 50%,var(--ttn-a) 88%,transparent);' +
    'box-shadow:0 0 6px var(--ttn-a),0 0 18px var(--ttn-a),0 0 34px var(--ttn-a);opacity:1}' +
  '.ttneon-div .ttneon-leds{position:absolute;left:10%;right:10%;top:50%;height:6px;margin-top:-3px;display:flex;align-items:center;justify-content:space-between}' +
  '.ttneon-div i{display:block;width:6px;height:6px;border-radius:50%;background:#fff;box-shadow:0 0 6px var(--ttn-b),0 0 12px var(--ttn-a);opacity:.35;' +
    'animation:ttneon-chase 3s linear infinite;animation-delay:calc(var(--i) * -0.09s)}' +
  '.ttneon-div .ttneon-gem{position:absolute;left:50%;top:50%;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;transform:rotate(45deg);' +
    'background:var(--ttn-b);box-shadow:0 0 8px var(--ttn-a),0 0 18px var(--ttn-a);animation:ttneon-pulse 2.6s ease-in-out infinite}' +
  '@keyframes ttneon-pulse{0%,100%{opacity:.7;transform:rotate(45deg) scale(.9)}50%{opacity:1;transform:rotate(45deg) scale(1.15)}}' +
  '@supports not (background:color-mix(in srgb,red 20%,transparent)){.ttneon-div{background:none}}' +
  '@media (max-width:767px){.ttneon-div{height:26px}.ttneon-div .ttneon-line{left:4%;right:4%}}' +

  /* road */
  '#ttneon-road{position:relative;z-index:3;display:block;width:100%;height:250px;overflow:hidden;isolation:isolate;background:#030207;' +
    'border-top:1px solid rgba(255,255,255,.05);contain:layout paint}' +
  '#ttneon-road .ttneon-sky{position:absolute;inset:0 0 42% 0;background:' +
    'radial-gradient(ellipse 60% 90% at 50% 100%,color-mix(in srgb,var(--ttn-grid2) 38%,transparent),transparent 70%),' +
    'linear-gradient(180deg,#030207 0%,#0b0616 60%,#1a0a24 100%)}' +
  '#ttneon-road .ttneon-stars{position:absolute;inset:0 0 45% 0;opacity:.7;background-image:' +
    'radial-gradient(1px 1px at 12% 30%,#fff,transparent),radial-gradient(1px 1px at 28% 62%,#fff,transparent),radial-gradient(1.4px 1.4px at 41% 22%,#ffe9a8,transparent),' +
    'radial-gradient(1px 1px at 57% 48%,#fff,transparent),radial-gradient(1px 1px at 69% 18%,#fff,transparent),radial-gradient(1.3px 1.3px at 83% 55%,#bff6ff,transparent),' +
    'radial-gradient(1px 1px at 91% 28%,#fff,transparent),radial-gradient(1px 1px at 6% 70%,#fff,transparent),radial-gradient(1px 1px at 48% 75%,#fff,transparent)}' +
  '#ttneon-road .ttneon-sun{position:absolute;left:50%;bottom:42%;width:150px;height:150px;margin:0 0 -75px -75px;border-radius:50%;' +
    'background:linear-gradient(180deg,#fff3a0 0%,var(--ttn-a) 35%,var(--ttn-grid2) 100%);' +
    'box-shadow:0 0 40px var(--ttn-grid2),0 0 90px color-mix(in srgb,var(--ttn-grid2) 60%,transparent);' +
    '-webkit-mask-image:linear-gradient(180deg,#000 0 52%,transparent 52% 56%,#000 56% 64%,transparent 64% 67%,#000 67% 76%,transparent 76% 80%,#000 80% 100%);' +
    'mask-image:linear-gradient(180deg,#000 0 52%,transparent 52% 56%,#000 56% 64%,transparent 64% 67%,#000 67% 76%,transparent 76% 80%,#000 80% 100%)}' +
  '#ttneon-road .ttneon-horizon{position:absolute;left:0;right:0;bottom:42%;height:2px;background:linear-gradient(90deg,transparent,var(--ttn-grid) 20%,#fff 50%,var(--ttn-grid) 80%,transparent);' +
    'box-shadow:0 0 10px var(--ttn-grid),0 0 26px var(--ttn-grid2);z-index:2}' +
  '#ttneon-road .ttneon-floor{position:absolute;left:0;right:0;bottom:0;height:42%;overflow:hidden;background:linear-gradient(180deg,#12071c,#05030a 70%);perspective:220px;perspective-origin:50% 0%}' +
  '#ttneon-road .ttneon-grid{position:absolute;left:-60%;right:-60%;top:0;height:260%;transform-origin:50% 0;transform:rotateX(62deg);' +
    'background-image:linear-gradient(90deg,var(--ttn-grid) 0 2px,transparent 2px),linear-gradient(0deg,var(--ttn-grid2) 0 2px,transparent 2px);' +
    'background-size:70px 70px;opacity:.75;filter:drop-shadow(0 0 3px var(--ttn-grid));animation:ttneon-drive 1.6s linear infinite}' +
  '@keyframes ttneon-drive{0%{background-position:0 0,0 0}100%{background-position:0 0,0 70px}}' +
  '#ttneon-road .ttneon-floor:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(3,2,7,.55),transparent 30%,transparent 80%,rgba(0,0,0,.35));pointer-events:none}' +
  '#ttneon-road .ttneon-lane{position:absolute;left:50%;bottom:0;top:0;width:0;border-left:3px dashed rgba(255,255,255,.35);opacity:.35;z-index:1}' +

  /* truck */
  '#ttneon-road .ttneon-truck{position:absolute;bottom:6px;left:0;width:360px;height:123px;z-index:3;cursor:pointer;' +
    'animation:ttneon-cruise 16s linear infinite;will-change:transform;-webkit-tap-highlight-color:transparent;outline:none;border:0;background:none;padding:0}' +
  '#ttneon-road .ttneon-truck:focus-visible{filter:drop-shadow(0 0 6px #fff)}' +
  '#ttneon-road .ttneon-truck-svg{display:block;width:100%;height:100%;overflow:visible;animation:ttneon-bob 1.1s ease-in-out infinite}' +
  '@keyframes ttneon-cruise{0%{transform:translateX(-360px)}100%{transform:translateX(calc(100vw + 30px))}}' +
  '@keyframes ttneon-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}' +
  '#ttneon-road .ttneon-spokes{transform-box:fill-box;transform-origin:center;animation:ttneon-spin .7s linear infinite}' +
  '@keyframes ttneon-spin{to{transform:rotate(360deg)}}' +
  '#ttneon-road .ttneon-skirt,#ttneon-road .ttneon-under{transition:opacity .2s}' +
  '#ttneon-road .ttneon-truck.ttneon-flash .ttneon-lightbar{stroke:#ffffff;stroke-width:5}' +
  '#ttneon-road .ttneon-truck.ttneon-flash .ttneon-lightbar-glow{opacity:1;stroke-width:16}' +
  '#ttneon-road .ttneon-truck.ttneon-flash .ttneon-beam{opacity:1;filter:brightness(1.8)}' +
  '#ttneon-road .ttneon-beam{transition:opacity .15s}' +
  '#ttneon-road .ttneon-hint{position:absolute;right:14px;top:10px;z-index:4;pointer-events:none;font:700 11px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.12em;' +
    'color:var(--ttn-a);text-shadow:0 0 6px var(--ttn-a);opacity:.8;text-transform:uppercase}' +

  /* easter egg pill */
  '#ttneon-pill{position:absolute;left:50%;top:22px;transform:translate(-50%,-8px);z-index:6;display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;' +
    'max-width:calc(100% - 24px);padding:8px 10px 8px 14px;border-radius:999px;background:rgba(5,5,8,.92);border:1.5px solid var(--ttn-a);' +
    'box-shadow:0 0 10px var(--ttn-a),0 0 26px color-mix(in srgb,var(--ttn-a) 50%,transparent),inset 0 0 10px rgba(255,255,255,.05);' +
    'color:#fff;font:700 13px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;opacity:0;visibility:hidden;transition:opacity .25s,transform .25s,visibility 0s .25s}' +
  '#ttneon-pill.ttneon-show{opacity:1;visibility:visible;transform:translate(-50%,0);transition:opacity .25s,transform .25s}' +
  '#ttneon-pill .ttneon-pill-msg{color:var(--ttn-a);text-shadow:0 0 6px var(--ttn-a);white-space:nowrap}' +
  '#ttneon-pill a{display:inline-block;padding:5px 10px;border-radius:999px;border:1px solid var(--ttn-b);color:#fff!important;text-decoration:none!important;white-space:nowrap;' +
    'background:rgba(255,255,255,.04);box-shadow:0 0 6px color-mix(in srgb,var(--ttn-b) 60%,transparent)}' +
  '#ttneon-pill a:hover,#ttneon-pill a:focus-visible{background:var(--ttn-a);color:#000!important}' +
  '#ttneon-pill button{all:unset;cursor:pointer;width:22px;height:22px;border-radius:50%;text-align:center;line-height:22px;color:#bbb;font-size:16px}' +
  '#ttneon-pill button:hover,#ttneon-pill button:focus-visible{color:#fff}' +
  '@media (max-width:520px){#ttneon-pill{top:8px;border-radius:14px;font-size:10px;padding:5px 5px 5px 8px;gap:4px;flex-wrap:nowrap;white-space:nowrap;max-width:calc(100% - 12px)}#ttneon-pill a{padding:4px 6px}#ttneon-pill button{width:18px;height:18px;line-height:18px;flex:none}#ttneon-pill .ttneon-pill-msg{white-space:nowrap}}' +

  /* fx layer: glitch + particles */
  '#ttneon-fx{position:fixed;inset:0;z-index:99980;pointer-events:none;overflow:hidden}' +
  '#ttneon-fx .ttneon-glitch{position:absolute;inset:0;opacity:0;background:repeating-linear-gradient(0deg,rgba(255,255,255,.09) 0 1px,transparent 1px 3px),linear-gradient(90deg,rgba(0,240,255,.10),transparent 30%,transparent 70%,rgba(255,42,133,.10));mix-blend-mode:screen}' +
  '#ttneon-fx .ttneon-glitch:before,#ttneon-fx .ttneon-glitch:after{content:"";position:absolute;left:0;right:0;height:14%;background:linear-gradient(90deg,rgba(0,240,255,.22),rgba(255,42,133,.18));mix-blend-mode:screen}' +
  '#ttneon-fx .ttneon-glitch:before{top:22%}#ttneon-fx .ttneon-glitch:after{top:63%;height:8%}' +
  '#ttneon-fx.ttneon-glitching .ttneon-glitch{animation:ttneon-glitch .55s steps(2,end) both}' +
  /* no filter/transform on body or html: that would turn position:fixed layers into scrolled ones */
  '@keyframes ttneon-glitch{0%{opacity:0}10%{opacity:1;transform:translateX(-6px)}30%{opacity:.7;transform:translateX(5px)}50%{opacity:1;transform:translateX(-3px)}70%{opacity:.5;transform:translateX(4px)}100%{opacity:0;transform:none}}' +
  '@keyframes ttneon-shake{0%{filter:none}15%{filter:drop-shadow(3px 0 0 rgba(255,0,80,.55)) drop-shadow(-3px 0 0 rgba(0,240,255,.55))}45%{filter:drop-shadow(-2px 0 0 rgba(255,0,80,.45)) drop-shadow(2px 0 0 rgba(0,240,255,.45))}100%{filter:none}}' +
  '#ttneon-fx .ttneon-p{position:absolute;left:0;top:0;width:var(--s);height:var(--s);pointer-events:none;will-change:transform,opacity}' +
  '#ttneon-fx .ttneon-p svg{display:block;width:100%;height:100%;filter:drop-shadow(0 0 4px var(--ttn-a))}' +
  '.ttneon-toastburst{position:fixed;inset:0;z-index:99985;pointer-events:none;overflow:hidden;contain:strict}' +
  '.ttneon-toastburst>.ttneon-tp{position:absolute;left:0;top:0;display:block;margin:0;padding:0;box-sizing:border-box;pointer-events:none;will-change:transform,opacity}' +
  '.ttneon-toastburst .ttneon-tp svg{display:block;width:100%;height:100%;pointer-events:none;overflow:visible;filter:drop-shadow(0 2px 3px rgba(0,0,0,.65)) drop-shadow(0 0 5px var(--ttn-a,#FFD400))}' +
  '.ttneon-toastburst .ttneon-tp-spark{border-radius:50%;background:var(--c);box-shadow:0 0 6px var(--c),0 0 12px var(--c)}' +
  '.ttneon-toastburst .ttneon-tp-crumb{background:var(--c);border-radius:2px;box-shadow:0 0 3px rgba(255,196,80,.7)}' +
  '@media (prefers-reduced-motion:reduce){.ttneon-toastburst{display:none!important}}' +
  '#ttneon-fx .ttneon-spark{border-radius:50%;background:var(--c);box-shadow:0 0 6px var(--c),0 0 12px var(--c)}' +

  /* vibe dock */
  '#ttneon-dock{position:fixed;right:14px;bottom:70px;z-index:9988;display:flex;align-items:center;gap:6px;pointer-events:none}' +
  '#ttneon-dock button{pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
  '#ttneon-vibe{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 12px 0 9px;border-radius:999px;background:rgba(4,4,6,.9);' +
    'border:1.5px solid var(--ttn-a,#FFD400);box-shadow:0 0 8px var(--ttn-a,#FFD400),inset 0 0 8px rgba(255,255,255,.04);color:#fff;' +
    'font:700 11px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;white-space:nowrap}' +
  '#ttneon-vibe .ttneon-dot{width:10px;height:10px;border-radius:50%;background:var(--ttn-a,#FFD400);box-shadow:0 0 6px var(--ttn-a,#FFD400),0 0 12px var(--ttn-a,#FFD400)}' +
  'html[data-ttneon="rgb"] #ttneon-vibe .ttneon-dot{background:conic-gradient(#ff3bd4,#00f0ff,#FFD400,#ff3bd4)}' +
  'html[data-ttneon="off"] #ttneon-vibe{border-color:#555;box-shadow:none;color:#aaa}' +
  'html[data-ttneon="off"] #ttneon-vibe .ttneon-dot{background:#444;box-shadow:none}' +
  '#ttneon-vibe:focus-visible,#ttneon-toaster:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
  '#ttneon-toaster{position:relative;width:34px;height:34px;border-radius:50%;background:rgba(4,4,6,.9);border:1.5px solid var(--ttn-a);' +
    'box-shadow:0 0 8px var(--ttn-a);color:var(--ttn-a);padding:4px;display:inline-flex;align-items:center;justify-content:center}' +
  '#ttneon-toaster svg{width:24px;height:24px;overflow:visible;filter:drop-shadow(0 0 3px var(--ttn-a))}' +
  '#ttneon-toaster.ttneon-pop svg{animation:ttneon-toastpop .6s ease both}' +
  '#ttneon-toaster.ttneon-pop{animation:ttneon-toasterrecoil .6s cubic-bezier(.2,1.5,.4,1) both}' +
  '@keyframes ttneon-toasterrecoil{0%{transform:translateY(4px) scale(.82);box-shadow:0 0 4px var(--ttn-a)}30%{transform:translateY(-8px) scale(1.22) rotate(-12deg);box-shadow:0 0 10px #fff,0 0 26px var(--ttn-a),0 0 44px var(--ttn-a)}62%{transform:translateY(2px) scale(.95) rotate(7deg);box-shadow:0 0 14px var(--ttn-a)}100%{transform:none}}' +
  '@media (prefers-reduced-motion:reduce){#ttneon-toaster.ttneon-pop{animation:none}}' +
  '@keyframes ttneon-toastpop{0%{transform:none}30%{transform:translateY(-2px) rotate(-6deg)}60%{transform:translateY(1px) rotate(5deg)}100%{transform:none}}' +
  '@media (max-width:767px){#ttneon-dock{right:10px;bottom:calc(76px + env(safe-area-inset-bottom,0px))}' +
    '#ttneon-vibe{height:32px;font-size:10px;padding:0 10px 0 8px}#ttneon-toaster{width:32px;height:32px}}' +

  /* road sizing on phones */
  '@media (max-width:767px){#ttneon-road{height:190px}#ttneon-road .ttneon-truck{width:250px;height:85px;bottom:4px}' +
    '#ttneon-road .ttneon-sun{width:104px;height:104px;margin-bottom:-52px;margin-left:-52px}#ttneon-road .ttneon-hint{font-size:9px;right:10px;top:8px;bottom:auto}' +
    '@keyframes ttneon-cruise{0%{transform:translateX(-250px)}100%{transform:translateX(calc(100vw + 20px))}}}' +

  /* Off: hide lights, dividers, road; keep a subtle switcher */
  'html.ttneon-on[data-ttneon="off"] #ttneon-top,html.ttneon-on[data-ttneon="off"] .ttneon-div,html.ttneon-on[data-ttneon="off"] #ttneon-road{display:none!important}' +
  'html.ttneon-on[data-ttneon="off"] #ttneon-toaster{display:none}' +

  /* reduced motion */
  '@media (prefers-reduced-motion:reduce){' +
    '#ttneon-top,#ttneon-top i,#ttneon-top .ttneon-sweep,.ttneon-div i,.ttneon-div .ttneon-gem,#ttneon-road .ttneon-grid,#ttneon-road .ttneon-truck-svg,#ttneon-road .ttneon-spokes{animation:none!important}' +
    '#ttneon-top .ttneon-sweep{display:none}#ttneon-top i{opacity:.85}' +
    '#ttneon-road .ttneon-truck{animation:none!important;left:50%;margin-left:-165px}' +
    'html.ttneon-glitching body{animation:none!important}#ttneon-fx.ttneon-glitching .ttneon-glitch{animation:none!important}' +
  '}' +
  '@media (prefers-reduced-motion:reduce) and (max-width:767px){#ttneon-road .ttneon-truck{margin-left:-115px}}';


  /* ======================= ttneon v2: page-wide vibes ======================= */
  var CSS2 = '' +
  /* ambient backdrop: fixed, behind #siteWrapper (z 1) and above the bg canvases (z -1) */
  '#ttneon-amb{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;transition:opacity .45s ease}' +
  '#ttneon-amb i{position:absolute;inset:0;display:block;opacity:0;transition:opacity .6s ease}' +
  '#ttneon-amb .ttneon-amb-y{background:' +
    'radial-gradient(ellipse 75% 55% at 50% -8%,rgba(255,212,0,.26),transparent 70%),' +
    'radial-gradient(ellipse 55% 45% at 0% 100%,rgba(255,150,0,.16),transparent 70%),' +
    'radial-gradient(ellipse 55% 45% at 100% 100%,rgba(255,176,0,.16),transparent 70%),' +
    'radial-gradient(ellipse 120% 100% at 50% 50%,transparent 55%,rgba(60,38,0,.55) 100%)}' +
  '#ttneon-amb .ttneon-amb-c{background:' +
    'radial-gradient(ellipse 70% 60% at -5% -5%,rgba(255,42,133,.42),transparent 62%),' +
    'radial-gradient(ellipse 70% 60% at 105% 105%,rgba(0,240,255,.36),transparent 62%),' +
    'radial-gradient(ellipse 60% 50% at 105% 0%,rgba(122,60,255,.34),transparent 65%),' +
    'radial-gradient(ellipse 60% 50% at -5% 100%,rgba(122,60,255,.28),transparent 65%),' +
    'linear-gradient(180deg,rgba(11,5,24,.86),rgba(20,6,40,.8) 50%,rgba(11,5,24,.88))}' +
  '#ttneon-amb .ttneon-amb-c:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,240,255,.05) 0 1px,transparent 1px 4px)}' +
  '#ttneon-amb .ttneon-amb-r{background:' +
    'radial-gradient(ellipse 90% 70% at 50% 50%,rgba(0,40,20,.35),rgba(0,6,3,.72) 100%),' +
    'radial-gradient(ellipse 60% 50% at 0% 0%,rgba(255,0,80,.16),transparent 65%),' +
    'radial-gradient(ellipse 60% 50% at 100% 100%,rgba(0,240,255,.16),transparent 65%)}' +
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-amb .ttneon-amb-y{opacity:1}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-amb .ttneon-amb-c{opacity:1}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-amb .ttneon-amb-r{opacity:1}' +
  'html.ttneon-on[data-ttneon="off"] #ttneon-amb{opacity:0}' +

  /* color wash over the whole viewport: tints the hero wall and side art so each vibe reads page-wide */
  '#ttneon-wash{position:fixed;inset:0;z-index:99960;pointer-events:none;overflow:hidden}' +
  '#ttneon-wash i{position:absolute;inset:0;display:block;opacity:0;transition:opacity .6s ease}' +
  '#ttneon-wash .ttneon-wash-y{background:radial-gradient(ellipse 90% 70% at 50% 0%,rgba(255,212,0,.16),transparent 70%),linear-gradient(180deg,rgba(255,170,0,.07),rgba(255,140,0,.05));mix-blend-mode:screen}' +
  '#ttneon-wash .ttneon-wash-c{background:linear-gradient(160deg,rgba(255,42,133,.30),rgba(70,20,150,.26) 50%,rgba(0,240,255,.28));mix-blend-mode:color}' +
  '#ttneon-wash .ttneon-wash-c:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(40,0,90,.22),rgba(10,0,40,.30));mix-blend-mode:multiply}' +
  '#ttneon-wash .ttneon-wash-r{background:linear-gradient(180deg,rgba(20,90,50,.22),rgba(0,60,40,.26));mix-blend-mode:color}' +
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-wash .ttneon-wash-y{opacity:1}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-wash .ttneon-wash-c{opacity:.85}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-wash .ttneon-wash-r{opacity:.7}' +
  'html.ttneon-on[data-ttneon="off"] #ttneon-wash{display:none!important}' +

  /* CRT scanline overlay (Glitch RGB), never blocks clicks */
  '#ttneon-crt{position:fixed;inset:0;z-index:99970;pointer-events:none;opacity:0;transition:opacity .5s ease;' +
    'background:repeating-linear-gradient(0deg,rgba(0,0,0,.22) 0 1px,transparent 1px 3px),repeating-linear-gradient(90deg,rgba(255,0,60,.025) 0 1px,rgba(0,255,90,.025) 1px 2px,rgba(0,90,255,.025) 2px 3px);' +
    'box-shadow:inset 0 0 160px rgba(0,0,0,.55)}' +
  '#ttneon-crt:after{content:"";position:absolute;left:0;right:0;top:-20%;height:18%;background:linear-gradient(180deg,transparent,rgba(180,255,210,.06),transparent);animation:ttneon-crtroll 7s linear infinite}' +
  '@keyframes ttneon-crtroll{0%{transform:translateY(0)}100%{transform:translateY(780%)}}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-crt{opacity:1}' +

  /* mode-switch pulse */
  '#ttneon-pulse{position:fixed;inset:0;z-index:99975;pointer-events:none;opacity:0}' +
  '#ttneon-pulse.ttneon-pulse-on{animation:ttneon-pulsefx .7s ease-out both}' +
  '#ttneon-pulse[data-m="yellow"]{background:radial-gradient(ellipse at 50% 50%,rgba(255,212,0,.42),rgba(255,176,0,.12) 60%,transparent 80%)}' +
  '#ttneon-pulse[data-m="cyber"]{background:linear-gradient(120deg,rgba(255,42,133,.45),rgba(122,60,255,.25) 50%,rgba(0,240,255,.45))}' +
  '#ttneon-pulse[data-m="rgb"]{background:linear-gradient(90deg,rgba(255,0,60,.4),rgba(0,255,120,.32) 50%,rgba(0,140,255,.4))}' +
  '#ttneon-pulse[data-m="off"]{background:radial-gradient(ellipse at 100% 100%,rgba(255,255,255,.22),transparent 70%)}' +
  '@keyframes ttneon-pulsefx{0%{opacity:0}12%{opacity:1}30%{opacity:.55}42%{opacity:.85}100%{opacity:0}}' +
  'html.ttneon-on.ttneon-switching #siteWrapper{animation:ttneon-switchjit .5s steps(3,end) both}' +
  '@keyframes ttneon-switchjit{0%{transform:translateX(0)}25%{transform:translateX(-4px)}50%{transform:translateX(3px)}75%{transform:translateX(-2px)}100%{transform:none}}' +

  /* ---------- cards: shared lists ---------- */
  /* major frames */ 
  /* ---------- Toasty Yellow: signature gold neon ---------- */
  'html.ttneon-on[data-ttneon="yellow"] :is(#tt48 .t4bz,#ttw-home .tw-bz,#ttgm-home .gm-card,#ttps){' +
    'border-color:#FFD400!important;box-shadow:0 0 0 1px rgba(255,212,0,.55),0 0 22px rgba(255,212,0,.55),0 0 60px rgba(255,176,0,.28),inset 0 0 26px rgba(255,212,0,.07)!important}' +
  'html.ttneon-on[data-ttneon="yellow"] :is(#tt48 .t4c,#ttmerch .ttm-link,#ttartl,#ttgal,#ttarcb .mn-mon,#ttarcb .mn-desk,#ttnwt,#ttmb-book,#ttbk-book,#tt-art,#ttpw-root,#ttln,#ttln .ttln-it){' +
    'border-color:rgba(255,212,0,.85)!important;box-shadow:0 0 14px rgba(255,212,0,.38),0 0 36px rgba(255,176,0,.16)!important}' +
  'html.ttneon-on[data-ttneon="yellow"] :is(#tt48 .t4bz,#ttw-home .tw-bz,#ttgm-home .gm-card,#ttps,#tt48 .t4c,#ttmerch .ttm-link,#ttartl,#ttgal,#ttnwt,#ttmb-book,#ttbk-book,#tt-art,#ttpw-root,#ttln){transition:box-shadow .25s ease,border-color .25s ease}' +
  'html.ttneon-on[data-ttneon="yellow"] :is(#tt48 .t4c,#ttmerch .ttm-link,#ttgal,#ttartl,#ttnwt,#ttmb-book,#ttbk-book):hover{' +
    'border-color:#fff1a6!important;box-shadow:0 0 0 1px #FFD400,0 0 26px rgba(255,212,0,.8),0 0 70px rgba(255,176,0,.4)!important}' +
  'html.ttneon-on[data-ttneon="yellow"] :is(h1,h2,.ttdg-title,.ttnwt-h,.ttpw-h,.gm-h,.tw-h,.t4h){color:#FFD400!important;text-shadow:0 0 8px rgba(255,212,0,.85),0 0 22px rgba(255,190,0,.6),0 0 48px rgba(255,150,0,.35)!important}' +

  /* ---------- Cyberpunk: magenta / cyan / ultraviolet ---------- */
  'html.ttneon-on[data-ttneon="cyber"] :is(#tt48 .t4bz,#ttw-home .tw-bz,#ttgm-home .gm-card,#ttps){' +
    'border-color:#00F0FF!important;background-color:#0d0620!important;' +
    'box-shadow:-5px 0 0 rgba(255,42,133,.85),5px 0 0 rgba(0,240,255,.55),0 0 26px rgba(255,42,133,.6),0 0 64px rgba(0,240,255,.28),inset 0 0 40px rgba(90,30,160,.35)!important}' +
  'html.ttneon-on[data-ttneon="cyber"] :is(#tt48 .t4c,#ttmerch .ttm-link,#ttartl,#ttgal,#ttarcb .mn-mon,#ttarcb .mn-desk,#ttnwt,#ttmb-book,#ttbk-book,#tt-art,#ttpw-root,#ttln,#ttln .ttln-it){' +
    'border-color:#FF2A85!important;box-shadow:4px 4px 0 rgba(0,240,255,.75),-4px -4px 0 rgba(255,42,133,.6),0 0 22px rgba(255,42,133,.45),0 0 44px rgba(122,60,255,.3)!important}' +
  'html.ttneon-on[data-ttneon="cyber"] :is(#tt48 .t4c,#tt-art,#ttpw-root,#ttnwt,#ttgal,#ttartl){background-color:#0c061c!important}' +
  'html.ttneon-on[data-ttneon="cyber"] :is(#tt48 .t4c,#ttmerch .ttm-link,#ttgal,#ttartl,#ttnwt):hover{' +
    'border-color:#00F0FF!important;box-shadow:0 0 0 1px #00F0FF,0 0 28px rgba(0,240,255,.8),0 0 60px rgba(255,42,133,.5)!important}' +
  'html.ttneon-on[data-ttneon="cyber"] :is(h1,h2,.ttdg-title,.ttnwt-h,.ttpw-h,.gm-h,.tw-h,.t4h){' +
    'color:#00F0FF!important;text-shadow:0 0 6px rgba(0,240,255,.9),0 0 18px rgba(0,240,255,.55),3px 3px 0 rgba(255,42,133,.85)!important}' +
  'html.ttneon-on[data-ttneon="cyber"] :is(h3,.t4rh){color:#FF7AC0!important;text-shadow:0 0 8px rgba(255,42,133,.8),0 0 20px rgba(255,42,133,.4)!important}' +
  'html.ttneon-on[data-ttneon="cyber"] #header .header-nav-item a,html.ttneon-on[data-ttneon="cyber"] #header .header-nav-folder-title{text-shadow:0 0 8px rgba(0,240,255,.7)}' +

  /* ---------- Glitch RGB: VHS / CRT arcade ---------- */
  'html.ttneon-on[data-ttneon="rgb"] :is(#tt48 .t4bz,#ttw-home .tw-bz,#ttgm-home .gm-card,#ttps,#tt48 .t4c,#ttmerch .ttm-link,#ttartl,#ttgal,#ttarcb .mn-mon,#ttarcb .mn-desk,#ttnwt,#ttmb-book,#ttbk-book,#tt-art,#ttpw-root,#ttln){' +
    'animation:ttneon-prism 5s linear infinite!important}' +
  'html.ttneon-on[data-ttneon="rgb"] :is(#tt48 .t4c:nth-child(3n+1),#ttln .ttln-it:nth-child(2)){animation-delay:-1.6s!important}' +
  'html.ttneon-on[data-ttneon="rgb"] :is(#tt48 .t4c:nth-child(3n+2),#ttln .ttln-it:nth-child(3)){animation-delay:-3.3s!important}' +
  '@keyframes ttneon-prism{' +
    '0%,100%{border-color:#ff2a55;box-shadow:-5px 0 0 rgba(0,240,255,.8),5px 0 0 rgba(60,255,120,.7),0 0 24px rgba(255,42,85,.6),0 0 50px rgba(0,240,255,.25)}' +
    '33%{border-color:#39ff7a;box-shadow:-5px 0 0 rgba(255,42,85,.8),5px 0 0 rgba(0,240,255,.7),0 0 24px rgba(57,255,122,.6),0 0 50px rgba(255,42,85,.25)}' +
    '66%{border-color:#00d8ff;box-shadow:-5px 0 0 rgba(57,255,122,.8),5px 0 0 rgba(255,42,85,.7),0 0 24px rgba(0,216,255,.6),0 0 50px rgba(57,255,122,.25)}}' +
  'html.ttneon-on[data-ttneon="rgb"] :is(h1,h2,.ttdg-title,.ttnwt-h,.ttpw-h,.gm-h,.tw-h,.t4h){' +
    'color:#f4fff6!important;text-shadow:-3px 0 0 rgba(255,0,70,.9),3px 0 0 rgba(0,230,255,.9),0 2px 0 rgba(60,255,120,.55),0 0 18px rgba(255,255,255,.25)!important}' +
  'html.ttneon-on[data-ttneon="rgb"] :is(h3,.t4rh){color:#eafff0!important;text-shadow:-2px 0 0 rgba(255,0,70,.85),2px 0 0 rgba(0,230,255,.85)!important}' +
  'html.ttneon-on[data-ttneon="rgb"] :is(h1,h2,.ttdg-title){animation:ttneon-rgbjit 6s steps(1,end) infinite}' +
  '@keyframes ttneon-rgbjit{0%,92%,100%{transform:none}93%{transform:translateX(-2px);clip-path:inset(0 0 55% 0)}95%{transform:translateX(2px);clip-path:inset(45% 0 0 0)}97%{transform:none;clip-path:none}}' +

  /* ---------- top LEDs + dividers per mode ---------- */
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-top{height:11px;box-shadow:0 1px 0 rgba(255,255,255,.06),0 4px 22px 0 rgba(255,212,0,.75),0 10px 50px -4px rgba(255,160,0,.45)}' +
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-top i{height:5px}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-top{height:11px;background:linear-gradient(180deg,#0b0518,#160a2c);box-shadow:0 4px 22px 0 rgba(255,42,133,.8),0 10px 50px -4px rgba(0,240,255,.5)}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-top i{height:5px}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-top i:nth-child(2n){background:#FF2A85;box-shadow:0 0 4px #FF2A85,0 0 10px #FF2A85}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-top i:nth-child(2n+1){background:#00F0FF;box-shadow:0 0 4px #00F0FF,0 0 10px #00F0FF}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top{height:11px;background:#020603;box-shadow:0 4px 22px 0 rgba(255,0,80,.6),0 8px 40px -4px rgba(0,240,255,.5)}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top i{height:5px}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top i:nth-child(3n+1){background:#ff2a55;box-shadow:0 0 5px #ff2a55,0 0 11px #ff2a55}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top i:nth-child(3n+2){background:#39ff7a;box-shadow:0 0 5px #39ff7a,0 0 11px #39ff7a}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top i:nth-child(3n){background:#00d8ff;box-shadow:0 0 5px #00d8ff,0 0 11px #00d8ff}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top i,html.ttneon-on[data-ttneon="rgb"] .ttneon-div i{animation-name:ttneon-chase!important;filter:none!important}' +
  'html.ttneon-on[data-ttneon="yellow"] .ttneon-div{height:44px;background:radial-gradient(ellipse 50% 100% at 50% 50%,rgba(255,212,0,.3),transparent 70%)}' +
  'html.ttneon-on[data-ttneon="yellow"] .ttneon-div .ttneon-line{height:4px;margin-top:-2px;box-shadow:0 0 8px #FFD400,0 0 24px #FFD400,0 0 48px #ffb000}' +
  'html.ttneon-on[data-ttneon="cyber"] .ttneon-div{height:44px;background:radial-gradient(ellipse 50% 100% at 50% 50%,rgba(255,42,133,.32),transparent 70%)}' +
  'html.ttneon-on[data-ttneon="cyber"] .ttneon-div .ttneon-line{height:4px;margin-top:-2px;background:linear-gradient(90deg,transparent,#FF2A85 12%,#00F0FF 50%,#FF2A85 88%,transparent);box-shadow:0 0 8px #FF2A85,0 0 24px #FF2A85,0 0 44px #00F0FF}' +
  'html.ttneon-on[data-ttneon="cyber"] .ttneon-div .ttneon-gem{background:#00F0FF;box-shadow:0 0 10px #00F0FF,0 0 22px #FF2A85}' +
  'html.ttneon-on[data-ttneon="rgb"] .ttneon-div{height:44px;background:radial-gradient(ellipse 50% 100% at 50% 50%,rgba(57,255,122,.2),transparent 70%)}' +
  'html.ttneon-on[data-ttneon="rgb"] .ttneon-div .ttneon-line{height:4px;margin-top:-2px;background:linear-gradient(90deg,transparent,#ff2a55 15%,#39ff7a 38%,#00d8ff 62%,#ff2a55 85%,transparent);' +
    'box-shadow:-3px 0 0 rgba(255,0,70,.7),3px 0 0 rgba(0,230,255,.7),0 0 22px rgba(57,255,122,.6);animation:ttneon-divjit 5.5s steps(1,end) infinite}' +
  'html.ttneon-on[data-ttneon="rgb"] .ttneon-div .ttneon-gem{background:#fff;box-shadow:-2px 0 0 #ff2a55,2px 0 0 #00d8ff,0 0 16px #39ff7a}' +
  '@keyframes ttneon-divjit{0%,90%,100%{transform:none;opacity:1}91%{transform:translateX(-7px);opacity:.6}93%{transform:translateX(5px);opacity:1}95%{transform:translateX(-3px)}96%{transform:none}}' +
  '@media (max-width:767px){html.ttneon-on .ttneon-div{height:30px}html.ttneon-on #ttneon-top{height:8px}html.ttneon-on #ttneon-top i{height:4px}}' +

  /* ---------- road + Cybertruck per mode ---------- */
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-road .ttneon-sun{background:linear-gradient(180deg,#fff7c2 0%,#FFD400 40%,#ff9d00 100%);box-shadow:0 0 50px #ffb000,0 0 120px rgba(255,176,0,.6)}' +
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-road .ttneon-sky{background:radial-gradient(ellipse 60% 90% at 50% 100%,rgba(255,157,0,.45),transparent 70%),linear-gradient(180deg,#050301 0%,#140b02 60%,#2a1603 100%)}' +
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-road{background:#050301}' +
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-road .ttneon-floor{background:linear-gradient(180deg,#1c1003,#060401 70%)}' +
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-road .ttneon-grid{opacity:.9}' +
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-road .ttneon-under{opacity:1;filter:brightness(1.25)}' +

  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road{background:#0b0518}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road .ttneon-sky{background:radial-gradient(ellipse 70% 100% at 50% 100%,rgba(255,42,133,.6),transparent 72%),linear-gradient(180deg,#0b0518 0%,#1a0836 55%,#3a0d4a 100%)}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road .ttneon-sun{width:190px;height:190px;margin:0 0 -95px -95px;background:linear-gradient(180deg,#ffe66b 0%,#ff7a3d 28%,#FF2A85 62%,#8a1fd1 100%);' +
    'box-shadow:0 0 50px #FF2A85,0 0 120px rgba(255,42,133,.7),0 0 180px rgba(122,60,255,.45)}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road .ttneon-horizon{height:3px;background:linear-gradient(90deg,transparent,#FF2A85 15%,#fff 50%,#00F0FF 85%,transparent);box-shadow:0 0 12px #FF2A85,0 0 30px #00F0FF,0 0 60px #FF2A85}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road .ttneon-floor{background:linear-gradient(180deg,#240a3e,#0b0518 70%)}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road .ttneon-grid{opacity:.95;background-image:linear-gradient(90deg,#00F0FF 0 2px,transparent 2px),linear-gradient(0deg,#FF2A85 0 2px,transparent 2px);filter:drop-shadow(0 0 4px #00F0FF) drop-shadow(0 0 8px rgba(255,42,133,.6))}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road .ttneon-truck-svg{filter:drop-shadow(0 0 2px #00F0FF) drop-shadow(0 0 7px rgba(0,240,255,.8)) drop-shadow(0 0 14px rgba(255,42,133,.55))}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road .ttneon-rim{stroke:#00F0FF;opacity:1}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road .ttneon-under{opacity:1;filter:brightness(1.3)}' +

  'html.ttneon-on[data-ttneon="rgb"] #ttneon-road{background:#010402}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-road .ttneon-sky{background:radial-gradient(ellipse 70% 100% at 50% 100%,rgba(57,255,122,.28),transparent 72%),linear-gradient(180deg,#010402 0%,#04120a 60%,#071c10 100%)}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-road .ttneon-sun{background:linear-gradient(180deg,#ffffff 0%,#39ff7a 35%,#00d8ff 70%,#ff2a55 100%);box-shadow:-6px 0 30px rgba(255,42,85,.7),6px 0 30px rgba(0,216,255,.7),0 0 90px rgba(57,255,122,.5)}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-road .ttneon-horizon{background:linear-gradient(90deg,transparent,#ff2a55 20%,#39ff7a 50%,#00d8ff 80%,transparent);box-shadow:-3px 0 10px #ff2a55,3px 0 10px #00d8ff,0 0 26px #39ff7a}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-road .ttneon-floor{background:linear-gradient(180deg,#061a0e,#010402 70%)}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-road .ttneon-grid{opacity:.95;background-image:linear-gradient(90deg,#39ff7a 0 2px,transparent 2px),linear-gradient(0deg,#00d8ff 0 2px,transparent 2px);filter:drop-shadow(-2px 0 0 rgba(255,42,85,.85)) drop-shadow(2px 0 0 rgba(0,216,255,.75))}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-road .ttneon-truck-svg{filter:drop-shadow(-5px 0 0 rgba(255,0,70,.75)) drop-shadow(5px 0 0 rgba(0,230,255,.75)) drop-shadow(-11px 1px 0 rgba(255,0,70,.3)) drop-shadow(11px 1px 0 rgba(0,230,255,.3));animation:ttneon-bob 1.1s ease-in-out infinite,ttneon-truckjit 6.5s steps(1,end) infinite}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-road .ttneon-rim{stroke:#39ff7a;opacity:.9}' +
  '@keyframes ttneon-truckjit{0%,88%,100%{translate:0 0}89%{translate:-6px 0}91%{translate:4px -2px}93%{translate:-2px 0}94%{translate:0 0}}' +
  '#ttneon-road .ttneon-rim{opacity:0;transition:opacity .3s}' +

  /* neon light trails behind the truck (inside the truck button, clipped by the road) */
  '#ttneon-road .ttneon-trail{position:absolute;right:78%;top:0;bottom:0;width:70%;pointer-events:none;opacity:0;transition:opacity .35s;z-index:-1}' +
  '#ttneon-road .ttneon-trail b{position:absolute;left:0;right:0;height:3px;border-radius:3px;display:block}' +
  '#ttneon-road .ttneon-trail b:nth-child(1){top:50%}' +
  '#ttneon-road .ttneon-trail b:nth-child(2){top:62%}' +
  '#ttneon-road .ttneon-trail b:nth-child(3){top:86%;height:5px}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road .ttneon-trail{opacity:1}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road .ttneon-trail b:nth-child(1){background:linear-gradient(90deg,transparent,#00F0FF);box-shadow:0 0 8px #00F0FF,0 0 18px #00F0FF}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road .ttneon-trail b:nth-child(2){background:linear-gradient(90deg,transparent,#FF2A85);box-shadow:0 0 8px #FF2A85,0 0 18px #FF2A85}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-road .ttneon-trail b:nth-child(3){background:linear-gradient(90deg,transparent,rgba(255,42,133,.8),#00F0FF);filter:blur(2px);box-shadow:0 0 14px #FF2A85}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-road .ttneon-trail{opacity:.95}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-road .ttneon-trail b:nth-child(1){background:linear-gradient(90deg,transparent,#ff2a55);box-shadow:0 0 8px #ff2a55}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-road .ttneon-trail b:nth-child(2){background:linear-gradient(90deg,transparent,#39ff7a);box-shadow:0 0 8px #39ff7a}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-road .ttneon-trail b:nth-child(3){background:linear-gradient(90deg,transparent,#00d8ff);box-shadow:0 0 8px #00d8ff}' +
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-road .ttneon-trail{opacity:.7}' +
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-road .ttneon-trail b{background:linear-gradient(90deg,transparent,#FFD400);box-shadow:0 0 8px #FFD400}' +
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-road .ttneon-trail b:nth-child(2){opacity:.5}' +

  /* ---------- vibe dock: crisp color-coded pill ---------- */
  '#ttneon-vibe{transition:border-color .3s,box-shadow .3s,background .3s,color .3s}' +
  'html[data-ttneon="yellow"] #ttneon-vibe{border-color:#FFD400;background:linear-gradient(180deg,rgba(40,32,0,.95),rgba(6,5,0,.95));box-shadow:0 0 10px #FFD400,0 0 24px rgba(255,176,0,.5);color:#FFE680}' +
  'html[data-ttneon="cyber"] #ttneon-vibe{border-color:#00F0FF;background:linear-gradient(120deg,rgba(50,8,40,.96),rgba(11,5,24,.96));box-shadow:-2px 0 10px #FF2A85,2px 0 10px #00F0FF,0 0 24px rgba(122,60,255,.5);color:#9ff9ff}' +
  'html[data-ttneon="cyber"] #ttneon-vibe .ttneon-dot{background:linear-gradient(135deg,#FF2A85,#00F0FF);box-shadow:0 0 6px #00F0FF,0 0 12px #FF2A85}' +
  'html[data-ttneon="rgb"] #ttneon-vibe{border-color:#39ff7a;background:#020a05;box-shadow:-3px 0 0 rgba(255,0,70,.8),3px 0 0 rgba(0,220,255,.8),0 0 18px rgba(57,255,122,.6);color:#eafff0}' +
  'html[data-ttneon="rgb"] #ttneon-vibe .ttneon-dot{background:conic-gradient(#ff2a55,#39ff7a,#00d8ff,#ff2a55);animation:ttneon-spin 2.4s linear infinite}' +
  'html[data-ttneon="rgb"] #ttneon-vibe .ttneon-vibe-name{text-shadow:-1.5px 0 0 rgba(255,0,70,.9),1.5px 0 0 rgba(0,220,255,.9)}' +
  'html[data-ttneon="off"] #ttneon-vibe{border-color:#666;background:rgba(10,10,10,.85);box-shadow:none;color:#bbb}' +
  '#ttneon-vibe.ttneon-bump{animation:ttneon-bump .45s ease-out}' +
  '@keyframes ttneon-bump{0%{transform:scale(1)}35%{transform:scale(1.12)}100%{transform:scale(1)}}' +

  /* ---------- Off: stock site, only the subtle switcher ---------- */
  'html.ttneon-on[data-ttneon="off"] #ttneon-crt,html.ttneon-on[data-ttneon="off"] #ttneon-pulse{display:none!important}' +

  /* ---------- reduced motion ---------- */
  '@media (prefers-reduced-motion:reduce){' +
    '#ttneon-crt:after,#ttneon-pulse,#ttneon-vibe,#ttneon-vibe .ttneon-dot,html.ttneon-on[data-ttneon="rgb"] :is(h1,h2,.ttdg-title),' +
    'html.ttneon-on[data-ttneon="rgb"] :is(#tt48 .t4bz,#ttw-home .tw-bz,#ttgm-home .gm-card,#ttps,#tt48 .t4c,#ttmerch .ttm-link,#ttartl,#ttgal,#ttarcb .mn-mon,#ttarcb .mn-desk,#ttnwt,#ttmb-book,#ttbk-book,#tt-art,#ttpw-root,#ttln),' +
    'html.ttneon-on[data-ttneon="rgb"] .ttneon-div .ttneon-line,html.ttneon-on[data-ttneon="rgb"] #ttneon-road .ttneon-truck-svg{animation:none!important}' +
    '#ttneon-pulse.ttneon-pulse-on{animation:none!important;opacity:0!important}' +
    'html.ttneon-on.ttneon-switching #siteWrapper{animation:none!important}' +
    'html.ttneon-on[data-ttneon="rgb"] :is(#tt48 .t4bz,#ttw-home .tw-bz,#ttgm-home .gm-card,#ttps,#tt48 .t4c,#ttmerch .ttm-link,#ttartl,#ttgal,#ttarcb .mn-mon,#ttarcb .mn-desk,#ttnwt,#ttmb-book,#ttbk-book,#tt-art,#ttpw-root,#ttln){border-color:#39ff7a!important;box-shadow:-5px 0 0 rgba(255,42,85,.8),5px 0 0 rgba(0,216,255,.75),0 0 24px rgba(57,255,122,.5)!important}' +
  '}' +
  '';
  CSS = CSS + CSS2;
  /* ======================= ttneon v3: chunky top neon LED bar ======================= */
  var CSS3 = '' +
  'html.ttneon-on{--ttn-bar:64px}' +
  /* push the page (announcement ticker + header) down so the bar never covers the ticker, logo or nav */
  'html.ttneon-on:not([data-ttneon="off"]) #siteWrapper{margin-top:var(--ttn-bar)!important}' +
  'html.ttneon-on #ttneon-top{height:var(--ttn-bar)!important;overflow:visible!important;pointer-events:none!important;' +
    'background:linear-gradient(180deg,#2b2b2b 0%,#141414 22%,#070707 60%,#101010 100%)!important;' +
    'box-sizing:border-box;border-bottom:3px solid #000;box-shadow:inset 0 2px 0 rgba(255,255,255,.14),inset 0 -2px 0 rgba(255,255,255,.05),0 4px 0 rgba(0,0,0,.85),0 10px 26px rgba(0,0,0,.7)!important}' +
  /* mounting screws on the rail */
  'html.ttneon-on #ttneon-top:before{content:"";position:absolute;left:0;right:0;top:5px;height:6px;pointer-events:none;' +
    'background:radial-gradient(circle at 50% 50%,#6a6a6a 0 2px,#1a1a1a 2.6px 3.4px,transparent 3.8px) 0 0/25% 6px repeat-x;background-position:12.5% 0;opacity:.8}' +
  /* downward neon light wash, 50-80px onto the page */
  'html.ttneon-on #ttneon-top:after{content:"";position:absolute;left:0;right:0;top:100%;height:78px;pointer-events:none;opacity:.95;' +
    'mix-blend-mode:screen;background:linear-gradient(180deg,rgba(255,212,0,.42),rgba(255,170,0,.18) 40%,rgba(255,140,0,.06) 72%,transparent 100%)}' +
  /* continuous glowing neon tube behind the bulbs */
  'html.ttneon-on #ttneon-top .ttneon-leds{inset:0!important;padding:0 10px!important;align-items:center!important}' +
  'html.ttneon-on #ttneon-top .ttneon-leds:before{content:"";position:absolute;left:0;right:0;top:50%;height:11px;margin-top:-3px;border-radius:6px;pointer-events:none;' +
    'background:linear-gradient(180deg,#fffbe0 0%,#FFD400 38%,#ffb000 70%,#a35f00 100%);' +
    'box-shadow:0 0 6px #FFD400,0 0 16px #FFD400,0 0 34px rgba(255,176,0,.85),0 0 60px rgba(255,140,0,.45)}' +
  /* big glowing bulbs with white-hot cores */
  'html.ttneon-on #ttneon-top i{position:relative;z-index:1;width:28px!important;height:28px!important;border-radius:50%!important;' +
    'background:radial-gradient(circle at 36% 30%,#fff 0 14%,#fff8cf 26%,#FFD400 52%,#ff9d00 82%,#b86a00 100%)!important;' +
    'box-shadow:0 0 0 2px rgba(20,14,0,.85),0 0 0 3.5px rgba(255,212,0,.55),0 0 10px 3px #FFD400,0 0 24px 8px rgba(255,190,0,.75),0 0 44px 12px rgba(255,150,0,.35),inset -2px -3px 5px rgba(120,60,0,.45),inset 2px 2px 3px rgba(255,255,255,.75)!important;' +
    'opacity:1;animation:ttneon-bulb 2.6s ease-in-out infinite!important;animation-delay:calc(var(--i) * -0.11s)!important}' +
  'html.ttneon-on[data-ttneon="yellow"] #ttneon-top i:nth-child(3n+2){background:radial-gradient(circle at 36% 30%,#fff 0 14%,#fff1c2 26%,#ffb000 54%,#ff7a00 84%,#a34700 100%)!important;' +
    'box-shadow:0 0 0 2px rgba(20,10,0,.85),0 0 0 3.5px rgba(255,176,0,.55),0 0 10px 3px #ffb000,0 0 24px 8px rgba(255,140,0,.75),0 0 44px 12px rgba(255,110,0,.35),inset -2px -3px 5px rgba(120,50,0,.45),inset 2px 2px 3px rgba(255,255,255,.75)!important}' +
  '@keyframes ttneon-bulb{0%,100%{filter:brightness(.72) saturate(1.05);transform:scale(.94)}12%{filter:brightness(1.55) saturate(1.1);transform:scale(1.1)}30%{filter:brightness(1) saturate(1);transform:scale(1)}55%{filter:brightness(.8);transform:scale(.96)}}' +
  /* glossy sweep across the tube */
  'html.ttneon-on #ttneon-top .ttneon-sweep{top:0!important;bottom:0!important;width:14%!important;z-index:2;mix-blend-mode:screen;' +
    'background:linear-gradient(90deg,transparent,rgba(255,255,255,.38),transparent)!important}' +

  /* ---------- Cyberpunk ---------- */
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-top{background:linear-gradient(180deg,#241640 0%,#120a26 24%,#07030f 62%,#0e0720 100%)!important}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-top:after{background:linear-gradient(90deg,rgba(255,42,133,.42),rgba(122,60,255,.18) 50%,rgba(0,240,255,.42)),linear-gradient(180deg,#000,transparent);background-blend-mode:normal;opacity:.9;' +
    'mix-blend-mode:screen;-webkit-mask-image:linear-gradient(180deg,#000,transparent);mask-image:linear-gradient(180deg,#000,transparent)}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-top .ttneon-leds:before{background:linear-gradient(90deg,#FF2A85,#00F0FF 50%,#FF2A85);' +
    'box-shadow:0 0 6px #FF2A85,0 0 16px #FF2A85,0 0 34px rgba(0,240,255,.8),0 0 60px rgba(255,42,133,.45)}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-top i:nth-child(2n+1){background:radial-gradient(circle at 36% 30%,#fff 0 14%,#ffe0ef 26%,#FF2A85 54%,#c4005a 84%,#6e0033 100%)!important;' +
    'box-shadow:0 0 0 2px rgba(20,0,10,.85),0 0 0 3.5px rgba(255,42,133,.6),0 0 10px 3px #FF2A85,0 0 24px 8px rgba(255,42,133,.75),0 0 44px 12px rgba(255,42,133,.35),inset -2px -3px 5px rgba(90,0,40,.5),inset 2px 2px 3px rgba(255,255,255,.75)!important}' +
  'html.ttneon-on[data-ttneon="cyber"] #ttneon-top i:nth-child(2n){background:radial-gradient(circle at 36% 30%,#fff 0 14%,#dcfbff 26%,#00F0FF 54%,#0090b8 84%,#004a60 100%)!important;' +
    'box-shadow:0 0 0 2px rgba(0,12,16,.85),0 0 0 3.5px rgba(0,240,255,.6),0 0 10px 3px #00F0FF,0 0 24px 8px rgba(0,240,255,.75),0 0 44px 12px rgba(0,240,255,.35),inset -2px -3px 5px rgba(0,60,80,.5),inset 2px 2px 3px rgba(255,255,255,.75)!important}' +

  /* ---------- Glitch RGB ---------- */
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top{background:linear-gradient(180deg,#1c2420 0%,#0c120e 24%,#030604 62%,#0a0f0b 100%)!important;animation:ttneon-power 1.4s ease-out both,ttneon-barflick 7s steps(1,end) infinite!important}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top:after{background:linear-gradient(90deg,rgba(255,42,85,.42),rgba(57,255,122,.36) 34%,rgba(0,216,255,.4) 67%,rgba(150,80,255,.42));opacity:.9;' +
    'mix-blend-mode:screen;-webkit-mask-image:linear-gradient(180deg,#000,transparent);mask-image:linear-gradient(180deg,#000,transparent)}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top .ttneon-leds:before{background:linear-gradient(90deg,#ff2a55,#39ff7a 33%,#00d8ff 66%,#9b5cff);' +
    'box-shadow:-3px 0 8px #ff2a55,3px 0 8px #00d8ff,0 0 18px #39ff7a,0 0 40px rgba(155,92,255,.6)}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top i{animation-name:ttneon-bulb!important;filter:none}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top i:nth-child(4n+1){background:radial-gradient(circle at 36% 30%,#fff 0 14%,#ffd9e1 26%,#ff2a55 54%,#c0002e 84%,#6a0018 100%)!important;' +
    'box-shadow:0 0 0 2px rgba(16,0,4,.85),0 0 0 3.5px rgba(255,42,85,.6),0 0 10px 3px #ff2a55,0 0 24px 8px rgba(255,42,85,.75),0 0 44px 12px rgba(255,42,85,.35),inset -2px -3px 5px rgba(90,0,20,.5),inset 2px 2px 3px rgba(255,255,255,.75)!important}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top i:nth-child(4n+2){background:radial-gradient(circle at 36% 30%,#fff 0 14%,#dcffe8 26%,#39ff7a 54%,#00b347 84%,#00602a 100%)!important;' +
    'box-shadow:0 0 0 2px rgba(0,14,6,.85),0 0 0 3.5px rgba(57,255,122,.6),0 0 10px 3px #39ff7a,0 0 24px 8px rgba(57,255,122,.75),0 0 44px 12px rgba(57,255,122,.35),inset -2px -3px 5px rgba(0,70,30,.5),inset 2px 2px 3px rgba(255,255,255,.75)!important}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top i:nth-child(4n+3){background:radial-gradient(circle at 36% 30%,#fff 0 14%,#d9f8ff 26%,#00d8ff 54%,#0088b8 84%,#00465e 100%)!important;' +
    'box-shadow:0 0 0 2px rgba(0,10,14,.85),0 0 0 3.5px rgba(0,216,255,.6),0 0 10px 3px #00d8ff,0 0 24px 8px rgba(0,216,255,.75),0 0 44px 12px rgba(0,216,255,.35),inset -2px -3px 5px rgba(0,50,70,.5),inset 2px 2px 3px rgba(255,255,255,.75)!important}' +
  'html.ttneon-on[data-ttneon="rgb"] #ttneon-top i:nth-child(4n){background:radial-gradient(circle at 36% 30%,#fff 0 14%,#ece0ff 26%,#9b5cff 54%,#6420d8 84%,#340a78 100%)!important;' +
    'box-shadow:0 0 0 2px rgba(8,0,16,.85),0 0 0 3.5px rgba(155,92,255,.6),0 0 10px 3px #9b5cff,0 0 24px 8px rgba(155,92,255,.75),0 0 44px 12px rgba(155,92,255,.35),inset -2px -3px 5px rgba(40,10,90,.5),inset 2px 2px 3px rgba(255,255,255,.75)!important}' +
  '@keyframes ttneon-barflick{0%,91%,100%{opacity:1;translate:0 0}92%{opacity:.55;translate:-3px 0}93%{opacity:1;translate:2px 0}94.5%{opacity:.75}96%{opacity:1;translate:0 0}}' +

  /* ---------- mobile ---------- */
  '@media (max-width:767px){' +
    'html.ttneon-on{--ttn-bar:46px}' +
    'html.ttneon-on #ttneon-top{border-bottom-width:2px}' +
    'html.ttneon-on #ttneon-top:before{top:3px;height:5px}' +
    'html.ttneon-on #ttneon-top:after{height:56px}' +
    'html.ttneon-on #ttneon-top .ttneon-leds{padding:0 6px!important}' +
    'html.ttneon-on #ttneon-top .ttneon-leds:before{height:7px;margin-top:-2px}' +
    'html.ttneon-on #ttneon-top i{width:21px!important;height:21px!important}' +
  '}' +

  /* ---------- reduced motion ---------- */
  '@media (prefers-reduced-motion:reduce){' +
    'html.ttneon-on #ttneon-top,html.ttneon-on #ttneon-top i,html.ttneon-on #ttneon-top .ttneon-sweep{animation:none!important}' +
    'html.ttneon-on #ttneon-top i{filter:none!important;transform:none!important;opacity:1!important}' +
  '}' +
  '';
  CSS = CSS + CSS3;
  CSS += "\n/* ---------- v4: clearly labeled vibe switcher ---------- */\n#ttneon-dock #ttneon-vibe{--vb:#FFD400;--vb2:#ffffff;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;align-items:stretch;gap:5px;width:226px;max-width:calc(100vw - 64px);height:54px;margin:0;padding:8px 15px;border-radius:999px;border:1.5px solid var(--vb);background:rgba(8,8,10,.96);color:#fff;font-family:Arial,Helvetica,sans-serif;text-align:left;text-transform:uppercase;white-space:nowrap;letter-spacing:0;line-height:1;appearance:none;-webkit-appearance:none;box-shadow:0 2px 12px rgba(0,0,0,.65)}\nhtml[data-ttneon=\"yellow\"] #ttneon-dock #ttneon-vibe{--vb:#FFD400;background:linear-gradient(115deg,#282000 0%,#090800 75%);box-shadow:0 0 9px rgba(255,212,0,.8),0 0 20px rgba(255,176,0,.35),0 3px 12px rgba(0,0,0,.6)}\nhtml[data-ttneon=\"cyber\"] #ttneon-dock #ttneon-vibe{--vb:#7df8ff;--vb2:#ff83c4;border-color:#00f0ff;background:linear-gradient(115deg,#3b0b38 0%,#10071f 75%);box-shadow:-2px 0 10px #ff2a85,2px 0 10px #00f0ff,0 3px 12px rgba(0,0,0,.6)}\nhtml[data-ttneon=\"rgb\"] #ttneon-dock #ttneon-vibe{--vb:#b9ffcf;border-color:#39ff7a;background:linear-gradient(115deg,#091b10,#080810);box-shadow:-2px 0 0 rgba(255,0,70,.8),2px 0 0 rgba(0,220,255,.85),0 0 16px rgba(57,255,122,.55),0 3px 12px rgba(0,0,0,.6)}\nhtml[data-ttneon=\"off\"] #ttneon-dock #ttneon-vibe{--vb:#eeeeee;border-color:#999;background:#121214;color:#fff;box-shadow:0 3px 12px rgba(0,0,0,.55)}\n#ttneon-dock #ttneon-vibe .ttneon-vibe-top,#ttneon-dock #ttneon-vibe .ttneon-vibe-bottom{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-width:0}\n#ttneon-dock #ttneon-vibe .ttneon-vibe-kicker{font:700 10px/12px Arial,Helvetica,sans-serif;letter-spacing:.075em;color:#fff;text-shadow:none}\nhtml[data-ttneon=\"cyber\"] #ttneon-dock #ttneon-vibe .ttneon-vibe-kicker{color:#fff0fa}\n#ttneon-dock #ttneon-vibe .ttneon-vibe-cycle{display:block;flex:0 0 auto;width:13px;height:13px;color:var(--vb);overflow:visible;transition:transform .25s ease}\nhtml[data-ttneon] #ttneon-dock #ttneon-vibe .ttneon-vibe-name{display:block;font:800 15px/18px Arial,Helvetica,sans-serif;letter-spacing:.025em;color:var(--vb);text-shadow:0 0 8px color-mix(in srgb,var(--vb) 35%,transparent)}\nhtml[data-ttneon=\"rgb\"] #ttneon-dock #ttneon-vibe .ttneon-vibe-name{color:#fff;text-shadow:-1px 0 0 #ff365f,1px 0 0 #00d8ff}\nhtml[data-ttneon=\"off\"] #ttneon-dock #ttneon-vibe .ttneon-vibe-name{color:#fff;text-shadow:none}\n#ttneon-dock #ttneon-vibe .ttneon-vibe-dots{display:inline-flex;align-items:center;gap:5px;flex:0 0 auto;padding:1px 1px}\n#ttneon-dock #ttneon-vibe .ttneon-vibe-dots i{display:block;box-sizing:border-box;flex:0 0 auto;width:6px;height:6px;border-radius:999px;background:var(--dc,#fff);opacity:.65;transition:width .2s ease,opacity .2s ease}\n#ttneon-dock #ttneon-vibe .ttneon-vibe-dots i[data-vibe=\"yellow\"]{--dc:#FFD400}\n#ttneon-dock #ttneon-vibe .ttneon-vibe-dots i[data-vibe=\"cyber\"]{--dc:#ff3da8;background:linear-gradient(135deg,#ff2a85,#00f0ff)}\n#ttneon-dock #ttneon-vibe .ttneon-vibe-dots i[data-vibe=\"rgb\"]{--dc:#39ff7a;background:conic-gradient(#ff365f,#39ff7a,#00d8ff,#ff365f)}\n#ttneon-dock #ttneon-vibe .ttneon-vibe-dots i[data-vibe=\"off\"]{--dc:#c8c8ce;background:transparent;border:1.2px solid #b5b5bc}\n#ttneon-dock #ttneon-vibe .ttneon-vibe-dots i.is-active{width:15px;height:7px;opacity:1;box-shadow:0 0 6px var(--dc)}\n#ttneon-dock #ttneon-vibe .ttneon-vibe-dots i[data-vibe=\"off\"].is-active{background:#e5e5e8;border-color:#e5e5e8;box-shadow:none}\n#ttneon-dock #ttneon-vibe:focus-visible{outline:2px solid #fff;outline-offset:3px}\n@media (hover:hover){#ttneon-dock #ttneon-vibe:hover{filter:brightness(1.2)}#ttneon-dock #ttneon-vibe:hover .ttneon-vibe-cycle{transform:rotate(90deg)}}\n@keyframes ttneon-vibebump4{0%{transform:scale(1)}35%{transform:scale(1.035)}100%{transform:scale(1)}}\n#ttneon-dock #ttneon-vibe.ttneon-bump{animation:ttneon-vibebump4 .35s ease-out}\n@media (max-width:767px){\n #ttneon-dock #ttneon-vibe{width:210px;max-width:calc(100vw - 58px);height:48px;padding:7px 13px;gap:4px}\n #ttneon-dock #ttneon-vibe .ttneon-vibe-kicker{font-size:9.5px;line-height:11px;letter-spacing:.055em}\n html[data-ttneon] #ttneon-dock #ttneon-vibe .ttneon-vibe-name{font-size:14px;line-height:16px}\n}\n@media (prefers-reduced-motion:reduce){#ttneon-dock #ttneon-vibe,#ttneon-dock #ttneon-vibe *{animation:none!important;transition:none!important}}\n";

  /* ---------------- helpers ---------------- */
  function el(tag, id, cls, html) {
    var e = D.createElement(tag);
    if (id) e.id = id;
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function leds(n) {
    var s = '<span class="ttneon-leds" aria-hidden="true">';
    for (var i = 0; i < n; i++) s += '<i style="--i:' + i + '"></i>';
    return s + '</span>';
  }
  function visible(e) {
    if (!e) return false;
    var r = e.getBoundingClientRect();
    if (r.height < 2 || r.width < 2) return false;
    var cs = W.getComputedStyle(e);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  var top, road, dock, fx, pill, truckBtn, pillTimer = 0;

  function buildTop() {
    if (D.getElementById('ttneon-top')) return;
    var vw = W.innerWidth || 1200;
    var n = vw < 768 ? Math.max(8, Math.round(vw / 32)) : Math.max(14, Math.round(vw / 52));
    top = el('div', 'ttneon-top', '', leds(n) + '<span class="ttneon-sweep" aria-hidden="true"></span>');
    top.setAttribute('aria-hidden', 'true');
    D.body.appendChild(top);
  }

  function makeDivider() {
    var n = Math.max(12, Math.ceil((W.innerWidth || 1200) / 48));
    var d = el('div', '', 'ttneon-div', '<span class="ttneon-line"></span>' + leds(n) + '<span class="ttneon-gem"></span>');
    d.setAttribute('aria-hidden', 'true');
    return d;
  }

  /* Dividers go right before major Home sections, only where there is breathing room. */
  function placeDividers() {
    var secs = D.querySelectorAll('section.page-section');
    var placed = 0;
    for (var i = 0; i < secs.length; i++) {
      var s = secs[i];
      if (!visible(s) || s.closest('footer') || s.closest('#ttneon-road')) continue;
      if (placed === 0 && i === 0) { placed++; continue; } /* skip the first visible section (top of content) */
      var prev = s.previousElementSibling;
      while (prev && prev.classList && prev.classList.contains('ttneon-div')) prev = prev.previousElementSibling;
      if (prev && prev.classList && prev.classList.contains('ttneon-div')) continue;
      if (s.previousElementSibling && s.previousElementSibling.classList && s.previousElementSibling.classList.contains('ttneon-div')) continue;
      /* heading strip "MR. TOASTYS ART" is immediately followed by the art section: skip that inner boundary */
      var txt = (s.innerText || '').replace(/\s+/g, ' ').trim();
      var prevTxt = prev ? (prev.innerText || '').replace(/\s+/g, ' ').trim() : '';
      if (/^MR\. TOASTYS ART$/i.test(prevTxt)) continue;
      if (!prev) continue;
      s.parentNode.insertBefore(makeDivider(), s);
      placed++;
    }
  }

  function buildRoad() {
    if (D.getElementById('ttneon-road')) return;
    var footer = D.getElementById('footer-sections') || D.querySelector('footer');
    road = el('section', 'ttneon-road', '',
      '<div class="ttneon-sky" aria-hidden="true"></div>' +
      '<div class="ttneon-stars" aria-hidden="true"></div>' +
      '<div class="ttneon-sun" aria-hidden="true"></div>' +
      '<div class="ttneon-horizon" aria-hidden="true"></div>' +
      '<div class="ttneon-floor" aria-hidden="true"><div class="ttneon-grid"></div></div>' +
      '<button type="button" class="ttneon-truck" aria-label="Cybertruck: tap for a neon boost"><span class="ttneon-trail" aria-hidden="true"><b></b><b></b><b></b></span>' + truckSVG() + '</button>' +
      '<div class="ttneon-hint" aria-hidden="true">Tap the Cybertruck</div>' +
      '<div id="ttneon-pill" role="status" aria-live="polite">' +
        '<span class="ttneon-pill-msg">Neon boost! Where to?</span>' +
        '<a href="' + MARS + '">Cybertruck to Mars &#8599;</a>' +
        '<a href="' + TOWN + '">Toaster Town &#8599;</a>' +
        '<button type="button" class="ttneon-pill-x" aria-label="Dismiss">&times;</button>' +
      '</div>');
    road.setAttribute('aria-label', 'Neon synthwave road with a cruising Cybertruck');
    if (footer && footer.parentNode) footer.parentNode.insertBefore(road, footer);
    else D.body.appendChild(road);
    truckBtn = road.querySelector('.ttneon-truck');
    pill = road.querySelector('#ttneon-pill');
    truckBtn.addEventListener('click', onTruck);
    pill.querySelector('.ttneon-pill-x').addEventListener('click', hidePill);
    pill.addEventListener('mouseenter', function () { W.clearTimeout(pillTimer); });
    pill.addEventListener('mouseleave', function () { armPillHide(); });
  }

  function buildDock() {
    if (D.getElementById('ttneon-dock')) return;
    dock = el('div', 'ttneon-dock', '',
      '<button type="button" id="ttneon-toaster" aria-label="Pop the neon toaster">' + toasterSVG() + '</button>' +
      '<button type="button" id="ttneon-vibe" aria-label="Change site vibe">' +
        '<span class="ttneon-vibe-top" aria-hidden="true"><span class="ttneon-vibe-kicker">CHANGE SITE VIBE</span>' +
        '<svg class="ttneon-vibe-cycle" viewBox="0 0 24 24" focusable="false" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.1 7.5A7 7 0 0 1 18.8 9M17.9 16.5A7 7 0 0 1 5.2 15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></span>' +
        '<span class="ttneon-vibe-bottom" aria-hidden="true"><span class="ttneon-vibe-name"></span>' +
        '<span class="ttneon-vibe-dots"><i data-vibe="yellow"></i><i data-vibe="cyber"></i><i data-vibe="rgb"></i><i data-vibe="off"></i></span></span></button>');
    D.body.appendChild(dock);
    dock.querySelector('#ttneon-vibe').addEventListener('click', function () {
      var idx = MODES.indexOf(mode);
      setMode(MODES[(idx + 1) % MODES.length]);
    });
    dock.querySelector('#ttneon-toaster').addEventListener('click', onToaster);
  }

  function buildFx() {
    if (D.getElementById('ttneon-fx')) return;
    fx = el('div', 'ttneon-fx', '', '<div class="ttneon-glitch"></div>');
    fx.setAttribute('aria-hidden', 'true');
    D.body.appendChild(fx);
    if (!D.getElementById('ttneon-amb')) {
      var amb = el('div', 'ttneon-amb', '', '<i class="ttneon-amb-y"></i><i class="ttneon-amb-c"></i><i class="ttneon-amb-r"></i>');
      amb.setAttribute('aria-hidden', 'true');
      D.body.insertBefore(amb, D.body.firstChild);
    }
    if (!D.getElementById('ttneon-wash')) {
      var wash = el('div', 'ttneon-wash', '', '<i class="ttneon-wash-y"></i><i class="ttneon-wash-c"></i><i class="ttneon-wash-r"></i>');
      wash.setAttribute('aria-hidden', 'true');
      D.body.appendChild(wash);
    }
    if (!D.getElementById('ttneon-crt')) {
      var crt = el('div', 'ttneon-crt');
      crt.setAttribute('aria-hidden', 'true');
      D.body.appendChild(crt);
    }
    if (!D.getElementById('ttneon-pulse')) {
      pulse = el('div', 'ttneon-pulse');
      pulse.setAttribute('aria-hidden', 'true');
      D.body.appendChild(pulse);
    } else pulse = D.getElementById('ttneon-pulse');
  }

  var pulse = null, pulseTimer = 0, firstMode = true;
  function switchPulse(v) {
    if (reduced) return;
    var root = D.documentElement;
    if (pulse) {
      pulse.setAttribute('data-m', v);
      pulse.classList.remove('ttneon-pulse-on');
      void pulse.offsetWidth;
      pulse.classList.add('ttneon-pulse-on');
    }
    var b = D.getElementById('ttneon-vibe');
    if (b) { b.classList.remove('ttneon-bump'); void b.offsetWidth; b.classList.add('ttneon-bump'); }
    if (v === 'rgb' || v === 'cyber') {
      root.classList.remove('ttneon-switching');
      void root.offsetWidth;
      root.classList.add('ttneon-switching');
    }
    W.clearTimeout(pulseTimer);
    pulseTimer = W.setTimeout(function () {
      if (pulse) pulse.classList.remove('ttneon-pulse-on');
      if (b) b.classList.remove('ttneon-bump');
      root.classList.remove('ttneon-switching');
    }, 800);
  }

  function setMode(v) {
    if (MODES.indexOf(v) < 0) v = 'yellow';
    var changed = !firstMode && v !== mode;
    firstMode = false;
    mode = v;
    saveMode(v);
    D.documentElement.setAttribute('data-ttneon', v);
    if (changed) switchPulse(v);
    if (v === 'off') { hidePill(); if (!firstMode) clearToastBursts(); }
    if (typeof syncButter === 'function') syncButter();
    var b = D.getElementById('ttneon-vibe');
    if (b) {
      var next = MODES[(MODES.indexOf(v) + 1) % MODES.length];
      b.querySelector('.ttneon-vibe-kicker').textContent = v === 'off' ? 'CHANGE SITE VIBE · OFF' : 'CHANGE SITE VIBE';
      b.querySelector('.ttneon-vibe-name').textContent = v === 'off' ? 'Turn neon on' : NAMES[v];
      var hint = 'Change site vibe. Current vibe: ' + NAMES[v] + '. ' +
        (v === 'off' ? 'Click to turn neon vibes back on (Toasty Yellow).' : 'Click to switch to ' + NAMES[next] + '.');
      b.setAttribute('aria-label', hint);
      b.setAttribute('title', hint + ' Four modes: Toasty Yellow, Cyberpunk, Glitch RGB and Off.');
      var dots = b.querySelectorAll('.ttneon-vibe-dots i');
      for (var di = 0; di < dots.length; di++) {
        var active = dots[di].getAttribute('data-vibe') === v;
        dots[di].classList.toggle('is-active', active);
      }
      b.setAttribute('data-mode', v);
      if (changed) placeDock();
    }
  }

  /* ---------------- easter eggs ---------------- */
  function glitch() {
    if (reduced || !fx) return;
    fx.classList.remove('ttneon-glitching');
    void fx.offsetWidth;
    fx.classList.add('ttneon-glitching');
    W.setTimeout(function () {
      fx.classList.remove('ttneon-glitching');
    }, 650);
  }

  var SPARK_COLORS = { yellow: ['#FFD400', '#fff4c2', '#ffb000', '#ffffff'], cyber: ['#00F0FF', '#FF2A85', '#FFD400', '#ffffff'], rgb: ['#ff3bd4', '#00f0ff', '#FFD400', '#7CFF6B'], off: ['#FFD400'] };

  function burst(x, y, count, kinds) {
    if (!fx || reduced) return;
    var cols = SPARK_COLORS[mode] || SPARK_COLORS.yellow;
    for (var i = 0; i < count; i++) {
      (function (i) {
        var kind = kinds[i % kinds.length];
        var p = D.createElement('span');
        var size = kind === 'spark' ? 6 + Math.random() * 6 : 24 + Math.random() * 14;
        p.className = 'ttneon-p' + (kind === 'spark' ? ' ttneon-spark' : '');
        p.style.setProperty('--s', size.toFixed(1) + 'px');
        var c = cols[i % cols.length];
        p.style.setProperty('--c', c);
        if (kind === 'skull') p.innerHTML = skullSVG('', c);
        else if (kind === 'toast') p.innerHTML = toastSVG('');
        fx.appendChild(p);
        var ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
        var speed = 160 + Math.random() * 260;
        var vx = Math.cos(ang) * speed, vy = Math.sin(ang) * speed;
        var rot = (Math.random() - 0.5) * 720;
        var t0 = null, life = 1100 + Math.random() * 700;
        function step(ts) {
          if (t0 == null) t0 = ts;
          var t = (ts - t0) / 1000;
          var px = x + vx * t;
          var py = y + vy * t + 0.5 * 420 * t * t;
          var k = (ts - t0) / life;
          p.style.transform = 'translate(' + (px - size / 2).toFixed(1) + 'px,' + (py - size / 2).toFixed(1) + 'px) rotate(' + (rot * t).toFixed(1) + 'deg)';
          p.style.opacity = String(Math.max(0, 1 - k * k));
          if (k < 1 && py < (W.innerHeight || 900) + 60) W.requestAnimationFrame(step);
          else if (p.parentNode) p.parentNode.removeChild(p);
        }
        W.requestAnimationFrame(step);
      })(i);
    }
  }

  function showPill() {
    if (!pill) return;
    pill.classList.add('ttneon-show');
    armPillHide();
  }
  function armPillHide() {
    W.clearTimeout(pillTimer);
    pillTimer = W.setTimeout(hidePill, 7000);
  }
  function hidePill() {
    W.clearTimeout(pillTimer);
    if (pill) pill.classList.remove('ttneon-show');
  }

  function onTruck(ev) {
    if (mode === 'off') return;
    truckBtn.classList.add('ttneon-flash');
    W.setTimeout(function () { truckBtn.classList.remove('ttneon-flash'); }, 900);
    glitch();
    var r = truckBtn.getBoundingClientRect();
    burst(r.left + r.width * 0.55, r.top + r.height * 0.45, 26, ['spark', 'spark', 'skull', 'spark', 'toast']);
    showPill();
    if (ev) ev.preventDefault();
  }

  /* ---------------- full-screen toaster burst (v6: random physics) ---------------- */
  var toastBursts = [];
  var toastMotion = null;
  var toastClickN = 0;
  var toastLastFlavor = '';
  try { toastMotion = W.matchMedia ? W.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) {}

  function toastReduced() {
    return reduced || !!(toastMotion && toastMotion.matches);
  }
  function removeToastNode(n) {
    if (n && n.parentNode) n.parentNode.removeChild(n);
  }
  function endToastBurst(b) {
    W.cancelAnimationFrame(b.raf);
    W.clearTimeout(b.timer);
    removeToastNode(b.layer);
    var idx = toastBursts.indexOf(b);
    if (idx >= 0) toastBursts.splice(idx, 1);
  }
  function clearToastBursts() {
    while (toastBursts.length) endToastBurst(toastBursts[0]);
  }
  function onToastMotionChange() {
    if (toastReduced()) clearToastBursts();
  }
  if (toastMotion) {
    if (toastMotion.addEventListener) toastMotion.addEventListener('change', onToastMotionChange);
    else if (toastMotion.addListener) toastMotion.addListener(onToastMotionChange);
  }

  var TOAST_FLAVORS = ['cannon', 'volley', 'fountain', 'pinball', 'popcorn', 'spiral'];
  var TOAST_MAX_LAYERS = 3;
  var TOAST_MAX_NODES = 260;

  function toastLiveNodes() {
    var n = 0;
    for (var i = 0; i < toastBursts.length; i++) n += toastBursts[i].live || 0;
    return n;
  }

  /* Toast art variants. Classic golden buttered, crispy dark, neon-outlined glitch. */
  function toastArt(variant, neon) {
    var crust, inner, stroke, sw, extra = '';
    if (variant === 'crispy') { crust = '#c9822b'; inner = '#e9b45c'; stroke = '#5a2f08'; sw = 1.5; }
    else if (variant === 'neon') { crust = '#2a2110'; inner = '#4a3a14'; stroke = neon; sw = 1.8; }
    else { crust = '#f6c453'; inner = '#ffe6a3'; stroke = '#7a4a12'; sw = 1.4; }
    var s = '<svg viewBox="3.5 1.5 19 23" aria-hidden="true" focusable="false">' +
      '<path d="M5 9.5C5 5.6 8.2 3 13 3s8 2.6 8 6.5c0 1.6-.8 2.6-1.6 3.2V22c0 .6-.4 1-1 1H7.6c-.6 0-1-.4-1-1v-9.3C5.8 12.1 5 11.1 5 9.5z" fill="' + crust + '" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-linejoin="round"/>' +
      '<path d="M7.6 10c0-2.6 2.2-4.3 5.4-4.3s5.4 1.7 5.4 4.3c0 1-.5 1.7-1.1 2.1V20H8.7v-7.9C8.1 11.7 7.6 11 7.6 10z" fill="' + inner + '"/>';
    if (variant === 'neon') {
      s += '<path d="M8.6 9.6l2.2-1.4M15.2 8.2l2.2 1.4" stroke="' + neon + '" stroke-width="1.1" stroke-linecap="round" opacity=".9"/>' +
        '<path d="M10.4 15.5h5.2" stroke="' + neon + '" stroke-width="1" stroke-linecap="round" opacity=".75"/>';
    } else if (variant === 'crispy') {
      s += '<circle cx="10.5" cy="12" r=".8" fill="#8a4d10"/><circle cx="15.4" cy="14.6" r=".7" fill="#8a4d10"/><circle cx="12.2" cy="17.4" r=".6" fill="#8a4d10"/>';
    } else if (Math.random() < .6) {
      extra = '<path d="M11 12.5l4-1.3 2.2 2.6-4 1.5z" fill="#FFD400" stroke="#d9a000" stroke-width=".5" stroke-linejoin="round"/>';
    }
    return s + extra + '</svg>';
  }

  function fullScreenToast(x, y) {
    if (toastReduced()) return;
    /* Bound DOM + animation work when visitors click repeatedly. */
    while (toastBursts.length >= TOAST_MAX_LAYERS) endToastBurst(toastBursts[0]);
    if (toastLiveNodes() > TOAST_MAX_NODES - 40) endToastBurst(toastBursts[0]);

    var vw = W.innerWidth || D.documentElement.clientWidth || 1440;
    var vh = W.innerHeight || D.documentElement.clientHeight || 900;
    var mobile = vw <= 767;
    var colors = SPARK_COLORS[mode] || SPARK_COLORS.yellow;
    var neon = colors[0];
    var crumbs = ['#f6c453', '#d99a35', '#ffe6a3', '#b97525'];
    var diag = Math.sqrt(vw * vw + vh * vh);

    /* Pick a burst flavor; never the same one twice in a row. */
    var flavor;
    do { flavor = TOAST_FLAVORS[Math.floor(Math.random() * TOAST_FLAVORS.length)]; } while (flavor === toastLastFlavor);
    toastLastFlavor = flavor;
    toastClickN++;

    var layer = D.createElement('div');
    layer.className = 'ttneon-toastburst';
    layer.setAttribute('aria-hidden', 'true');
    layer.setAttribute('data-flavor', flavor);
    D.body.appendChild(layer);

    var b = { layer: layer, raf: 0, timer: 0, live: 0, particles: [], flavor: flavor, impacts: 0 };
    toastBursts.push(b);

    var now = function () { return W.performance && W.performance.now ? W.performance.now() : Date.now(); };
    var start = now();
    var last = start;

    function rnd(a, c) { return a + Math.random() * (c - a); }
    function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

    function addNode(kind, size, color) {
      var p = D.createElement('span');
      p.className = 'ttneon-tp ttneon-tp-' + kind;
      p.style.width = size.toFixed(1) + 'px';
      p.style.height = size.toFixed(1) + 'px';
      p.style.setProperty('--c', color);
      p.style.opacity = '0';
      layer.appendChild(p);
      b.live++;
      return p;
    }

    function spawnDebris(px, py, n, spread, up, big) {
      for (var i = 0; i < n; i++) {
        if (toastLiveNodes() >= TOAST_MAX_NODES) return;
        var kind = Math.random() < .45 ? 'spark' : 'crumb';
        var size = kind === 'spark' ? rnd(2.5, 5) : rnd(3, big ? 8 : 6);
        var color = kind === 'crumb' ? pick(crumbs) : pick(colors);
        var ang = up ? rnd(-Math.PI * .95, -Math.PI * .05) : rnd(0, Math.PI * 2);
        var sp = rnd(spread * .35, spread);
        b.particles.push({
          node: addNode(kind, size, color), kind: kind, size: size, r: size / 2,
          x: px, y: py, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - (up ? 0 : rnd(20, 120)),
          rot: rnd(0, 360), spin: rnd(-720, 720), gravity: vh * rnd(.9, 1.4), drag: rnd(.4, 1.1),
          bounce: Math.random() < .3, bottomBounce: false, bounces: 0, maxBounces: 2,
          delay: 0, life: rnd(550, 1150), born: elapsedNow(), tumble: 0, tumbleSpeed: 0,
          swirl: 0, trail: 0, trailEvery: 0, gone: false, debris: true, flip: false
        });
      }
    }
    function elapsedNow() { return now() - start; }

    /* ---- toast slices ---- */
    var count = mobile ? Math.round(rnd(11, 15)) : Math.round(rnd(16, 22));
    if (flavor === 'volley') count = Math.round(count * 1.1);
    var giants = 0;
    var baseAng = rnd(-Math.PI * .92, -Math.PI * .58); /* mostly up-left from the bottom-right toaster */
    var spiralDir = Math.random() < .5 ? -1 : 1;

    for (var i = 0; i < count; i++) {
      var roll = Math.random();
      var tier = roll < .3 ? 'mini' : (roll > .9 && giants < 2 ? 'giant' : 'normal');
      if (tier === 'giant') giants++;
      var size;
      if (tier === 'mini') size = mobile ? rnd(18, 26) : rnd(26, 38);
      else if (tier === 'giant') size = mobile ? rnd(70, 88) : rnd(104, 136);
      else size = mobile ? rnd(32, 48) : rnd(48, 74);

      var vr = Math.random();
      var variant = vr < .45 ? 'butter' : (vr < .72 ? 'crispy' : 'neon');
      var node = addNode('toast', size, neon);
      node.setAttribute('data-tier', tier);
      node.setAttribute('data-variant', variant);
      node.innerHTML = toastArt(variant, pick(colors));
      if (variant === 'neon') node.style.setProperty('--ttn-a', pick(colors));

      var ang, sp, delay = rnd(0, 90), grav = vh * rnd(.85, 1.25), drag = rnd(.12, .4);
      var bounce = Math.random() < .55, swirl = 0;
      var u = count > 1 ? i / (count - 1) : .5;
      if (flavor === 'cannon') {
        ang = rnd(-Math.PI * .98, -Math.PI * .08);
        sp = vh * rnd(1.25, 2.1);
        bounce = Math.random() < .6;
      } else if (flavor === 'volley') {
        var wave = i % 2;
        delay = wave * rnd(260, 420) + rnd(0, 70);
        ang = wave ? rnd(-Math.PI * .7, -Math.PI * .05) : rnd(-Math.PI * .98, -Math.PI * .35);
        sp = vh * rnd(1.2, 1.9);
      } else if (flavor === 'fountain') {
        ang = -Math.PI / 2 + (u - .5) * rnd(1.3, 2.1) + rnd(-.12, .12) - (mobile ? 0 : .25);
        sp = vh * rnd(1.35, 1.9);
        grav = vh * rnd(1.0, 1.35);
        bounce = Math.random() < .35;
      } else if (flavor === 'pinball') {
        ang = rnd(-Math.PI * .95, -Math.PI * .1);
        sp = vh * rnd(1.3, 2.0);
        bounce = true;
        drag = rnd(.05, .18);
        grav = vh * rnd(.6, .95);
      } else if (flavor === 'popcorn') {
        ang = rnd(-Math.PI * .95, -Math.PI * .15);
        sp = vh * rnd(.9, 1.9);
        delay = rnd(0, 520);
        grav = vh * rnd(1.1, 1.6);
      } else { /* spiral */
        /* fan from straight up to hard left, each slice curling its own amount */
        ang = -Math.PI / 2 - u * rnd(.9, 1.35) + rnd(-.15, .15);
        sp = vh * rnd(1.25, 1.9);
        swirl = spiralDir * rnd(.8, 2.2) * (.4 + u);
        bounce = true;
        grav = vh * rnd(.55, .85);
        drag = rnd(.2, .45);
      }
      /* every burst sends a share of slices streaking across toward the far side */
      if (flavor !== 'spiral' && Math.random() < .38) {
        ang = Math.PI + rnd(-.42, .5);
        sp = Math.max(sp, vw * rnd(1.0, 1.6));
      }
      if (tier === 'giant') sp *= .8;
      if (tier === 'mini') sp *= 1.1;

      b.particles.push({
        node: node, kind: 'toast', size: size, r: size * .46,
        x: x + rnd(-6, 6), y: y + rnd(-4, 4),
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
        rot: rnd(-40, 40), spin: (Math.random() < .5 ? -1 : 1) * rnd(tier === 'giant' ? 90 : 180, tier === 'mini' ? 900 : 620),
        gravity: grav, drag: drag,
        bounce: bounce, bottomBounce: Math.random() < .22, bounces: 0, maxBounces: flavor === 'pinball' ? 8 : 6,
        delay: delay, life: rnd(2600, 3500), born: 0, tumble: rnd(0, Math.PI * 2), tumbleSpeed: rnd(3, 9) * (Math.random() < .5 ? -1 : 1),
        swirl: swirl, trail: 0, trailEvery: rnd(55, 95), gone: false, debris: false,
        flip: Math.random() < .7, tier: tier
      });
    }

    /* ---- mini neon skulls ---- */
    var skulls = mobile ? 2 + Math.floor(Math.random() * 2) : 3 + Math.floor(Math.random() * 3);
    for (var s = 0; s < skulls; s++) {
      var ss = mobile ? rnd(16, 24) : rnd(22, 34);
      var scol = pick(colors);
      var sn = addNode('skull', ss, scol);
      sn.innerHTML = skullSVG('', scol);
      var sa = rnd(-Math.PI * .95, -Math.PI * .1), ssp = vh * rnd(1.1, 1.7);
      b.particles.push({
        node: sn, kind: 'skull', size: ss, r: ss * .45,
        x: x, y: y, vx: Math.cos(sa) * ssp, vy: Math.sin(sa) * ssp,
        rot: rnd(-30, 30), spin: (Math.random() < .5 ? -1 : 1) * rnd(240, 720),
        gravity: vh * rnd(.7, 1.1), drag: rnd(.15, .4),
        bounce: Math.random() < .6, bottomBounce: Math.random() < .2, bounces: 0, maxBounces: 6,
        delay: rnd(0, 200), life: rnd(2300, 3200), born: 0, tumble: rnd(0, 6), tumbleSpeed: rnd(4, 8),
        swirl: flavor === 'spiral' ? -spiralDir * rnd(1.5, 3) : 0, trail: 0, trailEvery: 0, gone: false, debris: false, flip: true
      });
    }

    /* ---- launch puff of crumbs + sparks at the toaster ---- */
    spawnDebris(x, y, mobile ? 12 : 20, vh * .6, true, false);

    var maxLife = 0;
    for (var m = 0; m < b.particles.length; m++) maxLife = Math.max(maxLife, b.particles[m].delay + b.particles[m].life);

    function impact(p, ix, iy) {
      p.bounces++;
      b.impacts++;
      if (p.kind === 'toast' || p.kind === 'skull') {
        spawnDebris(ix, iy, p.tier === 'giant' ? 7 : (mobile ? 3 : 4), vh * .4, false, p.tier === 'giant');
        p.spin *= -rnd(.6, 1.1);
      }
    }

    function step(p, dt, t) {
      if (p.swirl) {
        var a = p.swirl * dt * Math.max(0, 1 - t / 2200), cs = Math.cos(a), sn2 = Math.sin(a);
        var nvx = p.vx * cs - p.vy * sn2;
        p.vy = p.vx * sn2 + p.vy * cs;
        p.vx = nvx;
      }
      var damp = Math.exp(-p.drag * dt);
      p.vx *= damp; p.vy *= damp;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.tumble += p.tumbleSpeed * dt;

      var r = p.r, rest = p.debris ? .4 : rnd(.7, .92);
      var canBounce = !p.debris && p.bounces < p.maxBounces;
      var softBounce = p.debris && p.bounce;
      if (p.x - r < 0 && p.vx < 0) {
        if (canBounce) { p.x = r; p.vx = -p.vx * rest; p.vy += rnd(-80, 80); impact(p, 0, p.y); }
        else if (p.debris) { p.x = r; p.vx = -p.vx * (softBounce ? .5 : .3); }
      } else if (p.x + r > vw && p.vx > 0) {
        if (canBounce) { p.x = vw - r; p.vx = -p.vx * rest; p.vy += rnd(-80, 80); impact(p, vw, p.y); }
        else if (p.debris) { p.x = vw - r; p.vx = -p.vx * (softBounce ? .5 : .3); }
      }
      if (p.y - r < 0 && p.vy < 0) {
        if (canBounce) { p.y = r; p.vy = -p.vy * rest; p.vx += rnd(-160, 160); impact(p, p.x, 0); }
        else if (p.debris) { p.y = r; p.vy = -p.vy * .3; }
      }
      if (p.y + r > vh && p.vy > 0 && p.bottomBounce && p.bounces < p.maxBounces) {
        p.y = vh - r; p.vy = -p.vy * rnd(.55, .75); impact(p, p.x, vh);
      }

      /* glowing crumb trail behind flying toast */
      if (p.kind === 'toast' && t < p.life * .7) {
        p.trail += dt * 1000;
        if (p.trail >= p.trailEvery && toastLiveNodes() < TOAST_MAX_NODES) {
          p.trail = 0;
          var tsz = rnd(2.5, p.tier === 'giant' ? 7 : 5);
          var tcol = Math.random() < .5 ? pick(colors) : pick(crumbs);
          b.particles.push({
            node: addNode(Math.random() < .35 ? 'spark' : 'crumb', tsz, tcol), kind: 'trail', size: tsz, r: tsz / 2,
            x: p.x + rnd(-p.size * .3, p.size * .3), y: p.y + rnd(-p.size * .3, p.size * .3),
            vx: -p.vx * .08 + rnd(-30, 30), vy: -p.vy * .08 + rnd(-10, 40),
            rot: rnd(0, 360), spin: rnd(-300, 300), gravity: vh * .25, drag: 1.2,
            bounce: false, bottomBounce: false, bounces: 0, maxBounces: 0,
            delay: 0, life: rnd(380, 720), born: elapsedNow(), tumble: 0, tumbleSpeed: 0,
            swirl: 0, trail: 0, trailEvery: 0, gone: false, debris: true, flip: false
          });
        }
      }
    }

    function draw(p, t) {
      var k = Math.max(0, Math.min(1, t / p.life));
      var fadeFrom = p.debris ? .45 : .72;
      var opacity = k < fadeFrom ? 1 : Math.max(0, 1 - (k - fadeFrom) / (1 - fadeFrom));
      var pop = Math.min(1, t / 120);
      var scale = p.debris ? 1 - .4 * k : .3 + .7 * (1 - Math.pow(1 - pop, 3));
      var sx = scale, sy = scale;
      if (p.flip) sx = scale * (.35 + .65 * Math.abs(Math.cos(p.tumble)));
      if (!p.debris && p.kind === 'toast') sy = scale * (.9 + .1 * Math.abs(Math.sin(p.tumble * .7)));
      if (p.y - p.size > vh + 40) opacity = 0;
      p.node.style.transform = 'translate3d(' + (p.x - p.size / 2).toFixed(1) + 'px,' + (p.y - p.size / 2).toFixed(1) + 'px,0) rotate(' +
        p.rot.toFixed(1) + 'deg) scale(' + sx.toFixed(3) + ',' + sy.toFixed(3) + ')';
      p.node.style.opacity = opacity.toFixed(3);
    }

    function frame() {
      if (toastReduced() || mode === 'off' || !layer.parentNode) { endToastBurst(b); return; }
      var tnow = now();
      /* Real elapsed time (sub-stepped below) so low frame rates never slow the physics down. */
      var dtFrame = Math.min(.25, Math.max(.001, (tnow - last) / 1000));
      last = tnow;
      var nSub = Math.max(1, Math.ceil(dtFrame / (1 / 60)));
      var dt = dtFrame / nSub;
      var elapsed = tnow - start;
      var alive = 0;
      var list = b.particles;
      for (var n = 0; n < list.length; n++) {
        var p = list[n];
        if (p.gone) continue;
        var t = elapsed - p.delay - (p.debris ? p.born : 0);
        if (p.debris && t >= p.life) { removeToastNode(p.node); p.gone = true; b.live--; continue; }
        if (!p.debris && t >= p.life) { removeToastNode(p.node); p.gone = true; b.live--; continue; }
        if (t < 0) { alive++; continue; }
        for (var sb = 0; sb < nSub && !p.gone; sb++) {
          step(p, dt, t);
          if (!p.debris && p.y - p.size > vh + 60) { removeToastNode(p.node); p.gone = true; b.live--; }
        }
        if (p.gone) continue;
        draw(p, t);
        alive++;
      }
      /* compact finished entries occasionally */
      if (list.length > 400) b.particles = list.filter(function (q) { return !q.gone; });
      if (alive) b.raf = W.requestAnimationFrame(frame);
      else endToastBurst(b);
    }
    b.raf = W.requestAnimationFrame(frame);
    /* Also clean up if the browser suspends animation frames in a background tab. */
    b.timer = W.setTimeout(function () { endToastBurst(b); }, Math.min(4600, maxLife + 900));
  }

  function onToaster() {
    if (mode === 'off') return;
    var tb = D.getElementById('ttneon-toaster');
    if (!tb || toastReduced()) return;
    tb.classList.remove('ttneon-pop');
    void tb.offsetWidth;
    tb.classList.add('ttneon-pop');
    W.clearTimeout(tb.__ttPopT);
    tb.__ttPopT = W.setTimeout(function () { tb.classList.remove('ttneon-pop'); }, 650);
    glitch();
    var r = tb.getBoundingClientRect();
    fullScreenToast(r.left + r.width / 2, r.top);
  }

  /* keep the dock clear of the mobile dock / corner widgets if they change size */
  function placeDock() {
    if (!dock) return;
    var bottom = null;
    var md = D.getElementById('ttx-dock');
    if (md && visible(md) && W.getComputedStyle(md).position === 'fixed') {
      var mr = md.getBoundingClientRect();
      if (mr.top < W.innerHeight) bottom = W.innerHeight - mr.top + 10;
    }
    var cl = D.getElementById('ttcl');
    if (cl && visible(cl) && W.getComputedStyle(cl).position === 'fixed') {
      var cr = cl.getBoundingClientRect();
      var dr = dock.getBoundingClientRect();
      if (cr.top < W.innerHeight && cr.right > dr.left - 4) {
        var b2 = W.innerHeight - cr.top + 10;
        bottom = bottom == null ? b2 : Math.max(bottom, b2);
      }
    }
    dock.style.bottom = bottom == null ? '' : Math.round(bottom) + 'px';
    /* Keep the readable control and its original colors clear of the decorative tint. */
    var vb = D.getElementById('ttneon-vibe');
    if (vb) {
      var vr = vb.getBoundingClientRect();
      if (vr.width && vr.height) {
        ['ttneon-wash', 'ttneon-crt'].forEach(function (id) {
          var layer = D.getElementById(id);
          if (!layer) return;
          var lr = layer.getBoundingClientRect();
          var rad = vr.height / 2, left = vr.left - lr.left, top = vr.top - lr.top;
          var points = ['0 0', '100% 0', '100% 100%', '0 100%', '0 0'];
          for (var side = 0; side < 2; side++) {
            for (var k = 0; k <= 12; k++) {
              var angle = (side === 0 ? -Math.PI / 2 : Math.PI / 2) + Math.PI * k / 12;
              var cx = side === 0 ? left + vr.width - rad : left + rad;
              points.push((cx + Math.cos(angle) * rad).toFixed(1) + 'px ' +
                (top + rad + Math.sin(angle) * rad).toFixed(1) + 'px');
            }
          }
          points.push(points[5], '0 0');
          layer.style.clipPath = 'polygon(evenodd,' + points.join(',') + ')';
        });
      }
    }
  }

  /* ---------------- Butter Sold Here neon sign (v7) ---------------- */
  CSS += '' +
    'html body #ttneon-butter{position:relative;z-index:2;display:flex;justify-content:center;align-items:center;box-sizing:border-box;' +
      'width:100%;max-width:100%;margin:28px auto 34px;padding:16px 12px;background:transparent;text-align:center}' +
    'html body #ttneon-butter .ttneon-butter-frame{display:block;box-sizing:border-box;width:340px;max-width:100%;margin:0;padding:5px;' +
      'background:#12100b;border:2px solid var(--ttn-a,#FFD400);border-radius:14px;line-height:0;' +
      'box-shadow:0 0 0 2px #000,0 0 18px rgba(255,212,0,.38),0 0 44px rgba(255,176,0,.18),0 12px 24px rgba(0,0,0,.65);transition:box-shadow .25s ease,border-color .25s ease}' +
    'html body #ttneon-butter img{display:block;box-sizing:border-box;width:100%;max-width:100%;height:auto;aspect-ratio:1/1;' +
      'margin:0;padding:0;border:0;border-radius:7px;object-fit:contain;background:#100d08}' +
    'html[data-ttneon="cyber"] body #ttneon-butter .ttneon-butter-frame{border-color:#00F0FF;box-shadow:-4px 0 0 #FF2A85,4px 0 0 #00F0FF,0 0 26px rgba(0,240,255,.4),0 12px 24px rgba(0,0,0,.65)}' +
    'html[data-ttneon="rgb"] body #ttneon-butter .ttneon-butter-frame{border-color:#ff3bd4;box-shadow:-4px 0 0 #00f0ff,4px 0 0 #ff3bd4,0 0 26px rgba(255,59,212,.4),0 12px 24px rgba(0,0,0,.65)}' +
    'html[data-ttneon="off"] body #ttneon-butter .ttneon-butter-frame{border-color:#555;box-shadow:0 8px 18px rgba(0,0,0,.5)}' +
    'html[data-ttneon="off"] body #ttneon-butter img{filter:brightness(.65) saturate(.7)}' +
    '@media(max-width:767px){html body #ttneon-butter{margin:16px auto 22px;padding:8px 18px}' +
      'html body #ttneon-butter .ttneon-butter-frame{width:260px;padding:4px;border-radius:11px}}' +
    '@media(prefers-reduced-motion:reduce){html body #ttneon-butter .ttneon-butter-frame{transition:none}}';

  CSS += '' +
    'html body #ttneon-butter a.ttneon-butter-link{position:relative;display:block;flex:0 1 auto;max-width:100%;margin:0;padding:0;' +
      'border:0;border-radius:14px;line-height:0;text-decoration:none;color:inherit;pointer-events:auto;touch-action:manipulation;' +
      'transition:filter .2s ease;cursor:pointer}' +
    'html body #ttneon-butter a.ttneon-butter-link,html body #ttneon-butter a.ttneon-butter-link *{cursor:pointer}' +
    'html body #ttneon-butter a.ttneon-butter-link .ttneon-butter-frame,html body #ttneon-butter a.ttneon-butter-link img{pointer-events:auto}' +
    '@media(hover:hover){html body #ttneon-butter a.ttneon-butter-link:hover{filter:drop-shadow(0 0 8px var(--ttn-a,#FFD400)) brightness(1.1)}}' +
    'html body #ttneon-butter a.ttneon-butter-link:focus-visible{outline:3px solid #fff;outline-offset:5px;' +
      'filter:drop-shadow(0 0 8px var(--ttn-a,#FFD400)) brightness(1.1)}' +
    'html[data-ttneon="off"] body #ttneon-butter a.ttneon-butter-link:focus-visible{filter:drop-shadow(0 0 8px #FFD400)}' +
    '@media(hover:hover){html[data-ttneon="off"] body #ttneon-butter a.ttneon-butter-link:hover{filter:drop-shadow(0 0 8px #FFD400) brightness(1.1)}}' +
    '@media(prefers-reduced-motion:reduce){html body #ttneon-butter a.ttneon-butter-link{transition:none}}';

  var syncButter = function () {};
  var initButter = (function () {
    var BASE = 'https://therapytoaster.github.io/tt-live/home-neon/';
    var ANIM = BASE + 'butter-sold-here-v7.webp';
    var STILL = BASE + 'butter-sold-here-v7-still.webp';
    var wrap = null, img = null, near = false, timer = 0;
    var motion = null;
    try { motion = W.matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) {}

    syncButter = function () {
      if (!img || !near) return;
      var still = mode === 'off' || (motion ? motion.matches : reduced);
      var want = still ? STILL : ANIM;
      if (img.getAttribute('src') !== want) img.setAttribute('src', want);
    };

    function create() {
      wrap = el('figure', 'ttneon-butter', '');
      var frame = el('div', '', 'ttneon-butter-frame');
      img = el('img', '', '');
      img.alt = 'Yellow neon sign reading BUTTER SOLD HERE on a dark brick wall';
      img.width = 720;
      img.height = 720;
      img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');
      frame.appendChild(img);
      var link = el('a', '', 'ttneon-butter-link');
      link.href = 'https://www.therapytoaster.com/shop';
      link.setAttribute('aria-label', "Shop Mr. Toasty's merch");
      link.appendChild(frame);
      wrap.appendChild(link);
      if (W.IntersectionObserver) {
        var io = new W.IntersectionObserver(function (entries) {
          for (var i = 0; i < entries.length; i++) {
            if (entries[i].isIntersecting) {
              near = true;
              io.disconnect();
              syncButter();
              break;
            }
          }
        }, { rootMargin: '250px 0px' });
        io.observe(wrap);
      } else {
        near = true;
        syncButter();
      }
    }

    function place() {
      var anchor = D.getElementById('ttps');
      var inside = false;
      if (!anchor) {
        anchor = D.getElementById('ttmerch');
        inside = true;
      }
      if (!anchor || !anchor.parentNode) return;
      if (!wrap) create();
      if (inside) {
        if (wrap.parentNode !== anchor) anchor.insertBefore(wrap, anchor.firstChild);
      } else if (wrap.parentNode !== anchor.parentNode || wrap.nextElementSibling !== anchor) {
        /* Allow an existing decorative divider or stylesheet directly before the anchor. */
        if (wrap.parentNode === anchor.parentNode && wrap.isConnected) {
          var n = wrap.nextElementSibling;
          while (n && n !== anchor && (n.classList.contains('ttneon-div') || n.tagName === 'STYLE' || n.tagName === 'SCRIPT' || n.tagName === 'LINK')) n = n.nextElementSibling;
          if (n === anchor) return;
        }
        anchor.parentNode.insertBefore(wrap, anchor);
      }
    }

    return function () {
      if (initButterStarted) return;
      initButterStarted = true;
      place();
      if (motion) {
        if (motion.addEventListener) motion.addEventListener('change', syncButter);
        else if (motion.addListener) motion.addListener(syncButter);
      }
      if (W.MutationObserver) {
        var observer = new W.MutationObserver(function (records) {
          if (timer) return;
          var relevant = false;
          for (var i = 0; i < records.length; i++) {
            var r = records[i];
            if (r.addedNodes.length || r.removedNodes.length) { relevant = true; break; }
          }
          if (!relevant) return;
          timer = W.setTimeout(function () { timer = 0; place(); }, 300);
        });
        observer.observe(D.body, { childList: true, subtree: true });
      }
    };
  })();
  var initButterStarted = false;

  function go() {
    if (!D.body) return;
    if (D.getElementById('ttneon-dock')) return;
    var css = D.getElementById('ttneon-css');
    if (!css) {
      css = el('style', 'ttneon-css');
      css.appendChild(D.createTextNode(CSS));
      (D.head || D.documentElement).appendChild(css);
    }
    D.documentElement.classList.add('ttneon-on');
    if (reduced) D.documentElement.classList.add('ttneon-reduced');
    buildTop();
    buildFx();
    buildRoad();
    buildDock();
    setMode(mode);
    placeDividers();
    initButter();
    placeDock();
    /* late-loading Home blocks can move sections around */
    W.setTimeout(function () { placeDividers(); placeDock(); }, 1500);
    W.setTimeout(function () { placeDividers(); placeDock(); }, 4000);
    W.addEventListener('resize', function () { placeDock(); }, { passive: true });
    W.addEventListener('load', function () { placeDividers(); placeDock(); });
    try {
      if (W.MutationObserver) {
        var mo = new W.MutationObserver(function () {
          if (road && !road.parentNode) buildRoad();
        });
        mo.observe(D.body, { childList: true, subtree: false });
      }
    } catch (e) {}
  }

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', go);
  else go();
})(window, document);
