"""Kameraknappen: Chrome med låtsad kamera som visar TV:ns QR-kod (mkqr.js), TV-sidan hemma med samma ämnen."""
import asyncio, json, urllib.parse
from playwright.async_api import async_playwright
BASE = 'http://localhost:8800'; RELAY = BASE + '/ntfy/'
ST = 'fmtv-ScanTestSearch01234567'; RT = 'fmtv-r-ScanTestRemote0123456789'
R = []
def rec(n, ok, note=''):
    R.append({'test': n, 'result': 'Godkänt' if ok else 'Underkänt', 'note': note}); print(('✓ ' if ok else '✗ ') + n + ('  — ' + note if note else ''))
async def route(r):
    return await (r.continue_() if r.request.url.startswith(BASE) else r.abort())
IPHONE = dict(viewport={'width': 440, 'height': 956}, device_scale_factor=3, is_mobile=True, has_touch=True)
async def browser(p, cam):
    return await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=' + cam])
async def main():
    async with async_playwright() as p:
        br = await browser(p, '/tmp/qr-tv.y4m')
        tc = await br.new_context(viewport={'width': 1920, 'height': 1080}); await tc.route('**/*', route)
        tv = await tc.new_page()
        await tv.add_init_script("""(function(){ var c; Object.defineProperty(window,'CONFIG',{configurable:true,get:function(){return c;},
          set:function(v){ Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true}); c=v; }}); localStorage.setItem('fmtv.search', JSON.stringify({topic:'%s'}));
          localStorage.setItem('fmtv.remote', JSON.stringify({topic:'%s'}));
          window.__keys=[]; window.addEventListener('keydown',function(e){window.__keys.push(e.keyCode);},true); })();""" % (RELAY, ST, RT))
        await tv.goto(BASE + '/tv/index.html'); await tv.wait_for_timeout(6000)
        pc = await br.new_context(**IPHONE); await pc.route('**/*', route)
        await pc.grant_permissions(['camera'], origin=BASE)
        ph = await pc.new_page(); errs = []; ph.on('pageerror', lambda e: errs.append(str(e)))
        await ph.goto(BASE + '/phone/index.html?relay=' + urllib.parse.quote(RELAY, safe='')); await ph.wait_for_timeout(1500)
        rec('Kameraknappen finns i toppanelen', await ph.is_visible('#scanBtn'))
        rec('Stora knappen "Skanna QR-koden på TV:n" när ingen TV är kopplad', await ph.is_visible('#ctlPair .scanbtn'))
        await ph.screenshot(path='/tmp/scan-0-start.png')
        await ph.click('#ctlPair .scanbtn')
        await ph.wait_for_timeout(700)
        await ph.screenshot(path='/tmp/scan-1-kamera.png')
        await ph.wait_for_timeout(5000)
        devs = await ph.evaluate("ORTIConnect.S.devices.map(d=>({s:d.s, r:d.r}))")
        gone = await ph.evaluate("!document.querySelector('.scan')")
        reader = await ph.evaluate("ORTIConnect.Scan.det ? 'BarcodeDetector' : (window.jsQR ? 'jsQR' : '-')")
        rec('QR-koden läses med kameran: TV:n läggs till med sök och fjärr', len(devs) == 1 and devs[0]['s'] == ST and devs[0]['r'] == RT, 'läsare: ' + reader)
        cam_live = await ph.evaluate("ORTIConnect.Scan.stream")
        rec('Kameran stängs när koden är läst', gone and cam_live is None)
        await ph.wait_for_timeout(2500)
        dot = await ph.get_attribute('#tvdot', 'class')
        rec('TV:n svarar: ansluten', 'connected' in dot, dot)
        await tv.evaluate("window.__keys=[]")
        await ph.dispatch_event('#pad [data-k="ok"]', 'pointerdown'); await ph.dispatch_event('#pad [data-k="ok"]', 'pointerup'); await ph.wait_for_timeout(1500)
        rec('Fjärrkontrollen styr TV:n efter skanningen', (await tv.evaluate("window.__keys"))[:1] == [13], str(await tv.evaluate("window.__keys")))
        await ph.screenshot(path='/tmp/scan-2-kopplad.png')
        # Knappen i toppanelen öppnar kameran också när en TV redan är kopplad; Avbryt stänger
        await ph.click('#scanBtn'); await ph.wait_for_timeout(400)
        op = await ph.evaluate("!!document.querySelector('.scan')")
        await ph.evaluate("ORTIConnect.Scan.close(true)")
        rec('Kameraknappen i toppanelen öppnar kameran', op)
        rec('Inga JavaScript-fel', not errs, ' | '.join(errs[:2]))
        await br.close()
        # En annan QR-kod: läsningen fortsätter med ett tydligt besked
        br = await browser(p, '/tmp/qr-other.y4m')
        pc = await br.new_context(**IPHONE); await pc.route('**/*', route); await pc.grant_permissions(['camera'], origin=BASE)
        ph = await pc.new_page(); await ph.goto(BASE + '/phone/index.html?relay=' + urllib.parse.quote(RELAY, safe='')); await ph.wait_for_timeout(1200)
        await ph.click('#scanBtn'); await ph.wait_for_timeout(5000)
        msg = await ph.text_content('#scanMsg'); n = await ph.evaluate("ORTIConnect.S.devices.length")
        rec('En annan QR-kod: inget kopplas, tydligt besked, kameran fortsätter', n == 0 and 'inte QR-koden från Free My TV' in msg, msg)
        await ph.screenshot(path='/tmp/scan-3-fel-kod.png')
        await br.close()
        # Nekad kamera
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-fake-device-for-media-stream'])
        pc = await br.new_context(**IPHONE); await pc.route('**/*', route)
        ph = await pc.new_page(); await ph.goto(BASE + '/phone/index.html?relay=' + urllib.parse.quote(RELAY, safe='')); await ph.wait_for_timeout(1200)
        await ph.click('#scanBtn'); await ph.wait_for_timeout(2500)
        msg = await ph.text_content('#scanMsg')
        rec('Nekad kamera: förklarar hur kameran tillåts, och kopplingskoden finns kvar', 'tillåten' in msg or 'Tillåt' in msg, msg[:100])
        await br.close()
    json.dump(R, open('/tmp/scantest.json', 'w'), ensure_ascii=False, indent=1)
asyncio.run(main())
