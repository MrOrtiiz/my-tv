/*
 * O.R.T.I. Office Control (O.R.T.I. Connect, fliken O.R.T.I.): styr O.R.T.I. Office på jobbets TV (kontor/office.js).
 * Laddas bara när den valda TV:n är i gruppen KONTOR och har Office (connect.js, OfficeHook); hemma och hos kompisen
 * körs den här filen aldrig.
 *
 * Allt går via den vanliga fjärrkanalen (ntfy, koppla.js på TV:n): {t:'office', a: get|set|mode|focus|orti|test|brief|
 * reset}. TV:n svarar med sitt läge ({t:'office', s}) och uppdragen ({t:'otasks'}, i delar), och
 * skickar själv när något ändras där (schemat byter läge, fokus tar slut). Mobilen visar bara det TV:n har svarat.
 *
 * Sektioner: Dashboard, Arbetslägen, Deep Focus, Arbetsuppgifter (från Påminnelser, bara läsning; med Genvägen som
 * skickar dem), Årshjul · HUL (ärenden, aktiviteter och filtret på TV:n; {t:'hul'}, se kontor/arshjul.js), Moduler,
 * Schemaläggning, Röst, Paneler, System.
 */
var OfficeControl = (function () {
  'use strict';

  var C = null, box = null, dev = null, st = null, tasks = [], parts = {}, note = '', asked = 0, open = {dash: true};
  var MODES = [['auto', 'Automatiskt'], ['morning', 'Morning Briefing'], ['command', 'Command Mode'], ['lunch', 'Lunch Mode'],
    ['focus', 'Deep Focus'], ['eod', 'End of Day'], ['off', 'Off Duty'], ['std', 'Standardläge']];
  var MODE_NAME = {morning: 'Morning Briefing', command: 'Command Mode', lunch: 'Lunch Mode', focus: 'Deep Focus', eod: 'End of Day', off: 'Off Duty', std: 'Standardläge'};
  var MODS = [['agenda', 'Agenda'], ['mission', 'Mission Control'], ['viz', 'AI-ljudvisualisering'], ['briefings', 'Automatiska röstsammanfattningar'],
    ['system', 'Systemövervakning'], ['perf', 'Produktivitet'], ['rotate', 'Roterande informationspaneler'], ['modes', 'Automatiska arbetslägen'],
    ['reminders', 'Mötespåminnelser'], ['arshjul', 'HUL:s årshjul'], ['arenden', 'HUL-ärenden']];
  var KINDS = [['remind', 'Mötespåminnelser'], ['brief', 'Sammanfattningar'], ['system', 'Systemnotiser'], ['focus', 'Fokus klar'],
    ['greet', 'Hälsningar'], ['match', 'Barça'], ['traffic', 'Trafik'], ['weather', 'Väder'], ['update', 'Uppdateringar']];
  var PANELS = [['agenda', 'Agenda'], ['mission', 'Mission'], ['system', 'System'], ['perf', 'Prestanda'], ['atmos', 'Väder'], ['barca', 'Barça'], ['traffic', 'Trafik'], ['spotify', 'Spotify'], ['arshjul', 'Årshjul'], ['arenden', 'HUL-ärenden']];
  var SLOTS = [['ltop', 'Vänster övre'], ['lmid', 'Vänster mitten'], ['lbot', 'Vänster nedre'], ['rtop', 'Höger övre'], ['rmid', 'Höger mitten'], ['rbot', 'Höger nedre'], ['cbot', 'Mitten nere (över Favoriter)']];
  var DAYS = [[1, 'Mån'], [2, 'Tis'], [3, 'Ons'], [4, 'Tor'], [5, 'Fre'], [6, 'Lör'], [0, 'Sön']];

  function el(tag, cls, parent, text) { return C.el(tag, cls, parent, text); }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }

  function send(o) {
    if (!dev) return;
    o.t = 'office';
    C.Conn.send(dev, 'r', o, {nocache: true}).catch(function () {});
  }
  function set(k, v) { send({a: 'set', k: k, v: v}); }

  function sw(parent, label, on, fn, sub) {
    var r = el('div', 'row', parent), lab = el('div', 'lab', r, label);
    if (sub) el('span', 's', lab, sub);
    var b = el('button', 'switch' + (on ? ' on' : ''), r);
    b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', on ? 'true' : 'false'); b.setAttribute('aria-label', label);
    b.onclick = function () { b.classList.toggle('on'); fn(b.classList.contains('on')); };
    return r;
  }
  function sel(parent, label, list, cur, fn) {
    var r = el('div', 'row', parent);
    el('div', 'lab', r, label);
    var s = el('select', 'sel', r);
    list.forEach(function (x) { var o = el('option', '', s, x[1]); o.value = String(x[0]); if (String(x[0]) === String(cur)) o.selected = true; });
    s.onchange = function () { fn(s.value); };
    return s;
  }
  function time(parent, value, fn) {
    var i = el('input', 'inp otime', parent);
    i.type = 'time'; i.value = value || ''; i.step = 300;
    i.onchange = function () { if (/^\d\d:\d\d$/.test(i.value)) fn(i.value); };
    return i;
  }
  function section(id, title) {
    var d = el('details', 'panel sect ooff', box);
    d.open = !!open[id];
    d.ontoggle = function () { open[id] = d.open; };
    var s = el('summary', '', d);
    C.tag(s, title);
    return el('div', 'obody', d);
  }

  // MARK: - Ritar allt (ett svar från TV:n eller en ändring här)

  function draw() {
    if (!box) return;
    var a = document.activeElement;
    if (a && box.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'SELECT' || a.tagName === 'TEXTAREA')) return;   // inte mitt i en inmatning
    var y = window.scrollY;
    box.innerHTML = '';
    var head = el('div', 'ohead', box);
    el('div', 'otitle', head, 'O.R.T.I. Office Control');
    el('div', 'osub', head, dev ? dev.name : '');
    if (!st) {
      el('p', 'hint', box, asked ? 'Väntar på svar från TV:n…' : 'Hämtar läget från TV:n…');
      var rb = el('button', 'btn wide', box, 'Fråga TV:n igen'); rb.onclick = ask;
      return;
    }
    if (note) { var n = el('div', 'note good', box, note); n.style.marginBottom = '10px'; }
    var S = st.s;
    if (!S.on) {
      var off = el('section', 'panel', box);
      el('p', 'hint', off, 'O.R.T.I. Office är avstängt på TV:n. Startsidan är som förut.');
      var ob = el('button', 'btn pri wide', off, 'Slå på O.R.T.I. Office'); ob.onclick = function () { set('on', true); };
    }
    dash(S); modes(); focus(S); taskSection(); hulSection(); cmdSection(S); modules(S); schedule(S); lockSection(S); voice(S); rotation(S); system(S);
    window.scrollTo(0, y);
  }

  function dash(S) {
    var b = section('dash', 'Dashboard'), g = el('div', 'ogrid', b);
    function cell(k, v, cls) { var c = el('div', 'ocell' + (cls ? ' ' + cls : ''), g); el('div', 'ok', c, k); el('div', 'ov', c, v); return c; }
    cell('Arbetsläge', MODE_NAME[st.mode] + (st.src === 'manual' ? (st.perm ? ' · låst' : ' · manuellt') : st.src === 'focus' ? '' : st.src === 'schedule' ? ' · schema' : ''), 'm-' + st.mode);
    cell('Nästa automatiska', st.next ? MODE_NAME[st.next.mode] + ' ' + hm(st.next.at) : '–');
    var cs = C.Conn.devState(dev);
    cell('TV:n', {connected: 'Ansluten', connecting: 'Ansluter…', offline: 'Offline', reconnecting: 'Återansluter…', error: 'Svarar inte'}[cs] || cs, cs === 'connected' ? 'good' : 'bad');
    cell('Nästa möte', st.meet ? st.meet.t + ' ' + hm(st.meet.s) : 'Inget mer i dag');
    var f = st.focus;
    cell('Fokustimer', f ? (f.paused ? 'Pausad · ' : '') + Math.ceil(f.left / 60000) + ' min kvar' : 'Ingen');
    cell('System', st.sys ? {ok: 'Fungerar', warn: 'Försämrat', bad: 'Driftstörning', unk: 'Okänt'}[st.sys.lvl] : 'Okänt', st.sys ? 'l-' + st.sys.lvl : 'l-unk');
    var act = MODS.filter(function (m) { return S.mod[m[0]] !== false; }).map(function (m) { return m[1]; });
    el('div', 'hint oact', b, 'Aktiva moduler: ' + (act.length ? act.join(', ') : 'inga'));
    if (st.look && !/^v[45]$/.test(st.look)) el('div', 'note bad', b, 'Panelerna syns bara med utseendet Kontrollrum v4 eller v5 (TV:n har ' + st.look + '). Lägen, röst och fokus fungerar ändå.');
    sw(b, 'Integritetsläge', S.mod.privacy === true, function (v) { set('mod.privacy', v); }, 'Döljer rubriker och detaljer; rösten säger bara det allmänna. I Off Duty är det alltid på');
  }

  function modes() {
    var b = section('modes', 'Arbetslägen'), row = el('div', 'chips omodes', b), cur = st.src === 'manual' ? st.manual : st.src === 'focus' ? 'focus' : 'auto';
    var lock = !!st.perm;
    MODES.forEach(function (m) {
      var c = el('button', 'chip' + (cur === m[0] ? ' on' : ''), row, m[1]);
      c.onclick = function () { send({a: 'mode', m: m[0], perm: lock && m[0] !== 'auto' && m[0] !== 'focus'}); };
    });
    sw(b, 'Lås valt läge', lock, function (v) { lock = v; if (st.src === 'manual') send({a: 'mode', m: st.manual, perm: v}); },
      'Av: gäller till nästa schemabyte. På: tills du ändrar.');
  }

  function focus(S) {
    var b = section('focus', 'Deep Focus'), f = st.focus;
    if (f) {
      el('div', 'obig', b, (f.paused ? 'Pausad · ' : '') + Math.ceil(f.left / 60000) + ' min kvar');
      var r = el('div', 'btnrow', b);
      var p = el('button', 'btn', r, f.paused ? 'Återuppta' : 'Pausa');
      p.onclick = function () { send({a: 'focus', op: f.paused ? 'resume' : 'pause'}); };
      var s = el('button', 'btn danger', r, 'Avsluta'); s.onclick = function () { send({a: 'focus', op: 'stop'}); };
      return;
    }
    var c = el('div', 'chips', b);
    [15, 25, 30, 45, 60, 90].forEach(function (m) {
      var x = el('button', 'chip' + (m === S.focus.def ? ' on' : ''), c, m + ' min');
      x.onclick = function () { send({a: 'focus', op: 'start', min: m}); };
    });
    var fr = el('form', 'field', b); fr.style.marginTop = '10px';
    var i = el('input', '', fr); i.type = 'number'; i.min = 5; i.max = 240; i.placeholder = 'Egen tid i minuter'; i.inputMode = 'numeric';
    el('button', 'btn pri', fr, 'Starta');
    fr.onsubmit = function (e) { e.preventDefault(); var m = +i.value; if (m >= 5 && m <= 240) { send({a: 'focus', op: 'start', min: m}); i.value = ''; } else C.UI.toast('Mellan 5 och 240 minuter.', true); };
    sel(b, 'Standardlängd (TV:n och Arbetsläge → Deep Focus)', [[15, '15 min'], [25, '25 min'], [30, '30 min'], [45, '45 min'], [60, '60 min'], [90, '90 min']], S.focus.def,
      function (v) { set('focus.def', +v); });
  }

  // MARK: - Arbetsuppgifter (från Påminnelser, bara läsning)

  function taskSection() {
    var b = section('tasks', 'Arbetsuppgifter · Påminnelser');
    var src = st.rem || {};
    el('div', 'hint', b, src.at ? 'Från Påminnelser' + (src.list ? ' (' + src.list + ')' : '') + ', senast ' + new Date(src.at).toLocaleString('sv-SE', {weekday: 'short', hour: '2-digit', minute: '2-digit'}) + '. Ändra i Påminnelser; TV:n speglar listan.'
      : 'Inget har kommit från Påminnelser än. Gör Genvägen nedan på iPhonen.');
    var list = el('div', 'otasks', b);
    var LAB = {plan: 'Planerad', doing: 'Pågår', done: 'Klar'};
    if (src.at && !tasks.length) el('p', 'hint', list, 'Inga öppna påminnelser.');
    tasks.forEach(function (x) {
      var it = el('div', 'otask s-' + status(x), list), hd = el('div', 'otl', it);
      el('span', 'obar', hd);
      var nm = el('div', 'onm', hd, x[1]);
      if (x[2] === 1 || x[5]) nm.classList.add('prio');
      el('div', 'omt', hd, ({late: 'Försenad', soon: 'Snart'}[status(x)] || LAB[x[3]]) + (x[4] ? ' · ' + dueText(x[4]) : '') + (x[2] === 1 ? ' · Hög' : x[2] === 3 ? ' · Låg' : '') + (x[5] ? ' · Flaggad' : ''));
    });
    // Genvägen: adressen att kopiera och stegen
    var g = el('details', 'ohow', b);
    el('summary', '', g, 'Genvägen "O.R.T.I. uppdrag" på iPhonen');
    if (src.url) {
      var r = el('div', 'field', g); r.style.margin = '8px 0';
      var i = el('input', '', r); i.value = src.url; i.readOnly = true; i.setAttribute('aria-label', 'Adress till TV:n');
      var cp = el('button', 'btn', r, 'Kopiera');
      cp.onclick = function () {
        (navigator.clipboard ? navigator.clipboard.writeText(src.url) : Promise.reject()).then(function () { C.UI.toast('Adressen är kopierad.'); },
          function () { i.select(); C.UI.toast('Markera och kopiera adressen.'); });
      };
    }
    var ol = el('ol', 'osteps', g);
    ['Genvägar → + → Ny genväg, döp den till O.R.T.I. uppdrag.',
      'Hitta påminnelser: Lista är din jobblista. Lägg till filter: "Är slutförd" är inte sann. (Vill du räkna dagens klara: välj "Något av följande" och lägg till "Slutförandedatum är idag".)',
      'Upprepa med varje: lägg i den en Text med: Upprepa-objekt.Titel ¦ Förfallodatum (format ISO 8601) ¦ Prioritet ¦ Är flaggad ¦ Är slutförd ¦ Slutförandedatum (ISO 8601). Tecknet ¦ (eller |) mellan fälten.',
      'Efter Upprepa: Kombinera text (Upprepningsresultat) med Ny rad.',
      'Text: ORTI¦Jobb, ny rad, Kombinerad text (första raden är listans namn på TV:n).',
      'Hämta innehåll från URL: adressen ovan, Metod POST, Begärans innehåll Fil, Fil = Text.',
      'Automation → Wi-Fi → Imperial Command → Kör omedelbart → O.R.T.I. uppdrag. Lägg gärna till Tid på dagen (t.ex. 9, 11, 13 och 15) och kör den själv när du ändrat mycket.'
    ].forEach(function (t) { el('li', '', ol, t); });
    el('p', 'hint', g, 'Pågående: skriv #pågår i påminnelsens titel. Flaggad = dagens prioritering. Bara läsning: TV:n ändrar aldrig i Påminnelser.');
  }
  function status(x) {
    var t = Date.now();
    if (x[3] === 'done') return 'done';
    if (x[4] && x[4] < t) return 'late';
    if (x[4] && x[4] - t <= 4 * 3600000) return 'soon';
    return x[3] === 'doing' ? 'doing' : 'plan';
  }
  function dueText(ms) {
    var d = new Date(ms), n = new Date(), days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 86400000);
    return (days === 0 ? 'idag ' : days === 1 ? 'i morgon ' : days === -1 ? 'i går ' : d.getDate() + '/' + (d.getMonth() + 1) + ' ') + hm(ms);
  }

  // MARK: - Moduler, schema, röst, paneler, system

  function modules(S) {
    var b = section('mods', 'Moduler');
    sw(b, 'O.R.T.I. Office', S.on, function (v) { set('on', v); }, 'Av: startsidan och rösten precis som förut');
    MODS.forEach(function (m) { sw(b, m[1], S.mod[m[0]] !== false, function (v) { set('mod.' + m[0], v); }); });
  }

  function schedule(S) {
    var b = section('sched', 'Schemaläggning');
    var wr = el('div', 'row', b); el('div', 'lab', wr, 'Arbetsdag');
    var w = el('div', 'otimes', wr);
    time(w, S.day.start, function (v) { set('day.start', v); }); el('span', '', w, '–'); time(w, S.day.end, function (v) { set('day.end', v); });
    var dr = el('div', 'chips odays', b);
    DAYS.forEach(function (d) {
      var on = S.day.days.indexOf(d[0]) >= 0, c = el('button', 'chip' + (on ? ' on' : ''), dr, d[1]);
      c.onclick = function () {
        var l = S.day.days.slice(), i = l.indexOf(d[0]);
        if (i >= 0) l.splice(i, 1); else l.push(d[0]);
        set('day.days', l);
      };
    });
    // Lägenas tider: standard för alla arbetsdagar, eller en egen för en veckodag.
    var which = editDay;
    var ds = sel(b, 'Schema för', [['def', 'Alla arbetsdagar']].concat(DAYS.map(function (d) { return [d[0], d[1] + (S.sched.byDay[d[0]] ? ' (eget)' : '')]; })), which, function (v) { editDay = v; draw(); });
    ds.style.maxWidth = '60%';
    var list = (which === 'def' ? S.sched.def : S.sched.byDay[which] || S.sched.def).map(function (x) { return x.slice(); });
    var key = which === 'def' ? 'sched.def' : 'sched.byDay.' + which;
    list.forEach(function (x, i) {
      var r = el('div', 'row oblock', b);
      var ms = el('select', 'sel', r);
      [['morning', 'Morning'], ['command', 'Command'], ['lunch', 'Lunch'], ['eod', 'End of Day'], ['std', 'Standard']].forEach(function (m) {
        var o = el('option', '', ms, m[1]); o.value = m[0]; if (m[0] === x[0]) o.selected = true;
      });
      ms.onchange = function () { list[i][0] = ms.value; set(key, list); };
      var tw = el('div', 'otimes', r);
      time(tw, x[1], function (v) { list[i][1] = v; set(key, list); }); el('span', '', tw, '–'); time(tw, x[2], function (v) { list[i][2] = v; set(key, list); });
      var rm = el('button', 'iconx', r, '×'); rm.setAttribute('aria-label', 'Ta bort');
      rm.onclick = function () { list.splice(i, 1); set(key, list); };
    });
    var br = el('div', 'btnrow', b);
    var add = el('button', 'btn', br, 'Lägg till pass');
    add.onclick = function () { var last = list.length ? list[list.length - 1][2] : '09:00', a = +last.slice(0, 2); list.push(['command', last, two(Math.min(23, a + 1)) + last.slice(2)]); set(key, list); };
    if (which !== 'def' && S.sched.byDay[which]) {
      var rs = el('button', 'btn ghost', br, 'Använd standard');
      rs.onclick = function () { var by = JSON.parse(JSON.stringify(S.sched.byDay)); delete by[which]; set('sched.byDay', by); };
    }
    sel(b, 'Efter sista passet', [['std', 'Standardläge'], ['eod', 'End of Day kvar']], S.afterEnd, function (v) { set('afterEnd', v); });
    sw(b, 'Off Duty utanför arbetstiden', S.offDuty !== false, function (v) { set('offDuty', v); }, 'Före och efter arbetsdagen och på lediga dagar: Command Center som skärmsläckare, möten och uppgifter anonyma');
    el('div', 'osubh', b, 'RÖSTSAMMANFATTNINGAR');
    [['morning', 'Morgon'], ['lunch', 'Lunch'], ['eod', 'Dagsslut']].forEach(function (t) {
      var r = el('div', 'row', b); el('div', 'lab', r, t[1]);
      time(r, S.brief[t[0]].at, function (v) { set('brief.' + t[0] + '.at', v); });
      var s = el('button', 'switch' + (S.brief[t[0]].on !== false ? ' on' : ''), r); s.setAttribute('aria-label', t[1]);
      s.onclick = function () { s.classList.toggle('on'); set('brief.' + t[0] + '.on', s.classList.contains('on')); };
    });
    el('div', 'osubh', b, 'MÖTESPÅMINNELSER (MINUTER FÖRE)');
    var rc = el('div', 'chips oremind', b);
    [15, 10, 5, 1].forEach(function (m) {
      var on = S.remind.indexOf(m) >= 0, c = el('button', 'chip' + (on ? ' on' : ''), rc, m + ' min');
      c.onclick = function () { var l = S.remind.slice(), i = l.indexOf(m); if (i >= 0) l.splice(i, 1); else l.push(m); set('remind', l); };
    });
  }
  var editDay = 'def';

  function voice(S) {
    var b = section('voice', 'Röst');
    sw(b, 'Automatiskt tal', S.voice.auto, function (v) { set('voice.auto', v); }, 'Av: O.R.T.I. svarar bara när du frågar');
    var vr = el('div', 'row', b); el('div', 'lab', vr, 'Volym');
    var vol = el('input', 'ovol', vr); vol.type = 'range'; vol.min = 10; vol.max = 100; vol.step = 5; vol.value = Math.round(((st.voice && st.voice.vol) || 0.9) * 100);
    vol.onchange = function () { send({a: 'orti', k: 'volume', v: +vol.value / 100}); };
    sw(b, 'Mötespåminnelser under lunch', S.voice.lunchImportant !== false, function (v) { set('voice.lunchImportant', v); }, 'Viktiga notiser som får höras i Lunch Mode');
    el('div', 'osubh', b, 'TYSTA PERIODER');
    var q = el('div', 'chips', b);
    S.voice.quiet.forEach(function (p, i) {
      var c = el('button', 'chip rm', q, p + '  ×');
      c.onclick = function () { var l = S.voice.quiet.slice(); l.splice(i, 1); set('voice.quiet', l); };
    });
    var qf = el('div', 'otimes', b); qf.style.marginTop = '8px';
    var qa = time(qf, '', function () {}), qb; el('span', '', qf, '–'); qb = time(qf, '', function () {});
    var qadd = el('button', 'btn', qf, 'Lägg till');
    qadd.onclick = function () { if (!/^\d\d:\d\d$/.test(qa.value) || !/^\d\d:\d\d$/.test(qb.value)) return; set('voice.quiet', S.voice.quiet.concat([qa.value + '-' + qb.value]).slice(0, 4)); };
    el('div', 'osubh', b, 'TYPER AV RÖSTMEDDELANDEN');
    KINDS.forEach(function (k) { sw(b, k[1], S.voice.types[k[0]] !== false, function (v) { set('voice.types.' + k[0], v); }); });
    var r = el('div', 'btnrow', b); r.style.marginTop = '10px';
    var t = el('button', 'btn', r, 'Testa röst'); t.onclick = function () { send({a: 'test'}); };
    [['morning', 'Morgon'], ['lunch', 'Lunch'], ['eod', 'Dagsslut']].forEach(function (x) {
      var c = el('button', 'btn', r, 'Säg ' + x[1].toLowerCase()); c.onclick = function () { send({a: 'brief', type: x[0]}); };
    });
  }

  function rotation(S) {
    var b = section('rot', 'Paneler och rotation');
    sel(b, 'Visningstid', [[10, '10 s'], [15, '15 s'], [20, '20 s'], [30, '30 s'], [45, '45 s'], [60, '1 min'], [120, '2 min']], S.rotate.secs, function (v) { set('rotate.secs', +v); });
    sw(b, 'Pausa vid viktiga händelser', S.rotate.pause !== false, function (v) { set('rotate.pause', v); }, 'T.ex. ett möte inom tio minuter visar agendan');
    sel(b, 'Övergång', [['fade', 'Tona'], ['slide', 'Glid'], ['none', 'Ingen']], S.rotate.anim, function (v) { set('rotate.anim', v); });
    el('div', 'osubh', b, 'EGEN VISNINGSTID PER PANEL');
    PANELS.forEach(function (p) {
      sel(b, p[1], [[0, 'Som ovan'], [10, '10 s'], [20, '20 s'], [30, '30 s'], [60, '1 min'], [120, '2 min']], (S.rotate.time || {})[p[0]] || 0,
        function (v) { set('rotate.time.' + p[0], +v); });
    });
    el('p', 'hint', b, 'Tryck i den ordning panelerna ska visas. En panel = alltid synlig, flera = de växlar.');
    SLOTS.forEach(function (s) {
      var cur = (S.rotate.slots[s[0]] || []).slice();
      el('div', 'osubh', b, s[1].toUpperCase() + (cur.length ? '' : ' · TOM'));
      var c = el('div', 'chips', b);
      PANELS.forEach(function (p) {
        var i = cur.indexOf(p[0]), x = el('button', 'chip' + (i >= 0 ? ' on' : ''), c, (i >= 0 ? (i + 1) + '. ' : '') + p[1]);
        x.onclick = function () { var l = cur.slice(), j = l.indexOf(p[0]); if (j >= 0) l.splice(j, 1); else l.push(p[0]); set('rotate.slots.' + s[0], l); };
      });
    });
  }

  function system(S) {
    var b = section('sys', 'Systemövervakning');
    if (st.sys && st.sys.svc) {
      var g = el('div', 'osvc', b);
      st.sys.svc.forEach(function (x) { var r = el('div', 'osv l-' + x.lvl, g); el('span', 'oled', r); el('span', 'ok2', r, x.id.toUpperCase()); el('span', 'ov2', r, x.txt); });
    }
    var f = el('form', 'field', b); f.style.marginTop = '10px';
    var i = el('input', '', f); i.value = S.sys.target; i.placeholder = 'https://…'; i.setAttribute('aria-label', 'Kontrollpunkt');
    el('button', 'btn', f, 'Spara');
    f.onsubmit = function (e) { e.preventDefault(); if (/^https:\/\/\S{4,200}$/.test(i.value.trim())) set('sys.target', i.value.trim()); else C.UI.toast('Adressen måste börja med https://', true); };
    sel(b, 'Kontrollera var', [[30, '30 s'], [60, 'minut'], [120, '2 min'], [300, '5 min']], S.sys.every, function (v) { set('sys.every', +v); });
    var rs = el('button', 'btn ghost wide', b, 'Återställ alla Office-inställningar'); rs.style.marginTop = '12px';
    rs.onclick = function () { if (confirm('Återställa O.R.T.I. Office till standard? Uppgifterna finns kvar.')) send({a: 'reset'}); };
  }

  // MARK: - Skärmsläckaren Command Center (kontor/kommando.js): vad som står på de nio platserna

  var CMD = [['', 'Tom'], ['chip', 'O.R.T.I.-chippet'], ['clock', 'Klockan'], ['gauges', 'Systemmätare'], ['agenda', 'Agenda :: Idag'], ['temp', 'Temperatur'],
    ['wifi', 'Wifi'], ['week', 'Agenda :: Veckan'], ['traffic', 'Trafiken hem'], ['tasks', 'Uppdrag'], ['arshjul', 'Årshjul'], ['arenden', 'HUL-ärenden'],
    ['spotify', 'Spotify'], ['barca', 'Barça']];
  var CMD_POS = ['Uppe vänster', 'Uppe mitten', 'Uppe höger', 'Mitten vänster', 'Mitten', 'Mitten höger', 'Nere vänster', 'Nere mitten', 'Nere höger'];
  function cmdSection(S) {
    var b = section('cmd', 'Skärmsläckaren · Command Center');
    el('p', 'hint', b, 'Välj vad som ska stå på varje plats. Väljer du något som redan står på en annan plats byter de plats.');
    var cur = (S.cmd && S.cmd.slots) || {}, grid = el('div', 'ocmd', b);
    for (var i = 0; i < 9; i++) (function (i) {
      var k = 'p' + (i + 1), cell = el('label', 'ocmdc', grid);
      el('span', 'hlab', cell, CMD_POS[i]);
      var s = el('select', 'inp', cell);
      CMD.forEach(function (x) { var o = el('option', '', s, x[1]); o.value = x[0]; if ((cur[k] || '') === x[0]) o.selected = true; });
      s.onchange = function () {
        var n = {}, v = s.value;
        for (var j = 1; j <= 9; j++) n['p' + j] = cur['p' + j] || '';
        for (var q in n) if (n.hasOwnProperty(q) && q !== k && v && n[q] === v) n[q] = n[k];   // byter plats
        n[k] = v;
        s.blur();
        set('cmd.slots', n);
      };
    })(i);
    var br = el('div', 'btnrow', b);
    var sh = el('button', 'btn', br, 'Visa på TV:n'); sh.onclick = function () { send({a: 'cmdshow'}); };
    var rs = el('button', 'btn ghost', br, 'Som från början');
    rs.onclick = function () { set('cmd.slots', {p1: 'chip', p2: 'gauges', p3: 'clock', p4: 'agenda', p5: 'temp', p6: 'wifi', p7: 'week', p8: 'traffic', p9: 'tasks'}); };
  }

  // MARK: - HUL:s årshjul (kontor/arshjul.js; originalet i Yuris Drive, sparas genom årshjulsskriptet kontor/hul-script.gs)

  var hul = null, hulParts = null, hulNote = '', hulBusy = false, hedit = null, hyear = 0, hreq = 0;
  var HSTATUS = [['', 'Ingen status'], ['Ej påbörjad', 'Ej påbörjad'], ['Pågår', 'Pågår'], ['Väntar', 'Väntar'], ['Blockerad', 'Blockerad'], ['Klar', 'Klar'], ['Avbruten', 'Avbruten']];
  var HPAL = ['#D98CC8', '#C9B458', '#8FB8C9', '#B5A08A', '#9CC46E', '#E39A6B'];   // färger för nya områden (som årshjulet i Claude)
  var HREPS = [['', 'Upprepas inte'], ['vecka', 'Varje vecka'], ['2veckor', 'Varannan vecka'], ['manad', 'Varje månad'], ['kvartal', 'Varje kvartal'], ['halvar', 'Varje halvår'], ['ar', 'Varje år']];
  var HMON = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  var HMONTHS = ['Januari', 'Februari', 'Mars', 'April', 'Maj', 'Juni', 'Juli', 'Augusti', 'September', 'Oktober', 'November', 'December'];

  function hsend(o) { o.t = 'hul'; if (dev) C.Conn.send(dev, 'r', o, {nocache: true}).catch(function () {}); }
  function hday(s) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? +m[3] + ' ' + HMON[+m[2] - 1] : ''; }
  function hops(ops, ok) {
    if (document.activeElement && box.contains(document.activeElement)) document.activeElement.blur();   // annars ritar draw() inte om
    hulBusy = true; hulNote = 'Sparar …';
    hreq = Date.now();
    hsend({a: 'ops', ops: ops, id: String(hreq)});
    if (ok) ok();
    draw();
  }
  function input(parent, label, value, type, attrs) {
    var w = el('label', 'hfld', parent);
    el('span', 'hlab', w, label);
    var i = el(type === 'textarea' ? 'textarea' : 'input', 'inp', w);
    if (type !== 'textarea') i.type = type || 'text';
    i.value = value === undefined || value === null ? '' : value;
    for (var k in attrs || {}) i.setAttribute(k, attrs[k]);
    return i;
  }
  function choose(parent, label, list, cur) {
    var w = el('label', 'hfld', parent);
    el('span', 'hlab', w, label);
    var s = el('select', 'inp', w);
    list.forEach(function (x) { var o = el('option', '', s, x[1]); o.value = String(x[0]); if (String(x[0]) === String(cur)) o.selected = true; });
    return s;
  }

  function hulSection() {
    var b = section('hul', 'Årshjul · HUL');
    if (!hul) {
      el('p', 'hint', b, hulNote || 'Hämtar årshjulet från TV:n …');
      var rb = el('button', 'btn wide', b, 'Fråga TV:n igen'); rb.onclick = function () { hsend({a: 'get'}); hulNote = ''; };
      return;
    }
    var h = hul.h || {};
    if (!h.linked) { linkForm(b, true); return; }
    var info = 'Version ' + (hul.rev || 1) + (hul.at ? ' · sparad ' + new Date(hul.at).toLocaleString('sv-SE', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}) : '');
    el('div', 'hint', b, info + '. Originalet ligger i din Drive; ändringar här sparas där och syns i årshjulet i Claude.');
    if (h.err) el('div', 'note bad', b, h.err);
    if (hulNote) el('div', 'note ' + (/inte|fel|kunde|saknas|finns/i.test(hulNote) && !/^Sparat/.test(hulNote) ? 'bad' : 'good'), b, hulNote);
    var br = el('div', 'btnrow', b);
    var ob = el('button', 'btn pri', br, hul.open ? 'Stäng på TV:n' : 'Visa på TV:n');
    ob.onclick = function () { hsend({a: hul.open ? 'close' : 'open'}); hul.open = !hul.open; draw(); };
    var rl = el('button', 'btn', br, 'Hämta igen'); rl.onclick = function () { hsend({a: 'reload'}); };
    var lk = el('details', 'ohow', b); el('summary', '', lk, 'Årshjulslänk'); linkForm(lk, false);

    // Filtret: vilka ärenden TV:n visar (panelen och hela årshjulet)
    el('div', 'osubh', b, 'FILTER PÅ TV:N');
    var f = hul.f || {view: 'open'}, owners = [];
    (hul.arenden || []).forEach(function (a) { if (a.owner && owners.indexOf(a.owner) < 0) owners.push(a.owner); });
    owners.sort(function (x, y) { return x.localeCompare(y, 'sv'); });
    var vc = el('div', 'chips', b);
    [['open', 'Öppna'], ['klar', 'Klara'], ['all', 'Alla']].forEach(function (v) {
      var c = el('button', 'chip' + (f.view === v[0] ? ' on' : ''), vc, v[1]);
      c.onclick = function () { setF({view: v[0]}); };
    });
    sel(b, 'Ansvarig', [['', 'Alla']].concat(owners.map(function (o) { return [o, o]; })).concat([['__none', 'Utan ansvarig']]), f.owner || '', function (v) { setF({owner: v}); });
    sel(b, 'Status', [['', 'Alla'], ['__none', 'Ingen status'], ['Ej påbörjad', 'Ej påbörjad'], ['Pågår', 'Pågår'], ['Klar', 'Klar']], f.status || '', function (v) { setF({status: v}); });
    sel(b, 'Prioritet', [[0, 'Alla'], [1, '1 (högst)'], [2, '2'], [3, '3'], [4, '4'], [-1, 'Ingen']], f.prio || 0, function (v) { setF({prio: +v}); });
    function setF(x) { var n = {view: f.view, owner: f.owner || '', status: f.status || '', prio: f.prio || 0}; for (var k in x) n[k] = x[k]; hul.f = n; hsend({a: 'filter', f: n}); draw(); }

    // Ärendena
    el('div', 'osubh', b, 'ÄRENDEN');
    var nb = el('button', 'btn wide', b, '+ Nytt ärende');
    nb.onclick = function () { hedit = {kind: 'arende', id: ''}; draw(); };
    if (hedit && hedit.kind === 'arende' && !hedit.id) arendeForm(b, null, owners);
    var l = (hul.arenden || []).slice().sort(function (x, y) {
      var dx = x.status === 'Klar', dy = y.status === 'Klar';
      return dx - dy || (x.prio || 9) - (y.prio || 9) || String(x.code).localeCompare(String(y.code), 'sv', {numeric: true});
    });
    var list = el('div', 'hlist', b), today = new Date().toISOString().slice(0, 10);
    l.forEach(function (a) {
      var late = a.dl && a.status !== 'Klar' && a.dl < today;
      var it = el('div', 'hitem' + (a.status === 'Klar' ? ' done' : '') + (late ? ' late' : ''), list);
      var hd = el('button', 'hhead', it);
      el('span', 'hcode', hd, a.code);
      var nm = el('span', 'hname', hd);
      el('span', 'ht', nm, a.title);
      el('span', 'hm', nm, [a.owner || 'Ej tilldelad', a.status || 'Ingen status', a.total ? a.done + '/' + a.total : '', a.dl ? (late ? 'försenad ' : 'klart ') + hday(a.dl) : ''].filter(Boolean).join(' · '));
      el('span', 'hp p' + (a.prio || 0), hd, a.prio ? 'P' + a.prio : '–');
      hd.onclick = function () { hedit = hedit && hedit.kind === 'arende' && hedit.id === a.id ? null : {kind: 'arende', id: a.id}; draw(); };
      if (hedit && hedit.kind === 'arende' && hedit.id === a.id) arendeForm(it, a, owners);
      else if ((a.steps || []).length && a.status !== 'Klar') {   // bocka av direkt i listan
        var cl = el('div', 'hchecks', it);
        a.steps.forEach(function (s, k) {
          var lb = el('label', 'hcheck' + (s.d ? ' d' : ''), cl), c = el('input', '', lb);
          c.type = 'checkbox'; c.checked = !!s.d;
          el('span', '', lb, s.t);
          c.onchange = function () {
            var ns = a.steps.map(function (y, j) { return {t: y.t, d: j === k ? c.checked : !!y.d}; });
            hops([{op: 'set', kind: 'arende', item: {id: a.id, code: a.code, title: a.title, desc: a.desc, owner: a.owner, status: a.status,
              total: a.total, done: a.done, steps: ns, reg: a.reg, prio: a.prio, dl: a.dl}}]);
          };
        });
      }
    });

    // Aktiviteterna i årshjulet, år för år
    el('div', 'osubh', b, 'AKTIVITETER');
    var ys = [], acts = hul.acts || [], rings = hul.rings || [], rname = {};
    rings.forEach(function (r) { rname[r.id] = r; });
    acts.forEach(function (x) { var y = +String(x.from).slice(0, 4); if (y && ys.indexOf(y) < 0) ys.push(y); });
    var cy = new Date().getFullYear(); if (ys.indexOf(cy) < 0) ys.push(cy);
    ys.sort();
    if (!hyear || ys.indexOf(hyear) < 0) hyear = cy;
    var yc = el('div', 'chips', b);
    ys.forEach(function (y) { var c = el('button', 'chip' + (y === hyear ? ' on' : ''), yc, String(y)); c.onclick = function () { hyear = y; hedit = null; draw(); }; });
    var na = el('button', 'btn wide', b, '+ Ny aktivitet ' + hyear);
    na.onclick = function () { hedit = {kind: 'act', id: ''}; draw(); };
    if (hedit && hedit.kind === 'act' && !hedit.id) actForm(b, null, rings);
    var al = acts.filter(function (x) { return String(x.from).slice(0, 4) === String(hyear); })
      .sort(function (x, y) { return x.from < y.from ? -1 : x.from > y.from ? 1 : 0; });
    var lastM = -1, alist = el('div', 'hlist', b);
    al.forEach(function (x) {
      var m = +String(x.from).slice(5, 7) - 1;
      if (m !== lastM) { el('div', 'hmonth', alist, HMONTHS[m]); lastM = m; }
      var r = rname[x.ring] || {c: '#ACD0E1', name: x.ring};
      var it = el('div', 'hitem', alist), hd = el('button', 'hhead', it);
      var dot = el('span', 'hdot' + (x.status === 'fast' ? ' fixed' : ''), hd); dot.style.borderColor = r.c; if (x.status === 'fast') dot.style.background = r.c;
      var nm = el('span', 'hname', hd);
      el('span', 'ht', nm, x.title);
      el('span', 'hm', nm, (x.from === x.to ? hday(x.from) : hday(x.from) + ' – ' + hday(x.to)) + ' · ' + r.name + ' · ' + (x.status === 'fast' ? 'Fastställt' : 'Förslag') + (x.serie ? ' · återkommer' : ''));
      hd.onclick = function () { hedit = hedit && hedit.kind === 'act' && hedit.id === x.id ? null : {kind: 'act', id: x.id}; draw(); };
      if (hedit && hedit.kind === 'act' && hedit.id === x.id) actForm(it, x, rings);
    });
    if (!al.length) el('p', 'hint', alist, 'Inga aktiviteter ' + hyear + '.');

    // Områdena (ringarna i hjulet): lägg till, byt namn eller färg, ta bort tomma
    el('div', 'osubh', b, 'OMRÅDEN');
    if (rings.length < 8) {
      var nr = el('button', 'btn wide', b, '+ Nytt område');
      nr.onclick = function () { hedit = {kind: 'ring', id: ''}; draw(); };
    } else el('p', 'hint', b, 'Högst 8 områden, lika många som TV:n ritar.');
    if (hedit && hedit.kind === 'ring' && !hedit.id) ringForm(b, null, rings, 0);
    var rl2 = el('div', 'hlist', b);
    rings.forEach(function (r) {
      var used = acts.filter(function (x) { return x.ring === r.id && String(x.id).indexOf('auto-') !== 0; }).length;
      var it = el('div', 'hitem', rl2), hd = el('button', 'hhead', it);
      var dot = el('span', 'hdot fixed', hd); dot.style.borderColor = r.c; dot.style.background = r.c;
      var nm = el('span', 'hname', hd);
      el('span', 'ht', nm, r.name);
      el('span', 'hm', nm, used ? used + (used === 1 ? ' aktivitet' : ' aktiviteter') : 'Tomt');
      hd.onclick = function () { hedit = hedit && hedit.kind === 'ring' && hedit.id === r.id ? null : {kind: 'ring', id: r.id}; draw(); };
      if (hedit && hedit.kind === 'ring' && hedit.id === r.id) ringForm(it, r, rings, used);
    });
  }

  /** Ett område (en ring i hjulet): namn och färg. Nytt utan id; ett tomt område kan tas bort. */
  function ringForm(parent, r, rings, used) {
    var f = el('form', 'hform', parent), isNew = !r;
    if (isNew) {
      var taken = rings.map(function (x) { return String(x.c || '').toLowerCase(); }), c0 = HPAL[rings.length % HPAL.length];
      for (var k = 0; k < HPAL.length; k++) if (taken.indexOf(HPAL[k].toLowerCase()) < 0) { c0 = HPAL[k]; break; }
      r = {id: '', name: '', c: c0};
    }
    var name = input(f, 'Namn', r.name, 'text', {maxlength: 40, placeholder: 'T.ex. Ledighet och bemanning'});
    var col = input(f, 'Färg', /^#[0-9a-fA-F]{6}$/.test(r.c || '') ? r.c : '#ACD0E1', 'color');
    var br = el('div', 'btnrow', f);
    el('button', 'btn pri', br, isNew ? 'Lägg till' : 'Spara');
    var cancel = el('button', 'btn', br, 'Avbryt'); cancel.type = 'button';
    cancel.onclick = function () { hedit = null; if (document.activeElement) document.activeElement.blur(); draw(); };
    if (!isNew) {
      var del = el('button', 'btn danger', br, 'Ta bort'); del.type = 'button';
      if (used || rings.length <= 1) {
        del.disabled = true;
        el('p', 'hint', f, used ? 'Området har aktiviteter. Flytta eller ta bort dem först.' : 'Minst ett område måste finnas.');
      } else del.onclick = function () { if (confirm('Ta bort området "' + r.name + '"?')) hops([{op: 'del', kind: 'ring', id: r.id}], function () { hedit = null; }); };
    }
    f.onsubmit = function (e) {
      e.preventDefault();
      var n = name.value.trim();
      if (!n) { C.UI.toast('Området behöver ett namn.', true); return; }
      hops([{op: 'set', kind: 'ring', item: {id: r.id, name: n, c: col.value}}], function () { hedit = null; });
    };
    if (isNew) setTimeout(function () { name.focus(); }, 50);
  }

  /** Länken till årshjulsskriptet (kontor/hul-script.gs): klistras in här, TV:n provar den och sparar den. */
  function linkForm(parent, first) {
    if (first) {
      el('p', 'hint', parent, 'TV:n behöver länken till ditt årshjulsskript. Gör skriptet en gång (stegen står överst i kontor/hul-script.gs i repot), driftsätt det som webbapp och klistra in adressen här.');
      if (hulNote) el('div', 'note ' + (/sparad/.test(hulNote) ? 'good' : 'bad'), parent, hulNote);
    }
    var f = el('form', 'field', parent); f.style.margin = '8px 0';
    var i = el('input', '', f); i.placeholder = 'https://script.google.com/macros/s/…/exec'; i.setAttribute('aria-label', 'Årshjulslänk'); i.autocapitalize = 'none';
    el('button', 'btn pri', f, 'Spara');
    f.onsubmit = function (e) {
      e.preventDefault();
      var v = i.value.replace(/\s+/g, '').replace(/\/macros\/u\/\d+\//, '/macros/');   // /u/2/ följer med när man kopierar från en webbläsare med flera konton
      if (!/^https:\/\/script\.google\.com\/.+\/exec$/i.test(v)) { C.UI.toast('Länken ska börja med https://script.google.com/ och sluta på /exec.', true); return; }
      i.blur();
      hulNote = 'Provar länken …';
      hsend({a: 'link', v: v});
      draw();
    };
  }

  function nextCode() {
    var n = 0;
    (hul.arenden || []).forEach(function (a) { var m = /^HUL-(\d+)$/.exec(a.code || ''); if (m) n = Math.max(n, +m[1]); });
    return 'HUL-' + String(n + 1).padStart(3, '0');
  }

  function arendeForm(parent, a, owners) {
    var f = el('form', 'hform', parent), isNew = !a;
    a = a || {code: nextCode(), title: '', desc: '', owner: '', status: 'Ej påbörjad', total: 0, done: 0, reg: new Date().toISOString().slice(0, 10), prio: null, dl: ''};
    var g = el('div', 'hgrid', f);
    var code = input(g, 'Ärende-ID', a.code, 'text', {maxlength: 20});
    var pr = choose(g, 'Prioritet', [['', 'Ingen'], [1, '1 (högst)'], [2, '2'], [3, '3'], [4, '4']], a.prio || '');
    var title = input(f, 'Rubrik', a.title, 'text', {maxlength: 140});
    var desc = input(f, 'Beskrivning', a.desc, 'textarea', {maxlength: 2000, rows: 3});
    var g2 = el('div', 'hgrid', f);
    var owner = input(g2, 'Ansvarig', a.owner, 'text', {maxlength: 40, list: 'hOwners'});
    var dl0 = el('datalist', '', f); dl0.id = 'hOwners'; owners.forEach(function (o) { el('option', '', dl0).value = o; });
    var stat = choose(g2, 'Status', HSTATUS, a.status || '');
    // Delmomenten: en checklista (namn och klar); antalet räknas ut av dem.
    var steps = (a.steps || []).map(function (s) { return {t: s.t, d: !!s.d}; });
    var sw2 = el('div', 'hfld', f);
    el('span', 'hlab', sw2, 'Delmoment');
    if (!steps.length && a.total) el('div', 'hint', sw2, 'Tidigare antal: ' + a.done + ' av ' + a.total + ' klara. Det ersätts när du lägger till delmoment med namn.');
    var sbox = el('div', 'hsteps', sw2);
    function drawSteps() {
      sbox.innerHTML = '';
      steps.forEach(function (s, k) {
        var r = el('div', 'hstep', sbox);
        var c = el('input', '', r); c.type = 'checkbox'; c.checked = s.d; c.setAttribute('aria-label', 'Klart');
        c.onchange = function () { s.d = c.checked; };
        var t = el('input', 'inp', r); t.value = s.t; t.maxLength = 80; t.placeholder = 'Vad ska göras'; t.setAttribute('aria-label', 'Delmoment ' + (k + 1));
        t.oninput = function () { s.t = t.value; };
        var x = el('button', 'iconx', r, '×'); x.type = 'button'; x.setAttribute('aria-label', 'Ta bort delmomentet');
        x.onclick = function () { steps.splice(k, 1); drawSteps(); };
      });
    }
    drawSteps();
    var addS = el('button', 'btn', sw2, '+ Lägg till delmoment'); addS.type = 'button';
    addS.onclick = function () {
      if (steps.length >= 20) { C.UI.toast('Högst 20 delmoment.', true); return; }
      steps.push({t: '', d: false}); drawSteps();
      var l = sbox.querySelectorAll('input.inp'); if (l.length) l[l.length - 1].focus();
    };
    var g4 = el('div', 'hgrid', f);
    var reg = input(g4, 'Registrerat', a.reg, 'date');
    var dl = input(g4, 'Klart senast (deadline)', a.dl, 'date');
    var br = el('div', 'btnrow', f);
    el('button', 'btn pri', br, isNew ? 'Lägg till' : 'Spara');
    var cancel = el('button', 'btn', br, 'Avbryt'); cancel.type = 'button';
    cancel.onclick = function () { hedit = null; if (document.activeElement) document.activeElement.blur(); draw(); };
    if (!isNew) {
      var del = el('button', 'btn danger', br, 'Ta bort'); del.type = 'button';
      del.onclick = function () { if (confirm('Ta bort ' + a.code + ' ur årshjulet? Det går inte att ångra här.')) hops([{op: 'del', kind: 'arende', id: a.id}], function () { hedit = null; }); };
    }
    f.onsubmit = function (e) {
      e.preventDefault();
      var st2 = steps.map(function (s) { return {t: String(s.t || '').trim(), d: !!s.d}; }).filter(function (s) { return s.t; });
      var t = st2.length || a.total || 0, d = st2.length ? st2.filter(function (s) { return s.d; }).length : a.done || 0;
      if (!code.value.trim() || !title.value.trim()) { C.UI.toast('Ärende-ID och rubrik behövs.', true); return; }
      hops([{op: 'set', kind: 'arende', item: {id: isNew ? '' : a.id, code: code.value.trim(), title: title.value.trim(), desc: desc.value.trim(), owner: owner.value.trim(),
        status: stat.value, total: t, done: d, steps: st2, reg: reg.value, prio: pr.value ? +pr.value : null, dl: dl.value}}], function () { hedit = null; });
    };
    if (isNew) setTimeout(function () { title.focus(); }, 50);
  }

  function actForm(parent, x, rings) {
    var f = el('form', 'hform', parent), isNew = !x;
    x = x || {ring: rings[0] ? rings[0].id : '', from: hyear + '-' + String(new Date().getMonth() + 1).padStart(2, '0') + '-01', to: '', title: '', label: '', note: '', status: 'forslag'};
    var title = input(f, 'Aktivitet', x.title, 'text', {maxlength: 80});
    var g = el('div', 'hgrid', f);
    var ring = choose(g, 'Område', rings.map(function (r) { return [r.id, r.name]; }), x.ring);
    var stat = choose(g, 'Status', [['forslag', 'Förslag'], ['fast', 'Fastställt']], x.status);
    var g2 = el('div', 'hgrid', f);
    var from = input(g2, 'Från', x.from, 'date');
    var to = input(g2, 'Till', x.to || x.from, 'date');
    from.onchange = function () { if (from.value && (!to.value || to.value < from.value)) to.value = from.value; };
    var rep = null, until = null;
    if (isNew) {   // återkommande: varje tillfälle blir en egen aktivitet i samma serie
      var g3 = el('div', 'hgrid', f);
      rep = choose(g3, 'Upprepa', HREPS, '');
      until = input(g3, 'Till och med', hyear + '-12-31', 'date');
      until.disabled = true;
      rep.onchange = function () { until.disabled = !rep.value; };
    } else if (x.serie) el('p', 'hint', f, 'Ett tillfälle i en återkommande serie. Spara ändrar bara det här tillfället.');
    var label = input(f, 'Kort namn i hjulet', x.label, 'text', {maxlength: 22, placeholder: 'Valfritt'});
    var note2 = input(f, 'Kommentar', x.note, 'textarea', {maxlength: 600, rows: 2});
    var br = el('div', 'btnrow', f);
    el('button', 'btn pri', br, isNew ? 'Lägg till' : 'Spara');
    var cancel = el('button', 'btn', br, 'Avbryt'); cancel.type = 'button';
    cancel.onclick = function () { hedit = null; if (document.activeElement) document.activeElement.blur(); draw(); };
    if (!isNew) {
      var del = el('button', 'btn danger', br, 'Ta bort'); del.type = 'button';
      del.onclick = function () { if (confirm('Ta bort "' + x.title + '" ur årshjulet?')) hops([{op: 'del', kind: 'act', id: x.id}], function () { hedit = null; }); };
      if (x.serie) {
        var dels = el('button', 'btn danger', br, 'Ta bort detta och kommande'); dels.type = 'button';
        dels.onclick = function () {
          var n = (hul.acts || []).filter(function (y) { return y.serie === x.serie && y.from >= x.from; }).length;
          if (confirm('Ta bort ' + n + (n === 1 ? ' tillfälle' : ' tillfällen') + ' av "' + x.title + '" från ' + hday(x.from) + ' och framåt?')) hops([{op: 'del', kind: 'serie', id: x.serie, from: x.from}], function () { hedit = null; });
        };
      }
    }
    f.onsubmit = function (e) {
      e.preventDefault();
      if (!title.value.trim() || !from.value) { C.UI.toast('Namn och startdatum behövs.', true); return; }
      if (to.value && to.value < from.value) { C.UI.toast('Slutdatum före startdatum.', true); return; }
      if (to.value && to.value.slice(0, 4) !== from.value.slice(0, 4)) { C.UI.toast('En aktivitet kan inte gå över årsskiftet. Dela upp den.', true); return; }
      if (rep && rep.value) {
        if (!until.value || until.value < from.value) { C.UI.toast('Välj ett till och med-datum efter startdatumet.', true); return; }
        hops([{op: 'set', kind: 'serie', item: {ring: ring.value, from: from.value, to: to.value || from.value, title: title.value.trim(),
          label: label.value.trim(), note: note2.value.trim(), status: stat.value, rep: rep.value, until: until.value}}], function () { hedit = null; });
        return;
      }
      hops([{op: 'set', kind: 'act', item: {id: isNew ? '' : x.id, ring: ring.value, from: from.value, to: to.value || from.value, title: title.value.trim(),
        label: label.value.trim(), note: note2.value.trim(), status: stat.value}}], function () { hedit = null; });
    };
    if (isNew) setTimeout(function () { title.focus(); }, 50);
  }

  /** Årshjulet från TV:n: huvudet (hulh) och delarna (huli) för samma version; svaret på en ändring (hulr). */
  function hulFromTv(o) {
    if (o.t === 'hulr') {
      hulBusy = false;
      hulNote = String(o.note || (o.ok ? 'Sparat.' : 'Ändringen godtogs inte.')).slice(0, 240);
      setTimeout(function () { hulNote = ''; draw(); }, 6000);
      draw();
      return;
    }
    if (o.t === 'hulh' && o.n && o.n.acts >= 1 && o.n.acts <= 40 && o.n.arenden >= 1 && o.n.arenden <= 40) {
      hulParts = {rev: o.rev, head: o, acts: [], arenden: [], n: o.n};
    } else if (o.t === 'huli' && hulParts && o.rev === hulParts.rev && (o.k === 'acts' || o.k === 'arenden') && Array.isArray(o.l) && o.p >= 0 && o.p < 40) {
      hulParts[o.k][o.p] = o.l;
    } else return;
    var P2 = hulParts;
    for (var k = 0; k < P2.n.acts; k++) if (!P2.acts[k]) return;
    for (k = 0; k < P2.n.arenden; k++) if (!P2.arenden[k]) return;
    function flat(x) { return [].concat.apply([], x).filter(function (y) { return y && typeof y === 'object' && typeof y.id === 'string'; }); }
    hul = {rev: P2.head.rev, at: P2.head.at, rings: Array.isArray(P2.head.rings) ? P2.head.rings : [], f: P2.head.f || {view: 'open'}, h: P2.head.h || {},
      open: !!P2.head.open, acts: flat(P2.acts), arenden: flat(P2.arenden)};
    if (hedit && hedit.id && !(hedit.kind === 'act' ? hul.acts : hul.arenden).some(function (y) { return y.id === hedit.id; })) hedit = null;
    draw();
  }

  // MARK: - Kodlåset (kontor/kodlas.js): i Off Duty frågar TV:n efter en knappföljd innan något händer

  var lockSeq = '';
  var ARROW = {U: '↑', D: '↓', L: '←', R: '→', O: 'OK'};
  function seqText(q) { return q.split('').map(function (c) { return ARROW[c]; }).join('  '); }
  function when(ms) {
    var d = new Date(ms), t = new Date(), y = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1);
    var day = d.toDateString() === t.toDateString() ? 'i dag' : d.toDateString() === y.toDateString() ? 'i går' : d.getDate() + '/' + (d.getMonth() + 1);
    return day + ' ' + hm(ms);
  }
  function lockSection(S) {
    var L = st.lock;
    if (!L) return;
    var b = section('lock', 'Kodlås');
    var stt = !L.set ? 'Ingen kod vald: låset gör inget.' : !L.active ? 'Gäller inte nu (inte Off Duty).' : L.locked ? 'Låst nu.' : L.until ? 'Upplåst till ' + hm(L.until) + ' (sedan låst igen).' : 'Upplåst.';
    el('p', 'hint', b, 'I Off Duty frågar TV:n efter din kod när någon trycker på fjärrkontrollen. Koden är en knappföljd med pilarna och OK. Din fjärr här i mobilen går alltid igenom. ' + stt);
    if (L.set && !L.app) el('p', 'hint', b, 'Jobbappen behöver version 1.13.0 för att låset också ska stoppa Hem-, app- och Google TV-knapparna. Utan den gäller låset bara i Free My TV.');
    if (L.pause) el('div', 'note bad', b, 'För många fel: TV:n väntar ' + L.pause + ' sekunder innan nästa försök.');
    sw(b, 'Kodlås i Off Duty', S.lock.on !== false, function (v) { set('lock.on', v); }, 'Både enligt schemat och när Off Duty väljs för hand');
    sel(b, 'Låses igen efter', [[1, '1 minut utan tryck'], [2, '2 minuter'], [5, '5 minuter'], [10, '10 minuter'], [15, '15 minuter'], [30, '30 minuter']], S.lock.idle, function (v) { set('lock.idle', +v); });

    el('div', 'osubh', b, L.set ? 'BYT KOD (NU ' + L.len + ' TRYCK)' : 'VÄLJ KOD');
    var shown = el('div', 'lockseq', b, lockSeq ? seqText(lockSeq) : 'Tryck 4–8 knappar');
    if (!lockSeq) shown.classList.add('dim');
    var kr = el('div', 'lockpad', b);
    ['U', 'L', 'O', 'R', 'D'].forEach(function (c) {
      var k = el('button', 'btn lk-' + c, kr, ARROW[c]);
      k.setAttribute('aria-label', {U: 'Upp', D: 'Ner', L: 'Vänster', R: 'Höger', O: 'OK'}[c]);
      k.onclick = function () { if (lockSeq.length < 8) { lockSeq += c; draw(); } };
    });
    var br = el('div', 'btnrow', b);
    var save = el('button', 'btn pri', br, 'Spara koden');
    save.disabled = lockSeq.length < 4;
    save.onclick = function () { send({a: 'lock', op: 'set', seq: lockSeq}); lockSeq = ''; draw(); };
    var clr = el('button', 'btn ghost', br, 'Rensa'); clr.onclick = function () { lockSeq = ''; draw(); };

    if (L.set) {
      var ar = el('div', 'btnrow', b);
      var now = el('button', 'btn', ar, 'Lås nu'); now.onclick = function () { send({a: 'lock', op: 'now'}); };
      var opn = el('button', 'btn', ar, 'Lås upp'); opn.onclick = function () { send({a: 'lock', op: 'open'}); };
      var rm = el('button', 'btn danger', ar, 'Ta bort koden');
      rm.onclick = function () { if (confirm('Ta bort koden? Då frågar TV:n inte efter någon kod förrän du väljer en ny.')) send({a: 'lock', op: 'clear'}); };
    }
    el('div', 'osubh', b, 'FÖRSÖK MED FEL KOD');
    if (!L.log || !L.log.length) el('p', 'hint', b, 'Inga.');
    else {
      L.log.slice().reverse().forEach(function (x) { var r = el('div', 'row', b); el('div', 'lab', r, when(x.at)); el('div', 's', r, x.n + (x.n === 1 ? ' fel' : ' fel i följd')); });
      var cl = el('button', 'btn ghost', b, 'Rensa listan'); cl.onclick = function () { send({a: 'lock', op: 'clearlog'}); };
    }
  }
  /** Fel kod på TV:n sedan förra gången: en notis i appen (också när Office inte är öppet). */
  function lockAlert(d, s) {
    var L = s && s.lock, last = L && L.log && L.log[L.log.length - 1];
    if (!last || !last.at) return;
    var k = 'fmtv.lockseen.' + d.id, seen = 0;
    try { seen = +localStorage.getItem(k) || 0; } catch (e) {}
    if (last.at <= seen) return;
    try { localStorage.setItem(k, String(last.at)); } catch (e) {}
    if (C.UI && C.UI.toast) C.UI.toast('Någon slog fel kod på ' + d.name + ' ' + when(last.at) + ' (' + last.n + ' fel).', true);
  }

  // MARK: - Från TV:n

  function fromTv(d, o) {
    if (o.t === 'office' && o.s && typeof o.s === 'object') lockAlert(d, o.s);
    if (!dev || d !== dev) { if (o.t === 'office' && o.s) d._office = o.s; return; }
    if (o.t === 'hulh' || o.t === 'huli' || o.t === 'hulr') { hulFromTv(o); return; }
    if (o.t === 'office') {
      if (o.err) { note = o.err; st = null; draw(); return; }
      if (o.s && typeof o.s === 'object' && o.s.s) { st = o.s; if (!st.rem && srcCache) st.rem = srcCache; }
      note = o.note ? String(o.note).slice(0, 200) : '';
      if (o.ok === false && !o.note) note = 'Ändringen godtogs inte.';
      if (note) setTimeout(function () { note = ''; draw(); }, 6000);
      draw();
    } else if (o.t === 'otasks' && o.l instanceof Array && o.n > 0 && o.n <= 10) {
      if (o.p === 0) { parts = {}; if (o.src && typeof o.src === 'object' && st) st.rem = o.src; if (o.src) srcCache = o.src; }
      parts[o.p] = o.l;
      var all = [], k;
      for (k = 0; k < o.n; k++) { if (!parts[k]) return; all = all.concat(parts[k]); }
      tasks = all.filter(function (x) { return x instanceof Array && typeof x[0] === 'string'; }).map(function (x) {
        return [String(x[0]).slice(0, 30), String(x[1] || '').slice(0, 80), +x[2] || 2, /^(plan|doing|done)$/.test(x[3]) ? x[3] : 'plan', +x[4] || 0, x[5] ? 1 : 0, +x[6] || 0];
      });
      draw();
    }
  }

  var srcCache = null;
  function ask() { asked = Date.now(); send({a: 'get'}); hsend({a: 'get'}); draw(); }

  return {
    init: function (c) { C = c; box = document.getElementById('officeCtl'); },
    show: function (d) {
      if (!box) return;
      if (d !== dev) { dev = d; st = null; tasks = []; srcCache = null; hul = null; hulParts = null; hedit = null; ask(); return; }
      if (!st && Date.now() - asked > 10000) ask();
    },
    hide: function () { dev = null; st = null; },
    fromTv: fromTv
  };
})();
