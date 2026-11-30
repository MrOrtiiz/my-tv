/*
 * O.R.T.I. Office: Agenda – Daily Briefing (bara jobbets TV). Dagens möten som en lodrät tidslinje i v4:s stil, ur
 * samma kalender som kalenderrutan (kalender.js: Outlook och Google via ditt Apps Script). Ingen ny koppling.
 *
 *   pågående   tydlig markering och tid kvar
 *   nästa      pulserande punkt och nedräkning i realtid (uppdateras varje sekund medan panelen syns)
 *   klara      tonade
 *   lediga     luckor mellan möten (minst 15 minuter) som egna rader
 *   stämpel    antal kvar i dag
 *
 * I End of Day visar den morgondagens agenda under dagens. Integritetsläget: bara "Möte" och tiden. Ett möte som börjar
 * inom tio minuter flaggas som viktigt (Office 'priority'), så att rotationen visar agendan. Saknas kalendern sägs det;
 * är datan gammal står det när den hämtades. ES5.
 */
var Agenda = (function () {
  'use strict';

  var P = null, lastKey = '', nextEl = null, nextStart = 0, nowEl = null, nowEnd = 0;

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function dur(min) { return min >= 60 ? Math.floor(min / 60) + ' h' + (min % 60 ? ' ' + (min % 60) + ' min' : '') : min + ' min'; }
  function title(e) { return Office.privacy() ? 'Möte' : String(e.title || '').trim() || 'Namnlöst'; }
  function count(t) {
    var s = Math.max(0, Math.round(t / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return (h ? h + ':' + two(m) : two(m)) + ':' + two(s % 60);
  }

  /** Dagens riktiga möten (inte inställda), heldagar för sig. */
  function day(off) {
    var l = window.Kalender && Kalender.day ? Kalender.day(off) : null;
    if (l === null) return null;
    var out = [];
    for (var i = 0; i < l.length; i++) if (!l[i].cancelled) out.push(l[i]);
    return out;
  }

  function state() {
    var l = day(0), t = Date.now(), r = {list: l, now: null, next: null, left: 0, done: 0, timed: 0};
    if (!l) return r;
    for (var i = 0; i < l.length; i++) {
      var e = l[i];
      if (e.allDay) continue;
      r.timed++;
      if (e.end <= t) r.done++;
      else { r.left++; if (e.start <= t && !r.now) r.now = e; else if (e.start > t && !r.next) r.next = e; }
    }
    return r;
  }

  function line(parent, e, cls, when) {
    var row = el('div', 'o-row ' + cls, parent);
    el('span', 'o-dot', row);
    el('span', 'o-t', row, when);
    var b = el('span', 'o-b', row);
    el('span', 'o-n', b, title(e));
    if (e.where && !Office.privacy()) el('span', 'o-w', b, e.where);
    return row;
  }

  /** Ryms det? Platsens höjd sätts av rotation.js (maxHeight); utan den (inte placerad än) räknas det som ja. */
  function fits() {
    var max = parseInt(P.root.style.maxHeight, 10);
    return !max || !P.root.offsetHeight || P.root.scrollHeight <= max + 1;
  }

  function render() {
    if (!P) return;
    var st = state(), l = st.list, t = Date.now(), eod = window.Lagen && Lagen.current().mode === 'eod';
    var key = JSON.stringify([l && l.length, st.done, st.now && st.now.start, st.next && st.next.start, Office.privacy(), eod, Math.floor(t / 60000), P.root.style.maxHeight]);
    if (key === lastKey) { tick(); return; }
    lastKey = key;
    // Så många rader som ryms: först utan det senast klara, sedan färre kommande (pågående och nästa står alltid kvar).
    var tries = [[true, eod ? 4 : 7], [false, eod ? 4 : 7], [false, 5], [false, 4], [false, 3], [false, 2]];
    for (var ti = 0; ti < tries.length; ti++) {
      draw(st, l, t, eod, tries[ti][0], tries[ti][1], eod ? (ti > 2 ? 2 : 4) : 4);
      if (fits()) break;
    }
    tick();
    // Möte inom tio minuter: viktigt, så att rotationen visar agendan.
    if (st.next && st.next.start - t <= 10 * 60000) Office.emit('priority', {id: 'agenda', until: st.next.start + 60000});
  }

  function draw(st, l, t, eod, keepDone, max, maxTomorrow) {
    P.body.innerHTML = '';
    nextEl = nowEl = null;
    if (!window.Kalender || !Kalender.linked || !Kalender.linked()) {
      P.stamp.textContent = 'SAKNAS';
      el('div', 'o-none', P.body, 'Kalendern är inte kopplad. Lägg in kalenderlänken under Inställningar → Hemskärm.');
      return;
    }
    if (l === null) { P.stamp.textContent = 'AV'; el('div', 'o-none', P.body, 'Kalenderrutan är avstängd under Hemskärm.'); return; }
    var h = Kalender.health ? Kalender.health() : null;
    var stale = h && h.at && t - h.at > 20 * 60000;
    P.stamp.textContent = (stale ? 'INAKTUELL ' + hm(h.at) + '  ·  ' : '') + (st.left ? st.left + ' KVAR' : st.timed ? 'KLART' : 'TOMT');
    var list = el('div', 'o-line', P.body);
    // Heldagar överst, sedan tidslinjen; de som är klara (utom det senaste) får lämna plats när det är trångt.
    var timed = [], i;
    for (i = 0; i < l.length; i++) if (l[i].allDay) line(list, l[i], 'allday', 'HELDAG');
    for (i = 0; i < l.length; i++) if (!l[i].allDay) timed.push(l[i]);
    var firstLeft = 0;
    while (firstLeft < timed.length && timed[firstLeft].end <= t) firstLeft++;
    var from = keepDone ? Math.max(0, firstLeft - 1) : firstLeft, shown = 0;
    if (!timed.length) el('div', 'o-none', list, 'Inga möten i dag.');
    for (i = from; i < timed.length && shown < max; i++) {
      var e = timed[i], prev = i > from ? timed[i - 1] : null;
      if (prev && e.start - prev.end >= 15 * 60000 && e.end > t) {
        var gap = Math.round((e.start - Math.max(prev.end, t)) / 60000);
        if (gap >= 15) { el('div', 'o-row gap', list, 'LEDIGT  ' + dur(gap)); shown++; }
      }
      var cls = e.end <= t ? 'done' : e.start <= t ? 'now' : e === st.next ? 'next' : 'later';
      var row = line(list, e, cls, hm(e.start) + '–' + hm(e.end));
      shown++;
      if (cls === 'now') { nowEl = el('span', 'o-cd', row.lastChild); nowEnd = e.end; }
      if (cls === 'next') { nextEl = el('span', 'o-cd', row.lastChild); nextStart = e.start; }
    }
    if (timed.length - i > 0) el('div', 'o-more', list, '+ ' + (timed.length - i) + ' till i dag');
    if (eod) {
      var tm = day(1);
      el('div', 'o-sub', P.body, 'I MORGON');
      var l2 = el('div', 'o-line tomorrow', P.body), n = 0;
      if (!tm || !tm.length) el('div', 'o-none', l2, tm ? 'Inget i kalendern i morgon.' : 'Morgondagen saknas.');
      for (i = 0; tm && i < tm.length && n < maxTomorrow; i++, n++) line(l2, tm[i], 'later', tm[i].allDay ? 'HELDAG' : hm(tm[i].start) + '–' + hm(tm[i].end));
      if (tm && tm.length > maxTomorrow) el('div', 'o-more', l2, '+ ' + (tm.length - maxTomorrow) + ' till');
    }
  }

  /** Nedräkningarna, varje sekund medan panelen syns. */
  function tick() {
    var t = Date.now();
    if (nextEl) nextEl.textContent = 'OM ' + count(nextStart - t);
    if (nowEl) nowEl.textContent = 'PÅGÅR  ·  ' + dur(Math.max(1, Math.ceil((nowEnd - t) / 60000))) + ' KVAR';
    if ((nextEl && nextStart <= t) || (nowEl && nowEnd <= t)) lastKey = '';
  }

  function visible() { return P && P.root.className.indexOf('o-show') >= 0 && !document.hidden; }

  function init() {
    if (P || !window.OfficeView) return;
    P = OfficeView.panel('agenda', 'AGENDA  ::  IDAG');
    OfficeView.register('agenda', P.root, function () { return !!window.Kalender; });
    render();
    setInterval(function () { if (visible()) { if (lastKey) tick(); render(); } }, 1000);
    setInterval(function () { if (!visible()) render(); }, 30000);   // prioriteten också när panelen inte syns
    Office.on('mode', function () { lastKey = ''; render(); });
    Office.on('settings', function () { lastKey = ''; render(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);

  return {state: state, render: function () { lastKey = ''; render(); }};
})();
