/*
 * O.R.T.I. Office: de muntliga sammanfattningarna (bara jobbets TV), byggda ur riktiga data:
 *
 *   morning   möten i dag, prioriterade uppgifter, när första mötet börjar
 *   lunch     möten och uppgifter som är klara under förmiddagen, det som väntar efter lunch
 *   eod       slutförda uppgifter i dag, det som återstår, morgondagens möten
 *
 * Varje typ har en tid och kan slås av (Office brief.*; mobilen: Schemaläggning). Sägs en gång per arbetsdag, inom en
 * halvtimme efter tiden, när startsidan syns och O.R.T.I. får tala (Office.allowVoice('brief')). Har O.R.T.I. hälsat
 * nyss (ankomsten) hoppas morgonens över, så att samma sak inte sägs två gånger. Saknas en källa sägs den delen inte.
 * Integritetsläget: bara antal och tider, inga rubriker. ES5.
 */
var Briefing = (function () {
  'use strict';

  var STORE = 'fmtv.office.brief', TYPES = ['morning', 'lunch', 'eod'];
  var done = {};
  try { done = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { done = {}; }
  function mark(type, ymd) { done[type] = ymd; try { localStorage.setItem(STORE, JSON.stringify(done)); } catch (e) {} }

  var WORDS = ['inga', 'ett', 'två', 'tre', 'fyra', 'fem', 'sex', 'sju', 'åtta', 'nio', 'tio', 'elva', 'tolv'];
  function num(n, one, many, en) {
    var w = n < WORDS.length ? WORDS[n] : String(n);
    if (n === 1 && en === 'en') w = 'en';
    return w + ' ' + (n === 1 ? one : many);
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function clock(ms) { var d = new Date(ms); return d.getHours() + (d.getMinutes() ? ':' + two(d.getMinutes()) : ''); }

  function meetings(off) {
    var l = window.Kalender && Kalender.day ? Kalender.day(off) : null;
    if (l === null) return null;
    var out = [];
    for (var i = 0; i < l.length; i++) if (!l[i].cancelled && !l[i].allDay) out.push(l[i]);
    return out;
  }

  function text(type) {
    var t = Date.now(), parts = [], m = meetings(0), s = window.Uppdrag ? Uppdrag.stats() : null, i;
    if (type === 'morning') {
      var left = [], first = null;
      if (m) for (i = 0; i < m.length; i++) if (m[i].end > t) { left.push(m[i]); if (!first && m[i].start > t) first = m[i]; }
      var a = [];
      if (m) a.push(left.length ? num(left.length, 'möte', 'möten', 'ett') : 'inga möten');
      if (s && s.prio) a.push(num(s.prio, 'prioriterad arbetsuppgift', 'prioriterade arbetsuppgifter', 'en'));
      parts.push('God morgon.');
      if (a.length) parts.push('Du har ' + a.join(' och ') + ' i dag.');
      if (first) parts.push('Ditt första möte börjar klockan ' + clock(first.start) + '.');
      if (s && s.late) parts.push(num(s.late, 'uppgift är försenad', 'uppgifter är försenade', 'en').replace(/^./, function (c) { return c.toUpperCase(); }) + '.');
    } else if (type === 'lunch') {
      var dm = 0, after = 0;
      if (m) for (i = 0; i < m.length; i++) { if (m[i].end <= t) dm++; else after++; }
      var b = [];
      if (m) b.push('genomfört ' + num(dm, 'möte', 'möten', 'ett'));
      if (s) b.push('slutfört ' + num(s.doneToday, 'arbetsuppgift', 'arbetsuppgifter', 'en'));
      if (b.length) parts.push('Du har ' + b.join(' och ') + ' under förmiddagen.');
      if (m && after) parts.push('Efter lunch väntar ' + num(after, 'möte', 'möten', 'ett') + '.');
    } else if (type === 'eod') {
      parts.push('Arbetsdagen närmar sig sitt slut.');
      if (s) parts.push('Du har slutfört ' + num(s.doneToday, 'arbetsuppgift', 'arbetsuppgifter', 'en') + ' i dag' + (s.left ? ', och ' + num(s.left, 'återstår', 'återstår', 'en') : '') + '.');
      var tm = meetings(1);
      if (tm) parts.push(tm.length ? 'I morgon har du ' + num(tm.length, 'planerat möte', 'planerade möten', 'ett') + ', det första klockan ' + clock(tm[0].start) + '.' : 'I morgon har du inga möten i kalendern.');
    }
    // Bara hälsningen (inga data): inget att säga.
    return parts.length > (type === 'morning' || type === 'eod' ? 1 : 0) ? parts.join(' ') : '';
  }

  function check() {
    if (!window.Office || !Office.enabled() || !Office.mod('briefings') || document.hidden) return;
    var t = Office.now();
    if (!Office.workday(t)) return;
    for (var i = 0; i < TYPES.length; i++) {
      var type = TYPES[i], cfg = (Office.get('brief') || {})[type];
      if (!cfg || cfg.on === false || done[type] === t.ymd) continue;
      var at = Office.hhmm(cfg.at);
      if (isNaN(at) || t.min < at || t.min >= at + 30) continue;
      if (type === 'morning' && window.Orti && Orti.since && Math.min(Orti.since('greet'), Orti.since('arrived')) < 20 * 60000) { mark(type, t.ymd); continue; }
      var s = text(type);
      if (!s) { mark(type, t.ymd); continue; }
      if (window.Orti && Orti.notify && Orti.notify(s, {kind: 'brief', key: 'brief-' + type + '-' + t.ymd, gap: 12 * 3600000, prio: 4})) mark(type, t.ymd);
    }
  }

  setInterval(check, 30000);
  setTimeout(check, 20000);

  return {
    text: text,
    check: check,
    /** Säger en sammanfattning nu (mobilen: Testa), utan att den räknas som dagens. */
    sayNow: function (type) { var s = text(type); if (s && window.Orti && Orti.say) Orti.say(s); return s; }
  };
})();
