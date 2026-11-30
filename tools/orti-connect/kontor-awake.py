import asyncio
from playwright.async_api import async_playwright
BASE='http://localhost:8800'
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader'])
        c = await br.new_context(viewport={'width':1920,'height':1080})
        await c.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE) else r.abort())
        async def kidx(rt):
            r = await rt.fetch(); body = (await r.text()).replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/kontor.js"></script>')
            await rt.fulfill(response=r, body=body)
        await c.route(BASE + '/kontor/index.html', kidx)
        pg = await c.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        # Låtsad brygga: bara keepScreenOn (de andra metoderna saknas, som en äldre brygga)
        await pg.add_init_script("window.__awake=[]; window.FMTVAndroid = {keepScreenOn: function(on){ window.__awake.push(on); }};")
        await pg.goto(BASE + '/kontor/index.html'); await pg.wait_for_timeout(7000)
        print('anrop vid start:', await pg.evaluate("window.__awake"))
        await pg.evaluate("Prefs.set('keepAwake','system')")
        print('keepAwake system →', await pg.evaluate("(function(){ return Prefs.keepAwake(); })()"))
        print('fel:', errs[:3])
        await br.close()
asyncio.run(main())
