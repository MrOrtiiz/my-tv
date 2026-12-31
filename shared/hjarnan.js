/*
 * Hjärnan på TV:arna (Core del 2, steg 2, 2026-12-26): en TV hämtar sina nycklar från hjärnan på Mac minin hemma
 * (dörren i hemmanätet, orti-core/src/porten.js) i stället för från valvet. Först bara projektorn, i ungefär en vecka.
 *
 *   koppla   En gång per TV, från Valvet och kopplingar → TV:arna → Koppla hjärnan: webben skickar paketet som
 *            orti-core/drift/koppla-tv.sh lade i urklippet på Mac minin ({url, biljett, nycklar}) över O.R.T.I.-reläet
 *            ({t: 'hjarnan'}, search.js). Sparas bara på TV:n (fmtv.hjarnan). Adressen och biljetten står aldrig i repot.
 *   hämta    När appen startar och var 6:e timme: GET <url>/nyckel/<namn> med biljetten (Authorization: Bearer).
 *            Bara nycklar i MAP och i paketets lista. Det som skiljer sig från TV:n sparas (apply), annars händer inget.
 *   reserv   Valvet (shared/valvtv.js) ligger kvar som förut. Svarar inte hjärnan har TV:n kvar sina nycklar från valvet.
 *            Säger hjärnan nej (401/403) slutar TV:n fråga tills den kopplas igen, så att den inte spärras av dörren.
 *
 *   filer    Paddans paket har inga nycklar utan filrätten 'hemmet' (lägenhetens bilder och ritning): tv/hemmet.js använder den.
 *
 * Hjarnan.init({enabled(): bool, local(): {prefs}, apply({p}), note(text)}), Hjarnan.connect(c, done), Hjarnan.on(),
 * Hjarnan.fetch(force), Hjarnan.status(). ES5.
 */
var Hjarnan = (function () {
  'use strict';

  var KEY = 'fmtv.hjarnan';
  // Hjärnans namn → var nyckeln bor på TV:n (fmtv.prefs). Samma namn som i valvet (shared/valvtv.js).
  var MAP = {tmdb: 'tmdbKey', iptv: 'iptv'};
  var NAMN = /^[a-z0-9][a-z0-9._-]{0,63}$/, BILJETT = /^oc_[A-Za-z0-9_-]{16,}$/;
  var URL_OK = /^http:\/\/(192\.168\.[0-9]{1,3}\.[0-9]{1,3}|10\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}|127\.0\.0\.1|localhost):[0-9]{2,5}$|^https:\/\/[a-z0-9.-]+$/;
  var hooks = null, busy = false, timer = 0, lastAt = 0;

  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function valid(c) {
    if (!c || typeof c !== 'object' || !URL_OK.test(String(c.url || '')) || !BILJETT.test(String(c.biljett || ''))) return false;
    if (Object.prototype.toString.call(c.nycklar) !== '[object Array]') return false;
    if (c.filer !== undefined && (Object.prototype.toString.call(c.filer) !== '[object Array]' || c.filer.length !== 1 || c.filer[0] !== 'hemmet')) return false;
    if (!c.nycklar.length && !c.filer) return false;
    for (var i = 0; i < c.nycklar.length; i++) if (!NAMN.test(String(c.nycklar[i])) || !MAP.hasOwnProperty(c.nycklar[i])) return false;
    return true;
  }
  function cfg() { var c = read(KEY, null); return valid(c) ? c : null; }
  function enabled() { try { return !!(hooks && hooks.enabled && hooks.enabled()); } catch (e) { return false; } }

  /** En nyckel: resolve({status, varde}). Nätfel och tidsgräns: resolve({status: 0}). */
  function get(c, namn) {
    return new Promise(function (resolve) {
      var x = new XMLHttpRequest();
      try {
        x.open('GET', c.url + '/nyckel/' + namn, true);
        x.setRequestHeader('Authorization', 'Bearer ' + c.biljett);
      } catch (e) { resolve({status: 0}); return; }
      x.timeout = 8000;
      x.onload = function () {
        var j = null;
        try { j = JSON.parse(x.responseText); } catch (e) { j = null; }
        resolve({status: x.status, varde: j && j.namn === namn && typeof j.varde === 'string' ? j.varde : undefined});
      };
      x.onerror = x.ontimeout = function () { resolve({status: 0}); };
      try { x.send(null); } catch (e) { resolve({status: 0}); }
    });
  }

  function mark(c, patch) {
    var c2 = cfg();
    if (!c2 || c2.biljett !== c.biljett) return;
    for (var k in patch) if (patch.hasOwnProperty(k)) c2[k] = patch[k];
    write(KEY, c2);
  }

  /** En hämtning: {ok, applied: antal ändrade} eller {ok: false, error, off?}. */
  function fetch(force) {
    var c = cfg();
    if (!c || !hooks || !enabled()) return Promise.resolve({ok: false, off: true});
    if (c.av) return Promise.resolve({ok: false, off: true, error: c.err || 'hjärnan sa nej'});
    if (busy) return Promise.resolve({ok: false, busy: true});
    if (!force && Date.now() - lastAt < 300000) return Promise.resolve({ok: true, skipped: true});
    busy = true;
    lastAt = Date.now();
    var local = (hooks.local && hooks.local()) || {}, down = {p: {}}, n = 0, i = 0, nekad = false, natfel = false;
    function next() {
      if (i >= c.nycklar.length) return Promise.resolve();
      var namn = c.nycklar[i++];
      return get(c, namn).then(function (r) {
        if (r.status === 401 || r.status === 403 || r.status === 429) { nekad = r.status; return; }   // sluta fråga direkt
        if (r.status === 200 && r.varde) {
          var p = MAP[namn];
          if (local[p] !== r.varde) { down.p[p] = r.varde; n++; }
        } else natfel = true;
        return next();
      });
    }
    return next().then(function () {
      busy = false;
      if (nekad) {
        var e = nekad === 429 ? 'för många försök, provar igen senare' : 'hjärnan känner inte igen biljetten – koppla hjärnan igen';
        mark(c, nekad === 429 ? {err: e} : {av: true, err: e});
        return {ok: false, error: e, off: nekad !== 429};
      }
      if (n) hooks.apply(down);
      mark(c, {at: Date.now(), err: natfel ? 'når inte hjärnan, använder valvet' : ''});
      return natfel && !n ? {ok: false, error: 'når inte hjärnan, använder valvet'} : {ok: true, applied: n};
    });
  }

  function schedule() {
    clearInterval(timer);
    if (!cfg() || !enabled()) return;
    timer = setInterval(function () { if (!document.hidden) fetch(false); }, 21600000);
  }

  return {
    /** search.js: vilken TV som får använda hjärnan och hur dess nycklar läses och sparas. */
    init: function (h) {
      hooks = h;
      if (!cfg()) return;
      // Vilken TV det är (modellen) vet search.js först en stund efter starten, så frågan ställs efter 8 sekunder.
      setTimeout(function () { if (enabled()) { fetch(true); schedule(); } }, 8000);
    },
    /** Från webben (Valvet och kopplingar → TV:arna → Koppla hjärnan): sparar och hämtar direkt. done(ok, text). */
    connect: function (c, done) {
      done = done || function () {};
      if (!hooks || !enabled()) { done(false, 'Den här TV:n ska inte hämta från hjärnan än (bara projektorn och Paddan).'); return; }
      if (!valid(c)) { done(false, 'Paketet från Mac minin ser fel ut. Kör kopplingen där igen.'); return; }
      var ny = {url: c.url, biljett: c.biljett, nycklar: c.nycklar.slice(0, 8)};
      if (c.filer) ny.filer = ['hemmet'];
      write(KEY, ny);
      lastAt = 0;
      if (c.filer && !c.nycklar.length) {   // Paddan: bara lägenhetens filer
        if (!window.Hemmet) { done(true, 'Hjärnan är kopplad. Lägenheten hämtas därifrån nästa gång den visas.'); return; }
        Hemmet.prova(function (ok, varfor) { done(ok, ok ? 'Hjärnan är kopplad. Lägenhetens bilder hämtas nu från Mac minin.' : 'Kopplingen sparades, men: ' + varfor + '.'); });
        return;
      }
      fetch(true).then(function (st) {
        if (!st.ok) { done(false, 'Hjärnan är kopplad, men hämtningen gick inte: ' + (st.error || 'okänt fel') + '. Valvet används så länge.'); return; }
        schedule();
        done(true, 'Hjärnan är kopplad. ' + st.applied + ' nycklar ändrades (resten var redan samma).');
      });
    },
    /** Tar bort kopplingen (TV:n använder bara valvet igen). */
    off: function () { write(KEY, null); clearInterval(timer); },
    on: function () { return !!cfg() && enabled(); },
    fetch: fetch,
    /** För mobilen och testet: aldrig biljetten. */
    status: function () { var c = cfg(); return c ? {on: enabled(), av: !!c.av, at: c.at || 0, err: c.err || '', nycklar: c.nycklar} : {on: false}; }
  };
})();
