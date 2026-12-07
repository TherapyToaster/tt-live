/* Toaster Tag Wall: animated card preview (tag-preview.js, v001)
   Sprays "MR. TOASTY" onto the Tag Wall's own wall texture, using the wall's own spray / glitch brush /
   toast + Cybertruck stamp / spray-can drawing code (copied from index.html's #ttpw-root script), then holds,
   glitches out and loops. Self-contained canvas, no images, ~6 KB.
   Usage: TTTagPreview.mount(containerEl) -> {destroy()}.  Also TTTagPreview.make(cv,fx,opt) for tests/recording.
   - prefers-reduced-motion or Save-Data: draws the finished tag once, no animation.
   - Pauses when the card is off screen or the tab is hidden (IntersectionObserver + visibilitychange). */
(function(){
if(window.TTTagPreview)return;
var W=600,H=315,Y='#FFD400',R='#ff2a4d',C='#00e5ff',K=0.5; /* K scales the wall's brush sizes down to the card's logical 600x315 */
function rng(seed){var a=seed>>>0;return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

/* single-stroke letters on a 0..1 box (x right, y down); "s" = smooth with Catmull-Rom */
var G={
 M:[[[0,1],[0,0],[.5,.58],[1,0],[1,1]]],
 R:[[[0,1],[0,0],[.68,0],[.96,.13],[.96,.36],[.68,.5],[0,.5]],[[.46,.5],[.98,1]]],
 '.':[[[.5,.93],[.5,1]]],
 T:[[[0,0],[1,0]],[[.5,0],[.5,1]]],
 O:[{s:1,p:[[.5,0],[.15,.1],[0,.5],[.15,.9],[.5,1],[.85,.9],[1,.5],[.85,.1],[.5,0],[.15,.1]]}],
 A:[[[0,1],[.5,0],[1,1]],[[.2,.66],[.8,.66]]],
 S:[{s:1,p:[[.96,.17],[.78,.03],[.5,0],[.2,.04],[.05,.2],[.12,.4],[.42,.5],[.78,.6],[.97,.76],[.88,.95],[.58,1],[.25,.97],[.04,.82]]}],
 Y:[[[0,0],[.5,.5],[1,0]],[[.5,.5],[.5,1]]]
};
function cr(p){var o=[];for(var i=0;i<p.length-1;i++){var a=p[Math.max(0,i-1)],b=p[i],c=p[i+1],d=p[Math.min(p.length-1,i+2)];
 for(var t=0;t<1;t+=.125){var t2=t*t,t3=t2*t;o.push([.5*((2*b[0])+(-a[0]+c[0])*t+(2*a[0]-5*b[0]+4*c[0]-d[0])*t2+(-a[0]+3*b[0]-3*c[0]+d[0])*t3),
  .5*((2*b[1])+(-a[1]+c[1])*t+(2*a[1]-5*b[1]+4*c[1]-d[1])*t2+(-a[1]+3*b[1]-3*c[1]+d[1])*t3)])}}
 o.push(p[p.length-1]);return o}

function make(cv,fx,opt){
opt=opt||{};var rnd=rng(opt.seed||7),dpr=opt.dpr||Math.min(window.devicePixelRatio||1,2);
cv.width=fx.width=Math.round(W*dpr);cv.height=fx.height=Math.round(H*dpr);
var x=cv.getContext('2d'),f=fx.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);f.setTransform(dpr,0,0,dpr,0,0);
var Rn=Math.random;
/* ---- the wall's own drawing code (index.html), parameterised for canvas ctx c ---- */
function bg(c,w,h){c.fillStyle='#0d0d0d';c.fillRect(0,0,w,h);for(var i=0;i<1400*(w*h)/(1100*520);i++){c.fillStyle='rgba(255,255,255,'+(rnd()*.04)+')';c.fillRect(rnd()*w,rnd()*h,1.5,1.5)}
 c.strokeStyle='rgba(255,212,0,.07)';c.lineWidth=1;c.beginPath();for(var gx=0;gx<w;gx+=40){c.moveTo(gx+.5,0);c.lineTo(gx+.5,h)}for(var gy=0;gy<h;gy+=40){c.moveTo(0,gy+.5);c.lineTo(w,gy+.5)}c.stroke()}
function spray(px,py,col){x.fillStyle=col;for(var i=0;i<26;i++){var a=rnd()*6.283,d=Math.pow(rnd(),1.6)*22*K;x.globalAlpha=.25+rnd()*.4;x.beginPath();x.arc(px+Math.cos(a)*d,py+Math.sin(a)*d,(rnd()*1.6+.4)*Math.max(.7,K+.25),0,6.283);x.fill()}
 x.globalAlpha=.06;x.beginPath();x.arc(px,py,14*K,0,6.283);x.fill();x.globalAlpha=1}
function line(ax,ay,bx,by,c,w,a){x.globalAlpha=a||1;x.strokeStyle=c;x.lineWidth=w;x.lineCap='round';x.lineJoin='round';x.beginPath();x.moveTo(ax,ay);x.lineTo(bx,by);x.stroke();x.globalAlpha=1}
function toast(c,px,py,s,fill){c.save();c.translate(px,py);c.scale(s,s);c.fillStyle=fill;c.beginPath();c.moveTo(-20,22);c.lineTo(-20,-6);c.bezierCurveTo(-30,-10,-28,-28,-12,-28);c.bezierCurveTo(-6,-34,6,-34,12,-28);c.bezierCurveTo(28,-28,30,-10,20,-6);c.lineTo(20,22);c.closePath();c.fill();
 c.fillStyle='rgba(0,0,0,.55)';c.fillRect(-9,-6,4,3);c.fillRect(5,-6,4,3);c.beginPath();c.arc(0,6,5,0,3.14);c.fill();c.restore()}
function truck(c,px,py,s,fill){c.save();c.translate(px,py);c.scale(s,s);c.fillStyle=fill;c.beginPath();c.moveTo(-50,8);c.lineTo(-48,-6);c.lineTo(-6,-22);c.lineTo(50,-6);c.lineTo(50,8);c.closePath();c.fill();c.fillStyle='#000';[-30,30].forEach(function(w){c.beginPath();c.arc(w,8,9,0,6.283);c.fill()});c.fillStyle='rgba(0,0,0,.5)';c.beginPath();c.moveTo(-30,-8);c.lineTo(-6,-18);c.lineTo(20,-10);c.closePath();c.fill();c.restore()}
function can(c,px,py,band,s,rot){c.save();c.translate(px,py);c.rotate(rot||0);c.scale(s,s);c.translate(-4,-4);
 c.fillStyle='#ccc';c.fillRect(12,0,8,6);c.fillStyle='#fff';c.beginPath();c.arc(4,4,2,0,6.283);c.fill();
 c.fillStyle='#d9d9d9';c.strokeStyle='#000';c.lineWidth=1;c.beginPath();if(c.roundRect)c.roundRect(6,6,22,38,5);else c.rect(6,6,22,38);c.fill();c.stroke();
 c.fillStyle=band;c.fillRect(6,18,22,12);c.fillStyle='#000';c.fillRect(10,12,5,2);c.fillRect(19,12,5,2);c.restore()}

/* ---- build the tag: layout + timeline ---- */
var ops=[],T0=0,tt=0.5,cur={x:W+30,y:H*.45},snap=null;
function glyph(ch,ox,oy,h,tilt,rot){var wd=ch==='.'?.1:.66,out=[],cs=Math.cos(rot),sn=Math.sin(rot);
 (G[ch]).forEach(function(st){var p=st.p||st,pts=st.s?cr(p):p,o=[];pts.forEach(function(q){var gx=(q[0]-.5)*wd*h,gy=(q[1]-.5)*h;gx+=-gy*tilt;var rx=gx*cs-gy*sn,ry=gx*sn+gy*cs;o.push([ox+wd*h/2+rx,oy+h/2+ry])});out.push(o)});return out}
function plen(p){var L=0;for(var i=1;i<p.length;i++)L+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);return L}
function add(o){ops.push(o);return o}
function move(to,min){var d=Math.hypot(to[0]-cur.x,to[1]-cur.y),dur=Math.max(min||.09,d/1500);add({k:'move',p:[[cur.x,cur.y],to],L:d,t0:tt,dur:dur,cursor:1});cur={x:to[0],y:to[1]};tt+=dur}
function stroke(p,speed,kind,col){var L=plen(p);move(p[0]);var dur=Math.max(.12,L/(speed||620));add({k:kind||'spray',p:p,L:L,t0:tt,dur:dur,col:col||Y,cursor:1});cur={x:p[p.length-1][0],y:p[p.length-1][1]};tt+=dur;return dur}
function word(str,x0,y0,h,gap,tilt,drips){var x=x0;for(var i=0;i<str.length;i++){var ch=str[i],wd=(ch==='.'?.1:.66)*h,rot=(rnd()-.5)*.07,oy=y0+(rnd()-.5)*5,gl=glyph(ch,x,oy,h,tilt,rot);
 gl.forEach(function(p,si){var d=stroke(p,ch==='.'?200:640,'spray',Y);
  if(drips&&si===(G[ch].length>1?1:0)&&'MRTOSY'.indexOf(ch)>-1&&rnd()<.82){var e=ch==='O'||ch==='S'?p[Math.floor(p.length*.5)]:p[p.length-1];
   add({k:'drip',p:[[e[0]+(rnd()-.5)*3,e[1]-1],[e[0]+(rnd()-.5)*3,e[1]+10+rnd()*(drips)]],t0:tt+.12+rnd()*.25,dur:0,L:0,col:Y})}});
 x+=wd+gap}return x}
var H1=98,GAP=17,TILT=.13;
var xr=word('MR.',112,16,H1,GAP,TILT,10);
/* toast stamp next to MR. */
move([432,82],.12);add({k:'stamp',t0:tt,dur:.28,fn:function(c,s){toast(c,432,82,1.8*s,C)}});tt+=.34;
tt+=.12;
word('TOASTY',58,134,H1,GAP,TILT,30);
/* glitch-brush underline (the wall's own "Glitch" mode: red/cyan offset + coloured core) */
var ul=[];for(var i=0;i<=24;i++){ul.push([64+i*17,266+Math.sin(i/2.1)*5-i*.25])}
stroke(ul,720,'glitch',Y);
/* Cybertruck stamp at the end of the underline */
move([514,254],.1);add({k:'stamp',t0:tt,dur:.26,fn:function(c,s){truck(c,514,254,1.05*s,R)}});tt+=.3;
var HOLD0=tt+.9,HOLD1=HOLD0+2.4,GL=.5,END=HOLD1+GL+.25;
/* drips: resolve duration from length */
ops.forEach(function(o){if(o.k==='drip'){o.L=o.p[1][1]-o.p[0][1];o.dur=o.L/34}});
ops.sort(function(a,b){return a.t0-b.t0});
var T=0,prog=[],curPos=null,state='draw',gl_t=0;
function reset(){T=0;ops.forEach(function(o,i){prog[i]=0});curPos=null;state='draw';x.setTransform(dpr,0,0,dpr,0,0);bg(x,W,H);f.clearRect(0,0,W,H)}
function ptAt(p,L,d){if(d<=0)return p[0];var a=0;for(var i=1;i<p.length;i++){var s=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);if(a+s>=d){var u=s?(d-a)/s:0;return[p[i-1][0]+(p[i][0]-p[i-1][0])*u,p[i-1][1]+(p[i][1]-p[i-1][1])*u]}a+=s}return p[p.length-1]}
function paintRange(o,a,b){var step=o.k==='glitch'?5:(o.k==='drip'?2:3.6*K/.55*.9),n=Math.max(1,Math.ceil((b-a)/step));
 for(var i=1;i<=n;i++){var d0=a+(b-a)*(i-1)/n,d1=a+(b-a)*i/n,p0=ptAt(o.p,o.L,d0),p1=ptAt(o.p,o.L,d1);
  if(o.k==='spray'){line(p0[0]-3*K*1.1,p0[1],p1[0]-3*K*1.1,p1[1],R,1.3,.38);line(p0[0]+3*K*1.1,p0[1],p1[0]+3*K*1.1,p1[1],C,1.3,.38);spray(p1[0],p1[1],o.col)}
  else if(o.k==='glitch'){line(p0[0]-4,p0[1],p1[0]-4,p1[1],R,8*K+2,.85);line(p0[0]+4,p0[1],p1[0]+4,p1[1],C,8*K+2,.85);line(p0[0],p0[1],p1[0],p1[1],o.col,4*K+1.6,1)}
  else if(o.k==='drip'){x.fillStyle=o.col;x.globalAlpha=.75;x.fillRect(p1[0]-1.4,p1[1]-1,2.8,2.8);x.globalAlpha=.35;x.fillRect(p1[0]-2.2,p1[1]-1,4.4,2);x.globalAlpha=1}}
 if(o.k==='drip'&&b>=o.L){x.fillStyle=o.col;x.globalAlpha=.85;x.beginPath();x.arc(o.p[1][0],o.p[1][1]+1,2.1,0,6.283);x.fill();x.globalAlpha=1}}
function ease(u){return u<.7?(u/.7)*1.18:1.18-.18*((u-.7)/.3)}
function frame(){ /* fx layer: can + stamp pop */
 f.clearRect(0,0,W,H);if(state!=='draw')return;
 for(var i=0;i<ops.length;i++){var o=ops[i];if(o.k==='stamp'&&T>=o.t0&&T<o.t0+o.dur){var u=(T-o.t0)/o.dur;f.globalAlpha=Math.min(1,u*3);o.fn(f,Math.max(.05,ease(u)));f.globalAlpha=1}}
 if(curPos&&curPos.show){var j=Math.sin(T*55)*.6;can(f,curPos.x+j,curPos.y,Y,.62,-.18+Math.sin(T*3)*.03)}}
function step(ms){var dt=ms/1000;
 if(state==='draw'){T+=dt;
  for(var i=0;i<ops.length;i++){var o=ops[i];if(prog[i]>=1||T<o.t0)continue;
   if(o.k==='stamp'){if(T>=o.t0+o.dur){prog[i]=1;o.fn(x,1);o.committed=1}continue}
   var np=Math.min(1,(T-o.t0)/Math.max(.001,o.dur)),a=prog[i]*o.L,b=np*o.L;
   if(o.k==='spray'||o.k==='glitch'||o.k==='drip')paintRange(o,a,b);
   prog[i]=np;
   if(o.cursor){var p=ptAt(o.p,o.L,b);curPos={x:p[0],y:p[1],show:1,spr:o.k!=='move'}}}
  if(T>=HOLD0&&curPos)curPos.show=0;
  if(T>=HOLD1){state='glitch';gl_t=0;snap=document.createElement('canvas');snap.width=cv.width;snap.height=cv.height;snap.getContext('2d').drawImage(cv,0,0);f.clearRect(0,0,W,H)}}
 else if(state==='glitch'){gl_t+=dt;var u=Math.min(1,gl_t/GL);x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;
  x.setTransform(dpr,0,0,dpr,0,0);bg(x,W,H);x.globalAlpha=1-u*u;
  var sh=cv.height,k=Math.round(sh/dpr/14);for(var s=0;s<k;s++){var sy=Math.floor(s*sh/k),hh=Math.ceil(sh/k),dx=(rnd()-.5)*60*u+(rnd()<.2?(rnd()-.5)*140:0);
   x.drawImage(snap,0,sy,snap.width,hh,dx,sy/dpr,W,hh/dpr)}
  x.globalAlpha=1;if(u>=1&&gl_t>=GL+.25){snap=null;reset();return}}
 frame()}
function still(){reset();for(var t=0;t<HOLD0+.05;t+=.04){var save=curPos;step(40)}curPos=null;f.clearRect(0,0,W,H)}
reset();
return{step:step,still:still,reset:reset,duration:END,holdAt:HOLD0,W:W,H:H}}

function mount(box,opt){
 opt=opt||{};var cv=document.createElement('canvas'),fx=document.createElement('canvas');
 var css='position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:0;opacity:0;transition:opacity .4s';
 cv.style.cssText=css;fx.style.cssText=css;cv.setAttribute('aria-hidden','true');fx.setAttribute('aria-hidden','true');
 box.insertBefore(fx,box.firstChild);box.insertBefore(cv,box.firstChild);
 var A=make(cv,fx,opt),reduce=false,saver=false;
 try{reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;saver=navigator.connection&&navigator.connection.saveData}catch(e){}
 var raf=0,last=0,vis=true,io=null;
 function show(){cv.style.opacity=fx.style.opacity=1}
 if(reduce||saver){A.still();show();return{destroy:function(){cv.remove();fx.remove()}}}
 function loop(now){raf=0;if(!vis||document.hidden)return;var dt=last?Math.min(50,now-last):16;last=now;A.step(dt);raf=requestAnimationFrame(loop)}
 function go(){if(!raf&&vis&&!document.hidden){last=0;raf=requestAnimationFrame(loop)}}
 function vc(){if(document.hidden){if(raf)cancelAnimationFrame(raf);raf=0}else go()}
 document.addEventListener('visibilitychange',vc);
 if('IntersectionObserver' in window){io=new IntersectionObserver(function(es){vis=es[es.length-1].isIntersecting;if(vis)go();else{if(raf)cancelAnimationFrame(raf);raf=0}},{rootMargin:'100px 0px'});io.observe(box)}
 show();go();
 return{destroy:function(){if(raf)cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',vc);if(io)io.disconnect();cv.remove();fx.remove()}}}
window.TTTagPreview={make:make,mount:mount,v:1}
})();
