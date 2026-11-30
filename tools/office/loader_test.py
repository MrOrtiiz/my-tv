"""Laddaren på jobbets TV (android/index.html, PROFILE kontor): kodkanal och säkerhetsnät, i Chrome mot låtsat GitHub
och jsDelivr. Kör: python3 tools/office/loader_test.py"""
import asyncio, http.server, threading, os, sys, json, functools
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRV = '/tmp/loadertest'
os.makedirs(SRV, exist_ok=True)
src = open(os.path.join(ROOT, 'android', 'index.html'), encoding='utf-8').read()
open(os.path.join(SRV, 'index.html'), 'w', encoding='utf-8').write(src.replace("var PROFILE = 'kompis';", "var PROFILE = 'kontor';"))
os.makedirs(os.path.join(SRV, 'app'), exist_ok=True)
open(os.path.join(SRV, 'app', 'index.html'), 'w').write('<html><body>INBYGGD</body></html>')

A, B, S = 'a' * 40, 'b' * 40, 'c' * 40
REFS = {'main': A, 'orti-office': B, 'kontor-saker': S}
GOODPAGE = '<html><head></head><body><div id="clock"></div><script src="home.js"></script><script>window.Prefs={};document.title="OK-%s"</script></body></html>'
BADPAGE = '<html><head></head><body><script src="home.js"></script><script>document.title="TRASIG-%s"</script></body></html>'
broken = set()
R = []

def rec(name, ok, note=''):
    R.append(ok)
    print(('✓ ' if ok else '✗ ') + name + ('  — ' + note if note else ''))

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=SRV, **k)
    def log_message(self, *a): pass

async def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8811), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context()
        main_sha = {'v': A}

        async def route(r):
            u = r.request.url
            if u.startswith('http://127.0.0.1'):
                return await r.continue_()
            if 'api.github.com' in u:
                ref = u.rsplit('/', 1)[1]
                sha = main_sha['v'] if ref == 'main' else REFS.get(ref)
                return await r.fulfill(status=200 if sha else 404, body=sha or 'nej')
            if 'cdn.jsdelivr.net' in u:
                sha = u.split('@')[1].split('/')[0]
                if u.endswith('kontor/index.html'):
                    body = (BADPAGE if sha in broken else GOODPAGE) % sha[:1]
                    return await r.fulfill(status=200, content_type='text/html', body=body)
                return await r.fulfill(status=200, body='')
            return await r.abort()
        await ctx.route('**/*', route)
        page = await ctx.new_page()
        await page.clock.install()

        async def start():
            await page.goto('http://127.0.0.1:8811/index.html')
            # Laddarens egen titel (Free My TV) räknas inte: vänta tills en version är inskriven
            await page.wait_for_function("/^(OK|TRASIG)-/.test(document.title) || (document.body && document.body.textContent === 'INBYGGD')", timeout=8000)
            return await page.title()

        async def ls(k):
            return await page.evaluate('k => localStorage.getItem(k)', k)

        t = await start()
        rec('Vanlig start läser main', t == 'OK-a', t)
        await page.clock.fast_forward(31000)
        rec('Fungerande version sparas efter 30 s', await ls('fmtv.good') == A)
        badge = await page.evaluate('!!document.getElementById("fmtv-channel")')
        rec('Ingen märkning på main', not badge)

        # Testkanalen
        await page.evaluate('localStorage.setItem("fmtv.channel","orti-office")')
        t = await start()
        badge = await page.evaluate('(document.getElementById("fmtv-channel")||{}).textContent||""')
        rec('Testkanal läser orti-office', t == 'OK-b', t)
        rec('Testkanalen är märkt', badge.startswith('TEST'), badge)
        await page.evaluate('localStorage.setItem("fmtv.channel","finns-inte")')
        t = await start()
        rec('Okänd gren: tillbaka till main', t == 'OK-a', t)
        await page.evaluate('localStorage.removeItem("fmtv.channel")')
        await page.clock.fast_forward(31000)

        # Ny main som inte startar: tre försök, sedan senast fungerande
        main_sha['v'] = B; broken.add(B)
        titles = [await start() for _ in range(3)]
        rec('Trasig version provas tre gånger', titles == ['TRASIG-b'] * 3, str(titles))
        t = await start()
        badge = await page.evaluate('(document.getElementById("fmtv-channel")||{}).textContent||""')
        rec('Fjärde starten: senast fungerande (main a)', t == 'OK-a', t)
        rec('Märkt som säker version', badge.startswith('SÄKER VERSION'), badge)
        await page.clock.fast_forward(31000)
        t = await start()
        rec('Trasiga versionen provas inte igen', t == 'OK-a', t)
        loader = await page.evaluate('JSON.stringify(window.FMTV_LOADER)')
        rec('FMTV_LOADER säger fallback', json.loads(loader).get('fallback') is True, loader)

        # En nyare commit provas av sig själv
        main_sha['v'] = S
        t = await start()
        rec('Nyare commit provas igen', t == 'OK-c', t)

        # Sparad version via adb-extra (intentData)
        await page.add_init_script('window.FMTVAndroid={intentData:function(){var d=window.__ref;window.__ref=null;return JSON.stringify(d?{ref:d}:{});}};')
        await page.add_init_script('if(!sessionStorage.getItem("x")){window.__ref="kontor-saker";sessionStorage.setItem("x","1");}')
        t = await start()
        rec('adb --es ref kontor-saker', t == 'OK-c' and await ls('fmtv.channel') == 'kontor-saker', t + ' ' + str(await ls('fmtv.channel')))
        await b.close()
    srv.shutdown()
    print('%d/%d godkända' % (sum(R), len(R)))
    sys.exit(0 if all(R) else 1)

asyncio.run(main())
