"""Webbläsartest av rutan Fråga AI:n hemma (webb/fraga-ai.js), med en låtsad hjärna.

Kör från repots rot:  python3 -m http.server 8800 &  python3 tools/hjarnan/test_fraga_vy.py [mapp för skärmbilder]
"""
import json, sys, time
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8800/webb/'
OUT = sys.argv[1] if len(sys.argv) > 1 else None
HUB = 'https://hjarnan.exempel.ts.net'
PAKET = {'url': HUB, 'biljett': 'oc_' + 'b' * 43, 'nycklar': ['iptv']}
CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS'}
SVAR = 'Här är ett **enkelt** recept:\n\n* 6 dl mjöl\n* 12 dl mjölk\n\n<img src=x onerror="window.hackad=1">'
ok = fail = 0
def t(namn, v, info=''):
    global ok, fail
    if v: ok += 1
    else: fail += 1; print('FEL:', namn, info)

def sida(b, fil, mobil, kopplad=True):
    ctx = b.new_context(viewport={'width': 402, 'height': 874} if mobil else {'width': 1440, 'height': 900}, device_scale_factor=2, has_touch=mobil, is_mobile=mobil, service_workers='block')
    p = ctx.new_page(); fel = []; fragor = []; lage = {'status': 200, 'body': {'svar': SVAR, 'ai': 'hemma', 'avkortat': False}, 'tyst': False}
    p.on('pageerror', lambda e: fel.append(str(e)))
    def svara(r):
        u = r.request.url
        if r.request.method == 'OPTIONS': return r.fulfill(status=204, headers=CORS)
        if u == HUB + '/fraga':
            fragor.append(json.loads(r.request.post_data))
            if lage['tyst']: return
            if lage['status'] == 0: return r.abort()
            return r.fulfill(status=lage['status'], headers=CORS, content_type='application/json', body=json.dumps(lage['body']))
        return r.fulfill(status=200, headers=CORS, content_type='application/json', body='{}')
    p.route(lambda u: not u.startswith('http://localhost:8800'), svara)
    p.add_init_script('try{localStorage.setItem("webb.utseende",JSON.stringify({intro:{val:"original",nar:"aldrig"}}))}catch(e){}' + ('localStorage.setItem("webb.hjarnan",%s);' % json.dumps(json.dumps(PAKET)) if kopplad else ''))
    p.goto(BASE + fil); p.wait_for_function('window.OrtiFraga'); p.wait_for_timeout(2500)
    return ctx, p, fel, fragor, lage

def fraga(p, text):
    n = p.locator('.fa-svar').count()
    p.fill('.fa-form textarea', text); p.keyboard.press('Enter')
    p.wait_for_function('n => document.querySelectorAll(".fa-svar").length > n && document.querySelector(".fa-skicka").textContent === "Fråga"', arg=n)
    return p.locator('.fa-svar').last.inner_text()

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
    for fil, mobil in (('mobil.html', True), ('index.html', False)):
        ctx, p, fel, fragor, lage = sida(b, fil, mobil)
        if mobil: p.evaluate('document.querySelector("#tabbar [data-v=mer]").click()')
        else: p.evaluate('document.querySelector("#sheet").hidden = false')
        p.wait_for_timeout(500)
        rad = p.locator('button', has_text='Fråga AI:n hemma')
        t(fil + ': raden i Mer', rad.count() == 1, rad.count())
        rad.first.evaluate('e => e.click()'); p.wait_for_selector('.fa-ark')
        if OUT: p.screenshot(path=f'{OUT}/{fil}-tom.png')
        s = fraga(p, 'Ge mig ett recept på pannkakor')
        t(fil + ': svaret syns', 'enkelt' in s and '6 dl mjöl' in s and '**' not in s, s)
        t(fil + ': HTML blir text', '<img' in s and not p.evaluate('window.hackad'), s)
        t(fil + ': aldrig till molnet', fragor == [{'fraga': 'Ge mig ett recept på pannkakor', 'farLamnaHuset': False}], fragor)
        if OUT: p.screenshot(path=f'{OUT}/{fil}-svar.png')
        for kod, del_ in ((403, 'inte fått lov'), (404, 'inte uppdaterad'), (429, 'fullt upp'), (503, 'inte igång'), (504, 'hann inte'), (0, 'Tailscale')):
            lage['status'] = kod; lage['body'] = {'fel': 'x'}
            s = fraga(p, 'hej'); t(f'{fil}: {kod}', del_ in s, s)
        lage['tyst'] = True; p.fill('.fa-form textarea', 'lång fråga'); p.click('.fa-skicka'); p.wait_for_timeout(200)
        t(fil + ': går att stoppa', p.inner_text('.fa-skicka') == 'Stoppa'); p.click('.fa-skicka'); p.wait_for_timeout(200)
        t(fil + ': stoppad', p.locator('.fa-svar').last.inner_text() == 'Stoppad.')
        r = p.evaluate('() => { const b = document.querySelector(".fa-box").getBoundingClientRect(), f = document.querySelector(".fa-fot").getBoundingClientRect(); return b.top >= 0 && f.bottom <= innerHeight && document.querySelector(".fa-box").scrollWidth <= b.width + 1 }')
        t(fil + ': allt får plats', r)
        t(fil + ': inget sparat', 'pannkakor' not in p.evaluate('JSON.stringify(localStorage)'))
        p.keyboard.press('Escape'); t(fil + ': Esc stänger', p.locator('.fa-ark').count() == 0)
        t(fil + ': inga fel', not fel, fel); ctx.close()
    ctx, p, fel, fragor, lage = sida(b, 'mobil.html', True, kopplad=False)
    p.evaluate('OrtiFraga.open()')
    t('utan koppling: förklarar', 'inte kopplad' in p.inner_text('.fa-lista') and p.is_disabled('.fa-form textarea') and not fragor)
    b.close()
print(ok, 'ok,', fail, 'fel'); sys.exit(1 if fail else 0)
