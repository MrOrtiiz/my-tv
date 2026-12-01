"""Datorläget: O.R.T.I. Connect i ett Mac-fönster (1440 x 900) mot TV-sidan hemma; tangentbordet styr TV:n."""
import asyncio, json, urllib.parse
from playwright.async_api import async_playwright
BASE = 'http://localhost:8800'; RELAY = BASE + '/ntfy/'
ST = 'fmtv-DeskTestSearch0123456'; RT = 'fmtv-r-DeskTestRemote0123456789'
R = []
def rec(n, ok, note=''):
    R.append({'test': n, 'result': 'Godkänt' if ok else 'Underkänt', 'note': note}); print(('✓ ' if ok else '✗ ') + n + ('  — ' + note if note else ''))
async def route(r):
    return await (r.continue_() if r.request.url.startswith(BASE) else r.abort())
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader'])
        tc = await br.new_context(viewport={'width': 1920, 'height': 1080}); await tc.route('**/*', route)
        tv = await tc.new_page()
        await tv.add_init_script("""(function(){ var c; Object.defineProperty(window,'CONFIG',{configurable:true,get:function(){return c;},
          set:function(v){ Object.defineProperty(v,'relay',{get:function(){return '%s';},set:function(){},enumerable:true,configurable:true}); c=v; }}); localStorage.setItem('fmtv.search', JSON.stringify({topic:'%s'}));
          localStorage.setItem('fmtv.remote', JSON.stringify({topic:'%s'}));
          window.__keys=[]; window.addEventListener('keydown',function(e){window.__keys.push(e.keyCode);},true); })();""" % (RELAY, ST, RT))
        await tv.goto(BASE + '/tv/index.html'); await tv.wait_for_timeout(6000)
        mc = await br.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=2); await mc.route('**/*', route)
        mac = await mc.new_page(); errs = []; mac.on('pageerror', lambda e: errs.append(str(e)))
        url = BASE + '/phone/index.html?relay=' + urllib.parse.quote(RELAY, safe='') + '#' + ST + '&r=' + RT
        await mac.goto(url); await mac.wait_for_timeout(3500)
        lay = await mac.evaluate("""(() => { const n = document.getElementById('nav').getBoundingClientRect(), m = document.querySelector('main').getBoundingClientRect();
          return {desk: document.body.classList.contains('desk'), navW: Math.round(n.width), navLeft: n.left, mainLeft: Math.round(m.left), mainTop: Math.round(m.top)}; })()""")
        rec('Mac-fönster: datorläget med menyn till vänster', lay['desk'] and lay['navW'] < 320 and lay['mainLeft'] >= 280 and lay['mainTop'] == 0, json.dumps(lay))
        dot = await mac.get_attribute('#tvdot', 'class')
        rec('Ansluten till TV:n', 'connected' in dot, dot)
        await mac.screenshot(path='/tmp/desk-kontroll.png')
        await tv.evaluate("window.__keys=[]")
        for k in ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'Enter', 'Backspace']:
            await mac.keyboard.press(k); await mac.wait_for_timeout(250)
        await mac.wait_for_timeout(1500)
        keys = await tv.evaluate("window.__keys"); back = await tv.evaluate("TV.keys.back")
        rec('Macens piltangenter, Enter och ⌫ styr TV:n', keys[:6] == [38, 39, 40, 37, 13, back], str(keys[:8]))
        # Enter på en knapp med fokus går till TV:n, inte till knappen
        await mac.click('#nav [data-tab="kontroll"]'); await tv.evaluate("window.__keys=[]")
        await mac.keyboard.press('Enter'); await mac.wait_for_timeout(1200)
        rec('Enter med fokus på en menyknapp: OK till TV:n, fliken byts inte', await tv.evaluate("window.__keys") == [13] and await mac.evaluate("document.querySelector('.tab.on').id") == 'tab-kontroll')
        # Skriver man i ett fält går tangenterna inte till TV:n
        await mac.keyboard.press('Meta+2'); await mac.wait_for_timeout(300)
        rec('⌘2 byter till Sök', await mac.evaluate("document.querySelector('.tab.on').id") == 'tab-sok')
        await mac.click('#q'); await tv.evaluate("window.__keys=[]")
        await mac.keyboard.type('Dune'); await mac.keyboard.press('ArrowLeft'); await mac.wait_for_timeout(1000)
        rec('Skriva i sökfältet skickar inga tangenter till TV:n', await tv.evaluate("window.__keys") == [])
        await mac.keyboard.press('Escape')
        items = [{'n': 'Dune: Part Two', 'y': 2024, 'k': 'movie', 'p': '', 'r': 8.1, 'o': 'Paul Atreides förenas med Chani och fremerna.', 's': ['Max', 'Trailer', '☆ Titta senare']},
                 {'n': 'Dune', 'y': 2021, 'k': 'movie', 'p': '', 'r': 7.8, 'o': 'En ädel familj dras in i ett krig om galaxens mest värdefulla tillgång.', 's': ['Netflix', '★ Sparad']},
                 {'n': 'Dune: Prophecy', 'y': 2024, 'k': 'tv', 'p': '', 'r': 7.0, 'o': 'Tiotusen år före Paul Atreides.', 's': ['Max', '☆ Titta senare']},
                 {'n': 'Dune (1984)', 'y': 1984, 'k': 'movie', 'p': '', 'r': 6.3, 'o': 'David Lynchs version.', 's': ['Prime Video', '☆ Titta senare']}]
        await mac.evaluate("([u,b]) => fetch(u,{method:'POST',body:b})", [RELAY + ST + '-ph', json.dumps({'t': 'res', 'q': 'Dune', 'say': 'Här är Dune.', 'items': items}, ensure_ascii=False)])
        await mac.wait_for_timeout(1500)
        cols = await mac.evaluate("getComputedStyle(document.getElementById('list')).gridTemplateColumns.split(' ').length")
        rec('Sökresultaten i två spalter', cols == 2, str(cols))
        await mac.screenshot(path='/tmp/desk-sok.png')
        await mac.keyboard.press('Meta+3'); await mac.wait_for_timeout(900); await mac.screenshot(path='/tmp/desk-orti.png')
        await mac.keyboard.press('Meta+5'); await mac.wait_for_timeout(900); await mac.screenshot(path='/tmp/desk-system.png')
        await mac.click('#tvpick'); await mac.wait_for_timeout(800); await mac.screenshot(path='/tmp/desk-valjare.png')
        await mac.keyboard.press('Escape'); await mac.wait_for_timeout(400)
        rec('Esc stänger TV-väljaren', not await mac.evaluate("document.getElementById('sheet').classList.contains('on')"))
        w = await mac.evaluate("[document.documentElement.scrollWidth, innerWidth]")
        rec('Ingen horisontell scroll i Mac-fönstret', w[0] <= w[1], str(w))
        # Mobilen oförändrad
        pc = await br.new_context(viewport={'width': 440, 'height': 956}, device_scale_factor=3, is_mobile=True, has_touch=True); await pc.route('**/*', route)
        ph = await pc.new_page(); await ph.goto(url); await ph.wait_for_timeout(2500)
        m = await ph.evaluate("""(() => { const n = document.getElementById('nav').getBoundingClientRect(); return {desk: document.body.classList.contains('desk'), navBottom: Math.round(innerHeight - n.bottom), navW: Math.round(n.width), help: getComputedStyle(document.querySelector('.keyhelp')).display}; })()""")
        rec('Mobilen: som förut (menyn längst ner, ingen tangentbordshjälp)', not m['desk'] and m['navBottom'] == 0 and m['navW'] == 440 and m['help'] == 'none', json.dumps(m))
        await ph.screenshot(path='/tmp/desk-mobil.png')
        rec('Inga JavaScript-fel', not errs, ' | '.join(errs[:2]))
        await br.close()
    json.dump(R, open('/tmp/desktest.json', 'w'), ensure_ascii=False, indent=1)
asyncio.run(main())
