/*
 * O.R.T.I. Office (bara jobbets TV): kärnan som de andra Office-delarna bygger på.
 *
 *   inställningar  Ett objekt i Prefs ('office'), med standardvärden här. Allt går att slå av och på var för sig
 *                  (mod.*). Ändras från mobilen (O.R.T.I. Connect, koppla.js → Office.set) eller på TV:n (Hemskärm).
 *   tid            Stockholmstid (Europe/Stockholm) med sommar- och vintertid, oberoende av stickans tidszon när
 *                  webbläsaren kan (Intl); annars stickans egen tid.
 *   händelser      Office.on / Office.emit: 'mode', 'settings', 'tasks', 'focus', 'priority', 'system'. Delarna pratar
 *                  med varandra här, inte direkt. Samma form som en framtida O.R.T.I. Core (Mac minin) kan ta över:
 *                  Office.transport (av i dag) får då skicka och ta emot samma händelser.
 *   integritet     Office.privacy(): känsliga rubriker och detaljer döljs, rösten säger bara det allmänna.
 *   röstspärr      Office.allowVoice(typ): avgör om ett automatiskt meddelande får sägas i läget just nu.
 *
 * Bara riktiga värden: det som saknas visas som saknat. ES5.
 */
var Office = (function () {
  'use strict';

  var TZ = 'Europe/Stockholm';
  var MODES = ['morning', 'command', 'lunch', 'focus', 'eod', 'off', 'std'];
  var MODE_NAME = {morning: 'Morning Briefing', command: 'Command Mode', lunch: 'Lunch Mode', focus: 'Deep Focus', eod: 'End of Day', off: 'Off Duty', std: 'Standardläge'};
  // Röstmeddelandenas typer (orti.js skickar typen med): vilka som får höras i varje läge.
  var KINDS = ['remind', 'brief', 'system', 'focus', 'greet', 'match', 'traffic', 'weather', 'update', 'mode'];
  var KIND_NAME = {remind: 'Mötespåminnelser', brief: 'Sammanfattningar', system: 'Systemnotiser', focus: 'Fokus klar',
    greet: 'Hälsningar', match: 'Barça', traffic: 'Trafik', weather: 'Väder', update: 'Uppdateringar', mode: 'Lägesbyten'};
  var WORK = {remind: 1, brief: 1, system: 1, focus: 1, mode: 1};   // arbetsrelaterat: pausas i Lunch Mode

  var DEFAULTS = {
    v: 6,
    on: true,                          // O.R.T.I. Office över huvud taget (av: allt som förut)
    mod: {agenda: true, mission: true, viz: true, briefings: true, system: true, perf: true, rotate: true, modes: true,
      reminders: true, privacy: false, arshjul: true, arenden: true},
    day: {start: '07:00', end: '16:00', days: [1, 2, 3, 4, 5]},
    // Schemat: [läge, från, till]; byDay['5'] ersätter för fredagar osv. Efter sista passet: afterEnd.
    sched: {def: [['morning', '07:00', '09:00'], ['command', '09:00', '12:00'], ['lunch', '12:00', '13:00'],
      ['command', '13:00', '15:00'], ['eod', '15:00', '16:00']], byDay: {}},
    afterEnd: 'std',
    // Off Duty (lagen.js): utanför arbetstiden och på lediga dagar. Command Center är skärmsläckaren även då, och möten
    // och uppgifter är anonyma (privacy()). Av: standardläget som förut.
    offDuty: true,
    // Kodlåset i Off Duty (kodlas.js): koden väljs i O.R.T.I. Connect; upplåst tills TV:n stått orörd idle minuter.
    lock: {on: true, idle: 5},
    remind: [10, 5],                   // minuter före mötet (15, 10, 5, 1 går att välja)
    brief: {morning: {on: true, at: '08:15'}, lunch: {on: true, at: '12:05'}, eod: {on: true, at: '15:30'}},
    voice: {auto: true, quiet: [], types: {remind: true, brief: true, system: true, focus: true, greet: true, match: true,
      traffic: true, weather: true, update: true, mode: false}, lunchImportant: true},
    focus: {def: 25},
    // Command Center (kommando.js): vad som står på skärmsläckarens nio platser, p1 uppe till vänster … p9 nere till höger.
    cmd: {slots: {p1: 'chip', p2: 'gauges', p3: 'clock', p4: 'agenda', p5: 'temp', p6: 'wifi', p7: 'week', p8: 'traffic', p9: 'tasks'}},
    rotate: {secs: 20, pause: true, anim: 'fade', time: {},   // time: egen visningstid per panel (sekunder)
      // Systemstatus syns bara på fråga (OfficeView.show) och Prestanda ligger i ringarna (holo4.js); båda kan läggas på en plats.
      slots: {ltop: ['agenda', 'arshjul'], lmid: ['mission', 'arenden'], lbot: [], rtop: ['atmos', 'barca'], rmid: [], rbot: ['traffic'], cbot: ['spotify']}},
    sys: {target: (window.CONFIG && /^https:\/\//.test(CONFIG.relay || '') ? CONFIG.relay : 'https://ntfy.sh/') + 'v1/health', every: 60}   // reläets hälsosida
  };

  // MARK: - Hjälp

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isObj(o) { return o && typeof o === 'object' && !(o instanceof Array); }
  /** Standardvärdena med det sparade ovanpå, så att en ny inställning alltid har ett värde. */
  function merge(base, over) {
    if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
    var out = {}, k;
    for (k in base) if (base.hasOwnProperty(k)) out[k] = merge(base[k], over[k]);
    for (k in over) if (over.hasOwnProperty(k) && !base.hasOwnProperty(k)) out[k] = over[k];
    return out;
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(s) {   // '07:30' → minuter efter midnatt, NaN om fel
    var m = /^(\d{1,2}):(\d\d)$/.exec(String(s || ''));
    return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : NaN;
  }

  // MARK: - Inställningar

  var S = merge(clone(DEFAULTS), (typeof Prefs !== 'undefined' && Prefs.office ? Prefs.office() : null) || {});
  // v2 (2026-11-30): Systemstatus och Prestanda lämnar sina platser, om de står kvar som förut.
  if (!(S.v >= 2)) {
    var sl = S.rotate && S.rotate.slots;
    if (sl && sl.lbot && sl.lbot.join() === 'system') sl.lbot = [];
    if (sl && sl.rmid && sl.rmid.join() === 'perf') sl.rmid = [];
    S.v = 2;
  }
  // v3 (2026-11-30): tre rutor till höger – Spotify i mitten (bara medan musik spelas), trafiken längst ner.
  if (!(S.v >= 3)) {
    var s3 = S.rotate && S.rotate.slots;
    if (s3 && s3.rbot && s3.rbot.indexOf('spotify') >= 0 && !(s3.rmid && s3.rmid.length)) {
      s3.rmid = ['spotify'];
      s3.rbot = s3.rbot.filter(function (x) { return x !== 'spotify'; });
    }
    S.v = 3;
  }
  // v4 (2026-12-02): HUL:s årshjul roterar med agendan och HUL-ärendena med Mission Control (arshjul.js), om platserna
  // står som förut.
  if (!(S.v >= 4)) {
    var s4 = S.rotate && S.rotate.slots;
    if (s4 && s4.ltop && s4.ltop.join() === 'agenda') s4.ltop = ['agenda', 'arshjul'];
    if (s4 && s4.lmid && s4.lmid.join() === 'mission') s4.lmid = ['mission', 'arenden'];
    S.v = 4;
  }
  // v5 (2026-12-02): Spotify mitt nere över Favoriter (cbot) i stället för till höger, om den stod i mitten till höger.
  if (!(S.v >= 5)) {
    var s5 = S.rotate && S.rotate.slots;
    if (s5) {
      if (s5.rmid && s5.rmid.join() === 'spotify') s5.rmid = [];
      for (var k5 in s5) if (s5.hasOwnProperty(k5) && k5 !== 'cbot' && s5[k5] && s5[k5].indexOf('spotify') >= 0 && s5.cbot && s5.cbot.indexOf('spotify') >= 0)
        s5[k5] = s5[k5].filter(function (x) { return x !== 'spotify'; });
    }
    S.v = 5;
  }
  // v6 (2026-12-02): Mötesbelastningen ingår i Agenda :: Idag på skärmsläckaren; dess plats får Agenda :: Veckan.
  if (!(S.v >= 6)) {
    var c6 = S.cmd && S.cmd.slots;
    if (c6) for (var k6 in c6) if (c6.hasOwnProperty(k6) && c6[k6] === 'load') c6[k6] = 'week';
    S.v = 6;
  }

  function save() {
    if (typeof Prefs !== 'undefined') Prefs.set('office', S);
    emit('settings', S);
  }

  function getPath(path) {
    var p = String(path).split('.'), o = S;
    for (var i = 0; i < p.length; i++) { if (o === undefined || o === null) return undefined; o = o[p[i]]; }
    return o;
  }

  /** Kontrollerar ett värde från mobilen mot standardvärdets typ, så att inget konstigt kan sparas. */
  function valid(path, value) {
    var def = getPathIn(DEFAULTS, path);
    if (/^(sched\.byDay\.[1-7]|sched\.def)$/.test(path)) return schedOk(value);
    if (path === 'sched.byDay') return isObj(value);
    if (/^rotate\.slots\.(ltop|lmid|lbot|rtop|rmid|rbot|cbot)$/.test(path)) return slotOk(value);
    if (path === 'rotate.slots') {
      if (!isObj(value)) return false;
      for (var sk in value) if (value.hasOwnProperty(sk) && (!/^(ltop|lmid|lbot|rtop|rmid|rbot|cbot)$/.test(sk) || !slotOk(value[sk]))) return false;
      return true;
    }
    if (path === 'cmd.slots') {   // alla nio platser på en gång; samma ruta får bara stå på en plats
      if (!isObj(value)) return false;
      var seen = {}, CM = ['chip', 'gauges', 'clock', 'agenda', 'temp', 'wifi', 'week', 'traffic', 'tasks', 'arshjul', 'arenden', 'spotify', 'barca'];
      for (var ck in value) {
        if (!value.hasOwnProperty(ck)) continue;
        if (!/^p[1-9]$/.test(ck) || typeof value[ck] !== 'string' || (value[ck] && CM.indexOf(value[ck]) < 0) || (value[ck] && seen[value[ck]])) return false;
        seen[value[ck]] = 1;
      }
      return true;
    }
    if (path === 'remind') return value instanceof Array && value.length <= 4 && value.every(function (n) { return [15, 10, 5, 1].indexOf(n) >= 0; });
    if (path === 'day.days') return value instanceof Array && value.every(function (n) { return n >= 0 && n <= 6; });
    if (path === 'voice.quiet') return value instanceof Array && value.length <= 4 && value.every(function (q) { return /^\d\d:\d\d-\d\d:\d\d$/.test(q); });
    if (path === 'sys.target') return typeof value === 'string' && /^https:\/\/[^\s"'<>]{4,200}$/.test(value);
    if (/^(day\.(start|end)|brief\.\w+\.at)$/.test(path)) return !isNaN(hhmm(value));
    if (path === 'afterEnd') return value === 'std' || value === 'eod';
    if (path === 'rotate.anim') return value === 'fade' || value === 'slide' || value === 'none';
    if (/^rotate\.time\.(agenda|mission|system|perf|atmos|barca|traffic|spotify|arshjul|arenden)$/.test(path)) return value === 0 || (typeof value === 'number' && value >= 5 && value <= 600);
    if (path === 'rotate.secs') return typeof value === 'number' && value >= 5 && value <= 600;
    if (path === 'lock.idle') return typeof value === 'number' && value >= 1 && value <= 60 && value === Math.round(value);
    if (path === 'focus.def') return typeof value === 'number' && value >= 5 && value <= 240;
    if (path === 'sys.every') return typeof value === 'number' && value >= 15 && value <= 900;
    if (def === undefined) return false;
    return typeof def === typeof value && !isObj(value);
  }
  function getPathIn(o, path) {
    var p = String(path).split('.');
    for (var i = 0; i < p.length; i++) { if (o === undefined || o === null) return undefined; o = o[p[i]]; }
    return o;
  }
  var PANELS = ['agenda', 'mission', 'system', 'perf', 'atmos', 'barca', 'traffic', 'spotify', 'arshjul', 'arenden'];
  function slotOk(l) {
    if (!(l instanceof Array) || l.length > 7) return false;
    for (var i = 0; i < l.length; i++) if (PANELS.indexOf(l[i]) < 0) return false;
    return true;
  }
  function schedOk(list) {
    if (!(list instanceof Array) || list.length > 12) return false;
    for (var i = 0; i < list.length; i++) {
      var x = list[i];
      if (!(x instanceof Array) || MODES.indexOf(x[0]) < 0 || x[0] === 'focus' || isNaN(hhmm(x[1])) || isNaN(hhmm(x[2]))) return false;
    }
    return true;
  }

  function set(path, value) {
    if (!valid(path, value)) return false;
    var p = String(path).split('.'), o = S;
    for (var i = 0; i < p.length - 1; i++) { if (!isObj(o[p[i]])) o[p[i]] = {}; o = o[p[i]]; }
    o[p[p.length - 1]] = value;
    save();
    return true;
  }

  // MARK: - Händelser

  var subs = {};
  function on(ev, fn) { (subs[ev] = subs[ev] || []).push(fn); }
  function emit(ev, data) {
    var l = subs[ev] || [];
    for (var i = 0; i < l.length; i++) { try { l[i](data); } catch (e) { if (window.console) console.error('Office ' + ev, e); } }
    if (transport && transport.send) { try { transport.send(ev, data); } catch (e) {} }
  }
  var transport = null;   // O.R.T.I. Core senare: {send(ev, data)}; den anropar Office.receive(ev, data)

  // MARK: - Stockholmstid

  var fmt = null;
  try {
    fmt = new Intl.DateTimeFormat('sv-SE', {timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short'});
    if (!fmt.formatToParts) fmt = null;
  } catch (e) { fmt = null; }
  var WD = {'sön': 0, 'mån': 1, 'tis': 2, 'ons': 3, 'tors': 4, 'tor': 4, 'fre': 5, 'lör': 6};

  /** Tiden i Stockholm: {y, mo, d, h, mi, s, wd (0 = söndag), min (minuter efter midnatt), ms, ymd}. */
  function now(at) {
    var ms = at || Date.now(), d = new Date(ms), o = null;
    if (fmt) {
      try {
        var parts = fmt.formatToParts(d), x = {};
        for (var i = 0; i < parts.length; i++) x[parts[i].type] = parts[i].value;
        var wd = WD[String(x.weekday || '').replace('.', '').toLowerCase()];
        if (x.hour !== undefined && wd !== undefined) o = {y: +x.year, mo: +x.month, d: +x.day, h: +x.hour % 24, mi: +x.minute, s: +x.second, wd: wd};
      } catch (e) { o = null; }
    }
    if (!o) o = {y: d.getFullYear(), mo: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), mi: d.getMinutes(), s: d.getSeconds(), wd: d.getDay()};
    o.min = o.h * 60 + o.mi;
    o.ms = ms;
    o.ymd = o.y + '-' + two(o.mo) + '-' + two(o.d);
    return o;
  }

  function workday(t) { t = t || now(); return S.day.days.indexOf(t.wd) >= 0; }

  /** Arbetsdagens förlopp 0–1 (null utanför arbetsdagar), och minuter kvar. */
  function dayProgress(t) {
    t = t || now();
    if (!workday(t)) return null;
    var a = hhmm(S.day.start), b = hhmm(S.day.end);
    if (isNaN(a) || isNaN(b) || b <= a) return null;
    var f = (t.min + t.s / 60 - a) / (b - a);
    return {frac: Math.max(0, Math.min(1, f)), left: Math.max(0, b - t.min), started: t.min >= a, over: t.min >= b};
  }

  // MARK: - Integritet och röst

  /** Integritetsläget: valt för hand, eller Off Duty (utanför arbetstiden är möten och uppgifter anonyma). */
  function privacy() { return S.on && (S.mod.privacy === true || !!(window.Lagen && Lagen.current().mode === 'off')); }
  function mod(k) { return S.on && S.mod[k] !== false; }

  function inQuiet(t) {
    t = t || now();
    for (var i = 0; i < S.voice.quiet.length; i++) {
      var p = S.voice.quiet[i].split('-'), a = hhmm(p[0]), b = hhmm(p[1]);
      if (isNaN(a) || isNaN(b)) continue;
      if (a <= b ? t.min >= a && t.min < b : t.min >= a || t.min < b) return true;
    }
    return false;
  }

  /**
   * Får ett automatiskt röstmeddelande av typen kind sägas nu? Svar på frågor från mobilen går alltid igenom (de
   * frågar inte här). Lunch: bara det som är markerat viktigt (mötespåminnelser när lunchImportant). Deep Focus: bara
   * att fokusperioden är klar.
   */
  function allowVoice(kind) {
    if (!S.on) return true;   // Office av: som förut
    if (!S.voice.auto) return false;
    if (kind && S.voice.types[kind] === false) return false;
    if (kind === 'remind' && !mod('reminders')) return false;
    if (kind === 'brief' && !mod('briefings')) return false;
    if (inQuiet()) return kind === 'focus';
    var m = window.Lagen ? Lagen.current().mode : 'std';
    if (m === 'focus') return kind === 'focus';
    if (m === 'lunch' && kind !== 'focus' && WORK[kind] && !(kind === 'remind' && S.voice.lunchImportant)) return false;
    return true;
  }

  // MARK: - Ögonblicksbild till mobilen (kort: ntfy tar 4 kB per meddelande)

  function snapshot() {
    var cur = window.Lagen ? Lagen.current() : {mode: 'std', source: 'std'};
    var f = window.Fokus ? Fokus.state() : null;
    var nx = null;
    if (window.Kalender && Kalender.next) {
      var l = Kalender.next(4) || [], tn = Date.now();
      for (var i = 0; i < l.length; i++) if (!l[i].allDay && l[i].start > tn) { nx = {t: privacy() ? 'Möte' : String(l[i].title || '').slice(0, 60), s: l[i].start}; break; }
    }
    return {v: 1, mode: cur.mode, src: cur.source, manual: cur.manual || null, perm: !!cur.permanent, next: cur.next || null,
      focus: f, meet: nx, voice: {vol: typeof Prefs !== 'undefined' && Prefs.orti ? Prefs.orti('volume', 0.9) : null}, look: typeof Prefs !== 'undefined' && Prefs.look ? Prefs.look() : '', s: S,
      sys: window.OfficeSystem ? OfficeSystem.summary() : null, rem: window.Uppdrag ? Uppdrag.source() : null,
      lock: window.Kodlas ? Kodlas.state() : null, at: Date.now()};
  }

  return {
    MODES: MODES, MODE_NAME: MODE_NAME, KINDS: KINDS, KIND_NAME: KIND_NAME, DEFAULTS: DEFAULTS,
    on: on, emit: emit,
    get: function (path) { return path ? getPath(path) : S; },
    set: set,
    /** Allt tillbaka till standard (mobilen: Återställ). */
    reset: function () { S = clone(DEFAULTS); save(); },
    enabled: function () { return S.on !== false; },
    mod: mod,
    privacy: privacy,
    allowVoice: allowVoice,
    now: now,
    hhmm: hhmm,
    two: two,
    workday: workday,
    dayProgress: dayProgress,
    snapshot: snapshot,
    /** O.R.T.I. Core: en transport som får händelserna (send) och lämnar in andras (receive). Av i dag. */
    setTransport: function (t) { transport = t || null; },
    receive: function (ev, data) { emit(ev, data); }
  };
})();
