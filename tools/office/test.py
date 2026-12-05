"""O.R.T.I. Office v5 (kontor/): funktionstest i Chrome mot jobbets riktiga startsida (kontor/index.html med
android/kontor.js, som Android-laddaren gör), med låtsad kalender, väder, trafik, ntfy och klocka (Stockholmstid).

Kör från repots rot, med testservern igång:
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/office/test.py
Skärmbilder i /tmp/office-shots/, resultat i /tmp/office-results.json."""
import asyncio, json, os, sys, time, datetime
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8800'
RELAY = BASE + '/ntfy/'
SHOTS = '/tmp/office-shots/'
CAL = 'https://script.google.com/macros/s/TEST/exec'
HULURL = 'https://script.google.com/macros/s/HUL/exec'   # årshjulsskriptet (kontor/hul-script.gs)
R = []
ERRORS = []
# Det O.R.T.I. säger (texten under klockan), i ordning; Orti._sim visar det utan röst.
SAID = '''Orti._sim(true); window.__said = []; new MutationObserver(function(){ var c = document.querySelector('#orti .orti-cap');
  if (c && c.textContent && window.__said[window.__said.length - 1] !== c.textContent) window.__said.push(c.textContent); })
  .observe(document.getElementById('orti'), {subtree: true, childList: true, characterData: true});'''


def rec(name, ok, note=''):
    R.append({'test': name, 'ok': bool(ok), 'note': str(note)[:300]})
    print(('✓ ' if ok else '✗ ') + name + ('  — ' + str(note)[:200] if note else ''))


def ms(y, mo, d, h, mi):
    """Lokal tid i Stockholm (vintertid, UTC+1) som epok-ms."""
    return int(datetime.datetime(y, mo, d, h, mi, tzinfo=datetime.timezone(datetime.timedelta(hours=1))).timestamp() * 1000)


DAY = (2026, 12, 1)   # en tisdag
def at(h, mi, day=DAY):
    return ms(day[0], day[1], day[2], h, mi)


def calendar():
    ev = [
        ('Morgonmöte HUL', at(8, 30), at(9, 0), 'Teams'),
        ('Myloc-genomgång', at(9, 45), at(10, 30), 'Rum Uppsala'),
        ('Leverantörsmöte Invacare', at(10, 45), at(11, 15), 'Microsoft Teams-möte'),
        ('Incidentuppföljning', at(13, 0), at(14, 0), ''),
        ('Avstämning med chef', at(14, 30), at(15, 0), ''),
        ('Planering vecka 50', at(9, 0, (2026, 12, 2)), at(10, 0, (2026, 12, 2)), ''),
        ('Lagerinventering', at(13, 0, (2026, 12, 2)), at(15, 0, (2026, 12, 2)), ''),
    ]
    events = [{'cal': 'jobb', 'title': t, 'start': s, 'end': e, 'where': w, 'allDay': False} for t, s, e, w in ev]
    events.append({'cal': 'jobb', 'title': 'Inventering lager', 'allDay': True, 'from': '2026-12-01', 'to': '2026-12-02', 'start': at(0, 0), 'end': at(0, 0, (2026, 12, 2))})
    return {'ok': True, 'calendars': [{'id': 'jobb', 'name': 'Jobbet', 'on': True, 'color': '#0F6CBD'}], 'events': events}


def weather():
    hours, temps, codes, isday = [], [], [], []
    base = datetime.datetime(2026, 12, 1, 0, 0)
    for i in range(72):
        t = base + datetime.timedelta(hours=i)
        hours.append(t.strftime('%Y-%m-%dT%H:%M')); temps.append(round(1 + (i % 24) / 6, 1)); codes.append(3 if i % 5 else 61); isday.append(1 if 8 <= t.hour < 16 else 0)
    days = [(datetime.date(2026, 12, 1) + datetime.timedelta(days=i)).isoformat() for i in range(7)]
    return {'utc_offset_seconds': 3600, 'current': {'temperature_2m': 1.8, 'weather_code': 3, 'is_day': 1},
            'hourly': {'time': hours, 'temperature_2m': temps, 'weather_code': codes, 'is_day': isday},
            'daily': {'time': days, 'temperature_2m_max': [3, 4, 2, 1, 0, 2, 3], 'temperature_2m_min': [-2, -1, -3, -4, -5, -2, 0],
                      'sunrise': [d + 'T08:35' for d in days], 'sunset': [d + 'T14:45' for d in days], 'weather_code': [3, 61, 71, 3, 0, 2, 3]}}


def tomtom():
    """Två vägar Palmbladsgatan → Ritargatan: den snabbaste via Kungsgatan med en kö, en annan via Vaksalagatan."""
    a, b = (59.8600155, 17.7018762), (59.8731401, 17.6755244)
    def line(mid, n=24):
        pts = []
        for i in range(n + 1):
            t = i / n
            if t < 0.5: p = (a[0] + (mid[0] - a[0]) * t * 2, a[1] + (mid[1] - a[1]) * t * 2)
            else: p = (mid[0] + (b[0] - mid[0]) * (t - 0.5) * 2, mid[1] + (b[1] - mid[1]) * (t - 0.5) * 2)
            pts.append({'latitude': p[0], 'longitude': p[1]})
        return pts
    def r(sec, mid, streets, jam):
        ins = [{'routeOffsetInMeters': 0, 'street': streets[0]}, {'routeOffsetInMeters': 600, 'street': streets[1]}, {'routeOffsetInMeters': 3600, 'street': streets[2]}]
        return {'summary': {'travelTimeInSeconds': sec, 'trafficDelayInSeconds': 60, 'lengthInMeters': 4100},
                'legs': [{'points': line(mid)}], 'sections': ([{'sectionType': 'TRAFFIC', 'startPointIndex': 8, 'endPointIndex': 12, 'magnitudeOfDelay': 1}] if jam else []),
                'guidance': {'instructions': ins}}
    return {'routes': [r(780, (59.8605, 17.6800), ['Palmbladsgatan', 'Kungsgatan', 'Ritargatan'], True),
                       r(1020, (59.8720, 17.6980), ['Palmbladsgatan', 'Vaksalagatan', 'Ritargatan'], False)]}


def hul():
    """En låtsad HUL-fil (samma format som hul-arshjul-tv.json i Drive, v 2)."""
    def act(i, ring, f, t, title, st='forslag'):
        return {'id': 'a%d' % i, 'ring': ring, 'from': f, 'to': t, 'title': title, 'label': title[:22], 'note': '', 'status': st}
    def ar(code, title, owner, status, total, done, reg, prio, dl, steps=None):
        return {'id': code, 'code': code, 'title': title, 'desc': '', 'owner': owner, 'status': status, 'total': total, 'done': done, 'reg': reg, 'prio': prio, 'dl': dl, 'steps': steps or []}
    return {'v': 2, 'rev': 3, 'at': '2026-11-30T12:00:00+01:00', 'by': 'claude',
            'rings': [{'id': 'drift', 'name': 'Drift & behörigheter', 'c': '#7FA6DE'}, {'id': 'krav', 'name': 'Krav & Jira', 'c': '#B49AE0'},
                      {'id': 'lager', 'name': 'Lager', 'c': '#E0A95C'}, {'id': 'utb', 'name': 'Utbildning', 'c': '#7CC497'},
                      {'id': 'rapp', 'name': 'Rapporter', 'c': '#E58C86'}, {'id': 'samv', 'name': 'Samverkan', 'c': '#5FC7C0'}],
            'acts': [act(1, 'drift', '2026-12-01', '2026-12-31', 'Beredskap jul och nyår'), act(2, 'krav', '2026-12-01', '2026-12-18', 'Avstämning före jul'),
                     act(3, 'lager', '2026-12-21', '2026-12-21', 'Inventering', 'fast'), act(4, 'krav', '2026-10-19', '2026-11-30', 'Prioritering inför 2027'),
                     act(5, 'samv', '2027-01-01', '2027-01-31', 'Superuserträff'), act(6, 'utb', '2026-11-02', '2026-12-18', 'Planera utbildningar'),
                     act(7, 'drift', '2027-04-01', '2027-04-30', 'Driftsättning vår'), act(8, 'samv', '2027-02-01', '2027-02-28', 'Kommunmöte')],
            'arenden': [ar('T-001', 'Testärende ett', 'Anna', '', 1, 0, '2026-09-01', 2, ''), ar('T-002', 'Testärende två', '', 'Pågår', 3, 1, '2026-09-02', 1, '2026-11-28', [{'t': 'Ordertyp', 'd': True}, {'t': 'Produktstrukturer', 'd': False}, {'t': 'Produktgrupper', 'd': False}]),
                        ar('T-003', 'Testärende tre', 'Bo', 'Klar', 1, 1, '2026-09-03', 1, ''), ar('T-004', 'Testärende fyra', '', 'Ej påbörjad', 0, 0, '', None, '')]}


async def router(route):
    u = route.request.url
    if '/v1/health' in u:   # reläets hälsosida (ntfy.sh eller den egna servern)
        return await route.fulfill(status=200, content_type='application/json', body='{"healthy":true}')
    if u.startswith(BASE):
        return await route.continue_()
    if '/s/HUL/exec' in u and 'd=hul' in u:   # årshjulsskriptet (arshjul.js), låtsad fil
        return await route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'hul': hul()}))
    if 'script.google.com' in u:
        return await route.fulfill(status=200, content_type='application/json', body=json.dumps(calendar()))
    if 'api.open-meteo.com' in u:
        return await route.fulfill(status=200, content_type='application/json', body=json.dumps(weather()))
    if 'api.tomtom.com' in u and 'departAt=' in u:
        from urllib.parse import unquote
        dep = unquote(u.split('departAt=')[1].split('&')[0])
        hh = int(dep[11:13]) if len(dep) >= 13 else 12
        sec = 780 + (420 if hh in (15, 16) else 180 if hh == 14 else 0)
        return await route.fulfill(status=200, content_type='application/json', body=json.dumps({'routes': [{'summary': {'travelTimeInSeconds': sec, 'trafficDelayInSeconds': 0, 'lengthInMeters': 4100}}]}))
    if 'api.tomtom.com' in u:
        return await route.fulfill(status=200, content_type='application/json', body=json.dumps(tomtom()))
    if 'api.github.com/repos/MrOrtiiz/my-tv/contents/data/' in u:
        return await route.fulfill(status=200, content_type='application/json', body=open('data/barca.json', encoding='utf-8').read())
    if 'fonts' in u or u.endswith('.woff2'):
        return await route.abort()
    return await route.abort()


def init(relay):
    return """
    (function(){ var c; Object.defineProperty(window, 'CONFIG', {configurable: true, get: function(){ return c; },
      set: function(v){ Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true}); c = v; }}); })();
    if (!localStorage.getItem('fmtv.prefs')) localStorage.setItem('fmtv.prefs', JSON.stringify({look: 'v4', h4night: 'off',
      tomtomKey: 'test-tomtom-key', 'kal.url': '%s', 'hul.url': '%s', 'orti.lang': 'sv', saverAfter: 99999}));
    """ % (relay, CAL, HULURL)


async def kontor_index(route):
    r = await route.fetch(); body = await r.text()
    body = body.replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/kontor.js"></script>')
    await route.fulfill(response=r, body=body)


async def main():
    os.makedirs(SHOTS, exist_ok=True)
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
        ctx = await br.new_context(viewport={'width': 1920, 'height': 1080}, timezone_id='Europe/Stockholm', locale='sv-SE')
        await ctx.route('**/*', router)
        await ctx.route(BASE + '/kontor/index.html', kontor_index)
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: ERRORS.append(str(e)))
        await pg.add_init_script(init(RELAY))
        await pg.clock.install(time=at(10, 12) / 1000)
        await pg.clock.resume()
        await pg.goto(BASE + '/kontor/index.html')
        await pg.wait_for_function('window.Briefing && window.Prestanda && window.Holo4 && Holo4.isRunning()', timeout=30000)
        await pg.wait_for_timeout(9000)

        async def ev(js, arg=None):
            return await pg.evaluate(js, arg) if arg is not None else await pg.evaluate(js)

        async def set_time(h, mi, day=DAY):
            await pg.clock.set_system_time(at(h, mi, day) / 1000)
            await ev('Lagen.apply(); OfficeView.place(); Agenda.render(); Prestanda.render();')
            await pg.wait_for_timeout(1500)

        async def shot(name):
            await pg.wait_for_timeout(1200)
            await pg.screenshot(path=SHOTS + name + '.png')

        # MARK: Laddning och Command Mode
        loaded = await ev("['Office','Lagen','Fokus','OfficeView','Agenda','Uppdrag','OfficeSystem','Prestanda','Briefing'].filter(function(k){return !window[k];})")
        rec('Alla Office-delar laddas (i ordning, ES5)', not loaded, 'saknas: %s' % loaded)
        cur = await ev('Lagen.current()')
        rec('Tisdag 10:12: Command Mode enligt schemat', cur['mode'] == 'command' and cur['source'] == 'schedule', cur)
        cls = await ev('document.body.className')
        rec('Startsidan i Office-läge (office-on, office-v4, om-command)', all(c in cls.split() for c in ['office-on', 'office-v4', 'om-command']), cls)
        shown = await ev('OfficeView.shown()')
        rec('Platserna: agenda och mission till vänster, väder och trafik till höger (system och prestanda inte på någon plats)', shown.get('ltop') == 'agenda'
            and shown.get('lmid') == 'mission' and shown.get('lbot') == '' and shown.get('rmid') == '' and shown.get('rbot') == 'traffic'
            and shown.get('rtop') in ('atmos', 'barca'), shown)
        geo = await ev("""[document.getElementById('o-mission').style.maxHeight, (function(){var r=document.getElementById('trafik').getBoundingClientRect();return Math.round(r.top);})()]""")
        rec('Tomma platser: Mission Control växer ner, trafiken flyttar upp', geo[0] == '540px' and abs(geo[1] - 560) <= 8, geo)
        ring = await ev("(function(){var w=Prestanda.ring();return w&&[Math.round(w.frac*100),w.meetings.length,w.meet,w.meetings.map(function(m){return m.st;}).join(',')];})()")
        rec('Prestanda i ringarna: arbetsdagen 36 %, dagens fem möten utlagda (ett gjort, ett pågår)', ring and ring[0] == 36 and ring[1] == 5
            and ring[2] == {'done': 1, 'planned': 5} and ring[3] == 'done,now,next,next,next', ring)
        await ev("Office.set('mod.perf', false)")
        rec('Prestanda i ringarna: av med Produktivitet', await ev('Prestanda.ring()') is None)
        await ev("Office.set('mod.perf', true)")
        tmap = await ev("""(function(){var m=document.querySelector('#trafik svg.map'); var t=document.getElementById('trafik').textContent;
          return [m?m.querySelectorAll('path').length:0, t.indexOf('via Kungsgatan')>=0, t.indexOf('annan väg +4 min')>=0, Trafik.state().via];})()""")
        rec('Trafikkartan: snabbaste vägen (Kungsgatan) med kön, den andra svag, +4 min', tmap == [3, True, True, 'Kungsgatan'], tmap)
        await pg.wait_for_function("Trafik.history().ahead.length >= 5", timeout=15000)
        th = await ev("(function(){var h=Trafik.history();return [h.past.length, h.ahead.length, h.ahead.map(function(x){return x[1];})];})()")
        rec('Restid hem: dagens svar sparas och prognosen 30–180 min hämtas (fem frågor)', th[0] >= 1 and th[1] == 5, th)
        h4 = await ev("(function(){var s=document.getElementById('h4sys');return s?getComputedStyle(s).display:'saknas';})()")
        rec("v4:s System, Cykler och Vecka vilar medan panelerna syns", h4 == 'none', h4)
        kal = await ev("(function(){var k=document.getElementById('kalender');return k?getComputedStyle(k).display:'saknas';})()")
        rec('Gamla kalenderrutan ersatt av agendan', kal in ('none', 'saknas'), kal)
        clock = await ev("(function(){var c=document.getElementById('clock');var r=c.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width)];})()")
        rec('Klockan står kvar i mitten', 600 < clock[0] < 800 and clock[2] > 300, clock)
        overlap = await ev("""(function(){var c=document.getElementById('clock').getBoundingClientRect(), bad=[];
          document.querySelectorAll('.onode.o-show').forEach(function(n){var r=n.getBoundingClientRect(); if(r.right>760&&r.left<1160) bad.push(n.id);}); return bad;})()""")
        rec('Inga paneler över kärnan och ringarna (x 760–1160)', not overlap, overlap)

        # MARK: Fjärrkontrollen: panelerna går att välja
        nav = []
        for k in ['ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowDown']:
            await pg.keyboard.press(k); await pg.wait_for_timeout(200)
            nav.append(await ev("(function(){var f=document.querySelector('.ofocus');return f?f.id:(document.querySelector('#buttons .focus')?'knapp':'')})()"))
        rec('Fjärrkontrollen: upp genom vänster spalt, knapparna, ner genom höger spalt', nav[:3] == ['o-mission', 'o-agenda', 'knapp']
            and nav[3] in ('wxtop', 'barca') and nav[4] == 'trafik' and nav[5] in ('o-mission', 'o-agenda') and nav[6] in ('', 'o-mission'), nav)
        hidden_focus = await ev("(function(){var b=document.getElementById('barca');return !!(b&&b.classList.contains('focus')&&!b.offsetWidth);})()")
        rec('Ingen fokus på en dold ruta', hidden_focus is False)
        await ev("Orti._sim(true)")
        if nav[6] == '':
            await pg.keyboard.press('ArrowUp'); await pg.wait_for_timeout(200)
        await ev("Orti.stop && Orti.stop()")
        await pg.keyboard.press('Enter'); await pg.wait_for_timeout(1500)
        okcap = await ev("(document.querySelector('#orti .orti-cap')||{}).textContent||''")
        rec('OK på Mission Control: O.R.T.I. säger läget', 'Påminnelser' in okcap or 'arbetsuppgift' in okcap, okcap)
        # Systemstatus syns bara på fråga
        await ev("Orti.stop && Orti.stop()")
        sys1 = await ev("Orti.ask('Hur är systemstatus?'); [JSON.stringify(OfficeView.showing()), OfficeView.shown().lbot]")
        await pg.wait_for_timeout(1500)
        cap = await ev("(document.querySelector('#orti .orti-cap')||{}).textContent||''")
        lmax = await ev("document.getElementById('o-mission').style.maxHeight")
        rec('Fråga om systemstatus: panelen visas nere till vänster och O.R.T.I. svarar (lokalt)', '"system"' in sys1[0] and sys1[1] == 'system'
            and 'system' in cap.lower() and lmax == '280px', [sys1, cap, lmax])
        await ev("OfficeView.show('system', 0)")
        rec('Systemstatus försvinner igen efter visningen', await ev('OfficeView.shown().lbot') == '' and await ev('OfficeView.showing()') is None)
        await ev("Orti._sim(false)")

        # MARK: Agenda (Apple-stilen skriver vanlig skrift i stället för versaler, så jämförelserna bryr sig inte om skiftläget)
        ag = await ev("""(function(){var a=document.getElementById('o-agenda'); return {stamp:a.querySelector('.stamp').textContent,
          now:(a.querySelector('.o-row.now .o-n')||{}).textContent, next:(a.querySelector('.o-row.next .o-n')||{}).textContent,
          cd:(a.querySelector('.o-row.next .o-cd')||{}).textContent, done:a.querySelectorAll('.o-row.done').length,
          gap:(a.querySelector('.o-row.gap')||{}).textContent, allday:a.querySelectorAll('.o-row.allday').length};})()""")
        rec('Agenda: pågående möte markerat', ag['now'] == 'Myloc-genomgång', ag)
        rec('Agenda: nästa möte med nedräkning i realtid', ag['next'] == 'Leverantörsmöte Invacare' and (ag['cd'] or '').upper().startswith('OM 32:'), ag['cd'])
        rec('Agenda: heldag överst, antal kvar; allt ryms på platsen', ag['allday'] == 1 and (ag['stamp'] or '').upper().endswith('4 KVAR')
            and await ev("(function(){var a=document.getElementById('o-agenda');return a.scrollHeight<=parseInt(a.style.maxHeight,10)+1;})()"), ag)
        dim = await ev("(function(){Office.set('rotate.slots.lmid', []); Office.set('rotate.slots.lbot', []); var a=document.getElementById('o-agenda'); a.style.maxHeight='900px'; Agenda.render();"
                       "var d=a.querySelector('.o-row.done'); var r=d?getComputedStyle(d).opacity:'saknas'; Office.set('rotate.slots', Office.DEFAULTS.rotate.slots); OfficeView.place(); Agenda.render(); return r;})()")
        rec('Agenda: genomfört möte tonas ned (när det får plats)', dim not in ('saknas', '1'), dim)
        rec('Agenda: ledig tid mellan möten', (ag['gap'] or '').upper().startswith('LEDIGT'), ag['gap'])
        await pg.wait_for_timeout(2100)
        cd2 = await ev("(document.querySelector('#o-agenda .o-row.next .o-cd')||{}).textContent")
        rec('Agenda: nedräkningen går (uppdateras varje sekund)', cd2 != ag['cd'], '%s → %s' % (ag['cd'], cd2))

        # MARK: Mission Control
        # Som Genvägen på iPhonen skickar Påminnelser (ISO 8601, svenska värden)
        rem_text = '\n'.join(['ORTI¦Jobb',
            'Leverantörsavtal Invacare – svar¦2026-12-01T09:12:00+01:00¦Hög¦Ja¦Nej¦',
            'Rapport incidenter november¦2026-12-01T12:12:00+01:00¦Medel¦Nej¦Nej¦',
            'Behörighetsträd Myloc #pågår¦¦Ingen¦Nej¦Nej¦',
            'Beställ etiketter till lagret¦¦Låg¦Nej¦Nej¦',
            'Uppdatera rutin för returer¦¦Medel¦Nej¦Ja¦2026-12-01T09:40:00+01:00'])
        # genom ntfy (låtsad), till TV:ns eget ämne, som Genvägen gör
        src = await ev('Uppdrag.source()')
        topic = src['url'].rsplit('/', 1)[1]
        await pg.evaluate("([u, b]) => fetch(u, {method: 'POST', body: b})", [RELAY + topic, rem_text])
        await pg.wait_for_timeout(4000)
        rec('Påminnelser från iPhonen kommer fram via TV:ns ntfy-ämne', await ev('Uppdrag.list().length') == 5, await ev('Uppdrag.source()'))
        prs = await ev("Uppdrag.list().map(function(x){return [x.t, x.p, x.s, x.today];})")
        rec('Påminnelser tolkas: prioritet, flaggad = idag, #pågår, slutförd', prs[0] == ['Leverantörsavtal Invacare – svar', 1, 'plan', True]
            and prs[2] == ['Behörighetsträd Myloc', 2, 'doing', False] and prs[3][1] == 3 and prs[4][2] == 'done', prs)
        await pg.wait_for_timeout(600)
        ts = await ev("""(function(){var l=document.querySelectorAll('#o-mission .o-task'), o=[]; l.forEach(function(x){o.push(x.className.replace('o-task ',''));});
          return {cls:o, stamp:document.querySelector('#o-mission .stamp').textContent, late:document.querySelector('#o-mission .o-c.late b')&&document.querySelector('#o-mission .o-c.late b').textContent};})()""")
        stl = await ev("Uppdrag.list().map(function(x){return Uppdrag.status(x);})")
        rec('Mission Control: röd försenad, orange snart, blå pågående, cyan planerad, grön klar', sorted(stl) == sorted(['late', 'soon', 'doing', 'plan', 'done']), stl)
        rec('Mission Control: viktigast först, så många som ryms', [c.split()[0] for c in ts['cls']][:3] == ['late', 'soon', 'doing']
            and await ev("(function(){var a=document.getElementById('o-mission');return a.scrollHeight<=parseInt(a.style.maxHeight,10)+1;})()"), ts['cls'])
        rec('Mission Control: räknare, klara i dag och när listan kom (låtsasklockan ligger ett dygn före ntfy: inaktuell)', (ts['stamp'].startswith('PÅMINNELSER ') or ts['stamp'].startswith('INAKTUELL ')) and ts['stamp'].endswith('1 KLARA') and ts['late'] == '1', ts)
        rec('Ingen egen lista att ändra på TV:n (bara Påminnelser)', await ev("typeof Uppdrag.add === 'undefined' && typeof Uppdrag.edit === 'undefined'"))
        # Neural Intelligence (skärmsläckaren) visar Office under arbetsdagen
        await ev("""window.FMTVAndroid = window.FMTVAndroid || {}; FMTVAndroid.network = function () { return JSON.stringify({type: 'wifi', ssid: 'HUL-Personal',
          rssi: window.__rssi || -52, level: window.__lvl === undefined ? 4 : window.__lvl, mhz: 5180, mbps: 433, ip: '10.20.31.44', loc: true}); };""")
        if await ev("OrtiSaver.supported() && OrtiSaver.show('neural')"):
            await pg.wait_for_timeout(1500)
            nt = await ev("""(function(){var h=document.querySelector('#ortisaver .o3-hud'); var t=h.textContent;
              return [document.querySelector('#ortisaver .n3-state').textContent, t.indexOf('DAGENS AGENDA')>=0, t.indexOf('Myloc')>=0, t.indexOf('MISSION CONTROL')>=0,
                t.indexOf('ARBETSDAG')>=0, t.indexOf('KOMMANDE DAGAR')<0, document.querySelectorAll('#ortisaver .n3-tasks tr').length];})()""")
            nw = await ev("""(function(){var n=document.querySelector('#ortisaver .n3-net').textContent, g=document.querySelector('#ortisaver .n3-sig').textContent;
              return [n.indexOf('HUL-Personal')>=0, n.indexOf('ANSLUTEN')>=0, n.indexOf('5 GHZ')>=0, n.indexOf('433 MBIT/S')>=0, g.indexOf('-52')>=0, g.indexOf('UTMÄRKT')>=0];})()""")
            rec('Neural Intelligence: wifi-namnet, status, band och hastighet under NÄT; dBm och styrka under SIGNAL', all(nw), nw)
            await ev("window.__rssi = -84; window.__lvl = 1; OrtiSaver.hide(); OrtiSaver.show('neural')")
            await pg.wait_for_timeout(1200)
            weak = await ev("[document.querySelector('#ortisaver .n3-st').textContent, document.querySelector('#ortisaver .n3-sig').textContent, OrtiSaver.network().hist.length]")
            rec('Neural Intelligence: svag signal blir gul (SVAG SIGNAL)', weak[0] == 'SVAG SIGNAL' and 'SVAG' in weak[1] and weak[2] >= 2, weak)
            await ev("window.__rssi = -52; window.__lvl = 4")
            rec('Neural Intelligence: arbetsläget, mätarna, dagens agenda och Mission Control', nt[0].startswith('COMMAND MODE') and all(nt[1:6]) and nt[6] == 3, nt)
            await ev("Office.set('mod.privacy', true); OrtiSaver.hide(); OrtiSaver.show('neural')")
            await pg.wait_for_timeout(1500)
            pv = await ev("(function(){var t=document.querySelector('#ortisaver .o3-hud').textContent;return [t.indexOf('Myloc')<0, t.indexOf('Möte')>=0, t.indexOf('Uppdrag 1')>=0];})()")
            rec('Neural Intelligence i integritetsläget: inga titlar', all(pv), pv)
            await ev("Office.set('mod.privacy', false); OrtiSaver.hide()")
            await pg.wait_for_timeout(1500)
        else:
            rec('Neural Intelligence: ingen WebGL i testet (hoppas över)', True)
        # Command Center (kommando.js): skärmsläckaren för arbetsdagen
        cc = await ev("""(function(){ var ok = CommandSaver.show(); var r = document.getElementById('cmdsaver');
          return [ok, CommandSaver.isOn(), CommandSaver.workday(), Prefs.cmdWork(), r.className, r.querySelector('.c-time').textContent.length,
            r.querySelector('.c-week').textContent]; })()""")
        rec('Command Center: visas under arbetsdagen med klockan och läget', cc[0] and cc[1] and cc[2] and cc[3] and cc[4] == 'on' and cc[5] == 7 and 'COMMAND MODE' in cc[6], cc)
        cs = await ev("""(function(){ var a = Office.set('cmd.slots', {p1:'chip',p2:'arshjul',p3:'clock',p4:'arenden',p5:'agenda',p6:'barca',p7:'spotify',p8:'traffic',p9:''});
          var b = Office.set('cmd.slots', {p1:'clock',p2:'clock'}); var sl = CommandSaver.slots(); CommandSaver.redraw();
          var r = [a, b, sl.p2, sl.p4, sl.p9, document.querySelector('#cmdsaver .c-clock').style.left];
          Office.set('cmd.slots', CommandSaver.DEF_SLOTS); return r; })()""")
        rec('Command Center: egna platser (årshjul, ärenden, Barça, Spotify, tom plats); samma ruta två gånger godtas inte', cs == [True, False, 'arshjul', 'arenden', '', '1280px'], cs)
        await ev("CommandSaver.hide()")
        rec('Command Center: döljs igen', await ev("!CommandSaver.isOn() && document.getElementById('cmdsaver').className === ''"))

        # MARK: Systemstatus
        await ev('OfficeSystem.check()')
        await pg.wait_for_timeout(1500)
        sv = await ev("OfficeSystem.services().map(function(s){return s.id+':'+s.lvl;})")
        d = dict(x.split(':') for x in sv)
        rec('System: nät och svarstid gröna efter en riktig kontroll', d.get('net') == 'ok' and d.get('ping') == 'ok', sv)
        rec('System: kalender, trafik och väder ur sina senaste svar', d.get('kal') == 'ok' and d.get('trafik') == 'ok' and d.get('vader') == 'ok', sv)
        rec('System: rösten grå (okänd) när den inte har provats – aldrig grön utan bevis', d.get('rost') == 'unk', sv)

        # MARK: Produktivitet
        pv = await ev("(function(){var g=document.querySelectorAll('#o-perf .o-gv'); return [g[0].textContent,g[1].textContent,g[2].textContent, document.querySelectorAll('#o-perf .o-v')[1].textContent];})()")
        rec('Produktivitet: dagens förlopp 36 %, möten 1/5, uppdrag 1/5, tid kvar', pv[0] == '36%' and pv[1] == '1/5' and pv[2] == '1/5' and pv[3].startswith('5 h'), pv)
        await shot('01-command')

        # MARK: Integritetsläget
        await ev("Office.set('mod.privacy', true); Agenda.render(); Lagen.apply();")
        await pg.wait_for_timeout(1200)
        pr = await ev("""[(document.querySelector('#o-agenda .o-row.next .o-n')||{}).textContent, document.querySelector('#o-mission .o-task .o-n').textContent,
          document.getElementById('o-mode').textContent, (document.querySelector('#o-agenda .o-w')||{textContent:''}).textContent]""")
        rec('Integritetsläge: mötesrubriker dolda ("Möte")', pr[0] == 'Möte', pr)
        rec('Integritetsläge: uppdrag dolda ("Uppdrag 1")', pr[1] == 'Uppdrag 1', pr)
        rec('Integritetsläge: märkt på skärmen', 'INTEGRITETSLÄGE' in pr[2], pr[2])
        ctxt = await ev("Orti._ctx ? Orti._ctx() : ''")
        await shot('02-integritet')
        await ev("Office.set('mod.privacy', false); Agenda.render();")

        # MARK: Röstpåminnelser
        await ev(SAID)
        await set_time(10, 39)
        await pg.clock.fast_forward(31000)
        await pg.wait_for_timeout(800)
        cap = await ev("(document.querySelector('#orti .orti-cap')||{}).textContent")
        rec('Påminnelse 5 min före (standard 10 och 5)', cap and 'Om 6 minuter börjar Leverantörsmöte Invacare, på Teams.' == cap or (cap or '').startswith('Om 5 minuter börjar Leverantörsmöte'), cap)
        n_before = await ev("window.__said.filter(function(t){return t.indexOf('Om ')===0;}).length")
        await pg.clock.fast_forward(31000)
        await pg.wait_for_timeout(800)
        n_after = await ev("window.__said.filter(function(t){return t.indexOf('Om ')===0;}).length")
        rec('Ingen dubbel påminnelse när två steg möts (omstart mellan stegen)', n_before == n_after, '%s → %s' % (n_before, n_after))
        await set_time(10, 41)
        await pg.clock.fast_forward(31000)
        await pg.wait_for_timeout(800)
        n3 = await ev("window.__said.filter(function(t){return t.indexOf('Om ')===0;}).length")
        rec('Samma steg sägs inte igen', n3 == n_after, '%s → %s' % (n_after, n3))
        await ev("Office.set('remind', [15, 1]); Office.set('mod.privacy', true);")
        await set_time(12, 46)
        await pg.clock.fast_forward(31000)
        await pg.wait_for_timeout(800)
        cap2 = await ev("(document.querySelector('#orti .orti-cap')||{}).textContent")
        rec('Valbara steg (15 min) och integritetsläget: bara "ett möte"', cap2 in ('Om 14 minuter börjar ett möte.', 'Om 13 minuter börjar ett möte.'), cap2)
        await ev("Office.set('remind', [10, 5]); Office.set('mod.privacy', false);")

        # MARK: Lägen enligt schemat
        for (h, mi, want) in [(7, 30, 'morning'), (12, 20, 'lunch'), (13, 30, 'command'), (15, 20, 'eod'), (16, 30, 'off')]:
            await set_time(h, mi)
            m = await ev('Lagen.current().mode')
            on = await ev("document.body.classList.contains('office-on')")
            rec('Schema %02d:%02d → %s' % (h, mi, want), m == want and on == (want not in ('std', 'off')), '%s office-on=%s' % (m, on))
            if want in ('morning', 'lunch', 'eod'):
                await shot('03-' + want)
        # Off Duty: utanför arbetstiden och på lediga dagar; Command Center som skärmsläckare, möten och uppgifter anonyma
        od = await ev("[Lagen.current().source, Office.privacy(), Office.get('mod.privacy'), CommandSaver.workday(), document.querySelector('#o-mode .m').textContent, document.body.classList.contains('office-privacy')]")
        rec('Off Duty efter arbetsdagen: anonymt (utan att integritetsvalet ändras), Command Center gäller', od == ['off', True, False, True, 'OFF DUTY', True], od)
        await set_time(6, 30)
        rec('Off Duty före arbetsdagen (06:30)', await ev('Lagen.current().mode') == 'off')
        nx = await ev('(Lagen.current().next||{}).mode')
        rec('Off Duty: nästa byte är arbetsdagens början', nx == 'morning', nx)
        await set_time(10, 0, (2026, 12, 5))
        rec('Lördag → Off Duty (arbetsdagar mån–fre)', await ev('Lagen.current().mode') == 'off')
        await ev("Office.set('offDuty', false); Lagen.apply();")
        sat = await ev('[Lagen.current().mode, Office.privacy(), CommandSaver.workday()]')
        rec('Off Duty avslaget: lördag → standardläge som förut', sat == ['std', False, False], sat)
        await ev("Office.set('offDuty', true); Lagen.apply();")
        h4b = await ev("(function(){var s=document.getElementById('h4sys');return s?getComputedStyle(s).display:'saknas';})()")
        rec('Standardläget: v4 som förut (System-noden tillbaka)', h4b != 'none', h4b)

        # MARK: Kodlåset i Off Duty (kodlas.js)
        KEY = "(function(k, ph){var e=document.createEvent('Event');e.initEvent('keydown',true,true);Object.defineProperty(e,'keyCode',{get:function(){return k}});if(ph)e.fromPhone=true;(document.activeElement||document).dispatchEvent(e);})(%d, %s)"
        async def key(k, phone=False):
            await ev(KEY % (k, 'true' if phone else 'false'))
            await pg.wait_for_timeout(60)
        await set_time(10, 0)
        rec('Kodlås: utan kod låst aldrig', await ev('Kodlas.locked()') is False)
        await ev("Kodlas.setCode('UUDLO')")
        rec('Kodlås: inte under arbetstid', await ev('[Kodlas.locked(), Kodlas.state().set, Kodlas.state().len]') == [False, True, 5])
        ls = await ev("localStorage.getItem('fmtv.office.lock')")
        rec('Kodlås: koden sparas bara som hash', 'UUDLO' not in ls and len(__import__('json').loads(ls)['hash']) == 64, ls[:80])
        await set_time(18, 0)
        await ev('CommandSaver.show()')
        rec('Kodlås: Off Duty 18:00 → låst', await ev('Kodlas.locked()') is True)
        await key(39)
        kl = await ev("[document.getElementById('kodlas').className, CommandSaver.isOn(), document.querySelectorAll('#kodlas .kl-dot').length]")
        rec('Kodlås: första trycket visar rutan, Command Center ligger kvar', kl == ['on', True, 5], kl)
        await shot('09-kodlas')
        for k in (38, 38, 38, 38, 38):
            await key(k)
        rec('Kodlås: fel kod', await ev("document.querySelector('#kodlas .kl-msg').textContent") == 'Fel kod')
        for i in range(2):
            for k in (40, 40, 40, 40, 40):
                await key(k)
        p3 = await ev('Kodlas.state()')
        rec('Kodlås: tre fel → paus 30 s och loggen', 25 <= p3['pause'] <= 30 and p3['log'][-1]['n'] == 3, p3)
        for k in (38, 38, 40, 37, 13):
            await key(k)
        rec('Kodlås: under pausen hjälper inte rätt kod', await ev('Kodlas.locked()') is True)
        await pg.clock.run_for(31000)   # pausen och rutan (stängs efter 20 s utan tryck)
        await key(39)
        for k in (38, 38, 40, 37, 13):
            await key(k)
        u = await ev("[Kodlas.locked(), document.getElementById('kodlas').className, CommandSaver.isOn()]")
        rec('Kodlås: rätt kod efter pausen låser upp (Command Center kvar tills nästa tryck)', u == [False, '', True], u)
        await key(39)
        rec('Kodlås: upplåst – trycket går fram (Command Center stängs)', await ev('CommandSaver.isOn()') is False)
        await pg.clock.set_system_time((await ev('Date.now()')) / 1000 + 6 * 60)
        rec('Kodlås: låst igen efter 5 minuter utan tryck', await ev('Kodlas.locked()') is True)
        await ev('CommandSaver.show()')
        await key(39, True)
        rec('Kodlås: mobilens fjärr går igenom låset', await ev("[CommandSaver.isOn(), document.getElementById('kodlas').className, Kodlas.locked()]") == [False, '', True])
        await ev("Lagen.choose('off', false)")
        await set_time(10, 0)
        rec('Kodlås: Off Duty valt för hand mitt på dagen → låst', await ev('Kodlas.locked()') is True)
        await ev("Lagen.choose('auto', false)")
        rec('Kodlås: tillbaka till schemat (10:00) → olåst', await ev('Kodlas.locked()') is False)
        rec('Kodlås: inställningarna (idle 1–60, på/av)', await ev("[Office.set('lock.idle', 0), Office.set('lock.idle', 10), Office.get('lock.idle'), Office.set('lock.idle', 5)]") == [False, True, 10, True])
        sn = await ev('Office.snapshot().lock')
        rec('Kodlås: till mobilen utan hash eller salt', sn and 'hash' not in sn and 'salt' not in sn and sn['set'] is True, sn)
        await ev('Kodlas.clear(); Kodlas.clearLog()')

        # Röstspärren per läge
        await set_time(12, 20)
        vl = await ev("[Office.allowVoice('remind'), Office.allowVoice('brief'), Office.allowVoice('traffic')]")
        rec('Lunch: mötespåminnelser (viktiga) ja, sammanfattning nej, övrigt ja', vl == [True, False, True], vl)

        # MARK: Manuellt läge och omstart
        await set_time(10, 12)
        await ev("Lagen.choose('lunch', false)")
        c1 = await ev('Lagen.current()')
        rec('Manuellt läge (tillfälligt) går före schemat', c1['mode'] == 'lunch' and c1['source'] == 'manual', c1)
        await pg.reload()
        await pg.wait_for_function('window.Lagen && window.Briefing', timeout=30000)
        await pg.wait_for_timeout(3000)
        c2 = await ev('Lagen.current()')
        rec('Omstart: manuellt läge återställs', c2['mode'] == 'lunch' and c2['source'] == 'manual', c2)
        await set_time(12, 5)
        rec('Tillfälligt läge släpper vid nästa schemabyte (12:00)', await ev('Lagen.current().source') == 'schedule')
        await ev("Lagen.choose('eod', true)")
        await set_time(13, 30)
        c3 = await ev('Lagen.current()')
        rec('Permanent manuellt läge ligger kvar över schemabyten', c3['mode'] == 'eod' and c3['permanent'], c3)
        await ev("Lagen.choose('auto')")
        rec('Automatiskt läge tillbaka', await ev('Lagen.current().mode') == 'command')

        # MARK: Deep Focus
        await set_time(10, 12)
        await ev('Fokus.start(25)')
        await pg.wait_for_timeout(1500)
        f1 = await ev("[Lagen.current().mode, document.getElementById('o-focus').className, document.querySelector('#o-focus .o-ftime').textContent, Office.allowVoice('remind'), Office.allowVoice('focus')]")
        rec('Deep Focus: läget, ringen och tiden i kärnan', f1[0] == 'focus' and 'on' in f1[1] and f1[2].startswith('24:5'), f1)
        rec('Deep Focus: icke-kritiska röstmeddelanden tystas', f1[3] is False and f1[4] is True, f1)
        await shot('04-focus')
        await ev('Fokus.pause()')
        await pg.reload()
        await pg.wait_for_function('window.Lagen && window.Fokus', timeout=30000)
        await pg.wait_for_timeout(2500)
        f2 = await ev('[Fokus.state(), Lagen.current().mode]')
        rec('Omstart mitt i fokus: perioden och pausen finns kvar', f2[0] and f2[0]['paused'] and f2[1] == 'focus', f2)
        await ev('Fokus.resume()')
        await pg.clock.fast_forward(25 * 60000)
        await pg.wait_for_timeout(1500)
        f3 = await ev("[Fokus.active(), Lagen.current().mode, Math.round(Fokus.today()/60000)]")
        rec('Fokus klar: tillbaka till schemat, fokustiden registrerad', f3[0] is False and f3[1] == 'command' and f3[2] >= 24, f3)
        pv2 = await ev("Prestanda.render(); document.querySelectorAll('#o-perf .o-v')[0].textContent")
        rec('Produktivitet: total fokustid', pv2.startswith('2') and 'min' in pv2, pv2)

        # MARK: Rotation och prioritet
        await set_time(10, 12)
        await ev("Office.set('rotate.secs', 5)")
        a1 = await ev('OfficeView.shown().rtop')
        await pg.wait_for_timeout(6500)
        a2 = await ev('OfficeView.shown().rtop')
        rec('Rotation: övre högra platsen byter (Atmosfär ↔ Barça)', a1 != a2 and {a1, a2} == {'atmos', 'barca'}, '%s → %s' % (a1, a2))
        await ev("Office.set('rotate.slots.ltop', ['mission', 'agenda']); Office.set('rotate.slots.lmid', [])")
        await set_time(10, 37)
        await ev('Agenda.render()')
        await pg.wait_for_timeout(7000)
        rec('Viktig händelse (möte om < 10 min) håller agendan framme', await ev('OfficeView.shown().ltop') == 'agenda')
        await ev("Office.set('rotate.slots', Office.DEFAULTS.rotate.slots); Office.set('rotate.secs', 20)")
        # Spotify-rutan (spotify.js, bara medan musik spelas): nere till höger, först i Lunch Mode
        await ev("var sp=document.createElement('div'); sp.id='spotify'; sp.className='glass live'; sp.innerHTML='<div class=\"head\"><span class=\"dot\"></span><span class=\"name\">Spotify</span><span class=\"stamp\">Spelar</span></div><div class=\"body\"><div class=\"art\"></div><div class=\"info\"><div class=\"title\">Testlåt med ett ganska långt namn</div><div class=\"artist\">Testartist</div><div class=\"bar\"><div class=\"fill\" style=\"width:40%\"></div></div><div class=\"times\">1:24 / 3:30</div></div><div class=\"eq\"><i></i><i></i><i></i><i></i><i></i></div></div>'; document.getElementById('top').appendChild(sp); OfficeView.place();")
        await set_time(12, 20)
        await pg.wait_for_timeout(1500)
        await ev("document.body.classList.remove('zshelf')")   # fjärren står inte på Favoriter
        await pg.wait_for_timeout(700)
        spl = await ev("""(function(){function b(id){var r=document.getElementById(id).getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.bottom),getComputedStyle(document.getElementById(id)).opacity];}
          var v=OfficeView.shown(); return [v.cbot, v.rbot, b('spotify'), b('trafik'), getComputedStyle(document.getElementById('tiles')).opacity, document.body.classList.contains('o-cbot')];})()""")
        rec('Spotify spelar: mitt nere över Favoriter (som göms), trafiken kvar till höger', spl[0] == 'spotify' and spl[1] == 'traffic'
            and abs(spl[2][0] - 570) <= 10 and abs(spl[2][1] - 866) <= 10 and spl[4] == '0' and spl[5] and spl[3][0] >= 1400, spl)
        rec('Lunch Mode: Spotify tonas inte', float(spl[2][3]) > 0.9, spl[2][3])
        await shot('08-spotify-mitten')
        await ev("document.body.classList.add('zshelf')")
        await pg.wait_for_timeout(700)
        zs = await ev("[getComputedStyle(document.getElementById('tiles')).opacity, getComputedStyle(document.getElementById('spotify')).opacity]")
        rec('Fjärren går ner till Favoriter: de syns igen och Spotify viker undan', zs[0] == '1' and float(zs[1]) < 0.1, zs)
        await shot('09-favoriter-fram')
        await ev("document.getElementById('spotify').remove(); OfficeView.place();")
        await set_time(10, 12)
        await pg.wait_for_timeout(1200)
        rec('Ingen musik: trafiken på platsen igen', await ev('OfficeView.shown().rbot') == 'traffic')
        clock2 = await ev("document.getElementById('clock').getBoundingClientRect().left|0")
        rec('Rotationen rör aldrig klockan (v4:s egen drift mot inbränning högst några px)', abs(clock2 - clock[0]) <= 8, '%s → %s' % (clock[0], clock2))

        # MARK: HUL:s årshjul och HUL-ärendena (arshjul.js)
        await ev("Arshjul.reload()")
        await pg.wait_for_function('Arshjul.health().at > 0', timeout=15000)
        hs = await ev("[Arshjul.stats(), Office.get('rotate.slots').ltop, Office.get('rotate.slots').lmid, Arshjul.health().linked]")
        rec('Årshjulet: filen hämtas genom årshjulsskriptet (egen länk, ?d=hul)', hs[3] and hs[0]['open'] == 3 and hs[0]['done'] == 1, hs[0])
        rec('Årshjulet: 2 öppna utan ansvarig, 1 försenat, 1 med prio 1', hs[0]['noOwner'] == 2 and hs[0]['late'] == 1 and hs[0]['p1'] == 1, hs[0])
        rec('Årshjulet roterar med agendan, ärendena med Mission Control', hs[1] == ['agenda', 'arshjul'] and hs[2] == ['mission', 'arenden'], hs[1:3])
        await ev("Office.set('rotate.slots.ltop', ['arshjul']); Office.set('rotate.slots.lmid', ['arenden'])")
        await pg.wait_for_timeout(1500)
        hj = await ev("""(function(){var w=document.getElementById('o-arshjul'), a=document.getElementById('o-arenden'), v=OfficeView.shown();
          var it=w.querySelectorAll('.hj-it'), rows=a.querySelectorAll('.o-task');
          return [v.ltop, v.lmid, w.querySelectorAll('svg path').length, w.querySelector('.hj-w').textContent, it.length, it[0].textContent,
            rows.length, rows[0].className, rows[0].textContent, a.querySelector('.head .stamp').textContent, getComputedStyle(w).opacity];})()""")
        rec('Årshjulet visas uppe till vänster: hjulet med månader, aktiviteter och dagens vecka', hj[0] == 'arshjul' and hj[2] >= 16 and hj[3] == 'V 49' and float(hj[10]) > 0.9, hj[:4])
        rec('Årshjulet: de närmaste aktiviteterna, pågående först', hj[4] >= 3 and 'PÅGÅR' in hj[5], hj[4:6])
        rec('HUL-ärendena: öppna efter prioritet, försenat först (T-002, 1/3 delmoment)', hj[1] == 'arenden' and hj[6] == 3 and 'late' in hj[7] and 'T-002' in hj[8] and 'EJ TILLDELAD' in hj[8] and '1/3' in hj[8], hj[6:9])
        rec('HUL-ärendena: antalet klara i stämpeln (inget filter)', hj[9] == '1 KLARA', hj[9])
        await shot('05-arshjul')
        await ev("Office.set('mod.privacy', true)")
        await pg.wait_for_timeout(800)
        hp = await ev("""[document.querySelector('#o-arenden .o-task .o-n').textContent, document.querySelector('#o-arshjul .hj-n').textContent,
          document.getElementById('o-arenden').textContent.indexOf('Anna') < 0 && document.getElementById('o-arenden').textContent.indexOf('Testärende') < 0]""")
        rec('Integritetsläge: årshjulet och ärendena utan rubriker och namn', hp[0] == 'Ärende 1' and hp[1] == 'Aktivitet 1' and hp[2], hp)
        await ev("Office.set('mod.privacy', false); Office.set('rotate.slots', Office.DEFAULTS.rotate.slots)")
        # Hela årshjulet: OK på panelen (som Barça-rutan), ◀ ▶ byter år, Tillbaka stänger
        await ev("Arshjul.open('arshjul')")
        await pg.wait_for_timeout(1200)
        fo = await ev("""(function(){var f=document.getElementById('hjfull');return [Arshjul.isOpen(), f.querySelector('.hf-year').textContent,
          f.querySelectorAll('.hf-wheel textPath').length, f.querySelectorAll('.hf-ar').length, f.querySelectorAll('.hf-col .hj-it').length, getComputedStyle(f).display];})()""")
        rec('Hela årshjulet öppnas: 2026, månadsnamn och etiketter i hjulet, ärendena och aktiviteterna till höger', fo[0] and fo[1] == '2026' and fo[2] >= 12 and fo[3] == 3 and fo[4] >= 3 and fo[5] == 'block', fo)
        st6 = await ev("Array.prototype.map.call(document.querySelectorAll('#hjfull .hf-st'), function(e){return e.textContent;})")
        rec('Hela årshjulet: delmomenten under ärendet, de som inte är klara först', st6 == ['○ Produktstrukturer', '○ Produktgrupper', '✓ Ordertyp'], st6)
        await shot('06-arshjul-hela')
        await pg.keyboard.press('ArrowRight')
        await pg.wait_for_timeout(600)
        y2 = await ev("[document.querySelector('#hjfull .hf-year').textContent, document.querySelectorAll('#hjfull .hf-col .hj-it').length]")
        rec('▶ byter till 2027 med årets aktiviteter', y2 == ['2027', 3], y2)
        await shot('07-arshjul-2027')
        await pg.keyboard.press('ArrowLeft')
        await pg.keyboard.press('Escape')
        await pg.wait_for_timeout(500)
        rec('Tillbaka stänger hela årshjulet', await ev('!Arshjul.isOpen()'))
        await ev("Arshjul.setFilter({view: 'all', owner: 'Bo'})")
        fl = await ev("[Arshjul.shown().map(function(a){return a.code;}), document.querySelector('#o-arenden .head .stamp').textContent]")
        rec('Filtret: alla ärenden med ansvarig Bo (även klara), syns i stämpeln', fl[0] == ['T-003'] and 'BO' in fl[1], fl)
        await ev("Arshjul.setFilter({})")

        # MARK: Sammanfattningar
        await set_time(8, 15)
        tm = await ev("Briefing.text('morning')")
        rec('Morgonsammanfattning ur riktiga data', tm.startswith('God morgon. Du har fem möten och en prioriterad arbetsuppgift i dag.') and 'klockan 8:30' in tm, tm)
        await set_time(12, 5)
        tl = await ev("Briefing.text('lunch')")
        rec('Lunchsammanfattning', tl.startswith('Du har genomfört tre möten och slutfört') and 'Efter lunch väntar två möten' in tl, tl)
        await set_time(15, 30)
        te = await ev("Briefing.text('eod')")
        rec('Dagsslut: slutförda uppgifter och morgondagens möten', te.startswith('Arbetsdagen närmar sig sitt slut.') and 'I morgon har du två planerade möten, det första klockan 9.' in te, te)
        await ev(SAID)
        await set_time(8, 16, (2026, 12, 2))
        await pg.clock.fast_forward(31000)
        await pg.wait_for_timeout(800)
        b1 = await ev("[Orti.since('brief-morning-2026-12-02'), JSON.parse(localStorage.getItem('fmtv.office.brief')||'{}').morning]")
        await pg.clock.fast_forward(31000)
        said = await ev("window.__said.filter(function(t){return t.indexOf('God morgon.')===0;}).length")
        rec('Morgonsammanfattningen sägs på sin tid, en gång per dag', b1[0] < 60000 and b1[1] == '2026-12-02' and said == 1, [b1, said])

        # MARK: Sommar- och vintertid
        dst = await ev("[Office.now(Date.UTC(2026,2,29,0,30)).h, Office.now(Date.UTC(2026,2,29,1,30)).h, Office.now(Date.UTC(2026,9,25,0,30)).h, Office.now(Date.UTC(2026,9,25,1,30)).h]")
        rec('Stockholmstid: sommartid 29 mars och vintertid 25 oktober', dst == [1, 3, 2, 2], dst)

        # MARK: Moduler av och på
        await set_time(10, 12)
        await ev("Office.set('mod.perf', false)")
        await pg.wait_for_timeout(1500)
        rec('En modul av (Produktivitet): platsen tom', await ev('OfficeView.shown().rmid') == '')
        await ev("Office.set('mod.perf', true); Office.set('on', false)")
        await pg.wait_for_timeout(1500)
        off = await ev("[document.body.classList.contains('office-on'), getComputedStyle(document.getElementById('h4sys')).display]")
        rec('O.R.T.I. Office av: startsidan exakt som förut', off[0] is False and off[1] != 'none', off)
        await shot('05-office-av')
        await ev("Office.set('on', true)")

        # MARK: Ögonblicksbilden till mobilen
        sz = await ev("JSON.stringify({t:'office', s: Office.snapshot(), note:'', ok:true, rev:Date.now()}).length")
        rec('Office-läget till mobilen ryms i ett ntfy-meddelande (< 4 kB)', sz < 4000, '%d byte' % sz)
        await pg.reload()
        await pg.wait_for_function('window.Uppdrag && window.Office', timeout=30000)
        await pg.wait_for_timeout(2500)
        rec('Omstart: Påminnelserna finns kvar på TV:n', await ev('Uppdrag.list().length') == 5)
        bad = await ev("[Office.set('rotate.slots.ltop', ['<img>']), Office.set('sys.target', 'http://x'), Office.set('remind', [7]), Office.set('mod.agenda', 'ja'), Office.set('okänd', 1)]")
        rec('Office.set: värden utanför vitlistan nekas', bad == [False] * 5, bad)
        okset = await ev("Office.set('rotate.slots', Office.DEFAULTS.rotate.slots)")
        rec('Office.set: hela platslistan går att återställa', okset is True)
        rec('Inga JavaScript-fel på TV:n', not ERRORS, ERRORS[:3])
        await br.close()

    json.dump(R, open('/tmp/office-results.json', 'w'), ensure_ascii=False, indent=1)
    ok = sum(1 for r in R if r['ok'])
    print('%d/%d godkända' % (ok, len(R)))
    sys.exit(0 if ok == len(R) else 1)


if __name__ == "__main__":
    asyncio.run(main())
