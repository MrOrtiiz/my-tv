/*
 * Kalenderrutan, under trafikrutan: det som står i dina Google-kalendrar i dag och de närmaste dagarna.
 * Bara på jobbets TV (mappen kontor/, laddas av kontor/index.html). Kalendrarna hämtas från ditt eget Apps Script
 * (kontor/kalender-script.gs), vars länk skrivs in på TV:n (Inställningar → Hemskärm → Kalenderlänk) och stannar där.
 * Varje kalender har en egen knapp under Inställningar → Hemskärm; bara de som är påslagna syns i rutan. ES5.
 */
var Kalender = (function () {
  'use strict';
  var C = (window.CONFIG && CONFIG.calendar) || {};
  var SHOW = C.show || 8, DAYS = C.days || 7, EVERY = 5 * 60000, STORE = 'fmtv.kalender';
  var data = null, err = '', timer = 0, seq = 0, loading = false;
  var WD = ['sön', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör'];
  var MON = ['jan', 'feb', 'mars', 'apr', 'maj', 'juni', 'juli', 'aug', 'sep', 'okt', 'nov', 'dec'];

  try { data = JSON.parse(localStorage.getItem(STORE)); } catch (e) {}
  if (!data || !data.calendars) data = null;

  function pref(k, d) { return typeof Prefs !== 'undefined' && Prefs.kal ? Prefs.kal(k, d) : d; }
  function setPref(k, v) { if (typeof Prefs !== 'undefined') Prefs.set('kal.' + k, v); }
  function url() { return String(pref('url', '') || '').trim(); }
  function on() { return pref('box', true) !== false; }
  /** Knapparna som har tryckts: {id: true/false}. En kalender som ingen knapp har rört är av, utom de som skriptet
   * säger ska vara på från början (jobbets Outlook-kalender). */
  function picked() { var p = pref('on', null); return p && typeof p === 'object' ? p : {}; }
  function isOn(id) {
    var p = picked()[id];
    if (p === true || p === false) return p;
    var c = cal(id);
    return !!(c && c.on);
  }
  function anyOn() {
    for (var i = 0; data && i < data.calendars.length; i++) if (isOn(data.calendars[i].id)) return true;
    return false;
  }

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(d) { return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function midnight(ms) { var d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }
  /** "2026-12-01" som lokal midnatt (heldagar: samma dag oavsett skriptets tidszon). */
  function dayMs(s, fallback) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : fallback;
  }

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  /** Platsen kort: "Microsoft Teams-möte" blir "Teams", så att rubriken får plats. */
  function place2(w) { return String(w).replace(/Microsoft Teams-möte|Microsoft Teams Meeting/gi, 'Teams').replace(/\s*;\s*/g, ', '); }

  function cal(id) {
    for (var i = 0; data && i < data.calendars.length; i++) if (data.calendars[i].id === id) return data.calendars[i];
    return null;
  }

  /** Kalenderns namn i inställningarna, kortat så att knappen får plats på raden. */
  function calName(c) { var n = String(c.name || '').trim() || 'Namnlös'; return n.length > 26 ? n.slice(0, 25) + '…' : n; }

  /** Dagen i klartext: Idag, Imorgon, annars "tis 2 dec". */
  function dayLabel(ms) {
    var today = midnight(Date.now()), d = new Date(ms), diff = Math.round((midnight(ms) - today) / 86400000);
    if (diff <= 0) return 'Idag';
    if (diff === 1) return 'Imorgon';
    return WD[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()];
  }

  /** De kommande händelserna i de påslagna kalendrarna, de som pågår först. */
  function upcoming() {
    if (!data) return [];
    var now = Date.now(), today = midnight(now), until = today + DAYS * 86400000, out = [];
    for (var i = 0; i < data.events.length; i++) {
      var e = data.events[i];
      if (!isOn(e.cal)) continue;
      var s = e.allDay ? dayMs(e.from, e.start) : e.start, t = e.allDay ? dayMs(e.to, e.end) : e.end;
      if (t <= (e.allDay ? today : now) || s >= until) continue;
      out.push({e: e, s: e.allDay && s < today ? today : s, t: t, now: !e.allDay && s <= now});
    }
    out.sort(function (a, b) { return a.s - b.s || (b.e.allDay ? 1 : 0) - (a.e.allDay ? 1 : 0); });
    return out;
  }

  /** Allt i de påslagna kalendrarna en dag (0 = i dag, 1 = i morgon), också det som redan är över: samma kalendrar som
   * syns i rutan på startsidan. null när kalendern inte är kopplad eller rutan är avstängd, [] när dagen är tom eller
   * ingen kalender är påslagen. */
  function day(off) {
    if (!url() || !data || !on()) return null;
    var n = new Date(), d0 = new Date(n.getFullYear(), n.getMonth(), n.getDate() + (off || 0)).getTime();
    var d1 = new Date(n.getFullYear(), n.getMonth(), n.getDate() + (off || 0) + 1).getTime(), out = [];
    for (var i = 0; i < data.events.length; i++) {
      var e = data.events[i];
      if (!isOn(e.cal)) continue;
      var s = e.allDay ? dayMs(e.from, e.start) : e.start, t = e.allDay ? dayMs(e.to, e.end) : e.end, c = cal(e.cal);
      if (t <= d0 || s >= d1) continue;
      out.push({title: e.title, start: s, end: t, allDay: !!e.allDay, where: e.where ? place2(e.where) : '',
        cancelled: !!e.cancelled, calendar: c ? c.name : ''});
    }
    out.sort(function (a, b) { return a.start - b.start || (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0); });
    return out;
  }

  /** Hämtar kalendrarna från länken u; done(error, json). */
  function ask(u, done) {
    var x = new XMLHttpRequest(), over = false;
    function end(e, j) { if (!over) { over = true; done(e, j); } }
    try {
      x.open('GET', u + (u.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now(), true);
      x.timeout = 30000;
      x.onload = function () {
        if (x.status !== 200) { end(new Error('HTTP ' + x.status)); return; }
        var j = null;
        try { j = JSON.parse(x.responseText); } catch (e) {}
        if (!j) { end(new Error('svaret var inte från kalenderskriptet')); return; }
        if (j.error) { end(new Error(j.error)); return; }
        if (!j.ok || !j.calendars) { end(new Error('inga kalendrar i svaret')); return; }
        end(null, j);
      };
      x.onerror = function () { end(new Error('inget nät, eller skriptet är inte öppet för Alla')); };
      x.ontimeout = function () { end(new Error('för långsamt svar')); };
      x.send();
    } catch (e) { end(e); }
  }

  function keep(j) {
    data = {calendars: j.calendars, events: j.events || [], errors: j.errors || [], at: Date.now()};
    try { localStorage.setItem(STORE, JSON.stringify(data)); } catch (e) {}
  }

  function load() {
    clearTimeout(timer);
    timer = setTimeout(load, EVERY);
    if (!url()) { render(); return; }
    var mine = ++seq;
    loading = true;
    ask(url(), function (e, j) {
      if (mine !== seq) return;
      loading = false;
      if (e) err = 'Kunde inte hämta kalendern just nu (' + e.message + ').';
      else { err = ''; keep(j); }
      render();
    });
  }

  /** Var ett element står på startsidan (1920 × 1080), oavsett hur sidan är skalad till skärmen; null när det inte syns. */
  function rect(e, stage, k) {
    if (!e || !e.offsetHeight || e.style.display === 'none') return null;
    var r = e.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return {left: (r.left - stage.left) / k, top: (r.top - stage.top) / k, right: (r.right - stage.left) / k, bottom: (r.bottom - stage.top) / k};
  }

  /** Rutans plats: i högerspalten, under den lägsta av trafikrutan och väderrutan som står där (v2: trafikrutan, v3: vädret
   * under trafiken, v4: vädret uppe till höger), i samma bredd. Annars under knapparna till höger. */
  function place(box) {
    if (window.Rutor && Rutor.handles('kalender')) return box.offsetTop;   // flyttad under Hemskärm → Rutor
    var st = document.getElementById('stage') || document.body, s = st.getBoundingClientRect(), k = s.width / 1920 || 1;
    var anchor = null, ids = ['trafik', 'wxtop'];
    for (var i = 0; i < ids.length; i++) {
      var r = rect(document.getElementById(ids[i]), s, k);
      if (r && (r.left + r.right) / 2 > 1100 && (!anchor || r.bottom > anchor.bottom)) anchor = r;
    }
    var p = rect(box.offsetParent, s, k) || {left: 0, top: 0};
    if (anchor) {
      box.style.left = Math.round(anchor.left - p.left) + 'px';
      box.style.right = 'auto';
      box.style.width = Math.round(anchor.right - anchor.left) + 'px';
      box.style.top = Math.round(anchor.bottom + 24 - p.top) + 'px';
    } else {
      box.style.left = box.style.width = box.style.right = '';
      box.style.top = '216px';
    }
    return (anchor ? anchor.bottom + 24 : 216);
  }

  /** Får inte rutan plats ner till skärmens nederkant tas de sista händelserna bort, och "+ N till" visar hur många. */
  function fit(box, y, shown, total) {
    var evs = box.querySelectorAll('.ev');
    var bottom = (window.Rutor && Rutor.limit && Rutor.limit('kalender')) || 1040;   // flyttad: luckan i spalten
    var sp = window.Spotify && Spotify.top ? Spotify.top() : 0;   // Spotify-rutan nere till höger (spotify.js)
    if (sp > y + 60 && sp - 24 < bottom) bottom = sp - 24;
    while (evs.length > 1 && y + box.offsetHeight > bottom) {
      var last = evs[evs.length - 1], prev = last.previousSibling;
      last.parentNode.removeChild(last);
      if (prev && prev.className === 'day') prev.parentNode.removeChild(prev);
      shown--;
      evs = box.querySelectorAll('.ev');
    }
    var more = box.querySelector('.kmore');
    if (total > shown) {
      if (!more) { more = el('div', 'kmore'); var w = box.querySelector('.warn'); box.insertBefore(more, w || null); }
      more.textContent = '+ ' + (total - shown) + ' till de närmaste dagarna';
    } else if (more) more.parentNode.removeChild(more);
  }

  function render() {
    var top = document.getElementById('top'), box = document.getElementById('kalender');
    if (!top) return;
    if (!on()) { if (box) box.parentNode.removeChild(box); return; }
    if (!box) { box = el('div', 'glass', top); box.id = 'kalender'; }
    box.innerHTML = '';
    var head = el('div', 'head', box);
    el('span', 'dot', head);
    el('span', 'name', head, 'Kalendern');
    if (data && url()) el('span', 'stamp', head, 'uppdaterad ' + hm(new Date(data.at)));

    var list = [], shown = 0;
    if (!url()) {
      el('div', 'none', box, 'Lägg in kalenderlänken: Inställningar → Hemskärm → Kalenderlänk.');
    } else if (!data) {
      el('div', 'none', box, err || 'Hämtar kalendrarna…');
    } else if (!anyOn()) {
      el('div', 'none', box, 'Slå på kalendrarna du vill se under Inställningar → Hemskärm.');
    } else {
      list = upcoming();
      if (!list.length) el('div', 'none', box, 'Inget i kalendern de närmaste ' + DAYS + ' dagarna.');
      var lastDay = '';
      for (var i = 0; i < list.length && i < SHOW; i++) {
        var it = list[i], e = it.e, c = cal(e.cal), day = dayLabel(it.s);
        if (day !== lastDay) el('div', 'day', box, day);
        lastDay = day;
        var row = el('div', 'ev' + (it.now && !e.cancelled ? ' now' : '') + (e.cancelled ? ' cancelled' : ''), box);
        var dot = el('span', 'cdot', row);
        if (c && c.color) dot.style.backgroundColor = c.color;
        el('span', 'when', row, e.allDay ? 'Heldag' : it.now ? 'Nu – ' + hm(new Date(it.t)) : hm(new Date(it.s)));
        el('span', 'what', row, e.title + (e.where ? '  ::  ' + place2(e.where) : ''));
        shown++;
      }
      if (err) el('div', 'warn', box, err);
      else if (data.errors && data.errors.length) el('div', 'warn', box, 'Kunde inte läsa ' + data.errors.join('; ') + '.');
    }
    fit(box, place(box), shown, list.length);
  }

  /** Raderna under Inställningar → Hemskärm: rutan av/på, länken, och en knapp per kalender. openLink() öppnar länkfältet. */
  function settingRows(openLink) {
    var rows = [], u = url(), id = /\/s\/([^\/]+)\/exec/.exec(u);
    rows.push({label: 'Kalenderruta', toggle: on(),
      step: function () { setPref('box', !on()); render(); }});
    rows.push({label: 'Kalenderlänk', value: u ? 'Apps Script ••••' + (id ? id[1].slice(-4) : '') : 'Inte inlagd', opens: true, kalRow: true,
      step: function (d) { if (d >= 0) openLink(); }});
    if (!u) return rows;
    if (!data) {
      rows.push({label: 'Kalendrar', value: loading ? 'Hämtas…' : err ? 'Kunde inte hämtas' : 'Hämtas…', opens: true,
        step: function () { load(); }});
      return rows;
    }
    for (var i = 0; i < data.calendars.length; i++) {
      (function (c) {
        rows.push({label: 'Kalender – ' + calName(c), toggle: isOn(c.id), dim: !on(),
          step: function () {
            var p = {}, cur = picked();
            for (var k in cur) if (cur.hasOwnProperty(k)) p[k] = cur[k];
            p[c.id] = !isOn(c.id);
            setPref('on', p);
            render();
          }});
      })(data.calendars[i]);
    }
    rows.push({label: 'Hämta kalendrarna nu', value: '', opens: true, step: function (d) { if (d >= 0) load(); }});
    return rows;
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && (!data || Date.now() - data.at > 5 * 60000)) load();
  });
  setTimeout(load, 1200);
  // Trafikrutan flyttar sig när Barça-rutan växer: rutan följer efter. "Nu" och "Idag" går framåt med klockan.
  setInterval(function () { var b = document.getElementById('kalender'); if (b) place(b); }, 2000);
  setInterval(render, 60000);

  return {
    refresh: load,
    render: render,
    settingRows: settingRows,
    /** Provar en länk innan den sparas: done(error, antal kalendrar). Svaret sparas direkt så knapparna syns. */
    check: function (u, done) {
      ask(u, function (e, j) { if (!e) { keep(j); err = ''; } done(e, j ? j.calendars.length : 0); });
    },
    /** Länken tas bort: rutan visar hur den läggs in igen. */
    forget: function () { data = null; err = ''; try { localStorage.removeItem(STORE); } catch (e) {} render(); },
    /** En hel dag för O.R.T.I. (orti.js): day(0) i dag, day(1) i morgon; null när kalendern inte är kopplad. */
    day: day,
    /** Syns kalenderrutan på startsidan (kopplad och inte avstängd)? */
    shown: function () { return !!url() && on(); },
    /** Finns kalenderlänken på den här TV:n? */
    linked: function () { return !!url(); },
    /** Systemövervakningen (O.R.T.I. Office): {linked, on, at (senaste lyckade hämtning), err, loading}. */
    health: function () { return {linked: !!url(), on: on(), at: data ? data.at || 0 : 0, err: err, loading: loading}; },
    /** Är någon kalender påslagen? */
    anyOn: function () { return anyOn(); },
    /** De närmaste händelserna för andra delar (t.ex. O.R.T.I.): [{title, start, end, allDay, calendar}]. */
    next: function (n) {
      var l = upcoming(), out = [];
      for (var i = 0; i < l.length && i < (n || SHOW); i++) {
        var c = cal(l[i].e.cal);
        out.push({title: l[i].e.title, start: l[i].s, end: l[i].t, allDay: !!l[i].e.allDay, calendar: c ? c.name : ''});
      }
      return out;
    }
  };
})();
