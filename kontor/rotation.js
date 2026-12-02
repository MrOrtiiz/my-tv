/*
 * O.R.T.I. Office: panelerna på startsidan och rotationen mellan dem (bara jobbets TV, Kontrollrum v4).
 *
 * Sju platser, tre i varje spalt (som i layoutförslaget): ltop, lmid, lbot till vänster och rtop, rmid, rbot till
 * höger, och cbot mitt nere över Favoriter (Spotify; Favoriter syns igen när fjärren går ner till dem). Varje plats har en lista med innehåll (Office-inställningen rotate.slots); med fler än ett byter platsen
 * innehåll var rotate.secs sekund (av med mod.rotate eller en lista med bara ett). En viktig händelse (Office.emit
 * 'priority', t.ex. ett möte om mindre än tio minuter) visar sitt innehåll direkt och håller kvar det så länge den
 * gäller, om rotate.pause är på.
 *
 * Innehållet är de nya panelerna (agenda, mission, system, perf, arshjul, arenden) och fyra befintliga rutor: atmos (#wxtop), barca
 * (#barca), traffic (#trafik) och spotify (#spotify, bara medan Spotify spelar; egen plats i mitten till höger, tonas inte i Lunch Mode). De befintliga flyttas bara med CSS (office.css) och göms med klassen o-off.
 * En tom plats lämnar sitt utrymme: rutan ovanför växer ner till spaltens botten, och rutan under (längst ner) flyttar
 * upp till mittplatsen. OfficeView.show(id, ms) visar något en stund (Systemstatus när Yuri frågar om den).
 * Klockan och ringarna rörs aldrig. Medan Office visar sina paneler göms v4:s System, Cykler och Vecka (holo4.js frågar
 * OfficeView.hideNode) och den gamla kalenderrutan (agendan ersätter den). ES5.
 */
var OfficeView = (function () {
  'use strict';

  var SLOTS = ['ltop', 'lmid', 'lbot', 'rtop', 'rmid', 'rbot', 'cbot'];
  var GEO = {   // 1920 × 1080; spalterna som v4:s noder (x 64 och 1426, 430 breda)
    ltop: {x: 64, y: 112, h: 360}, lmid: {x: 64, y: 500, h: 280}, lbot: {x: 64, y: 808, h: 232},
    rtop: {x: 1426, y: 112, h: 420}, rmid: {x: 1426, y: 560, h: 236}, rbot: {x: 1426, y: 824, h: 216},
    cbot: {x: 745, y: 868, h: 190}   // mitten nere, över Favoriter (som syns igen när fjärren går ner till dem)
  };
  var EXISTING = {atmos: 'wxtop', barca: 'barca', traffic: 'trafik', spotify: 'spotify'};
  var NAMES = {agenda: 'Agenda', mission: 'Mission Control', system: 'Systemstatus', perf: 'Produktivitet',
    atmos: 'Atmosfär (väder)', barca: 'Barça', traffic: 'Trafik hem', spotify: 'Spotify', arshjul: 'Årshjul', arenden: 'HUL-ärenden'};
  var panels = {};      // id → {el, has()}
  var shown = {};       // plats → id som syns
  var idx = {};         // plats → index i listan
  var lastTurn = {};    // plats → när den bytte senast
  var prio = {};        // id → till när (ms)
  var where = {};       // id → plats just nu
  var temp = null;      // {id, slot, until}: visas en stund (show)
  var BOTTOM = 1040;    // spalternas nederkant

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function hasClass(e, c) { return e && (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0; }
  function setClass(e, c, on) {
    if (!e) return;
    if (on && !hasClass(e, c)) e.className = (e.className + ' ' + c).replace(/^\s+/, '');
    else if (!on && hasClass(e, c)) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }

  /** En ny panel i v4:s nodstil: rubrikband med namn, stämpel till höger, innehåll med en tunn linje till vänster. */
  function panel(id, name) {
    var host = document.getElementById('home') || document.getElementById('stage');
    var root = el('div', 'onode', host);
    root.id = 'o-' + id;
    var head = el('div', 'head', root);
    var tag = el('span', 'name', head, name);
    var stamp = el('span', 'stamp', head);
    var body = el('div', 'body', root);
    return {root: root, tag: tag, stamp: stamp, body: body};
  }

  /** En modul anmäler sin panel: has() säger om den har något att visa (annars hoppar rotationen över den). */
  function register(id, el2, has) { panels[id] = {el: el2, has: has || function () { return true; }}; place(); }

  function active() { return hasClass(document.body, 'office-on') && hasClass(document.body, 'office-v4') && hasClass(document.body, 'v4'); }

  function elOf(id) { return panels[id] ? panels[id].el : document.getElementById(EXISTING[id]); }
  function usable(id) {
    if (panels[id]) return Office.mod(id) !== false && panels[id].has();
    var e = document.getElementById(EXISTING[id]);
    if (!e) return false;
    if (id === 'barca') return typeof Prefs === 'undefined' || !Prefs.barca || Prefs.barca();
    if (id === 'atmos') return typeof Prefs === 'undefined' || Prefs.weather();
    if (id === 'traffic') return !!window.Trafik && (typeof Prefs === 'undefined' || Prefs.traffic());
    if (id === 'spotify') return true;   // rutan finns bara medan Spotify spelar (spotify.js)
    return true;
  }

  function tempOn() { return !!(temp && temp.until > Date.now() && usable(temp.id)); }

  function list(slot) {
    var l = (Office.get('rotate.slots') || {})[slot] || [], out = [], t = tempOn();
    if (t && temp.slot === slot) return [temp.id];
    for (var i = 0; i < l.length; i++) if (NAMES[l[i]] && usable(l[i]) && out.indexOf(l[i]) < 0 && !(t && l[i] === temp.id)) out.push(l[i]);
    return out;
  }

  /** Var platsens ruta hamnar: {slot, x, y, h}. En tom mittplats tar emot rutan under; den nedersta rutan når botten. */
  function geo(s) {
    if (s === 'cbot') return {slot: 'cbot', x: GEO.cbot.x, y: GEO.cbot.y, h: GEO.cbot.h};
    var col = s.charAt(0), top = col + 'top', mid = col + 'mid', bot = col + 'bot', at = s;
    if (s === bot && !shown[mid]) at = mid;
    var g = GEO[at], h = g.h;
    if ((at === mid && !shown[bot]) || s === bot) h = BOTTOM - g.y;
    if (at === top && !shown[mid] && !shown[bot]) h = GEO[mid].y + GEO[mid].h - g.y;   // inte ända ner: luft ovanför dockan
    return {slot: at, x: g.x, y: g.y, h: h};
  }

  /** Den viktigaste händelsen som gäller för något i listan, eller ''. I Lunch Mode går musiken först. */
  function urgent(l) {
    var t = Date.now();
    if (l.indexOf('spotify') >= 0 && window.Lagen && Lagen.current().mode === 'lunch') return 'spotify';
    for (var i = 0; i < l.length; i++) if (prio[l[i]] && prio[l[i]] > t) return l[i];
    return '';
  }

  /** Väljer vad varje plats visar och lägger allt på sin plats. */
  function place(turn) {
    var on = active(), all = {}, i, id;
    for (id in panels) if (panels.hasOwnProperty(id)) all[id] = 1;
    for (id in EXISTING) if (EXISTING.hasOwnProperty(id)) all[id] = 1;
    var visible = {};
    where = {};
    if (on) {
      var secs = Math.max(5, +Office.get('rotate.secs') || 20) * 1000, rot = Office.mod('rotate'), pause = Office.get('rotate.pause') !== false;
      for (i = 0; i < SLOTS.length; i++) {
        var s = SLOTS[i], l = list(s);
        if (!l.length) { shown[s] = ''; continue; }
        if ((lastTurn[s] || 0) > Date.now()) lastTurn[s] = Date.now();   // klockan ställdes bakåt
        var u = pause ? urgent(l) : '';
        var k = l.indexOf(shown[s]);
        if (u) k = l.indexOf(u);
        else if (k < 0) k = 0;
        else if (turn && rot && l.length > 1 && Date.now() - (lastTurn[s] || 0) >= ((+(Office.get('rotate.time') || {})[l[k]] || 0) * 1000 || secs)) { k = (k + 1) % l.length; lastTurn[s] = Date.now(); }
        if (shown[s] !== l[k]) lastTurn[s] = Date.now();
        shown[s] = l[k];
        // Allt i platsens lista hör hit (också det som väntar på sin tur), så att det inte står kvar någon annanstans.
        for (var j = 0; j < l.length; j++) where[l[j]] = s;
        visible[l[k]] = s;
      }
    }
    var anim = Office.get('rotate.anim') || 'fade';
    for (id in all) {
      if (!all.hasOwnProperty(id)) continue;
      var e = elOf(id);
      if (!e) continue;
      var slot = where[id];
      if (on && slot) {
        var g = geo(slot);
        e.setAttribute('data-oslot', slot);     // platsen (lägenas CSS dämpar efter den)
        e.setAttribute('data-opos', g.slot);    // var rutan står (office.css flyttar de befintliga efter den)
        if (panels[id]) { e.style.left = g.x + 'px'; e.style.top = g.y + 'px'; e.style.maxHeight = g.h + 'px'; }
      } else { e.removeAttribute('data-oslot'); e.removeAttribute('data-opos'); }
      var vis = !!(on && visible[id]);
      setClass(e, 'o-off', on && !vis);
      setClass(e, 'o-anim-' + anim, true);
      if (panels[id]) setClass(e, 'o-show', vis);
    }
    // Mitten nere: Favoriter göms medan något syns där (home.js visar dem igen när fjärren går ner till dem, body.zshelf).
    setClass(document.body, 'o-cbot', on && !!shown.cbot);
    // Den gamla kalenderrutan: agendan tar dess plats medan Office visar sina paneler.
    var kal = document.getElementById('kalender');
    if (kal) setClass(kal, 'o-off', on && !!panels.agenda && Office.mod('agenda'));
  }

  setInterval(function () { if (!document.hidden) place(true); }, 1000);
  if (window.Office) {
    Office.on('mode', function () { place(); });
    Office.on('settings', function () { place(); });
    Office.on('priority', function (p) {
      if (!p || !p.id) return;
      prio[p.id] = p.until || Date.now() + 60000;
      place();
    });
  }

  /**
   * Visar en panel en stund (ms, högst 10 min) på en plats: där den redan står, annars den tomma lbot/rmid. Utan
   * tid (0) slutar visningen. Sant om den syns.
   */
  function show(id, ms, slot) {
    if (!NAMES[id]) return false;
    if (!ms) { temp = null; place(); return false; }
    var slots = Office.get('rotate.slots') || {};
    if (!slot) for (var i = 0; i < SLOTS.length && !slot; i++) if ((slots[SLOTS[i]] || []).indexOf(id) >= 0) slot = SLOTS[i];
    if (!slot) slot = id === 'perf' ? 'rmid' : 'lbot';
    temp = {id: id, slot: slot, until: Date.now() + Math.min(600000, Math.max(5000, +ms || 0))};
    lastTurn[slot] = Date.now();
    place();
    return active() && shown[slot] === id;
  }

  return {
    NAMES: NAMES,
    show: show,
    /** Det som visas en stund just nu: {id, slot, until} eller null. */
    showing: function () { return tempOn() ? {id: temp.id, slot: temp.slot, until: temp.until} : null; },
    SLOTS: SLOTS,
    panel: panel,
    register: register,
    place: place,
    active: active,
    /** holo4.js: ska v4:s egen nod ('sys', 'cycles', 'week') gömmas just nu? */
    hideNode: function () { return active(); },
    /** holo4.js: panelerna som syns, för ledlinjerna från kärnan: [{id, side}]. */
    links: function () {
      var out = [];
      if (!active()) return out;
      for (var s in shown) if (shown.hasOwnProperty(s) && s !== 'cbot' && shown[s] && panels[shown[s]]) out.push({id: 'o-' + shown[s], slot: geo(s).slot, side: s.charAt(0) === 'l' ? 'left' : 'right'});
      return out;
    },
    /** Elementet som syns på en plats (home.js: fjärrkontrollens fokus), eller null. */
    elementAt: function (slot) { var id = active() ? shown[slot] : ''; return id ? elOf(id) : null; },
    /** Vad som syns på en plats: 'agenda', 'barca' … eller ''. */
    idAt: function (slot) { return active() ? shown[slot] || '' : ''; },
    /** Vad som syns på varje plats (för mobilen och testerna). */
    shown: function () { var o = {}; for (var s in shown) if (shown.hasOwnProperty(s)) o[s] = shown[s]; return o; }
  };
})();
