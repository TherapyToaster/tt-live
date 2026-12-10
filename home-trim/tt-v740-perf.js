/* tt-v740-perf (Home): saves CPU without changing anything you can see.
   1) Looping CSS animations (infinite ones only) pause while their box is far offscreen and resume before it scrolls back in.
      Uses an inline animation-play-state that is put back exactly as it was, so the page's own CSS keeps full control on screen.
   2) Muted looping/autoplay videos (not the TOASTY-TV, which already does this) pause while offscreen and resume when back.
      Those pause/play events are hidden from page scripts, so Vibes music and player UIs never notice. */
(function(){
  if(window.tt740Perf)return;window.tt740Perf=1;
  if(!window.IntersectionObserver||!document.getAnimations||!window.WeakMap)return;
  var d=document,M='250px 0px',ZZ='ttzq',boxOf=new WeakMap(),old=new WeakMap(),reg=new Set(),boxes=new Map();
  var st=d.createElement('style');st.id='tt-v740-perf-css';
  st.textContent='.'+ZZ+'::before,.'+ZZ+'::after{animation-play-state:paused!important}';
  (d.head||d.documentElement).appendChild(st);
  function vis(b){return b.isConnected&&boxes.get(b)!==false}
  function apply(t){
    var b=boxOf.get(t);if(!b)return;
    var off=!t.isConnected||(!(b.isConnected&&b.contains(t))?false:!vis(b));
    var was=old.has(t);
    if(off&&!was){old.set(t,[t.style.getPropertyValue('animation-play-state'),t.style.getPropertyPriority('animation-play-state')]);
      t.style.setProperty('animation-play-state','paused','important');t.classList.add(ZZ)}
    else if(!off&&was){var o=old.get(t);old.delete(t);
      if(o[0])t.style.setProperty('animation-play-state',o[0],o[1]);else t.style.removeProperty('animation-play-state');t.classList.remove(ZZ)}
  }
  var io=new IntersectionObserver(function(es){es.forEach(function(e){boxes.set(e.target,e.isIntersecting);
    (e.target._tt740t||[]).forEach(apply)})},{rootMargin:M});
  function sized(e){var r=e.getBoundingClientRect();return r.width>0&&r.height>0}
  function pick(t){
    /* watch the nearest sized ancestor (sweeps and scrollers move their own box, their container stays put) */
    var p=t.parentElement;
    while(p&&p!==d.body&&p!==d.documentElement&&!sized(p))p=p.parentElement;
    if(!p||p===d.body||p===d.documentElement)return null;
    var r=p.getBoundingClientRect();if(r.height>innerHeight*3)return null; /* huge wrappers: never pause */
    return p;
  }
  function add(t){
    var b=boxOf.get(t);
    if(b&&b.isConnected&&b.contains(t))return;
    if(b){(b._tt740t||[]).splice((b._tt740t||[]).indexOf(t)>>>0,1);if(old.has(t)){boxes.set(b,true);apply(t)}}
    b=pick(t);if(!b){boxOf.delete(t);return}
    boxOf.set(t,b);reg.add(t);(b._tt740t||(b._tt740t=[])).push(t);
    if(!boxes.has(b)){boxes.set(b,true);io.observe(b)}else apply(t);
  }
  function scan(){
    try{
      d.getAnimations().forEach(function(a){
        if(!(window.CSSAnimation&&a instanceof CSSAnimation))return;
        var ef=a.effect,t=ef&&ef.target;if(!t||!t.style||t.closest('#tt-v740-skip'))return;
        var it=ef.getTiming?ef.getTiming().iterations:1;if(it!==Infinity)return;
        if(a.playState!=='running'&&!old.has(t))return;
        add(t);
      });
      reg.forEach(function(t){if(!t.isConnected){reg.delete(t);old.delete(t);boxOf.delete(t)}else{var b=boxOf.get(t);if(b&&!(b.isConnected&&b.contains(t)))add(t)}});
    }catch(e){}
    vids();
  }
  /* videos */
  var vio=new IntersectionObserver(function(es){es.forEach(function(e){var v=e.target;
    if(!e.isIntersecting){if(!v.paused&&v.muted){v._tt740q=(v._tt740q||0)+1;v._tt740p=1;try{v.pause()}catch(x){}}}
    else if(v._tt740p){v._tt740p=0;if(v.paused){v._tt740q=(v._tt740q||0)+1;var p;try{p=v.play()}catch(x){}if(p&&p.catch)p.catch(function(){v._tt740q=0})}}
  })},{rootMargin:'200px 0px'});
  var hush=function(e){var v=e.target;if(v&&v._tt740q&&v.tagName==='VIDEO'){if(e.type!=='pause'&&e.type!=='play'&&e.type!=='playing')return;
    if(e.type==='playing'||e.type==='pause')v._tt740q=Math.max(0,v._tt740q-1);
    e.stopImmediatePropagation();e.stopPropagation()}};
  ['play','playing','pause'].forEach(function(n){window.addEventListener(n,hush,true)});
  var vseen=new WeakSet();
  function vids(){[].forEach.call(d.querySelectorAll('video'),function(v){
    if(vseen.has(v)||v.id==='tt-ht-vid'||v.closest('#tt-crt')||v.controls)return;
    if(!(v.muted&&(v.loop||v.autoplay)))return;vseen.add(v);vio.observe(v)})}
  var n=0,timer=0;
  function later(){clearTimeout(timer);timer=setTimeout(scan,600)}
  function boot(){scan();var iv=setInterval(function(){scan();if(++n>12){clearInterval(iv);setInterval(function(){if(!d.hidden)scan()},15000)}},3000);
    addEventListener('scroll',later,{passive:true});addEventListener('resize',later)}
  if(d.readyState==='complete')setTimeout(boot,800);else addEventListener('load',function(){setTimeout(boot,800)});
})();
