import numpy as np
from PIL import Image,ImageFilter
UT='/home/user/mrortiiz/my-tv/tv/hem3d/'
o=Image.open('/home/user/mrortiiz/my-tv/shared/uggla/observatoren-720.png').convert('RGBA')
S=900; c=Image.new('RGBA',(S,S)); c.paste(o,(90,90))
a=np.asarray(c).astype(float); al=a[...,3]/255; lum=(a[...,:3]@[.3,.59,.11])/255*al
blur=lambda x,r:np.asarray(Image.fromarray((np.clip(x,0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(float)/255
# kant: alfats gradient ger ljus kontur, som ett projicerat ljus
kant=np.clip((al-blur(al,7))*1.9,0,1)*al; det=np.clip(np.abs(lum-blur(lum,2.2))*5,0,1)
l=np.clip(lum**.72*1.05+.05,0,1)
def fa(l): # moerkt till ljust hologramblaett
    st=np.array([[0,8,28,66],[.3,22,92,190],[.62,70,176,255],[.85,176,228,255],[1,255,255,255]]); return np.stack([np.interp(l,st[:,0],st[:,i]) for i in(1,2,3)],-1)
def gor(l,styrka,fn,q):
    rgb=fa(np.clip(l+kant*.75+det*.22,0,1)); y=np.arange(S)[:,None]; linje=1-.26*((y%5)<2)
    A=al*(.62+.38*np.clip(l+kant+.15,0,1))*linje; f=np.clip((S-90-y)/190,0,1)**.8; A*=.25+.75*f   # tonar ut nedat mot ljusplattan
    gl=np.clip(blur(al,30)*.62+blur(al,10)*.32,0,1)*(1-al)*(.35+.65*f)*styrka
    rgbg=np.array([60,160,255]); T=A+gl; out=(rgb*A[...,None]+rgbg*gl[...,None])/np.maximum(T,1e-3)[...,None]
    im=Image.fromarray(np.dstack([np.clip(out,0,255),np.clip(T,0,1)*255]).astype('uint8')); im.save(UT+fn,quality=q,method=6); return im
u=gor(l,1,'uggla-holo.webp',78); gor(np.clip(l*1.5+.3,0,1),0,'uggla-sken.webp',60)
# ljuskaeglan: 900x760, smal nere och bred uppe
W,H=900,760; x=np.linspace(-1,1,W)[None,:]; y=np.linspace(0,1,H)[:,None]; hw=.36+.6*(1-y); e=np.abs(x)/hw
b=np.clip((1-e)/.22,0,1); b=b*b*(3-2*b); r=np.random.default_rng(2); ang=(x/hw+1)*60; n=np.interp(ang.ravel(),np.arange(122),r.random(122)).reshape(ang.shape); s=(.55+.75*n**2)*b*(np.clip(y*5,0,1)*(.05+.95*y**1.5))*.62
im=np.zeros((H,W,4)); im[...,:3]=[96,184,255]; im[...,3]=np.clip(s,0,1)*255; k=Image.fromarray(im.astype('uint8')); k.save(UT+'kagla.webp',quality=60,method=6)
h=Image.open(UT+'holo.webp').convert('RGBA'); print(h.size); h.alpha_composite(k,(510,110)); h.alpha_composite(u.resize((760,760)),(580,70)); h.convert('RGB').resize((1280,800)).save('/tmp/wp/u.jpg')
