/* tt-v738: desktop (>=1024px) only. Plays the top-right header clip ("I just beat the case, I'm back") on the TOASTY-TV
   (#tt-ht-vid) instead of the site trailer, muted + looping like the old player, with all VCR keys still working.
   The old top-right player (.tt-hv) is hidden by tt-v738-css.css and kept paused here. Below 1024px nothing changes
   (the TV keeps the trailer, the player stays). Crossing 1024px swaps back and forth. */
(function(){
  if(window.tt738Ok)return;window.tt738Ok=1;
  var CLIP='https://therapytoaster.github.io/tt-live/header/therapytoaster-header-long.mp4',
      POST='https://therapytoaster.github.io/tt-live/header/poster-long.jpg',
      LABEL='VHS // I\u2019M BACK',
      mq=window.matchMedia&&matchMedia('(min-width:1024px)'),
      RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches,
      saved=null,bk=null,on=false,lblMo=null;
  function desk(){return !!(mq&&mq.matches)}
  function $(s){return document.querySelector(s)}
  function parts(){var v=document.getElementById('tt-ht-vid'),c=document.getElementById('tt-crt');return v&&c&&c.getAttribute('data-tt-crt-tv')==='1'&&c.querySelector('.tt-crt-glass')?{v:v,c:c,g:c.querySelector('.tt-crt-glass')}:null}
  function sync(v){if(!bk)return;try{if(Math.abs(bk.currentTime-v.currentTime)>.35)bk.currentTime=v.currentTime}catch(e){}if(v.paused!==bk.paused){if(v.paused)bk.pause();else{var p=bk.play();if(p&&p.catch)p.catch(function(){})}}}
  function setLabel(){var l=$('#tt-vcr .vcr-label');if(l&&on&&l.textContent==='VHS // TRAILER')l.textContent=LABEL}
  function toClip(P){
    if(on)return;on=true;var v=P.v,c=P.c,g=P.g;
    saved={src:[].map.call(v.querySelectorAll('source'),function(s){return[s.getAttribute('src'),s.getAttribute('type')]}),poster:v.getAttribute('poster'),
      img:(g.querySelector('.tt-crt-poster')||{}).src,al:v.getAttribute('aria-label'),gl:g.getAttribute('aria-label')};
    var stopped=c.classList.contains('tt-tv-stopped'),wasPaused=v.paused&&!stopped;
    [].forEach.call(v.querySelectorAll('source'),function(s){s.parentNode.removeChild(s)});
    v.setAttribute('poster',POST);v.src=CLIP;
    var im=g.querySelector('.tt-crt-poster');if(im)im.src=POST;
    v.setAttribute('aria-label','Therapy Toaster video: I just beat the case, I\u2019m back');
    g.setAttribute('aria-label','Therapy Toaster video on CRT TV. Click to unmute or mute.');
    c.classList.add('tt-v738-clip');
    if(!bk){bk=document.createElement('video');bk.className='tt-v738-bk';bk.muted=true;bk.defaultMuted=true;bk.setAttribute('muted','');bk.loop=true;bk.setAttribute('loop','');
      bk.playsInline=true;bk.setAttribute('playsinline','');bk.setAttribute('aria-hidden','true');bk.tabIndex=-1;bk.setAttribute('disablepictureinpicture','');bk.setAttribute('disableremoteplayback','');bk.preload='auto';
      ['play','pause','seeked','ratechange'].forEach(function(e){v.addEventListener(e,function(){if(on)sync(v)})});
      v.addEventListener('timeupdate',function(){if(on&&!v.paused)sync(v)});}
    bk.src=CLIP;g.insertBefore(bk,g.firstChild);
    try{v.load()}catch(e){}
    try{bk.load()}catch(e){}
    if(!RM&&!stopped&&!wasPaused){var p=v.play();if(p&&p.catch)p.catch(function(){});var q=bk.play();if(q&&q.catch)q.catch(function(){})}
    setLabel();
  }
  function attach(){var l=$('#tt-vcr .vcr-label');if(l&&window.MutationObserver&&!lblMo){lblMo=new MutationObserver(setLabel);lblMo.observe(l,{childList:true,characterData:true,subtree:true});setLabel()}}
  function toTrailer(P){
    if(!on||!saved)return;on=false;var v=P.v,c=P.c,g=P.g;
    c.classList.remove('tt-v738-clip');
    v.removeAttribute('src');
    saved.src.forEach(function(a){var s=document.createElement('source');s.setAttribute('src',a[0]);if(a[1])s.setAttribute('type',a[1]);v.appendChild(s)});
    if(saved.poster!=null)v.setAttribute('poster',saved.poster);
    var im=g.querySelector('.tt-crt-poster');if(im&&saved.img)im.src=saved.img;
    if(saved.al!=null)v.setAttribute('aria-label',saved.al);if(saved.gl!=null)g.setAttribute('aria-label',saved.gl);
    if(bk){try{bk.pause()}catch(e){}bk.removeAttribute('src');try{bk.load()}catch(e){}if(bk.parentNode)bk.parentNode.removeChild(bk)}
    var l=$('#tt-vcr .vcr-label');if(l&&l.textContent===LABEL)l.textContent='VHS // TRAILER';
    try{v.load()}catch(e){}
    if(!RM&&!c.classList.contains('tt-tv-stopped')){var p=v.play();if(p&&p.catch)p.catch(function(){})}
  }
  /* old top-right player: keep it paused on desktop (its own scripts try to play it on load/resize/soft-nav) */
  function oldPlayer(){var o=$('.tt-hv video');if(!o)return;if(desk()){try{o.pause()}catch(e){}}else if(o.autoplay&&o.paused){var p=o.play();if(p&&p.catch)p.catch(function(){})}}
  document.addEventListener('play',function(e){var t=e.target;if(desk()&&t&&t.tagName==='VIDEO'&&t.parentNode&&t.parentNode.classList&&t.parentNode.classList.contains('tt-hv')){try{t.pause()}catch(x){}}},true);
  function apply(){
    oldPlayer();
    var P=parts();if(!P)return false;
    if(desk())toClip(P);else toTrailer(P);
    return true;
  }
  var tries=0;
  function boot(){var ok=apply();attach();if((!ok||!lblMo)&&++tries<120)setTimeout(boot,250);else oldPlayer()}
  if(mq&&mq.addEventListener)mq.addEventListener('change',function(){apply()});
  window.addEventListener('load',function(){oldPlayer();setTimeout(oldPlayer,1500);setTimeout(oldPlayer,4000)});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
