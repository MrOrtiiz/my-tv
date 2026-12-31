/*
 * O.R.T.I.-valvet på TV:arna (2026-12-09): The Frame, projektorn, barnens LG och Paddan (tv/, Hemma) och jobbstickan
 * (kontor/, Jobbet) hämtar valvet själva, som webbläsarna gör (webb/valv.js). Kompisens projektor laddar inte filen.
 *
 *   koppla   En gång per TV, från Valvet och kopplingar → TV:arna → Koppla valvet: webben skickar valvets id, token och
 *            nyckel (inte huvudfrasen) över O.R.T.I.-reläet ({t: 'valv'}, search.js). Sparas bara på TV:n (fmtv.valv).
 *   synk     När appen startar, var 15:e minut och när den kommer tillbaka: GET /v/<id> (proxy/valv/worker.js),
 *            dekrypteras här (AES-GCM, samma nyckel som webben). Bara gruppens nycklar (MAP) rörs:
 *              alla    IPTV-länken, TMDB, Claude, Plex, Stremio
 *              Hemma   kalendern (hemma.kal.*), Home Assistant (hemma.hass.url, hemma.hass.token) och O.R.T.I. Hems
 *                      Anpassa (hemma.hemstyr.anpassa, Paddan)
 *                      och O.R.T.I.:s Fish-röst från jobbets fält (jobb.orti.fish*), bara från valvet till TV:n
 *              Jobbet  kalendern, TomTom, årshjulet och O.R.T.I.:s röst (jobb.*)
 *            Åt båda hållen, som webben: det som ändrats på TV:n sedan förra synken går till valvet (bara ifyllda
 *            värden, aldrig radering), annars vinner valvet. Första gången vinner valvet där båda har något, och det
 *            som bara finns på TV:n läggs i valvet. Krock med en annan enhet (409): läses om och provas igen.
 *   krav     Kryptering i webbläsaren (crypto.subtle). Saknas den sägs det till mobilen, och valvet skickas då för hand
 *            från Valvet och kopplingar → TV:arna → Skicka valvet hit, som förut.
 *
 * ValvTV.init({group: 'hemma'|'jobbet', local(): {p: {prefs}, c: {claude, plex, stremio}}, apply({p, c}), note(text)}),
 * ValvTV.connect(c, done), ValvTV.on(), ValvTV.sync(force), ValvTV.status(). ES5.
 */
var ValvTV = (function () {
  'use strict';

  var DEFAULT_URL = 'https://orti-valv.ynafcop90.workers.dev';
  var KEY = 'fmtv.valv', SNAP = 'fmtv.valv.snap', SIST = 'fmtv.valv.sist';
  var JOBB = ['kal.url', 'kal.on', 'tomtomKey', 'hul.url', 'orti.engine', 'orti.azureKey', 'orti.azureRegion', 'orti.azureVoice',
    'orti.azureVoiceEn', 'orti.fishServer', 'orti.fishKey', 'orti.fishVoice', 'orti.fishModel'];
  var FISH = ['orti.fishServer', 'orti.fishKey', 'orti.fishVoice', 'orti.fishModel'];
  var hooks = null, map = [], busy = false, timer = 0, lastAt = 0;

  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function filled(v) { return v !== undefined && v !== null && v !== '' && !(typeof v === 'object' && !Object.keys(v).length); }
  function sortKeys(o) {
    if (!o || typeof o !== 'object' || o instanceof Array) return o;
    var r = {}, ks = Object.keys(o).sort();
    for (var i = 0; i < ks.length; i++) r[ks[i]] = sortKeys(o[ks[i]]);
    return r;
  }
  function same(a, b) { return JSON.stringify(sortKeys(a === undefined ? null : a)) === JSON.stringify(sortKeys(b === undefined ? null : b)); }

  // Plex och Stremio är objekt. Webben lade dem som text i valvet när de kom från hjärnan (2026-12-26): då såg TV:n dem
  // som okopplade, tog dem från valvet igen vid varje synk och startade om i en slinga (2026-12-28, Paddan).
  function objekt(R) {
    if (typeof R !== 'string') return R;
    try { R = JSON.parse(R); } catch (e) { return undefined; }
    return R && typeof R === 'object' ? R : undefined;
  }
  /** Skydd mot slingor: samma värden från valvet tas emot högst en gång i timmen (det som inte fastnar på TV:n skulle
   *  annars starta om den vid varje synk). */
  function nyss(down) {
    var t = JSON.stringify(sortKeys(down)), h = 5381, last = read(SIST, null);
    for (var i = 0; i < t.length; i++) h = (h * 33 + t.charCodeAt(i)) % 4294967296;
    if (last && last.h === h && Math.abs(Date.now() - last.at) < 3600000) return true;
    write(SIST, {h: h, at: Date.now()});
    return false;
  }

  /** Valvets fält → var de bor på TV:n: p = fmtv.prefs, c = search.js cfg. Samma som TVMAP i webb/valvet.js. */
  function buildMap(group) {
    var m = [{v: 'iptv', p: 'iptv'}, {v: 'tmdb', p: 'tmdbKey'}, {v: 'claude', c: 'claude'}, {v: 'plex', c: 'plex'}, {v: 'stremio', c: 'stremio'}];
    if (group === 'hemma') {
      m.push({v: 'hemma.kal.url', p: 'kal.url'}, {v: 'hemma.kal.on', p: 'kal.on'},
        {v: 'hemma.hass.url', p: 'hass.url'}, {v: 'hemma.hass.token', p: 'hass.token'},
        // Home Assistant utifrån (Nabu Casa, https) för bilder på Paddan (kameran, 2026-12-19), bara från valvet.
        {v: 'hemma.hass.fjarr', p: 'hass.fjarr', ro: true},
        // O.R.T.I. Hem på Paddan (tv/hemstyr.js, Anpassa, 2026-12-18): ordning, dolda, namn och utseende, åt båda hållen.
        {v: 'hemma.hemstyr.anpassa', p: 'hemstyr.anpassa'},
        // Bildspelet i Paddans vila (tools/paddan-bilder, 2026-12-18): webbappens adress med nyckeln, bara från valvet.
        {v: 'hemma.bilder.url', p: 'bilder.url', ro: true},
        // Gäst-wifi i O.R.T.I. Hem (tv/hemstyr.js, 2026-12-19): namn och lösenord för QR-koden, åt båda hållen.
        {v: 'hemma.gast.namn', p: 'gast.namn'}, {v: 'hemma.gast.losen', p: 'gast.losen'},
        // Möblerna på husritningen (tv/hemstyr.js, Huset, 2026-12-19): flyttas på Macen eller Paddan, åt båda hållen.
        {v: 'hemma.hus.mobler', p: 'hus.mobler'},
        // Uttag, lampknappar, proppar och nätverk på lägenheten (tv/hem3d.js, 2026-12-29), åt båda hållen.
        {v: 'hemma.hus.el', p: 'hus.el'},
        // Sparade inredningar att byta mellan (tv/hem3d-mer.js, 2026-12-30), åt båda hållen.
        {v: 'hemma.hus.sparade', p: 'hus.sparade'},
        // Klockans typsnitt och storlek på Paddan (tv/hem3d.js, 2026-12-31), åt båda hållen.
        {v: 'hemma.hus.klocka', p: 'hus.klocka'},
        // Startsidans utseende på Paddan (tv/hem3d-start.js, 2026-12-31), åt båda hållen.
        {v: 'hemma.hus.start', p: 'hus.start'},
        // Hemmalistan på Paddan (tv/hem3d-mer.js, 2026-12-30): adressen och den publika nyckeln, bara från valvet.
        {v: 'hemma.lista.url', p: 'lista.url', ro: true}, {v: 'hemma.lista.key', p: 'lista.key', ro: true});
      // O.R.T.I.:s röst på The Frame (tv/orti.js, 2026-12-09): samma Fish-server, enhetsnyckel och röst som jobbet.
      // Bara från valvet till TV:n (ro), så att en ändring hemma aldrig skriver över jobbets röst.
      for (var f = 0; f < FISH.length; f++) m.push({v: 'jobb.' + FISH[f], p: FISH[f], ro: true});
    } else if (group === 'jobbet') {
      for (var i = 0; i < JOBB.length; i++) m.push({v: 'jobb.' + JOBB[i], p: JOBB[i]});
    }
    return m;
  }

  // MARK: - Kryptering (samma som webb/valv.js: AES-GCM, nyckeln som hex, iv och data som base64)

  function subtle() { return window.crypto && window.crypto.subtle ? window.crypto.subtle : null; }
  function utf8(s) { var b = unescape(encodeURIComponent(s)), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function unutf8(buf) { var a = new Uint8Array(buf), s = ''; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return decodeURIComponent(escape(s)); }
  function b64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function unb64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function fromHex(h) { var a = new Uint8Array(h.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }
  function aes(c) { return subtle().importKey('raw', fromHex(c.key), {name: 'AES-GCM'}, false, ['encrypt', 'decrypt']); }
  function open(c, rec) {
    return aes(c).then(function (k) { return subtle().decrypt({name: 'AES-GCM', iv: unb64(rec.iv)}, k, unb64(rec.data)); })
      .then(function (pt) { return JSON.parse(unutf8(pt)); });
  }
  function seal(c, obj) {
    var iv = new Uint8Array(12);
    window.crypto.getRandomValues(iv);
    return aes(c).then(function (k) { return subtle().encrypt({name: 'AES-GCM', iv: iv}, k, utf8(JSON.stringify(obj))); })
      .then(function (ct) { return {iv: b64(iv), data: b64(ct)}; });
  }

  // MARK: - Valvet (XMLHttpRequest: fungerar i TV:arnas äldre webbläsare)

  function cfg() { var c = read(KEY, null); return c && /^[a-f0-9]{32}$/.test(c.id || '') && /^[a-f0-9]{64}$/.test(c.key || '') && /^[a-f0-9]{64}$/.test(c.token || '') ? c : null; }
  function base(c) { var u = String(c.url || DEFAULT_URL).replace(/\/+$/, ''); return /^https:\/\//.test(u) || /^http:\/\/localhost[:\/]/.test(u) ? u : DEFAULT_URL; }   // localhost: testet
  function req(c, method, body) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open(method, base(c) + '/v/' + c.id, true);
      x.setRequestHeader('X-Valv', c.token);
      if (body) x.setRequestHeader('Content-Type', 'application/json');
      x.timeout = 20000;
      x.onload = function () { var j = {}; try { j = JSON.parse(x.responseText) || {}; } catch (e) { j = {}; } j.status = x.status; resolve(j); };
      x.onerror = x.ontimeout = function () { reject(new Error('når inte valvet')); };
      x.send(body ? JSON.stringify(body) : null);
    });
  }

  function localVals() {
    var l = hooks.local() || {}, p = l.p || {}, cc = l.c || {}, out = {};
    for (var i = 0; i < map.length; i++) out[map[i].v] = map[i].p ? p[map[i].p] : cc[map[i].c];
    return out;
  }

  /** En synk: svarar {ok, applied: antal från valvet, sent: antal till valvet} eller {ok: false, error}. */
  function sync(force) {
    var c = cfg();
    if (!c || !hooks) return Promise.resolve({ok: false, off: true});
    if (!subtle()) return Promise.resolve({ok: false, error: 'TV:ns webbläsare saknar kryptering'});
    if (busy) return Promise.resolve({ok: false, busy: true});
    if (!force && Date.now() - lastAt < 60000) return Promise.resolve({ok: true, skipped: true});
    busy = true;
    lastAt = Date.now();
    var hasSnap = !!read(SNAP, null);
    return (function attempt(left) {
      return req(c, 'GET').then(function (r) {
        if (r.status === 403) throw new Error('valvet känner inte igen nyckeln – koppla valvet igen');
        if (r.status !== 200 && r.status !== 404) throw new Error(r.error || 'valvet svarade ' + r.status);
        return (r.status === 404 ? Promise.resolve({}) : open(c, r)).then(function (remote) {
          remote = remote && typeof remote === 'object' ? remote : {};
          var local = localVals(), snap = read(SNAP, {}) || {}, up = {}, down = {p: {}, c: {}}, nUp = 0, nDown = 0, next = {};
          for (var i = 0; i < map.length; i++) {
            var m = map[i], L = local[m.v], R = m.v === 'plex' || m.v === 'stremio' ? objekt(remote[m.v]) : remote[m.v], S = snap[m.v];
            var mine = !m.ro && (hasSnap ? !same(L, S) && filled(L) : filled(L) && !filled(R));   // ro: bara från valvet
            if (mine && !same(L, R)) { up[m.v] = L; nUp++; next[m.v] = L; }
            else if (filled(R) && !same(R, L)) {
              if (m.p) down.p[m.p] = R; else down.c[m.c] = R;
              nDown++;
              next[m.v] = R;
            } else next[m.v] = filled(R) ? R : L;
          }
          var finish = function () {
            write(SNAP, next);
            if (nDown && !nyss(down)) hooks.apply(down);
            return {ok: true, applied: nDown, sent: nUp};
          };
          if (!nUp) return finish();
          var merged = JSON.parse(JSON.stringify(remote));
          for (var k in up) if (up.hasOwnProperty(k)) merged[k] = up[k];
          return seal(c, merged).then(function (b) {
            if (r.status !== 404) b.rev = r.rev;
            return req(c, 'PUT', b);
          }).then(function (w) {
            if (w.status === 409 && left > 0) return attempt(left - 1);
            if (!w.ok) throw new Error(w.error || 'valvet sparade inte (' + w.status + ')');
            return finish();
          });
        });
      });
    })(2).then(function (st) {
      busy = false;
      var c2 = cfg();
      if (c2) { c2.at = Date.now(); c2.err = ''; write(KEY, c2); }
      return st;
    }, function (e) {
      busy = false;
      var c2 = cfg();
      if (c2) { c2.err = e.message; write(KEY, c2); }
      return {ok: false, error: e.message};
    });
  }

  function schedule() {
    clearInterval(timer);
    if (!cfg()) return;
    timer = setInterval(function () { if (!document.hidden) sync(false); }, 900000);
  }

  return {
    /** search.js: gruppen och hur TV:ns nycklar läses och skrivs. */
    init: function (h) {
      hooks = h;
      map = buildMap(h.group);
      if (!cfg()) return;
      setTimeout(function () { sync(true); }, 6000);
      schedule();
      document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - lastAt > 300000) sync(false); });
    },
    /** Från webben (Valvet och kopplingar → TV:arna → Koppla valvet): sparar och synkar direkt. done(ok, text). */
    connect: function (c, done) {
      done = done || function () {};
      if (!hooks) { done(false, 'Valvet kan inte kopplas här.'); return; }
      if (!subtle()) { done(false, 'TV:ns webbläsare saknar kryptering. Skicka valvet för hand i stället (Skicka valvet hit).'); return; }
      if (!c || !/^[a-f0-9]{32}$/.test(c.id || '') || !/^[a-f0-9]{64}$/.test(c.key || '') || !/^[a-f0-9]{64}$/.test(c.token || '')) { done(false, 'Fel valvuppgifter.'); return; }
      var had = cfg();
      write(KEY, {id: c.id, key: c.key, token: c.token, url: c.url || ''});
      write(SIST, null);
      if (!had || had.id !== c.id) write(SNAP, null);   // ett annat valv: valvet vinner första gången
      sync(true).then(function (st) {
        if (!st.ok) { done(false, 'Valvet är kopplat, men synken gick inte: ' + (st.error || 'okänt fel') + '.'); return; }
        schedule();
        done(true, 'Valvet är kopplat. ' + st.applied + ' från valvet, ' + st.sent + ' till valvet.');
      });
    },
    on: function () { return !!cfg(); },
    sync: sync,
    status: function () { var c = cfg(); return c ? {on: true, at: c.at || 0, err: c.err || ''} : {on: false}; }
  };
})();
