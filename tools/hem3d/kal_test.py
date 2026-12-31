"""Välj kalendrar på Paddan (2026-12-31), bakom samma kod som Anpassa. Kör som mer_test.py. Skärmbilder /tmp/hemstyr-shots/mer-valj*.png."""
import asyncio, os, sys, json, re, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'office')); sys.argv = sys.argv[:1]
import test as T
from playwright.async_api import async_playwright
R = []
def rec(n, ok, note=''):
    R.append(bool(ok)); print(('✓ ' if ok else '✗ ') + n + ('  — ' + str(note)[:260] if note != '' else ''))

async def main():
  async with async_playwright() as p:
    br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessRespectPreflightResults'])
    ctx = await br.new_context(viewport={'width': 1920, 'height': 1200}, has_touch=True)
    await ctx.route('**/*', T.router)
    async def idx(route):
        r = await route.fetch(); b = await r.text()
        await route.fulfill(response=r, body=b.replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/padda.js"></script>'))
    await ctx.route('**/tv/index.html', idx)
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    prefs = {'hass.url': 'http://localhost:' + os.environ.get('HASS', '8124'), 'hass.token': 'test', 'saverAfter': 2, 'holoQuality': 'lite'}
    flags = {'padda.init': '1', 'padda.v5lite': '1', 'padda.uggla': '1', 'padda.fish': '1'}
    await pg.add_init_script("if(!localStorage.getItem('x')){localStorage.setItem('x','1');localStorage.setItem('fmtv.prefs', %s);var f=%s;for(var k in f)localStorage.setItem(k,f[k]);}" % (json.dumps(json.dumps(prefs)), json.dumps(flags)))
    await pg.goto(T.BASE + '/tv/index.html', wait_until='domcontentloaded')
    await pg.wait_for_function('window.HemStyr && window.Hass && HemStyr.isOpen()', timeout=60000)
    ev = pg.evaluate; vanta = pg.wait_for_timeout
    await ev("Hass.reconnect(); Hass.start(); Hass.request({type: 'mock/rum'}, function () {})"); await vanta(3000)
    await ev("Hass.request({type: 'mock/rum'}, function () { Hass.reconnect(); })"); await vanta(1500)
    await pg.reload(wait_until='domcontentloaded'); await pg.wait_for_function('window.Hem3D && document.querySelector(".h3-duk.fram")', timeout=60000); await vanta(2500)
    await pg.touchscreen.tap(1500, 160); await ev("HemStyr.lage('ljust')"); await vanta(1200)
    async def bild(n): await pg.screenshot(path='/tmp/hemstyr-shots/mer-%s.png' % n)
    async def klick(sel, t=None): await ev("a=>[].filter.call(document.querySelectorAll(a[0]),function(e){return !a[1]||e.textContent.indexOf(a[1])>=0})[0].click()", [sel, t]); await vanta(700)
    async def rad(n): await klick('.h3-radk', n)
    async def logg(): return await ev("new Promise(function(r){Hass.request({type:'mock/logg'},function(e,x){r(x)})})")
    txt = lambda s: ev("s=>(document.querySelector(s)||{}).textContent||''", s)

    # Välj kalendrar (2026-12-31), bakom samma kod som Anpassa
    V = "JSON.parse(localStorage.getItem('fmtv.prefs'))['hemstyr.anpassa']"; kort = lambda: ev("document.querySelector('.hs-sheet').className.indexOf(' on')>0?document.querySelector('.hs-card').textContent:''")
    await ev("(function(){window.FMTVAndroid=window.FMTVAndroid||{};var c=JSON.parse(localStorage.getItem('fmtv.prefs'))['hemstyr.anpassa']||{};c.kod='2580';Prefs.set('hemstyr.anpassa',c)})()")
    await rad('Hem'); await rad('Kalender'); rec('välj: båda kalendrarna syns från början', 'Budgetmöte' in await txt('.m3-vecka') and 'Fotbollsträning' in await txt('.m3-vecka'))
    # Veckonumren (2026-12-31): facit från Pythons isocalendar
    import datetime
    async def veckor(): return await ev("[].map.call(document.querySelectorAll('.m3-kgrupp'),function(g){return [g.querySelector('.m3-kvnr').textContent,g.querySelectorAll('.m3-dag').length]})")
    async def bredd(): return await ev("(function(){var b=[].map.call(document.querySelectorAll('.m3-dag'),function(d){return d.getBoundingClientRect().width});return Math.max.apply(null,b)-Math.min.apply(null,b)})()")
    def facit(v):
        ut = []
        for i in range(7):
            n = 'Vecka %d' % (datetime.date.today() + datetime.timedelta(days=v * 7 + i)).isocalendar()[1]
            if ut and ut[-1][0] == n: ut[-1][1] += 1
            else: ut.append([n, 1])
        return ut
    x = await veckor(); rec('vecka: rubrik över sina dagar', x == facit(0), x); rec('vecka: dagarna är lika breda', await bredd() < 1.5, await bredd())
    await klick('.m3-pil[aria-label="Veckan efter"]'); x = await veckor(); rec('vecka: följer med när man bläddrar', x == facit(1), x); await klick('.m3-pil[aria-label="Veckan före"]')
    rec('vecka: långt ord bryts inte', await ev("[].every.call(document.querySelectorAll('.m3-hnamn'),function(h){return h.textContent!=='Trettondagsafton'||h.offsetHeight<=28})") and 'Trettondagsafton' in await txt('.m3-vecka'))
    rec('välj: kalendern öppnas utan kod', await kort() == ''); await klick('.m3-kvalj'); await bild('valj-kod'); rec('välj: knappen frågar efter koden', 'Skriv koden' in await kort())
    for x in '1111': await klick('.hs-kod-k', x)
    rec('välj: fel kod öppnar inte', 'Skriv koden' in await kort())
    for x in '2580': await klick('.hs-kod-k', x)
    await bild('valj'); rec('välj: rätt kod öppnar listan', '2 av 2 visas' in await kort() and 'Arbete' in await kort(), await kort())
    await klick('.hs-valj-rad', 'Arbete'); await bild('valj-dold'); rec('välj: en dold', '1 av 2 visas' in await kort() and (await ev(V))['kal'] == {'calendar.arbete': 1} and (await ev(V))['kod'] == '2580')
    await klick('.hs-card .hs-x'); await bild('valj-efter'); rec('välj: bara den valda syns', 'Budgetmöte' not in await txt('.m3-vecka') and 'Fotbollsträning' in await txt('.m3-vecka'))
    await klick('.m3-kvalj'); [await klick('.hs-kod-k', x) for x in '2580']; await klick('.hs-valj-rad', 'Familjen'); await klick('.hs-card .hs-x'); await bild('valj-inga')
    rec('välj: inga valda säger det, knappen finns kvar', 'Inga kalendrar är valda' in await txt('.m3-vecka') and 'Välj kalendrar' in await txt('.m3-ktopp'))
    await rad('Hem'); rec('välj: startsidans nästa händelse följer valet', 'Fotbollsträning' not in await txt('.m3-nasta'), await txt('.m3-nasta')); rec('välj: Kalender finns kvar i menyn', 'Kalender' in await txt('.h3-rad'))
    for l in ('morkt', 'natt'):
        await ev("HemStyr.lage('%s')" % l); await vanta(800); await rad('Kalender'); await klick('.m3-kvalj'); [await klick('.hs-kod-k', x) for x in '2580']; await bild('valj-' + l); await klick('.hs-card .hs-x'); await bild('valj-sida-' + l)
    # Kalenderns fönster i de andra stilarna
    await ev("(function(){var c=JSON.parse(localStorage.getItem('fmtv.prefs'))['hemstyr.anpassa'];c.stil='standard';delete c.kal;Prefs.set('hemstyr.anpassa',c)})()"); await pg.reload(wait_until='domcontentloaded'); await pg.wait_for_function('window.HemStyr && document.querySelector(".hs-cal .hs-ev-s")', timeout=60000); await vanta(2500)
    await ev("window.FMTVAndroid=window.FMTVAndroid||{}"); await ev("HemStyr.vila(false)"); await vanta(800); await klick('.hs-cal'); await vanta(800); await bild('valj-standard'); rec('standard: knappen i fönstret', 'Budgetmöte' in await kort() and 'Välj kalendrar' in await kort())
    await klick('.hs-kal-valj'); [await klick('.hs-kod-k', x) for x in '2580']; await klick('.hs-valj-rad', 'Arbete'); await klick('.hs-card .hs-x'); await vanta(500); await bild('valj-standard-efter'); rec('standard: krysset går tillbaka till kalendern', 'De kommande' in await kort() and 'Budgetmöte' not in await kort() and 'Fotbollsträning' in await kort())
    await klick('.hs-card .hs-x'); rec('standard: rutan Idag följer valet', 'Budgetmöte' not in await txt('.hs-cal') and 'Fotbollsträning' in await txt('.hs-cal'), await txt('.hs-cal'))
    rec('inga JavaScript-fel', not errs, errs)
    await br.close()
  print('%d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
asyncio.run(main())
