"""Webbläsartest av ORTI 3.0 i Neural Universe.

Kör från repots rot:  python3 -m http.server 8800 &  python3 tools/orti3/test_vy.py [mapp för skärmbilder]
Kräver pip-paketet playwright och Chrome (/usr/bin/google-chrome).
"""
import re
import json, sys, os, datetime
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8800/webb/neural-universe-test.html'
OUT = sys.argv[1] if len(sys.argv) > 1 else None
ok = fail = 0
def t(name, cond, info=''):
    global ok, fail
    if cond: ok += 1
    else: fail += 1; print('FEL:', name, info)

def page(b, url, w=1440, h=900, mobile=False, route=None):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if mobile else 1, has_touch=mobile, is_mobile=mobile)
    p = ctx.new_page(); errs = []
    p.on('pageerror', lambda e: errs.append(str(e)))
    p.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and errs.append(m.text))
    # driftstatusen (neural/lage.js) frågar de egna servrarna: svara lokalt, så att testet inte hänger på nätet
    p.route(re.compile(r'^https://(orti-(valv|relay)\.|ntfy\.sh)'), lambda r: r.fulfill(status=200, headers={'access-control-allow-origin': '*'}, body='{}'))
    if route: p.route('**/orti3-status.json', route)
    p.goto(url); p.wait_for_function('window.__nu && window.__o3 && window.__o3.res().state !== "laddar"', timeout=20000)
    p.wait_for_timeout(1200)
    return ctx, p, errs
def shot(p, name):
    if OUT: os.makedirs(OUT, exist_ok=True); p.screenshot(path=os.path.join(OUT, name))
def is_open(p): return p.evaluate('!document.getElementById("o3").classList.contains("closed")')

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    # 1. Direktlänken
    ctx, p, errs = page(b, BASE + '?orti3')
    t('direktlänk öppnar panelen', is_open(p))
    t('ugglan hoppas över', p.evaluate('!document.getElementById("guardian")'))
    body = p.inner_text('#o3')
    t('Vi är här', 'Vi är här' in body, body[:300])
    t('aktuell data', 'Aktuell' in body)
    t('intervall, ingen exakt procent', bool(re.search(r'\d+–\d+ %', body)))
    t('senast verifierad', 'senast verifierad' in body)
    t('projekt- och driftstatus skils', 'inte driftstatus' in body)
    t('vänsterpanelen har ingången', 'ORTI 3.0' in p.inner_text('#o3sec') and 'Vi är här' in p.inner_text('#o3sec'))
    t('gamla roadmapen märkt historik', 'historik' in p.inner_text('#progsec').lower())
    t('inga konsolfel', not errs, errs)
    miss = p.evaluate('''(() => { const m = window.__nu.model, A = typeof ALIAS !== "undefined" ? ALIAS : {}; return window.__o3.res().data.uppgifter.flatMap(u => u.komponenter.filter(c => !m.byId[c] && !(A[c] && m.byId[A[c]])).map(c => u.id + ":" + c)).concat(window.__o3.res().data.uppgifter.filter(u => !m.areaById[u.omrade]).map(u => u.id + ":omrade")); })()''')
    t('alla komponenter och områden finns i hjärnan', not miss, miss)
    shot(p, '01-orti3-oversikt.png')
    # 2. Uppgift i fokus: res till solsystemet och lys upp delarna
    p.click('#o3 [data-t="uppgifter"]'); p.wait_for_timeout(300); shot(p, '02-orti3-uppgifter.png')
    p.click('#o3 [data-o3="O3-211"]'); p.wait_for_timeout(2500)
    nav = p.evaluate('window.__nu.nav()')
    t('uppgift visar solsystemet', nav['level'] == 3 and nav['area'] == 'framtid', nav)
    t('komponenter upplysta', p.evaluate('!!window.__nu.S.highlight && window.__nu.S.highlight.has("k:server")'))
    t('detaljpanelen stängd, statuspanelen kvar', is_open(p) and p.evaluate('document.getElementById("right").classList.contains("closed")'))
    t('uppgiftens detaljer', 'Core del 2: dörren' in p.inner_text('#o3'))
    shot(p, '03-orti3-uppgift-i-hjarnan.png')
    # 3. Från uppgift till komponentens egen panel och tillbaka
    p.click('#o3 [data-comp="k:server"]'); p.wait_for_timeout(1500)
    t('komponentpanelen öppnas', not is_open(p) and p.evaluate('!document.getElementById("right").classList.contains("closed")'))
    t('komponenten visar ORTI 3.0-uppgifter', 'ORTI 3.0: uppgifter' in p.inner_text('#right'))
    p.click('#right [data-o3="O3-201"]'); p.wait_for_timeout(800)
    t('tillbaka till statusen från komponenten', is_open(p) and 'Mac mini 32 GB/256 GB hämtad' in p.inner_text('#o3'))
    # 4. Hashändring utan omladdning (för framtida chatt-/röstkoppling)
    p.evaluate('location.hash = "#orti3=O3-109"'); p.wait_for_timeout(1200)
    t('#orti3=ID utan omladdning', 'Två AI i my-tv' in p.inner_text('#o3') and 'Verifierat klar' in p.inner_text('#o3'))
    # 5. postMessage från samma ursprung
    p.evaluate('window.postMessage({typ:"orti3", fraga:"Hur mycket är kvar?"}, location.origin)'); p.wait_for_timeout(800)
    t('postMessage med fråga', 'Du frågade' in p.inner_text('#o3'))
    # 6. Stäng med knappen
    p.click('#b-o3close'); p.wait_for_timeout(600)
    t('stäng', not is_open(p))
    ctx.close()

    # 7. Frågorna i sökfältet
    for q in ['Status på ORTI 3.0', 'Var är vi?', 'Hur mycket är kvar?', 'Vad återstår att göra?']:
        ctx, p, errs = page(b, BASE + '?niva=2')
        p.fill('#q', q); p.wait_for_timeout(200)
        first = p.inner_text('#qres button >> nth=0')
        t('sökträff först: ' + q, 'ORTI 3.0' in first, first)
        p.press('#q', 'Enter'); p.wait_for_timeout(900)
        txt = p.inner_text('#o3') if is_open(p) else ''
        t('fråga öppnar svar och vy: ' + q, 'Du frågade' in txt and re.search(r'etapp \d av 3', txt), txt[:200])
        if q == 'Var är vi?': shot(p, '04-orti3-fraga.png')
        t('inga konsolfel: ' + q, not errs, errs)
        ctx.close()

    # 8. Knappen i toppraden
    ctx, p, errs = page(b, BASE + '?niva=2')
    p.click('#b-o3'); p.wait_for_timeout(700)
    t('knappen ORTI 3.0', is_open(p))
    p.click('#b-status'); p.wait_for_timeout(300)
    t('demolägena fortfarande märkta', 'Demonstration' in p.inner_text('#statusmenu'))
    ctx.close()

    # 9. Saknad, trasig och gammal källa
    ctx, p, errs = page(b, BASE + '?orti3', route=lambda r: r.fulfill(status=404, body='nej'))
    t('saknas visas', 'finns inte' in p.inner_text('#o3') and 'Data saknas' in p.inner_text('#o3'))
    shot(p, '05-orti3-saknas.png'); ctx.close()
    ctx, p, errs = page(b, BASE + '?orti3', route=lambda r: r.abort())
    t('kunde inte hämtas visas', 'Kunde inte hämta' in p.inner_text('#o3'))
    ctx.close()
    ctx, p, errs = page(b, BASE + '?orti3', route=lambda r: r.fulfill(status=200, content_type='application/json', body='{"schema":"fel"}'))
    t('ogiltig källa visas som fel', 'har fel' in p.inner_text('#o3'))
    ctx.close()
    src = json.load(open(os.path.join(os.path.dirname(__file__), '../../webb/orti3-status.json')))
    src['verifierad']['tid'] = (datetime.datetime.utcnow() - datetime.timedelta(days=10)).strftime('%Y-%m-%dT%H:%M:%SZ')
    ctx, p, errs = page(b, BASE + '?orti3', route=lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(src)))
    t('för gammal visas', 'För gammal' in p.inner_text('#o3') and 'för gammal' in p.inner_text('#o3'))
    shot(p, '06-orti3-for-gammal.png'); ctx.close()

    # 10. Mobil (iPhone) och vanlig start med ugglan
    ctx, p, errs = page(b, BASE + '?orti3', 402, 874, mobile=True)
    box = p.evaluate('(() => { const r = document.getElementById("o3").getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight]; })()')
    t('mobil: panelen inom skärmen', box[0] >= 0 and box[2] <= box[4] and box[3] <= box[5] and box[1] > 0, box)
    t('mobil: inga konsolfel', not errs, errs)
    shot(p, '07-orti3-mobil.png'); ctx.close()
    ctx, p, errs = page(b, BASE)
    t('vanlig start visar fortfarande ugglan', p.evaluate('!!document.getElementById("guardian")') and not is_open(p))
    ctx.close()
    # 11. Kartan: visuell roadmap och processkarta
    ctx, p, errs = page(b, BASE + '?orti3=karta')
    t('karta: öppnas från adressen', p.evaluate('NU.o3karta.isOpen()'))
    n = p.evaluate('document.querySelectorAll("#o3map .mcard").length')
    t('karta: alla uppgifter i källan visas', n == p.evaluate('window.__o3.res().data.uppgifter.length'), n)
    t('karta: vi är här', 'Vi är här' in p.inner_text('#o3map'))
    p.hover('#o3map .mcard[data-id="O3-211"]'); p.wait_for_timeout(200)
    t('karta: beroenden markeras', p.evaluate('document.querySelectorAll("#o3map .mcard.dep").length') == 1)
    shot(p, '08-orti3-karta.png')
    p.click('#o3map .mcard[data-id="O3-211"]'); p.wait_for_timeout(2500)
    t('karta: steg öppnas i hjärnan', not p.evaluate('NU.o3karta.isOpen()') and is_open(p) and 'Core del 2' in p.inner_text('#o3'))
    p.click('#o3tabs [data-map]'); p.wait_for_timeout(300)
    p.click('#o3map .seg [data-v="process"]'); p.wait_for_timeout(300)
    t('process: processkartan ritas', p.evaluate('!!document.querySelector("#o3map svg.mproc")') and 'Godkänn och för in' in p.inner_text('#o3map'))
    shot(p, '09-orti3-process.png')
    t('karta: inga konsolfel', not errs, errs); ctx.close()
    ctx, p, errs = page(b, BASE + '?orti3=process', 402, 874, mobile=True)
    t('mobil process: lista i stället för diagram', p.evaluate('document.querySelectorAll("#o3map .mvlist li").length') == 8)
    shot(p, '10-orti3-process-mobil.png'); t('mobil process: inga konsolfel', not errs, errs); ctx.close()
    b.close()
print(f'{ok} ok, {fail} fel')
sys.exit(1 if fail else 0)
