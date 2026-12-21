/* ARTcade card clips v2 — therapytoaster.com/arcade
   v2 (2026-12-01): same as v1, but each card names its clip file, so re-recorded trailers ship under new
   names (<slug>/arcade-clip-v2.*) and the v1 files stay untouched for rollback. Re-recorded: skullz, crypt,
   toaster-pit, prize-floor, toasty-bros. Unchanged games keep <slug>/arcade-clip.*.
   One add-on tag, loaded after every <slug>/arcade-card.js (replaces the card-clips-v1.js tag):
     <script src=".../tt-live/arcade/card-clips-v2.js?c=<commit>"></script>
   Swaps each featured .tt-ns card's still thumbnail for a short, muted, looping gameplay clip
   (<slug>/arcade-clip.webm + .mp4, poster <slug>/arcade-clip-poster.jpg).
   - Does not edit any arcade-card.js. The thumbnail stays as the background, so a clip that
     can't play (Low Power Mode, data saver, error) just shows the old still.
   - prefers-reduced-motion or Save-Data: no clips at all.
   - Clip files load only when the card is near the screen; clips pause offscreen and when the
     tab is hidden (IntersectionObserver + visibilitychange).
   - Skullz already ships its own preview <video>; we point that element at the new short clip
     instead of adding a second one.
   - Mutation handling: one debounced scan per animation frame; every card gets data-tt-clip once,
     so our own insertions never cause another change. No node is ever moved. */
(function(){
if(window.__ttCardClips)return;window.__ttCardClips=2;
var CARDS=[["sk","skullz","arcade-clip-v2"],["crypt","crypt","arcade-clip-v2"],["pit","toaster-pit","arcade-clip-v2"],["kart","kart","arcade-clip"],
 ["bo","burnt-offerings","arcade-clip-v2"],["crumb","crumb-dungeon","arcade-clip"],["pf","prize-floor","arcade-clip-v2"],["summer","summer","arcade-clip-v2"],
 ["tb","toasty-bros","arcade-clip-v2"],["fs","flappy-skullz","arcade-clip"],["tsth","toast-survivors","arcade-clip"]];
var LIVE="https://therapytoaster.github.io/tt-live/";
var me=document.currentScript&&document.currentScript.src||"";
var ROOT=(me.match(/^(.*\/)arcade\/card-clips-v2\.js/)||[0,LIVE])[1];
var Q=(me.match(/[?&]c=([\w.-]+)/)||[0,"v1"])[1];
var BASE={};for(var k=0;k<CARDS.length;k++)BASE[CARDS[k][1]]=CARDS[k][2]||"arcade-clip";
function url(slug,f){return ROOT+slug+"/"+f.replace(/^arcade-clip/,BASE[slug]||"arcade-clip")+"?c="+Q}
try{
 if(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 if(navigator.connection&&navigator.connection.saveData)return;
}catch(e){}
(function(){
 if(document.getElementById("tt-clip-css"))return;
 var st=document.createElement("style");st.id="tt-clip-css";
 st.textContent="#tt-arc .tt-ns-shot video.tt-clip{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;pointer-events:none;opacity:0;transition:opacity .45s;z-index:0;background:transparent;border:0}"+
  "#tt-arc .tt-ns-shot video.tt-clip.on{opacity:1}";
 (document.head||document.documentElement).appendChild(st);
})();
var io=("IntersectionObserver" in window)?new IntersectionObserver(function(es){
 for(var i=0;i<es.length;i++){var v=es[i].target.__ttClip;if(!v)continue;
  if(es[i].isIntersecting){v.__vis=1;go(v)}else{v.__vis=0;try{v.pause()}catch(e){}}}
},{rootMargin:"150px 0px"}):null;
function load(v){
 if(v.__loaded)return;v.__loaded=1;
 if(v.__own){
  var w=document.createElement("source");w.src=url(v.__slug,"arcade-clip.webm");w.type="video/webm";
  var m=document.createElement("source");m.src=url(v.__slug,"arcade-clip.mp4");m.type="video/mp4";
  v.appendChild(w);v.appendChild(m);
 }else v.setAttribute("src",url(v.__slug,"arcade-clip.mp4"));
 try{v.load()}catch(e){}
}
function go(v){
 if(document.hidden)return;load(v);
 try{var p=v.play();if(p&&p.catch)p.catch(function(){})}catch(e){}
}
function arm(b,slug){
 b.setAttribute("data-tt-clip",slug);
 var v=b.querySelector("video"),own=!v;
 if(own){v=document.createElement("video");b.insertBefore(v,b.firstChild)}
 v.className=(v.className?v.className+" ":"")+"tt-clip";
 v.muted=true;v.defaultMuted=true;v.loop=true;v.playsInline=true;v.autoplay=true;
 v.setAttribute("muted","");v.setAttribute("playsinline","");v.setAttribute("loop","");v.setAttribute("autoplay","");
 v.setAttribute("aria-hidden","true");v.setAttribute("tabindex","-1");v.setAttribute("disablepictureinpicture","");
 v.preload="metadata";v.poster=url(slug,"arcade-clip-poster.jpg");
 v.__own=own;v.__slug=slug;b.__ttClip=v;
 if(!own){v.__loaded=1;v.setAttribute("src",url(slug,"arcade-clip.mp4"));} /* Skullz: point its preview element at the short clip before its own lazy loader runs */
 v.addEventListener("playing",function(){v.classList.add("on")});
 v.addEventListener("error",function(){v.classList.remove("on")},true);
 if(io)io.observe(b);else go(v);
}
function scan(){
 var root=document.getElementById("tt-arc");if(!root)return;
 for(var i=0;i<CARDS.length;i++){
  var b=root.querySelector(".tt-ns-shot[data-"+CARDS[i][0]+"-play]:not([data-tt-clip])");
  if(b)arm(b,CARDS[i][1]);
 }
}
var queued=0;
function later(){if(queued)return;queued=1;(window.requestAnimationFrame||setTimeout)(function(){queued=0;scan()})}
/* staged v2: merge clip metadata from arcade/games.json (entries with attr + clip). Built-in CARDS stay as fallback. */
(function(){
 try{
  if(!window.__ttArcadeManifest&&!window.__ttArcadeManifestLoading){window.__ttArcadeManifestLoading=1;var t=document.createElement("script");t.src=ROOT+"arcade/games-manifest-v1.js";t.async=true;(document.head||document.documentElement).appendChild(t)}
  var n=0,iv=setInterval(function(){
   var M=window.__ttArcadeManifest;
   if(M){clearInterval(iv);M.ready.then(function(){
    try{var gs=M.games();if(!gs)return;var have={},added=0;
     for(var i=0;i<CARDS.length;i++)have[CARDS[i][0]]=1;
     gs.forEach(function(g){if(!g||!g.attr||!g.clip)return;var folder=(g.clipFolder||g.slug);BASE[folder]=g.clip;
      /* alias ids (tagwall / tsth card attrs, live Abacus key suffixes) resolve to the same clip folder */
      if(g.attr&&!BASE[g.attr])BASE[g.attr]=g.clip;
      try{var sfx=M.abacusSlug&&(M.abacusSlug("plays",g.slug)||M.abacusSlug("hiscores",g.slug));if(sfx&&!BASE[sfx])BASE[sfx]=g.clip;}catch(e2){}
      if(!have[g.attr]){CARDS.push([g.attr,folder,g.clip]);have[g.attr]=1;added++}});
     if(added)later();else scan();
    }catch(e){}
   })}else if(++n>80)clearInterval(iv);
  },100);
 }catch(e){}
})();
document.addEventListener("visibilitychange",function(){
 var vs=document.querySelectorAll("#tt-arc video.tt-clip");
 for(var i=0;i<vs.length;i++){if(document.hidden){try{vs[i].pause()}catch(e){}}else if(vs[i].__vis)go(vs[i])}
});
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",scan);else scan();
window.addEventListener("load",later);window.addEventListener("mercury:load",later);
try{new MutationObserver(function(ms){
 for(var i=0;i<ms.length;i++){for(var j=0;j<ms[i].addedNodes.length;j++){var n=ms[i].addedNodes[j];
  if(n.nodeType===1&&n.tagName!=="VIDEO"&&n.tagName!=="SOURCE"){later();return}}}
}).observe(document.body||document.documentElement,{childList:true,subtree:true})}catch(e){}
})();
