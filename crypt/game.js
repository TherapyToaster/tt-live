'use strict';
// =====================================================================================================
// MR. TOASTY'S CRYPT: a room-by-room twin-stick roguelike (Isaac-style floors, UnderMine-style town + meta)
// Plain JS + canvas 2D + WebAudio. Everything (art, music, sfx) is generated in code; no asset files.
// Game logic runs in a small logical space (LW x 180); v0.8 renders it into an HD (4x) pixel buffer (960x576 for a 240x144 room) so sprites/tiles get
// four times the pixel density of the logical view, then scales that up nearest-neighbour onto the screen canvas. Holder cosmetics / wallet code: none (see design doc, "Later").
// =====================================================================================================
const VERSION='0.10.2';
const LH=180,TILE=16,RW=15,RH=9,RPW=RW*TILE,RPH=RH*TILE; // room = 15x9 tiles incl. walls (13x7 floor)
let LW=320,ROOMX=40,ROOMY=32;
const cv=document.getElementById('c'),cx=cv.getContext('2d');
const buf=document.createElement('canvas'),bx=buf.getContext('2d');
const fxb=document.createElement('canvas'),fx=fxb.getContext('2d');
let SC=1,OX=0,OY=0,DPR=1,CW=0,CH=0;
const IS_TOUCH=('ontouchstart' in window)||navigator.maxTouchPoints>0;
const QS=new URLSearchParams(location.search);
function viewSize(){const vv=window.visualViewport;return[vv&&vv.width?vv.width:innerWidth,vv&&vv.height?vv.height:innerHeight]}
let _rsW=0,_rsH=0,_rsDPR=0;
function resize(){DPR=Math.min(2,window.devicePixelRatio||1);const[nw,nh]=viewSize();
 // skip canvas realloc when visualViewport scroll/resize fires with the same CSS size (iOS chrome otherwise tanks fps)
 if(nw===_rsW&&nh===_rsH&&DPR===_rsDPR&&cv.width)return;
 _rsW=nw;_rsH=nh;_rsDPR=DPR;[CW,CH]=[nw,nh];cv.width=Math.round(CW*DPR);cv.height=Math.round(CH*DPR);
 const a=CW/Math.max(1,CH);LW=Math.max(320,Math.min(400,Math.round(LH*a)));buf.width=LW*HD;buf.height=LH*HD;const PK=(typeof POST==="number"?POST:2);fxb.width=LW*PK;fxb.height=LH*PK;bx.imageSmoothingEnabled=false;fx.imageSmoothingEnabled=false;
 SC=Math.min(cv.width/LW,cv.height/LH);OX=(cv.width-LW*SC)/2;OY=(cv.height-LH*SC)/2;ROOMX=((LW-RPW)/2)|0;ROOMY=LH-RPH-4;
 for(const f of RESIZE_HOOKS)f()}
const RESIZE_HOOKS=[];addEventListener('resize',()=>setTimeout(resize,30));addEventListener('orientationchange',()=>setTimeout(resize,80));
if(window.visualViewport){visualViewport.addEventListener('resize',()=>setTimeout(resize,30));visualViewport.addEventListener('scroll',()=>setTimeout(resize,30))}
// logical buffer px -> CSS px (used by touch layout + tests)
const toCss=(x,y)=>[(OX+x*SC)/DPR,(OY+y*SC)/DPR];const fromCss=(x,y)=>[(x*DPR-OX)/SC,(y*DPR-OY)/SC];
// ---- RNG (mulberry32) ----
function RNG(seed){let a=(seed>>>0)||1;const r=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 r.int=(n)=>(r()*n)|0;r.pick=(arr)=>arr[(r()*arr.length)|0];r.range=(a,b)=>a+r()*(b-a);r.chance=(p)=>r()<p;
 r.shuffle=(arr)=>{for(let i=arr.length-1;i>0;i--){const j=(r()*(i+1))|0;[arr[i],arr[j]]=[arr[j],arr[i]]}return arr};return r}
function hash(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
let FX=RNG(Date.now()&0xffff); // cosmetic randomness (never affects generation)
const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,t)=>a+(b-a)*t,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),TAU=Math.PI*2;
function angDiff(a,b){let d=b-a;while(d>Math.PI)d-=TAU;while(d<-Math.PI)d+=TAU;return d}
// ---- save (meta progress, settings) ----
const SAVE_KEY='crypt_save_v1';
const SAVE_DEF=()=>({v:1,gold:0,up:{hp:0,dmg:0,purse:0,luck:0},relics:[],heroes:['toasty','butter','glitch'],seen:{},
 stats:{runs:0,deaths:0,clears:0,best:0,kills:0,boss:0,mini:0,goldEarned:0,rolls:0,perks:0},last:'toasty',
 bestiary:{},bossKills:{},miniKills:{},skins:{},skinOwn:['classic'],chal:[],chalWins:{},unlocked:[],
 set:{music:60,sfx:80,fx:1,scan:1,crt:0,lefty:0,autofire:IS_TOUCH?1:0,assist:IS_TOUCH?1:0,shake:1,light:1,nums:1,broswap:1,fxq:1,howToSeen:0}});
let SAVE=SAVE_DEF();
function loadSave(){try{const s=JSON.parse(localStorage.getItem(SAVE_KEY)||'null');if(s&&s.v===1){const d=SAVE_DEF();
 SAVE=Object.assign(d,s);SAVE.up=Object.assign(d.up,s.up||{});SAVE.stats=Object.assign(d.stats,s.stats||{});SAVE.set=Object.assign(d.set,s.set||{});
 if(!Array.isArray(SAVE.relics))SAVE.relics=[];if(!Array.isArray(SAVE.heroes))SAVE.heroes=d.heroes;for(const h of d.heroes)if(!SAVE.heroes.includes(h))SAVE.heroes.push(h);
 for(const k of['bestiary','bossKills','miniKills','skins','chalWins'])if(!SAVE[k]||typeof SAVE[k]!='object'||Array.isArray(SAVE[k]))SAVE[k]={};for(const k of['skinOwn','chal','unlocked'])if(!Array.isArray(SAVE[k]))SAVE[k]=d[k].slice();if(!SAVE.skinOwn.includes('classic'))SAVE.skinOwn.unshift('classic');
 SAVE.gold=Math.max(0,SAVE.gold|0);
 // v0.8: SCAPE GOAT retired; keep kill counts under the replacement charger
 if(SAVE.bestiary&&SAVE.bestiary.goat){SAVE.bestiary.ragetoaster=(SAVE.bestiary.ragetoaster||0)+SAVE.bestiary.goat;delete SAVE.bestiary.goat}
 }else SAVE=SAVE_DEF()}catch(e){SAVE=SAVE_DEF()}}
function save(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(SAVE))}catch(e){}}
loadSave();
// ---- input ----
const KEYS=new Set(),PRESS=new Set();const MOUSE={x:0,y:0,down:false,used:false};
addEventListener('keydown',e=>{const k=e.key.length==1?e.key.toLowerCase():e.key;if(!KEYS.has(k))PRESS.add(k);KEYS.add(k);
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','Tab'].includes(e.key)&&GS.mode!='title')e.preventDefault()});
addEventListener('keyup',e=>{const k=e.key.length==1?e.key.toLowerCase():e.key;KEYS.delete(k)});
addEventListener('blur',()=>{KEYS.clear();MOUSE.down=false});
cv.addEventListener('mousemove',e=>{const[x,y]=fromCss(e.clientX,e.clientY);MOUSE.x=x;MOUSE.y=y;MOUSE.used=true});
cv.addEventListener('mousedown',e=>{if(e.button===0){MOUSE.down=true;MOUSE.used=true}if(e.button===2)PRESS.add('roll');if(e.button===1){e.preventDefault();PRESS.add('spec')}});addEventListener('mouseup',()=>MOUSE.down=false);
cv.addEventListener('contextmenu',e=>e.preventDefault());
const pressed=k=>PRESS.has(k);
// global game state shell (filled in by 50-game)
const GS={mode:'title',t:0,paused:false,run:null,hub:null,banner:null,shake:0,glitch:0,flash:0,ca:0,map:false,hitstop:0,kick:[0,0]};
const $=id=>document.getElementById(id);

// ---- pixel art: string maps -> canvases (plus mirrored + white-flash copies) ----
const PAL={k:'#0b0a0f',w:'#f4f1e8',b:'#b9b2a2',y:'#ffd400',o:'#c8862a',g:'#8a5a12',m:'#ff2bd6',c:'#00f0ff',r:'#ff2045',R:'#8a0f25',
 n:'#1e2a55',N:'#3a4f9a',d:'#24202e',D:'#4a4458',s:'#a9b3bd',S:'#5c6570',P:'#f8387f',p:'#7a2cff',G:'#48e070',E:'#1f8a45',e:'#ffffff',h:'#8a5a2b',H:'#4b2e16',
 u:'#f6d36b',t:'#0b9191',T:'#086f72',a:'#b10ac4',l:'#9be7ff',z:'#3b1537'};
const SPR={};
function mkc(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function sprite(name,rows){const h=rows.length,w=Math.max(...rows.map(r=>r.length));const c=mkc(w,h),g=c.getContext('2d');
 rows.forEach((r,y)=>{for(let x=0;x<r.length;x++){const ch=r[x];if(ch!='.'&&PAL[ch]){g.fillStyle=PAL[ch];g.fillRect(x,y,1,1)}}});return reg(name,c)}
// register a sprite canvas; k = native px per logical px (1 = legacy, HD = detailed). Mirrored / white-flash / RGB-split
// copies are created lazily the first time they're drawn (keeps startup fast with hundreds of animation frames).
function reg(name,c,k=1){const W=c.width,H=c.height;const tint=col=>{const t=mkc(W,H),g=t.getContext('2d');g.drawImage(c,0,0);g.globalCompositeOperation='source-in';g.fillStyle=col;g.fillRect(0,0,W,H);return t};
 let f,wh,whf,red,cyn;const o={c,w:W/k,h:H/k,k};const flipC=src=>{const t=mkc(W,H),g=t.getContext('2d');g.translate(W,0);g.scale(-1,1);g.drawImage(src,0,0);return t};
 Object.defineProperties(o,{f:{get(){return f||(f=flipC(c))}},whf:{get(){return whf||(whf=flipC(o.wh))}},
  wh:{get(){return wh||(wh=tint('#fff'))}},red:{get(){return red||(red=tint('#ff2bd6'))}},cyn:{get(){return cyn||(cyn=tint('#00f0ff'))}}});
 return SPR[name]=o}
// procedural sprite: draw with canvas ops, then hard-threshold alpha so edges stay pixel-crisp
function psprite(name,w,h,fn){const c=mkc(w,h),g=c.getContext('2d');fn(g);const d=g.getImageData(0,0,w,h),u=d.data;for(let i=3;i<u.length;i+=4)u[i]=u[i]<110?0:255;g.putImageData(d,0,0);return reg(name,c)}
// ---- item icons (12x12) ----
const ITEM_ART={
 crust:["..kkkkkkkk..",".khhhhhhhhk.","khhHHHHHHhhk","khHHkHHHHHhk","khHHHHHkHHhk","khHHHHHHHHhk","khHkHHHHHHhk","khHHHHHkHHhk","khHHHHHHHHhk","khhhhhhhhhhk",".kkkkkkkkkk.","............"],
 butter:["............","............","...kkkkkkk..","..kuuuuuuuk.",".kuuuuuuuuk.",".keuuuuuuok.",".kuuuuuuook.",".kooooooook.",".ksssssssssk","kSSSSSSSSSSk",".kkkkkkkkkk.","............"],
 lightbar:["............","kkkkkkkkkkkk","keeeeeeeeeek","klelelelelek","keeeeeeeeeek","kkkkkkkkkkkk",".l.l.l.l.l..","l.l.l.l.l.l.",".l.l.l.l.l..","l.l.l.l.l.l.","............","............"],
 shotgun:["..........y.","........yyy.","kkkkkkkkkk.y","kSSSSSSSSkyy","kssssssssk..","kkkkkkkkkk..",".khhk.......",".khhk.......","khhk........","kkk.........","...y..y.....","....y.......","......y....."].slice(0,12),
 acid:["....kkkk....","...kyyyyk...","..kyyyyyyk..","..kyykkyyk..","..kykyykyk..","..kyyyyyyk..","...kyyyyk...","....kyyk....",".....yy.....",".....y......","....y.y.....","............"],
 blankey:["kkkkkkkkkkk.","kyyyyyyyyyk.","kyuyyyyuyyk.","kyyyyyyyyyyk","kyyyuyyyyuyk","kyyyyyyyyyyk",".kyyyyyuyyyk",".kyuyyyyyyk.","..kyyyyyyyk.","..kkyyyykk..","....kkkk....","............"],
 rock:["............","....kkkk....","...kDDDDk...","..kDsDDDDk..",".kDsDDDDDDk.",".kDDDDDsDDk.",".kDDDDDDDDk.",".kSDDDDDDSk.","..kSSDDSSk..","...kkkkkk...","............","............"],
 glizzy:["............","............","..kkkkkkkk..",".kuuuuuuuuk.","khrrrrrrrrhk","krryrryrryrk","khrrrrrrrrhk",".kuuuuuuuuk.","..kkkkkkkk..","............","............","............"],
 bouncy:["............","....kkkk....","..kkmmmmkk..",".kmmeemmmmk.",".kmeemmmmmk.","kmmmmmmmmmmk","kmmmmmmmmmmk",".kmmmmmmmak.",".kammmmmaak.","..kkaaaakk..","....kkkk....","............"],
 halo:["............","..kkkkkkkk..",".kyyyyyyyyk.","kyykkkkkkyyk",".kyyyyyyyyk.","..kkkkkkkk..","............",".....kk.....","....kcck....","....kcck....",".....kk.....","............"],
 sneakers:["............","............","....kkk.....","...ksssk....","...kseesk...","..ksssssk...","..kssssssk..",".ksssssssskk","kssssssssssk","klllllllllk.","kkkkkkkkkkk.","............"],
 bighead:["...kkkkkk...","..kwwwwwwk..",".kwwwwwwwwk.","kwwkkwwkkwwk","kwwkkwwkkwwk","kwwwwwwwwwwk","kwwwwkkwwwwk",".kwkwkwkwkk.","..kwkwkwkk..","...kk..k....","....k.......","............"],
 goathorn:["............","kk..........","kok.........",".koh........","..koh.......","..kooh......","...kooh.....","...kooohk...","....koooohk.",".....kkkkkk.","............","............"],
 insider:["............","....kkkk....","...kyyyyk...","..kyykkyyk..","..kykeekyk..",".kyykeekyyk.",".kyyykkyyyk.","kyyyyyyyyyyk","kkkkkkkkkkkk","............","............","............"],
 coin:["...kkkkkk...","..kyyyyyyk..",".kyyokkoyyk.","kyyokyykoyyk","kyykykkykyyk","kyykykkykyyk","kyyokyykoyyk",".kyyokkoyyk.","..kyyyyyyk..","...krrrrk...","...kRkkRk...","............"],
 soda:["....kk......","....kk......","..kkkkkkk...","..kPPPPPk...","..kPeePPk...","..kPPPPPk...","..keeeeek...","..kPPPPPk...","..kPPPPPk...","..kPPPPPk...","...kkkkk....","............"],
 rgb:["............","..kk..kk....",".krrkkcck...",".krrkkcck...","..kk..kk....","....kk......","...kmmk.....","...kmmk.....","....kk......","............","............","............"],
 toaster:["............","..kkkkkkkk..",".kssssssssk.",".skkskkskks.",".kssssssssk.",".kssssssssk.",".ksSssssSsk.",".kssssssssk.",".kSSSSSSSSk.","..kk....kk..","............","............"],
 pat:["............","............","....kkkk....","...kuuuuk...","..kuuuuuuk..","..keuuuuok..","...kooook...","....kkkk....","............","............","............","............"],
 fools:["....kkkk....","...kyyyyk...","..kyoyyoyk..","..kyyyyyyk..","...kyyyyk...","....kkkk....","..kkkk......",".kyyyyk.....",".kyoyyk.....",".kyyyyk.....","..kkkk......","............"],
 heart:["............","..kk...kk...",".krrk.krrk..","krerrkrrrrk.","krrrrrrrrrk.","krrrrrrrrrk.",".krrrrrrrk..","..krrrrrk...","...krrrk....","....krk.....",".....k......","............"],
 dmgup:["......k.....",".....kyk....","....kyyyk...","...kyyyyyk..","..kkkyyykkk.","....kyyyk...","....kyyyk...","....kyyyk...","....kkkkk...","............","............","............"],
 purse:["............","....kkk.....","...kyyyk....","..kkkkkkk...",".khhhhhhhk..","khhhyyyhhhk.","khhyhhhyhhk.","khhhyyyhhhk.","khhhhhhhhhk.",".kkkkkkkkk..","............","............"],
 luck:["............","...kk..kk...","..kGGkkGGk..","..kGGGGGGk..","...kGGGGk...","..kGGkkGGk..","..kGGk.kGGk.","...kk.k.kk..",".....k......",".....k......","............","............"],
};
// (HD versions of every icon are built in 16-hd-misc.js via hdify)

// ---- HD pixel toolkit: sprites are painted per-pixel at HD x the logical resolution (shaded 4-tone ramps + ink outline) ----
// The game still thinks in logical px (LW x 180); the buffer is HD x that (4x logical, 960x576 for a 240x144 room), so sprites/tiles get four times the pixel density.
const HD=4,ART=2,POST=2,INK='#0b0a0f';
function px(g,c,x,y,w=1,h=1){g.fillStyle=c;g.fillRect(x|0,y|0,w,h)}
function miniSkull(g,x,y,col,eye='#000'){px(g,col,x+1,y,4,1);px(g,col,x,y+1,6,3);px(g,col,x+1,y+4,4,1);px(g,eye,x+1,y+2,1,1);px(g,eye,x+4,y+2,1,1);px(g,eye,x+2,y+4,1,1)}
// 5x5 pixel font for in-world signs + HUD (A-Z 0-9 punctuation)
const F5={'A':'0111010001111111000110001','B':'1111010001111101000111110','C':'0111110000100001000001111','D':'1111010001100011000111110','E':'1111110000111101000011111','F':'1111110000111101000010000','G':'0111110000101111000101111','H':'1000110001111111000110001','I':'1111100100001000010011111','J':'0011100010000101001001100','K':'1000110010111001001010001','L':'1000010000100001000011111','M':'1000111011101011000110001','N':'1000111001101011001110001','O':'0111010001100011000101110','P':'1111010001111101000010000','Q':'0111010001101011001001101','R':'1111010001111101001010001','S':'0111110000011100000111110','T':'1111100100001000010000100','U':'1000110001100011000101110','V':'1000110001100010101000100','W':'1000110001101011101110001','X':'1000101010001000101010001','Y':'1000101010001000010000100','Z':'1111100010001000100011111','0':'0111010011101011100101110','1':'0010001100001000010001110','2':'1111000001011101000011111','3':'1111000001011100000111110','4':'1001010010111110001000010','5':'1111110000111100000111110','6':'0111010000111101000101110','7':'1111100001000100010000100','8':'0111010001011101000101110','9':'0111010001011110000101110','#':'0101011111010101111101010','!':'0010000100001000000000100','.':'0000000000000000000000100',':':'0000000100000000010000000','/':'0000100010001000100010000','?':'0111010001001100000000100','+':'0000000100011100010000000','-':'0000000000011100000000000',"'":'0010000100000000000000000',' ':'0000000000000000000000000','$':'0111110100011100010111110','%':'1000100010001000100010001',',':'0000000000000000010001000','=':'0000011111000001111100000'};
const _h2=v=>Math.round(v*2)/2;
function text5raw(g,s,x,y,col,scale=1){s=String(s).toUpperCase().replace(/[—–]/g,'-');x=_h2(x);y=_h2(y);g.fillStyle=col;for(const ch of s){const m=F5[ch];if(m){for(let i=0;i<25;i++)if(m[i]=='1'){const px=x+(i%5)*scale,py=y+((i/5)|0)*scale;g.fillRect(px,py,scale,scale);if(scale>=1){g.fillStyle=typeof mix=='function'?mix(col,'#ffffff',.35):col;g.fillRect(px,py,scale*.5,scale*.5);g.fillStyle=col}}}x+=6*scale}}
const TEXT_C={},TEXT_Q=[];let TEXT_BUSY=0;
function text5sheet(s,col,scale,mode,sh){
 s=String(s).toUpperCase().replace(/[—–]/g,'-');const key=mode+'|'+s+'|'+col+'|'+scale+'|'+(sh||'')+'|'+HD;
 let c=TEXT_C[key];if(c)return c;
 const pad=2,w=Math.max(1,text5w(s,scale)+pad*2),h=5*scale+pad*2;
 c=mkc(Math.ceil(w*HD),Math.ceil(h*HD));const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.setTransform(HD,0,0,HD,0,0);
 TEXT_BUSY=1;
 if(mode=='o'){for(const[a,b]of[[-.5,0],[.5,0],[0,-.5],[0,.5],[.5,.5]])text5raw(g,s,pad+a,pad+b,sh||'#000',scale);text5raw(g,s,pad,pad,col,scale)}
 else if(mode=='s'){text5raw(g,s,pad+.5*scale,pad+.5*scale,sh||'#000',scale);text5raw(g,s,pad,pad,col,scale)}
 else text5raw(g,s,pad,pad,col,scale);
 TEXT_BUSY=0;c._pad=pad;TEXT_C[key]=c;TEXT_Q.push(key);
 if(TEXT_Q.length>240){const old=TEXT_Q.shift();delete TEXT_C[old]}
 return c}
function text5blit(g,s,x,y,col,scale,mode,sh){
 if(TEXT_BUSY||g!==bx||!HD){if(mode=='o'){for(const[a,b]of[[-.5,0],[.5,0],[0,-.5],[0,.5],[.5,.5]])text5raw(g,s,x+a,y+b,sh||'#000',scale);text5raw(g,s,x,y,col,scale)}
  else if(mode=='s'){text5raw(g,s,x+.5*scale,y+.5*scale,sh||'#000',scale);text5raw(g,s,x,y,col,scale)}
  else text5raw(g,s,x,y,col,scale);return}
 const c=text5sheet(s,col,scale,mode,sh),pad=c._pad||2;
 g.imageSmoothingEnabled=false;g.drawImage(c,0,0,c.width,c.height,x-pad,y-pad,c.width/HD,c.height/HD)}
function text5(g,s,x,y,col,scale=1){text5blit(g,s,x,y,col,scale,'plain')}
const text5w=(s,scale=1)=>String(s).length*6*scale-scale;
function text5s(g,s,x,y,col,scale=1,sh='#000'){text5blit(g,s,x,y,col,scale,'s',sh)}
function text5o(g,s,x,y,col,scale=1,sh='#000'){text5blit(g,s,x,y,col,scale,'o',sh)}
// ---- colour helpers ----
function hex2rgb(h){h=h.replace('#','');if(h.length==3)h=h.split('').map(c=>c+c).join('');const n=parseInt(h.slice(0,6),16);return[n>>16&255,n>>8&255,n&255]}
function rgb2hex(r,g,b){return'#'+((1<<24)|(r<<16)|(g<<8)|b).toString(16).slice(1)}
function mix(a,b,t){const A=hex2rgb(a),B=hex2rgb(b);return rgb2hex(...A.map((v,i)=>Math.round(v+(B[i]-v)*t)))}
// 4-tone ramp with hue-shifted shadows (toward violet) and warm highlights: [shadow, mid-shadow, base, highlight]
const RAMPC={};function ramp(c){return RAMPC[c]||(RAMPC[c]=[mix(c,'#1a0b2e',.6),mix(c,'#2a1240',.3),c,mix(c,'#fff6d8',.45)])}
const U32C={};function u32(hex){if(typeof hex=='number')return hex;let v=U32C[hex];if(v===undefined){const[r,g,b]=hex2rgb(hex);v=U32C[hex]=((255<<24)|(b<<16)|(g<<8)|r)>>>0}return v}
const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(v=>v/16-.5);
// pixel buffer painter (native HD pixels)
class PB{constructor(w,h){this.w=w;this.h=h;this.d=new Uint32Array(w*h)}
 set(x,y,c){x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=this.w||y>=this.h)return;this.d[y*this.w+x]=u32(c)}
 get(x,y){return x<0||y<0||x>=this.w||y>=this.h?0:this.d[y*this.w+x]}
 rect(x,y,w,h,c){const v=u32(c);for(let j=Math.round(y);j<Math.round(y+h);j++)for(let i=Math.round(x);i<Math.round(x+w);i++)this.set(i,j,v)}
 // shaded ellipse lit from upper-left-front; col = base colour or explicit 4-ramp
 ell(cx,cy,rx,ry,col,o={}){const V=(Array.isArray(col)?col:ramp(col)).map(u32),lx=o.lx??-.45,ly=o.ly??-.62;
  for(let y=Math.floor(cy-ry);y<=Math.ceil(cy+ry);y++)for(let x=Math.floor(cx-rx);x<=Math.ceil(cx+rx);x++){const nx=(x+.5-cx)/rx,ny=(y+.5-cy)/ry,d=nx*nx+ny*ny;if(d>1)continue;
   if(o.clip&&!o.clip(x,y))continue;if(o.flat){this.set(x,y,V[o.tone??2]);continue}
   const nz=Math.sqrt(1-d);const L=lx*nx+ly*ny+.6*nz+BAYER[(y&3)*4+(x&3)]*.18+(o.bias||0);this.set(x,y,V[L>.8?3:L>.36?2:L>.02?1:0])}}
 // shaded rounded box: top edge lit, bottom/right in shadow
 box(x,y,w,h,col,r=0,o={}){const V=(Array.isArray(col)?col:ramp(col)).map(u32);x=Math.round(x);y=Math.round(y);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){if(r){const qx=i<r?r-i-.5:i>=w-r?i-(w-r)+.5:0,qy=j<r?r-j-.5:j>=h-r?j-(h-r)+.5:0;if(qx*qx+qy*qy>r*r)continue}
   if(o.flat){this.set(x+i,y+j,V[o.tone??2]);continue}
   const ty=j/Math.max(1,h-1),tx=i/Math.max(1,w-1);let L=.62-ty*.95-(tx-.5)*.4+BAYER[((y+j)&3)*4+((x+i)&3)]*.22+(o.bias||0);if(j==0&&!o.notop)L=1;
   this.set(x+i,y+j,V[L>.82?3:L>.2?2:L>-.28?1:0])}}
 line(x0,y0,x1,y1,c,w=1){const v=u32(c),n=Math.max(1,Math.ceil(Math.max(Math.abs(x1-x0),Math.abs(y1-y0))));for(let i=0;i<=n;i++){const x=x0+(x1-x0)*i/n,y=y0+(y1-y0)*i/n;
  for(let a=0;a<w;a++)for(let b=0;b<w;b++)this.set(Math.floor(x-(w-1)/2+a),Math.floor(y-(w-1)/2+b),v)}}
 tri(ax,ay,bx,by,cx,cy,c){const v=u32(c);const minx=Math.floor(Math.min(ax,bx,cx)),maxx=Math.ceil(Math.max(ax,bx,cx)),miny=Math.floor(Math.min(ay,by,cy)),maxy=Math.ceil(Math.max(ay,by,cy));
  const s=(px,py,qx,qy,rx,ry)=>(px-rx)*(qy-ry)-(qx-rx)*(py-ry);for(let y=miny;y<=maxy;y++)for(let x=minx;x<=maxx;x++){const X=x+.5,Y=y+.5,d1=s(X,Y,ax,ay,bx,by),d2=s(X,Y,bx,by,cx,cy),d3=s(X,Y,cx,cy,ax,ay);
   if(!((d1<0||d2<0||d3<0)&&(d1>0||d2>0||d3>0)))this.set(x,y,v)}}
 text(s,x,y,c){s=String(s).toUpperCase();for(const ch of s){const m=F5[ch];if(m)for(let i=0;i<25;i++)if(m[i]=='1')this.set(x+i%5,y+((i/5)|0),c);x+=6}}
 // 1px ink outline around the silhouette (diag adds corners for a chunkier read)
 outline(c=INK,diag=false){const v=u32(c),W=this.w,H=this.h,d=this.d,o=new Uint32Array(d);const A=(i,j)=>i>=0&&j>=0&&i<W&&j<H&&d[j*W+i]!==0;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(d[y*W+x])continue;if(A(x+1,y)||A(x-1,y)||A(x,y+1)||A(x,y-1)||diag&&(A(x+1,y+1)||A(x-1,y-1)||A(x+1,y-1)||A(x-1,y+1)))o[y*W+x]=v}this.d=o}
 // shift a horizontal band (glitch tear)
 tear(y,h,dx){const W=this.w;for(let j=y;j<y+h&&j<this.h;j++){const row=this.d.slice(j*W,j*W+W);for(let i=0;i<W;i++){const s=i-dx;this.d[j*W+i]=s>=0&&s<W?row[s]:0}}}
 canvas(){const c=mkc(this.w,this.h),g=c.getContext('2d'),id=g.createImageData(this.w,this.h);new Uint32Array(id.data.buffer).set(this.d);g.putImageData(id,0,0);return c}
 reg(name,art){art=art==null?ART:art;let c=this.canvas();if(art!==HD)c=scaleCanvas(c,art,HD);return reg(name,c,HD)}}
function scale2xCanvas(src){const w=src.width,h=src.height,c=mkc(w*2,h*2),sg=src.getContext('2d'),id=sg.getImageData(0,0,w,h);
 const S=new Uint32Array(id.data.buffer),out=sg.createImageData(w*2,h*2),D=new Uint32Array(out.data.buffer);
 const at=(x,y)=>x<0||y<0||x>=w||y>=h?0:S[y*w+x];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=at(x,y),A=at(x,y-1),B=at(x+1,y),C=at(x-1,y),E=at(x,y+1);let a=p,b=p,c2=p,d=p;
  if(C===A&&C!==E&&A!==B)a=A;if(A===B&&A!==C&&B!==E)b=B;if(E===C&&E!==B&&C!==A)c2=C;if(B===E&&B!==A&&E!==C)d=E;
  const i=(y*2)*(w*2)+(x*2);D[i]=a;D[i+1]=b;D[i+w*2]=c2;D[i+w*2+1]=d}
 const dg=c.getContext('2d');dg.putImageData(out,0,0);return c}
function scaleCanvas(src,fromK,toK){if(fromK===toK)return src;let c=src,k=fromK;while(k<toK){c=scale2xCanvas(c);k*=2}
 if(k===toK)return c;const nw=Math.max(1,Math.round(src.width*toK/fromK)),nh=Math.max(1,Math.round(src.height*toK/fromK));
 const o=mkc(nw,nh),g=o.getContext('2d');g.imageSmoothingEnabled=true;g.drawImage(c,0,0,c.width,c.height,0,0,nw,nh);return o}
function PBX(w,h){const S=HD/ART,P=new PB(Math.round(w*S),Math.round(h*S));const X=v=>v*S;
 const clipOf=o=>{if(!o||!o.clip)return o;const fn=o.clip,o2={};for(const k in o)o2[k]=o[k];o2.clip=(x,y)=>fn(x/S,y/S);return o2};
 return{get w(){return P.w},get h(){return P.h},get d(){return P.d},set d(v){P.d=v},_P:P,_S:S,
  set(x,y,c){if(S<=1)return P.set(x,y,c);P.rect(X(x),X(y),S,S,c)},
  get(x,y){return P.get(Math.round(X(x)),Math.round(X(y)))},
  rect(x,y,w,h,c){P.rect(X(x),X(y),X(w),X(h),c)},
  box(x,y,w,h,c,r=0,o={}){P.box(X(x),X(y),X(w),X(h),c,r?X(r):0,o)},
  ell(cx,cy,rx,ry,col,o={}){P.ell(X(cx),X(cy),X(rx),X(ry),col,clipOf(o))},
  line(x0,y0,x1,y1,c,w=1){P.line(X(x0),X(y0),X(x1),X(y1),c,Math.max(1,X(w)))},
  tri(ax,ay,bx,by,cx,cy,c){P.tri(X(ax),X(ay),X(bx),X(by),X(cx),X(cy),c)},
  text(s,x,y,c){s=String(s).toUpperCase();for(const ch of s){const m=F5[ch];if(m)for(let i=0;i<25;i++)if(m[i]=='1')P.rect(X(x+i%5),X(y+((i/5)|0)),Math.max(1,S),Math.max(1,S),c);x+=6}},
  outline(c,diag){P.outline(c,diag)},tear(y,h,dx){P.tear(Math.round(X(y)),Math.max(1,Math.round(X(h))),Math.round(X(dx)))},
  canvas(){return P.canvas()},reg(name){return P.reg(name,HD)}}}

// canvas-drawn sprite at HD (vector ops), alpha-thresholded, optionally inked; fn gets a native-px context
function hsprite(name,w,h,fn,o={}){const c=mkc(w*ART,h*ART),g=c.getContext('2d');fn(g,c.width,c.height);const id=g.getImageData(0,0,c.width,c.height);const P=new PB(c.width,c.height);
 const u=new Uint32Array(id.data.buffer);for(let i=0;i<u.length;i++)P.d[i]=(u[i]>>>24)<110?0:(u[i]|0xff000000)>>>0;if(o.post)o.post(P);if(o.ink!==false)P.outline(INK,o.diag);return P.reg(name)}
// automatic form shading for flat-coloured art: lit upper-left edges, shaded lower-right edges (per colour region)
function autoShade(P,skip){const W=P.w,H=P.h,d=P.d,o=new Uint32Array(d),ink=u32(INK);const hexOf=v=>rgb2hex(v&255,v>>8&255,v>>16&255);const cache={};
 const R=v=>cache[v]||(cache[v]=ramp(hexOf(v)).map(u32));
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const v=d[y*W+x];if(!v||v===ink||skip&&skip(v))continue;const up=P.get(x,y-1),lf=P.get(x-1,y),dn=P.get(x,y+1),rt=P.get(x+1,y),dn2=P.get(x,y+2);
  if(up!==v&&(up===0||up===ink||lf!==v))o[y*W+x]=R(v)[3];else if(dn!==v||rt!==v&&(rt===0||rt===ink))o[y*W+x]=R(v)[1];else if(dn2!==v&&(dn2===0||dn2===ink))o[y*W+x]=R(v)[1]}P.d=o}
// string-map sprite -> EPX 2x upscale (smoother diagonals) -> auto form shading; keeps the original ink lines
function hdify(name,rows,pal=PAL){const h=rows.length,w=Math.max(...rows.map(r=>r.length));const at=(x,y)=>x<0||y<0||y>=h||x>=w?'.':(rows[y][x]||'.');
 const P=new PB(w*2,h*2);const put=(x,y,ch)=>{if(ch!='.'&&pal[ch])P.set(x,y,pal[ch])};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=at(x,y),A=at(x,y-1),B=at(x+1,y),C=at(x-1,y),D=at(x,y+1);let a=p,b=p,c=p,d=p;
  if(C==A&&C!=D&&A!=B)a=A;if(A==B&&A!=C&&B!=D)b=B;if(D==C&&D!=B&&C!=A)c=C;if(B==D&&B!=A&&D!=C)d=D;
  if(p=='.'){if(a=='k'&&b=='.'&&c=='.')a='.';if(b=='k'&&a=='.'&&d=='.')b='.';if(c=='k'&&a=='.'&&d=='.')c='.';if(d=='k'&&b=='.'&&c=='.')d='.'} // don't grow ink into empty space
  put(x*2,y*2,a);put(x*2+1,y*2,b);put(x*2,y*2+1,c);put(x*2+1,y*2+1,d)}
 autoShade(P);return P.reg(name)}

// ---- HD heroes: 4-direction (down / up / side, side mirrored for left), idle x2, walk x4, attack, all procedurally painted ----
// Authored at 32x36 (logical 16x18), painted through PBX at HD (64x72 when HD=4) with extra facial detail. Chibi Skullz proportions: big skull, small hoodie body, stubby legs.
const HERO_LOOK={
 toasty:{skull:'#ece4d0',eye:'#ffd400',body:'#2c2538',leg:'#1c1824',shoe:'#ffd400',hat:'cap',hatC:'#1e2a55',teeth:'#ffd400',chest:'chain'},
 butter:{skull:'#ffcf1f',eye:'#ffffff',body:'#0b9191',leg:'#086f72',shoe:'#f6d36b',hat:'pat',hatC:'#f6e08a',teeth:'#fff6d8',chest:'drip'},
 glitch:{skull:'#f4f1e8',eye:'#ff2045',body:'#7a2cff',leg:'#3b1a70',shoe:'#00f0ff',hat:'none',teeth:'#f4f1e8',chest:'rgb',rgb:1},
 pyrite:{skull:'#e0a82e',eye:'#48e070',body:'#1f8a45',leg:'#145c2e',shoe:'#e0a82e',hat:'shards',hatC:'#48e070',teeth:'#fff2a8',chest:'buttons'},
};
const HERO_POSES=['i0','i1','w0','w1','w2','w3','a'];
function heroFrame(id,dir,pose){const L=HERO_LOOK[id],P=new PBX(32,36);
 const bob=pose=='i1'||pose=='a'?1:pose=='w1'||pose=='w3'?-1:0,atk=pose=='a';
 const side=dir=='s',up=dir=='u';
 // legs + shoes (walk cycle lifts one foot / swings legs in profile)
 const lift=(k)=>(pose=='w1'&&k==0)||(pose=='w3'&&k==1)?2:0;
 const legs=side?[[13+(pose=='w1'?2:pose=='w3'?-2:0),0],[16+(pose=='w1'?-2:pose=='w3'?2:0),1]]:[[11,0],[17,1]];
 for(const[lx,k]of legs){const ly=29-lift(k);P.box(lx,ly,4,5-(lift(k)?1:0),L.leg,1);P.rect(lx,33-lift(k)-(lift(k)?1:0),side?5:4,1,L.shoe)}
 // body (hoodie)
 const by=20+bob;P.box(9,by,14,10,L.body,3);
 if(!up&&!side){if(L.chest=='chain'){P.line(12,by+2,16,by+6,'#ffd400');P.line(20,by+2,16,by+6,'#ffd400');P.rect(15,by+6,2,2,'#fff2a8');P.set(16,by+7,'#c8862a')}
  else if(L.chest=='drip'){for(const[x,l]of[[11,3],[14,5],[18,2],[20,4]])P.rect(x,by,2,l,'#f6d36b')}
  else if(L.chest=='rgb'){P.rect(11,by+4,10,1,'#ff2bd6');P.rect(11,by+6,10,1,'#00f0ff')}
  else if(L.chest=='buttons'){P.rect(15,by+3,2,2,'#ffd400');P.rect(15,by+6,2,2,'#ffd400')}}
 if(up){P.rect(12,by+1,8,1,mix(L.body,'#000',.35));P.rect(15,by+2,2,6,mix(L.body,'#000',.25))} // hood seam
 // arms (attack pose raises the front arm)
 if(side){const sw=pose=='w1'?2:pose=='w3'?-2:0;if(atk){P.box(20,by+2,7,4,L.body,2)}else P.ell(16+sw,by+5,2.5,3.5,L.body)}
 else{const ay=atk?-2:0;P.ell(8,by+4+ay,2.4,3.4,L.body);P.ell(24,by+4+ay,2.4,3.4,L.body)}
 // skull
 const hx=side?15:16,hy=10+bob;
 P.box(side?12:10,hy+5,side?13:12,6,L.skull,2,{bias:.12}); // jaw
 P.ell(hx,hy,11.5,9.6,L.skull,{bias:.2});
 if(!up){ // face
  const eyes=side?[[21,hy+1]]:[[11.5,hy+1],[20.5,hy+1]];
  for(const[ex,ey]of eyes){P.ell(ex,ey,side?2.6:3.2,3.3,[INK,INK,INK,INK],{flat:1});P.rect(ex-1,ey-1,2,2,L.eye);P.set(ex-1,ey-1,'#ffffff');P.set(ex,ey+1,mix(L.eye,'#000',.4))}
  if(side){P.rect(25,hy+5,2,2,INK)}else{P.rect(15,hy+5,2,1,INK);P.set(15,hy+6,INK);P.set(16,hy+6,INK)}
  // teeth (attack: jaw drops, mouth opens)
  const ty=hy+8+(atk?1:0),tx0=side?18:11,tx1=side?24:21;if(atk)P.rect(tx0,ty-1,tx1-tx0,1,INK);
  for(let x=tx0;x<tx1;x+=3){P.rect(x,ty,2,2,L.teeth);P.set(x+2,ty,INK);P.set(x+2,ty+1,INK)}
  P.rect(tx0,ty+2,tx1-tx0,1,mix(L.skull,'#1a0b2e',.5))}
 else{P.line(13,hy-2,15,hy+2,mix(L.skull,'#1a0b2e',.45));P.set(16,hy+3,mix(L.skull,'#1a0b2e',.45))} // back-of-skull crack
 // headwear
 if(L.hat=='cap'){const cy=hy-3;P.ell(hx,cy,11.6,6.4,L.hatC,{clip:(x,y)=>y<=cy+1});
  if(dir=='d'){P.rect(5,cy+1,22,2,mix(L.hatC,'#000',.45));P.rect(6,cy+1,20,1,mix(L.hatC,'#3a4f9a',.5));P.rect(14,cy-5,4,3,'#ffd400');P.set(15,cy-4,'#ff2045');P.set(16,cy-4,'#00f0ff')}
  else if(side){P.rect(16,cy+1,13,2,mix(L.hatC,'#000',.45));P.rect(16,cy+1,12,1,mix(L.hatC,'#3a4f9a',.5));P.rect(17,cy-4,3,3,'#ffd400')}
  else{P.rect(13,cy+1,6,2,INK);P.rect(13,cy+1,6,1,'#ffd400')}}
 else if(L.hat=='pat'){const py=hy-10;P.box(10,py,12,6,L.hatC,1);P.rect(11,py+1,4,1,'#fffbe8');for(const[x,l]of side?[[12,3],[19,4]]:[[11,3],[15,5],[20,2]])P.rect(x,py+5,1,l,L.hatC)}
 else if(L.hat=='shards'){for(const[x,h]of[[10,5],[15,7],[20,4]]){P.tri(x,hy-6,x+3,hy-6-h,x+5,hy-6,'#48e070');P.set(x+2,hy-6-h+2,'#c9ffd8')}}
 // 2x micro-detail: stitches, laces, bone shine, cap seam
 if(!up){P.rect(side?13:12,by+7,side?8:8,1,mix(L.body,'#000',.3));if(!side)P.rect(14,by+3,4,1,mix(L.body,'#fff',.08))}
 for(const[lx,k]of legs){const sy=33-lift(k)-(lift(k)?1:0);P.set(lx+1,sy,mix(L.shoe,'#fff',.4))}
 if(!up){P.set(hx-3,hy-2,mix(L.skull,'#fff',.25));P.set(hx-2,hy-3,mix(L.skull,'#fff',.12))}
 if(P._P&&P._S>=1.5){const Q=P._P,S=P._S,X=v=>v*S;
  if(!up){for(const[ex,ey]of (side?[[21,hy+1]]:[[11.5,hy+1],[20.5,hy+1]])){
    Q.ell(X(ex),X(ey),S*1.15,S*1.25,[INK,INK,INK,INK],{flat:1});
    Q.ell(X(ex)-.3,X(ey)-.4,S*.7,S*.7,L.eye);
    Q.set(X(ex)-S*.55,X(ey)-S*.7,'#ffffff');Q.set(X(ex)+.2,X(ey)+S*.15,mix(L.eye,'#000',.45))}
   const ty=hy+8+(atk?1:0),tx0=side?18:11,tx1=side?24:21;
   for(let x=tx0;x<tx1;x+=3){Q.rect(X(x)+S*.15,X(ty)+S*.15,S*1.5,S*1.4,L.teeth);Q.rect(X(x)+S*1.7,X(ty),Math.max(1,S*.35),S*1.8,INK)}
   Q.rect(X(hx)-S,X(hy)+S*2.2,S*.8,S*.6,mix(L.skull,'#1a0b2e',.35));
   if(!side){Q.rect(X(12),X(by)+S*3,S*1.2,1,mix(L.body,'#000',.2));Q.rect(X(19.5),X(by)+S*3,S*1.2,1,mix(L.body,'#000',.2))} // hoodie cords
   Q.rect(X(side?13:12),X(by)+S*6.5,S*8,1,mix(L.body,'#000',.22))}
  for(const[lx,k]of legs){const sy=33-lift(k)-(lift(k)?1:0);Q.rect(X(lx)+S*.4,X(sy),S*2,1,mix(L.shoe,'#fff',.35));Q.rect(X(lx)+S,X(sy)-1,1,S,mix(L.shoe,'#000',.25))}}
 P.outline(INK);
 if(L.rgb){const W=P.w,d=P.d,o=new Uint32Array(d);const ink=u32(INK);for(let y=0;y<P.h;y++){if((y+(pose.charCodeAt(1)||0))%3==0)continue;for(let x=1;x<W-1;x++){const i=y*W+x;
   if(!d[i]&&d[i+1]===ink)o[i]=u32('#00f0ff');if(!d[i]&&d[i-1]===ink)o[i]=u32('#ff2bd6')}}P.d=o;
  const k=HERO_POSES.indexOf(pose);if(k%3==1)P.tear(6+k*3,2,k&1?1:-1)}
 return P.reg('h_'+id+'_'+dir+'_'+pose)}
for(const id in HERO_LOOK){for(const dir of['d','u','s'])for(const p of HERO_POSES)heroFrame(id,dir,p);SPR[id]=SPR['h_'+id+'_d_i0']}
// which frame to draw for a hero: faces the shooting direction while firing (Isaac-style), otherwise the walking direction
function heroPose(P){const firing=P.fireT!=null&&GS.t-P.fireT<18;let vx=firing?P.aim[0]:P.vx,vy=firing?P.aim[1]:P.vy;
 if(Math.abs(vx)>.05||Math.abs(vy)>.05){P.dir=Math.abs(vy)>Math.abs(vx)*1.05?(vy<0?'u':'d'):'s';if(Math.abs(vx)>.05)P.fx=vx<0}
 const dir=P.dir||'d',moving=Math.abs(P.vx)+Math.abs(P.vy)>.15;let pose;
 if(firing&&GS.t-P.fireT<5)pose='a';else if(moving)pose='w'+((P.walk*.55|0)%4);else pose=(GS.t>>5)%2?'i1':'i0';
 return{name:'h_'+P.hero+'_'+dir+'_'+pose,flip:dir=='s'&&!!P.fx}}

// ---- HD enemies + pickups (procedural, shaded, multi-frame) ----
// naming: e_<type>_<frame>. Facing right; mirrored copies are used when facing left.
function _eye4(P,ex,ey,r,iris,pupil){if(!P._P||P._S<1.5)return;const Q=P._P,S=P._S;
 Q.ell(ex*S,ey*S,r*S,r*S*1.08,[INK,INK,INK,INK],{flat:1});
 Q.ell(ex*S-S*.15,ey*S-S*.2,r*S*.62,r*S*.62,iris||'#203058');
 Q.set(ex*S-r*S*.55,ey*S-r*S*.6,'#ffffff');if(pupil)Q.set(ex*S+S*.1,ey*S+S*.15,mix(iris||'#203058','#000',.4))}
function enemyArt(){
 // GLITCHLING: corrupted floating mini-skull with a torn data tail (2 frames + tele frame)
 for(let f=0;f<3;f++){const P=new PBX(26,24);const b='#c9c2b2';
  for(let x=6;x<20;x++){const l=3+((x*7+f*5)%5);P.rect(x,15,1,l,(x+f)%4==0?'#ff2bd6':(x+f)%4==2?'#00f0ff':'#7d7688')}
  P.box(7,11,12,6,b,2);P.ell(13,9,9.5,8,b);
  for(const ex of[9.5,16.5]){P.ell(ex,10,2.6,2.8,[INK,INK,INK,INK],{flat:1});P.rect(ex-1,9,2,2,f==2?'#ffffff':'#ff2045');P.set(ex-1,9,'#ffe0e0');_eye4(P,ex,9.6,1.15,f==2?'#c8f0ff':'#6a1020')}
  P.rect(12,13,2,1,INK);for(let x=8;x<18;x+=3){P.rect(x,15,2,2,'#f4f1e8');P.set(x+2,15,INK)}
  P.outline(INK);if(f==1){P.tear(4,2,2);P.tear(13,1,-2)}if(f==2){P.tear(2,3,-3);P.tear(9,2,3);P.tear(16,2,-2)}P.reg('e_glitchling_'+f)}
 // SLOP BOT: green slime robot, antenna bulb, one big eye; squash/stretch cycle (3 frames)
 for(let f=0;f<3;f++){const P=new PBX(32,28);const sq=[[13.5,9.5,0],[15,8.3,1],[12.2,10.6,-1]][f];
  P.line(16,3+sq[2],16,10,'#5c6570');P.ell(16,3+sq[2],2.4,2.4,'#ff2bd6');P.set(15,2+sq[2],'#ffd0f5');
  P.ell(16,17+sq[2]*.5,sq[0],sq[1],'#48e070',{clip:(x,y)=>y<=25});P.rect(16-sq[0]+2,24,sq[0]*2-4,2,'#1f8a45');
  for(const[x,l]of[[7,3],[12,2],[20,3],[25,2]])P.rect(x,25,2,l,'#2fbf5b');
  P.ell(16,14+sq[2]*.5,5.2,4.6,'#f4f1e8');P.rect(15,13+sq[2]*.5,3,3,INK);P.set(15,13+sq[2]*.5,'#ffffff');
  _eye4(P,16.2,14+sq[2]*.5,2.1,'#163848');
  P.rect(12,20+sq[2]*.5,8,1,'#14582c');P.rect(5,17,2,2,'#a9b3bd');P.rect(25,17,2,2,'#a9b3bd');
  P.outline(INK);P.reg('e_slop_'+f)}
 // HATE WATCHER: bat-winged eyeball; iris is drawn live (looks at you); wings flap (2) x lid (open/half/closed)
 for(let w=0;w<2;w++)for(let l=0;l<3;l++){const P=new PBX(42,28);
  const wy=w?4:-2;for(const s of[-1,1]){const cx=21+s*13;P.tri(21+s*7,10,cx+s*8,6+wy,cx-s*2,18,'#7a2cff');P.tri(21+s*7,12,cx+s*6,16+wy*.5,cx-s*1,20,'#5a1ec0');P.set(cx+s*8,6+wy,'#ff2bd6')}
  P.ell(21,14,11,11,'#f4f1e8',{bias:.05});
  for(const[a,len]of[[.3,5],[1.2,4],[2.4,5],[3.6,4],[4.5,5],[5.5,4]]){const x0=21+Math.cos(a)*10.5,y0=14+Math.sin(a)*10.5;P.line(x0,y0,x0-Math.cos(a)*len,y0-Math.sin(a)*len,'#ff6080')}
  if(l>0){const lid=l==1?6:11;P.ell(21,14,11,11,'#b10ac4',{clip:(x,y)=>y<3+lid});if(l==1)P.rect(12,9,18,1,INK);else P.rect(11,14,20,1,INK)}
  P.outline(INK);P.reg('e_watcher_'+w+l)}
 {const P=new PBX(12,12);P.ell(6,6,5.2,5.2,'#00c8e0');P.ell(6,6,2.3,2.3,[INK,INK,INK,INK],{flat:1});P.set(4,4,'#ffffff');P.set(5,4,'#e8ffff');P.outline(INK);P.reg('e_iris')}
 // RAGE TOASTER: angry walking toaster; walk x2, head-down charge, stunned with sparks
 for(let f=0;f<4;f++){const P=new PBX(34,30),ch=f==2,st=f==3,hd=ch?3:st?1:0;
  const legs=[[8,0],[13,1],[19,0],[24,1]];for(const[x,k]of legs){const o=f<2||ch?((k+f)%2?1:-1):0;P.box(x+o,21,3,6,'#5c6570',1);P.rect(x+o,26,3,1,'#24202e')}
  P.box(7,10+hd,20,13,'#8a9098',3);P.rect(8,11+hd,18,11,'#c9ccd6');P.rect(9,12+hd,16,8,'#5c6570');
  P.box(10,13+hd,5,7,'#1a1410',1);P.box(19,13+hd,5,7,'#1a1410',1);
  P.rect(11,14+hd,3,5,'#e0a050');P.rect(20,14+hd,3,5,'#e0a050');
  if(!st){P.rect(12,8+hd,3,5,'#f6d36b');P.rect(19,8+hd,3,5,'#f6d36b');P.rect(12,8+hd,3,1,'#fff7a0')}
  P.ell(12,9+hd,1.6,1.6,[INK,INK,INK,INK],{flat:1});P.ell(22,9+hd,1.6,1.6,[INK,INK,INK,INK],{flat:1});
  P.set(12,9+hd,ch||st?'#ffd400':'#ff2045');P.set(22,9+hd,ch||st?'#ffd400':'#ff2045');
  _eye4(P,12,9+hd,1.05,ch?'#fff0e0':'#6a1020');_eye4(P,22,9+hd,1.05,ch?'#fff0e0':'#6a1020');
  P.rect(15,18+hd,4,2,'#ff8a00');P.rect(25,12+hd,2,2,'#00f0ff');
  if(st){for(const[x,y,c]of[[8,7,'#00f0ff'],[16,5,'#ffd400'],[26,7,'#00f0ff'],[6,12,'#9be7ff']])P.set(x,y+hd,c)}
  P.outline(INK);P.reg('e_ragetoaster_'+f)}
 // UNFOLLOWER: "user icon" ghost with a red minus badge; tail waves (2 frames)
 for(let f=0;f<2;f++){const P=new PBX(28,30);
  P.ell(14,20,10,9,'#e8eef8',{clip:(x,y)=>y<=24});for(let x=4;x<24;x++){const l=2+((((x+f*3)/3)|0)%2)*2;P.rect(x,24,1,l,'#c8d0e0')}
  P.ell(14,9,6,6,'#f4f8ff');P.rect(11,8,1,3,INK);P.rect(16,8,1,3,INK);P.rect(12,13,4,1,'#9aa4b8');
  _eye4(P,11.5,9,1.2,'#203048');_eye4(P,16.5,9,1.2,'#203048');
  P.ell(22,4,3.6,3.6,'#ff2045');P.rect(20,4,5,1,'#ffffff');
  P.outline(INK);P.reg('e_unfollow_'+f)}
 // LURKER: a gold coin that grows teeth (closed / open bite)
 for(let f=0;f<2;f++){const P=new PBX(22,22);P.ell(11,11,10,10,'#ffd400');P.ell(11,11,7,7,'#e0a82e',{bias:-.2});
  const my=f?4:2;P.rect(4,11-my/2,14,my,INK);for(let x=4;x<18;x+=3){P.tri(x,11-my/2,x+3,11-my/2,x+1.5,11-my/2+2.5,'#f4f1e8');P.tri(x,11+my/2,x+3,11+my/2,x+1.5,11+my/2-2.5,'#f4f1e8')}
  P.rect(6,6,3,2,'#ff2045');P.rect(13,6,3,2,'#ff2045');P.set(6,6,'#ffffff');P.set(13,6,'#ffffff');P.outline(INK);P.reg('e_lurker_'+f)}
 // NUGGET: crispy chicken nugget minion (2-frame wobble)
 for(let f=0;f<2;f++){const P=new PBX(18,16);P.ell(9,8.5,7.5+(f?.6:0),6-(f?.5:0),'#d88a2a');for(const[x,y]of[[5,6],[9,4],[12,8],[7,10],[11,11],[4,9]])P.set(x,y+f*0,'#f0b850');
  P.rect(6,7,2,2,INK);P.rect(11,7,2,2,INK);P.set(6,7,'#ffffff');P.set(11,7,'#ffffff');
  _eye4(P,6.5,7.5,1.05,'#3a1a08');_eye4(P,11.5,7.5,1.05,'#3a1a08');P.rect(8,11,3,1,'#5a2e0a');P.outline(INK);P.reg('e_nugget_'+f)}
 SPR.nugget=SPR.e_nugget_0;
 // ---- pickups ----
 // coin: 4-frame spin (face, 3/4, edge, 3/4) with skull emblem
 const cw=[7,5,1.6,5];for(let f=0;f<4;f++){const P=new PBX(16,16);P.ell(8,8,cw[f],7,'#ffd400');if(f!=2)P.ell(8,8,cw[f]-1.8,5.2,'#e0a82e',{bias:-.15});
  if(f==0){P.rect(6,6,4,3,'#fff2a8');P.set(6,7,'#8a5a12');P.set(9,7,'#8a5a12');P.rect(7,9,2,1,'#fff2a8')}if(f==2)P.rect(7,2,2,12,'#c8862a');P.outline(INK);P.reg('coin_'+f)}
 SPR.coin=SPR.coin_0;
 // hearts
 const heart=(name,fill)=>{const P=new PBX(16,15);const shape=(x,y)=>{const X=(x+.5-8)/7,Y=-(y+.5-6.5)/6.5;const q=X*X+Y*Y-1;return q*q*q-X*X*Y*Y*Y<0};
  const R=ramp(fill=='empty'?'#4a4458':'#ff2045');for(let y=0;y<15;y++)for(let x=0;x<16;x++){if(!shape(x,y))continue;let c=R[2];
   if(fill=='half'&&x>=8)c=ramp('#4a4458')[x>12?1:2];else{const L=-(x-8)*.08-(y-5)*.18+BAYER[(y&3)*4+(x&3)]*.3;c=R[L>.8?3:L>-.2?2:L>-.9?1:0]}P.set(x,y,c)}
  if(fill!='empty'){P.rect(3,3,2,2,'#ffe0e8');P.set(5,3,'#ffb0c0')}P.outline(INK);P.reg(name)};
 heart('heart','full');heart('hearthalf','half');heart('heartempty','empty');
 {const P=new PBX(14,15);P.box(1,1,12,9,'#ffd400',2);P.tri(1,9,13,9,7,14,'#e0a82e');P.rect(6,3,2,8,'#fff2a8');P.rect(3,5,8,2,'#fff2a8');P.outline(INK);P.reg('shield')}
}
enemyArt();
// frame picker used by the renderer
function enemyFrame(e){const t=GS.t+((e.x*7+e.y*3)|0);switch(e.t){
 case'glitchling':return 'e_glitchling_'+(e.tele>0?2:(t>>3)%2);
 case'slop':return 'e_slop_'+[0,1,0,2][(t>>3)%4];
 case'watcher':{const bl=(t%200);return 'e_watcher_'+((t>>3)%2)+(bl<6?(bl<2||bl>3?1:2):0)}
 case'ragetoaster':return 'e_ragetoaster_'+(e.st=='run'?2:e.st=='stun'?3:(Math.abs(e.vx)+Math.abs(e.vy)>.05||1)?(t>>3)%2:0);
 case'unfollow':return 'e_unfollow_'+((t>>4)%2);
 case'lurker':return 'e_lurker_'+((e.hop%40)<22?1:0);
 case'nugget':return 'e_nugget_'+((t>>3)%2);}
 return ENEMIES[e.t].spr}

// ---- HD FAT COTY: souped-up motorized wheelchair (twin rocket boosters, gold spoke wheels, safety flag, cup holder soda),
// FAT cap, gold shades, pink BIG shirt. Same look as the No Signal Skullz boss, repainted for the Crypt at 128x128 native.
// frames: i0 i1 (idle), m0 m1 (rolling), a (pizza throw), d (soda geyser), s (stunned), r0 r1 (RAM: max boost + rage brows)
const _E=(g,x,y,rx,ry,col)=>{g.fillStyle=col;g.beginPath();g.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),0,0,TAU);g.fill()};
const _RR=(g,x,y,w,h,r,col)=>{g.fillStyle=col;g.beginPath();g.roundRect?g.roundRect(x,y,w,h,r):g.rect(x,y,w,h);g.fill()};
const _LN=(g,pts,col,w=2)=>{g.strokeStyle=col;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.stroke()};
function _flame(g,x,y,len,w){const c=['#fff7a0','#ffd400','#ff8a00','#ff2a00'];for(let k=0;k<4;k++){const L=len*(1-k*.2),W=w*(1-k*.22);g.fillStyle=c[3-k];g.beginPath();g.moveTo(x-W,y);g.quadraticCurveTo(x,y+L*1.1,x+W,y);g.fill()}}
function _wheel(g,cx,cy,rx,ry,spin,rim){_E(g,cx,cy,rx+2,ry+2,'#151517');_E(g,cx,cy,rx,ry,'#2b2b31');_E(g,cx,cy,rx-2,ry-3,'#0c0c0e');
 g.strokeStyle='#c9ccd6';g.lineWidth=1;for(let k=0;k<6;k++){const a=spin+k*Math.PI/3;g.beginPath();g.moveTo(cx,cy);g.lineTo(cx+Math.cos(a)*(rx-2),cy+Math.sin(a)*(ry-3));g.stroke()}
 g.strokeStyle=rim;g.lineWidth=1.6;g.beginPath();g.ellipse(cx,cy,rx-1,ry-1.5,0,0,TAU);g.stroke();_E(g,cx,cy,2,3,rim)}
function fatPaint(g,o){const xl=o.xl,m=o.m,f=o.f||0,rg=xl||m=='ram';const bob=(m=='move'||m=='idle'||m=='ram')&&f?1:0,sp=(m=='move'||m=='ram'?f*.5:f*.25);
 const shirt=xl?'#7a2cff':'#f8387f',belly=xl?'#9a5cff':'#ff5a96';
 const fl=m=='ram'?(f?24:20):m=='move'?(f?14:11):m=='atk'||m=='soda'?8:m=='stun'?0:(f?5:4);
 // flag pole (XL: siren)
 _LN(g,[84,40,88,8],'#c9ccd6',1.5);if(xl){_E(g,88,8,5,4,f?'#ff0040':'#ff8a00');g.fillStyle='#fff';g.fillRect(86,6,2,2)}else{g.fillStyle='#ff8a00';g.beginPath();g.moveTo(88,7);g.lineTo(74,12+f);g.lineTo(88,17);g.fill()}
 _wheel(g,16,74,10,18,sp*TAU,'#e3b303');_wheel(g,80,74,10,18,-sp*TAU,'#e3b303');
 for(const bx of[4,80]){_RR(g,bx,30,12,20,4,'#c9ccd6');g.fillStyle='#e3b303';g.fillRect(bx,34,12,2);g.fillRect(bx,43,12,2);_RR(g,bx+2,49,8,4,1,'#3a3d46');g.fillStyle='#ffffff66';g.fillRect(bx+2,31,2,16)}
 if(fl){_flame(g,10,53,fl,5);_flame(g,86,53,fl,5)}else{_E(g,10,58,5,6,'#777');_E(g,86,54,6,7,'#888')}
 _RR(g,22,58,52,8,3,'#c9ccd6');_RR(g,24,66,48,10,3,shirt);g.fillStyle='#ffffff44';g.fillRect(26,67,44,2);
 _RR(g,30,76,36,5,2,'#9aa0ad');_LN(g,[34,81,30,92],'#9aa0ad',2);_LN(g,[62,81,66,92],'#9aa0ad',2);
 _E(g,30,92,4,3,'#151517');_E(g,66,92,4,3,'#151517');_E(g,30,92,1.5,1.5,'#e3b303');_E(g,66,92,1.5,1.5,'#e3b303');
 _RR(g,37,80,22,7,1,'#e3b303'); // plate (text drawn later)
 const by=bob;_E(g,48,58+by,25,20,shirt);_E(g,48,62+by,18,13,belly);g.fillStyle='#ffffff55';g.fillRect(33,48+by,6,2);
 _RR(g,18,52,10,5,2,'#c9ccd6');_RR(g,68,52,10,5,2,'#c9ccd6');_LN(g,[73,52,73,45],'#222',2);_E(g,73,44,2.5,2.5,'#ff0040');
 // left arm: soda cup (raised + spraying in soda mode), pizza slice up in throw mode
 if(m=='soda'){_LN(g,[30,50+by,20,30],'#f2c8a8',6);_RR(g,13,18,11,14,2,'#c81020');g.fillStyle='#fff';g.fillRect(15,22,7,3);_LN(g,[20,18,24,8],'#fff',1.5);
  g.fillStyle='#f8387f';for(let k=0;k<5;k++){_E(g,24+k*3,6-k*1.5+(k%2),2,2,k%2?'#ff8ac0':'#f8387f')}}
 else{_RR(g,17,40,10,13,2,'#c81020');g.fillStyle='#fff';g.fillRect(19,44,6,3);_LN(g,[24,40,26,32],'#fff',1.5);
  if(m=='atk'){_LN(g,[30,50+by,22,30],'#f2c8a8',6);g.fillStyle='#ffd400';g.beginPath();g.moveTo(14,20);g.lineTo(30,18);g.lineTo(22,34);g.fill();g.fillStyle='#c8862a';g.fillRect(14,18,16,3);g.fillStyle='#ff2045';g.fillRect(19,23,3,3);g.fillRect(24,22,2,2)}
  else _LN(g,[28,50+by,24,46],'#f2c8a8',6)}
 _LN(g,[68,50+by,73,47],'#f2c8a8',6);
 if(m!='atk'&&m!='soda'){_RR(g,36,64+by,24,5,1,'#d8ab59');g.fillStyle='#8a5a20';g.fillRect(38,65+by,20,1)}
 const hy=24+by+(m=='stun'?2:0);_E(g,48,hy+4,17,15,'#f2c8a8');_E(g,48,hy+12,15,9,'#f2c8a8');_E(g,33,hy+6,3,4,'#e8b896');_E(g,63,hy+6,3,4,'#e8b896');
 // FAT cap
 const cy=hy-6;_E(g,48,cy,16,9.6,'#13204a');g.fillStyle='#13204a';g.fillRect(32,cy-1,32,4);_RR(g,30,cy+1,44,5,2,'#0a1430');g.fillStyle='#ffffff33';g.fillRect(38,cy-7,8,2);
 // eyes: gold shades / X eyes when stunned
 if(m=='stun'){for(const x of[41,55]){_LN(g,[x-3,hy+1,x+3,hy+5],'#111',1.6);_LN(g,[x+3,hy+1,x-3,hy+5],'#111',1.6)}}
 else{g.fillStyle='#111';g.fillRect(33,hy,30,2);_RR(g,33,hy,14,9,3,'#d8ab59');_RR(g,49,hy,14,9,3,'#d8ab59');g.fillStyle='#ffffffaa';g.fillRect(36,hy+2,5,2);g.fillRect(52,hy+2,5,2);g.fillStyle='#00000044';g.fillRect(33,hy+6,30,3)}
 if(rg&&m!='stun'){_LN(g,[35,hy-3,45,hy+1],'#111',2.2);_LN(g,[61,hy-3,51,hy+1],'#111',2.2)}
 _E(g,48,hy+17,6,4,'#6b4a32');
 if(m=='atk'||m=='ram'||m=='soda'){_E(g,48,hy+12,6,4,'#111');g.fillStyle='#fff';g.fillRect(44,hy+9,8,2)}else if(m=='stun'){_E(g,48,hy+12,3,3,'#111')}else{g.fillStyle='#111';g.fillRect(43,hy+12,10,2)}
 return{hy,cy,by}}
function fatFrameHD(name,o){const S=4/3;let meta;const c=mkc(128,128),g=c.getContext('2d');g.save();g.scale(S,S);meta=fatPaint(g,o);g.restore();
 const id=g.getImageData(0,0,128,128),u=new Uint32Array(id.data.buffer),P=new PB(128,128);for(let i=0;i<u.length;i++)P.d[i]=(u[i]>>>24)<110?0:(u[i]|0xff000000)>>>0;
 autoShade(P,v=>v===u32('#fff7a0')||v===u32('#ffd400')&&false);
 const T=(s,x,y,col)=>P.text(s,Math.round(x-text5w(s)/2),Math.round(y),col);
 T('FAT',48*S,(meta.cy-7)*S,'#ffffff');T(o.xl?'XL':'BIG',48*S,(56+meta.by)*S,o.xl?'#e8ffff':'#fff2f6');T(o.xl?'FAT 2':'FAT 1',48*S,81.5*S,'#111111');
 if(!o.xl){P.text('BIG',Math.round(77*S),Math.round(10.5*S+(o.f||0)),'#111111')}
 if(o.m=='stun'){for(let k=0;k<3;k++){const x=Math.round((30+k*18)*S),y=Math.round((meta.hy-22+(k%2)*4)*S);for(let i=-3;i<=3;i++){P.set(x+i,y,'#ffd400');P.set(x,y+i,'#ffd400')}}}
 P.outline(INK);if(o.xl&&o.f)P.tear(40+(o.m=='ram'?10:0),3,3);return P.reg(name)}
function buildBossArt(){for(const v of[0,1]){const xl=!!v,b='fat'+v+'_';
 fatFrameHD(b+'i0',{xl,m:'idle',f:0});fatFrameHD(b+'i1',{xl,m:'idle',f:1});fatFrameHD(b+'m0',{xl,m:'move',f:0});fatFrameHD(b+'m1',{xl,m:'move',f:1});
 fatFrameHD(b+'a',{xl,m:'atk'});fatFrameHD(b+'d',{xl,m:'soda',f:v});fatFrameHD(b+'s',{xl,m:'stun'});fatFrameHD(b+'r0',{xl,m:'ram',f:0});fatFrameHD(b+'r1',{xl,m:'ram',f:1})}}
buildBossArt();
function bossFrame(e){const t=e.anim;switch(e.st){case'stun':return's';case'ram':return t%4<2?'r1':'r0';case'aim':return t%6<3?'r1':'r0';case'throw':return 'a';case'soda':return 'd';
 case'idle':return t%16<8?'m0':'m1';default:return t%30<15?'i0':'i1'}}

// ---- procedural HD room art: themes, flagstone floors with variation, brick walls with depth, props, doors ----
const THEMES={
 1:{name:'THE SKULL WALL',sub:'FLOOR 1',floor:['#2a2116','#30261a','#251c12'],mortar:'#110c07',speck:'#3a2c12',wall:'#0d0b09',brick:'#3a2a14',brick2:'#2e2210',brickHi:'#5a4320',cap:'#17110a',
  skull:'#d8c690',accent:'#ffd400',deco:'#ffd400',moss:['#2c3612','#3c4a18','#556a22'],glitch:null,dark:'rgba(8,4,2,.5)',candle:'#ffb040',urn:'#8a5a2b'},
 2:{name:'GLITCH GALLERY #ITIA',sub:'FLOOR 2',floor:['#1b1030','#21143a','#170c28'],mortar:'#08050f',speck:'#2b1a48',wall:'#08060e',brick:'#30124a',brick2:'#260e3c',brickHi:'#5a1f8a',cap:'#0e0818',
  skull:'#9ff6ff',accent:'#ff2bd6',deco:'#00f0ff',moss:['#1a2a4a','#20406a','#2a6a8a'],glitch:['#ff2bd6','#00f0ff'],dark:'rgba(6,2,16,.52)',candle:'#ff6ae0',urn:'#0b9191'},
 3:{name:'BLANKEY FORT',sub:'FLOOR 3',floor:['#3a2c12','#43331a','#33260f'],mortar:'#140d04',speck:'#5a4418',wall:'#0e0a04',brick:'#5a4418',brick2:'#4a3812',brickHi:'#a08a30',cap:'#1a1206',
  skull:'#ffe9a0',accent:'#ffd400',deco:'#f8387f',moss:['#6a6278','#857d94','#a8a2b8'],glitch:null,dark:'rgba(10,6,2,.5)',candle:'#ffd070',urn:'#c8862a',quilt:1},
 4:{name:'THE TOASTER CORE',sub:'FLOOR 4',floor:['#2e1a12','#361f14','#27150e'],mortar:'#0e0502',speck:'#6a2e10',wall:'#070302',brick:'#4a2414',brick2:'#3c1c10',brickHi:'#c0581e',cap:'#160803',
  skull:'#ffb070',accent:'#ff8a00',deco:'#ff3a00',moss:['#5a3a10','#7a5a20','#a07a30'],glitch:['#ff8a00','#ff2045'],dark:'rgba(16,4,0,.5)',candle:'#ff6a20',urn:'#5c6570',grate:1},
 5:{name:'THE MAINFRAME',sub:'??? FLOOR',floor:['#0c1a14','#10201a','#0a1410'],mortar:'#030805',speck:'#143a22',wall:'#020604',brick:'#123a22',brick2:'#0e2e1a',brickHi:'#2a8a4a',cap:'#06120a',
  skull:'#a8ffc0',accent:'#48e070',deco:'#00f0ff',moss:['#0e3a1e','#145a2a','#1f8a45'],glitch:['#48e070','#00f0ff'],dark:'rgba(0,8,4,.55)',candle:'#48e070',urn:'#3a4f9a'},
 hub:{name:'THE CRYPT',sub:'TOWN',floor:['#16221f','#1a2a26','#121c1a'],mortar:'#070d0c',speck:'#1d3532',wall:'#070b0b',brick:'#123432',brick2:'#0e2a28',brickHi:'#1f6a66',cap:'#081312',
  skull:'#f6d36b',accent:'#ffd400',deco:'#0b9191',moss:['#16382c','#1d4a3a','#2a6a4a'],glitch:null,dark:'rgba(2,8,8,.42)',candle:'#ffc860',urn:'#8a5a2b'},
};
// draw a shaded skull (native px) into a PB
function pbSkull(P,x,y,col,s=1){P.ell(x+5*s,y+4*s,5*s,4.4*s,col);P.box(x+2*s,y+6*s,6*s,3*s,col,1);P.ell(x+3*s,y+4.5*s,1.3*s,1.5*s,[INK,INK,INK,INK],{flat:1});P.ell(x+7*s,y+4.5*s,1.3*s,1.5*s,[INK,INK,INK,INK],{flat:1});
 P.set(x+5*s,y+6.5*s,INK);for(let i=0;i<3;i++)P.set(x+3*s+i*2*s,y+8*s,INK)}
function paintFlagstonesHD(P,x0,y0,w,h,T,R,unit){
 const U=unit==null?HD/ART:unit;
 const floors=T.floor||['#2a2116','#30261a','#251c12'],mor=T.mortar||'#110c07';
 P.rect(x0,y0,w,h,mor);
 for(let i=0,n=(w*h)/16|0;i<n;i++){const x=x0+R.int(w),y=y0+R.int(h);P.set(x,y,mix(mor,R.chance(.5)?'#ffffff':'#000000',.14))}
 let y=y0;while(y<y0+h){const rh=(13+R.int(6))*U,y1=Math.min(y0+h,y+rh);let x=x0-R.int(22*U);
  while(x<x0+w){const ww=(16+R.int(30))*U,xa=Math.max(x0,x),xb=Math.min(x0+w,x+ww);
   if(xb-xa>3){let c=floors[R.int(floors.length)];if(R.chance(.16))c=mix(c,'#000000',.2);else if(R.chance(.12))c=mix(c,'#ffffff',.08);else if(R.chance(.05))c=mix(c,T.accent||'#ffd400',.1);
    const xi=xa+1,yi=y+1,wi=xb-xa-2,hi=y1-y-2;if(wi>1&&hi>1){const V=ramp(c);
     for(let j=0;j<hi;j++){const t=j/Math.max(1,hi-1);P.rect(xi,yi+j,wi,1,t<.14?V[3]:t>.84?V[1]:V[2])}
     P.rect(xi,yi,wi,1,mix(c,'#ffffff',.18));P.rect(xi,yi,1,hi,mix(c,'#ffffff',.1));
     P.rect(xi,yi+hi-1,wi,1,mix(c,'#000000',.3));P.rect(xi+wi-1,yi,1,hi,mix(c,'#000000',.22));
     if(wi>5&&hi>4)P.rect(xi+1,yi+1,Math.min(4,wi-2),1,mix(c,'#ffffff',.1));
     if(R.chance(.22)){const cx=xi+2+R.int(Math.max(1,wi-6)),cy=yi+2+R.int(Math.max(1,hi-5));P.rect(cx,cy,2+R.int(4),1+R.int(2),mix(c,'#000000',.38))}
     if(R.chance(.08)&&wi>8&&hi>8){P.rect(xi+2,yi+2,5,4,mix(c,'#000000',.28));P.rect(xi+2,yi+2,5,1,mix(c,'#ffffff',.1))}
     if(R.chance(.06)){P.set(xi+2+R.int(Math.max(1,wi-3)),yi+2,T.speck||mix(c,'#fff',.15))}}}
   x+=ww}y+=rh}
 for(let i=0,n=(w*h)/26|0;i<n;i++){const x=x0+R.int(w),y=y0+R.int(h);if(P.get(x,y)!==u32(mor))P.set(x,y,mix(floors[R.int(floors.length)],R.chance(.5)?'#000000':'#ffffff',.16))}
 const deco=(n,fn)=>{for(let i=0;i<n;i++)fn(x0+2+R.int(Math.max(1,w-12)),y0+2+R.int(Math.max(1,h-12)))};
 deco(8+R.int(8),(x,y)=>{let cx=x,cy=y,L=(8+R.int(12))*U;for(let i=0;i<L;i++){P.set(cx,cy,mor);P.set(cx+U,cy,mix(floors[0],'#ffffff',.1));cx+=R.int(3)-1;cy+=R.chance(.7)?U:0}});
 deco(7,(x,y)=>{P.set(x,y,mix(floors[0],'#000',.45));P.set(x+1,y,mix(floors[0],'#fff',.18));if(R.chance(.5))P.set(x,y+1,mix(floors[0],'#000',.25))});
 deco(5,(x,y)=>{for(let i=0;i<14;i++){const a=R()*TAU,d=R()*5;P.set(x+Math.cos(a)*d*1.6,y+Math.sin(a)*d,mix(floors[0],'#000',.28))}});
}
function floorTrimHD(P,N,W,H,T,unit){
 const U=unit==null?HD/ART:unit;
 const lip=mix(T.brickHi||'#5a4320','#fff',.12),sh=mix(T.mortar||'#110c07','#000',.45),sill=mix(T.brick||'#3a2a14','#000',.15);
 P.rect(N,N,W-2*N,3*U,sh);P.rect(N,N,W-2*N,U,lip);P.rect(N,N+U,W-2*N,U,sill);
 P.rect(N,N,2*U,H-2*N,sh);P.rect(N,N,U,H-2*N,mix(T.brickHi||lip,'#000',.25));
 P.rect(W-N-2*U,N,2*U,H-2*N,sh);P.rect(W-N-U,N,U,H-2*N,mix(T.brick||sill,'#000',.15));
 P.rect(N,H-N-3*U,W-2*N,3*U,sh);P.rect(N,H-N-U,W-2*N,U,mix(T.mortar||'#110c07','#000',.55));
}
function bakeRoom(room,theme){const T=THEMES[theme],HS=ART,W=RPW*HS,H=RPH*HS,P=new PB(W,H),R=RNG(room.seed||1),N=TILE*HS;
 room.lights=[];room.tvs=[];room.candles=[];
 const fl=T.floor.map(u32),mor=u32(T.mortar);
 // ---- floor: varied flagstones with bevels, wear, chips, grout grain, cracks, bones, moss / glitch pixels
 paintFlagstonesHD(P,N,N,W-2*N,H-2*N,T,R,1);
 const deco=(n,fn)=>{for(let i=0;i<n;i++)fn(N+2+R.int(W-2*N-12),N+2+R.int(H-2*N-12))};
 deco(10+R.int(8),(x,y)=>{let cx=x,cy=y;const L=6+R.int(10);for(let i=0;i<L;i++){P.set(cx,cy,T.mortar);P.set(cx+1,cy,mix(T.floor[0],'#ffffff',.08));cx+=R.int(3)-1;cy+=R.chance(.6)?1:0}}); // cracks
 deco(2+R.int(3),(x,y)=>{if(R.chance(.65)){P.rect(x+2,y+1,6,2,'#cfc6b0');P.rect(x,y,2,2,'#e4dcc8');P.rect(x,y+2,2,2,'#e4dcc8');P.rect(x+8,y,2,2,'#e4dcc8');P.rect(x+8,y+2,2,2,'#e4dcc8');P.rect(x+2,y+3,6,1,'#8f8670')}
  else pbSkull(P,x,y,mix(T.skull,T.floor[0],.55))}); // bones / tiny skulls
 const mossAt=(x,y,n)=>{for(let i=0;i<n;i++){const a=R()*TAU,d=R()*6;P.set(x+Math.cos(a)*d*1.4,y+Math.sin(a)*d,T.moss[R.int(3)])}};
 for(let i=0;i<8+R.int(6);i++){const side=R.int(4);const x=side==0?N+2+R.int(8):side==1?W-N-10+R.int(8):N+R.int(W-2*N),y=side==2?N+2+R.int(6):side==3?H-N-8+R.int(6):N+R.int(H-2*N);mossAt(x,y,18+R.int(20))}
 if(T.glitch)deco(26,(x,y)=>{const c=T.glitch[R.int(2)],l=1+R.int(7);for(let i=0;i<l;i++)P.set(x+i,y,R.chance(.7)?c:'#ffffff')}); // dead pixels
 if(T.glitch)for(let i=0;i<5;i++){let x=N+R.int(W-2*N),y=N+R.int(H-2*N);const c=mix('#3a1f66',T.glitch[i&1],.25);for(let k=0;k<30;k++){P.set(x,y,c);if(R.chance(.2))R.chance(.5)?x++:y++;else if(k%2)x++;else y++}} // circuits
 if(theme==1)deco(6,(x,y)=>{P.set(x,y,'#ffd400');P.set(x+1,y,'#c8862a')}); // stray gold flecks
 if(T.quilt){for(let y=N+8;y<H-N;y+=32)for(let x=N;x<W-N;x+=3)if((x>>1)%2)P.set(x,y,mix(T.floor[0],'#ffd400',.25));for(let x=N+8;x<W-N;x+=40)for(let y=N;y<H-N;y+=3)if((y>>1)%2)P.set(x,y,mix(T.floor[0],'#ffd400',.25));
  deco(5,(x,y)=>{P.ell(x+4,y+4,3.5,3.5,R.pick(['#f8387f','#00a8c0','#ffd400']));P.line(x+7,y+6,x+12,y+9,'#d8d0c0')})} // quilt stitching + yarn balls
 if(T.grate){deco(4,(x,y)=>{P.rect(x,y,22,12,'#0a0808');for(let i=1;i<22;i+=3)P.rect(x+i,y+1,1,10,'#3a3434');P.rect(x,y,22,1,'#4a4444')});
  deco(3,(x,y)=>{for(let i=0;i<18;i++)P.set(x+i,y+((i>>1)%2),i%3?'#ff6a00':'#ffb040')});deco(8,(x,y)=>{P.set(x,y,'#e0a050');P.set(x+1,y+1,'#c8862a')})} // vent grates, heating coils, crumbs
 // ambient occlusion along the walls
 for(let y=N;y<H-N;y++)for(let x=N;x<W-N;x++){const d=Math.min(y-N,x-N,W-N-1-x,H-N-1-y)+(y-N<12?-(y-N<12?3:0):0);if(d>10)continue;const i=y*W+x,v=P.d[i];
  const k=d<2?.55:d<5?.38:d<8?.2:.1,th=BAYER[(y&3)*4+(x&3)]+.5;if(d>=8&&th>.5)continue;const r=v&255,g=v>>8&255,b=v>>16&255;P.d[i]=((255<<24)|((b*(1-k))<<16)|((g*(1-k))<<8)|(r*(1-k)))>>>0}
 // ---- walls: north = lit brick face with a top cap; sides/bottom = darker wall tops with an inner lip
 const brickRow=(x0,x1,y,h,off,c1,c2,hi,dim)=>{let x=x0-off;while(x<x1){const bw=12+R.int(8),a=Math.max(x0,x),b=Math.min(x1,x+bw-1);x+=bw;if(b<=a)continue;
  const c=mix(R.chance(.5)?c1:c2,'#000000',dim+(R.chance(.18)?.1:0));P.rect(a,y,b-a,h-1,c);
  P.rect(a,y,b-a,1,mix(c,hi,.58));P.rect(a,y+h-2,b-a,1,mix(c,'#000000',.4));P.rect(a,y,1,h-1,mix(T.mortar,c,.35));
  if(h>3)P.rect(a+1,y+1,Math.max(1,Math.min(3,b-a-2)),1,mix(c,hi,.25));
  if(R.chance(.3))P.set(a+2+R.int(Math.max(1,b-a-4)),y+2+R.int(Math.max(1,h-4)),mix(c,'#000000',.45));
  if(R.chance(.1)&&b-a>4)P.rect(a+1+R.int(b-a-3),y,2,1,mix(c,'#000',.5));
  if(R.chance(.12))P.set(a+2+R.int(Math.max(1,b-a-3)),y+1,mix(c,'#fff',.14))}};
 P.rect(0,0,W,N,T.mortar);P.rect(0,H-N,W,N,T.mortar);P.rect(0,0,N,H,T.mortar);P.rect(W-N,0,N,H,T.mortar);
 P.rect(0,0,W,7,T.cap);P.rect(0,7,W,1,mix(T.brickHi,'#000',.3));
 for(let r=0;r<3;r++)brickRow(N-8,W-N+8,8+r*8,8,(r%2)*8,T.brick,T.brick2,T.brickHi,0);
 P.rect(N-8,N-2,W-2*N+16,2,mix(T.accent,'#000',.45));P.rect(N-8,N-2,W-2*N+16,1,mix(T.accent,'#000',.15));
 for(let y=N;y<H-N+8;y+=8){brickRow(0,N-4,y,8,((y/8)%2)*8,T.brick,T.brick2,T.brickHi,.35);brickRow(W-N+4,W,y,8,((y/8)%2)*8,T.brick,T.brick2,T.brickHi,.35)}
 for(let r=0;r<3;r++)brickRow(N-4,W-N+4,H-N+4+r*8,8,(r%2)*8,T.brick,T.brick2,T.brickHi,.45);
 P.rect(N-4,N,3,H-2*N,mix(T.brickHi,'#000',.25));P.rect(W-N+1,N,3,H-2*N,mix(T.brick,'#000',.15));P.rect(N-4,H-N,W-2*N+8,4,mix(T.brickHi,'#000',.2));P.rect(N-4,H-N,W-2*N+8,1,mix(T.brickHi,'#fff',.1));
 floorTrimHD(P,N,W,H,T,1);
 // soot near candles, wall cracks, water stains
 for(let i=0;i<6;i++){const x=N+8+R.int(W-2*N-16),y=8+R.int(18);let cx=x,cy=y;for(let k=0;k<10;k++){P.set(cx,cy,mix(T.brick,'#000',.45));cx+=R.int(3)-1;cy+=1}}
 for(let i=0;i<4;i++){const x=R.chance(.5)?2+R.int(N-6):W-N+2+R.int(N-6),y=N+8+R.int(H-2*N-20);for(let k=0;k<16;k++)P.set(x+R.int(3)-1,y+k,mix(T.brick,'#1a1008',.35))}
 // corner pillars
 for(const[x,y]of[[0,0],[W-N,0],[0,H-N],[W-N,H-N]]){P.box(x+2,y+2,N-4,N-4,T.brick,3);P.rect(x+4,y+4,N-8,3,T.accent);P.rect(x+4,y+5,N-8,1,mix(T.accent,'#000',.4));pbSkull(P,x+11,y+13,T.skull)}
 // north-wall niches: skulls + candles (light sources); side-wall sconces
 const doorX=RPW/2*HS;for(const lx of[40,88,152,200]){const x=lx*HS-8;if(Math.abs(x+8-doorX)<44)continue;P.rect(x,9,16,19,'#050304');P.ell(x+8,10,8,5,[ '#050304','#050304','#050304','#050304'],{flat:1});
  P.rect(x-1,27,18,2,mix(T.brickHi,'#000',.1));pbSkull(P,x+3,15,T.skull);room.candles.push({x:lx+3,y:7,big:0});room.lights.push({x:lx+3,y:10,r:30,col:T.candle})}
 for(const lx of[56,184])if(Math.abs(lx*HS-doorX)>44)pbSkull(P,lx*HS-5,11,mix(T.skull,'#000',.25));
 for(const ly of[36,108]){for(const sx of[1,RW-1]){const x=sx==1?N-12:W-N+4;P.box(x,ly*HS-4,8,10,'#5c6570',1);room.candles.push({x:(x+4)/HS,y:ly-4,big:1});room.lights.push({x:(x+4)/HS,y:ly-2,r:34,col:T.candle})}}
 // ---- obstacles (snapshot the bare floor under each decor tile so a shatter can restore a walkable floor)
 room.floors=new Array(91);
 if(room.grid&&theme!='hub'){const tmp=P.canvas();for(let y=0;y<7;y++)for(let x=0;x<13;x++){const v=room.grid[y*13+x];if(v==1||v==2){const c=document.createElement('canvas');c.width=TILE*HS;c.height=TILE*HS;const cg=c.getContext('2d');cg.imageSmoothingEnabled=false;cg.drawImage(tmp,(x+1)*TILE*HS,(y+1)*TILE*HS,TILE*HS,TILE*HS,0,0,TILE*HS,TILE*HS);room.floors[y*13+x]=c}}}
 if(room.grid)for(let y=0;y<7;y++)for(let x=0;x<13;x++){const v=room.grid[y*13+x];if(v)drawPropHD(P,room,v,(x+1)*TILE,(y+1)*TILE,theme,R)}
 let c=P.canvas(),g=c.getContext('2d');g.imageSmoothingEnabled=false;g.scale(HS,HS);
 if(room.kind=='start'&&theme!='hub'){const hint=IS_TOUCH?['LEFT STICK MOVE','RIGHT STICK AIM + FIRE']:['WASD MOVE','ARROWS / MOUSE SHOOT'];g.globalAlpha=.55;
  text5s(g,hint[0],(RPW-text5w(hint[0]))/2,RPH/2-14,T.accent);text5s(g,hint[1],(RPW-text5w(hint[1]))/2,RPH/2+18,T.accent);g.globalAlpha=1}
 if(room.kind=='shop'){text5s(g,'TOASTY MART',(RPW-text5w('TOASTY MART'))/2,22,'#ffd400')}
 if(room.kind=='secret'){g.globalAlpha=.7;text5s(g,'EVERYONE HAS SECRETS',(RPW-text5w('EVERYONE HAS SECRETS'))/2,22,'#ff2bd6');g.globalAlpha=1}
 if(HD>HS){c=scaleCanvas(c,HS,HD);if(room.floors)for(let i=0;i<room.floors.length;i++)if(room.floors[i])room.floors[i]=scaleCanvas(room.floors[i],HS,HD)}
 return c}
// props: 1 = skull pile / crypt urns, 2 = tombstone / broken TV (static), 3 = golden Mr. Toasty statue (hub)
function drawPropHD(P,room,v,lx,ly,theme,R){const HS=ART,T=THEMES[theme],x=lx*HS,y=ly*HS,h=hash(room.seed+':'+lx+','+ly)%100;
 const shadowE=(w)=>{for(let j=0;j<5;j++)for(let i=-w;i<=w;i++){if(i*i/(w*w)+(j-2)*(j-2)/6>1)continue;const k=x+16+i,l=y+27+j,q=P.get(k,l);const r=q&255,g=q>>8&255,b=q>>16&255;P.d[l*P.w+k]=((255<<24)|((b*.45)<<16)|((g*.45)<<8)|(r*.45))>>>0}};
 if(v==1&&theme==3&&h<70){shadowE(14);for(const[px,py,c]of[[3,14,'#f8387f'],[15,15,'#00a8c0'],[8,5,'#ffd400']]){P.box(x+px,y+py,15,11,c,4);P.rect(x+px+2,y+py+5,11,1,mix(c,'#000',.3))}P.rect(x+5,y+29,22,1,mix(T.accent,'#000',.3));return}
 if(v==2&&theme==4&&h<60){shadowE(14);P.box(x+3,y+6,26,22,'#9aa4b0',5);P.rect(x+6,y+4,7,4,'#1a1a22');P.rect(x+18,y+4,7,4,'#1a1a22');P.rect(x+7,y+1,5,4,'#e0a050');P.rect(x+19,y+2,5,3,'#e0a050');
  for(let i=0;i<5;i++)P.rect(x+7+i*4,y+20,2,5,i%2?'#ff6a00':'#ffb040');room.lights.push({x:lx+8,y:ly+12,r:22,col:'#ff6a00'});return}
 if(v==1&&(h<62||theme=='hub')){shadowE(14);const bone=theme==2?'#c9b8ff':'#ddd4bc';pbSkull(P,x+2,y+15,mix(bone,'#000',.12),1.2);pbSkull(P,x+17,y+15,mix(bone,'#000',.08),1.2);pbSkull(P,x+9,y+5,bone,1.25);
  P.set(x+5,y+14,'#ffffff');if(h%4==0){P.rect(x+14,y+0,3,6,'#efe6cc');P.rect(x+14,y+0,1,6,'#ffffff');room.candles.push({x:lx+7.75,y:ly-1,big:0});room.lights.push({x:lx+8,y:ly+1,r:26,col:T.candle})}
  P.rect(x+5,y+29,22,1,mix(T.accent,'#000',.3))}
 else if(v==1){shadowE(14);for(const[ux,s]of[[9,1],[22,.8]]){const cx=x+ux,c=T.urn;P.ell(cx,y+19,8*s,9*s,c);P.box(cx-4*s,y+8,8*s,4,mix(c,'#000',.2),1);P.rect(cx-5*s,y+7,10*s,2,mix(c,'#fff',.25));
   P.rect(cx-7*s,y+18,14*s,2,T.accent);P.ell(cx-8*s,y+15,1.6,3,mix(c,'#000',.25));P.ell(cx+8*s,y+15,1.6,3,mix(c,'#000',.25));if(theme==2)P.set(cx-2,y+22,'#00f0ff')}}
 else if(v==2&&(h<(theme==2?40:66)||theme=='hub')){shadowE(13);const st=theme==2?'#5a5a7a':'#6a7078';P.box(x+5,y+3,22,25,st,7);P.box(x+3,y+25,26,5,mix(st,'#000',.25),1);
  P.rect(x+15,y+8,2,12,mix(st,'#000',.45));P.rect(x+11,y+11,10,2,mix(st,'#000',.45));P.line(x+21,y+6,x+24,y+14,mix(st,'#000',.5));P.line(x+24,y+14,x+22,y+19,mix(st,'#000',.5));
  for(let i=0;i<10;i++)P.set(x+4+R.int(24),y+26+R.int(4),T.moss[R.int(3)]);P.rect(x+3,y+29,26,1,mix(T.accent,'#000',.35))}
 else if(v==2){shadowE(14);const cab=theme==2?'#3a3050':'#5a4630';P.box(x+2,y+6,28,22,cab,3);P.rect(x+5,y+9,19,14,'#0b0a0f');P.rect(x+26,y+11,2,2,'#c9ccd6');P.rect(x+26,y+16,2,2,'#c9ccd6');
  P.line(x+12,y+6,x+7,y,'#a9b3bd');P.line(x+18,y+6,x+24,y+1,'#a9b3bd');P.box(x+6,y+27,20,3,mix(cab,'#000',.3),1);P.line(x+22,y+9,x+18,y+16,'#2a2a2a');
  room.tvs.push({x:lx+3,y:ly+5,w:8.5,h:6.5});room.lights.push({x:lx+8,y:ly+8,r:22,col:'#9fe8ff',tv:1})}
 else if(v==3){for(let j=0;j<6;j++)for(let i=-18;i<=18;i++){if(i*i/324+(j-3)*(j-3)/9>1)continue;const k=x+16+i,l=y+27+j;P.set(k,l,'#050806')}
  P.box(x+1,y+16,30,14,'#5c6570',2);P.rect(x+3,y+18,26,1,'#ffd400');P.text('TOASTY',x+16-17,y+22,'#ffd400');
  const g='#ffd400';P.box(x+8,y-2,16,18,g,3);P.ell(x+16,y-12,11,9.5,g);P.ell(x+16,y-17,11.5,5.5,mix(g,'#c8862a',.35),{clip:(a,b)=>b<=y-15});P.rect(x+5,y-16,22,2,mix(g,'#8a5a12',.5));
  for(const ex of[11.5,20.5]){P.ell(x+ex,y-11,2.6,2.8,mix(g,'#5a3a00',.7),{flat:1})}P.rect(x+11,y-5,10,2,mix(g,'#8a5a12',.4));for(let i=0;i<4;i++)P.set(x+12+i*3,y-4,mix(g,'#5a3a00',.6));
  P.ell(x+5,y+6,3,4,g);P.ell(x+27,y+6,3,4,g);room.lights.push({x:lx+8,y:ly-4,r:40,col:'#ffd400'})}}
// ---- doors: stone frame (cached per kind/theme), iron portcullis that slams shut / rises (GS.door.t: 0 closed .. 1 open), keystone by room kind
const DOOR_C={};
function doorCanvas(kind,theme){const key=kind+theme;if(DOOR_C[key])return DOOR_C[key];const T=THEMES[theme];const P=new PB(64,36);
 const col=kind=='boss'?'#ff2045':kind=='treasure'?'#ffd400':kind=='shop'?'#48e070':T.accent;const stone=kind=='boss'?'#4a2a30':mix(T.brickHi,'#6a6a6a',.35);
 // passage (dark, slight depth gradient)
 for(let y=0;y<32;y++)P.rect(16,y,32,1,mix('#000000',mix(T.floor[0],'#000',.3),y/34));
 P.box(4,0,12,34,stone,2);P.box(48,0,12,34,stone,2);P.box(2,0,60,7,mix(stone,'#fff',.08),2);
 P.rect(16,0,1,32,mix('#000','#fff',.06));P.rect(47,0,1,32,mix('#000','#fff',.04));
 for(let y=2;y<32;y+=3){P.set(7,y,mix(stone,'#000',.25));P.set(54,y,mix(stone,'#000',.25));P.set(10,y+1,mix(stone,'#fff',.08));P.set(51,y+1,mix(stone,'#fff',.08))}
 P.rect(6,8,2,24,col);P.rect(56,8,2,24,col);P.rect(4,5,56,2,col);P.rect(4,6,56,1,mix(col,'#000',.4));
 for(const yy of[12,20,28]){P.rect(9,yy,6,1,mix(stone,'#000',.35));P.rect(49,yy,6,1,mix(stone,'#000',.35));
  P.ell(8,yy,1.2,1.2,mix(stone,'#fff',.25));P.ell(55,yy,1.2,1.2,mix(stone,'#fff',.2));P.set(8,yy,mix(col,'#000',.3));P.set(55,yy,mix(col,'#000',.3))}
 if(kind=='boss'){P.tri(2,4,8,4,-1,-6,'#e0d8c0');P.tri(62,4,56,4,65,-6,'#e0d8c0');P.rect(2,32,60,3,'#5a0f1a')}
 P.outline(INK);let dc=P.canvas();if(HD>ART)dc=scaleCanvas(dc,ART,HD);return DOOR_C[key]=dc}
function drawDoor(ctx,d,open,kind,theme,cracked,R){
 const horiz=d=='n'||d=='s';let x,y,w,h;if(horiz){w=24;h=16;x=RPW/2-12;y=d=='n'?0:RPH-16}else{w=16;h=24;x=d=='w'?0:RPW-16;y=RPH/2-12}
 if(kind=='secret'&&!open){if(cracked){const cr=(R&&R.crack&&R.crack[d])||0;const q=(a,b,c,e)=>ctx.fillRect(x+(horiz?a:b),y+(horiz?b:a),horiz?c:e,horiz?e:c);
  const pul=.18+.12*Math.sin(GS.t*.08)+cr*.12;ctx.globalCompositeOperation='lighter';ctx.globalAlpha=pul;ctx.drawImage(glow('#ff2bd6'),x+(horiz?2:-6),y+(horiz?-6:2),horiz?20:28,horiz?28:20);ctx.globalCompositeOperation='source-over';
  ctx.globalAlpha=.95;ctx.fillStyle='#000';q(9,2,1,9);q(10,6,4,1);q(13.5,6,1,5);q(5,10,4,1);q(6,4,1,4);q(15,3,1,4);q(11,11,1,3);
  ctx.fillStyle='#ff2bd6';q(9.5,3,.5,7);q(10,6.5,3.5,.5);if(cr>0){ctx.fillStyle='#000';q(16,5,1,7);q(3,7,3,1);q(8,12,1,3);ctx.fillStyle='#ff2bd6';q(16.5,6,.5,5)}if(cr>1){ctx.fillStyle='#000';q(18,8,1,5);q(2,4,3,1);q(12,1,1,3);ctx.fillStyle='#00f0ff';q(12.5,1,.5,3)}
  ctx.fillStyle='#8a8494';for(const[a,b]of[[4,14.5],[7,15],[14,14.5],[17,15],[11,15.2]])q(a,b,1,.8);ctx.globalAlpha=1}return}
 const ang={n:0,e:Math.PI/2,s:Math.PI,w:-Math.PI/2}[d];const cxp=x+w/2,cyp=y+h/2;const op=open?(GS.door?GS.door.t:1):0;
 ctx.save();ctx.translate(cxp,cyp);ctx.rotate(ang);// local frame: door spans x -16..16, y -8..10 (outer edge at -8)
 ctx.drawImage(doorCanvas(kind,theme),-16,-8,32,18);
 // portcullis bars retract toward the outer edge
 const L=16*(1-op);if(L>.4){ctx.fillStyle='#2a2d36';for(let i=-7;i<=7;i+=3)ctx.fillRect(i-.5,-8,1.5,L);ctx.fillStyle='#8a90a0';for(let i=-7;i<=7;i+=3)ctx.fillRect(i-.5,-8,.5,L);
  ctx.fillStyle='#3a3e4a';ctx.fillRect(-8,-8+L*.45,16,1.5);ctx.fillStyle='#9aa0b0';ctx.fillRect(-8,-8+L*.45,16,.5);
  ctx.fillStyle=INK;for(let i=-7;i<=7;i+=3)ctx.fillRect(i-1,-8+L-1,2.5,1.5);
  if(op<.05){const col=kind=='boss'?'#ff2045':kind=='treasure'?'#ffd400':kind=='shop'?'#48e070':THEMES[theme].accent;ctx.fillStyle=INK;ctx.fillRect(-3,-1,6,5.5);ctx.fillStyle=col;ctx.fillRect(-2.5,-.5,5,4.5);
   ctx.fillStyle=INK;ctx.fillRect(-.5,1,1,2);ctx.strokeStyle=col;ctx.lineWidth=1;ctx.strokeRect(-1.5,-3,3,2.5)}}
 ctx.restore();
 // keystone icon (kept upright)
 const kx=horiz?cxp:(d=='w'?x+3:x+w-3),ky=horiz?(d=='n'?y+3:y+h-3):cyp;
 if(kind=='boss'){ctx.fillStyle=INK;ctx.fillRect(kx-4,ky-3.5,8,7);miniSkull(ctx,kx-3,ky-2.5,'#ff2045')}
 else if(kind=='treasure'){ctx.fillStyle=INK;ctx.fillRect(kx-3,ky-3,6,6);ctx.fillStyle='#ffd400';ctx.fillRect(kx-2.5,ky-2.5,5,5);ctx.fillStyle='#fff2a8';ctx.fillRect(kx-2,ky-2,2,1.5)}
 else if(kind=='shop'){ctx.fillStyle=INK;ctx.fillRect(kx-3.5,ky-3.5,7,7);text5(ctx,'$',kx-2.5,ky-2.5,'#48e070')}}
// small props: pedestal, trapdoor (glitch hole)
{const P=new PBX(32,24);P.box(3,4,26,18,'#5c6570',2);P.rect(3,4,26,3,'#a9b3bd');P.rect(5,8,22,1,'#ffd400');P.rect(5,18,22,1,'#3a4048');P.rect(9,11,14,4,'#3a4048');P.outline(INK);P.reg('pedestal')}
{const P=new PBX(48,40);P.ell(24,20,23,19,'#3a1050',{flat:1});P.ell(24,20,20,16,'#ff2bd6');P.ell(24,21,16,12.5,[INK,INK,'#12051c','#12051c'],{flat:1,tone:2});P.ell(24,23,11,8,'#000000',{flat:1});
 for(let i=0;i<14;i++){const a=i*TAU/14;P.set(24+Math.cos(a)*18,20+Math.sin(a)*14.5,i%2?'#00f0ff':'#ffd400')}P.outline(INK);P.reg('trapdoor')}

// ---- HD item icons (EPX-upscaled + auto-shaded from the 12x12 maps), NPCs (animated), FX sprites (glows, flames, TV static) ----
for(const k in ITEM_ART)hdify('i_'+k,ITEM_ART[k]);
// NPCs (32x40 native = 16x20 logical), 3 frames each
function npcArt(){
 // BRICK THE TOASTMASTER: chrome toaster head with bread slots, glowing eyes, leather apron, hammer (swing frames)
 for(let f=0;f<3;f++){const P=new PBX(36,40);const sw=[0,-5,3][f];
  P.box(11,26,4,10,'#3a2a1a',1);P.box(19,26,4,10,'#3a2a1a',1);P.rect(10,35,6,2,'#1a1410');P.rect(18,35,6,2,'#1a1410');
  P.box(7,18,20,12,'#8a5a2b',3);P.box(10,19,14,11,'#5a3a1c',2);P.rect(12,22,10,1,'#c8862a');
  P.box(3,3,28,15,'#b9c2cc',4);P.rect(5,4,24,2,'#eef4fa');P.rect(10,1,5,4,'#d8a04a');P.rect(19,1,5,4,'#d8a04a');P.rect(10,1,5,1,'#f0c878');P.rect(19,1,5,1,'#f0c878');
  P.rect(9,4,7,1,INK);P.rect(18,4,7,1,INK);P.rect(8,9,6,3,INK);P.rect(20,9,6,3,INK);P.rect(9,10,3,1,'#ffd400');P.rect(21,10,3,1,'#ffd400');
  P.rect(12,14,10,1,'#5c6570');P.rect(30,8,3,3,'#5c6570');
  P.ell(28,22+sw*.3,3,3.4,'#e8b48a');P.line(28,22+sw*.3,32,12+sw,'#6b4a20',2);P.box(29,7+sw,7,5,'#5c6570',1);P.rect(29,7+sw,7,1,'#c9ccd6');P.ell(6,22,3,3.4,'#e8b48a');
  P.outline(INK);P.reg('npc_smith_'+f)}
 // THE STONE PLACE WIZARD: purple robe + starry hat, white beard, staff orb pulse
 for(let f=0;f<3;f++){const P=new PBX(36,40);
  P.box(7,18,20,20,'#7a2cff',4);P.rect(9,36,16,2,'#3b1a70');for(const[x,y]of[[11,24],[20,30],[15,33]])P.set(x,y,'#ffd400');
  P.ell(17,14,7,6,'#f0d8c0');P.rect(13,12,2,2,INK);P.rect(19,12,2,2,INK);P.set(13,12,'#9be7ff');P.set(19,12,'#9be7ff');
  P.ell(17,21+(f==1?1:0),7,7,'#f4f1e8',{clip:(x,y)=>y>=16});P.rect(14,17,6,1,'#c8c2b8');
  P.tri(5,10,29,10,17-(f==2?2:0),-6,'#7a2cff');P.box(4,8,26,4,'#5a1ec0',1);P.set(13,3,'#ffd400');P.set(19,6,'#ffd400');P.set(16,0,'#ffffff');
  P.line(31,10,31,38,'#8a5a2b',2);const r=[3,3.6,4.2][f];P.ell(31,8,r,r,'#00f0ff');P.set(30,7,'#ffffff');P.ell(27,24,3,3.4,'#f0d8c0');
  P.outline(INK);P.reg('npc_wizard_'+f)}
 // THE OFFICE CAT: sitting cat, tail swish, blink
 for(let f=0;f<3;f++){const P=new PBX(36,40);
  const tx=[0,3,-2][f];P.line(24,34,30+tx,28,'#3a3644',3);P.line(30+tx,28,31+tx,20,'#3a3644',3);
  P.ell(16,30,9,8,'#3a3644');P.ell(16,32,5,5,'#55506a');P.ell(16,18,8,7,'#3a3644');P.tri(8,16,11,6,14,13,'#3a3644');P.tri(18,13,21,6,24,16,'#3a3644');P.set(11,10,'#f8387f');P.set(21,10,'#f8387f');
  if(f==2){P.rect(11,17,4,1,INK);P.rect(18,17,4,1,INK)}else{P.rect(11,16,4,3,'#ffd400');P.rect(18,16,4,3,'#ffd400');P.rect(13,16,1,3,INK);P.rect(20,16,1,3,INK)}
  P.set(16,20,'#f8387f');P.rect(15,21,3,1,INK);P.line(5,19,10,20,'#9a94a8');P.line(5,22,10,21,'#9a94a8');P.line(22,20,27,19,'#9a94a8');P.line(22,21,27,22,'#9a94a8');
  P.rect(10,37,4,2,'#55506a');P.rect(18,37,4,2,'#55506a');P.outline(INK);P.reg('npc_cat_'+f)}
 for(const n of['smith','wizard','cat'])SPR['npc_'+n]=SPR['npc_'+n+'_0']}
npcArt();
// radial glow sprites (soft; used with 'lighter' for coloured light + as light-hole stamps)
const GLOWS={};
function glow(col){if(GLOWS[col])return GLOWS[col];const c=mkc(64,64),g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);const[r,gg,b]=hex2rgb(col);
 gr.addColorStop(0,`rgba(${r},${gg},${b},1)`);gr.addColorStop(.35,`rgba(${r},${gg},${b},.45)`);gr.addColorStop(1,`rgba(${r},${gg},${b},0)`);g.fillStyle=gr;g.fillRect(0,0,64,64);return GLOWS[col]=c}
// candle flame frames (native 6x10)
for(let f=0;f<3;f++){const P=new PBX(6,10);const h=[7,8,6][f],sx=[0,1,-1][f];P.ell(3+sx*.5,9-h/2,2.2,h/2,['#ff6a00','#ff9a00','#ffd400','#fff7c0']);P.rect(3,8,1,2,'#2a1a10');P.reg('flame_'+f)}
// CRT static frames (native 18x14)
const STATIC=[];{const R=RNG(99);for(let f=0;f<4;f++){const P=new PBX(18,14);for(let y=0;y<14;y++)for(let x=0;x<18;x++){const v=R();P.set(x,y,v<.4?'#1a1a22':v<.7?'#6a7080':v<.92?'#c8d0dc':'#ffffff')}
 if(f==3){P.rect(0,5,18,4,'#0b0a0f');P.text('NO',2,6,'#00f0ff')}if(f==1)P.rect(0,R.int(10),18,2,'#ff2bd6');STATIC.push(P.canvas())}}
// muzzle star + hit spark (native)
{const P=new PBX(14,14);P.rect(6,0,2,14,'#fff7c0');P.rect(0,6,14,2,'#fff7c0');P.rect(5,5,4,4,'#ffffff');P.set(3,3,'#ffd400');P.set(10,10,'#ffd400');P.set(10,3,'#ffd400');P.set(3,10,'#ffd400');P.reg('muzzle')}
{const P=new PBX(10,10);P.rect(4,0,2,10,'#ffffff');P.rect(0,4,10,2,'#ffffff');P.reg('sparkle')}

// ---- audio: procedural SFX + glitch music (WebAudio only, no files) ----
const AU={ac:null,master:null,mus:null,sfx:null,crush:null,noiseBuf:null,song:null,step:0,next:0,timer:null,want:null,log:[]};
function auInit(){if(AU.ac)return AU.ac;try{const ac=new(window.AudioContext||window.webkitAudioContext)();AU.ac=ac;
 const comp=ac.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;comp.connect(ac.destination);
 AU.master=ac.createGain();AU.master.connect(comp);AU.mus=ac.createGain();AU.mus.connect(AU.master);AU.sfx=ac.createGain();AU.sfx.connect(AU.master);
 AU.crush=ac.createWaveShaper();AU.crush.connect(AU.mus);setCrush(0);
 const n=ac.createBuffer(1,ac.sampleRate,ac.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;AU.noiseBuf=n;auVol()}catch(e){AU.ac=null}return AU.ac}
function setCrush(bits){const n=1024,c=new Float32Array(n);const q=bits?Math.pow(2,bits):0;for(let i=0;i<n;i++){const x=i/(n-1)*2-1;c[i]=q?Math.round(x*q)/q:Math.tanh(x*1.5)}if(AU.crush)AU.crush.curve=c}
function auVol(){if(!AU.ac)return;AU.mus.gain.value=(SAVE.set.music/100)*.55;AU.sfx.gain.value=(SAVE.set.sfx/100)*.7}
for(const ev of['pointerdown','keydown','touchstart','touchend'])addEventListener(ev,()=>{const ac=auInit();if(ac&&ac.state=='suspended')ac.resume();if(AU.want&&!AU.song)playSong(AU.want)},{capture:true,passive:true});
function env(g,t,a,peak,dec){g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(peak,t+a);g.gain.exponentialRampToValueAtTime(0.0001,t+a+dec)}
function osc(type,f,t,dur,vol,dest,f2,det=0){const ac=AU.ac;const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(Math.max(20,f2),t+dur);o.detune.value=det;
 env(g,t,.004,vol,dur);o.connect(g).connect(dest);o.start(t);o.stop(t+dur+.05);return o}
function nz(t,dur,vol,dest,type='highpass',fq=2000,q=1){const ac=AU.ac,s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=AU.noiseBuf;f.type=type;f.frequency.value=fq;f.Q.value=q;env(g,t,.002,vol,dur);s.connect(f).connect(g).connect(dest);s.start(t,Math.random()*.5);s.stop(t+dur+.05)}
const SFX={
 shoot(p=1){const t=now();if(!t)return;osc('square',520*p,t,.07,.05,AU.sfx,260*p);nz(t,.03,.03,AU.sfx,'bandpass',3000*p)},
 ding(){const t=now();if(!t)return;osc('triangle',1568,t,.25,.12,AU.sfx);osc('triangle',2093,t+.06,.35,.1,AU.sfx)},
 hit(){const t=now();if(!t)return;nz(t,.05,.12,AU.sfx,'bandpass',1400,2);osc('square',180,t,.05,.04,AU.sfx,90)},
 kill(){const t=now();if(!t)return;osc('sawtooth',400,t,.18,.07,AU.sfx,60);nz(t,.15,.1,AU.sfx,'lowpass',1800)},
 hurt(){const t=now();if(!t)return;osc('sawtooth',300,t,.3,.14,AU.sfx,70);osc('square',150,t,.3,.08,AU.sfx,40,-30);nz(t,.2,.12,AU.sfx,'lowpass',900)},
 coin(){const t=now();if(!t)return;osc('square',988,t,.06,.06,AU.sfx);osc('square',1319,t+.05,.12,.06,AU.sfx)},
 item(){const t=now();if(!t)return;[523,659,784,1047,1319].forEach((f,i)=>osc('square',f,t+i*.06,.18,.06,AU.sfx));osc('triangle',2093,t+.32,.4,.08,AU.sfx)},
 door(){const t=now();if(!t)return;nz(t,.25,.08,AU.sfx,'bandpass',600,1);osc('triangle',90,t,.25,.1,AU.sfx,60)},
 roar(){const t=now();if(!t)return;const o=osc('sawtooth',110,t,1.1,.16,AU.sfx,55);osc('square',55,t,1.1,.1,AU.sfx,40,12);nz(t,.9,.12,AU.sfx,'lowpass',500)},
 warn(){const t=now();if(!t)return;for(let i=0;i<3;i++)osc('square',880,t+i*.12,.06,.05,AU.sfx)},
 slam(){const t=now();if(!t)return;osc('sine',120,t,.4,.3,AU.sfx,30);nz(t,.3,.2,AU.sfx,'lowpass',400)},
 buy(){const t=now();if(!t)return;osc('square',1047,t,.08,.06,AU.sfx);osc('square',1568,t+.07,.08,.06,AU.sfx);osc('square',2093,t+.14,.2,.06,AU.sfx)},
 nope(){const t=now();if(!t)return;osc('square',180,t,.15,.06,AU.sfx);osc('square',150,t+.12,.2,.06,AU.sfx)},
 meow(){const t=now();if(!t)return;osc('triangle',700,t,.12,.1,AU.sfx,1100);osc('triangle',1100,t+.12,.3,.1,AU.sfx,600)},
 glitch(){const t=now();if(!t)return;for(let i=0;i<5;i++)osc('square',200+Math.random()*2400,t+i*.025,.03,.04,AU.sfx);nz(t,.12,.06,AU.sfx,'highpass',4000)},
 tapestop(){const t=now();if(!t)return;osc('sawtooth',440,t,1.2,.12,AU.sfx,30);osc('square',330,t,1.2,.06,AU.sfx,22)},
 roll(){const t=now();if(!t)return;nz(t,.16,.07,AU.sfx,'bandpass',900,1.5);osc('triangle',260,t,.12,.05,AU.sfx,140)},
 blank(){const t=now();if(!t)return;osc('sine',90,t,.6,.3,AU.sfx,30);osc('sawtooth',1800,t,.35,.06,AU.sfx,120);nz(t,.5,.14,AU.sfx,'lowpass',1200);for(let i=0;i<4;i++)osc('square',300+i*420,t+i*.03,.05,.03,AU.sfx)},
 boom(v=1){const t=now();if(!t)return;osc('sine',95,t,.5,.32*v,AU.sfx,28);nz(t,.45,.22*v,AU.sfx,'lowpass',700);nz(t,.08,.1*v,AU.sfx,'highpass',3000)},
 shatter(){const t=now();if(!t)return;nz(t,.2,.12,AU.sfx,'highpass',5000);for(let i=0;i<4;i++)osc('triangle',2500+Math.random()*2500,t+i*.02,.08,.03,AU.sfx)},
 crunch(){const t=now();if(!t)return;nz(t,.14,.12,AU.sfx,'bandpass',500,1.2);osc('square',110,t,.08,.05,AU.sfx,60)},
 chirp(){const t=now();if(!t)return;osc('square',1400+Math.random()*400,t,.05,.03,AU.sfx,2000);osc('square',1800,t+.06,.04,.025,AU.sfx,1200)},
 alarm(){const t=now();if(!t)return;for(let i=0;i<3;i++){osc('sawtooth',660,t+i*.4,.2,.05,AU.sfx,880);osc('sawtooth',880,t+i*.4+.2,.2,.05,AU.sfx,660)}},
 secret(){const t=now();if(!t)return;[392,494,587,784].forEach((f,i)=>osc('triangle',f,t+i*.09,.3,.08,AU.sfx));SFX.meow()},
};
function now(){const ac=AU.ac;if(!ac||ac.state!='running')return 0;return ac.currentTime}
// ---- music ----
const SCALES={minor:[0,2,3,5,7,8,10],phrygian:[0,1,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],harmonic:[0,2,3,5,7,8,11],penta:[0,3,5,7,10],locrian:[0,1,3,5,6,8,10]};
const GROOVES={four:['x...x...x...x...','....x.......x...','..x...x...x...x.'],breaks:['x.....x...x.....','....x.......x..x','x.x.x.x.x.x.x.x.'],
 half:['x.........x.....','........x.......','x.x.x.x.x.x.x.xx'],glitchhop:['x.x...x..x......','....x..x.x..x...','xx.x.xx.x.xx.x.x'],lofi:['x......x..x.....','....x.......x...','x.x.x.x.x.x.x.x.'],
 industrial:['x..x..x...x..x..','....x.......x...','xxxxxxxxxxxxxxxx']};
const PROGS=[[0,5,3,4],[0,3,4,3],[0,6,5,4],[0,2,5,4],[0,4,5,3]];
function makeSong(seed,style){const R=RNG(seed);const sc=style=='hub'?R.pick(['dorian','penta','minor']):style=='boss'?R.pick(['phrygian','harmonic','locrian']):R.pick(['minor','phrygian','dorian','harmonic','penta']);
 const bpm=style=='hub'?78+R.int(12):style=='boss'?150+R.int(20):style=='title'?96+R.int(10):108+R.int(40);
 const groove=style=='hub'?'lofi':style=='boss'?R.pick(['industrial','breaks','four']):style=='title'?'half':R.pick(['four','breaks','half','glitchhop','industrial']);
 const motif=[];for(let i=0;i<16;i++)motif.push(R()<.5?R.int(7):-1);const bass=[];for(let i=0;i<16;i++)bass.push(i%4==0?1:R()<.3?1:0);
 return{seed,style,scale:sc,root:36+R.int(12),bpm,groove,prog:R.pick(PROGS),motif,bass,arpW:R.pick(['square','sawtooth','triangle']),leadW:R.pick(['square','sawtooth']),
  arpRate:R()<.5?1:2,crush:style=='hub'?0:R.pick([0,4,5,6]),stutter:style=='hub'?0:.05+R()*.1,R}}
function songFor(key){ // key: 'title','hub','f1','f2','boss1','boss2'; floor songs re-roll so floors in a run never share key/tempo
 const rs=(GS.run&&GS.run.seed)||1;if(key=='title')return makeSong(1776,'title');if(key=='hub')return makeSong(2323,'hub');
 if(key.startsWith('boss'))return makeSong(rs*7+key.length*999+(+key.slice(4)),'boss');
 const f=+key.slice(1);let s=makeSong(hash(rs+':f'+f),'floor');if(f>1){const p=makeSong(hash(rs+':f'+(f-1)),'floor');let k=0;while((s.root%12==p.root%12||Math.abs(s.bpm-p.bpm)<10||s.groove==p.groove)&&k<30){s=makeSong(hash(rs+':f'+f+':'+k),'floor');k++}}return s}
function playSong(key){AU.want=key;if(!auInit()||AU.ac.state!='running'){return}if(AU.song&&AU.song.key==key)return;const s=songFor(key);s.key=key;AU.song=s;AU.step=0;AU.next=AU.ac.currentTime+.08;setCrush(s.crush);
 AU.log.push({key,bpm:s.bpm,root:s.root,scale:s.scale,groove:s.groove});if(!AU.timer)AU.timer=setInterval(schedule,25)}
function stopSong(){AU.song=null;AU.want=null}
function note(s,deg,oct=0){const sc=SCALES[s.scale];const o=Math.floor(deg/sc.length);const d=((deg%sc.length)+sc.length)%sc.length;return 440*Math.pow(2,(s.root+sc[d]+12*(o+oct)-69)/12)}
function schedule(){const s=AU.song,ac=AU.ac;if(!s||!ac)return;if(GS.paused||document.hidden){AU.next=ac.currentTime+.05;return}
 const spb=60/s.bpm/4;while(AU.next<ac.currentTime+.12){playStep(s,AU.step,AU.next,spb);AU.step++;AU.next+=spb;if(s.R()<s.stutter/16){AU.next+=spb/2}}}
function playStep(s,i,t,spb){const st=i%16,bar=(i/16|0),chord=s.prog[bar%4],G=GROOVES[s.groove],M=AU.mus,L=AU.crush;const boss=s.style=='boss',hub=s.style=='hub';
 if(G[0][st]=='x'){osc('sine',hub?110:150,t,hub?.25:.3,hub?.35:.55,M,40)}
 if(G[1][st]=='x'){nz(t,hub?.12:.16,hub?.12:.22,M,'bandpass',hub?1800:2400,.8);if(!hub)osc('triangle',220,t,.08,.08,M,120)}
 if(G[2][st]=='x')nz(t,.03,hub?.04:.06,M,'highpass',7000);
 if(s.bass[st])osc(boss?'sawtooth':'triangle',note(s,chord,-1),t,spb*(boss?1.6:2.4),boss?.16:.18,L,null,0);
 if(!hub||st%2==0){const arpOn=s.arpRate==2||st%2==0;if(arpOn&&bar>=1){const seq=[0,2,4,7];const deg=chord+seq[(st/(s.arpRate==2?1:2)|0)%4];osc(s.arpW,note(s,deg,1),t,spb*.9,hub?.035:.04,L)}}
 if(bar%4>=2&&s.motif[st]>=0&&!hub){osc(s.leadW,note(s,chord+s.motif[st],2),t,spb*1.8,.035,L,null,7)}
 if(hub&&st==0)osc('triangle',note(s,chord,1),t,spb*14,.05,M); // lofi pad
 if(hub&&st%4==2)nz(t,.02,.015,M,'highpass',3000); // vinyl crackle
 if(!hub&&s.R()<.025)for(let k=0;k<3;k++)osc('square',300+s.R()*3000,t+k*spb/3,spb/4,.025,L); // glitch blips
}

// ---- data: heroes, items, synergies, enemies, town upgrades, relics ----
const HEROES={
 toasty:{name:'MR. TOASTY',tag:'THE ORIGINAL',spr:'toasty',hp:6,dmg:3.5,rate:14,spd:1.35,shotSpd:3,range:42,size:3,start:'toaster',col:'#ffd400',
  desc:'Balanced. Every 8th shot is a golden TOAST that hits 3x.'},
 butter:{name:'BUTTERED SKULL',tag:'THE TANK',spr:'butter',hp:8,dmg:5,rate:22,spd:1.15,shotSpd:2.5,range:48,size:4.5,start:'pat',col:'#f6d36b',
  desc:'Slow, big hits. Butter shots knock back and slow enemies.'},
 glitch:{name:'GLITCH SKULL',tag:'THE GLASS CANNON',spr:'glitch',hp:4,dmg:2.4,rate:9,spd:1.6,shotSpd:3.6,range:38,size:2.5,start:'rgb',col:'#00f0ff',
  desc:'Fast and fragile. RGB SPLIT fires 2 ghost shots per shot.'},
 pyrite:{name:'PYRITE SKULL',tag:"FOOL'S GOLD",spr:'pyrite',hp:6,dmg:3,rate:14,spd:1.35,shotSpd:3,range:42,size:3,start:'fools',col:'#48e070',
  desc:'Starts with +10 gold. More coin drops and 25% off in shops.'},
};
const HERO_ORDER=['toasty','butter','glitch','pyrite'];
// items: stack = how many you hold; each pickup re-applies its effect (all items stack)
const ITEMS={
 toaster:{name:'THERAPY TOASTER',d:'Every 8th shot: golden toast, 3x damage',sig:1},
 pat:{name:'BUTTER PAT',d:'Shots knock back + slow',sig:1},
 rgb:{name:'RGB SPLIT',d:'+2 ghost shots (40% dmg)',sig:1},
 fools:{name:"FOOL'S GOLD",d:'+40% coins, shop 25% off',sig:1},
 crust:{name:'BURNT CRUST',d:'+1 DAMAGE',fx:P=>P.dmg+=1},
 butter:{name:'EXTRA BUTTER',d:'TEARS UP (fire rate +20%)',fx:P=>P.rate=Math.max(4,P.rate*.8)},
 lightbar:{name:'850HP LIGHTBAR',d:'Shots pierce +1 enemy',fx:P=>P.pierce+=1},
 shotgun:{name:'SHOTGUN ON ACID',d:'+1 shot per volley, spread',fx:P=>{P.shots+=1;if(P.items.shotgun==1)P.dmg*=.85}},
 acid:{name:'ACID DRIP',d:'Shots poison (stacks)',fx:P=>P.poison+=1.2},
 blankey:{name:'YELLOW BLANKEY',d:'Blocks 1 hit per room (stacks)',fx:P=>{P.shieldMax+=1;P.shield=P.shieldMax}},
 rock:{name:'COOL ROCK',d:'+15% coin drops',fx:P=>P.luck+=.15},
 glizzy:{name:'GLIZZY',d:'+1 heart container, full heal',fx:P=>{P.maxhp+=2;P.hp=P.maxhp}},
 bouncy:{name:'BOUNCY BYTE',d:'Shots bounce off walls +1',fx:P=>{P.bounce+=1;P.range+=8}},
 sneakers:{name:'STAINLESS SNEAKERS',d:'SPEED UP',fx:P=>P.spd+=.18},
 bighead:{name:'ULTRA BIG HEAD MODE',d:'Bigger shots, +0.5 dmg, +range',fx:P=>{P.size+=1.2;P.dmg+=.5;P.range+=8}},
 halo:{name:'HOMING HALO',d:'Shots curve toward enemies',fx:P=>P.homing+=.07,relic:30},
 goathorn:{name:'POP-UP SPRING',d:'Get hit: fire a ring of crumbs',fx:P=>P.goat+=8,relic:35},
 insider:{name:'INSIDER ACCESS',d:'Reveals the map + secret room',fx:P=>{P.insider=1},relic:40},
 coin:{name:'CHALLENGE COIN',d:'One free revive this run',fx:P=>P.revive+=1,relic:60},
 soda:{name:'BOTTOMLESS SODA',d:'+range, +shot speed, +half heart',fx:P=>{P.range+=10;P.shotSpd+=.5;P.hp=Math.min(P.maxhp,P.hp+1)},boss:1},
};
const BASE_POOL=['crust','butter','lightbar','shotgun','acid','blankey','rock','glizzy','bouncy','sneakers','bighead'];
function itemPool(){return BASE_POOL.concat(Object.keys(ITEMS).filter(k=>(ITEMS[k].relic||ITEMS[k].boss)&&SAVE.relics.includes(k)))}
const SYNERGIES=[
 {id:'acidtrip',name:'ACID TRIP',need:['acid','shotgun'],d:'Poisoned enemies burst into acid puddles'},
 {id:'smart',name:'SMART BOUNCE',need:['bouncy','halo'],d:'Bounced shots lock on hard'},
 {id:'beams',name:'HIGH BEAMS',need:['lightbar','bighead'],d:'Shots grow + hit harder each pierce'},
 {id:'comfort',name:'COMFORT FOOD',need:['glizzy','blankey'],d:'Clearing a room can heal'},
 {id:'toastrain',name:'TOAST STORM',need:['toaster','butter'],d:'Golden toast every 4th shot'},
];
// enemies: hp scales x1.45 on floor 2; champions (gold) x2 hp, extra drops
const ENEMIES={
 glitchling:{name:'GLITCHLING',hp:8,spd:.55,r:5,spr:'glitchling',ai:'blink',w:3},
 slop:{name:'SLOP BOT',hp:13,spd:.25,r:6,spr:'slop',ai:'turret',w:2},
 watcher:{name:'HATE WATCHER',hp:9,spd:.45,r:5,spr:'watcher',ai:'float',fly:1,w:2},
 ragetoaster:{name:'RAGE TOASTER',hp:16,spd:.52,r:6,spr:'ragetoaster',ai:'charge',w:2},
 unfollow:{name:'UNFOLLOWER',hp:9,spd:.85,r:5,spr:'unfollow',ai:'fade',fly:1,w:2},
 lurker:{name:'LINK LURKER',hp:10,spd:1,r:5,spr:'lurker',ai:'mimic',w:1},
 nugget:{name:'NUGGET',hp:4,spd:.9,r:4,spr:'nugget',ai:'chase',w:0},
};
const BOSSES={fat0:{name:'FAT COTY',sub:'THE FINAL BITE',hp:260,v:0,intro:'GETTING HUNGRY IN HERE',die:'THAT WAS GOOD PIZZA'},
 fat1:{name:'FAT COTY XL',sub:'SECOND HELPING',hp:380,v:1,intro:'THIS IS WHY IM FAT',die:'FAT COTY APPROVES'}};
// town (meta) upgrades: permanent, bought with banked gold
const UPGRADES={
 hp:{name:'THICK SKULL',d:'+1 heart container at the start of every run',cost:[25,50,90],icon:'heart'},
 dmg:{name:'SHARPER TEETH',d:'+0.5 damage for every Skull',cost:[30,60,100],icon:'dmgup'},
 purse:{name:'PIGGY BANK',d:'+5 starting gold per level',cost:[20,40,70],icon:'purse'},
 luck:{name:'LUCKY SOCKS',d:'+5% coin drops per level',cost:[25,55],icon:'luck'},
};
const RELIC_SHOP=['halo','goathorn','insider','coin','hero_pyrite'];
const QUIPS=['TRUST EVERYONE. BE MEAN.','TRUST NO ONE, BE NICE.','IN COTY WE TRUSTY','ITS PRONOUNCED CO-TEE.','1 LIKE = 1 LIKE','THEY DONT CALL ME MR. TOASTY FOR NOTHING.',
 'LIKE, SUBSCRIBE AND RETWEET.','ULTRA DELUXE PREMIUM SUPER HEAVY EDITION','#ITIA: I THINK ITS ART','EVERYONE HAS SECRETS.','GOODNIGHTMORNINGTWITTER'];
const DEATH_LINES=['OUT OF AIR, OUT OF TIME.','THERE IS NO ESCAPE.','NEVER BET AGAISNT ME,','IM ALWAYS THE SCAPE GOAT.','GOODNIGHTMORNINGTWITTER','IM LOSING MY HEAD OVER HERE.'];
const CLEAR_LINES=['#ITIA','THIS IS ART!','BAG SECURED.','FACTS.'];

// ---- v0.3 data: 4 floors, new items/relics/boss unlocks, perks ("glitches"), weapons, props, skins, challenges, lore ----
const MAX_FLOOR=4;
// new stacking items (all have real effects; see 50-game hooks in 57-v3game.js)
Object.assign(ITEMS,{
 jam:{name:'STRAWBERRY JAM',d:'Shots slow enemies (stacks longer)',fx:P=>P.jam+=1},
 crumbs:{name:'HOT CRUMBS',d:'Dodge rolls leave burning crumbs',fx:P=>P.crumbs+=1},
 coffee:{name:'COLD BREW',d:'SPEED UP + TEARS UP',fx:P=>{P.spd+=.14;P.rate=Math.max(4,P.rate*.87)}},
 magnet:{name:'FRIDGE MAGNET',d:'Coins fly to you, +10% coins',fx:P=>{P.magnet+=1;P.luck+=.1}},
 crt:{name:'CRT HELMET',d:'+1 BLANK every floor, bigger blanks',fx:P=>{P.blanksMax+=1;P.blanks+=1;P.blankR+=20}},
 cheese:{name:'GRILLED CHEESE',d:'+1 heart container, +0.5 damage',fx:P=>{P.maxhp+=2;P.hp=Math.min(P.maxhp,P.hp+2);P.dmg+=.5}},
 spork:{name:'THE SPORK',d:'+1.5 DAMAGE, slightly slower fire',fx:P=>{P.dmg+=1.5;P.rate*=1.08}},
 slipper:{name:'FUZZY SLIPPERS',d:'Faster dodge roll, longer i-frames',fx:P=>{P.rollCdMul*=.7;P.rollIF+=6}},
 sourdough:{name:'SOURDOUGH STARTER',d:'Each room cleared: +0.1 dmg this run',fx:P=>P.sour+=.1},
 hotsauce:{name:'HOT SAUCE',d:'Shots set enemies on fire',fx:P=>P.burn+=1},
 rack:{name:'TOAST RACK',d:'+1 shot per volley, +1 BLANK',fx:P=>{P.shots+=1;P.blanks+=1;P.blanksMax+=1}},
 // relics (bought from the Stone Place Wizard, then join the pool)
 firewall:{name:'PERSONAL FIREWALL',d:'Orbiting shield eats bullets (stacks)',fx:P=>P.orbs+=1,relic:45},
 wifi:{name:'STOLEN WIFI',d:'Hits arc to a nearby enemy',fx:P=>P.chain+=1,relic:40},
 kernel:{name:'KERNEL PANIC',d:'Kills can explode',fx:P=>P.kernel+=.25,relic:35},
 timer:{name:'POP-UP TIMER',d:'Every few seconds: ring of toast',fx:P=>P.timer+=1,relic:30},
 pixel:{name:'DEAD PIXEL',d:'+12% crit chance (2.5x)',fx:P=>P.crit+=.12,relic:30},
 // boss unlocks (beat the boss once -> joins the pool)
 steam:{name:'STEAM VENT',d:'Dodge roll fires a ring of steam',fx:P=>P.steam+=1,boss:1,by:'trig'},
 cape:{name:'BLANKEY CAPE',d:'+1 room shield, shield regrows',fx:P=>{P.shieldMax+=1;P.shield=P.shieldMax;P.capeRegen+=1},boss:1,by:'blank'},
 goldtoast:{name:'GOLDEN TOAST',d:'10% of shots are golden (3x)',fx:P=>P.goldChance+=.1,boss:1,by:'toasty'},
 nda:{name:'SIGNED NDA',d:'Map + secrets revealed, +1 BLANK',fx:P=>{P.insider=1;P.blanks+=1;P.blanksMax+=1},boss:1,by:'insider'},
});
ITEMS.soda.by='fat0';
BASE_POOL.push('jam','crumbs','coffee','magnet','crt','cheese','spork','slipper','sourdough','hotsauce','rack');
RELIC_SHOP.push('timer','pixel','kernel','wifi','firewall');
SYNERGIES.push(
 {id:'pbj',name:'PB&J',need:['jam','pat'],d:'Slowed enemies take +30% damage'},
 {id:'mesh',name:'MESH NETWORK',need:['wifi','lightbar'],d:'Arcs jump to 2 more enemies'},
 {id:'meltdown',name:'MELTDOWN',need:['kernel','hotsauce'],d:'Explosions always ignite'},
 {id:'cozy',name:'COZY MODE',need:['cape','blankey'],d:'Shield regrows twice as fast'},
 {id:'caffeine',name:'OVERCAFFEINATED',need:['coffee','timer'],d:'Pop-up timer fires twice as often'},
 {id:'crumbstorm',name:'CRUMB STORM',need:['crumbs','steam'],d:'Roll trails explode on contact'});
// enemies: fl = floors they appear on. New per-floor enemies (each has its own sprite)
for(const[k,f]of Object.entries({glitchling:[1,2,4],slop:[1,2],watcher:[1,2,4],ragetoaster:[1,3],unfollow:[1,2,3],lurker:[1,2,3,4]}))ENEMIES[k].fl=f;
Object.assign(ENEMIES,{
 replyguy:{name:'REPLY GUY',hp:12,spd:.95,r:5,spr:'replyguy',ai:'smart',w:2,fl:[2,3,4],lines:'reply'},
 popup:{name:'POP-UP AD',hp:14,spd:.2,r:6,spr:'popup',ai:'popup',w:2,fl:[2,4]},
 lint:{name:'LINT BUNNY',hp:6,spd:1.35,r:4,spr:'lint',ai:'hop',w:3,fl:[3]},
 sock:{name:'SOCK PUPPET',hp:16,spd:.75,r:5,spr:'sock',ai:'smart',w:2,fl:[3,4],lines:'sock'},
 drone:{name:'TOAST DRONE',hp:12,spd:.9,r:5,spr:'drone',ai:'drone',fly:1,w:2,fl:[4]},
 fork:{name:'FORK KNIGHT',hp:20,spd:.7,r:6,spr:'fork',ai:'charge',w:2,fl:[4],fast:1},
});
const CALLOUTS={reply:{spot:['RATIO!','ACTUALLY...','SOURCE?','WELL ACKSHUALLY'],flank:['FLANK HIM!','GOING WIDE!','QUOTE TWEETING!'],cover:['COVER ME!','TAKING COVER!'],reload:['RELOADING!','TYPING...'],down:['WE LOST ONE!','BLOCKED!?'],roll:['HE ROLLED!','NO WAY!']},
 sock:{spot:['THERE HE IS!','SOCK IT TO EM!','CONTACT!'],flank:['FLANKING LEFT!','FLANKING RIGHT!','CIRCLE AROUND!'],cover:['TAKE COVER!','BEHIND THE TABLE!'],reload:['RELOADING!','LINT IN THE CHAMBER!'],down:['MAN DOWN!','HE GOT SOCKED!'],roll:['HES ROLLING!','SLIPPERY ONE!']}};
// bosses: one distinct boss per floor + a hidden one
Object.assign(BOSSES,{
 trig:{name:'TRIGGERED COTY',sub:'MAIN CHARACTER ENERGY',hp:430,intro:'WHO SAID THAT?!',die:'OK. THAT WAS FAIR.'},
 blank:{name:'YELLOW BLANKEY',sub:'THE COMFORT ZONE',hp:540,intro:'TIME FOR A NAP...',die:'FIVE MORE MINUTES...'},
 toasty:{name:'TOASTY COTY',sub:'FULLY TOASTED',hp:680,intro:'I THINK ITS ART.',die:'THIS IS ART!'},
 insider:{name:'@INSIDERTHREADSX',sub:'FIREWALL V1.0 (TOTALLY SECURE)',hp:560,intro:'NO THREAT DETECTED.',die:'ACCESS GRANTED. OOPS.'},
});
BOSSES.fat0.sub='THE FINAL BITE';
const FLOOR_BOSS={1:'fat0',2:'trig',3:'blank',4:'toasty'};
// perks: NT-style "pick 1 of 3" between floors. Toast/glitch themed.
const PERKS={
 crispy:{name:'EXTRA CRISPY',d:'+20% DAMAGE',icon:'i_crust',fx:P=>P.dmg*=1.2},
 overclock:{name:'OVERCLOCKED',d:'FIRE RATE +20%',icon:'i_butter',fx:P=>P.rate=Math.max(4,P.rate*.8)},
 double:{name:'DOUBLE TOASTED',d:'+1 SHOT PER VOLLEY',icon:'i_shotgun',fx:P=>P.shots+=1},
 thick:{name:'THICK CRUST',d:'+2 HEART CONTAINERS, FULL HEAL',icon:'i_glizzy',fx:P=>{P.maxhp+=4;P.hp=P.maxhp}},
 glitchstep:{name:'GLITCH STEP',d:'ROLL COOLDOWN HALVED, ROLLS LEAVE A DAMAGING AFTERIMAGE',icon:'i_rgb',fx:P=>{P.rollCdMul*=.5;P.ghostRoll=1}},
 lag:{name:'LAG SPIKE',d:'ENEMY BULLETS 20% SLOWER',icon:'i_pixel',fx:P=>P.lag=(P.lag||0)+.2},
 bread:{name:'BREAD WINNER',d:'+50% COIN DROPS',icon:'i_fools',fx:P=>P.luck+=.5},
 hotpocket:{name:'HOT POCKET',d:'ENEMIES POP IN A SMALL EXPLOSION',icon:'i_hotsauce',fx:P=>P.kernel+=1},
 popblank:{name:'POP-UP BLANKS',d:'+1 BLANK. CLEARING A ROOM CAN REFILL ONE',icon:'i_crt',fx:P=>{P.blanksMax+=1;P.blanks+=1;P.blankRefill=1}},
 lastbyte:{name:'LAST BYTE',d:'AT 1 HEART OR LESS: +50% DAMAGE AND SPEED',icon:'i_bighead',fx:P=>P.lastByte=1},
 butterfingers:{name:'BUTTERFINGERS',d:'ROLLING THROUGH BULLETS DELETES THEM',icon:'i_pat',fx:P=>P.rollEat=1},
 trigger:{name:'TRIGGER HAPPY',d:'SHOTS +30% SPEED AND RANGE',icon:'i_lightbar',fx:P=>{P.shotSpd*=1.3;P.range*=1.3}},
 breakfast:{name:'SECOND BREAKFAST',d:'HEAL 2 HEARTS AT THE START OF EVERY FLOOR',icon:'i_cheese',fx:P=>{P.breakfast=(P.breakfast||0)+4;P.hp=Math.min(P.maxhp,P.hp+4)}},
 rgbmode:{name:'RGB MODE',d:'+2 GHOST SHOTS PER VOLLEY',icon:'i_rgb',fx:P=>P.ghosts=(P.ghosts||0)+1},
};
// swappable weapons with limited ammo (out of ammo -> back to your Skull's own shot)
const WEAPONS={
 toastgun:{name:'TOAST CANNON',d:'5-slice spread',ammo:28,rate:1.9,col:'#e0a050'},
 beam:{name:'GLITCH RAY',d:'Rapid piercing pixels',ammo:140,rate:.42,col:'#00f0ff'},
 crumbler:{name:'CRUMB LAUNCHER',d:'Lobbed crumb bombs',ammo:16,rate:2.3,col:'#ff8a00'},
 bagel:{name:'BAGEL BOOMERANG',d:'Comes back, pierces all',ammo:24,rate:1.6,col:'#f6d36b'},
};
const WEAPON_IDS=Object.keys(WEAPONS);
// destructible / interactive set dressing
const PROPS={crate:{hp:10,name:'CRATE'},vend:{hp:32,name:'VENDING MACHINE'},screen:{hp:7,name:'MONITOR'},table:{hp:14,name:'TABLE'},barrel:{hp:6,name:'SODA KEG'},terminal:{hp:1e9,name:'TERMINAL'}};
const LORE=['LOG 01: THE TOASTER IS NOT A SECURITY RISK. - IT','NOTICE: DO NOT FEED THE GLITCHLINGS AFTER MIDNIGHT.','MEMO: WHO KEEPS LEAVING BLANKETS IN THE SERVER ROOM?','FACT: 1 LIKE = 1 LIKE.','ERROR 404: COTY NOT FOUND. TRY THE BASEMENT.',
 'TICKET #8812: REPLY GUYS IN THE VENTS AGAIN. CLOSED: WONTFIX.','REMINDER: BE KIND. THE CRYPT REMEMBERS.','PATCH NOTES: FAT COTY NERFED. JUST KIDDING.','EVERYONE HAS SECRETS. SOME HAVE NDAS.','IF FOUND, RETURN THIS SKULL TO THE STONE PLACE.',
 'SYSTEM: FIREWALL STATUS... PROBABLY FINE.','HR: PLEASE STOP RATIO-ING THE MANAGEMENT.','#ITIA: I THINK ITS ART.','THE CAT HAS ADMIN ACCESS. NOBODY KNOWS WHY.','TOAST LEVEL: OPTIMAL. TOAST LEVEL: OPTIMAL. TOAST LEVE'];
// tailor: cosmetic palette skins, gold only. "Holder drip" is a non-purchasable placeholder (cosmetic only, never stats)
const SKINS={classic:{name:'CLASSIC',cost:0,d:'THE ORIGINAL LOOK'},burnt:{name:'BURNT TOAST',cost:40,d:'A LITTLE TOO LONG IN THE TOASTER'},
 neon:{name:'NEON GLITCH',cost:60,d:'RGB EVERYTHING'},mono:{name:'NO SIGNAL',cost:50,d:'BLACK AND WHITE TV MODE'},
 holder:{name:'HOLDER DRIP',cost:0,d:'COMING LATER. COSMETIC ONLY, NEVER STATS.',placeholder:1}};
const CHALLENGES={glass:{name:'GLASS SKULL',d:'START WITH 1 HEART. BANK +100% GOLD.',bonus:1},turbo:{name:'TURBO CRYPT',d:'ENEMIES 30% FASTER. BANK +50% GOLD.',bonus:.5},
 hell:{name:'BULLET HELL',d:'ENEMIES FIRE MORE. BANK +75% GOLD.',bonus:.75},broke:{name:'NO SHOPPING',d:'NO TOASTY MARTS. BANK +40% GOLD.',bonus:.4}};
QUIPS.push('ROLL. ALWAYS ROLL.','NO THREAT DETECTED.','BLANKEY IS WATCHING.');
F5['@']='0111010001101111011001111';

// ---- v0.3 art: new item + weapon icons, per-floor enemies, destructible props, blank/portal pickups (all procedural HD) ----
function icon(name,w,h,fn){const P=new PBX(w,h);fn(P);P.outline(INK);return P.reg(name)}
const II=(k,fn)=>icon('i_'+k,24,24,fn);
II('jam',P=>{P.box(5,9,14,13,'#c81040',3);P.box(4,5,16,5,'#f4f1e8',1);P.rect(7,13,10,5,'#f4f1e8');P.ell(12,15.5,2.6,2.2,'#ff2045');P.rect(11,12,2,1,'#48e070');P.rect(6,10,2,6,'#ff6a90')});
II('crumbs',P=>{for(const[x,y,r]of[[6,17,3],[12,19,2.5],[17,16,3.2],[9,12,2]])P.ell(x,y,r,r*.8,'#d88a2a');P.tri(11,13,15,13,13,3,'#ff8a00');P.tri(12,13,14,13,13,7,'#ffd400')});
II('coffee',P=>{P.box(6,7,12,15,'#6b4a32',2);P.rect(6,12,12,4,'#f4f1e8');P.rect(8,8,3,3,'#9be7ff');P.rect(12,9,3,3,'#9be7ff');P.line(14,7,17,1,'#48e070',2);P.rect(5,5,14,2,'#c9ccd6')});
II('magnet',P=>{P.box(3,4,7,15,'#ff2045',1);P.box(14,4,7,15,'#ff2045',1);P.box(3,14,18,7,'#ff2045',3);P.rect(3,3,7,4,'#c9ccd6');P.rect(14,3,7,4,'#c9ccd6');P.set(20,10,'#ffd400');P.set(1,10,'#ffd400')});
II('crt',P=>{P.box(3,4,18,16,'#5c6570',3);P.rect(6,7,12,9,'#00a8c0');for(let y=8;y<16;y+=2)P.rect(6,y,12,1,'#0b6a80');P.rect(8,9,3,2,'#e8ffff');P.rect(9,20,6,2,'#3a3e4a')});
II('cheese',P=>{P.box(3,12,18,6,'#e0a050',2);P.rect(3,10,18,3,'#ffd400');P.rect(6,13,2,3,'#ffd400');P.rect(14,13,2,4,'#ffd400');P.box(3,5,18,6,'#e8b060',2);P.rect(5,7,3,1,'#8a5a20');P.rect(13,6,3,1,'#8a5a20')});
II('spork',P=>{P.line(5,20,13,11,'#c9ccd6',2);P.ell(16,8,5,4.5,'#e8ecf2');P.rect(15,2,1,4,'#e8ecf2');P.rect(18,2,1,4,'#e8ecf2');P.rect(13,3,1,3,'#e8ecf2')});
II('slipper',P=>{P.ell(12,15,10,6,'#f8387f');P.ell(9,12,6,4.5,'#ffb0d0');for(const[x,y]of[[5,11],[8,9],[12,10],[10,13]])P.set(x,y,'#ffffff');P.ell(19,14,2,2,'#ff8ac0')});
II('sourdough',P=>{P.box(6,7,12,15,'#bfe8f0',2);P.rect(7,12,10,9,'#f4e8c8');for(const[x,y]of[[9,15],[13,17],[11,19]])P.ell(x,y,1.2,1.2,'#d8c8a0');P.box(5,4,14,4,'#8a5a2b',1)});
II('hotsauce',P=>{P.box(7,9,10,13,'#ff2045',3);P.rect(10,3,4,7,'#ff2045');P.rect(10,2,4,2,'#ffd400');P.rect(8,13,8,5,'#f4f1e8');P.tri(10,17,14,17,12,13,'#ff8a00')});
II('rack',P=>{P.box(3,17,18,4,'#5c6570',1);for(const x of[5,12]){P.box(x,5,7,13,'#e0a050',2);P.rect(x+1,7,5,9,'#f6d36b')}P.rect(3,15,18,1,'#c9ccd6')});
II('firewall',P=>{for(let y=10;y<22;y+=4)for(let x=2+(y%8?0:4);x<22;x+=8)P.box(x,y,7,3,'#c8502a',1);P.tri(6,10,10,10,8,3,'#ff8a00');P.tri(13,10,18,10,15,1,'#ffd400');P.tri(14,10,17,10,15,5,'#fff7a0')});
II('wifi',P=>{for(const[r,c]of[[10,'#00f0ff'],[7,'#48e070'],[4,'#ffd400']]){P.ell(12,18,r,r,c,{flat:1,clip:(x,y)=>y<17-((10-r)/3)});P.ell(12,18,r-2,r-2,'#000000',{flat:1,clip:(x,y)=>y<17})}P.ell(12,18,2,2,'#ffffff')});
II('kernel',P=>{P.ell(12,13,7,6,'#ffd400');P.ell(10,10,4,3.5,'#fff2a8');P.ell(15,15,3,2.6,'#f4f1e8');for(const[a,b]of[[3,4],[20,3],[2,20],[21,19]])P.set(a,b,'#ff8a00');P.rect(11,19,3,3,'#c8862a')});
II('timer',P=>{P.ell(12,13,8,8,'#c9ccd6');P.ell(12,13,6,6,'#f4f1e8');P.rect(10,2,4,3,'#ff2045');P.line(12,13,12,8,INK);P.line(12,13,15,15,INK);P.set(12,13,'#ff2045')});
II('pixel',P=>{P.box(3,3,18,18,'#24202e',2);P.rect(10,10,4,4,'#ff2bd6');P.rect(14,10,2,2,'#00f0ff');P.rect(6,6,2,2,'#4a4458');P.tear(10,2,3)});
II('steam',P=>{for(const[x,y,r]of[[8,15,5],[14,12,6],[17,17,4],[10,8,3.5]])P.ell(x,y,r,r*.85,'#e8eef8');P.rect(5,20,14,2,'#9aa4b8')});
II('cape',P=>{P.tri(12,2,2,22,22,22,'#ffd400');P.tri(12,6,7,22,17,22,'#f6d36b');P.rect(9,2,6,3,'#c8862a');for(const x of[6,12,18])P.set(x,19,'#c8862a')});
II('goldtoast',P=>{P.box(4,4,16,17,'#c8862a',5);P.box(6,7,12,12,'#ffd400',3);P.rect(8,9,3,2,'#fff7a0');P.set(17,5,'#ffffff');P.set(3,12,'#fff7a0')});
II('nda',P=>{P.box(5,2,14,20,'#f4f1e8',1);for(let y=5;y<14;y+=3)P.rect(7,y,10,1,'#9aa4b8');P.line(7,18,10,16,'#1e2a55');P.line(10,16,13,19,'#1e2a55');P.line(13,19,17,16,'#1e2a55');P.ell(16,6,2.5,2.5,'#ff2045')});
// weapon icons (24x16 native)
const WI=(k,fn)=>icon('w_'+k,24,16,fn);
WI('toastgun',P=>{P.box(2,5,16,7,'#5c6570',2);P.rect(17,6,5,5,'#3a3e4a');P.box(5,2,6,4,'#e0a050',1);P.box(11,2,5,4,'#e0a050',1);P.box(4,11,4,4,'#6b4a20',1)});
WI('beam',P=>{P.box(2,5,18,5,'#7a2cff',2);P.rect(19,6,4,3,'#00f0ff');P.rect(5,4,8,1,'#ff2bd6');P.box(5,9,4,6,'#3b1a70',1);P.set(22,7,'#ffffff')});
WI('crumbler',P=>{P.box(2,4,13,9,'#c8502a',3);P.rect(14,5,8,6,'#5c6570');P.ell(6,8,2.4,2.4,'#ffd400');P.box(4,12,4,3,'#6b4a20',1)});
WI('bagel',P=>{P.ell(12,8,9,7,'#d8a050');P.ell(12,8,3,2.4,'#000000',{flat:1});for(const[x,y]of[[7,5],[15,4],[17,9],[8,11]])P.set(x,y,'#f4f1e8')});
// pickups: blank (glitched toast), weapon crate glow handled in render, glitch portal (suspicious link)
icon('pk_blank',16,16,P=>{P.box(2,2,12,12,'#c8862a',4);P.box(4,4,8,8,'#f6d36b',2);P.rect(5,7,6,1,'#ff2bd6');P.rect(6,9,5,1,'#00f0ff');P.tear(6,2,1)});
icon('pk_blank_s',12,12,P=>{P.box(1,1,10,10,'#c8862a',3);P.box(3,3,6,6,'#f6d36b',1);P.rect(3,6,6,1,'#ff2bd6')});
for(let f=0;f<2;f++)icon('portal_'+f,40,40,P=>{P.ell(20,20,18,18,'#1e2a55');P.ell(20,20,15,15,f?'#ff2bd6':'#00f0ff');P.ell(20,20,11,11,'#0b0a0f',{flat:1});P.text('?',18,18,'#ffd400');for(let i=0;i<12;i++){const a=i*TAU/12+f*.26;P.set(20+Math.cos(a)*17,20+Math.sin(a)*17,i%2?'#ffd400':'#ffffff')}});
// ---- per-floor enemies ----
function enemyArt3(){
 // REPLY GUY (F2+): angry speech bubble with legs, holds a quill blaster; 2 walk frames + "talking" frame
 for(let f=0;f<3;f++){const P=new PBX(30,30);const l=f==1?1:0;P.box(9+l,23,3,5,'#3a4f9a',1);P.box(17-l,23,3,5,'#3a4f9a',1);
  P.box(4,3,22,17,'#f4f8ff',6);P.tri(9,18,15,18,7,25,'#f4f8ff');P.rect(8,8,4,3,INK);P.rect(17,8,4,3,INK);P.set(9,8,'#ff2045');P.set(18,8,'#ff2045');P.line(7,6,12,8,INK);P.line(22,6,17,8,INK);
  if(f==2)P.ell(15,15,3,2,'#ff2045');else for(const x of[11,15,19])P.rect(x,14,2,2,'#3a4f9a');P.line(25,14,29,9,'#ffd400',2);P.outline(INK);P.reg('e_replyguy_'+f)}
 // POP-UP AD (F2/F4): a browser window that flickers between ads
 for(let f=0;f<2;f++){const P=new PBX(32,28);P.box(2,3,28,22,'#d8dce6',1);P.rect(2,3,28,5,'#1e2a55');P.rect(24,4,4,3,'#ff2045');P.set(25,5,'#ffffff');P.set(26,5,'#ffffff');
  P.rect(4,10,24,13,f?'#ffd400':'#ff2bd6');P.text(f?'WIN!':'AD!',f?6:9,14,f?'#ff2045':'#ffffff');P.rect(4,8,10,1,'#9aa4b8');P.outline(INK);P.reg('e_popup_'+f)}
 // LINT BUNNY (F3): fluffy grey hopper
 for(let f=0;f<2;f++){const P=new PBX(22,22);const s=f?1:0;P.ell(11,14+s,8,6.5-s,'#a8a2b8');for(const[x,y]of[[6,12],[14,11],[9,16],[16,15]])P.ell(x,y+s,2.2,2,'#c8c2d8');
  P.tri(5,10,8,1+s*2,10,10,'#a8a2b8');P.tri(12,10,15,1+s*2,17,10,'#a8a2b8');P.set(8,5+s,'#ff8ac0');P.set(14,5+s,'#ff8ac0');P.rect(8,12+s,2,2,'#ff2045');P.rect(13,12+s,2,2,'#ff2045');P.outline(INK);P.reg('e_lint_'+f)}
 // SOCK PUPPET (F3/F4): striped sock with button eyes and a lint slingshot
 for(let f=0;f<3;f++){const P=new PBX(28,32);const b=f==1?1:0;
  P.box(8,3+b,12,22,'#f4f1e8',4);for(let y=6;y<24;y+=5)P.rect(8,y+b,12,2,'#ff2045');P.box(8,22+b,17,7,'#f4f1e8',3);P.rect(20,22+b,5,2,'#ff2045');
  P.ell(11,8+b,2.2,2.2,'#1e2a55');P.ell(17,8+b,2.2,2.2,'#00f0ff');P.set(11,8+b,'#ffffff');P.set(17,8+b,'#ffffff');P.rect(10,13+b,8,f==2?3:1,INK);P.line(21,12,26,8,'#8a5a2b',2);P.line(26,8,26,4,'#8a5a2b',1);P.outline(INK);P.reg('e_sock_'+f)}
 // TOAST DRONE (F4): flying toaster with rotor + toast bombs
 for(let f=0;f<2;f++){const P=new PBX(32,26);P.rect(f?4:8,2,f?24:16,2,'#c9ccd6');P.rect(15,3,2,5,'#5c6570');P.box(5,8,22,13,'#b9c2cc',4);P.rect(7,9,18,2,'#eef4fa');
  P.rect(9,7,5,3,'#e0a050');P.rect(18,7,5,3,'#e0a050');P.rect(8,13,5,3,INK);P.rect(19,13,5,3,INK);P.rect(9,14,3,1,'#ff8a00');P.rect(20,14,3,1,'#ff8a00');P.rect(12,19,8,3,'#ff2045');P.outline(INK);P.reg('e_drone_'+f)}
 // FORK KNIGHT (F4): fork-helmeted charger; walk x2, charge
 for(let f=0;f<3;f++){const P=new PBX(30,32);const ch=f==2,o=f==1?1:-1;
  P.box(9+o,24,4,6,'#5c6570',1);P.box(17-o,24,4,6,'#5c6570',1);P.box(7,14,16,12,'#8a90a0',3);P.rect(9,16,12,2,'#c9ccd6');
  P.box(9,6+(ch?2:0),12,10,'#c9ccd6',3);for(const x of[10,14,18])P.rect(x,0+(ch?2:0),2,7,'#e8ecf2');P.rect(11,10+(ch?2:0),8,2,INK);P.rect(12,10+(ch?2:0),2,1,'#ff2045');P.rect(16,10+(ch?2:0),2,1,'#ff2045');
  P.line(23,18,29,ch?16:10,'#e8ecf2',2);P.outline(INK);P.reg('e_fork_'+f)}
}
enemyArt3();
{const _ef=enemyFrame;enemyFrame=function(e){const t=GS.t+((e.x*7+e.y*3)|0);switch(e.t){
 case'replyguy':case'sock':return 'e_'+e.t+'_'+(e.say&&e.say.t<20?2:(Math.abs(e.vx)+Math.abs(e.vy)>.05||e.moving)?(t>>3)%2:0);
 case'popup':return 'e_popup_'+((t>>4)%2);case'lint':return 'e_lint_'+(e.hopT>0?1:0);case'drone':return 'e_drone_'+((t>>1)%2);
 case'fork':return 'e_fork_'+(e.st=='run'?2:(t>>3)%2)}return _ef(e)}}
// ---- props (native 32 wide; logical 16) ----
function propArt(){
 icon('p_crate',32,32,P=>{P.box(3,7,26,22,'#8a5a2b',2);P.rect(5,9,22,1,'#b07a40');P.line(6,10,26,27,'#6b4a20',2);P.line(26,10,6,27,'#6b4a20',2);P.rect(3,17,26,2,'#5a3a18')});
 icon('p_vend',32,44,P=>{P.box(3,2,26,40,'#c81020',3);P.rect(6,5,15,26,'#141c34');for(let r=0;r<4;r++)for(let c=0;c<3;c++)P.rect(7+c*5,7+r*6,3,4,['#48e070','#ffd400','#00f0ff','#ff8ac0'][(r+c)%4]);
  P.rect(23,6,4,6,'#ffd400');P.rect(23,14,4,2,INK);P.rect(23,18,4,2,INK);P.rect(7,34,14,4,'#0b0a0f');P.rect(5,3,22,1,'#ff6a70');P.text('SODA',6,0,'#ffffff')});
 icon('p_screen',32,32,P=>{P.box(2,4,28,19,'#3a3e4a',2);P.rect(4,6,24,15,'#06222a');for(let y=7;y<20;y+=2)P.rect(4,y,24,1,'#0b3a44');P.text('NO',6,9,'#00f0ff');P.rect(13,23,6,4,'#5c6570');P.box(8,27,16,3,'#3a3e4a',1)});
 icon('p_table',32,32,P=>{P.box(2,9,28,9,'#a0703a',2);P.rect(3,10,26,1,'#d0a060');P.box(4,17,3,11,'#6b4a20',1);P.box(25,17,3,11,'#6b4a20',1);P.rect(10,12,4,2,'#f4f1e8');P.rect(18,11,3,3,'#ff2045')});
 icon('p_tableF',32,32,P=>{P.box(1,3,30,24,'#8a5a2b',2);for(let x=5;x<30;x+=7)P.rect(x,4,1,22,'#6b4a20');P.box(4,0,4,5,'#6b4a20',1);P.box(24,0,4,5,'#6b4a20',1);P.rect(1,26,30,2,'#4b2e16')});
 icon('p_barrel',32,32,P=>{P.box(7,4,18,25,'#48e070',5);P.rect(7,9,18,2,'#c9ccd6');P.rect(7,22,18,2,'#c9ccd6');P.tri(12,19,20,19,16,12,'#ffd400');P.rect(15,14,2,3,INK);P.set(15,18,INK);P.rect(10,5,4,2,'#a8ffc0')});
 icon('p_terminal',32,32,P=>{P.box(4,3,24,20,'#5c6570',2);P.rect(7,6,18,12,'#06280f');for(let y=8;y<17;y+=3)P.rect(9,y,8+((y*5)%7),1,'#48e070');P.box(3,22,26,7,'#3a3e4a',1);for(let x=5;x<27;x+=3)P.rect(x,24,2,1,'#9aa4b8')})}
propArt();

// ---- v0.3 bosses (128x128 native = 64 logical, same pipeline as Fat Coty: vector paint -> alpha threshold -> auto shade -> ink) ----
// frames per boss: i0 i1 (idle), a (attack), x (special), s (stunned / staggered)
function bossHD(name,paint,o,post){const c=mkc(128,128),g=c.getContext('2d');paint(g,o);const id=g.getImageData(0,0,128,128),u=new Uint32Array(id.data.buffer),P=new PB(128,128);
 for(let i=0;i<u.length;i++)P.d[i]=(u[i]>>>24)<110?0:(u[i]|0xff000000)>>>0;autoShade(P);if(post)post(P,o);P.outline(INK);return P.reg(name)}
const _P=(g,pts,col)=>{g.fillStyle=col;g.beginPath();g.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.closePath();g.fill()};
function cotyFace(g,cx,cy,r,o){// shared Coty head: skin, FAT-style cap, gold shades
 _E(g,cx,cy,r,r*.92,o.skin||'#f2c8a8');_E(g,cx-r+1,cy+3,3,4,'#e8b896');_E(g,cx+r-1,cy+3,3,4,'#e8b896');
 _E(g,cx,cy-r*.45,r*.95,r*.55,'#13204a');g.fillStyle='#13204a';g.fillRect(cx-r*.95,cy-r*.5,r*1.9,r*.35);_RR(g,cx-r*1.05,cy-r*.22,r*2.2,5,2,'#0a1430');
 g.fillStyle='#111';g.fillRect(cx-r*.8,cy+1,r*1.6,2);_RR(g,cx-r*.8,cy,r*.72,9,3,'#d8ab59');_RR(g,cx+r*.08,cy,r*.72,9,3,'#d8ab59');g.fillStyle='#ffffffaa';g.fillRect(cx-r*.65,cy+2,5,2);g.fillRect(cx+r*.22,cy+2,5,2)}
// TRIGGERED COTY: red-faced, steaming, fists up, hovering on a glitch cloud
function trigPaint(g,o){const m=o.m,f=o.f||0,b=f?1:0;
 for(let i=0;i<6;i++)_E(g,30+i*14,112+((i+f)%2)*2,11,6,i%2?'#ff2bd6':'#7a2cff');
 _E(g,64,86+b,31,24,'#d81830');_E(g,64,92+b,20,13,'#ff4050');_RR(g,46,100,36,8,3,'#a01020');
 const up=m=='a'||m=='x';for(const s of[-1,1]){const ax=64+s*30,ay=up?52:84;_LN(g,[64+s*22,78+b,ax,ay],'#d81830',10);_E(g,ax,ay,7,7,'#f2c8a8')}
 cotyFace(g,64,48+b,22,{skin:m=='s'?'#f2c8a8':'#ff9a8a'});_E(g,48,60+b,5,3,'#ff5060');_E(g,80,60+b,5,3,'#ff5060');
 if(m=='s'){_E(g,64,64+b,4,3,'#111')}else if(m=='a'||m=='x'){_E(g,64,64+b,8,6,'#111');g.fillStyle='#fff';g.fillRect(57,59+b,14,3)}else{g.fillStyle='#111';g.fillRect(55,63+b,18,3);g.fillStyle='#fff';for(let x=56;x<72;x+=4)g.fillRect(x,63+b,2,2)}
 _LN(g,[47,42+b,59,47+b],'#111',3);_LN(g,[81,42+b,69,47+b],'#111',3);
 for(const s of[-1,1])for(let k=0;k<3;k++)_E(g,64+s*(30+k*7+f*2),40-k*6-f*2,4+k,4+k,k%2?'#e8eef8':'#ffffff')}
// YELLOW BLANKEY: a quilted blanket ghost with a cape that spreads to wrap
function blankPaint(g,o){const m=o.m,f=o.f||0;const w=m=='x'?40:m=='a'?36:32;
 if(m=='a'||m=='x'){_P(g,[64,30,4,64+f*3,18,104,40,90],'#e0b000');_P(g,[64,30,124,64+f*3,110,104,88,90],'#e0b000')}
 g.fillStyle='#ffd400';g.beginPath();g.moveTo(64-w,108);g.lineTo(64-w,52);g.quadraticCurveTo(64-w,14,64,14);g.quadraticCurveTo(64+w,14,64+w,52);g.lineTo(64+w,108);
 for(let i=0;i<=6;i++){const x=64+w-i*(2*w/6);g.quadraticCurveTo(x-w/12,(i+f)%2?118:104,x-w/6,108)}g.closePath();g.fill();
 g.strokeStyle='#c89a00';g.lineWidth=1.5;g.setLineDash([3,3]);for(let x=64-w+12;x<64+w;x+=16){g.beginPath();g.moveTo(x,30);g.lineTo(x,104);g.stroke()}for(let y=44;y<104;y+=16){g.beginPath();g.moveTo(64-w+4,y);g.lineTo(64+w-4,y);g.stroke()}g.setLineDash([]);
 const ey=m=='s'?50:46;for(const s of[-1,1]){_E(g,64+s*13,ey,7,m=='i'?4:9,'#1a1020');_E(g,64+s*13-2,ey-2,2,2,'#ffffff');if(m=='i')_RR(g,64+s*13-8,ey-6,16,4,2,'#ffd400')}
 if(m=='a'||m=='x'){_E(g,64,66,9,6,'#1a1020');g.fillStyle='#ff6a90';g.fillRect(60,68,8,3)}else _LN(g,[56,64,64,68,72,64],'#1a1020',2);
 _E(g,44,58,5,3,'#ffb0a0');_E(g,84,58,5,3,'#ffb0a0')}
// TOASTY COTY: a giant chrome toaster wearing Coty's cap + shades; toast pops on attack, coils glow
function toastyPaint(g,o){const m=o.m,f=o.f||0,pop=m=='a'?-22:m=='x'?-10:-4-f;
 for(const x of[40,74]){_RR(g,x,30+pop,22,30,6,'#e0a050');_RR(g,x+3,34+pop,16,22,4,'#f6d36b')}
 _RR(g,18,40,92,66,16,m=='x'?'#d8a0a0':'#c9d2dc');g.fillStyle='#eef4fa';g.fillRect(26,44,76,4);g.fillStyle='#1a1a22';g.fillRect(36,40,26,6);g.fillRect(70,40,26,6);
 _RR(g,108,56,10,22,3,'#5c6570');_RR(g,114,58,10,8,2,'#ff2045');
 _E(g,64,26+pop*.2,24,9,'#13204a');g.fillStyle='#13204a';g.fillRect(40,24+pop*.2,48,6);_RR(g,34,30+pop*.2,58,5,2,'#0a1430');
 g.fillStyle='#111';g.fillRect(34,58,60,3);_RR(g,34,56,28,13,4,'#d8ab59');_RR(g,66,56,28,13,4,'#d8ab59');g.fillStyle='#ffffffaa';g.fillRect(38,59,8,3);g.fillRect(70,59,8,3);
 if(m=='a'||m=='x'){_RR(g,48,76,32,10,4,'#111');g.fillStyle='#fff';g.fillRect(50,77,28,3)}else if(m=='s'){_E(g,64,80,5,4,'#111')}else{g.fillStyle='#111';g.fillRect(50,79,28,3)}
 g.fillStyle='#2a1410';g.fillRect(28,90,72,10);for(let x=30;x<98;x+=6){g.fillStyle=(x/6+f)%2?'#ff8a00':'#ff3a00';g.fillRect(x,92,4,6)}
 for(const x of[28,92]){_RR(g,x,104,10,10,3,'#3a3e4a')}}
// INSIDER NO THREAT: a firewall with a padlock-shield face (security parody), red alert when attacking
function insiderPaint(g,o){const m=o.m,f=o.f||0;const al=m=='a'||m=='x';
 for(let y=28;y<112;y+=10)for(let x=10+((y/10)%2)*9;x<118;x+=18){g.fillStyle=((x+y+f*10)%3)?(al?'#c8301a':'#b8502a'):(al?'#ff5a2a':'#d8703a');g.fillRect(x,y,16,8)}
 for(let x=14;x<118;x+=20)_P(g,[x,28,x+8,28,x+4,16-((x/20+f)%2)*6],al?'#ff2045':'#ff8a00');
 _P(g,[64,36,92,46,90,78,64,98,38,78,36,46],'#1e2a55');_P(g,[64,42,86,50,84,76,64,92,44,76,42,50],al?'#3a0a14':'#3a4f9a');
 _RR(g,52,58,24,20,3,'#ffd400');g.strokeStyle='#ffd400';g.lineWidth=4;g.beginPath();g.arc(64,58,8,Math.PI,0);g.stroke();
 _E(g,64,66,4,4,'#111');g.fillStyle='#111';g.fillRect(62,66,4,7);if(al){_E(g,64,66,2.2,2.2,'#ff2045')}else _E(g,64,66,1.5,1.5,'#00f0ff');
 _RR(g,98,8,18,10,3,'#c9ccd6');_E(g,101,13,3,3,m=='s'?'#333':'#ff2045');_LN(g,[107,18,107,28],'#5c6570',2)}
function insiderPost(P,o){P.text('NO THREAT',64-26,100,'#ffffff');if(o.m=='x'||o.m=='a'){P.tear(40,3,o.f?3:-3);P.tear(84,2,o.f?-2:2)}}
function trigPost(P,o){P.text('MAD',64-8,86,'#ffd400');if(o.m=='x')P.tear(50,4,4),P.tear(90,3,-3)}
function toastyPost(P,o){P.text('TOASTY',64-17,48,'#3a3e4a')}
function buildV3Bosses(){const defs={trig:[trigPaint,trigPost],blank:[blankPaint,null],toasty:[toastyPaint,toastyPost],insider:[insiderPaint,insiderPost]};
 for(const id in defs){const[pf,po]=defs[id];bossHD(id+'_i0',pf,{m:'i',f:0},po);bossHD(id+'_i1',pf,{m:'i',f:1},po);bossHD(id+'_a',pf,{m:'a',f:0},po);bossHD(id+'_a1',pf,{m:'a',f:1},po);
  bossHD(id+'_x',pf,{m:'x',f:0},po);bossHD(id+'_x1',pf,{m:'x',f:1},po);bossHD(id+'_s',pf,{m:'s',f:0},po)}}
buildV3Bosses();

// ---- v0.4 data ("BRO-FORCE" pass): destructible terrain, kegs + batteries, caged Skullz, bomber + heavy enemies, hero specials, flags, hero intros ----
// enemies: FUSE BUN (lights its fuse on sight and sprints at you) + HEAVY LOAF (spins up a crumb cannon that chews through cover)
Object.assign(ENEMIES,{
 bomber:{name:'FUSE BUN',hp:7,spd:.7,r:5,spr:'bomber',ai:'bomb',w:2,fl:[1,2,3,4],lines:'bomb'},
 heavy:{name:'HEAVY LOAF',hp:34,spd:.32,r:7,spr:'heavy',ai:'heavy',w:1,fl:[2,3,4],lines:'heavy'},
});
Object.assign(CALLOUTS,{
 bomb:{spot:['YOLO!','HOLD MY SODA!','FOR THE ALGORITHM!','FREE HUGS!','WHEEEE!'],down:['HE WAS SO YOUNG!','POP GOES THE BUN!'],flank:[],cover:[],reload:[],roll:['MISSED HIM!']},
 heavy:{spot:['FRESH OUT THE OVEN!','CARBS LOADED!','KNEAD MORE DAKKA!','TIME TO RISE!'],down:['WHO TOASTED THE LOAF?!','BREAD DOWN!'],flank:[],cover:[],reload:['OVEN COOLING!','RELOADING DOUGH!'],roll:['STOP ROLLING!']}});
const PANIC_LINES=['AAAH!','HOT HOT HOT!','NOPE NOPE!','RUN!','NOT THE KEG!','I QUIT!','MOMMY!'];
// explosive set dressing: BUTTER KEG (floors 1/3, big greasy fireball) + GLITCH BATTERY (floors 2/4, arcs to nearby enemies). Chain into each other.
Object.assign(PROPS,{bkeg:{hp:6,name:'BUTTER KEG'},batt:{hp:6,name:'GLITCH BATTERY'},cage:{hp:9,name:'SKULL CAGE'}});
const KEGS={barrel:{r:32,dmg:14,col:'#48e070'},bkeg:{r:42,dmg:18,col:'#ffd400'},batt:{r:36,dmg:15,col:'#00f0ff'}};
const isKeg=p=>!!KEGS[p.k];
// destructible terrain blocks (interior walls only; the outer room wall + doors are never destructible)
const TERRAIN={brick:{hp:12},rubble:{hp:6}};
// hero specials (R / C / right-click / touch SPECIAL), cooldown in frames
const SPECIALS={
 toasty:{name:'TOAST AIRSTRIKE',short:'STRIKE',cd:540,d:'Calls in a rain of exploding toast on the nearest enemies'},
 butter:{name:'BUTTER SLIDE',short:'SLIDE',cd:420,d:'Invincible butter slide that ends in a ground-pound shockwave'},
 glitch:{name:'TELEPORT GLITCH',short:'GLITCH',cd:300,d:'Blink through cover; your old position glitches out and explodes'},
 pyrite:{name:'GOLD GRENADE',short:'NADE',cd:420,d:'Lobbed bouncing grenade; anything it kills drops gold'},
};
for(const k in SPECIALS)if(HEROES[k])HEROES[k].desc+=' SPECIAL: '+SPECIALS[k].name+'.';
// over-the-top hero intro cards (freeze-frame when a run starts / on a bro swap)
const HERO_INTRO={toasty:{title:'THE TOASTINATOR',line:"I'LL BE TOAST."},butter:{title:'SIR SPREADS-A-LOT',line:'BUTTER THAN EVER.'},
 glitch:{title:'THE GLITCHER',line:'LAG IS A STATE OF MIND.'},pyrite:{title:'PYRITE OF THE CRYPT',line:'ALL THAT GLITTERS IS ME.'}};
QUIPS.push('RESCUE THE SKULLZ.','NEVER LEAVE A SKULL BEHIND.','IF IT GLOWS, SHOOT IT. FROM FAR AWAY.');

// ---- v0.4 art (all procedural HD): Fuse Bun + Heavy Loaf, butter keg + glitch battery, skull cage, terrain blocks, checkpoint flag, special FX ----
function v4Art(){
 // FUSE BUN: round toasted bun on tiny legs, angry eyes, a fuse on top (frame 2 = sprinting, fuse lit)
 for(let f=0;f<3;f++){const P=new PBX(28,30);const l=f==1?1:0,run=f==2;P.box(8+l,22,4,6,'#5a3a18',1);P.box(16-l,22,4,6,'#5a3a18',1);
  P.ell(14,15,11,9,'#d88a2a');P.ell(14,12,9,5,'#e8a848',{flat:1});for(const[x,y]of[[9,10],[14,9],[19,11],[12,13]])P.rect(x,y,2,1,'#fff2c0');
  P.rect(8,15,4,3,INK);P.rect(16,15,4,3,INK);P.set(9,15,run?'#ff2045':'#ffffff');P.set(17,15,run?'#ff2045':'#ffffff');P.line(7,13,12,15,INK);P.line(21,13,16,15,INK);
  P.rect(11,20,6,run?3:1,INK);P.line(14,6,15,1,'#3a3e4a',2);if(run){P.rect(14,0,3,2,'#ffd400');P.set(15,0,'#ffffff')}P.outline(INK);P.reg('e_bomber_'+f)}
 // HEAVY LOAF: big bread-loaf brute with a crumb cannon (frame 2 = firing, muzzle glow)
 for(let f=0;f<3;f++){const P=new PBX(40,36);const o=f==1?1:-1,fire=f==2;P.box(11+o,27,6,7,'#4a2e16',1);P.box(22-o,27,6,7,'#4a2e16',1);
  P.box(5,6,28,23,'#c8862a',8);P.box(7,4,24,8,'#e0a050',5);for(const x of[11,18,25])P.line(x,6,x+3,10,'#8a5a2b',1);
  P.rect(11,14,6,3,INK);P.rect(21,14,6,3,INK);P.rect(12,14,2,1,'#ff2045');P.rect(22,14,2,1,'#ff2045');P.line(10,12,17,14,INK,1);P.line(28,12,21,14,INK,1);P.rect(14,21,10,2,INK);
  P.box(18,19,20,7,'#5c6570',2);P.rect(20,20,16,1,'#c9ccd6');for(let i=0;i<3;i++)P.rect(34,20+i*2,5,1,'#3a3e4a');if(fire){P.rect(38,19,2,6,'#ffd400');P.set(39,22,'#ffffff')}
  P.outline(INK);P.reg('e_heavy_'+f)}
 // kegs: BUTTER KEG (yellow, a butter pat logo) + GLITCH BATTERY (cyan cells, +/- caps)
 icon('p_bkeg',32,32,P=>{P.box(6,4,20,25,'#e0b030',5);P.rect(6,8,20,2,'#8a5a12');P.rect(6,23,20,2,'#8a5a12');P.box(10,12,12,8,'#fff2a8',2);P.rect(12,14,8,3,'#f6d36b');P.rect(9,5,5,2,'#fff6d8');P.text('B',13,13,'#c8862a')});
 icon('p_batt',32,32,P=>{P.box(7,6,18,23,'#2a3040',3);P.rect(12,2,8,5,'#c9ccd6');for(let i=0;i<4;i++)P.rect(10,10+i*4,12,3,i<3?'#00f0ff':'#ff2bd6');P.rect(9,7,3,1,'#9be7ff');P.text('+',13,0,'#ffd400')});
 // skull cage: floor plate + bars drawn as two layers so the prisoner Skull sits between them
 icon('p_cage_b',32,40,P=>{P.box(2,32,28,7,'#3a3e4a',2);P.rect(3,33,26,1,'#9aa4b0')});
 {const P=new PBX(32,40);for(let x=3;x<30;x+=6){P.rect(x,5,1,28,'#e0e6f0');P.rect(x+1,5,1,28,'#5c6570')}P.box(1,1,30,5,'#7a8290',2);P.rect(2,2,28,1,'#c9ccd6');P.rect(1,0,30,1,INK);P.rect(0,1,1,5,INK);P.rect(31,1,1,5,INK);P.rect(1,6,30,1,INK);
  P.box(13,24,7,6,'#ffd400',1);P.rect(16,26,1,2,INK);P.rect(14,22,1,3,'#c9ccd6');P.rect(18,22,1,3,'#c9ccd6');P.reg('p_cage')}
 // checkpoint flag: pole + 3 flutter frames (grey "lowered" + gold "raised" variants) with a skull emblem
 {const P=new PBX(8,56);P.rect(3,4,2,50,'#c9ccd6');P.rect(3,4,1,50,'#ffffff');P.ell(4,3,3,3,'#ffd400');P.box(0,52,8,4,'#5c6570',1);P.outline(INK);P.reg('flag_pole')}
 for(const[pre,c1,c2,sk]of[['flagd_','#6a7078','#4a5058','#9aa4b0'],['flag_','#ff2bd6','#ffd400','#ffffff']])for(let f=0;f<3;f++){const P=new PBX(30,20);
  for(let x=0;x<28;x++){const wv=Math.round(Math.sin(x*.35+f*2.1)*1.5*(x/28));for(let y=1;y<17;y++)P.set(x+1,y+wv,y<9?c1:c2)}
  for(const[x,y,w,h]of[[10,5,8,2],[9,7,10,5],[10,12,8,2]])P.rect(x,y+Math.round(Math.sin(14*.35+f*2.1)*.8),w,h,sk);P.rect(11,8,2,2,INK);P.rect(15,8,2,2,INK);P.outline(INK);P.reg(pre+f)}
 // special FX sprites: falling toast slice, gold grenade, the toaster "jet" that drops the strike
 icon('v4_toast',20,20,P=>{P.box(2,4,16,14,'#e0a050',4);P.box(4,6,12,10,'#f6d36b',3);P.rect(6,8,8,1,'#c8862a');P.rect(6,12,8,1,'#c8862a')});
 icon('v4_nade',14,16,P=>{P.ell(7,10,5.5,5.5,'#ffd400');P.rect(5,2,4,4,'#c8862a');P.rect(8,1,4,2,'#c9ccd6');P.set(5,9,'#fff6d8');P.set(6,8,'#fff6d8')});
 icon('v4_jet',56,22,P=>{P.box(10,5,34,13,'#c9ccd6',5);P.rect(14,6,26,2,'#eef4fa');P.rect(18,3,6,3,'#e0a050');P.rect(28,3,6,3,'#e0a050');P.tri(4,10,12,6,12,16,'#9aa4b0');P.tri(44,11,54,4,50,12,'#ff2045');P.tri(20,17,36,17,26,21,'#9aa4b0');P.rect(40,9,3,3,'#00f0ff')});
 icon('v4_life',12,12,P=>{P.ell(6,5,5,4.5,'#f4f1e8');P.rect(3,8,6,3,'#f4f1e8');P.rect(3,4,2,2,INK);P.rect(7,4,2,2,INK);P.set(5,9,INK);P.set(7,9,INK)});
}
v4Art();
// terrain blocks: per-theme brick + rubble with 3 damage stages, built lazily the first time a theme shows up
function terrSpr(theme,k,stage){const name='t_'+theme+'_'+k+'_'+stage;if(SPR[name])return name;const T=THEMES[theme]||THEMES[1];const P=new PBX(32,36);const R=RNG(hash(name));
 const c1=k=='rubble'?mix(T.brick,'#6a6258',.45):T.brick,c2=k=='rubble'?mix(T.brick2,'#4a443c',.45):T.brick2,hi=T.brickHi;
 const top=mix(mix(c1,k=='rubble'?'#8a8478':'#a08a70',.5),hi,.35),front=mix(mix(c2,'#5a5248',.4),'#000',.2);P.box(0,22,32,14,front,2,{notop:1});for(let x=(k=='brick'?0:4);x<32;x+=k=='brick'?8:11)P.rect(x,24,1,10,mix(front,'#000',.35));P.rect(0,22,32,1,mix(front,'#000',.5));
 P.box(0,0,32,23,top,3);if(k=='brick'){for(let r=0;r<3;r++){const y=1+r*7;for(let x=(r%2)*8-8;x<32;x+=16){const a=Math.max(1,x+1),b=Math.min(31,x+15);if(b<=a)continue;P.rect(a,y,b-a,6,R()<.5?top:mix(top,c2,.35));P.rect(a,y,b-a,1,mix(top,'#ffffff',.25))}P.rect(1,y+6,30,1,mix(c2,'#000',.45))}}
 else{P.rect(1,1,30,21,mix(top,c2,.4));for(let i=0;i<8;i++){const ex=4+R.int(24),ey=4+R.int(15),rr=2.5+R()*3;P.ell(ex,ey,rr,rr*.8,R()<.5?top:mix(top,'#ffffff',.15))}}
 P.rect(1,0,30,1,mix(hi,'#ffffff',.35));
 for(let s=0;s<stage;s++){let x=6+R.int(20),y=3+R.int(8);for(let i=0;i<9+s*4;i++){P.set(x,y,'#000000');P.set(x+1,y,mix(c1,'#000',.6));x+=R.int(3)-1;y+=R.chance(.7)?1:0}for(let i=0;i<4;i++)P.rect(R.int(30),R.int(26),2,2,mix(c2,'#000',.55))}
 P.outline(INK);P.reg(name);return name}
{const _ef=enemyFrame;enemyFrame=function(e){const t=GS.t+((e.x*7+e.y*3)|0);if(e.t=='bomber')return 'e_bomber_'+(e.fuse>0?((t>>2)%2?2:(t>>3)%2):((t>>3)%2));
 if(e.t=='heavy')return 'e_heavy_'+(e.fireN>0&&GS.t%4<2?2:(e.spin>0?0:(t>>4)%2));return _ef(e)}}

// ---- v0.4.1 data: breakable obstacle HP (2-3 normal shots for every hero), furniture kinds, held-gun catalogue ----
// Hero shot damage: toasty 3.5, butter 5, glitch 2.4, pyrite 3. HP 7 => 2, 2, 3, 3 shots respectively.
const FURN_HP=7;
const OBSTACLE_KS=new Set(['crate','vend','screen','table','tomb','tv','urn','skulls','pillow','toaster']);
function isObstacle(p){return p&&(p.furn||OBSTACLE_KS.has(p.k))}
function furnKind(R,x,y,v,theme){const h=hash(R.seed+':'+((x+1)*TILE)+','+((y+1)*TILE))%100;
 if(v==1&&theme==3&&h<70)return'pillow';if(v==2&&theme==4&&h<60)return'toaster';
 if(v==1&&h<62)return'skulls';if(v==1)return'urn';if(v==2&&h<(theme==2?40:66))return'tomb';return'tv'}
Object.assign(PROPS,{crate:{hp:7,name:'CRATE'},vend:{hp:7,name:'VENDING MACHINE'},screen:{hp:7,name:'MONITOR'},table:{hp:7,name:'TABLE'}});
// held guns: sprite points right; gx,gy = grip in logical px from sprite top-left; mx,my = muzzle tip
const GUNS={
 toasty:{spr:'g_toasty',gx:2,gy:4.5,mx:11.5,my:3.5,name:'TOASTER BLASTER'},
 butter:{spr:'g_butter',gx:2,gy:5,mx:12,my:3.5,name:'BUTTER CANNON'},
 glitch:{spr:'g_glitch',gx:1.5,gy:3.5,mx:11,my:3,name:'GLITCH PISTOL'},
 pyrite:{spr:'g_pyrite',gx:2,gy:4,mx:11.5,my:3,name:'GOLD REVOLVER'},
 toastgun:{spr:'g_toastgun',gx:2.5,gy:5,mx:13,my:4,name:'TOAST CANNON'},
 beam:{spr:'g_beam',gx:2,gy:3.5,mx:13.5,my:3,name:'GLITCH RAY'},
 crumbler:{spr:'g_crumbler',gx:2.5,gy:5,mx:12.5,my:4,name:'CRUMB LAUNCHER'},
 bagel:{spr:'g_bagel',gx:2,gy:4.5,mx:11.5,my:4,name:'BAGEL BOOMERANG'}
};
function gunId(P){return P&&P.wpn&&GUNS[P.wpn]?P.wpn:(P&&P.hero&&GUNS[P.hero]?P.hero:'toasty')}
function gunOf(P){return GUNS[gunId(P)]}

// ---- v0.4.1 art: held guns (point right, grip on the left) + crack overlays for damaged props ----
// Painted at native px (HD=2); icon() outlines and registers at logical size = native/2.
const GI=(k,w,h,fn)=>icon('g_'+k,w,h,fn);
// MR. TOASTY — toaster blaster: silver toaster body, gold toast in the slot, barrel up front, navy grip
GI('toasty',24,12,P=>{
 P.box(1,6,5,6,'#1e2a55',1);P.rect(2,7,3,1,'#3a4f9a'); // grip
 P.box(5,2,13,9,'#c9ccd6',2);P.rect(6,3,11,1,'#f4f1e8');P.rect(6,9,11,1,'#7a8088');
 P.rect(8,1,8,3,'#e0a050');P.rect(9,1,6,2,'#ffd400');P.rect(10,1,2,1,'#fff2a8'); // toast popping out
 P.box(17,3,6,7,'#5c6570',1);P.rect(18,5,5,3,'#1a1a22');P.rect(20,6,3,1,'#ffb040'); // muzzle slot
 P.rect(7,5,2,2,'#ffd400'); // Toasty badge
});
// BUTTERED SKULL — chunky butter cannon: fat teal body, a stick of butter as the barrel
GI('butter',26,14,P=>{
 P.box(1,7,6,7,'#086f72',1);P.rect(2,8,4,2,'#0b9191');
 P.box(6,2,13,11,'#0b9191',3);P.rect(8,3,9,2,'#14b0b0');
 P.box(16,4,9,7,'#f6d36b',2);P.rect(17,5,7,1,'#fff6d8');P.rect(17,8,7,1,'#c8862a'); // butter stick barrel
 P.rect(23,6,3,3,'#fffbe8');P.set(24,7,'#ffd400');
 for(const x of[8,11,14])P.rect(x,7,1,3,'#f6d36b'); // drips
});
// GLITCH SKULL — slim RGB pistol, magenta/cyan split, glitchy pixels
GI('glitch',24,10,P=>{
 P.box(0,4,5,6,'#3b1a70',1);P.rect(1,5,3,1,'#7a2cff');
 P.box(4,2,12,7,'#7a2cff',2);P.rect(5,3,10,1,'#ff2bd6');P.rect(5,6,10,1,'#00f0ff');
 P.rect(15,3,8,5,'#1a1030');P.rect(16,4,7,3,'#00f0ff');P.set(22,5,'#ffffff');
 P.rect(8,1,3,1,'#ff2bd6');P.rect(18,2,2,1,'#00f0ff');P.set(20,8,'#ff2bd6');
});
// PYRITE — gold revolver with a green-gem cylinder and a curved grip
GI('pyrite',24,12,P=>{
 P.box(1,6,6,6,'#8a5a12',2);P.rect(2,7,4,2,'#c8862a');
 P.box(6,3,8,7,'#e0a82e',2);P.ell(10,6,3.4,3.4,'#c8862a'); // cylinder
 for(const a of[0,1,2,3,4]){const t=a*1.256;P.set(10+Math.cos(t)*2,6+Math.sin(t)*2,'#48e070')}
 P.box(13,4,10,5,'#e0a82e',1);P.rect(21,5,3,3,'#fff2a8');P.rect(14,2,3,3,'#c8862a'); // barrel + hammer
 P.set(22,6,'#48e070');
});
// TOAST CANNON pickup: longer grey cannon with a row of toast slices
GI('toastgun',28,14,P=>{
 P.box(1,7,6,7,'#6b4a20',1);
 P.box(6,4,16,8,'#5c6570',2);P.rect(7,5,14,2,'#9aa4b0');
 for(const x of[8,13,18])P.box(x,1,4,5,'#e0a050',1);
 P.box(21,5,6,6,'#3a3e4a',1);P.rect(23,7,4,2,'#ffb040');
});
// GLITCH RAY: long thin violet barrel, cyan emitter
GI('beam',28,10,P=>{
 P.box(1,4,5,6,'#3b1a70',1);
 P.box(5,3,14,5,'#7a2cff',2);P.rect(6,4,12,1,'#ff2bd6');
 P.rect(18,3,9,5,'#00f0ff');P.rect(24,4,4,3,'#ffffff');P.set(27,5,'#ff2bd6');
});
// CRUMB LAUNCHER: stubby orange grenade launcher
GI('crumbler',26,14,P=>{
 P.box(1,7,6,7,'#6b4a20',1);
 P.box(6,3,13,10,'#c8502a',3);P.ell(12,8,3,3,'#ffd400');
 P.box(17,5,8,6,'#5c6570',1);P.rect(22,7,3,2,'#ff8a00');
});
// BAGEL BOOMERANG: a bagel disc on a short gold launcher
GI('bagel',24,14,P=>{
 P.box(1,6,6,7,'#8a5a2b',1);
 P.box(6,5,8,6,'#c8862a',2);
 P.ell(17,7,6.5,6,'#d8a050');P.ell(17,7,2.4,2.2,'#000000',{flat:1});
 for(const[x,y]of[[14,4],[19,4],[21,8],[14,10]])P.set(x,y,'#f4f1e8');
});
// crack overlays (logical 16x16, painted native 32x32) — stage 1 hairline, stage 2 deep shatter
icon('crack1',32,32,P=>{P.line(8,4,14,16,'#0b0a0f');P.line(14,16,10,26,'#0b0a0f');P.line(14,16,22,20,'#0b0a0f');P.line(6,12,8,14,'#0b0a0f')});
icon('crack2',32,32,P=>{P.line(4,6,16,14,'#0b0a0f',2);P.line(16,14,12,28,'#0b0a0f',2);P.line(16,14,26,10,'#0b0a0f');P.line(16,14,28,22,'#0b0a0f');
 P.line(8,20,16,14,'#0b0a0f');P.rect(14,12,3,3,'#1a1420');P.line(20,6,22,12,'#0b0a0f')});

// ---- v0.5 data: pits, traps, Coty's skull-collection mini-bosses, Hover Crumbs, Void Crumb skin ----
const PIT=3; // reserved (pits live in r.pits, not r.grid, so they stay walkable-into)
const TRAP_KS=['spike','turret','slick','zap','plate','wheel'];
Object.assign(ITEMS,{
 hover:{name:'HOVER CRUMBS',d:'Walk on pits and ignore traps',fx:P=>P.hover=(P.hover||0)+1,relic:40}
});
// Mini-bosses are Coty's real skull collection (parody names, no outside-IP references).
// One is picked per floor from that floor's pool. THE CHROME SCREAMER is guaranteed once per run on floor 3 or 4.
const MINIS={
 cyborg:{name:'RED-EYE CHROME',sub:'HALF AND HALF',hp:100,col:'#ff4a1a',intro:'LOOK INTO THE LIGHT.',die:'SIGNAL LOST.',r:14,pats:['laser','swap']},
 stogie:{name:'RED STOGIE',sub:'LIGHTS UP',hp:108,col:'#ff2045',intro:'GOT A LIGHT?',die:'PUT OUT.',r:14,pats:['rings','stomp']},
 hive:{name:'HEXCOMB',sub:'BUSY BODY',hp:96,col:'#c080c0',intro:'BUZZ OFF.',die:'HIVE COLLAPSED.',r:14,pats:['bees','grid']},
 facet:{name:'BLACK CUT',sub:'SHARP EDGES',hp:114,col:'#7a2cff',intro:'MIND THE FACETS.',die:'CRACKED.',r:13,pats:['burst','volley']},
 pyrite:{name:'PYRITE KING',sub:'ALL THAT GLITTERS',hp:140,col:'#ffd400',intro:'FOOLS RUSH IN.',die:'TARNISHED.',r:16,pats:['coins','spikes'],armor:1},
 flame:{name:'SILVER BLAZE',sub:'HEADS ON FIRE',hp:120,col:'#ff8a00',intro:'STAY CRISPY.',die:'BURNT OUT.',r:14,pats:['trail','wave']},
 poly:{name:'THE LOW-POLY FIVE',sub:'FIVE SIDES, ONE FIGHT',hp:64,col:'#9be7ff',intro:'PICK A FACE.',die:'MESH DELETED.',r:11,pats:['orbit','prism'],group:1},
 winged:{name:'GILDED WINGS',sub:'NEVER GROUNDED',hp:132,col:'#ffd400',intro:"DON'T LOOK UP.",die:'CLIPPED.',r:15,pats:['feathers','dive'],fly:1},
 totem:{name:'NO-EVIL TOTEM',sub:'SEE, HEAR, SPEAK',hp:54,col:'#e0b0e0',intro:'WE SAW NOTHING.',die:'WISE ENOUGH.',r:16,pats:['curse','shots'],heads:3},
 mirror:{name:'BLACK MIRROR',sub:"DON'T LOOK DIRECTLY",hp:128,col:'#c080ff',intro:'SHINE ON.',die:'DULLED.',r:14,pats:['reflect','volley'],shiny:1},
 scream:{name:'THE CHROME SCREAMER',sub:'OPEN WIDE',hp:156,col:'#ff2bd6',intro:'AHHHHHHHHHH.',die:'VOICE CRACKED.',r:16,pats:['scream','spit','chomp'],star:1},
 quartz:{name:'THE QUARTZ KING',sub:'CROWN OF POINTS',hp:134,col:'#ffb0e0',intro:'ALL HAIL THE POINTS.',die:'CROWNLESS.',r:15,pats:['shards','pillars']}
};
const MINI_IDS=Object.keys(MINIS);
// 2-3 per floor. 'scream' is forced onto floor 3 or 4 once per run (see pickMiniRoom).
const MINI_POOL={1:['cyborg','stogie','hive'],2:['facet','pyrite','quartz'],3:['totem','poly','quartz'],4:['winged','mirror','flame']};

// Hand-made pit layouts (13x7). 'o' = pit, '.' = floor. Door lanes stay clear (applyLayout enforces it).
const PIT_LAYOUTS={
 1:[
  ['.............','..oo.....oo..','..oo.....oo..','.............','..oo.....oo..','..oo.....oo..','.............'],
  ['.............','.............','...oo...oo...','.............','...oo...oo...','.............','.............'],
  ['.............','oo.........oo','oo.........oo','.............','oo.........oo','oo.........oo','.............']
 ],
 2:[
  ['.............','oooo.....oooo','.............','..oo.....oo..','.............','oooo.....oooo','.............'],
  ['.............','..oooooooo...','.............','.............','.............','...oooooooo..','.............'],
  ['.............','oo.........oo','.oo.......oo.','.............','..oo.....oo..','...oo...oo...','.............']
 ],
 3:[
  ['.............','oooo.....oooo','.o.........o.','.............','o...........o','oooo.....oooo','.............'],
  ['.............','ooo.......ooo','o...........o','.............','o...........o','ooo.......ooo','.............'],
  ['.............','..oooo.oooo..','.............','.....o.o.....','.............','..oooo.oooo..','.............']
 ],
 4:[
  ['.............','ooooooooooooo','.o.........o.','.............','o...........o','ooooooooooooo','.............'],
  ['.............','ooo.......ooo','ooo.......ooo','.............','ooo.......ooo','ooo.......ooo','.............'],
  ['.............','oooo.o.o.oooo','.............','...o.....o...','.............','oooo.o.o.oooo','.............']
 ]
};
const POLY_ROLES=['lead','black','peach','silver','dark'];
const POLY_HP={lead:70,black:28,peach:28,silver:28,dark:28};
const POLY_COL={lead:'#c0f0ff',black:'#3a2a58',peach:'#e0b090',silver:'#c0c8d8',dark:'#2a2040'};
Object.assign(ENEMIES,{
 bee:{name:'HEX BEE',hp:6,spd:1.15,r:4,spr:'bee',ai:'chase',fly:1,w:0,fl:[]},
 shardling:{name:'SHARD CUB',hp:8,spd:.75,r:4,spr:'shardling',ai:'chase',w:0,fl:[]},
 mini:{name:'MINI-BOSS',hp:1,spd:0,r:12,spr:'mini',ai:'chase',w:0,fl:[]}
});
SKINS.void={name:'VOID CRUMB',cost:0,d:'UNLOCKED BY DEFEATING EVERY MINI-BOSS. COSMETIC ONLY.',unlock:'minis'};
QUIPS.push('WATCH YOUR STEP.','IF IT GLOWS, DO NOT STAND ON IT.','ROLL THE GAPS. TRUST THE CRUMBS.','IF YOU HEAR THE SCREAM, YOU ARE ALREADY LATE.');

// ---- v0.5 art: Hover Crumbs, traps, and Coty's skull-collection mini-bosses (chrome / crystal / neon magenta) ----
II('hover',P=>{P.ell(12,16,9,4.5,'#3a2410',{flat:1,tone:1});for(const[x,y,r,c]of[[7,14,3,'#d88a2a'],[12,15,3.2,'#e0a050'],[17,14,2.8,'#f6d36b'],[10,11,2,'#c8862a']])P.ell(x,y,r,r*.8,c);
 P.ell(12,8,6,3,'#00f0ff',{flat:1,tone:2});P.rect(8,8,8,1,'#9be7ff');P.set(16,7,'#ffffff')});
function v5TrapArt(){
 icon('tr_spike_0',32,20,P=>{P.box(1,10,30,9,'#5c6570',2);P.rect(2,11,28,2,'#8a9098');for(const x of[5,11,17,23])P.box(x,12,4,5,'#3a3e4a',1)});
 icon('tr_spike_1',32,20,P=>{P.box(1,10,30,9,'#6a5040',2);P.rect(2,11,28,2,'#ff8a00');for(const x of[5,11,17,23]){P.box(x,6,4,11,'#c9ccd6',1);P.rect(x+1,6,2,2,'#ffd400')}});
 icon('tr_spike_2',32,24,P=>{P.box(1,14,30,9,'#5c6570',2);for(const x of[5,11,17,23]){P.tri(x,14,x+4,14,x+2,1,'#e8ecf0');P.rect(x+1,1,2,14,'#c9ccd6');P.set(x+2,1,'#ffd400')}});
 icon('tr_turret',28,24,P=>{P.box(0,4,10,16,'#6a7078',2);P.box(8,8,16,10,'#9aa4b0',3);P.rect(22,10,6,6,'#3a3e4a');P.ell(14,12,3,3,'#e0a050');P.rect(2,6,6,2,'#ff8a00')});
 icon('tr_slick',32,16,P=>{P.ell(16,9,14,6,'#f6d36b');P.ell(16,8,10,4,'#fff2a8',{flat:1,tone:3});P.rect(8,7,6,1,'#ffffff')});
 icon('tr_zap_0',32,32,P=>{P.box(2,2,28,28,'#1a1230',2);for(let i=4;i<28;i+=4)P.rect(i,4,2,24,'#2a1a48');P.rect(6,6,20,2,'#5a1f8a')});
 icon('tr_zap_1',32,32,P=>{P.box(2,2,28,28,'#00f0ff',2);P.rect(6,6,20,20,'#7a2cff');for(let i=0;i<8;i++)P.set(6+((i*7)%20),8+((i*5)%16),i%2?'#ffffff':'#ff2bd6');P.rect(14,4,4,24,'#9be7ff')});
 icon('tr_plate_0',32,16,P=>{P.box(2,3,28,11,'#4a4458',2);P.box(6,5,20,7,'#8a8494',2);P.rect(8,6,16,2,'#c9ccd6')});
 icon('tr_plate_1',32,16,P=>{P.box(2,3,28,11,'#3a2430',2);P.box(6,7,20,5,'#6a4050',1);P.rect(8,8,16,1,'#ff2045')});
 for(let f=0;f<3;f++){const P=new PBX(36,36);P.ell(18,18,16,16,'#e0a050');P.ell(18,18,12,12,'#f6d36b');
  const off=f*TAU/3;for(let i=0;i<6;i++){const a=off+i*TAU/6;P.rect(18+Math.cos(a)*8-1,18+Math.sin(a)*8-1,3,3,'#c8862a')}
  P.ell(18,18,4,4,'#8a5a2b');P.outline(INK);P.reg('tr_wheel_'+f)}
 icon('tr_crush_0',48,28,P=>{P.box(2,2,44,10,'#9aa4b0',3);P.rect(4,4,40,2,'#c9ccd6');for(let x=8;x<40;x+=8)P.rect(x,10,4,4,'#5c6570')});
 icon('tr_crush_1',48,28,P=>{P.box(2,8,44,10,'#c8502a',3);P.rect(4,10,40,2,'#ff8a00');for(let x=8;x<40;x+=8)P.rect(x,16,4,4,'#ffd400')});
 icon('tr_crush_2',48,28,P=>{P.box(2,16,44,10,'#9aa4b0',3);P.rect(2,14,44,3,'#ff8a00');P.rect(4,18,40,2,'#c9ccd6')});
 icon('e_bee_0',24,24,P=>{P.ell(12,13,8,6,'#ffd400');P.rect(8,10,8,6,'#0b0a0f');P.ell(12,13,7,5,'#ffd400');P.rect(10,9,2,8,INK);P.rect(14,9,2,8,INK);P.ell(8,8,5,3,'#e8ffff');P.ell(16,8,5,3,'#e8ffff');P.rect(6,12,2,2,INK);P.rect(16,12,2,2,INK)});
 icon('e_bee_1',24,24,P=>{P.ell(12,13,8,6,'#ffd400');P.rect(8,10,8,6,INK);P.ell(12,13,7,5,'#f6d36b');P.rect(10,9,2,8,INK);P.ell(7,7,6,2,'#e8ffff');P.ell(17,7,6,2,'#e8ffff')});
 icon('e_shardling_0',22,22,P=>{P.tri(11,2,20,18,2,18,'#4a2060');P.tri(11,4,16,16,6,16,'#7a2cff');P.set(9,10,'#e0b0ff')});
 icon('e_shardling_1',22,22,P=>{P.tri(11,3,19,17,3,17,'#5a1f8a');P.tri(11,5,15,15,7,15,'#c080ff')});
}
v5TrapArt();
// ---- mini-boss painter: canvas -> alpha threshold -> autoShade -> ink. Magenta/cyan rim light is painted in. ----
function miniHD(name,paint,o,W,H,post){W=W||96;H=H||96;const c=mkc(W,H),g=c.getContext('2d');paint(g,o||{});
 const id=g.getImageData(0,0,W,H),u=new Uint32Array(id.data.buffer),P=new PB(W,H);
 for(let i=0;i<u.length;i++)P.d[i]=(u[i]>>>24)<110?0:(u[i]|0xff000000)>>>0;autoShade(P);if(post)post(P,o||{});P.outline(INK);return P.reg(name)}
function v5Rim(g,x,y,rx,ry){_E(g,x-3,y,rx+3,ry+2,'#ff2bd6');_E(g,x+3,y,rx+3,ry+2,'#7a9aff')}
function v5Teeth(g,x,y,n,w,h,gap,col){for(let i=0;i<n;i++){_RR(g,x+i*(w+gap),y,w,h,1,col||'#e8e0f0');g.fillStyle='#ffffff';g.fillRect(x+i*(w+gap)+1,y+1,Math.max(1,w-2),2)}}
function v5Sockets(g,x,y,s,glow){_E(g,x-s*10,y,s*7,s*8,'#0a0810');_E(g,x+s*10,y,s*7,s*8,'#0a0810');if(glow){_E(g,x-s*10,y,s*3.5,s*4,glow);_E(g,x-s*11,y-s*2,s*1.4,s*1.2,'#ffffff')}
 else{_E(g,x-s*11,y-s*3,s*1.6,s*1.2,'#c080c0');_E(g,x+s*8,y-s*3,s*1.6,s*1.2,'#80a0e0')}}
function v5Nose(g,x,y,s){_E(g,x,y,s*4,s*5,'#0a0810')}
// -- RED-EYE CHROME: split gold-chrome / black, one burning orange eye --
function paintCyborg(g,o){const f=o.f||0,atk=o.m=='a',swap=o.m=='x',cx=48,cy=50;
 v5Rim(g,cx,cy,30,32);_E(g,cx,cy,28,30,'#1a1018');
 g.save();g.beginPath();g.rect(0,0,cx+1,96);g.clip();_E(g,cx,cy,28,30,swap?'#1a1018':'#c0a878');_E(g,cx-8,cy-10,12,10,swap?'#2a2030':'#f0e0b8');g.restore();
 g.save();g.beginPath();g.rect(cx,0,48,96);g.clip();_E(g,cx,cy,28,30,swap?'#c0a878':'#141018');_E(g,cx+10,cy-8,8,8,swap?'#f0e0b8':'#2a2038');g.restore();
 g.fillStyle='#ff2bd6';g.fillRect(cx-1,cy-22,2,48);
 v5Sockets(g,cx,cy-4,1,null);_E(g,cx-10,cy-4,8,9,'#0a0810');_E(g,cx-10,cy-4,5,6,atk?'#ffd400':'#ff4a1a');_E(g,cx-11,cy-6,2,2,'#ffffff');
 v5Nose(g,cx,cy+10,1);v5Teeth(g,cx-16,cy+20,7,3.5,6,1,swap?'#c0a878':'#d8d0c0');
 _E(g,cx,cy+32,16,8,swap?'#c0a878':'#2a2030')}
// -- RED STOGIE: glossy red skull, forehead bolts, cigar --
function paintStogie(g,o){const f=o.f||0,atk=o.m=='a',cx=48,cy=50;
 v5Rim(g,cx,cy,30,32);_E(g,cx,cy,28,30,'#9a1020');_E(g,cx-6,cy-8,16,12,'#d83040');_E(g,cx+10,cy,8,8,'#ff6a70');
 v5Sockets(g,cx,cy-2,1.05);_E(g,cx-10,cy-10,8,3,'#4a0810');_E(g,cx+10,cy-10,8,3,'#4a0810'); // brow
 v5Nose(g,cx,cy+12,1);v5Teeth(g,cx-15,cy+22,6,4,6,1,'#f4e8c8');
 for(const s of[-1,1]){_E(g,cx+s*12,cy-28,6,6,'#3a2040');_E(g,cx+s*12,cy-28,3.5,3.5,'#c9ccd6');_E(g,cx+s*12,cy-29,1.5,1.5,'#ffffff')} // bolts
 const cig=atk?4:0;_RR(g,cx+10,cy+18+f,16,4,2,'#c8862a');_RR(g,cx+24,cy+18+f,5,4,1,atk?'#ff8a00':'#5a3a18');
 if(atk||f){for(let i=0;i<3;i++)_E(g,cx+28+i*5,cy+12-i*6-f*2,4+i,4+i,'#c0c0c8')}
 _E(g,cx,cy+34,16,8,'#7a1020')}
// -- HEXCOMB: honeycomb-dimpled skull, pink-purple chrome --
function paintHive(g,o){const atk=o.m=='a',cx=48,cy=50;
 v5Rim(g,cx,cy,30,32);_E(g,cx,cy,28,30,'#6a4068');_E(g,cx-6,cy-8,14,12,'#c090b8');
 v5Sockets(g,cx,cy-2,1);v5Nose(g,cx,cy+12,1);v5Teeth(g,cx-15,cy+22,7,3.5,6,1,'#e8d0e0');_E(g,cx,cy+34,16,8,'#5a3058');
 // dimples
 g.save();g.globalCompositeOperation='multiply';g.fillStyle='#3a1838';
 for(let y=cy-22;y<cy+28;y+=6)for(let x=cx-22+((y/6)&1)*3;x<cx+22;x+=6){const dx=x-cx,dy=y-cy;if(dx*dx/700+dy*dy/900<1)_E(g,x,y,2,1.6,'#3a1838')}
 g.restore();if(atk){_E(g,cx+26,cy-8,7,5,'#ffd400');_E(g,cx+26,cy-8,4,3,'#0b0a0f')}}
// -- BLACK CUT: faceted black crystal --
function paintFacet(g,o){const atk=o.m=='a',cx=48,cy=52;
 _E(g,cx-2,cy,30,32,'#ff2bd6');_E(g,cx+3,cy,28,30,'#4a2080');
 const C=atk?'#c080ff':'#2a1040',H='#e0c0ff';
 _P(g,[cx,cy-34, cx+22,cy-16, cx+16,cy+8, cx,cy-8],C);_P(g,[cx,cy-34, cx-22,cy-16, cx-16,cy+8, cx,cy-8],'#1a0828');
 _P(g,[cx,cy-8, cx+16,cy+8, cx+20,cy+28, cx,cy+36],'#3a1860');_P(g,[cx,cy-8, cx-16,cy+8, cx-20,cy+28, cx,cy+36],'#140820');
 _P(g,[cx-16,cy+8,cx+16,cy+8,cx+8,cy+22,cx-8,cy+22],'#241040');
 _E(g,cx-10,cy-4,6,8,'#000');_E(g,cx+10,cy-4,6,8,'#000');_E(g,cx,cy+10,4,5,'#000');
 _P(g,[cx-8,cy-20,cx-2,cy-28,cx+4,cy-18],H);if(atk)for(const[x,y]of[[cx-24,cy],[cx+26,cy-8],[cx,cy+40]]){g.fillStyle='#c080ff';g.beginPath();g.moveTo(x,y-6);g.lineTo(x+4,y);g.lineTo(x,y+6);g.lineTo(x-4,y);g.fill()}}
// -- PYRITE KING: lumpy gold-crystal encrusted skull, dripping "gold" teeth --
function paintPyrite(g,o){const atk=o.m=='a',cx=48,cy=52,cr=o.crystals!=null?o.crystals:4;
 v5Rim(g,cx,cy,32,34);_E(g,cx,cy,28,30,'#6a5020');_E(g,cx-4,cy-6,16,12,'#c0a040');
 v5Sockets(g,cx,cy-2,1.05,'#1a3050');v5Nose(g,cx,cy+12,1.1);
 for(let i=0;i<6;i++){_RR(g,cx-16+i*5.5,cy+20,4,8+((i+ (atk?1:0))%3)*3,1,'#ffd400');g.fillStyle='#fff6d8';g.fillRect(cx-15+i*5.5,cy+21,2,2)}
 // cubic crystals on the crown
 const cubes=[[cx-18,cy-24,10,'#c0a030'],[cx-4,cy-32,14,'#ffd400'],[cx+12,cy-26,11,'#e0b040'],[cx+20,cy-12,9,'#a08020'],[cx-24,cy-8,8,'#d8a830'],[cx+8,cy-8,8,'#fff2a8']];
 for(let i=0;i<cubes.length;i++){if(i>=cr+2)continue;const[x,y,s,c]=cubes[i];_RR(g,x,y,s,s,1,c);g.fillStyle='#fff6d8';g.fillRect(x+1,y+1,s/3,s/3)}
 _E(g,cx,cy+36,16,8,'#8a6a20')}
// -- SILVER BLAZE: smooth silver skull, chrome flame hair --
function paintFlame(g,o){const f=o.f||0,atk=o.m=='a',cx=48,cy=54;
 v5Rim(g,cx,cy,28,30);_E(g,cx,cy,26,28,'#8a90a0');_E(g,cx-8,cy-8,14,12,'#e8eef8');_E(g,cx+10,cy,8,8,'#c0d0e8');
 v5Sockets(g,cx,cy-4,1);v5Nose(g,cx,cy+10,1);v5Teeth(g,cx-14,cy+20,7,3.4,6,1,'#f4f1e8');_E(g,cx,cy+32,15,7,'#6a7078');
 const rise=atk?8:f*3;for(const[dx,h,c]of[[-16,36,'#c0c8d8'],[-6,48,'#e8eef8'],[6,44,'#ff8ac0'],[16,32,'#c080e0'],[0,54,'#ffffff']]){
  g.fillStyle=c;g.beginPath();g.moveTo(cx+dx-7,cy-20);g.quadraticCurveTo(cx+dx,cy-20-h-rise,cx+dx+7,cy-20);g.quadraticCurveTo(cx+dx,cy-16,cx+dx-7,cy-20);g.fill()}
 if(atk){g.fillStyle='#ff8a00';for(let i=0;i<5;i++)_E(g,cx-20+i*10,cy+40,4,6,'#ff8a00')}}
// -- LOW-POLY skull (used for all five; color via o.col) --
function paintPoly(g,o){const col=o.col||'#c0f0ff',cx=48,cy=50,lead=o.role=='lead',atk=o.m=='a';
 const dark=mix(col,'#000000',.55),hi=mix(col,'#ffffff',.45),mid=mix(col,'#1a0b2e',.2);
 if(lead){_E(g,cx,cy,30,32,'#ffffff');_E(g,cx,cy,26,28,col)}
 else{_E(g,cx-2,cy,28,30,dark)}
 _P(g,[cx,cy-32,cx+20,cy-14,cx+8,cy-4],hi);_P(g,[cx,cy-32,cx-20,cy-14,cx-8,cy-4],mid);
 _P(g,[cx-20,cy-14,cx-24,cy+8,cx-8,cy+6],dark);_P(g,[cx+20,cy-14,cx+24,cy+8,cx+8,cy+6],hi);
 _P(g,[cx-8,cy-4,cx+8,cy-4,cx+8,cy+8,cx-8,cy+8],mid);
 _P(g,[cx-8,cy+8,cx+8,cy+8,cx,cy+18],dark);
 _P(g,[cx-24,cy+8,cx-8,cy+18,cx-16,cy+32],mid);_P(g,[cx+24,cy+8,cx+8,cy+18,cx+16,cy+32],hi);
 _P(g,[cx-8,cy+18,cx+8,cy+18,cx+12,cy+34,cx-12,cy+34],col);
 _E(g,cx-10,cy,6,7,'#0b0a0f');_E(g,cx+10,cy,6,7,'#0b0a0f');_E(g,cx,cy+10,3.5,4,'#0b0a0f');
 if(lead){_E(g,cx,cy,8,8,'#ffffffaa');if(atk)_E(g,cx,cy,20,20,'#9be7ff')}}
// -- GILDED WINGS: glossy black skull, big gold/magenta metallic wings --
function paintWinged(g,o){const f=o.f||0,atk=o.m=='a',cx=56,cy=58,flap=atk?10:f*6;
 // wings first (behind)
 for(const s of[-1,1]){const x0=cx+s*14,y0=cy-8;
  g.fillStyle=s<0?'#ff8ac0':'#ffd400';g.beginPath();g.moveTo(x0,y0);
  g.lineTo(x0+s*(36+flap),y0-28-flap);g.lineTo(x0+s*(28+flap),y0-4);g.lineTo(x0+s*(40+flap),y0+8);g.lineTo(x0+s*16,y0+16);g.closePath();g.fill();
  g.strokeStyle='#fff6d8';g.lineWidth=1;for(let i=0;i<4;i++){g.beginPath();g.moveTo(x0,y0+2+i*4);g.lineTo(x0+s*(24+flap-i*2),y0-16+i*8-flap*.4);g.stroke()}}
 v5Rim(g,cx,cy,24,26);_E(g,cx,cy,22,24,'#141018');_E(g,cx-6,cy-6,10,8,'#4a3060');_E(g,cx+6,cy-2,7,6,'#2a1848');
 v5Sockets(g,cx,cy-2,.9);v5Nose(g,cx,cy+8,.9);v5Teeth(g,cx-12,cy+16,6,3.2,5,1,'#c0b8c8');_E(g,cx,cy+26,12,6,'#0a0810')}
// -- NO-EVIL TOTEM: 3 stacked lavender skulls (top speak, mid see, bottom hear). o.head = 0..2 current. --
function paintTotemHead(g,cx,cy,s,kind,lit){
 v5Rim(g,cx,cy,s*22,s*22);_E(g,cx,cy,s*20,s*20,'#b090b8');_E(g,cx-s*6,cy-s*6,s*10,s*8,'#e8d0e8');
 if(kind!='see'){v5Sockets(g,cx,cy-s*2,s*.85);_E(g,cx-s*10,cy-s*8,s*6,s*2,'#6a4070')} // brows
 else{_RR(g,cx-s*18,cy-s*6,s*36,s*10,s*3,'#c0a0c8');_RR(g,cx-s*16,cy-s*4,s*32,s*6,s*2,'#8a6088')} // hands over eyes
 v5Nose(g,cx,cy+s*6,s*.85);
 if(kind=='speak'){_RR(g,cx-s*14,cy+s*8,s*28,s*12,s*4,'#c0a0c8');g.fillStyle='#8a6088';for(let i=0;i<4;i++)g.fillRect(cx-s*10+i*s*6,cy+s*10,s*2,s*8)}
 else{v5Teeth(g,cx-s*12,cy+s*10,6,s*3,s*4,s,.8,'#f4e8f8')}
 if(kind=='hear'){for(const s2 of[-1,1]){_E(g,cx+s2*s*20,cy,s*6,s*8,'#c0a0c8');_E(g,cx+s2*s*20,cy,s*3,s*4,'#8a6088')}}
 if(lit){_E(g,cx,cy,s*8,s*8,'#ff2bd6')}}
function paintTotem(g,o){const alive=o.heads!=null?o.heads:3,cur=o.head||0,atk=o.m=='a';
 // draw bottom to top so overlap is right; missing heads are gone
 const kinds=['speak','see','hear']; // index 0 = top
 const slots=[{k:'hear',y:100},{k:'see',y:64},{k:'speak',y:28}];
 const show=slots.slice(3-alive);
 show.forEach((sl,i)=>{const kind=sl.k;const idx=kinds.indexOf(kind);const lit=atk&&(3-alive+i===cur||i===show.length-1);paintTotemHead(g,48,sl.y,1,kind,lit)})}
// -- BLACK MIRROR: glossy black chrome, magenta rim, closed grin, huge specular --
function paintMirror(g,o){const dull=o.m=='d'||o.dull,atk=o.m=='a',cx=48,cy=50;
 if(!dull){v5Rim(g,cx,cy,30,32)}else{_E(g,cx,cy,30,32,'#3a3a48')}
 _E(g,cx,cy,28,30,'#141018');_E(g,cx-8,cy-10,14,11,dull?'#3a3a50':'#5a4078');
 if(!dull){_E(g,cx-10,cy-14,8,6,'#e8d0ff');_E(g,cx-12,cy-16,3,2,'#ffffff');_E(g,cx+12,cy-4,6,8,'#4060a0')}
 v5Sockets(g,cx,cy-2,1);v5Nose(g,cx,cy+12,1);
 g.fillStyle='#c0b8c8';for(let i=0;i<8;i++)g.fillRect(cx-16+i*4,cy+22,3,5); // closed teeth
 _E(g,cx,cy+32,16,8,'#0a0810');if(atk&&!dull){_E(g,cx,cy,20,22,'#c080ff')}}
// -- THE CHROME SCREAMER: polished silver, huge open jaw, magenta/cyan rim, rows of teeth --
function paintScream(g,o){const f=o.f||0,m=o.m||'i',cx=48,cy=40;
 const jaw=m=='a'||m=='scream'?22:m=='x'||m=='chomp'?5:m=='s'?12:14+f*2;const glow=m=='a'||m=='g'||m=='scream';
 v5Rim(g,cx,cy,30,30);_E(g,cx,cy,27,28,'#6a5a78');_E(g,cx-8,cy-8,16,12,'#e8e0f0');_E(g,cx-12,cy-12,6,5,'#ffffff');_E(g,cx+12,cy-2,8,8,'#a0c0e8');
 v5Sockets(g,cx,cy-2,1.1);v5Nose(g,cx,cy+14,1.15);
 v5Teeth(g,cx-18,cy+22,8,3.6,8,1.1,'#e8e0f0'); // upper
 const mid=cy+28+jaw/2;_E(g,cx,mid,20,jaw/2+6,glow?'#4a1030':'#12080e');
 if(glow){_E(g,cx,mid,12,jaw/2,'#ff2bd6');_E(g,cx,mid,5,3,'#ffb0ff')}
 const jy=cy+28+jaw;_E(g,cx-20,jy-2,8,12,'#6a5a78');_E(g,cx+20,jy-2,8,12,'#6a5a78');
 _E(g,cx,jy+10,22,12,'#6a5a78');_E(g,cx-4,jy+12,12,7,'#c8c0d8');_E(g,cx-8,jy+14,6,4,'#ffffff');
 v5Teeth(g,cx-16,jy-4,7,3.6,7,1.2,'#e8e0f0');
 if(m=='g'){/* tears applied in post */}}

// -- THE QUARTZ KING: weathered stone skull, crown of pink/clear quartz points --
function paintQuartz(g,o){const f=o.f||0,atk=o.m=='a',sh=o.m=='x'||o.m=='shatter',cx=48,cy=62,n=o.crown!=null?o.crown:6;
 // stone skull
 v5Rim(g,cx,cy,28,28);_E(g,cx,cy,26,26,'#7a746c');_E(g,cx-6,cy-6,14,11,'#b0a89c');_E(g,cx+10,cy,7,7,'#9a9288');
 v5Sockets(g,cx,cy-4,1);_E(g,cx-10,cy-4,6,7,'#2a2018');_E(g,cx+10,cy-4,6,7,'#2a2018');v5Nose(g,cx,cy+8,1);
 v5Teeth(g,cx-14,cy+18,7,3.4,6,1,'#d8d0c4');_E(g,cx,cy+28,14,7,'#5a544c');
 // grimy streaks
 g.fillStyle='#3a3028';g.fillRect(cx-2,cy+8,2,10);g.fillRect(cx+8,cy+14,2,8);
 if(sh){ // crown exploding: loose shards
  for(const[x,y,w,h,c]of[[cx-28,cy-40,6,16,'#ffb0e0'],[cx-10,cy-50,7,18,'#f4e8ff'],[cx+8,cy-52,6,16,'#ff8ac0'],[cx+24,cy-42,7,18,'#e8d0f0'],[cx,cy-58,5,14,'#ffffff'],[cx-20,cy-28,5,12,'#ffb0e0'],[cx+18,cy-26,5,12,'#c080c0']]){_P(g,[x,y,x+w/2,y-h,x+w,y],c)}
  return}
 // crown of points (fewer as they launch)
 const pts=[[cx-20,cy-26,7,22,'#ffb0e0'],[cx-11,cy-30,8,28,'#f4e8ff'],[cx-2,cy-34,8,32,'#ffffff'],[cx+8,cy-30,8,28,'#ff8ac0'],[cx+18,cy-24,7,22,'#e8d0f0'],[cx+4,cy-22,6,16,'#ffd0f0'],[cx-14,cy-20,6,14,'#c090c8']];
 const show=pts.slice(0,Math.max(0,n));
 for(const[x,y,w,h,c]of show){_P(g,[x,y,x+w/2,y-h-(atk?4:f*2),x+w,y],c);g.fillStyle='#ffffffaa';g.beginPath();g.moveTo(x+w*.3,y-2);g.lineTo(x+w/2,y-h*.7);g.lineTo(x+w*.5,y-2);g.fill()}
}
function screamPost(P,o){if(o.m=='g'||o.m=='scream'&&o.f){P.tear(28,3,o.f?4:-4);P.tear(70,2,o.f?-3:3)}}
function v5MiniArt(){
 const frames=(id,paint,W,H,post)=>{miniHD('mb_'+id+'_0',paint,{m:'i',f:0},W,H,post);miniHD('mb_'+id+'_1',paint,{m:'i',f:1},W,H,post);miniHD('mb_'+id+'_a',paint,{m:'a',f:0},W,H,post)};
 frames('cyborg',paintCyborg);miniHD('mb_cyborg_x',paintCyborg,{m:'x'},96,96);
 frames('stogie',paintStogie);
 frames('hive',paintHive);
 frames('facet',paintFacet);
 frames('pyrite',paintPyrite);miniHD('mb_pyrite_b',paintPyrite,{m:'i',crystals:0},96,96); // bare, crystals shot off
 frames('flame',paintFlame);
 for(const role of POLY_ROLES){const col=POLY_COL[role];miniHD('mb_poly_'+role+'_0',paintPoly,{role,col,m:'i'},80,80);miniHD('mb_poly_'+role+'_1',paintPoly,{role,col,m:'i',f:1},80,80);miniHD('mb_poly_'+role+'_a',paintPoly,{role,col,m:'a'},80,80)}
 miniHD('mb_winged_0',paintWinged,{m:'i',f:0},112,96);miniHD('mb_winged_1',paintWinged,{m:'i',f:1},112,96);miniHD('mb_winged_a',paintWinged,{m:'a'},112,96);
 miniHD('mb_totem_0',paintTotem,{heads:3,head:0},96,128);miniHD('mb_totem_1',paintTotem,{heads:3,head:0,m:'a'},96,128);
 miniHD('mb_totem_2',paintTotem,{heads:2,head:1},96,128);miniHD('mb_totem_3',paintTotem,{heads:1,head:2},96,128);
 frames('mirror',paintMirror);miniHD('mb_mirror_d',paintMirror,{m:'d'},96,96);
 miniHD('mb_scream_0',paintScream,{m:'i',f:0},96,120,screamPost);miniHD('mb_scream_1',paintScream,{m:'i',f:1},96,120,screamPost);
 miniHD('mb_scream_a',paintScream,{m:'scream',f:0},96,120,screamPost);miniHD('mb_scream_x',paintScream,{m:'chomp'},96,120,screamPost);
 miniHD('mb_scream_g',paintScream,{m:'g',f:1},96,120,screamPost);
 frames('quartz',paintQuartz,96,112);miniHD('mb_quartz_x',paintQuartz,{m:'x'},96,112);miniHD('mb_quartz_b',paintQuartz,{m:'i',crown:0},96,112);
}
v5MiniArt();

// ---- floor generation (Isaac-style grid) + room layouts ----
const GW=9,GH=8,DIRS={n:[0,-1],s:[0,1],w:[-1,0],e:[1,0]},OPP={n:'s',s:'n',w:'e',e:'w'};
const DOOR_TILE={n:[6,0],s:[6,6],w:[0,3],e:[12,3]}; // interior (13x7) tile right inside each door
const TEMPLATES=[
 null,
 [".............","..x.......x..",".............",".............",".............","..x.......x..","............."],
 [".............",".............",".....xxx.....",".....xxx.....",".....xxx.....",".............","............."],
 ["xx.........xx","x...........x",".............",".............",".............","x...........x","xx.........xx"],
 [".............",".xxx.....xxx.",".............",".....x.x.....",".............",".xxx.....xxx.","............."],
 [".............","...xx...xx...","...x.....x...",".............","...x.....x...","...xx...xx...","............."],
 [".............","..x..x.x..x..",".............","..x.......x..",".............","..x..x.x..x..","............."],
 ["....x...x....","....x...x....",".............",".............",".............","....x...x....","....x...x...."],
 [".............",".x.x.....x.x.",".............","....x...x....",".............",".x.x.....x.x.","............."],
];
function genFloor(seed,floor,pool,used){const R=RNG(hash(seed+':floor:'+floor));const N=floor==1?8+R.int(3):10+R.int(3);let tries=0;
 while(true){tries++;const g=new Map(),key=(x,y)=>x+','+y;const sx=4,sy=4;g.set(key(sx,sy),{gx:sx,gy:sy,d:0});const q=[[sx,sy]];const ends=[];
  while(q.length&&g.size<N){const[cx,cy]=q.shift();let added=0;for(const d of R.shuffle(['n','s','w','e'])){const[dx,dy]=DIRS[d],nx=cx+dx,ny=cy+dy;
    if(nx<0||ny<0||nx>=GW||ny>=GH||g.has(key(nx,ny))||g.size>=N)continue;let nb=0;for(const[ax,ay]of Object.values(DIRS))if(g.has(key(nx+ax,ny+ay)))nb++;
    if(nb>1||R()<.5)continue;g.set(key(nx,ny),{gx:nx,gy:ny,d:g.get(key(cx,cy)).d+1});q.push([nx,ny]);added++}
   if(!added&&(cx!=sx||cy!=sy))ends.push(key(cx,cy))}
  if(g.size<N&&tries<400)continue;
  // dead ends = exactly one neighbour
  const nbs=k=>{const r=g.get(k);let n=0;for(const[ax,ay]of Object.values(DIRS))if(g.has(key(r.gx+ax,r.gy+ay)))n++;return n};
  const dead=[...g.keys()].filter(k=>k!=key(sx,sy)&&nbs(k)==1);if(dead.length<3&&tries<400)continue;
  dead.sort((a,b)=>g.get(b).d-g.get(a).d);const bossK=dead[0];if(g.get(bossK).d<3&&tries<400)continue;
  // boss room must not touch the start room
  const rest=R.shuffle(dead.slice(1));const treasK=rest[0],shopK=rest[1];
  const rooms=[];const idOf=new Map();for(const[k,c]of g){const r={id:rooms.length,gx:c.gx,gy:c.gy,dist:c.d,kind:k==key(sx,sy)?'start':k==bossK?'boss':k==treasK?'treasure':k==shopK?'shop':'normal',doors:{},secretDoors:{},seed:R.int(1e9)};idOf.set(k,r.id);rooms.push(r)}
  for(const r of rooms)for(const d in DIRS){const[dx,dy]=DIRS[d];const k=key(r.gx+dx,r.gy+dy);if(idOf.has(k))r.doors[d]=idOf.get(k)}
  // secret room: empty cell touching the most rooms (not the boss room)
  let best=null,bestN=0;for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){if(g.has(key(x,y)))continue;let n=0,bad=false;for(const d in DIRS){const[dx,dy]=DIRS[d];const k=key(x+dx,y+dy);if(g.has(k)){if(k==bossK)bad=true;n++}}
   if(!bad&&n>bestN+(R()<.3?0:0)){best=[x,y];bestN=n}}
  if(best){const s={id:rooms.length,gx:best[0],gy:best[1],dist:99,kind:'secret',doors:{},secretDoors:{},seed:R.int(1e9)};rooms.push(s);
   for(const d in DIRS){const[dx,dy]=DIRS[d];const k=key(s.gx+dx,s.gy+dy);if(idOf.has(k)){const o=rooms[idOf.get(k)];s.secretDoors[d]=o.id;o.secretDoors[OPP[d]]=s.id}}}
  for(const r of rooms)fillRoom(r,floor,R,pool,used);
  return{seed,floor,rooms,start:idOf.get(key(sx,sy)),boss:idOf.get(bossK),tries}}}
function reachable(grid,from){const seen=new Uint8Array(91),q=[from];seen[from[1]*13+from[0]]=1;let n=0;
 while(q.length){const[x,y]=q.pop();n++;for(const[dx,dy]of Object.values(DIRS)){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>12||ny>6)continue;const i=ny*13+nx;if(seen[i]||grid[i])continue;seen[i]=1;q.push([nx,ny])}}return seen}
function makeLayout(R,kind){if(kind!='normal'){const grid=new Uint8Array(91);if(kind=='boss'){for(const[x,y]of[[1,1],[11,1],[1,5],[11,5]])grid[y*13+x]=2}return grid}
 for(let attempt=0;attempt<12;attempt++){const grid=new Uint8Array(91);const t=R()<.35?null:R.pick(TEMPLATES);const prop=R()<.25?2:1;
  if(t){for(let y=0;y<7;y++)for(let x=0;x<13;x++)if(t[y][x]=='x')grid[y*13+x]=prop}
  else{for(let y=0;y<4;y++)for(let x=0;x<7;x++)if(R()<.12){for(const[mx,my]of[[x,y],[12-x,y],[x,6-y],[12-x,6-y]])grid[my*13+mx]=prop}}
  // keep door lanes clear
  for(const d in DOOR_TILE){const[x,y]=DOOR_TILE[d];grid[y*13+x]=0;const[dx,dy]=DIRS[OPP[d]];grid[(y+dy)*13+x+dx]=0}
  const seen=reachable(grid,DOOR_TILE.n);if(!Object.values(DOOR_TILE).every(([x,y])=>seen[y*13+x]))continue;
  // fill pockets that cannot be reached from the doors (so nothing ever spawns or drops somewhere unreachable)
  let free=0;for(let i=0;i<91;i++){if(!grid[i]&&!seen[i])grid[i]=prop;if(!grid[i])free++}if(free<45)continue;return grid}
 return new Uint8Array(91)}
function centerTile(grid){let best=[6,3],bd=99;for(let y=0;y<7;y++)for(let x=0;x<13;x++){if(grid[y*13+x])continue;const d=Math.abs(x-6)+Math.abs(y-3)*1.2;if(d<bd){bd=d;best=[x,y]}}return best}
function fillRoom(r,floor,R,pool,used){const RR=RNG(r.seed);r.grid=makeLayout(RR,r.kind);r.center=centerTile(r.grid);r.spawns=[];r.pickups=[];r.cleared=r.kind!='normal'&&r.kind!='boss';
 if(r.kind=='normal'){let budget=3+floor+RR.int(2)+(r.dist>3?1:0);const types=Object.keys(ENEMIES).filter(k=>ENEMIES[k].w>0&&(ENEMIES[k].fl||[1]).includes(Math.min(floor,MAX_FLOOR)));const free=[];
  for(let y=0;y<7;y++)for(let x=0;x<13;x++){if(r.grid[y*13+x])continue;let ok=true;for(const d in DOOR_TILE){const[dx,dy]=DOOR_TILE[d];if(Math.abs(dx-x)+Math.abs(dy-y)<4)ok=false}if(ok)free.push([x,y])}
  if(floor>1&&r.dist>=2&&RR()<.24){r.arena=1;budget+=2}
  RR.shuffle(free);const theme=RR.pick(types);while(budget>0&&free.length){const tp=RR()<.4?theme:RR.pick(types);const[x,y]=free.pop();r.spawns.push({t:tp,x,y,champ:floor>1&&RR()<.12+.03*floor});budget-=['slop','ragetoaster','jamjar','spambot','doomscroll','sock','fork','popup','heavy'].includes(tp)?2:1}}
 if(r.kind=='boss')r.spawns.push({t:'boss',x:6,y:2,boss:FLOOR_BOSS[floor]||'fat0'});
 const take=()=>{const avail=pool.filter(k=>!used.has(k));const k=avail.length?RR.pick(avail):'crust';used.add(k);return k};
 if(r.kind=='treasure'){r.pickups.push({t:'item',id:take(),x:6,y:3,ped:1});if(RR()<.45)r.pickups.push({t:'wpn',id:RR.pick(WEAPON_IDS),x:9,y:4,ped:1})}
 if(r.kind=='shop'){r.pickups.push({t:'item',id:take(),x:3,y:3,price:15,ped:1},{t:'item',id:take(),x:6,y:3,price:15,ped:1},{t:'item',id:take(),x:9,y:3,price:15,ped:1},{t:'heart',x:6,y:5,price:3,ped:1})}
 if(r.kind=='secret'){for(let i=0;i<7+RR.int(5);i++)r.pickups.push({t:'coin',x:3+RR.int(7),y:2+RR.int(3),v:1,jx:RR.int(10)-5,jy:RR.int(10)-5});if(RR()<.4)r.pickups.push({t:'item',id:take(),x:6,y:3,ped:1});if(floor==MAX_FLOOR)r.pickups.push({t:'portal',x:6,y:5})}
 placeProps(r,floor,RR);
}
// destructible / interactive props: placed on free tiles so every door, spawn and pickup stays reachable
const PROP_MIX={1:['crate','crate','barrel','table','table','terminal'],2:['screen','screen','vend','table','barrel','terminal'],3:['crate','table','table','barrel','crate','terminal'],4:['vend','screen','barrel','crate','table','terminal']};
function propGrid(r){const g=new Uint8Array(r.grid);for(const p of r.props||[])g[p.y*13+p.x]=1;return g}
function placeProps(r,floor,RR){r.props=[];if(r.kind=='boss'||r.kind=='secret')return;const mix=PROP_MIX[Math.min(floor,MAX_FLOOR)]||PROP_MIX[1];
 let want=r.kind=='normal'?1+RR.int(3):r.kind=='start'?(RR()<.6?1:0):r.kind=='shop'?1:RR()<.5?1:0;if(!want)return;
 const taken=new Set(r.spawns.map(s=>s.y*13+s.x).concat(r.pickups.map(p=>p.y*13+p.x)));taken.add(r.center[1]*13+r.center[0]);
 const cand=[];for(let y=0;y<7;y++)for(let x=0;x<13;x++){if(r.grid[y*13+x]||taken.has(y*13+x))continue;let ok=true;for(const d in DOOR_TILE){const[dx,dy]=DOOR_TILE[d];if(Math.abs(dx-x)+Math.abs(dy-y)<3)ok=false}if(ok)cand.push([x,y])}
 RR.shuffle(cand);const doors=Object.keys(r.doors).concat(Object.keys(r.secretDoors));
 for(const[x,y]of cand){if(!want)break;const k=r.kind=='start'?'terminal':r.kind=='shop'?'vend':r.kind=='treasure'?'crate':RR.pick(mix);
  if(k=='terminal'&&r.props.some(p=>p.k=='terminal'))continue;r.props.push({k,x,y});const g=propGrid(r);const seen=reachable(g,r.center);
  const ok=doors.every(d=>{const[a,b]=DOOR_TILE[d];return seen[b*13+a]})&&r.spawns.every(s=>s.t=='boss'||seen[s.y*13+s.x])&&r.pickups.every(p=>seen[p.y*13+p.x]);
  if(!ok){r.props.pop();continue}want--}
 if(r.props.some(p=>p.k=='terminal'))r.lore=RR.int(LORE.length)}
// validation used by tests (and asserted in dev builds): connectivity, boss reachable, special rooms are dead ends, layouts walkable
function validateFloor(F){const errs=[];const R=F.rooms.filter(r=>!r.hidden),main=R.filter(r=>r.kind!='secret');
 if(main.length<8||main.length>12)errs.push('room count '+main.length);
 const seen=new Set([F.start]),q=[F.start];while(q.length){const r=R[q.pop()];for(const d in r.doors){const o=r.doors[d];if(R[o].doors[OPP[d]]!==r.id)errs.push('door mismatch '+r.id+d);if(!seen.has(o)){seen.add(o);q.push(o)}}}
 if(seen.size!=main.length)errs.push('disconnected '+seen.size+'/'+main.length);if(!seen.has(F.boss))errs.push('boss unreachable');
 for(const k of['boss','treasure','shop']){const rs=R.filter(r=>r.kind==k);if(rs.length!=1)errs.push(k+' count '+rs.length);for(const r of rs)if(Object.keys(r.doors).length!=1)errs.push(k+' not dead end')}
 const boss=R[F.boss];if(Object.values(boss.doors).includes(F.start))errs.push('boss next to start');
 for(const r of R){for(const d in r.doors){const[x,y]=DOOR_TILE[d];if(r.grid[y*13+x])errs.push('door blocked '+r.id+d)}
  const pg=propGrid(r);for(const p of r.props||[]){if(r.grid[p.y*13+p.x])errs.push('prop on wall '+r.id)}const seenT=reachable(pg,r.center);if(r.grid[r.center[1]*13+r.center[0]])errs.push('center blocked '+r.id);for(const d of Object.keys(r.doors).concat(Object.keys(r.secretDoors))){const[x,y]=DOOR_TILE[d];if(!seenT[y*13+x])errs.push('door unreachable '+r.id+d)}
  for(const s of r.spawns){if(s.t!='boss'&&(r.grid[s.y*13+s.x]||!seenT[s.y*13+s.x]))errs.push('spawn blocked '+r.id)}
  for(const p of r.props||[])if(r.spawns.some(s=>s.x==p.x&&s.y==p.y)||r.pickups.some(q=>q.x==p.x&&q.y==p.y))errs.push('prop overlaps '+r.id);
  for(const p of r.pickups)if(r.grid[p.y*13+p.x]||!seenT[p.y*13+p.x])errs.push('pickup blocked '+r.id)}
 const sec=R.filter(r=>r.kind=='secret');if(sec.length>1)errs.push('multiple secrets');for(const s of sec){if(!Object.keys(s.secretDoors).length)errs.push('secret orphan');if(Object.values(s.secretDoors).includes(F.boss))errs.push('secret touches boss')}
 return errs}

// ---- v0.4 generation: destructible terrain segments, explosive keg clusters, caged Skullz, start-room checkpoint flag ----
// Everything here is placed AFTER the v0.3 room fill, only on free interior tiles, and every placement is re-validated:
// doors, spawns and pickups must stay reachable even if the player never destroys a single block (no soft-locks).
propGrid=function(r){const g=new Uint8Array(r.grid);for(const p of r.props||[])g[p.y*13+p.x]=1;for(const t of r.terrain||[])g[t.y*13+t.x]=1;return g};
function v4Free(r,x,y,doorD){if(x<0||y<0||x>12||y>6)return false;const i=y*13+x;if(r.grid[i])return false;
 if((r.props||[]).some(p=>p.x==x&&p.y==y)||(r.terrain||[]).some(t=>t.x==x&&t.y==y))return false;
 if(r.spawns.some(s=>s.x==x&&s.y==y)||r.pickups.some(p=>p.x==x&&p.y==y))return false;if(r.center[0]==x&&r.center[1]==y)return false;
 for(const d in DOOR_TILE){const[dx,dy]=DOOR_TILE[d];if(Math.abs(dx-x)+Math.abs(dy-y)<doorD)return false}return true}
function v4Ok(r){const g=propGrid(r);if(g[r.center[1]*13+r.center[0]])return false;const seen=reachable(g,r.center);
 for(const d of Object.keys(r.doors).concat(Object.keys(r.secretDoors))){const[a,b]=DOOR_TILE[d];if(!seen[b*13+a])return false}
 if(!r.spawns.every(s=>s.t=='boss'||seen[s.y*13+s.x]))return false;if(!r.pickups.every(p=>seen[p.y*13+p.x]))return false;
 let free=0;for(let i=0;i<91;i++)if(!g[i]&&seen[i])free++;return free>=38}
// at least one open, reachable neighbour (so a cage / keg can always be approached and shot)
function v4Touch(r,x,y){const g=propGrid(r),seen=reachable(g,r.center);for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>12||ny>6)continue;if(seen[ny*13+nx])return true}return false}
function addTerrain(r,RR,floor){r.terrain=r.terrain||[];if(r.kind!='normal'||RR()<.28)return;const segs=1+RR.int(floor>1?3:2);
 for(let s=0;s<segs;s++)for(let tries=0;tries<12;tries++){const shape=RR.int(4),x0=RR.int(13),y0=RR.int(7);let cells;
  if(shape==0){const L=2+RR.int(3);cells=[...Array(L)].map((_,i)=>[x0+i,y0])}else if(shape==1){const L=2+RR.int(2);cells=[...Array(L)].map((_,i)=>[x0,y0+i])}
  else if(shape==2)cells=[[x0,y0],[x0+1,y0],[x0,y0+1],[x0+1,y0+1]];else cells=[[x0,y0],[x0+1,y0],[x0+2,y0],[x0+1,y0+1]];
  if(!cells.every(([x,y])=>v4Free(r,x,y,3)))continue;const base=RR()<.3?'rubble':'brick';const add=cells.map(([x,y])=>({x,y,k:RR()<.25?'rubble':base}));
  r.terrain.push(...add);if(v4Ok(r))break;r.terrain.length-=add.length}}
function addKegs(r,RR,floor){if(r.kind!='normal'||RR()>.5)return;const k=floor%2==1?'bkeg':'batt';const n=2+RR.int(2);
 for(let tries=0;tries<14;tries++){const x0=RR.int(13),y0=RR.int(7);const cells=[[x0,y0]];for(const[dx,dy]of RR.shuffle([[1,0],[0,1],[-1,0],[0,-1]])){if(cells.length>=n)break;cells.push([x0+dx,y0+dy])}
  if(!cells.every(([x,y])=>v4Free(r,x,y,3)))continue;const add=cells.map(([x,y],i)=>({k:i==0&&RR()<.3?'barrel':k,x,y}));r.props.push(...add);
  if(v4Ok(r)&&add.every(p=>v4Touch(r,p.x,p.y)||cells.length>1))return;r.props.length-=add.length}}
function addCage(r,RR){for(let tries=0;tries<30;tries++){const x=1+RR.int(11),y=RR.int(7);if(!v4Free(r,x,y,3))continue;r.props.push({k:'cage',x,y});if(v4Ok(r)&&v4Touch(r,x,y)){r.cage=1;return true}r.props.pop()}return false}
function v4Decorate(F,floor){const FR=RNG(hash(F.seed+':v4:'+floor));
 for(const r of F.rooms){r.terrain=r.terrain||[];if(r.kind=='normal'){const RR=RNG((r.seed^0x9e3779b9)>>>0);addTerrain(r,RR,floor);addKegs(r,RR,floor)}
  if(r.kind=='start'){const cand=[[1,1],[11,1],[1,5],[11,5],[2,1],[10,1]];r.flag=null;for(const[x,y]of cand){if(!r.grid[y*13+x]&&!(r.props||[]).some(p=>p.x==x&&p.y==y)){r.flag={x,y};break}}if(!r.flag)r.flag={x:1,y:1}}}
 const cand=FR.shuffle(F.rooms.filter(r=>r.kind=='normal'&&r.dist>=1));let want=floor>=3?2:1;for(const r of cand){if(!want)break;if(addCage(r,RNG((r.seed^0x51ed)>>>0)))want--}}
{const _gf=genFloor;genFloor=function(seed,floor,pool,used){const F=_gf(seed,floor,pool,used);v4Decorate(F,floor);return F}}

// ---- v0.5 generation: hand-made pit layouts, floor-scaled traps, one marked mini-boss room per floor.
// Pits are blocked tiles for pathfinding. Doors, spawns, pickups and cages must stay reachable (or pits get filled).
function pitGrid(r){const g=propGrid(r);if(r.pits)for(let i=0;i<91;i++)if(r.pits[i])g[i]=1;return g}
function v5Ok(r){const g=pitGrid(r);if(g[r.center[1]*13+r.center[0]])return false;const seen=reachable(g,r.center);
 for(const d of Object.keys(r.doors||{}).concat(Object.keys(r.secretDoors||{}))){const[a,b]=DOOR_TILE[d];if(!seen[b*13+a])return false}
 if(!(r.spawns||[]).every(s=>s.t=='boss'||s.t=='mini'||seen[s.y*13+s.x]))return false;
 if(!(r.pickups||[]).every(p=>seen[p.y*13+p.x]))return false;
 for(const p of r.props||[])if(p.k=='cage'){let touch=false;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=p.x+dx,ny=p.y+dy;if(nx>=0&&ny>=0&&nx<=12&&ny<=6&&seen[ny*13+nx])touch=true}if(!touch)return false}
 let free=0;for(let i=0;i<91;i++)if(!g[i]&&seen[i])free++;return free>=32}
function doorLane(x,y){for(const d in DOOR_TILE){const[dx,dy]=DOOR_TILE[d];if(Math.abs(dx-x)+Math.abs(dy-y)<2)return true}return false}
function hasCage(r,x,y){return (r.props||[]).some(p=>p.k=='cage'&&p.x==x&&p.y==y)}
function applyLayout(r,rows){const add=new Uint8Array(91);for(let y=0;y<7;y++)for(let x=0;x<13;x++)if(rows[y][x]=='o'&&!doorLane(x,y)&&!r.grid[y*13+x]&&!hasCage(r,x,y))add[y*13+x]=1;return add}
function addPits(r,RR,floor){r.pits=r.pits||new Uint8Array(91);if(r.kind!='normal'&&r.kind!='miniboss')return;
 if(r.kind=='normal'&&RR()<(floor==1?.4:.26))return;
 const pack=PIT_LAYOUTS[Math.min(floor,4)]||PIT_LAYOUTS[1];
 for(let t=0;t<pack.length+2;t++){const rows=t<pack.length?pack[t]:null;let add;
  if(rows)add=applyLayout(r,rows);
  else{add=new Uint8Array(91);const n=3+RR.int(3+floor);for(let k=0;k<n;k++){const x=1+RR.int(11),y=1+RR.int(5);if(!doorLane(x,y)&&!r.grid[y*13+x]&&!hasCage(r,x,y))add[y*13+x]=1}}
  const prev=r.pits;r.pits=add;if(v5Ok(r))return;r.pits=prev}
 r.pits=new Uint8Array(91)}
function v5FreeTrap(r,x,y){if(x<0||y<0||x>12||y>6)return false;const i=y*13+x;if(r.grid[i]||(r.pits&&r.pits[i]))return false;
 if((r.props||[]).some(p=>p.x==x&&p.y==y)||(r.terrain||[]).some(t=>t.x==x&&t.y==y))return false;
 if((r.spawns||[]).some(s=>s.x==x&&s.y==y)||(r.pickups||[]).some(p=>p.x==x&&p.y==y))return false;
 if((r.traps||[]).some(t=>t.x==x&&t.y==y))return false;if(r.center[0]==x&&r.center[1]==y)return false;if(doorLane(x,y))return false;return true}
function wheelRuns(r){const out=[];
 for(let y=1;y<=5;y++){let run=0,s=1;for(let x=1;x<=11;x++){const ok=v5FreeTrap(r,x,y);if(ok){if(!run)s=x;run++}else{if(run>=4)out.push({x:s,y,len:run,axis:'h'});run=0}}if(run>=4)out.push({x:s,y,len:run,axis:'h'})}
 for(let x=1;x<=11;x++){let run=0,s=1;for(let y=1;y<=5;y++){const ok=v5FreeTrap(r,x,y);if(ok){if(!run)s=y;run++}else{if(run>=3)out.push({x,y:s,len:run,axis:'v'});run=0}}if(run>=3)out.push({x,y:s,len:run,axis:'v'})}
 return out}
function addTraps(r,RR,floor){r.traps=r.traps||[];if(r.kind=='boss'||r.kind=='secret'||r.kind=='shop'||r.kind=='treasure'||r.kind=='start')return;
 const want=r.kind=='miniboss'?1+RR.int(2):(RR()<(floor>=3?.72:.52)?1+RR.int(1+(floor>2?2:1)):0);if(!want)return;
 const pool=['spike','spike','slick'];if(floor>=2)pool.push('zap','turret','plate');if(floor>=3)pool.push('zap','turret');if(floor>=4)pool.push('wheel','wheel');
 const cand=[];for(let y=0;y<7;y++)for(let x=0;x<13;x++)if(v5FreeTrap(r,x,y))cand.push([x,y]);RR.shuffle(cand);
 let n=want;
 for(const[x,y]of cand){if(n<=0)break;let k=RR.pick(pool);
  if(k=='turret'){const opts=[];if(v5FreeTrap(r,0,y))opts.push({x:0,y,dir:'e'});if(v5FreeTrap(r,12,y))opts.push({x:12,y,dir:'w'});if(v5FreeTrap(r,x,0))opts.push({x:x,y:0,dir:'s'});if(v5FreeTrap(r,x,6))opts.push({x:x,y:6,dir:'n'});
   if(!opts.length){k='spike'}else{const t=RR.pick(opts);r.traps.push({k:'turret',x:t.x,y:t.y,dir:t.dir});n--;continue}}
  if(k=='wheel'){const runs=wheelRuns(r);if(!runs.length){k=RR.pick(['spike','zap'])}else{const C=RR.pick(runs);r.traps.push({k:'wheel',x:C.x,y:C.y,len:C.len,axis:C.axis,crush:floor>=4&&RR()<.4});n--;continue}}
  if(!v5FreeTrap(r,x,y))continue;
  if(k=='plate'){r.traps.push({k:'plate',x,y});const near=[[x+2,y],[x-2,y],[x,y+1],[x,y-1],[x+1,y+1],[x-1,y-1]];let linked=false;
   for(const[nx,ny]of RR.shuffle(near))if(v5FreeTrap(r,nx,ny)){r.traps.push({k:'spike',x:nx,y:ny,fromPlate:1});r.traps[r.traps.length-2].linkX=nx;r.traps[r.traps.length-2].linkY=ny;linked=true;break}
   n--;continue}
  r.traps.push({k,x,y});n--}}
function doorsReachable(r){const g=propGrid(r),seen=reachable(g,r.center);for(const d of Object.keys(r.doors||{}).concat(Object.keys(r.secretDoors||{}))){const[x,y]=DOOR_TILE[d];if(!seen[y*13+x])return false}return !g[r.center[1]*13+r.center[0]]}
function stripBadTraps(r){if(!r.traps)return;r.traps=r.traps.filter(t=>t.x>=0&&t.y>=0&&t.x<=12&&t.y<=6&&(t.k=='turret'||!r.pits||!r.pits[t.y*13+t.x]))}
function clearCagePits(r){if(!r.pits)return;for(const p of r.props||[])if(p.k=='cage'){r.pits[p.y*13+p.x]=0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=p.x+dx,ny=p.y+dy;if(nx>=0&&ny>=0&&nx<=12&&ny<=6&&doorLane(nx,ny)==false){/* keep at least one floor if all 4 were pits */}}}}
function pickMiniRoom(F,floor,FR){const cand=FR.shuffle(F.rooms.filter(r=>r.kind=='normal'&&r.dist>=2&&!r.cage));
 const fallback=F.rooms.filter(r=>r.kind=='normal'&&r.dist>=1&&!r.cage).concat(F.rooms.filter(r=>r.kind=='normal'));
 const screamFl=3+(hash(F.seed+':screamer')&1);const pool=(MINI_POOL[Math.min(floor,4)]||MINI_IDS).filter(k=>k!='scream');
 const id=(floor==screamFl)?'scream':FR.pick(pool);
 for(const room of cand.concat(fallback)){if(!room||room.kind!='normal')continue;
  const snap={kind:room.kind,mini:room.mini,spawns:room.spawns,arena:room.arena,center:room.center,pits:room.pits&&room.pits.slice(),traps:(room.traps||[]).slice(),terrain:(room.terrain||[]).slice(),grid:room.grid&&room.grid.slice()};
  room.kind='miniboss';room.mini=id;room.spawns=[{t:'mini',x:6,y:3,boss:id}];room.arena=1;room.traps=[];
  if(room.grid[3*13+6])room.grid[3*13+6]=0;
  if(room.terrain)room.terrain=room.terrain.filter(t=>!(t.x==6&&t.y==3)&&Math.abs(t.x-6)+Math.abs(t.y-3)>0);
  // keep a clear 3x3 around the arena spawn so the mini can stand
  if(room.terrain)room.terrain=room.terrain.filter(t=>Math.max(Math.abs(t.x-6),Math.abs(t.y-3))>1);
  room.center=centerTile(room.grid);
  const RR=RNG((room.seed^0x5a17)>>>0);addPits(room,RR,floor);if(!v5Ok(room))room.pits=new Uint8Array(91);addTraps(room,RR,floor);
  room.terrain=[];if(v5Ok(room)&&doorsReachable(room)){stripBadTraps(room);return}
  room.kind=snap.kind;room.mini=snap.mini;room.spawns=snap.spawns;room.arena=snap.arena;room.center=snap.center;room.pits=snap.pits;room.traps=snap.traps;room.terrain=snap.terrain;if(snap.grid)room.grid.set(snap.grid)}
 // last resort: first candidate, no pits
 const room=cand[0]||fallback[0];if(!room)return;
 room.kind='miniboss';room.mini=id;room.spawns=[{t:'mini',x:6,y:3,boss:id}];room.arena=1;room.traps=[];room.pits=new Uint8Array(91);room.terrain=[];addTraps(room,RNG((room.seed^0x5a17)>>>0),floor);stripBadTraps(room)}
function v5FillPits(r){if(v5Ok(r))return;if(!r.pits)return;
 const need=[];for(const d of Object.keys(r.doors||{}).concat(Object.keys(r.secretDoors||{}))){const[a,b]=DOOR_TILE[d];need.push([a,b])}
 need.push(r.center);for(const s of r.spawns||[])if(s.t!='boss')need.push([s.x,s.y]);for(const p of r.pickups||[])need.push([p.x,p.y]);
 // drop any pit sitting on a required tile, then carve a path from center by clearing pits
 for(const[x,y]of need)if(r.pits[y*13+x])r.pits[y*13+x]=0;
 if(v5Ok(r))return;
 const base=propGrid(r),open=reachable(base,r.center);
 for(const[tx,ty]of need){if(!open[ty*13+tx])continue;if(reachable(pitGrid(r),r.center)[ty*13+tx])continue;
  // walk a BFS on the no-pit grid and clear pits along a path
  const prev=new Int16Array(91).fill(-1),q=[r.center[1]*13+r.center[0]];prev[q[0]]=q[0];
  while(q.length){const c=q.shift();if(c==ty*13+tx)break;const cx=c%13,cy=(c/13)|0;for(const[dx,dy]of[[0,-1],[0,1],[-1,0],[1,0]]){const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>12||ny>6)continue;const i=ny*13+nx;if(prev[i]>=0||base[i])continue;prev[i]=c;q.push(i)}}
  if(prev[ty*13+tx]>=0){let c=ty*13+tx;while(c!=prev[c]&&c>=0){r.pits[c]=0;c=prev[c]}}}
 if(!v5Ok(r))r.pits=new Uint8Array(91)}
function v5Decorate(F,floor){const FR=RNG(hash(F.seed+':v5:'+floor));
 for(const r of F.rooms){r.pits=r.pits||new Uint8Array(91);r.traps=r.traps||[];
  if(r.kind=='normal'){const RR=RNG((r.seed^0xc0ffee)>>>0);addPits(r,RR,floor);addTraps(r,RR,floor)}}
 pickMiniRoom(F,floor,FR);for(const r of F.rooms){v5FillPits(r);clearCagePits(r);stripBadTraps(r)}}
{const _gf=genFloor;genFloor=function(seed,floor,pool,used){const F=_gf(seed,floor,pool,used);v5Decorate(F,floor);return F}}
{const _vf=validateFloor;validateFloor=function(F){const errs=_vf(F);
 const minis=F.rooms.filter(r=>r.kind=='miniboss'&&!r.hidden);if(minis.length!=1)errs.push('mini count '+minis.length);
 for(const r of F.rooms){if(r.hidden)continue;if(r.kind!='secret'&&!v5Ok(r))errs.push('pits block '+r.id);
  if(r.pits){for(const d in r.doors){const[x,y]=DOOR_TILE[d];if(r.pits[y*13+x])errs.push('pit in door '+r.id+d)}
   for(const p of r.props||[])if(p.k=='cage'&&r.pits[p.y*13+p.x])errs.push('cage in pit '+r.id)}
  for(const t of r.traps||[]){if(t.x<0||t.y<0||t.x>12||t.y>6)errs.push('trap oob '+r.id);if(r.pits&&r.pits[t.y*13+t.x]&&t.k!='turret')errs.push('trap in pit '+r.id)}}
 return errs}}

const NFT_CELL=48;
const NFT_ATLAS={w:384,h:288,cols:8,rows:6,n:47};
const NFT_PIECES=[{id:'overload',i:0,x:0,y:0,g:'overload',k:'base',anim:0},{id:'overload-tl',i:1,x:48,y:0,g:'overload',k:'crop',anim:0},{id:'overload-crown',i:2,x:96,y:0,g:'overload',k:'crop',anim:0},{id:'overload-br',i:3,x:144,y:0,g:'overload',k:'crop',anim:0},{id:'overload-mid',i:4,x:192,y:0,g:'overload',k:'crop',anim:0},{id:'portrait',i:5,x:240,y:0,g:'portrait',k:'base',anim:1},{id:'neon',i:6,x:288,y:0,g:'neon',k:'base',anim:1},{id:'neon-zoom',i:7,x:336,y:0,g:'neon',k:'crop',anim:0},{id:'pop',i:8,x:0,y:48,g:'pop',k:'base',anim:0},{id:'pop-tl',i:9,x:48,y:48,g:'pop',k:'crop',anim:0},{id:'pop-tr',i:10,x:96,y:48,g:'pop',k:'crop',anim:0},{id:'pop-bl',i:11,x:144,y:48,g:'pop',k:'crop',anim:0},{id:'pop-br',i:12,x:192,y:48,g:'pop',k:'crop',anim:0},{id:'red',i:13,x:240,y:48,g:'red',k:'base',anim:0},{id:'red-zoom',i:14,x:288,y:48,g:'red',k:'crop',anim:0},{id:'thermal',i:15,x:336,y:48,g:'thermal',k:'base',anim:0},{id:'vcr',i:16,x:0,y:96,g:'vcr',k:'base',anim:1},{id:'wall-red',i:17,x:48,y:96,g:'wallred',k:'base',anim:0},{id:'toasty75',i:18,x:96,y:96,g:'toasty',k:'base',anim:0},{id:'overload-dither',i:19,x:144,y:96,g:'overload',k:'dither',anim:0},{id:'portrait-dither',i:20,x:192,y:96,g:'portrait',k:'dither',anim:0},{id:'neon-dither',i:21,x:240,y:96,g:'neon',k:'dither',anim:0},{id:'red-dither',i:22,x:288,y:96,g:'red',k:'dither',anim:0},{id:'pop-pix',i:23,x:336,y:96,g:'pop',k:'pixel',anim:0},{id:'thermal-pix',i:24,x:0,y:144,g:'thermal',k:'pixel',anim:0},{id:'portrait-glitch',i:25,x:48,y:144,g:'portrait',k:'glitch',anim:1},{id:'neon-glitch',i:26,x:96,y:144,g:'neon',k:'glitch',anim:1},{id:'vcr-glitch',i:27,x:144,y:144,g:'vcr',k:'glitch',anim:1},{id:'overload-glitch',i:28,x:192,y:144,g:'overload',k:'glitch',anim:1},{id:'red-glitch',i:29,x:240,y:144,g:'red',k:'glitch',anim:1},{id:'overload-thermo',i:30,x:288,y:144,g:'overload',k:'thermal',anim:0},{id:'portrait-thermo',i:31,x:336,y:144,g:'portrait',k:'thermal',anim:0},{id:'toasty75-thermo',i:32,x:0,y:192,g:'toasty',k:'thermal',anim:0},{id:'portrait-cyan',i:33,x:48,y:192,g:'portrait',k:'palette',anim:0},{id:'red-blood',i:34,x:96,y:192,g:'red',k:'palette',anim:0},{id:'toasty75-toast',i:35,x:144,y:192,g:'toasty',k:'palette',anim:0},{id:'neon-zoom-pyrite',i:36,x:192,y:192,g:'neon',k:'palette',anim:0},{id:'portrait-neg',i:37,x:240,y:192,g:'portrait',k:'invert',anim:0},{id:'red-hue',i:38,x:288,y:192,g:'red',k:'hue',anim:0},{id:'pop-grid2',i:39,x:336,y:192,g:'pop',k:'grid',anim:0},{id:'pop-grid3',i:40,x:0,y:240,g:'pop',k:'grid',anim:0},{id:'portrait-burnt',i:41,x:48,y:240,g:'portrait',k:'burnt',anim:0},{id:'vcr-burnt',i:42,x:96,y:240,g:'vcr',k:'burnt',anim:0},{id:'red-torn',i:43,x:144,y:240,g:'red',k:'torn',anim:0},{id:'thermal-mirror',i:44,x:192,y:240,g:'thermal',k:'mirror',anim:0},{id:'wall-red2',i:45,x:240,y:240,g:'wallred',k:'crop',anim:0},{id:'vcr-zoom',i:46,x:288,y:240,g:'vcr',k:'crop',anim:1}];
// ---- v0.6 data: skull NFT wall atlas, effects quality, smoke caps ----
const NFT_TINT={toast:'#e08a20',butter:'#f6d36b',glitch:'#00f0ff',pyrite:'#d8c050',void:'#7a2cff',blood:'#ff2045'};
const NFT_THEME_TINT={1:'toast',2:'glitch',3:'butter',4:'toast',5:'pyrite',hub:null};
const NFT_IMG=new Image();let NFT_READY=0,NFT_ERR=0;
NFT_IMG.onload=()=>{NFT_READY=1};NFT_IMG.onerror=()=>{NFT_ERR=1};
try{NFT_IMG.src='assets/nft-atlas.webp?v='+VERSION}catch(e){NFT_ERR=1}
function nftPiece(id){if(id==null)return null;if(typeof id==='number')return NFT_PIECES[id]||null;return NFT_PIECES.find(p=>p.id==id)||null}
function fxHi(){return SAVE.set.fxq!==0&&SAVE.set.fxq!=='lo'}
function v6Cap(k){
  const hi=fxHi();
  if(k=='smoke')return hi?80:14;
  if(k=='fog')return hi?28:6;
  if(k=='ember')return hi?36:8;
  if(k=='mote')return hi?24:4;
  if(k=='casing')return hi?36:8;
  if(k=='debris')return hi?28:6;
  if(k=='fx')return hi?220:90;
  return hi?80:16}
function v6Count(ks){let n=0;for(const f of GS.fx)if(ks.indexOf(f.k)>=0)n++;return n}
function v6Can(k){if(k=='smoke'||k=='fog'||k=='ember'||k=='mote')return v6Count(['smoke','fog','ember','mote'])<v6Cap(k=='fog'?'fog':k=='mote'?'mote':k=='ember'?'ember':'smoke');
 if(k=='casing')return v6Count(['casing'])<v6Cap('casing');return GS.fx.length<v6Cap('fx')}
function doorRect(d){const horiz=d=='n'||d=='s';return horiz?{x:RPW/2-16,y:d=='n'?0:RPH-18,w:32,h:18}:{x:d=='w'?0:RPW-16,y:RPH/2-16,w:16,h:32}}
function rectsHit(a,b,pad=2){return a.x<b.x+b.w+pad&&a.x+a.w>b.x-pad&&a.y<b.y+b.h+pad&&a.y+a.h>b.y-pad}
function artHitsDoor(a,doors){for(const d of Object.keys(doors||{}))if(rectsHit(a,doorRect(d),2))return d;return null}
function artHitsList(a,list,pad=3){for(const o of list||[])if(rectsHit(a,o,pad))return o;return null}
const FOG_COL={1:'#6a5a40',2:'#4a2a6a',3:'#8a7a50',4:'#6a3a20',5:'#1a4a30',hub:'#1a3a38'};

// ---- v0.6 generation: seeded NFT wall art + steam vents, never covering doors ----
function v6Avoid(room){const o={};for(const d in (room.doors||{}))o[d]=room.doors[d];for(const d in (room.secretDoors||{}))o[d]=room.secretDoors[d];return o}
function v6PlaceArt(room,hub){
  if(!room||!NFT_PIECES||!NFT_PIECES.length)return room&&(room.art=room.art||[]),room&&room.art;
  const R=RNG(hash((room.seed||1)+':v6art'));
  const avoid=v6Avoid(room),art=[],used=[];
  const tryPut=(a)=>{if(a.x<1||a.y<0||a.x+a.w>RPW-1||a.y+a.h>RPH-2)return 0;if(artHitsDoor(a,avoid))return 0;if(artHitsList(a,used,4))return 0;art.push(a);used.push(a);return 1};
  const pick=()=>NFT_PIECES[R.int(NFT_PIECES.length)];
  const style=pc=>{const torn=R.chance(.16),tilt=R.chance(.22)?(R()-.5)*.2:0,flip=R.chance(.12);
    const frame=torn?R.pick(['torn','tape']):R.pick(['wood','gold','chrome','tape','iron']);
    const tint=R.chance(.3)?R.pick(['toast','butter','glitch','pyrite']):null;
    return {id:pc.id,torn,tilt,flip,frame,tint,anim:pc.anim||0}};
  if(hub||room.kind=='hub'){
    const slots=[[6,44,16,24,'w'],[218,44,16,24,'e'],[24,18,20,16,'n'],[186,18,20,16,'n']];
    const seen=new Set();
    for(const[x,y,w,h,wall] of slots){let pc=pick(),g=0;while(seen.has(pc.id)&&g++<40)pc=pick();seen.add(pc.id);const s=style(pc);tryPut({...s,x,y,w,h,wall,gallery:1})}
    room.art=art;return art}
  const n=room.kind=='shop'||room.kind=='treasure'?2:room.kind=='secret'?2:2+R.int(3);
  const bands=[[20,36],[50,78],[162,190],[208,226]];
  if(!room.doors||room.doors.n==null)bands.splice(2,0,[100,140]);
  // shuffle bands
  for(let i=bands.length-1;i>0;i--){const j=R.int(i+1),[a,b]=[bands[i],bands[j]];bands[i]=b;bands[j]=a}
  let placed=0;
  for(const[lo,hi] of bands){if(placed>=n)break;const pc=pick(),s=style(pc),w=16+R.int(10),h=14+R.int(6),x=lo+R.int(Math.max(1,hi-lo-w)),y=2+R.int(3);
    if(tryPut({...s,x,y,w,h,wall:'n'}))placed++}
  if(R.chance(.55)&&room.kind!='start'){
    const wall=R.chance(.5)?'w':'e',w=12+R.int(4),h=18+R.int(8),x=wall=='w'?2:RPW-2-w,y=R.chance(.5)?22+R.int(18):92+R.int(12),pc=pick(),s=style(pc);
    tryPut({...s,x,y,w,h,wall})}
  room.art=art;return art}
function v6PlaceVents(room){
  if(!room||room.kind=='hub')return room&&(room.vents=room.vents||[]),room&&room.vents;
  const R=RNG(hash((room.seed||1)+':vent')),n=R.chance(.55)?1+R.int(2):0,vents=[],g=room.grid,pits=room.pits;
  const doorCells=new Set();for(const d in (room.doors||{})){const t=typeof DOOR_TILE!=='undefined'?DOOR_TILE[d]:null;if(t)doorCells.add(t[1]*13+t[0])}
  let guard=40;
  while(vents.length<n&&guard--){const tx=1+R.int(11),ty=1+R.int(5),i=ty*13+tx;if(g&&g[i])continue;if(pits&&pits[i])continue;if(doorCells.has(i))continue;
    const x=(tx+1)*TILE+8,y=(ty+1)*TILE+10;if(vents.some(v=>Math.hypot(v.x-x,v.y-y)<24))continue;
    vents.push({x,y,k:R.chance(.4)?'chimney':'steam'})}
  room.vents=vents;return vents}
function v6Decorate(F){if(!F||!F.rooms)return F;for(const r of F.rooms){if(r.hidden)continue;v6PlaceArt(r,0);v6PlaceVents(r)}return F}
function v6DecorateHub(room){v6PlaceArt(room,1);room.vents=room.vents||[{x:56,y:18,k:'chimney'},{x:70,y:18,k:'steam'}];return room}
{const _gf=genFloor;genFloor=function(seed,floor,pool,used){const F=_gf(seed,floor,pool,used);v6Decorate(F);return F}}
function setArt(list){const R=GS.run&&GS.run.room;if(!R)return;R.art=(list||[]).map(a=>{if(Array.isArray(a)){const pc=NFT_PIECES[a[0]]||NFT_PIECES[0];return {id:typeof a[0]==='string'?a[0]:pc.id,x:a[1],y:a[2],w:a[3]||18,h:a[4]||16,wall:a[5]||'n',frame:a[6]||'wood',tilt:0,torn:0,flip:0,tint:null,anim:pc&&pc.anim||0}}return {...a}})}
function setVents(list){const R=GS.run&&GS.run.room;if(!R)return;R.vents=(list||[]).map(v=>Array.isArray(v)?{x:v[0],y:v[1],k:v[2]||'steam'}:{...v})}

// ---- v0.7 data: Isaac-style room shapes, pit styles, keys/bombs, deals, curses, transformations ----
const V7_SHAPES={
 '1x1':{cells:[[0,0]],bw:1,bh:1},
 '2x1':{cells:[[0,0],[1,0]],bw:2,bh:1},
 '1x2':{cells:[[0,0],[0,1]],bw:1,bh:2},
 '2x2':{cells:[[0,0],[1,0],[0,1],[1,1]],bw:2,bh:2},
 L0:{cells:[[0,0],[1,0],[0,1]],bw:2,bh:2,miss:[1,1]},
 L1:{cells:[[0,0],[1,0],[1,1]],bw:2,bh:2,miss:[0,1]},
 L2:{cells:[[1,0],[0,1],[1,1]],bw:2,bh:2,miss:[0,0]},
 L3:{cells:[[0,0],[0,1],[1,1]],bw:2,bh:2,miss:[1,0]},
 closet:{cells:[[0,0]],bw:1,bh:1,closet:1}
};
const PIT_STYLES=['stone','void','grid','butter','coil','magma'];
const PIT_STYLE_FOR={1:['stone','stone','void'],2:['void','grid','void','stone'],3:['butter','stone','void'],4:['coil','magma','coil','grid']};
const TOAST_SET=['toaster','crust','butter'];
const V7_CURSES={
 static:{name:'CURSE OF THE STATIC',d:'THE MINIMAP IS GONE.'},
 crumbs:{name:'CURSE OF THE CRUMBS',d:'IT GOT DARKER IN HERE.'},
 quiet:{name:'CURSE OF THE QUIET',d:'SECRET WALLS GIVE WEAKER HINTS.'}
};
const BURNT_DEALS=[
 {id:'burnt-tooth',name:'BURNT TOOTH',d:'+1 DAMAGE. YOU TAKE +1 FROM HITS.',fx:P=>{P.dmg+=1;P.vuln=(P.vuln||0)+1}},
 {id:'burnt-speed',name:'SCORCHED SNEAKERS',d:'SPEED UP. MAX HP -1.',fx:P=>{P.spd+=.22;P.maxhp=Math.max(2,P.maxhp-1);if(P.hp>P.maxhp)P.hp=P.maxhp}},
 {id:'burnt-blank',name:'ASH BLANK',d:'+2 BLANKS. CURSE OF THE CRUMBS THIS FLOOR.',fx:P=>{P.blanks+=2;if(GS.run)GS.run.curse=GS.run.curse||'crumbs'}}
];
const GOLDEN_DEALS=[
 {id:'gold-crust',name:'GOLDEN CRUST',d:'+1 HEART CONTAINER.',fx:P=>{P.maxhp+=2;P.hp+=2}},
 {id:'gold-luck',name:'GILDED LUCK',d:'MORE PICKUPS. A LITTLE SLOWER.',fx:P=>{P.luck=(P.luck||0)+1;P.spd=Math.max(.8,P.spd-.08)}},
 {id:'gold-key',name:'MASTER SLICE',d:'+2 KEYS, +1 BOMB.',fx:P=>{P.keys=(P.keys||0)+2;P.bombs=(P.bombs||0)+1}}
];
const CRUMB_FX=[
 {id:'yum',name:'BUTTERED',d:'HEAL 1 HEART',fx:P=>{P.hp=Math.min(P.maxhp,P.hp+2)}},
 {id:'ouch',name:'BURNT',d:'TAKE A NIBBLE',fx:P=>{if(!P.god){P.hp=Math.max(1,P.hp-1);P.inv=40}}},
 {id:'zip',name:'SPEED CRUMB',d:'SPEED UP THIS FLOOR',fx:P=>{P.spd+=.2;P.v7zip=1}},
 {id:'jam',name:'SLOW JAM',d:'SLOWED FOR A WHILE',fx:P=>{P.slow=Math.max(P.slow||0,300)}},
 {id:'boom',name:'POPPED',d:'BOMBS +2',fx:P=>{P.bombs=(P.bombs||0)+2}},
 {id:'key',name:'LUCKY FLAKE',d:'KEYS +1',fx:P=>{P.keys=(P.keys||0)+1}},
 {id:'blank',name:'SOFT CRUMB',d:'BLANK +1',fx:P=>{P.blanks+=1}},
 {id:'glitch',name:'STATIC CRUMB',d:'A SHORT GLITCH BURST',fx:P=>{GS.glitch=Math.max(GS.glitch||0,24);GS.ca=Math.max(GS.ca||0,10)}}
];
Object.assign(ITEMS,{
 toastlord:{name:'TOAST LORD',d:'3 TOAST ITEMS: A VISIBLE ASCENSION.',sig:1},
 crumbpack:{name:'CRUMB SACK',d:'A MYSTERY CRUMB. IDENTIFY ON USE.',fx:P=>{P.crumbs=(P.crumbs||0)+1}}
});
if(typeof ITEM_ART!=='undefined'){
 ITEM_ART.toastlord=["....yyyy....","...yoyyoy...","..yyyyyyyy..",".kkkkkkkkkk.",".kssssssssk.",".skkskkskks.",".kssssssssk.",".ksSssssSsk.",".kSSSSSSSSk.","..kk....kk..","............","............"];
 ITEM_ART.crumbpack=["....kkkk....","...khhhhk...","..khHHHHHk..",".khHHkkHHhk.",".khHHHHHHhk.",".khHHkHHHhk.",".khHHHHHHhk.",".kkhhhhhkk..","..kkkkkkkk..","............","............","............"];
 if(typeof hdify==='function'){hdify('i_toastlord',ITEM_ART.toastlord);hdify('i_crumbpack',ITEM_ART.crumbpack)}
}

function Rsz(r){r=r||(GS.run&&GS.run.room)||(GS.hub&&GS.hub.room);const closet=r&&r.shape=='closet';
 const bw=(r&&r.bw)||1,bh=(r&&r.bh)||1;
 const gw=r&&r.gw||(closet?7:13*bw),gh=r&&r.gh||(closet?7:7*bh);
 return {r,gw,gh,n:gw*gh,pw:(gw+2)*TILE,ph:(gh+2)*TILE,rw:gw+2,rh:gh+2,bw,bh,closet:!!closet}}
function roomCells(r){if(r.cells&&r.cells.length)return r.cells;return[{gx:r.gx,gy:r.gy,ox:0,oy:0}]}
function roomHasCell(r,gx,gy){return roomCells(r).some(c=>c.gx==gx&&c.gy==gy)}
function gi(r,x,y){return y*((r&&r.gw)||13)+x}
function inFloor(r,x,y){const S=Rsz(r);return x>=0&&y>=0&&x<S.gw&&y<S.gh}
function cellOccupied(r,ox,oy){const sh=V7_SHAPES[r.shape||'1x1'];return sh.cells.some(([x,y])=>x==ox&&y==oy)}
function v7Sized(r){return!!(r&&((r.bw||1)>1||(r.bh||1)>1||(r.gw&&r.gw!==13)||(r.gh&&r.gh!==7)))}
function doorTiles(r){const S=Rsz(r),out=[],cells=roomCells(r),orig=cells.find(c=>c.orig)||cells[0]||{gx:r.gx,gy:r.gy,ox:0,oy:0};
 const ox=orig.ox||0,oy=orig.oy||0,midX=ox*13+6,midY=oy*7+3;
 const pos={n:[midX,0],s:[midX,S.gh-1],w:[0,midY],e:[S.gw-1,midY]};
 const useStd=!v7Sized(r);
 const doors=r._v7doors||r.doors||{},secrets=r._v7secret||r.secretDoors||{};
 for(const d in doors){const[x,y]=useStd?DOOR_TILE[d]:pos[d];out.push({d,x,y,to:doors[d],ox,oy,gx:orig.gx,gy:orig.gy})}
 for(const d in secrets){const[x,y]=useStd?DOOR_TILE[d]:pos[d];out.push({d,x,y,to:secrets[d],ox,oy,gx:orig.gx,gy:orig.gy,secret:1})}
 return out}
function doorTo(r,d){const doors=r._v7doors||r.doors,secrets=r._v7secret||r.secretDoors;if(doors&&doors[d]!=null)return doors[d];if(secrets&&secrets[d]!=null)return secrets[d];return null}
function doorTileAt(r,d,px){const list=doorTiles(r).filter(t=>t.d==d);if(!list.length){const t=DOOR_TILE[d];return t?{d,x:t[0],y:t[1],to:doorTo(r,d)}:null}
 if(px==null)return list[0];let best=list[0],bd=1e9;for(const t of list){const dlt=Math.abs((t.x+1)*TILE+8-px);if(dlt<bd){bd=dlt;best=t}}return best}
function v7Missing(r,ox,oy){const sh=V7_SHAPES[r.shape||'1x1'];if(!sh||!sh.miss)return false;return sh.miss[0]==ox&&sh.miss[1]==oy}
function v7MissingTile(r,fx,fy){if(!r||!v7Sized(r))return false;const ox=(fx/13)|0,oy=(fy/7)|0;if(fx<0||fy<0||fx>=((r.gw)||13)||fy>=((r.gh)||7))return true;return v7Missing(r,ox,oy)||!cellOccupied(r,ox,oy)}
function pitMask(r,x,y){const gw=(r&&r.gw)||13,gh=(r&&r.gh)||7,p=r&&r.pits;if(!p)return 0;const at=(xx,yy)=>xx>=0&&yy>=0&&xx<gw&&yy<gh&&!!v7PitVal(r,xx,yy);let m=0;if(at(x,y-1))m|=1;if(at(x+1,y))m|=2;if(at(x,y+1))m|=4;if(at(x-1,y))m|=8;if(at(x+1,y-1))m|=16;if(at(x+1,y+1))m|=32;if(at(x-1,y+1))m|=64;if(at(x-1,y-1))m|=128;return m}
function v7PitVal(r,x,y){const gw=(r&&r.gw)||13,p=r&&r.pits;if(!p||!inFloor(r,x,y))return 0;const v=p[y*gw+x];if(v===1)return 1;if(v===3){const br=r.bridges&&r.bridges.find(b=>b.i==y*gw+x);return br&&!br.on?1:0}return 0}
function pitStyleOf(r,floor){if(r&&r.pitStyle)return r.pitStyle;const pack=PIT_STYLE_FOR[Math.min(floor||1,4)]||PIT_STYLES;return pack[0]}

// ---- v0.7 floor decorate: expand rooms into Isaac-style shapes, vary pits, special rooms ----
function v7WalkGrid(r){const S=Rsz(r),g=new Uint8Array(S.n);
 const src=r.grid7||r.grid;const sw=r.grid7?S.gw:13,sh=r.grid7?S.gh:7;
 if(src){for(let y=0;y<S.gh;y++)for(let x=0;x<S.gw;x++){
  if(v7MissingTile(r,x,y)){g[y*S.gw+x]=1;continue}
  if(y<sh&&x<sw)g[y*S.gw+x]=src[y*sw+x]?1:0}}
 if(r.pits)for(let i=0;i<S.n;i++)if(v7PitVal(r,i%S.gw,(i/S.gw)|0))g[i]=1;
 return g}
function v7Reach(r,from){const S=Rsz(r),seen=new Uint8Array(S.n),g=v7WalkGrid(r);
 const s=from[0]+from[1]*S.gw;if(s<0||s>=S.n||g[s])return seen;seen[s]=1;const q=[s];
 while(q.length){const c=q.shift(),x=c%S.gw,y=(c/S.gw)|0;
  for(const[dx,dy]of[[0,-1],[0,1],[-1,0],[1,0]]){const nx=x+dx,ny=y+dy;if(!inFloor(r,nx,ny)||v7MissingTile(r,nx,ny))continue;
   const i=ny*S.gw+nx;if(seen[i]||g[i])continue;seen[i]=1;q.push(i)}}
 return seen}
function v7DoorLane(r,x,y){for(const t of doorTiles(r))if(Math.abs(t.x-x)+Math.abs(t.y-y)<2)return true;return false}
function v7FreeTile(r,x,y){const S=Rsz(r);if(!inFloor(r,x,y)||v7MissingTile(r,x,y)||v7DoorLane(r,x,y))return false;
 const g=r.grid7||r.grid,w=r.grid7?S.gw:13;if(g&&g[y*w+x])return false;if(r.pits&&(v7PitVal(r,x,y)||r.pits[y*S.gw+x]==2))return false;
 if(r.center&&r.center[0]==x&&r.center[1]==y)return false;
 if((r.props||[]).some(p=>p.x==x&&p.y==y))return false;if((r.spawns||[]).some(s=>s.x==x&&s.y==y))return false;
 if((r.pickups||[]).some(p=>p.x==x&&p.y==y))return false;if((r.traps||[]).some(t=>t.x==x&&t.y==y))return false;return true}
function v7Ok(r){const S=Rsz(r);if(!r.center||r.center[0]<0)return false;
 if(v7MissingTile(r,r.center[0],r.center[1]))return false;
 const seen=v7Reach(r,r.center);if(!seen[r.center[1]*S.gw+r.center[0]])return false;
 for(const t of doorTiles(r))if(!seen[t.y*S.gw+t.x])return false;
 if(!(r.spawns||[]).every(s=>s.t=='boss'||s.t=='mini'||(s.x>=0&&seen[s.y*S.gw+s.x])))return false;
 if(!(r.pickups||[]).every(p=>p.x<0||seen[p.y*S.gw+p.x]))return false;
 for(const p of r.props||[])if(p.k=='cage'){let touch=false;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=p.x+dx,ny=p.y+dy;if(inFloor(r,nx,ny)&&seen[ny*S.gw+nx])touch=true}if(!touch)return false}
 let free=0;for(let i=0;i<S.n;i++)if(!v7WalkGrid(r)[i]&&seen[i]&&!v7MissingTile(r,i%S.gw,(i/S.gw)|0))free++;
 return free>=Math.max(28,S.n*.32)}
function v7FillPits(r){if(v7Ok(r))return;if(!r.pits)return;const S=Rsz(r);
 const need=[];for(const t of doorTiles(r))need.push([t.x,t.y]);if(r.center)need.push(r.center);
 for(const s of r.spawns||[])if(s.t!='boss')need.push([s.x,s.y]);for(const p of r.pickups||[])need.push([p.x,p.y]);
 for(const[x,y]of need)if(inFloor(r,x,y)&&r.pits[y*S.gw+x]==1)r.pits[y*S.gw+x]=0;
 if(v7Ok(r))return;
 const base=v7WalkGrid(Object.assign({},r,{pits:new Uint8Array(S.n)}));
 const open=v7Reach(Object.assign({},r,{pits:new Uint8Array(S.n)}),r.center);
 for(const[tx,ty]of need){if(!inFloor(r,tx,ty)||!open[ty*S.gw+tx])continue;if(v7Reach(r,r.center)[ty*S.gw+tx])continue;
  const prev=new Int16Array(S.n).fill(-1),start=r.center[1]*S.gw+r.center[0],q=[start];prev[start]=start;
  while(q.length){const c=q.shift();if(c==ty*S.gw+tx)break;const cx=c%S.gw,cy=(c/S.gw)|0;
   for(const[dx,dy]of[[0,-1],[0,1],[-1,0],[1,0]]){const nx=cx+dx,ny=cy+dy;if(!inFloor(r,nx,ny)||v7MissingTile(r,nx,ny))continue;const i=ny*S.gw+nx;if(prev[i]>=0||base[i])continue;prev[i]=c;q.push(i)}}
  if(prev[ty*S.gw+tx]>=0){let c=ty*S.gw+tx;while(c!=prev[c]&&c>=0){r.pits[c]=r.pits[c]==1?0:r.pits[c];c=prev[c]}}}
 if(!v7Ok(r)){for(let i=0;i<S.n;i++)if(r.pits[i]==1)r.pits[i]=0}}
function v7Occupied(F){const s=new Set();for(const r of F.rooms){if(r.hidden)continue;for(const c of roomCells(r))s.add(c.gx+','+c.gy)}return s}
function v7CanShape(r,shape,ox0,oy0,occ){const sh=V7_SHAPES[shape];if(!sh||sh.closet)return null;
 if(!sh.cells.some(([x,y])=>x==ox0&&y==oy0))return null;
 for(const d of Object.keys(r.doors||{}).concat(Object.keys(r.secretDoors||{}))){
  const[dx,dy]=DIRS[d];if(sh.cells.some(([x,y])=>x==ox0+dx&&y==oy0+dy))return null;
  if(d=='n'&&oy0!==0)return null;if(d=='s'&&oy0!==sh.bh-1)return null;if(d=='w'&&ox0!==0)return null;if(d=='e'&&ox0!==sh.bw-1)return null}
 const cells=[];
 for(const[cx,cy]of sh.cells){const gx=r.gx-ox0+cx,gy=r.gy-oy0+cy;
  if(gx<0||gy<0||gx>=GW||gy>=GH)return null;
  if(gx===r.gx&&gy===r.gy){cells.push({gx,gy,ox:cx,oy:cy,orig:1});continue}
  if(occ.has(gx+','+gy))return null;cells.push({gx,gy,ox:cx,oy:cy})}
 for(const c of cells){if(c.orig)continue;for(const d in DIRS){const[dx,dy]=DIRS[d],k=(c.gx+dx)+','+(c.gy+dy);
  if(occ.has(k)&&!cells.some(o=>o.gx==c.gx+dx&&o.gy==c.gy+dy))return null}}
 return cells}

function v7SeamBands(r){const bands=[];if(!r||!v7Sized(r))return bands;
 const occ=(ox,oy)=>cellOccupied(r,ox,oy);
 for(const c of roomCells(r)){
  if(occ(c.ox+1,c.oy))bands.push({x:(c.ox+1)*13*TILE,y:c.oy*7*TILE,w:2*TILE,h:9*TILE});
  if(occ(c.ox,c.oy+1))bands.push({x:c.ox*13*TILE,y:(c.oy+1)*7*TILE,w:15*TILE,h:2*TILE});
 }
 return bands}
function v7HitsSeam(r,x,y,w,h){w=w||0;h=h||0;const pad=3;
 for(const b of v7SeamBands(r))if(x<b.x+b.w+pad&&x+w>b.x-pad&&y<b.y+b.h+pad&&y+h>b.y-pad)return true;
 return false}
function v7StripSeamDecor(r){if(!r||!v7Sized(r))return;
 const hit=(x,y,w,h)=>v7HitsSeam(r,x,y,w,h);
 if(r.art)r.art=r.art.filter(a=>!hit(a.x,a.y,a.w||16,a.h||16));
 if(r.vents)r.vents=r.vents.filter(v=>!hit(v.x-4,v.y-2,8,6));
 if(r.candles)r.candles=r.candles.filter(c=>!hit(c.x-2,c.y-2,6,6));
 if(r.lights)r.lights=r.lights.filter(L=>!hit(L.x-2,L.y-2,6,6));
 if(r.tvs)r.tvs=r.tvs.filter(tv=>!hit(tv.x,tv.y,tv.w||12,tv.h||10));
}

function v7ApplyShape(r,shape,cells,floor,RR){const sh=V7_SHAPES[shape],orig=cells.find(c=>c.orig)||cells[0];
 r.shape=shape;r.bw=sh.bw;r.bh=sh.bh;r.cells=cells;r.gw=13*sh.bw;r.gh=7*sh.bh;
 const ox=orig.ox,oy=orig.oy;
 const shift=(arr,xy)=>{if(!arr)return;for(const o of arr){if(o.x!=null)o.x+=ox*13;if(o.y!=null)o.y+=oy*7}};
 shift(r.spawns);shift(r.pickups);shift(r.props);shift(r.traps);shift(r.tl);
 if(ox||oy)r.terrain=[]; else if(r.terrain)r.terrain=r.terrain.filter(c=>c.x>=0&&c.y>=0&&c.x<=12&&c.y<=6);
 if(r.center)r.center=[r.center[0]+ox*13,r.center[1]+oy*7];
 if(r.art)for(const a of r.art){a.x+=(ox*13)*TILE;a.y+=(oy*7)*TILE}
 if(r.vents)for(const v of r.vents){v.x+=(ox*13)*TILE;v.y+=(oy*7)*TILE}
 if(r.candles)for(const c of r.candles){c.x+=(ox*13)*TILE;c.y+=(oy*7)*TILE}
 if(r.lights)for(const L of r.lights){L.x+=(ox*13)*TILE;L.y+=(oy*7)*TILE}
 const old=r.pits||new Uint8Array(91);r.pits13=old;r.pits=new Uint8Array(r.gw*r.gh);
 for(let y=0;y<7;y++)for(let x=0;x<13;x++)if(old[y*13+x])r.pits[(y+oy*7)*r.gw+(x+ox*13)]=old[y*13+x];
 r.grid7=new Uint8Array(r.gw*r.gh);
 const og=r.grid||new Uint8Array(91);
 for(let y=0;y<7;y++)for(let x=0;x<13;x++)r.grid7[(y+oy*7)*r.gw+(x+ox*13)]=og[y*13+x]||0;
 for(let y=0;y<r.gh;y++)for(let x=0;x<r.gw;x++)if(v7MissingTile(r,x,y))r.grid7[y*r.gw+x]=1;
 r.bg=null;v7AddPits(r,RR,floor);v7StylePits(r,floor,RR);v7FillPits(r);v7SlicePits13(r);v7StripSeamDecor(r)}
function v7SlicePits13(r){const orig=(r.cells||[]).find(c=>c.orig)||{ox:0,oy:0};const a=new Uint8Array(91);
 if(r.pits){for(let y=0;y<7;y++)for(let x=0;x<13;x++){const v=r.pits[(y+orig.oy*7)*r.gw+(x+orig.ox*13)];a[y*13+x]=v==1?1:0}}
 r.pits13=a}
function v7Stamp(pits,gw,gh,x,y,v){if(x>=0&&y>=0&&x<gw&&y<gh)pits[y*gw+x]=v}
function v7AddPits(r,RR,floor){if(r.kind=='shop'||r.kind=='treasure'||r.kind=='start'||r.kind=='secret')return;
 const S=Rsz(r),gw=S.gw,gh=S.gh;r.pits=r.pits||new Uint8Array(S.n);
 const blocked=(x,y)=>!inFloor(r,x,y)||v7MissingTile(r,x,y)||v7DoorLane(r,x,y)||(r.grid7||r.grid)[r.grid7?(y*gw+x):(y*13+x)]||(r.center&&r.center[0]==x&&r.center[1]==y)||(r.props||[]).some(p=>p.x==x&&p.y==y&&(p.k=='cage'||p.k=='terminal'));
 const shapes=['hole','trench','ring','checker','moat','hole'];
 const nPat=v7Sized(r)?1+RR.int(2+(floor>2?1:0)):(RR()<(floor==1?.55:.7)?1:0);
 for(let n=0;n<nPat;n++){const kind=RR.pick(shapes),prev=r.pits.slice();
  if(kind=='hole'){const w=1+RR.int(2),h=1+RR.int(2),x=1+RR.int(Math.max(1,gw-w-2)),y=1+RR.int(Math.max(1,gh-h-2));
   for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(!blocked(x+i,y+j))v7Stamp(r.pits,gw,gh,x+i,y+j,1)}
  else if(kind=='trench'){if(RR()<.6){const y=1+RR.int(Math.max(1,gh-2)),x=1+RR.int(3),len=Math.min(gw-x-1,4+RR.int(gw>13?8:4));for(let i=0;i<len;i++)if(!blocked(x+i,y))v7Stamp(r.pits,gw,gh,x+i,y,1)}
   else{const x=1+RR.int(Math.max(1,gw-2)),y=1+RR.int(2),len=Math.min(gh-y-1,3+RR.int(gh>7?5:3));for(let i=0;i<len;i++)if(!blocked(x,y+i))v7Stamp(r.pits,gw,gh,x,y+i,1)}}
  else if(kind=='ring'){const x=2+RR.int(Math.max(1,gw-7)),y=1+RR.int(Math.max(1,gh-6)),w=3+RR.int(3),h=3+RR.int(2);
   for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(i==0||j==0||i==w-1||j==h-1)if(!blocked(x+i,y+j))v7Stamp(r.pits,gw,gh,x+i,y+j,1)}
  else if(kind=='checker'){const x=2+RR.int(Math.max(1,gw-8)),y=1+RR.int(Math.max(1,gh-5)),w=3+RR.int(4),h=3+RR.int(2);
   for(let j=0;j<h;j++)for(let i=0;i<w;i++)if(((i+j)&1)==0&&!blocked(x+i,y+j))v7Stamp(r.pits,gw,gh,x+i,y+j,1)}
  else if(kind=='moat'){const cx=(r.pickups&&r.pickups[0])?r.pickups[0].x:(r.center?r.center[0]:(gw/2|0)),cy=(r.pickups&&r.pickups[0])?r.pickups[0].y:(r.center?r.center[1]:(gh/2|0));
   for(const[dx,dy]of[[-2,0],[-2,1],[-2,-1],[-1,-2],[0,-2],[1,-2],[2,-1],[2,0],[2,1],[1,2],[0,2],[-1,2]])if(!blocked(cx+dx,cy+dy))v7Stamp(r.pits,gw,gh,cx+dx,cy+dy,1)}
  if(!v7Ok(r))r.pits=prev}
 // crumbling lips
 r.crumble=r.crumble||[];
 if(RR()<(floor>=2?.55:.35)){for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){if(r.pits[y*gw+x]||blocked(x,y))continue;
  let n=0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]])if(inFloor(r,x+dx,y+dy)&&r.pits[(y+dy)*gw+(x+dx)]==1)n++;
  if(n>=1&&RR()<(n>=2?.4:.12)){r.pits[y*gw+x]=2;r.crumble.push({x,y,t:0})}}}
 // retracting bridges on later floors
 r.bridges=r.bridges||[];
 if(floor>=3&&v7Sized(r)&&RR()<.7){const cand=[];for(let i=0;i<S.n;i++)if(r.pits[i]==1)cand.push(i);
  RR.shuffle(cand);for(const i of cand.slice(0,1+RR.int(2))){r.pits[i]=3;r.bridges.push({i,on:1,t:RR.int(80),period:140+RR.int(80)})}}
 v7FillPits(r)}
function v7StylePits(r,floor,RR){const pack=PIT_STYLE_FOR[Math.min(floor||1,4)]||PIT_STYLES;r.pitStyle=RR.pick(pack);
 if(r.kind=='boss'&&floor>=3)r.pitStyle=RR.pick(['magma','coil']);if(r.kind=='secret')r.pitStyle=RR.pick(['void','grid'])}
function v7MakeCloset(r,RR){if(v7Sized(r)||r.kind!='normal')return false;
 const g=r.grid,bak=Uint8Array.from(g),keep=new Uint8Array(91);r._preCloset=bak;
 for(const d of Object.keys(r.doors||{}).concat(Object.keys(r.secretDoors||{}))){const[x,y]=DOOR_TILE[d];keep[y*13+x]=1;
  const tx=r.center[0],ty=r.center[1];let cx=x,cy=y;for(let k=0;k<16&&(cx!=tx||cy!=ty);k++){if(Math.abs(tx-cx)>=Math.abs(ty-cy))cx+=Math.sign(tx-cx);else cy+=Math.sign(ty-cy);if(cx>=0&&cy>=0&&cx<13&&cy<7)keep[cy*13+cx]=1}}
 keep[r.center[1]*13+r.center[0]]=1;
 for(const s of r.spawns||[])keep[s.y*13+s.x]=1;for(const p of r.pickups||[])keep[p.y*13+p.x]=1;
 for(const p of r.props||[])if(p.x>=0&&p.y>=0&&p.x<13&&p.y<7)keep[p.y*13+p.x]=1;
 for(let y=0;y<7;y++)for(let x=0;x<13;x++){const inn=x>=3&&x<=9&&y>=1&&y<=5;if(!inn&&!keep[y*13+x])g[y*13+x]=1}
 r.shape='closet';r.bw=1;r.bh=1;r.gw=13;r.gh=7;r.bg=null;v5FillPits(r);if(v5Ok(r))return true;g.set(bak);r.shape='1x1';r.bg=null;return false}
function v7PlaceSuper(F,RR,floor){floor=floor||1;const occ=v7Occupied(F);const secrets=F.rooms.filter(r=>r.kind=='secret'&&!r.hidden);
 if(secrets.length>=2)return;const hosts=F.rooms.filter(r=>!r.hidden&&r.kind!='boss'&&r.kind!='secret'&&Object.keys(r.secretDoors||{}).length==0);
 RR.shuffle(hosts);
 for(const h of hosts){for(const d of RR.shuffle(Object.keys(DIRS))){
  const[dx,dy]=DIRS[d],gx=h.gx+dx,gy=h.gy+dy;if(gx<0||gy<0||gx>=GW||gy>=GH||occ.has(gx+','+gy))continue;
  // don't touch other rooms
  let adj=0,bad=false;for(const e in DIRS){const[ex,ey]=DIRS[e],k=(gx+ex)+','+(gy+ey);if(occ.has(k)){adj++;const o=F.rooms.find(r=>roomHasCell(r,gx+ex,gy+ey));if(o&&(o.kind=='boss'||o.id==F.boss))bad=true}}
  if(bad||adj>1)continue;
  const s={id:F.rooms.length,gx,gy,dist:99,kind:'secret',super:1,doors:{},secretDoors:{},seed:RR.int(1e9),visited:false,seen:false,secretOpen:{},crack:{},live:null,props:[],pickups:[],spawns:[],cleared:true,pits:new Uint8Array(91),traps:[],grid:new Uint8Array(91),center:[6,3],theme:floor};
  s.secretDoors[OPP[d]]=h.id;h.secretDoors[d]=s.id;
  // modest loot
  s.pickups=[{t:'item',id:'glizzy',x:6,y:3,ped:1},{t:'bomb',v:2,x:4,y:3},{t:'key',v:1,x:8,y:3}];
  F.rooms.push(s);occ.add(gx+','+gy);return s}}}
function v7ConvertSpecial(F,floor,RR){const kinds=['shrine','challenge','arcade','curse'];
 const cand=F.rooms.filter(r=>r.kind=='normal'&&!r.hidden&&r.shape!='closet'&&!r.arena);
 RR.shuffle(cand);const n=1+(RR()<.4&&cand.length>3?1:0);
 for(let i=0;i<n&&i<cand.length;i++){const r=cand[i],k=RR.pick(kinds);r.kind=k;r.special=k;
  r.terrain=[];
  if(k=='shrine'){r.spawns=[];r.arena=0;r.shrineUses=2;r.cleared=true}
  else if(k=='challenge'){r.arena=1;r.waves=3;r.wave=0;r.spawns=r.spawns||[]}
  else if(k=='arcade'){r.spawns=[];r.cleared=true;r.pickups=r.pickups||[];if(!(r.pickups||[]).some(p=>p.x==r.center[0]&&p.y==r.center[1]))r.pickups.push({t:'slot',x:r.center[0],y:r.center[1],ped:1})}
  else if(k=='curse'){r.curseTax=1;r.pickups=(r.pickups||[]).concat([{t:'item',id:RR.pick(BASE_POOL),x:r.center[0],y:r.center[1],ped:1}])}}}
function v7AddRocks(F,RR){for(const r of F.rooms){if(r.hidden||r.kind=='shop'||r.kind=='start'||r.kind=='hub'||r.kind=='treasure')continue;
  if(RR()>.55)continue;const S=Rsz(r);const n=1+RR.int(r.kind=='secret'?1:2);
  const cand=[];for(let y=1;y<S.gh-1;y++)for(let x=1;x<S.gw-1;x++)if(v7FreeTile(r,x,y))cand.push([x,y]);
  RR.shuffle(cand);for(let k=0;k<n&&k<cand.length;k++){const[x,y]=cand[k];r.props=r.props||[];r.props.push({k:RR()<(r.kind=='secret'?.5:.18)?'tinted':'rock',x,y})}}}
function v7AddKeysBombs(F,RR,floor){for(const r of F.rooms){if(r.hidden||r.kind=='shop')continue;const S=Rsz(r);
  const cand=[];for(let y=1;y<S.gh-1;y++)for(let x=1;x<S.gw-1;x++)if(v7FreeTile(r,x,y))cand.push([x,y]);RR.shuffle(cand);let i=0;
  if(RR()<.22&&cand[i]){const[x,y]=cand[i++];r.pickups=r.pickups||[];r.pickups.push({t:RR()<.5?'key':'bomb',v:1,x,y})}
  if(r.kind=='treasure'&&RR()<.85&&cand[i]){const[x,y]=cand[i++];r.pickups=r.pickups||[];r.pickups.push({t:'chest',lock:1,x,y})}
  if(RR()<.12&&cand[i]){const[x,y]=cand[i++];r.pickups=r.pickups||[];r.pickups.push({t:'crumb',x,y})}}}
function v7Expand(F,floor,RR){const occ=v7Occupied(F);
 const tryPut=(r,shapes)=>{for(const shape of shapes){const sh=V7_SHAPES[shape];if(!sh||sh.closet)continue;const opts=[];
  for(const[ox,oy]of sh.cells){const cells=v7CanShape(r,shape,ox,oy,occ);if(cells)opts.push({cells,shape})}
  if(!opts.length)continue;const pick=opts[RR.int(opts.length)];v7ApplyShape(r,pick.shape,pick.cells,floor,RR);
  for(const c of pick.cells)occ.add(c.gx+','+c.gy);return pick.shape}return null};
 // later-floor 2x2 boss
 if(floor>=3){const boss=F.rooms[F.boss];if(boss&&!v7Sized(boss))tryPut(boss,['2x2','L0','L1'])}
 const normals=F.rooms.filter(r=>r.kind=='normal'&&!r.hidden);RR.shuffle(normals);
 let n2=0,nL=0,nH=0,nC=0;
 for(const r of normals){if(v7Sized(r))continue;
  if(n2< (floor>=2?1:0) && RR()<.55 && tryPut(r,['2x2'])){n2++;continue}
  if(nL<(floor>=1?1:0)+ (floor>=3?1:0) && RR()<.5 && tryPut(r,['L0','L1','L2','L3'])){nL++;continue}
  if(nH<2+(floor>=2?1:0) && tryPut(r,RR()<.5?['2x1','1x2']:['1x2','2x1'])){nH++;continue}}
 // closets from leftover 1x1 normals
 for(const r of normals){if(v7Sized(r)||r.shape=='closet'||nC>=1+(floor>=3?1:0))continue;if(RR()<.35&&v7MakeCloset(r,RR))nC++}
 // restyle leftover 1x1 pits
 for(const r of F.rooms){if(r.hidden||v7Sized(r)||r.shape=='closet'||r.kind=='miniboss'){if(r&&!r.hidden&&!r.pitStyle)v7StylePits(r,floor,RR);continue}
  if(!r.pitStyle)v7StylePits(r,floor,RR);
  if(r.kind=='normal'&&(!r.pits||!r.pits.some(v=>v))){if(RR()<.5)v7AddPits(r,RR,floor)}
  else if(r.kind=='normal'&&r.pits){const prev=Uint8Array.from(r.pits);v7AddPits(r,RR,floor);if(!v5Ok(r)){r.pits=prev;v5FillPits(r)}v7StylePits(r,floor,RR)}}}
function v7Decorate(F,floor){if(!F||!F.rooms)return F;const RR=RNG(hash(F.seed+':v7:'+floor));
 v7Expand(F,floor,RR);v7ConvertSpecial(F,floor,RR);v7PlaceSuper(F,RR,floor);v7AddRocks(F,RR);v7AddKeysBombs(F,RR,floor);
 for(const r of F.rooms){if(r.hidden)continue;v7Cleanup(r,floor);
  if(r.art&&typeof artHitsDoor=='function'){const doors=Object.assign({},r.doors,r.secretDoors||{});r.art=r.art.filter(a=>!artHitsDoor(a,doors))}
  v7StripSeamDecor(r)}
 F.v7=1;return F}
function v7ClearDoors(r){const drop=(x,y)=>r.props=(r.props||[]).filter(p=>!(p.x==x&&p.y==y));
 for(const d in(r.doors||{})){const[x,y]=DOOR_TILE[d];if(r.grid)r.grid[y*13+x]=0;drop(x,y)}
 if(r.grid7){for(const t of doorTiles(r)){r.grid7[t.y*((r.gw)||13)+t.x]=0;drop(t.x,t.y)}}}
function v7Cleanup(r,floor){v7ClearDoors(r);
 if(v7Sized(r)){v7FillPits(r);v7SlicePits13(r);if(typeof stripBadTraps=='function')stripBadTraps(r);return}
 if(r.pits)v5FillPits(r);if(!r.pitStyle)v7StylePits(r,floor||1,RNG((r.seed||1)^0x51));
 const g=r.grid,w=13;
 r.props=(r.props||[]).filter(p=>{if(p.x<0||p.y<0||p.x>12||p.y>6)return false;if(g&&g[p.y*w+p.x]&&p.k!='cage')return false;if(r.pits&&r.pits[p.y*w+p.x])return false;return true});
 r.pickups=(r.pickups||[]).filter(p=>{if(p.x==null||p.y==null)return true;if(p.x<0||p.y<0||p.x>12||p.y>6)return true;if(g&&g[p.y*w+p.x])return false;if(r.pits&&r.pits[p.y*w+p.x])return false;return true});
 if(typeof stripBadTraps=='function')stripBadTraps(r);
 if(typeof v5Ok=='function'&&r.kind!='secret'&&!v5Ok(r)){
  if(r.pits)r.pits=new Uint8Array(91);
  r.props=(r.props||[]).filter(p=>p.k!='rock'&&p.k!='tinted');
  if(typeof propGrid=='function'&&typeof reachable=='function'&&r.center){
   const seen=reachable(propGrid(r),r.center);
   r.pickups=(r.pickups||[]).filter(p=>p.x==null||p.y==null||(p.x>=0&&p.y>=0&&p.x<13&&p.y<7&&seen[p.y*13+p.x]));
  }
  if(!v5Ok(r)&&r.shape=='closet'&&r._preCloset){r.grid.set(r._preCloset);r.shape='1x1';r.bg=null;if(r.pits)r.pits=new Uint8Array(91)}
 }}
{const _gf=genFloor;genFloor=function(seed,floor,pool,used){const F=_gf(seed,floor,pool,used);v7Decorate(F,floor);return F}}

// ---- v0.7 Toaster Pit crossover items (Crypt-style HD=4 icons, F2P, not pay-to-win) ----
const XOVER_IDS=['rubberskull','smokedet','forkoutlet','breadlord'];
const XOVER_TAG='TOASTER PIT CROSSOVER';
Object.assign(ITEMS,{
 rubberskull:{name:'RUBBER SKULL',d:'SHOTS BOUNCE TO A SECOND FOE.  · '+XOVER_TAG,fx:P=>P.rubber=(P.rubber||0)+1,xover:1},
 smokedet:{name:'SMOKE DETECTOR',d:'WARNS OF TRAPS AND SECRETS. BEEPS NEAR TINTED ROCKS.  · '+XOVER_TAG,fx:P=>{P.smokeDet=(P.smokeDet||0)+1;if(typeof v7SmokeReveal==='function')v7SmokeReveal(P)},xover:1},
 forkoutlet:{name:'FORK IN THE OUTLET',d:'CHAIN LIGHTNING SHOTS. SMALL SELF-ZAP RISK.  · '+XOVER_TAG,fx:P=>{P.forkout=(P.forkout||0)+1;P.chain=(P.chain||0)+1},xover:1},
 breadlord:{name:'THE BREADLORD',d:'A CROWNED BREAD FAMILIAR. COUNTS TOWARD TOAST LORD.  · '+XOVER_TAG,fx:P=>{P.breadlord=(P.breadlord||0)+1},relic:55,xover:1}
});
BASE_POOL.push('rubberskull','smokedet','forkoutlet');
RELIC_SHOP.push('breadlord');

II('rubberskull',P=>{
 P.ell(12,13,8.2,8.6,'#cbbcd9');P.ell(12,11,6.5,5.2,'#e8e0f0');
 P.ell(8.5,11.2,2.2,2.4,'#0b0a0f');P.ell(15.5,11.2,2.2,2.4,'#0b0a0f');
 P.rect(7.2,10.2,2.6,2.6,'#3a2048');P.rect(14.2,10.2,2.6,2.6,'#3a2048');
 P.line(7,9.4,10,12.8,'#0b0a0f');P.line(10,9.4,7,12.8,'#0b0a0f');
 P.line(14,9.4,17,12.8,'#0b0a0f');P.line(17,9.4,14,12.8,'#0b0a0f');
 P.ell(12,16.2,2.4,1.4,'#f4f1e8');P.rect(11,15.6,2,1,'#0b0a0f');
 P.rect(6,20,3,2,'#cbbcd9');P.rect(15,20,3,2,'#cbbcd9');
 P.set(6,8,'#ffffff');P.set(16,7,'#ffffff');
});
II('smokedet',P=>{
 P.rect(10,1,4,4,'#5c6570');P.rect(11,1,2,4,'#c9ccd6');
 P.ell(12,13,9,8.2,'#8a9098');P.ell(12,13,7.4,6.8,'#d0d4d8');
 P.ell(12,13,4.6,4.2,'#5c6570');P.ell(12,13,3.2,3,'#ffd400');
 P.ell(11,12,1.1,1.1,'#fff7a0');P.rect(11,16,2,2,'#ff2045');
 P.rect(4,12,2,2,'#5c6570');P.rect(18,12,2,2,'#5c6570');
});
II('forkoutlet',P=>{
 P.box(4,14,16,8,'#e0a050',2);P.rect(5,15,14,6,'#ffd400');
 P.box(7,16,3,4,'#0b0a0f',1);P.box(14,16,3,4,'#0b0a0f',1);
 P.rect(6,3,2,13,'#c9ccd6');P.rect(16,3,2,13,'#c9ccd6');
 P.rect(5,2,4,3,'#e8ecf2');P.rect(15,2,4,3,'#e8ecf2');
 P.rect(10,6,4,2,'#00f0ff');P.set(8,8,'#9be7ff');P.set(16,9,'#9be7ff');
});
II('breadlord',P=>{
 P.box(5,10,14,11,'#e0a050',3);P.rect(6,12,12,8,'#f6d36b');
 P.box(6,7,12,5,'#c8862a',2);P.rect(8,8,8,2,'#ffd400');
 P.rect(9,5,2,3,'#ffd400');P.rect(13,5,2,3,'#ffd400');P.rect(11,3,2,3,'#fff7a0');
 P.ell(9,14,1.3,1.5,'#0b0a0f');P.ell(15,14,1.3,1.5,'#0b0a0f');
 P.rect(10,17,4,1,'#0b0a0f');P.rect(8,13,2,1,'#48e070');P.set(16,11,'#ffffff');
});
icon('fam_bread',20,20,P=>{
 P.box(3,7,14,11,'#e0a050',2);P.rect(4,9,12,8,'#f6d36b');
 P.box(4,5,12,4,'#c8862a',1);P.rect(8,3,4,3,'#ffd400');
 P.ell(7,11,1.2,1.2,'#0b0a0f');P.ell(13,11,1.2,1.2,'#0b0a0f');P.rect(8,14,4,1,'#0b0a0f');
});

// ---- v0.8 data: on-brand enemy roster (toast / kitchen / glitch / internet parody) ----
const V8_NEW=['burntend','butterblob','staticskull','spambot','doomscroll','jamjar','ratiowraith','crumbswarm'];
const V8_OLD=['glitchling','slop','watcher','unfollow','lurker','nugget','replyguy','popup','lint','sock','drone','fork','bomber','heavy','ragetoaster'];
const V8_FLOOR_TINT={2:'#7a2cff',3:'#ffd400',4:'#ff8a00',5:'#48e070'}; // glitched / golden / burnt / mainframe
Object.assign(ENEMIES,{
 burntend:{name:'BURNT END',hp:10,spd:.7,r:5,spr:'burntend',ai:'chase',w:2,fl:[1,2,3]},
 butterblob:{name:'BUTTER BLOB',hp:14,spd:.28,r:6,spr:'butterblob',ai:'blob',w:2,fl:[1,2,3]},
 staticskull:{name:'STATIC SKULL',hp:9,spd:.5,r:5,spr:'staticskull',ai:'static',fly:1,w:2,fl:[1,2,4,5]},
 spambot:{name:'SPAM BOT',hp:16,spd:.18,r:6,spr:'spambot',ai:'spam',w:2,fl:[2,3,4]},
 doomscroll:{name:'DOOMSCROLLER',hp:18,spd:.4,r:6,spr:'doomscroll',ai:'laser',w:2,fl:[3,4,5]},
 jamjar:{name:'JAM JAR',hp:13,spd:.35,r:6,spr:'jamjar',ai:'lob',w:2,fl:[2,3,4]},
 ratiowraith:{name:'RATIO WRAITH',hp:11,spd:.55,r:5,spr:'ratiowraith',ai:'ratio',fly:1,w:2,fl:[3,4,5]},
 crumbswarm:{name:'CRUMB SWARM',hp:8,spd:.85,r:5,spr:'crumbswarm',ai:'swarm',fly:1,w:2,fl:[1,2,3,4]},
 crumbfly:{name:'CRUMB FLY',hp:4,spd:.95,r:3,spr:'crumbfly',ai:'swarm',fly:1,w:0,fl:[]},
 crumbmini:{name:'CRUMB BIT',hp:3,spd:1.05,r:3,spr:'crumbmini',ai:'chase',w:0,fl:[]}
});

// ---- v0.9 data: THE MIRROR FEED + six new mini-bosses (4 floor-pool, 2 mirror-exclusive) ----
// MINI_IDS stays the original 12 so VOID CRUMB and v0.5 tests stay fair for existing saves.
const MINI_IDS_CORE=MINI_IDS.slice();
const MINI_NEW={
 kettle:{name:'THE WHISTLING KETTLE',sub:'IT IS SO READY',hp:102,col:'#c8862a',intro:'STEAM UP.',die:'WHISTLE CRACKED.',r:14,pats:['steam','cone'],floors:[1,2]},
 notif:{name:'PUSH NOTIF',sub:'YOU HAVE 1 NEW SKULL',hp:110,col:'#ffd400',intro:'DON\'T SWIPE AWAY.',die:'CLEARED ALL.',r:13,pats:['banners','likes'],floors:[2,3]},
 modem:{name:'THE HANDSHAKE',sub:'CONNECTING…',hp:118,col:'#c0a878',intro:'SCREEEE.',die:'NO CARRIER.',r:15,pats:['dial','packets'],floors:[2,3,4]},
 snow:{name:'DEAD AIR',sub:'PLEASE STAND BY',hp:124,col:'#9be7ff',intro:'WE ARE EXPERIENCING STATIC.',die:'SIGN-OFF.',r:14,pats:['blizzard','needles'],floors:[3,4],fly:1},
 doppel:{name:'YOUR OWN STATIC',sub:'IT LEARNED YOUR BITS',hp:120,col:'#ff2bd6',intro:'A POOR COPY. STILL MEAN.',die:'UNFOLLOWED YOURSELF.',r:13,pats:['mime','echo'],mirror:1},
 buffer:{name:'THE BUFFERING WHEEL',sub:'LOADING FOREVER',hp:136,col:'#00f0ff',intro:'PLEASE WAIT.',die:'404: BOSS NOT FOUND.',r:16,pats:['spin','error'],mirror:1}
};
Object.assign(MINIS,MINI_NEW);
const MINI_IDS_NEW=Object.keys(MINI_NEW);
const MINI_IDS_ALL=MINI_IDS_CORE.concat(MINI_IDS_NEW);
// floor pools gain the non-mirror new ones; scream still forced on 3 or 4
MINI_POOL[1]=MINI_POOL[1].concat(['kettle']);
MINI_POOL[2]=MINI_POOL[2].concat(['kettle','notif','modem']);
MINI_POOL[3]=MINI_POOL[3].concat(['notif','modem','snow']);
MINI_POOL[4]=MINI_POOL[4].concat(['modem','snow']);
const MIRROR_MINIS=['doppel','buffer'];
const MIRROR_ITEMS=['mirrorshard','splitpreview','mutedstory'];
Object.assign(ITEMS,{
 mirrorshard:{name:'MIRROR SHARD',d:'THE FIRST HIT IN EACH ROOM IS REFLECTED. A PERMANENT CRACK IN THE FEED.',fx:P=>{P.mirrorWard=1;P.mirrorShard=1},relic:44,mirror:1},
 splitpreview:{name:'SPLIT PREVIEW',d:'EVERY SHOT LEAVES A DELAYED CYAN ECHO.',fx:P=>{P.splitPreview=(P.splitPreview||0)+1},relic:46,mirror:1},
 mutedstory:{name:'MUTED STORY',d:'NEARBY ENEMY SHOTS CRAWL. YOU MOVE A LITTLE FASTER IN THE STATIC.',fx:P=>{P.mutedStory=(P.mutedStory||0)+1;P.spd+=.12},relic:42,mirror:1}
});
SKINS.cyan={name:'CYAN STATIC',cost:0,d:'UNLOCKED BY DEFEATING EVERY MINI-BOSS, INCLUDING THE MIRROR FEED. COSMETIC ONLY.',unlock:'minis-all'};
const MIRROR_NAME='THE MIRROR FEED';
const MIRROR_SUB='A CRACKED COPY OF THIS FLOOR.';
const MIRROR_TIMER=55*60; // ~55s at 60 ticks/s
function v9MirrorFloorN(seed){return 2+(hash((seed||1)+':feed')&1)}
QUIPS.push('DO NOT TRUST YOUR REFLECTION.','IF THE FEED CRACKS, WALK IN.','STATIC IS JUST TOAST WITH WORSE RECEPTION.','MUTE YOUR OWN STORY SOMETIMES.');

// ---- v0.9 gen: place one cracked feed-mirror on floor 2 or 3; flip a floor into THE MIRROR FEED ----
function v9FlipGrid(g,w,h){if(!g)return g;const n=new Uint8Array(g.length);for(let y=0;y<h;y++)for(let x=0;x<w;x++)n[y*w+(w-1-x)]=g[y*w+x];return n}
function v9FlipDir(d){return d=='w'?'e':d=='e'?'w':d}
function v9FlipDoors(map){if(!map)return map;const n={};for(const d in map)n[v9FlipDir(d)]=map[d];return n}
function v9FreeFeedTile(r){const gw=(r.gw||13),gh=(r.gh||7);
 const ok=(x,y)=>{if(x<1||y<1||x>gw-2||y>gh-2)return false;const w=r.grid7?gw:13,g=r.grid7||r.grid;if(g&&g[y*w+x])return false;if(r.pits){const pw=r.pits.length==(gw*gh)?gw:13;if(r.pits[y*pw+x])return false}if((r.props||[]).some(p=>p.x==x&&p.y==y))return false;if((r.spawns||[]).some(s=>s.x==x&&s.y==y))return false;if((r.pickups||[]).some(p=>p.x==x&&p.y==y))return false;if(r.center&&r.center[0]==x&&r.center[1]==y)return false;return true};
 const cand=[];for(let y=1;y<=gh-2;y++)for(let x=1;x<=gw-2;x++)if(ok(x,y))cand.push([x,y]);
 // Prefer a corner / south-wall tile, off the door cross, so runners don't fall in mid-traverse.
 const dc=(gw/2)|0,dr=(gh/2)|0;
 const score=(p)=>{const x=p[0],y=p[1];let s=0;if(Math.abs(x-dc)<=1)s+=30;if(Math.abs(y-dr)<=1)s+=30;s+=Math.abs(y-(gh-3))+Math.abs(x-(gw-3))*.25;return s};
 if(cand.length)return cand.sort((a,b)=>score(a)-score(b))[0];
 return [Math.max(2,gw-3),Math.max(2,gh-3)]}
function v9PlaceMirror(F,floor,seed){const FR=RNG(hash(seed+':feedplace:'+floor));
 const cand=FR.shuffle(F.rooms.filter(r=>r.kind=='normal'&&!r.hidden&&!r.arena&&r.dist>=1&&r.shape!='closet'&&!(r.gw>13)));
 const room=cand[0]||F.rooms.find(r=>r.kind=='normal'&&!r.hidden);if(!room)return null;
 const[x,y]=v9FreeFeedTile(room);room.feed={x,y,hp:18,broken:0,exit:0};F.hasFeed=1;F.feedRoom=room.id!=null?room.id:F.rooms.indexOf(room);
 if(room.id==null)room.id=F.feedRoom;return room}
function v9BusyTile(r,x,y){if(r.center&&r.center[0]==x&&r.center[1]==y)return true;
 if((r.spawns||[]).some(s=>s.x==x&&s.y==y))return true;
 if((r.pickups||[]).some(p=>p.x==x&&p.y==y))return true;
 if((r.traps||[]).some(t=>t.x==x&&t.y==y))return true;
 if((r.props||[]).some(p=>p.x==x&&p.y==y))return true;
 if((r.terrain||[]).some(p=>p.x==x&&p.y==y))return true;
 if(r.feed&&r.feed.x==x&&r.feed.y==y)return true;
 const gw=r.gw||13,gh=r.gh||7,dc=(gw/2)|0,dr=(gh/2)|0;
 if(Math.abs(x-dc)<=1&&(y<=1||y>=gh-2))return true;if(Math.abs(y-dr)<=1&&(x<=1||x>=gw-2))return true;
 return false}
function v9SpiceMini(F,floor,FR){const room=F.rooms.find(r=>r.kind=='miniboss'&&!r.hidden);if(!room)return;
 const noTwin=room.mini=='poly'||room.mini=='totem';
 // Geometry stays off the miniboss room: v0.4 gen forbids terrain on non-normal rooms
 // and a bad terrain key would crash initRoomProps (TERRAIN[k].hp). Champions only.
 const mods=['','','enraged','shielded'].concat(noTwin?[]:['twin']);
 const mod=FR.pick(mods);room.miniMod=mod}
function v9FlipRoom(r,minGx,maxGx){const gw=r.gw||13,gh=r.gh||7;
 r.gx=(minGx+maxGx)-r.gx;
 if(r.cells)for(const c of r.cells){c.gx=(minGx+maxGx)-c.gx;if(c.ox!=null&&r.bw)c.ox=(r.bw-1)-c.ox}
 if(r.grid&&r.grid.length==91)r.grid=v9FlipGrid(r.grid,13,7);
 if(r.grid7)r.grid7=v9FlipGrid(r.grid7,gw,gh);
 if(r.pits){const pw=r.pits.length==(gw*gh)?gw:13,ph=r.pits.length/pw;r.pits=v9FlipGrid(r.pits,pw,ph)}
 if(r.pits13)r.pits13=v9FlipGrid(r.pits13,13,7);
 r.doors=v9FlipDoors(r.doors);r.secretDoors=v9FlipDoors(r.secretDoors);r.secretOpen=v9FlipDoors(r.secretOpen)||{};
 r.crack=v9FlipDoors(r.crack)||{};
 const flipT=o=>{if(!o)return;if(o.x!=null){if(o.x<=20)o.x=(o._px?gw:/* tile */(o.x>12&&gw>13?gw: (o.x<=12||o.x<gw)? (o._world?gw: (o.x<=12?12:gw-1)) :gw-1))-o.x;}};
 // tile-space lists
 const flipTile=arr=>{if(!arr)return;for(const o of arr){if(o.x==null)continue;const w=(o.x>12||gw>13)&&r.grid7?gw:13;const ww=r.grid7&&o.x>=0?gw:13;o.x=(r.gw||13)-1-o.x;if(o.dir)o.dir=v9FlipDir(o.dir);if(o.linkX!=null)o.linkX=(r.gw||13)-1-o.linkX}};
 flipTile(r.spawns);flipTile(r.pickups);flipTile(r.props);flipTile(r.traps);flipTile(r.terrain);
 if(r.center)r.center=[(r.gw||13)-1-r.center[0],r.center[1]];
 if(r.feed)r.feed.x=(r.gw||13)-1-r.feed.x;
 // world-pixel decor: room width in px including walls
 const W=((r.gw||13)+2)*TILE;
 const flipPx=arr=>{if(!arr)return;for(const o of arr){if(o.x!=null)o.x=W-o.x-(o.w||0)}};
 flipPx(r.art);flipPx(r.vents);flipPx(r.candles);flipPx(r.lights);flipPx(r.tvs);
 r.bg=null;r.live=null;r.visited=false;r.seen=false;r.secretOpen={};r.cleared=false;r.alarmed=0;r.found=false}
function v9DefaultPack(r,FR){const kinds=['glitchling','slop','burntend','staticskull','crumbswarm','lint'];const n=2+FR.int(3),out=[];
 for(let i=0;i<n;i++){const x=2+FR.int(Math.max(1,(r.gw||13)-4)),y=2+FR.int(Math.max(1,(r.gh||7)-4));out.push({t:FR.pick(kinds),x,y,tint:'mirror'})}return out}
function v9BuildMirrorFloor(F,seed,floor){const rooms=F.rooms.map((r,i)=>{const c={};for(const k in r)c[k]=r[k];
  // deep-copy typed / arrays
  if(r.grid)c.grid=r.grid.slice();if(r.grid7)c.grid7=r.grid7.slice();if(r.pits)c.pits=r.pits.slice();if(r.pits13)c.pits13=r.pits13.slice();
  if(r.doors)c.doors=Object.assign({},r.doors);if(r.secretDoors)c.secretDoors=Object.assign({},r.secretDoors);
  c.spawns=(r.spawns||[]).map(s=>Object.assign({},s));c.pickups=(r.pickups||[]).map(p=>Object.assign({},p));
  c.props=(r.props||[]).map(p=>Object.assign({},p));c.traps=(r.traps||[]).map(t=>Object.assign({},t));
  c.terrain=(r.terrain||[]).map(t=>Object.assign({},t));c.cells=r.cells&&r.cells.map(c=>Object.assign({},c));
  c.art=r.art&&r.art.map(a=>Object.assign({},a));c.vents=r.vents&&r.vents.map(v=>Object.assign({},v));
  c.candles=r.candles&&r.candles.map(v=>Object.assign({},v));c.lights=r.lights&&r.lights.map(v=>Object.assign({},v));c.tvs=r.tvs&&r.tvs.map(v=>Object.assign({},v));
  if(r.feed)c.feed=Object.assign({},r.feed);if(r.center)c.center=r.center.slice();
  c.id=i;c.bg=null;c.live=null;return c});
 const vis=rooms.filter(r=>!r.hidden);const minGx=Math.min(...vis.map(r=>r.gx)),maxGx=Math.max(...vis.map(r=>r.gx));
 const FR=RNG(hash(seed+':mbuild:'+floor));
 const relic=FR.pick(MIRROR_ITEMS);
 const mMini=FR.pick(MIRROR_MINIS);
 for(const r of rooms){
  v9FlipRoom(r,minGx,maxGx);
  if(r.kind=='boss'){r.kind='reflect';r.spawns=[];r.arena=0;r.mini=null;r.secretBoss=0;
   const cx=r.center?r.center[0]:((r.gw||13)/2|0),cy=r.center?r.center[1]:((r.gh||7)/2|0);
   r.pickups=[{t:'item',id:relic,x:cx,y:cy}];r.feed={x:cx,y:Math.min((r.gh||7)-2,cy+2),hp:0,broken:1,exit:1};r.reflect=1;r.reflectItem=relic}
  else if(r.kind=='miniboss'){r.mini=mMini;r.spawns=[{t:'mini',x:r.center?r.center[0]:6,y:r.center?r.center[1]:3,boss:mMini}];r.miniMod='';r.cleared=false}
  else if(r.kind=='normal'){r.spawns=(r.spawns||[]).filter(s=>s.t!='boss'&&s.t!='mini').map(s=>Object.assign({},s,{tint:'mirror'}));if(!r.spawns.length)r.spawns=v9DefaultPack(r,FR);r.cleared=false}
  else {r.cleared=!!(r.kind=='start'||r.kind=='shop'||r.kind=='treasure');if(r.kind=='normal')r.cleared=false}
  if(r.feed&&!r.reflect){r.feed.broken=1;r.feed.exit=1;r.feed.hp=0} // entrance mirror in the entry room is already open as the way back? No: only the reflection room has the exit. The entry room's flipped feed should also work as a return door so you can leave early.
  if(r.feed&&!r.exit&&!r.reflect){r.feed.broken=1;r.feed.exit=1;r.feed.hp=0}
 }
 const out={seed:F.seed,start:F.start,boss:F.boss,rooms,hasFeed:1,feedRoom:F.feedRoom,mirror:1,reflectItem:relic,mirrorMini:mMini,orig:F};
 return out}
{const _gf=genFloor;genFloor=function(seed,floor,pool,used){const F=_gf(seed,floor,pool,used);
 if(floor==v9MirrorFloorN(seed))v9PlaceMirror(F,floor,seed);
 const FR=RNG(hash(seed+':spice:'+floor));v9SpiceMini(F,floor,FR);
 return F}}

// ---- v0.10 wall art data (generated by tools/wallart_select.py from gif-pack-2026-11-29/gifs.csv; do not hand-edit) ----
const WA_CELL=96;
const WA_PIECES=[{"id":"wa000","f":"wa000.webp","n":8,"ms":420,"name":"GLITCHED SKULLZ #011","col":"G̷L̷I̷T̷C̷H̷E̷D S̷K̷U̷L̷L̷Z⚡💀 by 〽️®️Ƭᴏᴀ𝙎ᴛʏ🎭","own":1,"by":"Coty Lake","chain":"ethereum"},{"id":"wa001","f":"wa001.webp","n":8,"ms":420,"name":"GLITCHED SKULLZ #013","col":"G̷L̷I̷T̷C̷H̷E̷D S̷K̷U̷L̷L̷Z⚡💀 by 〽️®️Ƭᴏᴀ𝙎ᴛʏ🎭","own":1,"by":"Coty Lake","chain":"ethereum"},{"id":"wa002","f":"wa002.webp","n":8,"ms":420,"name":"GLITCHED SKULLZ #036","col":"G̷L̷I̷T̷C̷H̷E̷D S̷K̷U̷L̷L̷Z⚡💀 by 〽️®️Ƭᴏᴀ𝙎ᴛʏ🎭","own":1,"by":"Coty Lake","chain":"ethereum"},{"id":"wa003","f":"wa003.webp","n":8,"ms":420,"name":"GLITCHED SKULLZ #054","col":"G̷L̷I̷T̷C̷H̷E̷D S̷K̷U̷L̷L̷Z⚡💀 by 〽️®️Ƭᴏᴀ𝙎ᴛʏ🎭","own":1,"by":"Coty Lake","chain":"ethereum"},{"id":"wa004","f":"wa004.webp","n":8,"ms":420,"name":"GLITCHED SKULLZ #058","col":"G̷L̷I̷T̷C̷H̷E̷D S̷K̷U̷L̷L̷Z⚡💀 by 〽️®️Ƭᴏᴀ𝙎ᴛʏ🎭","own":1,"by":"Coty Lake","chain":"ethereum"},{"id":"wa005","f":"wa005.webp","n":8,"ms":420,"name":"GLITCHED SKULLZ #070","col":"G̷L̷I̷T̷C̷H̷E̷D S̷K̷U̷L̷L̷Z⚡💀 by 〽️®️Ƭᴏᴀ𝙎ᴛʏ🎭","own":1,"by":"Coty Lake","chain":"ethereum"},{"id":"wa006","f":"wa006.webp","n":8,"ms":420,"name":"GLITCHED SKULLZ #075","col":"G̷L̷I̷T̷C̷H̷E̷D S̷K̷U̷L̷L̷Z⚡💀 by 〽️®️Ƭᴏᴀ𝙎ᴛʏ🎭","own":1,"by":"Coty Lake","chain":"ethereum"},{"id":"wa007","f":"wa007.webp","n":8,"ms":420,"name":"GLITCHED SKULLZ #079","col":"G̷L̷I̷T̷C̷H̷E̷D S̷K̷U̷L̷L̷Z⚡💀 by 〽️®️Ƭᴏᴀ𝙎ᴛʏ🎭","own":1,"by":"Coty Lake","chain":"ethereum"},{"id":"wa008","f":"wa008.webp","n":8,"ms":420,"name":"GLITCHED SKULLZ #088","col":"G̷L̷I̷T̷C̷H̷E̷D S̷K̷U̷L̷L̷Z⚡💀 by 〽️®️Ƭᴏᴀ𝙎ᴛʏ🎭","own":1,"by":"Coty Lake","chain":"ethereum"},{"id":"wa009","f":"wa009.webp","n":8,"ms":375,"name":"Mr. Toasty Skullz","col":"Mr. Toasty's Skullz","own":1,"by":"Coty Lake","chain":"ethereum"},{"id":"wa011","f":"wa011.webp","n":8,"ms":562,"name":"Binary The Scream","col":"The Binary Renaissance","own":0,"by":"The Binary Renaissance","chain":"base"},{"id":"wa014","f":"wa014.webp","n":8,"ms":180,"name":"conscious_signal","col":"BEING","own":0,"by":"BEING","chain":"ethereum"},{"id":"wa015","f":"wa015.webp","n":3,"ms":90,"name":"Still Laughing","col":"Black & White and GIFs All Over","own":0,"by":"Black & White and GIFs All Over","chain":"ethereum"},{"id":"wa016","f":"wa016.webp","n":8,"ms":270,"name":"HODL","col":"B̶L̶A̶C̶K̶ ØɄ₮","own":0,"by":"B̶L̶A̶C̶K̶ ØɄ₮","chain":"ethereum"},{"id":"wa017","f":"wa017.webp","n":8,"ms":315,"name":"DAKAI 04","col":"DAKAI","own":0,"by":"DAKAI","chain":"ethereum"},{"id":"wa018","f":"wa018.webp","n":8,"ms":60,"name":"#2","col":"Dancing in Thoughts","own":0,"by":"Dancing in Thoughts","chain":"ethereum"},{"id":"wa019","f":"wa019.webp","n":8,"ms":60,"name":"#4","col":"Dancing in Thoughts","own":0,"by":"Dancing in Thoughts","chain":"ethereum"},{"id":"wa020","f":"wa020.webp","n":8,"ms":60,"name":"#5","col":"Dancing in Thoughts","own":0,"by":"Dancing in Thoughts","chain":"ethereum"},{"id":"wa021","f":"wa021.webp","n":8,"ms":60,"name":"#6","col":"Dancing in Thoughts","own":0,"by":"Dancing in Thoughts","chain":"ethereum"},{"id":"wa022","f":"wa022.webp","n":8,"ms":364,"name":"keep Calm","col":"Dancing in Thoughts","own":0,"by":"Dancing in Thoughts","chain":"ethereum"},{"id":"wa023","f":"wa023.webp","n":8,"ms":79,"name":"Towards Immortality","col":"Dancing in Thoughts","own":0,"by":"Dancing in Thoughts","chain":"ethereum"},{"id":"wa024","f":"wa024.webp","n":8,"ms":210,"name":"SIGNAL LOST","col":"DEATH IS A GLITCH","own":0,"by":"DEATH IS A GLITCH","chain":"ethereum"},{"id":"wa025","f":"wa025.webp","n":8,"ms":280,"name":"With You, Forever","col":"Designing in Tranquility","own":0,"by":"Designing in Tranquility","chain":"ethereum"},{"id":"wa026","f":"wa026.webp","n":4,"ms":60,"name":"DOPAMINE SOUP.","col":"DIGITAL DOPAMINE.","own":0,"by":"DIGITAL DOPAMINE.","chain":"ethereum"},{"id":"wa027","f":"wa027.webp","n":8,"ms":600,"name":"#10","col":"DIMORPHOUS DISPLAY","own":0,"by":"DIMORPHOUS DISPLAY","chain":"ethereum"},{"id":"wa028","f":"wa028.webp","n":8,"ms":494,"name":"Everything Is a Lie","col":"DIMORPHOUS DISPLAY","own":0,"by":"DIMORPHOUS DISPLAY","chain":"ethereum"},{"id":"wa029","f":"wa029.webp","n":8,"ms":60,"name":"(⊙) SUЯVΞILLΛNCΞ (⊙)","col":"DRK☠ΞVʘ","own":0,"by":"DRK☠ΞVʘ","chain":"ethereum"},{"id":"wa030","f":"wa030.webp","n":7,"ms":60,"name":"°• FLΛKΞ •°","col":"DRK☠ΞVʘ","own":0,"by":"DRK☠ΞVʘ","chain":"ethereum"},{"id":"wa031","f":"wa031.webp","n":8,"ms":450,"name":"⁒░ HΥSTΞЯICΛL ░⁒","col":"DRK☠ΞVʘ","own":0,"by":"DRK☠ΞVʘ","chain":"ethereum"},{"id":"wa032","f":"wa032.webp","n":8,"ms":120,"name":"⁜ 𝚯UTRΛGΞ ⁜","col":"DRK☠ΞVʘ","own":0,"by":"DRK☠ΞVʘ","chain":"ethereum"},{"id":"wa033","f":"wa033.webp","n":8,"ms":120,"name":"⚖• FЯΛ⁝L •⚖","col":"DRK☠ΞVʘ","own":0,"by":"DRK☠ΞVʘ","chain":"ethereum"},{"id":"wa034","f":"wa034.webp","n":8,"ms":60,"name":"❖ FOLD ❖","col":"DRK☠ΞVʘ","own":0,"by":"DRK☠ΞVʘ","chain":"ethereum"},{"id":"wa035","f":"wa035.webp","n":6,"ms":60,"name":"⟦Ξ⟧ ILLUSIʘN ⟦Ξ⟧","col":"DRK☠ΞVʘ","own":0,"by":"DRK☠ΞVʘ","chain":"ethereum"},{"id":"wa036","f":"wa036.webp","n":8,"ms":60,"name":"⟨⟩ ALTΞR ⟨⟩","col":"DRK☠ΞVʘ","own":0,"by":"DRK☠ΞVʘ","chain":"ethereum"},{"id":"wa037","f":"wa037.webp","n":8,"ms":68,"name":"⦳ ONLINΞ ⦳","col":"DRK☠ΞVʘ","own":0,"by":"DRK☠ΞVʘ","chain":"ethereum"},{"id":"wa038","f":"wa038.webp","n":8,"ms":338,"name":"⧉≋ INUNDΛTΞ ≋⧉","col":"DRK☠ΞVʘ","own":0,"by":"DRK☠ΞVʘ","chain":"ethereum"},{"id":"wa039","f":"wa039.webp","n":4,"ms":60,"name":"Erternal Overlimit 24 hours","col":"ENDS","own":0,"by":"ENDS","chain":"ethereum"},{"id":"wa040","f":"wa040.webp","n":8,"ms":400,"name":"Hirameki 83","col":"Hirameki","own":0,"by":"Hirameki","chain":"ethereum"},{"id":"wa041","f":"wa041.webp","n":7,"ms":100,"name":"Ap3x","col":"I-GL1TCH3D","own":0,"by":"I-GL1TCH3D","chain":"ethereum"},{"id":"wa042","f":"wa042.webp","n":6,"ms":70,"name":"Liquidity Leviathan","col":"Liquidity Leviathan","own":0,"by":"Liquidity Leviathan","chain":"ethereum"},{"id":"wa043","f":"wa043.webp","n":5,"ms":60,"name":"#12","col":"Multiverse of Madness","own":0,"by":"Multiverse of Madness","chain":"ethereum"},{"id":"wa044","f":"wa044.webp","n":8,"ms":188,"name":"#8","col":"NO FIXED IDENTITY","own":0,"by":"NO FIXED IDENTITY","chain":"ethereum"},{"id":"wa045","f":"wa045.webp","n":8,"ms":195,"name":"Lost in the Static","col":"Not: L1","own":0,"by":"Not: L1","chain":"ethereum"},{"id":"wa046","f":"wa046.webp","n":8,"ms":150,"name":"The Broken Signal","col":"NYLVIQUE","own":0,"by":"NYLVIQUE","chain":"ethereum"},{"id":"wa047","f":"wa047.webp","n":8,"ms":60,"name":"GAUGER","col":"OPEN SCOURGE","own":0,"by":"OPEN SCOURGE","chain":"ethereum"},{"id":"wa048","f":"wa048.webp","n":8,"ms":60,"name":"that dip took my only stage","col":"OPEN SCOURGE","own":0,"by":"OPEN SCOURGE","chain":"ethereum"},{"id":"wa049","f":"wa049.webp","n":6,"ms":140,"name":"Colombia Love","col":"People & Places","own":0,"by":"People & Places","chain":"ethereum"},{"id":"wa050","f":"wa050.webp","n":8,"ms":600,"name":"PUNK SKULLS #002","col":"PUNK SKULLS COLLECTION ⚡💀","own":0,"by":"PUNK SKULLS COLLECTION ⚡💀","chain":"ethereum"},{"id":"wa051","f":"wa051.webp","n":8,"ms":600,"name":"PUNK SKULLS #003","col":"PUNK SKULLS COLLECTION ⚡💀","own":0,"by":"PUNK SKULLS COLLECTION ⚡💀","chain":"ethereum"},{"id":"wa052","f":"wa052.webp","n":8,"ms":600,"name":"PUNK SKULLS #004","col":"PUNK SKULLS COLLECTION ⚡💀","own":0,"by":"PUNK SKULLS COLLECTION ⚡💀","chain":"ethereum"},{"id":"wa053","f":"wa053.webp","n":8,"ms":600,"name":"PUNK SKULLS #005","col":"PUNK SKULLS COLLECTION ⚡💀","own":0,"by":"PUNK SKULLS COLLECTION ⚡💀","chain":"ethereum"},{"id":"wa054","f":"wa054.webp","n":8,"ms":600,"name":"PUNK SKULLS #006","col":"PUNK SKULLS COLLECTION ⚡💀","own":0,"by":"PUNK SKULLS COLLECTION ⚡💀","chain":"ethereum"},{"id":"wa055","f":"wa055.webp","n":8,"ms":600,"name":"PUNK SKULLS #007","col":"PUNK SKULLS COLLECTION ⚡💀","own":0,"by":"PUNK SKULLS COLLECTION ⚡💀","chain":"ethereum"},{"id":"wa056","f":"wa056.webp","n":8,"ms":600,"name":"PUNK SKULLS #008","col":"PUNK SKULLS COLLECTION ⚡💀","own":0,"by":"PUNK SKULLS COLLECTION ⚡💀","chain":"ethereum"},{"id":"wa057","f":"wa057.webp","n":8,"ms":600,"name":"PUNK SKULLS #009","col":"PUNK SKULLS COLLECTION ⚡💀","own":0,"by":"PUNK SKULLS COLLECTION ⚡💀","chain":"ethereum"},{"id":"wa058","f":"wa058.webp","n":8,"ms":600,"name":"PUNK SKULLS #010","col":"PUNK SKULLS COLLECTION ⚡💀","own":0,"by":"PUNK SKULLS COLLECTION ⚡💀","chain":"ethereum"},{"id":"wa059","f":"wa059.webp","n":8,"ms":600,"name":"PUNK SKULLS #011","col":"PUNK SKULLS COLLECTION ⚡💀","own":0,"by":"PUNK SKULLS COLLECTION ⚡💀","chain":"ethereum"},{"id":"wa060","f":"wa060.webp","n":8,"ms":240,"name":"Have You Ever Felt This Way?","col":"Raw Feelings of Glitch.","own":0,"by":"Raw Feelings of Glitch.","chain":"ethereum"},{"id":"wa061","f":"wa061.webp","n":7,"ms":80,"name":"REQUIEM (418)","col":"REQUIEM","own":0,"by":"REQUIEM","chain":"ethereum"},{"id":"wa062","f":"wa062.webp","n":8,"ms":90,"name":"REQUIEM (419)","col":"REQUIEM","own":0,"by":"REQUIEM","chain":"ethereum"},{"id":"wa063","f":"wa063.webp","n":8,"ms":90,"name":"REQUIEM (420)","col":"REQUIEM","own":0,"by":"REQUIEM","chain":"ethereum"},{"id":"wa064","f":"wa064.webp","n":8,"ms":80,"name":"REQUIEM (421)","col":"REQUIEM","own":0,"by":"REQUIEM","chain":"ethereum"},{"id":"wa065","f":"wa065.webp","n":8,"ms":80,"name":"REQUIEM (422)","col":"REQUIEM","own":0,"by":"REQUIEM","chain":"ethereum"},{"id":"wa066","f":"wa066.webp","n":8,"ms":90,"name":"REQUIEM (423)","col":"REQUIEM","own":0,"by":"REQUIEM","chain":"ethereum"},{"id":"wa067","f":"wa067.webp","n":8,"ms":80,"name":"REQUIEM (424)","col":"REQUIEM","own":0,"by":"REQUIEM","chain":"ethereum"},{"id":"wa068","f":"wa068.webp","n":8,"ms":169,"name":"REQUIEM (425)","col":"REQUIEM","own":0,"by":"REQUIEM","chain":"ethereum"},{"id":"wa070","f":"wa070.webp","n":6,"ms":100,"name":"Signature #64","col":"Signatures","own":0,"by":"Signatures","chain":"ethereum"},{"id":"wa071","f":"wa071.webp","n":8,"ms":60,"name":"Bones Dont Sleep","col":"Skull Dynasty","own":0,"by":"Skull Dynasty","chain":"ethereum"},{"id":"wa072","f":"wa072.webp","n":8,"ms":112,"name":"𝔖𝔞𝔦𝔫𝔱 𝔬𝔣 𝔉𝔞𝔩𝔩𝔢𝔫 𝔄𝔫𝔤𝔢𝔩𝔰","col":"Skulls Of Life","own":0,"by":"Skulls Of Life","chain":"ethereum"},{"id":"wa073","f":"wa073.webp","n":8,"ms":150,"name":"TSF-13","col":"The Strange Family","own":0,"by":"The Strange Family","chain":"ethereum"},{"id":"wa074","f":"wa074.webp","n":4,"ms":60,"name":"Extreme Fear","col":"Transient Editions","own":0,"by":"Transient Editions","chain":"ethereum"},{"id":"wa075","f":"wa075.webp","n":8,"ms":435,"name":"Unsaid Thoughts #1","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa076","f":"wa076.webp","n":8,"ms":435,"name":"Unsaid Thoughts #108","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa077","f":"wa077.webp","n":8,"ms":435,"name":"Unsaid Thoughts #14","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa078","f":"wa078.webp","n":8,"ms":435,"name":"Unsaid Thoughts #15","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa079","f":"wa079.webp","n":8,"ms":435,"name":"Unsaid Thoughts #23","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa080","f":"wa080.webp","n":8,"ms":435,"name":"Unsaid Thoughts #28","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa081","f":"wa081.webp","n":8,"ms":435,"name":"Unsaid Thoughts #30","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa082","f":"wa082.webp","n":8,"ms":435,"name":"Unsaid Thoughts #34","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa083","f":"wa083.webp","n":8,"ms":435,"name":"Unsaid Thoughts #37","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa084","f":"wa084.webp","n":8,"ms":435,"name":"Unsaid Thoughts #38","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa085","f":"wa085.webp","n":8,"ms":435,"name":"Unsaid Thoughts #4","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa086","f":"wa086.webp","n":8,"ms":435,"name":"Unsaid Thoughts #56","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa087","f":"wa087.webp","n":8,"ms":435,"name":"Unsaid Thoughts #57","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa088","f":"wa088.webp","n":8,"ms":435,"name":"Unsaid Thoughts #58","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa089","f":"wa089.webp","n":8,"ms":435,"name":"Unsaid Thoughts #60","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa090","f":"wa090.webp","n":8,"ms":435,"name":"Unsaid Thoughts #66","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa091","f":"wa091.webp","n":8,"ms":435,"name":"Unsaid Thoughts #7","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa092","f":"wa092.webp","n":8,"ms":435,"name":"Unsaid Thoughts #70","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa093","f":"wa093.webp","n":8,"ms":435,"name":"Unsaid Thoughts #72","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa094","f":"wa094.webp","n":8,"ms":435,"name":"Unsaid Thoughts #78","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa095","f":"wa095.webp","n":8,"ms":435,"name":"Unsaid Thoughts #83","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa096","f":"wa096.webp","n":8,"ms":435,"name":"Unsaid Thoughts #91","col":"Unsaid Thoughts","own":0,"by":"Unsaid Thoughts","chain":"ethereum"},{"id":"wa097","f":"wa097.webp","n":6,"ms":60,"name":"Nobody Wants to Laugh First","col":"XXX","own":0,"by":"XXX","chain":"ethereum"},{"id":"wa098","f":"wa098.webp","n":6,"ms":100,"name":"Momento Mori...So Make Art","col":"You're Gunna Die, Make More Art","own":0,"by":"You're Gunna Die, Make More Art","chain":"ethereum"},{"id":"wa099","f":"wa099.webp","n":8,"ms":259,"name":"ᴅᴀᴍᴀɢᴇʀ One","col":"ʜᴏᴍᴀɢᴇ ᴛᴏ xᴄᴏᴘʏ","own":0,"by":"ʜᴏᴍᴀɢᴇ ᴛᴏ xᴄᴏᴘʏ","chain":"ethereum"},{"id":"wa100","f":"wa100.webp","n":8,"ms":375,"name":"BBC #431","col":"Battle Bros Club","own":0,"by":"Battle Bros Club","chain":"solana"},{"id":"wa102","f":"wa102.webp","n":8,"ms":165,"name":"Glitch Homiez #4812","col":"Glitch Homiez","own":0,"by":"Glitch Homiez","chain":"solana"},{"id":"wa103","f":"wa103.webp","n":8,"ms":165,"name":"Glitch Homiez #5657","col":"Glitch Homiez","own":0,"by":"Glitch Homiez","chain":"solana"},{"id":"wa104","f":"wa104.webp","n":8,"ms":165,"name":"Glitch Homiez #6341","col":"Glitch Homiez","own":0,"by":"Glitch Homiez","chain":"solana"},{"id":"wa105","f":"wa105.webp","n":8,"ms":165,"name":"Glitch Homiez #8211","col":"Glitch Homiez","own":0,"by":"Glitch Homiez","chain":"solana"},{"id":"wa106","f":"wa106.webp","n":8,"ms":500,"name":"Día 51 - I Love my dream","col":"ACID ART","own":0,"by":"ACID ART","chain":"tezos"},{"id":"wa107","f":"wa107.webp","n":3,"ms":70,"name":"Deth screen","col":"Event","own":0,"by":"Event","chain":"tezos"},{"id":"wa108","f":"wa108.webp","n":8,"ms":200,"name":"A Tear in the Fabric of Life.","col":"Glitch Kitsch.","own":0,"by":"Glitch Kitsch.","chain":"tezos"},{"id":"wa111","f":"wa111.webp","n":8,"ms":600,"name":"01001010 01010000 01000111","col":"Heathens.","own":0,"by":"Heathens.","chain":"tezos"},{"id":"wa112","f":"wa112.webp","n":7,"ms":60,"name":"Fine Art.","col":"Heathens.","own":0,"by":"Heathens.","chain":"tezos"},{"id":"wa113","f":"wa113.webp","n":4,"ms":60,"name":"Sway.","col":"Heathens.","own":0,"by":"Heathens.","chain":"tezos"},{"id":"wa114","f":"wa114.webp","n":8,"ms":60,"name":"Dead Lisa","col":"hic et nunc","own":0,"by":"hic et nunc","chain":"tezos"},{"id":"wa115","f":"wa115.webp","n":6,"ms":85,"name":"DÍA DE LOS MUERTOS ","col":"hic et nunc","own":0,"by":"hic et nunc","chain":"tezos"},{"id":"wa116","f":"wa116.webp","n":8,"ms":390,"name":"Flow state","col":"hic et nunc","own":0,"by":"hic et nunc","chain":"tezos"},{"id":"wa117","f":"wa117.webp","n":8,"ms":68,"name":"Memento","col":"hic et nunc","own":0,"by":"hic et nunc","chain":"tezos"},{"id":"wa118","f":"wa118.webp","n":4,"ms":60,"name":"sKull","col":"hic et nunc","own":0,"by":"hic et nunc","chain":"tezos"},{"id":"wa119","f":"wa119.webp","n":8,"ms":500,"name":"SKULL PEACE","col":"hic et nunc","own":0,"by":"hic et nunc","chain":"tezos"},{"id":"wa120","f":"wa120.webp","n":8,"ms":100,"name":"TRIP OR HIGHT","col":"hic et nunc","own":0,"by":"hic et nunc","chain":"tezos"},{"id":"wa121","f":"wa121.webp","n":8,"ms":94,"name":"฿ØɎ","col":"hic et nunc","own":0,"by":"hic et nunc","chain":"tezos"},{"id":"wa122","f":"wa122.webp","n":8,"ms":60,"name":"𝟘𝟞","col":"hic et nunc","own":0,"by":"hic et nunc","chain":"tezos"},{"id":"wa123","f":"wa123.webp","n":8,"ms":341,"name":"Fog","col":"Just Failed Fantasy","own":0,"by":"Just Failed Fantasy","chain":"tezos"},{"id":"wa125","f":"wa125.webp","n":8,"ms":60,"name":"One Step From Chaos","col":"Just Failed Fantasy","own":0,"by":"Just Failed Fantasy","chain":"tezos"},{"id":"wa126","f":"wa126.webp","n":8,"ms":112,"name":"Still Here, Somehow","col":"Just Failed Fantasy","own":0,"by":"Just Failed Fantasy","chain":"tezos"},{"id":"wa127","f":"wa127.webp","n":8,"ms":125,"name":"Skull","col":"KING HATAN","own":0,"by":"KING HATAN","chain":"tezos"},{"id":"wa128","f":"wa128.webp","n":8,"ms":100,"name":"Year 2087","col":"Metaverse Cemetery","own":0,"by":"Metaverse Cemetery","chain":"tezos"},{"id":"wa130","f":"wa130.webp","n":8,"ms":600,"name":"NewSkull#014","col":"NEW SKULL","own":0,"by":"NEW SKULL","chain":"tezos"},{"id":"wa131","f":"wa131.webp","n":8,"ms":500,"name":"NewSkull#020","col":"NEW SKULL","own":0,"by":"NEW SKULL","chain":"tezos"},{"id":"wa132","f":"wa132.webp","n":8,"ms":60,"name":"i lost my seeds","col":"Not","own":0,"by":"Not","chain":"tezos"},{"id":"wa133","f":"wa133.webp","n":7,"ms":60,"name":"just keep your tez","col":"Not","own":0,"by":"Not","chain":"tezos"},{"id":"wa136","f":"wa136.webp","n":8,"ms":250,"name":"13 Plank","col":"Plank Edition","own":0,"by":"Plank Edition","chain":"tezos"},{"id":"wa137","f":"wa137.webp","n":8,"ms":500,"name":"Primal Decode #133","col":"Primal Decode","own":0,"by":"Primal Decode","chain":"tezos"},{"id":"wa139","f":"wa139.webp","n":8,"ms":500,"name":"Royal Self Portrait #91","col":"Royal Self Portrait Series","own":0,"by":"Royal Self Portrait Series","chain":"tezos"},{"id":"wa140","f":"wa140.webp","n":8,"ms":500,"name":"Golden edition","col":"Skeletoptic","own":0,"by":"Skeletoptic","chain":"tezos"},{"id":"wa141","f":"wa141.webp","n":5,"ms":60,"name":"Skully","col":"Skeletoptic","own":0,"by":"Skeletoptic","chain":"tezos"},{"id":"wa142","f":"wa142.webp","n":8,"ms":600,"name":"STopic GL #7","col":"Skeletoptic","own":0,"by":"Skeletoptic","chain":"tezos"},{"id":"wa143","f":"wa143.webp","n":8,"ms":114,"name":"Urban","col":"Skeletoptic","own":0,"by":"Skeletoptic","chain":"tezos"},{"id":"wa144","f":"wa144.webp","n":3,"ms":100,"name":"Such skull # 12","col":"Skull","own":0,"by":"Skull","chain":"tezos"},{"id":"wa145","f":"wa145.webp","n":8,"ms":225,"name":"048 - Futility","col":"Skull Stamp Collection","own":0,"by":"Skull Stamp Collection","chain":"tezos"},{"id":"wa146","f":"wa146.webp","n":8,"ms":560,"name":"Skull Glitch","col":"Skullish O.E.","own":0,"by":"Skullish O.E.","chain":"tezos"},{"id":"wa147","f":"wa147.webp","n":8,"ms":600,"name":"CLOSED DOOR","col":"STAGNATION","own":0,"by":"STAGNATION","chain":"tezos"},{"id":"wa148","f":"wa148.webp","n":8,"ms":60,"name":"Money vs. Love","col":"Tezos Free Friday","own":0,"by":"Tezos Free Friday","chain":"tezos"},{"id":"wa149","f":"wa149.webp","n":8,"ms":98,"name":"Overdrawn Guy","col":"Tezos Free Friday","own":0,"by":"Tezos Free Friday","chain":"tezos"},{"id":"wa150","f":"wa150.webp","n":4,"ms":60,"name":"THE GOD #5","col":"THE GOD","own":0,"by":"THE GOD","chain":"tezos"},{"id":"wa151","f":"wa151.webp","n":8,"ms":375,"name":"Skull","col":"The Vampire Collection","own":0,"by":"The Vampire Collection","chain":"tezos"},{"id":"wa152","f":"wa152.webp","n":8,"ms":375,"name":"Violet7rip","col":"tzN3TIZ3N.","own":0,"by":"tzN3TIZ3N.","chain":"tezos"},{"id":"wa153","f":"wa153.webp","n":6,"ms":60,"name":"𝖝𝖊𝖗𝖎𝖊𝖘𝖏𝖆𝖒𝖊","col":"tzN3TIZ3N.","own":0,"by":"tzN3TIZ3N.","chain":"tezos"},{"id":"wa154","f":"wa154.webp","n":8,"ms":150,"name":"rinse and repeat","col":"Unbounded","own":0,"by":"Unbounded","chain":"tezos"},{"id":"wa155","f":"wa155.webp","n":8,"ms":210,"name":"SKULL","col":"What If My Aunt Made Digital Collages 1/1","own":0,"by":"What If My Aunt Made Digital Collages 1/1","chain":"tezos"},{"id":"wa156","f":"wa156.webp","n":8,"ms":200,"name":"_a normal impossible day (edition)","col":"[Red Series IV: Dreams Grow Where Moments Die]  editions","own":0,"by":"[Red Series IV: Dreams Grow Where Moments Die]  editions","chain":"ethereum"},{"id":"wa158","f":"wa158.webp","n":8,"ms":516,"name":"Vanitas Channel","col":"Off the Rails","own":0,"by":"Off the Rails","chain":"ethereum"},{"id":"wa159","f":"wa159.webp","n":8,"ms":512,"name":"Wrinkle","col":"Off the Rails","own":0,"by":"Off the Rails","chain":"ethereum"},{"id":"wa160","f":"wa160.webp","n":8,"ms":265,"name":"Memento Vivere.","col":"Raw Feelings of Glitch.","own":0,"by":"Raw Feelings of Glitch.","chain":"ethereum"},{"id":"wa162","f":"wa162.webp","n":8,"ms":60,"name":"I have no idea what I’m doing","col":"REMIKZ","own":0,"by":"REMIKZ","chain":"ethereum"},{"id":"wa163","f":"wa163.webp","n":8,"ms":62,"name":"Skull_10","col":"sixtysix","own":0,"by":"sixtysix","chain":"ethereum"},{"id":"wa165","f":"wa165.webp","n":8,"ms":289,"name":"Look To Winwards","col":"𝑬𝒕𝒆𝒓𝒏𝒂𝒍 𝑮𝒍𝒐𝒐𝒎","own":0,"by":"𝑬𝒕𝒆𝒓𝒏𝒂𝒍 𝑮𝒍𝒐𝒐𝒎","chain":"ethereum"},{"id":"wa166","f":"wa166.webp","n":8,"ms":488,"name":"𝒲ℰ𝒮𝒯 𝒪ℱ ℰ𝒟ℰ𝒩","col":"𝒢𝒜ℛ𝒟ℰ𝒩 𝒪ℱ ℰ𝒟ℰ𝒩","own":0,"by":"𝒢𝒜ℛ𝒟ℰ𝒩 𝒪ℱ ℰ𝒟ℰ𝒩","chain":"ethereum"},{"id":"wa167","f":"wa167.webp","n":4,"ms":60,"name":"tall order","col":"fake foil editions","own":0,"by":"fake foil editions","chain":"tezos"}];
const WA_EXCLUDED_N=16;

// ---- run state, player, combat, rooms ----
function newPlayer(heroId){const H=HEROES[heroId],U=SAVE.up;const P={hero:heroId,x:RPW/2,y:RPH/2+20,vx:0,vy:0,r:5,face:1,aim:[0,1],
 maxhp:H.hp+U.hp*2,hp:0,dmg:H.dmg+U.dmg*.5,rate:H.rate,spd:H.spd,shotSpd:H.shotSpd,range:H.range,size:H.size,pierce:0,bounce:0,homing:0,poison:0,shots:1,
 luck:U.luck*.05,goat:0,insider:0,revive:0,shieldMax:0,shield:0,items:{},order:[],
 jam:0,crumbs:0,magnet:0,blanks:2,blanksMax:2,blankR:72,chain:0,crit:0,rollCdMul:1,rollIF:0,orbs:0,sour:0,kernel:0,burn:0,steam:0,capeRegen:0,capeT:0,goldChance:0,roll:null,rollCd:0,wpn:null,ammo:0,timerT:0,lag:0,ghosts:0,skin:SAVE.skins[heroId]||'classic',gold:U.purse*5+(heroId=='pyrite'?10:0),cd:0,inv:0,shotN:0,god:false,walk:0};
 P.hp=P.maxhp;giveItem(P,H.start,true);return P}
function giveItem(P,id,silent){const it=ITEMS[id];P.items[id]=(P.items[id]||0)+1;P.order.push(id);if(it.fx)it.fx(P);
 if(!silent){banner(it.name,it.d,'#ffd400');SFX.item();GS.ca=Math.max(GS.ca,8)}
 const run=GS.run;if(run)for(const s of SYNERGIES)if(!run.syn.has(s.id)&&s.need.every(k=>P.items[k])){run.syn.add(s.id);setTimeout(()=>{banner('SYNERGY: '+s.name,s.d,'#ff2bd6');SFX.glitch();GS.glitch=14},silent?0:1600)}}
const hasSyn=id=>GS.run&&GS.run.syn.has(id);
function startRun(heroId,seed){seed=seed>>>0||((Math.random()*1e9)>>>0);const used=new Set();const pool=itemPool();
 const run={seed,hero:heroId,floor:1,F:null,room:null,P:newPlayer(heroId),ents:[],shots:[],ebul:[],picks:[],parts:[],puddles:[],texts:[],kills:0,goldGot:0,time:0,used,pool,syn:new Set(),flow:null,flowT:0,over:false,perks:[],chal:SAVE.chal.filter(c=>CHALLENGES[c]),chatT:0,unlocks:[]};
 if(run.chal.includes('glass')){run.P.maxhp=2;run.P.hp=2}
 GS.run=run;SAVE.stats.runs++;SAVE.last=heroId;save();for(const k in run.P.items)if(run.P.items[k]&&ITEMS[k].sig){} // signature item already applied
 if(run.P.items.toaster&&run.P.items.butter)run.syn.add('toastrain');
 loadFloor(1);GS.mode='play';setMode('play');}
function loadFloor(n){const run=GS.run;run.floor=n;run.F=genFloor(run.seed,n,run.pool,run.used);run.F.rooms.forEach(r=>{r.visited=false;r.seen=false;r.secretOpen={};r.crack={};r.live=null});
 SAVE.stats.best=Math.max(SAVE.stats.best,n);save();enterRoom(run.F.start,null);playSong('f'+n);
 const P=run.P;P.blanks=Math.max(P.blanks,P.blanksMax);if(P.breakfast&&n>1)P.hp=Math.min(P.maxhp,P.hp+P.breakfast);
 banner(THEMES[n].sub+' — '+THEMES[n].name,FLOOR_LINES[n]||'IT GETS GLITCHIER.',THEMES[n].accent,150);GS.glitch=20;GS.ca=12}
const FLOOR_LINES={1:'FIND FAT COTY. CLEAR ROOMS TO OPEN DOORS.',2:'SOMEONE IS ABOUT TO GET TRIGGERED.',3:'IT GETS COZY. TOO COZY.',4:'THE TOASTER IS ON. LAST FLOOR.'};
function roomAt(gx,gy){return GS.run.F.rooms.find(r=>r.gx==gx&&r.gy==gy)}
function enterRoom(id,fromDir){const run=GS.run,R=run.F.rooms[id],P=run.P;const prev=run.room;
 if(prev&&GS.roomBg&&fromDir){GS.slide={from:GS.roomBg,dir:fromDir,t:0}}
 run.room=R;R.visited=true;for(const d in R.doors)run.F.rooms[R.doors[d]].seen=true;if(P.insider)for(const r of run.F.rooms)r.seen=true;
 if(!R.bg)R.bg=bakeRoom(R,R.theme||run.floor);GS.roomBg=R.bg;initRoomProps(R);
 run.ents=[];run.shots=[];run.ebul=[];run.parts=[];run.puddles=[];run.flow=null;
 if(!R.live)R.live=R.pickups.map(p=>({...p,x:(p.x+1)*TILE+8+(p.jx||0),y:(p.y+1)*TILE+8+(p.jy||0)}));run.picks=R.live;
 if(!R.cleared)for(const s of R.spawns)spawnEnemy(s.t,(s.x+1)*TILE+8,(s.y+1)*TILE+8,s.champ,s.boss);
 if(fromDir){const d=OPP[fromDir];const[tx,ty]=DOOR_TILE[d];P.x=(tx+1)*TILE+8;P.y=(ty+1)*TILE+8;const[dx,dy]=DIRS[d];P.x-=dx*4;P.y-=dy*4}
 P.vx=P.vy=0;P.shield=P.shieldMax;P.cd=Math.max(P.cd,10);
 if(R.kind=='boss'&&!R.cleared){playSong(R.secretBoss?'boss5':'boss'+run.floor);}else if(prev&&prev.kind=='boss')playSong('f'+run.floor);
 if(R.kind=='secret'&&!R.found){R.found=true;banner('SECRET ROOM','EVERYONE HAS SECRETS.','#ff2bd6');SFX.secret()}
 if(R.kind=='treasure'&&!R.found){R.found=true;banner('TREASURE ROOM','','#ffd400',70)}
 if(R.kind=='shop'&&!R.found){R.found=true;if(run.chal.includes('broke')){R.live.length=0;banner('TOASTY MART: CLOSED','NO SHOPPING CHALLENGE','#ff2045',90)}else banner('TOASTY MART','WALK INTO AN ITEM TO BUY IT','#48e070',90)}
 if(R.arena&&!R.cleared&&!R.alarmed){R.alarmed=1;banner('ARENA LOCKDOWN','ALARM! CLEAR THE ROOM.','#ff2045',90);SFX.alarm()}}
function spawnEnemy(t,x,y,champ,bossId){const run=GS.run;if(t=='boss'){run.ents.push(makeBoss(bossId,x,y+8));return}
 const E=ENEMIES[t],fl=Math.min(run.floor,MAX_FLOOR),mul=(1+.45*(fl-1))*(champ?2:1);const e={t,x,y,vx:0,vy:0,r:E.r,hp:E.hp*mul,max:E.hp*mul,spd:E.spd*(1+.1*(fl-1))*(run.chal.includes('turbo')?1.3:1),champ,fly:E.fly,cd:60+FX.int(60),wake:36,flash:0,st:0,a:FX()*TAU,alpha:1,slow:0,poison:null,face:1};
 if(t=='lurker'){e.dormant=true;e.wake=0}run.ents.push(e);return e}
// ---- tile collision ----
function solidAt(tx,ty,forPlayer){const run=GS.run,R=run?run.room:GS.hub&&GS.hub.room;if(tx<0||ty<0||tx>=RW||ty>=RH)return true;
 if(tx==0||ty==0||tx==RW-1||ty==RH-1){const d=ty==0&&tx==7?'n':ty==RH-1&&tx==7?'s':tx==0&&ty==4?'w':tx==RW-1&&ty==4?'e':null;if(!d||!R)return true;
  if(R.doors&&R.doors[d]!=null&&R.cleared&&forPlayer)return false;if(R.secretDoors&&R.secretDoors[d]!=null&&R.secretOpen&&R.secretOpen[d]&&R.cleared&&forPlayer)return false;
  if(R.hubGate&&d=='n'&&forPlayer)return false;return true}
 if(!R||!R.grid)return false;return !!(R.sgrid||R.grid)[(ty-1)*13+tx-1]}
function solidPx(x,y,forPlayer){return solidAt(Math.floor(x/TILE),Math.floor(y/TILE),forPlayer)}
function boxHit(x,y,r,forPlayer){if(r<=8)return solidPx(x-r,y-r,forPlayer)||solidPx(x+r,y-r,forPlayer)||solidPx(x-r,y+r,forPlayer)||solidPx(x+r,y+r,forPlayer);
 const n=Math.ceil(2*r/12);for(let i=0;i<=n;i++){const k=-r+2*r*i/n;if(solidPx(x+k,y-r,forPlayer)||solidPx(x+k,y+r,forPlayer)||solidPx(x-r,y+k,forPlayer)||solidPx(x+r,y+k,forPlayer))return true}return false}
function moveBody(o,dx,dy,forPlayer,fly){let hitX=false,hitY=false;const chk=(x,y)=>fly?(x-o.r<TILE||x+o.r>RPW-TILE||y-o.r<TILE||y+o.r>RPH-TILE):boxHit(x,y,o.r,forPlayer);
 if(dx){if(!chk(o.x+dx,o.y))o.x+=dx;else hitX=true}if(dy){if(!chk(o.x,o.y+dy))o.y+=dy;else hitY=true}return hitX||hitY}
function los(ax,ay,bx,by){const n=Math.ceil(Math.hypot(bx-ax,by-ay)/6);for(let i=1;i<n;i++){const x=ax+(bx-ax)*i/n,y=ay+(by-ay)*i/n;if(solidPx(x,y,false))return false}return true}
// flow field toward player for ground enemies (BFS over the 13x7 floor)
function flowField(){const run=GS.run,P=run.P;const f=new Int16Array(91).fill(999);const px=clamp(Math.floor(P.x/TILE)-1,0,12),py=clamp(Math.floor(P.y/TILE)-1,0,6);
 const g=run.room.sgrid||run.room.grid;f[py*13+px]=0;const q=[[px,py]];while(q.length){const[x,y]=q.shift();for(const[dx,dy]of Object.values(DIRS)){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>12||ny>6)continue;const i=ny*13+nx;if(g[i]||f[i]<=f[y*13+x]+1)continue;f[i]=f[y*13+x]+1;q.push([nx,ny])}}run.flow=f}
function flowDir(e){const run=GS.run,P=run.P,f=run.flow;const tx=Math.floor(e.x/TILE)-1,ty=Math.floor(e.y/TILE)-1;
 if(!f||tx<0||ty<0||tx>12||ty>6||f[ty*13+tx]<=1||los(e.x,e.y,P.x,P.y)){const a=Math.atan2(P.y-e.y,P.x-e.x);return[Math.cos(a),Math.sin(a)]}
 let best=null,bv=f[ty*13+tx];for(const[dx,dy]of[[0,-1],[0,1],[-1,0],[1,0],[1,1],[1,-1],[-1,1],[-1,-1]]){const nx=tx+dx,ny=ty+dy;if(nx<0||ny<0||nx>12||ny>6)continue;
  const gg=run.room.sgrid||run.room.grid;if(dx&&dy&&(gg[ty*13+nx]||gg[ny*13+tx]))continue;const v=f[ny*13+nx];if(v<bv){bv=v;best=[dx,dy]}}
 if(!best)return[0,0];const cx2=(tx+best[0]+1)*TILE+8,cy2=(ty+best[1]+1)*TILE+8,a=Math.atan2(cy2-e.y,cx2-e.x);return[Math.cos(a),Math.sin(a)]}
// ---- effects ----
function banner(title,sub,col='#ffd400',dur=110){GS.banner={title,sub,col,t:0,dur}}
function floatText(x,y,s,col='#ffd400'){GS.run&&GS.run.texts.push({x,y,s,col,t:0})}
function burst(x,y,col,n=8,sp=1.5){const run=GS.run||GS.hub;if(!run)return;for(let i=0;i<n;i++){const a=FX()*TAU,v=FX()*sp+.3;run.parts.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:18+FX.int(16),col,s:1+FX.int(2)})}}
function shake(n){if(SAVE.set.shake)GS.shake=Math.max(GS.shake,n)}
// ---- player ----
function readMove(){let mx=0,my=0;if(KEYS.has('a')||KEYS.has('q')&&false)mx-=1;if(KEYS.has('d'))mx+=1;if(KEYS.has('w'))my-=1;if(KEYS.has('s'))my+=1;
 if(TOUCH.l.on){mx=TOUCH.l.vx;my=TOUCH.l.vy}const m=Math.hypot(mx,my);if(m>1){mx/=m;my/=m}return[mx,my]}
function readAim(){let ax=0,ay=0;if(KEYS.has('ArrowLeft'))ax-=1;if(KEYS.has('ArrowRight'))ax+=1;if(KEYS.has('ArrowUp'))ay-=1;if(KEYS.has('ArrowDown'))ay+=1;
 if(ax||ay){if(ax&&ay){ax*=.7071;ay*=.7071}return{x:ax,y:ay,src:'key'}}
 const P=GS.run.P;if(MOUSE.down){const mx=MOUSE.x-ROOMX-P.x,my=MOUSE.y-ROOMY-P.y,m=Math.hypot(mx,my)||1;return{x:mx/m,y:my/m,src:'mouse'}}
 if(TOUCH.r.on&&TOUCH.r.mag>.28){return assist({x:TOUCH.r.vx/TOUCH.r.mag,y:TOUCH.r.vy/TOUCH.r.mag,src:'stick'})}
 if(TOUCH.tapFire>0){TOUCH.tapFire--;const t=nearestTarget(999);if(t){const a=Math.atan2(t.y-P.y,t.x-P.x);return{x:Math.cos(a),y:Math.sin(a),src:'tap'}}return{x:P.aim[0],y:P.aim[1],src:'tap'}}
 if(SAVE.set.autofire&&!(TOUCH.r.on)){const t=nearestTarget(150);if(t){const a=Math.atan2(t.y-P.y,t.x-P.x);return{x:Math.cos(a),y:Math.sin(a),src:'auto'}}}
 return null}
function targetable(e){return !e.dead&&!e.dormant&&!(e.wake>0)&&!(e.t=='unfollow'&&e.alpha<.45)}
function nearestTarget(maxD){const run=GS.run,P=run.P;let best=null,bd=maxD;for(const e of run.ents){if(!targetable(e))continue;const d=Math.hypot(e.x-P.x,e.y-P.y);if(d<bd&&(e.boss||los(P.x,P.y,e.x,e.y))){bd=d;best=e}}return best}
function assist(a){if(!SAVE.set.assist)return a;const run=GS.run,P=run.P;const aa=Math.atan2(a.y,a.x);let best=null,bd=.42;
 for(const e of run.ents){if(!targetable(e))continue;const d=Math.abs(angDiff(aa,Math.atan2(e.y-P.y,e.x-P.x)));if(d<bd&&Math.hypot(e.x-P.x,e.y-P.y)<200){bd=d;best=e}}
 if(best){const ang=Math.atan2(best.y-P.y,best.x-P.x);GS.lock=best;return{x:Math.cos(ang),y:Math.sin(ang),src:a.src}}GS.lock=null;return a}
function fire(dx,dy){const run=GS.run,P=run.P;if(P.wpn&&P.ammo>0){fireWeapon(dx,dy);return}P.cd=P.rate;P.aim=[dx,dy];P.shotN++;const base=Math.atan2(dy,dx);const n=P.shots;const spread=n>1?.16:0;
 const every=hasSyn('toastrain')?4:8;const golden=(P.items.toaster&&P.shotN%every==0)||(P.goldChance>0&&FX()<P.goldChance);
 for(let i=0;i<n;i++){const a=base+(i-(n-1)/2)*spread;mkShot(a,golden?3:1,golden)}
 const gp=(P.items.rgb?1:0)+(P.ghosts||0);for(let k=1;k<=gp;k++)for(const s of[-1,1])mkShot(base+s*.17*k,.4,false,s<0?'#ff2bd6':'#00f0ff');casing(P,dx,dy);kick(dx,dy,.6);
 SFX.shoot(P.hero=='butter'?.6:P.hero=='glitch'?1.4:1);if(golden)SFX.ding()}
function mkShot(a,mul,golden,col){const run=GS.run,P=run.P;const sp=P.shotSpd;run.shots.push({x:P.x+Math.cos(a)*5,y:P.y+Math.sin(a)*5-2,vx:Math.cos(a)*sp+P.vx*.3,vy:Math.sin(a)*sp+P.vy*.3,
 r:(golden?P.size*1.6:P.size)*(mul<1?.7:1),dmg:P.dmg*mul,life:P.range,pierce:P.pierce,bounce:P.bounce,bounced:false,hit:new Set(),golden,col:col||(golden?'#ffd400':HEROES[P.hero].col),ghost:mul<1});return run.shots[run.shots.length-1]}
function hurtPlayer(n=1,src){const run=GS.run,P=run.P;if(P.inv>0||P.god||run.over||rolling(P))return;if(P.shield>0){P.shield--;P.inv=45;SFX.hit();floatText(P.x,P.y-10,'BLOCKED','#ffd400');burst(P.x,P.y,'#ffd400',10);return}
 P.hp-=n;P.inv=75;SFX.hurt();shake(8);hitstop(5);GS.ca=10;GS.glitch=Math.max(GS.glitch,8);burst(P.x,P.y,'#ff2045',12);
 if(P.goat)for(let i=0;i<P.goat;i++)mkShot(i*TAU/P.goat,.8,false,'#c8862a');
 if(P.hp<=0){if(P.revive>0){P.revive--;P.hp=2;P.inv=120;banner('CHALLENGE COIN!','NEVER BET AGAISNT ME,','#ffd400');SFX.item();return}playerDie()}}
function playerDie(){const run=GS.run;run.over=true;SFX.tapestop();stopSong();GS.glitch=40;GS.ca=20;SAVE.stats.deaths++;
 const bank=Math.floor(run.P.gold*.75*chalMul(run));run._bank=bank;run.endT=78}
const chalMul=run=>1+run.chal.reduce((a,c)=>a+CHALLENGES[c].bonus,0);
function endRun(won,bank){const run=GS.run;if(!run||run.ended)return;run.ended=true;try{window.__ttHS&&window.__ttHS(bank|0)}catch(e){}SAVE.gold+=bank;SAVE.stats.goldEarned+=bank;SAVE.stats.kills+=run.kills;if(won)SAVE.stats.clears++;save();
 if(won)for(const c of run.chal)SAVE.chalWins[c]=(SAVE.chalWins[c]||0)+1;save();
 GS.mode='over';setMode('over');$('over').classList.toggle('won',!!won);$('oTitle').textContent=won?'YOU BEAT THE CRYPT':'YOU DIED';$('oLine').textContent=won?'THIS IS ART! TOASTY COTY HAS BEEN TOASTED.':FX.pick(DEATH_LINES);
 $('oUnl').innerHTML=run.unlocks.length?'UNLOCKED: '+run.unlocks.join(' · '):'';if(won)winArt();
 const H=HEROES[run.hero];const st=[['SKULL',H.name],['FLOOR',run.floor],['KILLS',run.kills],['ITEMS',run.P.order.filter(k=>!ITEMS[k].sig).length],['GOLD LEFT',run.P.gold],['PERKS',run.perks.length],[won?'BANKED (100%'+(run.chal.length?' +BONUS':'')+')':'BANKED (75%'+(run.chal.length?' +BONUS':'')+')',bank],['TOTAL GOLD',SAVE.gold],['TIME',fmtTime(run.time)]];
 $('oStats').innerHTML=st.map(([a,b])=>`<span>${a}</span><span>${b}</span>`).join('');GS.lastRun={won,bank,floor:run.floor,kills:run.kills,hero:run.hero};playSong('hub')}
const fmtTime=f=>{const s=(f/60)|0;return (s/60|0)+':'+String(s%60).padStart(2,'0')};
function updatePlayer(){const run=GS.run,P=run.P;const[mx,my]=readMove();const sp=P.spd*(P.slow>0?.6:1)*(P.lastByte&&P.hp<=2?1.25:1);
 if(wantRoll()&&!P.roll&&P.rollCd<=0)startRoll(P,mx,my);if(P.rollCd>0)P.rollCd--;if(pressed('q')||pressed('b')||TOUCH.blank>0){TOUCH.blank=0;useBlank()}
 if((pressed('e')||pressed('f'))){for(const p of liveProps())if(p.k=='table'&&!p.flip&&Math.hypot(p.px-P.x,p.py-P.y)<24){flipTable(p);break}}
 if(P.roll)rollTick(P);else{P.vx=lerp(P.vx,mx*sp,.28);P.vy=lerp(P.vy,my*sp,.28)}if(Math.abs(P.vx)<.01)P.vx=0;if(Math.abs(P.vy)<.01)P.vy=0;
 v3PlayerTick(P);
 // door magnet: steer into open doorways
 const R=run.room;for(const d in DIRS){const open=(R.doors[d]!=null||(R.secretDoors[d]!=null&&R.secretOpen[d]))&&R.cleared;if(!open)continue;const[dx,dy]=DIRS[d];
  if(dx==0&&Math.sign(my)==dy&&Math.abs(P.x-RPW/2)<14&&Math.abs(P.y-(dy<0?TILE:RPH-TILE))<20)P.vx+=(RPW/2-P.x)*.15;
  if(dy==0&&Math.sign(mx)==dx&&Math.abs(P.y-RPH/2)<14&&Math.abs(P.x-(dx<0?TILE:RPW-TILE))<20)P.vy+=(RPH/2-P.y)*.15}
 moveBody(P,P.vx,P.vy,true);if(mx||my)P.walk+=Math.hypot(P.vx,P.vy)*.25;if(mx)P.face=mx>0?1:-1;
 if(P.slow>0)P.slow--;if(P.inv>0)P.inv--;if(P.cd>0)P.cd--;
 const a=readAim();if(a){if(Math.abs(a.x)>.2)P.face=a.x>0?1:-1;if(P.cd<=0&&!P.roll)fire(a.x,a.y)}
 // walk through a door?
 const out=P.y<TILE-2?'n':P.y>RPH-TILE+2?'s':P.x<TILE-2?'w':P.x>RPW-TILE+2?'e':null;
 if(out){const to=R.doors[out]!=null?R.doors[out]:R.secretDoors[out];if(to!=null){SFX.door();enterRoom(to,out)}}}
// ---- shots ----
function updateShots(){const run=GS.run,P=run.P;
 for(const s of run.shots){if(P.homing||(s.bounced&&hasSyn('smart'))){const t=nearestShotTarget(s);if(t){const k=(P.homing+(s.bounced&&hasSyn('smart')?.15:0));const a=Math.atan2(s.vy,s.vx),b=Math.atan2(t.y-s.y,t.x-s.x),sp=Math.hypot(s.vx,s.vy);const na=a+clamp(angDiff(a,b),-k,k);s.vx=Math.cos(na)*sp;s.vy=Math.sin(na)*sp}}
  if(s.bagel&&s.life<P.range){const a=Math.atan2(P.y-s.y,P.x-s.x),sp=Math.hypot(s.vx,s.vy);s.vx=lerp(s.vx,Math.cos(a)*sp,.12);s.vy=lerp(s.vy,Math.sin(a)*sp,.12);if(Math.hypot(P.x-s.x,P.y-s.y)<8){s.dead=true;continue}}
  const nx=s.x+s.vx,ny=s.y+s.vy;const bx=bulletSolid(nx,s.y),by=bulletSolid(s.x,ny);
  if(bx||by){const pr=propAtPx(nx,ny)||propAtPx(nx,s.y)||propAtPx(s.x,ny);if(pr&&!(pr.k=='table'&&!pr.flip)){hitProp(pr,s.dmg,s);if(s.bomb)explode(s.x,s.y,26,P.dmg*2.4,'bomb');s.dead=true;burst(s.x,s.y,s.col,4,.8);continue}
   {let t2=terrAtPx(nx,ny);if(t2<0)t2=terrAtPx(nx,s.y);if(t2<0)t2=terrAtPx(s.x,ny);if(t2>=0){hitTerr(t2,shotTerrDmg(s));if(s.bomb){explode(s.x,s.y,26,P.dmg*2.4,'bomb');s.dead=true;continue}}}
   if(s.bagel){if(bx)s.vx*=-1;if(by)s.vy*=-1;continue}secretHit(nx,ny);if(s.bounce>0){s.bounce--;s.bounced=true;if(bx)s.vx*=-1;if(by)s.vy*=-1;SFX.hit()}else{s.dead=true;burst(s.x,s.y,s.col,4,.8);continue}}else{s.x=nx;s.y=ny}
  if(--s.life<=0){s.dead=true;if(s.bomb)explode(s.x,s.y,26,P.dmg*2.4,'bomb');burst(s.x,s.y,s.col,3,.6);continue}
  for(const e of run.ents){if(e.dead||s.hit.has(e)||e.dormant)continue;if(e.t=='unfollow'&&e.alpha<.45)continue;if(Math.hypot(e.x-s.x,e.y-s.y)<e.r+s.r){
    let dm=s.dmg;if(hasSyn('beams')&&s.hit.size){dm*=1+.25*s.hit.size;s.r*=1.1}if(s.bomb){explode(s.x,s.y,26,P.dmg*2.4,'bomb');s.dead=true;break}damageEnemy(e,dm,s);s.hit.add(e);if(s.pierce>0){s.pierce--}else{s.dead=true;break}}}}
 run.shots=run.shots.filter(s=>!s.dead)}
function nearestShotTarget(s){let best=null,bd=90;for(const e of GS.run.ents){if(!targetable(e)||s.hit.has(e))continue;const d=Math.hypot(e.x-s.x,e.y-s.y);if(d<bd){bd=d;best=e}}return best}
function secretHit(x,y){const run=GS.run,R=run.room;const tx=Math.floor(x/TILE),ty=Math.floor(y/TILE);const d=ty==0&&tx==7?'n':ty==RH-1&&tx==7?'s':tx==0&&ty==4?'w':tx==RW-1&&ty==4?'e':null;
 if(!d||R.secretDoors[d]==null||R.secretOpen[d])return;R.crack[d]=(R.crack[d]||0)+1;burst(x,y,'#ff2bd6',5);
 if(R.crack[d]>=3){R.secretOpen[d]=true;const o=run.F.rooms[R.secretDoors[d]];o.secretOpen[OPP[d]]=true;o.seen=true;SFX.secret();shake(6);GS.glitch=12;banner('A WALL CRUMBLES','SOMETHING IS BEHIND IT','#ff2bd6',80)}}
function damageEnemy(e,dm,s){if(e.boss&&e.st=='intro')return;if(e.boss&&e.st=='stun')dm*=2;const P0=GS.run.P;if(s){if(P0.crit&&!s.ghost&&FX()<P0.crit){dm*=2.5;floatText(e.x,e.y-e.r-8,'CRIT!','#ff2bd6')}if(P0.lastByte&&P0.hp<=2)dm*=1.5;if(e.slow>0&&hasSyn('pbj'))dm*=1.3}
 e.hp-=dm;e.flash=5;e.splitT=6;SFX.hit();if(e.boss)GS.ca=Math.max(GS.ca,3);
 const P=GS.run.P;if(s){const kb=(P.items.pat?2.2:.9)*(e.boss?.05:1);const m=Math.hypot(s.vx,s.vy)||1;if(!e.boss){e.vx+=s.vx/m*kb;e.vy+=s.vy/m*kb}if(P.items.pat)e.slow=60;if(P.jam)e.slow=Math.max(e.slow||0,50+40*P.jam);if(P.poison&&!s.ghost)e.poison={dps:P.poison,t:180};if(P.burn&&!s.ghost)e.burn={t:150,dps:.8+P.burn*.7};if(P.chain&&!s.ghost&&!s.arc)arcFrom(e,dm)}
 if(e.hp<=0)killEnemy(e)}
function killEnemy(e){if(e.dead)return;const run=GS.run,P=run.P;e.dead=true;run.kills++;SAVE.bestiary[e.t=='boss'?e.boss:e.t]=(SAVE.bestiary[e.t=='boss'?e.boss:e.t]||0)+1;hitstop(e.boss?8:2);SFX.kill();burst(e.x,e.y,e.boss?'#ffd400':e.champ?'#ffd400':'#ff2bd6',e.boss?60:12,e.boss?3:1.6);
 if(e.boss){bossDefeated(e);return}
 if(e.poison&&hasSyn('acidtrip'))run.puddles.push({x:e.x,y:e.y,r:12,t:200});stampDecal('splat',e.x,e.y,e.t=='slop'?'#48e070':e.t=='watcher'||e.t=='replyguy'?'#7a2cff':'#ff2bd6');
 if(P.kernel&&FX()<P.kernel)explode(e.x,e.y,22,P.dmg*1.5,'hot');if(e.champ&&FX()<.2)run.picks.push({t:'wpn',id:FX.pick(WEAPON_IDS),x:e.x,y:e.y});
 {const al=run.ents.find(o=>!o.dead&&ENEMIES[o.t]&&ENEMIES[o.t].lines&&Math.hypot(o.x-e.x,o.y-e.y)<130);if(al&&FX()<.6)say(al,'down')}
 let ch=.2+P.luck+(P.items.fools?.08:0)+(e.champ?1:0);if(e.t=='nugget')ch*=.4;if(e.t=='lurker')ch+=.5;
 if(FX()<ch)dropCoin(e.x,e.y,e.champ?3:1);if(e.t=='nugget'&&FX()<.08)run.picks.push({t:'heart',v:1,x:e.x,y:e.y})}
function dropCoin(x,y,n=1){for(let i=0;i<n;i++)GS.run.picks.push({t:'coin',v:1,x:x+(FX()-.5)*10,y:y+(FX()-.5)*10,vx:(FX()-.5)*2,vy:(FX()-.5)*2})}
// ---- enemies ----
function updateEnemies(){const run=GS.run,P=run.P;run.flowT--;if(run.flowT<=0){flowField();run.flowT=12}
 for(const e of run.ents){if(e.dead)continue;if(e.boss){updateBoss(e);continue}
  if(e.flash>0)e.flash--;if(e.wake>0){e.wake--;continue}
  if(e.say&&++e.say.t>80)e.say=null;if(run.chal.includes('hell')&&FX()<.4)e.cd--;
  if(e.burn){e.burn.t--;if(e.burn.t%15==0){e.hp-=e.burn.dps;e.flash=2;if(FX()<.5)run.parts.push({x:e.x+(FX()-.5)*6,y:e.y-4,vx:0,vy:-.5,life:14,col:FX()<.5?'#ff8a00':'#ffd400',s:1});if(e.hp<=0){killEnemy(e);continue}
   if(FX()<.1){const o=run.ents.find(o=>o!==e&&!o.dead&&!o.boss&&!o.burn&&Math.hypot(o.x-e.x,o.y-e.y)<20);if(o)o.burn={t:120,dps:e.burn.dps*.7}}}if(e.burn.t<=0)e.burn=null}
  if(e.poison){e.poison.t--;if(e.poison.t%20==0){e.hp-=e.poison.dps;e.flash=2;if(e.hp<=0){killEnemy(e);continue}}if(e.poison.t<=0)e.poison=null}
  const sl=e.slow>0?(e.slow--,.55):1,sp=e.spd*sl;const dx=P.x-e.x,dy=P.y-e.y,d=Math.hypot(dx,dy)||1;e.face=dx>0?1:-1;e.cd--;
  let mvx=0,mvy=0;
  switch(ENEMIES[e.t].ai){
   case'blink':{const[fx2,fy2]=flowDir(e);e.a+=(FX()-.5)*.3;mvx=fx2*sp+Math.cos(e.a)*.25;mvy=fy2*sp+Math.sin(e.a)*.25;
    if(e.cd==20)e.tele=20;if(e.tele>0){e.tele--;mvx=mvy=0}if(e.cd<=0){blink(e);e.cd=140+FX.int(80)}break}
   case'turret':{e.a+=.02;mvx=Math.cos(e.a)*sp;mvy=Math.sin(e.a)*sp;if(e.cd<=0){e.cd=run.floor>1?110:140;const diag=e.st++%2&&run.floor>1;for(let i=0;i<4;i++){const a=i*TAU/4+(diag?TAU/8:0);ebullet(e.x,e.y,Math.cos(a)*1.3,Math.sin(a)*1.3)}SFX.shoot(.5)}break}
   case'float':{const want=d>60?1:d<40?-1:0;mvx=dx/d*sp*want+Math.cos(e.a+=.03)*.3;mvy=dy/d*sp*want+Math.sin(e.a)*.3;if(e.cd<=0&&d<170){e.cd=150;ebullet(e.x,e.y,dx/d*1.6,dy/d*1.6);if(run.floor>1){ebullet(e.x,e.y,(dx/d*Math.cos(.3)-dy/d*Math.sin(.3))*1.6,(dx/d*Math.sin(.3)+dy/d*Math.cos(.3))*1.6)}SFX.shoot(.7)}break}
   case'charge':{if(e.st=='run'){const cs=ENEMIES[e.t].fast?3.4:2.7;mvx=e.cx*cs;mvy=e.cy*cs;if(FX()<.5)run.parts.push({x:e.x,y:e.y+5,vx:0,vy:0,life:10,col:'#b9b2a2',s:1})}
    else if(e.st=='stun'){if(--e.stt<=0)e.st=0}
    else{e.a+=(FX()-.5)*.2;mvx=Math.cos(e.a)*sp*.6;mvy=Math.sin(e.a)*sp*.6;if(e.cd<=0&&(Math.abs(dx)<8||Math.abs(dy)<8)&&los(e.x,e.y,P.x,P.y)){e.st='run';if(Math.abs(dx)<8){e.cx=0;e.cy=Math.sign(dy)}else{e.cx=Math.sign(dx);e.cy=0}SFX.warn()}}break}
   case'fade':{e.ph=(e.ph||FX()*TAU)+.025;e.alpha=.15+.85*Math.max(0,Math.sin(e.ph));const[fx2,fy2]=flowDir(e);const v=e.alpha>.45?sp:sp*.35;mvx=fx2*v;mvy=fy2*v;break}
   case'mimic':{if(e.dormant){if(d<34){e.dormant=false;e.wake=18;floatText(e.x,e.y-10,"DON'T CLICK THAT LINK",'#ff2045');SFX.warn()}break}
    e.hop=(e.hop||0)+1;const[fx2,fy2]=flowDir(e);const k=(e.hop%40)<22?sp*1.4:0;mvx=fx2*k;mvy=fy2*k;break}
   case'chase':{const[fx2,fy2]=flowDir(e);mvx=fx2*sp;mvy=fy2*sp;break}
   case'smart':[mvx,mvy]=aiSmart(e,sp);break;case'popup':[mvx,mvy]=aiPopup(e,sp);break;case'hop':[mvx,mvy]=aiHop(e,sp);break;case'drone':[mvx,mvy]=aiDrone(e,sp);break;case'bomb':[mvx,mvy]=aiBomb(e,sp);break;case'heavy':[mvx,mvy]=aiHeavy(e,sp);break;default:{const mv=typeof v8Ai==='function'?v8Ai(e,sp,dx,dy,d):null;if(mv)[mvx,mvy]=mv;break}}
  if(e.dead)continue;[mvx,mvy]=v4Panic(e,mvx,mvy,sp);
  if(!e.fly&&boxHit(e.x,e.y,e.r-1,false)){const c=GS.run.room.center;let bd=1e9,bx2=e.x,by2=e.y;for(let ty=1;ty<8;ty++)for(let tx=1;tx<14;tx++){if(solidAt(tx,ty))continue;const x=tx*TILE+8,y=ty*TILE+8,dd=Math.hypot(x-e.x,y-e.y);if(dd<bd){bd=dd;bx2=x;by2=y}}e.x=bx2;e.y=by2}
  e.vx*=.82;e.vy*=.82;const hit=moveBody(e,mvx+e.vx,mvy+e.vy,false,e.fly);if(e.splitT>0)e.splitT--;
  if(hit&&e.st=='run'){e.st='stun';e.stt=40;e.cd=ENEMIES[e.t].fast?55:90;{const pr=propAtPx(e.x+e.cx*10,e.y+e.cy*10);if(pr)hitProp(pr,8)}shake(3);SFX.slam();burst(e.x+e.cx*6,e.y+e.cy*6,'#b9b2a2',8);if(typeof v8RageSlam==='function')v8RageSlam(e)}
  // separation
  for(const o of run.ents){if(o===e||o.dead||o.boss)continue;const ox=e.x-o.x,oy=e.y-o.y,od=Math.hypot(ox,oy);if(od>0&&od<e.r+o.r){const p=(e.r+o.r-od)*.25;moveBody(e,ox/od*p,oy/od*p,false,e.fly)}}
  if(e.t!='bomber'&&!e.dormant&&!(e.t=='unfollow'&&e.alpha<.45)&&Math.hypot(P.x-e.x,P.y-e.y)<e.r+P.r-1)hurtPlayer(1,e)}
 run.ents=run.ents.filter(e=>!e.dead)}
function blink(e){const run=GS.run,P=run.P;for(let k=0;k<20;k++){const tx=1+FX.int(13),ty=1+FX.int(7);const x=tx*TILE+8,y=ty*TILE+8;const d=Math.hypot(x-P.x,y-P.y);
 if(!solidAt(tx,ty)&&d>36&&d<110){burst(e.x,e.y,'#00f0ff',8);e.x=x;e.y=y;burst(x,y,'#ff2bd6',8);SFX.glitch();e.wake=14;return}}}
function ebullet(x,y,vx,vy,o={}){const run=GS.run;if(run.ebul.length>360)return;const k=(1+.05*(Math.min(run.floor,MAX_FLOOR)-1))*(1-(run.P.lag||0));const b={x,y,vx:vx*k,vy:vy*k,r:o.r||3,life:o.life||220,col:o.col||'#ff2045',kind:o.kind||'b',spin:FX()*TAU,delay:o.delay||0,dv:o.dv,lob:o.lob,noHit:o.noHit,pop:o.pop,grav:o.grav};run.ebul.push(b);return b}
function updateEbul(){const run=GS.run,P=run.P;const orbs=orbPos(P);for(const b of run.ebul){if(b.delay>0){b.delay--;if(b.delay==0&&b.dv){b.vx=b.dv[0];b.vy=b.dv[1]}b.spin+=.2;continue}
  b.x+=b.vx;b.y+=b.vy;b.spin+=.2;if(b.grav){b.vy+=b.grav}
  if(b.lob){if(--b.life<=0){b.dead=true;bulletPop(b);continue}continue}
  if(--b.life<=0||bulletSolid(b.x,b.y)){b.dead=true;if(b.heavy&&b.life>0){const ti=terrAtPx(b.x,b.y);if(ti>=0)hitTerr(ti,4)}const pr=propAtPx(b.x,b.y);if(pr&&b.life>0)hitProp(pr,3);burst(b.x,b.y,b.col,3,.6);if(b.pop)bulletPop(b);continue}
  let eaten=false;for(const o of orbs)if(Math.hypot(o[0]-b.x,o[1]-b.y)<b.r+3.5){eaten=true;break}if(eaten){b.dead=true;fxSparks(b.x,b.y,FX()*TAU,3,'#9be7ff');continue}
  if(Math.hypot(P.x-b.x,P.y-b.y)<P.r+b.r-1){if(rolling(P)){if(P.rollEat){b.dead=true;burst(b.x,b.y,'#f6d36b',3,.8)}continue}b.dead=true;hurtPlayer(1,b)}}run.ebul=run.ebul.filter(b=>!b.dead)}
// ---- pickups ----
function updatePicks(){const run=GS.run,P=run.P;for(const p of run.picks){if(p.vx){p.x+=p.vx;p.y+=p.vy;p.vx*=.85;p.vy*=.85;if(boxHit(p.x,p.y,3,false)){p.x-=p.vx*2;p.y-=p.vy*2;p.vx=p.vy=0}if(Math.abs(p.vx)<.05)p.vx=p.vy=0}
  if(p.cool>0)p.cool--;const d=Math.hypot(P.x-p.x,P.y-p.y);if(p.t=='coin'&&d<30+45*P.magnet&&!p.price){const k=P.magnet?.12:.08;p.x+=(P.x-p.x)*k;p.y+=(P.y-p.y)*k}
  if(d>(p.ped?10:8)){if(!(TOUCH.interact&&d<22)){p.near=false;continue}TOUCH.interact=0}
  if(p.price){const price=priceOf(p);if(P.gold<price){if(!p.near){floatText(p.x,p.y-16,'NEED '+price+' GOLD','#ff2045');SFX.nope()}p.near=true;continue}P.gold-=price;SFX.buy();p.price=0}
  if(p.t=='coin'){P.gold+=p.v;run.goldGot+=p.v;SFX.coin();fxCoin(p.x,p.y);p.dead=true;floatText(p.x,p.y-8,'+'+p.v,'#ffd400')}
  else if(p.t=='heart'){if(P.hp>=P.maxhp&&!p.ped){continue}P.hp=Math.min(P.maxhp,P.hp+(p.v||2));SFX.coin();p.dead=true;floatText(p.x,p.y-8,'+HP','#ff2045')}
  else if(p.t=='item'){giveItem(P,p.id);p.dead=true;burst(p.x,p.y,'#ffd400',20,2)}
  else if(p.t=='wpn'){if(p.cool>0)continue;pickWeapon(p);p.dead=true;burst(p.x,p.y,WEAPONS[p.id].col,14,1.6)}
  else if(p.t=='blank'){P.blanks=Math.min(9,P.blanks+1);SFX.coin();p.dead=true;floatText(p.x,p.y-8,'+BLANK','#f6d36b')}
  else if(p.t=='portal'){p.dead=true;run.picks=run.room.live=run.picks.filter(q=>!q.dead);usePortal(p);return}
  else if(p.t=='trap'){p.near=true;nextFloor();return}}
 run.picks=run.room.live=run.picks.filter(p=>!p.dead)}
const priceOf=p=>p.price?Math.max(1,Math.round(p.price*(GS.run.P.items.fools?.75:1))):0;
function nextFloor(){const run=GS.run;if(run.floor>=MAX_FLOOR){endRun(true,Math.floor(run.P.gold*chalMul(run)));return}SFX.glitch();GS.glitch=40;GS.ca=20;openPerks()}
function roomClear(){const run=GS.run,R=run.room,P=run.P;R.cleared=true;SFX.door();if(R.kind=='normal'){const r=FX();const cx=(R.center[0]+1)*TILE+8,cy=(R.center[1]+1)*TILE+8;
 if(r<.38)dropCoin(cx,cy,1+(FX()<.3?2:0));else if(r<.52)run.picks.push({t:'heart',v:FX()<.5?1:2,x:cx,y:cy});if(hasSyn('comfort')&&FX()<.25)P.hp=Math.min(P.maxhp,P.hp+1);
 if(FX()<.2)floatText(P.x,P.y-12,FX.pick(CLEAR_LINES),'#ffd400');const r2=FX();if(r2<.06)run.picks.push({t:'blank',x:cx+12,y:cy});else if(r2<.1)run.picks.push({t:'wpn',id:FX.pick(WEAPON_IDS),x:cx-12,y:cy})}
 if(P.sour)P.dmg+=P.sour;if(P.blankRefill&&P.blanks<P.blanksMax&&FX()<.3){P.blanks++;floatText(P.x,P.y-20,'+BLANK','#f6d36b')}}
function updateRun(){const run=GS.run;if(run.over){updateParts();if(run.endT!=null&&--run.endT<=0)endRun(false,run._bank|0);return}run.time++;updatePlayer();if(GS.run!==run||GS.slide)return;updateShots();updateEnemies();updateEbul();updatePicks();if(GS.run!==run)return;
 for(const p of run.puddles){p.t--;for(const e of run.ents){if(e.dead||Math.hypot(e.x-p.x,e.y-p.y)>=p.r+e.r)continue;if(p.crumb){if(hasSyn('crumbstorm')){p.t=0;explode(p.x,p.y,16,3+run.P.crumbs,'hot');break}if(run.time%15==0)damageEnemy(e,1.2+run.P.crumbs*.8)}else if(p.ghost){if(run.time%10==0)damageEnemy(e,2)}else if(p.butter){if(!e.boss)e.slow=Math.max(e.slow||0,40)}else if(!e.boss&&run.time%20==0)damageEnemy(e,1)}}run.puddles=run.puddles.filter(p=>p.t>0);
 if(!run.room.cleared){const alive=run.ents.filter(e=>!e.dead);if(!alive.length)roomClear();else if(alive.every(e=>e.dormant)){run.lurkT=(run.lurkT||0)+1;if(run.lurkT>150){for(const e of alive){e.dormant=false;e.wake=18;floatText(e.x,e.y-10,"DON'T CLICK THAT LINK",'#ff2045')}SFX.warn();run.lurkT=0}}}updateParts()}
function updateParts(){const run=GS.run||GS.hub;if(!run)return;for(const p of run.parts){p.x+=p.vx;p.y+=p.vy;p.vx*=.92;p.vy*=.92;p.life--}run.parts=run.parts.filter(p=>p.life>0);
 if(run.texts){for(const t of run.texts){t.t++;t.y-=.3}run.texts=run.texts.filter(t=>t.t<70)}}

// ---- boss: FAT COTY (floor 1) / FAT COTY XL "Second Helping" (floor 2) ----
// Moves: food volley (aimed spread), RAM (red warning lane -> charge; hits a wall -> stunned, takes 2x damage), nugget waves at
// 70/40/15% HP (max 6 minions out), phase 2 below 50%: soda geyser rings + faster everything. XL starts with phase-2 moves.
function makeBoss(id,x,y){const B=BOSSES[id];if(B.v==null)return makeBoss3(id,x,y);return{boss:id,v:B.v,t:'boss',x,y,r:17,hp:B.hp,max:B.hp,st:'intro',stt:110,cd:80,flash:0,face:1,vx:0,vy:0,waves:[.7,.4,.15],ph:B.v?2:1,anim:0,lane:null}}
function bossDefeated(e){const run=GS.run,R=run.room,B=BOSSES[e.boss];SAVE.stats.boss++;SAVE.bossKills[e.boss]=(SAVE.bossKills[e.boss]||0)+1;banner(B.name+' DEFEATED',B.die,'#ffd400',160);GS.bossIntro=null;SFX.roar();shake(14);GS.glitch=30;GS.ca=16;
 for(const o of run.ents)if(!o.boss&&!o.dead){o.dead=true;burst(o.x,o.y,'#ff2bd6',8)}run.ebul=[];
 dropCoin(e.x,e.y,8+FX.int(5));const it=(()=>{const avail=run.pool.filter(k=>!run.used.has(k));const k=avail.length?FX.pick(avail):'crust';run.used.add(k);return k})();
 run.picks.push({t:'item',id:it,x:RPW/2-36,y:RPH/2+18,ped:1});
 if(R.secretBoss){run.picks.push({t:'portal',back:R.back,x:RPW/2+36,y:RPH/2+18});run.picks.push({t:'wpn',id:FX.pick(WEAPON_IDS),x:RPW/2,y:RPH/2+30})}
 else run.picks.push({t:'trap',x:RPW/2+36,y:RPH/2+18});
 const unl=Object.keys(ITEMS).find(k=>ITEMS[k].by==e.boss);if(unl&&!SAVE.relics.includes(unl)){SAVE.relics.push(unl);run.unlocks.push(ITEMS[unl].name);setTimeout(()=>{if(GS.run!==run||GS.mode!='play')return;banner('RELIC UNLOCKED',ITEMS[unl].name+' JOINS THE ITEM POOL','#ff2bd6',150);SFX.secret()},2800)}
 if(e.boss=='insider'&&!SAVE.skinOwn.includes('mono')){SAVE.skinOwn.push('mono');run.unlocks.push('NO SIGNAL SKIN')}
 if(e.boss=='toasty'&&!R.secretBoss)setTimeout(()=>GS.run===run&&GS.mode=='play'&&banner('YOU BEAT THE CRYPT','TAKE THE GLITCH HOLE TO BANK 100% OF YOUR GOLD','#00f0ff',220),5800);
 save();stopSong();setTimeout(()=>{if(GS.run===run&&!run.over)playSong('f'+run.floor)},3000)}
function updateBoss(e){if(e.v==null)return updateBoss3(e);const run=GS.run,P=run.P,xl=e.v==1;e.anim++;if(e.flash>0)e.flash--;const dx=P.x-e.x,dy=P.y-e.y,d=Math.hypot(dx,dy)||1;e.face=dx>0?1:-1;
 const hpf=e.hp/e.max;if(hpf<.5&&e.ph<2){e.ph=2;banner('PHASE 2','FINAL BITE','#ff2045',90);SFX.roar();shake(10);GS.ca=14}
 if(e.waves.length&&hpf<e.waves[0]){e.waves.shift();const n=xl?4:3;let alive=run.ents.filter(o=>o.t=='nugget'&&!o.dead).length;for(let i=0;i<n&&alive<6;i++,alive++){let x=e.x,y=e.y;for(let k=0;k<8;k++){const a=i*TAU/n+k*.8,tx=clamp(e.x+Math.cos(a)*26,24,RPW-24),ty=clamp(e.y+Math.sin(a)*20,24,RPH-24);if(!boxHit(tx,ty,5,false)){x=tx;y=ty;break}}const m=spawnEnemy('nugget',x,y);m.wake=20}
  floatText(e.x,e.y-34,'NUGGET TIME','#c8862a');SFX.warn()}
 switch(e.st){
  case'intro':if(e.stt==110){bossIntro(e);SFX.roar();GS.glitch=24;GS.ca=14}if(--e.stt<=0){e.st='idle';e.cd=50}break;
  case'idle':{const sp=(e.ph>1?.55:.4)*(xl?1.15:1);const want=d>70?1:d<45?-1:.2;moveBody(e,dx/d*sp*want,dy/d*sp*want*.7,false,false);
   if(--e.cd<=0){const r=FX();if(r<(e.ph>1?.4:.35)){e.st='aim';e.stt=xl?40:52;const a=Math.atan2(dy,dx);e.lane={a,x:e.x,y:e.y};SFX.warn()}
    else if(e.ph>1&&r<.68){e.st='soda';e.stt=0;e.k=0}else{e.st='throw';e.stt=0;e.k=0}}break}
  case'throw':{if(e.stt++%(xl?18:24)==0){const n=xl?5:3,a=Math.atan2(dy,dx);for(let i=0;i<n;i++){const aa=a+(i-(n-1)/2)*.22;ebullet(e.x+e.face*14,e.y-4,Math.cos(aa)*1.7,Math.sin(aa)*1.7,{r:4,col:FX()<.5?'#c8862a':'#ff2045',kind:'food'})}SFX.shoot(.5);e.k++}
   if(e.k>=(e.ph>1?3:2)){e.st='idle';e.cd=e.ph>1?55:80}break}
  case'aim':{const L=e.lane;L.a+=clamp(angDiff(L.a,Math.atan2(dy,dx)),-.02,.02);L.x=e.x;L.y=e.y;if(--e.stt<=0){e.st='ram';e.cx=Math.cos(L.a);e.cy=Math.sin(L.a);e.lane=null;SFX.slam()}break}
  case'ram':{const sp=(xl?4.4:3.8);const hit=moveBody(e,e.cx*sp,e.cy*sp,false,false);if(e.anim%2==0)run.parts.push({x:e.x-e.cx*20,y:e.y+10,vx:-e.cx,vy:-e.cy,life:16,col:FX()<.5?'#ffd400':'#ff2045',s:2});
   if(Math.hypot(P.x-e.x,P.y-e.y)<e.r+P.r)hurtPlayer(2,e);
   if(hit){e.st='stun';e.stt=xl?70:90;shake(12);SFX.slam();burst(e.x+e.cx*18,e.y+e.cy*12,'#b9b2a2',20,2.5);floatText(e.x,e.y-36,'BONK','#ffd400');
    if(e.ph>1){for(let i=0;i<10;i++){const a=i*TAU/10;ebullet(e.x,e.y,Math.cos(a)*1.4,Math.sin(a)*1.4,{col:'#c8862a',kind:'food'})}}}break}
  case'stun':if(--e.stt<=0){e.st='idle';e.cd=40}break;
  case'soda':{if(e.stt++%26==0){const n=xl?14:12,off=e.k*.13;for(let i=0;i<n;i++){const a=i*TAU/n+off;ebullet(e.x+12,e.y-18,Math.cos(a)*1.25,Math.sin(a)*1.25,{col:'#f8387f',r:3,kind:'soda'})}SFX.shoot(.4);e.k++}
   if(e.k>=(xl?4:3)){e.st='idle';e.cd=70}break}}
 if(e.st!='intro'&&e.st!='ram'&&Math.hypot(P.x-e.x,P.y-e.y)<e.r+P.r-3)hurtPlayer(1,e)}

// ---- v0.3 bosses: bullet-hell pattern machines. Each boss: intro card -> idle (repositions) -> pattern -> idle ... ; phase 2 under 50% HP ----
// TRIGGERED COTY (F2): spirals, tantrum rings with a gap, telegraphed dash, aimed shotgun; P2 adds MELTDOWN (dense rotating rings - roll through or find the gap)
// YELLOW BLANKEY (F3): cape sweep, WRAP (a ring closes in on you), SMOTHER (shadow telegraph -> body slam), nap-time lint + sleepy Zs; P2 adds a double helix
// TOASTY COTY (F4): popped toast lobs that burst where they land, heat spiral, crumb shotgun, LEVER charge (lane telegraph, bonks walls -> stunned); P2 adds GOLDEN HOUR
// INSIDER NO THREAT (hidden): brick walls with gaps, sweeping scan beam, pop-up spam, pings; P2 adds LOCKDOWN (gapped rotating rings)
const BOSS3={trig:{r:16,col:'#ff2045',p1:['spiral','tantrum','dash','shotgun'],p2:['spiral','tantrum','dash','meltdown','shotgun'],adds:'replyguy'},
 blank:{r:18,col:'#ffd400',p1:['sweep','wrap','smother','nap'],p2:['sweep','wrap','smother','helix','nap'],adds:'lint'},
 toasty:{r:19,col:'#ff8a00',p1:['pop','heat','crumbs','lever'],p2:['pop','heat','lever','golden','crumbs'],adds:'drone'},
 insider:{r:20,col:'#48e070',p1:['wall','scan','ping','spam'],p2:['wall','scan','lockdown','ping'],adds:'popup'}};
function makeBoss3(id,x,y){const B=BOSSES[id],D=BOSS3[id];return{boss:id,t:'boss',x,y:id=='insider'?y-10:y,r:D.r,hp:B.hp,max:B.hp,st:'intro',stt:130,cd:70,flash:0,face:1,vx:0,vy:0,waves:[.66,.33],ph:1,anim:0,lane:null,k:0,mark:null,last:null}}
function bossIntro(e){GS.bossIntro={e,t:0};GS.banner=null;SFX.glitch();shake(6)}
const ring=(x,y,n,sp,off,o={})=>{for(let i=0;i<n;i++){if(o.gap&&Math.abs(angDiff(i*TAU/n+off,o.gapA))<o.gap)continue;const a=i*TAU/n+off;ebullet(x,y,Math.cos(a)*sp,Math.sin(a)*sp,o)}};
const fan=(x,y,a,n,spr,sp,o={})=>{for(let i=0;i<n;i++){const aa=a+(n>1?(i-(n-1)/2)*spr/(n-1):0);ebullet(x,y,Math.cos(aa)*sp,Math.sin(aa)*sp,o)}};
function bossAdds(e,t,n){const run=GS.run;let alive=run.ents.filter(o=>o.t==t&&!o.dead).length;for(let i=0;i<n&&alive<4;i++,alive++){const a=i*TAU/n+FX()*.5;const x=clamp(e.x+Math.cos(a)*34,28,RPW-28),y=clamp(e.y+Math.sin(a)*26,28,RPH-28);const m=spawnEnemy(t,x,y);if(m)m.wake=24}}
function updateBoss3(e){const run=GS.run,P=run.P,D=BOSS3[e.boss];e.anim++;if(e.flash>0)e.flash--;if(e.splitT>0)e.splitT--;const dx=P.x-e.x,dy=P.y-e.y,d=Math.hypot(dx,dy)||1,aim=Math.atan2(dy,dx);e.face=dx>0?1:-1;
 const hpf=e.hp/e.max,p2=e.ph>1;if(hpf<.5&&!p2){e.ph=2;banner('PHASE 2',{trig:'FULL MELTDOWN',blank:'NO MORE NAPS',toasty:'GOLDEN HOUR',insider:'LOCKDOWN MODE'}[e.boss],'#ff2045',90);SFX.roar();shake(10);GS.ca=16;GS.glitch=20;run.ebul.length=0}
 if(e.waves.length&&hpf<e.waves[0]){e.waves.shift();bossAdds(e,D.adds,e.boss=='blank'?4:2);floatText(e.x,e.y-36,e.boss=='insider'?'ACCESS DENIED':'GET EM!','#ff2bd6');SFX.warn()}
 const mv=(tx,ty,sp)=>{const ddx=tx-e.x,ddy=ty-e.y,dd=Math.hypot(ddx,ddy);if(dd>1)moveBody(e,ddx/dd*Math.min(sp,dd),ddy/dd*Math.min(sp,dd),false,true)};
 const done=(cd)=>{e.st='idle';e.cd=cd*(p2?.7:1);e.stt=0;e.k=0;e.lane=null;e.mark=null};
 const S=e.st;if(S!='intro'&&S!='idle')e.stt++;
 switch(S){
 case'intro':if(e.stt==130)bossIntro(e);if(--e.stt<=0){e.st='idle';e.cd=40}break;
 case'stun':if(e.stt>(p2?55:75))done(30);break;
 case'idle':{const want=e.boss=='insider'?[clamp(P.x,60,RPW-60),46]:[RPW/2+Math.cos(e.anim*.012)*50,RPH/2-12+Math.sin(e.anim*.02)*14];mv(want[0],want[1],e.boss=='blank'?.7:.5);
  if(--e.cd<=0){const L=p2?D.p2:D.p1;let pk=FX.pick(L);if(pk==e.last)pk=FX.pick(L);e.last=pk;e.st=pk;e.stt=0;e.k=0;if(['dash','lever','smother'].includes(pk))SFX.warn()}break}
 // ---- TRIGGERED COTY ----
 case'spiral':{if(e.stt%5==0){const arms=p2?3:2;for(let i=0;i<arms;i++){const a=e.stt*.12+i*TAU/arms;ebullet(e.x,e.y,Math.cos(a)*1.35,Math.sin(a)*1.35,{col:'#ff2045'});if(p2)ebullet(e.x,e.y,Math.cos(-a)*1.1,Math.sin(-a)*1.1,{col:'#ff8ac0',r:2.5})}if(e.stt%20==0)SFX.shoot(.5)}if(e.stt>120)done(60);break}
 case'tantrum':{if(e.stt%26==1){ring(e.x,e.y,18,1.2,e.k*.17,{col:'#ff2045',gap:.38,gapA:aim+(e.k%2?.6:-.6)});e.k++;SFX.shoot(.4);shake(2)}if(e.k>=3)done(60);break}
 case'dash':{if(e.stt==1){e.lane={a:aim,x:e.x,y:e.y}}if(e.stt<34){e.lane.a+=clamp(angDiff(e.lane.a,aim),-.03,.03);e.lane.x=e.x;e.lane.y=e.y}
  else{if(e.stt==34){e.cx=Math.cos(e.lane.a);e.cy=Math.sin(e.lane.a);e.lane=null;SFX.slam()}const hit=moveBody(e,e.cx*4.4,e.cy*4.4,false,true);if(e.anim%2==0)fxAdd({k:'pop',x:e.x,y:e.y-4,name:'trig_x',flip:e.face<0,life:10,boss:1});
   if(Math.hypot(P.x-e.x,P.y-e.y)<e.r+P.r)hurtPlayer(1,e);if(hit||e.stt>80){ring(e.x,e.y,12,1.3,0,{col:'#ff8ac0'});shake(8);e.st='stun';e.stt=0;floatText(e.x,e.y-36,'BONK','#ffd400')}}break}
 case'shotgun':{if(e.stt%22==1){fan(e.x,e.y,aim,p2?9:7,.95,2,{col:'#ff2045',r:2.5});e.k++;SFX.shoot(.6)}if(e.k>=3)done(55);break}
 case'meltdown':{mv(RPW/2,RPH/2-6,1);if(e.stt%34==20){ring(e.x,e.y,30,1.05,e.k*.21,{col:FX()<.5?'#ff2bd6':'#ff2045',gap:.3,gapA:e.k*1.3});e.k++;GS.glitch=Math.max(GS.glitch,6);shake(3);SFX.glitch()}if(e.k>=5)done(70);break}
 // ---- YELLOW BLANKEY ----
 case'sweep':{if(e.stt%3==0&&e.stt<=48){const a=aim-1.2+e.stt/48*2.4;ebullet(e.x,e.y+6,Math.cos(a)*1.7,Math.sin(a)*1.7,{col:'#ffd400'});if(p2)ebullet(e.x,e.y+6,Math.cos(a+Math.PI)*1.3,Math.sin(a+Math.PI)*1.3,{col:'#f6d36b',r:2.5})}if(e.stt==49&&e.k<1){e.stt=0;e.k=1}if(e.stt>60)done(50);break}
 case'wrap':{if(e.stt==1){const n=p2?26:22,R0=78,gapA=FX()*TAU;e.mark={x:P.x,y:P.y,r:R0};for(let i=0;i<n;i++){const a=i*TAU/n;if(Math.abs(angDiff(a,gapA))<.32||(p2&&Math.abs(angDiff(a,gapA+Math.PI))<.3))continue;const bx=P.x+Math.cos(a)*R0,by=P.y+Math.sin(a)*R0*.8;
   ebullet(clamp(bx,TILE+2,RPW-TILE-2),clamp(by,TILE+2,RPH-TILE-2),0,0,{col:'#ffd400',r:3.5,delay:40,dv:[-Math.cos(a)*.95,-Math.sin(a)*.8*.95],life:260})}SFX.warn()}if(e.stt>60){e.mark=null;done(70)}break}
 case'smother':{if(e.stt==1){e.mark={x:clamp(P.x,40,RPW-40),y:clamp(P.y,40,RPH-40),r:22}}if(e.stt<46){e.alpha=1-e.stt/46*.85;if(e.stt>20)e.mark.x+=clamp(P.x-e.mark.x,-.6,.6),e.mark.y+=clamp(P.y-e.mark.y,-.6,.6)}
  if(e.stt==46){e.x=e.mark.x;e.y=e.mark.y-8;e.alpha=1;shake(12);SFX.slam();hitstop(4);ring(e.x,e.y,p2?18:14,1.25,FX(),{col:'#f6d36b'});fxAdd({k:'ring',x:e.x,y:e.y+8,r:10,life:18,col:'#ffd400',big:40});if(Math.hypot(P.x-e.x,P.y-e.y)<30)hurtPlayer(2,e);stampDecal('scorch',e.x,e.y+10)}
  if(e.stt>80){e.mark=null;e.alpha=1;e.st='stun';e.stt=30}break}
 case'nap':{if(e.stt==1){bossAdds(e,'lint',3);floatText(e.x,e.y-36,'ZZZ...','#9be7ff')}if(e.stt%14==0&&e.stt<84){const a=aim+(FX()-.5)*1.4;ebullet(e.x,e.y-10,Math.cos(a)*.75,Math.sin(a)*.75,{col:'#9be7ff',r:3.5,life:300,kind:'z'})}if(e.stt>100)done(50);break}
 case'helix':{if(e.stt%4==0){for(const s of[1,-1]){const a=s*e.stt*.09;ebullet(e.x,e.y,Math.cos(a)*1.2,Math.sin(a)*1.2,{col:s>0?'#ffd400':'#f8387f',r:2.5});ebullet(e.x,e.y,Math.cos(a+Math.PI)*1.2,Math.sin(a+Math.PI)*1.2,{col:s>0?'#ffd400':'#f8387f',r:2.5})}}if(e.stt>140)done(70);break}
 // ---- TOASTY COTY ----
 case'pop':{if(e.stt%16==1&&e.k<(p2?5:4)){const tx=clamp(P.x+(FX()-.5)*60,30,RPW-30),ty=clamp(P.y+(FX()-.5)*40,30,RPH-30),T=44;e.mark=(e.mark||[]);e.mark.push({x:tx,y:ty,r:10,t:T});
   const b=ebullet(e.x,e.y-26,(tx-e.x)/T,(ty-e.y+26)/T,{col:'#e0a050',r:4,lob:1,pop:p2?10:8,kind:'toast'});if(b){b.life=T;b.T=T}e.k++;SFX.shoot(.3)}if(e.mark)for(const m of e.mark)m.t--;if(e.stt>90){e.mark=null;done(50)}break}
 case'heat':{if(e.stt%6==0){for(let i=0;i<4;i++){const a=e.stt*.07+i*TAU/4;ebullet(e.x,e.y+10,Math.cos(a)*1.3,Math.sin(a)*1.3,{col:'#ff6a00',r:2.5})}}if(e.stt>100)done(55);break}
 case'crumbs':{if(e.stt%18==1){fan(e.x,e.y,aim,5,.7,2.2,{col:'#d88a2a',r:2});fan(e.x,e.y,aim,3,.3,1.5,{col:'#ffd400',r:3});e.k++;SFX.shoot(.8)}if(e.k>=4)done(50);break}
 case'lever':{if(e.stt==1)e.lane={a:aim,x:e.x,y:e.y};if(e.stt<44){e.lane.a+=clamp(angDiff(e.lane.a,aim),-.025,.025);e.lane.x=e.x;e.lane.y=e.y}
  else{if(e.stt==44){e.cx=Math.cos(e.lane.a);e.cy=Math.sin(e.lane.a);e.lane=null;SFX.slam()}const hit=moveBody(e,e.cx*4,e.cy*4,false,true);if(e.anim%2==0)run.parts.push({x:e.x-e.cx*18,y:e.y+12,vx:-e.cx,vy:-e.cy,life:16,col:FX()<.5?'#ffd400':'#ff8a00',s:2});
   if(Math.hypot(P.x-e.x,P.y-e.y)<e.r+P.r)hurtPlayer(2,e);if(hit||e.stt>110){shake(12);SFX.slam();ring(e.x,e.y,14,1.3,0,{col:'#e0a050'});floatText(e.x,e.y-38,'DING!','#ffd400');e.st='stun';e.stt=0}}break}
 case'golden':{mv(RPW/2,RPH/2-8,1);if(e.stt%30==10){ring(e.x,e.y,24,1.15,e.k*.13,{col:'#ffd400'});fan(e.x,e.y,aim,3,.4,2,{col:'#fff7a0',r:3.5});e.k++;GS.ca=Math.max(GS.ca,5)}if(e.k>=5)done(70);break}
 // ---- INSIDER NO THREAT ----
 case'wall':{if(e.stt%46==1&&e.k<(p2?4:3)){const gaps=p2?[16+FX()*(RPW-80),0]:[16+FX()*(RPW-60)];gaps[1]=p2?(gaps[0]+90)%(RPW-60)+16:-999;for(let x=TILE+5;x<RPW-TILE;x+=10){if(gaps.some(g=>x>g&&x<g+38))continue;ebullet(x,TILE+6,0,p2?.95:.8,{col:'#d8703a',r:4,kind:'brick',life:300})}e.k++;SFX.slam();shake(2)}if(e.stt>(p2?200:150))done(40);break}
 case'scan':{if(e.stt<90&&e.stt%2==0){const a=Math.PI*.15+Math.PI*.7*(e.k%2?1-e.stt/90:e.stt/90);ebullet(e.x,e.y+12,Math.cos(a)*2.1,Math.sin(a)*2.1,{col:'#48e070',r:2.5})}if(e.stt==95){e.k++;e.stt=p2&&e.k<2?0:95}if(e.stt>100)done(50);break}
 case'ping':{if(e.stt%14==1){fan(e.x,e.y+10,aim,3,.32,2.4,{col:'#00f0ff',r:2.5});e.k++;SFX.chirp()}if(e.k>=(p2?6:5))done(45);break}
 case'spam':{if(e.stt==1){bossAdds(e,'popup',2);floatText(e.x,e.y-36,'ALLOW NOTIFICATIONS?','#ff2bd6')}if(e.stt%20==5)ring(e.x,e.y,10,1,e.stt*.05,{col:'#ff2bd6',r:2.5});if(e.stt>70)done(50);break}
 case'lockdown':{if(e.stt%30==5){ring(e.x,e.y+10,28,1.1,e.k*.11,{col:'#48e070',gap:.34,gapA:aim+(e.k%2?.8:-.8)});e.k++;SFX.warn()}if(e.k>=5)done(60);break}}
 if(e.st!='intro'&&e.st!='smother'&&e.st!='dash'&&e.st!='lever'&&Math.hypot(P.x-e.x,P.y-e.y)<e.r+P.r-3)hurtPlayer(1,e)}
function bossFrame3(e){const t=e.anim,f=(t>>3)%2;if(e.st=='intro'||e.st=='idle')return t%30<15?'i0':'i1';if(e.st=='stun')return 's';
 if(['meltdown','dash','helix','smother','golden','lever','lockdown'].includes(e.st))return f?'x1':'x';return f?'a1':'a'}

// ---- v0.3 systems: dodge roll, blanks, weapons, destructible props, explosions, floor decals, smart enemies + callouts, perks ----
// ===== dodge roll (Space / Shift / right mouse / touch ROLL): i-frames, flips tables, item hooks =====
function wantRoll(){const t=TOUCH.roll>0;TOUCH.roll=0;return pressed(' ')||pressed('Shift')||pressed('roll')||t}
function startRoll(P,mx,my){const run=GS.run;let dx=mx,dy=my;if(Math.hypot(dx,dy)<.2){dx=P.aim[0]||P.face;dy=P.aim[1]||0}const m=Math.hypot(dx,dy)||1;dx/=m;dy/=m;
 P.roll={t:0,dur:20,dx,dy,iF:15+P.rollIF};P.rollCd=Math.round(40*P.rollCdMul);SAVE.stats.rolls++;SFX.roll();
 for(let i=0;i<6;i++)fxAdd({k:'dust',x:P.x+(FX()-.5)*6,y:P.y+6,vx:-dx*.6+(FX()-.5)*.5,vy:-dy*.6+(FX()-.5)*.5,life:22+FX.int(10)});
 if(P.steam)for(let i=0;i<8*P.steam;i++){const s=mkShot(i*TAU/(8*P.steam),.6,false,'#e8eef8');s.life*=.7}
 for(const p of liveProps())if(p.k=='table'&&!p.flip&&Math.hypot(p.px-P.x,p.py-P.y)<26)flipTable(p);
 if(FX()<.35){const w=run.ents.find(e=>!e.dead&&ENEMIES[e.t]&&ENEMIES[e.t].lines&&los(e.x,e.y,P.x,P.y));if(w)say(w,'roll')}}
function rollTick(P){const run=GS.run,R=P.roll;R.t++;const k=R.t<R.dur*.7?1:lerp(1,.35,(R.t-R.dur*.7)/(R.dur*.3));P.vx=R.dx*3.1*k;P.vy=R.dy*3.1*k;
 if(R.t%3==0&&P.crumbs)run.puddles.push({x:P.x,y:P.y+4,r:7,t:150,crumb:1});
 if(R.t%4==0&&P.ghostRoll)run.puddles.push({x:P.x,y:P.y,r:9,t:36,ghost:1,name:heroPose(P).name});
 if(R.t%5==0)fxAdd({k:'dust',x:P.x,y:P.y+6,vx:0,vy:0,life:16});
 for(const p of liveProps())if(p.k=='table'&&!p.flip&&Math.hypot(p.px-P.x,p.py-P.y)<16)flipTable(p);
 if(R.t>=R.dur)P.roll=null}
const rolling=P=>P.roll&&P.roll.t<P.roll.iF;
// ===== blanks (Q / B / touch BLANK): clear every enemy bullet, shove + sting nearby enemies =====
function useBlank(){const run=GS.run;if(!run||run.over)return;const P=run.P;if(P.blanks<=0){SFX.nope();floatText(P.x,P.y-12,'NO BLANKS','#ff2045');return}
 P.blanks--;for(const b of run.ebul){burst(b.x,b.y,'#f6d36b',2,.8)}run.ebul=[];
 for(const e of run.ents){if(e.dead)continue;const d=Math.hypot(e.x-P.x,e.y-P.y);if(d<P.blankR){if(!e.boss){const a=Math.atan2(e.y-P.y,e.x-P.x);e.vx+=Math.cos(a)*4;e.vy+=Math.sin(a)*4}damageEnemy(e,e.boss?10:4,null)}}
 fxAdd({k:'ring',x:P.x,y:P.y,r:8,life:20,col:'#f6d36b',big:P.blankR});fxAdd({k:'ring',x:P.x,y:P.y,r:4,life:16,col:'#ff2bd6',big:P.blankR*.7});
 GS.ca=18;GS.glitch=Math.max(GS.glitch,16);GS.clearFlash=10;shake(7);hitstop(4);SFX.blank();floatText(P.x,P.y-14,'BLANK!','#f6d36b')}
// ===== hit-stop + camera kick (NT-style punch) =====
function hitstop(n){GS.hitstop=Math.max(GS.hitstop,n)}
function kick(dx,dy,k){GS.kick=[-dx*k,-dy*k]}
// ===== weapons =====
function fireWeapon(dx,dy){const run=GS.run,P=run.P,W=WEAPONS[P.wpn],base=Math.atan2(dy,dx);P.cd=Math.round(P.rate*W.rate);P.aim=[dx,dy];P.shotN++;
 if(P.wpn=='toastgun'){for(let i=0;i<5;i++){const s=mkShot(base+(i-2)*.13+(FX()-.5)*.05,.72,false,W.col);s.life*=.7;const v=.85+FX()*.3;s.vx*=v;s.vy*=v;s.toast=1}shake(2.5);kick(dx,dy,2.2);SFX.boom(.5)}
 else if(P.wpn=='beam'){const s=mkShot(base+(FX()-.5)*.06,.5,false,W.col);s.vx*=1.6;s.vy*=1.6;s.pierce+=2;s.r*=.6;s.life*=.8;kick(dx,dy,.5);SFX.shoot(1.8)}
 else if(P.wpn=='crumbler'){const s=mkShot(base,1,false,W.col);s.vx*=.8;s.vy*=.8;s.bomb=1;s.r=3.5;s.pierce=0;s.bounce=0;s.life=Math.min(s.life*1.2,60);kick(dx,dy,1.8);shake(2);SFX.shoot(.4)}
 else if(P.wpn=='bagel'){const s=mkShot(base,1.3,false,W.col);s.bagel=1;s.pierce=99;s.r=4.5;s.life=P.range*2;s.bounce=0;kick(dx,dy,1);SFX.shoot(.7)}
 casing(P,dx,dy,P.wpn=='toastgun'?2:1);
 if(--P.ammo<=0){floatText(P.x,P.y-12,'OUT OF AMMO','#ff2045');P.wpn=null;SFX.nope()}}
function casing(P,dx,dy,n=1){for(let i=0;i<n;i++)fxAdd({k:'casing',x:P.x,y:P.y-2,vx:-dy*(FX()<.5?1:-1)*.8+(FX()-.5)*.6,vy:-.6-FX()*.6,z:0,vz:-1.4-FX(),life:34+FX.int(10),col:P.wpn?WEAPONS[P.wpn].col:'#c8862a'})}
function pickWeapon(p){const run=GS.run,P=run.P;if(P.wpn)run.picks.push({t:'wpn',id:P.wpn,ammo:P.ammo,x:p.x+(P.x<p.x?10:-10),y:p.y,cool:120});
 P.wpn=p.id;P.ammo=p.ammo!=null?p.ammo:WEAPONS[p.id].ammo;const W=WEAPONS[p.id];banner(W.name,W.d.toUpperCase()+' · '+P.ammo+' AMMO',W.col,90);SFX.item();GS.ca=Math.max(GS.ca,6)}
// ===== destructible / interactive props =====
function liveProps(){const R=GS.run&&GS.run.room;return R&&R.pl?R.pl.filter(p=>!p.dead):[]}
function buildDyn(R){R.sgrid=new Uint8Array(R.grid);R.pmap=new Array(91).fill(null);for(const p of R.pl||[])if(!p.dead){R.sgrid[p.y*13+p.x]=1;R.pmap[p.y*13+p.x]=p}}
function initRoomProps(R){if(!R.pl)R.pl=(R.props||[]).map(p=>({...p,hp:PROPS[p.k].hp,px:(p.x+1)*TILE+8,py:(p.y+1)*TILE+8,flash:0,flip:false}));buildDyn(R)}
function propAtPx(x,y){const R=GS.run&&GS.run.room;if(!R||!R.pmap)return null;const tx=Math.floor(x/TILE)-1,ty=Math.floor(y/TILE)-1;if(tx<0||ty<0||tx>12||ty>6)return null;return R.pmap[ty*13+tx]}
function bulletSolid(x,y){const p=propAtPx(x,y);if(p)return !(p.k=='table'&&!p.flip);return solidPx(x,y,false)}
function flipTable(p){p.flip=true;p.hp=Math.max(p.hp,26);SFX.slam();shake(3);fxAdd({k:'ring',x:p.px,y:p.py,r:6,life:12,col:'#d0a060'});for(let i=0;i<6;i++)fxAdd({k:'dust',x:p.px+(FX()-.5)*14,y:p.py+5,vx:(FX()-.5),vy:(FX()-.5)*.5,life:22})}
function hitProp(p,dmg,src){if(p.dead)return;const run=GS.run;p.flash=4;p.jit=3;if(p.k=='terminal'){fxSparks(p.px,p.py-4,FX()*TAU,3,'#48e070');return}
 p.hp-=dmg;fxSparks(p.px,p.py-3,FX()*TAU,3,p.k=='screen'||p.k=='vend'?'#9be7ff':'#f6d36b');SFX.hit();
 if(p.k=='vend'&&FX()<.12){dropCoin(p.px,p.py+10,1);floatText(p.px,p.py-14,'CLUNK','#ffd400')}
 if(p.hp<=0)breakProp(p)}
const DEBRIS={crate:['#8a5a2b','#b07a40','#5a3a18'],vend:['#c81020','#9be7ff','#ffd400','#48e070'],screen:['#9be7ff','#e8ffff','#3a3e4a'],table:['#a0703a','#d0a060','#6b4a20'],barrel:['#48e070','#c9ccd6','#ffd400']};
function breakProp(p){const run=GS.run,R=run.room;p.dead=true;buildDyn(R);run.flowT=0;const cols=DEBRIS[p.k]||DEBRIS.crate;
 for(let i=0;i<(p.k=='vend'?22:14);i++){const a=FX()*TAU,v=.6+FX()*1.8;fxAdd({k:'shard',x:p.px+(FX()-.5)*8,y:p.py+(FX()-.5)*6,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.6,z:-4-FX()*6,vz:-1-FX()*1.5,life:40+FX.int(30),col:FX.pick(cols),glass:p.k=='screen'||p.k=='vend'&&i%2})}
 if(p.k=='screen'||p.k=='vend'){fxSparks(p.px,p.py-4,FX()*TAU,10,'#ffffff',2.6);SFX.shatter()}else SFX.crunch();
 stampDecal('rubble',p.px,p.py+4,cols[0]);shake(3);hitstop(2);
 if(p.k=='barrel')explode(p.px,p.py,32,14,'barrel');
 if(p.k=='crate'&&FX()<.3)dropCoin(p.px,p.py,1+FX.int(2));
 if(p.k=='vend'){dropCoin(p.px,p.py+6,3+FX.int(3));if(FX()<.4)run.picks.push({t:'heart',v:FX()<.5?1:2,x:p.px,y:p.py+12});floatText(p.px,p.py-16,'OUT OF ORDER','#9be7ff')}
 if(p.k=='screen'&&FX()<.3)dropCoin(p.px,p.py,1)}
// ===== explosions (barrels, crumb bombs, kernel panic) =====
function explode(x,y,r,dmg,src){const run=GS.run,P=run.P;fxAdd({k:'boom',x,y,life:18});fxAdd({k:'ring',x,y,r:r*.4,life:16,col:'#ff8a00',big:r});fxSparks(x,y,FX()*TAU,10,'#ffd400',2.8);SFX.boom(1);shake(src=='barrel'?8:5);hitstop(3);GS.ca=Math.max(GS.ca,8);
 stampDecal('scorch',x,y,'#000000');
 for(const e of run.ents){if(e.dead)continue;const d=Math.hypot(e.x-x,e.y-y);if(d<r+e.r){damageEnemy(e,e.boss?dmg*.5:dmg,null);if(hasSyn('meltdown')||src=='hot')e.burn={t:160,dps:1.5};if(!e.boss){const a=Math.atan2(e.y-y,e.x-x);e.vx+=Math.cos(a)*3;e.vy+=Math.sin(a)*3}}}
 for(const p of liveProps())if(Math.hypot(p.px-x,p.py-y)<r+6)hitProp(p,10,'boom');
 if(src=='barrel'&&Math.hypot(P.x-x,P.y-y)<r*.8)hurtPlayer(1,null)}
// ===== permanent floor decals: stamped straight into the room's baked background (zero per-frame cost) =====
function stampDecal(kind,x,y,col){const R=GS.run&&GS.run.room;if(!R||!R.bg)return;const g=R.bg.getContext('2d');g.save();g.setTransform(HD,0,0,HD,0,0);
 if(kind=='scorch'){g.globalAlpha=.35;g.fillStyle='#000';g.beginPath();g.ellipse(x,y+2,14,8,0,0,TAU);g.fill();g.globalAlpha=.5;for(let i=0;i<10;i++){const a=FX()*TAU,d=6+FX()*10;g.fillRect(x+Math.cos(a)*d,y+Math.sin(a)*d*.6,1,1)}}
 else if(kind=='splat'){g.globalAlpha=.4;g.fillStyle=col;for(let i=0;i<7;i++){const a=FX()*TAU,d=FX()*6;g.beginPath();g.ellipse(x+Math.cos(a)*d,y+4+Math.sin(a)*d*.5,1.5+FX()*2,1+FX(),0,0,TAU);g.fill()}}
 else if(kind=='rubble'){g.globalAlpha=.8;for(let i=0;i<9;i++){g.fillStyle=i%3?col:'#000';g.fillRect(x+(FX()-.5)*14,y+(FX()-.5)*6,1+FX.int(2)*.5,.5+FX.int(2)*.5)}}
 else if(kind=='casing'){g.globalAlpha=.9;g.fillStyle=col;g.fillRect(x,y,1,.5)}
 else if(kind=='shard'){g.globalAlpha=.7;g.fillStyle=col;g.fillRect(x,y,.5+FX.int(2)*.5,.5)}
 g.restore()}
// ===== callouts: speech bubbles from smart enemies =====
function say(e,kind){const run=GS.run;if(!run)return;const L=ENEMIES[e.t]&&CALLOUTS[ENEMIES[e.t].lines];if(!L||!L[kind])return;if(run.chatT>0&&kind!='down')return;e.say={s:FX.pick(L[kind]),t:0};run.chatT=kind=='down'?40:80;SFX.chirp()}
// ===== smart AI (Reply Guy / Sock Puppet): seek cover, flank in pairs, burst-fire, reload, call out =====
function pathStepTo(e,gx,gy){const g=GS.run.room.sgrid||GS.run.room.grid;const sx=clamp(Math.floor(e.x/TILE)-1,0,12),sy=clamp(Math.floor(e.y/TILE)-1,0,6);if(sx==gx&&sy==gy){const tx=(gx+1)*TILE+8,ty=(gy+1)*TILE+8,a=Math.atan2(ty-e.y,tx-e.x),d=Math.hypot(tx-e.x,ty-e.y);return d<2?[0,0]:[Math.cos(a),Math.sin(a)]}
 const prev=new Int16Array(91).fill(-1),q=[sy*13+sx];prev[sy*13+sx]=sy*13+sx;while(q.length){const c=q.shift();if(c==gy*13+gx)break;const cx=c%13,cy=(c/13)|0;for(const[dx,dy]of[[0,-1],[0,1],[-1,0],[1,0]]){const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>12||ny>6)continue;const i=ny*13+nx;if(prev[i]>=0||g[i])continue;prev[i]=c;q.push(i)}}
 if(prev[gy*13+gx]<0)return flowDir(e);let c=gy*13+gx;while(prev[c]!=sy*13+sx&&prev[c]!=c)c=prev[c];const tx=(c%13+1)*TILE+8,ty=(((c/13)|0)+1)*TILE+8,a=Math.atan2(ty-e.y,tx-e.x);return[Math.cos(a),Math.sin(a)]}
function aiSmart(e,sp){const run=GS.run,P=run.P,g=run.room.sgrid||run.room.grid;const see=los(e.x,e.y,P.x,P.y);if(see&&!e.spotted){e.spotted=1;say(e,'spot')}
 if(e.reload>0){e.reload--;if(e.reload==0)e.burst=0}
 e.think=(e.think||0)-1;if(e.think<=0||!e.goal){e.think=45+FX.int(40);const allies=run.ents.filter(o=>!o.dead&&ENEMIES[o.t]&&ENEMIES[o.t].ai=='smart');const idx=allies.indexOf(e);const role=e.reload>0?'cover':(idx%2?'flank':'cover');
  let cxA=0,cyA=0;for(const o of allies){cxA+=o.x;cyA+=o.y}cxA/=allies.length||1;cyA/=allies.length||1;const aAll=Math.atan2(cyA-P.y,cxA-P.x);
  const etx=Math.floor(e.x/TILE)-1,ety=Math.floor(e.y/TILE)-1;let best=null,bs=-1e9;
  for(let y=0;y<7;y++)for(let x=0;x<13;x++){if(g[y*13+x])continue;const md=Math.abs(x-etx)+Math.abs(y-ety);if(md>6)continue;const px=(x+1)*TILE+8,py=(y+1)*TILE+8,d=Math.hypot(px-P.x,py-P.y);let s=-Math.abs(d-(role=='flank'?60:85))*.4-md*2;
   let adj=false;for(const[dx,dy]of[[0,-1],[0,1],[-1,0],[1,0]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>12||ny>6||g[ny*13+nx])adj=true}
   const hidden=!los(px,py,P.x,P.y);if(role=='cover'&&hidden&&adj)s+=40;if(role=='cover'&&!hidden)s+=e.reload>0?-30:8;
   if(role=='flank'){const a=Math.atan2(py-P.y,px-P.x);s+=Math.abs(Math.sin(angDiff(a,aAll)))*45;if(!hidden)s+=10}
   if(d<34)s-=60;if(s>bs){bs=s;best=[x,y]}}
  const changed=!e.goal||!best||e.goal[0]!=best[0]||e.goal[1]!=best[1];e.goal=best;if(changed&&best&&FX()<.5)say(e,role)}
 let[mx,my]=e.goal?pathStepTo(e,e.goal[0],e.goal[1]):flowDir(e);e.moving=Math.abs(mx)+Math.abs(my)>.1;
 if(see&&!e.reload&&e.cd<=0){e.fireT=(e.fireT||0)+1;mx*=.25;my*=.25;if(e.fireT%9==1){const lead=10,ax=P.x+P.vx*lead,ay=P.y+P.vy*lead,a=Math.atan2(ay-e.y,ax-e.x);ebullet(e.x,e.y,Math.cos(a)*1.9,Math.sin(a)*1.9,{col:e.t=='sock'?'#f4f1e8':'#3a4f9a',r:2.5});SFX.shoot(.8);e.burst=(e.burst||0)+1;
   if(e.burst%3==0){e.cd=70+FX.int(40);e.fireT=0;if(e.burst>=6){e.reload=110;say(e,'reload');e.think=0}}}}
 return[mx*sp,my*sp]}
function aiPopup(e,sp){const run=GS.run,P=run.P;e.a+=.02;if(e.cd<=0){e.st=(e.st|0)+1;if(e.st%4==0){blink(e);e.cd=60}else{const n=run.floor>3?10:8;for(let i=0;i<n;i++){const a=i*TAU/n+e.st*TAU/(n*2);ebullet(e.x,e.y,Math.cos(a)*1.25,Math.sin(a)*1.25,{col:'#ff2bd6',r:2.5})}SFX.shoot(.6);e.cd=95}}
 return[Math.cos(e.a)*sp,Math.sin(e.a*1.3)*sp]}
function aiHop(e,sp){const P=GS.run.P;if(e.hopT>0){e.hopT--;return[e.hx*2.7,e.hy*2.7]}if(e.cd<=0){const a=Math.atan2(P.y-e.y,P.x-e.x)+(FX()-.5)*.5;e.hx=Math.cos(a);e.hy=Math.sin(a);e.hopT=14;e.cd=34+FX.int(30)}const[fx2,fy2]=flowDir(e);return[fx2*sp*.25,fy2*sp*.25]}
function aiDrone(e,sp){const run=GS.run,P=run.P;e.a+=.018*(e.dirn||(e.dirn=FX()<.5?-1:1));const tx=P.x+Math.cos(e.a)*72,ty=P.y+Math.sin(e.a)*52,d=Math.hypot(tx-e.x,ty-e.y)||1;
 if(e.cd<=0&&Math.hypot(P.x-e.x,P.y-e.y)<190){e.cd=105+FX.int(30);for(const o of[-.12,.12]){const lead=14,a=Math.atan2(P.y+P.vy*lead-e.y,P.x+P.vx*lead-e.x)+o;ebullet(e.x,e.y+4,Math.cos(a)*1.8,Math.sin(a)*1.8,{col:'#ff8a00',r:2.5})}SFX.shoot(.9)}
 return[(tx-e.x)/d*sp*1.2,(ty-e.y)/d*sp*1.2]}
// ===== perks: pick 1 of 3 between floors =====
function openPerks(){const run=GS.run;const keys=Object.keys(PERKS).filter(k=>!run.perks.includes(k));const opts=[];while(opts.length<3&&keys.length){opts.push(keys.splice(FX.int(keys.length),1)[0])}
 GS.perk={opts};setMode('perk');stopSong();SFX.glitch();const C=$('perkCards');C.innerHTML='';$('perkSub').textContent='FLOOR '+run.floor+' CLEARED. THE CRYPT REWRITES YOU. PICK ONE.';
 opts.forEach((k,i)=>{const p=PERKS[k];const b=document.createElement('button');b.className='card perkc';b.dataset.i=i;const cv2=iconCanvas(SPR[p.icon]?p.icon:'i_crust',6);b.appendChild(cv2);
  b.insertAdjacentHTML('beforeend',`<b>${p.name}</b><small>${p.d}</small><i>[${i+1}]</i>`);b.onclick=()=>pickPerk(i);C.appendChild(b)});PERK_T=performance.now()}
let PERK_T=0;
function pickPerk(i){const run=GS.run;if(!run||!GS.perk)return;const k=GS.perk.opts[i];if(!k)return;GS.perk=null;run.perks.push(k);PERKS[k].fx(run.P);SAVE.stats.perks++;save();
 banner('GLITCH: '+PERKS[k].name,PERKS[k].d,'#ff2bd6',120);SFX.item();setMode('play');GS.glitch=30;GS.ca=16;loadFloor(Math.min(MAX_FLOOR,run.floor+1))}

// ---- v0.3 per-frame item effects, orbit shields, arcs, lobbed boss bullets, the hidden portal, win art ----
// pickups never spawn inside props/rocks: nudge each new pickup to the nearest open tile (one-time check)
function freePx(x,y){const tx=Math.floor(x/TILE),ty=Math.floor(y/TILE);if(!solidAt(tx,ty,true))return null;const q=[[tx,ty]],seen=new Set([ty*RW+tx]);
 while(q.length){const[cx,cy]=q.shift();for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=cx+dx,ny=cy+dy;if(nx<1||ny<1||nx>=RW-1||ny>=RH-1||seen.has(ny*RW+nx))continue;seen.add(ny*RW+nx);if(!solidAt(nx,ny,true))return[nx*TILE+8,ny*TILE+8];q.push([nx,ny])}}return null}
// never leave the player embedded in a rock/prop (e.g. arriving on a new floor where a prop sits under the spawn point)
function unstick(P){for(let k=1;k<=12;k++)for(let i=0;i<8;i++){const a=i*TAU/8,x=P.x+Math.cos(a)*k,y=P.y+Math.sin(a)*k;if(!boxHit(x,y,P.r,true)){P.x=x;P.y=y;return}}const f=freePx(P.x,P.y);if(f){P.x=f[0];P.y=f[1]}}
function v3PlayerTick(P){{const run=GS.run;if(!P.roll&&boxHit(P.x,P.y,P.r,true))unstick(P);for(const e of run.ents){if(e.dead||e.boss||!e.fly||e.dormant)continue;if(solidPx(e.x,e.y,false)){if(!e._to||GS.t%30==0)e._to=freePx(e.x,e.y);if(e._to){e.x+=(e._to[0]-e.x)*.12;e.y+=(e._to[1]-e.y)*.12}}else e._to=null}const recheck=GS.t%30==0;for(const p of run.picks){if(p._ok&&!recheck)continue;p._ok=1;if(p.ped)continue;const f=freePx(p.x,p.y);if(f){p.x=f[0];p.y=f[1]}}}const run=GS.run;if(run.chatT>0)run.chatT--;
 if(P.timer&&run.ents.some(e=>!e.dead&&!e.dormant)){P.timerT++;const per=(hasSyn('caffeine')?180:360)/Math.max(1,P.timer*.75+.25);if(P.timerT>=per){P.timerT=0;for(let i=0;i<8;i++)mkShot(i*TAU/8+GS.t*.1,.6,false,'#e0a050');SFX.ding()}}
 if(P.capeRegen&&P.shield<P.shieldMax){P.capeT++;if(P.capeT>(hasSyn('cozy')?240:480)/P.capeRegen){P.capeT=0;P.shield++;floatText(P.x,P.y-12,'+SHIELD','#ffd400')}}}
function orbPos(P){if(!P.orbs)return[];const out=[];for(let i=0;i<P.orbs;i++){const a=GS.t*.07+i*TAU/P.orbs;out.push([P.x+Math.cos(a)*15,P.y-2+Math.sin(a)*12])}return out}
function arcFrom(e,dm){const run=GS.run,P=run.P;let n=P.chain+(hasSyn('mesh')?2:0);let from=e;const hit=new Set([e]);
 while(n-->0){let best=null,bd=56;for(const o of run.ents){if(o.dead||hit.has(o)||!targetable(o))continue;const d=Math.hypot(o.x-from.x,o.y-from.y);if(d<bd){bd=d;best=o}}if(!best)break;hit.add(best);
  fxAdd({k:'zap',x:from.x,y:from.y,x2:best.x,y2:best.y,life:8});damageEnemy(best,dm*.5,{vx:0,vy:0,ghost:true,arc:1});from=best}}
// lobbed boss bullets burst into a ring where they land
function bulletPop(b){const n=b.pop||8;for(let i=0;i<n;i++){const a=i*TAU/n+FX()*.3;ebullet(b.x,b.y,Math.cos(a)*1.2,Math.sin(a)*1.2,{col:b.col,r:2.5})}fxAdd({k:'ring',x:b.x,y:b.y,r:4,life:12,col:b.col});SFX.hit()}
// the floor-4 secret room hides a "suspicious link" into a hidden arena with INSIDER NO THREAT
function usePortal(p){const run=GS.run,P=run.P;SFX.glitch();GS.glitch=40;GS.ca=20;
 if(p.back!=null){enterRoom(p.back,null);P.x=RPW/2;P.y=RPH/2+24;return}
 const F=run.F,src=run.room;let R=F.rooms.find(r=>r.secretBoss);
 if(!R){R={id:F.rooms.length,gx:-99,gy:-99,dist:99,kind:'boss',secretBoss:1,hidden:1,theme:5,doors:{},secretDoors:{},seed:hash(run.seed+':insider'),visited:false,seen:false,secretOpen:{},crack:{},live:null,back:src.id,props:[],pickups:[],cleared:false};
  R.grid=makeLayout(RNG(R.seed),'boss');R.center=[6,3];R.spawns=[{t:'boss',x:6,y:2,boss:'insider'}];F.rooms.push(R)}
 enterRoom(R.id,null);P.x=RPW/2;P.y=RPH-30;banner('THE MAINFRAME','YOU CLICKED THE LINK. OF COURSE YOU DID.','#48e070',120)}
// win screen: the champion Skull dancing on a pile of gold toast
function winArt(){const c=$('oArt');if(!c)return;const g=c.getContext('2d');g.imageSmoothingEnabled=false;let f=0;clearInterval(winArt.t);winArt.t=setInterval(()=>{if(GS.mode!='over'){clearInterval(winArt.t);return}f++;
 g.clearRect(0,0,c.width,c.height);const h=GS.lastRun&&GS.lastRun.hero||SAVE.last||'toasty';for(let i=0;i<9;i++){const s=SPR['i_goldtoast'];g.drawImage(s.c,8+i*20,c.height-26+((i+f)%2)*2,24,24)}
 const s=SPR['h_'+h+'_d_w'+(f%4)]||SPR.toasty;g.drawImage(s.c,c.width/2-36,c.height-100+(f%2?-4:0),72,81);
 for(let i=0;i<14;i++){g.fillStyle=['#ffd400','#ff2bd6','#00f0ff'][i%3];g.fillRect((i*37+f*7)%c.width,(i*23+f*9)%(c.height-30),3,3)}},120)}

// ---- v0.4 systems ("BRO-FORCE" pass): destructible terrain, chain-reaction kegs, caged Skullz + bro swap, Fuse Bun + Heavy Loaf AI, panic,
// hero specials on a cooldown, checkpoint flag celebration, hero intro freeze-frame ----
Object.assign(DEBRIS,{bkeg:['#f6d36b','#c8862a','#fff2a8'],batt:['#00f0ff','#3a3e4a','#ff2bd6'],cage:['#9aa4b0','#5c6570','#c9ccd6']});
Object.assign(SFX,{
 fanfare(){const t=now();if(!t)return;[523,659,784,1047,784,1047,1319].forEach((f,i)=>osc('square',f,t+i*.09,.16,.06,AU.sfx));osc('triangle',1568,t+.66,.6,.09,AU.sfx);nz(t+.6,.4,.05,AU.sfx,'highpass',6000)},
 intro(){const t=now();if(!t)return;osc('sawtooth',82,t,.5,.16,AU.sfx,41);nz(t,.35,.14,AU.sfx,'lowpass',800);[330,440,554,659].forEach((f,i)=>osc('square',f,t+.12+i*.07,.14,.06,AU.sfx));osc('square',880,t+.45,.4,.07,AU.sfx,890)},
 fuse(){const t=now();if(!t)return;nz(t,.25,.05,AU.sfx,'highpass',5000,2)},
 rescue(){const t=now();if(!t)return;[392,523,659,784,1047].forEach((f,i)=>osc('triangle',f,t+i*.07,.2,.08,AU.sfx));SFX.shatter()}});
{const _np=newPlayer;newPlayer=function(h){const P=_np(h);P.specCd=0;P.specIF=0;P.lives=0;P.swapTo=null;return P}}
function V4(){const run=GS.run;return run.v4||(run.v4={strikes:[],nades:[],ghosts:[],fx:[],jet:null,flagAt:0,terrBroken:0,chain:0})}
// ===== destructible terrain =====
buildDyn=function(R){R.sgrid=new Uint8Array(R.grid);R.pmap=new Array(91).fill(null);for(const p of R.pl||[])if(!p.dead){R.sgrid[p.y*13+p.x]=1;R.pmap[p.y*13+p.x]=p}
 if(R.th)for(let i=0;i<91;i++)if(R.th[i]>0)R.sgrid[i]=1};
{const _irp=initRoomProps;initRoomProps=function(R){if(!R.th){R.th=new Float32Array(91);R.tk=new Array(91).fill(null);R.tf=new Uint8Array(91);for(const t of R.terrain||[]){const i=t.y*13+t.x;R.th[i]=TERRAIN[t.k].hp;R.tk[i]=t.k}}
 _irp(R);const cur=GS.run&&GS.run.P&&GS.run.P.hero;for(const p of R.pl||[])if(p.k=='cage'&&!p.hero){const opts=SAVE.heroes.filter(h=>HEROES[h]&&h!=cur);p.hero=opts.length?FX.pick(opts):HERO_ORDER.find(h=>h!=cur)}}}
function terrAtPx(x,y){const R=GS.run&&GS.run.room;if(!R||!R.th)return -1;const tx=Math.floor(x/TILE)-1,ty=Math.floor(y/TILE)-1;if(tx<0||ty<0||tx>12||ty>6)return -1;const i=ty*13+tx;return R.th[i]>0?i:-1}
const shotTerrDmg=s=>s.dmg*((s.golden||s.toast||s.bagel||s.r>=4)?1:.4)*(s.ghost?.5:1);
function hitTerr(i,dmg){const run=GS.run,R=run.room;if(!R.th||!(R.th[i]>0))return;R.th[i]-=dmg;R.tf[i]=4;const x=(i%13+1)*TILE+8,y=(((i/13)|0)+1)*TILE+8;
 if(FX()<.5)fxAdd({k:'dust',x:x+(FX()-.5)*10,y:y+4,vx:(FX()-.5)*.5,vy:-.2,life:14});if(R.th[i]<=0)breakTerr(i)}
function breakTerr(i){const run=GS.run,R=run.room;R.th[i]=0;buildDyn(R);run.flowT=0;const V=V4();V.terrBroken++;run.terrBroken=(run.terrBroken||0)+1;
 const x=(i%13+1)*TILE+8,y=(((i/13)|0)+1)*TILE+8,T=THEMES[R.theme||run.floor]||THEMES[1],cols=[T.brick,T.brick2,T.brickHi,'#6a6258'];
 for(let k=0;k<12;k++){const a=FX()*TAU,v=.5+FX()*1.6;fxAdd({k:'shard',x:x+(FX()-.5)*12,y:y+(FX()-.5)*10,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.6,z:-3-FX()*8,vz:-1-FX()*1.6,life:36+FX.int(26),col:FX.pick(cols)})}
 for(let k=0;k<6;k++)fxAdd({k:'dust',x:x+(FX()-.5)*14,y:y+(FX()-.5)*8,vx:(FX()-.5)*.8,vy:(FX()-.5)*.6,life:26+FX.int(12)});
 stampDecal('rubble',x,y+2,T.brick);stampDecal('rubble',x+3,y-2,T.brickHi);SFX.crunch();shake(2.5);hitstop(1)}
function terrBlast(x,y,r,dmg){const R=GS.run.room;if(!R.th)return;for(let i=0;i<91;i++){if(!(R.th[i]>0))continue;const tx=(i%13+1)*TILE+8,ty=(((i/13)|0)+1)*TILE+8;if(Math.hypot(tx-x,ty-y)<r+8)hitTerr(i,dmg)}}
// ===== explosions: chew terrain, chain kegs with a short stagger =====
{const _ex=explode;explode=function(x,y,r,dmg,src){_ex(x,y,r,dmg,src);terrBlast(x,y,r,8+dmg*.8)}}
{const _sd=stampDecal;stampDecal=function(kind,x,y,col){if(kind!='scorchBig')return _sd(kind,x,y,col);const R=GS.run&&GS.run.room;if(!R||!R.bg)return;const g=R.bg.getContext('2d');g.save();g.setTransform(HD,0,0,HD,0,0);
 g.globalAlpha=.42;g.fillStyle='#000';g.beginPath();g.ellipse(x,y+2,24,13,0,0,TAU);g.fill();g.globalAlpha=.3;g.beginPath();g.ellipse(x,y+2,15,8,0,0,TAU);g.fill();g.globalAlpha=.6;
 for(let i=0;i<16;i++){const a=FX()*TAU,d=10+FX()*16;g.fillStyle=FX()<.2?(col||'#ff8a00'):'#000';g.fillRect(x+Math.cos(a)*d,y+2+Math.sin(a)*d*.55,1,1)}g.restore()}}
{const _hp=hitProp;hitProp=function(p,dmg,src){if(p.dead)return;
 if(p.k=='cage'){if(!src)return;p.hp-=dmg;p.flash=4;p.jit=3;fxSparks(p.px,p.py-6,FX()*TAU,3,'#c9ccd6');SFX.hit();if(p.hp<=0)rescueCage(p);return}
 if(isKeg(p)&&src=='boom'){if(!(p.fuse>0)||p.fuse>12){p.fuse=5+FX.int(7);p.lit=1}p.flash=4;return}
 _hp(p,dmg,src);if(!p.dead&&isKeg(p)&&p.hp<=PROPS[p.k].hp*.5&&!(p.fuse>0)){p.fuse=80;p.lit=1;SFX.fuse();floatText(p.px,p.py-14,'SSSS...','#ff8a00')}}}
{const _bp=breakProp;breakProp=function(p){if(p.dead)return;const K=KEGS[p.k];_bp(p);if(!K)return;const run=GS.run,V=V4();V.chain++;run.kegs=(run.kegs||0)+1;
 if(p.k!='barrel')explode(p.px,p.py,K.r,K.dmg,'barrel');stampDecal('scorchBig',p.px,p.py,K.col);shake(13);hitstop(4);GS.ca=Math.max(GS.ca,12);
 fxAdd({k:'ring',x:p.px,y:p.py,r:K.r*.3,life:22,col:K.col,big:K.r*1.2});for(let i=0;i<8;i++){const a=FX()*TAU;fxAdd({k:'spark',x:p.px,y:p.py,vx:Math.cos(a)*3,vy:Math.sin(a)*3,life:12,col:K.col})}
 if(p.k=='bkeg')run.puddles.push({x:p.px,y:p.py+3,r:20,t:320,butter:1});
 if(p.k=='batt'){let n=3;for(const e of run.ents){if(n<=0)break;if(e.dead||!targetable(e)||Math.hypot(e.x-p.px,e.y-p.py)>78)continue;n--;fxAdd({k:'zap',x:p.px,y:p.py,x2:e.x,y2:e.y,life:10});damageEnemy(e,7,null)}}}}
// ===== caged Skullz: break the cage -> +1 life, and (bro swap) your next death respawns you as the rescued Skull, items kept =====
function rescueCage(p){const run=GS.run,P=run.P,R=run.room;p.dead=true;buildDyn(R);run.flowT=0;
 for(let i=0;i<14;i++){const a=FX()*TAU,v=.6+FX()*1.6;fxAdd({k:'shard',x:p.px+(FX()-.5)*10,y:p.py+(FX()-.5)*8,vx:Math.cos(a)*v,vy:Math.sin(a)*v*.6,z:-6-FX()*8,vz:-1.2-FX()*1.5,life:40+FX.int(30),col:FX.pick(DEBRIS.cage)})}
 P.lives=(P.lives||0)+1;P.swapTo=p.hero;run.rescued=(run.rescued||0)+1;SAVE.stats.rescues=(SAVE.stats.rescues||0)+1;save();
 const H=HEROES[p.hero];banner('SKULL RESCUED!',H.name+' JOINS THE SQUAD · +1 LIFE'+(SAVE.set.broswap?' · BRO SWAP READY':''),'#48e070',140);
 V4().fx.push({k:'freed',x:p.px,y:p.py,hero:p.hero,t:0});SFX.rescue();shake(5);hitstop(3);GS.ca=Math.max(GS.ca,10);GS.glitch=Math.max(GS.glitch,10);
 floatText(p.px,p.py-22,'+1 LIFE','#48e070');fxAdd({k:'ring',x:p.px,y:p.py,r:6,life:20,col:'#48e070',big:30})}
{const _pd=playerDie;playerDie=function(){const run=GS.run;if(run&&!run.over&&run.P.lives>0){run.P.lives--;broRespawn();return}_pd()}}
function broRespawn(){const run=GS.run,old=run.P;const to=SAVE.set.broswap&&old.swapTo&&HEROES[old.swapTo]?old.swapTo:old.hero;const N=newPlayer(to);
 for(const k of old.order){if(!ITEMS[k]||ITEMS[k].sig)continue;N.items[k]=(N.items[k]||0)+1;N.order.push(k);if(ITEMS[k].fx)ITEMS[k].fx(N)}
 for(const k of run.perks)PERKS[k].fx(N);if(run.chal.includes('glass'))N.maxhp=2;
 Object.assign(N,{x:old.x,y:old.y,gold:old.gold,blanks:Math.max(1,old.blanks),wpn:old.wpn,ammo:old.ammo,lives:old.lives,revive:old.revive,swapTo:null,inv:150,specCd:0,face:old.face,aim:old.aim.slice()});
 N.hp=N.maxhp;N.shield=N.shieldMax;run.P=N;const swapped=to!=old.hero;run.hero=to;run.swaps=(run.swaps||0)+(swapped?1:0);run.ebul=[];
 for(const e of run.ents){if(e.dead||e.boss)continue;const d=Math.hypot(e.x-N.x,e.y-N.y);if(d<60){const a=Math.atan2(e.y-N.y,e.x-N.x);e.vx+=Math.cos(a)*4;e.vy+=Math.sin(a)*4}}
 fxAdd({k:'ring',x:N.x,y:N.y,r:6,life:22,col:HEROES[to].col,big:60});burst(N.x,N.y,HEROES[to].col,24,2.4);unstick(N);
 banner(swapped?'BRO SWAP!':'EXTRA LIFE!',swapped?HEROES[to].name+' TAKES OVER. ITEMS KEPT.':'BACK FROM THE DEAD.',HEROES[to].col,110);heroIntro(to,{swap:1,dur:75});GS.glitch=24;GS.ca=14}
// ===== enemies: FUSE BUN (lights on sight, sprints, explodes; killing a lit one still pops it) + HEAVY LOAF (spin-up, sweeping crumb stream) =====
const _killE=killEnemy;
killEnemy=function(e){if(e.t=='bomber'&&e.fuse>0&&!e.dead&&!e.boomed){bomberBoom(e);return}_killE(e)};
function bomberBoom(e){if(e.boomed)return;e.boomed=1;e.fuse=0;if(!e.dead)_killE(e);explode(e.x,e.y,30,12,'barrel');stampDecal('scorchBig',e.x,e.y,'#ff8a00');shake(10);floatText(e.x,e.y-12,'KA-BUN!','#ff8a00');V4().bomberBooms=(V4().bomberBooms||0)+1}
function aiBomb(e,sp){const run=GS.run,P=run.P;const d=Math.hypot(P.x-e.x,P.y-e.y);
 if(!(e.fuse>0)){if(e.burn||(d<135&&los(e.x,e.y,P.x,P.y))){e.fuse=e.burn?45:110;e.fuse0=e.fuse;say(e,'spot');SFX.fuse()}else{const[fx2,fy2]=flowDir(e);e.a+=(FX()-.5)*.3;return[fx2*sp*.4+Math.cos(e.a)*.2,fy2*sp*.4+Math.sin(e.a)*.2]}}
 e.fuse--;if(GS.t%3==0)fxSparks(e.x+1,e.y-9,-Math.PI/2,1,'#ffd400',1);if(e.fuse<=0||d<e.r+P.r+5){bomberBoom(e);return[0,0]}
 const[fx2,fy2]=flowDir(e);return[fx2*sp*2.4,fy2*sp*2.4]}
function aiHeavy(e,sp){const run=GS.run,P=run.P;const dx=P.x-e.x,dy=P.y-e.y,d=Math.hypot(dx,dy)||1;
 if(e.spin>0){e.spin--;e.ga+=clamp(angDiff(e.ga,Math.atan2(dy,dx)),-.05,.05);if(e.spin==0){e.fireN=14;e.sweep=(FX()<.5?-1:1)*.025}return[0,0]}
 if(e.fireN>0){if(GS.t%4==0){const a=e.ga+(FX()-.5)*.12,mx=e.x+Math.cos(a)*10,my=e.y+Math.sin(a)*10-1;const b=ebullet(mx,my,Math.cos(a)*2.1,Math.sin(a)*2.1,{col:'#ffb040',r:3.2});if(b)b.heavy=1;
   e.fireN--;e.ga+=e.sweep;SFX.shoot(.45);fxAdd({k:'muzzle',x:mx,y:my,life:4,col:'#ffb040'});if(e.fireN==0){e.cd=130+FX.int(50);if(FX()<.5)say(e,'reload')}}return[-Math.cos(e.ga)*.08,-Math.sin(e.ga)*.08]}
 if(e.cd<=0&&d<190&&los(e.x,e.y,P.x,P.y)){e.spin=36;e.ga=Math.atan2(dy,dx);say(e,'spot');SFX.warn();return[0,0]}
 const[fx2,fy2]=flowDir(e);const k=d<70?-.6:1;return[fx2*sp*k,fy2*sp*k]}
// panic: burning enemies run around screaming; anyone near a lit keg or a lit Fuse Bun bolts away from it
function v4Panic(e,mx,my,sp){if(e.t=='bomber'&&e.fuse>0)return[mx,my];const run=GS.run;
 if(!(e.fearT>0)){e.fearT=6;e.fear=null;for(const p of liveProps())if(p.fuse>0&&Math.hypot(p.px-e.x,p.py-e.y)<54){e.fear={x:p.px,y:p.py};break}
  if(!e.fear)for(const o of run.ents)if(o!==e&&o.t=='bomber'&&o.fuse>0&&!o.dead&&Math.hypot(o.x-e.x,o.y-e.y)<42){e.fear={x:o.x,y:o.y};break}}else e.fearT--;
 if(!e.burn&&!e.fear)return[mx,my];e.panicked=(e.panicked||0)+1;e.cd=Math.max(e.cd,20);if(!e.say&&run.chatT<=0&&FX()<.05){e.say={s:FX.pick(PANIC_LINES),t:0};run.chatT=45}
 const v=Math.max(sp,.55)*1.9;if(e.fear){const a=Math.atan2(e.y-e.fear.y,e.x-e.fear.x)+(FX()-.5)*.4;return[Math.cos(a)*v,Math.sin(a)*v]}
 e.pa=(e.pa??FX()*TAU)+(FX()-.5)*.6;return[Math.cos(e.pa)*v,Math.sin(e.pa)*v]}
// ===== hero specials (R / C / middle-click / touch SPECIAL) =====
function specDir(P){const m=Math.hypot(P.vx,P.vy);if(m>.3)return[P.vx/m,P.vy/m];const a=Math.hypot(P.aim[0],P.aim[1])||1;return[P.aim[0]/a,P.aim[1]/a]}
function useSpecial(){const run=GS.run;if(!run||run.over)return false;const P=run.P;if(P.specCd>0){if(!P._cdMsg||GS.t-P._cdMsg>40){P._cdMsg=GS.t;SFX.nope()}return false}if(P.roll)return false;
 const S=SPECIALS[P.hero];if(!S)return false;let ok=true;
 if(P.hero=='toasty')specStrike(P);else if(P.hero=='butter')specSlide(P);else if(P.hero=='glitch')ok=specGlitch(P);else if(P.hero=='pyrite')specNade(P);else ok=false;
 if(!ok){SFX.nope();return false}P.specCd=Math.round(S.cd*(P.specMul||1));run.specUsed=(run.specUsed||0)+1;floatText(P.x,P.y-16,S.name+'!',HEROES[P.hero].col);return true}
function specStrike(P){const run=GS.run,V=V4();const t=nearestTarget(999);let cx=t?t.x:P.x+P.aim[0]*70,cy=t?t.y:P.y+P.aim[1]*70;cx=clamp(cx,TILE+10,RPW-TILE-10);cy=clamp(cy,TILE+10,RPH-TILE-10);
 const foes=run.ents.filter(e=>targetable(e)).sort((a,b)=>Math.hypot(a.x-cx,a.y-cy)-Math.hypot(b.x-cx,b.y-cy)).slice(0,3);
 for(let i=0;i<6;i++){const f=foes[i%Math.max(1,foes.length)];let x=f&&i<foes.length?f.x:cx+(FX()-.5)*56,y=f&&i<foes.length?f.y:cy+(FX()-.5)*36;x=clamp(x,TILE+6,RPW-TILE-6);y=clamp(y,TILE+6,RPH-TILE-6);V.strikes.push({x,y,t:0,at:32+i*7})}
 V.jet={x:-30,y:20};SFX.warn();GS.ca=Math.max(GS.ca,6)}
function specSlide(P){const[dx,dy]=specDir(P);P.roll={t:0,dur:18,dx,dy,iF:26,slide:1,hit:new Set()};SFX.roll();shake(2)}
{const _rt=rollTick;rollTick=function(P){const R=P.roll;if(!R.slide)return _rt(P);const run=GS.run;R.t++;const k=R.t<R.dur*.75?1:.55;P.vx=R.dx*4.2*k;P.vy=R.dy*4.2*k;
 if(R.t%2==0)run.puddles.push({x:P.x,y:P.y+4,r:8,t:240,butter:1});if(R.t%2==1)fxAdd({k:'dust',x:P.x,y:P.y+6,vx:-R.dx*.5,vy:-R.dy*.5,life:16});
 for(const e of run.ents){if(e.dead||R.hit.has(e)||!targetable(e))continue;if(Math.hypot(e.x-P.x,e.y-P.y)<e.r+P.r+3){R.hit.add(e);damageEnemy(e,4+P.dmg*.5,{vx:R.dx*3,vy:R.dy*3,ghost:true})}}
 for(const p of liveProps())if(Math.hypot(p.px-P.x,p.py-P.y)<14)hitProp(p,4,'slide');if(R.t>=R.dur){P.roll=null;groundPound(P)}}}
function groundPound(P){const run=GS.run,r=48,dmg=12+P.dmg*1.5;for(const e of run.ents){if(e.dead)continue;const d=Math.hypot(e.x-P.x,e.y-P.y);if(d<r+e.r){const a=Math.atan2(e.y-P.y,e.x-P.x);damageEnemy(e,e.boss?dmg*.5:dmg,{vx:Math.cos(a),vy:Math.sin(a),ghost:true});if(!e.boss){e.vx+=Math.cos(a)*5;e.vy+=Math.sin(a)*5}}}
 for(const p of liveProps())if(Math.hypot(p.px-P.x,p.py-P.y)<r+6)hitProp(p,12,'boom');terrBlast(P.x,P.y,40,20);
 fxAdd({k:'ring',x:P.x,y:P.y+4,r:6,life:20,col:'#f6d36b',big:r});fxAdd({k:'ring',x:P.x,y:P.y+4,r:3,life:16,col:'#ffffff',big:r*.7});for(let i=0;i<12;i++){const a=i*TAU/12;fxAdd({k:'dust',x:P.x+Math.cos(a)*10,y:P.y+5+Math.sin(a)*5,vx:Math.cos(a)*1.6,vy:Math.sin(a)*.8,life:26})}
 run.puddles.push({x:P.x,y:P.y+4,r:22,t:300,butter:1});shake(10);hitstop(5);GS.ca=Math.max(GS.ca,10);SFX.slam();SFX.boom(.6);floatText(P.x,P.y-22,'GROUND POUND!','#f6d36b');V4().pounds=(V4().pounds||0)+1}
function specGlitch(P){const run=GS.run,V=V4();const[dx,dy]=specDir(P);let best=null;for(let d=12;d<=88;d+=4){const x=P.x+dx*d,y=P.y+dy*d;if(x<TILE+P.r||x>RPW-TILE-P.r||y<TILE+P.r||y>RPH-TILE-P.r)break;if(!boxHit(x,y,P.r,true))best=[x,y]}
 if(!best)return false;const ox=P.x,oy=P.y,L=Math.hypot(best[0]-ox,best[1]-oy)||1;
 for(const e of run.ents){if(e.dead||!targetable(e))continue;const t=clamp(((e.x-ox)*(best[0]-ox)+(e.y-oy)*(best[1]-oy))/(L*L),0,1),qx=ox+(best[0]-ox)*t,qy=oy+(best[1]-oy)*t;if(Math.hypot(e.x-qx,e.y-qy)<e.r+8)damageEnemy(e,6+P.dmg,{vx:dx,vy:dy,ghost:true})}
 V.ghosts.push({x:ox,y:oy,t:16,name:heroPose(P).name});fxAdd({k:'zap',x:ox,y:oy,x2:best[0],y2:best[1],life:10});burst(ox,oy,'#00f0ff',12,1.8);
 P.x=best[0];P.y=best[1];P.specIF=30;burst(P.x,P.y,'#ff2bd6',12,1.8);GS.glitch=Math.max(GS.glitch,18);GS.ca=Math.max(GS.ca,12);SFX.glitch();return true}
function specNade(P){const V=V4();const t=nearestTarget(160);const tx=t?t.x:P.x+P.aim[0]*80,ty=t?t.y:P.y+P.aim[1]*80,T=34;V.nades.push({x:P.x,y:P.y-2,vx:(tx-P.x)/T,vy:(ty-P.y)/T,z:0,vz:-3.2,t:52,spin:0,age:0,tg:t||null});SFX.shoot(.5);kick(P.aim[0],P.aim[1],1)}
{const _hurt=hurtPlayer;hurtPlayer=function(n,src){const run=GS.run;if(run&&run.P.specIF>0)return;if(GS.heroIntro)return;_hurt(n,src)}}
// ===== checkpoint flag: beating the floor boss raises the flag in the start room (celebration card + small reward) =====
{const _bd=bossDefeated;bossDefeated=function(e){_bd(e);const run=GS.run;if(run&&!run.room.secretBoss)V4().flagAt=100}}
function raiseFlag(){const run=GS.run,P=run.P,R0=run.F.rooms[run.F.start];if(R0.flagUp)return;R0.flagUp=GS.t;run.flags=(run.flags||0)+1;
 const fw=[];for(let i=0;i<7;i++)fw.push({x:.15+FX()*.7,y:.15+FX()*.4,t0:24+i*16,col:FX.pick(['#ffd400','#ff2bd6','#00f0ff','#48e070'])});GS.flagCel={t:0,floor:run.floor,fw};
 P.blanks=Math.min(9,P.blanks+1);P.hp=Math.min(P.maxhp,P.hp+1);SFX.fanfare();floatText(P.x,P.y-16,'+1 BLANK +1 HP','#ffd400')}
// ===== hero intro freeze-frame =====
function heroIntro(h,o={}){GS.heroIntro={t:0,hero:h,dur:o.dur||120,swap:!!o.swap};GS.introTap=0;SFX.intro();GS.glitch=Math.max(GS.glitch,10);GS.ca=Math.max(GS.ca,8)}
addEventListener('pointerdown',()=>{if(GS.heroIntro)GS.introTap=1},{capture:true,passive:true});
{const _sr=startRun;startRun=function(h,s){GS.heroIntro=null;GS.flagCel=null;_sr(h,s);if(GS.mode=='play'&&(!navigator.webdriver||QS.get('intro')))heroIntro(h)}}
{const _er=enterRoom;enterRoom=function(id,from){_er(id,from);const run=GS.run;if(run&&run.v4){const V=run.v4;V.strikes=[];V.nades=[];V.ghosts=[];V.fx=[];V.jet=null}}}
// ===== per-frame v0.4 tick (runs after the v0.3 update) =====
{const _ur=updateRun;updateRun=function(){const I=GS.heroIntro;if(I&&GS.mode=='play'){I.t++;if(GS.banner)GS.banner.t=Math.min(GS.banner.t,2);if(I.t>=I.dur||(I.t>30&&(PRESS.size||GS.introTap))){GS.heroIntro=null;GS.introTap=0}return}_ur();v4Tick()}}
function v4Tick(){const run=GS.run;if(!run||run.over||GS.slide||GS.mode!='play')return;const P=run.P,V=V4();
 if(P.specCd>0)P.specCd--;if(P.specIF>0)P.specIF--;const want=pressed('r')||pressed('c')||pressed('spec')||TOUCH.spec>0;TOUCH.spec=0;if(want)useSpecial();
 for(const p of liveProps())if(p.fuse>0){p.fuse--;if(GS.t%3==0)fxSparks(p.px,p.py-9,-Math.PI/2,1,'#ffd400',1.2);if(p.fuse<=0)breakProp(p)}
 const R=run.room;if(R.tf)for(let i=0;i<91;i++)if(R.tf[i])R.tf[i]--;
 for(const s of V.strikes){s.t++;if(s.t==s.at){explode(s.x,s.y,22,10+P.dmg*.8,'spec');for(let i=0;i<5;i++){const a=FX()*TAU;fxAdd({k:'shard',x:s.x,y:s.y,vx:Math.cos(a)*1.4,vy:Math.sin(a)*.8,z:-4,vz:-1.5,life:30,col:FX()<.5?'#e0a050':'#f6d36b'})}}}
 V.strikes=V.strikes.filter(s=>s.t<s.at);if(V.jet){V.jet.x+=4.5;if(V.jet.x>RPW+40)V.jet=null}
 for(const n of V.nades){n.t--;n.age++;n.spin+=.3;if(n.tg&&!n.bounced&&!n.tg.dead&&n.age<34){const k=Math.max(3,34-n.age);n.vx=lerp(n.vx,(n.tg.x-n.x)/k,.2);n.vy=lerp(n.vy,(n.tg.y-n.y)/k,.2)}const nx=n.x+n.vx,ny=n.y+n.vy;if(boxHit(nx,n.y,2,false))n.vx*=-.6;else n.x=nx;if(boxHit(n.x,ny,2,false))n.vy*=-.6;else n.y=ny;n.vz+=.19;n.z+=n.vz;
  if(n.z>0){n.z=0;n.vz*=-.45;n.vx*=.7;n.vy*=.7;if(Math.abs(n.vz)>.6)SFX.hit();if(!n.bounced){n.bounced=1;if(run.ents.some(e=>!e.dead&&targetable(e)&&Math.hypot(e.x-n.x,e.y-n.y)<e.r+16))n.t=Math.min(n.t,3)}}
  if(n.t<=0){const alive=run.ents.filter(e=>!e.dead&&!e.boss);explode(n.x,n.y,36,14+P.dmg*1.2,'spec');for(const e of alive)if(e.dead){dropCoin(e.x,e.y,1+FX.int(2));V.goldKills=(V.goldKills||0)+1}fxCoin(n.x,n.y);burst(n.x,n.y,'#ffd400',16,2.2)}}
 V.nades=V.nades.filter(n=>n.t>0);
 for(const g of V.ghosts){g.t--;if(g.t<=0)explode(g.x,g.y,26,8+P.dmg,'spec')}V.ghosts=V.ghosts.filter(g=>g.t>0);
 for(const f of V.fx)f.t++;V.fx=V.fx.filter(f=>f.t<70);
 if(V.flagAt>0&&--V.flagAt==0)raiseFlag();
 if(IS_TOUCH&&GS.t%6==0)specButtonTick(P)}

// ---- THE CRYPT (hub town) + DOM menus ----
const NPCS=[
 {id:'smith',name:'BRICK THE TOASTMASTER',spr:'npc_smith',tx:3,ty:2,sign:'UPGRADES',say:'GOLD IN, SKULL OUT. EVERYTHING HERE IS PERMANENT.'},
 {id:'wizard',name:'THE STONE PLACE WIZARD',spr:'npc_wizard',tx:11,ty:2,sign:'RELICS',say:'WE MET AT A STONE PLACE, REMEMBER? UNLOCK A RELIC AND THE CRYPT MAY OFFER IT TO YOU.'},
 {id:'cat',name:'THE OFFICE CAT',spr:'npc_cat',tx:2,ty:6,sign:'STATS',say:'THIS FREAKING CAT, I SWEAR.'},
];
function makeHubRoom(){const grid=new Uint8Array(91);for(const[x,y]of[[0,0],[12,0],[0,6],[12,6],[5,0],[7,0]])grid[y*13+x]=x==5||x==7?2:1;grid[3*13+6]=3;
 for(const n of NPCS)grid[(n.ty-1)*13+n.tx-1]=0;const r={kind:'hub',grid,doors:{},secretDoors:{},hubGate:true,cleared:true,seed:777,gx:0,gy:0};r.bg=bakeRoom(r,'hub');
 const g=r.bg.getContext('2d'),P=new PB(RPW*HD,RPH*HD);
 // --- the stairs down (gate) ---
 const gx=RPW*HD/2;P.box(gx-30,0,60,34,'#2a3a38',3);P.rect(gx-26,0,52,32,'#000000');for(let i=0;i<6;i++)P.rect(gx-24+i*2,2+i*5,48-i*4,3,mix('#4a3816','#000000',i/6));
 P.rect(gx-28,0,2,33,'#ffd400');P.rect(gx+26,0,2,33,'#ffd400');P.rect(gx-30,0,60,3,'#ffd400');P.rect(gx-30,2,60,1,'#8a6a10');
 // --- BRICK'S FORGE (upgrades) ---
 const fx=60;P.box(fx,0,104,30,'#5a2a1a',2);for(let y=6;y<30;y+=5)for(let x=fx+((y/5)%2)*6;x<fx+104;x+=12)P.rect(x,y,11,4,mix('#6a3420','#8a4a2a',((x*7+y)%5)/5));
 for(let x=fx;x<fx+104;x+=6){P.box(x,0,6,6,'#8a1f1a',2)}P.box(fx+92,0,12,16,'#4a2418',1);P.rect(fx+90,0,16,3,'#2a1410');
 P.rect(fx+40,8,24,20,'#1a0804');for(let j=0;j<18;j++)P.rect(fx+42,10+j,20,1,mix('#3a1004','#ff8a00',j/18));P.rect(fx+44,24,16,3,'#ffd400');P.box(fx+46,20,12,5,'#3a3e4a',1);P.rect(fx+50,25,4,3,'#3a3e4a');
 P.rect(fx+38,6,28,2,'#2a1410');for(let x=fx;x<fx+104;x+=8){P.rect(x,30,8,4,(x/8)%2?'#0b9191':'#f6d36b');P.ell(x+4,34,4,2,(x/8)%2?'#0b9191':'#f6d36b',{flat:1,clip:(a,b)=>b>=34})}
 P.box(fx+8,12,22,12,'#3a3644',1);P.rect(fx+10,14,18,8,'#c8862a');P.rect(fx+11,15,7,3,'#ffd400');P.rect(fx+20,15,6,6,'#a9b3bd'); // window w/ tools
 // --- THE WIZARD'S TOWER (relics) ---
 const wx=316;P.box(wx,0,104,30,'#3b1a70',2);for(let y=4;y<30;y+=6)for(let x=wx+((y/6)%2)*7;x<wx+104;x+=14)P.rect(x,y,13,5,mix('#4b2290','#5a2aa8',((x*3+y)%7)/7));
 for(let x=wx;x<wx+104;x+=10)P.rect(x,0,6,4,'#5a2aa8');P.ell(wx+52,15,10,10,'#1a0830',{flat:1});P.ell(wx+52,15,8,8,'#00a8c0');P.rect(wx+51,7,2,16,'#e8ffff');P.rect(wx+44,14,16,2,'#e8ffff');
 P.box(wx+8,4,14,22,'#ff2bd6',1);P.tri(wx+8,26,wx+22,26,wx+15,31,'#ff2bd6');P.set(wx+15,12,'#ffd400');P.rect(wx+13,14,5,1,'#ffd400');P.set(wx+15,10,'#ffffff');
 P.ell(wx+86,20,5,5,'#9be7ff');P.box(wx+80,24,12,3,'#8a5a2b',1);
 for(let x=wx;x<wx+104;x+=8){P.rect(x,30,8,4,(x/8)%2?'#7a2cff':'#ff2bd6');P.ell(x+4,34,4,2,(x/8)%2?'#7a2cff':'#ff2bd6',{flat:1,clip:(a,b)=>b>=34})}
 // --- lantern posts by the gate ---
 for(const lx of[88,152]){P.box(lx*HD-4,0,8,10,'#3a3e4a',1);P.rect(lx*HD-3,2,6,5,'#ffd400')}
 // --- office cat corner: rug + desk with a CRT monitor ---
 const rx=(TILE+6)*HD,ry=(5*TILE+4)*HD;P.box(rx,ry,72,44,'#3b1537',3);for(let i=4;i<68;i+=8)P.rect(rx+i,ry+4,4,36,'#5a1f6a');P.rect(rx+3,ry+3,66,1,'#ffd400');P.rect(rx+3,ry+40,66,1,'#ffd400');
 for(let i=0;i<9;i++)P.rect(rx+4+i*8,ry+44,2,3,'#ffd400');
 const dx0=40,dy0=252;P.box(dx0,dy0,84,30,'#6a4a2a',2);P.rect(dx0+2,dy0+2,80,2,'#8a6a40');P.box(dx0+8,dy0-14,30,24,'#5c6570',3);P.rect(dx0+12,dy0-10,22,16,'#0b0a0f');
 P.box(dx0+50,dy0+6,8,9,'#ff2045',2);P.rect(dx0+52,dy0+4,4,2,'#ffffff');P.box(dx0+62,dy0+8,16,10,'#f4f1e8',1);P.rect(dx0+64,dy0+11,10,1,'#9aa4b8');P.rect(dx0+64,dy0+14,8,1,'#9aa4b8');
 r.tvs.push({x:(dx0+12)/HD,y:(dy0-10)/HD,w:11,h:8});
 P.outline(INK);
 g.save();g.setTransform(1,0,0,1,0,0);g.drawImage(P.canvas(),0,0);g.restore();
 text5o(g,'DESCEND',RPW/2-text5w('DESCEND')/2,18.5,'#ffd400');
 for(const n of NPCS){const x=n.tx*TILE+8,y=n.ty*TILE-12;const w=text5w(n.sign)+6;
  g.fillStyle='#6b4a20';g.fillRect(x-w/2+2,y-4,.5,3);g.fillRect(x+w/2-2.5,y-4,.5,3);g.fillStyle=INK;g.fillRect(x-w/2-.5,y-2.5,w+1,10);g.fillStyle='#3a2414';g.fillRect(x-w/2,y-2,w,9);g.fillStyle='#5a3a20';g.fillRect(x-w/2,y-2,w,1);
  text5s(g,n.sign,x-text5w(n.sign)/2,y,'#f6d36b')}
 g.globalAlpha=.6;text5s(g,'REMEMBER, BE KIND.',RPW/2-text5w('REMEMBER, BE KIND.')/2,RPH-26,'#0b9191');g.globalAlpha=1;
 r.lights.push({x:56,y:22,r:30,col:'#ff8a00'});return r}
function enterHub(){GS.run=null;GS.slide=null;const P={x:RPW/2,y:RPH-34,vx:0,vy:0,r:5,face:1,walk:0,hero:SAVE.last||'toasty'};
 GS.hub={room:makeHubRoom(),P,parts:[],texts:[],cool:{}};GS.roomBg=GS.hub.room.bg;GS.mode='hub';setMode('hub');playSong('hub');
 if(GS.lastRun){const L=GS.lastRun;GS.lastRun=null;banner('THE CRYPT',L.bank?'+'+L.bank+' GOLD BANKED':'SPEND GOLD ON PERMANENT UPGRADES','#f6d36b',130)}
 else banner('THE CRYPT','TALK TO THE LOCALS. TAKE THE STAIRS TO DESCEND.','#f6d36b',130)}
function updateHub(){const H=GS.hub,P=H.P;const[mx,my]=readMove();P.vx=lerp(P.vx,mx*1.4,.28);P.vy=lerp(P.vy,my*1.4,.28);moveBody(P,P.vx,P.vy,true);if(mx)P.face=mx>0?1:-1;if(mx||my)P.walk+=.3;
 for(const n of NPCS){const x=n.tx*TILE+8,y=n.ty*TILE+8,d=Math.hypot(P.x-x,P.y-y);if(d>28)H.cool[n.id]=0;
  if(d<26&&!H.cool[n.id]){if(pressed('e')||KEYS.has('e')||pressed(' ')||pressed('Enter')||TOUCH.interact||d<15){H.cool[n.id]=1;TOUCH.interact=0;openPanel(n.id);return}}}
 if(P.y<TILE-2){P.y=TILE+6;P.vy=0;openSelect();return}updateParts()}
// ---- mode + overlays ----
const OVS=['title','select','panel','pause','over','settings','perk'];
function setMode(m){GS.mode=m;for(const id of OVS)$(id).classList.toggle('show',id==m);document.body.classList.toggle('playing',m=='play'||m=='hub');document.body.classList.toggle('inhub',m=='hub');GS.paused=m=='pause';
 if(m=='play'||m=='hub'){TOUCH.reset()}}
let PREV_MODE='hub';
let PANEL_T=0;function openPanel(id){PREV_MODE=GS.mode;setMode('panel');PANEL_T=performance.now();renderPanel(id)}
function iconCanvas(sprName,scale=3){const s=SPR[sprName];const c=mkc(s.w*scale,s.h*scale),g=c.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(s.c,0,0,s.w*scale,s.h*scale);return c}
function renderPanel(id){const n=NPCS.find(n=>n.id==id);$('pTitle').textContent=n.name;$('pSay').textContent=n.say;$('gold').textContent=SAVE.gold;const L=$('pList');L.innerHTML='';
 const row=(icon,title,desc,price,state,onbuy)=>{const b=document.createElement('button');b.className='row'+(state=='own'?' own':'');if(state=='poor'||state=='own')b.disabled=state=='poor';
  b.appendChild(iconCanvas(icon,3));const t=document.createElement('div');t.className='t';t.innerHTML=title+'<em>'+desc+'</em>';b.appendChild(t);const p=document.createElement('div');p.className='pr';p.textContent=price;b.appendChild(p);
  if(state=='buy')b.onclick=()=>{if(performance.now()-PANEL_T<600)return;onbuy();SFX.buy();save();renderPanel(id)};else if(state=='poor')b.onclick=()=>SFX.nope();L.appendChild(b);return b};
 if(id=='smith')for(const k in UPGRADES){const u=UPGRADES[k],lv=SAVE.up[k],mx=u.cost.length;if(lv>=mx){row('i_'+u.icon,u.name+' '+lv+'/'+mx,u.d,'MAXED','own');continue}
  const c=u.cost[lv];row('i_'+u.icon,u.name+' '+lv+'/'+mx,u.d,c+' G',SAVE.gold>=c?'buy':'poor',()=>{SAVE.gold-=c;SAVE.up[k]++})}
 if(id=='wizard'){for(const k of RELIC_SHOP){if(k=='hero_pyrite'){const own=SAVE.heroes.includes('pyrite');row('pyrite','UNLOCK: PYRITE SKULL',HEROES.pyrite.desc,own?'OWNED':'75 G',own?'own':SAVE.gold>=75?'buy':'poor',()=>{SAVE.gold-=75;SAVE.heroes.push('pyrite')});continue}
   const it=ITEMS[k],own=SAVE.relics.includes(k);row('i_'+k,'RELIC: '+it.name,it.d,own?'IN POOL':it.relic+' G',own?'own':SAVE.gold>=it.relic?'buy':'poor',()=>{SAVE.gold-=it.relic;SAVE.relics.push(k)})}
  for(const k of Object.keys(ITEMS).filter(k=>ITEMS[k].by)){const sd=SAVE.relics.includes(k),bn=BOSSES[ITEMS[k].by].name;row('i_'+k,'RELIC: '+ITEMS[k].name,sd?ITEMS[k].d:(ITEMS[k].by=='insider'?'DEFEAT ??? TO UNLOCK':'DEFEAT '+bn+' TO UNLOCK'),sd?'IN POOL':'BOSS',sd?'own':'poor',()=>{})}}
 if(id=='cat'){const S=SAVE.stats;const b=row('npc_cat','PET THE CAT','PURR. (DOES NOTHING. MEANS EVERYTHING.)','♥','buy',()=>{});b.onclick=()=>{SFX.meow();b.querySelector('em').textContent=FX.pick(['PURRRR.','THE CAT ALLOWS IT.','MY CAT.','*KNOCKS YOUR SKULL OFF THE DESK*'])};
  const box=document.createElement('div');box.className='stats';box.style.fontSize='9px';box.style.margin='8px auto';box.innerHTML=[['RUNS',S.runs],['DEATHS',S.deaths],['CRYPT CLEARS',S.clears],['DEEPEST FLOOR',S.best],['KILLS',S.kills],['BOSSES BEATEN',S.boss],['GOLD BANKED',S.goldEarned],['RELICS',SAVE.relics.length+' / '+(RELIC_SHOP.length-1+Object.keys(ITEMS).filter(k=>ITEMS[k].by).length)],['DODGE ROLLS',SAVE.stats.rolls],['GLITCHES PICKED',SAVE.stats.perks]].map(([a,b])=>`<span>${a}</span><span>${b}</span>`).join('');L.appendChild(box);
  const tip=document.createElement('p');tip.textContent='TIP: '+FX.pick(['SHOOT CRACKED-LOOKING WALLS. EVERYONE HAS SECRETS.','SIDESTEP FAT COTY\'S RAM. HE BONKS THE WALL AND TAKES DOUBLE DAMAGE.','DODGE ROLL THROUGH BULLETS. YOU CANT GET HIT MID-ROLL.','A BLANK DELETES EVERY BULLET ON SCREEN. SAVE ONE FOR BOSSES.','ROLL INTO A TABLE TO FLIP IT INTO COVER.','SHOOT THE SODA KEGS. STAND BACK.','DYING BANKS 75% OF YOUR GOLD. CLEARING THE CRYPT BANKS ALL OF IT.','SHOP PRICES DROP 25% FOR THE PYRITE SKULL.','THAT COIN IS LOOKING AT YOU. DON\'T CLICK THAT LINK.']);L.appendChild(tip)}}
$('bClose').onclick=()=>{if(performance.now()-PANEL_T<300)return;setMode(PREV_MODE);if(GS.hub){const P=GS.hub.P;P.y=Math.min(P.y+10,RPH-24)}};
// ---- character select ----
let SEL=SAVE.last||'toasty';
function openSelect(){setMode('select');const C=$('cards');C.innerHTML='';if(!SAVE.heroes.includes(SEL))SEL='toasty';
 for(const id of HERO_ORDER){const H=HEROES[id],own=SAVE.heroes.includes(id);const b=document.createElement('button');b.className='card'+(id==SEL?' sel':'')+(own?'':' lock');b.dataset.hero=id;
  const cvs=iconCanvas(H.spr,6);cvs.dataset.hero=id;b.appendChild(cvs);b.insertAdjacentHTML('beforeend',`<b>${H.name}</b><i>${H.tag}</i><small>${own?H.desc:'LOCKED: UNLOCK AT THE WIZARD (75 GOLD)'}</small>
  <div class="stats"><span>HEARTS</span><span>${'♥'.repeat((H.hp+SAVE.up.hp*2)/2)}</span><span>DAMAGE</span><span>${(H.dmg+SAVE.up.dmg*.5).toFixed(1)}</span><span>FIRE RATE</span><span>${(60/H.rate).toFixed(1)}/S</span><span>SPEED</span><span>${H.spd.toFixed(2)}</span><span>STARTS WITH</span><span>${ITEMS[H.start].name}</span></div>`);
  b.onclick=()=>{if(!own){SFX.nope();return}SEL=id;SFX.coin();for(const c of C.children)c.classList.toggle('sel',c.dataset.hero==id)};
  b.ondblclick=()=>{if(own){SEL=id;go()}};C.appendChild(b)}
 const go=()=>{startRun(SEL,QS.get('seed')?+QS.get('seed'):0)};$('bGo').onclick=go;animCards()}
let CARD_T=0;function animCards(){clearInterval(CARD_T);let f=0;CARD_T=setInterval(()=>{if(GS.mode!='select'){clearInterval(CARD_T);return}f++;
 for(const c of document.querySelectorAll('#cards canvas')){const id=c.dataset.hero,sel=id==SEL;const n=sel?'h_'+id+'_d_w'+(f%4):'h_'+id+'_d_i'+((f>>2)%2);const s=SPR[n];if(!s)continue;const g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);g.imageSmoothingEnabled=false;g.drawImage(s.c,0,0,c.width,c.height)}},140)}
$('bBackSel').onclick=()=>{if(GS.hub)setMode('hub');else setMode('title')};
$('bDescend').onclick=()=>openSelect();$('bHub').onclick=()=>enterHub();
$('bToHub').onclick=()=>enterHub();
// ---- pause + settings ----
function pause(){if(GS.mode!='play'&&GS.mode!='hub')return;PREV_MODE=GS.mode;setMode('pause');buildSettings($('setBox'));const run=GS.run;
 $('pItems').innerHTML=run?('ITEMS: '+(run.P.order.map(k=>ITEMS[k].name).join(' · ')||'NONE')+(run.syn.size?'<br><span style="color:#ff2bd6">SYNERGIES: '+[...run.syn].map(s=>SYNERGIES.find(x=>x.id==s).name).join(' · ')+'</span>':'')):'THE CRYPT';
 $('bQuit').style.display=run?'':'none';$('bQuit').textContent='ABANDON RUN (BANK 75%)'}
$('bResume').onclick=()=>setMode(PREV_MODE);$('bQuit').onclick=()=>{const run=GS.run;if(!run)return;run.over=true;SAVE.stats.deaths++;endRun(false,Math.floor(run.P.gold*.75))};
$('bSetT').onclick=()=>{setMode('settings');buildSettings($('setBox2'))};$('bSetClose').onclick=()=>setMode('title');
function buildSettings(box){box.innerHTML='';const S=SAVE.set;
 const rng=(k,label)=>{const d=document.createElement('label');d.className='set';d.innerHTML=`<span>${label}</span>`;const i=document.createElement('input');i.type='range';i.min=0;i.max=100;i.value=S[k];i.oninput=()=>{S[k]=+i.value;auVol();save()};d.appendChild(i);box.appendChild(d)};
 const tog=(k,label,after)=>{const d=document.createElement('div');d.className='set';d.innerHTML=`<span>${label}</span>`;const b=document.createElement('button');const upd=()=>b.textContent=S[k]?'ON':'OFF';upd();b.onclick=()=>{S[k]=S[k]?0:1;upd();save();after&&after()};d.appendChild(b);box.appendChild(d)};
 rng('music','MUSIC');rng('sfx','SFX');tog('fx','ACID-VIBE GLITCH FX');tog('scan','SCANLINES',applySettings);tog('shake','SCREEN SHAKE');tog('autofire','AUTO-FIRE NEAR ENEMIES');tog('assist','AIM ASSIST');tog('light','LIGHTING + GLOW');tog('nums','DAMAGE NUMBERS');tog('crt','CRT MODE',applySettings);tog('lefty','LEFT-HANDED TOUCH (SWAP STICKS)',()=>layoutSticks());tog('broswap','BRO SWAP: RESPAWN AS THE SKULL YOU RESCUED')}
function applySettings(){document.body.classList.toggle('noscan',!SAVE.set.scan);document.body.classList.toggle('crt',!!SAVE.set.crt)}
applySettings();
$('quip').textContent=FX.pick(QUIPS);
$('tHint').innerHTML=IS_TOUCH?'LEFT STICK MOVE · RIGHT STICK AIM + FIRE · ROLL + BLANK + SPECIAL BUTTONS · LEFT-HANDED MODE IN SETTINGS':'WASD MOVE · ARROWS / MOUSE SHOOT · SPACE / SHIFT / RIGHT-CLICK ROLL · R / C / MIDDLE-CLICK SPECIAL · Q BLANK · E FLIP TABLE · M MAP · ESC PAUSE';

// ---- v0.3 THE CRYPT (hub): buildings stand IN the town square (roofs rise into the wall band, shadows on the floor),
// hanging signs, lit doors/windows, string lights, chimney smoke, a wandering nugget. New: tailor (gold-only cosmetics),
// curator (bestiary + trophies), challenge board. Free to play: no real money, no wallet, nothing pay-to-win.
NPCS.length=0;NPCS.push(
 {id:'smith',name:'BRICK THE TOASTMASTER',spr:'npc_smith',tx:2.5,ty:3,sign:'FORGE',say:'GOLD IN, SKULL OUT. EVERYTHING HERE IS PERMANENT.'},
 {id:'tailor',name:'LINT LOUISE, THE TAILOR',spr:'npc_tailor',tx:4.6,ty:3,sign:'TAILOR',say:'GOLD ONLY, HONEY. LOOKS DONT WIN FIGHTS. THEY JUST WIN HEARTS.'},
 {id:'curator',name:'THE CURATOR',spr:'npc_curator',tx:9.5,ty:3,sign:'TROPHIES',say:'EVERY MONSTER YOU BONK GOES IN THE BOOK. EVERY BOSS GETS A TROPHY.'},
 {id:'wizard',name:'THE STONE PLACE WIZARD',spr:'npc_wizard',tx:12,ty:3,sign:'RELICS',say:'WE MET AT A STONE PLACE, REMEMBER? UNLOCK A RELIC AND THE CRYPT MAY OFFER IT TO YOU.'},
 {id:'cat',name:'THE OFFICE CAT',spr:'npc_cat',tx:2,ty:6,sign:'STATS',say:'THIS FREAKING CAT, I SWEAR.'},
 {id:'board',name:'THE CHALLENGE BOARD',spr:'npc_board',tx:12,ty:6,sign:'CHALLENGES',say:'PIN A CHALLENGE TO YOUR NEXT RUN. MORE PAIN, MORE GOLD. (NO REAL MONEY. EVER.)'});
function npcArt3(){
 for(let f=0;f<3;f++){const P=new PBX(36,40);// LINT LOUISE: skeleton tailor, pincushion hat, measuring tape, scissors snip
  P.box(9,20,18,17,'#f8387f',4);P.rect(11,24,14,1,'#ffd400');for(let x=11;x<25;x+=3)P.set(x,24,'#1e2a55');P.ell(18,13,8,7.5,'#f4f1e8');P.rect(14,12,3,3,INK);P.rect(20,12,3,3,INK);P.set(15,13,'#ff8ac0');P.set(21,13,'#ff8ac0');
  for(let x=14;x<23;x+=2)P.rect(x,17,1,2,INK);P.ell(18,5,7,4,'#ff2045');for(const[x,y]of[[14,2],[18,1],[22,3]]){P.line(x,y+3,x,y-1,'#c9ccd6');P.set(x,y-2,'#ffd400')}
  const sn=f==1?2:0;P.line(28,22,32,18-sn,'#c9ccd6');P.line(28,22,33,22+sn,'#c9ccd6');P.ell(27,23,2,2,'#f4f1e8');P.ell(9,24,2.4,3,'#f4f1e8');P.rect(10,36,5,2,'#5a1f6a');P.rect(21,36,5,2,'#5a1f6a');P.outline(INK);P.reg('npc_tailor_'+f)}
 for(let f=0;f<3;f++){const P=new PBX(36,40);// THE CURATOR: monocle skull in a green blazer, holding a golden trophy
  P.box(9,20,18,17,'#1f6a45',3);P.rect(16,20,4,10,'#f4f1e8');P.tri(16,20,20,20,18,26,'#ff2045');P.ell(18,12,8.5,8,'#ece4d0');P.rect(13,11,3,3,INK);P.ell(22,12,3,3,'#9be7ff');P.rect(21,11,2,2,INK);P.line(25,13,26,20,'#ffd400');
  for(let x=14;x<23;x+=2)P.rect(x,17,1,2,INK);P.box(12,2,12,4,'#1e2a55',1);P.rect(10,5,16,2,'#1e2a55');
  const ty=f==1?-1:0;P.box(26,18+ty,8,6,'#ffd400',2);P.rect(29,24+ty,2,4,'#ffd400');P.rect(27,28+ty,6,2,'#c8862a');P.set(27,19+ty,'#ffffff');P.rect(11,36,5,2,'#24202e');P.rect(20,36,5,2,'#24202e');P.outline(INK);P.reg('npc_curator_'+f)}
 for(let f=0;f<3;f++){const P=new PBX(36,40);// CHALLENGE BOARD: cork board on legs, pinned notes (one flaps)
  P.box(6,22,4,16,'#6b4a20',1);P.box(26,22,4,16,'#6b4a20',1);P.box(2,4,32,24,'#8a5a2b',2);P.rect(4,6,28,20,'#c8925a');
  P.rect(6,8,9,7,'#f4f1e8');P.rect(18,7,10,8,'#ffd400');P.rect(7,17,10,7-(f==1?2:0),'#ff8ac0');P.rect(20,17,9,7,'#9be7ff');for(const[x,y]of[[10,8],[23,7],[12,17],[24,17]])P.set(x,y,'#ff2045');
  P.rect(7,10,6,1,'#5a5a6a');P.rect(19,10,7,1,'#5a3a10');P.rect(21,20,5,1,'#1e2a55');P.outline(INK);P.reg('npc_board_'+f)}
 for(const n of['tailor','curator','board'])SPR['npc_'+n]=SPR['npc_'+n+'_0']}
npcArt3();
// building painter (native px): walls, a roof that rises into the back wall band, a door with light spill, windows, floor shadow
function hubBuilding(P,x0,x1,o){const yT=o.top||8,yW=o.wallY||40,yB=96,W=x1-x0,cx=(x0+x1)/2;
 for(let y=yB;y<yB+10;y++)for(let x=x0-3;x<x1+3;x++){const v=P.get(x,y);if(!v)continue;const k=.5+.05*(y-yB);const r=v&255,g=v>>8&255,b=v>>16&255;P.d[y*P.w+x]=((255<<24)|((b*k)<<16)|((g*k)<<8)|(r*k))>>>0}
 P.box(x0,yW,W,yB-yW,o.wall,2);if(o.brick)for(let y=yW+4;y<yB-2;y+=6)for(let x=x0+((y/6)%2)*5;x<x1-2;x+=10){P.rect(x,y,9,1,mix(o.wall,'#000',.3));P.rect(x,y+1,1,4,mix(o.wall,'#000',.2));if(((x+y)&7)==0)P.set(x+2,y+2,mix(o.wall,'#000',.4))}
 else for(let y=yW+6;y<yB-4;y+=5)P.rect(x0+2,y,W-4,1,mix(o.wall,'#000',.12));
 P.rect(x0,yB-3,W,3,mix(o.wall,'#000',.45));P.rect(x0,yW,W,2,mix(o.wall,'#fff',.2));P.rect(x0,yW+2,W,1,mix(o.wall,'#000',.2));
 if(o.roof=='gable'){for(let y=yT;y<yW;y++){const k=(y-yT)/(yW-yT),hw=W/2*(.25+.85*k)+3;P.rect(cx-hw,y,hw*2,1,((y-yT)%5==0)?mix(o.roofC,'#000',.35):o.roofC)}P.rect(x0-4,yW-3,W+8,3,mix(o.roofC,'#000',.5))}
 else if(o.roof=='cone'){for(let y=yT;y<yW;y++){const k=(y-yT)/(yW-yT),hw=W/2*k+4;P.rect(cx-hw,y,hw*2,1,((y-yT)%4==0)?mix(o.roofC,'#000',.35):o.roofC)}P.rect(x0-4,yW-3,W+8,3,mix(o.roofC,'#000',.5));P.set(cx,yT-1,'#ffd400');P.set(cx,yT-2,'#ffd400')}
 else if(o.roof=='temple'){P.tri(x0-4,yW,x1+4,yW,cx,yT,o.roofC);P.tri(x0+6,yW-2,x1-6,yW-2,cx,yT+6,mix(o.roofC,'#000',.25));P.rect(x0-4,yW-3,W+8,3,mix(o.roofC,'#fff',.2))}
 const dw=o.doorW||20,dy=yB-26;P.box(cx-dw/2-2,dy-2,dw+4,28,mix(o.wall,'#000',.35),3);for(let j=0;j<24;j++)P.rect(cx-dw/2,dy+j,dw,1,mix('#000000',o.glow,j/30));P.rect(cx-dw/2,dy,dw,2,mix(o.glow,'#000',.6));
 P.rect(cx-dw/2-1,dy-1,1,26,mix(o.wall,'#fff',.08));P.rect(cx+dw/2,dy+8,1,2,mix(o.glow,'#fff',.4));
 for(const wx of o.win||[]){P.box(wx-7,yW+10,14,12,mix(o.wall,'#000',.4),1);P.rect(wx-5,yW+12,10,8,o.glow);P.rect(wx-5,yW+15,10,1,mix(o.wall,'#000',.4));P.rect(wx,yW+12,1,8,mix(o.wall,'#000',.4));P.rect(wx-4,yW+13,3,2,mix(o.glow,'#fff',.55));P.rect(wx-5,yW+12,10,1,mix(o.glow,'#fff',.2));P.rect(wx-7,yW+22,14,1,mix(o.wall,'#000',.5))}}
function makeHubRoom(){const grid=new Uint8Array(91);for(const[x,y]of[[0,6],[12,6],[5,0],[7,0]])grid[y*13+x]=x==5||x==7?2:1;grid[3*13+6]=3;
 for(const[a,b]of[[0,2],[3,4],[8,9],[10,12]])for(let x=a;x<=b;x++)for(let y=0;y<2;y++)grid[y*13+x]=9; // building footprints (solid, painted below)
 const r={kind:'hub',grid,doors:{},secretDoors:{},hubGate:true,cleared:true,seed:777,gx:0,gy:0};r.bg=bakeRoom(r,'hub');
 r.candles=r.candles.filter(c=>c.big||(c.x>98&&c.x<142));r.lights=r.lights.filter(l=>l.y>20||(l.x>98&&l.x<142));
 const HS=ART,g=r.bg.getContext('2d'),P=new PB(RPW*HS,RPH*HS);g.save();g.setTransform(1,0,0,1,0,0);
 {const tmp=mkc(P.w,P.h),tg=tmp.getContext('2d');tg.imageSmoothingEnabled=false;tg.drawImage(r.bg,0,0,P.w,P.h);P.d.set(new Uint32Array(tg.getImageData(0,0,P.w,P.h).data.buffer))}
 // --- the stairs down (gate) ---
 const gx=RPW*HS/2;P.box(gx-30,0,60,34,'#2a3a38',3);P.rect(gx-26,0,52,32,'#000000');for(let i=0;i<6;i++)P.rect(gx-24+i*2,2+i*5,48-i*4,3,mix('#4a3816','#000000',i/6));
 P.rect(gx-28,0,2,33,'#ffd400');P.rect(gx+26,0,2,33,'#ffd400');P.rect(gx-30,0,60,3,'#ffd400');P.rect(gx-30,2,60,1,'#8a6a10');
 for(const lx of[100,140]){P.box(lx*HS-4,22,8,44,'#3a3e4a',1);P.box(lx*HS-6,12,12,12,'#3a3e4a',2);P.rect(lx*HS-4,14,8,8,'#ffd400')}
 // --- BRICK'S FORGE ---
 hubBuilding(P,32,128,{wall:'#7a3420',brick:1,roof:'gable',roofC:'#3a2228',top:6,wallY:38,glow:'#ff8a00',win:[48,112],doorW:22});P.box(104,0,14,22,'#4a2418',1);P.rect(102,0,18,3,'#2a1410');
 P.box(44,74,20,8,'#3a3e4a',2);P.rect(48,82,6,6,'#3a3e4a');P.rect(42,72,24,2,'#5c6570'); // anvil out front
 // --- LINT LOUISE'S TAILOR ---
 hubBuilding(P,132,192,{wall:'#5a2a5a',roof:'gable',roofC:'#0b6a6a',top:14,wallY:40,glow:'#ff8ac0',win:[146],doorW:16});
 for(let x=134;x<170;x+=6){P.rect(x,46,6,6,(x/6)%2?'#ff8ac0':'#f4f1e8');P.ell(x+3,52,3,2,(x/6)%2?'#ff8ac0':'#f4f1e8',{flat:1,clip:(a,b)=>b>=52})}
 P.ell(146,55,2,2,'#f4f1e8');P.rect(145,57,3,6,'#f8387f'); // dress form in the window
 // --- THE CURATOR'S HALL (trophies) ---
 hubBuilding(P,288,348,{wall:'#6a7078',roof:'temple',roofC:'#8a90a0',top:6,wallY:42,glow:'#ffd400',win:[],doorW:18});for(const x of[294,340])P.box(x,44,6,50,'#c9ccd6',1);
 P.box(312,0,12,8,'#ffd400',2);P.rect(316,8,4,4,'#c8862a'); // trophy on the roof
 // --- THE WIZARD'S TOWER ---
 hubBuilding(P,352,448,{wall:'#3b1a70',brick:1,roof:'cone',roofC:'#5a2aa8',top:0,wallY:34,glow:'#00f0ff',win:[372,428],doorW:20});P.ell(400,48,8,8,'#1a0830',{flat:1});P.ell(400,48,6,6,'#00a8c0');P.rect(399,42,2,12,'#e8ffff');P.rect(394,47,12,2,'#e8ffff');
 // --- office cat corner: rug + desk with a CRT monitor ---
 const rx=(TILE+6)*HS,ry=(5*TILE+4)*HS;P.box(rx,ry,72,44,'#3b1537',3);for(let i=4;i<68;i+=8)P.rect(rx+i,ry+4,4,36,'#5a1f6a');P.rect(rx+3,ry+3,66,1,'#ffd400');P.rect(rx+3,ry+40,66,1,'#ffd400');
 const dx0=40,dy0=252;P.box(dx0,dy0,84,30,'#6a4a2a',2);P.rect(dx0+2,dy0+2,80,2,'#8a6a40');P.box(dx0+8,dy0-14,30,24,'#5c6570',3);P.rect(dx0+12,dy0-10,22,16,'#0b0a0f');
 P.box(dx0+50,dy0+6,8,9,'#ff2045',2);P.rect(dx0+52,dy0+4,4,2,'#ffffff');P.box(dx0+62,dy0+8,16,10,'#f4f1e8',1);
 r.tvs.push({x:(dx0+12)/HS,y:(dy0-10)/HS,w:11,h:8});
 {let overlay=P.canvas();if(HD>HS)overlay=scaleCanvas(overlay,HS,HD);g.drawImage(overlay,0,0)}g.restore();
 text5o(g,'DESCEND',RPW/2-text5w('DESCEND')/2,18.5,'#ffd400');
 // hanging signs on each building (pixel font), on a bracket
 NPCS.forEach((n,i)=>{const x=n.tx*TILE+8,y=n.ty>4?n.ty*TILE-14:(i%2?35:24);const w=text5w(n.sign)+6;g.fillStyle='#2a2d36';if(n.ty<=4&&i%2)g.fillRect(x-w/2+2,y-13,.5,10),g.fillRect(x+w/2-2.5,y-13,.5,10);
  g.fillStyle='#2a2d36';g.fillRect(x-w/2+2,y-4,.5,3);g.fillRect(x+w/2-2.5,y-4,.5,3);g.fillStyle=INK;g.fillRect(x-w/2-.5,y-2.5,w+1,10);g.fillStyle='#3a2414';g.fillRect(x-w/2,y-2,w,9);g.fillStyle='#5a3a20';g.fillRect(x-w/2,y-2,w,1);
  text5s(g,n.sign,x-text5w(n.sign)/2,y,'#f6d36b')});
 g.globalAlpha=.6;text5s(g,'REMEMBER, BE KIND.',RPW/2-text5w('REMEMBER, BE KIND.')/2,RPH-26,'#0b9191');g.globalAlpha=1;
 r.lights.push({x:40,y:36,r:30,col:'#ff8a00'},{x:56,y:40,r:30,col:'#ff8a00'},{x:72,y:34,r:24,col:'#ff8ac0'},{x:160,y:38,r:26,col:'#ffd400'},{x:200,y:40,r:30,col:'#00f0ff'});return r}
// ambient: forge sparks out the door, chimney smoke, tower orb motes, string lights + a wandering nugget (drawn in drawHub)
function hubAmbient(){const H=GS.hub;if(!H.amb){H.amb=[];for(let i=0;i<22;i++)H.amb.push({x:TILE+FX()*(RPW-2*TILE),y:TILE+FX()*(RPH-2*TILE),ph:FX()*TAU,col:FX()<.6?'#f6d36b':'#0b9191'});H.nug={x:150,dir:1,t:0}}
 for(const m of H.amb){m.ph+=.02;m.x+=Math.cos(m.ph)*.15;m.y+=Math.sin(m.ph*1.3)*.1-.02;if(m.y<TILE)m.y=RPH-TILE}
 if(GS.t%7==0)H.parts.push({x:40+(FX()-.5)*8,y:40,vx:(FX()-.5)*.3,vy:-.2-FX()*.2,life:36,col:FX()<.5?'#ff8a00':'#ffd400',s:1});
 if(GS.t%12==0)H.parts.push({x:55+(FX()-.5)*2,y:1,vx:.06+FX()*.1,vy:-.12,life:60,col:'#6a6a7a',s:2,smoke:1});
 if(GS.t%30==0)H.parts.push({x:200+(FX()-.5)*14,y:22,vx:0,vy:-.2,life:30,col:FX()<.5?'#00f0ff':'#ff2bd6',s:1});
 const N=H.nug;N.t++;N.x+=N.dir*.35;if(N.x>176||N.x<104)N.dir*=-1;if(GS.t%240==0&&FX()<.5)N.dir*=-1}
function drawHub(){const H=GS.hub,P=H.P;const ox=ROOMX,oy=ROOMY;bx.drawImage(H.room.bg,ox,oy,RPW,RPH);bx.save();bx.translate(ox,oy);if(typeof drawWallArt==='function')drawWallArt(H.room);
 const lights=[...roomLights(H.room)];
 for(const lx of[100,140]){lights.push({x:lx,y:9,r:40*flick(lx),a:.9,col:'#ffd400',ga:.22});spr('flame_'+((GS.t>>2)%3),lx,6)}
 lights.push({x:56,y:6,r:30*flick(3),a:.8,col:'#ff8a00',ga:.2},{x:40,y:RPH-12,r:26,a:.8,col:'#9fe8ff',ga:.15});
 // string lights between the buildings
 for(const seg of[[[16,20],[64,22]],[[66,22],[96,21]],[[144,21],[176,22]],[[176,18],[224,20]]]){const[a,b]=seg;for(let i=0;i<=8;i++){const t=i/8,x=lerp(a[0],b[0],t),y=lerp(a[1],b[1],t)+Math.sin(t*Math.PI)*4;
  bx.fillStyle='#2a2d36';bx.fillRect(x,y-.5,6,.5);const on=((GS.t>>4)+i)%3!=0;const c=['#ffd400','#ff2bd6','#00f0ff'][i%3];bx.fillStyle=on?c:mix(c,'#000',.6);bx.fillRect(hd(x),hd(y),1,1);if(on&&i%2==0)lights.push({x,y,r:8,a:.4,col:c,ga:.12})}}
 const N=H.nug;if(N){shadow(N.x,124,3);spr('e_nugget_'+((GS.t>>3)%2),N.x,120,N.dir<0)}
 const actors=NPCS.map(n=>({n,y:n.ty*TILE+8})).concat([{p:1,y:P.y}]).sort((a,b)=>a.y-b.y);
 for(const a of actors){if(a.p){shadow(P.x,P.y+7,5.5);const h=heroPose(P);spr(h.name,P.x,P.y-3,h.flip);continue}
  const n=a.n,x=n.tx*TILE+8,y=n.ty*TILE+8;shadow(x,y+9,6.5);const t=GS.t+x*3;
  const fr=n.id=='smith'?[0,0,1,2,0,0,0,0][(t>>3)%8]:n.id=='wizard'?[0,1,2,1][(t>>4)%4]:n.id=='board'?((t>>5)%4==0?1:0):(t%180<8?2:[0,1,0,0][(t>>4)%4]);
  spr('npc_'+n.id+'_'+fr,x,y-2,n.id!='board'&&P.x<x);if(n.id=='smith'&&fr==2&&(t>>3)%8==3&&t%8==0)for(let i=0;i<4;i++)H.parts.push({x:x+7,y:y-4,vx:(FX()-.5)*1.2,vy:-FX()*1,life:14,col:'#ffd400',s:1});
  const d=Math.hypot(P.x-x,P.y-y);if(d<30){const s=IS_TOUCH?'WALK IN':'E: TALK';text5o(bx,s,x-text5w(s)/2,y+12,'#fff')}}
 for(const p of H.parts){bx.globalAlpha=p.smoke?Math.min(.5,p.life/60):Math.min(1,p.life/12);bx.fillStyle=p.col;if(p.smoke){bx.beginPath();bx.arc(p.x,p.y,Math.max(.5,1+(60-p.life)*.05),0,TAU);bx.fill()}else bx.fillRect(hd(p.x),hd(p.y),p.s*.5,p.s*.5)}bx.globalAlpha=1;
 lightLayer(THEMES.hub.dark,lights);drawRoomEmissive(H.room);
 bx.globalCompositeOperation='lighter';for(const m of H.amb||[]){const a=.4+.4*Math.sin(m.ph*3);bx.globalAlpha=a*.5;bx.drawImage(glow(m.col),m.x-3,m.y-3,6,6);bx.globalAlpha=a;bx.fillStyle=m.col;bx.fillRect(hd(m.x),hd(m.y),.5,.5)}bx.globalAlpha=1;bx.globalCompositeOperation='source-over';
 bx.restore();
 hudBar('#0b9191');const L=hudLayout();spr('coin_'+[0,1,2,3][(GS.t>>3)%4],L.hearts.x+4,8);text5s(bx,SAVE.gold+' GOLD BANKED',L.hearts.x+11,6,'#ffd400');
 text5s(bx,'THE CRYPT',L.hearts.x,18,'#0b9191');
 const ups=Object.keys(UPGRADES).map(k=>SAVE.up[k]).reduce((a,b)=>a+b,0);const s2='UPGRADES '+ups+'  RELICS '+SAVE.relics.length;text5s(bx,s2,Math.min(LW-text5w(s2)-(IS_TOUCH?30:4),LW-text5w(s2)-4),18,'#888')}
// ---- new panels ----
const _renderPanel=renderPanel;
renderPanel=function(id){if(!['tailor','curator','board'].includes(id))return _renderPanel(id);const n=NPCS.find(n=>n.id==id);$('pTitle').textContent=n.name;$('pSay').textContent=n.say;$('gold').textContent=SAVE.gold;const L=$('pList');L.innerHTML='';
 const row=(icon,title,desc,price,state,on)=>{const b=document.createElement('button');b.className='row'+(state=='own'?' own':'');if(state=='poor'||state=='info')b.disabled=true;b.appendChild(iconCanvas(icon,3));
  const t=document.createElement('div');t.className='t';t.innerHTML=title+'<em>'+desc+'</em>';b.appendChild(t);const p=document.createElement('div');p.className='pr';p.textContent=price;b.appendChild(p);
  if(state=='buy'||state=='own')b.onclick=()=>{if(performance.now()-PANEL_T<600)return;on&&on();save();renderPanel(id)};L.appendChild(b);return b};
 if(id=='tailor'){const h=SEL&&SAVE.heroes.includes(SEL)?SEL:'toasty';const cur=SAVE.skins[h]||'classic';
  row(HEROES[h].spr,'SKULL: '+HEROES[h].name,'TAP TO SWITCH SKULL','↻','buy',()=>{const own=HERO_ORDER.filter(k=>SAVE.heroes.includes(k));SEL=own[(own.indexOf(h)+1)%own.length];SFX.coin()});
  for(const k in SKINS){const S=SKINS[k];ensureSkin(h,k);const ic='h_'+h+(k=='classic'?'':'~'+k)+'_d_i0';
   if(S.placeholder){row(ic,S.name,S.d,'SOON','info');continue}
   const own=SAVE.skinOwn.includes(k);if(own)row(ic,S.name+(cur==k?' (WORN)':''),S.d,cur==k?'WORN':'WEAR',cur==k?'own':'buy',()=>{SAVE.skins[h]=k;SFX.buy()});
   else row(ic,S.name,S.d+(k=='mono'?' (OR DEFEAT A HIDDEN BOSS)':''),S.cost+' G',SAVE.gold>=S.cost?'buy':'poor',()=>{SAVE.gold-=S.cost;SAVE.skinOwn.push(k);SAVE.skins[h]=k;SFX.buy()})}}
 if(id=='curator'){const B=SAVE.bestiary;const tro=Object.keys(BOSSES).filter(k=>k!='fat1');
  const hdr=document.createElement('p');hdr.textContent='TROPHIES: '+tro.filter(k=>SAVE.bossKills[k]).length+' / '+tro.length+' BOSSES · CRYPT CLEARS: '+SAVE.stats.clears+' · CHALLENGE WINS: '+Object.keys(SAVE.chalWins).length;L.appendChild(hdr);
  for(const k of tro){const kn=SAVE.bossKills[k];row(k=='fat0'?'fat0_i0':k+'_i0',kn?'TROPHY: '+BOSSES[k].name:'??? (BOSS)',kn?BOSSES[k].sub+' · BEATEN '+kn+'X':'NOT YET DEFEATED'+(k=='insider'?'. EVERYONE HAS SECRETS.':''),kn?'★':'-','info')}
  for(const k in ENEMIES){const E=ENEMIES[k],kn=B[k]||0;const ic=SPR['e_'+k+'_0']?'e_'+k+'_0':k=='watcher'?'e_watcher_00':'e_nugget_0';row(ic,kn?E.name:'???',kn?'BONKED '+kn+' · FLOORS '+(E.fl||[1]).join('/'):'NOT YET MET',kn?kn:'?','info')}}
 if(id=='board'){const on=SAVE.chal;for(const k in CHALLENGES){const C=CHALLENGES[k],a=on.includes(k);row('i_'+(k=='glass'?'bighead':k=='turbo'?'sneakers':k=='hell'?'acid':'fools'),C.name+(SAVE.chalWins[k]?' ★':''),C.d,a?'PINNED':'OFF','buy',()=>{if(a)SAVE.chal=on.filter(x=>x!=k);else SAVE.chal.push(k);SFX.coin()})}
  const tip=document.createElement('p');tip.textContent='PINNED CHALLENGES APPLY TO EVERY RUN UNTIL YOU UNPIN THEM. GOLD BONUSES STACK.';L.appendChild(tip)}};
// cosmetic skins = palette swaps of the hero frames (built lazily, only when worn or previewed)
const SKIN_LOOK={burnt:L=>({...L,skull:mix(L.skull,'#5a3010',.55),body:'#2a1a10',leg:'#1a1008',eye:'#ff8a00',shoe:'#ff5a00',hatC:'#3a2010',teeth:'#e0a050'}),
 neon:L=>({...L,skull:'#f4f1e8',body:'#ff2bd6',leg:'#7a2cff',eye:'#00f0ff',shoe:'#00f0ff',hatC:'#00a8c0',rgb:1}),
 mono:L=>({...L,skull:'#e8e8e8',body:'#2a2a2a',leg:'#141414',eye:'#ffffff',shoe:'#ffffff',hatC:'#555555',teeth:'#ffffff',rgb:0}),holder:L=>({...L,skull:'#ffd400',body:'#111111',shoe:'#ffd400'})};
function ensureSkin(id,skin){if(!skin||skin=='classic'||SPR['h_'+id+'~'+skin+'_d_i0'])return;const base=HERO_LOOK[id];HERO_LOOK[id]=SKIN_LOOK[skin](base);
 try{for(const dir of['d','u','s'])for(const p of HERO_POSES){const o=heroFrame(id,dir,p);SPR['h_'+id+'~'+skin+'_'+dir+'_'+p]=o}}finally{HERO_LOOK[id]=base;for(const dir of['d','u','s'])for(const p of HERO_POSES)heroFrame(id,dir,p)}}
{const _hp=heroPose;heroPose=function(P){const h=_hp(P);const sk=P.skin||(P.hero&&SAVE.skins[P.hero]);if(sk&&sk!='classic'&&SKINS[sk]&&!SKINS[sk].placeholder){ensureSkin(P.hero,sk);h.name=h.name.replace('h_'+P.hero+'_','h_'+P.hero+'~'+sk+'_')}return h}}

// ---- v0.4.1 systems: in-room obstacle props (TVs, tables, tombstones, crates, vending, monitors, similar decor)
// break in 2-3 normal shots, instantly from heavy/explosive hits; enemy shots only chip. Hub decor is untouched.
Object.assign(DEBRIS,{tomb:['#6a7078','#5a5a7a','#9aa4b0'],tv:['#5a4630','#9be7ff','#3a3e4a','#c9ccd6'],urn:['#8a5a2b','#c8862a','#5a3a18'],
 skulls:['#ddd4bc','#c9b8ff','#efe6cc'],pillow:['#f8387f','#00a8c0','#ffd400'],toaster:['#9aa4b0','#e0a050','#ff6a00']});
liveProps=function(){const R=GS.run&&GS.run.room;if(!R)return[];const a=R.pl?R.pl.filter(p=>!p.dead):[],b=R.furn?R.furn.filter(p=>!p.dead):[];return a.concat(b)};
buildDyn=function(R){R.sgrid=new Uint8Array(R.grid);R.pmap=new Array(91).fill(null);
 for(const p of(R.pl||[]).concat(R.furn||[]))if(!p.dead){R.sgrid[p.y*13+p.x]=1;R.pmap[p.y*13+p.x]=p}
 if(R.th)for(let i=0;i<91;i++)if(R.th[i]>0)R.sgrid[i]=1};
{const _irp=initRoomProps;initRoomProps=function(R){
 if(R&&R.kind!='hub'&&!R._furnInit&&R.grid){R._furnInit=1;R.furn=R.furn||[];
  const theme=R.theme||(GS.run&&GS.run.floor)||1;
  for(let y=0;y<7;y++)for(let x=0;x<13;x++){const i=y*13+x,v=R.grid[i];if(v==1||v==2){const k=furnKind(R,x,y,v,theme);
   R.furn.push({k,x,y,furn:1,hp:FURN_HP,maxhp:FURN_HP,px:(x+1)*TILE+8,py:(y+1)*TILE+8,flash:0,flip:false,floor:R.floors&&R.floors[i],gv:v});R.grid[i]=0}}}
 _irp(R);for(const p of(R.pl||[]))if(isObstacle(p)&&p.maxhp==null)p.maxhp=p.hp;buildDyn(R)}}
{const _ft=flipTable;flipTable=function(p){const hp=p.hp,mx=p.maxhp;_ft(p);p.hp=hp;if(mx!=null)p.maxhp=mx}}
// player normal shot: raw dmg (2-3 hits at HP 7). Heavy/explosive (bombs, gold, toast cannon, bagel, boom): insta-break.
// Enemy bullets (no src, modest dmg) only chip, so cover stays meaningful.
function obstDmg(p,dmg,src){if(!isObstacle(p))return dmg;
 if(src=='boom'||src=='slide'||(src&&typeof src=='object'&&(src.bomb||src.golden||src.toast||src.bagel||src.r>=6)))return 99;
 if(!src&&dmg<=4)return.7;return dmg}
{const _hp=hitProp;hitProp=function(p,dmg,src){if(p.dead)return;if(isObstacle(p))dmg=obstDmg(p,dmg,src);_hp(p,dmg,src)}}
function restoreFloor(p){const R=GS.run&&GS.run.room;if(!R||!R.bg||!p.floor)return;const g=R.bg.getContext('2d');g.save();g.setTransform(1,0,0,1,0,0);g.imageSmoothingEnabled=false;
 g.drawImage(p.floor,(p.x+1)*TILE*HD,(p.y+1)*TILE*HD);g.restore();
 if(R.tvs)R.tvs=R.tvs.filter(t=>{const tx=Math.floor(t.x/TILE)-1,ty=Math.floor(t.y/TILE)-1;return!(tx==p.x&&ty==p.y)});
 if(R.lights)R.lights=R.lights.filter(L=>{const tx=Math.floor((L.x||0)/TILE)-1,ty=Math.floor((L.y||0)/TILE)-1;return!(L.tv&&tx==p.x&&ty==p.y)});
 if(R.candles)R.candles=R.candles.filter(c=>{const tx=Math.floor(c.x/TILE)-1,ty=Math.floor(c.y/TILE)-1;return!(tx==p.x&&ty==p.y)})}
{const _bp=breakProp;breakProp=function(p){if(p.dead)return;if(p.furn)restoreFloor(p);_bp(p);
 if(p.furn&&FX()<.28){if(FX()<.3)GS.run.picks.push({t:'heart',v:1,x:p.px,y:p.py+4});else dropCoin(p.px,p.py,1)}}}
// unflipped tables are waist-high (shots pass over, v3 cover rule) but still take a chip so you can shoot them apart
{const _us=updateShots;updateShots=function(){const run=GS.run,prev=run.shots.filter(s=>!s.dead).map(s=>({s,x:s.x,y:s.y}));_us();
 for(const o of prev){const s=o.s;if(s.dead||!s.hit)continue;const pr=propAtPx(s.x,s.y)||propAtPx(o.x,o.y)||propAtPx((s.x+o.x)/2,(s.y+o.y)/2);
  if(pr&&pr.k=='table'&&!pr.flip&&isObstacle(pr)&&!s.hit.has(pr)){hitProp(pr,s.dmg,s);s.hit.add(pr)}}}}

if(!SFX.slam)SFX.slam=SFX.hit;if(!SFX.shatter)SFX.shatter=SFX.glitch;if(!SFX.dull)SFX.dull=SFX.glitch;if(!SFX.zap)SFX.zap=SFX.hit;if(!SFX.spike)SFX.spike=SFX.hit;if(!SFX.pit)SFX.pit=SFX.hurt;if(!SFX.warn)SFX.warn=SFX.hit;if(!SFX.scream)SFX.scream=SFX.glitch;
// ---- v0.5 systems: pits (fall, 1-tile roll-jump, knock-in), traps (hurt everyone, blanks/specials disable), skull mini-bosses ----
Object.assign(SFX,{
 pit(){const t=now();if(!t)return;osc('sine',180,t,.25,.12,AU.sfx,70);nz(t,.2,.1,AU.sfx,'lowpass',600)},
 spike(){const t=now();if(!t)return;osc('square',320,t,.12,.05,AU.sfx);nz(t,.1,.06,AU.sfx,'highpass',2000)},
 zap(){const t=now();if(!t)return;osc('sawtooth',880,t,.16,.04,AU.sfx,220);nz(t,.12,.05,AU.sfx,'highpass',4000)},
 scream(){const t=now();if(!t)return;osc('sawtooth',220,t,.5,.12,AU.sfx,140);osc('square',110,t,.45,.1,AU.sfx,80);nz(t,.35,.1,AU.sfx,'bandpass',800)},
 dull(){const t=now();if(!t)return;osc('triangle',200,t,.3,.08,AU.sfx,80);nz(t,.2,.08,AU.sfx,'lowpass',900)}
});
{const _np=newPlayer;newPlayer=function(h){const P=_np(h);P.hover=P.hover||0;P.fallT=0;P.safeX=P.x;P.safeY=P.y;P.slideVx=0;P.slideVy=0;P.silenced=0;return P}}
function V5(){const run=GS.run;return run.v5||(run.v5={trapOff:0,falls:0,trapHits:0,miniDown:0,coins:[],spikes:[]})}
// ===== pits =====
function pitCell(tx,ty){const R=GS.run&&GS.run.room;if(!R||!R.pits||tx<0||ty<0||tx>12||ty>6)return false;return !!R.pits[ty*13+tx]}
function pitAt(x,y){return pitCell(Math.floor(x/TILE)-1,Math.floor(y/TILE)-1)}
function nearestFloor(x,y){const tx=Math.floor(x/TILE),ty=Math.floor(y/TILE);let best=null,bd=1e9;
 for(let r=1;r<=12;r++)for(let i=0;i<16;i++){const a=i*TAU/16,nx=Math.round(tx+Math.cos(a)*r),ny=Math.round(ty+Math.sin(a)*r);
  if(nx<1||ny<1||nx>=RW-1||ny>=RH-1)continue;if(solidAt(nx,ny,true)||pitCell(nx-1,ny-1))continue;const d=Math.hypot(nx*TILE+8-x,ny*TILE+8-y);if(d<bd){bd=d;best=[nx*TILE+8,ny*TILE+8]}}
 return best||[clamp(x,TILE+8,RPW-TILE-8),clamp(y,TILE+8,RPH-TILE-8)]}
function isOneTileGap(x,y,dx,dy){const tx=Math.floor(x/TILE)-1,ty=Math.floor(y/TILE)-1;if(!pitCell(tx,ty))return false;
 const ax=Math.abs(dx)>=Math.abs(dy)?Math.sign(dx)||0:0,ay=ax?0:Math.sign(dy)||0;if(!ax&&!ay)return false;
 return !pitCell(tx-ax,ty-ay)&&!pitCell(tx+ax,ty+ay)}
function fallPlayer(P,force){const run=GS.run;if(!run||!P||P.fallT>0)return false;if(!force&&(P.hover||P.god&&!force))return false;
 P.roll=null;P.fallT=36;V5().falls++;const dest=(P.safeX!=null&&!pitAt(P.safeX,P.safeY))?[P.safeX,P.safeY]:nearestFloor(P.x,P.y);
 P._fallFrom=[P.x,P.y];P._fallTo=dest;P.vx=P.vy=0;SFX.pit();shake(6);hitstop(3);
 if(!P.god&&!P.hover){const _r=P.roll;P.inv=0; // fall even mid-roll (already cancelled)
  if(P.shield>0){P.shield--;P.inv=50;floatText(P.x,P.y-10,'BLOCKED','#ffd400')}else{P.hp=Math.max(0,P.hp-1);P.inv=55;SFX.hurt();burst(P.x,P.y,'#ff2045',10);if(P.hp<=0){if(P.revive>0){P.revive--;P.hp=2;P.inv=120;banner('CHALLENGE COIN!','NEVER BET AGAISNT ME,','#ffd400')}else playerDie()}}}
 else P.inv=Math.max(P.inv,20);
 floatText(dest[0],dest[1]-14,'WHOOPS','#ff2bd6');return true}
function pitKillEnemy(e){if(!e||e.dead||e.fly||e.mini&&MINIS[e.mini]&&MINIS[e.mini].fly)return;floatText(e.x,e.y-12,'YEET','#ff2bd6');burst(e.x,e.y,'#7a2cff',14,2);SFX.pit();killEnemy(e)}
function v5BuildWalk(R){if(!R)return;const g=new Uint8Array(R.sgrid||R.grid||new Uint8Array(91));if(R.pits)for(let i=0;i<91;i++)if(R.pits[i])g[i]=1;R.wgrid=g}
{const _bd=buildDyn;buildDyn=function(R){_bd(R);v5BuildWalk(R)}}
{const _ff=flowField;flowField=function(){const run=GS.run,R=run&&run.room,old=R&&R.sgrid;if(R&&R.wgrid)R.sgrid=R.wgrid;_ff();if(R)R.sgrid=old}}
{const _fd=flowDir;flowDir=function(e){const run=GS.run,R=run&&run.room,old=R&&R.sgrid;if(R&&R.wgrid)R.sgrid=R.wgrid;const v=_fd(e);if(R)R.sgrid=old;return v}}
{const _ps=pathStepTo;pathStepTo=function(e,gx,gy){const run=GS.run,R=run&&run.room,old=R&&R.sgrid;if(R&&R.wgrid)R.sgrid=R.wgrid;const v=_ps(e,gx,gy);if(R)R.sgrid=old;return v}}
{const _mb=moveBody;moveBody=function(o,dx,dy,forPlayer,fly){if(!fly&&!forPlayer&&o&&o.hp!=null&&!o.player){const kbx=o.vx||0,kby=o.vy||0;
  if(pitAt(o.x+dx,o.y+dy)&&!pitAt(o.x,o.y)&&!pitAt(o.x+kbx,o.y+kby)){dx=kbx;dy=kby}}
 return _mb(o,dx,dy,forPlayer,fly)}}
{const _bl=blink;blink=function(e){const _at=solidAt;solidAt=function(tx,ty,fp){return _at(tx,ty,fp)||pitCell(tx-1,ty-1)};_bl(e);solidAt=_at}}
{const _fp=freePx;freePx=function(x,y){const _at=solidAt;solidAt=function(tx,ty,fp){return _at(tx,ty,fp)||pitCell(tx-1,ty-1)};const v=_fp(x,y);solidAt=_at;return v}}
// ===== traps =====
function initTraps(R){if(!R||R.tl)return;R.tl=(R.traps||[]).map((t,i)=>{const o={...t,px:(t.x+1)*TILE+8,py:(t.y+1)*TILE+8,st:'idle',stt:20+(i*17)%80,on:0,cd:0,pos:0,dirV:1};
  if(t.k=='wheel'){o.span=(t.len||4)*TILE;o.axis=t.axis||'h';o.crush=!!t.crush;o.pos=0}return o})}
function trapsOff(){return (GS.run&&V5().trapOff>0)}
function trapDisabled(P){return trapsOff()||(P&&P.hover)}
function trapHurt(x,y,r,dmg,who){const run=GS.run;if(!run||trapsOff())return;const P=run.P;
 if((!who||who=='p')&&!P.hover&&!P.god&&Math.hypot(P.x-x,P.y-y)<r+P.r){hurtPlayer(dmg,null);V5().trapHits++}
 if(!who||who=='e')for(const e of run.ents){if(e.dead||(e.mini&&e.st=='intro'))continue;if(Math.hypot(e.x-x,e.y-y)<r+e.r){damageEnemy(e,e.mini||e.boss?dmg*.6:dmg,null);V5().trapHits++}}}
function fireTurret(t){const dir=t.dir||'e',[dx,dy]=DIRS[dir]||[1,0],n=2+Math.min(2,(GS.run.floor||1)-1);
 for(let i=0;i<n;i++){const sp=1.4+i*.05,b=ebullet(t.px+dx*8,t.py+dy*6,dx*sp+(dy? (i-n/2)*.15:0),dy*sp+(dx?(i-n/2)*.15:0),{col:'#e0a050',r:2.5,life:180});if(b)b.trap=1;b&&(b.tdmg=2)}SFX.shoot(.5)}
{const _ueb=updateEbul;updateEbul=function(){_ueb();const run=GS.run;if(!run)return;
 for(const b of run.ebul){if(b.home&&!b.dead&&b.delay<=0){const a=Math.atan2(b.vy,b.vx),t=Math.atan2(run.P.y-b.y,run.P.x-b.x),sp=Math.hypot(b.vx,b.vy);const na=a+clamp(angDiff(a,t),-b.home*.06,b.home*.06);b.vx=Math.cos(na)*sp;b.vy=Math.sin(na)*sp}
  if(!b.trap||b.delay>0||b.dead)continue;for(const e of run.ents){if(e.dead||e.st=='intro')continue;if(Math.hypot(e.x-b.x,e.y-b.y)<e.r+b.r){damageEnemy(e,b.tdmg||2,null);b.dead=true;V5().trapHits++;break}}}
 run.ebul=run.ebul.filter(b=>!b.dead)}}
function triggerPlate(t){const run=GS.run;if(t.cd>0)return;t.cd=90;t.on=18;SFX.spike();
 const lx=t.linkX,ly=t.linkY;if(lx!=null){const sp=(run.room.tl||[]).find(s=>s.k=='spike'&&s.x==lx&&s.y==ly);if(sp){sp.st='up';sp.stt=28;sp.on=1}}
 else{for(let i=0;i<8;i++){const a=i*TAU/8;const b=ebullet(t.px,t.py,Math.cos(a)*1.6,Math.sin(a)*1.6,{col:'#e0a050',r:2.5});if(b)b.trap=1,b.tdmg=2}}}
function trapTick(){const run=GS.run;if(!run||run.over||GS.slide)return;const R=run.room,P=run.P,V=V5();if(V.trapOff>0)V.trapOff--;
 if(!R.tl)initTraps(R);if(!R.tl)return;const off=trapsOff()||(P&&P.hover);
 for(const t of R.tl){t.stt--;if(t.cd>0)t.cd--;
  if(t.k=='spike'){if(t.fromPlate&&t.st!='up'){t.on=0;continue}
   if(t.st=='idle'&&t.stt<=0){t.st='tell';t.stt=28}else if(t.st=='tell'&&t.stt<=0){t.st='up';t.stt=22;t.on=1;if(!off)SFX.spike()}
   else if(t.st=='up'&&t.stt<=0){t.st='idle';t.stt=70+((t.x*13+t.y*7)%40);t.on=0}
   if(t.st=='up'&&!off)trapHurt(t.px,t.py,9,1)}
  else if(t.k=='zap'){const per=90,onT=40,ph=(GS.t+t.x*11+t.y*19)%per;t.st=(!off&&ph<onT)?'on':(ph<onT+12||ph>per-14)?'tell':'off';t.on=t.st=='on';
   if(t.on&&GS.t%20==0)SFX.zap();if(t.on&&!off)trapHurt(t.px,t.py,8,1)}
  else if(t.k=='slick'){t.on=1;if(off)continue;if(Math.hypot(P.x-t.px,P.y-t.py)<12&&!P.roll){P.slideVx=lerp(P.slideVx||0, (P.vx||P.face)*2.4,.2);P.slideVy=lerp(P.slideVy||0,(P.vy||.4)*2.2,.2)}
   for(const e of run.ents){if(e.dead||e.fly||e.boss)continue;if(Math.hypot(e.x-t.px,e.y-t.py)<12){e.vx+=Math.sign(e.vx||e.face)*0.15;e.vy+=Math.sign(e.vy||1)*0.08}}}
  else if(t.k=='turret'){if(t.st=='idle'&&t.stt<=0){t.st='tell';t.stt=20}else if(t.st=='tell'&&t.stt<=0){t.st='idle';t.stt=70+(t.y*9)%40;if(!off)fireTurret(t)}}
  else if(t.k=='plate'){const press=Math.hypot(P.x-t.px,P.y-t.py)<9||run.ents.some(e=>!e.dead&&Math.hypot(e.x-t.px,e.y-t.py)<9);
   if(press&&t.st!='in'){t.st='in';if(!off)triggerPlate(t)}if(!press&&t.st=='in'&&t.cd<=40)t.st='idle';t.on=t.st=='in'}
  else if(t.k=='wheel'){const spd=t.crush?1.15:.9;t.pos+=t.dirV*spd;if(t.pos<0||t.pos>t.span-8)t.dirV*=-1,t.pos=clamp(t.pos,0,t.span-8);
   if(t.axis=='h'){t.wx=t.px+t.pos;t.wy=t.py}else{t.wx=t.px;t.wy=t.py+t.pos}
   if(t.crush){t.ph=(t.ph||0)+1;if(t.ph%110==80)t.slam=24;if(t.slam>0){t.slam--;if(t.slam==12&&!off){trapHurt(t.wx||t.px,t.wy||t.py,16,2);SFX.slam();shake(4)}}}
   else if(!off)trapHurt(t.wx||t.px,t.wy||t.py,10,1)}
 }
 for(const c of V.coins){c.t--;c.spin+=.2;if(c.t<=0){explode(c.x,c.y,18,8,'hot');c.dead=1}}V.coins=V.coins.filter(c=>!c.dead);
 for(const s of V.spikes){s.t--;if(s.t==s.up){trapHurt(s.x,s.y,10,2,'e');if(!P.hover&&Math.hypot(P.x-s.x,P.y-s.y)<12)hurtPlayer(1,null);SFX.spike()}if(s.t<=0)s.dead=1}V.spikes=V.spikes.filter(s=>!s.dead)}
{const _ub=useBlank;useBlank=function(){const n=GS.run&&GS.run.P&&GS.run.P.blanks;_ub();if(GS.run&&n>0&&GS.run.P.blanks<n){V5().trapOff=Math.max(V5().trapOff,180);for(const e of GS.run.ents)if(e.mini=='mirror')e.dullT=180,e.shiny=0;SFX.dull&&SFX.dull()}}}
{const _us=useSpecial;useSpecial=function(){const ok=_us();if(ok&&GS.run){V5().trapOff=Math.max(V5().trapOff,90);for(const e of GS.run.ents)if(e.mini=='mirror')e.dullT=160,e.shiny=0}return ok}}
// ===== player pit / slick / silence after-move =====
function v5PlayerAfter(P){if(!P||!GS.run)return;
 if(P.silenced>0)P.silenced--;if(P.fallT>0){P.fallT--;const k=1-P.fallT/36;if(P._fallTo){P.x=lerp(P._fallFrom[0],P._fallTo[0],Math.min(1,k*1.6));P.y=lerp(P._fallFrom[1],P._fallTo[1],Math.min(1,k*1.6))}P.vx=P.vy=0;if(P.fallT==0){P.x=P._fallTo[0];P.y=P._fallTo[1];P._fallTo=null}return}
 if(!pitAt(P.x,P.y)&&!boxHit(P.x,P.y,P.r,true)){P.safeX=P.x;P.safeY=P.y}
 if(pitAt(P.x,P.y)&&!P.hover){if(P.roll&&isOneTileGap(P.x,P.y,P.roll.dx,P.roll.dy)){const tx=Math.floor(P.x/TILE)-1,ty=Math.floor(P.y/TILE)-1;const ax=Math.abs(P.roll.dx)>=Math.abs(P.roll.dy)?Math.sign(P.roll.dx||0):0,ay=ax?0:Math.sign(P.roll.dy||0);P.x=(tx+1+ax)*TILE+8;P.y=(ty+1+ay)*TILE+8}else fallPlayer(P)}
 if((P.slideVx||P.slideVy)&&!P.roll){moveBody(P,P.slideVx||0,P.slideVy||0,true);P.slideVx*=.92;P.slideVy*=.92;if(Math.abs(P.slideVx)<.04)P.slideVx=0;if(Math.abs(P.slideVy)<.04)P.slideVy=0}
 if(pitAt(P.x,P.y)&&!P.hover&&!P.fallT&&!(P.roll&&isOneTileGap(P.x,P.y,P.roll.dx,P.roll.dy)))fallPlayer(P)}
{const _up=updatePlayer;updatePlayer=function(){const P=GS.run&&GS.run.P;if(P&&P.silenced>0){const _ra=readAim;readAim=function(){return null};_up();readAim=_ra}else _up();if(GS.run&&GS.run.P)v5PlayerAfter(GS.run.P)}}
// ===== mini-bosses =====
function spawnMini(id,x,y,role){const run=GS.run,M=MINIS[id];if(!M)return null;
 if(id=='poly'&&!role){const pack=[];const roles=POLY_ROLES.slice();for(let i=0;i<roles.length;i++){const a=i*TAU/5,e=spawnMini('poly',x+Math.cos(a)*28,y+Math.sin(a)*20,roles[i]);if(e){e.pair='p'+run.time;e.ang=a;pack.push(e)}}return pack[0]}
 const fl=Math.min(run.floor||1,MAX_FLOOR),mul=1+.2*(fl-1);let hp=(role&&POLY_HP[role])||M.hp;if(id=='totem')hp=M.hp;hp=Math.round(hp*mul);
 const e={t:'mini',mini:id,x,y,vx:0,vy:0,r:M.r,hp,max:hp,spd:.45,flash:0,st:'intro',stt:id=='scream'?130:100,cd:50,face:1,anim:0,ph:1,k:0,lane:null,mark:null,role,fly:!!M.fly||id=='winged',pair:0,shiny:id=='mirror'?1:0,dullT:0,crystals:id=='pyrite'?4:0,crown:id=='quartz'?6:0,heads:id=='totem'?3:0,head:0,headHp:id=='totem'?[hp,hp,hp]:null};
 if(id=='jam'||id=='stogie')e.wake=0;run.ents.push(e);return e}
{const _se=spawnEnemy;spawnEnemy=function(t,x,y,champ,bossId){if(t=='mini')return spawnMini(champ||bossId,x,y);return _se(t,x,y,champ,bossId)}}
function miniIntro(e){GS.miniIntro={e,t:0};GS.banner=null;SFX.glitch();if(e.mini=='scream')SFX.scream();shake(5)}
function miniFrame(e){const t=e.anim,id=e.mini;if(id=='scream')return e.st=='scream'||e.st=='a'?'a':e.st=='chomp'||e.st=='ram'?'x':e.ph>1?'g':(t>>4)%2?'1':'0';
 if(id=='quartz')return e.st=='shatter'||e.shattered&&e.crown<=0&&e.st=='idle'?'x':e.crown<=0?'b':(e.st=='shards'||e.st=='pillars'||e.st=='a'?'a':(t>>4)%2?'1':'0');
 if(id=='totem')return String(Math.max(0,3-e.heads)*0+ (e.heads==3?((t>>4)%2):e.heads==2?2:3)); // 0/1 full, 2 two-heads, 3 one-head — fixed below
 if(id=='poly')return (e.role||'lead')+'_'+((e.st=='prism'||e.st=='a')?'a':(t>>4)%2?'1':'0');
 if(id=='mirror')return e.shiny&&e.dullT<=0?(e.st=='volley'||e.st=='a'?'a':'0'):'d';
 if(id=='cyborg'&&e.st=='swap')return 'x';if(id=='pyrite'&&e.crystals<=0)return 'b';
 if(id=='winged')return e.st=='dive'||e.st=='a'?'a':(t>>4)%2?'1':'0';
 return (e.st=='intro'||e.st=='idle')?((t>>4)%2?'1':'0'):'a'}
function miniSpr(e){const fr=miniFrame(e);if(e.mini=='totem'){const n=e.heads;return n>=3?((e.anim>>4)%2?'mb_totem_1':'mb_totem_0'):n==2?'mb_totem_2':'mb_totem_3'}
 return 'mb_'+e.mini+'_'+fr}
function miniDefeated(e){const run=GS.run,M=MINIS[e.mini];if(!M)return;if(e._paid)return;e._paid=1;
 SAVE.stats.mini=(SAVE.stats.mini||0)+1;SAVE.miniKills[e.mini]=(SAVE.miniKills[e.mini]||0)+1;V5().miniDown++;
 banner(M.name+' DEFEATED',M.die,M.col,140);SFX.kill();shake(8);GS.glitch=16;GS.ca=12;GS.miniIntro=null;
 dropCoin(e.x,e.y,5+FX.int(4));const avail=run.pool.filter(k=>!run.used.has(k));const it=avail.length?FX.pick(avail):'crust';run.used.add(it);
 run.picks.push({t:'item',id:it,x:e.x-16,y:e.y+12,ped:1},{t:'coin',v:3,x:e.x+16,y:e.y+10});
 for(const o of run.ents)if(!o.dead&&(o.t=='bee'||o.t=='shardling')){o.dead=true;burst(o.x,o.y,'#ffd400',6)}
 if(run.room&&!run.room.cleared)roomClear();
 if(!SAVE.relics.includes('hover')){SAVE.relics.push('hover');run.unlocks.push('HOVER CRUMBS');setTimeout(()=>{if(GS.run!==run)return;banner('RELIC UNLOCKED','HOVER CRUMBS JOINS THE ITEM POOL','#00f0ff',140);SFX.secret()},2000)}
 const all=MINI_IDS.every(k=>SAVE.miniKills[k]);if(all&&!SAVE.skinOwn.includes('void')){SAVE.skinOwn.push('void');run.unlocks.push('VOID CRUMB SKIN');setTimeout(()=>{if(GS.run!==run)return;banner('SKIN UNLOCKED','VOID CRUMB — COSMETIC ONLY','#ff2bd6',140);SFX.secret()},3600)}
 save()}
function miniGroupAlive(e){return GS.run.ents.filter(o=>!o.dead&&o.mini==e.mini&&(e.pair?o.pair==e.pair:true))}
{const _ke=killEnemy;killEnemy=function(e){if(e&&e.mini){if(e.dead)return;e.dead=true;GS.run.kills++;SAVE.bestiary[e.mini]=(SAVE.bestiary[e.mini]||0)+1;hitstop(6);SFX.kill();burst(e.x,e.y,MINIS[e.mini].col,24,2.4);
  const left=miniGroupAlive(e);if(!left.length)miniDefeated(e);return}_ke(e)}}
{const _de=damageEnemy;damageEnemy=function(e,dm,s){if(e&&e.mini&&e.st=='intro')return;
 if(e&&e.mini=='mirror'&&e.shiny&&!(e.dullT>0)&&s&&typeof s=='object'&&s.vx!=null){const behind=Math.sign(s.vx||0)===e.face;if(!behind){const sp=Math.hypot(s.vx,s.vy)||1;const b=ebullet(e.x,e.y,-s.vx/sp*2.2,-s.vy/sp*2.2,{col:'#c080ff',r:3,life:140});if(b)b.trap=0;burst(e.x,e.y,'#c080ff',6);SFX.hit();if(s.hit)s.hit.add(e);return}}
 if(e&&e.mini=='pyrite'&&e.crystals>0&&s){e.crystals=Math.max(0,e.crystals-1);dm*=.35;burst(e.x,e.y-16,'#ffd400',6);if(e.crystals==0)floatText(e.x,e.y-20,'CRACKED','#ffd400')}
 if(e&&e.mini=='totem'&&e.headHp){e.headHp[e.head]-=dm;e.flash=5;SFX.hit();if(e.headHp[e.head]<=0){e.heads--;burst(e.x,e.y-e.heads*14,MINIS.totem.col,16,2);floatText(e.x,e.y-20,['SPEAK NO','SEE NO','HEAR NO'][e.head]+' DOWN','#ffd400');e.head=Math.min(2,e.head+1);if(e.heads<=0){e.hp=0;killEnemy(e);return}e.cd=40;e.st='idle'}else e.hp=e.headHp.reduce((a,b)=>a+Math.max(0,b),0);e.max=MINIS.totem.hp*3*(1+.2*((GS.run.floor||1)-1));return}
 if(e&&e.mini=='poly'&&e.role=='lead'&&s&&typeof s=='object'&&s.vx!=null&&!s.ghost){const a=Math.atan2(s.vy,s.vx);for(const o of[-.4,0,.4])ebullet(e.x,e.y,Math.cos(a+o+Math.PI)*1.6,Math.sin(a+o+Math.PI)*1.6,{col:'#9be7ff',r:2.5})}
 _de(e,dm,s)}}
function miniMove(e,tx,ty,sp){const ddx=tx-e.x,ddy=ty-e.y,dd=Math.hypot(ddx,ddy)||1;moveBody(e,ddx/dd*Math.min(sp,dd),ddy/dd*Math.min(sp,dd),false,e.fly)}
function updateMini(e){const run=GS.run,P=run.P,M=MINIS[e.mini];if(!M)return;e.anim++;if(e.flash>0)e.flash--;if(e.dullT>0){e.dullT--;if(e.dullT==0)e.shiny=1}const dx=P.x-e.x,dy=P.y-e.y,d=Math.hypot(dx,dy)||1,aim=Math.atan2(dy,dx);e.face=dx>0?1:-1;
 const done=(cd)=>{e.st='idle';e.cd=cd;e.stt=0;e.k=0;e.lane=null;e.mark=null};const p2=e.ph>1||(e.hp/e.max)<.4;
 if(e.mini=='quartz'&&e.crown<6&&e.anim%36==0&&e.st!='shards'&&e.st!='shatter')e.crown++;
 if(e.mini=='scream'&&e.hp/e.max<.4&&e.ph<2){e.ph=2;banner('PHASE 2','STATIC SCREAM','#ff2bd6',80);SFX.scream();GS.glitch=20;run.ebul.length=0}
 if(e.mini=='quartz'&&e.hp/e.max<.4&&!e.shattered){e.shattered=1;e.ph=2;e.st='shatter';e.stt=0;banner('PHASE 2','THE CROWN SHATTERS','#ffb0e0',80);SFX.shatter&&SFX.shatter()||SFX.glitch();shake(8)}
 switch(e.st){
 case'intro':if(e.stt==(e.mini=='scream'?130:100))miniIntro(e);if(--e.stt<=0){e.st='idle';e.cd=30}break;
 case'idle':{if(e.mini=='winged')miniMove(e,clamp(P.x+Math.cos(e.anim*.03)*40,40,RPW-40),clamp(40+Math.sin(e.anim*.04)*16,30,70),.7);
  else if(e.mini=='poly'&&e.role!='lead'){const lead=run.ents.find(o=>o.mini=='poly'&&o.role=='lead'&&!o.dead);const c=lead||{x:RPW/2,y:RPH/2};e.ang=(e.ang||0)+.03;miniMove(e,c.x+Math.cos(e.ang)*34,c.y+Math.sin(e.ang)*24,.8)}
  else miniMove(e,RPW/2+Math.cos(e.anim*.015)*40,RPH/2-8+Math.sin(e.anim*.02)*12,.4);
  if(--e.cd<=0){let pk=FX.pick(M.pats);if(pk==e.last)pk=FX.pick(M.pats);e.last=pk;e.st=pk;e.stt=0;e.k=0;if(['chomp','dive','stomp','scream','laser'].includes(pk))SFX.warn()}break}
 // Chrome Screamer
 case'scream':{if(e.stt==0)SFX.scream();e.stt++;if(e.stt==18||e.stt==36){ring(e.x,e.y+(p2?8:16),p2?20:16,1.35,e.stt*.1,{col:'#ff2bd6',r:3,gap:p2?0:.4,gapA:aim});shake(5);GS.ca=8;fxAdd({k:'ring',x:e.x,y:e.y+12,r:8,life:20,col:'#ff2bd6',big:50})}if(e.stt>70)done(60);break}
 case'spit':{if(e.stt++%12==1){fan(e.x,e.y+18,aim,p2?7:5,.7,2.1,{col:'#c0b0d0',r:2.8});e.k++;SFX.shoot(.6)}if(e.k>=(p2?5:3))done(50);break}
 case'chomp':{if(!e.lane)e.lane={a:aim,x:e.x,y:e.y};e.stt++;if(e.stt<28){e.lane.a+=clamp(angDiff(e.lane.a,aim),-.04,.04);e.lane.x=e.x;e.lane.y=e.y}
  else{if(e.stt==28){e.cx=Math.cos(e.lane.a);e.cy=Math.sin(e.lane.a);e.lane=null;SFX.slam()}const hit=moveBody(e,e.cx*4.2,e.cy*4.2,false,false);
   if(Math.hypot(P.x-e.x,P.y-e.y)<e.r+P.r+2)hurtPlayer(2,e);if(hit||e.stt>70){shake(8);ring(e.x,e.y,10,1.2,0,{col:'#e8e0f0'});done(55)}}break}
 // Red-Eye Chrome
 case'laser':{if(!e.lane)e.lane={a:aim,x:e.x-e.face*6,y:e.y-6};e.stt++;e.lane.a+=clamp(angDiff(e.lane.a,aim),-.03,.03);e.lane.x=e.x-e.face*8;e.lane.y=e.y-6;
  if(e.stt>24&&e.stt%2==0){const a=e.lane.a;ebullet(e.lane.x,e.lane.y,Math.cos(a)*3.2,Math.sin(a)*3.2,{col:'#ff4a1a',r:2.5,life:80});if(e.stt%8==0)SFX.shoot(1.4)}if(e.stt>70){e.lane=null;done(55)}break}
 case'swap':{if(e.stt==0){e.chrome=!e.chrome;GS.glitch=10;burst(e.x,e.y,e.chrome?'#c0a878':'#141018',12)}e.stt++;if(e.stt%10==1){fan(e.x,e.y,aim,3,.3,2,{col:e.chrome?'#ffd400':'#ff2bd6',r:2.5});e.k++}if(e.k>=3)done(50);break}
 // Red Stogie
 case'rings':{if(e.stt++%18==1){const a=aim+(FX()-.5)*.2,sp=1.3;for(let i=0;i<10;i++){const aa=a+i*TAU/10;if(Math.abs(angDiff(i*TAU/10,0))<.7)continue;ebullet(e.x+e.face*10,e.y+4,Math.cos(a)*sp+Math.cos(aa)*.15,Math.sin(a)*sp+Math.sin(aa)*.15,{col:'#c0c0c8',r:2.2,life:200})}e.k++;SFX.shoot(.4)}if(e.k>=3)done(55);break}
 case'stomp':{if(e.stt==0)e.mark={x:e.x,y:e.y+16,r:18,t:28};e.stt++;if(e.stt==28){explode(e.x,e.y+10,28,8,'hot');for(let i=0;i<8;i++){const a=i*TAU/8;ebullet(e.x,e.y,Math.cos(a)*1.4,Math.sin(a)*1.4,{col:'#ff8a00',r:3})}stampDecal('scorch',e.x,e.y+8);if(Math.hypot(P.x-e.x,P.y-e.y)<32)hurtPlayer(1,e);e.mark=null}if(e.stt>50)done(60);break}
 // Hexcomb
 case'bees':{if(e.stt==0){let n=0;for(const o of run.ents)if(o.t=='bee'&&!o.dead)n++;for(let i=0;i<3&&n<5;i++,n++){const a=FX()*TAU,m=spawnEnemy('bee',e.x+Math.cos(a)*20,e.y+Math.sin(a)*16);if(m)m.wake=8}}e.stt++;if(e.stt>40)done(70);break}
 case'grid':{if(e.stt++%22==1){const off=e.k%2?8:0;for(let x=TILE+6+off;x<RPW-TILE;x+=16)ebullet(x,TILE+6,0,1.05,{col:'#ffd400',r:2.5,life:220});e.k++;SFX.shoot(.4)}if(e.k>=3)done(55);break}
 // Black Cut
 case'burst':{if(e.stt==1){ring(e.x,e.y,p2?16:12,1.5,FX(),{col:'#7a2cff',r:3,life:260});SFX.shatter&&SFX.shatter()||SFX.hit()}e.stt++;if(e.stt>36)done(50);break}
 case'volley':{if(e.stt++%14==1){fan(e.x,e.y,aim,5,.55,2.2,{col:e.mini=='mirror'?'#c080ff':'#7a2cff',r:2.8});e.k++;SFX.shoot(.7)}if(e.k>=3)done(50);break}
 // Pyrite King
 case'coins':{if(e.stt++%14==1){const tx=P.x+(FX()-.5)*40,ty=P.y+(FX()-.5)*30;V5().coins.push({x:e.x,y:e.y,t:50,spin:0,tx,ty});e.k++;SFX.coin&&SFX.coin()}if(e.k>=4)done(60);break}
 case'spikes':{if(e.stt==1){for(let i=0;i<6;i++){const tx=clamp(P.x+(FX()-.5)*70,TILE+16,RPW-TILE-16),ty=clamp(P.y+(FX()-.5)*40,TILE+16,RPH-TILE-16);V5().spikes.push({x:tx,y:ty,t:50,up:22})}SFX.warn()}e.stt++;if(e.stt>55)done(60);break}
 // Silver Blaze
 case'trail':{if(e.stt==0){e.cx=Math.cos(aim);e.cy=Math.sin(aim)}e.stt++;moveBody(e,e.cx*3.2,e.cy*3.2,false,false);if(e.stt%4==0)run.puddles.push({x:e.x,y:e.y+4,r:8,t:160,crumb:1});if(Math.hypot(P.x-e.x,P.y-e.y)<e.r+P.r)hurtPlayer(1,e);if(e.stt>28)done(50);break}
 case'wave':{if(e.stt++%8==1){const a=aim+(e.k-1)*.35;fan(e.x,e.y,a,5,.8,1.7,{col:'#ff8a00',r:3});e.k++;SFX.shoot(.5)}if(e.k>=4)done(55);break}
 // Low-Poly Five
 case'orbit':{e.stt++;if(e.role=='lead'&&e.stt%20==1){ring(e.x,e.y,8,1.2,e.stt*.1,{col:'#9be7ff',r:2.5});e.k++}if(e.stt>80)done(40);break}
 case'prism':{if(e.role=='lead'&&e.stt++%16==1){fan(e.x,e.y,aim,6,.9,1.8,{col:'#c0f0ff',r:2.5});e.k++;SFX.glitch()}else e.stt++;if(e.stt>70)done(50);break}
 // Gilded Wings
 case'feathers':{if(e.stt++%10==1){fan(e.x,e.y,aim,p2?7:5,.7,2.3,{col:'#ffd400',r:2.5,life:200});e.k++;SFX.shoot(.8)}if(e.k>=4)done(50);break}
 case'dive':{if(e.stt==0)e.mark={x:P.x,y:P.y,r:14,t:24};e.stt++;if(e.stt<24){e.mark.x+=clamp(P.x-e.mark.x,-1.2,1.2);e.mark.y+=clamp(P.y-e.mark.y,-1.2,1.2)}
  if(e.stt==24){e.cx=(e.mark.x-e.x)/14;e.cy=(e.mark.y-e.y)/14;SFX.slam()}if(e.stt>=24){moveBody(e,e.cx*5,e.cy*5,false,true);if(Math.hypot(P.x-e.x,P.y-e.y)<e.r+P.r+2)hurtPlayer(2,e)}if(e.stt>50){e.mark=null;done(60)}break}
 // No-Evil Totem
 case'curse':{if(e.stt==0){const kind=['speak','see','hear'][e.head]||'speak';if(kind=='speak'){P.silenced=90;floatText(P.x,P.y-16,'NO FIRE','#ff2bd6')}
   if(kind=='see'){GS.blind=90;floatText(P.x,P.y-16,'NO SEE','#7a2cff')}if(kind=='hear'){GS.muteTell=90;floatText(P.x,P.y-16,'NO HEAR','#c080ff')}SFX.warn()}e.stt++;if(e.stt>40)done(50);break}
 case'shots':{if(e.stt++%16==1){fan(e.x,e.y-e.heads*8,aim,4,.4,1.8,{col:'#e0b0e0',r:2.5});e.k++;SFX.shoot(.5)}if(e.k>=3)done(50);break}
 // Black Mirror
 case'reflect':{e.shiny=1;e.stt++;if(e.stt%16==1){fan(e.x,e.y,aim,3,.25,2,{col:'#c080ff',r:2.5});e.k++}if(e.k>=3)done(50);break}
 case'shards':{if(e.stt++%14==1){if(e.crown>0){const b=ebullet(e.x,e.y-18,Math.cos(aim)*1.4,Math.sin(aim)*1.4,{col:'#ffb0e0',r:3.2,life:240});if(b)b.home=1.15;e.crown--;e.k++;SFX.shoot(.7)}else e.k=99}if(e.k>=4||e.stt>60)done(50);break}
 case'pillars':{if(e.stt==1){for(let i=1;i<=6;i++){const x=clamp(e.x+Math.cos(aim)*i*20,TILE+16,RPW-TILE-16),y=clamp(e.y+Math.sin(aim)*i*16,TILE+16,RPH-TILE-16);V5().spikes.push({x,y,t:36+i*5,up:18,crystal:1})}SFX.warn()}e.stt++;if(e.stt>70)done(60);break}
 case'shatter':{if(e.stt==0){ring(e.x,e.y-12,18,1.6,FX(),{col:'#ffb0e0',r:3.5,life:260});for(let i=0;i<10;i++){const a=i*TAU/10,b=ebullet(e.x,e.y-16,Math.cos(a)*1.7,Math.sin(a)*1.7,{col:'#f4e8ff',r:3,life:220});if(b)b.home=.8}e.crown=0;GS.ca=10}e.stt++;if(e.stt>50)done(70);break}
 default:if(e.st!='idle'&&e.st!='intro'){e.stt=(e.stt||0)+1;if(e.stt>80)done(40)}}
 if(e.st!='intro'&&e.st!='dive'&&e.st!='chomp'&&Math.hypot(P.x-e.x,P.y-e.y)<e.r+P.r-2)hurtPlayer(1,e)}
// wrap updateEnemies: run minis first (spd 0 dummy not needed), then pit-kill grounded foes
{const _ue=updateEnemies;updateEnemies=function(){const run=GS.run;if(run)for(const e of run.ents){if(e.dead)continue;if(e.mini){if(e.wake>0){e.wake--;continue}if(e.flash>0)e.flash--;updateMini(e)}}
 _ue();if(!GS.run)return;for(const e of GS.run.ents){if(e.dead||e.fly||(e.mini&&MINIS[e.mini]&&MINIS[e.mini].fly))continue;if(pitAt(e.x,e.y)&&(Math.hypot(e.vx||0,e.vy||0)>.25||e._kb))pitKillEnemy(e)} }}
{const _de2=damageEnemy;damageEnemy=function(e,dm,s){_de2(e,dm,s);if(e&&!e.dead&&(e.vx||e.vy))e._kb=1}}
// after movement, clear _kb next tick
// ===== room enter / hub / tick =====
{const _er=enterRoom;enterRoom=function(id,from){_er(id,from);const run=GS.run;if(!run)return;initTraps(run.room);if(run.v5){run.v5.coins=[];run.v5.spikes=[]}
 if(run.room.kind=='miniboss'&&!run.room.cleared&&run.room.mini){const M=MINIS[run.room.mini];if(M){banner(M.name,M.sub,M.col,110);GS.glitch=Math.max(GS.glitch,12)}}}}
{const _ur=updateRun;updateRun=function(){if(GS.blind>0)GS.blind--;if(GS.muteTell>0)GS.muteTell--;_ur();if(GS.run&&GS.mode=='play'&&!GS.heroIntro){trapTick();const r=GS.run;if(r&&r.ents){for(const e of r.ents)if(!e.dead&&e.hp<=0)e.dead=true;if(r.room&&!r.room.cleared&&r.ents.every(e=>e.dead||e.hp<=0))roomClear()}}}}
// curator + stats hooks
{const _rp=renderPanel;renderPanel=function(id){_rp(id);if(id=='curator'){const L=$('pList');const hdr=document.createElement('p');const n=Object.keys(SAVE.miniKills||{}).length;hdr.textContent='MINI-BOSSES: '+n+' / '+MINI_IDS.length+'  ·  KILLS: '+(SAVE.stats.mini||0);L.appendChild(hdr);
  for(const k of MINI_IDS){const kn=(SAVE.miniKills||{})[k],M=MINIS[k];const row=document.createElement('div');row.className='row info';const ic=document.createElement('canvas');const spr=k=='poly'?'mb_poly_lead_0':k=='totem'?'mb_totem_0':'mb_'+k+'_0';
   /* reuse existing row builder if present */ }
  // append using the same row() in scope? it's inside renderPanel. Fall back to simple lines:
  for(const k of MINI_IDS){const kn=(SAVE.miniKills||{})[k]||0,M=MINIS[k];const p=document.createElement('div');p.className='row info';p.innerHTML='<span>'+(kn?M.name:'??? (MINI)')+'</span><small>'+(kn?M.sub+' · BEATEN '+kn+'X':'NOT YET DEFEATED')+'</small><em>'+(kn?'★':'-')+'</em>';L.appendChild(p)}}
 if(id=='cat'){const box=$('pList').querySelector('.stats');if(box){const s=document.createElement('span');s.textContent='MINI-BOSSES';const v=document.createElement('span');v.textContent=String(SAVE.stats.mini||0);box.appendChild(s);box.appendChild(v)}}}}

// ---- v0.2 juice layer (cosmetic only: uses the FX rng, never touches gameplay state) ----
// muzzle flashes, projectile trails, hit sparks, squash on knockback, death pops, coin sparkles, damage numbers,
// door slam / rise animation, room-clear flash, glitch room transitions, hurt vignette.
GS.fx=[];GS.door={t:1,target:1};GS.clearFlash=0;GS.hurtFlash=0;
function fxAdd(o){o.life0=o.life;if(GS.fx.length<220)GS.fx.push(o);return o}
function fxSparks(x,y,ang,n,col='#fff7c0',sp=2.2){for(let i=0;i<n;i++){const a=ang+(FX()-.5)*1.6,v=sp*(.5+FX());fxAdd({k:'spark',x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,life:7+FX.int(5),col})}}
function fxCoin(x,y){fxAdd({k:'twinkle',x,y,life:14});for(let i=0;i<5;i++){const a=FX()*TAU;fxAdd({k:'spark',x,y,vx:Math.cos(a)*1.2,vy:Math.sin(a)*1.2-.4,life:10,col:'#ffd400'})}}
{const _fire=fire;fire=function(dx,dy){_fire(dx,dy);const P=GS.run.P;P.fireT=GS.t;fxAdd({k:'muzzle',x:P.x+dx*7,y:P.y-2+dy*7,life:4,col:HEROES[P.hero].col})}}
{const _dmg=damageEnemy;damageEnemy=function(e,dm,s){const hp0=e.hp;_dmg(e,dm,s);if(e.hp<hp0){e.sq=7;const a=s?Math.atan2(s.vy,s.vx)+Math.PI:FX()*TAU;
  fxSparks(s?s.x:e.x,s?s.y:e.y,a,s?4:2,s&&s.golden?'#ffd400':'#fff7c0');if(SAVE.set.nums)fxAdd({k:'num',x:e.x+(FX()-.5)*6,y:e.y-(e.boss?30:e.r+4),v:Math.max(1,Math.round(hp0-Math.max(0,e.hp))),life:28,col:e.boss&&e.st=='stun'?'#ffd400':'#ffffff'})}}}
{const _kill=killEnemy;killEnemy=function(e){const was=e.dead;_kill(e);if(!was&&e.dead&&!e.boss){fxAdd({k:'pop',x:e.x,y:e.y,name:enemyFrame(e),flip:e.face<0,life:12});
  fxAdd({k:'ring',x:e.x,y:e.y,r:e.r,life:12,col:e.champ?'#ffd400':'#ff2bd6'});const S=SPR[enemyFrame(e)];shake(1.5)}}}
{const _clear=roomClear;roomClear=function(){_clear();GS.clearFlash=16;GS.door={t:0,target:1,pop:8};const R=GS.run.room;for(const d in R.doors){const p=doorPos(d);fxSparks(p[0],p[1],FX()*TAU,6,'#ffd400',1.4)}}}
{const _enter=enterRoom;enterRoom=function(id,fromDir){_enter(id,fromDir);GS.fx=[];const R=GS.run.room;GS.door=R.cleared?{t:1,target:1}:{t:1,target:0,slam:1};
  if(fromDir&&SAVE.set.fx){GS.glitch=Math.max(GS.glitch,9);GS.ca=Math.max(GS.ca,6);GS.trans=14}}}
{const _hurt=hurtPlayer;hurtPlayer=function(n,src){const P=GS.run.P,h0=P.hp;_hurt(n,src);if(P.hp<h0)GS.hurtFlash=14}}
{const _die=playerDie;playerDie=function(){_die();const P=GS.run.P;const h=heroPose(P);fxAdd({k:'pop',x:P.x,y:P.y-3,name:h.name,flip:h.flip,life:20,big:1});fxAdd({k:'ring',x:P.x,y:P.y,r:6,life:20,col:'#ff2045'});
  burst(P.x,P.y,HERO_LOOK[P.hero].skull,24,2.4);burst(P.x,P.y,'#ff2045',14,1.8)}}
{const _bd=bossDefeated;bossDefeated=function(e){_bd(e);for(let i=0;i<6;i++)fxAdd({k:'boom',x:e.x+(FX()-.5)*40,y:e.y+(FX()-.5)*30,life:18+i*5,d:i*5});fxAdd({k:'ring',x:e.x,y:e.y,r:20,life:24,col:'#ffd400'});GS.clearFlash=22}}
const doorPos=d=>({n:[RPW/2,10],s:[RPW/2,RPH-10],w:[10,RPH/2],e:[RPW-10,RPH/2]})[d];
function fxStep(){if(GS.clearFlash>0)GS.clearFlash--;if(GS.hurtFlash>0)GS.hurtFlash--;if(GS.trans>0)GS.trans--;
 const D=GS.door;if(D&&!GS.slide){if(D.pop>0)D.pop--;else if(D.t<D.target){D.t=Math.min(D.target,D.t+.07)}else if(D.t>D.target){D.t=Math.max(D.target,D.t-.22);if(D.t==0&&D.slam&&GS.run){D.slam=0;shake(2.5);SFX.hit();
  const R=GS.run.room;for(const d in R.doors){const p=doorPos(d);for(let i=0;i<5;i++)fxAdd({k:'dust',x:p[0]+(FX()-.5)*16,y:p[1]+(FX()-.5)*6,vx:(FX()-.5)*.6,vy:(FX()-.5)*.6,life:22+FX.int(10)})}}}}
 for(const f of GS.fx){if(f.d>0){f.d--;continue}f.life--;if(f.vx!=null){f.x+=f.vx;f.y+=f.vy;f.vx*=.86;f.vy*=.86}if(f.k=='num')f.y-=.35;if(f.vz!=null){f.vz+=.16;f.z+=f.vz;if(f.z>0){f.z=0;f.vz*=-.4;f.vx*=.55;f.vy*=.55;if(Math.abs(f.vz)<.3)f.vz=0}if(f.life==1&&GS.run&&GS.mode=='play')stampDecal(f.k=='casing'?'casing':'shard',f.x,f.y,f.col)}}
 GS.kick[0]*=.6;GS.kick[1]*=.6;
 GS.fx=GS.fx.filter(f=>f.life>0);
 const run=GS.run;if(run&&GS.mode=='play'){for(const s of run.shots){(s.tr||(s.tr=[])).push(s.x,s.y);if(s.tr.length>8)s.tr.splice(0,2)}for(const e of run.ents)if(e.sq>0)e.sq--}
 if(GS.hub&&GS.mode=='hub')hubAmbient()}

// ---- v0.4.1 guns: visible held firearm per hero / weapon, aim-rotated, muzzle-spawned shots, recoil + flash ----
function gunAngle(P){const ax=P.aim?P.aim[0]:(P.face||1),ay=P.aim?P.aim[1]:0;const m=Math.hypot(ax,ay);return Math.atan2(ay,m<.05?(P.face||1):ax)}
function gunHand(P){const a=gunAngle(P);return[P.x+Math.cos(a)*3.4,P.y-1.6+Math.sin(a)*2.2]}
function muzzleOf(P){const G=gunOf(P),a=gunAngle(P),kick=P.gunKick||0,[hx,hy]=gunHand(P),flip=Math.cos(a)<0;
 let lx=G.mx-G.gx-kick,ly=G.my-G.gy;if(flip)ly=-ly;return[hx+Math.cos(a)*lx-Math.sin(a)*ly,hy+Math.sin(a)*lx+Math.cos(a)*ly]}
{const _mk=mkShot;mkShot=function(a,mul,golden,col){const s=_mk(a,mul,golden,col),P=GS.run&&GS.run.P;if(P&&!(P.roll&&!P.roll.slide)){const[mx,my]=muzzleOf(P);s.x=mx+Math.cos(a)*1.2;s.y=my+Math.sin(a)*1.2}return s}}
{const _fire=fire;fire=function(dx,dy){const P=GS.run&&GS.run.P;if(P){P.aim=[dx,dy];P.gunKick=3.4}_fire(dx,dy);
 if(P){const[mx,my]=muzzleOf(P);for(let i=GS.fx.length-1;i>=0;i--){const f=GS.fx[i];if(f.k=='muzzle'&&f.life>=3){f.x=mx;f.y=my;break}}}}}
{const _ra=readAim;readAim=function(){const a=_ra();if(a&&GS.run&&GS.run.P&&Math.abs(a.x)+Math.abs(a.y)>.05){const m=Math.hypot(a.x,a.y)||1;GS.run.P.aim=[a.x/m,a.y/m]}return a}}
{const _up=updatePlayer;updatePlayer=function(){const P=GS.run&&GS.run.P;if(P&&P.gunKick>0){P.gunKick*=.62;if(P.gunKick<.12)P.gunKick=0}_up()}}

// ---- v0.6 atmosphere + combat weight: smoke, hit-stop, casings, decals, lights, beefier SFX ----
function v6Smoke(x,y,opt){opt=opt||{};if(!v6Can(opt.k||'smoke'))return;const k=opt.k||'smoke';
 const n=opt.n==null?1:opt.n,life=opt.life||50+FX.int(30),col=opt.col||'#b9b2a2',sp=opt.sp||.35;
 for(let i=0;i<n;i++){if(!v6Can(k))break;fxAdd({k,x:x+(FX()-.5)*(opt.spread||6),y:y+(FX()-.5)*(opt.spread||3),
  vx:(opt.vx||0)+(FX()-.5)*sp,vy:(opt.vy==null?-.25:opt.vy)+(FX()-.5)*sp*.5,life:life+FX.int(16),col,s:(opt.s||2)+FX()*1.5,z:opt.z||0})}}
function v6Ember(x,y,n=4){for(let i=0;i<n;i++){if(!v6Can('ember'))break;fxAdd({k:'ember',x:x+(FX()-.5)*8,y:y+(FX()-.5)*4,vx:(FX()-.5)*.6,vy:-.4-FX()*.8,life:28+FX.int(24),col:FX()<.5?'#ff8a00':'#ffd400',s:1+FX()})} }
function v6FogTick(R){if(!R||!fxHi()&&v6Count(['fog'])>=v6Cap('fog'))return;const want=v6Cap('fog'),have=v6Count(['fog']);
 if(have>=want)return;if(GS.t%3)return;const col=FOG_COL[R.theme|| (GS.run&&GS.run.floor)||'hub']||'#6a5a40';
 v6Smoke(TILE+8+FX()*(RPW-32),RPH-18-FX()*8,{k:'fog',n:1,life:90+FX.int(50),col,sp:.15,vy:-.08,s:3+FX()*3,spread:20})}
function v6VentTick(R){if(!R||!R.vents)return;for(const v of R.vents){if(GS.t% (fxHi()?4:10))continue;
  v6Smoke(v.x,v.y,{k:'smoke',n:fxHi()?2:1,life:v.k=='chimney'?70:40,col:v.k=='chimney'?'#8a8494':'#c8c0b0',vy:v.k=='chimney'?-.45:-.3,s:v.k=='chimney'?2.4:1.6,sp:.2})}}
function v6BurnTick(){const run=GS.run;if(!run)return;
 for(const e of run.ents){if(e.dead)continue;if(e.burn&&fxHi()&&GS.t%5==0)v6Smoke(e.x,e.y-4,{n:1,life:30,col:'#8a8494',vy:-.35,s:1.8});
  if((e.boss||e.mini)&&e.st=='intro'&&GS.t%4==0)v6Smoke(e.x,e.y+8,{n:fxHi()?3:1,life:50,col:'#5a5048',vy:-.2,spread:18,s:3})}
 for(const p of liveProps()){if(p.dead)continue;if((p.k=='barrel'||p.k=='bkeg'||p.k=='batt')&&p.fuse&&GS.t%4==0){v6Smoke(p.px,p.py-4,{n:1,life:28,col:'#6a6058',vy:-.4});if(fxHi())v6Ember(p.px,p.py-2,1)}}}
function v6ShotTrails(){const run=GS.run;if(!run||!fxHi())return;
 for(const s of run.shots){if(!(s.bomb||s.toast||s.bagel||s.rocket||s.special))continue;if(GS.t%2)continue;v6Smoke(s.x,s.y,{n:1,life:18,col:'#9a9488',vy:-.05,sp:.15,s:1.4,spread:2})}}
function v6Motes(R){if(!R||!fxHi()||GS.t%6)return;const lights=R.lights||[];if(!lights.length)return;
 const L=lights[GS.t%lights.length];v6Smoke(L.x+(FX()-.5)*10,L.y+6+FX()*16,{k:'mote',n:1,life:70,col:'#e8dcc0',vy:-.12,sp:.08,s:.8,spread:4})}
function v6BossSmoke(x,y){v6Smoke(x,y+10,{n:fxHi()?18:6,life:70,col:'#6a6460',vy:-.3,spread:22,s:3.5,sp:.5});v6Ember(x,y,fxHi()?10:3)}
function v6CullCasings(){const cap=v6Cap('casing'),cs=[];for(const f of GS.fx)if(f.k=='casing')cs.push(f);
 if(cs.length<=cap)return;cs.sort((a,b)=>a.life-b.life);for(let i=0;i<cs.length-cap;i++){const f=cs[i];if(GS.run&&GS.mode=='play')stampDecal('casing',f.x,f.y,f.col);f.life=0}}
function v6WatchFps(){if(CR&&CR._noAutoFx)return;if(!SAVE.set||SAVE.set.fxq===0)return;if(GS.mode!='play'&&GS.mode!='hub')return;
 if(PERF.n<60)return;const n=Math.min(PERF.n,90);let s=0,c=0;for(let i=0;i<n;i++){const iv=PERF.iv[(PERF.i-1-i+600)%600];if(iv>0){s+=iv;c++}}
 const fps=1000/(s/Math.max(1,c));if(fps<52){GS.v6slow=(GS.v6slow||0)+1}else GS.v6slow=0;
 if(GS.v6slow>90&&SAVE.set.fxq){SAVE.set.fxq=0;save();GS.v6autoLow=1;if(typeof banner==='function')banner('EFFECTS: LOW','AUTO — PERFORMANCE', '#ff8a00',90)}}
function v6ForceLow(){SAVE.set.fxq=0;GS.v6autoLow=1}
function v6ForceHigh(){SAVE.set.fxq=1;GS.v6autoLow=0;GS.v6slow=0}

// wrap fire / weapons: muzzle smoke, shake per weapon, longer casings
const V6_SHAKE={toastgun:4.2,beam:1.4,crumbler:3.6,bagel:2.6};
{const _fire=fire;fire=function(dx,dy){_fire(dx,dy);if(!GS.run)return;const P=GS.run.P;const w=P.wpn,n=fxHi()?(w?4:3):1;
 v6Smoke(P.x+dx*7,P.y-2+dy*7,{n,life:w?26:22,col:'#c8c0b4',vy:-.18,sp:.28,s:w?1.8:1.6,spread:w?4:3});shake(V6_SHAKE[w]||1.6)}}
{const _cas=casing;casing=function(P,dx,dy,n=1){_cas(P,dx,dy,n);for(const f of GS.fx)if(f.k=='casing'&&f.life0<80){f.life=140+FX.int(80);f.life0=f.life}v6CullCasings()}}

// explode: lingering smoke, embers, bigger debris, scorch
{const _ex=explode;explode=function(x,y,r,dmg,src){_ex(x,y,r,dmg,src);v6Smoke(x,y,{n:fxHi()?14:4,life:80,col:'#7a746c',vy:-.25,spread:r*.5||12,s:3,sp:.45});v6Ember(x,y,fxHi()?12:3);
  stampDecal('scorch',x+(FX()-.5)*6,y+(FX()-.5)*4,'#000');if(fxHi())stampDecal('scorch',x+3,y+2,'#000');
  const bits=fxHi()?10:3;for(let i=0;i<bits;i++){if(GS.fx.length>=v6Cap('fx'))break;fxAdd({k:'debris',x:x+(FX()-.5)*8,y:y+(FX()-.5)*4,vx:(FX()-.5)*2.4,vy:-1-FX()*1.6,vz:-1.2-FX(),z:-1,life:50+FX.int(30),col:FX()<.5?'#5c6570':'#3a2a14',s:1.5+FX()*2})}
  shake(src=='barrel'?11:7);hitstop(src=='barrel'?5:4)}}

// heavier hits + kill juice
{const _de=damageEnemy;damageEnemy=function(e,dm,s){_de(e,dm,s);if(!e)return;e.flash=Math.max(e.flash||0,8);e.sq=Math.max(e.sq||0,9);
  if(s&&!e.boss){const m=Math.hypot(s.vx||0,s.vy||0)||1;e.vx=(e.vx||0)+s.vx/m*0.45;e.vy=(e.vy||0)+s.vy/m*0.45;e._kb=1}
  if(dm>=5|| (s&&(s.bomb||s.toast))){hitstop(Math.max(GS.hitstop||0,4));shake(3)} }}
{const _ke=killEnemy;killEnemy=function(e){const was=e&&e.dead;_ke(e);if(!e||was||!e.dead)return;
  hitstop(e.boss?8:e.mini?6:4);shake(e.boss?10:e.mini?6:2.5);
  const col=e.mini?'#e8dcc0':(e.champ?'#ffd400':'#ddd4bc');
  burst(e.x,e.y,col,e.boss?28:14,e.boss?3:2);
  burst(e.x,e.y,'#e0a050',e.boss?16:8,1.8);
  if(fxHi()){v6Smoke(e.x,e.y,{n:6,life:40,col:'#8a8494',vy:-.2,s:2});for(let i=0;i<6;i++)fxAdd({k:'debris',x:e.x,y:e.y,vx:(FX()-.5)*2,vy:-.8-FX(),vz:-1,z:-1,life:40,col:'#ddd4bc',s:1.2,bone:1})}}}
{const _pd=playerDie;playerDie=function(){_pd();const P=GS.run&&GS.run.P;if(!P)return;burst(P.x,P.y,'#e8dcc0',18,2.2);burst(P.x,P.y,'#e0a050',12,1.8);v6Smoke(P.x,P.y,{n:8,life:50,col:'#8a8494'})}}

// intro smoke for minis / bosses
{if(typeof spawnMini==='function'){const _sm=spawnMini;spawnMini=function(){const e=_sm.apply(this,arguments);if(e)v6BossSmoke(e.x,e.y);return e}}}
{if(typeof makeBoss==='function'){const _mb=makeBoss;makeBoss=function(){const e=_mb.apply(this,arguments);if(e){e._v6smoke=1;v6BossSmoke(e.x,e.y)}return e}}}

// step hook: fog, vents, trails, motes, burns, fps (fps watched from frame)
{const _fx=fxStep;fxStep=function(){_fx();const R=(GS.run&&GS.run.room)||(GS.hub&&GS.hub.room);if(!R)return;if(GS.mode=='play'||GS.mode=='hub'){v6FogTick(R);v6VentTick(R);v6Motes(R)}if(GS.mode=='play'){v6BurnTick();v6ShotTrails();v6CullCasings()}
 // debris gravity (reuse casing physics already in fxStep for vz)
}}

// beefier low-end on shots + explosions (synth)
{const _sh=SFX.shoot;SFX.shoot=function(p=1){_sh(p);const t=now();if(!t)return;osc('sine',62*p,t,.16,.07,AU.sfx,28*p);osc('triangle',90*p,t,.1,.03,AU.sfx,40*p)}}
{const _bm=SFX.boom;SFX.boom=function(v=1){_bm(v);const t=now();if(!t)return;osc('sine',42,t,.7,.26*v,AU.sfx,16);osc('sine',64,t,.4,.12*v,AU.sfx,20);nz(t,.35,.12*v,AU.sfx,'lowpass',280)}}

// settings: EFFECTS HIGH/LOW
{const _bs=buildSettings;buildSettings=function(box){_bs(box);const S=SAVE.set;if(S.fxq==null)S.fxq=1;
  const d=document.createElement('div');d.className='set';d.innerHTML='<span>EFFECTS</span>';
  const b=document.createElement('button');const upd=()=>b.textContent=S.fxq?'HIGH':'LOW';upd();
  b.onclick=()=>{S.fxq=S.fxq?0:1;upd();save()};d.appendChild(b);box.appendChild(d)}}


{const _bn=banner;banner=function(title,sub,col,dur,opt){const keep=!!(opt&&opt.keep)||title==='SUPER SECRET';
  if(GS.banner&&GS.banner.keep&&GS.banner.t<=GS.banner.dur&&!keep)return;
  _bn(title,sub,col,dur);if(GS.banner)GS.banner.keep=keep}}
// ---- v0.7 gameplay: camera, sized collision, bombs/keys, crumble pits, deals, crumbs, specials ----
function v7CamWant(R,P){const S=Rsz(R);let z=1;
 const phone=(typeof CW==='number'&&(CW<=900||CH<=500||CW/CH>2.05||CH/CW>2.05));
 if(S.pw>RPW+4||S.ph>RPH+4){if(S.bw>=2&&S.bh>=2)z=phone?.78:.88;else if(S.bw>=2||S.bh>=2)z=phone?.9:.96}
 const vw=RPW/z,vh=RPH/z;const maxX=Math.max(0,S.pw-vw),maxY=Math.max(0,S.ph-vh);
 return{x:clamp((P&&P.x||S.pw/2)-vw/2,0,maxX),y:clamp((P&&P.y||S.ph/2)-vh/2,0,maxY),z}}
function v7TickCam(R,P){const want=v7CamWant(R,P);if(!GS.cam)GS.cam={x:want.x,y:want.y,z:want.z};
 GS.cam.x=lerp(GS.cam.x,want.x,.14);GS.cam.y=lerp(GS.cam.y,want.y,.14);GS.cam.z=lerp(GS.cam.z,want.z,.1);return GS.cam}
function worldFromMouse(mx,my){const cam=GS.cam||{x:0,y:0,z:1};return{x:cam.x+(mx-ROOMX)/cam.z,y:cam.y+(my-ROOMY)/cam.z}}
function v7SolidAt(tx,ty,forPlayer){const run=GS.run,R=run?run.room:GS.hub&&GS.hub.room;if(!R)return true;
 const S=Rsz(R);if(tx<0||ty<0||tx>=S.rw||ty>=S.rh)return true;
 if(tx==0||ty==0||tx==S.rw-1||ty==S.rh-1){
  for(const t of doorTiles(R)){const wx=t.d=='w'?0:t.d=='e'?S.rw-1:t.x+1,wy=t.d=='n'?0:t.d=='s'?S.rh-1:t.y+1;
   if(tx==wx&&ty==wy){if(t.secret){return!(R.secretOpen&&R.secretOpen[t.d]&&R.cleared&&forPlayer)}
    return!(R.cleared&&forPlayer)}}
  if(R.hubGate&&ty==0&&forPlayer)return false;return true}
 const fx=tx-1,fy=ty-1;if(v7MissingTile(R,fx,fy))return true;
 const g=R.sgrid||R.grid7||R.grid;if(!g)return false;const w=R.grid7?S.gw:13;return!!g[fy*w+fx]}
{const _sa=solidAt;solidAt=function(tx,ty,forPlayer){const R=(GS.run&&GS.run.room)||(GS.hub&&GS.hub.room);if(!v7Sized(R))return _sa(tx,ty,forPlayer);return v7SolidAt(tx,ty,forPlayer)}}
{const _mb=moveBody;moveBody=function(o,dx,dy,forPlayer,fly){if(!fly)return _mb(o,dx,dy,forPlayer,fly);
 const R=(GS.run&&GS.run.room)||(GS.hub&&GS.hub.room);if(!v7Sized(R))return _mb(o,dx,dy,forPlayer,fly);
 const S=Rsz(R);let hitX=false,hitY=false;const chk=(x,y)=>x-o.r<TILE||x+o.r>S.pw-TILE||y-o.r<TILE||y+o.r>S.ph-TILE;
 if(dx){if(!chk(o.x+dx,o.y))o.x+=dx;else hitX=true}if(dy){if(!chk(o.x,o.y+dy))o.y+=dy;else hitY=true}return hitX||hitY}}
{const _ff=flowField;flowField=function(){const run=GS.run,R=run&&run.room;if(!v7Sized(R))return _ff();
 const S=Rsz(R),P=run.P,f=new Int16Array(S.n).fill(999);const px=clamp(Math.floor(P.x/TILE)-1,0,S.gw-1),py=clamp(Math.floor(P.y/TILE)-1,0,S.gh-1);
 const g=v7WalkGrid(R);f[py*S.gw+px]=0;const q=[[px,py]];while(q.length){const[x,y]=q.shift();for(const[dx,dy]of Object.values(DIRS)){const nx=x+dx,ny=y+dy;if(!inFloor(R,nx,ny)||v7MissingTile(R,nx,ny))continue;const i=ny*S.gw+nx;if(g[i]||f[i]<=f[y*S.gw+x]+1)continue;f[i]=f[y*S.gw+x]+1;q.push([nx,ny])}}run.flow=f;run._flowW=S.gw;run._flowH=S.gh}}
{const _fd=flowDir;flowDir=function(e){const run=GS.run,R=run&&run.room;if(!v7Sized(R)||!run.flow||run._flowW==null)return _fd(e);
 const S=Rsz(R),P=run.P,f=run.flow,tx=Math.floor(e.x/TILE)-1,ty=Math.floor(e.y/TILE)-1;
 if(tx<0||ty<0||tx>=S.gw||ty>=S.gh||f[ty*S.gw+tx]<=1||los(e.x,e.y,P.x,P.y)){const a=Math.atan2(P.y-e.y,P.x-e.x);return[Math.cos(a),Math.sin(a)]}
 const g=R.wgrid||v7WalkGrid(R);let best=null,bv=f[ty*S.gw+tx];for(const[dx,dy]of[[0,-1],[0,1],[-1,0],[1,0],[1,1],[1,-1],[-1,1],[-1,-1]]){const nx=tx+dx,ny=ty+dy;if(!inFloor(R,nx,ny)||v7MissingTile(R,nx,ny))continue;
  if(dx&&dy&&(g[ty*S.gw+nx]||g[ny*S.gw+tx]))continue;const v=f[ny*S.gw+nx];if(v<bv){bv=v;best=[dx,dy]}}
 if(!best)return[0,0];const cx2=(tx+best[0]+1)*TILE+8,cy2=(ty+best[1]+1)*TILE+8,a=Math.atan2(cy2-e.y,cx2-e.x);return[Math.cos(a),Math.sin(a)]}}
{const _pc=pitCell;pitCell=function(tx,ty){const R=GS.run&&GS.run.room;if(!R||!R.pits)return false;if(!v7Sized(R)&&!(R.pits.length>91)&&!R.bridges&&!(R.pits&&R.pits.length==91&&Array.prototype.some.call(R.pits,v=>v>1))){
  if(tx<0||ty<0||tx>12||ty>6)return false;return _pc(tx,ty)}
 const S=Rsz(R);if(tx<0||ty<0||tx>=S.gw||ty>=S.gh)return false;return!!v7PitVal(R,tx,ty)}}
{const _nf=nearestFloor;nearestFloor=function(x,y){const R=GS.run&&GS.run.room;if(!v7Sized(R))return _nf(x,y);
 const S=Rsz(R),tx=Math.floor(x/TILE),ty=Math.floor(y/TILE);let best=null,bd=1e9;
 for(let r=1;r<=16;r++)for(let i=0;i<16;i++){const a=i*TAU/16,nx=Math.round(tx+Math.cos(a)*r),ny=Math.round(ty+Math.sin(a)*r);
  if(nx<1||ny<1||nx>=S.rw-1||ny>=S.rh-1)continue;if(solidAt(nx,ny,true)||pitCell(nx-1,ny-1))continue;const d=Math.hypot(nx*TILE+8-x,ny*TILE+8-y);if(d<bd){bd=d;best=[nx*TILE+8,ny*TILE+8]}}
 return best||[clamp(x,TILE+8,S.pw-TILE-8),clamp(y,TILE+8,S.ph-TILE-8)]}}
{const _ra=roomAt;roomAt=function(gx,gy){const F=GS.run&&GS.run.F;if(!F)return _ra(gx,gy);return F.rooms.find(r=>roomHasCell(r,gx,gy))}}
{const _sh=secretHit;secretHit=function(x,y){const R=GS.run&&GS.run.room;if(!v7Sized(R))return _sh(x,y);
 const tx=Math.floor(x/TILE),ty=Math.floor(y/TILE),S=Rsz(R);
 for(const t of doorTiles(R)){if(!t.secret||R.secretOpen[t.d])continue;
  const wx=t.d=='w'?0:t.d=='e'?S.rw-1:t.x+1,wy=t.d=='n'?0:t.d=='s'?S.rh-1:t.y+1;
  if(Math.abs(tx-wx)+Math.abs(ty-wy)>1)continue;
  R.crack[t.d]=(R.crack[t.d]||0)+1;burst(x,y,R.super||(GS.run.F.rooms[t.to]&&GS.run.F.rooms[t.to].super)?'#00f0ff':'#ff2bd6',5);
  const need=(GS.run.F.rooms[t.to]&&GS.run.F.rooms[t.to].super)||R.super?4:3;
  if(R.crack[t.d]>=need){R.secretOpen[t.d]=true;const o=GS.run.F.rooms[t.to];if(o){o.secretOpen[OPP[t.d]]=true;o.seen=true}SFX.secret();shake(6);GS.glitch=12;banner(o&&o.super?'SUPER SECRET':'A WALL CRUMBLES',o&&o.super?'THE HIDDEN SLICE.':'SOMETHING IS BEHIND IT','#ff2bd6',80)}}
 }}
{const _np=newPlayer;newPlayer=function(h){const P=_np(h);P.keys=P.keys||1;P.bombs=P.bombs||1;P.crumbs=P.crumbs||0;P.crumbKnow=P.crumbKnow||{};P.toastLord=P.toastLord||0;P.vuln=P.vuln||0;return P}}
{const _gi=giveItem;giveItem=function(P,id,silent){const r=_gi(P,id,silent);v7CheckToast(P,silent);return r}}
function v7CheckToast(P,silent){if(!P||P.toastLord)return;if(TOAST_SET.every(k=>P.items[k])){P.toastLord=1;P.dmg+=.6;P.spd+=.08;P.maxhp+=1;P.hp=Math.min(P.maxhp,P.hp+1);
  if(!silent){banner('TOAST LORD','THREE TOAST ITEMS. YOU GLOW.','#ffd400',140);SFX.glitch();GS.glitch=20;GS.ca=14}}}
function useBomb(){const run=GS.run,P=run&&run.P;if(!run||!P||P.bombs<=0||GS.mode!='play')return false;
 if(P._bombCd>0)return false;P.bombs--;P._bombCd=20;const b={x:P.x,y:P.y,t:90,r:28};(run.v7bombs=run.v7bombs||[]).push(b);SFX.item?SFX.item():0;floatText(P.x,P.y-12,'BOMB','#ff8a00');return true}
function useCrumb(){const run=GS.run,P=run&&run.P;if(!run||!P||!(P.crumbs>0))return false;P.crumbs--;
 const known=SAVE.crumbKnow||(SAVE.crumbKnow={});
 let id=P._nextCrumb;if(!id){id=CRUMB_FX[Math.floor(FX()*CRUMB_FX.length)].id;P._nextCrumb=null}
 const fx=CRUMB_FX.find(c=>c.id==id)||CRUMB_FX[0];const first=!known[id];known[id]=1;try{save()}catch(e){}
 fx.fx(P);banner(first?('???  '+fx.name):fx.name,fx.d,first?'#00f0ff':'#f6d36b',90);SFX.item();return true}
function v7TickBombs(){const run=GS.run;if(!run||!run.v7bombs)return;const P=run.P;
 for(const b of run.v7bombs){b.t--;if(b.t==0){explode(b.x,b.y,b.r,P.dmg*2.6,'bomb');v7BombSecrets(b.x,b.y);v7BombRocks(b.x,b.y,b.r)}}
 run.v7bombs=run.v7bombs.filter(b=>b.t>0)}
function v7BombSecrets(x,y){const R=GS.run&&GS.run.room;if(!R)return;const S=Rsz(R);
 for(const t of doorTiles(R)){if(!t.secret||R.secretOpen[t.d])continue;
  const px=t.d=='w'?8:t.d=='e'?S.pw-8:(t.x+1)*TILE+8,py=t.d=='n'?8:t.d=='s'?S.ph-8:(t.y+1)*TILE+8;
  if(Math.hypot(x-px,y-py)<40){R.crack[t.d]=99;secretHit(px,py)}}}
function v7BombRocks(x,y,r){for(const p of liveProps()){if((p.k=='rock'||p.k=='tinted')&&!p.dead&&Math.hypot(p.px-x,p.py-y)<r+6)breakProp(p)}}
{const _bp=breakProp;breakProp=function(p){_bp(p);if(p&&(p.k=='tinted'||p.k=='rock')&&GS.run){const drop=p.k=='tinted'?(FX()<.45?'key':FX()<.7?'bomb':'heart'):(FX()<.3?'coin':null);
  if(drop=='key')GS.run.picks.push({t:'key',v:1,x:p.px,y:p.py,cool:20});
  else if(drop=='bomb')GS.run.picks.push({t:'bomb',v:1,x:p.px,y:p.py,cool:20});
  else if(drop=='heart')GS.run.picks.push({t:'heart',v:1,x:p.px,y:p.py,cool:20});
  else if(drop=='coin')GS.run.picks.push({t:'coin',v:1+FX.int(2),x:p.px,y:p.py,cool:20})}}}
{const _er=enterRoom;enterRoom=function(id,fromDir){_er(id,fromDir);const run=GS.run;if(!run)return;const R=run.room,P=run.P,S=Rsz(R);
  if(!R.bg||(v7Sized(R)&& (R.bg.width!=S.pw*HD||R.bg.height!=S.ph*HD))){R.bg=bakeRoom(R,R.theme||run.floor);GS.roomBg=R.bg}
  if(fromDir&&v7Sized(R)){const d=OPP[fromDir],t=doorTileAt(R,d,P.x);if(t){P.x=(t.x+1)*TILE+8;P.y=(t.y+1)*TILE+8;const[dx,dy]=DIRS[d];P.x-=dx*4;P.y-=dy*4}}
  {const S=Rsz(R);if(P.x<TILE+8||P.y<TILE+8||P.x>S.pw-TILE-8||P.y>S.ph-TILE-8){P.x=(R.center[0]+1)*TILE+8;P.y=(R.center[1]+1)*TILE+8}}
  const want=v7CamWant(R,P);GS.cam={x:want.x,y:want.y,z:want.z};
  if(R.kind=='curse'&&!R._taxed){R._taxed=1;if(!P.god&&P.hp>1){P.hp=Math.max(1,P.hp-2);P.inv=50;banner('CURSE ROOM','IT BITES. THE LOOT IS BETTER.','#ff2bd6',90);SFX.hurt()}}
  if(R.kind=='shrine'&&!R._hello){R._hello=1;banner('CRUMB SHRINE','PAY A HEART, TAKE A GIFT.','#ff8a00',80)}
  if(R.kind=='arcade'&&!R._hello){R._hello=1;banner('TOAST-O-MATIC','GOLD ONLY. NO REAL MONEY.','#ffd400',80)}
  if(R.kind=='challenge'&&!R.cleared){R.wave=R.wave||0;if(!R._hello){R._hello=1;banner('CHALLENGE ROOM','SURVIVE THE WAVES.','#ff2045',80);R.alarmed=1}}
  if(R.kind=='secret'&&R.super&&R.found){banner('SUPER SECRET','THE HIDDEN SLICE.','#00f0ff',80,{keep:1})}
 }}
{const _aim=readAim;readAim=function(){const a=_aim();if(!a||a.src!='mouse'||!GS.run)return a;const P=GS.run.P,w=worldFromMouse(MOUSE.x,MOUSE.y);const mx=w.x-P.x,my=w.y-P.y,m=Math.hypot(mx,my)||1;return{x:mx/m,y:my/m,src:'mouse'}}}
{const _up=updatePlayer;updatePlayer=function(){const run=GS.run;if(run&&run.P){if(run.P._bombCd>0)run.P._bombCd--;if(pressed('c')||TOUCH.bomb>0){TOUCH.bomb=0;useBomb()}if(pressed('x')||pressed('g')||TOUCH.crumb>0){TOUCH.crumb=0;useCrumb()}}
  const R0=run&&run.room;let stash=null;if(R0&&v7Sized(R0)){stash=[R0.doors,R0.secretDoors];R0._v7doors=R0.doors;R0._v7secret=R0.secretDoors;R0.doors={};R0.secretDoors={}}
  _up();if(stash&&R0){R0.doors=stash[0];R0.secretDoors=stash[1];delete R0._v7doors;delete R0._v7secret}
  if(!run||run!==GS.run)return;const R=run.room,P=run.P,S=Rsz(R);
  if(v7Sized(R)){ // door magnet + exit using real door tiles
   for(const t of doorTiles(R)){const open=(!t.secret||R.secretOpen[t.d])&&R.cleared;if(!open)continue;const[dx,dy]=DIRS[t.d];
    const dxp=(t.x+1)*TILE+8,dyp=(t.y+1)*TILE+8;
    if(dx==0&&Math.sign((P.vy||0)||0)==dy&&Math.abs(P.x-dxp)<14&&Math.abs(P.y-(dy<0?TILE:S.ph-TILE))<20)P.x=lerp(P.x,dxp,.15);
    if(dy==0&&Math.sign((P.vx||0)||0)==dx&&Math.abs(P.y-dyp)<14&&Math.abs(P.x-(dx<0?TILE:S.pw-TILE))<20)P.y=lerp(P.y,dyp,.15)}
   const out=P.y<TILE-2?'n':P.y>S.ph-TILE+2?'s':P.x<TILE-2?'w':P.x>S.pw-TILE+2?'e':null;
   if(out){const t=doorTileAt(R,out,P.x);const to=t&&t.to!=null?t.to:doorTo(R,out);if(to!=null){SFX.door();enterRoom(to,out)}}}
  v7TickCam(R,P);v7TickCrumble(R,P);v7TickBridges(R);v7TickShrine(R,P);v7TickSlot(R,P);v7TickChallenge(R)}}
function v7TickCrumble(R,P){if(!R||!R.pits||!P||P.hover)return;const S=Rsz(R),tx=Math.floor(P.x/TILE)-1,ty=Math.floor(P.y/TILE)-1;
 if(!inFloor(R,tx,ty))return;const i=ty*S.gw+tx;if(R.pits[i]==2){R._crumbleT=R._crumbleT||{};R._crumbleT[i]=(R._crumbleT[i]||0)+1;
  if(R._crumbleT[i]>28){R.pits[i]=1;burst((tx+1)*TILE+8,(ty+1)*TILE+8,'#8a8494',10);SFX.pit&&SFX.pit();if(typeof v5BuildWalk=='function')v5BuildWalk(R);runFlow(R)}}
 else if(R._crumbleT){for(const k in R._crumbleT)if(+k!==i)R._crumbleT[k]=Math.max(0,R._crumbleT[k]-2)}}
function runFlow(R){if(GS.run)GS.run.flowT=0}
function v7TickBridges(R){if(!R||!R.bridges)return;for(const b of R.bridges){b.t++;if(b.t>=b.period){b.t=0;b.on=b.on?0:1;if(typeof v5BuildWalk=='function')v5BuildWalk(R);runFlow(R)}}}
function v7TickShrine(R,P){if(!R||R.kind!='shrine'||!P||(R.shrineUses||0)<=0)return;
 if(Math.hypot(P.x-(R.center[0]+1)*TILE-8,P.y-(R.center[1]+1)*TILE-8)<14&&!R._shrineCool){
  if(P.hp<=2&&!P.god){if(!R._shrineNope){floatText(P.x,P.y-12,'TOO TOASTY','#ff2045');R._shrineNope=1}return}
  if(!P.god){P.hp=Math.max(1,P.hp-2);P.inv=40}R.shrineUses--;R._shrineCool=80;
  const id=FX.pick(BASE_POOL.filter(k=>!P.items[k]).concat(['crust','butter']));
  GS.run.picks.push({t:'item',id,x:P.x+16,y:P.y,ped:1,cool:20});banner('THE SHRINE ACCEPTS','A HEART FOR A GIFT.','#ff8a00',80);SFX.item()}
 if(R._shrineCool>0)R._shrineCool--;if(R._shrineCool==0)R._shrineNope=0}
function v7TickSlot(R,P){if(!R||R.kind!='arcade'||!P)return;const slot=(GS.run.picks||[]).find(p=>p.t=='slot'&&!p.dead);if(!slot)return;
 if(Math.hypot(P.x-slot.x,P.y-slot.y)<12&&!slot.cool){if(P.gold<5){if(!slot.near){floatText(slot.x,slot.y-16,'5 GOLD','#ff2045');slot.near=true}return}
  P.gold-=5;slot.cool=50;const r=FX();if(r<.28){const id=FX.pick(['crust','butter','rock','blankey']);GS.run.picks.push({t:'item',id,x:slot.x+18,y:slot.y,cool:20});banner('TOAST-O-MATIC','A PRIZE!','#ffd400',70)}
  else if(r<.5){P.gold+=10;floatText(slot.x,slot.y-12,'JACKPOT +10','#ffd400')}
  else if(r<.7){P.bombs=(P.bombs||0)+1;P.keys=(P.keys||0)+1;floatText(slot.x,slot.y-12,'KEYS & BOMBS','#48e070')}
  else if(r<.85){floatText(slot.x,slot.y-12,'STALE','#8a8494')}
  else{if(!P.god&&P.hp>1){P.hp--;P.inv=40;floatText(slot.x,slot.y-12,'BURNT!','#ff2045');SFX.hurt()}}
  SFX.coin&&SFX.coin()}if(slot.cool>0)slot.cool--;if(Math.hypot(P.x-slot.x,P.y-slot.y)>16)slot.near=false}
function v7TickChallenge(R){const run=GS.run;if(!R||R.kind!='challenge'||R.cleared||!run)return;
 if(!R.wave){R.wave=1;v7SpawnWave(R,1)}
 if(!run.ents.some(e=>!e.dead)&&R.wave>0&&R.wave< (R.waves||3)&&!R._waveCool){R._waveCool=50}
 if(R._waveCool>0){R._waveCool--;if(R._waveCool==0){R.wave++;v7SpawnWave(R,R.wave)}}
 if(R.wave>=(R.waves||3)&&!run.ents.some(e=>!e.dead)&&!R._rew){R._rew=1;const id=FX.pick(BASE_POOL);run.picks.push({t:'item',id,x:(R.center[0]+1)*TILE+8,y:(R.center[1]+1)*TILE+8,ped:1});run.picks.push({t:'chest',lock:0,x:(R.center[0]+1)*TILE+24,y:(R.center[1]+1)*TILE+8})}}
function v7SpawnWave(R,n){const pack=['glitchling','nugget','slop','watcher','ragetoaster','burntend','staticskull'];const c=2+n;const S=Rsz(R);
 for(let i=0;i<c;i++){const x=2+(((i*5+3)%Math.max(2,S.gw-4))),y=2+(((i*3+1)%Math.max(2,S.gh-4)));
  if(v7MissingTile(R,x,y)||v7PitVal(R,x,y))continue;spawnEnemy(pack[i%pack.length],(x+1)*TILE+8,(y+1)*TILE+8,n>=3&&i==0)}}
{const _upk=updatePicks;updatePicks=function(){const run=GS.run,P=run&&run.P;if(P&&run){for(const p of run.picks){if(p.dead||p.cool>0)continue;const d=Math.hypot(P.x-p.x,P.y-p.y);if(d>(p.ped?10:8))continue;
  if(p.t=='key'){P.keys=(P.keys||0)+(p.v||1);SFX.coin();p.dead=true;floatText(p.x,p.y-8,'+KEY','#ffd400')}
  else if(p.t=='bomb'&&p.t){P.bombs=(P.bombs||0)+(p.v||1);SFX.coin();p.dead=true;floatText(p.x,p.y-8,'+BOMB','#ff8a00')}
  else if(p.t=='crumb'){P.crumbs=(P.crumbs||0)+1;SFX.item();p.dead=true;floatText(p.x,p.y-8,'+CRUMB','#f6d36b')}
  else if(p.t=='chest'){if(p.lock){if((P.keys||0)<=0){if(!p.near){floatText(p.x,p.y-16,'LOCKED','#ffd400');p.near=true}continue}P.keys--;p.lock=0;SFX.door()}
    p.dead=true;burst(p.x,p.y,'#ffd400',16,2);const roll=FX();if(roll<.35)run.picks.push({t:'item',id:FX.pick(BASE_POOL),x:p.x,y:p.y-8,ped:1,cool:10});
    else if(roll<.6)run.picks.push({t:'bomb',v:2,x:p.x-8,y:p.y,cool:10}, {t:'key',v:1,x:p.x+8,y:p.y,cool:10});
    else{run.picks.push({t:'heart',v:2,x:p.x,y:p.y,cool:10});run.picks.push({t:'coin',v:5,x:p.x+10,y:p.y,cool:10})}}
  else if(p.t=='deal'){v7TakeDeal(P,p);p.dead=true}
  else if(p.t=='slot'){/* handled in tick */}}}
 _upk()}}
function v7TakeDeal(P,p){const run=GS.run;const list=p.side=='burnt'?BURNT_DEALS:GOLDEN_DEALS;const d=list.find(x=>x.id==p.id)||list[0];
 d.fx(P);banner((p.side=='burnt'?'BURNT: ':'GOLDEN: ')+d.name,d.d,p.side=='burnt'?'#ff8a00':'#ffd400',120);SFX.item();GS.ca=10;
 if(run)for(const q of run.picks)if(q.t=='deal'&&q!==p)q.dead=true;if(run&&run.room)run.room.dealTaken=p.side}
{const _rc=roomClear;roomClear=function(){_rc();const run=GS.run,R=run&&run.room;if(!R||R.kind!='boss'||R.secretBoss||R.dealPlaced)return;
  R.dealPlaced=1;const S=Rsz(R),cx=(R.center[0]+1)*TILE+8,cy=(R.center[1]+1)*TILE+8;
  const b=BURNT_DEALS[(R.seed||1)%BURNT_DEALS.length],g=GOLDEN_DEALS[((R.seed||1)*7)%GOLDEN_DEALS.length];
  run.picks.push({t:'deal',side:'burnt',id:b.id,x:cx-28,y:cy,ped:1,cool:20},{t:'deal',side:'golden',id:g.id,x:cx+28,y:cy,ped:1,cool:20});
  banner('BURNT  OR  GOLDEN','PICK ONE DEAL. THE OTHER WALKS.','#ffd400',110)}}
{const _lf=loadFloor;loadFloor=function(n){_lf(n);const run=GS.run;if(!run)return;if(run.P&&run.P.v7zip&&n>1){run.P.spd=Math.max(.8,run.P.spd-.2);run.P.v7zip=0}
  const RR=RNG(hash(run.seed+':curse:'+n));if(n>1&&RR()<.28){const k=RR.pick(Object.keys(V7_CURSES));run.curse=k;const C=V7_CURSES[k];banner(C.name,C.d,'#ff2bd6',130);GS.glitch=16}
  if(run.P){run.P.keys=run.P.keys||0;run.P.bombs=Math.max(run.P.bombs||0,n==1?1:run.P.bombs||0)}}}
{const _hp=hurtPlayer;hurtPlayer=function(n,src){const P=GS.run&&GS.run.P;if(P&&P.vuln)n=(n||1)+P.vuln;return _hp(n,src)}}
{const _ur=updateRun;updateRun=function(){_ur();if(GS.run&&GS.mode=='play')v7TickBombs()}}
{const _vb=v5BuildWalk;if(typeof v5BuildWalk=='function')v5BuildWalk=function(R){if(!v7Sized(R))return _vb(R);R.wgrid=v7WalkGrid(R)}}
if(typeof PROPS!=='undefined'){PROPS.rock={hp:8,name:'ROCK'};PROPS.tinted={hp:8,name:'TINTED ROCK'}}

// ---- v0.7 Toaster Pit crossover gameplay (ricochet, detector, fork zap, Breadlord familiar) ----
if(!SFX.beep)SFX.beep=function(){const t=now();if(!t)return;osc('square',1320,t,.05,.045,AU.sfx);osc('square',1760,t+.07,.07,.04,AU.sfx)};

function v7SmokeReveal(P){const run=GS.run;if(!run||!run.F||!P||!P.smokeDet)return;
 for(const r of run.F.rooms){if(r.kind=='secret'||r.super)r.seen=true}}

function v7SmokeWarn(R,P){if(!P||!P.smokeDet||!R)return;
 const n=(R.traps||R.tl||[]).length;if(!n||R._smokeWarned)return;R._smokeWarned=1;
 if(GS.banner&&GS.banner.keep)return;
 banner('TRAPS DETECTED',n+(n==1?' TRAP':' TRAPS')+' IN THIS ROOM.  · '+XOVER_TAG,'#ff8a00',80)}

function v7SmokeTick(){const run=GS.run,P=run&&run.P;if(!run||!P||!P.smokeDet)return;
 P._smokeBeep=(P._smokeBeep||0)-1;let near=false;
 for(const p of (typeof liveProps==='function'?liveProps():[])){if(p&&(p.k=='tinted')&&!p.dead&&Math.hypot((p.px||0)-P.x,(p.py||0)-P.y)<42){near=true;break}}
 if(near){P._smokeNear=1;if(P._smokeBeep<=0){P._smokeBeep=55;P._smokeBeeped=(P._smokeBeeped||0)+1;SFX.beep();floatText(P.x,P.y-14,'BEEP','#ffd400')}}else P._smokeNear=0}

function v7Rico(e,s){const run=GS.run,P=run&&run.P;if(!run||!P||!P.rubber||!s||s.ghost||s.arc||s.bomb||s.bagel||s.rico)return;
 if((s.pierce||0)>0)return;
 let best=null,bd=88;for(const o of run.ents){if(o===e||!targetable(o)||s.hit.has(o))continue;const d=Math.hypot(o.x-s.x,o.y-s.y);if(d<bd){bd=d;best=o}}
 if(!best)return;s.rico=1;s.pierce=(s.pierce||0)+1;const sp=Math.hypot(s.vx,s.vy)||P.shotSpd;
 const a=Math.atan2(best.y-s.y,best.x-s.x);s.vx=Math.cos(a)*sp;s.vy=Math.sin(a)*sp;
 s.life=Math.max(s.life,22);s.dmg*=.75;s.col=s.col||'#cbbcd9';
 if(typeof fxAdd==='function')fxAdd({k:'zap',x:s.x,y:s.y,x2:best.x,y2:best.y,life:7});P._ricoHits=(P._ricoHits||0)+1}

function v7ForkTryZap(force){const run=GS.run,P=run&&run.P;if(!run||!P||!P.forkout)return false;
 if(!force){if((P._forkZapCd||0)>0)return false;if(FX()>.06*P.forkout)return false}
 P._forkZapCd=120;P._forkZapped=(P._forkZapped||0)+1;
 if(typeof fxAdd==='function')fxAdd({k:'zap',x:P.x-6,y:P.y-8,x2:P.x+6,y2:P.y+6,life:8});
 floatText(P.x,P.y-12,'ZAP','#00f0ff');burst(P.x,P.y,'#00f0ff',8,1.2);SFX.glitch&&SFX.glitch();
 hurtPlayer(1,'fork');return true}

function v7TickFamiliar(){const run=GS.run,P=run&&run.P;if(!run||!P||!P.breadlord)return;
 const f=P.fam||(P.fam={x:P.x-10,y:P.y-6,cd:0});
 const tx=P.x-10+Math.cos(GS.t*.05)*3,ty=P.y-8+Math.sin(GS.t*.07)*2;
 f.x+=(tx-f.x)*.16;f.y+=(ty-f.y)*.16;if(f.cd>0)f.cd--;
 if(f.cd<=0&&run.ents.some(e=>targetable(e))){const t=nearestTarget(140);if(t){const a=Math.atan2(t.y-f.y,t.x-f.x);const mul=P.breadlordUp?.8:.55;
  const s=mkShot(a,mul,false,'#f6d36b');s.x=f.x;s.y=f.y;s.r=Math.max(2,s.r*.8);s.fam=1;s.bounce=0;
  f.cd=P.breadlordUp?42:58;P._famShots=(P._famShots||0)+1}}}

{const _ct=v7CheckToast;v7CheckToast=function(P,silent){
 if(!P)return;
 const n=TOAST_SET.filter(k=>P.items[k]).length+(P.items&&P.items.breadlord?1:0);
 if(!P.toastLord&&n>=3){P.toastLord=1;P.dmg+=.6;P.spd+=.08;P.maxhp+=1;P.hp=Math.min(P.maxhp,P.hp+1);
  if(!silent){banner('TOAST LORD',P.items.breadlord?'THE BREADLORD WALKS WITH YOU.':'THREE TOAST ITEMS. YOU GLOW.','#ffd400',140);SFX.glitch();GS.glitch=20;GS.ca=14}}
 if(P.toastLord&&P.items&&P.items.breadlord&&!P.breadlordUp){P.breadlordUp=1;P.dmg+=.35;P.spd+=.04;
  if(!silent){setTimeout(()=>{if(!GS.run||GS.run.P!==P)return;banner('THE BREADLORD CROWNED','TOAST LORD UPGRADED.','#f6d36b',130);SFX.ding&&SFX.ding();GS.ca=10},silent?0:1500)}}
}}

{const _de=damageEnemy;damageEnemy=function(e,dm,s){_de(e,dm,s);if(s)v7Rico(e,s)}}
{const _fr=fire;fire=function(dx,dy){_fr(dx,dy);if(GS.run&&GS.run.P&&GS.run.P.forkout)v7ForkTryZap(!!GS.run.P._forkZapForce)}}
{const _er=enterRoom;enterRoom=function(id,from){_er(id,from);const run=GS.run;if(!run||!run.P)return;v7SmokeReveal(run.P);v7SmokeWarn(run.room,run.P)}}
{const _lf=loadFloor;loadFloor=function(n){_lf(n);const run=GS.run;if(run&&run.P)v7SmokeReveal(run.P)}}
{const _ur=updateRun;updateRun=function(){_ur();const P=GS.run&&GS.run.P;if(!P)return;if(P._forkZapCd>0)P._forkZapCd--;v7SmokeTick();v7TickFamiliar()}}

// ---- v0.8 gameplay: Rage Toaster slam, new enemy AI, splits, puddle slide, tints ----
function v8RageSlam(e){if(!e||e.t!='ragetoaster')return;
 const a=Math.atan2(e.cy||0,e.cx||1),sp=2.15;
 ebullet(e.x+(e.cx||0)*8,e.y+(e.cy||0)*6,Math.cos(a)*sp,Math.sin(a)*sp,{col:'#f6d36b',r:3.2,life:90,kind:'toast'});
 burst(e.x,e.y,'#ff8a00',8,1.2);e._toastPop=(e._toastPop||0)+1}

function v8FloorTint(e){const fl=GS.run&&GS.run.floor||1;if(e&&V8_OLD.includes(e.t)&&V8_FLOOR_TINT[fl])e.tint=V8_FLOOR_TINT[fl]}

{const _sp=spawnEnemy;spawnEnemy=function(t,x,y,champ,bossId){
 if(t=='crumbswarm'){const n=4,id=((GS.t||1)*13+((x*9+y)|0))>>>0;let first=null;
  for(let i=0;i<n;i++){const a=i*TAU/n,e=_sp('crumbfly',x+Math.cos(a)*6,y+Math.sin(a)*6,champ);
   if(e){e.flock=id;e.swarm=1;e.hp=ENEMIES.crumbfly.hp*(champ?2:1);v8FloorTint(e);if(!first)first=e}}
  return first}
 const e=_sp(t,x,y,champ,bossId);if(e&&!e.boss)v8FloorTint(e);return e}}

function v8Ai(e,sp,dx,dy,d){const run=GS.run,P=run.P,ai=ENEMIES[e.t]&&ENEMIES[e.t].ai;
 if(ai=='blob'){const[fx2,fy2]=flowDir(e);if(!e._trails||GS.t%8==0){run.puddles=run.puddles||[];run.puddles.push({x:e.x,y:e.y+5,r:10,t:220,butter:1,slide:1});e._trails=(e._trails||0)+1}return[fx2*sp,fy2*sp]}
 if(ai=='static'){e.a=(e.a||0)+.04;let mx=Math.cos(e.a)*sp*.7,my=Math.sin(e.a)*sp*.7;
  if(e.tele>0){e.tele--;return[0,0]}
  if(e.cd<=0){if(d>28&&d<150){const ang=Math.atan2(dy,dx);for(const s of[-.28,0,.28])ebullet(e.x,e.y,Math.cos(ang+s)*1.55,Math.sin(ang+s)*1.55,{col:s<0?'#ff2bd6':s>0?'#00f0ff':'#ffd400',r:2.6,life:160});SFX.shoot(1.2);e._rgbBurst=(e._rgbBurst||0)+1}
   e.tele=10;blink(e);e.cd=110+FX.int(40)}
  return[mx,my]}
 if(ai=='spam'){e.a=(e.a||0)+.02;
  if(e.cd<=0){const live=run.ents.filter(o=>!o.dead&&o._fromSpam===e).length;if(live<3){const n=spawnEnemy('nugget',e.x+(FX()-.5)*14,e.y+8);if(n){n._fromSpam=e;n.wake=8;floatText(e.x,e.y-10,'NEW MSG','#ffd400');e._summons=(e._summons||0)+1}}e.cd=130+FX.int(40)}
  return[Math.cos(e.a)*sp,Math.sin(e.a)*sp]}
 if(ai=='laser'){const[fx2,fy2]=flowDir(e);
  if(e.st=='tell'){e.stt--;if(e.stt<=0){e.st='fire';e.stt=16;SFX.shoot(1.3);e._lasers=(e._lasers||0)+1}return[0,0]}
  if(e.st=='fire'){e.stt--;const ang=e._lang||0;
   for(let k=8;k<92;k+=6){const x=e.x+Math.cos(ang)*k,y=e.y+Math.sin(ang)*k;
    if(Math.hypot(P.x-x,P.y-y)<8)hurtPlayer(1,e)}
   if(e.stt<=0){e.st=0;e.cd=110+FX.int(30)}return[0,0]}
  if(e.cd<=0&&d<150&&los(e.x,e.y,P.x,P.y)){e.st='tell';e.stt=28;e._lang=Math.atan2(dy,dx);if(SFX.warn)SFX.warn();return[0,0]}
  return[fx2*sp,fy2*sp]}
 if(ai=='lob'){const[fx2,fy2]=flowDir(e);
  if(e.cd<=0&&d<160){const ang=Math.atan2(dy,dx);const b=ebullet(e.x,e.y,Math.cos(ang)*1.15,Math.sin(ang)*1.15,{col:'#ff2bd6',r:3.4,life:48,lob:1,kind:'jam'});b._jam=1;e.cd=100+FX.int(30);e._lobs=(e._lobs||0)+1;SFX.shoot(.5)}
  return[fx2*sp*.8,fy2*sp*.8]}
 if(ai=='ratio'){e.alpha=.5+.5*Math.max(.2,Math.sin((GS.t+e.x)*0.08));const grow=1+(e._hits||0)*.22;const v=sp*grow;
  const want=d>50?1:d<28?-1:0;e.a=(e.a||0)+.05;return[dx/d*v*want+Math.cos(e.a)*.25,dy/d*v*want+Math.sin(e.a)*.25]}
 if(ai=='swarm'){const mates=run.ents.filter(o=>o!==e&&!o.dead&&o.flock&&o.flock===e.flock);
  let cx=P.x,cy=P.y,sx=0,sy=0,n=1;
  for(const o of mates){cx+=o.x;cy+=o.y;sx+=o.x-e.x;sy+=o.y-e.y;n++}
  cx/=n;cy/=n;const toC=Math.atan2(cy-e.y,cx-e.x),toP=Math.atan2(P.y-e.y,P.x-e.x);
  let mx=Math.cos(toP)*sp*.7+Math.cos(toC)*sp*.35,my=Math.sin(toP)*sp*.7+Math.sin(toC)*sp*.35;
  const sep=Math.hypot(sx,sy)||1;if(mates.length&&sep<16){mx-=sx/sep*sp*.55;my-=sy/sep*sp*.55}
  return[mx,my]}
 return null}

{const _ke=killEnemy;killEnemy=function(e){if(!e||e.dead)return _ke(e);
 if(e.t=='burntend'&&GS.run){const n=2+((e.x|0)%2);for(let i=0;i<n;i++){const a=i*TAU/n+FX()*.2,c=spawnEnemy('crumbmini',e.x+Math.cos(a)*8,e.y+Math.sin(a)*8);
   if(c){c.wake=6;c.vx=Math.cos(a)*1.4;c.vy=Math.sin(a)*1.4;c._fromBurnt=e}}e._split=n}
 if(e.t=='spambot'&&GS.run){floatText(e.x,e.y-12,'JUNK MAIL','#ffd400');for(let i=0;i<3;i++)dropCoin(e.x+(FX()-.5)*10,e.y+(FX()-.5)*8,1);burst(e.x,e.y,'#f4f1e8',14,1.6)}
 return _ke(e)}}

{const _de=damageEnemy;damageEnemy=function(e,dm,s){const before=e&&e.hp;_de(e,dm,s);
 if(!e||e.dead||e.t!='ratiowraith'||(s&&(s.ghost||s.arc)))return;
 e._hits=(e._hits||0)+1;e.r=Math.min(11,5+e._hits*1.1);e.spd=Math.min(1.5,(.55+e._hits*.12));
 if(e._hits>=5){burst(e.x,e.y,'#ff2bd6',16,2);for(let i=0;i<6;i++)ebullet(e.x,e.y,Math.cos(i*TAU/6)*1.3,Math.sin(i*TAU/6)*1.3,{col:'#ff2bd6',r:2.4,life:80});e._popped=1;killEnemy(e)}}}

{const _bp=typeof bulletPop==='function'?bulletPop:null;
 if(_bp)bulletPop=function(b){if(b&&b._jam&&GS.run){GS.run.puddles.push({x:b.x,y:b.y,r:14,t:260,jam:1});burst(b.x,b.y,'#ff2bd6',8,.8);return}
  _bp(b)}}

{const _ur=updateRun;updateRun=function(){_ur();const run=GS.run,P=run&&run.P;if(!run||!P||run.over)return;
 for(const p of run.puddles){
  if(!(p.slide||p.butter||p.jam))continue;
  if(Math.hypot(P.x-p.x,P.y-p.y)<p.r+P.r){
   if(p.jam)P.slow=Math.max(P.slow||0,24);
   if((p.slide||p.butter)&&!P.roll){P.slideVx=lerp(P.slideVx||0,(P.vx||P.face)*2.2,.18);P.slideVy=lerp(P.slideVy||0,(P.vy||.3)*2.0,.18)}}}}}

// ---- v0.9 game: enter/exit THE MIRROR FEED, static form, timer, new mini AI, champion mods, item hooks ----
function v9WorldW(r){return ((r&&r.gw)||13+0)+2?(((r&&r.gw)||13)+2)*TILE:RPW}
function v9RememberFeed(){if(!SAVE.unlocked.includes('mirrorfeed')){SAVE.unlocked.push('mirrorfeed');SAVE.seen=SAVE.seen||{};SAVE.seen.feed=1;save()}}
function v9ApplyStatic(on){const P=GS.run&&GS.run.P;if(!P)return;P.staticForm=on?1:0;if(on){P._mirrorSpd=P.spd;P.spd+=.06}else if(P._mirrorSpd){P.spd=P._mirrorSpd;delete P._mirrorSpd}}
function v9EnterMirror(){const run=GS.run;if(!run||run.mirror||run.over)return false;
 const R=run.room;if(!R||!R.feed||!R.feed.broken)return false;
 if(!run.mirrorF)run.mirrorF=v9BuildMirrorFloor(run.F,run.seed,run.floor);
 run._realF=run.F;run._realRoom=R.id!=null?R.id:run.F.rooms.indexOf(R);run._realXY=[R.feed?v9WorldW(R)-( (R.feed.x+1)*TILE+8 ):Pxy(),run.P.y];
 // store exact entrance at the mirror, flipped
 const W=v9WorldW(R);const mx=(R.feed.x+1)*TILE+8,my=(R.feed.y+1)*TILE+8;
 run._realXY=[mx,my];
 run.F=run.mirrorF;run.mirror=1;run.mirrorT=MIRROR_TIMER;run.mirrorEject=0;
 v9ApplyStatic(1);v9RememberFeed();
 const dest=run.F.rooms[run._realRoom]||run.F.rooms[run.F.feedRoom]||run.F.rooms[run.F.start];
 enterRoom(dest.id!=null?dest.id:run.F.rooms.indexOf(dest),null);GS.slide=null;
 const d=run.room&&run.room.feed;if(d){run.P.x=(d.x+1)*TILE+8;run.P.y=Math.min(((run.room.gh||7)+1)*TILE-16,(d.y+1)*TILE+8+18)}else{run.P.x=W-mx;run.P.y=my+18}
 run.P.inv=Math.max(run.P.inv,40);run._feedCd=40;
 playSong('mirror');GS.glitch=Math.max(GS.glitch,24);GS.ca=Math.max(GS.ca,16);
 banner(MIRROR_NAME,MIRROR_SUB+'  ·  STATIC FORM. TIMER TICKS.','#00f0ff',150);
 SFX.glitch();return true}
function Pxy(){return GS.run.P.x}
function v9ExitMirror(why){const run=GS.run;if(!run||!run.mirror)return false;
 const P=run.P,back=run._realF,rid=run._realRoom,xy=run._realXY||[RPW/2,RPH/2];
 run.mirror=0;run.mirrorT=0;run.F=back||run.F;v9ApplyStatic(0);
 if(why=='eject'){P.hp=Math.max(1,P.hp);P.inv=120}
 enterRoom(rid!=null?rid:run.F.start,null);GS.slide=null;
 if(xy){P.x=xy[0];P.y=xy[1]}
 // stand just south of the entrance mirror so we don't immediately re-enter
 if(run.room&&run.room.feed){P.x=(run.room.feed.x+1)*TILE+8;P.y=Math.min(RPH-20,(run.room.feed.y+1)*TILE+8+18)}
 P.inv=Math.max(P.inv,50);run._feedCd=40;
 playSong('f'+run.floor);GS.glitch=16;GS.ca=10;
 const line=why=='eject'?'THE STATIC SPITS YOU OUT.':why=='timer'?'THE FEED TIMES OUT.':why=='clear'?'SIGNAL RESTORED.':'YOU STEPPED BACK.';
 banner(why=='clear'?'MIRROR CLEARED':'LEFT THE FEED',line,'#00f0ff',110);
 SFX.glitch();run._realF=null;return true}
function v9HitFeed(n){const run=GS.run,R=run&&run.room;if(!R||!R.feed||R.feed.broken)return false;
 R.feed.hp-=n||1;burst((R.feed.x+1)*TILE+8,(R.feed.y+1)*TILE+8,'#00f0ff',6,1.2);SFX.hit();
 if(R.feed.hp<=0){R.feed.broken=1;R.feed.hp=0;banner('THE FEED CRACKS','WALK IN.','#00f0ff',90);SFX.shatter&&SFX.shatter()||SFX.glitch();GS.ca=8;GS.glitch=10}return true}
function v9FeedPx(R){if(!R||!R.feed)return null;return{x:(R.feed.x+1)*TILE+8,y:(R.feed.y+1)*TILE+8}}
function v9TickFeed(){const run=GS.run;if(!run||GS.mode!='play'||GS.heroIntro||GS.slide)return;
 if(run._feedCd>0){run._feedCd--;return}
 const R=run.room,P=run.P,pt=v9FeedPx(R);if(!pt)return;
 // player shots crack the glass
 if(!R.feed.broken){for(const s of run.shots){if(s.dead)continue;if(Math.hypot(s.x-pt.x,s.y-pt.y)<12){s.dead=true;v9HitFeed(s.dmg||1)}}}
 const d=Math.hypot(P.x-pt.x,P.y-pt.y);
 if(R.feed.broken&&d<14){if(run.mirror){if(R.feed.exit)v9ExitMirror(R.reflect?'clear':'leave')}
  else if(R.cleared&&!(typeof BOT!=='undefined'&&BOT.on)){run._feedStay=(run._feedStay||0)+1;if(run._feedStay>22)v9EnterMirror()}
 }else run._feedStay=0}
function v9TickMirror(){const run=GS.run;if(!run||!run.mirror||GS.mode!='play'||GS.paused||GS.heroIntro)return;
 if(run.P&&run.P.god)return; // tests / god mode shouldn't get yeeted mid-check
 run.mirrorT=(run.mirrorT||0)-1;if(run.mirrorT<=0){run.mirrorT=0;v9ExitMirror('timer')}}
// shots against the feed + enter/exit + timer
{const _ur=updateRun;updateRun=function(){_ur();if(!GS.run||GS.mode!='play')return;v9TickFeed();v9TickMirror();v9TickEchoes();v9TickMute()}}
// double damage + shard ward + eject instead of dying
{const _hurt=hurtPlayer;hurtPlayer=function(n,src){const run=GS.run,P=run&&run.P;if(!run||!P)return _hurt(n,src);
 if(P.mirrorShard&&P.mirrorWard&&!(P.inv>0||rolling(P)||P.god||run.over)){P.mirrorWard=0;P.inv=45;floatText(P.x,P.y-12,'REFLECTED','#00f0ff');burst(P.x,P.y,'#00f0ff',10,1.4);SFX.ding&&SFX.ding()||SFX.hit();return}
 if(run.mirror&&!P.god){n=(n||1)*2;if(!(P.inv>0||rolling(P)||run.over)){const blocked=P.shield>0;if(!blocked){const dead=P.hp-n<=0;if(dead){if(P.revive>0)return _hurt(n,src);P.inv=90;v9ExitMirror('eject');return}}}}
 return _hurt(n,src)}}
// no hearts in the static
{const _up=updatePicks;updatePicks=function(){const run=GS.run,P=run&&run.P;if(run&&run.mirror&&P){for(const p of run.picks){if(p.t=='heart'&&Math.hypot(P.x-p.x,P.y-p.y)<(p.ped?10:8)+4){if(!p._denied){floatText(p.x,p.y-12,'NO HEARTS IN THE STATIC','#00f0ff');p._denied=1}p.near=true}}
  run.picks=run.picks.map(p=>p);const hearts=run.picks.filter(p=>p.t=='heart');
  // temporarily mark hearts as far by bumping their y? simpler: skip via a flag
  const hide=new WeakSet();for(const p of run.picks)if(p.t=='heart'){p._hx=p.x;p.x=9999;hide.add(p)}
  _up();for(const p of run.picks){if(p._hx!=null){p.x=p._hx;delete p._hx}}}else _up()}}
// first-hit ward resets each room
{const _er=enterRoom;enterRoom=function(id,from){_er(id,from);const run=GS.run,P=run&&run.P;if(P&&P.mirrorShard)P.mirrorWard=1;
 if(run&&run.mirror){GS.ca=Math.max(GS.ca,8);if(run.room&&run.room.reflect&&!run.room._bannered){run.room._bannered=1;banner('REFLECTION ROOM','A SHARD OF THE FEED. THE EXIT IS OPEN.','#00f0ff',110)}
  if(run.room&&run.room.kind!='boss'&&run.room.kind!='reflect')playSong('mirror')}
 // tint freshly spawned pack
 if(run&&run.mirror)for(const e of run.ents){e.mirrorTint=1;e.col=e.col||'#ff2bd6'}}}
// split preview: delayed cyan echo of player shots
const V9_ECHOES=[];
function v9TickEchoes(){const run=GS.run;if(!run||!V9_ECHOES.length)return;for(const q of V9_ECHOES){q.t--;if(q.t<=0&&!q.fired&&run.P&&run.P.splitPreview){q.fired=1;const s=mkShot(q.a,.55,false,'#00f0ff');if(s){s.x=q.x;s.y=q.y;s.echo=1;s.ghost=1}}}
 for(let i=V9_ECHOES.length-1;i>=0;i--)if(V9_ECHOES[i].t<=-2)V9_ECHOES.splice(i,1)}
{const _fire=fire;fire=function(dx,dy){_fire(dx,dy);const run=GS.run,P=run&&run.P;if(P&&P.splitPreview){const a=Math.atan2(dy,dx);V9_ECHOES.push({t:10,a,x:P.x,y:P.y-2,fired:0})}}}
// muted story: nearby enemy bullets crawl
function v9TickMute(){const run=GS.run,P=run&&run.P;if(!P||!P.mutedStory||!run.ebul)return;
 for(const b of run.ebul){if(b.dead)continue;if(Math.hypot(b.x-P.x,b.y-P.y)<86){if(!b._ms){b._ms=1;b.vx*=.45;b.vy*=.45}}}}
// unlock relic into the pool when first picked in the reflection room
{const _gi=giveItem;giveItem=function(P,id,silent){_gi(P,id,silent);const it=ITEMS[id];if(it&&it.mirror&&SAVE.relics&&!SAVE.relics.includes(id)){SAVE.relics.push(id);if(GS.run)GS.run.unlocks.push(it.name);save()}}}
// ---- champion / arena mods on spawn ----
{const _sm=spawnMini;spawnMini=function(id,x,y,role){const e=_sm(id,x,y,role);if(!e)return e;const run=GS.run,mod=run&&run.room&&run.room.kind=='miniboss'&&run.room.miniMod;
 if(mod=='enraged'&&e){e.spd=(e.spd||.45)*1.3;e.enraged=1;e.max=Math.round(e.max*1.1);e.hp=e.max}
 if(mod=='shielded'&&e&&!role){e.crystals=Math.max(e.crystals||0,3);e.shielded=1}
 if(mod=='twin'&&e&&!role&&!e._twin&&id!='poly'&&id!='totem'){const o=_sm(id,x+22,y-8,role);if(o){o._twin=1;o.hp=Math.round(o.hp*.55);o.max=o.hp;e.hp=Math.round(e.hp*.55);e.max=e.hp;e._twin=1}}
 return e}}
{const _se=spawnEnemy;spawnEnemy=function(t,x,y,champ,bossId){const e=_se(t,x,y,champ,bossId);if(e&&GS.run&&GS.run.mirror)e.mirrorTint=1;return e}}
// ---- new mini-boss patterns ----
function v9MiniMove(e,tx,ty,sp){if(typeof miniMove==='function')return miniMove(e,tx,ty,sp);const dx=tx-e.x,dy=ty-e.y,d=Math.hypot(dx,dy)||1;e.x+=dx/d*(sp||.5);e.y+=dy/d*(sp||.5)}
{const _um=updateMini;updateMini=function(e){const M=MINIS[e.mini];if(!M||MINI_IDS_CORE.indexOf(e.mini)>=0)return _um(e);
 const run=GS.run,P=run.P,dx=P.x-e.x,dy=P.y-e.y,d=Math.hypot(dx,dy)||1,aim=Math.atan2(dy,dx);e.anim++;if(e.flash>0)e.flash--;e.face=dx>0?1:-1;
 const done=(cd)=>{e.st='idle';e.cd=cd;e.stt=0;e.k=0;e.lane=null;e.mark=null};
 const p2=e.hp/e.max<.4;const en=e.enraged?0.8:1;
 switch(e.st){
 case'intro':if(e.stt==(e.stt||100)){if(e.stt==100||e.stt==undefined){e.stt=e.stt||100}}if(e.stt==null)e.stt=100;if(e.stt==100)miniIntro(e);if(--e.stt<=0){e.st='idle';e.cd=30}break;
 case'idle':v9MiniMove(e,RPW/2+Math.cos(e.anim*.02)*36,RPH/2-6+Math.sin(e.anim*.025)*14,.4*(e.enraged?1.25:1));
  if(--e.cd<=0){let pk=FX.pick(M.pats);if(pk==e.last)pk=FX.pick(M.pats);e.last=pk;e.st=pk;e.stt=0;e.k=0;if(['cone','dial','banners','error'].includes(pk))SFX.warn()}break;
 // WHISTLING KETTLE: steam puddles, then a telegraph cone of scalding spray
 case'steam':{if(e.stt==0){for(let i=0;i<4;i++){const a=FX()*TAU,rr=18+FX()*28;run.puddles.push({x:e.x+Math.cos(a)*rr,y:e.y+Math.sin(a)*rr,r:10,t:140,steam:1,col:'#e8e0d0'})}SFX.warn()}
  e.stt++;if(e.stt%8==0)burst(e.x,e.y-12,'#e8e0d0',3,.6);if(e.stt>44)done(50*en);break}
 case'cone':{if(!e.lane)e.lane={a:aim};e.stt++;e.lane.a+=clamp(angDiff(e.lane.a,aim),-.05,.05);
  if(e.stt>18&&e.stt%3==0){const a=e.lane.a+(FX()-.5)*.15;ebullet(e.x+Math.cos(a)*10,e.y+Math.sin(a)*8,Math.cos(a)*2.4,Math.sin(a)*2.4,{col:'#ffd400',r:3,life:50});if(e.stt%6==0)SFX.shoot(.5)}
  if(e.stt>55){e.lane=null;done(55*en)}break}
 // PUSH NOTIF: vertical banners slam, then a burst of like-shots
 case'banners':{if(e.stt==0){e.marks=[];for(let i=0;i<(p2?4:3);i++){const x=clamp(P.x+(i-1)*36+(FX()-.5)*10,TILE+16,RPW-TILE-16);e.marks.push({x,y:TILE+8,t:22,w:22,h:RPH-2*TILE})}SFX.warn()}
  e.stt++;if(e.stt==22){for(const m of e.marks){if(P.x>m.x-m.w/2&&P.x<m.x+m.w/2&&P.y>TILE&&P.y<RPH-TILE)hurtPlayer(1,e);fxAdd({k:'ring',x:m.x,y:RPH/2,r:8,life:12,col:'#ffd400',big:20});shake(4)}e.marks=null}
  if(e.stt>40)done(55*en);break}
 case'likes':{if(e.stt++%10==1){fan(e.x,e.y,aim,p2?6:4,.55,2.0,{col:'#ffd400',r:2.6});e.k++;SFX.shoot(.7)}if(e.k>=3)done(50*en);break}
 // THE HANDSHAKE: dial-up telegraph then a thick packet beam + bouncing packets
 case'dial':{if(e.stt==0){e.lane={a:aim,x:e.x,y:e.y};GS.glitch=Math.max(GS.glitch,8);SFX.tapestop&&SFX.tapestop()||SFX.warn()}
  e.stt++;e.lane.a+=clamp(angDiff(e.lane.a,aim),-.02,.02);
  if(e.stt>28&&e.stt<=70&&e.stt%2==0){const a=e.lane.a;ebullet(e.x,e.y,Math.cos(a)*3.4,Math.sin(a)*3.4,{col:'#c0a878',r:3.2,life:70});if(e.stt%8==0)SFX.shoot(1.2)}
  if(e.stt>80){e.lane=null;done(60*en)}break}
 case'packets':{if(e.stt++%16==1){const a=aim+(FX()-.5)*.4;const b=ebullet(e.x,e.y,Math.cos(a)*1.5,Math.sin(a)*1.5,{col:'#48e070',r:3.4,life:200});if(b)b.bounce=2;e.k++;SFX.shoot(.5)}if(e.k>=4)done(55*en);break}
 // DEAD AIR: snow blinds, then needles from the edges
 case'blizzard':{if(e.stt==0){GS.blind=Math.max(GS.blind||0,70);GS.glitch=Math.max(GS.glitch,14);SFX.glitch()}
  e.stt++;if(e.stt%10==0)burst(TILE+FX()*(RPW-2*TILE),TILE+FX()*(RPH-2*TILE),'#9be7ff',2,.4);if(e.stt>50)done(50*en);break}
 case'needles':{if(e.stt++%8==1){const side=e.k%4,x=side==0?TILE+4:side==1?RPW-TILE-4:TILE+FX()*(RPW-2*TILE),y=side==2?TILE+4:side==3?RPH-TILE-4:TILE+FX()*(RPH-2*TILE);
   const a=Math.atan2(P.y-y,P.x-x);ebullet(x,y,Math.cos(a)*2.1,Math.sin(a)*2.1,{col:'#00f0ff',r:2.2,life:160});e.k++;SFX.shoot(.4)}if(e.k>=(p2?8:6))done(50*en);break}
 // YOUR OWN STATIC: delayed mimic + fires your last aim back
 case'mime':{if(!e.trail)e.trail=[];e.trail.push({x:P.x,y:P.y});if(e.trail.length>28)e.trail.shift();
  const t=e.trail[0];if(t)v9MiniMove(e,t.x,t.y,.9);e.stt++;if(e.stt>70)done(20*en);break}
 case'echo':{if(e.stt==0){e.aimBack=Math.atan2(P.aim?P.y-e.y:dy,P.aim?P.x-e.x:dx)}
  e.stt++;if(e.stt%8==1){const a=Math.atan2(P.y-e.y,P.x-e.x);fan(e.x,e.y,a,3,.3,2.2,{col:'#ff2bd6',r:2.5});e.k++;SFX.shoot(.8)}if(e.k>=4)done(50*en);break}
 // BUFFERING WHEEL: rotating safe-gap ring, then a 404 burst
 case'spin':{if(e.stt==0){e.gap=FX()*TAU;e.rad=28}e.stt++;e.gap+=.07*(e.enraged?1.3:1);e.rad=28+6*Math.sin(e.stt*.1);
  const ang=Math.atan2(P.y-e.y,P.x-e.x),ad=Math.abs(angDiff(ang,e.gap)),dist=Math.hypot(P.x-e.x,P.y-e.y);
  if(dist<e.rad+8&&dist>e.rad-8&&ad>.45)hurtPlayer(1,e);
  if(e.stt>90)done(40*en);break}
 case'error':{if(e.stt==0){ring(e.x,e.y,16,1.5,FX(),{col:'#00f0ff',r:3,life:200});floatText(e.x,e.y-20,'404','#00f0ff');SFX.glitch();GS.ca=8}
  e.stt++;if(e.stt==8){for(let i=0;i<12;i++){const a=i*TAU/12;ebullet(e.x,e.y,Math.cos(a)*1.8,Math.sin(a)*1.8,{col:'#ff2bd6',r:2.6,life:180})}}
  if(e.stt>40)done(60*en);break}
 default:if(e.st!='idle'&&e.st!='intro'){e.stt=(e.stt||0)+1;if(e.stt>90)done(40)}}
 if(e.st!='intro'&&Math.hypot(P.x-e.x,P.y-e.y)<e.r+P.r-2)hurtPlayer(1,e)}}
// puddles: steam tick already uses generic damage in updateRun; mark steam as butter-slow + light damage via crumb? existing loop: p.crumb / p.ghost / p.butter / else damage. steam can be else (damage).
// VOID CRUMB stays on the original 12; CYAN STATIC for beating every mini including new
{const _md=miniDefeated;miniDefeated=function(e){const run=GS.run;_md(e);
 const allNew=MINI_IDS_ALL.every(k=>SAVE.miniKills[k]);
 if(allNew&&!SAVE.skinOwn.includes('cyan')){SAVE.skinOwn.push('cyan');if(run)run.unlocks.push('CYAN STATIC SKIN');setTimeout(()=>{if(GS.run!==run)return;banner('SKIN UNLOCKED','CYAN STATIC — COSMETIC ONLY','#00f0ff',140);SFX.secret()},3800);save()}}}
{const _de=damageEnemy;damageEnemy=function(e,dm,s){if(e&&e.shielded&&e.crystals>0&&e.mini!='pyrite'){e.crystals--;dm*=.3;e.flash=5;burst(e.x,e.y-12,'#00f0ff',6);if(e.crystals==0)floatText(e.x,e.y-16,'SHIELD OUT','#00f0ff')}return _de(e,dm,s)}}

// ---- rendering: world (HD), soft lighting, juice, HUD, minimap, map, banners, hub, title, glitch post-fx ----
const hd=v=>Math.round(v*HD)/HD; // snap to the native pixel grid
function sprTint(src,col){const k=col;if(src._tint&&src._tint[k])return src._tint[k];const t=mkc(src.width,src.height),g=t.getContext('2d');g.drawImage(src,0,0);g.globalCompositeOperation='source-atop';g.fillStyle=col;g.globalAlpha=.38;g.fillRect(0,0,t.width,t.height);(src._tint=src._tint||{})[k]=t;return t}
function spr(name,x,y,flip,o={}){const s=SPR[name];if(!s)return;const sx=o.sx||1,sy=o.sy||1,w=s.w*sx,h=s.h*sy;
 const dx=hd(x-w/2),dy=o.sy?hd(y+s.h/2-h+(o.dy||0)):hd(y-h/2+(o.dy||0));const a=o.alpha??1;if(a!==1)bx.globalAlpha=a;
 if(o.split){bx.globalAlpha=a*.75;bx.drawImage(s.red,dx-o.split,dy,w,h);bx.drawImage(s.cyn,dx+o.split,dy,w,h);bx.globalAlpha=a}
 const src=o.white?(flip?s.whf:s.wh):(flip?s.f:s.c);const img=o.tint&&!o.white?sprTint(src,o.tint):src;
 if(o.white)bx.drawImage(img,dx,dy,w,h);else{bx.drawImage(img,dx,dy,w,h);if(o.flash){bx.globalAlpha=a*.7;bx.drawImage(flip?s.whf:s.wh,dx,dy,w,h)}}bx.globalAlpha=1}
function shadow(x,y,w){bx.fillStyle='rgba(0,0,0,.42)';bx.beginPath();bx.ellipse(hd(x),hd(y),w,w*.38,0,0,TAU);bx.fill()}
function doorKind(R,d,rooms){if(R.kind=='boss'||R.kind=='treasure'||R.kind=='shop')return R.kind;const o=rooms[R.doors[d]];return o&&(o.kind=='boss'||o.kind=='treasure'||o.kind=='shop')?o.kind:'normal'}
function drawRoomLayer(R,theme,ox,oy,live){bx.save();bx.translate(ox,oy);bx.drawImage(R.bg,0,0,RPW,RPH);
 const rooms=GS.run?GS.run.F.rooms:[];for(const d in DIRS){if(R.doors&&R.doors[d]!=null)drawDoor(bx,d,R.cleared||(live&&GS.door.t>0),doorKind(R,d,rooms),theme,false,R);
  if(R.secretDoors&&R.secretDoors[d]!=null)drawDoor(bx,d,!!R.secretOpen[d]&&R.cleared,'secret',theme,true,R)}bx.restore()}
// emissive room bits drawn above the light layer: candle flames, CRT static
function drawRoomEmissive(R){for(const c of R.candles||[]){const f=(GS.t>>2)+((c.x*3)|0);spr('flame_'+(f%3),c.x,c.y-(c.big?1:0))}
 for(const t of R.tvs||[]){const fr=STATIC[((GS.t>>2)+((t.x|0)))%4];bx.drawImage(fr,0,0,fr.width,fr.height,hd(t.x),hd(t.y),t.w,t.h);if(GS.t%90<3){bx.fillStyle='rgba(255,43,214,.5)';bx.fillRect(t.x,t.y+FX()*t.h,t.w,1)}}}
// ---- light layer: darkness with soft holes (player, candles, shots, flashes) + additive coloured glow ----
const LMC=mkc(RPW/2,RPH/2),LMG=LMC.getContext('2d');
const HOLE=(()=>{const c=mkc(64,64),g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(0,0,0,1)');gr.addColorStop(.45,'rgba(0,0,0,.75)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return c})();
function lightLayer(dark,lights){if(!SAVE.set.light)return;LMG.globalCompositeOperation='source-over';LMG.clearRect(0,0,LMC.width,LMC.height);LMG.fillStyle=dark;LMG.fillRect(0,0,LMC.width,LMC.height);
 LMG.globalCompositeOperation='destination-out';for(const L of lights){LMG.globalAlpha=Math.min(1,L.a??1);const r=L.r/2;LMG.drawImage(HOLE,L.x/2-r,L.y/2-r,r*2,r*2)}LMG.globalAlpha=1;LMG.globalCompositeOperation='source-over';
 bx.imageSmoothingEnabled=HD<=2;bx.drawImage(LMC,0,0,RPW,RPH);
 bx.globalCompositeOperation='lighter';for(const L of lights){if(!L.col)continue;bx.globalAlpha=L.ga??.18;const r=L.r*.75;bx.drawImage(glow(L.col),L.x-r,L.y-r,r*2,r*2)}
 bx.globalAlpha=1;bx.globalCompositeOperation='source-over';bx.imageSmoothingEnabled=false}
const flick=(k)=>.86+.1*Math.sin(GS.t*.23+k*1.7)+.05*Math.sin(GS.t*.71+k*3.1);
function roomLights(R){const out=[];let k=0;for(const L of R.lights||[]){k++;const f=L.tv?(.7+.3*((GS.t>>2)%3==0)):flick(k);out.push({x:L.x,y:L.y,r:L.r*f,a:.9,col:L.col,ga:L.tv?.12:.2*f})}return out}
let VIG=null;
function vignette(){if(!VIG||VIG.width!=LW){VIG=mkc(LW,LH);const g=VIG.getContext('2d'),gr=g.createRadialGradient(LW/2,LH/2+8,LH*.38,LW/2,LH/2+8,LW*.62);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.72)');g.fillStyle=gr;g.fillRect(0,0,LW,LH)}
 bx.imageSmoothingEnabled=HD<=2;bx.drawImage(VIG,0,0,LW,LH);bx.imageSmoothingEnabled=false}
function drawRun(){const run=GS.run,R=run.room,P=run.P;const sx=GS.shake?(FX()-.5)*GS.shake:0,sy=GS.shake?(FX()-.5)*GS.shake:0;const ox=hd(ROOMX+sx+GS.kick[0]),oy=hd(ROOMY+sy+GS.kick[1]);const TH=R.theme||run.floor;
 if(GS.slide){const S=GS.slide,[dx,dy]=DIRS[S.dir],t=S.t,ease=t*t*(3-2*t);bx.save();bx.beginPath();bx.rect(ROOMX,ROOMY,RPW,RPH);bx.clip();
  bx.drawImage(S.from,hd(ROOMX-dx*RPW*ease),hd(ROOMY-dy*RPH*ease),RPW,RPH);drawRoomLayer(R,TH,hd(ROOMX+dx*RPW*(1-ease)),hd(ROOMY+dy*RPH*(1-ease)),true);
  if(SAVE.set.fx){for(let i=0;i<5;i++){const y=ROOMY+FX()*RPH,h=1+FX()*5;bx.fillStyle=FX()<.5?'rgba(255,43,214,.25)':'rgba(0,240,255,.25)';bx.fillRect(ROOMX,y,RPW,h)}}
  bx.restore();return}
 drawRoomLayer(R,TH,ox,oy,true);bx.save();bx.translate(ox,oy);
 for(const p of run.puddles){if(p.butter){drawButter(p);continue}if(p.crumb||p.ghost){drawPuddle3(p);continue}bx.globalAlpha=.45*Math.min(1,p.t/40);bx.fillStyle='#b4e000';bx.beginPath();bx.ellipse(p.x,p.y,p.r,p.r*.6,0,0,TAU);bx.fill();bx.fillStyle='#e8ff60';bx.fillRect(p.x-2+Math.sin(GS.t*.1)*3,p.y-1,1,.5);bx.globalAlpha=1}
 const bob=Math.sin(GS.t*.08)*1.5;const lights=roomLights(R);drawMarks(run);
 for(const p of run.picks){if(p.t=='trap'){spr('trapdoor',p.x,p.y);for(let i=0;i<6;i++){const a=GS.t*.06+i*TAU/6,r=6+3*Math.sin(GS.t*.1+i);bx.fillStyle=i%2?'#00f0ff':'#ff2bd6';bx.fillRect(hd(p.x+Math.cos(a)*r*1.3),hd(p.y+Math.sin(a)*r),1,.5)}lights.push({x:p.x,y:p.y,r:36,col:'#ff2bd6',ga:.25});continue}
  if(p.ped)spr('pedestal',p.x,p.y+6);else shadow(p.x,p.y+4,3);
  if(p.t=='coin'){const f=((GS.t>>2)+((p.x*5)|0))%8;spr('coin_'+[0,1,2,3,0,0,0,0][f],p.x,p.y+(p.ped?-6:0)+(p.vx?0:bob*.5));if(((GS.t+((p.x*13)|0))%70)<6)spr('sparkle',p.x+2.5,p.y-3+(p.ped?-6:0),false,{alpha:.9})}
  else if(p.t=='heart'){spr(p.v==1?'hearthalf':'heart',p.x,p.y+(p.ped?-6:0)+bob*.5);lights.push({x:p.x,y:p.y,r:14,col:'#ff2045',ga:.12})}
  else if(p.t=='wpn'||p.t=='blank'||p.t=='portal'){drawPick3(p,bob,lights);continue}
  else if(p.t=='item'){spr('i_'+p.id,p.x,p.y-8+bob);lights.push({x:p.x,y:p.y-6,r:30,col:'#ffd400',ga:.22});if(GS.t%40<6)spr('sparkle',p.x+5,p.y-13+bob,false,{alpha:.8})}
  if(p.price){const s=priceOf(p)+'G';text5o(bx,s,p.x-text5w(s)/2,p.y+8,P.gold>=priceOf(p)?'#48e070':'#ff2045')}}
 // y-sorted actors
 const actors=run.ents.filter(e=>!e.dead).concat([{player:1,y:P.y}],liveProps().map(p=>({prop:p,y:p.py+5})),v4Actors(R));actors.sort((a,b)=>a.y-b.y);
 for(const e of actors){if(e.player){drawPlayer(P);continue}if(e.v4){drawV4Actor(e,lights);continue}if(e.prop){drawProp(e.prop,lights);continue}if(e.mini){drawMini(e,lights);continue}if(e.boss){drawBoss(e,lights);continue}
  const E=ENEMIES[e.t];if(e.dormant){shadow(e.x,e.y+4,3);spr('coin_0',e.x,e.y+bob*.5);continue}
  if(e.wake>0&&!e.tele&&e.t!='lurker'&&GS.t%4<2&&e.wake>14)continue;
  shadow(e.x,e.y+e.r+1,e.r*.9);const fl=e.flash>0;const hop=e.t=='lurker'&&(e.hop%40)<22?-Math.sin((e.hop%40)/22*Math.PI)*4:0;
  const fly=E.fly?Math.sin(GS.t*.1+e.x)*2-3:0;const split=e.splitT>0?2:e.t=='glitchling'?(e.tele?3:1):e.t=='unfollow'||e.t=='popup'&&GS.t%40<4?1:0;if(e.burn&&GS.t%6<3){bx.fillStyle='#ff8a00';bx.fillRect(hd(e.x-2+FX.int(5)),hd(e.y-e.r-5),1,1)}
  if(e.poison){bx.fillStyle='#b4e000';bx.fillRect(hd(e.x-1+FX.int(3)),hd(e.y-e.r-6),1,1.5)}
  const q=e.sq>0?e.sq/7:0;const name=enemyFrame(e);
  const sc=e.t=='ratiowraith'?1+Math.min(1.1,(e._hits||0)*.22):1;spr(name,e.x,e.y+hop+fly,e.face<0,{flash:fl,alpha:e.t=='unfollow'||e.t=='ratiowraith'? (e.alpha??1):1,split:split||(e.tint&&e.tint==='#7a2cff'?1:0),sx:(1+q*.28)*sc,sy:(1-q*.22)*sc,tint:e.tint&&e.tint!=='#7a2cff'?e.tint:null});
  if(e.t=='watcher'&&name.endsWith('0')){const a=Math.atan2(P.y-e.y,P.x-e.x),d=Math.min(2.2,Math.hypot(P.x-e.x,P.y-e.y)/30);spr('e_iris',e.x+Math.cos(a)*d,e.y+hop+fly+Math.sin(a)*d,false,{flash:fl})}
  if(e.champ){bx.globalAlpha=.3+.2*Math.sin(GS.t*.2);spr(name,e.x,e.y+hop+fly,e.face<0,{white:1});bx.globalAlpha=1;bx.fillStyle='#ffd400';bx.fillRect(e.x-2,e.y-e.r-6,4,1.5);lights.push({x:e.x,y:e.y,r:16,col:'#ffd400',ga:.15})}
  if(e.t=='slop'||e.t=='watcher')lights.push({x:e.x,y:e.y-2,r:12,col:e.t=='slop'?'#48e070':'#ff2045',ga:.1});
  if(e.st=='stun'&&e.t=='ragetoaster'){for(let i=0;i<4;i++){const a=GS.t*.2+i*1.7;bx.fillStyle=i%2?'#00f0ff':'#ffd400';bx.fillRect(hd(e.x+Math.cos(a)*7),hd(e.y-10+Math.sin(a)*2),1,1)}}}
 for(const p of run.parts){bx.globalAlpha=Math.min(1,p.life/10);bx.fillStyle=p.col;bx.fillRect(hd(p.x),hd(p.y),p.s*.75,p.s*.75)}bx.globalAlpha=1;
 // lights: player, shots, flashes, bullets
 lights.push({x:P.x,y:P.y-2,r:76,a:1});
 let n=0;for(const s of run.shots)if(n++<14)lights.push({x:s.x,y:s.y,r:14+s.r*2,a:.7,col:s.col,ga:.14});
 for(const f of GS.fx){if(f.k=='muzzle')lights.push({x:f.x,y:f.y,r:30,a:1,col:f.col,ga:.12});else if(f.k=='boom'&&!(f.d>0))lights.push({x:f.x,y:f.y,r:50,a:1,col:'#ff8a00',ga:.4})}
 n=0;for(const b of run.ebul)if(n++<16)lights.push({x:b.x,y:b.y,r:12,a:.5,col:b.col,ga:.14});
 alarmLights(R,lights);lightLayer(THEMES[TH].dark,lights);
 drawRoomEmissive(R);alarmOverlay(R);
 // enemy bullets (food spins), player shots with trails
 for(const b of run.ebul){if(drawEbul3(b))continue;if(b.kind=='food'){bx.save();bx.translate(hd(b.x),hd(b.y));bx.rotate(b.spin);bx.drawImage(SPR.e_nugget_0.c,-4.5,-4,9,8);bx.restore();continue}
  bx.fillStyle=INK;bx.beginPath();bx.arc(b.x,b.y,b.r+.75,0,TAU);bx.fill();bx.fillStyle=b.col;bx.beginPath();bx.arc(b.x,b.y,b.r,0,TAU);bx.fill();bx.fillStyle='rgba(255,255,255,.85)';bx.fillRect(hd(b.x-1),hd(b.y-1),1,1)}
 for(const s of run.shots){const tr=s.tr||[];for(let i=0;i<tr.length;i+=2){const k=(i/2+1)/(tr.length/2+1);bx.globalAlpha=k*.45;bx.fillStyle=s.col;bx.beginPath();bx.arc(tr[i],tr[i+1],Math.max(.5,s.r*k*.9),0,TAU);bx.fill()}bx.globalAlpha=1;
  bx.fillStyle=INK;bx.beginPath();bx.arc(s.x,s.y,s.r+.75,0,TAU);bx.fill();bx.fillStyle=s.col;bx.beginPath();bx.arc(s.x,s.y,s.r,0,TAU);bx.fill();
  if(s.golden){bx.fillStyle='#c8862a';bx.fillRect(s.x-s.r*.6,s.y-.5,s.r*1.2,1)}bx.fillStyle='rgba(255,255,255,.9)';bx.fillRect(hd(s.x-s.r*.5),hd(s.y-s.r*.5),1,1);bx.fillStyle='rgba(255,255,255,.5)';bx.fillRect(hd(s.x-s.r*.5)+1,hd(s.y-s.r*.5),.5,.5)}
 drawFX();drawV4Top(run);drawBubbles(run);
 for(const t of run.texts){bx.globalAlpha=Math.min(1,(70-t.t)/20);text5o(bx,t.s,(t.x-text5w(t.s)/2),t.y,t.col)}bx.globalAlpha=1;
 if(GS.lock&&!GS.lock.dead&&TOUCH.r.on){const e=GS.lock,s=e.boss?20:e.r+4,c=GS.t%20<10?'#ff2bd6':'#ffffff';bx.fillStyle=c;for(const[a,b]of[[-1,-1],[1,-1],[-1,1],[1,1]]){bx.fillRect(e.x+a*s-(a>0?3:0),e.y+b*s-(b>0?.5:0),3,.5);bx.fillRect(e.x+a*s-(a>0?.5:0),e.y+b*s-(b>0?3:0),.5,3)}}
 if(GS.clearFlash>0){bx.globalCompositeOperation='lighter';bx.globalAlpha=GS.clearFlash/16*.35;bx.fillStyle=THEMES[TH].accent;bx.fillRect(TILE,TILE,RPW-2*TILE,RPH-2*TILE);bx.globalAlpha=1;bx.globalCompositeOperation='source-over'}
 if(typeof v8DrawExtras==='function')v8DrawExtras(run);
 drawLore(run);bx.restore()}
function drawFX(){for(const f of GS.fx){if(f.d>0)continue;switch(f.k){
 case'muzzle':{const s=1+(4-f.life)*.15;spr('muzzle',f.x,f.y,false,{sx:s*.6,sy:s*.6,alpha:f.life/4});bx.globalCompositeOperation='lighter';bx.globalAlpha=.3*f.life/4;bx.drawImage(glow(f.col),f.x-5,f.y-5,10,10);bx.globalAlpha=1;bx.globalCompositeOperation='source-over';break}
 case'spark':{bx.fillStyle=f.life>5?'#ffffff':f.col;bx.fillRect(hd(f.x),hd(f.y),1,.5);bx.fillRect(hd(f.x-f.vx*.6),hd(f.y-f.vy*.6),.5,.5);break}
 case'pop':{const k=1-f.life/f.life0,s=1+k*.5;bx.globalAlpha=Math.max(0,1-k*1.1);spr(f.name,f.x,f.y,f.flip,{white:1,sx:s,sy:s*(1-k*.3)});bx.globalAlpha=1;break}
 case'ring':{const k=clamp(1-f.life/f.life0,0,1);bx.strokeStyle=f.col;bx.globalAlpha=1-k;bx.lineWidth=1.5*(1-k)+.5;bx.beginPath();bx.arc(f.x,f.y,Math.max(.5,f.r+k*(f.big||18)),0,TAU);bx.stroke();bx.globalAlpha=1;break}
 case'boom':{const k=1-f.life/18;bx.globalCompositeOperation='lighter';bx.globalAlpha=Math.max(0,1-k);bx.drawImage(glow('#ff8a00'),f.x-14,f.y-14,28,28);bx.drawImage(glow('#fff7a0'),f.x-6,f.y-6,12,12);bx.globalAlpha=1;bx.globalCompositeOperation='source-over';
  bx.strokeStyle='#ffd400';bx.globalAlpha=Math.max(0,1-k);bx.beginPath();bx.arc(f.x,f.y,Math.max(.5,4+k*14),0,TAU);bx.stroke();bx.globalAlpha=1;break}
 case'twinkle':{const s=.4+.6*Math.sin(f.life/14*Math.PI);spr('sparkle',f.x,f.y-3,false,{sx:s,sy:s});break}
 case'dust':{bx.globalAlpha=f.life/32*.6;bx.fillStyle='#b9b2a2';bx.beginPath();bx.arc(f.x,f.y,Math.max(.5,1.5+(30-f.life)*.08),0,TAU);bx.fill();bx.globalAlpha=1;break}
 case'casing':case'shard':{const z=f.z||0;bx.fillStyle=f.glass&&GS.t%6<3?'#ffffff':f.col;bx.fillRect(hd(f.x),hd(f.y+z),f.k=='shard'?1:1,.5);break}
 case'zap':{bx.strokeStyle=GS.t%2?'#9be7ff':'#ffffff';bx.lineWidth=.75;bx.beginPath();bx.moveTo(f.x,f.y);const mx2=(f.x+f.x2)/2+(FX()-.5)*8,my2=(f.y+f.y2)/2+(FX()-.5)*8;bx.lineTo(mx2,my2);bx.lineTo(f.x2,f.y2);bx.stroke();break}
 case'num':{bx.globalAlpha=Math.min(1,f.life/10);const s=String(f.v);text5o(bx,s,f.x-text5w(s,.5)/2,f.y,f.col,.5);bx.globalAlpha=1;break}}}}
function drawPlayer(P){const run=GS.run;if(P.inv>0&&!P.roll&&(GS.t>>2)%2&&!(run&&run.over))return;const h=heroPose(P);
 shadow(P.x,P.y+7,5.5);if(run&&run.over){return}
 if(P.roll){const k=P.roll.t/P.roll.dur,s=SPR[h.name];bx.save();bx.translate(hd(P.x),hd(P.y-1-Math.sin(k*Math.PI)*4));bx.rotate((P.roll.dx>=0?1:-1)*k*TAU);bx.globalAlpha=.8;bx.drawImage(s.red,-s.w/2-1,-s.h/2,s.w,s.h);bx.drawImage(s.cyn,-s.w/2+1,-s.h/2,s.w,s.h);bx.globalAlpha=1;bx.drawImage(h.flip?s.f:s.c,-s.w/2,-s.h/2,s.w,s.h);bx.restore()}
 else spr(h.name,P.x,P.y-3,h.flip,{split:P.hero=='glitch'&&GS.t%50<6?1:0});
 for(const o of orbPos(P)){bx.fillStyle=INK;bx.beginPath();bx.arc(o[0],o[1],3,0,TAU);bx.fill();bx.fillStyle='#9be7ff';bx.beginPath();bx.arc(o[0],o[1],2.3,0,TAU);bx.fill();bx.fillStyle='#fff';bx.fillRect(hd(o[0]-1),hd(o[1]-1),1,1)}
 if(P.shield>0){bx.strokeStyle='rgba(255,212,0,.65)';bx.lineWidth=.5;bx.beginPath();bx.arc(P.x,P.y-2,10+Math.sin(GS.t*.15),0,TAU);bx.stroke();bx.fillStyle='#fff7a0';const a=GS.t*.08;bx.fillRect(hd(P.x+Math.cos(a)*10),hd(P.y-2+Math.sin(a)*10),1,1)}}
function run_parts_push(x,y){const r=GS.run;const cap=HD>2?80:300;if(r&&r.parts.length<cap)r.parts.push({x,y,vx:(FX()-.5)*.6,vy:.8+FX()*.8,life:10+FX.int(8),col:FX()<.5?'#ffd400':'#ff8a00',s:2})}
function drawBoss(e,lights){if(e.v==null)return drawBoss3(e,lights);const name='fat'+e.v+'_'+bossFrame(e);
 if(e.lane){const L=e.lane;bx.save();bx.beginPath();bx.rect(TILE,TILE,RPW-2*TILE,RPH-2*TILE);bx.clip();bx.translate(L.x,L.y);bx.rotate(L.a);bx.globalAlpha=.16+.12*Math.sin(GS.t*.6);bx.fillStyle='#ff2045';bx.fillRect(0,-16,320,32);bx.globalAlpha=.75;
  const off=(GS.t*2)%18;for(let i=20+off;i<300;i+=18){bx.beginPath();bx.moveTo(i,-4);bx.lineTo(i+6,0);bx.lineTo(i,4);bx.lineTo(i+3,0);bx.fill()}bx.fillRect(0,-16,320,.5);bx.fillRect(0,15.5,320,.5);bx.restore();bx.globalAlpha=1}
 shadow(e.x,e.y+27,24);const s=SPR[name];const jit=e.st=='aim'?(FX()-.5)*2:0;const dx=hd(e.x-32+jit),dy=hd(e.y-36);
 if(e.st=='intro'&&GS.t%6<3){bx.globalAlpha=.7;bx.drawImage(s.red,dx-3,dy,64,64);bx.drawImage(s.cyn,dx+3,dy,64,64);bx.globalAlpha=1}
 const q=e.sq>0?e.sq/7*.06:0;bx.drawImage(s.c,dx-q*32,dy+q*64,64*(1+q),64*(1-q));if(e.flash>2){bx.globalAlpha=.55;bx.drawImage(s.wh,dx-q*32,dy+q*64,64*(1+q),64*(1-q));bx.globalAlpha=1}
 const fl=e.st=='ram'?1:e.st=='aim'||e.st=='idle'?.5:.2;lights.push({x:e.x-25,y:e.y-1,r:24+fl*20,a:.9,col:'#ff8a00',ga:.15+fl*.2},{x:e.x+25,y:e.y-1,r:24+fl*20,a:.9,col:'#ff8a00',ga:.15+fl*.2},{x:e.x,y:e.y-14,r:46,a:.7});if(e.st=='aim'||e.st=='ram'){for(const sx of[-25,25])if(FX()<.7)run_parts_push(e.x+sx,e.y+2)}
 if(e.st=='stun')for(let i=0;i<4;i++){const a=GS.t*.12+i*TAU/4;miniSkull(bx,hd(e.x+Math.cos(a)*16-3),hd(e.y-38+Math.sin(a)*3),'#ffd400')}}
// ---- HUD ----
function hudLayout(){const touch=IS_TOUCH;const side=ROOMX;const mmW=40,mmH=25;const hx=touch?28:4;
 // 44px MAP button sits in the top-right bezel; keep the minimap clear of it
 const reserve=touch?22:0;
 const mm=touch&&side>=mmW+6?{x:LW-mmW-reserve-((side-mmW)/2|0),y:20,w:mmW,h:mmH}:{x:LW-mmW-(touch?26:4)-reserve,y:3,w:mmW,h:mmH};
 const ix=hx+52,iend=touch?Math.min(mm.x,LW-26)-4:mm.x-4;return{hearts:{x:hx,y:3,w:48,h:16},gold:{x:hx,y:21,w:40,h:7},items:{x:ix,y:3,w:Math.max(20,iend-ix),h:12},gear:{x:ix,y:17,w:Math.max(20,iend-ix),h:10},mm}}
function hudBar(accent){const h=ROOMY-2;const g=bx.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(10,6,16,.92)');g.addColorStop(1,'rgba(10,6,16,.6)');bx.fillStyle=g;bx.fillRect(0,0,LW,h);
 bx.fillStyle=accent;bx.globalAlpha=.55;bx.fillRect(0,h-.5,LW,.5);bx.globalAlpha=.25;for(let x=(GS.t*.2)%12;x<LW;x+=12)bx.fillRect(x,h-1,4,.5);bx.globalAlpha=1}
function drawHUD(){const run=GS.run,P=run.P,L=hudLayout();hudBar(THEMES[run.room.theme||run.floor].accent);
 const hearts=Math.ceil(P.maxhp/2),low=P.hp<=2&&P.hp>0;
 for(let i=0;i<hearts;i++){const x=L.hearts.x+(i%6)*8,y=L.hearts.y+((i/6)|0)*8;const v=P.hp-i*2;const pul=low&&v>0?1+.14*Math.max(0,Math.sin(GS.t*.22)):1;spr(v>=2?'heart':v==1?'hearthalf':'heartempty',x+3.75,y+3.75,false,pul!=1?{sx:pul,sy:pul,dy:(pul-1)*-3.75}:{})}
 for(let i=0;i<P.shield;i++){const k=hearts+i;spr('shield',L.hearts.x+(k%6)*8+3.5,L.hearts.y+((k/6)|0)*8+3.75)}
 spr('coin_'+[0,1,2,3][(GS.t>>3)%4],L.gold.x+4,L.gold.y+3);text5s(bx,P.gold,L.gold.x+11,L.gold.y+1,'#ffd400');
 const fl=run.room.secretBoss?'F?':'F'+run.floor;text5s(bx,fl,L.gold.x+32,L.gold.y+1,THEMES[run.room.theme||run.floor].accent);
 const its=P.order;const per=Math.max(1,(L.items.w/13)|0);const show=its.slice(-per);drawGear(P,L.gear);show.forEach((k,i)=>{const s=SPR['i_'+k];const x=L.items.x+(i%per)*13,y=L.items.y+((i/per)|0)*13;
  bx.fillStyle='rgba(255,255,255,.07)';bx.fillRect(x-.5,y-.5,13,13);if(s)bx.drawImage(s.c,x,y,12,12)});
 drawMinimap(L.mm);
 const b=run.ents.find(e=>e.boss&&!e.dead);if(b&&b.st!='intro'){const w=150,x=(LW-w)/2|0,y=ROOMY+RPH-11;bx.fillStyle=INK;bx.fillRect(x-1.5,y-1.5,w+3,8);bx.fillStyle='#3a0a14';bx.fillRect(x,y,w,5);
  const fw=Math.max(0,w*b.hp/b.max);const c=b.st=='stun'?'#ffd400':'#ff2045';bx.fillStyle=c;bx.fillRect(x,y,fw,5);bx.fillStyle=mix(c,'#ffffff',.45);bx.fillRect(x,y,fw,1);bx.fillStyle=mix(c,'#000000',.4);bx.fillRect(x,y+4,fw,1);
  bx.fillStyle=INK;for(const t of[.7,.4,.15])bx.fillRect(x+w*t,y,.5,5);bx.fillStyle=INK;bx.fillRect(x-8,y-2,7,8);miniSkull(bx,x-7.5,y-1,'#ff2045');
  const nm=BOSSES[b.boss].name;text5o(bx,nm,(LW-text5w(nm))/2|0,y-7,'#fff')}
 if(P.hp<=2&&P.hp>0&&GS.t%60<30)text5o(bx,'IM LOSING MY HEAD OVER HERE',(LW-text5w('IM LOSING MY HEAD OVER HERE'))/2|0,ROOMY+RPH-11-(b?9:0),'#ff2045')}
function roomColor(r){return r.kind=='boss'?'#ff2045':r.kind=='treasure'?'#ffd400':r.kind=='shop'?'#48e070':r.kind=='secret'?'#ff2bd6':null}
function drawMinimap(m){const run=GS.run,cur=run.room;bx.fillStyle='rgba(0,0,0,.7)';bx.fillRect(m.x-1.5,m.y-1.5,m.w+3,m.h+3);bx.fillStyle='rgba(255,255,255,.15)';bx.fillRect(m.x-1.5,m.y-1.5,m.w+3,.5);const cw=7,ch=4;
 for(const r of run.F.rooms){if(r.hidden||!r.visited&&!r.seen)continue;if(r.kind=='secret'&&!r.visited&&!run.P.insider&&!Object.values(r.secretOpen).some(Boolean))continue;
  const gx=r.gx-cur.gx+2,gy=r.gy-cur.gy+2;if(gx<0||gy<0||gx>4||gy>4)continue;const x=m.x+gx*(cw+1),y=m.y+gy*(ch+1);
  bx.fillStyle=r===cur?(GS.t%40<28?'#ffffff':'#ffd400'):r.visited?'#8a8494':'#3a3644';bx.fillRect(x,y,cw,ch);bx.fillStyle='rgba(0,0,0,.35)';bx.fillRect(x,y+ch-.5,cw,.5);const c=roomColor(r);if(c){bx.fillStyle=c;bx.fillRect(x+2,y+1,3,2)}}}
function drawBigMap(){const run=GS.run;if(!run)return;bx.fillStyle='rgba(4,2,8,.86)';bx.fillRect(0,0,LW,LH);const cw=20,ch=12,g=3;
 const known=run.F.rooms.filter(r=>!r.hidden&&(r.visited||r.seen));if(!known.length)return;const minx=Math.min(...known.map(r=>r.gx)),maxx=Math.max(...known.map(r=>r.gx)),miny=Math.min(...known.map(r=>r.gy)),maxy=Math.max(...known.map(r=>r.gy));
 const W=(maxx-minx+1)*(cw+g),H=(maxy-miny+1)*(ch+g);const ox=(LW-W)/2|0,oy=((LH-H)/2|0)+6;const tt='FLOOR '+run.floor+'/'+MAX_FLOOR+' — '+THEMES[run.floor].name;text5o(bx,tt,(LW-text5w(tt))/2|0,8,'#ffd400');
 for(const r of known){if(r.kind=='secret'&&!r.visited&&!run.P.insider&&!Object.values(r.secretOpen).some(Boolean))continue;const x=ox+(r.gx-minx)*(cw+g),y=oy+(r.gy-miny)*(ch+g);
  for(const d in r.doors){if(!r.visited)continue;const[dx,dy]=DIRS[d];bx.fillStyle='#5a5466';bx.fillRect(x+cw/2-1+dx*(cw/2+1),y+ch/2-1+dy*(ch/2+1),2+(dx?1:0),2+(dy?1:0))}
  bx.fillStyle=INK;bx.fillRect(x-.5,y-.5,cw+1,ch+1);bx.fillStyle=r===run.room?(GS.t%30<20?'#fff':'#ffd400'):r.visited?'#8a8494':'#2e2a38';bx.fillRect(x,y,cw,ch);bx.fillStyle='rgba(255,255,255,.25)';bx.fillRect(x,y,cw,.5);const c=roomColor(r);
  if(c){bx.fillStyle=INK;bx.fillRect(x+6,y+2,8,8);if(r.kind=='boss')miniSkull(bx,x+7,y+3,c);else{bx.fillStyle=c;bx.fillRect(x+8,y+4,4,4)}}}
 const leg=[['#ff2045','BOSS'],['#ffd400','TREASURE'],['#48e070','SHOP'],['#ff2bd6','SECRET']];let lx=(LW-leg.reduce((a,l)=>a+text5w(l[1])+14,0))/2|0;
 for(const[c,n]of leg){bx.fillStyle=c;bx.fillRect(lx,LH-12,5,5);text5s(bx,n,lx+8,LH-12,'#ccc');lx+=text5w(n)+14}}
function drawBanner(){const B=GS.banner;if(!B)return;if(B.t>B.dur){GS.banner=null;return}const a=Math.min(1,B.t/8,(B.dur-B.t)/15);bx.globalAlpha=a;
 const y=ROOMY+18,w1=text5w(B.title,2),w2=B.sub?text5w(B.sub):0;const w=Math.max(w1,w2)+16,bh=B.sub?32:22,x0=(LW-w)/2|0;bx.fillStyle='rgba(6,3,10,.84)';bx.fillRect(x0,y-5,w,bh);
 bx.fillStyle=B.col;bx.fillRect(x0,y-5,w,.5);bx.fillRect(x0,y-5+bh-.5,w,.5);bx.fillRect(x0,y-5,.5,bh);bx.fillRect(x0+w-.5,y-5,.5,bh);
 const jx=B.t<10?(FX()-.5)*8|0:0;text5(bx,B.title,((LW-w1)/2|0)+jx+1,y,'#ff2bd6',2);text5(bx,B.title,((LW-w1)/2|0)+jx-1,y,'#00f0ff',2);text5(bx,B.title,((LW-w1)/2|0)+jx,y,B.col,2);
 if(B.sub)text5s(bx,B.sub,(LW-w2)/2|0,y+16,'#fff');bx.globalAlpha=1}
// ---- hub: ambient motes, forge embers + chimney smoke, animated NPCs, lit by lanterns ----
function hubAmbient(){const H=GS.hub;if(!H.amb){H.amb=[];for(let i=0;i<22;i++)H.amb.push({x:TILE+FX()*(RPW-2*TILE),y:TILE+FX()*(RPH-2*TILE),ph:FX()*TAU,col:FX()<.6?'#f6d36b':'#0b9191'})}
 for(const m of H.amb){m.ph+=.02;m.x+=Math.cos(m.ph)*.15;m.y+=Math.sin(m.ph*1.3)*.1-.02;if(m.y<TILE)m.y=RPH-TILE}
 if(GS.t%9==0)H.parts.push({x:56+(FX()-.5)*8,y:12,vx:(FX()-.5)*.2,vy:-.25-FX()*.2,life:40,col:FX()<.5?'#ff8a00':'#ffd400',s:1,ember:1});
 if(GS.t%14==0)H.parts.push({x:78,y:1,vx:.05+FX()*.1,vy:-.15,life:60,col:'#6a6a7a',s:2,smoke:1});
 if(GS.t%40==0)H.parts.push({x:184+(FX()-.5)*14,y:10,vx:0,vy:-.2,life:30,col:FX()<.5?'#00f0ff':'#ff2bd6',s:1})}
function drawHub(){const H=GS.hub,P=H.P;const ox=ROOMX,oy=ROOMY;bx.drawImage(H.room.bg,ox,oy,RPW,RPH);bx.save();bx.translate(ox,oy);
 const lights=[...roomLights(H.room)];
 for(const[lx,ly]of[[TILE*5+8,TILE+2],[TILE*9+8,TILE+2]]){lights.push({x:lx,y:ly,r:40*flick(lx),a:.9,col:'#ffd400',ga:.22});spr('flame_'+((GS.t>>2)%3),lx,ly-2)}
 lights.push({x:56,y:12,r:42*flick(3),a:1,col:'#ff8a00',ga:.3},{x:184,y:12,r:34,a:.9,col:'#00f0ff',ga:.22},{x:40,y:RPH-12,r:26,a:.8,col:'#9fe8ff',ga:.15});
 const actors=NPCS.map(n=>({n,y:n.ty*TILE+8})).concat([{p:1,y:P.y}]).sort((a,b)=>a.y-b.y);
 for(const a of actors){if(a.p){shadow(P.x,P.y+7,5.5);const h=heroPose(P);spr(h.name,P.x,P.y-3,h.flip);continue}
  const n=a.n,x=n.tx*TILE+8,y=n.ty*TILE+8;shadow(x,y+9,6.5);const t=GS.t+x*3;
  const fr=n.id=='smith'?[0,0,1,2,0,0,0,0][(t>>3)%8]:n.id=='wizard'?[0,1,2,1][(t>>4)%4]:(t%180<8?2:[0,1,0,0][(t>>4)%4]);
  spr('npc_'+n.id+'_'+fr,x,y-2,P.x<x);if(n.id=='smith'&&fr==2&&(t>>3)%8==3&&t%8==0)for(let i=0;i<4;i++)H.parts.push({x:x+7,y:y-4,vx:(FX()-.5)*1.2,vy:-FX()*1,life:14,col:'#ffd400',s:1});
  const d=Math.hypot(P.x-x,P.y-y);if(d<34){const s=IS_TOUCH?'WALK IN':'E: TALK';text5o(bx,s,x-text5w(s)/2,y+12,'#fff')}}
 for(const p of H.parts){bx.globalAlpha=p.smoke?Math.min(.5,p.life/60):Math.min(1,p.life/12);bx.fillStyle=p.col;if(p.smoke){bx.beginPath();bx.arc(p.x,p.y,Math.max(.5,1+(60-p.life)*.05),0,TAU);bx.fill()}else bx.fillRect(hd(p.x),hd(p.y),p.s*.5,p.s*.5)}bx.globalAlpha=1;
 lightLayer(THEMES.hub.dark,lights);drawRoomEmissive(H.room);
 bx.globalCompositeOperation='lighter';for(const m of H.amb||[]){const a=.4+.4*Math.sin(m.ph*3);bx.globalAlpha=a*.5;bx.drawImage(glow(m.col),m.x-3,m.y-3,6,6);bx.globalAlpha=a;bx.fillStyle=m.col;bx.fillRect(hd(m.x),hd(m.y),.5,.5)}bx.globalAlpha=1;bx.globalCompositeOperation='source-over';
 bx.restore();
 hudBar('#0b9191');const L=hudLayout();spr('coin_'+[0,1,2,3][(GS.t>>3)%4],L.hearts.x+4,8);text5s(bx,SAVE.gold+' GOLD BANKED',L.hearts.x+11,6,'#ffd400');
 text5s(bx,'THE CRYPT',L.hearts.x,18,'#0b9191');
 const ups=Object.keys(UPGRADES).map(k=>SAVE.up[k]).reduce((a,b)=>a+b,0);const s2='UPGRADES '+ups+'  RELICS '+SAVE.relics.length;text5s(bx,s2,Math.min(LW-text5w(s2)-(IS_TOUCH?30:4),LW-text5w(s2)-4),18,'#888')}
let TITLE_ROOM=null;
function drawTitleBg(){if(!TITLE_ROOM){TITLE_ROOM={kind:'normal',grid:makeLayout(RNG(5),'normal'),seed:9,doors:{n:1,s:1,w:1,e:1},secretDoors:{}};TITLE_ROOM.bg=bakeRoom(TITLE_ROOM,1)}
 const ox=ROOMX,oy=ROOMY;bx.drawImage(TITLE_ROOM.bg,ox,oy,RPW,RPH);bx.save();bx.translate(ox,oy);const t=GS.t;const lights=roomLights(TITLE_ROOM);
 const list=[['h_toasty_s_w',0],['h_butter_s_w',0],['h_glitch_s_w',0],['e_glitchling_',2],['e_watcher_',-1],['e_slop_',3],['e_ragetoaster_',2]];
 list.forEach(([n,k],i)=>{const x=((i*40+t*.4)%(RPW+40))-20,y=RPH/2+Math.sin(t*.05+i)*20;let name;if(k==0)name=n+((t>>3)%4);else if(k==-1)name=n+((t>>3)%2)+'0';else name=n+((t>>3)%k);
  shadow(x,y+8,5);spr(name,x,y,false,{split:i==2||i==3?1:0});if(i<3)lights.push({x,y,r:40,a:.8})});
 lightLayer(THEMES[1].dark,lights);drawRoomEmissive(TITLE_ROOM);bx.restore()}
// ---- frame composite + post fx ----
let prevBuf=mkc(8,8),pbx=prevBuf.getContext('2d');let ambientG=0;
let CAB=null,cax=null;
function ensurePost(){const PK=typeof POST==='number'?POST:2,w=LW*PK,h=LH*PK;
 if(fxb.width!=w||fxb.height!=h){fxb.width=w;fxb.height=h;fx.imageSmoothingEnabled=false}
 if(!CAB||CAB.width!=w||CAB.height!=h){CAB=mkc(w,h);cax=CAB.getContext('2d');cax.imageSmoothingEnabled=false}
 if(prevBuf.width!=w||prevBuf.height!=h){prevBuf.width=w;prevBuf.height=h;pbx.imageSmoothingEnabled=false}
 return PK}
function presentBuf(){
 const BW=buf.width,BH=buf.height,W=LW*SC,H=LH*SC,PK=ensurePost(),fw=fxb.width,fh=fxb.height;
 cx.imageSmoothingEnabled=false;cx.globalCompositeOperation='source-over';cx.globalAlpha=1;cx.fillStyle='#000';cx.fillRect(0,0,cv.width,cv.height);
 if(!SAVE.set.fx){GS.ca=GS.glitch=0;cx.drawImage(buf,0,0,BW,BH,OX,OY,W,H);return}
 if(FX()<.004&&GS.mode!='title')ambientG=3+FX.int(4);if(ambientG>0)ambientG--;
 const ca=Math.max(GS.ca>0?GS.ca*.25:0,ambientG?1.2:0);
 const g=GS.glitch>0?GS.glitch:ambientG;
 if(!ca&&!g){cx.drawImage(buf,0,0,BW,BH,OX,OY,W,H);if(GS.t%8==0){pbx.drawImage(buf,0,0,BW,BH,0,0,fw,fh)}return}
 // compose chromatic aberration + scanline glitch at POST resolution, then one screen blit
 cax.globalCompositeOperation='source-over';cax.globalAlpha=1;cax.drawImage(buf,0,0,BW,BH,0,0,fw,fh);
 fx.globalCompositeOperation='source-over';fx.globalAlpha=1;fx.drawImage(CAB,0,0);
 if(ca>0){
  const px=ca*PK;
  for(const[col,off]of[['#ff0000',px],['#00ffff',-px]]){
   cax.globalCompositeOperation='source-over';cax.drawImage(buf,0,0,BW,BH,0,0,fw,fh);
   cax.globalCompositeOperation='multiply';cax.fillStyle=col;cax.fillRect(0,0,fw,fh);
   fx.globalCompositeOperation='screen';fx.globalAlpha=.55;fx.drawImage(CAB,off,0);
  }
  fx.globalCompositeOperation='source-over';fx.globalAlpha=1;
 }
 if(g>0){const n=2+Math.min(8,g/3|0);
  for(let i=0;i<n;i++){const y=FX.int(LH),hh=2+FX.int(10),dx=(FX()-.5)*Math.min(24,g*1.5);
   fx.drawImage(CAB,0,y*PK,fw,hh*PK,dx*PK,y*PK,fw,hh*PK)}
  if(g>6)for(let i=0;i<4;i++){const bw=8+FX.int(24),bh=6+FX.int(16),sx=FX.int(LW-bw),sy=FX.int(LH-bh);
   fx.globalAlpha=.85;fx.drawImage(prevBuf,sx*PK,sy*PK,bw*PK,bh*PK,(sx+(FX()-.5)*12)*PK,sy*PK,bw*PK,bh*PK);fx.globalAlpha=1}
  if(GS.t%8==0)pbx.drawImage(fxb,0,0)}
 else if(GS.t%8==0)pbx.drawImage(fxb,0,0);
 cx.drawImage(fxb,0,0,fw,fh,OX,OY,W,H)}
function render(){bx.setTransform(HD,0,0,HD,0,0);bx.imageSmoothingEnabled=false;bx.fillStyle='#000';bx.fillRect(0,0,LW,LH);
 if(GS.run&&(GS.mode=='play'||GS.mode=='pause'||GS.mode=='panel'||GS.mode=='over'||GS.mode=='perk')){drawRun();drawHurt();drawHUD();if(GS.map)drawBigMap();drawBossIntro()}
 else if(GS.hub&&(GS.mode=='hub'||GS.mode=='panel'||GS.mode=='pause'||GS.mode=='select')){drawHub()}else{drawTitleBg()}
 drawBanner();
 presentBuf()}
let HURT_O=-1;function drawHurt(){const o=GS.hurtFlash>0?+(GS.hurtFlash/14).toFixed(2):0;if(o!==HURT_O){HURT_O=o;$('hurt').style.opacity=o}}

// ---- v0.3 render helpers: props, pickups, telegraphs, alarm lighting, speech bubbles, lore terminals, HUD gear, new bosses + intro card ----
function drawPuddle3(p){const a=Math.min(1,p.t/30);if(p.crumb){bx.globalAlpha=.8*a;for(let i=0;i<3;i++){bx.fillStyle=i%2?'#ff8a00':'#d88a2a';bx.fillRect(hd(p.x-3+i*2.5),hd(p.y-1+((i*7+GS.t>>3)%2)),1,1)}if(GS.t%8<4){bx.fillStyle='#ffd400';bx.fillRect(hd(p.x),hd(p.y-2),.5,.5)}}
 else{const s=SPR[p.name];if(s){bx.globalAlpha=.45*a;bx.drawImage(GS.t%4<2?s.red:s.cyn,hd(p.x-s.w/2),hd(p.y-3-s.h/2),s.w,s.h)}}bx.globalAlpha=1}
function drawMarks(run){for(const e of run.ents){if(!e.boss||!e.mark)continue;const ms=Array.isArray(e.mark)?e.mark:[e.mark];for(const m of ms){if(m.t!=null&&m.t<=0)continue;const pul=.3+.2*Math.sin(GS.t*.5);
 bx.globalAlpha=pul;bx.fillStyle='#ff2045';bx.beginPath();bx.ellipse(m.x,m.y,m.r,m.r*.7,0,0,TAU);bx.fill();bx.globalAlpha=.9;bx.strokeStyle='#ff2045';bx.lineWidth=.5;bx.beginPath();bx.ellipse(m.x,m.y,m.r,m.r*.7,0,0,TAU);bx.stroke();bx.globalAlpha=1}}}
function drawPick3(p,bob,lights){if(p.t=='portal'){const f=(GS.t>>3)%2;spr('portal_'+f,p.x,p.y,false,{split:GS.t%30<4?2:0});lights.push({x:p.x,y:p.y,r:40,col:p.back!=null?'#00f0ff':'#48e070',ga:.3});
  const s=p.back!=null?'BACK TO THE CRYPT':'SUSPICIOUS LINK';text5o(bx,s,p.x-text5w(s)/2,p.y+12,'#48e070');return}
 if(p.t=='blank'){shadow(p.x,p.y+4,3);spr('pk_blank',p.x,p.y+bob*.5);lights.push({x:p.x,y:p.y,r:16,col:'#f6d36b',ga:.15});return}
 const W=WEAPONS[p.id];shadow(p.x,p.y+5,6);spr('w_'+p.id,p.x,p.y-3+bob,false,{alpha:p.cool>0&&GS.t%8<4?.5:1});lights.push({x:p.x,y:p.y,r:22,col:W.col,ga:.18});if(GS.t%50<5)spr('sparkle',p.x+6,p.y-7+bob,false,{alpha:.8})}
function drawProp(p,lights){if(p.flash>0)p.flash--;const j=p.jit>0?(p.jit--,(FX()-.5)*1.5):0;const name=p.k=='table'&&p.flip?'p_tableF':'p_'+p.k;const s=SPR[name];
 shadow(p.px,p.py+7,7);spr(name,p.px+j,p.k=='vend'?p.py-5:p.py-1,false,{flash:p.flash>0});
 if(p.k=='screen'){const fr=STATIC[((GS.t>>2)+p.x)%4];bx.drawImage(fr,0,0,fr.width,fr.height,hd(p.px-6),hd(p.py-6),12,7);lights.push({x:p.px,y:p.py-3,r:18,col:'#9fe8ff',ga:.12})}
 if(p.k=='vend')lights.push({x:p.px,y:p.py-4,r:24,col:'#ff2045',ga:.14});if(p.k=='terminal')lights.push({x:p.px,y:p.py-4,r:20,col:'#48e070',ga:.16});
 if(p.k=='barrel'&&p.hp<4&&GS.t%10<5){bx.fillStyle='#ff2045';bx.fillRect(hd(p.px-.5),hd(p.py-12),1,2)}}
// alarm lighting: boss rooms + arena lockdowns get rotating red beacons and a pulsing red wash while hostiles are alive
function alarmOn(R){const run=GS.run;if(R.kind=='boss')return run.ents.some(e=>e.boss&&!e.dead&&e.st!='intro');return R.arena&&!R.cleared}
function alarmLights(R,lights){if(!alarmOn(R))return;const a=GS.t*.08;for(const[x,y]of[[22,10],[RPW-22,10]]){lights.push({x,y,r:40,a:.9,col:'#ff2045',ga:.35});lights.push({x:x+Math.cos(a)*50,y:y+30+Math.sin(a)*30,r:46,a:.5,col:'#ff2045',ga:.2})}
 for(const L of lights)if(L.col&&L.col!='#ff2045'&&GS.t%97<3)L.a=.2} // power flicker
function alarmOverlay(R){if(!alarmOn(R)||!SAVE.set.light)return;const k=.06+.06*Math.max(0,Math.sin(GS.t*.12));bx.globalAlpha=k;bx.fillStyle='#ff0030';bx.fillRect(TILE,TILE,RPW-2*TILE,RPH-2*TILE);bx.globalAlpha=1;
 for(const x of[22,RPW-22]){bx.fillStyle=INK;bx.fillRect(x-3,6,6,5);bx.fillStyle=GS.t%20<10?'#ff2045':'#8a0f25';bx.fillRect(x-2,7,4,3);bx.fillStyle='#ffffff';bx.fillRect(x-1,7,1,1)}}
function drawEbul3(b){if(b.delay>0){const k=1-b.delay/40;bx.globalAlpha=.4+.5*k;bx.strokeStyle=b.col;bx.lineWidth=.5;bx.beginPath();bx.arc(b.x,b.y,b.r+2*(1-k),0,TAU);bx.stroke();bx.globalAlpha=1;return false}
 if(b.lob){const k=1-b.life/(b.T||40),z=Math.sin(k*Math.PI)*28;shadow(b.x,b.y+2,3);bx.save();bx.translate(hd(b.x),hd(b.y-z));bx.rotate(b.spin);bx.fillStyle=INK;bx.fillRect(-4,-4,8,8);bx.fillStyle='#e0a050';bx.fillRect(-3.5,-3.5,7,7);bx.fillStyle='#f6d36b';bx.fillRect(-2.5,-2.5,5,5);bx.restore();return true}
 if(b.kind=='brick'){bx.fillStyle=INK;bx.fillRect(b.x-4.5,b.y-3,9,6);bx.fillStyle=b.col;bx.fillRect(b.x-4,b.y-2.5,8,5);bx.fillStyle='#ff8a00';bx.fillRect(b.x-4,b.y-2.5,8,1);return true}
 if(b.kind=='z'){text5o(bx,'Z',b.x-2,b.y-2,'#9be7ff');return true}return false}
function drawBubbles(run){for(const e of run.ents){if(e.dead||!e.say)continue;const s=e.say.s,w=text5w(s,.5)+4,x=clamp(e.x-w/2,TILE,RPW-TILE-w),y=e.y-e.r-15-Math.min(3,e.say.t*.3);const a=Math.min(1,(80-e.say.t)/12);bx.globalAlpha=a;
 bx.fillStyle=INK;bx.fillRect(x-.5,y-.5,w+1,5);bx.fillStyle='#ffffff';bx.fillRect(x,y,w,4);bx.fillRect(clamp(e.x,x+1,x+w-2),y+4,1,1.5);text5(bx,s,x+2,y+.75,'#111',.5);bx.globalAlpha=1}}
function drawLore(run){const P=run.P;const t=liveProps().find(p=>p.k=='terminal'&&Math.hypot(p.px-P.x,p.py-P.y)<26);if(!t)return;const s=LORE[run.room.lore||0];const words=s.split(' ');const lines=[''];for(const w of words){if((lines[lines.length-1]+' '+w).length>36)lines.push(w);else lines[lines.length-1]=(lines[lines.length-1]+' '+w).trim()}
 const h=lines.length*7+6,w=Math.max(...lines.map(l=>text5w(l)))+8,x=(RPW-w)/2,y=RPH-TILE-h-4;bx.fillStyle='rgba(2,14,6,.92)';bx.fillRect(x,y,w,h);bx.fillStyle='#48e070';bx.fillRect(x,y,w,.5);bx.fillRect(x,y+h-.5,w,.5);
 lines.forEach((l,i)=>text5(bx,l,x+4,y+3+i*7,'#48e070'));if(GS.t%30<15)bx.fillRect(x+4+text5w(lines[lines.length-1])+2,y+3+(lines.length-1)*7,3,5)}
function drawGear(P,g){let x=g.x;for(let i=0;i<Math.min(6,P.blanks);i++){spr('pk_blank_s',x+3,g.y+4);x+=7}if(P.blanks>6){text5s(bx,'+'+(P.blanks-6),x,g.y+2,'#f6d36b');x+=14}
 x+=3;if(P.wpn){const W=WEAPONS[P.wpn];spr('w_'+P.wpn,x+6,g.y+4);text5s(bx,P.ammo,x+14,g.y+2,P.ammo<5?'#ff2045':W.col);x+=14+text5w(String(P.ammo))+4}
 const rc=P.rollCd>0?P.rollCd/Math.round(40*P.rollCdMul):0;if(x+14<g.x+g.w){bx.fillStyle='rgba(255,255,255,.12)';bx.fillRect(x,g.y+6,12,2);bx.fillStyle=rc?'#888':'#48e070';bx.fillRect(x,g.y+6,12*(1-rc),2);text5(bx,'ROLL',x,g.y,'#888',.5)}}
function drawBoss3(e,lights){const D=BOSS3[e.boss],name=e.boss+'_'+bossFrame3(e),s=SPR[name];if(!s)return;
 if(e.lane){const L=e.lane;bx.save();bx.beginPath();bx.rect(TILE,TILE,RPW-2*TILE,RPH-2*TILE);bx.clip();bx.translate(L.x,L.y);bx.rotate(L.a);bx.globalAlpha=.16+.12*Math.sin(GS.t*.6);bx.fillStyle='#ff2045';bx.fillRect(0,-e.r,320,e.r*2);bx.globalAlpha=.75;
  const off=(GS.t*2)%18;for(let i=20+off;i<300;i+=18){bx.beginPath();bx.moveTo(i,-4);bx.lineTo(i+6,0);bx.lineTo(i,4);bx.lineTo(i+3,0);bx.fill()}bx.restore();bx.globalAlpha=1}
 const al=e.alpha??1,fl=e.boss=='blank'?Math.sin(GS.t*.06)*3-2:0;shadow(e.x,e.y+26,22*(e.boss=='insider'?1.2:1)*(.5+al*.5));const jit=e.st=='stun'?(FX()-.5)*2:0,dx=hd(e.x-32+jit),dy=hd(e.y-36+fl);
 bx.globalAlpha=al;if(e.st=='intro'&&GS.t%6<3||e.splitT>3){const o=e.st=='intro'?3:1.5;bx.globalAlpha=.7*al;bx.drawImage(s.red,dx-o,dy,64,64);bx.drawImage(s.cyn,dx+o,dy,64,64);bx.globalAlpha=al}
 const q=e.sq>0?e.sq/7*.06:0;bx.drawImage(e.face<0&&e.boss!='insider'?s.f:s.c,dx-q*32,dy+q*64,64*(1+q),64*(1-q));if(e.flash>2){bx.globalAlpha=.55*al;bx.drawImage(s.wh,dx,dy,64,64)}bx.globalAlpha=1;
 lights.push({x:e.x,y:e.y-8,r:56,a:.8,col:D.col,ga:.2});
 if(e.st=='stun')for(let i=0;i<4;i++){const a=GS.t*.12+i*TAU/4;miniSkull(bx,hd(e.x+Math.cos(a)*16-3),hd(e.y-40+Math.sin(a)*3),'#ffd400')}}
// boss intro card: letterbox bars slide in, name with RGB split + tear lines, subtitle, a big glitched portrait
function drawBossIntro(){const I=GS.bossIntro;if(!I)return;I.t++;const T=I.t,dur=120;if(T>dur||I.e.dead){GS.bossIntro=null;return}const e=I.e,B=BOSSES[e.boss];const k=Math.min(1,T/10,(dur-T)/12);
 const bh=26*k;bx.fillStyle='#000';bx.fillRect(0,0,LW,bh);bx.fillRect(0,LH-bh,LW,bh);bx.fillStyle='#ff2045';bx.fillRect(0,bh-.5,LW,.5);bx.fillRect(0,LH-bh,LW,.5);
 bx.globalAlpha=k*.55;bx.fillStyle='#000';bx.fillRect(0,LH/2-26,LW,52);bx.globalAlpha=k;
 const portrait=SPR[(e.v==null?e.boss:'fat'+e.v)+'_'+(e.v==null?'a':'a')];if(portrait){const px=LW*.12+(1-k)*-60;bx.globalAlpha=.6*k;bx.drawImage(portrait.red,px-3,LH/2-40,80,80);bx.drawImage(portrait.cyn,px+3,LH/2-40,80,80);bx.globalAlpha=k;bx.drawImage(portrait.c,px,LH/2-40,80,80)}
 const nm=B.name,x0=LW*.12+84,sc=text5w(nm,2)<=LW-x0-6?2:text5w(nm,1.5)<=LW-x0-6?1.5:1,w=text5w(nm,sc),x=Math.max(x0,(LW-w)/2)+(1-k)*80,y=LH/2-12,j=T<14||T%37<3?(FX()-.5)*6:0;
 text5(bx,nm,x+j+1.5,y,'#ff2bd6',sc);text5(bx,nm,x+j-1.5,y,'#00f0ff',sc);text5(bx,nm,x+j,y,'#ffffff',sc);
 text5s(bx,B.sub,x,y+15,'#ffd400');text5s(bx,'"'+B.intro+'"',x,y+24,'#ff8ac0');
 if(SAVE.set.fx&&(T<16||T%37<4)){for(let i=0;i<5;i++){const yy=FX()*LH,h=1+FX()*4;bx.fillStyle=FX()<.5?'rgba(255,43,214,.35)':'rgba(0,240,255,.35)';bx.fillRect(0,yy,LW,h)}GS.ca=Math.max(GS.ca,6)}bx.globalAlpha=1}

// ---- v0.4 render: terrain blocks, cages + prisoners, lit kegs, checkpoint flag, specials (airstrike, grenade, glitch ghost), bomber fuses,
// heavy laser sights, butter puddles, HUD gear (SPECIAL + lives), flag celebration card, hero intro freeze-frame ----
function v4Actors(R){const out=[];if(R.th)for(let i=0;i<91;i++)if(R.th[i]>0)out.push({v4:'terr',i,y:(((i/13)|0)+1)*TILE+13});
 if(R.flag&&R.kind=='start')out.push({v4:'flag',y:(R.flag.y+1)*TILE+15});return out}
function drawV4Actor(a,lights){const run=GS.run,R=run.room;
 if(a.v4=='terr'){const i=a.i,x=(i%13+1)*TILE+8,y=(((i/13)|0)+1)*TILE+8,k=R.tk[i]||'brick',f=R.th[i]/TERRAIN[k].hp,st=f>.67?0:f>.34?1:2;const j=R.tf[i]>0?(FX()-.5)*1.2:0;
  spr(terrSpr(R.theme||run.floor,k,st),x+j,y-1,false,{flash:R.tf[i]>2});return}
 if(a.v4=='flag'){const fx=(R.flag.x+1)*TILE+8,fy=(R.flag.y+1)*TILE+8;shadow(fx,fy+6,5);spr('flag_pole',fx,fy-6);const up=!!R.flagUp,k=up?clamp((GS.t-R.flagUp)/60,0,1):0;
  const cy=fy+10-k*26,fr=(GS.t>>3)%3;spr((up?'flag_':'flagd_')+fr,fx+8,cy-8);if(up){lights.push({x:fx+8,y:cy-6,r:30,col:'#ffd400',ga:.25});if(GS.t%40<4)spr('sparkle',fx+14,cy-12)}
  else if(GS.t%90<45)text5o(bx,'CHECKPOINT',fx-text5w('CHECKPOINT',.5)/2,fy+9,'#9aa4b0',.5)}}
{const _dp=drawProp;drawProp=function(p,lights){if(p.k=='cage'){if(p.flash>0)p.flash--;const j=p.jit>0?(p.jit--,(FX()-.5)*1.5):0;shadow(p.px,p.py+7,8);spr('p_cage_b',p.px+j,p.py-3);
  const hop=Math.abs(Math.sin(GS.t*.12))*1.5;spr('h_'+p.hero+'_d_'+((GS.t>>4)%2?'i1':'i0'),p.px+j,p.py-4-hop);spr('p_cage',p.px+j,p.py-3,false,{flash:p.flash>0});
  lights.push({x:p.px,y:p.py-4,r:26,col:'#48e070',ga:.16});if((GS.t+(p.x*40))%150<60)text5o(bx,'HELP!',p.px-text5w('HELP!',.5)/2,p.py-17,'#48e070',.5);return}
 _dp(p,lights);if(KEGS[p.k]&&p.k!='barrel'){const K=KEGS[p.k];lights.push({x:p.px,y:p.py-3,r:p.fuse>0?28:16,col:K.col,ga:p.fuse>0?.3:.1})}
 if(p.fuse>0&&isKeg(p)){if(GS.t%(p.fuse<20?4:8)<2)spr('p_'+p.k,p.px,p.py-1,false,{white:1,alpha:.7});bx.fillStyle=GS.t%4<2?'#ffd400':'#ff2045';bx.fillRect(hd(p.px-.5),hd(p.py-13),1,2);lights.push({x:p.px,y:p.py-10,r:20,col:'#ff8a00',ga:.3})}}}
function drawButter(p){const a=Math.min(1,p.t/40);bx.globalAlpha=.42*a;bx.fillStyle='#f6d36b';bx.beginPath();bx.ellipse(p.x,p.y,p.r,p.r*.55,0,0,TAU);bx.fill();bx.globalAlpha=.6*a;bx.fillStyle='#fff6d8';bx.fillRect(hd(p.x-p.r*.4),hd(p.y-p.r*.2),p.r*.5,.5);bx.globalAlpha=1}
function drawV4Top(run){const V=run.v4,P=run.P;
 for(const e of run.ents){if(e.dead)continue;if(e.t=='bomber'&&e.fuse>0){const k=e.fuse/(e.fuse0||110);bx.globalCompositeOperation='lighter';bx.globalAlpha=.5+.4*Math.sin(GS.t*(.3+(1-k)*.9));bx.drawImage(glow('#ff8a00'),e.x-8,e.y-17,16,16);bx.globalAlpha=1;bx.globalCompositeOperation='source-over';
   if(GS.t%(k<.35?4:10)<2){bx.globalAlpha=.6;spr(enemyFrame(e),e.x,e.y,e.face<0,{white:1});bx.globalAlpha=1}}
  if(e.t=='heavy'&&e.spin>0){bx.save();bx.beginPath();bx.rect(TILE,TILE,RPW-2*TILE,RPH-2*TILE);bx.clip();bx.strokeStyle='#ff2045';bx.globalAlpha=.35+.4*(GS.t%6<3);bx.lineWidth=.5;bx.beginPath();bx.moveTo(e.x+Math.cos(e.ga)*10,e.y+Math.sin(e.ga)*10-1);bx.lineTo(e.x+Math.cos(e.ga)*260,e.y+Math.sin(e.ga)*260);bx.stroke();bx.restore();bx.globalAlpha=1}}
 if(!V)return;
 for(const s of V.strikes){const k=s.t/s.at;if(k<0)continue;bx.strokeStyle=GS.t%8<4?'#ff2045':'#ffd400';bx.lineWidth=.5;bx.globalAlpha=.8;bx.beginPath();bx.arc(s.x,s.y,Math.max(1,4+8*(1-Math.min(1,k))),0,TAU);bx.stroke();bx.fillRect(s.x-6,s.y,12,.5);bx.fillRect(s.x,s.y-6,.5,12);bx.globalAlpha=1;
  if(k>.55){const z=(1-k)/.45*110;shadow(s.x,s.y+2,3+4*(1-z/110));bx.save();bx.translate(hd(s.x),hd(s.y-z));bx.rotate(GS.t*.3+s.at);const sp=SPR.v4_toast;bx.drawImage(sp.c,-sp.w/2,-sp.h/2,sp.w,sp.h);bx.restore()}}
 if(V.jet){const s=SPR.v4_jet;bx.drawImage(s.c,hd(V.jet.x-s.w/2),hd(V.jet.y-s.h/2),s.w,s.h);for(let i=0;i<4;i++){bx.fillStyle=i%2?'#ffd400':'#ff8a00';bx.fillRect(hd(V.jet.x-s.w/2-4-i*4),hd(V.jet.y+(FX()-.5)*2),2,1)}}
 for(const n of V.nades){shadow(n.x,n.y+3,3);bx.save();bx.translate(hd(n.x),hd(n.y+n.z-2));bx.rotate(n.spin);const s=SPR.v4_nade;bx.drawImage(n.t<16&&GS.t%4<2?s.wh:s.c,-s.w/2,-s.h/2,s.w,s.h);bx.restore();if(n.t<20)text5o(bx,String(Math.ceil(n.t/16)),n.x-1,n.y+n.z-14,'#ffd400',.5)}
 for(const g of V.ghosts){const s=SPR[g.name];if(!s)continue;bx.globalAlpha=.5+.3*(GS.t%4<2);bx.drawImage(GS.t%4<2?s.red:s.cyn,hd(g.x-s.w/2+(FX()-.5)*3),hd(g.y-3-s.h/2),s.w,s.h);bx.globalAlpha=1}
 for(const f of V.fx){if(f.k!='freed')continue;const t=f.t,z=t<30?Math.sin(t/30*Math.PI)*22:0,name='h_'+f.hero+'_d_'+(t<30?'a':'i'+((t>>3)%2));shadow(f.x,f.y+6,5);
  if(t>50&&GS.t%4<2)continue;spr(name,f.x,f.y-4-z,false,{split:t>50?2:0});if(t>28&&t<62)text5o(bx,'THANKS BRO!',f.x-text5w('THANKS BRO!',.5)/2,f.y-26,'#48e070',.5)}}
{const _dpl=drawPlayer;drawPlayer=function(P){if(P.roll&&P.roll.slide&&!(GS.run&&GS.run.over)){const h=heroPose(P),s=SPR[h.name];shadow(P.x,P.y+7,6);bx.save();bx.translate(hd(P.x),hd(P.y-1));bx.rotate((P.roll.dx>=0?1:-1)*.9);
  bx.globalAlpha=.6;bx.drawImage(s.red,-s.w/2-1.5,-s.h/2,s.w,s.h);bx.globalAlpha=1;bx.drawImage(h.flip?s.f:s.c,-s.w/2,-s.h/2,s.w,s.h);bx.restore();for(let i=1;i<4;i++){bx.globalAlpha=.25/i;bx.fillStyle='#f6d36b';bx.fillRect(hd(P.x-P.roll.dx*i*5-3),hd(P.y+3-P.roll.dy*i*5),6,2)}bx.globalAlpha=1;return}
 if(P.specIF>0&&GS.t%4<2){const h=heroPose(P),s=SPR[h.name];bx.globalAlpha=.7;bx.drawImage(s.cyn,hd(P.x-s.w/2+2),hd(P.y-3-s.h/2),s.w,s.h);bx.globalAlpha=1}_dpl(P)}}
// HUD gear row: blanks, weapon + ammo, ROLL bar, SPECIAL bar, extra lives
drawGear=function(P,g){let x=g.x;for(let i=0;i<Math.min(6,P.blanks);i++){spr('pk_blank_s',x+3,g.y+4);x+=7}if(P.blanks>6){text5s(bx,'+'+(P.blanks-6),x,g.y+2,'#f6d36b');x+=14}
 x+=3;if(P.wpn){const W=WEAPONS[P.wpn];spr('w_'+P.wpn,x+6,g.y+4);text5s(bx,P.ammo,x+14,g.y+2,P.ammo<5?'#ff2045':W.col);x+=14+text5w(String(P.ammo))+4}
 const rc=P.rollCd>0?P.rollCd/Math.round(40*P.rollCdMul):0;if(x+14<g.x+g.w){bx.fillStyle='rgba(255,255,255,.12)';bx.fillRect(x,g.y+6,12,2);bx.fillStyle=rc?'#888':'#48e070';bx.fillRect(x,g.y+6,12*(1-rc),2);text5(bx,'ROLL',x,g.y,'#888',.5)}x+=15;
 const S=SPECIALS[P.hero];if(S&&x+16<g.x+g.w){const sc=P.specCd>0?P.specCd/Math.round(S.cd*(P.specMul||1)):0;const w=Math.max(14,text5w(S.short,.5));bx.fillStyle='rgba(255,255,255,.12)';bx.fillRect(x,g.y+6,w,2);
  bx.fillStyle=sc?'#7a4a70':(GS.t%30<15?'#ff2bd6':'#ff8ad8');bx.fillRect(x,g.y+6,w*(1-sc),2);text5(bx,S.short,x,g.y,sc?'#888':'#ff8ad8',.5);x+=w+3}
 if(P.lives>0&&x+14<g.x+g.w){spr('v4_life',x+3,g.y+4);text5s(bx,'x'+P.lives,x+7,g.y+2,'#48e070');if(P.swapTo&&SAVE.set.broswap&&x+30<g.x+g.w){const s=SPR['h_'+P.swapTo+'_d_i0'];if(s)bx.drawImage(s.c,x+20,g.y-1,s.w*.55,s.h*.55)}}};
// flag celebration card (floor boss down -> checkpoint flag goes up)
function drawFlagCel(){const C=GS.flagCel;if(!C)return;if(GS.mode=='play')C.t++;const T=C.t,dur=170;if(T>dur||!GS.run){GS.flagCel=null;return}const k=Math.min(1,T/10,(dur-T)/14);
 const w=170,h=92,x=(LW-w)/2|0,y=ROOMY+18;bx.globalAlpha=k;bx.fillStyle='rgba(4,2,10,.9)';bx.fillRect(x,y,w,h);bx.fillStyle='#ffd400';bx.fillRect(x,y,w,.5);bx.fillRect(x,y+h-.5,w,.5);bx.fillRect(x,y,.5,h);bx.fillRect(x+w-.5,y,.5,h);
 const g=bx.createLinearGradient(0,y,0,y+h);g.addColorStop(0,'#1a0b2e');g.addColorStop(1,'#3a1240');bx.fillStyle=g;bx.fillRect(x+1,y+1,w-2,h-2);
 for(const f of C.fw){const t=T-f.t0;if(t<0||t>34)continue;const fx2=x+f.x*w,fy2=y+f.y*h,r=t*.9;bx.globalAlpha=k*Math.max(0,1-t/34);bx.fillStyle=f.col;for(let i=0;i<12;i++){const a=i*TAU/12;bx.fillRect(fx2+Math.cos(a)*r,fy2+Math.sin(a)*r+t*t*.004,1,1)}}bx.globalAlpha=k;
 const px=x+34,py=y+h-8;bx.fillStyle='#5c6570';bx.fillRect(px-6,py,14,4);spr('flag_pole',px+1,py-24);const pr=clamp((T-12)/55,0,1),ease=1-Math.pow(1-pr,3);spr((pr>=1?'flag_':'flagd_')+((GS.t>>3)%3),px+9,py-12-ease*28);
 if(pr>=1&&T<pr*80+10)GS.ca=Math.max(GS.ca,4);const tx=x+62,sc=1.5,j=T<18?(FX()-.5)*3:0;
 text5(bx,'CHECKPOINT!',tx+j+1,y+20,'#ff2bd6',sc);text5(bx,'CHECKPOINT!',tx+j-1,y+20,'#00f0ff',sc);text5(bx,'CHECKPOINT!',tx+j,y+20,'#ffffff',sc);
 text5s(bx,'FLOOR '+C.floor+' CLEARED',tx,y+36,'#ffd400');text5s(bx,'FLAG RAISED IN THE START ROOM',tx,y+46,'#9aa4b0',.5);text5s(bx,'+1 BLANK  +1 HEART',tx,y+56,'#48e070');
 if(T>40&&T%30<20)text5s(bx,'#ITIA',tx,y+70,'#ff8ac0');bx.globalAlpha=1}
// over-the-top hero intro: slashed colour band, giant Skull, name + nickname + one-liner, film-freeze flash
function drawHeroIntro(){const I=GS.heroIntro;if(!I)return;const T=I.t,H=HEROES[I.hero],X=HERO_INTRO[I.hero]||{title:H.tag,line:''};const k=Math.min(1,(T+1)/6,(I.dur-T)/10);if(k<=0)return;
 bx.globalAlpha=.8*k;bx.fillStyle='#000';bx.fillRect(0,0,LW,LH);bx.globalAlpha=k;const sl=Math.min(1,T/8),c=H.col;
 bx.fillStyle=mix(c,'#000000',.55);bx.beginPath();bx.moveTo(0,LH*.26);bx.lineTo(LW*sl,LH*.26-LW*sl*.12);bx.lineTo(LW*sl,LH*.7-LW*sl*.12);bx.lineTo(0,LH*.7);bx.fill();
 bx.fillStyle=c;bx.beginPath();bx.moveTo(0,LH*.3);bx.lineTo(LW*sl,LH*.3-LW*sl*.12);bx.lineTo(LW*sl,LH*.66-LW*sl*.12);bx.lineTo(0,LH*.66);bx.fill();
 bx.globalAlpha=.35*k;bx.fillStyle='#ffffff';for(let i=0;i<14;i++){const yy=(i*37%100)/100*LH*.36+LH*.3-((i*53)%40),xx=((i*71+T*9)%(LW+80))-40;bx.fillRect(LW-xx,yy,18+(i*13)%30,.5)}bx.globalAlpha=k;
 const s=SPR['h_'+I.hero+'_d_a']||SPR['h_'+I.hero+'_d_i0'];const sc=4,sw=s.w*sc,sh=s.h*sc,sx=LW*.06+(1-Math.min(1,T/10))*-80,sy=LH*.5-sh/2-4;
 bx.globalAlpha=.65*k;bx.drawImage(s.red,sx-3,sy,sw,sh);bx.drawImage(s.cyn,sx+3,sy,sw,sh);bx.globalAlpha=k;bx.drawImage(s.c,sx,sy,sw,sh);
 const x0=sx+sw+8,nm=H.name,ns=text5w(nm,2.5)<=LW-x0-6?2.5:text5w(nm,2)<=LW-x0-6?2:1.5,j=T<12||T%41<3?(FX()-.5)*5:0,y0=LH*.5-30+(1-Math.min(1,T/12))*30;
 text5s(bx,I.swap?'BRO SWAP!':'SKULL DEPLOYED!',x0,y0-12,'#ffffff');text5(bx,nm,x0+j+1.5,y0,'#ff2bd6',ns);text5(bx,nm,x0+j-1.5,y0,'#00f0ff',ns);text5(bx,nm,x0+j,y0,'#ffffff',ns);
 const ts=text5w(X.title,1.5)<=LW-x0-6?1.5:1;text5(bx,X.title,x0+.5,y0+ns*7+5.5,'#000',ts);text5(bx,X.title,x0,y0+ns*7+5,'#ffffff',ts);text5s(bx,'"'+X.line+'"',x0,y0+ns*7+7+ts*7,'#000000');
 const S=SPECIALS[I.hero];if(S)text5s(bx,'SPECIAL: '+S.name,x0,y0+ns*7+18+ts*7,'#ffffff',.5);
 if(T<4){bx.globalAlpha=(4-T)/4*.8;bx.fillStyle='#ffffff';bx.fillRect(0,0,LW,LH)}bx.globalAlpha=k;if(T>30&&T%30<18){const m=IS_TOUCH?'TAP TO GO':'PRESS ANY KEY';text5s(bx,m,LW-text5w(m,.5)-6,LH-10,'#ffd400',.5)}
 bx.fillStyle='#000';bx.fillRect(0,0,LW,14*k);bx.fillRect(0,LH-14*k,LW,14*k);bx.globalAlpha=1;if(T<14||T%41<4)GS.ca=Math.max(GS.ca,6)}
{const _dbi=drawBossIntro;drawBossIntro=function(){_dbi();drawFlagCel();drawHeroIntro()}}
{const _db=drawBanner;drawBanner=function(){if(GS.heroIntro&&GS.run&&(GS.mode=='play'||GS.mode=='pause'))return;_db()}}

// ---- v0.4.1 render: held guns (behind body when aiming up, flipped when aiming left), muzzle flash at the tip,
// crack/flash stages on obstacle props and baked furniture, gun on the hero intro card ----
function drawGunSpr(id,hx,hy,ang,sc,kick,flash){const G=GUNS[id];if(!G)return;const s=SPR[G.spr];if(!s)return;
 const flip=Math.cos(ang)<0;bx.save();bx.translate(hd(hx),hd(hy));bx.rotate(ang);if(flip)bx.scale(1,-1);
 const ox=(-G.gx-(kick||0))*sc,oy=-G.gy*sc;bx.drawImage(s.c,ox,oy,s.w*sc,s.h*sc);
 if(flash){const fx=(G.mx-G.gx-(kick||0))*sc,fy=(G.my-G.gy)*sc;bx.globalCompositeOperation='lighter';bx.globalAlpha=.95;
  bx.fillStyle='#fff7c0';bx.fillRect(fx-1,fy-1.5,4*sc*.35,3*sc*.35);bx.fillStyle='#ffb040';bx.fillRect(fx+1*sc*.3,fy-1,3*sc*.35,2*sc*.35);
  bx.globalAlpha=.55;bx.drawImage(glow('#ffd400'),fx-6,fy-6,12,12);bx.globalAlpha=1;bx.globalCompositeOperation='source-over'}
 bx.restore()}
function drawGun(P){if(!P||P.roll&&!P.roll.slide)return;const[hx,hy]=gunHand(P),a=gunAngle(P),kick=P.gunKick||0;
 const flash=P.fireT!=null&&GS.t-P.fireT<5;drawGunSpr(gunId(P),hx,hy,a,1,kick,flash)}
{const _dpl=drawPlayer;drawPlayer=function(P){const run=GS.run,hide=P.inv>0&&!P.roll&&(GS.t>>2)%2&&!(run&&run.over);
  if(hide||(run&&run.over))return _dpl(P);
  const up=P.aim&&P.aim[1]<-.28;if(up)drawGun(P);_dpl(P);if(!up)drawGun(P)}}
function crackStage(p){if(!p||p.dead||p.maxhp==null)return-1;const f=p.hp/p.maxhp;return f>.67?-1:f>.34?0:1}
function drawCracks(p){const st=crackStage(p);if(st<0&&!(p.flash>0))return;const x=p.px,y=p.py;
 if(st>=0){const s=SPR[st==0?'crack1':'crack2'];if(s){bx.globalAlpha=st==0?.75:.95;bx.drawImage(s.c,hd(x-8),hd(y-8),16,16);bx.globalAlpha=1}}
 if(p.flash>0){bx.globalAlpha=.35+p.flash*.08;bx.fillStyle='#ffffff';bx.fillRect(hd(x-7),hd(y-8),14,15);bx.globalAlpha=1}}
{const _dp=drawProp;drawProp=function(p,lights){_dp(p,lights);if(isObstacle(p))drawCracks(p)}}
{const _top=drawV4Top;drawV4Top=function(run){const R=run&&run.room;if(R&&R.furn)for(const p of R.furn){if(p.dead)continue;drawCracks(p);if(p.flash>0)p.flash--;if(p.jit>0)p.jit--}_top(run)}}
// full intro rewrite: leave a gun gutter so the held firearm never covers name, title, one-liner or special
drawHeroIntro=function(){const I=GS.heroIntro;if(!I)return;const T=I.t,H=HEROES[I.hero],X=HERO_INTRO[I.hero]||{title:H.tag,line:''};const k=Math.min(1,(T+1)/6,(I.dur-T)/10);if(k<=0)return;
 bx.globalAlpha=.8*k;bx.fillStyle='#000';bx.fillRect(0,0,LW,LH);bx.globalAlpha=k;const sl=Math.min(1,T/8),c=H.col;
 bx.fillStyle=mix(c,'#000000',.55);bx.beginPath();bx.moveTo(0,LH*.26);bx.lineTo(LW*sl,LH*.26-LW*sl*.12);bx.lineTo(LW*sl,LH*.7-LW*sl*.12);bx.lineTo(0,LH*.7);bx.fill();
 bx.fillStyle=c;bx.beginPath();bx.moveTo(0,LH*.3);bx.lineTo(LW*sl,LH*.3-LW*sl*.12);bx.lineTo(LW*sl,LH*.66-LW*sl*.12);bx.lineTo(0,LH*.66);bx.fill();
 bx.globalAlpha=.35*k;bx.fillStyle='#ffffff';for(let i=0;i<14;i++){const yy=(i*37%100)/100*LH*.36+LH*.3-((i*53)%40),xx=((i*71+T*9)%(LW+80))-40;bx.fillRect(LW-xx,yy,18+(i*13)%30,.5)}bx.globalAlpha=k;
 const s=SPR['h_'+I.hero+'_d_a']||SPR['h_'+I.hero+'_d_i0'];const sc=4,sw=s.w*sc,sh=s.h*sc,sx=LW*.06+(1-Math.min(1,T/10))*-80,sy=LH*.5-sh/2-4;
 bx.globalAlpha=.65*k;bx.drawImage(s.red,sx-3,sy,sw,sh);bx.drawImage(s.cyn,sx+3,sy,sw,sh);bx.globalAlpha=k;bx.drawImage(s.c,sx,sy,sw,sh);
 // gun in the right hand, pointing right, fully to the left of the text column
 const G=GUNS[I.hero],gsc=3.2,hx=sx+sw*.70,hy=sy+sh*.64,ang=.06;
 const muzzleR=hx+Math.cos(ang)*((G.mx-G.gx)*gsc)+8;
 drawGunSpr(I.hero,hx,hy,ang,gsc,0,T%18<5);
 const x0=Math.max(sx+sw+8,muzzleR+6),nm=H.name,room=LW-x0-6;
 const ns=text5w(nm,2.5)<=room?2.5:text5w(nm,2)<=room?2:1.5,j=T<12||T%41<3?(FX()-.5)*5:0,y0=LH*.5-30+(1-Math.min(1,T/12))*30;
 text5s(bx,I.swap?'BRO SWAP!':'SKULL DEPLOYED!',x0,y0-12,'#ffffff');text5(bx,nm,x0+j+1.5,y0,'#ff2bd6',ns);text5(bx,nm,x0+j-1.5,y0,'#00f0ff',ns);text5(bx,nm,x0+j,y0,'#ffffff',ns);
 const ts=text5w(X.title,1.5)<=room?1.5:1;text5(bx,X.title,x0+.5,y0+ns*7+5.5,'#000',ts);text5(bx,X.title,x0,y0+ns*7+5,'#ffffff',ts);text5s(bx,'"'+X.line+'"',x0,y0+ns*7+7+ts*7,'#000000');
 const S=SPECIALS[I.hero];if(S)text5s(bx,'SPECIAL: '+S.name,x0,y0+ns*7+18+ts*7,'#ffffff',.5);
 if(T<4){bx.globalAlpha=(4-T)/4*.8;bx.fillStyle='#ffffff';bx.fillRect(0,0,LW,LH)}bx.globalAlpha=k;if(T>30&&T%30<18){const m=IS_TOUCH?'TAP TO GO':'PRESS ANY KEY';text5s(bx,m,LW-text5w(m,.5)-6,LH-10,'#ffd400',.5)}
 bx.fillStyle='#000';bx.fillRect(0,0,LW,14*k);bx.fillRect(0,LH-14*k,LW,14*k);bx.globalAlpha=1;if(T<14||T%41<4)GS.ca=Math.max(GS.ca,6)}

// ---- v0.5 render: pit voids, traps, skull mini-bosses, HUD bar, map marks, curses, hover/fall ----
if(!SFX.slam)SFX.slam=SFX.hit||SFX.hurt;
if(!SFX.shatter)SFX.shatter=SFX.glitch||SFX.hit;
if(!SFX.dull)SFX.dull=SFX.glitch||SFX.hit;

function drawPits(R){if(!R||!R.pits)return;const t=GS.t;
 for(let y=0;y<7;y++)for(let x=0;x<13;x++){if(!R.pits[y*13+x])continue;
  const px=TILE+x*TILE,py=TILE+y*TILE;
  bx.fillStyle='#050208';bx.fillRect(px,py,TILE,TILE);
  bx.fillStyle='#0c0718';bx.fillRect(px+2,py+3,TILE-4,TILE-5);
  bx.fillStyle='#000';bx.beginPath();bx.ellipse(px+8,py+10,5,3.2,0,0,TAU);bx.fill();
  for(let i=0;i<TILE;i++){if(((t+x*7+y*13+i*3)&7)<2){bx.globalAlpha=.6;bx.fillStyle=i%2?'#ff2bd6':'#00f0ff';
   bx.fillRect(px+i,py,1,1);bx.fillRect(px+i,py+TILE-1,1,1);bx.fillRect(px,py+i,1,1);bx.fillRect(px+TILE-1,py+i,1,1)}}
  bx.globalAlpha=.35;bx.fillStyle='#7a2cff';bx.fillRect(px+3+(t+x)%3,py+TILE-3,TILE-6,1);bx.globalAlpha=1}}

function trapSprite(t){const k=t.k;
 if(k=='spike')return 'tr_spike_'+(t.st=='up'?2:t.st=='tell'?1:0);
 if(k=='zap')return 'tr_zap_'+(t.st=='on'?1:0);
 if(k=='slick')return 'tr_slick';
 if(k=='plate')return 'tr_plate_'+(t.st=='in'?1:0);
 if(k=='turret')return 'tr_turret';
 if(k=='wheel')return t.crush?('tr_crush_'+(t.slam>16?1:t.slam>0?2:0)):('tr_wheel_'+((GS.t>>2)%3));
 return null}

function drawFloorTraps(R){const off=V5&&GS.run&&(V5().trapOff>0);for(const t of (R&&R.tl)||[]){
  if(t.k=='wheel')continue; // y-sorted as an actor
  const n=trapSprite(t);if(!n||!SPR[n])continue;
  const a=off?.45:1;const flip=t.k=='turret'&&(t.dir=='w'||t.dir=='n');
  spr(n,t.px,t.py+(t.k=='spike'&&t.st=='up'?-2:0),flip,{alpha:a});
  if(t.st=='tell'&&!GS.muteTell){bx.globalAlpha=.35+.2*Math.sin(GS.t*.4);bx.fillStyle='#ff8a00';bx.fillRect(t.px-7,t.py-7,14,14);bx.globalAlpha=1}}
 const V=GS.run&&GS.run.v5;if(!V)return;
 for(const c of V.coins||[]){spr('coin_'+((GS.t>>2)%4),c.x,c.y);bx.globalAlpha=.5;bx.fillStyle='#ff2045';bx.beginPath();bx.arc(c.x,c.y,6+Math.sin(GS.t*.3),0,TAU);bx.stroke();bx.globalAlpha=1}
 for(const s of V.spikes||[]){const up=s.t<=s.up,k=up?Math.min(1,(s.up-s.t)/6):0;
  if(s.crystal){const h=4+k*16;bx.fillStyle=up?'#ffb0e0':'#ff8a0088';_P(bx,[s.x-4,s.y+6,s.x,s.y+6-h,s.x+4,s.y+6],up?'#ffb0e0':'#ff8a0088');bx.fillStyle='#ffffffaa';if(up)bx.fillRect(s.x-1,s.y+2-h,1,h*.5)}
  else if(up)spr('tr_spike_2',s.x,s.y-2);else if(!GS.muteTell){bx.globalAlpha=.4;bx.fillStyle='#ff8a00';bx.fillRect(s.x-6,s.y-6,12,12);bx.globalAlpha=1}}}

function drawV5TrapActor(t,lights){const n=trapSprite(t);if(!n)return;spr(n,t.wx||t.px,t.wy||t.py,false);if(t.crush)lights.push({x:t.wx||t.px,y:t.wy||t.py,r:22,col:'#ff8a00',ga:.15})}

function drawMini(e,lights){const M=MINIS[e.mini];if(!M)return;
 const fly=(e.fly?Math.sin((e.anim||GS.t)*.12)*3-5:0)+(e.st=='dive'?8:0);
 const lift=e.mini=='scream'?-10:e.mini=='totem'?-22:e.mini=='quartz'?-10:e.mini=='winged'?-8:e.mini=='pyrite'?-4:0;
 shadow(e.x,e.y+e.r+1,e.r*.95);
 const name=miniSpr(e),split=(e.ph>1&&e.mini=='scream')?2:0;
 spr(name,e.x,e.y+fly+lift,e.face<0,{flash:e.flash>0,split,alpha:e.st=='intro'?.85:1});
 if(e.mini=='mirror'&&e.shiny&&e.dullT<=0){bx.globalAlpha=.25+.15*Math.sin(GS.t*.2);bx.fillStyle='#e8e0ff';bx.beginPath();bx.ellipse(hd(e.x+6),hd(e.y-8),6,9,0,0,TAU);bx.fill();bx.globalAlpha=1}
 if(e.mini=='quartz'&&e.crown>0&&e.st!='shatter'){lights.push({x:e.x,y:e.y-22,r:18+e.crown*2,col:'#ffb0e0',ga:.16})}
 lights.push({x:e.x,y:e.y-6,r:36,col:M.col,ga:.2});
 if(e.st=='intro'){const pulse=.5+.5*Math.sin(GS.t*.25);bx.globalAlpha=.25*pulse;bx.strokeStyle=M.col;bx.lineWidth=2;bx.beginPath();bx.arc(e.x,e.y,e.r+8+pulse*4,0,TAU);bx.stroke();bx.globalAlpha=1}}

function drawMiniBar(){const run=GS.run;if(!run)return;
 const group=run.ents.filter(e=>e.mini&&!e.dead);if(!group.length)return;
 const lead=group.find(e=>e.st!='intro')||group[0];if(!lead||lead.st=='intro')return;
 const M=MINIS[lead.mini];if(!M)return;
 let hp=0,max=0;
 if(lead.mini=='poly'){for(const e of group)if(e.mini=='poly'){hp+=e.hp;max+=e.max}}
 else if(lead.mini=='totem'&&lead.headHp){hp=lead.headHp.reduce((a,c)=>a+Math.max(0,c),0);max=lead.max*3}
 else{hp=lead.hp;max=lead.max}
 const w=150,x=(LW-w)/2|0,y=ROOMY+RPH-11;bx.fillStyle=INK;bx.fillRect(x-1.5,y-1.5,w+3,8);bx.fillStyle='#2a1020';bx.fillRect(x,y,w,5);
 const fw=Math.max(0,w*hp/Math.max(1,max));bx.fillStyle=M.col;bx.fillRect(x,y,fw,5);bx.fillStyle=mix(M.col,'#ffffff',.45);bx.fillRect(x,y,fw,1);
 bx.fillStyle=INK;for(const t of[.7,.4,.15])bx.fillRect(x+w*t,y,.5,5);
 bx.fillStyle=INK;bx.fillRect(x-8,y-2,7,8);miniSkull(bx,x-7.5,y-1,M.col);
 text5o(bx,M.name,(LW-text5w(M.name))/2|0,y-7,'#fff')}

function drawMiniIntro(){const I=GS.miniIntro;if(!I)return;I.t++;const T=I.t,dur=110,e=I.e,M=e&&MINIS[e.mini];
 if(T>dur||!e||e.dead){GS.miniIntro=null;return}if(!M)return;
 const k=Math.min(1,T/10,(dur-T)/12);if(k<=0)return;
 bx.globalAlpha=k;bx.fillStyle='rgba(6,2,10,.72)';bx.fillRect(0,0,LW,LH);
 const title=M.name,sub=M.sub||'',line=M.intro||'';
 const w1=text5w(title,2),w2=text5w(sub),w3=text5w(line);
 text5(bx,title,((LW-w1)/2|0)+1,42,'#ff2bd6',2);text5(bx,title,((LW-w1)/2|0)-1,42,'#00f0ff',2);text5(bx,title,(LW-w1)/2|0,42,M.col,2);
 text5s(bx,sub,(LW-w2)/2|0,62,'#fff');text5s(bx,line,(LW-w3)/2|0,78,'#c9ccd6');
 const sprn=e.mini=='poly'?'mb_poly_lead_0':e.mini=='totem'?'mb_totem_0':('mb_'+e.mini+'_0');
 if(SPR[sprn])spr(sprn,LW/2,LH/2+8,false,{sx:1.1,sy:1.1});bx.globalAlpha=1}

function drawV5Overlay(){if(GS.blind>0){const a=.5+.25*Math.min(1,GS.blind/20);bx.fillStyle='rgba(4,0,12,'+a+')';bx.fillRect(ROOMX,ROOMY,RPW,RPH);
  const P=GS.run&&GS.run.P;if(P){bx.save();bx.globalCompositeOperation='destination-out';const g=bx.createRadialGradient(ROOMX+P.x,ROOMY+P.y,8,ROOMX+P.x,ROOMY+P.y,46);
   g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(1,'rgba(0,0,0,0)');bx.fillStyle=g;bx.fillRect(ROOMX,ROOMY,RPW,RPH);bx.restore()}}
 if(GS.run&&GS.run.P&&GS.run.P.silenced>0){const s='NO FIRE';text5o(bx,s,(LW-text5w(s))/2|0,ROOMY+8,'#ff2bd6')}}

function drawMiniSheet(){bx.fillStyle='#0a0614';bx.fillRect(0,0,LW,LH);
 const ids=MINI_IDS,cols=6,rows=Math.ceil(ids.length/cols),cw=LW/cols,ch=(LH-16)/rows;
 text5o(bx,'THE SKULL COLLECTION',(LW-text5w('THE SKULL COLLECTION'))/2|0,4,'#ffd400');
 ids.forEach((id,i)=>{const M=MINIS[id],cx=(i%cols)*cw+cw/2,cy=16+((i/cols)|0)*ch+ch/2+4;
  const n=id=='poly'?'mb_poly_lead_0':id=='totem'?'mb_totem_0':'mb_'+id+'_0';
  if(SPR[n])spr(n,cx,cy-4,false,{sx:.7,sy:.7});const nm=M.name;text5s(bx,nm,cx-text5w(nm)/2,cy+ch/2-12,M.col)})}

// hooks
{const _drl=drawRoomLayer;drawRoomLayer=function(R,theme,ox,oy,live){_drl(R,theme,ox,oy,live);bx.save();bx.translate(ox,oy);drawPits(R);drawFloorTraps(R);bx.restore()}}
{const _v4=v4Actors;v4Actors=function(R){const a=_v4(R);for(const t of (R.tl||[]))if(t.k=='wheel')a.push({v5:'trap',t,y:(t.wy||t.py)+4});return a}}
{const _dv=drawV4Actor;drawV4Actor=function(a,lights){if(a.v5=='trap')return drawV5TrapActor(a.t,lights);_dv(a,lights)}}
{const _dh=drawHUD;drawHUD=function(){_dh();drawMiniBar()}}
{const _dbi=drawBossIntro;drawBossIntro=function(){_dbi();drawMiniIntro()}}
{const _dhu=drawHurt;drawHurt=function(){drawV5Overlay();_dhu()}}
{const _dm=drawMarks;drawMarks=function(run){if(GS.muteTell>0)return;_dm(run)}}
{const _rc=roomColor;roomColor=function(r){return r&&r.kind=='miniboss'?'#ff8a00':_rc(r)}}
{const _dk=doorKind;doorKind=function(R,d,rooms){if(R.kind=='miniboss')return 'miniboss';const o=rooms&&rooms[R.doors[d]];if(o&&o.kind=='miniboss')return 'miniboss';return _dk(R,d,rooms)}}
{const _dd=drawDoor;drawDoor=function(ctx,d,open,kind,theme,cracked,R){_dd(ctx,d,open,kind,theme,cracked,R);
  if(kind!='miniboss')return;const horiz=d=='n'||d=='s';let x,y,w,h;if(horiz){w=24;h=16;x=RPW/2-12;y=d=='n'?0:RPH-16}else{w=16;h=24;x=d=='w'?0:RPW-16;y=RPH/2-12}
  const cxp=x+w/2,cyp=y+h/2,kx=horiz?cxp:(d=='w'?x+3:x+w-3),ky=horiz?(d=='n'?y+3:y+h-3):cyp;
  ctx.fillStyle=INK;ctx.fillRect(kx-4,ky-3.5,8,7);miniSkull(ctx,kx-3,ky-2.5,'#ff8a00')}}
{const _dbm=drawBigMap;drawBigMap=function(){_dbm();const tag='MINI';const w=text5w(tag)+14;text5s(bx,tag,LW-w,LH-12,'#ff8a00');bx.fillStyle='#ff8a00';bx.fillRect(LW-w-8,LH-12,5,5)}}
{const _dp=drawPlayer;drawPlayer=function(P){
  if(P.hover){const bob=Math.sin(GS.t*.2)*1.5;if(SPR.i_hover)spr('i_hover',P.x,P.y+8+bob,false,{alpha:.85})}
  if(P.fallT>0){bx.globalAlpha=.55;bx.fillStyle='#12051c';bx.beginPath();bx.ellipse(hd(P.x),hd(P.y+4),10,5,0,0,TAU);bx.fill();bx.globalAlpha=1}
  _dp(P)}}
{const _ren=render;render=function(){if(GS.v5sheet){bx.setTransform(HD,0,0,HD,0,0);bx.imageSmoothingEnabled=false;bx.fillStyle='#000';bx.fillRect(0,0,LW,LH);drawMiniSheet();
  const BW=buf.width,BH=buf.height;cx.imageSmoothingEnabled=false;cx.fillStyle='#000';cx.fillRect(0,0,cv.width,cv.height);const W=LW*SC,H=LH*SC;cx.drawImage(buf,0,0,BW,BH,OX,OY,W,H);return}_ren()}}

// ---- v0.6 render: framed NFT wall art, smoke/fog, darker vignette, muzzle lights, dust motes ----
const NFT_BLIT={};
function nftBlit(pc,ix,iy,iw,ih){
 const dw=Math.max(1,Math.round(iw*HD)),dh=Math.max(1,Math.round(ih*HD)),key=pc.i+'|'+dw+'x'+dh;let c=NFT_BLIT[key];
 if(!c&&NFT_READY){c=mkc(dw,dh);const g=c.getContext('2d');g.imageSmoothingEnabled=true;g.drawImage(NFT_IMG,pc.x,pc.y,NFT_CELL,NFT_CELL,0,0,dw,dh);NFT_BLIT[key]=c}
 if(c){bx.imageSmoothingEnabled=false;bx.drawImage(c,0,0,c.width,c.height,ix,iy,iw,ih)}}
function drawFrame(a){const w=a.w,h=a.h,x=-w/2,y=-h/2,f=a.frame||'wood';
 if(f=='torn'){bx.fillStyle='#1a1010';bx.fillRect(x-1.5,y-1.5,w+3,h+3);bx.fillStyle='#2a1818';bx.fillRect(x-1,y-1,w+2,h+2);return}
 if(f=='tape'){bx.fillStyle='#0a0808';bx.fillRect(x-1,y-1,w+2,h+2);bx.fillStyle='#c8b890';
  bx.fillRect(x-2,y-1,6,3);bx.fillRect(x+w-4,y-1,6,3);bx.fillRect(x-2,y+h-2,6,3);bx.fillRect(x+w-4,y+h-2,6,3);
  bx.fillStyle='#efe6c8';bx.fillRect(x-1.5,y-1,5,1);bx.fillRect(x+w-3.5,y-1,5,1);return}
 const col=f=='gold'?'#d8b030':f=='chrome'?'#a9b3bd':f=='iron'?'#4a4e56':'#6a4a28';
 const hi=f=='gold'?'#ffe07a':f=='chrome'?'#e8eef4':f=='iron'?'#8a90a0':'#a07a48';
 const lo=f=='gold'?'#6a4a08':f=='chrome'?'#3a4048':f=='iron'?'#1a1c20':'#3a2410';
 bx.fillStyle=lo;bx.fillRect(x-2.5,y-2.5,w+5,h+5);
 bx.fillStyle=col;bx.fillRect(x-1.5,y-1.5,w+3,h+3);
 bx.fillStyle=hi;bx.fillRect(x-1.5,y-1.5,w+3,1);bx.fillRect(x-1.5,y-1.5,1,h+3);
 bx.fillStyle=mix(hi,'#fff',.4);bx.fillRect(x-1,y-1,w+2,.5);
 bx.fillStyle=lo;bx.fillRect(x-1.5,y+h+.5,w+3,1);bx.fillRect(x+w+.5,y-1.5,1,h+3);
 if(f=='gold'){bx.fillStyle='#fff2a8';bx.fillRect(x,y,1.5,1.5);bx.fillRect(x+w-1.5,y,1.5,1.5);bx.fillRect(x,y+h-1.5,1,1);bx.fillRect(x+w-1.5,y+h-1.5,1,1)}
 if(f=='wood'){bx.fillStyle=mix(col,'#000',.25);for(let i=2;i<h;i+=3)bx.fillRect(x-1,y+i,w+2,.5)}
 if(f=='chrome'){bx.fillStyle='rgba(255,255,255,.35)';bx.fillRect(x,y+h*.3,w,1)}}
function drawTornOverlay(a){const w=a.w,h=a.h,x=-w/2,y=-h/2;bx.fillStyle='#0a0808';
 const s=hash((a.id||'')+a.x+','+a.y);for(let i=0;i<5;i++){const t=(s+i*17)&15;bx.fillRect(x+t*(w/6),y-1,2+t%2,1);bx.fillRect(x+w-1,y+t,1,2)}}
function drawWallArt(R){if(!R||!R.art||!R.art.length)return;
 const theme=R.theme||(GS.run&&GS.run.floor)||'hub';
 for(const a of R.art){const pc=nftPiece(a.id);if(!pc)continue;
  const fl=((GS.t*3+((a.x*7)|0)+((a.y*5)|0))%82)<2;
  bx.save();bx.translate(a.x+a.w/2,a.y+a.h/2);if(a.tilt)bx.rotate(a.tilt);if(a.flip)bx.scale(-1,1);
  drawFrame(a);const pad=a.frame=='torn'||a.frame=='tape'?1:2,ix=-a.w/2+pad,iy=-a.h/2+pad,iw=a.w-pad*2,ih=a.h-pad*2;
  bx.save();bx.beginPath();bx.rect(ix,iy,iw,ih);bx.clip();
  if(fl)bx.globalAlpha=.28;
  if(NFT_READY)nftBlit(pc,ix,iy,iw,ih)
  else{bx.fillStyle='#1a1014';bx.fillRect(ix,iy,iw,ih);bx.fillStyle='#d8c690';bx.fillRect(ix+iw*.25,iy+ih*.2,iw*.5,ih*.55)}
  const tint=a.tint||(a.gallery?null:NFT_THEME_TINT[theme]);
  if(tint&&NFT_TINT[tint]){bx.globalCompositeOperation='overlay';bx.globalAlpha=fl?.12:.32;bx.fillStyle=NFT_TINT[tint];bx.fillRect(ix,iy,iw,ih);bx.globalCompositeOperation='source-over';bx.globalAlpha=fl?.28:1}
  if((a.anim||SAVE.set.crt)&&!fl){const ox=Math.sin((GS.t+a.x)*.2)*.7;bx.globalCompositeOperation='lighter';
   bx.globalAlpha=.22;bx.fillStyle='rgba(255,43,214,.8)';bx.fillRect(ix+ox,iy+((GS.t+((a.y)|0))%3),iw,.6);
   bx.fillStyle='rgba(0,240,255,.7)';bx.fillRect(ix-ox,iy+1+((GS.t)|0)%4,iw,.6);
   if(a.anim){const cols=['#ff2bd6','#00f0ff','#ffd400'];bx.globalAlpha=.1+.08*Math.sin(GS.t*.14+a.x*.1);bx.fillStyle=cols[(GS.t>>4)%3];bx.fillRect(ix,iy,iw,ih)}
   bx.globalCompositeOperation='source-over';bx.globalAlpha=1}
  bx.restore();if(a.torn||a.frame=='torn')drawTornOverlay(a);bx.restore()}
 bx.globalAlpha=1;bx.globalCompositeOperation='source-over'}
function drawV6Smoke(){for(const f of GS.fx){if(f.d>0)continue;if(f.k=='smoke'||f.k=='fog'){const k=f.life/(f.life0||50),r=Math.max(.6,(f.s||2)*(.7+ (1-k)*.8));
  bx.globalAlpha=Math.min(.45,k*.5)*(f.k=='fog'?.45:.55);bx.fillStyle=f.col||'#b9b2a2';bx.beginPath();bx.ellipse(f.x,f.y+(f.z||0),r,r*.7,0,0,TAU);bx.fill();bx.globalAlpha=1}
  else if(f.k=='ember'){bx.globalAlpha=Math.min(1,f.life/10);bx.fillStyle=f.col;bx.fillRect(hd(f.x),hd(f.y+(f.z||0)),1,1);bx.globalAlpha=1}
  else if(f.k=='mote'){bx.globalAlpha=.35*Math.min(1,f.life/20);bx.fillStyle=f.col||'#e8dcc0';bx.fillRect(hd(f.x),hd(f.y),.5,.5);bx.globalAlpha=1}
  else if(f.k=='debris'){const z=f.z||0;bx.fillStyle=f.col||'#5c6570';bx.globalAlpha=Math.min(1,f.life/8);bx.fillRect(hd(f.x),hd(f.y+z),Math.max(1,f.s||1),Math.max(.5,(f.s||1)*.6));bx.globalAlpha=1}}}
function drawVents(R){if(!R||!R.vents)return;for(const v of R.vents){bx.fillStyle='#1a1814';bx.fillRect(hd(v.x-3),hd(v.y-1),6,3);
  bx.fillStyle='#3a3e4a';bx.fillRect(hd(v.x-2),hd(v.y-1),4,1);if(v.k=='chimney'){bx.fillStyle='#4a3a2a';bx.fillRect(hd(v.x-2),hd(v.y-5),4,5);bx.fillStyle='#2a2018';bx.fillRect(hd(v.x-3),hd(v.y-6),6,1)}}}

{const _drl=drawRoomLayer;drawRoomLayer=function(R,theme,ox,oy,live){_drl(R,theme,ox,oy,live);bx.save();bx.translate(ox,oy);drawWallArt(R);drawVents(R);bx.restore()}}
{const _dfx=drawFX;drawFX=function(){_dfx();drawV6Smoke()}}

// stronger muzzle / explosion lights + torch punch
{const _ll=lightLayer;lightLayer=function(dark,lights){if(fxHi()){let mz=0,bm=0,em=0;const capM=HD>2?3:99,capB=HD>2?2:99,capE=HD>2?0:99;
  for(const f of GS.fx){if(f.k=='muzzle'&&mz++<capM)lights.push({x:f.x,y:f.y,r:48,a:1,col:f.col,ga:.28});
   else if(f.k=='boom'&&!(f.d>0)&&bm++<capB)lights.push({x:f.x,y:f.y,r:70,a:1,col:'#ff8a00',ga:.48});
   else if(f.k=='ember'&&f.life>10&&em++<capE)lights.push({x:f.x,y:f.y,r:10,a:.5,col:'#ff8a00',ga:.08})}
  if(HD<=2)for(const L of lights){if(L.col&&!L.tv&&L.r>20){L.r=(L.r||30)*1.12;L.ga=Math.min(.4,(L.ga||.2)*1.15)}}}
  _ll(dark,lights)}}

// darker vignette
{const _vg=vignette;vignette=function(){if(!VIG||VIG.width!=LW||!VIG._v6){VIG=mkc(LW,LH);const g=VIG.getContext('2d'),gr=g.createRadialGradient(LW/2,LH/2+8,LH*.32,LW/2,LH/2+8,LW*.66);
  gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(.65,'rgba(0,0,0,.15)');gr.addColorStop(1,'rgba(0,0,0,.84)');g.fillStyle=gr;g.fillRect(0,0,LW,LH);VIG._v6=1}
  bx.imageSmoothingEnabled=HD<=2;bx.drawImage(VIG,0,0,LW,LH);bx.imageSmoothingEnabled=false}}

// ---- v0.7 render: scrolling camera, pit autotile styles, shaped minimap, deals, Toast Lord ----
{const _bake=bakeRoom;bakeRoom=function(room,theme){if(!room||(!v7Sized(room)&&room.shape!='closet'))return _bake(room,theme);
 if(room.shape=='closet')return _bake(room,theme);
 const S=Rsz(room),c=mkc(S.pw*HD,S.ph*HD),ctx=c.getContext('2d');ctx.imageSmoothingEnabled=false;
 room.lights=[];room.tvs=[];room.candles=[];room.floors=room.floors||[];
 const occ=(ox,oy)=>cellOccupied(room,ox,oy),TW=15*TILE,TH=9*TILE,FW=13*TILE,FH=7*TILE;
 for(const cell of roomCells(room)){
  const g=new Uint8Array(91),ox=cell.ox*13,oy=cell.oy*7;
  if(room.grid7)for(let y=0;y<7;y++)for(let x=0;x<13;x++)g[y*13+x]=room.grid7[(oy+y)*room.gw+(ox+x)]||0;
  const doors={};for(const t of doorTiles(room))if(t.ox==cell.ox&&t.oy==cell.oy)doors[t.d]=1;
  const fake={kind:room.kind,grid:g,seed:(room.seed||1)+cell.ox*17+cell.oy*31,doors,secretDoors:{},candles:null,tvs:null,lights:null};
  const bg=_bake(fake,theme),dx=cell.ox*13*TILE,dy=cell.oy*7*TILE;
  ctx.drawImage(bg,TILE*HD,TILE*HD,FW*HD,FH*HD,(dx+TILE)*HD,(dy+TILE)*HD,FW*HD,FH*HD);
  const n=!occ(cell.ox,cell.oy-1),s=!occ(cell.ox,cell.oy+1),w=!occ(cell.ox-1,cell.oy),e=!occ(cell.ox+1,cell.oy);
  if(n){const sx=w?0:TILE,sw=TW-(w?0:TILE)-(e?0:TILE);ctx.drawImage(bg,sx*HD,0,sw*HD,TILE*HD,(dx+sx)*HD,dy*HD,sw*HD,TILE*HD)}
  if(s){const sx=w?0:TILE,sw=TW-(w?0:TILE)-(e?0:TILE);ctx.drawImage(bg,sx*HD,(TH-TILE)*HD,sw*HD,TILE*HD,(dx+sx)*HD,(dy+TH-TILE)*HD,sw*HD,TILE*HD)}
  if(w){const sy=n?0:TILE,sh=TH-(n?0:TILE)-(s?0:TILE);ctx.drawImage(bg,0,sy*HD,TILE*HD,sh*HD,dx*HD,(dy+sy)*HD,TILE*HD,sh*HD)}
  if(e){const sy=n?0:TILE,sh=TH-(n?0:TILE)-(s?0:TILE);ctx.drawImage(bg,(TW-TILE)*HD,sy*HD,TILE*HD,sh*HD,(dx+TW-TILE)*HD,(dy+sy)*HD,TILE*HD,sh*HD)}
  for(const L of fake.lights||[])room.lights.push({...L,x:L.x+ox*TILE,y:L.y+oy*TILE});
  for(const k of fake.candles||[])room.candles.push({...k,x:k.x+ox*TILE,y:k.y+oy*TILE});
  for(const tv of fake.tvs||[])room.tvs.push({...tv,x:tv.x+ox*TILE,y:tv.y+oy*TILE});
 }
 const T=THEMES[theme]||THEMES[1];
 v7UnifyFloor(ctx,room,T,S);
 if(V7_SHAPES[room.shape]&&V7_SHAPES[room.shape].miss){const[mx,my]=V7_SHAPES[room.shape].miss;
  let x0=mx*13*TILE,y0=my*7*TILE,x1=x0+15*TILE,y1=y0+9*TILE;
  if(occ(mx-1,my))x0+=2*TILE;if(occ(mx+1,my))x1-=2*TILE;
  if(occ(mx,my-1))y0+=2*TILE;if(occ(mx,my+1))y1-=2*TILE;
  if(x1>x0&&y1>y0){ctx.fillStyle=T.cap||'#110c07';ctx.fillRect(x0*HD,y0*HD,(x1-x0)*HD,(y1-y0)*HD);
   ctx.fillStyle=T.brick||'#3a2a14';ctx.fillRect((x0+2)*HD,(y0+2)*HD,Math.max(0,x1-x0-4)*HD,Math.max(0,y1-y0-4)*HD)}}
 if(typeof v7StripSeamDecor=='function')v7StripSeamDecor(room);
 return c}}
function v7Floorish(r,g,b,T){const hex=c=>{if(!c)return null;c=String(c).replace('#','');if(c.length===3)c=c[0]+c[0]+c[1]+c[1]+c[2]+c[2];return[parseInt(c.slice(0,2),16),parseInt(c.slice(2,4),16),parseInt(c.slice(4,6),16)]};
 const cols=[...(T&&T.floor||[]),T&&T.mortar,T&&T.speck,...((T&&T.moss)||[])].map(hex).filter(Boolean);
 for(const c of cols){if(Math.abs(c[0]-r)+Math.abs(c[1]-g)+Math.abs(c[2]-b)<90)return true}
 for(const c of cols){if(Math.abs(c[0]-r)+Math.abs(c[1]-g)+Math.abs(c[2]-b)<140&&Math.abs((c[0]-c[2])-(r-b))<30)return true}return false}
function v7PaintFlagstones(ctx,x,y,w,h,T,seed){
 const R=RNG((seed||1)^0xa11e),P=new PB(w*HD,h*HD);
 paintFlagstonesHD(P,0,0,w*HD,h*HD,T||THEMES[1],R);
 if(T&&T.quilt){const fl=(T.floor||['#2a2116'])[0];for(let yy=8;yy<h*HD;yy+=32)for(let xx=0;xx<w*HD;xx+=3)if((xx>>1)%2)P.set(xx,yy,mix(fl,'#ffd400',.25));
  for(let xx=8;xx<w*HD;xx+=40)for(let yy=0;yy<h*HD;yy+=3)if((yy>>1)%2)P.set(xx,yy,mix(fl,'#ffd400',.25))}
 if(T&&T.grate){for(let i=0;i<4;i++){const gx=R.int(Math.max(1,w*HD-22)),gy=R.int(Math.max(1,h*HD-12));P.rect(gx,gy,22,12,'#0a0808');for(let k=1;k<22;k+=3)P.rect(gx+k,gy+1,1,10,'#3a3434');P.rect(gx,gy,22,1,'#4a4444')}}
 ctx.drawImage(P.canvas(),x*HD,y*HD)}
function v7UnifyFloor(ctx,room,T,S){
 const W=S.pw*HD,H=S.ph*HD,tmp=document.createElement('canvas');tmp.width=W;tmp.height=H;
 const g=tmp.getContext('2d');g.imageSmoothingEnabled=false;
 const snaps=[];if(room.grid7){for(let y=0;y<(S.gh||0);y++)for(let x=0;x<(S.gw||0);x++){if(!room.grid7[y*(room.gw||S.gw)+x])continue;
  const c=document.createElement('canvas');c.width=TILE*HD;c.height=TILE*HD;const cg=c.getContext('2d');cg.imageSmoothingEnabled=false;
  cg.drawImage(ctx.canvas,(x+1)*TILE*HD,(y+1)*TILE*HD,TILE*HD,TILE*HD,0,0,TILE*HD,TILE*HD);snaps.push({c,x:(x+1)*TILE,y:(y+1)*TILE})}}
 v7PaintFlagstones(g,TILE,TILE,S.pw-2*TILE,S.ph-2*TILE,T,room.seed||1);
 const src=g.getImageData(0,0,W,H).data,img=ctx.getImageData(0,0,W,H),dst=img.data;
 const onFl=(lx,ly)=>lx>=TILE&&ly>=TILE&&lx<S.pw-TILE&&ly<S.ph-TILE&&cellOccupied(room,Math.floor((lx-TILE)/(13*TILE)),Math.floor((ly-TILE)/(7*TILE)));
 for(let py=0;py<H;py++)for(let px=0;px<W;px++){const i=(py*W+px)*4;if(!onFl(px/HD,py/HD)||!v7Floorish(dst[i],dst[i+1],dst[i+2],T))continue;
  dst[i]=src[i];dst[i+1]=src[i+1];dst[i+2]=src[i+2]}
 for(let py=TILE*HD;py<H-TILE*HD;py++)for(let px=TILE*HD;px<W-TILE*HD;px++){const i=(py*W+px)*4;if(!onFl(px/HD,py/HD)||!v7Floorish(dst[i],dst[i+1],dst[i+2],T))continue;
  let d=99;for(const[dx,dy] of [[-2,0],[2,0],[0,-2],[0,2],[-4,0],[4,0],[0,-4],[0,4],[-8,0],[8,0],[0,-8],[0,8],[-10,0],[10,0],[0,-10],[0,10]]){
   const a=Math.abs(dx)+Math.abs(dy);if(a<d&&!onFl((px+dx)/HD,(py+dy)/HD))d=a}
  if(d>10)continue;const k=d<2?.55:d<5?.38:d<8?.2:.1;dst[i]*=1-k;dst[i+1]*=1-k;dst[i+2]*=1-k}
 ctx.putImageData(img,0,0);for(const s of snaps)ctx.drawImage(s.c,s.x*HD,s.y*HD);
 const tr=new PB(W,H);{const id=ctx.getImageData(0,0,W,H);tr.d.set(new Uint32Array(id.data.buffer))}
 floorTrimHD(tr,TILE*HD,W,H,T);ctx.drawImage(tr.canvas(),0,0)}

{const _drl=drawRoomLayer;drawRoomLayer=function(R,theme,ox,oy,live){if(!v7Sized(R))return _drl(R,theme,ox,oy,live);
 const S=Rsz(R);bx.save();bx.translate(ox,oy);if(R.bg)bx.drawImage(R.bg,0,0,S.pw,S.ph);
 const rooms=GS.run?GS.run.F.rooms:[];
 for(const t of doorTiles(R)){const kind=t.secret?'secret':doorKind(R,t.d,rooms);
  const open=t.secret?!!(R.secretOpen&&R.secretOpen[t.d]&&R.cleared): (R.cleared||(live&&GS.door&&GS.door.t>0));
  v7DrawDoor(bx,t,open,kind,theme,!!t.secret,R,S)}
 if(typeof drawWallArt=='function')drawWallArt(R);if(typeof drawVents=='function')drawVents(R);
 if(typeof drawPits=='function')drawPits(R);if(typeof drawFloorTraps=='function')drawFloorTraps(R);
 bx.restore()}}
function v7DrawDoor(ctx,t,open,kind,theme,cracked,R,S){const d=t.d,horiz=d=='n'||d=='s';
 const wantX=d=='w'?0:d=='e'?S.pw-16:(t.x+1)*TILE+8-12,wantY=d=='n'?0:d=='s'?S.ph-16:(t.y+1)*TILE+8-12;
 const origX=(d=='n'||d=='s')?RPW/2-12:(d=='w'?0:RPW-16),origY=d=='n'?0:d=='s'?RPH-16:RPH/2-12;
 ctx.save();ctx.translate(wantX-origX,wantY-origY);drawDoor(ctx,d,open,kind,theme,cracked,R);ctx.restore()}
{const _dp=drawPits;drawPits=function(R){if(!R||!R.pits)return;const S=Rsz(R),t=GS.t,style=R.pitStyle||'void';
 for(let y=0;y<S.gh;y++)for(let x=0;x<S.gw;x++){const i=y*S.gw+x,v=R.pits[i];const px=(x+1)*TILE,py=(y+1)*TILE;
  if(v==2){ // crumbling lip
   bx.fillStyle=style=='butter'?'#c9a24a':'#5a5044';bx.fillRect(px+1,py+1,TILE-2,TILE-2);
   bx.fillStyle='rgba(0,0,0,.35)';bx.fillRect(px+2,py+TILE-4,TILE-4,2);if((t+x*3+y*7)%40<6){bx.fillStyle='#8a8494';bx.fillRect(px+3+(t%5),py+2,1,1)}
   continue}
  if(v==3){const br=(R.bridges||[]).find(b=>b.i==i);if(br&&br.on){bx.fillStyle='#4a3a28';bx.fillRect(px,py+5,TILE,6);bx.fillStyle='#c8862a';bx.fillRect(px,py+6,TILE,1);continue}}
  if(!v7PitVal(R,x,y))continue;
  const m=pitMask(R,x,y);v7BlitPit(style,px,py,x,y,t,m)}
}}
const PITC={};
function v7BlitPit(style,px,py,x,y,t,m){
 const phase=((t>>1)+((x*3+y*5)&7))&7,key=style+'|'+m+'|'+phase;
 let c=PITC[key];
 if(!c){c=mkc(TILE*HD,TILE*HD);const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.setTransform(HD,0,0,HD,0,0);
  v7FillPit(style,0,0,x,y,phase*2,m,g);PITC[key]=c}
 bx.drawImage(c,0,0,c.width,c.height,px,py,TILE,TILE)}
function v7FillPit(style,px,py,x,y,t,m,gc){
 gc=gc||bx;
 const inN=!(m&1),inE=!(m&2),inS=!(m&4),inW=!(m&8);
 gc.fillStyle='#050208';gc.fillRect(px,py,TILE,TILE);
 // recessed 3D well
 if(inN){gc.fillStyle='#3a3440';gc.fillRect(px,py,TILE,1.5);gc.fillStyle='#1c1820';gc.fillRect(px,py+1.5,TILE,2)}
 if(inW){gc.fillStyle='#2a2630';gc.fillRect(px,py,2,TILE);gc.fillStyle='#161218';gc.fillRect(px+2,py,1.5,TILE)}
 if(inE){gc.fillStyle='#08060a';gc.fillRect(px+TILE-3,py,3,TILE)}
 if(inS){gc.fillStyle='#070509';gc.fillRect(px,py+TILE-2,TILE,2)}
 const ix=px+(inW?3.5:.5),iy=py+(inN?3.5:.5),iw=TILE-(inW?3.5:.5)-(inE?3:.5),ih=TILE-(inN?3.5:.5)-(inS?2:.5);
 const well=(c)=>{gc.fillStyle=c;gc.fillRect(ix,iy,iw,ih)};
 if(style=='void'){well('#050308');const n=3+((x*13+y*7+t)&3);for(let i=0;i<n;i++){const gy=iy+(t*.4+i*4+x*3)%Math.max(1,ih);gc.fillStyle=i&1?'rgba(0,240,255,.4)':'rgba(255,43,214,.32)';gc.fillRect(ix+(i*5+t/2|0)%Math.max(1,iw),gy,2,.5)}
  if(((t+x*5+y*3)&15)==0){gc.fillStyle='#fff';gc.fillRect(ix+((t*3+x)%Math.max(1,iw)),iy+((t*2+y)%Math.max(1,ih)),.5,.5)}
  gc.fillStyle='rgba(122,44,255,.12)';gc.beginPath();gc.ellipse(ix+iw/2,iy+ih*.65,iw*.28,ih*.16,0,0,TAU);gc.fill()}
 else if(style=='grid'){well('#03060a');gc.strokeStyle='rgba(0,240,255,.5)';gc.lineWidth=.5;const off=(t*.3)%4;gc.beginPath();for(let i=-1;i<5;i++){gc.moveTo(ix,iy+i*4+off);gc.lineTo(ix+iw,iy+i*4+off)}gc.stroke();
  gc.strokeStyle='rgba(255,43,214,.35)';gc.beginPath();for(let i=-1;i<5;i++){gc.moveTo(ix+i*4+(off*1.4)%4,iy);gc.lineTo(ix+i*4+(off*1.4)%4,iy+ih)}gc.stroke();
  gc.fillStyle='rgba(0,0,0,.45)';gc.fillRect(ix+1,iy+ih-2,iw-2,1.5)}
 else if(style=='stone'){well('#120e0a');gc.fillStyle='#1c1610';gc.fillRect(ix,iy,iw,ih);gc.fillStyle='#2a2116';gc.fillRect(ix,iy,iw,1);
  gc.fillStyle='#0a0806';gc.fillRect(ix+1,iy+2,iw-2,ih-3);
  if(((t+x*9+y*4)%50)<8){gc.fillStyle='#8a8494';gc.fillRect(ix+1+(t%7),iy+1+(t%5),1,1)}
  gc.fillStyle='rgba(0,0,0,.5)';gc.beginPath();gc.ellipse(ix+iw/2,iy+ih*.7,iw*.3,ih*.14,0,0,TAU);gc.fill()}
 else if(style=='butter'){well('#3a2a08');gc.fillStyle='rgba(246,211,107,.9)';gc.beginPath();gc.ellipse(ix+iw/2,iy+ih*.55,iw*.42,ih*.38,0,0,TAU);gc.fill();
  gc.fillStyle='rgba(200,140,40,.75)';gc.beginPath();gc.ellipse(ix+iw/2,iy+ih*.65,iw*.3,ih*.22,0,0,TAU);gc.fill();
  gc.fillStyle='rgba(255,255,220,.35)';gc.beginPath();gc.ellipse(ix+iw/2-1,iy+ih*.4,iw*.16,ih*.1,0,0,TAU);gc.fill();
  if((t+x*4)%30<8){gc.fillStyle='rgba(255,255,200,.75)';gc.fillRect(ix+2+(t%6),iy+2,2,1)}}
 else if(style=='coil'){well('#100806');const glow=.55+.45*Math.sin(t*.12+x+y);gc.fillStyle='#1a0c06';gc.fillRect(ix,iy,iw,ih);
  gc.strokeStyle=`rgba(255,106,0,${.5+glow*.4})`;gc.lineWidth=1.4;
  gc.beginPath();for(let i=0;i<3;i++){const yy=iy+2+i*3.2+Math.sin(t*.2+i)*0.6;gc.moveTo(ix+1,yy);gc.lineTo(ix+iw-1,yy)}gc.stroke();
  gc.strokeStyle=`rgba(255,200,80,${.25+glow*.3})`;gc.lineWidth=.5;gc.beginPath();for(let i=0;i<3;i++){const yy=iy+1.6+i*3.2+Math.sin(t*.2+i)*0.6;gc.moveTo(ix+1,yy);gc.lineTo(ix+iw-1,yy)}gc.stroke();
  gc.fillStyle=`rgba(255,180,40,${.2+glow*.3})`;gc.fillRect(ix+1,iy+ih-2,iw-2,1.5)}
 else if(style=='magma'){const g=.5+.5*Math.sin(t*.15+x*.7+y);well('#1a0600');gc.fillStyle=`rgb(${180+g*70|0},${40+g*40|0},0)`;gc.fillRect(ix,iy,iw,ih);
  gc.fillStyle=`rgba(255,200,40,${.4+g*.4})`;gc.fillRect(ix+1,iy+2+(t/2+x)%5,iw-2,1.5);
  gc.fillStyle=`rgba(255,80,0,${.25+g*.3})`;gc.beginPath();gc.ellipse(ix+iw/2,iy+ih*.7,iw*.35,ih*.16,0,0,TAU);gc.fill();
  if(((t+x*3+y)&12)==0){gc.fillStyle='#ffd400';gc.fillRect(ix+1+(t%10),iy+1,1,2)}}
 else{well('#08060e');gc.fillStyle='rgba(255,43,214,.25)';gc.fillRect(ix,iy,iw,ih)}
 const lip=style=='butter'?'#c9a24a':style=='coil'||style=='magma'?'#3a2010':style=='stone'?'#5a4a38':'#2a2430';
 const hi=mix(lip,'#fff',.28),lo=mix(lip,'#000',.4);
 if(inN){gc.fillStyle=lo;gc.fillRect(px,py,TILE,2.5);gc.fillStyle=hi;gc.fillRect(px,py,TILE,1)}
 if(inS){gc.fillStyle=lo;gc.fillRect(px,py+TILE-2.5,TILE,2.5);gc.fillStyle=lip;gc.fillRect(px,py+TILE-1,TILE,1)}
 if(inW){gc.fillStyle=lo;gc.fillRect(px,py,2.5,TILE);gc.fillStyle=hi;gc.fillRect(px,py,1,TILE)}
 if(inE){gc.fillStyle=lo;gc.fillRect(px+TILE-2.5,py,2.5,TILE);gc.fillStyle=lip;gc.fillRect(px+TILE-1,py,1,TILE)}
 if(inN&&inW){gc.fillStyle=hi;gc.fillRect(px,py,3.5,3.5)}if(inN&&inE){gc.fillStyle=hi;gc.fillRect(px+TILE-3.5,py,3.5,3.5)}
 if(inS&&inW){gc.fillStyle=lo;gc.fillRect(px,py+TILE-3.5,3.5,3.5)}if(inS&&inE){gc.fillStyle=lo;gc.fillRect(px+TILE-3.5,py+TILE-3.5,3.5,3.5)}}
{const _ll=lightLayer;lightLayer=function(dark,lights){const R=(GS.run&&GS.run.room)||(GS.hub&&GS.hub.room);const S=Rsz(R);let d=dark;
 if(GS.run&&GS.run.curse=='crumbs')d=d&&d.replace(/[\d.]+\)$/,v=>{const n=parseFloat(v);return Math.min(.82,(isNaN(n)?.55:n)+.18)+')'}) || 'rgba(0,0,0,.7)';
 if(!v7Sized(R)){if(LMC.width!=RPW/2||LMC.height!=RPH/2){LMC.width=RPW/2;LMC.height=RPH/2}_ll(d,lights);return}
 if(LMC.width!=S.pw/2||LMC.height!=S.ph/2){LMC.width=S.pw/2;LMC.height=S.ph/2}
 if(!SAVE.set.light)return;LMG.globalCompositeOperation='source-over';LMG.clearRect(0,0,LMC.width,LMC.height);LMG.fillStyle=d;LMG.fillRect(0,0,LMC.width,LMC.height);
 LMG.globalCompositeOperation='destination-out';for(const L of lights){LMG.globalAlpha=Math.min(1,L.a??1);const r=L.r/2;LMG.drawImage(HOLE,L.x/2-r,L.y/2-r,r*2,r*2)}LMG.globalAlpha=1;LMG.globalCompositeOperation='source-over';
 bx.imageSmoothingEnabled=HD<=2;bx.drawImage(LMC,0,0,S.pw,S.ph);
 bx.globalCompositeOperation='lighter';for(const L of lights){if(!L.col)continue;bx.globalAlpha=L.ga??.18;const r=L.r*.75;bx.drawImage(glow(L.col),L.x-r,L.y-r,r*2,r*2)}
 bx.globalAlpha=1;bx.globalCompositeOperation='source-over';bx.imageSmoothingEnabled=false}}
{const _dr=drawRun;drawRun=function(){const run=GS.run,R=run&&run.room,P=run&&run.P;if(!R||!P)return _dr();
 v7TickCam(R,P);const cam=GS.cam||{x:0,y:0,z:1};
 bx.save();bx.beginPath();bx.rect(ROOMX,ROOMY,RPW,RPH);bx.clip();
 bx.translate(ROOMX,ROOMY);bx.scale(cam.z,cam.z);bx.translate(-cam.x,-cam.y);bx.translate(-ROOMX,-ROOMY);
 _dr();bx.restore()}}
function v7MinimapCells(r){return roomCells(r)}
{const _dm=drawMinimap;drawMinimap=function(m){if(GS.run&&GS.run.curse=='static'&&!(GS.run.P&&GS.run.P.insider)){bx.fillStyle='rgba(0,0,0,.7)';bx.fillRect(m.x-1.5,m.y-1.5,m.w+3,m.h+3);bx.fillStyle='#00f0ff';for(let i=0;i<8;i++)bx.fillRect(m.x+FX.int(m.w),m.y+FX.int(m.h),1,1);return}
  const run=GS.run,cur=run.room;bx.fillStyle='rgba(0,0,0,.7)';bx.fillRect(m.x-1.5,m.y-1.5,m.w+3,m.h+3);bx.fillStyle='rgba(255,255,255,.15)';bx.fillRect(m.x-1.5,m.y-1.5,m.w+3,.5);const cw=7,ch=4;
  const originX=cur.gx,originY=cur.gy;
  for(const r of run.F.rooms){if(r.hidden||!r.visited&&!r.seen)continue;if(r.kind=='secret'&&!r.visited&&!run.P.insider&&!Object.values(r.secretOpen||{}).some(Boolean))continue;
   for(const c of roomCells(r)){const gx=c.gx-originX+2,gy=c.gy-originY+2;if(gx<0||gy<0||gx>4||gy>4)continue;const x=m.x+gx*(cw+1),y=m.y+gy*(ch+1);
    bx.fillStyle=r===cur?(GS.t%40<28?'#ffffff':'#ffd400'):r.visited?'#8a8494':'#3a3644';bx.fillRect(x,y,cw,ch);
    if(r.shape=='closet'){bx.fillStyle='#1a1520';bx.fillRect(x+2,y+1,cw-4,ch-2)}
    const col=roomColor(r);if(col){bx.fillStyle=col;bx.fillRect(x+2,y+1,3,2)}}}}}
{const _db=drawBigMap;drawBigMap=function(){if(GS.run&&GS.run.curse=='static'&&!(GS.run.P&&GS.run.P.insider)){bx.fillStyle='rgba(4,2,8,.86)';bx.fillRect(0,0,LW,LH);const tt='CURSE OF THE STATIC';text5o(bx,tt,(LW-text5w(tt))/2|0,LH/2-4,'#00f0ff');return}
  _db();const run=GS.run;if(!run)return;const known=run.F.rooms.filter(r=>!r.hidden&&(r.visited||r.seen));if(!known.length)return;
  const cw=20,ch=12,g=3,minx=Math.min(...known.map(r=>Math.min(...roomCells(r).map(c=>c.gx)))),maxx=Math.max(...known.map(r=>Math.max(...roomCells(r).map(c=>c.gx)))),miny=Math.min(...known.map(r=>Math.min(...roomCells(r).map(c=>c.gy)))),maxy=Math.max(...known.map(r=>Math.max(...roomCells(r).map(c=>c.gy))));
  // redraw shaped rooms on top of the 1x1 cells the original already painted, so L/2x2 read as real shapes
  const W=(maxx-minx+1)*(cw+g),H=(maxy-miny+1)*(ch+g);const ox=(LW-W)/2|0,oy=((LH-H)/2|0)+6;
  for(const r of known){if(r.kind=='secret'&&!r.visited&&!run.P.insider&&!Object.values(r.secretOpen||{}).some(Boolean))continue;
   if(!v7Sized(r)&&r.shape!='closet')continue;
   for(const c of roomCells(r)){const x=ox+(c.gx-minx)*(cw+g),y=oy+(c.gy-miny)*(ch+g);
    bx.fillStyle=INK;bx.fillRect(x-.5,y-.5,cw+1,ch+1);bx.fillStyle=r===run.room?(GS.t%30<20?'#fff':'#ffd400'):r.visited?'#8a8494':'#2e2a38';bx.fillRect(x,y,cw,ch);
    const col=roomColor(r);if(col){bx.fillStyle=col;bx.fillRect(x+8,y+4,4,4)}}}}}
{const _rc=roomColor;roomColor=function(r){return r&&r.kind=='shrine'?'#ff8a00':r&&r.kind=='arcade'?'#f6d36b':r&&r.kind=='challenge'?'#ff2045':r&&r.kind=='curse'?'#7a2cff':r&&r.super?'#00f0ff':_rc(r)}}
{const _dh=drawHUD;drawHUD=function(){_dh();const run=GS.run,P=run&&run.P;if(!P)return;
  const s=`K${P.keys||0}  B${P.bombs||0}`+(P.crumbs?`  C${P.crumbs}`:'')+(P.toastLord?'  TOAST LORD':'');
  text5o(bx,s,8,LH-11,'#ffd400');
  if(run.curse){const C=V7_CURSES[run.curse];if(C)text5s(bx,C.name,8,12,'#ff2bd6')}
  if(run.v7bombs)for(const b of run.v7bombs){const cam=GS.cam||{x:0,y:0,z:1};/* drawn in room space by drawRun */}}}
{const _dpl=drawPlayer;drawPlayer=function(P){_dpl(P);if(P&&P.toastLord){const bob=Math.sin(GS.t*.15)*1;bx.globalCompositeOperation='lighter';bx.globalAlpha=.35+.15*Math.sin(GS.t*.1);
  bx.drawImage(glow('#ffd400'),P.x-16,P.y-18+bob,32,28);bx.globalAlpha=1;bx.globalCompositeOperation='source-over';
  bx.fillStyle='#ffd400';bx.fillRect(hd(P.x-4),hd(P.y-15+bob),8,2);bx.fillRect(hd(P.x-3),hd(P.y-17+bob),6,2);bx.fillStyle='#c8862a';bx.fillRect(hd(P.x-2),hd(P.y-18+bob),4,1)}}}
{const _dpr=typeof drawProp=='function'?drawProp:null;if(_dpr)drawProp=function(p,lights){if(p&&(p.k=='rock'||p.k=='tinted')){const x=p.px,y=p.py,tint=p.k=='tinted';
  shadow(x,y+4,5);bx.fillStyle=INK;bx.fillRect(x-6,y-5,12,10);bx.fillStyle=tint?((GS.t%50<8)?'#5a3a6a':'#3a2a44'):'#5a5044';bx.fillRect(x-5,y-4,10,8);
  bx.fillStyle=tint?'#c9b8ff':'#8a8494';bx.fillRect(x-4,y-3,4,2);if(tint){bx.fillStyle='#00f0ff';bx.fillRect(x+1,y-1,2,2)}if(p.flash>0){bx.globalAlpha=.5;bx.fillStyle='#fff';bx.fillRect(x-5,y-4,10,8);bx.globalAlpha=1}return}
  if(p&&p.k=='shrine'){return}_dpr(p,lights)}}
{const _drp=typeof drawPick3=='function'?null:0}
// draw new pickups (deals, keys, bombs, crumbs, chests, slots) in the item slot of drawRun via a wrap on spr fallback
{const _drun2=drawRun;/* already wrapped for cam; add pickup doodles in a small hook via drawMarks or drawFX */}
{const _dfx=drawFX;drawFX=function(){_dfx();const run=GS.run;if(!run)return;
  for(const p of run.picks||[]){if(p.dead)continue;const bob=Math.sin(GS.t*.08)*1.5;
   if(p.t=='key'){bx.fillStyle=INK;bx.fillRect(p.x-3,p.y-4+bob,6,8);bx.fillStyle='#ffd400';bx.fillRect(p.x-2,p.y-3+bob,4,6);bx.fillRect(p.x+1,p.y+1+bob,3,1)}
   else if(p.t=='bomb'&&!p.price){bx.fillStyle=INK;bx.beginPath();bx.arc(p.x,p.y+bob,4.5,0,TAU);bx.fill();bx.fillStyle='#3a3a44';bx.beginPath();bx.arc(p.x,p.y+bob,3.5,0,TAU);bx.fill();bx.fillStyle='#ff8a00';bx.fillRect(p.x-1,p.y-6+bob,2,3)}
   else if(p.t=='crumb'){bx.fillStyle='#c8862a';bx.fillRect(p.x-3,p.y-2+bob,6,4);bx.fillStyle='#f6d36b';bx.fillRect(p.x-2,p.y-1+bob,4,2)}
   else if(p.t=='chest'){bx.fillStyle=INK;bx.fillRect(p.x-7,p.y-6,14,12);bx.fillStyle=p.lock?'#c8862a':'#ffd400';bx.fillRect(p.x-6,p.y-5,12,10);bx.fillStyle='#3a2a10';bx.fillRect(p.x-6,p.y,12,1);if(p.lock){bx.fillStyle='#ffd400';bx.fillRect(p.x-2,p.y-2,4,3)}}
   else if(p.t=='deal'){const col=p.side=='burnt'?'#ff8a00':'#ffd400';if(p.ped&&typeof spr=='function')try{spr('pedestal',p.x,p.y+6)}catch(e){}
    bx.fillStyle=INK;bx.fillRect(p.x-6,p.y-12+bob,12,12);bx.fillStyle=col;bx.fillRect(p.x-5,p.y-11+bob,10,10);text5s(bx,p.side=='burnt'?'B':'G',p.x-2,p.y-8+bob,col)}
   else if(p.t=='slot'){bx.fillStyle=INK;bx.fillRect(p.x-10,p.y-14,20,20);bx.fillStyle='#5a5044';bx.fillRect(p.x-9,p.y-13,18,18);bx.fillStyle='#ff6a00';bx.fillRect(p.x-6,p.y-8,5,8);bx.fillRect(p.x+1,p.y-8,5,8);text5s(bx,'5G',p.x-6,p.y+8,'#ffd400')}}
  for(const b of run.v7bombs||[]){const flash=b.t<20&&(GS.t%4<2);bx.fillStyle=INK;bx.beginPath();bx.arc(b.x,b.y,5,0,TAU);bx.fill();bx.fillStyle=flash?'#fff':'#3a3a44';bx.beginPath();bx.arc(b.x,b.y,4,0,TAU);bx.fill();bx.fillStyle='#ff8a00';bx.fillRect(b.x-1,b.y-7,2,3)}
  const R=run.room;if(R&&R.kind=='shrine'){const cx=(R.center[0]+1)*TILE+8,cy=(R.center[1]+1)*TILE+8;bx.fillStyle=INK;bx.fillRect(cx-8,cy-6,16,14);bx.fillStyle='#5a3a20';bx.fillRect(cx-7,cy-5,14,12);bx.fillStyle='#ff8a00';bx.fillRect(cx-3,cy-10,6,6);text5s(bx,'HP',cx-5,cy+2,'#ffd400')}
 }}

// ---- v0.7 HD detail pass: punch 2x sprite highlights (not a resize; logical sizes and k stay 2)
function punchSprite(s){if(!s||!s.c||s._hd)return;s._hd=1;
 const c=s.c,g=c.getContext('2d'),id=g.getImageData(0,0,c.width,c.height),d=id.data,W=c.width,H=c.height;
 const a=(x,y)=>x<0||y<0||x>=W||y>=H?0:d[(y*W+x)*4+3];
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=(y*W+x)*4;if(d[i+3]<140)continue;
  if(a(x,y-1)<40&&a(x-1,y)<80){d[i]=Math.min(255,d[i]+20);d[i+1]=Math.min(255,d[i+1]+16);d[i+2]=Math.min(255,d[i+2]+10)}}
 g.putImageData(id,0,0)}
for(const k in SPR)punchSprite(SPR[k]);

// ---- v0.7 Toaster Pit crossover render: familiar, crown upgrade, trap/secret hints ----
{const _dpl=drawPlayer;drawPlayer=function(P){_dpl(P);if(!P)return;
 if(P.breadlord&&P.fam){const f=P.fam,bob=Math.sin(GS.t*.2)*1.2;shadow(f.x,f.y+5,4);spr('fam_bread',f.x,f.y+bob,false,{sx:1.15,sy:1.15});
  if(P.breadlordUp){bx.fillStyle='#ffd400';bx.fillRect(hd(f.x-3),hd(f.y-8+bob),6,2);bx.fillStyle='#c8862a';bx.fillRect(hd(f.x-2),hd(f.y-9+bob),4,1)}}
 if(P.breadlordUp){const bob=Math.sin(GS.t*.15)*1;bx.fillStyle='#fff7a0';bx.fillRect(hd(P.x-5),hd(P.y-19+bob),10,2);bx.fillStyle='#ffd400';bx.fillRect(hd(P.x-3),hd(P.y-21+bob),6,2);bx.fillStyle='#c8862a';bx.fillRect(hd(P.x-1),hd(P.y-22+bob),2,1)}
}}
{const _dft=typeof drawFloorTraps==='function'?drawFloorTraps:null;if(_dft)drawFloorTraps=function(R){_dft(R);const P=GS.run&&GS.run.P;if(!P||!P.smokeDet||!R)return;
 bx.save();bx.globalAlpha=.28+.12*Math.sin(GS.t*.2);bx.strokeStyle='#ff8a00';bx.lineWidth=1;
 for(const t of (R.tl||[])){const x=t.px||(t.x+1)*TILE+8,y=t.py||(t.y+1)*TILE+8;bx.strokeRect(hd(x-8),hd(y-8),16,16)}
 bx.restore();
 if(P._smokeNear){bx.globalAlpha=.35+.15*Math.sin(GS.t*.3);bx.fillStyle='#ffd400';bx.fillRect(hd(P.x-1),hd(P.y-16),2,2);bx.globalAlpha=1}
}}

// ---- v0.8 art: Rage-adjacent items + new enemy sprites, lasers, toast shots ----
II('goathorn',P=>{
 P.ell(12,18,7,3.2,'#c8862a');P.rect(11,6,2,13,'#c9ccd6');
 for(let y=8;y<20;y+=3){P.rect(8,y,8,2,'#8a9098');P.rect(9,y+1,6,1,'#e8ecf2')}
 P.box(8,3,8,6,'#e0a050',2);P.rect(9,4,6,4,'#f6d36b');P.rect(10,4,3,1,'#fff7a0');
 P.set(16,8,'#00f0ff');P.set(7,10,'#00f0ff');
});
function v8EnemyArt(){
 // BURNT END: charred toast slice, ember cracks (2 frames)
 for(let f=0;f<2;f++){const P=new PBX(24,24);
  P.box(3,4,18,16,'#8a4a18',3);P.rect(4,5,16,14,'#5a2a10');P.rect(5,6,14,12,'#3a1c0c');P.rect(6,7,12,10,'#24140a');
  P.rect(5,6,14,1,'#c8862a');P.rect(5,17,14,1,'#2a1408');P.rect(4,6,1,12,'#c8862a');
  for(const[x,y]of[[7,9],[11,12],[14,8],[9,15],[16,14],[8,13],[13,16]])P.rect(x,y+f,2,1,'#ff8a00');
  P.set(11,11+f,'#ffd400');P.set(15,9+f,'#ffd400');
  P.rect(8,10,3,3,INK);P.rect(14,10,3,3,INK);P.set(8,10,'#ffd400');P.set(14,10,'#ffd400');
  _eye4(P,9,11,1.2,'#ff8a00');_eye4(P,15,11,1.2,'#ff8a00');
  P.rect(10,16,5,2,'#1a0c08');if(f){P.rect(7,3,3,3,'#ff8a00');P.rect(16,4,2,2,'#ffd400')}
  P.outline(INK);P.reg('e_burntend_'+f)}
 // BUTTER BLOB: glossy butter pat that jiggles (3 frames)
 for(let f=0;f<3;f++){const P=new PBX(28,22);const sq=[[11,7,0],[12.2,6.2,1],[10.2,7.6,-1]][f];
  P.ell(14,13+sq[2]*.3,sq[0],sq[1],'#f6d36b');P.ell(14,11+sq[2]*.3,sq[0]*.7,sq[1]*.55,'#fff2a8',{flat:1,tone:3});
  P.rect(10,12,2,2,INK);P.rect(16,12,2,2,INK);P.set(10,12,'#ffffff');P.set(16,12,'#ffffff');
  _eye4(P,10.6,12.4,1.1,'#6a4010');_eye4(P,16.6,12.4,1.1,'#6a4010');P.rect(12,16,4,1,'#c8862a');
  P.outline(INK);P.reg('e_butterblob_'+f)}
 // STATIC SKULL: floating skull with TV-static fill (2 frames + blink)
 for(let f=0;f<3;f++){const P=new PBX(26,24);
  P.ell(13,11,10,9,'#d9d2c0');P.box(7,13,12,7,'#cbbcd9',2);
  if(f==2){P.rect(6,9,14,6,'#0b0a0f');P.rect(8,10,10,1,'#00f0ff');P.rect(9,12,8,1,'#ff2bd6')}
  else{for(let y=8;y<16;y++)for(let x=6;x<20;x++)if(((x+y+f*3)%3)==0)P.set(x,y,(x+f)%2?'#00f0ff':'#ff2bd6');
   P.ell(9,11,2.4,2.6,[INK,INK,INK,INK],{flat:1});P.ell(17,11,2.4,2.6,[INK,INK,INK,INK],{flat:1});
   P.rect(8,10,2,2,f?'#00f0ff':'#ff2045');P.rect(16,10,2,2,f?'#ff2bd6':'#ff2045');
   _eye4(P,9,11.2,1.15,f?'#c8f0ff':'#6a1020');_eye4(P,17,11.2,1.15,f?'#c8f0ff':'#6a1020');
   P.rect(11,15,4,1,INK);for(let x=9;x<17;x+=3)P.rect(x,17,2,2,'#f4f1e8')}
  P.outline(INK);P.reg('e_staticskull_'+f)}
 // SPAM BOT: boxy junk-mail robot (2 frames)
 for(let f=0;f<2;f++){const P=new PBX(28,26);
  P.box(4,6,20,16,'#f4f1e8',2);P.rect(5,7,18,14,'#e8e0d0');P.rect(6,9,16,1,'#ff2045');
  P.box(8,11,12,6,'#ff2045',1);P.rect(9,12,10,4,'#fff7f0');
  // A D stamp
  P.rect(10,13,1,3,'#8a0f25');P.rect(10,13,3,1,'#8a0f25');P.rect(12,13,1,3,'#8a0f25');P.rect(10,14,3,1,'#8a0f25');
  P.rect(14,13,1,3,'#8a0f25');P.rect(14,13,3,1,'#8a0f25');P.rect(16,13,1,2,'#8a0f25');P.rect(14,15,3,1,'#8a0f25');
  P.rect(7,18,14,1,'#9aa4b8');P.rect(7,20,10,1,'#9aa4b8');
  P.ell(9,8,1.4,1.4,f?'#ff2045':'#48e070');P.box(2,10,3,6,'#5c6570',1);P.box(23,10,3,6,'#5c6570',1);
  if(f)P.rect(10,4,8,3,'#ffd400');P.outline(INK);P.reg('e_spambot_'+f)}
 // DOOMSCROLLER: phone body with a staring feed (2 frames + laser tell)
 for(let f=0;f<3;f++){const P=new PBX(22,32);
  P.box(5,2,12,28,'#24202e',3);P.rect(6,4,10,22,f==2?'#ff2045':'#1e2a55');
  if(f<2){for(let y=6;y<24;y+=4)P.rect(7,y+(f%2),8,2,y%8?'#3a4f9a':'#ff2bd6');P.ell(11,10,2,2,'#f4f1e8');P.rect(10,9,2,2,INK);_eye4(P,11,10,1.1,'#203048')}
  else{P.rect(10,4,2,22,'#ffd400');P.rect(8,8,6,2,'#ffffff')}
  P.ell(11,28,1.6,1.6,'#5c6570');P.outline(INK);P.reg('e_doomscroll_'+f)}
 // JAM JAR: glass jar of strawberry jam, wobble (2 frames)
 for(let f=0;f<2;f++){const P=new PBX(24,28);
  P.box(6,4,12,4,'#c9ccd6',1);P.rect(7,3,10,2,'#e8ecf2');
  P.box(5,8,14,16,'#9be7ff',2);P.rect(6,14+f,12,9,'#c81040');P.rect(7,15+f,10,6,'#ff2045');
  P.ell(10,17+f,1.6,1.2,'#ff6a90');P.rect(9,11,2,2,INK);P.rect(14,11,2,2,INK);P.set(9,11,'#ffffff');P.set(14,11,'#ffffff');
  _eye4(P,9.6,11.4,1.05,'#3a1020');_eye4(P,14.6,11.4,1.05,'#3a1020');P.rect(10,21,4,1,'#8a0f25');
  P.rect(8,9,2,8,'#e8ffff');P.outline(INK);P.reg('e_jamjar_'+f)}
 // RATIO WRAITH: stacked reply-bubble wisp, red/black/purple, down-arrow (2 frames)
 for(let f=0;f<2;f++){const P=new PBX(28,36);const dy=f?1:0;
  P.rect(12,1+dy,4,6,'#1a0a10');P.rect(13,1+dy,2,6,'#ff2045');
  P.tri(6,6+dy,22,6+dy,14,16+dy,'#ff2045');P.tri(10,7+dy,18,7+dy,14,14+dy,'#8a0f25');
  P.box(4,14+dy,18,11,'#3a1050',2);P.rect(5,15+dy,16,9,'#7a2cff');P.tri(8,25+dy,14,25+dy,6,30+dy,'#3a1050');
  P.box(10,22,16,10,'#1a0a10',2);P.rect(11,23,14,8,'#c81040');P.tri(20,32,26,32,27,36,'#1a0a10');
  P.box(1,24+dy,13,8,'#2a0818',2);P.rect(2,25+dy,11,6,'#ff2bd6');P.tri(3,32+dy,8,32+dy,2,36+dy,'#2a0818');
  P.rect(9,17+dy,2,3,INK);P.rect(15,17+dy,2,3,INK);P.set(9,17+dy,'#00f0ff');P.set(15,17+dy,'#ffd400');
  _eye4(P,9.6,18+dy,1.1,'#ff2045');_eye4(P,15.6,18+dy,1.1,'#ff2045');P.rect(10,21+dy,6,1,'#1a0a10');
  P.rect(2,16+f,2,1,'#00f0ff');P.rect(24,13-dy,2,1,'#ff2bd6');P.rect(22,28,1,2,'#ffd400');
  if(f){P.rect(0,20,2,2,'#ff2045');P.rect(25,21,2,1,'#00f0ff')}
  P.outline(INK);P.reg('e_ratiowraith_'+f)}
 // CRUMB SWARM: cluster of tiny crumbs + motion specks (2 frames)
 for(let f=0;f<2;f++){const P=new PBX(28,22);
  const bits=[[8,12,4,3,'#c8862a'],[17,8,3.6,2.8,'#d88a2a'],[21,14,3.2,2.4,'#e0a050'],[12,17,3.4,2.6,'#a86a20'],[6,7,2.8,2.2,'#f0b850']];
  for(const[x,y,rx,ry,c]of bits){const xx=x+(f?1:0),yy=y-(f?1:0);
   P.ell(xx,yy,rx,ry,c);P.ell(xx-1,yy-1,rx*.45,ry*.4,'#f6d36b')}
  for(const[x,y]of[[3,5],[25,6],[14,3],[26,17],[2,16],[19,19]])P.set(x+f,y-f,'#fff2a8');
  P.rect(7,11,1,1,INK);P.rect(16,7,1,1,INK);
  P.outline(INK);P.reg('e_crumbswarm_'+f)}
 // CRUMB FLY: small crumb with wings and buzz lines (2 frames)
 for(let f=0;f<2;f++){const P=new PBX(22,16);
  P.ell(5,6-f,4.2,2.5,'#e8ffff');P.ell(17,6-f,4.2,2.5,'#e8ffff');
  P.ell(5,6-f,2.4,1.2,'#ffffff');P.ell(17,6-f,2.4,1.2,'#ffffff');
  P.ell(11,10,5,4,'#c8862a');P.ell(11,9,3.2,2.4,'#f0b850');
  P.rect(8,9,2,2,INK);P.rect(13,9,2,2,INK);P.set(8,9,'#ffffff');P.set(13,9,'#ffffff');
  _eye4(P,8.6,9.4,0.9,'#3a1a08');_eye4(P,13.6,9.4,0.9,'#3a1a08');
  if(f){P.rect(1,5,3,1,'#fff7a0');P.rect(18,5,3,1,'#fff7a0');P.rect(1,8,2,1,'#fff7a0');P.rect(19,8,2,1,'#fff7a0')}
  P.outline(INK);P.reg('e_crumbfly_'+f)}
 // CRUMB BIT: jagged tiny burnt shard (2 frames)
 for(let f=0;f<2;f++){const P=new PBX(16,14);
  P.tri(8,1,15,7,2,8,'#3a1c0c');P.tri(3,6,14,8,6,13,'#5a2a10');P.tri(8,5,13,10,4,11,'#24140a');
  P.rect(9,7,2,1,'#ff8a00');if(f)P.set(11,6,'#ffd400');P.rect(6,7,3,1,INK);
  P.outline(INK);P.reg('e_crumbmini_'+f)}
 // toast slice projectile
 {const P=new PBX(14,12);P.box(1,2,12,8,'#c8862a',2);P.rect(2,3,10,6,'#f6d36b');P.rect(3,4,3,1,'#fff7a0');P.outline(INK);P.reg('e_toastshot')}
}
v8EnemyArt();
{const _ef=enemyFrame;enemyFrame=function(e){
 switch(e.t){
  case'ragetoaster':return 'e_ragetoaster_'+(e.st=='run'?2:e.st=='stun'?3:(Math.abs(e.vx)+Math.abs(e.vy)>.05||1)?((GS.t+((e.x*7)|0))>>3)%2:0);
  case'burntend':return 'e_burntend_'+(((GS.t+((e.x*3)|0))>>3)%2);
  case'butterblob':return 'e_butterblob_'+[0,1,0,2][(((GS.t+((e.x*5)|0))>>3)%4)];
  case'staticskull':return 'e_staticskull_'+(e.tele>0?2:((GS.t>>2)%2));
  case'spambot':return 'e_spambot_'+((GS.t>>4)%2);
  case'doomscroll':return 'e_doomscroll_'+(e.st=='tell'||e.st=='fire'?2:((GS.t>>3)%2));
  case'jamjar':return 'e_jamjar_'+((GS.t>>3)%2);
  case'ratiowraith':return 'e_ratiowraith_'+((GS.t>>4)%2);
  case'crumbswarm':return 'e_crumbswarm_'+((GS.t>>3)%2);
  case'crumbfly':return 'e_crumbfly_'+((GS.t>>3)%2);
  case'crumbmini':return 'e_crumbmini_'+((GS.t>>3)%2);
 }
 return _ef(e)}}
{const _deb=typeof drawEbul3==='function'?drawEbul3:()=>false;
 drawEbul3=function(b){if(b&&b.kind=='toast'){const s=SPR.e_toastshot;if(s){bx.save();bx.translate(hd(b.x),hd(b.y));bx.rotate(b.spin||0);bx.drawImage(s.c,-s.w/2,-s.h/2,s.w,s.h);bx.restore();return true}}
  if(b&&b.kind=='jam'){bx.fillStyle=INK;bx.beginPath();bx.arc(b.x,b.y,b.r+.7,0,TAU);bx.fill();bx.fillStyle='#ff2bd6';bx.beginPath();bx.arc(b.x,b.y,b.r,0,TAU);bx.fill();bx.fillStyle='#ffd0e0';bx.fillRect(hd(b.x-1),hd(b.y-1),1,1);return true}
  return _deb(b)}}
function v8DrawExtras(run){if(!run)return;
 for(const e of run.ents){if(e.dead||e.t!='doomscroll')continue;
  if(e.st=='tell'||e.st=='fire'){const ang=e._lang||0,fire=e.st=='fire';
   bx.save();bx.globalAlpha=fire?.85:.35+.15*Math.sin(GS.t*.4);bx.strokeStyle=fire?'#ff2045':'#ffd400';bx.lineWidth=fire?2:1;
   bx.beginPath();bx.moveTo(e.x,e.y);bx.lineTo(e.x+Math.cos(ang)*92,e.y+Math.sin(ang)*92);bx.stroke();bx.restore()}}
 for(const p of run.puddles||[]){if(!p.jam)continue;bx.globalAlpha=.5*Math.min(1,p.t/40);bx.fillStyle='#c81040';bx.beginPath();bx.ellipse(p.x,p.y,p.r,p.r*.62,0,0,TAU);bx.fill();bx.fillStyle='#ff6a90';bx.fillRect(hd(p.x-2),hd(p.y-1),3,1);bx.globalAlpha=1}}

// ---- v0.9 art: six new minis, cracked feed-mirror, item icons ----
function paintKettle(g,o){const f=o.f||0,atk=o.m=='a',cx=48,cy=54;
 v5Rim(g,cx,cy,28,30);_E(g,cx,cy,26,28,'#8a5a2b');_E(g,cx-6,cy-8,14,12,'#c8862a');_E(g,cx+8,cy,8,8,'#e0a050');
 // spout
 _P(g,[cx-26,cy-4,cx-38,cy-18-(atk?6:0),cx-22,cy-8],'#c8862a');_E(g,cx-38,cy-20-(atk?6:0),5,4,'#e0a050');
 // handle
 g.strokeStyle='#5a3a18';g.lineWidth=4;g.beginPath();g.arc(cx+26,cy,10, -1.2,1.2);g.stroke();
 v5Sockets(g,cx,cy-2,1,'#ff8a00');v5Nose(g,cx,cy+10,1);v5Teeth(g,cx-14,cy+20,6,3.5,5,1,'#f4e8c8');
 if(atk||f){g.fillStyle='rgba(232,224,208,.7)';for(let i=0;i<3;i++)_E(g,cx-36+(i%2)*4,cy-28-i*6-f*2,5+i,4,'#e8e0d0')}}
function paintNotif(g,o){const f=o.f||0,atk=o.m=='a',cx=48,cy=50;
 // rounded plaque, not a skull body first
 _RR(g,10,14,76,70,10,atk?'#fff2a8':'#f4e8c8');_RR(g,14,18,68,62,8,'#1a1030');
 v5Rim(g,cx,cy+4,22,24);_E(g,cx,cy+4,20,22,'#2a2040');
 v5Sockets(g,cx,cy,0.9,'#ffd400');v5Nose(g,cx,cy+12,.8);v5Teeth(g,cx-12,cy+22,5,3.5,5,1,'#ffd400');
 // bell
 _E(g,cx,18,8,7,'#ffd400');_RR(g,cx-1,8,2,6,1,'#ffd400');
 // badge
 _E(g,70,22,10,10,'#ff2045');g.fillStyle='#fff';g.font='bold 12px sans-serif';g.fillText('1',66,26+f)}
function paintModem(g,o){const f=o.f||0,atk=o.m=='a',cx=48,cy=50;
 _RR(g,8,28,80,50,4,'#c0a878');_RR(g,12,32,72,42,3,'#8a7050');
 // LED row
 for(let i=0;i<5;i++)_E(g,20+i*12,40,3,3,(atk||(f+i)%2==0)?'#48e070':'#3a2010');
 v5Rim(g,cx,cy+8,20,18);_E(g,cx,cy+8,18,16,'#3a2a18');
 v5Sockets(g,cx,cy+4,0.75,'#48e070');v5Nose(g,cx,cy+14,.7);v5Teeth(g,cx-10,cy+22,5,3,4,1,'#e8d0a8');
 // coiled cord
 g.strokeStyle='#2a2010';g.lineWidth=3;g.beginPath();g.moveTo(12,70);for(let i=0;i<6;i++)g.quadraticCurveTo(6,74+i*4,12,78+i*4);g.lineTo(20,96);g.stroke()}
function paintSnow(g,o){const f=o.f||0,atk=o.m=='a',cx=48,cy=50;
 v5Rim(g,cx,cy,30,32);
 _E(g,cx,cy,28,30,'#1a2830');
 for(let i=0;i<40;i++){const a=i*1.7+f,rr=8+((i*7)%18);g.fillStyle=i%2?'#00f0ff':'#ff2bd6';g.globalAlpha=.7;g.fillRect(cx+Math.cos(a)*rr,cy+Math.sin(a)*rr,2,2)}
 g.globalAlpha=1;v5Sockets(g,cx,cy-2,1.1,'#00f0ff');v5Nose(g,cx,cy+10,1);
 if(atk){_E(g,cx,cy,30,32,'#9be7ff');g.globalAlpha=.35;_E(g,cx,cy,30,32,'#ff2bd6');g.globalAlpha=1}}
function paintDoppel(g,o){const f=o.f||0,atk=o.m=='a',cx=48,cy=52;
 v5Rim(g,cx,cy,22,26);
 // toast body, inverted
 _RR(g,cx-20,cy-24,40,44,6,atk?'#00f0ff':'#1a1030');_RR(g,cx-16,cy-20,32,36,4,'#ff2bd6');
 v5Sockets(g,cx,cy-4,0.9,'#00f0ff');_E(g,cx-8,cy-6,3,3,'#ffffff');_E(g,cx+8,cy-6,3,3,'#ffffff');
 v5Nose(g,cx,cy+6,.7);_RR(g,cx-10,cy+14,20,3,1,'#00f0ff');
 // scanlines
 g.fillStyle='rgba(0,240,255,.45)';for(let y=cy-20;y<cy+20;y+=4)g.fillRect(cx-16,y+f,32,1)}
function paintBuffer(g,o){const f=o.f||0,atk=o.m=='a',cx=48,cy=50;
 // ring
 g.strokeStyle='#00f0ff';g.lineWidth=10;g.beginPath();g.arc(cx,cy,30,f*.4,f*.4+Math.PI*1.4);g.stroke();
 g.strokeStyle='#ff2bd6';g.lineWidth=6;g.beginPath();g.arc(cx,cy,30,f*.4+Math.PI*1.45,f*.4+Math.PI*1.85);g.stroke();
 v5Rim(g,cx,cy,16,18);_E(g,cx,cy,14,16,'#0a1220');
 v5Sockets(g,cx,cy-2,0.7,'#00f0ff');v5Nose(g,cx,cy+6,.6);v5Teeth(g,cx-8,cy+12,4,3,4,1,'#9be7ff');
 if(atk){g.strokeStyle='#ffffff';g.lineWidth=3;g.beginPath();g.arc(cx,cy,34,0,TAU);g.stroke()}}
function v9MiniArt(){
 const frames=(id,paint,W,H)=>{miniHD('mb_'+id+'_0',paint,{m:'i',f:0},W,H);miniHD('mb_'+id+'_1',paint,{m:'i',f:1},W,H);miniHD('mb_'+id+'_a',paint,{m:'a',f:0},W,H)};
 frames('kettle',paintKettle,96,96);frames('notif',paintNotif,96,96);frames('modem',paintModem,96,96);
 frames('snow',paintSnow,96,96);frames('doppel',paintDoppel,96,96);frames('buffer',paintBuffer,96,96);
}
v9MiniArt();
// cracked feed-mirror prop (two frames: intact, broken)
icon('feed_0',32,40,P=>{P.box(4,2,24,34,'#1a1030',3);P.box(7,5,18,28,'#9be7ff',2);P.rect(8,6,16,4,'#e8ffff');P.rect(9,12,4,8,'#00f0ff');P.rect(18,18,5,8,'#ff2bd6');P.rect(14,36,4,4,'#4a4458')});
icon('feed_1',32,40,P=>{P.box(4,2,24,34,'#1a1030',3);P.box(7,5,18,28,'#2a1848',2);P.tri(8,8,24,20,10,32,'#00f0ff');P.tri(22,6,28,16,16,28,'#ff2bd6');P.rect(8,6,16,2,'#ff2bd6');P.rect(14,36,4,4,'#4a4458')});
II('mirrorshard',P=>{P.tri(8,4,20,6,12,22,'#9be7ff');P.tri(12,8,22,18,6,20,'#ff2bd6');P.set(14,10,'#ffffff')});
II('splitpreview',P=>{P.box(4,6,8,14,'#ff2bd6',1);P.box(12,8,8,14,'#00f0ff',1);P.rect(8,4,8,2,'#ffffff')});
II('mutedstory',P=>{P.ell(12,12,8,8,'#1a1030');P.rect(6,10,6,4,'#00f0ff');P.tri(14,8,20,12,14,16,'#00f0ff');P.rect(18,6,2,12,'#ff2bd6')});

// ---- v0.9 render: feed-mirror prop, static hero, timer HUD, flipped/marked minimap, magenta-cyan palette ----
function v9DrawFeed(R){if(!R||!R.feed)return;const p=v9FeedPx(R);if(!p)return;const on=R.feed.broken?1:0;
 shadow(p.x,p.y+10,6);spr('feed_'+on,p.x,p.y-6);if(!on&&GS.t%40<20){bx.globalAlpha=.5;bx.fillStyle='#00f0ff';bx.fillRect(hd(p.x-1),hd(p.y-16),1,6);bx.globalAlpha=1}
 if(on){const t=IS_TOUCH?(R.feed.exit?'WALK IN':'WALK IN'):(R.feed.exit?'WALK IN':'WALK IN');const d=GS.run&&GS.run.P?Math.hypot(GS.run.P.x-p.x,GS.run.P.y-p.y):99;
  if(d<28)text5o(bx,R.feed.exit?'EXIT THE FEED':'ENTER THE FEED',p.x-text5w(R.feed.exit?'EXIT THE FEED':'ENTER THE FEED')/2,p.y+16,'#00f0ff')}}
{const _dr=typeof drawRun==='function'?drawRun:null}
// hook into the run drawer after room: wrap render's play path is heavy; instead wrap a known inner. drawHUD already wraps. Use drawRun if present later.
{const _dpr=typeof drawProps==='function'?drawProps:null}
// After room bg is drawn, we need the mirror in world space. Hook drawRoomEmissive or the end of drawRun.
{const _ren=render;render=function(){_ren();/* HUD bits drawn in drawHUD wrap */}}
{const _dh=drawHUD;drawHUD=function(){_dh();const run=GS.run;if(!run||GS.mode!='play')return;
 if(run.mirror){const sec=Math.max(0,Math.ceil((run.mirrorT||0)/60));const lab='FEED '+sec+'s';const L=hudLayout();
  text5o(bx,lab,(LW-text5w(lab))/2|0,ROOMY-10,'#00f0ff');
  text5s(bx,'STATIC',L.gold.x,L.gold.y+9,'#ff2bd6')}
 if(run.room&&run.room.miniMod&&run.room.kind=='miniboss'&&!run.room.cleared){const m=run.room.miniMod.toUpperCase();if(m)text5s(bx,m+' MINI',LW-text5w(m+' MINI')-(IS_TOUCH?50:8),ROOMY-10,'#ff8a00')}}}
{const _rc=roomColor;roomColor=function(r){if(r&&r.kind=='reflect')return '#00f0ff';if(r&&r.feed)return '#00f0ff';return _rc(r)}}
{const _dm=drawMinimap;drawMinimap=function(m){_dm(m);const run=GS.run,cur=run&&run.room;if(!run||!cur)return;
 const cw=7,ch=4;for(const r of run.F.rooms){if(!r.feed&&r.kind!='reflect')continue;if(r.hidden||(!r.visited&&!r.seen))continue;
  const gx=r.gx-cur.gx+2,gy=r.gy-cur.gy+2;if(gx<0||gy<0||gx>4||gy>4)continue;
  const x=m.x+gx*(cw+1),y=m.y+gy*(ch+1);bx.fillStyle='#00f0ff';bx.fillRect(x+1,y,cw-2,1);bx.fillRect(x+2,y+1,3,2)}}}
{const _db=drawBigMap;drawBigMap=function(){_db();const run=GS.run;if(!run||!GS.map)return;
 if(run.mirror){const tt=MIRROR_NAME;text5o(bx,tt,(LW-text5w(tt))/2|0,18,'#00f0ff')}
 for(const r of run.F.rooms){if(!(r.feed||r.kind=='reflect'))continue;if(r.hidden||(!r.visited&&!r.seen))continue;
  /* marks already via roomColor cyan */ }
 const tag='MIRROR';const w=text5w(tag)+14;text5s(bx,tag,8,LH-12,'#00f0ff');bx.fillStyle='#00f0ff';bx.fillRect(8-8,LH-12,5,5)}}
// draw the feed prop and mini telegraphs in the room
{const _droom=typeof drawRun==='function'?null:null}
function v9DrawWorldFX(){const run=GS.run;if(!run||!run.room||GS.mode!='play')return;
 bx.save();const cam=GS.cam||{x:0,y:0,z:1};bx.translate(ROOMX,ROOMY);if(cam.z&&cam.z!=1){bx.translate(RPW/2,RPH/2);bx.scale(cam.z,cam.z);bx.translate(-RPW/2-cam.x,-RPH/2-cam.y)}
 v9DrawFeed(run.room);
 for(const e of run.ents){if(e.dead||!e.mini)continue;
  if(e.marks){bx.globalAlpha=.45;bx.fillStyle='#ffd400';for(const m of e.marks)bx.fillRect(m.x-m.w/2,TILE,m.w,Math.min(m.h,RPH-2*TILE));bx.globalAlpha=1}
  if(e.st=='spin'&&e.rad){bx.strokeStyle='#00f0ff';bx.lineWidth=3;bx.beginPath();bx.arc(e.x,e.y,e.rad,e.gap+.5,e.gap+TAU-.5);bx.stroke();bx.strokeStyle='#0a0a0f';bx.beginPath();bx.arc(e.x,e.y,e.rad,e.gap-.45,e.gap+.45);bx.stroke()}
  if(e.shielded&&e.crystals>0){bx.globalAlpha=.5;bx.strokeStyle='#00f0ff';bx.beginPath();bx.arc(e.x,e.y,e.r+8,0,TAU);bx.stroke();bx.globalAlpha=1}
  if(e.mirrorTint||run.mirror){bx.globalAlpha=.35;bx.fillStyle='#ff2bd6';bx.fillRect(hd(e.x-1),hd(e.y-10),1,12);bx.fillStyle='#00f0ff';bx.fillRect(hd(e.x+1),hd(e.y-10),1,12);bx.globalAlpha=1}}
 if(run.P&&run.P.staticForm){const P=run.P;bx.globalAlpha=.5;bx.fillStyle='#00f0ff';bx.fillRect(hd(P.x-6),hd(P.y-10),1,14);bx.fillStyle='#ff2bd6';bx.fillRect(hd(P.x+5),hd(P.y-10),1,14);bx.globalAlpha=1}
 bx.restore()}
{const _ren2=render;render=function(){_ren2();if(GS.v5sheet)return;if(GS.run&&(GS.mode=='play'||GS.mode=='pause')){
  // world FX were requested after the room blit; they must sit in the logical buffer before present. Re-call into buf if we missed it.
 }}}
// Inject world FX into the logical buffer by wrapping drawRun (defined in 70-render)
{const _drn=drawRun;drawRun=function(){_drn();v9DrawWorldFX()}}
// palette: keep Effects Low respected, but always a cheap tint in the feed
{const _pb=presentBuf;presentBuf=function(){
 const run=GS.run,inM=run&&run.mirror&&GS.mode=='play';
 if(inM){GS.ca=Math.max(GS.ca||0, SAVE.set.fx?10:4);GS.glitch=Math.max(GS.glitch||0, SAVE.set.fx?6:2)}
 _pb();
 if(inM){const W=cv.width,H=cv.height;cx.save();cx.globalCompositeOperation='screen';cx.globalAlpha=SAVE.set.fx?.16:.10;cx.fillStyle='#ff2bd6';cx.fillRect(0,0,W,H);
  cx.globalAlpha=SAVE.set.fx?.14:.08;cx.fillStyle='#00f0ff';cx.fillRect(6,0,W,H);cx.restore()}
}}

{const _ds=drawMiniSheet;drawMiniSheet=function(){const ids=(typeof MINI_IDS_ALL!=='undefined'?MINI_IDS_ALL:MINI_IDS);
 bx.fillStyle='#0a0614';bx.fillRect(0,0,LW,LH);
 const cols=6,rows=Math.ceil(ids.length/cols),cw=LW/cols,ch=(LH-16)/rows;
 text5o(bx,'THE SKULL COLLECTION',(LW-text5w('THE SKULL COLLECTION'))/2|0,4,'#ffd400');
 ids.forEach((id,i)=>{const M=MINIS[id],cx=(i%cols)*cw+cw/2,cy=16+((i/cols)|0)*ch+ch/2+2;
  const n=id=='poly'?'mb_poly_lead_0':id=='totem'?'mb_totem_0':'mb_'+id+'_0';
  if(SPR[n])spr(n,cx,cy-8,false,{sx:.52,sy:.52});const nm=M.name;text5s(bx,nm,cx-text5w(nm)/2,cy+ch/2-9,M.col)})}}

// ---- touch: floating twin sticks (left MOVE, right AIM + FIRE; tap or hold the right stick to shoot) ----
const TOUCH={l:{on:false,id:null,ox:0,oy:0,vx:0,vy:0,mag:0,t0:0,moved:0},r:{on:false,id:null,ox:0,oy:0,vx:0,vy:0,mag:0,t0:0,moved:0,hold:false},tapFire:0,interact:0,roll:0,blank:0,bomb:0,spec:0,
 reset(){for(const s of[this.l,this.r]){s.on=false;s.id=null;s.vx=s.vy=s.mag=0;s.hold=false}this.tapFire=0;this.interact=0;this.roll=this.blank=0;this.spec=0;this.bomb=0;layoutSticks()}};
const JR=50;
function cssInsets(){const s=getComputedStyle(document.documentElement);
 const n=k=>parseFloat(s.getPropertyValue(k))||0;
 return{t:n('--sat'),b:n('--sab'),l:n('--sal'),r:n('--sar')}}
function idlePos(side){const ins=cssInsets();
 const m=Math.min(84,Math.max(64,CW*.09));
 const left=(side=='l')!=!!SAVE.set.lefty;
 const x=left?m+ins.l:CW-m-ins.r;
 const y=CH-m-ins.b;
 return[x,y]}
// action buttons sit on the AIM thumb's side, just inside/above its stick (mirrored in left-handed mode)
function layoutButtons(){const[ax,ay]=idlePos('r'),s=SAVE.set.lefty?1:-1,rb=$('tRoll'),bb=$('tBlank');if(!rb)return;
 const big=Math.min(64,Math.max(52,CW*.06)),sm=Math.max(44,big*.78|0);
 rb.style.width=rb.style.height=big+'px';bb.style.width=bb.style.height=sm+'px';
 const place=(el,x,y)=>{el.style.left=(x-el.offsetWidth/2)+'px';el.style.top=(y-el.offsetHeight/2)+'px'};
 const ry=ay-JR-big*.75;place(rb,ax,ry);place(bb,ax+s*Math.max(big*.95,48),ry-Math.max(big*.9,56));
 const b=GS.run&&GS.run.P;bb.textContent='BLANK'+(b?' '+b.blanks:'');bb.classList.toggle('dim',!!b&&b.blanks<=0);rb.classList.toggle('dim',!!b&&b.rollCd>0)}
function layoutSticks(){for(const side of['l','r']){const s=TOUCH[side],el=$('j'+side);const[x,y]=s.on?[s.ox,s.oy]:idlePos(side);el.style.left=x+'px';el.style.top=y+'px';el.classList.toggle('on',s.on);el.style.opacity=s.on?1:.5;
 const k=el.firstElementChild;k.style.transform=`translate(${s.vx*JR}px,${s.vy*JR}px)`}layoutButtons()}
RESIZE_HOOKS.push(layoutSticks);
function pressTB(id){const map={tRoll:'roll',tBlank:'blank',tBomb:'bomb',tSpec:'spec'};const k=map[id];if(!k)return false;
 if(GS.mode=='play'||GS.mode=='hub'){TOUCH[k]=1;const el=$(id);if(el){el.classList.add('hit');setTimeout(()=>el.classList.remove('hit'),120)}}return true}
function touchHitEl(t){const pt=document.elementFromPoint(t.clientX,t.clientY);if(pt)return pt;return t.target||null}
function tStart(e){if(GS.howTo){if(e.cancelable)e.preventDefault();return}
 if(!document.body.classList.contains('playing')||GS.mode=='panel'||GS.mode=='pause'||GS.mode=='settings'||GS.mode=='perk'||GS.mode=='over'||GS.mode=='select'||GS.mode=='title')return;let used=false;
 for(const t of e.changedTouches){
  const hit=touchHitEl(t);const btn=hit&&hit.closest&&hit.closest('.tb');
  if(btn){used=true;if(btn.id=='tPause'){pause();continue}if(btn.id=='tMap'){if(GS.mode=='play')GS.map=!GS.map;continue}pressTB(btn.id);continue}
  if(hit&&hit.closest&&hit.closest('.ov'))continue;used=true;
  const side=((t.clientX<CW/2)!=!!SAVE.set.lefty)?'l':'r',s=TOUCH[side];if(s.on)continue;s.on=true;s.id=t.identifier;
  const ins=cssInsets(),m=60+Math.max(ins.l,ins.r,0);s.ox=clamp(t.clientX,m,CW-m);s.oy=clamp(t.clientY,m,CH-m);s.vx=s.vy=s.mag=0;if(side=='r'){s.t0=performance.now();s.moved=0;s.hold=false}else{s.t0=performance.now();s.moved=0}}
 layoutSticks();if(used&&e.cancelable)e.preventDefault()}
function tMove(e){for(const t of e.changedTouches){for(const side of['l','r']){const s=TOUCH[side];if(!s.on||s.id!==t.identifier)continue;let dx=(t.clientX-s.ox)/JR,dy=(t.clientY-s.oy)/JR;const m=Math.hypot(dx,dy);
 if(m>1){// drag the base along so the stick never "runs out"
  s.ox+=(dx/m)*(m-1)*JR;s.oy+=(dy/m)*(m-1)*JR;dx/=m;dy/=m}const mm=Math.min(1,m);s.mag=mm<.12?0:mm;s.vx=s.mag?dx:0;s.vy=s.mag?dy:0;if(side=='r')s.moved=Math.max(s.moved,Math.hypot(t.clientX-s.ox,t.clientY-s.oy));else s.moved=Math.max(s.moved||0,Math.hypot(t.clientX-s.ox,t.clientY-s.oy))}}
 layoutSticks();const used=TOUCH.l.on||TOUCH.r.on;const onOv=e.target&&e.target.closest&&e.target.closest('.ov');
 if((used||(document.body.classList.contains('playing')&&!onOv))&&e.cancelable)e.preventDefault()}
function tEnd(e){let used=false;for(const t of e.changedTouches){for(const side of['l','r']){const s=TOUCH[side];if(!s.on||s.id!==t.identifier)continue;
 used=true;
 const quick=performance.now()-(s.t0||0)<230&&(s.moved||0)<16;
 if(side=='r'&&quick)TOUCH.tapFire=1;
 if(side=='l'&&quick)TOUCH.interact=1;
 s.on=false;s.id=null;s.vx=s.vy=s.mag=0;s.hold=false}}layoutSticks();
 const onMenu=e.target&&e.target.closest&&e.target.closest('.ov')&&(e.target.closest('button')||e.target.closest('.card')||e.target.closest('.row'));
 if((used||(document.body.classList.contains('playing')&&!onMenu))&&e.cancelable)e.preventDefault()}
addEventListener('touchstart',tStart,{passive:false});addEventListener('touchmove',tMove,{passive:false});addEventListener('touchend',tEnd,{passive:false});addEventListener('touchcancel',tEnd,{passive:false});
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('gesturestart',e=>{if(e.cancelable)e.preventDefault()});
addEventListener('gesturechange',e=>{if(e.cancelable)e.preventDefault()});
addEventListener('dblclick',e=>{if(document.body.classList.contains('playing')&&e.cancelable)e.preventDefault()},{passive:false});
function touchTick(){const r=TOUCH.r;if(r.on&&r.mag<=.28&&performance.now()-r.t0>230)r.hold=true;if(TOUCH.interact){TOUCH._intHold=(TOUCH._intHold||0)+1;if(TOUCH._intHold>2){TOUCH.interact=0;TOUCH._intHold=0}}else TOUCH._intHold=0}
$('tPause').addEventListener('click',e=>{e.stopPropagation();pause()});
$('tMap').addEventListener('click',e=>{e.stopPropagation();if(GS.mode=='play')GS.map=!GS.map});
if(IS_TOUCH)document.body.classList.add('touch');
const tAct=(id,k)=>{const el=$(id);if(!el)return;const f=e=>{e.stopPropagation();if(e.cancelable)e.preventDefault();if(GS.mode=='play'||GS.mode=='hub'){TOUCH[k]=1;el.classList.add('hit');setTimeout(()=>el.classList.remove('hit'),120)}};el.addEventListener('touchstart',f,{passive:false});el.addEventListener('mousedown',f)};
tAct('tRoll','roll');tAct('tBlank','blank');

// ---- v0.4 touch: SPECIAL button on the aim thumb's side (mirrored in left-handed mode), clear of ROLL / BLANK / sticks; cooldown ring ----
{const _lb=layoutButtons;layoutButtons=function(){_lb();const sb=$('tSpec');if(!sb)return;const[ax,ay]=idlePos('r'),s=SAVE.set.lefty?1:-1,big=Math.min(64,Math.max(52,CW*.06)),w=Math.max(44,big*.86|0);
 sb.style.width=sb.style.height=w+'px';const ry=ay-JR-big*.75;sb.style.left=(ax+s*big*1.95-w/2)+'px';sb.style.top=(ry+big*.15-w/2)+'px';specButtonTick(GS.run&&GS.run.P,true)}}
let SPEC_UI='';
function specButtonTick(P,force){const sb=$('tSpec');if(!sb)return;const S=P&&SPECIALS[P.hero];const p=S&&P.specCd>0?1-P.specCd/Math.round(S.cd*(P.specMul||1)):1;const key=(S?S.short:'SPECIAL')+'|'+(p*20|0);if(key==SPEC_UI&&!force)return;SPEC_UI=key;
 sb.textContent=S?S.short:'SPECIAL';sb.style.setProperty('--p',p.toFixed(2));sb.classList.toggle('dim',p<1)}
tAct('tSpec','spec');

for(const n of[document.documentElement,document.body]){try{n.style.webkitTouchCallout="none";n.style.webkitUserSelect="none";n.style.userSelect="none"}catch(e){}}
// ---- v0.8.1 how-to overlay + first-run on touch, reachable from pause/settings ----
function showHowTo(){const el=$('howTo');if(!el)return;el.classList.add('show');GS.howTo=1}
function hideHowTo(){const el=$('howTo');if(!el)return;el.classList.remove('show');GS.howTo=0;if(SAVE&&SAVE.set){SAVE.set.howToSeen=1;save()}}
function maybeShowHowTo(){if((navigator.webdriver&&!window.FORCE_HOWTO)||(window.BOT&&BOT.on))return;if(!IS_TOUCH||(SAVE.set&&SAVE.set.howToSeen)||GS.howTo)return;showHowTo()}
function bindHowTo(){const go=$('bHowGo'),hp=$('bHowPause'),hs=$('bHowSet'),el=$('howTo');
 const dismiss=e=>{if(e){e.stopPropagation();if(e.cancelable)e.preventDefault()}hideHowTo()};
 if(go){go.addEventListener('click',dismiss);go.addEventListener('touchend',dismiss,{passive:false})}
 if(el){el.addEventListener('click',e=>{if(e.target===el||e.target===el.querySelector('h2')||e.target.tagName=='P')dismiss(e)});
  el.addEventListener('touchend',e=>{if(e.target===el||(e.target&&e.target.closest&&e.target.closest('#howTo')&&!e.target.closest('#bHowGo'))){/* allow tap anywhere on the card */dismiss(e)}},{passive:false})}
 if(hp)hp.onclick=e=>{e.stopPropagation();if(GS.mode=='pause'){PREV_MODE=PREV_MODE||'play';setMode(PREV_MODE)}showHowTo()};
 if(hs)hs.onclick=e=>{e.stopPropagation();showHowTo()}}
bindHowTo();
{const _go=openSelect;openSelect=function(){const r=_go.apply(this,arguments);return r}}
{const _eh=enterHub;enterHub=function(){const r=_eh.apply(this,arguments);maybeShowHowTo();return r}}
// show after a run actually starts from the select screen (bGo)
{const sel=$('bGo');if(sel){const prev=sel.onclick;sel.addEventListener('click',()=>setTimeout(maybeShowHowTo,80))}}

function armTouchClicks(root){const els=(root||document).querySelectorAll('button,.card');
 for(const el of els){if(el.dataset.touchArm||el.classList.contains('tb')||(el.closest&&el.closest('#tc')))continue;
  el.dataset.touchArm='1';
  el.addEventListener('touchend',e=>{if(document.body.classList.contains('playing')&&!el.closest('.ov')&&!el.closest('#howTo'))return;
   if(e.cancelable)e.preventDefault();el.click()},{passive:false})}}
armTouchClicks();
{const _sm=setMode;setMode=function(m){const r=_sm.apply(this,arguments);setTimeout(()=>armTouchClicks(),0);return r}}

// ---- main loop + test hooks ----
function step(){GS.t++;touchTick();if(GS.banner&&!GS.paused)GS.banner.t++;
 if(pressed('Escape')||pressed('p')){if(GS.mode=='pause')setMode(PREV_MODE);else if(GS.mode=='panel')$('bClose').click();else if(GS.map)GS.map=false;else pause()}
 if((pressed('m')||pressed('Tab'))&&GS.mode=='play')GS.map=!GS.map;
 if(GS.mode=='perk'){for(const k of['1','2','3'])if(pressed(k)&&performance.now()-PERK_T>400)pickPerk(+k-1)}
 const frozen=GS.hitstop>0&&GS.mode=='play';if(frozen)GS.hitstop--;
 if(frozen){}else if(GS.mode=='play'&&GS.run&&!GS.map){if(GS.slide){GS.slide.t+=1/13;if(GS.slide.t>=1)GS.slide=null}else updateRun()}
 else if(GS.mode=='hub'&&GS.hub)updateHub();
 if(!frozen&&((GS.mode=='play'&&!GS.map)||GS.mode=='hub'))fxStep();
 if(GS.shake>0)GS.shake*=.85,GS.shake<.3&&(GS.shake=0);if(GS.glitch>0)GS.glitch--;if(GS.ca>0)GS.ca--;if(!frozen)PRESS.clear()}
// hold-to-fire on touch: aim at the nearest enemy (or keep the last aim)
const _readAim=readAim;readAim=function(){const a=_readAim();if(a)return a;const r=TOUCH.r;if(r.on&&r.hold){const P=GS.run.P,t=nearestTarget(999);if(t){const an=Math.atan2(t.y-P.y,t.x-P.x);return{x:Math.cos(an),y:Math.sin(an),src:'hold'}}return{x:P.aim[0],y:P.aim[1],src:'hold'}}return null};
let ACC=0,LAST=performance.now();
// perf ring buffers (CPU ms per frame for update+render, and rAF interval) -> CR.perfStats()
const PERF={cpu:new Float32Array(600),iv:new Float32Array(600),i:0,n:0};
function frame(t){const iv=t-LAST;ACC+=Math.min(100,iv);LAST=t;const t0=performance.now();let n=0;while(ACC>=1000/60&&n<6){step();ACC-=1000/60;n++}try{render()}catch(e){if(!frame.err){frame.err=String(e&&e.stack||e);console.warn('render',e)}}
 PERF.cpu[PERF.i]=performance.now()-t0;PERF.iv[PERF.i]=iv;PERF.i=(PERF.i+1)%600;PERF.n=Math.min(600,PERF.n+1);requestAnimationFrame(frame)}
function perfStats(reset){const n=PERF.n,c=Array.from(PERF.cpu.slice(0,n)).sort((a,b)=>a-b),v=Array.from(PERF.iv.slice(0,n)).sort((a,b)=>a-b);const avg=a=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length);
 const r={frames:n,cpuAvg:+avg(c).toFixed(2),cpuP95:+(c[Math.floor(n*.95)]||0).toFixed(2),cpuMax:+(c[n-1]||0).toFixed(2),intervalAvg:+avg(v).toFixed(2),fps:+(1000/Math.max(1,avg(v))).toFixed(1)};if(reset){PERF.n=0;PERF.i=0}return r}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&GS.mode=='play')pause()});
resize();layoutSticks();playSong('title');requestAnimationFrame(frame);
if(QS.get('mode')=='hub')enterHub();
// test / debug hooks (used by the headless test suite; no effect on normal play)
window.CR={VERSION,HD,ART,GS,SPR,get SAVE(){return SAVE},genFloor,validateFloor,itemPool,startRun,enterHub,openSelect,loadSave,save,hudLayout,toCss,AU,ITEMS,HEROES,
 step:(n=1)=>{for(let i=0;i<n;i++)step();const r=GS.run;if(r&&r.over&&!r.ended&&GS.mode=='play'){let g=120;while(r.endT>0&&GS.mode=='play'&&!r.ended&&g--)step();if(!r.ended)endRun(false,r._bank|0)}},killAll(){const r=GS.run;if(!r)return;for(const e of r.ents)if(!e.boss&&!e.dead)killEnemy(e)},
 goto(id){const r=GS.run;r.room.cleared=true;enterRoom(id,null);GS.slide=null},layout:()=>({LW,ROOMX,ROOMY,SC,OX,OY,DPR}),TOUCH,giveItem:(id)=>giveItem(GS.run.P,id),setMode,perfStats,render,get renderErr(){return frame.err||null},
 pickPerk,openPerks,useBlank,startRoll,loadFloor,usePortal,explode,hurtPlayer:(n)=>hurtPlayer(n,null),PERKS,WEAPONS,BOSSES,ENEMIES,SKINS,CHALLENGES,NPCS,THEMES,FLOOR_BOSS,MAX_FLOOR,RELIC_SHOP,BASE_POOL,SYNERGIES,LORE,liveProps,propGrid,
 spawnBoss(id){const r=GS.run;r.ents=r.ents.filter(e=>!e.boss);const e=makeBoss(id,120,62);r.ents.push(e);return e},hasSyn:k=>hasSyn(k),
 wpn(id){const P=GS.run.P;P.wpn=id;P.ammo=WEAPONS[id].ammo},hitProp,flipTable,breakProp,bulletSolid,initRoomProps,buildDyn,ebullet:(...a)=>ebullet(...a),alarmOn:R=>alarmOn(R),damageEnemy:(e,n)=>damageEnemy(e,n,null),killEnemy:e=>killEnemy(e),spawnEnemy:(t,x,y)=>spawnEnemy(t,x,y,false)};

// ---- v0.4 test / debug hooks (headless suite only; no effect on normal play) ----
Object.assign(window.CR,{heroIntro:(h,o)=>heroIntro(h,o),useSpecial,raiseFlag,rescueCage,broRespawn,hitTerr,terrAtPx,breakTerr,bomberBoom,SPECIALS,KEGS,TERRAIN,HERO_INTRO,V4:()=>V4(),
 setTerrain(cells){const R=GS.run.room;R.terrain=cells.map(([x,y,k])=>({x,y,k:k||'brick'}));R.th=null;initRoomProps(R);GS.run.flowT=0},
 addProps(list){const R=GS.run.room;const old=(R.pl||[]).filter(p=>!p.dead);R.props=list.map(([k,x,y])=>({k,x,y}));R.pl=null;R.th=R.th;initRoomProps(R);return R.pl}});

// ---- v0.4.1 test hooks ----
{const _ra=readAim;readAim=function(){const a=_ra();if(a&&GS.run&&GS.run.P&&Math.abs(a.x)+Math.abs(a.y)>.05){const m=Math.hypot(a.x,a.y)||1;GS.run.P.aim=[a.x/m,a.y/m]}return a}}
Object.assign(window.CR,{VERSION,FURN_HP,GUNS,OBSTACLE_KS,isObstacle,furnKind,obstDmg,gunId,gunOf,gunAngle,gunHand,muzzleOf,drawGun,liveProps,buildDyn,hitProp,breakProp,initRoomProps,flipTable,restoreFloor,fire,mkShot,
 gunInfo(){const P=GS.run&&GS.run.P;if(!P)return null;const[mx,my]=muzzleOf(P),[hx,hy]=gunHand(P);return{id:gunId(P),spr:gunOf(P).spr,ang:gunAngle(P),aim:(P.aim||[]).slice(),muzzle:[+mx.toFixed(2),+my.toFixed(2)],hand:[+hx.toFixed(2),+hy.toFixed(2)],kick:P.gunKick||0,wpn:P.wpn}}});

SKIN_LOOK.void=L=>({...L,skull:mix(L.skull,'#1a1030',.45),body:'#161022',leg:'#0a0814',eye:'#00f0ff',shoe:'#ff2bd6',hatC:'#2a1248',teeth:'#c9b8ff',rgb:1});
// ---- v0.5 test hooks ----
function setPits(cells){const R=GS.run&&GS.run.room;if(!R)return;R.pits=new Uint8Array(91);
 for(const c of cells||[]){const x=c.x??c[0],y=c.y??c[1];if(x>=0&&y>=0&&x<=12&&y<=6)R.pits[y*13+x]=1}
 v5BuildWalk(R)}
function addTrapsHook(list){const R=GS.run&&GS.run.room;if(!R)return;
 R.traps=(list||[]).map(t=>{if(Array.isArray(t))return {k:t[0],x:t[1],y:t[2],dir:t[3]||'e',axis:t[4],len:t[5],crush:t[6]};return {...t}});
 R.tl=null;initTraps(R)}
function trapsOffFor(n){if(GS.run)V5().trapOff=Math.max(V5().trapOff,n||180)}
Object.assign(window.CR,{
 VERSION,MINIS,MINI_IDS,MINI_POOL,TRAP_KS,PIT_LAYOUTS,POLY_ROLES,
 V5:()=>V5(),
 pitAt,pitCell,fallPlayer,isOneTileGap,nearestFloor,setPits,initTraps,triggerPlate,trapTick,trapsOff,
 addTraps:addTrapsHook,trapsOffFor,
 spawnMini,updateMini,miniDefeated,miniSpr,miniFrame,miniIntro,
 pitGrid,v5Ok,v5FillPits,pickMiniRoom,v5Decorate,v5BuildWalk,
 showMiniSheet(){GS.v5sheet=1},hideMiniSheet(){GS.v5sheet=0},
 ITEMS,SKINS
});

// ---- v0.6 test hooks, hub decorate, fps auto-low ----
{const _mh=makeHubRoom;makeHubRoom=function(){const r=_mh();v6DecorateHub(r);return r}}
{const _frame=frame;frame=function(t){_frame(t);v6WatchFps()}}

Object.assign(window.CR,{
 NFT_PIECES,NFT_ATLAS,NFT_CELL,NFT_TINT,NFT_THEME_TINT,
 nftReady:()=>NFT_READY,nftErr:()=>NFT_ERR,nftImg:()=>NFT_IMG,
 nftPiece,fxHi,v6Cap,v6Count,v6Can,doorRect,rectsHit,artHitsDoor,
 v6PlaceArt,v6PlaceVents,v6Decorate,v6DecorateHub,setArt,setVents,
 v6Smoke,v6Ember,v6BossSmoke,v6ForceLow,v6ForceHigh,v6WatchFps,v6CullCasings,
 drawWallArt,drawV6Smoke,
 fxq:()=>SAVE.set.fxq,setFxq:v=>{SAVE.set.fxq=v?1:0}
});
Object.defineProperty(window.CR,'NFT_READY',{get(){return NFT_READY}});
Object.defineProperty(window.CR,'NFT_ERR',{get(){return NFT_ERR}});
Object.defineProperty(window.CR,'NFT_IMG',{get(){return NFT_IMG}});

// ---- v0.7 hooks: validateFloor, CR exports, touch bomb, curse-aware map ----
function v7Unshift(r){const orig=(r.cells||[]).find(c=>c.orig)||{ox:0,oy:0};const dx=orig.ox*13,dy=orig.oy*7;
 const snap={pits:r.pits,center:r.center&&r.center.slice(),spawns:r.spawns,pickups:r.pickups,props:r.props,traps:r.traps};
 r.pits=r.pits13||new Uint8Array(91);
 r.center=[Math.max(0,Math.min(12,(r.center?r.center[0]-dx:6))),Math.max(0,Math.min(6,(r.center?r.center[1]-dy:3)))];
 r.spawns=[];r.pickups=[];r.props=[];r.traps=[];
 return snap}
function v7Restore(r,snap){r.pits=snap.pits;r.center=snap.center;r.spawns=snap.spawns;r.pickups=snap.pickups;r.props=snap.props;r.traps=snap.traps}
{const _vf=validateFloor;validateFloor=function(F){const stash=[];
 for(const r of F.rooms){if(v7Sized(r))stash.push([r,v7Unshift(r)])}
 let errs=_vf(F);
 for(const[r,snap]of stash)v7Restore(r,snap);
 const sec=F.rooms.filter(r=>!r.hidden&&r.kind=='secret');
 if(sec.filter(s=>s.super).length>=1)errs=errs.filter(e=>e!=='multiple secrets'&&e!=='secret orphan');
 const geo=/^(pits block|prop on wall|door unreachable|spawn blocked|pickup blocked|prop overlaps|center blocked|trap in pit|trap oob|pit in door|cage in pit)/;
 errs=errs.filter(e=>{if(!geo.test(e))return true;const m=e.match(/(\d+)/);if(!m)return true;const r=F.rooms[+m[1]];return !(r&&v7Sized(r))});
 for(const r of F.rooms){if(r.hidden)continue;if(v7Sized(r)&&!v7Ok(r))errs.push('v7 pits block '+r.id);
  for(const t of doorTiles(r)){if(r.pits&&v7PitVal(r,t.x,t.y))errs.push('pit in door '+r.id+t.d)}}
 return errs}}
{const _lb=layoutButtons;layoutButtons=function(){_lb();const el=$('tBomb');if(!el)return;const[ax,ay]=idlePos('r'),s=SAVE.set.lefty?1:-1,big=Math.min(64,Math.max(52,CW*.06)),w=Math.max(44,big*.78|0);
 el.style.width=el.style.height=w+'px';const ry=ay-JR-big*.75;el.style.left=(ax+s*Math.max(big*.95,48)-w/2)+'px';el.style.top=(ry-Math.max(big*1.75,110)-w/2)+'px';
 const P=GS.run&&GS.run.P;el.textContent='BOMB'+(P?' '+(P.bombs||0):'');el.classList.toggle('dim',!!P&&(P.bombs||0)<=0)}
 if(typeof tAct=='function')tAct('tBomb','bomb')}
{const _rs=TOUCH.reset;TOUCH.reset=function(){_rs.call(TOUCH);TOUCH.bomb=0;TOUCH.crumb=0}}
if(window.CR){window.CR.validateFloor=validateFloor;window.CR.genFloor=genFloor}
Object.assign(window.CR,{
 VERSION,V7_SHAPES,PIT_STYLES,PIT_STYLE_FOR,TOAST_SET,V7_CURSES,BURNT_DEALS,GOLDEN_DEALS,CRUMB_FX,
 Rsz,roomCells,roomHasCell,doorTiles,doorTileAt,v7Sized,v7Ok,v7FillPits,v7Decorate,v7Expand,v7AddPits,v7StylePits,v7Reach,v7WalkGrid,pitMask,v7PitVal,v7CamWant,v7TickCam,v7MinimapCells,
 useBomb,useCrumb,v7CheckToast,v7TakeDeal,XOVER_IDS,XOVER_TAG,v7SmokeReveal,v7ForkTryZap,v7Rico,v7TickFamiliar,V8_NEW,V8_OLD,V8_FLOOR_TINT,v8Ai,v8RageSlam,v7SpawnWave,DEATH_LINES,showHowTo,hideHowTo,maybeShowHowTo,cssInsets,pressTB,audioState:()=>AU&&AU.ac&&AU.ac.state,
 setShape(shape,cells){const R=GS.run&&GS.run.room;if(!R)return;const sh=V7_SHAPES[shape];if(!sh)return;
  const cs=cells||sh.cells.map(([ox,oy],i)=>({gx:R.gx+ox,gy:R.gy+oy,ox,oy,orig:i==0}));
  const RR=RNG((R.seed||1)^0x77);v7ApplyShape(R,shape,cs,GS.run.floor||1,RR);R.bg=bakeRoom(R,R.theme||GS.run.floor);GS.roomBg=R.bg;GS.cam=v7CamWant(R,GS.run.P);if(typeof v5BuildWalk=='function')v5BuildWalk(R)},
 setPitStyle(s){const R=GS.run&&GS.run.room;if(R)R.pitStyle=s},
 gotoCell(gx,gy){const r=roomAt(gx,gy);if(r){GS.run.room.cleared=true;enterRoom(r.id,null);GS.slide=null}}
});

// ---- v0.9 hooks: music, curator, skin look, test API, loadFloor reset ----
SKIN_LOOK.cyan=L=>({...L,skull:mix(L.skull,'#00f0ff',.4),body:'#102028',leg:'#081018',eye:'#ff2bd6',shoe:'#00f0ff',hatC:'#1a3050',teeth:'#9be7ff',rgb:1});
{const _sf=songFor;songFor=function(key){if(key=='mirror'||key=='feed'){const fl=(GS.run&&GS.run.floor)||2;const s=_sf('f'+fl);s.bpm=Math.max(68,(s.bpm||110)-30);s.crush=6;s.groove='half';s.style='floor';return s}return _sf(key)}}
{const _lf=loadFloor;loadFloor=function(n){const run=GS.run;if(run){if(run.mirror){run.mirror=0;v9ApplyStatic(0)}run.mirrorF=null;run.mirrorT=0;run._realF=null}_lf(n)}}
{const _rp=renderPanel;renderPanel=function(id){_rp(id);if(id!='curator')return;const L=$('pList');if(!L)return;
 for(const el of L.querySelectorAll('p')){if(el.textContent&&el.textContent.indexOf('MINI-BOSSES:')===0)el.textContent='MINI-BOSSES: '+Object.keys(SAVE.miniKills||{}).length+' / '+MINI_IDS_ALL.length+'  ·  VOID CRUMB NEEDS THE ORIGINAL 12  ·  KILLS: '+(SAVE.stats.mini||0)}
 const found=SAVE.unlocked&&SAVE.unlocked.includes('mirrorfeed');
 const box=document.createElement('p');box.textContent=found?('THE MIRROR FEED  ·  DISCOVERED'+(SAVE.relics.filter(k=>ITEMS[k]&&ITEMS[k].mirror).length?'  ·  SHARDS '+SAVE.relics.filter(k=>ITEMS[k]&&ITEMS[k].mirror).length:'')):'THE MIRROR FEED  ·  NOT YET FOUND';
 L.appendChild(box);
 for(const k of MINI_IDS_NEW){const kn=(SAVE.miniKills||{})[k]||0,M=MINIS[k];const p=document.createElement('div');p.className='row info';
  p.innerHTML='<span>'+(kn?M.name:(M.mirror?'??? (MIRROR MINI)':'??? (MINI)'))+'</span><small>'+(kn?M.sub+' · BEATEN '+kn+'X':(M.mirror?'HIDDEN IN THE FEED':'NOT YET DEFEATED'))+'</small><em>'+(kn?'★':'-')+'</em>';L.appendChild(p)}
}}
Object.assign(window.CR,{
 VERSION,MINIS,MINI_IDS,MINI_IDS_CORE,MINI_IDS_NEW,MINI_IDS_ALL,MINI_POOL,MIRROR_MINIS,MIRROR_ITEMS,MIRROR_NAME,MIRROR_TIMER,
 v9MirrorFloorN,v9PlaceMirror,v9BuildMirrorFloor,v9EnterMirror,v9ExitMirror,v9HitFeed,v9FlipRoom,
 enterMirror:()=>v9EnterMirror(),exitMirror:(w)=>v9ExitMirror(w||'leave'),
 breakFeed:()=>{const R=GS.run&&GS.run.room;if(R&&R.feed){R.feed.broken=1;R.feed.hp=0;return true}return false},
 findFeed:()=>{const run=GS.run;if(!run)return null;const F=run._realF||run.F;const i=(F.rooms||[]).findIndex(r=>r.feed&&!r.reflect);if(i<0)return null;const r=F.rooms[i];return {roomId:i,x:r.feed.x,y:r.feed.y,broken:!!r.feed.broken,exit:!!r.feed.exit,floor:run.floor,mirror:!!run.mirror}},
 gotoFeed:()=>{const f=CR.findFeed();if(!f)return false;const run=GS.run;if(run.mirror)v9ExitMirror('leave');run.room.cleared=true;enterRoom(f.roomId,null);GS.slide=null;const R=run.room;if(R&&R.feed){run.P.x=(R.feed.x+1)*TILE+8;run.P.y=(R.feed.y+1)*TILE+8+12}return true},
 spawnMini,ITEMS,SKINS
});

// ---- v0.10 NFT FEED SCREENS: Coty's NFT GIFs as framed, animated wall art (lazy sprite strips, seeded per run, credited) ----
const WA_MAX_ANIM=3,WA_MAX_LOAD=2,WA_CACHE=12,WA_NEAR=18;
const WA_IMG=new Map();let WA_LOADING=0;const WA_QUEUE=[];let WA_ANIM_N=0,WA_HUB_N=0;
const WA_STATS={loads:0,errs:0,evict:0,drawn:0,anim:0,static:0};
const WA_OWN=WA_PIECES.map((p,i)=>p.own?i:-1).filter(i=>i>=0),WA_OTHER=WA_PIECES.map((p,i)=>p.own?-1:i).filter(i=>i>=0);
function waPump(){while(WA_LOADING<WA_MAX_LOAD&&WA_QUEUE.length){const e=WA_QUEUE.shift();if(e.dead)continue;WA_LOADING++;
  e.img.onload=()=>{WA_LOADING--;e.ok=1;WA_STATS.loads++;waPump()};e.img.onerror=()=>{WA_LOADING--;e.err=1;WA_STATS.errs++;waPump()};
  e.img.decoding='async';e.img.src='assets/wallart/'+e.pc.f+'?v='+VERSION}}
function waEvict(){if(WA_IMG.size<=WA_CACHE)return;const live=new Set();const R=waCurRoom();if(R&&R.art)for(const a of R.art)if(a.wa!=null)live.add(WA_PIECES[a.wa].id);
 const ents=[...WA_IMG.values()].filter(e=>!live.has(e.pc.id)&&!(WA_LOADING&&!e.ok&&!e.err)).sort((a,b)=>a.last-b.last);
 while(WA_IMG.size>WA_CACHE&&ents.length){const e=ents.shift();e.dead=1;try{e.img.onload=e.img.onerror=null;e.img.src=''}catch(_){}WA_IMG.delete(e.pc.id);WA_STATS.evict++}}
function waImg(pc){let e=WA_IMG.get(pc.id);if(!e){e={pc,img:new Image(),ok:0,err:0,last:0};WA_IMG.set(pc.id,e);WA_QUEUE.push(e);waPump();waEvict()}e.last=performance.now();return e}
function waCurRoom(){if(GS.run&&GS.run.room&&(GS.mode=='play'||GS.mode=='pause'||GS.mode=='perk'||GS.mode=='over'))return GS.run.room;if(GS.hub&&GS.hub.room)return GS.hub.room;return null}
function waCurP(){if(GS.run&&GS.run.P&&GS.mode=='play')return GS.run.P;if(GS.hub&&GS.hub.P&&GS.mode=='hub')return GS.hub.P;return null}
// ---------- placement ----------
function waBounds(R){if(typeof v7Sized=='function'&&v7Sized(R)){const S=Rsz(R);return {pw:S.pw,ph:S.ph}}return {pw:RPW,ph:RPH}}
function waDoorRects(R){const out=[];const D=Object.assign({},R.doors||{},R.secretDoors||{});
 for(const d in D)out.push(doorRect(d)); // classic door rects are always kept clear too
 if(typeof doorTiles=='function'){const B=waBounds(R);try{for(const t of doorTiles(R)){const cx=(t.x+1)*TILE+8,cy=(t.y+1)*TILE+8;
   if(t.d=='n')out.push({x:cx-18,y:0,w:36,h:24});else if(t.d=='s')out.push({x:cx-18,y:B.ph-24,w:36,h:24});
   else if(t.d=='w')out.push({x:0,y:cy-18,w:24,h:36});else out.push({x:B.pw-24,y:cy-18,w:24,h:36})}}catch(_){}}
 return out}
function waFits(R,a,skip){const B=waBounds(R);if(a.x<1||a.y<0||a.x+a.w>B.pw-1||a.y+a.h>B.ph-2)return false;
 for(const d of waDoorRects(R))if(rectsHit(a,d,2))return false;
 if(typeof v7HitsSeam=='function'&&v7Sized(R)&&v7HitsSeam(R,a.x,a.y,a.w,a.h))return false;
 for(const o of R.art||[])if(o!==skip&&rectsHit(a,o,3))return false;
 if(R.feed){const fx=(R.feed.x+1)*TILE,fy=(R.feed.y+1)*TILE;if(rectsHit(a,{x:fx-4,y:fy-4,w:24,h:24},2))return false}
 return true}
function waEnlarge(R,a){const s=Math.max(18,Math.min(24,Math.max(a.w,a.h)));const cx=a.x+a.w/2,cy=a.y+a.h/2;
 const side=a.wall=='w'||a.wall=='e';const t={x:Math.round(cx-s/2),y:Math.round(side?cy-s/2:Math.max(1,a.y)),w:s,h:s};
 if(!side&&t.y+t.h>26)t.y=Math.max(1,26-t.h);
 if(waFits(R,t,a)){a.x=t.x;a.y=t.y;a.w=t.w;a.h=t.h}}
function waAddSlot(R,rng){const B=waBounds(R);for(let g=0;g<24;g++){const s=18+rng.int(5),x=8+rng.int(Math.max(1,B.pw-16-s)),y=2+rng.int(3);
  const a={id:(typeof NFT_PIECES!='undefined'&&NFT_PIECES[0]?NFT_PIECES[0].id:'x'),x,y,w:s,h:s,wall:'n',frame:'iron',tilt:0,torn:0,flip:0,tint:null,anim:0};
  if(waFits(R,a,null)){R.art=R.art||[];R.art.push(a);return a}}return null}
function waPick(rng,used){for(let g=0;g<30;g++){const pool=rng.chance(.3)&&WA_OWN.length?WA_OWN:WA_OTHER;const i=pool[rng.int(pool.length)];if(!used||!used.has(i)||g>25){used&&used.add(i);return i}}return 0}
function waAssign(R,seed,used,hub){if(!R)return R;R.art=R.art||[];if(R._wa||R.art.some(a=>a.wa!=null)){R._wa=1;return R}R._wa=1;
 if(R.kind=='mirrorExit'||R.reflect&&!R.art.length)return R;
 const rng=RNG(hash(String(seed)+':wa10'));const want=hub?2+rng.int(2):1+rng.int(3);
 if(hub){// town: the north wall is all buildings, so feed screens hang on the side walls (no doors there)
  const slots=rng.shuffle([[1,40,'w'],[1,70,'w'],[RPW-16,40,'e'],[RPW-16,70,'e']]).slice(0,want);const used=new Set();
  for(const[x,y,wall] of slots)R.art.push({id:'wa-hub',x,y,w:15,h:15,wall,frame:'iron',tilt:0,torn:0,flip:0,tint:null,anim:0,wa:waPick(rng,used),wseed:rng.int(997),hubwa:1});
  R._waPlain=null;return R}
 const nudge=a=>{if(waFits(R,a,a))return true;const o={x:a.x,y:a.y};for(const[dx,dy]of[[0,-4],[0,-8],[-6,0],[6,0],[0,-12],[-12,0],[12,0]]){a.x=o.x+dx;a.y=o.y+dy;if(waFits(R,a,a))return true}a.x=o.x;a.y=o.y;return false};
 const slots=rng.shuffle(R.art.filter(a=>a.wa==null).slice()).filter(nudge);
 while(slots.length<want){const s=waAddSlot(R,rng);if(!s)break;slots.push(s)}
 for(let k=0;k<Math.min(want,slots.length);k++){const a=slots[k];a.wa=waPick(rng,used);a.tilt=0;a.flip=0;a.torn=0;
  a.wseed=rng.int(997);if(!hub)waEnlarge(R,a)}
 R._waPlain=null;return R}
function waDecorate(F,seed,floor){if(!F||!F.rooms)return F;const used=new Set();for(const r of F.rooms){if(r.hidden)continue;waAssign(r,(r.seed||r.id)+':'+seed+':'+floor,used,0)}return F}
{const _gf=genFloor;genFloor=function(seed,floor,pool,used){const F=_gf(seed,floor,pool,used);try{waDecorate(F,seed,floor)}catch(e){console.warn('wallart',e)}return F}}
function waEnsure(R){if(!R||R._wa)return;const hub=GS.hub&&R===GS.hub.room;
 waAssign(R,hub?('hub:'+((SAVE.stats&&((SAVE.stats.kills|0)+(SAVE.stats.deaths|0)*7+(SAVE.stats.clears|0)*13))|0)+':'+WA_HUB_N):((R.seed||R.id||1)+':late'),null,hub)}
{const _eh=enterHub;enterHub=function(){WA_HUB_N++;const r=_eh.apply(this,arguments);try{waEnsure(GS.hub&&GS.hub.room)}catch(e){}return r}}
// ---------- drawing ----------
function waNoise(x,y,w,h,s){bx.fillStyle='#14121a';bx.fillRect(x,y,w,h);const t=(GS.t>>1)+s;
 for(let i=0;i<10;i++){const r=hash(t*31+i)%1000;bx.fillStyle=i%3==0?'#2a2733':i%3==1?'#3a3446':'#1e1b26';bx.fillRect(x+(r%w),y+((r>>3)%h),1+(r%3),.6)}
 bx.fillStyle='rgba(0,240,255,.35)';bx.fillRect(x,y+((GS.t+s)%h),w,.5)}
function waDrawPiece(a){const pc=WA_PIECES[a.wa];if(!pc)return;const e=waImg(pc),hi=fxHi(),s=a.wseed||0;
 const x=a.x,y=a.y,w=a.w,h=a.h,own=!!pc.own,rim=own?'#ffd400':'#c8862a';
 // glitch frame: ink bezel, rim, RGB split edges, burnt corner bolts
 bx.fillStyle='#0b0a0f';bx.fillRect(x-2.5,y-2.5,w+5,h+5);
 bx.fillStyle=rim;bx.fillRect(x-2,y-2,w+4,.75);bx.fillRect(x-2,y+h+1.25,w+4,.75);bx.fillRect(x-2,y-2,.75,h+4);bx.fillRect(x+w+1.25,y-2,.75,h+4);
 const jit=hi&&((GS.t+s*7)%150)<5?1:0;
 bx.fillStyle='#ff2bd6';bx.fillRect(x-2.75-jit*.6,y-1,.5,h*.6);bx.fillRect(x+w*.3,y-2.75,w*.5,.5);
 bx.fillStyle='#00f0ff';bx.fillRect(x+w+2.25+jit*.6,y+h*.35,.5,h*.6);bx.fillRect(x+w*.1,y+h+2.25,w*.45,.5);
 bx.fillStyle='#8a5a12';bx.fillRect(x-2,y-2,1.5,1.5);bx.fillRect(x+w+.5,y-2,1.5,1.5);bx.fillRect(x-2,y+h+.5,1.5,1.5);bx.fillRect(x+w+.5,y+h+.5,1.5,1.5);
 // screen
 bx.save();bx.beginPath();bx.rect(x,y,w,h);bx.clip();
 if(e.ok&&e.img.naturalWidth){const n=Math.max(1,pc.n|0);let f=0;
  if(hi&&n>1&&WA_ANIM_N<WA_MAX_ANIM){f=((performance.now()/Math.max(60,pc.ms))+s)%n|0;WA_ANIM_N++;WA_STATS.anim++}else WA_STATS.static++;
  const sm=bx.imageSmoothingEnabled;bx.imageSmoothingEnabled=true;
  bx.drawImage(e.img,f*WA_CELL,0,WA_CELL,WA_CELL,x,y,w,h);
  if(jit){const by=y+((s*13+GS.t)%Math.max(1,h-3));bx.drawImage(e.img,f*WA_CELL,(by-y)/h*WA_CELL,WA_CELL,3/h*WA_CELL,x+1.5,by,w,3)}
  bx.imageSmoothingEnabled=sm}
 else waNoise(x,y,w,h,s);
 if(hi){bx.fillStyle='rgba(11,10,15,.18)';for(let yy=y+((GS.t>>2)&1)*.5;yy<y+h;yy+=1.5)bx.fillRect(x,yy,w,.4)}
 bx.restore();
 // LIVE dot
 if(!hi||((GS.t+s)>>4)%2){bx.fillStyle='#ff2045';bx.fillRect(x+w-2.5,y+1,1.5,1.5)}
 WA_STATS.drawn++}
{const _dwa=drawWallArt;drawWallArt=function(R){if(!R)return _dwa(R);try{waEnsure(R)}catch(e){}
 const all=R.art||[];if(!all.some(a=>a.wa!=null))return _dwa(R);
 if(!R._waPlain||R._waPlainSrc!==all||R._waPlainN!==all.length){R._waPlain=all.filter(a=>a.wa==null);R._waPlainSrc=all;R._waPlainN=all.length}
 R.art=R._waPlain;try{_dwa(R)}finally{R.art=all}
 for(const a of all)if(a.wa!=null&&!a.hubwa)waDrawPiece(a);
 bx.globalAlpha=1;bx.globalCompositeOperation='source-over'}}
// town: the live drawHub (70-render) never calls drawWallArt, so draw the hub's feed screens on top of it
{const _dh=drawHub;drawHub=function(){_dh();const H=GS.hub;if(!H||!H.room)return;try{waEnsure(H.room)}catch(e){}
 bx.save();bx.translate(ROOMX,ROOMY);for(const a of H.room.art||[])if(a.hubwa&&a.wa!=null)waDrawPiece(a);bx.restore();bx.globalAlpha=1;bx.globalCompositeOperation='source-over'}}
// ---------- caption when the player walks near ----------
let WA_NEAR_A=null;
function waRectDist(P,a){const dx=Math.max(a.x-P.x,0,P.x-(a.x+a.w)),dy=Math.max(a.y-P.y,0,P.y-(a.y+a.h));return Math.hypot(dx,dy)}
function waNearest(){const P=waCurP(),R=waCurRoom();if(!P||!R||!R.art)return null;let best=null,bd=1e9;
 for(const a of R.art){if(a.wa==null)continue;const d=waRectDist(P,a);if(d<bd){bd=d;best=a}}return bd<=WA_NEAR?best:null}
function waCredit(pc){return pc.own?'ART BY COTY LAKE':'USED WITH THE ARTIST\u2019S PERMISSION'}
function waCaptionTick(){const el=$('waCap');if(!el)return;const a=(GS.slide||GS.paused)?null:waNearest();
 if(a===WA_NEAR_A)return;WA_NEAR_A=a;if(!a){el.classList.remove('show');return}
 const pc=WA_PIECES[a.wa];el.querySelector('b').textContent=pc.name;el.querySelector('span').textContent=pc.col+' \u00b7 '+waCredit(pc);el.classList.toggle('own',!!pc.own);el.classList.add('show')}
{const _fr=frame;frame=function(t){WA_ANIM_N=0;_fr(t);try{waCaptionTick()}catch(e){}}}
// ---------- credits list ----------
function waBuildCredits(){const L=$('waList');if(!L||L.dataset.built)return;L.dataset.built='1';
 const own=WA_PIECES.filter(p=>p.own),oth=WA_PIECES.filter(p=>!p.own);
 const head=document.createElement('p');head.className='waSum';head.textContent=WA_PIECES.length+' PIECES ON THE WALLS \u00b7 '+own.length+' BY COTY LAKE \u00b7 '+oth.length+' FROM '+new Set(oth.map(p=>p.col)).size+' COLLECTIONS, USED WITH EACH ARTIST\u2019S PERMISSION';L.appendChild(head);
 const sec=(title,list)=>{const h=document.createElement('h3');h.textContent=title;L.appendChild(h);
  const groups=new Map();for(const p of list){if(!groups.has(p.col))groups.set(p.col,[]);groups.get(p.col).push(p)}
  for(const[col,ps] of groups){const d=document.createElement('div');d.className='waRow';d.dataset.n=ps.length;
   const c=document.createElement('b');c.textContent=col+(ps[0].own?'  \u2014 COTY LAKE':'');d.appendChild(c);
   const s=document.createElement('span');s.textContent=ps.map(p=>p.name).join(' \u00b7 ');d.appendChild(s);
   for(const p of ps){const i=document.createElement('i');i.className='waItem';i.dataset.id=p.id;i.hidden=true;i.textContent=p.name+' | '+p.col+' | '+p.by;d.appendChild(i)}
   L.appendChild(d)}};
 sec('COTY LAKE \u00b7 OWN ART',own);sec('GUEST ARTISTS \u00b7 BY COLLECTION',oth)}
function showWallArt(){waBuildCredits();const el=$('waCredits');if(!el)return;el.classList.add('show');GS.waOpen=1;const L=$('waList');if(L)L.scrollTop=0}
function hideWallArt(){const el=$('waCredits');if(el)el.classList.remove('show');GS.waOpen=0}
(function waBindUI(){const add=(parent,id,label,before)=>{const p=$(parent);if(!p||$(id))return;const b=document.createElement('button');b.className='btn alt';b.id=id;b.textContent=label;
  b.onclick=e=>{e.stopPropagation();showWallArt()};if(before&&$(before)&&$(before).parentNode)$(before).parentNode.insertBefore(b,$(before));else p.appendChild(b)};
 const tb=$('bSetT');if(tb&&!$('bCredT')){const b=document.createElement('button');b.className='btn alt';b.id='bCredT';b.textContent='CREDITS';b.onclick=e=>{e.stopPropagation();showWallArt()};tb.parentNode.insertBefore(b,tb)}
 add('pause','bWallPause','WALL ART','bQuit');add('settings','bWallSet','WALL ART','bSetClose');
 const c=$('bWaClose');if(c)c.onclick=e=>{e.stopPropagation();hideWallArt()};
 addEventListener('keydown',e=>{if(GS.waOpen&&(e.key=='Escape'||e.key=='Enter')){e.stopImmediatePropagation();e.preventDefault();hideWallArt()}},{capture:true});
 if(typeof armTouchClicks=='function')armTouchClicks()})();
Object.assign(window.CR,{WA_PIECES,WA_EXCLUDED_N,WA_STATS,WA_MAX_ANIM,waAssign,waDecorate,waEnsure,waNearest,waDoorRects,waFits,waImg,
 waCache:()=>[...WA_IMG.values()].map(e=>({id:e.pc.id,ok:e.ok,err:e.err})),waLoading:()=>WA_LOADING,waQueue:()=>WA_QUEUE.length,
 showWallArt,hideWallArt,waAnimLast:()=>WA_ANIM_N,enterHub,genFloor});
