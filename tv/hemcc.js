/*
 * O.R.T.I. – Command Center Hemma: husets kontrollpanel som skärmsläckare (hemma; Inställningar → Hemskärm →
 * Skärmsläckare: O.R.T.I. – Command Center, eller Visa Command Center nu). Samma form som jobbets Command Center
 * (kontor/kommando.js): en mörk glaspanel, tunna hörnvinklar, mätare och diagram i isblått och guld (docs/identitet.md).
 *
 *   rad 1: O.R.T.I.:s emblem i en ring med husets läge (HEMMA, BORTA, NATT), sex mätare (dygnet, veckan, dagsljuset,
 *          ute, lampor tända, hemma), klockan
 *   rad 2: temperaturen ute 12 timmar framåt, inomhus (temperaturgivarna), säkerhet (dörrar, fönster, lås, larm)
 *   rad 3: belysning (de som är tända), media (det som spelas), händelser (solen, Barça, nedräkningen)
 *
 * Husets värden kommer från Home Assistant (hass.js). Innan den är kopplad står rutorna kvar med en rad om hur den kopplas
 * (O.R.T.I. Connect → System → Integrationer); inga påhittade värden. Rutorna ritas på en canvas när något ändras (högst
 * en gång per sekund) och var 20:e sekund, klockan varje sekund, ringarna kring emblemet roterar med CSS. Allt glider
 * några pixlar på tio minuter mot inbränning. ES5.
 */
var HomeCC = (function () {
  'use strict';

  var W = 1920, H = 1080, ICE = '170, 206, 224', DIM = '92, 141, 170', GOLD = '217, 164, 65', RED = '255, 122, 112', WHITE = '235, 245, 250';
  var FONT = "Inter, 'SamsungOne', 'Helvetica Neue', Arial, sans-serif";
  var DAYS = ['SÖNDAG', 'MÅNDAG', 'TISDAG', 'ONSDAG', 'TORSDAG', 'FREDAG', 'LÖRDAG'];
  var MONTHS = ['JANUARI', 'FEBRUARI', 'MARS', 'APRIL', 'MAJ', 'JUNI', 'JULI', 'AUGUSTI', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DECEMBER'];
  var root = null, shift = null, g = null, els = {}, on = false, timer = 0, clockTimer = 0;

  // Rutorna: [x, y, w, h]
  var BOX = {
    chip: [80, 84, 320, 300], gauges: [440, 84, 760, 300], clock: [1240, 84, 600, 300],
    temp: [80, 420, 620, 290], rooms: [740, 420, 460, 290], safety: [1240, 420, 600, 290],
    lights: [80, 746, 620, 260], media: [740, 746, 460, 260], events: [1240, 746, 600, 260]
  };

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
  function deg(v) { return typeof Data !== 'undefined' && Data.degrees ? Data.degrees(v) : Math.round(v) + '°'; }
  function weather() { return typeof Prefs !== 'undefined' && Prefs.weather && Prefs.weather() && typeof Data !== 'undefined' ? Data.weather : null; }

  // MARK: - Husets data (Home Assistant)

  function ha() { return window.Hass && Hass.status() === 'ok' ? Hass : null; }
  function name(s) { return (s.attributes && s.attributes.friendly_name) || s.entity_id; }
  function dom(s) { return s.entity_id.split('.')[0]; }
  function byName(a, b) { return name(a) < name(b) ? -1 : name(a) > name(b) ? 1 : 0; }

  /** Allt huset behöver, sorterat i grupper; null utan Home Assistant. */
  function house() {
    var h = ha();
    if (!h) return null;
    var all = h.all(), out = {lights: [], lightsOn: [], persons: [], home: [], temps: [], open: [], locks: [], alarm: null, media: []}, i;
    for (i = 0; i < all.length; i++) {
      var s = all[i], d = dom(s), a = s.attributes || {}, dc = a.device_class || '';
      if (s.state === 'unavailable') continue;
      if (d === 'light') { out.lights.push(s); if (s.state === 'on') out.lightsOn.push(s); }
      // Bara personer med en telefon (device_trackers), som O.R.T.I. Hem: inga tjänstekonton som HA-MCP (2026-12-10).
      else if (d === 'person') { if ((a.device_trackers || []).length) { out.persons.push(s); if (s.state === 'home') out.home.push(s); } }
      else if (d === 'sensor' && dc === 'temperature' && !isNaN(parseFloat(s.state))) out.temps.push(s);
      else if (d === 'binary_sensor' && /^(door|window|opening|garage_door)$/.test(dc) && s.state === 'on') out.open.push(s);
      else if (d === 'lock') out.locks.push(s);
      else if (d === 'alarm_control_panel' && !out.alarm) out.alarm = s;
      else if (d === 'media_player' && (s.state === 'playing' || s.state === 'paused' || s.state === 'on')) out.media.push(s);
    }
    out.lightsOn.sort(byName); out.temps.sort(byName); out.open.sort(byName); out.locks.sort(byName); out.media.sort(byName);
    return out;
  }

  /** Husets läge i chippet: NATT 23–06, annars HEMMA eller BORTA (personerna i Home Assistant). */
  function mode(hs) {
    var hr = new Date().getHours();
    if (hr >= 23 || hr < 6) return 'NATT';
    if (!hs || !hs.persons.length) return 'HEMMA';
    return hs.home.length ? 'HEMMA' : 'BORTA';
  }

  function haLine() {
    var st = window.Hass ? Hass.status() : 'off';
    return st === 'ok' ? 'HOME ASSISTANT · ANSLUTEN' : st === 'connecting' ? 'HOME ASSISTANT · ANSLUTER' : st === 'auth' ? 'HOME ASSISTANT · FEL TOKEN'
      : st === 'error' ? 'HOME ASSISTANT · INGEN KONTAKT' : 'HOME ASSISTANT · INTE KOPPLAD';
  }

  // MARK: - Ritverktyg (som kontor/kommando.js)

  function font(size, weight) { g.font = (weight || 400) + ' ' + size + 'px ' + FONT; }
  function txt(s, x, y, size, color, align, weight, spacing) {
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

  function frame(b, title, tag) {
    var x = b[0], y = b[1], w = b[2], h = b[3], k = 16;
    g.fillStyle = 'rgba(10, 27, 44, 0.38)'; g.fillRect(x, y, w, h);
    g.strokeStyle = rgba(ICE, 0.14); g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.strokeStyle = rgba(ICE, 0.75); g.lineWidth = 1.5; g.beginPath();
    g.moveTo(x, y + k); g.lineTo(x, y); g.lineTo(x + k, y);
    g.moveTo(x + w - k, y); g.lineTo(x + w, y); g.lineTo(x + w, y + k);
    g.moveTo(x + w, y + h - k); g.lineTo(x + w, y + h); g.lineTo(x + w - k, y + h);
    g.moveTo(x + k, y + h); g.lineTo(x, y + h); g.lineTo(x, y + h - k);
    g.stroke();
    if (title) {
      g.fillStyle = rgba(ICE, 0.85); g.fillRect(x + 18, y + 20, 3, 14);
      txt(title, x + 30, y + 33, 13, rgba(ICE, 0.92), 'left', 600, 2.5);
      if (tag) txt(tag, x + w - 18, y + 33, 12, rgba(DIM, 1), 'right', 600, 1.5);
    }
  }

  function grid(x, y, w, h, cols, rows) {
    var i;
    for (i = 0; i <= cols; i++) line(x + w * i / cols + 0.5, y, x + w * i / cols + 0.5, y + h, rgba(ICE, 0.06));
    for (i = 0; i <= rows; i++) line(x, y + h * i / rows + 0.5, x + w, y + h * i / rows + 0.5, rgba(ICE, i === rows ? 0.22 : 0.06));
  }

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

  /** En ruta som väntar på Home Assistant: en rad om läget och hur den kopplas. */
  function waiting(b) {
    var st = window.Hass ? Hass.status() : 'off', cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2 + 8;
    var head = st === 'connecting' ? 'ANSLUTER TILL HOME ASSISTANT' : st === 'auth' ? 'HOME ASSISTANT SVARAR: FEL TOKEN'
      : st === 'error' ? 'INGEN KONTAKT MED HOME ASSISTANT' : 'HOME ASSISTANT ÄR INTE KOPPLAD ÄN';
    txt(head, cx, cy, 13, rgba(st === 'auth' || st === 'error' ? GOLD : DIM, 1), 'center', 600, 1.5);
    txt(st === 'off' || st === 'auth' ? 'O.R.T.I. CONNECT → SYSTEM → INTEGRATIONER' : (window.Hass ? cut(Hass.url().replace(/^https?:\/\//, ''), 40).toUpperCase() : ''),
      cx, cy + 24, 10, rgba(DIM, 0.8), 'center', 600, 1.5);
  }

  /** En rad i en lista: namn till vänster, värde till höger, en svag linje under. */
  function row(b, i, label, value, color, bar) {
    var x = b[0] + 24, y = b[1] + 74 + i * 34, w = b[2] - 48;
    txt(cut(label, 30), x, y, 15, rgba(WHITE, 0.88), 'left', 400);
    txt(value, x + w, y, 15, rgba(color || ICE, 1), 'right', 500, 0.5);
    if (bar !== undefined && bar !== null) {
      g.fillStyle = rgba(ICE, 0.12); g.fillRect(x, y + 9, w, 2);
      g.fillStyle = rgba(GOLD, 0.85); g.fillRect(x, y + 9, w * clamp(bar), 2);
    } else line(x, y + 10.5, x + w, y + 10.5, rgba(ICE, 0.07));
  }
  function more(b, n, shown) { if (n > shown) txt('+ ' + (n - shown) + ' TILL', b[0] + b[2] - 24, b[1] + b[3] - 16, 10, rgba(DIM, 1), 'right', 600, 1.5); }

  // MARK: - Rutorna

  function drawChipFrame(hs) {
    var b = BOX.chip;
    frame(b, '', '');
    txt('O.R.T.I.', b[0] + b[2] / 2, b[1] + b[3] - 46, 16, '#EBF5FA', 'center', 300, 6);
    txt(mode(hs), b[0] + b[2] / 2, b[1] + b[3] - 22, 11, rgba(ICE, 0.9), 'center', 600, 3);
  }

  function drawGauges(hs) {
    var b = BOX.gauges, d = new Date(), w = weather();
    frame(b, 'HUSET', haLine());
    var cy = b[1] + 140, r = 44, step = b[2] / 6, x0 = b[0] + step / 2;
    var mins = d.getHours() * 60 + d.getMinutes(), wd = (d.getDay() + 6) % 7;
    gauge(x0, cy, r, mins / 1440, String(Math.round(mins / 14.4)), '%', 'DYGNET');
    gauge(x0 + step, cy, r, (wd + mins / 1440) / 7, String(Math.round((wd + mins / 1440) / 7 * 100)), '%', 'VECKAN');
    if (w && w.sunrise && w.sunset) {
      var now = Date.now(), left = now < w.sunrise ? w.sunset - w.sunrise : Math.max(0, w.sunset - now);
      gauge(x0 + step * 2, cy, r, (w.sunset - w.sunrise) ? left / (w.sunset - w.sunrise) : 0, String(Math.floor(left / 3600000)) + ':' + two(Math.floor(left / 60000) % 60), '', 'DAGSLJUS KVAR', GOLD);
    } else gauge(x0 + step * 2, cy, r, null, '–', '', 'DAGSLJUS KVAR');
    gauge(x0 + step * 3, cy, r, w ? (w.temp + 20) / 50 : null, w ? String(Math.round(w.temp)) : '–', w ? '°' : '', 'UTE');
    gauge(x0 + step * 4, cy, r, hs && hs.lights.length ? hs.lightsOn.length / hs.lights.length : hs ? 0 : null,
      hs ? String(hs.lightsOn.length) : '–', hs ? '/' + hs.lights.length : '', 'LAMPOR TÄNDA', GOLD);
    gauge(x0 + step * 5, cy, r, hs && hs.persons.length ? hs.home.length / hs.persons.length : hs ? 0 : null,
      hs ? String(hs.home.length) : '–', hs ? '/' + hs.persons.length : '', 'HEMMA');
  }

  function drawClockFrame() { frame(BOX.clock, '', ''); }

  function drawTemp() {
    var b = BOX.temp, w = weather(), hs = w ? (w.hours12 || w.hours || []).slice(0, 12) : [], i;
    frame(b, 'UTE', '12 H');
    var x = b[0] + 24, y = b[1] + 80, cw = b[2] - 48, ch = b[3] - 130;
    grid(x, y, cw, ch, 6, 4);
    if (hs.length < 2) { txt('INGET VÄDER ÄN', x + cw / 2, y + ch / 2, 13, rgba(DIM, 1), 'center', 600, 1.5); return; }
    var lo = 99, hi = -99, vals = [];
    for (i = 0; i < hs.length; i++) { lo = Math.min(lo, hs[i].temp); hi = Math.max(hi, hs[i].temp); }
    var span = Math.max(4, hi - lo), base = lo - span * 0.25;
    for (i = 0; i < hs.length; i++) vals.push((hs[i].temp - base) / (span * 1.5));
    area(x, y, cw, ch, vals, ICE);
    for (i = 0; i < hs.length; i += 3) txt(two(new Date(hs[i].at).getHours()), x + cw * i / (hs.length - 1), y + ch + 18, 10, rgba(DIM, 1), 'center', 600);
    txt(deg(w.temp), b[0] + b[2] - 24, b[1] + 70, 30, '#EBF5FA', 'right', 200);
    txt('LÄGST ' + deg(lo) + '  ·  HÖGST ' + deg(hi), x, b[1] + 66, 11, rgba(DIM, 1), 'left', 600, 1.5);
  }

  function drawRooms(hs) {
    var b = BOX.rooms, i;
    frame(b, 'INOMHUS', hs && hs.temps.length ? hs.temps.length + ' GIVARE' : '');
    if (!hs) { waiting(b); return; }
    if (!hs.temps.length) { txt('INGA TEMPERATURGIVARE', b[0] + b[2] / 2, b[1] + b[3] / 2 + 8, 13, rgba(DIM, 1), 'center', 600, 1.5); return; }
    var n = Math.min(6, hs.temps.length);
    for (i = 0; i < n; i++) {
      var s = hs.temps[i], v = parseFloat(s.state);
      row(b, i, name(s).replace(/ ?temperatur(e)?$/i, ''), v.toFixed(1).replace('.', ',') + '°', v < 18 ? '120, 170, 200' : v > 25 ? GOLD : ICE, clamp((v - 10) / 20));
    }
    more(b, hs.temps.length, n);
  }

  function drawSafety(hs) {
    var b = BOX.safety, i, k = 0;
    if (!hs) { frame(b, 'SÄKERHET', ''); waiting(b); return; }
    var unlocked = [];
    for (i = 0; i < hs.locks.length; i++) if (hs.locks[i].state !== 'locked') unlocked.push(hs.locks[i]);
    var bad = hs.open.length + unlocked.length;
    frame(b, 'SÄKERHET', bad ? bad + ' ÖPPNA' : 'ALLT STÄNGT');
    if (hs.alarm) row(b, k++, 'Larm', ({armed_home: 'LARMAT HEMMA', armed_away: 'LARMAT', armed_night: 'NATTLARM', disarmed: 'AVLARMAT', triggered: 'LARM!'})[hs.alarm.state] || hs.alarm.state.toUpperCase(),
      hs.alarm.state === 'triggered' ? RED : hs.alarm.state === 'disarmed' ? DIM : ICE);
    for (i = 0; i < unlocked.length && k < 6; i++) row(b, k++, name(unlocked[i]), 'OLÅST', GOLD);
    for (i = 0; i < hs.open.length && k < 6; i++) row(b, k++, name(hs.open[i]), 'ÖPPEN', GOLD);
    for (i = 0; i < hs.locks.length && k < 6; i++) if (hs.locks[i].state === 'locked') row(b, k++, name(hs.locks[i]), 'LÅST', ICE);
    if (!k) txt(hs.locks.length || hs.alarm ? 'ALLT STÄNGT OCH LÅST' : 'INGA DÖRRAR, FÖNSTER ELLER LÅS', b[0] + b[2] / 2, b[1] + b[3] / 2 + 8, 13, rgba(DIM, 1), 'center', 600, 1.5);
    more(b, bad + (hs.alarm ? 1 : 0), k);
  }

  function drawLights(hs) {
    var b = BOX.lights, i;
    frame(b, 'BELYSNING', hs ? hs.lightsOn.length + ' AV ' + hs.lights.length + ' TÄNDA' : '');
    if (!hs) { waiting(b); return; }
    if (!hs.lightsOn.length) { txt(hs.lights.length ? 'ALLA LAMPOR ÄR SLÄCKTA' : 'INGA LAMPOR I HOME ASSISTANT', b[0] + b[2] / 2, b[1] + b[3] / 2 + 8, 13, rgba(DIM, 1), 'center', 600, 1.5); return; }
    var n = Math.min(5, hs.lightsOn.length);
    for (i = 0; i < n; i++) {
      var s = hs.lightsOn[i], br = s.attributes && typeof s.attributes.brightness === 'number' ? s.attributes.brightness / 255 : null;
      row(b, i, name(s), br === null ? 'PÅ' : Math.round(br * 100) + ' %', GOLD, br === null ? 1 : br);
    }
    more(b, hs.lightsOn.length, n);
  }

  function drawMedia(hs) {
    var b = BOX.media, i;
    frame(b, 'MEDIA', hs && hs.media.length ? hs.media.length + ' SPELAR' : '');
    if (!hs) { waiting(b); return; }
    if (!hs.media.length) { txt('INGET SPELAS', b[0] + b[2] / 2, b[1] + b[3] / 2 + 8, 13, rgba(DIM, 1), 'center', 600, 1.5); return; }
    var n = Math.min(2, hs.media.length);
    for (i = 0; i < n; i++) {
      var s = hs.media[i], a = s.attributes || {}, y = b[1] + 76 + i * 86, x = b[0] + 24;
      txt(cut(name(s), 26).toUpperCase(), x, y, 11, rgba(ICE, 0.85), 'left', 600, 2);
      txt(s.state === 'paused' ? 'PAUSAD' : s.state === 'playing' ? 'SPELAR' : 'PÅ', b[0] + b[2] - 24, y, 11, rgba(s.state === 'playing' ? GOLD : DIM, 1), 'right', 600, 1.5);
      txt(cut(a.media_title || a.app_name || a.source || '–', 34), x, y + 30, 18, '#EBF5FA', 'left', 300);
      if (a.media_artist || a.media_series_title) txt(cut(a.media_artist || a.media_series_title, 40), x, y + 52, 13, rgba(DIM, 1), 'left', 500);
    }
    more(b, hs.media.length, n);
  }

  function drawEvents() {
    var b = BOX.events, w = weather(), k = 0;
    frame(b, 'HÄNDELSER', 'IDAG OCH FRAMÅT');
    if (w && w.sunrise) row(b, k++, 'Solen', 'UPP ' + hm(w.sunrise) + '  ·  NED ' + hm(w.sunset), GOLD);
    var m = window.BarcaBox && BarcaBox.next ? BarcaBox.next() : null;
    if (m) {
      var d = new Date(m.start), days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(new Date().setHours(0, 0, 0, 0))) / 86400000);
      row(b, k++, cut(m.title, 26), (days <= 0 ? 'I DAG ' : days === 1 ? 'I MORGON ' : d.getDate() + '/' + (d.getMonth() + 1) + ' ') + hm(m.start), ICE);
    }
    var soon = window.Festive && Festive.countdown ? Festive.countdown() : '';
    if (soon) row(b, k++, cut(soon.replace(/ (om \d+ dagar|i morgon|i dag)$/i, ''), 26), (/(om \d+ dagar|i morgon|i dag)$/i.exec(soon) || [''])[0].toUpperCase(), ICE);
    if (!k) txt('INGA HÄNDELSER', b[0] + b[2] / 2, b[1] + b[3] / 2 + 8, 13, rgba(DIM, 1), 'center', 600, 1.5);
  }

  function draw() {
    if (!g) return;
    var hs = house();
    g.clearRect(0, 0, W, H);
    g.strokeStyle = rgba(ICE, 0.18); g.lineWidth = 1; g.strokeRect(48.5, 48.5, W - 97, H - 97);
    line(48, 48, 300, 48, rgba(ICE, 0.8), 2); line(W - 300, H - 48, W - 48, H - 48, rgba(ICE, 0.8), 2);
    for (var i = 0; i < 48; i++) { g.fillStyle = rgba(ICE, 0.08 + (i % 4) * 0.05); g.fillRect(760 + i * 8, H - 40, 5, 2); }
    drawChipFrame(hs); drawGauges(hs); drawClockFrame();
    drawTemp(); drawRooms(hs); drawSafety(hs);
    drawLights(hs); drawMedia(hs); drawEvents();
  }

  // MARK: - Emblemet i ringen (ritas en gång; ringarna roterar med CSS)

  function ringLayer(parent, cls, size, paint) {
    var c = el('canvas', 'h-ring ' + cls, parent);
    c.width = c.height = size;
    c.style.width = c.style.height = size + 'px';
    c.style.marginLeft = c.style.marginTop = -size / 2 + 'px';
    var x = c.getContext('2d');
    x.translate(size / 2, size / 2);
    paint(x);
    return c;
  }

  function buildChip(parent) {
    var wrap = el('div', 'h-chip', parent);
    wrap.style.left = BOX.chip[0] + BOX.chip[2] / 2 + 'px';
    wrap.style.top = BOX.chip[1] + 118 + 'px';
    ringLayer(wrap, 'dots', 220, function (x) {
      for (var i = 0; i < 72; i++) {
        var a = i / 72 * Math.PI * 2;
        x.fillStyle = rgba(i % 18 === 0 ? GOLD : ICE, i % 6 ? 0.25 : 0.7);
        x.beginPath(); x.arc(Math.cos(a) * 100, Math.sin(a) * 100, i % 6 ? 1.2 : 2, 0, Math.PI * 2); x.fill();
      }
    });
    ringLayer(wrap, 'arcs', 220, function (x) {
      x.strokeStyle = rgba(ICE, 0.85); x.lineWidth = 3;
      var segs = [[0.1, 0.9], [1.4, 2.1], [2.6, 3.9], [4.4, 4.9], [5.3, 6.0]];
      for (var i = 0; i < segs.length; i++) { x.beginPath(); x.arc(0, 0, 88, segs[i][0], segs[i][1]); x.stroke(); }
      x.strokeStyle = rgba(ICE, 0.3); x.lineWidth = 1;
      x.beginPath(); x.arc(0, 0, 80, 0, Math.PI * 2); x.stroke();
    });
    var mark = el('img', 'h-ring core', wrap);
    mark.src = 'orti-emblem.png';
    mark.style.width = mark.style.height = '164px';
    mark.style.marginLeft = mark.style.marginTop = '-82px';
  }

  // MARK: - Klockan

  function week(d) {
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7);
  }

  function tickClock() {
    if (!on) return;
    var d = new Date();
    els.time.textContent = two(d.getHours()) + ':' + two(d.getMinutes());
    els.sec.textContent = two(d.getSeconds());
    els.date.textContent = DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
  }

  function build() {
    root = el('div', '', document.body);
    root.id = 'homecc';
    shift = el('div', 'h-shift', root);
    var c = el('canvas', 'h-main', shift);
    c.width = W; c.height = H;
    g = c.getContext('2d');
    buildChip(shift);
    var ck = el('div', 'h-clock', shift);
    ck.style.left = BOX.clock[0] + 'px'; ck.style.top = BOX.clock[1] + 'px'; ck.style.width = BOX.clock[2] + 'px';
    var r = el('div', 'h-time', ck);
    els.time = el('span', '', r);
    els.sec = el('em', '', r);
    els.date = el('div', 'h-date', ck);
    els.week = el('div', 'h-week', ck);
    if (window.Hass) Hass.onChange(function () { if (on) draw(); });
  }

  function update() {
    if (!on) return;
    if (window.Hass) Hass.start();
    els.week.textContent = 'VECKA ' + week(new Date()) + '  ·  ' + mode(house());
    draw();
    var ph = 2 * Math.PI * (Date.now() / 1000 % 600) / 600;
    shift.style.webkitTransform = shift.style.transform = 'translate(' + Math.round(10 * Math.sin(ph)) + 'px,' + Math.round(6 * Math.sin(2 * ph + 0.7)) + 'px)';
  }

  function show() {
    if (on) return true;
    if (!root) build();
    on = true;
    tickClock();
    update();
    root.className = 'on';
    clearInterval(timer); clearInterval(clockTimer);
    timer = setInterval(update, 20000);
    clockTimer = setInterval(tickClock, 1000);
    return true;
  }

  function hide() {
    if (!on) return;
    on = false;
    clearInterval(timer); clearInterval(clockTimer);
    if (window.Hass) Hass.stop();
    root.className = '';
  }

  return {show: show, hide: hide, isOn: function () { return on; }, redraw: function () { if (on) update(); }};
})();
