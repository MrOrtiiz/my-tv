import numpy as np,math,random
from PIL import Image,ImageDraw,ImageFilter,ImageEnhance
Image.MAX_IMAGE_PIXELS=None
UT='/home/user/mrortiiz/my-tv/tv/hem3d/'
L=dict(l.strip().split(' ',1) for l in open('/tmp/wp/lista.txt'))
def lin(a,g): # gradning: gain per kanal, gamma
    return a
def grade(im,sat=1,bri=1,con=1,tint=None,ta=0):
    im=ImageEnhance.Color(im).enhance(sat); im=ImageEnhance.Contrast(im).enhance(con); im=ImageEnhance.Brightness(im).enhance(bri)
    if tint: 
        a=np.asarray(im).astype(float)/255; t=np.array(tint)/255.; m=a*(1-ta)+ta*np.where(a<.5,2*a*t,1-2*(1-a)*(1-t)); im=Image.fromarray((m.clip(0,1)*255).astype('uint8'))
    return im
def ut(namn,k,cx=.5,cy=.5,zoom=1,**g):
    im=Image.open('/tmp/wp/'+L[k]).convert('RGB'); w,h=im.size; W=min(w,h*1.6)/zoom; H=W/1.6
    x=(w-W)*cx; y=(h-H)*cy; im=im.crop((int(x),int(y),int(x+W),int(y+H))).resize((1920,1200),Image.LANCZOS); im=grade(im,**g)
    im.save(UT+f'v-{namn}.webp',quality=70,method=6)
    im.resize((240,150),Image.BOX).filter(ImageFilter.GaussianBlur(9)).save(UT+f'v-{namn}-g.webp',quality=70)
    return im
A={}
A['sol']=ut('sol','430',.5,.5,1.0,sat=.88,bri=.93)
A['halvklart']=ut('halvklart','473',.5,.5,1.0,bri=.9,sat=1.05)
A['moln']=ut('moln','334',.2,.5,1.0,bri=.86,sat=.9)
A['dimma']=ut('dimma','609',.5,.6,1.0,bri=.82,sat=.7,tint=(120,140,155),ta=.35)
A['regn']=ut('regn','335',.5,.5,1.0,bri=.86)
A['aska']=ut('aska','142',.8,.35,1.0,bri=.72,con=1.12,sat=1.0,tint=(84,128,140),ta=.55)
A['sno']=ut('sno','306',.5,.5,1.0,bri=.86,con=1.05,tint=(118,136,160),ta=.45)
A['natt']=ut('natt','475',.6,.5,1.0,bri=1.05)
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
s=Image.new('RGB',(1440,900))
for i,(k,v) in enumerate(A.items()): s.paste(v.resize((480,300)),(i%3*480,i//3*300))
b=Image.new('RGBA',(700,720),'#223'); q=Image.open(UT+'blixt0.webp').convert('RGBA'); b.alpha_composite(q); s.paste(b.convert('RGB').resize((290,300)),(960,600)); s.save('/tmp/wp/v.jpg')
