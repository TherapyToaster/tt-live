/* TT ARTcade games manifest client v1 (staged, not live)
   Loaded by play-counter.js, high-score-v1.js, hs-report-v1.js, card-clips-v2.js and discovery-v1.js.
   - Reads arcade/games.json (same tt-live origin as the calling script) once per page.
   - Batched stats: if games.json stats.endpoint (or window.__ttArcadeStatsEndpoint, or data-stats-endpoint
     on the calling tag) is a URL, reads come from ONE GET <endpoint> -> {plays:{slug:n}, hiscores:{slug:n}}
     and writes go to POST <endpoint>. Any failure falls back to Abacus, so nothing breaks before the
     new endpoint is live. With endpoint null (default) behaviour is exactly today's Abacus path.
   Never throws, never logs. */
(function(){
  if (window.__ttArcadeManifest) return;
  var LIVE = "https://therapytoaster.github.io/tt-live/";
  var src = "";
  try { src = (document.currentScript && document.currentScript.src) || ""; } catch(e) {}
  var ROOT = (src.match(/^(.*\/)arcade\/games-manifest-v1\.js/) || [0, LIVE])[1];
  var state = { loaded: false, data: null, bySlug: {}, byAttr: {}, endpoint: null,
    /* Abacus alias support: any id (manifest slug, card attr, data-k, or a live key suffix such as
       "tb", "tagwall", "tsth") -> exact live Abacus key. Keeps existing counts/scores intact. */
    alias: { plays: {}, hiscores: {} }, byAttrPlays: {}, byAttrHiscores: {} };
  try {
    if (typeof window.__ttArcadeStatsEndpoint === "string" && window.__ttArcadeStatsEndpoint) state.endpoint = window.__ttArcadeStatsEndpoint;
  } catch(e) {}

  function timeoutFetch(url, opt, ms){
    opt = opt || {};
    var ctl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function(){ try { if (ctl) ctl.abort(); } catch(e) {} }, ms || 8000);
    opt.signal = ctl ? ctl.signal : undefined;
    return fetch(url, opt).then(function(r){ clearTimeout(t); return r; }, function(e){ clearTimeout(t); throw e; });
  }

  var ready = timeoutFetch(ROOT + "arcade/games.json", { mode: "cors", credentials: "omit", cache: "no-cache" }, 8000)
    .then(function(r){ if (!r.ok) throw 0; return r.json(); })
    .then(function(j){
      if (!j || !Array.isArray(j.games)) throw 0;
      state.data = j;
      function suffix(key, head){ return (typeof key === "string" && key.indexOf(head) === 0) ? key.slice(head.length) : null; }
      function put(map, id, key){ if (id == null || id === "" || !key) return; id = String(id).toLowerCase(); if (!map[id]) map[id] = key; }
      j.games.forEach(function(g){
        if (!g || !g.slug) return;
        state.bySlug[g.slug] = g;
        if (g.attr) state.byAttr[String(g.attr).toLowerCase()] = g.slug;
        if (g.k) state.byAttr["k:" + g.k] = g.slug;
      });
      j.games.forEach(function(g){
        if (!g || !g.slug) return;
        var pk = (typeof g.abacusPlayKey === "string" && g.abacusPlayKey) ? g.abacusPlayKey : "arcade-" + g.slug;
        var sk = (g.abacusScoreKey === null || g.hasScore === false) ? null
          : ((typeof g.abacusScoreKey === "string" && g.abacusScoreKey) ? g.abacusScoreKey : "hiscore-" + g.slug);
        var ps = suffix(pk, "arcade-"), ss = sk ? suffix(sk, "hiscore-") : null;
        var ids = [g.slug, g.attr, g.k, g.discoveryId, ps, ss];
        for (var i = 0; i < ids.length; i++) { put(state.alias.plays, ids[i], pk); put(state.alias.hiscores, ids[i], sk); }
        if (g.attr) {
          var a = String(g.attr).toLowerCase();
          if (ps && !state.byAttrPlays[a]) state.byAttrPlays[a] = ps;
          if (ss && !state.byAttrHiscores[a]) state.byAttrHiscores[a] = ss;
        }
      });
      if (!state.endpoint && j.stats && typeof j.stats.endpoint === "string" && /^https:\/\//.test(j.stats.endpoint)) state.endpoint = j.stats.endpoint;
      state.loaded = true;
      return j;
    })["catch"](function(){ return null; });

  /* ---- batched stats ---- */
  var batch = null, batchAt = 0;
  function batchGet(maxAge){
    var now = Date.now();
    if (batch && now - batchAt < (maxAge || 15000)) return batch;
    batchAt = now;
    batch = timeoutFetch(state.endpoint, { method: "GET", mode: "cors", credentials: "omit" }, 8000)
      .then(function(r){ if (!r.ok) throw 0; return r.json(); })
      .then(function(j){ if (!j || typeof j !== "object") throw 0; return { plays: j.plays || {}, hiscores: j.hiscores || {} }; })
      ["catch"](function(e){ batch = null; throw e; });
    return batch;
  }
  function num(v){ v = Number(v); return isFinite(v) && v >= 0 ? Math.floor(v) : 0; }

  var api = {
    ready: ready,
    state: state,
    games: function(){ return state.data ? state.data.games.slice() : null; },
    slugForAttr: function(attr){ return state.byAttr[String(attr || "").toLowerCase()] || null; },
    game: function(slug){ return state.bySlug[slug] || null; },
    knownSlug: function(slug){ return !state.loaded || !!state.bySlug[slug]; },
    /* exact live Abacus key for an id, or null when unknown / no score */
    abacusKey: function(kind, id){
      try { var m = state.alias[kind === "plays" ? "plays" : "hiscores"]; return m[String(id || "").toLowerCase()] || null; } catch(e) { return null; }
    },
    /* live key suffix (the slug the live scripts use) for an id */
    abacusSlug: function(kind, id){
      var k = api.abacusKey(kind, id); if (!k) return null;
      var head = kind === "plays" ? "arcade-" : "hiscore-";
      return k.indexOf(head) === 0 ? k.slice(head.length) : k;
    },
    endpoint: function(){ return state.endpoint; },
    /* resolves to a number from the batched endpoint, or rejects so the caller uses Abacus */
    getStat: function(kind, slug){
      return ready.then(function(){
        if (!state.endpoint) throw 0;
        return batchGet();
      }).then(function(b){ return num((kind === "plays" ? b.plays : b.hiscores)[slug]); });
    },
    /* body: {type:"play", slug} or {type:"hiscore", slug, score}. Rejects -> caller uses Abacus. */
    post: function(body){
      return ready.then(function(){
        if (!state.endpoint) throw 0;
        batch = null;
        return timeoutFetch(state.endpoint, {
          method: "POST", mode: "cors", credentials: "omit",
          headers: { "Content-Type": "text/plain" }, /* text/plain keeps it a "simple" request: no preflight */
          body: JSON.stringify(body)
        }, 10000);
      }).then(function(r){ if (!r.ok) throw 0; return r.json(); })
        .then(function(j){ if (!j || typeof j.value !== "number") throw 0; return Math.floor(j.value); });
    }
  };
  window.__ttArcadeManifest = api;
})();
