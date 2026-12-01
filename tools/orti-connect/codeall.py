import os
"""Kopplingskoden på alla TV:ar: fönstret Mobilen och Sök → Koppla mobilen i tv/, kontor/ och kompis/."""
import asyncio, json, urllib.parse
from playwright.async_api import async_playwright
BASE = 'http://localhost:8800'; RELAY = os.environ.get('RELAY') or BASE + '/ntfy/'
QRJS = open('/tmp/node_modules/qrcode-generator/qrcode.js').read()
R = []
def rec(n, ok, note=''):
    R.append({'test': n, 'result': 'Godkänt' if ok else 'Underkänt', 'note': note}); print(('✓ ' if ok else '✗ ') + n + ('  — ' + note if note else ''))
async def route(r):
    if 'qrcode-generator' in r.request.url: return await r.fulfill(status=200, content_type='application/javascript', body=QRJS)
    return await (r.continue_() if r.request.url.startswith(BASE) or r.request.url.startswith(RELAY) else r.abort())
import sys
GROUPS = [('tv', 'The Frame (hemma)', None), ('kontor', 'Jobbets TV', '../android/kontor.js'), ('kompis', 'Kompisens projektor', '../android/kompis.js')]
async def pair(br, code):
    pc = await br.new_context(viewport={'width': 440, 'height': 956}, is_mobile=True, has_touch=True); await pc.route('**/*', route)
    ph = await pc.new_page()
    await ph.goto(BASE + '/phone/index.html?relay=' + urllib.parse.quote(RELAY, safe='')); await ph.wait_for_timeout(1200)
    await ph.fill('#ctlPair input', code); await ph.click('#ctlPair form .btn'); await ph.wait_for_timeout(4500)
    devs = await ph.evaluate("ORTIConnect.S.devices.map(d => ({s: !!d.s, r: !!d.r, n: d.name}))")
    await pc.close()
    return devs
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'])
        for folder, name, extra in [g for g in GROUPS if len(sys.argv) < 2 or g[0] in sys.argv[1:]]:
            c = await br.new_context(viewport={'width': 1920, 'height': 1080}); await c.route('**/*', route)
            if extra:
                def make(extra):
                    async def idx(rt, req=None):
                        r = await rt.fetch(); body = (await r.text()).replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="%s"></script>' % extra)
                        await rt.fulfill(response=r, body=body)
                    return idx
                await c.route(BASE + '/%s/index.html' % folder, make(extra))
            tv = await c.new_page(); errs = []; tv.on('pageerror', lambda e: errs.append(str(e)))
            if os.environ.get('SKEW'):   # TV:ns klocka går fel (minuter)
                await tv.add_init_script("(function(){var k=%d*60000,D=Date,n=D.now;Date.now=function(){return n()+k;};})();" % int(os.environ['SKEW']))
            await tv.add_init_script("""(function(){ var c; Object.defineProperty(window,'CONFIG',{configurable:true,get:function(){return c;},
              set:function(v){ Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true}); v.phoneUrl='%s/phone/index.html'; c=v; }});
              localStorage.setItem('fmtv.search', JSON.stringify({topic:'fmtv-%sSearchTopic01'})); })();""" % (RELAY, BASE, folder.capitalize()))
            await tv.goto(BASE + '/%s/index.html' % folder)
            try:
                await tv.wait_for_function("window.Koppla && window.Search && Koppla.pairStart", timeout=30000)
            except Exception:
                print('DIAG', await tv.evaluate("[typeof window.Koppla, typeof window.Search, [...document.scripts].map(s=>s.src.split('/').pop()).join(',')]"), errs[:3]); raise
            await tv.wait_for_timeout(2000)
            # 1. Fönstret Mobilen
            await tv.evaluate("Koppla.open()"); await tv.wait_for_timeout(1500)
            code = (await tv.text_content('.kp-code') or '').strip()
            rec('%s: fönstret Mobilen visar kopplingskoden' % name, len(code) == 9, code)
            await tv.screenshot(path='/tmp/code-%s-mobilen.png' % folder)
            devs = await pair(br, code)
            rec('%s: koppling med koden ger sök och fjärr' % name, len(devs) == 1 and devs[0]['s'] and devs[0]['r'], json.dumps(devs, ensure_ascii=False))
            new = (await tv.text_content('.kp-code') or '').strip(); state = await tv.text_content('.kp-state')
            rec('%s: koden byts efter kopplingen' % name, new and new != code and 'kopplad' in state, new)
            await tv.evaluate("Koppla.close()"); await tv.wait_for_timeout(500)
            # 2. Sök → Koppla mobilen
            await tv.evaluate("Search.open()"); await tv.wait_for_timeout(800)
            await tv.evaluate("document.querySelectorAll('#search .tools > *')[1].click()"); await tv.wait_for_timeout(1500)
            scode = (await tv.text_content('#search .code.pair') or '').strip() if await tv.query_selector('#search .code.pair') else ''
            rec('%s: Sök → Koppla mobilen visar kopplingskoden' % name, len(scode) == 9, scode)
            await tv.screenshot(path='/tmp/code-%s-sok.png' % folder)
            devs = await pair(br, scode)
            rec('%s: koppling med koden från Sök' % name, len(devs) == 1 and devs[0]['r'], json.dumps(devs, ensure_ascii=False))
            await tv.evaluate("Search.close()"); await tv.wait_for_timeout(500)
            listening = await tv.evaluate("!!document.querySelector('.kp-code')")
            rec('%s: inga JavaScript-fel' % name, not errs, ' | '.join(errs[:2]))
            await c.close()
        await br.close()
    json.dump(R, open('/tmp/codeall.json', 'w'), ensure_ascii=False, indent=1)
if __name__ == "__main__": asyncio.run(main())
