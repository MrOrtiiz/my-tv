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
 * aldrig något annat läge.
 *
 * Valet Hemskärm → Utseende → Assistenten (Prefs 'orti.visas', bara den här TV:n):
 *   karna  Kärnan (standard): atomen som förut, ugglan syns inte och ritar inget.
 *   uggla  Ugglan: ugglan står i mitten av HUD-ringen i stället för atomen, hela tiden. Atomen döljs bara (body.uggla-mitt,
 *          shared/uggla.css); holo4.js, ringarna, tiden och kärnans lägen är orörda.
 *   bada   Båda: atomen i mitten, ugglan nere till höger när något händer (tonas ned efter 4 s i Redo).
 *   selma  SELMA (2026-12-15): Midgårdsormen-emblemet (kontor/selma.js) mitt i ringen i stället för atomen, levande och
 *          med samma lägen som ugglan. Ringarna får SELMA:s smaragd och guld när Ringar står på Original (holo4.js).
 * Ugglan hålls borta när en skärmsläckare, ett annat fönster eller en annan vy än v5 syns. ES5.
 */
var OrtiUgglaLage = (function () {
  'use strict';
  var view = null, timer = 0, cur = '', curText = '', klartAt = 0, klartUntil = 0, klartText = '', redoSince = 0;
  var BUSY = '.sheet.open, #search.on, #iptv.on, #hud.on, #saver.on, #ambient.on, #ortisaver.on, #cmdsaver.on, #dance.on, #rush.on, #trailer.on, #kodlas.on, #o-focus.on';
  var KLART_MS = 3000, KLART_WAIT = 15000, FADE_MS = 4000;

  var VAL = ['karna', 'uggla', 'bada', 'selma'], NAMN = {karna: 'Kärnan', uggla: 'Ugglan', bada: 'Båda', selma: 'SELMA'};
  var selma = null, lastVal = '';
  function v5() { return /(^|\s)v5(\s|$)/.test(document.body.className); }
  function visas() { var v = typeof Prefs !== 'undefined' && Prefs.orti ? Prefs.orti('visas', 'karna') : 'karna'; return VAL.indexOf(v) >= 0 ? v : 'karna'; }
  function setClass(e, c, on) {
    var has = (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0;
    if (on && !has) e.className = (e.className ? e.className + ' ' : '') + c;
    if (!on && has) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }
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
  function ensureSelma() {
    if (selma || !window.OrtiSelma) return selma;
    var stage = document.getElementById('stage');
    if (!stage) return null;
    var host = document.createElement('div');
    host.id = 'selmaplats';
    stage.appendChild(host);
    selma = OrtiSelma.mount(host, {tv: true, shown: false, calm: calm});
    return selma;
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
    var val = visas(), sv = val === 'selma' ? ensureSelma() : selma;
    if (p[0] !== cur || p[1] !== curText) { cur = p[0]; curText = p[1]; v.set(cur, curText); if (sv) sv.set(cur, curText); }
    if (cur === 'pratar' && window.OrtiKarna && OrtiKarna.debug) { v.voice(OrtiKarna.debug().voice); if (sv) sv.voice(OrtiKarna.debug().voice); }
    if (cur === 'musik') { var lv = window.Spotify && Spotify.levels ? Spotify.levels() : null; v.music(lv); if (sv) sv.music(lv); }
    if (cur === 'redo') { if (!redoSince) redoSince = now; } else redoSince = 0;
    var mitt = (val === 'uggla' || val === 'selma') && v5();
    setClass(document.body, 'uggla-mitt', mitt);   // atomen döljs (shared/uggla.css), också för SELMA
    setClass(v.el.parentNode, 'mitt', val === 'uggla' && v5());
    if (val !== lastVal) { lastVal = val; if (window.Holo4 && Holo4.rings) Holo4.rings(); }   // SELMA:s ringfärger
    setClass(document.body, 'lagesfarg', val !== 'karna');   // läget som färg i ringen, ingen lägestext (shared/uggla.css)
    var room = v5() && !document.querySelector(BUSY);
    v.show(val === 'uggla' ? room : val === 'bada' ? room && (cur !== 'redo' || now - redoSince < FADE_MS) : false);
    if (sv) sv.show(val === 'selma' && room);
  }

  // Lägesfärgerna i segmentringen (holo4.js drawHud): en egen färg per läge, mjuk övergång (ca 0,4 s).
  // Yuri väljer färgen per läge under Hemskärm → Utseende (Prefs 'orti.farg.<läge>', ett namn ur PAL; standard FARG).
  var PAL = {cyan: [112, 223, 251], bla: [96, 150, 255], isvit: [236, 244, 255], guld: [217, 164, 65], barnsten: [255, 189, 89],
    rodorange: [255, 104, 79], rod: [255, 69, 58], gron: [135, 230, 191], violett: [189, 155, 255], rosa: [255, 122, 180]};
  var PALV = ['cyan', 'bla', 'isvit', 'guld', 'barnsten', 'rodorange', 'rod', 'gron', 'violett', 'rosa'];
  var PALN = {cyan: 'Cyan', bla: 'Blå', isvit: 'Isvit', guld: 'Guld', barnsten: 'Bärnsten', rodorange: 'Röd-orange', rod: 'Röd',
    gron: 'Grön', violett: 'Violett', rosa: 'Rosa'};
  // SELMA: smaragd i vila, guld när hon pratar (om Yuri inte valt egna färger per läge).
  PAL.smaragd = [63, 196, 138]; PALV.push('smaragd'); PALN.smaragd = 'Smaragd';
  var FARG_SELMA = {redo: 'smaragd', lyssnar: 'gron', tanker: 'isvit', pratar: 'guld', musik: 'violett', fel: 'rodorange', klart: 'gron'};
  var FARG = {redo: 'cyan', lyssnar: 'bla', tanker: 'isvit', pratar: 'barnsten', musik: 'violett', fel: 'rodorange', klart: 'gron'};
  var LAGEN = ['redo', 'lyssnar', 'tanker', 'pratar', 'musik', 'fel', 'klart'];
  var LAGEN_N = {redo: 'Redo', lyssnar: 'Lyssnar', tanker: 'Tänker', pratar: 'Pratar', musik: 'Musik', fel: 'Fel upptäckt', klart: 'Klart'};
  function fargNamn(lage) {
    var def = visas() === 'selma' ? FARG_SELMA[lage] : FARG[lage];
    var n = typeof Prefs !== 'undefined' && Prefs.orti ? Prefs.orti('farg.' + lage, def) : def;
    return PAL[n] ? n : def;
  }
  var fc = null, fcAt = 0;
  function ringColor() {
    if ((!view && !selma) || visas() === 'karna' || !FARG[cur]) { fc = null; return null; }
    var t = PAL[fargNamn(cur)], now = Date.now(), k = fc ? Math.min(1, (now - fcAt) / 400) : 1;
    fcAt = now;
    if (!fc) fc = t.slice();
    for (var i = 0; i < 3; i++) fc[i] += (t[i] - fc[i]) * (k > 0.25 ? 0.25 : k);
    return Math.round(fc[0]) + ', ' + Math.round(fc[1]) + ', ' + Math.round(fc[2]);
  }
  /** En rad per läge under Hemskärm → Utseende: vänster/höger byter färg, en färgprick visar den valda. */
  function fargRows() {
    var rows = [];
    for (var i = 0; i < LAGEN.length; i++) {
      (function (lage) {
        var n = fargNamn(lage);
        rows.push({label: 'Färg: ' + LAGEN_N[lage], value: PALN[n], swatch: 'rgb(' + PAL[n].join(',') + ')', ugglaFarg: true,
          step: function (d) {
            var j = PALV.indexOf(fargNamn(lage));
            Prefs.set('orti.farg.' + lage, PALV[(j + (d || 1) + PALV.length) % PALV.length]);
          }});
      })(LAGEN[i]);
    }
    return rows;
  }

  function start() {
    if (timer) return;
    timer = setInterval(step, 50);   // 20 gånger i sekunden räcker för läget och nivåerna; ugglan ritar själv
    step();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else setTimeout(start, 0);

  return {
    /** Raden under Hemskärm → Utseende (kontor/home.js): Kärnan, Ugglan eller Båda. */
    settingRows: function () {
      var rows = [{label: 'Assistenten', value: NAMN[visas()], step: function (d) {
        var i = VAL.indexOf(visas());
        Prefs.set('orti.visas', VAL[(i + (d || 1) + VAL.length) % VAL.length]);
        step();
      }}];
      // Ringarnas färgtema (holo4.js, Kontrollrum v4/v5). Bara färgerna; former och rörelser är originalets.
      if (window.Holo4 && Holo4.rings && Prefs.h4rings) {
        var R = ['std', 'arc', 'champagne', 'aurora', 'selma'], RN = {std: 'Original', arc: 'Arc', champagne: 'Champagne', aurora: 'Aurora', selma: 'SELMA'};
        rows.push({label: 'Ringar', value: RN[Prefs.h4rings()], step: function (d) {
          var i = R.indexOf(Prefs.h4rings());
          Prefs.set('h4rings', R[(i + (d || 1) + R.length) % R.length]);
          Holo4.rings();
        }});
      }
      return rows.concat(fargRows());
    },
    visas: visas,
    ringColor: ringColor,
    /** Ett bekräftat slutfört uppdrag (uppdrag.js). Visas när inget annat pågår, i 3 s, sedan tillbaka. */
    klart: function (text) { klartAt = Date.now(); klartUntil = 0; klartText = text || 'Uppgiften är slutförd.'; },
    /** För tester. */
    _state: function () { return {selma: !!(selma && !/\boff\b/.test(selma.el.className) && selma.el.getAttribute('aria-hidden') !== 'true'), visas: visas(), mitt: /(^|\s)uggla-mitt(\s|$)/.test(document.body.className), state: cur, text: curText, shown: !!(view && !/\boff\b/.test(view.el.className)), source: view ? view.source() : '', running: view ? view.running() : false}; },
    _view: function () { return view; },
    _selma: function () { return selma; }
  };
})();
