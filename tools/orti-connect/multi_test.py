"""Flera enheter samtidigt (dator, iPad, mobil) mot jobbets TV, med fem TV:ar i varje (tio ämnen: reläet tar 8 per
anslutning, Conn.group delar upp). Alla tre ska vara anslutna hela tiden. Mot mockserver.py på 8800."""
import asyncio, sys, urllib.parse
R = []
def rec(name, ok, note=''):
    R.append(bool(ok)); print(('✓ ' if ok else '✗ ') + name + ('  — ' + str(note)[:200] if note else ''))
from playwright.async_api import async_playwright
BASE='http://localhost:8800'; RELAY=BASE+'/ntfy/'
async def router(route):
    u=route.request.url
    if '/v1/health' in u: return await route.fulfill(status=200, body='{"healthy":true}')
    if u.startswith(BASE): return await route.continue_()
    return await route.abort()
INIT="""(function(){ var c; Object.defineProperty(window, 'CONFIG', {configurable: true, get: function(){ return c; },
  set: function(v){ Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true}); v.phoneUrl = '%s'; c = v; }}); })();
  if (!localStorage.getItem('fmtv.prefs')) localStorage.setItem('fmtv.prefs', JSON.stringify({look:'v4', saverAfter: 99999}));""" % (RELAY, BASE+'/phone/index.html')
async def main():
    async with async_playwright() as p:
        br=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx=await br.new_context(viewport={'width':1920,'height':1080}); await ctx.route('**/*',router)
        async def idx(route):
            r=await route.fetch(); body=await r.text()
            await route.fulfill(response=r, body=body.replace('<script src="config.js"></script>','<script src="config.js"></script><script src="../android/kontor.js"></script>'))
        await ctx.route(BASE+'/kontor/index.html', idx)
        tv=await ctx.new_page(); await tv.add_init_script(INIT); await tv.goto(BASE+'/kontor/index.html')
        await tv.wait_for_function('window.Search && window.Koppla', timeout=30000); await tv.wait_for_timeout(5000)
        st=await tv.evaluate('Search.ensure()'); rt=await tv.evaluate('Koppla.ensure()')
        q='?relay='+urllib.parse.quote(RELAY,safe='')
        phones=[]
        for i in range(3):
            c=await br.new_context(viewport={'width':440,'height':900}); await c.route('**/*',router)
            ph=await c.new_page(); ph.on('console', lambda m, i=i: print(i, m.text) if 'rror' in m.text else None)
            await ph.goto(BASE+'/phone/index.html'+q+'#'+st+'&r='+rt); phones.append(ph)
            await ph.wait_for_timeout(1500)
        import random, string
        def rnd(n): return ''.join(random.choice(string.ascii_letters+string.digits) for _ in range(n))
        for ph in phones:   # fyra TV:ar till (hemma, kompisen): tio ämnen
            for i in range(4):
                await ph.evaluate("([s, r]) => { ORTIConnect.Devices.adopt(s, r); }", ['fmtv-'+rnd(24), 'fmtv-r-'+rnd(24)])
            await ph.evaluate("ORTIConnect.Conn.open(true)")
        await phones[0].wait_for_timeout(6000)
        rec('Tio ämnen per enhet (fem TV:ar)', await phones[0].evaluate('ORTIConnect.Conn.topics().length') == 10)
        ok = True
        await tv.evaluate('CommandSaver.show()')
        for t in range(6):
            s=[await ph.evaluate('ORTIConnect.Conn.devState(ORTIConnect.S.devices[0])') for ph in phones]
            ok = ok and s == ['connected'] * 3
            if s != ['connected'] * 3: print('  ', t, s)
            await phones[t%3].evaluate("ORTIConnect.Conn.hello(ORTIConnect.S.devices[0])")
            await phones[0].wait_for_timeout(5000)
        rec('Tre enheter samtidigt: alla anslutna hela tiden', ok)
        rec('Hälsningarna väcker inte skärmsläckaren på jobbet (Command Center kvar)', await tv.evaluate('CommandSaver.isOn()') is True)
        await tv.evaluate("window.__k = 0; window.addEventListener('keydown', function (e) { if (e.fromPhone) window.__k++; }, true)")
        for ph in phones:
            await ph.evaluate("ORTIConnect.Conn.send(ORTIConnect.S.devices[0], 'r', {t: 'key', k: 'right'})")
        await tv.wait_for_timeout(3000)
        k = await tv.evaluate('window.__k')
        rec('Fjärren från alla tre når TV:n', k == 3, k)
        await br.close()
    print('%d/%d godkända' % (sum(R), len(R)))
    raise SystemExit(0 if all(R) else 1)
asyncio.run(main())
