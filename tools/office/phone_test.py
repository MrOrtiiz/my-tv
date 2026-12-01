"""O.R.T.I. Office Control i mobilappen (phone/office.js) mot jobbets riktiga startsida, via låtsad ntfy (mockserver.py).
Kontrollerar också att TV:n hemma inte laddar Office Control.

    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/office/phone_test.py"""
import asyncio, json, sys, urllib.parse
from playwright.async_api import async_playwright

BASE = 'http://localhost:8800'
RELAY = BASE + '/ntfy/'
R = []


def rec(name, ok, note=''):
    R.append(bool(ok))
    print(('✓ ' if ok else '✗ ') + name + ('  — ' + str(note)[:220] if note else ''))


async def router(route):
    u = route.request.url
    if '/v1/health' in u:   # reläets hälsosida (ntfy.sh eller den egna servern)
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

        tvc = await br.new_context(viewport={'width': 1920, 'height': 1080}, timezone_id='Europe/Stockholm')
        await tvc.route('**/*', router)
        tv = await tvc.new_page()
        await tv.add_init_script(tv_init(phone))
        await tv.goto(BASE + '/tv/index.html')
        await tv.wait_for_timeout(5000)
        h_st = await tv.evaluate('Search.ensure()'); h_rt = await tv.evaluate('Koppla.ensure()')

        kc = await br.new_context(viewport={'width': 1920, 'height': 1080}, timezone_id='Europe/Stockholm')
        await kc.route('**/*', router)

        async def kontor_index(route):
            r = await route.fetch(); body = await r.text()
            body = body.replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/kontor.js"></script>')
            await route.fulfill(response=r, body=body)
        await kc.route(BASE + '/kontor/index.html', kontor_index)
        kt = await kc.new_page()
        kerr = []
        kt.on('pageerror', lambda e: kerr.append(str(e)))
        await kt.add_init_script(tv_init(phone))
        await kt.goto(BASE + '/kontor/index.html')
        await kt.wait_for_function('window.Briefing && window.Koppla', timeout=30000)
        await kt.wait_for_timeout(4000)
        k_st = await kt.evaluate('Search.ensure()'); k_rt = await kt.evaluate('Koppla.ensure()')

        iphone = dict(viewport={'width': 440, 'height': 956}, device_scale_factor=2, is_mobile=True, has_touch=True, timezone_id='Europe/Stockholm')
        pc = await br.new_context(**iphone)
        await pc.route('**/*', router)
        ph = await pc.new_page()
        perr = []
        ph.on('pageerror', lambda e: perr.append(str(e)))
        await ph.goto(phone + '?relay=' + urllib.parse.quote(RELAY, safe='') + '#' + h_st + '&r=' + h_rt + '&tab=orti')
        await ph.wait_for_timeout(4000)
        home = await ph.evaluate("[!!window.OfficeControl, document.getElementById('officeCtl').hidden, ORTIConnect.Devices.cur().grp]")
        rec('TV:n hemma vald: Office Control laddas inte och syns inte', home[0] is False and home[1] is True and home[2] == 'hemma', home)

        await ph.evaluate("h => { location.hash = h; }", '#' + k_st + '&r=' + k_rt + '&tab=orti')
        await ph.wait_for_timeout(6000)
        job = await ph.evaluate("[!!window.OfficeControl, document.getElementById('officeCtl').hidden, ORTIConnect.Devices.cur().grp, ORTIConnect.Devices.cur().caps.office]")
        rec('Jobbets TV vald: Office Control laddas och syns (KONTOR, office från TV:n)', job == [True, False, 'kontor', True], job)
        tvmode = await kt.evaluate('Office.MODE_NAME[Lagen.current().mode]')
        dash = await ph.evaluate("(document.querySelector('#officeCtl .ocell .ov')||{}).textContent || ''")
        rec('Dashboard: arbetsläget som TV:n rapporterar', dash.startswith(tvmode), '%s / TV: %s' % (dash, tvmode))

        # Påminnelser: adressen till Genvägen i mobilen, och listan när Genvägen har skickat
        await ph.evaluate("document.querySelector('#officeCtl details:nth-of-type(4)').open = true; document.querySelector('#officeCtl .ohow').open = true")
        url = await ph.evaluate("(document.querySelector('#officeCtl .ohow input')||{}).value||''")
        src = await kt.evaluate('Uppdrag.source().url')
        rec('Mobilen visar TV:ns adress för Genvägen (Påminnelser)', url == src and '/orti-rem-' in url, url)
        topic = src.rsplit('/', 1)[1]
        await ph.evaluate("([u, b]) => fetch(u, {method: 'POST', body: b})", [RELAY + topic, 'ORTI|Jobb\nRing leverantören om rullstolar|2026-12-24T10:00:00+01:00|Hög|Ja|Nej|\nSkicka rapport|||Nej|Ja|'])
        await ph.wait_for_timeout(4500)
        tl = await kt.evaluate('Uppdrag.list().map(function(x){return x.t;})')
        rec('Påminnelser från Genvägen hamnar på TV:n', tl == ['Ring leverantören om rullstolar', 'Skicka rapport'], tl)
        pl = await ph.evaluate("Array.prototype.map.call(document.querySelectorAll('#officeCtl .otask .onm'), function(e){return e.textContent;})")
        rec('Mobilen visar listan från TV:n (bara läsning, inga ändraknappar)', 'Ring leverantören om rullstolar' in pl
            and await ph.evaluate("!document.querySelector('#officeCtl .otask-form') && !document.querySelector('#officeCtl .otask .chip')"), pl)

        # Arbetsläge, fokus, integritet
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .omodes .chip'), function(b){return b.textContent==='Lunch Mode';})[0].click()")
        await ph.wait_for_timeout(2500)
        c = await kt.evaluate('Lagen.current()')
        rec('Välj Lunch Mode i mobilen: TV:n byter (manuellt)', c['mode'] == 'lunch' and c['source'] == 'manual', c)
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .omodes .chip'), function(b){return b.textContent==='Automatiskt';})[0].click()")
        await ph.wait_for_timeout(2000)
        rec('Automatiskt läge tillbaka', await kt.evaluate("Lagen.current().source") != 'manual')
        await ph.evaluate("document.querySelector('#officeCtl details:nth-of-type(3)').open = true")
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .chip'), function(b){return b.textContent==='30 min';})[0].click()")
        await ph.wait_for_timeout(2500)
        f = await kt.evaluate('[Fokus.active(), Lagen.current().mode, Math.round(Fokus.state().len/60000)]')
        rec('Deep Focus 30 min från mobilen', f == [True, 'focus', 30], f)
        await ph.wait_for_timeout(1000)
        fx = await ph.evaluate("(document.querySelector('#officeCtl .obig')||{}).textContent||''")
        rec('Mobilen visar fokustiden', '30 min kvar' in fx or '29 min kvar' in fx, fx)
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .btn'), function(b){return b.textContent==='Avsluta';})[0].click()")
        await ph.wait_for_timeout(2500)
        rec('Avsluta fokus från mobilen', await kt.evaluate('Fokus.active()') is False)
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .row'), function(r){return r.querySelector('.lab') && r.querySelector('.lab').firstChild.textContent==='Integritetsläge';})[0].querySelector('.switch').click()")
        await ph.wait_for_timeout(2500)
        rec('Integritetsläge från mobilen', await kt.evaluate('Office.privacy()') is True)
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .row'), function(r){return r.querySelector('.lab') && r.querySelector('.lab').firstChild.textContent==='Integritetsläge';})[0].querySelector('.switch').click()")
        await ph.wait_for_timeout(2500)
        # Påminnelsesteg och veckodag
        await ph.evaluate("document.querySelector('#officeCtl details:nth-of-type(6)').open = true")
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .oremind .chip'), function(b){return b.textContent==='15 min';})[0].click()")
        await ph.wait_for_timeout(2500)
        rm = await kt.evaluate("Office.get('remind')")
        rec('Mötespåminnelser: 15 min läggs till från mobilen', sorted(rm) == [5, 10, 15], rm)
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .odays .chip'), function(b){return b.textContent==='Fre';})[0].click()")
        await ph.wait_for_timeout(2500)
        dd = await kt.evaluate("Office.get('day.days')")
        rec('Arbetsdagar ändras från mobilen (fredag av)', 5 not in dd, dd)
        await kt.evaluate("Office.reset()")
        await ph.wait_for_timeout(2500)
        await ph.evaluate("document.querySelector('#officeCtl').scrollIntoView()")
        await ph.screenshot(path='/tmp/office-shots/phone-office-1.png')
        await ph.evaluate("document.querySelector('#officeCtl details:nth-of-type(4)').scrollIntoView()")
        await ph.screenshot(path='/tmp/office-shots/phone-office-2.png')

        # Tillbaka till TV:n hemma: sektionen göms
        await ph.evaluate("h => { location.hash = h; }", '#' + h_st + '&r=' + h_rt + '&tab=orti')
        await ph.wait_for_timeout(3000)
        rec('Byte till TV:n hemma: Office Control göms', await ph.evaluate("document.getElementById('officeCtl').hidden") is True)
        rec('Inga JavaScript-fel (mobilen, jobbets TV)', not perr and not kerr, (perr + kerr)[:3])
        await br.close()
    print('%d/%d godkända' % (sum(R), len(R)))
    sys.exit(0 if all(R) else 1)


asyncio.run(main())
