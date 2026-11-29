import random
P=[]  # (id, width, height, inner)
uid=[0]
def nid(p='g'):
    uid[0]+=1; return f'{p}{uid[0]}'

def neon(color, markup, sw=5):
    """3-layer neon tube: bloom, colored tube, white-hot core. markup uses currentColor."""
    g=nid('n')
    return f'''<g id="{g}" style="color:{color}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">{markup}</g>'''.replace(f'id="{g}"',f'id="{g}"'), g

def neon_layers(parts, backer=None, mounts=()):
    defs=[];uses=[]
    for color,markup,sw in parts:
        el,g=neon(color,markup,sw); defs.append(el)
    ids=[d.split('"')[1] for d in defs]
    out='<defs>'+''.join(defs)+'</defs>'
    if backer: out+=backer
    for x,y in mounts:
        out+=f'<circle cx="{x}" cy="{y}" r="2.6" fill="#2a2a30" stroke="#555" stroke-width=".8"/>'
    out+=''.join(f'<use href="#{i}" filter="url(#bloom)"/>' for i in ids)
    out+=''.join(f'<use href="#{i}"/>' for i in ids)
    out+=''.join(f'<use href="#{i}" filter="url(#core)"/>' for i in ids)
    return out

def drip(x,y,l,w,c):
    return (f'<path d="M{x-w/2:.1f} {y} L{x-w/2:.1f} {y+l:.1f} A{w/2:.1f} {w/2:.1f} 0 0 0 {x+w/2:.1f} {y+l:.1f} L{x+w/2:.1f} {y} Z" fill="{c}"/>'
            f'<circle cx="{x}" cy="{y+l+w*0.15:.1f}" r="{w*0.68:.1f}" fill="{c}"/>'
            f'<path d="M{x-w*0.18:.1f} {y+3} v{max(2,l-4):.1f}" stroke="#fff" stroke-opacity=".55" stroke-width="{max(.8,w*.22):.1f}" stroke-linecap="round"/>')

def splat(seed,cx,cy,rx,ry,c,n=26,rmax=2.6):
    r=random.Random(seed);o=''
    for _ in range(n):
        a=r.random()*6.283;d=r.random()**0.6
        import math
        x=cx+math.cos(a)*rx*d;y=cy+math.sin(a)*ry*d
        o+=f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{0.5+r.random()*rmax:.2f}" fill="{c}" opacity="{0.5+r.random()*0.5:.2f}"/>'
    return o

def star(x,y,s,c='#fff'):
    return f'<path d="M{x} {y-s} Q{x+s*.18} {y-s*.18} {x+s} {y} Q{x+s*.18} {y+s*.18} {x} {y+s} Q{x-s*.18} {y+s*.18} {x-s} {y} Q{x-s*.18} {y-s*.18} {x} {y-s}Z" fill="{c}"/>'

def spray_text(txt,x,y,font,size,fill,outline='#000',ow=6,shadow=None,sh=(6,6),rot=0,extrude=0,hl=True,anchor='middle',ls=0):
    cid=nid('c')
    base=f'x="{x}" y="{y}" text-anchor="{anchor}" font-family="{font}" font-size="{size}" letter-spacing="{ls}"'
    o=f'<g transform="rotate({rot} {x} {y})">'
    o+=f'<clipPath id="{cid}"><text {base}>{txt}</text></clipPath>'
    if shadow:
        steps=max(1,extrude) if extrude else 1
        for k in range(steps,0,-1):
            dx=sh[0]*k/steps;dy=sh[1]*k/steps
            st=outline if k==steps else shadow
            o+=f'<text {base} transform="translate({dx:.2f} {dy:.2f})" fill="{shadow}" stroke="{st}" stroke-width="{ow}" stroke-linejoin="round" paint-order="stroke"{' filter="url(#sprayfx)"' if k==steps else ''}>{txt}</text>'
    o+=f'<text {base} fill="{fill}" stroke="{outline}" stroke-width="{ow}" stroke-linejoin="round" paint-order="stroke" filter="url(#sprayfx)">{txt}</text>'
    if hl:
        # glossy top highlight + inner white edge highlight clipped to letters
        o+=f'<g clip-path="url(#{cid})"><rect x="{x-1000}" y="{y-size*1.1}" width="2000" height="{size*0.42:.1f}" fill="#fff" opacity=".28"/>'
        o+=f'<text {base} transform="translate(-1.6 -1.6)" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.6">{txt}</text>'
        o+=f'<rect x="{x-1000}" y="{y-size*0.8}" width="2000" height="{size*1.2:.1f}" filter="url(#grain)" opacity=".3"/></g>'
    o+='</g>'
    return o

DEFS='''<defs>
<filter id="bloom" filterUnits="userSpaceOnUse" x="-150" y="-150" width="700" height="500" color-interpolation-filters="sRGB">
 <feGaussianBlur in="SourceGraphic" stdDeviation="16" result="b3"/>
 <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="b2"/>
 <feGaussianBlur in="SourceGraphic" stdDeviation="2.4" result="b1"/>
 <feComponentTransfer in="b3" result="b3o"><feFuncA type="linear" slope="1.15"/></feComponentTransfer>
 <feComponentTransfer in="b2" result="b2o"><feFuncA type="linear" slope="1.6"/></feComponentTransfer>
 <feMerge><feMergeNode in="b3o"/><feMergeNode in="b2o"/><feMergeNode in="b1"/></feMerge>
</filter>
<filter id="core" filterUnits="userSpaceOnUse" x="-50" y="-50" width="500" height="400" color-interpolation-filters="sRGB">
 <feMorphology in="SourceGraphic" operator="erode" radius="1.25" result="e"/>
 <feColorMatrix in="e" type="matrix" values=".3 0 0 0 .7  0 .3 0 0 .7  0 0 .3 0 .7  0 0 0 1 0" result="w"/>
 <feGaussianBlur in="w" stdDeviation=".45"/>
</filter>
<filter id="sprayfx" filterUnits="userSpaceOnUse" x="-60" y="-60" width="520" height="320" color-interpolation-filters="sRGB">
 <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="11" result="n1"/>
 <feDisplacementMap in="SourceGraphic" in2="n1" scale="1.2" xChannelSelector="R" yChannelSelector="G" result="edge"/>
 <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" result="halo"/>
 <feTurbulence type="fractalNoise" baseFrequency="2.6" numOctaves="1" seed="5" result="n2"/>
 <feColorMatrix in="n2" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 9 -5.2" result="dots"/>
 <feComposite in="halo" in2="dots" operator="in" result="speck"/>
 <feComponentTransfer in="halo" result="haloS"><feFuncA type="linear" slope=".22"/></feComponentTransfer>
 <feMerge><feMergeNode in="haloS"/><feMergeNode in="speck"/><feMergeNode in="edge"/></feMerge>
</filter>
<filter id="grain" x="0" y="0" width="100%" height="100%">
 <feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="21"/>
 <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 .9"/>
</filter>
<filter id="rough" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" seed="3" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="1.6"/></filter>
<linearGradient id="gy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6A0"/><stop offset=".45" stop-color="#FFD400"/><stop offset="1" stop-color="#FF8C00"/></linearGradient>
<linearGradient id="gp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF9BE6"/><stop offset=".5" stop-color="#FF2BD6"/><stop offset="1" stop-color="#B0129A"/></linearGradient>
<linearGradient id="gc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D8FEFF"/><stop offset=".5" stop-color="#00E5FF"/><stop offset="1" stop-color="#0090D0"/></linearGradient>
<linearGradient id="gt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE9A8"/><stop offset="1" stop-color="#E9A33A"/></linearGradient>
<linearGradient id="tvbars" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ccc"/><stop offset=".14" stop-color="#ccc"/><stop offset=".14" stop-color="#d8cf00"/><stop offset=".28" stop-color="#d8cf00"/><stop offset=".28" stop-color="#00c8d0"/><stop offset=".43" stop-color="#00c8d0"/><stop offset=".43" stop-color="#00c000"/><stop offset=".57" stop-color="#00c000"/><stop offset=".57" stop-color="#d000c8"/><stop offset=".71" stop-color="#d000c8"/><stop offset=".71" stop-color="#d00010"/><stop offset=".86" stop-color="#d00010"/><stop offset=".86" stop-color="#1020d0"/><stop offset="1" stop-color="#1020d0"/></linearGradient>
</defs>'''

Y='#FFD84A';C='#3FF2FF';M='#FF3FE0';PK='#FF4F8E';W='#E8FDFF'
def plate(x,y,w,h,rx,stroke):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="rgba(6,4,10,.72)" stroke="{stroke}" stroke-opacity=".25" stroke-width="1"/>'

def add(i,w,h,inner): P.append((i,w,h,inner))

# ---------- NEON ----------
add('neon-toaster',200,190,neon_layers([
 (PK,'<g fill="none" stroke="currentColor"><path d="M58 70 V22 q0-12 12-12 h26 q12 0 12 12 V70"/><path d="M100 70 V30 q0-12 12-12 h22 q12 0 12 12 V70" transform="rotate(8 123 44)"/></g><g fill="currentColor"><circle cx="74" cy="34" r="3.2"/><circle cx="90" cy="40" r="3.2"/><circle cx="118" cy="38" r="3"/></g>',4.5),
 (Y,'<g fill="none" stroke="currentColor"><rect x="26" y="68" width="148" height="92" rx="26"/><path d="M56 68 v8 M104 68 v8"/><path d="M174 100 h12 v26 h-12"/><path d="M48 160 l-6 16 M152 160 l6 16"/><path d="M40 146 h18" stroke-width="3"/></g>',5),
 (C,'<g fill="none" stroke="currentColor"><path d="M70 108 q8-8 16 0 M114 108 q8-8 16 0"/><path d="M84 128 q16 14 32 0"/><path d="M30 34 l-14 -8 M24 52 h-16 M170 30 l14-8 M178 48 h16"/></g>',3.8)],
 mounts=[(36,78),(164,78),(36,150),(164,150)]))
add('neon-nowtoasting',210,124,neon_layers([
 (M,'<rect x="7" y="7" width="196" height="110" rx="18" fill="none" stroke="currentColor"/><rect x="15" y="15" width="180" height="94" rx="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-opacity=".7"/>',4.5),
 (C,'<text x="105" y="62" text-anchor="middle" font-family="Monoton" font-size="44" fill="currentColor" stroke="none">NOW</text>',1),
 (Y,'<text x="105" y="99" text-anchor="middle" font-family="\'Press Start 2P\'" font-size="17" fill="currentColor" stroke="none">TOASTING</text>',1)],
 backer=plate(2,2,206,120,20,M),mounts=[(10,10),(200,10),(10,114),(200,114)]))
add('neon-player1',250,96,neon_layers([
 (C,'<path d="M14 22 L46 48 L14 74 Z" fill="none" stroke="currentColor"/>',4.5),
 (M,'<text x="62" y="44" font-family="\'Press Start 2P\'" font-size="19" fill="currentColor" stroke="none">PLAYER</text><text x="62" y="80" font-family="\'Press Start 2P\'" font-size="22" fill="currentColor" stroke="none">ONE</text>',1),
 (Y,'<rect x="186" y="58" width="16" height="22" fill="currentColor" stroke="none"/>',1)]))
add('neon-staytuned',200,178,
 '<rect x="22" y="46" width="156" height="94" rx="13" fill="url(#tvbars)" opacity=".5"/><rect x="22" y="46" width="156" height="94" rx="13" fill="url(#grain)" opacity=".5"/>'+
 ''.join(f'<rect x="22" y="{46+k*4}" width="156" height="1.2" fill="#000" opacity=".35"/>' for k in range(24))+
 '<rect x="34" y="78" width="132" height="32" rx="4" fill="rgba(0,0,0,.85)"/>'+
 neon_layers([
 (C,'<g fill="none" stroke="currentColor"><rect x="18" y="42" width="164" height="102" rx="16"/><path d="M72 8 L100 40 L128 8"/><path d="M50 144 l-10 22 M150 144 l10 22"/></g><circle cx="100" cy="40" r="3.5" fill="currentColor"/>',5),
 (Y,'<text x="100" y="101" text-anchor="middle" font-family="\'Press Start 2P\'" font-size="13" fill="currentColor" stroke="none">STAY TUNED</text>',1)]))
add('neon-cybertruck',290,128,neon_layers([
 (W,'<g fill="none" stroke="currentColor"><path d="M10 82 L14 64 L126 20 L276 58 L280 82 L262 84 Q258 60 232 60 Q206 60 202 84 L92 84 Q88 60 62 60 Q36 60 32 84 Z"/><path d="M110 34 L132 30 L190 46 L104 50 Z"/><circle cx="62" cy="88" r="20"/><circle cx="232" cy="88" r="20"/><circle cx="62" cy="88" r="8" stroke-width="2.4"/><circle cx="232" cy="88" r="8" stroke-width="2.4"/></g>',4.2),
 (PK,'<path d="M18 70 H100 M196 66 H270" stroke="currentColor"/>',3.6),
 (Y,'<text x="148" y="124" text-anchor="middle" font-family="\'Press Start 2P\'" font-size="11" fill="currentColor" stroke="none">#KEEPTHECYBERTRUCK</text>',1)]))
add('neon-skull',150,170,neon_layers([
 (Y,'<g fill="none" stroke="currentColor"><path d="M75 10 C30 10 12 42 14 74 C16 96 28 104 36 110 L36 136 L114 136 L114 110 C122 104 134 96 136 74 C138 42 120 10 75 10 Z"/><path d="M56 136 v22 M75 136 v22 M94 136 v22 M36 158 h78"/><path d="M70 102 L75 92 L80 102 Z"/><path d="M28 50 q8-22 30-28" stroke-width="2.4"/></g>',5),
 (PK,'<path d="M38 58 L62 82 M62 58 L38 82 M88 58 L112 82 M112 58 L88 82" stroke="currentColor"/>',5.5)]))
for side,path,dots,tx,tc in [('r','M8 40 H160 V14 L222 56 L160 98 V72 H8 Z',[30,60,90,120],88,M),('l','M222 40 H70 V14 L8 56 L70 98 V72 H222 Z',[110,140,170,200],142,C)]:
    add(f'neon-arrow-{side}',230,110,neon_layers([
     (Y,f'<path d="{path}" fill="none" stroke="currentColor"/>'+''.join(f'<circle cx="{d}" cy="25" r="3.6" fill="currentColor" stroke="none"/>' for d in dots),5),
     (tc,f'<text x="{tx}" y="65" text-anchor="middle" font-family="Monoton" font-size="22" fill="currentColor" stroke="none">TOASTY</text>',1)]))
add('neon-controller',220,134,neon_layers([
 (M,'<path d="M60 22 H160 C192 22 206 50 212 86 C218 120 196 128 182 116 L156 92 H64 L38 116 C24 128 2 120 8 86 C14 50 28 22 60 22 Z" fill="none" stroke="currentColor"/><path d="M84 22 v-10 M136 22 v-10" stroke="currentColor" stroke-width="3"/>',5),
 (C,'<path d="M56 46 v32 M40 62 h32" stroke="currentColor"/>',5),
 (Y,'<g fill="currentColor" stroke="none"><circle cx="156" cy="48" r="7"/><circle cx="172" cy="64" r="7"/><circle cx="140" cy="64" r="7"/><circle cx="156" cy="80" r="7"/></g>',1),
 (PK,'<path d="M96 56 h10 M116 56 h10" stroke="currentColor"/>',4)]))
add('neon-twitter',300,104,neon_layers([
 (C,'<text x="150" y="54" text-anchor="middle" font-family="Yellowtail" font-size="42" fill="currentColor" stroke="none">@TherapyToaster</text>',1),
 (Y,'<text x="150" y="90" text-anchor="middle" font-family="\'Press Start 2P\'" font-size="13" fill="currentColor" stroke="none">ON TWITTER</text>',1),
 (PK,'<path d="M34 66 H92 M208 66 H266" stroke="currentColor"/>',3.4)]))
def vert(id,h,letters,frame,txt,step,y0,size):
    add(id,56,h,neon_layers([
     (frame,f'<rect x="5" y="5" width="46" height="{h-10}" rx="10" fill="none" stroke="currentColor"/>',4),
     (txt,'<g font-family="\'Press Start 2P\'" font-size="%d" fill="currentColor" stroke="none" text-anchor="middle">'%size+''.join(f'<text x="29" y="{y0+k*step}">{c}</text>' for k,c in enumerate(letters))+'</g>',1)],
     backer=plate(1,1,54,h-2,12,frame),mounts=[(28,12),(28,h-12)]))
vert('neon-vtoasty',250,'TOASTY',M,Y,38,52,26)
vert('neon-vfresh',206,'FRESH',C,PK,36,48,24)

# ---------- SPRAY ----------
g=splat(1,180,80,170,70,'#FF2BD6',40,2.2)+splat(2,180,90,160,60,'#FFD400',30,1.8)
import math
def by(x,cx=180,cy=112,a=-6): return cy+(x-cx)*math.tan(math.radians(a))
g+='<g filter="url(#rough)">'+drip(72,by(72)-6,30,6,'#FFD400')+drip(150,by(150)-6,40,6,'#FFC400')+drip(236,by(236)-6,22,5,'#FFD400')+drip(292,by(292)-6,32,6,'#FFB800')+drip(118,by(118)+2,18,4,'#FF2BD6')+drip(268,by(268)+2,24,4.5,'#FF2BD6')+'</g>'
g+=spray_text('TOASTY',180,112,'Bungee',78,'url(#gy)',ow=7,shadow='#FF2BD6',sh=(8,8),extrude=6,rot=-6)
g+=star(304,36,12)+star(44,48,8)+'<circle cx="70" cy="62" r="4" fill="#fff"/>'
add('graf-toasty',360,170,g)
g=splat(3,90,90,80,70,'#fff',24,1.6)
g+='<g filter="url(#sprayfx)"><path d="M40 58 L52 18 L74 44 L90 10 L106 44 L128 18 L140 58 Z" fill="url(#gy)" stroke="#000" stroke-width="4" stroke-linejoin="round"/><path d="M46 52 h88" stroke="#B87800" stroke-width="3"/></g>'
g+='<g fill="#FF2BD6" stroke="#000" stroke-width="2"><circle cx="52" cy="16" r="5.5"/><circle cx="90" cy="8" r="5.5"/><circle cx="128" cy="16" r="5.5"/></g><g fill="#fff" opacity=".85"><circle cx="50.5" cy="14.5" r="1.6"/><circle cx="88.5" cy="6.5" r="1.6"/><circle cx="126.5" cy="14.5" r="1.6"/></g>'
g+=spray_text('TT',92,128,"'Sedgwick Ave'",88,'#fff',ow=6,shadow='#00C8FF',sh=(4,4),extrude=3,rot=-8)
g+='<g filter="url(#rough)">'+drip(62,128,20,5,'#fff')+drip(118,118,30,5,'#fff')+drip(92,126,10,4,'#fff')+'</g>'
add('graf-crowntt',180,170,g)
g=splat(4,155,70,150,55,'#00E5FF',30,1.8)
g+=spray_text('STAY',155,58,"'Permanent Marker'",40,'url(#gc)',ow=5,shadow='#003a55',sh=(3,3),extrude=2,rot=-5)
g+=spray_text('TOASTY',155,104,"'Permanent Marker'",50,'url(#gp)',ow=5,shadow='#3a0030',sh=(4,4),extrude=3,rot=-5)
g+='<path d="M60 118 Q155 132 258 106" fill="none" stroke="#FFD400" stroke-width="5" stroke-linecap="round" filter="url(#sprayfx)"/>'
g+='<g filter="url(#rough)">'+drip(88,108,16,5,'#FF2BD6')+drip(206,100,24,5,'#FF2BD6')+drip(150,120,12,4,'#FFD400')+'</g>'+star(272,30,9)
add('graf-staytoasty',310,130,g)
g=splat(5,85,90,80,85,'#FFB000',30,2)
g+='<g filter="url(#sprayfx)"><path d="M30 70 C10 70 8 28 40 22 C56 6 114 6 130 22 C162 28 160 70 140 70 V150 Q140 158 132 158 H38 Q30 158 30 150 Z" fill="#E99A1C" stroke="#000" stroke-width="5"/><path d="M44 74 C30 70 30 40 52 36 C64 24 106 24 118 36 C140 40 140 70 126 74 V142 H44 Z" fill="url(#gt)"/></g>'
g+='<path d="M44 74 C30 70 30 40 52 36 C64 24 106 24 118 36 C140 40 140 70 126 74 V142 H44 Z" filter="url(#grain)" opacity=".5"/>'
g+=''.join(f'<ellipse cx="{x}" cy="{y}" rx="2.4" ry="1.4" fill="#B5701A" opacity=".7"/>' for x,y in [(60,50),(98,44),(112,62),(70,132),(116,126),(54,110)])
g+='<g stroke="#000" stroke-width="7" stroke-linecap="round"><path d="M56 80 l18 18 M74 80 l-18 18 M96 80 l18 18 M114 80 l-18 18"/></g><path d="M64 122 q21 -14 42 0" fill="none" stroke="#000" stroke-width="6" stroke-linecap="round"/>'
g+='<path d="M48 44 q14-12 34-12" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="3.5" stroke-linecap="round"/><circle cx="96" cy="32" r="2.4" fill="#fff" opacity=".8"/>'
g+='<g filter="url(#rough)">'+drip(52,154,14,5,'#E99A1C')+drip(118,154,22,5,'#E99A1C')+drip(86,156,8,4,'#E99A1C')+'</g>'
add('graf-toastface',170,180,g)
g=splat(6,115,60,105,45,'#00E5FF',30,1.8)
g+=spray_text('1UP',115,80,"'Rubik Spray Paint'",62,'url(#gc)',outline='#00313f',ow=3,rot=4,hl=True)
g+='<path d="M24 98 L60 90 M170 92 L208 100" stroke="#FFD400" stroke-width="6" stroke-linecap="round" filter="url(#sprayfx)"/>'+star(196,30,12)+star(30,30,6)
add('graf-lvlup',230,120,g)
g=splat(7,125,65,115,45,'#FF3D7F',30,1.8)
g+=spray_text('Mr.Toasty',125,84,"'Sedgwick Ave'",64,'#FF3D7F',outline='#FFD400',ow=4,shadow='#000',sh=(4,5),extrude=3,rot=-7)
g+='<path d="M36 104 Q120 92 214 70 l-10 -8 M214 70 l-4 12" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" filter="url(#sprayfx)"/>'
add('graf-mrt',250,130,g)

html=['<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}body{display:flex;flex-wrap:wrap;align-items:flex-start;gap:40px;padding:20px;width:2000px}.p{padding:30px;display:inline-block}svg{display:block;overflow:visible}</style></head><body>',
 f'<svg width="0" height="0" style="position:absolute">{DEFS}</svg>']
for i,w,h,inner in P:
    html.append(f'<div class="p" id="{i}"><svg width="{w}" height="{h}" viewBox="0 0 {w} {h}">{inner}</svg></div>')
html.append('</body></html>')
open('board.html','w').write('\n'.join(html))
print(len(P))
