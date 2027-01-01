"""Infotavlan (tv/infotavla.js) och dörrklockans bild (tv/dorrklocka.js) i Chrome mot den låtsade Home Assistant.
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &   python3 tools/hemma/mockhass.py 8128 &
    HASS=8128 python3 tools/hemma/infotavla_test.py
Skärmbilder i /tmp/infotavla-shots/."""
import asyncio, json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'office')); sys.argv = sys.argv[:1]
import test as T
from playwright.async_api import async_playwright
R, ERR, SHOTS, PORT = [], [], '/tmp/infotavla-shots/', os.environ.get('HASS', '8128')
os.makedirs(SHOTS, exist_ok=True)
SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="450" height="600"><rect width="450" height="600" fill="#68788f"/><circle cx="225" cy="230" r="60" fill="#26334a"/><path d="M95 600q0-280 130-280t130 280z" fill="#26334a"/></svg>'
def rec(n, ok, note=''): R.append(bool(ok)); print(('✓ ' if ok else '✗ ') + n + ('  — ' + str(note)[:300] if note != '' else ''))

# En låtsad Nest i sidan: svarar på erbjudandet med en egen RTCPeerConnection som sänder en rörlig canvas.
LOOP = """(function(){
  var be=Ropa.be, strom=Ropa.strom, sluta=Ropa.sluta, B=null, kv=[]; window._rtc={sluta:0,erbj:''};
  Ropa.be=function(m,d){ if(m.type==='camera/webrtc/get_client_config'){ setTimeout(function(){d({configuration:{},dataChannel:'dataSendChannel'})},20); return; }
    if(m.type==='camera/webrtc/candidate'){ if(B&&B.remoteDescription) B.addIceCandidate(m.candidate); else kv.push(m.candidate); return; } return be(m,d); };
  Ropa.strom=function(m,on){ if(m.type!=='camera/webrtc/offer') return strom(m,on);
    _rtc.erbj=m.offer; var c=document.createElement('canvas'); c.width=450; c.height=600; var g=c.getContext('2d'),t=0; setInterval(function(){g.fillStyle='hsl('+(t++%360)+',40%,45%)';g.fillRect(0,0,450,600)},40);
    B=new RTCPeerConnection(); c.captureStream(25).getTracks().forEach(function(x){B.addTrack(x)});
    B.onicecandidate=function(e){ if(e.candidate) on({type:'candidate',candidate:e.candidate.toJSON()}) };
    setTimeout(function(){ on({type:'session',session_id:'s1'}); B.setRemoteDescription({type:'offer',sdp:m.offer}).then(function(){kv.forEach(function(k){B.addIceCandidate(k)});return B.createAnswer()}).then(function(a){return B.setLocalDescription(a).then(function(){on({type:'answer',answer:a.sdp})})}) },20); return 9999; };
  Ropa.sluta=function(i){ if(i===9999){_rtc.sluta++; if(B)B.close();} else sluta(i); };
})()"""


async def sida(br, prefs, fore=''):
    ctx = await br.new_context(viewport={'width': 1920, 'height': 1080}, timezone_id='Europe/Stockholm', locale='sv-SE')
    await ctx.route('**/*', T.router)
    async def kam(r): await r.fulfill(status=200, content_type='image/svg+xml', body=SVG)
    await ctx.route('**/api/camera_proxy/**', kam)
    pg = await ctx.new_page(); pg.on('pageerror', lambda e: ERR.append(str(e)))
    await pg.add_init_script("localStorage.setItem('fmtv.prefs', %s);%s" % (json.dumps(json.dumps(prefs)), fore))
    await pg.goto(T.BASE + '/tv/index.html', wait_until='domcontentloaded')
    await pg.wait_for_function('window.FreeMyTV && window.InfoTavla && window.Dorrklocka', timeout=30000)
    return pg


async def main():
  async with async_playwright() as p:
    br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessRespectPreflightResults,WebRtcHideLocalIpsWithMdns'])
    ute = await sida(br, {'saver': 'info', 'holoQuality': 'lite'}); await asyncio.sleep(6)
    rec('går att välja', await ute.evaluate("Prefs.saver()") == 'info')
    await ute.evaluate("FreeMyTV.showExtra('info')"); await asyncio.sleep(2)
    syn = lambda pg, s: pg.evaluate("s=>{var n=document.querySelector('#infotavla '+s);return !!n&&n.offsetHeight>0}", s)
    rec('utan hus och kalender: bara klocka, väder och himmel', await syn(ute, '.i-klocka') and not await syn(ute, '.i-inne') and not await syn(ute, '.i-gang') and not await syn(ute, '.i-spelas'))
    fas = await ute.evaluate("[Date.UTC(2026,7,12,18),Date.UTC(2026,7,28,4),Date.UTC(2026,11,24,2),Date.UTC(2026,11,31,0)].map(InfoTavla.manfas)")
    rec('månen: nymåne 12/8 2026, fullmåne 28/8 och 24/12', fas[:3] == [0, 4, 4], fas)
    rec('dörrklockans rader syns inte utan Home Assistant', not await ute.evaluate("Dorrklocka.finns()")); await ute.close()

    nu = "Date.now()"
    kal = "var n=new Date(),h=3600000,d=function(k,t){return new Date(n.getFullYear(),n.getMonth(),n.getDate()+k,t).getTime()};localStorage.setItem('fmtv.kalender',JSON.stringify({at:n.getTime(),calendars:[{id:'f',name:'Familj',on:true}],events:[{cal:'f',title:'Middag hemma hos mormor och morfar i Gamla Uppsala',start:n.getTime()-h,end:n.getTime()+h},{cal:'f',title:'Träning',start:d(1,10),end:d(1,11)},{cal:'f',title:'Kalas',start:d(2,15),end:d(2,17)}]}));"
    tv = await sida(br, {'saver': 'info', 'holoQuality': 'lite', 'hass.url': 'http://localhost:' + PORT, 'hass.token': 'test', 'kal.url': 'https://kalender.test/x'}, kal)
    await asyncio.sleep(8)
    satt = lambda i, s, **a: tv.evaluate("x=>new Promise(r=>Ropa.be({type:'mock/satt',id_:x[0],state:x[1],attr:x[2]},r))", [i, s, a])
    rec('lyssnar på huset', await tv.evaluate("Dorrklocka.klar() && Dorrklocka.finns()"))
    await satt('sensor.vardagsrum_luftfuktighet', '34', friendly_name='Vardagsrum luftfuktighet', device_class='humidity')
    await satt('sensor.nas_cpu', '61', friendly_name='NAS CPU temperatur', device_class='temperature', unit_of_measurement='°C')
    await tv.evaluate("Data.weather.days=[['2027-01-02',-2,-7,73],['2027-01-03',-4,-11,2],['2027-01-04',-16,-23,0]].map(function(x){return {at:Date.parse(x[0]+'T12:00'),max:x[1],min:x[2],code:x[3]}})")
    await satt('climate.hall', 'heat', friendly_name='Hallen', current_temperature=20.5, current_humidity=40)
    await satt('media_player.kok_hogtalare', 'playing')
    await satt('camera.entre_entre', 'idle', friendly_name='Entré'); await satt('camera.annan', 'idle', friendly_name='Balkongen')
    await satt('event.entre_chime', '2026-12-30T10:00:00.000+00:00', friendly_name='Entré', device_class='doorbell')
    rec('det som fanns från början är ingen ringning', not await tv.evaluate("Dorrklocka.synlig()"))
    await tv.evaluate("FreeMyTV.showExtra('info')"); await asyncio.sleep(3)
    rum = await tv.evaluate("InfoTavla.rum()"); namn = [r['namn'] for r in rum]
    rec('rummen: vardagsrum först med fukt, termostaten med, datorns givare inte', namn[0] == 'Vardagsrum' and rum[0]['fukt'] == 34 and len(rum) == 4 and 'NAS CPU' not in namn, rum)
    rec('kalendern, musiken (inte tv:n)', 'Nu\n' in await tv.inner_text('#infotavla .i-gang') and 'Despacito' in await tv.inner_text('#infotavla .i-spelas'), (await tv.inner_text('#infotavla .i-gang')).replace('\n', ' | '))
    utanfor = await tv.evaluate("""(function(){var ut=[],b=[].slice.call(document.querySelectorAll('#infotavla .i-box, #infotavla .i-mitt > *')).filter(function(n){return n.offsetHeight}).map(function(n){var r=n.getBoundingClientRect();return [n.className,r.left,r.top,r.right,r.bottom]});
      b.forEach(function(x,i){ if(x[1]<0||x[2]<0||x[3]>1920||x[4]>1080) ut.push(x); b.forEach(function(y,j){ if(j>i&&x[1]<y[3]-4&&y[1]<x[3]-4&&x[2]<y[4]-4&&y[2]<x[4]-4) ut.push([x[0],y[0]]) }) }); return ut})()""")
    rec('inget utanför bilden eller på varandra', not utanfor, utanfor)
    await asyncio.sleep(1); await tv.screenshot(path=SHOTS + '1-tavlan.png')

    ring = lambda: tv.evaluate("new Promise(r=>Ropa.be({type:'mock/satt',id_:'event.entre_chime',state:new Date().toISOString(),attr:{event_type:'ring'}},r))")
    await ring(); await asyncio.sleep(1.5)
    st = await tv.evaluate("[Dorrklocka.synlig(), document.getElementById('dorrklocka').className, document.querySelector('#dorrklocka img').src]")
    rec('musikrutan viker undan', await tv.evaluate("getComputedStyle(document.querySelector('#infotavla .i-spelas')).opacity") == '0')
    rec('det ringer: stillbild från rätt kamera när rörlig bild inte går', st[0] and st[1] == 'on still' and 'camera.entre_entre?authSig' in st[2], st); await tv.screenshot(path=SHOTS + '2-ringer.png')
    await tv.evaluate("FreeMyTV.poke()"); await asyncio.sleep(1.5); rec('tavlan stängd med en knapp, dörrbilden är kvar', not await tv.evaluate("InfoTavla.isOn()") and await tv.evaluate("Dorrklocka.synlig()"))
    await tv.screenshot(path=SHOTS + '3-startsidan.png')
    await tv.evaluate("window._h=true;Object.defineProperty(document,'hidden',{get:function(){return window._h},configurable:true});document.dispatchEvent(new Event('visibilitychange'))")
    rec('en annan app framme: bilden stängs', not await tv.evaluate("Dorrklocka.synlig()"))
    await tv.evaluate("window._h=false;document.dispatchEvent(new Event('visibilitychange'))"); await asyncio.sleep(2)
    rec('tillbaka: lyssnar igen, ingen gammal ringning', await tv.evaluate("Dorrklocka.klar() && !Dorrklocka.synlig()"))
    await satt('event.entre_chime', 'unavailable'); await satt('event.entre_chime', '2026-12-31T10:00:00.000+00:00'); rec('givaren tillbaka efter avbrott är ingen ringning', not await tv.evaluate("Dorrklocka.synlig()"))
    await tv.evaluate("Prefs.set('hass.klocka', false)"); await ring(); await asyncio.sleep(.4); rec('avstängd: visas inte', not await tv.evaluate("Dorrklocka.synlig()"))
    await tv.evaluate("Prefs.set('hass.klocka', true)"); await tv.evaluate(LOOP)
    rec('Prova dörrklockan', await tv.evaluate("Dorrklocka.prova()")); await asyncio.sleep(4)
    v = await tv.evaluate("[document.getElementById('dorrklocka').className, document.querySelector('#dorrklocka video').videoWidth, _rtc.erbj.match(/m=\\w+/g).join()]")
    rec('rörlig bild spelar, erbjudandet i Nests ordning', v[0] == 'on video' and v[1] > 0 and v[2] == 'm=audio,m=video,m=application', v)
    await asyncio.sleep(30); rec('stängs efter 30 s och kameran släpps', await tv.evaluate("!Dorrklocka.synlig() && _rtc.sluta===1 && !document.querySelector('#dorrklocka video').srcObject"))
    rec('inga fel i sidorna', not ERR, ERR); await br.close(); print('%d/%d' % (sum(R), len(R)))
asyncio.run(main())
