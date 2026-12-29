/* Toaster Town v12 (Christmas Edition, date-gated until 2027-01-01 NY, ?xmas=0 turns it off) — built on v11 — one Cybertruck jump ramp, plus a neon Skull Bowl and a mini Starship pad, on top of v10 weather.
   Guest art is packed from official game sprites (Skullz, Toasty Bros, the Crypt, Toaster Pit, Crumb Dungeon).
   Official logo is composited from the PNG, never redrawn.
   Visible social label is "Twitter", never "X". No chat features.
*/
(function () {
  "use strict";

  const YELLOW = "#FFD400";
  const LOGO_SRC = "assets/mr-toasty-neon-logo-official.png";
  const FEED_LOCAL = "feed.json";
  const FEED_PUBLIC = [
    "https://therapytoaster.github.io/tt-live/posts.json",
    "https://cdn.jsdelivr.net/gh/TherapyToaster/tt-live@main/posts.json"
  ];
  const TRACKS_SRC = "radio-tracks.json";
  const SITE = "https://www.therapytoaster.com";
  const TAU = Math.PI * 2;

  const canvas = document.getElementById("town");
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  const $ = function (id) { return document.getElementById(id); };
  const elClock = $("clock"), elShift = $("shift"), elCensus = $("census"), elHint = $("hint");
  const elTrack = $("ticker-track"), elVisits = $("visits"), elLog = $("log"), elPlace = $("place-label");
  const elRadio = $("radio-btn"), elNow = $("now-playing"), elSound = $("sound-btn");

  const Q = new URLSearchParams(location.search);
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const forcedShift = (function () { const q = Q.get("shift"); return q && /^(breakfast|lunch|golden|night)$/.test(q) ? q : null; })();
  const forcedHour = Q.has("hour") ? parseFloat(Q.get("hour")) : (forcedShift ? ({ breakfast: 7, lunch: 13, golden: 18.4, night: 23 })[forcedShift] : null);
  const forcedEvent = Q.get("event");
  const forcedWeather = Q.get("weather") || Q.get("wx");
  const quiet = Q.get("quiet") === "1"; /* no random events (testing) */
  const forcedLaunch = Q.get("launch") === "1" || Q.get("attr") === "starship";
  const forcedBowl = Q.get("bowl") === "1" || Q.get("attr") === "bowl";

  let w = 0, h = 0, dpr = 1, isMobile = false;
  /* v7 camera: on touch phones the world is a fixed desktop-style layout (w x h) and the
     canvas is a viewport (vw x vh) onto it. cam.x/y = top-left of the view in world px. */
  let vw = 0, vh = 0, camMode = false, lite = false;
  const cam = { z: 1, x: 0, y: 0, vx: 0, vy: 0, anim: null, zMin: 1, zMax: 3, zDef: 1, atDef: true, touchAction: "" };
  const WORLD_W = 1280, WORLD_H = 800;
  let running = false, hidden = document.hidden, last = 0, time = 0, frame = 0;
  let hintFaded = false;
  let L = null; /* layout */

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function irand(a, b) { return (a + Math.random() * (b - a + 1)) | 0; }
  function pick(arr) { return arr[(Math.random() * arr.length) | 0]; }
  function chance(p) { return Math.random() < p; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function dist(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function rgba(c, a) { return "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + a + ")"; }
  function mix(c1, c2, t) { return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]; }

  /* ---------- offscreen helpers (baked at dpr, drawn in CSS px) ---------- */
  function bake(cw, ch, draw, scale) {
    const s = scale || dpr;
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.ceil(cw * s)); c.height = Math.max(1, Math.ceil(ch * s));
    const g = c.getContext("2d");
    g.scale(s, s);
    draw(g, cw, ch);
    c.cw = cw; c.ch = ch;
    return c;
  }
  function roundRect(g, x, y, ww, hh, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + ww, y, x + ww, y + hh, r);
    g.arcTo(x + ww, y + hh, x, y + hh, r);
    g.arcTo(x, y + hh, x, y, r);
    g.arcTo(x, y, x + ww, y, r);
    g.closePath();
  }
  function blit(img, x, y, ww, hh) { ctx.drawImage(img, x, y, ww === undefined ? img.cw : ww, hh === undefined ? img.ch : hh); }
  function blitC(img, x, y, sc) { const ww = img.cw * (sc || 1), hh = img.ch * (sc || 1); ctx.drawImage(img, x - ww / 2, y - hh / 2, ww, hh); }

  /* ---------- logo (official PNG, background punched to transparent) ---------- */
  const logo = new Image();
  let logoReady = false, logoSprite = null;
  logo.onload = function () { try { logoSprite = punchLogoBackground(logo); } catch (e) { logoSprite = null; } logoReady = true; };
  logo.src = LOGO_SRC;
  function punchLogoBackground(img) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    const c = document.createElement("canvas");
    c.width = iw; c.height = ih;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, iw, ih);
    const px = data.data;
    const seen = new Uint8Array(iw * ih), qx = new Int32Array(iw * ih), qy = new Int32Array(iw * ih);
    let qh = 0;
    function tryPush(x, y) {
      if (x < 0 || y < 0 || x >= iw || y >= ih) return;
      const i = y * iw + x;
      if (seen[i]) return;
      const o = i * 4;
      if (Math.max(px[o], px[o + 1], px[o + 2]) > 12) return;
      seen[i] = 1; qx[qh] = x; qy[qh] = y; qh++;
    }
    tryPush(0, 0); tryPush(iw - 1, 0); tryPush(0, ih - 1); tryPush(iw - 1, ih - 1);
    let qi = 0;
    while (qi < qh) {
      const x = qx[qi], y = qy[qi]; qi++;
      px[(y * iw + x) * 4 + 3] = 0;
      tryPush(x + 1, y); tryPush(x - 1, y); tryPush(x, y + 1); tryPush(x, y - 1);
    }
    g.putImageData(data, 0, 0);
    return c;
  }
  function logoImg() { return logoSprite || logo; }

  /* ---------- New York time ---------- */
  function nyParts(date) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
    }).formatToParts(date || new Date());
    const g = {};
    for (let i = 0; i < parts.length; i++) g[parts[i].type] = parts[i].value;
    return g;
  }
  function nyHour(parts) {
    if (forcedHour !== null && !isNaN(forcedHour)) return forcedHour;
    return (parseInt(parts.hour, 10) || 0) + (parseInt(parts.minute, 10) || 0) / 60 + (parseInt(parts.second, 10) || 0) / 3600;
  }
  function shiftFor(hr) {
    const id = forcedShift || (hr >= 5 && hr < 10 ? "breakfast" : hr >= 10 && hr < 16 ? "lunch" : hr >= 16 && hr < 21 ? "golden" : "night");
    return {
      breakfast: { id: "breakfast", name: "BREAKFAST RUSH", busy: 1.25 },
      lunch: { id: "lunch", name: "LUNCH SERVICE", busy: 1.0 },
      golden: { id: "golden", name: "GOLDEN CRUMBS", busy: 1.1 },
      night: { id: "night", name: "NIGHT WATCH", busy: 0.85 }
    }[id];
  }
  /* sky keyframes: [hour, top, bottom, stars, lights, label] */
  const SKY = [
    [0, [2, 3, 8], [41, 18, 10], 1, 0.92, "NIGHT"],
    [4.8, [3, 3, 12], [32, 14, 16], 1, 0.88, "NIGHT"],
    [6.2, [26, 16, 46], [120, 58, 26], 0.45, 0.6, "DAWN"],
    [7.6, [24, 26, 48], [96, 76, 34], 0.08, 0.35, "MORNING"],
    [12, [20, 26, 40], [74, 66, 34], 0.03, 0.25, "DAY"],
    [16.2, [26, 22, 38], [98, 70, 24], 0.05, 0.35, "AFTERNOON"],
    [18.2, [42, 14, 34], [160, 72, 10], 0.3, 0.65, "DUSK"],
    [19.6, [14, 6, 22], [58, 22, 14], 0.82, 0.85, "EVENING"],
    [22, [2, 3, 10], [32, 14, 12], 1, 0.92, "NIGHT"],
    [24, [2, 3, 8], [41, 18, 10], 1, 0.92, "NIGHT"]
  ];
  function skyAt(hr) {
    hr = ((hr % 24) + 24) % 24;
    for (let i = 0; i < SKY.length - 1; i++) {
      const a = SKY[i], b = SKY[i + 1];
      if (hr >= a[0] && hr <= b[0]) {
        const t = (hr - a[0]) / (b[0] - a[0] || 1);
        const e = t * t * (3 - 2 * t);
        return { top: mix(a[1], b[1], e), bot: mix(a[2], b[2], e), stars: lerp(a[3], b[3], e), lights: lerp(a[4], b[4], e), label: t < 0.5 ? a[5] : b[5], hour: hr };
      }
    }
    return { top: SKY[0][1], bot: SKY[0][2], stars: 1, lights: 0.85, label: "NIGHT", hour: hr };
  }

  /* ---------- state ---------- */
  const citizens = [], crumbs = [], sparks = [], trucks = [], smoke = [], drops = [], bubbles = [], rings = [], hearts = [], stars2 = [], clouds = [];
  const S = {}; /* baked sprites */
  let skyNow = skyAt(12), shiftNow = shiftFor(12);
  let pointer = { x: -999, y: -999, on: false, still: 0, lastMove: 0 };
  let parX = 0, parTarget = 0;
  let logoPulse = 0;
  let census = { inside: 0 };

  const CIT_SIZE = 30; /* base body px */
  const TYPES = {
    toast: { col: "#E7B34A", crust: "#8A4A12", eyes: [[-6, -1], [6, -1]], skull: false },
    golden: { col: "#FFD24A", crust: "#C07A10", eyes: [[-6, -1], [6, -1]], skull: false, glow: true },
    burnt: { col: "#6E3A12", crust: "#2a1204", eyes: [[-6, -1], [6, -1]], skull: false },
    helmet: { col: "#E7B34A", crust: "#8A4A12", eyes: [[-6, 1], [6, 1]], skull: false, hat: "helmet" },
    shades: { col: "#E9B850", crust: "#8A4A12", eyes: null, skull: false, hat: "shades" },
    cap: { col: "#E1AA42", crust: "#7f4210", eyes: [[-6, 0], [6, 0]], skull: false, hat: "cap" },
    skull: { col: "#F3E6B8", crust: null, eyes: [[-6, -3], [6, -3]], skull: true },
    skullcap: { col: "#F0E2B0", crust: null, eyes: [[-6, -2], [6, -2]], skull: true, hat: "bandana" },
    mom: { col: "#F0BE56", crust: "#8A4A12", eyes: [[-6, -1], [6, -1]], skull: false, hat: "bow" },
    dad: { col: "#E7B34A", crust: "#8A4A12", eyes: [[-6, 1], [6, 1]], skull: false, hat: "helmet" }
  };

  function bakeCitizen(type) {
    const T = TYPES[type];
    return bake(44, 44, function (g) {
      const cx = 22, cy = 24;
      g.save();
      if (T.skull) {
        g.shadowColor = "rgba(255,212,0,0.55)"; g.shadowBlur = 6;
        g.fillStyle = T.col;
        g.beginPath(); g.ellipse(cx, cy - 4, 12.5, 11.5, 0, 0, TAU); g.fill();
        g.fillRect(cx - 7.5, cy + 4, 15, 8);
        g.shadowBlur = 0;
        g.strokeStyle = YELLOW; g.lineWidth = 1.2;
        g.beginPath(); g.ellipse(cx, cy - 4, 12.5, 11.5, 0, 0, TAU); g.stroke();
        g.fillStyle = "#0a0a00";
        g.beginPath();
        g.ellipse(cx - 6, cy - 3, 3.8, 4.4, -0.15, 0, TAU);
        g.ellipse(cx + 6, cy - 3, 3.8, 4.4, 0.15, 0, TAU);
        g.fill();
        g.beginPath(); g.moveTo(cx, cy + 1); g.lineTo(cx - 2, cy + 5); g.lineTo(cx + 2, cy + 5); g.closePath(); g.fill();
        g.strokeStyle = "#0a0a00"; g.lineWidth = 1;
        for (let i = 0; i < 4; i++) { const x = cx - 5 + i * 3.4; g.beginPath(); g.moveTo(x, cy + 7); g.lineTo(x, cy + 11.5); g.stroke(); }
      } else {
        g.shadowColor = T.glow ? "rgba(255,212,0,1)" : "rgba(255,212,0,0.5)"; g.shadowBlur = T.glow ? 12 : 5;
        g.fillStyle = T.col;
        /* loaf shape */
        g.beginPath();
        g.moveTo(cx - 13, cy + 12);
        g.lineTo(cx - 13, cy - 6);
        g.arc(cx - 6.5, cy - 7, 7, Math.PI, 1.5 * Math.PI + 0.3);
        g.arc(cx + 6.5, cy - 7, 7, 1.5 * Math.PI - 0.3, 0);
        g.lineTo(cx + 13, cy + 12);
        g.closePath();
        g.fill();
        g.shadowBlur = 0;
        g.strokeStyle = T.crust; g.lineWidth = 2.6; g.stroke();
        g.strokeStyle = YELLOW; g.lineWidth = 0.9; g.stroke();
        g.fillStyle = "rgba(255,240,180,0.18)";
        g.fillRect(cx - 9, cy - 5, 18, 14);
        if (T.eyes) {
          g.fillStyle = "#fff8e0";
          for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(cx + T.eyes[i][0], cy + T.eyes[i][1], 3, 0, TAU); g.fill(); }
        }
        g.strokeStyle = "#2a1000"; g.lineWidth = 1.3;
        g.beginPath(); g.arc(cx, cy + 5, 4, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
        g.fillStyle = "rgba(255,90,90,0.35)";
        g.fillRect(cx - 11, cy + 3, 4, 2); g.fillRect(cx + 7, cy + 3, 4, 2);
      }
      /* hats */
      if (T.hat === "helmet") {
        g.fillStyle = "#4b5320"; g.strokeStyle = "#222b10"; g.lineWidth = 1;
        g.beginPath(); g.ellipse(cx, cy - 9, 15, 9, 0, Math.PI, TAU); g.closePath(); g.fill(); g.stroke();
        g.fillRect(cx - 16, cy - 10, 32, 3);
        g.fillStyle = YELLOW;
        star(g, cx, cy - 14, 3.2);
      } else if (T.hat === "shades") {
        g.fillStyle = "#050505"; g.strokeStyle = YELLOW; g.lineWidth = 0.8;
        g.fillRect(cx - 11, cy - 4, 9, 5); g.fillRect(cx + 2, cy - 4, 9, 5);
        g.strokeRect(cx - 11, cy - 4, 9, 5); g.strokeRect(cx + 2, cy - 4, 9, 5);
        g.fillRect(cx - 2, cy - 3, 4, 1.4);
      } else if (T.hat === "cap") {
        g.fillStyle = "#111"; g.strokeStyle = YELLOW; g.lineWidth = 1;
        g.beginPath(); g.ellipse(cx, cy - 11, 11, 6, 0, Math.PI, TAU); g.closePath(); g.fill(); g.stroke();
        g.fillRect(cx, cy - 12, 15, 2.6);
        g.fillStyle = YELLOW; g.font = "700 5px monospace"; g.textAlign = "center"; g.fillText("TT", cx, cy - 13);
      } else if (T.hat === "bandana") {
        g.fillStyle = YELLOW;
        g.beginPath(); g.ellipse(cx, cy - 10, 13, 6, 0, Math.PI, TAU); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(cx + 11, cy - 11); g.lineTo(cx + 18, cy - 14); g.lineTo(cx + 17, cy - 8); g.closePath(); g.fill();
      } else if (T.hat === "bow") {
        g.fillStyle = "#ff5fa2"; g.strokeStyle = YELLOW; g.lineWidth = 0.8;
        g.beginPath(); g.moveTo(cx + 6, cy - 13); g.lineTo(cx - 1, cy - 18); g.lineTo(cx - 1, cy - 8); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(cx + 6, cy - 13); g.lineTo(cx + 13, cy - 18); g.lineTo(cx + 13, cy - 8); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.arc(cx + 6, cy - 13, 2, 0, TAU); g.fill();
      }
      g.restore();
    }, dpr * 1.5);
  }
  function star(g, x, y, r) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath(); g.fill();
  }
  function heartPath(g, x, y, s) {
    g.beginPath();
    g.moveTo(x, y + s * 0.35);
    g.bezierCurveTo(x, y, x - s * 0.5, y - s * 0.1, x - s * 0.5, y + s * 0.3);
    g.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
    g.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
    g.bezierCurveTo(x + s * 0.5, y - s * 0.1, x, y, x, y + s * 0.35);
    g.closePath();
  }
  function radial(size, stops) {
    return bake(size, size, function (g) {
      const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      for (let i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
      g.fillStyle = gr; g.fillRect(0, 0, size, size);
    }, 1);
  }
  function neonText(text, size, opts) {
    opts = opts || {};
    const font = (opts.weight || "800") + " " + size + "px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    const m = document.createElement("canvas").getContext("2d");
    m.font = font;
    const tw = Math.ceil(m.measureText(text).width) + size * 1.4;
    const th = Math.ceil(size * 2.1);
    return bake(tw, th, function (g) {
      g.font = font; g.textAlign = "center"; g.textBaseline = "middle";
      const col = opts.color || YELLOW;
      g.shadowColor = col; g.shadowBlur = size * 0.7;
      g.fillStyle = col; g.fillText(text, tw / 2, th / 2);
      g.shadowBlur = size * 0.25; g.fillText(text, tw / 2, th / 2);
      g.shadowBlur = 0; g.fillStyle = opts.core || "#FFF6C2"; g.globalAlpha = 0.85; g.fillText(text, tw / 2, th / 2);
    }, dpr * 1.25);
  }
  /* v4 Cybertruck: angular stainless wedge (side view, 120x56, wheels on y=48) */
  function bakeTruck(dir, parade) {
    return bake(120, 56, function (g) {
      g.save();
      if (dir < 0) { g.translate(120, 0); g.scale(-1, 1); }
      const by = 44;
      g.lineJoin = "miter";
      /* body silhouette with trapezoid wheel arches */
      g.beginPath();
      g.moveTo(5, by - 23); g.lineTo(54, by - 35); g.lineTo(117, by - 18); g.lineTo(115, by - 6);
      g.lineTo(106, by - 6); g.lineTo(103, by - 14); g.lineTo(85, by - 14); g.lineTo(82, by - 6);
      g.lineTo(41, by - 6); g.lineTo(38, by - 14); g.lineTo(19, by - 14); g.lineTo(16, by - 6);
      g.lineTo(5, by - 6); g.closePath();
      const st = g.createLinearGradient(0, by - 35, 0, by - 6);
      st.addColorStop(0, "#EEF1F4"); st.addColorStop(0.35, "#C3C8CF"); st.addColorStop(0.62, "#9AA0A8"); st.addColorStop(1, "#6B7078");
      g.fillStyle = st; g.fill();
      g.save(); g.clip();
      g.strokeStyle = "rgba(255,255,255,0.10)"; g.lineWidth = 0.6;
      for (let yy = by - 34; yy < by - 6; yy += 2.2) { g.beginPath(); g.moveTo(0, yy); g.lineTo(120, yy + 1.2); g.stroke(); }
      /* dark lower cladding */
      g.fillStyle = "#2a2d33"; g.fillRect(0, by - 10, 120, 5);
      g.restore();
      g.strokeStyle = YELLOW; g.lineWidth = 1.1; g.stroke();
      /* crease line along the body */
      g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(6, by - 15); g.lineTo(116, by - 16.5); g.stroke();
      /* side glass band under the roof line */
      g.fillStyle = "rgba(6,8,12,0.94)";
      g.beginPath(); g.moveTo(31, by - 28.4); g.lineTo(54, by - 33.2); g.lineTo(92, by - 23.1); g.lineTo(92, by - 20.4); g.lineTo(31, by - 20.4); g.closePath(); g.fill();
      g.strokeStyle = "rgba(255,212,0,0.35)"; g.lineWidth = 0.6; g.stroke();
      g.fillStyle = "rgba(255,255,255,0.18)";
      g.beginPath(); g.moveTo(58, by - 31.6); g.lineTo(66, by - 29.6); g.lineTo(60, by - 21); g.lineTo(54, by - 21); g.closePath(); g.fill();
      /* door seams + B pillar */
      g.strokeStyle = "rgba(30,32,38,0.75)"; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(56, by - 33); g.lineTo(56, by - 8); g.moveTo(78, by - 27); g.lineTo(80, by - 8); g.moveTo(34, by - 21); g.lineTo(34, by - 8); g.stroke();
      /* light bars */
      g.shadowColor = "#fff"; g.shadowBlur = 7; g.fillStyle = "#FFFFFF";
      g.beginPath(); g.moveTo(104, by - 21.3); g.lineTo(117.4, by - 18.2); g.lineTo(117, by - 16.6); g.lineTo(104, by - 19.8); g.closePath(); g.fill();
      g.shadowColor = "#ff2a2a"; g.fillStyle = "#ff3030"; g.fillRect(4, by - 23.4, 3, 6);
      g.fillRect(4, by - 24.2, 26, 1.4);
      g.shadowBlur = 0;
      /* wheels: dark tires + aero covers */
      [28.5, 94].forEach(function (wx) {
        g.fillStyle = "#070708"; g.beginPath(); g.arc(wx, by - 4, 8.6, 0, TAU); g.fill();
        g.strokeStyle = YELLOW; g.lineWidth = 0.9; g.stroke();
        g.fillStyle = "#3b3f46"; g.beginPath();
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.lineTo(wx + Math.cos(a) * 5.6, by - 4 + Math.sin(a) * 5.6); }
        g.closePath(); g.fill();
        g.fillStyle = "#9aa0a8"; g.beginPath(); g.arc(wx, by - 4, 1.6, 0, TAU); g.fill();
      });
      if (parade) {
        g.strokeStyle = "#ddd"; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(40, by - 31); g.lineTo(40, by - 54); g.stroke();
        g.fillStyle = YELLOW;
        g.beginPath(); g.moveTo(40, by - 54); g.lineTo(66, by - 49); g.lineTo(40, by - 44); g.closePath(); g.fill();
      }
      g.restore();
    });
  }
  /* v4 Cybertruck head-on / tail views for the avenues (64x48, wheels on y=46) */
  function bakeTruckEnd(front) {
    return bake(64, 48, function (g) {
      const by = 44;
      g.lineJoin = "miter";
      /* upper wedge: windshield (front) or tonneau + small window (rear) */
      g.beginPath(); g.moveTo(9, by - 21); g.lineTo(55, by - 21); g.lineTo(42, by - 34); g.lineTo(22, by - 34); g.closePath();
      const up = g.createLinearGradient(0, by - 34, 0, by - 21);
      if (front) { up.addColorStop(0, "#0b0d12"); up.addColorStop(1, "#1b2029"); } else { up.addColorStop(0, "#E6E9ED"); up.addColorStop(1, "#A9AEB6"); }
      g.fillStyle = up; g.fill(); g.strokeStyle = YELLOW; g.lineWidth = 1; g.stroke();
      if (!front) { g.fillStyle = "rgba(6,8,12,0.92)"; g.fillRect(25, by - 32, 14, 4); }
      else { g.fillStyle = "rgba(255,255,255,0.16)"; g.beginPath(); g.moveTo(25, by - 33); g.lineTo(31, by - 33); g.lineTo(22, by - 22); g.lineTo(15, by - 22); g.closePath(); g.fill(); }
      /* lower body */
      g.beginPath(); g.moveTo(3, by - 21); g.lineTo(61, by - 21); g.lineTo(59, by - 6); g.lineTo(5, by - 6); g.closePath();
      const lo = g.createLinearGradient(0, by - 21, 0, by - 6);
      lo.addColorStop(0, "#D9DDE2"); lo.addColorStop(1, "#7A8088");
      g.fillStyle = lo; g.fill(); g.strokeStyle = YELLOW; g.lineWidth = 1; g.stroke();
      g.fillStyle = "#24272d"; g.fillRect(5, by - 10, 54, 4);
      /* full-width light bar */
      g.shadowBlur = 8;
      if (front) { g.shadowColor = "#fff"; g.fillStyle = "#fff"; } else { g.shadowColor = "#ff2a2a"; g.fillStyle = "#ff3434"; }
      g.fillRect(4, by - 20.5, 56, 2.2);
      g.shadowBlur = 0;
      /* tires */
      g.fillStyle = "#060607"; g.fillRect(4, by - 7, 10, 9); g.fillRect(50, by - 7, 10, 9);
      g.strokeStyle = "rgba(255,212,0,0.6)"; g.lineWidth = 0.8; g.strokeRect(4, by - 7, 10, 9); g.strokeRect(50, by - 7, 10, 9);
    });
  }
  function bakeAllSprites() {
    for (const k in TYPES) S["cit_" + k] = bakeCitizen(k);
    S.crumb = bake(10, 10, function (g) {
      g.fillStyle = "#E8C15A"; g.strokeStyle = YELLOW; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(2, 7); g.lineTo(3.5, 2); g.lineTo(8, 2.6); g.lineTo(8.6, 6.6); g.closePath(); g.fill(); g.stroke();
    }, dpr * 1.5);
    S.glow = radial(64, [[0, "rgba(255,212,0,0.9)"], [0.35, "rgba(255,212,0,0.28)"], [1, "rgba(255,212,0,0)"]]);
    S.warm = radial(64, [[0, "rgba(255,190,90,0.85)"], [0.4, "rgba(255,150,40,0.22)"], [1, "rgba(255,150,40,0)"]]);
    S.white = radial(32, [[0, "rgba(255,255,255,1)"], [0.3, "rgba(255,250,220,0.5)"], [1, "rgba(255,250,220,0)"]]);
    S.pink = radial(64, [[0, "rgba(255,95,162,0.8)"], [0.4, "rgba(255,95,162,0.22)"], [1, "rgba(255,95,162,0)"]]);
    S.puff = radial(48, [[0, "rgba(190,180,160,0.55)"], [0.6, "rgba(140,130,110,0.18)"], [1, "rgba(120,110,90,0)"]]);
    S.shadow = radial(32, [[0, "rgba(0,0,0,0.6)"], [1, "rgba(0,0,0,0)"]]);
    S.cloud = [0, 1, 2].map(function (v) {
      return bake(260, 90, function (g) {
        for (let i = 0; i < 9; i++) {
          const x = 40 + Math.random() * 180, y = 40 + Math.random() * 22, r = 18 + Math.random() * 26;
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, "rgba(255,240,200,0.10)"); gr.addColorStop(1, "rgba(255,240,200,0)");
          g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
      }, 1);
    });
    S.cone = bake(160, 60, function (g) {
      const gr = g.createLinearGradient(0, 0, 160, 0);
      gr.addColorStop(0, "rgba(255,240,170,0.55)"); gr.addColorStop(1, "rgba(255,240,170,0)");
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 26); g.lineTo(160, 0); g.lineTo(160, 60); g.lineTo(0, 34); g.closePath(); g.fill();
    }, 1);
    S.beam = bake(80, 400, function (g) {
      const gr = g.createLinearGradient(0, 400, 0, 0);
      gr.addColorStop(0, "rgba(255,212,0,0.55)"); gr.addColorStop(1, "rgba(255,212,0,0)");
      g.fillStyle = gr; g.beginPath(); g.moveTo(36, 400); g.lineTo(44, 400); g.lineTo(80, 0); g.lineTo(0, 0); g.closePath(); g.fill();
    }, 1);
    S.truckR = bakeTruck(1, false); S.truckL = bakeTruck(-1, false);
    S.paradeR = bakeTruck(1, true); S.paradeL = bakeTruck(-1, true);
    S.truckFront = bakeTruckEnd(true); S.truckBack = bakeTruckEnd(false);
    S.dust = radial(48, [[0, "rgba(214,178,112,0.8)"], [0.5, "rgba(170,136,84,0.34)"], [1, "rgba(120,96,60,0)"]]);
    S.heart = bake(40, 40, function (g) {
      g.shadowColor = "#ff5fa2"; g.shadowBlur = 8;
      g.fillStyle = YELLOW; heartPath(g, 20, 6, 28); g.fill();
      g.shadowBlur = 0; g.strokeStyle = "#ff5fa2"; g.lineWidth = 1.4; g.stroke();
    }, dpr * 1.5);
    S.shirt = bake(40, 40, function (g) {
      g.fillStyle = "#0b0b0b"; g.strokeStyle = YELLOW; g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(12, 6); g.lineTo(4, 12); g.lineTo(8, 18); g.lineTo(11, 16); g.lineTo(11, 36); g.lineTo(29, 36); g.lineTo(29, 16); g.lineTo(32, 18); g.lineTo(36, 12); g.lineTo(28, 6);
      g.quadraticCurveTo(20, 12, 12, 6); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = YELLOW; g.font = "800 6px monospace"; g.textAlign = "center"; g.fillText("TOASTY", 20, 24);
      g.beginPath(); g.arc(20, 30, 2.4, 0, TAU); g.fill();
    }, dpr * 1.5);
    S.neon = {
      hq: neonText("THERAPY TOASTER", 13), artcade: neonText("ARTCADE", 20), merch: neonText("MERCH", 15),
      radio: neonText("TOASTER RADIO", 10), vet: neonText("VET HALL", 11), home: neonText("TOASTY HOME", 8),
      newdrop: neonText("NEW DROP", 7), onair: neonText("ON AIR", 8, { color: "#ff4d4d", core: "#ffd6d6" }),
      party: neonText("SKULL BLOCK PARTY", 14), ooak: neonText("MY ONE OF A KIND", 13, { color: "#ff8cc0", core: "#fff0f6" }),
      family: neonText("THE TOASTY FAMILY", 9), parade: neonText("CYBERTRUCK PARADE", 13), storm: neonText("GLITCH STORM", 16, { color: "#ff3bd4", core: "#fff" }), rally: neonText("CYBERTRUCK RALLY", 13), acid: neonText("ACID RAIN", 16, { color: "#9CFF3A", core: "#E8FFB0" }), cryptn: neonText("THE CRYPT", 11), dinern: neonText("TOASTY DINER", 10), signn: neonText("NO SIGNAL", 10, { color: "#7af0ff", core: "#e8ffff" }),
      fresh: neonText("FRESH TOAST", 9), open: neonText("OPEN 24/7", 7)
    };
    S.scan = bake(4, 4, function (g) { g.fillStyle = "rgba(0,0,0,0.22)"; g.fillRect(0, 2, 4, 1.2); }, 1);
  }

  /* ---------- layout ---------- */
  function computeLayout() {
    const m = isMobile;
    const hz = m ? h * 0.33 : h * 0.47;
    const by0 = hz + (m ? 26 : 34);
    const by1 = m ? h * 0.60 : by0;
    const ry = m ? h * 0.735 : h * 0.80;
    const bottom = h - 70;
    const k = m ? clamp(w / 560, 0.55, 0.85) : clamp(w / 1440, 0.62, 1.12);
    const defs = m ? [
      ["hq", 0.16, 0], ["artcade", 0.53, 0], ["radio", 0.885, 0],
      ["merch", 0.18, 1], ["home", 0.46, 1], ["crypt", 0.68, 1], ["vet", 0.88, 1],
      ["diner", 0.32, 2], ["signal", 0.78, 2]
    ] : [
      ["hq", 0.085, 0], ["artcade", 0.235, 0], ["home", 0.385, 0],
      ["crypt", 0.505, 0],
      ["merch", 0.63, 0], ["vet", 0.765, 0], ["radio", 0.905, 0],
      ["diner", 0.145, 3], ["signal", 0.855, 3]
    ];
    const plaza = m ? { x: w * 0.5, y: by0 + Math.min(62, (by1 - by0) * 0.32) } : { x: w * 0.5, y: by0 + (ry - by0) * 0.38 };
    const regions = m ? [
      { x0: 12, x1: w - 12, y0: by0 + 8, y1: ry - 32 },
      { x0: 12, x1: w - 12, y0: ry + 32, y1: bottom - 14 }
    ] : [
      { x0: 14, x1: w - 14, y0: by0 + 10, y1: ry - 32 },
      { x0: 14, x1: w - 14, y0: ry + 32, y1: bottom - 12 }
    ];
    const LL = { hz: hz, by0: by0, by1: by1, ry: ry, bottom: bottom, k: k, defs: defs, plaza: plaza, regions: regions, mobile: m };
    roadLayout(LL);
    return LL;
  }

  /* building specs in unit coords: origin bottom-center, up is negative y */
  const BSPEC = {
    hq: { w: 170, h: 150, top: 200, door: 0, label: "TOASTER HQ", tap: "pop" },
    artcade: { w: 240, h: 172, top: 180, door: 0, label: "ARTCADE" },
    home: { w: 124, h: 96, top: 160, door: 0, label: "TOASTY HOME", tap: "family" },
    merch: { w: 152, h: 132, top: 170, door: 44, label: "MERCH · SHOP", href: "/shop" },
    vet: { w: 112, h: 110, top: 175, door: -14, label: "VET HALL", tap: "salute" },
    radio: { w: 100, h: 54, top: 265, door: 0, label: "TOASTER RADIO · MUSIC", href: "/music" },
    crypt: { w: 118, h: 108, top: 170, door: 0, label: "THE CRYPT", href: "/arcade" },
    diner: { w: 128, h: 86, top: 130, door: 0, label: "TOASTY DINER", href: "/arcade" },
    signal: { w: 108, h: 92, top: 140, door: 0, label: "NO SIGNAL", href: "/skullz" }
  };
  const buildings = [];
  let places = [];

  function bakeBuilding(id) {
    const B = BSPEC[id];
    const cw = B.w + 60, ch = B.top + 10;
    return bake(cw, ch, function (g) {
      g.translate(cw / 2, ch - 4);
      g.lineJoin = "round";
      BDRAW[id](g, B);
    });
  }
  function stroke(g, col, lw) { g.strokeStyle = col || YELLOW; g.lineWidth = lw || 1.4; g.stroke(); }
  const BDRAW = {
    hq: function (g, B) {
      g.fillStyle = "#121214"; g.fillRect(-62, -182, 18, 60); g.strokeStyle = YELLOW; g.lineWidth = 1.2; g.strokeRect(-62, -182, 18, 60);
      g.fillStyle = "#1d1d20"; g.fillRect(-65, -186, 24, 6); g.strokeRect(-65, -186, 24, 6);
      const gr = g.createLinearGradient(-80, 0, 80, 0);
      gr.addColorStop(0, "#0b0b0d"); gr.addColorStop(0.3, "#2a2a30"); gr.addColorStop(0.55, "#16161a"); gr.addColorStop(1, "#08080a");
      g.fillStyle = gr; roundRect(g, -80, -142, 160, 138, 24); g.fill(); stroke(g, YELLOW, 2);
      g.fillStyle = "#000"; roundRect(g, -54, -148, 40, 10, 4); g.fill(); stroke(g, YELLOW, 1.2);
      roundRect(g, 14, -148, 40, 10, 4); g.fill(); stroke(g, YELLOW, 1.2);
      g.fillStyle = "#1a1a1e"; g.fillRect(80, -100, 8, 50); g.strokeRect(80, -100, 8, 50);
      g.fillStyle = "#0c0c0e"; g.fillRect(-74, -4, 20, 6); g.fillRect(54, -4, 20, 6);
      g.fillStyle = "rgba(255,255,255,0.06)"; roundRect(g, -70, -136, 30, 120, 14); g.fill();
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
        g.fillStyle = "#050505"; g.fillRect(-62 + c * 34, -96 + r * 24, 18, 13); g.strokeStyle = "rgba(255,212,0,0.45)"; g.lineWidth = 0.8; g.strokeRect(-62 + c * 34, -96 + r * 24, 18, 13);
      }
      g.fillStyle = "#050505"; g.beginPath(); g.moveTo(-13, 0); g.lineTo(-13, -30); g.arc(0, -30, 13, Math.PI, 0); g.lineTo(13, 0); g.closePath(); g.fill(); stroke(g, YELLOW, 1.4);
      g.fillStyle = "#222"; g.beginPath(); g.arc(60, -30, 7, 0, TAU); g.fill(); stroke(g, YELLOW, 1);
    },
    artcade: function (g, B) {
      g.fillStyle = "#0b0b0e"; g.fillRect(-120, -172, 240, 172); stroke(g, YELLOW, 2); g.strokeRect(-120, -172, 240, 172);
      g.fillStyle = "#000"; g.fillRect(-112, -168, 224, 36); g.strokeStyle = "rgba(255,212,0,0.6)"; g.lineWidth = 1; g.strokeRect(-112, -168, 224, 36);
      for (let i = 0; i < 24; i++) { g.fillStyle = i % 2 ? "#000" : YELLOW; g.fillRect(-120 + i * 10, -132, 10, 6); }
      g.fillStyle = "#030303"; g.fillRect(-108, -124, 216, 124);
      const fl = g.createLinearGradient(0, -40, 0, 0); fl.addColorStop(0, "rgba(255,212,0,0)"); fl.addColorStop(1, "rgba(255,212,0,0.12)");
      g.fillStyle = fl; g.fillRect(-108, -40, 216, 40);
      const names = ["ART", "CADE", "SKULLZ"];
      for (let i = 0; i < 3; i++) {
        const x = -68 + i * 68;
        g.fillStyle = "#111014";
        g.beginPath(); g.moveTo(x - 24, 0); g.lineTo(x - 24, -78); g.lineTo(x - 20, -96); g.lineTo(x + 20, -96); g.lineTo(x + 24, -78); g.lineTo(x + 24, 0); g.closePath(); g.fill(); stroke(g, YELLOW, 1.3);
        g.fillStyle = "#000"; g.fillRect(x - 18, -88, 36, 8); g.fillStyle = YELLOW; g.font = "800 7px monospace"; g.textAlign = "center"; g.fillText(names[i], x, -82);
        g.fillStyle = "#000"; g.fillRect(x - 18, -76, 36, 30); g.strokeStyle = "rgba(255,212,0,0.7)"; g.lineWidth = 1; g.strokeRect(x - 18, -76, 36, 30);
        g.fillStyle = "#1a1a1a"; g.beginPath(); g.moveTo(x - 22, -42); g.lineTo(x + 22, -42); g.lineTo(x + 24, -32); g.lineTo(x - 24, -32); g.closePath(); g.fill(); stroke(g, YELLOW, 1);
        g.fillStyle = "#ff3b3b"; g.beginPath(); g.arc(x - 10, -37, 2.2, 0, TAU); g.fill();
        g.fillStyle = YELLOW; g.beginPath(); g.arc(x + 4, -37, 2.2, 0, TAU); g.arc(x + 11, -37, 2.2, 0, TAU); g.fill();
      }
    },
    home: function (g, B) {
      g.fillStyle = "#121212"; g.fillRect(28, -140, 14, 40); g.strokeStyle = YELLOW; g.lineWidth = 1; g.strokeRect(28, -140, 14, 40);
      g.fillStyle = "#0d0b09"; g.fillRect(-58, -92, 116, 92); stroke(g, YELLOW, 1.6); g.strokeRect(-58, -92, 116, 92);
      g.fillStyle = "#16120a"; g.beginPath(); g.moveTo(-68, -90); g.lineTo(0, -138); g.lineTo(68, -90); g.closePath(); g.fill(); stroke(g, YELLOW, 1.8);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
        if (r === 1 && c === 1) continue;
        g.fillStyle = "#050505"; g.fillRect(-46 + c * 34, -80 + r * 34, 22, 18); g.strokeStyle = "rgba(255,212,0,0.6)"; g.lineWidth = 0.8; g.strokeRect(-46 + c * 34, -80 + r * 34, 22, 18);
      }
      g.fillStyle = "#050505"; g.beginPath(); g.arc(0, -114, 8, 0, TAU); g.fill(); g.strokeStyle = "rgba(255,212,0,0.6)"; g.stroke();
      g.fillStyle = "#1a0f06"; g.fillRect(-11, -34, 22, 34); stroke(g, YELLOW, 1.2); g.strokeRect(-11, -34, 22, 34);
      g.fillStyle = "#ff5fa2"; heartPath(g, 0, -28, 9); g.fill();
      g.strokeStyle = "rgba(255,212,0,0.5)"; g.lineWidth = 1; g.beginPath();
      for (let i = -56; i <= 56; i += 8) { g.moveTo(i, 0); g.lineTo(i, -8); } g.moveTo(-60, -6); g.lineTo(60, -6); g.stroke();
    },
    merch: function (g, B) {
      g.fillStyle = "#0b0b0c"; g.fillRect(-76, -132, 152, 132); stroke(g, YELLOW, 1.8); g.strokeRect(-76, -132, 152, 132);
      g.fillStyle = "#000"; g.fillRect(-70, -128, 140, 24); g.strokeStyle = "rgba(255,212,0,0.5)"; g.lineWidth = 1; g.strokeRect(-70, -128, 140, 24);
      for (let i = 0; i < 10; i++) {
        g.fillStyle = i % 2 ? "#000" : YELLOW;
        g.beginPath(); g.moveTo(-80 + i * 16, -102); g.lineTo(-64 + i * 16, -102); g.lineTo(-64 + i * 16, -90); g.arc(-72 + i * 16, -90, 8, 0, Math.PI); g.closePath(); g.fill();
      }
      g.strokeStyle = YELLOW; g.lineWidth = 1; g.strokeRect(-80, -102, 160, 12);
      g.fillStyle = "#030303"; g.fillRect(-66, -78, 86, 66); g.strokeStyle = YELLOW; g.lineWidth = 1.4; g.strokeRect(-66, -78, 86, 66);
      g.fillStyle = "#070707"; g.fillRect(31, -62, 28, 62); g.strokeRect(31, -62, 28, 62);
      g.fillStyle = YELLOW; g.beginPath(); g.arc(53, -30, 2, 0, TAU); g.fill();
      g.strokeStyle = "rgba(255,212,0,0.5)"; g.beginPath(); g.moveTo(-23, -76); g.lineTo(-23, -68); g.stroke();
    },
    vet: function (g, B) {
      g.strokeStyle = "#cfcfcf"; g.lineWidth = 2; g.beginPath(); g.moveTo(66, 0); g.lineTo(66, -170); g.stroke();
      g.fillStyle = YELLOW; g.beginPath(); g.arc(66, -172, 3, 0, TAU); g.fill();
      g.fillStyle = "#0d0c0b"; g.fillRect(-56, -110, 112, 110); stroke(g, YELLOW, 1.6); g.strokeRect(-56, -110, 112, 110);
      g.strokeStyle = "rgba(255,212,0,0.09)"; g.lineWidth = 1; g.beginPath();
      for (let y = -104; y < 0; y += 8) { g.moveTo(-56, y); g.lineTo(56, y); const off = ((y / 8) | 0) % 2 ? 0 : 7; for (let x = -56 + off; x < 56; x += 14) { g.moveTo(x, y); g.lineTo(x, y + 8); } }
      g.stroke();
      g.fillStyle = "#000"; g.fillRect(-50, -104, 100, 22); g.strokeStyle = "rgba(255,212,0,0.6)"; g.strokeRect(-50, -104, 100, 22);
      g.fillStyle = YELLOW; star(g, 0, -62, 11);
      g.fillStyle = "#050505"; g.fillRect(-46, -48, 18, 16); g.fillRect(28, -48, 18, 16);
      g.strokeStyle = "rgba(255,212,0,0.5)"; g.strokeRect(-46, -48, 18, 16); g.strokeRect(28, -48, 18, 16);
      g.fillStyle = "#120c06"; g.fillRect(-28, -36, 28, 36); stroke(g, YELLOW, 1.2); g.strokeRect(-28, -36, 28, 36);
      g.beginPath(); g.moveTo(-14, -36); g.lineTo(-14, 0); g.stroke();
    },
    radio: function (g, B) {
      g.strokeStyle = YELLOW; g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(-26, -50); g.lineTo(0, -255); g.lineTo(26, -50);
      const lv = 9;
      for (let i = 0; i < lv; i++) {
        const t0 = i / lv, t1 = (i + 1) / lv;
        const y0 = -50 - t0 * 205, y1 = -50 - t1 * 205;
        const x0 = 26 * (1 - t0), x1 = 26 * (1 - t1);
        g.moveTo(-x0, y0); g.lineTo(x1, y1); g.moveTo(x0, y0); g.lineTo(-x1, y1); g.moveTo(-x1, y1); g.lineTo(x1, y1);
      }
      g.stroke();
      g.fillStyle = "#0c0c0e"; g.fillRect(-48, -54, 96, 54); stroke(g, YELLOW, 1.6); g.strokeRect(-48, -54, 96, 54);
      g.fillStyle = "#000"; g.fillRect(-42, -30, 52, 24); g.strokeStyle = "rgba(255,212,0,0.5)"; g.lineWidth = 1; g.strokeRect(-42, -30, 52, 24);
      g.fillStyle = "#070707"; g.fillRect(18, -32, 20, 32); g.strokeStyle = YELLOW; g.strokeRect(18, -32, 20, 32);
    }
  };

  function buildWorld() {
    L = computeLayout();
    buildings.length = 0;
    for (let i = 0; i < L.defs.length; i++) {
      const d = L.defs[i], id = d[0], B = BSPEC[id];
      const by = d[2] === 0 ? L.by0 : d[2] === 1 ? L.by1 : d[2] === 2 ? (L.plaza.y + 6) : Math.round(L.by0 + Math.max(70, (L.plaza.y - L.by0) * 0.62));
      const kk = (id === "diner" || id === "signal") ? L.k * (isMobile ? 0.72 : 0.78) : (id === "crypt" ? L.k * (isMobile ? 0.86 : 0.92) : L.k);
      const b = {
        id: id, spec: B, x: w * d[1], by: by, k: kk, row: d[2], body: bakeBuilding(id), inside: 0, t: rand(0, 10),
        windows: [], flash: 0, pop: 0
      };
      b.doorX = b.x + B.door * L.k; b.doorY = by + 5;
      b.x0 = b.x - (B.w / 2) * L.k; b.x1 = b.x + (B.w / 2) * L.k; b.y0 = by - B.h * L.k;
      makeWindows(b);
      buildings.push(b);
    }
    /* places (clickable) */
    places = [];
    const ac = byId("artcade");
    if (ac) {
      const ids = [["art", "ART · GLITCH ART", "/glitch-art"], ["cade", "CADE · ARCADE", "/arcade"], ["skullz", "SKULLZ", "/skullz"]];
      for (let i = 0; i < 3; i++) {
        const cx = ac.x + (-68 + i * 68) * ac.k;
        places.push({ id: ids[i][0], label: ids[i][1], href: SITE + ids[i][2], x: cx - 28 * ac.k, y: ac.by - 100 * ac.k, w: 56 * ac.k, h: 100 * ac.k, b: ac, cab: i });
      }
    }
    const me = byId("merch");
    if (me) places.push({ id: "merch", label: "MERCH · SHOP", href: SITE + "/shop", x: me.x0, y: me.by - 160 * me.k, w: me.x1 - me.x0, h: 160 * me.k, b: me });
    const ra = byId("radio");
    if (ra) places.push({ id: "radio", label: "TOASTER RADIO · MUSIC", href: SITE + "/music", x: ra.x - 50 * ra.k, y: ra.by - 265 * ra.k, w: 100 * ra.k, h: 265 * ra.k, b: ra });
    [["crypt", "THE CRYPT", "/arcade"], ["diner", "TOASTY DINER", "/arcade"], ["signal", "NO SIGNAL", "/skullz"]].forEach(function (row) {
      const b = byId(row[0]); if (!b) return;
      places.push({ id: b.id, label: row[1], href: SITE + row[2], x: b.x0, y: b.by - b.spec.top * b.k, w: b.x1 - b.x0, h: b.spec.top * b.k, b: b });
    });
    /* arcade player spots, merch queue */
    bakeBackdrops();
    initSkyBits();
    bgDirty = true;
  }
  function byId(id) { for (let i = 0; i < buildings.length; i++) if (buildings[i].id === id) return buildings[i]; return null; }
  function makeWindows(b) {
    const W2 = [];
    const add = function (x, y, ww, hh) { W2.push({ x: x, y: y, w: ww, h: hh, lit: Math.random() < 0.6, next: rand(0.5, 8), warm: Math.random() < 0.5 }); };
    if (b.id === "hq") { for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) add(-62 + c * 34, -96 + r * 24, 18, 13); }
    else if (b.id === "home") { for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { if (r === 1 && c === 1) continue; add(-46 + c * 34, -80 + r * 34, 22, 18); } }
    else if (b.id === "vet") { add(-46, -48, 18, 16); add(28, -48, 18, 16); }
    else if (b.id === "merch") { add(31, -62, 28, 62); }
    else if (b.id === "radio") { add(18, -32, 20, 32); }
    else if (b.id === "crypt") { add(-28, -64, 16, 20); add(12, -64, 16, 20); }
    else if (b.id === "diner") { add(-48, -58, 36, 28); add(10, -58, 28, 28); }
    else if (b.id === "signal") { add(-36, -62, 30, 28); add(8, -62, 26, 28); }
    b.windows = W2;
  }

  /* ---------- backdrops: stars, skyline layers, ground ---------- */
  let skywayCanvas = null;
  let starCanvas = null, farCanvas = null, midCanvas = null, groundCanvas = null, scanCanvas = null;
  let antennas = [];
  const PARALLAX_PAD = 80;
  function bakeBackdrops() {
    const hz = L.hz;
    starCanvas = bake(w, hz, function (g) {
      const n = Math.round(w * hz / 2600);
      for (let i = 0; i < n; i++) {
        const a = Math.random();
        g.fillStyle = a < 0.15 ? "rgba(255,212,0," + rand(0.4, 0.9) + ")" : "rgba(255,250,230," + rand(0.15, 0.7) + ")";
        const s = Math.random() < 0.08 ? 1.6 : 0.9;
        g.fillRect(Math.random() * w, Math.random() * hz * 0.95, s, s);
      }
    }, Math.min(dpr, 1.5));
    antennas = [];
    function skyline(layer) {
      const cw = w + PARALLAX_PAD * 2;
      const maxH = layer === 0 ? (isMobile ? 120 : 210) : (isMobile ? 80 : 150);
      return bake(cw, maxH + 30, function (g, ww, hh) {
        let x = -10;
        const base = hh;
        while (x < cw) {
          const bw = layer === 0 ? rand(18, 46) : rand(26, 64);
          const bh = rand(maxH * 0.25, maxH) * (Math.random() < 0.15 ? 1 : 0.75);
          g.fillStyle = layer === 0 ? "#0c0b10" : "#050507";
          g.fillRect(x, base - bh, bw, bh);
          g.strokeStyle = layer === 0 ? "rgba(255,212,0,0.07)" : "rgba(255,212,0,0.16)";
          g.lineWidth = 1; g.strokeRect(x + 0.5, base - bh + 0.5, bw - 1, bh);
          if (Math.random() < 0.3) {
            const ah = rand(8, 26);
            g.strokeStyle = layer === 0 ? "rgba(255,212,0,0.15)" : "rgba(255,212,0,0.35)";
            g.beginPath(); g.moveTo(x + bw / 2, base - bh); g.lineTo(x + bw / 2, base - bh - ah); g.stroke();
            antennas.push({ layer: layer, x: x + bw / 2, y: base - bh - ah, hh: hh, ph: rand(0, TAU), sp: rand(1.2, 2.4) });
          }
          const ws = layer === 0 ? 2 : 3, gap = layer === 0 ? 5 : 7;
          for (let wy = base - bh + 6; wy < base - 4; wy += gap) {
            for (let wx = x + 4; wx < x + bw - 4; wx += gap) {
              if (Math.random() < (layer === 0 ? 0.22 : 0.18)) {
                g.fillStyle = Math.random() < 0.7 ? "rgba(255,212,0," + rand(0.25, 0.8) + ")" : "rgba(255,240,210," + rand(0.2, 0.6) + ")";
                g.fillRect(wx, wy, ws, ws);
              }
            }
          }
          if (layer === 1 && Math.random() < 0.12) {
            g.fillStyle = YELLOW; g.globalAlpha = 0.6; g.fillRect(x + 3, base - bh - 3, bw - 6, 2); g.globalAlpha = 1;
          }
          x += bw + (layer === 0 ? rand(0, 6) : rand(2, 14));
        }
      }, Math.min(dpr, 1.5));
    }
    farCanvas = skyline(0);
    midCanvas = skyline(1);
    groundCanvas = bake(w, h - hz, function (g, ww, hh) {
      g.fillStyle = "#050400"; g.fillRect(0, 0, ww, hh);
      const gr = g.createLinearGradient(0, 0, 0, hh);
      gr.addColorStop(0, "rgba(255,212,0,0.07)"); gr.addColorStop(0.3, "rgba(255,212,0,0.02)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(0, 0, ww, hh);
      g.strokeStyle = "rgba(255,212,0,0.13)"; g.lineWidth = 0.8;
      const vpx = ww / 2, vpy = -30, cols = isMobile ? 12 : 26;
      for (let i = -cols; i <= cols; i++) { g.beginPath(); g.moveTo(vpx + i * (ww / cols) * 1.4, hh); g.lineTo(vpx, vpy); g.stroke(); }
      for (let k = 1; k <= 18; k++) { const t = k / 18, y = Math.pow(t, 1.6) * hh; g.globalAlpha = 0.25 + t * 0.6; g.beginPath(); g.moveTo(0, y); g.lineTo(ww, y); g.stroke(); }
      g.globalAlpha = 1;
      /* sidewalk strip along building rows */
      const sw = function (y) { g.fillStyle = "rgba(255,212,0,0.05)"; g.fillRect(0, y - hz - 2, ww, 10); g.fillStyle = "rgba(255,212,0,0.25)"; g.fillRect(0, y - hz + 8, ww, 1); };
      sw(L.by0); if (L.by1 !== L.by0) sw(L.by1);
      /* plaza */
      g.save(); g.translate(L.plaza.x, L.plaza.y - hz); g.scale(1, 0.3);
      const pr = isMobile ? 90 : 170;
      g.strokeStyle = "rgba(255,212,0,0.5)"; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, pr, 0, TAU); g.stroke();
      g.strokeStyle = "rgba(255,212,0,0.22)"; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, pr * 0.72, 0, TAU); g.stroke();
      g.beginPath(); g.arc(0, 0, pr * 0.2, 0, TAU); g.fillStyle = "rgba(255,212,0,0.1)"; g.fill(); g.stroke();
      g.restore();
      /* v4 road network, dirt lots, ramps, crosswalk, charge pad */
      drawRoadsGround(g, ww, hh, hz);
    }, Math.min(dpr, 1.5));
    L.chargeX = w * 0.18;
    skywayCanvas = bakeSkyway();
    scanCanvas = bake(w, h, function (g, ww, hh) {
      g.fillStyle = "rgba(0,0,0,0.16)";
      for (let y = 0; y < hh; y += 3) g.fillRect(0, y, ww, 1);
      const v = g.createRadialGradient(ww / 2, hh / 2, Math.min(ww, hh) * 0.35, ww / 2, hh / 2, Math.max(ww, hh) * 0.75);
      v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.55)");
      g.fillStyle = v; g.fillRect(0, 0, ww, hh);
    }, 1);
  }
  function initSkyBits() {
    clouds.length = 0;
    const n = isMobile ? 4 : 7;
    for (let i = 0; i < n; i++) clouds.push({ x: rand(-200, w), y: rand(L.hz * 0.12, L.hz * 0.75), sc: rand(0.8, 1.9), sp: rand(4, 14), img: pick(S.cloud) });
    stars2.length = 0;
    for (let i = 0; i < (isMobile ? 24 : 50); i++) stars2.push({ x: rand(0, w), y: rand(0, L.hz * 0.9), ph: rand(0, TAU), sp: rand(1, 4), s: rand(1, 2.2) });
  }

  /* ---------- audio-driven levels ---------- */
  let lvl = 0, bass = 0, beat = 0, bins = null; /* filled by audio part */
  let party = 0; /* 0..1 block party intensity */

  /* ---------- sky ---------- */
  const shooting = [];
  let bgCanvas = null, bgCtx = null, bgAge = 99, bgPar = 0, bgDirty = true;
  function skylineOffsets(px) { return { fx: -PARALLAX_PAD + px * 18, mx: -PARALLAX_PAD + px * 40 }; }
  function paintBackdrop() {
    const cw = Math.floor(w * dpr), ch = Math.floor(h * dpr);
    if (!bgCanvas || bgCanvas.width !== cw || bgCanvas.height !== ch) { bgCanvas = document.createElement("canvas"); bgCanvas.width = cw; bgCanvas.height = ch; bgCtx = bgCanvas.getContext("2d", { alpha: false }); }
    const g = bgCtx, sk = skyNow, hz = L.hz;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const gr = g.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, rgba(sk.top, 1)); gr.addColorStop(1, rgba(sk.bot, 1));
    g.fillStyle = gr; g.fillRect(0, 0, w, hz + 2);
    const hr = sk.hour;
    if (hr > 6 && hr < 19.5) {
      const p = (hr - 6) / 13.5;
      const sx = w * (0.1 + 0.8 * p), sy = hz * (0.9 - Math.sin(p * Math.PI) * 0.75);
      const sunR = isMobile ? 20 : 32;
      const halo = g.createRadialGradient(sx, sy, sunR * 0.15, sx, sy, sunR * 2.6);
      halo.addColorStop(0, "rgba(255,212,0,0.62)");
      halo.addColorStop(0.32, "rgba(255,60,30,0.26)");
      halo.addColorStop(0.68, "rgba(0,240,255,0.08)");
      halo.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = halo; g.fillRect(sx - sunR * 2.6, sy - sunR * 2.6, sunR * 5.2, sunR * 5.2);
      g.save(); g.beginPath(); g.rect(0, 0, w, hz); g.clip();
      const sg = g.createLinearGradient(0, sy - sunR, 0, sy + sunR * 0.2);
      sg.addColorStop(0, "#FFE84D"); sg.addColorStop(0.6, "#FFD400"); sg.addColorStop(1, "#FF3E24");
      g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, sunR, 0, TAU); g.fill();
      g.globalCompositeOperation = "screen";
      g.fillStyle = "rgba(255,30,60,0.32)"; g.beginPath(); g.arc(sx - 2.5, sy, sunR * 0.98, 0, TAU); g.fill();
      g.fillStyle = "rgba(0,240,255,0.26)"; g.beginPath(); g.arc(sx + 2.5, sy, sunR * 0.98, 0, TAU); g.fill();
      g.globalCompositeOperation = "source-over";
      g.fillStyle = "rgba(8,6,14,0.58)";
      const step = Math.max(3, sunR / 15);
      for (let ly = sy - sunR; ly < hz; ly += step) g.fillRect(sx - sunR - 4, ly, sunR * 2 + 8, 1.3);
      g.restore();
    } else {
      const hh = hr < 12 ? hr + 24 : hr;
      const p = clamp((hh - 19.5) / 10.5, 0, 1);
      const mx = w * (0.85 - 0.7 * p), my = hz * (0.75 - Math.sin(p * Math.PI) * 0.55);
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = 0.28; g.drawImage(S.white, mx - 51, my - 51, 102, 102);
      g.globalAlpha = 0.22; g.fillStyle = "rgba(0,240,255,0.5)"; g.beginPath(); g.arc(mx, my, 22, 0, TAU); g.fill();
      g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
      g.fillStyle = "#F5EDCF"; g.beginPath(); g.arc(mx, my, 13, 0, TAU); g.fill();
      g.fillStyle = rgba(sk.top, 1); g.beginPath(); g.arc(mx + 6, my - 3, 11, 0, TAU); g.fill();
    }
    if (sk.stars > 0.02) { g.globalAlpha = sk.stars; g.drawImage(starCanvas, 0, 0, w, hz); g.globalAlpha = 1; }
    const o = skylineOffsets(parX);
    g.drawImage(farCanvas, o.fx, hz - farCanvas.ch, farCanvas.cw, farCanvas.ch);
    g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.18 + sk.lights * 0.25;
    g.drawImage(S.glow, -w * 0.2, hz - 90, w * 1.4, 180);
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    g.drawImage(midCanvas, o.mx, hz - midCanvas.ch, midCanvas.cw, midCanvas.ch);
    g.drawImage(groundCanvas, 0, hz, w, h - hz);
    if (skywayCanvas) g.drawImage(skywayCanvas, 0, L.skyY - 14, skywayCanvas.cw, skywayCanvas.ch);
    g.drawImage(scanCanvas, 0, 0, w, h);
    bgAge = 0; bgPar = parX; bgDirty = false;
  }
  function drawSky(t, dt) {
    const sk = skyNow, hz = L.hz;
    bgAge += dt;
    if (bgDirty || bgAge > (camMode ? 8 : 3) || (!camMode && Math.abs(parX - bgPar) > 0.035)) paintBackdrop();
    if (camMode) ctx.drawImage(bgCanvas, 0, 0, w, h);
    else { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bgCanvas, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
    if (sk.stars > 0.02) {
      for (let i = 0; i < stars2.length; i++) {
        const s = stars2[i]; const a = 0.5 + 0.5 * Math.sin(t * s.sp + s.ph);
        ctx.globalAlpha = sk.stars * a; ctx.fillStyle = s.cyan ? "#00F0FF" : (i % 5 ? "#FFF6D8" : YELLOW); ctx.fillRect(s.x, s.y, s.s, s.s);
      }
      ctx.globalAlpha = 1;
    }
    if (!reduced && sk.stars > 0.3 && Math.random() < dt * 0.09) spawnShootingStar();
    for (let i = shooting.length - 1; i >= 0; i--) {
      const s = shooting[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life <= 0) { shooting.splice(i, 1); continue; }
      const a = Math.min(1, s.life * 2);
      const gr = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.12, s.y - s.vy * 0.12);
      gr.addColorStop(0, "rgba(255,246,200," + a + ")"); gr.addColorStop(1, "rgba(255,212,0,0)");
      ctx.strokeStyle = gr; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.12, s.y - s.vy * 0.12); ctx.stroke();
    }
    ctx.globalAlpha = Math.min(1, 0.5 + (1 - sk.stars) * 0.9);
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i]; c.x += c.sp * dt * (weather.kind === "rain" ? 2.2 : 1);
      if (c.x > w + 40) { c.x = -c.img.cw * c.sc - 40; c.y = rand(hz * 0.1, hz * 0.6); }
      ctx.drawImage(c.img, c.x, c.y, c.img.cw * c.sc, c.img.ch * c.sc);
    }
    ctx.globalAlpha = 1;
    const o = skylineOffsets(bgPar);
    for (let i = 0; i < antennas.length; i++) {
      const a = antennas[i];
      if (Math.sin(t * a.sp + a.ph) <= 0.75) continue;
      const ox = a.layer === 0 ? o.fx : o.mx, cvs = a.layer === 0 ? farCanvas : midCanvas;
      const ax = ox + a.x, ay = hz - cvs.ch + a.y;
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = a.layer ? 0.9 : 0.5; ctx.drawImage(S.glow, ax - 7, ay - 7, 14, 14); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      ctx.fillStyle = "#FFF3B0"; ctx.fillRect(ax - 0.8, ay - 0.8, 1.6, 1.6);
    }
    if (lvl > 0.05) {
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = Math.min(0.5, lvl * 0.4);
      ctx.drawImage(S.glow, w * 0.1, hz - 50, w * 0.8, 100);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = 0.3 + (weather.kind === "rain" ? 0.3 : 0);
    const fo = (t * 10) % (w + 400);
    ctx.drawImage(S.cloud[0], fo - 400, hz - 40, 600, 70);
    ctx.globalAlpha = 1;
  }
  function spawnShootingStar() {
    const dir = chance(0.5) ? 1 : -1;
    shooting.push({ x: rand(w * 0.1, w * 0.9), y: rand(10, L.hz * 0.4), vx: dir * rand(380, 620), vy: rand(120, 220), life: rand(0.5, 0.9) });
  }

  /* ---------- logo sign (official PNG) ---------- */
  let logoGlitch = 0, holo = 0;
  function logoRect() {
    const img = logoImg();
    const ratio = img && img.naturalWidth ? img.naturalHeight / img.naturalWidth : (img && img.width ? img.height / img.width : 0.356);
    const lw = camMode ? 340 : isMobile ? Math.min(w * 0.74, 320) : Math.min(520, w * 0.36);
    const lh = lw * (ratio || 0.356);
    const lx = (w - lw) / 2, ly = isMobile ? 70 : 62;
    return { x: lx, y: ly, w: lw, h: lh };
  }
  function drawLogoAt(x, y, lw, lh, glitch, alpha) {
    const img = logoImg();
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    ctx.globalAlpha = alpha;
    if (glitch > 0.01) {
      const slices = 7;
      for (let i = 0; i < slices; i++) {
        const sy = (ih / slices) * i, sh = ih / slices;
        const off = (Math.random() < glitch ? rand(-1, 1) * 22 * glitch : 0);
        ctx.drawImage(img, 0, sy, iw, sh, x + off, y + (lh / slices) * i, lw, lh / slices);
      }
      if (Math.random() < glitch) {
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = alpha * 0.35;
        ctx.drawImage(img, x + 4, y, lw, lh);
        ctx.globalCompositeOperation = "source-over";
      }
    } else {
      ctx.drawImage(img, x, y, lw, lh);
    }
    ctx.globalAlpha = 1;
  }
  function drawLogoSign(t) {
    if (!logoReady) return;
    const r = logoRect();
    const bob = Math.sin(t * 0.9) * 3;
    ctx.strokeStyle = "rgba(255,212,0,0.3)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(r.x + r.w * 0.14, 0); ctx.lineTo(r.x + r.w * 0.14, r.y + bob + 6); ctx.moveTo(r.x + r.w * 0.86, 0); ctx.lineTo(r.x + r.w * 0.86, r.y + bob + 6); ctx.stroke();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.28 + 0.14 * Math.sin(t * 2) + logoPulse * 0.4 + lvl * 0.35;
    ctx.drawImage(S.glow, r.x - r.w * 0.15, r.y - r.h * 0.4 + bob, r.w * 1.3, r.h * 1.8);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    if (Math.random() < 0.004) logoGlitch = Math.max(logoGlitch, 0.6);
    const flick = holo > 0 && Math.random() < 0.12 ? 0.35 : 1;
    drawLogoAt(r.x, r.y + bob, r.w, r.h, logoGlitch, flick);
  }
  function drawHologram(t) {
    if (holo <= 0 || !logoReady) return;
    const a = Math.min(1, holo) * (0.55 + 0.25 * Math.sin(t * 30) * (Math.random() < 0.3 ? 1 : 0.2));
    const px = L.plaza.x, py = L.plaza.y;
    const hw = isMobile ? Math.min(w * 0.7, 280) : Math.min(420, w * 0.3);
    const img = logoImg(), ratio = (img.naturalHeight || img.height) / (img.naturalWidth || img.width) || 0.356;
    const hh = hw * ratio;
    const top = py - hh - (isMobile ? 40 : 70);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = a * 0.6;
    ctx.drawImage(S.beam, px - hw / 2, top + hh * 0.5, hw, py - top - hh * 0.5);
    ctx.globalAlpha = a * 0.8;
    drawLogoAt(px - hw / 2, top + Math.sin(t * 3) * 3, hw, hh, 0.25 + Math.random() * 0.3, a * 0.85);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    for (let y = top; y < top + hh; y += 3) ctx.fillRect(px - hw / 2, y, hw, 1);
    ctx.globalAlpha = 1;
    ctx.fillStyle = YELLOW; ctx.beginPath(); ctx.ellipse(px, py, 16, 5, 0, 0, TAU); ctx.fill();
  }

  /* ---------- buildings ---------- */
  function signFlicker(b, t) {
    if (reduced) return 1;
    if (b.dropout > 0) { b.dropout -= 1 / 60; return 0.18; }
    if (Math.random() < 0.003) b.dropout = rand(0.05, 0.35);
    return 0.82 + 0.18 * Math.sin(t * 40 + b.t) * (Math.random() < 0.5 ? 1 : 0.3);
  }
  function drawSign(img, x, y, a, glitch) {
    ctx.globalAlpha = a;
    const dx = glitch ? rand(-6, 6) : 0;
    ctx.drawImage(img, x - img.cw / 2 + dx, y - img.ch / 2, img.cw, img.ch);
    if (glitch && Math.random() < 0.5) {
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = a * 0.5;
      ctx.drawImage(img, x - img.cw / 2 - dx * 1.5, y - img.ch / 2 + 1, img.cw, img.ch);
      ctx.globalCompositeOperation = "source-over";
    }
    ctx.globalAlpha = 1;
  }
  function drawBuilding(b, t, dt) {
    const k = b.k, B = b.spec;
    ctx.drawImage(b.body, b.x - (b.body.cw / 2) * k, b.by + 4 * k - b.body.ch * k, b.body.cw * k, b.body.ch * k);
    ctx.save();
    ctx.translate(b.x, b.by); ctx.scale(k, k);
    const glitchy = storm > 0 && Math.random() < 0.25;
    const sa = signFlicker(b, t);
    b.flash = Math.max(0, b.flash - dt * 3);
    /* windows */
    const pLit = clamp(0.2 + skyNow.lights * 0.55 + b.inside * 0.06, 0, 0.95);
    for (let i = 0; i < b.windows.length; i++) {
      const wd = b.windows[i];
      wd.next -= dt;
      if (wd.next <= 0) { wd.lit = Math.random() < pLit; wd.next = rand(1.5, 9); wd.flick = (!reduced && Math.random() < 0.12) ? rand(0.3, 1.2) : 0; }
      let on = wd.lit || b.flash > 0.3;
      if (!reduced && wd.flick > 0) { wd.flick -= dt; on = on && Math.random() < 0.55; }
      if (!on) continue;
      ctx.fillStyle = wd.col || (wd.warm ? "rgba(255,190,90,0.82)" : "rgba(255,212,0,0.78)");
      ctx.fillRect(wd.x + 1, wd.y + 1, wd.w - 2, wd.h - 2);
      ctx.fillStyle = "rgba(255,255,230,0.32)";
      ctx.fillRect(wd.x + 2, wd.y + 2, Math.max(1, wd.w - 5), Math.max(1, (wd.h - 5) * 0.35));
      if ((skyNow.lights > 0.5 || b.flash > 0.3) && quality < 2) {
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.42;
        const gImg = (wd.glow && S[wd.glow]) || (wd.warm ? S.warm : S.glow);
        ctx.drawImage(gImg, wd.x - wd.w, wd.y - wd.h, wd.w * 3, wd.h * 3);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      }
    }
    const fn = BDYN[b.id];
    if (fn) fn(b, t, dt, sa, glitchy);
    ctx.restore();
  }
  function toWorld(b, ux, uy) { return { x: b.x + ux * b.k, y: b.by + uy * b.k }; }
  const BDYN = {
    hq: function (b, t, dt, sa, gl) {
      drawSign(S.neon.hq, 0, -120, sa, gl);
      const heat = 0.35 + 0.25 * Math.sin(t * 3) + b.pop * 0.5;
      ctx.fillStyle = "rgba(255,120,20," + heat + ")"; ctx.fillRect(-51, -146, 34, 5); ctx.fillRect(17, -146, 34, 5);
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = heat * 0.6;
      ctx.drawImage(S.warm, -60, -170, 50, 40); ctx.drawImage(S.warm, 8, -170, 50, 40);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      /* popping toast */
      if (b.pop > 0) {
        b.pop -= dt * 0.8;
        const p = 1 - b.pop; const yy = -146 - Math.sin(clamp(p, 0, 1) * Math.PI) * 70;
        ctx.drawImage(S.cit_toast, -34 - 22, yy - 26, 44, 44);
        ctx.drawImage(S.cit_golden, 34 - 22, yy - 20 + Math.sin(p * 9) * 3, 44, 44);
      }
      const lev = b.pop > 0 ? -58 : -96;
      ctx.fillStyle = "#333"; ctx.fillRect(84, lev, 16, 7); ctx.strokeStyle = YELLOW; ctx.lineWidth = 1; ctx.strokeRect(84, lev, 16, 7);
      /* dial */
      ctx.strokeStyle = YELLOW; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(60, -30); ctx.lineTo(60 + Math.cos(t * 0.7) * 6, -30 + Math.sin(t * 0.7) * 6); ctx.stroke();
      b.smokeT = (b.smokeT || 0) - dt;
      if (b.smokeT <= 0) { b.smokeT = reduced ? 0.8 : (b.pop > 0 ? 0.08 : 0.22); const p = toWorld(b, -53, -188); emitSmoke(p.x, p.y, b.k, b.pop > 0); }
      ctx.globalAlpha = reduced ? 1 : 0.55 + 0.45 * Math.sin(t * 2);
      ctx.drawImage(S.neon.open, -S.neon.open.cw / 2, -46 - S.neon.open.ch / 2, S.neon.open.cw, S.neon.open.ch);
      ctx.globalAlpha = 1;
    },
    artcade: function (b, t, dt, sa, gl) {
      drawSign(S.neon.artcade, 0, -150, sa, gl);
      const n = 26, step = Math.floor(t * 9);
      for (let i = 0; i < n; i++) {
        const on = reduced ? (i % 3 === 0) : ((i + step) % 3 === 0);
        const px = i < 13 ? -108 + i * 18 : -108 + (i - 13) * 18;
        const py = i < 13 ? -170 : -130;
        ctx.fillStyle = on ? "#FFF6C2" : "rgba(255,212,0,0.25)"; ctx.fillRect(px, py, 3, 3);
      }
      for (let i = 0; i < 3; i++) {
        const x = -68 + i * 68, sx = x - 17, sy = -75, sw = 34, sh = 28;
        ctx.save(); ctx.beginPath(); ctx.rect(sx, sy, sw, sh); ctx.clip();
        ctx.fillStyle = "#020202"; ctx.fillRect(sx, sy, sw, sh);
        if (i === 0) {
          const cols = [YELLOW, "#ff3bd4", "#29e7ff", "#fff"];
          for (let r = 0; r < 9; r++) {
            const yy = sy + ((r * 3.3 + t * 18) % sh);
            ctx.fillStyle = cols[(r + ((t * 7) | 0)) % 4]; ctx.globalAlpha = 0.85;
            ctx.fillRect(sx + Math.sin(t * 13 + r * 1.7) * 10 + 8, yy, 6 + ((Math.sin(t * 5 + r) + 1) * 9), 2);
          }
          ctx.globalAlpha = 1;
        } else if (i === 1) {
          const bx = sx + 3 + Math.abs(((t * 22) % 56) - 28), byy = sy + 3 + Math.abs(((t * 17) % 44) - 22);
          ctx.fillStyle = YELLOW; ctx.fillRect(bx, byy, 2.5, 2.5);
          ctx.fillRect(sx + 1, clamp(byy - 4, sy, sy + sh - 9), 2, 9); ctx.fillRect(sx + sw - 3, clamp(byy - 5 + Math.sin(t * 3) * 3, sy, sy + sh - 9), 2, 9);
          ctx.fillStyle = "rgba(255,212,0,0.35)"; for (let yy = sy; yy < sy + sh; yy += 4) ctx.fillRect(sx + sw / 2, yy, 1, 2);
        } else {
          const blink = Math.sin(t * 4) > 0.9;
          ctx.drawImage(S.cit_skull, sx + 4, sy - 1 + Math.sin(t * 2) * 1.5, 28, 28);
          if (blink) { ctx.fillStyle = YELLOW; ctx.fillRect(sx + 9, sy + 11, 18, 3); }
          ctx.fillStyle = "rgba(255,212,0,0.6)";
          for (let d = 0; d < 5; d++) ctx.fillRect(sx + ((d * 7 + 3) % sw), sy + ((t * 30 + d * 9) % sh), 1.5, 3);
        }
        ctx.restore();
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 9 + i);
        ctx.drawImage(S.glow, x - 34, -90, 68, 60);
        ctx.globalAlpha = 0.22; ctx.drawImage(S.glow, x - 40, -14, 80, 24);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
        if (hoverPlace && hoverPlace.b === b && hoverPlace.cab === i) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.strokeRect(x - 25, -97, 50, 97); }
      }
    },
    home: function (b, t, dt, sa, gl) {
      drawSign(S.neon.home, 0, -98, sa * 0.9, gl);
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.4 + 0.3 * Math.sin(t * 2.4);
      ctx.drawImage(S.pink, -16, -36, 32, 26);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      if (skyNow.lights > 0.4) { ctx.fillStyle = "rgba(255,190,90,0.7)"; ctx.beginPath(); ctx.arc(0, -114, 6.5, 0, TAU); ctx.fill(); }
      b.smokeT = (b.smokeT || 0) - dt;
      if (b.smokeT <= 0) { b.smokeT = reduced ? 1.4 : 0.5; const p = toWorld(b, 35, -142); emitSmoke(p.x, p.y, b.k * 0.7, false); }
    },
    merch: function (b, t, dt, sa, gl) {
      drawSign(S.neon.merch, 0, -116, sa, gl);
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5; ctx.drawImage(S.glow, -60, -80, 74, 70); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      const c = Math.cos(t * 1.8);
      ctx.save(); ctx.translate(-23, -44); ctx.scale(Math.abs(c) < 0.06 ? 0.06 : c, 1);
      ctx.drawImage(S.shirt, -24, -24, 48, 48);
      ctx.restore();
      if (reduced || Math.sin(t * 3) > -0.2) ctx.drawImage(S.neon.newdrop, -23 - S.neon.newdrop.cw / 2, -72 - S.neon.newdrop.ch / 2, S.neon.newdrop.cw, S.neon.newdrop.ch);
      ctx.globalAlpha = reduced ? 1 : 0.6 + 0.4 * Math.sin(t * 2.2);
      ctx.drawImage(S.neon.open, 45 - S.neon.open.cw / 2, -74 - S.neon.open.ch / 2, S.neon.open.cw, S.neon.open.ch);
      ctx.globalAlpha = 1;
      if (hoverPlace && hoverPlace.b === b) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.strokeRect(-78, -134, 156, 134); }
    },
    vet: function (b, t, dt, sa, gl) {
      drawSign(S.neon.vet, 0, -93, sa, gl);
      const fx = 66, fy = -168, fw = 46, fh = 28, segs = 10;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) { const u = i / segs; ctx.lineTo(fx + u * fw, fy + Math.sin(t * 5 - u * 5) * 3.5 * u); }
      for (let i = segs; i >= 0; i--) { const u = i / segs; ctx.lineTo(fx + u * fw, fy + fh + Math.sin(t * 5 - u * 5) * 3.5 * u); }
      ctx.closePath(); ctx.fillStyle = "#0a0a0a"; ctx.fill(); ctx.strokeStyle = YELLOW; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = YELLOW; star(ctx, fx + fw * 0.45, fy + fh / 2 + Math.sin(t * 5 - 2.2) * 1.6, 7);
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.3 + 0.2 * Math.sin(t * 1.5);
      ctx.drawImage(S.glow, -30, -92, 60, 60);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    },
    radio: function (b, t, dt, sa, gl) {
      drawSign(S.neon.radio, 0, -66, sa, gl);
      const on = radioOn;
      ctx.globalAlpha = on ? 0.75 + 0.25 * Math.sin(t * 6) : 0.18;
      ctx.drawImage(S.neon.onair, 28 - S.neon.onair.cw / 2, -42 - S.neon.onair.ch / 2, S.neon.onair.cw, S.neon.onair.ch);
      ctx.globalAlpha = 1;
      for (let i = 0; i < 8; i++) {
        let v;
        if (bins && on) v = bins[2 + i * 3] / 255;
        else if (party > 0) v = Math.abs(Math.sin(t * 8 + i * 0.9)) * party;
        else v = 0.15 + 0.15 * Math.abs(Math.sin(t * 1.3 + i));
        const bh = 2 + v * 20;
        ctx.fillStyle = i > 5 ? "#fff" : YELLOW; ctx.fillRect(-40 + i * 6.2, -8 - bh, 4.2, bh);
      }
      const e = on ? lvl : (party > 0 ? 0.5 + 0.5 * Math.abs(Math.sin(t * 8)) : 0.25 + 0.15 * Math.sin(t * 2));
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5 + e * 0.5;
      const gs = 26 + e * 70;
      ctx.drawImage(S.glow, -gs / 2, -257 - gs / 2, gs, gs);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      ctx.fillStyle = Math.sin(t * 3) > 0 || on ? "#FFF6C2" : YELLOW; ctx.beginPath(); ctx.arc(0, -257, 3.4, 0, TAU); ctx.fill();
      if (!reduced) {
        ctx.strokeStyle = "rgba(184,255,58," + (0.25 + e * 0.6) + ")"; ctx.lineWidth = 1.2;
        for (let r = 0; r < 3; r++) {
          const rr = ((t * (on ? 60 : 26) + r * 30) % 90) + 8;
          ctx.globalAlpha = 1 - rr / 98; ctx.beginPath(); ctx.arc(0, -257, rr * (1 + e * 0.6), 0, TAU); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (hoverPlace && hoverPlace.b === b) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.strokeRect(-50, -262, 100, 262); }
    }
  };

  function emitSmoke(x, y, k, heavy) {
    if (smoke.length > (lite ? 40 : 80)) return;
    smoke.push({ x: x + rand(-2, 2), y: y, vx: rand(4, 14) * (weather.kind === "rain" ? 2 : 1), vy: -rand(14, 26), s: (heavy ? 0.8 : 0.5) * k, life: rand(2.6, 4.2), max: 4.2, gold: heavy });
  }
  function updateDrawSmoke(dt) {
    for (let i = smoke.length - 1; i >= 0; i--) {
      const p = smoke[i]; p.life -= dt; if (p.life <= 0) { smoke.splice(i, 1); continue; }
      if (p.vx == null) p.vx = 0; if (p.s == null) p.s = (p.r || 6) / 48;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy *= 0.995; p.s += dt * 0.55;
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1) * (p.a != null ? p.a : 0.85);
      const sz = 48 * p.s;
      if (p.col) { ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, sz * 0.22), 0, TAU); ctx.fill(); }
      else ctx.drawImage(p.gold ? S.warm : S.puff, p.x - sz / 2, p.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- lines ---------- */
  const LINES = {
    toast: ["Stay toasty!", "Golden brown, baby", "Butter side up!", "Four handles, one toaster", "Pop it up!", "Hooah!", "Army strong, toast stronger", "Crumbs > problems", "Therapy is toast", "Keep moving, keep breathing", "Toaster Radio slaps", "Saw it on Twitter", "Cybertruck gang", "Glitch it up!", "Lightly toasted, heavily blessed", "Dad of 4 energy", "Proudly Veteran-Owned", "Warm & crispy", "Fresh outta the slot", "Rise and grind", "Little headlights!", "Who's got jam?", "Mr. Toasty said hi", "Crispy edges only"],
    skull: ["Rattle rattle", "Bone appétit", "Skullz on the wall", "No body to love", "Spooky but sweet", "Grave vibes only", "Got a bone to pick", "Dead serious", "Block party later?", "Zero Skulls given", "Glitch me, baby"],
    rain: ["Soggy toast!", "I'm bread, not a boat", "Get inside!", "Crumbs everywhere"],
    snow: ["CRUMB SNOW!", "It's snowing breakfast", "Catch it!"],
    radio: ["This my jam!", "Turn it UP", "Toaster Radio!!", "Dance break!"],
    queue: ["Is this the line?", "New drop!", "I need that tee", "Hurry up, rye"],
    merchOut: ["New drip!", "Fresh tee!", "Look at this fit"],
    arcade: ["High score!", "One more game", "Boss Rush time", "Insert crumb"],
    fight: ["MY CRUMB!", "Back off, rye!", "I saw it first!", "Crumb is MINE"],
    hi5: ["UP TOP!", "Toasty five!", "Yeah!"],
    pointer: ["Hi!", "Who's that?", "A visitor!", "Hey you!", "Welcome to town!"],
    tap: ["Hey!", "Toasted!", "Wheee!", "Boop!", "Hooah!", "That tickles"],
    parade: ["HONK HONK", "Cybertrucks!!", "Steel squad!", "Woooo!"],
    party: ["BLOCK PARTY!", "Shake them bones", "Skullz up!", "Rattle it!"],
    storm: ["GLITCH!", "My pixels!", "Whoa whoa whoa"],
    crumbstorm: ["CRUMB STORM!", "Hold onto your crumbs!", "I'm getting battered", "Bread weather!"],
    fog: ["I can't see!", "Who turned on the static?", "My pixels are melting", "Foggy glitch..."],
    hail: ["TOAST HAIL!", "Duck!", "It's raining breakfast!", "Ow, my crust!"],
    neonrain: ["Golden rain!", "I'm glowing!", "Neon weather!", "Butter side up!"],
    staticwx: ["STATIC!", "No signal!", "My antenna!", "Lights out!"],
    heatwave: ["It's melting!", "Butter bath!", "Too toasty!", "I need shade"],
    inside: ["Brb", "Grabbing coffee", "Inside for a sec"]
  };

  /* ---------- bubbles ---------- */
  function maxBubbles() { return isMobile ? 5 : (lite ? 7 : 9); }
  function say(c, text, life, force) {
    if (!text) return;
    if (c && c.bubble && c.bubble.life > 0.4 && !force) return;
    if (bubbles.length >= maxBubbles() && !force) return;
    if (bubbles.length >= maxBubbles() + 3) bubbles.shift();
    if (!force && c) {
      for (let i = 0; i < bubbles.length; i++) { const o = bubbles[i]; const ox = o.c ? o.c.x : o.x, oy = o.c ? o.c.y : o.y; if (Math.abs(ox - c.x) < 90 && Math.abs(oy - c.y) < 34) return; }
    }
    ctx.font = "700 10px ui-monospace, Menlo, Consolas, monospace";
    const b = { c: c, x: c ? c.x : 0, y: c ? c.y : 0, text: text, life: life || 2.6, max: life || 2.6, w: ctx.measureText(text).width + 12 };
    if (c) { if (c.bubble) removeBubble(c.bubble); c.bubble = b; }
    bubbles.push(b);
    return b;
  }
  function sayAt(x, y, text, life) { const b = say(null, text, life, true); if (b) { b.x = x; b.y = y; } return b; }
  function removeBubble(b) { const i = bubbles.indexOf(b); if (i >= 0) bubbles.splice(i, 1); }
  function drawBubbles(dt) {
    ctx.font = "700 10px ui-monospace, Menlo, Consolas, monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.life -= dt;
      if (b.life <= 0 || (b.c && b.c.state === "inside")) { if (b.c && b.c.bubble === b) b.c.bubble = null; bubbles.splice(i, 1); continue; }
      let x = b.x, y = b.y;
      if (b.c) { x = b.c.x; y = b.c.y - 46 * b.c.sc - b.c.z - 6; }
      const a = Math.min(1, b.life * 3, (b.max - b.life) * 8);
      const bw = b.w, bh = 18;
      x = clamp(x, bw / 2 + 4, w - bw / 2 - 4);
      ctx.globalAlpha = a;
      ctx.fillStyle = "rgba(0,0,0,0.85)"; roundRect(ctx, x - bw / 2, y - bh, bw, bh, 4); ctx.fill();
      ctx.strokeStyle = YELLOW; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 4, y - 0.5); ctx.lineTo(x, y + 5); ctx.lineTo(x + 4, y - 0.5); ctx.fillStyle = "#000"; ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x, y + 5); ctx.lineTo(x + 4, y); ctx.stroke();
      ctx.fillStyle = YELLOW; ctx.fillText(b.text, x, y - bh / 2 + 0.5);
    }
    ctx.globalAlpha = 1; ctx.textBaseline = "alphabetic";
  }

  /* ---------- citizens ---------- */
  function depthScale(y) { return (isMobile ? 0.62 : 0.72) + (isMobile ? 0.42 : 0.5) * clamp((y - L.by0) / (h - L.by0), 0, 1); }
  function randomSpot(region) {
    const r = region || (Math.random() < (isMobile ? 0.6 : 0.72) ? L.regions[0] : L.regions[1]);
    return { x: rand(r.x0, r.x1), y: rand(r.y0, r.y1) };
  }
  function regionOf(y) { return y > L.ry ? 1 : 0; }
  function pickType() {
    const r = Math.random();
    return r < 0.3 ? "toast" : r < 0.42 ? "helmet" : r < 0.52 ? "cap" : r < 0.6 ? "shades" : r < 0.66 ? "burnt" : r < 0.86 ? "skull" : "skullcap";
  }
  function spawnCitizen(type, x, y, opts) {
    const p = (x === undefined) ? randomSpot() : { x: x, y: y };
    const c = {
      type: type || pickType(), x: p.x, y: p.y, tx: p.x, ty: p.y, state: "idle", timer: rand(0.2, 3), speed: rand(24, 42),
      phase: rand(0, TAU), z: 0, vz: 0, sc: 1, size: 1, look: { x: 0, y: 0 }, bubble: null, goal: null, b: null, cool: rand(2, 8),
      spin: 0, alpha: 1, arms: 0, carry: null, carryT: 0, family: false, follow: 0, region: regionOf(p.y), id: Math.random()
    };
    c.skull = TYPES[c.type].skull;
    if (opts) for (const k in opts) c[k] = opts[k];
    citizens.push(c);
    return c;
  }
  function popTarget() { return Math.round((isMobile ? (w > 600 ? 36 : 26) : (lite ? 34 : 54)) * (quality >= 2 ? 0.7 : 1)); }
  function populate() {
    citizens.length = 0; crumbs.length = 0; trucks.length = 0; bubbles.length = 0; smoke.length = 0;
    const n = reduced ? Math.round(popTarget() * 0.6) : popTarget();
    for (let i = 0; i < n; i++) {
      const c = spawnCitizen();
      if (Math.random() < 0.18) { const b = pick(buildings.filter(enterable)); if (b) { c.state = "inside"; c.b = b; b.inside++; c.timer = rand(1, 12); c.x = b.doorX; c.y = b.doorY; } }
    }
    if (Math.random() < 0.6) spawnCitizen("golden");
    populateRoads();
    populateStars();
    for (let i = 0; i < 14; i++) dropCrumb(rand(30, w - 30), rand(L.regions[0].y0, L.regions[0].y1), 0, 0);
  }
  function enterable(b) { return b.id !== "artcade"; }
  function walkTo(c, x, y, goal) { c.tx = x; c.ty = y; c.state = "walk"; c.goal = goal || "wander"; }

  function arcadeSpot(i) { const ac = byId("artcade"); return ac ? { x: ac.x + (-68 + i * 68) * ac.k, y: ac.by + 8 } : null; }
  const arcadeBusy = [null, null, null];
  function queueSpot(i) { const m = byId("merch"); return { x: m.doorX - 4 - i * 15 * Math.max(0.8, m.k), y: m.doorY + 10 + (i % 2) * 2 }; }
  const queue = [];

  function decide(c) {
    if (c.family) return;
    const busy = shiftNow.busy;
    const rain = weather.kind === "rain";
    const wk = weather.kind;
    const r = Math.random() * 100;
    /* crumbs nearby */
    const cr = nearestCrumb(c.x, c.y, 150);
    if (cr && Math.random() < 0.6) { walkTo(c, cr.x, cr.y, "crumb"); c.crumb = cr; return; }
    if ((radioOn || party > 0.2) && r < (c.skull && party > 0.2 ? 75 : 40)) {
      const p = danceSpot(); walkTo(c, p.x, p.y, "dance"); return;
    }
    if (weather.kind === "acid") { const b = nearestBuilding(c); if (b) { walkTo(c, b.doorX + rand(-6, 6), b.doorY, "shelter"); c.b = b; c.shelter = true; return; } }
    if ((wk === "hail" || wk === "crumbstorm" || wk === "static") && r < 70) { const b = nearestBuilding(c); if (b) { walkTo(c, b.doorX + rand(-6, 6), b.doorY, "shelter"); c.b = b; c.shelter = true; if (chance(0.4)) say(c, pick(LINES[wk === "static" ? "staticwx" : wk])); return; } }
    if (wk === "heatwave" && r < 40) { const b = nearestBuilding(c); if (b) { walkTo(c, b.doorX, b.doorY, "door"); c.b = b; if (chance(0.4)) say(c, pick(LINES.heatwave)); return; } }
    if (wk === "neonrain" && r < 55) { const p = danceSpot(); walkTo(c, p.x, p.y, "dance"); if (chance(0.35)) say(c, pick(LINES.neonrain)); return; }
    if (wk === "fog" && r < 35) { const s = randomSpot(L.regions[c.region]); walkTo(c, s.x, s.y, "wander"); if (chance(0.3)) say(c, pick(LINES.fog)); return; }
    if (rain && r < 55) { const b = nearestBuilding(c); if (b) { walkTo(c, b.doorX, b.doorY, "door"); c.b = b; if (chance(0.4)) say(c, pick(LINES.rain)); return; } }
    if (r < 22 * busy) { const b = pick(buildings.filter(enterable)); walkTo(c, b.doorX + rand(-3, 3), b.doorY, "door"); c.b = b; return; }
    if (r < 32 && byId("merch") && queue.length < 6) { queue.push(c); const q = queueSpot(queue.length - 1); walkTo(c, q.x, q.y, "queue"); return; }
    if (r < 42) { for (let i = 0; i < 3; i++) if (!arcadeBusy[i]) { arcadeBusy[i] = c; const s = arcadeSpot(i); walkTo(c, s.x, s.y, "arcade"); c.cab = i; return; } }
    if (r < 50) { const o = nearestCitizen(c, 160, true); if (o) { walkTo(c, o.x + (o.x < c.x ? 18 : -18), o.y + rand(-2, 2), "chat"); c.partner = o; return; } }
    if (r < 56) { const p = L.plaza; walkTo(c, p.x + rand(-90, 90) * (isMobile ? 0.5 : 1), p.y + rand(-16, 16), "hang"); return; }
    if (r < 60 && !c.skull) { /* cross the street */
      const p = L.plaza; const dir = c.region === 0 ? 1 : -1;
      walkTo(c, p.x + rand(-28, 28), L.ry - dir * 30, "cross"); return;
    }
    const s = randomSpot(L.regions[c.region]);
    walkTo(c, s.x, s.y, "wander");
  }
  function danceSpot() {
    if (party > 0.2 || Math.random() < 0.6) { const p = L.plaza; const a = rand(0, TAU), r = rand(10, isMobile ? 70 : 150); return { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.3 }; }
    const ra = byId("radio"); return { x: clamp(ra.x + rand(-70, 30), 10, w - 10), y: ra.by + rand(12, 50) };
  }
  function nearestBuilding(c) {
    let best = null, bd = 1e9;
    for (let i = 0; i < buildings.length; i++) { const b = buildings[i]; if (!enterable(b)) continue; const d = dist(c.x, c.y, b.doorX, b.doorY); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  function nearestCitizen(c, maxD, idleOnly) {
    let best = null, bd = maxD;
    for (let i = 0; i < citizens.length; i++) {
      const o = citizens[i]; if (o === c || o.state === "inside" || o.family) continue;
      if (idleOnly && !(o.state === "idle" || (o.state === "walk" && o.goal === "wander"))) continue;
      const d = dist(c.x, c.y, o.x, o.y); if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  function leaveQueue(c) { const i = queue.indexOf(c); if (i >= 0) queue.splice(i, 1); }
  function releaseArcade(c) { for (let i = 0; i < 3; i++) if (arcadeBusy[i] === c) arcadeBusy[i] = null; }

  function arrive(c) {
    switch (c.goal) {
      case "door":
      case "shelter":
        c.state = "enter"; c.timer = 0.45; if (chance(0.15)) say(c, pick(LINES.inside), 1.4); break;
      case "queue": c.state = "queue"; c.timer = rand(2, 4); if (chance(0.3)) say(c, pick(LINES.queue)); break;
      case "arcade": c.state = "play"; c.timer = rand(5, 11); break;
      case "dance": c.state = "dance"; c.timer = rand(5, 12); if (chance(0.25)) say(c, pick(party > 0.2 && c.skull ? LINES.party : LINES.radio)); break;
      case "crumb": tryEat(c); break;
      case "chat":
        if (c.partner && c.partner.state !== "inside" && dist(c.x, c.y, c.partner.x, c.partner.y) < 40) {
          c.state = "chat"; c.timer = rand(2.5, 5); const o = c.partner;
          if (o.state === "idle" || o.state === "walk") { o.state = "chat"; o.timer = c.timer; o.partner = c; }
          say(c, pick(LINES[c.skull ? "skull" : "toast"]), 2.4);
          setTimeout(function () { if (o.state === "chat") say(o, pick(LINES[o.skull ? "skull" : "toast"]), 2.4); }, 1200);
        } else { c.state = "idle"; c.timer = rand(0.5, 2); }
        break;
      case "cross": {
        const p = L.plaza; const toB = c.region === 0;
        walkTo(c, p.x + rand(-28, 28), toB ? L.ry + 34 : L.ry - 34, "crossing"); c.crossing = true; break;
      }
      case "crossing": c.crossing = false; c.region = regionOf(c.y); c.state = "idle"; c.timer = rand(0.3, 1.5); break;
      case "cheer": c.state = "cheer"; c.timer = rand(3, 6); break;
      default: c.state = "idle"; c.timer = rand(0.6, 3.5) / shiftNow.busy; if (chance(0.06)) say(c, pick(LINES[c.skull ? "skull" : "toast"]));
    }
  }

  function updateCitizens(dt) {
    census.inside = 0;
    for (let i = 0; i < buildings.length; i++) buildings[i].inside = 0;
    const px = pointer.x, py = pointer.y, pOn = pointer.on && time - pointer.lastMove < 6;
    for (let i = citizens.length - 1; i >= 0; i--) {
      const c = citizens[i];
      c.cool -= dt;
      if (c.vz || c.z > 0) { c.vz -= 900 * dt; c.z += c.vz * dt; if (c.z <= 0) { c.z = 0; c.vz = 0; } }
      if (c.spin > 0) c.spin = Math.max(0, c.spin - dt * 2.2);
      if (c.carryT > 0) { c.carryT -= dt; if (c.carryT <= 0) c.carry = null; }
      if (c.family) { c.sc = depthScale(c.y) * c.size; continue; }
      if (c.state === "inside") {
        census.inside++; if (c.b) c.b.inside++;
        if (c.shelter || weather.kind === "acid" || weather.kind === "hail" || weather.kind === "crumbstorm" || weather.kind === "static") { c.timer = Math.max(c.timer, 0.4); continue; }
        c.timer -= dt;
        if (c.timer <= 0) {
          if (c.remove) { citizens.splice(i, 1); continue; }
          c.state = "exit"; c.timer = 0.45; c.alpha = 0; c.x = c.b.doorX + rand(-4, 4); c.y = c.b.doorY + 2;
          if (c.b.id === "merch") { c.carry = "shirt"; c.carryT = 12; if (chance(0.7)) say(c, pick(LINES.merchOut)); }
        }
        continue;
      }
      c.sc = depthScale(c.y) * c.size;
      c.timer -= dt;
      const sp = c.speed * c.sc * (weather.kind === "rain" || weather.kind === "hail" || weather.kind === "crumbstorm" || weather.kind === "static" ? 1.4 : weather.kind === "acid" || c.goal === "shelter" ? 1.7 : weather.kind === "heatwave" ? 0.62 : weather.kind === "fog" ? 0.72 : weather.kind === "neonrain" ? 1.12 : 1) * (c.goal === "dance" ? 1.2 : 1);
      switch (c.state) {
        case "walk": {
          const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.sqrt(dx * dx + dy * dy);
          if (c.goal === "crumb" && (!c.crumb || c.crumb.eaten)) { c.state = "idle"; c.timer = 0.3; break; }
          if (c.goal === "follow") { c.tx = px + (c.x < px ? -30 : 30); c.ty = clamp(py + 10, L.regions[0].y0, L.regions[1].y1); if (!pOn) { c.state = "idle"; c.timer = 1; } }
          if (d < 3) { c.x = c.tx; c.y = c.ty; arrive(c); break; }
          c.x += (dx / d) * sp * dt; c.y += (dy / d) * sp * dt * 0.8;
          c.phase += dt * sp * 0.32;
          break;
        }
        case "idle":
          if (c.timer <= 0) decide(c);
          break;
        case "enter":
          c.alpha = Math.max(0, c.timer / 0.45);
          if (c.timer <= 0) { c.state = "inside"; c.timer = rand(3, 14); c.alpha = 1; if (c.b) c.b.flash = 0.6; leaveQueue(c); }
          break;
        case "exit":
          c.alpha = 1 - Math.max(0, c.timer / 0.45);
          c.y += dt * 14;
          if (c.timer <= 0) { c.alpha = 1; c.region = regionOf(c.y); c.state = "idle"; c.timer = rand(0.2, 1.2); }
          break;
        case "queue": {
          const qi = queue.indexOf(c);
          if (qi < 0) { c.state = "idle"; c.timer = 0.5; break; }
          const q = queueSpot(qi);
          if (dist(c.x, c.y, q.x, q.y) > 2) { c.x += (q.x - c.x) * Math.min(1, dt * 3); c.y += (q.y - c.y) * Math.min(1, dt * 3); c.phase += dt * 6; }
          if (qi === 0 && c.timer <= 0) { const m = byId("merch"); c.b = m; walkTo(c, m.doorX, m.doorY, "door"); }
          break;
        }
        case "play":
          c.phase += dt * 18;
          if (c.timer <= 0) { releaseArcade(c); if (chance(0.4)) say(c, pick(LINES.arcade)); c.state = "idle"; c.timer = 0.6; }
          else if (chance(dt * 0.12)) say(c, pick(LINES.arcade));
          break;
        case "dance":
          if (c.timer <= 0 || (!radioOn && party <= 0.05)) { c.state = "idle"; c.timer = 0.5; break; }
          if (beat > 0.6 && c.z === 0 && chance(0.5)) c.vz = rand(120, 220) * c.sc;
          else if (!radioOn && c.z === 0 && Math.sin(time * 8 + c.id * 9) > 0.96) c.vz = 160 * c.sc;
          c.phase += dt * 10;
          break;
        case "chat": case "cheer": case "hi5": case "fight": case "salute": case "wave":
          if (c.state === "cheer" && c.z === 0 && chance(dt * 2)) c.vz = rand(100, 180) * c.sc;
          if (c.state === "fight") { c.x += rand(-1.5, 1.5); }
          if (c.timer <= 0) {
            if (c.state === "fight" && c.crumb && !c.crumb.eaten && c.winner) { eatCrumb(c.crumb); burst(c.x, c.y - 20 * c.sc, 8, YELLOW); }
            c.state = "idle"; c.timer = rand(0.4, 1.5); c.partner = null; c.winner = false;
          }
          break;
      }
      /* hi-fives when two walkers pass */
      if (c.state === "walk" && c.goal === "wander" && c.cool <= 0 && !reduced) {
        const o = nearestCitizen(c, 22 * c.sc, false);
        if (o && o.state === "walk" && o.goal === "wander" && o.cool <= 0 && chance(0.5)) {
          c.state = o.state = "hi5"; c.timer = o.timer = 1.1; c.cool = o.cool = rand(10, 20);
          c.partner = o; o.partner = c;
          burst((c.x + o.x) / 2, (c.y + o.y) / 2 - 34 * c.sc, 10, "#fff");
          say(c, pick(LINES.hi5), 1.4); sfx("hi5");
        } else c.cool = 1;
      }
      /* pointer attraction */
      if (pOn && c.state !== "enter" && c.state !== "exit" && !c.family) {
        const d = dist(c.x, c.y, px, py);
        if (pointer.still > 1.2 && d < 220 && d > 40 && (c.state === "idle" || (c.state === "walk" && c.goal === "wander")) && countFollowers() < (lite ? 4 : 7)) {
          walkTo(c, px, py, "follow"); c.follow = 1;
          if (chance(0.35)) say(c, pick(LINES.pointer), 1.8);
        }
        if (c.goal === "follow" && c.state === "walk" && d < 34) { c.state = "idle"; c.timer = rand(1.5, 3); if (c.z === 0 && chance(0.4)) c.vz = 140 * c.sc; }
      }
      /* storm reactions */
      if (storm > 0 && chance(dt * 0.15)) { c.vz = c.z === 0 ? 120 : c.vz; if (chance(0.15)) say(c, pick(LINES.storm), 1.2); }
      if ((weather.kind === "hail" || weather.kind === "static") && c.z === 0 && chance(dt * 0.22)) { c.vz = rand(110, 200); if (chance(0.12)) say(c, pick(weather.kind === "hail" ? LINES.hail : LINES.staticwx), 1.1); }
      if (weather.kind === "crumbstorm" && chance(dt * 0.12)) { c.x += rand(-18, 18) * dt * 20; if (chance(0.1)) say(c, pick(LINES.crumbstorm), 1.1); }
      if (weather.kind === "heatwave" && chance(dt * 0.06)) { if (chance(0.2)) say(c, pick(LINES.heatwave), 1.2); }
    }
    /* keep population near target */
    const active = citizens.length;
    if (active < popTarget() * (reduced ? 0.6 : 1) && chance(dt * 0.25)) {
      const b = pick(buildings.filter(enterable));
      const c = spawnCitizen(undefined, b.doorX, b.doorY); c.state = "exit"; c.timer = 0.45; c.alpha = 0; c.b = b;
    }
  }
  function countFollowers() { let n = 0; for (let i = 0; i < citizens.length; i++) if (citizens[i].goal === "follow" && citizens[i].state === "walk") n++; return n; }

  function drawCitizen(c, t) {
    if (c.state === "inside") return;
    const sc = c.sc, img = S["cit_" + c.type];
    const x = c.x, y = c.y - c.z;
    ctx.globalAlpha = c.alpha;
    ctx.drawImage(S.shadow, x - 11 * sc, c.y - 3 * sc, 22 * sc, 6 * sc);
    /* legs */
    const walking = c.state === "walk" || c.state === "queue" && false;
    const sw = walking ? Math.sin(c.phase) * 4 * sc : (c.state === "dance" ? Math.sin(c.phase) * 3 * sc : 0);
    ctx.strokeStyle = c.skull ? "#E9DDB0" : "#5a3010"; ctx.lineWidth = 1.8 * sc; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - 4.5 * sc, y - 8 * sc); ctx.lineTo(x - 4.5 * sc + sw, y - (c.z > 0 ? 3 * sc : 0));
    ctx.moveTo(x + 4.5 * sc, y - 8 * sc); ctx.lineTo(x + 4.5 * sc - sw, y - (c.z > 0 ? 3 * sc : 0));
    /* arms */
    let armUp = c.state === "dance" || c.state === "cheer" || c.state === "hi5" || c.goal === "follow" && c.state === "idle";
    const ay = y - 18 * sc;
    if (c.state === "play") {
      ctx.moveTo(x - 12 * sc, ay); ctx.lineTo(x - 6 * sc, ay - 6 * sc + Math.sin(c.phase) * 1.5 * sc);
      ctx.moveTo(x + 12 * sc, ay); ctx.lineTo(x + 6 * sc, ay - 6 * sc + Math.cos(c.phase) * 1.5 * sc);
    } else if (c.state === "salute") {
      ctx.moveTo(x + 12 * sc, ay); ctx.lineTo(x + 7 * sc, ay - 16 * sc);
      ctx.moveTo(x - 12 * sc, ay); ctx.lineTo(x - 14 * sc, ay + 6 * sc);
    } else if (c.state === "wave") {
      ctx.moveTo(x + 12 * sc, ay); ctx.lineTo(x + 18 * sc + Math.sin(t * 14) * 3 * sc, ay - 12 * sc);
      ctx.moveTo(x - 12 * sc, ay); ctx.lineTo(x - 14 * sc, ay + 6 * sc);
    } else if (armUp) {
      const wv = Math.sin(c.phase * 1.3) * 3 * sc;
      ctx.moveTo(x - 12 * sc, ay); ctx.lineTo(x - 17 * sc + wv, ay - 12 * sc);
      ctx.moveTo(x + 12 * sc, ay); ctx.lineTo(x + 17 * sc - wv, ay - 12 * sc);
    } else if (c.state === "fight") {
      ctx.moveTo(x - 12 * sc, ay); ctx.lineTo(x - 18 * sc + rand(-3, 3) * sc, ay - rand(0, 8) * sc);
      ctx.moveTo(x + 12 * sc, ay); ctx.lineTo(x + 18 * sc + rand(-3, 3) * sc, ay - rand(0, 8) * sc);
    } else {
      ctx.moveTo(x - 12.5 * sc, ay); ctx.lineTo(x - 14 * sc - sw * 0.5, ay + 7 * sc);
      ctx.moveTo(x + 12.5 * sc, ay); ctx.lineTo(x + 14 * sc + sw * 0.5, ay + 7 * sc);
    }
    ctx.stroke();
    /* body */
    const bob = walking ? Math.abs(Math.sin(c.phase)) * 1.5 * sc : 0;
    const by = y - 43 * sc - bob;
    if (c.spin > 0 || c.state === "dance" || c.state === "fight") {
      const rot = c.spin > 0 ? c.spin * TAU : (c.state === "fight" ? rand(-0.2, 0.2) : Math.sin(c.phase * 0.5) * 0.18);
      ctx.save(); ctx.translate(x, by + 24 * sc); ctx.rotate(rot); ctx.drawImage(img, -22 * sc, -24 * sc, 44 * sc, 44 * sc); ctx.restore();
    } else {
      ctx.drawImage(img, x - 22 * sc, by, 44 * sc, 44 * sc);
    }
    /* pupils: look at pointer / partner / direction */
    const E = TYPES[c.type].eyes;
    if (E && c.spin <= 0) {
      let lx = 0, ly = 0;
      if (pointer.on && time - pointer.lastMove < 6 && dist(x, y, pointer.x, pointer.y) < 320) { lx = pointer.x - x; ly = pointer.y - (by + 20 * sc); }
      else if (c.partner) { lx = c.partner.x - x; ly = 0; }
      else if (c.state === "walk") { lx = c.tx - x; ly = c.ty - c.y; }
      else if (c.state === "play") { lx = 0; ly = -1; }
      const ll = Math.sqrt(lx * lx + ly * ly) || 1;
      const ox = (lx / ll) * 1.5 * sc, oy = (ly / ll) * 1.3 * sc;
      ctx.fillStyle = c.skull ? YELLOW : "#1a0a00";
      const ps = (c.skull ? 1.8 : 2.2) * sc;
      for (let e = 0; e < 2; e++) ctx.fillRect(x + E[e][0] * sc + ox - ps / 2, by + (24 + E[e][1]) * sc + oy - ps / 2, ps, ps);
    }
    if (c.carry === "shirt") ctx.drawImage(S.shirt, x + 8 * sc, by + 14 * sc, 18 * sc, 18 * sc);
    if (c.state === "fight") {
      ctx.globalAlpha = 0.6 * c.alpha; ctx.drawImage(S.puff, x - 20 * sc, by + 6 * sc, 40 * sc, 34 * sc);
      ctx.fillStyle = YELLOW; ctx.globalAlpha = c.alpha;
      for (let s = 0; s < 3; s++) { const a = t * 6 + s * 2.1; star(ctx, x + Math.cos(a) * 14 * sc, by + 4 * sc + Math.sin(a) * 4 * sc, 3 * sc); }
    }
    if (c.type === "golden") { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.35; ctx.drawImage(S.glow, x - 26 * sc, by - 4 * sc, 52 * sc, 52 * sc); ctx.globalCompositeOperation = "source-over"; }
    ctx.globalAlpha = 1; ctx.lineCap = "butt";
  }

  /* ---------- crumbs ---------- */
  function dropCrumb(x, y, z, vz) {
    if (crumbs.length > (lite ? 70 : 130)) crumbs.shift();
    crumbs.push({ x: x, y: y, z: z || 0, vz: vz || 0, rot: rand(0, TAU), life: rand(14, 26), eaten: false });
  }
  function nearestCrumb(x, y, maxD) {
    let best = null, bd = maxD;
    for (let i = 0; i < crumbs.length; i++) { const c = crumbs[i]; if (c.eaten || c.z > 0) continue; const d = dist(x, y, c.x, c.y); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  function eatCrumb(cr) { cr.eaten = true; const i = crumbs.indexOf(cr); if (i >= 0) crumbs.splice(i, 1); }
  function tryEat(c) {
    const cr = c.crumb;
    c.state = "idle"; c.timer = rand(0.3, 1);
    if (!cr || cr.eaten) return;
    /* rival? */
    for (let i = 0; i < citizens.length; i++) {
      const o = citizens[i];
      if (o !== c && o.crumb === cr && o.state === "walk" && dist(o.x, o.y, cr.x, cr.y) < 28 && !reduced) {
        c.state = o.state = "fight"; c.timer = o.timer = 1.7; c.winner = chance(0.5); o.winner = !c.winner; o.crumb = cr;
        o.x = c.x + 14 * c.sc; o.y = c.y;
        say(chance(0.5) ? c : o, pick(LINES.fight), 1.6, true); sfx("fight");
        return;
      }
    }
    eatCrumb(cr); c.crumb = null;
    burst(c.x, c.y - 20 * c.sc, 5, YELLOW);
    if (c.z === 0) c.vz = 90 * c.sc;
  }
  function updateDrawCrumbs(dt) {
    for (let i = crumbs.length - 1; i >= 0; i--) {
      const c = crumbs[i];
      if (c.z > 0 || c.vz) { c.vz -= 600 * dt; c.z += c.vz * dt; c.rot += dt * 6; if (c.z <= 0) { c.z = 0; c.vz = 0; } }
      c.life -= dt; if (c.life <= 0) { crumbs.splice(i, 1); continue; }
      const sc = depthScale(c.y) * 1.2;
      ctx.globalAlpha = Math.min(1, c.life);
      ctx.save(); ctx.translate(c.x, c.y - c.z); ctx.rotate(c.rot); ctx.drawImage(S.crumb, -5 * sc, -5 * sc, 10 * sc, 10 * sc); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  function sprinkleAt(x, y, n) {
    n = n || 6;
    for (let i = 0; i < n; i++) dropCrumb(x + rand(-14, 14), clamp(y + rand(-8, 8), L.regions[0].y0, L.regions[1].y1), rand(20, 60), rand(80, 200));
    fadeHint();
  }

  /* ---------- particles ---------- */
  function burst(x, y, n, col) {
    if (sparks.length > (lite ? 120 : 260)) return;
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(40, 160); sparks.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: rand(0.4, 0.9), col: col || YELLOW }); }
  }
  function updateDrawSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]; p.life -= dt; if (p.life <= 0) { sparks.splice(i, 1); continue; }
      p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.col; ctx.fillRect(p.x - 1.2, p.y - 1.2, 2.4, 2.4);
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.life -= dt; if (r.life <= 0) { rings.splice(i, 1); continue; }
      r.r += dt * (r.sp || 220);
      ctx.globalAlpha = r.life / r.max; ctx.strokeStyle = r.col || YELLOW; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * (r.flat === false ? 1 : 0.32), 0, 0, TAU); ctx.stroke();
    }
    for (let i = hearts.length - 1; i >= 0; i--) {
      const p = hearts[i]; p.life -= dt; if (p.life <= 0) { hearts.splice(i, 1); continue; }
      p.y += p.vy * dt; p.x += Math.sin(time * 3 + p.ph) * 12 * dt;
      ctx.globalAlpha = Math.min(1, p.life); const s = p.s;
      ctx.drawImage(S.heart, p.x - s / 2, p.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  /* Cybertrucks: see e2-roads.js (v4) */


  /* =====================================================================
     v4: road network (Main Street, Back Street, avenues, Skyway + ramp),
     traffic lights, Cybertrucks that charge off-road and jump the dirt
     lots, and Arcade Stars: real sprites from Coty's own games.
     ===================================================================== */
  const ATLAS_SRC = "assets/arcade-stars.webp?v=2";
  const ATLAS = {"sk_glitch":{"idle":[0,0,45,112],"walk":[47,0,45,112]},"sk_pale":{"idle":[94,0,62,112],"walk":[158,0,61,112]},"sk_toasty":{"idle":[221,0,46,112],"walk":[269,0,47,112]},"sk_blankey":{"idle":[318,0,94,112],"walk":[414,0,97,112]},"sk_nit":{"idle":[513,0,41,112],"walk":[556,0,50,112]},"sk_fat":{"idle":[608,0,78,112],"walk":[688,0,70,112]},"sk_triggered":{"idle":[760,0,52,112],"walk":[814,0,57,112]},"sk_gemsilver":{"idle":[873,0,42,100],"walk":[917,0,50,100]},"sk_ember":{"idle":[969,0,47,100],"walk":[1018,0,55,100]},"sk_gembronze":{"idle":[1075,0,43,100],"walk":[1120,0,50,100]},"sk_hive":{"idle":[1172,0,57,100],"walk":[1231,0,69,100]},"sk_watcher":{"idle":[1302,0,63,100],"walk":[1367,0,65,100]},"sk_minion":{"idle":[1434,0,77,100],"walk":[1513,0,80,100]},"sk_winged":{"idle":[1595,0,57,100],"walk":[1654,0,57,100]},"sk_burnt":{"idle":[1713,0,108,100],"walk":[1823,0,94,100]},"sk_rosecrown":{"idle":[1919,0,46,100],"walk":[1967,0,56,100]},"sk_moonling":{"idle":[0,114,49,100],"walk":[51,114,60,100]},"sk_cscream":{"idle":[113,114,47,100],"walk":[162,114,53,100]},"sk_antenna":{"idle":[217,114,45,100],"walk":[264,114,48,100]},"sk_pyrite":{"idle":[314,114,52,100],"walk":[368,114,58,100]},"sk_skull":{"idle":[428,114,46,100],"walk":[476,114,57,100]},"sk_toaster":{"idle":[535,114,89,100],"walk":[626,114,93,100]},"sk_totem":{"idle":[721,114,32,100],"walk":[755,114,37,100]},"sk_bomber":{"idle":[794,114,90,100],"walk":[886,114,90,100]},"sk_crumbling":{"idle":[978,114,60,100],"walk":[1040,114,66,100]},"sk_hivelet":{"idle":[1108,114,81,100],"walk":[1191,114,89,100]},"sk_mimic":{"idle":[1282,114,99,100],"walk":[1383,114,98,100]},"sk_fakecrew":{"idle":[1483,114,48,100],"walk":[1533,114,57,100]},"sk_twoface":{"idle":[1592,114,49,100],"walk":[1643,114,62,100]},"sk_gemcrystal":{"idle":[1707,114,55,100],"walk":[1764,114,54,100]},"sk_nugget":{"idle":[1820,114,68,100],"walk":[1890,114,103,100]},"sk_colacan":{"idle":[1995,114,51,100],"walk":[0,216,80,100]},"sk_clone":{"idle":[82,216,34,100],"walk":[118,216,41,100]},"sk_glitchling":{"idle":[161,216,68,100],"walk":[231,216,73,100]},"sk_hallu":{"idle":[306,216,48,100],"walk":[356,216,57,100]},"sk_gemblack":{"idle":[415,216,46,100],"walk":[463,216,55,100]},"tb_toasty":{"stand":[520,216,56,64],"walk1":[578,216,56,64],"walk2":[636,216,56,64],"walk3":[694,216,56,64]},"tb_breadlord":{"stand":[752,216,52,64],"walk1":[806,216,60,64],"walk2":[868,216,52,64],"walk3":[922,216,52,64]},"tb_skelly":{"stand":[976,216,44,64],"walk1":[1022,216,60,64],"walk2":[1084,216,44,64],"walk3":[1130,216,44,64]},"tb_screamer":{"stand":[1176,216,52,64],"walk1":[1230,216,60,64],"walk2":[1292,216,52,64],"walk3":[1346,216,52,64]},"tb_cal":{"stand":[1400,216,52,64],"walk1":[1454,216,60,64],"walk2":[1516,216,52,64],"walk3":[1570,216,52,64]},"tb_skulrz":{"stand":[1624,216,52,64],"walk1":[1678,216,60,64],"walk2":[1740,216,52,64],"walk3":[1794,216,52,64]},"tb_acid":{"stand":[1848,216,52,64],"walk1":[1902,216,60,64],"walk2":[1964,216,52,64],"walk3":[0,318,52,64]},"tb_toast":{"idle":[54,318,56,64],"walk":[112,318,56,64]},"tb_glitch":{"idle":[170,318,56,56],"walk":[228,318,56,56]},"tb_antenna":{"idle":[286,318,48,64],"walk":[336,318,48,64]},"tb_bomber":{"idle":[386,318,56,64],"walk":[444,318,56,60]},"tb_mimic":{"idle":[502,318,64,56],"walk":[568,318,64,56]},"tb_crumb":{"idle":[634,318,56,52],"walk":[692,318,56,52]},"tb_skel":{"idle":[750,318,49,72],"walk":[801,318,49,72]},"pit_jamskull":{"idle":[852,318,56,52],"walk":[910,318,48,56]},"pit_butterskull":{"idle":[960,318,56,56],"walk":[1018,318,60,56]},"pit_rubber":{"idle":[1080,318,48,56],"walk":[1130,318,64,40]},"pit_goon":{"idle":[1196,318,56,64],"walk":[1254,318,56,64]},"pit_breadlord":{"idle":[1312,318,62,60],"walk":[1376,318,62,60]},"dn_bagel":{"idle":[1440,318,56,52],"walk":[1498,318,56,52]},"dn_cook":{"idle":[1556,318,56,64],"walk":[1614,318,56,64]},"dn_crouton":{"idle":[1672,318,52,52],"walk":[1726,318,52,48]},"dn_crumbit":{"idle":[1780,318,32,32],"walk":[1814,318,32,28]},"dn_ghost":{"idle":[1848,318,56,60],"walk":[1906,318,56,60]},"dn_knight":{"idle":[1964,318,64,68],"walk":[0,392,64,68]},"dn_mold":{"idle":[66,392,72,52],"walk":[140,392,72,48]},"dn_popper":{"idle":[214,392,48,56],"walk":[264,392,48,56]},"dn_rat":{"idle":[314,392,64,40],"walk":[380,392,64,40]},"bb_bat":{"idle":[446,392,72,40],"walk":[520,392,72,48]},"bb_buzz":{"idle":[594,392,40,32],"walk":[636,392,40,32]},"bb_foil":{"idle":[678,392,64,72],"walk":[744,392,64,72]},"bb_ghoul":{"idle":[810,392,80,64],"walk":[892,392,80,64]},"bb_gremlin":{"idle":[974,392,64,56],"walk":[1040,392,64,56]},"bb_slime":{"idle":[1106,392,64,36],"walk":[1172,392,64,40]},"bb_snake":{"idle":[1238,392,88,32],"walk":[1328,392,88,32]},"tc_bblob":{"idle":[1418,392,64,36],"walk":[1484,392,64,40]},"tc_fbun":{"idle":[1550,392,56,52],"walk":[1608,392,56,52]},"tc_glitchl":{"idle":[1666,392,48,48],"walk":[1716,392,48,48]},"tc_rtoast":{"idle":[1766,392,64,56],"walk":[1832,392,64,56]},"tc_shard":{"idle":[1898,392,40,40],"walk":[1940,392,40,40]},"tc_sskull":{"idle":[1982,392,56,56],"walk":[0,466,56,56]},"ar_crab":{"idle":[58,466,64,52],"walk":[124,466,64,52]},"ar_minifig":{"idle":[190,466,32,40],"walk":[224,466,32,40]},"ar_sghost":{"idle":[258,466,48,56],"walk":[308,466,48,56]},"fd_pest":{"idle":[358,466,48,36],"walk":[408,466,40,32]},"bt_punk":{"idle":[450,466,40,64],"walk":[492,466,40,64]},"ms_drone":{"idle":[534,466,56,32],"walk":[592,466,56,32]},"ms_crawl":{"idle":[650,466,44,36],"walk":[696,466,44,36]},"cr_glitchling":{"idle":[742,466,40,44],"walk":[784,466,43,44]},"cr_slop":{"idle":[829,466,56,56],"walk":[887,466,62,54]},"cr_watcher":{"idle":[951,466,84,46],"walk":[1037,466,84,46]},"cr_ragetoaster":{"idle":[1123,466,44,41],"walk":[1169,466,42,41]},"cr_unfollow":{"idle":[1213,466,45,57],"walk":[1260,466,45,57]},"cr_lurker":{"idle":[1307,466,42,42],"walk":[1351,466,42,42]},"cr_nugget":{"idle":[1395,466,32,26],"walk":[1429,466,34,24]},"cr_replyguy":{"idle":[1465,466,53,52],"walk":[1520,466,53,52]},"cr_popup":{"idle":[1575,466,58,46],"walk":[1635,466,58,46]},"cr_lint":{"idle":[1695,466,34,40],"walk":[1731,466,34,36]},"cr_sock":{"idle":[1767,466,40,54],"walk":[1809,466,40,55]},"cr_drone":{"idle":[1851,466,46,42],"walk":[1899,466,50,42]},"cr_fork":{"idle":[1951,466,47,61],"walk":[0,532,47,61]},"cr_bomber":{"idle":[49,532,46,57],"walk":[97,532,46,57]},"cr_heavy":{"idle":[145,532,70,62],"walk":[217,532,70,62]},"cr_bee":{"idle":[289,532,38,30],"walk":[329,532,46,30]},"cr_shardling":{"idle":[377,532,38,33],"walk":[417,532,34,29]},"cr_burntend":{"idle":[453,532,38,34],"walk":[493,532,38,36]},"cr_butterblob":{"idle":[533,532,46,30],"walk":[581,532,50,27]},"cr_staticskull":{"idle":[633,532,42,38],"walk":[677,532,42,38]},"cr_spambot":{"idle":[721,532,50,34],"walk":[773,532,50,38]},"cr_doomscroll":{"idle":[825,532,26,58],"walk":[853,532,26,58]},"cr_jamjar":{"idle":[881,532,30,44],"walk":[913,532,30,44]},"cr_ratiowraith":{"idle":[945,532,54,71],"walk":[1001,532,55,69]},"cr_crumbswarm":{"idle":[1058,532,52,36],"walk":[1112,532,51,36]},"cr_crumbfly":{"idle":[1165,532,42,23],"walk":[1209,532,42,25]},"cr_crumbmini":{"idle":[1253,532,27,26],"walk":[1282,532,27,26]},"cm_cyborg":{"idle":[1311,532,97,100],"walk":[1410,532,97,100]},"cm_stogie":{"idle":[1509,532,95,100],"walk":[1606,532,105,100]},"cm_hive":{"idle":[1713,532,95,100],"walk":[1810,532,95,100]},"cm_facet":{"idle":[1907,532,90,100],"walk":[0,634,90,100]},"cm_flame":{"idle":[92,634,80,100],"walk":[174,634,79,100]},"cm_winged":{"idle":[255,634,157,100],"walk":[414,634,147,100]},"cm_totem":{"idle":[563,634,48,100],"walk":[613,634,48,100]},"cm_mirror":{"idle":[663,634,97,100],"walk":[762,634,97,100]},"cm_scream":{"idle":[861,634,76,100],"walk":[939,634,74,100]},"cm_quartz":{"idle":[1015,634,71,100],"walk":[1088,634,71,100]},"cm_kettle":{"idle":[1161,634,126,100],"walk":[1289,634,104,100]},"cm_notif":{"idle":[1395,634,100,100],"walk":[1497,634,100,100]},"cm_modem":{"idle":[1599,634,120,100],"walk":[1721,634,120,100]},"cm_snow":{"idle":[1843,634,106,100],"walk":[0,736,106,100]},"cm_doppel":{"idle":[108,736,100,100],"walk":[210,736,100,100]},"cm_buffer":{"idle":[312,736,103,100],"walk":[417,736,97,100]},"cm_pyrite":{"idle":[516,736,96,100],"walk":[614,736,96,100]},"cd_crust_gremlin":{"idle":[712,736,69,80],"walk":[783,736,69,80]},"cd_butter_slime":{"idle":[854,736,59,46],"walk":[915,736,59,46]},"cd_fork_ghoul":{"idle":[976,736,36,80],"walk":[1014,736,35,80]},"cd_burnt_bagel_bat":{"idle":[1051,736,72,57],"walk":[1125,736,72,57]},"cd_cord_snake":{"idle":[1199,736,78,73],"walk":[1279,736,78,69]},"cd_chrome_screamer":{"idle":[1359,736,80,80],"walk":[1441,736,80,80]},"cd_hive_skull":{"idle":[1523,736,65,78],"walk":[1590,736,65,78]}};
  const atlas = new Image();
  let atlasReady = false;
  atlas.onload = function () { atlasReady = true; };
  atlas.src = ATLAS_SRC;

  const dust = [], sky = [], stars = [];
  let signalT = 0, lastOffT = 0, hoverStar = null, autoTagT = 3;
  const G_TRUCK = 760; /* truck gravity px/s^2 */

  /* ---------- layout ---------- */
  function roadLayout(LL) {
    const m = LL.mobile, hz = LL.hz;
    LL.vp = { x: w * 0.5, y: hz - 30 };
    LL.mainHalf = 26;
    LL.backY = m ? LL.by1 + 27 : LL.by0 + 32;
    LL.backHalf = m ? 10 : 13;
    LL.skyY = hz - (m ? 22 : 36);
    LL.avs = (m ? [0.8] : [0.3, 0.7]).map(function (f, i) { return { ax: w * f, i: i }; });
    LL.ramp = m ? null : { x0: w * 0.44, y0: LL.skyY, x1: w * 0.565, y1: LL.backY - LL.backHalf * 0.4 };
    const lots = [];
    LL.st = null; LL._stg = null;
    const lot = function (x0, x1, y0, y1, roads, big) {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const d = depthAt(LL, cy);
      const rw = (big ? 62 : 40) * d * (m ? 0.72 : 1), rh = (big ? 15 : 9) * d * (m ? 0.8 : 1);
      lots.push({ x0: x0, x1: x1, y0: y0, y1: y1, cx: cx, cy: cy, roads: roads, big: big, ramp: { x: cx, y: cy + (y1 - y0) * 0.12, rw: rw, h: rh } });
    };
    if (m) {
      lot(w * 0.04, w * 0.62, LL.ry + LL.mainHalf + 10, LL.bottom - 8, ["main"], true);
      if (w * 0.32 > 110 && LL.bottom - 8 - (LL.ry + LL.mainHalf + 10) > 40) LL.st = { x0: w * 0.655, x1: w * 0.975, y0: LL.ry + LL.mainHalf + 10, y1: LL.bottom - 8 };
    } else {
      const uy0 = LL.backY + LL.backHalf + 12, uy1 = LL.ry - LL.mainHalf - 10;
      lot(w * 0.025, w * 0.25, uy0, uy1, ["main", "back"], true);
      lot(w * 0.75, w * 0.975, uy0, uy1, ["main", "back"], true);
      const ly0 = LL.ry + LL.mainHalf + 8, ly1 = LL.bottom - 6;
      if (ly1 - ly0 > 40) { LL.st = { x0: w * 0.03, x1: w * 0.245, y0: ly0, y1: ly1 }; lot(w * 0.785, w * 0.975, ly0, ly1, ["main"], false); }
    }
    LL.lots = lots;
  }
  function depthAt(LL, y) {
    const a = (LL.mobile ? 0.62 : 0.72) + (LL.mobile ? 0.42 : 0.5) * clamp((y - LL.by0) / (h - LL.by0), 0, 1);
    const b = (LL.mobile ? 0.62 : 0.72) + (LL.mobile ? 0.42 : 0.5) * clamp((LL.ry - LL.by0) / (h - LL.by0), 0, 1);
    return a / b;
  }
  function avX(av, y) { return L.vp.x + (av.ax - L.vp.x) * (y - L.vp.y) / (L.ry - L.vp.y); }
  function avHalf(y) { return (isMobile ? 30 : 40) * (y - L.vp.y) / (L.ry - L.vp.y); }
  function inLot(x, y, pad) { pad = pad || 0; for (let i = 0; i < L.lots.length; i++) { const l = L.lots[i]; if (x > l.x0 - pad && x < l.x1 + pad && y > l.y0 - pad && y < l.y1 + pad) return l; } return null; }

  /* ---------- ground: roads, lots, ramps ---------- */
  function drawRoadsGround(g, ww, hh, hz) {
    const Y = function (y) { return y - hz; };
    const bot = hz + hh + 10;
    /* dirt lots under everything */
    for (let i = 0; i < L.lots.length; i++) drawLot(g, L.lots[i], hz);
    /* avenues */
    for (let i = 0; i < L.avs.length; i++) {
      const av = L.avs[i], y0 = L.backY;
      g.beginPath();
      g.moveTo(avX(av, y0) - avHalf(y0), Y(y0)); g.lineTo(avX(av, y0) + avHalf(y0), Y(y0));
      g.lineTo(avX(av, bot) + avHalf(bot), Y(bot)); g.lineTo(avX(av, bot) - avHalf(bot), Y(bot)); g.closePath();
      g.fillStyle = "#0e0e0c"; g.fill();
      g.strokeStyle = "rgba(255,212,0,0.28)"; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(avX(av, y0) - avHalf(y0), Y(y0)); g.lineTo(avX(av, bot) - avHalf(bot), Y(bot));
      g.moveTo(avX(av, y0) + avHalf(y0), Y(y0)); g.lineTo(avX(av, bot) + avHalf(bot), Y(bot)); g.stroke();
    }
    /* horizontal roads */
    const road = function (y, half) {
      g.fillStyle = "#0e0e0c"; g.fillRect(0, Y(y - half), ww, half * 2);
      g.fillStyle = "rgba(255,212,0,0.28)";
      const spans = avSpans(y - half), spans2 = avSpans(y + half);
      edgeLine(g, Y(y - half), spans, ww); edgeLine(g, Y(y + half) - 2, spans2, ww);
    };
    road(L.backY, L.backHalf);
    road(L.ry, L.mainHalf);
    /* center dashes, skipping intersections */
    const dashes = function (y, step, len, a, th) {
      const sp = avSpans(y);
      g.fillStyle = "rgba(255,212,0," + a + ")";
      for (let x = 0; x < ww; x += step) { let skip = false; for (let k = 0; k < sp.length; k++) if (x + len > sp[k][0] - 6 && x < sp[k][1] + 6) skip = true; if (!skip) g.fillRect(x, Y(y) - th / 2, len, th); }
    };
    dashes(L.ry, 34, 18, 0.5, 2);
    dashes(L.backY, 26, 12, 0.38, 1.4);
    for (let i = 0; i < L.avs.length; i++) {
      const av = L.avs[i];
      g.fillStyle = "rgba(255,212,0,0.45)";
      let y = L.backY + L.backHalf + 6;
      while (y < bot) {
        const d = (y - L.vp.y) / (L.ry - L.vp.y), len = 9 * d, step = 22 * d;
        const inRoad = Math.abs(y - L.ry) < L.mainHalf + 4 || Math.abs(y + len - L.ry) < L.mainHalf + 4;
        if (!inRoad) { g.beginPath(); g.moveTo(avX(av, y) - 0.9 * d, Y(y)); g.lineTo(avX(av, y) + 0.9 * d, Y(y)); g.lineTo(avX(av, y + len) + 0.9 * d, Y(y + len)); g.lineTo(avX(av, y + len) - 0.9 * d, Y(y + len)); g.closePath(); g.fill(); }
        y += step;
      }
      /* zebra crossings on the avenue legs + stop bars on Main */
      g.fillStyle = "rgba(255,255,255,0.13)";
      [[L.ry - L.mainHalf - 12, L.ry - L.mainHalf - 3], [L.ry + L.mainHalf + 3, L.ry + L.mainHalf + 13]].forEach(function (b) {
        const yy = (b[0] + b[1]) / 2, hw = avHalf(yy), x0 = avX(av, yy) - hw, n = 7;
        for (let k = 0; k < n; k++) g.fillRect(x0 + (k + 0.2) * (2 * hw / n), Y(b[0]), (2 * hw / n) * 0.55, b[1] - b[0]);
      });
      const hw = avHalf(L.ry);
      g.fillStyle = "rgba(255,255,255,0.22)";
      g.fillRect(av.ax - hw - 16, Y(L.ry + 1), 3, L.mainHalf - 3);
      g.fillRect(av.ax + hw + 13, Y(L.ry - L.mainHalf + 2), 3, L.mainHalf - 3);
    }
    /* plaza crosswalk (citizens cross here; trucks stop) */
    const cx = L.plaza.x;
    g.fillStyle = "rgba(255,255,255,0.12)";
    for (let i = 0; i < 6; i++) g.fillRect(cx - 40 + i * 14, Y(L.ry) - 22, 8, 44);
    /* v8: Supercharger station (off the road, beside Main St) */
    drawStationGround(g, hz);
    const ry = Y(L.ry);
    /* street names */
    g.font = "700 7px ui-monospace, monospace"; g.textAlign = "left"; g.fillStyle = "rgba(255,212,0,0.55)";
    g.fillText("MAIN ST", 8, ry + L.mainHalf - 4);
    g.fillText("BACK ST", 8, Y(L.backY) + L.backHalf - 3);
  }
  function avSpans(y) {
    const out = [];
    for (let i = 0; i < L.avs.length; i++) { if (y < L.backY - L.backHalf - 1) continue; const x = avX(L.avs[i], y), hw = avHalf(y); out.push([x - hw, x + hw]); }
    return out;
  }
  function edgeLine(g, y, spans, ww) {
    let x = 0;
    spans = spans.slice().sort(function (a, b) { return a[0] - b[0]; });
    for (let i = 0; i < spans.length; i++) { if (spans[i][0] > x) g.fillRect(x, y, spans[i][0] - x, 2); x = Math.max(x, spans[i][1]); }
    if (x < ww) g.fillRect(x, y, ww - x, 2);
  }
  function drawLot(g, l, hz) {
    const Y = function (y) { return y - hz; };
    g.save();
    /* jittered dirt patch */
    g.beginPath();
    const n = 18;
    for (let i = 0; i <= n; i++) { const t = i / n; g.lineTo(lerp(l.x0, l.x1, t), Y(l.y0) + Math.sin(i * 2.3) * 2.5); }
    for (let i = 0; i <= n; i++) { const t = i / n; g.lineTo(lerp(l.x1, l.x0, t), Y(l.y1) + Math.sin(i * 1.7) * 2.5); }
    g.closePath();
    const gr = g.createLinearGradient(0, Y(l.y0), 0, Y(l.y1));
    gr.addColorStop(0, "#160f07"); gr.addColorStop(1, "#21160a");
    g.fillStyle = gr; g.fill();
    g.clip();
    const area = (l.x1 - l.x0) * (l.y1 - l.y0), dots = Math.min(900, area / 60);
    for (let i = 0; i < dots; i++) {
      g.fillStyle = Math.random() < 0.82 ? "rgba(150,112,60," + rand(0.15, 0.4) + ")" : "rgba(255,212,0," + rand(0.06, 0.18) + ")";
      g.fillRect(rand(l.x0, l.x1), Y(rand(l.y0, l.y1)), rand(0.8, 2.2), rand(0.6, 1.4));
    }
    /* old tire tracks */
    g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      const yy = Y(rand(l.y0 + 6, l.y1 - 6));
      g.beginPath(); g.moveTo(l.x0, yy); g.bezierCurveTo(lerp(l.x0, l.x1, 0.3), yy + rand(-14, 14), lerp(l.x0, l.x1, 0.7), yy + rand(-14, 14), l.x1, yy + rand(-8, 8)); g.stroke();
    }
    g.restore();
    /* caution-tape border */
    g.setLineDash([6, 5]); g.strokeStyle = "rgba(255,212,0,0.32)"; g.lineWidth = 1;
    g.strokeRect(l.x0 + 0.5, Y(l.y0) + 0.5, l.x1 - l.x0 - 1, l.y1 - l.y0 - 1); g.setLineDash([]);
    /* cones */
    const cone = function (x, y) { g.fillStyle = YELLOW; g.beginPath(); g.moveTo(x - 3, Y(y)); g.lineTo(x + 3, Y(y)); g.lineTo(x, Y(y) - 8); g.closePath(); g.fill(); g.fillStyle = "#000"; g.fillRect(x - 1.8, Y(y) - 4.5, 3.6, 1.2); };
    cone(l.x0 + 6, l.y0 + 10); cone(l.x1 - 6, l.y0 + 10); cone(l.x0 + 6, l.y1 - 3); cone(l.x1 - 6, l.y1 - 3);
    g.font = "700 7px ui-monospace, monospace"; g.textAlign = "left"; g.fillStyle = "rgba(255,212,0,0.7)";
    g.fillText(l.big ? "DIRT LOT · SEND IT" : "DIRT LOT", l.x0 + 14, Y(l.y0) + 10);
    /* tabletop jump: two striped ramps + flat top */
    const r = l.ramp, ry = Y(r.y), a = r.rw, t = r.rw * 0.35, hgt = r.h;
    g.beginPath(); g.moveTo(r.x - a, ry); g.lineTo(r.x - t, ry - hgt); g.lineTo(r.x + t, ry - hgt); g.lineTo(r.x + a, ry); g.closePath();
    g.fillStyle = "#3a2810"; g.fill(); g.strokeStyle = YELLOW; g.lineWidth = 1; g.stroke();
    g.save(); g.clip();
    for (let k = -12; k < 12; k++) { g.fillStyle = k % 2 ? "rgba(255,212,0,0.85)" : "rgba(0,0,0,0.8)"; g.beginPath(); const x = r.x + k * 6; g.moveTo(x, ry); g.lineTo(x + 6, ry); g.lineTo(x + 6 + hgt, ry - hgt); g.lineTo(x + hgt, ry - hgt); g.closePath(); if (Math.abs(x - r.x) > t - 2) g.fill(); }
    g.restore();
    g.fillStyle = "rgba(0,0,0,0.45)"; g.fillRect(r.x - a, ry, a * 2, 2);
  }

  /* ---------- skyway (baked strip: deck, pillars, lamps, ramp, sign) ---------- */
  function bakeSkyway() {
    const top = L.skyY - 14;
    const bottomY = L.ramp ? L.ramp.y1 + 6 : L.hz + 2;
    return bake(w, bottomY - top, function (g, ww) {
      const dy = 14; /* deck top in local px */
      const ground = L.hz - top;
      /* pillars */
      for (let x = 30; x < ww; x += isMobile ? 70 : 110) {
        g.fillStyle = "#0b0a0e"; g.fillRect(x - 3, dy + 5, 6, ground - dy - 5);
        g.fillStyle = "rgba(255,212,0,0.18)"; g.fillRect(x - 3, dy + 5, 1, ground - dy - 5);
      }
      /* deck */
      g.fillStyle = "#141318"; g.fillRect(0, dy, ww, 6);
      g.fillStyle = "rgba(255,212,0,0.55)"; g.fillRect(0, dy, ww, 1);
      g.fillStyle = "rgba(255,212,0,0.2)"; g.fillRect(0, dy + 5, ww, 1);
      /* rail ticks */
      g.fillStyle = "rgba(255,212,0,0.25)";
      for (let x = 0; x < ww; x += 6) g.fillRect(x, dy - 3, 1, 3);
      g.fillRect(0, dy - 3, ww, 0.8);
      /* lamps */
      for (let x = 60; x < ww; x += isMobile ? 90 : 140) {
        g.fillStyle = "rgba(255,212,0,0.35)"; g.fillRect(x, dy - 11, 1, 11);
        g.fillStyle = "#FFF3B0"; g.fillRect(x - 1, dy - 12, 4, 1.6);
      }
      /* on/off ramp down to Back Street (desktop) */
      if (L.ramp) {
        const R = L.ramp, x0 = R.x0, y0 = dy, x1 = R.x1, y1 = R.y1 - top;
        g.beginPath(); g.moveTo(x0 - 40, y0); g.lineTo(x0, y0); g.lineTo(x1, y1 - 6); g.lineTo(x1, y1); g.lineTo(x0 - 10, y0 + 6); g.lineTo(x0 - 40, y0 + 6); g.closePath();
        g.fillStyle = "#121116"; g.fill();
        g.strokeStyle = "rgba(255,212,0,0.55)"; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x0 - 40, y0); g.lineTo(x0, y0); g.lineTo(x1, y1 - 6); g.stroke();
        g.strokeStyle = "rgba(255,212,0,0.2)";
        g.beginPath(); g.moveTo(x0 - 10, y0 + 6); g.lineTo(x1, y1); g.stroke();
        for (let k = 1; k < 4; k++) { const t = k / 4, px = lerp(x0, x1, t), py = lerp(y0 + 6, y1, t); g.fillStyle = "#0b0a0e"; g.fillRect(px - 2, py, 4, Math.max(0, lerp(ground, y1, t) - py)); }
      }
      /* sign gantry */
      const sx = isMobile ? ww * 0.5 : ww * 0.62;
      g.fillStyle = "rgba(255,212,0,0.35)"; g.fillRect(sx - 30, dy - 14, 1, 14); g.fillRect(sx + 30, dy - 14, 1, 14);
      g.fillStyle = "#050505"; g.fillRect(sx - 34, dy - 24, 68, 11);
      g.strokeStyle = YELLOW; g.lineWidth = 0.8; g.strokeRect(sx - 34, dy - 24, 68, 11);
      g.fillStyle = YELLOW; g.font = "700 6.5px ui-monospace, monospace"; g.textAlign = "center"; g.fillText("SKYWAY · TO MARS →", sx, dy - 16.4);
    }, Math.min(dpr, 1.5));
  }

  /* ---------- truck helpers ---------- */
  function truckScale() { return isMobile ? 0.62 : clamp(L.k, 0.7, 1); }
  function tScaleAt(y) { return truckScale() * depthAt(L, y); }
  function laneY(dir, road) {
    if (road === "back") return dir > 0 ? L.backY + L.backHalf * 0.42 : L.backY - L.backHalf * 0.3;
    return dir > 0 ? L.ry + 12 : L.ry - 10;
  }
  function newTruck(road, x, dir, parade) {
    const tr = { road: road, dir: dir, x: x, y: laneY(dir, road), speed: parade ? 70 : rand(90, 170), parade: !!parade, stop: 0, charged: false, honk: rand(3, 10),
      off: null, z: 0, vz: 0, pitch: 0, alpha: 1, cool: rand(1, 5), seed: rand(0, 99), s: 1, av: null, air: false, forceOff: false, react: 0, dustT: 0, trackT: 0 };
    trucks.push(tr); return tr;
  }
  function spawnTruck(parade, x, dir) {
    dir = dir || (chance(0.5) ? 1 : -1);
    return newTruck("main", x !== undefined ? x : (dir > 0 ? -140 : w + 140), dir, parade);
  }
  function spawnAvTruck(av, dir, y) {
    const tr = newTruck("av", 0, dir, false);
    tr.av = av; tr.y = y !== undefined ? y : (dir > 0 ? L.backY + 2 : h + 50); tr.speed = rand(70, 120);
    tr.alpha = dir > 0 ? 0 : 1;
    return tr;
  }
  function populateRoads() {
    trucks.length = 0; sky.length = 0; dust.length = 0;
    const nm = lite ? 3 : 5, nb = lite ? 2 : 3;
    for (let i = 0; i < nm; i++) spawnTruck(false, rand(0, w));
    for (let i = 0; i < nb; i++) newTruck("back", rand(0, w), chance(0.5) ? 1 : -1, false);
    for (let i = 0; i < L.avs.length; i++) spawnAvTruck(L.avs[i], chance(0.5) ? 1 : -1, rand(L.backY + 30, h - 80));
    const ns = lite ? 4 : 7;
    for (let i = 0; i < ns; i++) sky.push(newSky(rand(0, w)));
    seedChargers();
  }
  function counts() {
    const c = { main: 0, back: 0, av: 0, off: 0 };
    for (let i = 0; i < trucks.length; i++) { const t = trucks[i]; if (t.parade || t.chg) continue; if (t.off) c.off++; c[t.road]++; }
    return c;
  }

  /* ---------- traffic lights (one per Main/avenue intersection) ---------- */
  function sigPhase(i) { return (signalT + i * 4.3) % 11; }
  function mainGo(i) { return sigPhase(i) < 6.5; }
  function avGo(i) { const p = sigPhase(i); return p >= 7 && p < 10.5; }
  function sigColor(go, yellow) { return yellow ? YELLOW : go ? "#39ff88" : "#ff3b3b"; }

  /* ---------- off-road runs ---------- */
  function lotPlan(tr, l) {
    const dir = tr.dir, s = tScaleAt(l.ramp.y), r = l.ramp;
    const ly = laneY(dir, tr.road);
    const p1 = { x: r.x - dir * (r.rw + 40 * s + 10), y: r.y };
    const entryX = p1.x - dir * (70 + 30 * s);
    const p3 = { x: r.x + dir * (r.rw + 70 * s), y: r.y };
    const p4 = { x: p3.x + dir * 40, y: lerp(r.y, ly, 0.55) };
    const p5 = { x: p4.x + dir * 50, y: ly, rejoin: true };
    return { entryX: entryX, pts: [{ x: entryX + dir * 34, y: lerp(ly, r.y, 0.35) }, p1, { x: r.x - dir * r.rw * 0.35, y: r.y, takeoff: true }, p3, p4, p5], lot: l };
  }
  function tryOffroad(tr, prevX) {
    if (tr.parade || tr.off || tr.road === "av") return;
    if (tr.cool > 0 && !tr.forceOff) return;
    const c = counts(), cap = lite ? 1 : 2;
    const overdue = time - lastOffT > 9;
    for (let i = 0; i < L.lots.length; i++) {
      const l = L.lots[i]; if (l.roads.indexOf(tr.road) < 0) continue;
      const plan = lotPlan(tr, l);
      if ((prevX - plan.entryX) * tr.dir < 0 && (tr.x - plan.entryX) * tr.dir >= 0) {
        if (plan.pts[5].x < -60 || plan.pts[5].x > w + 60) continue;
        const go = tr.forceOff || tr.rally || (c.off < cap && (overdue || chance(0.45)));
        if (!go) { tr.cool = 2; return; }
        tr.off = plan; tr.offI = 0; tr.forceOff = false; tr.offSpeed = Math.max(tr.speed, 150) * 1.12; lastOffT = time;
        if (chance(0.5)) sayAt(tr.x, tr.y - 44 * tr.s, pick(["SEND IT!", "OFF-ROAD!", "HOLD MY TOAST", "4x4 MODE"]), 1.4);
        sfx("honk");
        return;
      }
    }
  }
  function puff(x, y, n, spread, up) {
    const cap = lite ? 70 : 150;
    for (let i = 0; i < n && dust.length < cap; i++) {
      dust.push({ x: x + rand(-spread, spread), y: y + rand(-3, 2), vx: rand(-34, 34), vy: -rand(5, up || 30), r: rand(5, 11), gr: rand(18, 38), life: rand(0.7, 1.4), max: 1.4 });
    }
  }
  function stampTrack(tr) {
    if (!groundCanvas || !inLot(tr.x, tr.y)) return;
    const g = groundCanvas.getContext("2d"), s = tr.s;
    g.fillStyle = "rgba(0,0,0,0.28)";
    g.fillRect(tr.x - tr.dir * 34 * s - 2, tr.y - L.hz - 1.2, 4, 1.6);
    g.fillRect(tr.x + tr.dir * 30 * s - 2, tr.y - L.hz - 1.2, 4, 1.6);
  }
  function landed(tr) {
    const s = tr.s;
    puff(tr.x, tr.y, lite ? 10 : 18, 40 * s, 50);
    rings.push({ x: tr.x, y: tr.y, r: 8, life: 0.6, max: 0.6, sp: 220 });
    burst(tr.x, tr.y - 6, 8, "#E8C15A");
    sfx("kick");
    if (chance(0.55)) sayAt(tr.x, tr.y - 50 * s, pick(["STUCK IT!", "AIR TIME!", "CYBER JUMP!", "STAINLESS!"]), 1.2);
    for (let i = 0; i < citizens.length; i++) { const c = citizens[i]; if (c.state === "inside" || c.family) continue; const d = dist(c.x, c.y, tr.x, tr.y); if (d < 170 && c.z === 0) { c.vz = rand(120, 200) * c.sc; if (d < 120 && chance(0.12)) say(c, pick(["WHOA!", "Send it!", "Cybertruck gang!", "Hooah!"]), 1.4); } }
    for (let i = 0; i < stars.length; i++) { const st = stars[i]; if (dist(st.x, st.y, tr.x, tr.y) < 220 && st.z === 0) { st.vz = 180; if (chance(0.25)) say(st, pick(["SEND IT!", "Hooah!", "Again!"]), 1.4); } }
  }
  function updateOff(tr, dt) {
    const o = tr.off, p = o.pts[tr.offI], s = tr.s;
    const v = tr.offSpeed;
    if (tr.air) {
      tr.vz -= G_TRUCK * dt; tr.z += tr.vz * dt; tr.airT += dt;
      tr.pitch = tr.dir * lerp(-0.3, 0.2, clamp(tr.airT / tr.airDur, 0, 1));
      tr.x += tr.dir * v * dt;
      if ((tr.x - p.x) * tr.dir > 0 && tr.offI < o.pts.length - 1) tr.offI++;
      if (tr.z <= 0 && tr.vz < 0) { tr.z = 0; tr.vz = 0; tr.air = false; landed(tr); }
      return;
    }
    const dx = p.x - tr.x, dy = p.y - tr.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    const step = Math.min(d, v * dt);
    tr.x += dx / d * step; tr.y += dy / d * step;
    /* climbing the ramp */
    const r = o.lot.ramp;
    let climb = 0;
    if (p.takeoff) climb = r.h * clamp(1 - Math.abs(tr.x - p.x) / (r.rw * 0.65), 0, 1);
    const onDirt = inLot(tr.x, tr.y, 6);
    const bump = onDirt ? Math.abs(Math.sin(time * 22 + tr.seed)) * 1.6 * s : 0;
    tr.z = climb + bump;
    const tilt = clamp(dy / d, -1, 1) * 0.12 * tr.dir + (p.takeoff && climb > 0 ? -0.28 * tr.dir : 0) + (onDirt ? Math.sin(time * 17 + tr.seed) * 0.035 : 0);
    tr.pitch = lerp(tr.pitch, tilt, Math.min(1, dt * 10));
    if (onDirt) {
      tr.dustT -= dt; if (tr.dustT <= 0) { tr.dustT = lite ? 0.05 : 0.03; puff(tr.x - tr.dir * 36 * s, tr.y, 1, 4, 26); dust[dust.length - 1] && (dust[dust.length - 1].vx = -tr.dir * rand(30, 70)); }
      tr.trackT -= dt; if (tr.trackT <= 0) { tr.trackT = 0.04; stampTrack(tr); }
    }
    /* scare walkers in the way */
    tr.react -= dt;
    if (tr.react <= 0) {
      tr.react = 0.2;
      for (let i = 0; i < citizens.length; i++) { const c = citizens[i]; if (c.state === "inside" || c.family || c.z > 0) continue; if (Math.abs(c.x - (tr.x + tr.dir * 30 * s)) < 36 * s && Math.abs(c.y - tr.y) < 18) { c.vz = 210 * c.sc; if (chance(0.2)) say(c, pick(["WHOA!", "Watch the crumbs!", "Beep beep!"]), 1.2); } }
    }
    if (step >= d - 0.01) {
      if (p.takeoff) { tr.air = true; tr.z = r.h; tr.vz = isMobile ? 210 : 260; tr.airT = 0; tr.airDur = 2 * tr.vz / G_TRUCK; }
      if (p.rejoin) { tr.off = null; tr.y = laneY(tr.dir, tr.road); tr.z = 0; tr.pitch = 0; tr.cool = rand(5, 12); tr.rally = false; return; }
      tr.offI++;
    }
  }

  /* ---------- update all ground trucks ---------- */
  function updateTrucks(dt) {
    signalT += dt;
    const c0 = counts();
    for (let i = trucks.length - 1; i >= 0; i--) {
      const tr = trucks[i];
      tr.cool -= dt;
      if (tr.alpha < 1) tr.alpha = Math.min(1, tr.alpha + dt * 2.5);
      tr.s = tScaleAt(tr.y);
      if (tr.off) { updateOff(tr, dt); continue; }
      if (tr.chg) { updateCharger(tr, dt); continue; }
      if (tr.pitch) tr.pitch *= Math.max(0, 1 - dt * 8);
      let v = tr.speed;
      if (tr.road === "av") {
        /* avenue: head-on / tail view, perspective speed, obey the light at Main */
        const av = tr.av, d = depthAt(L, tr.y);
        const stopY = tr.dir > 0 ? L.ry - L.mainHalf - 8 : L.ry + L.mainHalf + 8;
        const gap = (stopY - tr.y) * tr.dir;
        if (!avGo(av.i) && gap > -2 && gap < 34) v = 0;
        for (let j = 0; j < trucks.length; j++) { const o = trucks[j]; if (o !== tr && o.road === "av" && o.av === av && o.dir === tr.dir && !o.off) { const g2 = (o.y - tr.y) * tr.dir; if (g2 > 0 && g2 < 34 * d) v = Math.min(v, 0); } }
        tr.y += tr.dir * v * dt * 0.55 * d;
        tr.x = avX(av, tr.y) - tr.dir * avHalf(tr.y) * 0.5;
        if (tr.dir < 0 && tr.y <= L.backY + 3) { /* turn onto Back Street */
          tr.road = "back"; tr.dir = chance(0.5) ? 1 : -1; tr.y = laneY(tr.dir, "back"); tr.av = null; tr.speed = rand(90, 150); tr.cool = 2;
        } else if (tr.dir > 0 && tr.y > h + 60) trucks.splice(i, 1);
        continue;
      }
      if (tr.road === "main") {
        for (let j = 0; j < citizens.length; j++) { const c = citizens[j]; if (c.crossing && Math.abs(c.y - tr.y) < 26 && (c.x - tr.x) * tr.dir > 0 && (c.x - tr.x) * tr.dir < 120) { v = 0; break; } }
        if (!tr.parade) for (let k = 0; k < L.avs.length; k++) {
          const av = L.avs[k]; if (mainGo(k)) continue;
          const stopX = av.ax - tr.dir * (avHalf(L.ry) + 10 + 60 * tr.s), gap = (stopX - tr.x) * tr.dir;
          if (gap > -2 && gap < 40) v = 0;
        }
      }
      if (tr.stop > 0) { tr.stop -= dt; v = 0; if (chance(dt * 10)) burst(tr.x + rand(-20, 20), tr.y - 20, 2, "#fff"); }
      for (let j = 0; j < trucks.length; j++) { const o = trucks[j]; if (o !== tr && o.road === tr.road && o.dir === tr.dir && !o.off && !o.chg) { const gap = (o.x - tr.x) * tr.dir; if (gap > 0 && gap < 118 * tr.s) v = Math.min(v, (o.stop > 0 || o.speed === 0) ? 0 : o.speed * 0.9); } }
      tr.curV = v;
      const prevX = tr.x;
      tr.x += tr.dir * v * dt * (tr.road === "back" ? 0.8 : 1);
      tr.honk -= dt;
      if (tr.parade && tr.honk <= 0) { tr.honk = rand(1.5, 4); if (tr.x > 20 && tr.x < w - 20) sayAt(tr.x, tr.y - 40 * tr.s, "HONK", 1); sfx("honk"); }
      tryCharge(tr, prevX);
      if (!tr.chg) tryOffroad(tr, prevX);
      /* Back Street: sometimes turn down an avenue, or take the ramp up to the Skyway */
      if (tr.road === "back" && !tr.off && !tr.parade && tr.cool <= 0) {
        for (let k = 0; k < L.avs.length; k++) {
          const ax = avX(L.avs[k], L.backY);
          if ((prevX - ax) * tr.dir < 0 && (tr.x - ax) * tr.dir >= 0 && c0.av < (lite ? 2 : 3) && chance(0.3)) { trucks.splice(i, 1); spawnAvTruck(L.avs[k], 1, L.backY + 2).alpha = 1; break; }
        }
        if (trucks[i] === tr && L.ramp && tr.dir < 0 && (prevX - L.ramp.x1) * tr.dir < 0 && (tr.x - L.ramp.x1) * tr.dir >= 0 && chance(0.35)) {
          trucks.splice(i, 1); const sk = newSky(L.ramp.x1); sk.dir = -1; sk.ramp = 1; sk.rampDir = -1; sky.push(sk);
        }
        if (trucks[i] !== tr) continue;
      }
      if ((tr.dir > 0 && tr.x > w + 160) || (tr.dir < 0 && tr.x < -160)) trucks.splice(i, 1);
    }
    const c = counts();
    if (c.main < (lite ? 3 : 5) && chance(dt * 0.9)) spawnTruck(false);
    if (c.back < (lite ? 2 : 3) && chance(dt * 0.7)) { const d = chance(0.5) ? 1 : -1; newTruck("back", d > 0 ? -140 : w + 140, d, false); }
    if (c.av < L.avs.length && chance(dt * 0.3)) spawnAvTruck(pick(L.avs), -1);
  }
  function drawTruck(tr, t) {
    const s = tr.s;
    ctx.globalAlpha = tr.alpha;
    if (tr.road === "av" || tr.front) {
      const img = (tr.front || tr.dir > 0) ? S.truckFront : S.truckBack, ww = 64 * s * 0.72, hh = 48 * s * 0.72;
      ctx.drawImage(S.shadow, tr.x - ww * 0.5, tr.y - 4 * s, ww, 9 * s);
      ctx.drawImage(img, tr.x - ww / 2, tr.y - hh + 3 * s, ww, hh);
      if ((tr.front || tr.dir > 0) && (skyNow.lights > 0.45 || weather.kind)) {
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5 * tr.alpha;
        ctx.drawImage(S.white, tr.x - ww * 0.6, tr.y - hh * 0.5 + 3 * s - hh * 0.16, ww * 1.2, hh * 0.32);
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = 1;
      if (tr.chg) drawChargeFx(tr, t);
      return;
    }
    const img = tr.parade ? (tr.dir > 0 ? S.paradeR : S.paradeL) : (tr.dir > 0 ? S.truckR : S.truckL);
    const ww = 120 * s, hh = 56 * s;
    if ((skyNow.lights > 0.45 || weather.kind) && !tr.air) {
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5 * tr.alpha;
      if (tr.dir > 0) ctx.drawImage(S.cone, tr.x + ww * 0.45, tr.y - tr.z - 22 * s, 130 * s, 40 * s);
      else { ctx.save(); ctx.translate(tr.x - ww * 0.45, tr.y - tr.z - 22 * s); ctx.scale(-1, 1); ctx.drawImage(S.cone, 0, 0, 130 * s, 40 * s); ctx.restore(); }
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = tr.alpha;
    }
    const sh = 1 / (1 + tr.z * 0.02);
    ctx.drawImage(S.shadow, tr.x - ww * 0.45 * sh, tr.y - 4 * s, ww * 0.9 * sh, 10 * s);
    if (tr.pitch || tr.z) {
      ctx.save(); ctx.translate(tr.x, tr.y - tr.z); ctx.rotate(tr.pitch); ctx.drawImage(img, -ww / 2, -hh + 4 * s, ww, hh); ctx.restore();
    } else ctx.drawImage(img, tr.x - ww / 2, tr.y - hh + 4 * s, ww, hh);
    if (tr.parade) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 10 + tr.x * 0.05); ctx.drawImage(S.glow, tr.x - 30 * s, tr.y - 30 * s, 60 * s, 40 * s); ctx.globalCompositeOperation = "source-over"; }
    ctx.globalAlpha = 1;
    if (tr.stop > 0) { ctx.strokeStyle = YELLOW; ctx.lineWidth = 1.5; ctx.beginPath(); const bx = tr.x, byy = tr.y - 34 * s; ctx.moveTo(bx - 3, byy - 8); ctx.lineTo(bx + 2, byy - 1); ctx.lineTo(bx - 2, byy - 1); ctx.lineTo(bx + 3, byy + 7); ctx.stroke(); }
  }
  function updateDrawDust(dt) {
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i]; d.life -= dt; if (d.life <= 0) { dust.splice(i, 1); continue; }
      d.x += d.vx * dt; d.y += d.vy * dt; d.vy *= 0.97; d.vx *= 0.97; d.r += d.gr * dt;
      ctx.globalAlpha = clamp(d.life / d.max, 0, 1);
      ctx.drawImage(S.dust, d.x - d.r, d.y - d.r, d.r * 2, d.r * 2);
    }
    ctx.globalAlpha = 1;
  }
  function truckAt(x, y) {
    for (let i = trucks.length - 1; i >= 0; i--) { const t = trucks[i], s = t.s, hw = (t.road === "av" ? 26 : 58) * s, hh = (t.road === "av" ? 36 : 40) * s; if (x > t.x - hw && x < t.x + hw && y > t.y - t.z - hh && y < t.y + 4) return t; }
    return null;
  }
  function tapTruck(tr) {
    sayAt(tr.x, tr.y - 46 * tr.s, "HONK!", 1.2); sfx("honk");
    if (!tr.parade && !tr.off && tr.road !== "av") { tr.forceOff = true; tr.cool = 0; logEvent("That Cybertruck is heading off-road"); }
    else if (tr.off && !tr.air && tr.z < 2) { tr.vz = 160; tr.air = true; tr.airT = 0; tr.airDur = 2 * 160 / G_TRUCK; }
  }
  function startRally() {
    const n = lite ? 1 : 3;
    const lots = L.lots.slice().sort(function () { return Math.random() - 0.5; }).slice(0, n);
    for (let i = 0; i < lots.length; i++) {
      const l = lots[i], road = l.roads.length > 1 && chance(0.4) ? "back" : "main";
      let dir = chance(0.5) ? 1 : -1;
      const probe = { dir: dir, road: road }; let plan = lotPlan(probe, l);
      if (plan.pts[5].x < -60 || plan.pts[5].x > w + 60) { dir = -dir; probe.dir = dir; plan = lotPlan(probe, l); }
      const x = dir > 0 ? -130 : w + 130;
      const tr = newTruck(road, x, dir, false); tr.rally = true; tr.forceOff = true; tr.speed = rand(150, 180); tr.alpha = 1;
    }
    setBanner(S.neon.rally, 6); logEvent("Cybertruck rally: the dirt lot is open"); sfx("honk");
  }

  /* ---------- Skyway traffic (tiny trucks behind the buildings, plus the ramp) ---------- */
  function newSky(x) { const dir = chance(0.5) ? 1 : -1; return { x: x !== undefined ? x : (dir > 0 ? -40 : w + 40), dir: dir, sp: rand(45, 85), ramp: 0, rampDir: 0 }; }
  function skyScale() { return isMobile ? 0.17 : 0.24; }
  function updateDrawSky(dt) {
    const want = lite ? 4 : 7, sc0 = skyScale();
    const night = skyNow.lights > 0.45;
    let n = 0;
    for (let i = sky.length - 1; i >= 0; i--) {
      const k = sky[i];
      let x, y, sc, dir = k.dir;
      if (k.ramp) {
        /* rampDir +1: Skyway -> Back Street; -1: Back Street -> Skyway */
        k.ramp += dt / 2.4;
        const R = L.ramp, t = k.rampDir > 0 ? clamp(k.ramp - 1, 0, 1) : clamp(1 - (k.ramp - 1), 0, 1);
        x = lerp(R.x0, R.x1, t); y = lerp(R.y0 - 2, R.y1, t); sc = lerp(sc0, tScaleAt(L.backY) * 0.98, t);
        dir = k.rampDir > 0 ? 1 : -1;
        if (k.ramp >= 2) {
          sky.splice(i, 1);
          if (k.rampDir > 0) { const tr = newTruck("back", R.x1, 1, false); tr.cool = 3; }
          else { const s2 = newSky(R.x0); s2.dir = -1; sky.push(s2); }
          continue;
        }
      } else {
        n++;
        k.x += k.dir * k.sp * dt;
        x = k.x; y = L.skyY - 1 + (k.dir > 0 ? 2.5 : 0); sc = sc0;
        if (L.ramp && k.dir > 0 && Math.abs(k.x - L.ramp.x0) < k.sp * dt + 0.5 && counts().back < 4 && chance(0.4)) { k.ramp = 1; k.rampDir = 1; }
        if (k.x > w + 50 || k.x < -50) { sky.splice(i, 1); continue; }
      }
      const img = dir > 0 ? S.truckR : S.truckL, ww = 120 * sc, hh = 56 * sc;
      ctx.drawImage(img, x - ww / 2, y - hh + 4 * sc, ww, hh);
      if (night) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.8; ctx.drawImage(S.white, x + dir * ww * 0.46 - 5, y - hh * 0.45 - 5, 10, 10); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }
    }
    if (n < want && chance(dt * 0.8)) sky.push(newSky());
  }

  /* ---------- Arcade Stars + visiting enemies, all chilling ---------- */
  const ROSTER = [
  {
    "id": "sk_glitch",
    "name": "THE GLITCH",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_pale",
    "name": "PALE KING",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_toasty",
    "name": "TOASTY COTY",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "star",
    "lines": [
      "Totality.",
      "Hooah!",
      "No signal, no problem"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_blankey",
    "name": "YELLOW BLANKEY",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "star",
    "lines": [
      "Cozy mode",
      "Synthwave hours"
    ],
    "haunt": "home"
  },
  {
    "id": "sk_nit",
    "name": "NIT",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_fat",
    "name": "FAT COTY",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "star",
    "lines": [
      "Feed me!",
      "Motor mode!",
      "Snack run"
    ],
    "haunt": "merch"
  },
  {
    "id": "sk_triggered",
    "name": "TRIGGERED COTY",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "star",
    "lines": [
      "MELTDOWN!",
      "Who burnt my toast?"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_gemsilver",
    "name": "SILVER GEM SKULL",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_ember",
    "name": "HORNED EMBER SKULL",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_gembronze",
    "name": "BRONZE GEM SKULL",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_hive",
    "name": "HIVE SKULL",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_watcher",
    "name": "HATE WATCHER",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_minion",
    "name": "MINION",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_winged",
    "name": "WINGED CHROME",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_burnt",
    "name": "BURNT TOAST",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 0.82,
    "role": "star",
    "lines": [
      "BURNT.",
      "Smells like smoke"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_rosecrown",
    "name": "ROSE QUARTZ CROWN",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_moonling",
    "name": "MOONLING",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_cscream",
    "name": "CHROME SCREAMER",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_antenna",
    "name": "ANTENNA SKULL",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_pyrite",
    "name": "PYRITE CLUSTER",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_skull",
    "name": "CORRUPTED SKULL",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_toaster",
    "name": "GLITCH TOASTER",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 0.82,
    "role": "star",
    "lines": [
      "*bzzt*",
      "Toast incoming"
    ],
    "haunt": "hq"
  },
  {
    "id": "sk_totem",
    "name": "SEE-NO TOTEM",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_bomber",
    "name": "BUTTER BOMBER",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 0.82,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_crumbling",
    "name": "CRUMBLING",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 0.7,
    "role": "star",
    "lines": [
      "CRUMBS!",
      "NIBBLE"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_hivelet",
    "name": "HIVELET",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 0.7,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_mimic",
    "name": "MIMIC CHEST",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 0.82,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_fakecrew",
    "name": "FAKE CREW",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_twoface",
    "name": "TWO-FACE CHROME",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_gemcrystal",
    "name": "CRYSTAL GEM SKULL",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_nugget",
    "name": "NUGGET",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 0.7,
    "role": "star",
    "lines": [
      "Nug life"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_colacan",
    "name": "SHAKEN COLA",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_clone",
    "name": "WHICH ONE IS REAL?",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_glitchling",
    "name": "GLITCHLING",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_hallu",
    "name": "HALLUCINATION",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "sk_gemblack",
    "name": "ONYX GEM SKULL",
    "game": "No Signal Skullz",
    "pix": 0,
    "h": 1.0,
    "role": "enemy",
    "lines": [
      "Just chilling",
      "No signal, no rush",
      "Off duty"
    ],
    "haunt": "signal"
  },
  {
    "id": "tb_toasty",
    "name": "MR. TOASTY",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.82,
    "role": "star",
    "lines": [
      "Stay toasty!",
      "Free the bros!",
      "Toast-rocket ready"
    ],
    "haunt": "artcade"
  },
  {
    "id": "tb_breadlord",
    "name": "BREADLORD JR.",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.82,
    "role": "star",
    "lines": [
      "Pay the Breadlord",
      "IOU one loaf"
    ],
    "haunt": "diner"
  },
  {
    "id": "tb_skelly",
    "name": "TOASTER TRUCK SKELETON",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.82,
    "role": "star",
    "lines": [
      "Truck-ram dash!"
    ],
    "haunt": "diner"
  },
  {
    "id": "tb_screamer",
    "name": "CHROME SCREAMER",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.82,
    "role": "star",
    "lines": [
      "AAAAH!"
    ],
    "haunt": "diner"
  },
  {
    "id": "tb_cal",
    "name": "CAL THE REPAIRMAN",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.82,
    "role": "star",
    "lines": [
      "I can fix that"
    ],
    "haunt": "diner"
  },
  {
    "id": "tb_skulrz",
    "name": "SKULRZ",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.82,
    "role": "star",
    "lines": [
      "Rattle on"
    ],
    "haunt": "diner"
  },
  {
    "id": "tb_acid",
    "name": "ACID",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.82,
    "role": "star",
    "lines": [
      "Long shot"
    ],
    "haunt": "diner"
  },
  {
    "id": "tb_toast",
    "name": "TOAST",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.7,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "tb_glitch",
    "name": "GLITCH",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.7,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "tb_antenna",
    "name": "ANTENNA",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "tb_bomber",
    "name": "BOMBER",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.7,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "tb_mimic",
    "name": "MIMIC",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.7,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "tb_crumb",
    "name": "CRUMB",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.55,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "tb_skel",
    "name": "SKELETON",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "pit_jamskull",
    "name": "JAM SKULL",
    "game": "Toaster Pit",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Out of the pit",
      "Breathing room",
      "Just hanging"
    ],
    "haunt": "diner"
  },
  {
    "id": "pit_butterskull",
    "name": "BUTTER SKULL",
    "game": "Toaster Pit",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Out of the pit",
      "Breathing room",
      "Just hanging"
    ],
    "haunt": "diner"
  },
  {
    "id": "pit_rubber",
    "name": "RUBBER SKULL",
    "game": "Toaster Pit",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Out of the pit",
      "Breathing room",
      "Just hanging"
    ],
    "haunt": "diner"
  },
  {
    "id": "pit_goon",
    "name": "CRUST GOON",
    "game": "Toaster Pit",
    "pix": 1,
    "h": 0.82,
    "role": "enemy",
    "lines": [
      "Out of the pit",
      "Breathing room",
      "Just hanging"
    ],
    "haunt": "diner"
  },
  {
    "id": "pit_breadlord",
    "name": "BREADLORD",
    "game": "Toaster Pit",
    "pix": 0,
    "h": 0.82,
    "role": "enemy",
    "lines": [
      "Out of the pit",
      "Breathing room",
      "Just hanging"
    ],
    "haunt": "diner"
  },
  {
    "id": "dn_bagel",
    "name": "BAGEL",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.7,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "dn_cook",
    "name": "SHORT-ORDER COOK",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.82,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "dn_crouton",
    "name": "CROUTON",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.62,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "dn_crumbit",
    "name": "CRUMBIT",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.55,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "dn_ghost",
    "name": "DINER GHOST",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "dn_knight",
    "name": "FORK KNIGHT",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.85,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "dn_mold",
    "name": "MOLD",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.62,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "dn_popper",
    "name": "POPPER",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.7,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "dn_rat",
    "name": "DINER RAT",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.5,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "bb_bat",
    "name": "BUTTER BAT",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.62,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "bb_buzz",
    "name": "BUZZ",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.55,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "bb_foil",
    "name": "FOIL PUPPET",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "bb_ghoul",
    "name": "GHOUL",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.82,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "bb_gremlin",
    "name": "GREMLIN",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.7,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "bb_slime",
    "name": "SLIME",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.55,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "bb_snake",
    "name": "CORD SNAKE",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.55,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "tc_bblob",
    "name": "BUTTER BLOB",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.62,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "tc_fbun",
    "name": "FUSE BUN",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.62,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "tc_glitchl",
    "name": "GLITCHLING",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.62,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "tc_rtoast",
    "name": "RAGE TOAST",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.7,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "tc_shard",
    "name": "SHARD CUB",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.55,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "tc_sskull",
    "name": "STATIC SKULL",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.7,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "ar_crab",
    "name": "CLAW CRAB",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.62,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "ar_minifig",
    "name": "MINI-FIG",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.7,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "ar_sghost",
    "name": "SCREEN GHOST",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.7,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "fd_pest",
    "name": "PEST",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.5,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "bt_punk",
    "name": "TOAST PUNK",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "ms_drone",
    "name": "TOAST DRONE",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.55,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "ms_crawl",
    "name": "MOON CRAWLER",
    "game": "Toasty Bros",
    "pix": 1,
    "h": 0.5,
    "role": "enemy",
    "lines": [
      "Taking a break",
      "Nice bricks",
      "Off the clock"
    ],
    "haunt": "diner"
  },
  {
    "id": "cr_glitchling",
    "name": "GLITCHLING",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_slop",
    "name": "SLOP BOT",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_watcher",
    "name": "HATE WATCHER",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_ragetoaster",
    "name": "RAGE TOASTER",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_unfollow",
    "name": "UNFOLLOWER",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_lurker",
    "name": "LINK LURKER",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_nugget",
    "name": "NUGGET",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_replyguy",
    "name": "REPLY GUY",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_popup",
    "name": "POP-UP AD",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_lint",
    "name": "LINT BUNNY",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_sock",
    "name": "SOCK PUPPET",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_drone",
    "name": "TOAST DRONE",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_fork",
    "name": "FORK KNIGHT",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_bomber",
    "name": "FUSE BUN",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_heavy",
    "name": "HEAVY LOAF",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_bee",
    "name": "HEX BEE",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_shardling",
    "name": "SHARD CUB",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_burntend",
    "name": "BURNT END",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_butterblob",
    "name": "BUTTER BLOB",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_staticskull",
    "name": "STATIC SKULL",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_spambot",
    "name": "SPAM BOT",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_doomscroll",
    "name": "DOOMSCROLLER",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_jamjar",
    "name": "JAM JAR",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_ratiowraith",
    "name": "RATIO WRAITH",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_crumbswarm",
    "name": "CRUMB SWARM",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_crumbfly",
    "name": "CRUMB FLY",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cr_crumbmini",
    "name": "CRUMB BIT",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.9,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_cyborg",
    "name": "RED-EYE CHROME",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_stogie",
    "name": "RED STOGIE",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_hive",
    "name": "HEXCOMB",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_facet",
    "name": "BLACK CUT",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_flame",
    "name": "SILVER BLAZE",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_winged",
    "name": "GILDED WINGS",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_totem",
    "name": "NO-EVIL TOTEM",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_mirror",
    "name": "BLACK MIRROR",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_scream",
    "name": "THE CHROME SCREAMER",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_quartz",
    "name": "THE QUARTZ KING",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_kettle",
    "name": "THE WHISTLING KETTLE",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_notif",
    "name": "PUSH NOTIF",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_modem",
    "name": "THE HANDSHAKE",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_snow",
    "name": "DEAD AIR",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_doppel",
    "name": "YOUR OWN STATIC",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_buffer",
    "name": "THE BUFFERING WHEEL",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cm_pyrite",
    "name": "PYRITE KING",
    "game": "Mr. Toasty's Crypt",
    "pix": 0,
    "h": 0.72,
    "role": "enemy",
    "lines": [
      "Crypt's closed",
      "Torch is nice",
      "Wandering peacefully"
    ],
    "haunt": "crypt"
  },
  {
    "id": "cd_crust_gremlin",
    "name": "CRUST GREMLIN",
    "game": "Crumb Dungeon",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Dungeon break",
      "Crumbs on the plaza",
      "Off the clock"
    ],
    "haunt": "merch"
  },
  {
    "id": "cd_butter_slime",
    "name": "BUTTER SLIME",
    "game": "Crumb Dungeon",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Dungeon break",
      "Crumbs on the plaza",
      "Off the clock"
    ],
    "haunt": "merch"
  },
  {
    "id": "cd_fork_ghoul",
    "name": "FORK GHOUL",
    "game": "Crumb Dungeon",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Dungeon break",
      "Crumbs on the plaza",
      "Off the clock"
    ],
    "haunt": "merch"
  },
  {
    "id": "cd_burnt_bagel_bat",
    "name": "BURNT BAGEL BAT",
    "game": "Crumb Dungeon",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Dungeon break",
      "Crumbs on the plaza",
      "Off the clock"
    ],
    "haunt": "merch"
  },
  {
    "id": "cd_cord_snake",
    "name": "CORD SNAKE",
    "game": "Crumb Dungeon",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Dungeon break",
      "Crumbs on the plaza",
      "Off the clock"
    ],
    "haunt": "merch"
  },
  {
    "id": "cd_chrome_screamer",
    "name": "CHROME SCREAMER",
    "game": "Crumb Dungeon",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Dungeon break",
      "Crumbs on the plaza",
      "Off the clock"
    ],
    "haunt": "merch"
  },
  {
    "id": "cd_hive_skull",
    "name": "HIVE SKULL",
    "game": "Crumb Dungeon",
    "pix": 1,
    "h": 0.78,
    "role": "enemy",
    "lines": [
      "Dungeon break",
      "Crumbs on the plaza",
      "Off the clock"
    ],
    "haunt": "merch"
  }
];
  const CHILL_LINES = {
    "No Signal Skullz": ["Just chilling", "No signal, no rush", "Off duty"],
    "Toasty Bros": ["Taking a break", "Nice bricks", "Off the clock"],
    "Mr. Toasty's Crypt": ["Crypt's closed", "Torch is nice", "Wandering peacefully"],
    "Toaster Pit": ["Out of the pit", "Breathing room", "Just hanging"],
    "Crumb Dungeon": ["Dungeon break", "Crumbs on the plaza", "Off the clock"]
  };
  function starTarget() {
    const base = isMobile ? 12 : (lite ? 16 : 26);
    const cut = quality >= 2 ? (isMobile ? 4 : 8) : quality >= 1 ? (isMobile ? 2 : 4) : 0;
    return Math.max(isMobile ? 7 : 12, base - cut);
  }
  function starSpot(st) {
    for (let k = 0; k < 6; k++) {
      let p;
      const r = Math.random();
      const haunt = st && st.r && (st.r.haunt || null);
      if (haunt && r < 0.35 && byId(haunt)) { const b = byId(haunt); p = { x: b.doorX + rand(-44, 44), y: b.doorY + rand(12, 32) }; }
      else if (r < 0.5) { const pl = L.plaza; p = { x: pl.x + rand(-140, 140) * (isMobile ? 0.6 : 1), y: pl.y + rand(-16, 20) }; }
      else p = randomSpot();
      p.x = clamp(p.x, 20, w - 20);
      if (!inLot(p.x, p.y, 4) && Math.abs(p.y - L.ry) > L.mainHalf + 6 && Math.abs(p.y - L.backY) > L.backHalf + 4) return p;
    }
    return randomSpot(L.regions[0]);
  }
  function populateStars() {
    stars.length = 0;
    const ready = ROSTER.filter(function (r) { return ATLAS[r.id] && ((r.pix && ATLAS[r.id].stand) || ATLAS[r.id].idle); });
    const must = ["tb_toasty", "sk_fat", "sk_toasty", "sk_blankey", "sk_triggered"];
    const byIdR = {}; for (let i = 0; i < ready.length; i++) byIdR[ready[i].id] = ready[i];
    const list = [];
    const used = {};
    function take(r) { if (r && !used[r.id]) { used[r.id] = 1; list.push(r); } }
    for (let i = 0; i < must.length; i++) take(byIdR[must[i]]);
    /* at least one enemy from each sourced game */
    const games = ["No Signal Skullz", "Toasty Bros", "Mr. Toasty's Crypt", "Toaster Pit", "Crumb Dungeon"];
    for (let g = 0; g < games.length; g++) {
      const pool = ready.filter(function (r) { return r.role === "enemy" && r.game === games[g] && !used[r.id]; });
      if (pool.length) take(pick(pool));
    }
    const rest = ready.filter(function (r) { return !used[r.id]; }).sort(function () { return Math.random() - 0.5; });
    /* keep a mix: leftover official stars first, then enemies */
    const leftoverStars = rest.filter(function (r) { return r.role === "star"; });
    const leftoverEnemies = rest.filter(function (r) { return r.role !== "star"; });
    const mixed = leftoverStars.concat(leftoverEnemies);
    const cap = starTarget();
    for (let i = 0; i < mixed.length && list.length < cap; i++) take(mixed[i]);
    for (let i = 0; i < list.length; i++) addStar(list[i]);
    if (Q.has("tags")) for (let i = 0; i < stars.length; i++) stars[i].tag = 20;
  }
  function addStar(r) {
    if (!r.lines || !r.lines.length) r.lines = CHILL_LINES[r.game] || ["Just chilling"];
    const st = { r: r, x: 0, y: 0, tx: 0, ty: 0, state: "idle", timer: rand(0.5, 4), phase: rand(0, 10), face: chance(0.5) ? 1 : -1, z: 0, vz: 0, tag: 0, glitch: 0.5, sc: 1, H: 50, speed: rand(20, 30), bubble: null, isStar: true, alpha: 1, shelter: false, b: null, goal: null };
    const p = starSpot(st); st.x = st.tx = p.x; st.y = st.ty = p.y;
    const chill = Math.random();
    if (chill < 0.2) { st.state = "sit"; st.timer = rand(6, 14); }
    else if (chill < 0.35) { st.state = "lounge"; st.timer = rand(6, 16); }
    stars.push(st); return st;
  }
  function trimStars() { while (stars.length > starTarget()) { const st = stars.pop(); if (st.bubble) removeBubble(st.bubble); } }
  function updateStars(dt) {
    autoTagT -= dt;
    if (autoTagT <= 0 && stars.length) {
      autoTagT = rand(3.5, 6);
      const pool = stars.filter(function (s) { return s.state !== "inside"; });
      if (pool.length) { const st = pick(pool); st.tag = Math.max(st.tag, 3.4); }
    }
    census.enemies = 0; census.starsOut = 0;
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      if (st.r.role === "enemy") census.enemies++; else census.starsOut++;
      const ds = depthScale(st.y);
      st.H = (isMobile ? 50 : 70) * ds * (st.r.h || 1);
      st.H = Math.min(st.H, isMobile ? 54 : 78);
      const Fsz = ATLAS[st.r.id], fr0 = Fsz && (Fsz.idle || Fsz.stand);
      if (fr0) { const ww = fr0[2] * st.H / fr0[3], maxW = isMobile ? 56 : 80; if (ww > maxW) st.H *= maxW / ww; }
      st.sc = st.H / 44;
      if (st.vz || st.z > 0) { st.vz -= 900 * dt; st.z += st.vz * dt; if (st.z <= 0) { st.z = 0; st.vz = 0; } }
      if (st.tag > 0) st.tag -= dt;
      if (st.glitch > 0) st.glitch -= dt; else if (chance(dt * 0.025)) st.glitch = 0.28;
      st.timer -= dt;
      if (st.state === "inside") {
        census.inside++; if (st.b) st.b.inside++;
        if (st.shelter || weather.kind === "acid") { st.timer = Math.max(st.timer, 0.4); continue; }
        if (st.timer <= 0) { st.state = "exit"; st.timer = 0.45; st.alpha = 0; st.x = st.b ? st.b.doorX + rand(-4, 4) : st.x; st.y = st.b ? st.b.doorY + 2 : st.y; }
        continue;
      }
      if (st.state === "enter") {
        st.alpha = Math.max(0, st.timer / 0.45);
        if (st.timer <= 0) { st.state = "inside"; st.timer = rand(4, 12); st.alpha = 1; if (st.b) st.b.flash = 0.6; }
        continue;
      }
      if (st.state === "exit") {
        st.alpha = 1 - Math.max(0, st.timer / 0.45);
        st.y += dt * 14;
        if (st.timer <= 0) { st.alpha = 1; st.state = "idle"; st.timer = rand(0.4, 1.6); st.goal = null; }
        continue;
      }
      if (st.state === "walk") {
        const dx = st.tx - st.x, dy = st.ty - st.y, d = Math.sqrt(dx * dx + dy * dy);
        const hurry = (st.goal === "shelter" || weather.kind === "acid") ? 1.7 : 1;
        if (d < 3) {
          st.x = st.tx; st.y = st.ty;
          if (st.goal === "shelter") { st.state = "enter"; st.timer = 0.45; }
          else { st.state = chance(0.35) ? (chance(0.5) ? "sit" : "lounge") : "idle"; st.timer = rand(2, 8); if (chance(0.12)) say(st, pick(st.r.lines), 2); }
        } else { const sp = st.speed * ds * hurry; st.x += dx / d * sp * dt; st.y += dy / d * sp * dt * 0.8; st.phase += dt * sp * 0.2; if (Math.abs(dx) > 1) st.face = dx > 0 ? 1 : -1; }
      } else if (st.timer <= 0) {
        if (weather.kind === "acid") continue;
        const p = starSpot(st); st.tx = p.x; st.ty = p.y; st.state = "walk"; st.goal = "wander";
      }
    }
  }
  function starFrame(st) {
    const F = ATLAS[st.r.id];
    if (!F) return [0, 0, 1, 1];
    const stand = F.stand || F.idle || F.walk || F.walk1;
    if (st.state === "walk") {
      if (F.walk1) {
        const k = Math.floor(st.phase * 1.6) % 4;
        return F[k === 0 ? "walk1" : k === 1 ? "walk2" : k === 2 ? "walk3" : "walk2"] || stand;
      }
      return (Math.floor(st.phase * 1.3) % 2 ? (F.walk || stand) : stand);
    }
    return stand;
  }
  function drawStar(st, t) {
    if (!atlasReady || st.state === "inside") return;
    const f = starFrame(st); if (!f) return;
    const H = st.H, W = f[2] * H / f[3];
    const walking = st.state === "walk";
    const sit = st.state === "sit" || st.state === "lounge";
    if (st.alpha < 1) ctx.globalAlpha = st.alpha;
    ctx.drawImage(S.shadow, st.x - W * 0.42, st.y - 3, W * 0.84, 7);
    /* marker ring — stars slightly brighter than visiting enemies */
    const pr = Math.max(W * 0.48, 11), pulse = 0.5 + 0.25 * Math.sin(t * 3 + st.phase);
    const isHero = st.r.role !== "enemy";
    ctx.save(); ctx.translate(st.x, st.y); ctx.scale(1, 0.32);
    ctx.strokeStyle = "rgba(255,212,0," + (st.tag > 0 || st === hoverStar ? 0.95 : pulse * (isHero ? 0.7 : 0.4)) + ")"; ctx.lineWidth = isHero ? 2.2 : 1.5;
    ctx.beginPath(); ctx.arc(0, 0, pr, 0, TAU); ctx.stroke();
    ctx.restore();
    if ((skyNow.lights > 0.4 && !isMobile && isHero) || st.tag > 0 || st === hoverStar) {
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = (st.tag > 0 || st === hoverStar ? 0.32 : 0.14) * (st.alpha || 1);
      ctx.drawImage(S.glow, st.x - W * 0.8, st.y - st.z - H * 1.05, W * 1.6, H * 1.15);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = st.alpha || 1;
    }
    const bob = walking ? -Math.abs(Math.sin(st.phase * Math.PI * 1.3)) * 2.2 * st.sc : (sit ? 3 : 0);
    const breathe = walking ? 1 : 1 + Math.sin(t * 2.4 + st.phase) * 0.022;
    ctx.save();
    ctx.translate(st.x, st.y - st.z + bob);
    if (st.state === "lounge") ctx.rotate(-0.32 * (st.face || 1));
    if (st.face < 0) ctx.scale(-1, 1);
    ctx.scale(1, sit ? breathe * 0.88 : breathe);
    if (st.r.pix) ctx.imageSmoothingEnabled = false;
    if (st.glitch > 0 && !reduced) {
      const bands = 5;
      for (let b = 0; b < bands; b++) {
        const sy = f[1] + f[3] * b / bands, sh = f[3] / bands, off = (Math.random() - 0.5) * W * 0.25;
        ctx.drawImage(atlas, f[0], sy, f[2], sh, -W / 2 + off, -H + H * b / bands, W, H / bands + 0.5);
      }
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.35 * (st.alpha || 1);
      ctx.drawImage(atlas, f[0], f[1], f[2], f[3], -W / 2 + 3, -H, W, H);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = st.alpha || 1;
    } else ctx.drawImage(atlas, f[0], f[1], f[2], f[3], -W / 2, -H, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  function drawNameplates() {
    if (!atlasReady) return;
    const plates = [];
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      if (st.state === "inside") continue;
      if (!(st.tag > 0 || st === hoverStar)) continue;
      if (st.bubble && st.bubble.life > 0) continue;
      const a = st === hoverStar ? 1 : Math.min(1, st.tag * 2);
      ctx.font = "800 10px ui-monospace, Menlo, Consolas, monospace";
      const w1 = ctx.measureText(st.r.name).width;
      ctx.font = "700 8px ui-monospace, Menlo, Consolas, monospace";
      const w2 = ctx.measureText(st.r.game.toUpperCase()).width;
      const bw = Math.max(w1, w2) + 14, bh = 27;
      const x0 = st.x, y0 = st.y - st.z - st.H - 8;
      plates.push({ st: st, a: a, x: clamp(x0, bw / 2 + 4, w - bw / 2 - 4), y: y0, bw: bw, bh: bh });
    }
    plates.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    for (let i = 0; i < plates.length; i++) {
      const p = plates[i];
      for (let j = 0; j < i; j++) {
        const o = plates[j];
        if (Math.abs(p.x - o.x) < (p.bw + o.bw) / 2 + 2 && Math.abs(p.y - o.y) < (p.bh + o.bh) / 2 + 2) {
          p.y = o.y - o.bh - 3;
        }
      }
    }
    for (let i = 0; i < plates.length; i++) {
      const p = plates[i], st = p.st, x = p.x, y = p.y, bw = p.bw, bh = p.bh;
      ctx.globalAlpha = p.a;
      ctx.fillStyle = "rgba(0,0,0,0.88)"; roundRect(ctx, x - bw / 2, y - bh, bw, bh, 3); ctx.fill();
      ctx.strokeStyle = YELLOW; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = YELLOW; ctx.fillRect(x - bw / 2, y - bh, 3, bh);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "800 10px ui-monospace, Menlo, Consolas, monospace"; ctx.fillStyle = YELLOW; ctx.fillText(st.r.name, x + 1, y - bh + 9);
      ctx.font = "700 8px ui-monospace, Menlo, Consolas, monospace"; ctx.fillStyle = "rgba(255,255,255,0.75)"; ctx.fillText(st.r.game.toUpperCase(), x + 1, y - bh + 20);
      ctx.textBaseline = "alphabetic"; ctx.globalAlpha = 1;
    }
  }
  function starAt(x, y) {
    let best = null, bd = 1e9;
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i], F = ATLAS[st.r.id] || {}, f = F.stand || F.idle || F.walk || F.walk1; if (!f) continue; const W = f[2] * st.H / f[3];
      if (x > st.x - W / 2 - 4 && x < st.x + W / 2 + 4 && y > st.y - st.z - st.H - 4 && y < st.y + 4) { const d = Math.abs(y - (st.y - st.H / 2)); if (d < bd) { bd = d; best = st; } }
    }
    return best;
  }
  function tapStar(st) {
    if (st.z === 0) st.vz = 260;
    st.tag = 4; st.glitch = 0.3;
    say(st, pick(st.r.lines), 1.6, true);
    burst(st.x, st.y - st.H * 0.6, 12, YELLOW); sfx("pop");
  }
  function relayoutRoads(oldW, oldH) {
    for (let i = trucks.length - 1; i >= 0; i--) {
      const tr = trucks[i];
      tr.x = tr.x / oldW * w;
      if (tr.off) { tr.off = null; tr.air = false; tr.z = 0; tr.pitch = 0; }
      if (tr.chg) { tr.chg = null; tr.front = false; }
      if (tr.road === "av") { tr.y = tr.y / oldH * h; if (!L.avs[tr.av.i]) { trucks.splice(i, 1); continue; } tr.av = L.avs[tr.av.i]; }
      else tr.y = laneY(tr.dir, tr.road);
    }
    seedChargers();
    for (let i = 0; i < sky.length; i++) { sky[i].x = sky[i].x / oldW * w; if (sky[i].ramp && !L.ramp) sky[i].ramp = 0; }
    for (let i = 0; i < stars.length; i++) { const st = stars[i]; st.x = st.x / oldW * w; st.y = st.y / oldH * h; st.tx = st.x; st.ty = st.y; st.state = "idle"; st.timer = 0.5; }
  }

  /* ---------- weather ---------- */
  let weather = { kind: null, t: 0, dur: 0 };
  let storm = 0, flashA = 0, sweep = -1;
  function startWeather(kind, dur) {
    if (kind === "acid") { startAcid(dur); return; }
    weather = { kind: kind, t: 0, dur: dur || rand(14, 22) };
    drops.length = 0;
    logEvent(kind === "rain" ? "Rain rolling into Toaster Town" : "Crumb snow is falling");
    setBanner(null);
    for (let i = 0; i < 6; i++) { const c = pick(citizens); if (c && c.state !== "inside") say(c, pick(kind === "rain" ? LINES.rain : LINES.snow), 2.2); }
  }
  function updateDrawWeather(dt) {
    if (!weather.kind) return;
    weather.t += dt;
    if (weather.kind === "acid") {
      updateDrawAcid(dt);
      if (weather.t > weather.dur) { weather.kind = null; drops.length = 0; }
      return;
    }
    const fade = Math.min(1, weather.t / 2, (weather.dur - weather.t) / 2);
    if (weather.t > weather.dur) { weather.kind = null; drops.length = 0; return; }
    const target = (weather.kind === "rain" ? (lite ? 110 : 240) : (lite ? 60 : 130)) * Math.max(0, fade) * (reduced ? 0.4 : 1);
    while (drops.length < target) drops.push({ x: dropX(), y: rand(-h * 0.3, 0), vy: weather.kind === "rain" ? rand(520, 820) : rand(40, 80), gy: rand(L.hz, h - 70), ph: rand(0, TAU), rot: rand(0, TAU) });
    if (drops.length > target + 4) drops.length = Math.floor(target);
    if (weather.kind === "rain") {
      ctx.strokeStyle = "rgba(200,210,255,0.35)"; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i]; d.y += d.vy * dt; d.x -= 60 * dt;
        if (d.y > d.gy) { if (chance(0.25)) rings.push({ x: d.x, y: d.gy, r: 1, life: 0.35, max: 0.35, sp: 30, col: "rgba(200,210,255,0.8)" }); d.y = rand(-60, 0); d.x = dropX(); d.gy = rand(L.hz, h - 70); }
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 3, d.y - 14);
      }
      ctx.stroke();
      ctx.fillStyle = "rgba(10,14,30," + (0.18 * fade) + ")"; ctx.fillRect(0, 0, w, h);
      if (chance(dt * 0.12)) flashA = 0.5;
    } else {
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i]; d.y += d.vy * dt; d.x += Math.sin(time * 1.5 + d.ph) * 20 * dt; d.rot += dt * 2;
        if (d.y > d.gy) {
          if (d.gy > L.regions[0].y0 && chance(0.35)) dropCrumb(d.x, d.gy, 0, 0);
          d.y = rand(-40, 0); d.x = dropX(); d.gy = rand(L.hz, h - 70);
        }
        ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot); ctx.drawImage(S.crumb, -4, -4, 8, 8); ctx.restore();
      }
    }
  }

  /* ---------- banners ---------- */
  let banner = null;
  function setBanner(img, dur) { banner = img ? { img: img, life: dur || 6, max: dur || 6 } : banner; }
  function drawBanner(dt, t) {
    if (!banner) return;
    banner.life -= dt; if (banner.life <= 0) { banner = null; return; }
    const r = logoRect();
    const y = isMobile ? L.by0 + 16 : r.y + r.h + 22;
    const a = Math.min(1, banner.life * 2, (banner.max - banner.life) * 4) * (Math.random() < 0.06 ? 0.3 : 1);
    const sc = isMobile ? 0.85 : 1.15;
    ctx.globalAlpha = a;
    ctx.drawImage(banner.img, w / 2 - banner.img.cw * sc / 2, y - banner.img.ch * sc / 2, banner.img.cw * sc, banner.img.ch * sc);
    ctx.globalAlpha = 1;
  }

  /* ---------- events ---------- */
  let nextEvent = 9, nextPop = 6, nextSmall = 4;
  let partyT = 0, partyDur = 0, holoT = 0, showerT = 0;
  let fam = null;
  let lastEventName = "";
  const EVENTS = {
    rain: function () { if (!weather.kind) startWeather("rain"); },
    snow: function () { if (!weather.kind) startWeather("snow"); },
    crumbstorm: function () { if (!weather.kind) startWeather("crumbstorm"); },
    fog: function () { if (!weather.kind) startWeather("fog"); },
    hail: function () { if (!weather.kind) startWeather("hail"); },
    neonrain: function () { if (!weather.kind) startWeather("neonrain"); },
    static: function () { if (!weather.kind) startWeather("static"); },
    heatwave: function () { if (!weather.kind) startWeather("heatwave"); },
    parade: function () {
      const dir = chance(0.5) ? 1 : -1, n = lite ? 5 : 7, s = truckScale();
      for (let i = 0; i < n; i++) spawnTruck(true, dir > 0 ? -140 - i * 112 * s : w + 140 + i * 112 * s, dir);
      setBanner(S.neon.parade, 8); logEvent("Cybertruck parade on Main Street"); sfx("honk");
      for (let i = 0; i < citizens.length; i++) {
        const c = citizens[i]; if (c.state === "inside" || c.family || c.crossing) continue;
        if (Math.abs(c.y - L.ry) < (isMobile ? 120 : 170) && chance(0.7)) {
          const side = c.y < L.ry ? -1 : 1;
          walkTo(c, clamp(c.x + rand(-30, 30), 10, w - 10), L.ry + side * rand(32, 44), "cheer"); leaveQueue(c); releaseArcade(c);
          if (chance(0.2)) say(c, pick(LINES.parade));
        }
      }
    },
    rally: function () { startRally(); },
    party: function () {
      partyT = 0; partyDur = rand(16, 22);
      setBanner(S.neon.party, 7); logEvent("Skull block party at the plaza"); 
      const extra = lite ? 4 : 8;
      for (let i = 0; i < extra; i++) {
        const b = pick(buildings.filter(enterable));
        const c = spawnCitizen(chance(0.5) ? "skull" : "skullcap", b.doorX, b.doorY);
        c.state = "exit"; c.timer = 0.45; c.alpha = 0; c.b = b; c.partyGuest = true;
      }
      for (let i = 0; i < citizens.length; i++) { const c = citizens[i]; if (c.skull && c.state !== "inside" && chance(0.85)) { leaveQueue(c); releaseArcade(c); const p = danceSpot(); walkTo(c, p.x, p.y, "dance"); } }
    },
    storm: function () { storm = reduced ? 1.5 : rand(5, 7); setBanner(S.neon.storm, 4); logEvent("Glitch storm!"); sfx("glitch"); logoGlitch = 1; },
    holo: function () { holoT = rand(7, 10); logEvent("Mr. Toasty hologram online"); logoPulse = 1; sfx("ding"); },
    family: function () { startFamily(chance(0.5)); },
    heart: function () { startFamily(2); },
    pop: function () { toasterPop(); },
    shower: function () { showerT = 3; logEvent("Shooting stars over town"); },
    golden: function () { if (!citizens.some(function (c) { return c.type === "golden"; })) { const c = spawnCitizen("golden"); c.alpha = 1; logEvent("A golden toast appeared"); burst(c.x, c.y - 20, 18, YELLOW); } }
  };
  function trigger(name) {
    const fn = EVENTS[name]; if (!fn) return false;
    lastEventName = name; fn(); return true;
  }
  function scheduleEvents(dt) {
    if (quiet) return;
    nextEvent -= dt * shiftNow.busy;
    if (nextEvent <= 0) {
      nextEvent = rand(14, 24);
      const pool = [["rally", 3], ["parade", 2.4], ["party", 3], ["storm", 2], ["holo", 2], ["family", 3], ["heart", 1.4], ["shower", skyNow.stars > 0.4 ? 1.5 : 0], ["golden", 1]];
      if (!weather.kind) {
        pool.push(["rain", 1.6]); pool.push(["snow", 1.5]); pool.push(["acid", 2.4]);
        pool.push(["crumbstorm", 1.3]); pool.push(["fog", 1.2]); pool.push(["hail", 1.2]);
        pool.push(["neonrain", 1.3]); pool.push(["static", 1.2]); pool.push(["heatwave", 1.2]);
      }
      let tot = 0; for (let i = 0; i < pool.length; i++) if (pool[i][0] !== lastEventName && !(fam && (pool[i][0] === "family" || pool[i][0] === "heart")) && !(partyT < partyDur && pool[i][0] === "party")) tot += pool[i][1];
      let r = Math.random() * tot;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i]; if (p[0] === lastEventName || (fam && (p[0] === "family" || p[0] === "heart")) || (partyT < partyDur && p[0] === "party")) continue;
        r -= p[1]; if (r <= 0) { trigger(p[0]); break; }
      }
    }
    nextPop -= dt; if (nextPop <= 0) { nextPop = rand(10, 18); toasterPop(); }
    nextSmall -= dt;
    if (nextSmall <= 0) {
      nextSmall = rand(2, 5);
      const c = pick(citizens);
      if (c && c.state !== "inside" && !c.bubble && !c.family) say(c, pick(weather.kind === "acid" ? ["Acid rain!", "Get inside!", "It burns!"] : weather.kind === "rain" ? LINES.rain : weather.kind === "snow" ? LINES.snow : weather.kind === "crumbstorm" ? LINES.crumbstorm : weather.kind === "fog" ? LINES.fog : weather.kind === "hail" ? LINES.hail : weather.kind === "neonrain" ? LINES.neonrain : weather.kind === "static" ? LINES.staticwx : weather.kind === "heatwave" ? LINES.heatwave : radioOn && chance(0.5) ? LINES.radio : LINES[c.skull ? "skull" : "toast"]));
      if (chance(0.25)) dropCrumb(w / 2 + rand(-120, 120), L.plaza.y + rand(-20, 30), rand(160, 260), 0);
    }
  }
  function updateEvents(dt, t) {
    /* party */
    if (partyT < partyDur) {
      partyT += dt; party = Math.min(1, party + dt * 0.6);
      if (partyT >= partyDur) {
        for (let i = 0; i < citizens.length; i++) { const c = citizens[i]; if (c.partyGuest) { const b = pick(buildings.filter(enterable)); c.b = b; c.remove = true; walkTo(c, b.doorX, b.doorY, "door"); } }
      }
      if (chance(dt * 1.6)) { const p = L.plaza; rings.push({ x: p.x, y: p.y, r: 10, life: 0.9, max: 0.9, sp: isMobile ? 120 : 230 }); }
    } else party = Math.max(0, party - dt * 0.5);
    /* hologram */
    if (holoT > 0) { holoT -= dt; holo = Math.min(1, holo + dt * 1.5); } else holo = Math.max(0, holo - dt * 1.5);
    if (storm > 0) { storm -= dt; if (chance(dt * 2.5)) flashA = rand(0.2, 0.6); logoGlitch = Math.max(logoGlitch, 0.5); }
    logoGlitch = Math.max(0, logoGlitch - dt * 1.2);
    flashA = Math.max(0, flashA - dt * 2.5);
    logoPulse = Math.max(0, logoPulse - dt * 0.7);
    if (showerT > 0) { showerT -= dt; if (chance(dt * 4)) spawnShootingStar(); }
    if (sweep < 0 && chance(dt * 0.05)) sweep = 0;
    updateFamily(dt, t);
  }
  function drawPartyFloor(t) {
    if (party <= 0.01) return;
    const p = L.plaza, R = isMobile ? 80 : 170;
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 3; i++) {
      const a = t * (0.9 + i * 0.25) + i * 1.6;
      ctx.save(); ctx.translate(p.x + (i - 1) * R * 0.6, p.y + 6); ctx.rotate(Math.sin(a) * 0.7 + Math.PI);
      ctx.globalAlpha = party * 0.32; ctx.drawImage(S.beam, -40 * (isMobile ? 0.6 : 1), 0, 80 * (isMobile ? 0.6 : 1), (isMobile ? 260 : 420));
      ctx.restore();
    }
    const tiles = 8;
    for (let i = 0; i < tiles; i++) {
      const on = ((i + Math.floor(t * 6)) % 3) === 0 || beat > 0.6;
      if (!on) continue;
      const ang = (i / tiles) * TAU;
      ctx.globalAlpha = party * 0.4;
      ctx.drawImage(S.glow, p.x + Math.cos(ang) * R * 0.6 - 30, p.y + Math.sin(ang) * R * 0.18 - 10, 60, 20);
    }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  }
  function toasterPop() {
    const hq = byId("hq"); if (!hq) return;
    hq.pop = 1; sfx("ding");
    setTimeout(function () {
      const k = hq.k, n = chance(0.3) ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const gy = clamp(hq.by + rand(30, 110), L.regions[0].y0, L.regions[0].y1);
        const c = spawnCitizen(chance(0.2) ? "golden" : "toast", hq.x + rand(-20, 60) * k + i * 30, gy);
        c.z = gy - (hq.by - 150 * k); c.vz = rand(150, 260); c.state = "idle"; c.timer = 1.2;
        if (i === 0) say(c, chance(0.5) ? "Fresh outta the slot!" : "I'm toast!", 2);
      }
      burst(hq.x, hq.by - 150 * k, 14, YELLOW);
      /* keep the head count steady */
      if (citizens.length > popTarget() + 6) { const c = pick(citizens.filter(function (o) { return o.state === "idle" && !o.family; })); if (c) { const b = nearestBuilding(c); c.b = b; c.remove = true; walkTo(c, b.doorX, b.doorY, "door"); } }
    }, 650);
  }

  /* ---------- the Toasty Family (6) + One of a Kind moment ---------- */
  function startFamily(withHeart) {
    if (fam) return;
    const home = byId("home"); if (!home) return;
    const m = [
      spawnCitizen("dad", home.doorX, home.doorY, { size: 1.08, family: true }),
      spawnCitizen("mom", home.doorX, home.doorY, { size: 1.0, family: true }),
      spawnCitizen("cap", home.doorX, home.doorY, { size: 0.76, family: true }),
      spawnCitizen("toast", home.doorX, home.doorY, { size: 0.68, family: true }),
      spawnCitizen("helmet", home.doorX, home.doorY, { size: 0.6, family: true }),
      spawnCitizen("golden", home.doorX, home.doorY, { size: 0.52, family: true })
    ];
    const region = L.regions[isMobile ? 1 : 0];
    const laneY = isMobile ? (region.y0 + region.y1) / 2 : home.by + (L.ry - home.by) * 0.62;
    const goRight = home.x < w / 2;
    const farX = goRight ? w * 0.86 : w * 0.14;
    const path = [{ x: home.doorX, y: home.doorY + 14 }, { x: home.doorX + (goRight ? 30 : -30), y: laneY }];
    if (isMobile) { path.push({ x: L.plaza.x, y: L.ry - 34 }); path.push({ x: L.plaza.x, y: laneY }); }
    path.push({ x: farX, y: laneY + 8 }, { x: farX, y: laneY - 20 });
    const back = path.slice(0, -1).reverse();
    for (let i = 0; i < back.length; i++) path.push({ x: back[i].x, y: back[i].y + (i < back.length - 1 ? 22 : 0) });
    fam = { m: m, path: path, seg: 0, x: path[0].x, y: path[0].y, hist: [], heart: withHeart, heartAt: withHeart === 2 ? 0.1 : 0.2 + Math.random() * 0.12, heartT: -1, done: false, prog: 0, total: 0, said: 0 };
    let tot = 0; for (let i = 1; i < path.length; i++) tot += dist(path[i - 1].x, path[i - 1].y, path[i].x, path[i].y); fam.total = tot;
    for (let i = 0; i < m.length; i++) { m[i].state = "fam"; m[i].alpha = 1; }
    setBanner(S.neon.family, 6);
    logEvent("The Toasty Family is out for a walk");
    say(m[0], "Family walk!", 2.4, true);
    setTimeout(function () { if (fam) say(m[4], "Are we there yet?", 2.2, true); }, 3200);
  }
  function updateFamily(dt, t) {
    if (!fam) return;
    const f = fam, m = f.m;
    if (f.heartT >= 0) {
      f.heartT += dt;
      if (!f.heartSaid) { f.heartSaid = true; setBanner(S.neon.ooak, 5.5); logEvent("One of a Kind"); sfx("heart"); say(m[1], "My One of a Kind", 3, true); setTimeout(function () { if (fam) say(m[0], "Love you, babe", 2.5, true); }, 1300); }
      if (chance(dt * 9)) hearts.push({ x: (m[0].x + m[1].x) / 2 + rand(-20, 20), y: m[0].y - 40 * m[0].sc, vy: -rand(30, 60), life: rand(1.6, 2.6), s: rand(10, 20), ph: rand(0, 6) });
      for (let i = 2; i < m.length; i++) { if (m[i].z === 0 && chance(dt * 1.5)) m[i].vz = 120 * m[i].sc; m[i].state = "fam"; }
      m[0].partner = m[1]; m[1].partner = m[0];
      if (f.heartT > 4.5) { f.heartT = -2; m[0].partner = m[1].partner = null; }
      return;
    }
    const sp = 36 * depthScale(f.y);
    let move = sp * dt;
    while (move > 0 && f.seg < f.path.length - 1) {
      const a = f.path[f.seg + 1];
      const d = dist(f.x, f.y, a.x, a.y);
      if (d <= move) { f.x = a.x; f.y = a.y; f.seg++; move -= d; f.prog += d; }
      else { f.x += (a.x - f.x) / d * move; f.y += (a.y - f.y) / d * move; f.prog += move; move = 0; }
    }
    f.hist.unshift({ x: f.x, y: f.y });
    const gap = Math.round(isMobile ? 9 : 8);
    if (f.hist.length > gap * 7) f.hist.length = gap * 7;
    for (let i = 0; i < m.length; i++) {
      const p = f.hist[Math.min(f.hist.length - 1, i * gap)];
      const c = m[i];
      const ox = c.x, oy = c.y;
      c.x = p.x; c.y = p.y + (i % 2 ? 3 : 0);
      c.tx = c.x + (c.x - ox) * 30; c.ty = c.y + (c.y - oy) * 30;
      c.state = dist(c.x, c.y, ox, oy) > 0.05 ? "walk" : "fam";
      c.phase += dt * 9;
    }
    if (f.heart && f.heartT === -1 && f.prog / f.total > f.heartAt) f.heartT = 0;
    if (f.seg >= f.path.length - 1) {
      for (let i = 0; i < m.length; i++) { const c = m[i]; c.family = false; c.b = byId("home"); c.remove = true; c.state = "enter"; c.timer = 0.45 + i * 0.05; }
      fam = null;
    }
  }
  function drawFamilyExtras(t) {
    if (!fam) return;
    const m = fam.m;
    ctx.strokeStyle = "rgba(255,212,0,0.8)"; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < m.length - 1; i++) {
      const a = m[i], b = m[i + 1];
      if (dist(a.x, a.y, b.x, b.y) > 40) continue;
      ctx.moveTo(a.x + (b.x < a.x ? -1 : 1) * 13 * a.sc, a.y - 12 * a.sc - a.z);
      ctx.lineTo(b.x + (b.x < a.x ? 1 : -1) * 13 * b.sc, b.y - 12 * b.sc - b.z);
    }
    ctx.stroke();
    if (fam.heartT >= 0) {
      const p = Math.min(1, fam.heartT / 0.8);
      const cx = (m[0].x + m[1].x) / 2, cy = m[0].y - 70 * m[0].sc - p * 30;
      const s = (isMobile ? 46 : 70) * (0.6 + 0.4 * p) * (1 + 0.08 * Math.sin(t * 8));
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.6 * p; ctx.drawImage(S.pink, cx - s, cy - s, s * 2, s * 2); ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = p; ctx.drawImage(S.heart, cx - s / 2, cy - s / 2, s, s); ctx.globalAlpha = 1;
    }
  }

  /* ---------- glitch storm post-fx ---------- */
  function drawGlitchFx() {
    if (storm <= 0 && logoGlitch < 0.8) return;
    if (storm > 0) {
      const n = (frame % 3) ? 0 : (isMobile || quality > 0 ? 2 : 3);
      for (let i = 0; i < n; i++) {
        const hh = rand(4, 26), off = rand(-30, 30);
        if (camMode) {
          /* screen-space strip copied back onto itself, through the camera transform */
          const sy = rand(0, Math.max(1, vh - 40)), sh = hh * cam.z;
          try { ctx.drawImage(canvas, 0, Math.floor(sy * dpr), canvas.width, Math.max(1, Math.floor(sh * dpr)), cam.x + off / cam.z, cam.y + sy / cam.z, vw / cam.z, hh); } catch (e) {}
        } else {
          const y = rand(0, h - 40);
          try { ctx.drawImage(canvas, 0, Math.floor(y * dpr), canvas.width, Math.floor(hh * dpr), off, y, w, hh); } catch (e) {}
        }
      }
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 3; i++) { ctx.fillStyle = pick(["rgba(255,59,212,0.18)", "rgba(41,231,255,0.16)", "rgba(255,212,0,0.18)"]); ctx.fillRect(0, rand(0, h), w, rand(2, 18)); }
      ctx.globalCompositeOperation = "source-over";
    }
  }

  /* =====================================================================
     v5: Crypt / Diner / No Signal buildings, Bros-and-Crypt street props,
     glitched TVs, birds, and acid rain that sends everyone inside.
     Guest art and the roster live in e2-roads.js (extended below in this file).
     ===================================================================== */

  BDRAW.crypt = function (g, B) {
    /* stone tomb, yellow ink, arched door, torch sconces */
    g.fillStyle = "#16141c";
    g.beginPath(); g.moveTo(-58, 0); g.lineTo(-58, -72); g.lineTo(-22, -112); g.lineTo(22, -112); g.lineTo(58, -72); g.lineTo(58, 0); g.closePath();
    g.fill(); stroke(g, YELLOW, 1.8);
    g.fillStyle = "#0c0b10"; g.beginPath(); g.moveTo(-22, -112); g.lineTo(0, -124); g.lineTo(22, -112); g.closePath(); g.fill(); stroke(g, YELLOW, 1.2);
    /* stained rose window */
    g.fillStyle = "#0a0810"; g.beginPath(); g.arc(0, -88, 10, 0, TAU); g.fill(); g.strokeStyle = "rgba(255,212,0,0.7)"; g.lineWidth = 1; g.stroke();
    g.strokeStyle = "rgba(255,80,180,0.45)"; g.beginPath(); g.moveTo(-8, -88); g.lineTo(8, -88); g.moveTo(0, -96); g.lineTo(0, -80); g.stroke();
    /* arch door */
    g.fillStyle = "#050407"; g.beginPath(); g.moveTo(-16, 0); g.lineTo(-16, -36); g.quadraticCurveTo(0, -58, 16, -36); g.lineTo(16, 0); g.closePath(); g.fill();
    g.strokeStyle = YELLOW; g.lineWidth = 1.4; g.stroke();
    g.strokeStyle = "rgba(255,212,0,0.35)"; g.beginPath(); g.moveTo(-10, 0); g.lineTo(-10, -32); g.quadraticCurveTo(0, -48, 10, -32); g.lineTo(10, 0); g.stroke();
    /* side stones */
    g.fillStyle = "#1c1824";
    for (let i = 0; i < 3; i++) { g.fillRect(-54, -18 - i * 18, 14, 14); g.strokeStyle = "rgba(255,212,0,0.35)"; g.strokeRect(-54, -18 - i * 18, 14, 14); }
    for (let i = 0; i < 3; i++) { g.fillRect(40, -18 - i * 18, 14, 14); g.strokeStyle = "rgba(255,212,0,0.35)"; g.strokeRect(40, -18 - i * 18, 14, 14); }
    /* sconces (flames drawn live) */
    g.fillStyle = "#2a2210"; g.fillRect(-38, -50, 5, 10); g.fillRect(33, -50, 5, 10);
    g.fillStyle = YELLOW; g.fillRect(-39, -52, 7, 2); g.fillRect(32, -52, 7, 2);
  };
  BDRAW.diner = function (g, B) {
    /* chrome diner car with a neon roof fin */
    g.fillStyle = "#12141a";
    roundRect(g, -64, -72, 128, 72, 10); g.fill(); stroke(g, YELLOW, 1.8);
    g.fillStyle = "#d8dde4";
    g.fillRect(-64, -18, 128, 6); g.fillStyle = "rgba(255,212,0,0.35)"; g.fillRect(-64, -18, 128, 1);
    /* checker skirt */
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? YELLOW : "#0a0a0a"; g.fillRect(-64 + i * 8, -12, 8, 8); }
    /* windows */
    g.fillStyle = "#07080c"; g.fillRect(-52, -58, 40, 30); g.fillRect(8, -58, 32, 30);
    g.strokeStyle = "rgba(255,212,0,0.55)"; g.lineWidth = 1; g.strokeRect(-52, -58, 40, 30); g.strokeRect(8, -58, 32, 30);
    g.fillStyle = "rgba(255,180,80,0.12)"; g.fillRect(-52, -58, 40, 30);
    /* door */
    g.fillStyle = "#0a0a0c"; g.fillRect(-6, -42, 14, 42); g.strokeStyle = YELLOW; g.lineWidth = 1.2; g.strokeRect(-6, -42, 14, 42);
    g.fillStyle = YELLOW; g.beginPath(); g.arc(5, -22, 1.4, 0, TAU); g.fill();
    /* roof fin / neon bar */
    g.fillStyle = "#1a0c10"; g.fillRect(-40, -82, 80, 10); g.strokeStyle = YELLOW; g.strokeRect(-40, -82, 80, 10);
    g.fillStyle = "#ff4d6a"; g.globalAlpha = 0.85; g.fillRect(-36, -79, 72, 4); g.globalAlpha = 1;
  };
  BDRAW.signal = function (g, B) {
    /* NO SIGNAL shack: antenna, boarded sides, TV window */
    g.fillStyle = "#0c0c0e"; g.fillRect(-50, -78, 100, 78); stroke(g, YELLOW, 1.7);
    g.fillStyle = "#141416"; g.beginPath(); g.moveTo(-56, -78); g.lineTo(0, -98); g.lineTo(56, -78); g.closePath(); g.fill(); stroke(g, YELLOW, 1.3);
    /* antenna */
    g.strokeStyle = YELLOW; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -98); g.lineTo(0, -118); g.stroke();
    g.beginPath(); g.moveTo(-10, -112); g.lineTo(10, -112); g.moveTo(-6, -116); g.lineTo(6, -116); g.stroke();
    /* TV window (static drawn live) */
    g.fillStyle = "#050505"; g.fillRect(-36, -64, 44, 36); g.strokeStyle = "rgba(122,240,255,0.7)"; g.lineWidth = 1.2; g.strokeRect(-36, -64, 44, 36);
    g.fillStyle = "#111"; g.fillRect(16, -64, 26, 36); g.strokeStyle = YELLOW; g.strokeRect(16, -64, 26, 36);
    /* door */
    g.fillStyle = "#070707"; g.fillRect(20, -40, 18, 40); g.strokeStyle = YELLOW; g.lineWidth = 1; g.strokeRect(20, -40, 18, 40);
    /* CRT stack silhouette on the side */
    g.fillStyle = "#1a1a1e"; g.fillRect(-48, -28, 22, 16); g.strokeStyle = "rgba(255,212,0,0.5)"; g.strokeRect(-48, -28, 22, 16);
    g.fillRect(-46, -42, 18, 14); g.strokeRect(-46, -42, 18, 14);
  };

  /* ---------- street props (TVs, bricks, pipes, graves, cabinets, billboard) ---------- */
  const props = [];
  let birds = [];
  function bakePropSprites() {
    S.brick = bake(18, 18, function (g) {
      g.fillStyle = "#6a2a22"; g.fillRect(0, 0, 18, 18);
      g.fillStyle = "#8a3a2c"; g.fillRect(1, 1, 16, 7); g.fillRect(1, 10, 16, 7);
      g.strokeStyle = YELLOW; g.lineWidth = 0.8; g.strokeRect(0.5, 0.5, 17, 17);
    }, dpr * 1.25);
    S.qblock = bake(18, 18, function (g) {
      g.fillStyle = "#c88818"; g.fillRect(0, 0, 18, 18);
      g.fillStyle = "#ffd24a"; g.fillRect(1, 1, 16, 16);
      g.strokeStyle = "#6a4a00"; g.lineWidth = 1; g.strokeRect(1, 1, 16, 16);
      g.fillStyle = "#6a3a00"; g.font = "800 12px monospace"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("?", 9, 10);
    }, dpr * 1.25);
    S.pipe = bake(28, 46, function (g) {
      g.fillStyle = "#1d6a24"; g.fillRect(6, 12, 16, 34);
      g.fillStyle = "#2a9a34"; g.fillRect(6, 12, 5, 34);
      g.fillStyle = "#145018"; g.fillRect(0, 0, 28, 14);
      g.fillStyle = "#2a9a34"; g.fillRect(0, 0, 28, 4);
      g.strokeStyle = YELLOW; g.lineWidth = 1; g.strokeRect(0.5, 0.5, 27, 13); g.strokeRect(6.5, 12, 15, 33);
    }, dpr * 1.25);
    S.grave = bake(18, 24, function (g) {
      g.fillStyle = "#2a2a30";
      g.beginPath(); g.moveTo(2, 24); g.lineTo(2, 8); g.quadraticCurveTo(9, 0, 16, 8); g.lineTo(16, 24); g.closePath(); g.fill();
      g.strokeStyle = YELLOW; g.lineWidth = 1; g.stroke();
      g.fillStyle = "rgba(255,212,0,0.7)"; g.font = "700 8px monospace"; g.textAlign = "center"; g.fillText("+", 9, 14);
    }, dpr * 1.25);
    S.cabinet = bake(28, 36, function (g) {
      g.fillStyle = "#141416"; g.fillRect(2, 4, 24, 32); g.strokeStyle = YELLOW; g.lineWidth = 1; g.strokeRect(2, 4, 24, 32);
      g.fillStyle = "#050505"; g.fillRect(5, 7, 18, 14); g.strokeStyle = "rgba(255,80,200,0.6)"; g.strokeRect(5, 7, 18, 14);
      g.fillStyle = "#222"; g.fillRect(8, 24, 12, 5); g.strokeStyle = "rgba(255,212,0,0.4)"; g.strokeRect(8, 24, 12, 5);
      /* cracked glass */
      g.strokeStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.moveTo(7, 9); g.lineTo(14, 18); g.lineTo(20, 11); g.stroke();
    }, dpr * 1.25);
    S.crt = bake(26, 22, function (g) {
      g.fillStyle = "#1a1a1e"; g.fillRect(0, 0, 26, 20); g.strokeStyle = YELLOW; g.lineWidth = 1; g.strokeRect(0.5, 0.5, 25, 19);
      g.fillStyle = "#050505"; g.fillRect(3, 3, 20, 12);
      g.fillStyle = "#222"; g.fillRect(9, 16, 8, 3);
      g.fillRect(4, 20, 18, 2);
    }, dpr * 1.25);
    S.billboard = bake(90, 36, function (g) {
      g.fillStyle = "#0a0a0c"; g.fillRect(0, 0, 90, 28); g.strokeStyle = YELLOW; g.lineWidth = 1.2; g.strokeRect(0.5, 0.5, 89, 27);
      g.fillStyle = "#050505"; g.fillRect(6, 5, 78, 18);
      g.fillStyle = "#1a1a1a"; g.fillRect(12, 28, 4, 8); g.fillRect(74, 28, 4, 8);
    }, dpr * 1.25);
  }
  function placeProps() {
    props.length = 0;
    const add = function (type, x, y, opts) { const p = { type: type, x: x, y: y, ph: rand(0, TAU), sortY: y }; if (opts) for (const k in opts) p[k] = opts[k]; props.push(p); };
    const cr = byId("crypt"), dn = byId("diner"), sg = byId("signal"), ac = byId("artcade"), hm = byId("home");
    /* Toasty Bros bricks + pipe */
    if (hm) {
      add("pipe", hm.x - 70 * hm.k, hm.by + 2);
      add("qblock", hm.x - 52 * hm.k, hm.by - 8, { stack: 1 });
      add("brick", hm.x - 36 * hm.k, hm.by - 8);
      add("brick", hm.x - 20 * hm.k, hm.by - 8);
    }
    /* Crypt graves + extra torch posts */
    if (cr) {
      add("grave", cr.x - 48 * cr.k, cr.by + 4);
      add("grave", cr.x + 46 * cr.k, cr.by + 6, { ph: 1 });
      add("grave", cr.x - 30 * cr.k, cr.by + 10, { ph: 2 });
      add("torch", cr.x - 38 * cr.k, cr.by - 50 * cr.k);
      add("torch", cr.x + 38 * cr.k, cr.by - 50 * cr.k);
    }
    /* Glitched TVs and a billboard */
    const px = L.plaza.x, py = L.plaza.y;
    add("tvstack", px + (isMobile ? 90 : 200), py - 6, { n: isMobile ? 2 : 3, sc: 1.45 });
    add("tvstack", px - (isMobile ? 100 : 210), py - 4, { n: 2, sc: 1.45 });
    if (sg) add("tvstack", sg.x - 48 * sg.k, sg.by + 6, { n: 3, sc: 1.3 });
    if (dn) add("tvstack", dn.x + 58 * dn.k, dn.by + 4, { n: 2, sc: 1.2 });
    add("billboard", isMobile ? w * 0.50 : w * 0.355, isMobile ? (L.by0 + 18) : (L.by0 - 6), { sc: isMobile ? 1.05 : 1.3 });
    /* broken cabinets by the ARTCADE */
    if (ac) {
      add("cabinet", ac.x + 110 * ac.k, ac.by + 6);
      add("cabinet", ac.x + 130 * ac.k, ac.by + 8, { dead: 1 });
    }
    if (dn) add("steam", dn.x + 50 * dn.k, dn.by - 80 * dn.k);
    /* a pipe near the plaza for Bros feel */
    add("pipe", px - (isMobile ? 50 : 90), py + 14);
    add("qblock", px - (isMobile ? 30 : 70), py + 4);
  }
  function initBirds() {
    birds = [];
    const n = lite ? 3 : 6;
    for (let i = 0; i < n; i++) birds.push({ x: rand(0, w), y: rand(20, L.hz * 0.7), sp: rand(28, 60) * (chance(0.5) ? 1 : -1), ph: rand(0, TAU), z: rand(0, 1) });
  }
  function drawProp(p, t) {
    const y = p.y;
    if (p.type === "brick" || p.type === "qblock") {
      const img = p.type === "qblock" ? S.qblock : S.brick;
      const bob = p.type === "qblock" ? Math.sin(t * 3 + p.ph) * 1.2 : 0;
      ctx.drawImage(img, p.x - img.cw / 2, y - img.ch + bob, img.cw, img.ch);
    } else if (p.type === "pipe") {
      ctx.drawImage(S.pipe, p.x - S.pipe.cw / 2, y - S.pipe.ch, S.pipe.cw, S.pipe.ch);
    } else if (p.type === "grave") {
      const img = S.grave;
      ctx.drawImage(img, p.x - img.cw / 2, y - img.ch, img.cw, img.ch);
    } else if (p.type === "cabinet") {
      ctx.drawImage(S.cabinet, p.x - S.cabinet.cw / 2, y - S.cabinet.ch, S.cabinet.cw, S.cabinet.ch);
      if (!p.dead) drawStatic(p.x, y - S.cabinet.ch + 14, 16, 10, t + p.ph);
    } else if (p.type === "tvstack") {
      const n = p.n || 2, sc0 = p.sc || 1;
      for (let i = 0; i < n; i++) {
        const yy = y - i * 16 * sc0, sc = sc0 * (1 - i * 0.08);
        ctx.drawImage(S.crt, p.x - 13 * sc, yy - 22 * sc, 26 * sc, 22 * sc);
        drawStatic(p.x, yy - 14 * sc, 18 * sc, 10 * sc, t * (1.4 + i) + p.ph + i);
      }
    } else if (p.type === "billboard") {
      const sc = p.sc || 1, bw = 90 * sc, bh = 36 * sc;
      ctx.drawImage(S.billboard, p.x - bw / 2, y - bh, bw, bh);
      drawStatic(p.x, y - 22 * sc, 74 * sc, 16 * sc, t * 2 + p.ph);
      if (Math.floor(t * 2 + p.ph) % 5 !== 0) {
        ctx.font = "800 " + (9 * sc) + "px ui-monospace, monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = "#7af0ff"; ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 9);
        ctx.fillText("NO SIGNAL", p.x, y - 22 * sc);
        ctx.globalAlpha = 1; ctx.textBaseline = "alphabetic";
      }
    } else if (p.type === "torch") {
      drawTorchFlame(p.x, p.y, t + p.ph);
    } else if (p.type === "steam") {
      /* drawn in the steam pass */
    }
  }
  function drawStatic(cx, cy, ww, hh, seed) {
    const g = ctx;
    g.save(); g.beginPath(); g.rect(cx - ww / 2, cy - hh / 2, ww, hh); g.clip();
    const mode = Math.floor(seed * 3) % 3;
    if (mode === 0) {
      /* white noise */
      for (let i = 0; i < (lite ? 18 : 40); i++) {
        g.fillStyle = "rgba(255,255,255," + rand(0.15, 0.7) + ")";
        g.fillRect(cx - ww / 2 + rand(0, ww), cy - hh / 2 + rand(0, hh), rand(1, 3), 1);
      }
    } else if (mode === 1) {
      const cols = ["#ff2bd6", "#00f0ff", YELLOW, "#ffffff", "#7aff3a"];
      const bh = hh / 5;
      for (let i = 0; i < 5; i++) { g.fillStyle = cols[i]; g.fillRect(cx - ww / 2, cy - hh / 2 + i * bh, ww, bh + 0.5); }
    } else {
      g.fillStyle = "#0a0a0a"; g.fillRect(cx - ww / 2, cy - hh / 2, ww, hh);
      g.fillStyle = "rgba(180,180,180,0.8)";
      for (let y = 0; y < hh; y += 2) g.fillRect(cx - ww / 2, cy - hh / 2 + y, ww, 1);
    }
    /* RGB split flicker */
    if (Math.random() < 0.15) { g.globalCompositeOperation = "lighter"; g.fillStyle = "rgba(255,0,80,0.15)"; g.fillRect(cx - ww / 2 + 1, cy - hh / 2, ww, hh); g.globalCompositeOperation = "source-over"; }
    g.restore();
  }
  function drawTorchFlame(x, y, t) {
    const flick = 0.8 + 0.2 * Math.sin(t * 14);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.7 * flick; ctx.drawImage(S.warm, x - 10, y - 16, 20, 22);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = YELLOW;
    ctx.beginPath(); ctx.moveTo(x, y - 11 * flick); ctx.lineTo(x + 3, y - 2); ctx.lineTo(x - 3, y - 2); ctx.closePath(); ctx.fill();
  }
  function drawBuildingExtras(b, t) {
    if (b.id === "crypt") {
      drawTorchFlame(b.x - 36 * b.k, b.by - 52 * b.k, t);
      drawTorchFlame(b.x + 36 * b.k, b.by - 52 * b.k, t + 1);
    }
    if (b.id === "signal") {
      drawStatic(b.x - 14 * b.k, b.by - 46 * b.k, 36 * b.k, 26 * b.k, t * 2.2 + b.t);
    }
    if (b.id === "diner") {
      const on = 0.65 + 0.35 * Math.sin(t * 6 + b.t);
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.45 * on;
      ctx.drawImage(S.warm, b.x - 40 * b.k, b.by - 90 * b.k, 80 * b.k, 18);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    }
  }
  function updateDrawBirds(dt, t) {
    ctx.strokeStyle = YELLOW; ctx.lineWidth = 1.2;
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      b.x += b.sp * dt; b.y += Math.sin(t * 2 + b.ph) * 6 * dt;
      if (b.x > w + 20) { b.x = -20; b.y = rand(16, L.hz * 0.7); }
      if (b.x < -20) { b.x = w + 20; b.y = rand(16, L.hz * 0.7); }
      const flap = Math.sin(t * 10 + b.ph) * 5;
      ctx.beginPath(); ctx.moveTo(b.x - 6, b.y + flap * 0.2); ctx.lineTo(b.x, b.y - flap * 0.3); ctx.lineTo(b.x + 6, b.y + flap * 0.2); ctx.stroke();
    }
  }
  function updateDrawVents(dt, t) {
    for (let i = 0; i < props.length; i++) {
      const p = props[i]; if (p.type !== "steam") continue;
      if (chance(dt * 3) && smoke.length < (lite ? 20 : 40)) smoke.push({ x: p.x + rand(-4, 4), y: p.y, r: rand(4, 8), vy: -rand(12, 24), life: rand(0.8, 1.6), max: 1.6, a: 0.4 });
    }
    const dn = byId("diner");
    if (dn && chance(dt * 2) && smoke.length < (lite ? 20 : 40)) smoke.push({ x: dn.x + 48 * dn.k + rand(-3, 3), y: dn.by - 82 * dn.k, r: rand(5, 9), vy: -rand(14, 26), life: 1.2, max: 1.2, a: 0.35 });
  }

  /* ---------- acid rain ---------- */
  let acidHold = 0;
  function startAcid(dur) {
    weather = { kind: "acid", t: 0, dur: dur || rand(16, 22) };
    drops.length = 0;
    setBanner(S.neon.acid, 7);
    logEvent("Acid rain! Everyone get inside!");
    sfx("glitch");
    /* send every outdoor body to the nearest door */
    const doors = buildings.filter(function (b) { return enterable(b) || b.id === "crypt" || b.id === "diner" || b.id === "signal"; });
    function send(o, isGuest) {
      if (!doors.length) return;
      let best = doors[0], bd = 1e9;
      for (let i = 0; i < doors.length; i++) { const d = dist(o.x, o.y, doors[i].doorX, doors[i].doorY); if (d < bd) { bd = d; best = doors[i]; } }
      o.b = best;
      if (isGuest) { o.tx = best.doorX + rand(-6, 6); o.ty = best.doorY; o.state = "walk"; o.goal = "shelter"; o.shelter = true; }
      else { leaveQueue(o); releaseArcade(o); walkTo(o, best.doorX + rand(-6, 6), best.doorY, "shelter"); o.shelter = true; }
    }
    for (let i = 0; i < citizens.length; i++) { const c = citizens[i]; if (c.state === "inside" || c.family) { if (c.state === "inside") c.shelter = true; continue; } send(c, false); if (chance(0.25)) say(c, pick(["Acid rain!", "Get inside!", "It burns!", "Move!"]), 1.6); }
    for (let i = 0; i < stars.length; i++) { const st = stars[i]; if (st.state === "inside") { st.shelter = true; continue; } send(st, true); }
    for (let i = 0; i < trucks.length; i++) { const tr = trucks[i]; if (tr.parade || tr.off) continue; tr.stop = Math.max(tr.stop, 6); tr.pulled = true; }
    acidHold = weather.dur;
  }
  function endAcidExits() {
    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      if (c.shelter && c.state === "inside") { c.timer = 0.01; c.shelter = false; }
      c.shelter = false;
    }
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      if (st.shelter && st.state === "inside") { st.state = "exit"; st.timer = 0.45; st.alpha = 0; st.x = st.b ? st.b.doorX + rand(-4, 4) : st.x; st.y = st.b ? st.b.doorY + 2 : st.y; }
      st.shelter = false;
    }
    for (let i = 0; i < trucks.length; i++) { trucks[i].pulled = false; if (trucks[i].stop > 1) trucks[i].stop = 0.4; }
    logEvent("The acid rain has passed. Come back out.");
  }
  function updateDrawAcid(dt) {
    if (weather.kind !== "acid") return;
    const fade = Math.min(1, weather.t / 1.2, (weather.dur - weather.t) / 1.6);
    if (weather.t > weather.dur - 0.05 && weather.t - dt <= weather.dur - 0.05) endAcidExits();
    /* green sky wash */
    ctx.fillStyle = "rgba(20, 60, 10," + (0.18 * fade) + ")"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(80, 255, 40," + (0.05 * fade) + ")"; ctx.fillRect(0, 0, w, L.hz);
    const target = (lite ? 90 : 200) * Math.max(0, fade) * (reduced ? 0.4 : 1);
    while (drops.length < target) drops.push({ x: dropX(), y: rand(-h * 0.3, 0), vy: rand(420, 720), gy: rand(L.hz, h - 70), ph: rand(0, TAU) });
    if (drops.length > target + 4) drops.length = Math.floor(target);
    ctx.strokeStyle = "rgba(140,255,70,0.55)"; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i]; d.y += d.vy * dt; d.x -= 40 * dt;
      if (d.y > d.gy) {
        /* sizzle puff */
        if (chance(0.35) && smoke.length < (lite ? 24 : 50)) smoke.push({ x: d.x, y: d.gy, r: rand(3, 6), vy: -rand(8, 18), life: 0.4, max: 0.4, a: 0.45, col: "rgba(160,255,80,0.4)" });
        d.y = rand(-60, 0); d.x = dropX(); d.gy = rand(L.hz, h - 70);
      }
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 2, d.y - 12);
    }
    ctx.stroke();
  }

  /* hook new buildings + props into the existing world bake */
  const _buildWorld0 = buildWorld;
  buildWorld = function () {
    _buildWorld0();
    bakePropSprites();
    placeProps();
    initBirds();
  };
  const _drawBuilding0 = drawBuilding;
  drawBuilding = function (b, t, dt) {
    _drawBuilding0(b, t, dt);
    drawBuildingExtras(b, t);
  };

  EVENTS.acid = function () { startAcid(); };

  BDYN.crypt = function (b, t, dt, sa, gl) {
    drawSign(S.neon.cryptn, 0, -116, sa, gl);
  };
  BDYN.diner = function (b, t, dt, sa, gl) {
    drawSign(S.neon.dinern, 0, -100, sa, gl);
    ctx.globalAlpha = reduced ? 1 : 0.55 + 0.45 * Math.sin(t * 3);
    ctx.drawImage(S.neon.open, 36 - S.neon.open.cw / 2, -58 - S.neon.open.ch / 2, S.neon.open.cw * 0.85, S.neon.open.ch * 0.85);
    ctx.globalAlpha = 1;
  };
  BDYN.signal = function (b, t, dt, sa, gl) {
    const flick = reduced || Math.sin(t * 11) > -0.4;
    if (flick) drawSign(S.neon.signn, 0, -104, reduced ? 1 : sa * (0.7 + 0.3 * Math.sin(t * 17)), !reduced);
  };

  /* =====================================================================
     v6: Home-like neon city skyline (parallax layers, lit windows, buzzing
     neon signs, rooftop billboards, antennas, searchlights, blimps, drones).
     Palette and sign typography follow the Home page skyline.js:
     yellow #FFD400, cyan #00F0FF, red #FF1E3C, amber #FF8A00.
     Visible social label is "Twitter", never "X". Official logo is composited,
     never redrawn. Detail scales down on phone.
     ===================================================================== */
  const CYAN = "#00F0FF", REDN = "#FF1E3C", AMB = "#FF8A00";
  let cityFlickers = [], citySigns = [], cityBillboards = [];
  let searchlights = [], blimps = [], drones = [], holotoasts = [];
  let skyGlitch = { on: 0, x: 0, y: 0, w: 0, h: 0, dx: 0 };

  function seedRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function neonStrokeOff(g, drawPath, col, lw, alpha) {
    g.save();
    g.lineCap = "round"; g.lineJoin = "round";
    g.globalCompositeOperation = "screen";
    g.strokeStyle = col; g.globalAlpha = (alpha || 1) * 0.28; g.lineWidth = lw * 3.6;
    g.beginPath(); drawPath(g); g.stroke();
    g.globalAlpha = (alpha || 1) * 0.7; g.lineWidth = lw * 1.7;
    g.beginPath(); drawPath(g); g.stroke();
    g.strokeStyle = col === YELLOW ? "#FFF7B8" : (col === CYAN ? "#DFFFFF" : "#FFD4DA");
    g.globalAlpha = (alpha || 1) * 0.95; g.lineWidth = Math.max(1, lw * 0.7);
    g.beginPath(); drawPath(g); g.stroke();
    g.restore();
  }
  function drawCautionBar(g, x, y, ww, hh) {
    g.save(); g.beginPath(); g.rect(x, y, ww, hh); g.clip();
    g.fillStyle = "#070709"; g.fillRect(x, y, ww, hh);
    g.fillStyle = YELLOW;
    const step = 9;
    for (let sx = x - hh; sx < x + ww + hh; sx += step) {
      g.beginPath();
      g.moveTo(sx, y + hh); g.lineTo(sx + 4.5, y + hh); g.lineTo(sx + 4.5 + hh, y); g.lineTo(sx + hh, y);
      g.closePath(); g.fill();
    }
    g.restore();
  }
  function neonWord(g, text, cx0, y, size, col, maxW) {
    g.save();
    g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "800 " + size + "px ui-monospace, Menlo, Consolas, monospace";
    if (maxW) {
      let s = size;
      while (s > 6 && g.measureText(text).width > maxW) { s -= 0.5; g.font = "800 " + s + "px ui-monospace, Menlo, Consolas, monospace"; }
    }
    g.lineJoin = "round"; g.lineCap = "round";
    g.strokeStyle = col; g.globalAlpha = 0.35; g.lineWidth = 5; g.strokeText(text, cx0, y);
    g.globalAlpha = 0.8; g.lineWidth = 2.2; g.strokeText(text, cx0, y);
    g.fillStyle = col === YELLOW ? "#FFF6C2" : (col === CYAN ? "#E8FFFF" : "#FFE0E6");
    g.globalAlpha = 1; g.fillText(text, cx0, y);
    g.restore();
  }
  function tubeWord(g, text, cx0, y, size, cols) {
    g.save();
    g.textAlign = "left"; g.textBaseline = "middle";
    g.font = "800 " + size + "px ui-monospace, Menlo, Consolas, monospace";
    let total = 0;
    for (let i = 0; i < text.length; i++) total += g.measureText(text[i]).width;
    let x = cx0 - total / 2;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i], col = cols[i % cols.length], cw = g.measureText(ch).width;
      g.strokeStyle = col; g.globalAlpha = 0.45; g.lineWidth = 3.4; g.strokeText(ch, x, y);
      g.fillStyle = col === YELLOW ? "#FFF6C2" : (col === CYAN ? "#E8FFFF" : "#FFD0D6");
      g.globalAlpha = 1; g.fillText(ch, x, y);
      x += cw;
    }
    g.restore();
  }
  function drawSkullFace(g, cx0, cy, s, col) {
    g.save();
    neonStrokeOff(g, function (p) {
      p.strokeRect(cx0 - s * 0.7, cy - s * 0.45, s * 1.4, s * 0.9);
    }, col, 1.4, 0.9);
    g.fillStyle = col; g.font = "800 " + Math.max(8, s * 0.7) + "px ui-monospace, monospace";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText("x_x", cx0, cy);
    g.restore();
  }
  function paintSign(g, x, y, ww, hh, spec) {
    const kind = spec.kind, col = spec.col || YELLOW;
    if (kind === "caution-card") {
      g.fillStyle = "#0a0a0c"; g.fillRect(x, y, ww, hh);
      g.strokeStyle = col; g.lineWidth = 1.4; g.strokeRect(x + 0.5, y + 0.5, ww - 1, hh - 1);
      drawCautionBar(g, x, y, ww, 5);
      drawCautionBar(g, x, y + hh - 5, ww, 5);
      neonWord(g, spec.title || "", x + ww / 2, y + hh * 0.38, Math.min(12, hh * 0.34), col, ww - 8);
      neonWord(g, spec.sub || "", x + ww / 2, y + hh * 0.68, Math.min(10, hh * 0.28), col, ww - 8);
    } else if (kind === "therapy-tubes") {
      g.fillStyle = "#08080c"; g.fillRect(x, y, ww, hh);
      g.strokeStyle = YELLOW; g.lineWidth = 1.2; g.strokeRect(x + 0.5, y + 0.5, ww - 1, hh - 1);
      const cols = [CYAN, REDN, YELLOW, CYAN, CYAN, REDN, CYAN];
      tubeWord(g, "THERAPY", x + ww / 2, y + hh * 0.34, Math.min(13, hh * 0.38), cols);
      tubeWord(g, "TOASTER", x + ww / 2, y + hh * 0.68, Math.min(13, hh * 0.38), cols);
    } else if (kind === "toaster-tube") {
      g.fillStyle = "#08080c"; g.fillRect(x, y, ww, hh);
      neonStrokeOff(g, function (p) { p.strokeRect(x + 1, y + 1, ww - 2, hh - 2); }, CYAN, 1.2, 0.85);
      neonWord(g, "TOASTED", x + ww / 2, y + hh / 2, Math.min(13, hh * 0.52), CYAN, ww - 6);
    } else if (kind === "skull-tube") {
      g.fillStyle = "#100208"; g.fillRect(x, y, ww, hh);
      neonStrokeOff(g, function (p) { p.strokeRect(x + 1, y + 1, ww - 2, hh - 2); }, REDN, 1.3, 0.9);
      drawSkullFace(g, x + ww / 2, y + hh / 2, Math.min(ww, hh) * 0.42, YELLOW);
    } else if (kind === "logo-card") {
      g.fillStyle = "#0a0a0c"; g.fillRect(x, y, ww, hh);
      g.strokeStyle = YELLOW; g.lineWidth = 1.4; g.strokeRect(x + 0.5, y + 0.5, ww - 1, hh - 1);
      drawCautionBar(g, x, y, ww, 4);
      drawCautionBar(g, x, y + hh - 4, ww, 4);
      /* logo is composited live if ready; baked fallback text */
      neonWord(g, "MR.TOASTY", x + ww / 2, y + hh / 2, Math.min(12, hh * 0.38), YELLOW, ww - 8);
    } else {
      /* neon-text */
      g.fillStyle = "#08080c"; g.fillRect(x, y, ww, hh);
      neonStrokeOff(g, function (p) { p.strokeRect(x + 1, y + 1, ww - 2, hh - 2); }, col, 1.2, 0.85);
      const lines = spec.lines || [spec.label || ""];
      const lh = hh / (lines.length + 0.4);
      for (let i = 0; i < lines.length; i++) {
        neonWord(g, lines[i], x + ww / 2, y + lh * (i + 0.75), Math.min(13, lh * 0.75), col, ww - 6);
      }
    }
  }

  const CITY_SIGNS = [
    { kind: "therapy-tubes", label: "THERAPY TOASTER", col: YELLOW, w: 118, h: 36 },
    { kind: "caution-card", title: "PROUDLY", sub: "VETERAN-OWNED", col: YELLOW, label: "PROUDLY VETERAN-OWNED", w: 112, h: 32 },
    { kind: "logo-card", label: "MR.TOASTY", col: YELLOW, w: 96, h: 34, logo: 1 },
    { kind: "caution-card", title: "BURNT", sub: "OFFERINGS", col: REDN, label: "BURNT OFFERINGS", w: 92, h: 30 },
    { kind: "neon-text", lines: ["Twitter"], col: CYAN, label: "Twitter", w: 72, h: 20 },
    { kind: "neon-text", lines: ["ARTCADE"], col: CYAN, label: "ARTCADE", w: 80, h: 20 },
    { kind: "toaster-tube", label: "TOASTED", col: CYAN, w: 70, h: 20 },
    { kind: "neon-text", lines: ["THE CRYPT"], col: YELLOW, label: "THE CRYPT", w: 84, h: 20 },
    { kind: "neon-text", lines: ["TOASTY BROS"], col: YELLOW, label: "TOASTY BROS", w: 96, h: 20 },
    { kind: "neon-text", lines: ["NO SIGNAL"], col: CYAN, label: "NO SIGNAL", w: 86, h: 20 },
    { kind: "neon-text", lines: ["SKULLZ"], col: REDN, label: "SKULLZ", w: 70, h: 20 },
    { kind: "neon-text", lines: ["CRUMB", "DUNGEON"], col: AMB, label: "CRUMB DUNGEON", w: 80, h: 28 },
    { kind: "neon-text", lines: ["TOASTER PIT"], col: AMB, label: "TOASTER PIT", w: 96, h: 20 },
    { kind: "skull-tube", label: "x_x", col: YELLOW, w: 44, h: 22 },
    { kind: "neon-text", lines: ["TOASTER", "KART"], col: CYAN, label: "TOASTER KART", w: 72, h: 28 }
  ];

  function bakeNeonSkyline() {
    antennas.length = 0;
    cityFlickers = [];
    citySigns = [];
    cityBillboards = [];
    const pad = PARALLAX_PAD;
    const rnd = seedRng(0x544F4132 ^ ((w * 17 + h * 11) >>> 0));

    function makeLayer(layer) {
      /* canvas reaches from just under the HUD/logo down to the horizon so
         gutter towers can rise beside the logo, like the Home side-city. */
      const bandH = layer === 0 ? (isMobile ? 128 : 230) : (isMobile ? 96 : 178);
      const cw = w + pad * 2;
      const ch = Math.max(bandH + 36, Math.round(L.hz - (isMobile ? 62 : 70)));
      return bake(cw, ch, function (g, ww, hh) {
        const base = hh;
        let x = -8;
        const styles = ["glass", "brick", "deco", "brutal"];
        const minW = layer === 0 ? (isMobile ? 22 : 28) : (isMobile ? 32 : 46);
        const maxW = layer === 0 ? (isMobile ? 52 : 70) : (isMobile ? 70 : 120);
        const gap = layer === 0 ? (isMobile ? 3 : 5) : (isMobile ? 6 : 10);
        let signBudget = layer === 1 ? (isMobile ? 6 : 12) : (isMobile ? 2 : 5);
        let bIdx = 0;
        while (x < cw) {
          const bw = lerp(minW, maxW, rnd() * 0.7 + rnd() * 0.3);
          const tall = rnd() < (layer === 0 ? 0.18 : 0.28);
          const bh = lerp(bandH * 0.28, bandH, Math.pow(rnd(), tall ? 0.55 : 0.85));
          const by = base - bh;
          const style = styles[(rnd() * styles.length) | 0];
          const tone = (layer === 0 ? 10 : 16) + (style === "brick" ? 7 : 0) + ((rnd() * 5) | 0);
          /* body */
          g.fillStyle = "rgb(" + tone + "," + (tone - 1) + "," + (tone + 3) + ")";
          g.fillRect(x, by, bw, bh);
          /* RGB edge fringe like Home */
          if (layer === 1) {
            g.fillStyle = "rgba(0,240,255,0.35)"; g.fillRect(x, by, 1.2, bh);
            g.fillStyle = "rgba(255,30,60,0.28)"; g.fillRect(x + bw - 1.2, by, 1.2, bh);
          } else {
            g.strokeStyle = "rgba(255,212,0,0.10)"; g.lineWidth = 1; g.strokeRect(x + 0.5, by + 0.5, bw - 1, bh);
          }
          /* roof cap */
          g.fillStyle = layer === 1 ? "rgba(255,212,0,0.22)" : "rgba(255,212,0,0.10)";
          g.fillRect(x - 1, by - 3, bw + 2, 3);

          /* windows */
          const padX = layer === 0 ? 3 : 6, padY = 7;
          const cell = layer === 0 ? 5.5 : 8;
          const cols = Math.max(2, Math.floor((bw - padX * 2) / cell));
          const stepX = (bw - padX * 2) / cols;
          const cellW = stepX * (style === "glass" ? 0.78 : 0.56);
          const stepY = layer === 0 ? 6 : 10;
          const cellH = stepY * 0.52;
          let floor = 0;
          for (let wy = by + padY; wy < base - 6; wy += stepY) {
            floor++;
            if (layer === 1 && floor % 8 === 3) {
              g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(x + 2, wy, bw - 4, stepY * 0.7);
              continue;
            }
            const clusterLit = rnd() > (layer === 0 ? 0.42 : 0.32);
            let span = 0, spanCol = YELLOW;
            for (let ci = 0; ci < cols; ci++) {
              if (span <= 0) {
                span = 1 + ((rnd() * 3) | 0);
                const ck = rnd();
                spanCol = ck < 0.14 ? CYAN : ck < 0.22 ? REDN : (ck < 0.36 ? AMB : YELLOW);
              }
              span--;
              const lit = clusterLit && rnd() > 0.18;
              if (!lit) continue;
              const wx = x + padX + ci * stepX + (stepX - cellW) * 0.5;
              g.fillStyle = spanCol;
              g.globalAlpha = 0.35 + rnd() * 0.55;
              g.fillRect(wx, wy, cellW, cellH);
              g.globalAlpha = 1;
              if (layer === 1 && rnd() < 0.12 && cityFlickers.length < (isMobile ? 18 : 40)) {
                cityFlickers.push({ layer: layer, x: wx, y: wy, w: cellW, h: cellH, col: spanCol, ph: rnd() * TAU, rate: 0.5 + rnd() * 1.6, by: by, bh: bh, base: base });
              }
            }
          }

          /* rooftop gear */
          if (rnd() < 0.4) {
            const ah = 8 + rnd() * (layer === 1 ? 22 : 16);
            const ax = x + bw * (0.3 + rnd() * 0.4);
            g.strokeStyle = layer === 1 ? "rgba(255,212,0,0.55)" : "rgba(255,212,0,0.22)";
            g.lineWidth = 1; g.beginPath(); g.moveTo(ax, by); g.lineTo(ax, by - ah); g.stroke();
            antennas.push({ layer: layer, x: ax, y: by - ah, hh: hh, ph: rnd() * TAU, sp: 1.1 + rnd() * 2.2 });
          }
          if (layer === 1 && rnd() < 0.28) {
            /* water tank / HVAC */
            const tw = 8 + rnd() * 12, th = 6 + rnd() * 8;
            const tx = x + 4 + rnd() * Math.max(2, bw - tw - 8);
            g.fillStyle = "#16161c"; g.fillRect(tx, by - th, tw, th);
            g.strokeStyle = "rgba(0,240,255,0.35)"; g.strokeRect(tx, by - th, tw, th);
          }

          /* neon signs / billboards on mid (and a few far) roofs or facades */
          if (signBudget > 0 && bw > 36 && bh > 50 && rnd() < (layer === 1 ? 0.55 : 0.22)) {
            const spec = CITY_SIGNS[(bIdx * 3 + (rnd() * CITY_SIGNS.length) | 0) % CITY_SIGNS.length];
            const sw = Math.min(spec.w, bw + 8), sh = spec.h;
            const roof = rnd() < 0.7;
            const sx = x + (bw - sw) * 0.5, sy = roof ? by - sh - 5 : by + 10 + rnd() * Math.max(4, bh * 0.25);
            paintSign(g, sx, sy, sw, sh, spec);
            citySigns.push({
              layer: layer, x: sx, y: sy, w: sw, h: sh, spec: spec,
              ph: rnd() * TAU, hh: hh, dropout: 0, buzz: 0.6 + rnd() * 1.4
            });
            if (spec.logo) cityBillboards.push({ layer: layer, x: sx, y: sy, w: sw, h: sh, hh: hh });
            signBudget--;
          }
          x += bw + gap + rnd() * gap;
          bIdx++;
        }

        /* tall gutter towers with large neon — Home composition, center kept open for the logo */
        if (true) {
          const ranges = isMobile ? [[0.00, 0.22], [0.78, 1.00]] : [[0.00, 0.26], [0.74, 1.00]];
          const hero = layer === 1
            ? CITY_SIGNS.slice()
            : CITY_SIGNS.filter(function (s) { return s.kind === "neon-text" || s.kind === "toaster-tube"; });
          let si = layer * 3;
          for (let r = 0; r < ranges.length; r++) {
            const x0 = ranges[r][0] * w + pad, x1 = ranges[r][1] * w + pad;
            let gx = x0 + 4 + rnd() * 8;
            let n = 0;
            while (gx < x1 - 36 && n < (isMobile ? 2 : 4)) {
              const bw = lerp(layer === 1 ? 52 : 36, layer === 1 ? 110 : 72, rnd());
              const top = lerp(10, hh * 0.22, rnd());
              const bh = base - top, by = top;
              const tone = (layer === 0 ? 9 : 15) + ((rnd() * 5) | 0);
              g.fillStyle = "rgb(" + tone + "," + (tone - 1) + "," + (tone + 4) + ")";
              g.fillRect(gx, by, bw, bh);
              if (layer === 1) {
                g.fillStyle = "rgba(0,240,255,0.4)"; g.fillRect(gx, by, 1.4, bh);
                g.fillStyle = "rgba(255,30,60,0.32)"; g.fillRect(gx + bw - 1.4, by, 1.4, bh);
              }
              g.fillStyle = layer === 1 ? "rgba(255,212,0,0.28)" : "rgba(255,212,0,0.12)";
              g.fillRect(gx - 2, by - 4, bw + 4, 4);
              /* windows */
              const cell = layer === 0 ? 6 : 8, padX = 5, stepY = layer === 0 ? 7 : 10;
              const cols = Math.max(2, Math.floor((bw - padX * 2) / cell));
              const stepX = (bw - padX * 2) / cols;
              const cellW = stepX * 0.6, cellH = stepY * 0.52;
              for (let wy = by + 10; wy < base - 8; wy += stepY) {
                if (layer === 1 && ((wy / stepY) | 0) % 8 === 2) continue;
                const clusterLit = rnd() > 0.28;
                let spanCol = YELLOW;
                for (let ci = 0; ci < cols; ci++) {
                  if (ci % 3 === 0) {
                    const ck = rnd();
                    spanCol = ck < 0.16 ? CYAN : ck < 0.24 ? REDN : (ck < 0.38 ? AMB : YELLOW);
                  }
                  if (!(clusterLit && rnd() > 0.16)) continue;
                  const wx = gx + padX + ci * stepX;
                  g.fillStyle = spanCol; g.globalAlpha = 0.5 + rnd() * 0.5;
                  g.fillRect(wx, wy, cellW, cellH); g.globalAlpha = 1;
                }
              }
              /* antenna */
              const ax = gx + bw * 0.5, ah = 10 + rnd() * 18;
              g.strokeStyle = "rgba(255,212,0,0.55)"; g.beginPath(); g.moveTo(ax, by); g.lineTo(ax, by - ah); g.stroke();
              antennas.push({ layer: layer, x: ax, y: by - ah, hh: hh, ph: rnd() * TAU, sp: 1.2 + rnd() * 2 });
              /* 1-2 large signs */
              if (layer === 1 || rnd() < 0.55) {
                const spec = hero[si % hero.length]; si++;
                const sw = Math.min(Math.max(spec.w, isMobile ? 64 : 90) + (isMobile ? 0 : 10), bw + 24);
                const sh = Math.max(spec.h, isMobile ? 18 : 26) + (isMobile ? 2 : 6);
                const sx = gx + (bw - sw) * 0.5, sy = by + 8;
                paintSign(g, sx, sy, sw, sh, spec);
                citySigns.push({ layer: layer, x: sx, y: sy, w: sw, h: sh, spec: spec, ph: rnd() * TAU, hh: hh, dropout: 0, buzz: 0.6 + rnd() * 1.4 });
                if (spec.logo) cityBillboards.push({ layer: layer, x: sx, y: sy, w: sw, h: sh, hh: hh });
                if (layer === 1 && bh > 140 && rnd() < 0.7) {
                  const spec2 = hero[si % hero.length]; si++;
                  const sw2 = Math.min(spec2.w, bw - 4), sh2 = spec2.h;
                  const sy2 = by + sh + 18;
                  paintSign(g, gx + (bw - sw2) * 0.5, sy2, sw2, sh2, spec2);
                  citySigns.push({ layer: layer, x: gx + (bw - sw2) * 0.5, y: sy2, w: sw2, h: sh2, spec: spec2, ph: rnd() * TAU, hh: hh, dropout: 0, buzz: 0.7 + rnd() * 1.2 });
                }
              }
              gx += bw + lerp(6, 16, rnd());
              n++;
            }
          }
        }
      }, Math.min(dpr, 1.5));
    }
    farCanvas = makeLayer(0);
    midCanvas = makeLayer(1);
    placeSkyActors();
  }

  function placeSkyActors() {
    searchlights = [];
    blimps = [];
    drones = [];
    holotoasts = [];
    const ns = isMobile ? 1 : 2;
    for (let i = 0; i < ns; i++) {
      searchlights.push({
        x: w * (isMobile ? 0.5 : (i === 0 ? 0.22 : 0.78)),
        y: L.hz - 4,
        ang: rand(-0.7, 0.7),
        sp: rand(0.18, 0.32) * (i ? -1 : 1),
        col: i ? CYAN : YELLOW,
        len: (isMobile ? 140 : 220) + rand(0, 40)
      });
    }
    const nb = isMobile ? 1 : 2;
    for (let i = 0; i < nb; i++) {
      blimps.push({
        x: rand(0, w), y: rand(L.hz * 0.12, L.hz * 0.42),
        sp: rand(8, 16) * (chance(0.5) ? 1 : -1),
        ph: rand(0, TAU),
        label: pick(["TOASTED", "ARTCADE", "SKULLZ", "TOASTY"]),
        col: chance(0.5) ? CYAN : YELLOW,
        s: isMobile ? 0.75 : 1
      });
    }
    const nd = isMobile ? 0 : 4;
    for (let i = 0; i < nd; i++) {
      drones.push({
        x: rand(0, w), y: rand(20, L.hz * 0.55),
        vx: rand(18, 36) * (chance(0.5) ? 1 : -1),
        vy: 0, ph: rand(0, TAU),
        col: chance(0.5) ? CYAN : REDN
      });
    }
    const nh = isMobile ? 0 : 2;
    for (let i = 0; i < nh; i++) {
      holotoasts.push({
        x: rand(w * 0.15, w * 0.85), y: rand(L.hz * 0.2, L.hz * 0.5),
        sp: rand(10, 18) * (i ? -1 : 1), ph: rand(0, TAU), s: isMobile ? 10 : 14
      });
    }
  }

  function signCanvasPos(s, o) {
    const ox = s.layer === 0 ? o.fx : o.mx;
    const cvs = s.layer === 0 ? farCanvas : midCanvas;
    return { x: ox + s.x, y: L.hz - cvs.ch + s.y };
  }

  function drawNeonCityLive(t, dt) {
    const sk = skyNow, hz = L.hz, o = skylineOffsets(parX);
    const night = sk.lights;
    const acid = weather.kind === "acid";
    const vx0 = camMode ? cam.x - 160 : -1e9, vx1 = camMode ? cam.x + vw / cam.z + 160 : 1e9;

    /* day veil so baked windows don't overpower a bright sky */
    if (night < 0.45) {
      const veilH = midCanvas ? midCanvas.ch : (isMobile ? 140 : 250);
      ctx.fillStyle = "rgba(10,14,24," + ((0.45 - night) * 1.35) + ")";
      ctx.fillRect(0, Math.max(0, hz - veilH), w, veilH);
    }

    /* window flickers */
    if (night > 0.35 && !reduced && !isMobile && quality < 2) {
      ctx.globalCompositeOperation = "lighter";
      const cap = isMobile ? 12 : 24;
      for (let i = 0; i < cityFlickers.length && i < cap; i++) {
        const f = cityFlickers[i];
        { const fx = o.mx + f.x; if (fx < vx0 || fx > vx1) continue; }
        const on = 0.5 + 0.5 * Math.sin(t * f.rate + f.ph);
        if (on < 0.15 && Math.sin(t * f.rate * 7 + f.ph) > 0.6) continue;
        const p = signCanvasPos(f, o);
        ctx.globalAlpha = night * 0.45 * on;
        ctx.fillStyle = f.col;
        ctx.fillRect(p.x, p.y, f.w, f.h);
      }
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    }

    /* neon buzz / dropout + logo composite on reserved billboards */
    for (let i = 0; i < citySigns.length; i++) {
      const s = citySigns[i];
      const p = signCanvasPos(s, o);
      if (p.x + s.w < vx0 || p.x > vx1) continue;
      if (s.dropout > 0) {
        s.dropout -= dt;
        ctx.fillStyle = "rgba(6,6,10,0.82)"; ctx.fillRect(p.x, p.y, s.w, s.h);
        continue;
      }
      if (!reduced && Math.random() < 0.0018 * (isMobile ? 0.6 : 1)) s.dropout = rand(0.06, 0.28);
      if (night > 0.25 && quality < 2) {
        const pulse = 0.35 + 0.25 * Math.sin(t * s.buzz + s.ph);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = night * pulse * (acid ? 0.45 : 0.65);
        ctx.fillStyle = s.spec.col || YELLOW;
        ctx.fillRect(p.x + 2, p.y + 2, s.w - 4, 2);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      }
    }
    if (logoReady) {
      for (let i = 0; i < cityBillboards.length; i++) {
        const b = cityBillboards[i], p = signCanvasPos(b, o);
        if (p.x + b.w < vx0 || p.x > vx1) continue;
        const img = logoImg(); if (!img) continue;
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        const pad = 6, availW = b.w - pad * 2, availH = b.h - 12;
        const sc = Math.min(availW / iw, availH / ih);
        const lw = iw * sc, lh = ih * sc;
        ctx.drawImage(img, p.x + (b.w - lw) / 2, p.y + (b.h - lh) / 2, lw, lh);
      }
    }

    /* searchlights */
    if (!reduced && night > 0.35) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, w, hz); ctx.clip();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < searchlights.length; i++) {
        const Lgt = searchlights[i];
        Lgt.ang += Lgt.sp * dt;
        if (Lgt.ang > 0.75 || Lgt.ang < -0.75) Lgt.sp *= -1;
        const ang = Lgt.ang, len = Lgt.len, spread = 0.18;
        const tipX = Lgt.x + Math.sin(ang) * len, tipY = Lgt.y - Math.cos(ang) * len;
        const grd = ctx.createLinearGradient(Lgt.x, Lgt.y, tipX, tipY);
        const rgbaCol = Lgt.col === CYAN ? "0,240,255" : (acid ? "160,255,80" : "255,212,0");
        grd.addColorStop(0, "rgba(" + rgbaCol + "," + (0.16 * night) + ")");
        grd.addColorStop(1, "rgba(" + rgbaCol + ",0)");
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.moveTo(Lgt.x, Lgt.y);
        ctx.lineTo(Lgt.x + Math.sin(ang - spread) * len, Lgt.y - Math.cos(ang - spread) * len);
        ctx.lineTo(Lgt.x + Math.sin(ang + spread) * len, Lgt.y - Math.cos(ang + spread) * len);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    /* blimps */
    for (let i = 0; i < blimps.length; i++) {
      const b = blimps[i];
      b.x += b.sp * dt;
      b.y += Math.sin(t * 0.7 + b.ph) * 4 * dt;
      if (b.x > w + 80) { b.x = -80; b.y = rand(L.hz * 0.12, L.hz * 0.42); }
      if (b.x < -80) { b.x = w + 80; b.y = rand(L.hz * 0.12, L.hz * 0.42); }
      const sc = b.s, bw = 46 * sc, bh = 16 * sc;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = "#12141a";
      ctx.beginPath(); ctx.ellipse(0, 0, bw / 2, bh / 2, 0, 0, TAU); ctx.fill();
      neonStrokeOff(ctx, function (p) { p.ellipse(0, 0, bw / 2, bh / 2, 0, 0, TAU); }, b.col, 1.2, 0.9);
      ctx.fillStyle = "#0a0a0c"; ctx.fillRect(-8 * sc, bh / 2 - 1, 16 * sc, 6 * sc);
      neonWord(ctx, b.label, 0, 0, Math.max(6, 7 * sc), b.col, bw - 8);
      ctx.restore();
    }

    /* drones */
    for (let i = 0; i < drones.length; i++) {
      const d = drones[i];
      d.x += d.vx * dt; d.y += Math.sin(t * 2 + d.ph) * 10 * dt;
      if (d.x > w + 20) d.x = -20;
      if (d.x < -20) d.x = w + 20;
      if (d.y < 10) d.y = 10;
      if (d.y > hz - 20) d.y = hz - 20;
      const blink = Math.sin(t * 8 + d.ph) > 0;
      ctx.fillStyle = "#1a1a20";
      ctx.fillRect(d.x - 5, d.y - 1.5, 10, 3);
      ctx.strokeStyle = "rgba(255,212,0,0.4)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(d.x - 7, d.y); ctx.lineTo(d.x - 3, d.y); ctx.moveTo(d.x + 3, d.y); ctx.lineTo(d.x + 7, d.y); ctx.stroke();
      if (blink) {
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = d.col; ctx.globalAlpha = 0.9;
        ctx.fillRect(d.x - 1.2, d.y - 1.2, 2.4, 2.4);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      }
    }

    /* holographic toast motes (Home's flying cyan/red pips) */
    if (night > 0.3) {
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < holotoasts.length; i++) {
        const h = holotoasts[i];
        h.x += h.sp * dt; h.y += Math.sin(t * 1.4 + h.ph) * 8 * dt;
        if (h.x > w + 20) h.x = -20;
        if (h.x < -20) h.x = w + 20;
        ctx.globalAlpha = 0.45 + 0.3 * Math.sin(t * 3 + h.ph);
        ctx.fillStyle = i % 2 ? CYAN : REDN;
        ctx.beginPath(); ctx.ellipse(h.x, h.y, h.s, h.s * 0.38, 0, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    }

    /* slow moving scanline */
    if (!reduced && !isMobile) {
      const sy = ((t * 22) % (hz + 40)) - 20;
      ctx.fillStyle = acid ? "rgba(160,255,80,0.05)" : "rgba(0,240,255,0.04)";
      ctx.fillRect(0, sy, w, 2);
    }

    /* brief RGB glitch slice */
    if (!reduced && !isMobile) {
      if (skyGlitch.on > 0) {
        skyGlitch.on -= dt;
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = "rgba(255,30,60,0.18)";
        ctx.fillRect(skyGlitch.x + skyGlitch.dx, skyGlitch.y, skyGlitch.w, skyGlitch.h);
        ctx.fillStyle = "rgba(0,240,255,0.16)";
        ctx.fillRect(skyGlitch.x - skyGlitch.dx, skyGlitch.y + 2, skyGlitch.w, skyGlitch.h);
        ctx.restore();
      } else if (Math.random() < dt * 0.15) {
        skyGlitch = { on: rand(0.08, 0.22), x: rand(0, w * 0.7), y: rand(0, hz * 0.7), w: rand(40, 160), h: rand(8, 28), dx: rand(2, 6) };
      }
    }
  }

  /* hook baked skyline over the v5 silhouettes, then draw live actors after drawSky */
  const _bakeBackdropsV6 = bakeBackdrops;
  bakeBackdrops = function () {
    _bakeBackdropsV6();
    bakeNeonSkyline();
  };
  const _drawSkyV6 = drawSky;
  drawSky = function (t, dt) {
    _drawSkyV6(t, dt);
    drawNeonCityLive(t, dt);
  };
  const _initSkyBitsV6 = initSkyBits;
  initSkyBits = function () {
    _initSkyBitsV6();
    /* a few extra cyan stars, Home-style */
    const n = isMobile ? 8 : 18;
    for (let i = 0; i < n; i++) stars2.push({ x: rand(0, w), y: rand(0, L.hz * 0.7), ph: rand(0, TAU), sp: rand(1, 4), s: rand(0.9, 1.8), cyan: 1 });
  };

  /* =====================================================================
     v7: phone camera. Touch phones get the full desktop-style town as a
     fixed world (WORLD_W x WORLD_H) and the canvas is a viewport onto it.
     Pinch to zoom (centered on the pinch midpoint), one-finger drag to pan,
     double-tap to toggle zoom, +/- buttons. Desktop is untouched.
     ===================================================================== */
  const elZoomCtl = $("zoomctl"), elZin = $("zin"), elZout = $("zout"), elZfit = $("zfit");
  function dropX() { return camMode ? rand(cam.x - 40, cam.x + vw / cam.z + 40) : rand(-40, w + 40); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

  function wantCamMode() {
    const q = Q.get("cam");
    if (q === "1") return true;
    if (q === "0") return false;
    const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    const mobUA = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const small = Math.min(window.innerWidth, window.innerHeight) < 820;
    return (coarse || mobUA) && small;
  }
  function camLimits() {
    const zc = Math.min(vw / w, vh / h), zd = Math.max(vw / w, vh / h);
    cam.zMin = zc; cam.zDef = zd; cam.zMax = Math.max(3, zd * 2);
  }
  function camClamp() {
    const ww = vw / cam.z, hh = vh / cam.z;
    cam.x = ww >= w ? (w - ww) / 2 : clamp(cam.x, 0, w - ww);
    cam.y = hh >= h ? (h - hh) / 2 : clamp(cam.y, 0, h - hh);
  }
  /* world point to keep at the viewport centre in the default view */
  function camHomePoint() {
    const hx = w * 0.5;
    const hy = L ? (L.by0 + L.ry) * 0.5 : h * 0.62;
    return { x: hx, y: hy };
  }
  function camGoDefault(animate) {
    const p = camHomePoint();
    camTo(cam.zDef, p.x, p.y, vw / 2, vh / 2, animate ? 0.35 : 0);
  }
  /* zoom to z with world point (fx,fy) pinned at screen point (sx,sy) */
  function camTo(z, fx, fy, sx, sy, dur) {
    z = clamp(z, cam.zMin, cam.zMax);
    if (!dur) { cam.anim = null; cam.z = z; cam.x = fx - sx / z; cam.y = fy - sy / z; camClamp(); camFlags(); return; }
    cam.anim = { t: 0, dur: dur, z0: cam.z, z1: z, fx: fx, fy: fy, sx: sx, sy: sy };
  }
  function camZoomBy(f, sx, sy) {
    if (sx === undefined) { sx = vw / 2; sy = vh / 2; }
    camTo(cam.z * f, cam.x + sx / cam.z, cam.y + sy / cam.z, sx, sy, 0.22);
  }
  /* rubber-band back into the allowed zoom range after a pinch */
  function camSettle() {
    if (cam.z < cam.zMin - 0.001 || cam.z > cam.zMax + 0.001) camTo(clamp(cam.z, cam.zMin, cam.zMax), cam.x + vw / 2 / cam.z, cam.y + vh / 2 / cam.z, vw / 2, vh / 2, 0.2);
  }
  function camToggleFit() {
    if (cam.z > cam.zMin * 1.08) camTo(cam.zMin, w / 2, h / 2, vw / 2, vh / 2, 0.35);
    else camGoDefault(true);
  }
  function camDoubleTap(sx, sy) {
    const wx = cam.x + sx / cam.z, wy = cam.y + sy / cam.z;
    if (cam.z > cam.zDef * 1.3) camGoDefault(true);
    else camTo(Math.min(cam.zMax, Math.max(2.4, cam.zDef * 2.2)), wx, wy, sx, sy, 0.3);
  }
  function camFlags() {
    cam.atDef = Math.abs(cam.z - cam.zDef) < 0.02;
    /* touch-action: let the page scroll vertically while the whole world height is visible */
    const wholeH = vh / cam.z >= h - 0.5;
    const ta = camMode ? (wholeH ? "pan-y" : "none") : "none";
    if (ta !== cam.touchAction) { cam.touchAction = ta; canvas.style.touchAction = ta; }
  }
  function camStep(dt) {
    const a = cam.anim;
    if (a) {
      a.t += dt;
      const e = easeOut(Math.min(1, a.t / a.dur));
      const z = Math.exp(Math.log(a.z0) + (Math.log(a.z1) - Math.log(a.z0)) * e);
      cam.z = z; cam.x = a.fx - a.sx / z; cam.y = a.fy - a.sy / z;
      camClamp();
      if (a.t >= a.dur) cam.anim = null;
    } else if (cam.vx || cam.vy) {
      cam.x += cam.vx * dt; cam.y += cam.vy * dt;
      const k = Math.exp(-dt * 4.2);
      cam.vx *= k; cam.vy *= k;
      if (Math.abs(cam.vx) < 6 && Math.abs(cam.vy) < 6) { cam.vx = 0; cam.vy = 0; }
      camClamp();
    }
    camFlags();
  }
  /* screen CSS px -> world px */
  function toWorld(sx, sy) { return { x: cam.x + sx / cam.z, y: cam.y + sy / cam.z }; }

  /* called at the start of every frame */
  function camApply() {
    if (!camMode) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ww = vw / cam.z, hh = vh / cam.z;
    if (ww > w + 0.5 || hh > h + 0.5 || cam.x < 0 || cam.y < 0) {
      /* letterbox: sky colour above the world, dark ground below */
      const t = skyNow ? skyNow.top : [2, 3, 8];
      ctx.fillStyle = "rgb(" + (t[0] | 0) + "," + (t[1] | 0) + "," + (t[2] | 0) + ")";
      ctx.fillRect(0, 0, vw, vh);
      const gy = (h - cam.y) * cam.z;
      if (gy < vh) { ctx.fillStyle = "#050400"; ctx.fillRect(0, Math.max(0, gy), vw, vh - Math.max(0, gy)); }
    }
    const S = dpr * cam.z;
    ctx.setTransform(S, 0, 0, S, -cam.x * S, -cam.y * S);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  }
  function camEnd() { if (camMode) ctx.restore(); }

  /* ---------- buttons ---------- */
  function bindZoomButtons() {
    if (!elZoomCtl) return;
    const stop = function (e) { e.stopPropagation(); };
    ["touchstart", "mousedown"].forEach(function (ev) { elZoomCtl.addEventListener(ev, stop, { passive: true }); });
    if (elZin) elZin.addEventListener("click", function (e) { e.stopPropagation(); fadeHint(); camZoomBy(1.55); });
    if (elZout) elZout.addEventListener("click", function (e) { e.stopPropagation(); fadeHint(); camZoomBy(1 / 1.55); });
    if (elZfit) elZfit.addEventListener("click", function (e) { e.stopPropagation(); fadeHint(); camToggleFit(); });
  }
  bindZoomButtons();
  function showZoomUi(on) { if (elZoomCtl) elZoomCtl.classList.toggle("on", !!on); }

  /* =====================================================================
     v8: street life (lamps, trash cans, cafe sets + patio umbrellas, bench,
     planters, hydrant, toast cart, newsstand, string lights, a cat),
     a real Supercharger station off Main St, bigger working traffic lights,
     and a red flying Roadster gliding through the sky.
     Everything is baked once and drawn cheaply; reduced-motion = static.
     ===================================================================== */
  const street = [];
  const wisps = [];
  let strings = [];
  let cat = null, catWait = 9;
  const RED = "#ff3b3b", GREEN = "#39ff88";

  /* ---------- sprites ---------- */
  function spr(cw, ch, fn) {
    return bake(cw, ch, function (g) { g.translate(cw / 2, ch - 2); g.lineJoin = "round"; fn(g); }, dpr * 1.5);
  }
  function drawSpr(img, x, y, sc, flip) {
    const ww = img.cw * sc, hh = img.ch * sc;
    if (flip) { ctx.save(); ctx.translate(x, 0); ctx.scale(-1, 1); ctx.drawImage(img, -ww / 2, y - (img.ch - 2) * sc, ww, hh); ctx.restore(); }
    else ctx.drawImage(img, x - ww / 2, y - (img.ch - 2) * sc, ww, hh);
  }
  function ol(g, col, lw) { g.strokeStyle = col || YELLOW; g.lineWidth = lw || 0.9; g.stroke(); }
  function umbrellaSprite(col, light) {
    return spr(70, 62, function (g) {
      /* table + chairs */
      g.fillStyle = "#2a2a30"; g.fillRect(-1, -13, 2, 13);
      g.beginPath(); g.ellipse(0, -1, 5.5, 1.6, 0, 0, TAU); g.fill();
      g.fillStyle = "#14141a"; g.beginPath(); g.ellipse(0, -13, 11.5, 3.6, 0, 0, TAU); g.fill(); ol(g, YELLOW, 1);
      for (let s = -1; s <= 1; s += 2) {
        const cx = s * 19;
        g.fillStyle = "#2a2a30";
        g.fillRect(cx - 3.6, -7, 1.1, 7); g.fillRect(cx + 2.5, -7, 1.1, 7);
        g.fillRect(cx - 4.6, -8.4, 9.2, 2);
        g.fillRect(s > 0 ? cx + 3 : cx - 4.6, -16, 1.8, 8);
        g.strokeStyle = "rgba(255,212,0,0.7)"; g.lineWidth = 0.6; g.strokeRect(cx - 4.6, -8.4, 9.2, 2);
      }
      /* candle */
      g.fillStyle = RED; g.fillRect(-1, -16.2, 2, 3);
      if (!col) return;
      /* pole + dome canopy */
      g.fillStyle = "#3a3a42"; g.fillRect(-0.9, -44, 1.8, 31);
      const top = -56, bot = -38, hw = 29;
      g.beginPath(); g.moveTo(-hw, bot);
      g.quadraticCurveTo(-hw + 2, top + 3, 0, top);
      g.quadraticCurveTo(hw - 2, top + 3, hw, bot);
      const n = 5, step = (2 * hw) / n;
      for (let i = 0; i < n; i++) g.quadraticCurveTo(hw - step * (i + 0.5), bot + 3.4, hw - step * (i + 1), bot);
      g.closePath();
      g.fillStyle = col; g.fill();
      g.save(); g.clip();
      for (let i = 0; i < n; i++) {
        if (i % 2) { g.fillStyle = "rgba(0,0,0,0.38)"; g.beginPath(); g.moveTo(0, top); g.lineTo(-hw + step * i, bot + 4); g.lineTo(-hw + step * (i + 1), bot + 4); g.closePath(); g.fill(); }
      }
      g.fillStyle = "rgba(255,255,255,0.22)"; g.beginPath(); g.ellipse(-8, top + 8, 9, 3.4, -0.35, 0, TAU); g.fill();
      g.restore();
      g.shadowColor = col; g.shadowBlur = 6;
      g.beginPath(); g.moveTo(-hw, bot);
      g.quadraticCurveTo(-hw + 2, top + 3, 0, top);
      g.quadraticCurveTo(hw - 2, top + 3, hw, bot);
      ol(g, light, 1.1);
      g.shadowBlur = 0;
      g.fillStyle = light; g.beginPath(); g.arc(0, top - 1.2, 1.4, 0, TAU); g.fill();
    });
  }
  function bakeStreetSprites() {
    S.gR = radial(64, [[0, "rgba(255,59,59,0.9)"], [0.4, "rgba(255,40,40,0.25)"], [1, "rgba(255,40,40,0)"]]);
    S.gC = radial(64, [[0, "rgba(0,240,255,0.85)"], [0.4, "rgba(0,200,255,0.22)"], [1, "rgba(0,200,255,0)"]]);
    S.gG = radial(64, [[0, "rgba(57,255,136,0.9)"], [0.4, "rgba(40,255,120,0.24)"], [1, "rgba(40,255,120,0)"]]);
    S.lamp = spr(40, 92, function (g) {
      g.fillStyle = "#26262c"; g.fillRect(-5.5, -4, 11, 4); ol(g, YELLOW, 0.6); g.fillRect(-3.4, -10, 6.8, 3.4);
      g.fillStyle = "#1a1a1f"; g.fillRect(-1.5, -70, 3, 66);
      g.fillStyle = "rgba(255,212,0,0.6)"; g.fillRect(-1.5, -70, 0.8, 66);
      g.strokeStyle = "#1a1a1f"; g.lineWidth = 2.2; g.beginPath(); g.moveTo(0, -66); g.quadraticCurveTo(0, -76, 9, -75); g.stroke();
      g.fillStyle = "#2b2b32"; roundRect(g, 5, -79, 15, 5.4, 2); g.fill(); ol(g, YELLOW, 0.8);
      g.fillStyle = "#FFF3B0"; g.fillRect(7.4, -74.6, 10.2, 1.6);
    });
    S.trash = [0, 1].map(function (v) {
      return spr(26, 34, function (g) {
        g.beginPath(); g.moveTo(-6, 0); g.lineTo(-7.4, -15); g.lineTo(7.4, -15); g.lineTo(6, 0); g.closePath();
        g.fillStyle = "#2a2c31"; g.fill(); ol(g, YELLOW, 0.9);
        g.strokeStyle = "rgba(255,212,0,0.32)"; g.lineWidth = 0.7;
        for (let i = -3; i <= 3; i += 3) { g.beginPath(); g.moveTo(i, -1.2); g.lineTo(i * 1.15, -14); g.stroke(); }
        if (v) {
          g.fillStyle = "#0a0a0c"; g.beginPath(); g.moveTo(-6, -15); g.quadraticCurveTo(-7, -23, 0, -22); g.quadraticCurveTo(7, -23, 6, -15); g.closePath(); g.fill();
          g.strokeStyle = "rgba(57,255,136,0.7)"; g.lineWidth = 0.8; g.stroke();
          g.fillStyle = "#3a3d44"; g.save(); g.translate(8, -18); g.rotate(0.5); g.fillRect(-1, -4, 11, 2.6); g.restore();
        } else {
          g.fillStyle = "#383b42"; g.fillRect(-8.4, -18.4, 16.8, 3.6); ol(g, YELLOW, 0.8); g.fillStyle = "#16161a"; g.fillRect(-2, -21, 4, 2.6);
        }
      });
    });
    S.cafe = [null, YELLOW, RED, CYAN].map(function (c, i) { return umbrellaSprite(c, i === 1 ? "#fff3b0" : i === 2 ? "#ffb0b0" : "#c8fdff"); });
    S.bench = spr(50, 28, function (g) {
      g.fillStyle = "#241b10";
      g.fillRect(-18, -9, 36, 2.4); g.fillRect(-18, -5.8, 36, 2.4); g.fillRect(-18, -17.5, 36, 2.2); g.fillRect(-18, -14, 36, 2.2);
      g.fillStyle = "#1a1a1f"; g.fillRect(-17.5, -18, 1.8, 12); g.fillRect(15.7, -18, 1.8, 12); g.fillRect(-16, -6, 2, 6); g.fillRect(14, -6, 2, 6);
      g.strokeStyle = "rgba(255,212,0,0.75)"; g.lineWidth = 0.7;
      g.strokeRect(-18, -9, 36, 2.4); g.strokeRect(-18, -5.8, 36, 2.4); g.strokeRect(-18, -17.5, 36, 2.2); g.strokeRect(-18, -14, 36, 2.2);
    });
    S.planter = spr(38, 40, function (g) {
      g.beginPath(); g.moveTo(-10, 0); g.lineTo(-11.5, -10); g.lineTo(11.5, -10); g.lineTo(10, 0); g.closePath(); g.fillStyle = "#1b1b20"; g.fill(); ol(g, YELLOW, 0.9);
      g.fillStyle = "#14502a";
      [[-7, -15, 6.5], [0, -19, 8], [7.5, -15, 6.5], [-3, -13, 6], [4, -13, 6]].forEach(function (b) { g.beginPath(); g.arc(b[0], b[1], b[2], 0, TAU); g.fill(); });
      g.fillStyle = "#1fa85a";
      [[-6, -17, 3.4], [2, -21, 3.6], [8, -16, 3]].forEach(function (b) { g.beginPath(); g.arc(b[0], b[1], b[2], 0, TAU); g.fill(); });
      g.strokeStyle = "rgba(57,255,136,0.55)"; g.lineWidth = 0.8; g.beginPath(); g.arc(0, -19, 8, Math.PI, TAU); g.stroke();
      [[-5, -22, YELLOW], [4, -25, "#ff5fa2"], [9, -19, YELLOW], [-9, -17, "#ff5fa2"]].forEach(function (f) { g.fillStyle = f[2]; g.beginPath(); g.arc(f[0], f[1], 1.3, 0, TAU); g.fill(); });
    });
    S.hydrant = spr(20, 24, function (g) {
      g.fillStyle = "#d8262c"; g.fillRect(-3.6, -11, 7.2, 11); g.fillRect(-5, -4, 10, 2.6); g.fillRect(-4.6, -3.6, 9.2, 3.6);
      g.beginPath(); g.arc(0, -11, 4.2, Math.PI, TAU); g.fill();
      g.fillStyle = YELLOW; g.fillRect(-1.4, -17, 2.8, 2.2); g.fillRect(-6.6, -9, 2.4, 3); g.fillRect(4.2, -9, 2.4, 3);
      g.fillStyle = "#7a1014"; g.fillRect(-3.8, -1.4, 7.6, 1.4);
      g.strokeStyle = "rgba(255,212,0,0.5)"; g.lineWidth = 0.6; g.strokeRect(-3.6, -11, 7.2, 11);
    });
    S.cart = spr(78, 70, function (g) {
      g.fillStyle = "#1a1a1e"; g.fillRect(-26, -20, 52, 15); ol(g, YELLOW, 1);
      g.fillStyle = "rgba(255,212,0,0.85)"; for (let i = 0; i < 6; i++) if (i % 2 === 0) g.fillRect(-26 + i * 8.66, -5.6, 8.66, 1.6);
      g.fillStyle = "#2c2c33"; g.fillRect(-28, -22.5, 56, 3); ol(g, YELLOW, 0.7);
      g.fillStyle = "#e8b050"; roundRect(g, -4.6, -17.5, 9.2, 9.2, 2.2); g.fill(); g.strokeStyle = "#6a4a00"; g.lineWidth = 0.7; g.stroke();
      g.fillStyle = "#1a1a1e"; g.beginPath(); g.arc(-4, -17.6, 2.2, 0, TAU); g.arc(4, -17.6, 2.2, 0, TAU); g.fill();
      g.fillStyle = YELLOW; g.font = "800 4.6px ui-monospace, monospace"; g.textAlign = "center"; g.fillText("HOT TOAST", 0, -9.6 + 0.4);
      g.fillStyle = "#050505"; g.beginPath(); g.arc(-17, -3, 4, 0, TAU); g.arc(17, -3, 4, 0, TAU); g.fill(); ol(g, YELLOW, 0.8);
      g.fillStyle = "#3a3a42"; g.fillRect(-26.5, -52, 1.6, 30); g.fillRect(24.9, -52, 1.6, 30);
      g.beginPath(); g.moveTo(-32, -42); g.lineTo(-24, -54); g.lineTo(24, -54); g.lineTo(32, -42); g.closePath();
      g.fillStyle = "#0a0a0a"; g.fill(); g.save(); g.clip();
      for (let i = -8; i < 8; i++) { if (i % 2 === 0) { g.fillStyle = YELLOW; g.fillRect(i * 4.2 + 2, -55, 4.2, 14); } }
      g.restore(); ol(g, YELLOW, 0.9);
      for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#0a0a0a" : YELLOW; g.beginPath(); g.arc(-28 + i * 8 + 4, -42, 4, 0, Math.PI); g.fill(); }
      g.fillStyle = "#555a62"; g.fillRect(14, -33, 3.4, 12);
    });
    S.news = spr(60, 70, function (g) {
      g.fillStyle = "#16161a"; g.fillRect(-21, -34, 42, 34); ol(g, YELLOW, 1);
      g.beginPath(); g.moveTo(-26, -34); g.lineTo(26, -34); g.lineTo(22, -46); g.lineTo(-22, -46); g.closePath(); g.fillStyle = "#2a1a10"; g.fill(); ol(g, YELLOW, 1);
      g.fillStyle = "#050505"; g.fillRect(-14, -45, 28, 9);
      g.fillStyle = YELLOW; g.font = "800 7px ui-monospace, monospace"; g.textAlign = "center"; g.fillText("NEWS", 0, -37.6);
      g.fillStyle = "#050505"; g.fillRect(-17, -30, 34, 16);
      const cols = [RED, CYAN, YELLOW, "#ff5fa2", GREEN, "#e8e8e8"];
      for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) { g.fillStyle = cols[(c + r * 2) % 6]; g.fillRect(-16 + c * 5.5, -29 + r * 7.4, 4.6, 6.2); }
      g.fillStyle = "#2c2c33"; g.fillRect(-23, -14, 46, 3); ol(g, YELLOW, 0.7);
      g.fillStyle = "#3a3a42"; g.fillRect(-19, -11, 2.4, 11); g.fillRect(16.6, -11, 2.4, 11);
      g.fillStyle = "#e8e8e8"; g.fillRect(8, -10, 6, 1.6); g.fillRect(8, -8, 6, 1.6);
    });
    S.post = spr(28, 84, function (g) {
      const gr = g.createLinearGradient(-6, 0, 6, 0);
      gr.addColorStop(0, "#f4f6f8"); gr.addColorStop(0.45, "#d3d7dc"); gr.addColorStop(1, "#8b9096");
      g.fillStyle = "#6d7278"; g.fillRect(-8, -4, 16, 4);
      g.fillStyle = gr; g.fillRect(-5.2, -50, 10.4, 47);
      g.beginPath(); g.moveTo(-7, -50); g.lineTo(-7, -64); g.quadraticCurveTo(-7, -69, -2, -69); g.lineTo(2, -69); g.quadraticCurveTo(7, -69, 7, -64); g.lineTo(7, -50); g.closePath();
      g.fillStyle = gr; g.fill(); g.strokeStyle = "rgba(20,24,30,0.7)"; g.lineWidth = 0.7; g.stroke();
      g.fillStyle = "#c4161c"; g.fillRect(-7, -67.4, 14, 3.4);
      g.fillStyle = "#0c1a22"; g.fillRect(-3.2, -56, 6.4, 9); g.strokeStyle = "rgba(0,240,255,0.7)"; g.lineWidth = 0.6; g.strokeRect(-3.2, -56, 6.4, 9);
      g.fillStyle = "#4a4f56"; g.fillRect(4.2, -42, 3.4, 13); g.fillStyle = "#c4161c"; g.fillRect(4.2, -42, 3.4, 2);
      g.fillStyle = "rgba(20,24,30,0.35)"; g.fillRect(-5.2, -26, 10.4, 0.8);
    });
    S.pylon = spr(30, 100, function (g) {
      const gr = g.createLinearGradient(-8, 0, 8, 0);
      gr.addColorStop(0, "#f4f6f8"); gr.addColorStop(0.5, "#cfd3d8"); gr.addColorStop(1, "#8b9096");
      g.fillStyle = "#6d7278"; g.fillRect(-10, -4, 20, 4);
      g.fillStyle = gr; g.fillRect(-7.5, -78, 15, 74); g.strokeStyle = "rgba(20,24,30,0.7)"; g.lineWidth = 0.7; g.strokeRect(-7.5, -78, 15, 74);
      g.fillStyle = "#c4161c"; g.fillRect(-9, -88, 18, 11); g.strokeStyle = "rgba(255,130,130,0.8)"; g.lineWidth = 0.8; g.strokeRect(-9, -88, 18, 11);
      g.fillStyle = "#fff"; g.beginPath(); g.moveTo(1.6, -86.4); g.lineTo(-3.4, -81.4); g.lineTo(-0.4, -81.4); g.lineTo(-1.8, -78.4); g.lineTo(3.4, -83.6); g.lineTo(0.4, -83.6); g.closePath(); g.fill();
      g.fillStyle = "#0c1a22"; g.fillRect(-4.5, -66, 9, 28); g.strokeStyle = "rgba(0,240,255,0.7)"; g.lineWidth = 0.7; g.strokeRect(-4.5, -66, 9, 28);
    });
    S.rd = bakeRoadster();
  }

  /* ---------- Roadster (second-gen style, low red wedge, glass roof) ---------- */
  function bakeRoadster() {
    return bake(168, 60, function (g) {
      g.translate(84, 32);
      g.lineJoin = "round";
      /* body */
      const body = function () {
        g.beginPath();
        g.moveTo(-66, 7); g.lineTo(-68, -1); g.quadraticCurveTo(-64, -6, -52, -7.5);
        g.quadraticCurveTo(-40, -9, -30, -10.5);
        g.quadraticCurveTo(-18, -22, 2, -21);
        g.quadraticCurveTo(18, -19.5, 32, -9);
        g.quadraticCurveTo(54, -6.5, 68, -1.5);
        g.quadraticCurveTo(73, 0.5, 72, 5);
        g.lineTo(70, 8.5); g.lineTo(-64, 8.5); g.closePath();
      };
      body();
      const gr = g.createLinearGradient(0, -22, 0, 9);
      gr.addColorStop(0, "#ff4a4a"); gr.addColorStop(0.45, "#d4121a"); gr.addColorStop(1, "#6a060c");
      g.fillStyle = gr; g.fill();
      g.strokeStyle = "#ff8d8d"; g.lineWidth = 1.1; g.shadowColor = "#ff2a2a"; g.shadowBlur = 5; g.stroke(); g.shadowBlur = 0;
      /* glass roof */
      g.beginPath();
      g.moveTo(-27, -10.5); g.quadraticCurveTo(-16, -19.6, 2, -18.8); g.quadraticCurveTo(15, -17.4, 27, -9.4); g.closePath();
      g.fillStyle = "#07131c"; g.fill(); g.strokeStyle = "rgba(0,240,255,0.7)"; g.lineWidth = 0.8; g.stroke();
      g.strokeStyle = "rgba(180,250,255,0.55)"; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-16, -13.5); g.quadraticCurveTo(-6, -17.6, 6, -16.8); g.stroke();
      g.strokeStyle = "rgba(120,10,16,0.9)"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-2, -18.6); g.lineTo(-3, -9.6); g.stroke();
      /* door line, side intake, beltline highlight */
      g.strokeStyle = "rgba(90,6,10,0.85)"; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(-24, -9.8); g.lineTo(-27, 3); g.lineTo(12, 3.4); g.lineTo(18, -8.4); g.stroke();
      g.fillStyle = "#1a0306"; g.beginPath(); g.moveTo(-8, -2); g.lineTo(8, -2); g.lineTo(5, 2); g.lineTo(-5, 2); g.closePath(); g.fill();
      g.strokeStyle = "rgba(255,200,200,0.5)"; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-60, -3); g.quadraticCurveTo(0, -9, 62, -2.6); g.stroke();
      /* rear lip + tail light bar + diffuser */
      g.fillStyle = "#2a0409"; g.fillRect(-69, -3.4, 5, 2.4);
      g.fillStyle = "#ffeaea"; g.fillRect(-68.6, -0.6, 3.6, 2.2); g.shadowColor = "#ff2a2a"; g.shadowBlur = 5; g.fillStyle = "#ff2a2a"; g.fillRect(-68.2, 0, 3.4, 1.6); g.shadowBlur = 0;
      g.fillStyle = "#14141a"; g.fillRect(-62, 7.4, 22, 2.6); g.fillRect(40, 7.6, 28, 2);
      /* headlight */
      g.shadowColor = CYAN; g.shadowBlur = 6; g.fillStyle = "#e8ffff"; g.beginPath(); g.moveTo(63, -2.6); g.lineTo(71, 0.2); g.lineTo(63, 0.8); g.closePath(); g.fill(); g.shadowBlur = 0;
      /* wheels (dark, neon rim) */
      [[-40, 3], [38, 3]].forEach(function (wh) {
        g.fillStyle = "#04080c"; g.beginPath(); g.arc(wh[0], wh[1], 10, 0, TAU); g.fill();
        g.fillStyle = "#0a0a0e"; g.beginPath(); g.arc(wh[0], wh[1], 8.2, 0, TAU); g.fill();
        g.strokeStyle = CYAN; g.lineWidth = 1.2; g.shadowColor = CYAN; g.shadowBlur = 5; g.beginPath(); g.arc(wh[0], wh[1], 6.4, 0, TAU); g.stroke(); g.shadowBlur = 0;
        g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 0.7;
        for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; g.beginPath(); g.moveTo(wh[0], wh[1]); g.lineTo(wh[0] + Math.cos(a) * 6, wh[1] + Math.sin(a) * 6); g.stroke(); }
        g.fillStyle = "#ff2a2a"; g.beginPath(); g.arc(wh[0], wh[1], 1.3, 0, TAU); g.fill();
      });
    }, dpr * 1.5);
  }
  const rd = { on: false, x: 0, y: 0, dir: 1, sp: 50, ph: 0, wait: 4, parts: [], pt: 0 };
  const RD_FORCE = Q.get("rd") === "1";
  function rdScale() { return camMode ? 0.85 : isMobile ? 0.5 : clamp(w / 1440, 0.78, 1.05) * 0.9; }
  function rdAlt() { return Math.max(isMobile ? 92 : camMode ? 64 : 70, L.hz * (isMobile ? 0.22 : 0.16)); }
  function updateDrawRoadster(dt, t) {
    const sc = rdScale();
    if (!rd.on) {
      if (reduced) { rd.on = true; rd.dir = 1; rd.x = w * 0.12; rd.stat = true; }
      else {
        rd.wait -= dt;
        if (rd.wait > 0) return;
        rd.on = true; rd.dir = chance(0.5) ? 1 : -1; rd.sp = rand(46, 62) * (isMobile ? 0.7 : 1); rd.x = rd.dir > 0 ? -90 * sc : w + 90 * sc; rd.ph = rand(0, TAU); rd.parts.length = 0; rd.stat = false;
      }
    }
    if (!rd.stat) {
      rd.x += rd.dir * rd.sp * dt;
      if ((rd.dir > 0 && rd.x > w + 100 * sc) || (rd.dir < 0 && rd.x < -100 * sc)) { rd.on = false; rd.wait = RD_FORCE ? 1.5 : rand(32, 55); return; }
    }
    const bob = rd.stat ? 0 : Math.sin(t * 1.1 + rd.ph) * 4 * sc + Math.sin(t * 0.37 + rd.ph) * 3;
    const y = rdAlt() + bob;
    const pitch = rd.stat ? 0 : Math.cos(t * 1.1 + rd.ph) * 0.022 * rd.dir;
    const flick = reduced ? 1 : 0.8 + 0.2 * Math.sin(t * 38) * (Math.random() < 0.5 ? 1 : 0.6);
    const ex = rd.x - rd.dir * 70 * sc, ey = y + 0.5 * sc;
    /* trail particles */
    if (!reduced) {
      rd.pt -= dt;
      if (rd.pt <= 0 && rd.parts.length < (lite ? 16 : 30)) { rd.pt = 0.035; rd.parts.push({ x: ex, y: ey + rand(-1.5, 2.5) * sc, vx: -rd.dir * rand(8, 26), vy: rand(-3, 6), life: 0.9, max: 0.9, c: chance(0.55) ? 0 : 1 }); }
      for (let i = rd.parts.length - 1; i >= 0; i--) { const p = rd.parts[i]; p.life -= dt; if (p.life <= 0) { rd.parts.splice(i, 1); continue; } p.x += (p.vx - rd.dir * rd.sp) * dt; p.y += p.vy * dt; }
    }
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < rd.parts.length; i++) { const p = rd.parts[i], a = p.life / p.max; ctx.globalAlpha = a * 0.7; ctx.drawImage(p.c ? S.gR : S.gC, p.x - 4 * sc * (1.4 - a * 0.5), p.y - 4 * sc, 8 * sc * (1.4 - a * 0.5), 8 * sc); }
    /* hover glow under the body */
    ctx.globalAlpha = 0.55 * flick; ctx.drawImage(S.gC, rd.x - 66 * sc, y + 2 * sc, 132 * sc, 22 * sc);
    ctx.globalAlpha = 0.28 * flick; ctx.drawImage(S.gR, rd.x - 54 * sc, y - 12 * sc, 108 * sc, 36 * sc);
    ctx.save();
    ctx.translate(rd.x, y); if (rd.dir < 0) ctx.scale(-1, 1); ctx.rotate(pitch);
    /* wheel-well thrusters + rear exhaust flare */
    ctx.globalAlpha = 0.9 * flick;
    ctx.drawImage(S.gC, -40 * sc - 8 * sc, 8 * sc, 16 * sc, 16 * sc * (0.8 + 0.5 * flick));
    ctx.drawImage(S.gC, 38 * sc - 8 * sc, 8 * sc, 16 * sc, 16 * sc * (0.8 + 0.5 * flick));
    ctx.drawImage(S.gR, -68 * sc - 22 * sc * flick, -5 * sc, 30 * sc * flick, 11 * sc);
    ctx.drawImage(S.white, -68 * sc - 9 * sc, -2 * sc, 12 * sc, 5 * sc);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    ctx.drawImage(S.rd, -84 * sc, -32 * sc, 168 * sc, 60 * sc);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.55 * flick;
    ctx.drawImage(S.white, 66 * sc, -6 * sc, 12 * sc, 12 * sc);
    ctx.globalAlpha = 0.22 * flick; ctx.drawImage(S.cone, 70 * sc, -10 * sc, 80 * sc, 20 * sc);
    ctx.restore();
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  }

  /* ---------- Supercharger station geometry ---------- */
  function stGeom() {
    if (!L.st) return null;
    if (L._stg) return L._stg;
    const s = L.st, carY = Math.min(s.y0 + 42, s.y1 - 5), sc = tScaleAt(carY), carW = 64 * sc * 0.72;
    const stallW = Math.max(40, carW + 16), sx0 = s.x0 + (s.x1 - s.x0 > 160 ? 40 : 6);
    const n = clamp(Math.floor((s.x1 - sx0 - 4) / stallW), 1, 4);
    const used = n * stallW, off = ((s.x1 - sx0) - used) / 2;
    const g = { x0: s.x0, x1: s.x1, y0: s.y0, y1: s.y1, carY: carY, sc: sc, carW: carW, stallW: stallW, n: n, sx0: sx0 + (off > 8 ? 4 : 0), stalls: [], posts: [], pylon: (s.x1 - s.x0 > 160) };
    for (let i = 0; i < n; i++) g.stalls.push({ i: i, x: g.sx0 + stallW * (i + 0.5), y: carY, car: null });
    for (let i = 0; i <= n; i++) g.posts.push({ x: g.sx0 + stallW * i, y: carY - 13 * sc, i: i });
    L._stg = g; return g;
  }
  function drawStationGround(g, hz) {
    const G = stGeom(); if (!G) return;
    const Y = function (y) { return y - hz; };
    const x0 = G.x0, x1 = G.x1, y0 = Y(G.y0), y1 = Y(G.y1);
    const gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, "#0d0f12"); gr.addColorStop(1, "#181b20");
    g.fillStyle = gr; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.fillStyle = "rgba(255,255,255,0.05)"; for (let i = 0; i < 40; i++) g.fillRect(rand(x0, x1), rand(y0, y1), rand(0.8, 1.8), 1);
    /* border: white curb + red corner ticks */
    g.strokeStyle = "rgba(255,255,255,0.32)"; g.lineWidth = 1.2; g.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
    g.strokeStyle = "rgba(255,59,59,0.85)"; g.lineWidth = 2;
    [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach(function (c) { g.beginPath(); g.moveTo(c[0] + c[2] * 0.5, c[1] + c[3] * 12); g.lineTo(c[0] + c[2] * 0.5, c[1] + c[3] * 0.5); g.lineTo(c[0] + c[2] * 14, c[1] + c[3] * 0.5); g.stroke(); });
    /* stall lines + bolt marks */
    g.strokeStyle = "rgba(255,255,255,0.42)"; g.lineWidth = 1.2;
    for (let i = 0; i <= G.n; i++) { const x = G.sx0 + G.stallW * i; g.beginPath(); g.moveTo(x, Y(G.carY) - 34 * G.sc); g.lineTo(x, y1 - 3); g.stroke(); }
    g.fillStyle = "rgba(255,59,59,0.7)";
    for (let i = 0; i < G.n; i++) { const cx = G.sx0 + G.stallW * (i + 0.5), cy = y1 - 6; g.beginPath(); g.moveTo(cx + 2, cy - 5); g.lineTo(cx - 2.5, cy + 0.6); g.lineTo(cx - 0.4, cy + 0.6); g.lineTo(cx - 1.6, cy + 5); g.lineTo(cx + 2.8, cy - 1); g.lineTo(cx + 0.6, cy - 1); g.closePath(); g.fill(); }
    if (y1 - Y(G.carY) > 22) {
      g.font = "800 6.5px ui-monospace, monospace"; g.textAlign = "center"; g.fillStyle = "rgba(255,255,255,0.5)";
      if (g.letterSpacing !== undefined) g.letterSpacing = "1.5px";
      g.fillText("SUPERCHARGER", (G.sx0 + G.sx0 + G.stallW * G.n) / 2, y1 - 15);
      if (g.letterSpacing !== undefined) g.letterSpacing = "0px";
    }
    /* entry kerb cut marks on the Main St side */
    g.fillStyle = "rgba(255,255,255,0.14)";
    for (let i = 0; i < G.n; i++) g.fillRect(G.sx0 + G.stallW * (i + 0.5) - 5, y0 - 6, 10, 2);
  }
  function seedChargers() {
    const G = stGeom(); if (!G) return;
    for (let i = 0; i < G.stalls.length; i++) G.stalls[i].car = null;
    const want = Math.min(G.stalls.length, 2);
    for (let i = 0; i < want; i++) {
      const st = G.stalls[i];
      const tr = newTruck("main", st.x, 1, false);
      tr.y = st.y; tr.front = true; tr.charged = true; tr.pct = rand(20, 70); tr.s = tScaleAt(tr.y);
      tr.chg = { st: st, ph: "charge", t: rand(4, 11) }; st.car = tr; tr.alpha = 1;
    }
  }
  function tryCharge(tr, prevX) {
    if (!L.st || tr.parade || tr.rally || tr.dir < 0 || tr.charged || tr.off || tr.chg || tr.road !== "main" || tr.air) return;
    const G = stGeom(); if (!G) return;
    for (let i = 0; i < G.stalls.length; i++) {
      const st = G.stalls[i];
      if (st.car || !((prevX - st.x) < 0 && (tr.x - st.x) >= 0)) continue;
      tr.charged = true;
      if (tr.x < 10 || tr.x > w - 10) return;
      for (let j = 0; j < trucks.length; j++) if (trucks[j].chg && trucks[j].chg.ph === "in") return;
      if (!chance(0.6)) return;
      tr.x = st.x; tr.chg = { st: st, ph: "in", t: 0 }; tr.front = true; tr.pct = rand(8, 40); st.car = tr; tr.stop = 0;
      return;
    }
  }
  function updateCharger(tr, dt) {
    const c = tr.chg, st = c.st, lane = laneY(1, "main");
    tr.front = true;
    if (c.ph === "in") {
      tr.y += 56 * dt;
      if (tr.y >= st.y) { tr.y = st.y; c.ph = "charge"; c.t = rand(8, 14); sayAt(tr.x, tr.y - 48 * tr.s, "⚡ CHARGING", 2.2); }
    } else if (c.ph === "charge") {
      c.t -= dt; tr.pct = Math.min(99, tr.pct + dt * rand(3, 6));
      if (c.t <= 0) c.ph = "out";
    } else {
      let hold = false;
      if (tr.y < lane + 34) {
        for (let j = 0; j < trucks.length; j++) { const o = trucks[j]; if (o === tr || o.chg || o.off || o.road !== "main" || o.dir < 0) continue; if (Math.abs(o.x - tr.x) < 150 * tr.s) { hold = true; break; } }
      }
      if (!hold) tr.y -= 44 * dt;
      if (tr.y <= lane) { tr.y = lane; tr.front = false; tr.chg = null; st.car = null; tr.speed = rand(100, 150); tr.cool = rand(3, 6); tr.curV = tr.speed; }
    }
  }
  function drawChargeFx(tr, t) {
    const c = tr.chg; if (!c || c.ph !== "charge") return;
    const G = stGeom(); if (!G) return;
    const sc = tr.s, st = c.st, post = G.posts[st.i], ps = G.sc;
    const hx = post.x + 5.4 * ps * 0.66, hy = post.y - 35 * ps * 0.66;
    const px = tr.x - G.carW * 0.46, py = tr.y - 11 * sc;
    const mx = (hx + px) / 2, my = Math.max(hy, py) + 7 * ps;
    ctx.strokeStyle = "#2a2d33"; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(mx, my, px, py); ctx.stroke();
    if (!reduced) {
      const u = (t * 0.9) % 1, a = 1 - u, bx = a * a * hx + 2 * a * u * mx + u * u * px, by = a * a * hy + 2 * a * u * my + u * u * py;
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.9; ctx.drawImage(S.gG, bx - 4, by - 4, 8, 8); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5 + (reduced ? 0 : 0.25 * Math.sin(t * 4)); ctx.drawImage(S.gG, px - 7, py - 7, 14, 14); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    /* tiny battery plate */
    const pct = Math.round(tr.pct || 50), bw = 30, bh = 8, bx2 = tr.x - bw / 2, by2 = tr.y - 49 * sc - bh;
    ctx.fillStyle = "rgba(0,0,0,0.78)"; ctx.fillRect(bx2, by2, bw, bh); ctx.strokeStyle = YELLOW; ctx.lineWidth = 0.7; ctx.strokeRect(bx2 + 0.5, by2 + 0.5, bw - 1, bh - 1);
    ctx.fillStyle = pct > 80 ? GREEN : YELLOW; ctx.fillRect(bx2 + 1.5, by2 + 1.5, (bw - 3) * pct / 100, bh - 3);
    ctx.font = "800 6px ui-monospace, monospace"; ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.fillText(pct + "%", tr.x, by2 - 2);
  }

  /* ---------- placement ---------- */
  function okX(x, y, pad) {
    pad = pad || 10;
    if (x < 14 || x > w - 14) return false;
    const sp = avSpans(y + 1); for (let i = 0; i < sp.length; i++) if (x > sp[i][0] - pad && x < sp[i][1] + pad) return false;
    if (L.st && y > L.st.y0 - 30 && x > L.st.x0 - pad && x < L.st.x1 + pad) return false;
    if (y > L.ry && inLot(x, y + 14, pad)) return false;
    return true;
  }
  function placeStreet() {
    street.length = 0; strings = []; wisps.length = 0; cat = null; catWait = RD_FORCE ? 3 : 8;
    const add = function (type, x, y, o) { const p = { type: type, x: x, y: y, ph: rand(0, TAU), isStreet: true, sortY: y, fl: 1, dip: 0 }; if (o) for (const k in o) p[k] = o[k]; street.push(p); return p; };
    const m = isMobile, ys = L.ry + L.mainHalf + 6;
    const lamps = [];
    const lampAt = function (x, y, dir) { if (!okX(x, y, 8)) return null; const p = add("lamp", x, y, { dir: dir || 1 }); lamps.push(p); return p; };
    /* north side: gaps between the row-0 buildings along the sidewalk */
    const yN = L.by0 + 9;
    const spans = [];
    for (let i = 0; i < buildings.length; i++) { const b = buildings[i]; if (b.row !== 0 && !(m && b.row === 1)) continue; if (m && b.row === 1) continue; spans.push([b.x - b.spec.w * b.k / 2 - 6, b.x + b.spec.w * b.k / 2 + 6, b]); }
    spans.sort(function (a, b) { return a[0] - b[0]; });
    const gaps = []; let cur = 4;
    for (let i = 0; i < spans.length; i++) { if (spans[i][0] - cur >= 30) gaps.push([cur, spans[i][0]]); cur = Math.max(cur, spans[i][1]); }
    if (w - 4 - cur >= 30) gaps.push([cur, w - 4]);
    gaps.forEach(function (gp, gi) {
      const cx = (gp[0] + gp[1]) / 2, gw = gp[1] - gp[0];
      if (gw >= 44 && (!m || gi % 2 === 0)) lampAt(cx, yN, gi % 2 ? -1 : 1);
      if (gw >= 62 && !m) { add(gi % 2 ? "planter" : "trash", gp[0] + 12, yN + 1, { v: gi % 3 === 0 ? 1 : 0, steam: gi % 2 === 0 }); }
    });
    /* south side of Main */
    const xs = m ? [0.12, 0.36, 0.52, 0.66, 0.84] : [0.262, 0.35, 0.5, 0.65, 0.742];
    const sl = [];
    xs.forEach(function (f, i) { const p = lampAt(w * f, ys + 2, i % 2 ? -1 : 1); if (p) sl.push(p); });
    if (!m) {
      const A = function (type, f, dy, o) { if (okX(w * f, ys + dy, 6)) add(type, w * f, ys + dy, o); };
      A("hydrant", 0.272, 6);
      A("planter", 0.435, 7);
      A("trash", 0.455, 4, { v: 1, steam: true });
      A("bench", 0.482, 15);
      A("planter", 0.522, 8);
      A("cart", 0.552, 12);
      A("cafe", 0.592, 26, { c: 1 });
      A("cafe", 0.627, 38, { c: 2 });
      A("trash", 0.664, 4, { v: 0, flies: true });
      A("news", 0.764, 12);
    } else {
      const A = function (type, f, dy, o) { if (okX(w * f, ys + dy, 6)) add(type, w * f, ys + dy, o); };
      A("trash", 0.38, 4, { v: 1, steam: true });
      A("hydrant", 0.17, 6);
      A("planter", 0.505, 7);
      A("bench", 0.45, 12);
    }
    /* string lights between south lamps */
    const ls = sl.filter(function (p) { return p.x > w * 0.3 && p.x < w * 0.7; });
    for (let i = 0; i + 1 < ls.length; i++) strings.push({ a: ls[i], b: ls[i + 1], y: ys, n: Math.max(5, Math.round((ls[i + 1].x - ls[i].x) / 20)) });
    /* Supercharger station: pylon sign + a row of posts */
    const G = stGeom();
    if (G) {
      if (G.pylon) add("pylon", G.x0 + 20, G.y0 + 24, { sc: G.sc * 0.62 });
      for (let i = 0; i < G.posts.length; i++) add("post", G.posts[i].x, G.posts[i].y, { sc: G.sc * 0.66, lit: true, ph: i * 1.3 });
      if (okX(G.x1 + 10, ys + 2, 2)) { const lp = add("lamp", G.x1 + 8, G.y0 + 4, { dir: -1 }); }
    }
  }
  function streetObjs(list) {
    for (let i = 0; i < street.length; i++) list.push(street[i]);
    if (cat && cat.on) { cat.sortY = cat.y; cat.isStreet = true; cat.type = "cat"; list.push(cat); }
    for (let i = 0; i < strings.length; i++) { const s = strings[i]; s.isStreet = true; s.type = "string"; s.sortY = s.y + 2; s.x = (s.a.x + s.b.x) / 2; list.push(s); }
  }
  function psAt(y) { return depthScale(y) * (isMobile ? 0.88 : 0.95); }
  function lampLevel() { return clamp(skyNow.lights * 1.15, 0.12, 1); }
  function drawStreetObj(o, t) {
    const sc = psAt(o.y), x = o.x, y = o.y;
    switch (o.type) {
      case "lamp": {
        const d = o.dir || 1;
        drawSpr(S.lamp, x, y, sc * 0.95, d < 0);
        const b = lampLevel() * o.fl, hx = x + d * 12.4 * sc * 0.95, hy = y - 73 * sc * 0.95;
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.55 * b; ctx.drawImage(S.warm, hx - 20 * sc, hy - 18 * sc, 40 * sc, 40 * sc);
        ctx.globalAlpha = 0.9 * b; ctx.drawImage(S.white, hx - 6 * sc, hy - 5 * sc, 12 * sc, 12 * sc);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
        break;
      }
      case "trash": drawSpr(S.trash[o.v || 0], x, y, sc * 0.95); if (o.flies && !reduced) {
        ctx.fillStyle = "rgba(200,210,190,0.85)";
        for (let i = 0; i < 3; i++) { const a = t * (3 + i) + o.ph + i * 2.1, r = 5 + i * 2.2; ctx.fillRect(x + Math.cos(a) * r * sc, y - (24 + Math.sin(a * 1.3) * 4 + i * 2) * sc, 1.3, 1.3); }
      } break;
      case "planter": drawSpr(S.planter, x, y, sc * 0.9); break;
      case "hydrant": drawSpr(S.hydrant, x, y, sc * 0.95); break;
      case "bench": drawSpr(S.bench, x, y, sc * 0.95); break;
      case "news": drawSpr(S.news, x, y, sc * 0.9);
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.25 + (reduced ? 0 : 0.08 * Math.sin(t * 3 + o.ph)); ctx.drawImage(S.warm, x - 22 * sc, y - 44 * sc, 44 * sc, 36 * sc); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; break;
      case "cart": drawSpr(S.cart, x, y, sc * 0.9);
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5 + (reduced ? 0 : 0.12 * Math.sin(t * 5 + o.ph)); ctx.drawImage(S.warm, x - 14 * sc, y - 46 * sc, 28 * sc, 22 * sc); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; break;
      case "cafe": {
        drawSpr(S.cafe[o.c || 0], x, y, sc * 0.95);
        const f = reduced ? 1 : 0.75 + 0.25 * Math.sin(t * 9 + o.ph) * Math.sin(t * 3.1 + o.ph);
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.65 * f; ctx.drawImage(S.warm, x - 5 * sc, y - 21 * sc, 10 * sc, 10 * sc);
        if (o.c) { ctx.globalAlpha = 0.18 * lampLevel(); ctx.drawImage(o.c === 2 ? S.gR : o.c === 3 ? S.gC : S.glow, x - 28 * sc, y - 6 * sc, 56 * sc, 14 * sc); }
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; break;
      }
      case "post": {
        drawSpr(S.post, x, y, o.sc);
        const lit = o.lit, p = reduced ? 1 : 0.8 + 0.2 * Math.sin(t * 2.4 + o.ph);
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.6 * p; ctx.drawImage(S.gR, x - 11 * o.sc, y - 74 * o.sc, 22 * o.sc, 18 * o.sc);
        ctx.globalAlpha = 0.5 * p; ctx.drawImage(S.gC, x - 6 * o.sc, y - 58 * o.sc, 12 * o.sc, 14 * o.sc);
        if (lit) { ctx.globalAlpha = 0.55 * p; ctx.drawImage(S.gG, x + 4.6 * o.sc - 6 * o.sc, y - 40 * o.sc, 12 * o.sc, 12 * o.sc); }
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; break;
      }
      case "pylon": {
        drawSpr(S.pylon, x, y, o.sc);
        const p = reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 3 + o.ph) * (Math.random() < 0.03 ? 0.2 : 1);
        ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.6 * p; ctx.drawImage(S.gR, x - 20 * o.sc, y - 104 * o.sc, 40 * o.sc, 34 * o.sc);
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; break;
      }
      case "string": {
        const a = o.a, b = o.b, hy = 66 * psAt(o.y) * 0.95, ax = a.x + (a.dir || 1) * 12.4 * psAt(a.y) * 0.95, bx = b.x + (b.dir || 1) * 12.4 * psAt(b.y) * 0.95, ay = a.y - hy, by = b.y - hy;
        const sag = Math.abs(bx - ax) * 0.07 + 5;
        ctx.strokeStyle = "rgba(60,60,66,0.9)"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + sag * 2, bx, by); ctx.stroke();
        const cols = [YELLOW, RED, CYAN];
        for (let i = 1; i < o.n; i++) {
          const u = i / o.n, q = 1 - u, px = q * q * ax + 2 * q * u * (ax + bx) / 2 + u * u * bx, py = q * q * ay + 2 * q * u * ((ay + by) / 2 + sag * 2) + u * u * by;
          const tw = reduced ? 0.85 : 0.55 + 0.45 * Math.sin(t * 2.6 + i * 1.7);
          ctx.fillStyle = cols[i % 3]; ctx.globalAlpha = (0.55 + 0.45 * tw) * Math.max(0.4, lampLevel()); ctx.fillRect(px - 1, py, 2, 2.4);
          ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.45 * tw * lampLevel(); ctx.drawImage(S.white, px - 4, py - 3, 8, 8); ctx.globalCompositeOperation = "source-over";
        }
        ctx.globalAlpha = 1; break;
      }
      case "cat": drawCat(o, t, sc); break;
    }
  }
  function drawCat(c, t, sc) {
    const s = sc * 0.95, x = c.x, y = c.y, d = c.dir;
    ctx.save(); ctx.translate(x, y); ctx.scale(d * s, s);
    ctx.fillStyle = "#08080a"; ctx.strokeStyle = "rgba(255,212,0,0.7)"; ctx.lineWidth = 0.8 / s;
    const wlk = c.sit ? 0 : Math.sin(t * 11), tail = Math.sin(t * 3 + c.ph) * (c.sit ? 5 : 2);
    if (c.sit) {
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.quadraticCurveTo(-7, -9, -2, -12); ctx.lineTo(3, -12); ctx.quadraticCurveTo(5, -6, 5, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(2, -15, 3.6, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-0.2, -17.4); ctx.lineTo(0.2, -21); ctx.lineTo(2.2, -18.2); ctx.moveTo(3.6, -18.2); ctx.lineTo(5.2, -21); ctx.lineTo(5.4, -17.4); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6, -1); ctx.quadraticCurveTo(-12, -3 + tail, -10, -9 + tail); ctx.lineWidth = 2 / s; ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(0, -7, 8, 3.8, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillRect(-6 + wlk * 2, -5, 1.8, 5); ctx.fillRect(-2 - wlk * 2, -5, 1.8, 5); ctx.fillRect(3 + wlk * 2, -5, 1.8, 5); ctx.fillRect(6 - wlk * 2, -5, 1.8, 5);
      ctx.beginPath(); ctx.arc(9, -9.4, 3.2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7.6, -11.6); ctx.lineTo(8, -15); ctx.lineTo(10, -12.2); ctx.moveTo(10.6, -12); ctx.lineTo(12, -14.6); ctx.lineTo(12.2, -11); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8, -8); ctx.quadraticCurveTo(-14, -12 + tail, -13, -18 + tail); ctx.lineWidth = 2 / s; ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = "#ffe04a"; const ex = c.sit ? 2 : 10.3, ey = c.sit ? -15.6 : -9.8;
    ctx.fillRect(x + d * (ex - 1.4) * s - 0.5, y + ey * s, 1.2, 1.2); ctx.fillRect(x + d * (ex + 1.4) * s - 0.5, y + ey * s, 1.2, 1.2);
  }

  /* ---------- update (flicker, steam, cat) + ground-level glows ---------- */
  function updateStreet(dt) {
    if (reduced) return;
    for (let i = 0; i < street.length; i++) {
      const p = street[i];
      if (p.type === "lamp") {
        if (p.dip > 0) { p.dip -= dt; p.fl = 0.25 + 0.6 * Math.random(); }
        else { p.fl = 0.93 + 0.07 * Math.sin(time * 6.1 + p.ph); if (chance(dt * 0.035)) p.dip = rand(0.12, 0.4); }
      } else if (p.steam && wisps.length < (lite ? 8 : 16) && chance(dt * 1.1)) {
        wisps.push({ x: p.x + rand(-3, 3), y: p.y - 22 * psAt(p.y), vx: rand(-4, 5), vy: -rand(8, 15), life: 2.2, max: 2.2, r: rand(2.5, 4) });
      } else if (p.type === "cart" && wisps.length < (lite ? 8 : 16) && chance(dt * 2)) {
        wisps.push({ x: p.x + 13 * psAt(p.y) * 0.9, y: p.y - 36 * psAt(p.y) * 0.9, vx: rand(-3, 6), vy: -rand(10, 18), life: 2, max: 2, r: rand(2.5, 4.5), warm: 1 });
      }
    }
    for (let i = wisps.length - 1; i >= 0; i--) { const q = wisps[i]; q.life -= dt; if (q.life <= 0) { wisps.splice(i, 1); continue; } q.x += (q.vx + Math.sin(time * 2 + q.y * 0.1) * 4) * dt; q.y += q.vy * dt; q.r += dt * 2.2; }
    /* cat: strolls along the south sidewalk, sits sometimes */
    if (!cat || !cat.on) {
      catWait -= dt;
      if (catWait <= 0 && L) {
        const d = chance(0.5) ? 1 : -1;
        cat = { on: true, x: d > 0 ? -20 : w + 20, y: L.ry + L.mainHalf + 14 + rand(0, 8), dir: d, ph: rand(0, TAU), sit: false, sitT: 0, sat: false, isStreet: true };
      }
    } else {
      if (cat.sit) { cat.sitT -= dt; if (cat.sitT <= 0) cat.sit = false; }
      else {
        cat.x += cat.dir * 26 * dt;
        if (!cat.sat && cat.x > w * 0.3 && cat.x < w * 0.7 && chance(dt * 0.35)) { cat.sit = true; cat.sat = true; cat.sitT = rand(3, 6); }
        if (cat.x < -40 || cat.x > w + 40) { cat.on = false; catWait = rand(35, 70); }
      }
    }
  }
  function drawWisps() {
    for (let i = 0; i < wisps.length; i++) {
      const q = wisps[i], a = (q.life / q.max);
      ctx.globalAlpha = a * (q.warm ? 0.32 : 0.28);
      ctx.fillStyle = q.warm ? "#ffe9b0" : "#c9d0d8";
      ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function drawStreetGround(t) {
    const lv = lampLevel();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < street.length; i++) {
      const p = street[i];
      if (p.type === "lamp") { const sc = psAt(p.y); ctx.globalAlpha = 0.2 * lv * p.fl; ctx.drawImage(S.warm, p.x + (p.dir || 1) * 8 * sc - 38 * sc, p.y - 8 * sc, 76 * sc, 22 * sc); }
    }
    /* station: lit pad, charging pools */
    const G = stGeom();
    if (G) {
      for (let i = 0; i < G.stalls.length; i++) {
        const st = G.stalls[i], ch = st.car && st.car.chg && st.car.chg.ph === "charge";
        ctx.globalAlpha = (ch ? 0.34 + (reduced ? 0 : 0.1 * Math.sin(t * 3 + i)) : 0.1);
        ctx.drawImage(ch ? S.gG : S.gC, st.x - G.stallW * 0.62, st.y - 9 * G.sc, G.stallW * 1.24, 18 * G.sc);
      }
    }
    /* signal ground tint at the stop lines */
    for (let k = 0; k < L.avs.length; k++) {
      const av = L.avs[k], hw = avHalf(L.ry), go = mainGo(k), pp = sigPhase(k), yel = pp >= 5.5 && pp < 6.5;
      const img = yel ? S.glow : go ? S.gG : S.gR;
      ctx.globalAlpha = 0.34; ctx.drawImage(img, av.ax - hw - 16 - 22, L.ry + 2, 44, 22);
      ctx.drawImage(img, av.ax + hw + 14 - 22, L.ry - L.mainHalf + 2, 44, 22);
    }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  }

  /* ---------- traffic lights: tall mast + hanging heads at every Main/avenue crossing ---------- */
  function signalObjs(list) {
    for (let i = 0; i < L.avs.length; i++) {
      const av = L.avs[i], hw = avHalf(L.ry);
      list.push({ isSignal: true, i: i, flip: 1, x: av.ax - hw - 10, y: L.ry - L.mainHalf - 3, sortY: L.ry - L.mainHalf - 3 });
      list.push({ isSignal: true, i: i, flip: -1, x: av.ax + hw + 10, y: L.ry + L.mainHalf + 4, sortY: L.ry + L.mainHalf + 4 });
    }
  }
  function drawHead(hx, hy, k, col, yellow, big) {
    const hw = (big ? 9 : 7.5) * k, hh = (big ? 25 : 20) * k;
    ctx.fillStyle = "#050505"; roundRect(ctx, hx - hw / 2, hy, hw, hh, 1.6 * k); ctx.fill();
    ctx.strokeStyle = YELLOW; ctx.lineWidth = 0.9; ctx.stroke();
    const rr = (big ? 2.5 : 2.1) * k, step = hh / 3;
    const cols = [RED, YELLOW, GREEN], dim = ["#3a1010", "#3a3310", "#0f3a1c"];
    const lit = yellow ? 1 : col === GREEN ? 2 : 0;
    ctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < 3; i++) { ctx.fillStyle = i === lit ? cols[i] : dim[i]; ctx.beginPath(); ctx.arc(hx, hy + step * (i + 0.5), rr, 0, TAU); ctx.fill(); }
    const gl = [S.gR, S.glow, S.gG][lit], s = (big ? 30 : 24) * k;
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.85; ctx.drawImage(gl, hx - s / 2, hy + step * (lit + 0.5) - s / 2, s, s);
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
  }
  function drawSignal(o) {
    const p = sigPhase(o.i), k = (isMobile ? 0.85 : clamp(L.k, 0.85, 1.2)) * 1.2;
    const x = o.x, y = o.y, f = o.flip, ph = 58 * k;
    ctx.fillStyle = "#26262c"; ctx.fillRect(x - 4.5, y - 3, 9, 3); ctx.strokeStyle = "rgba(255,212,0,0.5)"; ctx.lineWidth = 0.7; ctx.strokeRect(x - 4.5, y - 3, 9, 3);
    ctx.fillStyle = "#17171b"; ctx.fillRect(x - 1.6, y - ph, 3.2, ph);
    ctx.fillStyle = "rgba(255,212,0,0.6)"; ctx.fillRect(x - 1.6, y - ph, 0.9, ph);
    /* hanging arm over the road */
    ctx.strokeStyle = "#17171b"; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x, y - ph + 3); ctx.lineTo(x + f * 12 * k, y - ph + 14 * k); ctx.stroke();
    const mainCol = mainGo(o.i) ? GREEN : RED, mainY = p >= 5.5 && p < 6.5;
    const avCol = avGo(o.i) ? GREEN : RED, avY = p >= 10 && p < 10.5;
    drawHead(x + f * 12 * k, y - ph + 14 * k, k, mainCol, mainY, true);
    drawHead(x - f * 7 * k, y - ph - 22 * k, k * 0.9, avCol, avY, false);
  }

  /* hook into the world build */
  const _buildWorld5 = buildWorld;
  buildWorld = function () {
    _buildWorld5();
    bakeStreetSprites();
    placeStreet();
  };

  /* =====================================================================
     v9: flashy neon building facades. Every shop gets a distinct color
     (navy, teal, magenta, burgundy, indigo, violet) plus glowing trim,
     mixed window light, awnings, rooftop signs and a soft bloom halo
     so they pop against the night street. Reduced-motion keeps signs
     and windows steadily lit — no flicker, no chasing bulbs.
     ===================================================================== */

  const MAGENTA = "#FF2BD6", LIME = "#B8FF3A", PINKN = "#FF5FA2";

  const BTHEME = {
    hq:      { trim: YELLOW, accent: AMB,     glow: "warm",    tubes: [[-80, -4, -80, -142], [80, -4, 80, -142], [-80, -142, 80, -142]] },
    artcade: { trim: CYAN,   accent: MAGENTA, glow: "magenta", tubes: [[-120, -4, -120, -172], [120, -4, 120, -172], [-120, -172, 120, -172]] },
    home:    { trim: PINKN,  accent: YELLOW,  glow: "pink",    tubes: [[-58, -4, -58, -92], [58, -4, 58, -92], [-68, -90, 0, -138], [0, -138, 68, -90]] },
    merch:   { trim: CYAN,   accent: AMB,     glow: "cyan",    tubes: [[-76, -4, -76, -132], [76, -4, 76, -132], [-76, -132, 76, -132]] },
    vet:     { trim: YELLOW, accent: REDN,    glow: "glow",    tubes: [[-56, -4, -56, -110], [56, -4, 56, -110], [-56, -110, 56, -110]] },
    radio:   { trim: LIME,   accent: CYAN,    glow: "lime",    tubes: [[-48, -4, -48, -54], [48, -4, 48, -54], [-48, -54, 48, -54]] },
    crypt:   { trim: MAGENTA,accent: CYAN,    glow: "magenta", tubes: [[-58, -4, -58, -72], [58, -4, 58, -72], [-58, -72, -22, -112], [22, -112, 58, -72]] },
    diner:   { trim: YELLOW, accent: PINKN,   glow: "pink",    tubes: [[-64, -4, -64, -72], [64, -4, 64, -72], [-64, -72, 64, -72]] },
    signal:  { trim: CYAN,   accent: LIME,    glow: "cyan",    tubes: [[-50, -4, -50, -78], [50, -4, 50, -78], [-56, -78, 0, -98], [0, -98, 56, -78]] }
  };

  const WIN_COLS = {
    hq:      ["rgba(255,212,0,0.92)", "rgba(255,180,80,0.90)", "rgba(255,130,40,0.88)", "rgba(255,230,150,0.92)"],
    artcade: ["rgba(0,240,255,0.88)", "rgba(255,43,214,0.86)", "rgba(184,255,58,0.86)", "rgba(255,212,0,0.88)"],
    home:    ["rgba(255,190,90,0.90)", "rgba(255,95,162,0.86)", "rgba(255,212,0,0.90)", "rgba(255,160,70,0.88)"],
    merch:   ["rgba(255,200,90,0.82)", "rgba(255,212,0,0.88)", "rgba(0,240,255,0.55)"],
    vet:     ["rgba(255,212,0,0.90)", "rgba(255,180,80,0.88)"],
    radio:   ["rgba(184,255,58,0.88)", "rgba(0,240,255,0.80)"],
    crypt:   ["rgba(255,43,214,0.80)", "rgba(160,80,255,0.82)", "rgba(0,240,255,0.78)"],
    diner:   ["rgba(255,190,90,0.90)", "rgba(255,140,50,0.88)", "rgba(255,220,140,0.90)"],
    signal:  ["rgba(0,240,255,0.82)", "rgba(184,255,58,0.80)", "rgba(255,43,214,0.75)"]
  };
  const WIN_GLOW = {
    hq: "warm", artcade: "magenta", home: "pink", merch: "warm",
    vet: "glow", radio: "lime", crypt: "magenta", diner: "warm", signal: "cyan"
  };

  function neonPath(g, col, lw) {
    lw = lw || 1.6;
    g.save();
    g.lineJoin = "round"; g.lineCap = "round";
    g.globalCompositeOperation = "lighter";
    g.strokeStyle = col;
    g.globalAlpha = 0.22; g.lineWidth = lw + 7; g.stroke();
    g.globalAlpha = 0.5; g.lineWidth = lw + 3; g.stroke();
    g.restore();
    g.strokeStyle = col; g.globalAlpha = 1; g.lineWidth = lw; g.stroke();
    g.strokeStyle = "rgba(255,255,240,0.72)"; g.lineWidth = Math.max(0.5, lw * 0.38); g.stroke();
  }
  function neonRect(g, x, y, ww, hh, col, lw) {
    g.beginPath(); g.rect(x + 0.5, y + 0.5, ww - 1, hh - 1); neonPath(g, col, lw);
  }
  function facadeGrad(g, x, y, ww, hh, c0, c1, c2) {
    const gr = g.createLinearGradient(x, y, x + ww, y);
    gr.addColorStop(0, c0);
    gr.addColorStop(0.45, c1);
    gr.addColorStop(1, c2 || c0);
    g.fillStyle = gr;
  }
  function glassWin(g, x, y, ww, hh, col) {
    g.fillStyle = "#05060a"; g.fillRect(x, y, ww, hh);
    const gl = g.createLinearGradient(x, y, x, y + hh);
    gl.addColorStop(0, "rgba(255,255,255,0.10)"); gl.addColorStop(0.45, "rgba(255,255,255,0.02)"); gl.addColorStop(1, "rgba(0,0,0,0.25)");
    g.fillStyle = gl; g.fillRect(x, y, ww, hh);
    g.beginPath(); g.rect(x, y, ww, hh); neonPath(g, col, 0.9);
  }
  function awning(g, x, y, ww, hh, cols) {
    const n = cols.length;
    const sw = ww / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = cols[i];
      g.beginPath();
      g.moveTo(x + i * sw, y);
      g.lineTo(x + (i + 1) * sw, y);
      g.lineTo(x + (i + 1) * sw, y + hh);
      g.arc(x + i * sw + sw / 2, y + hh, sw / 2, 0, Math.PI);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = "rgba(255,255,240,0.35)"; g.lineWidth = 0.7;
    g.strokeRect(x, y, ww, hh);
  }
  function bladeSign(g, x, y, ww, hh, col, text) {
    g.fillStyle = "#07080c"; g.fillRect(x, y, ww, hh);
    neonRect(g, x, y, ww, hh, col, 1.1);
    g.fillStyle = col;
    g.font = "800 " + Math.max(6, Math.min(9, hh * 0.28)) + "px ui-monospace, monospace";
    g.textAlign = "center"; g.textBaseline = "middle";
    const letters = text.split("");
    const step = hh / (letters.length + 1);
    for (let i = 0; i < letters.length; i++) g.fillText(letters[i], x + ww / 2, y + step * (i + 1));
  }

  /* ---------- rebuilt facades (same silhouettes, new paint) ---------- */
  BDRAW.hq = function (g, B) {
    /* slot towers */
    facadeGrad(g, -62, -182, 18, 60, "#1a1048", "#3a28a0", "#140c38");
    g.fillRect(-62, -182, 18, 60); neonRect(g, -62, -182, 18, 60, YELLOW, 1.2);
    g.fillStyle = "#2a1a60"; g.fillRect(-65, -186, 24, 6); neonRect(g, -65, -186, 24, 6, AMB, 1.1);
    /* toaster body — deep navy / violet */
    facadeGrad(g, -80, -142, 160, 138, "#120a2e", "#2c1a78", "#0a061c");
    roundRect(g, -80, -142, 160, 138, 24); g.fill(); neonPath(g, YELLOW, 2);
    /* heat slots */
    g.fillStyle = "#1a0a08"; roundRect(g, -54, -148, 40, 10, 4); g.fill(); neonPath(g, AMB, 1.2);
    g.fillStyle = "rgba(255,120,20,0.45)"; g.fillRect(-52, -146, 36, 6);
    g.fillStyle = "#1a0a08"; roundRect(g, 14, -148, 40, 10, 4); g.fill(); neonPath(g, AMB, 1.2);
    g.fillStyle = "rgba(255,120,20,0.45)"; g.fillRect(16, -146, 36, 6);
    /* lever */
    g.fillStyle = "#241848"; g.fillRect(80, -100, 8, 50); neonRect(g, 80, -100, 8, 50, YELLOW, 1);
    /* feet */
    g.fillStyle = "#0c0818"; g.fillRect(-74, -4, 20, 6); g.fillRect(54, -4, 20, 6);
    g.fillStyle = "rgba(255,255,255,0.08)"; roundRect(g, -70, -136, 30, 120, 14); g.fill();
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) glassWin(g, -62 + c * 34, -96 + r * 24, 18, 13, YELLOW);
    /* door + dial */
    g.fillStyle = "#05030c"; g.beginPath(); g.moveTo(-13, 0); g.lineTo(-13, -30); g.arc(0, -30, 13, Math.PI, 0); g.lineTo(13, 0); g.closePath(); g.fill(); neonPath(g, YELLOW, 1.4);
    g.fillStyle = "#1a1238"; g.beginPath(); g.arc(60, -30, 7, 0, TAU); g.fill(); neonPath(g, AMB, 1);
    bladeSign(g, -92, -70, 12, 42, AMB, "HQ");
  };

  BDRAW.artcade = function (g, B) {
    facadeGrad(g, -120, -172, 240, 172, "#1a0520", "#4a0a58", "#120318");
    g.fillRect(-120, -172, 240, 172); neonRect(g, -120, -172, 240, 172, CYAN, 2);
    /* title board */
    g.fillStyle = "#08010c"; g.fillRect(-112, -168, 224, 36); neonRect(g, -112, -168, 224, 36, MAGENTA, 1.2);
    /* rainbow marquee */
    const mcols = [CYAN, MAGENTA, YELLOW, LIME];
    for (let i = 0; i < 24; i++) { g.fillStyle = mcols[i % 4]; g.fillRect(-120 + i * 10, -132, 10, 6); }
    g.fillStyle = "rgba(255,255,255,0.25)"; for (let i = 0; i < 24; i++) g.fillRect(-118 + i * 10, -131, 4, 2);
    /* floor */
    g.fillStyle = "#08010e"; g.fillRect(-108, -124, 216, 124);
    const fl = g.createLinearGradient(0, -40, 0, 0);
    fl.addColorStop(0, "rgba(255,43,214,0)"); fl.addColorStop(1, "rgba(0,240,255,0.18)");
    g.fillStyle = fl; g.fillRect(-108, -40, 216, 40);
    const names = ["ART", "CADE", "SKULLZ"];
    const trims = [CYAN, MAGENTA, YELLOW];
    for (let i = 0; i < 3; i++) {
      const x = -68 + i * 68, col = trims[i];
      const cab = g.createLinearGradient(x - 24, 0, x + 24, 0);
      cab.addColorStop(0, "#140818"); cab.addColorStop(0.5, "#2a1038"); cab.addColorStop(1, "#100610");
      g.fillStyle = cab;
      g.beginPath(); g.moveTo(x - 24, 0); g.lineTo(x - 24, -78); g.lineTo(x - 20, -96); g.lineTo(x + 20, -96); g.lineTo(x + 24, -78); g.lineTo(x + 24, 0); g.closePath();
      g.fill(); neonPath(g, col, 1.3);
      g.fillStyle = "#050008"; g.fillRect(x - 18, -88, 36, 8);
      g.fillStyle = col; g.font = "800 7px monospace"; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillText(names[i], x, -82);
      g.fillStyle = "#000"; g.fillRect(x - 18, -76, 36, 30); neonRect(g, x - 18, -76, 36, 30, col, 1);
      g.fillStyle = "#1a1020";
      g.beginPath(); g.moveTo(x - 22, -42); g.lineTo(x + 22, -42); g.lineTo(x + 24, -32); g.lineTo(x - 24, -32); g.closePath(); g.fill(); neonPath(g, col, 1);
      g.fillStyle = "#ff3b3b"; g.beginPath(); g.arc(x - 10, -37, 2.2, 0, TAU); g.fill();
      g.fillStyle = YELLOW; g.beginPath(); g.arc(x + 4, -37, 2.2, 0, TAU); g.arc(x + 11, -37, 2.2, 0, TAU); g.fill();
    }
  };

  BDRAW.home = function (g, B) {
    /* chimney */
    facadeGrad(g, 28, -140, 14, 40, "#3a1020", "#5a2030", "#2a0c18");
    g.fillRect(28, -140, 14, 40); neonRect(g, 28, -140, 14, 40, PINKN, 1);
    g.fillStyle = "#4a1828"; g.fillRect(26, -144, 18, 5); neonRect(g, 26, -144, 18, 5, YELLOW, 0.9);
    /* walls — warm burgundy */
    facadeGrad(g, -58, -92, 116, 92, "#2a0e18", "#4a1a28", "#1a0a10");
    g.fillRect(-58, -92, 116, 92); neonRect(g, -58, -92, 116, 92, PINKN, 1.6);
    /* roof */
    const rg = g.createLinearGradient(-68, -138, 68, -90);
    rg.addColorStop(0, "#3a1020"); rg.addColorStop(0.5, "#6a2238"); rg.addColorStop(1, "#2a0c18");
    g.fillStyle = rg;
    g.beginPath(); g.moveTo(-68, -90); g.lineTo(0, -138); g.lineTo(68, -90); g.closePath(); g.fill(); neonPath(g, PINKN, 1.8);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      if (r === 1 && c === 1) continue;
      glassWin(g, -46 + c * 34, -80 + r * 34, 22, 18, YELLOW);
    }
    /* attic roundel */
    g.fillStyle = "#050308"; g.beginPath(); g.arc(0, -114, 8, 0, TAU); g.fill(); neonPath(g, YELLOW, 1);
    /* door + pink awning + heart */
    g.fillStyle = PINKN; g.globalAlpha = 0.95;
    g.beginPath(); g.moveTo(-16, -38); g.lineTo(16, -38); g.lineTo(16, -32); g.arc(0, -32, 16, 0, Math.PI); g.closePath(); g.fill();
    g.globalAlpha = 1;
    g.fillStyle = "#1a0a10"; g.fillRect(-11, -34, 22, 34); neonRect(g, -11, -34, 22, 34, YELLOW, 1.2);
    g.fillStyle = PINKN; heartPath(g, 0, -28, 9); g.fill();
    g.strokeStyle = "rgba(255,212,0,0.55)"; g.lineWidth = 1; g.beginPath();
    for (let i = -56; i <= 56; i += 8) { g.moveTo(i, 0); g.lineTo(i, -8); } g.moveTo(-60, -6); g.lineTo(60, -6); g.stroke();
  };

  BDRAW.merch = function (g, B) {
    facadeGrad(g, -76, -132, 152, 132, "#041820", "#0c3a48", "#031018");
    g.fillRect(-76, -132, 152, 132); neonRect(g, -76, -132, 152, 132, CYAN, 1.8);
    g.fillStyle = "#020c12"; g.fillRect(-70, -128, 140, 24); neonRect(g, -70, -128, 140, 24, CYAN, 1);
    awning(g, -80, -102, 160, 12, [AMB, YELLOW, CYAN, AMB, YELLOW, CYAN, AMB, YELLOW, CYAN, AMB]);
    /* display */
    g.fillStyle = "#021016"; g.fillRect(-66, -78, 86, 66);
    const shopLite = g.createLinearGradient(-66, -78, -66, -12);
    shopLite.addColorStop(0, "rgba(0,240,255,0.07)"); shopLite.addColorStop(1, "rgba(255,180,60,0.08)");
    g.fillStyle = shopLite; g.fillRect(-66, -78, 86, 66);
    neonRect(g, -66, -78, 86, 66, YELLOW, 1.4);
    glassWin(g, 31, -62, 28, 62, CYAN);
    g.fillStyle = YELLOW; g.beginPath(); g.arc(53, -30, 2, 0, TAU); g.fill();
    g.strokeStyle = "rgba(0,240,255,0.6)"; g.beginPath(); g.moveTo(-23, -76); g.lineTo(-23, -68); g.stroke();
    bladeSign(g, 76, -88, 12, 40, AMB, "SHOP");
  };

  BDRAW.vet = function (g, B) {
    g.strokeStyle = "#cfcfcf"; g.lineWidth = 2; g.beginPath(); g.moveTo(66, 0); g.lineTo(66, -170); g.stroke();
    g.fillStyle = YELLOW; g.beginPath(); g.arc(66, -172, 3, 0, TAU); g.fill();
    facadeGrad(g, -56, -110, 112, 110, "#152448", "#2a4c88", "#101830");
    g.fillRect(-56, -110, 112, 110); neonRect(g, -56, -110, 112, 110, YELLOW, 1.6);
    g.strokeStyle = "rgba(255,212,0,0.14)"; g.lineWidth = 1; g.beginPath();
    for (let y = -104; y < 0; y += 8) { g.moveTo(-56, y); g.lineTo(56, y); const off = ((y / 8) | 0) % 2 ? 0 : 7; for (let x = -56 + off; x < 56; x += 14) { g.moveTo(x, y); g.lineTo(x, y + 8); } }
    g.stroke();
    /* lintel with red / gold accent (not a flag) */
    g.fillStyle = "#0a0c14"; g.fillRect(-50, -104, 100, 22); neonRect(g, -50, -104, 100, 22, YELLOW, 1.1);
    g.fillStyle = REDN; g.globalAlpha = 0.85; g.fillRect(-50, -104, 100, 3); g.globalAlpha = 1;
    g.fillStyle = YELLOW; star(g, 0, -62, 11);
    g.save(); g.shadowColor = YELLOW; g.shadowBlur = 10; g.fillStyle = YELLOW; star(g, 0, -62, 11); g.restore();
    glassWin(g, -46, -48, 18, 16, YELLOW);
    glassWin(g, 28, -48, 18, 16, YELLOW);
    g.fillStyle = "#120c18"; g.fillRect(-28, -36, 28, 36); neonRect(g, -28, -36, 28, 36, YELLOW, 1.2);
    g.beginPath(); g.moveTo(-14, -36); g.lineTo(-14, 0); g.strokeStyle = YELLOW; g.lineWidth = 1; g.stroke();
    /* small gold door awning */
    g.fillStyle = YELLOW;
    g.beginPath(); g.moveTo(-32, -38); g.lineTo(4, -38); g.lineTo(4, -34); g.lineTo(-32, -34); g.closePath(); g.fill();
  };

  BDRAW.radio = function (g, B) {
    /* lime / cyan lattice tower */
    g.strokeStyle = LIME; g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-26, -50); g.lineTo(0, -255); g.lineTo(26, -50);
    const lv = 9;
    for (let i = 0; i < lv; i++) {
      const t0 = i / lv, t1 = (i + 1) / lv;
      const y0 = -50 - t0 * 205, y1 = -50 - t1 * 205;
      const x0 = 26 * (1 - t0), x1 = 26 * (1 - t1);
      g.moveTo(-x0, y0); g.lineTo(x1, y1); g.moveTo(x0, y0); g.lineTo(-x1, y1); g.moveTo(-x1, y1); g.lineTo(x1, y1);
    }
    g.stroke();
    g.save();
    g.globalCompositeOperation = "lighter";
    g.strokeStyle = CYAN; g.globalAlpha = 0.45; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(-26, -50); g.lineTo(0, -255); g.lineTo(26, -50); g.stroke();
    g.restore();
    facadeGrad(g, -48, -54, 96, 54, "#14082a", "#2a1460", "#0c061c");
    g.fillRect(-48, -54, 96, 54); neonRect(g, -48, -54, 96, 54, LIME, 1.6);
    g.fillStyle = "#050210"; g.fillRect(-42, -30, 52, 24); neonRect(g, -42, -30, 52, 24, CYAN, 1);
    glassWin(g, 18, -32, 20, 32, LIME);
  };

  BDRAW.crypt = function (g, B) {
    const cg = g.createLinearGradient(-58, 0, 58, 0);
    cg.addColorStop(0, "#12061a"); cg.addColorStop(0.5, "#2a1040"); cg.addColorStop(1, "#0e0414");
    g.fillStyle = cg;
    g.beginPath(); g.moveTo(-58, 0); g.lineTo(-58, -72); g.lineTo(-22, -112); g.lineTo(22, -112); g.lineTo(58, -72); g.lineTo(58, 0); g.closePath();
    g.fill(); neonPath(g, MAGENTA, 1.8);
    g.fillStyle = "#1a0828";
    g.beginPath(); g.moveTo(-22, -112); g.lineTo(0, -124); g.lineTo(22, -112); g.closePath(); g.fill(); neonPath(g, MAGENTA, 1.2);
    /* stained rose — magenta + cyan */
    g.fillStyle = "#0a0410"; g.beginPath(); g.arc(0, -88, 10, 0, TAU); g.fill();
    g.strokeStyle = MAGENTA; g.lineWidth = 1.2; g.stroke();
    g.strokeStyle = "rgba(0,240,255,0.7)"; g.beginPath(); g.moveTo(-8, -88); g.lineTo(8, -88); g.moveTo(0, -96); g.lineTo(0, -80); g.stroke();
    g.fillStyle = "rgba(255,43,214,0.28)"; g.beginPath(); g.arc(0, -88, 7, 0, TAU); g.fill();
    /* arch door */
    g.fillStyle = "#050208"; g.beginPath(); g.moveTo(-16, 0); g.lineTo(-16, -36); g.quadraticCurveTo(0, -58, 16, -36); g.lineTo(16, 0); g.closePath(); g.fill();
    neonPath(g, MAGENTA, 1.4);
    g.strokeStyle = "rgba(0,240,255,0.45)"; g.lineWidth = 1; g.beginPath(); g.moveTo(-10, 0); g.lineTo(-10, -32); g.quadraticCurveTo(0, -48, 10, -32); g.lineTo(10, 0); g.stroke();
    for (let i = 0; i < 3; i++) {
      g.fillStyle = "#221030"; g.fillRect(-54, -18 - i * 18, 14, 14); neonRect(g, -54, -18 - i * 18, 14, 14, MAGENTA, 0.8);
      g.fillStyle = "#221030"; g.fillRect(40, -18 - i * 18, 14, 14); neonRect(g, 40, -18 - i * 18, 14, 14, CYAN, 0.8);
    }
    g.fillStyle = "#2a2210"; g.fillRect(-38, -50, 5, 10); g.fillRect(33, -50, 5, 10);
    g.fillStyle = YELLOW; g.fillRect(-39, -52, 7, 2); g.fillRect(32, -52, 7, 2);
  };

  BDRAW.diner = function (g, B) {
    facadeGrad(g, -64, -72, 128, 72, "#0a1820", "#164050", "#08141c");
    roundRect(g, -64, -72, 128, 72, 10); g.fill(); neonPath(g, YELLOW, 1.8);
    /* chrome belt */
    const ch = g.createLinearGradient(0, -18, 0, -12);
    ch.addColorStop(0, "#f2f6fa"); ch.addColorStop(0.5, "#9aa4b0"); ch.addColorStop(1, "#d8dee6");
    g.fillStyle = ch; g.fillRect(-64, -18, 128, 6);
    g.fillStyle = "rgba(255,212,0,0.5)"; g.fillRect(-64, -18, 128, 1);
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? YELLOW : "#0a1820"; g.fillRect(-64 + i * 8, -12, 8, 8); }
    glassWin(g, -52, -58, 40, 30, YELLOW);
    glassWin(g, 8, -58, 32, 30, YELLOW);
    g.fillStyle = "rgba(255,180,80,0.16)"; g.fillRect(-52, -58, 40, 30);
    g.fillStyle = "#0a1014"; g.fillRect(-6, -42, 14, 42); neonRect(g, -6, -42, 14, 42, YELLOW, 1.2);
    g.fillStyle = YELLOW; g.beginPath(); g.arc(5, -22, 1.4, 0, TAU); g.fill();
    /* pink neon roof fin */
    g.fillStyle = "#1a0810"; g.fillRect(-40, -82, 80, 10); neonRect(g, -40, -82, 80, 10, PINKN, 1.2);
    g.fillStyle = PINKN; g.globalAlpha = 0.95; g.fillRect(-36, -79, 72, 4); g.globalAlpha = 1;
    bladeSign(g, -76, -64, 12, 36, PINKN, "EAT");
  };

  BDRAW.signal = function (g, B) {
    facadeGrad(g, -50, -78, 100, 78, "#081018", "#122038", "#060c14");
    g.fillRect(-50, -78, 100, 78); neonRect(g, -50, -78, 100, 78, CYAN, 1.7);
    const rg = g.createLinearGradient(-56, -98, 56, -78);
    rg.addColorStop(0, "#0c1828"); rg.addColorStop(0.5, "#1a3048"); rg.addColorStop(1, "#0a141c");
    g.fillStyle = rg;
    g.beginPath(); g.moveTo(-56, -78); g.lineTo(0, -98); g.lineTo(56, -78); g.closePath(); g.fill(); neonPath(g, CYAN, 1.3);
    g.strokeStyle = LIME; g.lineWidth = 1.4; g.beginPath(); g.moveTo(0, -98); g.lineTo(0, -118); g.stroke();
    g.beginPath(); g.moveTo(-10, -112); g.lineTo(10, -112); g.moveTo(-6, -116); g.lineTo(6, -116); g.stroke();
    g.fillStyle = LIME; g.beginPath(); g.arc(0, -118, 2.2, 0, TAU); g.fill();
    /* TV window */
    g.fillStyle = "#050505"; g.fillRect(-36, -64, 44, 36); neonRect(g, -36, -64, 44, 36, CYAN, 1.2);
    g.fillStyle = "#0a1018"; g.fillRect(16, -64, 26, 36); neonRect(g, 16, -64, 26, 36, LIME, 1);
    g.fillStyle = "#070c12"; g.fillRect(20, -40, 18, 40); neonRect(g, 20, -40, 18, 40, CYAN, 1);
    g.fillStyle = "#12182a"; g.fillRect(-48, -28, 22, 16); neonRect(g, -48, -28, 22, 16, MAGENTA, 0.8);
    g.fillStyle = "#12182a"; g.fillRect(-46, -42, 18, 14); neonRect(g, -46, -42, 18, 14, MAGENTA, 0.8);
  };

  /* wider bake padding so glow strokes don't clip */
  const _bakeBuilding0 = bakeBuilding;
  bakeBuilding = function (id) {
    const B = BSPEC[id];
    const cw = B.w + 90, ch = B.top + 28;
    return bake(cw, ch, function (g) {
      g.translate(cw / 2, ch - 8);
      g.lineJoin = "round";
      BDRAW[id](g, B);
    });
  };

  /* extra glow sprites + toast/skull rooftop signs */
  const _bakeAllSpritesN = bakeAllSprites;
  bakeAllSprites = function () {
    _bakeAllSpritesN();
    S.cyan = radial(64, [[0, "rgba(0,240,255,0.9)"], [0.35, "rgba(0,240,255,0.28)"], [1, "rgba(0,240,255,0)"]]);
    S.lime = radial(64, [[0, "rgba(184,255,58,0.9)"], [0.35, "rgba(184,255,58,0.26)"], [1, "rgba(184,255,58,0)"]]);
    S.magenta = radial(64, [[0, "rgba(255,43,214,0.9)"], [0.35, "rgba(255,43,214,0.26)"], [1, "rgba(255,43,214,0)"]]);
    S.orangeG = radial(64, [[0, "rgba(255,138,0,0.9)"], [0.35, "rgba(255,138,0,0.26)"], [1, "rgba(255,138,0,0)"]]);
    if (S.neon) {
      S.neon.toastn = neonText("TOAST", 10, { color: AMB, core: "#FFE7B0" });
      S.neon.skullzn = neonText("SKULLZ", 9, { color: REDN, core: "#ffd0d8" });
    }
  };

  function colorizeWindows() {
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i], cols = WIN_COLS[b.id] || ["rgba(255,212,0,0.88)"];
      for (let j = 0; j < b.windows.length; j++) {
        b.windows[j].col = cols[j % cols.length];
        b.windows[j].glow = WIN_GLOW[b.id] || "glow";
      }
    }
  }

  function drawBuildingHalo(b, t) {
    const th = BTHEME[b.id]; if (!th) return;
    const pulse = reduced ? 0.88 : 0.72 + 0.28 * Math.sin(t * 1.5 + b.t);
    const img = S[th.glow] || S.glow;
    const k = b.k;
    const bw = b.spec.w * k, bh = Math.max(b.spec.h, b.spec.top * 0.7) * k;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const halo = (b.id === "merch" || b.id === "signal") ? 0.22 : 0.32;
    ctx.globalAlpha = (halo + skyNow.lights * 0.18) * pulse;
    ctx.drawImage(img, b.x - bw * 0.82, b.by - bh * 1.2, bw * 1.64, bh * 1.5);
    ctx.globalAlpha = ((b.id === "merch" || b.id === "signal") ? 0.14 : 0.22) * pulse;
    ctx.drawImage(img, b.x - bw * 0.6, b.by - 30 * k, bw * 1.2, 56 * k);
    ctx.restore();
  }

  function glowLine(x1, y1, x2, y2, col, lw, a) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = col; ctx.lineCap = "round";
    ctx.globalAlpha = (a || 1) * 0.28; ctx.lineWidth = (lw || 1.5) * 3.4;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.globalAlpha = (a || 1) * 0.9; ctx.lineWidth = lw || 1.5;
    ctx.stroke();
    ctx.strokeStyle = "#fff"; ctx.globalAlpha = (a || 1) * 0.5; ctx.lineWidth = (lw || 1.5) * 0.32;
    ctx.stroke();
    ctx.restore();
  }

  function drawBuildingTrim(b, t) {
    const th = BTHEME[b.id]; if (!th || !th.tubes) return;
    const pulse = reduced ? 1 : 0.78 + 0.22 * Math.sin(t * 2.1 + b.t);
    ctx.save();
    ctx.translate(b.x, b.by); ctx.scale(b.k, b.k);
    for (let i = 0; i < th.tubes.length; i++) {
      const L2 = th.tubes[i];
      const col = (i % 2) ? th.accent : th.trim;
      glowLine(L2[0], L2[1], L2[2], L2[3], col, 1.35, pulse);
    }
    ctx.restore();
  }

  function drawRoofExtras(b, t) {
    const sa = reduced ? 1 : (0.82 + 0.18 * Math.sin(t * 3 + b.t));
    ctx.save();
    ctx.translate(b.x, b.by); ctx.scale(b.k, b.k);
    if (b.id === "diner" && S.neon.fresh) {
      ctx.globalAlpha = sa;
      ctx.drawImage(S.neon.fresh, -S.neon.fresh.cw / 2, -90 - S.neon.fresh.ch / 2, S.neon.fresh.cw, S.neon.fresh.ch);
    }
    if (b.id === "merch" && S.neon.toastn) {
      ctx.globalAlpha = sa;
      ctx.drawImage(S.neon.toastn, -S.neon.toastn.cw / 2, -148 - S.neon.toastn.ch / 2, S.neon.toastn.cw, S.neon.toastn.ch);
    }
    if (b.id === "crypt" && S.neon.skullzn) {
      ctx.globalAlpha = sa;
      ctx.drawImage(S.neon.skullzn, -S.neon.skullzn.cw / 2, -138 - S.neon.skullzn.ch / 2, S.neon.skullzn.cw, S.neon.skullzn.ch);
    }
    if (b.id === "signal" && S.neon.skullzn) {
      ctx.globalAlpha = sa;
      ctx.drawImage(S.neon.skullzn, -28 - S.neon.skullzn.cw / 2, -86 - S.neon.skullzn.ch / 2, S.neon.skullzn.cw * 0.85, S.neon.skullzn.ch * 0.85);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  const _buildWorldN = buildWorld;
  buildWorld = function () {
    _buildWorldN();
    colorizeWindows();
  };

  const _drawBuildingN = drawBuilding;
  drawBuilding = function (b, t, dt) {
    drawBuildingHalo(b, t);
    _drawBuildingN(b, t, dt);
    drawBuildingTrim(b, t);
    drawRoofExtras(b, t);
  };

  /* =====================================================================
     v10: extra weather events. Rain, crumb snow, acid rain and the glitch
     storm stay as they were. These six can roll in on the same timer, or
     be forced with ?weather=name (aliases work) and ToasterTown.startWeather.
     ?quiet=1 still turns off the random event pool for previews.
     ===================================================================== */
  const WX_NEW = { crumbstorm: 1, fog: 1, hail: 1, neonrain: 1, "static": 1, heatwave: 1 };
  const WX_ALIAS = {
    crumb: "crumbstorm", crumbs: "crumbstorm", "crumb-storm": "crumbstorm", crumbstorm: "crumbstorm",
    fog: "fog", glitchfog: "fog", "glitch-fog": "fog", mist: "fog",
    hail: "hail", toasthail: "hail", "toast-hail": "hail", toast: "hail",
    neon: "neonrain", neonrain: "neonrain", "neon-rain": "neonrain", goldrain: "neonrain",
    "static": "static", lightning: "static", staticstorm: "static", "static-lightning": "static", "static-storm": "static",
    heat: "heatwave", heatwave: "heatwave", butter: "heatwave", butterheatwave: "heatwave", "butter-heatwave": "heatwave",
    rain: "rain", snow: "snow", acid: "acid"
  };
  const WX_LOG = {
    crumbstorm: "Crumb storm blowing through Toaster Town",
    fog: "Glitch fog rolling in",
    hail: "Toast hail! Duck!",
    neonrain: "Neon rain — the town is glowing",
    "static": "Static storm! Lights flickering",
    heatwave: "Butter heatwave. Everything's melting"
  };
  const WX_BANNER_KEY = {
    crumbstorm: "crumbstorm", fog: "fogwx", hail: "hailwx",
    neonrain: "neonrain", "static": "staticwx", heatwave: "heatwx"
  };
  let wxParts = [];
  let wxBolts = [];

  function normWeather(kind) {
    if (!kind) return null;
    const k = String(kind).toLowerCase().trim();
    return WX_ALIAS[k] || (WX_NEW[k] ? k : k);
  }

  function bakeWeatherSprites() {
    if (!S.neon) return;
    S.neon.crumbstorm = neonText("CRUMB STORM", 16, { color: "#E8B060", core: "#FFF4D0" });
    S.neon.fogwx = neonText("GLITCH FOG", 16, { color: "#C77BFF", core: "#F3E8FF" });
    S.neon.hailwx = neonText("TOAST HAIL", 16, { color: "#FFD400", core: "#FFF6C2" });
    S.neon.neonrain = neonText("NEON RAIN", 16, { color: "#FFD400", core: "#FFF" });
    S.neon.staticwx = neonText("STATIC STORM", 15, { color: "#7AF0FF", core: "#E8FFFF" });
    S.neon.heatwx = neonText("BUTTER HEATWAVE", 14, { color: "#FFB000", core: "#FFE7A0" });
    if (!S.toastHail) {
      S.toastHail = bake(16, 14, function (g) {
        g.fillStyle = "#C4843A";
        g.beginPath(); g.moveTo(3, 4); g.quadraticCurveTo(8, 1, 13, 4); g.lineTo(14, 12); g.lineTo(2, 12); g.closePath(); g.fill();
        g.fillStyle = "#E8C15A";
        g.beginPath(); g.moveTo(4.2, 5); g.quadraticCurveTo(8, 3.1, 11.8, 5); g.lineTo(12.4, 11); g.lineTo(3.6, 11); g.closePath(); g.fill();
        g.fillStyle = "rgba(255,212,0,0.7)";
        g.beginPath(); g.ellipse(8, 8.2, 3.2, 1.6, 0, 0, TAU); g.fill();
        g.strokeStyle = "#5A3010"; g.lineWidth = 0.6;
        g.beginPath(); g.moveTo(3, 4); g.quadraticCurveTo(8, 1, 13, 4); g.lineTo(14, 12); g.lineTo(2, 12); g.closePath(); g.stroke();
      }, dpr * 1.4);
    }
  }

  const _bakeAllSpritesWx = bakeAllSprites;
  bakeAllSprites = function () {
    _bakeAllSpritesWx();
    bakeWeatherSprites();
  };

  const _lampLevelWx = lampLevel;
  lampLevel = function () {
    let v = _lampLevelWx();
    const k = weather.kind;
    if (k === "static") {
      if (Math.random() < 0.18) v *= Math.random() * 0.45;
      else v *= 0.55 + 0.45 * Math.abs(Math.sin(time * 17));
    } else if (k === "fog") {
      v *= 0.45 + 0.2 * Math.sin(time * 3);
      if (Math.random() < 0.08) v *= 0.3;
    } else if (k === "neonrain") {
      v = clamp(v * 1.4 + 0.18 * Math.abs(Math.sin(time * 8)), 0.2, 1);
    } else if (k === "heatwave") {
      v = clamp(v * 0.85 + 0.2, 0.2, 1);
    }
    return v;
  };

  function wxFade() {
    if (!weather.kind) return 0;
    return Math.max(0, Math.min(1, weather.t / 1.6, (weather.dur - weather.t) / 1.8));
  }

  function sendSomeInside(frac, lineKey, shelter) {
    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      if (c.state === "inside" || c.family) continue;
      if (!chance(frac)) continue;
      const b = nearestBuilding(c);
      if (!b) continue;
      leaveQueue(c); releaseArcade(c);
      walkTo(c, b.doorX + rand(-6, 6), b.doorY, shelter ? "shelter" : "door");
      c.b = b;
      if (shelter) c.shelter = true;
      if (chance(0.35)) say(c, pick(LINES[lineKey] || LINES.toast), 1.8);
    }
    if (frac >= 0.55) {
      for (let i = 0; i < trucks.length; i++) {
        const tr = trucks[i];
        if (tr.parade || tr.off) continue;
        if (chance(0.55)) { tr.stop = Math.max(tr.stop || 0, 5); tr.pulled = true; }
      }
    }
  }

  function clearWxExtras() {
    wxParts.length = 0;
    wxBolts.length = 0;
    for (let i = 0; i < trucks.length; i++) {
      if (trucks[i].pulled && weather.kind !== "acid") {
        trucks[i].pulled = false;
        if (trucks[i].stop > 1) trucks[i].stop = 0.4;
      }
    }
  }

  function endNewWeather() {
    if (weather.kind === "hail" || weather.kind === "crumbstorm" || weather.kind === "static") {
      for (let i = 0; i < citizens.length; i++) {
        const c = citizens[i];
        if (c.shelter && c.state === "inside") { c.timer = 0.01; }
        c.shelter = false;
      }
    }
    clearWxExtras();
    drops.length = 0;
  }

  function startNewWeather(kind, dur) {
    kind = normWeather(kind);
    if (weather.kind && weather.kind !== kind) {
      if (weather.kind === "acid") endAcidExits();
      else endNewWeather();
    }
    weather = { kind: kind, t: 0, dur: dur || rand(16, 24) };
    drops.length = 0;
    wxParts.length = 0;
    wxBolts.length = 0;
    const key = WX_BANNER_KEY[kind];
    if (key && S.neon[key]) setBanner(S.neon[key], 7);
    logEvent(WX_LOG[kind] || (kind + " rolls in"));
    if (kind === "static" || kind === "fog") sfx("glitch");
    else if (kind === "neonrain" || kind === "heatwave") sfx("ding");
    else sfx("honk");

    if (kind === "hail") sendSomeInside(0.7, "hail", true);
    else if (kind === "crumbstorm") sendSomeInside(0.55, "crumbstorm", true);
    else if (kind === "static") { sendSomeInside(0.6, "staticwx", true); logoGlitch = 1; flashA = 0.55; }
    else if (kind === "heatwave") sendSomeInside(0.35, "heatwave", false);
    else if (kind === "neonrain") {
      logoPulse = 1;
      for (let i = 0; i < citizens.length; i++) {
        const c = citizens[i];
        if (c.state === "inside" || c.family) continue;
        if (chance(0.45)) { const p = danceSpot(); leaveQueue(c); releaseArcade(c); walkTo(c, p.x, p.y, "dance"); c.timer = rand(6, 12); }
        if (chance(0.25)) say(c, pick(LINES.neonrain), 2);
      }
    } else if (kind === "fog") {
      logoGlitch = 0.6;
      for (let i = 0; i < 5; i++) {
        const c = pick(citizens);
        if (c && c.state !== "inside") say(c, pick(LINES.fog), 2.2);
      }
    }
  }

  const _startWeather = startWeather;
  startWeather = function (kind, dur, force) {
    kind = normWeather(kind);
    if (!kind) return;
    if (kind === "storm") { trigger("storm"); return; }
    if (WX_NEW[kind]) {
      if (weather.kind && weather.kind === kind && !force) return;
      startNewWeather(kind, dur);
      return;
    }
    if (force && weather.kind && weather.kind !== kind) {
      if (weather.kind === "acid") endAcidExits();
      else endNewWeather();
      weather = { kind: null, t: 0, dur: 0 };
    }
    _startWeather(kind, dur);
  };

  function seedWx(kind, fade) {
    const target = (function () {
      if (kind === "crumbstorm") return (lite ? 90 : 200);
      if (kind === "hail") return (lite ? 28 : 54);
      if (kind === "neonrain") return (lite ? 100 : 220);
      if (kind === "fog") return (lite ? 10 : 18);
      if (kind === "heatwave") return (lite ? 24 : 48);
      if (kind === "static") return (lite ? 16 : 28);
      return 40;
    })() * Math.max(0, fade) * (reduced ? 0.4 : 1);
    while (wxParts.length < target) {
      if (kind === "crumbstorm") {
        wxParts.push({ x: dropX(), y: rand(-40, h * 0.7), vx: rand(220, 420), vy: rand(30, 90), rot: rand(0, TAU), vr: rand(-6, 6), s: rand(0.7, 1.5), gy: rand(L.hz, h - 70), ph: rand(0, TAU) });
      } else if (kind === "hail") {
        wxParts.push({ x: dropX(), y: rand(-h * 0.4, 0), vx: rand(-40, 40), vy: rand(420, 680), rot: rand(0, TAU), vr: rand(-8, 8), s: rand(0.7, 1.5), gy: rand(L.hz + 10, h - 64), bounce: 0 });
      } else if (kind === "neonrain") {
        wxParts.push({ x: dropX(), y: rand(-h * 0.3, 0), vy: rand(480, 780), gy: rand(L.hz, h - 70), ph: rand(0, TAU) });
      } else if (kind === "fog") {
        wxParts.push({ x: rand(-80, w + 80), y: rand(L.hz * 0.15, h - 80), vx: rand(8, 28) * (chance(0.5) ? 1 : -1), w: rand(160, 360), hh: rand(40, 110), a: rand(0.12, 0.28), ph: rand(0, TAU), tint: chance(0.5) ? 0 : 1 });
      } else if (kind === "heatwave") {
        wxParts.push({ x: rand(0, w), y: rand(L.hz * 0.6, h - 50), vy: -rand(12, 32), r: rand(3, 8), life: rand(1.4, 2.8), max: 2.8, ph: rand(0, TAU) });
      } else if (kind === "static") {
        wxParts.push({ x: rand(0, w), y: rand(0, h), w: rand(24, 120), hh: rand(2, 8), life: rand(0.05, 0.2), max: 0.2 });
      }
    }
    if (wxParts.length > target + 6) wxParts.length = Math.floor(target);
  }

  function drawCrumbStorm(dt, fade) {
    ctx.fillStyle = "rgba(70, 42, 10," + (0.22 * fade) + ")"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(232, 180, 70," + (0.07 * fade) + ")"; ctx.fillRect(0, 0, w, L.hz);
    /* dust sheets */
    for (let i = 0; i < 5; i++) {
      const y = (L.hz * 0.3 + i * 50 + Math.sin(time * 1.4 + i) * 12);
      ctx.fillStyle = "rgba(200, 150, 60," + (0.05 * fade) + ")";
      ctx.fillRect(0, y, w, 28);
    }
    for (let i = 0; i < wxParts.length; i++) {
      const d = wxParts[i];
      d.x += d.vx * dt; d.y += d.vy * dt + Math.sin(time * 3 + d.ph) * 20 * dt;
      d.rot += d.vr * dt;
      if (d.x > w + 30 || d.y > d.gy) {
        if (d.y > d.gy && d.gy > L.regions[0].y0 && chance(0.4)) dropCrumb(d.x, d.gy, rand(80, 180), 0);
        d.x = rand(-80, 20); d.y = rand(-20, h * 0.75); d.gy = rand(L.hz, h - 70);
      }
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot);
      ctx.globalAlpha = fade;
      ctx.drawImage(S.crumb, -5 * d.s, -5 * d.s, 10 * d.s, 10 * d.s);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawGlitchFog(dt, fade) {
    ctx.fillStyle = "rgba(8, 6, 16," + (0.28 * fade) + ")"; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < wxParts.length; i++) {
      const d = wxParts[i];
      d.x += d.vx * dt; d.y += Math.sin(time * 0.6 + d.ph) * 8 * dt;
      if (d.x > w + d.w) d.x = -d.w;
      if (d.x < -d.w) d.x = w + d.w;
      const g = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, d.w * 0.55);
      if (d.tint) {
        g.addColorStop(0, "rgba(180, 80, 255," + (d.a * fade) + ")");
        g.addColorStop(1, "rgba(180, 80, 255,0)");
      } else {
        g.addColorStop(0, "rgba(80, 200, 230," + (d.a * fade) + ")");
        g.addColorStop(1, "rgba(80, 200, 230,0)");
      }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(d.x, d.y, d.w * 0.55, d.hh * 0.7, 0, 0, TAU); ctx.fill();
    }
    /* scanline veil */
    ctx.fillStyle = "rgba(200, 180, 255," + (0.05 * fade) + ")";
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
    if (chance(dt * 2.2)) {
      const y = rand(0, h * 0.8), hh = rand(8, 26);
      ctx.fillStyle = "rgba(255, 80, 220," + (0.18 * fade) + ")";
      ctx.fillRect(0, y, w, hh);
      logoGlitch = Math.max(logoGlitch, 0.45);
    }
    if (chance(dt * 4) && buildings.length) {
      const b = pick(buildings); if (b) b.flash = rand(0.2, 0.7);
    }
    /* noise dots */
    ctx.fillStyle = "rgba(255,255,255," + (0.08 * fade) + ")";
    const n = lite ? 20 : 50;
    for (let i = 0; i < n; i++) ctx.fillRect(rand(0, w), rand(0, h), 1.5, 1.5);
  }

  function drawToastHail(dt, fade) {
    ctx.fillStyle = "rgba(20, 16, 8," + (0.12 * fade) + ")"; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < wxParts.length; i++) {
      const d = wxParts[i];
      d.vy += 420 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
      if (d.y > d.gy && d.bounce < 2) {
        d.y = d.gy; d.vy *= -0.35; d.bounce++; d.vx += rand(-40, 40);
        if (chance(0.5)) dropCrumb(d.x, d.gy, rand(40, 120), 0);
        if (chance(0.12)) rings.push({ x: d.x, y: d.gy, r: 2, life: 0.28, max: 0.28, sp: 40, col: "rgba(255,212,0,0.7)" });
      } else if (d.y > h + 20 || (d.bounce >= 2 && d.y > d.gy + 8)) {
        if (chance(0.4)) dropCrumb(d.x, d.gy, 0, 0);
        d.x = dropX(); d.y = rand(-80, -10); d.vy = rand(420, 680); d.bounce = 0; d.gy = rand(L.hz + 10, h - 64);
      }
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot); ctx.globalAlpha = fade;
      const sc = d.s;
      ctx.drawImage(S.toastHail, -8 * sc, -7 * sc, 16 * sc, 14 * sc);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawNeonRain(dt, fade) {
    ctx.fillStyle = "rgba(20, 10, 0," + (0.10 * fade) + ")"; ctx.fillRect(0, 0, w, h);
    /* wet street sheen */
    ctx.fillStyle = "rgba(255,212,0," + (0.05 * fade) + ")";
    ctx.fillRect(0, L.ry - 18, w, 44);
    ctx.globalCompositeOperation = "lighter";
    ctx.strokeStyle = "rgba(255,212,0,0.55)"; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = 0; i < wxParts.length; i++) {
      const d = wxParts[i];
      d.y += d.vy * dt; d.x -= 30 * dt;
      if (d.y > d.gy) {
        if (chance(0.3)) rings.push({ x: d.x, y: d.gy, r: 1, life: 0.4, max: 0.4, sp: 28, col: "rgba(255,212,0,0.85)" });
        d.y = rand(-60, 0); d.x = dropX(); d.gy = rand(L.hz, h - 70);
      }
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 2, d.y - 16);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(255,212,0," + (0.06 * fade) + ")"; ctx.fillRect(0, 0, w, L.hz);
    ctx.globalCompositeOperation = "source-over";
    if (chance(dt * 0.8)) logoPulse = Math.max(logoPulse, 0.7);
  }

  function drawStaticStorm(dt, fade) {
    if (chance(dt * 3.2)) {
      flashA = rand(0.4, 0.95);
      logoGlitch = Math.max(logoGlitch, 0.8);
      wxBolts.push({
        x: rand(w * 0.1, w * 0.9), y: 0, x2: rand(w * 0.1, w * 0.9), y2: rand(L.hz * 0.7, h * 0.7),
        life: rand(0.22, 0.42), max: 0.42
      });
      if (buildings.length && chance(0.7)) { const b = pick(buildings); b.flash = 1; }
    }
    /* dark static wash */
    ctx.fillStyle = "rgba(4, 8, 16," + (0.22 * fade) + ")"; ctx.fillRect(0, 0, w, h);
    /* TV snow */
    ctx.fillStyle = "rgba(230,240,255," + (0.07 * fade) + ")";
    const n = lite ? 40 : 90;
    for (let i = 0; i < n; i++) ctx.fillRect(rand(0, w), rand(0, h), rand(1, 3), rand(1, 2));
    for (let i = wxParts.length - 1; i >= 0; i--) {
      const d = wxParts[i];
      d.life -= dt;
      if (d.life <= 0) { wxParts[i] = { x: rand(0, w), y: rand(0, h), w: rand(24, 140), hh: rand(2, 10), life: rand(0.05, 0.18), max: 0.18 }; continue; }
      ctx.fillStyle = chance(0.5) ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.35)";
      ctx.fillRect(d.x, d.y, d.w, d.hh);
    }
    /* lightning bolts */
    for (let i = wxBolts.length - 1; i >= 0; i--) {
      const b = wxBolts[i];
      b.life -= dt;
      if (b.life <= 0) { wxBolts.splice(i, 1); continue; }
      const a = Math.min(1, b.life * 12) * fade;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = "rgba(255,255,230," + a + ")";
      ctx.lineWidth = 3.2; ctx.beginPath();
      let x = b.x, y = b.y;
      ctx.moveTo(x, y);
      while (y < b.y2) {
        y += rand(14, 30);
        x += rand(-28, 28);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,212,0," + (0.85 * a) + ")";
      ctx.lineWidth = 1.4; ctx.stroke();
      ctx.restore();
    }
  }

  function drawHeatwave(dt, fade) {
    ctx.fillStyle = "rgba(90, 50, 0," + (0.16 * fade) + ")"; ctx.fillRect(0, 0, w, h);
    const hg = ctx.createLinearGradient(0, 0, 0, h);
    hg.addColorStop(0, "rgba(255,212,0," + (0.08 * fade) + ")");
    hg.addColorStop(0.55, "rgba(255,170,40," + (0.10 * fade) + ")");
    hg.addColorStop(1, "rgba(255,120,20," + (0.14 * fade) + ")");
    ctx.fillStyle = hg; ctx.fillRect(0, 0, w, h);
    /* heat bands */
    for (let i = 0; i < 10; i++) {
      const y = (i / 10) * h + Math.sin(time * 3 + i) * 8;
      ctx.fillStyle = "rgba(255,220,80," + (0.04 * fade) + ")";
      ctx.fillRect(0, y, w, 10);
    }
    for (let i = wxParts.length - 1; i >= 0; i--) {
      const d = wxParts[i];
      d.life -= dt; d.y += d.vy * dt; d.x += Math.sin(time * 2 + d.ph) * 16 * dt;
      if (d.life <= 0 || d.y < L.hz * 0.2) {
        wxParts[i] = { x: rand(0, w), y: rand(L.ry, h - 40), vy: -rand(12, 32), r: rand(3, 8), life: rand(1.4, 2.8), max: 2.8, ph: rand(0, TAU) };
        continue;
      }
      const a = Math.min(1, d.life * 2, (d.max - d.life) * 3) * fade;
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      ctx.fillStyle = "#FFD400";
      ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r, d.r * 0.55, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "rgba(255,240,180,0.7)";
      ctx.beginPath(); ctx.ellipse(d.x, d.y - 1, d.r * 0.5, d.r * 0.3, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    /* extra steam */
    if (chance(dt * 6) && smoke.length < (lite ? 24 : 50)) {
      smoke.push({ x: rand(20, w - 20), y: rand(L.ry - 10, h - 60), r: rand(6, 14), vy: -rand(10, 22), life: rand(0.8, 1.6), max: 1.6, a: 0.35, col: "rgba(255,200,80,0.35)" });
    }
  }

  function updateDrawNewWeather(dt) {
    if (!WX_NEW[weather.kind]) return;
    weather.t += dt;
    if (weather.t > weather.dur) {
      endNewWeather();
      weather.kind = null;
      drops.length = 0;
      return;
    }
    const fade = wxFade();
    const kind = weather.kind;
    seedWx(kind, fade);
    if (kind === "crumbstorm") drawCrumbStorm(dt, fade);
    else if (kind === "fog") drawGlitchFog(dt, fade);
    else if (kind === "hail") drawToastHail(dt, fade);
    else if (kind === "neonrain") drawNeonRain(dt, fade);
    else if (kind === "static") drawStaticStorm(dt, fade);
    else if (kind === "heatwave") drawHeatwave(dt, fade);
  }

  const _updateDrawWeather = updateDrawWeather;
  updateDrawWeather = function (dt) {
    if (WX_NEW[weather.kind]) { updateDrawNewWeather(dt); return; }
    _updateDrawWeather(dt);
  };

  /* =====================================================================
     v11: keep a single Cybertruck jump ramp (the left dirt lot) and turn
     the other two lots into a neon Skull Bowl and a mini Starship pad.
     Trucks only route to L.lots, which now holds that one ramp.
     Tap a bowl or pad to start a session / launch. ?bowl=1 and ?launch=1
     force them for previews. Mobile layout already had one lot; we leave it.
     ===================================================================== */
  const ATTR = []; /* live attraction state, rebuilt with the world */
  let bowlCrew = [];
  let ship = null;

  function inAttraction(x, y, pad) {
    pad = pad || 0;
    const A = (L && L.attractions) || [];
    for (let i = 0; i < A.length; i++) {
      const a = A[i];
      if (x > a.x0 - pad && x < a.x1 + pad && y > a.y0 - pad && y < a.y1 + pad) return a;
    }
    return null;
  }
  function attrById(id) {
    const A = (L && L.attractions) || [];
    for (let i = 0; i < A.length; i++) if (A[i].id === id) return A[i];
    return null;
  }
  function weatherHard() {
    const k = weather && weather.kind;
    return k === "acid" || k === "hail" || k === "crumbstorm" || k === "static";
  }
  function weatherWet() {
    const k = weather && weather.kind;
    return k === "rain" || weatherHard();
  }

  function bakeAttractionSprites() {
    if (!S.neon) return;
    S.neon.bowl = neonText("SKULL BOWL", 15, { color: "#FF4D8A", core: "#FFE0EE" });
    S.neon.starship = neonText("STARSHIP", 14, { color: "#FFD400", core: "#FFF6C2" });
    S.board = bake(22, 6, function (g) {
      g.fillStyle = "#1a1208"; g.fillRect(1, 1.5, 20, 3);
      g.fillStyle = YELLOW; g.fillRect(1, 1.5, 20, 1);
      g.fillRect(1, 3.6, 20, 0.8);
      g.fillStyle = "#000"; g.beginPath(); g.arc(5, 5, 1.3, 0, TAU); g.arc(17, 5, 1.3, 0, TAU); g.fill();
    }, dpr * 1.4);
    S.ship = bake(36, 86, function (g) {
      const cx = 18;
      /* nose */
      g.fillStyle = "#D8DCE2";
      g.beginPath(); g.moveTo(cx, 4); g.lineTo(26, 28); g.lineTo(10, 28); g.closePath(); g.fill();
      g.strokeStyle = YELLOW; g.lineWidth = 1; g.stroke();
      /* body */
      const body = g.createLinearGradient(8, 28, 28, 28);
      body.addColorStop(0, "#8A9098"); body.addColorStop(0.45, "#F2F4F6"); body.addColorStop(1, "#6E747C");
      g.fillStyle = body; g.fillRect(9, 27, 18, 42);
      g.strokeStyle = YELLOW; g.lineWidth = 1; g.strokeRect(9, 27, 18, 42);
      /* window band */
      g.fillStyle = "rgba(20,30,50,0.85)"; g.fillRect(12, 34, 12, 8);
      g.fillStyle = "rgba(255,212,0,0.35)"; g.fillRect(12, 34, 12, 2);
      /* flap / fin */
      g.fillStyle = "#B0B5BC";
      g.beginPath(); g.moveTo(9, 58); g.lineTo(3, 72); g.lineTo(9, 70); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(27, 58); g.lineTo(33, 72); g.lineTo(27, 70); g.closePath(); g.fill();
      g.strokeStyle = YELLOW; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(9, 58); g.lineTo(3, 72); g.lineTo(9, 70); g.stroke();
      g.beginPath(); g.moveTo(27, 58); g.lineTo(33, 72); g.lineTo(27, 70); g.stroke();
      /* engines */
      g.fillStyle = "#2a2d33"; g.fillRect(11, 68, 5, 8); g.fillRect(20, 68, 5, 8);
      g.fillStyle = YELLOW; g.fillRect(12, 74, 3, 2); g.fillRect(21, 74, 3, 2);
      /* stripe */
      g.fillStyle = YELLOW; g.fillRect(9, 50, 18, 2);
    }, dpr * 1.5);
  }
  const _bakeAllSpritesAttr = bakeAllSprites;
  bakeAllSprites = function () {
    _bakeAllSpritesAttr();
    bakeAttractionSprites();
  };

  const _roadLayoutAttr = roadLayout;
  roadLayout = function (LL) {
    _roadLayoutAttr(LL);
    LL.attractions = [];
    if (LL.mobile) return;
    if (!LL.lots || !LL.lots.length) return;
    /* keep only the leftmost (and originally "big") lot as the jump ramp */
    const ranked = LL.lots.slice().sort(function (a, b) { return a.x0 - b.x0; });
    const keep = ranked[0];
    keep.kind = "ramp";
    LL.lots = [keep];
    const uy0 = LL.backY + LL.backHalf + 12, uy1 = LL.ry - LL.mainHalf - 10;
    const ly0 = LL.ry + LL.mainHalf + 8, ly1 = LL.bottom - 6;
    function box(id, x0, x1, y0, y1) {
      return { id: id, x0: x0, x1: x1, y0: y0, y1: y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    }
    if (uy1 - uy0 > 36) LL.attractions.push(box("bowl", w * 0.75, w * 0.975, uy0, uy1));
    if (ly1 - ly0 > 40) LL.attractions.push(box("starship", w * 0.785, w * 0.975, ly0, ly1));
  };

  function drawBowlGround(g, a, hz) {
    const Y = function (y) { return y - hz; };
    const cx = a.cx, cy = a.cy, rw = (a.x1 - a.x0) * 0.42, rh = (a.y1 - a.y0) * 0.36;
    /* apron */
    g.fillStyle = "#0c0c0e";
    g.beginPath(); g.ellipse(cx, Y(cy + 2), rw * 1.25, rh * 1.35, 0, 0, TAU); g.fill();
    /* bowl well */
    const well = g.createRadialGradient(cx, Y(cy - rh * 0.15), 8, cx, Y(cy), rw);
    well.addColorStop(0, "#1a1420"); well.addColorStop(0.55, "#0a0810"); well.addColorStop(1, "#161018");
    g.fillStyle = well;
    g.beginPath(); g.ellipse(cx, Y(cy), rw, rh, 0, 0, TAU); g.fill();
    /* inner shadow ring */
    g.strokeStyle = "rgba(0,0,0,0.55)"; g.lineWidth = 6;
    g.beginPath(); g.ellipse(cx, Y(cy), rw * 0.72, rh * 0.72, 0, 0, TAU); g.stroke();
    /* yellow coping */
    g.strokeStyle = YELLOW; g.lineWidth = 3;
    g.beginPath(); g.ellipse(cx, Y(cy), rw, rh, 0, 0, TAU); g.stroke();
    g.strokeStyle = "rgba(255,212,0,0.28)"; g.lineWidth = 8;
    g.beginPath(); g.ellipse(cx, Y(cy), rw + 2, rh + 2, 0, 0, TAU); g.stroke();
    /* spine / rail */
    g.strokeStyle = "#ff4d8a"; g.lineWidth = 2.2;
    g.beginPath(); g.moveTo(cx - rw * 0.85, Y(cy)); g.lineTo(cx + rw * 0.85, Y(cy)); g.stroke();
    g.strokeStyle = "rgba(255,77,138,0.35)"; g.lineWidth = 5;
    g.beginPath(); g.moveTo(cx - rw * 0.85, Y(cy)); g.lineTo(cx + rw * 0.85, Y(cy)); g.stroke();
    /* corner blocks */
    g.fillStyle = "#121016";
    [[a.x0 + 10, a.y0 + 12], [a.x1 - 22, a.y0 + 12], [a.x0 + 10, a.y1 - 16], [a.x1 - 22, a.y1 - 16]].forEach(function (p) {
      g.fillRect(p[0], Y(p[1]), 14, 8);
      g.fillStyle = YELLOW; g.fillRect(p[0], Y(p[1]), 14, 1.5); g.fillStyle = "#121016";
    });
    g.font = "700 8px ui-monospace, monospace"; g.textAlign = "left";
    g.fillStyle = "rgba(255,212,0,0.85)";
    g.fillText("SKULL BOWL", a.x0 + 12, Y(a.y0) + 11);
  }
  function drawPadGround(g, a, hz) {
    const Y = function (y) { return y - hz; };
    g.fillStyle = "#0b0c10";
    g.fillRect(a.x0, Y(a.y0), a.x1 - a.x0, a.y1 - a.y0);
    /* chevrons */
    g.save();
    g.beginPath(); g.rect(a.x0 + 2, Y(a.y0) + 2, a.x1 - a.x0 - 4, a.y1 - a.y0 - 4); g.clip();
    g.fillStyle = "rgba(255,212,0,0.14)";
    for (let i = -6; i < 14; i++) {
      const x = a.x0 + i * 18;
      g.beginPath(); g.moveTo(x, Y(a.y1)); g.lineTo(x + 10, Y(a.y1)); g.lineTo(x + 28, Y(a.y0)); g.lineTo(x + 18, Y(a.y0)); g.closePath(); g.fill();
    }
    g.restore();
    /* caution border */
    g.setLineDash([7, 5]); g.strokeStyle = YELLOW; g.lineWidth = 1.6;
    g.strokeRect(a.x0 + 1, Y(a.y0) + 1, a.x1 - a.x0 - 2, a.y1 - a.y0 - 2); g.setLineDash([]);
    /* launch circle */
    g.strokeStyle = "rgba(255,212,0,0.7)"; g.lineWidth = 1.4;
    g.beginPath(); g.ellipse(a.cx, Y(a.cy + 4), 28, 10, 0, 0, TAU); g.stroke();
    g.strokeStyle = "rgba(255,212,0,0.3)";
    g.beginPath(); g.ellipse(a.cx, Y(a.cy + 4), 18, 6, 0, 0, TAU); g.stroke();
    /* hold-down clamps */
    g.fillStyle = "#2a2d33";
    g.fillRect(a.cx - 22, Y(a.cy + 8), 8, 4); g.fillRect(a.cx + 14, Y(a.cy + 8), 8, 4);
    g.fillStyle = YELLOW; g.fillRect(a.cx - 20, Y(a.cy + 8), 4, 1); g.fillRect(a.cx + 16, Y(a.cy + 8), 4, 1);
    g.font = "700 8px ui-monospace, monospace"; g.textAlign = "left";
    g.fillStyle = "rgba(255,212,0,0.85)";
    g.fillText("STARSHIP PAD", a.x0 + 10, Y(a.y0) + 11);
  }

  const _drawRoadsGroundAttr = drawRoadsGround;
  drawRoadsGround = function (g, ww, hh, hz) {
    _drawRoadsGroundAttr(g, ww, hh, hz);
    const A = (L && L.attractions) || [];
    for (let i = 0; i < A.length; i++) {
      if (A[i].id === "bowl") drawBowlGround(g, A[i], hz);
      else if (A[i].id === "starship") drawPadGround(g, A[i], hz);
    }
  };

  const _starSpotAttr = starSpot;
  starSpot = function (st) {
    for (let k = 0; k < 8; k++) {
      const p = _starSpotAttr(st);
      if (p && !inAttraction(p.x, p.y, 8)) return p;
    }
    return _starSpotAttr(st);
  };

  /* ---------- bowl skaters ---------- */
  function resetBowlCrew() {
    bowlCrew.length = 0;
    const a = attrById("bowl");
    if (!a) return;
    const n = lite ? 2 : (reduced ? 2 : 4);
    const types = ["skull", "skullcap", "skull", "helmet"];
    for (let i = 0; i < n; i++) spawnSkater(a, types[i % types.length], true);
  }
  function spawnSkater(a, type, idle) {
    const ang = rand(0, TAU);
    const rw = (a.x1 - a.x0) * 0.38, rh = (a.y1 - a.y0) * 0.32;
    const s = {
      isSkater: true, type: type || (chance(0.7) ? "skull" : "skullcap"),
      a: a, x: a.cx + Math.cos(ang) * rw * 0.7, y: a.cy + Math.sin(ang) * rh * 0.7,
      z: 0, vz: 0, rot: 0, dir: chance(0.5) ? 1 : -1,
      state: idle ? "carve" : "dropin", timer: rand(0.4, 1.4),
      ang: ang, sp: rand(1.6, 2.6), sc: 0.85, phase: rand(0, TAU), trick: ""
    };
    bowlCrew.push(s);
    return s;
  }
  function bowlAir(s, big) {
    s.state = "air";
    s.timer = big ? rand(1.15, 1.65) : rand(0.55, 0.9);
    s.vz = big ? rand(300, 420) : rand(160, 240);
    s.rot = 0;
    s.spin = (chance(0.5) ? 1 : -1) * (big ? rand(7, 11) : rand(4, 7));
    s.trick = big ? pick(["360!", "McTWIST!", "KICKFLIP!", "RATTLE IT!"]) : pick(["OLLIE!", "SHRED!", "YES!"]);
    if (chance(big ? 0.8 : 0.35)) sayAt(s.x, s.y - 36, s.trick, 1.1);
  }
  function updateSkaters(dt) {
    const a = attrById("bowl");
    if (!a) { bowlCrew.length = 0; return; }
    const shut = weatherHard() || (weather && weather.kind === "fog");
    const slow = (weather && weather.kind === "heatwave") ? 0.55 : (weather && weather.kind === "rain") ? 0.75 : 1;
    const rw = (a.x1 - a.x0) * 0.38, rh = (a.y1 - a.y0) * 0.32;
    if (shut) {
      for (let i = bowlCrew.length - 1; i >= 0; i--) {
        const s = bowlCrew[i];
        s.timer -= dt;
        s.z = Math.max(0, s.z + s.vz * dt); s.vz -= 900 * dt;
        if (s.z <= 0) { s.z = 0; s.vz = 0; }
        if (s.timer <= 0) { bowlCrew.splice(i, 1); }
      }
      return;
    }
    const want = lite ? 2 : 4;
    if (bowlCrew.length < want && chance(dt * 0.8)) spawnSkater(a, chance(0.65) ? "skull" : "skullcap", true);
    for (let i = 0; i < bowlCrew.length; i++) {
      const s = bowlCrew[i];
      s.timer -= dt;
      s.phase += dt * 10;
      s.sc = depthScale(s.y) * 0.92;
      if (s.state === "air") {
        s.vz -= 820 * dt; s.z += s.vz * dt; s.rot += s.spin * dt;
        s.x += s.dir * 18 * dt;
        if (s.z <= 0 && s.vz <= 0) {
          s.z = 0; s.vz = 0; s.rot = 0; s.state = "land"; s.timer = 0.22;
          puff(s.x, s.y, 4, 10, 18);
          if (chance(0.4)) sfx("kick");
        }
        continue;
      }
      if (s.state === "land") {
        if (s.timer <= 0) { s.state = "carve"; s.timer = rand(0.6, 1.6); }
        continue;
      }
      if (s.state === "grind") {
        s.x += s.dir * 70 * dt * slow;
        s.y = a.cy + Math.sin(time * 8 + s.phase) * 2;
        s.z = 8;
        if (s.timer <= 0 || s.x < a.cx - rw * 0.8 || s.x > a.cx + rw * 0.8) {
          s.z = 8; bowlAir(s, chance(0.4));
        }
        continue;
      }
      /* carve / dropin around the ellipse */
      s.ang += s.dir * s.sp * dt * slow;
      const wobble = 0.78 + 0.18 * Math.sin(s.phase);
      s.x = a.cx + Math.cos(s.ang) * rw * wobble;
      s.y = a.cy + Math.sin(s.ang) * rh * wobble;
      s.z = Math.max(0, (1 - wobble) * 10);
      if (s.timer <= 0) {
        const r = Math.random();
        if (r < 0.42) bowlAir(s, chance(0.35));
        else if (r < 0.62) { s.state = "grind"; s.timer = rand(0.5, 0.9); s.y = a.cy; s.x = a.cx - s.dir * rw * 0.7; s.z = 8; }
        else s.timer = rand(0.5, 1.4);
      }
    }
  }
  function drawSkater(s, t) {
    const sc = s.sc || 0.9, img = S["cit_" + s.type] || S.cit_skull;
    const x = s.x, y = s.y - s.z;
    ctx.globalAlpha = 1;
    ctx.drawImage(S.shadow, x - 10 * sc, s.y - 3 * sc, 20 * sc, 5 * sc);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.rot || 0);
    if (S.board) ctx.drawImage(S.board, -11 * sc, 10 * sc, 22 * sc, 6 * sc);
    if (img) ctx.drawImage(img, -18 * sc, -22 * sc, 36 * sc, 36 * sc);
    ctx.restore();
    if (weather && weather.kind === "neonrain") {
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.35;
      ctx.drawImage(S.glow, x - 16, y - 18, 32, 32);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    }
  }
  function forceBowlSession() {
    const a = attrById("bowl");
    if (!a) return false;
    if (S.neon && S.neon.bowl) setBanner(S.neon.bowl, 5);
    logEvent("Skull bowl session — rattle it!");
    sfx("kick");
    while (bowlCrew.length < (lite ? 3 : 5)) spawnSkater(a, chance(0.7) ? "skull" : "skullcap", false);
    for (let i = 0; i < bowlCrew.length; i++) {
      if (chance(0.75) || i === 0) { bowlCrew[i].dir = i % 2 ? 1 : -1; bowlAir(bowlCrew[i], true); }
    }
    /* nearby skulls wander over to watch */
    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      if (c.state === "inside" || c.family) continue;
      if (c.skull && chance(0.45)) {
        leaveQueue(c); releaseArcade(c);
        walkTo(c, a.x0 + rand(8, 28), a.cy + rand(-10, 16), "hang");
        if (chance(0.3)) say(c, pick(["SKULL BOWL!", "Shred it!", "Rattle it!"]), 1.6);
      }
    }
    return true;
  }

  /* ---------- starship ---------- */
  function resetShip() {
    const a = attrById("starship");
    if (!a) { ship = null; return; }
    ship = {
      isShip: true, a: a, x: a.cx, y: a.cy + 2, z: 0, vz: 0,
      phase: "idle", t: rand(8, 18), count: 0, sc: 1, flame: 0, tilt: 0
    };
  }
  function forceStarshipLaunch() {
    const a = attrById("starship");
    if (!a) return false;
    if (!ship) resetShip();
    if (ship.phase === "lift" || ship.phase === "cruise" || ship.phase === "reentry") return true;
    ship.phase = "count"; ship.t = 3.1; ship.count = 3; ship.x = a.cx; ship.y = a.cy + 2; ship.z = 0; ship.vz = 0; ship.tilt = 0;
    if (S.neon && S.neon.starship) setBanner(S.neon.starship, 5);
    logEvent("Starship pad: countdown");
    sfx("ding");
    sayAt(a.cx, a.y0 + 8, "T-3", 1);
    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      if (c.state === "inside" || c.family) continue;
      if (chance(0.4)) {
        leaveQueue(c); releaseArcade(c);
        walkTo(c, a.x0 + rand(6, 20), a.y0 + rand(8, 20), "cheer");
      }
    }
    return true;
  }
  function updateShip(dt) {
    const a = attrById("starship");
    if (!a) { ship = null; return; }
    if (!ship) resetShip();
    ship.a = a;
    const hold = weatherHard();
    ship.t -= dt;
    if (ship.phase === "idle") {
      ship.x = a.cx; ship.y = a.cy + 2; ship.z = 0; ship.flame = Math.max(0, ship.flame - dt);
      if (!hold && ship.t <= 0) forceStarshipLaunch();
      return;
    }
    if (ship.phase === "count") {
      ship.x = a.cx; ship.y = a.cy + 2;
      const n = Math.max(1, Math.ceil(ship.t));
      if (n !== ship.count && n <= 3 && n >= 1) { ship.count = n; sayAt(a.cx, a.y0 + 8, "T-" + n, 0.9); sfx("pop"); }
      ship.flame = 0.2 + 0.2 * Math.sin(time * 12);
      if (hold && weather && weather.kind === "static") {
        if (chance(dt * 2)) { logoGlitch = Math.max(logoGlitch, 0.3); sayAt(a.cx, a.y0 + 8, "HOLD", 0.8); }
        ship.t = Math.max(ship.t, 0.8);
      }
      if (ship.t <= 0) {
        ship.phase = "ignite"; ship.t = 0.7; ship.flame = 1;
        logEvent("Starship — liftoff!");
        sfx("honk");
        puff(a.cx, a.cy + 8, lite ? 10 : 18, 24, 40);
      }
      return;
    }
    if (ship.phase === "ignite") {
      ship.flame = 1;
      ship.z += 8 * dt;
      if (chance(dt * 10)) puff(ship.x + rand(-6, 6), ship.y + 6, 2, 8, 30);
      if (ship.t <= 0) { ship.phase = "lift"; ship.t = 3.2; ship.vz = 40; }
      return;
    }
    if (ship.phase === "lift") {
      ship.vz += 260 * dt; ship.z += ship.vz * dt;
      ship.x += Math.sin(time * 3) * 8 * dt;
      ship.flame = 1;
      if (chance(dt * 8)) puff(ship.x, ship.y, 2, 6, 24);
      if (ship.z > L.hz * 0.55 || ship.t <= 0) { ship.phase = "cruise"; ship.t = 1.6; }
      return;
    }
    if (ship.phase === "cruise") {
      ship.z += 220 * dt; ship.x += 30 * dt; ship.flame = 0.7;
      if (ship.t <= 0 || ship.z > h) { ship.phase = "reentry"; ship.t = 1.8; ship.x = a.cx + rand(-30, 30); ship.z = h * 0.15; ship.vz = 0; ship.flame = 0.15; }
      return;
    }
    if (ship.phase === "reentry") {
      ship.x = lerp(ship.x, a.cx, 0.04);
      ship.z = Math.max(0, ship.z - 180 * dt);
      ship.flame = 0.2;
      if (ship.z <= 2) {
        ship.z = 0; ship.x = a.cx; ship.phase = "idle"; ship.t = rand(16, 32); ship.flame = 0;
        puff(a.cx, a.cy + 6, 8, 16, 20);
        rings.push({ x: a.cx, y: a.cy, r: 6, life: 0.5, max: 0.5, sp: 140 });
        logEvent("Starship is back on the pad");
        sfx("ding");
      }
    }
  }
  function drawStarship(s, t) {
    /* grounded / low ship is y-sorted; high flight is also drawn here when z is modest */
    if (s.z > 140) return;
    paintShip(s, t);
  }
  function paintShip(s, t) {
    if (!s || !S.ship) return;
    const sc = 0.95 * (s.sc || 1);
    const x = s.x, y = s.y - s.z;
    ctx.drawImage(S.shadow, x - 16 * sc, s.y - 4, 32 * sc, 8);
    if (s.flame > 0.05) {
      ctx.globalCompositeOperation = "lighter";
      const fh = 22 * s.flame * (0.8 + 0.4 * Math.sin(t * 30));
      ctx.globalAlpha = 0.7 * s.flame;
      ctx.drawImage(S.glow, x - 14, y + 30 * sc, 28, 36 + fh);
      ctx.fillStyle = YELLOW;
      ctx.beginPath(); ctx.moveTo(x - 5, y + 32 * sc); ctx.lineTo(x + 5, y + 32 * sc); ctx.lineTo(x, y + 32 * sc + fh); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#fff6c8";
      ctx.beginPath(); ctx.moveTo(x - 2.5, y + 32 * sc); ctx.lineTo(x + 2.5, y + 32 * sc); ctx.lineTo(x, y + 32 * sc + fh * 0.6); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.tilt || Math.sin(t * 2) * 0.02 * (s.phase === "lift" ? 2 : 1));
    ctx.drawImage(S.ship, -18 * sc, -48 * sc, 36 * sc, 86 * sc);
    ctx.restore();
    if ((skyNow && skyNow.lights > 0.4) || (weather && weather.kind === "neonrain")) {
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.25;
      ctx.drawImage(S.warm, x - 30, s.a.cy - 8, 60, 20);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    }
  }
  function drawAttractionFx(t, dt) {
    /* bowl neon bloom + weather veils, and a high-flying ship */
    const bowl = attrById("bowl");
    if (bowl) {
      const night = skyNow && skyNow.lights > 0.4;
      const glow = (night ? 0.35 : 0.12) + (weather && weather.kind === "neonrain" ? 0.25 : 0);
      const rw = (bowl.x1 - bowl.x0) * 0.42, rh = (bowl.y1 - bowl.y0) * 0.36;
      if (glow > 0.05) {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = glow * (0.7 + 0.3 * Math.sin(t * 4));
        ctx.strokeStyle = YELLOW; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(bowl.cx, bowl.cy, rw, rh, 0, 0, TAU); ctx.stroke();
        ctx.strokeStyle = "rgba(255,77,138,0.8)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(bowl.cx - rw * 0.85, bowl.cy); ctx.lineTo(bowl.cx + rw * 0.85, bowl.cy); ctx.stroke();
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      }
      if (weather && weather.kind === "heatwave") {
        ctx.fillStyle = "rgba(255,180,40,0.08)";
        ctx.beginPath(); ctx.ellipse(bowl.cx, bowl.cy, rw * 1.1, rh * 1.1, 0, 0, TAU); ctx.fill();
      }
    }
    const pad = attrById("starship");
    if (pad && weatherWet() && chance(dt * 4) && smoke.length < 40) {
      smoke.push({ x: pad.cx + rand(-16, 16), y: pad.cy + rand(-4, 8), r: rand(5, 10), vy: -rand(10, 20), life: 0.8, max: 0.8, a: 0.35 });
    }
    if (ship && ship.z > 140) paintShip(ship, t);
  }

  function updateAttractions(dt) {
    if (!L || !(L.attractions && L.attractions.length)) {
      if (bowlCrew.length || ship) { bowlCrew.length = 0; ship = null; }
      return;
    }
    if (attrById("bowl") && !bowlCrew.length && !weatherHard()) resetBowlCrew();
    if (attrById("starship") && !ship) resetShip();
    updateSkaters(dt);
    updateShip(dt);
    /* cheap: send a toast or skull to hang at the attractions now and then */
    if (chance(dt * 0.15) && !weatherHard()) {
      const a = chance(0.5) ? attrById("bowl") : attrById("starship");
      const c = pick(citizens);
      if (a && c && c.state !== "inside" && !c.family && (c.state === "idle" || c.goal === "wander")) {
        walkTo(c, a.x0 + 12 + rand(0, 16), a.cy + rand(-8, 12), "hang");
      }
    }
  }
  function attractionObjs(list) {
    for (let i = 0; i < bowlCrew.length; i++) { const s = bowlCrew[i]; s.sortY = s.y; s.isSkater = true; list.push(s); }
    if (ship && ship.z <= 140) { ship.sortY = ship.y + 6; ship.isShip = true; list.push(ship); }
  }
  function tapAttraction(x, y) {
    const a = inAttraction(x, y, 4);
    if (!a) return false;
    if (a.id === "bowl") { forceBowlSession(); burst(x, y, 14, "#ff4d8a"); return true; }
    if (a.id === "starship") { forceStarshipLaunch(); burst(x, y, 14, YELLOW); return true; }
    return false;
  }

  const _decideAttr = decide;
  decide = function (c) {
    if (!c.family && L && L.attractions && L.attractions.length && !weatherHard()) {
      const r = Math.random();
      if (r < 0.1) {
        const a = attrById(c.skull ? "bowl" : (chance(0.5) ? "bowl" : "starship"));
        if (a) { walkTo(c, a.x0 + rand(8, 24), a.cy + rand(-12, 14), c.skull && a.id === "bowl" ? "hang" : "cheer"); return; }
      }
    }
    _decideAttr(c);
  };

  const _buildWorldAttr = buildWorld;
  buildWorld = function () {
    _buildWorldAttr();
    resetBowlCrew();
    resetShip();
  };

  /* ---------- audio: radio analyser + ambient synth (off by default) ---------- */
  const FALLBACK_TRACKS = [
    { id: "9ce7aece-669c-4791-bdd2-ff7ccf2d44a3", title: "Four Handles, One Toaster", by: "TherapyToaster", audio: "https://cdn1.suno.ai/9ce7aece-669c-4791-bdd2-ff7ccf2d44a3.mp4" },
    { id: "fe6d232e-248e-4ae7-9b90-e95d844c60a4", title: "Therapy Toaster", by: "TherapyToaster", audio: "https://cdn1.suno.ai/fe6d232e-248e-4ae7-9b90-e95d844c60a4.mp4" },
    { id: "8e1e4a48-c646-488f-8bf1-e1072dd63411", title: "Zero Skulls", by: "TherapyToaster", audio: "https://cdn1.suno.ai/8e1e4a48-c646-488f-8bf1-e1072dd63411.mp4" },
    { id: "84fd6396-19c8-4f32-b16f-384a0d306c17", title: "Little Headlights", by: "TherapyToaster", audio: "https://cdn1.suno.ai/84fd6396-19c8-4f32-b16f-384a0d306c17.mp4" },
    { id: "5ce09690-4c09-4053-b237-c96f4a3e8d4e", title: "Keep Moving, Keep Breathing", by: "TherapyToaster", audio: "https://cdn1.suno.ai/5ce09690-4c09-4053-b237-c96f4a3e8d4e.mp4" }
  ];
  let tracks = [], trackIndex = 0, audio = null, radioOn = false;
  let actx = null, analyser = null, mediaSrc = null, noAnalyser = false, zeroT = 0, lastCT = 0;
  let amb = null, soundOn = false;
  let bassAvg = 0.2, beatCool = 0;
  function ensureCtx() {
    if (actx) { if (actx.state === "suspended") actx.resume().catch(function () {}); return actx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { actx = new AC(); } catch (e) { actx = null; }
    return actx;
  }
  function hookAnalyser(a) {
    if (noAnalyser || mediaSrc || !ensureCtx()) return;
    try {
      mediaSrc = actx.createMediaElementSource(a);
      analyser = actx.createAnalyser(); analyser.fftSize = 256; analyser.smoothingTimeConstant = 0.72;
      mediaSrc.connect(analyser); analyser.connect(actx.destination);
      bins = new Uint8Array(analyser.frequencyBinCount);
    } catch (e) { mediaSrc = null; analyser = null; noAnalyser = true; }
  }
  function updateAudioLevels(dt) {
    beatCool -= dt; beat = Math.max(0, beat - dt * 3);
    if (radioOn && analyser && bins) {
      analyser.getByteFrequencyData(bins);
      let s = 0, all = 0;
      for (let i = 1; i < 7; i++) s += bins[i];
      for (let i = 0; i < bins.length; i++) all += bins[i];
      bass = s / (6 * 255);
      lvl = lerp(lvl, all / (bins.length * 255) * 2.2, 0.3);
      bassAvg = lerp(bassAvg, bass, 0.04);
      if (bass > bassAvg * 1.18 && bass > 0.3 && beatCool <= 0) { onBeat(); }
      /* tainted/silent media guard: data stays zero while the track advances */
      if (all === 0 && audio && !audio.paused && audio.currentTime > lastCT) { zeroT += dt; if (zeroT > 4) fallbackPlainAudio(); } else zeroT = 0;
      if (audio) lastCT = audio.currentTime;
    } else if (radioOn) {
      /* no analyser: fake a groove so the tower still pulses */
      const ph = time * 2.1 * Math.PI;
      lvl = lerp(lvl, 0.35 + 0.25 * Math.abs(Math.sin(ph)), 0.2);
      if (beatCool <= 0 && Math.sin(ph) > 0.95) onBeat();
    } else {
      lvl = lerp(lvl, party > 0 ? 0.3 * party : 0, 0.05);
      if (party > 0.3 && beatCool <= 0 && Math.sin(time * 8) > 0.97) onBeat();
    }
  }
  function onBeat() {
    beat = 1; beatCool = 0.28;
    const ra = byId("radio");
    if (ra) { ra.flash = 1; rings.push({ x: ra.x, y: ra.by - 257 * ra.k, r: 6, life: 0.9, max: 0.9, sp: 160, flat: false }); }
    if (chance(0.35)) { const b = pick(buildings); b.flash = 0.8; }
    if (party > 0.2 && soundOn && !radioOn) sfx("kick");
  }
  let radioGen = 0, radioTimer = 0, radioFrame = null, radioDock = null, radioMode = "", radioSkips = 0;
  function clearRadioTimer() { if (radioTimer) { clearTimeout(radioTimer); radioTimer = 0; } }
  function sunoEmbedId(t) {
    if (!t) return "";
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    try {
      if (t.suno) {
        const u = new URL(t.suno);
        if (u.hostname === "suno.com" || u.hostname === "www.suno.com") {
          const m = u.pathname.match(/^\/(?:song|embed)\/([a-zA-Z0-9-]+)\/?$/);
          if (m) return m[1];
        }
      }
      if (t.audio) {
        const u = new URL(t.audio, location.href);
        if (u.hostname === "suno.ai" || /\.suno\.ai$/.test(u.hostname)) {
          if (t.id && uuid.test(String(t.id))) return String(t.id);
          const m = u.pathname.match(/^\/([a-zA-Z0-9-]+)\.(?:mp3|mp4|m4a|wav)$/);
          if (m && uuid.test(m[1])) return m[1];
        }
      }
    } catch (e) {}
    return "";
  }
  function releaseRadioSources() {
    clearRadioTimer();
    if (audio) {
      const a = audio; audio = null;
      try { a.pause(); a.removeAttribute("src"); a.load(); } catch (e) {}
    }
    if (mediaSrc) { try { mediaSrc.disconnect(); } catch (e) {} }
    if (analyser) { try { analyser.disconnect(); } catch (e) {} }
    mediaSrc = null; analyser = null; bins = null; zeroT = 0; lastCT = 0;
    if (radioFrame) {
      const f = radioFrame; radioFrame = null;
      try { f.src = "about:blank"; } catch (e) {}
      f.remove();
    }
  }
  function loadTracks() {
    tracks = FALLBACK_TRACKS.slice();
    return fetch(TRACKS_SRC, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (j && j.tracks && j.tracks.length) {
        const prev = radioOn ? currentTrack() : null;
        tracks = j.tracks;
        if (prev) {
          let ix = -1;
          for (let i = 0; i < tracks.length; i++) if (tracks[i].id === prev.id) { ix = i; break; }
          if (ix >= 0) trackIndex = ix;
          else { tracks = [prev].concat(tracks); trackIndex = 0; }
        }
        if (radioOn) renderRadioDock();
      }
    }).catch(function () {});
  }
  function currentTrack() { return tracks[trackIndex] || FALLBACK_TRACKS[0]; }
  function announceRadio(auto) {
    const t = currentTrack();
    radioOn = true;
    if (elRadio) { elRadio.classList.add("on"); elRadio.setAttribute("aria-pressed", "true"); elRadio.textContent = "■ Radio"; elRadio.setAttribute("aria-label", "Turn Toaster Radio off"); }
    if (elNow) elNow.textContent = t.title + " · " + (t.by || "TherapyToaster");
    if (!auto) {
      logEvent("Toaster Radio: " + t.title);
      for (let i = 0; i < 5; i++) { const c = pick(citizens); if (c && c.state !== "inside" && !c.family) { const p = danceSpot(); walkTo(c, p.x, p.y, "dance"); leaveQueue(c); releaseArcade(c); } }
    }
    ambGain();
  }
  function createRadioDock() {
    if (radioDock) return radioDock;
    if (!document.getElementById("town-radio-style")) {
      const st = document.createElement("style"); st.id = "town-radio-style";
      st.textContent =
        "#town-radio{position:fixed;z-index:5;top:76px;left:14px;width:440px;max-width:calc(100vw - 16px);max-height:calc(100vh - 160px);overflow:auto;box-sizing:border-box;padding:10px;background:#000;color:#FFD400;border:1px solid #FFD400;border-radius:8px;box-shadow:0 0 18px rgba(255,212,0,.22),0 10px 28px rgba(0,0,0,.65);font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;pointer-events:auto;user-select:none;touch-action:manipulation}" +
        "#town-radio *{box-sizing:border-box}" +
        "#town-radio .tr-head,#town-radio .tr-controls{display:flex;align-items:center;gap:6px}" +
        "#town-radio .tr-head{justify-content:space-between;margin-bottom:8px;min-height:26px}" +
        "#town-radio .tr-brand{display:flex;align-items:center;gap:7px;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}" +
        "#town-radio .tr-dot{width:7px;height:7px;border-radius:50%;background:#FFD400;box-shadow:0 0 8px #FFD400}" +
        "#town-radio button,#town-radio select{font-family:inherit;color:#FFD400;background:#000;border:1px solid rgba(255,212,0,.6);border-radius:4px;cursor:pointer;margin:0;touch-action:manipulation}" +
        "#town-radio button{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:32px;height:32px;padding:0;font-size:18px;line-height:1}" +
        "#town-radio .tr-close{width:26px;height:26px;font-size:17px}" +
        "#town-radio button:hover,#town-radio button:focus-visible{background:#FFD400;color:#000;outline:none}" +
        "#town-radio select{flex:1 1 auto;min-width:0;width:100%;height:32px;padding:0 7px;font-size:12px;font-weight:700;text-overflow:ellipsis;color-scheme:dark}" +
        "#town-radio select:focus-visible{outline:2px solid #FFD400;outline-offset:1px}" +
        "#town-radio option{background:#000;color:#FFD400}" +
        "#town-radio .tr-status{margin-top:7px;font-size:10px;line-height:1.4;letter-spacing:.02em;color:#FFD400}" +
        "#town-radio .tr-frame{margin-top:8px}" +
        "#town-radio .tr-frame:empty{display:none}" +
        "#town-radio iframe{display:block;width:100%;height:200px;border:1px solid rgba(255,212,0,.35);border-radius:6px;background:#000}" +
        "@media(max-width:700px){#town-radio{top:80px;left:8px;right:8px;width:auto;max-width:none;padding:8px;max-height:calc(100vh - 330px)}#town-radio .tr-head{margin-bottom:6px}#town-radio select{font-size:12px;height:36px}#town-radio .tr-controls button{width:36px;height:36px}#town-radio iframe{height:210px}}" +
        "@media(max-height:500px){#town-radio{top:8px;max-height:calc(100vh - 80px)}}" +
        "body.town-radio-on #hint{opacity:0}" +
        "@media(max-width:700px){body.town-radio-on #log{top:var(--town-radio-log-top,330px)}}";
      document.head.appendChild(st);
    }
    const d = document.createElement("section");
    d.id = "town-radio"; d.setAttribute("aria-label", "Toaster Radio");
    d.innerHTML = '<div class="tr-head"><div class="tr-brand"><span class="tr-dot" aria-hidden="true"></span>Toaster Radio <span class="tr-count"></span></div><button class="tr-close" type="button" aria-label="Turn radio off" title="Turn radio off">×</button></div>' +
      '<div class="tr-controls"><button class="tr-prev" type="button" aria-label="Previous track" title="Previous track">‹</button><select class="tr-pick" aria-label="Choose a radio track"></select><button class="tr-next" type="button" aria-label="Next track" title="Next track">›</button></div>' +
      '<div class="tr-frame"></div><div class="tr-status" role="status" aria-live="polite"></div>';
    d.querySelector(".tr-close").addEventListener("click", function () { stopRadio(); if (elRadio) elRadio.focus({ preventScroll: true }); });
    d.querySelector(".tr-prev").addEventListener("click", function () { shiftRadio(-1); });
    d.querySelector(".tr-next").addEventListener("click", function () { shiftRadio(1); });
    d.querySelector(".tr-pick").addEventListener("change", function (e) {
      const i = Number(e.target.value);
      if (!radioOn || !Number.isInteger(i) || i < 0 || i >= tracks.length) return;
      radioSkips = 0; trackIndex = i; playTrack(true);
    });
    ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchmove", "touchend", "click", "dblclick", "wheel", "keydown", "keyup", "contextmenu"].forEach(function (name) {
      d.addEventListener(name, function (e) {
        e.stopPropagation();
        if (name === "keydown" && e.key === "Escape") { stopRadio(); if (elRadio) elRadio.focus({ preventScroll: true }); }
      }, { passive: name === "touchmove" || name === "wheel" });
    });
    document.body.appendChild(d);
    document.body.classList.add("town-radio-on");
    radioDock = d;
    if (window.ResizeObserver) {
      const hud = document.getElementById("hud");
      const ro = new ResizeObserver(function () {
        if (radioDock !== d) { ro.disconnect(); return; }
        if (window.innerHeight > 500 && hud) d.style.top = Math.ceil(hud.getBoundingClientRect().bottom + 10) + "px";
        else d.style.removeProperty("top");
        document.body.style.setProperty("--town-radio-log-top", Math.ceil(d.getBoundingClientRect().bottom + 8) + "px");
      });
      ro.observe(d);
      if (hud) ro.observe(hud);
    }
    return d;
  }
  function renderRadioDock() {
    if (!radioOn) return;
    const d = createRadioDock(), t = currentTrack();
    const sel = d.querySelector(".tr-pick");
    const sig = tracks.map(function (x) { return x.id + ":" + x.title; }).join("|");
    if (sel._sig !== sig) {
      sel.textContent = "";
      tracks.forEach(function (x, i) {
        const o = document.createElement("option"); o.value = String(i);
        o.textContent = x.title; sel.appendChild(o);
      });
      sel._sig = sig;
    }
    sel.value = String(trackIndex);
    sel.title = t.title + " · " + (t.by || "TherapyToaster");
    d.querySelector(".tr-count").textContent = "· " + (trackIndex + 1) + "/" + tracks.length;
    d.querySelector(".tr-status").textContent = radioMode === "embed" ? "Press ▶ in Suno to listen · " + (t.by || "TherapyToaster") :
      radioMode === "direct" ? "Now playing · " + (t.by || "TherapyToaster") : "Tuning in…";
  }
  function ensureAudio() {
    if (audio) return audio;
    const a = new Audio(); audio = a;
    const gen = radioGen;
    a.preload = "none";
    if (!noAnalyser) a.crossOrigin = "anonymous";
    const valid = function () { return radioOn && gen === radioGen && audio === a; };
    a.addEventListener("ended", function () { if (!valid()) return; radioSkips = 0; shiftRadio(1); });
    a.addEventListener("error", function () { if (!valid()) return; directRadioFailed(); });
    a.addEventListener("playing", function () {
      if (!valid()) return;
      clearRadioTimer(); radioSkips = 0;
      radioMode = "direct";
      announceRadio(radioAnnounced);
      radioAnnounced = true;
      renderRadioDock();
    });
    a.addEventListener("waiting", function () { if (valid() && !radioTimer) armRadioTimer(radioMode === "direct" ? 10000 : 6000); });
    a.addEventListener("timeupdate", function () { if (valid() && radioMode === "direct" && !a.paused) clearRadioTimer(); });
    return a;
  }
  let radioAnnounced = false;
  function fallbackPlainAudio() {
    if (!radioOn || !audio || radioMode === "embed") return;
    noAnalyser = true; zeroT = 0;
    const t = audio.currentTime;
    releaseRadioSources();
    const a = ensureAudio(); a.src = currentTrack().audio;
    a.addEventListener("loadedmetadata", function once() { a.removeEventListener("loadedmetadata", once); if (audio === a) { try { a.currentTime = t; } catch (e) {} } });
    startDirectRadio(a);
  }
  function armRadioTimer(ms) {
    clearRadioTimer();
    const gen = radioGen;
    radioTimer = setTimeout(function () {
      radioTimer = 0;
      if (!radioOn || gen !== radioGen || !audio) return;
      if (hidden) return;
      directRadioFailed();
    }, ms);
  }
  function startDirectRadio(a) {
    const gen = radioGen;
    armRadioTimer(6000);
    const fail = function () { if (radioOn && gen === radioGen && audio === a) directRadioFailed(); };
    try {
      const p = a.play();
      if (p && p.catch) p.catch(function (e) {
        if (hidden && e && e.name === "AbortError") return;
        fail();
      });
    } catch (e) { fail(); }
  }
  function directRadioFailed() {
    if (!radioOn) return;
    const t = currentTrack(), id = sunoEmbedId(t);
    releaseRadioSources();
    if (id) {
      radioMode = "embed"; radioSkips = 0;
      announceRadio(radioAnnounced); radioAnnounced = true;
      const d = createRadioDock();
      const f = document.createElement("iframe");
      f.title = "Suno player — " + t.title;
      f.allow = "autoplay; encrypted-media";
      f.src = "https://suno.com/embed/" + encodeURIComponent(id);
      radioFrame = f;
      d.querySelector(".tr-frame").appendChild(f);
      renderRadioDock();
      return;
    }
    radioSkips++;
    if (radioSkips < tracks.length) {
      logEvent("Radio skipped a track");
      trackIndex = (trackIndex + 1) % tracks.length;
      playTrack(true);
    } else {
      stopRadio(); logEvent("Radio is unavailable right now");
    }
  }
  function shiftRadio(delta) {
    if (!radioOn || !tracks.length) return;
    radioSkips = 0;
    trackIndex = (trackIndex + delta + tracks.length) % tracks.length;
    playTrack(true);
  }
  function playTrack(auto) {
    if (!tracks.length) tracks = FALLBACK_TRACKS.slice();
    const t = currentTrack(); if (!t) return;
    radioGen++;
    releaseRadioSources();
    radioOn = true; radioMode = "loading";
    if (!auto) radioAnnounced = false;
    else radioAnnounced = true;
    if (elRadio) { elRadio.classList.add("on"); elRadio.setAttribute("aria-pressed", "true"); elRadio.textContent = "■ Radio"; elRadio.setAttribute("aria-label", "Turn Toaster Radio off"); }
    if (elNow) elNow.textContent = t.title + " · " + (t.by || "TherapyToaster");
    renderRadioDock(); ambGain();
    if (!t.audio) { directRadioFailed(); return; }
    const a = ensureAudio();
    if (!noAnalyser) hookAnalyser(a);
    try { a.src = t.audio; } catch (e) { directRadioFailed(); return; }
    startDirectRadio(a);
  }
  function stopRadio() {
    radioGen++; radioOn = false; radioMode = ""; radioSkips = 0; radioAnnounced = false;
    releaseRadioSources();
    if (radioDock) { radioDock.remove(); radioDock = null; }
    document.body.classList.remove("town-radio-on");
    document.body.style.removeProperty("--town-radio-log-top");
    if (elRadio) { elRadio.classList.remove("on"); elRadio.setAttribute("aria-pressed", "false"); elRadio.textContent = "▶ Radio"; elRadio.setAttribute("aria-label", "Turn Toaster Radio on"); }
    if (elNow) elNow.textContent = "";
    ambGain();
  }
  function toggleRadio() {
    if (radioOn) { stopRadio(); return; }
    ensureCtx();
    if (!tracks.length) tracks = FALLBACK_TRACKS.slice();
    playTrack(false);
  }
  if (elRadio) elRadio.addEventListener("click", function (e) { e.stopPropagation(); toggleRadio(); });

  function noiseBuffer(c, secs, brown) {
    const len = Math.floor(c.sampleRate * secs), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let lastv = 0;
    for (let i = 0; i < len; i++) { const wv = Math.random() * 2 - 1; if (brown) { lastv = (lastv + 0.02 * wv) / 1.02; d[i] = lastv * 3.5; } else d[i] = wv; }
    return buf;
  }
  function startAmbient() {
    const c = ensureCtx(); if (!c) return false;
    if (amb) return true;
    const master = c.createGain(); master.gain.value = 0; master.connect(c.destination);
    const nb = c.createBufferSource(); nb.buffer = noiseBuffer(c, 3, true); nb.loop = true;
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420;
    const hum = c.createGain(); hum.gain.value = 0.5;
    nb.connect(lp); lp.connect(hum); hum.connect(master);
    const wn = c.createBufferSource(); wn.buffer = noiseBuffer(c, 2, false); wn.loop = true;
    const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1500;
    const rainG = c.createGain(); rainG.gain.value = 0;
    wn.connect(hp); hp.connect(rainG); rainG.connect(master);
    const o1 = c.createOscillator(); o1.type = "sine"; o1.frequency.value = 55;
    const o2 = c.createOscillator(); o2.type = "triangle"; o2.frequency.value = 82.4;
    const dg = c.createGain(); dg.gain.value = 0.05;
    o1.connect(dg); o2.connect(dg); dg.connect(master);
    nb.start(); wn.start(); o1.start(); o2.start();
    amb = { master: master, rainG: rainG, next: 0 };
    ambGain();
    return true;
  }
  function ambGain() {
    if (!amb || !actx) return;
    const v = soundOn ? (radioOn ? 0.12 : 0.32) : 0;
    amb.master.gain.setTargetAtTime(v, actx.currentTime, 0.4);
  }
  function updateAmbient(dt) {
    if (!amb || !soundOn) return;
    amb.rainG.gain.setTargetAtTime(weather.kind === "rain" ? 0.35 : 0, actx.currentTime, 0.8);
    amb.next -= dt;
    if (amb.next <= 0) { amb.next = rand(0.25, 1.1) / shiftNow.busy; sfx("chatter"); }
  }
  function tone(type, f0, f1, dur, vol, delay) {
    const c = actx; const t0 = c.currentTime + (delay || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t0); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(amb.master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function sfx(name) {
    if (!soundOn || !amb || !actx) return;
    try {
      if (name === "chatter") { const f = rand(500, 1300); tone("sine", f, f * rand(0.8, 1.3), rand(0.05, 0.12), 0.04); if (chance(0.5)) tone("sine", f * 1.2, f, 0.07, 0.03, 0.09); }
      else if (name === "pop") tone("triangle", 600, 1400, 0.12, 0.25);
      else if (name === "hi5") { tone("square", 1800, 1200, 0.05, 0.12); tone("sine", 2400, 0, 0.1, 0.1, 0.03); }
      else if (name === "fight") { for (let i = 0; i < 4; i++) tone("square", rand(120, 260), rand(80, 120), 0.08, 0.08, i * 0.09); }
      else if (name === "honk") { tone("sawtooth", 233, 0, 0.22, 0.08); tone("sawtooth", 294, 0, 0.22, 0.06); }
      else if (name === "heart") { [523, 659, 784, 1047].forEach(function (f, i) { tone("sine", f, 0, 0.5, 0.14, i * 0.12); }); }
      else if (name === "ding") tone("sine", 1320, 0, 0.9, 0.16);
      else if (name === "glitch") { for (let i = 0; i < 8; i++) tone("square", rand(80, 2000), rand(80, 2000), 0.05, 0.07, i * 0.06); }
      else if (name === "kick") tone("sine", 150, 45, 0.25, 0.4);
      else if (name === "crumb") tone("triangle", rand(900, 1500), 0, 0.06, 0.08);
    } catch (e) {}
  }
  function toggleSound() {
    soundOn = !soundOn;
    if (soundOn) { if (!startAmbient()) { soundOn = false; return; } ensureCtx(); logEvent("Town sounds on"); }
    ambGain();
    if (elSound) { elSound.classList.toggle("on", soundOn); elSound.setAttribute("aria-pressed", soundOn ? "true" : "false"); elSound.textContent = soundOn ? "♪ Sound on" : "♪ Sound"; }
  }
  if (elSound) elSound.addEventListener("click", function (e) { e.stopPropagation(); toggleSound(); });

  /* ---------- Twitter ticker (visible label: Twitter) ---------- */
  let feed = { posts: [], handle: "@TherapyToaster" }, lastPostId = null;
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function cleanPost(p) {
    const text = String((p && (p.text || p.full_text)) || "").replace(/https:\/\/t\.co\/\S+/g, "").replace(/\s+/g, " ").trim();
    return { id: String((p && (p.id || p.id_str)) || ""), text: text };
  }
  function normalizeFeed(j) {
    const posts = ((j && j.posts) || []).map(cleanPost).filter(function (p) { return p.text; });
    posts.sort(function (a, b) { return (parseInt(b.id, 10) || 0) - (parseInt(a.id, 10) || 0); });
    return { handle: "@" + (((j && j.user && j.user.username) || (j && j.handle) || "TherapyToaster").replace(/^@/, "")), posts: posts };
  }
  function refreshTicker() {
    const posts = feed.posts || [], handle = feed.handle || "@TherapyToaster";
    if (!posts.length) { elTrack.textContent = "Twitter · " + handle + " · feed warming up…"; return; }
    const bits = [];
    for (let r = 0; r < 3; r++) for (let i = 0; i < posts.length; i++) bits.push("<b>Twitter</b> " + handle + "  —  " + escapeHtml(posts[i].text));
    elTrack.innerHTML = bits.join("<span class='dot'>●</span>");
    requestAnimationFrame(function () { var px = elTrack.scrollWidth || 4000; elTrack.style.animationDuration = Math.max(40, px / 55).toFixed(1) + "s"; });
  }
  function broadcastPulse() {
    logoPulse = 1;
    const r = logoRect();
    rings.push({ x: w / 2, y: r.y + r.h, r: 20, life: 1.4, max: 1.4, sp: 260 });
    for (let i = 0; i < citizens.length; i++) { const c = citizens[i]; if (c.state !== "inside" && c.z === 0 && chance(0.5)) c.vz = 150 * c.sc; }
    const c = pick(citizens); if (c && c.state !== "inside") say(c, "New post on Twitter!", 2.4, true);
  }
  function applyFeed(j) {
    const next = normalizeFeed(j); if (!next.posts.length) return false;
    const newest = next.posts[0].id, isNew = lastPostId && newest && newest !== lastPostId;
    feed = next; refreshTicker();
    if (isNew) { broadcastPulse(); logEvent("New post on Twitter"); }
    lastPostId = newest; return true;
  }
  function fetchJson(url) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 5000) : null;
    return fetch(url, { cache: "no-store", signal: ctrl ? ctrl.signal : undefined }).then(function (r) { if (timer) clearTimeout(timer); if (!r.ok) throw new Error("bad"); return r.json(); })
      .catch(function (err) { if (timer) clearTimeout(timer); throw err; });
  }
  function loadFeed() {
    if (window.TT_TOWN_FEED && window.TT_TOWN_FEED.posts) { applyFeed(window.TT_TOWN_FEED); return Promise.resolve(); }
    const urls = (Q.get("localfeed") === "1" ? [] : FEED_PUBLIC).concat([FEED_LOCAL]);
    let chain = Promise.reject();
    urls.forEach(function (u) { chain = chain.catch(function () { return fetchJson(u).then(function (j) { if (!applyFeed(j)) throw new Error("empty"); }); }); });
    return chain.catch(function () { applyFeed({ handle: "@TherapyToaster", posts: [{ id: "0", text: "Stay toasty, Toaster Town." }] }); });
  }

  /* ---------- visits ---------- */
  let visits = 1;
  function loadVisits() {
    let siteVisits = null;
    try { const s = JSON.parse(localStorage.getItem("ttdgStreak") || "null"); if (s && typeof s.visits === "number" && s.visits > 0) siteVisits = s.visits; } catch (e) {}
    try { const n = parseInt(localStorage.getItem("tt-town-visits") || "0", 10) || 0; visits = n + 1; localStorage.setItem("tt-town-visits", String(visits)); } catch (e) { visits = 1; }
    elVisits.textContent = siteVisits ? "Visits " + siteVisits : "Visit " + visits;
  }

  /* ---------- log / hint ---------- */
  function logEvent(text) {
    if (!elLog) return;
    const el = document.createElement("div"); el.className = "msg"; el.textContent = text;
    elLog.appendChild(el);
    while (elLog.children.length > (isMobile || vw < 700 ? 2 : 3)) elLog.removeChild(elLog.firstChild);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 5200);
  }
  function fadeHint() { if (hintFaded) return; hintFaded = true; if (elHint) elHint.classList.add("fade"); }
  setTimeout(fadeHint, 14000);

  /* ---------- input ---------- */
  let pointerDown = false, downX = 0, downY = 0, dragged = false, downPlace = null, hoverPlace = null, lastSprinkle = 0;
  function placeAt(x, y) {
    for (let i = 0; i < places.length; i++) { const p = places[i]; if (x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h) return p; }
    return null;
  }
  function openPlace(href) { fadeHint(); try { window.top.location.href = href; } catch (e) { window.location.href = href; } }
  function citizenAt(x, y) {
    let best = null, bd = 1e9;
    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i]; if (c.state === "inside") continue;
      const cx = c.x, cy = c.y - 22 * c.sc - c.z;
      const d = dist(x, y, cx, cy); if (d < 22 * c.sc + 6 && d < bd) { bd = d; best = c; }
    }
    return best;
  }
  function buildingAt(x, y) {
    for (let i = 0; i < buildings.length; i++) { const b = buildings[i]; if (x >= b.x0 && x <= b.x1 && y >= b.by - b.spec.top * b.k && y <= b.by + 4) return b; }
    return null;
  }
  let famCool = 0;
  function tapAt(x, y) {
    fadeHint();
    const st = starAt(x, y);
    if (st) { tapStar(st); return; }
    const tk = truckAt(x, y);
    if (tk) { tapTruck(tk); return; }
    const c = citizenAt(x, y);
    if (c) {
      if (c.z === 0) c.vz = 230 * c.sc; c.spin = 1;
      say(c, c.family && c.type === "dad" ? "Hooah! Dad of 4!" : c.family && c.type === "mom" ? "Hi! I'm his One of a Kind" : pick(c.skull ? ["Rattle!", "Boo!", "Bone-jour!", "Ow, my skull"] : LINES.tap), 1.8, true);
      burst(x, y, 12, c.type === "golden" ? "#fff" : YELLOW); sfx("pop");
      if (c.type === "golden") { for (let i = 0; i < 10; i++) dropCrumb(c.x + rand(-30, 30), c.y + rand(-10, 10), rand(30, 80), rand(100, 200)); }
      return;
    }
    const r = logoRect();
    if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) { logoGlitch = 1; logoPulse = 1; if (holoT <= 0) holoT = 3; sfx("glitch"); return; }
    const b = buildingAt(x, y);
    if (b) {
      if (b.id === "hq") { toasterPop(); return; }
      if (b.id === "home") { if (!fam && time > famCool) { famCool = time + 25; startFamily(chance(0.5)); } else { b.flash = 1; } return; }
      if (b.id === "vet") {
        b.flash = 1;
        for (let i = 0; i < citizens.length; i++) { const o = citizens[i]; if (o.state !== "inside" && !o.family && dist(o.x, o.y, b.doorX, b.doorY) < 220 && (o.state === "idle" || o.state === "walk")) { o.state = "salute"; o.timer = 2; } }
        sayAt(b.doorX, b.y0 - 10, "HOOAH!", 1.8); sfx("hi5"); return;
      }
    }
    if (typeof tapAttraction === "function" && tapAttraction(x, y)) return;
    if (y < L.hz) { spawnShootingStar(); rings.push({ x: x, y: y, r: 4, life: 0.6, max: 0.6, sp: 120, flat: false }); return; }
    sprinkleAt(x, y, 7); sfx("crumb");
    rings.push({ x: x, y: y, r: 6, life: 0.7, max: 0.7, sp: 200 });
    for (let i = 0; i < citizens.length; i++) { const o = citizens[i]; if (o.state !== "inside" && o.z === 0 && dist(o.x, o.y, x, y) < 90) o.vz = 120 * o.sc; }
  }
  function eventPos(e) {
    const r = canvas.getBoundingClientRect();
    const src = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
    const sx = src.clientX - r.left, sy = src.clientY - r.top;
    return camMode ? toWorld(sx, sy) : { x: sx, y: sy };
  }
  function movePointer(p) {
    if (Math.abs(p.x - pointer.x) + Math.abs(p.y - pointer.y) > 6) { pointer.still = 0; pointer.lastMove = time; }
    pointer.x = p.x; pointer.y = p.y; pointer.on = true;
    if (!camMode) parTarget = clamp((p.x / Math.max(1, w)) * 2 - 1, -1, 1);
  }
  function onDown(e) {
    e.preventDefault();
    const p = eventPos(e); movePointer(p); pointer.lastMove = time;
    pointerDown = true; dragged = false; downX = p.x; downY = p.y;
    downPlace = placeAt(p.x, p.y); hoverPlace = downPlace;
  }
  function onMove(e) {
    const p = eventPos(e); movePointer(p);
    if (!pointerDown) { hoverPlace = placeAt(p.x, p.y); hoverStar = hoverPlace ? null : starAt(p.x, p.y); }
    else if (Math.hypot(p.x - downX, p.y - downY) > 12) dragged = true;
  }
  function onUp(e) {
    if (!pointerDown) return;
    pointerDown = false;
    if (downPlace && !dragged) openPlace(downPlace.href);
    else if (!dragged) tapAt(downX, downY);
    downPlace = null;
    if (e && e.changedTouches) { hoverPlace = null; } else hoverPlace = placeAt(pointer.x, pointer.y);
  }
  /* v7 touch camera: 1 finger = tap or pan, 2 fingers = pinch zoom about the midpoint (+pan),
     double-tap = toggle zoom. Taps still reach tapAt()/places exactly like before. */
  const TCH = { mode: 0, sx: 0, sy: 0, lx: 0, ly: 0, lt: 0, moved: false, d0: 1, z0: 1, fx: 0, fy: 0, lastTapT: 0, lastTapX: 0, lastTapY: 0, lastMouse: 0 };
  function scrPos(t) { const r = canvas.getBoundingClientRect(); return { x: t.clientX - r.left, y: t.clientY - r.top }; }
  function pinchInfo(e) {
    const a = scrPos(e.touches[0]), b = scrPos(e.touches[1]);
    return { d: Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  }
  function startPinch(e) {
    const p = pinchInfo(e);
    cam.anim = null; cam.vx = cam.vy = 0;
    TCH.mode = 2; TCH.d0 = p.d; TCH.z0 = cam.z;
    TCH.fx = cam.x + p.mx / cam.z; TCH.fy = cam.y + p.my / cam.z;
    pointerDown = false; dragged = true; downPlace = null; hoverPlace = null;
    fadeHint();
  }
  function tStart(e) {
    if (!camMode) { onDown(e); return; }
    TCH.lastMouse = performance.now();
    if (e.touches.length >= 2) { startPinch(e); if (e.cancelable) e.preventDefault(); return; }
    const sp = scrPos(e.touches[0]);
    cam.anim = null; cam.vx = cam.vy = 0;
    TCH.mode = 1; TCH.moved = false; TCH.sx = TCH.lx = sp.x; TCH.sy = TCH.ly = sp.y; TCH.lt = performance.now();
    const p = toWorld(sp.x, sp.y); movePointer(p); pointer.lastMove = time;
    pointerDown = true; dragged = false; downX = p.x; downY = p.y;
    downPlace = placeAt(p.x, p.y); hoverPlace = downPlace;
    /* no preventDefault here: with touch-action:pan-y the page can still scroll vertically */
    if (cam.touchAction === "none" && e.cancelable) e.preventDefault();
  }
  function tMove(e) {
    if (!camMode) { if (pointerDown) e.preventDefault(); onMove(e); return; }
    TCH.lastMouse = performance.now();
    if (TCH.mode === 2 && e.touches.length >= 2) {
      const p = pinchInfo(e);
      const z = clamp(TCH.z0 * p.d / TCH.d0, cam.zMin * 0.98, cam.zMax * 1.02);
      cam.z = z; cam.x = TCH.fx - p.mx / z; cam.y = TCH.fy - p.my / z;
      camClamp();
      if (e.cancelable) e.preventDefault();
      return;
    }
    if (e.touches.length >= 2) { startPinch(e); if (e.cancelable) e.preventDefault(); return; }
    if (TCH.mode !== 1) return;
    const sp = scrPos(e.touches[0]);
    const now = performance.now();
    if (!TCH.moved && Math.hypot(sp.x - TCH.sx, sp.y - TCH.sy) > 10) {
      /* world fits vertically (touch-action:pan-y): a mostly-vertical swipe belongs to the page, hand it over */
      if (cam.touchAction === "pan-y" && Math.abs(sp.y - TCH.sy) > Math.abs(sp.x - TCH.sx)) {
        TCH.mode = 0; pointerDown = false; dragged = true; downPlace = null; hoverPlace = null; return;
      }
      TCH.moved = true; dragged = true; downPlace = null; hoverPlace = null;
    }
    if (TCH.moved) {
      const dx = sp.x - TCH.lx, dy = sp.y - TCH.ly, dts = Math.max(0.008, (now - TCH.lt) / 1000);
      cam.x -= dx / cam.z; cam.y -= dy / cam.z;
      cam.vx = lerp(cam.vx, -dx / cam.z / dts, 0.5); cam.vy = lerp(cam.vy, -dy / cam.z / dts, 0.5);
      camClamp();
      if (e.cancelable) e.preventDefault();
    }
    TCH.lx = sp.x; TCH.ly = sp.y; TCH.lt = now;
    const p = toWorld(sp.x, sp.y); movePointer(p);
  }
  function tEnd(e) {
    if (!camMode) { onUp(e); return; }
    TCH.lastMouse = performance.now();
    if (TCH.mode === 2) {
      if (e.touches.length === 1) {
        /* one finger left after a pinch: continue as a pan, never as a tap */
        const sp = scrPos(e.touches[0]);
        TCH.mode = 1; TCH.moved = true; TCH.sx = TCH.lx = sp.x; TCH.sy = TCH.ly = sp.y; TCH.lt = performance.now(); cam.vx = cam.vy = 0;
      } else if (e.touches.length === 0) {
        TCH.mode = 0; pointerDown = false; cam.vx = cam.vy = 0;
        camSettle();
      }
      if (e.cancelable) e.preventDefault();
      return;
    }
    if (TCH.mode !== 1 || e.touches.length > 0) return;
    TCH.mode = 0;
    const wasDown = pointerDown; pointerDown = false;
    if (!wasDown) { camSettle(); cam.vx = cam.vy = 0; if (e.cancelable) e.preventDefault(); return; }
    if (!TCH.moved) {
      const now = performance.now();
      if (downPlace) { const hp = downPlace; downPlace = null; hoverPlace = null; TCH.lastTapT = 0; openPlace(hp.href); }
      else if (now - TCH.lastTapT < 320 && Math.hypot(TCH.sx - TCH.lastTapX, TCH.sy - TCH.lastTapY) < 40) { TCH.lastTapT = 0; fadeHint(); camDoubleTap(TCH.sx, TCH.sy); }
      else { TCH.lastTapT = now; TCH.lastTapX = TCH.sx; TCH.lastTapY = TCH.sy; tapAt(downX, downY); }
      cam.vx = cam.vy = 0;
    } else {
      /* fling: only if the finger was still moving at release */
      if (performance.now() - TCH.lt > 90) { cam.vx = 0; cam.vy = 0; }
      camSettle();
    }
    hoverPlace = null; downPlace = null;
    if (e.cancelable) e.preventDefault(); /* blocks the emulated mouse events after a tap */
  }
  function tCancel(e) {
    if (!camMode) { onUp(e); return; }
    TCH.mode = 0; pointerDown = false; downPlace = null; hoverPlace = null; cam.vx = cam.vy = 0;
  }
  const mouseOk = function () { return !camMode || performance.now() - TCH.lastMouse > 700; };
  canvas.addEventListener("mousedown", function (e) { if (mouseOk()) onDown(e); });
  canvas.addEventListener("mousemove", function (e) { if (mouseOk()) onMove(e); });
  window.addEventListener("mouseup", function (e) { if (mouseOk()) onUp(e); });
  canvas.addEventListener("touchstart", tStart, { passive: false });
  canvas.addEventListener("touchmove", tMove, { passive: false });
  canvas.addEventListener("touchend", tEnd, { passive: false });
  canvas.addEventListener("touchcancel", tCancel);
  canvas.addEventListener("mouseleave", function () { if (!pointerDown) { hoverPlace = null; hoverStar = null; pointer.on = false; } });

  /* ---------- HUD ---------- */
  let hudAcc = 0;
  function updateHud(dt, parts) {
    hudAcc += dt; if (hudAcc < 0.25) return; hudAcc = 0;
    elClock.textContent = parts.weekday.toUpperCase() + "  " + parts.hour + ":" + parts.minute + ":" + parts.second + "  NY";
    const WX_HUD = { rain: "RAIN", snow: "CRUMB SNOW", acid: "ACID RAIN", crumbstorm: "CRUMB STORM", fog: "GLITCH FOG", hail: "TOAST HAIL", neonrain: "NEON RAIN", "static": "STATIC STORM", heatwave: "BUTTER HEATWAVE" };
    const extra = storm > 0 ? " · GLITCH STORM" : (weather.kind && WX_HUD[weather.kind]) ? " · " + WX_HUD[weather.kind] : party > 0.2 ? " · BLOCK PARTY" : radioOn ? " · ON AIR" : "";
    elShift.textContent = shiftNow.name + " · " + skyNow.label + extra;
    const enemies = census.enemies || 0, guestStars = (census.starsOut != null ? census.starsOut : stars.length);
    elCensus.textContent = (isMobile || vw < 700)
      ? citizens.length + " CITIZENS · " + guestStars + " STARS · " + enemies + " ENEMIES · " + (trucks.length + sky.length) + " TRUCKS"
      : citizens.length + " CITIZENS  ·  " + guestStars + " ARCADE STARS  ·  " + enemies + " ENEMIES  ·  " + census.inside + " INSIDE  ·  " + (trucks.length + sky.length) + " CYBERTRUCKS  ·  " + crumbs.length + " CRUMBS";
    if (elPlace) { if (hoverPlace) { elPlace.textContent = hoverPlace.label; elPlace.classList.add("on"); } else elPlace.classList.remove("on"); }
    canvas.style.cursor = hoverPlace || hoverStar ? "pointer" : "crosshair";
  }

  /* ---------- frame ---------- */
  const drawList = [];
  let quality = 0;
  function trimCitizens() {
    const keep = Math.round(popTarget());
    for (let i = citizens.length - 1; i >= 0 && citizens.length > keep; i--) { const c = citizens[i]; if (!c.family && c.state !== "queue" && c.state !== "play") { if (c.bubble) removeBubble(c.bubble); leaveQueue(c); releaseArcade(c); citizens.splice(i, 1); } }
  }
  let fpsAcc = 0, fpsN = 0, fps = 60;
  function render(now) {
    if (hidden) { running = false; return; }
    running = true;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now; time += dt; frame++;
    fpsAcc += dt; fpsN++;
    if (fpsAcc >= 2) {
      fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
      /* adaptive quality: step down resolution / extras if the device struggles */
      if (time > 5 && fps < 46 && quality < 2 && !Q.has("hq")) { quality++; resize(); buildWorld(); if (quality === 2) { trimCitizens(); trimStars(); } }
    }
    const parts = nyParts();
    const hr = nyHour(parts);
    skyNow = skyAt(hr); shiftNow = shiftFor(hr);
    if (pointer.on) pointer.still += dt;
    if (camMode) { camStep(dt); parTarget = 0; }
    parX = lerp(parX, parTarget, Math.min(1, dt * 2));
    if (pointerDown && !downPlace && dragged && now - lastSprinkle > 90) { lastSprinkle = now; sprinkleAt(pointer.x, pointer.y, 2); }

    updateAudioLevels(dt);
    updateAmbient(dt);
    scheduleEvents(dt);
    updateEvents(dt, time);
    updateCitizens(dt);
    updateTrucks(dt);
    updateStreet(dt);
    if (typeof updateAttractions === "function") updateAttractions(dt);
    updateStars(dt);

    camApply();
    drawSky(time, dt);
    updateDrawRoadster(dt, time);
    drawLogoSign(time);
    updateDrawSky(dt);
    drawPartyFloor(time);
    updateDrawCrumbs(dt);
    drawStreetGround(time);
    drawList.length = 0;
    for (let i = 0; i < buildings.length; i++) { buildings[i].sortY = buildings[i].by; drawList.push(buildings[i]); }
    for (let i = 0; i < citizens.length; i++) { const c = citizens[i]; if (c.state !== "inside") { c.sortY = c.y; drawList.push(c); } }
    for (let i = 0; i < trucks.length; i++) { trucks[i].sortY = trucks[i].y; trucks[i].isTruck = true; drawList.push(trucks[i]); }
    for (let i = 0; i < stars.length; i++) { if (stars[i].state !== "inside") { stars[i].sortY = stars[i].y; drawList.push(stars[i]); } }
    for (let i = 0; i < props.length; i++) { const p = props[i]; if (p.type === "steam") continue; p.isProp = true; p.sortY = p.y; drawList.push(p); }
    signalObjs(drawList);
    streetObjs(drawList);
    if (typeof attractionObjs === "function") attractionObjs(drawList);
    drawList.sort(function (a, b) { return a.sortY - b.sortY; });
    const cx0 = camMode ? cam.x - 260 : -1e9, cx1 = camMode ? cam.x + vw / cam.z + 260 : 1e9;
    for (let i = 0; i < drawList.length; i++) {
      const o = drawList[i];
      if (camMode && (o.x < cx0 || o.x > cx1)) continue;
      if (o.body) drawBuilding(o, time, dt); else if (o.isTruck) drawTruck(o, time); else if (o.isStar) drawStar(o, time); else if (o.isSignal) drawSignal(o); else if (o.isStreet) drawStreetObj(o, time); else if (o.isProp) drawProp(o, time); else if (o.isSkater) drawSkater(o, time); else if (o.isShip) drawStarship(o, time); else drawCitizen(o, time);
    }
    if (typeof drawAttractionFx === "function") drawAttractionFx(time, dt);
    updateDrawVents(dt, time);
    updateDrawBirds(dt, time);
    drawWisps();
    updateDrawDust(dt);
    drawFamilyExtras(time);
    updateDrawSmoke(dt);
    drawHologram(time);
    updateDrawSparks(dt);
    updateDrawWeather(dt);
    drawNameplates();
    drawBubbles(dt);
    drawBanner(dt, time);
    drawGlitchFx();
    if (flashA > 0.01) { ctx.fillStyle = "rgba(255,250,220," + flashA * 0.35 + ")"; ctx.fillRect(0, 0, w, h); }
    if (sweep >= 0) {
      sweep += dt * 0.6;
      const sy = sweep * (h + 80) - 40;
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.12; ctx.fillStyle = YELLOW; ctx.fillRect(0, sy, w, 3); ctx.globalAlpha = 0.05; ctx.fillRect(0, sy - 30, w, 30);
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      if (sweep > 1) sweep = -1;
    }
    camEnd();
    updateHud(dt, parts);
    requestAnimationFrame(render);
  }
  function startLoop() { if (running || hidden) return; last = performance.now(); running = true; requestAnimationFrame(render); }

  function resize() {
    vw = Math.max(2, window.innerWidth); vh = Math.max(2, window.innerHeight);
    camMode = wantCamMode();
    isMobile = camMode ? false : (vw < 700 || (vw < 1000 && vh > vw * 1.15));
    lite = camMode || isMobile;
    const lowPower = lite || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 1.75, quality === 1 ? 1.25 : quality === 2 ? 1 : 9);
    if (camMode) { w = WORLD_W; h = WORLD_H; camLimits(); }
    else { w = vw; h = vh; cam.z = 1; cam.x = cam.y = 0; cam.zMin = cam.zDef = 1; cam.touchAction = ""; canvas.style.touchAction = "none"; }
    canvas.width = Math.floor(vw * dpr); canvas.height = Math.floor(vh * dpr);
    showZoomUi(camMode);
  }
  let resizeT = null, lastMobile = null, lastCam = null;
  window.addEventListener("resize", function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      const oldW = w, oldH = h, wasCam = camMode, wasDef = cam.atDef;
      resize();
      if (lastCam !== camMode) { lastCam = camMode; lastMobile = isMobile; bakeAllSprites(); buildWorld(); populate(); if (camMode) { camGoDefault(false); setCamHint(); } return; }
      if (camMode) {
        /* viewport changed (address bar, rotation): world stays put, only the view refits */
        if (wasDef) camGoDefault(false); else { cam.z = clamp(cam.z, cam.zMin, cam.zMax); camClamp(); }
        return;
      }
      if (lastMobile !== isMobile) { lastMobile = isMobile; bakeAllSprites(); buildWorld(); populate(); return; }
      buildWorld();
      for (let i = 0; i < citizens.length; i++) { const c = citizens[i]; c.x = c.x / oldW * w; c.y = c.y / oldH * h; c.tx = c.x; c.ty = c.y; if (c.state === "walk" && !c.family) { c.state = "idle"; c.timer = 0.3; } }
      relayoutRoads(oldW, oldH);
      queue.length = 0; arcadeBusy[0] = arcadeBusy[1] = arcadeBusy[2] = null;
    }, 120);
  });
  document.addEventListener("visibilitychange", function () {
    hidden = document.hidden;
    if (hidden) { running = false; if (audio && radioOn && !audio.paused) audio.pause(); if (actx && soundOn) actx.suspend().catch(function () {}); }
    else { if (radioOn && audio) { if (radioMode === "loading") startDirectRadio(audio); else { const resumed = audio; resumed.play().catch(function () { if (radioOn && audio === resumed) directRadioFailed(); }); } } if (actx && soundOn) actx.resume().catch(function () {}); startLoop(); }
  });

  /* =====================================================================
     CHRISTMAS EDITION (xmas v1)
     Trees, string lights, wreaths, presents, candy canes, Santa hats, a
     lit-up town tree, a Santa Cybertruck flyby and a SNOWFALL weather event
     that piles up on the ground and roofs. Date-gated: runs until
     2027-01-01 00:00 America/New_York. ?xmas=0 turns it off, ?xmas=1 forces
     it on. ?weather=snowfall starts the snow, ?xmcover=1 pre-fills the snow.
     prefers-reduced-motion: no falling flakes, no twinkle, no flyby (snow
     still builds up on the roofs and ground, lights stay steady).
     Everything is baked once; per frame it is a few dozen sprite draws.
     ===================================================================== */
  (function xmasEdition() {
    const XM_CUT = Date.UTC(2027, 0, 1, 5, 0, 0); /* 2027-01-01 00:00 EST */
    const xp = Q.get("xmas");
    const XM_ON = false; /* Christmas Edition removed Dec 26, 2026 at Coty's request (was date-gated to 2027-01-01 NY) */
    if (!XM_ON) return;

    const LAMP_COLS = ["#FFD400", "#ff3b3b", "#00f0ff", "#ff5fa2", "#5dff7a"];
    const X = { cover: Q.has("xmcover") ? clamp(parseFloat(Q.get("xmcover")) || 0, 0, 1) : 0.22, floor: 0.22, show: 0, objs: [], strings: [], mounds: [], flakes: [], nextSnow: 22, nextSanta: 70, santa: null, sparks: [], hatTick: 0 };
    X.cover = Math.max(X.cover, Q.has("xmcover") ? X.cover : X.floor);
    const XS = {}; /* baked sprites */
    const DBG = Q.get('xmdbg') || '';

    /* ---------- tiny helpers ---------- */
    function xspr(cw, ch, fn, k) {
      return bake(cw, ch, function (g) { g.translate(cw / 2, ch - 2); g.lineJoin = "round"; g.lineCap = "round"; fn(g); }, dpr * 1.5 * (k || 1));
    }
    function xradial(sz, col) {
      return bake(sz, sz, function (g) {
        const r = g.createRadialGradient(sz / 2, sz / 2, 0, sz / 2, sz / 2, sz / 2);
        r.addColorStop(0, col.replace("A", "1")); r.addColorStop(0.35, col.replace("A", "0.38")); r.addColorStop(1, col.replace("A", "0"));
        g.fillStyle = r; g.fillRect(0, 0, sz, sz);
      }, 2);
    }
    function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
    function hexRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

    /* ---------- sprite bake ---------- */
    function bakeTree(K) {
      /* tree in unit space: anchor bottom-centre, ~100 tall, 64 wide */
      const lights = [];
      const img = xspr(76, 118, function (g) {
        g.fillStyle = "#4a2a10"; g.fillRect(-5, -11, 10, 11); g.strokeStyle = "#8a5a22"; g.lineWidth = 0.8; g.strokeRect(-5, -11, 10, 11);
        const tiers = [[-9, -50, 31], [-38, -75, 25], [-62, -100, 18]];
        for (let i = 0; i < tiers.length; i++) {
          const T = tiers[i], by = T[0], ty = T[1], hw = T[2];
          const gr = g.createLinearGradient(-hw, 0, hw, 0);
          gr.addColorStop(0, "#0a3a1c"); gr.addColorStop(0.5, "#1b7a3c"); gr.addColorStop(1, "#0a3a1c");
          g.save(); g.shadowColor = "rgba(80,255,130,0.65)"; g.shadowBlur = 5;
          g.fillStyle = gr; g.beginPath(); g.moveTo(0, ty); g.lineTo(hw, by); g.quadraticCurveTo(0, by + 6, -hw, by); g.closePath(); g.fill();
          g.restore();
          g.strokeStyle = "rgba(110,255,150,0.85)"; g.lineWidth = 0.9;
          g.beginPath(); g.moveTo(0, ty); g.lineTo(hw, by); g.quadraticCurveTo(0, by + 6, -hw, by); g.closePath(); g.stroke();
          /* gold garland swag + light points along it */
          g.strokeStyle = "rgba(255,212,0,0.9)"; g.lineWidth = 1.1; g.beginPath();
          const sy = ty + (by - ty) * 0.62, sx = hw * 0.62;
          g.moveTo(-sx, sy - 5); g.quadraticCurveTo(0, sy + 9, sx, sy - 5); g.stroke();
          for (let j = 0; j < 4; j++) {
            const u = (j + 0.5) / 4, x = -sx + 2 * sx * u, y = (1 - u) * (1 - u) * (sy - 5) + 2 * (1 - u) * u * (sy + 9) + u * u * (sy - 5);
            lights.push({ x: x, y: y, c: (i * 4 + j) % LAMP_COLS.length });
          }
          /* ornament balls on the lower corners */
          const oc = ["#ff3b3b", "#00f0ff", "#ff5fa2"];
          g.fillStyle = oc[i % 3]; g.beginPath(); g.arc(-hw * 0.5, by - 3, 2.3, 0, TAU); g.fill();
          g.fillStyle = oc[(i + 1) % 3]; g.beginPath(); g.arc(hw * 0.5, by - 3, 2.3, 0, TAU); g.fill();
        }
      }, K);
      /* snow overlay for the tree (alpha = snow cover) */
      const snow = xspr(76, 118, function (g) {
        const tiers = [[-9, -50, 31], [-38, -75, 25], [-62, -100, 18]];
        g.fillStyle = "#f4f8ff"; g.strokeStyle = "rgba(150,185,235,0.6)"; g.lineWidth = 0.7;
        for (let i = 0; i < tiers.length; i++) {
          const T = tiers[i], by = T[0], ty = T[1], hw = T[2];
          const f = 0.5;
          g.beginPath(); g.moveTo(0, ty - 1);
          g.lineTo(hw * f + 2, ty + (by - ty) * f - 1);
          g.quadraticCurveTo(hw * f * 0.6, ty + (by - ty) * f + 7, hw * f * 0.2, ty + (by - ty) * f + 3);
          g.quadraticCurveTo(0, ty + (by - ty) * f + 9, -hw * f * 0.25, ty + (by - ty) * f + 3);
          g.quadraticCurveTo(-hw * f * 0.6, ty + (by - ty) * f + 8, -hw * f - 2, ty + (by - ty) * f - 1);
          g.closePath(); g.fill(); g.stroke();
        }
      }, K);
      return { img: img, snow: snow, lights: lights };
    }
    function bakeGift(c1, c2) {
      return xspr(22, 20, function (g) {
        g.fillStyle = c1; g.fillRect(-8, -12, 16, 12); g.strokeStyle = "rgba(0,0,0,0.5)"; g.lineWidth = 0.8; g.strokeRect(-8, -12, 16, 12);
        g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(-8, -12, 16, 3);
        g.fillStyle = c2; g.fillRect(-1.6, -12, 3.2, 12); g.fillRect(-8, -7, 16, 3);
        g.strokeStyle = c2; g.lineWidth = 1.6; g.beginPath();
        g.moveTo(0, -12); g.quadraticCurveTo(-7, -20, -4, -12); g.moveTo(0, -12); g.quadraticCurveTo(7, -20, 4, -12); g.stroke();
      });
    }
    function bakeAll() {
      XS.tree = bakeTree(1.0); XS.treeBig = bakeTree(1.7);
      XS.gifts = [bakeGift("#c4181d", "#FFD400"), bakeGift("#0e7c3a", "#ffffff"), bakeGift("#1b5fc4", "#FFD400"), bakeGift("#7a1fa8", "#ff9ad0")];
      XS.cane = xspr(12, 36, function (g) {
        g.lineWidth = 3.4; g.strokeStyle = "#f3f3f3"; g.beginPath(); g.moveTo(-2, 0); g.lineTo(-2, -26); g.arc(2.5, -26, 4.5, Math.PI, 0.1 * Math.PI, false); g.stroke();
        g.setLineDash([3, 3]); g.strokeStyle = "#e0262c"; g.beginPath(); g.moveTo(-2, 0); g.lineTo(-2, -26); g.arc(2.5, -26, 4.5, Math.PI, 0.1 * Math.PI, false); g.stroke(); g.setLineDash([]);
      });
      XS.wreath = xspr(30, 32, function (g) {
        g.translate(0, -15);
        g.shadowColor = "rgba(80,255,130,0.7)"; g.shadowBlur = 4;
        g.strokeStyle = "#1f9a44"; g.lineWidth = 6.5; g.beginPath(); g.arc(0, 0, 9.5, 0, TAU); g.stroke(); g.shadowBlur = 0;
        g.strokeStyle = "#0b5a24"; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, 12.3, 0, TAU); g.stroke(); g.beginPath(); g.arc(0, 0, 6.6, 0, TAU); g.stroke();
        g.fillStyle = "#ff3b3b"; for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.4; g.beginPath(); g.arc(Math.cos(a) * 9.5, Math.sin(a) * 9.5, 1.5, 0, TAU); g.fill(); }
        g.fillStyle = "#e0262c"; g.beginPath(); g.moveTo(0, 9.5); g.lineTo(-7, 15); g.lineTo(-3, 9); g.closePath(); g.fill(); g.beginPath(); g.moveTo(0, 9.5); g.lineTo(7, 15); g.lineTo(3, 9); g.closePath(); g.fill();
        g.fillStyle = "#ff6b6b"; g.beginPath(); g.arc(0, 9.5, 2.3, 0, TAU); g.fill();
      });
      XS.hat = xspr(30, 26, function (g) {
        g.fillStyle = "#e0262c"; g.strokeStyle = "rgba(60,0,0,0.65)"; g.lineWidth = 0.8;
        g.beginPath(); g.moveTo(-11, -4); g.quadraticCurveTo(-9, -20, 4, -21); g.quadraticCurveTo(12, -19, 15, -9); g.lineTo(11, -4); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = "rgba(255,255,255,0.18)"; g.beginPath(); g.moveTo(-8, -6); g.quadraticCurveTo(-6, -17, 3, -19); g.lineTo(0, -6); g.closePath(); g.fill();
        g.fillStyle = "#fff"; roundRect(g, -13, -7, 26, 7, 3.5); g.fill(); g.stroke();
        g.beginPath(); g.arc(15, -9, 3.6, 0, TAU); g.fill(); g.stroke();
      });
      XS.snowman = xspr(40, 62, function (g) {
        g.fillStyle = "#f4f8ff"; g.strokeStyle = "rgba(150,185,235,0.8)"; g.lineWidth = 0.9;
        g.beginPath(); g.arc(0, -10, 11, 0, TAU); g.fill(); g.stroke();
        g.beginPath(); g.arc(0, -29, 8.5, 0, TAU); g.fill(); g.stroke();
        g.beginPath(); g.arc(0, -44, 6.6, 0, TAU); g.fill(); g.stroke();
        g.fillStyle = "#111"; g.beginPath(); g.arc(-2.4, -45.5, 0.9, 0, TAU); g.arc(2.4, -45.5, 0.9, 0, TAU); g.fill();
        g.fillStyle = "#ff8a1f"; g.beginPath(); g.moveTo(0, -44); g.lineTo(7, -42.6); g.lineTo(0, -41.6); g.closePath(); g.fill();
        g.fillStyle = YELLOW; g.fillRect(-7, -39, 14, 3.4); g.fillRect(2, -38, 3.6, 9);
        g.fillStyle = "#111"; g.beginPath(); g.arc(0, -30, 1, 0, TAU); g.arc(0, -24, 1, 0, TAU); g.arc(0, -17, 1, 0, TAU); g.fill();
        g.strokeStyle = "#6b4216"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-8, -29); g.lineTo(-17, -36); g.moveTo(8, -29); g.lineTo(17, -35); g.stroke();
        /* santa hat */
        g.save(); g.translate(0, -48); g.scale(0.65, 0.65); g.fillStyle = "#e0262c"; g.beginPath(); g.moveTo(-11, -2); g.quadraticCurveTo(-9, -18, 4, -19); g.quadraticCurveTo(12, -17, 14, -8); g.lineTo(11, -2); g.closePath(); g.fill();
        g.fillStyle = "#fff"; roundRect(g, -13, -5, 26, 6, 3); g.fill(); g.beginPath(); g.arc(14, -8, 3.4, 0, TAU); g.fill(); g.restore();
      }, 1.2);
      XS.mound = bake(60, 22, function (g) {
        const gr = g.createLinearGradient(0, 0, 0, 22);
        gr.addColorStop(0, "rgba(248,251,255,0.97)"); gr.addColorStop(0.6, "rgba(222,234,252,0.93)"); gr.addColorStop(1, "rgba(150,180,230,0.0)");
        g.fillStyle = gr; g.beginPath(); g.moveTo(1, 19); g.quadraticCurveTo(8, 3, 22, 6); g.quadraticCurveTo(32, 0, 42, 6); g.quadraticCurveTo(54, 5, 59, 19); g.closePath(); g.fill();
        g.fillStyle = "rgba(255,255,255,0.8)"; g.beginPath(); g.ellipse(26, 7, 9, 2.2, -0.1, 0, TAU); g.fill();
      }, 2);
      const disc = function (rgb) { return bake(16, 16, function (g) { const r = g.createRadialGradient(8, 8, 0, 8, 8, 8); r.addColorStop(0, "rgba(" + rgb + ",1)"); r.addColorStop(0.5, "rgba(" + rgb + ",0.92)"); r.addColorStop(0.78, "rgba(" + rgb + ",0.35)"); r.addColorStop(1, "rgba(" + rgb + ",0)"); g.fillStyle = r; g.fillRect(0, 0, 16, 16); }, 2); };
      XS.flake = disc("255,255,255"); XS.flakeY = disc("255,212,0"); XS.flakeC = disc("0,240,255");
      XS.crystal = bake(14, 14, function (g) {
        g.strokeStyle = "rgba(255,255,255,0.95)"; g.lineWidth = 1; g.translate(7, 7);
        for (let i = 0; i < 3; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(-6, 0); g.lineTo(6, 0); g.stroke(); g.beginPath(); g.moveTo(-4, -1.8); g.lineTo(-2.5, 0); g.lineTo(-4, 1.8); g.moveTo(4, -1.8); g.lineTo(2.5, 0); g.lineTo(4, 1.8); g.stroke(); }
      }, 2);
      XS.lg = LAMP_COLS.map(function (c) { const r = hexRgb(c); return xradial(24, "rgba(" + r[0] + "," + r[1] + "," + r[2] + ",A)"); });
      XS.starG = xradial(40, "rgba(255,230,120,A)");
      if (S.neon) {
        S.neon.xmas = neonText("MERRY CHRISTMAS", 16, { color: "#ff4d4d", core: "#fff4f0" });
        S.neon.snowday = neonText("SNOW DAY", 16, { color: "#8fe9ff", core: "#ffffff" });
        S.neon.santa = neonText("SANTA CYBERTRUCK", 14, { color: "#ff4d4d", core: "#fff4f0" });
        S.neon.treelit = neonText("TREE LIGHTING", 14, { color: "#5dff7a", core: "#eafff0" });
      }
    }
    const _bakeAllSpritesXm = bakeAllSprites;
    bakeAllSprites = function () { _bakeAllSpritesXm(); bakeAll(); };

    /* ---------- santa sleigh image (same art as the Home page) ---------- */
    const sleigh = new Image(); let sleighOk = false;
    sleigh.onload = function () { sleighOk = true; };
    sleigh.onerror = function () { if (sleigh.src.indexOf(".png") < 0) sleigh.src = "https://therapytoaster.github.io/tt-live/home-xmas/assets/sleigh.png"; };
    sleigh.src = "https://therapytoaster.github.io/tt-live/home-xmas/assets/sleigh.webp";

    /* ---------- world layout: strings, trees, gifts, mounds ---------- */
    /* roof lines in building unit coords (origin bottom-centre); sag = swag depth, pat = light pattern */
    const ROOF = {
      hq: [{ p: [[-78, -118], [-66, -137], [-40, -143], [40, -143], [66, -137], [78, -118]], sag: 0, step: 14 }],
      artcade: [{ p: [[-120, -172], [120, -172]], sag: 5, step: 15 }, { p: [[-112, -132], [112, -132]], sag: 4, step: 15 }],
      home: [{ p: [[-68, -90], [0, -138], [68, -90]], sag: 0, step: 13 }, { p: [[-58, -92], [58, -92]], sag: 4, step: 13 }],
      merch: [{ p: [[-76, -132], [76, -132]], sag: 5, step: 14 }],
      vet: [{ p: [[-56, -110], [56, -110]], sag: 4, step: 13 }],
      radio: [{ p: [[-48, -54], [48, -54]], sag: 3, step: 13 }, { p: [[-26, -52], [0, -253]], sag: 0, step: 22 }, { p: [[26, -52], [0, -253]], sag: 0, step: 22 }],
      crypt: [{ p: [[-60, -100], [0, -142], [60, -100]], sag: 0, step: 13 }],
      diner: [{ p: [[-64, -86], [64, -86]], sag: 4, step: 13 }],
      signal: [{ p: [[-54, -92], [54, -92]], sag: 4, step: 13 }]
    };
    const CAPS = {
      hq: [[-56, -143], [56, -143]], artcade: [[-120, -172], [120, -172]], home: [[-68, -90], [0, -138], [68, -90]],
      merch: [[-76, -132], [76, -132]], vet: [[-56, -110], [56, -110]], radio: [[-48, -54], [48, -54]],
      crypt: [[-60, -100], [0, -142], [60, -100]], diner: [[-64, -86], [64, -86]], signal: [[-54, -92], [54, -92]]
    };
    const WREATH = { hq: [0, -58, 1], home: [0, -50, 0.9], merch: [45, -72, 1], vet: [-14, -47, 0.95], radio: [28, -42, 0.8], crypt: [0, -52, 0.9], diner: [0, -66, 0.9], signal: [0, -68, 0.85] };

    function buildStrings() {
      X.strings.length = 0;
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i], defs = ROOF[b.id]; if (!defs) continue;
        for (let s = 0; s < defs.length; s++) {
          const d = defs[s], pts = [];
          let idx = 0;
          for (let q = 0; q < d.p.length - 1; q++) {
            const ax = d.p[q][0], ay = d.p[q][1], bx = d.p[q + 1][0], by = d.p[q + 1][1];
            const len = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(len / d.step));
            for (let j = (q === 0 ? 0 : 1); j <= n; j++) {
              const u = j / n, sag = d.sag * Math.sin(Math.PI * u);
              pts.push({ x: b.x + (ax + (bx - ax) * u) * b.k, y: b.by + (ay + (by - ay) * u + sag) * b.k, c: (idx++ + s) % LAMP_COLS.length, i: pts.length });
            }
          }
          X.strings.push({ b: b, pts: pts, pat: (i + s) % 3, vertical: Math.abs(d.p[0][1] - d.p[d.p.length - 1][1]) > 100 });
        }
      }
    }
    function buildObjs() {
      X.objs.length = 0; X.mounds.length = 0;
      const add = function (type, x, y, o) { const p = { type: "xm", xk: type, x: x, y: y, sortY: y, isStreet: true, ph: rand(0, TAU) }; if (o) for (const k in o) p[k] = o[k]; X.objs.push(p); return p; };
      /* trees in the gaps of each building row */
      const rows = {};
      for (let i = 0; i < buildings.length; i++) { const b = buildings[i]; (rows[b.row] = rows[b.row] || []).push(b); }
      let seed = 3;
      Object.keys(rows).forEach(function (r) {
        const arr = rows[r].slice().sort(function (a, b) { return a.x - b.x; });
        const edges = [{ x1: 6 }].concat(arr).concat([{ x0: w - 6 }]);
        for (let i = 0; i < edges.length - 1; i++) {
          const gap = edges[i + 1].x0 - edges[i].x1;
          if (gap < 34) continue;
          const bRef = arr[Math.min(arr.length - 1, i)] || arr[0];
          const x = (edges[i].x1 + edges[i + 1].x0) / 2, y = bRef.by + 14 + 12 * hash(seed++);
          add("tree", x, y, { sc: clamp(gap / 74, 0.6, 1.0) * clamp(L.k / 0.89, 0.8, 1.15) * (isMobile ? 0.9 : 1), v: seed % 2 });
          if (gap > 60) { add("cane", x - 24 * L.k, y + 3, { sc: 0.9 * L.k / 0.89 }); add("cane", x + 25 * L.k, y + 4, { sc: 0.9 * L.k / 0.89, flip: true }); }
        }
      });
      /* big town tree on the plaza */
      const p = L.plaza, bigSc = clamp((p.y + 26 - (L.by0 + 6)) / 118, 0.7, 1.22);
      X.big = add("tree", p.x, p.y + 26, { sc: bigSc, big: true, v: 1 });
      const gs = bigSc * (L.k / 0.89 > 1 ? 1 : 0.95);
      add("gift", p.x - 40 * gs, p.y + 30, { sc: gs * 1.0, g: 0 }); add("gift", p.x - 22 * gs, p.y + 38, { sc: gs * 1.15, g: 1 });
      add("gift", p.x + 30 * gs, p.y + 35, { sc: gs * 1.05, g: 2 }); add("gift", p.x + 46 * gs, p.y + 30, { sc: gs * 0.85, g: 3 }); add("gift", p.x + 8 * gs, p.y + 42, { sc: gs * 1.2, g: 1 });
      add("cane", p.x - 62 * gs, p.y + 34, { sc: gs }); add("cane", p.x + 64 * gs, p.y + 34, { sc: gs, flip: true });
      /* presents + canes by a few doors */
      const door = function (id, dx, g, flip) { const b = byId(id); if (!b) return; add("gift", b.doorX + dx * b.k, b.doorY + 6, { sc: b.k * 1.1, g: g }); };
      door("home", -34, 0); door("home", 40, 2); door("merch", -50, 3); door("vet", 40, 1); door("diner", 46, 0); door("hq", 52, 2);
      const dc = function (id, dx, flip) { const b = byId(id); if (!b) return; add("cane", b.doorX + dx * b.k, b.doorY + 8, { sc: b.k * 1.0, flip: !!flip }); };
      dc("home", -20); dc("home", 24, true); dc("merch", 20); dc("vet", -34, true); dc("radio", -22);
      /* snowmen (they only show up once the snow is deep) */
      const sm = [[0.30, 0.0], [0.745, 0.0], [0.5, 1.0]];
      for (let i = 0; i < sm.length; i++) {
        let x = w * sm[i][0], y = sm[i][1] > 0 ? L.ry + L.mainHalf + 28 : L.ry - L.mainHalf - 14;
        for (let tries = 0; tries < 12 && !okX(x, y, 18); tries++) x += (tries % 2 ? 1 : -1) * 22 * (1 + tries / 2);
        add("snowman", x, y, { sc: 0.95 * clamp(L.k / 0.89, 0.8, 1.1), th: 0.5 + i * 0.07 });
      }
      /* ground drifts: along building bases, curbs and the plaza edge */
      const mAdd = function (x, y, s, th) { if (x < 10 || x > w - 10) return; X.mounds.push({ x: x, y: y, s: s, th: th, sp: hash(x + y) }); };
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i], n = Math.max(2, Math.round((b.x1 - b.x0) / 46));
        for (let j = 0; j < n; j++) mAdd(b.x0 + (b.x1 - b.x0) * (j + 0.5) / n + (hash(i * 9 + j) - 0.5) * 18, b.by + 9 + hash(i + j * 3) * 4, 0.7 + hash(i * 5 + j) * 0.6, 0.12 + hash(i * 7 + j) * 0.8);
      }
      const curb = function (y, n, off) { for (let j = 0; j < n; j++) { const x = 20 + (w - 40) * (j + hash(j + y)) / n; if (okX(x, y, 6)) mAdd(x, y + off, 0.8 + hash(j * 3 + y) * 0.7, 0.2 + hash(j * 11 + y) * 0.75); } };
      curb(L.ry - L.mainHalf - 4, Math.round(w / 70), 0); curb(L.ry + L.mainHalf + 8, Math.round(w / 80), 0); curb(L.bottom - 6, Math.round(w / 100), 0);
      for (let j = 0; j < 9; j++) { const a = j / 9 * TAU; mAdd(p.x + Math.cos(a) * (isMobile ? 90 : 190), p.y + 22 + Math.sin(a) * (isMobile ? 26 : 52), 0.9 + hash(j) * 0.5, 0.3 + hash(j + 4) * 0.6); }
      X.mounds.sort(function (a, b) { return a.y - b.y; });
    }
    const _buildWorldXm = buildWorld;
    buildWorld = function () { _buildWorldXm(); buildStrings(); buildObjs(); };

    /* ---------- drawing ---------- */
    function lampBoost() { return 0.42 + 0.58 * lampLevel(); }
    function twinkle(pt, pat, t) {
      if (reduced) return 0.9;
      if (pat === 0) return 0.55 + 0.45 * Math.sin(t * 3.4 - pt.i * 0.85);
      if (pat === 1) return ((pt.i + Math.floor(t * 2.2)) % 3 === 0) ? 1 : 0.38;
      return 0.5 + 0.5 * Math.sin(t * 2.1 + pt.i * 2.399);
    }
    function drawStrings(b, t) {
      const boost = lampBoost(), show = X.show;
      for (let si = 0; si < X.strings.length; si++) {
        const s = X.strings[si]; if (s.b !== b) continue;
        const P = s.pts, k = b.k;
        ctx.strokeStyle = "rgba(24,92,48,0.9)"; ctx.lineWidth = Math.max(0.8, k * 1.1); ctx.beginPath();
        for (let i = 0; i < P.length; i++) { if (i) ctx.lineTo(P[i].x, P[i].y); else ctx.moveTo(P[i].x, P[i].y); }
        ctx.stroke();
        const sz = Math.max(2.6, 3.6 * k);
        for (let i = 0; i < P.length; i++) {
          const q = P[i], a = Math.min(1, twinkle(q, s.pat, t) + show * 0.6);
          ctx.globalAlpha = 0.45 + 0.55 * a; ctx.fillStyle = LAMP_COLS[q.c];
          ctx.fillRect(q.x - sz / 2, q.y - sz / 2 + 1, sz, sz * 1.15);
        }
        if (quality < 1) {
          ctx.globalCompositeOperation = "lighter";
          const gz = 15 * Math.max(0.75, k) * (1 + show * 0.5);
          for (let i = 0; i < P.length; i++) {
            const q = P[i], a = Math.min(1, twinkle(q, s.pat, t) + show * 0.6);
            ctx.globalAlpha = Math.min(1, a * 0.7 * boost);
            ctx.drawImage(XS.lg[q.c], q.x - gz / 2, q.y - gz / 2 + 1, gz, gz);
          }
          ctx.globalCompositeOperation = "source-over";
        }
        ctx.globalAlpha = 1;
      }
    }
    function capPath2D(pts, th, seed) {
      /* snow ribbon on top of a roof polyline; scalloped underside (unit coords) */
      const top = [], bot = [];
      for (let q = 0; q < pts.length - 1; q++) {
        const ax = pts[q][0], ay = pts[q][1], bx = pts[q + 1][0], by = pts[q + 1][1];
        const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 9));
        for (let j = (q === 0 ? 0 : 1); j <= n; j++) {
          const u = j / n, x = ax + (bx - ax) * u, y = ay + (by - ay) * u, idx = top.length;
          top.push([x, y - th * 0.38]);
          bot.push([x, y + th * (0.55 + 0.45 * Math.abs(Math.sin(idx * 1.9 + seed)))]);
        }
      }
      const p = new Path2D(); p.moveTo(top[0][0], top[0][1]);
      for (let i = 1; i < top.length; i++) p.lineTo(top[i][0], top[i][1]);
      for (let i = bot.length - 1; i >= 0; i--) p.lineTo(bot[i][0], bot[i][1]);
      p.closePath(); return p;
    }
    function drawCaps(b) {
      const c = CAPS[b.id]; if (!c) return;
      const key = Math.round(X.cover * 24);
      if (b.xmCapKey !== key) { b.xmCapKey = key; b.xmCap = capPath2D(c, 1.2 + 6.8 * (key / 24), b.t); }
      ctx.save(); ctx.translate(b.x, b.by); ctx.scale(b.k, b.k);
      ctx.fillStyle = "#f4f8ff"; ctx.strokeStyle = "rgba(150,185,235,0.7)"; ctx.lineWidth = 0.8;
      ctx.fill(b.xmCap); ctx.stroke(b.xmCap);
      if (b.id === "radio") { ctx.beginPath(); ctx.arc(0, -255, 1.2 + 2 * X.cover, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
    function drawWreath(b) {
      const wd = WREATH[b.id]; if (!wd) return;
      const sc = b.k * wd[2] * 0.95;
      drawSpr(XS.wreath, b.x + wd[0] * b.k, b.by + wd[1] * b.k + 15 * sc, sc);
      if (b.id === "artcade") return;
    }
    function drawArtcadeWreaths(b) {
      for (let i = 0; i < 3; i++) drawSpr(XS.wreath, b.x + (-68 + i * 68) * b.k, b.by - 98 * b.k + 13 * b.k * 0.6, b.k * 0.6);
    }
    const _drawBuildingXm = drawBuilding;
    drawBuilding = function (b, t, dt) {
      _drawBuildingXm(b, t, dt);
      if (b.id === "artcade") drawArtcadeWreaths(b); else drawWreath(b);
      if (DBG.indexOf('c') < 0) drawCaps(b);
      if (DBG.indexOf('s') < 0) drawStrings(b, t);
    };

    /* depth-sorted decor: trees, presents, candy canes, snowmen */
    const _streetObjsXm = streetObjs;
    streetObjs = function (list) { _streetObjsXm(list); if (DBG.indexOf('o') < 0) for (let i = 0; i < X.objs.length; i++) list.push(X.objs[i]); };
    function drawTree(o, t) {
      const T = o.big ? XS.treeBig : XS.tree, k = o.big ? 1.7 : 1;
      const x = o.x, y = o.y, ds = o.sc * k;
      ctx.drawImage(S.shadow, x - 26 * ds, y - 4, 52 * ds, 9);
      drawSpr(T.img, x, y, ds);
      if (X.cover > 0.05) { ctx.globalAlpha = clamp((X.cover - 0.05) / 0.5, 0, 1); drawSpr(T.snow, x, y, ds); ctx.globalAlpha = 1; }
      const boost = lampBoost(), show = o.big ? X.show : 0, tt = t + o.ph;
      /* string lights */
      const L2 = T.lights, sz = Math.max(2.4, 2.8 * ds);
      for (let i = 0; i < L2.length; i++) {
        const l = L2[i], px = x + l.x * ds, py = y + l.y * ds;
        const a = reduced ? 0.9 : Math.min(1, (0.55 + 0.45 * Math.sin(tt * 3.1 + i * 1.7)) + show);
        ctx.globalAlpha = 0.5 + 0.5 * a; ctx.fillStyle = LAMP_COLS[l.c]; ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
      }
      if (quality < 1) {
        ctx.globalCompositeOperation = "lighter";
        const gz = 16 * Math.max(0.8, ds) * (1 + show * 0.6);
        for (let i = 0; i < L2.length; i++) {
          const l = L2[i], px = x + l.x * ds, py = y + l.y * ds;
          const a = reduced ? 0.9 : Math.min(1, (0.55 + 0.45 * Math.sin(tt * 3.1 + i * 1.7)) + show);
          ctx.globalAlpha = Math.min(1, a * 0.75 * boost);
          ctx.drawImage(XS.lg[l.c], px - gz / 2, py - gz / 2, gz, gz);
        }
        /* star on top */
        const sy = y - 102 * ds, pulse = reduced ? 0.8 : 0.7 + 0.3 * Math.sin(tt * 2.2);
        ctx.globalAlpha = pulse * (0.55 + 0.45 * boost) * (1 + show); ctx.drawImage(XS.starG, x - 15 * ds, sy - 15 * ds, 30 * ds, 30 * ds);
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.globalAlpha = 1; ctx.fillStyle = YELLOW; ctx.strokeStyle = "#fff6c2"; ctx.lineWidth = 0.7;
      star(ctx, x, y - 102 * ds, (o.big ? 6.4 : 5) * ds); ctx.stroke();
    }
    const _drawStreetObjXm = drawStreetObj;
    drawStreetObj = function (o, t) {
      if (o.type !== "xm") { _drawStreetObjXm(o, t); return; }
      switch (o.xk) {
        case "tree": drawTree(o, t); break;
        case "gift": ctx.drawImage(S.shadow, o.x - 11 * o.sc, o.y - 3, 22 * o.sc, 6); drawSpr(XS.gifts[o.g], o.x, o.y, o.sc); if (X.cover > 0.3) { ctx.fillStyle = "#f4f8ff"; ctx.globalAlpha = clamp((X.cover - 0.3) * 1.5, 0, 0.95); ctx.fillRect(o.x - 7 * o.sc, o.y - 14 * o.sc, 14 * o.sc, 2.4 * o.sc); ctx.globalAlpha = 1; } break;
        case "cane": drawSpr(XS.cane, o.x, o.y, o.sc, o.flip); break;
        case "snowman": {
          const g = clamp((X.cover - o.th) / 0.35, 0, 1); if (g <= 0.02) break;
          const sc = o.sc * (0.35 + 0.65 * g);
          ctx.globalAlpha = Math.min(1, g * 2); ctx.drawImage(S.shadow, o.x - 14 * sc, o.y - 3, 28 * sc, 7);
          drawSpr(XS.snowman, o.x, o.y, sc); ctx.globalAlpha = 1; break;
        }
      }
    };
    /* ground drifts (below everything that stands) */
    const _drawStreetGroundXm = drawStreetGround;
    drawStreetGround = function (t) {
      _drawStreetGroundXm(t);
      const c = X.cover;
      if (c > 0.04 && DBG.indexOf('m') < 0) {
        ctx.fillStyle = "rgba(170,205,255," + (0.035 + 0.075 * c) + ")"; ctx.fillRect(0, L.hz, w, h - L.hz);
        const M = X.mounds, vx0 = camMode ? cam.x - 60 : -60, vx1 = camMode ? cam.x + vw / cam.z + 60 : w + 60;
        for (let i = 0; i < M.length; i++) {
          const m = M[i]; if (m.x < vx0 || m.x > vx1) continue;
          const g = clamp((c - m.th * 0.8) / 0.25, 0, 1); if (g <= 0.02) continue;
          const sz = m.s * g * (isMobile ? 0.8 : 1);
          ctx.globalAlpha = Math.min(1, g * 1.4);
          ctx.drawImage(XS.mound, m.x - 30 * sz, m.y - 14 * sz, 60 * sz, 22 * sz);
        }
        ctx.globalAlpha = 1;
        if (!reduced && quality < 2 && c > 0.4) {
          ctx.fillStyle = "#fff"; const n = lite ? 8 : 16;
          for (let i = 0; i < n; i++) {
            const m = M[(i * 7 + 3) % M.length]; if (!m) break;
            const a = Math.max(0, Math.sin(t * 2.2 + i * 1.9)); if (a < 0.7 || m.x < vx0 || m.x > vx1) continue;
            ctx.globalAlpha = (a - 0.7) * 3 * Math.min(1, (c - 0.4) * 2); ctx.fillRect(m.x - 6 + (i % 5) * 3, m.y - 5, 1.6, 1.6);
          }
          ctx.globalAlpha = 1;
        }
      }
    };

    /* ---------- Santa hats (citizens, arcade stars, the Mr. Toasty logo) ---------- */
    const _drawCitizenXm = drawCitizen;
    drawCitizen = function (c, t) {
      _drawCitizenXm(c, t);
      if (DBG.indexOf('h') >= 0) return;
      if (c.state === "inside" || c.spin > 0) return;
      if (c.xmh === undefined) c.xmh = (!TYPES[c.type].hat && chance(0.45)) ? 1 : 0;
      if (!c.xmh) return;
      const sc = c.sc, walking = c.state === "walk";
      const bob = walking ? Math.abs(Math.sin(c.phase)) * 1.5 * sc : 0;
      const by = c.y - c.z - 43 * sc - bob;
      const hs = sc * (c.skull ? 0.95 : 1.0);
      ctx.globalAlpha = c.alpha;
      ctx.save(); ctx.translate(c.x - 1 * sc, by + (c.skull ? 11 : 12) * sc); ctx.rotate(c.state === "dance" ? Math.sin(c.phase) * 0.25 : -0.08);
      ctx.drawImage(XS.hat, -15 * hs, -24 * hs, 30 * hs, 26 * hs);
      ctx.restore(); ctx.globalAlpha = 1;
    };
    const _drawStarXm = drawStar;
    drawStar = function (st, t) {
      _drawStarXm(st, t);
      if (!atlasReady || st.state === "inside" || !st.r) return;
      if (st.xmh === undefined) st.xmh = (st.r.role !== "enemy" && hash((st.r.id || "").length * 7 + (st.r.name || "").length) < 0.62) || /toasty/i.test(st.r.id || st.r.name || "") ? 1 : 0;
      if (!st.xmh) return;
      const f = starFrame(st); if (!f) return;
      const H = st.H, W = f[2] * H / f[3];
      const walking = st.state === "walk", sit = st.state === "sit" || st.state === "lounge";
      const bob = walking ? -Math.abs(Math.sin(st.phase * Math.PI * 1.3)) * 2.2 * st.sc : (sit ? 3 : 0);
      const hw = Math.max(16, Math.min(W * 0.62, H * 0.52));
      ctx.globalAlpha = st.alpha === undefined ? 1 : st.alpha;
      ctx.save(); ctx.translate(st.x + (st.face < 0 ? -1 : 1) * W * 0.04, st.y - st.z + bob - H * (sit ? 0.9 : 0.97) + hw * 0.18);
      if (st.state === "lounge") ctx.rotate(-0.32 * (st.face || 1));
      ctx.rotate(-0.1);
      ctx.drawImage(XS.hat, -hw / 2, -hw * 0.87, hw, hw * 0.87);
      ctx.restore(); ctx.globalAlpha = 1;
    };
    function drawLogoHat(t) {
      if (!logoReady) return;
      const r = logoRect(), bob = Math.sin(t * 0.9) * 3, sz = r.w * 0.17;
      ctx.save(); ctx.translate(r.x + r.w * 0.295, r.y + bob + r.h * 0.285); ctx.rotate(-0.12 + (reduced ? 0 : Math.sin(t * 1.3) * 0.03));
      ctx.drawImage(XS.hat, -sz * 0.5, -sz * 0.87, sz, sz * 0.87);
      ctx.restore();
    }
    const _drawLogoSignXm = drawLogoSign;
    drawLogoSign = function (t) { _drawLogoSignXm(t); drawLogoHat(t); };

    /* ---------- SNOWFALL weather event ---------- */
    WX_NEW.snowfall = 1;
    WX_ALIAS.snow = "snowfall"; WX_ALIAS.snowfall = "snowfall"; WX_ALIAS.xsnow = "snowfall"; WX_ALIAS.flurry = "snowfall"; WX_ALIAS.blizzard = "snowfall"; WX_ALIAS.snowday = "snowfall"; WX_ALIAS.crumbsnow = "snow";
    const XLINES = ["SNOW DAY!", "It's snowing!", "Build a snow-toast!", "Ho ho toast!", "Cold toast, hot cocoa", "Merry Toastmas!", "My crust is frozen", "Catch a flake!", "Jingle crumbs!", "Is that Santa's Cybertruck?"];
    const XLINES_SKULL = ["Frosty bones", "Chilly rattle", "Snow bones!", "Jingle bones", "Skullz in the snow"];
    function view() { return camMode ? { x0: cam.x - 30, y0: cam.y - 20, x1: cam.x + vw / cam.z + 30, y1: cam.y + vh / cam.z + 10 } : { x0: -30, y0: -20, x1: w + 30, y1: h + 10 }; }
    function newFlake(V, fresh) {
      const layer = Math.random(), far = layer < 0.5, mid = layer < 0.85;
      const f = { x: rand(V.x0, V.x1), y: fresh ? rand(V.y0 - 40, V.y1) : V.y0 - rand(4, 40), l: far ? 0 : mid ? 1 : 2, ph: rand(0, TAU), k: Math.random() };
      f.s = far ? rand(2, 3.4) : mid ? rand(4, 7) : rand(8, 14);
      f.vy = (far ? rand(26, 48) : mid ? rand(48, 86) : rand(80, 130));
      f.gy = rand(L.hz + 10, h - 50); f.a = far ? rand(0.7, 0.95) : mid ? rand(0.8, 1) : rand(0.55, 0.85);
      return f;
    }
    function xmEndOther() {
      if (weather.kind === "acid") endAcidExits(); else endNewWeather();
    }
    function startSnowfall(dur, force) {
      if (weather.kind === "snowfall") { if (force) weather.t = Math.min(weather.t, 3); return; }
      if (weather.kind) { if (!force) return; xmEndOther(); }
      weather = { kind: "snowfall", t: 0, dur: dur || rand(48, 64) };
      drops.length = 0; X.flakes.length = 0;
      setBanner(S.neon.snowday, 7);
      logEvent("Snow day in Toaster Town. Merry Christmas!");
      sfx("ding");
      for (let i = 0; i < citizens.length; i++) {
        const c = citizens[i]; if (c.state === "inside" || c.family) continue;
        if (chance(0.22)) say(c, pick(c.skull ? XLINES_SKULL : XLINES), 2.4);
        else if (chance(0.1)) { const p = danceSpot(); leaveQueue(c); releaseArcade(c); walkTo(c, p.x, p.y, "dance"); c.timer = rand(5, 9); }
      }
    }
    const _startWeatherXm = startWeather;
    startWeather = function (kind, dur, force) {
      const k = normWeather(kind);
      if (k === "snowfall") { startSnowfall(dur, force); return; }
      _startWeatherXm(kind, dur, force);
    };
    EVENTS.snow = EVENTS.snowfall = function () { if (!weather.kind) startSnowfall(); };

    function updateDrawSnowfall(dt) {
      weather.t += dt;
      if (weather.t > weather.dur) { weather.kind = null; X.flakes.length = 0; X.nextSnow = rand(110, 170); syncBtn(); return; }
      const fade = Math.max(0, Math.min(1, weather.t / 2.4, (weather.dur - weather.t) / 2.6));
      const u = weather.t / weather.dur, heavy = 1 + 0.55 * Math.max(0, Math.sin(clamp((u - 0.25) / 0.5, 0, 1) * Math.PI));
      ctx.fillStyle = "rgba(130,165,230," + (0.07 * fade) + ")"; ctx.fillRect(0, 0, w, h);
      if (reduced) return; /* no falling flakes for reduced motion: the pile-up still happens */
      const V = view(), target = (lite ? 95 : 190) * heavy * fade * (quality >= 2 ? 0.6 : 1);
      while (X.flakes.length < target) X.flakes.push(newFlake(V, true));
      if (X.flakes.length > target + 6) X.flakes.length = Math.floor(target);
      const wind = Math.sin(time * 0.27) * 22 + Math.sin(time * 0.071) * 14 + 8 * heavy;
      /* far flakes: one batched fillStyle per colour */
      ctx.fillStyle = "#fff"; let pass0 = 0;
      for (let i = 0; i < X.flakes.length; i++) {
        const f = X.flakes[i];
        f.y += f.vy * dt; f.x += (wind * (0.4 + f.l * 0.35) + Math.sin(time * (0.9 + f.k) + f.ph) * (8 + f.l * 6)) * dt;
        if (f.y > V.y1 || f.y > f.gy + 40 * f.l) { X.flakes[i] = newFlake(V, false); continue; }
        if (f.x > V.x1) f.x = V.x0; else if (f.x < V.x0) f.x = V.x1;
        if (f.l === 0) { ctx.globalAlpha = f.a; ctx.fillRect(f.x, f.y, f.s, f.s); pass0++; }
      }
      for (let i = 0; i < X.flakes.length; i++) {
        const f = X.flakes[i]; if (f.l === 0) continue;
        ctx.globalAlpha = f.a;
        if (f.l === 1) { const sp = f.k < 0.08 ? XS.flakeY : f.k > 0.95 ? XS.flakeC : XS.flake; const z = f.s * 1.5; ctx.drawImage(sp, f.x - z / 2, f.y - z / 2, z, z); }
        else if (f.k > 0.5) { const z = f.s * 1.35; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.ph + time * 0.5); ctx.drawImage(XS.crystal, -z / 2, -z / 2, z, z); ctx.restore(); }
        else { const z = f.s * 1.4; ctx.drawImage(XS.flake, f.x - z / 2, f.y - z / 2, z, z); }
      }
      ctx.globalAlpha = 1;
    }
    const _updateDrawWeatherXm = updateDrawWeather;
    updateDrawWeather = function (dt) {
      if (weather.kind === "snowfall") { updateDrawSnowfall(dt); return; }
      _updateDrawWeatherXm(dt);
    };

    /* snow pile-up + melt, lights show, santa, timers: run once per frame with the events */
    function startSanta() {
      if (reduced || X.santa || !sleighOk) return;
      const dir = chance(0.5) ? 1 : -1, wd = clamp(L.k * 250, 170, 270);
      X.santa = { x: dir > 0 ? -wd : w + wd, dir: dir, wd: wd, y: L.hz * 0.4, t: 0, dropT: 0.35, ph: rand(0, TAU) };
      setBanner(S.neon.santa, 6); logEvent("Santa Cybertruck is flying over town!"); sfx("honk");
    }
    function updateDrawSanta(dt, t) {
      const s = X.santa; if (!s) return;
      s.t += dt; s.x += s.dir * (w + s.wd * 2) / 17 * dt;
      const y = s.y + Math.sin(s.t * 1.4 + s.ph) * 7, ah = sleigh.naturalHeight / sleigh.naturalWidth * s.wd;
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.22; ctx.drawImage(S.glow, s.x - s.wd * 0.7, y - ah * 1.3, s.wd * 1.4, ah * 2.6); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      ctx.save(); ctx.translate(s.x, y); if (s.dir < 0) ctx.scale(-1, 1); ctx.rotate(Math.sin(s.t * 1.4 + s.ph) * 0.03);
      ctx.drawImage(sleigh, -s.wd / 2, -ah / 2, s.wd, ah); ctx.restore();
      s.dropT -= dt;
      if (s.dropT <= 0 && s.x > 40 && s.x < w - 40) {
        s.dropT = rand(1.1, 1.9);
        const gx = s.x - s.dir * s.wd * 0.1 + rand(-40, 40), gy = rand(L.by0 + 40, L.bottom - 20);
        dropCrumb(gx, gy, rand(170, 240), 0); dropCrumb(gx + rand(-14, 14), gy + rand(-6, 6), rand(150, 220), 0);
        burst(s.x, y + ah * 0.3, 6, "#ff4d4d");
      }
      if ((s.dir > 0 && s.x > w + s.wd) || (s.dir < 0 && s.x < -s.wd)) X.santa = null;
    }
    const _drawAttractionFxXm = typeof drawAttractionFx === "function" ? drawAttractionFx : null;
    /* santa flies behind the foreground: draw with the sky bits */
    const _updateDrawSkyXm = updateDrawSky;
    updateDrawSky = function (dt) { _updateDrawSkyXm(dt); updateDrawSanta(dt, time); };

    const _updateEventsXm = updateEvents;
    updateEvents = function (dt, t) {
      _updateEventsXm(dt, t);
      /* snow cover: builds while it snows, then melts slowly down to a light dusting */
      if (weather.kind === "snowfall") X.cover = Math.min(1, X.cover + dt / 36 * Math.min(1, weather.t / 3));
      else X.cover = Math.max(X.floor, X.cover - dt / 210);
      X.show = Math.max(0, X.show - dt * 0.55);
      if (!quiet) {
        X.nextSnow -= dt; if (X.nextSnow <= 0) { if (!weather.kind) { startSnowfall(); X.nextSnow = rand(110, 170); } else X.nextSnow = rand(8, 14); }
        X.nextSanta -= dt; if (X.nextSanta <= 0) { if (document.visibilityState !== "hidden") startSanta(); X.nextSanta = rand(150, 240); }
      }
    };
    EVENTS.santa = startSanta;
    EVENTS.treelight = function () { X.show = 1.5; setBanner(S.neon.treelit, 5); logEvent("The town tree is lit! Merry Christmas"); sfx("ding"); if (X.big) burst(X.big.x, X.big.y - 150 * X.big.sc, 24, YELLOW); for (let i = 0; i < 6; i++) { const c = pick(citizens); if (c && c.state !== "inside") say(c, pick(["Ooooh!", "So pretty!", "Merry Toastmas!", "Ho ho ho!"]), 2.2); } };
    X.nextSnow = Q.get("weather") ? 99999 : 22;

    /* tap the town tree to light it up */
    const _tapAtXm = tapAt;
    tapAt = function (x, y) {
      const T = X.big;
      if (T && Math.abs(x - T.x) < 48 * T.sc * 1.7 && y > T.y - 120 * T.sc * 1.7 && y < T.y + 6 && !starAt(x, y) && !citizenAt(x, y)) { fadeHint(); trigger("treelight"); return; }
      _tapAtXm(x, y);
    };

    /* ---------- Snow button ---------- */
    const btn = document.createElement("button");
    btn.id = "snow-btn"; btn.type = "button"; btn.setAttribute("aria-pressed", "false");
    btn.title = "Start or stop the snow"; btn.textContent = "\u2744 Snow";
    const st = document.createElement("style");
    st.textContent = "#snow-btn{position:fixed;left:10px;bottom:112px;z-index:3;pointer-events:auto;cursor:pointer;background:#000;color:#FFD400;border:1px solid #FFD400;font:inherit;font-size:10px;letter-spacing:.12em;text-transform:uppercase;padding:7px 10px;touch-action:manipulation;-webkit-tap-highlight-color:transparent;text-shadow:0 0 8px rgba(255,212,0,.45)}" +
      "#snow-btn:hover,#snow-btn:focus-visible,#snow-btn.on{background:#FFD400;color:#000;text-shadow:none}" +
      "@media (max-width:700px){#snow-btn{bottom:118px;font-size:10px;padding:9px 11px}}";
    document.head.appendChild(st); document.body.appendChild(btn);
    function syncBtn() { const on = weather.kind === "snowfall"; btn.classList.toggle("on", on); btn.setAttribute("aria-pressed", on ? "true" : "false"); }
    btn.addEventListener("click", function (e) {
      e.stopPropagation(); fadeHint();
      if (weather.kind === "snowfall") { weather.dur = Math.min(weather.dur, weather.t + 2.6); }
      else startSnowfall(rand(50, 70), true);
      syncBtn();
    });
    btn.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    setInterval(syncBtn, 1000);
    if (elHint) elHint.textContent = elHint.textContent + " \u00b7 Tap the town tree";
    const sub = document.querySelector("#hud .sub"); if (sub) { const sp = document.createElement("span"); sp.textContent = " \u00b7 Christmas Edition"; sub.appendChild(sp); }
    if (!quiet) setTimeout(function () { if (!banner) setBanner(S.neon.xmas, 6); }, 2500);
    window.addEventListener("load", syncBtn);
    window.ToasterTownXm = { cover: function () { return X.cover; }, show: function () { X.show = 1.5; }, santa: startSanta, snow: function (d) { startSnowfall(d, true); } };
  })();

  /* ---------- boot ---------- */
  resize(); lastMobile = isMobile; lastCam = camMode;
  function setCamHint() { if (elHint && camMode) elHint.textContent = "Pinch to zoom · Drag to pan · Double-tap to zoom · Tap stars & enemies"; }
  bakeAllSprites();
  buildWorld();
  if (camMode) { camGoDefault(false); setCamHint(); }
  loadVisits();
  populate();
  loadTracks();
  loadFeed();
  setInterval(loadFeed, 60000);
  window.addEventListener("load", startLoop);
  startLoop();
  if (forcedEvent) setTimeout(function () { forcedEvent.split(",").forEach(function (n) { trigger(n.trim()); }); }, 600);
  if (forcedWeather) setTimeout(function () { startWeather(forcedWeather, 28, true); }, 500);
  if (forcedLaunch && typeof forceStarshipLaunch === "function") setTimeout(function () { forceStarshipLaunch(); }, 700);
  if (forcedBowl && typeof forceBowlSession === "function") setTimeout(function () { forceBowlSession(); }, 600);

  window.ToasterTown = {
    trigger: trigger,
    sprinkleAt: function (x, y) { sprinkleAt(x, y, 8); },
    tap: tapAt,
    broadcast: function (text) { if (text) { feed.posts = [{ id: String(Date.now()), text: text }].concat(feed.posts || []); lastPostId = feed.posts[0].id; refreshTicker(); } broadcastPulse(); logEvent("New post on Twitter"); },
    play: toggleRadio,
    places: function () { return places.map(function (p) { return { id: p.id, href: p.href, x: p.x + p.w / 2, y: p.y + p.h * 0.6 }; }); },
    sound: toggleSound,
    stats: function () { return { fps: Math.round(fps), quality: quality, citizens: citizens.length, inside: census.inside, trucks: trucks.length, offroad: trucks.filter(function (t) { return !!t.off; }).length, airborne: trucks.filter(function (t) { return t.air; }).length, sky: sky.length, stars: stars.length, enemies: census.enemies || 0, dust: dust.length, crumbs: crumbs.length, bubbles: bubbles.length, weather: weather.kind, w: w, h: h, dpr: dpr, mobile: isMobile }; },
    starList: function () { return stars.map(function (st) { return { id: st.r.id, name: st.r.name, game: st.r.game, role: st.r.role, state: st.state, x: Math.round(st.x), y: Math.round(st.y), h: Math.round(st.H) }; }); },
    startAcid: startAcid,
    startWeather: startWeather,
    launch: function () { if (typeof forceStarshipLaunch === "function") forceStarshipLaunch(); },
    bowl: function () { if (typeof forceBowlSession === "function") forceBowlSession(); },
    tagAll: function (sec) { for (let i = 0; i < stars.length; i++) if (stars[i].state !== "inside") stars[i].tag = sec || 12; },
    tagEnemies: function (sec) { for (let i = 0; i < stars.length; i++) if (stars[i].state !== "inside" && stars[i].r.role === "enemy") stars[i].tag = sec || 14; },
    layout: function () { return buildings.map(function (b) { return { id: b.id, x: b.x, by: b.by, k: b.k, cw: b.body && b.body.cw, ch: b.body && b.body.ch, x0: b.x0, x1: b.x1, doorX: b.doorX, doorY: b.doorY }; }); },
    _dbg: function (k) { if (k === "nostars") { stars.length = 0; } if (k === "nosky") { sky.length = 0; } if (k === "notrucks") { trucks.length = 0; } },
    tagStar: function (id) { for (let i = 0; i < stars.length; i++) if (stars[i].r.id === id) stars[i].tag = 4; },
    cam: function () { return { camMode: camMode, z: cam.z, x: cam.x, y: cam.y, zMin: cam.zMin, zMax: cam.zMax, zDef: cam.zDef, vw: vw, vh: vh, w: w, h: h, touchAction: cam.touchAction, anim: !!cam.anim }; },
    setCam: function (z, wx, wy, dur) { camTo(z, wx, wy, vw / 2, vh / 2, dur || 0); },
    camReset: function () { camGoDefault(false); },
    camFit: function () { camTo(cam.zMin, w / 2, h / 2, vw / 2, vh / 2, 0); },
    dbg8: function () { return { rd: { on: rd.on, x: rd.x, y: rdAlt(), dir: rd.dir, sc: rdScale() }, sig: L.avs.map(function (a, i) { return { i: i, ax: a.ax, main: mainGo(i), av: avGo(i), ph: sigPhase(i) }; }), ry: L.ry, mh: L.mainHalf, hw: avHalf(L.ry), st: L.st, stg: stGeom() && { n: stGeom().n, stalls: stGeom().stalls.map(function (s) { return { x: s.x, y: s.y, car: !!s.car }; }) }, trucks: trucks.map(function (t) { return { x: Math.round(t.x), y: Math.round(t.y), dir: t.dir, road: t.road, v: t.curV, chg: t.chg && t.chg.ph, off: !!t.off, s: t.s }; }), cat: cat && cat.on ? { x: cat.x, y: cat.y } : null, props: street.map(function (p) { return [p.type, Math.round(p.x), Math.round(p.y)]; }) }; },
    pause: function () { hidden = true; running = false; if (audio) audio.pause(); },
    resume: function () { hidden = false; startLoop(); }
  };
})();
