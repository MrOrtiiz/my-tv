/*
 * O.R.T.I. Office: Performance Monitor – arbetsdagens utveckling (bara jobbets TV). Tre cirkelmätare (SVG) och två
 * värden, bara ur riktiga uppgifter:
 *
 *   DAGEN     arbetsdagens förlopp i procent (Office day.start–day.end, Stockholmstid)
 *   MÖTEN     genomförda av planerade i dag (kalendern; ett möte är genomfört när dess sluttid har passerat)
 *   UPPDRAG   slutförda i dag av slutförda + återstående (Mission Control)
 *   FOKUS     genomförd fokustid i dag (Deep Focus, fokus.js)
 *   KVAR      tid kvar av arbetsdagen
 *
 * Saknas en källa visar mätaren ett streck. I End of Day är panelen dagens resultat. ES5.
 */
var Prestanda = (function () {
  'use strict';

  var P = null, gauges = {}, vals = null, lastKey = '', R = 46, C = 2 * Math.PI * R;
  var NS = 'http://www.w3.org/2000/svg';

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function dur(min) { min = Math.max(0, Math.round(min)); return min >= 60 ? Math.floor(min / 60) + ' h ' + (min % 60) + ' min' : min + ' min'; }

  function gauge(parent, id, label) {
    var g = el('div', 'o-gauge', parent);
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 112 112');
    svg.setAttribute('width', '112');
    svg.setAttribute('height', '112');
    var tick = document.createElementNS(NS, 'circle');
    tick.setAttribute('cx', '56'); tick.setAttribute('cy', '56'); tick.setAttribute('r', '53'); tick.setAttribute('class', 'tick');
    var bg = document.createElementNS(NS, 'circle');
    bg.setAttribute('cx', '56'); bg.setAttribute('cy', '56'); bg.setAttribute('r', String(R)); bg.setAttribute('class', 'bg');
    var arc = document.createElementNS(NS, 'circle');
    arc.setAttribute('cx', '56'); arc.setAttribute('cy', '56'); arc.setAttribute('r', String(R)); arc.setAttribute('class', 'arc');
    arc.setAttribute('stroke-dasharray', C.toFixed(1));
    arc.setAttribute('stroke-dashoffset', C.toFixed(1));
    arc.setAttribute('transform', 'rotate(-90 56 56)');
    svg.appendChild(tick); svg.appendChild(bg); svg.appendChild(arc);
    g.appendChild(svg);
    var v = el('div', 'o-gv', g), l = el('div', 'o-gl', g, label);
    gauges[id] = {arc: arc, v: v, l: l, g: g};
  }

  function setGauge(id, frac, text) {
    var g = gauges[id];
    if (!g) return;
    g.v.textContent = text;
    g.g.className = 'o-gauge' + (frac === null ? ' none' : '');
    g.arc.setAttribute('stroke-dashoffset', (C * (1 - (frac === null ? 0 : Math.max(0, Math.min(1, frac))))).toFixed(1));
  }

  /** Dagens värden: allt null som saknas. */
  function values() {
    var r = {day: Office.dayProgress(), meet: null, tasks: null, focus: window.Fokus ? Fokus.today() : null};
    var a = window.Agenda ? Agenda.state() : null;
    if (a && a.list) r.meet = {done: a.done, planned: a.timed};
    if (window.Uppdrag) { var s = Uppdrag.stats(); r.tasks = {done: s.doneToday, left: s.left}; }
    return r;
  }

  function render() {
    if (!P) return;
    var v = values(), key = JSON.stringify(v && [v.day && Math.round(v.day.frac * 200), v.meet, v.tasks, v.focus && Math.floor(v.focus / 60000)]);
    vals = v;
    if (key === lastKey) return;
    lastKey = key;
    var eod = window.Lagen && Lagen.current().mode === 'eod';
    P.tag.textContent = eod ? 'DAGENS RESULTAT' : 'PRESTANDA  ::  IDAG';
    if (v.day) setGauge('day', v.day.frac, Math.round(v.day.frac * 100) + '%');
    else setGauge('day', null, '–');
    if (v.meet && v.meet.planned) setGauge('meet', v.meet.done / v.meet.planned, v.meet.done + '/' + v.meet.planned);
    else setGauge('meet', v.meet ? 0 : null, v.meet ? '0' : '–');
    if (v.tasks && v.tasks.done + v.tasks.left) setGauge('tasks', v.tasks.done / (v.tasks.done + v.tasks.left), v.tasks.done + '/' + (v.tasks.done + v.tasks.left));
    else setGauge('tasks', v.tasks ? 0 : null, v.tasks ? '0' : '–');
    P.focusV.textContent = v.focus === null ? '–' : dur(v.focus / 60000);
    P.leftV.textContent = !v.day ? 'LEDIG DAG' : v.day.over ? 'SLUT FÖR IDAG' : dur(v.day.left);
    P.stamp.textContent = !v.day ? '' : v.day.over ? 'AVSLUTAD' : v.day.started ? 'PÅGÅR' : 'INTE BÖRJAD';
  }

  function init() {
    if (P || !window.OfficeView) return;
    P = OfficeView.panel('perf', 'PRESTANDA  ::  IDAG');
    var row = el('div', 'o-gauges', P.body);
    gauge(row, 'day', 'DAGEN');
    gauge(row, 'meet', 'MÖTEN');
    gauge(row, 'tasks', 'UPPDRAG');
    var kv = el('div', 'o-kv', P.body);
    var a = el('div', 'o-kvr', kv); el('span', 'o-k', a, 'FOKUSTID'); P.focusV = el('span', 'o-v', a);
    var b = el('div', 'o-kvr', kv); el('span', 'o-k', b, 'KVAR AV DAGEN'); P.leftV = el('span', 'o-v', b);
    OfficeView.register('perf', P.root);
    render();
    setInterval(render, 20000);
    Office.on('tasks', function () { render(); });
    Office.on('focus', function () { lastKey = ''; render(); });
    Office.on('mode', function () { lastKey = ''; render(); });
    Office.on('settings', function () { lastKey = ''; render(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);

  /** OK på Prestanda: dagen i ord. */
  function summary() {
    var v = values(), s = [];
    if (!v.day) return 'I dag är ingen arbetsdag.';
    s.push(v.day.over ? 'Arbetsdagen är slut.' : 'Arbetsdagen är ' + Math.round(v.day.frac * 100) + ' procent klar, ' + dur(v.day.left) + ' kvar.');
    if (v.meet && v.meet.planned) s.push(v.meet.done + ' av ' + v.meet.planned + ' möten är genomförda.');
    if (v.tasks) s.push(v.tasks.done + ' arbetsuppgifter slutförda i dag.');
    if (v.focus) s.push('Fokustid ' + dur(v.focus / 60000) + '.');
    return s.join(' ');
  }

  /**
   * Kontrollrummets ring (holo4.js ritar den i nedre bågen): arbetsdagen med dagens möten utlagda på den, och siffrorna.
   * null när ringen inte ska synas (Office av, Produktivitet av, ingen arbetsdag i dag).
   */
  function ring() {
    if (!window.Office || !Office.mod('perf') || !window.OfficeView || !OfficeView.active()) return null;
    var t = Office.now(), d = Office.dayProgress(t);
    if (!d) return null;
    var p = function (x) { var m = /^(\d{1,2}):(\d\d)$/.exec(String(x || '')); return m ? +m[1] * 60 + +m[2] : NaN; };
    var a = p(Office.get('day.start')), b = p(Office.get('day.end')), nowMin = t.min + t.s / 60, ms = Date.now(), list = [];
    if (isNaN(a) || isNaN(b) || b <= a) return null;
    var v = values(), st = window.Agenda ? Agenda.state() : null, l = st && st.list ? st.list : [];
    for (var i = 0; i < l.length && list.length < 16; i++) {
      var e = l[i];
      if (e.allDay || !e.start || !e.end) continue;
      var s0 = nowMin + (e.start - ms) / 60000, s1 = nowMin + (e.end - ms) / 60000;
      if (s1 <= a || s0 >= b) continue;
      list.push({a: (Math.max(a, s0) - a) / (b - a), b: (Math.min(b, s1) - a) / (b - a), st: e.end <= ms ? 'done' : e.start <= ms ? 'now' : 'next'});
    }
    return {frac: d.frac, over: d.over, started: d.started, left: d.left, start: Office.get('day.start'), end: Office.get('day.end'),
      hours: (b - a) / 60, first: a, meetings: list, meet: v.meet, tasks: v.tasks, focus: v.focus,
      eod: !!(window.Lagen && Lagen.current().mode === 'eod')};
  }

  return {values: values, summary: summary, ring: ring, render: function () { lastKey = ''; render(); }};
})();
