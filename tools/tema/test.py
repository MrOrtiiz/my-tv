"""Temana, skärmsläckarna och introna från My TV på webben på TV:arna hemma (tv/tema.js, tv/vila.js, tv/intro.js).

Kör från repots rot, med testservern igång:
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/tema/test.py
Skärmbilder i /tmp/tema-shots/."""
import asyncio, os, subprocess, sys
ARGS = sys.argv[1:]; sys.argv = [sys.argv[0]]
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'office'))
import test as T
from playwright.async_api import async_playwright

SHOTS = '/tmp/tema-shots/'
R, ERR = [], []


def rec(name, ok, note=''):
    R.append(bool(ok))
    print(('✓ ' if ok else '✗ ') + name + ('  — ' + str(note)[:200] if note else ''))


async def page(br, prefs, wait=6000, intro=False):
    ctx = await br.new_context(viewport={'width': 1920, 'height': 1080}, timezone_id='Europe/Stockholm', locale='sv-SE')
    await ctx.route('**/*', T.router)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append(str(e)))
    await pg.add_init_script("if (!sessionStorage.getItem('t')) { sessionStorage.setItem('t', 1); localStorage.setItem('fmtv.prefs', JSON.stringify(%s)); }" % prefs)
    await pg.clock.install(time=T.at(20, 30) / 1000)
    await pg.clock.resume()
    await pg.goto(T.BASE + '/tv/index.html', wait_until='domcontentloaded')
    if not intro:
        await pg.wait_for_function('window.FreeMyTV && window.Holo4 && window.OrtiTemaTV && window.OrtiVilaTV', timeout=30000)
        await pg.wait_for_timeout(wait)
    return ctx, pg


async def main():
    os.makedirs(SHOTS, exist_ok=True)
    ok = subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), 'bygg.py'), '--kontroll']).returncode == 0
    rec('tv/tema-mall.js är byggd från data/orti-teman.js och tv/holo4.css', ok)
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-webgl'])

        # 1. Utan valt tema: precis som förut
        ctx, pg = await page(br, "{saverAfter: 99999}")
        st = await pg.evaluate("[document.body.className.indexOf('tema-on') < 0, OrtiTemaTV._css() === '', OrtiTemaTV.rgb('172, 208, 225'), Prefs.tema()]")
        rec('Kontrollrum (standard): inget ändras', st[0] and st[1] and st[2] == '172, 208, 225' and st[3] == 'kontrollrum', st)
        await ctx.close()

        # 2. Ett tema i mörkt läge
        ctx, pg = await page(br, "{saverAfter: 99999, tema: 'sandstone'}")
        st = await pg.evaluate("""[document.body.className.indexOf('tema-on') >= 0, document.body.getAttribute('data-tema'), OrtiTemaTV._css().length,
          getComputedStyle(document.querySelector('#h4sys .head') || document.body).borderBottomColor, OrtiTemaTV.rgb('218, 167, 70')]""")
        rec('Sandstone: temat ligger på rummet', st[0] and st[1] == 'sandstone' and st[2] > 5000, st)
        g = [int(x) for x in st[4].split(',')]
        rec('… guldet blir temats accent (#d9a46a)', all(abs(a - b) <= 8 for a, b in zip(g, [217, 164, 106])), st[4])
        await pg.screenshot(path=SHOTS + '1-sandstone.png')
        # Byte utan omstart, som Hemskärm → Färgtema
        await pg.evaluate("Prefs.set('tema', 'vice'); Prefs.set('temaLage', 'light'); OrtiTemaTV.apply()")
        await pg.wait_for_timeout(2000)
        st = await pg.evaluate("[document.body.getAttribute('data-tema'), document.body.className.indexOf('tema-ljus') >= 0, OrtiTemaTV.lage()]")
        rec('Byte till GTA VI i ljust läge utan omstart', st == ['vice', True, 'light'], st)
        await pg.screenshot(path=SHOTS + '2-vice-ljus.png')
        # Barça-läget på matchdag går före
        await pg.evaluate("window.__md = OrtiBarca.matchDay; OrtiBarca.matchDay = function () { return true; }; Holo4.relayout()")
        await pg.wait_for_timeout(6000)
        st = await pg.evaluate("[document.body.className.indexOf('tema-on') < 0 && document.body.className.indexOf('h4-barca') >= 0, OrtiTemaTV.rgb('172, 208, 225')]")
        await pg.screenshot(path=SHOTS + '2b-matchdag.png')
        rec('Matchdag: Barça-läget går före temat', st[0] and st[1] == '172, 208, 225', st)
        await pg.evaluate("OrtiBarca.matchDay = window.__md; Holo4.relayout()")
        await pg.wait_for_timeout(6000)
        rec('… och temat kommer tillbaka efter', await pg.evaluate("document.body.className.indexOf('tema-on') >= 0"))
        # Inställningarna
        rows = await pg.evaluate("FreeMyTV.openSettings(), [].slice.call(document.querySelectorAll('#settings .row')).map(function (r) { return r.textContent; })")
        want = ['Färgtema', 'Färgtemats läge', 'Intro', 'Visa introt', 'Visa Levande kärna nu', 'Visa Matchkväll nu']
        rec('Hemskärm: Färgtema, Färgtemats läge, Intro, Visa introt och de nya skärmsläckarna', all(any(r.startswith(w) for r in rows) for w in want))
        await ctx.close()

        # 3. Alla teman i båda lägena laddar utan fel
        ctx, pg = await page(br, "{saverAfter: 99999}")
        bad = await pg.evaluate("""(function () { var bad = [], ids = OrtiTemaTV.ids(), l = ['dark', 'light'];
          for (var i = 0; i < ids.length; i++) for (var j = 0; j < 2; j++) { Prefs.set('tema', ids[i]); Prefs.set('temaLage', l[j]);
            try { OrtiTemaTV.apply(); if (ids[i] !== 'kontrollrum' && OrtiTemaTV._css().indexOf('NaN') >= 0) bad.push(ids[i] + '/' + l[j]); } catch (e) { bad.push(ids[i] + ': ' + e); } }
          return [ids.length, bad]; })()""")
        rec('Alla 23 teman i mörkt och ljust läge', bad[0] == 23 and not bad[1], bad)
        await ctx.close()

        # 4. Skärmsläckarna
        ctx, pg = await page(br, "{saverAfter: 99999, tema: 'jarvis'}")
        for i, v in enumerate(['levande', 'horisont', 'matchkvall', 'instrument']):
            await pg.evaluate("FreeMyTV.showExtra('%s')" % v)
            await pg.wait_for_timeout(1500)
            st = await pg.evaluate("[OrtiVilaTV.isOn(), document.getElementById('vila').className, document.querySelector('#vila .vs-time').textContent]")
            rec('Skärmsläckaren %s visas med klockan' % v, st[0] and v in st[1] and 'on' in st[1] and st[2] == '20:30', st)
            if v == 'levande':
                mv = await pg.evaluate("""new Promise(function (r) { var c = document.querySelector('#vila canvas'), g = c.getContext('2d');
                  var a = g.getImageData(1000, 200, 600, 600).data, s1 = 0; for (var i = 3; i < a.length; i += 4) s1 += a[i] * (i % 997);
                  setTimeout(function () { var b = g.getImageData(1000, 200, 600, 600).data, s2 = 0; for (var i = 3; i < b.length; i += 4) s2 += b[i] * (i % 997); r([s1 > 0, s1 !== s2]); }, 1500); })""")
                rec('… partikelkärnan ritas och rör sig', mv == [True, True], mv)
            if v == 'matchkvall':
                rec('… med Barças nästa match', 'Celta' in await pg.evaluate("document.querySelector('#vila .vs-fixture').textContent"))
            await pg.screenshot(path=SHOTS + '3-%d-%s.png' % (i, v))
            await pg.evaluate("FreeMyTV.poke()")
            await pg.wait_for_timeout(800)
            rec('… en knapptryckning stänger den', not await pg.evaluate("OrtiVilaTV.isOn()"))
        # Startar av sig själv efter väntetiden
        await pg.evaluate("Prefs.set('saver', 'instrument'); Prefs.set('saverAfter', 2)")
        await pg.clock.run_for(200000)
        await pg.wait_for_timeout(1500)
        rec('Vald skärmsläckare (Instrument) startar efter inställd tid', await pg.evaluate("OrtiVilaTV.isOn() && OrtiVilaTV._state().on === 'instrument'"))
        await ctx.close()

        # 5. Introna
        for val in ['karnan', 'glas', 'fart']:
            ctx, pg = await page(br, "{saverAfter: 99999, intro: '%s'}" % val, intro=True)
            await pg.wait_for_timeout(150)
            st = await pg.evaluate("[OrtiIntro.state, !!document.getElementById('orti-intro2'), !!document.getElementById('orti-intro')]")
            rec('Intro %s spelas (inte videon)' % val, st == ['playing', True, False], st)
            await pg.wait_for_timeout(4500)
            st = await pg.evaluate("[OrtiIntro.state, !!document.getElementById('orti-intro2')]")
            rec('… och lämnar över till startsidan', st == ['done', False], st)
            await ctx.close()
        ctx, pg = await page(br, "{saverAfter: 99999, intro: 'glas'}", intro=True)
        await pg.wait_for_timeout(300)
        await pg.keyboard.press('Enter')
        await pg.wait_for_timeout(300)
        rec('En knapp hoppar över introt', await pg.evaluate("OrtiIntro.state + '/' + OrtiIntro.reason") == 'skipped/skip')
        await ctx.close()
        ctx, pg = await page(br, "{saverAfter: 99999, introNar: 'aldrig'}", intro=True)
        await pg.wait_for_timeout(300)
        rec('Visa introt: Aldrig', await pg.evaluate("OrtiIntro.state + '/' + OrtiIntro.reason") == 'skipped/off')
        await ctx.close()
        ctx, pg = await page(br, "{saverAfter: 99999, introNar: 'forsta', intro: 'fart'}", intro=True)
        await pg.wait_for_timeout(300)
        first = await pg.evaluate("OrtiIntro.state")
        await pg.wait_for_timeout(3000)
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_timeout(300)
        rec('Visa introt: Bara första gången', first == 'playing' and await pg.evaluate("OrtiIntro.state + '/' + OrtiIntro.reason") == 'skipped/seen')
        await ctx.close()

        rec('Inga JavaScript-fel', not ERR, ERR[:3])
        await br.close()
    print('%d/%d' % (sum(R), len(R)))
    sys.exit(0 if all(R) else 1)


asyncio.run(main())
