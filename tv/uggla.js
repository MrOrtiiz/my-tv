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
 */
var OrtiUgglaLage = (function () {
  'use strict';
  var view = null, timer = 0, cur = '';
  var BUSY = '.sheet.open, #search.on, #iptv.on, #saver.on, #ambient.on, #ortisaver.on, #atomsaver.on, #vila.on, #homecc.on, #dance.on, #rush.on, #trailer.on';
  var VAL = ['karna', 'uggla'], NAMN = {karna: 'Kärnan', uggla: 'Ugglan'};

  function v5() { return /(^|\s)v5(\s|$)/.test(document.body.className); }
  function visas() { var v = typeof Prefs !== 'undefined' && Prefs.orti ? Prefs.orti('visas', 'karna') : 'karna'; return VAL.indexOf(v) >= 0 ? v : 'karna'; }
  function calm() { return typeof Prefs !== 'undefined' && Prefs.orti && Prefs.orti('calm', false) === true; }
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
    if (!on && !view) return;   // ugglan skapas först när den väljs
    var v = ensure();
    if (!v) return;
    var p = pick();
    if (p !== cur) { cur = p; v.set(cur, ''); }
    if (cur === 'pratar' && OrtiKarna.debug) v.voice(OrtiKarna.debug().voice);
    v.show(on && !document.querySelector(BUSY));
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
      }}];
    },
    visas: visas,
    /** För tester. */
    _state: function () { return {visas: visas(), mitt: /(^|\s)uggla-mitt(\s|$)/.test(document.body.className), state: cur,
      shown: !!(view && !/\boff\b/.test(view.el.className)), running: view ? view.running() : false}; }
  };
})();
