/*
 * O.R.T.I. Office: Mission Control – arbetsuppgifterna (bara jobbets TV). Uppgifterna skapas, ändras och bockas av i
 * mobilen (O.R.T.I. Connect → Office Control → Uppdrag, via koppla.js) och sparas på TV:n (fmtv.office.tasks).
 *
 * Status och färg: cyan planerad, blå pågående, grön klar, orange deadline inom fyra timmar, röd försenad.
 * Prioritet 1 (hög), 2 eller 3; "idag" markerar dagens prioriteringar.
 *
 * Säkerhetskopia (Yuris val 2026-11-30): en kopia i ditt Google Sheet via samma Apps Script som kalendern
 * (kontor/kalender-script.gs, action tasks). Skickas en stund efter varje ändring; är listan på TV:n tom vid start
 * (t.ex. efter en ominstallation) hämtas kopian tillbaka. Integritetsläget: bara "Uppdrag 1, 2 …" på skärmen. ES5.
 */
var Uppdrag = (function () {
  'use strict';

  var STORE = 'fmtv.office.tasks', MAX = 60, SOON = 4 * 3600000;
  var db = {v: 1, items: [], rev: 0, backupAt: 0, backupErr: ''};
  try { var o = JSON.parse(localStorage.getItem(STORE)); if (o && o.items) db = o; } catch (e) {}
  var P = null, lastKey = '', backupTimer = 0;

  function save(noBackup) {
    db.rev = (db.rev || 0) + 1;
    try { localStorage.setItem(STORE, JSON.stringify(db)); } catch (e) {}
    lastKey = '';
    render();
    Office.emit('tasks', stats());
    if (!noBackup) { clearTimeout(backupTimer); backupTimer = setTimeout(backup, 5000); }
  }

  function clip(s, n) { return String(s || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n); }
  function find(id) { for (var i = 0; i < db.items.length; i++) if (db.items[i].id === id) return db.items[i]; return null; }
  function rid() { return 't' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }

  /** Färgen just nu: done, late, soon, doing eller plan. */
  function status(x, t) {
    t = t || Date.now();
    if (x.s === 'done') return 'done';
    if (x.due && x.due < t) return 'late';
    if (x.due && x.due - t <= SOON) return 'soon';
    return x.s === 'doing' ? 'doing' : 'plan';
  }
  var ORDER = {late: 0, soon: 1, doing: 2, plan: 3, done: 4};

  function sorted() {
    var t = Date.now();
    return db.items.slice().sort(function (a, b) {
      var sa = status(a, t), sb = status(b, t);
      if (sa !== sb) return ORDER[sa] - ORDER[sb];
      if (!!a.today !== !!b.today) return a.today ? -1 : 1;
      if (a.p !== b.p) return a.p - b.p;
      if ((a.due || 9e15) !== (b.due || 9e15)) return (a.due || 9e15) - (b.due || 9e15);
      return a.at - b.at;
    });
  }

  function today() { return Office.now().ymd; }
  function stats() {
    var t = Date.now(), d = today(), r = {total: 0, done: 0, doneToday: 0, left: 0, late: 0, soon: 0, doing: 0, prio: 0};
    for (var i = 0; i < db.items.length; i++) {
      var x = db.items[i], s = status(x, t);
      r.total++;
      if (s === 'done') { r.done++; if (x.doneAt && Office.now(x.doneAt).ymd === d) r.doneToday++; continue; }
      r.left++;
      if (s === 'late') r.late++;
      if (s === 'soon') r.soon++;
      if (x.s === 'doing') r.doing++;
      if (x.today || x.p === 1) r.prio++;
    }
    return r;
  }

  // MARK: - Ändringar (från mobilen)

  function fields(x, f) {
    if (f.t !== undefined) x.t = clip(f.t, 80) || x.t || 'Uppdrag';
    if (f.p !== undefined) x.p = f.p === 1 || f.p === 3 ? f.p : 2;
    if (f.due !== undefined) x.due = typeof f.due === 'number' && f.due > 0 ? f.due : null;
    if (f.today !== undefined) x.today = !!f.today;
    if (f.s !== undefined && /^(plan|doing|done)$/.test(f.s)) {
      if (f.s === 'done' && x.s !== 'done') x.doneAt = Date.now();
      if (f.s !== 'done') x.doneAt = 0;
      x.s = f.s;
    }
    x.upd = Date.now();
    return x;
  }

  function add(f) {
    if (db.items.length >= MAX) {   // det äldsta klara får ge plats
      var old = -1;
      for (var i = 0; i < db.items.length; i++) if (db.items[i].s === 'done' && (old < 0 || db.items[i].doneAt < db.items[old].doneAt)) old = i;
      if (old < 0) return null;
      db.items.splice(old, 1);
    }
    var x = fields({id: rid(), t: 'Uppdrag', p: 2, s: 'plan', due: null, today: false, at: Date.now(), doneAt: 0}, f || {});
    db.items.push(x);
    save();
    return x.id;
  }
  function edit(id, f) { var x = find(id); if (!x) return false; fields(x, f || {}); save(); return true; }
  function del(id) {
    for (var i = 0; i < db.items.length; i++) if (db.items[i].id === id) { db.items.splice(i, 1); save(); return true; }
    return false;
  }
  /** Rensar bort klara uppgifter som bockades av före i dag. */
  function clearDone() {
    var d = today(), keep = [];
    for (var i = 0; i < db.items.length; i++) { var x = db.items[i]; if (x.s !== 'done' || (x.doneAt && Office.now(x.doneAt).ymd === d)) keep.push(x); }
    db.items = keep;
    save();
  }

  // MARK: - Säkerhetskopian i Google Sheet (kalenderskriptet)

  function scriptUrl() { return typeof Prefs !== 'undefined' && Prefs.kal ? String(Prefs.kal('url', '') || '').trim() : ''; }

  function backup() {
    var u = scriptUrl();
    if (!u) { db.backupErr = 'Ingen kalenderlänk: ingen kopia.'; return; }
    try {
      var x = new XMLHttpRequest();
      x.open('POST', u, true);
      x.setRequestHeader('Content-Type', 'text/plain;charset=utf-8');
      x.timeout = 30000;
      x.onload = function () {
        var j = null;
        try { j = JSON.parse(x.responseText); } catch (e) {}
        if (j && j.ok) { db.backupAt = Date.now(); db.backupErr = ''; }
        else db.backupErr = j && j.error ? j.error : 'Skriptet sparade inte (ny version av kalenderskriptet behövs).';
        try { localStorage.setItem(STORE, JSON.stringify(db)); } catch (e) {}
      };
      x.onerror = x.ontimeout = function () { db.backupErr = 'Nådde inte skriptet.'; };
      x.send(JSON.stringify({action: 'tasks', items: db.items, rev: db.rev, at: Date.now()}));
    } catch (e) { db.backupErr = 'Kunde inte skicka kopian.'; }
  }

  /** Hämtar kopian; done(fel, antal). Ersätter bara när replace är sant eller listan på TV:n är tom. */
  function restore(replace, done) {
    var u = scriptUrl();
    if (!u) { if (done) done('Ingen kalenderlänk.'); return; }
    var x = new XMLHttpRequest();
    try {
      x.open('GET', u + (u.indexOf('?') < 0 ? '?' : '&') + 'action=tasks&t=' + Date.now(), true);
      x.timeout = 30000;
      x.onload = function () {
        var j = null;
        try { j = JSON.parse(x.responseText); } catch (e) {}
        if (!j || !j.ok || !(j.items instanceof Array)) { if (done) done(j && j.error ? j.error : 'Ingen kopia hittades.'); return; }
        if (replace || !db.items.length) {
          var items = [];
          for (var i = 0; i < j.items.length && i < MAX; i++) {
            var it = j.items[i];
            if (it && it.id) items.push(fields({id: clip(it.id, 30), t: 'Uppdrag', p: 2, s: 'plan', due: null, today: false, at: +it.at || Date.now(), doneAt: +it.doneAt || 0}, it));
          }
          db.items = items;
          save(true);
        }
        if (done) done('', j.items.length);
      };
      x.onerror = x.ontimeout = function () { if (done) done('Nådde inte skriptet.'); };
      x.send();
    } catch (e) { if (done) done('Kunde inte fråga skriptet.'); }
  }

  // MARK: - Panelen

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  var WD = ['sön', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör'];
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function dueText(ms, t) {
    var d = new Date(ms), n = new Date(t), hm = two(d.getHours()) + ':' + two(d.getMinutes());
    var days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 86400000);
    if (days === 0) return 'idag ' + hm;
    if (days === 1) return 'i morgon ' + hm;
    if (days === -1) return 'i går ' + hm;
    return WD[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1);
  }
  var LABEL = {late: 'FÖRSENAD', soon: 'SNART', doing: 'PÅGÅR', plan: 'PLANERAD', done: 'KLAR'};

  function render() {
    if (!P) return;
    var t = Date.now(), r = stats(), key = JSON.stringify([db.rev, Office.privacy(), Math.floor(t / 60000), P.root.style.maxHeight, P.root.offsetHeight > 0]);
    if (key === lastKey) return;
    lastKey = key;
    P.stamp.textContent = r.doneToday + ' KLARA IDAG';
    P.body.innerHTML = '';
    var counts = el('div', 'o-counts', P.body);
    function c(n, label, cls) { var b = el('span', 'o-c ' + cls, counts); el('b', '', b, String(n)); el('i', '', b, label); }
    c(r.prio, 'PRIO', 'prio');
    c(r.doing, 'PÅGÅR', 'doing');
    c(r.left, 'KVAR', 'left');
    c(r.late, 'FÖRSENADE', r.late ? 'late' : 'zero');
    if (!db.items.length) { el('div', 'o-none', P.body, 'Inga uppdrag än. Lägg till dem i mobilen: O.R.T.I. Connect → Office.'); return; }
    var l = sorted(), max = 5, list;
    for (; max >= 1; max--) {   // så många som ryms på platsen
      if (list) P.body.removeChild(list);
      list = rows(l, t, r, max);
      var mh = parseInt(P.root.style.maxHeight, 10);
      if (!mh || !P.root.offsetHeight || P.root.scrollHeight <= mh + 1) break;
    }
  }

  function rows(l, t, r, max) {
    var list = el('div', 'o-tasks', P.body), shown = 0, n = 0;
    for (var i = 0; i < l.length && shown < max; i++) {
      var x = l[i], s = status(x, t);
      if (s === 'done' && !(x.doneAt && Office.now(x.doneAt).ymd === today())) continue;
      n++;
      var row = el('div', 'o-task ' + s + (x.today || x.p === 1 ? ' prio' : ''), list);
      el('span', 'o-bar', row);
      var b = el('span', 'o-b', row);
      el('span', 'o-n', b, Office.privacy() ? 'Uppdrag ' + n : x.t);
      el('span', 'o-w', b, LABEL[s] + (x.due ? '  ·  ' + dueText(x.due, t) : '') + (x.p === 1 ? '  ·  HÖG' : ''));
      shown++;
    }
    var rest = r.left - Math.min(r.left, shown);
    if (rest > 0) el('div', 'o-more', list, '+ ' + rest + ' till');
    return list;
  }

  function init() {
    if (P || !window.OfficeView) return;
    P = OfficeView.panel('mission', 'MISSION CONTROL');
    OfficeView.register('mission', P.root);
    render();
    setInterval(function () { render(); }, 30000);
    Office.on('settings', function () { lastKey = ''; render(); });
    // Ominstallerad (tom lista): kopian från Google Sheet tillbaka.
    if (!db.items.length) setTimeout(function () { restore(false); }, 15000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);

  return {
    list: function () { return db.items.slice(); },
    /** Kort form till mobilen: [id, titel, prio, status, deadline, idag, klarTid]. */
    compact: function () {
      var l = sorted(), out = [];
      for (var i = 0; i < l.length; i++) { var x = l[i]; out.push([x.id, x.t, x.p, x.s, x.due || 0, x.today ? 1 : 0, x.doneAt || 0]); }
      return out;
    },
    status: status,
    stats: stats,
    add: add,
    edit: edit,
    del: del,
    clearDone: clearDone,
    backup: backup,
    restore: restore,
    backupInfo: function () { return {at: db.backupAt || 0, err: db.backupErr || ''}; }
  };
})();
