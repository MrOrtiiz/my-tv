"""Lägenhetens bilder och ritning från Mac minin (tv/hemmet.js), som när de är borttagna ur repot: allt privat i repot svarar 404.
Kör som test.py (mockserver 8800, mockhass 8126 eller HASS=…). Startar en egen låtsad dörr med tools/hem3d/hemmet.mjs filer.
Skärmbilder i /tmp/hemstyr-shots/hemmet-*.png. DEL=plattan|okopplad|webben kör en del. KALLA=<mapp> när filerna inte finns i repot."""
import asyncio, http.server, json, os, re, shutil, subprocess, sys, tempfile, threading
HAR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HAR, '..', 'office')); sys.argv = sys.argv[:1]
import test as T
from playwright.async_api import async_playwright
R = []
def rec(n, ok, note=''):
    R.append(bool(ok)); print(('✓ ' if ok else '✗ ') + n + ('  — ' + str(note)[:260] if note != '' else ''), flush=True)
B = 'oc_' + 'p' * 43
PRIV = re.compile(r'/tv/(hus3d-modell\.js|hem3d/(hus-data\.js|inred-data\.js|inred/|dag\.|kvall\.|skugga|l-|n-))')

class Dorr:
    """Som orti-core src/porten.js: /hemmet/<fil>, 401 utan rätt biljett, CORS."""
    def __init__(self, mapp):
        d = self; self.mapp = mapp; self.pa = True; self.log = []
        class S(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a): pass
            def huvud(self, kod, typ='text/plain', n=0):
                self.send_response(kod)
                for k, v in (('access-control-allow-origin', '*'), ('access-control-allow-headers', 'authorization'), ('content-type', typ), ('cache-control', 'no-store'), ('content-length', str(n))): self.send_header(k, v)
                self.end_headers()
            def do_OPTIONS(self): self.huvud(204)
            def do_GET(self):
                if not d.pa: self.connection.close(); return
                f = self.path[len('/hemmet/'):]; d.log.append(f)
                if self.headers.get('authorization') != 'Bearer ' + B: self.huvud(401); return
                try: b = open(os.path.join(d.mapp, f), 'rb').read()
                except OSError: self.huvud(404); return
                self.huvud(200, 'application/json' if f.endswith('json') else 'image/webp', len(b)); self.wfile.write(b)
        self.s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), S); self.url = 'http://127.0.0.1:%d' % self.s.server_port
        threading.Thread(target=self.s.serve_forever, daemon=True).start()

async def sida(br, lagring, webb=False):
    ctx = await br.new_context(viewport={'width': 1920, 'height': 1200}, has_touch=True); repo = []
    await ctx.route('**/*', T.router); await ctx.route('http://127.0.0.1:*/**', lambda r: r.continue_())
    async def priv(route): repo.append(route.request.url); await route.fulfill(status=404, body='')
    await ctx.route(PRIV, priv)
    async def idx(route):
        r = await route.fetch(); b = await r.text()
        await route.fulfill(response=r, body=b.replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/padda.js"></script>'))
    await ctx.route('**/tv/index.html', idx)
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    prefs = {'hass.url': 'http://localhost:' + os.environ.get('HASS', '8126'), 'hass.token': 'test', 'saverAfter': 2, 'holoQuality': 'lite'}
    f = {'padda.init': '1', 'padda.v5lite': '1', 'padda.uggla': '1', 'padda.fish': '1', 'fmtv.prefs': json.dumps(prefs), **lagring}
    await pg.add_init_script("if(!localStorage.getItem('x')){localStorage.setItem('x','1');var f=%s;for(var k in f)localStorage.setItem(k,f[k]);}" % json.dumps(f) + ('window.WEBB={flik:"paddan"};' if webb else ''))
    await oppna(pg)
    return ctx, pg, repo, errs
async def oppna(pg, ladda=True):
    if ladda: await pg.goto(T.BASE + '/tv/index.html', wait_until='domcontentloaded')
    await pg.wait_for_function('window.HemStyr && window.Hass && HemStyr.isOpen()', timeout=60000)
    await pg.evaluate("Hass.reconnect(); Hass.start()")
SYNS = "!!document.querySelector('.h3-duk.fram') && (function(){var c=document.querySelector('.h3-duk.fram');var d=c.getContext('2d').getImageData(690,560,1,1).data;return d[3]>200})()"
async def syns(pg, ms=20000):
    try: await pg.wait_for_function(SYNS, timeout=ms); return True
    except Exception: return False
KOPPLAD = lambda d: {'fmtv.hjarnan': json.dumps({'url': d.url, 'biljett': B, 'nycklar': [], 'filer': ['hemmet']})}

async def plattan(br, hela):
    # en kortare lista (hela möbelkatalogen tar minuter att spara i ett test)
    mapp = tempfile.mkdtemp() + '/m'; shutil.copytree(hela, mapp); l = json.load(open(mapp + '/lista.json'))
    D = json.load(open(mapp + '/inred-data.json')); start = [json.dumps(x) for x in D['start']]
    onodiga = [k for k, m in D['mobler'].items() if m.get('g') != 'Soffor' and not any('"%s"' % k in x for x in start)]
    l['filer'] = {k: v for k, v in l['filer'].items() if not any(re.match(r'inred/%s-(d|k|z)\.' % re.escape(o), k) for o in onodiga)}
    print('  kort lista:', len(l['filer'])); json.dump(l, open(mapp + '/lista.json', 'w')); d = Dorr(mapp); ctx, pg, repo, errs = await sida(br, KOPPLAD(d)); ev = pg.evaluate
    rec('Paddan: lägenheten kommer från Mac minin', await syns(pg)); await pg.screenshot(path='/tmp/hemstyr-shots/hemmet-paddan.png')
    rec('Paddan: skuggan också', 'skugga.webp' in d.log and await ev("/blob:/.test(getComputedStyle(document.querySelector('.h3-hus'),':before').backgroundImage)"))
    await ev("Hem3D.snurra(1)"); await pg.wait_for_timeout(2500); rec('Paddan: går att snurra', await ev("Hem3D.sida()") == 1 and await syns(pg)); await ev("Hem3D.snurra(-1)"); await pg.wait_for_timeout(2000)
    hus = await pg.locator('.h3-hus').bounding_box(); await pg.touchscreen.tap(hus['x'] + 280 / 1380 * hus['width'], hus['y'] + 640 / 1136 * hus['height']); await pg.wait_for_timeout(1500)
    await ev("[].filter.call(document.querySelectorAll('.h3-scen,.h3-knapp,[role=button]'),function(e){return /Inred rummet/.test(e.textContent)})[0].click()"); await pg.wait_for_timeout(1500)
    await ev("[].filter.call(document.querySelectorAll('.s3-kallor .h3-scen'),function(e){return e.textContent==='Soffor'})[0].click()"); await pg.wait_for_timeout(2500)
    rec('Paddan: möblerna i katalogen syns', await ev("(function(){var b=document.querySelectorAll('.s3-mbild div');return b.length>2&&[].every.call(b,function(e){return /blob:/.test(e.style.backgroundImage)})})()")); await pg.screenshot(path='/tmp/hemstyr-shots/hemmet-inred.png')
    await ev("Hem3D.stang()"); await ev("Hemmet.kolla()")
    try: await pg.wait_for_function("!Hemmet.status().hamtar", timeout=150000)
    except Exception: pass
    n = await ev("new Promise(function(r){var q=indexedDB.open('orti-hemmet');q.onsuccess=function(){var a=q.result.transaction('f').objectStore('f').count();a.onsuccess=function(){r(a.result)}}})")
    tot = len(json.load(open(mapp + '/lista.json'))['filer']); rec('Paddan: allt sparas på plattan', n == tot + 1, '%s av %s' % (n - 1, tot))
    rec('Paddan: inget privat hämtas från GitHub', not repo, repo[:3])
    d.pa = False; d.log.clear(); await pg.reload(wait_until='domcontentloaded'); await oppna(pg, False)
    rec('Mac minin av: lägenheten syns ändå', await syns(pg)); rec('Mac minin av: inget privat från GitHub', not repo, repo[:3])
    # ny version: en ändrad bild
    ny = tempfile.mkdtemp() + '/m'; shutil.copytree(mapp, ny); l = json.load(open(ny + '/lista.json')); shutil.copy(ny + '/kvall.webp', ny + '/dag.webp'); l['filer']['dag.webp'] = 'f' * 16; l['version'] = 'ny'; json.dump(l, open(ny + '/lista.json', 'w'))
    d.mapp = ny; d.pa = True; d.log.clear(); await ev("new Promise(function(r){Hemmet.prova(r)})"); await pg.wait_for_timeout(3000)
    rec('Ny version: bara det som ändrats hämtas', sorted(set(d.log)) == ['dag.webp', 'lista.json'] and await ev("Hemmet.status().ny") == 'ny', [d.log[:5], await ev("Hemmet.status()")])
    rec('Paddan: inga fel i koden', not errs, errs[:3]); await ctx.close()

async def okopplad(br, mapp):
    ctx, pg, repo, errs = await sida(br, {}); await pg.wait_for_timeout(5000)
    t = await pg.evaluate("(document.querySelector('.hs-hemmet')||{}).textContent||''"); rec('Utan koppling: säger vad som saknas', 'inte kopplad' in t, t)
    rec('Utan koppling: rutorna fungerar', await pg.evaluate("document.querySelectorAll('.hs-tile').length") > 3); await pg.screenshot(path='/tmp/hemstyr-shots/hemmet-okopplad.png')
    d = Dorr(mapp); fel = await pg.evaluate("c=>new Promise(function(r){Hjarnan.connect(c,function(ok,t){r([ok,t])})})", {'url': d.url, 'biljett': 'oc_' + 'x' * 43, 'nycklar': [], 'filer': ['hemmet']}); rec('Fel biljett: tydligt svar', not fel[0] and 'känner inte igen' in fel[1], fel)
    ok = await pg.evaluate("c=>new Promise(function(r){Hjarnan.connect(c,function(ok,t){r([ok,t])})})", {'url': d.url, 'biljett': B, 'nycklar': [], 'filer': ['hemmet']}); rec('Koppla hjärnan på Paddan', ok[0], ok)
    await pg.reload(wait_until='domcontentloaded'); await oppna(pg, False); rec('Lägenheten syns efter kopplingen', await syns(pg)); rec('Okopplad: inga fel i koden', not errs, errs[:3]); await ctx.close()

async def webben(br, mapp):
    d = Dorr(mapp); u = 'https://hjarnan.test'
    ctx = None
    async def tail(route):
        r = await route.fetch(url=route.request.url.replace(u, d.url)); await route.fulfill(response=r)
    ctx, pg, repo, errs = await sida(br, {}, True); await ctx.route(u + '/**', tail)
    await pg.evaluate("c=>localStorage.setItem('webb.hjarnan',c)", json.dumps({'url': u, 'biljett': B, 'nycklar': ['tmdb']})); await pg.reload(wait_until='domcontentloaded'); await oppna(pg, False)
    rec('Webben: lägenheten syns med webbens biljett', await syns(pg)); rec('Webben: inget sparas i webbläsaren', not await pg.evaluate("Hemmet.status().sparas") and not await pg.evaluate("indexedDB.databases().then(function(d){return d.some(function(x){return x.name==='orti-hemmet'})})"))
    await pg.evaluate("Hem3D.stang();HemStyr.stil&&0"); rec('Webben: inga fel i koden', not errs, errs[:3]); await ctx.close()

async def main():
    mapp = tempfile.mkdtemp() + '/hemmet'
    subprocess.run(['node', HAR + '/hemmet.mjs', os.environ.get('KALLA', HAR + '/../../tv/hem3d'), mapp], check=True)
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessRespectPreflightResults'])
        for r in await asyncio.gather(*[f(br, mapp) for f in (plattan, okopplad, webben) if os.environ.get('DEL', f.__name__) == f.__name__], return_exceptions=True):
            if isinstance(r, Exception): rec('testet stannade', False, repr(r))
        await br.close()
    print('%d av %d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
if __name__ == '__main__': asyncio.run(main())
