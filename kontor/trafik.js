/*
 * Trafikrutan, under Barça-rutan uppe till höger: restiden med bil just nu (med köer) för en sträcka, från TomTom.
 * Bara på jobbets TV (mappen kontor/, med CONFIG.traffic från android/kontor.js: Palmbladsgatan 8 → Ritargatan 4).
 * TomTom-nyckeln skrivs in på TV:n (Inställningar → Hemskärm → Trafiknyckel) och stannar där: den finns aldrig i repot.
 * Var 5:e minut under CONFIG.traffic.days/hours (vardagar 07–18), annars var 30:e minut. ES5.
 *
 * Samma anrop ger också vägen: den snabbaste just nu och upp till två andra (maxAlternatives), med köerna längs vägen
 * (sectionType=traffic) och gatunamnen (instruktionerna). Rutan ritar dem som en liten karta bredvid restiden: den
 * snabbaste i trafikens färg med köerna markerade, de andra svaga. Ingen kartbild hämtas – bara linjerna.
 *
 * Dagens restider sparas (fmtv.traffic.day, en punkt per svar), och under trafiktiderna frågar rutan var 30:e minut
 * också hur lång resan blir om 30, 60, 90, 120 och 180 minuter (departAt, TomToms prognos, bara summan: fem små
 * anrop). Command Center (kommando.js) ritar dem: restiden hittills i dag och prognosen framåt.
 */
var Trafik = (function () {
  'use strict';
  var C = window.CONFIG && CONFIG.traffic;
  if (!C) return null;

  var API = 'https://api.tomtom.com/routing/1/calculateRoute/';
  var data = null, err = '', timer = 0, seq = 0, ahead = [], aheadAt = 0, DAYKEY = 'fmtv.traffic.day';

  function ymd(d) { return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  /** Dagens restider: {d, s: [[tid, minuter, kö i minuter]]}. */
  function day() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem(DAYKEY) || 'null'); } catch (e) { o = null; }
    return o && o.d === ymd(new Date()) && o.s ? o : {d: ymd(new Date()), s: []};
  }
  function logDay(s) {
    var o = day();
    o.s.push([Date.now(), Math.max(1, Math.round(s.travelTimeInSeconds / 60)), Math.round((s.trafficDelayInSeconds || 0) / 60)]);
    if (o.s.length > 220) o.s.shift();
    try { localStorage.setItem(DAYKEY, JSON.stringify(o)); } catch (e) {}
  }

  /** Prognosen: restiden om 30–180 minuter (departAt i stickans lokala tid), en fråga i taget. */
  function loadAhead(k) {
    var offs = [30, 60, 90, 120, 180], got = [], i = 0, base = Date.now();
    aheadAt = base;
    function next() {
      if (i >= offs.length) { ahead = got; render(); return; }
      var t = new Date(base + offs[i++] * 60000);
      var at = t.getFullYear() + '-' + two(t.getMonth() + 1) + '-' + two(t.getDate()) + 'T' + two(t.getHours()) + ':' + two(t.getMinutes()) + ':00';
      var x = new XMLHttpRequest();
      try {
        x.open('GET', API + C.from[0] + ',' + C.from[1] + ':' + C.to[0] + ',' + C.to[1] + '/json?traffic=true&travelMode=car&routeType=fastest'
          + '&routeRepresentation=summaryOnly&departAt=' + encodeURIComponent(at) + '&key=' + encodeURIComponent(k), true);
        x.timeout = 15000;
        x.onload = function () {
          var j = null;
          try { j = JSON.parse(x.responseText); } catch (e) {}
          var s = x.status === 200 && j && j.routes && j.routes[0] && j.routes[0].summary;
          if (s) got.push([t.getTime(), Math.max(1, Math.round(s.travelTimeInSeconds / 60))]);
          setTimeout(next, 400);
        };
        x.onerror = x.ontimeout = function () { setTimeout(next, 400); };
        x.send();
      } catch (e) { setTimeout(next, 400); }
    }
    next();
  }

  function key() { return typeof Prefs !== 'undefined' && Prefs.tomtomKey ? Prefs.tomtomKey() : ''; }
  function map() { return typeof Prefs === 'undefined' || !Prefs.trafficMap || Prefs.trafficMap(); }
  function on() { return typeof Prefs === 'undefined' || !Prefs.traffic || Prefs.traffic(); }

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(d) { return two(d.getHours()) + ':' + two(d.getMinutes()); }

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  /** Under arbetstid: CONFIG.traffic.days (1 = måndag … 7 = söndag) och hours [från, till). */
  function busy() {
    var d = new Date(), day = d.getDay() || 7, h = d.getHours();
    var days = C.days || [1, 2, 3, 4, 5], hours = C.hours || [7, 18];
    return days.indexOf(day) >= 0 && h >= hours[0] && h < hours[1];
  }

  function url(k) {
    return API + C.from[0] + ',' + C.from[1] + ':' + C.to[0] + ',' + C.to[1]
      + '/json?traffic=true&travelMode=car&routeType=fastest&maxAlternatives=2&sectionType=traffic&instructionsType=text&language=sv-SE'
      + '&key=' + encodeURIComponent(k);
  }

  /** Frågar TomTom om sträckan med nyckeln k; done(error, summary). error.rejected när TomTom sa nej till nyckeln. */
  function ask(k, done) {
    var x = new XMLHttpRequest(), over = false;
    function end(e, s, rs) { if (!over) { over = true; done(e, s, rs); } }
    try {
      x.open('GET', url(k), true);
      x.timeout = 15000;
      x.onload = function () {
        if (x.status === 401 || x.status === 403) { var r = new Error('TomTom sa nej till nyckeln'); r.rejected = true; end(r); return; }
        if (x.status !== 200) { end(new Error('HTTP ' + x.status)); return; }
        var j = null;
        try { j = JSON.parse(x.responseText); } catch (e) {}
        var s = j && j.routes && j.routes[0] && j.routes[0].summary;
        if (!s) { end(new Error('inget svar om vägen')); return; }
        end(null, s, routes(j.routes));
      };
      x.onerror = function () { end(new Error('inget nät')); };
      x.ontimeout = function () { end(new Error('för långsamt svar')); };
      x.send();
    } catch (e) { end(e); }
  }

  /** Vägarna ur TomTom-svaret: [{pts: [[lat, lon]…], sec, jams: [[från, till, grad]], via}], snabbaste först. */
  function routes(list) {
    var out = [], i, k;
    for (i = 0; i < list.length && i < 3; i++) {
      var r = list[i], pts = [], legs = r.legs || [];
      for (k = 0; k < legs.length; k++) {
        var p = legs[k].points || [];
        for (var n = 0; n < p.length; n++) if (typeof p[n].latitude === 'number') pts.push([p[n].latitude, p[n].longitude]);
      }
      if (pts.length < 2) continue;
      var jams = [], sec = r.sections || [];
      for (k = 0; k < sec.length; k++) {
        if (sec[k].sectionType === 'TRAFFIC' && sec[k].endPointIndex > sec[k].startPointIndex)
          jams.push([sec[k].startPointIndex, sec[k].endPointIndex, sec[k].magnitudeOfDelay || 0]);
      }
      out.push({pts: pts, sec: r.summary ? r.summary.travelTimeInSeconds : 0, jams: jams, via: via(r)});
    }
    out.sort(function (a, b) { return a.sec - b.sec; });
    return out;
  }

  /** Gatan eller vägen man kör längst på (efter instruktionerna), t.ex. "Kungsgatan" eller "E4". */
  function via(r) {
    var ins = r.guidance && r.guidance.instructions, len = {}, best = '', most = 0, total = r.summary ? r.summary.lengthInMeters : 0;
    if (!ins || !ins.length) return '';
    for (var i = 0; i < ins.length; i++) {
      var name = (ins[i].roadNumbers && ins[i].roadNumbers[0]) || ins[i].street || '';
      var next = i + 1 < ins.length ? ins[i + 1].routeOffsetInMeters : total;
      if (!name || typeof next !== 'number') continue;
      len[name] = (len[name] || 0) + Math.max(0, next - (ins[i].routeOffsetInMeters || 0));
      if (len[name] > most) { most = len[name]; best = name; }
    }
    return String(best).slice(0, 28);
  }

  var NS = 'http://www.w3.org/2000/svg', MAP_W = 118, MAP_H = 92;
  function svg(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) if (attrs.hasOwnProperty(k)) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /** Den lilla kartan: alla vägar i samma skala (norr uppåt), den snabbaste överst i färgen lv. */
  function drawMap(box, rs, lv) {
    var minLa = 90, maxLa = -90, minLo = 180, maxLo = -180, i, k;
    for (i = 0; i < rs.length; i++) for (k = 0; k < rs[i].pts.length; k++) {
      var q = rs[i].pts[k];
      if (q[0] < minLa) minLa = q[0]; if (q[0] > maxLa) maxLa = q[0];
      if (q[1] < minLo) minLo = q[1]; if (q[1] > maxLo) maxLo = q[1];
    }
    var cos = Math.cos((minLa + maxLa) / 2 * Math.PI / 180), w = Math.max(1e-6, (maxLo - minLo) * cos), h = Math.max(1e-6, maxLa - minLa);
    var pad = 8, sc = Math.min((MAP_W - 2 * pad) / w, (MAP_H - 2 * pad) / h);
    var ox = (MAP_W - w * sc) / 2, oy = (MAP_H - h * sc) / 2;
    function xy(q) { return (ox + (q[1] - minLo) * cos * sc).toFixed(1) + ',' + (oy + (maxLa - q[0]) * sc).toFixed(1); }
    function path(pts, from, to) { var d = []; for (var n = from; n <= to && n < pts.length; n++) d.push(xy(pts[n])); return 'M' + d.join('L'); }
    var COL = {green: '#ACD0E1', yellow: '#DAA746', red: '#FF7A70'};
    var m = svg('svg', {width: MAP_W, height: MAP_H, viewBox: '0 0 ' + MAP_W + ' ' + MAP_H, 'class': 'map'});
    m.style.cssText = 'position:absolute;right:0;top:38px;overflow:visible';
    svg('rect', {x: 0.5, y: 0.5, width: MAP_W - 1, height: MAP_H - 1, fill: 'rgba(6,17,29,0.55)', stroke: 'rgba(172,208,225,0.25)', 'stroke-width': 1}, m);
    for (i = rs.length - 1; i >= 1; i--)
      svg('path', {d: path(rs[i].pts, 0, rs[i].pts.length - 1), fill: 'none', stroke: 'rgba(172,208,225,0.32)', 'stroke-width': 2, 'stroke-dasharray': '3 3', 'stroke-linejoin': 'round'}, m);
    var best = rs[0];
    svg('path', {d: path(best.pts, 0, best.pts.length - 1), fill: 'none', stroke: COL[lv] || COL.green, 'stroke-width': 3.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'}, m);
    for (i = 0; i < best.jams.length; i++) {
      var j = best.jams[i];
      svg('path', {d: path(best.pts, j[0], j[1]), fill: 'none', stroke: j[2] >= 3 ? COL.red : COL.yellow, 'stroke-width': 4.5, 'stroke-linecap': 'round'}, m);
    }
    var a = xy(best.pts[0]).split(','), b = xy(best.pts[best.pts.length - 1]).split(',');
    svg('circle', {cx: a[0], cy: a[1], r: 4, fill: '#07121E', stroke: '#F3F9FD', 'stroke-width': 1.5}, m);
    svg('rect', {x: b[0] - 4, y: b[1] - 4, width: 8, height: 8, fill: '#F3F9FD', transform: 'rotate(45 ' + b[0] + ' ' + b[1] + ')'}, m);
    box.appendChild(m);
    box.style.minHeight = (38 + MAP_H) + 'px';
  }

  function load() {
    clearTimeout(timer);
    timer = setTimeout(load, (busy() ? 5 : 30) * 60000);
    if (!on() || !key()) { render(); return; }
    var mine = ++seq;
    ask(key(), function (e, s, rs) {
      if (mine !== seq) return;
      if (e) err = e.rejected ? 'TomTom godkänner inte nyckeln. Byt den under Inställningar → Hemskärm → Trafiknyckel.'
        : 'Kunde inte hämta trafiken just nu (' + e.message + ').';
      else {
        err = ''; data = {s: s, at: Date.now(), rs: rs || []};
        logDay(s);
        if (busy() && Date.now() - aheadAt > 29 * 60000) loadAhead(key());
      }
      render();
    });
  }

  /** Grön utan kö, gul vid 3–9 minuters kö, röd från 10. */
  function level(delayMin) { return delayMin >= 10 ? 'red' : delayMin >= 3 ? 'yellow' : 'green'; }

  /** Rutans plats till höger: under Barça-rutan (och dess knapp) när den också står till höger, annars under knapparna. */
  function place(box) {
    if (window.Rutor && Rutor.handles('trafik')) return;   // flyttad under Hemskärm → Rutor
    var y = 216, barca = document.getElementById('barca'), pill = document.getElementById('barcapill');
    if (barca && barca.offsetHeight && barca.offsetLeft > 960) {
      y = barca.offsetTop + barca.offsetHeight + 24;
      if (pill && pill.offsetHeight && pill.style.display !== 'none') y = Math.max(y, pill.offsetTop + pill.offsetHeight + 24);
    }
    box.style.top = y + 'px';
  }

  function render() {
    var top = document.getElementById('top'), box = document.getElementById('trafik');
    if (!top) return;
    if (!on()) { if (box) box.parentNode.removeChild(box); return; }
    if (!box) { box = el('div', 'glass', top); box.id = 'trafik'; }
    box.className = 'glass';
    box.innerHTML = '';
    box.style.minHeight = '';
    var head = el('div', 'head', box);
    el('span', 'dot', head);
    el('span', 'name', head, 'Trafiken ' + (C.label || 'hem'));
    if (data) el('span', 'stamp', head, 'uppdaterad ' + hm(new Date(data.at)));

    if (!key()) {
      el('div', 'none', box, 'Lägg in din TomTom-nyckel: Inställningar → Hemskärm → Trafiknyckel.');
    } else if (!data) {
      el('div', 'none', box, err || 'Hämtar trafiken…');
    } else {
      var s = data.s, min = Math.max(1, Math.round(s.travelTimeInSeconds / 60)), delay = Math.round((s.trafficDelayInSeconds || 0) / 60);
      var lv = level(delay);
      box.className = 'glass ' + lv;
      var row = el('div', 'now', box);
      el('span', 'time', row, min + ' min');
      el('span', 'state ' + lv, row, delay >= 1 ? '+' + delay + ' min kö' : 'Fritt');
      var arrive = new Date(Date.now() + s.travelTimeInSeconds * 1000);
      var km = (s.lengthInMeters / 1000).toFixed(1).replace('.', ',');
      var rs = data.rs || [], via0 = rs.length && rs[0].via, withMap = rs.length && map();
      if (!withMap) el('div', 'line', box, km + ' km  ::  framme ' + hm(arrive) + (via0 ? '  ::  via ' + via0 : C.route ? '  ::  ' + C.route : ''));
      else {
        // Med kartan: två korta rader bredvid den – vägen och ankomsten, sedan längden och skillnaden mot nästa väg.
        var alt = rs.length > 1 ? Math.round((rs[1].sec - rs[0].sec) / 60) : 0;
        var l1 = el('div', 'line', box, (via0 ? 'via ' + via0 + '  ::  ' : '') + 'framme ' + hm(arrive));
        var l2 = el('div', 'line', box, km + ' km' + (alt >= 1 ? '  ::  annan väg +' + alt + ' min' : ''));
        l1.style.cssText = l2.style.cssText = 'padding-right:' + (MAP_W + 12) + 'px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
        try { drawMap(box, rs, lv); } catch (x) {}
      }
      if (err) el('div', 'warn', box, err);
    }
    place(box);
  }

  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
  setTimeout(load, 800);
  // Barça-rutan växer och krymper: rutan följer efter. "Framme" går framåt med klockan.
  setInterval(function () { var b = document.getElementById('trafik'); if (b) place(b); }, 2000);
  setInterval(render, 60000);

  return {
    refresh: load,
    /** Läget nu för skärmsläckaren (hud.js): {min, delay, level, arrive}, eller null utan svar från TomTom. */
    state: function () {
      if (!on() || !key() || !data) return null;
      var s = data.s, delay = Math.round((s.trafficDelayInSeconds || 0) / 60);
      return {min: Math.max(1, Math.round(s.travelTimeInSeconds / 60)), delay: delay, level: level(delay),
        arrive: hm(new Date(Date.now() + s.travelTimeInSeconds * 1000)), at: hm(new Date(data.at)),
        km: (s.lengthInMeters / 1000).toFixed(1).replace('.', ','), via: data.rs && data.rs[0] ? data.rs[0].via : ''};
    },
    /** Systemövervakningen (O.R.T.I. Office): {key, hours (inom trafiktiderna nu), at (senaste svar), err}. */
    health: function () {
      var c = (window.CONFIG && CONFIG.traffic) || {}, d = new Date(), h = d.getHours();
      var inHours = (!c.days || c.days.indexOf(d.getDay()) >= 0) && (!c.hours || (h >= c.hours[0] && h < c.hours[1]));
      return {key: !!key(), hours: inHours, at: data ? data.at : 0, err: err};
    },
    /** Dagens restider och prognosen (Command Center): {past: [[tid, min, kö]], ahead: [[tid, min]]}. */
    history: function () { return {past: day().s.slice(), ahead: ahead.slice()}; },
    /** Provar en nyckel innan den sparas: done(error), med error.rejected när TomTom sa nej. */
    check: function (k, done) { ask(k, function (e) { done(e); }); }
  };
})();
