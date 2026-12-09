"""Ugglan hemma (tv/uggla.js, docs/uggla.md): valet Kärnan/Ugglan i Kontrollrum v5, ugglan i mitten, atomen bara dold,
inga simulerade lägen (hemma finns ingen röst: Redo), dold bakom skärmsläckare, och med ett färgtema.

Kör från repots rot, med testservern igång:
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/hemma/uggla_test.py [/tmp/uggla-hemma]
"""
import asyncio, os, sys, json
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/uggla-hemma'
sys.argv = sys.argv[:1]
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'office'))
import test as T
from playwright.async_api import async_playwright

R, ERR = [], []
def rec(name, ok, note=''):
    R.append(bool(ok)); print(('✓ ' if ok else '✗ ') + name + ('  — ' + str(note)[:220] if note else ''), flush=True)

ST = "OrtiUgglaLage._state()"
VIS = "getComputedStyle(document.querySelector('#h4atom .a5-wrap')).visibility"

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader'])
        ctx = await br.new_context(viewport={'width': 1920, 'height': 1080}, timezone_id='Europe/Stockholm', locale='sv-SE')
        await ctx.route('**/*', T.router)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: ERR.append(str(e)))
        await pg.add_init_script("if(!localStorage.getItem('fmtv.prefs'))localStorage.setItem('fmtv.prefs', JSON.stringify({look: 'v5', saverAfter: 99999}));")
        await pg.clock.install(time=T.at(20, 30) / 1000); await pg.clock.resume()
        await pg.goto(T.BASE + '/tv/index.html', wait_until='domcontentloaded')
        await pg.wait_for_function('window.Holo4 && Holo4.isRunning() && window.OrtiUgglaLage', timeout=30000)
        await pg.wait_for_timeout(7000)
        ev = pg.evaluate
        s = await ev(ST)
        rec('Standard: Kärnan, atomen syns, ingen uggla skapas', s['visas'] == 'karna' and not s['mitt'] and not s['shown'] and await ev(VIS) == 'visible'
            and await ev("!document.getElementById('ugglaplats')"), s)
        rows = await ev("OrtiUgglaLage.settingRows().map(function(r){return r.label+'='+r.value})")
        rec('Inställningsraden Assistenten finns (Kärnan)', rows[0] == 'Assistenten=Kärnan', rows)
        rec('Färgraderna: en per läge med standardfärgerna', rows[1:] == ['Färg: Redo=Cyan', 'Färg: Lyssnar=Blå', 'Färg: Tänker=Isvit',
            'Färg: Pratar=Bärnsten', 'Färg: Musik=Violett', 'Färg: Fel upptäckt=Röd-orange', 'Färg: Klart=Grön'], rows)
        await ev("OrtiUgglaLage.settingRows()[0].step(1)")
        await pg.wait_for_timeout(1500)
        s = await ev(ST); await pg.screenshot(path=f'{OUT}/1-ugglan.png')
        geo = await ev("""(function(){var u=document.querySelector('#ugglaplats canvas').getBoundingClientRect(), a=document.getElementById('h4atom').getBoundingClientRect();
          return {du:Math.round(u.left+u.width/2-(a.left+a.width/2)), dv:Math.round(u.top+u.height*0.483-(a.top+a.height/2)),
                  hud:getComputedStyle(document.querySelector('#h4atom .a5-hud')).visibility};})()""")
        rec('Ugglan: i mitten i stället för atomen (atomen dold, HUD-ringen kvar), visar Redo', s['visas'] == 'uggla' and s['mitt'] and s['shown'] and s['running']
            and s['state'] == 'redo' and await ev(VIS) == 'hidden' and geo['hud'] == 'visible' and abs(geo['du']) < 6 and abs(geo['dv']) < 10, [s, geo])
        c0 = await ev("OrtiUgglaLage.ringColor()")
        await ev("OrtiUgglaLage.settingRows()[1].step(-1)")   # Redo: Cyan -> Rosa
        await pg.wait_for_timeout(1200)
        c1 = await ev("OrtiUgglaLage.ringColor()"); r1 = await ev("OrtiUgglaLage.settingRows()[1].value")
        rec('Egen färg för Redo: ringen byter till den valda (Rosa)', c0 == '112, 223, 251' and all(abs(int(a) - b) <= 12 for a, b in zip(c1.split(', '), [255, 122, 180])) and r1 == 'Rosa', [c0, c1, r1])
        await ev("Prefs.set('orti.farg.redo', 'cyan')")
        await pg.wait_for_timeout(3000)
        rec('Hemma: inga påhittade lägen (fortfarande Redo efter 3 s)', (await ev(ST))['state'] == 'redo')
        await ev("document.getElementById('saver').classList.add('on')"); await pg.wait_for_timeout(400)
        s = await ev(ST)
        rec('Skärmsläckaren syns: ugglan tonas ned och ritar inte', not s['shown'] and not s['running'], s)
        await ev("document.getElementById('saver').classList.remove('on')"); await pg.wait_for_timeout(400)
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_function('window.Holo4 && Holo4.isRunning() && window.OrtiUgglaLage', timeout=30000)
        await pg.wait_for_timeout(5000)
        s = await ev(ST)
        rec('Valet sparas efter omstart', s['visas'] == 'uggla' and s['mitt'] and s['shown'], s)
        await ev("OrtiUgglaLage.settingRows()[0].step(1)"); await pg.wait_for_timeout(800)
        s = await ev(ST)
        rec('Tillbaka till Kärnan: atomen syns igen, ugglan dold', s['visas'] == 'karna' and not s['shown'] and await ev(VIS) == 'visible', s)
        print('fel på sidan:', ERR[:3])
        rec('Inga JavaScript-fel', not ERR, ERR[:3])
        await br.close()
        print('%d av %d godkända' % (sum(R), len(R)))
asyncio.run(main())
