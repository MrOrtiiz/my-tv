/*
 * O.R.T.I. Office: systemövervakning (bara jobbets TV). En kompakt panel med:
 *
 *   NÄT          webbläsarens egen uppkopplingsstatus
 *   SVARSTID     en riktig förfrågan mot kontrollpunkten (Office sys.target, standard ntfy.sh:s hälsosida, gratis)
 *                var sys.every sekund (standard 60), med svarstiden i millisekunder
 *   KALENDER, TRAFIK, VÄDER, RÖST   de befintliga tjänsterna, ur deras senaste riktiga svar
 *
 * Färger: grön fungerar, orange försämrad, röd driftstörning, grå okänd. Grönt visas bara när ett svar faktiskt har
 * kommit: innan första kontrollen, och för det som inte går att kontrollera, är det grått. Störningar visas som en
 * rad med tiden de började. Blir något rött: en diskret notis på skärmen och en mening från O.R.T.I. (typen 'system'),
 * högst en gång i timmen per tjänst. ES5.
 */
var OfficeSystem = (function () {
  'use strict';

  var P = null, lastCheck = 0, ms = 0, fails = 0, okOnce = false, timer = 0, busy = false;
  var since = {};   // tjänst → när den blev röd
  var prev = {};    // tjänst → förra nivån
  var NAME = {net: 'Nät', ping: 'Svarstid', kal: 'Kalender', trafik: 'Trafik', vader: 'Väder', rost: 'Röst'};

  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(t) { var d = new Date(t); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function check() {
    clearTimeout(timer);
    timer = setTimeout(check, Math.max(15, +Office.get('sys.every') || 60) * 1000);
    if (busy || document.hidden) return;
    var u = String(Office.get('sys.target') || '');
    if (!/^https:\/\//.test(u)) return;
    busy = true;
    var t0 = Date.now(), x = new XMLHttpRequest(), over = false;
    function end(ok) {
      if (over) return;
      over = true;
      busy = false;
      lastCheck = Date.now();
      if (ok) { ms = lastCheck - t0; fails = 0; okOnce = true; } else fails++;
      render();
    }
    try {
      x.open('GET', u + (u.indexOf('?') < 0 ? '?' : '&') + 't=' + t0, true);
      x.timeout = 8000;
      x.onload = function () { end(x.status >= 200 && x.status < 400); };
      x.onerror = x.ontimeout = function () { end(false); };
      x.send();
    } catch (e) { end(false); }
  }

  /** Varje tjänst: {id, lvl (ok|warn|bad|unk), txt}. */
  function services() {
    var t = Date.now(), out = [], online = navigator.onLine !== false;
    out.push({id: 'net', lvl: online ? (lastCheck ? (fails >= 2 ? 'bad' : 'ok') : 'unk') : 'bad', txt: online ? (lastCheck && fails >= 2 ? 'INGEN KONTAKT' : lastCheck ? 'ANSLUTEN' : 'KONTROLLERAS') : 'FRÅNKOPPLAD'});
    if (!lastCheck) out.push({id: 'ping', lvl: 'unk', txt: 'EJ KONTROLLERAD'});
    else if (fails >= 2) out.push({id: 'ping', lvl: 'bad', txt: 'SVARAR INTE'});
    else if (fails === 1) out.push({id: 'ping', lvl: 'warn', txt: 'MISSADE SENASTE'});
    else out.push({id: 'ping', lvl: ms < 600 ? 'ok' : ms < 2000 ? 'warn' : 'bad', txt: ms + ' MS'});

    var k = window.Kalender && Kalender.health ? Kalender.health() : null;
    if (!k || !k.linked) out.push({id: 'kal', lvl: 'unk', txt: 'EJ KOPPLAD'});
    else if (k.err) out.push({id: 'kal', lvl: k.at && t - k.at < 60 * 60000 ? 'warn' : 'bad', txt: 'FEL VID HÄMTNING'});
    else if (k.at) out.push({id: 'kal', lvl: t - k.at < 20 * 60000 ? 'ok' : 'warn', txt: 'HÄMTAD ' + hm(k.at)});
    else out.push({id: 'kal', lvl: 'unk', txt: 'VÄNTAR'});

    var tr = window.Trafik && Trafik.health ? Trafik.health() : null;
    if (!tr || !tr.key) out.push({id: 'trafik', lvl: 'unk', txt: tr ? 'INGEN NYCKEL' : 'SAKNAS'});
    else if (!tr.hours) out.push({id: 'trafik', lvl: tr.at && t - tr.at < 24 * 3600000 ? 'ok' : 'unk', txt: 'VILAR' + (tr.at ? ' · ' + hm(tr.at) : '')});
    else if (tr.err) out.push({id: 'trafik', lvl: 'bad', txt: 'SVARAR INTE'});
    else if (tr.at) out.push({id: 'trafik', lvl: t - tr.at < 15 * 60000 ? 'ok' : 'warn', txt: 'HÄMTAD ' + hm(tr.at)});
    else out.push({id: 'trafik', lvl: 'unk', txt: 'VÄNTAR'});

    var wa = window.Data ? Data.weatherAt : 0;
    if (!wa) out.push({id: 'vader', lvl: 'unk', txt: 'VÄNTAR'});
    else out.push({id: 'vader', lvl: t - wa < 90 * 60000 ? 'ok' : t - wa < 4 * 3600000 ? 'warn' : 'bad', txt: 'HÄMTAT ' + hm(wa)});

    var r = window.Orti && Orti.health ? Orti.health() : null;
    if (!r || !r.voice) out.push({id: 'rost', lvl: 'unk', txt: r ? 'INGEN RÖST' : 'SAKNAS'});
    else if (r.errAt && r.errAt > (r.okAt || 0)) out.push({id: 'rost', lvl: 'warn', txt: 'FEL ' + hm(r.errAt)});
    else if (r.okAt) out.push({id: 'rost', lvl: 'ok', txt: 'TALADE ' + hm(r.okAt)});
    else out.push({id: 'rost', lvl: 'unk', txt: 'EJ PROVAD'});
    return out;
  }

  var RANK = {bad: 3, warn: 2, unk: 1, ok: 0};
  function worst(l) { var w = 'ok', any = false; for (var i = 0; i < l.length; i++) { if (RANK[l[i].lvl] > RANK[w]) w = l[i].lvl; if (l[i].lvl !== 'unk') any = true; } return any ? w : 'unk'; }

  /** Nya störningar: notis och O.R.T.I., högst en gång i timmen per tjänst. */
  function watch(l) {
    var t = Date.now();
    for (var i = 0; i < l.length; i++) {
      var s = l[i], was = prev[s.id];
      if (s.lvl === 'bad' && was !== 'bad') {
        since[s.id] = t;
        if (was && was !== 'unk') {   // bara efter att ha fungerat (eller varit försämrad) i den här starten
          if (window.FreeMyTV && FreeMyTV.toast) FreeMyTV.toast('Driftstörning: ' + NAME[s.id].toLowerCase() + '.');
          if (window.Orti && Orti.notify) Orti.notify('Driftstörning. ' + NAME[s.id] + ' svarar inte.', {kind: 'system', key: 'sys-' + s.id, gap: 3600000, prio: 4});
          Office.emit('priority', {id: 'system', until: t + 10 * 60000});
          if (window.OfficeView && OfficeView.show) OfficeView.show('system', 10 * 60000);   // syns annars bara på fråga
        }
      }
      if (s.lvl !== 'bad') delete since[s.id];
      prev[s.id] = s.lvl;
    }
  }

  function line() {
    var l = services(), bad = [], warn = [];
    for (var i = 0; i < l.length; i++) { if (l[i].lvl === 'bad') bad.push(NAME[l[i].id]); else if (l[i].lvl === 'warn') warn.push(NAME[l[i].id]); }
    return bad.length ? 'Driftstörning: ' + bad.join(', ').toLowerCase() + '.' : warn.length ? 'Allt fungerar, men ' + warn.join(', ').toLowerCase() + ' är försämrat.'
      : 'Alla system fungerar.' + (lastCheck && !fails ? ' Svarstid ' + ms + ' millisekunder.' : '');
  }

  var lastSummary = null;
  function render() {
    var l = services();
    watch(l);
    var w = worst(l);
    lastSummary = {lvl: w, at: lastCheck, ms: lastCheck && !fails ? ms : null, svc: l};
    Office.emit('system', lastSummary);
    if (!P) return;
    P.stamp.textContent = lastCheck ? 'KONTROLL ' + hm(lastCheck) : 'EJ KONTROLLERAT';
    P.root.setAttribute('data-lvl', w);
    P.body.innerHTML = '';
    var grid = el('div', 'o-sys', P.body);
    for (var i = 0; i < l.length; i++) {
      var r = el('div', 'o-svc ' + l[i].lvl, grid);
      el('span', 'o-led', r);
      el('span', 'o-k', r, NAME[l[i].id].toUpperCase());
      el('span', 'o-v', r, l[i].txt);
    }
    var outs = [];
    for (var id in since) if (since.hasOwnProperty(id)) outs.push(NAME[id] + ' sedan ' + hm(since[id]));
    el('div', 'o-outage' + (outs.length ? ' on' : ''), P.body, outs.length ? 'DRIFTSTÖRNING  ·  ' + outs.join(', ') : 'INGA KÄNDA STÖRNINGAR');
  }

  function init() {
    if (P || !window.OfficeView) return;
    P = OfficeView.panel('system', 'SYSTEM  ::  STATUS');
    OfficeView.register('system', P.root);
    render();
    setTimeout(check, 4000);
    setInterval(render, 15000);
    window.addEventListener('online', function () { check(); });
    window.addEventListener('offline', function () { fails = Math.max(fails, 2); render(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - lastCheck > 60000) check(); });
    Office.on('settings', function () { check(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);

  return {
    check: check,
    services: services,
    /** OK på Systemstatus: kontrollerar nu och säger läget en stund efteråt. */
    checkAndTell: function () {
      check();
      setTimeout(function () { if (window.Orti && Orti.say) Orti.say(line()); }, 3500);
    },
    /** Läget i en mening (O.R.T.I. svarar med den). */
    line: line,
    /** Kort sammanfattning till mobilen: {lvl, at, ms, svc: [{id, lvl, txt}]}. */
    summary: function () { return lastSummary; }
  };
})();
