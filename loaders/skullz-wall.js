/* TT thin loader: /skullz-wall (staged, not live). Squarespace stub:
   <div id="tt-skullz-wall-root"></div><script src="https://therapytoaster.github.io/tt-live/loaders/tt-loader-core.js"><\/script><script src="https://therapytoaster.github.io/tt-live/loaders/skullz-wall.js"><\/script>
   Current content: loaders/skullz-wall.html (pointer loaders/skullz-wall.json). Future updates = push a new fragment + bump the pointer. */
(function () {
  function go() { window.__ttLoaderCore.mount({ rootId: "tt-skullz-wall-root", pointer: "loaders/skullz-wall.json", fallback: "loaders/skullz-wall.html", link: "https://www.therapytoaster.com/skullz" }); }
  function wait() {
    if (window.__ttLoaderCore) return go();
    var n = 0, iv = setInterval(function () { if (window.__ttLoaderCore) { clearInterval(iv); go(); } else if (++n > 100) clearInterval(iv); }, 50);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wait); else wait();
})();
