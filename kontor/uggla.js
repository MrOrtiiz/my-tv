/*
 * Ugglan på jobbets TV (bara kontor/, Kontrollrum v5): kopplar komponenten i shared/uggla.js till appens riktiga
 * händelser (docs/uggla.md). Ändrar inget i kärnan: läser OrtiKarna (fem lägen, oförändrat kontrakt), Orti och Spotify.
 *
 *   Kärnans läge  → ugglans läge
 *   idle          → Redo (eller Klart / Musik nedan)
 *   listening     → Lyssnar   (mobilens mikrofon är på)
 *   thinking      → Tänker    (Claude svarar eller rösten skapas)
 *   speaking      → Pratar    (talet spelas faktiskt; energin = kärnans talnivå ur ljudet)
 *   error         → Fel upptäckt (rösten misslyckades; texten säger vad, kärnan går tillbaka efter 8 s)
 *   Klart         → OrtiUgglaLage.klart(text): ett uppdrag har bekräftats klart (uppdrag.js), bara när inget annat pågår
 *   Musik         → Spotify spelar faktiskt (mediasessionen). Banden ur Androids Visualizer när de går att läsa,
 *                   annars det dekorativa reservläget (texten säger det). Ingen extra mikrofon.
 *
 * Prioritet: fel, tal, lyssnar, tänker (kärnans egen ordning), sedan Klart, sedan Musik, sist Redo. Musiken döljer
 * aldrig något annat läge. Ugglan tonas fram när något händer och ned igen efter 4 s i Redo, och hålls borta när en
 * skärmsläckare, ett annat fönster eller en annan vy än v5 syns. ES5.
 */
var OrtiUgglaLage = (function () {
  'use strict';
  var view = null, timer = 0, cur = '', curText = '', klartAt = 0, klartUntil = 0, klartText = '', redoSince = 0;
  var BUSY = '.sheet.open, #search.on, #iptv.on, #hud.on, #saver.on, #ambient.on, #ortisaver.on, #cmdsaver.on, #dance.on, #rush.on, #trailer.on, #kodlas.on, #o-focus.on';
  var KLART_MS = 3000, KLART_WAIT = 15000, FADE_MS = 4000;

  function v5() { return /(^|\s)v5(\s|$)/.test(document.body.className); }
  function calm() { return typeof Prefs !== 'undefined' && Prefs.orti && Prefs.orti('calm', false) === true; }
  function cut(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  function ensure() {
    if (view || !window.OrtiUggla) return view;
    var stage = document.getElementById('stage');
    if (!stage) return null;
    var host = document.createElement('div');
    host.id = 'ugglaplats';
    stage.appendChild(host);
    view = OrtiUggla.mount(host, {detail: 'tv', shown: false, calm: calm});
    return view;
  }

  /** Läget just nu, ur de riktiga källorna. [läge, text] */
  function pick(now) {
    var k = window.OrtiKarna ? OrtiKarna.state() : 'idle', o = window.Orti && Orti._state ? Orti._state() : null;
    if (k === 'error') return ['fel', o && o.lastError ? 'Rösten fungerade inte: ' + cut(o.lastError, 90) : 'Rösten gick inte att nå.'];
    if (k === 'speaking') return ['pratar', ''];
    if (k === 'listening') return ['lyssnar', 'Mikrofonen i mobilen är på.'];
    if (k === 'thinking') return ['tanker', o && o.status === 'genererar' ? 'Rösten skapas.' : 'Svaret tas fram.'];
    // Inget pågår: Klart (om ett bekräftat resultat väntar), sedan musiken.
    if (klartAt && !klartUntil && now - klartAt < KLART_WAIT) klartUntil = now + KLART_MS;
    if (klartUntil && now < klartUntil) return ['klart', klartText];
    if (klartUntil) { klartUntil = 0; klartAt = 0; }
    if (window.Spotify && Spotify.playing && Spotify.playing()) {
      var st = Spotify.state ? Spotify.state().st : null, song = st && st.title ? cut(st.title + (st.artist ? ' – ' + st.artist : ''), 60) : '';
      var real = Spotify.levels && Spotify.levels().ok;
      return ['musik', (song ? song + '. ' : '') + (real ? 'Ögonen följer musiken.' : 'Ljudnivån går inte att läsa; ögonen rör sig i ett eget lugnt mönster.')];
    }
    return ['redo', ''];
  }

  function step() {
    var v = ensure();
    if (!v) return;
    var now = Date.now(), p = pick(now);
    // Ett pågående samtal tar över: ett Klart som visas avbryts inte av sig självt, men det ger plats direkt.
    if (p[0] !== 'klart' && klartUntil && p[0] !== 'musik' && p[0] !== 'redo') { klartUntil = 0; klartAt = 0; }
    if (p[0] !== cur || p[1] !== curText) { cur = p[0]; curText = p[1]; v.set(cur, curText); }
    if (cur === 'pratar' && window.OrtiKarna && OrtiKarna.debug) v.voice(OrtiKarna.debug().voice);
    if (cur === 'musik') v.music(window.Spotify && Spotify.levels ? Spotify.levels() : null);
    if (cur === 'redo') { if (!redoSince) redoSince = now; } else redoSince = 0;
    var room = v5() && !document.querySelector(BUSY);
    v.show(room && (cur !== 'redo' || now - redoSince < FADE_MS));
  }

  function start() {
    if (timer) return;
    timer = setInterval(step, 50);   // 20 gånger i sekunden räcker för läget och nivåerna; ugglan ritar själv
    step();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else setTimeout(start, 0);

  return {
    /** Ett bekräftat slutfört uppdrag (uppdrag.js). Visas när inget annat pågår, i 3 s, sedan tillbaka. */
    klart: function (text) { klartAt = Date.now(); klartUntil = 0; klartText = text || 'Uppgiften är slutförd.'; },
    /** För tester. */
    _state: function () { return {state: cur, text: curText, shown: !!(view && !/\boff\b/.test(view.el.className)), source: view ? view.source() : '', running: view ? view.running() : false}; },
    _view: function () { return view; }
  };
})();
