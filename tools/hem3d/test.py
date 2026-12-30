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
    rec('startar på startsidan utan skärmsläckare, räknas som vilande', await ev("HemStyr.vila() && !/vilar/.test(document.getElementById('hemstyr').className)"))
    await pg.touchscreen.tap(1500, 700); await pg.wait_for_timeout(2500); rec('en beröring räknas', not await ev("HemStyr.vila()"))
    rec('lägenheten syns', await ev("!!document.querySelector('.h3-duk.fram') && document.querySelector('.h3').offsetHeight > 1000"))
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
    # Startsidan: bara gäst-wifi och musiken till höger; ljus och stämningar finns i rummet (Yuri 2026-12-29)
    rec('startsidan utan rutorna Rum och Ljus', not await ev("!!document.querySelector('.h3-rum, .h3-ljus')"))
    await ev("window.qrcode=function(){return {addData:function(t){window.__qr=t},make:function(){},createSvgTag:function(){return '<svg></svg>'}}}; Prefs.set('gast.losen','hemligt1'); HemStyr.refresh()"); await pg.wait_for_timeout(300)
    rec('ingen QR-kod innan man trycker', not await ev("!!document.querySelector('.hs-gast-qr svg')"))
    await ev("document.querySelector('.h3-gast').click()"); await pg.wait_for_timeout(700); rec('wifi-ikonen visar QR-koden', await ev("!!document.querySelector('.hs-gast-qr svg') && /P:hemligt1;/.test(window.__qr)"))
    rec('lösenordet går inte att ändra på plattan', not await ev("document.querySelector('.hs-gast').textContent.indexOf('Ändra')>=0||!!document.querySelector('.hs-gast input')"))
    await ev("window.WEBB_hemstyrSparad=function(){}; document.querySelector('.hs-gast .hs-x').click()"); await pg.wait_for_timeout(500); await ev("document.querySelector('.h3-gast').click()"); await pg.wait_for_timeout(500); rec('men i telefonens Paddan-flik', await ev("document.querySelector('.hs-gast').textContent.indexOf('Ändra')>=0")); await ev("delete window.WEBB_hemstyrSparad")
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(500); rec('Tillbaka stänger QR-koden', not await ev("!!document.querySelector('.hs-sheet.on')"))
    # Inredningen: vägg och möbel sparas, målas i bilden och kan ångras
    klick = lambda sel, t: ev("([q,t])=>{var l=[].filter.call(document.querySelectorAll(q),function(e){return e.textContent.trim()===t||e.getAttribute('aria-label')===t}); if(l[0]) l[0].click(); return l.length}", [sel, t])
    inr = "JSON.parse(localStorage.getItem('fmtv.prefs'))['hus.mobler']"; farg = "(function(){var c=document.querySelector('.h3-nara'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,n=0;for(var i=0;i<d.length;i+=4)if(d[i+3]>200&&d[i+2]>d[i]+20&&d[i]<110)n++;return n})()"
    hick = []
    async def nere(route):   # nätet hickar: varje bild i inredningen misslyckas en gång
        u = route.request.url.split('?')[0]
        if u in hick: await route.continue_()
        else: hick.append(u); await route.abort()
    await ctx.route('**/hem3d/inred/tom-vardagsrum*', nere)
    b = await pg.locator('.h3-hus').bounding_box(); await pg.touchscreen.tap(b['x'] + 389 * b['width'] / 1380, b['y'] + 589 * b['height'] / 1136); await pg.wait_for_timeout(900)
    await klick('.h3-pill', 'Inred rummet'); await pg.wait_for_timeout(3500); await bild('inred0'); fore = await ev(farg)
    rec('en bild som inte kommer fram hämtas igen', len(hick) in (1, 2) and not await ev("!!document.querySelector('.s3-fel')")); await ctx.unroute('**/hem3d/inred/tom-vardagsrum*', nere)   # på natten två bilder: nattens och dagens
    # Yuri 2026-12-30: "Ta bort alla möbler från alla rum". Det som stod där syns bara igen med Återställ rummet
    rec('rummen är tomma från början', await ev("document.querySelectorAll('.s3-bort').length") == 0)
    await klick('.s3-scener .h3-pill', 'Återställ rummet'); await pg.wait_for_timeout(1500); kvar = await ev("HEM3D_INRED.start.filter(function(s){return !(%s.andra[s[0]]||{}).bort}).map(function(s){return s[0]})" % inr)
    rec('Återställ rummet ställer bara tillbaka det rummet', 4 < len([k for k in kvar if k[:4] != 'fast']) < 14 and len([k for k in kvar if k[:4] == 'fast']) == await ev("HEM3D_INRED.start.filter(function(s){return s[0].indexOf('fast')===0}).length") and not [k for k in kvar if k.split(':')[0] not in ('vardagsrum', 'matta', 'vaxt', 'lampa', 'fast')], kvar)
    antal = await ev("document.querySelectorAll('.s3-bort').length"); await ev("document.querySelector('.s3-bort').click()"); await pg.wait_for_timeout(1200)
    rec('Ta bort i listan tar bort en befintlig möbel', antal > 4 and await ev("document.querySelectorAll('.s3-bort').length") == antal - 1 and await ev("Object.keys(%s.andra).filter(function(k){return /^(vardagsrum|matta|vaxt|lampa):/.test(k)}).length" % inr) > 0, antal)
    await klick('.s3-scener .h3-pill', 'Ångra'); await pg.wait_for_timeout(700); rec('och Ångra ställer tillbaka den', await ev("document.querySelectorAll('.s3-bort').length") == antal)
    await klick('.s3-flikar .h3-scen', 'Väggar'); await pg.wait_for_timeout(300); await klick('.s3-farg', 'Havsblå'); await pg.wait_for_timeout(1500); efter = await ev(farg)
    rec('väggen målas i bilden', efter > fore + 10000, '%s -> %s' % (fore, efter))
    await klick('.s3-flikar .h3-scen', 'Möbler'); await pg.wait_for_timeout(300); await klick('.s3-kallor .h3-scen', 'Soffor'); await pg.wait_for_timeout(300); await ev("document.querySelector('.s3-mobel').click()"); await pg.wait_for_timeout(1500); await bild('inred')
    rec('en ny möbel sparas', await ev(inr + ".extra.length") == 1); await klick('.s3-scener .h3-pill', 'Vrid'); await pg.wait_for_timeout(500); rec('möbeln vrids', await ev("(function(a){return (a.andra.x0.r - a.extra[0].r + 360) %% 360})(%s)" % inr) == 90)
    for i in range(3): await klick('.s3-scener .h3-pill', 'Ångra'); await pg.wait_for_timeout(400)
    rec('Ångra tar tillbaka allt', await ev(inr + ".extra.length") == 0 and not await ev("(%s.rum.vardagsrum||{}).vagg" % inr))
    await klick('.s3-kallor .h3-scen', 'Mina möbler'); await pg.wait_for_timeout(300); await ev("document.querySelector('.s3-mobel').click()"); await pg.wait_for_timeout(1500); await bild('mina-mobler')
    lage_ = "(function(a){var o=a.extra[a.extra.length-1],b=a.andra['x'+(a.extra.length-1)]||{};return [b.x===undefined?o.x:b.x,b.y===undefined?o.y:b.y]})(%s)" % inr; p0 = await ev(lage_)
    for t_ in ('ArrowRight', 'ArrowRight', 'ArrowDown', 'Shift+ArrowUp'): await pg.keyboard.press(t_); await pg.wait_for_timeout(250)
    p1 = await ev(lage_); rec('pilarna flyttar möbeln', abs(p1[0] - p0[0] - .1) < .06 and abs(p1[1] - p0[1] + .2) < .06, [p0, p1])
    for i in range(4): await pg.keyboard.press('Meta+z'); await pg.wait_for_timeout(250)
    p1 = await ev(lage_); rec('Cmd+Z ångrar', p1 == p0, p1)
    rec('Yuris skänk går att ställa in', await ev("(function(a){return a.extra.length === 1 && a.extra[0].t})(%s)" % inr) == 'yuri-skank')
    # Yuri 2026-12-30: "jag ska kunna ändra storlek på möblerna och höjden vart de är placerade"
    tal = lambda n: ev("n=>document.querySelector('.s3-mattal[aria-label=\"'+n+' i centimeter\"]').value", n); sak = "(function(a){return a.andra['x'+(a.extra.length-1)]||{}})(%s)" % inr
    yta = "(function(){var c=document.querySelector('.h3-nara'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,n=0;for(var i=0;i<d.length;i+=28)n=(n*31+d[i]+d[i+3])%1000003;return n})()"
    rec('måtten visas i centimeter', [await tal(n) for n in ('Bredd', 'Djup', 'Höjd', 'Över golvet')] == ['120', '41,4', '74', '0']); bild0 = await ev(yta)
    async def tryck(namn, ms):
        q = await pg.locator('.s3-steg[aria-label="%s"]' % namn).bounding_box(); await pg.mouse.move(q['x'] + 20, q['y'] + 20); await pg.mouse.down(); await pg.wait_for_timeout(ms); await pg.mouse.up()
    await tryck('Bredd mer', 40); await tryck('Bredd mer', 40); await pg.wait_for_timeout(1500); rec('plus gör möbeln bredare, sparat som en ändring', await tal('Bredd') == '122' and await ev(sak + '.b') == 1.22, await ev(sak))
    await tryck('Över golvet mer', 2200); await pg.wait_for_timeout(1800); z_ = await ev(sak + '.z'); rec('håller man inne plus höjs möbeln snabbt', z_ and z_ > .2, z_); bild1 = await ev(yta); rec('och bilden följer med', bild1 != bild0)
    await pg.fill('.s3-mattal[aria-label="Höjd i centimeter"]', '50'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(1500); rec('man kan skriva måttet', await ev(sak + '.h') == .5 and await tal('Höjd') == '50'); await bild('storlek')
    await klick('.s3-matt .h3-scen', 'Hela möbeln större'); await pg.wait_for_timeout(1700); rec('Större ändrar alla mått', await ev(sak + '.b') > 1.27 and await ev(sak + '.h') > .52, await ev(sak))
    await klick('.s3-matt .h3-scen', 'Som från början'); await pg.wait_for_timeout(1300); rec('Som från början återställer måtten', await ev("(function(b){return b.b===undefined&&b.z===undefined&&b.h===undefined})(%s)" % sak) and await tal('Bredd') == '120')
    for i in range(5): await klick('.s3-scener .h3-pill', 'Ångra'); await pg.wait_for_timeout(300)
    rec('Ångra tar tillbaka storleken steg för steg', await ev(inr + ".extra.length") == 1 and await ev("(function(b){return b.b===undefined&&b.z===undefined})(%s)" % sak))
    await klick('.s3-scener .h3-pill', 'Ångra'); await pg.wait_for_timeout(400)
    await klick('.s3-scener .h3-pill', 'Klar'); await pg.wait_for_timeout(700)
    # Yuri 2026-12-30: "Jag vill kunna ändra köket också och toaletterna"
    await ev("Hem3D.vy('');"); await pg.wait_for_timeout(500); b = await pg.locator('.h3-hus').bounding_box(); await pg.touchscreen.tap(b['x'] + 832 * b['width'] / 1380, b['y'] + 433 * b['height'] / 1136); await pg.wait_for_timeout(900)
    await klick('.h3-pill', 'Inred rummet'); await pg.wait_for_timeout(3000); await bild('kok')
    rec('köket står kvar som sex egna delar', await ev("document.querySelectorAll('.s3-bort').length") == 6)
    await klick('.s3-mobel', 'Välj Spis med lådor'); await pg.wait_for_timeout(500); await klick('.s3-farg', 'Luckor: Grön'); await pg.wait_for_timeout(900)
    rec('spisens luckor byter färg', await ev(inr + ".andra['fast:kok-2'].t") == 'kok-spis-gron'); await klick('.s3-fler', 'Samma luckor i hela rummet'); await pg.wait_for_timeout(1500); await bild('kok-gront')
    rec('och hela köket', await ev("(function(a){return [1,2,3,4,5,6].every(function(i){return /-gron$/.test((a['fast:kok-'+i]||{}).t)})})(%s.andra)" % inr))
    await klick('.s3-kallor .h3-scen', 'Kök'); await pg.wait_for_timeout(400); rec('en ruta per köksdel', await ev("document.querySelectorAll('.s3-mobel').length") == 11)
    await klick('.s3-kallor .h3-scen', 'I rummet nu'); await pg.wait_for_timeout(400); await ev("document.querySelector('.s3-bort').click()"); await pg.wait_for_timeout(900); rec('en köksdel går att ta bort', await ev("document.querySelectorAll('.s3-bort').length") == 5)
    for i in range(3): await klick('.s3-scener .h3-pill', 'Ångra'); await pg.wait_for_timeout(400)
    await klick('.s3-flikar .h3-scen', 'Väggar'); await pg.wait_for_timeout(300); rec('Yuris fem väggfärger finns', await ev("document.querySelector('.s3-farger').children.length") == 5)
    await klick('.s3-scener .h3-pill', 'Klar'); await pg.wait_for_timeout(700)
    # Yuri 2026-12-30: "3d modellen av lägenheten ska kunna snurra så att jag ser alla väggar"
    await ev("Hem3D.vy('');"); await pg.wait_for_timeout(500); hus = "(function(){var c=document.querySelector('.h3-duk.fram'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,n=0;for(var i=0;i<d.length;i+=40)n=(n*31+d[i]+d[i+3])%1000003;return n})()"
    sett = [await ev(hus)]
    for i in range(3): await ev("document.querySelector('.h3-snurra').click()"); await pg.wait_for_timeout(2500); sett.append(await ev(hus)); await bild('snurra%d' % (i + 1))
    rec('lägenheten syns från fyra håll', await ev("Hem3D.sida()") == 3 and len(set(sett)) == 4 and await ev("document.querySelector('.h3-hus').style.opacity") == '', sett)
    q = await ev("(function(){var h=document.querySelector('.h3-hus').getBoundingClientRect(),c=HEM3D_INRED.sidor[2].plan.vardagsrum.c;return [h.left+c[0]*h.width/1380,h.top+c[1]*h.width/1380]})()")
    await pg.touchscreen.tap(*q); await pg.wait_for_timeout(900); rec('ett tryck hittar rätt rum från andra hållet', 'Vardagsrum' in await ev("document.querySelector('.h3').textContent") and await ev("document.querySelector('.h3-hus').className") == 'h3-hus nara'); await klick('.h3-pill', 'Inred rummet'); await pg.wait_for_timeout(1500)
    await klick('.s3-flikar .h3-scen', 'Möbler'); await pg.wait_for_timeout(300)
    await klick('.s3-kallor .h3-scen', 'Mina möbler'); await pg.wait_for_timeout(300); await ev("document.querySelector('.s3-mobel').click()"); await pg.wait_for_timeout(1500); p0 = await ev(lage_)
    skarm = lambda a, b: ev("function(p){var q=HEM3D_INRED.q;return [q[1][0]*p[0]+q[2][0]*p[1],q[1][1]*p[0]+q[2][1]*p[1]]}".replace('function(p)', '(p)=>'), [b[0] - a[0], b[1] - a[1]])
    await pg.keyboard.press('Shift+ArrowRight'); await pg.wait_for_timeout(300); p1 = await ev(lage_); d_ = await skarm(p0, p1); rec('högerpil går åt höger även härifrån', d_[0] > 2, [p0, p1, d_]); await bild('snurra-inred')
    await pg.keyboard.press('Meta+z'); await pg.wait_for_timeout(300); await klick('.s3-scener .h3-pill', 'Ångra'); await pg.wait_for_timeout(300); await ev("document.querySelector('.h3-snurra').click()"); await pg.wait_for_timeout(2000)
    rec('fjärde snurren går hela varvet', await ev("Hem3D.sida()") == 0); await klick('.s3-scener .h3-pill', 'Klar'); await ev("Hem3D.vy('')"); await pg.wait_for_timeout(700)
    b = await pg.locator('.h3-hus').bounding_box(); y_ = b['y'] + b['height'] * .5; x_ = b['x'] + b['width'] * .6; await pg.mouse.move(x_, y_); await pg.mouse.down(); await pg.mouse.move(x_ - 260, y_ + 10, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(1500)
    rec('att dra i sidled snurrar den, utan att öppna ett rum', await ev("Hem3D.sida()") == 1 and not await ev("/s3/.test(document.querySelector('.h3').className)"))
    await ev("Hem3D.snurra(-1)"); await pg.wait_for_timeout(1500)
    # Golv, väggar och ytterdörren (Yuri 2026-12-30)
    inr2 = "JSON.parse(localStorage.getItem('fmtv.prefs'))['hus.mobler']"
    m1 = await ev("getComputedStyle(document.querySelector('.h3-vbild')).transform + [].map.call(document.querySelectorAll('.h3-vl'), function (e) { return getComputedStyle(e).transform + getComputedStyle(e).opacity; }).join()")
    await pg.wait_for_timeout(600)
    m2 = await ev("getComputedStyle(document.querySelector('.h3-vbild')).transform + [].map.call(document.querySelectorAll('.h3-vl'), function (e) { return getComputedStyle(e).transform + getComputedStyle(e).opacity; }).join()")
    rec('väderrutan rör sig', m1 != m2)
    rec('väderrutan har samma foto som det öppna vädret', await ev("/v-[a-z]+-l\\.webp/.test((document.querySelector('.h3-vbild')||{style:{}}).style.backgroundImage||'')"))
    async def oppna(a):
        await ev("Hem3D.vy('')"); await pg.wait_for_timeout(700); b = await pg.locator('.h3-hus').bounding_box(); c = await ev("a=>{var x=0,y=0,g=HEM3D_INRED.golv[a],q=HEM3D_INRED.q;g.forEach(function(p){x+=p[0]/g.length;y+=p[1]/g.length});return [q[0][0]+q[1][0]*x+q[2][0]*y,q[0][1]+q[1][1]*x+q[2][1]*y]}", a)
        await pg.touchscreen.tap(b['x'] + c[0] * b['width'] / 1380, b['y'] + c[1] * b['height'] / 1136); await pg.wait_for_timeout(900); await klick('.h3-pill', 'Inred rummet'); await pg.wait_for_timeout(1200)
    prov = "(function(){var c=document.querySelector('.h3-nara'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,s=0;for(var i=0;i<d.length;i+=164)s=(s*31+d[i]+d[i+1]*3+d[i+2]*7)%1000003;return s})()"
    await oppna('huvudsovrum'); await klick('.s3-flikar .h3-scen', 'Golv'); await pg.wait_for_timeout(700); f0 = await ev(prov); rec('golv att välja på', await ev("document.querySelectorAll('.s3-golv .s3-farg').length") == 19)
    await klick('.s3-golv .s3-farg', 'Fiskben, ek'); await pg.wait_for_timeout(2500); f1 = await ev(prov); rec('golvet byts och sparas', f0 != f1 and await ev(inr2 + ".rum.huvudsovrum.golv") == 'fiskben'); await bild('golv')
    await klick('.s3-flikar .h3-scen', 'Väggar'); await pg.wait_for_timeout(500); await klick('.s3-vaggnamn', 'Vägg mot vardagsrum'); await pg.wait_for_timeout(300)
    await klick('.s3-vagg .h3-scen', 'Rummet större'); await pg.wait_for_timeout(2000); await klick('.s3-vagg .h3-scen', 'Rummet större'); await pg.wait_for_timeout(2500)
    v = await ev(inr2 + ".andra['vagg:sovrum1-vardagsrum']"); f2 = await ev(prov); rec('väggen flyttas med knappen', bool(v) and abs(v['d'] - .2) < .001 and f2 != f1 and '+20 cm' in await ev("document.querySelector('.s3-vagg.vald').textContent"), v); await bild('vagg')
    p_ = await ev("(function(){var c=document.querySelector('.s3-ram'),r=c.getBoundingClientRect(),b=HEM3D_INRED.q,x=2.4,y=9.35,P=function(x,y,z){return [b[0][0]+b[1][0]*x+b[2][0]*y,b[0][1]+b[1][1]*x+b[2][1]*y+b[3]*z]},h=document.querySelector('.h3-hus').getBoundingClientRect(),k=h.width/1380,u=P(x,y,1.3),v=P(x,y+.5,1.3);return [h.left+u[0]*k,h.top+u[1]*k,h.left+v[0]*k,h.top+v[1]*k]})()")
    await pg.mouse.move(p_[0], p_[1]); await pg.mouse.down(); await pg.mouse.move((p_[0] + p_[2]) / 2, (p_[1] + p_[3]) / 2, steps=4); await pg.mouse.move(p_[2], p_[3], steps=4); await bild('vagg-drar'); await pg.mouse.up(); await pg.wait_for_timeout(2500)
    v = await ev(inr2 + ".andra['vagg:sovrum1-vardagsrum']"); rec('väggen går att dra i bilden', bool(v) and .6 < v['d'] < .8, v)
    await pg.keyboard.press('ArrowUp'); await pg.wait_for_timeout(1500); v2 = await ev(inr2 + ".andra['vagg:sovrum1-vardagsrum']"); rec('piltangenten flyttar väggen 5 cm', abs(abs(v2['d'] - v['d']) - .05) < .001, [v, v2])
    await klick('.s3-vagg .h3-scen', 'Ta bort väggen'); await pg.wait_for_timeout(2500); rec('väggen tas bort', (await ev(inr2 + ".andra['vagg:sovrum1-vardagsrum']")).get('bort') is True and 'borttagen' in await ev("document.querySelector('.s3-vagg.vald').textContent")); await bild('vagg-borta')
    await klick('.s3-scener .h3-pill', 'Ångra'); await pg.wait_for_timeout(1500); rec('Ångra ställer tillbaka väggen', await ev(inr2 + ".andra['vagg:sovrum1-vardagsrum'].d") == v2['d'])
    await klick('.s3-scener .h3-pill', 'Återställ rummet'); await pg.wait_for_timeout(2500); rec('Återställ rummet tar tillbaka golv och väggar', await ev("(function(i){return !i.andra['vagg:sovrum1-vardagsrum']&&!(i.rum.huvudsovrum||{}).golv&&Math.max.apply(null,HEM3D_INRED.golv.huvudsovrum.map(function(p){return p[1]}))<9.15})(" + inr2 + ")"))
    # Går bilderna inte alls att hämta säger rutan det, och Försök igen fungerar
    async def aldrig(route): await route.abort()
    await ctx.route('**/hem3d/inred/tom-hallen*', aldrig); await ev("Hem3D.vy('');"); await pg.wait_for_timeout(500); b = await pg.locator('.h3-hus').bounding_box(); await pg.touchscreen.tap(b['x'] + 640 * b['width'] / 1380, b['y'] + 625 * b['height'] / 1136); await pg.wait_for_timeout(900)
    await klick('.h3-pill', 'Inred rummet')
    try: await pg.wait_for_selector('.s3-fel', timeout=26000)
    except Exception: pass
    fel = await ev("(document.querySelector('.s3-fel')||{}).textContent"); await bild('inred-fel'); await ctx.unroute('**/hem3d/inred/tom-hallen*', aldrig); await klick('.s3-fel .h3-scen', 'Försök igen'); await pg.wait_for_timeout(2500)
    rec('rutan säger varför, och Försök igen hämtar', bool(fel) and 'gick inte att hämta' in fel and not await ev("!!document.querySelector('.s3-fel')"), fel)
    await oppna('hallen'); await klick('.s3-flikar .h3-scen', 'Möbler'); await pg.wait_for_timeout(400); await klick('.s3-kallor .h3-scen', 'I rummet nu'); await pg.wait_for_timeout(700); rec('ytterdörren kan inte tas bort', 'Ytterdörr' not in await ev("document.querySelector('.s3-katalog').textContent")); await bild('hallen-dorr')
    await ev("Hem3D.vy('');"); await pg.wait_for_timeout(500); b = await pg.locator('.h3-hus').bounding_box(); await pg.touchscreen.tap(b['x'] + 389 * b['width'] / 1380, b['y'] + 589 * b['height'] / 1136); await pg.wait_for_timeout(900)
    # El och nätverk: en propp, ett uttag i rummet, och proppen visar vad den styr
    await klick('.s3-scener .h3-pill', 'El och nät'); await pg.wait_for_timeout(1200); await klick('.s3-lista .h3-scen', 'Lägg till propp'); await pg.wait_for_timeout(300); await ev("document.querySelector('.s3-elrad').click()"); await pg.wait_for_timeout(300); await klick('.s3-lista .h3-scen', 'Uttag'); await pg.wait_for_timeout(300)
    b = await pg.locator('.h3-hus').bounding_box(); await pg.touchscreen.tap(b['x'] + 389 * b['width'] / 1380, b['y'] + 589 * b['height'] / 1136); await pg.wait_for_timeout(700); await bild('el')
    e = await ev("JSON.parse(localStorage.getItem('fmtv.prefs'))['hus.el'].punkter[0]"); rec('uttaget kopplas till proppen', bool(e) and e['t'] == 'uttag' and e['rum'] == 'vardagsrum' and e.get('p') == 1, e)
    rec('proppen visar vad den styr', 'Vardagsrum: 1 uttag' in await ev("document.querySelector('.s3-elrad').textContent") and await ev("document.querySelectorAll('.h3-elpunkt.pa').length") == 1)
    e = await pg.locator('.h3-elpunkt').bounding_box(); await pg.touchscreen.tap(e['x'] + 20, e['y'] + 20); await pg.wait_for_timeout(400); await klick('.s3-scener .h3-pill', 'Ta bort'); await pg.wait_for_timeout(300); rec('punkten tas bort', await ev("JSON.parse(localStorage.getItem('fmtv.prefs'))['hus.el'].punkter.length") == 0)
    # UniFi: punkterna hittar rätt sändare, visar vad som är anslutet, och rött när en sändare är nere (låtsade svar från Home Assistant)
    await ev("""(function(){var S={}, q=Hass.request, al=Hass.all, st=Hass.state, M=['aa:01','aa:02'];
      function e(i,s,n,a){a=a||{};a.friendly_name=n;S[i]={entity_id:i,state:s,attributes:a};}
      e('sensor.x1_state','connected','x');e('sensor.x2_state','connected','x');e('device_tracker.t1','home','Mobilen',{ap_mac:'AA:02'});e('device_tracker.t2','home','Spelet',{ap_mac:'aa:01'});e('device_tracker.t3','not_home','Borta',{});e('device_tracker.t4','home','Skrivaren',{});
      window._uni=S; Hass.all=function(){var l=al.call(Hass).slice();for(var k in S)l.push(S[k]);return l;}; Hass.state=function(i){return S[i]||st.call(Hass,i);};
      Hass.request=function(m,f){ if(m.type==='config/device_registry/list')return f(null,[1,2].map(function(i){return {id:'d'+i,name:['Natet','Punkt Kimmi'][i-1],model:['UX','U6'][i-1],manufacturer:'Ubiquiti Networks',connections:[['mac',M[i-1]]]};}));
        if(m.type==='config/entity_registry/list_for_display')return f(null,{entities:[{ei:'sensor.x1_state',di:'d1',pl:'unifi',tk:'device_state'},{ei:'sensor.x2_state',di:'d2',pl:'unifi',tk:'device_state'}].concat([1,2,3,4].map(function(i){return {ei:'device_tracker.t'+i,di:'k'+i,pl:'unifi'};}))}); return q.call(Hass,m,f);};
      var p=JSON.parse(localStorage.getItem('fmtv.prefs')); window._el=JSON.stringify(p['hus.el']); p['hus.el'].punkter=p['hus.el'].punkter.concat([{id:91,t:'router',x:5.9,y:10.8,rum:'hallen'},{id:92,t:'wifi',x:10.2,y:14.2,rum:'kimmi'}]); localStorage.setItem('fmtv.prefs',JSON.stringify(p));})()""")
    await klick('.h3-pill', 'Hela lägenheten'); await pg.wait_for_timeout(600); await klick('.s3-flikar .h3-scen', 'Nätverk'); await pg.wait_for_timeout(900); await bild('unifi')
    e = await ev("[].map.call(document.querySelectorAll('.s3-lista .s3-elrad'), function (x) { return x.textContent; }).join(' | ')"); rec('punkterna hittar rätt sändare i UniFi', e == 'NatetHallen. Fungerar, 1 ansluten | Punkt KimmiKimmi. Fungerar, 1 ansluten', e)
    rec('wifi-ringar och gröna prickar', await ev("document.querySelectorAll('.h3-ringar g polygon').length") == 4 and await ev("document.querySelectorAll('.h3-elpunkt.n-ok').length") == 2)
    await ev("window._uni['sensor.x2_state'].state='disconnected'; Hem3D.vy('el')"); await pg.wait_for_timeout(500); e = await ev("document.querySelectorAll('.h3-elpunkt.n-nere').length + (document.querySelector('.s3-lista').textContent.indexOf('Nere just nu') >= 0 ? 'x' : '')"); rec('en sändare som är nere blir röd', e == '1x', e)
    await ev("[].filter.call(document.querySelectorAll('.s3-elrad'), function (x) { return x.textContent.indexOf('Punkt Kimmi') === 0; })[0].click()"); await pg.wait_for_timeout(400); e = await ev("document.querySelector('.s3-lista').textContent"); rec('sändaren visar vad som är anslutet', 'Anslutet hit (1)' in e and 'Mobilen' in e and 'Borta' not in e, e[:160])
    await ev("(function(){var p=JSON.parse(localStorage.getItem('fmtv.prefs')); p['hus.el']=JSON.parse(window._el); localStorage.setItem('fmtv.prefs',JSON.stringify(p));})()")
    await rad('Hem')
    await ev("document.querySelector('.h3-vader').click()"); await pg.wait_for_timeout(2500); await bild('vader'); rec('vädret', await ev("Hem3D.oppet()") == 'vader')
    await pg.keyboard.press('Escape'); await pg.wait_for_timeout(600); rec('Tillbaka stänger vädret', await ev("Hem3D.oppet()") == '' and await ev("HemStyr.isOpen()"))
    await pg.touchscreen.tap(103, 95); await pg.wait_for_timeout(1500); rec('ugglan blir ett hologram', await ev("Hem3D.oppet()") == 'holo')
    await ev("document.querySelectorAll('.o3-pk')[0].click()"); await pg.wait_for_timeout(3000); await bild('uggla')
    t = await ev("(document.querySelector('.o3-orti .o3-text')||{}).textContent"); rec('ugglan svarar', bool(t) and t != '…', t)
    await ev("HemStyr.vila(true)"); await pg.wait_for_timeout(600); rec('orörd: hologrammet stängs, startsidan syns, ingen skärmsläckare', await ev("Hem3D.oppet()==='' && HemStyr.vila() && !/vilar/.test(document.getElementById('hemstyr').className) && document.querySelector('.h3').offsetHeight>1000")); await bild('vila')
    await pg.touchscreen.tap(1500, 700); await rad('Städa'); await ev("(function(){var d=Date.now;Date.now=function(){return d()+3600000}})()"); await pg.wait_for_timeout(1500)
    rec('efter en stund orörd går den hem av sig själv', await ev("HemStyr.vila() && !document.querySelector('.h3.s3') && !/vilar/.test(document.getElementById('hemstyr').className)"))
    rec('inga JavaScript-fel', not errs, errs)
    await br.close()

async def main():
    async with async_playwright() as p: await run(p, 'lite')
    print('%d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
asyncio.run(main())
