"""Webbläsartest av driftstatusen i 3D-hjärnan, med en låtsad hjärna och låtsade servrar.

Kör från repots rot:  python3 -m http.server 8800 &  python3 tools/hjarnan/test_lage_vy.py [mapp för skärmbilder]
"""
import datetime, json, os, sys
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8800/webb/neural-universe-test.html?niva=2'
OUT = sys.argv[1] if len(sys.argv) > 1 else None
HUB = 'https://hjarnan.exempel.ts.net'
PAKET = {'url': HUB, 'biljett': 'oc_' + 'b' * 43, 'nycklar': ['iptv']}
CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}
ok = fail = 0
def t(namn, v, info=''):
    global ok, fail
    if v: ok += 1
    else: fail += 1; print('FEL:', namn, info)
def tid(minuter): return (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=minuter)).strftime('%Y-%m-%dT%H:%M:%S.000Z')
def brev(nr, vem, text, m, amne='status'): return {'nr': nr, 'avsandare': vem, 'amne': amne, 'text': text, 'tid': tid(m)}

def sida(b, status, kopplad=True, brevstatus=200, mobil=False, nere=(), pc_text=None):
    ctx = b.new_context(viewport={'width': 402, 'height': 874} if mobil else {'width': 1440, 'height': 900}, device_scale_factor=2 if mobil else 1, has_touch=mobil, is_mobile=mobil)
    p = ctx.new_page(); fel = []; fragor = []
    p.on('pageerror', lambda e: fel.append(str(e)))
    def svara(r):
        u = r.request.url
        if r.request.method == 'OPTIONS': return r.fulfill(status=204, headers=CORS)
        fragor.append(u)
        if any(n in u for n in nere): return r.abort()
        if u.startswith(HUB):
            if u.endswith('/halsa'): d, s = {'ok': True, 'hjarnan': True}, 200
            elif brevstatus != 200: d, s = {'fel': 'nej'}, brevstatus
            elif '/kopia' in u: d, s = {'brev': [brev(3, 'nattkopian', 'klar', 60, 'kopia')], 'nasta': 9, 'fler': False}, 200
            else:
                efter = int(u.split('efter=')[1]); d, s = {'brev': [x for x in status if x['nr'] > efter], 'nasta': 9, 'fler': False}, 200
            return r.fulfill(status=s, headers=CORS, content_type='application/json', body=json.dumps(d))
        if u.endswith('/_hem'): return r.fulfill(status=200, headers=CORS, body='{"hem":true,"alder":60}')
        return r.fulfill(status=200, headers=CORS, body='{"healthy":true}')
    p.route(lambda u: not u.startswith('http://localhost:8800'), svara)
    ls = {'webb.strom': {'url': 'https://strom.exempel.dev/', 'secret': 'hemlis'}}
    if kopplad: ls['webb.hjarnan'] = PAKET
    p.add_init_script('const L=' + json.dumps(ls) + ';for(const k in L)if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(L[k]))')
    p.goto(BASE); p.wait_for_function('window.__nu && NU.lage && NU.lage.kolladAt() > 0', timeout=20000); p.wait_for_timeout(1500)
    return ctx, p, fel, fragor
def lage(p, id): return p.evaluate('id => NU.live.get(id).state', id)
def bild(p, namn):
    if OUT: os.makedirs(OUT, exist_ok=True); p.screenshot(path=os.path.join(OUT, namn))

ALLT = [brev(1, 'hemmadorren', 'igang', 3), brev(2, 'tailscaledorren', 'igang', 3), brev(4, 'homeassistant', 'igang', 2)]
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    ctx, p, fel, fragor = sida(b, ALLT)
    for id in ['k:homeassistant', 'pc', 'k:server', 'k:relay', 'k:valvet', 'k:strom', 'k:hemrela', 'webb']: t('igång: ' + id, lage(p, id) == 'online', lage(p, id))
    t('alla övervakade delar finns i hjärnan', p.evaluate('Object.keys(NU.live.data).every(id => __nu.model.byId[id])'), p.evaluate('Object.keys(NU.live.data).filter(id => !__nu.model.byId[id])'))
    t('ej övervakad del är okänd', lage(p, 'k:spotify') == 'okand')
    txt = p.inner_text('#lagesec'); t('listan', 'Home Assistant' in txt and '0 avstängda' in txt, txt)
    bild(p, '1-oversikt-dator.png')
    p.click('#lagesec [data-id="k:server"]'); p.wait_for_timeout(2500)
    p.click('#tabs [data-t="status"]'); p.wait_for_timeout(300)
    r = p.inner_text('#right'); t('Mac minins delar', 'Nattkopian' in r and 'Klar' in r and 'Dörren hemma' in r, r)
    hela = p.inner_text('body'); t('inga adresser eller biljetter', 'ts.net' not in hela and 'oc_b' not in hela and 'hemlis' not in hela and 'workers.dev' not in hela)
    bild(p, '2-mac-mini-dator.png')
    p.evaluate('__nu.go(3, "hem")'); p.wait_for_timeout(2500); p.click('#tabs [data-t="status"]'); p.wait_for_timeout(300); bild(p, '3-hemma-dator.png')
    n = len(fragor); p.click('[data-kolla]'); p.wait_for_timeout(800); t('Kolla igen frågar igen', len(fragor) > n)
    t('inga fel', not fel, fel); ctx.close()

    ctx, p, fel, _ = sida(b, ALLT[:2] + [brev(4, 'homeassistant', 'igang', 8), brev(5, 'homeassistant', 'svarar-inte', 2), brev(6, 'pc', 'avstangd', 1)], nere=['orti-relay'])
    t('svarar-inte är okänd', lage(p, 'k:homeassistant') == 'okand'); t('avstängd', lage(p, 'pc') == 'offline'); t('relä utan svar är okänt', lage(p, 'k:relay') == 'okand')
    p.evaluate('__nu.go(3, "hem")'); p.wait_for_timeout(2500); p.click('#tabs [data-t="status"]'); p.wait_for_timeout(300); bild(p, '4-alla-tre-lagen-dator.png')
    t('inga fel (tre lägen)', not fel, fel); ctx.close()

    ctx, p, fel, fragor = sida(b, [], brevstatus=403)
    t('utan läsrätt: okänd med skäl', lage(p, 'k:homeassistant') == 'okand' and 'inte fått läsa' in p.evaluate('NU.live.get("k:homeassistant").text')); t('Mac minin ändå igång', lage(p, 'k:server') == 'online')
    n = sum('/brev' in u for u in fragor); p.evaluate('NU.lage.kolla()'); p.wait_for_timeout(500); t('ett nej upprepas inte', n == 1 and sum('/brev' in u for u in fragor) == 1, n); ctx.close()
    ctx, p, fel, fragor = sida(b, [], brevstatus=401)
    p.evaluate('NU.lage.kolla(true)'); p.wait_for_timeout(500); t('nekad biljett frågas bara en gång', sum('/brev' in u for u in fragor) == 1); ctx.close()
    ctx, p, fel, fragor = sida(b, [], kopplad=False)
    t('ej kopplad: ingen fråga, okänd', lage(p, 'k:server') == 'okand' and not any('ts.net' in u for u in fragor)); ctx.close()
    ctx, p, fel, _ = sida(b, ALLT, nere=['ts.net']); t('utan Tailscale: okänd', lage(p, 'k:server') == 'okand' and 'Tailscale' in p.evaluate('NU.live.get("k:server").text')); ctx.close()

    ctx, p, fel, _ = sida(b, ALLT[:2] + [brev(4, 'homeassistant', 'svarar-inte', 2)], mobil=True)
    p.tap('#b-left'); p.wait_for_timeout(900); bild(p, '5-oversikt-iphone.png')
    p.evaluate('document.querySelector("#left").scrollTop = document.querySelector("#lagesec").offsetTop - 12'); p.wait_for_timeout(300); bild(p, '6-lista-iphone.png')
    p.tap('#lagesec [data-id="k:homeassistant"]'); p.wait_for_timeout(2500); bild(p, '7-home-assistant-iphone.png')
    t('iPhone: delen öppnas', 'Okänd' in p.inner_text('#right')); t('iPhone: inga fel', not fel, fel); ctx.close()
    b.close()
print(f'{ok} ok, {fail} fel')
sys.exit(1 if fail else 0)
