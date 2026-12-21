/* TT thin loader: /nft-wall (staged, not live). Squarespace stub:
   <div id="tt-nft-wall-root"></div><script src="https://therapytoaster.github.io/tt-live/loaders/tt-loader-core.js"><\/script><script src="https://therapytoaster.github.io/tt-live/loaders/nft-wall.js"><\/script>
   Current content: loaders/nft-wall.html (pointer loaders/nft-wall.json). Future updates = push a new fragment + bump the pointer. */
(function () {
  function go() { window.__ttLoaderCore.mount({ rootId: "tt-nft-wall-root", pointer: "loaders/nft-wall.json", fallback: "loaders/nft-wall.html", link: "https://www.therapytoaster.com/nft-wall" }); }
  function wait() {
    if (window.__ttLoaderCore) return go();
    var n = 0, iv = setInterval(function () { if (window.__ttLoaderCore) { clearInterval(iv); go(); } else if (++n > 100) clearInterval(iv); }, 50);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wait); else wait();
})();
