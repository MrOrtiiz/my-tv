/*
 * Nycklarna på TV:arna, sedda från webben. O.R.T.I. Connect (phone/) hämtar en TV:s inställningar
 * (System → Samma inställningar → Hämta från …: getprefs i tv/search.js och kontor/search.js) och sparar dem i
 * webbläsaren som fmtv.snap – samma ställe som My TV, eftersom Connect är inbyggd. Här visas vilka nycklar och länkar
 * TV:n har (bara om de finns, aldrig själva nycklarna), och de kan tas över till webben (och valvet) med en knapp.
 * Varje TV som hämtats minns (webb.tvnycklar: namn, tid och vilka som finns – inga värden).
 */
var TvNycklar = (function () {
  'use strict';
  var LS = window.localStorage, JP = 'webb.jobbet:fmtv.prefs', HP = 'webb.hemma:fmtv.prefs', SEEN = 'webb.tvnycklar';
  // Kalendern hör till TV:n den kommer från: jobbets TV (Kontor på stickan) → fliken Jobbet, TV:arna hemma → Hemma.
  var KAL = ['kal.url', 'kal.on'];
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
    ['Årshjulslänk', function (s) { return s.prefs['hul.url']; }, 'jobb:hul.url'],
    ['Fish-rösten', function (s) { return s.prefs['orti.fishKey'] || s.prefs['orti.fishServer']; }, ''],
    // Mission Control: stickans ämne (kontor/search.js snapshot().rem, sedan 2026-12-03) → webbens Jobbet och valvet
    ['Mission Control-ämne', function (s) { return s.rem; }, 'rem'],
    // Home Assistant (TV:arna hemma och Paddan, hass.url och hass.token): till valvets egen kopia (webb.valv.hass, valv.js)
    ['Home Assistant', function (s) { return s.prefs['hass.url'] && s.prefs['hass.token'] ? s.prefs['hass.token'] : ''; }, 'hass']
  ];
  var JOBB_EXTRA = ['kal.on', 'orti.fishServer', 'orti.azureRegion', 'orti.azureVoice', 'orti.azureVoiceEn', 'orti.engine', 'orti.fishKey', 'orti.fishVoice', 'orti.fishModel'];

  /** Är det jobbets TV? Kontor på stickan är en Android-app och har Office-inställningarna; The Frame är Tizen. */
  function isOffice(s) {
    if (!s) return false;
    if (s.g === 'hemma') return false;   // Paddan är en Android-app men hör till Hemma (tv/search.js snapshot().g, 2026-12-08)
    if (/android/i.test(String(s.platform || ''))) return true;
    return Object.keys(s.prefs || {}).some(function (k) { return /^(office|hul)\./.test(k); });
  }
  /** En TV som bara finns i listan (namn, utan värden): jobbets om den sparats så, eller heter så. */
  function seenOffice(name, x) { return x && x.office !== undefined ? !!x.office : /kontor|jobb|office|stick|android/i.test(name || ''); }

  /** Den senast hämtade TV:n från Connect: {name, at, s} eller null. */
  function latest() {
    var snap = read('fmtv.snap', null);
    if (!snap || !snap.s || snap.s.v !== 1 || !snap.s.prefs) return null;
    return {name: snap.s.from || 'TV:n', at: snap.s.at || 0, s: snap.s};
  }

  function host(v) { var m = /^https?:\/\/([^\/?#@]+@)?([^\/?#:]+)/i.exec(String(v || '')); return m ? m[2] : 'inlagd'; }
  /** [{label, have, hint}] för en snapshot (hint: värd för länkar, aldrig nyckeln). */
  // Nycklar som bara hör till en grupp: jobbets visas inte för TV:arna hemma (och Paddan), HA inte för jobbets TV.
  var BARA_JOBB = ['TomTom', 'Azure-rösten', 'Årshjulslänk', 'Fish-rösten', 'Mission Control-ämne'], BARA_HEM = ['Home Assistant'];
  function hor(label, office) { return (office ? BARA_HEM : BARA_JOBB).indexOf(label) < 0; }
  function items(s) {
    var office = isOffice(s);
    return FIELDS.filter(function (f) { return hor(f[0], office); }).map(function (f) {
      var v = f[1](s), have = filled(v);
      return {label: f[0], have: have, hint: have && /länk/i.test(f[0]) ? host(v) : ''};
    });
  }

  /** Kommer ihåg vilka nycklar en TV har (utan värden), så att listan visar alla TV:ar som hämtats. */
  function remember(t) {
    if (!t) return;
    var seen = read(SEEN, {});
    // Paddan hette Abilias modellnamn ("TV alps KA107") innan den fick sitt eget namn: den gamla raden tas bort.
    if (t.name === 'Paddan') Object.keys(seen).forEach(function (n) { if (/KA107/i.test(n)) delete seen[n]; });
    seen[t.name] = {at: t.at, office: isOffice(t.s), items: items(t.s).map(function (i) { return [i.label + (i.label === 'Kalenderlänk' ? (isOffice(t.s) ? ' (Jobbet)' : ' (Hemma)') : ''), i.have, i.hint]; })};
    write(SEEN, seen);
  }
  function all() {
    var seen = read(SEEN, {}), t = latest();
    if (t && (!seen[t.name] || seen[t.name].at < t.at)) { remember(t); seen = read(SEEN, {}); }
    return Object.keys(seen).map(function (n) {
      // Äldre sparade rader kan ha alla nycklar: samma filter som items()
      var off = seenOffice(n, seen[n]);
      return {name: n, at: seen[n].at, items: (seen[n].items || []).filter(function (i) { return hor(i[0], off); })};
    })
      .sort(function (a, b) { return b.at - a.at; });
  }

  /** Tar över det TV:n har till webben (fyller i och ersätter; tar aldrig bort något som saknas på TV:n). */
  function take(t) {
    var s = t.s, d = read('webb.delat', {}), j = read(JP, {}) || {}, h = read(HP, {}) || {}, n = 0, office = isOffice(s);
    FIELDS.forEach(function (f) {
      var v = f[1](s);
      if (!filled(v)) return;
      if (f[2] === 'rem') { if (office && setRemTopic(v)) n++; return; }   // sparas i webbens Jobbet (REMK), valvet läser det där
      if (f[2] === 'hass') { if (!office) { write('webb.valv.hass', {'hass.url': s.prefs['hass.url'], 'hass.token': v}); n++; } return; }
      var k = f[2].indexOf('jobb:') === 0 ? f[2].slice(5) : '';
      if (k && KAL.indexOf(k) >= 0 && !office) h[k] = v;   // kalendern från en TV hemma är den privata
      else if (k) j[k] = v;
      else if (f[2]) d[f[2]] = v;
      n++;
    });
    JOBB_EXTRA.forEach(function (k) {
      if (!filled(s.prefs[k])) return;
      if (KAL.indexOf(k) >= 0 && !office) h[k] = s.prefs[k]; else j[k] = s.prefs[k];
    });
    write('webb.delat', d);
    write(JP, j);
    write(HP, h);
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

  // MARK: - En gång (2026-12-03): kalendern som hämtades från The Frame hamnade under Jobbet. Den är den privata, så
  // den flyttas till Hemma, om ingen TV på jobbet har hämtats med en kalender (då kan den inte komma därifrån).
  (function flytta() {
    var DONE = 'webb.tvnycklar.kalflytt';
    if (read(DONE, false)) return;
    var j = read(JP, {}) || {}, h = read(HP, {}) || {}, seen = read(SEEN, {}), home = false, office = false;
    Object.keys(seen).forEach(function (name) {
      var x = seen[name], kal = (x.items || []).some(function (i) { return /^Kalenderlänk/.test(i[0]) && i[1]; });
      if (!kal) return;
      if (seenOffice(name, x)) office = true; else home = true;
    });
    var snap = latest();
    if (snap && !isOffice(snap.s) && filled(snap.s.prefs['kal.url']) && snap.s.prefs['kal.url'] === j['kal.url']) { home = true; office = false; }
    if (filled(j['kal.url']) && home && !office) {
      KAL.forEach(function (k) { if (filled(j[k])) { if (!filled(h[k])) h[k] = j[k]; delete j[k]; } });
      write(JP, j);
      write(HP, h);
      // Det som visades under Jobbet var den privata kalendern: bort med den sparade kopian där.
      try { LS.removeItem('webb.jobbet:fmtv.kalender'); } catch (e) {}
    }
    write(DONE, true);
  })();

  // MARK: - Mission Control: påminnelserna från iPhonen kommer till stickans eget ämne (kontor/uppdrag.js,
  // fmtv.office.rem). Webbens Jobbet lyssnar på samma ämne när det är inlagt här (stickan visar adressen).
  var REMK = 'webb.jobbet:fmtv.office.rem';
  function remTopic() { var r = read(REMK, null); return r && r.satt && r.topic ? r.topic : ''; }
  /** Sparar ämnet ur det som klistrats in (hela adressen eller bara orti-rem-…); '' tar bort det. Svarar ämnet eller null. */
  function setRemTopic(text) {
    text = String(text || '').trim();
    if (!text) { var r0 = read(REMK, {}) || {}; if (r0.satt) write(REMK, {}); return ''; }
    var m = /(orti-rem-[a-z0-9]{6,32})/i.exec(text);
    if (!m) return null;
    var r = read(REMK, {}) || {};
    if (r.topic !== m[1].toLowerCase()) write(REMK, {topic: m[1].toLowerCase(), satt: true});
    return m[1].toLowerCase();
  }

  return {remTopic: remTopic, setRemTopic: setRemTopic, paired: paired, fetchAll: fetchAll, ask: ask, remember: remember, withValues: withValues, latest: latest, all: all, take: take, items: items, ago: ago, listen: listen,
    // Connect öppnad på System-fliken, där "Samma inställningar på alla TV:ar → Hämta från …" finns.
    connectHash: '#tab=system'};
})();
