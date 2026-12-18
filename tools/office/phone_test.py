"""O.R.T.I. Office Control i mobilappen (phone/office.js) mot jobbets riktiga startsida, via låtsad ntfy (mockserver.py).
Kontrollerar också att TV:n hemma inte laddar Office Control.

    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/office/phone_test.py"""
import asyncio, json, sys, subprocess, urllib.parse, os
sys.path.insert(0, os.path.dirname(__file__))
from test import hul as hul_doc
from playwright.async_api import async_playwright

BASE = 'http://localhost:8800'
RELAY = BASE + '/ntfy/'
R = []


def rec(name, ok, note=''):
    R.append(bool(ok))
    print(('✓ ' if ok else '✗ ') + name + ('  — ' + str(note)[:220] if note else ''))


HUL = {'doc': None, 'posts': 0}
CAL = 'https://script.google.com/macros/s/TEST/exec'
HULURL = 'https://script.google.com/macros/s/HUL/exec'   # årshjulsskriptet; läggs in från mobilen i testet


def hul_apply(ops):
    """Kalenderskriptets riktiga hulApply (kontor/kalender-script.gs) i node, som skriptet i Google gör."""
    out = subprocess.run(['node', os.path.join(os.path.dirname(__file__), 'hul_apply.js')], input=json.dumps({'doc': HUL['doc'], 'ops': ops}),
                         capture_output=True, text=True, timeout=20)
    r = json.loads(out.stdout)
    HUL['doc'] = r['doc']
    return r['res']


async def router(route):
    u = route.request.url
    if '/v1/health' in u:   # reläets hälsosida (ntfy.sh eller den egna servern)
        return await route.fulfill(status=200, body='{"healthy":true}')
    if '/s/HUL/exec' in u:   # årshjulsskriptet (kontor/hul-script.gs): GET ?d=hul läser, POST sparar
        if route.request.method == 'POST':
            HUL['posts'] += 1
            res = hul_apply(json.loads(route.request.post_data or '{}').get('ops'))
            body = {'error': res['error']} if res.get('error') else {'ok': True, 'hul': HUL['doc']}
            return await route.fulfill(status=200, content_type='application/json', body=json.dumps(body))
        return await route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'hul': HUL['doc']}))
    if 'script.google.com' in u:   # kalenderskriptet: en tom kalender
        return await route.fulfill(status=200, content_type='application/json', body='{"ok":true,"calendars":[],"events":[]}')
    if u.startswith(BASE):
        return await route.continue_()
    return await route.abort()


def tv_init(phone):
    return """(function(){ var c; Object.defineProperty(window, 'CONFIG', {configurable: true, get: function(){ return c; },
      set: function(v){ Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true}); v.phoneUrl = '%s'; c = v; }}); })();
      if (!localStorage.getItem('fmtv.prefs')) localStorage.setItem('fmtv.prefs', JSON.stringify({look:'v4', h4night:'off', saverAfter: 99999, 'kal.url': '%s'}));""" % (RELAY, phone, CAL)


async def main():
    HUL['doc'] = hul_doc()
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

        # MARK: Årshjul · HUL: ändra, lägg till, ta bort och filtrera från mobilen; sparas genom TV:ns kalenderskript
        ph.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await kt.evaluate('Arshjul.reload()')
        await ph.wait_for_timeout(1500)
        await ph.evaluate("OfficeControl.show(ORTIConnect.Devices.cur()); Array.prototype.filter.call(document.querySelectorAll('#officeCtl details'), function(d){return d.textContent.indexOf('Årshjul · HUL')>=0;})[0].open = true")
        await ph.evaluate("ORTIConnect.Conn.send(ORTIConnect.Devices.cur(), 'r', {t:'hul', a:'get'}, {nocache:true})")
        await ph.wait_for_function("!!document.querySelector('#officeCtl input[aria-label=\"Årshjulslänk\"]')", timeout=15000)
        rec('Utan länk: mobilen ber om årshjulslänken, TV:n har inget', await kt.evaluate("!Arshjul.health().linked && !Arshjul.doc()"))
        await ph.evaluate("""u => { var i=document.querySelector('#officeCtl input[aria-label="Årshjulslänk"]'); i.value=u; i.form.querySelector('.btn.pri').click(); }""", HULURL)
        await ph.wait_for_function("document.querySelectorAll('#officeCtl .hlist .hitem').length >= 4", timeout=15000)
        lk = await kt.evaluate("[Arshjul.health().linked, Prefs.hul('url', ''), Arshjul.doc().rev]")
        rec('Länken från mobilen provas och sparas på TV:n, årshjulet hämtas', lk == [True, HULURL, 3], lk)
        hl = await ph.evaluate("Array.prototype.map.call(document.querySelectorAll('#officeCtl .hlist')[0].querySelectorAll('.hcode'), function(e){return e.textContent;})")
        rec('Mobilen visar ärendena från TV:n, öppna först efter prioritet', hl == ['T-002', 'T-001', 'T-004', 'T-003'], hl)
        HUL_HDR = "Array.prototype.filter.call(document.querySelectorAll('#officeCtl .hhead'), function(h){return h.textContent.indexOf(%s)>=0;})[0]"
        await ph.evaluate(HUL_HDR % "'T-004'" + ".click()")
        await ph.wait_for_timeout(300)
        await ph.evaluate("""(function(){ var f=document.querySelector('#officeCtl .hform'), i=f.querySelectorAll('input, select');
          function set(lab, v){ var w=Array.prototype.filter.call(f.querySelectorAll('.hfld'), function(x){return x.querySelector('.hlab').textContent===lab;})[0].querySelector('input,select'); w.value=v; }
          set('Ansvarig', 'Yuri'); set('Status', 'Pågår'); set('Prioritet', '2'); set('Klart senast (deadline)', '2026-12-20');
          f.querySelector('.btn.pri').click(); })()""")
        await ph.wait_for_timeout(4000)
        t4 = await kt.evaluate("(function(){var a=Arshjul.doc().arenden.filter(function(x){return x.code==='T-004';})[0];return [a.owner,a.status,a.prio,a.done,a.total,a.dl,Arshjul.doc().rev,Arshjul.doc().by];})()")
        rec('Ändra ett ärende i mobilen: ansvarig, status, prio och deadline sparas i filen (version 4)', t4 == ['Yuri', 'Pågår', 2, 0, 0, '2026-12-20', 4, 'tv'], t4)
        rec('Ändringen gick genom årshjulsskriptet (POST), filen i "Drive" är ändrad', HUL['posts'] == 1 and HUL['doc']['rev'] == 4, [HUL['posts'], HUL['doc']['rev']])
        pn = await ph.evaluate("(document.querySelector('#officeCtl .note.good')||{}).textContent||''")
        rec('Mobilen säger att det är sparat', 'Sparat' in pn, pn)
        # Delmoment med namn: två nya på T-001, det ena klart; sedan bockas det andra av direkt i listan
        await ph.evaluate(HUL_HDR % "'T-001'" + ".click()")
        await ph.wait_for_timeout(300)
        await ph.evaluate("""(function(){ var f=document.querySelector('#officeCtl .hform'), add=Array.prototype.filter.call(f.querySelectorAll('.btn'), function(b){return b.textContent==='+ Lägg till delmoment';})[0];
          add.click(); add.click(); var r=f.querySelectorAll('.hstep');
          r[0].querySelector('.inp').value='Inventera lagret'; r[0].querySelector('.inp').oninput(); r[0].querySelector('input[type=checkbox]').checked=true; r[0].querySelector('input[type=checkbox]').onchange();
          r[1].querySelector('.inp').value='Beställ nya'; r[1].querySelector('.inp').oninput();
          f.querySelector('.btn.pri').click(); })()""")
        await ph.wait_for_timeout(4000)
        s1 = await kt.evaluate("(function(){var a=Arshjul.doc().arenden.filter(function(x){return x.code==='T-001';})[0];return [a.steps,a.done,a.total];})()")
        rec('Delmoment med namn från mobilen: sparas, antalet räknas ut (1 av 2)', s1 == [[{'t': 'Inventera lagret', 'd': True}, {'t': 'Beställ nya', 'd': False}], 1, 2], s1)
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .hcheck'), function(l){return l.textContent==='Beställ nya';})[0].querySelector('input').click()")
        await ph.wait_for_timeout(4000)
        s2 = await kt.evaluate("(function(){var a=Arshjul.doc().arenden.filter(function(x){return x.code==='T-001';})[0];return [a.done,a.total];})()")
        rec('Bocka av ett delmoment direkt i listan i mobilen', s2 == [2, 2], s2)
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .btn'), function(b){return b.textContent==='+ Nytt ärende';})[0].click()")
        await ph.wait_for_timeout(300)
        await ph.evaluate("""(function(){ var f=document.querySelector('#officeCtl .hform');
          function set(lab, v){ Array.prototype.filter.call(f.querySelectorAll('.hfld'), function(x){return x.querySelector('.hlab').textContent===lab;})[0].querySelector('input,select,textarea').value=v; }
          set('Ärende-ID', 'HUL-015'); set('Rubrik', 'Nytt från mobilen'); f.querySelector('.btn.pri').click(); })()""")
        await ph.wait_for_timeout(4000)
        n5 = await kt.evaluate("Arshjul.doc().arenden.map(function(a){return a.code;})")
        rec('Nytt ärende från mobilen', 'HUL-015' in n5 and len(n5) == 5, n5)
        await ph.evaluate(HUL_HDR % "'HUL-015'" + ".click()")
        await ph.wait_for_timeout(300)
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .hform .btn'), function(b){return b.textContent==='Ta bort';})[0].click()")
        await ph.wait_for_timeout(4000)
        rec('Ta bort ärendet från mobilen', await kt.evaluate("Arshjul.doc().arenden.length") == 4)
        na = await kt.evaluate("Arshjul.doc().acts.length")
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .chip'), function(b){return b.textContent==='2027';})[0].click()")
        await ph.wait_for_timeout(300)
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .btn'), function(b){return b.textContent==='+ Ny aktivitet 2027';})[0].click()")
        await ph.wait_for_timeout(300)
        await ph.evaluate("""(function(){ var f=document.querySelector('#officeCtl .hform');
          function set(lab, v){ Array.prototype.filter.call(f.querySelectorAll('.hfld'), function(x){return x.querySelector('.hlab').textContent===lab;})[0].querySelector('input,select,textarea').value=v; }
          set('Aktivitet', 'Inventering vår'); set('Område', 'lager'); set('Status', 'fast'); set('Från', '2027-03-15'); set('Till', '2027-03-19'); f.querySelector('.btn.pri').click(); })()""")
        await ph.wait_for_timeout(4000)
        aa = await kt.evaluate("Arshjul.doc().acts.filter(function(a){return a.title==='Inventering vår';}).map(function(a){return [a.ring,a.from,a.to,a.status];})")
        rec('Ny aktivitet i årshjulet från mobilen (2027, lager, fastställd)', aa == [['lager', '2027-03-15', '2027-03-19', 'fast']] and await kt.evaluate("Arshjul.doc().acts.length") == na + 1, aa)
        nr0 = await kt.evaluate("Arshjul.doc().rings.length")
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .btn'), function(b){return b.textContent==='+ Nytt område';})[0].click()")
        await ph.wait_for_timeout(300)
        await ph.evaluate("""(function(){ var f=document.querySelector('#officeCtl .hform');
          function set(lab, v){ Array.prototype.filter.call(f.querySelectorAll('.hfld'), function(x){return x.querySelector('.hlab').textContent===lab;})[0].querySelector('input,select,textarea').value=v; }
          set('Namn', 'Ledighet och bemanning'); set('Färg', '#d98cc8'); f.querySelector('.btn.pri').click(); })()""")
        await ph.wait_for_timeout(4000)
        rg = await kt.evaluate("Arshjul.doc().rings.map(function(r){return [r.id,r.name,r.c];})")
        tracks = await kt.evaluate("(function(){ Arshjul.open('arshjul'); var n=document.querySelectorAll('.hj-track').length; Arshjul.close(); return n; })()")
        rec('Nytt område från mobilen: sparas i filen och blir en ring till på TV:n', len(rg) == nr0 + 1 and rg[-1][1] == 'Ledighet och bemanning' and rg[-1][2] == '#d98cc8', [rg[-1], tracks])
        phr = await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .hitem .ht'), function(x){return x.textContent==='Ledighet och bemanning';}).length")
        rec('Området syns i listan Områden i mobilen', phr == 1, phr)
        # Återkommande aktivitet från mobilen: varje månad feb–maj 2027 blir fyra tillfällen i samma serie
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .btn'), function(b){return b.textContent==='+ Ny aktivitet 2027';})[0].click()")
        await ph.wait_for_timeout(300)
        await ph.evaluate("""(function(){ var f=document.querySelector('#officeCtl .hform');
          function set(lab, v){ var i=Array.prototype.filter.call(f.querySelectorAll('.hfld'), function(x){return x.querySelector('.hlab').textContent===lab;})[0].querySelector('input,select,textarea'); i.value=v; if(i.onchange) i.onchange(); }
          set('Aktivitet', 'Lagerkontroll'); set('Område', 'lager'); set('Status', 'fast'); set('Från', '2027-02-01'); set('Till', '2027-02-01');
          set('Upprepa', 'manad'); set('Till och med', '2027-05-31'); f.querySelector('.btn.pri').click(); })()""")
        await ph.wait_for_timeout(4000)
        sr = await kt.evaluate("Arshjul.doc().acts.filter(function(a){return a.title==='Lagerkontroll';}).map(function(a){return [a.from,a.serie||'',a.rep||''];})")
        rec('Återkommande aktivitet från mobilen: fyra tillfällen i samma serie', [x[0] for x in sr] == ['2027-02-01', '2027-03-01', '2027-04-01', '2027-05-01'] and len(set(x[1] for x in sr)) == 1 and sr[0][1] and sr[0][2] == 'manad', sr)
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .hitem .hhead'), function(h){return h.textContent.indexOf('Lagerkontroll')>=0 && h.textContent.indexOf('1 apr')>=0;})[0].click()")
        await ph.wait_for_timeout(300)
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .hform .btn'), function(b){return b.textContent==='Ta bort detta och kommande';})[0].click()")
        await ph.wait_for_timeout(4000)
        sr2 = await kt.evaluate("Arshjul.doc().acts.filter(function(a){return a.title==='Lagerkontroll';}).map(function(a){return a.from;})")
        rec('Ta bort detta och kommande från mobilen: februari och mars blir kvar', sr2 == ['2027-02-01', '2027-03-01'], sr2)
        await ph.evaluate("""(function(){ var s=Array.prototype.filter.call(document.querySelectorAll('#officeCtl .row'), function(r){return r.querySelector('.lab') && r.querySelector('.lab').textContent==='Ansvarig';})[0].querySelector('select');
          s.value='Yuri'; s.onchange(); })()""")
        await ph.wait_for_timeout(2500)
        kf = await kt.evaluate("[Arshjul.filter().owner, Arshjul.shown().map(function(a){return a.code;})]")
        rec('Filtret från mobilen: TV:n visar bara Yuris ärenden', kf == ['Yuri', ['T-004']], kf)
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .btn'), function(b){return b.textContent==='Visa på TV:n';})[0].click()")
        await ph.wait_for_timeout(2500)
        rec('Visa på TV:n öppnar hela årshjulet', await kt.evaluate('Arshjul.isOpen()') is True)
        await kt.screenshot(path='/tmp/office-shots/hul-tv-filter.png')
        await ph.evaluate("document.querySelector('#officeCtl .hlist').scrollIntoView()")
        await ph.screenshot(path='/tmp/office-shots/phone-hul.png')
        await kt.evaluate("Arshjul.close(); Arshjul.setFilter({})")
        await ph.evaluate("document.querySelector('#officeCtl').scrollIntoView()")
        await ph.screenshot(path='/tmp/office-shots/phone-office-1.png')
        await ph.evaluate("document.querySelector('#officeCtl details:nth-of-type(4)').scrollIntoView()")
        await ph.screenshot(path='/tmp/office-shots/phone-office-2.png')

        # Kodlåset: välj en knappföljd i mobilen, TV:n sparar den; fel kod på TV:n blir en notis här
        await ph.evaluate("""(function(){ var d = Array.prototype.filter.call(document.querySelectorAll('#officeCtl details'), function(x){return x.querySelector('summary').textContent.indexOf('Kodlås')>=0;})[0];
          d.open = true; ['lk-U','lk-U','lk-D','lk-L','lk-O'].forEach(function(c){ d.querySelector('.lockpad .' + c).click(); }); })()""")
        await ph.wait_for_timeout(300)
        seq = await ph.evaluate("document.querySelector('#officeCtl .lockseq').textContent")
        await ph.evaluate("Array.prototype.filter.call(document.querySelectorAll('#officeCtl .btn'), function(b){return b.textContent==='Spara koden';})[0].click()")
        await ph.wait_for_timeout(2500)
        ks = await kt.evaluate("[Kodlas.state().set, Kodlas.state().len, localStorage.getItem('fmtv.office.lock').indexOf('UUDLO') < 0]")
        rec('Kodlås: knappföljden från mobilen sparas på TV:n (bara som hash)', seq == '↑  ↑  ↓  ←  OK' and ks == [True, 5, True], [seq, ks])
        await ph.evaluate("document.querySelector('#officeCtl .lockpad').scrollIntoView()")
        await ph.screenshot(path='/tmp/office-shots/phone-kodlas.png')
        await kt.evaluate("Lagen.choose('off', false)")
        await kt.evaluate("""(function(){ function k(c){var e=document.createEvent('Event');e.initEvent('keydown',true,true);Object.defineProperty(e,'keyCode',{get:function(){return c}});document.dispatchEvent(e);}
          k(39); for (var i=0;i<5;i++) k(38); })()""")
        await ph.wait_for_timeout(3000)
        toast = await ph.evaluate("document.getElementById('toast').textContent")
        rec('Kodlås: fel kod på TV:n blir en notis i mobilen', 'fel kod' in toast and '1 fel' in toast, toast)
        await kt.evaluate("Kodlas.clear(); Kodlas.clearLog(); Lagen.choose('auto', false)")

        # Tillbaka till TV:n hemma: sektionen göms
        await ph.evaluate("h => { location.hash = h; }", '#' + h_st + '&r=' + h_rt + '&tab=orti')
        await ph.wait_for_timeout(3000)
        rec('Byte till TV:n hemma: Office Control göms', await ph.evaluate("document.getElementById('officeCtl').hidden") is True)
        rec('Inga JavaScript-fel (mobilen, jobbets TV)', not perr and not kerr, (perr + kerr)[:3])
        await br.close()
    print('%d/%d godkända' % (sum(R), len(R)))
    sys.exit(0 if all(R) else 1)


asyncio.run(main())
