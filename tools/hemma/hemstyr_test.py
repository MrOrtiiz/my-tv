"""O.R.T.I. Hem på Paddan (tv/hemstyr.js): rutorna, symbolen som slår av och på, enheternas kort (TV med fjärrkontroll,
volym och källor, lampans ljusstyrka, dammsugarens sugstyrka) och O.R.T.I.-fältet, mot den låtsade Home Assistant.

Kör från repots rot:
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/hemma/mockhass.py 8124 &      # startas om före varje körning (lägena ändras av testet)
    python3 tools/hemma/hemstyr_test.py
Skärmbilder i /tmp/hemstyr-shots/."""
import asyncio, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'office')); sys.argv = sys.argv[:1]
import test as T
from playwright.async_api import async_playwright
R=[]
def rec(n, ok, note=''):
    R.append(ok); print(('✓ ' if ok else '✗ ')+n+('  — '+str(note)[:200] if note else ''))
async def main():
    os.makedirs('/tmp/hemstyr-shots', exist_ok=True)
    async with async_playwright() as p:
        # Sidan hämtas via route (padda.js läggs in), så Chrome räknar den som publik: hemnätets kontroll stängs av här.
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessRespectPreflightResults'])
        ctx = await br.new_context(viewport={'width': 1920, 'height': 1080}, has_touch=True)
        await ctx.route('**/*', T.router)
        async def idx(route):
            r = await route.fetch(); b = await r.text()
            b = b.replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/padda.js"></script>')
            await route.fulfill(response=r, body=b)
        await ctx.route('**/tv/index.html', idx)
        pg = await ctx.new_page(); errs=[]
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script("if(!localStorage.getItem('x')){localStorage.setItem('x','1');localStorage.setItem('fmtv.prefs', JSON.stringify({'hass.url':'http://localhost:8124','hass.token':'test'}));}")
        await pg.goto(T.BASE + '/tv/index.html', wait_until='domcontentloaded')
        await pg.wait_for_function('window.HemStyr && window.Hass', timeout=40000)
        await pg.wait_for_timeout(6000)
        ev = pg.evaluate
        if not await ev("HemStyr.isOpen()"): await ev("HemStyr.open()")
        await ev("HemStyr.vila(false)")   # plattan startar i vila (vila_test.py); här testas rutorna
        await ev("Hass.reconnect(); Hass.start()")
        await pg.wait_for_timeout(2500)
        tiles = await ev("[].map.call(document.querySelectorAll('#hemstyr .hs-tile'),function(t){return t.querySelector('.hs-name').textContent+(/ on/.test(t.className)?'*':'')})")
        rec('Rutorna (lås, larm och garage saknas)', 'The Frame*' in tiles and not any('Ytterdörr' in x or 'Garage' in x or 'Larm' in x for x in tiles), tiles)
        await pg.wait_for_timeout(2500)
        wx = await ev("(document.querySelector('#hemstyr .hs-wx')||{}).textContent||''")
        rec('Vädret överst (SMHI, prognos)', 'SMHI' in wx and '°' in wx, wx[:80])
        cal = await ev("[].map.call(document.querySelectorAll('#hemstyr .hs-ev'),function(e){return e.textContent})")
        rec('Kalendern i dag och i morgon', any('Fotbollsträning' in c for c in cal) and any('Stinas utflykt' in c for c in cal), cal)
        ppl = await ev("[].map.call(document.querySelectorAll('#hemstyr .k-person .hs-name'),function(e){return e.textContent})")
        rec('Hemma: personerna', len(ppl) == 3, ppl)
        chips = await ev("[].map.call(document.querySelectorAll('#hemstyr .hs-chip'),function(t){return t.textContent})")
        rec('Raden överst', len(chips) >= 2, chips)
        await pg.screenshot(path='/tmp/hemstyr-shots/hem1.png')
        # quick toggle via icon
        await ev("[].filter.call(document.querySelectorAll('#hemstyr .hs-tile'),function(t){return t.querySelector('.hs-name').textContent==='Altanen'})[0].querySelector('.hs-ic').click()")
        await pg.wait_for_timeout(1600)
        rec('Symbolen tänder Altanen', await ev("Hass.state('light.altan').state")=='on')
        # TV card
        await ev("[].filter.call(document.querySelectorAll('#hemstyr .hs-tile'),function(t){return t.querySelector('.hs-name').textContent==='The Frame'})[0].click()")
        await pg.wait_for_timeout(600)
        rec('TV-kortet öppnas', await ev("HemStyr._sheetId()")=='media_player.the_frame')
        rec('Fjärrkontrollen visas', await ev("!!document.querySelector('#hemstyr .hs-pad')"))
        await pg.screenshot(path='/tmp/hemstyr-shots/hem-tv.png')
        await pg.tap('#hemstyr .hs-dir.up'); await pg.tap('#hemstyr .hs-ok'); await pg.wait_for_timeout(300)
        await ev("[].filter.call(document.querySelectorAll('#hemstyr .hs-pill'),function(p){return p.textContent==='Netflix'})[0].click()")
        await pg.wait_for_timeout(1600)
        rec('Källa Netflix', await ev("Hass.state('media_player.the_frame').attributes.source")=='Netflix')
        box = await pg.locator('#hemstyr .hs-slider.h').bounding_box()
        await pg.mouse.move(box['x']+10, box['y']+30); await pg.mouse.down(); await pg.mouse.move(box['x']+box['width']*0.5, box['y']+30, steps=5); await pg.mouse.up()
        await pg.wait_for_timeout(1600)
        rec('Volymen dras till ~50 %', abs(await ev("Hass.state('media_player.the_frame').attributes.volume_level")-0.5) < 0.05, await ev("Hass.state('media_player.the_frame').attributes.volume_level"))
        await pg.screenshot(path='/tmp/hemstyr-shots/hem-tv2.png')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        rec('Tillbaka stänger kortet', await ev("HemStyr._sheetId()")=='' and await ev("HemStyr.isOpen()"))
        await ev("HemStyr._sheet('light.vardagsrum')"); await pg.wait_for_timeout(500)
        await pg.screenshot(path='/tmp/hemstyr-shots/hem-light.png')
        box = await pg.locator('#hemstyr .hs-slider.v').bounding_box()
        await pg.mouse.move(box['x']+90, box['y']+box['height']-5); await pg.mouse.down(); await pg.mouse.move(box['x']+90, box['y']+box['height']*0.7, steps=5); await pg.mouse.up()
        await pg.wait_for_timeout(1600)
        rec('Ljusstyrkan dras till ~30 %', abs(await ev("Math.round(Hass.state('light.vardagsrum').attributes.brightness/2.55)")-30) <= 3, await ev("Hass.state('light.vardagsrum').attributes.brightness"))
        await ev("HemStyr._sheet('vacuum.roborock')"); await pg.wait_for_timeout(500)
        await ev("[].filter.call(document.querySelectorAll('#hemstyr .hs-pill'),function(p){return p.textContent==='turbo'})[0].click()")
        await pg.wait_for_timeout(1600)
        rec('Sugstyrka turbo', await ev("Hass.state('vacuum.roborock').attributes.fan_speed")=='turbo')
        await pg.screenshot(path='/tmp/hemstyr-shots/hem-vac.png')
        await pg.keyboard.press('Escape')
        await ev("document.querySelector('#hemstyr .hs-input').value='logg'"); await ev("document.querySelector('#hemstyr .hs-send').click()")
        await pg.wait_for_timeout(1200)
        log = await ev("[].map.call(document.querySelectorAll('#hemstyr .hs-msg'),function(m){return m.textContent}).pop()")
        rec('Fjärrkontrollen skickade KEY_UP och KEY_ENTER', log=='KEY_UP,KEY_ENTER', log)
        rec('Inga JavaScript-fel', not errs, errs)
        print('%d/%d' % (sum(R), len(R)))
        await br.close()
    sys.exit(0 if all(R) else 1)
asyncio.run(main())
