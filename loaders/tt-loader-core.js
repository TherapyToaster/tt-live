/* TT thin loader core (staged, not live).
   Fetches a page fragment stored in tt-live/loaders/ and mounts it into a root <div>, re-creating
   <script> tags in order so inline and external scripts run exactly as they would in a Squarespace
   Code block. Optional pointer JSON ({"html": "loaders/<file>.html", "version": "..."}) lets a new
   version ship as a GitHub push. If anything fails, an optional fallback fragment URL is tried, and
   if that fails too the root shows a small yellow-on-black message with a direct link. */
(function () {
  if (window.__ttLoaderCore) return;
  var me = document.currentScript && document.currentScript.src || "";
  var BASE = (me.match(/^(.*\/)loaders\/tt-loader-core\.js/) || [0, "https://therapytoaster.github.io/tt-live/"])[1];

  function getText(url) {
    return fetch(url, { mode: "cors", credentials: "omit", cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.text();
    });
  }
  function resolve(u) { return /^(https?|blob):/.test(u) ? u : BASE + u.replace(/^\//, ""); }

  function runScriptsInOrder(container) {
    var list = Array.prototype.slice.call(container.querySelectorAll("script"));
    var chain = Promise.resolve();
    list.forEach(function (old) {
      chain = chain.then(function () {
        return new Promise(function (done) {
          var s = document.createElement("script");
          for (var i = 0; i < old.attributes.length; i++) s.setAttribute(old.attributes[i].name, old.attributes[i].value);
          if (old.src) {
            s.async = false; /* keep document order for external scripts */
            s.onload = function () { done(); };
            s.onerror = function () { done(); };
            old.parentNode.replaceChild(s, old);
          } else {
            s.text = old.textContent;
            old.parentNode.replaceChild(s, old);
            done();
          }
        });
      });
    });
    return chain;
  }

  function fail(root, link) {
    root.innerHTML = '<p style="margin:24px auto;padding:14px;max-width:640px;text-align:center;background:#000;color:#FFD400;border:1px solid #FFD400;font-family:Courier New,monospace">' +
      'This section could not load. ' + (link ? '<a style="color:#FFD400" href="' + link + '">Open it here &#8599;</a>' : 'Please refresh.') + '</p>';
  }

  window.__ttLoaderCore = {
    base: BASE,
    mount: function (opts) {
      var root = document.getElementById(opts.rootId);
      if (!root || root.getAttribute("data-tt-loader")) return Promise.resolve(false);
      root.setAttribute("data-tt-loader", "loading");
      var pick = opts.pointer
        ? getText(resolve(opts.pointer)).then(function (t) { var j = JSON.parse(t); if (!j || !j.html) throw 0; root.setAttribute("data-tt-version", j.version || ""); return resolve(j.html); })
        : Promise.resolve(opts.htmlText != null ? "" : resolve(opts.html));
      return pick.then(function (u) { return opts.htmlText != null ? opts.htmlText : getText(u); })["catch"](function () {
        return opts.fallback ? getText(resolve(opts.fallback)) : Promise.reject(0);
      }).then(function (html) {
        root.innerHTML = html;
        return runScriptsInOrder(root);
      }).then(function () {
        root.setAttribute("data-tt-loader", "ready");
        try { window.dispatchEvent(new CustomEvent("tt-loader-ready", { detail: { root: opts.rootId } })); } catch (e) {}
        return true;
      })["catch"](function () {
        root.setAttribute("data-tt-loader", "error");
        fail(root, opts.link);
        return false;
      });
    }
  };
})();
