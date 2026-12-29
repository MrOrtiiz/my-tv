/*
 * Hjärnan för webben och mobilen (Core del 2 steg 5, 2026-12-26). När webbläsaren når hjärnan på Mac minin
 * (via Tailscale, https://hjarnan.<tailnet>.ts.net) hämtas de delade nycklarna därifrån; annars används valvet som förut.
 *
 * Adressen och webbens egen biljett kommer i ett paket från Mac minin (orti-core drift/koppla-tv.sh webben), klistras in
 * på sidan Valvet och kopplingar och ligger sedan krypterat i valvet (hjarnan.webb), så att alla webbläsare får dem.
 * Biljetten visas aldrig. Svarar hjärnan 401/403 slutar webben fråga tills paketet byts (dörren spärrar annars).
 * Bara nycklar som inte förmedlas av hjärnan: claude, strom och kalenderlänken kommer fortfarande från valvet.
 */
var HjarnanWebb = (function () {
  'use strict';
  var KEY = 'webb.hjarnan', ST = 'webb.hjarnan.st', TILLATNA = ['iptv', 'tmdb', 'plex', 'stremio'];
  var LS = window.localStorage;
  // Hjärnan sparar allt som text. Plex och Stremio är objekt i webbläsaren och valvet: som text såg TV:arna dem som
  // okopplade och startade om i en slinga (2026-12-28). null = går inte att läsa, då behålls det som finns.
  var OBJEKT = ['plex', 'stremio'];
  function tolka(n, v) {
    if (OBJEKT.indexOf(n) < 0) return v;
    try { var o = JSON.parse(v); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
  }
  function read(k, d) { try { var v = JSON.parse(LS.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { if (v === null || v === undefined) LS.removeItem(k); else LS.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /** Paketet från Mac minin → {url, biljett, nycklar} eller null. */
  function parse(text) {
    var o;
    try { o = typeof text === 'string' ? JSON.parse(text.trim()) : text; } catch (e) { return null; }
    if (!o || (o.orti && o.orti !== 'hjarnan-webb/1')) return null;
    if (typeof o.url !== 'string' || !/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(o.url)) return null;
    if (!/^oc_[A-Za-z0-9_-]{16,}$/.test(o.biljett || '')) return null;
    if (!Array.isArray(o.nycklar)) return null;
    var n = o.nycklar.filter(function (k) { return TILLATNA.indexOf(k) >= 0; });
    if (!n.length || n.length !== o.nycklar.length) return null;
    return {url: o.url, biljett: o.biljett, nycklar: n};
  }
  function cfg() { return parse(read(KEY, null)); }
  function status() { var s = read(ST, {}) || {}; return {on: !!cfg(), at: s.at || 0, nas: !!s.nas, av: !!s.av, err: s.err || '', antal: s.antal || 0}; }

  function get(c, path, ms) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 6000);
    return fetch(c.url + path, {headers: {authorization: 'Bearer ' + c.biljett}, cache: 'no-store', referrerPolicy: 'no-referrer',
      signal: ctl ? ctl.signal : undefined})
      .then(function (r) { clearTimeout(t); return r.json().catch(function () { return {}; }).then(function (b) { return {status: r.status, body: b}; }); },
        function (e) { clearTimeout(t); throw e; });
  }

  /** En fråga till hjärnan med webbens biljett (3D-hjärnan läser brevlådan). → {status, body}. Biljetten lämnas aldrig ut. */
  function fraga(path, ms) {
    var c = cfg(), s = read(ST, {}) || {};
    if (!c) return Promise.reject(new Error('inte kopplad'));
    if (s.av && s.biljett === c.biljett.slice(-6)) return Promise.resolve({status: 401, body: {}});
    return get(c, path, ms).then(function (r) {
      if (r.status === 401) write(ST, {at: Date.now(), nas: true, av: true, biljett: c.biljett.slice(-6), err: 'hjärnan sa nej (401)', antal: c.nycklar.length});
      return r;
    });
  }

  /**
   * En fråga till AI:n hemma (AI-växeln, webb/fraga-ai.js). → {status, body}. Märks alltid som "får inte lämna huset",
   * så den går aldrig till molnet. 403 = webben har inte fått lov att fråga AI:n; resten av kopplingen fungerar ändå.
   */
  function fragaAI(text, signal) {
    var c = cfg(), s = read(ST, {}) || {};
    if (!c) return Promise.reject(new Error('inte kopplad'));
    if (s.av && s.biljett === c.biljett.slice(-6)) return Promise.resolve({status: 401, body: {}});
    return fetch(c.url + '/fraga', {method: 'POST', headers: {authorization: 'Bearer ' + c.biljett, 'content-type': 'application/json'},
      body: JSON.stringify({fraga: text, farLamnaHuset: false}), cache: 'no-store', referrerPolicy: 'no-referrer', signal: signal})
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) {
        if (r.status === 401) write(ST, {at: Date.now(), nas: true, av: true, biljett: c.biljett.slice(-6), err: 'hjärnan sa nej (401)', antal: c.nycklar.length});
        return {status: r.status, body: b};
      }); });
  }

  var busy = null;
  /** Hämtar från hjärnan. Svarar {ok, changed, nas, av, err}. Nås den inte ändras ingenting (valvet gäller). */
  function hamta(force) {
    var c = cfg(), s = read(ST, {}) || {};
    if (!c) return Promise.resolve({ok: false, off: true});
    if (s.av && s.biljett === c.biljett.slice(-6) && !force) return Promise.resolve({ok: false, av: true});
    if (busy) return busy;
    busy = get(c, '/halsa', 4000).then(function (h) {
      if (h.status !== 200) throw new Error('hjärnan svarade ' + h.status);
      var d = read('webb.delat', {}) || {}, changed = [], av = false, err = '';
      return c.nycklar.reduce(function (p, n) {
        return p.then(function () {
          if (av) return;
          return get(c, '/nyckel/' + encodeURIComponent(n)).then(function (r) {
            if (r.status === 401 || r.status === 403) { av = true; err = 'hjärnan sa nej (' + r.status + ')'; return; }
            if (r.status !== 200) { err = 'hjärnan svarade ' + r.status + ' för ' + n; return; }
            var v = r.body && r.body.varde;
            v = typeof v === 'string' && v ? tolka(n, v) : null;
            if (v && JSON.stringify(d[n]) !== JSON.stringify(v)) { d[n] = v; changed.push(n); }
          });
        });
      }, Promise.resolve()).then(function () {
        if (changed.length) {
          write('webb.delat', d);
          if (changed.indexOf('iptv') >= 0) write('webb.iptv:iptv.link', d.iptv);
        }
        write(ST, {at: Date.now(), nas: true, av: av, biljett: av ? c.biljett.slice(-6) : '', err: err, antal: c.nycklar.length});
        return {ok: !av && !err, changed: changed, nas: true, av: av, err: err};
      });
    }).catch(function (e) {
      write(ST, {at: Date.now(), nas: false, err: 'nås inte (' + (e && e.name === 'AbortError' ? 'tog för lång tid' : (e && e.message) || 'nätfel') + ')'});
      return {ok: false, nas: false};
    }).then(function (r) { busy = null; return r; });
    return busy;
  }

  /** Sparar paketet (det följer med valvet till de andra webbläsarna) och hämtar direkt. */
  function koppla(text) {
    var c = parse(text);
    if (!c) return Promise.resolve({ok: false, err: 'Det där är inte paketet från Mac minin. Kör kopplingen där igen och klistra in direkt.'});
    write(KEY, c); write(ST, {});
    return hamta(true).then(function (r) {
      if (window.Valv && Valv.on()) Valv.sync();
      return r;
    });
  }
  // Gravsten ({av: true}): följer med valvet, så att alla webbläsare kopplas ur.
  function koppla_ur() { write(KEY, {av: true, at: Date.now()}); write(ST, null); if (window.Valv && Valv.on()) Valv.sync(); }

  // Start: en stund efter att sidan laddats (valvet hinner synka först), sedan var 6:e timme och när sidan kommer tillbaka.
  if (!window.HJARNAN_WEBB_NO_AUTO) {
    var last = 0;
    var kor = function () { if (Date.now() - last < 6 * 3600e3 || !cfg()) return; last = Date.now(); hamta(false); };
    setTimeout(kor, 5000);
    setInterval(kor, 15 * 60e3);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) kor(); });
  }

  return {parse: parse, on: function () { return !!cfg(); }, status: status, hamta: hamta, fraga: fraga, fragaAI: fragaAI, koppla: koppla, kopplaUr: koppla_ur, tillatna: TILLATNA};
})();
