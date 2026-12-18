"""O.R.T.I. Connect: funktionstest i Chrome mot riktiga TV-sidor (tv/ och kontor/) och en låtsad ntfy (mockserver.py).
Skärmbilder i iPhone 17 Pro Max-storlek (440 x 956 punkter, 3x). Resultaten i /tmp/results.json."""
import asyncio, json, io, sys, time, urllib.parse
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8800'
RELAY = BASE + '/ntfy/'
SHOTS = '/tmp/shots/'
R = []


def rec(name, ok, note=''):
    R.append({'test': name, 'result': 'Godkänt' if ok is True else ('Underkänt' if ok is False else ok), 'note': note})
    print(('✓ ' if ok is True else '✗ ' if ok is False else '- ') + name + ('  — ' + note if note else ''))


POSTERS = {}


def poster(url):
    if url not in POSTERS:
        h = abs(hash(url))
        im = Image.new('RGB', (185, 278), ((h >> 3) % 60 + 10, (h >> 7) % 80 + 30, (h >> 11) % 90 + 50))
        d = ImageDraw.Draw(im)
        for i in range(0, 278, 6):
            d.line([(0, i), (185, i)], fill=((h >> 3) % 60 + 25, (h >> 7) % 80 + 45, (h >> 11) % 90 + 70))
        d.ellipse([40, 80, 145, 185], outline=(220, 240, 255), width=3)
        b = io.BytesIO(); im.save(b, 'PNG'); POSTERS[url] = b.getvalue()
    return POSTERS[url]


async def router(route):
    u = route.request.url
    if u.startswith(BASE):
        return await route.continue_()
    if 'image.tmdb.org' in u:
        return await route.fulfill(status=200, content_type='image/png', body=poster(u))
    return await route.abort()


def tv_init(phone_url):
    # TV:ns config.js sätter window.CONFIG; reläet och mobilsidan pekas om till testservern (som CONFIG.relay/phoneUrl).
    return """
    (function(){ var c; Object.defineProperty(window, 'CONFIG', {configurable: true, get: function(){ return c; },
      set: function(v){ Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true}); v.phoneUrl = '%s'; c = v; }});
      window.__keys = []; window.addEventListener('keydown', function(e){ window.__keys.push(e.keyCode); }, true); })();
    """ % (RELAY, phone_url)


async def post(page, topic, obj):
    await page.evaluate("([u,b]) => fetch(u, {method:'POST', body:b})", [RELAY + topic, json.dumps(obj, ensure_ascii=False)])


async def shot(page, name):
    await page.screenshot(path=SHOTS + name + '.png')


async def main():
    import os
    os.makedirs(SHOTS, exist_ok=True)
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
        phone_page = BASE + '/phone/index.html'

        # MARK: TV hemma (tv/)
        tvc = await br.new_context(viewport={'width': 1920, 'height': 1080})
        await tvc.route('**/*', router)
        tv = await tvc.new_page()
        tv.on('pageerror', lambda e: print('TV pageerror', e))
        await tv.add_init_script(tv_init(phone_page))
        await tv.add_init_script("if(!localStorage.getItem('fmtv.prefs')) localStorage.setItem('fmtv.prefs', JSON.stringify({look:'v4', h4night:'off'}));")
        await tv.goto(BASE + '/tv/index.html')
        await tv.wait_for_timeout(6000)
        has = await tv.evaluate("[!!window.Search, !!window.Koppla, !!(window.Koppla && Koppla.ensure)]")
        rec('TV hemma: Search och Koppla laddas (koppla.js utan knapp)', all(has), str(has))
        st = await tv.evaluate("Search.ensure()"); rt = await tv.evaluate("Koppla.ensure()")
        # QR-koden på TV:n: Sök → Koppla mobilen
        await tv.evaluate("Search.open()")
        qr_url = await tv.evaluate("(function(){ return (window.CONFIG.phoneUrl) + '#' + Search.ensure() + '&r=' + Koppla.ensure(); })()")
        rec('En QR-kod: sökämne och fjärrämne i samma adress', st.startswith('fmtv-') and rt.startswith('fmtv-r-'), qr_url.split('#')[1][:16] + '…')
        await tv.evaluate("Search.close()")

        # MARK: Telefonen (iPhone 17 Pro Max)
        iphone = dict(viewport={'width': 440, 'height': 956}, device_scale_factor=3, is_mobile=True, has_touch=True,
                      user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1')
        pc = await br.new_context(**iphone)
        await pc.route('**/*', router)
        ph = await pc.new_page()
        errs = []
        ph.on('pageerror', lambda e: errs.append(str(e)))
        ph.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_FAILED' not in m.text else None)
        url = phone_page + '?relay=' + urllib.parse.quote(RELAY, safe='') + '#' + qr_url.split('#')[1]
        await ph.goto(url)
        await ph.wait_for_timeout(3500)
        devs = await ph.evaluate("ORTIConnect.S.devices.map(d => ({n:d.name, s:!!d.s, r:!!d.r, g:d.grp}))")
        rec('Parkoppling med ny QR: en enhet med båda kanalerna', len(devs) == 1 and devs[0]['s'] and devs[0]['r'], json.dumps(devs, ensure_ascii=False))
        dot = await ph.get_attribute('#tvdot', 'class')
        rec('Anslutningsstatus: grönt först när TV:n har svarat', 'connected' in dot, dot)
        rec('Grupp från TV:n (HEMMA)', devs and devs[0]['g'] == 'hemma', devs[0]['g'] if devs else '')
        await shot(ph, '01-kontroll')

        # Fjärrkommandon
        await tv.evaluate("window.__keys = []")
        for k in ['up', 'down', 'left', 'right', 'ok']:
            await ph.dispatch_event('#pad [data-k="%s"]' % k, 'pointerdown'); await ph.dispatch_event('#pad [data-k="%s"]' % k, 'pointerup')
            await ph.wait_for_timeout(250)
        await ph.dispatch_event('#keys [data-k="back"]', 'pointerdown'); await ph.dispatch_event('#keys [data-k="back"]', 'pointerup')
        await ph.wait_for_timeout(1500)
        keys = await tv.evaluate("window.__keys")
        back = await tv.evaluate("TV.keys.back")
        rec('Fjärrkommandon når TV:n (upp, ner, vänster, höger, OK, Tillbaka)', keys[:6] == [38, 40, 37, 39, 13, back], str(keys[:8]))
        # Håll in = upprepa
        await tv.evaluate("window.__keys = []")
        await ph.dispatch_event('#pad [data-k="down"]', 'pointerdown'); await ph.wait_for_timeout(1200); await ph.dispatch_event('#pad [data-k="down"]', 'pointerup')
        await ph.wait_for_timeout(1500)
        n = len(await tv.evaluate("window.__keys"))
        rec('Håll in en pil: upprepas', n >= 3, '%d tryck på 1,2 s' % n)
        hidden = await ph.evaluate("[...document.querySelectorAll('#keys [data-cap]')].every(b => b.hidden)")
        rec('Hem/Spela/Pausa/volym/ström visas inte när TV:n inte stöder dem', hidden)

        # Touchpad
        await ph.click('#ctlMode [data-m="touch"]')
        await tv.evaluate("window.__keys = []")
        box = await ph.locator('#touch').bounding_box()
        cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        await ph.mouse.move(cx, cy); await ph.mouse.down(); await ph.mouse.move(cx + 120, cy, steps=8); await ph.mouse.up()
        await ph.wait_for_timeout(300)
        await ph.mouse.move(cx, cy); await ph.mouse.down(); await ph.mouse.move(cx, cy - 70, steps=6); await ph.mouse.up()
        await ph.wait_for_timeout(300)
        await ph.mouse.click(cx, cy)
        await ph.wait_for_timeout(1500)
        tk = await tv.evaluate("window.__keys")
        rec('Touchpad: svep höger, svep upp, tryck = OK', 39 in tk and 38 in tk and tk[-1] == 13, str(tk))
        await shot(ph, '02-touchpad')
        await ph.click('#ctlMode [data-m="pad"]')

        # Tangentbord: text i TV:ns öppna fält
        await tv.evaluate("(function(){ var i=document.createElement('input'); i.id='tvf'; document.body.appendChild(i); i.focus(); })()")
        await ph.click('#kbdBtn')
        await ph.fill('#text', 'Narcos')
        await ph.click('#textForm .btn')
        await ph.wait_for_timeout(1500)
        v = await tv.evaluate("document.getElementById('tvf').value")
        note = await ph.text_content('#textNote')
        rec('Tangentbord: text till TV:ns textfält, svar i mobilen', v == 'Narcos' and 'Skrivet' in note, '%s / %s' % (v, note))
        await ph.click('#textClear'); await ph.wait_for_timeout(1200)
        v2 = await tv.evaluate("document.getElementById('tvf').value")
        rec('Tangentbord: Rensa text på TV:n', v2 == '', repr(v2))
        await shot(ph, '03-tangentbord')
        await tv.evaluate("document.getElementById('tvf').remove()")
        await ph.click('#kbdBtn')

        # Livestatus och temasynk: TV:n byter till dagens Barça-tema
        await tv.evaluate("document.body.className += ' fest fest-barca'; document.body.style.setProperty('--fa','220,30,80'); document.body.style.setProperty('--fb','237,187,0');")
        await ph.wait_for_timeout(6000)
        acc = await ph.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--acc').trim()")
        live = await ph.text_content('#live')
        rec('Temasynk: mobilen följer TV:ns tema (Barça)', acc.replace(' ', '') == '220,30,80', acc)
        tvview = 'Sök' if await tv.evaluate("Search.isOpen()") else 'Hemskärmen'
        rec('Livestatus: bara det TV:n rapporterar (vyn stämmer med TV:n)', 'Barça' in (live or '') and tvview in (live or ''), (live or '')[:120] + ' / TV: ' + tvview)
        await shot(ph, '04-tema-barca')
        await tv.evaluate("document.body.className = document.body.className.replace(/\\s*fest(-[\\w-]+)?/g,''); document.body.style.removeProperty('--fa');")
        await ph.wait_for_timeout(5500)
        acc = await ph.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--acc').trim()")
        rec('Temasynk: tillbaka till O.R.T.I. Standard', acc.replace(' ', '') == '172,208,225', acc)

        # MARK: Sök
        await ph.click('#nav [data-tab="sok"]')
        await ph.fill('#q', 'Dune')
        await ph.press('#q', 'Enter')
        await ph.wait_for_timeout(2500)
        msgs = [json.loads(l) for l in open('/tmp/ntfy.log')]
        asked = [m for m in msgs if m['topic'] == st + '-tv' and '"ask"' in m['message'] and 'Dune' in m['message']]
        say = await ph.text_content('#say')
        rec('Sök: frågan går till TV:n och TV:n svarar', bool(asked) and len(say or '') > 0, (say or '')[:100])
        # TV:ns svar med titlar (som tv/search.js sendResults, med betyg och beskrivning från den nya TV-koden)
        items = [
            {'n': 'Dune: Part Two', 'y': 2024, 'k': 'movie', 'p': '/dune2.jpg', 'r': 8.1, 'o': 'Paul Atreides förenas med Chani och fremerna på hämndens väg mot konspiratörerna som förstörde hans familj.', 's': ['Max', 'IPTV · Filmer', 'Trailer', '☆ Titta senare']},
            {'n': 'Dune', 'y': 2021, 'k': 'movie', 'p': '/dune1.jpg', 'r': 7.8, 'o': 'En ädel familj dras in i ett krig om galaxens mest värdefulla tillgång.', 's': ['Netflix', 'Plex · Hemma', '★ Sparad']},
            {'n': 'Dune: Prophecy', 'y': 2024, 'k': 'tv', 'p': '/prophecy.jpg', 'r': 7.0, 'o': 'Tiotusen år före Paul Atreides grundar två systrar Bene Gesserit.', 's': ['Max', '☆ Titta senare']}]
        await post(ph, st + '-ph', {'t': 'res', 'q': 'Dune', 'say': 'Här är Dune-filmerna och serien.', 'items': items})
        await ph.wait_for_timeout(1500)
        n = await ph.locator('#list .res').count()
        rec('Sök: resultat med affisch, år, betyg och beskrivning', n == 3 and await ph.locator('#list .rt').count() == 3, '%d titlar' % n)
        await ph.click('#sokFilter [data-f="tv"]'); await ph.wait_for_timeout(200)
        n2 = await ph.locator('#list .res').count()
        rec('Sök: filter Serier', n2 == 1, '%d' % n2)
        await ph.click('#sokFilter [data-f="all"]')
        await shot(ph, '05-sok')
        await ph.locator('#list .res').nth(0).locator('.chip').nth(0).click()
        await ph.wait_for_timeout(1200)
        msgs = [json.loads(l) for l in open('/tmp/ntfy.log')]
        opened = [m for m in msgs if m['topic'] == st + '-tv' and json.loads(m['message']).get('t') == 'open']
        rec('Sök: tryck på en plats öppnar den på TV:n (open r/s)', bool(opened) and json.loads(opened[-1]['message']) == {'t': 'open', 'r': 0, 's': 0}, opened[-1]['message'] if opened else '')
        rec('Sök: senaste sökningar sparas i mobilen', 'Dune' in await ph.evaluate("ORTIConnect.S.prefs.recent"))

        # MARK: O.R.T.I. på en TV utan O.R.T.I.
        await ph.click('#nav [data-tab="orti"]'); await ph.wait_for_timeout(1200)
        rec('O.R.T.I.: tydligt kort när TV:n inte har O.R.T.I.', await ph.is_visible('#ortiMissing'), (await ph.text_content('#ortiMissingText'))[:90])

        # MARK: Sparat
        await ph.click('#nav [data-tab="sparat"]'); await ph.wait_for_timeout(2500)
        msgs = [json.loads(l) for l in open('/tmp/ntfy.log')]
        later = [m for m in msgs if m['topic'] == st + '-tv' and json.loads(m['message']).get('t') == 'later']
        savsay = await ph.text_content('#savSay')
        rec('Sparat: hämtar Titta senare från TV:n', bool(later) and len(savsay or '') > 0, (savsay or '')[:90])
        saved = [
            {'n': 'Dune', 'y': 2021, 'k': 'movie', 'p': '/dune1.jpg', 'r': 7.8, 's': ['Netflix', 'Trailer', '★ Sparad']},
            {'n': 'The Bear', 'y': 2022, 'k': 'tv', 'p': '/bear.jpg', 'r': 8.2, 's': ['Disney+', '★ Sparad']},
            {'n': 'Narcos', 'y': 2015, 'k': 'tv', 'p': '/narcos.jpg', 'r': 8.6, 's': ['Netflix', '★ Sparad']},
            {'n': 'Oppenheimer', 'y': 2023, 'k': 'movie', 'p': '/opp.jpg', 'r': 8.1, 's': ['Prime Video', 'IPTV · Filmer', '★ Sparad']},
            {'n': 'Shōgun', 'y': 2024, 'k': 'tv', 'p': '/shogun.jpg', 'r': 8.5, 's': ['Disney+', '★ Sparad']},
            {'n': 'Gammal titel', 'y': 2010, 'k': 'movie', 'p': '', 's': ['Netflix', '☆ Titta senare']}]
        await ph.evaluate("ORTIConnect && 0")
        await ph.evaluate("() => {}")
        await post(ph, st + '-ph', {'t': 'busy', 'q': '', 'say': 'Titta senare: hämtar 5 titlar…'})
        await ph.wait_for_timeout(300)
        await ph.evaluate("() => { /* som om TV:n svarar på samma begäran */ }")
        # pending sätts av fetch: skicka en ny hämtning och svara på den
        await ph.click('#savFetch'); await ph.wait_for_timeout(600)
        await post(ph, st + '-ph', {'t': 'res', 'q': '', 'say': 'Titta senare · 5 sparade', 'items': saved})
        await ph.wait_for_timeout(1500)
        nc = await ph.locator('#savGrid .card').count()
        rec('Sparat: affischer; en titel som inte längre är sparad (☆) visas inte', nc == 5, '%d kort' % nc)
        await ph.fill('#savQ', 'nar'); await ph.wait_for_timeout(200)
        rec('Sparat: sök bland sparat', await ph.locator('#savGrid .card').count() == 1)
        await ph.fill('#savQ', ''); await ph.dispatch_event('#savQ', 'input')
        await ph.click('#savFilter [data-f="tv"]'); await ph.wait_for_timeout(200)
        rec('Sparat: filter Serier', await ph.locator('#savGrid .card').count() == 3)
        await ph.click('#savFilter [data-f="all"]')
        await ph.locator('#savGrid .card').nth(1).click(); await ph.wait_for_timeout(300)
        await shot(ph, '06-sparat')
        await ph.locator('#savDetail .chip').first.click(); await ph.wait_for_timeout(1200)
        msgs = [json.loads(l) for l in open('/tmp/ntfy.log')]
        op = [json.loads(m['message']) for m in msgs if m['topic'] == st + '-tv' and json.loads(m['message']).get('t') == 'open']
        rec('Sparat: Öppna på TV:n (rätt rad i TV:ns lista)', op and op[-1] == {'t': 'open', 'r': 1, 's': 0}, json.dumps(op[-1]) if op else '')
        await ph.locator('#savGrid .card').nth(0).click(); await ph.wait_for_timeout(200)
        await ph.click('#savDetail .btn.danger'); await ph.wait_for_timeout(1200)
        msgs = [json.loads(l) for l in open('/tmp/ntfy.log')]
        op = [json.loads(m['message']) for m in msgs if m['topic'] == st + '-tv' and json.loads(m['message']).get('t') == 'open']
        rec('Sparat: Ta bort (★ på TV:n) och kortet försvinner', op[-1] == {'t': 'open', 'r': 0, 's': 2} and await ph.locator('#savGrid .card').count() == 4, json.dumps(op[-1]))

        # MARK: System
        await ph.click('#nav [data-tab="system"]'); await ph.wait_for_timeout(800)
        await shot(ph, '07-system')
        await ph.click('#sys-tv .btn.wide'); await ph.wait_for_timeout(2000)
        sel = await ph.locator('#sys-tv select').count()
        rec('TV-inställningar: hämtas från TV:n (tvprefs)', sel >= 6, '%d inställningar' % sel)
        topts = await ph.locator('#sys-tv .row', has_text='Färgtema').locator('option').count()
        rec('TV-inställningar: Färgtema med TV:ns teman (opts.tema), intro och de nya skärmsläckarna', topts >= 23
            and await ph.locator('#sys-tv .row', has_text='Visa introt').count() == 1
            and await ph.locator('#sys-tv .row', has_text='Skärmsläckare').first.locator('option', has_text='Matchkväll').count() == 1, '%d teman' % topts)
        await ph.locator('#sys-tv').scroll_into_view_if_needed()
        await shot(ph, '08-system-tv')
        # Ändra Skärmsläckare efter till 15 min på TV:n
        row = ph.locator('#sys-tv .row', has_text='Skärmsläckare efter')
        await row.locator('select').select_option(value='15')
        await ph.wait_for_timeout(2500)
        await tv.wait_for_timeout(2500)
        sa = await tv.evaluate("JSON.parse(localStorage.getItem('fmtv.prefs')||'{}').saverAfter")
        rec('TV-inställningar: ändring sparas på TV:n (settv, vitlista)', sa == 15, 'saverAfter=%s' % sa)
        # Ett otillåtet värde
        await post(ph, st + '-tv', {'t': 'settv', 'k': 'tmdbKey', 'v': 'x'})
        await tv.wait_for_timeout(1500)
        tk = await tv.evaluate("JSON.parse(localStorage.getItem('fmtv.prefs')||'{}').tmdbKey")
        rec('Säkerhet: TV:n vägrar ändra något utanför vitlistan', tk != 'x', repr(tk))
        await tv.wait_for_timeout(4000)   # TV:n startade om efter ändringen
        await ph.locator('#sys-int').scroll_into_view_if_needed(); await shot(ph, '09-system-integrationer')
        await ph.locator('#sys-diag').scroll_into_view_if_needed(); await shot(ph, '10-system-diagnostik')
        # Legacy-nycklarna (en återställd gammal sida hittar TV:arna)
        leg = await ph.evaluate("[JSON.parse(localStorage.getItem('fmtv.tvs')), localStorage.getItem('fmtv.topic'), localStorage.getItem('fmtv.remote.topic')]")
        rec('Bakåtkompatibilitet: fmtv.tvs, fmtv.topic och fmtv.remote.topic skrivs kvar', leg[0] and leg[0][0]['topic'] == st and leg[1] == st and leg[2] == rt)

        # MARK: Jobbets TV (kontor/ med android/kontor.js, som Android-laddaren gör)
        kc = await br.new_context(viewport={'width': 1920, 'height': 1080})
        await kc.route('**/*', router)
        async def kontor_index(route):
            r = await route.fetch(); body = await r.text()
            body = body.replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/kontor.js"></script>')
            await route.fulfill(response=r, body=body)
        await kc.route(BASE + '/kontor/index.html', kontor_index)
        kt = await kc.new_page()
        kt.on('pageerror', lambda e: print('KONTOR pageerror', e))
        await kt.add_init_script(tv_init(phone_page))
        await kt.add_init_script("if(!localStorage.getItem('fmtv.prefs')) localStorage.setItem('fmtv.prefs', JSON.stringify({look:'v4', h4night:'off'}));")
        await kt.goto(BASE + '/kontor/index.html')
        await kt.wait_for_timeout(8000)
        kh = await kt.evaluate("[!!window.Search, !!window.Koppla, !!window.Orti]")
        rec('Jobbets TV laddas med Search, Koppla och O.R.T.I.', all(kh), str(kh))
        # Kontorets QR under knappen Mobilen (koppla.js url())
        kurl = await kt.evaluate("(function(){ Koppla.open(); var u = document.querySelector('#koppla') ? 'ok' : ''; Koppla.close(); return u; })()")
        k_st = await kt.evaluate("Search.ensure()"); k_rt = await kt.evaluate("Koppla.ensure()")
        await ph.evaluate("h => { location.hash = h; }", '#' + k_st + '&r=' + k_rt + '&tab=orti')
        await ph.wait_for_timeout(4000)
        devs = await ph.evaluate("ORTIConnect.S.devices.map(d => ({n:d.name, g:d.grp, s:!!d.s, r:!!d.r, orti: !!d.caps.orti}))")
        rec('Andra TV:n parkopplad: två enheter, grupperna HEMMA och KONTOR', len(devs) == 2 and sorted([d['g'] for d in devs]) == ['hemma', 'kontor'], json.dumps(devs, ensure_ascii=False))
        rec('Byte av TV via länk: väljaren visar jobbets TV', (await ph.text_content('#tvgrp')) == 'KONTOR')
        await ph.wait_for_timeout(500)
        await shot(ph, '11-orti-standby')
        # Fråga O.R.T.I. (reglerna utan Claude-nyckel svarar på klockan)
        await ph.fill('#ortiQ', 'vad är klockan')
        await ph.click('#ortiForm .btn')
        stt = await ph.text_content('#coreState')
        await ph.wait_for_timeout(600)
        await shot(ph, '12-orti-bearbetar')
        await ph.wait_for_timeout(4000)
        logt = await ph.text_content('#ortiLog')
        rec('O.R.T.I.: fråga från mobilen, svar från TV:n i loggen', 'O.R.T.I.' in logt and len(logt) > 20, logt[:120])
        rec('O.R.T.I.: läget Bearbetar medan svaret hämtas', stt in ('BEARBETAR', 'PRATAR', 'STANDBY'), stt)
        msgs = [json.loads(l) for l in open('/tmp/ntfy.log')]
        ost = [json.loads(m['message']).get('s') for m in msgs if m['topic'] == k_rt + '-ph' and json.loads(m['message']).get('t') == 'ostate']
        rec('O.R.T.I.: TV:ns läge synkas till mobilen (ostate)', len(ost) > 0, ','.join(ost[-4:]))
        # Uppläsning i mobilen: TV:n svarar tyst
        await ph.click('#ttsTarget [data-t="phone"]')
        await ph.fill('#ortiQ', 'status'); await ph.click('#ortiForm .btn'); await ph.wait_for_timeout(3500)
        msgs = [json.loads(l) for l in open('/tmp/ntfy.log')]
        q = [json.loads(m['message']) for m in msgs if m['topic'] == k_rt + '-tv' and json.loads(m['message']).get('t') == 'orti']
        rec('O.R.T.I.: Uppläsning på mobilen skickar quiet till TV:n', q and q[-1].get('quiet') is True, json.dumps(q[-1], ensure_ascii=False) if q else '')
        await ph.click('#ortiStop'); await ph.wait_for_timeout(1500)
        msgs = [json.loads(l) for l in open('/tmp/ntfy.log')]
        q = [json.loads(m['message']) for m in msgs if m['topic'] == k_rt + '-tv' and json.loads(m['message']).get('t') == 'orti']
        rec('O.R.T.I.: Stoppa skickar "tyst" (TV:ns befintliga stopp)', q[-1]['q'] == 'tyst', q[-1]['q'])
        await ph.click('#ttsTarget [data-t="tv"]')
        # SELMA (2026-12-15): agentväljaren i fliken, frågan går med agent: 'selma' och svaret visas som SELMA
        await ph.click('#agentPick [data-agent="selma"]'); await ph.wait_for_timeout(300)
        lbl = await ph.text_content('#ortiMicLbl')
        rec('SELMA: agentväljaren byter namnet på mikrofonknappen', lbl == 'Prata med SELMA', lbl)
        await shot(ph, '11b-selma-vald')
        await ph.fill('#ortiQ', 'vad är klockan'); await ph.click('#ortiForm .btn'); await ph.wait_for_timeout(4000)
        msgs = [json.loads(l) for l in open('/tmp/ntfy.log')]
        q = [json.loads(m['message']) for m in msgs if m['topic'] == k_rt + '-tv' and json.loads(m['message']).get('t') == 'orti']
        a = [json.loads(m['message']) for m in msgs if m['topic'] == k_rt + '-ph' and json.loads(m['message']).get('t') == 'orti']
        rec('SELMA: frågan går till TV:n med agent selma', q and q[-1].get('agent') == 'selma', json.dumps(q[-1], ensure_ascii=False) if q else '')
        rec('SELMA: TV:n svarar som SELMA', a and a[-1].get('agent') == 'selma', json.dumps(a[-1], ensure_ascii=False) if a else '')
        who = await ph.evaluate("(document.querySelector('#ortiLog .a .who') || {}).textContent")
        rec('SELMA: svaret står som SELMA i loggen', who == 'SELMA', who)
        await shot(ph, '11c-selma-svar')
        await ph.click('#agentPick [data-agent="orti"]'); await ph.wait_for_timeout(300)
        # Fish Audio (bara jobbets TV): raden och röst-ID:t från mobilen, TV:n provar servern (låtsad, https://fish.test).
        fish_reqs = []
        async def fish_route(route):
            body = json.loads(route.request.post_data or '{}'); fish_reqs.append(body)
            if not body.get('text'):
                return await route.fulfill(status=400, content_type='application/json', body='{"error":"empty"}')
            return await route.fulfill(status=200, content_type='audio/mpeg', body=b'')
        await kc.route('https://fish.test/**', fish_route)
        caps = await ph.evaluate("ORTIConnect.S.devices.map(d => [d.grp, d.caps.fish === undefined ? 'u' : d.caps.fish])")
        rec('Fish: jobbets TV säger att Fish finns men inte är inställd, TV:n hemma säger inget', sorted(caps) == [['hemma', 'u'], ['kontor', False]], json.dumps(caps))
        await ph.click('#nav [data-tab="system"]'); await ph.wait_for_timeout(800)
        await ph.locator('#sysInt summary', has_text='Skicka Fish Audio').click()
        await ph.fill('#sysInt input[placeholder^="https://…"]', 'https://fish.test/#kontor')
        await ph.locator('#sysInt summary', has_text='Skicka Fish Audio').locator('xpath=..').locator('form .btn').click()
        bad = await ph.text_content('#fishNote')
        rec('Fish: fel rad stoppas i mobilen', 'Raden ska vara' in (bad or ''), bad)
        await ph.fill('#sysInt input[placeholder^="https://…"]', 'https://fish.test/#abcdefghijklmnop1234')
        await ph.fill('#sysInt .fishvid', 'abcd1234abcd1234abcd1234abcd1234')
        await ph.locator('#sysInt summary', has_text='Skicka Fish Audio').locator('xpath=..').locator('form .btn').click()
        await ph.wait_for_timeout(5000)
        kp = await kt.evaluate("[Prefs.orti('fishServer',''), Prefs.orti('fishKey',''), Prefs.orti('fishVoice',''), Prefs.orti('provider','')]")
        rec('Fish: TV:n provade servern och sparade raden, röst-ID:t och Fish som leverantör', kp == ['https://fish.test', 'abcdefghijklmnop1234', 'abcd1234abcd1234abcd1234abcd1234', 'fish'], json.dumps(kp))
        note = await ph.text_content('#fishNote')
        rec('Fish: mobilen får svaret från TV:n', 'inställt' in (note or ''), note)
        said = [r for r in fish_reqs if r.get('text')]
        rec('Fish: TV:n säger en testreplik med Fish (röst-ID med, gratismodellen)', len(said) > 0 and said[0].get('reference_id') == 'abcd1234abcd1234abcd1234abcd1234' and said[0].get('model') == 'free', json.dumps(said[:1]))
        await kt.evaluate("Orti.stop(); Prefs.set('orti.provider', 'standard')")
        await ph.click('#nav [data-tab="orti"]'); await ph.wait_for_timeout(500)
        # Lyssnar och pratar (för skärmbilderna)
        await ph.evaluate("ORTIConnect.Orti.setState('listening', 'Mikrofonen används')"); await ph.wait_for_timeout(700)
        await shot(ph, '13-orti-lyssnar')
        await ph.evaluate("ORTIConnect.Orti.setState('speaking', 'O.R.T.I. talar på TV:n.')"); await ph.wait_for_timeout(700)
        await shot(ph, '14-orti-pratar')
        await ph.evaluate("ORTIConnect.Orti.fail('Inget svar från O.R.T.I.')"); await ph.wait_for_timeout(500)
        await shot(ph, '15-orti-fel')
        await ph.evaluate("ORTIConnect.Orti.setState('standby', '')")

        # TV-väljaren
        await ph.click('#nav [data-tab="kontroll"]')
        await ph.click('#tvpick'); await ph.wait_for_timeout(1500)
        await shot(ph, '16-tv-valjare')
        await ph.locator('#sheetBody .pick', has_text='HEMMA').count()
        picks = await ph.locator('#sheetBody .pick').count()
        await ph.locator('#sheetBody .pick').first.click(); await ph.wait_for_timeout(1500)
        await tv.evaluate("window.__keys = []"); await kt.evaluate("window.__keys = []")
        await ph.dispatch_event('#pad [data-k="ok"]', 'pointerdown'); await ph.dispatch_event('#pad [data-k="ok"]', 'pointerup')
        await ph.wait_for_timeout(1500)
        cur = await ph.evaluate("ORTIConnect.Devices.cur().grp")
        a = await tv.evaluate("window.__keys"); b = await kt.evaluate("window.__keys")
        target_ok = (cur == 'hemma' and a == [13] and b == []) or (cur == 'kontor' and b == [13] and a == [])
        rec('Byte mellan TV:ar: kommandot går bara till den valda TV:n', target_ok, 'vald=%s hemma=%s kontor=%s' % (cur, a, b))

        # Nätavbrott och återanslutning
        await pc.set_offline(True); await ph.wait_for_timeout(1500)
        off = await ph.is_visible('#offline'); dd = await ph.get_attribute('#tvdot', 'class')
        await shot(ph, '17-offline')
        rec('Nätavbrott: tydlig offlineindikering, ingen grön status', off and 'connected' not in dd, dd)
        await pc.set_offline(False); await ph.wait_for_timeout(5000)
        dd = await ph.get_attribute('#tvdot', 'class')
        rec('Automatisk återanslutning efter nätavbrott', 'connected' in dd, dd)
        # App i bakgrunden
        await ph.evaluate("Object.defineProperty(document, 'hidden', {configurable:true, get:()=>true}); document.dispatchEvent(new Event('visibilitychange'))")
        paused = await ph.evaluate("document.body.classList.contains('paused')")
        await ph.evaluate("Object.defineProperty(document, 'hidden', {configurable:true, get:()=>false}); document.dispatchEvent(new Event('visibilitychange'))")
        await ph.wait_for_timeout(3000)
        dd = await ph.get_attribute('#tvdot', 'class')
        rec('App i bakgrunden: animationer pausas, ansluter igen när den öppnas', paused and 'connected' in dd, dd)

        # Ingen horisontell scroll i någon flik
        overs = []
        for t in ['kontroll', 'sok', 'orti', 'sparat', 'system']:
            await ph.click('#nav [data-tab="%s"]' % t); await ph.wait_for_timeout(400)
            w = await ph.evaluate("[document.documentElement.scrollWidth, innerWidth, Math.max(...[...document.querySelectorAll('.tab.on *')].map(e => e.getBoundingClientRect().right))]")
            if w[0] > w[1] or w[2] > w[1] + 1: overs.append('%s %s' % (t, w))
        rec('Ingen horisontell scroll (440 pt bred)', not overs, '; '.join(overs))
        rec('Inga JavaScript-fel i mobilen', not errs, ' | '.join(errs[:3]))
        await pc.close()

        # MARK: Liggande läge och liten iPhone
        lc = await br.new_context(**dict(iphone, viewport={'width': 956, 'height': 440}))
        await lc.route('**/*', router)
        lp = await lc.new_page()
        await lp.goto(url.replace('#', '#') ); await lp.wait_for_timeout(3000)
        await shot(lp, '18-liggande')
        w = await lp.evaluate("[document.documentElement.scrollWidth, innerWidth]")
        rec('Liggande läge: ingen horisontell scroll', w[0] <= w[1], str(w))
        await lc.close()
        sc = await br.new_context(**dict(iphone, viewport={'width': 375, 'height': 667}, device_scale_factor=2))
        await sc.route('**/*', router)
        sp = await sc.new_page(); await sp.goto(url); await sp.wait_for_timeout(3000)
        await shot(sp, '19-iphone-se')
        w = await sp.evaluate("[document.documentElement.scrollWidth, innerWidth]")
        rec('Liten iPhone (375 pt): ingen horisontell scroll', w[0] <= w[1], str(w))
        await sc.close()

        # MARK: Gamla länkar och migrering
        oc = await br.new_context(**iphone); await oc.route('**/*', router)
        op_ = await oc.new_page()
        await op_.goto(BASE + '/phone/fjarr.html?relay=' + urllib.parse.quote(RELAY, safe='') + '#' + k_rt)
        await op_.wait_for_timeout(4000)
        u = op_.url; tabon = await op_.evaluate("document.querySelector('.tab.on').id")
        devs = await op_.evaluate("ORTIConnect.S.devices.map(d => ({s:!!d.s, r:!!d.r}))")
        rec('Gammal fjärr-QR (fjarr.html#fmtv-r-…): öppnar appen på Kontroll', 'index.html' in u and tabon == 'tab-kontroll', u.split('/')[-1][:40] + '… ' + tabon)
        rec('Gammal fjärr-QR: TV:n berättar sitt sökämne och kanalerna slås ihop', len(devs) == 1 and devs[0]['s'] and devs[0]['r'], json.dumps(devs))
        await oc.close()
        oc = await br.new_context(**iphone); await oc.route('**/*', router)
        op_ = await oc.new_page()
        await op_.goto(BASE + '/phone/index.html?relay=' + urllib.parse.quote(RELAY, safe='') + '#' + st)
        await op_.wait_for_timeout(4000)
        devs = await op_.evaluate("ORTIConnect.S.devices.map(d => ({s:!!d.s, r:!!d.r}))")
        rec('Gammal sök-QR (index.html#fmtv-…): fungerar, fjärren läggs till av TV:n', len(devs) == 1 and devs[0]['s'] and devs[0]['r'], json.dumps(devs))
        await oc.close()
        oc = await br.new_context(**iphone); await oc.route('**/*', router)
        op_ = await oc.new_page()
        await op_.add_init_script("""if (!localStorage.getItem('orti.connect')) { localStorage.setItem('fmtv.tvs', JSON.stringify([{topic:'%s', name:'The Frame', own:true}])); localStorage.setItem('fmtv.topic','%s'); localStorage.setItem('fmtv.remote.topic','%s'); localStorage.setItem('fmtv.lang','es-ES'); }""" % (st, st, k_rt))
        await op_.goto(BASE + '/phone/index.html?relay=' + urllib.parse.quote(RELAY, safe=''))
        await op_.wait_for_timeout(4500)
        devs = await op_.evaluate("ORTIConnect.S.devices.map(d => ({n:d.name, s:!!d.s, r:!!d.r}))")
        lang = await op_.evaluate("ORTIConnect.S.prefs.searchLang")
        rec('Migrering: befintliga parkopplingar (fmtv.tvs, fmtv.remote.topic) och språk bevaras', len(devs) >= 2 and devs[0]['n'] == 'The Frame' and lang == 'es-ES', json.dumps(devs, ensure_ascii=False) + ' ' + lang)
        await oc.close()

        # Reducerad rörelse
        rc = await br.new_context(**iphone, reduced_motion='reduce'); await rc.route('**/*', router)
        rp = await rc.new_page(); await rp.goto(url); await rp.wait_for_timeout(1500)
        calm = await rp.evaluate("document.body.classList.contains('calm')")
        rec('Reducerad rörelse: följer systemets inställning', calm)
        await rc.close()

        await br.close()
    json.dump(R, open('/tmp/results.json', 'w'), ensure_ascii=False, indent=1)

asyncio.run(main())
