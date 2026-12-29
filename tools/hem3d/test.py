"""Stilen Ljus 3D på den riktiga sidan (tv/index.html + android/padda.js) mot den låtsade Home Assistant.
Kör som tools/hemma/vila_test.py (mockserver 8800, mockhass 8124). Skärmbilder i /tmp/hemstyr-shots/ (hem3d-*.png)."""
import asyncio, os, sys, json
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'office')); sys.argv = sys.argv[:1]
import test as T
from playwright.async_api import async_playwright
R = []
def rec(n, ok, note=''):
    R.append(ok); print(('✓ ' if ok else '✗ ') + n + ('  — ' + str(note)[:200] if note else ''))

async def run(p, quality):
    br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessRespectPreflightResults'])
    ctx = await br.new_context(viewport={'width': 1920, 'height': 1200}, has_touch=True)
    await ctx.route('**/*', T.router)
    async def idx(route):
        r = await route.fetch(); b = await r.text()
        b = b.replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/padda.js"></script>')
        await route.fulfill(response=r, body=b)
    await ctx.route('**/tv/index.html', idx)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    prefs = {'hass.url': 'http://localhost:8124', 'hass.token': 'test', 'saverAfter': 2}
    flags = {'padda.init': '1', 'padda.v5lite': '1', 'padda.uggla': '1', 'padda.fish': '1'}
    if quality == 'lite': prefs['holoQuality'] = 'lite'
    await pg.add_init_script("if(!localStorage.getItem('x')){localStorage.setItem('x','1');localStorage.setItem('fmtv.prefs', %s);var f=%s;for(var k in f)localStorage.setItem(k,f[k]);}" % (json.dumps(json.dumps(prefs)), json.dumps(flags)))
    await pg.goto(T.BASE + '/tv/index.html', wait_until='domcontentloaded')
    await pg.wait_for_function('window.HemStyr && window.Hass && HemStyr.isOpen()', timeout=60000)
    ev = pg.evaluate
    await ev("Hass.reconnect(); Hass.start()")
    await pg.wait_for_timeout(4500)
    async def bild(n): await pg.screenshot(path='/tmp/hemstyr-shots/hem3d-%s.png' % n)
    async def rad(n): await ev("n=>[].filter.call(document.querySelectorAll('.h3-radk'),function(e){return e.textContent===n})[0].click()", n); await pg.wait_for_timeout(900)
    rec('stilen väljs en gång av padda.js', await ev("HemStyr.stil()") == 'hem3d')
    rec('plattan startar i vila, lägenheten dold', await ev("HemStyr.vila()"))
    await pg.touchscreen.tap(400, 900); await pg.wait_for_timeout(2500)
    rec('ett tryck väcker och visar lägenheten', await ev("!!document.querySelector('.h3-duk.fram') && document.querySelector('.h3').offsetHeight > 1000"))
    await bild('hem')
    rec('sidan visas även utan områden i Home Assistant', await ev("document.querySelectorAll('.h3-radk').length") > 5)
    fore = await ev("/ljus/.test(document.getElementById('hemstyr').className)"); await ev("document.querySelector('.h3-lage').click()"); await pg.wait_for_timeout(1200); await bild('andra-laget')
    efter = await ev("/ljus/.test(document.getElementById('hemstyr').className)"); rec('sol/måne-knappen byter mellan ljust och mörkt', fore != efter and await ev("HemStyr.lage()") in ('ljust', 'morkt'))
    kl = []
    for l in ('ljust', 'morkt', 'natt'):
        await ev("HemStyr.lage('%s')" % l); await pg.wait_for_timeout(900); await bild('lage-' + l)
        kl.append(await ev("[/st-ljus/.test(document.getElementById('hemstyr').className), /st-mork/.test(document.getElementById('hemstyr').className), document.querySelector('.h3').className.indexOf('mork') > 0]"))
    rec('ljust, mörkt och natt är tre olika utseenden', kl == [[True, False, False], [False, True, True], [False, False, False]], str(kl))
    rec('automatiskt följer solen igen', await ev("HemStyr.lage('auto')") == 'auto' and await ev("/ljus/.test(document.getElementById('hemstyr').className)") == fore)
    hus = await pg.locator('.h3-hus').bounding_box(); await pg.touchscreen.tap(hus['x'] + 280 / 1380 * hus['width'], hus['y'] + 640 / 1136 * hus['height']); await pg.wait_for_timeout(1500); await bild('rum')
    rec('ett tryck på ett rum förstorar det och öppnar dess ruta', await ev("/s3-rum/.test(document.querySelector('.h3').className) && !!document.querySelector('.h3-hus.nara') && !!document.querySelector('.s3-vy .s3-lista')"), await ev("document.querySelector('.h3-halsning').textContent"))
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(700); rec('Tillbaka visar hela lägenheten', await ev("!/s3/.test(document.querySelector('.h3').className) && !document.querySelector('.h3-hus.nara') && HemStyr.isOpen()"))
    await rad('Ljus'); await bild('ljus')
    n = await ev("document.querySelectorAll('.s3-reg').length"); rec('ljussidan har reglage', n > 0, n)
    fore = await ev("Hass.state('light.vardagsrum').state")
    b = await pg.locator('.s3-reg').first.bounding_box(); await pg.touchscreen.tap(b['x'] + 60, b['y'] + 50); await pg.wait_for_timeout(2000)
    efter = await ev("Hass.state('light.vardagsrum').state"); rec('ett tryck på reglaget ändrar en lampa (en gång)', fore == 'on' and efter == 'off', '%s -> %s' % (fore, efter))
    await rad('Musik'); await bild('musik'); rec('musiksidan', await ev("!!document.querySelector('.s3-spelar .s3-titel')"))
    await rad('Städa'); await bild('stada')
    lage = "Hass.state('vacuum.roborock').state"; fore = await ev(lage)
    await ev("document.querySelector('.s3-rund.stor').click()"); await pg.wait_for_timeout(2000); efter = await ev(lage)
    rec('dammsugarens knapp byter läge', fore != efter, '%s -> %s' % (fore, efter))
    await rad('Kalender'); await bild('kalender'); await rad('Hem')
    rec('Hem går tillbaka', await ev("!document.querySelector('.h3').className.match(/s3/) && !document.querySelector('.hs-sheet.on')"))
    await ev("document.querySelector('.h3-vader').click()"); await pg.wait_for_timeout(2500); await bild('vader'); rec('vädret', await ev("Hem3D.oppet()") == 'vader')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(600); rec('Tillbaka stänger vädret', await ev("Hem3D.oppet()") == '' and await ev("HemStyr.isOpen()"))
    await pg.touchscreen.tap(103, 95); await pg.wait_for_timeout(1500); rec('ugglan blir ett hologram', await ev("Hem3D.oppet()") == 'holo')
    await ev("document.querySelectorAll('.o3-pk')[0].click()"); await pg.wait_for_timeout(3000); await bild('uggla')
    t = await ev("(document.querySelector('.o3-orti .o3-text')||{}).textContent"); rec('ugglan svarar', bool(t) and t != '…', t)
    await ev("HemStyr.vila(true)"); await pg.wait_for_timeout(600); rec('vilan stänger hologrammet', await ev("Hem3D.oppet()") == ''); await bild('vila')
    rec('inga JavaScript-fel', not errs, errs)
    await br.close()

async def main():
    async with async_playwright() as p: await run(p, 'lite')
    print('%d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
asyncio.run(main())
