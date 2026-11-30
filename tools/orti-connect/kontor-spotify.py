"""Spotify på Kontor: låtsad brygga (Spotify spelar, takt i banden), rutan, ringen, paus vid möte och fortsättning."""
import asyncio, json
from playwright.async_api import async_playwright
BASE = 'http://localhost:8800'
COVER = open('/tmp/cover.b64').read()
FAKE = """
window.__ctl = []; window.__meter = [];
(function(){
  var t0 = Date.now(), playing = true, pos0 = 61000, at = Date.now(), perm = true, meterOn = false;
  window.__spotify = {setPerm: function(v){ perm = v; }, setPlaying: function(v){ pos0 = pos(); at = Date.now(); playing = v; }};
  function pos(){ return playing ? pos0 + (Date.now() - at) : pos0; }
  window.FMTVAndroid = {
    keepScreenOn: function(){},
    mediaState: function(){
      if (!perm) return JSON.stringify({perm:false});
      return JSON.stringify({perm:true, active:true, pkg:'com.spotify.tv.android', playing:playing, state: playing?3:2,
        title:'Blinding Lights', artist:'The Weeknd', album:'After Hours', duration:200040, position:pos(), artKey:'a1b2'});
    },
    mediaCover: function(){ return '%s'; },
    mediaControl: function(a){ window.__ctl.push([a, Date.now()]); if (a==='pause') window.__spotify.setPlaying(false); if (a==='play') window.__spotify.setPlaying(true); return true; },
    musicMeter: function(on){ window.__meter.push(on); meterOn = on; return on ? 'ok' : 'off'; },
    musicLevels: function(){
      if (!meterOn) return '';
      if (!playing) return JSON.stringify({age:20, l:0, b:[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]});
      var t = Date.now() - t0, beat = Math.exp(-((t %% 500) / 110)), b = [];
      for (var i = 0; i < 24; i++) b.push(+(Math.max(0, Math.min(1, (i < 5 ? 0.25 + 0.7 * beat : 0.2 + 0.35 * Math.abs(Math.sin(t / (180 + i * 23) + i)) * (1 - i / 40))))).toFixed(2));
      return JSON.stringify({age:30, l: +(0.15 + 0.75 * beat).toFixed(3), b:b});
    }
  };
})();
""" % COVER
R = []
def rec(n, ok, note=''):
    R.append({'test': n, 'result': 'Godkänt' if ok else 'Underkänt', 'note': note}); print(('✓ ' if ok else '✗ ') + n + ('  — ' + note if note else ''))
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
        c = await br.new_context(viewport={'width':1920,'height':1080})
        await c.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE) else r.abort())
        async def kidx(rt):
            r = await rt.fetch(); body = (await r.text()).replace('<script src="config.js"></script>', '<script src="config.js"></script><script src="../android/kontor.js"></script>')
            await rt.fulfill(response=r, body=body)
        await c.route(BASE + '/kontor/index.html', kidx)
        pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script("localStorage.setItem('fmtv.prefs', JSON.stringify({look:'v4', h4night:'off', holidays:false, 'orti.quiet': 'off'}));" + FAKE)
        await pg.goto(BASE + '/kontor/index.html'); await pg.wait_for_timeout(8000)
        await pg.evaluate("Orti._sim(true)")
        vis = await pg.evaluate("!!document.getElementById('spotify')")
        txt = await pg.evaluate("(document.getElementById('spotify')||{}).innerText || ''")
        rec('Spotify spelar: rutan syns på startsidan med låt, artist och tid', vis and 'Blinding Lights' in txt and 'THE WEEKND' in txt.upper(), txt.replace('\n', ' · ')[:90])
        rec('Omslaget visas', await pg.evaluate("!!document.querySelector('#spotify .art img') && document.querySelector('#spotify .art img').naturalWidth > 0"))
        await pg.wait_for_timeout(1500)
        st = await pg.evaluate("Spotify.state()")
        rec('Ringen: ljudmätaren startar och nivån läses', st['meter'] == 'ok' and st['levelsOk'], json.dumps({'meter': st['meter'], 'levelsOk': st['levelsOk']}))
        # Ringen följer takten: mät glödens opacitet över tid
        vals = []
        for i in range(16):
            vals.append(float(await pg.evaluate("parseFloat(document.querySelector('.spotify-glow').style.opacity||'0')"))); await pg.wait_for_timeout(60)
        rec('Ringen pulserar med musiken (takten syns i glöden)', max(vals) - min(vals) > 0.15, 'min %.2f max %.2f' % (min(vals), max(vals)))
        eq = await pg.evaluate("[...document.querySelectorAll('#spotify .eq i')].map(e => e.style.height)")
        rec('Rutans staplar följer banden', len(set(eq)) > 1, str(eq))
        await pg.screenshot(path='/tmp/spotify_home.png')
        # Mötespåminnelse: ett möte om 5 minuter
        await pg.evaluate("""Kalender.day = function(off){ return off ? [] : [{title:'Veckomöte med teamet', start: Date.now() + 5*60000 - 2000, end: Date.now()+35*60000, allDay:false, cancelled:false, where:'Microsoft Teams-möte'}]; };""")
        await pg.evaluate("window.__ctl = []")
        said = None
        for i in range(40):
            await pg.wait_for_timeout(1000)
            ctl = await pg.evaluate("window.__ctl.map(x => x[0])")
            cap = await pg.evaluate("(document.querySelector('#orti .orti-cap')||{}).textContent || ''")
            if 'Veckomöte' in cap and not said: said = (i, cap)
            if 'play' in ctl: break
        ctl = await pg.evaluate("window.__ctl")
        order = [x[0] for x in ctl]
        rec('Möte: O.R.T.I. pausar Spotify före påminnelsen', order[:1] == ['pause'], str(order))
        rec('Möte: påminnelsen sägs', bool(said), said[1][:70] if said else '')
        rec('Möte: musiken fortsätter efter påminnelsen', order == ['pause', 'play'] and ctl[1][1] - ctl[0][1] > 1500, 'paus %.1f s' % ((ctl[1][1] - ctl[0][1]) / 1000 if len(ctl) > 1 else 0))
        # Pausad själv: O.R.T.I. ska inte starta musiken
        await pg.evaluate("window.__spotify.setPlaying(false); window.__ctl = []; Kalender.day = function(off){ return off ? [] : [{title:'Lunchmöte', start: Date.now() + 10*60000 - 2000, allDay:false, cancelled:false, where:''}]; };")
        await pg.wait_for_timeout(34000)
        rec('Pausad av dig: påminnelsen startar inte musiken', await pg.evaluate("window.__ctl.length") == 0, str(await pg.evaluate("window.__ctl.map(x=>x[0])")))
        await pg.wait_for_timeout(2500)
        txt = await pg.evaluate("(document.getElementById('spotify')||{}).innerText || ''")
        rec('Pausad: rutan visar Pausad (syns två minuter)', 'PAUSAD' in txt.upper(), txt.replace('\n', ' · ')[:60])
        await pg.screenshot(path='/tmp/spotify_paused.png')
        # Utan behörighet: ingen ruta, inställningen säger det
        await pg.evaluate("window.__spotify.setPerm(false)"); await pg.wait_for_timeout(2600)
        rows = await pg.evaluate("JSON.stringify(Spotify.settingRows().map(r => r.label + ':' + (r.value||r.toggle)))")
        rec('Utan behörighet: ingen ruta, raden säger att behörighet behövs', not await pg.evaluate("!!document.getElementById('spotify')") and 'behörighet' in rows, rows)
        rec('Inga JavaScript-fel', not errs, ' | '.join(errs[:2]))
        await br.close()
    json.dump(R, open('/tmp/spotifytest.json', 'w'), ensure_ascii=False, indent=1)
asyncio.run(main())
