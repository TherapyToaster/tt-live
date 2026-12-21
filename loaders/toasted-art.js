/* TT thin loader: /toasted-art (staged, not live). Squarespace stub:
   <div id="tt-toasted-art-root"></div><script src="https://therapytoaster.github.io/tt-live/loaders/tt-loader-core.js"><\/script><script src="https://therapytoaster.github.io/tt-live/loaders/toasted-art.js"><\/script>
   Current content: loaders/toasted-art.html (pointer loaders/toasted-art.json). Future updates = push a new fragment + bump the pointer. */
(function () {
  function go() { window.__ttLoaderCore.mount({ rootId: "tt-toasted-art-root", pointer: "loaders/toasted-art.json", fallback: "loaders/toasted-art.html", link: "https://www.therapytoaster.com/toasted-art" }); }
  function wait() {
    if (window.__ttLoaderCore) return go();
    var n = 0, iv = setInterval(function () { if (window.__ttLoaderCore) { clearInterval(iv); go(); } else if (++n > 100) clearInterval(iv); }, 50);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wait); else wait();
})();
