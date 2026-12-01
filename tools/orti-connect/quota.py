"""Kopplingskoden när ntfy.sh:s gratiskvot är slut (HTTP 429): TV:n säger till och behåller koden, mobilen säger till."""
import asyncio, json, urllib.parse, sys
from playwright.async_api import async_playwright
import codeall as C
async def q429(r):
    if r.request.method == 'POST': return await r.fulfill(status=429, body='{"code":42901,"error":"limit reached: daily message quota reached"}')
    return await C.route(r)
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests'])
        for folder, name, extra in C.GROUPS:
            c = await br.new_context(viewport={'width': 1920, 'height': 1080}); await c.route('**/*', C.route)
            await c.route('**/ntfy/fmtv-p-*-ph*', q429)   # TV:ns svar stoppas
            if extra:
                def make(extra):
                    async def idx(rt, req=None):
                        r = await rt.fetch(); body = (await r.text()).replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="%s"></script>' % extra)
                        await rt.fulfill(response=r, body=body)
                    return idx
                await c.route(C.BASE + '/%s/index.html' % folder, make(extra))
            tv = await c.new_page(); errs = []; tv.on('pageerror', lambda e: errs.append(str(e)))
            await tv.add_init_script("""(function(){ var c; Object.defineProperty(window,'CONFIG',{configurable:true,get:function(){return c;},
              set:function(v){ Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true}); v.phoneUrl='%s/phone/index.html'; c=v; }});
              localStorage.setItem('fmtv.search', JSON.stringify({topic:'fmtv-%sSearchTopic01'})); })();""" % (C.RELAY, C.BASE, folder.capitalize()))
            await tv.goto(C.BASE + '/%s/index.html' % folder)
            await tv.wait_for_function("window.Koppla && window.Search && Koppla.pairStart && window.FreeMyTV", timeout=30000)
            await tv.wait_for_timeout(1500)
            await tv.evaluate("window.__t=[]; var o=FreeMyTV.toast; FreeMyTV.toast=function(s){__t.push(s); return o.apply(this, arguments);}")
            await tv.evaluate("Koppla.open()"); await tv.wait_for_timeout(1200)
            code = (await tv.text_content('.kp-code') or '').strip()
            devs = await C.pair(br, code)
            toasts = await tv.evaluate("__t"); now = (await tv.text_content('.kp-code') or '').strip(); state = await tv.text_content('.kp-state')
            C.rec('%s, kvoten slut: ingen falsk koppling' % name, not devs and 'kopplad' not in state, json.dumps(devs))
            C.rec('%s, kvoten slut: TV:n säger till' % name, any('gratiskvoten' in str(t) for t in toasts), str(toasts)[:90])
            C.rec('%s, kvoten slut: koden står kvar' % name, now == code, now)
            C.rec('%s: inga JavaScript-fel' % name, not errs, ' | '.join(errs[:2]))
            await c.close()
        # Mobilens eget nät har slut på kvoten
        pc = await br.new_context(viewport={'width': 440, 'height': 956}, is_mobile=True, has_touch=True); await pc.route('**/*', C.route)
        await pc.route('**/ntfy/fmtv-p-*-tv*', q429)
        ph = await pc.new_page()
        await ph.goto(C.BASE + '/phone/index.html?relay=' + urllib.parse.quote(C.RELAY, safe='')); await ph.wait_for_timeout(1200)
        await ph.fill('#ctlPair input', 'ABCD-EFGH'); await ph.click('#ctlPair form .btn'); await ph.wait_for_timeout(3000)
        t = await ph.inner_text('#ctlPair')
        C.rec('Mobilen, kvoten slut: säger till direkt', 'gratiskvoten' in t, t.split('\n')[-1][:90])
        await br.close()
asyncio.run(main())
