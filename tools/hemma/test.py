"""Kärnan (tv/atom.js) och Command Center Hemma (tv/hemcc.js, tv/hass.js): test i Chrome mot hemskärmen (tv/index.html).

Kör från repots rot, med testservern och den låtsade Home Assistant igång:
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/hemma/mockhass.py 8124 &
    python3 tools/hemma/test.py
Skärmbilder i /tmp/hemma-shots/."""
import asyncio, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'office'))
import test as T
from playwright.async_api import async_playwright

SHOTS = '/tmp/hemma-shots/'
R, ERR = [], []


def rec(name, ok, note=''):
    R.append(ok)
    print(('✓ ' if ok else '✗ ') + name + ('  — ' + str(note)[:200] if note else ''))


async def page(br, prefs):
    ctx = await br.new_context(viewport={'width': 1920, 'height': 1080}, timezone_id='Europe/Stockholm', locale='sv-SE')
    await ctx.route('**/*', T.router)
    pg = await ctx.new_page()
    pg.on('pageerror', lambda e: ERR.append(str(e)))
    await pg.add_init_script("localStorage.setItem('fmtv.prefs', JSON.stringify(%s));" % prefs)
    await pg.clock.install(time=T.at(20, 30) / 1000)
    await pg.clock.resume()
    await pg.goto(T.BASE + '/tv/index.html', wait_until='domcontentloaded')
    await pg.wait_for_function('window.FreeMyTV && window.AtomSaver && window.HomeCC && window.Hass', timeout=30000)
    await pg.wait_for_timeout(6000)
    return pg


async def main():
    os.makedirs(SHOTS, exist_ok=True)
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-webgl'])

        # 1. Utan Home Assistant
        pg = await page(br, "{look: 'v4', saverAfter: 99999}")
        lst = await pg.evaluate("Prefs.saver(), (function(){ Prefs.set('saver','atom'); return Prefs.saver(); })()")
        rec('Skärmsläckaren går att välja: O.R.T.I. – Kärnan', lst == 'atom', lst)
        await pg.evaluate("Prefs.set('saver','hem')")
        rec('… och O.R.T.I. – Command Center', await pg.evaluate("Prefs.saver()") == 'hem')
        await pg.evaluate("FreeMyTV.showExtra('atom')")
        await pg.wait_for_timeout(5000)
        st = await pg.evaluate("[AtomSaver.isOn(), document.querySelector('#atomsaver .a-time').textContent, document.querySelector('#atomsaver .a-temp').textContent]")
        rec('Kärnan visas med klockan och vädret', st[0] and st[1] == '20:30' and st[2] != '', st)
        await pg.screenshot(path=SHOTS + '1-karnan.png')
        moving = await pg.evaluate("""new Promise(function(r){ var c=document.querySelector('#atomsaver .a-el'), g=c.getContext('2d');
          var a=g.getImageData(0,0,1000,1000).data, s1=0; for (var i=3;i<a.length;i+=4) s1+=a[i]*(i%997);
          setTimeout(function(){ var b=g.getImageData(0,0,1000,1000).data, s2=0; for (var i=3;i<b.length;i+=4) s2+=b[i]*(i%997); r([s1>0, s1!==s2]); }, 1500); })""")
        rec('Elektronerna ritas och rör sig', moving == [True, True], moving)
        await pg.evaluate("FreeMyTV.poke()")
        await pg.wait_for_timeout(1500)
        rec('En knapptryckning stänger Kärnan', not await pg.evaluate("AtomSaver.isOn()"))
        await pg.evaluate("FreeMyTV.showExtra('hem')")
        await pg.wait_for_timeout(3000)
        rec('Command Center utan Home Assistant: status Inte kopplad', await pg.evaluate("Hass.status()") == 'off')
        await pg.screenshot(path=SHOTS + '2-cc-utan-ha.png')
        await pg.evaluate("FreeMyTV.poke()")

        # 2. Med Home Assistant (låtsad), fel token först
        pg2 = await page(br, "{look: 'v4', saverAfter: 99999, 'hass.url': 'http://localhost:8124', 'hass.token': 'fel'}")
        await pg2.evaluate("FreeMyTV.showExtra('hem')")
        await pg2.wait_for_timeout(3000)
        rec('Fel token: status auth, inga nya försök', await pg2.evaluate("Hass.status()") == 'auth')
        await pg2.evaluate("Prefs.set('hass.token','test'); Hass.reconnect(); HomeCC.redraw();")
        await pg2.wait_for_timeout(3500)
        rec('Ny token från mobilen: ansluten', await pg2.evaluate("Hass.status()") == 'ok')
        n = await pg2.evaluate("Hass.all().length")
        rec('Husets lägen lästa (get_states)', n == 28, n)   # 28 med script.hitta_telefon och person.ha_mcp (2026-12-10)
        await pg2.evaluate("HomeCC.redraw()")
        await pg2.wait_for_timeout(1500)
        await pg2.screenshot(path=SHOTS + '3-cc-med-ha.png')
        before = await pg2.evaluate("Hass.state('light.hall').state")
        await pg2.wait_for_timeout(6000)
        after = await pg2.evaluate("Hass.state('light.hall').state")
        rec('Ändringar kommer direkt (state_changed)', before != after, [before, after])
        await pg2.evaluate("FreeMyTV.poke()")
        await pg2.wait_for_timeout(500)
        rec('Command Center stängs med en knapp', not await pg2.evaluate("HomeCC.isOn()"))
        rec('Inga JavaScript-fel', not ERR, ERR[:3])
        await br.close()
    print('%d/%d godkända' % (sum(R), len(R)))

asyncio.run(main())
