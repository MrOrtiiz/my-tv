"""Reserven: TV:n och mobilen lyssnar på både den egna servern och ntfy.sh. A) Den egna servern går inte att nå
(som The Frame 2026-12-01): koppling, fjärr och sök går via reserven. B) Båda fungerar: svaren går via den egna servern.
GROUP=kontor kör samma prov mot jobbets TV. Kräver två mockserver.py: 8800 (repot + reserven) och 8801 (den egna servern i fall B)."""
import asyncio, json, os, urllib.parse
GROUP = os.environ.get('GROUP', 'tv')   # tv (hemma) eller kontor (jobbet)
from playwright.async_api import async_playwright
BASE = 'http://localhost:8800'; BACKUP = BASE + '/ntfy/'; DEAD = 'http://127.0.0.1:9/'; OWN = 'http://localhost:8801/ntfy/'
R = []
def rec(n, ok, note=''):
    R.append({'test': n, 'result': 'Godkänt' if ok else 'Underkänt', 'note': note}); print(('✓ ' if ok else '✗ ') + n + ('  — ' + note if note else ''))
QRJS = open('/tmp/node_modules/qrcode-generator/qrcode.js').read()
async def route(r):
    u = r.request.url
    if 'qrcode-generator' in u: return await r.fulfill(status=200, content_type='application/javascript', body=QRJS)
    return await (r.continue_() if u.startswith(BASE) or u.startswith(DEAD) or u.startswith('http://localhost:8801') else r.abort())
def tv_init(primary):
    return """(function(){ var c; Object.defineProperty(window,'CONFIG',{configurable:true,get:function(){return c;},
      set:function(v){ Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true});
        v.relayBackup='%s'; v.phoneUrl='%s/phone/index.html'; v.phoneButton=true; c=v; }});
      window.__keys=[]; window.addEventListener('keydown',function(e){window.__keys.push(e.keyCode);},true);})();""" % (primary, BACKUP, BASE)
async def case(br, name, primary):
    tc = await br.new_context(viewport={'width': 1920, 'height': 1080}); await tc.route('**/*', route)
    if GROUP == 'kontor':   # som jobbappen: android/kontor.js efter config.js
        async def idx(rt, req=None):
            r = await rt.fetch(); body = (await r.text()).replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/kontor.js"></script>')
            await rt.fulfill(response=r, body=body)
        await tc.route(BASE + '/kontor/index.html', idx)
    tv = await tc.new_page(); tv.on('pageerror', lambda e: print('TV', e))
    await tv.add_init_script(tv_init(primary))
    await tv.add_init_script("localStorage.setItem('fmtv.prefs', JSON.stringify({look:'v4', h4night:'off', holidays:false}));")
    await tv.goto(BASE + '/' + GROUP + '/index.html')
    await tv.wait_for_function("window.Koppla && window.Search && Koppla.pairStart", timeout=30000); await tv.wait_for_timeout(3000)
    await tv.evaluate("Koppla.open()"); await tv.wait_for_timeout(1500)
    code = (await tv.text_content('.kp-code') or '').strip()
    pc = await br.new_context(viewport={'width': 440, 'height': 956}, is_mobile=True, has_touch=True); await pc.route('**/*', route)
    ph = await pc.new_page(); errs = []; ph.on('pageerror', lambda e: errs.append(str(e)))
    q = '?relay=' + urllib.parse.quote(primary, safe='') + '&backup=' + urllib.parse.quote(BACKUP, safe='')
    await ph.goto(BASE + '/phone/index.html' + q); await ph.wait_for_timeout(1500)
    await ph.fill('#ctlPair input', code); await ph.click('#ctlPair form .btn'); await ph.wait_for_timeout(6000)
    devs = await ph.evaluate("ORTIConnect.S.devices.map(d=>({n:d.name, s:!!d.s, r:!!d.r, rl:d.rl}))")
    dot = await ph.get_attribute('#tvdot', 'class') or ''
    want = BACKUP if primary == DEAD else primary
    rec(name + ': kopplingen med koden går fram', len(devs) == 1 and devs[0]['s'] and devs[0]['r'], json.dumps(devs))
    rec(name + ': mobilen använder ' + ('reserven' if want == BACKUP else 'den egna servern') + ' och är ansluten',
        len(devs) == 1 and devs[0]['rl'] == want and 'connected' in dot, (devs[0]['rl'] if devs else '') + ' ' + dot)
    await tv.evaluate("Koppla.close(); window.__keys=[]")
    for k in ['right', 'ok']:
        await ph.dispatch_event('#pad [data-k="%s"]' % k, 'pointerdown'); await ph.dispatch_event('#pad [data-k="%s"]' % k, 'pointerup'); await ph.wait_for_timeout(300)
    await ph.wait_for_timeout(1500)
    keys = await tv.evaluate("window.__keys")
    rec(name + ': fjärrkontrollen fungerar', keys[:2] == [39, 13], str(keys))
    # Mobilen öppnas igen (ny sida, samma sparade TV): hello på båda, svaret följer det som fungerar
    await ph.reload(); await ph.wait_for_timeout(5000)
    dot = await ph.get_attribute('#tvdot', 'class') or ''
    rl = await ph.evaluate("ORTIConnect.S.devices[0].rl")
    rec(name + ': efter omstart av appen ansluten igen via rätt relä', 'connected' in dot and rl == want, rl + ' ' + dot)
    diag = await ph.evaluate("(ORTIConnect.System && 1) || 0")
    rec(name + ': inga JS-fel i mobilen', not errs, '; '.join(errs)[:200])
    await tc.close(); await pc.close()
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'])
        await case(br, GROUP + ' A (egna servern nås inte)', DEAD)
        await case(br, GROUP + ' B (båda fungerar)', OWN)
        await br.close()
    json.dump(R, open('/tmp/fallback.json', 'w'), ensure_ascii=False, indent=1)
    print(sum(1 for r in R if r['result'] == 'Godkänt'), 'av', len(R))
asyncio.run(main())
