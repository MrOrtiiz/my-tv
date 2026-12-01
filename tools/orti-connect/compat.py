"""Den nya mobilappen (8800) mot TV-koden som ligger i main i dag (8801): gamla QR-koder, inga TV-ändringar."""
import asyncio, json, urllib.parse
from playwright.async_api import async_playwright
OLD = 'http://localhost:8801'; NEW = 'http://localhost:8800'; RELAY = OLD + '/ntfy/'
R = []
def rec(n, ok, note=''):
    R.append({'test': n, 'result': 'Godkänt' if ok else 'Underkänt', 'note': note}); print(('✓ ' if ok else '✗ ') + n + ('  — ' + note if note else ''))
def init():
    return """(function(){ var c; Object.defineProperty(window,'CONFIG',{configurable:true,get:function(){return c;},set:function(v){Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true});c=v;}});
      window.__keys=[]; window.addEventListener('keydown',function(e){window.__keys.push(e.keyCode);},true);})();""" % RELAY
async def route(r):
    u = r.request.url
    return await (r.continue_() if u.startswith(OLD) or u.startswith(NEW) else r.abort())
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader'])
        kc = await br.new_context(viewport={'width':1920,'height':1080}); await kc.route('**/*', route)
        async def kidx(rt):
            r = await rt.fetch(); body = (await r.text()).replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/kontor.js"></script>')
            await rt.fulfill(response=r, body=body)
        await kc.route(OLD + '/kontor/index.html', kidx)
        kt = await kc.new_page(); await kt.add_init_script(init()); await kt.add_init_script("if(!localStorage.getItem('fmtv.search')) localStorage.setItem('fmtv.search', JSON.stringify({topic:'fmtv-OldSearchTopic0123456789ab'}));"); await kt.goto(OLD + '/kontor/index.html'); await kt.wait_for_timeout(8000)
        # Gamla QR-koderna: Sök → Koppla mobilen (search.js) och knappen Mobilen (koppla.js)
        await kt.evaluate("Search.open()"); await kt.wait_for_timeout(300)
        await kt.evaluate("Koppla.open(); Koppla.close();")
        st = await kt.evaluate("JSON.parse(localStorage.getItem('fmtv.search')||'{}').topic || ''")
        if not st:
            # öppna telefonpanelen så att ämnet skapas, som när man väljer Koppla mobilen
            st = await kt.evaluate("(function(){ var c=JSON.parse(localStorage.getItem('fmtv.search')||'{}'); return c.topic||''; })()")
        rt = await kt.evaluate("JSON.parse(localStorage.getItem('fmtv.remote')||'{}').topic || ''")
        print('topics', st[:10], rt[:12])
        iphone = dict(viewport={'width':440,'height':956}, device_scale_factor=3, is_mobile=True, has_touch=True)
        pc = await br.new_context(**iphone); await pc.route('**/*', route)
        ph = await pc.new_page(); errs = []; ph.on('pageerror', lambda e: errs.append(str(e)))
        q = '?relay=' + urllib.parse.quote(RELAY, safe='')
        # gamla fjärr-QR:n pekar på fjarr.html
        await ph.goto(NEW + '/phone/fjarr.html' + q + '#' + rt); await ph.wait_for_timeout(4000)
        dot = await ph.get_attribute('#tvdot', 'class')
        rec('Gammal TV-kod: fjärr-QR (fjarr.html) ansluter', 'connected' in dot, dot)
        await kt.evaluate("window.__keys=[]")
        for k in ['down', 'ok']:
            await ph.dispatch_event('#pad [data-k="%s"]' % k, 'pointerdown'); await ph.dispatch_event('#pad [data-k="%s"]' % k, 'pointerup'); await ph.wait_for_timeout(300)
        await ph.wait_for_timeout(1200)
        rec('Gammal TV-kod: fjärrkommandon fungerar', (await kt.evaluate("window.__keys"))[:2] == [40, 13], str(await kt.evaluate("window.__keys")))
        # O.R.T.I. via den gamla koppla.js
        await ph.click('#nav [data-tab="orti"]'); await ph.fill('#ortiQ', 'vad är klockan'); await ph.click('#ortiForm .btn'); await ph.wait_for_timeout(4000)
        log = await ph.text_content('#ortiLog')
        rec('Gammal TV-kod: O.R.T.I.-fråga och svar', 'Klockan' in log, log[:80])
        # Sök-QR:n läggs till: utan den nya TV-koden blir det två poster, som kan slås ihop för hand
        if st:
            await ph.evaluate("h => { location.hash = h; }", '#' + st); await ph.wait_for_timeout(4000)
            n = await ph.evaluate("ORTIConnect.S.devices.length")
            rec('Gammal TV-kod: sök-QR läggs till (två poster, TV:n kan inte säga att de hör ihop)', n == 2, str(n))
            await ph.evaluate("() => { const C=ORTIConnect, a=C.S.devices[0], b=C.S.devices[1]; C.Devices.merge(b, a); C.Conn.open(true); C.Conn.hello(C.Devices.cur()); }")
            await ph.wait_for_timeout(3500)
            devs = await ph.evaluate("ORTIConnect.S.devices.map(d=>({s:!!d.s,r:!!d.r}))")
            rec('Slå ihop för hand (System → Enheter): en TV med båda kanalerna', len(devs) == 1 and devs[0]['s'] and devs[0]['r'], json.dumps(devs))
            await ph.click('#nav [data-tab="sok"]'); await ph.fill('#q', 'Dune'); await ph.press('#q', 'Enter'); await ph.wait_for_timeout(3000)
            say = await ph.text_content('#say')
            rec('Gammal TV-kod: sök svarar', len(say) > 0, say[:80])
            await ph.click('#nav [data-tab="system"]'); await ph.click('#sys-tv .btn.wide'); await ph.wait_for_timeout(10000)
            note = await ph.text_content('#tvpNote')
            rec('Gammal TV-kod: TV-inställningar säger ärligt att TV-uppdateringen saknas', 'TV-uppdateringen' in note, note[:90])
        rec('Inga JavaScript-fel', not errs, ' | '.join(errs[:2]))
        await br.close()
    json.dump(R, open('/tmp/compat.json', 'w'), ensure_ascii=False, indent=1)
asyncio.run(main())
