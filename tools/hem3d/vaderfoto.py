"""Väderfotona från Uppsala (Yuri 2026-12-30): v-<väder>.webp, den suddiga -g och den lilla -l. Originalen läggs i /tmp/upp/stor/<väder>.jpg, källor i tv/hem3d/BILDER.md."""
import numpy as np
from PIL import Image,ImageEnhance,ImageFilter
UT='/home/user/mrortiiz/my-tv/tv/hem3d/'
def ut(n,cx=.5,cy=.5,zoom=1,sat=1,bri=1,con=1,tint=None,ta=0,dis=0):
    im=Image.open('/tmp/upp/stor/%s.jpg'%n).convert('RGB'); w,h=im.size; W=min(w,h*1.6)/zoom; H=W/1.6; x=(w-W)*cx; y=(h-H)*cy
    im=im.crop((int(x),int(y),int(x+W),int(y+H))).resize((1920,1200),Image.LANCZOS)
    im=ImageEnhance.Color(im).enhance(sat); im=ImageEnhance.Contrast(im).enhance(con); im=ImageEnhance.Brightness(im).enhance(bri); a=np.asarray(im).astype(float)
    if tint: t=np.array(tint)/255.; b=a/255; a=(b*(1-ta)+ta*np.where(b<.5,2*b*t,1-2*(1-b)*(1-t)))*255
    if dis:   # dis: tätare långt bort (högre upp i bilden)
        y=np.linspace(0,1,1200)[:,None,None]; m=dis*np.clip(1.12-y*.85,0,1); s=np.asarray(Image.fromarray(a.clip(0,255).astype('uint8')).filter(ImageFilter.GaussianBlur(5))).astype(float); a=a*(1-m*.7)+s*m*.7; a=a*(1-m)+np.array([176,186,194])*m
    im=Image.fromarray(a.clip(0,255).astype('uint8')); im.save(UT+'v-%s.webp'%n,quality=72,method=6)
    im.resize((240,150),Image.BOX).filter(ImageFilter.GaussianBlur(9)).save(UT+'v-%s-g.webp'%n,quality=70)
    k=536/1200; b=im.resize((858,536),Image.LANCZOS); x=int((858-620)*LX.get(n,.5)); b.crop((x,0,x+620,536)).save(UT+'v-%s-l.webp'%n,quality=80,method=6); return im
LX={'halvklart':.9,'aska':.45,'sno':.75}
A=[ut('sol',bri=.95),ut('halvklart',.7,.3,bri=.9),ut('moln',bri=.88,sat=.85),ut('dimma',.5,.4,sat=.5,bri=.85,dis=.8),ut('regn',.6,.6,bri=.72,sat=.75,tint=(108,124,144),ta=.4),ut('aska',.5,.2,bri=.55,con=1.15,sat=.55,tint=(84,108,140),ta=.5),ut('sno',.85,.5,bri=.9),ut('natt',.5,.4,bri=.62,con=1.15)]
s=Image.new('RGB',(1920,900)); 
for i,v in enumerate(A): s.paste(v.resize((640,400)).crop((0,50,640,350)),(i%3*640,i//3*300))
s.save('/tmp/ws.png')
