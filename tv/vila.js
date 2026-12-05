/*
 * Skärmsläckarna från My TV på webben (webb/vila.js) på TV:arna hemma (2026-12-05): Levande kärna, Lugn horisont,
 * Matchkväll och Instrument. Väljs under Hemskärm → Skärmsläckare (eller i O.R.T.I. Connect) bredvid de tidigare.
 *
 * Samma markup, rörelser och tider som mockupen (orti-screensavers-intros.html) och webben: partikelkärnan (70 × 14
 * punkter på en torus, rotation elapsed × 0,11, lutning 0,65 + sin(elapsed × 0,14) × 0,07, steg högst 50 ms),
 * ss-spin 90/55 s, ss-drift 65/70 s, ss-horizon 24/25 s. Lådan är mockupens 1000 × 562,5, skalad 1,92 gånger till TV:ns
 * 1920 × 1080. Skillnaden mot webben: ES5, inga CSS-variabler eller color-mix (färgerna räknas ut här och läggs i en
 * egen stil), och transform i stället för de separata translate/rotate/scale (gamla TV-webbläsare).
 *
 * Färgerna följer valt tema (tema.js, vilaPalett). Startas och stängs av home.js som Kärnan (showExtra/hideExtra):
 * home.js sköter väntetiden, väckningen och undantagen (spelaren, sök, spel). Visar ingen privat information. ES5.
 */
var OrtiVilaTV = (function () {
  'use strict';

  var IDS = ['levande', 'horisont', 'matchkvall', 'instrument'];
  var NAMN = {levande: 'Levande kärna', horisont: 'Lugn horisont', matchkvall: 'Matchkväll', instrument: 'Instrument'};
  var MARKUP = {
    levande: '<div class="vs-corner-brand">O.R.T.I.<span>PERSONAL INTELLIGENCE</span></div><div class="vs-clock-block vs-clock-left"><div class="vs-time"></div><span>Din stund att landa.</span></div><div class="vs-screen-bottom"><span>SYSTEM I VILA</span><span class="vs-wake">Tryck för att väcka</span></div>',
    horisont: '<div class="vs-horizon-ribbon ribbon-a"></div><div class="vs-horizon-ribbon ribbon-b"></div><div class="vs-corner-brand">O.R.T.I.<span>TAKE A BREATH</span></div><div class="vs-clock-block vs-clock-center"><div class="vs-time"></div><span>Allt kan vänta en stund.</span></div><div class="vs-screen-bottom"><span>LUGNT LÄGE</span><span class="vs-wake">Tryck för att väcka</span></div>',
    matchkvall: '<div class="vs-stadium-glow"></div><div class="vs-corner-brand">O.R.T.I.<span>AFTER HOURS</span></div><div class="vs-match-content"><span class="vs-overline">DIN KLUBB. DIN KVÄLL.</span><h2>FC BARCELONA</h2><p>Més que un club.</p><div class="vs-match-line"></div><span class="vs-fixture"></span></div><div class="vs-match-clock vs-time"></div><div class="vs-screen-bottom"><span>SPORT</span><span class="vs-wake">Tryck för att väcka</span></div>',
    instrument: '<div class="vs-instrument-grid"></div><div class="vs-corner-brand">O.R.T.I.<span>STANDBY INTERFACE</span></div><div class="vs-dial"><span class="vs-ring vs-ring-a"></span><span class="vs-ring vs-ring-b"></span><div class="vs-dial-time"><div class="vs-time"></div><span>ALL SYSTEMS CALM</span></div></div><div class="vs-screen-bottom"><span>VILA · REDO NÄR DU ÄR</span><span class="vs-wake">Tryck för att väcka</span></div>'
  };
  var K = 1.92;   // mockupens låda (1000 × 562,5) → 1920 × 1080
  var MON = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];
  var DAG = ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'];

  var root = null, screen = null, canvas = null, style = null, on = '', raf = 0, last = 0, elapsed = 0, clockTimer = 0, color = '#92d8f6';

  function hex(h) {
    h = String(h || '#000000').replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }
  /** color-mix(in srgb, a p%, b): a med andelen p (0–1) i b; b kan vara 'transparent'. */
  function cm(a, p, b) {
    var x = hex(a);
    if (b === 'transparent') return 'rgba(' + x[0] + ', ' + x[1] + ', ' + x[2] + ', ' + (+p).toFixed(3) + ')';
    var y = hex(b);
    return 'rgb(' + Math.round(x[0] * p + y[0] * (1 - p)) + ', ' + Math.round(x[1] * p + y[1] * (1 - p)) + ', ' + Math.round(x[2] * p + y[2] * (1 - p)) + ')';
  }

  function palett() {
    var p = window.OrtiTemaTV && OrtiTemaTV.vilaPalett ? OrtiTemaTV.vilaPalett() : null;
    return p || {bg: '#06151e', panel: '#102b38', accent: '#92d8f6', text: '#eff9ff', muted: '#a1bccd', line: '#2b4d60', ink: '#092536'};
  }

  /** Temats färger i stilen (det webben gör med --ss-* och color-mix). */
  function paint(p) {
    var a = p.accent, bg = p.bg;
    var css = [
      '#vila { background: ' + bg + '; color: ' + p.text + '; }',
      '#vila .vs-corner-brand span, #vila .vs-clock-block > span, #vila .vs-screen-bottom, #vila .vs-dial-time > span { color: ' + p.muted + '; }',
      '#vila.vs-horisont { background: ' + bg + '; background: -webkit-linear-gradient(top, ' + bg + ', ' + cm(a, 0.09, bg) + '); background: linear-gradient(180deg, ' + bg + ', ' + cm(a, 0.09, bg) + '); }',
      '#vila .vs-horizon-ribbon { background: -webkit-linear-gradient(top, rgba(0, 0, 0, 0) 15%, ' + cm(a, 0.18, 'transparent') + ' 50%, rgba(0, 0, 0, 0) 90%); background: linear-gradient(180deg, rgba(0, 0, 0, 0) 15%, ' + cm(a, 0.18, 'transparent') + ' 50%, rgba(0, 0, 0, 0) 90%); }',
      '#vila .vs-instrument-grid { background-image: -webkit-linear-gradient(' + cm(a, 0.04, 'transparent') + ' 1px, transparent 1px), -webkit-linear-gradient(left, ' + cm(a, 0.04, 'transparent') + ' 1px, transparent 1px);' +
        ' background-image: linear-gradient(' + cm(a, 0.04, 'transparent') + ' 1px, transparent 1px), linear-gradient(90deg, ' + cm(a, 0.04, 'transparent') + ' 1px, transparent 1px); }',
      '#vila .vs-ring { border-color: ' + cm(a, 0.6, 'transparent') + '; }',
      '#vila .vs-ring-b { border-left-color: transparent; border-right-color: transparent; }',
      '#vila .vs-ring:after { border-color: ' + cm(a, 0.27, 'transparent') + '; }'
    ];
    style.textContent = css.join('\n');
    color = a;
  }

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function clocks() {
    if (!root) return;
    var n = new Date(), t = two(n.getHours()) + ':' + two(n.getMinutes()), els = root.querySelectorAll('.vs-time');
    for (var i = 0; i < els.length; i++) els[i].textContent = t;
  }

  /** Matchkväll: Barças nästa match från Barça-rutan (offentlig), annars mockupens reservrad. */
  function fixture() {
    var f = root && root.querySelector('.vs-fixture');
    if (!f) return;
    var m = window.BarcaBox && BarcaBox.next ? BarcaBox.next() : null;
    if (!m || !m.title) { f.textContent = 'Ingen match inplanerad just nu'; return; }
    var d = new Date(m.start);
    f.textContent = String(m.title).replace(/^FC /, '') + ' · ' + DAG[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + two(d.getHours()) + ':' + two(d.getMinutes());
  }

  // MARK: - Levande kärna: mockupens ritning, ord för ord, på hela 1920 × 1080 (punkternas radie × 1,92)

  function draw() {
    if (!canvas || on !== 'levande') return;
    var ctx = canvas.getContext('2d'), cw = 1920, ch = 1080;
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = color;
    var cx = cw * 0.7, cy = ch * 0.48, size = Math.min(cw * 0.23, ch * 0.4), spin = elapsed * 0.11,
      tilt = 0.65 + Math.sin(elapsed * 0.14) * 0.07, points = [], i, j;
    for (i = 0; i < 70; i++) for (j = 0; j < 14; j++) {
      var u = i / 70 * Math.PI * 2, v = j / 14 * Math.PI * 2, r = 0.8 + 0.24 * Math.cos(v), x = r * Math.cos(u), y = r * Math.sin(u), z = 0.24 * Math.sin(v),
        rx = x * Math.cos(spin) - y * Math.sin(spin), ry = x * Math.sin(spin) + y * Math.cos(spin);
      points.push({x: cx + rx * size, y: cy + (ry * Math.sin(tilt) - z * Math.cos(tilt)) * size, z: ry * Math.cos(tilt) + z * Math.sin(tilt)});
    }
    points.sort(function (a, b) { return a.z - b.z; });
    for (i = 0; i < points.length; i++) {
      var p = points[i];
      ctx.globalAlpha = 0.16 + (p.z + 1.1) / 2.2 * 0.7;
      ctx.beginPath(); ctx.arc(p.x, p.y, (0.55 + (p.z + 1.1) / 2.2 * 0.6) * K, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function frame(stamp) {
    raf = 0;
    if (on !== 'levande') return;
    if (last) elapsed += Math.min(stamp - last, 50) / 1000;
    last = stamp;
    draw();
    if (!document.hidden) raf = window.requestAnimationFrame(frame);
  }

  function build() {
    style = document.createElement('style');
    style.id = 'vila-tema';
    document.head.appendChild(style);
    root = document.createElement('div');
    root.id = 'vila';
    (document.getElementById('stage') || document.body).appendChild(root);
    canvas = document.createElement('canvas');
    canvas.width = 1920; canvas.height = 1080;
    canvas.className = 'vs-canvas';
    root.appendChild(canvas);
    screen = document.createElement('div');
    screen.className = 'vs-screen';
    root.appendChild(screen);
  }

  function show(id) {
    if (!MARKUP[id]) return false;
    if (on === id) return true;
    if (!root) build();
    if (on) hide();
    on = id;
    paint(palett());
    screen.innerHTML = MARKUP[id];
    root.className = 'vs-' + id;
    canvas.style.display = id === 'levande' ? 'block' : 'none';
    fixture();
    clocks();
    clearInterval(clockTimer);
    clockTimer = setInterval(function () { clocks(); fixture(); }, 15000);
    elapsed = 0; last = 0;
    draw();
    if (id === 'levande' && window.requestAnimationFrame) raf = window.requestAnimationFrame(frame);
    // Tonas in (opacity 0 → 1 på 0,3 s) i nästa bildruta
    setTimeout(function () { if (on === id && root) root.className = 'vs-' + id + ' on'; }, 30);
    return true;
  }

  function hide() {
    if (!on) return;
    on = '';
    if (raf && window.cancelAnimationFrame) window.cancelAnimationFrame(raf);
    raf = 0;
    clearInterval(clockTimer);
    if (root) { root.className = ''; screen.innerHTML = ''; }
  }

  document.addEventListener('visibilitychange', function () {
    if (on === 'levande' && !document.hidden && !raf && window.requestAnimationFrame) { last = 0; raf = window.requestAnimationFrame(frame); }
  });

  var api = {
    ids: function () { return IDS.slice(); },
    finns: function (id) { return !!MARKUP[id]; },
    namn: function (id) { return NAMN[id] || id; },
    /** För home.js (showExtra/hideExtra): samma form som AtomSaver. */
    som: function (id) { return {show: function () { return show(id); }, hide: hide, isOn: function () { return on === id; }}; },
    show: show, hide: hide,
    isOn: function () { return !!on; },
    _state: function () { return {on: on, elapsed: elapsed}; }
  };
  return api;
})();
