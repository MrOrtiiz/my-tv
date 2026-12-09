/*
 * Ugglan hemma (bara tv/, Kontrollrum v5 på The Frame och de andra TV:arna i tv/): valet mellan atomkärnan och ugglan
 * i mitten av HUD-ringen (docs/uggla.md). Komponenten är shared/uggla.js; holo4.js och karna.js är orörda.
 *
 * Hemma finns ingen O.R.T.I.-röst, mikrofon eller musikmätare, så kärnan står i vila och ugglan visar Redo. Kommer
 * rösten hem (karna.js får händelser) följer ugglan kärnans lägen: Lyssnar, Tänker, Pratar (med talets nivå) och Fel.
 * Inget simuleras. Musik och Klart har inga källor hemma än.
 *
 * Hemskärm → Utseende → Assistenten (Prefs 'orti.visas', bara den här TV:n): 'karna' (standard) eller 'uggla'.
 * Ugglan hålls borta när en skärmsläckare, ett fönster eller en annan vy än v5 syns. ES5.
 *
 * Lägesfärgen (på alla TV:ar hemma sedan 2026-12-09, av med CONFIG.lagesfarg = false; samma som grenen lagesfarg): lägestexten
 * under ugglan syns inte, i stället lyser första ringen (segmentringen i holo4.js) i en egen färg per läge. Färgerna
 * väljs under Hemskärm → Utseende ("Färg: Redo" …). Med grafiken Superlätt står ugglan stilla (minskad rörelse).
 */
var OrtiUgglaLage = (function () {
  'use strict';
  var view = null, timer = 0, cur = '';
  var BUSY = '.sheet.open, #search.on, #iptv.on, #saver.on, #ambient.on, #ortisaver.on, #atomsaver.on, #vila.on, #homecc.on, #dance.on, #rush.on, #trailer.on, #hemstyr.on';
  var VAL = ['karna', 'uggla'], NAMN = {karna: 'Kärnan', uggla: 'Ugglan'};

  function v5() { return /(^|\s)v5(\s|$)/.test(document.body.className); }
  function visas() { var v = typeof Prefs !== 'undefined' && Prefs.orti ? Prefs.orti('visas', 'karna') : 'karna'; return VAL.indexOf(v) >= 0 ? v : 'karna'; }
  function calm() {
    if (typeof Prefs === 'undefined') return false;
    if (Prefs.holoQuality && Prefs.holoQuality() === 'lite') return true;   // Superlätt (Paddan): en stilla bild per läge
    return !!Prefs.orti && Prefs.orti('calm', false) === true;
  }
  // Sedan 2026-12-09 (Yuri "installera"): på alla TV:ar hemma; en TV kan stänga av den med CONFIG.lagesfarg = false.
  function lagesfarg() { return !(typeof CONFIG !== 'undefined' && CONFIG.lagesfarg === false); }
  function setClass(e, c, on) {
    var has = (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0;
    if (on && !has) e.className = (e.className ? e.className + ' ' : '') + c;
    if (!on && has) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }

  function ensure() {
    if (view || !window.OrtiUggla) return view;
    var stage = document.getElementById('stage');
    if (!stage) return null;
    var host = document.createElement('div');
    host.id = 'ugglaplats';
    host.className = 'mitt';
    stage.appendChild(host);
    view = OrtiUggla.mount(host, {detail: 'tv', shown: false, calm: calm});
    return view;
  }

  /** Kärnans läge (karna.js) → ugglans. Hemma är det vila tills rösten finns. */
  function pick() {
    var k = window.OrtiKarna ? OrtiKarna.state() : 'idle';
    return {listening: 'lyssnar', thinking: 'tanker', speaking: 'pratar', error: 'fel'}[k] || 'redo';
  }

  function step() {
    var on = visas() === 'uggla' && v5();
    setClass(document.body, 'uggla-mitt', on);
    setClass(document.body, 'lagesfarg', on && lagesfarg());
    if (!on && !view) return;   // ugglan skapas först när den väljs
    var v = ensure();
    if (!v) return;
    var p = pick();
    if (p !== cur) { cur = p; v.set(cur, ''); }
    if (cur === 'pratar' && OrtiKarna.debug) v.voice(OrtiKarna.debug().voice);
    v.show(on && !document.querySelector(BUSY));
  }

  // Lägesfärgerna i segmentringen (holo4.js drawHud): en egen färg per läge, mjuk övergång (ca 0,4 s).
  // Yuri väljer färgen per läge under Hemskärm → Utseende (Prefs 'orti.farg.<läge>', ett namn ur PAL; standard FARG).
  var PAL = {cyan: [112, 223, 251], bla: [96, 150, 255], isvit: [236, 244, 255], guld: [217, 164, 65], barnsten: [255, 189, 89],
    rodorange: [255, 104, 79], rod: [255, 69, 58], gron: [135, 230, 191], violett: [189, 155, 255], rosa: [255, 122, 180]};
  var PALV = ['cyan', 'bla', 'isvit', 'guld', 'barnsten', 'rodorange', 'rod', 'gron', 'violett', 'rosa'];
  var PALN = {cyan: 'Cyan', bla: 'Blå', isvit: 'Isvit', guld: 'Guld', barnsten: 'Bärnsten', rodorange: 'Röd-orange', rod: 'Röd',
    gron: 'Grön', violett: 'Violett', rosa: 'Rosa'};
  var FARG = {redo: 'cyan', lyssnar: 'bla', tanker: 'isvit', pratar: 'barnsten', musik: 'violett', fel: 'rodorange', klart: 'gron'};
  var LAGEN = ['redo', 'lyssnar', 'tanker', 'pratar', 'musik', 'fel', 'klart'];
  var LAGEN_N = {redo: 'Redo', lyssnar: 'Lyssnar', tanker: 'Tänker', pratar: 'Pratar', musik: 'Musik', fel: 'Fel upptäckt', klart: 'Klart'};
  function fargNamn(lage) {
    var n = typeof Prefs !== 'undefined' && Prefs.orti ? Prefs.orti('farg.' + lage, FARG[lage]) : FARG[lage];
    return PAL[n] ? n : FARG[lage];
  }
  var fc = null, fcAt = 0;
  function ringColor() {
    if (!lagesfarg() || !view || visas() === 'karna' || !FARG[cur]) { fc = null; return null; }
    var t = PAL[fargNamn(cur)], now = Date.now(), k = fc ? Math.min(1, (now - fcAt) / 400) : 1;
    fcAt = now;
    if (!fc) fc = t.slice();
    for (var i = 0; i < 3; i++) fc[i] += (t[i] - fc[i]) * (k > 0.25 ? 0.25 : k);
    return Math.round(fc[0]) + ', ' + Math.round(fc[1]) + ', ' + Math.round(fc[2]);
  }
  /** En rad per läge under Hemskärm → Utseende: vänster/höger byter färg, en färgprick visar den valda. */
  function fargRows() {
    var rows = [];
    if (!lagesfarg()) return rows;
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

  function start() { if (!timer) { timer = setInterval(step, 100); step(); } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else setTimeout(start, 0);

  return {
    /** Raden under Hemskärm → Utseende (tv/home.js). */
    settingRows: function () {
      return [{label: 'Assistenten', value: NAMN[visas()], step: function (d) {
        var i = VAL.indexOf(visas());
        Prefs.set('orti.visas', VAL[(i + (d || 1) + VAL.length) % VAL.length]);
        step();
      }}].concat(fargRows());
    },
    visas: visas,
    ringColor: ringColor,
    /** Lägets färg som 'rgb(…)' (O.R.T.I. Hem på Paddan ritar ringen runt sin uggla med den, tv/hemstyr.js). */
    farg: function (lage) { var n = fargNamn(FARG[lage] ? lage : 'redo'); return 'rgb(' + PAL[n].join(', ') + ')'; },
    /** För tester. */
    _state: function () { return {visas: visas(), mitt: /(^|\s)uggla-mitt(\s|$)/.test(document.body.className), state: cur,
      shown: !!(view && !/\boff\b/.test(view.el.className)), running: view ? view.running() : false}; }
  };
})();
