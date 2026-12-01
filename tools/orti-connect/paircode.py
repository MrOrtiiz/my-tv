"""Kopplingskoden: knappen Mobilen på The Frame, koden i fönstret, en ny mobil kopplas med bara koden."""
import asyncio, json, urllib.parse, sys
from playwright.async_api import async_playwright
BASE = 'http://localhost:8800'; RELAY = BASE + '/ntfy/'
R = []
def rec(n, ok, note=''):
    R.append({'test': n, 'result': 'Godkänt' if ok else 'Underkänt', 'note': note}); print(('✓ ' if ok else '✗ ') + n + ('  — ' + note if note else ''))
QRJS = open('/tmp/node_modules/qrcode-generator/qrcode.js').read()
async def route(r):
    if 'qrcode-generator' in r.request.url: return await r.fulfill(status=200, content_type='application/javascript', body=QRJS)
    return await (r.continue_() if r.request.url.startswith(BASE) else r.abort())
def tv_init(frame):
    # Som The Frame: en Tizen-modell med LS03 (tizen.systeminfo), eller CONFIG.phoneButton för att tvinga fram knappen
    return """(function(){ var c; Object.defineProperty(window,'CONFIG',{configurable:true,get:function(){return c;},
      set:function(v){ Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true}); v.phoneUrl='%s/phone/index.html'; %s c=v; }});
      window.__keys=[]; window.addEventListener('keydown',function(e){window.__keys.push(e.keyCode);},true);})();""" % (RELAY, BASE, 'v.phoneButton=true;' if frame else '')
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader'])
        tc = await br.new_context(viewport={'width':1920,'height':1080}); await tc.route('**/*', route)
        tv = await tc.new_page(); tv.on('pageerror', lambda e: print('TV', e))
        await tv.add_init_script(tv_init(True))
        await tv.add_init_script("localStorage.setItem('fmtv.prefs', JSON.stringify({look:'v4', h4night:'off', holidays:false}));")
        await tv.goto(BASE + '/tv/index.html'); await tv.wait_for_timeout(7000)
        tips = await tv.evaluate("[...document.querySelectorAll('[class*=tip], .tip, [data-tip]')].map(e=>e.textContent).filter(Boolean).slice(0,20)")
        has_btn = await tv.evaluate("document.body.innerHTML.indexOf('Mobilen') >= 0")
        rec('The Frame: knappen Mobilen finns på hemskärmen', has_btn)
        await tv.screenshot(path='/tmp/frame_home.png')
        await tv.evaluate("Koppla.open()"); await tv.wait_for_timeout(1200)
        code = (await tv.text_content('.kp-code') or '').strip()
        rec('Fönstret Mobilen visar en kopplingskod (8 tecken)', len(code) == 9 and code[4] == '-', code)
        await tv.screenshot(path='/tmp/frame_koppla.png')
        # En ny mobil utan någon parkoppling: Kontroll visar fältet för koden
        iphone = dict(viewport={'width':440,'height':956}, device_scale_factor=3, is_mobile=True, has_touch=True)
        pc = await br.new_context(**iphone); await pc.route('**/*', route)
        ph = await pc.new_page(); errs = []; ph.on('pageerror', lambda e: errs.append(str(e)))
        await ph.goto(BASE + '/phone/index.html?relay=' + urllib.parse.quote(RELAY, safe='')); await ph.wait_for_timeout(1500)
        rec('Mobilen utan TV: Kontroll visar fältet för kopplingskoden', await ph.is_visible('#ctlPair input'))
        await ph.fill('#ctlPair input', code.lower().replace('-', ' '))   # små bokstäver och mellanslag går också
        await ph.screenshot(path='/tmp/phone_code.png')
        await ph.click('#ctlPair form .btn'); await ph.wait_for_timeout(4000)
        devs = await ph.evaluate("ORTIConnect.S.devices.map(d=>({n:d.name, s:!!d.s, r:!!d.r}))")
        dot = await ph.get_attribute('#tvdot', 'class')
        rec('Koppling med koden: TV:n läggs till med sök och fjärr, ansluten', len(devs) == 1 and devs[0]['s'] and devs[0]['r'] and 'connected' in dot, json.dumps(devs, ensure_ascii=False) + ' ' + dot)
        state = await tv.text_content('.kp-state'); newcode = (await tv.text_content('.kp-code') or '').strip()
        rec('TV:n visar att mobilen är kopplad och byter kod (en kod, en gång)', 'kopplad' in state and newcode != code, state + ' / ny kod ' + newcode)
        await tv.screenshot(path='/tmp/frame_kopplad.png')
        await ph.screenshot(path='/tmp/phone_paired.png')
        await tv.evaluate("Koppla.close(); window.__keys=[]")
        for k in ['right', 'ok']:
            await ph.dispatch_event('#pad [data-k="%s"]' % k, 'pointerdown'); await ph.dispatch_event('#pad [data-k="%s"]' % k, 'pointerup'); await ph.wait_for_timeout(300)
        await ph.wait_for_timeout(1500)
        rec('Fjärrkontrollen fungerar efter koppling med kod', (await tv.evaluate("window.__keys"))[:2] == [39, 13], str(await tv.evaluate("window.__keys")))
        # Den gamla koden fungerar inte längre (fönstret stängt)
        pc2 = await br.new_context(**iphone); await pc2.route('**/*', route)
        p2 = await pc2.new_page(); await p2.goto(BASE + '/phone/index.html?relay=' + urllib.parse.quote(RELAY, safe='')); await p2.wait_for_timeout(1200)
        await p2.fill('#ctlPair input', code); await p2.click('#ctlPair form .btn'); await p2.wait_for_timeout(16500)
        note = await p2.text_content('#ctlPair .note'); n2 = await p2.evaluate("ORTIConnect.S.devices.length")
        rec('Säkerhet: en använd kod (fönstret stängt) kopplar inte', n2 == 0 and 'svarade inte' in note, note)
        await p2.fill('#ctlPair input', 'ABC-123'); await p2.click('#ctlPair form .btn'); await p2.wait_for_timeout(400)
        rec('Felskriven kod: tydligt besked', 'kopplingskod' in (await p2.text_content('#ctlPair .note')), await p2.text_content('#ctlPair .note'))
        rec('Inga JavaScript-fel i mobilen', not errs, ' | '.join(errs[:2]))
        # Utan The Frame-modell och utan phoneButton: ingen knapp (projektorn, barnens LG)
        oc = await br.new_context(viewport={'width':1920,'height':1080}); await oc.route('**/*', route)
        o = await oc.new_page(); await o.add_init_script(tv_init(False)); await o.goto(BASE + '/tv/index.html'); await o.wait_for_timeout(6000)
        rec('Andra TV:ar hemma (inte The Frame): ingen ny knapp', not await o.evaluate("document.body.innerHTML.indexOf('>Mobilen<') >= 0"))
        await br.close()
    json.dump(R, open('/tmp/paircode.json', 'w'), ensure_ascii=False, indent=1)
asyncio.run(main())
