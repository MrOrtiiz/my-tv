/*
 * O.R.T.I. Connect och webben (index.html och mobil.html, före valv.js).
 *
 *  - Webben är alltid kopplad: My TV på webben (flikarna Hemma = tv/ och Jobbet = kontor/) har samma sökämne och
 *    fjärrämne i alla webbläsare (de ligger i valvet, webb.topics), och står alltid som enheter i Connect:
 *    "ORTI HOME WEBB" i gruppen Hemma och "ORTI COMMAND WEBB" i gruppen Jobbet (namnen från data/orti-enheter.js;
 *    tidigare "My TV Hemma (webb)" och "My TV Jobbet (webb)"). Den webbläsare som har My TV
 *    öppen svarar, var den än är; ingen QR-kod behövs.
 *  - Enhetsnamnen: tidigare namn i Connects lista byts till O.R.T.I.:s namn när listan läses (OrtiEnheter.migrera);
 *    id, ämnen och grupp ligger kvar.
 *  - Connect kommer ihåg TV:arna: de som kopplats i Connect (Hemma och Jobbet, inte kompisens projektor och inte
 *    webben själv) följer med valvet (connect.tvs) till alla webbläsare som är inloggade, så att samma TV:ar finns
 *    att välja i Connect överallt. Vilken som används väljs i Connect (TV-väljaren överst), per enhet.
 *
 * Connects lagring (orti.connect, phone/connect.js: Store) läses och skrivs rått: mobilvyn har shim.js, som annars
 * lägger ett förled på nycklarna. Bara webben; phone/ ändras inte.
 */
var ConnectWebb = (function () {
  'use strict';

  var CK = 'orti.connect';
  var E = window.OrtiEnheter || null;
  function webbNamn(f, reserv) { try { return E && E.byWebb(f) ? E.byWebb(f).namn : reserv; } catch (e) { return reserv; } }
  var FLIK = {
    hemma: {grp: 'hemma', namn: webbNamn('hemma', 'ORTI HOME WEBB'), forr: 'My TV Hemma (webb)'},
    jobbet: {grp: 'kontor', namn: webbNamn('jobbet', 'ORTI COMMAND WEBB'), forr: 'My TV Jobbet (webb)'}
  };
  var ST = /^fmtv-[A-Za-z0-9]{10,}$/, RT = /^fmtv-r-[A-Za-z0-9]{24}$/;   // som phone/connect.js

  function rawGet(k) { try { return window.WEBB_raw ? WEBB_raw.get(k) : localStorage.getItem(k); } catch (e) { return null; } }
  function rawSet(k, v) { try { if (window.WEBB_raw) WEBB_raw.set(k, v); else localStorage.setItem(k, v); } catch (e) {} }
  function read(k, d) { try { var v = JSON.parse(rawGet(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function write(k, v) { rawSet(k, JSON.stringify(v)); }
  function rid(n) {   // som tv/search.js och tv/koppla.js
    var abc = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', out = '', b = new Uint8Array(n);
    crypto.getRandomValues(b);
    for (var i = 0; i < n; i++) out += abc.charAt(b[i] % abc.length);
    return out;
  }

  // MARK: - Webbens ämnen (flikarnas fmtv.search och fmtv.remote, med flikens förled)

  function topicOf(flik, store) { var o = read('webb.' + flik + ':' + store, {}) || {}; return o.topic || ''; }
  function setTopicOf(flik, store, t) {
    var k = 'webb.' + flik + ':' + store, o = read(k, {}) || {};
    if (o.topic === t) return false;
    o.topic = t;
    write(k, o);
    return true;
  }
  /** {hemma: {s, r}, jobbet: {s, r}}; skapar de som saknas, så att flikarna lyssnar från start. */
  function topics() {
    var out = {};
    Object.keys(FLIK).forEach(function (f) {
      var s = topicOf(f, 'fmtv.search'), r = topicOf(f, 'fmtv.remote');
      if (!ST.test(s)) { s = 'fmtv-' + rid(24); setTopicOf(f, 'fmtv.search', s); }
      if (!RT.test(r)) { r = 'fmtv-r-' + rid(24); setTopicOf(f, 'fmtv.remote', r); }
      out[f] = {s: s, r: r};
    });
    return out;
  }
  /** Valvets ämnen in i flikarna; svarar true om något byttes (då behöver flikarna laddas om). */
  function setTopics(t) {
    var changed = false;
    Object.keys(FLIK).forEach(function (f) {
      var x = t && t[f];
      if (!x) return;
      if (ST.test(x.s || '') && setTopicOf(f, 'fmtv.search', x.s)) changed = true;
      if (RT.test(x.r || '') && setTopicOf(f, 'fmtv.remote', x.r)) changed = true;
    });
    if (changed) devices();
    return changed;
  }

  // MARK: - Connects lista

  function store() {
    var S = read(CK, null);
    if (!S || S.v !== 1) S = {v: 1, devices: [], current: '', def: '', prefs: {}, saved: {}, migrated: false};
    if (!Array.isArray(S.devices)) S.devices = [];
    // Tidigare enhetsnamn → O.R.T.I.:s namn (data/orti-enheter.js), sparas direkt; inget annat i posten ändras.
    try { if (E && E.migrera(S.devices).length) write(CK, S); } catch (e) {}
    return S;
  }
  function isWeb(d) {
    if (!d) return false;
    if (E && E.isWebb) return E.isWebb(d);
    return !!(d.webb || /\(webb\)\s*$/.test(d.name || '') || d.name === FLIK.hemma.namn || d.name === FLIK.jobbet.namn);
  }
  function make(o) {
    return {id: 'd' + rid(10), name: o.name, own: true, grp: o.grp || '', grpOwn: !!o.grp, fav: false, s: o.s || '', r: o.r || '',
      model: '', platform: o.platform || '', added: Date.now(), last: {s: 0, r: 0}, caps: {}};
  }

  /** Webbens två enheter i Connect, med webbens ämnen; svarar true om listan ändrades. */
  function devices() {
    var S = store(), t = topics(), changed = false;
    Object.keys(FLIK).forEach(function (f) {
      var F = FLIK[f], x = t[f], d = null, i;
      for (i = 0; i < S.devices.length && !d; i++) if (S.devices[i].webb === f) d = S.devices[i];
      for (i = 0; i < S.devices.length && !d; i++) if (S.devices[i].name === F.namn || S.devices[i].name === F.forr) d = S.devices[i];
      for (i = 0; i < S.devices.length && !d; i++) if (S.devices[i].s === x.s || S.devices[i].r === x.r) d = S.devices[i];
      if (!d) { d = make({name: F.namn, grp: F.grp, s: x.s, r: x.r, platform: 'web'}); S.devices.push(d); changed = true; }
      var want = {webb: f, s: x.s, r: x.r, grp: F.grp, grpOwn: true};
      Object.keys(want).forEach(function (k) { if (d[k] !== want[k]) { d[k] = want[k]; changed = true; } });
      if (d.name !== F.namn) { d.name = F.namn; changed = true; }   // flikens namn gäller alltid (data/orti-enheter.js)
      // Samma ämnen två gånger (en gammal koppling av fliken): den går upp i webbens enhet.
      S.devices = S.devices.filter(function (o) {
        if (o === d || !(o.s && o.s === x.s || o.r && o.r === x.r)) return true;
        if (S.current === o.id) S.current = d.id;
        if (S.def === o.id) S.def = d.id;
        changed = true;
        return false;
      });
    });
    if (!S.current && S.devices.length) { S.current = S.devices[0].id; changed = true; }
    if (changed) write(CK, S);
    return changed;
  }

  /** TV:arna att minnas i valvet: Hemma, Jobbet och de utan grupp; inte webben själv och inte kompisens projektor. */
  function tvs() {
    return store().devices.filter(function (d) { return (d.s || d.r) && !isWeb(d) && d.grp !== 'kompis'; })
      .map(function (d) { var o = {n: String(d.name || 'TV').slice(0, 40), g: d.grp || ''}; if (d.s) o.s = d.s; if (d.r) o.r = d.r; return o; })
      .sort(function (a, b) { return (a.s || a.r) < (b.s || b.r) ? -1 : 1; });
  }
  function idOf(x) { return x.s || x.r; }

  /** Trevägs: lokalt, valvet och förra synken. Kopplad på ett ställe = kopplad överallt; borttagen = borta överallt. */
  function mergeTvs(local, remote, snap) {
    // Valvet utan listan (en äldre My TV som inte känner till den har skrivit): inget borttaget, det här gäller.
    if (!Array.isArray(remote)) return (local || []).slice();
    var L = {}, R = {}, Sn = {}, out = [], seen = {};
    (local || []).forEach(function (x) { L[idOf(x)] = x; });
    (remote || []).forEach(function (x) { R[idOf(x)] = x; });
    (snap || []).forEach(function (x) { Sn[idOf(x)] = x; });
    [local || [], remote || []].forEach(function (list) {
      list.forEach(function (x) {
        var k = idOf(x);
        if (seen[k]) return;
        seen[k] = 1;
        var inL = !!L[k], inR = !!R[k], inS = !!Sn[k];
        if ((inL && inR) || (inL && !inS) || (inR && !inS)) out.push(L[k] || R[k]);
      });
    });
    return out.sort(function (a, b) { return idOf(a) < idOf(b) ? -1 : 1; });
  }

  /** Valvets TV:ar in i Connect: de som saknas läggs till, de som tagits bort någon annanstans tas bort här. */
  function applyTvs(list) {
    if (!Array.isArray(list)) return false;
    var S = store(), changed = false, want = {};
    list.forEach(function (x) { want[idOf(x)] = x; });
    S.devices = S.devices.filter(function (d) {
      if (isWeb(d) || d.grp === 'kompis' || !(d.s || d.r)) return true;
      if (want[d.s] || want[d.r]) return true;
      if (S.current === d.id) S.current = '';
      if (S.def === d.id) S.def = '';
      changed = true;
      return false;
    });
    list.forEach(function (x) {
      var d = null;
      for (var i = 0; i < S.devices.length && !d; i++) { var o = S.devices[i]; if ((x.s && o.s === x.s) || (x.r && o.r === x.r)) d = o; }
      if (!d) { S.devices.push(make({name: x.n || 'TV', grp: x.g, s: x.s, r: x.r})); changed = true; return; }
      if (x.s && !d.s) { d.s = x.s; changed = true; }
      if (x.r && !d.r) { d.r = x.r; changed = true; }
    });
    if (!S.current && S.devices.length) S.current = S.devices[0].id;
    if (changed) write(CK, S);
    return changed;
  }

  // MARK: - TV:arna anmäler sig själva (tv/search.js och kontor/search.js: announce)
  //
  // Hushållets hemliga kanal fmtv-hus-<24 tecken> ligger i valvet (connect.hus). My TV lär TV:arna den ({t: 'hus'} på
  // deras sökkanal, sparat i reläet så att en avstängd TV får den när den startar), och TV:arna anmäler sig sedan där
  // med sina ämnen. Här lyssnar webben: en ny TV läggs till i Connect, en TV med nya ämnen får dem, och den som hörts
  // av nyss räknas som på (webb.connect.sedd). Webbens egna flikar anmäler sig också, så att mobilen vet att de är på.

  var HUS = /^fmtv-hus-[A-Za-z0-9]{24}$/, RELAYS = ['https://orti-relay.ynafcop90.workers.dev/', 'https://ntfy.sh/'];
  var ON = 10 * 60000;   // hörd av inom tio minuter = på
  function mine() { return read('webb.connect', {}) || {}; }
  function hus() {
    var m = mine();
    if (!HUS.test(m.hus || '')) { m.hus = 'fmtv-hus-' + rid(24); write('webb.connect', m); }
    Object.keys(FLIK).forEach(function (f) { if (rawGet('webb.' + f + ':fmtv.hus') !== m.hus) rawSet('webb.' + f + ':fmtv.hus', m.hus); });
    return m.hus;
  }
  function setHus(h) {
    if (!HUS.test(h || '')) return false;
    var m = mine();
    if (m.hus === h) return false;
    m.hus = h; m.lart = {};   // ny kanal: TV:arna behöver lära sig den igen
    write('webb.connect', m);
    hus();
    return true;
  }
  function seen() { return read('webb.connect.sedd', {}) || {}; }
  function active(d) { var t = seen(), a = Math.max(t[d.s] || 0, t[d.r] || 0); return Date.now() - a < ON ? a : 0; }

  /** En anmälan från en TV: läggs till eller får nya ämnen; svarar 'ny', 'byt' eller ''. */
  function found(x) {
    if (!x || x.t !== 'here' || !ST.test(x.s || '') || (x.r && !RT.test(x.r))) return '';
    if (x.g !== 'hemma' && x.g !== 'kontor') return '';
    var S = store(), what = '', d = null, i, name = String(x.n || 'TV').slice(0, 40);
    for (i = 0; i < S.devices.length && !d; i++) if (S.devices[i].s === x.s || (x.r && S.devices[i].r === x.r)) d = S.devices[i];
    if (!d) for (i = 0; i < S.devices.length && !d; i++) {
      var o = S.devices[i];   // samma TV med nya ämnen (kopplad om): samma namn och grupp, inte webben
      if (!isWeb(o) && o.grp === x.g && o.name === name && !(o.s && seen()[o.s] > Date.now() - ON)) d = o;
    }
    if (!d) { S.devices.push(make({name: name, grp: x.g, s: x.s, r: x.r, platform: String(x.p || '').slice(0, 20)})); what = 'ny'; }
    else if (d.s !== x.s || (x.r && d.r !== x.r)) { d.s = x.s; if (x.r) d.r = x.r; what = 'byt'; }
    if (what) write(CK, S);
    var t = seen();
    t[x.s] = Date.now(); if (x.r) t[x.r] = Date.now();
    write('webb.connect.sedd', t);
    return what;
  }

  var husEs = [], husCb = null;
  /** Lyssnar på anmälningarna (de senaste 15 minuterna först); cb(vad) när Connects lista ändrades. */
  function listen(cb) {
    husCb = cb || husCb;
    husEs.forEach(function (x) { try { x.close(); } catch (e) {} });
    husEs = [];
    if (!window.EventSource) return;
    var h = hus();
    husEs = RELAYS.map(function (rl) {
      var x = new EventSource(rl + h + '-ann/sse?since=15m');
      x.onmessage = function (e) {
        var m = null, o = null;
        try { m = JSON.parse(e.data); o = JSON.parse(m.message); } catch (y) { return; }
        if (!m || m.event !== 'message') return;
        var what = found(o);
        if (what && husCb) husCb(what, o);
      };
      return x;
    });
    teach();
    // En TV som just kopplats i Connect får kanalen inom en minut.
    clearInterval(listen.t);
    listen.t = setInterval(teach, 60000);
  }

  /** Lär TV:arna i Connect kanalen (en gång per dygn och TV), sparat i reläet tills TV:n startar. */
  function teach() {
    var h = hus(), m = mine(), lart = m.lart || {}, now = Date.now(), any = false;
    store().devices.forEach(function (d) {
      if (isWeb(d) || d.grp === 'kompis' || !ST.test(d.s || '')) return;
      if (lart[d.s] && now - lart[d.s] < 86400000) return;
      lart[d.s] = now; any = true;
      var body = JSON.stringify({t: 'hus', h: h});
      RELAYS.forEach(function (rl) { fetch(rl + d.s + '-tv', {method: 'POST', body: body, cache: 'no-store', referrerPolicy: 'no-referrer'}).catch(function () {}); });
    });
    if (any) { m.lart = lart; write('webb.connect', m); }
  }

  /** Väljer enheten i Connect: webbens flik (TV-vyn), annars den som är på. Svarar true om valet ändrades. */
  function select(flik) {
    var S = store(), d = null, i;
    if (flik) for (i = 0; i < S.devices.length && !d; i++) if (S.devices[i].webb === flik) d = S.devices[i];
    if (!flik) {
      var cur = null;
      for (i = 0; i < S.devices.length && !cur; i++) if (S.devices[i].id === S.current) cur = S.devices[i];
      if (cur && active(cur)) return false;
      var best = 0;
      S.devices.forEach(function (o) { var a = active(o); if (a > best) { best = a; d = o; } });
    }
    if (!d || S.current === d.id) return false;
    S.current = d.id;
    write(CK, S);
    return true;
  }

  return {topics: topics, setTopics: setTopics, devices: devices, tvs: tvs, mergeTvs: mergeTvs, applyTvs: applyTvs,
    hus: hus, setHus: setHus, listen: listen, found: found, select: select, active: active, teach: teach,
    /** Vid start: webbens ämnen finns och webben står i Connect. */
    ensure: function () { try { hus(); return devices(); } catch (e) { return false; } }};
})();
