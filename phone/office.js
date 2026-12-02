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
 * skickar dem), Moduler, Schemaläggning, Röst, Paneler, System.
 */
var OfficeControl = (function () {
  'use strict';

  var C = null, box = null, dev = null, st = null, tasks = [], parts = {}, note = '', asked = 0, open = {dash: true};
  var MODES = [['auto', 'Automatiskt'], ['morning', 'Morning Briefing'], ['command', 'Command Mode'], ['lunch', 'Lunch Mode'],
    ['focus', 'Deep Focus'], ['eod', 'End of Day'], ['std', 'Standardläge']];
  var MODE_NAME = {morning: 'Morning Briefing', command: 'Command Mode', lunch: 'Lunch Mode', focus: 'Deep Focus', eod: 'End of Day', std: 'Standardläge'};
  var MODS = [['agenda', 'Agenda'], ['mission', 'Mission Control'], ['viz', 'AI-ljudvisualisering'], ['briefings', 'Automatiska röstsammanfattningar'],
    ['system', 'Systemövervakning'], ['perf', 'Produktivitet'], ['rotate', 'Roterande informationspaneler'], ['modes', 'Automatiska arbetslägen'],
    ['reminders', 'Mötespåminnelser'], ['arshjul', 'HUL:s årshjul'], ['arenden', 'HUL-ärenden']];
  var KINDS = [['remind', 'Mötespåminnelser'], ['brief', 'Sammanfattningar'], ['system', 'Systemnotiser'], ['focus', 'Fokus klar'],
    ['greet', 'Hälsningar'], ['match', 'Barça'], ['traffic', 'Trafik'], ['weather', 'Väder'], ['update', 'Uppdateringar']];
  var PANELS = [['agenda', 'Agenda'], ['mission', 'Mission'], ['system', 'System'], ['perf', 'Prestanda'], ['atmos', 'Väder'], ['barca', 'Barça'], ['traffic', 'Trafik'], ['spotify', 'Spotify'], ['arshjul', 'Årshjul'], ['arenden', 'HUL-ärenden']];
  var SLOTS = [['ltop', 'Vänster övre'], ['lmid', 'Vänster mitten'], ['lbot', 'Vänster nedre'], ['rtop', 'Höger övre'], ['rmid', 'Höger mitten'], ['rbot', 'Höger nedre']];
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
    dash(S); modes(); focus(S); taskSection(); modules(S); schedule(S); voice(S); rotation(S); system(S);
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
    sw(b, 'Integritetsläge', S.mod.privacy === true, function (v) { set('mod.privacy', v); }, 'Döljer rubriker och detaljer; rösten säger bara det allmänna');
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

  // MARK: - Från TV:n

  function fromTv(d, o) {
    if (!dev || d !== dev) { if (o.t === 'office' && o.s) d._office = o.s; return; }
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
  function ask() { asked = Date.now(); send({a: 'get'}); draw(); }

  return {
    init: function (c) { C = c; box = document.getElementById('officeCtl'); },
    show: function (d) {
      if (!box) return;
      if (d !== dev) { dev = d; st = null; tasks = []; srcCache = null; ask(); return; }
      if (!st && Date.now() - asked > 10000) ask();
    },
    hide: function () { dev = null; st = null; },
    fromTv: fromTv
  };
})();
