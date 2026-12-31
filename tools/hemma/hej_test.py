"""Hej ORTI på Paddan (tv/hemstyr.js, tv/orti.js), utan ljud: appen och Home Assistants svar är låtsade.
Tyst när inget hördes, lyssnar igen direkt när ordet hörs två gånger, avbryter sig själv, och tyst i nattläget.

Kör från repots rot:
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/hemma/mockhass.py 8124 &
    python3 tools/hemma/hej_test.py"""
import asyncio, os, sys, json
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'office')); sys.argv = sys.argv[:1]
import test as T
from playwright.async_api import async_playwright
R = []
def rec(n, ok, note=''):
    R.append(ok); print(('✓ ' if ok else '✗ ') + n + ('  — ' + str(note)[:200] if note else ''))

APP = """window.__n={done:0,tal:[],natt:false};window.FMTVAndroid={hejOrti:function(){return 'ok'},hejOrtiDone:function(){__n.done++},
hejOrtiNow:function(){return true},ortiVoices:function(){return '{"ready":true,"voices":[]}'},ortiSpeak:function(j){__n.tal.push(JSON.parse(j).text);return true},ortiStop:function(){__n.stopp=1}};"""

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessRespectPreflightResults'])
        ctx = await br.new_context(viewport={'width': 1920, 'height': 1200})
        await ctx.route('**/*', T.router)
        async def idx(route):
            r = await route.fetch(); b = await r.text()
            await route.fulfill(response=r, body=b.replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/padda.js"></script>'))
        await ctx.route('**/tv/index.html', idx)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        prefs = {'hass.url': 'http://localhost:8124', 'hass.token': 'test', 'orti.provider': 'standard', 'natt.av': True, 'orti.greet': False}
        flags = {'padda.init': '1', 'padda.v5lite': '1', 'padda.uggla': '1', 'padda.fish': '1', 'padda.hem3d': '1'}
        await pg.add_init_script(APP + "localStorage.setItem('fmtv.prefs', %s);var f=%s;for(var k in f)localStorage.setItem(k,f[k]);" % (json.dumps(json.dumps(prefs)), json.dumps(flags)))
        await pg.goto(T.BASE + '/tv/index.html', wait_until='domcontentloaded')
        await pg.wait_for_function('window.HemStyr && window.Hass && window.Orti && HemStyr.isOpen()', timeout=60000)
        ev = pg.evaluate
        await ev("Hass.reconnect(); Hass.start()")
        await pg.wait_for_function("Hass.status()==='ok'", timeout=15000)
        await pg.wait_for_timeout(1500)
        # Assist: händelserna skickas för hand
        await ev("Hass.stream=function(m,on){if(m.type==='assist_pipeline/run'){window.__on=function(t,d){on(null,{type:t,data:d||{}})};return 77}return 0};Hass.binary=function(){};Orti.stop()")
        wake = "HejOrti._native({ev:'wake',word:'Hej ORTI'})"
        nytt = "Orti.stop();Orti._native({id:'x',ev:'end'});__n.tal=[];__n.done=0"
        await ev(nytt); await ev(wake)
        await ev("__on('run-start',{runner_data:{stt_binary_handler_id:1}});__on('error',{code:'stt-no-text-recognized'})")
        await pg.wait_for_timeout(700)
        rec('inget hördes (tv:n väckte den): den pratar inte', await ev("__n.tal.length") == 0, await ev("__n.tal"))
        await ev(nytt); await ev(wake)
        await ev("__on('run-start',{runner_data:{stt_binary_handler_id:1}});__on('stt-end',{stt_output:{text:'vad är klockan'}})")
        fore = await ev("__n.done"); await ev(wake)
        rec('ordet hörs igen medan svaret tas fram: lyssnar vidare direkt', await ev("__n.done") > fore)
        await ev("__on('intent-end',{intent_output:{response:{speech:{plain:{speech:'Klockan är tolv.'}}}}});__on('run-end')")
        await pg.wait_for_timeout(700)
        rec('ett riktigt svar sägs högt', 'olv' in ' '.join(await ev("__n.tal")), await ev("__n.tal"))
        await ev(wake); rec('Hej ORTI medan den pratar: den tystnar och lyssnar', not await ev("Orti.isSpeaking()"))
        await ev("__on('error',{code:'stt-no-text-recognized'})")
        await ev(nytt); await ev("PaddanNatt.nu=function(){return true};Orti.say('Mål för Barça!')"); await pg.wait_for_timeout(700)
        rec('nattläget: den pratar inte', await ev("__n.tal.length") == 0, await ev("__n.tal"))
        await ev("Orti.say('Påminnelse: flyget', true)"); await pg.wait_for_timeout(700)
        rec('nattläget: kalenderns påminnelser hörs', await ev("__n.tal.length") == 1, await ev("__n.tal"))
        await ev(nytt); await ev("window.__on=null"); await ev(wake); await pg.wait_for_timeout(500)
        rec('nattläget: väckordet startar inget', await ev("window.__on===null && __n.done>0"))
        rec('inga JavaScript-fel', not errs, errs[:3])
        await br.close()
    print('%d av %d' % (sum(R), len(R))); sys.exit(0 if all(R) else 1)
asyncio.run(main())
