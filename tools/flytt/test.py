"""Flytten från raw.githack.com till egen adress (webb/flytt.js), i Chrome mot låtsade servrar.

Kör: python3 tools/flytt/test.py   (från repots rot; pip playwright + /usr/bin/google-chrome)
Repots filer serveras som om de låg på raw.githack.com/MrOrtiiz/my-tv/webb/ och orti-hem.pages.dev/, valvet är
en låtsad server i minnet och allt annat nät stoppas.
"""
import json, mimetypes, os, re, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
NY = 'https://orti-hem.pages.dev'
OLD = 'https://raw.githack.com/MrOrtiiz/my-tv/webb/'
VALV = {}
ok = fail = 0


def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('OK  ', name)
    else: fail += 1; print('FEL ', name, extra)


def serve_file(route, rel):
    rel = rel.split('?')[0].split('#')[0]
    p = os.path.join(ROOT, rel)
    if not os.path.isfile(p):
        return route.fulfill(status=404, body='nope')
    ct = mimetypes.guess_type(p)[0] or 'application/octet-stream'
    if p.endswith('.js'): ct = 'application/javascript'
    route.fulfill(status=200, body=open(p, 'rb').read(), headers={'content-type': ct, 'access-control-allow-origin': '*'})


def handler(route):
    url = route.request.url
    if url.startswith('https://raw.githack.com/MrOrtiiz/my-tv/'):
        rel = re.sub(r'^https://raw\.githack\.com/MrOrtiiz/my-tv/[^/]+/', '', url)
        return serve_file(route, rel)
    if url.startswith(NY + '/'):
        return serve_file(route, url[len(NY) + 1:])
    m = re.match(r'https://orti-valv\.ynafcop90\.workers\.dev/v/([0-9a-f]+)', url)
    if m:
        vid, req = m.group(1), route.request
        h = {'access-control-allow-origin': '*', 'content-type': 'application/json'}
        if req.method == 'OPTIONS':
            return route.fulfill(status=204, headers={**h, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,PUT'})
        tok = req.headers.get('x-valv')
        cur = VALV.get(vid)
        if req.method == 'GET':
            if not cur: return route.fulfill(status=404, body='{}', headers=h)
            if cur['token'] != tok: return route.fulfill(status=403, body='{}', headers=h)
            return route.fulfill(status=200, body=json.dumps({**cur['body'], 'rev': cur['rev'], 'at': 1}), headers=h)
        if req.method == 'PUT':
            b = json.loads(req.post_data or '{}')
            if cur and cur['token'] != tok: return route.fulfill(status=403, body='{}', headers=h)
            if cur and b.get('rev') not in (None, cur['rev']):
                return route.fulfill(status=409, body=json.dumps({**cur['body'], 'rev': cur['rev']}), headers=h)
            rev = (cur['rev'] + 1) if cur else 1
            body = {k: v for k, v in b.items() if k != 'rev'}
            VALV[vid] = {'token': tok, 'body': body, 'rev': rev}
            return route.fulfill(status=200, body=json.dumps({'ok': True, 'rev': rev, 'at': 1}), headers=h)
    return route.abort()


FRAS = 'en lång testfras för valvet 123'
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    ctx.route('**/*', handler)
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))

    # 1. Gamla adressen: inloggad i valvet, med favoriter och nycklar.
    pg.goto(OLD + 'webb/valvet.html')
    pg.wait_for_function('window.Valv')
    r = pg.evaluate('''async (f) => {
        localStorage.setItem('webb.iptv:iptv.favs', JSON.stringify(['kanal-1','kanal-2']));
        localStorage.setItem('webb.delat', JSON.stringify({tmdb: 'tmdb-test-nyckel'}));
        localStorage.setItem('webb.iptv:iptv.cache.live', 'x'.repeat(1000));
        const st = await Valv.login(f, '', true); return {on: Valv.on(), st};
    }''', FRAS)
    check('inloggad i valvet på gamla adressen', r['on'], r)
    pg.goto(OLD + 'webb/valvet.html')
    sheet = pg.get_by_role('dialog')
    sheet.wait_for(timeout=8000)
    check('arket "ny adress" visas', 'ny adress' in sheet.inner_text())
    with pg.expect_navigation(url=re.compile(r'^https://orti-hem\.pages\.dev/'), timeout=15000):
        sheet.get_by_role('button', name='Flytta nu').click()
    check('gick till nya adressen', pg.url.startswith(NY + '/webb/valvet.html'), pg.url)

    # 2. Gamla adressens lagring är tömd, och den skickar vidare.
    old = ctx.new_page()
    old.on('pageerror', lambda e: errors.append(str(e)))
    with old.expect_navigation(url=re.compile(r'^https://orti-hem\.pages\.dev/'), timeout=15000):
        old.goto(OLD + 'webb/mobil.html#jobb')
    check('gamla länken skickar vidare till samma sida och flik', old.url == NY + '/webb/mobil.html#jobb', old.url)
    old.close()
    p3 = ctx.new_page(); p3.route('**/*', handler)
    # Läs gamla adressens lagring direkt (en tom sida på samma adress).
    p3.route(OLD + 'tom.html', lambda r: r.fulfill(status=200, body='<!doctype html><title>t</title>', headers={'content-type': 'text/html'}))
    p3.goto(OLD + 'tom.html')
    keys = p3.evaluate('Object.keys(localStorage)')
    check('inga nycklar kvar på raw.githack.com', keys == ['webb.flyttad'], keys)
    p3.close()

    # 3. Nya adressen: huvudfrasen → allt tillbaka.
    pg.goto(NY + '/webb/mobil.html')
    sheet = pg.get_by_role('dialog')
    sheet.wait_for(timeout=15000)
    check('nya adressen ber om huvudfrasen', 'huvudfras' in sheet.inner_text().lower())
    sheet.get_by_label('Huvudfras').fill(FRAS)
    with pg.expect_navigation(timeout=20000):
        sheet.get_by_role('button', name='Logga in').click()
    pg.wait_for_function('window.Valv && Valv.on()')
    got = pg.evaluate('''() => ({favs: localStorage.getItem('webb.iptv:iptv.favs'), delat: localStorage.getItem('webb.delat'),
        cache: localStorage.getItem('webb.iptv:iptv.cache.live'), klar: !!localStorage.getItem('webb.flytt.klar')})''')
    check('favoriterna följde med', json.loads(got['favs'] or 'null') == ['kanal-1', 'kanal-2'], got)
    check('nyckeln kom via valvet', 'tmdb-test-nyckel' in (got['delat'] or ''), got)
    check('cacher följde inte med', got['cache'] is None, got)
    check('flytten markerad klar', got['klar'])
    pg.goto(NY + '/webb/mobil.html'); pg.wait_for_timeout(2500)
    check('inget ark efter flytten', pg.get_by_role('dialog').count() == 0)
    blob = json.dumps(VALV)
    check('valvet ser bara chiffertext', 'kanal-1' not in blob and 'tmdb-test-nyckel' not in blob)
    check('inga JavaScript-fel', not [e for e in errors if 'flytt' in e or 'Valv' in e], errors[:5])
    b.close()

print(f'\n{ok} ok, {fail} fel')
sys.exit(1 if fail else 0)
