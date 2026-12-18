/*
 * Kontrollrum v4 på jobbets TV: samma som hemma (tv/holo4.js, kopierad 2026-11-29 på Yuris val), utan Barça-läget på
 * matchdag (ortibarca.js finns inte här, så dagen är aldrig Barça-läge). Inställningar → Hemskärm → Utseende, bredvid
 * v2 och v3. Med v4 tar rummet bort kontorets Kontrollrum-stil (body.hud) från startsidan och sätter tillbaka den efteråt.
 *
 * Hemma: Kontrollrum v4 – holografiskt kontrollrum (Inställningar → Hemskärm → Utseende; av som standard). v3 (holo.js)
 * finns kvar som eget val. Bara i layouten utan filmtips, annars som vanligt.
 *
 * Samma rutor, data och fjärrkontroll som annars; holo4.css klär om dem och flyttar dem till ett kontrollrum:
 *
 *   mitten    Kärnan: klockan i centrum, sekundringen, veckoringen, dygnsringen med dagsljuset, två mätare
 *             (utetemperaturen till höger, dagar till nästa match till vänster) och roterande ringar som dekor.
 *   vänster   Systemnoden (dag, året, dagsljus, sol, favoriter, upptid, version), tre cykelmätare (dygnet, veckan,
 *             året) och veckans tidslinje med matchen utmärkt.
 *   höger     Barça-noden (matcher, tabell, skytteliga) och atmosfären (vädret nu, timmarnas temperatur, fem dagar).
 *   nere      Nästa match och nedräkningen som datataggar vid kärnan, och apparna i en docka i en rad.
 *
 * Ledlinjer går från kärnan till varje nod. Bara riktiga värden: saknas något visas inget mätvärde för det. Dekor ritas
 * svagt; mätvärden ljust och med etikett. Kvalitet (Hemskärm → Grafik): Auto sänker bildfrekvensen om TV:n inte hinner
 * med. Allt stannar när appen inte syns eller en skärmsläckare visas. ES5.
 */
var Holo4 = (function () {
  'use strict';

  var W = 1920, H = 1080, CX = 960, CY = 468;
  var TEAL = '172, 208, 225', DIM = '58, 103, 132', ICE = '236, 246, 251', AMBER = '218, 167, 70';
  // Barça-läget på matchdagen (Yuris val 2026-11-29): blått i stället för turkos, granatrött i det svaga, guld i det
  // som lyser. holo4barca.css gör samma byte i rutorna.
  // alarm: O.R.T.I. har upptäckt en driftstörning (kontor/system.js, nivå bad); blått blir rött tills felet är åtgärdat.
  var PALETTE = {std: [TEAL, DIM, ICE, AMBER], barca: ['96, 150, 255', '150, 30, 80', '255, 246, 226', '255, 198, 41'],
    alarm: ['255, 112, 104', '122, 38, 44', '255, 236, 234', '218, 167, 70'],
    // Ringtemana (Hemskärm → Utseende → Ringar, Prefs 'h4rings', Yuris val 2026-12-05): bara färgerna byts, ringarnas
    // former, tider och rörelser är desamma. 'std' (Original) är standard och orörd. Ordning: turkos, svagt, ljust,
    // lysande, och för atomens HUD-ring (v5) guld och blått.
    arc: ['84, 198, 255', '22, 74, 128', '230, 250, 255', '150, 236, 255', '150, 236, 255', '84, 198, 255'],
    champagne: ['226, 204, 160', '104, 82, 52', '255, 241, 207', '217, 164, 65', '217, 164, 65', '226, 204, 160'],
    aurora: ['184, 168, 255', '72, 58, 128', '240, 236, 255', '135, 230, 191', '135, 230, 191', '184, 168, 255'],
    // SELMA (2026-12-15): smaragd och guld. Väljs under Ringar, och av sig själv när Assistenten är SELMA och Ringar Original.
    selma: ['63, 196, 138', '24, 74, 56', '236, 244, 239', '226, 184, 102', '226, 184, 102', '63, 196, 138']}, palette = 'std';
  var RINGS = ['std', 'arc', 'champagne', 'aurora', 'selma'];
  function ringTheme() {
    var r = typeof Prefs !== 'undefined' && Prefs.h4rings ? Prefs.h4rings() : 'std';
    if (r === 'std' && window.OrtiUgglaLage && OrtiUgglaLage.visas && OrtiUgglaLage.visas() === 'selma') return 'selma';
    return RINGS.indexOf(r) >= 0 ? r : 'std';
  }
  var DAYS = ['SÖN', 'MÅN', 'TIS', 'ONS', 'TOR', 'FRE', 'LÖR'];
  var MON3 = ['JAN', 'FEB', 'MARS', 'APR', 'MAJ', 'JUNI', 'JULI', 'AUG', 'SEP', 'OKT', 'NOV', 'DEC'];
  // Kontrollrum v5 (body.v5, Yuris val 2026-12-01): O.R.T.I.:s logga, atomen, levande i mitten i stället för klockan;
  // tiden står på dygnsringen och datumet på veckoringen. Lagren är skärmsläckaren Kärnans (atom/, tools/identitet).
  var v5 = false, atom = null, atomWrap = null, atomCore = null, actx = null, atomSprite = null;
  var ATOM = 480, ARX = 262 * ATOM / 1000, ARY = 80 * ATOM / 1000, AROT = 135 * Math.PI / 180;
  var atomLevel = 0, atomShown = -1, atomPhase = 0, atomLast = 0;
  var LX = 64, LW = 430;                 // vänstra kolumnen
  var R = {sec: 176, week: 204, day: 246, gauge: 314, outer: 372};
  var GAUGE_Y = 548, GAUGE_R = 54, WEEK_Y = 742;
  var TEMP_LO = -20, TEMP_HI = 30;       // utemätarens skala, °C

  var root = null, stat = null, sctx = null, sys = null, bar = null, sysFps = null, wasOn = null;
  var running = false, paused = false, raf = 0, lastFrame = 0, bootAt = 0, startedAt = Date.now(), wakeNext = false, wakeTimer = 0;
  var model = {}, modelKey = '', links = [], pulses = [], slots = [];
  var needle = {temp: null, match: null};
  var q = {fps: 30, orbits: -1, sweep: true, level: 'auto'}, slow = 0, fast = 0, scale = 1;

  // MARK: - Hjälp

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function rad(deg) { return (deg - 90) * Math.PI / 180; }   // 0° uppåt, medurs
  function rgba(c, a) { return 'rgba(' + c + ', ' + a + ')'; }
  function hasClass(e, c) { return e && (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0; }
  function setClass(e, c, on) {
    if (!e) return;
    if (on && !hasClass(e, c)) e.className = (e.className + ' ' + c).replace(/^\s+/, '');
    else if (!on && hasClass(e, c)) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }
  function enabled() { return typeof Prefs !== 'undefined' && Prefs.look && /^v[45]$/.test(Prefs.look()) && hasClass(document.body, 'no-picks'); }
  function deg(v) { return typeof Data !== 'undefined' && Data.degrees ? Data.degrees(v) : Math.round(v) + '°'; }
  function pct(f) { return (f * 100).toFixed(1).replace('.', ',') + ' %'; }

  /** ISO-veckonumret, som i svenska kalendrar. */
  function week(d) {
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  }

  function arcAt(g, x, y, r, from, to, width, color) {
    g.beginPath();
    g.arc(x, y, r, rad(from), rad(to));
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }
  function arc(g, r, from, to, width, color) { arcAt(g, CX, CY, r, from, to, width, color); }
  function tickAt(g, x, y, r1, r2, d, width, color) {
    var a = rad(d);
    g.beginPath();
    g.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
    g.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2);
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }
  function tick(g, r1, r2, d, width, color) { tickAt(g, CX, CY, r1, r2, d, width, color); }

  /** Text längs en ring, centrerad på vinkeln deg (0° uppåt, medurs). På ringens nedre halva vänds den, så att den
   * alltid läses från vänster till höger. Bokstav för bokstav, vridna efter ringens böjning. */
  function arcText(g, s, r, deg, size, color, weight, spacing) {
    if (window.SelmaNamn) s = SelmaNamn.byt(s);   // jobbets TV heter SELMA (selma-namn.js)
    g.font = (weight || 500) + ' ' + size + 'px Inter, Helvetica Neue, Arial, sans-serif';
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    var w = [], tot = 0, i, d = ((deg % 360) + 360) % 360, bottom = d > 90 && d < 270, dir = bottom ? -1 : 1, sp = spacing || 0;
    for (i = 0; i < s.length; i++) { w.push(g.measureText(s.charAt(i)).width + sp); tot += w[i]; }
    tot -= sp;
    var a0 = rad(deg) - dir * tot / 2 / r, cum = 0;
    for (i = 0; i < s.length; i++) {
      var aa = a0 + dir * (cum + (w[i] - sp) / 2) / r;
      g.save();
      g.translate(CX + Math.cos(aa) * r, CY + Math.sin(aa) * r);
      g.rotate(aa + (bottom ? -Math.PI / 2 : Math.PI / 2));
      g.fillText(s.charAt(i), 0, 0);
      g.restore();
      cum += w[i];
    }
  }
  function at(r, d) { var a = rad(d); return [CX + Math.cos(a) * r, CY + Math.sin(a) * r]; }
  function line(g, x1, y1, x2, y2, width, color) {
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineWidth = width; g.strokeStyle = color; g.stroke();
  }

  /** Text på canvas; spärrad tecken för tecken (äldre webbläsare har ingen letter-spacing i canvas). */
  function text(g, s, x, y, size, color, align, weight, spacing) {
    if (window.SelmaNamn) s = SelmaNamn.byt(s);   // jobbets TV heter SELMA (selma-namn.js)
    if (appleZone && spacing && OrtiApple.caps(s)) { s = OrtiApple.label(s); spacing = 0; size = Math.round(size * 1.15); }
    g.font = (weight || 500) + ' ' + size + 'px Inter, Helvetica Neue, Arial, sans-serif';
    g.fillStyle = color;
    g.textAlign = align || 'left';
    g.textBaseline = 'middle';
    if (!spacing) { g.fillText(s, x, y); return g.measureText(s).width; }
    var w = 0, i;
    for (i = 0; i < s.length; i++) w += g.measureText(s.charAt(i)).width + spacing;
    w -= spacing;
    var x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    g.textAlign = 'left';
    for (i = 0; i < s.length; i++) { g.fillText(s.charAt(i), x0, y); x0 += g.measureText(s.charAt(i)).width + spacing; }
    return w;
  }

  /** En nodtagg som rutornas rubriker (holo4.css): fyllt band med etiketten, en tunn linje vidare. */
  // Apple-stilen (shared/apple.js, O.R.T.I. 2.0): panelernas rubriker och etiketter på canvas i vanlig skrift, utan
  // band och spärrning. Bara i Cykler, Vecka och dockan; HUD:en kring atomen ritas som förut.
  var appleZone = 0, APPLE = !!window.ORTI_APPLE && !!window.OrtiApple;
  function appleWrap(f) { return function () { appleZone++; try { return f.apply(this, arguments); } finally { appleZone--; } }; }
  if (APPLE) {   // skärmens ram och linjerna från panelerna till kärnan är HUD utanför atomen: borta i Apple-stilen
    drawCycles = appleWrap(drawCycles); drawWeek = appleWrap(drawWeek); drawDock = appleWrap(drawDock); drawTags = appleWrap(drawTags);
    drawFrame = function () {};
  }

  function tag(g, label, x, y, w) {
    if (APPLE) { text(g, OrtiApple.label(label), x, y + 13, 22, 'rgb(255, 241, 207)', 'left', 600, 0); return; }
    if (v5) {   // v5 (som förhandsvisningen): rubriken i dämpat guld utan band, en tunn linje under
      text(g, label, x, y + 13.5, 15, 'rgb(205, 179, 140)', 'left', 500, 1.5);
      line(g, x, y + 25.5, x + w, y + 25.5, 1, 'rgba(52, 67, 76, 1)');
      return;
    }
    g.font = '600 14px Inter, Helvetica Neue, Arial, sans-serif';
    var tw = 0;
    for (var i = 0; i < label.length; i++) tw += g.measureText(label.charAt(i)).width + 2.5;
    tw += 24;
    g.fillStyle = rgba(TEAL, 0.92);
    g.fillRect(x, y, tw, 26);
    text(g, label, x + 12, y + 13.5, 14, 'rgb(7, 18, 30)', 'left', 600, 2.5);
    if (w <= tw) return;
    line(g, x + tw, y + 25.5, x + w, y + 25.5, 1, rgba(TEAL, 0.35));
    g.fillStyle = rgba(TEAL, 0.8);
    g.fillRect(x + w - 6, y + 22, 6, 4);
  }

  // MARK: - Data (bara det som redan finns)

  function readModel() {
    var d = new Date(), m = {};
    m.day = d.getDay();
    m.dayFrac = (d.getHours() * 60 + d.getMinutes()) / 1440;
    var wday = (d.getDay() + 6) % 7;
    m.wday = wday;
    m.hourOfWeek = wday * 24 + d.getHours();
    m.weekFrac = (m.hourOfWeek + d.getMinutes() / 60) / 168;
    var start = new Date(d.getFullYear(), 0, 1), leap = new Date(d.getFullYear(), 1, 29).getMonth() === 1;
    m.doy = Math.floor((d - start) / 86400000) + 1;
    m.yearLen = leap ? 366 : 365;
    m.yearFrac = (m.doy - 1 + m.dayFrac) / m.yearLen;
    // Vädret läses också med Atmosfär-noden av: utemätaren och statusraden hör till kärnan.
    var w = typeof Data !== 'undefined' ? Data.weather : null;
    if (w && !isNaN(w.temp)) {
      m.temp = w.temp;
      if (!isNaN(w.max) && !isNaN(w.min)) { m.max = w.max; m.min = w.min; }
      if (w.sunrise && w.sunset) {
        var s0 = new Date(w.sunrise), s1 = new Date(w.sunset);
        m.rise = (s0.getHours() * 60 + s0.getMinutes()) / 1440;
        m.set = (s1.getHours() * 60 + s1.getMinutes()) / 1440;
        m.riseAt = w.sunrise; m.setAt = w.sunset;
      }
      m.hours = [];
      for (var i = 0; w.hours && i < w.hours.length; i++) m.hours.push({at: w.hours[i].at, temp: w.hours[i].temp});
    }
    var match = window.BarcaBox && BarcaBox.next ? BarcaBox.next() : null;
    if (match) m.match = {start: match.start, title: match.title};
    // Nedräkningen (festive.js): "Avengers: Doomsday om 19 dagar", "… i morgon".
    var soon = window.Festive && Festive.countdown ? Festive.countdown() : '';
    var n = /om (\d+) dagar/.exec(soon) || (/i morgon/.test(soon) ? [0, '1'] : null);
    if (soon && n) m.countdown = {days: +n[1], text: soon};
    var apps = document.querySelectorAll('#tiles .tile');
    m.apps = apps ? apps.length : 0;
    return m;
  }

  /** Läser datan och lägena; ritar om det statiska lagret när något har ändrats (eller noderna har flyttat). */
  function refresh() {
    if (!root) return;
    var m = readModel();
    var modeKey = modes();
    layoutNodes();
    var lay = layoutKey();
    var key = JSON.stringify([m.temp, m.max, m.min, m.rise, m.set, m.match && m.match.start, m.countdown && m.countdown.days,
      m.day, Math.floor(m.dayFrac * 288), m.apps, m.hours && m.hours.length && m.hours[0].at, lay, modeKey, nodes.sys, nodes.cycles, nodes.week]);
    var old = model;
    model = m;
    if (key === modelKey) return;
    modelKey = key;
    if (old.temp !== undefined && m.temp !== old.temp) ping('wxtop');
    renderSys();
    layoutNodes();
    findLinks();
    findSlots();
    drawStatic();
    lastSec = -1;   // kärnans canvas i lägets färger
  }

  // MARK: - Noderna av och på (Hemskärm: System, Cykler, Vecka, Atmosfär): de som syns flyttar upp

  var nodes = {sys: true, cycles: true, week: true}, spinEls = [];

  function layoutNodes() {
    var pr = typeof Prefs !== 'undefined' && Prefs.h4node;
    // O.R.T.I. Office (rotation.js): medan dess paneler står i spalterna vilar System, Cykler och Vecka.
    var office = !!(window.OfficeView && OfficeView.hideNode && OfficeView.hideNode());
    nodes.sys = (pr ? Prefs.h4node('sys') : true) && !office;
    nodes.cycles = (pr ? Prefs.h4node('cycles') : true) && !office;
    nodes.week = (pr ? Prefs.h4node('week') : true) && !office;
    var y = 112, i;
    if (sys) {
      sys.style.display = nodes.sys ? '' : 'none';
      if (nodes.sys) { sys.style.top = y + 'px'; y += (sys.offsetHeight || 300) + 44; }
    }
    if (nodes.cycles) { GAUGE_Y = y + 96; y = GAUGE_Y + GAUGE_R + 50 + 44; }
    if (nodes.week) WEEK_Y = y + 70;
    for (i = 0; i < spinEls.length; i++) {
      spinEls[i].style.top = (GAUGE_Y - 70) + 'px';
      spinEls[i].style.display = nodes.cycles ? '' : 'none';
    }
    var bx = document.getElementById('barca');
    setClass(document.body, 'h4-nobarca', !bx || bx.style.display === 'none' || !bx.offsetWidth);
    watchBarca();
  }

  /**
   * Barça-rutan läggs in i #top först när matchdatan har kommit (barca.js), en stund efter start, och tas bort när
   * den stängs av. Rummet lägger om sig direkt då, i stället för vid nästa kontroll (var 5:e s), så att vädret inte
   * ligger på rutans plats under tiden.
   */
  var barcaWatched = false;
  function watchBarca() {
    var top = document.getElementById('top');
    if (barcaWatched || !top || !window.MutationObserver) return;
    barcaWatched = true;
    new MutationObserver(function () {
      var bx = document.getElementById('barca'), none = !bx || bx.style.display === 'none' || !bx.offsetWidth;
      if (none !== hasClass(document.body, 'h4-nobarca') && running) { modelKey = ''; refresh(); }
    }).observe(top, {childList: true});
  }

  // MARK: - Automatiska lägen: matchdag, match pågår (och mål), natt

  var mode = {match: false, live: false, post: false, goal: false, night: false}, matchEl = null, goalEl = null, nightEl = null;

  /** Läser lägena ur det som redan finns (Barças matcher och ställning, klockan) och sätter dem på sidan. */
  function modes() {
    var today = window.BarcaBox && BarcaBox.matchToday ? BarcaBox.matchToday() : null;
    var ls = today && BarcaBox.liveState ? BarcaBox.liveState() : null;
    if (ls && ls.start !== today.start) ls = null;
    var now = Date.now(), h = new Date(now).getHours();
    mode.today = today; mode.ls = ls;
    mode.match = !!today;
    mode.live = !!(ls && ls.state === 'in');
    mode.post = !!(ls && ls.state === 'post');
    mode.goal = !!(ls && now < ls.goalUntil);
    // Natt 22–07, men inte medan en match pågår eller strax före avspark: matchen går före.
    var soon = today && today.start - now < 2 * 3600000 && now < today.stop;
    mode.night = typeof Prefs !== 'undefined' && Prefs.h4night && Prefs.h4night() === 'auto' && (h >= 22 || h < 7) && !mode.live && !soon;
    // Barça-läget: hela matchdagen (även efter matchen), om det inte är avstängt (Hemskärm → Barça-läge på matchdag)
    var dayOn = window.OrtiBarca && OrtiBarca.matchDay ? OrtiBarca.matchDay() : false;   // jobbet: inget Barça-läge
    mode.barca = dayOn && (typeof Prefs === 'undefined' || !Prefs.o3 || Prefs.o3('barca.auto', true) !== false);
    var b = document.body;
    setClass(b, 'h4-barca', mode.barca);
    // Driftstörning (O.R.T.I. Office, systemövervakningen): rött tills den är åtgärdad; går före Barça-läget.
    var sys = window.OfficeSystem && OfficeSystem.summary ? OfficeSystem.summary() : null;
    mode.alarm = !!(sys && sys.lvl === 'bad');
    setClass(b, 'h4-alarm', mode.alarm);
    setPalette(mode.alarm ? 'alarm' : mode.barca ? 'barca' : ringTheme());
    renderBarca();
    setClass(b, 'h4-match', mode.match);
    setClass(b, 'h4-live', mode.live);
    setClass(b, 'h4-goal', mode.goal);
    setClass(b, 'h4-night', mode.night);
    renderMatch(now);
    return [mode.match, mode.live, mode.post, mode.night, mode.barca, mode.alarm].join();
  }

  /** Barça-läget: emblemet svagt bakom klockan (ESPN:s bild, som Barça-rutan) och namnet i raden överst. */
  var crestEl = null;
  function renderBarca() {
    var d = window.BarcaBox && BarcaBox.data ? BarcaBox.data() : null, url = mode.barca && d && d.crest ? d.crest : '';
    if (crestEl) {
      if (url && crestEl.getAttribute('src') !== url) crestEl.src = url;
      crestEl.style.display = url ? '' : 'none';
    }
    if (bar && bar.querySelector('.l')) bar.querySelector('.l').textContent = mode.barca ? 'BARÇA INTELLIGENCE  ·  MATCHDAG  ·  MÉS QUE UN CLUB' : "ORTIZ'S RESPONSIVE TACTICAL INTELLIGENCE";
  }

  function short(t) { return String(t || '').replace(/^FC /, ''); }

  /**
   * Kärnan under klockan: ställningen medan matchen pågår och när den är slut. Före avspark visas inget här
   * (Yuris val 2026-11-29): avsparken och tiden kvar står redan under Nästa match.
   */
  function renderMatch(now) {
    if (!matchEl) return;
    var m = mode.today, ls = mode.ls;
    if (!m || !(ls && (mode.live || mode.post))) { matchEl.style.display = 'none'; goalEl.style.display = mode.goal ? 'block' : 'none'; return; }
    matchEl.style.display = 'block';
    var tagText, main, sub = '';
    if (ls && (mode.live || mode.post)) {
      tagText = mode.live ? (/half|HT/i.test(ls.detail) ? 'HALVTID' : 'LIVE  ' + (ls.clock || '')) : 'SLUT';
      main = short(ls.home.name) + '  ' + ls.home.score + ' – ' + ls.away.score + '  ' + short(ls.away.name);
      if (ls.goals.length) { var g = ls.goals[ls.goals.length - 1]; sub = 'SENASTE MÅL  ' + g.min + '  ' + g.who; }
    } else {
      tagText = 'MATCHDAG';
      main = m.title;
      var left = Math.max(0, m.start - now), hh = Math.floor(left / 3600000), mm = Math.floor(left / 60000) % 60;
      sub = 'AVSPARK ' + hm(m.start) + (left > 0 ? '  ·  OM ' + (hh ? hh + ' H ' : '') + two(mm) + ' MIN' : '');
    }
    matchEl.firstChild.textContent = tagText;
    matchEl.childNodes[1].textContent = main;
    matchEl.childNodes[2].textContent = sub;
    setClass(matchEl, 'score', !!(ls && (mode.live || mode.post)));
    goalEl.style.display = mode.goal ? 'block' : 'none';
  }

  /** Rutornas lägen och storlekar: ändras de (Barça byter sida) ritas ledlinjerna om. */
  function layoutKey() {
    var ids = ['barca', 'wxtop', 'barcapill', 'countdown', 'h4sys', 'trafik', 'o-agenda', 'o-mission', 'o-system', 'o-perf'], s = '';
    for (var i = 0; i < ids.length; i++) { var b = box(ids[i]); s += b ? b.x + ',' + b.y + ',' + b.w + ',' + b.h + ';' : '-;'; }
    return s;
  }

  function ping(id) {
    var e = document.getElementById(id);
    if (!e) return;
    setClass(e, 'h4-ping', true);
    setTimeout(function () { setClass(e, 'h4-ping', false); }, 1200);
    for (var i = 0; i < links.length; i++) if (links[i].id === id) pulses.push({link: i, t: 0, back: true, strong: true});
  }

  // MARK: - Ledlinjer: från kärnan ut till noderna, raka med en vinkel, som på en ritning

  function box(id) {
    var e = document.getElementById(id);
    if (!e || !e.offsetWidth || e.style.display === 'none') return null;
    var x = 0, y = 0, n = e;
    while (n && n.id !== 'stage') { x += n.offsetLeft || 0; y += n.offsetTop || 0; n = n.offsetParent; }
    return {x: x, y: y, w: e.offsetWidth, h: e.offsetHeight};
  }

  function addLink(id, from, pts) {
    var len = 0;
    for (var k = 1; k < pts.length; k++) len += Math.abs(pts[k][0] - pts[k - 1][0]) + Math.abs(pts[k][1] - pts[k - 1][1]);
    links.push({id: id, pts: pts, len: len});
  }

  function findLinks() {
    links = [];
    var b, s;
    // Höger: Barça och atmosfären, till rubrikbandets nedre kant.
    if ((b = box('barca'))) { s = at(R.outer, 58); addLink('barca', 58, [s, [s[0] + 60, b.y + 26], [b.x - 8, b.y + 26]]); }
    if ((b = box('wxtop'))) { s = at(R.outer, 96); addLink('wxtop', 96, [s, [b.x - 70, s[1]], [b.x - 70, b.y + 26], [b.x - 8, b.y + 26]]); }
    // Vänster: systemnoden och cykelmätarna.
    if ((b = box('h4sys'))) { s = at(R.outer, 302); addLink('h4sys', 302, [s, [s[0] - 60, b.y + 26], [b.x + b.w + 8, b.y + 26]]); }
    if (nodes.cycles) { s = at(R.outer, 264); addLink('cycles', 264, [s, [LX + LW + 70, s[1]], [LX + LW + 70, GAUGE_Y - 82], [LX + LW + 8, GAUGE_Y - 82]]); }
    // O.R.T.I. Office: ledlinjer till panelerna som syns (rotation.js), som till systemnoden.
    var ol = window.OfficeView && OfficeView.links ? OfficeView.links() : [], oa = {ltop: 300, lmid: 270, lbot: 240, rtop: 60, rmid: 90, rbot: 120};
    for (var oi = 0; oi < ol.length; oi++) {
      if (!(b = box(ol[oi].id))) continue;
      var deg = oa[ol[oi].slot] || 270;
      s = at(R.outer, deg);
      if (ol[oi].side === 'left') addLink(ol[oi].id, deg, [s, [s[0] - 40, b.y + 26], [b.x + b.w + 8, b.y + 26]]);
      else addLink(ol[oi].id, deg, [s, [s[0] + 40, b.y + 26], [b.x - 8, b.y + 26]]);
    }
    // Nere: datataggarna för nästa match och nedräkningen.
    if ((b = box('barcapill'))) { s = at(R.gauge, 214); addLink('barcapill', 214, [s, [s[0], b.y + b.h / 2], [b.x + b.w + 8, b.y + b.h / 2]]); }
    if ((b = box('countdown'))) { s = at(R.gauge, 146); addLink('countdown', 146, [s, [s[0], b.y + b.h / 2], [b.x - 8, b.y + b.h / 2]]); }
  }

  function pointOn(link, f) {
    var want = f * link.len, p = link.pts;
    for (var k = 1; k < p.length; k++) {
      var seg = Math.abs(p[k][0] - p[k - 1][0]) + Math.abs(p[k][1] - p[k - 1][1]);
      if (want <= seg || k === p.length - 1) {
        var u = seg ? Math.min(1, want / seg) : 0;
        return [p[k - 1][0] + (p[k][0] - p[k - 1][0]) * u, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * u];
      }
      want -= seg;
    }
    return p[p.length - 1];
  }

  function drawLink(g, link, upto, alpha) {
    g.beginPath();
    var want = upto * link.len, p = link.pts;
    g.moveTo(p[0][0], p[0][1]);
    for (var k = 1; k < p.length && want > 0; k++) {
      var seg = Math.abs(p[k][0] - p[k - 1][0]) + Math.abs(p[k][1] - p[k - 1][1]), u = seg ? Math.min(1, want / seg) : 1;
      g.lineTo(p[k - 1][0] + (p[k][0] - p[k - 1][0]) * u, p[k - 1][1] + (p[k][1] - p[k - 1][1]) * u);
      want -= seg;
    }
    g.lineWidth = 1;
    g.strokeStyle = rgba(TEAL, alpha);
    g.stroke();
  }

  // MARK: - Dockan: en plats per app, läst ur favoriternas lägen (home.js lägger dem i en rad i v4)

  function findSlots() {
    slots = [];
    var tiles = document.querySelectorAll('#tiles .tile');
    for (var i = 0; i < tiles.length; i++) {
      var t = tiles[i];
      if (t.style.display === 'none') continue;
      slots.push({x: parseFloat(t.style.left) || 0, y: parseFloat(t.style.top) || 0, w: t.offsetWidth || parseFloat(t.style.width) || 0});
    }
  }

  // MARK: - Statiska lagret (ritas om när datan ändras)

  function drawStatic() {
    var g = sctx;
    g.clearRect(0, 0, W, H);
    drawBackDecor(g);
    drawFrame(g);
    drawCore(g);
    for (var i = 0; i < (APPLE ? 0 : links.length); i++) {
      drawLink(g, links[i], 1, 0.32);
      var e = links[i].pts[links[i].pts.length - 1], s = links[i].pts[0];
      g.fillStyle = rgba(TEAL, 0.9);
      g.fillRect(e[0] - 3, e[1] - 3, 6, 6);
      g.beginPath(); g.arc(s[0], s[1], 3.5, 0, Math.PI * 2); g.fill();
    }
    if (nodes.cycles) drawCycles(g);
    if (nodes.week) drawWeek(g);
    if (mode.match) {   // matchdag: en bärnstensring runt kärnan och en etikett överst
      arc(g, R.outer + 22, 0, 360, 1.5, rgba(AMBER, 0.45));
      for (var mi = 0; mi < 72; mi++) tick(g, R.outer + 22, R.outer + (mi % 6 === 0 ? 34 : 28), mi * 5, 1, rgba(AMBER, mi % 6 === 0 ? 0.7 : 0.35));
    }
    drawWeatherBars(g);
    drawTags(g);
    drawDock(g);
  }

  /** Skärmens ram: tunna linjer längs kanterna, hörnmarkeringar, skalstreck (dekor). */
  function drawFrame(g) {
    var c = rgba(TEAL, 0.28), x0 = 36, x1 = W - 36, y0 = 78, y1 = H - 20, k;
    line(g, x0, y0, x1, y0, 1, c);
    // Hörn: korta, tjockare vinklar.
    g.strokeStyle = rgba(TEAL, 0.7); g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x0, y0 + 40); g.lineTo(x0, y0); g.lineTo(x0 + 40, y0);
    g.moveTo(x1 - 40, y0); g.lineTo(x1, y0); g.lineTo(x1, y0 + 40);
    g.moveTo(x0, y1 - 40); g.lineTo(x0, y1); g.lineTo(x0 + 40, y1);
    g.moveTo(x1 - 40, y1); g.lineTo(x1, y1); g.lineTo(x1, y1 - 40);
    g.stroke();
    // Kantlinjer med skalstreck.
    line(g, x0, y0 + 60, x0, y1 - 60, 1, rgba(TEAL, 0.14));
    line(g, x1, y0 + 60, x1, y1 - 60, 1, rgba(TEAL, 0.14));
    for (k = y0 + 80; k < y1 - 60; k += 24) {
      line(g, x0, k, x0 + (k % 120 === 0 ? 10 : 5), k, 1, rgba(TEAL, 0.35));
      line(g, x1, k, x1 - (k % 120 === 0 ? 10 : 5), k, 1, rgba(TEAL, 0.35));
    }
    // Mitten av överkanten: en skala med en nedsänkt del, som en ritnings rubrikfält.
    g.strokeStyle = rgba(TEAL, 0.45); g.lineWidth = 1;
    g.beginPath(); g.moveTo(CX - 300, y0); g.lineTo(CX - 280, y0 + 10); g.lineTo(CX + 280, y0 + 10); g.lineTo(CX + 300, y0); g.stroke();
    for (k = -26; k <= 26; k++) line(g, CX + k * 10, y0 + 10, CX + k * 10, y0 + (k % 5 === 0 ? 18 : 14), 1, rgba(TEAL, k % 5 === 0 ? 0.55 : 0.3));
    // Svagt koordinatnät bakom allt.
    g.fillStyle = rgba(DIM, 0.3);
    for (var x = 96; x < W - 60; x += 64) for (var y = 98; y < H - 40; y += 64) g.fillRect(x, y, 1.5, 1.5);
  }

  /** Kärnans data: veckoringen, dygnsringen med dagsljuset, mätarnas skalor och etiketter. */
  function drawCore(g) {
    var i, p;

    // Veckoringen: sju fält, i dag ljust, dagarnas namn utanför.
    for (i = 0; i < 7; i++) {
      var wd = (i + 1) % 7, from = i * (360 / 7) + 1.6, to = (i + 1) * (360 / 7) - 1.6, now = wd === model.day;
      arc(g, R.week, from, to, now ? 7 : 3, rgba(now ? TEAL : DIM, now ? 0.95 : 0.7));
      p = at(R.week + 17, (from + to) / 2);
      if (v5 && now) {   // v5: dagens fält bär datumet, böjt längs veckoringen (som tiden längs dygnsringen)
        var td = new Date();
        arcText(g, DAYS[wd] + ' ' + td.getDate() + ' ' + MON3[td.getMonth()], R.week + 17, (from + to) / 2, 14, rgba(ICE, 1), 600, 2);
      } else text(g, DAYS[wd], p[0], p[1], 12, rgba(TEAL, now ? 1 : 0.5), 'center', 600, 1.5);
    }

    // Dygnsringen: 24 timmar, dagsljuset i bärnsten, det som gått av dygnet, nu-punkten.
    arc(g, R.day, 0, 360, 1, rgba(DIM, 0.8));
    for (i = 0; i < 96; i++) tick(g, R.day - (i % 24 === 0 ? 12 : i % 4 === 0 ? 7 : 3), R.day, i * 3.75, i % 4 === 0 ? 1.5 : 1, rgba(TEAL, i % 24 === 0 ? 0.8 : i % 4 === 0 ? 0.45 : 0.2));
    for (i = 0; i < 4; i++) { p = at(R.day + 16, i * 90); text(g, two(i * 6), p[0], p[1], 12, rgba(TEAL, 0.75), 'center', 600, 1); }
    if (model.rise !== undefined) arc(g, R.day + 4, model.rise * 360, model.set * 360, 4, rgba(AMBER, 0.6));
    arc(g, R.day - 4, 0, model.dayFrac * 360, 2, rgba(TEAL, 0.8));
    // Arbetsdagen (O.R.T.I. Office, standard 07–16) som en ljus båge innanför dygnsringen, med streck vid start och slut;
    // bara de dagar som är arbetsdagar.
    var wd0 = window.Office && Office.get ? Office.get('day') : null, wdays = wd0 && wd0.days || [1, 2, 3, 4, 5];
    if (wdays.indexOf(new Date().getDay()) >= 0) {
      var hm = function (s, dflt) { var m = /^(\d{1,2}):(\d\d)$/.exec(s || ''); return m ? (+m[1] * 60 + +m[2]) / 1440 * 360 : dflt; };
      var w0 = hm(wd0 && wd0.start, 105), w1 = hm(wd0 && wd0.end, 240);
      if (w1 > w0) {
        arc(g, R.day - 11, w0, w1, 3, rgba(ICE, 0.55));
        tick(g, R.day - 16, R.day - 6, w0, 1.5, rgba(ICE, 0.8));
        tick(g, R.day - 16, R.day - 6, w1, 1.5, rgba(ICE, 0.8));
      }
    }
    // Nu-punkten ritas varje sekund i drawCoreDyn, så att tiden alltid står vid den.

    // Utemätaren (höger, 50°–130°): skala −20…+30 °C, dagens min–max som ett band. Visaren ritas per bildruta.
    arc(g, R.gauge, 50, 130, 1.5, rgba(DIM, 0.9));
    for (i = TEMP_LO; i <= TEMP_HI; i += 5) {
      var dg = tempDeg(i);
      tick(g, R.gauge, R.gauge + (i % 10 === 0 ? 14 : 8), dg, i === 0 ? 2 : 1, rgba(TEAL, i === 0 ? 0.9 : 0.5));
    }
    p = at(R.gauge + 28, tempDeg(TEMP_HI)); text(g, deg(TEMP_HI), p[0], p[1], 12, rgba(TEAL, 0.6), 'center', 600);
    p = at(R.gauge + 28, tempDeg(TEMP_LO)); text(g, deg(TEMP_LO), p[0], p[1], 12, rgba(TEAL, 0.6), 'center', 600);
    p = at(R.gauge + 22, tempDeg(0)); text(g, '0', p[0] + 6, p[1], 12, rgba(TEAL, 0.8), 'left', 600);
    if (model.max !== undefined) arc(g, R.gauge - 7, tempDeg(clampT(model.max)), tempDeg(clampT(model.min)), 4, rgba(TEAL, 0.35));
    p = at(R.gauge + 28, 50); text(g, 'UTE', p[0], p[1] - 22, 13, rgba(TEAL, 0.85), 'center', 600, 3);

    // Matchmätaren (vänster, 230°–310°): dagar kvar till nästa match, 14 dagar längst ner, avspark högst upp.
    arc(g, R.gauge, 230, 310, 1.5, rgba(DIM, 0.9));
    for (i = 0; i <= 14; i++) tick(g, R.gauge, R.gauge + (i % 7 === 0 ? 14 : 8), matchDeg(i), 1, rgba(TEAL, 0.5));
    p = at(R.gauge + 28, matchDeg(14)); text(g, '14 D', p[0], p[1], 12, rgba(TEAL, 0.6), 'center', 600);
    p = at(R.gauge + 28, matchDeg(0)); text(g, '0 D', p[0], p[1], 12, rgba(TEAL, 0.6), 'center', 600);
    p = at(R.gauge + 28, 310); text(g, 'MATCH', p[0], p[1] - 22, 13, rgba(AMBER, model.match ? 0.85 : 0.4), 'center', 600, 3);
  }

  /**
   * O.R.T.I. Office (bara jobbets TV): arbetsdagen i den nedre, lediga bågen av mätarringen (150°–210°, vänster till
   * höger som UTE och MATCH): förloppet med visare, dagens möten som streck innanför (gjorda ljusa, pågående vita,
   * kommande svaga), och under bågen dagens siffror. Uppgifterna kommer från Prestanda.ring() (prestanda.js).
   */
  var work = null, workAt = 0;
  function workDeg(f) { return 210 - Math.max(0, Math.min(1, f)) * 60; }
  function drawWork(g, t) {
    if (t - workAt > 2000 || t < workAt) { workAt = t; work = window.Prestanda && Prestanda.ring ? Prestanda.ring() : null; }
    var w = work, i, p;
    if (!w) return;
    var r = R.gauge;
    arc(g, r, 150, 210, 1.5, rgba(DIM, 0.9));
    var hrs = Math.round(w.hours * 60);
    for (i = 0; i <= hrs; i += 60) {
      var edge = i === 0 || i + 60 > hrs;
      tick(g, r, r + (edge ? 14 : 8), workDeg(i / hrs), 1, rgba(TEAL, edge ? 0.7 : 0.45));
    }
    p = at(r - 22, workDeg(0)); text(g, w.start, p[0], p[1], 12, rgba(TEAL, 0.6), 'center', 600);
    p = at(r - 22, workDeg(1)); text(g, w.end, p[0], p[1], 12, rgba(TEAL, 0.6), 'center', 600);
    for (i = 0; i < w.meetings.length; i++) {
      var m = w.meetings[i], m0 = workDeg(m.b) + 0.35, m1 = workDeg(m.a) - 0.35;
      if (m1 <= m0) m1 = m0 + 0.4;
      arc(g, r - 9, m0, m1, 5, m.st === 'now' ? rgba(ICE, 0.6) : m.st === 'done' ? rgba(TEAL, 0.75) : rgba(TEAL, 0.28));
    }
    var wd = workDeg(w.frac);
    if (w.frac > 0) arc(g, r, wd, 210, 4, rgba(TEAL, 0.8));
    if (w.started && !w.over) tick(g, r - 18, r + 18, wd, 2.5, rgba(ICE, 1));
    // Under bågen, på en mörk platta som taggarna bredvid: rubriken med dagens procent, sedan möten, uppdrag och fokustid.
    var y = CY + r + 36, title = w.eod || w.over ? 'DAGENS RESULTAT' : 'ARBETSDAG', val = Math.round(w.frac * 100) + ' %';
    g.font = '600 13px Inter, Helvetica Neue, Arial, sans-serif';
    var tw = 0;
    for (i = 0; i < title.length; i++) tw += g.measureText(title.charAt(i)).width + 3;
    g.font = '500 16px Inter, Helvetica Neue, Arial, sans-serif';
    var vw = g.measureText(val).width, x0 = CX - (tw + 10 + vw) / 2;
    var parts = [];
    if (w.meet) parts.push('MÖTEN ' + w.meet.done + '/' + w.meet.planned);
    if (w.tasks) parts.push('UPPDRAG ' + w.tasks.done + '/' + (w.tasks.done + w.tasks.left));
    if (w.focus >= 60000) parts.push('FOKUS ' + Math.round(w.focus / 60000) + ' MIN');
    var sub = parts.join('  ·  '), sw = 0;
    g.font = '600 12px Inter, Helvetica Neue, Arial, sans-serif';
    for (i = 0; i < sub.length; i++) sw += g.measureText(sub.charAt(i)).width + 1.5;
    var bw = Math.max(tw + 10 + vw, sw) + 36;
    g.fillStyle = 'rgba(6, 17, 29, 0.88)';
    g.fillRect(CX - bw / 2, y - 16, bw, parts.length ? 56 : 32);
    g.fillStyle = rgba(TEAL, 0.9);
    g.fillRect(CX - bw / 2, y - 16, 2, parts.length ? 56 : 32);
    text(g, title, x0, y, 13, rgba(TEAL, 0.85), 'left', 600, 3);
    text(g, val, x0 + tw + 10, y, 16, rgba(ICE, 1), 'left', 500);
    if (parts.length) text(g, sub, CX, y + 23, 12, rgba(TEAL, 0.75), 'center', 600, 1.5);
  }

  /** Värdet vid visarens spets, utanför skalan. */
  function needleLabel(g, d, s, color, dir) {
    var p = at(R.gauge + 30, d);
    text(g, s, p[0] + dir * 6, p[1], 16, rgba(color, 1), dir > 0 ? 'left' : 'right', 500, 1);
  }

  function clampT(t) { return Math.max(TEMP_LO, Math.min(TEMP_HI, t)); }
  function tempDeg(t) { return 130 - (t - TEMP_LO) / (TEMP_HI - TEMP_LO) * 80; }
  function matchDeg(days) { return 230 + (14 - days) / 14 * 80; }

  /** Tre cykelmätare: dygnet, veckan och året, hur långt de har gått. */
  function drawCycles(g) {
    tag(g, 'CYKLER  ::  TID', LX, GAUGE_Y - 96, LW);
    var list = [['DYGNET', model.dayFrac], ['VECKAN', model.weekFrac], ['ÅRET', model.yearFrac]];
    for (var i = 0; i < list.length; i++) {
      var x = LX + 72 + i * 143, y = GAUGE_Y, f = list[i][1];
      arcAt(g, x, y, GAUGE_R, 0, 360, 1, rgba(DIM, 0.9));
      for (var k = 0; k < 40; k++) tickAt(g, x, y, GAUGE_R + 5, GAUGE_R + (k % 10 === 0 ? 11 : 8), k * 9, 1, rgba(TEAL, k % 10 === 0 ? 0.6 : 0.25));
      arcAt(g, x, y, GAUGE_R - 6, 0, f * 360, 6, rgba(TEAL, 0.85));
      arcAt(g, x, y, GAUGE_R - 16, 0, 360, 1, rgba(DIM, 0.6));
      text(g, Math.round(f * 100) + '', x, y - 2, 26, rgba(ICE, 0.95), 'center', 300);
      text(g, '%', x, y + 20, 11, rgba(TEAL, 0.7), 'center', 600, 1);
      text(g, list[i][0], x, y + GAUGE_R + 26, 13, rgba(TEAL, 0.8), 'center', 600, 2.5);
    }
  }

  /** Veckans tidslinje: 7 dagar × 24 timmar, timmarna som gått lysande, nästa match markerad. */
  function drawWeek(g) {
    var now = new Date(), how = model.hourOfWeek, step = LW / 168, y = WEEK_Y;
    tag(g, 'VECKA ' + week(now) + '  ::  ' + Math.round(model.weekFrac * 100) + ' %', LX, y - 70, LW);
    for (var h = 0; h < 168; h++) {
      var dayStart = h % 24 === 0;
      g.fillStyle = h < how ? rgba(TEAL, 0.6) : h === how ? rgba(ICE, 1) : rgba(DIM, 0.45);
      g.fillRect(LX + h * step, y - (dayStart ? 8 : 0), 1.6, dayStart ? 30 : (h % 6 === 0 ? 22 : 16));
    }
    for (var d = 0; d < 7; d++) text(g, DAYS[(d + 1) % 7], LX + d * 24 * step + 3, y + 38, 12, rgba(TEAL, d === model.wday ? 1 : 0.45), 'left', 600, 1.5);
    if (model.match) {
      var monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - model.wday).getTime(), mh = Math.floor((model.match.start - monday) / 3600000);
      if (mh >= 0 && mh < 168) {
        g.fillStyle = rgba(AMBER, 1);
        g.fillRect(LX + mh * step - 2, y - 16, 5, 40);
        text(g, 'MATCH', LX + mh * step + 8, y - 12, 11, rgba(AMBER, 1), 'left', 600, 1.5);
      }
    }
  }

  /** Temperaturen de närmaste timmarna, i atmosfärnoden (holo4.css lämnar plats mellan nuläget och dagarna). */
  function drawWeatherBars(g) {
    var b = box('wxtop'), hours = document.querySelector('#wxtop .hours');
    if (!b || !model.hours || !model.hours.length) return;
    var top = b.y + (hours ? hours.offsetTop : 200) - 112, x0 = b.x + 18, w = b.w - 36, n = model.hours.length, i;
    var maxT = -99, minT = 99;
    for (i = 0; i < n; i++) { maxT = Math.max(maxT, model.hours[i].temp); minT = Math.min(minT, model.hours[i].temp); }
    var span = Math.max(4, maxT - minT), cw = w / n;
    text(g, 'TIMMAR  ::  ' + n + ' H', x0, top + 4, 12, rgba(TEAL, 0.7), 'left', 600, 2.5);
    line(g, x0, top + 82, x0 + w, top + 82, 1, rgba(TEAL, 0.3));
    for (i = 0; i < n; i++) {
      var hv = model.hours[i], bh = 8 + (hv.temp - minT) / span * 36, xx = x0 + i * cw + cw * 0.28, bw = cw * 0.44;
      g.fillStyle = rgba(TEAL, 0.12);
      g.fillRect(xx, top + 82 - 44, bw, 44);
      g.fillStyle = rgba(TEAL, 0.7);
      g.fillRect(xx, top + 82 - bh, bw, bh);
      text(g, deg(hv.temp), xx + bw / 2, top + 82 - bh - 11, 13, rgba(ICE, 0.9), 'center', 500);
      text(g, two(new Date(hv.at).getHours()), xx + bw / 2, top + 95, 12, rgba(TEAL, 0.6), 'center', 600, 1);
    }
  }

  /**
   * Taggarnas tidslinjer: tiden kvar till matchen och till nedräkningen (30 dagar). Matchen: 14 dagar; det sista
   * dygnet 24 timmar och den sista timmen 12 × 5 minuter, så att den räknar ned ända till avspark.
   */
  function drawTags(g) {
    var b = box('barcapill'), c, cells, cw = 7, gap = 4, i, x0, lit;
    if (b && model.match) {
      var left = Math.max(0, model.match.start - Date.now()), n, label;
      if (left >= 86400000) { cells = 14; n = Math.ceil(left / 86400000); label = n + ' D'; }
      else if (left >= 3600000) {
        cells = 24; cw = 4; gap = 3; n = Math.ceil(left / 3600000);
        label = Math.floor(left / 3600000) + ' H ' + two(Math.floor(left / 60000) % 60) + ' MIN';
      } else { cells = 12; n = Math.ceil(left / 300000); label = Math.ceil(left / 60000) + ' MIN'; }
      x0 = b.x + b.w - cells * (cw + gap) + gap;
      for (c = 0; c < cells; c++) {
        lit = cells - 1 - c < n;
        g.fillStyle = lit ? rgba(AMBER, cells - 1 - c === n - 1 ? 0.95 : 0.65) : rgba(DIM, 0.45);
        g.fillRect(x0 + c * (cw + gap), b.y + b.h + 12, cw, 7);
      }
      text(g, label, x0 - 10, b.y + b.h + 16, 12, rgba(AMBER, 0.9), 'right', 600, 1.5);
      cw = 7; gap = 4;
    }
    b = box('countdown');
    if (b && model.countdown) {
      cells = 30; cw = 4; gap = 3;
      x0 = b.x;
      for (c = 0; c < cells; c++) {
        lit = c < Math.min(cells, model.countdown.days);
        g.fillStyle = lit ? rgba(AMBER, c === 0 ? 0.95 : 0.6) : rgba(DIM, 0.45);
        g.fillRect(x0 + c * (cw + gap), b.y + b.h + 12, cw, 7);
      }
      text(g, 'T−' + model.countdown.days + ' D', x0 + cells * (cw + gap) + 8, b.y + b.h + 16, 12, rgba(AMBER, 0.9), 'left', 600, 1.5);
    }
  }

  /** Dockan: en tunn bas med en skåra i mitten, en etikett, en plattform under varje app. */
  function drawDock(g) {
    if (!slots.length) return;
    var x0 = slots[0].x - 40, x1 = slots[slots.length - 1].x + slots[slots.length - 1].w + 40, y = 1050, top = slots[0].y - 20;
    tag(g, 'FAVORITER  ::  ' + slots.length, x0, top - 34, Math.min(360, x1 - x0));
    g.strokeStyle = rgba(TEAL, 0.45); g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x0, top + 20); g.lineTo(x0, y - 12); g.lineTo(x0 + 12, y);
    g.lineTo(CX - 120, y); g.lineTo(CX - 108, y - 6); g.lineTo(CX + 108, y - 6); g.lineTo(CX + 120, y);
    g.lineTo(x1 - 12, y); g.lineTo(x1, y - 12); g.lineTo(x1, top + 20);
    g.stroke();
    line(g, x1 - 120, top, x1, top, 1, rgba(TEAL, 0.25));
    for (var i = 0; i < slots.length; i++) {
      var s = slots[i], cx = s.x + s.w / 2;
      line(g, s.x - 6, s.y + s.w + 36, s.x + s.w + 6, s.y + s.w + 36, 1, rgba(TEAL, 0.3));
      line(g, cx, s.y + s.w + 32, cx, s.y + s.w + 40, 1, rgba(TEAL, 0.5));
    }
  }

  // MARK: - Lagren som rör sig: förritade en gång, sedan bara vridna och flyttade (grafikkretsen gör jobbet)
  //
  // Inget ritas om per bildruta. Ringarna, partiklarna, svepet och snurrorna är färdiga canvas som motorn vrider med
  // transform; pulserna, dockans svep och siktet är små element som flyttas. Bara kärnans lilla canvas (sekundringen
  // och visarna) ritas om, en gång i sekunden eller medan en visare glider. Allt uppdateras i motorns takt (Auto:
  // 30 bilder/s, 15 om TV:n inte hinner med), inte i skärmens 60.

  var movers = [], lastTurn = 0;   // {e, period (s), dir, breath (s)}: vrids i frame()

  function spin(e, periodS, dir, breathS) {
    e.style.webkitTransformOrigin = e.style.transformOrigin = '50% 50%';
    movers.push({e: e, period: periodS, dir: dir, breath: breathS || 0, last: ''});
    return e;
  }

  var painted = [];   // [canvas, rita]: ritas om när färgerna byts (Barça-läget)
  function ringLayer(cls, size, draw, parent) {
    var c = el('canvas', 'h4-ring ' + cls, parent || root);
    c.width = c.height = size;
    c.style.width = c.style.height = size + 'px';
    c.style.left = (CX - size / 2) + 'px';
    c.style.top = (CY - size / 2) + 'px';
    var paint = function () {
      var g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, size, size);
      g.translate(size / 2 - CX, size / 2 - CY);
      draw(g);
    };
    paint();
    painted.push(paint);
    return c;
  }

  /** Byter färgerna ('std' eller 'barca') och ritar om ringarna; det statiska lagret ritas om vid nästa refresh. */
  function setPalette(name) {
    if (name === palette) return;
    palette = name;
    var p = PALETTE[name];
    TEAL = p[0]; DIM = p[1]; ICE = p[2]; AMBER = p[3];
    GOLD = p[4] || GOLD0; SBLUE = p[5] || SBLUE0; hudStatic = null;   // atomens HUD-ring (v5): ritas om med nästa bild
    for (var i = 0; i < painted.length; i++) painted[i]();
    if (root) buildOrbits(q.orbits < 0 ? 1 : q.orbits);
    lastSec = -1;
  }

  /** Dekor som inte rör sig (bakersta ringen, fenorna): ritas i det statiska lagret. */
  function drawBackDecor(g) {
    var i, c0;
    arc(g, 480, 0, 360, 1, rgba(DIM, 0.35));
    var parts = [[10, 64], [118, 150], [196, 262], [300, 336]];
    for (i = 0; i < parts.length; i++) arc(g, 462, parts[i][0], parts[i][1], 1.5, rgba(TEAL, 0.22));
    for (i = 0; i < 120; i++) tick(g, 488, 494, i * 3, 1, rgba(TEAL, i % 10 === 0 ? 0.4 : 0.15));
    for (var side = 0; side < 2; side++) {
      c0 = side * 180;
      for (i = -8; i <= 8; i++) tick(g, 328, i % 4 === 0 ? 356 : 344, c0 + i * 1.6, 1, rgba(TEAL, i % 4 === 0 ? 0.45 : 0.24));
      arc(g, 362, c0 - 16, c0 + 16, 1, rgba(TEAL, 0.38));
      arc(g, 322, c0 - 22, c0 - 14, 5, rgba(TEAL, 0.25));
      arc(g, 322, c0 + 14, c0 + 22, 5, rgba(TEAL, 0.25));
    }
  }

  function buildRings() {
    // Konsoler och fin skala (moturs): böjda klamrar, trianglar mot kärnan, skalstreck mellan dygnsringen och mätarna.
    spin(ringLayer('r4-a', 860, function (g) {
      for (var i = 0; i < 4; i++) {
        var c0 = 45 + i * 90;
        arc(g, 404, c0 - 22, c0 + 22, 2, rgba(TEAL, 0.5));
        tick(g, 396, 412, c0 - 22, 2, rgba(TEAL, 0.5));
        tick(g, 396, 412, c0 + 22, 2, rgba(TEAL, 0.5));
        arc(g, 396, c0 - 8, c0 + 8, 6, rgba(TEAL, 0.25));
      }
      for (var j = 0; j < 8; j++) {
        var a = rad(j * 45), b = rad(j * 45 - 2.2), cc = rad(j * 45 + 2.2);
        g.fillStyle = rgba(TEAL, 0.55);
        g.beginPath();
        g.moveTo(CX + Math.cos(a) * 386, CY + Math.sin(a) * 386);
        g.lineTo(CX + Math.cos(b) * 398, CY + Math.sin(b) * 398);
        g.lineTo(CX + Math.cos(cc) * 398, CY + Math.sin(cc) * 398);
        g.closePath(); g.fill();
      }
      for (var k = 0; k < 180; k++) tick(g, 280, k % 5 === 0 ? 292 : 286, k * 2, 1, rgba(TEAL, k % 5 === 0 ? 0.45 : 0.2));
      arc(g, 296, 0, 360, 1, rgba(DIM, 0.5));
    }), 270, -1);
    // Yttre segmentringen (medurs): långa bågar med luckor, block och en tät skala.
    spin(ringLayer('r4-outer', 790, function (g) {
      var parts = [[6, 52], [64, 70], [82, 168], [186, 232], [244, 250], [262, 352]];
      for (var i = 0; i < parts.length; i++) arc(g, R.outer, parts[i][0], parts[i][1], 1.5, rgba(TEAL, 0.55));
      for (var j = 0; j < 16; j++) arc(g, R.outer - 9, 10 + j * 22.5, 13 + j * 22.5, 8, rgba(TEAL, 0.4));
      for (var k = 0; k < 10; k++) arc(g, R.outer + 9, 172 + k * 1.4, 172.7 + k * 1.4, 8, rgba(TEAL, 0.45));
      for (var m = 0; m < 10; m++) arc(g, R.outer + 9, 352 - m * 1.4, 352.7 - m * 1.4, 8, rgba(TEAL, 0.45));
    }), 160, 1);
    // Inre: streckad ring och små punkter innanför sekundringen; andas.
    spin(ringLayer('r4-inner', 360, function (g) {
      for (var i = 0; i < 72; i++) arc(g, 160, i * 5, i * 5 + 2.5, 1.5, rgba(TEAL, 0.35));
      for (var k = 0; k < 4; k++) arc(g, 152, k * 90 + 20, k * 90 + 70, 2, rgba(TEAL, 0.4));
      for (var j = 0; j < 24; j++) { var p = at(144, j * 15); g.fillStyle = rgba(TEAL, j % 6 ? 0.3 : 0.8); g.fillRect(p[0] - 1, p[1] - 1, 2.5, 2.5); }
    }), 80, 1, 8);
    // Bakom klockan: svaga ekrar.
    spin(ringLayer('r4-spokes', 300, function (g) {
      for (var i = 0; i < 12; i++) tick(g, 70, i % 3 === 0 ? 136 : 118, i * 30 + 15, 1, rgba(TEAL, 0.12));
      arc(g, 64, 0, 360, 1, rgba(TEAL, 0.1));
      for (var k = 0; k < 4; k++) arc(g, 100, k * 90 + 30, k * 90 + 60, 3, rgba(TEAL, 0.1));
    }), 120, -1);
  }

  /** Partiklar i en lutande bana: en ring med prickar, hoptryckt på höjden av sitt hölje och vriden inuti det. */
  var orbits = [];
  function buildOrbits(n) {
    for (var o = 0; o < orbits.length; o++) if (orbits[o].parentNode) orbits[o].parentNode.removeChild(orbits[o]);
    orbits = [];
    var keep = [];
    for (var m = 0; m < movers.length; m++) if (!movers[m].orbit) keep.push(movers[m]);
    movers = keep;
    if (!root) return;
    var specs = [[0.62, 230, 1, 40], [0.8, 330, -1, 30]];
    for (var i = 0; i < n && i < specs.length; i++) {
      var size = 1060, holder = el('div', 'h4-orbit', null);
      holder.style.left = (CX - size / 2) + 'px';
      holder.style.top = (CY - size / 2) + 'px';
      holder.style.width = holder.style.height = size + 'px';
      holder.style.webkitTransform = holder.style.transform = 'scaleY(' + specs[i][0] + ')';
      root.insertBefore(holder, stat);
      var c = el('canvas', 'h4-ring', holder);
      c.width = c.height = size;
      c.style.left = c.style.top = '0px';
      c.style.width = c.style.height = size + 'px';
      var g = c.getContext('2d');
      for (var k = 0; k < specs[i][3]; k++) {
        var r = 410 + Math.random() * 110, a = Math.random() * Math.PI * 2, sz = 1 + Math.random() * 1.6;
        g.fillStyle = rgba(TEAL, 0.15 + Math.random() * 0.45);
        g.fillRect(size / 2 + Math.cos(a) * r - sz / 2, size / 2 + Math.sin(a) * r - sz / 2, sz, sz);
      }
      spin(c, specs[i][1], specs[i][2]);
      movers[movers.length - 1].orbit = true;
      orbits.push(holder);
    }
  }

  /** Svepet runt kärnan och snurrorna på cykelmätarna: små förritade canvas. */
  var sweepEl = null;
  function buildSweep() {
    sweepEl = spin(ringLayer('r4-sweep', 440, function (g) {
      for (var k = 0; k < 5; k++) arc(g, 186 + k * 4, -30 + k * 4, 0, 4, rgba(TEAL, 0.03 + k * 0.02));
    }), 10, 1);
    for (var i = 0; i < 3; i++) {
      var x = LX + 72 + i * 143, size = 140, c = el('canvas', 'h4-ring', root);
      c.width = c.height = size;
      c.style.left = (x - size / 2) + 'px';
      c.style.top = (GAUGE_Y - size / 2) + 'px';
      c.style.width = c.style.height = size + 'px';
      (function (c, size) {
        var paint = function () { var g = c.getContext('2d'); g.clearRect(0, 0, size, size); arcAt(g, size / 2, size / 2, GAUGE_R + 8, 0, 14, 3, rgba(TEAL, 0.55)); };
        paint(); painted.push(paint);
      })(c, size);
      spin(c, 6 + i * 2.5, 1);
      spinEls.push(c);
    }
  }

  // MARK: - Kärnans lilla canvas: sekundringen och mätarnas visare

  var CORE_W = 900, CORE_H = 760, core = null, cctx = null, lastSec = -1;

  function drawCoreDyn(t, dt) {
    var g = cctx, moving = false;
    g.save();
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.clearRect(0, 0, CORE_W, CORE_H);
    g.translate(CORE_W / 2 - CX, CORE_H / 2 - CY);
    var d = new Date(t), sec = d.getSeconds();
    for (var s = 0; s < 60 && !v5; s++) {   // v5: segmentringen runt atomen står där (holo4 drawHud)
      var cur = s === sec;
      arc(g, R.sec, s * 6 + 0.9, s * 6 + 5.1, cur ? 8 : 4, rgba(cur ? ICE : mode.match ? AMBER : TEAL, cur ? 1 : s < sec ? 0.5 : 0.1));
    }
    if (model.temp !== undefined) {
      var tt = clampT(model.temp);
      needle.temp = needle.temp === null ? TEMP_LO : needle.temp + (tt - needle.temp) * Math.min(1, dt * 2.2);
      if (Math.abs(tt - needle.temp) < 0.02) needle.temp = tt; else moving = true;
      var td = tempDeg(needle.temp);
      arc(g, R.gauge, td, 130, 4, rgba(TEAL, 0.8));
      tick(g, R.gauge - 16, R.gauge + 18, td, 2.5, rgba(ICE, 1));
      needleLabel(g, td, deg(model.temp), ICE, 1);
    }
    if (model.match) {
      var days = Math.max(0, Math.min(14, (model.match.start - t) / 86400000));
      needle.match = needle.match === null ? 14 : needle.match + (days - needle.match) * Math.min(1, dt * 2.2);
      if (Math.abs(days - needle.match) < 0.005) needle.match = days; else moving = true;
      var md = matchDeg(needle.match);
      arc(g, R.gauge, 230, md, 4, rgba(AMBER, 0.85));
      tick(g, R.gauge - 16, R.gauge + 18, md, 2.5, rgba(AMBER, 1));
      var left = Math.max(0, model.match.start - t), dl = Math.floor(left / 86400000), hl = Math.floor(left / 3600000) % 24;
      needleLabel(g, md, (dl ? dl + ' D ' : '') + hl + ' H', AMBER, -1);
    }
    drawWork(g, t);
    // Nu-punkten på dygnsringen (00 överst, medurs) följer klockan; i v5 står tiden böjd vid den, i samma stil som datumet.
    var hh = d.getHours(), mm = d.getMinutes(), nowDeg = (hh * 3600 + mm * 60 + sec) / 86400 * 360, np = at(R.day, nowDeg);
    g.fillStyle = rgba(ICE, 1);
    g.beginPath(); g.arc(np[0], np[1], 4.5, 0, Math.PI * 2); g.fill();
    if (v5) arcText(g, two(hh) + ':' + two(mm), R.day + 30, nowDeg, 14, rgba(ICE, 1), 600, 2);
    g.restore();
    lastSec = sec;
    return moving;
  }

  // MARK: - v5: atomen i mitten, levande med O.R.T.I.:s tillstånd (karna.js)
  //
  // Lagren (bakifrån): HUD-ringarna (a5-hud, ritas här), banorna, filamenten, kärnans mjuka glöd, kärnan och
  // elektronerna. Allt följer samma fas och puls ur OrtiKarna.frame(): elektronerna och filamenten vrids med fasen,
  // kärnan andas/pulserar med pulsen, ringens segment och markörer följer läget (vila, lyssnar, tänker, pratar, fel).
  // Färgerna är identitetens: stålblått och isblått i ringarna, dämpat champagneguld i kärnan och när han lyssnar.

  var HUD = 480, HC = HUD / 2, hud = null, hctx = null, hudStatic = null, atomGlow = null, atomFil = null, atomOrb = null;
  var karnaLast = 0, kf = null, atomCss = {};
  // Förhandsvisningens dämpade toner (orti-animation.html): champagneguld och mjukt stålblått.
  var STEEL = '72, 124, 156', GOLD = '199, 164, 110', SBLUE = '112, 164, 191', SEG = 24;
  var GOLD0 = GOLD, SBLUE0 = SBLUE;   // originalets färger (ringtemat Original, Barça, larm)

  function buildAtom() {
    atom = el('div', '', document.getElementById('top'));
    atom.id = 'h4atom';
    hud = el('canvas', 'a5-hud', atom);
    hud.width = hud.height = HUD;
    hctx = hud.getContext('2d');
    atomWrap = el('div', 'a5-wrap', atom);
    var names = ['orbits', 'fil', 'glow', 'core'];
    for (var i = 0; i < names.length; i++) {
      var im = names[i] === 'glow' ? el('div', 'a5-glow', atomWrap) : el('img', 'a5-' + names[i], atomWrap);
      if (names[i] !== 'glow') { im.src = 'atom/' + names[i] + '.webp'; im.alt = ''; }
      if (names[i] === 'core') atomCore = im;
      if (names[i] === 'fil') atomFil = im;
      if (names[i] === 'orbits') atomOrb = im;
      if (names[i] === 'glow') atomGlow = im;
    }
    var c = el('canvas', 'a5-el', atomWrap);
    c.width = c.height = ATOM;
    actx = c.getContext('2d');
    atomSprite = new Image();
    atomSprite.src = 'atom/electron.png';
    if (window.OrtiKarna) setClass(atom, 'live', true);   // kärnan och filamenten drivs härifrån, inte av CSS
  }

  function atomAt(a) {
    var x = Math.cos(a) * ARX, y = Math.sin(a) * ARY, h = ATOM / 2;
    return [h + x * Math.cos(AROT) - y * Math.sin(AROT), h + x * Math.sin(AROT) + y * Math.cos(AROT)];
  }

  /** HUD-ringarnas fasta delar (som förhandsvisningen): tunna cirklar, en fin skala med var åttonde streck längre, och
   *  fyra guldnoder på diagonalerna med korta förbindelselinjer ut mot ringarna. */
  function paintHudStatic() {
    hudStatic = document.createElement('canvas');
    hudStatic.width = hudStatic.height = HUD;
    var g = hudStatic.getContext('2d'), k;
    g.translate(HC - CX, HC - CY);
    arc(g, 178, 0, 360, 0.8, rgba(SBLUE, 0.15));
    arc(g, 155, 0, 360, 0.8, rgba(SBLUE, 0.15));
    arc(g, 136, 0, 360, 0.8, rgba(SBLUE, 0.15));
    for (k = 0; k < 96; k++) tick(g, 170, k % 8 ? 173 : 176, k * 3.75, 0.8, rgba(SBLUE, k % 8 ? 0.14 : 0.3));
    for (k = 0; k < 4; k++) {
      var dg = 45 + k * 90, np = at(184, dg), sx = k === 0 || k === 1 ? 1 : -1, sy = k === 0 || k === 3 ? -1 : 1;
      var gl = g.createRadialGradient(np[0], np[1], 0, np[0], np[1], 8);
      gl.addColorStop(0, rgba(GOLD, 0.14)); gl.addColorStop(1, rgba(GOLD, 0));
      g.fillStyle = gl; g.fillRect(np[0] - 8, np[1] - 8, 16, 16);
      g.fillStyle = rgba(GOLD, 0.6);
      g.beginPath(); g.arc(np[0], np[1], 1.8, 0, Math.PI * 2); g.fill();
      g.strokeStyle = rgba(GOLD, 0.3); g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(np[0], np[1]); g.lineTo(np[0] + sx * 16, np[1]); g.lineTo(np[0] + sx * 28, np[1] + sy * 10); g.stroke();
    }
  }

  /** Vinkeln (grader, 0 uppåt, medurs) från kärnan till en punkt i atomens 480-rutor. */
  function atomDeg(p) { var d = Math.atan2(p[1] - ATOM / 2, p[0] - ATOM / 2) * 180 / Math.PI + 90; return (d + 360) % 360; }

  /** Ringarna, markörerna och ljudvågen efter läget; f = OrtiKarna.frame(). Allt läser samma utjämnade nivåer. */
  function drawHud(f, eDeg) {
    var g = hctx, w = f.w, k, i, lvl = w.speaking * f.voice + w.listening * f.mic;
    if (!hudStatic) paintHudStatic();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, HUD, HUD);
    g.drawImage(hudStatic, 0, 0);
    g.translate(HC - CX, HC - CY);
    g.lineCap = 'butt';
    // Segmentringen: 24 block, vart sjätte i guld; vrids med kärnans klocka (karna.js). Lägena lägger ljus ovanpå:
    // lyssnar = guld som krusar med mikrofonen, tänker = svep som följer elektronerna, talar = blocken följer rösten.
    // Lägesfärgen (Yuri 2026-12-05, installerad 2026-12-09): med ugglan vald visar segmentringen O.R.T.I.:s läge med en
    // egen färg per läge (uggla.js ringColor). Bara färgen och ljusstyrkan; rörelse, block och tider är desamma.
    var lc = window.OrtiUgglaLage && OrtiUgglaLage.ringColor ? OrtiUgglaLage.ringColor() : null;
    var rot = f.ring * 180 / Math.PI, lit = f.calm ? Math.round(SEG * (w.listening * (0.15 + 0.85 * f.mic) + w.speaking * (0.15 + 0.85 * f.voice) + w.thinking * 0.5)) : 0;
    for (k = 0; k < SEG; k++) {
      var d0 = k * 15 + rot, mid = ((d0 + 5) % 360 + 360) % 360, gold = k % 6 === 0;
      var a = gold ? 0.5 : 0.24, boost = 0;
      if (f.calm) { if (k < lit / 2 || SEG - k <= lit / 2) boost = 0.3; }
      else {
        if (w.listening > 0.01) boost += w.listening * 0.45 * (f.hist[k < 12 ? k : 23 - k] || 0);
        if (w.thinking > 0.01) for (i = 0; i < 2; i++) { var back = ((eDeg[i] - mid) % 360 + 360) % 360; if (back < 120) boost += w.thinking * 0.4 * Math.exp(-back / 40); }
        if (w.speaking > 0.01) boost += w.speaking * 0.4 * f.voice * (0.55 + 0.45 * Math.sin(k * 0.9 + f.phase * 5));
      }
      if (w.error > 0.01 && !gold) a *= 1 - 0.5 * w.error;
      var col = gold || (w.listening > 0.5 && boost > 0.08) ? GOLD : SBLUE;
      if (lc) { col = lc; a = Math.max(a, gold ? 0.62 : 0.44); }
      arc(g, 164, d0, d0 + 10.3, 6, rgba(col, Math.min(0.72, a + boost).toFixed(3)));
    }
    // De fyra inre bågarna (r 146), moturs: två i guld, två i blått
    for (k = 0; k < 4; k++) {
      var b0 = k * 90 + f.arcs * 180 / Math.PI;
      arc(g, 146, b0, b0 + 32, 2, rgba(k % 2 ? GOLD : SBLUE, (0.35 + 0.08 * f.act).toFixed(3)));
    }
    // Rörliga punkter: två på den inre cirkeln vid elektronerna
    if (!f.calm) {
      for (i = 0; i < 2; i++) {
        var mp = at(136, eDeg[i]);
        g.fillStyle = rgba(i ? SBLUE : GOLD, (0.5 + 0.2 * f.pulse).toFixed(3));
        g.beginPath(); g.arc(mp[0], mp[1], 2, 0, Math.PI * 2); g.fill();
      }
    }
    // Ljudvågen under ringarna: 35 staplar, nyast i mitten och äldre utåt (aktivitetens historik, var 40:e ms), en låg
    // grundlinje i vila och när den tänker. Höjden följer bara riktiga nivåer (rösten som spelas, mikrofonen).
    var wy = CY + 190, n = 35;
    g.lineCap = 'round';
    for (k = 0; k < n; k++) {
      var off = Math.abs(k - 17), env = Math.sin((k + 1) / (n + 1) * Math.PI), hv = f.calm ? lvl : (f.hist[Math.min(f.hist.length - 1, off)] || 0);
      var hgt = 2 + 14 * hv * env;
      g.strokeStyle = rgba(SBLUE, (0.32 + 0.3 * hv).toFixed(3));
      g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(CX + (k - 17) * 4, wy - hgt / 2); g.lineTo(CX + (k - 17) * 4, wy + hgt / 2); g.stroke();
    }
  }

  // MARK: - v5: avfasade ramar runt panelerna (som förhandsvisningen)
  //
  // Ramarna ligger i rummets bakre lager (#holo4) och följer panelernas verkliga plats och synlighet en gång i sekunden
  // (och strax efter att fokus flyttat), så att de stämmer också när panelerna roterar eller växer. Panelerna själva
  // rörs inte; deras text får gott om luft innanför ramen. Cykler och Vecka ritas på canvas och får ramar efter sina zoner.

  var FRAME_IDS = ['o-agenda', 'o-mission', 'o-system', 'o-perf', 'h4sys', 'kalender', 'wxtop', 'barca', 'trafik', 'spotify'];
  var frameEls = {}, framesAt = 0;
  function frameFor(key) {
    var f = frameEls[key];
    if (!f) { f = frameEls[key] = el('div', 'h4-frame', null); el('div', 'in', f); root.insertBefore(f, root.firstChild); }
    return f;
  }
  function placeFrame(f, x, y, w, h, op) {
    if (!(w > 40 && h > 30) || op < 0.05) { if (f.style.display !== 'none') f.style.display = 'none'; return; }
    f.style.display = 'block';
    f.style.left = Math.round(x - 14) + 'px'; f.style.top = Math.round(y - 12) + 'px';
    f.style.width = Math.round(w + 28) + 'px'; f.style.height = Math.round(h + 24) + 'px';
    f.style.opacity = op >= 0.99 ? '' : op.toFixed(2);
  }
  function updateFrames() {
    var i, k;
    if (!v5) { for (k in frameEls) if (frameEls.hasOwnProperty(k)) frameEls[k].style.display = 'none'; return; }
    for (i = 0; i < FRAME_IDS.length; i++) {
      var e = document.getElementById(FRAME_IDS[i]), f = frameFor(FRAME_IDS[i]), b = null, op = 0;
      if (e && e.offsetWidth && e.offsetHeight) {
        var cs = window.getComputedStyle(e);
        op = cs.display === 'none' || cs.visibility === 'hidden' ? 0 : +cs.opacity;
        if (op > 0.05) b = rect(e);
      }
      if (b && b.x > 900 && b.x < 1100) b = null;   // inget i mittkolumnen (kärnan, favoriterna)
      if (b) placeFrame(f, b.x, b.y, b.w, b.h, op); else placeFrame(f, 0, 0, 0, 0, 0);
    }
    var zc = frameFor('cycles'), zw = frameFor('week');
    if (nodes.cycles) placeFrame(zc, LX, GAUGE_Y - 110, LW, 110 + GAUGE_R + 46, 1); else placeFrame(zc, 0, 0, 0, 0, 0);
    if (nodes.week) placeFrame(zw, LX, WEEK_Y - 84, LW, 140, 1); else placeFrame(zw, 0, 0, 0, 0, 0);
  }

  /** Sätter en stil bara när den ändrats märkbart (färre omräkningar på TV-stickan). */
  function css(e, key, prop, v) {
    if (atomCss[key] === v) return;
    atomCss[key] = v;
    if (prop === 'transform') e.style.webkitTransform = e.style.transform = v; else e.style[prop] = v;
  }

  /** En bildruta av atomen: elektronerna, kärnan, glöden, filamenten och HUD-ringen, i takt med kärnans fas. */
  function drawAtom(t) {
    var dt = atomLast ? Math.min(0.25, (t - atomLast) / 1000) : 0;
    atomLast = t;
    var f = null;
    if (window.OrtiKarna) {
      f = kf = OrtiKarna.frame(karnaLast ? Math.min(0.25, (t - karnaLast) / 1000) : 0);
      karnaLast = t;
      atomPhase = -f.phase / (mode.night ? 2 : 1);
    } else atomPhase -= dt * (Math.PI * 2 / 26) * (1 + 1.6 * atomLevel) / (mode.night ? 2 : 1);
    var act = f ? f.act : atomLevel, g = actx, k, j, eDeg = [];
    g.clearRect(0, 0, ATOM, ATOM);
    g.globalCompositeOperation = 'lighter';
    for (k = 0; k < 2; k++) {
      var a0 = atomPhase + Math.PI * 0.75 + k * Math.PI;
      if (!(f && f.calm)) {
        for (j = 14; j >= 1; j--) {
          var tp = atomAt(a0 + j * 0.03);
          g.fillStyle = rgba(TEAL, ((1 - j / 15) * (0.3 + 0.15 * act)).toFixed(3));
          g.beginPath(); g.arc(tp[0], tp[1], 1.6 * (1 - j / 18) + 0.3, 0, Math.PI * 2); g.fill();
        }
      }
      var q0 = atomAt(a0), front = 0.75 + 0.25 * Math.sin(a0 + 0.6), sz = (28 + 10 * act) * front;
      eDeg.push(atomDeg(q0));
      if (atomSprite.complete && atomSprite.naturalWidth) {
        g.globalAlpha = 0.6 + 0.4 * front;
        g.drawImage(atomSprite, q0[0] - sz / 2, q0[1] - sz / 2, sz, sz);
        g.globalAlpha = 1;
      }
    }
    g.globalCompositeOperation = 'source-over';
    if (!f) {   // utan karna.js: som förut, bara rösten
      var lv = Math.round(atomLevel * 20) / 20;
      if (lv !== atomShown) {
        atomShown = lv;
        atomWrap.style.webkitTransform = atomWrap.style.transform = lv ? 'scale(' + (1 + 0.07 * lv).toFixed(3) + ')' : '';
      }
      return;
    }
    // Kärnan: puls, mjuk glöd och små rörelser, ur samma fas som elektronerna. Ingen ljushetsfilter: kärnan bränns
    // aldrig vit, glöden är ett svagt diffust guld bakom den.
    // Spelar Spotify (f.music) slår kärnan och glöden med musiken, i stället för ringen runt tiden (spotify.js).
    var p = f.pulse, m = f.music || 0;
    css(atomCore, 'cs', 'transform', 'scale(' + (0.985 + 0.05 * p + 0.16 * m * p).toFixed(3) + ')');
    css(atomCore, 'co', 'opacity', (0.84 + 0.16 * p).toFixed(2));
    css(atomGlow, 'go', 'opacity', Math.min(0.9, 0.12 + 0.5 * p + 0.35 * m * p).toFixed(2));
    css(atomGlow, 'gs', 'transform', 'scale(' + (0.88 + 0.22 * p + 0.3 * m * p).toFixed(3) + ')');
    css(atomFil, 'fr', 'transform', 'rotate(' + (atomPhase * 180 / Math.PI * 0.37 % 360).toFixed(1) + 'deg)');
    css(atomOrb, 'oo', 'opacity', (0.82 + 0.18 * Math.max(act, p * 0.6)).toFixed(2));
    css(atomWrap, 'ws', 'transform', act > 0.01 ? 'scale(' + (1 + 0.03 * act).toFixed(3) + ')' : '');
    drawHud(f, eDeg);
  }

  // MARK: - Pulser, dockans svep och siktet: små element som flyttas

  var pulseEls = [], dockSweep = null, ret = null, retCorners = [], retFor = null, retAt = 0, retBox = null, needleMoving = true;
  var bootCanvas = null, bootCtx = null;

  function buildMovers() {
    for (var i = 0; i < 6; i++) { var p = el('div', 'h4-pulse', root); p.style.display = 'none'; pulseEls.push(p); }
    dockSweep = el('div', 'h4-docksweep', root);
    ret = el('div', '', document.getElementById('home'));
    ret.id = 'h4ret';
    for (var k = 0; k < 4; k++) retCorners.push(el('span', 'c' + k, ret));
  }

  function place(e, x, y) {
    var v = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
    e.style.webkitTransform = e.style.transform = v;
  }

  /** Siktet: läget läses när fokus flyttar (och en stund efter, medan rutan glider), annars en gång i sekunden. */
  function updateReticle(t) {
    var f = document.querySelector('#top .focus, #tiles .focus, #home .focus');
    if (!f) { ret.style.display = 'none'; retFor = null; return; }
    if (f !== retFor) { retFor = f; retAt = t; }
    if (!retBox || t - retAt < 600 || t % 1000 < 40) {
      var b = rect(f);
      if (b) {
        retBox = b;
        ret.style.display = 'block';
        ret.style.left = Math.round(b.x) + 'px'; ret.style.top = Math.round(b.y) + 'px';
        ret.style.width = Math.round(b.w) + 'px'; ret.style.height = Math.round(b.h) + 'px';
      }
    }
    var pad = 9 + Math.sin(t / 280) * 3;
    place(retCorners[0], -pad, -pad); place(retCorners[1], pad, -pad);
    place(retCorners[2], pad, pad); place(retCorners[3], -pad, pad);
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    raf = requestAnimationFrame(frame);
    var minGap = 1000 / (mode.night ? Math.min(15, q.fps) : q.fps);   // natt: lugnare, 15 bilder/s
    if (now - lastFrame < minGap - 2) return;
    var dt = lastFrame ? Math.min(0.25, (now - lastFrame) / 1000) : 0, t0 = Date.now();
    adapt(now - lastFrame);
    lastFrame = now;
    var t = t0, i;

    // Uppstart: ledlinjerna ritas ut från kärnan (bara de första sekunderna, på ett eget canvas som sedan göms).
    var boot = Math.min(1, (t - bootAt) / 2600);
    if (bootCanvas) {
      if (boot < 1) {
        bootCtx.clearRect(0, 0, W, H);
        for (i = 0; i < links.length; i++) drawLink(bootCtx, links[i], Math.max(0, Math.min(1, boot * 1.6 - i * 0.1)), 0.9);
        arc(bootCtx, 100 + boot * 330, 0, 360, 2, rgba(TEAL, (1 - boot) * 0.8));
      } else if (bootCanvas.style.display !== 'none') { bootCtx.clearRect(0, 0, W, H); bootCanvas.style.display = 'none'; }
    }

    // Ringarna, partiklarna, svepet och snurrorna vrids: tio gånger i sekunden räcker för så långsamma varv
    // (svepet, det snabbaste, följer bildfrekvensen).
    var still = q.level === 'low' || q.fps <= 15 && q.level === 'auto', turn = t - lastTurn >= 95;
    if (turn) lastTurn = t;
    var slowBy = mode.night ? 2 : 1;
    for (i = 0; i < movers.length; i++) {
      var mv = movers[i];
      if (still && !mv.orbit && mv.e !== sweepEl) continue;
      if (!turn && mv.e !== sweepEl) continue;
      var ang = (t / 1000 / (mv.period * slowBy) % 1) * 360 * mv.dir, v = 'rotate(' + ang.toFixed(2) + 'deg)';
      if (v !== mv.last) { mv.e.style.webkitTransform = mv.e.style.transform = v; mv.last = v; }
      if (mv.breath) mv.e.style.opacity = (0.75 + 0.25 * Math.sin(t / 1000 / mv.breath * Math.PI * 2)).toFixed(2);
    }

    // Kärnan: en gång i sekunden, och varje bildruta medan en visare glider.
    var sec = new Date(t).getSeconds();
    if (sec !== lastSec || needleMoving) needleMoving = drawCoreDyn(t, dt || 0.03);
    // v5: atomen och HUD-ringen (låg grafik: tio gånger i sekunden i vila, varje bildruta när O.R.T.I. är aktiv)
    if (v5 && actx && (!still || turn || (kf && kf.state !== 'idle') || atomLevel > 0)) drawAtom(t);

    // Pulser längs ledlinjerna: ut till noderna, och tillbaka när en nod fått nya värden.
    // v5: fler pulser när O.R.T.I. är aktiv; när han lyssnar går de in mot kärnan, annars ut till panelerna.
    var pk = v5 && kf ? kf.w : null, prate = pk ? 1 + 0.8 * pk.listening + 2 * pk.thinking + 1.6 * pk.speaking * (0.4 + kf.voice) : 1;
    if (boot >= 1 && links.length && pulses.length < pulseEls.length && Math.random() < dt * (mode.night ? 0.25 : 0.8) * prate) {
      pulses.push({link: Math.floor(Math.random() * links.length), t: 0, back: !!(pk && pk.listening > 0.5), strong: !!(pk && (pk.thinking > 0.5 || pk.speaking > 0.5))});
    }
    for (var u = pulses.length - 1; u >= 0; u--) {
      var pu = pulses[u], ln = links[pu.link];
      pu.t += dt / (pu.strong ? 0.9 : 1.8);
      if (!ln || pu.t >= 1) { pulses.splice(u, 1); continue; }
    }
    for (i = 0; i < pulseEls.length; i++) {
      var pe = pulseEls[i], pp = pulses[i];
      if (!pp) { if (pe.style.display !== 'none') pe.style.display = 'none'; continue; }
      var pos = pointOn(links[pp.link], pp.back ? 1 - pp.t : pp.t);
      if (pe.style.display !== 'block') pe.style.display = 'block';
      pe.className = 'h4-pulse' + (pp.strong ? ' strong' : '');
      place(pe, pos[0], pos[1]);
    }

    // Dockans svep längs basen.
    if (q.sweep && !mode.night && slots.length) {
      var dx0 = slots[0].x - 40, dx1 = slots[slots.length - 1].x + slots[slots.length - 1].w + 40;
      dockSweep.style.display = 'block';
      place(dockSweep, dx0 + (t / 7000 % 1) * (dx1 - dx0) - 60, 1049);
    } else dockSweep.style.display = 'none';
    sweepEl.style.display = q.sweep ? '' : 'none';

    updateReticle(t);
    if (t - framesAt > 1000 || (retFor && t - retAt < 700 && t - framesAt > 150)) { framesAt = t; updateFrames(); }
    perfNote(Date.now() - t0, now);
  }

  // Mätning: motorns verkliga bildfrekvens och tiden den tar per bildruta (för Systemnoden och tester).
  var perf = {frames: 0, ms: 0, since: 0, fps: 0, msPer: 0};
  function perfNote(ms, now) {
    if (!perf.since) perf.since = now;
    perf.frames++; perf.ms += ms;
    if (now - perf.since >= 3000) {
      perf.fps = Math.round(perf.frames * 1000 / (now - perf.since));
      perf.msPer = Math.round(perf.ms / perf.frames * 10) / 10;
      perf.frames = 0; perf.ms = 0; perf.since = now;
    }
  }

  function rect(e) {
    var r = e.getBoundingClientRect(), s = document.getElementById('stage').getBoundingClientRect(), k = s.width / W;
    if (!r.width) return null;
    return {x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k};
  }

  // MARK: - Inbränning: hela startsidan flyttas en pixel i taget, sakta, i stället för en animation som går hela tiden

  var driftTimer = 0;
  function drift() {
    var pts = [[0, 0], [4, 3], [0, 5], [-4, 3], [0, 0]], f = (Date.now() / 1000 % 3600) / 900, k = Math.floor(f), u = f - k;
    var x = Math.round(pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u), y = Math.round(pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u);
    var ids = ['home', 'sky'];
    for (var i = 0; i < ids.length; i++) {
      var e = document.getElementById(ids[i]);
      if (e) { e.style.left = running ? x + 'px' : ''; e.style.top = running ? y + 'px' : ''; }
    }
  }

  // MARK: - Kvalitet: Auto sänker när TV:n inte hinner med, och höjer igen när den gör det

  var LEVELS = {high: {fps: 60, orbits: 2, sweep: true}, medium: {fps: 30, orbits: 1, sweep: true}, low: {fps: 15, orbits: 0, sweep: false}};

  function resize() {
    var s = q.level === 'high' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    if (!stat || s === scale && stat.width === W * s) return;
    scale = s;
    stat.width = W * s;
    stat.height = H * s;
    sctx.setTransform(s, 0, 0, s, 0, 0);
    core.width = CORE_W * s; core.height = CORE_H * s;
    lastSec = -1; needleMoving = true;
    if (running) drawStatic();
  }

  function setQuality(level) {
    q.level = level || 'auto';
    resize();
    var l = LEVELS[q.level === 'auto' ? 'medium' : q.level] || LEVELS.medium;
    q.fps = l.fps; q.sweep = l.sweep;
    if (root) buildOrbits(l.orbits);
    q.orbits = l.orbits;
    slow = fast = 0;
    setClass(document.body, 'h4-low', q.level === 'low');
  }

  function adapt(gap) {
    if (q.level !== 'auto' || !gap || gap > 1000 || mode.night) return;
    var budget = 1000 / q.fps;
    if (gap > budget * 1.6) slow++; else slow = Math.max(0, slow - 1);
    if (gap < budget * 1.1) fast++; else fast = 0;
    if (slow > 45 && q.fps > 15) {   // flera sekunder för långsamt: 15 bilder/s, inga partiklar eller svep, stilla ringar
      q.fps = 15; q.sweep = false; buildOrbits(0); slow = 0;
      setClass(document.body, 'h4-low', true);
    } else if (fast > 900 && q.fps < 30) { q.fps = 30; q.sweep = true; buildOrbits(1); fast = 0; setClass(document.body, 'h4-low', false); }
  }

  // MARK: - Systemnoden och statusraden (riktiga värden från appen och vädret)

  function renderBar() {
    if (!bar) return;
    var r = model.temp !== undefined ? 'UTE ' + deg(model.temp) : '';
    if (model.riseAt) r += (r ? '  ::  ' : '') + 'SOL ' + hm(model.riseAt) + '–' + hm(model.setAt);
    bar.querySelector('.r').textContent = r;
  }

  function renderSys() {
    renderBar();
    if (!sys) return;
    var up = Math.floor((Date.now() - startedAt) / 60000);
    var rows = [
      ['DAG', model.doy + ' / ' + model.yearLen],
      ['ÅRET', pct(model.doy / model.yearLen)],
      model.riseAt ? ['DAGSLJUS', Math.floor((model.setAt - model.riseAt) / 3600000) + ' H ' + two(Math.round((model.setAt - model.riseAt) / 60000) % 60) + ' MIN'] : null,
      model.riseAt ? ['SOL', hm(model.riseAt) + ' – ' + hm(model.setAt)] : null,
      ['FAVORITER', model.apps + ' APPAR'],
      ['UPPTID', Math.floor(up / 60) + ' H ' + two(up % 60) + ' MIN'],
      window.FMTV_LOADER ? ['VERSION', FMTV_LOADER.version + '  ·  ' + FMTV_LOADER.commit] : null,
      ['GRAFIK', fpsText()]
    ];
    sys.innerHTML = '';
    var head = el('div', 'head', sys);
    el('span', 'tag', head, 'SYSTEM  ::  KONTORET');
    for (var i = 0; i < rows.length; i++) {
      if (!rows[i]) continue;
      var r = el('div', 'row', sys);
      el('span', 'k', r, rows[i][0]);
      var v = el('span', 'v', r, rows[i][1]);
      if (rows[i][0] === 'GRAFIK') sysFps = v;
    }
  }

  /** Grafikläget och motorns uppmätta bildfrekvens, t.ex. "AUTO  ·  30 BILDER/S". */
  function fpsText() {
    var names = {auto: 'AUTO', high: 'HÖG', medium: 'MELLAN', low: 'LÅG'};
    return (names[q.level] || 'AUTO') + (perf.fps ? '  ·  ' + perf.fps + ' BILDER/S' : '');
  }

  // MARK: - Skärmsläckarna i samma stil (home.js anropar saver när en visas)

  var saverTimer = 0, saverSpin = 0;

  /** Ramen runt skärmen: hörn, en linje under rubriken, taggen och vädret till höger (bara riktiga värden). */
  function saverFrame(g, label) {
    var x0 = 36, x1 = W - 36, y0 = 78, y1 = H - 20;
    g.strokeStyle = rgba(TEAL, 0.7); g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x0, y0 + 40); g.lineTo(x0, y0); g.lineTo(x0 + 40, y0);
    g.moveTo(x1 - 40, y0); g.lineTo(x1, y0); g.lineTo(x1, y0 + 40);
    g.moveTo(x0, y1 - 40); g.lineTo(x0, y1); g.lineTo(x0 + 40, y1);
    g.moveTo(x1 - 40, y1); g.lineTo(x1, y1); g.lineTo(x1, y1 - 40);
    g.stroke();
    line(g, x0 + 40, y0, x1 - 40, y0, 1, rgba(TEAL, 0.22));
    tag(g, label, x0, 30, 0);
    var w = typeof Data !== 'undefined' && Prefs.weather() ? Data.weather : null;
    if (w && !isNaN(w.temp)) text(g, 'UTE ' + deg(w.temp) + '  ::  ' + String(Data.condition ? Data.condition(w.code, w.isDay) : '').toUpperCase(), x1, 43, 15, rgba(ICE, 0.85), 'right', 500, 3);
  }

  // MARK: - Introt när appen startar (efter Yuris video 2026-11-28)
  //
  // Ett blått nätverk av punkter och linjer som glider mot kameran, en ljusblixt i mitten, en teknisk ring som ritas
  // upp och sedan krymper in i kärnan medan rummet tonar fram under. Ett eget lager ovanpå allt, borta efter ~3,6 s.

  var introDone = false;

  function bootNow() {
    bootAt = Date.now();
    bootCanvas.style.display = '';
    setClass(document.body, 'h4-boot', true);
    setTimeout(function () { setClass(document.body, 'h4-boot', false); }, 2800);
  }

  function playIntro(handOver) {
    var stage = document.getElementById('stage') || document.body;
    var c = el('canvas', 'h4-intro', stage), g = c.getContext('2d'), t0 = 0, handed = false, i, j;
    c.width = W; c.height = H;
    var nodes = [], seed = 3;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    for (i = 0; i < 170; i++) nodes.push([(rnd() - 0.5) * 3.6, (rnd() - 0.5) * 2.2, 0.6 + rnd() * 4.2, rnd()]);
    var BL = '115, 160, 186', LB = '179, 214, 230';
    function ease(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }

    function plexus(t, a) {
      if (a <= 0) return;
      var f = 760, pts = [], k;
      for (k = 0; k < nodes.length; k++) {
        var n = nodes[k], z = n[2] - t * 1.15;
        if (z < 0.25) z += 4.2;
        var x = CX + n[0] / z * f, y = CY + n[1] / z * f;
        pts.push([x, y, z, n]);
      }
      g.lineWidth = 1;
      for (k = 0; k < pts.length; k++) {
        for (var m = k + 1; m < pts.length; m++) {
          var p = pts[k], q = pts[m];
          var dx = p[3][0] - q[3][0], dy = p[3][1] - q[3][1], dz = p[2] - q[2], d = dx * dx + dy * dy + dz * dz;
          if (d > 0.5) continue;
          var al = (1 - d / 0.5) * a * Math.min(1, 3.2 / (p[2] + q[2]));
          g.strokeStyle = rgba(BL, al * 0.9);
          g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
        }
      }
      for (k = 0; k < pts.length; k++) {
        var r = Math.max(1, 3.2 / pts[k][2]);
        g.fillStyle = rgba(LB, a * Math.min(1, 2.4 / pts[k][2]));
        g.beginPath(); g.arc(pts[k][0], pts[k][1], r, 0, Math.PI * 2); g.fill();
      }
    }

    function flare(t) {
      var x = (t - 1.0) / 0.9;   // 1,0–1,9 s, toppen vid 1,25 s
      if (x <= 0 || x >= 1) return;
      var a = x < 0.28 ? x / 0.28 : 1 - (x - 0.28) / 0.72, r = 120 + x * 620;
      var gr = g.createRadialGradient(CX, CY, 0, CX, CY, r);
      gr.addColorStop(0, 'rgba(255, 255, 255, ' + a + ')');
      gr.addColorStop(0.08, 'rgba(216, 236, 246, ' + a * 0.9 + ')');
      gr.addColorStop(0.3, rgba(BL, a * 0.45));
      gr.addColorStop(1, rgba(BL, 0));
      g.fillStyle = gr;
      g.fillRect(CX - r, CY - r, r * 2, r * 2);
      g.save(); g.translate(CX, CY); g.scale(1, 0.018);
      var st = g.createRadialGradient(0, 0, 0, 0, 0, 900);
      st.addColorStop(0, 'rgba(231, 242, 248, ' + a * 0.9 + ')'); st.addColorStop(1, 'rgba(115, 160, 186, 0)');
      g.fillStyle = st; g.beginPath(); g.arc(0, 0, 900, 0, Math.PI * 2); g.fill();
      g.restore();
    }

    function ring(t) {
      var x = (t - 1.15) / 1.2;   // ritas upp 1,15–2,35 s, krymper in i kärnan 2,35–3,3 s
      if (x <= 0) return;
      var draw = ease(x), shrink = ease((t - 2.35) / 0.95), sc = 1 - shrink * 0.38, a = 1 - ease((t - 2.6) / 0.7);
      if (a <= 0) return;
      var rot = t * 0.6, radii = [62, 96, 128, 166, 208];
      g.save(); g.translate(CX, CY); g.scale(sc, sc);
      g.shadowColor = rgba(BL, 0.9); g.shadowBlur = 12;
      for (j = 0; j < radii.length; j++) {
        var from = (j % 2 ? -1 : 1) * rot * (1 + j * 0.15) + j;
        g.lineWidth = j === 2 ? 5 : j === 4 ? 1.5 : 2.5;
        g.strokeStyle = rgba(j === 2 ? LB : BL, a * (j === 2 ? 0.95 : 0.7));
        g.beginPath(); g.arc(0, 0, radii[j], from, from + Math.PI * 2 * Math.min(1, draw * 1.25 - j * 0.06) * (j === 1 ? 0.8 : 1)); g.stroke();
      }
      // de korta strecken runt ringen, som i videon
      var segs = 56, shown = Math.floor(segs * ease(x * 1.4 - 0.2));
      g.lineWidth = 7;
      for (j = 0; j < shown; j++) {
        var b = j / segs * Math.PI * 2 - rot * 0.35;
        g.strokeStyle = rgba(LB, a * (j % 7 === 0 ? 1 : 0.6));
        g.beginPath(); g.arc(0, 0, 268, b, b + 0.06); g.stroke();
      }
      g.shadowBlur = 0;
      for (j = 0; j < 72; j++) {
        if (j / 72 > draw) break;
        var c2 = j / 72 * Math.PI * 2 + rot * 0.2;
        g.fillStyle = rgba(LB, a * 0.8);
        g.fillRect(Math.cos(c2) * 236 - 1.5, Math.sin(c2) * 236 - 1.5, 3, 3);
      }
      var core = g.createRadialGradient(0, 0, 0, 0, 0, 46);
      core.addColorStop(0, 'rgba(255, 255, 255, ' + a * draw + ')'); core.addColorStop(0.4, rgba(BL, a * draw * 0.6)); core.addColorStop(1, rgba(BL, 0));
      g.fillStyle = core; g.beginPath(); g.arc(0, 0, 46, 0, Math.PI * 2); g.fill();
      g.restore();
    }

    function frame(now) {
      if (!t0) t0 = now;
      var t = (now - t0) / 1000;
      g.clearRect(0, 0, W, H);
      // svart först, sedan genomskinligt så att rummet syns under (från 2,1 s)
      var bg = 1 - ease((t - 2.1) / 0.9);
      if (bg > 0) { g.fillStyle = 'rgba(2, 6, 13, ' + bg + ')'; g.fillRect(0, 0, W, H); }
      plexus(t, ease(t / 0.35) * (1 - ease((t - 1.1) / 0.5)));
      flare(t);
      ring(t);
      if (!handed && t >= 1.9) { handed = true; handOver(); }
      if (t < 3.4) requestAnimationFrame(frame);
      else if (c.parentNode) c.parentNode.removeChild(c);
    }
    requestAnimationFrame(frame);
  }

  // MARK: - Viloläget O.R.T.I. (klockskärmsläckaren i v4; efter Yuris bilder 2026-11-28)
  //
  // En reaktor av skivor som staplas snett uppåt höger från en plattform, O.R.T.I. stort uppe till vänster med klockan
  // under, och paneler med riktiga värden runt om (inga påhittade CPU-siffror). Skivorna ritas en gång och vrids sedan
  // tio gånger i sekunden; panelerna ritas om var 30:e sekund.

  /** Skivorna nerifrån och upp: [x, y, radie, höjd (scaleY), sort, ett varv (s), riktning]. */
  var STACK = [
    [905, 890, 300, 0.22, 'base', 220, 1],
    [935, 798, 150, 0.27, 'ring', 50, -1],
    [968, 716, 200, 0.31, 'amber', 95, 1],
    [1004, 628, 172, 0.37, 'grid', 70, -1],
    [1040, 542, 150, 0.44, 'dots', 60, 1],
    [1078, 456, 192, 0.54, 'amber', 120, -1],
    [1118, 360, 208, 0.66, 'core', 85, 1],
    [1158, 252, 226, 0.78, 'top', 150, -1]
  ];
  var TILT = -16;

  /** En skiva på en egen canvas (c = mitten, r = radien), i reaktorns färger. */
  function drawDisc(g, c, r, kind) {
    var i, warm = kind === 'amber' || kind === 'base', bright = kind === 'core' || kind === 'top' || kind === 'base';
    g.globalCompositeOperation = 'lighter';
    var grad = g.createRadialGradient(c, c, 0, c, c, r);
    grad.addColorStop(0, rgba(kind === 'amber' ? AMBER : TEAL, bright ? 0.34 : 0.14));
    grad.addColorStop(0.45, rgba(TEAL, bright ? 0.1 : 0.05));
    grad.addColorStop(1, rgba(TEAL, 0));
    g.fillStyle = grad;
    g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.fill();
    g.shadowColor = rgba(TEAL, 0.9);
    g.shadowBlur = 7;
    arcAt(g, c, c, r - 3, 0, 360, 1.5, rgba(TEAL, 0.6));
    for (i = 0; i < 120; i++) tickAt(g, c, c, r - 16, r - (i % 5 === 0 ? 5 : 10), i * 3, 1, rgba(TEAL, i % 5 === 0 ? 0.6 : 0.28));
    if (kind === 'base') {
      for (i = 0; i < 36; i++) arcAt(g, c, c, r * 0.86, i * 10 + 1, i * 10 + 7, 12, rgba(i % 6 === 0 ? AMBER : TEAL, i % 6 === 0 ? 0.85 : 0.4));
      arcAt(g, c, c, r * 0.7, 0, 360, 3, rgba(TEAL, 0.7));
      for (i = 0; i < 72; i++) arcAt(g, c, c, r * 0.62, i * 5, i * 5 + 2.5, 6, rgba(TEAL, 0.35));
      arcAt(g, c, c, r * 0.42, 0, 360, 8, rgba(ICE, 0.55));
      arcAt(g, c, c, r * 0.3, 0, 360, 2, rgba(TEAL, 0.8));
      for (i = 0; i < 8; i++) arcAt(g, c, c, r * 0.95, i * 45 + 10, i * 45 + 30, 4, rgba(AMBER, 0.75));
    } else if (kind === 'ring') {
      for (i = 0; i < 60; i++) arcAt(g, c, c, r * 0.72, i * 6, i * 6 + 3, 3, rgba(TEAL, 0.45));
      arcAt(g, c, c, r * 0.5, 0, 360, 1.5, rgba(TEAL, 0.5));
      for (i = 0; i < 12; i++) { g.fillStyle = rgba(ICE, 0.7); g.beginPath(); g.arc(c + Math.cos(rad(i * 30)) * r * 0.5, c + Math.sin(rad(i * 30)) * r * 0.5, 4, 0, Math.PI * 2); g.fill(); }
    } else if (kind === 'amber') {
      g.shadowColor = rgba(AMBER, 0.9);
      for (i = 0; i < 30; i++) arcAt(g, c, c, r * 0.8, i * 12 + 1, i * 12 + 9, 10, rgba(AMBER, i % 5 === 0 ? 0.95 : 0.55));
      g.shadowColor = rgba(TEAL, 0.9);
      arcAt(g, c, c, r * 0.64, 0, 360, 1.5, rgba(TEAL, 0.55));
      for (i = 0; i < 90; i++) tickAt(g, c, c, r * 0.5, r * 0.58, i * 4, 1, rgba(TEAL, 0.4));
      arcAt(g, c, c, r * 0.32, 20, 160, 3, rgba(AMBER, 0.7));
      arcAt(g, c, c, r * 0.32, 200, 340, 3, rgba(TEAL, 0.6));
    } else if (kind === 'grid') {
      for (i = 1; i <= 5; i++) arcAt(g, c, c, r * (0.16 * i), 0, 360, 1, rgba(TEAL, 0.32 + i * 0.05));
      for (i = 0; i < 24; i++) tickAt(g, c, c, r * 0.16, r * 0.82, i * 15, 1, rgba(TEAL, 0.3));
      for (i = 0; i < 8; i++) arcAt(g, c, c, r * 0.88, i * 45 + 5, i * 45 + 25, 4, rgba(TEAL, 0.6));
    } else if (kind === 'dots') {
      for (i = 0; i < 28; i++) { g.lineWidth = 1.5; g.strokeStyle = rgba(TEAL, 0.65); g.beginPath(); g.arc(c + Math.cos(rad(i * 360 / 28)) * r * 0.74, c + Math.sin(rad(i * 360 / 28)) * r * 0.74, 7, 0, Math.PI * 2); g.stroke(); }
      for (i = 0; i < 16; i++) { g.fillStyle = rgba(i % 4 === 0 ? AMBER : ICE, 0.75); g.beginPath(); g.arc(c + Math.cos(rad(i * 22.5)) * r * 0.48, c + Math.sin(rad(i * 22.5)) * r * 0.48, 3.5, 0, Math.PI * 2); g.fill(); }
      arcAt(g, c, c, r * 0.3, 0, 360, 2, rgba(TEAL, 0.6));
    } else if (kind === 'core') {
      for (i = 0; i < 4; i++) arcAt(g, c, c, r * (0.82 - i * 0.14), i * 40, i * 40 + 250, 2 + i, rgba(i === 1 ? AMBER : TEAL, 0.6));
      for (i = 0; i < 48; i++) arcAt(g, c, c, r * 0.24, i * 7.5, i * 7.5 + 4, 5, rgba(TEAL, 0.55));
      var cg = g.createRadialGradient(c, c, 0, c, c, r * 0.2);
      cg.addColorStop(0, rgba(ICE, 0.95)); cg.addColorStop(0.5, rgba(TEAL, 0.6)); cg.addColorStop(1, rgba(TEAL, 0));
      g.fillStyle = cg; g.beginPath(); g.arc(c, c, r * 0.2, 0, Math.PI * 2); g.fill();
    } else {
      for (i = 0; i < 36; i++) { g.lineWidth = 1.5; g.strokeStyle = rgba(TEAL, 0.6); g.beginPath(); g.arc(c + Math.cos(rad(i * 10)) * r * 0.8, c + Math.sin(rad(i * 10)) * r * 0.8, 5, 0, Math.PI * 2); g.stroke(); }
      for (i = 0; i < 4; i++) arcAt(g, c, c, r * (0.66 - i * 0.12), i * 70, i * 70 + 290, 1.5 + (i === 2 ? 2 : 0), rgba(i === 2 ? AMBER : TEAL, 0.6));
      for (i = 0; i < 60; i++) tickAt(g, c, c, r * 0.2, r * 0.26, i * 6, 1.5, rgba(ICE, 0.5));
      var tg = g.createRadialGradient(c, c, 0, c, c, r * 0.18);
      tg.addColorStop(0, rgba(ICE, 1)); tg.addColorStop(0.6, rgba(TEAL, 0.7)); tg.addColorStop(1, rgba(TEAL, 0));
      g.fillStyle = tg; g.beginPath(); g.arc(c, c, r * 0.18, 0, Math.PI * 2); g.fill();
    }
    g.shadowBlur = 0;
    g.globalCompositeOperation = 'source-over';
  }

  /** Reaktorn: en hållare per skiva (lutad och plattad), med skivans canvas i som vrids. Ger [canvas, varv, riktning]. */
  function buildStack(host) {
    var list = [], i;
    for (i = 0; i < STACK.length; i++) {
      var d = STACK[i], size = Math.ceil(d[2] * 2 + 24);
      var hold = el('div', 'o4-disc', host);
      hold.style.left = (d[0] - size / 2) + 'px'; hold.style.top = (d[1] - size / 2) + 'px';
      hold.style.width = hold.style.height = size + 'px';
      hold.style.webkitTransform = hold.style.transform = 'rotate(' + TILT + 'deg) scaleY(' + d[3] + ')';
      var c = el('canvas', '', hold);
      c.width = c.height = size;
      c.style.width = c.style.height = size + 'px';
      drawDisc(c.getContext('2d'), size / 2, d[2], d[4]);
      list.push([c, d[5], d[6]]);
    }
    return list;
  }

  /** Det som står still: ryggraden genom skivorna, ljuspelaren och partiklarna. */
  function drawSpine(g) {
    var i;
    g.clearRect(0, 0, W, H);
    for (i = 1; i < STACK.length; i++) line(g, STACK[i - 1][0], STACK[i - 1][1], STACK[i][0], STACK[i][1], 1, rgba(TEAL, 0.25));
    var b = STACK[0], pg = g.createLinearGradient(0, b[1], 0, b[1] - 200);
    pg.addColorStop(0, rgba(ICE, 0.7)); pg.addColorStop(1, rgba(TEAL, 0));
    g.fillStyle = pg; g.fillRect(b[0] - 3, b[1] - 200, 6, 200);
    var hg = g.createLinearGradient(0, b[1], 0, b[1] - 200);
    hg.addColorStop(0, rgba(TEAL, 0.25)); hg.addColorStop(1, rgba(TEAL, 0));
    g.fillStyle = hg; g.fillRect(b[0] - 30, b[1] - 200, 60, 200);
    var seed = 7;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (i = 0; i < 260; i++) {
      var t = rnd(), sx = 905 + t * 253 + (rnd() - 0.5) * 520, sy = 890 - t * 640 + (rnd() - 0.5) * 160;
      g.fillStyle = rgba(rnd() < 0.15 ? AMBER : TEAL, 0.2 + rnd() * 0.5);
      g.fillRect(sx, sy, rnd() < 0.2 ? 2.5 : 1.5, rnd() < 0.2 ? 2.5 : 1.5);
    }
  }

  /** En panel med fasade hörn och rubrik (som i bilderna). */
  function panel(g, x, y, w, h, title) {
    var k = 14;
    g.fillStyle = 'rgba(6, 17, 29, 0.55)';
    g.beginPath();
    g.moveTo(x + k, y); g.lineTo(x + w - k, y); g.lineTo(x + w, y + k); g.lineTo(x + w, y + h - k);
    g.lineTo(x + w - k, y + h); g.lineTo(x + k, y + h); g.lineTo(x, y + h - k); g.lineTo(x, y + k); g.closePath();
    g.fill();
    g.lineWidth = 1.5; g.strokeStyle = rgba(TEAL, 0.55); g.stroke();
    g.fillStyle = rgba(TEAL, 0.9);
    g.fillRect(x + k + 6, y - 2, 46, 4);
    if (title) {
      text(g, title, x + 22, y + 26, 17, rgba(TEAL, 1), 'left', 600, 2);
      line(g, x + 22, y + 44, x + w - 22, y + 44, 1, rgba(TEAL, 0.3));
    }
  }

  /** Ramen: hörn med fasning, linjalen överst, gula markeringar och raden längst ner. */
  function drawOrtiFrame(g) {
    var x0 = 52, y0 = 40, x1 = W - 52, y1 = H - 40, i;
    g.clearRect(0, 0, W, H);
    g.lineWidth = 2; g.strokeStyle = rgba(TEAL, 0.75);
    g.beginPath();
    g.moveTo(x0, y0 + 90); g.lineTo(x0, y0 + 18); g.lineTo(x0 + 18, y0); g.lineTo(x0 + 120, y0);
    g.moveTo(x1 - 120, y0); g.lineTo(x1 - 18, y0); g.lineTo(x1, y0 + 18); g.lineTo(x1, y0 + 90);
    g.moveTo(x0, y1 - 90); g.lineTo(x0, y1 - 18); g.lineTo(x0 + 18, y1); g.lineTo(x0 + 120, y1);
    g.moveTo(x1 - 120, y1); g.lineTo(x1 - 18, y1); g.lineTo(x1, y1 - 18); g.lineTo(x1, y1 - 90);
    g.stroke();
    line(g, x0, y0 + 140, x0, y1 - 140, 1, rgba(TEAL, 0.25));
    line(g, x1, y0 + 140, x1, y1 - 140, 1, rgba(TEAL, 0.25));
    g.fillStyle = rgba(AMBER, 0.85);
    g.fillRect(x0 + 140, y0 - 2, 70, 4); g.fillRect(x1 - 210, y0 - 2, 70, 4);
    g.fillRect(x0 + 140, y1 - 2, 50, 4); g.fillRect(x1 - 190, y1 - 2, 50, 4);
    // Linjalen överst
    line(g, 420, y0 + 2, W - 420, y0 + 2, 1, rgba(TEAL, 0.5));
    for (i = 0; i <= 135; i++) {
      var tx = 420 + i * 8, big = i % 10 === 0;
      line(g, tx, y0 + 2, tx, y0 + (big ? 22 : i % 5 === 0 ? 14 : 8), 1, rgba(TEAL, big ? 0.8 : 0.4));
    }
    // Sidornas markeringar
    for (i = 0; i < 6; i++) { g.fillStyle = rgba(TEAL, 0.5); g.fillRect(x0 - 6, 470 + i * 14, 4, 8); g.fillRect(x1 + 2, 470 + i * 14, 4, 8); }
    // Raden längst ner
    line(g, x0 + 140, y1 - 60, x1 - 140, y1 - 60, 1, rgba(TEAL, 0.35));
    var groups = [[120, 330], [600, 760], [1160, 1320], [1590, 1800]];
    for (i = 0; i < groups.length; i++) {
      for (var r = 0; r < 4; r++) for (var x = groups[i][0]; x < groups[i][1]; x += 12) {
        if ((x * 7 + r * 13) % 5 === 0) continue;
        g.fillStyle = rgba(TEAL, 0.18 + ((x + r * 31) % 7) / 20);
        g.fillRect(x, y1 - 46 + r * 8, 8, 3);
      }
    }
    for (i = 0; i < 2; i++) {
      var rx = 900 + i * 120;
      arcAt(g, rx, y1 - 30, 18, 0, 360, 3, rgba(TEAL, 0.75));
      arcAt(g, rx, y1 - 30, 24, 200, 340, 1, rgba(TEAL, 0.45));
    }
    // Titeln
    g.fillStyle = rgba(ICE, 0.95);
    g.shadowColor = rgba(TEAL, 0.9); g.shadowBlur = 14;
    g.fillRect(98, 76, 6, 112);
    text(g, 'O.R.T.I.', 132, 134, 104, rgba(ICE, 1), 'left', 300, 12);
    g.shadowBlur = 0;
    text(g, "ORTIZ'S RESPONSIVE TACTICAL INTELLIGENCE", 136, 206, 13, rgba(TEAL, 0.95), 'left', 600, 3);
  }

  function ring(g, x, y, r, frac, color) {
    arcAt(g, x, y, r, 0, 360, 3, rgba(DIM, 0.7));
    arcAt(g, x, y, r, -90, -90 + 360 * Math.max(0, Math.min(1, frac)), 3, color);
  }

  /**
   * Panelerna: samma innehåll som viloläget hade förut (Yuri 2026-11-28: ingen systemdata), alltså veckodagarna med i
   * dag markerad, dygnet med solen och var vi är nu, och vädret ute. Klockan och datumet ritar home.js.
   */
  function drawOrtiData(g) {
    var m = readModel(), i, w = typeof Data !== 'undefined' && Prefs.weather() ? Data.weather : null;
    g.clearRect(0, 0, W, H);
    // Veckan: måndag till söndag, i dag fylld
    panel(g, 70, 470, 470, 150, 'VECKAN');
    for (i = 0; i < 7; i++) {
      var wd = (i + 1) % 7, now = wd === m.day, x = 92 + i * 63;
      g.fillStyle = now ? rgba(TEAL, 0.95) : 'rgba(6, 17, 29, 0.6)';
      g.fillRect(x, 540, 54, 50);
      g.lineWidth = 1; g.strokeStyle = rgba(TEAL, now ? 1 : 0.45); g.strokeRect(x + 0.5, 540.5, 53, 49);
      text(g, DAYS[wd], x + 27, 565, 15, now ? 'rgb(7, 18, 30)' : rgba(TEAL, 0.75), 'center', 600, 1.5);
    }
    // Dygnet: 00–24 med solens timmar och var vi är nu
    panel(g, 70, 650, 470, 250, 'DYGNET');
    var x0 = 96, x1 = 514, ty = 748;
    if (m.rise !== undefined) {
      g.fillStyle = rgba(AMBER, 0.28); g.fillRect(x0 + (x1 - x0) * m.rise, ty - 26, (x1 - x0) * (m.set - m.rise), 52);
      line(g, x0 + (x1 - x0) * m.rise, ty - 26, x0 + (x1 - x0) * m.rise, ty + 26, 1.5, rgba(AMBER, 0.9));
      line(g, x0 + (x1 - x0) * m.set, ty - 26, x0 + (x1 - x0) * m.set, ty + 26, 1.5, rgba(AMBER, 0.9));
    }
    line(g, x0, ty, x1, ty, 1, rgba(TEAL, 0.5));
    g.fillStyle = rgba(TEAL, 0.9); g.fillRect(x0, ty - 2, (x1 - x0) * m.dayFrac, 4);
    for (i = 0; i <= 24; i++) {
      var tx = x0 + (x1 - x0) * i / 24;
      line(g, tx, ty + 8, tx, ty + (i % 6 === 0 ? 22 : 14), 1, rgba(TEAL, i % 6 === 0 ? 0.8 : 0.35));
      if (i % 6 === 0) text(g, two(i), tx, ty + 40, 14, rgba(TEAL, 0.8), 'center', 600, 1);
    }
    var nx = x0 + (x1 - x0) * m.dayFrac;
    g.shadowColor = rgba(TEAL, 0.9); g.shadowBlur = 10;
    g.fillStyle = rgba(ICE, 1); g.beginPath(); g.arc(nx, ty, 7, 0, Math.PI * 2); g.fill();
    g.shadowBlur = 0;
    if (m.riseAt) {
      text(g, 'SOLEN', 96, 858, 15, rgba(ICE, 0.85), 'left', 500, 2);
      text(g, hm(m.riseAt) + ' – ' + hm(m.setAt), 516, 858, 19, rgba(ICE, 1), 'right', 500, 1);
    }
    // Ute: temperaturen och vädret
    panel(g, 1430, 470, 420, 300, 'UTE');
    if (w && !isNaN(w.temp)) {
      ring(g, 1540, 625, 78, (w.temp + 20) / 50, rgba(TEAL, 0.95));
      g.shadowColor = rgba(TEAL, 0.8); g.shadowBlur = 12;
      text(g, deg(w.temp), 1540, 625, 52, rgba(ICE, 1), 'center', 300, 0);
      g.shadowBlur = 0;
      var cond = String(Data.condition ? Data.condition(w.code, w.isDay) : '').toUpperCase();
      g.font = '600 18px Inter, Helvetica Neue, Arial, sans-serif';
      var words = cond.split(' '), l1 = '', l2 = '';
      for (i = 0; i < words.length; i++) { if (!l2 && g.measureText((l1 ? l1 + ' ' : '') + words[i]).width < 200) l1 = (l1 ? l1 + ' ' : '') + words[i]; else l2 = (l2 ? l2 + ' ' : '') + words[i]; }
      text(g, l1, 1640, l2 ? 612 : 625, 18, rgba(ICE, 0.95), 'left', 600, 2);
      if (l2) text(g, l2, 1640, 640, 18, rgba(ICE, 0.95), 'left', 600, 2);
    } else text(g, 'INGET VÄDER', 1640, 625, 15, rgba(DIM, 1), 'center', 600, 2);
  }

  /** Text i flera rader inom bredden w (högst tre). */
  function wrap(g, s, x, y, w, size) {
    g.font = '500 ' + size + 'px Inter, Helvetica Neue, Arial, sans-serif';
    var words = String(s).split(' '), lineS = '', n = 0;
    for (var i = 0; i < words.length && n < 3; i++) {
      var t = lineS ? lineS + ' ' + words[i] : words[i];
      if (g.measureText(t).width > w && lineS) { text(g, lineS, x, y + n * (size + 7), size, rgba(ICE, 0.95), 'left', 500, 0); n++; lineS = words[i]; }
      else lineS = t;
    }
    if (lineS && n < 3) text(g, lineS, x, y + n * (size + 7), size, rgba(ICE, 0.95), 'left', 500, 0);
  }

  /** Vågformen under vädret (bara utsmyckning): ritad dubbelt så bred och skjuten i sidled av CSS (glider av sig själv). */
  function buildWave(host) {
    var box = el('div', 'o4-wave', host), c = el('canvas', '', box), g = c.getContext('2d'), i;
    c.width = 760; c.height = 110;
    for (i = 0; i < 380; i++) {
      var k = i % 190, a = Math.abs(Math.sin(k * 0.37) * Math.sin(k * 0.11 + 1) * Math.cos(k * 0.73)) * 44 * (0.3 + 0.7 * Math.pow(Math.abs(Math.sin(k / 190 * Math.PI)), 2));
      g.fillStyle = rgba(TEAL, 0.5 + a / 90);
      g.fillRect(i * 2, 55 - a, 1.2, a * 2 + 1);
    }
    line(g, 0, 55, 760, 55, 1, rgba(TEAL, 0.5));
  }

  /** En skärmsläckare visas (home.js): i v4 klädd som kontrollrummet. Bilderna och klockan är desamma. */
  function saver(layer, kind) {
    clearInterval(saverTimer);
    saverTimer = 0;
    var on = enabled();
    setClass(layer, 'h4-saver', on);
    if (!on) return;
    var host = kind === 'clock' ? layer.querySelector('.shift') || layer : layer;
    // Visas (on) eller förbereds (prep, home.js tonar in den två bildrutor senare).
    function shown() { return hasClass(layer, 'on') || hasClass(layer, 'prep'); }
    var c = el('canvas', 'h4-saverframe', null);
    c.width = W; c.height = H;
    clearInterval(saverSpin); saverSpin = 0;
    if (kind === 'clock') {
      // Viloläget O.R.T.I.: ramen, reaktorn, panelerna och vågformen; klockan och datumet (home.js) ligger överst.
      var spine = el('canvas', 'h4-saverframe', null);
      spine.width = W; spine.height = H;
      host.insertBefore(spine, host.querySelector('.clock'));
      drawSpine(spine.getContext('2d'));
      var stack = el('div', 'o4-stack', null);
      host.insertBefore(stack, host.querySelector('.clock'));
      var discs = buildStack(stack);
      var fr = el('canvas', 'h4-saverframe', null);
      fr.width = W; fr.height = H;
      host.insertBefore(fr, host.querySelector('.clock'));
      drawOrtiFrame(fr.getContext('2d'));
      host.insertBefore(c, host.querySelector('.clock'));
      buildWave(host);
      drawOrtiData(c.getContext('2d'));
      // Skivorna vrids tio gånger i sekunden (inte i skärmens 60): skärmsläckaren kan stå på i timmar.
      if (!hasClass(document.body, 'h4-low')) saverSpin = setInterval(function () {
        if (!shown()) { clearInterval(saverSpin); saverSpin = 0; return; }
        var t = Date.now() / 1000;
        for (var i = 0; i < discs.length; i++) {
          var v = 'rotate(' + ((t / discs[i][1] % 1) * 360 * discs[i][2]).toFixed(2) + 'deg)';
          discs[i][0].style.webkitTransform = discs[i][0].style.transform = v;
        }
      }, 100);
    } else {
      layer.appendChild(c);
      var g = c.getContext('2d');
      g.clearRect(0, 0, W, H);
      saverFrame(g, 'KONTROLLRUM  ::  VILOLÄGE');
    }
    // Dygnsringen och vädret följer med medan skärmsläckaren visas.
    saverTimer = setInterval(function () {
      if (!shown() || !c.parentNode) { clearInterval(saverTimer); saverTimer = 0; return; }
      var g2 = c.getContext('2d');
      if (kind === 'clock') drawOrtiData(g2); else { g2.clearRect(0, 0, W, H); saverFrame(g2, 'KONTROLLRUM  ::  VILOLÄGE'); }
    }, kind === 'clock' ? 30000 : 60000);
  }

  // MARK: - Start och stopp

  function build() {
    var sky = document.getElementById('sky'), top = document.getElementById('top');
    if (!sky || !top) return false;
    root = el('div', '', sky);
    root.id = 'holo4';
    // Dagens animation och färger (festive.js, t.ex. Barças på matchdagen) ska ligga över det mörka rummet. Startar v4
    // efter introt finns den redan i himlen, och då hamnade rummet över den: flytta den sist igen.
    var fest = document.getElementById('festive');
    if (fest && fest.parentNode === sky) sky.appendChild(fest);
    buildRings();
    buildSweep();
    stat = el('canvas', 'h4-static', root);   // över ringarna: mätvärden och etiketter ligger överst
    stat.width = W; stat.height = H;
    sctx = stat.getContext('2d');
    core = el('canvas', 'h4-core', root);
    core.width = CORE_W; core.height = CORE_H;
    core.style.left = (CX - CORE_W / 2) + 'px'; core.style.top = (CY - CORE_H / 2) + 'px';
    core.style.width = CORE_W + 'px'; core.style.height = CORE_H + 'px';
    cctx = core.getContext('2d');
    crestEl = el('img', 'h4-crest', root);   // Barça-läget: emblemet över ringarna, under klockan (#top ligger över #sky)
    crestEl.style.display = 'none';
    crestEl.onerror = function () { this.style.display = 'none'; };
    bootCanvas = el('canvas', 'h4-bootlines', root);
    bootCanvas.width = W; bootCanvas.height = H;
    bootCtx = bootCanvas.getContext('2d');
    buildMovers();
    buildOrbits(q.orbits < 0 ? 1 : q.orbits);
    sys = el('div', '', top);
    sys.id = 'h4sys';
    matchEl = el('div', '', top);
    matchEl.id = 'h4match';
    el('span', 'tag', matchEl); el('div', 'main', matchEl); el('div', 'sub', matchEl);
    goalEl = el('div', '', top, 'MÅL');
    buildAtom();
    goalEl.id = 'h4goal';
    nightEl = el('div', 'layer', document.getElementById('stage'));
    nightEl.id = 'h4night';
    bar = el('div', '', top);
    bar.id = 'h4bar';
    // Namnet uppe till vänster (Yuris val 2026-11-28; tidigare KONTROLLRUM och stad, vecka, dag)
    var logo = el('img', 'logo', bar);   // v5: atomen före namnet (syns bara i body.v5, holo4.css)
    logo.src = 'orti-emblem.png'; logo.alt = '';
    el('span', 'tag', bar, 'O.R.T.I.');
    el('span', 'l', bar, "ORTIZ'S RESPONSIVE TACTICAL INTELLIGENCE");
    el('span', 'r', bar);
    return true;
  }

  function start() {
    if (running) return;
    if (!root && !build()) return;
    resize();
    running = true;
    if (wakeNext) {
      // Tillbaka från skärmsläckaren: allt står redan på plats under den. Ingen startsekvens, bara en mjuk inzoomning
      // samtidigt som skärmsläckaren tonar ut, och visarna där de var.
      wakeNext = false;
      bootAt = Date.now() - 5000;
      bootCanvas.style.display = 'none';
      setClass(document.body, 'h4-boot', false);
      setClass(document.body, 'h4-wake', true);
      clearTimeout(wakeTimer);
      wakeTimer = setTimeout(function () { setClass(document.body, 'h4-wake', false); }, 1300);
    } else if (!introDone && Date.now() - startedAt < 20000) {
      // Appen har just startat: introt (nätverket, blixten, ringen) först, och rummets startsekvens under det
      introDone = true;
      setClass(document.body, 'h4-intro', true);
      playIntro(function () { bootNow(); setClass(document.body, 'h4-intro', false); });
      needle.temp = needle.match = null;
    } else {
      bootNow();
      needle.temp = needle.match = null;
    }
    needleMoving = true;
    modelKey = '';
    refresh();
    drift();
    if (!driftTimer) driftTimer = setInterval(drift, 30000);
    if (window.WeatherBg && WeatherBg.hold) WeatherBg.hold(true);   // himlen bakom rummet behöver inte röra sig
    lastFrame = 0;
    perf.since = 0; perf.frames = 0; perf.ms = 0;
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    clearInterval(driftTimer); driftTimer = 0;
    drift();   // tillbaka på plats
    if (window.WeatherBg && WeatherBg.hold) WeatherBg.hold(false);
    if (ret) ret.style.display = 'none';
  }

  /** Följer inställningen och läget: på i v4 när startsidan syns, av annars. Byte av utseende lägger om dockan. */
  var hadHud = false;   // jobbet: kontorets Kontrollrum-stil (body.hud, android/kontor.js) är av medan v4 visas
  function apply() {
    var on = enabled();
    setClass(document.body, 'v4', on);
    var nv5 = on && Prefs.look() === 'v5';   // v5: samma rum, med atomen i mitten och tiden och datumet på ringarna
    setClass(document.body, 'v5', nv5);
    if (nv5 !== v5) { v5 = nv5; modelKey = ''; lastSec = -1; atomLast = 0; karnaLast = 0; atomCss = {}; if (root) updateFrames(); if (running) refresh(); }
    if (on && hasClass(document.body, 'hud')) { hadHud = true; setClass(document.body, 'hud', false); }
    else if (!on && hadHud) { hadHud = false; setClass(document.body, 'hud', true); }
    if (on !== wasOn) {
      var first = wasOn === null;
      wasOn = on;
      if (!(first && !on) && window.FreeMyTV && FreeMyTV.relayout) FreeMyTV.relayout();
    }
    if (typeof Prefs !== 'undefined' && Prefs.holoQuality && (Prefs.holoQuality() !== q.level || q.orbits < 0)) setQuality(Prefs.holoQuality());
    var hidden = paused || document.hidden || (window.Hud && Hud.isOn && Hud.isOn());
    if (on && !hidden) start(); else stop();
    // Startsidan döljs vid start när v4 är valt (index.html): fram nu, i v4 med startsekvensen, annars som vanligt.
    if (hasClass(document.body, 'v4-pre') && (running || !on)) setClass(document.body, 'v4-pre', false);
  }

  document.addEventListener('visibilitychange', apply);
  // Var 5:e sekund: datan och rutornas lägen (Barça byter sida var 12:e sekund), och om v4 har slagits på.
  setInterval(function () {
    if (running) { refresh(); if (sysFps) sysFps.textContent = fpsText(); }
    else if (enabled() && !paused && !document.hidden) apply();
  }, 5000);
  setInterval(function () { if (running) { modelKey = ''; refresh(); } }, 60000);
  setTimeout(apply, hasClass(document.body, 'v4-pre') ? 150 : 600);

  return {apply: apply, refresh: refresh, setQuality: setQuality, saver: saver, isRunning: function () { return running; },
    /** O.R.T.I. talar (kontor/orti.js, ljudnivån 0–1): atomen i v5 pulserar och elektronerna går fortare. */
    level: function (lv) { atomLevel = Math.max(0, Math.min(1, +lv || 0)); },
    /** För tester: kärnans senaste bildruta i v5 (karna.js). */
    karna: function () { return kf && {state: kf.state, pulse: kf.pulse, act: kf.act, voice: kf.voice, mic: kf.mic, calm: kf.calm}; },
    /** Det Cykler och Vecka tar upp i vänstra kolumnen, [överkant, underkant] (för Rutor, rutor.js). */
    leftZones: function () {
      var z = [];
      if (nodes.cycles) z.push([GAUGE_Y - 110, GAUGE_Y + GAUGE_R + 46]);
      if (nodes.week) z.push([WEEK_Y - 84, WEEK_Y + 56]);
      return z;
    },
    /** En nod slogs av eller på, eller nattläget ändrades (Hemskärm): allt läses och ritas om. */
    relayout: function () { modelKey = ''; if (running) refresh(); else apply(); },
    /** Ringtemat ändrades (Hemskärm → Utseende → Ringar): färgerna byts direkt, utom under Barça-läget och larm. */
    rings: function () { if (!mode.alarm && !mode.barca) setPalette(ringTheme()); return ringTheme(); },
    /** Skärmsläckarna (home.js): motorn vilar medan en av dem täcker startsidan. */
    pause: function (on) { if (paused !== !!on) { paused = !!on; if (!paused && !running) wakeNext = true; apply(); } },
    /** För tester: läget just nu. */
    debug: function () { return {model: model, links: links.length, slots: slots.length, fps: q.fps, orbits: orbits.length, perf: {fps: perf.fps, msPerFrame: perf.msPer}}; }};
})();
