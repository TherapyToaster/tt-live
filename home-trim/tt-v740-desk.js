/* tt-v740-desk = tt-v730 (same features) + idle savings. tt-v730: six desktop-only Home upgrades. Runs only when (min-width:1024px) and (hover:hover) and (pointer:fine). */
(function(){
var d=document,M=function(s){return matchMedia(s).matches};
if(!M('(min-width:1024px) and (hover:hover) and (pointer:fine)'))return;
function init(){
var R=M('(prefers-reduced-motion:reduce)'),Q=function(s){return d.querySelector(s)},B=function(e){return e.getBoundingClientRect()},
E=function(t,i,h){var e=d.createElement(t);e.id=i;e.innerHTML=h||'';d.body.append(e);return e},
G='//therapytoaster.github.io/tt-live/neon-sign/plus-v2/neon-',x=-99,y=-99,c,u,n=0,N=Q('#tt-neon'),l=Q('#ttlive-bar'),S,go,O,
W=E('div','v9c','<i></i>'.repeat(R?0:10)+'<img alt="" src="'+G+'skull.webp">'),
T=[].slice.call(W.children).map(function(e){return[e]}),I=T.pop()[0],m=E('nav','v9m');
/* 1 card hover: 3D tilt (max 6deg) + RGB-split glitch flash; 2 skull cursor state */
onpointermove=function(e){x=e.clientX;y=e.clientY;wake();var t=e.target;
c=R||!t.closest?0:t.closest('#ttarcb,#ttgal,#ttmerch,.ttp-fig,.ttt-th');
if(c!=u){if(u){u.style.transform='';u.style.transition=u.v9t||''}if(c){c.v9t=c.style.transition;c.style.transition='transform .15s';c.classList.remove('v9g');void c.offsetWidth;c.classList.add('v9g')}u=c}
if(c){var r=B(c);c.style.transform='perspective(900px) rotateX('+(6-(y-r.top)/r.height*12)+'deg) rotateY('+((x-r.left)/r.width*12-6)+'deg)'}};
onpointerover=function(e){W.className=e.target.closest&&e.target.closest('a,button,input,textarea,select,[role=button]')?'k':''};
/* 2 skull cursor + faint yellow trail (10 dots, one requestAnimationFrame loop) */
/* tt-v740: the trail loop sleeps once every dot has caught up with the cursor and wakes on the next pointer move (looks the same, no idle frames) */
var run=0,f=function(){var a=x,b=y,mv=0,t=function(e,a,b){e.style.transform='translate('+a+'px,'+b+'px)'};
t(I,x,y);T.forEach(function(p,i){var pa=p[1],pb=p[2];a=p[1]=(a+(p[1]||a))/2;b=p[2]=(b+(p[2]||b))/2;if(pa===undefined||Math.abs(a-pa)>.05||Math.abs(b-pb)>.05)mv=1;t(p[0],a,b)});
if(mv)requestAnimationFrame(f);else run=0},wake=function(){if(!run){run=1;requestAnimationFrame(f)}};
run=1;f();
/* 4 hero spotlight: new art > game > Twitter Spaces, every 5s (images and links come from the page) */
if(N){S=E('a','v9s');
(go=function(){if(d.documentElement.classList.contains('tt-v739-on')&&S.firstChild)return;/* tt-v740: card is hidden while the TV shows it */var a=Q('.ttt-th img')||{},g=Q('.ab-slide'),r=B(N),k=n++%3,
s=[['New art',a.src,a.alt,'/toasted-art'],['Games',((g&&g.innerHTML)||'').split('&quot;')[1],g&&g.dataset.name,'/arcade'],
['Twitter Spaces',G+'twitter.webp',l&&/on/.test(l.className)?'LIVE NOW on Twitter Spaces':'Off air right now',l&&l.href||'https://spacesdashboard.com/u/TherapyToaster']][k];
S.href=s[3];S.style.cssText='top:'+(r.top+scrollY)+'px;left:'+(innerWidth-640)+'px';
S.innerHTML='<b>'+s[0]+' \u25B6</b><i'+(k==2?' class="c"':'')+' style="background-image:url(\''+s[1]+'\')"></i><em></em>';S.lastChild.textContent=s[2]||''})();
setInterval(go,5e3)}
/* 5 side jump menu: fades in after the hero; highlights the section in view (IntersectionObserver) */
O=new IntersectionObserver(function(z){z.forEach(function(q){if(q.isIntersecting)[].forEach.call(m.children,function(b){b.className=b==q.target.v9?'on':''})})},{rootMargin:'-45% 0px'});
[['Twitter','#tt48'],['Art','#ttgal,#tt-art,#ttnwt'],['Games','#ttarcb'],['Merch','#ttmerch'],['Tag Wall','#ttpw-root']].forEach(function(p){
var e=Q(p[1]),a=d.createElement('a');if(!e)return;a.href='#'+e.id;a.textContent=p[0];
a.onclick=function(v){v.preventDefault();e.scrollIntoView({behavior:R?'auto':'smooth'})};m.append(a);
d.querySelectorAll(p[1]).forEach(function(k){k.v9=a;O.observe(k)})});
addEventListener('scroll',function(){m.classList.toggle('on',scrollY>700)},{passive:true});
}
if(d.readyState=='complete')init();else addEventListener('load',init)
})();
