/* Therapy Toaster Glitch Machine.
   100% client-side: drop a picture, pick a glitch style, save a looping GIF. Nothing is uploaded.
   Mounts into #ttgm-root (full page) and/or #ttgm-home (Home widget). No globals. */
(function () {
  'use strict';

  var BASE = 'https://therapytoaster.github.io/tt-live/';
  var FULL_URL = '/glitch-machine';
  var SIZE = 440;            // square GIF output, px
  var FRAMES = 8;            // frames per loop
  var DELAY = 9;             // 1/100 s per frame

  var STYLES = [
    { id: 'rgb', label: 'RGB TEAR' },
    { id: 'vhs', label: 'VHS STATIC' },
    { id: 'corrupt', label: 'CORRUPT' },
    { id: 'toasted', label: 'TOASTED' },
    { id: 'tracking', label: 'VHS TRACKING' },
    { id: 'sort', label: 'PIXEL SORT' },
    { id: 'datamosh', label: 'DATAMOSH' },
    { id: 'shift', label: 'RGB SHIFT' },
    { id: 'scan', label: 'SCANLINE TEAR' },
    { id: 'crush', label: 'BIT CRUSH' },
    { id: 'wave', label: 'WAVE WARP' }
  ];
  var LEVELS = [
    { id: 'super-low', label: 'SUPER LOW', k: 0.25, mix: 0.3, desc: 'Barely there. Just a hint of distortion.' },
    { id: 'low', label: 'LOW', k: 0.5, mix: 0.65, desc: 'Light distortion. Your picture stays clear.' },
    { id: 'medium', label: 'MEDIUM', k: 1, mix: 1, desc: 'A balanced mix of glitch and original picture.' },
    { id: 'high', label: 'HIGH', k: 1.9, mix: 1, desc: 'Strong, unmistakable distortion.' },
    { id: 'corrupt', label: 'CORRUPT', k: 3, mix: 1, desc: 'Maximum chaos: shattered blocks, smears and scrambled colors.' }
  ];
  var FRAME_OPTIONS = [
    { frames: 8, delay: 9 },
    { frames: 12, delay: 8 },
    { frames: 16, delay: 6 },
    { frames: 24, delay: 5 }
  ];
  var DEFAULT_FRAMES = 12;

  // Coty's own Skull Art, hosted on therapytoaster.github.io (CORS: access-control-allow-origin *).
  var SAMPLES = [
    { name: 'Mr. Toasty Acid Skull', full: 'alt-art/mr-toasty-acid-skull.jpg', thumb: 'alt-art/mr-toasty-acid-skull-thumb.jpg' },
    { name: 'Gold & Black Split Skull', full: 'glitch-machine/skulls/gold-black-split-skull.jpg', thumb: 'glitch-machine/skulls/gold-black-split-skull-thumb.jpg' },
    { name: 'Halo X-Eye Skull', full: 'alt-art/halo-x-eye-skull.jpg', thumb: 'alt-art/halo-x-eye-skull-thumb.jpg' },
    { name: 'The 3 Skullz (Neon Chrome & Crystal)', full: 'glitch-machine/skulls/three-skullz-neon-chrome-crystal.jpg', thumb: 'glitch-machine/skulls/three-skullz-neon-chrome-crystal-thumb.jpg' },
    { name: 'Dripping Skull Crest', full: 'alt-art/dripping-skull-crest.jpg', thumb: 'alt-art/dripping-skull-crest-thumb.jpg' },
    { name: 'Golden Splatter: CRT Scanline Skull', full: 'glitch-machine/skulls/golden-splatter-crt-scanline-skull.jpg', thumb: 'glitch-machine/skulls/golden-splatter-crt-scanline-skull-thumb.jpg' },
    { name: 'Midnight Skull: Mr. Toasty Portrait', full: 'glitch-machine/skulls/midnight-skull-mr-toasty-portrait.jpg', thumb: 'glitch-machine/skulls/midnight-skull-mr-toasty-portrait-thumb.jpg' },
    { name: 'Neon Pink Skull Signal Tear', full: 'glitch-machine/skulls/neon-pink-skull-signal-tear.jpg', thumb: 'glitch-machine/skulls/neon-pink-skull-signal-tear-thumb.jpg' },
    { name: 'Toasted: Chrome Cyborg Skull', full: 'glitch-machine/skulls/toasted-chrome-cyborg-skull.jpg', thumb: 'glitch-machine/skulls/toasted-chrome-cyborg-skull-thumb.jpg' },
    { name: 'Crimson Crystal Skull', full: 'glitch-machine/skulls/crimson-crystal-skull.jpg', thumb: 'glitch-machine/skulls/crimson-crystal-skull-thumb.jpg' },
    { name: 'Chrome Flame Skull', full: 'glitch-machine/skulls/chrome-flame-skull.jpg', thumb: 'glitch-machine/skulls/chrome-flame-skull-thumb.jpg' },
    { name: 'Cherry Bomb Skull', full: 'glitch-machine/skulls/cherry-bomb-skull.jpg', thumb: 'glitch-machine/skulls/cherry-bomb-skull-thumb.jpg' }
  ];
  var DEFAULT_SAMPLE = 0;

  /* ======================= GIF89a encoder (self-contained) ======================= */

  // Median-cut palette from sampled pixels. Returns array of [r,g,b].
  function medianCut(data, maxColors, stride) {
    var px = [];
    for (var i = 0; i < data.length; i += 4 * stride) px.push([data[i], data[i + 1], data[i + 2]]);
    if (!px.length) return [[0, 0, 0]];
    var boxes = [px];
    function range(box) {
      var mn = [255, 255, 255], mx = [0, 0, 0];
      for (var j = 0; j < box.length; j++) for (var c = 0; c < 3; c++) { var v = box[j][c]; if (v < mn[c]) mn[c] = v; if (v > mx[c]) mx[c] = v; }
      var r = [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]];
      var ch = r[1] > r[0] ? 1 : 0; if (r[2] > r[ch]) ch = 2;
      return { ch: ch, span: r[ch] };
    }
    while (boxes.length < maxColors) {
      var best = -1, bestScore = 0, bestCh = 0;
      for (var b = 0; b < boxes.length; b++) {
        if (boxes[b].length < 2) continue;
        var rg = range(boxes[b]);
        var score = rg.span * Math.sqrt(boxes[b].length);
        if (score > bestScore) { bestScore = score; best = b; bestCh = rg.ch; }
      }
      if (best < 0) break;
      var box = boxes[best], ch = bestCh;
      box.sort(function (p, q) { return p[ch] - q[ch]; });
      var mid = box.length >> 1;
      boxes.splice(best, 1, box.slice(0, mid), box.slice(mid));
    }
    return boxes.map(function (bx) {
      var r = 0, g = 0, bl = 0;
      for (var j = 0; j < bx.length; j++) { r += bx[j][0]; g += bx[j][1]; bl += bx[j][2]; }
      var n = bx.length || 1;
      return [Math.round(r / n), Math.round(g / n), Math.round(bl / n)];
    });
  }

  // Map RGBA pixels to palette indices, with a 15-bit cache for speed.
  function applyPalette(data, pal, cache) {
    var n = data.length >> 2, out = new Uint8Array(n);
    if (!cache) cache = new Int16Array(32768).fill(-1);
    for (var i = 0, p = 0; i < n; i++, p += 4) {
      var r = data[p], g = data[p + 1], b = data[p + 2];
      var key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      var idx = cache[key];
      if (idx < 0) {
        var bd = Infinity; idx = 0;
        for (var k = 0; k < pal.length; k++) {
          var dr = r - pal[k][0], dg = g - pal[k][1], db = b - pal[k][2];
          var d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
          if (d < bd) { bd = d; idx = k; if (!d) break; }
        }
        cache[key] = idx;
      }
      out[i] = idx;
    }
    return out;
  }

  function GifWriter() {
    this.buf = new Uint8Array(1 << 16); this.len = 0;
  }
  GifWriter.prototype.need = function (n) {
    if (this.len + n <= this.buf.length) return;
    var size = this.buf.length; while (size < this.len + n) size *= 2;
    var nb = new Uint8Array(size); nb.set(this.buf.subarray(0, this.len)); this.buf = nb;
  };
  GifWriter.prototype.byte = function (b) { this.need(1); this.buf[this.len++] = b & 255; };
  GifWriter.prototype.short = function (v) { this.byte(v); this.byte(v >> 8); };
  GifWriter.prototype.str = function (s) { for (var i = 0; i < s.length; i++) this.byte(s.charCodeAt(i)); };
  GifWriter.prototype.bytes = function () { return this.buf.slice(0, this.len); };

  // LZW-compress palette indices (min code size 8) into GIF sub-blocks.
  function lzwEncode(indices, w) {
    var minCode = 8, clear = 1 << minCode, end = clear + 1;
    var dict = new Map();
    var codeSize = minCode + 1, next = end + 1;
    var cur = 0, curBits = 0;
    var block = new Uint8Array(255), bl = 0;
    function outByte(b) { block[bl++] = b; if (bl === 255) { w.byte(255); w.need(255); w.buf.set(block, w.len); w.len += 255; bl = 0; } }
    function emit(code) {
      cur |= code << curBits; curBits += codeSize;
      while (curBits >= 8) { outByte(cur & 255); cur >>= 8; curBits -= 8; }
    }
    emit(clear);
    var prefix = indices[0];
    for (var i = 1; i < indices.length; i++) {
      var k = indices[i];
      var key = (prefix << 8) | k;
      var found = dict.get(key);
      if (found !== undefined) { prefix = found; continue; }
      emit(prefix);
      if (next < 4096) {
        dict.set(key, next++);
        if (next > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {
        emit(clear); dict.clear(); codeSize = minCode + 1; next = end + 1;
      }
      prefix = k;
    }
    emit(prefix);
    emit(end);
    if (curBits > 0) outByte(cur & 255);
    if (bl > 0) { w.byte(bl); w.need(bl); w.buf.set(block.subarray(0, bl), w.len); w.len += bl; }
    w.byte(0);
  }

  // frames: array of index arrays (same palette). palette: [[r,g,b]...]
  function* encodeGif(frames, width, height, palette, delay, transparent) {
    var w = new GifWriter();
    var bits = 1; while ((1 << bits) < palette.length) bits++;
    if (bits < 1) bits = 1;
    var tableSize = 1 << bits;
    w.str('GIF89a');
    w.short(width); w.short(height);
    w.byte(0x80 | ((bits - 1) << 4) | (bits - 1)); // global table, color resolution, table size
    w.byte(0); w.byte(0);
    for (var i = 0; i < tableSize; i++) { var c = palette[i] || [0, 0, 0]; w.byte(c[0]); w.byte(c[1]); w.byte(c[2]); }
    // Netscape loop forever
    w.byte(0x21); w.byte(0xFF); w.byte(11); w.str('NETSCAPE2.0'); w.byte(3); w.byte(1); w.short(0); w.byte(0);
    for (var f = 0; f < frames.length; f++) {
      var delta = f > 0 && transparent != null;
      var pixels = frames[f];
      if (delta) {
        pixels = new Uint8Array(frames[f].length);
        var prev = frames[f - 1];
        for (var di = 0; di < pixels.length; di++) pixels[di] = frames[f][di] === prev[di] ? transparent : frames[f][di];
      }
      w.byte(0x21); w.byte(0xF9); w.byte(4); w.byte(delta ? 0x05 : 0x04); w.short(delay); w.byte(delta ? transparent : 0); w.byte(0); // keep previous frame
      w.byte(0x2C); w.short(0); w.short(0); w.short(width); w.short(height); w.byte(0);
      w.byte(8);
      lzwEncode(pixels, w);
      yield f;
    }
    w.byte(0x3B);
    return w.bytes();
  }

  /* ======================= glitch engine ======================= */

  function rng(seed) {
    return function () {
      seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  // Shift one channel horizontally by dx (wrapping within the row).
  function shiftChannel(src, dst, N, ch, dx) {
    dx = Math.round(dx);
    for (var y = 0; y < N; y++) {
      var row = y * N;
      for (var x = 0; x < N; x++) {
        var sx = x - dx; if (sx < 0) sx += N; else if (sx >= N) sx -= N;
        dst[(row + x) * 4 + ch] = src[(row + sx) * 4 + ch];
      }
    }
  }

  // Copy a horizontal band [y0,y1) shifted by dx, wrapping.
  function shiftBand(buf, N, y0, y1, dx, tmp) {
    dx = Math.round(dx); if (!dx) return;
    y0 = clamp(y0, 0, N); y1 = clamp(y1, 0, N);
    for (var y = y0; y < y1; y++) {
      var row = y * N * 4;
      tmp.set(buf.subarray(row, row + N * 4));
      for (var x = 0; x < N; x++) {
        var sx = x - dx; sx %= N; if (sx < 0) sx += N;
        var d = row + x * 4, s = sx * 4;
        buf[d] = tmp[s]; buf[d + 1] = tmp[s + 1]; buf[d + 2] = tmp[s + 2]; buf[d + 3] = 255;
      }
    }
  }

  function scanlines(buf, N, strength, offset) {
    for (var y = offset % 3; y < N; y += 3) {
      var row = y * N * 4;
      for (var x = 0; x < N; x++) { var p = row + x * 4; buf[p] *= strength; buf[p + 1] *= strength; buf[p + 2] *= strength; }
    }
  }

  function noiseBand(buf, N, y0, y1, amount, rnd) {
    y0 = clamp(y0, 0, N); y1 = clamp(y1, 0, N);
    for (var y = y0; y < y1; y++) {
      var row = y * N * 4;
      for (var x = 0; x < N; x++) {
        if (rnd() < amount) {
          var v = rnd() * 255, p = row + x * 4;
          buf[p] = buf[p] * 0.35 + v * 0.65; buf[p + 1] = buf[p + 1] * 0.35 + v * 0.65; buf[p + 2] = buf[p + 2] * 0.35 + v * 0.65;
        }
      }
    }
  }

  // Render one glitched frame from the base pixels into out.
  function glitchFrame(base, out, N, style, k, frameIndex, tmp, count) {
    count = count || FRAMES;
    var f = Math.floor(frameIndex * FRAMES / count);
    var rnd = rng(frameIndex * 7919 + style.length * 131 + 17);
    var t = frameIndex / count;
    out.set(base);

    if (style === 'rgb') {
      var off = (3 + 7 * Math.abs(Math.sin(t * Math.PI * 2 + 0.6))) * k + 1;
      var dir = f % 2 ? 1 : -1;
      shiftChannel(base, out, N, 0, off * dir);
      shiftChannel(base, out, N, 2, -off * dir);
      var slices = Math.round(3 + 3 * k);
      for (var s = 0; s < slices; s++) {
        var y0 = Math.floor(rnd() * N), h = Math.floor(4 + rnd() * 26 * k);
        shiftBand(out, N, y0, y0 + h, (rnd() * 2 - 1) * 40 * k, tmp);
      }
      if (f === 3 || f === 6) { // hard tear burst
        var by = Math.floor(rnd() * N * 0.8);
        shiftBand(out, N, by, by + Math.floor(18 + 30 * k), (rnd() < 0.5 ? -1 : 1) * 70 * k, tmp);
      }
      scanlines(out, N, 0.78, f);
    }

    else if (style === 'vhs') {
      // tracking band rolls down the frame
      var bandY = Math.floor(((t + 0.15) % 1) * (N + 80)) - 40;
      var bandH = Math.floor(26 + 22 * k);
      shiftBand(out, N, bandY, bandY + bandH, Math.sin(f * 1.7) * 34 * k + (rnd() * 2 - 1) * 10 * k, tmp);
      noiseBand(out, N, bandY, bandY + bandH, 0.35, rnd);
      // horizontal sync jitter: wavy rows
      var src = new Uint8ClampedArray(out);
      var amp = 3.5 * k;
      for (var y = 0; y < N; y++) {
        var dx = Math.round(Math.sin(y * 0.045 + f * 0.9) * amp + (rnd() < 0.06 * k ? (rnd() * 2 - 1) * 18 * k : 0));
        if (!dx) continue;
        var row = y * N * 4;
        for (var x = 0; x < N; x++) {
          var sx = (x - dx) % N; if (sx < 0) sx += N;
          var d = row + x * 4, sp = row + sx * 4;
          out[d] = src[sp]; out[d + 1] = src[sp + 1]; out[d + 2] = src[sp + 2];
        }
      }
      // chroma bleed
      var bleed = new Uint8ClampedArray(out);
      shiftChannel(bleed, out, N, 0, 2 * k);
      shiftChannel(bleed, out, N, 2, -2 * k);
      // static noise bands
      var nb = 1 + Math.round(k);
      for (var n = 0; n < nb; n++) { var ny = Math.floor(rnd() * N); noiseBand(out, N, ny, ny + Math.floor(3 + rnd() * 10), 0.5, rnd); }
      // head-switching noise at the bottom
      noiseBand(out, N, N - Math.floor(6 + 5 * k), N, 0.55, rnd);
      shiftBand(out, N, N - Math.floor(6 + 5 * k), N, 12 * k, tmp);
      scanlines(out, N, 0.72, 0);
    }

    else if (style === 'corrupt') {
      // blocky datamosh tile shifts
      var tile = Math.round(N / (k > 1.5 ? 7 : 9));
      var tiles = Math.round(4 + 6 * k);
      var snap = new Uint8ClampedArray(out);
      for (var q = 0; q < tiles; q++) {
        var tx = Math.floor(rnd() * (N / tile)) * tile, ty = Math.floor(rnd() * (N / tile)) * tile;
        var ox = Math.round((rnd() * 2 - 1) * tile * 1.2 * k), oy = Math.round((rnd() * 2 - 1) * tile * 0.5 * k);
        var tw = tile * (rnd() < 0.3 ? 2 : 1);
        for (var yy = 0; yy < tile; yy++) {
          var dy = ty + yy; if (dy >= N) break;
          var sy = clamp(dy - oy, 0, N - 1);
          for (var xx = 0; xx < tw; xx++) {
            var dxx = tx + xx; if (dxx >= N) break;
            var sxx = clamp(dxx - ox, 0, N - 1);
            var d = (dy * N + dxx) * 4, sp2 = (sy * N + sxx) * 4;
            out[d] = snap[sp2]; out[d + 1] = snap[sp2 + 1]; out[d + 2] = snap[sp2 + 2];
          }
        }
      }
      // heavy slice tears
      var hs = Math.round(2 + 3 * k);
      for (var h2 = 0; h2 < hs; h2++) {
        var hy = Math.floor(rnd() * N), hh = Math.floor(8 + rnd() * 40 * k);
        shiftBand(out, N, hy, hy + hh, (rnd() * 2 - 1) * 90 * k, tmp);
      }
      // channel split on torn slices
      var pre = new Uint8ClampedArray(out);
      shiftChannel(pre, out, N, 0, (f % 2 ? 1 : -1) * 6 * k);
      shiftChannel(pre, out, N, 2, (f % 2 ? -1 : 1) * 6 * k);
      // solarize / invert flash frame
      if ((f === 2 && k >= 1) || (k > 1.5 && f === 5)) {
        for (var p3 = 0; p3 < out.length; p3 += 4) {
          out[p3] = 255 - out[p3];
          out[p3 + 1] = out[p3 + 1] > 128 ? 255 - out[p3 + 1] : out[p3 + 1];
          out[p3 + 2] = 255 - out[p3 + 2];
        }
      } else if (f === 6 && k >= 1) {
        for (var p4 = 0; p4 < out.length; p4 += 4) { // posterize crush
          out[p4] = out[p4] & 0xC0; out[p4 + 1] = out[p4 + 1] & 0xC0; out[p4 + 2] = out[p4 + 2] & 0xE0;
        }
      }
      scanlines(out, N, 0.85, f);
    }

    else { // toasted
      // duotone bursts: map luminance to yellow/black, or cyan/magenta, in bands
      var burst = (f === 1 || f === 4 || f === 6);
      if (burst) {
        var bands = 2 + Math.round(k);
        for (var bb = 0; bb < bands; bb++) {
          var yb = Math.floor(rnd() * N), hb = Math.floor(14 + rnd() * 60 * k);
          var mode = bb % 3;
          for (var y2 = yb; y2 < Math.min(N, yb + hb); y2++) {
            var row2 = y2 * N * 4;
            for (var x2 = 0; x2 < N; x2++) {
              var p5 = row2 + x2 * 4;
              var L = (out[p5] * 0.299 + out[p5 + 1] * 0.587 + out[p5 + 2] * 0.114) / 255;
              if (mode === 0) { out[p5] = 255 * L; out[p5 + 1] = 212 * L; out[p5 + 2] = 0; }
              else if (mode === 1) { out[p5] = 0; out[p5 + 1] = 240 * L; out[p5 + 2] = 255 * L; }
              else { out[p5] = 255 * L; out[p5 + 1] = 0; out[p5 + 2] = 200 * L; }
            }
          }
        }
      } else {
        // subtle warm toast: push toward yellow highlights
        for (var p6 = 0; p6 < out.length; p6 += 4) {
          out[p6] = Math.min(255, out[p6] * 1.05 + 4);
          out[p6 + 2] = out[p6 + 2] * 0.9;
        }
      }
      // slice tearing
      var ts = Math.round(3 + 3 * k);
      for (var s3 = 0; s3 < ts; s3++) {
        var ty2 = Math.floor(rnd() * N), th = Math.floor(5 + rnd() * 30 * k);
        shiftBand(out, N, ty2, ty2 + th, (rnd() * 2 - 1) * 50 * k, tmp);
      }
      // yellow / cyan / magenta channel split
      var pre2 = new Uint8ClampedArray(out);
      var sp3 = (2 + 5 * Math.abs(Math.sin(t * Math.PI * 2))) * k;
      shiftChannel(pre2, out, N, 0, sp3);
      shiftChannel(pre2, out, N, 2, -sp3 * 0.8);
      if (f === 5) { var fy = Math.floor(rnd() * N * 0.8); shiftBand(out, N, fy, fy + Math.floor(20 + 26 * k), (rnd() < 0.5 ? -1 : 1) * 80 * k, tmp); }
      // CRT scanlines
      scanlines(out, N, 0.7, 0);
      for (var y3 = 1; y3 < N; y3 += 3) { // slight RGB mask shimmer
        var row3 = y3 * N * 4;
        for (var x3 = (f % 3); x3 < N; x3 += 3) { var p7 = row3 + x3 * 4; out[p7 + 1] = Math.min(255, out[p7 + 1] * 1.06); }
      }
    }
    for (var a = 3; a < out.length; a += 4) out[a] = 255;
  }


  var NEW_STYLES = ['tracking', 'sort', 'datamosh', 'shift', 'scan', 'crush', 'wave'];
  var BORDERS = [
    { id: 'classic', label: 'Classic Toaster' },
    { id: 'hazard', label: 'Hazard Stripes' },
    { id: 'film', label: 'Film Strip' },
    { id: 'neon', label: 'Neon Double' },
    { id: 'none', label: 'No Border' }
  ];
  function wrap(v, N) { v %= N; if (v < 0) v += N; return v; }
  function brightness(a, p) { return a[p] * 0.299 + a[p + 1] * 0.587 + a[p + 2] * 0.114; }
  function putPixel(src, dst, s, d) { dst[d] = src[s]; dst[d + 1] = src[s + 1]; dst[d + 2] = src[s + 2]; }

  function renderExtraStyle(base, out, N, style, k, t, rnd) {
    var TAU = Math.PI * 2, x, y, p, i, b;
    var angle = t * TAU;
    var src = new Uint8ClampedArray(base);
    var S = N / 440;

    if (style === 'tracking') {
      // Rolling tape: the whole picture slips vertically behind a wide tracking seam.
      var roll = Math.round(N * (0.10 + 0.12 * Math.sin(angle + 0.8)) * Math.min(k, 2.4) + 12 * S);
      var centers = [wrap(Math.round(N * (0.28 + t)), N)];
      if (k >= 1) centers.push(wrap(Math.round(N * (0.73 + t)), N));
      if (k >= 1.9) centers.push(wrap(Math.round(N * (0.50 - t)), N));
      var width = (12 + 24 * k) * S;
      for (y = 0; y < N; y++) {
        var track = 0;
        for (b = 0; b < centers.length; b++) {
          var dist = Math.abs(y - centers[b]); dist = Math.min(dist, N - dist);
          if (dist < width) track = Math.max(track, 1 - dist / width);
        }
        var jitter = track * (18 + 38 * k) * S * Math.sin(y * 0.21 + angle * 2);
        var sy = wrap(y - roll, N);
        for (x = 0; x < N; x++) {
          p = (y * N + x) * 4;
          var sx = wrap(x - Math.round(jitter), N);
          var sp = (sy * N + sx) * 4;
          var chroma = (sy * N + wrap(sx - Math.round((5 + 9 * k) * S), N)) * 4;
          var ghost = (sy * N + wrap(sx + Math.round((8 + 12 * k) * S), N)) * 4;
          var L = brightness(src, sp);
          for (var c = 0; c < 3; c++) {
            var v = L + ((c === 1 ? src[sp + c] : src[chroma + c]) - L) * 0.72;
            v = 15 + v * 0.80 + (src[ghost + c] - v) * 0.16;
            if (track > 0) {
              var stripe = (y % 5 < 2) ? 185 : 55;
              v = v * (1 - track * 0.65) + stripe * track * 0.65;
            }
            out[p + c] = v * (y % 3 === 0 ? 0.82 : 1);
          }
          out[p] += 5; out[p + 2] += 9;
        }
      }
    }

    else if (style === 'sort') {
      // Vertical pixel-sorted drips, with a few horizontal sorted bands at stronger settings.
      var columns = Math.max(1, Math.ceil(N / (18 * S)));
      var order = new Int32Array(N);
      for (b = 0; b < columns; b++) {
        var x0 = Math.floor(b * 18 * S), x1 = Math.min(N, Math.floor((b + 1) * 18 * S));
        var runs = k >= 1.9 ? 3 : k >= 0.9 ? 2 : 1;
        for (var run = 0; run < runs; run++) {
          if (k < 0.6 && rnd() < 0.45) continue;
          var len = Math.min(N, Math.max(4, Math.round(N * (0.08 + rnd() * 0.20) * Math.sqrt(k) * (0.85 + 0.15 * Math.sin(angle + b)))));
          var start = Math.floor(rnd() * (N - len + 1));
          for (x = x0; x < x1; x++) {
            var list = new Array(len);
            for (i = 0; i < len; i++) list[i] = ((start + i) * N + x) * 4;
            var reverse = (b % 3 === 0);
            list.sort(function (a1, a2) { return (brightness(src, a1) - brightness(src, a2)) * (reverse ? -1 : 1); });
            var offset = Math.floor((0.5 + 0.5 * Math.sin(angle)) * Math.min(12, len * 0.12) * k);
            for (i = 0; i < len; i++) putPixel(src, out, list[wrap(i + offset, len)], ((start + i) * N + x) * 4);
          }
        }
      }
      if (k >= 1.8) {
        for (y = Math.floor(N * 0.62); y < Math.floor(N * (0.62 + Math.min(0.16, 0.05 * k))); y++) {
          var rowList = new Array(Math.floor(N * 0.65));
          for (i = 0; i < rowList.length; i++) rowList[i] = (y * N + Math.floor(N * 0.17) + i) * 4;
          rowList.sort(function (a1, a2) { return brightness(src, a1) - brightness(src, a2); });
          for (i = 0; i < rowList.length; i++) putPixel(src, out, rowList[i], (y * N + Math.floor(N * 0.17) + i) * 4);
        }
      }
    }

    else if (style === 'datamosh') {
      // Block smear: macroblocks drift, and selected blocks drag a column of pixels sideways.
      var blocks = Math.round(3 + 7 * k);
      for (b = 0; b < blocks; b++) {
        var bw = Math.round((30 + rnd() * (40 + 30 * k)) * S);
        var bh = Math.round((20 + rnd() * (35 + 22 * k)) * S);
        var bx = Math.floor(rnd() * N), by = Math.floor(rnd() * N);
        var phase = rnd() * TAU;
        var mx = Math.round(Math.cos(angle + phase) * 55 * k * S);
        var my = Math.round(Math.sin(angle + phase) * 35 * k * S);
        var mode = b % 3;
        for (y = by; y < Math.min(N, by + bh); y++) {
          for (x = bx; x < Math.min(N, bx + bw); x++) {
            var qx = wrap(x + mx, N), qy = wrap(y + my, N);
            if (mode === 1) qx = wrap(bx + mx + Math.floor((x - bx) * 0.12), N);
            else if (mode === 2) {
              var sizeCell = Math.max(2, Math.round((5 + 5 * k) * S));
              qx = wrap(Math.floor(qx / sizeCell) * sizeCell, N);
              qy = wrap(Math.floor(qy / sizeCell) * sizeCell, N);
            }
            p = (y * N + x) * 4;
            putPixel(src, out, (qy * N + qx) * 4, p);
          }
        }
      }
    }

    else if (style === 'shift') {
      // Smooth two-axis color separation; no tearing, so each color channel ghosts cleanly.
      var sep = (12 + 20 * Math.min(k, 3)) * k * 0.65;
      sep = (4 + 25 * k) * S;
      var rx = Math.round(Math.cos(angle + 0.5) * sep), ry = Math.round(Math.sin(angle + 0.5) * sep * 0.65);
      for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
        p = (y * N + x) * 4;
        out[p] = src[(wrap(y - ry, N) * N + wrap(x - rx, N)) * 4];
        out[p + 1] = src[p + 1];
        out[p + 2] = src[(wrap(y + ry, N) * N + wrap(x + rx, N)) * 4 + 2];
      }
    }

    else if (style === 'scan') {
      // Alternating fine horizontal strips tear in opposite directions.
      var group = Math.max(2, Math.round((5 + 3 * Math.min(k, 2)) * S));
      for (y = 0; y < N; y++) {
        var g = Math.floor(y / group);
        var dir = (g + Math.floor(t * 8)) % 2 ? 1 : -1;
        var amount = Math.round(dir * (5 + 22 * k) * S * (0.65 + 0.35 * Math.sin(angle + g * 0.7)));
        var dark = y % 4 === 0;
        for (x = 0; x < N; x++) {
          p = (y * N + x) * 4;
          var from = (y * N + wrap(x - amount, N)) * 4;
          var mul = dark ? Math.max(0.15, 0.75 - 0.18 * k) : 1;
          out[p] = src[from] * mul; out[p + 1] = src[from + 1] * mul; out[p + 2] = src[from + 2] * mul;
        }
      }
      var gaps = Math.ceil(1 + 3 * k);
      for (b = 0; b < gaps; b++) {
        var gy = Math.floor(rnd() * N), gh = Math.max(2, Math.round((2 + rnd() * 5 * k) * S));
        for (y = gy; y < Math.min(N, gy + gh); y++) for (x = 0; x < N; x++) {
          p = (y * N + x) * 4;
          out[p] = b % 2 ? 0 : 255; out[p + 1] = b % 2 ? 240 : 212; out[p + 2] = b % 2 ? 255 : 0;
        }
      }
    }

    else if (style === 'crush') {
      // Chunky pixels, ordered dithering and very few color levels.
      var bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      var pixel = Math.max(2, Math.round((2 + 5 * k) * S * (0.85 + 0.25 * Math.sin(angle + 1))));
      var levels = k < 0.4 ? 12 : k < 0.7 ? 7 : k < 1.4 ? 4 : k < 2.5 ? 3 : 2;
      var step = 255 / (levels - 1);
      for (y = 0; y < N; y++) for (x = 0; x < N; x++) {
        p = (y * N + x) * 4;
        var cx0 = Math.min(N - 1, Math.floor(x / pixel) * pixel + Math.floor(pixel / 2));
        var cy0 = Math.min(N - 1, Math.floor(y / pixel) * pixel + Math.floor(pixel / 2));
        var cp = (cy0 * N + cx0) * 4;
        var dither = (bayer[(y % 4) * 4 + (x % 4)] / 16 - 0.5) * step * 0.65;
        for (var cc = 0; cc < 3; cc++) out[p + cc] = Math.round((src[cp + cc] + dither) / step) * step;
      }
      if (k >= 1) {
        var crushBlocks = Math.round(2 * k);
        for (b = 0; b < crushBlocks; b++) {
          var ax = Math.floor(rnd() * N * 0.8), ay = Math.floor(rnd() * N * 0.8);
          var aw = Math.round(N * (0.08 + rnd() * 0.15)), ah = Math.round(N * 0.08);
          for (y = ay; y < Math.min(N, ay + ah); y++) for (x = ax; x < Math.min(N, ax + aw); x++) {
            p = (y * N + x) * 4;
            out[p + (b % 3)] = 255 - out[p + (b % 3)];
          }
        }
      }
    }

    else if (style === 'wave') {
      // Liquid displacement in both directions, looping seamlessly.
      for (y = 0; y < N; y++) {
        var wx = Math.sin(y / N * TAU * (2 + Math.min(2, k * 0.6)) + angle) * 28 * k * S;
        for (x = 0; x < N; x++) {
          var wy = Math.cos(x / N * TAU * 2 - angle) * 22 * k * S + Math.sin((x + y) / N * TAU + angle) * 8 * k * S;
          var fx = wrap(x + wx, N), fy = wrap(y + wy, N);
          var ix = Math.floor(fx), iy = Math.floor(fy), ax0 = fx - ix, ay0 = fy - iy;
          var ix1 = ix + 1 === N ? 0 : ix + 1, iy1 = iy + 1 === N ? 0 : iy + 1;
          var p00 = (iy * N + ix) * 4, p10 = (iy * N + ix1) * 4;
          var p01 = (iy1 * N + ix) * 4, p11 = (iy1 * N + ix1) * 4;
          p = (y * N + x) * 4;
          for (var wc = 0; wc < 3; wc++) {
            var top = src[p00 + wc] + (src[p10 + wc] - src[p00 + wc]) * ax0;
            var bot = src[p01 + wc] + (src[p11 + wc] - src[p01 + wc]) * ax0;
            out[p + wc] = top + (bot - top) * ay0;
          }
        }
      }
    }
  }

  // Corrupt adds localized shattered blocks, mirrored chunks and dragged color trails
  // while preserving the character of the selected style.
  function shatter(out, N, t, rnd) {
    var src = new Uint8ClampedArray(out);
    var blocks = 12;
    for (var b = 0; b < blocks; b++) {
      var bw = Math.floor(N * (0.12 + rnd() * 0.32));
      var bh = Math.floor(N * (0.06 + rnd() * 0.20));
      var bx = Math.floor(rnd() * (N - bw + 1)), by = Math.floor(rnd() * (N - bh + 1));
      var ox = Math.floor(N * (rnd() - 0.5) * 0.8), oy = Math.floor(N * (rnd() - 0.5) * 0.6);
      for (var y = 0; y < bh; y++) for (var x = 0; x < bw; x++) {
        var sx = bx + x + ox, sy = by + y + oy, mode = b % 4;
        if (mode === 0) sx = bx + bw - 1 - x + ox;
        if (mode === 1) sx = bx + Math.floor(x / 12) * 3 + ox;
        if (mode === 2) sy = by + bh - 1 - y + oy;
        var sp = (wrap(sy, N) * N + wrap(sx, N)) * 4;
        var p = ((by + y) * N + bx + x) * 4;
        if (mode === 3) {
          out[p] = 255 - src[sp + 1]; out[p + 1] = src[sp + 2]; out[p + 2] = 255 - src[sp];
        } else {
          putPixel(src, out, sp, p);
          if (mode === 0) { out[p] = src[sp + 2]; out[p + 2] = src[sp]; }
        }
      }
    }
  }

  // Give the original styles a clearly visible intensity difference on every frame,
  // including the quieter frames of Toasted.
  function legacyIntensity(out, N, level, f, count, tmp) {
    var shift = [2, 10, 18, 32, 0][level];
    var bands = [1, 3, 5, 8, 0][level];
    if (!bands) return;
    var rnd = rng(f * 1013 + 827);
    var direction = Math.floor(f * 8 / count) % 2 ? -1 : 1;
    for (var b = 0; b < bands; b++) {
      var y = Math.floor(((b + 0.2 + rnd() * 0.6) / bands) * N);
      var h = Math.max(3, Math.floor(N * [0.025, 0.055, 0.085, 0.12, 0][level]));
      var dx = [4, 18, 34, 60, 0][level] * (b % 2 ? -1 : 1) * direction * (0.75 + rnd() * 0.5);
      shiftBand(out, N, y, Math.min(N, y + h), dx * N / 440, tmp);
    }
    var src = new Uint8ClampedArray(out);
    shiftChannel(src, out, N, 0, shift * direction * N / 440);
    shiftChannel(src, out, N, 2, -shift * direction * N / 440);
  }

  function renderGlitch(base, out, N, style, level, f, tmp, count) {
    var L = LEVELS[level];
    var rnd = rng(f * 3571 + level * 971 + style.charCodeAt(0) * 101 + 43);
    // Keep low-level full-frame flashes from overpowering the picture.
    if (NEW_STYLES.indexOf(style) >= 0) {
      out.set(base);
      renderExtraStyle(base, out, N, style, L.k, f / count, rnd);
    } else {
      glitchFrame(base, out, N, style, L.k, f, tmp, count);
      legacyIntensity(out, N, level, f, count, tmp);
    }
    if (L.id === 'corrupt') shatter(out, N, f / count, rnd);
    if (L.mix < 1) {
      for (var p = 0; p < out.length; p += 4) {
        out[p] = base[p] + (out[p] - base[p]) * L.mix;
        out[p + 1] = base[p + 1] + (out[p + 1] - base[p + 1]) * L.mix;
        out[p + 2] = base[p + 2] + (out[p + 2] - base[p + 2]) * L.mix;
      }
    }
    for (var a = 3; a < out.length; a += 4) out[a] = 255;
  }

  function drawBorder(buf, N, border) {
    if (!border || border === 'classic') { drawFrame(buf, N); return; }
    if (border === 'none') return;
    var inset = Math.round(N * 0.036) + 7;
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var edge = Math.min(x, y, N - 1 - x, N - 1 - y);
      if (edge >= inset) continue;
      var color = [0, 0, 0];
      if (border === 'hazard') {
        if (edge >= 2 && edge < inset - 3) color = Math.floor((x + y) / Math.max(4, N / 36)) % 2 ? [255, 212, 0] : [0, 0, 0];
        else if (edge === inset - 1) color = [255, 212, 0];
      } else if (border === 'film') {
        color = [12, 12, 12];
        if (y < inset || y >= N - inset) {
          var fx = x % Math.round(N / 12);
          if (fx > N * 0.018 && fx < N * 0.058 && edge > N * 0.012 && edge < N * 0.036) color = [235, 230, 215];
        }
        if (edge === inset - 1) color = [255, 212, 0];
      } else if (border === 'neon') {
        if (edge === 2 || edge === 3 || edge === 4) color = [255, 212, 0];
        else if (edge === inset - 5 || edge === inset - 4 || edge === inset - 3) color = [255, 212, 0];
        else if (edge > 4 && edge < 7 || edge === inset - 6 || edge === inset - 2) color = [110, 88, 0];
      }
      var p = (y * N + x) * 4;
      buf[p] = color[0]; buf[p + 1] = color[1]; buf[p + 2] = color[2]; buf[p + 3] = 255;
    }
  }

  // Therapy Toaster frame: black border, yellow rule, RGB split edges.
  function drawFrame(buf, N) {
    var B = Math.round(N * 0.036);          // border thickness
    function px(x, y, r, g, b) { if (x < 0 || y < 0 || x >= N || y >= N) return; var p = (y * N + x) * 4; buf[p] = r; buf[p + 1] = g; buf[p + 2] = b; buf[p + 3] = 255; }
    function rect(x0, y0, x1, y1, r, g, b) { for (var y = y0; y < y1; y++) for (var x = x0; x < x1; x++) px(x, y, r, g, b); }
    function ring(inset, thick, r, g, b) {
      rect(inset, inset, N - inset, inset + thick, r, g, b);
      rect(inset, N - inset - thick, N - inset, N - inset, r, g, b);
      rect(inset, inset, inset + thick, N - inset, r, g, b);
      rect(N - inset - thick, inset, N - inset, N - inset, r, g, b);
    }
    // black border
    ring(0, B, 0, 0, 0);
    // RGB edge split just inside the border
    ring(B, 2, 0, 240, 255);
    ring(B + 2, 3, 255, 212, 0);
    ring(B + 5, 2, 255, 0, 200);
    // outer yellow hairline
    ring(1, 2, 255, 212, 0);
    // corner ticks
    var L = Math.round(N * 0.09), T = 4;
    [[0, 0, 1, 1], [N, 0, -1, 1], [0, N, 1, -1], [N, N, -1, -1]].forEach(function (c) {
      for (var i = 0; i < L; i++) for (var j = 0; j < T; j++) {
        px(c[0] + c[2] * i - (c[2] < 0 ? 1 : 0), c[1] + c[3] * j - (c[3] < 0 ? 1 : 0), 255, 212, 0);
        px(c[0] + c[2] * j - (c[2] < 0 ? 1 : 0), c[1] + c[3] * i - (c[3] < 0 ? 1 : 0), 255, 212, 0);
      }
    });
    // glitch notches on the border
    for (var n = 0; n < 6; n++) {
      var pos = Math.round(N * (0.15 + n * 0.13));
      rect(pos, 0, pos + 10, 3, n % 2 ? 0 : 255, n % 2 ? 240 : 40, n % 2 ? 255 : 80);
      rect(N - 3, pos, N, pos + 10, n % 2 ? 255 : 0, n % 2 ? 40 : 240, n % 2 ? 80 : 255);
    }
  }

  function makeCanvas(N) { var c = document.createElement('canvas'); c.width = c.height = N; return c; }
  function pause() { return new Promise(function (resolve) { setTimeout(resolve, 0); }); }
  function releaseCanvas(c) {
    if (c && c.tagName === 'CANVAS') { c.width = 0; c.height = 0; }
  }
  function releaseDecoded(pic) {
    if (pic && typeof pic.close === 'function') { try { pic.close(); } catch (e) {} }
    if (pic && pic.tagName === 'IMG') { try { pic.removeAttribute('src'); } catch (e) {} }
  }

  // Keep only the downscaled center crop instead of retaining a full-size phone photo.
  function normalizePic(pic) {
    var c = null;
    try {
      var pw = pic.tagName === 'IMG' ? (pic.naturalWidth || pic.width) : (pic.width || pic.naturalWidth);
      var ph = pic.tagName === 'IMG' ? (pic.naturalHeight || pic.height) : (pic.height || pic.naturalHeight);
      if (!pw || !ph) throw new Error('decode');
      var side = Math.min(pw, ph);
      c = makeCanvas(Math.min(side, SIZE * 2));
      var x = c.getContext('2d');
      if (!x) throw new Error('canvas');
      x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(pic, (pw - side) / 2, (ph - side) / 2, side, side, 0, 0, c.width, c.height);
      return c;
    } catch (e) {
      releaseCanvas(c);
      throw e;
    } finally {
      releaseDecoded(pic);
    }
  }

  // Draw source image cover-cropped into an N x N square.
  function squareBase(pic, N, framed) {
    var c = makeCanvas(N), x = c.getContext('2d', { willReadFrequently: true });
    if (!x) throw new Error('canvas');
    try {
      x.fillStyle = '#000'; x.fillRect(0, 0, N, N);
      var inset = framed ? Math.round(N * 0.036) + 7 : 0;
      var box = N - inset * 2;
      var pw = pic.width || pic.naturalWidth, ph = pic.height || pic.naturalHeight;
      var side = Math.min(pw, ph), sx = (pw - side) / 2, sy = (ph - side) / 2;
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(pic, sx, sy, side, side, inset, inset, box, box);
      return x.getImageData(0, 0, N, N).data;
    } finally {
      releaseCanvas(c);
    }
  }

  // Build the looping GIF, yielding between steps so progress remains visible.
  function buildGif(pic, style, level, framed, progress, cancelled, frameCount, border) {
    var t0 = performance.now();
    var option = FRAME_OPTIONS.filter(function (o) { return o.frames === frameCount; })[0] ||
      FRAME_OPTIONS.filter(function (o) { return o.frames === DEFAULT_FRAMES; })[0];
    var count = option.frames;
    var N = SIZE;
    border = !framed ? 'none' : (border || 'classic');
    return pause().then(function () {
      var base, tmp = new Uint8ClampedArray(N * 4), first = null, pal, idx = [];
      var opaquePal, cached = {}, steps = [], prepared = 0, transparent;
      var cache = new Int16Array(32768).fill(-1);
      function check() { if (cancelled && cancelled()) { var e = new Error('cancelled'); e.cancelled = true; throw e; } }
      function report(n, text) { if (progress) progress(n, text); }
      function makeFrame(f) {
        var out = new Uint8ClampedArray(N * N * 4);
        renderGlitch(base, out, N, style, level, f, tmp, count);
        drawBorder(out, N, border);
        return out;
      }
      steps.push(function () {
        base = squareBase(pic, N, border !== 'none');
        report(5, 'Preparing your picture\u2026');
      });
      // Sample representative frames across the loop, including color flashes.
      // Convert each frame to palette indices as soon as possible to limit phone memory use.
      var paletteFrames = [0, 2, 4, 5, 6].map(function (v) { return Math.floor(v * count / 8); });
      paletteFrames.forEach(function (f) {
        steps.push(function () {
          cached[f] = makeFrame(f);
          prepared++;
          report(5 + Math.round(prepared / count * 20), 'Making frame ' + prepared + ' of ' + count + '\u2026');
        });
      });
      steps.push(function () {
        var each = Math.floor(90000 / paletteFrames.length);
        var sampleSrc = new Uint8Array(each * paletteFrames.length * 4);
        var dest = 0;
        paletteFrames.forEach(function (f) {
          var data = cached[f];
          for (var i = 0; i < each; i++) {
            var src = Math.floor(i * N * N / each) * 4;
            sampleSrc[dest++] = data[src]; sampleSrc[dest++] = data[src + 1];
            sampleSrc[dest++] = data[src + 2]; sampleSrc[dest++] = 255;
          }
        });
        pal = medianCut(sampleSrc, 248, 1);
        [[255, 212, 0], [0, 240, 255], [255, 0, 200], [255, 40, 80], [0, 0, 0], [255, 255, 255]].forEach(function (c) {
          if (pal.length < 255) pal.push(c);
        });
        transparent = pal.length;
        opaquePal = pal.slice();
        pal.push([0, 0, 0]);
      });
      for (var j = 0; j < count; j++) {
        (function (f) {
          steps.push(function () {
            var out = cached[f];
            if (!out) { out = makeFrame(f); prepared++; }
            idx.push(applyPalette(out, opaquePal, cache));
            if (f === 0) first = out;
            delete cached[f];
            report(25 + Math.round((f + 1) / count * 40), 'Making GIF\u2026 preparing colors (' + (f + 1) + '/' + count + ')');
          });
        })(j);
      }
      var encoder = null, encoded;
      var chain = Promise.resolve();
      steps.forEach(function (step) {
        chain = chain.then(function () { check(); step(); return pause(); });
      });
      chain = chain.then(function () {
        check();
        encoder = encodeGif(idx, N, N, pal, option.delay, transparent);
        var done = 0;
        function next() {
          check();
          encoded = encoder.next();
          if (encoded.done) return encoded.value;
          done++;
          report(65 + Math.round(done / count * 35), 'Encoding GIF\u2026 ' + done + '/' + count);
          return pause().then(next);
        }
        return next();
      });
      return chain.then(function (bytes) {
        check();
        var blob = new Blob([bytes], { type: 'image/gif' });
        if (!blob.size) throw new Error('empty GIF');
        return { blob: blob, ms: Math.round(performance.now() - t0), frames: count, first: first, size: N };
      });
    });
  }

  /* ======================= image loading ======================= */

  function timed(promise, ms, late) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        done = true;
        var e = new Error('timeout'); e.name = 'TimeoutError'; reject(e);
      }, ms);
      Promise.resolve(promise).then(function (value) {
        if (done) { if (late) late(value); return; }
        done = true; clearTimeout(timer); resolve(value);
      }, function (err) {
        if (done) return;
        done = true; clearTimeout(timer); reject(err);
      });
    });
  }
  function loadBlobImg(blob) {
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { setTimeout(function () { URL.revokeObjectURL(u); }, 30000); ok(im); };
      im.onerror = function () { URL.revokeObjectURL(u); no(new Error('decode')); };
      im.src = u;
    });
  }
  function bitmap(blob, options) {
    return Promise.resolve().then(function () {
      if (!window.createImageBitmap) throw new Error('decode');
      return options ? createImageBitmap(blob, options) : createImageBitmap(blob);
    });
  }
  function decodeSmall(promise) {
    return timed(promise, 20000, releaseDecoded).then(normalizePic);
  }
  function loadBlob(blob) {
    if (!blob || !blob.size) return Promise.reject(new Error('empty'));
    // The image element is the native path used by Safari for photos, including HEIC on iOS.
    return decodeSmall(loadBlobImg(blob)).catch(function () {
      return decodeSmall(bitmap(blob, { imageOrientation: 'from-image' }));
    }).catch(function () {
      return decodeSmall(bitmap(blob));
    });
  }
  function isHeic(f) {
    if (/\.(heic|heif)$/i.test(f.name || '') || /^image\/hei[cf]/i.test(f.type || '')) return Promise.resolve(true);
    return Promise.resolve().then(function () {
      var part = f.slice(0, 32);
      if (part.arrayBuffer) return part.arrayBuffer();
      return new Promise(function (ok, no) {
        var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsArrayBuffer(part);
      });
    }).then(function (buf) {
      var a = new Uint8Array(buf), s = '';
      for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
      return s.slice(4, 8) === 'ftyp' && /heic|heix|hevc|hevx|heim|heis|mif1|msf1/.test(s.slice(8));
    }).catch(function () { return false; });
  }
  function loadUrl(url) {
    return timed(fetch(url, { mode: 'cors', credentials: 'omit' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.blob();
    }), 20000).then(loadBlob);
  }

  /* ======================= UI ======================= */
  /* ======================= UI ======================= */

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function machineMarkup(uid, home) {
    var head = home
      ? '<p class="gm-kicker">Therapy Toaster Glitch Lab</p>' +
        '<h2 class="gm-h">The Glitch Machine<small>Drop a pic. Fry it. Save the GIF.</small></h2>' +
        '<p class="gm-sub">Turn any picture into a looping glitch GIF. It all happens in your browser.</p>'
      : '<p class="gm-panel-h">Fry <b>your</b> picture</p>';
    return '<div class="gm-card"><div class="gm-stripe" aria-hidden="true"></div><div class="gm-row">' +
      '<div class="gm-stage" data-stage title="Drop a picture here">' +
        '<img data-img alt="Glitched looping GIF preview" hidden>' +
        '<p class="gm-hint" data-hint>Loading Mr. Toasty&hellip;</p>' +
        '<span class="gm-badge" data-badge hidden></span>' +
        '<div class="gm-busy" aria-hidden="true"><span>Frying&hellip;</span></div>' +
      '</div>' +
      '<div class="gm-panel">' + head +
        '<div class="gm-btns">' +
          '<input class="gm-file" id="' + uid + '-file" type="file" accept="image/*" data-file>' +
          '<label class="gm-btn gm-pick" for="' + uid + '-file">1. Pick a picture</label>' +
          '<div class="gm-setting" role="group" aria-labelledby="' + uid + '-style-label">' +
            '<div class="gm-setting-label"><span id="' + uid + '-style-label">Glitch style</span><span>' + STYLES.length + ' styles</span></div>' +
            '<div class="gm-choices gm-style-choices">' + STYLES.map(function (st, i) {
              return '<button class="gm-choice" type="button" data-style-choice="' + i + '" aria-pressed="' + (i === 3) + '">' + st.label + '</button>';
            }).join('') + '</div></div>' +
          '<div class="gm-setting" role="group" aria-labelledby="' + uid + '-level-label" aria-describedby="' + uid + '-level-desc">' +
            '<div class="gm-setting-label"><span id="' + uid + '-level-label">Glitch intensity</span></div>' +
            '<div class="gm-choices gm-level-choices">' + LEVELS.map(function (lv, i) {
              return '<button class="gm-choice" type="button" data-level-choice="' + i + '" aria-pressed="' + (i === 2) + '">' + lv.label + '</button>';
            }).join('') + '</div>' +
            '<p class="gm-setting-note" id="' + uid + '-level-desc" data-level-desc>' + LEVELS[2].desc + '</p></div>' +
          '<div class="gm-setting" role="group" aria-labelledby="' + uid + '-frames-label">' +
            '<div class="gm-setting-label"><span id="' + uid + '-frames-label">Animation frames</span><span data-frames-desc></span></div>' +
            '<div class="gm-choices gm-frame-choices">' + FRAME_OPTIONS.map(function (o) {
              return '<button class="gm-choice" type="button" data-frames-choice="' + o.frames + '" aria-pressed="' + (o.frames === DEFAULT_FRAMES) + '">' + o.frames + (o.frames === DEFAULT_FRAMES ? '<small>Default</small>' : '') + '</button>';
            }).join('') + '</div>' +
            '<p class="gm-setting-note">More frames make smoother animation, but larger GIFs that take longer to make.</p></div>' +
          '<div class="gm-border-row"><label for="' + uid + '-border">Border</label>' +
            '<select id="' + uid + '-border" class="gm-border-select" data-border>' + BORDERS.map(function (bd) {
              return '<option value="' + bd.id + '">' + bd.label + '</option>';
            }).join('') + '</select></div>' +
          '<button class="gm-btn gm-save" type="button" data-save disabled>2. Save the GIF</button>' +
          (home ? '<a class="gm-btn gm-full" href="' + FULL_URL + '">Open full Glitch Machine</a>' : '') +
        '</div>' +
        (IN_APP ? '<p class="gm-inapp" data-inapp>Saving may be blocked in this app. Tap the \u2022\u2022\u2022 menu and choose Open in Browser.</p>' : '') +
        '<progress class="gm-progress" data-progress max="100" value="0" aria-label="GIF progress" hidden></progress>' +
        '<p class="gm-msg" data-msg aria-live="polite"></p>' +
        '<button class="gm-btn gm-retry" type="button" data-retry hidden>Try making the GIF again</button>' +
        '<p class="gm-meta" data-meta></p>' +
        '<p class="gm-foot">Nothing is uploaded. Your picture never leaves this device.</p>' +
      '</div>' +
    '</div>' +
    '<section class="gm-result" data-result aria-label="Save your finished GIF" hidden>' +
      '<img class="gm-result-img" data-result-img alt="Finished Glitch Machine GIF. Long-press or right-click to save." width="440" height="440">' +
      '<div class="gm-result-copy">' +
        '<h3>Your GIF is ready</h3>' +
        '<p class="gm-save-hint"><b>Long-press (phone) or right-click to save</b></p>' +
        '<p>Use this image if your GIF didn’t save. On iPhone, choose Save to Photos or Save Image.</p>' +
        (IN_APP ? '<p class="gm-inapp" data-result-inapp>Saving may be blocked in this app. Tap the \u2022\u2022\u2022 menu and choose Open in Browser.</p>' : '') +
        '<div class="gm-result-actions">' +
          '<a class="gm-btn" data-open target="_blank" rel="noopener noreferrer">Open GIF</a>' +
          '<a class="gm-btn gm-download" data-download download="therapytoaster-glitch.gif">Download GIF</a>' +
          '<button class="gm-btn" type="button" data-share-again hidden>Share / Save Image</button>' +
        '</div>' +
        '<button class="gm-close-result" type="button" data-close-result>Close save options</button>' +
      '</div>' +
    '</section></div>';
  }

  function wallMarkup() {
    return '<section class="gm-wall" aria-label="Try it on Mr. Toasty\'s art"><h2>Try it on Mr. Toasty\'s art<small>Click any piece to load it into the machine.</small></h2>' +
      '<div class="gm-grid" data-wall>' + SAMPLES.map(function (s, i) {
        return '<button type="button" class="gm-tile" data-i="' + i + '" aria-label="Glitch ' + esc(s.name) + '">' +
          '<img src="' + BASE + s.thumb + '" loading="lazy" decoding="async" alt="' + esc(s.name) + ' by Therapy Toaster" width="450" height="450">' +
          '<span>' + esc(s.name) + '</span></button>';
      }).join('') + '</div></section>';
  }

var USER_AGENT = navigator.userAgent || '';
  var IN_APP = /Instagram|FBAN|FBAV|FB_IAB|FBIOS|FB4A|Messenger|Twitter|TikTok|musical_ly|BytedanceWebview|ByteLocale|Snapchat|LinkedInApp|Pinterest|MicroMessenger|WhatsApp|\bLine\/|KAKAOTALK|GSA\/|Discord/i.test(USER_AGENT);
  var MOBILE_DEVICE = /Android|iPhone|iPad|iPod/i.test(USER_AGENT) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
    !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);

    function mount(root, home) {
    if (!root || root.getAttribute('data-gm-ready')) return;
    root.setAttribute('data-gm-ready', '1');
    var uid = home ? 'ttgm-home' : 'ttgm-full';
    if (home) {
      root.innerHTML = machineMarkup(uid, true);
    } else {
      root.innerHTML =
        '<header class="gm-hero"><p class="gm-kicker">Therapy Toaster Glitch Lab</p>' +
        '<h1 class="gm-title gm-glitch">The Glitch Machine</h1>' +
        '<p class="gm-tag">Drop a pic. <b>Fry it.</b> Save the GIF.</p>' +
        '<p class="gm-lede">Turn any photo or art piece into a looping glitch GIF. Pick a style, crank the glitch, choose your animation frames and border, and save it. Everything runs in your browser. Nothing is uploaded.</p></header>' +
        machineMarkup(uid, false) + wallMarkup() +
        '<p class="gm-legal">Proudly Veteran-Owned. Glitch Machine by Therapy Toaster.</p>';
    }

    var q = function (s) { return root.querySelector(s); };
    var stage = q('[data-stage]'), img = q('[data-img]'), hint = q('[data-hint]'), badge = q('[data-badge]');
    var file = q('[data-file]'), msg = q('[data-msg]'), meta = q('[data-meta]');
    var bBorder = q('[data-border]'), bSave = q('[data-save]');
    var wall = q('[data-wall]');
    var progress = q('[data-progress]'), result = q('[data-result]');
    var resultImg = q('[data-result-img]'), openLink = q('[data-open]'), downloadLink = q('[data-download]');
    var retry = q('[data-retry]'), shareAgain = q('[data-share-again]');
    var filename = 'therapytoaster-glitch.gif';

    var state = { pic: null, style: 3, level: 2, frames: DEFAULT_FRAMES, border: 'classic', framed: true, blob: null, url: '', job: 0, sample: -1, stillUrl: '', selection: 0, loading: false, rendering: false };
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Retain every exported GIF for the lifetime of this page so delayed downloads
    // and GIFs opened in another tab continue to work.
    var retained = {};
    function keep(url) { if (url) retained[url] = true; }
    function retire(url) {
      if (!url || retained[url]) return;
      setTimeout(function () {
        if (!retained[url] && url !== state.url) URL.revokeObjectURL(url);
      }, 120000);
    }

    function say(t, err) { msg.textContent = t || ''; msg.className = 'gm-msg' + (err ? ' err' : ''); }
    function refreshLabels() {
      root.querySelectorAll('[data-style-choice]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-style-choice') === state.style)); });
      root.querySelectorAll('[data-level-choice]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-level-choice') === state.level)); });
      root.querySelectorAll('[data-frames-choice]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-frames-choice') === state.frames)); });
      q('[data-level-desc]').textContent = LEVELS[state.level].desc;
      var timing = FRAME_OPTIONS.filter(function (o) { return o.frames === state.frames; })[0];
      q('[data-frames-desc]').textContent = (timing.frames * timing.delay / 100).toFixed(2) + ' sec loop';
      bBorder.value = state.border;
      state.framed = state.border !== 'none';
    }
    function markWall() {
      if (!wall) return;
      wall.querySelectorAll('.gm-tile').forEach(function (t) { t.classList.toggle('on', +t.getAttribute('data-i') === state.sample); });
    }
    function controls() {
      var busy = state.loading || state.rendering;
      bSave.disabled = busy || !state.blob;
      bSave.textContent = state.loading ? 'Loading picture\u2026' : (state.rendering ? 'Making GIF\u2026' : '2. Save the GIF');
      stage.setAttribute('aria-busy', busy ? 'true' : 'false');
    }
    function clearGif() {
      var old = state.url;
      state.blob = null; state.url = '';
      retire(old);
      result.hidden = true;
      resultImg.removeAttribute('src');
    }
    function showResult() {
      if (!state.blob || !state.url) return;
      keep(state.url);
      if (resultImg.getAttribute('src') !== state.url) resultImg.src = state.url;
      openLink.href = state.url;
      downloadLink.href = state.url;
      downloadLink.setAttribute('download', filename);
      result.hidden = false;
      shareAgain.hidden = !shareFile(state.blob);
    }

    function render() {
      if (!state.pic) return;
      var job = ++state.job;
      state.rendering = true;
      retry.hidden = true;
      controls();
      stage.classList.add('busy');
      progress.hidden = false; progress.value = 0;
      say('Frying it\u2026 0%');
      // Avoid exporting an outdated GIF while a different one is being made.
      if (!result.hidden) result.classList.add('gm-result-wait');
      buildGif(state.pic, STYLES[state.style].id, state.level, state.framed, function (n, text) {
        if (job !== state.job) return;
        progress.value = n;
        say(text.replace(/\u2026$/, '') + ' \u2014 ' + n + '%');
      }, function () { return job !== state.job; }, state.frames, state.border).then(function (res) {
        if (job !== state.job) return;
        var wasOpen = !result.hidden;
        var newUrl = URL.createObjectURL(res.blob);
        var oldUrl = state.url;
        state.blob = res.blob;
        state.url = newUrl;
        var preview = state.url;
        try {
          if (reduce) {
            // show a still frame instead of the animation
            var c = makeCanvas(res.size), cx = c.getContext('2d');
            cx.putImageData(new ImageData(new Uint8ClampedArray(res.first), res.size, res.size), 0, 0);
            preview = c.toDataURL('image/png');
            releaseCanvas(c);
          }
        } catch (e) { preview = state.url; }
        img.src = preview;
        retire(oldUrl);
        img.hidden = false; hint.hidden = true;
        badge.hidden = false;
        badge.textContent = STYLES[state.style].label + ' / ' + LEVELS[state.level].label;
        meta.textContent = res.size + '\u00d7' + res.size + ' GIF \u00b7 ' + res.frames + ' frames \u00b7 ' + Math.round(res.blob.size / 1024) + ' KB \u00b7 made in ' + res.ms + ' ms' + (reduce ? ' \u00b7 still preview (reduced motion)' : '');
        state.rendering = false;
        controls();
        stage.classList.remove('busy');
        progress.hidden = true;
        result.classList.remove('gm-result-wait');
        if (wasOpen) showResult();
        if (!state.loading) say('Fresh out of the toaster.');
        root.setAttribute('data-gm-ms', String(res.ms));
        root.setAttribute('data-gm-style', STYLES[state.style].id);
      }).catch(function (e) {
        if ((e && e.cancelled) || job !== state.job) return;
        state.rendering = false;
        clearGif();
        controls();
        stage.classList.remove('busy');
        progress.hidden = true;
        result.classList.remove('gm-result-wait');
        retry.hidden = false;
        say('Couldn\u2019t make the GIF. Your device may be low on memory. Try again or pick a smaller picture.', true);
      });
    }

    function beginLoad(text) {
      state.selection++;
      state.loading = true;
      controls();
      say(text);
      return state.selection;
    }
    function acceptPic(pic, sample) {
      // Cancel any older render before releasing the previous picture.
      state.job++;
      var old = state.pic;
      state.pic = pic; state.sample = sample; state.loading = false;
      releaseCanvas(old);
      markWall();
      render();
    }
    function loadFailed(text) {
      state.loading = false;
      controls();
      say(text, true);
    }

    function useFile(f) {
      if (!f) return;
      if (!/^image\//.test(f.type || '') && !/\.(png|jpe?g|gif|webp|bmp|avif|heic|heif)$/i.test(f.name || '')) {
        // Some Android file providers return HEIC files without a name extension or MIME type.
        if (f.type && f.type !== 'application/octet-stream') {
          say('That is not a picture. Try a JPG, PNG, GIF or WebP.', true);
          return;
        }
      }
      var selection = beginLoad('Loading your picture\u2026');
      loadBlob(f).then(function (pic) {
        if (selection !== state.selection) { releaseCanvas(pic); return; }
        acceptPic(pic, -1);
      }).catch(function () {
        return isHeic(f).then(function (heic) {
          if (selection !== state.selection) return;
          if (heic) {
            loadFailed('This browser can\u2019t open that HEIC/HEIF iPhone photo. Convert it to JPG or PNG and try again. On iPhone, you can also take a screenshot or use Settings > Camera > Formats > Most Compatible for new photos.');
          } else if (!f.size) {
            loadFailed('That picture is empty or unavailable. Download it to your device and try again, or choose another picture.');
          } else {
            loadFailed('Can\u2019t read that picture. It may be damaged or too large for this device. Try a smaller JPG, PNG, GIF or WebP.');
          }
        });
      }).catch(function () {
        if (selection === state.selection) loadFailed('Can\u2019t read that picture. Try a different JPG or PNG.');
      });
    }

    function useSample(i, scroll) {
      var s = SAMPLES[i]; if (!s) return;
      var selection = beginLoad('Loading ' + s.name + '\u2026');
      loadUrl(BASE + s.full).catch(function () { return loadUrl(BASE + s.thumb); }).then(function (pic) {
        if (selection !== state.selection) { releaseCanvas(pic); return; }
        acceptPic(pic, i);
        if (scroll) {
          var card = root.querySelector('.gm-card');
          if (card) card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        }
      }).catch(function () {
        if (selection !== state.selection) return;
        loadFailed('Couldn\u2019t load that art piece. Check your connection or pick your own picture.');
        if (!state.pic) hint.textContent = 'Drop a picture here';
      });
    }

    function change(fn) {
      fn();
      refreshLabels();
      render();
      if (state.loading) say('Loading your picture\u2026');
    }
    file.addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      useFile(f);
    });
    [
      ['data-style-choice', 'style'],
      ['data-level-choice', 'level'],
      ['data-frames-choice', 'frames']
    ].forEach(function (control) {
      root.querySelectorAll('[' + control[0] + ']').forEach(function (b) {
        b.addEventListener('click', function () {
          var value = +b.getAttribute(control[0]);
          if (state[control[1]] === value) return;
          change(function () { state[control[1]] = value; });
        });
      });
    });
    bBorder.addEventListener('change', function () {
      var value = bBorder.value;
      if (state.border === value) return;
      change(function () { state.border = value; });
    });
    retry.addEventListener('click', function () { render(); });

    ['dragenter', 'dragover'].forEach(function (ev) { stage.addEventListener(ev, function (e) { e.preventDefault(); stage.classList.add('drag'); }); });
    ['dragleave', 'dragend'].forEach(function (ev) { stage.addEventListener(ev, function () { stage.classList.remove('drag'); }); });
    stage.addEventListener('drop', function (e) {
      e.preventDefault(); stage.classList.remove('drag');
      var dt = e.dataTransfer; if (dt && dt.files && dt.files[0]) useFile(dt.files[0]);
    });
    stage.addEventListener('click', function () { file.click(); });

    function shareFile(blob) {
      if (!MOBILE_DEVICE) return null;
      try {
        if (!blob || !navigator.share || !navigator.canShare || typeof window.File !== 'function') return null;
        var f = new File([blob], filename, { type: 'image/gif' });
        return navigator.canShare({ files: [f] }) ? f : null;
      } catch (e) { return null; }
    }

    function download() {
      var a = null;
      try {
        if (!state.blob) throw new Error('no GIF');
        // Recreate the URL only if one is missing.
        if (!state.url) state.url = URL.createObjectURL(state.blob);
        keep(state.url);
        a = document.createElement('a');
        a.href = state.url;
        a.download = filename;
        a.rel = 'noopener';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        say(IN_APP ? 'Use the GIF below to save it, or open this page in your browser.' :
          'Download started. If the GIF doesn\u2019t appear, use the save options below.');
        return true;
      } catch (e) {
        showResult();
        say('Couldn\u2019t start the download. Long-press (phone) or right-click the GIF below to save it.', true);
        return false;
      } finally {
        if (a) {
          var anchor = a;
          setTimeout(function () { if (anchor.parentNode) anchor.parentNode.removeChild(anchor); }, 60000);
        }
      }
    }

    var sharing = false;
    function save(forceShare) {
      if (state.loading || state.rendering) {
        say('Your GIF is still being made. Please wait a moment and try again.');
        return;
      }
      if (!state.blob) {
        say('There\u2019s no GIF ready to save yet. Pick a picture and try again.', true);
        return;
      }
      showResult();
      var job = state.job, blob = state.blob;
      function currentSay(t, err) { if (job === state.job && blob === state.blob) say(t, err); }
      try {
        var f = shareFile(blob);
        if (f) {
          if (sharing) {
            say('The share menu is already open. You can also save the GIF below.');
            return;
          }
          sharing = true;
          say('Opening save options\u2026 Choose Save Image or Save to Files if available.');
          // Call share directly inside the click handler to preserve the user gesture.
          var pending = navigator.share({ files: [f], title: 'Therapy Toaster Glitch' });
          Promise.resolve(pending).then(function () {
            sharing = false;
            currentSay('Sharing finished. If you don\u2019t see the GIF saved, use the save options below.');
          }, function (e) {
            sharing = false;
            if (job !== state.job || blob !== state.blob) return;
            if (e && e.name === 'AbortError') {
              say('Sharing was canceled. You can still save the GIF below.');
              return;
            }
            // A rejected share may have consumed the user gesture. Keep manual options visible.
            if (navigator.userActivation && navigator.userActivation.isActive && !IN_APP) {
              download();
            } else {
              say('Couldn\u2019t open the share menu. Long-press (phone) or right-click the GIF below, or use Download GIF or Open GIF.', true);
            }
          });
        } else {
          download();
        }
      } catch (e) {
        sharing = false;
        download();
      }
      {
        try {
          // Keep the fallback accessible without interrupting the native share sheet.
          var r = result.getBoundingClientRect();
          if (r.top > window.innerHeight - 100) result.scrollIntoView({ behavior: 'auto', block: 'start' });
        } catch (e) {}
      }
    }

    bSave.addEventListener('click', function () { save(false); });
    shareAgain.addEventListener('click', function () { save(true); });
    openLink.addEventListener('click', function () { keep(state.url); });
    downloadLink.addEventListener('click', function (e) {
      keep(state.url);
      if (!state.url) { e.preventDefault(); say('There\u2019s no GIF ready to save yet.', true); }
      else say('Download started. If nothing happens, long-press (phone) or right-click the GIF to save it.');
    });
    resultImg.addEventListener('error', function () {
      if (!result.hidden && state.blob) {
        if (resultImg.getAttribute('data-retried') !== state.url) {
          // Replace an unreadable preview URL with a fresh one from the retained GIF.
          var old = state.url;
          try {
            state.url = URL.createObjectURL(state.blob);
            keep(state.url);
            resultImg.setAttribute('data-retried', state.url);
            showResult();
            if (img.src === old) img.src = state.url;
          } catch (e) {
            say('Couldn\u2019t display the GIF. Try making it again with a different picture.', true);
          }
        } else {
          say('Couldn\u2019t display the GIF. Try Download GIF or make the GIF again.', true);
        }
      }
    });
    q('[data-close-result]').addEventListener('click', function () { result.hidden = true; });

    if (wall) wall.addEventListener('click', function (e) {
      var b = e.target.closest('.gm-tile'); if (!b) return;
      useSample(+b.getAttribute('data-i'), true);
    });

    refreshLabels();
    useSample(DEFAULT_SAMPLE, false);
  }

  // Reuse the Home page's animated maroon-and-yellow pixel-glitch background.
  // Only the full /glitch-machine page gets it; the Home widget does not.
  function startPageBackground() {
    var root = document.getElementById('ttgm-root');
    var path = location.pathname.replace(/\/+$/, '');
    if (!root || path !== FULL_URL || document.getElementById('ttgm-page-bg')) return;
    var body = document.body;
    var cv = document.createElement('canvas');
    var d = cv.getContext('2d');
    if (!d) return;

    cv.id = 'ttgm-page-bg';
    cv.setAttribute('aria-hidden', 'true');
    // Keep the canvas harmless even if an older cached stylesheet is present.
    cv.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:-1;pointer-events:none;image-rendering:pixelated;';
    var buffer = document.createElement('canvas');
    var h = buffer.getContext('2d');
    if (!h) return;

    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var reduced = !!(mq && mq.matches);
    var W = 0, H = 0, mobile = false, raf = 0, last = -1000, elapsed = 0;
    var nextGlitch = 3200, glitchEnd = 0, destroyed = false;
    var sections = [];

    function addSection(sec) {
      if (!sec || sections.indexOf(sec) !== -1) return;
      if (sec.querySelector('.section-background img,.section-background video,.section-background iframe,.sqs-video-background')) return;
      sec.classList.add('ttgm-bg-section');
      sections.push(sec);
    }
    addSection(root.closest('.page-section'));
    // Include other plain black content sections, leaving decorative bands and the footer alone.
    var all = document.querySelectorAll('#page .page-section');
    for (var i = 0; i < all.length; i++) {
      var sec = all[i];
      if (sec.closest('footer,#footer-sections') || sections.indexOf(sec) !== -1) continue;
      var sb = sec.querySelector('.section-background');
      var cs = getComputedStyle(sec);
      if (cs.backgroundImage !== 'none') continue;
      var own = cs.backgroundColor;
      var inner = sb ? getComputedStyle(sb).backgroundColor : '';
      if ((own === 'rgb(0, 0, 0)' || inner === 'rgb(0, 0, 0)') && !sec.matches('[class*="header"]')) addSection(sec);
    }

    body.insertBefore(cv, body.firstChild);
    body.classList.add('ttgm-bg-active');

    function rand(n) { return Math.random() * n; }

    function draw() {
      var e = reduced ? 0 : elapsed;
      var t = (Math.sin(0.0004 * e) + 1) / 2;
      var grad = h.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, '#05070d');
      grad.addColorStop(0.3 + 0.4 * t, 'rgb(' + (40 + 30 * t | 0) + ',8,12)');
      grad.addColorStop(1, 'rgb(18,15,6)');
      h.fillStyle = grad;
      h.fillRect(0, 0, W, H);

      var n = Math.max(8, W / 12 | 0), drift = 0.01 * e % n, x, y;
      h.strokeStyle = 'rgba(255,212,0,' + ((mobile ? 0.10 : 0.14) + 0.06 * t) + ')';
      h.lineWidth = 1;
      h.beginPath();
      for (x = -n + drift; x < W; x += n) { h.moveTo(x | 0, 0); h.lineTo(x | 0, H); }
      for (y = 0.6 * drift - n; y < H; y += n) { h.moveTo(0, y | 0); h.lineTo(W, y | 0); }
      h.stroke();

      var count = W * H / 48 | 0;
      for (var p = 0; p < count; p++) {
        h.fillStyle = Math.random() < 0.75 ? 'rgba(255,212,0,0.22)' : 'rgba(222,188,19,0.18)';
        h.fillRect(rand(W) | 0, rand(H) | 0, 1, 1);
      }
      h.fillStyle = 'rgba(0,0,0,0.2)';
      for (y = (e / 60 | 0) % 2; y < H; y += 4) h.fillRect(0, y, W, 1);
      var roll = 0.03 * e % (H + 30) - 15;
      h.fillStyle = 'rgba(255,212,0,0.08)';
      h.fillRect(0, roll | 0, W, 3);
      h.fillStyle = 'rgba(246,57,46,0.05)';
      h.fillRect(0, (roll + 5) | 0, W, 1);

      d.globalCompositeOperation = 'source-over';
      d.globalAlpha = 1;
      d.drawImage(buffer, 0, 0);
      if (reduced) return;

      // A few quiet drifting pixel slices keep the background alive between bursts.
      for (var s = 0; s < 3; s++) {
        var sy = Math.floor(((e * (0.006 + s * 0.002) + H * (0.18 + s * 0.29)) % H));
        var sh = Math.min(H - sy, Math.max(2, H * 0.018 | 0));
        var sx = Math.sin(e * 0.0012 + s * 2.1) * W * 0.025;
        d.drawImage(buffer, 0, sy, W, sh, sx, sy, W, sh);
        d.fillStyle = s === 1 ? 'rgba(246,57,46,0.16)' : 'rgba(255,212,0,0.12)';
        d.fillRect((W * (0.5 + 0.5 * Math.sin(e * 0.0007 + s * 2))) | 0, sy, Math.max(12, W * 0.16 | 0), 2);
      }

      if (e >= nextGlitch && !glitchEnd) glitchEnd = e + 160;
      if (glitchEnd && e < glitchEnd) {
        var offset = Math.max(2, W * 0.012 | 0);
        d.globalCompositeOperation = 'lighter';
        d.globalAlpha = 0.16;
        d.drawImage(buffer, -offset, 0);
        d.drawImage(buffer, offset, 0);
        d.globalCompositeOperation = 'source-over';
        d.globalAlpha = 1;
        for (var g = 0; g < 6; g++) {
          var gy = rand(H) | 0, gh = Math.max(1, Math.min(H - gy, 2 + (rand(H * 0.035) | 0)));
          d.drawImage(buffer, 0, gy, W, gh, (Math.random() - 0.5) * W * 0.10, gy, W, gh);
          d.fillStyle = g % 3 === 0 ? 'rgba(12,135,204,0.18)' : g % 3 === 1 ? 'rgba(246,57,46,0.20)' : 'rgba(255,212,0,0.16)';
          d.fillRect(rand(W * 0.8) | 0, gy, W * (0.06 + rand(0.14)), Math.max(1, gh / 2 | 0));
        }
      } else if (glitchEnd) {
        glitchEnd = 0;
        nextGlitch = e + 4500 + rand(4500);
      }
    }

    function active() {
      return !destroyed && root.isConnected && location.pathname.replace(/\/+$/, '') === FULL_URL;
    }
    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      last = -1000;
    }
    function frame(now) {
      raf = 0;
      if (!active()) { destroy(); return; }
      if (document.hidden || reduced) return;
      if (last < 0) { last = now; }
      var dt = now - last;
      if (dt >= (mobile ? 50 : 33)) {
        elapsed += Math.min(dt, 100);
        last = now;
        draw();
      }
      raf = requestAnimationFrame(frame);
    }
    function sync() {
      stop();
      if (destroyed) return;
      if (!active()) { destroy(); return; }
      if (document.hidden) return;
      cv.setAttribute('data-motion', reduced ? 'reduced' : 'animated');
      draw();
      if (!reduced) raf = requestAnimationFrame(frame);
    }
    function resize() {
      if (!active()) { destroy(); return; }
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      mobile = innerWidth < 768;
      var scale = (innerWidth < 700 ? 0.22 : 0.28) * dpr;
      W = Math.max(80, Math.round(innerWidth * scale));
      H = Math.max(60, Math.round(innerHeight * scale));
      cv.width = buffer.width = W;
      cv.height = buffer.height = H;
      d.imageSmoothingEnabled = false;
      draw();
    }
    function motionChange() {
      reduced = !!(mq && mq.matches);
      glitchEnd = 0;
      sync();
    }
    function navigated() {
      if (!active() || !cv.isConnected) destroy();
    }
    var observer = window.MutationObserver ? new MutationObserver(navigated) : null;
    function destroy() {
      if (destroyed) return;
      destroyed = true;
      stop();
      clearInterval(watch);
      if (observer) observer.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('popstate', navigated);
      document.removeEventListener('visibilitychange', sync);
      document.removeEventListener('ttpa:navigated', navigated);
      if (mq) {
        if (mq.removeEventListener) mq.removeEventListener('change', motionChange);
        else if (mq.removeListener) mq.removeListener(motionChange);
      }
      cv.remove();
      body.classList.remove('ttgm-bg-active');
      sections.forEach(function (s) { s.classList.remove('ttgm-bg-section'); });
    }
    // Catch soft navigation that changes the URL before replacing the old content.
    var watch = setInterval(navigated, 750);
    if (observer) {
      observer.observe(body, { childList: true });
      var page = document.getElementById('page');
      if (page) observer.observe(page, { childList: true });
      if (page && page.parentElement) observer.observe(page.parentElement, { childList: true });
    }
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('popstate', navigated);
    document.addEventListener('visibilitychange', sync);
    document.addEventListener('ttpa:navigated', navigated);
    if (mq) {
      if (mq.addEventListener) mq.addEventListener('change', motionChange);
      else if (mq.addListener) mq.addListener(motionChange);
    }
    resize();
    sync();
  }
  function startPageBottom() {
    var root = document.getElementById('ttgm-root');
    if (!root || location.pathname.replace(/\/+$/, '') !== FULL_URL || root.querySelector('.gm-signs')) return;
    var body = document.body;
    var main = root.closest('.page-section');
    var A = BASE + 'glitch-machine/';
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var reduced = !!(mq && mq.matches);
    var section = document.createElement('section');
    section.className = 'gm-signs';
    section.setAttribute('aria-label', 'Mr. Toasty neon signs');
    section.innerHTML =
      '<div class="gm-stripe" aria-hidden="true"></div>' +
      '<div class="gm-signs-grid">' +
        '<a class="gm-sign gm-sign-butter" href="https://www.therapytoaster.com/shop" aria-label="Shop Mr. Toasty\'s merch">' +
          '<img alt="Yellow neon sign reading BUTTER SOLD HERE on a dark brick wall" width="720" height="720" loading="lazy" decoding="async"></a>' +
        '<div class="gm-sign gm-sign-cross">' +
          '<img alt="Mr. Toasty Therapy Toaster neon cross reading Therapy Will Find You" width="720" height="960" loading="lazy" decoding="async">' +
          '<video muted loop playsinline webkit-playsinline preload="none" width="720" height="960" disablepictureinpicture ' +
            'aria-label="Mr. Toasty Therapy Toaster neon cross reading Therapy Will Find You" hidden></video>' +
        '</div>' +
      '</div>';
    root.insertBefore(section, root.querySelector('.gm-legal'));
    body.classList.add('ttgm-bottom-active');
    if (main) main.classList.add('ttgm-bottom-main');

    var butter = section.querySelector('.gm-sign-butter img');
    var poster = section.querySelector('.gm-sign-cross img');
    var video = section.querySelector('video');
    var near = false, visible = false, videoLoaded = false, destroyed = false;
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;

    function setSrc(el, src) {
      if (el.getAttribute('src') !== src) el.setAttribute('src', src);
    }
    function showPoster() {
      video.pause();
      video.autoplay = false;
      video.hidden = true;
      poster.hidden = false;
    }
    function showVideo() {
      if (destroyed || reduced) return;
      video.hidden = false;
      poster.hidden = true;
    }
    video.addEventListener('playing', showVideo);
    function sync() {
      if (destroyed) return;
      var pageActive = section.isConnected && location.pathname.replace(/\/+$/, '') === FULL_URL;
      if (!pageActive) { cleanup(); return; }
      if (!near) return;
      setSrc(butter, A + (reduced ? 'butter-sold-here-v7-still.webp' : 'butter-sold-here-v7.webp'));
      setSrc(poster, A + 'neon-cross-v1-poster.webp');
      if (reduced) { showPoster(); return; }
      if (visible && !document.hidden) {
        if (!videoLoaded) {
          videoLoaded = true;
          video.poster = A + 'neon-cross-v1-poster.webp';
          [['neon-cross-v1.webm','video/webm'],['neon-cross-v1.mp4','video/mp4']].forEach(function (s) {
            var source = document.createElement('source');
            source.src = A + s[0];
            source.type = s[1];
            video.appendChild(source);
          });
          video.load();
        }
        video.autoplay = true;
        var p = video.play();
        if (p && p.catch) p.catch(function () {});
      } else {
        video.pause();
      }
    }
    var io = window.IntersectionObserver ? new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        visible = entry.isIntersecting;
        if (visible) near = true;
      });
      sync();
    }, { rootMargin: '200px 0px', threshold: 0.01 }) : null;
    function motionChange() {
      reduced = !!(mq && mq.matches);
      if (!reduced && videoLoaded && video.readyState >= 2) showVideo();
      sync();
    }
    var watch = setInterval(function () {
      if (!section.isConnected || location.pathname.replace(/\/+$/, '') !== FULL_URL) cleanup();
    }, 750);
    function onNavigate() {
      if (!section.isConnected || location.pathname.replace(/\/+$/, '') !== FULL_URL) cleanup();
    }
    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      clearInterval(watch);
      video.pause();
      if (io) io.disconnect();
      body.classList.remove('ttgm-bottom-active');
      if (main) main.classList.remove('ttgm-bottom-main');
      document.removeEventListener('visibilitychange', sync);
      document.removeEventListener('ttpa:navigated', onNavigate);
      window.removeEventListener('popstate', onNavigate);
      if (mq) {
        if (mq.removeEventListener) mq.removeEventListener('change', motionChange);
        else if (mq.removeListener) mq.removeListener(motionChange);
      }
    }
    document.addEventListener('visibilitychange', sync);
    document.addEventListener('ttpa:navigated', onNavigate);
    window.addEventListener('popstate', onNavigate);
    if (mq) {
      if (mq.addEventListener) mq.addEventListener('change', motionChange);
      else if (mq.addListener) mq.addListener(motionChange);
    }
    if (io) io.observe(section);
    else { near = true; visible = true; sync(); }
  }

  // The shared sign stays in place for every other page, including after soft navigation.
  function hideSharedBottomSign() {
    var root = document.getElementById('ttgm-root');
    if (!root || location.pathname.replace(/\/+$/, '') !== FULL_URL) return;
    if (document.getElementById('ttgm-hide-sign-css')) return;
    var style = document.createElement('style');
    style.id = 'ttgm-hide-sign-css';
    style.textContent = "body.ttgm-bottom-active:has(#ttgm-root) #tt-neon-sign{display:none!important;width:0!important;height:0!important;min-height:0!important;max-height:0!important;margin:0!important;padding:0!important;border:0!important;overflow:hidden!important}";
    document.head.appendChild(style);
    var paused = null;
    var timer;
    function active() {
      return root.isConnected && location.pathname.replace(/\/+$/, '') === FULL_URL &&
        document.body.classList.contains('ttgm-bottom-active');
    }
    function check() {
      if (!active()) {
        style.remove();
        clearInterval(timer);
        document.removeEventListener('ttpa:navigated', check);
        window.removeEventListener('popstate', check);
        if (paused && paused.isConnected) {
          var inView = paused.getBoundingClientRect();
          var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
          if (!reduced && !document.hidden && inView.bottom > -240 && inView.top < window.innerHeight + 240) {
            try { var play = paused.play(); if (play && play.catch) play.catch(function () {}); } catch (e) {}
          }
        }
        return;
      }
      var videos = document.querySelectorAll('#tt-neon-sign video');
      for (var i = 0; i < videos.length; i++) {
        if (!videos[i].paused) { paused = videos[i]; videos[i].pause(); }
      }
    }
    timer = setInterval(check, 750);
    document.addEventListener('ttpa:navigated', check);
    window.addEventListener('popstate', check);
    check();
  }

  function boot() {
    if ((document.getElementById('ttgm-root') || document.getElementById('ttgm-home')) && !document.getElementById('ttgm-upgrade-css')) {
      var upgradeCss = document.createElement('style');
      upgradeCss.id = 'ttgm-upgrade-css';
      upgradeCss.textContent = "\n/* ---------- expanded glitch controls ---------- */\n#ttgm-root .gm-setting,#ttgm-home .gm-setting{flex:1 1 100%;width:100%;min-width:0;margin:2px 0}\n#ttgm-root .gm-setting-label,#ttgm-home .gm-setting-label{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:0 0 7px;color:#FFD400;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.06em}\n#ttgm-root .gm-setting-label>span:last-child:not(:first-child),#ttgm-home .gm-setting-label>span:last-child:not(:first-child){color:#bbb;font-size:11px;font-weight:400;letter-spacing:0;text-transform:none}\n#ttgm-root .gm-choices,#ttgm-home .gm-choices{display:grid;gap:6px;width:100%}\n#ttgm-root .gm-style-choices,#ttgm-home .gm-style-choices{grid-template-columns:repeat(3,minmax(0,1fr))}\n#ttgm-root .gm-level-choices,#ttgm-home .gm-level-choices{grid-template-columns:repeat(5,minmax(0,1fr))}\n#ttgm-root .gm-frame-choices,#ttgm-home .gm-frame-choices{grid-template-columns:repeat(4,minmax(0,1fr))}\n#ttgm-root .gm-choice,#ttgm-home .gm-choice{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;min-height:44px;margin:0;padding:5px 3px;background:#0b0b0b;color:#FFD400!important;border:1px solid rgba(255,212,0,.65);border-radius:0;cursor:pointer;font:700 12px/1.15 \"Courier New\",ui-monospace,Menlo,Consolas,monospace;text-align:center;text-transform:uppercase;letter-spacing:0;overflow-wrap:normal;touch-action:manipulation;transition:background .12s,color .12s}\n#ttgm-root .gm-choice small,#ttgm-home .gm-choice small{font-size:10px;font-weight:400;margin-top:2px;text-transform:none}\n#ttgm-root .gm-choice[aria-pressed=\"true\"],#ttgm-home .gm-choice[aria-pressed=\"true\"]{background:#FFD400;color:#000!important;border-color:#FFD400;box-shadow:inset 0 0 0 1px #000,inset 0 0 0 2px #FFD400}\n@media (hover:hover){#ttgm-root .gm-choice:hover,#ttgm-home .gm-choice:hover{background:#FFD400;color:#000!important}}\n#ttgm-root .gm-setting-note,#ttgm-home .gm-setting-note{margin:6px 0 0;color:#bbb;font-size:11px;line-height:1.35}\n#ttgm-root .gm-border-row,#ttgm-home .gm-border-row{display:flex;align-items:center;gap:12px;width:100%;margin:0 0 4px}\n#ttgm-root .gm-border-row label,#ttgm-home .gm-border-row label{color:#FFD400;font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;flex:0 0 auto}\n#ttgm-root .gm-border-select,#ttgm-home .gm-border-select{appearance:auto;-webkit-appearance:menulist;flex:1;min-width:0;min-height:44px;margin:0;padding:6px 10px;background:#0b0b0b;color:#FFD400;border:1px solid #FFD400;border-radius:0;font:700 16px/1.2 \"Courier New\",ui-monospace,Menlo,Consolas,monospace;color-scheme:dark;cursor:pointer}\n@media (max-width:359px){\n #ttgm-root .gm-style-choices,#ttgm-home .gm-style-choices{grid-template-columns:repeat(2,minmax(0,1fr))}\n #ttgm-root .gm-level-choices,#ttgm-home .gm-level-choices{grid-template-columns:repeat(3,minmax(0,1fr))}\n}\n@media (max-width:480px){#ttgm-root .gm-choice,#ttgm-home .gm-choice{font-size:11px}}\n@media (prefers-reduced-motion:reduce){\n #ttgm-root .gm-choice,#ttgm-root .gm-border-select,#ttgm-home .gm-choice,#ttgm-home .gm-border-select{animation:none!important;transition:none!important}\n}\n";
      document.head.appendChild(upgradeCss);
    }
    // Keep the new controls styled even when the browser has a cached older stylesheet.
    if ((document.getElementById('ttgm-root') || document.getElementById('ttgm-home')) && !document.getElementById('ttgm-save-css')) {
      var css = document.createElement('style');
      css.id = 'ttgm-save-css';
      css.textContent = "/* ---------- saving and fallback options ---------- */\n#ttgm-root [hidden],#ttgm-home [hidden]{display:none!important}\n#ttgm-root .gm-inapp,#ttgm-home .gm-inapp{margin:0;width:100%;padding:10px 12px;background:#000;color:#FFD400;border:1px solid #FFD400;font-size:13px;line-height:1.45}\n#ttgm-root .gm-progress,#ttgm-home .gm-progress{display:block;width:100%;height:10px;margin:0;padding:0;border:1px solid #FFD400;border-radius:0;background:#000;accent-color:#FFD400;-webkit-appearance:none;appearance:none;overflow:hidden}\n#ttgm-root .gm-progress::-webkit-progress-bar,#ttgm-home .gm-progress::-webkit-progress-bar{background:#000}\n#ttgm-root .gm-progress::-webkit-progress-value,#ttgm-home .gm-progress::-webkit-progress-value{background:#FFD400}\n#ttgm-root .gm-progress::-moz-progress-bar,#ttgm-home .gm-progress::-moz-progress-bar{background:#FFD400}\n#ttgm-root .gm-result,#ttgm-home .gm-result{display:grid;grid-template-columns:minmax(0,280px) minmax(0,1fr);gap:26px;align-items:center;margin:0 26px 26px;padding:20px;border:2px solid #FFD400;background:#000;scroll-margin-top:100px}\n#ttgm-root .gm-result.gm-result-wait,#ttgm-home .gm-result.gm-result-wait{display:none!important}\n#ttgm-root .gm-card:has(> .gm-result:not([hidden]):not(.gm-result-wait)) [data-inapp],#ttgm-home .gm-card:has(> .gm-result:not([hidden]):not(.gm-result-wait)) [data-inapp]{display:none!important}\n#ttgm-root .gm-result-img,#ttgm-home .gm-result-img{display:block;width:100%;max-width:280px;height:auto;aspect-ratio:1/1;margin:0 auto;padding:0;border:0;background:#000;object-fit:contain;pointer-events:auto;-webkit-touch-callout:default;-webkit-user-select:auto;user-select:auto;touch-action:manipulation}\n#ttgm-root .gm-result-copy,#ttgm-home .gm-result-copy{min-width:0;display:flex;flex-direction:column;align-items:flex-start;gap:12px}\n#ttgm-root .gm-result-copy h3,#ttgm-home .gm-result-copy h3{margin:0;color:#FFD400;font:700 22px/1.2 \"Courier New\",ui-monospace,Menlo,Consolas,monospace;letter-spacing:normal;text-transform:uppercase}\n#ttgm-root .gm-result-copy p,#ttgm-home .gm-result-copy p{margin:0;color:#fff;font-size:13px;line-height:1.5}\n#ttgm-root .gm-result-copy .gm-save-hint,#ttgm-home .gm-result-copy .gm-save-hint{font-size:16px;color:#FFD400}\n#ttgm-root .gm-result-copy .gm-inapp,#ttgm-home .gm-result-copy .gm-inapp{color:#FFD400}\n#ttgm-root .gm-result-actions,#ttgm-home .gm-result-actions{display:flex;flex-wrap:wrap;gap:10px;width:100%}\n#ttgm-root .gm-result-actions .gm-btn,#ttgm-home .gm-result-actions .gm-btn{flex:1 1 140px}\n#ttgm-root .gm-result-actions .gm-download,#ttgm-home .gm-result-actions .gm-download{background:#FFD400;color:#000!important}\n#ttgm-root .gm-result-actions .gm-download:hover,#ttgm-home .gm-result-actions .gm-download:hover{background:#000;color:#FFD400!important}\n#ttgm-root .gm-close-result,#ttgm-home .gm-close-result{padding:6px 0;background:transparent;border:0;color:#ccc;font:12px/1.4 \"Courier New\",ui-monospace,Menlo,Consolas,monospace;text-decoration:underline;cursor:pointer}\n#ttgm-root .gm-retry,#ttgm-home .gm-retry{margin:0}\n@media (max-width:759px){\n #ttgm-root .gm-result,#ttgm-home .gm-result{grid-template-columns:minmax(0,1fr);gap:16px;margin:0 14px 14px;padding:14px}\n #ttgm-root .gm-result-img,#ttgm-home .gm-result-img{max-width:320px}\n}\n@media (max-width:480px){\n #ttgm-root .gm-result-actions .gm-btn,#ttgm-home .gm-result-actions .gm-btn{flex:1 1 calc(50% - 5px)}\n #ttgm-root .gm-result-actions [data-share-again],#ttgm-home .gm-result-actions [data-share-again]{flex:1 1 100%}\n}";
      document.head.appendChild(css);
    }
    mount(document.getElementById('ttgm-root'), false);
    mount(document.getElementById('ttgm-home'), true);
    try { startPageBackground(); } catch (err) { /* The machine still works without the decorative background. */ }
    try { startPageBottom(); } catch (err) { /* The machine still works without the additional signs. */ }
    try { hideSharedBottomSign(); } catch (err) { /* The stylesheet also hides the shared sign. */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
