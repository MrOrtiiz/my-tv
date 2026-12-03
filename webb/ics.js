/*
 * ICS-läsaren för webben (mobilvyns Hem: egna kalenderlänkar som lag, Formel 1 …). Samma läsare som kalenderskriptet
 * (kontor/kalender-script.gs, Ics), kopierad hit så att webben kan läsa en .ics/webcal-länk själv via strömproxyn.
 * IcsWeb.events(text, från, till) ger {title, where, start, end, allDay, from, to}; IcsWeb.name(text) kalenderns namn.
 * Ändras läsaren i skriptet: kopiera den hit igen (allt från "var Ics" till slutet).
 */
/**
 * ICS-läsaren (RFC 5545, det Outlook skriver): händelser, upprepningar (RRULE: dagligen, veckovis, månadsvis, årligen
 * med INTERVAL, COUNT, UNTIL, BYDAY, BYMONTHDAY, BYMONTH, BYSETPOS), undantag (EXDATE), flyttade eller ändrade
 * tillfällen (RECURRENCE-ID), inställda möten och Windows tidszonsnamn. Events(text, från, till, tz, zoned) ger de
 * tillfällen som överlappar [från, till) som {title, where, start, end, allDay, from, to}.
 */
var Ics = (function () {
  var WIN = {
    'W. Europe Standard Time': 'Europe/Stockholm', 'Central Europe Standard Time': 'Europe/Budapest',
    'Central European Standard Time': 'Europe/Warsaw', 'Romance Standard Time': 'Europe/Paris',
    'GMT Standard Time': 'Europe/London', 'Greenwich Standard Time': 'Atlantic/Reykjavik', 'UTC': 'UTC',
    'Coordinated Universal Time': 'UTC', 'FLE Standard Time': 'Europe/Helsinki', 'GTB Standard Time': 'Europe/Athens',
    'E. Europe Standard Time': 'Europe/Chisinau', 'Russian Standard Time': 'Europe/Moscow',
    'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago',
    'Mountain Standard Time': 'America/Denver', 'Pacific Standard Time': 'America/Los_Angeles'
  };
  var WD = {SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6};
  var LIMIT = 6000;   // dagar en upprepning gås igenom från sin början (drygt 16 år)

  function dn(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 86400000); }
  function ymd(n) { var x = new Date(n * 86400000); return {y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate(), wd: x.getUTCDay()}; }
  function iso(n) { var x = ymd(n); return x.y + '-' + (x.m < 10 ? '0' : '') + x.m + '-' + (x.d < 10 ? '0' : '') + x.d; }
  function text(s) { return String(s || '').replace(/\\n/gi, '\n').replace(/\\([,;\\:])/g, '$1').trim(); }

  /** En rad: NAMN;PARAM=V;PARAM="V:2":VÄRDE (kolon inom citattecken hör till parametern). */
  function line(l) {
    var q = false, i = 0;
    for (; i < l.length; i++) { var ch = l.charAt(i); if (ch === '"') q = !q; else if (ch === ':' && !q) break; }
    if (i >= l.length) return null;
    var head = l.slice(0, i).split(';'), params = {};
    for (var j = 1; j < head.length; j++) {
      var k = head[j].indexOf('=');
      if (k > 0) params[head[j].slice(0, k).toUpperCase()] = head[j].slice(k + 1).replace(/^"|"$/g, '');
    }
    return {name: head[0].toUpperCase(), params: params, value: l.slice(i + 1)};
  }

  function parse(src) {
    var lines = String(src).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n'), out = [], ev = null, depth = 0;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (l === 'BEGIN:VEVENT') { ev = {multi: {EXDATE: [], RDATE: []}}; depth = 0; continue; }
      if (l === 'END:VEVENT') { if (ev) out.push(ev); ev = null; continue; }
      if (!ev) continue;
      if (/^BEGIN:/.test(l)) { depth++; continue; }      // VALARM med flera inuti en händelse
      if (/^END:/.test(l)) { depth--; continue; }
      if (depth > 0) continue;
      var p = line(l);
      if (!p) continue;
      if (ev.multi[p.name]) ev.multi[p.name].push(p); else ev[p.name] = p;
    }
    return out;
  }

  function zoneOf(params, tz) {
    var id = params && params.TZID;
    if (!id) return tz;
    if (WIN[id]) return WIN[id];
    if (/^[A-Za-z]+\/[A-Za-z0-9_+\-\/]+$/.test(id) || id === 'UTC') return id;
    return tz;
  }

  /** Ett datum eller en tidpunkt: {all, day, h, mi, s, utc, tz}. */
  function stamp(p, tz) {
    if (!p) return null;
    var v = String(p.value).split(',')[0];
    var m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?$/.exec(v);
    if (!m) return null;
    var all = !m[4] || (p.params && p.params.VALUE === 'DATE');
    return {all: all, day: dn(+m[1], +m[2], +m[3]), h: all ? 0 : +m[4], mi: all ? 0 : +m[5], s: all ? 0 : +m[6],
      utc: !!m[7], tz: zoneOf(p.params, tz)};
  }

  /** Alla värden i en EXDATE-/RDATE-rad som millisekunder (heldagar: dagens midnatt). */
  function stamps(list, tz, zoned) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var vals = String(list[i].value).split(',');
      for (var j = 0; j < vals.length; j++) {
        var s = stamp({value: vals[j], params: list[i].params}, tz);
        if (s) out.push(ms(s, s.day, zoned));
      }
    }
    return out;
  }

  function ms(s, day, zoned) {
    var x = ymd(day);
    return s.utc ? Date.UTC(x.y, x.m - 1, x.d, s.h, s.mi, s.s) : zoned(x.y, x.m, x.d, s.h, s.mi, s.s, s.tz);
  }

  function duration(v) {
    var m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(v || ''));
    if (!m) return 0;
    var t = ((+m[2] || 0) * 7 + (+m[3] || 0)) * 86400000 + (+m[4] || 0) * 3600000 + (+m[5] || 0) * 60000 + (+m[6] || 0) * 1000;
    return m[1] === '-' ? -t : t;
  }

  function rule(v) {
    var r = {}, parts = String(v).split(';');
    for (var i = 0; i < parts.length; i++) { var k = parts[i].indexOf('='); if (k > 0) r[parts[i].slice(0, k).toUpperCase()] = parts[i].slice(k + 1); }
    function nums(s) { if (!s) return null; var a = s.split(','), o = []; for (var j = 0; j < a.length; j++) o.push(+a[j]); return o; }
    var byday = null;
    if (r.BYDAY) {
      byday = [];
      var d = r.BYDAY.split(',');
      for (var j = 0; j < d.length; j++) { var m = /^([+-]?\d+)?([A-Z]{2})$/.exec(d[j]); if (m && WD[m[2]] !== undefined) byday.push({n: +(m[1] || 0), wd: WD[m[2]]}); }
    }
    return {freq: r.FREQ, interval: Math.max(1, +r.INTERVAL || 1), count: +r.COUNT || 0, until: r.UNTIL || '',
      byday: byday, bymonthday: nums(r.BYMONTHDAY), bymonth: nums(r.BYMONTH), bysetpos: nums(r.BYSETPOS), wkst: WD[r.WKST || 'MO']};
  }

  /** Dagarna i månaden y-m som regeln pekar ut (dagnummer), för MONTHLY och YEARLY. */
  function monthDays(r, s0, y, m) {
    var first = dn(y, m, 1), last = (m === 12 ? dn(y + 1, 1, 1) : dn(y, m + 1, 1)) - 1, len = last - first + 1, c = [];
    if (r.bymonthday) {
      for (var i = 0; i < r.bymonthday.length; i++) { var md = r.bymonthday[i], d = md > 0 ? first + md - 1 : last + md + 1; if (d >= first && d <= last) c.push(d); }
    } else if (r.byday) {
      for (var j = 0; j < r.byday.length; j++) {
        var b = r.byday[j], all = [];
        for (var k = first; k <= last; k++) if (ymd(k).wd === b.wd) all.push(k);
        if (!b.n) c = c.concat(all);
        else { var pick = b.n > 0 ? all[b.n - 1] : all[all.length + b.n]; if (pick !== undefined) c.push(pick); }
      }
    } else {
      var sd = ymd(s0).d;
      if (sd <= len) c.push(first + sd - 1);
    }
    c.sort(function (a, b) { return a - b; });
    if (r.bysetpos) {
      var o = [];
      for (var p = 0; p < r.bysetpos.length; p++) { var sp = r.bysetpos[p], v = sp > 0 ? c[sp - 1] : c[c.length + sp]; if (v !== undefined) o.push(v); }
      c = o;
    }
    return c;
  }

  function matches(r, s0, day, cache) {
    var a = ymd(day), b = ymd(s0);
    if (r.bymonth && r.freq !== 'YEARLY' && r.bymonth.indexOf(a.m) < 0) return false;
    if (r.freq === 'DAILY') {
      if ((day - s0) % r.interval) return false;
      if (r.byday) { for (var i = 0; i < r.byday.length; i++) if (r.byday[i].wd === a.wd) return true; return false; }
      return true;
    }
    if (r.freq === 'WEEKLY') {
      var ws = function (x) { return x - ((ymd(x).wd - r.wkst + 7) % 7); };
      if (((ws(day) - ws(s0)) / 7) % r.interval) return false;
      if (!r.byday) return a.wd === b.wd;
      for (var j = 0; j < r.byday.length; j++) if (r.byday[j].wd === a.wd) return true;
      return false;
    }
    if (r.freq === 'MONTHLY' || r.freq === 'YEARLY') {
      if (r.freq === 'MONTHLY' && ((a.y - b.y) * 12 + a.m - b.m) % r.interval) return false;
      if (r.freq === 'YEARLY') {
        if ((a.y - b.y) % r.interval) return false;
        if (r.bymonth ? r.bymonth.indexOf(a.m) < 0 : a.m !== b.m) return false;
      }
      var key = a.y * 100 + a.m;
      if (!cache[key]) cache[key] = monthDays(r, s0, a.y, a.m);
      return cache[key].indexOf(day) >= 0;
    }
    return day === s0;
  }

  function events(src, from, to, tz, zoned) {
    var list = parse(src), moved = {}, movedDay = {}, out = [];
    // Ändrade tillfällen (RECURRENCE-ID): det ursprungliga tillfället tas bort ur serien, det ändrade läggs till nedan.
    // Outlook skriver ibland bara dagen (klockan 00:00) fast serien börjar senare på dagen: då gäller hela dagen.
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (!e['RECURRENCE-ID'] || !e.UID) continue;
      var rid = stamp(e['RECURRENCE-ID'], tz), u0 = e.UID.value;
      if (!rid) continue;
      (moved[u0] = moved[u0] || {})[ms(rid, rid.day, zoned)] = true;
      if (rid.all || (!rid.h && !rid.mi && !rid.s)) (movedDay[u0] = movedDay[u0] || {})[rid.day] = true;
    }
    for (var j = 0; j < list.length; j++) {
      var ev = list[j];
      if (ev.STATUS && /CANCELLED/i.test(ev.STATUS.value)) continue;
      var s = stamp(ev.DTSTART, tz);
      if (!s) continue;
      var en = stamp(ev.DTEND, tz), len;
      if (s.all) len = en ? Math.max(1, en.day - s.day) : Math.max(1, Math.round(duration(ev.DURATION && ev.DURATION.value) / 86400000) || 1);
      else len = en ? Math.max(0, ms(en, en.day, zoned) - ms(s, s.day, zoned)) : duration(ev.DURATION && ev.DURATION.value);
      var title = text(ev.SUMMARY && ev.SUMMARY.value) || '(Ingen titel)';
      // Inställda eller avböjda möten som Outlook ändå har kvar i kalendern ("Avbruten: …"): med, men märkta.
      var base = {title: title, where: text(ev.LOCATION && ev.LOCATION.value),
        cancelled: /^(Avbruten|Inställt|Inställd|Avböjd|Canceled|Cancelled|Declined)\s*:/i.test(title)};
      var skip = {}, ex = stamps(ev.multi.EXDATE, tz, zoned);
      for (var x = 0; x < ex.length; x++) skip[ex[x]] = true;
      var master = !ev['RECURRENCE-ID'] && ev.UID;
      var gone = (master && moved[ev.UID.value]) || {}, goneDay = (master && movedDay[ev.UID.value]) || {};

      var add = function (day) {
        var st = ms(s, day, zoned);
        if (skip[st] || gone[st] || goneDay[day]) return;
        if (s.all) {
          var a = ms({utc: false, h: 0, mi: 0, s: 0, tz: tz}, day, zoned), b = ms({utc: false, h: 0, mi: 0, s: 0, tz: tz}, day + len, zoned);
          if (b <= from || a >= to) return;
          out.push({title: base.title, where: base.where, cancelled: base.cancelled, allDay: true, start: a, end: b, from: iso(day), to: iso(day + len)});
        } else {
          if (st + len <= from || st >= to) return;
          out.push({title: base.title, where: base.where, cancelled: base.cancelled, allDay: false, start: st, end: st + len});
        }
      };

      if (!ev.RRULE || ev['RECURRENCE-ID']) { add(s.day); continue; }
      var r = rule(ev.RRULE.value), until = null, cache = {}, n = 0;
      if (r.until) { var u = stamp({value: r.until, params: {}}, tz); if (u) until = u.all ? ms({utc: false, h: 23, mi: 59, s: 59, tz: s.tz}, u.day, zoned) : ms(u, u.day, zoned); }
      for (var day = s.day; day < s.day + LIMIT; day++) {
        if (day !== s.day && !matches(r, s.day, day, cache)) continue;
        n++;
        if (r.count && n > r.count) break;
        var st0 = ms(s, day, zoned);
        if (until !== null && st0 > until) break;
        if (st0 >= to) break;
        add(day);
      }
      var rd = stamps(ev.multi.RDATE, tz, zoned);   // extra tillfällen (sällsynt i Outlook)
      for (var q = 0; q < rd.length; q++) if (rd[q] < to && rd[q] + len > from && !skip[rd[q]]) out.push({title: base.title, where: base.where, allDay: false, start: rd[q], end: rd[q] + len});
    }
    out.sort(function (a, b) { return a.start - b.start; });
    return out;
  }

  return {events: events, parse: parse};
})();


var IcsWeb = (function () {
  'use strict';
  var TZ = 'Europe/Stockholm', fmts = {};
  function fmt(tz) {
    if (!fmts[tz]) {
      try {
        fmts[tz] = new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
          hour: 'numeric', minute: 'numeric', second: 'numeric'});
      } catch (e) { fmts[tz] = tz === TZ ? null : fmt(TZ); }
    }
    return fmts[tz];
  }
  /** Tidszonens förskjutning från UTC (ms) vid tidpunkten t. */
  function offset(tz, t) {
    var f = fmt(tz);
    if (!f) return 0;
    var p = {};
    f.formatToParts(new Date(t)).forEach(function (x) { p[x.type] = +x.value; });
    return Date.UTC(p.year, p.month - 1, p.day, p.hour === 24 ? 0 : p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000;
  }
  /** En klocktid i tidszonen tz som millisekunder (som skriptets zoned med Utilities.parseDate). */
  function zoned(y, mo, d, h, mi, s, tz) {
    var guess = Date.UTC(y, mo - 1, d, h, mi, s), o1 = offset(tz, guess), o2 = offset(tz, guess - o1);
    return guess - o2;
  }
  function name(src) {
    var m = /(?:^|\n)X-WR-CALNAME[^:\n]*:([^\r\n]*)/.exec(String(src).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, ''));
    return m ? m[1].replace(/\\([,;\\:])/g, '$1').trim() : '';
  }
  return {
    events: function (src, from, to) { return Ics.events(src, from, to, TZ, zoned); },
    name: name,
    zoned: zoned
  };
})();
