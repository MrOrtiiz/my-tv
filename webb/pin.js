/*
 * My TV på webben: alltid senaste versionen på samma länk.
 *
 * raw.githack.com ligger ofta 10–15 minuter efter GitHub för en gren (…/my-tv/webb/…). En adress med en commit
 * (…/my-tv/<sha>/…) är däremot alltid rätt. Därför: öppnas My TV på grenens adress (den Yuri har som genväg på
 * iPhone, iPad och Macen) frågar den här filen GitHub efter grenens senaste commit, hämtar sidan från den commiten och
 * skriver in den med <base> mot commiten. Adressen i webbläsaren ändras aldrig, så genvägen, inloggningarna (samma
 * lagring), Spotifys Redirect URI och appen på hemskärmen fungerar som förut. Samma sätt som TV:arnas laddare och
 * ram.html.
 *
 * Laddas först i index.html, mobil.html, valvet.html, spotify.html, neural-universe-test.html med flera. Andra gången (sidan inskriven) finns
 * window.WEBB_PIN, och då gör filen inget mer än att ge WEBB_home(), som pekar en länk på grenens adress.
 * Når den inte GitHub: senast kända commit (sparas i webb.pin.<gren>) om den är högst en timme gammal, annars grenens egen
 * kopia, och går inte den heller den sparade commiten (utan nät). Så fastnar appen aldrig i en gammal version.
 *
 * Länken ska alltid fungera (Yuris val 2026-12-03): grenen webb tas aldrig bort. Flyttas allt till main, sätts
 * FOLLOW.webb = 'main' här, så följer samma länk main.
 */
(function () {
  'use strict';
  var FOLLOW = {};   // gren i adressen → gren att följa, t.ex. {webb: 'main'} när allt har flyttats till main
  var REPO = 'MrOrtiiz/my-tv', FRESH = 60000, GAMMAL = 3600000, WAIT = 3000;
  var m = /^\/MrOrtiiz\/my-tv\/([^\/]+)\/webb\/([^\/]*)$/i.exec(location.pathname);
  var ok = m && (location.hostname === 'raw.githack.com' || readLS('webb.pin.test', false));
  if (!ok) { window.WEBB_home = function (p) { return p; }; return; }

  var ref = m[1], file = m[2] || 'index.html';
  var home = location.origin + '/' + REPO + '/' + ref + '/webb/';
  /** En sida i My TV på grenens adress (den som inte ändras), inte commitens. */
  window.WEBB_home = function (p) { return home + p; };
  if (window.WEBB_PIN) {   // redan inskriven från en commit
    // Med <base> mot commiten skulle history.replaceState('#jobb') och länkar som '#…' hamna på commitens adress.
    // De pekas på sidans riktiga adress, så att adressen i webbläsaren aldrig ändras.
    var real = function (u) {
      if (typeof u !== 'string') return u;
      if (u.charAt(0) === '#') return location.pathname + location.search + u;
      if (u.charAt(0) === '?') return location.pathname + u;
      return u;
    };
    ['replaceState', 'pushState'].forEach(function (n) {
      var orig = history[n];
      history[n] = function (st, t, u) { return u === undefined ? orig.call(history, st, t) : orig.call(history, st, t, real(u)); };
    });
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (a && !a.target) { e.preventDefault(); location.hash = a.getAttribute('href'); }
    }, true);
    // Länkar till andra sidor i My TV ("huset.html") skulle också hamna på commitens adress, och därifrån visas samma
    // gamla version för alltid. De pekas på grenens adress innan webbläsaren följer dem.
    var hem = function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null, h = a && a.getAttribute('href');
      if (h && /^[\w-]+\.html([?#]|$)/.test(h)) a.setAttribute('href', home + h);
    };
    ['pointerdown', 'click'].forEach(function (n) { document.addEventListener(n, hem, true); });
    return;
  }
  if (/^[0-9a-f]{7,40}$/i.test(ref)) return;   // en länk till en viss commit: den visas som den är

  var branch = FOLLOW[ref] || ref, KEY = 'webb.pin.' + branch;
  function readLS(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function writeLS(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // Resten av sidan (grenens kopia) ska inte köras: den byts mot commitens.
  document.write('<plaintext style="display:none">');

  function timeout(p, ms) {
    return new Promise(function (res, rej) { var t = setTimeout(function () { rej(new Error('tid')); }, ms); p.then(function (v) { clearTimeout(t); res(v); }, function (e) { clearTimeout(t); rej(e); }); });
  }
  /** Grenens senaste commit: från GitHub, eller den senast kända (färsk i en minut, så att GitHub inte frågas jämt). */
  function sha() {
    var c = readLS(KEY, null);
    if (c && c.sha && Date.now() - c.at < FRESH) return Promise.resolve(c.sha);
    return timeout(fetch('https://api.github.com/repos/' + REPO + '/commits/' + encodeURIComponent(branch),
      {headers: {Accept: 'application/vnd.github.sha'}, cache: 'no-store'}), WAIT).then(function (r) {
      if (!r.ok) throw new Error('GitHub ' + r.status);
      return r.text();
    }).then(function (t) {
      t = String(t).trim();
      if (!/^[0-9a-f]{40}$/.test(t)) throw new Error('inget commit-id');
      writeLS(KEY, {sha: t, at: Date.now()});
      return t;
    }).catch(function () { return c && c.sha && (navigator.onLine === false || Date.now() - c.at < GAMMAL) ? c.sha : ''; });
  }

  function put(html, base, pin) {
    var head = '<base href="' + base + '"><script>window.WEBB_PIN=' + JSON.stringify(pin) + '<\/script>';
    html = String(html).replace(/<head[^>]*>/i, function (h) { return h + head; });
    // Appen på hemskärmen ska alltid öppna grenens adress, aldrig en viss commit.
    html = html.replace(/href="manifest\.json"/, 'href="' + home + 'manifest.json"');
    document.open();
    document.write(html);
    document.close();
  }
  function page(url) {
    return timeout(fetch(url, {cache: 'no-cache'}), 8000).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
  }
  function own() {   // grenens egen kopia, som förut
    return page(home + file).then(function (h) { put(h, home, {sha: '', ref: ref}); });
  }

  sha().then(function (s) {
    var c = readLS(KEY, null);
    if (!s) return own().catch(function (e) { if (c && c.sha) return commit(c.sha); throw e; });
    return commit(s);
  }).catch(function (e) {
    fel(e);
  });

  function commit(s) {
    var base = location.origin + '/' + REPO + '/' + s + '/webb/';
    return page(base + file).then(function (h) { put(h, base, {sha: s, ref: ref, branch: branch}); }, own);
  }
  function fel(e) {
    document.open();
    document.write('<meta name="viewport" content="width=device-width, initial-scale=1"><body style="background:#02060D;color:#C4E4F2;font:16px -apple-system,system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;text-align:center">' +
      '<div>My TV kunde inte laddas (' + String(e && e.message || 'nätet') + ').<br><br><a style="color:#D9A441" href="' + location.href.replace(/"/g, '') + '">Försök igen</a></div></body>');
    document.close();
  }
})();
