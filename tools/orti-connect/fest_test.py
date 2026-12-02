"""Högtider och nedräkning från O.R.T.I. Connect (System → Högtider och nedräkning, Fest i phone/connect.js) till
festive.js på TV:n hemma (tv/), jobbets TV (kontor/) och kompisens projektor (kompis/), via låtsad ntfy.

    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/orti-connect/fest_test.py"""
import asyncio, datetime, os, urllib.parse
from playwright.async_api import async_playwright

BASE = 'http://localhost:8800'
RELAY = BASE + '/ntfy/'
R = []
TZ = datetime.timezone(datetime.timedelta(hours=1))
NOW = datetime.datetime(2026, 12, 2, 12, 0, tzinfo=TZ).timestamp()


def rec(name, ok, note=''):
    R.append(bool(ok))
    print(('✓ ' if ok else '✗ ') + name + ('  — ' + str(note)[:220] if note else ''))


async def router(route):
    u = route.request.url
    if '/v1/health' in u:
        return await route.fulfill(status=200, body='{"healthy":true}')
    if u.startswith(BASE):
        return await route.continue_()
    return await route.abort()


def tv_init(phone):
    return """(function(){ var c; Object.defineProperty(window, 'CONFIG', {configurable: true, get: function(){ return c; },
      set: function(v){ Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true}); v.phoneUrl = '%s'; c = v; }}); })();
      if (!localStorage.getItem('fmtv.prefs')) localStorage.setItem('fmtv.prefs', JSON.stringify({look:'v4', h4night:'off', saverAfter: 99999}));""" % (RELAY, phone)


async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        phone = BASE + '/phone/index.html'
        errs = []

        async def tv(folder, extra):
            ctx = await br.new_context(viewport={'width': 1920, 'height': 1080}, timezone_id='Europe/Stockholm')
            await ctx.route('**/*', router)
            if extra:
                async def idx(route, extra=extra):
                    r = await route.fetch(); body = await r.text()
                    body = body.replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/%s"></script>' % extra)
                    await route.fulfill(response=r, body=body)
                await ctx.route(BASE + '/%s/index.html' % folder, idx)
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(folder + ': ' + str(e)))
            await pg.add_init_script(tv_init(phone))
            await pg.clock.install(time=NOW); await pg.clock.resume()
            await pg.goto(BASE + '/%s/index.html' % folder)
            await pg.wait_for_function('window.Festive && window.Search', timeout=30000)
            await pg.wait_for_timeout(4000)
            return pg

        hem = await tv('tv', '')
        job = await tv('kontor', 'kontor.js')
        kom = await tv('kompis', 'kompis.js')
        rec('Grupperna i festive.js', [await x.evaluate('Festive.group') for x in (hem, job, kom)] == ['hemma', 'kontor', 'kompis'])
        rec('Utan lista: GTA VI och Avengers som förut (nedräkningen 14 dagar)', 'Avengers: Doomsday om 14 dagar' in await job.evaluate('Festive.countdown()'),
            await job.evaluate('Festive.countdown()'))

        pc = await br.new_context(viewport={'width': 440, 'height': 956}, device_scale_factor=2, is_mobile=True, has_touch=True, timezone_id='Europe/Stockholm')
        await pc.route('**/*', router)
        ph = await pc.new_page()
        ph.on('pageerror', lambda e: errs.append('mobilen: ' + str(e)))
        await ph.clock.install(time=NOW); await ph.clock.resume()
        q = '?relay=' + urllib.parse.quote(RELAY, safe='')
        st = await hem.evaluate('Search.ensure()'); rt = await hem.evaluate('Koppla.ensure()')
        await ph.goto(phone + q + '#' + st + '&r=' + rt + '&tab=system')
        await ph.wait_for_timeout(3000)
        for x in (job, kom):
            # Kompisens search.js har ingen ensure(): sökämnet skapas när Mobilen öppnas, här direkt
            s2 = await x.evaluate("Search.ensure ? Search.ensure() : (Search._cfg.topic || (Search._cfg.topic = 'fmtv-kompis' + Date.now()), Search._relay('%s'), Search._cfg.topic)" % RELAY)
            r2 = await x.evaluate('window.Koppla && Koppla.ensure ? Koppla.ensure() : ""')
            await ph.evaluate("h => { location.hash = h; }", '#' + s2 + ('&r=' + r2 if r2 else '') + '&tab=system')
            await ph.wait_for_timeout(3000)
        await ph.evaluate("ORTIConnect.S.devices.forEach(function(d){ ORTIConnect.Conn.hello(d); })")
        await ph.wait_for_timeout(4000)
        n = await ph.evaluate('ORTIConnect.S.devices.length')
        rec('Tre TV:ar i mobilen', n == 3, n)
        await ph.evaluate("ORTIConnect.UI.show('system')")
        await ph.wait_for_timeout(800)
        rows = await ph.evaluate("Array.prototype.map.call(document.querySelectorAll('#sys-fest .frow .ft'), function(e){return e.textContent;})")
        rec('Panelen visar nedräkningarna och högtiderna i datumordning', rows[:2] == ['GTA VI', 'Avengers: Doomsday'] and 'Lucia' in rows and rows.index('Lucia') < rows.index('Julafton'), rows[:8])

        # Ny egen dag i dag, bara på jobbet
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#sys-fest > .btn'), function(b){return b.textContent==='+ Ny dag';})[0].click()")
        await ph.wait_for_timeout(500)
        await ph.fill('#sys-fest .fform .ffield input[type=text]', 'Myloc-dagen')
        await ph.evaluate("""(function(){ var f = document.querySelector('#sys-fest .fform');
          Array.prototype.forEach.call(f.querySelectorAll('.fchips .chip'), function(b){ if (b.textContent !== 'Jobbet') b.click(); });
          f.querySelector('select').value = 'confetti';
          Array.prototype.filter.call(f.querySelectorAll('.btn'), function(b){return b.textContent==='Spara';})[0].click(); })()""")
        await ph.wait_for_timeout(5000)
        t = [await x.evaluate('(Festive.today()||{}).name || ""') for x in (hem, job, kom)]
        rec('Egen dag bara på jobbet: syns där, inte hemma eller hos kompisen', t == ['', 'Myloc-dagen', ''], t)
        rec('Jobbets TV får animationen som valdes', await job.evaluate('(Festive.today()||{}).anim') == 'confetti')
        rev = await ph.evaluate('ORTIConnect.Fest.doc.rev')
        rec('Alla tre TV:ar har listan (samma version)', [await x.evaluate('Festive.rev()') for x in (hem, job, kom)] == [rev] * 3, rev)

        # Nedräkningen: Avengers syns bara 10 dagar innan och inte hos kompisen
        await ph.evaluate("""(function(){ var c = ORTIConnect.Fest.cur(); var a = c.cd.filter(function(x){return x.id==='avengers';})[0];
          a.before = 10; ORTIConnect.Fest.changed(); })()""")
        await ph.wait_for_timeout(4000)
        cd = [await x.evaluate('Festive.countdown()') for x in (hem, job, kom)]
        rec('Nedräkning 10 dagar innan: Avengers syns inte 14 dagar före', all('Avengers' not in c for c in cd), cd)
        await ph.evaluate("""(function(){ var c = ORTIConnect.Fest.cur(); var a = c.cd.filter(function(x){return x.id==='avengers';})[0];
          a.before = 30; a.where = ['hemma', 'kontor']; ORTIConnect.Fest.changed(); })()""")
        await ph.wait_for_timeout(4000)
        cd = [await x.evaluate('Festive.countdown()') for x in (hem, job, kom)]
        rec('Nedräkning hemma och på jobbet, inte hos kompisen', 'Avengers' in cd[0] and 'Avengers' in cd[1] and 'Avengers' not in cd[2], cd)

        # Högtid avslagen hemma med knappen i listan, och ny animation på jobbet
        await ph.evaluate("""(function(){ var r = Array.prototype.filter.call(document.querySelectorAll('#sys-fest .frow'), function(r){return r.querySelector('.ft').textContent==='Lucia';})[0];
          Array.prototype.filter.call(r.querySelectorAll('.chip'), function(b){return b.textContent==='Hemma';})[0].click(); })()""")
        await ph.wait_for_timeout(4000)
        await ph.evaluate("""(function(){ var c = ORTIConnect.Fest.cur(); c.hol['Lucia'].anim = 'candles'; ORTIConnect.Fest.changed(); })()""")
        await ph.wait_for_timeout(4000)
        lucia = datetime.datetime(2026, 12, 13, 12, 0, tzinfo=TZ).timestamp()
        for x in (hem, job):
            await x.clock.set_system_time(lucia)
        l = [await x.evaluate('Festive.today()') for x in (hem, job)]
        rec('Lucia avslagen hemma, kvar på jobbet med ny animation', l[0] is None and l[1] and l[1]['name'] == 'Lucia' and l[1]['anim'] == 'candles', l)
        chips = await ph.evaluate("""(function(){ var r = Array.prototype.filter.call(document.querySelectorAll('#sys-fest .frow'), function(r){return r.querySelector('.ft').textContent==='Lucia';})[0];
          return Array.prototype.map.call(r.querySelectorAll('.chip'), function(b){return b.className.indexOf(' on')>=0;}); })()""")
        rec('Mobilen visar Lucia av hemma och på på jobbet och hos kompisen', chips == [False, True, True], chips)
        for x in (hem, job):   # tillbaka till i dag (TV:n struntar i meddelanden som ser gamla ut)
            await x.clock.set_system_time(NOW)

        # Mobilen tappar sin lista: hämtar den från en TV
        await ph.evaluate("localStorage.removeItem('fmtv.fest'); ORTIConnect.Fest.doc = null; ORTIConnect.S.devices.forEach(function(d){ ORTIConnect.Conn.hello(d); })")
        await ph.wait_for_timeout(5000)
        back = await ph.evaluate('ORTIConnect.Fest.doc && [ORTIConnect.Fest.doc.rev, ORTIConnect.Fest.doc.own.length, ORTIConnect.Fest.doc.hol.Lucia.off]')
        rec('Ny mobil (tom lista): hämtar listan från TV:n', back and back[1] == 1 and back[2] == ['hemma'], back)

        # Ogiltig lista: TV:n behåller sin
        await ph.evaluate("ORTIConnect.Conn.send(ORTIConnect.S.devices[1], 's', {t: 'fest', doc: {rev: 'x'}}, {nocache: true})")
        await ph.wait_for_timeout(2500)
        rec('En trasig lista nekas, TV:n behåller sin', await job.evaluate('Festive.rev()') == back[0])

        # Prova en animation
        await ph.evaluate("(function(){ var d = ORTIConnect.S.devices.filter(function(x){return x.grp==='kontor';})[0]; ORTIConnect.UI.use(d); ORTIConnect.Fest.tryOn('newyear', 'Provar', false, ''); })()")
        await ph.wait_for_timeout(2500)
        rec('Prova på TV:n: animationen visas', await job.evaluate('(Festive.today()||{}).anim') == 'newyear')

        if os.environ.get('SHOT'):   # en bild av panelen, med Avengers uppfälld
            await ph.evaluate("ORTIConnect.Fest.open = 'cd:avengers'; ORTIConnect.Fest.draw(null, true)")
            await ph.wait_for_timeout(500)
            await ph.locator('#sys-fest').screenshot(path=os.environ['SHOT'])
        rec('Inga JavaScript-fel', not errs, errs[:3])
        await br.close()
    ok = sum(R)
    print('%d/%d godkända' % (ok, len(R)))
    raise SystemExit(0 if ok == len(R) else 1)


asyncio.run(main())
