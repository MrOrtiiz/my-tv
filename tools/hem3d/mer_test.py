"""De tio tilläggen i Ljus 3D (tv/hem3d-mer.js, 2026-12-30) mot den låtsade Home Assistant och en låtsad Hemmalista.
Kör som test.py (mockserver 8800, mockhass 8124). Skärmbilder i /tmp/hemstyr-shots/mer-*.png."""
import asyncio, os, sys, json, re, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'office')); sys.argv = sys.argv[:1]
import test as T
from playwright.async_api import async_playwright
R = []
def rec(n, ok, note=''):
    R.append(bool(ok)); print(('✓ ' if ok else '✗ ') + n + ('  — ' + str(note)[:260] if note != '' else ''))

# Hemmalistans databas, så mycket som plattan använder
DB = {'items': [dict(id='v1', name='Mjölk', amount=2, unit='l', category='Mejeri', checked=False), dict(id='v2', name='Bananer', amount=1, unit='st', category='Frukt', checked=False),
                dict(id='v3', name='Kaffe', amount=1, unit='förp', category='Skafferi', checked=True)], 'log': [], 'token': 'a1'}
async def lista(route):
    q = route.request; u = q.url; h = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}
    async def ut(kod, d): await route.fulfill(status=kod, headers=h, content_type='application/json', body=json.dumps(d) if d is not None else '')
    if q.method == 'OPTIONS': await ut(200, {}); return
    d = json.loads(q.post_data) if q.post_data else None; DB['log'].append((q.method, u.split('.test')[1], d))
    if 'grant_type=password' in u:
        if d['password'] != 'ratt': await ut(400, {'error': 'invalid_grant'}); return
        await ut(200, {'access_token': DB['token'], 'refresh_token': 'r1', 'expires_in': 3600, 'user': {'id': 'u1'}}); return
    if 'grant_type=refresh_token' in u:
        ok = d['refresh_token'] == 'r1'; DB['token'] = 'a2'
        await ut(200 if ok else 400, {'access_token': 'a2', 'refresh_token': 'r2', 'expires_in': 3600, 'user': {'id': 'u1'}} if ok else {}); return
    if q.headers.get('authorization') != 'Bearer ' + DB['token'] or q.headers.get('apikey') != 'publik': await ut(401, {}); return
    if '/profiles' in u: await ut(200, [{'household_id': 'h1'}]); return
    if '/item_stats' in u: await ut(200, [{'name': 'smör', 'category': 'Mejeri'}]); return
    if q.method == 'GET': await ut(200, DB['items']); return
    if q.method == 'POST': DB['items'] += d; await ut(201, None); return
    if q.method == 'PATCH':
        for v in DB['items']:
            if v['id'] == u.split('eq.')[1]: v.update(d)
        await ut(204, None); return

async def main():
  async with async_playwright() as p:
    br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessRespectPreflightResults'])
    ctx = await br.new_context(viewport={'width': 1920, 'height': 1200}, has_touch=True)
    await ctx.route('**/*', T.router)
    async def idx(route):
        r = await route.fetch(); b = await r.text()
        await route.fulfill(response=r, body=b.replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/padda.js"></script>'))
    await ctx.route('**/tv/index.html', idx); await ctx.route('**/lista.test/**', lista)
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

    # 5, 6, 7: startsidan
    await bild('hem')
    rec('5 vilka som är hemma, tjänstekontot är inte med', await txt('.m3-folk .h3-rub') == '5 hemma' and await ev("document.querySelectorAll('.m3-folkrad .m3-person').length") == 7, await txt('.m3-folk'))
    rec('5 rutan ligger mellan vädret och Inne utan att täcka', await ev("(function(){var r=function(s){return document.querySelector(s).getBoundingClientRect()},a=r('.h3-vader'),b=r('.m3-folk'),c=r('.h3-inne');return b.top>=a.bottom&&b.bottom<=c.top})()"))
    rec('7 menyns text är minst 22 px och ryms', await ev("[].every.call(document.querySelectorAll('.h3-radk'),function(k){var t=k.querySelector('.h3-radt');return parseFloat(getComputedStyle(t).fontSize)>=22&&t.scrollWidth<=k.clientWidth&&k.scrollHeight<=k.clientHeight+1})") and await ev("document.querySelector('.h3-rad').getBoundingClientRect().bottom") <= 1190)
    b = await txt('.h3-botten'); rec('6 El och nät är borta från startsidan, Mys och Ropa finns', 'El och' not in b and 'Mys' in b and 'Ropa' in b, b)
    rec('knapparna längst ner krockar inte', await ev("(function(){var i=document.querySelector('.h3-inne').getBoundingClientRect().right,m=document.querySelector('.h3-media').getBoundingClientRect().left;return [].every.call(document.querySelectorAll('.h3-botten .h3-pill'),function(p){var r=p.getBoundingClientRect();return !r.width||(r.left>=i&&r.right<=m)})})()"))
    await klick('.h3-botten .h3-pill', 'Mys'); await vanta(1500); l = await ev("Hass.state('light.vardagsrum')"); rec('6 Mys tänder vardagsrummet på 30 %', l['state'] == 'on' and l['attributes']['brightness'] in (76, 77), l['attributes'].get('brightness'))
    await rad('Allt'); await bild('allt'); await klick('.hs-card .hs-pill', 'El och nät'); await vanta(1500); rec('6 El och nät finns under Allt', await txt('.h3-halsning') == 'El och nätverk' and not await ev("/on/.test(document.querySelector('.hs-sheet').className)"))

    # 9: hela sidor
    await rad('Kalender'); await vanta(900); await bild('kalender'); rec('9 kalendern: sju dagar i hela bredden', await ev("document.querySelectorAll('.m3-dag').length") == 7 and 'Fotbollsträning' in await txt('.m3-vecka') and await ev("getComputedStyle(document.querySelector('.h3-hus')).display") == 'none')
    f = await txt('.m3-ktitel'); await klick('.m3-pil[aria-label="Veckan efter"]'); rec('9 bläddra en vecka', await txt('.m3-ktitel') != f, await txt('.m3-ktitel'))
    await rad('Kameror'); await vanta(500); await bild('kameror'); rec('9 kamerorna: en stor och de andra bredvid', await ev("document.querySelector('.m3-kstor .hs-camlive').offsetWidth > 1100 && document.querySelectorAll('.m3-kliten').length === 1"))
    f = await txt('.m3-kstor'); await klick('.m3-lock'); rec('9 ett tryck byter kamera', await txt('.m3-kstor') != f, await txt('.m3-kstor'))
    await rad('Hemma'); await bild('hemma'); rec('9 Hemma: ett kort per person', await ev("document.querySelectorAll('.m3-kort').length") == 7 and 'Skolan' in await txt('.m3-folksida'))
    await klick('.m3-kort .h3-scen'); await vanta(1200); rec('9 Ring telefonen', any('hitta_telefon' in x for x in await logg()) and 'Ringer' in await txt('.m3-folksida'))
    await pg.keyboard.press('Escape'); await vanta(600); rec('Tillbaka går till startsidan', await ev("!/s3/.test(document.querySelector('.h3').className)"))

    # 11: ropa
    await klick('.h3-botten .h3-pill', 'Ropa'); await bild('ropa'); await klick('.m3-fras', 'Maten'); await vanta(800); x = [q for q in await logg() if q.startswith('tts.speak')]
    rec('11 Maten är klar i alla högtalare utom tv', len(x) == 1 and 'Maten är klar' in x[0] and 'kok_hogtalare' in x[0] and 'the_frame' not in x[0] and 'sv-SE' in x[0], x); rec('11 svar på skärmen', 'Ropade' in await txt('.m3-svar'), await txt('.m3-svar'))
    await klick('.s3-kallor .h3-scen', 'Köket'); await pg.fill('.m3-falt', 'Taxin är här'); await vanta(5500); rec('11 texten står kvar när huset ändras', await ev("document.querySelector('.m3-falt').value") == 'Taxin är här')
    await pg.keyboard.press('Enter'); await vanta(900); x = [q for q in await logg() if q.startswith('tts.speak')]; rec('11 egen text, vald högtalare', 'Taxin är här' in x[-1] and 'kok_hogtalare' not in x[-1], x[-1])
    async def saga(t): return await ev("t=>new Promise(function(r){if(!Hem3D.tal(t,function(s){r(s)}))r(null)})", t)
    rec('11 rösten: ropa att …', 'Ropade' in (await saga('Hej ORTI, ropa att maten är klar.') or '')); x = [q for q in await logg() if q.startswith('tts.speak')]; rec('11 rösten säger bara texten', '"Maten är klar"' in x[-1], x[-1])
    rec('11 rösten i ett rum', 'Köket' in (await saga('ropa i köket att vi åker nu') or '')); rec('annat går till Home Assistant', await saga('släck i köket') is None and await saga('vad finns på listan') is None and await saga('lägg till mjölk') is None)

    # 14: städa rum
    await rad('Städa'); await vanta(500); b = await pg.locator('.h3-hus').bounding_box(); fore = await ev("Hass.state('light.vardagsrum').state")
    await pg.touchscreen.tap(b['x'] + 389 * b['width'] / 1380, b['y'] + 589 * b['height'] / 1136); await vanta(900); await bild('stada')
    rec('14 ett tryck i bilden väljer rummet och rör inte ljuset', 'Städa Vardagsrum' in await txt('.s3-damm') and await ev("document.querySelectorAll('.h3-elrum polygon').length") == 1 and await ev("Hass.state('light.vardagsrum').state") == fore)
    await klick('.s3-damm .s3-kallor .h3-scen', 'Kök'); await klick('.m3-stada'); await vanta(1300); x = [q for q in await logg() if 'clean_area' in q]; rec('14 dammsugaren får rummen', x and 'vardagsrum' in x[-1] and 'kok' in x[-1], x); rec('14 svaret syns', 'Städar' in await txt('.m3-svar'), await txt('.m3-svar'))
    await ev("Hem3D.vy('')"); await vanta(500); b = await pg.locator('.h3-hus').bounding_box(); await pg.touchscreen.tap(b['x'] + 389 * b['width'] / 1380, b['y'] + 589 * b['height'] / 1136); await vanta(1200); await bild('rum'); rec('14 Städa finns i rummet', 'Städa' in await txt('.s3-scener'))
    rec('knapparna i rummet ryms', await ev("(function(){var l=[].map.call(document.querySelectorAll('.s3-scener .h3-pill'),function(p){return p.getBoundingClientRect()});return l[0].left>=166&&l[l.length-1].right<=1076&&[].every.call(document.querySelectorAll('.s3-scener .h3-pill'),function(p){return p.scrollWidth<=p.clientWidth+1})&&l.every(function(r,i){return !i||r.left>=l[i-1].right})})()"))
    await ev("Hass.request({type:'mock/fel',av:'clean_area'},function(){})"); await klick('.s3-scener .h3-pill', 'Städa'); await vanta(1200); await bild('stada-fel'); rec('14 går det inte sägs det', 'kan inte städa rum för rum' in await txt('.m3-svar.fel'))

    # 20: flera inredningar
    await ev("Hem3D.vy('')"); await vanta(400); b = await pg.locator('.h3-hus').bounding_box(); await pg.touchscreen.tap(b['x'] + 389 * b['width'] / 1380, b['y'] + 589 * b['height'] / 1136); await vanta(900)
    await klick('.s3-scener .h3-pill', 'Inred rummet'); await vanta(2500); await bild('inred'); await klick('.s3-scener .h3-pill', 'Inredningar'); await klick('.m3-skriv .h3-scen', 'Spara'); rec('20 spara som Nu', 'Nu' in await txt('.m3-inr') and 'Visas nu' in await txt('.m3-inr'))
    A = "JSON.parse(localStorage.getItem('fmtv.prefs'))['hus.mobler']"
    await klick('.s3-scener .h3-pill', 'Klar'); await klick('.s3-flikar .h3-scen', 'Väggar'); await klick('.s3-farg', 'Midnatt'); await klick('.s3-flikar .h3-scen', 'Möbler'); await klick('.s3-kallor .h3-scen', 'Soffor'); await klick('.s3-mobel'); await vanta(1500)
    andrad = await ev(A); await ev("Hem3D._mer().inredningar('inred')"); await vanta(500); await klick('.m3-inr', 'Nu'); await vanta(1500); await bild('inredningar')
    nu = await ev(A); rec('20 byta till den sparade', not nu['rum'].get('vardagsrum', {}).get('vagg') and len([x for x in nu['extra'] if x]) == 0, nu.get('rum'))
    rec('20 det osparade läggs undan som Före bytet', 'Före bytet' in await txt('.s3-lista')); await klick('.m3-inr', 'Före bytet'); await vanta(800); rec('20 och går att få tillbaka exakt', await ev(A) == andrad)
    await pg.fill('.m3-falt', 'Blå soffan'); await pg.keyboard.press('Enter'); await vanta(500); rec('20 eget namn', 'Blå soffan' in await txt('.s3-lista'))
    await klick('.m3-inr .h3-scen'); rec('20 Ta bort frågar först', 'Säker?' in await txt('.s3-lista') and await ev("document.querySelectorAll('.m3-inr').length") == 3); await klick('.m3-inr .h3-scen', 'Säker?'); rec('20 sedan tas den bort', await ev("document.querySelectorAll('.m3-inr').length") == 2)
    await pg.keyboard.press('Escape'); await vanta(500); rec('20 Tillbaka går till rummet man inredde', await ev("!!document.querySelector('.s3-flikar')")); await ev("Hem3D.vy('')")

    # 16: Hemmalistan
    rec('16 kopplingen följer med Paddan', await ev("/^https:/.test(CONFIG.hemmalista.url) && /^sb_publishable_/.test(CONFIG.hemmalista.key)")); await ev('window.CONFIG.hemmalista=null'); await rad('Lista'); rec('16 utan koppling sägs det', 'inte kopplad' in await txt('.s3-lista'))
    await ev("(function(){window.CONFIG.hemmalista={url:'https://lista.test',key:'publik'}})()"); await rad('Hem'); await rad('Lista'); await bild('lista-inlogg')
    await pg.fill('input[type=email]', 'a@b.se'); await pg.fill('input[type=password]', 'fel'); await klick('.m3-stada'); await vanta(500); rec('16 fel lösenord', 'Fel e-post eller lösenord' in await txt('.m3-svar.fel'))
    await pg.fill('input[type=password]', 'ratt'); await klick('.m3-stada'); await vanta(1200); await bild('lista'); t = await txt('.m3-varor'); rec('16 lägenheten göms bakom listan', await ev("getComputedStyle(document.querySelector('.h3-hus')).display") == 'none'); rec('16 listan syns, avbockat sist', 'Mjölk' in t and '2 l' in t and t.index('I vagnen') < t.index('Kaffe') and t.index('Bananer') < t.index('I vagnen'), t)
    rec('16 lösenordet sparas inte', 'ratt' not in await ev("JSON.stringify(localStorage)"))
    await pg.fill('.m3-listsida .m3-falt', '500 gram smör, två paket ägg'); await pg.keyboard.press('Enter'); await vanta(700); n = DB['items'][-2:]; rec('16 lägg till två varor med mängd', [(x['name'], x['amount'], x['unit'], x['category'], x['household_id'], x['added_by']) for x in n] == [('Smör', 500, 'g', 'Mejeri', 'h1', 'u1'), ('Ägg', 2, 'förp', 'Övrigt', 'h1', 'u1')], n)
    await klick('.m3-vara', 'Bananer'); await vanta(500); rec('16 bocka av', [x for x in DB['items'] if x['id'] == 'v2'][0]['checked'] and await ev("document.querySelectorAll('.m3-vara.klar').length") == 2)
    DB['token'] = 'utgången'; s = await saga('Lägg till två liter mjölk och bröd på inköpslistan'); await vanta(500); rec('16 rösten, och inloggningen förnyas av sig själv', s == 'Jag har lagt till mjölk och bröd på listan.' and DB['items'][-1]['name'] == 'Bröd' and DB['items'][-2]['unit'] == 'l', s)
    rec('16 bara lägga till och bocka av, inget raderas', all(m != 'DELETE' for m, u, d in DB['log']))

    # 10: farten
    await rad('Anpassa'); await vanta(300); await klick('.hs-card .hs-pill', 'Mät farten'); await klick('.s3-scener .h3-pill', 'Mät farten'); await vanta(9500); await bild('fart'); rec('10 mätningen', 'Bilder i sekunden' in await txt('.s3-lista') and await ev("Hem3D.sida()") == 0, await txt('.s3-lista'))

    # 2: ingen kontakt
    await rad('Hem'); await ev("Hass.request({type:'mock/dog'},function(){})"); await vanta(7500); await bild('utan-kontakt')
    rec('2 lägenheten står kvar med ett band', 'Ingen kontakt sedan' in await txt('.m3-band') and await ev("document.querySelector('.m3-band').offsetHeight > 0 && document.querySelector('.h3').offsetHeight > 1000 && document.querySelectorAll('.m3-person').length === 7 && !document.querySelector('.hs-empty input')"), await ev("Hass.status()"))
    await rad('Ljus'); fore = await ev("Hass.state('light.vardagsrum').state"); await klick('.h3-sw'); rec('2 ett tryck utan kontakt syns i bandet', await ev("/m3-puff/.test(document.querySelector('.m3-band').className)")); await rad('Hem')
    await vanta(16000); rec('2 kontakten kommer tillbaka av sig själv', await ev("Hass.status()") == 'ok' and await ev("document.querySelector('.m3-band').offsetHeight") == 0, await ev("Hass.status()"))
    for l in ('morkt', 'natt'): await ev("HemStyr.lage('%s')" % l); await vanta(1000); await bild('hem-' + l)
    await rad('Kalender'); await bild('kalender-natt')
    rec('inga JavaScript-fel', not errs, errs)
    await br.close()
  print('%d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
asyncio.run(main())
