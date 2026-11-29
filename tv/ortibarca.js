/*
 * O.R.T.I. – Barça: informationen i Barça-skärmsläckaren (ortihud.js visar lagret, orti3d.js ritar ringarna och stadion).
 *
 * Allt kommer från det appen redan har: barca.json (matcher, kanaler, tabell, senaste resultat) och barca.js
 * liveställning från ESPN (ställning, minut, mål, kort, statistik, arena). Inga egna anrop, och det som inte finns
 * visas inte. Klubbens och motståndarens emblem är ESPN:s bilder (samma som Barça-rutan visar), inte ritade här.
 *
 * Lägen: none (ingen match i dag), pre (matchdag före avspark), live, half (halvtid), win, draw, loss (slut) och
 * goal (Barça gör mål, cirka 10 sekunder ovanpå live). Målet kommer bara från barca.js, som bara räknar ett mål när
 * ställningen ökar medan appen följer matchen: ett gammalt sparat resultat ger inget firande.
 *
 * Testläge (Hemskärm → Barça testläge, eller OrtiBarca.test('goal') i konsolen): alla lägen med påhittade exempeldata,
 * tydligt märkta TESTLÄGE.
 */
var OrtiBarca = (function () {
  'use strict';

  var DAY3 = ['SÖN', 'MÅN', 'TIS', 'ONS', 'TOR', 'FRE', 'LÖR'];
  var MON3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAJ', 'JUN', 'JUL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEC'];
  var STAT_NAMES = [['possessionPct', 'BOLLINNEHAV', '%'], ['totalShots', 'SKOTT', ''], ['shotsOnTarget', 'SKOTT PÅ MÅL', ''],
    ['wonCorners', 'HÖRNOR', ''], ['foulsCommitted', 'FRISPARKAR', '']];
  var GOAL_MS = 10000;

  var els = {}, testMode = '', handledGoal = 0, celebrateUntil = 0, celebrated = {}, lastKey = '', sitNow = null;

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function pref(k, d) { return typeof Prefs !== 'undefined' && Prefs.o3 ? Prefs.o3('barca.' + k, d) : d; }
  function opt(k) { return pref(k, k === 'auto' || k === 'sound' ? false : true) !== false; }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); }
  function sameDay(a, b) { var x = new Date(a), y = new Date(b); return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate(); }
  function short(t) { return String(t || '').replace(/^FC /, ''); }

  // MARK: - Läget just nu

  /** Dagens match (även när den är slut), annars null. */
  function todays(d, now) {
    for (var i = 0; d && d.matches && i < d.matches.length; i++) if (sameDay(d.matches[i].start, now)) return d.matches[i];
    return null;
  }
  function nextMatch(d, now) {
    for (var i = 0; d && d.matches && i < d.matches.length; i++) if (d.matches[i].start > now) return d.matches[i];
    return null;
  }

  /** Allt skärmen visar, som ett objekt: {mode, match, ls, d, test}. */
  function situation(now) {
    if (testMode) return testSituation(testMode, now);
    var d = window.BarcaBox && BarcaBox.data ? BarcaBox.data() : null, ls = window.BarcaBox && BarcaBox.liveState ? BarcaBox.liveState() : null;
    var m = todays(d, now), mode = 'none';
    if (m && ls && ls.start === m.start && ls.home && ls.away) {
      if (ls.state === 'in') mode = /half|HT/i.test(ls.detail) ? 'half' : 'live';
      else if (ls.state === 'post') {
        var mine = ls.home.barca ? ls.home.score : ls.away.score, theirs = ls.home.barca ? ls.away.score : ls.home.score;
        mode = mine > theirs ? 'win' : mine < theirs ? 'loss' : 'draw';
      } else mode = now < m.start ? 'pre' : 'live';
    } else if (m) mode = now < m.start ? 'pre' : now < m.stop ? 'live' : 'none';
    if (mode === 'none') ls = null;
    // Mål: bara när barca.js nyss har räknat ett (goalUntil sätts bara när ställningen ökar under matchen)
    if (ls && ls.goalUntil && ls.goalUntil > now && ls.goalUntil !== handledGoal && (mode === 'live' || mode === 'half')) {
      handledGoal = ls.goalUntil;
      celebrateUntil = now + GOAL_MS;
      if (opt('sound')) horn();
    }
    if (celebrateUntil > now && opt('goal') && ls) mode = 'goal';
    return {mode: mode, match: mode === 'none' ? null : m, next: nextMatch(d, now), ls: ls, d: d, test: false};
  }

  // MARK: - Testläget: påhittade exempeldata, bara för att se hur varje läge ser ut

  function testSituation(name, now) {
    var crest = 'https://a.espncdn.com/i/teamlogos/soccer/500/83.png', rival = 'https://a.espncdn.com/i/teamlogos/soccer/500/86.png';
    var start = name === 'pre' ? now + (5 * 3600 + 43 * 60 + 12) * 1000 : now - 63 * 60000;
    var m = {title: 'Real Madrid – Barcelona', competition: 'LaLiga', rival_logo: rival, start: start, stop: start + 7200000,
      channels: ['TESTKANAL 1', 'TESTKANAL 2', 'TESTKANAL 3']};
    var stats = function (a, b, c, e, f) { return {possessionPct: a, totalShots: b, shotsOnTarget: c, wonCorners: e, foulsCommitted: f}; };
    var score = {live: [1, 2], goal: [1, 3], half: [0, 1], win: [1, 3], draw: [2, 2], loss: [2, 1]}[name] || [0, 0];
    var ls = {state: name === 'win' || name === 'draw' || name === 'loss' ? 'post' : name === 'pre' ? 'pre' : 'in',
      clock: name === 'half' ? "45'" : "63'", detail: name === 'half' ? 'HT' : name === 'win' || name === 'draw' || name === 'loss' ? 'FT' : "63'",
      home: {name: 'Real Madrid', score: score[0], barca: false, logo: rival, stats: stats('44.1', '7', '3', '2', '11')},
      away: {name: 'Barcelona', score: score[1], barca: true, logo: crest, stats: stats('55.9', '12', '6', '5', '8')},
      goals: [{min: "18'", who: 'Testspelare A', barca: true}, {min: "41'", who: 'Testspelare B', barca: false}, {min: "57'", who: 'Testspelare C', barca: true}],
      events: [{min: "18'", who: 'Testspelare A', kind: 'goal', barca: true}, {min: "33'", who: 'Testspelare D', kind: 'yellow', barca: false},
        {min: "41'", who: 'Testspelare B', kind: 'goal', barca: false}, {min: "57'", who: 'Testspelare C', kind: 'goal', barca: true}],
      venue: 'Testarena', start: start};
    var d = {crest: crest, updated: now, matches: [m],
      table: {league: 'LaLiga', rows: [{rank: 1, short: 'Barcelona', points: 36, played: 13, barca: true}, {rank: 2, short: 'Testlag A', points: 34, played: 14},
        {rank: 3, short: 'Testlag B', points: 33, played: 14}, {rank: 4, short: 'Testlag C', points: 27, played: 14}, {rank: 5, short: 'Testlag D', points: 24, played: 14}]},
      form: [{res: 'V', opp: 'Testlag A', score: '2–1', comp: 'LaLiga', date: '2026-11-22T13:00Z'}, {res: 'O', opp: 'Testlag B', score: '1–1', comp: 'Champions League', date: '2026-11-25T17:45Z'},
        {res: 'F', opp: 'Testlag C', score: '0–1', comp: 'LaLiga', date: '2026-11-08T20:00Z'}]};
    if (name === 'goal' && celebrateUntil < now - 2000) { celebrateUntil = now + GOAL_MS; if (opt('sound')) horn(); if (opt('goal') && window.Festive && Festive.goal) Festive.goal(); }
    var mode = name === 'goal' ? (celebrateUntil > now ? 'goal' : 'live') : name;
    if (mode === 'none') { m.start = now + 3 * 86400000 + 4 * 3600000; m.stop = m.start + 7200000; }
    return {mode: mode, match: mode === 'none' ? null : m, next: m, ls: mode === 'none' || mode === 'pre' ? null : ls, d: d, test: true};
  }

  // MARK: - Bygget

  function block(parent, x, y, w, title, right) {
    var b = el('div', 'o3-block b3-block' + (right ? ' n3-right' : ''), parent);
    b.style.left = x + 'px'; b.style.top = y + 'px'; b.style.width = w + 'px';
    el('div', 'o3-title', b, title);
    el('div', 'o3-rule', b);
    return {box: b, title: b.firstChild, body: el('div', 'o3-body', b)};
  }

  function build(hud) {
    els = {};
    els.name = el('div', 'b3-name', hud);
    els.name.innerHTML = 'O.R.T.I. <span>–</span> BARÇA INTELLIGENCE';
    els.mode = el('div', 'b3-mode', hud);
    els.test = el('div', 'b3-test', hud, 'TESTLÄGE · EXEMPELDATA');
    els.time = el('div', 'b3-time', hud);
    els.date = el('div', 'b3-date', hud);
    // Mitten: emblemet (ett, eller två på matchdagen) och raden under
    els.center = el('div', 'b3-center', hud);
    els.crestA = el('div', 'b3-crest a', els.center);
    els.crestB = el('div', 'b3-crest b', els.center);
    els.score = el('div', 'b3-score', els.center);
    els.headline = el('div', 'b3-headline', hud);
    els.big = el('div', 'b3-big', hud);
    els.sub = el('div', 'b3-sub', hud);
    // Sidorna
    els.panels = el('div', 'o3-panels b3-panels', hud);
    els.left1 = block(els.panels, 92, 250, 420, '');
    els.left2 = block(els.panels, 92, 640, 420, '');
    els.right1 = block(els.panels, 1408, 250, 420, '', true);
    els.right2 = block(els.panels, 1408, 640, 420, '', true);
    els.motto = el('div', 'b3-motto', hud, 'MÉS QUE UN CLUB');
    els.stale = el('div', 'b3-stale', hud);
    // Målet: stort, ovanpå allt
    els.goal = el('div', 'b3-goal', hud);
    els.goal.innerHTML = '<b>GOOOOOL!</b><span></span>';
    lastKey = '';
  }

  /** Ett emblem som bild (ESPN:s, som Barça-rutan), i en ram som vrids i 3D med CSS. */
  function crest(box, url) {
    if (!url || !opt('crest')) { box.style.display = 'none'; box.innerHTML = ''; box.removeAttribute('data-url'); return; }
    box.style.display = '';
    if (box.getAttribute('data-url') === url) return;
    box.setAttribute('data-url', url);
    box.innerHTML = '';
    var img = el('img', '', box);
    img.onerror = function () { box.style.display = 'none'; };
    img.src = url;
  }

  // MARK: - Visa

  function setText(e, s) { if (e.textContent !== s) e.textContent = s; }
  function setHtml(e, s) { if (e._h !== s) { e._h = s; e.innerHTML = s; } }
  function show(e, on) { e.style.display = on ? '' : 'none'; }
  function cls(e, c) { if (e.className !== c) e.className = c; }

  function fill(b, title, html) {
    if (!html) { show(b.box, false); return; }
    show(b.box, true);
    setText(b.title, title);
    setHtml(b.body, html);
  }

  function formHtml(d) {
    var f = (d && d.form) || [], html = '';
    for (var i = f.length - 1, n = 0; i >= 0 && n < 5; i--, n++) {
      var r = f[i], dt = r.date ? new Date(r.date) : null;
      html += '<div class="b3-row"><i class="b3-res r' + esc(r.res) + '">' + esc(r.res) + '</i><span class="opp">' + esc(r.opp) + (r.home === false ? ' (B)' : '') +
        '</span><b>' + esc(r.score) + '</b><em>' + esc((r.comp || '').toUpperCase()) + (dt ? ' · ' + dt.getDate() + ' ' + MON3[dt.getMonth()] : '') + '</em></div>';
    }
    return html;
  }

  function tableHtml(d) {
    var t = d && d.table, rows = (t && t.rows) || [], html = '', shownBarca = false;
    if (!rows.length || !opt('table')) return '';
    for (var i = 0; i < rows.length && i < 5; i++) { html += tRow(rows[i]); if (rows[i].barca) shownBarca = true; }
    if (!shownBarca) for (i = 5; i < rows.length; i++) if (rows[i].barca) html += tRow(rows[i]);
    return '<div class="b3-thead"><span>#</span><span class="t">' + esc((t.league || '').toUpperCase()) + '</span><span>M</span><span>P</span></div>' + html;
  }
  function tRow(r) {
    return '<div class="b3-trow' + (r.barca ? ' me' : '') + '"><span>' + r.rank + '</span><span class="t">' + esc(r.short || r.team) + '</span><span>' + (r.played || '') +
      '</span><span class="p">' + r.points + '</span></div>';
  }

  function channelsHtml(m) {
    if (!m || !m.channels || !m.channels.length || !opt('channels')) return '';
    var html = '';
    for (var i = 0; i < m.channels.length && i < 6; i++) html += '<div class="b3-chan">' + esc(m.channels[i]) + '</div>';
    return html;
  }

  function eventsHtml(ls, goalsOnly) {
    var ev = (ls && (goalsOnly ? ls.goals : ls.events)) || [], html = '';
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i], kind = goalsOnly ? 'goal' : e.kind;
      if (goalsOnly === false && kind === 'goal') continue;
      html += '<div class="b3-ev' + (e.barca ? ' me' : '') + '"><em>' + esc(e.min) + '</em><i class="k ' + kind + '"></i><span>' + esc(e.who || (kind === 'goal' ? 'Mål' : 'Kort')) +
        (e.own ? ' (självmål)' : e.pen ? ' (straff)' : '') + '</span></div>';
    }
    return html;
  }

  function statsHtml(ls) {
    if (!ls || !opt('stats')) return '';
    var me = ls.home.barca ? ls.home : ls.away, them = ls.home.barca ? ls.away : ls.home, html = '';
    if (!me.stats || !them.stats) return '';
    for (var i = 0; i < STAT_NAMES.length; i++) {
      var k = STAT_NAMES[i][0], a = me.stats[k], b = them.stats[k];
      if (a === undefined || b === undefined || a === '' || b === '') continue;   // bara det ESPN faktiskt skickar
      var x = parseFloat(a) || 0, y = parseFloat(b) || 0, share = x + y > 0 ? x / (x + y) : 0.5;
      html += '<div class="b3-stat"><div class="lab"><b>' + Math.round(x) + STAT_NAMES[i][2] + '</b><span>' + STAT_NAMES[i][1] + '</span><b>' + Math.round(y) + STAT_NAMES[i][2] +
        '</b></div><div class="bar"><i style="width:' + (share * 100).toFixed(1) + '%"></i></div></div>';
    }
    return html ? '<div class="b3-statteams"><span>BARÇA</span><span>' + esc(short(them.name).toUpperCase()) + '</span></div>' + html : '';
  }

  function when(ms, now) {
    var d = new Date(ms), days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate())) / 86400000);
    return (days === 0 ? 'I DAG' : days === 1 ? 'I MORGON' : DAY3[d.getDay()] + ' ' + d.getDate() + ' ' + MON3[d.getMonth()]) + ' ' + hm(ms);
  }
  function until(ms, now) {
    var left = Math.max(0, ms - now), dd = Math.floor(left / 86400000), h = Math.floor(left / 3600000) % 24, mm = Math.floor(left / 60000) % 60;
    return dd ? 'OM ' + dd + (dd === 1 ? ' DAG ' : ' DAGAR ') + h + ' H' : 'OM ' + h + ' H ' + two(mm) + ' MIN';
  }

  /** Uppdaterar allt (varje sekund medan skärmsläckaren visas); ger läget till 3D-scenen. */
  function update() {
    var now = Date.now(), s = situation(now), m = s.match, ls = s.ls, d = s.d, mode = s.mode, me, them;
    sitNow = s;
    var t = new Date(now);
    setText(els.time, two(t.getHours()) + ':' + two(t.getMinutes()));
    setText(els.date, DAY3[t.getDay()] + ' ' + t.getDate() + ' ' + MON3[t.getMonth()]);
    show(els.test, s.test);
    var names = {none: 'NÄSTA MATCH', pre: 'MATCHDAG', live: 'LIVE', half: 'HALVTID', goal: 'MÅL', win: 'SLUT · VINST', draw: 'SLUT · OAVGJORT', loss: 'SLUT · FÖRLUST'};
    setText(els.mode, names[mode] + (mode === 'live' && ls && ls.clock ? '  ·  ' + ls.clock : ''));
    var layer = els.center.parentNode && els.center.parentNode.parentNode;
    if (layer) layer.setAttribute('data-barca', mode);

    // Mitten: ett emblem utan match, båda lagens på matchdagen, ställningen mellan dem när matchen har börjat
    var barcaCrest = (d && d.crest) || '';
    if (mode === 'none' || !m) {
      crest(els.crestA, barcaCrest); crest(els.crestB, ''); setText(els.score, '');
      cls(els.center, 'b3-center one');
    } else {
      var homeIsBarca = ls ? ls.home.barca : /^\s*(fc )?barcelona\b/i.test(m.title);
      var rivalLogo = ls ? (ls.home.barca ? ls.away.logo : ls.home.logo) || m.rival_logo : m.rival_logo;
      crest(els.crestA, homeIsBarca ? barcaCrest : rivalLogo);
      crest(els.crestB, homeIsBarca ? rivalLogo : barcaCrest);
      setText(els.score, ls && mode !== 'pre' ? ls.home.score + ' – ' + ls.away.score : 'VS');
      cls(els.center, 'b3-center two' + (ls && mode !== 'pre' ? ' scored' : ''));
    }

    // Raden under mitten
    var head = '', big = '', sub = '';
    if (mode === 'none') {
      var n = s.next;
      if (n) { head = n.title; big = until(n.start, now); sub = when(n.start, now) + (n.competition ? '  ·  ' + n.competition.toUpperCase() : ''); }
      else head = d ? 'INGEN MATCH INLAGD' : 'INGA MATCHDATA ÄN';
    } else if (mode === 'pre') {
      var left = Math.max(0, m.start - now);
      head = m.title;
      big = two(Math.floor(left / 3600000)) + '<i>H</i> ' + two(Math.floor(left / 60000) % 60) + '<i>MIN</i> ' + two(Math.floor(left / 1000) % 60) + '<i>S</i>';
      sub = 'AVSPARK ' + hm(m.start) + (m.competition ? '  ·  ' + m.competition.toUpperCase() : '');
    } else if (ls) {
      head = short(ls.home.name) + '  –  ' + short(ls.away.name);
      sub = mode === 'half' ? 'HALVTID' : mode === 'win' ? 'VISCA BARÇA!' : mode === 'draw' || mode === 'loss' ? 'SLUTRESULTAT' : (ls.clock ? 'MATCHMINUT ' + ls.clock : 'LIVE');
      if (ls.venue && mode !== 'win') sub += '  ·  ' + ls.venue.toUpperCase();
    } else {   // matchen har börjat men ingen liveställning än (offline eller ESPN svarar inte)
      head = m.title; sub = 'MATCHEN PÅGÅR  ·  STÄLLNINGEN SAKNAS JUST NU';
    }
    setText(els.headline, head);
    setHtml(els.big, big);
    setText(els.sub, sub);
    cls(els.sub, 'b3-sub' + (mode === 'win' ? ' visca' : ''));

    // Sidopanelerna
    var panels = opt('panels');
    show(els.panels, panels);
    if (panels) {
      if (mode === 'none') {
        fill(els.left1, 'SENASTE RESULTAT', formHtml(d));
        fill(els.left2, '', '');
        fill(els.right1, 'TABELL', tableHtml(d));
        fill(els.right2, '', '');
      } else if (mode === 'pre') {
        fill(els.left1, 'TÄVLING', m.competition ? '<div class="b3-kv"><b>' + esc(m.competition.toUpperCase()) + '</b></div>' +
          '<div class="b3-kv"><span>AVSPARK</span> <b>' + hm(m.start) + '</b></div>' : '');
        fill(els.left2, 'TV-KANALER', channelsHtml(m));
        fill(els.right1, 'TABELL', tableHtml(d));
        fill(els.right2, 'SENASTE RESULTAT', formHtml(d));
      } else {
        fill(els.left1, 'MÅL', eventsHtml(ls, true));
        fill(els.left2, 'HÄNDELSER', eventsHtml(ls, false));
        fill(els.right1, 'STATISTIK', statsHtml(ls));
        fill(els.right2, 'TABELL', mode === 'win' || mode === 'draw' || mode === 'loss' ? tableHtml(d) : '');
      }
    }

    // Gamla data eller offline: säg det, gissa inte
    var old = d && d.updated && now - d.updated > 6 * 3600000, off = navigator.onLine === false;
    setText(els.stale, s.test ? '' : off ? 'OFFLINE · DATA FRÅN ' + (d && d.updated ? when(d.updated, now) : '–') : old ? 'DATA FRÅN ' + when(d.updated, now) : '');

    // Målet
    var goalOn = mode === 'goal';
    cls(els.goal, 'b3-goal' + (goalOn ? ' on' : ''));
    if (goalOn && ls) {
      var last = null;
      for (var i = ls.goals.length - 1; i >= 0; i--) if (ls.goals[i].barca) { last = ls.goals[i]; break; }
      setText(els.goal.lastChild, last && last.who ? last.who.toUpperCase() + (last.min ? '  ' + last.min : '') : '');
    }

    // Vinst: konfetti och guld en gång per match (inte varje gång skärmsläckaren visas)
    if (mode === 'win' && opt('goal') && m && !celebrated[m.start]) {
      celebrated[m.start] = true;
      if (window.Festive && Festive.goal) Festive.goal();
    }
    var key = mode + (m ? m.start : '');
    lastKey = key;
    return {goal: 'goal', win: 'win', half: 'calm', loss: 'muted'}[mode] || (off ? 'alert' : 'idle');
  }

  // MARK: - Ljud vid mål (av som standard): en kort fanfar med Web Audio, inga ljudfiler

  var audio = null;
  function horn() {
    try {
      var A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      audio = audio || new A();
      var notes = [523.25, 659.25, 783.99, 1046.5], t0 = audio.currentTime + 0.05;
      for (var i = 0; i < notes.length; i++) {
        var o = audio.createOscillator(), g = audio.createGain(), at = t0 + i * 0.16, len = i === notes.length - 1 ? 0.9 : 0.2;
        o.type = 'sawtooth'; o.frequency.value = notes[i];
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.08, at + 0.03); g.gain.exponentialRampToValueAtTime(0.0005, at + len);
        o.connect(g); g.connect(audio.destination); o.start(at); o.stop(at + len + 0.05);
      }
    } catch (e) {}
  }

  return {
    build: build,
    update: update,
    /** Är det matchdag (för automatisk aktivering i home.js)? Från morgonen till dagens slut, även efter matchen. */
    matchDay: function () {
      var d = window.BarcaBox && BarcaBox.data ? BarcaBox.data() : null;
      return !!todays(d, Date.now());
    },
    /** Testläget: 'none', 'pre', 'live', 'goal', 'half', 'win', 'draw', 'loss', eller '' (av). */
    test: function (name) { testMode = name || ''; celebrateUntil = 0; lastKey = ''; },
    testMode: function () { return testMode; },
    now: function () { return sitNow; }
  };
})();
