"""O.R.T.I.:s kärna i Kontrollrum v5 (docs/karna.md): hela flödet genom de riktiga vägarna. Mobilens mikrofonpaket via reläet
(koppla.js), frågan, Claude (låtsad, fördröjd), talet (Orti._sim: samma bild som rösten, ljudkurva ur texten), avbrott och fel.

Kör från repots rot, med testservern igång:
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/office/karna_test.py [/tmp/karna] [reduce]
"""
import asyncio, sys, os, json, time
ARGS = sys.argv[1:]; sys.argv = sys.argv[:1]
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
os.chdir(os.path.join(HERE, '..', '..'))
import test as T
from playwright.async_api import async_playwright

OUT = ARGS[0] if ARGS and ARGS[0] != 'reduce' else '/tmp/karna'
REDUCE = 'reduce' in ARGS
R = []
def rec(name, ok, note=''):
    R.append({'test': name, 'ok': bool(ok), 'note': str(note)[:300]})
    print(('✓ ' if ok else '✗ ') + name + ('  — ' + str(note)[:240] if note else ''), flush=True)

CLAUDE = {'delay': 2.5, 'status': 200, 'text': 'It is twelve minutes past ten, Sir. Your next meeting is with Invacare at a quarter to eleven.'}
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

SNAP = """(function(){var k=OrtiKarna.debug(), o=Orti._state(), on=document.querySelector('#orti .lamp.on');
  return {s:k.state, w:k.w, pulse:k.pulse, act:k.act, voice:k.voice, mic:k.mic, wave:k.wave, ost:o.status, lamp:on?on.className.split(' ')[1]:'', calm:k.calm,
          say:(document.querySelector('#orti .orti-tag .say')||{}).textContent||'',
          note:(document.querySelector('#orti .orti-tag .note')||{}).textContent||''};})()"""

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
        await pg.add_init_script(T.init(T.RELAY).replace("look: 'v4'", "look: 'v5'"))
        await pg.clock.install(time=T.at(10, 12) / 1000)
        await pg.clock.resume()
        await pg.goto(T.BASE + '/kontor/index.html')
        await pg.wait_for_function('window.Holo4 && Holo4.isRunning() && window.Orti && window.Koppla && window.OrtiKarna', timeout=30000)
        await pg.wait_for_timeout(8000)
        ev = pg.evaluate
        await ev("""(function(){var c={}; try{c=JSON.parse(localStorage.getItem('fmtv.search')||'{}')||{};}catch(e){} c.claude='test-key';
                   localStorage.setItem('fmtv.search', JSON.stringify(c)); Orti._sim(true);})()""")
        topic = await ev('Koppla.ensure()')
        await pg.wait_for_timeout(2500)   # EventSource ansluter
        url = T.RELAY + topic + '-tv'
        async def phone(o):   # som O.R.T.I. Connect: POST till TV:ns fjärrämne
            await ev("([u, b]) => fetch(u, {method: 'POST', body: b})", [url, json.dumps(o)])
        async def snap(): return await ev(SNAP)
        async def shot(name): await pg.screenshot(path=f'{OUT}/{name}.png')
        async def wait_state(st, ms=6000):
            t0 = time.time()
            while time.time() - t0 < ms / 1000:
                s = await snap()
                if s['s'] == st: return s, round((time.time() - t0) * 1000)
                await pg.wait_for_timeout(60)
            return await snap(), None

        # Vila (en automatisk hälsning kan pågå när sidan startat: tysta den först)
        for _ in range(8):
            await ev("Orti.stop()")
            await pg.wait_for_timeout(1500)
            if (await snap())['s'] == 'idle': break
        print('sagt vid start:', await ev("(document.querySelector('#orti .orti-cap')||{}).textContent"))
        await pg.wait_for_timeout(400)
        s = await snap()
        rec('Vila: "O.R.T.I. i vila", lampan Vila, kärnan lugn, ljudvågen platt', s['s'] == 'idle' and s['lamp'] == 'redo' and s['act'] < 0.05
            and s['say'] == 'O.R.T.I. i vila' and s['wave'] < 0.02, s)
        p1 = (await ev('OrtiKarna.debug().pulse')); await pg.wait_for_timeout(1600); p2 = await ev('OrtiKarna.debug().pulse')
        rec('Vila: kärnan andas långsamt (pulsen ändras, inom 0,18–0,30)' if not REDUCE else 'Vila (minskad rörelse): ingen andning',
            (0.17 <= p1 <= 0.31 and 0.17 <= p2 <= 0.31 and abs(p1 - p2) > 0.003) if not REDUCE else abs(p1 - p2) < 0.001, [p1, p2])
        ph1 = await ev('Holo4.karna() && OrtiKarna.debug()'); await shot('1-vila')

        # Lyssnar: mobilens mikrofon på, nivåer som tal (tyst – ord – paus – ord)
        mic_id = 'm1'
        await phone({'t': 'omic', 's': 'on', 'id': mic_id})
        s, ms = await wait_state('listening')
        rec('Mikrofonen på (mobilen → reläet → koppla.js): "O.R.T.I. lyssnar", guldlampan', s['s'] == 'listening' and s['lamp'] == 'lyssnar' and s['say'] == 'O.R.T.I. lyssnar', [s, ms])
        word = [5, 8, 30, 62, 80, 71, 55, 66, 85, 60, 35, 12, 6, 4, 3]
        quiet = [3] * 15
        peak, low = 0, 1
        for i, pk in enumerate([word, word, quiet, word]):
            await phone({'t': 'omic', 's': 'lv', 'id': mic_id, 'l': pk})
            for _ in range(6):
                await pg.wait_for_timeout(100)
                m = (await snap())['mic']
                if i < 2: peak = max(peak, m)
                if i == 2: low = min(low, m)
            if i == 1: await shot('2-lyssnar')
        rec('Lyssnar: kärnan följer mikrofonens nivå (upp vid ord, ner i pausen)', peak > 0.35 and low < peak * 0.6, {'peak': peak, 'paus': low})
        rec('Lyssnar: ljudvågen följer mikrofonen', (await snap())['wave'] > 0.1, (await snap())['wave'])
        # Utjämning: hur mycket nivån hoppar mellan två bildrutor
        jumps = await ev("""new Promise(function(res){var last=null,mx=0,n=0;var id=setInterval(function(){var m=OrtiKarna.debug().mic;
            if(last!==null) mx=Math.max(mx,Math.abs(m-last)); last=m; if(++n>25){clearInterval(id);res(mx);}},33);})""")
        rec('Lyssnar: utjämnad (största hopp per 33 ms < 0,2)', jumps < 0.2, jumps)

        # Mikrofonen av: tystnad är inte att tänka. TÄNKER först när frågan kommer fram.
        await phone({'t': 'omic', 's': 'off', 'id': mic_id, 'q': 1})
        s, ms = await wait_state('idle', 3000)
        rec('Mikrofonen av: VILA (tystnad betyder inte TÄNKER)', s['s'] == 'idle' and s['lamp'] == 'redo', [s, ms])
        await phone({'t': 'omic', 's': 'lv', 'id': mic_id, 'l': word})   # sent paket efter av
        await pg.wait_for_timeout(500)
        rec('Ett sent mikrofonpaket efter av startar inte LYSSNAR igen', (await snap())['s'] == 'idle')
        await ev("Orti._sim(true, 1500)")   # uppspelningen börjar 1,5 s efter svaret (rösten skapas först)
        await ev("""window.__tm = new Promise(function(res){var a=0,t0=Date.now(),id=setInterval(function(){var o=Orti._state(), k=OrtiKarna.state();
            if(!a&&o.current){a=Date.now(); window.__tmk=k;} if(a&&o.status==='talar'){clearInterval(id);res({svar:a-t0,talar:Date.now()-a,innan:window.__tmk});}
            if(Date.now()-t0>12000){clearInterval(id);res({svar:a?a-t0:-1,talar:-1});}},10);}); 1""")
        await phone({'t': 'orti', 'q': 'vad händer härnäst'})
        await pg.wait_for_timeout(900)
        s = await snap(); await shot('3-tanker')
        rec('Tänker medan Claude svarar: jämn bearbetning, samlad puls', s['s'] == 'thinking' and s['w']['thinking'] > 0.8, s)
        tp = await ev("""new Promise(function(res){var a=[],n=0;var id=setInterval(function(){a.push(OrtiKarna.debug().pulse); if(++n>40){clearInterval(id);res([Math.min.apply(0,a),Math.max.apply(0,a)]);}},50);})""")
        rec('Tänker: pulsen går i takt (min–max inom 0,3–0,72)', 0.29 <= tp[0] and tp[1] <= 0.72 and tp[1] - tp[0] > 0.05, tp)
        # Mät i sidan: när svaret finns (current) och när läget blir talar (setStatus vid uppspelningens start)
        tm = await ev("window.__tm")
        await pg.wait_for_timeout(300)
        s = await snap()
        rec('TALAR först när ljudet börjar spela (1,5 s efter att svaret kom), inte när texten kom; under tiden TÄNKER', 1400 <= tm['talar'] <= 1700 and tm.get('innan') == 'thinking', tm)
        rec('Uppspelningen: "O.R.T.I. talar", lampan Talar', s['s'] == 'speaking' and s['lamp'] == 'talar' and s['say'] == 'O.R.T.I. talar', s)
        await ev("Orti._sim(true, 0)")
        vals = []
        for i in range(30):
            await pg.wait_for_timeout(70)
            vals.append((await snap())['voice'])
            if i == 12: await shot('4-talar')
        rec('Talar: kärnan och ringarna följer talets nivå (varierar, pauser lugnare)', max(vals) > 0.35 and min(vals[5:]) < max(vals) * 0.6, [round(min(vals), 2), round(max(vals), 2)])
        rec('Talar: ljudvågen följer talet', (await snap())['wave'] > 0.1, (await snap())['wave'])
        cap = await ev("""(function(){var c=document.querySelector('#orti .orti-cap').getBoundingClientRect(), a=document.querySelector('#h4atom .a5-hud').getBoundingClientRect();
           return {cap:[Math.round(c.left),Math.round(c.top),Math.round(c.right),Math.round(c.bottom)], hud:[Math.round(a.left),Math.round(a.top),Math.round(a.right),Math.round(a.bottom)],
           text:document.querySelector('#orti .orti-cap').textContent, op:getComputedStyle(document.querySelector('#orti .orti-cap')).opacity};})()""")
        rec('Texten under kärnan: synlig, fri från atomen och HUD-ringen', cap['cap'][1] > cap['hud'][3] + 20 and cap['text'], cap)
        s, ms = await wait_state('idle', 15000)
        rec('Talet slut: tillbaka till VILA', s['s'] == 'idle' and s['lamp'] == 'redo', [s, ms])
        await pg.wait_for_timeout(900); await shot('5-vila-igen')

        # Mikrofonen öppen medan O.R.T.I. talar: kärnan följer talet; när talet är slut och mikrofonen fortfarande är på: LYSSNAR
        await ev("Orti.test()")
        await wait_state('speaking', 4000)
        await phone({'t': 'omic', 's': 'on', 'id': 'm2'})
        await pg.wait_for_timeout(700)
        s = await snap(); o = await ev('Orti._state()')
        rec('Mikrofonen på medan den talar: talet fortsätter, kärnan följer talet', s['s'] == 'speaking' and s['lamp'] == 'talar' and o['current'], [s, o])
        for _ in range(20):   # håll mikrofonen vid liv (som mobilen gör var 0,6 s)
            await phone({'t': 'omic', 's': 'lv', 'id': 'm2', 'l': quiet})
            await pg.wait_for_timeout(400)
            if (await snap())['s'] == 'listening': break
        s = await snap()
        rec('Talet slut med mikrofonen på: LYSSNAR', s['s'] == 'listening', s)
        await phone({'t': 'omic', 's': 'off', 'id': 'm2', 'q': 0})
        s, ms = await wait_state('idle', 3000)
        rec('Mikrofonen av utan fråga (hörde inget): VILA', s['s'] == 'idle', [s, ms])
        # Avbrott: Stoppa medan den talar och mikrofonen är på → det nya läget (LYSSNAR)
        await ev("Orti.test()")
        await wait_state('speaking', 4000)
        await phone({'t': 'omic', 's': 'on', 'id': 'm2b'})
        await pg.wait_for_timeout(500)
        await phone({'t': 'orti', 'q': 'tyst'})
        s, ms = await wait_state('listening', 3000)
        o = await ev('Orti._state()')
        rec('Avbrott (Stoppa) medan den talar, mikrofonen på: talet slutar, LYSSNAR', s['s'] == 'listening' and not o['current'], [s, o, ms])
        await phone({'t': 'omic', 's': 'off', 'id': 'm2b'})
        await wait_state('idle', 3000)

        # Avbrott 2: "tyst" medan Claude tänker → svaret sägs aldrig
        CLAUDE['delay'] = 3.0
        await phone({'t': 'orti', 'q': 'berätta något långt'})
        await wait_state('thinking', 3000)
        await pg.wait_for_timeout(600)
        await phone({'t': 'orti', 'q': 'tyst'})
        s, ms = await wait_state('idle', 3000)
        await pg.wait_for_timeout(3500)
        s2 = await snap(); o = await ev('Orti._state()')
        rec('Avbrott: "tyst" medan den tänker → VILA, det sena svaret sägs inte', s['s'] == 'idle' and s2['s'] == 'idle' and not o['current'], [s, s2, o])

        # Avbrott 3: mobilen tappar kontakten mitt i (inget "av") → VILA efter ~3 s
        await phone({'t': 'omic', 's': 'on', 'id': 'm3'})
        await wait_state('listening', 3000)
        t0 = time.time()
        s, ms = await wait_state('idle', 6000)
        rec('Mikrofonen tappad (inget av): VILA av sig själv inom 4 s', s['s'] == 'idle' and ms is not None and ms < 4500, ms)

        # Claude svarar inte (fel): reglerna svarar, inget fastnar i TÄNKER
        CLAUDE['delay'] = 0.5; CLAUDE['status'] = 500
        await phone({'t': 'orti', 'q': 'vad är klockan'})
        await pg.wait_for_timeout(700)
        s, ms = await wait_state('idle', 12000)
        rec('Claude fel → reglernas svar → VILA (inte fast i TÄNKER)', s['s'] == 'idle', [s, ms])
        CLAUDE['status'] = 200

        # Röstfel (ingen röst i webbläsaren utan simulering): FEL, sedan VILA
        await ev("Orti._sim(false)")
        await ev("Orti.test()")
        s, ms = await wait_state('error', 3000)
        await pg.wait_for_timeout(400); await shot('6-fel')
        rec('Röstfel: FEL-läget (ingen lampa tänd, texten bredvid), lugnt guld', s['s'] == 'error' and s['lamp'] == '' and s['note'], [s, ms])
        s, ms = await wait_state('idle', 10000)
        rec('Efter fel: tillbaka till VILA', s['s'] == 'idle', [s, ms])
        await ev("Orti._sim(true)")

        # Hög ljudnivå: mikrofonen på max (99) och talet på max (en kurva med bara ettor, direkt till kärnan för provet)
        await phone({'t': 'omic', 's': 'on', 'id': 'm9'})
        for _ in range(5):
            await phone({'t': 'omic', 's': 'lv', 'id': 'm9', 'l': [99] * 15}); await pg.wait_for_timeout(500)
        await shot('7-lyssnar-max')
        await phone({'t': 'omic', 's': 'off', 'id': 'm9'}); await wait_state('idle', 3000)
        await ev("OrtiKarna.status('talar'); OrtiKarna.voiceEnv(Array.apply(null, Array(400)).map(function(){return 1;}))")
        await pg.wait_for_timeout(1500); await shot('8-talar-max')
        hv = await snap()
        await ev("OrtiKarna.voiceEnv(null); OrtiKarna.status('redo')")
        rec('Hög ljudnivå: kärnan reagerar fullt (nivå ~1)', hv['voice'] > 0.9, hv['voice'])
        # Ljuset: kärnans mitt aldrig vitbränd i något läge (skärmbilderna)
        from PIL import Image
        bright = {}
        for n in ['1-vila', '2-lyssnar', '3-tanker', '4-talar', '6-fel', '7-lyssnar-max', '8-talar-max']:
            im = Image.open(f'{OUT}/{n}.png').convert('RGB').crop((900, 408, 1020, 528))
            px = list(im.get_flattened_data()) if hasattr(im, 'get_flattened_data') else list(im.getdata())
            white = sum(1 for r, g, b in px if r > 245 and g > 245 and b > 245) / len(px)
            mx = max(max(c) for c in px)
            avg = sum(sum(c) for c in px) / len(px) / 3
            bright[n] = {'vita': round(white * 100, 2), 'max': mx, 'medel': round(avg, 1)}
        rec('Kärnan bränns aldrig vit (< 0,5 % nästan vita pixlar i mitten, alla lägen)', all(v['vita'] < 0.5 for v in bright.values()), bright)

        # Överlapp: statustaggen mot rubrikraden och knapparna
        ov = await ev("""(function(){var t=document.querySelector('#orti .orti-tag').getBoundingClientRect(), bad=[];
          document.querySelectorAll('#h4bar span, #buttons .button, #buttons > *').forEach(function(e){var r=e.getBoundingClientRect(); if(r.width&&r.right>t.left&&r.left<t.right&&r.bottom>t.top&&r.top<t.bottom) bad.push(e.className||e.tagName);});
          return {tag:[Math.round(t.left),Math.round(t.top),Math.round(t.right),Math.round(t.bottom)], bad:bad};})()""")
        rec('Statuslamporna krockar inte med rubriken eller knapparna', not ov['bad'], ov)
        print('fel på sidan:', errs[:5])
        rec('Inga JavaScript-fel', not errs, errs[:3])
        json.dump(R, open(f'{OUT}/results.json', 'w'), ensure_ascii=False, indent=1)
        await br.close()

asyncio.run(main())
