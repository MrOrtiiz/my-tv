"""Hemma i levande 3D i Chrome mot en låtsad Mac mini och ett låtsat Home Assistant.
   python3 tools/hemma3d/test_vy.py <packad mapp (packa.mjs)> [mapp för bilder]
   DEL=mac, telefon eller fel kör bara den delen (kör dem samtidigt, det går fortare).
   CHROME=<sökväg> om Playwrights egen Chrome saknas."""
import asyncio, functools, http.server, json, os, sys, threading, time
from playwright.async_api import async_playwright
FILER, UT = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else None)
ROT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
info = json.load(open(os.path.join(FILER, 'hem.json')))
class Tyst(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Tyst, directory=ROT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
BAS = f'http://127.0.0.1:{srv.server_port}/webb/hemma3d.html'
omr = [r['a'] for r in info['rum']]; A, B = omr[0], omr[1]; TOM = omr[-1]
def nytt():
    st, ent = {}, []
    def ny(i, a, state, plat='x', **at): st[i] = {'entity_id': i, 'state': state, 'attributes': at}; ent.append({'entity_id': i, 'area_id': a, 'platform': plat})
    for a in omr[:-1]: ny('light.' + a, a, 'on' if a in (A, B) else 'off', brightness=128 if a in (A, B) else None, supported_color_modes=['color_temp', 'xy'], color_mode='color_temp', rgb_color=[255, 209, 163])
    ny('light.golvlampa', A, 'off', supported_color_modes=['brightness']); ny('media_player.tv', A, 'off', 'samsungtv')
    ny('media_player.hogtalare', info['hogtalare']['rum'], 'playing', 'cast', volume_level=.2, media_title='<b>Låt</b>', media_artist='Artist')
    st['sun.sun'] = {'entity_id': 'sun.sun', 'state': 'below_horizon', 'attributes': {'elevation': -10}}
    return st, ent
LS = {'webb.hjarnan': {'url': 'https://hjarnan.test.ts.net', 'biljett': 'oc_' + 'a' * 24, 'nycklar': ['iptv']}, 'webb.valv.hass': {'hass.fjarr': 'https://ha.test', 'hass.token': 'hemlig'}}
fel, prov = [], 0
def ok(villkor, vad):
    global prov; prov += 1; print(('  ok  ' if villkor else '  FEL ') + vad)
    if not villkor: fel.append(vad)
async def sida(b, w, h, mini=200, **kw):
    st, ent = nytt(); anrop, sock = [], []; sf = []
    cx = await b.new_context(viewport={'width': w, 'height': h}, **kw); pg = await cx.new_page(); pg.on('pageerror', lambda e: sf.append(str(e)))
    await pg.add_init_script('if(!localStorage.test){localStorage.test=1;' + ''.join(f'localStorage.setItem({json.dumps(k)},{json.dumps(json.dumps(v))});' for k, v in LS.items()) + '}')
    await pg.route('**/webb/valv.js', lambda r: r.fulfill(body="window.Valv={on:()=>!window.LAST,sync:()=>Promise.resolve({ok:true}),login:async p=>p==='ratt'?(window.LAST=0,{ok:true}):{nytt:true}}", content_type='text/javascript'))
    async def mac(r):
        if r.request.method == 'OPTIONS' or mini == 200 and r.request.headers.get('authorization', '').startswith('Bearer oc_'):
            f = os.path.join(FILER, r.request.url.split('/hemma3d/')[1]); return await r.fulfill(path=f, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization'})
        if mini == 0: return await r.abort()
        await r.fulfill(status=mini, body='{}', headers={'access-control-allow-origin': '*'})
    await pg.route('https://hjarnan.test.ts.net/**', mac)
    def ws(s):
        sock.append(s); s.send(json.dumps({'type': 'auth_required'}))
        def ta(t):
            m = json.loads(t)
            if m['type'] == 'auth': return s.send(json.dumps({'type': 'auth_ok' if m['access_token'] == 'hemlig' else 'auth_invalid'}))
            if m['type'] == 'call_service': anrop.append((m['domain'], m['service'], m['service_data']))
            r = {'config/area_registry/list': [{'area_id': a, 'name': a} for a in omr], 'config/device_registry/list': [], 'config/entity_registry/list': ent, 'get_states': list(st.values())}.get(m['type'])
            s.send(json.dumps({'id': m['id'], 'type': 'result', 'success': True, 'result': r}))
        s.on_message(ta)
    await pg.route_web_socket('wss://ha.test/**', ws)
    def andra(i, **v): st[i] = {**st[i], **v}; sock[-1].send(json.dumps({'type': 'event', 'event': {'data': {'entity_id': i, 'new_state': st[i]}}}))
    return pg, st, anrop, andra, sock, sf
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        DEL = os.environ.get('DEL')
        for namn, w, h, kw in (('mac', 1280, 800, {}), ('telefon', 390, 844, {'has_touch': True, 'is_mobile': True})):
            if DEL and DEL != namn: continue
            print(namn); pg, st, anrop, andra, sock, sf = await sida(b, w, h, **kw); await pg.goto(BAS)
            await pg.wait_for_selector('#laddar.klar', state='attached', timeout=60000); await pg.wait_for_function("document.querySelector('#prov').textContent.startsWith('Kopplad')"); await pg.wait_for_timeout(600)
            T = lambda s: pg.inner_text(s); n = len(omr)
            ok((await T('#huvud p')) == f'2 av {n} tända', 'visar det riktiga läget'); ok('dag' != await pg.evaluate('document.body.className'), 'solen hemma styr Dag och Natt')
            if UT: await pg.wait_for_timeout(1500); await pg.screenshot(path=f'{UT}/{namn}.png')
            andra('light.' + A, state='off'); await pg.wait_for_timeout(1000); ok((await T('#huvud p')) == f'1 av {n} tända', 'en lampa släckt någon annanstans syns direkt')
            if namn == 'telefon': await pg.click('#grepp')
            await pg.click(f'[data-b="{A}"]'); await pg.wait_for_timeout(100); ok(anrop[-1] == ('light', 'turn_on', {'entity_id': ['light.' + A, 'light.golvlampa']}), 'rummets knapp tänder rummets lampor, inte tv:n')
            await pg.click(f'[data-rum="{A}"]'); await pg.wait_for_timeout(1400); await pg.click('[data-b=tv]'); await pg.wait_for_timeout(100); ok(anrop[-1] == ('media_player', 'turn_on', {'entity_id': ['media_player.tv']}), 'tv:n har en egen knapp')
            r = pg.locator(f'[data-r="{A}"]'); k = await r.bounding_box(); n0 = len(anrop); y = k['y'] + k['height'] / 2; await pg.mouse.move(k['x'] + 20, y); await pg.mouse.down(); t0 = time.time()
            for i in range(20): await pg.mouse.move(k['x'] + 20 + i * 10, y); await pg.wait_for_timeout(25)
            andra('light.' + A, state='on', attributes={**st['light.' + A]['attributes'], 'brightness': 10}); await pg.wait_for_timeout(150); mitt = await r.input_value(); await pg.mouse.up(); await pg.wait_for_timeout(500)
            d = anrop[n0:]; ok(2 <= len(d) <= (time.time() - t0) * 4 + 2 and abs(d[-1][2]['brightness_pct'] - int(mitt)) <= 1, f'reglaget skickar lugnt och sist rätt värde ({len(d)} anrop)'); ok(int(mitt) > 20, 'reglaget hoppar inte när lampan svarar mitt i draget')
            await pg.click(f'[data-f="{A}:#A366FF"]'); await pg.wait_for_timeout(300); ok(anrop[-1][2].get('rgb_color') == [163, 102, 255], 'färg'); await pg.click(f'[data-f="{A}:#DCEBFF"]'); await pg.wait_for_timeout(100); ok(anrop[-1][2].get('color_temp_kelvin') == 6000, 'vit ton')
            ok(await pg.locator('.farger').count() == 1, 'lampan utan färg har inga färgknappar')
            if UT: await pg.wait_for_timeout(1500); await pg.screenshot(path=f'{UT}/{namn}-rum.png')
            await pg.wait_for_timeout(3000); ok((await r.input_value()) == '4', 'efter en stund gäller lampans eget besked')
            await pg.click('#hela'); await pg.wait_for_timeout(1300)
            if namn == 'telefon': await pg.click('#grepp')
            await pg.click(f'[data-rum="{info["hogtalare"]["rum"]}"]'); ok('<b>Låt</b>, Artist' in await T('#lista'), 'högtalaren visar låten, som text'); await pg.click('[data-musik]'); await pg.wait_for_timeout(100); ok(anrop[-1][1] == 'media_pause', 'paus')
            await pg.click('#hela'); await pg.wait_for_timeout(1300); n0 = len(anrop); await pg.click('[data-lage=film]'); await pg.wait_for_timeout(200)
            ids = {i for a in anrop[n0:] for i in a[2]['entity_id']}; ok(ids and not any('light.' + o in ids for o in info['orort']) and all(a[0] == 'light' for a in anrop[n0:]), 'läget Film rör bara de gemensamma lamporna')
            if namn == 'telefon': await pg.click('#grepp')
            ok('Ingen lampa kopplad' in await pg.locator('.rad', has=pg.locator(f'[data-rum="{TOM}"]')).inner_text(), 'rum utan lampa säger det')
            await sock[-1].close(); await pg.wait_for_function("document.querySelector('#prov').textContent.startsWith('Når inte')", timeout=3000); await pg.wait_for_function("document.querySelector('#prov').textContent.startsWith('Kopplad')", timeout=6000); ok(len(sock) == 2, 'ansluter igen av sig själv')
            ok(await pg.evaluate("!Object.keys(localStorage).some(k=>/hemma3d/.test(k))"), 'inget om hemmet sparas i webbläsaren'); ok(not sf, 'inga fel på sidan ' + str(sf)); await pg.close()
        if DEL and DEL != 'fel': return await b.close()
        print('när något saknas')
        for mini, t in ((0, 'Tailscale'), (401, 'känner inte igen'), (404, 'inte på Mac minin än')):
            pg, *_ = await sida(b, 390, 844, mini); await pg.goto(BAS); await pg.wait_for_selector('#igen:not([hidden])'); ok(t in await pg.inner_text('#ladtext'), t); await pg.close()
        pg, *_ = await sida(b, 390, 844); await pg.add_init_script('window.LAST=1'); await pg.goto(BAS); await pg.fill('#lp', 'fel'); await pg.click('#lgo'); await pg.wait_for_timeout(200); ok('Inget valv' in await pg.inner_text('#lmsg'), 'fel huvudfras')
        if UT: await pg.screenshot(path=f'{UT}/las.png')
        await pg.fill('#lp', 'ratt'); await pg.click('#lgo'); await pg.wait_for_selector('#laddar.klar', state='attached', timeout=60000); ok(True, 'rätt huvudfras öppnar'); await b.close()
asyncio.run(main()); print(f'{prov - len(fel)}/{prov}'); sys.exit(1 if fel else 0)
