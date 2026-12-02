/**
 * Kalendern på jobbets TV – kalenderskriptet.
 *
 * Lämnar ut dina kalendrar och deras kommande händelser till kalenderrutan på jobbets TV (kontor/kalender.js):
 *  - jobbets Outlook-kalender, läst direkt från dess publicerade ICS-länk varje gång TV:n frågar, så rutan speglar
 *    Outlook inom några minuter (en Outlook-kalender som prenumereras i Google kan ligga timmar efter);
 *  - dina Google-kalendrar.
 * Skriptet körs som du, så kalendrarna kan vara helt privata: bara den som har webbappens adress kommer åt dem.
 * Håll adressen för dig själv (den sparas bara på TV:n, aldrig i repot). Detsamma gäller Outlook-länken: den sparas
 * bara i skriptets egenskaper, aldrig i den här filen.
 *
 * Så här (en gång):
 * 1. Logga in på script.google.com med Google-kontot som har kalendrarna → Nytt projekt.
 *    Ta bort det som står där och klistra in hela den här filen. Spara.
 * 2. Jobbkalendern: i Outlook på webben → Inställningar (kugghjulet) → Kalender → Delade kalendrar → Publicera en
 *    kalender: välj Kalender och "Kan visa alla detaljer" → Publicera. Kopiera ICS-länken (slutar på calendar.ics).
 *    I skriptet: Projektinställningar (kugghjulet till vänster) → Skriptegenskaper → Lägg till skriptegenskap:
 *    Egenskap JOBBKALENDER, Värde ICS-länken. Spara.
 *    (Fler Outlook-kalendrar: JOBBKALENDER_2, JOBBKALENDER_3 … Namnet i rutan: JOBBKALENDER_NAMN, annars "Jobbet".)
 * 3. Driftsätt → Ny driftsättning → kugghjulet → Webbapp. "Kör som": Jag. "Vem har åtkomst": Alla.
 *    Driftsätt och ge åtkomst till Kalender och externa anslutningar (Google varnar för att appen inte är verifierad:
 *    det är ditt eget skript, välj Avancerat → Gå till … ).
 * 4. Kopiera webbappens URL (slutar på /exec). På TV:n: Inställningar → Hemskärm → Kalenderlänk. Tryck på knappen
 *    Mobilen uppe till höger först, så kan du klistra in länken från mobilen.
 * 5. Under Inställningar → Hemskärm står nu en knapp per kalender. Jobbkalendern är på från början.
 *
 * Ändrar du skriptet senare: Driftsätt → Hantera driftsättningar → pennan → Version: Ny version, så behåller
 * länken samma adress. Skriptegenskaperna (Outlook-länken) ligger kvar när du klistrar in en ny version.
 *
 * Testa: kör funktionen test i redigeraren och titta i Körningsloggen.
 *
 * HUL:s årshjul (kontor/arshjul.js): med ?d=hul lämnar skriptet ut hul-arshjul-tv.json från din Google Drive (den
 * nyaste filen med det namnet, i mappen Claude), och ändringar från O.R.T.I. Connect (genom TV:n) sparas i samma fil
 * (doPost). Filen är originalet: årshjulet i Claude läser och sparar också där. Skriptet rör bara den filen; äldre
 * kopior med samma namn läggs i papperskorgen när något sparas.
 * Första gången efter den här versionen: Driftsätt → Hantera driftsättningar → pennan → Version: Ny version, och
 * godkänn åtkomsten till Drive. Länken är densamma.
 * Testa: kör funktionen testHul.
 */
var DAYS = 14;        // så här många dagar framåt
var MAX = 300;        // högst så många händelser i svaret
var OUTLOOK_COLOR = '#0F6CBD';

function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.d === 'hul') return out(hulRead());
    return out(list());
  } catch (err) {
    return out({error: String(err && err.message || err)});
  }
}

/** Kör i redigeraren för att se vad TV:n får. */
function test() {
  var r = list();
  Logger.log(r.calendars.length + ' kalendrar, ' + r.events.length + ' händelser' + (r.errors.length ? ', fel: ' + r.errors.join('; ') : ''));
  for (var i = 0; i < r.calendars.length; i++) Logger.log('  ' + r.calendars[i].name + (r.calendars[i].on ? ' (på från början)' : ''));
  for (var j = 0; j < r.events.length && j < 15; j++) {
    var ev = r.events[j];
    Logger.log('  ' + (ev.allDay ? ev.from + ' heldag' : Utilities.formatDate(new Date(ev.start), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm')) + '  ' + ev.title);
  }
}

// MARK: - HUL:s årshjul (kontor/arshjul.js och O.R.T.I. Connect)

var HUL_FIL = 'hul-arshjul-tv.json';
var HUL_STATUS = ['', 'Ej påbörjad', 'Pågår', 'Klar'];

/** Den nyaste filen med namnet (originalet) och de äldre (kopior som kan tas bort). */
function hulFiles() {
  var it = DriveApp.getFilesByName(HUL_FIL), all = [];
  while (it.hasNext()) { var x = it.next(); if (!x.isTrashed()) all.push(x); }
  all.sort(function (a, b) { return b.getLastUpdated() - a.getLastUpdated(); });
  return {file: all[0] || null, older: all.slice(1)};
}

function hulRead() {
  var r = hulFiles();
  if (!r.file) return {error: 'hittar inte ' + HUL_FIL + ' i Drive'};
  return {ok: true, hul: JSON.parse(r.file.getBlob().getDataAsString('UTF-8'))};
}

/** En eller flera ändringar från TV:n (som fått dem från mobilen): {d: 'hul', ops: [...]}. Svaret är hela filen. */
function doPost(e) {
  try {
    var b = JSON.parse(e && e.postData && e.postData.contents || '{}');
    if (b.d !== 'hul') return out({error: 'okänd begäran'});
    return out(hulWrite(b.ops));
  } catch (err) {
    return out({error: String(err && err.message || err)});
  }
}

function hulWrite(ops) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var r = hulFiles();
    if (!r.file) return {error: 'hittar inte ' + HUL_FIL + ' i Drive'};
    var doc = JSON.parse(r.file.getBlob().getDataAsString('UTF-8'));
    var res = hulApply(doc, ops, new Date());
    if (res.error) return res;
    r.file.setContent(JSON.stringify(doc));
    for (var i = 0; i < r.older.length; i++) { try { r.older[i].setTrashed(true); } catch (e2) {} }
    return {ok: true, hul: doc, done: res.done};
  } finally {
    lock.releaseLock();
  }
}

/**
 * Ändringarna, kontrollerade fält för fält (samma regler som årshjulet i Claude):
 *   {op: 'set', kind: 'arende' | 'act', item: {...}}  ny (utan id) eller ändrad
 *   {op: 'del', kind: 'arende' | 'act', id: '...'}
 * Allt eller inget: ett fel och filen lämnas som den var. Räknar upp rev.
 */
function hulApply(doc, ops, now) {
  if (!doc || doc.v !== 2) return {error: 'filen har fel format'};
  if (!Array.isArray(ops) || !ops.length || ops.length > 20) return {error: 'inga ändringar'};
  var acts = (doc.acts || []).slice(), ars = (doc.arenden || []).slice(), rings = {}, done = [], i, j;
  for (i = 0; i < (doc.rings || []).length; i++) rings[doc.rings[i].id] = 1;
  function str(v, n) { return String(v === undefined || v === null ? '' : v).replace(/\r\n?/g, '\n').trim().slice(0, n); }
  function day(v) { v = str(v, 10); return /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v + 'T00:00:00Z')) ? v : ''; }
  function num(v) { v = Math.floor(+v || 0); return v < 0 ? 0 : v > 99 ? 99 : v; }
  function find(l, id) { for (var k = 0; k < l.length; k++) if (l[k].id === id) return k; return -1; }
  function newId() { return 'x' + now.getTime().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  for (i = 0; i < ops.length; i++) {
    var o = ops[i] || {}, kind = o.kind, l = kind === 'act' ? acts : kind === 'arende' ? ars : null;
    if (!l) return {error: 'okänd sorts ändring'};
    if (o.op === 'del') {
      j = find(l, str(o.id, 60));
      if (j < 0) return {error: 'finns inte längre'};
      l.splice(j, 1);
      done.push('del');
      continue;
    }
    if (o.op !== 'set' || !o.item) return {error: 'okänd ändring'};
    var x = o.item, id = str(x.id, 60), at = id ? find(l, id) : -1, it;
    if (id && at < 0) return {error: 'finns inte längre'};
    if (kind === 'act') {
      it = {id: id || newId(), ring: str(x.ring, 20), from: day(x.from), to: day(x.to), title: str(x.title, 80),
        label: str(x.label, 22), note: str(x.note, 600), status: x.status === 'fast' ? 'fast' : 'forslag'};
      if (!rings[it.ring]) return {error: 'okänt område'};
      if (!it.title) return {error: 'aktiviteten saknar namn'};
      if (!it.from) return {error: 'startdatum saknas'};
      if (!it.to) it.to = it.from;
      if (it.to < it.from) return {error: 'slutdatum före startdatum'};
      if (it.to.slice(0, 4) !== it.from.slice(0, 4)) return {error: 'en aktivitet kan inte gå över årsskiftet'};
      if (!it.label) it.label = it.title.slice(0, 22);
    } else {
      var p = Math.floor(+x.prio || 0);
      it = {id: id, code: str(x.code, 20), title: str(x.title, 140), desc: str(x.desc, 2000), owner: str(x.owner, 40),
        status: HUL_STATUS.indexOf(x.status) >= 0 ? x.status : '', total: num(x.total), done: num(x.done),
        reg: day(x.reg), prio: p >= 1 && p <= 4 ? p : null, dl: day(x.dl)};
      if (!/^[0-9A-Za-zÅÄÖåäö._-]{1,20}$/.test(it.code)) return {error: 'ärende-id saknas eller har konstiga tecken'};
      if (!it.title) return {error: 'ärendet saknar rubrik'};
      if (it.done > it.total) return {error: 'fler klara delmoment än totalt'};
      for (j = 0; j < ars.length; j++) if (ars[j].code === it.code && ars[j].id !== id) return {error: it.code + ' finns redan'};
      if (!it.id) it.id = it.code;
      if (!id && find(ars, it.id) >= 0) it.id = newId();
    }
    if (at >= 0) l[at] = it; else l.push(it);
    done.push(it.id);
  }
  doc.acts = acts;
  doc.arenden = ars;
  doc.rev = (+doc.rev || 0) + 1;
  doc.at = now.toISOString();
  doc.by = 'tv';
  return {ok: true, done: done};
}

/** Kör i redigeraren för att se vad årshjulet på TV:n får. */
function testHul() {
  var r = hulRead();
  if (r.error) { Logger.log(r.error); return; }
  Logger.log('Version ' + r.hul.rev + ' (' + r.hul.at + '): ' + (r.hul.acts || []).length + ' aktiviteter, ' + (r.hul.arenden || []).length + ' ärenden');
}

/** Jobbkalendrarna först (Outlook), sedan alla Google-kalendrar du äger eller prenumererar på; händelser från i dag
 * och DAYS dagar framåt. */
function list() {
  var start = new Date(), end = new Date();
  start.setHours(0, 0, 0, 0);
  end.setTime(start.getTime() + DAYS * 86400000);
  var calendars = [], events = [], errors = [], tz = Session.getScriptTimeZone();
  outlook(start.getTime(), end.getTime(), tz, calendars, events, errors);

  var cals = CalendarApp.getAllCalendars();
  for (var i = 0; i < cals.length; i++) {
    var c = cals[i], id = c.getId();
    if (c.isHidden && c.isHidden()) continue;
    calendars.push({id: id, name: c.getName(), color: c.getColor(), primary: !!(c.isMyPrimaryCalendar && c.isMyPrimaryCalendar())});
    var evs = [];
    try { evs = c.getEvents(start, end); } catch (x) {}
    for (var j = 0; j < evs.length; j++) {
      var ev = evs[j], all = ev.isAllDayEvent();
      var o = {
        cal: id,
        title: ev.getTitle() || '(Ingen titel)',
        start: (all ? ev.getAllDayStartDate() : ev.getStartTime()).getTime(),
        end: (all ? ev.getAllDayEndDate() : ev.getEndTime()).getTime(),
        allDay: all,
        where: ev.getLocation() || ''
      };
      // Heldagar också som datum ("2026-12-01"), så att TV:n visar rätt dag oavsett skriptets tidszon.
      if (all) {
        o.from = Utilities.formatDate(ev.getAllDayStartDate(), tz, 'yyyy-MM-dd');
        o.to = Utilities.formatDate(ev.getAllDayEndDate(), tz, 'yyyy-MM-dd');
      }
      events.push(o);
    }
  }
  events.sort(function (a, b) { return a.start - b.start; });
  if (events.length > MAX) events.length = MAX;
  return {ok: true, calendars: calendars, events: events, errors: errors, time: Date.now()};
}

/** Outlook-kalendrarna i skriptegenskaperna JOBBKALENDER, JOBBKALENDER_2 …: hämtas och läses direkt (ICS). */
function outlook(from, to, tz, calendars, events, errors) {
  var props = PropertiesService.getScriptProperties();
  for (var n = 1; n <= 5; n++) {
    var key = n === 1 ? 'JOBBKALENDER' : 'JOBBKALENDER_' + n;
    var url = String(props.getProperty(key) || '').trim();
    if (!url) continue;
    var name = String(props.getProperty(key + '_NAMN') || '').trim() || (n === 1 ? 'Jobbet' : 'Jobbet ' + n);
    var id = 'outlook:' + n;
    calendars.push({id: id, name: name, color: OUTLOOK_COLOR, primary: false, on: true, outlook: true});
    try {
      var res = UrlFetchApp.fetch(url.replace(/^webcals?:\/\//i, 'https://'), {muteHttpExceptions: true, followRedirects: true});
      var code = res.getResponseCode();
      if (code !== 200) throw new Error('Outlook svarade HTTP ' + code + (code === 404 ? ' (är kalendern fortfarande publicerad?)' : ''));
      var text = res.getContentText('UTF-8');
      if (text.indexOf('BEGIN:VCALENDAR') < 0) throw new Error('länken gav ingen kalender');
      var evs = Ics.events(text, from, to, tz, zoned);
      for (var i = 0; i < evs.length; i++) { evs[i].cal = id; events.push(evs[i]); }
    } catch (x) {
      errors.push(name + ': ' + (x && x.message || x));
    }
  }
}

/** En klocktid i tidszonen tz som millisekunder. */
function zoned(y, mo, d, h, mi, s, tz) {
  function p(n) { return (n < 10 ? '0' : '') + n; }
  return Utilities.parseDate(y + '-' + p(mo) + '-' + p(d) + ' ' + p(h) + ':' + p(mi) + ':' + p(s), tz, 'yyyy-MM-dd HH:mm:ss').getTime();
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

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
