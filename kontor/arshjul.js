/*
 * O.R.T.I. Office: HUL:s årshjul och HUL-ärendena (bara jobbets TV).
 *
 * Två paneler: ÅRSHJUL (hjulet med dagens datum och de närmaste aktiviteterna) och HUL-ÄRENDEN (ärendena efter
 * prioritet). OK på någon av dem öppnar hela årshjulet över skärmen, som Barça-rutan: ◀ ▶ byter år, ▲ ▼ bläddrar i
 * listan till höger, Tillbaka stänger.
 *
 * Originalet är filen hul-arshjul-tv.json i Yuris Google Drive (mappen Claude). TV:n läser och skriver den genom
 * årshjulsskriptet (kontor/hul-script.gs, eget skript under kontot som äger filen; länken 'hul.url' sätts från O.R.T.I.
 * Connect och sparas bara på TV:n): GET ?d=hul läser, POST {d:'hul', ops} sparar. Ändringarna kommer från O.R.T.I. Connect (koppla.js, meddelandet hul); årshjulet i Claude sparar i samma fil.
 * Inget om HUL ligger i repot (det är publikt). TV:n hämtar var 5:e minut medan Kontor syns och sparar det senaste.
 *
 * Filen (v 2): {v, rev, at, by, rings: [{id, name, c}], acts: [{id, ring, from, to, title, label, note, status}],
 *   arenden: [{id, code, title, desc, owner, status, total, done, steps: [{t, d}], reg, prio, dl}]}  (steps = delmomenten)
 * Filtret (vilka ärenden TV:n visar) sätts från mobilen och sparas bara på TV:n: {view, owner, status, prio}.
 *
 * Integritetsläget: inga rubriker eller namn ("Aktivitet 1", "Ärende 1"). Inget härifrån går till Claude. ES5.
 */
var Arshjul = (function () {
  'use strict';

  var STORE = 'fmtv.office.hul', FSTORE = 'fmtv.office.hulf', EVERY = 5 * 60000;
  var MON = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  var MONTHS = ['Januari', 'Februari', 'Mars', 'April', 'Maj', 'Juni', 'Juli', 'Augusti', 'September', 'Oktober', 'November', 'December'];
  var INIT = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  var STATUS = ['', 'Ej påbörjad', 'Pågår', 'Klar'];
  var data = null, at = 0, err = '', loading = false, timer = null, lastAsk = 0, saving = 0;
  try { var o = JSON.parse(localStorage.getItem(STORE)); if (o && o.d && o.d.v === 2) { data = o.d; at = o.at || 0; } } catch (e) {}
  var filter = {view: 'open', owner: '', status: '', prio: 0};
  try { var f0 = JSON.parse(localStorage.getItem(FSTORE)); if (f0) filter = cleanFilter(f0); } catch (e) {}
  var PW = null, PA = null, keyW = '', keyA = '', subs = [];

  // MARK: - Hjälp

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function priv() { return !!(window.Office && Office.privacy && Office.privacy()); }
  function ymdOf(d) { return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  function today() { return window.Office && Office.now ? Office.now().ymd : ymdOf(new Date()); }
  function parse(s) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String(s || ''));
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function daysIn(y) { return new Date(y, 1, 29).getMonth() === 1 ? 366 : 365; }
  function doy(d) { return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(d.getFullYear(), 0, 1)) / 86400000); }
  function isoWeek(dt) {
    var d = new Date(Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate())), n = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - n);
    return Math.ceil(((d - new Date(Date.UTC(d.getUTCFullYear(), 0, 1))) / 86400000 + 1) / 7);
  }
  function short(d) { return d.getDate() + ' ' + MON[d.getMonth()]; }
  function url() { var u = typeof Prefs !== 'undefined' && Prefs.hul ? Prefs.hul('url', '') : ''; return String(u || '').trim(); }
  function str(v, n) { return String(v === undefined || v === null ? '' : v).slice(0, n); }

  function cleanFilter(f) {
    f = f || {};
    var p = Math.floor(+f.prio || 0);
    return {view: f.view === 'klar' || f.view === 'all' ? f.view : 'open', owner: str(f.owner, 40), status: f.status === '__none' || STATUS.indexOf(f.status) > 0 ? f.status : '',
      prio: p === -1 || (p >= 1 && p <= 4) ? p : 0};
  }
  function filterOn() { return filter.view !== 'open' || !!filter.owner || !!filter.status || !!filter.prio; }
  function filterText() {
    var t = [filter.view === 'klar' ? 'Klara' : filter.view === 'all' ? 'Alla' : 'Öppna'];
    if (filter.owner) t.push(filter.owner === '__none' ? 'utan ansvarig' : priv() ? 'en ansvarig' : filter.owner);
    if (filter.status) t.push(filter.status === '__none' ? 'ingen status' : filter.status.toLowerCase());
    if (filter.prio) t.push(filter.prio === -1 ? 'ingen prioritet' : 'prio ' + filter.prio);
    return t.join(' · ');
  }

  // MARK: - Data

  function rings() {
    var r = data && data.rings || [], out = [];
    for (var i = 0; i < r.length && out.length < 8; i++) if (r[i] && r[i].id) out.push({id: str(r[i].id, 20), name: str(r[i].name, 40), c: /^#[0-9a-fA-F]{6}$/.test(r[i].c) ? r[i].c : '#ACD0E1', i: out.length});
    return out;
  }
  /** Aktiviteterna som objekt med datum; trasiga rader hoppas över. */
  function acts() {
    var out = [], l = data && data.acts || [], rs = rings(), ring = {}, i;
    for (i = 0; i < rs.length; i++) ring[rs[i].id] = rs[i];
    for (i = 0; i < l.length; i++) {
      var x = l[i] || {}, f = parse(x.from), t = parse(x.to);
      if (!f || !ring[x.ring]) continue;
      if (!t || t < f) t = f;
      out.push({id: str(x.id, 60), ring: x.ring, c: ring[x.ring].c, ri: ring[x.ring].i, f: f, t: t, title: str(x.title, 90),
        label: str(x.label || x.title, 30), fixed: x.status === 'fast'});
    }
    return out;
  }
  function arenden() {
    var out = [], l = data && data.arenden || [];
    for (var i = 0; i < l.length; i++) {
      var x = l[i] || {}, total = Math.max(0, Math.floor(+x.total || 0)), done = Math.min(total, Math.max(0, Math.floor(+x.done || 0))), p = +x.prio, steps = [];
      for (var q = 0; x.steps instanceof Array && q < x.steps.length && q < 20; q++) if (x.steps[q] && x.steps[q].t) steps.push({t: str(x.steps[q].t, 80), d: x.steps[q].d === true});
      out.push({steps: steps, id: str(x.id, 60), code: str(x.code || x.id, 20), title: str(x.title, 140), desc: str(x.desc, 2000), owner: String(x.owner || '').trim().slice(0, 40),
        status: STATUS.indexOf(x.status) >= 0 ? x.status : '', total: total, done: done, reg: /^\d{4}-\d\d-\d\d$/.test(x.reg || '') ? x.reg : '',
        prio: p >= 1 && p <= 4 ? p : 0, dl: /^\d{4}-\d\d-\d\d$/.test(x.dl || '') ? x.dl : ''});
    }
    return out;
  }
  function isDone(a) { return a.status === 'Klar'; }
  function late(a, d) { return !!a.dl && !isDone(a) && a.dl < d; }
  function byPrio(a, b) { return (a.prio || 9) - (b.prio || 9) || (a.dl || '9').localeCompare(b.dl || '9') || a.code.localeCompare(b.code); }
  /** Ärendena som filtret släpper fram, viktigast först. */
  function shown() {
    var l = arenden(), out = [];
    for (var i = 0; i < l.length; i++) {
      var a = l[i];
      if (filter.view === 'open' && isDone(a)) continue;
      if (filter.view === 'klar' && !isDone(a)) continue;
      if (filter.owner && (filter.owner === '__none' ? !!a.owner : a.owner !== filter.owner)) continue;
      if (filter.status && (filter.status === '__none' ? !!a.status : a.status !== filter.status)) continue;
      if (filter.prio && (filter.prio === -1 ? !!a.prio : a.prio !== filter.prio)) continue;
      out.push(a);
    }
    return out.sort(byPrio);
  }
  function stats() {
    var l = arenden(), d = today(), r = {total: l.length, open: 0, done: 0, p1: 0, noOwner: 0, late: 0, warn: 0};
    for (var i = 0; i < l.length; i++) {
      var a = l[i];
      if (isDone(a)) { r.done++; if (a.done < a.total) r.warn++; continue; }
      r.open++;
      if (a.prio === 1) r.p1++;
      if (!a.owner) r.noOwner++;
      if (late(a, d)) r.late++;
    }
    return r;
  }
  function years() {
    var y = {}, a = acts(), out = [], i;
    y[new Date().getFullYear()] = 1;
    for (i = 0; i < a.length; i++) y[a[i].f.getFullYear()] = 1;
    for (var k in y) if (y.hasOwnProperty(k)) out.push(+k);
    return out.sort();
  }

  // MARK: - Hämtning och sparande (årshjulsskriptet)

  function ask(method, body, done, link) {
    var u = link || url(), x = new XMLHttpRequest(), over = false;
    function end(e, j) { if (!over) { over = true; done(e, j); } }
    if (!u) { end('nolink'); return; }
    try {
      x.open(method, method === 'GET' ? u + (u.indexOf('?') < 0 ? '?' : '&') + 'd=hul&t=' + Date.now() : u, true);
      x.timeout = 30000;
      x.onload = function () {
        if (x.status !== 200) { end('HTTP ' + x.status); return; }
        var j = null;
        try { j = JSON.parse(x.responseText); } catch (e) {}
        if (!j) { end('svaret var inte från årshjulsskriptet'); return; }
        if (j.error) { end(String(j.error).slice(0, 140)); return; }
        if (!j.hul && j.calendars) { end('oldscript'); return; }
        if (!j.hul || j.hul.v !== 2) { end(j.hul && j.hul.v === 1 ? 'oldfile' : 'ingen ögonblicksbild i svaret'); return; }
        end(null, j);
      };
      x.onerror = function () { end('inget nät'); };
      x.ontimeout = function () { end('för långsamt svar'); };
      if (method === 'POST') { x.setRequestHeader('Content-Type', 'text/plain;charset=utf-8'); x.send(JSON.stringify(body)); }
      else x.send();
    } catch (e) { end(String(e && e.message || e)); }
  }

  function load(force) {
    clearTimeout(timer);
    timer = setTimeout(function () { load(); }, EVERY);
    if (!url()) { err = 'nolink'; render(); return; }
    if (loading || saving || (!force && Date.now() - lastAsk < 60000)) return;
    loading = true;
    lastAsk = Date.now();
    ask('GET', null, function (e, j) {
      loading = false;
      if (e) err = e;
      else { err = ''; receive(j.hul); }
      render();
      changed();
    });
  }

  /**
   * Sparar ändringar i filen (från mobilen): ops = [{op: 'set'|'del', kind: 'arende'|'act', item | id}].
   * done(fel, text): fel är en text för Yuri, eller null.
   */
  function write(ops, done) {
    done = done || function () {};
    if (!url()) { done(errText('nolink')); return; }
    if (!(ops instanceof Array) || !ops.length) { done('Ingen ändring.'); return; }
    saving++;
    ask('POST', {d: 'hul', ops: ops}, function (e, j) {
      saving--;
      if (e) { done(errText(e)); return; }
      err = '';
      receive(j.hul);
      render();
      changed();
      done(null);
    });
  }

  function receive(d) {
    if (!d || d.v !== 2) return false;
    data = d;
    at = Date.now();
    try { localStorage.setItem(STORE, JSON.stringify({d: data, at: at})); } catch (e) {}
    keyW = keyA = '';
    if (full) drawFull();
    if (window.Office) Office.emit('hul', stats());
    return true;
  }
  function changed() { for (var i = 0; i < subs.length; i++) { try { subs[i](); } catch (e) {} } }

  function errText(e) {
    e = e === undefined ? err : e;
    if (e === 'nolink') return 'Årshjulslänken saknas. Lägg in den i O.R.T.I. Connect → O.R.T.I. → Årshjul · HUL.';
    if (e === 'oldscript') return 'Länken går till kalenderskriptet. Årshjulet behöver sitt eget skript (kontor/hul-script.gs).';
    if (e === 'oldfile') return 'Filen i Drive har det gamla formatet. Be Claude lägga dit en ny.';
    return e ? 'Kunde inte nå årshjulet: ' + e + '.' : '';
  }
  function stampOf(word) {
    if (!data) return loading ? 'HÄMTAR' : 'VÄNTAR';
    var snap = new Date(Date.parse(data.at || '') || 0);
    if (!snap.getTime()) return word;
    return word + snap.getDate() + '/' + (snap.getMonth() + 1) + ' ' + two(snap.getHours()) + ':' + two(snap.getMinutes());
  }

  // MARK: - Hjulet (SVG; samma ritning i panelen och i helskärm)

  function P(r, a) { var t = a * Math.PI / 180; return [(r * Math.sin(t)).toFixed(2), (-r * Math.cos(t)).toFixed(2)]; }
  function sector(r0, r1, a0, a1) {
    var big = a1 - a0 > 180 ? 1 : 0, p0 = P(r1, a0), p1 = P(r1, a1), p2 = P(r0, a1), p3 = P(r0, a0);
    return 'M' + p0[0] + ' ' + p0[1] + 'A' + r1 + ' ' + r1 + ' 0 ' + big + ' 1 ' + p1[0] + ' ' + p1[1] + 'L' + p2[0] + ' ' + p2[1] +
      'A' + r0 + ' ' + r0 + ' 0 ' + big + ' 0 ' + p3[0] + ' ' + p3[1] + 'Z';
  }
  function arcPath(r, a0, a1) {
    var mid = ((a0 + a1) / 2) % 360, big = a1 - a0 > 180 ? 1 : 0, p0, p1;
    if (mid > 90 && mid < 270) { p0 = P(r, a1); p1 = P(r, a0); return 'M' + p0[0] + ' ' + p0[1] + 'A' + r + ' ' + r + ' 0 ' + big + ' 0 ' + p1[0] + ' ' + p1[1]; }
    p0 = P(r, a0); p1 = P(r, a1);
    return 'M' + p0[0] + ' ' + p0[1] + 'A' + r + ' ' + r + ' 0 ' + big + ' 1 ' + p1[0] + ' ' + p1[1];
  }

  var pid = 0;
  /** Hjulet för ett år. big: helskärm (månadsnamn, veckor, etiketter på aktiviteterna). */
  function wheel(year, now, big) {
    var n = daysIn(year), s = [], defs = [], i, rs = rings(), a = acts(), p = priv();
    var R = big ? {m0: 360, m1: 400, out: 350, inn: 130} : {m0: 84, m1: 98, out: 80, inn: 32};
    var size = big ? 860 : 196, vb = big ? 440 : 100;
    function ang(d) { return d / n * 360; }
    s.push('<svg class="hj-svg" viewBox="-' + vb + ' -' + vb + ' ' + vb * 2 + ' ' + vb * 2 + '" width="' + size + '" height="' + size + '">');
    for (i = 0; i < 12; i++) {
      var m0 = ang(doy(new Date(year, i, 1))), m1 = ang(doy(new Date(year, i + 1, 0)) + 1), mid = P((R.m0 + R.m1) / 2, (m0 + m1) / 2);
      var cur = now.getFullYear() === year && now.getMonth() === i;
      s.push('<path d="' + sector(R.m0, R.m1, m0 + 0.3, m1 - 0.3) + '" class="hj-m' + (cur ? ' now' : '') + (i % 2 ? ' alt' : '') + '"/>');
      if (big) {
        var id = 'hjm' + (pid++);
        defs.push('<path id="' + id + '" d="' + arcPath((R.m0 + R.m1) / 2, m0, m1) + '"/>');
        s.push('<text class="hj-ml' + (cur ? ' now' : '') + '" dominant-baseline="central"><textPath href="#' + id + '" xlink:href="#' + id + '" startOffset="50%" text-anchor="middle">' + MONTHS[i] + '</textPath></text>');
      } else s.push('<text x="' + mid[0] + '" y="' + mid[1] + '" class="hj-ml' + (cur ? ' now' : '') + '" text-anchor="middle" dominant-baseline="central">' + INIT[i] + '</text>');
    }
    if (big) {   // veckorna: ett streck per måndag, numret var fjärde vecka
      var d = new Date(year, 0, 1);
      while (d.getDay() !== 1) d.setDate(d.getDate() + 1);
      for (; d.getFullYear() === year; d.setDate(d.getDate() + 7)) {
        var w = isoWeek(d), aw = ang(doy(d)), q0 = P(R.m1 + 3, aw), q1 = P(R.m1 + (w % 4 === 1 ? 12 : 8), aw);
        s.push('<line x1="' + q0[0] + '" y1="' + q0[1] + '" x2="' + q1[0] + '" y2="' + q1[1] + '" class="hj-wk"/>');
        if (w % 4 === 1) { var qt = P(R.m1 + 26, aw); s.push('<text x="' + qt[0] + '" y="' + qt[1] + '" class="hj-wn" text-anchor="middle" dominant-baseline="central">' + w + '</text>'); }
      }
    }
    var wd = Math.min(big ? 40 : 8, (R.out - R.inn) / Math.max(1, rs.length)), gap = big ? 4 : 1.4;
    for (i = 0; i < rs.length; i++) {
      var ro = R.out - i * wd, ri = ro - wd + gap;
      s.push('<circle r="' + ((ro + ri) / 2).toFixed(2) + '" class="hj-track" stroke-width="' + (wd - gap).toFixed(2) + '"/>');
    }
    var lanes = {};
    for (i = 0; i < a.length; i++) {
      var x = a[i];
      if (x.f.getFullYear() !== year) continue;
      var o2 = R.out - x.ri * wd, i2 = o2 - wd + gap, a0 = ang(doy(x.f)) + 0.3, a1 = Math.max(ang(doy(x.t) + 1) - 0.3, a0 + 1.2);
      // Samtidiga i samma ring delar ringens bredd (som i årshjulet i Claude).
      var L = lanes[x.ring] = lanes[x.ring] || [], lane = 0;
      while (lane < L.length && L[lane] >= doy(x.f)) lane++;
      L[lane] = doy(x.t);
      x.lane = lane;
    }
    for (i = 0; i < a.length; i++) {
      var y = a[i];
      if (y.f.getFullYear() !== year) continue;
      var nl = Math.max(1, (lanes[y.ring] || []).length), th = (wd - gap) / nl, oo = R.out - y.ri * wd - y.lane * th, ii = oo - th;
      var b0 = ang(doy(y.f)) + 0.3, b1 = Math.max(ang(doy(y.t) + 1) - 0.3, b0 + 1.2);
      s.push('<path d="' + sector(ii + 0.3, oo - 0.3, b0, b1) + '" fill="' + y.c + '" fill-opacity="' + (y.fixed ? '1' : '0.4') + '"' +
        (y.fixed ? '' : ' stroke="' + y.c + '" stroke-width="' + (big ? 1.4 : 0.6) + '" stroke-dasharray="' + (big ? '5 4' : '2 2') + '"') + '/>');
      if (big && th >= 16 && !p) {
        var len = (b1 - b0) * Math.PI / 180 * (oo + ii) / 2, txt = y.label;
        if (txt.length * 8.4 < len * 0.9) {
          var tid = 'hja' + (pid++);
          defs.push('<path id="' + tid + '" d="' + arcPath((oo + ii) / 2, b0, b1) + '"/>');
          s.push('<text class="hj-al' + (y.fixed ? ' fixed' : '') + '" dominant-baseline="central"><textPath href="#' + tid + '" xlink:href="#' + tid + '" startOffset="50%" text-anchor="middle">' + esc(txt) + '</textPath></text>');
        }
      }
    }
    var rin = R.out - rs.length * wd;
    if (now.getFullYear() === year) {
      var at2 = ang(doy(now) + 0.5), z0 = P(rin - 2, at2), z1 = P(R.m1 + 1, at2);
      s.push('<path d="' + sector(rin - 2, R.m1 + 1, 0, at2) + '" class="hj-past"/>');
      s.push('<line x1="' + z0[0] + '" y1="' + z0[1] + '" x2="' + z1[0] + '" y2="' + z1[1] + '" class="hj-now"/>');
    }
    s.push('<circle r="' + (rin - (big ? 8 : 3)).toFixed(1) + '" class="hj-core"/>');
    s.push('<text y="' + (big ? -14 : -2) + '" class="hj-y" text-anchor="middle">' + year + '</text>');
    if (now.getFullYear() === year) s.push('<text y="' + (big ? 30 : 15) + '" class="hj-w" text-anchor="middle">V ' + isoWeek(now) + (big ? '  ·  ' + (daysIn(year) - doy(now)) + ' DAGAR KVAR' : '') + '</text>');
    s.push('</svg>');
    if (defs.length) s.splice(1, 0, '<defs>' + defs.join('') + '</defs>');
    return s.join('');
  }

  // MARK: - Panelerna

  function renderWheel() {
    if (!PW) return;
    var now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var key = JSON.stringify([at, err, loading, priv(), ymdOf(now), PW.root.style.maxHeight]);
    if (key === keyW) return;
    keyW = key;
    PW.stamp.textContent = 'V ' + isoWeek(now) + '  ·  ' + (daysIn(now.getFullYear()) - doy(now)) + ' DAGAR KVAR';
    PW.body.innerHTML = '';
    if (!data) { el('div', 'o-none', PW.body, errText() || 'Hämtar årshjulet …'); return; }
    var ys = years(), year = now.getFullYear(), a = acts(), i;
    if (ys.indexOf(year) < 0) year = ys[ys.length - 1];
    var row = el('div', 'hj-row', PW.body);
    el('div', 'hj-wheel', row).innerHTML = wheel(year, now, false);
    var side = el('div', 'hj-side', row);
    el('div', 'hj-h', side, 'NÄRMAST');
    var up = [];
    for (i = 0; i < a.length; i++) if (a[i].t >= t0) up.push(a[i]);
    up.sort(function (x, y) { return x.f - y.f || x.ri - y.ri; });
    if (!up.length) el('div', 'o-none', side, 'Inget planerat framåt.');
    for (i = 0; i < up.length && i < 5; i++) item(side, up[i], i, t0);
    el('div', 'o-sub', PW.body, 'OK ÖPPNAR HELA ÅRSHJULET' + (err && err !== 'nolink' ? '  ·  EJ UPPDATERAD' : ''));
  }

  function item(parent, x, i, t0) {
    var it = el('div', 'hj-it' + (x.fixed ? ' fixed' : ''), parent);
    var dot = el('span', 'hj-dot', it);
    dot.style.background = x.fixed ? x.c : 'transparent';
    dot.style.borderColor = x.c;
    var b = el('span', 'hj-b', it);
    el('span', 'hj-n', b, priv() ? 'Aktivitet ' + (i + 1) : x.title);
    var ongoing = x.f <= t0 && x.t >= t0;
    el('span', 'hj-d' + (ongoing ? ' now' : ''), b, ongoing ? 'PÅGÅR → ' + short(x.t).toUpperCase()
      : (x.f.getTime() === x.t.getTime() ? short(x.f) : short(x.f) + ' – ' + short(x.t)).toUpperCase());
  }

  function renderArenden() {
    if (!PA) return;
    var d = today(), key = JSON.stringify([at, err, loading, priv(), d, filter, PA.root.style.maxHeight, PA.root.offsetHeight > 0]);
    if (key === keyA) return;
    keyA = key;
    PA.body.innerHTML = '';
    if (!data) { PA.stamp.textContent = stampOf(''); el('div', 'o-none', PA.body, errText() || 'Hämtar HUL-ärendena …'); return; }
    var r = stats();
    PA.stamp.textContent = filterOn() ? 'FILTER: ' + filterText().toUpperCase() : r.done + ' KLARA';
    var counts = el('div', 'o-counts', PA.body);
    function c(n, label, cls) { var b = el('span', 'o-c ' + cls, counts); el('b', '', b, String(n)); el('i', '', b, label); }
    c(r.open, 'ÖPPNA', 'left');
    c(r.p1, 'PRIO 1', r.p1 ? 'prio' : 'zero');
    c(r.noOwner, 'UTAN ANSVARIG', r.noOwner ? 'warn' : 'zero');
    if (r.late) c(r.late, 'FÖRSENADE', 'late');
    var l = shown();
    if (!l.length) { el('div', 'o-none', PA.body, filterOn() ? 'Inga ärenden med filtret ' + filterText().toLowerCase() + '.' : 'Inga öppna ärenden.'); return; }
    var list, max = 6;
    for (; max >= 1; max--) {
      if (list) PA.body.removeChild(list);
      list = el('div', 'o-tasks', PA.body);
      rows(list, l, d, max);
      var mh = parseInt(PA.root.style.maxHeight, 10);
      if (!mh || !PA.root.offsetHeight || PA.root.scrollHeight <= mh + 1) break;
    }
  }

  function rows(list, l, d, max) {
    var shownN = 0, p = priv();
    for (var i = 0; i < l.length && shownN < max; i++) {
      var a = l[i], s = isDone(a) ? 'done' : late(a, d) ? 'late' : a.status === 'Pågår' ? 'doing' : 'plan';
      var row = el('div', 'o-task ' + s + (a.prio === 1 && !isDone(a) ? ' prio' : ''), list);
      el('span', 'o-bar', row);
      var b = el('span', 'o-b', row);
      el('span', 'o-n', b, p ? 'Ärende ' + (i + 1) : a.code + '  ' + a.title);
      var meta = [];
      if (!p) meta.push(a.owner ? a.owner.toUpperCase() : 'EJ TILLDELAD');
      meta.push((a.status || 'INGEN STATUS').toUpperCase());
      if (a.total) meta.push(a.done + '/' + a.total);
      if (a.prio) meta.push('P' + a.prio);
      if (a.dl) meta.push((s === 'late' ? 'FÖRSENAD ' : 'KLART ') + short(parse(a.dl)).toUpperCase());
      el('span', 'o-w', b, meta.join('  ·  '));
      shownN++;
    }
    var rest = l.length - shownN;
    if (rest > 0) el('div', 'o-more', list, '+ ' + rest + ' till');
  }

  function render() { renderWheel(); renderArenden(); }

  // MARK: - Hela årshjulet (helskärm, som Barça-rutan)

  var full = null, fullYear = 0, fullScroll = 0;
  function open(focus) {
    if (!full) {
      full = el('div', 'hjfull', document.body);
      full.id = 'hjfull';
    }
    var ys = years(), y = new Date().getFullYear();
    fullYear = ys.indexOf(y) >= 0 ? y : ys[ys.length - 1];
    fullScroll = 0;
    full.className = 'hjfull open';
    drawFull(focus === 'arenden');
    if (!data || Date.now() - at > 60000) load(true);
    if (window.Office) Office.emit('priority', {id: 'arshjul', until: Date.now() + 5000});
  }
  function close() { if (full) full.className = 'hjfull'; }
  function isOpen() { return !!(full && full.className === 'hjfull open'); }

  function drawFull(toArenden) {
    if (!full || !isOpen()) return;
    var now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), ys = years(), p = priv(), i;
    full.innerHTML = '';
    var head = el('div', 'hf-head', full);
    el('div', 'hf-title', head, 'HUL ÅRSHJUL');
    var yb = el('div', 'hf-years', head);
    var yi = ys.indexOf(fullYear);
    el('span', 'hf-arr' + (yi > 0 ? '' : ' off'), yb, '◀');
    el('span', 'hf-year', yb, String(fullYear));
    el('span', 'hf-arr' + (yi < ys.length - 1 ? '' : ' off'), yb, '▶');
    el('div', 'hf-stamp', head, data ? 'VERSION ' + (data.rev || 1) + '  ·  ' + stampOf('SPARAD ') + (err ? '  ·  ' + (err === 'nolink' ? 'INGEN LÄNK' : 'EJ UPPDATERAD') : '') : (loading ? 'HÄMTAR …' : ''));
    if (!data) { el('div', 'hf-none', full, errText() || 'Hämtar årshjulet …'); hint(); return; }
    el('div', 'hf-wheel', full).innerHTML = wheel(fullYear, now, true);
    var leg = el('div', 'hf-legend', full), rs = rings();
    for (i = 0; i < rs.length; i++) { var li = el('span', 'hf-lg', leg); el('i', '', li).style.background = rs[i].c; li.appendChild(document.createTextNode(rs[i].name)); }
    el('span', 'hf-lg hf-lg-f', leg, 'Streckat = förslag');

    var col = el('div', 'hf-col', full), inner = el('div', 'hf-inner', col);
    // Ärendena först (det som går att ändra från mobilen), sedan årets aktiviteter månad för månad.
    var ah = el('div', 'hf-h', inner, 'HUL-ÄRENDEN');
    el('span', 'hf-f', ah, filterText() + (filterOn() ? '' : '  ·  filtret ändras i O.R.T.I. Connect'));
    var l = shown(), d = today();
    if (!l.length) el('div', 'hf-empty', inner, 'Inga ärenden med det här filtret.');
    for (i = 0; i < l.length; i++) {
      var a = l[i], s = isDone(a) ? 'done' : late(a, d) ? 'late' : a.status === 'Pågår' ? 'doing' : 'plan';
      var r = el('div', 'hf-ar ' + s, inner);
      el('span', 'hf-code', r, p ? '' : a.code);
      var bb = el('span', 'hf-b', r);
      el('span', 'hf-t', bb, p ? 'Ärende ' + (i + 1) : a.title);
      var m = [];
      if (!p) m.push(a.owner || 'Ej tilldelad');
      m.push(a.status || 'Ingen status');
      if (a.total) m.push(a.done + '/' + a.total + ' delmoment');
      if (a.dl) m.push((s === 'late' ? 'försenad, skulle vara klar ' : 'klart ') + short(parse(a.dl)));
      el('span', 'hf-m', bb, m.join('  ·  '));
      if (a.steps.length && !p) {   // delmomenten, de som inte är klara först
        var sl = el('span', 'hf-steps', bb), ord = a.steps.slice().sort(function (u, v) { return (u.d ? 1 : 0) - (v.d ? 1 : 0); });
        for (var q = 0; q < ord.length && q < 6; q++) el('span', 'hf-st' + (ord[q].d ? ' d' : ''), sl, (ord[q].d ? '✓ ' : '○ ') + ord[q].t);
        if (ord.length > 6) el('span', 'hf-st more', sl, '+ ' + (ord.length - 6));
      }
      el('span', 'hf-p p' + a.prio, r, a.prio ? 'P' + a.prio : '–');
    }
    el('div', 'hf-h hf-h2', inner, 'AKTIVITETER ' + fullYear);
    var acts0 = acts(), byM = {};
    for (i = 0; i < acts0.length; i++) {
      var x = acts0[i];
      if (x.f.getFullYear() !== fullYear) continue;
      (byM[x.f.getMonth()] = byM[x.f.getMonth()] || []).push(x);
    }
    var firstM = fullYear === now.getFullYear() ? now.getMonth() : 0, any = false, n = 0;
    for (var mo = 0; mo < 12; mo++) {
      var lm = byM[mo] || [];
      var live = [];
      for (var k = 0; k < lm.length; k++) if (mo >= firstM || lm[k].t >= t0) live.push(lm[k]);
      if (!live.length) continue;
      any = true;
      el('div', 'hf-month' + (fullYear === now.getFullYear() && mo === now.getMonth() ? ' now' : ''), inner, MONTHS[mo]);
      live.sort(function (u, v) { return u.f - v.f || u.ri - v.ri; });
      for (k = 0; k < live.length; k++) item(inner, live[k], n++, t0);
    }
    if (!any) el('div', 'hf-empty', inner, 'Inga aktiviteter kvar ' + fullYear + '.');
    hint();
    if (toArenden) fullScroll = 0;
    scrollTo(fullScroll);
  }
  function hint() { el('div', 'hf-hint', full, '◀ ▶ byter år   ·   ▲ ▼ bläddrar   ·   Tillbaka stänger   ·   Ändra i O.R.T.I. Connect → Office → Årshjul'); }
  function scrollTo(y) {
    var col = full && full.querySelector('.hf-col'), inner = col && col.firstChild;
    if (!inner) return;
    var max = Math.max(0, inner.offsetHeight - col.offsetHeight + 20);
    fullScroll = Math.max(0, Math.min(max, y));
    inner.style.webkitTransform = inner.style.transform = 'translateY(' + (-fullScroll) + 'px)';
  }

  window.addEventListener('keydown', function (e) {
    if (!isOpen() || e.defaultPrevented) return;
    var k = e.keyCode, back = (window.TV && TV.keys && k === TV.keys.back) || k === 461 || k === 10009 || k === 27 || k === 8;
    e.preventDefault();
    e.stopPropagation();
    if (window.FreeMyTV && FreeMyTV.poke) FreeMyTV.poke();
    if (back || k === 13) { close(); return; }
    var ys = years(), yi = ys.indexOf(fullYear);
    if (k === 37 && yi > 0) { fullYear = ys[yi - 1]; fullScroll = 0; drawFull(); }
    else if (k === 39 && yi < ys.length - 1) { fullYear = ys[yi + 1]; fullScroll = 0; drawFull(); }
    else if (k === 38) scrollTo(fullScroll - 160);
    else if (k === 40) scrollTo(fullScroll + 160);
  }, true);   // före hemskärmens egna tangenter

  // MARK: - Start

  function init() {
    if (PW || !window.OfficeView) return;
    PW = OfficeView.panel('arshjul', 'ÅRSHJUL');
    PA = OfficeView.panel('arenden', 'HUL-ÄRENDEN');
    OfficeView.register('arshjul', PW.root, function () { return !!data || !!url(); });
    OfficeView.register('arenden', PA.root, function () { return !!data || !!url(); });
    render();
    setInterval(function () { render(); if (!document.hidden && Date.now() - lastAsk > EVERY) load(); }, 30000);
    Office.on('settings', function () { keyW = keyA = ''; render(); if (isOpen()) drawFull(); });
    setTimeout(function () { load(true); }, 4000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);

  return {
    stats: stats,
    shown: shown,
    acts: acts,
    open: open,
    close: close,
    isOpen: isOpen,
    reload: function () { load(true); },
    write: write,
    /** Ny länk till årshjulsskriptet (från mobilen): provas först och sparas bara om skriptet svarar med filen. */
    setLink: function (link, done) {
      link = String(link || '').replace(/\s+/g, '').replace(/\/macros\/u\/\d+\//, '/macros/');   // /u/2/ = webbläsarens kontonummer, fel för TV:n
      if (!/^https:\/\/script\.google\.com\/.+\/exec$/i.test(link)) { done('Länken ska börja med https://script.google.com/ och sluta på /exec.'); return; }
      ask('GET', null, function (e, j) {
        if (e) { done(errText(e)); return; }
        if (typeof Prefs !== 'undefined') Prefs.set('hul.url', link);
        err = '';
        lastAsk = Date.now();
        receive(j.hul);
        render();
        changed();
        done(null, (j.hul.acts || []).length + ' aktiviteter och ' + (j.hul.arenden || []).length + ' ärenden');
      }, link);
    },
    /** Hela filen och filtret, till mobilen (koppla.js delar upp den i meddelanden om 4 kB). */
    doc: function () { return data; },
    filter: function () { return {view: filter.view, owner: filter.owner, status: filter.status, prio: filter.prio}; },
    setFilter: function (f) {
      filter = cleanFilter(f);
      try { localStorage.setItem(FSTORE, JSON.stringify(filter)); } catch (e) {}
      keyA = '';
      render();
      if (isOpen()) drawFull();
      changed();
      return true;
    },
    /** koppla.js: när filen eller filtret ändras (mobilen får det nya). */
    onChange: function (fn) { subs.push(fn); },
    /** Hämtningens läge: {linked, at (ms), rev, err (text), loading}. */
    health: function () { return {linked: !!url(), at: at, rev: data ? data.rev || 0 : 0, err: err ? errText() : '', loading: loading}; },
    /** OK på årshjulet med rösten: antal öppna ärenden (integritetsläget: bara antal, som alltid). */
    summary: function () {
      if (!data) return 'Jag har inte fått årshjulet än.';
      var r = stats(), s = 'Det finns ' + r.open + ' öppna HUL-ärenden';
      if (r.noOwner) s += ', varav ' + r.noOwner + ' utan ansvarig';
      return s + '.';
    },
    /** Tester: som ett svar från skriptet. */
    _receive: function (d) { var ok = receive(d); err = ''; render(); return ok; }
  };
})();
