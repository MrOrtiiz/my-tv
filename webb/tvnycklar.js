/*
 * Nycklarna på TV:arna, sedda från webben. O.R.T.I. Connect (phone/) hämtar en TV:s inställningar
 * (System → Samma inställningar → Hämta från …: getprefs i tv/search.js och kontor/search.js) och sparar dem i
 * webbläsaren som fmtv.snap – samma ställe som My TV, eftersom Connect är inbyggd. Här visas vilka nycklar och länkar
 * TV:n har (bara om de finns, aldrig själva nycklarna), och de kan tas över till webben (och valvet) med en knapp.
 * Varje TV som hämtats minns (webb.tvnycklar: namn, tid och vilka som finns – inga värden).
 */
var TvNycklar = (function () {
  'use strict';
  var LS = window.localStorage, JP = 'webb.jobbet:fmtv.prefs', SEEN = 'webb.tvnycklar';
  // Connects nycklar (orti.connect, fmtv.snap) läses utan shim.js förled (mobilvyn har shim.js i sidan).
  function rawGet(k) { return window.WEBB_raw ? window.WEBB_raw.get(k) : LS.getItem(k); }
  function read(k, d) { try { var v = JSON.parse(rawGet(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function filled(v) { return v !== undefined && v !== null && v !== '' && !(typeof v === 'object' && !Object.keys(v).length); }

  // [etikett, värdet i snapshoten, var det hamnar på webben]
  var FIELDS = [
    ['IPTV-länk', function (s) { return s.prefs.iptv; }, 'iptv'],
    ['TMDB', function (s) { return s.prefs.tmdbKey; }, 'tmdb'],
    ['Claude', function (s) { return s.claude; }, 'claude'],
    ['Plex', function (s) { return s.plex; }, 'plex'],
    ['Stremio', function (s) { return s.stremio; }, 'stremio'],
    ['TomTom', function (s) { return s.prefs.tomtomKey; }, 'jobb:tomtomKey'],
    ['Kalenderlänk', function (s) { return s.prefs['kal.url']; }, 'jobb:kal.url'],
    ['Azure-rösten', function (s) { return s.prefs['orti.azureKey']; }, 'jobb:orti.azureKey'],
    ['Fish-rösten', function (s) { return s.prefs['orti.fishKey'] || s.prefs['orti.fishServer']; }, '']
  ];
  var JOBB_EXTRA = ['kal.on', 'orti.fishServer', 'orti.azureRegion', 'orti.azureVoice', 'orti.azureVoiceEn', 'orti.engine', 'orti.fishKey', 'orti.fishVoice', 'orti.fishModel'];

  /** Den senast hämtade TV:n från Connect: {name, at, s} eller null. */
  function latest() {
    var snap = read('fmtv.snap', null);
    if (!snap || !snap.s || snap.s.v !== 1 || !snap.s.prefs) return null;
    return {name: snap.s.from || 'TV:n', at: snap.s.at || 0, s: snap.s};
  }

  function host(v) { var m = /^https?:\/\/([^\/?#@]+@)?([^\/?#:]+)/i.exec(String(v || '')); return m ? m[2] : 'inlagd'; }
  /** [{label, have, hint}] för en snapshot (hint: värd för länkar, aldrig nyckeln). */
  function items(s) {
    return FIELDS.map(function (f) {
      var v = f[1](s), have = filled(v);
      return {label: f[0], have: have, hint: have && /länk/i.test(f[0]) ? host(v) : ''};
    });
  }

  /** Kommer ihåg vilka nycklar en TV har (utan värden), så att listan visar alla TV:ar som hämtats. */
  function remember(t) {
    if (!t) return;
    var seen = read(SEEN, {});
    seen[t.name] = {at: t.at, items: items(t.s).map(function (i) { return [i.label, i.have, i.hint]; })};
    write(SEEN, seen);
  }
  function all() {
    var seen = read(SEEN, {}), t = latest();
    if (t && (!seen[t.name] || seen[t.name].at < t.at)) { remember(t); seen = read(SEEN, {}); }
    return Object.keys(seen).map(function (n) { return {name: n, at: seen[n].at, items: seen[n].items}; })
      .sort(function (a, b) { return b.at - a.at; });
  }

  /** Tar över det TV:n har till webben (fyller i och ersätter; tar aldrig bort något som saknas på TV:n). */
  function take(t) {
    var s = t.s, d = read('webb.delat', {}), j = read(JP, {}) || {}, n = 0;
    FIELDS.forEach(function (f) {
      var v = f[1](s);
      if (!filled(v)) return;
      if (f[2].indexOf('jobb:') === 0) j[f[2].slice(5)] = v;
      else if (f[2]) d[f[2]] = v;
      n++;
    });
    JOBB_EXTRA.forEach(function (k) { if (filled(s.prefs[k])) j[k] = s.prefs[k]; });
    write('webb.delat', d);
    write(JP, j);
    if (filled(s.prefs.iptv)) write('webb.iptv:iptv.link', s.prefs.iptv);
    return n;
  }

  function ago(at) {
    if (!at) return '';
    var m = Math.round((Date.now() - at) / 60000);
    if (m < 2) return 'nyss';
    if (m < 60) return m + ' min sedan';
    var d = new Date(at);
    return d.toLocaleString('sv-SE', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
  }

  /** Lyssnar på när Connect sparar en ny hämtning (storage-händelsen kommer från ramen). */
  function listen(cb) {
    window.addEventListener('storage', function (e) { if (e.key === 'fmtv.snap') { var t = latest(); remember(t); cb(t); } });
  }


  // MARK: - Hämta från alla TV:ar med en knapp (samma väg som Connect: getprefs till TV:n, svaret på <ämne>-ph)

  var RELAY = 'https://orti-relay.ynafcop90.workers.dev/', BACKUP = 'https://ntfy.sh/';
  var got = {};   // namn → senaste snapshot med värden (bara i minnet, för "Använd i webben")

  /** TV:arna som är kopplade i den här webbläsarens Connect: [{name, s, rl}]. */
  function paired() {
    var c = read('orti.connect', null);
    // Webbens egna flikar ("My TV Hemma (webb)") är inga TV:ar att hämta från.
    return (c && c.devices || []).filter(function (d) { return d && d.s && !/\(webb\)\s*$/.test(d.name || ''); })
      .map(function (d) { return {name: d.name || 'TV', s: d.s, rl: d.rl || ''}; });
  }

  /** Frågar en TV (Free My TV måste vara öppen där); done(snapshot eller null) inom 12 sekunder. */
  function ask(d, done) {
    var relays = [d.rl || RELAY].concat([RELAY, BACKUP]).filter(function (r, i, a) { return r && a.indexOf(r) === i; });
    var es = [], parts = {}, over = false;
    function end(snap) {
      if (over) return;
      over = true;
      es.forEach(function (x) { try { x.close(); } catch (e) {} });
      done(snap);
    }
    function join(o) {
      if (!o.id || !(o.n > 0) || o.n > 20) return null;
      var p = parts[o.id] || (parts[o.id] = []);
      p[o.i] = String(o.d || '');
      for (var i = 0; i < o.n; i++) if (p[i] === undefined) return null;
      try { return JSON.parse(p.join('')); } catch (e) { return null; }
    }
    relays.forEach(function (rl) {
      var x;
      try { x = new EventSource(rl + d.s + '-ph/sse'); } catch (e) { return; }
      es.push(x);
      x.onopen = function () {
        fetch(rl + d.s + '-tv?cache=no', {method: 'POST', body: JSON.stringify({t: 'getprefs'}), cache: 'no-store', referrerPolicy: 'no-referrer'}).catch(function () {});
      };
      x.onmessage = function (e) {
        var m, o;
        try { m = JSON.parse(e.data); o = JSON.parse(m.message); } catch (er) { return; }
        if (o && o.t === 'part') o = join(o);
        if (o && o.t === 'prefs' && o.s && o.s.v === 1 && o.s.prefs) end(o.s);
      };
    });
    setTimeout(function () { end(null); }, 12000);
  }

  /** Frågar alla kopplade TV:ar samtidigt. progress(namn, ok) för varje; done({frågade, svarade}). */
  function fetchAll(progress, done) {
    var list = paired(), left = list.length, ok = 0;
    if (!left) { done({asked: 0, answered: 0}); return; }
    list.forEach(function (d) {
      ask(d, function (snap) {
        if (snap) {
          var t = {name: d.name, at: snap.at || Date.now(), s: snap};
          got[d.name] = t;
          remember(t);
          ok++;
        }
        if (progress) progress(d.name, !!snap);
        if (!--left) done({asked: list.length, answered: ok});
      });
    });
  }

  /** Den senaste hämtningen med värden för en TV (från knappen här eller från Connect), eller null. */
  function withValues(name) {
    if (got[name]) return got[name];
    var l = latest();
    return l && l.name === name ? l : null;
  }

  return {paired: paired, fetchAll: fetchAll, withValues: withValues, latest: latest, all: all, take: take, items: items, ago: ago, listen: listen,
    // Connect öppnad på System-fliken, där "Samma inställningar på alla TV:ar → Hämta från …" finns.
    connectHash: '#tab=system'};
})();
