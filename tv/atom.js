/*
 * O.R.T.I. – Kärnan: skärmsläckaren med O.R.T.I.:s emblem, atomen, stort mitt i bilden (hemma; Inställningar →
 * Hemskärm → Skärmsläckare: O.R.T.I. – Kärnan). Identiteten: docs/identitet.md.
 *
 * Bilderna är förritade lager av emblemet (tools/identitet/emblem.html, layer=bg|hud|orbits|core|fil, i tv/atom/), så
 * att TV:n bara behöver flytta och vrida dem: HUD-ringen vrider sig långsamt, kärnans filament åt andra hållet, kärnan
 * andas. De två isblå elektronerna ritas här, på var sin sida om kärnan (diagonalt mittemot varandra) på samma bana,
 * med ett kort spår. Runt om bara riktiga värden: klockan, datumet, vädret ute, solen och nästa Barça-match.
 * Allt glider några pixlar på tio minuter mot inbränning. Ingen WebGL. ES5.
 */
var AtomSaver = (function () {
  'use strict';

  var D = 1000;                          // atomens ruta på skärmen (px), samma som bildernas
  var RX = 262, RY = 80, ROT = 135 * Math.PI / 180;   // elektronernas bana (emblem.html: ORB[3], i 1000-enheter)
  var DAYS = ['SÖNDAG', 'MÅNDAG', 'TISDAG', 'ONSDAG', 'TORSDAG', 'FREDAG', 'LÖRDAG'];
  var MONTHS = ['JANUARI', 'FEBRUARI', 'MARS', 'APRIL', 'MAJ', 'JUNI', 'JULI', 'AUGUSTI', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DECEMBER'];
  var root = null, stage = null, cv = null, g = null, sprite = null, els = {}, on = false;
  var raf = 0, last = 0, t0 = 0, infoTimer = 0;

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function img(cls, src, parent) { var i = el('img', cls, parent); i.src = src; i.alt = ''; return i; }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function deg(v) { return typeof Data !== 'undefined' && Data.degrees ? Data.degrees(v) : Math.round(v) + '°'; }
  function cond(code, day) { return typeof Data !== 'undefined' && Data.condition ? String(Data.condition(code, day !== false)).toUpperCase() : ''; }
  function week(d) {
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  }

  function build() {
    root = el('div', '', document.body);
    root.id = 'atomsaver';
    img('a-bg', 'atom/bg.webp', root);
    stage = el('div', 'a-stage', root);
    img('a-hud', 'atom/hud.webp', stage);
    img('a-orbits', 'atom/orbits.webp', stage);
    img('a-fil', 'atom/fil.webp', stage);
    img('a-core', 'atom/core.webp', stage);
    cv = el('canvas', 'a-el', stage);
    cv.width = cv.height = D;
    g = cv.getContext('2d');
    sprite = new Image();
    sprite.src = 'atom/electron.png';

    var l = el('div', 'a-left', root);
    els.time = el('div', 'a-time', l);
    els.date = el('div', 'a-date', l);
    els.week = el('div', 'a-week', l);
    var r = el('div', 'a-right', root);
    els.temp = el('div', 'a-temp', r);
    els.cond = el('div', 'a-cond', r);
    els.range = el('div', 'a-range', r);
    els.sun = el('div', 'a-sun', root);
    els.match = el('div', 'a-match', root);
  }

  // MARK: - Elektronerna

  function at(t) {
    var x = Math.cos(t) * RX, y = Math.sin(t) * RY;
    return [D / 2 + x * Math.cos(ROT) - y * Math.sin(ROT), D / 2 + x * Math.sin(ROT) + y * Math.cos(ROT)];
  }

  /** Ett varv på 26 s; framför kärnan (sin > 0) lite större och ljusare, bakom svagare: djup utan 3D. */
  function frame(now) {
    if (!on) return;
    raf = window.requestAnimationFrame(frame);
    if (now - last < 40) return;          // ~25 bilder/s räcker, och sparar TV:n
    last = now;
    var base = -((now - t0) / 26000) * Math.PI * 2 + Math.PI * 0.75, k, j;
    g.clearRect(0, 0, D, D);
    g.globalCompositeOperation = 'lighter';
    for (k = 0; k < 2; k++) {
      var t = base + k * Math.PI;
      for (j = 22; j >= 1; j--) {          // spåret
        var p = at(t + j * 0.018), a = (1 - j / 23) * 0.32;
        g.fillStyle = 'rgba(196, 228, 242, ' + a.toFixed(3) + ')';
        g.beginPath(); g.arc(p[0], p[1], 2.6 * (1 - j / 26) + 0.4, 0, Math.PI * 2); g.fill();
      }
      var q = at(t), front = 0.75 + 0.25 * Math.sin(t + 0.6), s = 64 * front;
      if (sprite.complete && sprite.naturalWidth) {
        g.globalAlpha = 0.55 + 0.45 * front;
        g.drawImage(sprite, q[0] - s / 2, q[1] - s / 2, s, s);
        g.globalAlpha = 1;
      } else {
        g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(q[0], q[1], 5, 0, Math.PI * 2); g.fill();
      }
    }
    g.globalCompositeOperation = 'source-over';
  }

  // MARK: - Värdena runt om

  function info() {
    if (!on) return;
    var d = new Date();
    els.time.textContent = two(d.getHours()) + ':' + two(d.getMinutes());
    els.date.textContent = DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
    els.week.textContent = 'VECKA ' + week(d);
    var w = typeof Prefs !== 'undefined' && Prefs.weather && Prefs.weather() && typeof Data !== 'undefined' ? Data.weather : null;
    els.temp.textContent = w ? deg(w.temp) : '';
    els.cond.textContent = w ? cond(w.code, w.isDay) : '';
    els.range.textContent = w ? 'MAX ' + deg(w.max) + '  ·  MIN ' + deg(w.min) : '';
    els.sun.textContent = w && w.sunrise ? 'SOL UPP ' + hm(w.sunrise) + '  ·  NED ' + hm(w.sunset) : '';
    var m = window.BarcaBox && BarcaBox.next ? BarcaBox.next() : null;
    els.match.textContent = m ? 'NÄSTA MATCH  ·  ' + String(m.title || '').toUpperCase() + '  ·  ' + matchWhen(m.start) : '';
    // Mot inbränning: ±14 × 8 px på tio minuter, allt utom bakgrunden
    var ph = 2 * Math.PI * (Date.now() / 1000 % 600) / 600, tr = 'translate(' + Math.round(14 * Math.sin(ph)) + 'px,' + Math.round(8 * Math.sin(2 * ph + 0.7)) + 'px)';
    stage.style.webkitTransform = stage.style.transform = tr;
  }

  function matchWhen(ms) {
    if (!ms) return '';
    var d = new Date(ms), now = new Date(), a = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - a) / 86400000);
    return (days <= 0 ? 'I DAG' : days === 1 ? 'I MORGON' : DAYS[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1)) + ' ' + hm(ms);
  }

  // MARK: - Visa och dölj

  function show() {
    if (on) return true;
    if (!root) build();
    on = true;
    t0 = Date.now() - (Date.now() % 26000);
    last = 0;
    info();
    root.className = 'on';
    clearInterval(infoTimer);
    infoTimer = setInterval(info, 15000);
    if (window.requestAnimationFrame) raf = window.requestAnimationFrame(frame);
    return true;
  }

  function hide() {
    if (!on) return;
    on = false;
    clearInterval(infoTimer);
    if (window.cancelAnimationFrame) window.cancelAnimationFrame(raf);
    root.className = '';
  }

  return {show: show, hide: hide, isOn: function () { return on; }};
})();
