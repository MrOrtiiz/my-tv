"""O.R.T.I. Hem på Paddan: vilan och ugglan i hörnet (tv/hemstyr.js, 2026-12-09), mot den låtsade Home Assistant.
Plattan startar i vila (stor uggla, klockan, datum och vädret, nästa händelse, vilka som är hemma); ett tryck väcker,
ugglan flyttar upp i hörnet; Hej ORTI väcker också; vilan kommer tillbaka efter "Skärmsläckare efter" utan beröring;
ett tryck på en person kör script.hitta_telefon. Både vanlig grafik och Superlätt (Paddans standard).

Kör från repots rot:
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/hemma/mockhass.py 8124 &      # startas om före varje körning
    python3 tools/hemma/vila_test.py
Skärmbilder i /tmp/hemstyr-shots/ (vila-*.png)."""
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
    tag = quality
    rec(tag + ': plattan startar i vila', await ev("HemStyr.vila()") and await ev("/vilar/.test(document.getElementById('hemstyr').className)"))
    o = await ev("HemStyr._owl()")
    rec(tag + ': ugglan stor i mitten', 'stor' in o['cls'], o)
    txt = await ev("document.querySelector('#hemstyr .hs-v-txt').innerText")
    rec(tag + ': klockan, vädret, nästa händelse och vilka som är hemma', '°' in txt and ('Stinas utflykt' in txt or 'Fotbollsträning' in txt) and 'Hemma: Fru, Yuri' in txt, txt.replace('\n', ' | '))
    rec(tag + ': ringen har Redo-färgen (cyan)', o['color'] == 'rgb(112, 223, 251)', o['color'])
    rec(tag + ': ugglan på hemskärmen vilar bakom panelen', not await ev("OrtiUgglaLage._state().shown"))
    await pg.screenshot(path='/tmp/hemstyr-shots/vila-%s-1.png' % tag)
    await pg.touchscreen.tap(400, 900)
    await pg.wait_for_timeout(900)
    o = await ev("HemStyr._owl()")
    rec(tag + ': ett tryck väcker, ugglan i hörnet', not await ev("HemStyr.vila()") and 'horn' in o['cls'], o)
    rec(tag + ': rutorna syns', await ev("document.querySelectorAll('#hemstyr .hs-tile').length") > 5)
    await pg.screenshot(path='/tmp/hemstyr-shots/vila-%s-2.png' % tag)
    # Hemma: ring the phone
    await ev("[].filter.call(document.querySelectorAll('#hemstyr .k-person'),function(t){return t.querySelector('.hs-name').textContent==='Yuri'})[0].click()")
    await pg.wait_for_timeout(1200)
    sub = await ev("[].filter.call(document.querySelectorAll('#hemstyr .k-person'),function(t){return t.querySelector('.hs-name').textContent==='Yuri'})[0].textContent")
    rec(tag + ': ett tryck på Yuri ringer telefonen', 'Ringer telefonen' in sub, sub)
    logg = await ev("new Promise(function(r){Hass.request({type:'conversation/process',text:'logg',language:'sv'},function(e,res){r(res.response.speech.plain.speech)})})")
    rec(tag + ': script.hitta_telefon fick person yuri', 'hitta_telefon:yuri' in logg, logg)
    await pg.screenshot(path='/tmp/hemstyr-shots/vila-%s-3.png' % tag)
    rec(tag + ': skriptet hitta_telefon visas inte som ruta', not await ev("[].some.call(document.querySelectorAll('#hemstyr .hs-name'),function(n){return n.textContent==='Hitta telefon'})"))
    # Idle -> rest again (simulate 3 min without touch)
    await ev("HemStyr.vila(false)")
    await ev("(function(){var n=Date.now;Date.now=function(){return n()+180000;};})()")
    await pg.wait_for_timeout(800)
    rec(tag + ': vilan kommer tillbaka utan beröring', await ev("HemStyr.vila()"))
    # Hej ORTI wakes
    await ev("HejOrti._wake()")
    await pg.wait_for_timeout(600)
    rec(tag + ': Hej ORTI väcker', not await ev("HemStyr.vila()"))
    await pg.wait_for_timeout(1500)
    # Back key in rest wakes, not closes
    await ev("HemStyr.vila(true)")
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
    rec(tag + ': Tillbaka i vilan väcker (stänger inte panelen)', not await ev("HemStyr.vila()") and await ev("HemStyr.isOpen()"))
    # En skärm: My TV:s appar i panelen, ingen My TV-knapp
    await ev("HemStyr.vila(false)"); await pg.wait_for_timeout(300)
    rec(tag + ': ingen My TV-knapp', not await ev("[].some.call(document.querySelectorAll('#hemstyr .hs-btn'),function(b){return b.textContent==='My TV'})"))
    appn = await ev("[].map.call(document.querySelectorAll('#hemstyr .hs-app-n'),function(n){return n.textContent})")
    rec(tag + ': Appar i panelen (Connect, Sök, Alla appar, Inställningar)', all(x in appn for x in ['Connect', 'Sök', 'Alla appar', 'Inställningar', 'Starta om']) and 'O.R.T.I. Hem' not in appn, appn)
    await ev("document.getElementById('hemstyr').querySelector('.hs-grid').scrollTop=0")
    await pg.screenshot(path='/tmp/hemstyr-shots/vila-%s-4.png' % tag)
    await ev("[].filter.call(document.querySelectorAll('#hemstyr .hs-app'),function(b){return b.textContent==='Inställningar'})[0].click()")
    await pg.wait_for_timeout(500)
    rec(tag + ': Inställningar visas (panelen går undan)', not await ev("HemStyr.isOpen()") and await ev("FreeMyTV.sheetOpen()"))
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(1600)
    rec(tag + ': panelen kommer tillbaka när fönstret stängs', await ev("HemStyr.isOpen()") and not await ev("FreeMyTV.sheetOpen()"))
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
    rec(tag + ': Tillbaka i panelen ger vilan (stänger inte)', await ev("HemStyr.vila()") and await ev("HemStyr.isOpen()"))
    rec(tag + ': inga JavaScript-fel', not errs, errs[:3])
    await br.close()

async def main():
    os.makedirs('/tmp/hemstyr-shots', exist_ok=True)
    async with async_playwright() as p:
        await run(p, 'lite')
        await run(p, 'normal')
    print('%d av %d' % (sum(R), len(R)))
    sys.exit(0 if all(R) else 1)

asyncio.run(main())
