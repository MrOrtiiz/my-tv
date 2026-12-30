import bpy,json,math,random,sys
from mathutils import Vector
DAG=sys.argv[1]=='dag'; MODE='dag' if DAG else 'kvall'; Q=float(sys.argv[2]) if len(sys.argv)>2 else 1
random.seed(4)
import os; SIDA=int(os.environ.get('SIDA','0'))   # lägenheten sedd från fyra håll: kameran och solen vrids 90 grader i taget, så möbelbilderna (inred.py) duger som de är
TOM='tom' in sys.argv   # tomma rum: bara The Frame; möblerna ritas för sig av inred.py
D=json.load(open('/home/user/pad3/scen.json'))
def fast(m): return m['rum'] in('bad','wc','badrum') or (m['rum']=='kok' and m['kat'] not in('chair','table'))
def stolpe(l): x,y=min(q[0] for q in l['p']),min(q[1] for q in l['p']); return (7.3<x<7.4 and 5.3<y<5.4) or (7.9<x<8.0 and 8.7<y<8.75)   # köket (Yuris foton) och utanför ytterdörren: skanningsfel
D['vaggar']=[l for l in D['vaggar'] if not stolpe(l)]
VITT='vitt' in sys.argv   # alla golv i samma grå: ljuset på golvet, som andra golv målas med (hem3d.js)
DELBILD=[float(v) for v in os.environ['DELBILD'].split(',')] if os.environ.get('DELBILD') else None   # x0,y0,x1,y1 (0-1, uppifrån): bara den biten görs om och klistras in i den gamla bilden
if TOM: D['mobler']=[]   # kök och badrum är egna möbler sedan 2026-12-30 (inred.py, FASTA)
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; C=S.collection
SMART=MODE=='smart'; KV=MODE=='kvall'; MODE='natt' if KV else MODE
NIGHT=MODE in('natt','plan','rum'); PLAN=MODE=='plan'; RUM=MODE=='rum'
def srgb(h): 
    h=h.lstrip('#'); v=[int(h[i:i+2],16)/255 for i in(0,2,4)]
    return tuple((c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4) for c in v)+(1,)
_m={}
def mat(n,col,rough=.6,metal=0,emit=0,trans=0,bump=None):
    if n in _m: return _m[n]
    if PLAN and not emit: col={'vagg':'#2C3743','topp':'#20293A'}.get(n,'#3A4653'); trans=0; bump=None; metal=0; rough=.75
    m=bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; b=nt.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=srgb(col); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=srgb(col); b.inputs['Emission Strength'].default_value=emit
    if trans: b.inputs['Alpha'].default_value=1-trans; b.inputs['Roughness'].default_value=.05
    if bump:
        t=nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=bump; bb=nt.nodes.new('ShaderNodeBump'); bb.inputs['Strength'].default_value=.35; bb.inputs['Distance'].default_value=.01
        nt.links.new(t.outputs[0],bb.inputs['Height']); nt.links.new(bb.outputs[0],b.inputs['Normal'])
    _m[n]=m; return m
def wood(n,c1,c2,plank=True,scale=1,rot=0):
    if n in _m: return _m[n]
    if PLAN: return mat(n,'#3A4653')
    m=bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; N=nt.nodes; L=nt.links; b=N.get('Principled BSDF'); b.inputs['Roughness'].default_value=.42
    g=N.new('ShaderNodeNewGeometry'); mp=N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,0,rot); L.new(g.outputs['Position'],mp.inputs['Vector'])
    st=N.new('ShaderNodeMapping'); st.inputs['Scale'].default_value=(1.2*scale,16*scale,16*scale); L.new(mp.outputs[0],st.inputs['Vector'])
    no=N.new('ShaderNodeTexNoise'); no.inputs['Detail'].default_value=6; no.inputs['Distortion'].default_value=.6; L.new(st.outputs[0],no.inputs['Vector'])
    r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=srgb(c1); r.color_ramp.elements[1].color=srgb(c2); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[1].position=.72; L.new(no.outputs[0],r.inputs[0])
    out=r.outputs[0]
    if plank:
        br=N.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value=1; br.inputs['Brick Width'].default_value=1.7; br.inputs['Row Height'].default_value=.17; br.inputs['Mortar Size'].default_value=.004
        br.inputs['Color1'].default_value=(1,1,1,1); br.inputs['Color2'].default_value=(.74,.72,.7,1); br.inputs['Mortar'].default_value=(.35,.3,.26,1); L.new(mp.outputs[0],br.inputs['Vector'])
        mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=.8
        L.new(out,mx.inputs[6]); L.new(br.outputs['Color'],mx.inputs[7]); out=mx.outputs[2]
    L.new(out,b.inputs['Base Color']); _m[n]=m; return m
def tile(n,c1,c2,s=.3):
    if n in _m: return _m[n]
    if PLAN: return mat(n,'#3A4653')
    m=mat(n,c1,.25); nt=m.node_tree; g=nt.nodes.new('ShaderNodeNewGeometry'); br=nt.nodes.new('ShaderNodeTexBrick'); br.offset=0
    br.inputs['Scale'].default_value=1; br.inputs['Brick Width'].default_value=s; br.inputs['Row Height'].default_value=s; br.inputs['Mortar Size'].default_value=.006
    br.inputs['Color1'].default_value=srgb(c1); br.inputs['Color2'].default_value=srgb(c2); br.inputs['Mortar'].default_value=srgb('#8E9398')
    nt.links.new(g.outputs['Position'],br.inputs['Vector']); nt.links.new(br.outputs['Color'],nt.nodes['Principled BSDF'].inputs['Base Color']); return m
def prism(p,z0,z1,m,bev=0,seg=3,topm=None):
    a=sum(p[i][0]*p[(i+1)%len(p)][1]-p[(i+1)%len(p)][0]*p[i][1] for i in range(len(p)))
    q=[(x,-y) for x,y in p]; 
    if a>0: q=q[::-1]
    n=len(q); v=[(x,y,z0) for x,y in q]+[(x,y,z1) for x,y in q]
    f=[tuple(range(n))[::-1],tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    me=bpy.data.meshes.new('o'); me.from_pydata(v,[],f); me.materials.append(m)
    if topm: me.materials.append(topm); me.polygons[1].material_index=1
    o=bpy.data.objects.new('o',me); C.objects.link(o)
    if bev:
        b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=seg; b.limit_method='ANGLE'; b.harden_normals=False
        for pl in me.polygons: pl.use_smooth=True
    return o
class M:
    def __init__(s,m):
        a=math.radians(m['yaw']); s.u=(math.cos(a),math.sin(a)); s.c=m['c']; s.z=max(0,m['z0']-(.16 if m['z0']>=.16 else 0)); s.b=m['b']; s.d=m['d']
    def pt(s,x,y): return (s.c[0]+s.u[0]*x-s.u[1]*y, s.c[1]+s.u[1]*x+s.u[0]*y)
    def box(s,x,y,b,d,z0,z1,m,bev=.012,seg=3):
        if b<=0 or d<=0 or z1<=z0: return
        return prism([s.pt(x-b/2,y-d/2),s.pt(x+b/2,y-d/2),s.pt(x+b/2,y+d/2),s.pt(x-b/2,y+d/2)],s.z+z0,s.z+z1,m,min(bev,b*.45,d*.45,(z1-z0)*.45),seg)
    def cyl(s,x,y,r,z0,z1,m,bev=.008,ry=None,n=48):
        return prism([s.pt(x+math.cos(t*2*math.pi/n)*r,y+math.sin(t*2*math.pi/n)*(ry or r)) for t in range(n)],s.z+z0,s.z+z1,m,bev)
def sph(x,y,z,r,m,sq=1):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=(x,-y,z),segments=32,ring_count=16); o=bpy.context.object; o.scale.z=sq; o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth=True
    return o
EK=wood('ek','#9A7350','#C9A47C',False); EKM=wood('ekm','#4A3222','#7A5638',False); GOLV=wood('golv','#B08A62','#D9BB94',True)
if RUM or MODE=='natt': GOLV=(_m.pop('golv',None),wood('golv','#7A5638','#B08A62',True))[1]
KAKEL=tile('kakel','#C9CDD0','#D6D9DB'); KAKK=tile('kakk','#D8D3CB','#DFDAD2',.45); BETONG=mat('betong','#A9ADB0',.9,bump=30)
VIT=mat('vit','#ECEDEE',.45); LUCKA=mat('lucka','#E3E1DC',.5); TYG=mat('tyg','#B9AFA2',.95,bump=220); TYG2=mat('tyg2','#CFC6B9',.95,bump=220); GRAF=mat('graf','#33383E',.5); SVART=mat('svart','#0C0E11',.25); SANG=mat('sang','#F0EDE6',.95,bump=60)
TACK=mat('tack','#54758E',.95,bump=60); TACK2=mat('tack2','#D9A441',.95,bump=60); BLA=mat('bla','#2C4A66',.95,bump=200); GULD=mat('guld','#C8923A',.95,bump=200); PORS=mat('pors','#F4F5F6',.15); STAL=mat('stal','#A7ADB3',.3,.9); VATT=mat('vatt','#9CC3DE',.05); STEN=mat('sten','#4B4F54',.3); GRON=mat('gron','#3F6146',.6); KRUKA=mat('kruka','#D8CEC0',.7); MATT=mat('matta','#D5C9B6',1,bump=160); MATTB=mat('mattb','#3C5A73',1,bump=160)
if VITT: GOLV=KAKEL=KAKK=BETONG=mat('vittgolv','#C8C8C8',.75)
VAGG=mat('vagg','#E9E6E0' if not NIGHT else '#CFCAC2',.85); TOPP=mat('topp','#F7F6F3' if not NIGHT else '#9DA3A8',.8); GLAS=mat('glas','#8FB4CC' if not RUM else '#20384C',.05,trans=.75 if not RUM else .93); RAM=mat('ram','#2A2F35',.4)
VH=2.5 if RUM else (1.0 if SMART else 1.35 if not PLAN else 1.0)
FM={'balkong':GOLV if VITT else wood('trall','#7E7468','#9C9184',True,1,math.pi/2),'kok':GOLV,'bad':KAKEL,'wc':KAKEL,'badrum':KAKEL,'entre':KAKK}
RF0={'balkong':'#8FC79A','matsal':'#F0C95A','huvudsovrum':'#A79AE0','kok':'#F2A65E','bad':'#6CCBD8','hallen':'#C3CDD6','entre':'#9CC8EC','wc':'#7FD3BE','badrum':'#6BB4E0','vardagsrum':'#F08C78','jewel':'#EBA3CB','sovrum':'#B4DA6E','kimmi':'#86A0F5'}
def fm_(r): return mat('g_'+r,RF0.get(r,'#C3CDD6'),.6)
for g in D['golv']:
    if g.get('tomt') and PLAN: continue
    prism(g['p'],-.06,-.002 if g.get('tomt') else 0,FM.get(g['a'],GOLV) if not SMART else fm_(g['a']))
from shapely.geometry import Polygon; from shapely.ops import unary_union
uu=unary_union([Polygon(g['p']).buffer(.16,join_style=2) for g in D['golv']]); uu=max(uu.geoms,key=lambda q:q.area) if hasattr(uu,'geoms') else uu
uu=uu.buffer(.12,join_style=2).buffer(-.12,join_style=2).simplify(.02); prism(list(uu.exterior.coords)[:-1],-.12,-.003,GOLV if not SMART else fm_('hallen'))
for l in D['vaggar']:
    top=VH; 
    if l['glas']:
        t=2.2 if RUM else VH
        (None if RUM else prism(l['p'],l['z0'],t,GLAS)); prism(l['p'],l['z0']-.04,l['z0'],RAM)
        if RUM: prism(l['p'],2.2,VH,VAGG)
    else:
        z1=l['z1']/1.1*VH if l['z1']>1 else l['z1']
        prism(l['p'],-.06 if l['z0']==0 else l['z0'],z1,VAGG,0,1,TOPP)
if not RUM: # golvplatta under allt
    P=[p for g in D['golv'] for p in g['p']]
SK={'storage':LUCKA}
def plant(x,y,h=1.0,z=0):
    m=M({'yaw':0,'z0':0,'c':[x,y],'b':1,'d':1}); m.z=z; m.cyl(0,0,.15,0,.3,KRUKA,.02)
    me=bpy.data.meshes.new('b'); v=[];f=[]
    for i in range(46):
        a=random.random()*6.28; ln=random.uniform(.35,.62)*h; up=random.uniform(.35,1)*h; w=.045*h+.02; st=(x+math.cos(a)*.03,-y+math.sin(a)*.03,z+.28)
        pr=None; nx,ny=-math.sin(a),math.cos(a)
        for k in range(6):
            t=k/5; px=st[0]+math.cos(a)*ln*t; py=st[1]+math.sin(a)*ln*t; pz=st[2]+up*t-ln*.7*t*t; ww=w*math.sin(math.pi*min(1,t*.9+.08))
            v+=[(px-nx*ww,py-ny*ww,pz),(px+nx*ww,py+ny*ww,pz)]
            n=len(v)
            if k: f.append((n-4,n-3,n-1,n-2))
    me.from_pydata(v,[],f); me.materials.append(GRON); C.objects.link(bpy.data.objects.new('blad',me))
def furn(m):
    k=m['kat'];o=M(m);b,d=m['b'],m['d'];H=max(.05,m['z1']-m['z0']); r=m['rum']
    if m['z0']>=1.2 or m['z1']<m['z0']:
        if not RUM: return
        H=.9 if k=='storage' else .65; 
    if k=='bed':
        o.z=0; dbl=b>1.25; o.box(0,0,b,d,.06,.3,EK,.02); o.box(0,.02,b-.06,d-.08,.3,.5,SANG,.06,5); o.box(0,-d/2+.05,b+.04,.1,0,.95,EK if r!='sovrum' else VIT,.03)
        for i in range(2 if dbl else 1): o.box(0 if not dbl else (i*2-1)*b/4,-d/2+.34,(b/2 if dbl else b)-.14,.4,.5,.64,SANG,.065,6)
        o.box(0,d*.13,b+.03,d*.66,.42,.57,{'huvudsovrum':TACK,'jewel':GULD,'sovrum':TACK2}.get(r,BLA),.06,5); o.box(0,-d*.17,b+.03,.24,.53,.6,SANG,.03,4)
    elif k=='sofa':
        o.z=0; big=b>1.2; T=TYG; rg=.24; arm=.2 if big else 0
        o.box(0,0,b-.03,d-.03,.06,.3,T,.05,5); o.box(0,-d/2+rg/2,b-.012,rg-.008,.2,.74,T,.09,6)
        if big:
            for s in(-1,1): o.box(s*(b/2-arm/2),0,arm,d,.1,.58,T,.08,6)
        n=3 if big else 1; w=(b-2*arm)/n
        for i in range(n):
            x=-b/2+arm+w*(i+.5); o.box(x,rg/2,w-.015,d-rg-.02,.28,.45,TYG2,.06,6)
            if big: o.box(x,-d/2+rg+.1,w-.05,.18,.43,.76,TYG2,.08,6)
        if big: 
            for x,mm in((-1.2,GULD),(1.15,BLA),(.85,GULD)): o.box(x,-d/2+rg+.24,.42,.15,.46,.82,mm,.07,6)
    elif k=='chair':
        s=.46; mt=EK if r in('kok','balkong') else GRAF
        for x in(-1,1):
            for y in(-1,1): o.cyl(x*b*.36,y*d*.34,.018,0,s-.03,EKM,0,n=12)
        o.box(0,.02,b*.88,d*.84,s-.05,s+.03,TYG2,.03,5); o.box(0,-d*.4,b*.86,.06,s+.05,.84,mt,.028,5)
    elif k=='table':
        o.z=0; H=min(.76,m['z1']-m['z0']) if r!='vardagsrum' else (.36 if m['nyckel'].endswith('4') else .42)
        if r in('vardagsrum','balkong'):
            R_=b*.5 if r=='balkong' else b*.62
            o.cyl(0,0,R_,H-.04,H,EK if r=='balkong' else STEN,.012); o.cyl(0,0,.05,.02,H-.04,GRAF); o.cyl(0,0,R_*.55,0,.02,GRAF)
        else:
            if r=='matsal': b,d=2.3,1.1
            o.box(0,0,b,d,H-.045,H,EK,.012)
            for x in(-1,1):
                for y in(-1,1): o.box(x*(b/2-.08),y*(d/2-.08),.06,.06,0,H-.04,EKM,.008)
        if r in('matsal','kok') and not SMART: plant(*m['c'],.42,H)
        if r in('jewel','kimmi'): o.box(0,-d*.2,.62,.03,H+.1,H+.46,SVART,.008); o.box(0,.1,.44,.15,H,H+.015,GRAF)
    elif k=='storage':
        if d<.05: return
        hi=m['z1']>=1.24; H=(2.1 if RUM else VH-.12) if hi and m['z0']<.3 else H
        t=EK if r in('matsal','vardagsrum','kimmi') else LUCKA
        o.box(0,0,b,d,.05,H,t,.006); n=max(1,round(b/.55)); low=H<1.2
        for i in range(n): o.box(-b/2+b/n*(i+.5),d/2+.006,b/n-.012,.018,.08,H-.05,t,.004)
        if r=='kok' and low: o.box(0,.01,b+.01,d+.03,H,H+.035,STEN,.004)
        if r=='matsal' and not SMART: plant(o.pt(-1.1,0)[0],o.pt(-1.1,0)[1],.5,H); o.box(.7,-.1,.5,.03,H,H+.42,GRAF,.005)
    elif k=='television': o.z=.9 if RUM else .6; o.box(0,0,b,.05,0,.62,SVART,.01)
    elif k=='toilet': o.z=0; o.cyl(0,d*.1,b*.42,0,.4,PORS,.05,d*.34); o.box(0,-d/2+.1,b*.9,.17,.1,.8,PORS,.03)
    elif k=='sink': o.z=max(.0,m['z1']-.16-.12); o.box(0,0,b,d,.02,.14,PORS if r!='kok' else STAL,.03); o.box(0,.02,b-.1,d-.1,.13,.143,VATT,.0); o.cyl(0,-d/2+.05,.014,.1,.32,STAL,0,n=12)
    elif k=='bathtub': o.z=0; o.box(0,0,b,d,0,.56,PORS,.09,6); o.box(0,0,b-.16,d-.16,.55,.565,VATT,0)
    elif k in('stove',): o.z=0; o.box(0,0,b-.06,d-.08,.9,.93,SVART,.004); [o.cyl(x*.17,y*.14,.085,.93,.932,GRAF,0) for x in(-1,1) for y in(-1,1)]
    elif k=='oven': o.box(0,d/2,b-.05,.02,-.6,-.1,SVART,.004)
    elif k=='washerdryer': o.z=0; o.box(0,0,b,d,0,.85,VIT,.02); o.box(0,0,b,d,.87,VH-.12,VIT,.02)
if PLAN: D['mobler']=[]
RF={'balkong':'#8FC79A','matsal':'#F0C95A','huvudsovrum':'#A79AE0','kok':'#F2A65E','bad':'#6CCBD8','hallen':'#C3CDD6','entre':'#9CC8EC','wc':'#7FD3BE','badrum':'#6BB4E0','vardagsrum':'#F08C78','jewel':'#EBA3CB','sovrum':'#B4DA6E','kimmi':'#86A0F5'}
def fm(r,k=1.0):
    c=RF.get(r,'#C3CDD6'); v=[int(int(c[i:i+2],16)*k) for i in(1,3,5)]; return mat(r+str(k),'#%02x%02x%02x'%tuple(v),.55)
for m in D['mobler']:
    n0=set(C.objects); furn(m)
    if SMART:
        for o in set(C.objects)-n0:
            for i in range(len(o.data.materials)): o.data.materials[i]=fm(m['rum'],.8)
# mattor, växter, The Frame, lampor
def rug(*a):
    if not PLAN and not SMART and not TOM: rug_(*a)
def rug_(x0,y0,x1,y1,m,z=.012): prism([(x0,y0),(x1,y0),(x1,y1),(x0,y1)],.001,z,m,.005)
rug(1.05,9.75,3.75,12.2,MATT); rug(1.7,7.0,4.1,8.7,MATTB); rug(1.5,3.5,4.2,5.1,MATT); rug(6.0,13.2,7.6,15.2,MATTB); rug(9.2,13.5,10.6,15.2,MATT); rug(1.2,13.4,2.6,14.5,MATTB); rug(5.6,9.0,6.4,11.6,MATT)
for p in[*([] if RUM else [(.8,12.35,1.25)]),(4.45,12.35,1.0) if not RUM else (3.45,9.62,1.3),(1.2,.75,.9),(4.2,.75,1.0),(1.25,5.8,1.1),(3.2,15.8,.8),(8.0,12.55,.0),(11.5,15.8,1.0),(7.3,8.0,.0),(1.2,6.75,.0)]:
    if p[2] and not PLAN and not SMART and not TOM: plant(*p)
fr=M({'yaw':90,'z0':0,'c':[4.72,10.9],'b':1.5,'d':.05}); zt=1.0 if RUM else .5
fr.box(0,0,1.5,.05,zt,zt+.84,EK,.006); fr.box(0,.03,1.44,.01,zt+.03,zt+.81,mat('tv','#3E7FA8',.3,emit=.001),0)
fr.z=0; fr.box(0,.2,1.8,.38,.12,.42,EK,.01)
GLO=mat('glod','#FFD09A' if RUM else '#FFC27A',.5,emit=9 if MODE=='natt' else (6 if RUM else (10 if PLAN else 0)))
def floorlamp(x,y,h=1.5):
    m=M({'yaw':0,'z0':0,'c':[x,y],'b':1,'d':1}); m.cyl(0,0,.14,0,.02,GRAF); m.cyl(0,0,.012,.02,h-.3,GRAF,0,n=12); m.cyl(0,0,.17,h-.3,h,mat('skarm'+str(x),'#F3E3CB',.8,emit=.001),.01)
def light(x,y,z,e,r=.12,col='#FFD9B0' if RUM else '#FFB466',sz=None):
    l=bpy.data.lights.new('l','POINT'); l.energy=e; l.shadow_soft_size=r; l.color=srgb(col)[:3]; o=bpy.data.objects.new('l',l); o.location=(x,-y,z); C.objects.link(o); return o
def area(x,y,z,e,s,col,rot,sy=None):
    l=bpy.data.lights.new('a','AREA'); l.energy=e; l.size=s; l.color=srgb(col)[:3]
    if sy: l.shape='RECTANGLE'; l.size_y=sy
    o=bpy.data.objects.new('a',l); o.location=(x,-y,z); o.rotation_euler=rot; C.objects.link(o); return o
W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True; bg=W.node_tree.nodes['Background']
def sun(e,ang,col,rot):
    l=bpy.data.lights.new('s','SUN'); l.energy=e; l.angle=ang; l.color=srgb(col)[:3]; o=bpy.data.objects.new('s',l); o.rotation_euler=(rot[0],rot[1],math.radians(90*SIDA)); C.objects.link(o)
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); C.objects.link(co); S.camera=co
def look(p,t):
    co.location=p; co.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler()
R=S.render; cx,cy=6.216,-8.25
if not PLAN and not SMART and not TOM: floorlamp(.75,9.6); floorlamp(4.35,6.75,1.3)
if SMART:
    bg.inputs[0].default_value=srgb('#DCE8F2'); bg.inputs[1].default_value=.95; sun(2.6,.3,'#FFF6EA',(math.radians(28),math.radians(-24),0))
elif MODE=='dag':
    bg.inputs[0].default_value=srgb('#DCE8F2'); bg.inputs[1].default_value=.75; sun(3.6,.05,'#FFE9CC',(math.radians(38),math.radians(-28),0))
elif MODE=='natt':
    bg.inputs[0].default_value=srgb('#4B7FA6'); bg.inputs[1].default_value=.42; sun(.8,.2,'#8FC1E8',(math.radians(35),math.radians(-30),0))
elif PLAN:
    bg.inputs[0].default_value=srgb('#9FB6CC'); bg.inputs[1].default_value=.62; sun(1.9,.25,'#CFE2F5',(math.radians(28),math.radians(30),0))
    # spottar i tak för rum som lyser
    def spots(x0,y0,x1,y1,nx,ny,e=7):
        for i in range(nx):
            for j in range(ny):
                x=x0+(x1-x0)*(i/(nx-1) if nx>1 else .5); y=y0+(y1-y0)*(j/(ny-1) if ny>1 else .5); light(x,y,.32,e,.02,'#FF9E45'); sph(x,y,.3,.05,GLO)
    def slinga(x0,y0,x1,y1,w=.045):
        rr=.18; pts=[]
        for cx_,cy_,a0 in((x1-rr,y1-rr,0),(x0+rr,y1-rr,90),(x0+rr,y0+rr,180),(x1-rr,y0+rr,270)):
            for t in range(9): a=math.radians(a0+t*11.25); pts.append((cx_+math.cos(a)*rr,-(cy_+math.sin(a)*rr),.45))
        cu=bpy.data.curves.new('s','CURVE'); cu.dimensions='3D'; sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1)
        for i,p in enumerate(pts): sp.points[i].co=(*p,1)
        sp.use_cyclic_u=True; cu.bevel_depth=w/2; ob=bpy.data.objects.new('s',cu); cu.materials.append(GLO); C.objects.link(ob); [light(p[0],-p[1],.5,2.2,.05,'#FF9E45') for p in pts[::4]]; [light(x0+(x1-x0)*t/5,y,.5,2.6,.05,'#FF9E45') for t in range(1,5) for y in(y0,y1)]; [light(x,y0+(y1-y0)*t/5,.5,2.6,.05,'#FF9E45') for t in range(1,5) for x in(x0,x1)]
    slinga(.75,9.6,4.5,12.35); spots(1.3,10.1,3.9,11.9,2,2,5)
    slinga(5.55,3.9,6.65,7.7); spots(6.12,2.2,6.12,3.2,1,2,6)
    spots(5.5,13.2,7.7,15.6,2,2,5)
    spots(5.4,9.2,5.4,11.5,1,3,4); spots(6.6,9.0,6.6,11.5,1,3,4)
else: # rum
    bg.inputs[0].default_value=srgb('#33566F'); bg.inputs[1].default_value=.7
    CUR=mat('gardin','#D9D3C8',.95,bump=120)
    for y0,y1 in((9.42,10.0),(11.75,12.5)):
        me=bpy.data.meshes.new('g'); v=[];f=[];n=90
        for i in range(n+1):
            t=i/n; y=y0+(y1-y0)*t; x=.63+.045*math.sin(t*2*math.pi*(7 if y1<11 else 9))
            v+=[(x,-y,.03),(x,-y,2.45)]
            if i: k=len(v); f.append((k-4,k-2,k-1,k-3))
        me.from_pydata(v,[],f); me.materials.append(CUR); [setattr(q,'use_smooth',True) for q in me.polygons]; C.objects.link(bpy.data.objects.new('g',me))
    prism([(2.0,9.30),(3.1,9.30),(3.1,9.33),(2.0,9.33)],1.25,2.0,EKM); prism([(2.03,9.33),(3.07,9.33),(3.07,9.335),(2.03,9.335)],1.28,1.97,mat('tavla','#2C5F85',.6))
    prism([(.3,9.1),(4.95,9.1),(4.95,12.95),(.3,12.95)],2.5,2.6,VIT)
    prism([(-.5,8),(6,8),(6,14),(-.5,14)],2.62,2.7,SVART)
    prism([(.75,9.5),(.85,9.5),(.85,12.5),(.75,12.5)],2.36,2.4,GLO); area(.95,11,2.3,30,.1,'#FFD3A3',(0,math.radians(20),0),3.0)
    light(.75,9.6,1.55,9,.12); 
    P=M({'yaw':0,'z0':0,'c':[2.25,11.0],'b':1,'d':1}); P.cyl(0,0,.006,1.75,2.5,SVART,0,n=8); P.cyl(0,0,.26,1.6,1.76,SVART,.03); P.cyl(0,0,.22,1.595,1.602,GLO,0); light(2.25,11.0,1.5,26,.15)
    light(4.2,12.2,1.2,3,.1)
W_,H_={'smart':(1700,1150),'dag':(1700,1400),'natt':(1700,1400),'plan':(1700,1200),'rum':(1920,1200)}[MODE]
if MODE in('dag','natt','smart'):
    cam.type='ORTHO'; cam.ortho_scale=21; a=math.radians(-52 if MODE=='dag' else -90); el=math.radians(50 if MODE=='dag' else 46); r=40
    if SMART: cam.type='PERSP'; cam.lens=50; r=29; el=math.radians(52); a=math.radians(180)
    if KV: a=math.radians(-52); el=math.radians(50)
    elif MODE=='natt': cam.type='PERSP'; cam.lens=56; r=33; el=math.radians(52)
    a+=math.radians(90*SIDA)
    look((cx+math.cos(a)*math.cos(el)*r,cy+math.sin(a)*math.cos(el)*r,math.sin(el)*r),(cx,cy,0.3))
    if MODE=='natt': 
        pass
elif PLAN: 
    cam.type='ORTHO'; cam.ortho_scale=19.4; co.location=(cx,cy,30); co.rotation_euler=(0,0,math.radians(-90))
    prism([(-20,-20),(35,-20),(35,40),(-20,40)],-.12,-.061,mat('mark','#222B36'))
    _m['mark'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=srgb('#36424F')
else: cam.lens=19; look((4.45,-12.25,1.5),(1.35,-10.35,1.02))

LM={'vardagsrum':[(1.6,10.3,16),(3.4,11.6,16)],'kok':[(6.1,2.6,12),(6.1,5.8,16)],'matsal':[(1.9,4.3,20),(3.9,4.3,14)],'huvudsovrum':[(2.0,7.3,11),(3.9,7.9,9)],
'hallen':[(5.4,9.2,8),(5.5,11.2,9),(7.6,11.4,8)],'sovrum':[(6.6,13.6,14),(6.6,15.2,10)],'kimmi':[(9.8,13.6,14),(10.8,15.2,8)],'jewel':[(1.9,13.8,13),(1.9,15.2,8)],
'bad':[(8.5,2.9,13)],'badrum':[(10.9,10.3,10)],'wc':[(8.55,9.75,6)],'entre':[(8.05,8.7,5)],'balkong':[(1.8,1.4,8),(3.9,1.4,8)]}
import os
KULA=mat('kula','#FFD9A8',.5,emit=.001)
L={}
for r,ls in LM.items():
    L[r]=[]
    for x,y,e in ls:
        o=light(x,y,1.2,0,.12); g=sph(x,y,1.2,.06,mat('k'+r,'#FFDDB0',.5,emit=.001)); g.visible_shadow=False; L[r].append((o,e,g))
for k in(() if TOM else (('floor','vardagsrum',.75,9.6,1.35,8),('floor2','huvudsovrum',4.35,6.75,1.15,5))):
    o=light(k[2],k[3],k[4],0,.12); L[k[1]].append((o,k[5],None))
def em(n,v): _m[n].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=v
def satt(r):
    for a,ls in L.items():
        for o,e,g in ls:
            o.data.energy=e if a==r else 0; o.hide_render=a!=r
            if g: g.hide_render=a!=r
        em('k'+a,5 if a==r else 0)
    if not TOM: em('skarm0.75',7 if r=='vardagsrum' else 0); em('skarm4.35',7 if r=='huvudsovrum' else 0)
    em('tv',2.2 if r=='tv' else 0)
R.resolution_x=int(1700*Q); R.resolution_y=int(1400*Q); R.engine='CYCLES'; S.cycles.samples=int(24 if Q<.6 else 64 if Q>1 else 48 if TOM else 110); S.cycles.use_denoising=True; S.cycles.max_bounces=8; S.cycles.sample_clamp_indirect=4
R.use_persistent_data=False
R.film_transparent=True; S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; S.view_settings.exposure=.35 if DAG else .6
R.image_settings.file_format='PNG'; R.image_settings.color_mode='RGBA'
ut='/home/user/pad3/lager'+('-t' if Q<.6 else '-2x' if Q>1 else '')+('-tom' if TOM else '')+('-vitt' if VITT else '')+('-s%d'%SIDA if SIDA else ''); os.makedirs(ut,exist_ok=True)
for r in (['dag'] if DAG else (sys.argv[3].split(',') if len(sys.argv)>3 and sys.argv[3]!='tom' else (['bas'] if VITT else ['bas','tv']+list(LM)))):
    satt(r); R.filepath=f'{ut}/{r}.png'
    if DELBILD: R.use_border=True; R.use_crop_to_border=False; R.border_min_x,R.border_max_x=DELBILD[0],DELBILD[2]; R.border_min_y,R.border_max_y=1-DELBILD[3],1-DELBILD[1]; R.filepath=f'{ut}/{r}-bit.png'
    bpy.ops.render.render(write_still=True); print('KLAR',r,flush=True)
