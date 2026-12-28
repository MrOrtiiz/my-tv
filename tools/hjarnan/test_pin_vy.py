"""Webbläsartest av webb/pin.js: den vanliga adressen visar alltid senaste versionen och länkar aldrig till en fryst commit.

Kör från repots rot:  python3 tools/hjarnan/test_pin_vy.py   (raw.githack.com och GitHub svaras lokalt)
"""
import json, os, re, sys
from playwright.sync_api import sync_playwright
ROT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
NY, GAMMAL = 'a' * 40, 'b' * 40
HEM = 'https://raw.githack.com/MrOrtiiz/my-tv/webb/webb/'
TYP = {'html': 'text/html', 'js': 'text/javascript', 'json': 'application/json', 'css': 'text/css', 'svg': 'image/svg+xml', 'png': 'image/png'}
ok = fail = 0
def t(namn, v, info=''):
    global ok, fail
    if v: ok += 1
    else: fail += 1; print('FEL:', namn, info)

def sida(b, fil, github=True, sparad=None, gren=True):
    ctx = b.new_context(viewport={'width': 1280, 'height': 800}, service_workers='block'); p = ctx.new_page(); refs = []; fel = []
    p.on('pageerror', lambda e: fel.append(str(e)))
    def svara(r):
        u = r.request.url
        if u.startswith('https://api.github.com/repos/MrOrtiiz/my-tv/commits/'):
            return r.fulfill(status=200, headers={'access-control-allow-origin': '*'}, body=NY) if github else r.fulfill(status=403, body='rate limit')
        m = re.match(r'https://raw\.githack\.com/MrOrtiiz/my-tv/([^/]+)/([^?#]*)', u)
        if not m: return r.fulfill(status=200, headers={'access-control-allow-origin': '*'}, body='{}')
        refs.append((m[1], m[2])); f = os.path.join(ROT, m[2])
        if (m[1] == 'webb' and not gren and r.request.resource_type == 'fetch') or not os.path.isfile(f): return r.fulfill(status=404, body='')
        return r.fulfill(status=200, content_type=TYP.get(f.rsplit('.', 1)[-1], 'application/octet-stream'), body=open(f, 'rb').read())
    p.route('**/*', svara)
    if sparad: p.add_init_script('if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem("webb.pin.webb",JSON.stringify({sha:"%s",at:Date.now()-%d}))}' % (GAMMAL, sparad * 60000))
    p.goto(HEM + fil); p.wait_for_function('window.WEBB_PIN', timeout=15000)
    return ctx, p, refs, fel
def pin(p): return p.evaluate('WEBB_PIN.sha')

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    ctx, p, refs, fel = sida(b, 'neural-universe-test.html?niva=2')
    p.wait_for_function('window.__nu', timeout=15000); p.wait_for_timeout(800)
    t('3D-hjärnan: senaste commiten', pin(p) == NY); t('adressen ändras inte', p.url == HEM + 'neural-universe-test.html?niva=2', p.url)
    t('roadmapens källa från commiten', (NY, 'webb/orti3-status.json') in refs); t('hjärnan utan fel', not fel, fel)
    p.click('#b-roadmap'); p.wait_for_url('**/roadmap.html'); t('länk ur hjärnan stannar på grenen', p.url.startswith(HEM), p.url); ctx.close()
    ctx, p, refs, fel = sida(b, 'neural-universe-test.html?orti3=karta')
    p.wait_for_function('document.body.classList.contains("o3map-on")', timeout=15000); t('roadmapkartan öppnas', not fel, fel); ctx.close()
    ctx, p, refs, fel = sida(b, 'huset.html'); p.wait_for_timeout(800)
    p.click('#back'); p.wait_for_url('**/mobil.html*'); t('tillbaka från Huset stannar på grenen', p.url.startswith(HEM), p.url); ctx.close()
    ctx, p, refs, fel = sida(b, 'neural-universe-test.html', github=False, sparad=5); t('GitHub svarar inte, färsk commit: den används', pin(p) == GAMMAL); ctx.close()
    ctx, p, refs, fel = sida(b, 'neural-universe-test.html', github=False, sparad=7 * 1440); t('GitHub svarar inte, gammal commit: grenens kopia', pin(p) == ''); ctx.close()
    ctx, p, refs, fel = sida(b, 'neural-universe-test.html', github=False, sparad=7 * 1440, gren=False); t('inte grenen heller: den sparade commiten', pin(p) == GAMMAL); ctx.close()
    b.close()
print(f'{ok} ok, {fail} fel')
sys.exit(1 if fail else 0)
