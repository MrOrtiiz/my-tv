"""Välj var musiken ska spela (tv/hem3d-mer.js, musRuta och musTal) mot den låtsade Home Assistant.
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &   python3 tools/hemma/mockhass.py 8124 &
    python3 tools/hem3d/musik_test.py
Starta om mockhass.py före varje körning (läget ligger kvar i den). Kräver lägenhetens privata filer (LAGENHETEN.md). Skärmbilder i /tmp/hemstyr-shots/musik-*.png."""
import asyncio, json, os, sys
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
        ev, vanta = pg.evaluate, pg.wait_for_timeout
        await ev("Hass.reconnect(); Hass.start(); Hass.request({type: 'mock/rum'}, function () {})"); await vanta(3000)
        await ev("Hass.request({type: 'mock/rum'}, function () { Hass.reconnect(); })"); await vanta(1500)
        await pg.reload(wait_until='domcontentloaded'); await pg.wait_for_function('window.Hem3D && document.querySelector(".h3-duk.fram")', timeout=60000); await vanta(2500)
        await pg.touchscreen.tap(1500, 160); await ev("HemStyr.lage('ljust')"); await vanta(1200)

        async def klick(sel, t):
            await ev("a=>[].filter.call(document.querySelectorAll(a[0]),function(e){return e.textContent.indexOf(a[1])>=0})[0].click()", [sel, t]); await vanta(500)

        async def logg():
            return [x for x in await ev("new Promise(function(r){Hass.request({type:'mock/logg'},function(e,x){r(x)})})") if x.startswith('spotcast')]

        def senast(l):
            return json.loads(l[-1].split(' ', 1)[1]) if l else {}
        valda = "[].map.call(document.querySelector('.s3-lista .s3-kallor').querySelectorAll('.vald'),function(e){return e.textContent}).join()"
        svar = "(document.querySelector('.s3-lista .m3-svar')||{}).textContent||''"

        async def sag(t):
            return await ev("t=>{window._s='';return Hem3D.tal(t,function(x){window._s=x})}", t)

        await klick('.h3-radk', 'Musik'); await vanta(1500)
        chips = await ev("[].map.call(document.querySelector('.s3-lista .s3-kallor').children,function(e){return e.textContent})")
        rec('enheterna: bara de som kan spela Spotify', chips == ['Alla', 'Köket (högtalare)', 'Matsal'], chips)
        rec('spellistorna syns', await ev("document.querySelector('.s3-lista').textContent.indexOf('Fredagsmys')>0"))
        await klick('.s3-kallor .h3-scen', 'Fredagsmys')
        rec('spellistorna hämtas utan limit (annars slutar Spotcast aldrig fråga)', [x for x in await ev("new Promise(function(r){Hass.request({type:'mock/logg'},function(e,x){r(x)})})") if x in ('listor', 'spotcast evig slinga')] == ['listor'])
        rec('utan vald enhet startar inget', not await logg() and 'Välj först' in await ev(svar), await ev(svar))
        await klick('.s3-kallor .h3-scen', 'Matsal')
        rec('ett val startar inget av sig självt', not await logg() and 'Matsal' in await ev(valda), await ev(valda))
        await pg.screenshot(path='/tmp/hemstyr-shots/musik-1-valj.png')
        await klick('.s3-kallor .h3-scen', 'Fredagsmys'); await vanta(1500)
        d = senast(await logg()); rec('spellistan startar i den valda', d.get('spotify_uri') == 'spotify:playlist:p0' and d['media_player']['entity_id'] == ['media_player.matsal'], d)
        rec('svaret säger var', await ev(svar) == 'Spelar Fredagsmys i Matsal.', await ev(svar))
        await pg.screenshot(path='/tmp/hemstyr-shots/musik-2-spelar.png')
        await klick('.s3-kallor .h3-scen', 'Köket'); await vanta(1500)
        l = await logg(); d = senast(l); rec('medan det spelar: ett tryck flyttar musiken', 'transfer_playback' in l[-1] and d['media_player']['entity_id'] == ['media_player.kok_hogtalare'], l[-1])
        rec('volymen och knapparna följer med', 'Köket' in await ev("document.querySelector('.s3-spelar').textContent"))
        rec('bara den nya är vald', 'Köket' in await ev(valda) and 'Matsal' not in await ev(valda), await ev(valda))
        await pg.fill('.s3-lista .m3-falt', 'Chet Baker'); await klick('.m3-skriv .h3-scen', 'Spela'); await vanta(1500)
        d = senast(await logg()); rec('sökning spelar i den valda', d.get('search_term') == 'Chet Baker' and d['media_player']['entity_id'] == ['media_player.kok_hogtalare'], d)

        # Rösten och skrivrutan
        ok = await sag('Spela lugn jazz i matsalen på volym 90.'); await vanta(1500); d = senast(await logg())
        rec('röst: rum och volym (högst 60)', ok and d.get('search_term') == 'lugn jazz' and d['media_player']['entity_id'] == ['media_player.matsal'] and d['data'] == {'volume': 60}, d)
        rec('röst: svaret kommer', 'Matsal' in await ev('window._s'), await ev('window._s'))
        ok = await sag('flytta musiken till köket'); await vanta(1500); l = await logg(); rec('röst: flytta', ok and 'transfer' in l[-1] and 'kok_hogtalare' in l[-1], l[-1])
        ok = await sag('spela Håkan Hellström'); await vanta(1500); d = senast(await logg()); rec('röst: utan rum spelar där man valt', ok and d.get('search_term') == 'Håkan Hellström' and 'kok' in d['media_player']['entity_id'][0], d)
        n = len(await logg()); fel = [t for t in ('spela Netflix på tv:n', 'spela nästa låt', 'spela jazz i sovrummet', 'spela filmen i vardagsrummet', 'tänd lampan i köket', 'sätt på lampan i matsalen') if await sag(t)]; await vanta(1000)
        rec('röst: annat går vidare till Home Assistant', not fel and len(await logg()) == n, fel)
        # Flera säger att de spelar (Yuris foto 2026-12-31): Spotifys egen uppgift avgör, och gamla besked försvinner
        satt = "a=>Hass.request({type:'mock/satt',id_:a[0],state:a[1],attr:a[2]},function(){})"
        await klick('.h3-radk', 'Hem')
        for i in ('kok_hogtalare', 'matsal'):
            await ev(satt, ['media_player.' + i, 'playing', {'app_name': 'Spotify', 'media_title': 'Volare'}])
        await ev(satt, ['media_player.spotify_fam', 'playing', {'friendly_name': 'Spotify Fam', 'source': 'Matsal', 'media_title': 'Volare'}])
        await ev("window._nu=Date.now;Date.now=function(){return window._nu()+90000}"); await vanta(500)
        await klick('.h3-radk', 'Musik'); await vanta(500)
        rec('rätt högtalare när två säger att de spelar', await ev(valda) == 'Matsal' and not await ev(svar), [await ev(valda), await ev(svar)])
        rec('låten till vänster hör till samma högtalare', 'Matsal' in await ev("document.querySelector('.s3-spelar').textContent"), await ev("document.querySelector('.s3-spelar').textContent"))
        # Alla
        n = len(await logg()); await klick('.s3-kallor .h3-scen', 'Alla')
        rec('Alla utan grupp: förklarar, startar inget', 'Google Home' in await ev(svar) and 'Köket (högtalare) och Matsal' in await ev(svar) and len(await logg()) == n, await ev(svar))
        await pg.screenshot(path='/tmp/hemstyr-shots/musik-4-alla-hjalp.png')
        ok = await sag('spela jazz i hela huset'); rec('röst: Alla utan grupp förklarar', ok and 'Google Home' in await ev('window._s') and len(await logg()) == n)
        await ev("Hass.request({type:'mock/grupp'},function(){})"); await ev("window._n2=Date.now;Date.now=function(){return window._n2()+30000}"); await vanta(300)
        await klick('.h3-radk', 'Hem'); await klick('.h3-radk', 'Musik'); await vanta(900)
        chips = await ev("[].map.call(document.querySelector('.s3-lista .s3-kallor').children,function(e){return e.textContent})")
        rec('gruppen blir valet Alla av sig själv', chips == ['Alla', 'Köket (högtalare)', 'Matsal'], chips)
        await klick('.s3-kallor .h3-scen', 'Alla'); await vanta(1500); l = await logg()
        rec('Alla flyttar musiken till gruppen', 'transfer' in l[-1] and 'media_player.alla' in l[-1] and await ev(valda) == 'Alla,Köket (högtalare),Matsal' and 'alla rum' in await ev(svar), [l[-1], await ev(svar)])
        await pg.screenshot(path='/tmp/hemstyr-shots/musik-5-alla.png')
        for t in ('spela lugn jazz överallt', 'spela lugn jazz i alla rum', 'spela lugn jazz på alla högtalare på volym 20'):
            ok = await sag(t); await vanta(1200); d = senast(await logg()); rec('röst: ' + t, ok and d.get('search_term') == 'lugn jazz' and d['media_player']['entity_id'] == ['media_player.alla'], d)
        # Flera rum (Yuri 2027-01-01: "om jag väljer kök ska jag kunna välja matsal och vardagsrum")
        async def alltlogg():
            return await ev("new Promise(function(r){Hass.request({type:'mock/logg'},function(e,x){r(x)})})")

        async def framat(ms):
            await ev("ms=>{var f=Date.now;Date.now=function(){return f()+ms}}", ms)

        async def tysta():
            return await ev("Hass.all().filter(function(s){return s.attributes.is_volume_muted}).map(function(s){return s.entity_id.split('.')[1]}).sort().join()")
        kok, mat, vr = 'Köket (högtalare)', 'Matsal', 'Vardagsrum'
        await ev("Hass.request({type:'mock/hogtalare'},function(){})"); await framat(60000); await klick('.h3-radk', 'Hem'); await klick('.h3-radk', 'Musik'); await vanta(900)
        ok = await sag('flytta musiken till köket'); await vanta(1500); rec('bara köket spelar', ok and await ev(valda) == kok, await ev(valda))
        n = len(await alltlogg()); await klick('.s3-kallor .h3-scen', mat); await vanta(1800); l = (await alltlogg())[n:]
        rec('köket + matsal: vardagsrummet tystas före flytten till gruppen', len(l) == 2 and l[0] == 'tyst vardagsrum True' and 'transfer' in l[1] and 'media_player.alla' in l[1], l)
        rec('båda rummen är valda, inte Alla', await ev(valda) == kok + ',' + mat and await ev(svar) == 'Musiken spelar i Köket (högtalare) och Matsal.', [await ev(valda), await ev(svar)])
        rec('rummen står under låten', 'Köket (högtalare) och Matsal' in await ev("document.querySelector('.s3-spelar').textContent"), await ev("document.querySelector('.s3-spelar').textContent"))
        await pg.screenshot(path='/tmp/hemstyr-shots/musik-6-flera.png')
        await framat(8000); await ev(satt, ['media_player.alla', 'playing', {}]); await vanta(900); rec('valet stämmer med högtalarnas egna lägen', await ev(valda) == kok + ',' + mat, await ev(valda))
        n = len(await alltlogg()); await klick('.s3-kallor .h3-scen', vr); await vanta(600); l = (await alltlogg())[n:]
        rec('lägga till ett rum stoppar inte låten', l == ['tyst vardagsrum False'] and await ev(valda) == ','.join(['Alla', kok, mat, vr]), [l, await ev(valda)])
        n = len(await alltlogg()); await klick('.s3-kallor .h3-scen', 'Köket'); await klick('.s3-kallor .h3-scen', vr); await vanta(600); l = (await alltlogg())[n:]
        rec('ta bort två rum', list(dict.fromkeys(l)) == ['tyst kok_hogtalare True', 'tyst vardagsrum True'] and await ev(valda) == mat, [l, await ev(valda)])
        await klick('.s3-kallor .h3-scen', mat); rec('sista rummet går inte att ta bort', 'Minst ett rum' in await ev(svar) and await ev(valda) == mat, await ev(svar))
        n = len(await alltlogg()); await ev("Hem3D.tal('ropa maten är klar',function(){})"); await vanta(900); l = (await alltlogg())[n:]
        tt = [i for i, x in enumerate(l) if x.startswith('tts')]
        rec('ett rop öppnar tysta rum först', tt and 'tyst kok_hogtalare False' in l[:tt[0]] and 'tyst vardagsrum False' in l[:tt[0]], l)
        await framat(25000); await ev(satt, ['media_player.alla', 'playing', {}]); await vanta(900); rec('sedan blir de tysta igen', await tysta() == 'kok_hogtalare,vardagsrum', await tysta())
        await framat(25000); await ev(satt, ['media_player.alla', 'off', {'app_name': None}]); await vanta(900); rec('musiken slut: inget rum blir kvar tyst', await tysta() == '', await tysta())
        # Inget spelas: kryssa i först, starta sedan; snabba tryck under starten
        await ev(satt, ['media_player.spotify_fam', 'idle', {}]); await framat(60000); await klick('.h3-radk', 'Hem'); await klick('.h3-radk', 'Musik'); await vanta(600)
        n = len(await alltlogg()); await klick('.s3-kallor .h3-scen', 'Köket'); rec('utan musik: kryssen startar inget', len(await alltlogg()) == n and await ev(valda) == kok + ',' + mat, [await ev(valda), (await alltlogg())[n:]])
        await ev("a=>{var k=function(t){[].filter.call(document.querySelectorAll('.s3-kallor .h3-scen'),function(e){return e.textContent.indexOf(t)>=0})[0].click()};k('Fredagsmys');setTimeout(function(){k('Vardagsrum')},250)}"); await vanta(2200); l = (await alltlogg())[n:]
        rec('ett rum till under starten: en start, alla rum', len([x for x in l if x.startswith('spotcast')]) == 1 and await tysta() == '' and await ev(svar) == 'Spelar Fredagsmys i alla rum.', [l, await ev(svar), await tysta()])
        for t, tyst in (('spela jazz i köket och vardagsrummet', 'matsal'), ('flytta musiken till matsalen och köket', 'vardagsrum'), ('spela jazz i köket, matsalen och vardagsrummet', '')):
            ok = await sag(t); await vanta(1700); rec('röst: ' + t, ok and await tysta() == tyst and 'media_player.alla' in (await logg())[-1], [await ev('window._s'), await tysta()])
        ok = await sag('spela Simon och Garfunkel i köket'); await vanta(1700); d = senast(await logg()); rec('röst: och i artistens namn', ok and d.get('search_term') == 'Simon och Garfunkel' and 'kok' in d['media_player']['entity_id'][0], d)
        n = len(await logg()); rec('röst: ett rum utan högtalare bland flera går vidare', not await sag('spela jazz i köket och sovrummet') and len(await logg()) == n)
        await ev("Hass.request({type:'mock/fel',av:'play_media'},function(){})"); await klick('.s3-kallor .h3-scen', 'Middagsmusik'); await vanta(900)
        rec('ett fel syns i klartext', 'Det gick inte' in await ev(svar) and await ev("!!document.querySelector('.m3-svar.fel')"), await ev(svar))
        rec('spellistorna hämtas bara en gång', (await alltlogg()).count('listor') == 1)
        await ev("Hass.request({type:'mock/fel',av:'play_media',text:'Spotify is rate limiting this client id. Try again in 6431 s (after 20:04:28)'},function(){})"); await klick('.s3-kallor .h3-scen', 'Middagsmusik'); await vanta(900)
        rec('Spotifys paus på svenska, med klockslag', 'Spotify tar en paus till klockan' in await ev(svar) and 'rate' not in await ev(svar), await ev(svar))
        await pg.screenshot(path='/tmp/hemstyr-shots/musik-7-paus.png')
        await framat(300000); await klick('.h3-radk', 'Hem'); await klick('.h3-radk', 'Musik'); await vanta(500)
        rec('beskedet står kvar medan pausen gäller', 'Spotify tar en paus' in await ev(svar), await ev(svar))
        for lage in ('morkt', 'natt'):
            await ev("l=>HemStyr.lage(l)", lage); await vanta(900); await pg.screenshot(path='/tmp/hemstyr-shots/musik-3-%s.png' % lage)
        rec('inga fel på sidan', not errs, errs)
        await br.close()
    print('%d/%d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)

asyncio.run(main())
