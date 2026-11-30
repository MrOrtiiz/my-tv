/*
 * Rutor: var rutorna står på startsidan (Inställningar → Hemskärm → Rutor), som Favoritappar.
 * Varje ruta (kalendern, trafiken, Barça-rutan, vädret) står på Auto (där utseendet lägger den), i vänstra eller i
 * högra spalten. Rutorna som har flyttats staplas uppifrån i sin spalt i listans ordning och går runt det som redan
 * står där: rutorna på Auto och utseendets egna paneler (v3: System och veckan; v4: System, Cykler och Vecka).
 * I listan: ◀ ▶ byter spalt (Vänster · Auto · Höger), OK tar upp rutan så att ▲ ▼ flyttar den i ordningen, OK
 * släpper den. Tillbaka stänger. Sparas på TV:n (Prefs 'rutor'). Samma fil i kontor/ och tv/ (trafiken finns bara på jobbet). ES5.
 */
var Rutor = (function () {
  'use strict';
  var ALL = [
    {key: 'kalender', id: 'kalender', name: 'Kalendern', wide: true},
    {key: 'trafik', id: 'trafik', name: 'Trafiken', wide: true},
    {key: 'barca', id: 'barca', name: 'Barça-rutan', pill: 'barcapill'},
    {key: 'vader', id: 'wxtop', name: 'Vädret'}
  ];
  var SIDES = ['left', 'auto', 'right'], SIDE_NAME = {left: 'Vänster', auto: 'Auto', right: 'Höger'};
  var GAP = 24, BOTTOM = 1040;
  var opened = false, row = 0, grab = null, onClose = null, sheet = null, focusTimer = 0, styled = [];

  // MARK: - Inställningen: {side: {kalender: 'left'|'right'|'auto', …}, order: ['kalender', …]}

  function prefs() {
    var p = typeof Prefs !== 'undefined' && Prefs.rutor ? Prefs.rutor() : {};
    return {side: p.side || {}, order: p.order || []};
  }
  function save(p) { if (typeof Prefs !== 'undefined') Prefs.set('rutor', {side: p.side, order: p.order}); }

  /** Rutorna som finns på den här TV:n (trafiken bara på jobbet), i den ordning som är vald. */
  function boxes() {
    var p = prefs(), list = [], i;
    for (i = 0; i < ALL.length; i++) {
      var b = ALL[i];
      if (b.key === 'trafik' && !window.Trafik) continue;
      if (b.key === 'kalender' && !window.Kalender) continue;
      if (b.key === 'barca' && !window.BarcaBox) continue;
      list.push(b);
    }
    list.sort(function (a, b) {
      var ia = p.order.indexOf(a.key), ib = p.order.indexOf(b.key);
      if (ia < 0) ia = 100 + ALL.indexOf(a);
      if (ib < 0) ib = 100 + ALL.indexOf(b);
      return ia - ib;
    });
    return list;
  }

  function side(key) { var s = prefs().side[key]; return s === 'left' || s === 'right' ? s : 'auto'; }

  /** Sköter Rutor den här rutans plats just nu (den är flyttad och utseendet har spalter)? */
  function handles(key) { return side(key) !== 'auto' && !!geometry() && !noRoom[key]; }

  // MARK: - Spalterna i det utseende som syns

  function hasClass(e, c) { return (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0; }

  /** Spalternas läge i det utseende som syns, eller null när rutorna inte står i spalter (filmtipsen överst). */
  function geometry() {
    var b = document.body;
    if (hasClass(b, 'v4')) return {left: {x: 64, w: 430, top: 112}, right: {x: 1425, w: 430, top: 112}};
    if (hasClass(b, 'v3')) return {left: {x: 70, w: 470, top: 160}, right: {x: 1380, w: 470, top: 160}};
    if (!hasClass(b, 'no-picks')) return null;
    return {left: {x: 80, w: 540, top: 64}, right: {x: 1300, w: 540, top: 216}};
  }

  /** Var ett element står (1920 × 1080), oavsett hur sidan är skalad; null när det inte syns. */
  function rect(e) {
    if (!e || !e.offsetHeight || e.style.display === 'none') return null;
    var st = document.getElementById('stage') || document.body, s = st.getBoundingClientRect(), k = s.width / 1920 || 1;
    var r = e.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return {left: (r.left - s.left) / k, top: (r.top - s.top) / k, right: (r.right - s.left) / k, bottom: (r.bottom - s.top) / k};
  }

  /** Det som redan står i spalten c (x, w): rutorna på Auto och utseendets egna paneler, som [överkant, underkant]. */
  function taken(c, which) {
    var out = [], i, r, b = document.body;
    function add(top, bottom) { out.push([top, bottom]); }
    function addEl(e) { r = rect(e); if (r && r.right > c.x && r.left < c.x + c.w) add(r.top, r.bottom); }
    for (i = 0; i < ALL.length; i++) {
      if (side(ALL[i].key) !== 'auto') continue;
      addEl(document.getElementById(ALL[i].id));
      if (ALL[i].pill) addEl(document.getElementById(ALL[i].pill));
    }
    if (which === 'right') addEl(document.getElementById('buttons'));
    if (hasClass(b, 'v3') && which === 'left') { addEl(document.getElementById('holosys')); add(880, 990); }   // veckan (holo.js)
    if (hasClass(b, 'v4') && which === 'left') {
      addEl(document.getElementById('h4sys'));
      var z = window.Holo4 && Holo4.leftZones ? Holo4.leftZones() : [[380, 800]];
      for (i = 0; i < z.length; i++) add(z[i][0], z[i][1]);
    }
    return out;
  }

  // MARK: - Placeringen

  function setImp(e, prop, v) { e.style.setProperty(prop, v, 'important'); if (styled.indexOf(e) < 0) styled.push(e); }

  /** Rutor som inte längre flyttas får tillbaka utseendets egen plats. */
  function release(keep) {
    var left = [];
    for (var i = 0; i < styled.length; i++) {
      var e = styled[i];
      if (keep.indexOf(e) >= 0) { left.push(e); continue; }
      e.style.removeProperty('left'); e.style.removeProperty('top'); e.style.removeProperty('right');
      e.style.removeProperty('width'); e.style.removeProperty('transform'); e.style.removeProperty('-webkit-transform');
    }
    styled = left;
  }

  var limits = {}, noRoom = {};

  /** Lediga luckor i spalten från y och nedåt: [[överkant, underkant], …] mellan det som redan står där. */
  function gaps(busy, y) {
    var list = busy.slice().sort(function (a, b) { return a[0] - b[0]; }), out = [], at = y;
    for (var i = 0; i < list.length; i++) {
      if (list[i][1] + GAP <= at) continue;
      if (list[i][0] - GAP > at) out.push([at, list[i][0] - GAP]);
      at = Math.max(at, list[i][1] + GAP);
    }
    if (at < BOTTOM) out.push([at, BOTTOM]);
    return out;
  }

  function apply() {
    var g = geometry(), keep = [], newLimits = {}, newNoRoom = {};
    if (g) {
      var list = boxes(), cols = ['left', 'right'];
      for (var ci = 0; ci < cols.length; ci++) {
        var which = cols[ci], c = g[which], busy = taken(c, which), y = c.top;
        for (var i = 0; i < list.length; i++) {
          var b = list[i];
          if (side(b.key) !== which) continue;
          var e = document.getElementById(b.id);
          if (!e || !e.offsetHeight || e.style.display === 'none') continue;
          var pill = b.pill && document.getElementById(b.pill), ph = pill && pill.offsetHeight && pill.style.display !== 'none' ? pill.offsetHeight + 14 : 0;
          var h = e.offsetHeight + ph;
          // Kalendern kan visa färre möten: den behöver bara plats för rubriken och ett par rader.
          var need = b.key === 'kalender' ? Math.min(h, 170) : h, free = gaps(busy, y), slot = null;
          for (var k = 0; k < free.length; k++) if (free[k][1] - free[k][0] >= need) { slot = free[k]; break; }
          if (!slot) { newNoRoom[b.key] = true; continue; }   // får inte plats: står kvar där utseendet lägger den
          keep.push(e);
          if (b.wide) setImp(e, 'width', c.w + 'px');
          setImp(e, 'transform', 'none');
          setImp(e, '-webkit-transform', 'none');
          setImp(e, 'right', 'auto');
          var top = slot[0], x = which === 'left' ? c.x : c.x + c.w - e.offsetWidth;
          if (b.key === 'kalender') { newLimits.kalender = slot[1]; h = Math.min(h, slot[1] - top); }
          setImp(e, 'left', Math.round(x) + 'px');
          setImp(e, 'top', Math.round(top) + 'px');
          if (pill && ph) { pill.style.left = Math.round(x) + 'px'; pill.style.top = Math.round(top + e.offsetHeight + 14) + 'px'; }
          busy.push([top, top + h]);
          y = top + h + GAP;
        }
      }
    }
    var was = limits.kalender || 0;
    limits = newLimits;
    noRoom = newNoRoom;
    release(keep);
    // Kalendern ritas om när dess lucka har ändrats, så att den visar så många möten som får plats.
    if ((limits.kalender || 0) !== was && window.Kalender && Kalender.render) setTimeout(Kalender.render, 0);
    if (opened) render();
  }

  // MARK: - Listan (samma ark som Favoritappar, #shelfedit)

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function rows() { var l = boxes(); l.push({key: 'reset', name: 'Allt tillbaka på Auto'}); return l; }

  function focus() {
    if (!opened || !sheet) return;
    var rs = sheet.querySelectorAll('.row');
    for (var i = 0; i < rs.length; i++) {
      var on = i === row;
      if (on && !hasClass(rs[i], 'focus')) rs[i].className += ' focus';
      if (!on && hasClass(rs[i], 'focus')) rs[i].className = rs[i].className.replace(/(^|\s)focus(?=\s|$)/g, '');
    }
    var holder = sheet.querySelector('.rows'), first = Math.max(0, Math.min(rs.length - 7, row - 3));
    if (holder) holder.style.webkitTransform = holder.style.transform = 'translateY(' + (-first * 78) + 'px)';
  }

  function render() {
    var box = sheet.firstChild, list = rows(), g = geometry();
    box.innerHTML = '';
    el('div', 'title', box, 'Rutor');
    var lst = el('div', 'list', box), holder = el('div', 'rows', lst);
    lst.style.height = Math.min(list.length, 7) * 78 + 'px';
    var count = {left: 0, right: 0};
    for (var i = 0; i < list.length; i++) {
      var b = list[i], r = el('div', 'row' + (b.key === grab ? ' grab' : ''), holder, b.name);
      if (b.key === 'reset') { el('span', 'value', r, ''); continue; }
      var s = side(b.key), v = el('span', 'value', r);
      v.appendChild(document.createTextNode(b.key === grab ? '↕  ' : '‹  '));
      v.appendChild(document.createTextNode(SIDE_NAME[s] + (s !== 'auto' ? (noRoom[b.key] ? ' (får inte plats)' : ' #' + (++count[s])) : '')));
      v.appendChild(document.createTextNode(b.key === grab ? '' : '  ›'));
    }
    el('div', 'hint', box, grab ? 'Flytta med ▲ ▼  ·  OK släpper rutan här'
      : (g ? '◀ ▶ flyttar rutan till vänster eller höger spalt (Auto: där utseendet lägger den).  OK tar upp rutan så att ▲ ▼ ändrar ordningen i spalten.'
        : 'Rutorna står i spalter när filmtipsen inte visas överst: slå av Filmtips eller välj Kontrollrum v3/v4.'));
    focus();
  }

  function setSide(key, d) {
    var p = prefs(), i = SIDES.indexOf(side(key)) + d;
    if (i < 0 || i >= SIDES.length) return;
    p.side[key] = SIDES[i];
    if (p.side[key] === 'auto') delete p.side[key];
    save(p);
  }

  function move(d) {
    var list = boxes(), keys = [], i;
    for (i = 0; i < list.length; i++) keys.push(list[i].key);
    var at = keys.indexOf(grab), to = at + d;
    if (at < 0 || to < 0 || to >= keys.length) return;
    keys.splice(at, 1);
    keys.splice(to, 0, grab);
    var p = prefs();
    p.order = keys;
    save(p);
    row = to;
  }

  function changed() { render(); apply(); setTimeout(apply, 300); if (window.Kalender) setTimeout(function () { if (window.Kalender && Kalender.render) Kalender.render(); }, 50); }

  function open(done) {
    sheet = document.getElementById('shelfedit');
    if (!sheet) return;
    onClose = done || null;
    opened = true;
    row = 0;
    grab = null;
    if (!sheet.firstChild) el('div', 'box', sheet);
    render();
    if (!hasClass(sheet, 'open')) sheet.className += ' open';
    clearInterval(focusTimer);
    focusTimer = setInterval(focus, 400);   // startsidan kan rita om fokus under tiden; listan tar tillbaka sitt
  }

  function close() {
    opened = false;
    grab = null;
    clearInterval(focusTimer);
    if (sheet) {
      sheet.className = sheet.className.replace(/(^|\s)open(?=\s|$)/g, '');
      var box = sheet.firstChild;
      if (box) box.innerHTML = '';
    }
    apply();
    if (onClose) setTimeout(onClose, 0);
  }

  window.addEventListener('keydown', function (e) {
    if (!opened || e.defaultPrevented) return;
    var k = e.keyCode, keys = (window.TV && TV.keys) || {}, list = rows();
    e.preventDefault();
    e.stopPropagation();
    if (k === 461 || k === 10009 || k === 27 || k === 8 || k === keys.back) { if (grab) { grab = null; render(); } else close(); return; }
    if (k === 38 || k === 40) {
      var d = k === 38 ? -1 : 1;
      if (grab) { move(d); changed(); return; }
      row = Math.max(0, Math.min(list.length - 1, row + d));
      focus();
      return;
    }
    var b = list[row];
    if (!b) return;
    if (k === 37 || k === 39) {
      if (grab || b.key === 'reset') return;
      setSide(b.key, k === 37 ? -1 : 1);
      changed();
      return;
    }
    if (k === 13 || k === keys.ok) {
      if (b.key === 'reset') { save({side: {}, order: []}); grab = null; changed(); return; }
      grab = grab ? null : b.key;
      render();
    }
  }, true);

  setInterval(apply, 2000);
  setTimeout(apply, 1500);

  return {open: open, close: close, isOpen: function () { return opened; }, handles: handles, apply: apply,
    /** Hur långt ner en flyttad ruta får gå (kalendern visar färre möten då), 0 när den inte är flyttad. */
    limit: function (key) { return handles(key) ? limits[key] || 0 : 0; }};
})();
