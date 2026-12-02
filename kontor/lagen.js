/*
 * O.R.T.I. Office: motorn för arbetslägen (bara jobbets TV). Väljer läge i den här ordningen:
 *
 *   1. manuellt valt läge (mobilen eller Hemskärm → Arbetsläge): tillfälligt till nästa schemabyte, eller permanent
 *   2. en pågående fokusperiod (fokus.js) → Deep Focus
 *   3. schemat (Office-inställningarna: tider per veckodag, arbetsdagar), i Stockholmstid
 *   4. Off Duty utanför arbetstiden (före och efter arbetsdagen, lediga dagar), om det är på (Office 'offDuty'):
 *      startsidan som i standardläget, Command Center som skärmsläckare, möten och uppgifter anonyma
 *   5. standardläget (startsidan som förut)
 *
 * Läget sätts som klasser på body (office-on, om-morning|command|lunch|focus|eod), så att office.css kan visa, tona
 * ned och färga utan att sidan laddas om. Byten tonas mjukt (office-shift). Det manuella valet sparas, så att en
 * omstart kommer tillbaka i samma läge. Office.emit('mode', läget) när läget byts. ES5.
 */
var Lagen = (function () {
  'use strict';

  var STORE = 'fmtv.office.mode';
  var st = {manual: null, until: 0, perm: false};
  try { var o = JSON.parse(localStorage.getItem(STORE)); if (o && typeof o === 'object') st = o; } catch (e) {}
  function save() { try { localStorage.setItem(STORE, JSON.stringify(st)); } catch (e) {} }

  var last = null, shiftTimer = 0;

  function blocks(t) {
    var s = Office.get('sched') || {}, by = s.byDay || {};
    var l = by[String(t.wd)];
    return l && l.length ? l : (s.def || []);
  }

  /** Läget enligt schemat vid tiden t (Office.now()). */
  function offDuty(t) {
    if (!Office.enabled() || Office.get('offDuty') === false) return false;
    if (!Office.workday(t)) return true;
    var a = Office.hhmm(Office.get('day.start')), b = Office.hhmm(Office.get('day.end'));
    return !isNaN(a) && !isNaN(b) && b > a && (t.min < a || t.min >= b);
  }

  function scheduled(t) {
    if (offDuty(t)) return 'off';
    if (!Office.enabled() || !Office.mod('modes') || !Office.workday(t)) return 'std';
    var l = blocks(t), lastEnd = -1;
    for (var i = 0; i < l.length; i++) {
      var a = Office.hhmm(l[i][1]), b = Office.hhmm(l[i][2]);
      if (t.min >= a && t.min < b) return l[i][0];
      if (b > lastEnd) lastEnd = b;
    }
    if (lastEnd >= 0 && t.min >= lastEnd && Office.get('afterEnd') === 'eod') return 'eod';
    return 'std';
  }

  /** Nästa schemabyte i dag efter tiden t: {mode, at (ms)}, eller null. */
  function nextChange(t) {
    var l = blocks(t), mins = [];
    if (!Office.workday(t)) return null;
    for (var i = 0; i < l.length; i++) { mins.push(Office.hhmm(l[i][1]), Office.hhmm(l[i][2])); }
    mins.push(Office.hhmm(Office.get('day.start')), Office.hhmm(Office.get('day.end')));   // in i och ut ur Off Duty
    mins = mins.filter(function (x) { return !isNaN(x); });
    mins.sort(function (a, b) { return a - b; });
    var cur = scheduled(t);
    for (var j = 0; j < mins.length; j++) {
      if (mins[j] <= t.min) continue;
      var at = t.ms + ((mins[j] - t.min) * 60 - t.s) * 1000;
      var m = scheduled(Office.now(at + 1000));
      if (m !== cur) return {mode: m, at: at};
    }
    return null;
  }

  function current() {
    var t = Office.now();
    if (st.manual && st.until && Date.now() >= st.until) { st = {manual: null, until: 0, perm: false}; save(); }
    var nx = nextChange(t);
    if (st.manual && Office.enabled()) return {mode: st.manual, source: 'manual', manual: st.manual, permanent: !!st.perm, until: st.until || 0, next: st.perm ? null : nx};
    if (window.Fokus && Fokus.active()) return {mode: 'focus', source: 'focus', next: null};
    var m = scheduled(t);
    return {mode: m, source: m === 'std' ? 'std' : m === 'off' ? 'off' : 'schedule', next: nx};
  }

  function hasClass(e, c) { return (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0; }
  function setClass(e, c, on) {
    if (on && !hasClass(e, c)) e.className = (e.className + ' ' + c).replace(/^\s+/, '');
    else if (!on && hasClass(e, c)) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }

  var tint = null, tag = null;
  /** Lägets färgton (bakom startsidan) och lägestaggen under O.R.T.I.:s statusrad. */
  function build() {
    if (tag) return;
    var sky = document.getElementById('sky'), home = document.getElementById('home');
    if (!sky || !home) return;
    tint = document.createElement('div');
    tint.id = 'o-tint';
    sky.appendChild(tint);
    tag = document.createElement('div');
    tag.id = 'o-mode';
    home.appendChild(tag);
  }

  function drawTag(cur) {
    build();
    if (!tag) return;
    tag.innerHTML = '';
    if (cur.mode !== 'std') {
      var m = document.createElement('span');
      m.className = 'm';
      m.textContent = Office.MODE_NAME[cur.mode].toUpperCase() + (cur.source === 'manual' ? (cur.permanent ? '  ·  LÅST' : '  ·  MANUELLT') : '');
      tag.appendChild(m);
    }
    if (Office.privacy()) {
      var p = document.createElement('span');
      p.className = 'priv';
      p.textContent = 'INTEGRITETSLÄGE';
      tag.appendChild(p);
    }
  }

  /** Sätter klasserna för läget; tonar mjukt vid byte. */
  function apply() {
    var cur = current(), b = document.body;
    if (!b) return cur;
    drawTag(cur);
    var key = cur.mode + '|' + cur.source + '|' + (cur.manual || '') + '|' + (cur.permanent ? 1 : 0);
    var v4 = typeof Prefs !== 'undefined' && Prefs.look && /^v[45]$/.test(Prefs.look());   // v5 är v4 med atomen
    var on = Office.enabled() && cur.mode !== 'std' && cur.mode !== 'off';   // Off Duty: startsidan som i standardläget
    setClass(b, 'office-v4', v4);
    if (last !== key) {
      var was = last;
      last = key;
      if (was !== null) {
        setClass(b, 'office-shift', true);
        clearTimeout(shiftTimer);
        shiftTimer = setTimeout(function () { setClass(document.body, 'office-shift', false); }, 1400);
      }
      for (var i = 0; i < Office.MODES.length; i++) setClass(b, 'om-' + Office.MODES[i], Office.MODES[i] === cur.mode);
      setClass(b, 'office-on', on);
      Office.emit('mode', cur);
      if (window.Holo4 && Holo4.relayout) setTimeout(function () { Holo4.relayout(); }, 50);
    }
    setClass(b, 'office-privacy', Office.privacy());
    return cur;
  }

  /**
   * Väljer läge för hand: 'auto' tar bort valet. permanent: tills det ändras; annars till nästa schemabyte (finns
   * inget i dag: till midnatt). 'focus' startar en fokusperiod (standardlängden) i stället.
   */
  function choose(mode, permanent) {
    if (mode === 'auto') st = {manual: null, until: 0, perm: false};
    else if (mode === 'focus') { if (window.Fokus) Fokus.start(Office.get('focus.def')); st = {manual: null, until: 0, perm: false}; }
    else if (Office.MODES.indexOf(mode) >= 0) {
      var t = Office.now(), nx = nextChange(t), midnight = t.ms + ((24 * 60 - t.min) * 60 - t.s) * 1000;
      st = {manual: mode, perm: !!permanent, until: permanent ? 0 : (nx ? nx.at : midnight)};
    } else return false;
    save();
    apply();
    return true;
  }

  function tick() { if (window.Office) apply(); }
  setInterval(tick, 10000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); });
  Office.on('settings', function () { last = null; tick(); });
  Office.on('focus', function () { tick(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tick); else setTimeout(tick, 0);

  return {
    current: current,
    apply: apply,
    choose: choose,
    scheduled: function (at) { return scheduled(Office.now(at)); },
    nextChange: function (at) { return nextChange(Office.now(at)); }
  };
})();
