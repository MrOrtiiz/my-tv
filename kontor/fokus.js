/*
 * O.R.T.I. Office: Deep Focus (bara jobbets TV). En fokusperiod på 15, 25, 30, 45, 60 eller 90 minuter (eller egen
 * längd), som kan pausas, återupptas och avslutas från mobilen eller TV:n. Medan den pågår är läget Deep Focus
 * (lagen.js): panelerna tonas ned, icke-kritiska röstmeddelanden tystas och återstående tid står i kärnan runt klockan.
 * När den är klar säger O.R.T.I. det (typen 'focus') och läget går tillbaka till schemat.
 *
 * Den genomförda fokustiden (utan pauser) sparas per dag och visas i produktivitetsmodulen. Perioden sparas med sin
 * sluttid, så att en omstart fortsätter där den var. ES5.
 */
var Fokus = (function () {
  'use strict';

  var STORE = 'fmtv.office.focus', LOG = 'fmtv.office.focuslog', CHOICES = [15, 25, 30, 45, 60, 90];
  var cur = null;   // {start, len (ms), paused (ms då pausen började, 0), pausedMs, id}
  var log = {};     // {'2026-11-30': ms}
  try { cur = JSON.parse(localStorage.getItem(STORE)); } catch (e) { cur = null; }
  try { log = JSON.parse(localStorage.getItem(LOG)) || {}; } catch (e) { log = {}; }
  if (!cur || !cur.start) cur = null;

  function saveCur() { try { if (cur) localStorage.setItem(STORE, JSON.stringify(cur)); else localStorage.removeItem(STORE); } catch (e) {} }
  function saveLog() {
    // Bara de senaste 60 dagarna.
    var keys = [], k;
    for (k in log) if (log.hasOwnProperty(k)) keys.push(k);
    keys.sort();
    while (keys.length > 60) delete log[keys.shift()];
    try { localStorage.setItem(LOG, JSON.stringify(log)); } catch (e) {}
  }

  function elapsed(at) {
    if (!cur) return 0;
    var t = at || Date.now(), p = cur.pausedMs + (cur.paused ? t - cur.paused : 0);
    return Math.max(0, Math.min(cur.len, t - cur.start - p));
  }
  function left() { return cur ? Math.max(0, cur.len - elapsed()) : 0; }

  /** Lägger den fokuserade tiden på dagen den började (Stockholmstid). */
  function book(ms) {
    if (ms < 30000) return;
    var day = Office.now(cur ? cur.start : Date.now()).ymd;
    log[day] = (log[day] || 0) + ms;
    saveLog();
  }

  function finish(done) {
    if (!cur) return;
    var ms = elapsed();
    book(ms);
    cur = null;
    saveCur();
    Office.emit('focus', {state: done ? 'done' : 'stopped', ms: ms});
    if (done && window.Orti && Orti.notify) {
      Orti.notify('Fokusperioden är klar. ' + minutes(Math.round(ms / 60000)) + ' fokuserad tid.', {kind: 'focus', key: 'focus-done-' + Date.now(), prio: 6});
    }
    draw();
  }

  function minutes(n) { return n === 1 ? 'En minut' : n + ' minuter'; }

  function start(min) {
    min = +min;
    if (!(min >= 5 && min <= 240)) min = Office.get('focus.def') || 25;
    if (cur) finish(false);
    cur = {start: Date.now(), len: Math.round(min * 60000), paused: 0, pausedMs: 0, id: 'f' + Date.now()};
    saveCur();
    Office.emit('focus', {state: 'start', min: min});
    draw();
    return true;
  }
  function pause() {
    if (!cur || cur.paused) return false;
    cur.paused = Date.now();
    saveCur();
    Office.emit('focus', {state: 'pause'});
    draw();
    return true;
  }
  function resume() {
    if (!cur || !cur.paused) return false;
    cur.pausedMs += Date.now() - cur.paused;
    cur.paused = 0;
    saveCur();
    Office.emit('focus', {state: 'resume'});
    draw();
    return true;
  }

  // MARK: - I kärnan: en ring runt klockan och tiden kvar

  var root = null, arc = null, txt = null, sub = null, R = 300, C = 2 * Math.PI * R;

  function build() {
    if (root) return;
    var stage = document.getElementById('stage');
    if (!stage) return;
    root = document.createElement('div');
    root.id = 'o-focus';
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 640 640');
    svg.setAttribute('width', '640');
    svg.setAttribute('height', '640');
    var bg = document.createElementNS(ns, 'circle');
    bg.setAttribute('cx', '320'); bg.setAttribute('cy', '320'); bg.setAttribute('r', String(R)); bg.setAttribute('class', 'bg');
    arc = document.createElementNS(ns, 'circle');
    arc.setAttribute('cx', '320'); arc.setAttribute('cy', '320'); arc.setAttribute('r', String(R)); arc.setAttribute('class', 'arc');
    arc.setAttribute('stroke-dasharray', C.toFixed(1));
    arc.setAttribute('transform', 'rotate(-90 320 320)');
    svg.appendChild(bg);
    svg.appendChild(arc);
    root.appendChild(svg);
    txt = document.createElement('div');
    txt.className = 'o-ftime';
    root.appendChild(txt);
    sub = document.createElement('div');
    sub.className = 'o-fsub';
    root.appendChild(sub);
    stage.appendChild(root);
  }

  function two(n) { return (n < 10 ? '0' : '') + n; }

  function draw() {
    build();
    if (!root) return;
    var show = !!cur && Office.enabled();
    root.className = show ? 'on' + (cur.paused ? ' paused' : '') : '';
    if (!show) return;
    var l = left(), m = Math.floor(l / 60000), s = Math.floor(l / 1000) % 60;
    txt.textContent = (m >= 60 ? Math.floor(m / 60) + ':' + two(m % 60) : two(m)) + ':' + two(s);
    sub.textContent = cur.paused ? 'DEEP FOCUS  ::  PAUSAD' : 'DEEP FOCUS  ::  ' + Math.round(cur.len / 60000) + ' MIN';
    arc.setAttribute('stroke-dashoffset', (C * (1 - l / cur.len)).toFixed(1));
  }

  // En gång i sekunden medan en period pågår och sidan syns.
  setInterval(function () {
    if (!cur) return;
    if (!cur.paused && left() <= 0) { finish(true); return; }
    if (!document.hidden) draw();
  }, 1000);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw); else setTimeout(draw, 0);

  return {
    CHOICES: CHOICES,
    start: start,
    pause: pause,
    resume: resume,
    stop: function () { if (!cur) return false; finish(false); return true; },
    active: function () { return !!cur; },
    /** {left (ms), len (ms), paused} eller null. */
    state: function () { return cur ? {left: left(), len: cur.len, paused: !!cur.paused, end: cur.paused ? 0 : Date.now() + left()} : null; },
    /** Fokuserad tid (ms) en dag ('2026-11-30'), den pågående perioden medräknad. */
    today: function (ymd) {
      ymd = ymd || Office.now().ymd;
      var ms = log[ymd] || 0;
      if (cur && Office.now(cur.start).ymd === ymd) ms += elapsed();
      return ms;
    }
  };
})();
