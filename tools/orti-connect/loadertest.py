"""Laddaren phone/index.html: hemskärmsappen hämtar appen från jsDelivr på senaste commit, kopplingarna ligger kvar,
adressens #… följer med, och reserverna (sparad commit, lokal app.html) fungerar. githack, GitHub-API:t och jsDelivr
låtsas här med filerna i repot. Kräver inget nät."""
import asyncio, json, os, re
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HOME = 'https://raw.githack.com/MrOrtiiz/my-tv/main/phone/'
R = []
def rec(n, ok, note=''):
    R.append({'test': n, 'result': 'Godkänt' if ok else 'Underkänt', 'note': note}); print(('✓ ' if ok else '✗ ') + n + ('  — ' + note if note else ''))
TYPES = {'html': 'text/html', 'js': 'application/javascript', 'css': 'text/css', 'json': 'application/json', 'png': 'image/png', 'svg': 'image/svg+xml'}
def file(path):
    p = os.path.join(ROOT, path)
    if not os.path.isfile(p): return None
    return open(p, 'rb').read()
STATE = {'api': 'ok', 'sha': 'a' * 40, 'cdn': 0, 'api_calls': 0}
async def route(r):
    u = r.request.url.split('#')[0]
    if u.startswith('https://api.github.com/repos/MrOrtiiz/my-tv/commits/main'):
        STATE['api_calls'] += 1
        if STATE['api'] != 'ok': return await r.abort()
        return await r.fulfill(status=200, content_type='text/plain', body=STATE['sha'])
    m = re.match(r'https://cdn\.jsdelivr\.net/gh/MrOrtiiz/my-tv@([0-9a-f]{40})/(.+?)(\?.*)?$', u)
    if m:
        STATE['cdn'] += 1
        b = file(m.group(2))
        # jsDelivr ger html som text/plain: laddaren hämtar den som text ändå
        ct = 'text/plain' if m.group(2).endswith('.html') else TYPES.get(m.group(2).rsplit('.', 1)[-1], 'application/octet-stream')
        return await r.fulfill(status=200 if b is not None else 404, content_type=ct, body=b or b'')
    if u.startswith(HOME):
        name = u[len(HOME):].split('?')[0] or 'index.html'
        b = file('phone/' + name)
        return await r.fulfill(status=200 if b is not None else 404, content_type=TYPES.get(name.rsplit('.', 1)[-1], 'text/plain'), body=b or b'')
    return await r.abort()
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        ctx = await br.new_context(viewport={'width': 440, 'height': 956}, is_mobile=True, has_touch=True); await ctx.route('**/*', route)
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        # 1. Första start, med en QR-länk från TV:n
        st, rt = 'fmtv-' + 'S' * 24, 'fmtv-r-' + 'R' * 24
        await pg.goto(HOME + 'index.html#' + st + '&r=' + rt + '&tab=system')
        await pg.wait_for_function('window.ORTIConnect', timeout=15000); await pg.wait_for_timeout(1200)
        v = await pg.evaluate('[ORTIConnect.version, window.ORTI_LOADER && ORTI_LOADER.commit, location.href, ORTIConnect.S.devices.length, document.baseURI]')
        rec('Laddaren hämtar appen från jsDelivr på senaste commit', v[1] == STATE['sha'][:7] and 'cdn.jsdelivr.net' in v[4] and STATE['cdn'] > 0, json.dumps(v[:2] + [v[4]]))
        rec('Adressen (QR-länkens #) följer med: TV:n läggs till', v[3] == 1 and v[2].startswith(HOME), v[2][:90])
        diag = await pg.evaluate("document.body.innerText")
        rec('Diagnostik visar vilken kod som laddades', ('Senaste från GitHub · ' + STATE['sha'][:7]) in diag, re.search(r'Koden.{0,60}', diag.replace('\n', ' ')).group(0) if 'Koden' in diag else 'saknas')
        man = await pg.evaluate("document.querySelector('link[rel=manifest]').href")
        rec('Manifestet pekar på hemskärmsadressen (inte jsDelivr)', man == HOME + 'manifest.json', man)
        css = await pg.evaluate("getComputedStyle(document.body).backgroundColor")
        rec('Stilen laddas (connect.css via jsDelivr)', css not in ('rgba(0, 0, 0, 0)', ''), css)
        # 2. Ny commit i main: nästa start får den, kopplingen ligger kvar
        STATE['sha'] = 'b' * 40
        await pg.goto(HOME + 'index.html'); await pg.wait_for_function('window.ORTIConnect', timeout=15000); await pg.wait_for_timeout(800)
        v = await pg.evaluate('[ORTI_LOADER.commit, ORTIConnect.S.devices.map(d => d.s + "|" + d.r)]')
        rec('Uppdatering: nästa start laddar den nya commiten, TV:n finns kvar', v[0] == 'bbbbbbb' and v[1] == [st + '|' + rt], json.dumps(v))
        # 3. GitHub går inte att nå: senast fungerande commit
        STATE['api'] = 'down'
        await pg.goto(HOME + 'index.html'); await pg.wait_for_function('window.ORTIConnect', timeout=15000)
        v = await pg.evaluate('[ORTI_LOADER.commit, ORTIConnect.S.devices.length]')
        rec('GitHub nere: appen startar med senast fungerande commit', v == ['bbbbbbb', 1], json.dumps(v))
        # 4. GitHub nere och ingen sparad commit: app.html bredvid laddaren
        await pg.evaluate("localStorage.removeItem('fmtv.phone.sha')")
        await pg.goto(HOME + 'index.html'); await pg.wait_for_function('window.ORTIConnect', timeout=15000)
        v = await pg.evaluate('[ORTI_LOADER.commit, ORTIConnect.version, ORTIConnect.S.devices.length]')
        rec('GitHub nere utan sparad commit: lokal app.html, kopplingen kvar', v[0] == 'lokal' and v[2] == 1, json.dumps(v))
        rec('Inga JavaScript-fel', not errs, '; '.join(errs)[:200])
        await br.close()
    json.dump(R, open('/tmp/loadertest.json', 'w'), ensure_ascii=False, indent=1)
    print(sum(1 for r in R if r['result'] == 'Godkänt'), 'av', len(R))
asyncio.run(main())
