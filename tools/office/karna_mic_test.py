"""Mobilen → TV:n, hela vägen (docs/karna.md): O.R.T.I. Connect med Chromes låtsade mikrofon (riktig AnalyserNode-nivå) och en
låtsad taligenkänning, jobbets TV i v5. LYSSNAR bara medan mobilens mikrofon är på, nivåerna kommer fram, sedan
TÄNKER/TALAR → VILA.

Kör från repots rot, med testservern igång:
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/office/karna_mic_test.py
"""
import asyncio, sys, os, json, time, urllib.parse
sys.argv = sys.argv[:1]
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
from playwright.async_api import async_playwright
BASE = 'http://localhost:8800'; RELAY = BASE + '/ntfy/'
R = []
def rec(n, ok, note=''):
    R.append(ok); print(('✓ ' if ok else '✗ ') + n + ('  — ' + str(note)[:220] if note else ''), flush=True)

FAKE_SR = """
window.__srOK = true;
function FakeSR(){ var self=this; self.lang=''; self.start=function(){ window.__sr = self; setTimeout(function(){ self.onstart && self.onstart(); }, 50); };
  self.stop=function(){ if (self.__done) return; self.__done=true; self.onend && self.onend(); }; }
window.SpeechRecognition = window.webkitSpeechRecognition = FakeSR;
// Igenkänningen: ett mellanresultat, sedan slut med texten (som när han slutat prata)
window.__finish = function(text){ var s = window.__sr; if (!s) return false;
  var res = [[{transcript: text}]]; res[0].isFinal = true; s.onresult && s.onresult({results: res}); s.stop(); return true; };
"""

async def router(route):
    u = route.request.url
    if u.startswith(BASE): return await route.continue_()
    return await route.abort()

def tv_init(phone_url):
    return """(function(){ var c; Object.defineProperty(window, 'CONFIG', {configurable: true, get: function(){ return c; },
      set: function(v){ Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true}); v.phoneUrl = '%s'; c = v; }}); })();
      if(!localStorage.getItem('fmtv.prefs')) localStorage.setItem('fmtv.prefs', JSON.stringify({look:'v5', h4night:'off', 'orti.lang':'sv'}));""" % (RELAY, phone_url)

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--use-fake-ui-for-media-stream',
              '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
        phone_page = BASE + '/phone/index.html'
        kc = await br.new_context(viewport={'width': 1920, 'height': 1080})
        await kc.route('**/*', router)
        async def kontor_index(route):
            r = await route.fetch(); body = await r.text()
            body = body.replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/kontor.js"></script>')
            await route.fulfill(response=r, body=body)
        await kc.route(BASE + '/kontor/index.html', kontor_index)
        kt = await kc.new_page()
        terr = []
        kt.on('pageerror', lambda e: terr.append(str(e)))
        await kt.add_init_script(tv_init(phone_page))
        await kt.goto(BASE + '/kontor/index.html')
        await kt.wait_for_function('window.Orti && window.Koppla && window.OrtiKarna && window.Holo4 && Holo4.isRunning()', timeout=30000)
        await kt.wait_for_timeout(5000)
        await kt.evaluate("Orti._sim(true)")
        for _ in range(8):
            await kt.evaluate("Orti.stop()"); await kt.wait_for_timeout(1200)
            if await kt.evaluate("OrtiKarna.state()") == 'idle': break
        st = await kt.evaluate("Search.ensure()"); rt = await kt.evaluate("Koppla.ensure()")

        pc = await br.new_context(viewport={'width': 440, 'height': 956}, device_scale_factor=2, is_mobile=True, has_touch=True, permissions=['microphone'])
        await pc.route('**/*', router)
        ph = await pc.new_page()
        perr = []
        ph.on('pageerror', lambda e: perr.append(str(e)))
        await ph.add_init_script(FAKE_SR)
        await ph.goto(phone_page + '?relay=' + urllib.parse.quote(RELAY, safe='') + '#' + st + '&r=' + rt + '&tab=orti')
        await ph.wait_for_timeout(5000)
        caps = await ph.evaluate("ORTIConnect.S.devices.map(d => ({n:d.name, orti:!!d.caps.orti, om:!!d.caps.om}))")
        rec('Mobilen ser att jobbets TV kan visa mikrofonen (caps.om från hi)', caps and caps[-1]['om'] and caps[-1]['orti'], caps)

        timeline = []
        async def tvs(): return await kt.evaluate("(function(){var d=OrtiKarna.debug(),l=document.querySelector('#orti .lamp.on');return {s:d.state,mic:d.mic,q:d.micQueue,lamp:l?l.className.split(' ')[1]:''};})()")
        rec('Före: TV:n i VILA', (await tvs())['s'] == 'idle')
        t0 = time.time()
        await ph.click('#ortiMic')
        lst, mx, seen = None, 0, 0
        for i in range(40):   # ~4 s mikrofon
            await kt.wait_for_timeout(100)
            s = await tvs(); timeline.append(s)
            if s['s'] == 'listening' and lst is None: lst = round(time.time() - t0, 2)
            mx = max(mx, s['mic']); seen = max(seen, s['q'])
        rec('Mobilens mikrofon på → TV:n LYSSNAR (fördröjning via reläet)', lst is not None and timeline[-1]['s'] == 'listening' and timeline[-1]['lamp'] == 'lyssnar', f'{lst} s')
        rec('Mikrofonens uppmätta nivå (låtsad mikrofon, AnalyserNode) kommer fram och driver kärnan', mx > 0.05, f'max {mx:.2f}')
        os.makedirs('/tmp/karna', exist_ok=True); await kt.screenshot(path='/tmp/karna/mobil-lyssnar.png')
        ok = await ph.evaluate("window.__finish('vad är klockan')")
        after = []
        for i in range(60):
            await kt.wait_for_timeout(100)
            after.append((await tvs())['s'])
        relisten = 'listening' in after[8:]
        rec('Mikrofonen av med text → TÄNKER/TALAR, aldrig tillbaka till LYSSNAR', ok and ('thinking' in after or 'speaking' in after) and not relisten, ''.join(x[0] for x in after))
        rec('Svaret talas och TV:n går tillbaka till VILA', 'speaking' in after and after[-1] in ('idle', 'speaking'), after[-1])
        for _ in range(60):
            if (await tvs())['s'] == 'idle': break
            await kt.wait_for_timeout(200)
        rec('Slut: VILA', (await tvs())['s'] == 'idle')
        # Mikrofonen på och av utan att något hördes
        await ph.click('#ortiMic'); await kt.wait_for_timeout(2500)
        a = (await tvs())['s']
        await ph.click('#ortiMic')   # stoppa
        for _ in range(30):
            await kt.wait_for_timeout(100)
            if (await tvs())['s'] == 'idle': break
        rec('Mikrofonen på och av utan ord: LYSSNAR, sedan VILA', a == 'listening' and (await tvs())['s'] == 'idle', a)
        n = sum(1 for l in open('/tmp/ntfy.log') if 'omic' in l)
        rec('Fel på sidorna', not terr and not perr, (terr + perr)[:3])
        print('omic-meddelanden i reläets logg totalt:', n)
        await br.close()
asyncio.run(main())
