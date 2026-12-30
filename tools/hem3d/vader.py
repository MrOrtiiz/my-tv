import numpy as np,math,random
from PIL import Image,ImageDraw,ImageFilter,ImageEnhance
Image.MAX_IMAGE_PIXELS=None
UT='/home/user/mrortiiz/my-tv/tv/hem3d/'
A={}   # fotona görs sedan 2026-12-30 av vaderfoto.py (Uppsala)
rnd=np.random.default_rng(3)
def noise(w,h,octs,ax=1,ay=1): # kaklbart mjukt brus via FFT
    f=np.fft.fftfreq(w)[None,:]*w*ax; g=np.fft.fftfreq(h)[:,None]*h*ay; r=np.hypot(f,g); r[0,0]=1
    s=np.fft.fft2(rnd.standard_normal((h,w)))*r**-octs*(r>1.2); n=np.fft.ifft2(s).real; return (n-n.min())/(n.max()-n.min())
# dimma/molnslojor: 960x400, kaklar i sidled, visas dubbelt sa stort
n=noise(960,400,1.75,1,.6); a=np.clip((n-.42)*2.6,0,1); y=np.linspace(0,1,400)[:,None]; a*=np.clip(np.sin(math.pi*y),0,1)**.8
im=np.full((400,960,4),255,'uint8'); im[...,3]=(a*235).astype('uint8'); Image.fromarray(im).filter(ImageFilter.GaussianBlur(1)).save(UT+'slojor.webp',quality=60,method=6)
# regn: kaklbar 960x1200, streck med lutning som foljer rorelsen
def regn(fn,antal,lmin,lmax,b,al,bl):
    W,H=960,1200; S=2; im=Image.new('L',(W*S,H*S)); d=ImageDraw.Draw(im); r=random.Random(fn)
    for _ in range(antal):
        x=r.random()*W;y=r.random()*H;l=r.uniform(lmin,lmax);v=int(255*al*r.uniform(.4,1)); dx=-l*.12
        for ox in(-W,0,W):
            for oy in(-H,0,H):
                for t in range(6): d.line([((x+ox+dx*t/6)*S,(y+oy+l*t/6)*S),((x+ox+dx*(t+1)/6)*S,(y+oy+l*(t+1)/6)*S)],fill=int(v*(t+1)/6),width=max(1,int(b*S)))
    im=im.resize((W,H),Image.LANCZOS).filter(ImageFilter.GaussianBlur(bl)); o=Image.new('RGBA',(W,H),(226,240,250,0)); o.putalpha(im); o.save(UT+fn,quality=50,method=6)
regn('regn0.webp',240,40,80,1,.5,.5); regn('regn1.webp',70,110,190,1.8,.55,.9)
# stjarnor som blinkar
im=Image.new('L',(1920,800)); d=ImageDraw.Draw(im); r=random.Random(5)
for _ in range(70):
    x,y,s=r.random()*1920,r.random()**1.4*760,r.choice([1,1,1.5,2.2]); d.ellipse((x-s,y-s,x+s,y+s),fill=r.randint(150,255))
g=im.filter(ImageFilter.GaussianBlur(4)).point(lambda v:min(255,v*4)); im=Image.fromarray(np.maximum(np.asarray(im),np.asarray(g))); o=Image.new('RGBA',im.size,(230,240,255,0)); o.putalpha(im); o.save(UT+'stjarnor.webp',quality=50)
# blixtar
def blixt(fn,seed,W=700,H=720):
    r=random.Random(seed); seg=[]
    def gren(x,y,ang,l,w,dj):
        while l>0 and y<H-6:
            st=r.uniform(9,26); ang+=r.uniform(-.55,.55)-ang*.18; nx=x+math.sin(ang)*st; ny=y+math.cos(ang)*st; seg.append((x,y,nx,ny,w)); x,y=nx,ny; l-=st; w*=.992
            if dj<3 and r.random()<.09: gren(x,y,ang+r.choice([-1,1])*r.uniform(.5,1.1),l*r.uniform(.2,.5),w*.5,dj+1)
    gren(W*.5,0,r.uniform(-.2,.2),H*1.6,5,0)
    S=2; c=Image.new('L',(W*S,H*S)); d=ImageDraw.Draw(c)
    for a in seg: d.line([a[0]*S,a[1]*S,a[2]*S,a[3]*S],fill=255,width=max(1,round(a[4]*S*.8)))
    c=c.resize((W,H),Image.LANCZOS); g1=np.asarray(c.filter(ImageFilter.GaussianBlur(5))).astype(float)*1.5; g2=np.asarray(c.filter(ImageFilter.GaussianBlur(26))).astype(float)*2.6
    al=np.clip(np.asarray(c)+g1*.8+g2*.7,0,255); f=np.linspace(0,1,H)[:,None]; al*=np.clip(f*9,0,1); k=np.clip(np.asarray(c)/255.+g1/400,0,1)[...,None]
    rgb=np.array([170,205,255])*(1-k)+255*k; Image.fromarray(np.dstack([rgb,al]).astype('uint8')).save(UT+fn,quality=70,method=6)
blixt('blixt0.webp',11); blixt('blixt1.webp',28)
