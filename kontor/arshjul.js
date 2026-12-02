/*
 * O.R.T.I. Office: HUL:s årshjul och HUL-ärendena (bara jobbets TV). Två paneler: ÅRSHJUL (hjulet med dagens datum
 * och de närmaste aktiviteterna) och HUL-ÄRENDEN (de öppna ärendena efter prioritet). Bara läsning.
 *
 * Källan är en ögonblicksbild av Yuris redigerbara årshjul i Claude: filen hul-arshjul-tv.json i hans Google Drive
 * (mappen Claude). Den hämtas genom kalenderskriptet (kontor/kalender-script.gs, samma länk som kalenderrutan, med
 * ?d=hul), så inget om HUL ligger i repot (det är publikt). Claude lägger en ny fil i Drive när Yuri ber om det; TV:n
 * hämtar var 30:e minut och sparar det senaste på TV:n.
 *
 * Filens format (v 1):
 *   rings:   [[id, namn, färg]…]
 *   acts:    [[ring, från (ÅÅÅÅ-MM-DD), till, titel, fastställd 1/0]…]
 *   arenden: [[id, rubrik, ansvarig, status, delmoment totalt, klara, registrerat, prioritet 1–4 (0 = ingen), deadline]…]
 *
 * Integritetsläget: inga rubriker eller namn ("Aktivitet 1", "Ärende 1"). Inget härifrån går till Claude. ES5.
 */
var Arshjul = (function () {
  'use strict';

  var STORE = 'fmtv.office.hul', EVERY = 30 * 60000;
  var MON = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  var INIT = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  var data = null, at = 0, err = '', loading = false, timer = null, lastAsk = 0;
  try { var o = JSON.parse(localStorage.getItem(STORE)); if (o && o.d && o.d.v === 1) { data = o.d; at = o.at || 0; } } catch (e) {}
  var PW = null, PA = null, keyW = '', keyA = '';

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
  function url() { var u = typeof Prefs !== 'undefined' && Prefs.kal ? Prefs.kal('url', '') : ''; return String(u || '').trim(); }

  /** Aktiviteterna som objekt; trasiga rader hoppas över. */
  function acts() {
    var out = [], l = data && data.acts || [], ring = {};
    var r = data && data.rings || [];
    for (var j = 0; j < r.length; j++) ring[r[j][0]] = {name: String(r[j][1] || ''), c: /^#[0-9a-fA-F]{6}$/.test(r[j][2]) ? r[j][2] : '#ACD0E1', i: j};
    for (var i = 0; i < l.length; i++) {
      var x = l[i], f = parse(x[1]), t = parse(x[2]);
      if (!f || !ring[x[0]]) continue;
      if (!t || t < f) t = f;
      out.push({ring: x[0], c: ring[x[0]].c, ri: ring[x[0]].i, f: f, t: t, title: String(x[3] || '').slice(0, 90), fixed: x[4] === 1 || x[4] === true});
    }
    return out;
  }
  function rings() { return data && data.rings ? data.rings.slice(0, 8) : []; }

  /** Ärendena som objekt. */
  function arenden() {
    var out = [], l = data && data.arenden || [];
    for (var i = 0; i < l.length; i++) {
      var x = l[i], total = Math.max(0, Math.floor(+x[4] || 0)), done = Math.min(total, Math.max(0, Math.floor(+x[5] || 0))), p = +x[7];
      out.push({id: String(x[0] || ''), title: String(x[1] || '').slice(0, 140), owner: String(x[2] || '').trim().slice(0, 40),
        status: String(x[3] || ''), total: total, done: done, reg: String(x[6] || ''), prio: p >= 1 && p <= 4 ? p : 0, dl: /^\d{4}-\d\d-\d\d$/.test(x[8] || '') ? x[8] : ''});
    }
    return out;
  }
  function isDone(a) { return a.status === 'Klar'; }
  function late(a, d) { return !!a.dl && !isDone(a) && a.dl < d; }
  function open() {
    var l = arenden(), out = [];
    for (var i = 0; i < l.length; i++) if (!isDone(l[i])) out.push(l[i]);
    out.sort(function (a, b) { return (a.prio || 9) - (b.prio || 9) || (a.dl || '9') .localeCompare(b.dl || '9') || a.id.localeCompare(b.id); });
    return out;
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

  // MARK: - Hämtning (kalenderskriptet, ?d=hul)

  function load(force) {
    clearTimeout(timer);
    timer = setTimeout(function () { load(); }, EVERY);
    var u = url();
    if (!u) { err = 'nolink'; render(); return; }
    if (loading || (!force && Date.now() - lastAsk < 60000)) return;
    loading = true;
    lastAsk = Date.now();
    var x = new XMLHttpRequest(), over = false;
    function end(e, j) {
      if (over) return;
      over = true;
      loading = false;
      if (e) err = e;
      else { err = ''; receive(j); }
      render();
    }
    try {
      x.open('GET', u + (u.indexOf('?') < 0 ? '?' : '&') + 'd=hul&t=' + Date.now(), true);
      x.timeout = 30000;
      x.onload = function () {
        if (x.status !== 200) { end('HTTP ' + x.status); return; }
        var j = null;
        try { j = JSON.parse(x.responseText); } catch (e) {}
        if (!j) { end('svaret var inte från kalenderskriptet'); return; }
        if (j.error) { end(String(j.error).slice(0, 120)); return; }
        if (!j.hul && j.calendars) { end('oldscript'); return; }
        if (!j.hul || j.hul.v !== 1) { end('ingen ögonblicksbild i svaret'); return; }
        end(null, j.hul);
      };
      x.onerror = function () { end('inget nät'); };
      x.ontimeout = function () { end('för långsamt svar'); };
      x.send();
    } catch (e) { end(String(e && e.message || e)); }
  }

  function receive(d) {
    if (!d || d.v !== 1) return false;
    data = d;
    at = Date.now();
    try { localStorage.setItem(STORE, JSON.stringify({d: data, at: at})); } catch (e) {}
    keyW = keyA = '';
    if (window.Office) Office.emit('hul', stats());
    return true;
  }

  function errText() {
    if (err === 'nolink') return 'Kalenderlänken saknas (Inställningar → Hemskärm → Kalenderlänk).';
    if (err === 'oldscript') return 'Kalenderskriptet behöver den nya versionen med årshjulet (se docs/orti-office.md).';
    return err ? 'Kunde inte hämta årshjulet: ' + err + '.' : '';
  }
  function stampOf(word) {
    if (!data) return loading ? 'HÄMTAR' : 'VÄNTAR';
    var snap = parse(String(data.at || '').slice(0, 10));
    var stale = snap && (new Date() - snap) > 21 * 86400000;
    return (stale ? 'INAKTUELL ' : word) + (snap ? snap.getDate() + '/' + (snap.getMonth() + 1) : '');
  }

  // MARK: - Hjulet

  function P(r, a) { var t = a * Math.PI / 180; return [(r * Math.sin(t)).toFixed(2), (-r * Math.cos(t)).toFixed(2)]; }
  function sector(r0, r1, a0, a1) {
    var big = a1 - a0 > 180 ? 1 : 0, p0 = P(r1, a0), p1 = P(r1, a1), p2 = P(r0, a1), p3 = P(r0, a0);
    return 'M' + p0[0] + ' ' + p0[1] + 'A' + r1 + ' ' + r1 + ' 0 ' + big + ' 1 ' + p1[0] + ' ' + p1[1] + 'L' + p2[0] + ' ' + p2[1] +
      'A' + r0 + ' ' + r0 + ' 0 ' + big + ' 0 ' + p3[0] + ' ' + p3[1] + 'Z';
  }

  function wheel(year, now) {
    var n = daysIn(year), s = [], i, rs = rings(), a = acts(), RM0 = 84, RM1 = 98;
    function ang(d) { return d / n * 360; }
    s.push('<svg class="hj-svg" viewBox="-100 -100 200 200" width="196" height="196">');
    for (i = 0; i < 12; i++) {
      var m0 = ang(doy(new Date(year, i, 1))), m1 = ang(doy(new Date(year, i + 1, 0)) + 1), mid = P((RM0 + RM1) / 2, (m0 + m1) / 2);
      var cur = now.getFullYear() === year && now.getMonth() === i;
      s.push('<path d="' + sector(RM0, RM1, m0 + 0.3, m1 - 0.3) + '" class="hj-m' + (cur ? ' now' : '') + (i % 2 ? ' alt' : '') + '"/>');
      s.push('<text x="' + mid[0] + '" y="' + mid[1] + '" class="hj-ml' + (cur ? ' now' : '') + '" text-anchor="middle" dominant-baseline="central">' + INIT[i] + '</text>');
    }
    var w = Math.min(8, 48 / Math.max(1, rs.length));
    for (i = 0; i < rs.length; i++) {
      var ro = 80 - i * w, ri = ro - w + 1.4;
      s.push('<circle r="' + ((ro + ri) / 2).toFixed(2) + '" class="hj-track" stroke-width="' + (w - 1.4).toFixed(2) + '"/>');
    }
    for (i = 0; i < a.length; i++) {
      var x = a[i];
      if (x.f.getFullYear() !== year) continue;
      var o2 = 80 - x.ri * w, i2 = o2 - w + 1.4, a0 = ang(doy(x.f)) + 0.3, a1 = Math.max(ang(doy(x.t) + 1) - 0.3, a0 + 1.2);
      s.push('<path d="' + sector(i2, o2, a0, a1) + '" fill="' + x.c + '" fill-opacity="' + (x.fixed ? '1' : '0.42') + '"/>');
    }
    var rin = 80 - rs.length * w;
    if (now.getFullYear() === year) {
      var at2 = ang(doy(now) + 0.5), q0 = P(rin - 2, at2), q1 = P(RM1 + 1, at2);
      s.push('<path d="' + sector(rin - 2, RM1 + 1, 0, at2) + '" class="hj-past"/>');
      s.push('<line x1="' + q0[0] + '" y1="' + q0[1] + '" x2="' + q1[0] + '" y2="' + q1[1] + '" class="hj-now"/>');
    }
    s.push('<circle r="' + (rin - 3).toFixed(1) + '" class="hj-core"/>');
    s.push('<text y="-2" class="hj-y" text-anchor="middle">' + year + '</text>');
    if (now.getFullYear() === year) s.push('<text y="15" class="hj-w" text-anchor="middle">V ' + isoWeek(now) + '</text>');
    s.push('</svg>');
    return s.join('');
  }

  function renderWheel() {
    if (!PW) return;
    var now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var key = JSON.stringify([at, err, loading, priv(), ymdOf(now), PW.root.style.maxHeight]);
    if (key === keyW) return;
    keyW = key;
    var left = daysIn(now.getFullYear()) - doy(now);
    PW.stamp.textContent = 'V ' + isoWeek(now) + '  ·  ' + left + ' DAGAR KVAR';
    PW.body.innerHTML = '';
    if (!data) { el('div', 'o-none', PW.body, errText() || 'Hämtar årshjulet …'); return; }
    var years = {}, a = acts(), i;
    for (i = 0; i < a.length; i++) years[a[i].f.getFullYear()] = 1;
    var year = now.getFullYear();
    if (!years[year]) { var ys = []; for (var k in years) if (years.hasOwnProperty(k)) ys.push(+k); ys.sort(); if (ys.length) year = year < ys[0] ? ys[0] : ys[ys.length - 1]; }
    var row = el('div', 'hj-row', PW.body);
    var wh = el('div', 'hj-wheel', row);
    wh.innerHTML = wheel(year, now);
    var side = el('div', 'hj-side', row);
    el('div', 'hj-h', side, 'NÄRMAST');
    var up = [];
    for (i = 0; i < a.length; i++) if (a[i].t >= t0) up.push(a[i]);
    up.sort(function (x, y) { return x.f - y.f || x.ri - y.ri; });
    if (!up.length) el('div', 'o-none', side, 'Inget planerat framåt.');
    var max = 5;
    for (i = 0; i < up.length && i < max; i++) {
      var x = up[i], it = el('div', 'hj-it' + (x.fixed ? ' fixed' : ''), side);
      var dot = el('span', 'hj-dot', it);
      dot.style.background = x.fixed ? x.c : 'transparent';
      dot.style.borderColor = x.c;
      var b = el('span', 'hj-b', it);
      el('span', 'hj-n', b, priv() ? 'Aktivitet ' + (i + 1) : x.title);
      var ongoing = x.f <= t0;
      el('span', 'hj-d' + (ongoing ? ' now' : ''), b, ongoing ? 'PÅGÅR → ' + short(x.t).toUpperCase()
        : (x.f.getTime() === x.t.getTime() ? short(x.f) : short(x.f) + ' – ' + short(x.t)).toUpperCase());
    }
    var sub = el('div', 'o-sub', PW.body, stampOf('ÖGONBLICKSBILD ') + '  ·  STRECKAT/TONAT = FÖRSLAG');
    if (err && err !== 'nolink') sub.textContent += '  ·  EJ UPPDATERAD';
  }

  // MARK: - Ärendena

  function renderArenden() {
    if (!PA) return;
    var d = today(), key = JSON.stringify([at, err, loading, priv(), d, PA.root.style.maxHeight, PA.root.offsetHeight > 0]);
    if (key === keyA) return;
    keyA = key;
    PA.body.innerHTML = '';
    if (!data) { PA.stamp.textContent = stampOf(''); el('div', 'o-none', PA.body, errText() || 'Hämtar HUL-ärendena …'); return; }
    var r = stats();
    PA.stamp.textContent = stampOf('LISTA ') + '  ·  ' + r.done + ' KLARA';
    var counts = el('div', 'o-counts', PA.body);
    function c(n, label, cls) { var b = el('span', 'o-c ' + cls, counts); el('b', '', b, String(n)); el('i', '', b, label); }
    c(r.open, 'ÖPPNA', 'left');
    c(r.p1, 'PRIO 1', r.p1 ? 'prio' : 'zero');
    c(r.noOwner, 'UTAN ANSVARIG', r.noOwner ? 'warn' : 'zero');
    if (r.late) c(r.late, 'FÖRSENADE', 'late');
    var l = open();
    if (!l.length) { el('div', 'o-none', PA.body, 'Inga öppna ärenden.'); return; }
    var list, max = 6;
    for (; max >= 1; max--) {
      if (list) PA.body.removeChild(list);
      list = rows(l, d, max);
      var mh = parseInt(PA.root.style.maxHeight, 10);
      if (!mh || !PA.root.offsetHeight || PA.root.scrollHeight <= mh + 1) break;
    }
  }

  function rows(l, d, max) {
    var list = el('div', 'o-tasks', PA.body), shown = 0, p = priv();
    for (var i = 0; i < l.length && shown < max; i++) {
      var a = l[i], s = late(a, d) ? 'late' : a.status === 'Pågår' ? 'doing' : 'plan';
      var row = el('div', 'o-task ' + s + (a.prio === 1 ? ' prio' : ''), list);
      el('span', 'o-bar', row);
      var b = el('span', 'o-b', row);
      el('span', 'o-n', b, p ? 'Ärende ' + (i + 1) : a.id + '  ' + a.title);
      var meta = [];
      if (!p) meta.push(a.owner ? a.owner.toUpperCase() : 'EJ TILLDELAD');
      meta.push((a.status || 'INGEN STATUS').toUpperCase());
      if (a.total) meta.push(a.done + '/' + a.total);
      if (a.prio) meta.push('P' + a.prio);
      if (a.dl) { var dd = parse(a.dl); meta.push((s === 'late' ? 'FÖRSENAD ' : 'KLART ') + short(dd).toUpperCase()); }
      el('span', 'o-w', b, meta.join('  ·  '));
      shown++;
    }
    var rest = l.length - shown;
    if (rest > 0) el('div', 'o-more', list, '+ ' + rest + ' till');
    return list;
  }

  function render() { renderWheel(); renderArenden(); }

  function init() {
    if (PW || !window.OfficeView) return;
    PW = OfficeView.panel('arshjul', 'ÅRSHJUL');
    PA = OfficeView.panel('arenden', 'HUL-ÄRENDEN');
    OfficeView.register('arshjul', PW.root, function () { return !!data || !!url(); });
    OfficeView.register('arenden', PA.root, function () { return !!data || !!url(); });
    render();
    setInterval(render, 30000);
    Office.on('settings', function () { keyW = keyA = ''; render(); });
    setTimeout(function () { load(true); }, 4000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);

  return {
    stats: stats,
    open: open,
    acts: acts,
    reload: function () { load(true); },
    /** Hämtningens läge: {linked, at (ms), snap (filens datum), err, loading}. */
    health: function () { return {linked: !!url(), at: at, snap: data ? String(data.at || '') : '', err: err, loading: loading}; },
    /** OK på årshjulet: antal öppna ärenden och den närmaste aktiviteten, i ord (integritetsläget: bara antal). */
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
