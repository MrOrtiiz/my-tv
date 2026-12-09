"""O.R.T.I.-valvet på TV:arna (shared/valvtv.js): koppla, hämta gruppens nycklar, lägga nya i valvet, åt båda hållen.

Kör från repots rot:
    python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
    python3 tools/valv-tv/mockvalv.py 8130 &
    python3 tools/valv-tv/test.py
"""
import asyncio, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'office')); sys.argv = sys.argv[:1]
import test as T
from playwright.async_api import async_playwright

R = []
def rec(n, ok, note=''):
    R.append(ok); print(('✓ ' if ok else '✗ ') + n + ('  — ' + str(note)[:200] if note else ''), flush=True)

# Samma kryptering som webb/valv.js: seal/open i sidan, med valvets nyckel som hex.
HELP = """
window.__hex = function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); };
window.__fromHex = function (h) { var a = new Uint8Array(h.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; };
window.__b64 = function (buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); };
window.__seal = async function (keyHex, obj) {
  var iv = crypto.getRandomValues(new Uint8Array(12)), k = await crypto.subtle.importKey('raw', __fromHex(keyHex), 'AES-GCM', false, ['encrypt']);
  var ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv: iv}, k, new TextEncoder().encode(JSON.stringify(obj)));
  return {iv: __b64(iv), data: __b64(ct)};
};
window.__open = async function (keyHex, rec) {
  var k = await crypto.subtle.importKey('raw', __fromHex(keyHex), 'AES-GCM', false, ['decrypt']);
  var un = function (s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  var pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: un(rec.iv)}, k, un(rec.data));
  return JSON.parse(new TextDecoder().decode(pt));
};
"""
VALV = 'http://localhost:8130'

async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch(executable_path='/usr/bin/google-chrome',
                                     args=['--use-gl=swiftshader', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests'])
        ctx = await br.new_context(viewport={'width': 1920, 'height': 1080})
        await ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(VALV) else T.router(r))
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script(HELP + "if(!localStorage.getItem('x')){localStorage.setItem('x','1');localStorage.setItem('fmtv.prefs', JSON.stringify({saverAfter: 99999, tmdbKey: 'LOCALTMDB', 'kal.url': 'https://kal.local/ics'}));}")
        await pg.goto(T.BASE + '/tv/index.html', wait_until='domcontentloaded')
        await pg.wait_for_function('window.ValvTV && window.Search && window.Prefs', timeout=30000)
        ev = pg.evaluate
        c = await ev("""(async function () {
          var r = function (n) { return __hex(crypto.getRandomValues(new Uint8Array(n))); };
          var c = {id: r(16), key: r(32), token: r(32), url: '%s'};
          var b = await __seal(c.key, {iptv: 'https://iptv.example/list', tmdb: 'TMDBVAULT', claude: 'sk-vault', 'hemma.hass.url': 'http://ha.test',
            'hemma.hass.token': 'HATOKEN', 'jobb.tomtomKey': 'TOMTOM', 'webb.topics': {s: 'x'},
            'jobb.orti.fishServer': 'https://fish.test', 'jobb.orti.fishKey': 'FISHDEVICEKEY12345', 'jobb.orti.fishVoice': 'jarvis1234'});
          await fetch('%s/_seed/' + c.id, {method: 'PUT', headers: {'X-Valv': c.token, 'Content-Type': 'application/json'}, body: JSON.stringify(b)});
          window.__c = c; localStorage.setItem('__c', JSON.stringify(c));
          return c;
        })()""" % (VALV, VALV))
        res = await ev("new Promise(function (ok) { ValvTV.connect(window.__c, function (a, b) { ok([a, b]); }); })")
        rec('Koppla valvet: synkar direkt', res[0] and 'från valvet' in res[1], res)
        await pg.wait_for_load_state('domcontentloaded')
        await pg.wait_for_timeout(4000)
        await pg.wait_for_function('window.ValvTV && window.Prefs', timeout=30000)
        st = await ev("""(function () { var p = JSON.parse(localStorage.getItem('fmtv.prefs')), s = JSON.parse(localStorage.getItem('fmtv.search')) || {};
          return {iptv: p.iptv, tmdb: p.tmdbKey, hu: p['hass.url'], ht: p['hass.token'], tt: p.tomtomKey, claude: s.claude, kal: p['kal.url'], on: ValvTV.on(),
            fs: p['orti.fishServer'], fk: p['orti.fishKey'], fv: p['orti.fishVoice']}; })()""")
        rec('Hemma-nycklarna från valvet (IPTV, Claude, Home Assistant)', st['iptv'] == 'https://iptv.example/list' and st['claude'] == 'sk-vault'
            and st['hu'] == 'http://ha.test' and st['ht'] == 'HATOKEN' and st['on'], st)
        rec('Första gången vinner valvet (TMDB)', st['tmdb'] == 'TMDBVAULT', st['tmdb'])
        rec('Jobbets nycklar kommer inte hem (TomTom)', not st['tt'], st['tt'])
        rec('O.R.T.I.:s Fish-röst kommer hem till The Frame (jobb.orti.fish*)', st['fs'] == 'https://fish.test' and st['fk'] == 'FISHDEVICEKEY12345' and st['fv'] == 'jarvis1234', st)
        rec('Det som bara fanns på TV:n stannar (kalendern)', st['kal'] == 'https://kal.local/ics', st['kal'])
        async def vault():
            return await ev("""(async function () { var c = JSON.parse(localStorage.getItem('__c')), db = await (await fetch('%s/_db')).json();
              return await __open(c.key, db[c.id]); })()""" % VALV)
        v = await vault()
        rec('… och har lagts i valvet (hemma.kal.url)', v.get('hemma.kal.url') == 'https://kal.local/ics', v.get('hemma.kal.url'))
        rec('Valvets övriga fält orörda (jobb.*, webb.*)', v.get('jobb.tomtomKey') == 'TOMTOM' and v.get('webb.topics') == {'s': 'x'}, v)
        # En ny nyckel på TV:n går till valvet
        await ev("Prefs.set('tmdbKey', 'NYTV')")
        s2 = await ev("ValvTV.sync(true)")
        v = await vault()
        rec('Ny nyckel på TV:n skrivs till valvet', s2.get('ok') and s2.get('sent') == 1 and v.get('tmdb') == 'NYTV', [s2, v.get('tmdb')])
        # Ändrat i valvet på en annan enhet kommer till TV:n
        await ev("""(async function () { var c = JSON.parse(localStorage.getItem('__c')), db = await (await fetch('%s/_db')).json();
          var o = await __open(c.key, db[c.id]); o.claude = 'sk-ny'; var b = await __seal(c.key, o); b.rev = db[c.id].rev;
          await fetch('%s/v/' + c.id, {method: 'PUT', headers: {'X-Valv': c.token, 'Content-Type': 'application/json'}, body: JSON.stringify(b)}); })()""" % (VALV, VALV))
        s3 = await ev("ValvTV.sync(true)")
        rec('Ändrat i valvet kommer till TV:n', s3.get('ok') and s3.get('applied') == 1, s3)
        await pg.wait_for_timeout(3500)
        await pg.wait_for_function('window.ValvTV', timeout=30000)
        cl = await ev("(JSON.parse(localStorage.getItem('fmtv.search'))||{}).claude")
        rec('… och sparas (Claude-nyckeln)', cl == 'sk-ny', cl)
        # Fish-röst ändrad hemma: bara från valvet, skrivs aldrig tillbaka över jobbets
        await ev("Prefs.set('orti.fishVoice', 'HEMMAROST')")
        s5 = await ev("ValvTV.sync(true)")
        v = await vault()
        rec('Fish-rösten ändrad hemma skriver inte över jobbets i valvet', v.get('jobb.orti.fishVoice') == 'jarvis1234', [s5, v.get('jobb.orti.fishVoice')])
        await pg.wait_for_timeout(3500)
        await pg.wait_for_function('window.ValvTV', timeout=30000)
        s4 = await ev("ValvTV.sync(true)")
        rec('Ingen loop: nästa synk ändrar inget', s4.get('ok') and s4.get('applied') == 0 and s4.get('sent') == 0, s4)
        rec('Inga JavaScript-fel', not errs, errs)
        print('%d/%d' % (sum(R), len(R)))
        await br.close()
    sys.exit(0 if all(R) else 1)

asyncio.run(main())
