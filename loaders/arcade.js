/* TT thin loader: /arcade (staged, not live). Squarespace stub:
   <div id="tt-arcade-root"></div><script src="https://therapytoaster.github.io/tt-live/loaders/tt-loader-core.js"><\/script><script src="https://therapytoaster.github.io/tt-live/loaders/arcade.js"><\/script>
   Mounts loaders/arcade.html (the full current /arcade Code block: intro, featured No Signal card, .ta-grid,
   player, Tesla list, background, overlay player, and every featured-card + shared script tag).
   Before mounting, each featured card <script src=".../<folder>/arcade-card*.js"> and shared arcade script is
   re-pointed to the URL in arcade/games.json (cardScript), so a card/thumbnail bump (e.g. Flappy Skullz v0.2
   7de92dd) is a GitHub push only. Cards whose games.json entry has "inject": true and whose tag is not yet in
   the fragment are appended before play-counter.js, so adding a new featured game needs no Squarespace paste.
   If games.json can't be read, the fragment mounts unchanged. */
(function () {
  var me = document.currentScript && document.currentScript.src || "";
  var BASE = (me.match(/^(.*\/)loaders\/arcade\.js/) || [0, "https://therapytoaster.github.io/tt-live/"])[1];
  var SHARED = ["high-score-v1.js", "play-counter.js", "card-clips-v2.js", "score-fx-v1.js", "discovery-v1.js"];

  function getJSON(u) { return fetch(u, { mode: "cors", credentials: "omit", cache: "no-cache" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }); }
  function getText(u) { return fetch(u, { mode: "cors", credentials: "omit", cache: "no-cache" }).then(function (r) { if (!r.ok) throw 0; return r.text(); }); }

  function cardKey(src) {
    var m = /\/([^\/]+)\/arcade-card(?:-v\d+)?\.js/.exec(src || "");
    return m ? m[1] : null;
  }

  function applyManifest(html, man) {
    if (!man || !Array.isArray(man.games)) return html;
    var byFolder = {};
    man.games.forEach(function (g) {
      if (!g.cardScript) return;
      var k = cardKey(g.cardScript);
      if (k) byFolder[k] = g;
    });
    var present = {};
    html = html.replace(/<script\s+src="([^"]+)"([^>]*)><\/script>/g, function (tag, src, rest) {
      var k = cardKey(src);
      if (k && byFolder[k]) { present[k] = 1; return '<script src="' + byFolder[k].cardScript + '"' + rest + '><\/script>'; }
      for (var i = 0; i < SHARED.length; i++) {
        var re = new RegExp("\\/arcade\\/" + SHARED[i].replace(/\./g, "\\.") + "(?:\\?[^\\\"]*)?$");
        if (re.test(src) && man.sharedCommits && man.sharedCommits[SHARED[i]]) return '<script src="' + BASE + "arcade/" + SHARED[i] + "?c=" + man.sharedCommits[SHARED[i]] + '"' + rest + "><\/script>";
      }
      return tag;
    });
    var extra = man.games.filter(function (g) { return g.inject === true && g.cardScript && !present[cardKey(g.cardScript)]; })
      .sort(function (a, b) { return (a.order || 0) - (b.order || 0); })
      .map(function (g) { return '<script src="' + g.cardScript + '"><\/script>'; }).join("");
    if (extra) {
      var at = html.search(/<script\s+src="[^"]*\/arcade\/play-counter\.js/);
      html = at >= 0 ? html.slice(0, at) + extra + html.slice(at) : html + extra;
    }
    if (!/games-manifest-v1\.js/.test(html)) {
      var p = html.search(/<script\s+src="[^"]*\/arcade\/high-score-v1\.js/);
      var tag = '<script src="' + BASE + 'arcade/games-manifest-v1.js"><\/script>';
      html = p >= 0 ? html.slice(0, p) + tag + html.slice(p) : html + tag;
    }
    return html;
  }

  function start() {
    var root = document.getElementById("tt-arcade-root");
    if (!root || !window.__ttLoaderCore || root.getAttribute("data-tt-loader")) return;
    Promise.all([
      getJSON(BASE + "loaders/arcade.json")["catch"](function () { return { html: "loaders/arcade.html" }; }),
      getJSON(BASE + "arcade/games.json")["catch"](function () { return null; })
    ]).then(function (r) {
      var file = (r[0] && r[0].html) || "loaders/arcade.html";
      return getText(BASE + file).then(function (html) { return { html: applyManifest(html, r[1]), file: file }; });
    }).then(function (x) {
      /* mount the prepared HTML directly (no blob: URL, which page CSP may forbid) */
      return window.__ttLoaderCore.mount({ rootId: "tt-arcade-root", htmlText: x.html, link: "https://www.therapytoaster.com/arcade" });
    })["catch"](function () {
      window.__ttLoaderCore.mount({ rootId: "tt-arcade-root", html: "loaders/arcade.html", link: "https://www.therapytoaster.com/arcade" });
    });
  }
  function wait() {
    if (window.__ttLoaderCore && document.getElementById("tt-arcade-root")) return start();
    var n = 0, iv = setInterval(function () {
      if (window.__ttLoaderCore && document.getElementById("tt-arcade-root")) { clearInterval(iv); start(); }
      else if (++n > 100) clearInterval(iv);
    }, 50);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wait); else wait();
})();
