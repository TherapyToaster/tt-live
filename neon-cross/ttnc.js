/* TT NEON CROSS SIGN v1
   Coty's vertical "Mr. Toasty / Therapy Will Find You" neon cross sign (looping video + poster, muted autoplay, Sound On / Mute button).
   Mounts on Home (/), Toaster Radio (/music) and Toaster Town (/town) only.
   Load from Footer Code Injection:
     <script defer src="https://therapytoaster.github.io/tt-live/neon-cross/ttnc.js?v=1"><\/script>
   Loads neon-cross/ttnc.css itself. Idempotent. Skips the Squarespace editor iframe and /config.
   prefers-reduced-motion: shows the poster, no autoplay. ASCII only. */
(function(){
  var D=document, W=window;
  if(W.__ttNeonCross)return; W.__ttNeonCross=1;
  try{if(W.self!==W.top)return;}catch(e){return;}
  var path=(location.pathname||'/').replace(/\/+$/,'')||'/';
  if(/\/config(\/|$)/.test(path))return;
  var isHome=(path==='/'||path==='/home'), isMusic=(path==='/music'), isTown=(path==='/town');
  if(!(isHome||isMusic||isTown))return;
  var BASE='https://therapytoaster.github.io/tt-live/neon-cross/';
  var V='?v=1';
  var MP4=BASE+'neon-sign-loop.mp4'+V, POSTER=BASE+'neon-sign-poster.jpg'+V, CSS=BASE+'ttnc.css'+V;
  var RM=W.matchMedia&&W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function injectCss(){
    if(D.getElementById('ttnc-css'))return;
    var l=D.createElement('link'); l.id='ttnc-css'; l.rel='stylesheet'; l.href=CSS;
    (D.head||D.documentElement).appendChild(l);
  }
  function video(){
    var v=D.createElement('video');
    v.muted=true; v.defaultMuted=true; v.loop=true; v.playsInline=true;
    v.setAttribute('muted',''); v.setAttribute('playsinline',''); v.setAttribute('webkit-playsinline','');
    v.preload='metadata'; v.poster=POSTER; v.setAttribute('aria-label','Mr. Toasty neon sign: Therapy Will Find You');
    var s=D.createElement('source'); s.src=MP4; s.type='video/mp4'; v.appendChild(s);
    return v;
  }
  function soundBtn(v){
    var b=D.createElement('button'); b.type='button'; b.className='ttnc-snd';
    function paint(){ var on=!v.muted; b.classList.toggle('on',on); b.innerHTML=(on?'&#128266; Mute':'&#128263; Sound On'); b.setAttribute('aria-pressed',on?'true':'false'); b.setAttribute('aria-label',on?'Mute the neon sign sound':'Turn on the neon sign sound'); }
    b.addEventListener('click',function(e){ e.stopPropagation(); v.muted=!v.muted; if(!v.muted){ v.volume=1; var p=v.play(); if(p&&p.catch)p.catch(function(){}); } paint(); });
    v.addEventListener('volumechange',paint); paint(); return b;
  }
  function start(v){ if(RM){ v.removeAttribute('autoplay'); return; } v.autoplay=true; var p=v.play(); if(p&&p.catch)p.catch(function(){}); }
  function frame(){
    var f=D.createElement('div'); f.className='ttnc-frame';
    var v=video(); f.appendChild(v); f.appendChild(soundBtn(v)); return {f:f,v:v};
  }
  function whenReady(test,fn){
    var tries=0;
    (function tick(){
      var t=test();
      if(t){fn(t);return;}
      if(++tries>80)return;
      setTimeout(tick,250);
    })();
  }
  function mountHome(){
    whenReady(function(){ if(D.getElementById('ttnc-home'))return true; var a=D.getElementById('block-yui_3_17_2_1_1792196864022_6140'); return a||null; },function(anchor){
      if(anchor===true||D.getElementById('ttnc-home'))return;
      var host=anchor.closest('.fe-block')||anchor;
      var sec=D.createElement('section'); sec.id='ttnc-home'; sec.className='ttnc'; sec.setAttribute('aria-label','Mr. Toasty neon sign');
      sec.innerHTML='<div class="ttnc-bulbs top"></div><div class="ttnc-in"><div class="ttnc-slot"></div><div class="ttnc-txt">'+
        '<p class="ttnc-kicker">&#9733; The Neon Sign &#9733;</p>'+
        '<h2 class="ttnc-title">Therapy Will Find You</h2>'+
        '<p class="ttnc-copy">Mr. Toasty&#39;s neon cross, glowing on a brick wall at night. Tap <b>Sound On</b> for the night-city ambience and soft piano.</p>'+
        '<div class="ttnc-links"><a class="solid" href="/music">Toaster Radio &#9654;</a><a href="/town">Visit Toaster Town &#8599;</a></div>'+
        '</div></div><div class="ttnc-bulbs bot"></div>';
      var fr=frame(); sec.querySelector('.ttnc-slot').appendChild(fr.f);
      host.parentNode.insertBefore(sec,host); start(fr.v);
    });
  }
  function mountMusic(){
    whenReady(function(){ if(D.getElementById('ttnc-music'))return true; return D.querySelector('#tt-mus .tm-pl')||null; },function(pl){
      if(pl===true||D.getElementById('ttnc-music'))return;
      var box=D.createElement('aside'); box.id='ttnc-music'; box.className='ttnc'; box.setAttribute('aria-label','Mr. Toasty neon sign');
      var fr=frame(); box.appendChild(fr.f);
      var cap=D.createElement('p'); cap.className='ttnc-cap'; cap.textContent='Neon nights on Toaster Radio'; box.appendChild(cap);
      pl.classList.add('ttnc-row'); pl.insertBefore(box, pl.firstChild); start(fr.v);
    });
  }
  function mountTown(){
    whenReady(function(){ if(D.getElementById('ttnc-town'))return true; return D.getElementById('tt-town-wrap')||null; },function(wrap){
      if(wrap===true||D.getElementById('ttnc-town'))return;
      var m=D.createElement('div'); m.id='ttnc-town'; m.className='ttnc'; m.setAttribute('aria-label','Toaster Town neon street sign');
      m.innerHTML='<div class="ttnc-bracket"></div><div class="ttnc-marq"><div class="ttnc-screen"></div><div class="ttnc-lights"></div></div><div class="ttnc-plate">Toaster Town</div><div class="ttnc-pole"></div>';
      var v=video(); m.querySelector('.ttnc-screen').appendChild(v); m.querySelector('.ttnc-marq').appendChild(soundBtn(v));
      wrap.appendChild(m); start(v);
    });
  }
  function go(){
    injectCss();
    if(isHome)mountHome(); else if(isMusic)mountMusic(); else if(isTown)mountTown();
  }
  if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',go); else go();
})();
