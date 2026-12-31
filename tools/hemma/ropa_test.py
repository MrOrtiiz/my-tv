"""Ropa från Paddan till TV:arna (tv/ropa.js och tv/hem3d-mer.js): Paddan och två TV-sidor mot samma låtsade Home Assistant.
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &   python3 tools/hemma/mockhass.py 8127 &
    HASS=8127 python3 tools/hemma/ropa_test.py          (Paddans sida kräver lägenhetens filer, tools/hem3d/LAGENHETEN.md)
Skärmbilder i /tmp/ropa-shots/."""
import asyncio, json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'office')); sys.argv = sys.argv[:1]
import test as T
from playwright.async_api import async_playwright
R, ERR, SHOTS = [], [], '/tmp/ropa-shots/'; os.makedirs(SHOTS, exist_ok=True)
def rec(n, ok, note=''): R.append(bool(ok)); print(('✓ ' if ok else '✗ ') + n + ('  — ' + str(note)[:300] if note != '' else ''))
LJUD = "window.Audio=function(u){window._ljud=(window._ljud||[]).concat(u);this.play=function(){return Promise.resolve()};this.pause=function(){}};"

async def sida(br, padda, namn=None, webb=False, token='test'):
    ctx = await br.new_context(viewport={'width': 1920, 'height': 1200 if padda else 1080}, has_touch=padda, timezone_id='Europe/Stockholm')
    await ctx.route('**/*', T.router)
    till = '<script src="config.js"></script>' + ('<script src="../android/padda.js"></script>' if padda else '<script>CONFIG.tvName=%s;%s</script>' % (json.dumps(namn), 'window.WEBB={flik:"hemma"};' if webb else ''))
    async def idx(route):
        r = await route.fetch(); await route.fulfill(response=r, body=(await r.text()).replace('<script src="config.js"></script>', till))
    await ctx.route('**/tv/index.html', idx)
    pg = await ctx.new_page(); pg.on('pageerror', lambda e: ERR.append(str(e)))
    prefs = {'hass.url': 'http://localhost:' + os.environ.get('HASS', '8127'), 'hass.token': token, 'holoQuality': 'lite'}
    if padda: prefs['hemstyr.stil'] = 'hus3d'
    await pg.add_init_script("localStorage.setItem('fmtv.prefs', JSON.stringify(%s));%s" % (json.dumps(prefs), LJUD))
    await pg.goto(T.BASE + '/tv/index.html', wait_until='domcontentloaded'); return pg

async def main():
  async with async_playwright() as p:
    br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessRespectPreflightResults'])
    pad = await sida(br, True); tv = await sida(br, False, 'The Frame'); lg = await sida(br, False, 'LG 43UQ'); web = await sida(br, False, 'Webben', webb=True); fel = await sida(br, False, 'Fel', token='annan')
    await asyncio.sleep(9)
    rec('TV:n lyssnar', await tv.evaluate("Ropa.klar()")); rec('Paddan, webben och fel nyckel lyssnar inte', not await pad.evaluate("Ropa.klar()") and not await web.evaluate("Ropa.klar()") and not await fel.evaluate("Ropa.klar()"))
    rop = lambda t: pad.evaluate("t=>new Promise(function(r){if(!Hem3D.tal(t,r))r(null)})", t)
    logg = lambda: pad.evaluate("new Promise(function(r){Hass.request({type:'mock/logg'},function(e,x){r(x)})})")
    await pad.evaluate("new Promise(function(r){Hass.request({type:'mock/rum'},r)})"); await pad.evaluate("Hem3D.vy('ropa')"); await asyncio.sleep(1)
    svar = await rop('ropa att maten är klar'); await asyncio.sleep(.3)
    rec('texten syns stort på TV:n', await tv.evaluate("getComputedStyle(document.getElementById('ropa')).opacity") == '1' and 'Maten är klar' in await tv.inner_text('#ropa'), await tv.inner_text('#ropa')); await tv.screenshot(path=SHOTS + 'tv.png')
    rec('TV:n läser upp med husets röst', 'tts_proxy' in str(await tv.evaluate("window._ljud")), await tv.evaluate("window._ljud")); x = [q for q in await logg() if q.startswith('resolve')]; rec('rösten och språket', len(x) == 2 and 'tts://' not in x[0] and 'sv-SE' in x[0] and 'Maten%20%C3%A4r%20klar' in x[0], x)
    rec('svaret nämner TV:n', 'The Frame' in svar and 'nåddes inte' not in svar, svar); await pad.screenshot(path=SHOTS + 'padda.png')
    x = [q for q in await logg() if q.startswith('tts.speak')]; rec('högtalarna fick det, TV:n inte dubbelt', len(x) == 1 and 'the_frame' not in x[0], x)
    svar = await rop('ropa i köket att vi åker'); rec('ett enda rum: inte på TV:n', 'The Frame' not in svar and 'Maten' in await tv.inner_text('#ropa'), svar)
    await tv.evaluate("Object.defineProperty(document,'hidden',{get:function(){return window._h},configurable:true});window._h=true;document.dispatchEvent(new Event('visibilitychange'))"); await asyncio.sleep(.5)
    svar = await rop('ropa att det är läggdags'); rec('annat på TV:n: sägs, och den lämnas i fred', 'The Frame är på men nåddes inte' in svar and not any('the_frame' in q for q in await logg() if q.startswith('tts')), svar)
    await pad.locator('.h3-scen', has_text='Avbryt och ropa').first.click(); svar = await rop('ropa att det är läggdags nu'); x = [q for q in await logg() if q.startswith('tts')]
    rec('Avbryt och ropa: The Frame får ljudfilen', 'the_frame' in x[-1] and 'The Frame' in svar and 'nåddes inte' not in svar, svar); await pad.screenshot(path=SHOTS + 'padda-bryt.png')
    await tv.evaluate("window._h=false;document.dispatchEvent(new Event('visibilitychange'))"); await asyncio.sleep(1.5); rec('My TV framme igen: lyssnar igen', await tv.evaluate("Ropa.klar()"))
    # Välja tv
    grupp = pad.locator("xpath=//*[contains(text(),'På de här tv-apparaterna')]/following::div[contains(@class,'s3-kallor')][1]")
    lgt = lambda: lg.evaluate("(document.querySelector('#ropa b')||{}).textContent||''"); frt = lambda: tv.evaluate("document.querySelector('#ropa b').textContent")
    await asyncio.sleep(1); namn = await grupp.inner_text(); rec('en knapp per tv, även den som bara finns i My TV', all(x in namn for x in ('Alla', 'The Frame', 'LG 43UQ')), namn.replace('\n', ' | '))
    await grupp.locator('.h3-scen', has_text='LG 43UQ').click(); await asyncio.sleep(.5); rec('ett tryck väljer bara den', await grupp.locator('.vald').all_inner_texts() == ['LG 43UQ'])
    await pad.locator('.m3-fras', has_text='Kom till köket').click(); await asyncio.sleep(2.8); u = await pad.inner_text('.m3-svar'); rec('bara vald tv ropar', await lgt() == 'Kom till köket' and 'Kom' not in await frt() and 'LG 43UQ' in u and 'Frame' not in u, u); await pad.screenshot(path=SHOTS + 'padda-val.png')
    await grupp.locator('.h3-scen', has_text='The Frame').click(); await asyncio.sleep(.5); rec('flera kan väljas', len(await grupp.locator('.vald').all_inner_texts()) == 2)
    svar = await rop('ropa på The Frame att filmen börjar'); n = len([q for q in await logg() if q.startswith('tts')]); rec('rösten: på The Frame', await frt() == 'Filmen börjar' and await lgt() == 'Kom till köket' and 'högtalar' not in svar, svar)
    svar = await rop('ropa på tv:n i vardagsrummet att det är match'); rec('rösten: tv:n i vardagsrummet', await frt() == 'Det är match' and await lgt() == 'Kom till köket', svar)
    svar = await rop('ropa på alla tv att vi äter'); rec('rösten: på alla tv, inte i högtalarna', await frt() == 'Vi äter' and await lgt() == 'Vi äter' and len([q for q in await logg() if q.startswith('tts')]) == n, svar)
    await grupp.locator('.h3-scen', has_text='Alla').first.click(); await asyncio.sleep(.4); rec('Alla tillbaka', await grupp.locator('.vald').all_inner_texts() == ['Alla'])
    await grupp.locator('.h3-scen', has_text='Alla').first.click(); await pad.locator('.m3-fras', has_text='Dags att gå').click(); await asyncio.sleep(1.2); rec('Alla tv av: bara högtalarna', 'Dags' not in await tv.inner_text('#ropa') and 'Ropade' in await pad.inner_text('.m3-svar'))
    await pad.evaluate("Hass.call('media_player','turn_off',{entity_id:'media_player.the_frame'})"); await asyncio.sleep(1.5); await tv.close(); x = await rop('ropa på The Frame att hej'); rec('vald avstängd tv: sägs', 'The Frame är avstängd' in x, x); svar = await rop('ropa att vi ses'); rec('avstängd TV: nämns inte och slås inte på', 'The Frame' not in svar and await pad.evaluate("Hass.state('media_player.the_frame').state") == 'off', svar)
    rec('inga fel i sidorna', not ERR, ERR); await br.close(); print('%d/%d' % (sum(R), len(R)))
asyncio.run(main())
