/*
 * O.R.T.I. – Command Center: skärmsläckaren för arbetsdagen på jobbets TV (kontor/). En mörk glaspanel med tunna
 * hörnvinklar, ett rutnät av mätare och diagram i is-blått, och O.R.T.I.:s emblem (atomen) i en ring uppe till vänster – inspirerat
 * av en bild Yuri valde (2026-12-01). Allt som visas är riktiga värden:
 * Nio platser i tre rader och tre spalter; vad som står var väljs i O.R.T.I. Connect (Office → Skärmsläckaren
 * Command Center, inställningen cmd.slots). Samma tema som startsidan (2026-12-02): O.R.T.I.-raden överst, tunn ram med
 * skalstreck, svaga ringar i mitten, diskreta rubriker och bärnsten för "nu". Standard:
 *   rad 1: chippet med läget, sex mätare (arbetsdagen, möten, uppdrag, fokus, wifi, svarstid), klockan
 *   rad 2: Agenda :: Idag (mötena på dagens tidsaxel och mötesbelastningen i tiominutersstaplar under), temperaturen
 *          12 timmar framåt, wifi-signalen senaste minuterna
 *   rad 3: Agenda :: Veckan (de fem närmaste arbetsdagarna, en rad per dag, och veckans snitt per tio minuter under),
 *          restiden hem i dag och prognosen framåt, uppdragen per status (cirkel) och de viktigaste
 * Rutor som också går att välja: Årshjul och HUL-ärenden (arshjul.js), Spotify (spotify.js) och Barça (barca.js).
 * Integritetsläget: inga titlar ("Möte", "Uppdrag n"). Under arbetstid visas den i stället för den valda skärmsläckaren
 * (Hemskärm → Command Center under arbetstid); den kan också väljas som skärmsläckare.
 *
 * Diagrammen ritas på en canvas var 20:e sekund, klockan varje sekund i en egen ruta, och bara ringarna kring chippet
 * roterar (CSS). Allt glider några pixlar på tio minuter mot inbränning. ES5.
 */
var CommandSaver = (function () {
  'use strict';

  var W = 1920, H = 1080, ICE = '170, 206, 224', DIM = '92, 141, 170', AMBER = '218, 167, 70', RED = '255, 122, 112';
  var FONT = "Inter, 'SamsungOne', 'Helvetica Neue', Arial, sans-serif";
  var DAYS = ['SÖNDAG', 'MÅNDAG', 'TISDAG', 'ONSDAG', 'TORSDAG', 'FREDAG', 'LÖRDAG'];
  var MONTHS = ['JANUARI', 'FEBRUARI', 'MARS', 'APRIL', 'MAJ', 'JUNI', 'JULI', 'AUGUSTI', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DECEMBER'];
  var root = null, shift = null, g = null, els = {}, on = false, timer = 0, clockTimer = 0, netTimer = 0;
  var net = null, rssi = [];

  // Nio platser i ett jämnt rutnät (tre rader, tre spalter), p1 uppe till vänster … p9 nere till höger: [x, y, w, h].
  // Vad som står var väljer Yuri i O.R.T.I. Connect (Office-inställningen cmd.slots); varje ruta ritas efter sin plats.
  var POS = [], COLX = [80, 680, 1280], ROWY = [84, 403, 722], CW = 560, RH = 283;
  for (var pr = 0; pr < 3; pr++) for (var pc = 0; pc < 3; pc++) POS.push([COLX[pc], ROWY[pr], CW, RH]);
  var MODS = ['chip', 'gauges', 'clock', 'agenda', 'temp', 'wifi', 'week', 'traffic', 'tasks', 'arshjul', 'arenden', 'spotify', 'barca'];
  var DEF_SLOTS = {p1: 'chip', p2: 'gauges', p3: 'clock', p4: 'agenda', p5: 'temp', p6: 'wifi', p7: 'week', p8: 'traffic', p9: 'tasks'};
  var BOX = {};   // ruta → [x, y, w, h] för det som syns just nu (layout())
  function layout() {
    var s = (window.Office && Office.get ? Office.get('cmd.slots') : null) || DEF_SLOTS, out = {}, key = [];
    for (var i = 0; i < 9; i++) {
      var m = s['p' + (i + 1)];
      if (m === 'load') m = 'week';   // Mötesbelastningen finns nu i Agenda :: Idag
      if (m && MODS.indexOf(m) >= 0 && !out[m]) out[m] = POS[i];
      key.push(m || '');
    }
    BOX = out;
    return key.join();
  }

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function rgba(c, a) { return 'rgba(' + c + ', ' + a + ')'; }
  function clamp(v) { return Math.max(0, Math.min(1, v)); }
  function cut(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
  function priv() { return !!(window.Office && Office.privacy && Office.privacy()); }

  // MARK: - Data

  /** Arbetsläget nu ('' utanför arbetsdagen eller utan Office). */
  function mode() {
    if (!window.Office || !window.Lagen || !Office.enabled()) return '';
    var m = Lagen.current().mode;
    return m && m !== 'std' ? m : '';
  }

  function readNet() {
    var b = window.FMTVAndroid, j = null;
    try { if (b && typeof b.network === 'function') j = JSON.parse(b.network()); } catch (e) { j = null; }
    net = j;
    if (j && j.type === 'wifi' && typeof j.rssi === 'number' && j.rssi > -127 && j.rssi < 0) {
      rssi.push(j.rssi);
      if (rssi.length > 120) rssi.shift();
    }
  }

  function ping() {
    if (!window.OfficeSystem || !OfficeSystem.services) return null;
    var l = OfficeSystem.services();
    for (var i = 0; i < l.length; i++) if (l[i].id === 'ping') return l[i];
    return null;
  }

  function dayBounds() {
    var p = function (x) { var m = /^(\d{1,2}):(\d\d)$/.exec(String(x || '')); return m ? +m[1] * 60 + +m[2] : NaN; };
    var a = window.Office ? p(Office.get('day.start')) : NaN, b = window.Office ? p(Office.get('day.end')) : NaN;
    if (isNaN(a) || isNaN(b) || b <= a) { a = 7 * 60; b = 16 * 60; }
    var d = new Date(); d.setHours(0, 0, 0, 0);
    return {a: a, b: b, t0: d.getTime() + a * 60000, t1: d.getTime() + b * 60000};
  }

  function meetings() {
    var st = window.Agenda ? Agenda.state() : null, l = st && st.list ? st.list : [], out = [];
    for (var i = 0; i < l.length; i++) if (!l[i].allDay && l[i].start && l[i].end) out.push(l[i]);
    return {list: out, linked: !!(st && st.list)};
  }

  // MARK: - Ritverktyg

  function font(size, weight) { g.font = (weight || 400) + ' ' + size + 'px ' + FONT; }
  function txt(s, x, y, size, color, align, weight, spacing) {
    if (window.SelmaNamn) s = SelmaNamn.byt(s);   // jobbets TV heter SELMA (selma-namn.js); spärrad text ritas tecken för tecken
    font(size, weight);
    g.fillStyle = color; g.textBaseline = 'alphabetic';
    if (!spacing) { g.textAlign = align || 'left'; g.fillText(s, x, y); return; }
    var w = 0, i;
    for (i = 0; i < s.length; i++) w += g.measureText(s.charAt(i)).width + spacing;
    var cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    g.textAlign = 'left';
    for (i = 0; i < s.length; i++) { g.fillText(s.charAt(i), cx, y); cx += g.measureText(s.charAt(i)).width + spacing; }
  }
  function line(x1, y1, x2, y2, color, w) { g.strokeStyle = color; g.lineWidth = w || 1; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }

  /**
   * En ruta i startsidans stil: ingen ram, en diskret rubrik (kort list och text), en mycket svag linje fram till stämpeln
   * till höger och en liten punkt i slutet, och en tunn lodrät linje längs rutans vänsterkant. Utan rubrik: ingenting.
   */
  function frame(b, title, tag) {
    var x = b[0], y = b[1], w = b[2], h = b[3];
    if (!title) return;
    font(13, 600);
    var tw = 30, i;
    for (i = 0; i < title.length; i++) tw += g.measureText(title.charAt(i)).width + 2.5;
    g.fillStyle = rgba(ICE, 0.85); g.fillRect(x + 18, y + 20, 3, 14);
    txt(title, x + 30, y + 33, 13, rgba(ICE, 0.92), 'left', 600, 2.5);
    var gw = 0, k;
    if (tag) { font(12, 600); gw = 18; for (k = 0; k < tag.length; k++) gw += g.measureText(tag.charAt(k)).width + 1.5; }
    line(x + tw + 14, y + 27.5, x + w - gw - 16, y + 27.5, 'rgba(172, 208, 225, 0.12)', 1);
    if (tag) {
      txt(tag, x + w - 18, y + 33, 12, rgba(DIM, 1), 'right', 600, 1.5);
    }
    g.fillStyle = 'rgba(172, 208, 225, 0.5)'; g.fillRect(x + w - 2, y + 26, 4, 4);
    line(x + 0.5, y + 44, x + 0.5, y + h - 4, 'rgba(172, 208, 225, 0.22)', 1);
  }

  function grid(x, y, w, h, cols, rows) {
    var i;
    for (i = 0; i <= cols; i++) line(x + w * i / cols + 0.5, y, x + w * i / cols + 0.5, y + h, rgba(ICE, 0.06));
    for (i = 0; i <= rows; i++) line(x, y + h * i / rows + 0.5, x + w, y + h * i / rows + 0.5, rgba(ICE, i === rows ? 0.22 : 0.06));
  }

  /** Ytdiagram: värden 0–1 över bredden, fylld med en toning ner mot botten. */
  function area(x, y, w, h, vals, color) {
    if (vals.length < 2) return;
    var i, gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, rgba(color, 0.42)); gr.addColorStop(1, rgba(color, 0.02));
    g.beginPath(); g.moveTo(x, y + h);
    for (i = 0; i < vals.length; i++) g.lineTo(x + w * i / (vals.length - 1), y + h - clamp(vals[i]) * h);
    g.lineTo(x + w, y + h); g.closePath(); g.fillStyle = gr; g.fill();
    g.beginPath();
    for (i = 0; i < vals.length; i++) { var px = x + w * i / (vals.length - 1), py = y + h - clamp(vals[i]) * h; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
    g.strokeStyle = rgba(color, 0.95); g.lineWidth = 1.6; g.stroke();
  }

  /** En rund mätare: ring, fylld båge, skala, värde och etikett. */
  function gauge(cx, cy, r, frac, value, unit, label, color) {
    g.strokeStyle = rgba(ICE, 0.12); g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    if (frac !== null) {
      g.strokeStyle = rgba(color || ICE, 0.95); g.lineWidth = 6; g.beginPath();
      g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + clamp(frac) * Math.PI * 2); g.stroke();
    }
    for (var i = 0; i < 40; i++) {
      var a = i / 40 * Math.PI * 2, big = i % 5 === 0, r1 = r + 9, r2 = r + (big ? 15 : 12);
      line(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a) * r2, cy + Math.sin(a) * r2, rgba(ICE, big ? 0.35 : 0.13));
    }
    font(26, 300);
    var vw = g.measureText(value).width;
    font(12, 500);
    var uw = unit ? g.measureText(unit).width + 2 : 0;
    txt(value, cx - (vw + uw) / 2, cy + 9, 26, '#EBF5FA', 'left', 300);
    if (unit) txt(unit, cx - (vw + uw) / 2 + vw + 2, cy + 9, 12, rgba(DIM, 1), 'left', 500);
    txt(label, cx, cy + r + 36, 11, rgba(ICE, 0.75), 'center', 600, 2);
  }

  // MARK: - Rutorna

  function drawGauges() {
    var b = BOX.gauges, v = window.Prestanda ? Prestanda.values() : {day: null, meet: null, tasks: null, focus: null};
    frame(b, 'SYSTEM :: NU', '');
    var step = b[2] / 6, cy = b[1] + 140, r = Math.min(44, Math.floor(step / 2) - 9), x0 = b[0] + step / 2, p = ping(), tt = v.tasks ? v.tasks.done + v.tasks.left : 0;
    gauge(x0, cy, r, v.day ? v.day.frac : null, v.day ? String(Math.round(v.day.frac * 100)) : '–', v.day ? '%' : '', 'ARBETSDAG');
    gauge(x0 + step, cy, r, v.meet && v.meet.planned ? v.meet.done / v.meet.planned : v.meet ? 0 : null, v.meet ? String(v.meet.done) : '–', v.meet ? '/' + v.meet.planned : '', 'MÖTEN');
    gauge(x0 + step * 2, cy, r, tt ? v.tasks.done / tt : v.tasks ? 0 : null, v.tasks ? String(v.tasks.done) : '–', v.tasks ? '/' + tt : '', 'UPPDRAG');
    var fm = v.focus ? Math.round(v.focus / 60000) : 0;
    gauge(x0 + step * 3, cy, r, v.focus === null ? null : fm / 120, v.focus === null ? '–' : String(fm), v.focus === null ? '' : 'min', 'FOKUS');
    var lv = net && net.type === 'wifi' && typeof net.level === 'number' ? net.level : -1;
    gauge(x0 + step * 4, cy, r, lv < 0 ? null : (lv + 1) / 5, lv < 0 ? (net && net.type === 'ethernet' ? 'KABEL' : '–') : String(net.rssi), lv < 0 ? '' : 'dBm', 'WIFI', lv >= 0 && lv <= 1 ? AMBER : ICE);
    var pm = p && /^(\d+) MS$/.exec(p.txt), pv = pm ? +pm[1] : null;
    gauge(x0 + step * 5, cy, r, pv === null ? null : 1 - clamp(pv / 600), pv === null ? (p && p.lvl === 'bad' ? 'NEJ' : '–') : String(pv), pv === null ? '' : 'ms', 'SVARSTID',
      p && p.lvl === 'bad' ? RED : p && p.lvl === 'warn' ? AMBER : ICE);
  }

  /** Mötestiden i tiominutersfack mellan t0 och t1: [andel 0–1 per fack], och minuterna sammanlagt. */
  function occupancy(list, t0, t1) {
    var n = Math.round((t1 - t0) / 600000), occs = [], busy = 0, i, j;
    for (i = 0; i < n; i++) {
      var s0 = t0 + i * 600000, s1 = s0 + 600000, occ = 0;
      for (j = 0; j < list.length; j++) { var o = Math.min(s1, list[j].end) - Math.max(s0, list[j].start); if (o > 0) occ += o / 600000; }
      occs.push(clamp(occ)); busy += clamp(occ) * 10;
    }
    return {occs: occs, busy: busy};
  }
  function hmin(min) { return Math.floor(min / 60) + ' H ' + two(Math.round(min % 60)) + ' MIN'; }

  /** Agenda :: Idag – dagens möten på dagens tidsaxel och, under dem, mötesbelastningen i tiominutersstaplar. */
  function drawAgenda() {
    var b = BOX.agenda, d = dayBounds(), m = meetings(), now = Date.now(), i;
    var oc = occupancy(m.list, d.t0, d.t1);
    frame(b, 'AGENDA :: IDAG', m.list.length ? hmin(oc.busy) + ' I MÖTEN' : d.a / 60 + '–' + d.b / 60);
    var x = b[0] + 232, y = b[1] + 54, w = b[2] - 254, rowH = 27, rows = Math.min(5, m.list.length), gh = 5 * rowH;
    var hours = Math.round((d.b - d.a) / 60);
    grid(x, y, w, gh, hours, 5);
    if (!rows) txt(m.linked ? 'INGA MÖTEN IDAG' : 'KALENDERN ÄR INTE KOPPLAD', x + w / 2, y + 22, 13, rgba(DIM, 1), 'center', 600, 1.5);
    for (i = 0; i < rows; i++) {
      var e = m.list[i], ry = y + i * rowH, done = e.end <= now, cur = e.start <= now && !done;
      var a = clamp((e.start - d.t0) / (d.t1 - d.t0)), z = clamp((e.end - d.t0) / (d.t1 - d.t0));
      txt(hm(e.start), b[0] + 20, ry + 19, 13, rgba(cur ? '235, 245, 250' : ICE, done ? 0.4 : 0.85), 'left', 600, 1);
      txt(priv() ? 'Möte' : cut(e.title || 'Namnlöst', 17), b[0] + 72, ry + 19, 13, cur ? '#FFFFFF' : rgba('235, 245, 250', done ? 0.4 : 0.8), 'left', 400);
      var bx = x + a * w, bw = Math.max(4, (z - a) * w), gr = g.createLinearGradient(bx, 0, bx + bw, 0);
      gr.addColorStop(0, rgba(cur ? '235, 245, 250' : ICE, done ? 0.25 : 0.9)); gr.addColorStop(1, rgba(ICE, done ? 0.1 : 0.35));
      g.fillStyle = gr; g.fillRect(bx, ry + 8, bw, 12);
    }
    if (m.list.length > rows) txt('+ ' + (m.list.length - rows) + ' TILL', b[0] + 20, y + gh + 4, 10, rgba(DIM, 1), 'left', 600, 1.5);
    // Belastningen: samma tidsaxel, en stapel per tio minuter
    var ly = y + gh + 14, lh = 40, n = oc.occs.length, sw = w / n;
    txt('BELASTNING', b[0] + 20, ly + 18, 10, rgba(DIM, 1), 'left', 600, 1.5);
    txt(m.list.length ? Math.round(oc.busy / (d.b - d.a) * 100) + ' %' : '–', b[0] + 20, ly + 38, 16, '#EBF5FA', 'left', 300, 1);
    line(x, ly + lh + 0.5, x + w, ly + lh + 0.5, rgba(ICE, 0.22));
    for (i = 0; i < n; i++) {
      var t0 = d.t0 + i * 600000, past = t0 + 600000 <= now, curr = t0 <= now && now < t0 + 600000, hgt = (0.08 + 0.92 * oc.occs[i]) * lh;
      g.fillStyle = curr ? rgba(AMBER, 1) : rgba(ICE, past ? 0.7 : 0.3);
      g.fillRect(x + i * sw + 0.5, ly + lh - hgt, Math.max(1.5, sw - 2), hgt);
    }
    for (i = 0; i <= hours; i++) txt(two(d.a / 60 + i), x + w * i / hours, ly + lh + 16, 10, rgba(DIM, 1), 'center', 600);
    var nx = x + clamp((now - d.t0) / (d.t1 - d.t0)) * w;
    if (now > d.t0 && now < d.t1) { line(nx + 0.5, y - 6, nx + 0.5, ly + lh + 2, rgba(AMBER, 1), 1.5); txt('NU', nx, y - 10, 10, rgba(AMBER, 1), 'center', 700, 1.5); }
  }

  /** Agenda :: Veckan – de fem närmaste arbetsdagarna (i dag först) som spalter på arbetsdagens tidsaxel. */
  var WD = ['SÖN', 'MÅN', 'TIS', 'ONS', 'TOR', 'FRE', 'LÖR'];
  function drawWeek() {
    var b = BOX.week, d = dayBounds(), now = Date.now(), days = [], off, i, j;
    for (off = 0; days.length < 5 && off < 14; off++) {
      var dt = new Date(); dt.setHours(0, 0, 0, 0); dt.setDate(dt.getDate() + off);
      if (dt.getDay() === 0 || dt.getDay() === 6) continue;
      var l = window.Kalender && Kalender.day ? Kalender.day(off) : null, tm = [], all = 0;
      if (l) for (j = 0; j < l.length; j++) { if (l[j].cancelled) continue; if (l[j].allDay) all++; else tm.push(l[j]); }
      var t0 = dt.getTime() + d.a * 60000, t1 = dt.getTime() + d.b * 60000;
      days.push({dt: dt, off: off, list: tm, all: all, t0: t0, t1: t1, busy: occupancy(tm, t0, t1).busy, ok: !!l});
    }
    var tot = 0, cnt = 0;
    for (i = 0; i < days.length; i++) { tot += days[i].busy; cnt += days[i].list.length; }
    frame(b, 'AGENDA :: VECKAN', cnt ? hmin(tot) + ' I MÖTEN' : d.a / 60 + '–' + d.b / 60);
    if (!days.length || !days[0].ok) { none(b, 'KALENDERN ÄR INTE KOPPLAD'); return; }
    // Samma upplägg som Agenda :: Idag: en rad per dag med mötena på arbetsdagens tidsaxel, belastningen under
    var x = b[0] + 232, y = b[1] + 54, w = b[2] - 254, rowH = 27, gh = 5 * rowH, hours = Math.round((d.b - d.a) / 60);
    grid(x, y, w, gh, hours, 5);
    var sum = null;
    for (i = 0; i < days.length; i++) {
      var D = days[i], ry = y + i * rowH, today = D.off === 0, past = false;
      txt(WD[D.dt.getDay()] + ' ' + D.dt.getDate(), b[0] + 20, ry + 19, 13, today ? rgba(AMBER, 1) : rgba(ICE, 0.85), 'left', 600, 1);
      txt(D.list.length ? D.list.length + (D.list.length === 1 ? ' möte' : ' möten') + '  ·  ' + Math.floor(D.busy / 60) + ':' + two(Math.round(D.busy % 60)) : 'Inga möten',
        b[0] + 84, ry + 19, 13, rgba('235, 245, 250', D.list.length ? 0.8 : 0.4), 'left', 400);
      if (D.all) { g.fillStyle = rgba(AMBER, 0.9); g.fillRect(x - 12, ry + 11, 5, 5); }   // heldag
      for (j = 0; j < D.list.length; j++) {
        var e = D.list[j], a = clamp((e.start - D.t0) / (D.t1 - D.t0)), z = clamp((e.end - D.t0) / (D.t1 - D.t0));
        if (z <= a) continue;
        var done = e.end <= now, cur = e.start <= now && !done, bx = x + a * w, bw = Math.max(4, (z - a) * w), gr = g.createLinearGradient(bx, 0, bx + bw, 0);
        gr.addColorStop(0, rgba(cur ? '235, 245, 250' : ICE, done ? 0.25 : 0.9)); gr.addColorStop(1, rgba(ICE, done ? 0.1 : 0.35));
        g.fillStyle = gr; g.fillRect(bx, ry + 8, bw, 12);
      }
      var oc = occupancy(D.list, D.t0, D.t1).occs;
      if (!sum) { sum = []; for (j = 0; j < oc.length; j++) sum.push(0); }
      for (j = 0; j < oc.length && j < sum.length; j++) sum[j] += oc[j] / days.length;
    }
    // Belastningen: veckans snitt per tio minuter (när på dagen mötena brukar ligga)
    var ly = y + gh + 14, lh = 40, n = sum ? sum.length : 0, sw = n ? w / n : 0;
    txt('BELASTNING', b[0] + 20, ly + 18, 10, rgba(DIM, 1), 'left', 600, 1.5);
    txt(cnt ? Math.round(tot / (days.length * (d.b - d.a)) * 100) + ' %' : '–', b[0] + 20, ly + 38, 16, '#EBF5FA', 'left', 300, 1);
    line(x, ly + lh + 0.5, x + w, ly + lh + 0.5, rgba(ICE, 0.22));
    for (i = 0; i < n; i++) {
      var hgt = (0.08 + 0.92 * sum[i]) * lh;
      g.fillStyle = rgba(ICE, 0.3 + 0.45 * sum[i]);
      g.fillRect(x + i * sw + 0.5, ly + lh - hgt, Math.max(1.5, sw - 2), hgt);
    }
    for (i = 0; i <= hours; i++) txt(two(d.a / 60 + i), x + w * i / hours, ly + lh + 16, 10, rgba(DIM, 1), 'center', 600);
    var D0 = days[0];
    if (D0.off === 0 && now > D0.t0 && now < D0.t1) {
      var nx = x + (now - D0.t0) / (D0.t1 - D0.t0) * w;
      line(nx + 0.5, y - 2, nx + 0.5, y + rowH, rgba(AMBER, 1), 1.5);
    }
  }

  function drawTemp() {
    var b = BOX.temp, w = window.Prefs && Prefs.weather() && window.Data ? Data.weather : null, hs = w ? (w.hours12 || w.hours || []).slice(0, 12) : [], i;
    frame(b, 'ATMOSFÄR :: 12 H', '');
    var x = b[0] + 24, y = b[1] + 80, cw = b[2] - 48, ch = b[3] - 130;
    grid(x, y, cw, ch, 6, 4);
    if (hs.length < 2) { txt('INGET VÄDER ÄN', x + cw / 2, y + ch / 2, 13, rgba(DIM, 1), 'center', 600, 1.5); return; }
    var lo = 99, hi = -99, vals = [];
    for (i = 0; i < hs.length; i++) { lo = Math.min(lo, hs[i].temp); hi = Math.max(hi, hs[i].temp); }
    var span = Math.max(4, hi - lo), base = lo - span * 0.25;
    for (i = 0; i < hs.length; i++) vals.push((hs[i].temp - base) / (span * 1.5));
    area(x, y, cw, ch, vals, ICE);
    for (i = 0; i < hs.length; i += 3) txt(two(new Date(hs[i].at).getHours()), x + cw * i / (hs.length - 1), y + ch + 18, 10, rgba(DIM, 1), 'center', 600);
    var deg = function (v) { return window.Data && Data.degrees ? Data.degrees(v) : Math.round(v) + '°'; };
    txt(deg(w.temp), b[0] + b[2] - 24, b[1] + 70, 30, '#EBF5FA', 'right', 200);
    txt('LÄGST ' + deg(lo) + '  ·  HÖGST ' + deg(hi), x, b[1] + 66, 11, rgba(DIM, 1), 'left', 600, 1.5);
  }

  function drawWifi() {
    var b = BOX.wifi, x = b[0] + 24, y = b[1] + 96, cw = b[2] - 48, ch = b[3] - 140, i, st = 'ANSLUTEN', col = ICE, p = ping();
    var name = !net ? 'NÄTET' : net.type === 'ethernet' ? 'ETHERNET' : net.type === 'wifi' ? (net.ssid || 'WIFI') : net.type === 'none' ? 'INGET NÄT' : 'ANNAT NÄT';
    if (navigator.onLine === false || (net && net.type === 'none')) { st = 'FRÅNKOPPLAD'; col = RED; }
    else if (p && p.lvl === 'bad') { st = 'INGET INTERNET'; col = RED; }
    else if (net && net.type === 'wifi' && net.level <= 1) { st = 'SVAG SIGNAL'; col = AMBER; }
    frame(b, 'NÄTVERK', st);
    txt(cut(name, 24), b[0] + 24, b[1] + 72, 22, '#EBF5FA', 'left', 300);
    var parts = [];
    if (net && net.mhz) parts.push(net.mhz >= 5925 ? '6 GHZ' : net.mhz >= 4900 ? '5 GHZ' : '2,4 GHZ');
    if (net && net.mbps > 0) parts.push(net.mbps + ' MBIT/S');
    if (!net) parts.push('APPEN 1.10 BEHÖVS');
    txt(parts.join('  ·  '), b[0] + b[2] - 24, b[1] + 72, 11, rgba(DIM, 1), 'right', 600, 1.5);
    grid(x, y, cw, ch, 12, 4);
    if (rssi.length < 2) { txt('SIGNALEN SAMLAS IN', x + cw / 2, y + ch / 2, 13, rgba(DIM, 1), 'center', 600, 1.5); return; }
    var vals = [];
    for (i = 0; i < rssi.length; i++) vals.push((rssi[i] + 95) / 65);
    area(x + cw * (1 - (rssi.length - 1) / 119), y, cw * (rssi.length - 1) / 119, ch, vals, col);
    txt('−30', x - 4, y + 4, 9, rgba(DIM, 1), 'right', 600); txt('−95', x - 4, y + ch, 9, rgba(DIM, 1), 'right', 600);
    txt('SIGNAL  ·  SENASTE 10 MIN', x, y + ch + 18, 10, rgba(DIM, 1), 'left', 600, 1.5);
  }

  /**
   * Restiden hem: dagens svar från TomTom som en yta (trafik.js sparar dem) och prognosen framåt som en streckad linje,
   * med en NU-linje emellan. Tidsaxeln går från arbetsdagens början (eller första punkten) till sista prognosen.
   */
  function drawTraffic() {
    var b = BOX.traffic, st = window.Trafik && Trafik.state ? Trafik.state() : null, hi = window.Trafik && Trafik.history ? Trafik.history() : {past: [], ahead: []};
    var past = hi.past, ahead = hi.ahead, now = Date.now(), i;
    var col = st && st.level === 'red' ? RED : st && st.level === 'yellow' ? AMBER : ICE;
    frame(b, 'TRAFIKEN HEM', st ? (st.via ? 'VIA ' + cut(st.via, 14).toUpperCase() : 'IDAG') : '');
    var x = b[0] + 24, y = b[1] + 96, cw = b[2] - 48, ch = b[3] - 136;
    if (st) {
      txt(st.min + '', b[0] + 24, b[1] + 74, 30, st.level === 'red' ? 'rgb(' + RED + ')' : st.level === 'yellow' ? 'rgb(' + AMBER + ')' : '#EBF5FA', 'left', 200);
      font(30, 200);
      var mw = g.measureText(st.min + '').width;
      txt('MIN  ·  FRAMME ' + st.arrive + (st.delay >= 1 ? '  ·  +' + st.delay + ' KÖ' : ''), b[0] + 30 + mw, b[1] + 72, 11, rgba(DIM, 1), 'left', 600, 1.5);
    }
    grid(x, y, cw, ch, 6, 3);
    if (past.length + ahead.length < 2) { txt(st ? 'PROGNOSEN HÄMTAS' : 'INGEN TRAFIK ÄN', x + cw / 2, y + ch / 2 + 4, 12, rgba(DIM, 1), 'center', 600, 1.5); return; }
    var d = dayBounds(), t0 = Math.min(d.t0, past.length ? past[0][0] : now), t1 = Math.max(now + 3600000, ahead.length ? ahead[ahead.length - 1][0] : 0);
    var lo = 999, top = 0, all = past.concat(ahead);
    for (i = 0; i < all.length; i++) { lo = Math.min(lo, all[i][1]); top = Math.max(top, all[i][1]); }
    var span = Math.max(4, top - lo), base = Math.max(0, lo - span * 0.4), rng = top + span * 0.25 - base;
    function px(t) { return x + (t - t0) / (t1 - t0) * cw; }
    function py(v) { return y + ch - (v - base) / rng * ch; }
    // Hittills i dag: yta
    if (past.length >= 2) {
      var gr = g.createLinearGradient(0, y, 0, y + ch);
      gr.addColorStop(0, rgba(col, 0.42)); gr.addColorStop(1, rgba(col, 0.02));
      g.beginPath(); g.moveTo(px(past[0][0]), y + ch);
      for (i = 0; i < past.length; i++) g.lineTo(px(past[i][0]), py(past[i][1]));
      g.lineTo(px(past[past.length - 1][0]), y + ch); g.closePath(); g.fillStyle = gr; g.fill();
      g.beginPath();
      for (i = 0; i < past.length; i++) { if (i) g.lineTo(px(past[i][0]), py(past[i][1])); else g.moveTo(px(past[i][0]), py(past[i][1])); }
      g.strokeStyle = rgba(col, 0.95); g.lineWidth = 1.6; g.stroke();
    }
    // Prognosen: streckad, från senaste svaret
    if (ahead.length) {
      g.beginPath();
      var p0 = past.length ? past[past.length - 1] : (st ? [now, st.min] : ahead[0]);
      g.moveTo(px(p0[0]), py(p0[1]));
      for (i = 0; i < ahead.length; i++) g.lineTo(px(ahead[i][0]), py(ahead[i][1]));
      if (g.setLineDash) g.setLineDash([5, 5]);
      g.strokeStyle = rgba(ICE, 0.75); g.lineWidth = 1.4; g.stroke();
      if (g.setLineDash) g.setLineDash([]);
      for (i = 0; i < ahead.length; i++) { g.fillStyle = rgba(ICE, 0.9); g.beginPath(); g.arc(px(ahead[i][0]), py(ahead[i][1]), 2.5, 0, Math.PI * 2); g.fill(); }
      var best = ahead[0];
      for (i = 1; i < ahead.length; i++) if (ahead[i][1] < best[1]) best = ahead[i];
      txt('BÄST ' + hm(best[0]) + ' · ' + best[1] + ' MIN', x + cw, y - 8, 10, rgba(ICE, 0.8), 'right', 600, 1);
    }
    // NU
    var nx = px(now);
    line(nx + 0.5, y - 2, nx + 0.5, y + ch, rgba('235, 245, 250', 0.85), 1.2);
    if (st) { g.fillStyle = '#EBF5FA'; g.beginPath(); g.arc(nx, py(st.min), 3.5, 0, Math.PI * 2); g.fill(); }
    // Tidsaxeln: varannan eller var tredje timme
    var h0 = new Date(t0); h0.setMinutes(0, 0, 0);
    var stepH = (t1 - t0) / 3600000 > 8 ? 3 : 2;
    for (var t = h0.getTime() + 3600000; t < t1; t += 3600000) {
      if (new Date(t).getHours() % stepH) continue;
      txt(two(new Date(t).getHours()), px(t), y + ch + 16, 10, rgba(DIM, 1), 'center', 600);
    }
    txt(lo + '–' + top + ' MIN', x, y - 8, 10, rgba(DIM, 1), 'left', 600, 1);
  }

  /** Uppdragen: cirkel per status och de tre viktigaste. */
  function drawTasks() {
    var b = BOX.tasks, i;
    if (!window.Uppdrag) { frame(b, 'MISSION CONTROL', ''); return; }
    var r = Uppdrag.stats(), tl = Uppdrag.compact(), now = Date.now(), c = {late: 0, soon: 0, doing: 0, plan: 0}, top = [];
    for (i = 0; i < tl.length; i++) {
      var s = Uppdrag.status({s: tl[i][3], due: tl[i][4]}, now);
      if (s === 'done') continue;
      c[s]++;
      if (top.length < 4) top.push([s, tl[i][1]]);
    }
    frame(b, 'MISSION CONTROL', r.left + ' KVAR');
    var cx = b[0] + 110, cy = b[1] + 150, R = 70, parts = [['late', RED, 'FÖRSENADE'], ['soon', AMBER, 'SNART'], ['doing', '235, 245, 250', 'PÅGÅR'], ['plan', ICE, 'PLANERADE']];
    var total = c.late + c.soon + c.doing + c.plan + r.doneToday, a = -Math.PI / 2;
    g.fillStyle = rgba(ICE, 0.08); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    if (total) {
      var segs = parts.concat([['done', DIM, 'KLARA']]);
      for (i = 0; i < segs.length; i++) {
        var n = segs[i][0] === 'done' ? r.doneToday : c[segs[i][0]];
        if (!n) continue;
        var e = a + n / total * Math.PI * 2;
        g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a, e); g.closePath();
        g.fillStyle = rgba(segs[i][1], segs[i][0] === 'plan' ? 0.55 : 0.8); g.fill();
        g.strokeStyle = 'rgba(6, 16, 28, 1)'; g.lineWidth = 2; g.stroke();
        a = e;
      }
    }
    g.fillStyle = 'rgba(6, 17, 30, 1)'; g.beginPath(); g.arc(cx, cy, R * 0.55, 0, Math.PI * 2); g.fill();
    txt(String(r.left), cx, cy + 10, 28, '#EBF5FA', 'center', 300);
    // Förklaringen och de viktigaste
    var lx = b[0] + 214, ly = b[1] + 74;
    var px = lx;
    for (i = 0; i < parts.length; i++) {
      var lab = parts[i][2] + ' ' + c[parts[i][0]];
      g.fillStyle = rgba(parts[i][1], 0.9); g.fillRect(px, ly - 9, 8, 8);
      txt(lab, px + 13, ly, 10, rgba(DIM, 1), 'left', 600, 0.5);
      font(10, 600);
      px += 13 + g.measureText(lab).width + lab.length * 0.5 + 16;
    }
    if (!top.length) txt(window.Uppdrag.source && !Uppdrag.source().at ? 'VÄNTAR PÅ PÅMINNELSER' : 'INGA ÖPPNA UPPDRAG', lx, ly + 50, 14, rgba(DIM, 1), 'left', 600, 1.5);
    for (i = 0; i < top.length; i++) {
      var ty = ly + 38 + i * 34, col = top[i][0] === 'late' ? RED : top[i][0] === 'soon' ? AMBER : top[i][0] === 'doing' ? '235, 245, 250' : ICE;
      g.fillStyle = rgba(col, 0.9); g.fillRect(lx, ty - 14, 3, 18);
      txt(priv() ? 'Uppdrag ' + (i + 1) : cut(top[i][1], 30), lx + 14, ty, 16, '#EBF5FA', 'left', 300);
    }
    txt('KLARA IDAG ' + r.doneToday + (r.late ? '  ·  FÖRSENADE ' + r.late : ''), b[0] + b[2] - 24, b[1] + b[3] - 18, 10, rgba(DIM, 1), 'right', 600, 1.5);
  }

  function drawChipFrame() {
    var b = BOX.chip;
    frame(b, '', '');
    var m = mode();
    txt('O.R.T.I.', b[0] + b[2] / 2, b[1] + b[3] - 46, 16, '#EBF5FA', 'center', 300, 6);
    font(11, 600); var mw = g.measureText((m ? Office.MODE_NAME[m] : 'STANDARDLÄGE').toUpperCase()).width + 11 * 3 + 26;
    g.fillStyle = 'rgba(172, 208, 225, 0.92)'; g.fillRect(b[0] + b[2] / 2 - mw / 2, b[1] + b[3] - 38, mw, 22);
    txt(m ? Office.MODE_NAME[m].toUpperCase() : 'STANDARDLÄGE', b[0] + b[2] / 2, b[1] + b[3] - 22, 11, '#07121E', 'center', 600, 3);
  }

  function drawClockFrame() { frame(BOX.clock, '', ''); }

  /** Allt utom klockans siffror och de roterande ringarna. */
  function draw() {
    if (!g) return;
    g.clearRect(0, 0, W, H);
    // Panelens yttre ram och en svag skanning i bakgrunden
    // Svaga ringar i mitten, som hjulet på startsidan
    var cx0 = 960, cy0 = 548, rr = [250, 330, 420, 520], j;
    for (j = 0; j < rr.length; j++) {
      g.strokeStyle = rgba(ICE, j % 2 ? 0.035 : 0.055); g.lineWidth = j === 1 ? 2 : 1;
      if (g.setLineDash) g.setLineDash(j === 2 ? [3, 9] : []);
      g.beginPath(); g.arc(cx0, cy0, rr[j], 0, Math.PI * 2); g.stroke();
    }
    if (g.setLineDash) g.setLineDash([]);
    // Överraden: O.R.T.I.-märket och namnet
    g.fillStyle = 'rgba(172, 208, 225, 0.92)'; g.fillRect(38, 16, 98, 28);
    txt('O.R.T.I.', 87, 36, 14, '#07121E', 'center', 600, 3);
    txt("ORTIZ'S RESPONSIVE TACTICAL INTELLIGENCE", 154, 36, 15, 'rgba(172, 208, 225, 0.85)', 'left', 500, 3.5);
    txt('COMMAND CENTER', W - 40, 36, 15, 'rgba(172, 208, 225, 0.85)', 'right', 500, 3.5);
    // Tunn ram med hörn och skalstreck längs kanterna
    g.strokeStyle = 'rgba(172, 208, 225, 0.32)'; g.lineWidth = 1; g.beginPath();
    g.moveTo(38.5, 100); g.lineTo(38.5, 62.5); g.lineTo(W - 38, 62.5); g.lineTo(W - 38, 100);
    g.moveTo(38.5, H - 58); g.lineTo(38.5, H - 18.5); g.lineTo(78, H - 18.5);
    g.moveTo(W - 78, H - 18.5); g.lineTo(W - 38.5, H - 18.5); g.lineTo(W - 38.5, H - 58);
    g.stroke();
    for (var i = 0; i < 40; i++) {
      var ty = 140 + i * 21, long = i % 5 === 0;
      g.fillStyle = rgba(ICE, long ? 0.35 : 0.16);
      g.fillRect(38, ty, long ? 10 : 6, 1); g.fillRect(W - 38 - (long ? 10 : 6), ty, long ? 10 : 6, 1);
    }
    for (i = 0; i < 48; i++) { g.fillStyle = rgba(ICE, 0.08 + (i % 4) * 0.05); g.fillRect(760 + i * 8, H - 22, 5, 2); }
    var D = {chip: drawChipFrame, gauges: drawGauges, clock: drawClockFrame, agenda: drawAgenda, temp: drawTemp, wifi: drawWifi,
      week: drawWeek, traffic: drawTraffic, tasks: drawTasks, arshjul: drawArshjul, arenden: drawArenden, spotify: drawSpotify, barca: drawBarca};
    for (var k in BOX) if (BOX.hasOwnProperty(k) && D[k]) { try { D[k](); } catch (e) { if (window.console) console.error('Command Center ' + k, e); } }
  }

  // MARK: - Rutorna som går att lägga till (Årshjul, HUL-ärenden, Spotify, Barça)

  function none(b, s) { txt(s, b[0] + b[2] / 2, b[1] + b[3] / 2 + 10, 13, rgba(DIM, 1), 'center', 600, 1.5); }
  function short(d) { return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3); }

  function drawArshjul() {
    var b = BOX.arshjul, now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), y = now.getFullYear();
    frame(b, 'ÅRSHJUL', 'VECKA ' + week(now));
    var a = window.Arshjul && Arshjul.acts ? Arshjul.acts() : [];
    if (!a.length) { none(b, window.Arshjul ? 'ÅRSHJULET ÄR INTE HÄMTAT' : 'ÅRSHJULET SAKNAS'); return; }
    var cx = b[0] + 128, cy = b[1] + b[3] / 2 + 14, R0 = 104, n = new Date(y, 1, 29).getMonth() === 1 ? 366 : 365, i;
    function doy(d) { return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(d.getFullYear(), 0, 1)) / 86400000); }
    function ang(d) { return d / n * Math.PI * 2 - Math.PI / 2; }
    for (i = 0; i < 12; i++) {   // månaderna
      g.strokeStyle = rgba(ICE, now.getMonth() === i ? 0.75 : i % 2 ? 0.16 : 0.26); g.lineWidth = 10;
      g.beginPath(); g.arc(cx, cy, R0, ang(doy(new Date(y, i, 1))) + 0.01, ang(doy(new Date(y, i + 1, 0)) + 1) - 0.01); g.stroke();
    }
    var rings = 6, w = 9;
    for (i = 0; i < a.length; i++) {   // aktiviteterna, en ring per område
      var x = a[i];
      if (x.f.getFullYear() !== y) continue;
      var r = R0 - 16 - Math.min(rings - 1, x.ri) * (w + 2);
      g.strokeStyle = x.c; g.globalAlpha = x.fixed ? 1 : 0.45; g.lineWidth = w;
      g.beginPath(); g.arc(cx, cy, r, ang(doy(x.f)) + 0.004, Math.max(ang(doy(x.t) + 1) - 0.004, ang(doy(x.f)) + 0.02)); g.stroke();
      g.globalAlpha = 1;
    }
    var an = ang(doy(now) + 0.5);
    line(cx + Math.cos(an) * 30, cy + Math.sin(an) * 30, cx + Math.cos(an) * (R0 + 8), cy + Math.sin(an) * (R0 + 8), rgba(AMBER, 1), 2);
    txt(String(y), cx, cy + 6, 22, '#EBF5FA', 'center', 300, 1);
    // De närmaste aktiviteterna
    var up = [];
    for (i = 0; i < a.length; i++) if (a[i].t >= t0) up.push(a[i]);
    up.sort(function (p, q) { return p.f - q.f || p.ri - q.ri; });
    var lx = b[0] + 262, ly = b[1] + 74;
    txt('NÄRMAST', lx, ly - 10, 10, rgba(DIM, 1), 'left', 700, 2);
    for (i = 0; i < up.length && i < 4; i++) {
      var u = up[i], on = u.f <= t0, yy = ly + 16 + i * 46;
      g.fillStyle = u.c; g.globalAlpha = u.fixed ? 1 : 0.5; g.fillRect(lx, yy - 9, 8, 8); g.globalAlpha = 1;
      txt(priv() ? 'Aktivitet ' + (i + 1) : cut(u.title, 24), lx + 16, yy, 15, '#EBF5FA', 'left', 400);
      txt(on ? 'PÅGÅR → ' + short(u.t) : u.f.getTime() === u.t.getTime() ? short(u.f) : short(u.f) + ' – ' + short(u.t), lx + 16, yy + 18, 10, rgba(on ? AMBER : ICE, on ? 1 : 0.7), 'left', 600, 1.5);
    }
  }

  function drawArenden() {
    var b = BOX.arenden, l = window.Arshjul && Arshjul.shown ? Arshjul.shown() : null, st = window.Arshjul ? Arshjul.stats() : null, i;
    frame(b, 'HUL-ÄRENDEN', st ? st.open + ' ÖPPNA' : '');
    if (!l) { none(b, 'ÅRSHJULET SAKNAS'); return; }
    if (!l.length) { none(b, 'INGA ÄRENDEN MED FILTRET'); return; }
    var today = new Date(), td = today.getFullYear() + '-' + two(today.getMonth() + 1) + '-' + two(today.getDate()), y = b[1] + 64;
    for (i = 0; i < l.length && i < 5; i++) {
      var a = l[i], late = a.dl && a.status !== 'Klar' && a.dl < td, col = late ? RED : a.status === 'Pågår' ? '120, 170, 200' : ICE, ry = y + i * 42;
      g.fillStyle = rgba(col, 0.95); g.fillRect(b[0] + 20, ry, 3, 32);
      txt(priv() ? 'Ärende ' + (i + 1) : a.code + '  ' + cut(a.title, 34), b[0] + 34, ry + 12, 15, '#EBF5FA', 'left', 400);
      var meta = [];
      if (!priv()) meta.push(a.owner ? a.owner.toUpperCase() : 'EJ TILLDELAD');
      meta.push((a.status || 'INGEN STATUS').toUpperCase());
      if (a.total) meta.push(a.done + '/' + a.total);
      if (a.prio) meta.push('P' + a.prio);
      if (late) meta.push('FÖRSENAD');
      txt(meta.join('  ·  '), b[0] + 34, ry + 29, 10, rgba(late ? RED : ICE, 0.75), 'left', 600, 1.5);
    }
    if (l.length > 5) txt('+ ' + (l.length - 5) + ' TILL', b[0] + b[2] - 24, b[1] + b[3] - 18, 10, rgba(DIM, 1), 'right', 600, 1.5);
  }

  function drawSpotify() {
    var b = BOX.spotify, s = window.Spotify && Spotify.state ? Spotify.state().st : null, act = !!(s && s.active && s.title);
    frame(b, 'SPOTIFY', act ? (s.playing ? 'SPELAR' : 'PAUSAD') : '');
    if (!act) { none(b, 'INGET SPELAS'); return; }
    var x = b[0] + 28, y = b[1] + 96;
    txt(cut(s.title, 30), x, y, 30, '#EBF5FA', 'left', 300);
    txt(cut(s.artist || s.album || '', 40).toUpperCase(), x, y + 38, 13, rgba(ICE, 0.85), 'left', 600, 2);
    if (s.duration > 0) {
      var pos = Math.min(s.position || 0, s.duration), bw = b[2] - 56, mm = function (ms) { var t = Math.round(ms / 1000); return Math.floor(t / 60) + ':' + two(t % 60); };
      g.fillStyle = rgba(DIM, 0.5); g.fillRect(x, y + 74, bw, 4);
      g.fillStyle = rgba(ICE, 0.95); g.fillRect(x, y + 74, bw * pos / s.duration, 4);
      txt(mm(pos) + ' / ' + mm(s.duration), x, y + 100, 12, rgba(DIM, 1), 'left', 600, 1);
    }
  }

  function drawBarca() {
    var b = BOX.barca, d = window.BarcaBox && BarcaBox.data ? BarcaBox.data() : null, m = d && BarcaBox.next ? BarcaBox.next() : null, i;
    frame(b, 'FC BARCELONA', m ? (m.competition || '').toUpperCase() : '');
    if (!d) { none(b, 'BARÇA-RUTAN ÄR AV'); return; }
    var x = b[0] + 28, y = b[1] + 78;
    if (m) {
      var st = new Date(m.start), now = new Date(), days = Math.round((new Date(st.getFullYear(), st.getMonth(), st.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
      txt('NÄSTA MATCH', x, y - 14, 10, rgba(DIM, 1), 'left', 700, 2);
      txt(cut(m.title, 30), x, y + 14, 24, '#EBF5FA', 'left', 300);
      txt((days === 0 ? 'I DAG ' : days === 1 ? 'I MORGON ' : DAYS[st.getDay()].slice(0, 3) + ' ' + st.getDate() + '/' + (st.getMonth() + 1) + ' ') + two(st.getHours()) + ':' + two(st.getMinutes()),
        x, y + 42, 13, rgba(AMBER, 1), 'left', 700, 2);
      if (m.channels && m.channels.length) txt(cut(m.channels.slice(0, 2).join(' · '), 44), x, y + 64, 12, rgba(ICE, 0.75), 'left', 500);
    } else txt('INGEN MATCH INLAGD', x, y + 14, 13, rgba(DIM, 1), 'left', 600, 1.5);
    var rows = d.table && d.table.rows ? d.table.rows.slice(0, 3) : [];
    for (i = 0; i < rows.length; i++) {
      var r = rows[i], ry = b[1] + b[3] - 74 + i * 22;
      txt(String(r.rank), x, ry, 13, rgba(r.barca ? AMBER : ICE, 0.9), 'left', 600);
      txt(cut(r.short || r.team, 22), x + 30, ry, 13, r.barca ? '#EBF5FA' : rgba(ICE, 0.8), 'left', r.barca ? 600 : 400);
      txt(String(r.points) + ' P', b[0] + b[2] - 28, ry, 13, rgba(ICE, 0.9), 'right', 600);
    }
  }

  // MARK: - Chippet (ritas en gång; ringarna roterar med CSS)

  function chipLayer(parent, cls, size, paint) {
    var c = el('canvas', 'c-ring ' + cls, parent);
    c.width = c.height = size;
    c.style.width = c.style.height = size + 'px';
    c.style.marginLeft = c.style.marginTop = -size / 2 + 'px';
    var x = c.getContext('2d');
    x.translate(size / 2, size / 2);
    paint(x);
    return c;
  }

  function buildChip(parent) {
    var wrap = el('div', 'c-chip', parent);
    els.chip = wrap;
    chipLayer(wrap, 'dots', 220, function (x) {
      for (var i = 0; i < 72; i++) {
        var a = i / 72 * Math.PI * 2;
        x.fillStyle = rgba(ICE, i % 6 ? 0.25 : 0.7);
        x.beginPath(); x.arc(Math.cos(a) * 100, Math.sin(a) * 100, i % 6 ? 1.2 : 2, 0, Math.PI * 2); x.fill();
      }
    });
    chipLayer(wrap, 'arcs', 220, function (x) {
      x.strokeStyle = rgba(ICE, 0.85); x.lineWidth = 3;
      var segs = [[0.1, 0.9], [1.4, 2.1], [2.6, 3.9], [4.4, 4.9], [5.3, 6.0]];
      for (var i = 0; i < segs.length; i++) { x.beginPath(); x.arc(0, 0, 88, segs[i][0], segs[i][1]); x.stroke(); }
      x.strokeStyle = rgba(ICE, 0.3); x.lineWidth = 1;
      x.beginPath(); x.arc(0, 0, 80, 0, Math.PI * 2); x.stroke();
    });
    // Mitten: O.R.T.I.:s emblem, atomen (claude/orti-identitet.md), i stället för det tidigare mikrochippet
    var mark = el('img', 'c-ring core', wrap);
    mark.src = 'orti-emblem.png';
    mark.style.width = mark.style.height = '164px';
    mark.style.marginLeft = mark.style.marginTop = '-82px';
  }

  // MARK: - Klockan

  function tickClock() {
    if (!on) return;
    var d = new Date();
    els.time.textContent = two(d.getHours()) + ':' + two(d.getMinutes());
    els.sec.textContent = two(d.getSeconds());
    els.date.textContent = DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
  }

  // MARK: - Visa och dölj

  function build() {
    root = el('div', '', document.body);
    root.id = 'cmdsaver';
    shift = el('div', 'c-shift', root);
    var c = el('canvas', 'c-main', shift);
    c.width = W; c.height = H;
    g = c.getContext('2d');
    buildChip(shift);
    var ck = el('div', 'c-clock', shift);
    els.clock = ck;
    var row = el('div', 'c-time', ck);
    els.time = el('span', '', row);
    els.sec = el('em', '', row);
    els.date = el('div', 'c-date', ck);
    els.week = el('div', 'c-week', ck);
  }

  function week(d) {
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  }

  /** Klockan och chippet är egna element: de flyttas till sina platser, eller göms om de inte har någon. */
  function place() {
    var c = BOX.chip, k = BOX.clock;
    els.chip.style.display = c ? '' : 'none';
    if (c) { els.chip.style.left = c[0] + c[2] / 2 + 'px'; els.chip.style.top = c[1] + 118 + 'px'; }
    els.clock.style.display = k ? '' : 'none';
    if (k) { els.clock.style.left = k[0] + 'px'; els.clock.style.top = k[1] + 'px'; els.clock.style.width = k[2] + 'px'; els.clock.style.height = k[3] + 'px'; }
  }

  function update() {
    if (!on) return;
    layout();
    place();
    var d = new Date(), m = mode();
    els.week.textContent = 'VECKA ' + week(d) + (m ? '  ·  ' + Office.MODE_NAME[m].toUpperCase() : '') + (priv() ? '  ·  INTEGRITETSLÄGE' : '');
    draw();
    // Mot inbränning: ±10 × 6 px på tio minuter
    var ph = 2 * Math.PI * (Date.now() / 1000 % 600) / 600;
    shift.style.webkitTransform = shift.style.transform = 'translate(' + Math.round(10 * Math.sin(ph)) + 'px,' + Math.round(6 * Math.sin(2 * ph + 0.7)) + 'px)';
  }

  function show() {
    if (on) return true;
    if (!root) build();
    on = true;
    readNet();
    tickClock();
    update();
    root.className = 'on';
    clearInterval(timer); clearInterval(clockTimer); clearInterval(netTimer);
    timer = setInterval(update, 20000);
    clockTimer = setInterval(tickClock, 1000);
    netTimer = setInterval(readNet, 5000);
    return true;
  }

  function hide() {
    if (!on) return;
    on = false;
    clearInterval(timer); clearInterval(clockTimer); clearInterval(netTimer);
    root.className = '';
  }

  if (window.Office && Office.on) Office.on('settings', function () { if (on) update(); });   // platserna ändrade från mobilen

  return {
    show: show, hide: hide, isOn: function () { return on; },
    /** Sant under arbetsdagen (ett Office-läge gäller), när Command Center ska ersätta den valda skärmsläckaren. */
    workday: function () { return !!mode(); },
    /** Ritar om direkt (test, och när platserna ändras från mobilen). */
    redraw: function () { if (on) update(); },
    /** Rutorna som går att lägga på en plats, och standardplatserna (O.R.T.I. Connect, office.js valid). */
    MODS: MODS, DEF_SLOTS: DEF_SLOTS,
    /** Det som syns på varje plats just nu: {p1: 'chip', …}. */
    slots: function () { layout(); var o = {}; for (var i = 0; i < 9; i++) { o['p' + (i + 1)] = ''; for (var k in BOX) if (BOX.hasOwnProperty(k) && BOX[k] === POS[i]) o['p' + (i + 1)] = k; } return o; }
  };
})();
