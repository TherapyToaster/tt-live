/* tt-v739: desktop only ((min-width:1024px) and (hover:hover) and (pointer:fine), same gate as the hero card in tt-v730).
   The hero spotlight card (#v9s: New art > Games > Twitter Spaces, 5s each) now plays on the TOASTY-TV (#tt-crt) instead.
   The TV's video becomes a silent 15s black "tape" (tt-v739-blank.mp4, 3 x 5s) so the VCR keys, time counter, loop and
   stop/eject all keep working; the slide shown follows the tape's position. Slides use the same sources as the card
   (images and links come from the page). Below that gate, or if the card is missing, the TV keeps the trailer. */
(function(){
  if(window.tt739Ok)return;window.tt739Ok=1;
  var H='https://therapytoaster.github.io/tt-live/',BLANK=H+'home-trim/tt-v739-blank.mp4',DUR=15,
      G=H+'neon-sign/plus-v2/neon-',
      mq=window.matchMedia&&matchMedia('(min-width:1024px) and (hover:hover) and (pointer:fine)'),
      RM=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches,
      on=false,saved=null,show=null,idx=-1,slides=[],lblMo=null,vidRef=null;
  function Q(s){return document.querySelector(s)}
  function desk(){return !!(mq&&mq.matches)}
  function parts(){var v=document.getElementById('tt-ht-vid'),c=document.getElementById('tt-crt');return v&&c&&c.getAttribute('data-tt-crt-tv')==='1'&&c.querySelector('.tt-crt-glass')?{v:v,c:c,g:c.querySelector('.tt-crt-glass')}:null}
  function big(u){return u?String(u).replace(/format=\d+w/,'format=750w'):u}
  /* same three sources as the hero card */
  function build(){
    var a=Q('.ttt-th img'),g=Q('.ab-slide'),l=Q('#ttlive-bar'),out=[];
    if(a&&a.src)out.push({k:'New art',lb:'NEW ART',img:big(a.src),t:a.alt||'',href:'/toasted-art'});
    var gi=g&&((g.innerHTML||'').split('&quot;')[1]||(g.querySelector('.ab-art')&&g.querySelector('.ab-art').getAttribute('data-ttbg')));
    if(g&&gi)out.push({k:'Games',lb:'GAMES',img:gi,t:g.dataset.name||'',href:'/arcade'});
    out.push({k:'Twitter Spaces',lb:'TWITTER SPACES',img:G+'twitter.webp',c:1,t:l&&/on/.test(l.className)?'LIVE NOW on Twitter Spaces':'Off air right now',href:(l&&l.href)||'https://spacesdashboard.com/u/TherapyToaster'});
    return out;
  }
  function pos(v){var t=v.currentTime||0,n=slides.length||1;return Math.min(n-1,Math.floor((t%DUR)/(DUR/n)))}
  function paint(i,flash){
    var s=slides[i];if(!s||!show)return;idx=i;
    var bg=show.querySelector('.tt-v739-bg'),im=show.querySelector('.tt-v739-img'),cap=show.querySelector('.tt-v739-cap');
    bg.style.backgroundImage=im.style.backgroundImage='url("'+s.img+'")';im.className='tt-v739-img'+(s.c?' c':'');
    cap.href=s.href;cap.innerHTML='<b></b><em></em>';cap.firstChild.textContent=s.k+' \u25B6';cap.lastChild.textContent=s.t;
    if(!RM&&flash){show.classList.remove('fl');void show.offsetWidth;show.classList.add('fl')}
    setLabel();
  }
  function tick(){
    if(!on||!vidRef)return;var i=pos(vidRef);
    if(i!==idx){slides=build();paint(Math.min(i,slides.length-1),idx!==-1)}
  }
  function setLabel(){var l=Q('#tt-vcr .vcr-label');if(!l||!on)return;var s=slides[idx],want='VHS // '+(s?s.lb:'HERO REEL');
    if(/^VHS \/\/ /.test(l.textContent)&&l.textContent!==want)l.textContent=want}
  function attach(){var l=Q('#tt-vcr .vcr-label');if(l&&window.MutationObserver&&!lblMo){lblMo=new MutationObserver(setLabel);lblMo.observe(l,{childList:true,characterData:true,subtree:true});setLabel()}}
  function toShow(P){
    if(on)return;on=true;var v=P.v,c=P.c,g=P.g;vidRef=v;
    saved={src:[].map.call(v.querySelectorAll('source'),function(s){return[s.getAttribute('src'),s.getAttribute('type')]}),al:v.getAttribute('aria-label'),gl:g.getAttribute('aria-label')};
    var stopped=c.classList.contains('tt-tv-stopped');
    [].forEach.call(v.querySelectorAll('source'),function(s){s.parentNode.removeChild(s)});
    v.src=BLANK;
    v.setAttribute('aria-label','Mr. Toasty\u2019s hero reel: new art, games and Twitter Spaces');
    g.setAttribute('aria-label','Hero reel on CRT TV: new art, games and Twitter Spaces. Click to unmute or mute.');
    show=document.createElement('div');show.className='tt-v739-show';show.setAttribute('aria-live','off');
    show.innerHTML='<div class="tt-v739-bg"></div><div class="tt-v739-img"></div><a class="tt-v739-cap" href="/"></a>';
    show.querySelector('.tt-v739-cap').addEventListener('click',function(e){e.stopPropagation()});
    show.querySelector('.tt-v739-cap').addEventListener('keydown',function(e){e.stopPropagation()});
    var sc=g.querySelector('.tt-crt-scan');g.insertBefore(show,sc||null);
    c.classList.add('tt-v739');document.documentElement.classList.add('tt-v739-on');
    slides=build();idx=-1;paint(0,false);
    v.addEventListener('timeupdate',tick);v.addEventListener('seeked',tick);v.addEventListener('play',tick);
    try{v.load()}catch(e){}
    if(!RM&&!stopped){var p=v.play();if(p&&p.catch)p.catch(function(){})}
    attach();
  }
  function toTrailer(P){
    if(!on||!saved)return;on=false;var v=P.v,c=P.c,g=P.g;
    v.removeEventListener('timeupdate',tick);v.removeEventListener('seeked',tick);v.removeEventListener('play',tick);
    c.classList.remove('tt-v739');document.documentElement.classList.remove('tt-v739-on');
    if(show&&show.parentNode)show.parentNode.removeChild(show);show=null;
    v.removeAttribute('src');
    saved.src.forEach(function(a){var s=document.createElement('source');s.setAttribute('src',a[0]);if(a[1])s.setAttribute('type',a[1]);v.appendChild(s)});
    if(saved.al!=null)v.setAttribute('aria-label',saved.al);if(saved.gl!=null)g.setAttribute('aria-label',saved.gl);
    var l=Q('#tt-vcr .vcr-label');if(l&&/^VHS \/\/ /.test(l.textContent))l.textContent='VHS // TRAILER';
    try{v.load()}catch(e){}
    if(!RM&&!c.classList.contains('tt-tv-stopped')){var p=v.play();if(p&&p.catch)p.catch(function(){})}
  }
  function apply(){
    var P=parts();if(!P)return false;
    if(desk()){if(!Q('#v9s')&&!on)return false;toShow(P)}else toTrailer(P);
    return true;
  }
  var tries=0;
  function boot(){var ok=apply();if(ok&&on)attach();if((!ok||(on&&!lblMo))&&++tries<160)setTimeout(boot,250)}
  if(mq&&mq.addEventListener)mq.addEventListener('change',function(){apply()});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
