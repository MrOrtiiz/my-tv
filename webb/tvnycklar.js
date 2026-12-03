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
  function read(k, d) { try { var v = JSON.parse(LS.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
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

  return {latest: latest, all: all, take: take, items: items, ago: ago, listen: listen,
    // Connect öppnad på System-fliken, där "Samma inställningar på alla TV:ar → Hämta från …" finns.
    connectHash: '#tab=system'};
})();
