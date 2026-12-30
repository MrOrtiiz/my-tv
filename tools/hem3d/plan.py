import json,math,os,re,numpy as np
from PIL import Image,ImageFilter
R='/home/user/mrortiiz/my-tv/tv/'; L='/home/user/pad3/lager/'
W,H=1380,1136
def proj(az,el,W,H,ortho,r=40,tgt=(6.216,-8.25,.3)):
    a=math.radians(az);e=math.radians(el); f=(-math.cos(a)*math.cos(e),-math.sin(a)*math.cos(e),-math.sin(e)); p0=[tgt[i]-f[i]*r for i in range(3)]
    p0[2]=math.sin(e)*r; f=[tgt[i]-p0[i] for i in range(3)]; l=math.sqrt(sum(v*v for v in f)); f=[v/l for v in f]
    rt=(f[1],-f[0],0); l=math.hypot(*rt[:2]); rt=(rt[0]/l,rt[1]/l,0); up=(rt[1]*f[2],-rt[0]*f[2],rt[0]*f[1]-rt[1]*f[0])
    def q(x,y,z=0):
        d=[x-p0[0],-y-p0[1],z-p0[2]]; k=W/ortho; return W/2+sum(d[i]*rt[i] for i in range(3))*k,H/2-sum(d[i]*up[i] for i in range(3))*k
    return q
q=proj(-52,50,W,H,21)
D=json.load(open('/home/user/pad3/scen.json')); P={}
C={'hallen':(6.0,10.9),'kok':(6.1,4.6),'vardagsrum':(2.7,11.2),'huvudsovrum':(2.8,7.6)}
for g in D['golv']:
    if g.get('tomt') or not g['a']: continue
    pts=g['p']; n=len(pts); A=cx=cy=0
    for i in range(n):
        x0,y0=pts[i];x1,y1=pts[(i+1)%n];c=x0*y1-x1*y0;A+=c;cx+=(x0+x1)*c;cy+=(y0+y1)*c
    c=C.get(g['a'],(cx/3/A,cy/3/A)); P[g['a']]={'p':[round(v) for p in pts for v in q(*p)],'c':[round(v) for v in q(*c)]}
def last(n): return Image.open(L+n+'.png').convert('RGBA').resize((W,H),Image.LANCZOS)
bas=last('bas'); b=np.asarray(bas).astype(float); al=b[...,3:]/255
bas.save(R+'hem3d/kvall.webp',quality=84,method=6)
if os.path.exists(L+'dag.png'):
    d=last('dag'); d.save(R+'hem3d/dag.webp',quality=84,method=6)
    m=100   # skuggan sticker ut utanför bilden; ligger under duken, så att ljuslagren inte påverkar den
    s=Image.new('L',(W+2*m,H+2*m)); s.paste(d.split()[3],(m,m+34)); s=s.filter(ImageFilter.GaussianBlur(26)).point(lambda v:int(v*.32)); o=Image.new('RGBA',s.size,(40,66,92,0)); o.putalpha(s)
    o.resize((s.width//4,s.height//4)).save(R+'hem3d/skugga.webp',quality=80,method=6)
for n in list(P)+['tv']:
    if not os.path.exists(L+n+'.png'): print('saknas',n); continue
    x=np.asarray(last(n)).astype(float); f=np.clip((x[...,:3]-b[...,:3])*al-2,0,255); m=f.max(-1)
    ys,xs=np.where(np.asarray(Image.fromarray(m.astype('uint8')).filter(ImageFilter.GaussianBlur(3)))>4)
    x0,x1,y0,y1=xs.min()//2*2,xs.max()+2,ys.min()//2*2,ys.max()+2
    Image.fromarray(f[y0:y1,x0:x1].astype('uint8')).save(R+f'hem3d/l-{n}.webp',quality=76,method=6)
    P.setdefault(n,{'p':[0,0],'c':[0,0]})['l']=[int(x0),int(y0),int(x1-x0),int(y1-y0)]
# måtten ligger i hem3d/hus-data.js (inte i koden): plan byts, resten står kvar
f=R+'hem3d/hus-data.js'; s=open(f).read(); i=s.index('= ')+2; d=json.loads(s[i:].strip().rstrip(';')); d['plan']=P; open(f,'w').write(s[:i]+json.dumps(d,ensure_ascii=False,separators=(',',':'))+';\n'); print(len(P))
