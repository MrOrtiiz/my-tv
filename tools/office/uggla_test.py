"""Ugglan 8F Observatören på jobbets TV (docs/uggla.md): alla sju lägen genom appens riktiga vägar. Mobilens mikrofon via
reläet, frågan till Claude (låtsad), talet (Orti._sim), röstfel, ett uppdrag som blir klart (uppdrag.js) och Spotify
(låtsad mediasession och Visualizer i FMTVAndroid, som Kontor-appen). Kontrollerar också prioriteringen, att ugglan
tonas ned, att kärnan är orörd och att inget ritas när ugglan är dold.

Kör från repots rot, med testservern igång:
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/office/uggla_test.py [/tmp/uggla] [reduce]
"""
import asyncio, sys, os, json, time
ARGS = sys.argv[1:]; sys.argv = sys.argv[:1]
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
os.chdir(os.path.join(HERE, '..', '..'))
import test as T
from playwright.async_api import async_playwright

OUT = ARGS[0] if ARGS and ARGS[0] != 'reduce' else '/tmp/uggla'
REDUCE = 'reduce' in ARGS
R = []
def rec(name, ok, note=''):
    R.append({'test': name, 'ok': bool(ok), 'note': str(note)[:300]})
    print(('✓ ' if ok else '✗ ') + name + ('  — ' + str(note)[:240] if note else ''), flush=True)

CLAUDE = {'delay': 2.5, 'status': 200, 'text': 'Det är tolv minuter över tio. Nästa möte är med Invacare kvart i elva.'}
async def router(route):
    u = route.request.url
    if 'api.anthropic.com' in u:
        await asyncio.sleep(CLAUDE['delay'])
        try:
            return await route.fulfill(status=CLAUDE['status'], content_type='application/json', headers={'access-control-allow-origin': '*'},
                                       body=json.dumps({'content': [{'type': 'text', 'text': CLAUDE['text']}]}))
        except Exception:
            return
    return await T.router(route)

# Kontor-appens Spotify-brygga (MediaBridge.java), styrd av testet: window.__mus = {playing, levels}
ANDROID = """
window.__mus = {playing: false, levels: true, title: 'Testlåt', artist: 'Testartist'};
window.FMTVAndroid = {
  mediaState: function () { var m = window.__mus; return JSON.stringify(m.playing ? {active: true, playing: true, title: m.title, artist: m.artist, duration: 200000, position: 1000} : {active: false}); },
  musicMeter: function (on) { return 'ok'; },
  musicLevels: function () { var m = window.__mus; if (!m.playing || !m.levels) return 'null';
    var t = Date.now() / 1000, b = []; for (var i = 0; i < 24; i++) b.push(Math.max(0, Math.min(1, (i < 4 ? 0.8 : 0.4) * (0.5 + 0.5 * Math.sin(t * 6 + i)))));
    return JSON.stringify({age: 10, l: 0.6, b: b}); },
  mediaControl: function () {}
};
"""

SNAP = """(function(){var u=OrtiUgglaLage._state(), v=OrtiUgglaLage._view(), el=v&&v.el, k=OrtiKarna.debug();
  return {visas:u.visas, mitt:u.mitt, u:u.state, text:u.text, shown:u.shown, src:u.source, running:u.running, k:k.state,
          name:el?(el.querySelector('.uggla-name')||{}).textContent:'', detail:el?(el.querySelector('.uggla-detail')||{}).textContent:'',
          aria:el?el.querySelector('canvas').getAttribute('aria-label'):'', op:el?getComputedStyle(el).opacity:''};})()"""

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader'])
        ctx = await br.new_context(viewport={'width': 1920, 'height': 1080}, timezone_id='Europe/Stockholm', locale='sv-SE',
                                   reduced_motion='reduce' if REDUCE else 'no-preference')
        await ctx.route('**/*', router)
        await ctx.route(T.BASE + '/kontor/index.html', T.kontor_index)
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script(ANDROID + T.init(T.RELAY).replace("look: 'v4'", "look: 'v5'"))
        await pg.clock.install(time=T.at(10, 12) / 1000)
        await pg.clock.resume()
        await pg.goto(T.BASE + '/kontor/index.html')
        await pg.wait_for_function('window.Holo4 && Holo4.isRunning() && window.Orti && window.Koppla && window.OrtiKarna && window.OrtiUgglaLage && window.Spotify', timeout=30000)
        await pg.wait_for_timeout(8000)
        ev = pg.evaluate
        await ev("""(function(){var c={}; try{c=JSON.parse(localStorage.getItem('fmtv.search')||'{}')||{};}catch(e){} c.claude='test-key';
                   localStorage.setItem('fmtv.search', JSON.stringify(c)); Orti._sim(true);})()""")
        topic = await ev('Koppla.ensure()')
        await pg.wait_for_timeout(2500)
        url = T.RELAY + topic + '-tv'
        async def phone(o): await ev("([u, b]) => fetch(u, {method: 'POST', body: b})", [url, json.dumps(o)])
        async def snap(): return await ev(SNAP)
        async def shot(name): await pg.screenshot(path=f'{OUT}/{name}.png')
        async def wait_u(st, ms=8000):
            t0 = time.time()
            while time.time() - t0 < ms / 1000:
                s = await snap()
                if s['u'] == st: return s, round((time.time() - t0) * 1000)
                await pg.wait_for_timeout(50)
            return await snap(), None
        for _ in range(8):   # en automatisk hälsning kan pågå
            await ev("Orti.stop()")
            await pg.wait_for_timeout(1500)
            if (await snap())['k'] == 'idle': break
        await pg.wait_for_timeout(4500)

        # Valet Assistenten: Kärnan är standard (ugglan syns aldrig), sedan Båda för resten av provet
        s = await snap()
        rec('Standard: Kärnan, ugglan syns inte och atomen syns', s['visas'] == 'karna' and not s['shown'] and not s['mitt']
            and await ev("getComputedStyle(document.querySelector('#h4atom .a5-wrap')).visibility") == 'visible', s)
        await phone({'t': 'omic', 's': 'on', 'id': 'u0'})
        await pg.wait_for_timeout(900)
        s = await snap()
        rec('Kärnan: ugglan syns inte heller när något händer', s['u'] == 'lyssnar' and not s['shown'] and not s['running'], s)
        await phone({'t': 'omic', 's': 'off', 'id': 'u0'})
        await pg.wait_for_timeout(800)
        # Ugglan: i mitten av HUD-ringen, atomen dold, hela tiden (också i Redo)
        await ev("Prefs.set('orti.visas', 'uggla')")
        await pg.wait_for_timeout(1500)
        s = await snap(); await shot('0-mitt-redo')
        geo = await ev("""(function(){var u=document.querySelector('#ugglaplats canvas').getBoundingClientRect(), a=document.getElementById('h4atom').getBoundingClientRect();
          return {u:[u.left+u.width/2, u.top+u.height*0.483], a:[a.left+a.width/2, a.top+a.height/2], atom:getComputedStyle(document.querySelector('#h4atom .a5-wrap')).visibility,
                  hud:getComputedStyle(document.querySelector('#h4atom .a5-hud')).visibility};})()""")
        rec('Ugglan: står i mitten i stället för atomen (atomen dold, HUD-ringen kvar), syns i Redo', s['mitt'] and s['shown'] and s['u'] == 'redo'
            and geo['atom'] == 'hidden' and geo['hud'] == 'visible' and abs(geo['u'][0] - geo['a'][0]) < 6 and abs(geo['u'][1] - geo['a'][1]) < 10, [s, geo])
        await phone({'t': 'omic', 's': 'on', 'id': 'u00'})
        await pg.wait_for_timeout(900); await shot('0-mitt-lyssnar')
        rec('Ugglan i mitten följer lägena (Lyssnar)', (await snap())['u'] == 'lyssnar')
        await phone({'t': 'omic', 's': 'off', 'id': 'u00'})
        await pg.wait_for_timeout(800)
        rows = await ev("OrtiUgglaLage.settingRows()[0].value")
        rec('Inställningsraden visar valet', rows == 'Ugglan', rows)
        await pg.wait_for_timeout(1500)   # färgen glider mjukt från Lyssnar (blå) till Redo (cyan)
        lf = await ev("""(function(){var r=OrtiUgglaLage.settingRows().filter(function(x){return x.ugglaFarg;});
          return {n:r.length, redo:r[0]&&r[0].value, c:OrtiUgglaLage.ringColor(), body:/(^|\\s)lagesfarg(\\s|$)/.test(document.body.className),
                  status:getComputedStyle(document.querySelector('#ugglaplats .uggla-status')).width};})()""")
        rec('Lägesfärgen: Redo i cyan i första ringen, sju färgrader, lägestexten dold', lf['n'] == 7 and lf['redo'] == 'Cyan'
            and all(abs(int(x) - y) <= 16 for x, y in zip(lf['c'].split(', '), [112, 223, 251])) and lf['body'] and lf['status'] == '1px', lf)
        await ev("Prefs.set('orti.visas', 'bada')")
        await pg.wait_for_timeout(4600)
        s = await snap()
        rec('Båda: atomen tillbaka i mitten', not s['mitt'] and await ev("getComputedStyle(document.querySelector('#h4atom .a5-wrap')).visibility") == 'visible', s)

        s = await snap()
        rec('Redo: ingen aktivitet → Redo, ugglan nedtonad och ritar inte', s['u'] == 'redo' and not s['shown'] and not s['running'], s)
        await shot('0-redo-dold')

        # Lyssnar
        await phone({'t': 'omic', 's': 'on', 'id': 'u1'})
        s, ms = await wait_u('lyssnar')
        await phone({'t': 'omic', 's': 'lv', 'id': 'u1', 'l': [5, 30, 70, 80, 60, 40, 70, 85, 50, 20, 10, 5, 3, 3, 3]})
        await pg.wait_for_timeout(900)
        s = await snap(); await shot('1-lyssnar')
        rec('Lyssnar: mobilens mikrofon på → "Jag lyssnar", ugglan framme', s['u'] == 'lyssnar' and s['shown'] and s['name'] == 'Jag lyssnar' and s['k'] == 'listening', s)
        await phone({'t': 'omic', 's': 'off', 'id': 'u1', 'q': 1})
        s, ms = await wait_u('redo', 3000)
        rec('Mikrofonen av utan fråga → Redo (tystnad är inte Tänker)', s['u'] == 'redo', [s, ms])

        # Tänker → Pratar → Redo
        await ev("Orti._sim(true, 1500)")
        await phone({'t': 'orti', 'q': 'vad händer härnäst'})
        s, ms = await wait_u('tanker', 4000)
        await pg.wait_for_timeout(400); await shot('2-tanker')
        rec('Tänker: frågan bearbetas → "Jag tänker", text om vad som händer', s['u'] == 'tanker' and s['shown'] and s['detail'], [s, ms])
        s, ms = await wait_u('pratar', 9000)
        await pg.wait_for_timeout(500)
        s = await snap(); await shot('3-pratar')
        rec('Pratar: först när talet faktiskt spelas, energin ur talets nivå (inte dekorativ)', s['u'] == 'pratar' and s['k'] == 'speaking' and s['src'] == 'tal', s)
        await ev("Orti._sim(true, 0)")
        s, ms = await wait_u('redo', 15000)
        rec('Talet slut → Redo', s['u'] == 'redo', [s, ms])
        await pg.wait_for_timeout(4600)
        s = await snap()
        rec('Redo i 4 s: ugglan tonas ned och slutar rita', not s['shown'] and not s['running'], s)

        # Musik (Spotify spelar, banden går att läsa) → equalizern ur riktiga band
        await ev("window.__mus.playing = true; window.__mus.levels = true")
        s, ms = await wait_u('musik', 8000)
        t0 = time.time()
        while time.time() - t0 < 8 and (await snap())['src'] != 'musik': await pg.wait_for_timeout(200)
        await pg.wait_for_timeout(800); s = await snap(); await shot('4-musik')
        rec('Musik: Spotify spelar → "Musik spelas", ögonen följer Spotifys band', s['u'] == 'musik' and s['shown'] and s['src'] == 'musik' and 'Testlåt' in s['detail'], s)
        # Musiken döljer inte talet
        await ev("Orti.test()")
        s, ms = await wait_u('pratar', 5000)
        rec('Prioritet: tal medan musik spelar → Pratar (musiken döljer inte talet)', s['u'] == 'pratar', [s, ms])
        s, ms = await wait_u('musik', 15000)
        rec('Talet slut med musiken kvar → tillbaka till Musik', s['u'] == 'musik', [s, ms])
        # Mikrofonen går före musiken
        await phone({'t': 'omic', 's': 'on', 'id': 'u2'})
        s, ms = await wait_u('lyssnar', 4000)
        rec('Prioritet: mikrofonen på under musik → Lyssnar', s['u'] == 'lyssnar', [s, ms])
        await phone({'t': 'omic', 's': 'off', 'id': 'u2'})
        await wait_u('musik', 4000)
        # Banden går inte att läsa → dekorativt reservläge, och texten säger det
        await ev("window.__mus.levels = false")
        t0 = time.time()
        while time.time() - t0 < 8 and (await snap())['src'] != 'dekorativ': await pg.wait_for_timeout(200)
        s = await snap(); await shot('5-musik-reserv')
        rec('Musik utan läsbar nivå: dekorativt reservläge, texten påstår inte att den följer musiken', s['src'] == 'dekorativ' and 'går inte att läsa' in s['detail'], s)
        await ev("window.__mus.playing = false")
        s, ms = await wait_u('redo', 6000)
        rec('Musiken slut → Redo', s['u'] == 'redo', [s, ms])

        # Klart: ett uppdrag går från öppet till klart (uppdrag.js), bara när inget annat pågår
        await ev("""Uppdrag._receive('ORTI | Jobbet\\nRingla lagret | | 1 | 1 | nej\\nSkriv rapport | | 2 | 0 | nej')""")
        await pg.wait_for_timeout(300)
        await ev("""Uppdrag._receive('ORTI | Jobbet\\nRingla lagret | | 1 | 1 | ja\\nSkriv rapport | | 2 | 0 | nej')""")
        s, ms = await wait_u('klart', 2000)
        await pg.wait_for_timeout(300); await shot('6-klart')
        rec('Klart: ett uppdrag bekräftat klart → "Klart" med uppdragets namn', s['u'] == 'klart' and 'Ringla lagret' in s['detail'] and s['shown'], [s, ms])
        s, ms = await wait_u('redo', 6000)
        rec('Klart: kort, sedan tillbaka till Redo', s['u'] == 'redo' and ms is not None and ms < 4500, [s, ms])
        # Klart under ett samtal avbryter inte: det väntar tills samtalet är slut
        await phone({'t': 'omic', 's': 'on', 'id': 'u3'})
        await wait_u('lyssnar', 4000)
        await ev("""Uppdrag._receive('ORTI | Jobbet\\nRingla lagret | | 1 | 1 | ja\\nSkriv rapport | | 2 | 0 | ja')""")
        await pg.wait_for_timeout(800)
        mid = await snap()
        await phone({'t': 'omic', 's': 'off', 'id': 'u3'})
        s, ms = await wait_u('klart', 4000)
        rec('Klart under lyssnande: avbryter inte, visas efteråt', mid['u'] == 'lyssnar' and s['u'] == 'klart', [mid, s])
        await wait_u('redo', 6000)
        # Ingen förändring (samma lista igen) → inget Klart
        await ev("""Uppdrag._receive('ORTI | Jobbet\\nRingla lagret | | 1 | 1 | ja\\nSkriv rapport | | 2 | 0 | ja')""")
        await pg.wait_for_timeout(600)
        rec('Samma lista igen ger inget nytt Klart', (await snap())['u'] == 'redo')

        # Fel upptäckt: röstfel → begriplig text, sedan tillbaka
        await ev("Orti._sim(false)")
        await ev("Orti.test()")
        s, ms = await wait_u('fel', 4000)
        await pg.wait_for_timeout(400); await shot('7-fel')
        rec('Fel upptäckt: röstfel → "Ett fel har upptäckts" med vad som hände', s['u'] == 'fel' and s['shown'] and len(s['detail']) > 10 and 'fel' in s['aria'].lower(), s)
        s, ms = await wait_u('redo', 11000)
        rec('Efter fel: tillbaka till Redo (kärnans 8 s)', s['u'] == 'redo', [s, ms])
        await ev("Orti._sim(true)")

        # Tillgängligt namn i varje läge, och tonas ned när en skärmsläckare syns
        await phone({'t': 'omic', 's': 'on', 'id': 'u4'})
        await wait_u('lyssnar', 4000)
        await ev("document.getElementById('saver').classList.add('on')")
        await pg.wait_for_timeout(300)
        s = await snap()
        rec('Skärmsläckaren syns: ugglan tonas ned (innehållet behöver platsen)', not s['shown'], s)
        await ev("document.getElementById('saver').classList.remove('on')")
        await phone({'t': 'omic', 's': 'off', 'id': 'u4'})
        await wait_u('redo', 4000)

        # Platsen: krockar inte med atomen/HUD:en, trafikrutan eller favoriterna
        geo = await ev("""(function(){var u=document.getElementById('ugglaplats').getBoundingClientRect(), bad=[];
          document.querySelectorAll('#h4atom .a5-hud, #tiles, .o-traffic, #trafik, .h4-traffic').forEach(function(e){var r=e.getBoundingClientRect();
            if(r.width&&r.right>u.left+4&&r.left<u.right-4&&r.bottom>u.top+4&&r.top<u.bottom-4) bad.push(e.id||e.className);});
          return {u:[Math.round(u.left),Math.round(u.top),Math.round(u.right),Math.round(u.bottom)], bad:bad};})()""")
        rec('Platsen nere till höger krockar inte med atomen eller favoriterna', not geo['bad'] and geo['u'][2] <= 1920 and geo['u'][3] <= 1080, geo)
        rec('Ingen ogenomskinlig ruta bakom ugglan', await ev("getComputedStyle(document.getElementById('ugglaplats')).backgroundColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(document.querySelector('.uggla')).backgroundColor === 'rgba(0, 0, 0, 0)'"))
        print('fel på sidan:', errs[:5])
        rec('Inga JavaScript-fel', not errs, errs[:3])
        json.dump(R, open(f'{OUT}/results.json', 'w'), ensure_ascii=False, indent=1)
        await br.close()
        print('%d av %d godkända' % (sum(1 for r in R if r['ok']), len(R)))

asyncio.run(main())
