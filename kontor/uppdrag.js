/*
 * O.R.T.I. Office: Mission Control – arbetsuppgifterna (bara jobbets TV). Källan är Yuris Påminnelser (Apple), bara
 * läsning (Yuris val 2026-11-30): en Genväg på iPhonen hittar påminnelserna i en lista och skickar dem till TV:ns eget
 * ntfy-ämne (fmtv.office.rem, som ankomsthälsningen). TV:n lyssnar med since = senaste id, så det som skickades medan
 * stickan sov kommer fram när Kontor syns igen (ntfy sparar i 12 timmar). Det senast mottagna sparas på TV:n.
 *
 * Formatet (en rad per påminnelse, fälten åtskilda med ¦ eller |; först gärna en rad "ORTI¦Listans namn"):
 *   titel ¦ förfallodatum (ISO 8601, kan vara tomt) ¦ prioritet (Hög/Medel/Låg/Ingen) ¦ flaggad (Ja/Nej)
 *   ¦ slutförd (Ja/Nej) ¦ slutförandedatum
 * Flaggad = dagens prioritering. "#pågår" i titeln (eller ▶ först) = pågående. Svenska och engelska värden går båda.
 *
 * Status och färg: cyan planerad, blå pågående, grön klar, orange förfaller inom fyra timmar, röd försenad.
 * Ändras i Påminnelser, inte här. Integritetsläget: bara "Uppdrag 1, 2 …" på skärmen. ES5.
 */
var Uppdrag = (function () {
  'use strict';

  var STORE = 'fmtv.office.tasks', REM = 'fmtv.office.rem', MAX = 60, SOON = 4 * 3600000;
  var RELAY = (window.CONFIG && CONFIG.relay) || 'https://ntfy.sh/';   // som koppla.js
  var db = {v: 2, items: [], rev: 0, at: 0, list: ''};
  try { var o = JSON.parse(localStorage.getItem(STORE)); if (o && o.items && o.v === 2) db = o; } catch (e) {}
  var rem = {};
  try { rem = JSON.parse(localStorage.getItem(REM)) || {}; } catch (e) { rem = {}; }
  var P = null, lastKey = '';

  function save() {
    db.rev = (db.rev || 0) + 1;
    try { localStorage.setItem(STORE, JSON.stringify(db)); } catch (e) {}
    lastKey = '';
    render();
    Office.emit('tasks', stats());
  }
  function remSave() { try { localStorage.setItem(REM, JSON.stringify(rem)); } catch (e) {} }

  function clip(s, n) { return String(s || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n); }

  /** Färgen just nu: done, late, soon, doing eller plan. */
  function status(x, t) {
    t = t || Date.now();
    if (x.s === 'done') return 'done';
    if (x.due && x.due < t) return 'late';
    if (x.due && x.due - t <= SOON) return 'soon';
    return x.s === 'doing' ? 'doing' : 'plan';
  }
  var ORDER = {late: 0, soon: 1, doing: 2, plan: 3, done: 4};

  function sorted() {
    var t = Date.now();
    return db.items.slice().sort(function (a, b) {
      var sa = status(a, t), sb = status(b, t);
      if (sa !== sb) return ORDER[sa] - ORDER[sb];
      if (!!a.today !== !!b.today) return a.today ? -1 : 1;
      if (a.p !== b.p) return a.p - b.p;
      if ((a.due || 9e15) !== (b.due || 9e15)) return (a.due || 9e15) - (b.due || 9e15);
      return a.at - b.at;
    });
  }

  function today() { return Office.now().ymd; }
  function stats() {
    var t = Date.now(), d = today(), r = {total: 0, done: 0, doneToday: 0, left: 0, late: 0, soon: 0, doing: 0, prio: 0};
    for (var i = 0; i < db.items.length; i++) {
      var x = db.items[i], s = status(x, t);
      r.total++;
      if (s === 'done') { r.done++; if (x.doneAt && Office.now(x.doneAt).ymd === d) r.doneToday++; continue; }
      r.left++;
      if (s === 'late') r.late++;
      if (s === 'soon') r.soon++;
      if (x.s === 'doing') r.doing++;
      if (x.today || x.p === 1) r.prio++;
    }
    return r;
  }

  // MARK: - Påminnelser (iPhonen → ntfy → TV:n)

  /** TV:ns eget ämne för Påminnelser; skapas första gången (bara den som har adressen kan skicka). */
  function topic() {
    if (!rem.topic) {
      var abc = 'abcdefghijkmnpqrstuvwxyz23456789', t = '', b = null;
      try { b = new Uint8Array(12); window.crypto.getRandomValues(b); } catch (e) { b = null; }
      for (var i = 0; i < 12; i++) t += abc.charAt((b ? b[i] : Math.floor(Math.random() * 256)) % abc.length);
      rem.topic = 'orti-rem-' + t;
      remSave();
    }
    return rem.topic;
  }
  function url() { return RELAY + topic(); }

  function yes(v) { return /^(ja|yes|true|1|sant)$/i.test(String(v || '').trim()); }
  function prio(v) {
    v = String(v || '').trim().toLowerCase();
    if (/^(hög|high|!!!|1)$/.test(v)) return 1;
    if (/^(låg|low|!|9)$/.test(v)) return 3;
    return 2;
  }
  function when(v) {
    v = String(v || '').trim();
    if (!v) return null;
    var t = Date.parse(v);
    if (isNaN(t)) t = Date.parse(v.replace(' ', 'T'));
    return isNaN(t) ? null : t;
  }
  function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return 'r' + (h >>> 0).toString(36); }

  /** Texten från Genvägen → uppgifter; null om det inte ser ut som en lista. */
  function parse(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n'), items = [], list = '', seen = {};
    for (var i = 0; i < lines.length && items.length < MAX; i++) {
      var ln = lines[i].replace(/^\s+|\s+$/g, '');
      if (!ln) continue;
      var f = ln.split(/\s*[¦|\t]\s*/);
      if (/^ORTI$/i.test(f[0])) { list = clip(f[1], 40); continue; }
      var t = clip(f[0], 120);
      if (!t) continue;
      var doing = /#pågår|#pagar|#doing/i.test(t) || /^▶/.test(t);
      t = clip(t.replace(/#pågår|#pagar|#doing/ig, '').replace(/^▶\s*/, ''), 80) || 'Uppdrag';
      var due = when(f[1]), done = yes(f[4]);
      var id = hash(t + '|' + (due || ''));
      while (seen[id]) id += 'x';
      seen[id] = 1;
      items.push({id: id, t: t, p: prio(f[2]), today: yes(f[3]), due: due, s: done ? 'done' : doing ? 'doing' : 'plan',
        doneAt: done ? when(f[5]) || Date.now() : 0, at: 0});
    }
    return items.length || list ? {items: items, list: list} : null;
  }

  function receive(text, at) {
    var r = parse(text);
    if (!r) return false;
    // Ugglan (kontor/uggla.js): ett uppdrag som var öppet och nu är markerat klart är ett bekräftat resultat → Klart.
    if (window.OrtiUgglaLage && db.items && db.items.length) {
      var was = {}, nu = null;
      for (var wi = 0; wi < db.items.length; wi++) was[db.items[wi].id] = db.items[wi].s;
      for (var ni = 0; ni < r.items.length; ni++) if (r.items[ni].s === 'done' && was[r.items[ni].id] && was[r.items[ni].id] !== 'done') { nu = r.items[ni]; break; }
      if (nu) OrtiUgglaLage.klart('Klart: ' + nu.t + '.');
    }
    db.items = r.items;
    db.list = r.list || db.list || '';
    db.at = at || Date.now();
    save();
    return true;
  }

  var es = null, esOld = null, NTFY = 'https://ntfy.sh/';
  function listen() {
    if (!window.EventSource || !Office.enabled() || !Office.mod('mission')) return;
    if (es) { try { es.close(); } catch (e) {} }
    if (esOld) { try { esOld.close(); } catch (e) {} }
    es = new EventSource(url() + '/sse?since=' + (rem.lastId ? encodeURIComponent(rem.lastId) : '12h'));
    es.onmessage = function (e) { message(e, true); };
    // Under bytet till egen server (proxy/relay): Macen och genvägen kan fortfarande skicka till ntfy.sh. Lyssna där
    // också; listan med senast tid vinner (db.at), så samma lista två gånger gör inget.
    esOld = RELAY !== NTFY ? new EventSource(NTFY + topic() + '/sse?since=12h') : null;
    if (esOld) esOld.onmessage = function (e) { message(e, false); };
  }
  function message(e, mine) {
    var m = null;
    try { m = JSON.parse(e.data); } catch (x) { return; }
    if (!m || m.event !== 'message') return;
    if (mine && m.id) { rem.lastId = m.id; remSave(); }
    var at = m.time ? m.time * 1000 : Date.now();
    if (at < (db.at || 0)) return;   // äldre än det vi har
    if (m.attachment && m.attachment.url && /^https:\/\//.test(m.attachment.url)) {   // lång lista: ntfy gör den till en bilaga
      var x = new XMLHttpRequest();
      try {
        x.open('GET', m.attachment.url, true);
        x.timeout = 15000;
        x.onload = function () { if (x.status === 200) receive(x.responseText, at); };
        x.send();
      } catch (er) {}
      return;
    }
    receive(m.message, at);
  }

  // MARK: - Panelen

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  var WD = ['sön', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör'];
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function dueText(ms, t) {
    var d = new Date(ms), n = new Date(t), hm = two(d.getHours()) + ':' + two(d.getMinutes());
    var days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 86400000);
    if (days === 0) return 'idag ' + hm;
    if (days === 1) return 'i morgon ' + hm;
    if (days === -1) return 'i går ' + hm;
    return WD[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1);
  }
  var LABEL = {late: 'FÖRSENAD', soon: 'SNART', doing: 'PÅGÅR', plan: 'PLANERAD', done: 'KLAR'};

  function render() {
    if (!P) return;
    var t = Date.now(), r = stats(), key = JSON.stringify([db.rev, Office.privacy(), Math.floor(t / 60000), P.root.style.maxHeight, P.root.offsetHeight > 0]);
    if (key === lastKey) return;
    lastKey = key;
    var stale = db.at && t - db.at > 8 * 3600000;
    P.stamp.textContent = (db.at ? (stale ? 'INAKTUELL ' : 'PÅMINNELSER ') + hm(db.at) : 'VÄNTAR') + '  ·  ' + r.doneToday + ' KLARA';
    P.body.innerHTML = '';
    var counts = el('div', 'o-counts', P.body);
    function c(n, label, cls) { var b = el('span', 'o-c ' + cls, counts); el('b', '', b, String(n)); el('i', '', b, label); }
    c(r.prio, 'PRIO', 'prio');
    c(r.doing, 'PÅGÅR', 'doing');
    c(r.left, 'KVAR', 'left');
    c(r.late, 'FÖRSENADE', r.late ? 'late' : 'zero');
    if (!db.items.length) {
      el('div', 'o-none', P.body, db.at ? 'Inga öppna påminnelser' + (db.list ? ' i ' + db.list : '') + '.' :
        'Väntar på Påminnelser från iPhonen (Genvägen "O.R.T.I. uppdrag", se O.R.T.I. Connect → Office).');
      return;
    }
    var l = sorted(), max = 5, list;
    for (; max >= 1; max--) {   // så många som ryms på platsen
      if (list) P.body.removeChild(list);
      list = rows(l, t, r, max);
      var mh = parseInt(P.root.style.maxHeight, 10);
      if (!mh || !P.root.offsetHeight || P.root.scrollHeight <= mh + 1) break;
    }
  }

  function rows(l, t, r, max) {
    var list = el('div', 'o-tasks', P.body), shown = 0, n = 0;
    for (var i = 0; i < l.length && shown < max; i++) {
      var x = l[i], s = status(x, t);
      if (s === 'done' && !(x.doneAt && Office.now(x.doneAt).ymd === today())) continue;
      n++;
      var row = el('div', 'o-task ' + s + (x.today || x.p === 1 ? ' prio' : ''), list);
      el('span', 'o-bar', row);
      var b = el('span', 'o-b', row);
      el('span', 'o-n', b, Office.privacy() ? 'Uppdrag ' + n : x.t);
      el('span', 'o-w', b, LABEL[s] + (x.due ? '  ·  ' + dueText(x.due, t) : '') + (x.p === 1 ? '  ·  HÖG' : ''));
      shown++;
    }
    var rest = r.left - Math.min(r.left, shown);
    if (rest > 0) el('div', 'o-more', list, '+ ' + rest + ' till');
    return list;
  }

  function init() {
    if (P || !window.OfficeView) return;
    P = OfficeView.panel('mission', 'MISSION CONTROL');
    OfficeView.register('mission', P.root);
    render();
    setInterval(function () { render(); }, 30000);
    Office.on('settings', function () { lastKey = ''; render(); listen(); });
    setTimeout(listen, 3000);
    // Ny anslutning efter sömnen: det som skickades medan stickan sov hämtas (since = senaste id).
    document.addEventListener('visibilitychange', function () { if (!document.hidden) listen(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else setTimeout(init, 0);

  return {
    list: function () { return db.items.slice(); },
    /** Kort form till mobilen: [id, titel, prio, status, deadline, idag, klarTid]. */
    compact: function () {
      var l = sorted(), out = [];
      for (var i = 0; i < l.length; i++) { var x = l[i]; out.push([x.id, x.t, x.p, x.s, x.due || 0, x.today ? 1 : 0, x.doneAt || 0]); }
      return out;
    },
    status: status,
    stats: stats,
    /** OK på Mission Control: vad som är kvar, i ord (integritetsläget: bara antal). */
    summary: function () {
      var r = stats(), l = sorted(), t = Date.now(), first = null;
      for (var i = 0; i < l.length; i++) if (status(l[i], t) !== 'done') { first = l[i]; break; }
      if (!db.at) return 'Jag har inte fått någon lista från Påminnelser än.';
      if (!r.left) return 'Du har inga öppna arbetsuppgifter. ' + (r.doneToday ? 'Du har slutfört ' + r.doneToday + ' i dag.' : '');
      var s = 'Du har ' + r.left + (r.left === 1 ? ' arbetsuppgift' : ' arbetsuppgifter') + ' kvar';
      if (r.late) s += ', varav ' + r.late + ' försenade';
      s += '.';
      if (first && !Office.privacy()) s += ' Viktigast just nu: ' + first.t + '.';
      if (r.doneToday) s += ' Slutförda i dag: ' + r.doneToday + '.';
      return s;
    },
    /** Påminnelser: adressen Genvägen skickar till, när listan kom senast, antal och listans namn. */
    source: function () { return {url: url(), at: db.at || 0, n: db.items.length, list: db.list || ''}; },
    /** Tester och felsökning: som ett meddelande från Genvägen. */
    _receive: receive,
    parse: parse
  };
})();
