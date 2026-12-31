/*
 * O.R.T.I. Hem, stilen Ljus 3D: startsidan går att ändra som hemskärmen på en iPhone (Yuri 2026-12-31: "Jag vill kunna redigera allt
 * på startsidan placering storlek font", tio förslag, "alla", och "11 matcha högtid som my tv har"). Laddas före hem3d.js. ES5.
 *
 *   ändra      Håll fingret på startsidan i en knapp sekund. Varje ruta får en gul ram: dra = flytta, handtaget = storlek, minus = ta bort,
 *              tryck = typsnitt och textstorlek. Rutorna fäster mot varandra och mot kanterna och kan inte hamna ovanpå varandra.
 *   nya rutor  Nästa händelse, vilka som är hemma, inköpslistan, dörrkameran, nästa match, dammsugaren, nedräkning, egna knappar.
 *   sidor      Flera startsidor att byta mellan, för hand eller efter klockan.
 *   högtider   Dagens namn, färger och rörelse ur samma kalender som My TV (festive.js). Rörelsen är två lager som bara flyttas.
 *
 * Allt sparas i Prefs 'hus.start' (valvet hemma.hus.start):
 *   {v: 1, sidor: [{id, n, l, fran: 'HH:MM'}], vald, vid, auto, hog}
 *   l = {r: {ruta: {h: 'v'|'h', x, v: 't'|'b', y, s}}, t: {ruta|alla: {f, s}}, bort: {ruta: 1}, nya: {id: {…}}, hus: {x, y, s, bort},
 *        skylt: {…}, meny: {p: 'v'|'h'|'n', ordn, dolda}, bg: {t, g}, kl: {f, s}}
 * Ett tomt l är startsidan precis som den var. Undersidorna (Ljus, Kalender …) påverkas inte, utom menyns ordning.
 */
var Hem3DStart = function (T) {
  'use strict';
  var n = T.n, el = T.el, knapp = T.knapp, ikon = T.ikon, tom = T.tom, B = 1920, HO = 1200;
  var dok = null, val = {pa: false}, nya = {}, lagd = {}, bred = {};   // val = ändringsläget, nya = de tillagda rutornas element, lagd = det som är flyttat just nu
  function H() { return T.H(); }
  function kopia(o) { return JSON.parse(JSON.stringify(o)); }
  function klam(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // MARK: - Det sparade

  function las() {
    var d = H().pref('hus.start');
    if (!d || !(d.sidor instanceof Array) || !d.sidor.length) d = {v: 1, sidor: [{id: 1, n: 'Vardag', l: {}}], vald: 1};
    dok = kopia(d);
    dok.sidor.forEach(function (s) { if (!s.l || typeof s.l !== 'object' || s.l instanceof Array) s.l = {}; });
    return dok;
  }
  function D() { return dok || las(); }
  /** När sidan senast skulle ha tagit över, i millisekunder. */
  function senast(s, nu) {
    var m = /^(\d\d):(\d\d)$/.exec(s.fran || ''), d;
    if (!m) return 0;
    d = new Date(nu); d.setHours(+m[1], +m[2], 0, 0);
    if (d.getTime() > nu) d.setDate(d.getDate() - 1);
    return d.getTime();
  }
  /** Sidan som gäller: den valda, eller efter klockan den vars tid senast passerade (ett eget val håller till nästa tid). */
  function sidan() {
    var d = D(), i, v = d.sidor[0], b = null, bt = 0, t, nu = Date.now();
    for (i = 0; i < d.sidor.length; i++) if (d.sidor[i].id === d.vald) v = d.sidor[i];
    if (!d.auto || val.pa) return val.pa && val.sida ? hitta(val.sida) || v : v;
    for (i = 0; i < d.sidor.length; i++) { t = senast(d.sidor[i], nu); if (t > bt) { bt = t; b = d.sidor[i]; } }
    return b && bt > (d.vid || 0) ? b : v;
  }
  function hitta(id) { var l = D().sidor, i; for (i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function L() { return sidan().l; }
  function del(k) { var l = L(); return l[k] || (l[k] = {}); }
  function spara() { H().sparaPref('hus.start', kopia(D())); }
  /** En ändring som går att ångra. */
  function andra(f, efter) { minns(); f(); spara(); T.rita(); if (efter) { rensa(''); spara(); T.rita(); } }   // efter: flytta undan det som hamnade under något
  function minns() { val.angra = val.angra || []; val.angra.push(kopia(D())); if (val.angra.length > 40) val.angra.shift(); }
  function angra() { if (!val.angra || !val.angra.length) return; dok = val.angra.pop(); if (val.sida && !hitta(val.sida)) val.sida = dok.vald; if (val.id && val.id !== 'hus' && val.id !== 'rad' && !finns(val.id)) val.id = ''; spara(); T.rita(); ritaRuta(); }

  // MARK: - Rutorna

  var NAMN = {hej: 'Hälsningen', klocka: 'Klockan', knappar: 'De runda knapparna', vader: 'Vädret', inne: 'Inne', media: 'Musiken', botten: 'Släck allt och Ropa', hus: 'Lägenheten', rad: 'Menyn'};
  var FAST = ['hej', 'klocka', 'knappar', 'vader', 'inne', 'media', 'botten'];
  var NYA = {nasta: ['calendar', 'Nästa händelse', 'Ur kalendern'], hemma: ['people', 'Vilka är hemma', 'Ansiktena'], inkop: ['lista', 'Inköpslistan', 'Det som ska köpas'], dorr: ['camera', 'Dörrkameran', 'Bild från entrén'],
    match: ['tv', 'Nästa match', 'Barças nästa match'], damm: ['vacuum', 'Dammsugaren', 'Batteri och Starta'], ned: ['sun', 'Nedräkning', 'Dagar till något'], knapp: ['power', 'Egen knapp', 'En lampa eller scen']};
  function sort(id) { return id.replace(/\d+$/, ''); }
  function rutNamn(id) { return NAMN[id] || (NYA[sort(id)] || ['', id])[1]; }
  function noder(id) {
    if (id === 'knappar') return [n.lage, n.gast, n.snurra];
    if (id === 'klocka') return [n.klocka, n.batt];
    if (id === 'hej') return [n.hej];
    return [nya[id] || n[id]];
  }
  function bort(id) { return !!(L().bort || {})[id]; }
  function finns(id) { return FAST.indexOf(id) >= 0 ? !bort(id) : !!(L().nya || {})[id]; }
  function alla() { return FAST.filter(finns).concat(Object.keys(L().nya || {})); }
  function skalan(id) { var p = (L().r || {})[id]; return p && p.s ? klam(p.s, 0.6, 2.2) : 1; }
  function ram(e) {   // elementets plats på ytan (1920 × 1200), eller null om det inte syns
    if (!e || !e.offsetWidth) return null;
    var r = e.getBoundingClientRect(), y = n.yta.getBoundingClientRect(), k = y.width / B || 1;
    return {x: (r.left - y.left) / k, y: (r.top - y.top) / k, w: r.width / k, h: r.height / k};
  }
  function ihop(a, b) { if (!a) return b; if (!b) return a; var x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return {x: x, y: y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y}; }
  function rutan(id) {
    if (id === 'rad') return ram(n.rad);
    if (id === 'hus') return husram();
    if (id === 'hej') return hejram();
    var l = noder(id), r = null, i;
    if (id === 'botten') { l = n.botten.children; for (i = 0; i < l.length; i++) r = ihop(r, ram(l[i])); return r; }
    for (i = 0; i < l.length; i++) r = ihop(r, ram(l[i]));
    if (r && id === 'media' && !val.pa) r = storMedia(r);
    return r;
  }
  function storMedia(r) { var s = skalan('media'), w = 430 * s, h = 342 * s, p = (L().r || {}).media || {h: 'h', v: 'b'}; return {x: p.h === 'v' ? r.x : r.x + r.w - w, y: p.v === 't' ? r.y : r.y + r.h - h, w: w, h: h}; }
  function hejram() {   // ugglan och hälsningen hör ihop; ugglan ligger utanför lagret
    var r = ram(n.hej), s = skalan('hej');
    if (!r) return null;
    return {x: r.x - 140 * s, y: r.y - 4 * s, w: r.w + 140 * s, h: Math.max(r.h + 4 * s, 120 * s)};
  }
  function husLage() { var h = L().hus || {}, m = meny().p === 'n' && !L().hus; return {x: h.x || 0, y: m ? -34 : h.y || 0, s: m ? 0.9 : klam(h.s || 1, 0.5, 1.35), bort: !!h.bort}; }
  /** Lägenhetens flyttning på startsidan: samma mitt när den blir större eller mindre. */
  function husT() {
    var h = husLage(), k = 0.94 * h.s, d = 0.94 - k;
    return 'translate(' + Math.round(76 + 690 * d + h.x) + 'px, ' + Math.round(-22 + 568 * d + h.y) + 'px) scale(' + k.toFixed(3) + ')';
  }
  function husram() { var h = husLage(), k = 0.94 * h.s, d = 0.94 - k; return h.bort ? null : {x: 372 + 76 + 690 * d + h.x, y: 62 - 22 + 568 * d + h.y, w: 1380 * k, h: 1136 * k}; }

  /** Lägger elementet i rutan, räknat från närmaste kant: då står det rätt när innehållet växer eller krymper. */
  function fast(e, p, s, dx, dy) {
    var t = e.style;
    dx = dx || 0; dy = dy || 0;
    t.left = p.h === 'h' ? 'auto' : p.x + dx + 'px'; t.right = p.h === 'h' ? p.x + dx + 'px' : 'auto';
    t.top = p.v === 'b' ? 'auto' : p.y + dy + 'px'; t.bottom = p.v === 'b' ? p.y + dy + 'px' : 'auto';
    t.transformOrigin = (p.h === 'h' ? '100%' : '0') + ' ' + (p.v === 'b' ? '100%' : '0');
    t.transform = s === 1 ? '' : 'scale(' + s + ')';
    t.setProperty('--sk', s);
  }
  function losa(e) { var t = e.style; t.left = t.right = t.top = t.bottom = t.transform = t.transformOrigin = ''; t.removeProperty('--sk'); }
  function fastna(r, id) {   // rutan → kanterna den räknas från
    var h = r.x + r.w / 2 > B / 2 ? 'h' : 'v', v = id !== 'klocka' && id !== 'hej' && r.y + r.h / 2 > HO / 2 ? 'b' : 't';
    if (id === 'hej') h = 'v';
    return {h: h, x: Math.round(h === 'h' ? B - r.x - r.w : r.x), v: v, y: Math.round(v === 'b' ? HO - r.y - r.h : r.y)};
  }
  var ugglan = null;
  function uggla() { return ugglan || (ugglan = H().root.querySelector('.hs-owl')); }
  function lagg() {
    if (!H() || !n.klocka) return;
    var hemma = !T.vy(), r = hemma ? L().r || {} : {}, id, p, s, i, k, o;
    if (n.lage && lagd.kl && !(r.klocka || r.knappar)) { lagd.kl = 0; [n.klocka, n.batt, n.lage, n.gast, n.snurra].forEach(losa); T.klOm(); }
    for (i = 0; i < FAST.length; i++) {
      id = FAST[i]; p = r[id]; s = p ? klam(p.s || 1, 0.6, 2.2) : 1;
      if (id === 'klocka' && p) { lagd.kl = 1; fast(n.klocka, {h: p.h, x: p.x, v: 't', y: p.y}, 1); fast(n.batt, {h: p.h, x: p.x + 4, v: 't', y: p.y + T.klHojd()}, 1); }
      else if (id === 'knappar' && p) { lagd.kl = 1; k = [n.lage, n.gast, n.snurra]; if (p.h !== 'h') k.reverse(); for (o = 0; o < 3; o++) fast(k[o], p, s, o * 92 * s); }
      else if (id === 'hej') {
        o = uggla();
        if (p) { lagd.hej = 1; fast(n.hej, {h: 'v', x: p.x, v: 't', y: p.y}, s, 140 * s, 4 * s); if (o && /\bhorn\b/.test(o.className)) { o.style.left = p.x + 'px'; o.style.top = p.y + 4 * s + 'px'; o.style.transformOrigin = '0 0'; o.style.transform = s === 1 ? '' : 'scale(' + s + ')'; } }
        else if (lagd.hej) { lagd.hej = 0; losa(n.hej); if (o) losa(o); }
      }
      else if (id !== 'klocka' && id !== 'knappar' && n[id]) { if (p) { lagd[id] = 1; fast(n[id], p, s); } else if (lagd[id]) { lagd[id] = 0; losa(n[id]); } }
      noder(id).forEach(function (e) { visa(e, !(hemma && bort(id))); });
    }
    for (id in nya) if (nya.hasOwnProperty(id) && r[id]) fast(nya[id], r[id], skalan(id));
    visa(n.hus, !(hemma && husLage().bort));
    ritaMeny();
  }
  function visa(e, pa) { if (e) { var a = / st-bort\b/.test(e.className); if (a === pa) e.className = pa ? e.className.replace(/ st-bort\b/g, '') : e.className + ' st-bort'; } }

  // MARK: - Lediga platser: två rutor hamnar aldrig ovanpå varandra

  function krockar(r, id, lista) { var i, q; for (i = 0; i < lista.length; i++) { q = lista[i]; if (r.x < q.x + q.w + 8 && r.x + r.w + 8 > q.x && r.y < q.y + q.h + 8 && r.y + r.h + 8 > q.y) return true; } return false; }
  function ute(r) { return r.x < 8 || r.y < 8 || r.x + r.w > B - 8 || r.y + r.h > HO - 8; }
  function andras(id) { var l = alla().filter(function (x) { return x !== id; }).map(rutan), m = rutan('rad'); if (id !== 'rad') l.push(m); return l.filter(Boolean); }
  /** Närmaste lediga plats, eller null när rutan inte får plats någonstans. hus = helst inte framför lägenheten. */
  function plats(r, id, hus) {
    var l = andras(id), b = null, bp = 1e9, x, y, p, h = hus && husram(), mx = B - r.w - 16, my = HO - r.h - 16, c = {w: r.w, h: r.h};
    if (mx < 16 || my < 16) return null;
    for (y = -1; y <= Math.ceil((my - 16) / 14); y++) for (x = -1; x <= Math.ceil((mx - 16) / 14); x++) {
      if ((x < 0) !== (y < 0)) continue;
      c.x = x < 0 ? klam(r.x, 16, mx) : Math.min(mx, 16 + x * 14); c.y = y < 0 ? klam(r.y, 16, my) : Math.min(my, 16 + y * 14);
      p = Math.abs(c.x - r.x) + Math.abs(c.y - r.y);
      if (h && c.x + c.w > h.x + h.w * 0.09 && c.x < h.x + h.w * 0.84 && c.y + c.h > h.y + h.h * 0.08 && c.y < h.y + h.h * 0.94) p += 3000;
      if (p < bp && !krockar(c, id, l)) { bp = p; b = {x: c.x, y: c.y, w: r.w, h: r.h}; }
    }
    return b;
  }
  /** Flyttar undan det som hamnat under något annat (menyn bytte sida, en ruta blev större). */
  function rensa(forst) {
    var r1 = L().r || {};   // det som flyttade sig undan förra gången går hem först; a = platsen det hade då (0 = från början)
    Object.keys(r1).forEach(function (id) {
      var o = r1[id], s1 = o && o.s; if (!o || o.a === undefined || id === forst) return;
      if (o.a) { r1[id] = o.a; if (s1) o.a.s = s1; } else if (s1) r1[id] = {s: s1}; else delete r1[id];
    });
    lagg();
    alla().forEach(function (id) {
      if (id === forst) return;
      var r = rutan(id), p;
      if (!r || !(ute(r) || krockar(r, id, andras(id)))) return;
      p = plats(r, id, true); if (!p) return;
      var s = skalan(id), f0 = del('r')[id]; L().r[id] = fastna(p, id); L().r[id].a = f0 ? kopia(f0) : 0; if (s !== 1) L().r[id].s = s;
      lagg();
    });
  }

  // MARK: - Texten: typsnitt och storlek, för en ruta eller för hela startsidan

  // Samma åtta som klockan. [typsnitt, storlek så att de ser lika stora ut, fast tjocklek]
  var FONT = {rak: ['Inter', 1], tunn: ['Inter', 1, 300], rund: ['Text rund', 1.03], serif: ['Text serif', 1.04], smal: ['Text smal', 1.06], sten: ['Text sten', 1.12], slab: ['Text slab', 1.06], orb: ['Text orb', 0.8]};
  var fontCss = false;
  function laddaFont() { if (fontCss) return; fontCss = true; var l = el('link'); l.rel = 'stylesheet'; l.href = T.BAS.replace(/hem3d\/$/, '') + 'hem3d-typsnitt.css'; l.onload = function () { setTimeout(function () { bred = {}; T.glomSkyltar(); T.rita(); }, 300); }; document.head.appendChild(l); }
  function text(id) { var t = L().t || {}, a = t.alla || {}, b = t[id] || {}; return {f: FONT[b.f || a.f] ? b.f || a.f : 'rak', s: klam(b.s || a.s || 1, 0.75, 1.5)}; }
  function satt(e, id, pa) {
    var t = pa ? text(id) : {f: 'rak', s: 1}, f = FONT[t.f], z = id === 'rad' ? Math.min(1, f[1]) : t.s * f[1], egen = t.f !== 'rak' || Math.abs(z - 1) > 0.005, k = e.className.replace(/ st-t\b| st-tunn\b/g, ''), st = e.style;
    if (egen && /^Text/.test(f[0])) laddaFont();
    if (egen) { k += ' st-t' + (f[2] ? ' st-tunn' : ''); st.fontFamily = "'" + f[0] + "', Inter, sans-serif"; st.setProperty('--ts', z.toFixed(3)); st.setProperty('--tb', Math.max(1, z).toFixed(3)); }
    else if (/ st-t\b/.test(e.className)) { st.fontFamily = ''; st.removeProperty('--ts'); st.removeProperty('--tb'); }
    if (k !== e.className) e.className = k;
  }
  function texter() {
    var hemma = !T.vy();
    ['hej', 'vader', 'inne', 'media', 'botten'].forEach(function (id) { satt(n[id], id, hemma); });
    satt(n.rad, 'rad', true);
    for (var id in nya) if (nya.hasOwnProperty(id)) satt(nya[id], id, true);
  }
  /** Skyltarna i rummen räknar ut sin egen bredd: typsnittet och storleken de ska ha. */
  function skyltText() { var t = text('skylt'), f = FONT[t.f], s = L().skylt || {}; if (/^Text/.test(f[0])) laddaFont(); return {f: "'" + f[0] + "', Inter, sans-serif", w: f[2] || 0, z: f[1], s: klam(s.s || 1, 0.7, 1.5)}; }
  function skylt() { var s = L().skylt || {}; return {lampor: s.lampor !== false, musik: s.musik !== false, temp: s.temp !== false, namn: s.namn !== false, pa: !!s.pa}; }

  // MARK: - Menyn

  function meny() { var m = L().meny || {}; return {p: T.vy() ? 'v' : /^[vhn]$/.test(m.p) ? m.p : 'v', ordn: m.ordn || [], dolda: m.dolda || {}}; }
  /** Raderna i vald ordning, utan de dolda. Hem och Anpassa går inte att dölja. */
  function menyRad(l, allt) {
    var m = meny(), o = m.ordn;
    l = l.slice();
    if (o.length) l.sort(function (a, b) { var i = o.indexOf(a[1]), j = o.indexOf(b[1]); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j); });
    return allt ? l : l.filter(function (r) { return !m.dolda[r[1]] || r[1] === 'Hem' || r[1] === 'Anpassa'; });
  }
  function ritaMeny() {
    var p = meny().p, k = n.rad.className.replace(/ st-m[hn]\b/g, '') + (p === 'v' ? '' : ' st-m' + p), i, l = n.rad.children;
    if (k !== n.rad.className) n.rad.className = k;
    if (p === 'n' && n.rad._p !== p + l.length) { for (i = 0; i < l.length; i++) { l[i]._h = l[i].style.height || l[i]._h; l[i].style.height = '104px'; } }
    else if (p !== 'n' && /^n/.test(n.rad._p || '')) for (i = 0; i < l.length; i++) if (l[i]._h) l[i].style.height = l[i]._h;
    n.rad._p = p + l.length;
  }

  // MARK: - Bakgrunden och glaset

  // [id, namn, ljust, mörkt]
  var FARG = [['', 'Som vanligt', '#EDF3F8', '#1D1F22'],
    ['sol', 'Solnedgång', 'linear-gradient(160deg, #FCE3E8 0%, #FBD3BE 55%, #F6B892 100%)', 'linear-gradient(160deg, #3B1F4F 0%, #6B2A4C 52%, #A9583A 100%)'],
    ['hav', 'Hav', 'linear-gradient(160deg, #E3F3FB 0%, #B9DDEF 60%, #93C5DE 100%)', 'linear-gradient(160deg, #0B2036 0%, #12405E 60%, #1B6480 100%)'],
    ['skog', 'Skog', 'linear-gradient(160deg, #EEF5E9 0%, #CFE3C6 60%, #AFCDA6 100%)', 'linear-gradient(160deg, #10201A 0%, #1D3B2D 60%, #35593F 100%)'],
    ['lavendel', 'Lavendel', 'linear-gradient(160deg, #F2ECFB 0%, #D9CCF1 60%, #BFB0E4 100%)', 'linear-gradient(160deg, #1C1733 0%, #382C60 60%, #5A478A 100%)'],
    ['rosa', 'Rosa', 'linear-gradient(160deg, #FFF0F4 0%, #FBD3DF 60%, #F3B2C6 100%)', 'linear-gradient(160deg, #2B1420 0%, #57243B 60%, #853B58 100%)'],
    ['sand', 'Sand', 'linear-gradient(160deg, #FBF5EA 0%, #EBDCC0 60%, #DAC39C 100%)', 'linear-gradient(160deg, #221B13 0%, #433624 60%, #65513A 100%)'],
    ['svart', 'Svart', 'linear-gradient(160deg, #FFFFFF 0%, #F2F2F4 100%)', '#000000']];
  var FOTO = [['sno', 'Snö'], ['sol', 'Sol'], ['halvklart', 'Halvklart'], ['moln', 'Moln'], ['dimma', 'Dimma'], ['regn', 'Regn'], ['aska', 'Åska'], ['natt', 'Stjärnor']];   // Uppsala, samma foton som i vädret
  var egnaFoton = {};
  function bakgrund() {
    var hemma = !T.vy(), g = hemma ? L().bg || {} : {}, m = /^(uppsala|egen):(.+)$/.exec(g.t || ''), f = null, i, u = '', nyckel;
    for (i = 1; i < FARG.length; i++) if (FARG[i][0] === g.t) f = FARG[i];
    if (m && m[1] === 'uppsala') u = T.BAS + 'v-' + m[2] + '.webp';
    if (m && m[1] === 'egen') u = egetFoto(m[2]);
    nyckel = (u ? 'f' + u.length + u.slice(-60) : f ? f[0] + T.natt() : '') + '|' + (g.g === undefined ? '' : g.g);
    if (n.stbg._k === nyckel) return;
    n.stbg._k = nyckel;
    n.stbg.style.background = u ? 'center / cover url("' + u + '")' : f ? f[T.natt() ? 3 : 2] : '';
    n.stbg.className = 'st-bg' + (u ? ' foto' : '');
    n.stbg.style.display = u || f ? '' : 'none';
    lagd.foto = !!u; lagd.glas = g.g !== undefined;
    if (lagd.glas) n.lager.style.setProperty('--ga', (0.96 - 0.72 * klam(g.g, 0, 100) / 100).toFixed(2)); else n.lager.style.removeProperty('--ga');
    T.klass();
  }
  /** Egna foton: Drive-mappen Paddan-bilder, samma som bildspelet i vilan. Fotot sparas på plattan, bara numret följer med i valvet. */
  function egetFoto(id) {
    if (egnaFoton[id]) return egnaFoton[id] === 1 ? '' : egnaFoton[id];
    var s = ''; try { s = localStorage.getItem('hem3d.foto.' + id) || ''; } catch (e) {}
    if (s) return egnaFoton[id] = s;
    if (!H().bildHamta) return '';
    egnaFoton[id] = 1;
    H().bildHamta(id, function (url) {
      if (!url) { delete egnaFoton[id]; return; }
      var im = new Image();
      im.onload = function () {
        var c = document.createElement('canvas'), k = Math.max(B / im.width, HO / im.height), w = im.width * k, h = im.height * k;
        c.width = B; c.height = HO; c.getContext('2d').drawImage(im, (B - w) / 2, (HO - h) / 2, w, h);
        try { egnaFoton[id] = c.toDataURL('image/jpeg', 0.8); } catch (e) { egnaFoton[id] = url; }
        try { for (var i = localStorage.length - 1; i >= 0; i--) { var q = localStorage.key(i); if (/^hem3d\.foto\./.test(q) && !anvandsFoto(q.slice(11))) localStorage.removeItem(q); } localStorage.setItem('hem3d.foto.' + id, egnaFoton[id]); } catch (e2) {}
        T.rita();
      };
      im.src = url;
    });
    return '';
  }
  function anvandsFoto(id) { return D().sidor.some(function (s) { return s.l.bg && s.l.bg.t === 'egen:' + id; }); }

  // MARK: - Högtider, som på My TV (festive.js: samma dagar, färger och lista från O.R.T.I. Connect)

  function dagen() { return D().hog === false || !window.Festive || !Festive.today ? null : Festive.today(); }
  var fest = {k: '', t: 0};
  function rgb(v) { return document.body.style.getPropertyValue(v) || '255,214,120'; }
  /** En ruta 960 × 1200 med prickar, hjärtan eller annat, ritad en gång. Lagret är två rutor högt och flyttas en ruta: ser oändligt ut. */
  function matta(antal, rita2) {
    var c = document.createElement('canvas'), g, i;
    c.width = 960; c.height = 1200; g = c.getContext('2d');
    for (i = 0; i < antal; i++) { g.save(); g.translate(30 + Math.random() * 900, 60 + (i + Math.random() * 0.8) * 1080 / antal); rita2(g, i); g.restore(); }
    return 'url(' + c.toDataURL() + ')';
  }
  function lager(cls, bg, sek) { var e = el('div', 'st-p ' + cls); if (bg) e.style.backgroundImage = bg; if (sek) e.style.animationDuration = sek + 's'; n.stfest.appendChild(e); return e; }
  function sken(g, r, c, a) { var q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, 'rgba(' + c + ',' + a + ')'); q.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); }
  function sl(a, b) { return a + Math.random() * (b - a); }
  function ur(l) { return l[Math.floor(Math.random() * l.length)]; }
  function hjarta(g, s, c) { g.scale(s / 20, s / 20); g.fillStyle = c; g.beginPath(); g.moveTo(0, 6); g.bezierCurveTo(0, 0, -10, 0, -10, 6); g.bezierCurveTo(-10, 12, 0, 16, 0, 20); g.bezierCurveTo(0, 16, 10, 12, 10, 6); g.bezierCurveTo(10, 0, 0, 0, 0, 6); g.fill(); }
  function smaljus(c, stor) { return function (g) { sken(g, sl(16, stor || 46), c, 0.42); g.fillStyle = 'rgba(255,240,205,0.95)'; g.beginPath(); g.arc(0, 0, 3, 0, 7); g.fill(); }; }
  function flingor(natt) { return function (g) { g.fillStyle = natt ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.98)'; if (!natt) { g.shadowColor = 'rgba(70,110,150,0.55)'; g.shadowBlur = 5; } g.beginPath(); g.arc(0, 0, sl(2, 6), 0, 7); g.fill(); }; }
  function konfetti(l) { return function (g) { g.rotate(sl(0, 6)); g.fillStyle = ur(l); g.globalAlpha = 0.92; g.fillRect(-9, -5, 18, sl(6, 10)); }; }
  function glimt(c) { return function (g) { var r = sl(7, 18); g.strokeStyle = c; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.moveTo(0, -r); g.lineTo(0, r); g.stroke(); sken(g, r, '255,236,180', 0.5); }; }
  function blad(l, a, b) { return function (g) { g.rotate(sl(0, 6)); g.globalAlpha = 0.9; g.fillStyle = ur(l); g.beginPath(); g.ellipse(0, 0, a, b, 0, 0, 7); g.fill(); }; }
  function ballong(l) {
    return function (g) {
      var r = sl(28, 42), c = ur(l), q = g.createRadialGradient(-r * 0.35, -r * 0.4, 2, 0, 0, r * 1.3);
      g.strokeStyle = 'rgba(150,160,170,0.7)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, r * 1.2); g.quadraticCurveTo(10, r * 2, 0, r * 2.9); g.stroke();
      q.addColorStop(0, 'rgba(255,255,255,0.92)'); q.addColorStop(0.28, 'rgba(' + c + ',0.96)'); q.addColorStop(1, 'rgba(' + c + ',0.86)');
      g.fillStyle = q; g.beginPath(); g.ellipse(0, 0, r, r * 1.2, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-6, r * 1.27); g.lineTo(6, r * 1.27); g.lineTo(0, r * 1.1); g.fill();
    };
  }
  function raket(c) {   // en färdig smäll som bara växer och tonas ut
    var k = document.createElement('canvas'), g, i, a, r; k.width = k.height = 480; g = k.getContext('2d'); g.translate(240, 240);
    sken(g, 120, c, 0.35);
    for (i = 0; i < 90; i++) { a = i / 90 * 6.283 + sl(-0.03, 0.03); r = sl(110, 225); g.strokeStyle = 'rgba(' + (i % 4 ? c : '255,255,255') + ',0.85)'; g.lineWidth = sl(1.5, 3.5); g.beginPath(); g.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); g.stroke(); g.fillStyle = '#FFFFFF'; g.fillRect(Math.cos(a) * r - 1.5, Math.sin(a) * r - 1.5, 3, 3); }
    return 'url(' + k.toDataURL() + ')';
  }
  function sno(natt) { lager('ner', matta(46, flingor(natt)), 34); lager('ner tva', matta(30, flingor(natt)), 21); }
  function rorelse(d) {
    var a = d.anim, natt = T.natt(), fa = rgb('--fa'), fb = rgb('--fb'), i, e, tema = (/\bfest-([\w-]+)/.exec(document.body.className) || [])[1] || '';
    var flagga = {sami: ['#DA291C', '#007AC9', '#00A651', '#FFCE00'], spain: ['#C60B1E', '#FFC400'], colombia: ['#FCD116', '#003893', '#CE1126']}[tema] || ['rgb(' + fa + ')', 'rgb(' + fb + ')', '#FFFFFF'];
    if (a === 'christmas') { sno(natt); lager('slinga', slinga(0)); lager('slinga b', slinga(1)); }
    else if (a === 'newyear') { ['255,214,90', '120,200,255', '255,120,150', '190,150,255', '130,235,170'].forEach(function (c, j) { e = lager('small', raket(!natt && j === 0 ? '226,160,20' : c)); e.style.left = [880, 1390, 520, 1130, 250][j] + 'px'; e.style.top = [-190, 180, -40, 660, 560][j] + 'px'; e.style.animationDelay = -j * 1.7 + 's'; }); lager('blink', matta(16, glimt(natt ? '#FFF6D8' : '#D9A520'))); }
    else if (a === 'lucia' || a === 'candles') { lager('upp', matta(20, smaljus('255,170,70', 60)), 60); lager('upp tva', matta(14, smaljus('255,190,90')), 42); }
    else if (a === 'advent') { lager('upp', matta(16, smaljus('255,170,70', 56)), 60); lager('ner', matta(30, flingor(natt)), 34); }
    else if (/^hearts/.test(a)) { lager('upp', matta(12, function (g) { hjarta(g, sl(26, 56), 'rgba(' + fa + ',0.75)'); }), 44); lager('upp tva', matta(9, function (g) { hjarta(g, sl(18, 36), 'rgba(' + fb + ',0.85)'); }), 30); }
    else if (a === 'midsummer') { lager('ner', matta(26, blad(['#FFFFFF', '#FFD6E6', '#FFEC78', '#C8A0FF', '#FFB4C8'], 13, 8)), 40); lager('ner tva', matta(16, blad(['#FFFFFF', '#FFD6E6', '#8FD694'], 10, 6)), 26); }
    else if (a === 'easter') { lager('ner', matta(24, blad(['#FFD600', '#FF5AA0', '#5AC8FF', '#78E678', '#FF8C28'], 7, 24)), 44); lager('ner tva', matta(14, blad(['#FFD600', '#FF5AA0', '#5AC8FF'], 5, 17)), 30); }
    else if (a === 'valborg') { lager('upp', matta(50, smaljus('255,130,40', 26)), 22); lager('upp tva', matta(30, smaljus('255,90,30', 22)), 14); }
    else if (a === 'flags' || a === 'confetti') { i = a === 'flags' ? ['#FECC02', '#006AA7'] : flagga; lager('ner', matta(34, konfetti(i)), 26); lager('ner tva', matta(22, konfetti(i)), 17); }
    else if (a === 'halloween') { lager('upp', matta(34, smaljus('255,120,20', 24)), 30); for (i = 0; i < 4; i++) { e = lager('fladder'); e.innerHTML = '<svg width="120" height="60" viewBox="0 0 120 60"><path fill="' + (natt ? '#05040A' : '#2A2438') + '" d="M60 22c3-6 5-9 8-10-1 4 0 7 2 9 12-10 28-14 46-9-9 6-13 14-14 23-9-5-17-3-23 5-5-5-12-5-19 8-7-13-14-13-19-8-6-8-14-10-23-5-1-9-5-17-14-23 18-5 34-1 46 9 2-2 3-5 2-9 3 1 5 4 8 10z"/></svg>'; e.style.top = [90, 330, 700, 210][i] + 'px'; e.style.animationDuration = [19, 27, 23, 31][i] + 's'; e.style.animationDelay = -i * 6 + 's'; } }
    else if (a === 'barca') { lager('rander').style.backgroundImage = 'repeating-linear-gradient(90deg, rgba(0,77,152,0.34) 0 213px, rgba(165,0,68,0.34) 213px 426px)'; lager('upp', matta(26, smaljus('237,187,0', 22)), 32); }
    else if (a === 'birthday') { lager('upp', matta(7, ballong([fa, fb, '10,132,255', '191,90,242', '52,199,89'])), 40); lager('ner', matta(26, konfetti(['rgb(' + fa + ')', 'rgb(' + fb + ')', '#5AC8FA', '#BF5AF2'])), 26); }
    else if (a === 'neon' || a === 'heroes') { lager('blink', matta(30, smaljus(fa, 40))); lager('blink tva', matta(24, smaljus(fb, 34))); }
    else { lager('blink', matta(16, glimt(natt ? '#FFF6D8' : '#D9A520'))); lager('blink tva', matta(14, glimt(natt ? 'rgb(' + fa + ')' : 'rgb(' + fa + ')'))); }
  }
  function slinga(j) {   // ljusslingan överst: varannan lampa i varje lager, de tonas i otakt
    var c = document.createElement('canvas'), g = c.getContext('2d'), i, x, y, f = ['255,70,70', '255,200,60', '80,200,120', '90,160,255', '255,140,40'];
    c.width = B; c.height = 110; g = c.getContext('2d');
    for (i = j; i < 34; i += 2) { x = 28 + i * 56.5; y = 16 + Math.sin(Math.PI * (i % 11) / 10) * 34; g.save(); g.translate(x, y); sken(g, 34, f[i % 5], 0.55); g.fillStyle = 'rgb(' + f[i % 5] + ')'; g.beginPath(); g.ellipse(0, 0, 7, 11, 0, 0, 7); g.fill(); g.restore(); }
    return 'url(' + c.toDataURL() + ')';
  }
  function ritaFest() {
    var d = dagen(), hemma = !T.vy(), nr = d && Festive.countdown ? Festive.countdown() : '', k;
    if (!d && D().hog !== false && window.Festive && Festive.countdown) nr = Festive.countdown();
    T.txt(n.stdag, d && hemma ? d.name : ''); n.stdag.className = 'st-dag' + (d && d.red ? ' rod' : '');
    T.txt(n.stned, hemma && nr && !alla().some(function (id) { return sort(id) === 'ned'; }) ? nr : '');
    k = d && hemma ? d.anim + d.theme + T.natt() : '';
    if (k === fest.k) return;
    fest.k = k; clearTimeout(fest.t);
    tom(n.stfest); n.stfest.className = 'st-fest';
    if (k) { rorelse(d); fart(); }
    T.klass();
  }
  /** Hinner plattan inte med stannar rörelsen, så att tryck alltid går fort (samma gräns som väderrutan). */
  function fart() {
    if (!window.requestAnimationFrame) return;
    var k0 = fest.k;
    fest.t = setTimeout(function () {
      var a = 0, k = 0;
      function steg(t) { if (fest.k !== k0 || document.hidden) return; if (!a) a = t; else k++; if (t - a < 2000) { requestAnimationFrame(steg); return; } if (k / ((t - a) / 1000) < 18) n.stfest.className = 'st-fest stilla'; }
      requestAnimationFrame(steg);
    }, 6000);
  }

  // MARK: - De nya rutorna

  var DAGN = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];
  function mitt(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime(); }
  function nar(d, hel) {
    var x = Math.round((mitt(d) - mitt(new Date())) / 864e5), s = x === 0 ? 'I dag' : x === 1 ? 'I morgon' : x > 1 && x < 7 ? 'På ' + DAGN[d.getDay()] : x < 0 ? 'Pågår' : d.getDate() + ' ' + T.MAN[d.getMonth()];
    return s + (hel || x < 0 ? '' : ' ' + T.tva(d.getHours()) + ':' + T.tva(d.getMinutes()));
  }
  function datum(s) { s = String(s || ''); var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); return m ? new Date(+m[1], m[2] - 1, +m[3], 12) : new Date(s); }
  function rubrik(e, ic, t) { var r = el('div', 'h3-rub st-rub'); r.appendChild(el('span', '', t)); r.appendChild(ikon(ic)); e.appendChild(r); }
  function tva(e, a, b) { e.appendChild(el('div', 'st-stort', a)); e.appendChild(el('div', 'h3-under', b)); }
  var RITA = {
    nasta: function () {
      H().hamtaKal();
      var l = (H().kal().evs || []).filter(function (x) { var s = String(x.end || x.start); return (s.length <= 10 ? datum(s).getTime() - 432e5 : new Date(s).getTime()) > Date.now(); }), x = l[0], hel = x && String(x.start).length <= 10;
      return {k: x ? x.summary + x.start + new Date().getDate() : '-', rita: function (e) { rubrik(e, 'calendar', 'Nästa händelse'); tva(e, x ? x.summary || 'Händelse' : 'Inget inplanerat', x ? nar(datum(x.start), hel) : 'De närmaste dagarna'); }, tryck: function () { T.visaVy('kalender'); }};
    },
    hemma: function () {
      var l = T.mer() ? T.mer().folk() : [], h = l.filter(function (p) { return p.hemma; });
      return {k: JSON.stringify(h.map(function (p) { return [p.id, p.n, p.bild]; })) + (T.mer() ? T.mer().bildVarv() : ''), rita: function (e) {
        rubrik(e, 'people', h.length ? h.length + ' hemma' : 'Ingen hemma');
        var r = el('div', 'st-folk'); h.slice(0, 5).forEach(function (p) { r.appendChild(T.mer().ansikte(p, l, 'hemma')); }); if (h.length > 5) r.appendChild(el('div', 'h3-under', '+' + (h.length - 5))); if (!h.length) r.appendChild(el('div', 'h3-under', 'Alla är ute')); e.appendChild(r);
      }, tryck: function () { T.visaVy('hemma'); }};
    },
    inkop: function () {
      var v = T.mer() ? T.mer().inkop() : null, l = (v || []).filter(function (x) { return !x.checked; });
      return {k: v ? JSON.stringify(l.map(function (x) { return x.name; })) : '-', rita: function (e) {
        rubrik(e, 'lista', 'Inköpslistan');
        if (!v) { e.appendChild(el('div', 'h3-under st-bryt', 'Tryck här för att koppla listan')); return; }
        l.slice(0, 4).forEach(function (x) { var r = el('div', 'st-vara'); r.appendChild(el('i')); r.appendChild(el('span', '', x.name)); e.appendChild(r); });
        e.appendChild(el('div', 'h3-under', !l.length ? 'Listan är tom' : l.length > 4 ? 'och ' + (l.length - 4) + ' till' : ''));
      }, tryck: function () { T.visaVy('lista'); }};
    },
    dorr: function (id, e0) {
      var c = T.dorrkamera() || (H().grupper().camera || [])[0], b = c ? H().kameraRuta(c.entity_id) : null;
      return {k: c && e0 && b.parentNode === e0 ? 'kam' : c ? 'kam' + Date.now() : '-', rita: function (e) {
        if (!b) { rubrik(e, 'camera', 'Dörren'); e.appendChild(el('div', 'h3-under st-bryt', 'Ingen kamera svarar')); return; }
        e.appendChild(b); e.appendChild(el('div', 'st-lock'));
      }, tryck: function () { if (c && T.mer()) T.mer().visaKamera(c.entity_id); else T.visaVy('kameror'); }};
    },
    match: function () {
      var m = window.BarcaBox && BarcaBox.next ? BarcaBox.next() : null, nu = m && m.start <= Date.now();
      return {k: m ? m.title + m.start + nu + new Date().getDate() : '-', rita: function (e) { rubrik(e, 'tv', m && m.competition ? m.competition : 'Barça'); tva(e, m ? m.title : 'Ingen match än', m ? nu ? 'Spelas nu' : nar(new Date(m.start)) : 'Kommer när schemat är klart'); }, tryck: function () {}};
    },
    damm: function () {
      var d = (H().grupper().vacuum || [])[0], a = d ? d.attributes || {} : {}, bt = a.battery_level, s = d ? d.state : '';
      return {k: s + bt, rita: function (e) {
        rubrik(e, 'vacuum', 'Dammsugaren'); tva(e, d ? T.DAMM[s] || s : 'Hittas inte', bt !== undefined ? 'Batteri ' + bt + ' %' : '');
        if (d) e.appendChild(knapp('h3-scen vald st-starta', s === 'cleaning' ? 'Till dockan' : 'Starta', function () { H().call('vacuum', s === 'cleaning' ? 'return_to_base' : 'start', {entity_id: d.entity_id}); }));
      }, tryck: function () { T.visaVy('stadning'); }};
    },
    ned: function (id) {
      var o = L().nya[id] || {}, d = o.d ? datum(o.d) : null, x = d ? Math.round((mitt(d) - mitt(new Date())) / 864e5) : 0, c = !d && window.Festive && Festive.countdown ? Festive.countdown().split('  ·  ')[0] : '', m = / om (\d+) dagar$/.exec(c);
      return {k: [o.n, o.d, x, c].join(), rita: function (e) {
        rubrik(e, 'sun', d ? o.n || 'Nedräkning' : c ? c.replace(/ (om \d+ dagar|i morgon)$/, '') : 'Nedräkning');
        e.appendChild(el('div', 'h3-stor st-tal', d ? String(Math.max(0, x)) : m ? m[1] : c ? '1' : '–')); e.appendChild(el('div', 'h3-under', d ? x > 1 ? 'dagar kvar' : x === 1 ? 'dag kvar' : x === 0 ? 'I dag är det dags' : 'Dagen har varit' : c ? m ? 'dagar kvar' : 'dag kvar' : 'Håll inne för att välja dag'));
      }, tryck: function () {}};
    },
    knapp: function (id) {
      var o = L().nya[id] || {}, mys = o.e === 'mys' && T.mer() ? T.mer().mys() : null, s = o.e && o.e !== 'mys' ? H().state(o.e) : null, pa = !!s && /^light|^switch|^fan/.test(o.e) && s.state === 'on', namn = o.n || (s ? H().name(s) : mys ? mys[0] : o.e ? 'Hittas inte' : 'Välj vad knappen gör');
      return {k: [o.e, namn, pa].join(), rita: function (e) {
        e.className = e.className.replace(/ on\b/g, '') + (pa ? ' on' : '');
        var i = el('div', 'st-rk'); i.appendChild(ikon(!o.e ? 'gear' : /^light/.test(o.e) ? 'light' : /^fan/.test(o.e) ? 'fan' : 'scene')); e.appendChild(i); e.appendChild(el('div', 'st-knamn', namn));
      }, tryck: function () {
        if (!o.e) { oppna(); valj(id); return; }
        if (mys) { mys[2](); return; }
        if (s) H().call(o.e.split('.')[0], /^scene/.test(o.e) ? 'turn_on' : pa ? 'turn_off' : 'turn_on', {entity_id: o.e});
      }};
    }
  };
  function ritaNya() {
    var l = T.vy() ? {} : L().nya || {}, id;
    for (id in nya) if (nya.hasOwnProperty(id) && !l[id]) { n.yta.removeChild(nya[id]); delete nya[id]; }
    if (T.vy()) return;
    Object.keys(l).forEach(function (id2) {
      var so = sort(id2), e = nya[id2], r;
      if (!RITA[so]) return;
      if (!e) { e = nya[id2] = knapp('h3-kort h3-glas st-ny st-' + so, '', function () { if (e._tryck) e._tryck(); }, NYA[so][1]); n.yta.insertBefore(e, n.vy); }
      r = RITA[so](id2, e); e._tryck = r.tryck;
      if (e._k === r.k) return;
      e._k = r.k; tom(e); r.rita(e);
    });
  }

  // MARK: - Ändra: håll inne

  var tryck = {t: 0, x: 0, y: 0, slut: 0};
  function lyssna() {
    function pkt(ev) { return ev.touches && ev.touches[0] ? ev.touches[0] : ev; }
    function ned(ev) {
      clearTimeout(tryck.t);
      if (val.pa || T.vy() || T.klPa() || (ev.touches && ev.touches.length > 1) || (ev.button && ev.button > 0)) return;
      var q = pkt(ev); tryck.x = q.clientX; tryck.y = q.clientY;
      tryck.t = setTimeout(function () { if (T.vy() || T.klPa()) return; tryck.slut = Date.now() + 60000; T.slappSvep(); try { if (navigator.vibrate) navigator.vibrate(25); } catch (e) {} oppna(); }, 750);
    }
    function flytt(ev) { var q = pkt(ev); if (Math.abs(q.clientX - tryck.x) + Math.abs(q.clientY - tryck.y) > 18) clearTimeout(tryck.t); }
    function upp() { clearTimeout(tryck.t); if (tryck.slut > Date.now()) tryck.slut = Date.now() + 450; }
    n.yta.addEventListener('touchstart', ned, {passive: true}); n.yta.addEventListener('touchmove', flytt, {passive: true}); n.yta.addEventListener('touchend', upp, true); n.yta.addEventListener('touchcancel', upp, true);
    n.yta.addEventListener('mousedown', ned); n.yta.addEventListener('mousemove', flytt); document.addEventListener('mouseup', upp, true);
    n.yta.addEventListener('click', function (ev) { if (Date.now() < tryck.slut) { tryck.slut = 0; ev.stopPropagation(); ev.preventDefault(); } }, true);   // släppet efter ett långt tryck är inget tryck
    n.yta.addEventListener('contextmenu', function (ev) { if (!/INPUT/.test(ev.target.tagName)) ev.preventDefault(); });
  }
  function oppna() {
    if (val.pa || T.vy()) return;
    var id = sidan().id;
    las(); val = {pa: true, sida: id, id: '', flik: '', angra: [], ramar: {}};
    if (D().auto && D().vald !== id) { D().vald = id; D().vid = Date.now(); }
    n.stlager = el('div', 'st-lager'); n.stlager.onclick = function () { valj(''); }; n.yta.appendChild(n.stlager);
    n.struta = el('div', 'h3-kort h3-glas st-ruta'); n.yta.appendChild(n.struta); n.struta.onclick = function (ev) { ev.stopPropagation(); };
    T.klass(); T.rita(); ritaRuta(); vaken();
  }
  function stang() {
    if (!val.pa) return;
    clearTimeout(val.t); if (val.prov && window.Festive) Festive.preview();
    val = {pa: false}; T.dra(false);
    [n.stlager, n.struta].forEach(function (e) { if (e && e.parentNode) e.parentNode.removeChild(e); }); n.stlager = n.struta = null;
    T.klass(); if (H()) T.rita();
  }
  function vaken() { clearTimeout(val.t); val.t = setTimeout(stang, 240000); }   // glömd: stängs av sig själv
  function valj(id) { val.id = id; val.flik = ''; ramar(); ritaRuta(); }

  /** Ramarna runt rutorna. Lägenheten ligger underst, så att rutorna framför den går att ta i. */
  function ramar() {
    if (!val.pa || !n.stlager || val.drar) return;
    tom(n.stlager); val.ramar = {};
    ['hus', 'rad'].concat(alla()).forEach(function (id) {
      var r = rutan(id), e, g, m;
      if (!r) return;
      e = el('div', 'st-ram' + (id === 'hus' ? ' hus' : '') + (id === val.id ? ' vald' : '')); e.setAttribute('role', 'button'); e.setAttribute('aria-label', rutNamn(id));
      stall(e, r, id); e.onclick = function (ev) { ev.stopPropagation(); };
      if (id !== 'rad') { g = el('div', 'st-grepp'); e.appendChild(g); dra(g, id, true); }
      if (id !== 'rad' && id !== 'hus') { m = knapp('st-minus', '', function () { taBort(id); }, 'Ta bort ' + rutNamn(id)); m.addEventListener('touchstart', stoppa, {passive: true}); m.addEventListener('mousedown', stoppa); e.appendChild(m); }
      dra(e, id, false);
      n.stlager.appendChild(e); val.ramar[id] = e;
    });
  }
  function stoppa(ev) { ev.stopPropagation(); }
  function stall(e, r, id) { var m = 8, s = e.style; if (id === 'hus') r = {x: r.x + r.w * 0.09, y: r.y + r.h * 0.09, w: r.w * 0.74, h: r.h * 0.8}; s.left = r.x - m + 'px'; s.top = r.y - m + 'px'; s.width = r.w + 2 * m + 'px'; s.height = r.h + 2 * m + 'px'; }
  function taBort(id) { andra(function () { if (FAST.indexOf(id) >= 0) del('bort')[id] = 1; else { delete L().nya[id]; } if (L().r) delete L().r[id]; if (val.id === id) val.id = ''; }); ritaRuta(); }

  function linje(id, x, y) {   // de gula linjerna när rutan ligger i linje med något
    ['stlx', 'stly'].forEach(function (k, i) { var v = i ? y : x; if (v === null || v === undefined) { if (n[k]) n[k].style.display = 'none'; return; } if (!n[k] || n[k].parentNode !== n.stlager) { n[k] = el('div', 'st-linje ' + (i ? 'v' : 'l')); n.stlager.appendChild(n[k]); } n[k].style.display = ''; n[k].style[i ? 'top' : 'left'] = v - 1 + 'px'; });
  }
  /** Fäster mot kanterna, mitten och de andra rutornas kanter. */
  function fasten(r, l) {
    var xs = [36, B / 2, B - 36], ys = [36, HO / 2, HO - 52], ut = {x: r.x, y: r.y, lx: null, ly: null}, bx = 14, by = 14;
    l.forEach(function (q) { xs.push(q.x, q.x + q.w); ys.push(q.y, q.y + q.h); });
    function prova(v, ankare, storlek, f) { ankare.forEach(function (a) { [0, 0.5, 1].forEach(function (d) { f(a - storlek * d, Math.abs(v + storlek * d - a), a); }); }); }
    prova(r.x, xs, r.w, function (x, d, a) { if (d < bx) { bx = d; ut.x = x; ut.lx = a; } }); prova(r.y, ys, r.h, function (y, d, a) { if (d < by) { by = d; ut.y = y; ut.ly = a; } });
    return ut;
  }
  function satPlats(id, r, s) { var p = fastna(r, id); if (s && Math.abs(s - 1) > 0.01) p.s = Math.round(s * 100) / 100; del('r')[id] = p; }
  function dra(e, id, stor) {
    var x0, y0, r0, s0, h0, z, drog = false, l, fore, sist = null;
    function pkt(ev) { return ev.touches && ev.touches[0] ? ev.touches[0] : ev; }
    function ned(ev) {
      ev.stopPropagation(); vaken();
      var q = pkt(ev); x0 = q.clientX; y0 = q.clientY; r0 = rutan(id); drog = false; sist = null;
      s0 = id === 'hus' ? husLage().s : id === 'klocka' ? T.klNu().s : skalan(id); h0 = husLage(); z = n.yta.getBoundingClientRect().width / B || 1; l = andras(id); fore = kopia(D());
    }
    function flytta(ev) {
      if (!r0) return;
      var q = pkt(ev), dx = (q.clientX - x0) / z, dy = (q.clientY - y0) / z, r, f, k, s;
      if (!drog) { if (Math.abs(dx) + Math.abs(dy) < 10) return; if (id === 'rad') return; drog = true; val.drar = true; T.dra(true); n.struta.className += ' undan'; e = val.ramar[id] || e; e.className += ' drar'; }
      if (ev.cancelable) ev.preventDefault();
      if (stor) {
        k = Math.max((r0.w + dx) / r0.w, (r0.h + dy) / r0.h);
        if (id === 'hus') { satHus({x: h0.x, y: h0.y, s: klam(s0 * (1 + 2 * (k - 1)), 0.5, 1.35)}); T.zooma(); sist = 1; stall(e, husram(), id); return; }
        if (id === 'klocka') { s = klam(Math.round(s0 * k), 64, T.klNu().max); if (!L().r || !L().r.klocka) del('r').klocka = {h: 'v', x: Math.round(r0.x), v: 't', y: Math.round(r0.y)}; else { L().r.klocka.h = 'v'; L().r.klocka.x = Math.round(r0.x); } klSatt(null, s); r = rutan(id); }
        else { s = klam(s0 * k, 0.6, 2.2); r = {x: r0.x, y: r0.y, w: r0.w * s / s0, h: r0.h * s / s0}; if (r.x + r.w > B - 12 || r.y + r.h > HO - 12) return; del('r')[id] = {h: 'v', x: Math.round(r.x), v: 't', y: Math.round(r.y), s: s}; lagg(); }
        sist = r; e.classList[krockar(r, id, l) ? 'add' : 'remove']('krock'); stall(e, r, id); return;
      }
      if (id === 'hus') { satHus({x: Math.round(klam(h0.x + dx, -500, 560)), y: Math.round(klam(h0.y + dy, -420, 460)), s: h0.s}); T.zooma(); sist = 1; stall(e, husram(), id); return; }
      r = {x: klam(r0.x + dx, 12, B - r0.w - 12), y: klam(r0.y + dy, 12, HO - r0.h - 12), w: r0.w, h: r0.h};
      f = fasten(r, l); r.x = klam(f.x, 12, B - r0.w - 12); r.y = klam(f.y, 12, HO - r0.h - 12);
      linje(id, f.lx, f.ly); satPlats(id, r, id === 'klocka' ? 1 : s0); lagg(); sist = r;
      e.classList[krockar(r, id, l) ? 'add' : 'remove']('krock'); stall(e, r, id);
    }
    function upp(ev) {
      if (!r0) return;
      if (ev && ev.cancelable) ev.preventDefault();
      r0 = null;
      if (!drog) { if (!stor) valj(id); return; }
      val.drar = false; T.dra(false); n.struta.className = n.struta.className.replace(/ undan\b/g, '');
      if (sist && sist !== 1) {
        var p = krockar(sist, id, l) ? plats(sist, id) : sist, s = id === 'klocka' ? 1 : skalan(id);
        if (p) satPlats(id, p, s); else { dok = fore; if (stor && id === 'klocka') klSatt(null, s0); lagg(); T.zooma(); ramar(); return; }   // får inte plats: som det var
      }
      val.angra.push(fore); if (val.angra.length > 40) val.angra.shift();
      spara(); T.rita(); ritaRuta();
    }
    e.addEventListener('touchstart', ned, {passive: true}); e.addEventListener('touchmove', flytta, {passive: false}); e.addEventListener('touchend', upp); e.addEventListener('touchcancel', upp);
    e.addEventListener('mousedown', function (ev) { if (ev.button) return; ned(ev); function slut(v) { document.removeEventListener('mousemove', flytta); document.removeEventListener('mouseup', slut); upp(v); } document.addEventListener('mousemove', flytta); document.addEventListener('mouseup', slut); });
  }
  function satHus(h) { h.s = Math.round(h.s * 100) / 100; if (husLage().bort) h.bort = true; L().hus = h; }

  // MARK: - Rutan mitt på skärmen medan man ändrar

  function chip(namn, vald, fn, cls) { return knapp('h3-scen' + (vald ? ' vald' : '') + (cls ? ' ' + cls : ''), namn, fn, namn); }
  function rad(e, l) { var r = el('div', 'st-val'); l.forEach(function (x) { r.appendChild(x); }); e.appendChild(r); return r; }
  function under(e, t) { e.appendChild(el('div', 'st-mell', t)); }
  /** Ett reglage. visa(värde) ritar medan man drar, klar(värde) sparar. */
  function drag(e, namn, v, lo, hi, visa2, klar) {
    var p = el('div', 's3-par'), fore = null, u = function (q) { return lo + (hi - lo) * q / 100; };
    p.appendChild(T.reglage({p: Math.round(klam((v - lo) / (hi - lo) * 100, 0, 100)), pa: true, ic: namn === 'Genomskinligt glas' ? 'scene' : 'search', namn: namn, sub: 'Dra åt sidan', tryck: function () {}, flyt: function (q) { if (!fore) fore = kopia(D()); visa2(u(q)); },
      satt: function (q) { visa2(u(q)); klar(u(q)); if (fore) val.angra.push(fore); fore = null; spara(); T.rita(); ritaRuta(); }}));
    e.appendChild(p);
  }
  function topp(e, titel, bak) {
    var h = el('div', 's3-grupp st-topp'), v = el('div', 'st-hv');
    if (bak) v.appendChild(knapp('st-bak', '', function () { val.id = ''; val.flik = bak === true ? '' : bak; ramar(); ritaRuta(); }, 'Tillbaka')).appendChild(ikon('back'));
    v.appendChild(el('span', '', titel)); h.appendChild(v);
    if (val.angra.length) h.appendChild(chip('Ångra', false, angra));
    h.appendChild(chip('Klar', true, stang)); e.appendChild(h); draRuta(v);
  }
  /** Rutan går att dra undan i rubriken, om den ligger framför något. */
  function draRuta(e) {
    var x0, y0, a, z;
    function pkt(ev) { return ev.touches && ev.touches[0] ? ev.touches[0] : ev; }
    function ned(ev) { var q = pkt(ev); x0 = q.clientX; y0 = q.clientY; a = ram(n.struta); z = n.yta.getBoundingClientRect().width / B || 1; }
    function flytta(ev) { if (!a) return; var q = pkt(ev), dx = (q.clientX - x0) / z, dy = (q.clientY - y0) / z; if (Math.abs(dx) + Math.abs(dy) < 8) return; val.rx = klam(a.x + dx, 10, B - a.w - 10); val.ry = klam(a.y + dy, 10, HO - Math.min(a.h, 900) - 10); lageRuta(); if (ev.cancelable) ev.preventDefault(); }
    e.addEventListener('touchstart', ned, {passive: true}); e.addEventListener('touchmove', flytta, {passive: false}); e.addEventListener('touchend', function () { a = null; });
    e.addEventListener('mousedown', function (ev) { ned(ev); function slut() { a = null; document.removeEventListener('mousemove', flytta); document.removeEventListener('mouseup', slut); } document.addEventListener('mousemove', flytta); document.addEventListener('mouseup', slut); });
  }
  /** Mitt på skärmen, eller bredvid rutan man ändrar så att den syns. */
  function lageRuta() {
    var s = n.struta.style, h = n.struta.offsetHeight, r = val.id && val.id !== 'hus' ? rutan(val.id) : null, x = 640;
    if (r && r.x < 1300 && r.x + r.w > 620) x = r.x + r.w / 2 > B / 2 ? Math.max(20, r.x - 670) : Math.min(B - 660, r.x + r.w + 30);
    if (val.id === 'hus') x = 1260;
    s.left = (val.rx === undefined ? x : val.rx) + 'px'; s.top = Math.round(val.ry === undefined ? klam(620 - h / 2, 40, HO - h - 30) : klam(val.ry, 10, HO - h - 10)) + 'px';
  }
  function ritaRuta() {
    if (!val.pa || !n.struta) return;
    var e = n.struta, y = e.scrollTop; tom(e); vaken();
    var m = el('div', 'st-inre'); e.appendChild(m);
    if (val.id === 'hus') vHus(m); else if (val.id === 'rad') vMeny(m); else if (val.id) vRuta(m, val.id);
    else ({ny: vNy, bg: vBg, sidor: vSidor, skylt: vSkylt, hog: vHog, text: vText}[val.flik] || vStart)(m);
    lageRuta(); e.scrollTop = y;
  }
  function vStart(e) {
    topp(e, 'Ändra startsidan');
    e.appendChild(el('div', 'h3-under st-hjalp', 'Dra en ruta för att flytta den. Dra i den gula pricken för att ändra storlek. Tryck på en ruta för fler val.'));
    var g = el('div', 'st-knappar');
    [['apps', 'Lägg till', 'ny'], ['', 'All text', 'text'], ['brush', 'Bakgrund', 'bg'], ['home', 'Lägenheten', '', 'hus'], ['info', 'Skyltarna', 'skylt'], ['menu', 'Menyn', '', 'rad'], ['scene', 'Högtider', 'hog'], ['tv', 'Startsidor', 'sidor']].forEach(function (x) {
      var b = knapp('st-kn', '', function () { if (x[3]) valj(x[3]); else { val.flik = x[2]; ritaRuta(); } }, x[1]); b.appendChild(x[0] ? ikon(x[0]) : el('div', 'st-aa', 'Aa')); b.appendChild(el('span', '', x[1])); g.appendChild(b);
    });
    e.appendChild(g);
    rad(e, [chip('Som från början', false, function () { andra(function () { sidan().l = {}; klSatt('rak', 104); }); ritaRuta(); })]);
  }
  function fontVal(e, nu, satt2) {
    var r = el('div', 'st-fonter');
    T.KLF.forEach(function (f) { var b = knapp('st-font' + (nu === f[0] ? ' vald' : ''), '', function () { satt2(f[0]); }, 'Typsnittet ' + f[1]), q = FONT[f[0]], t = el('div', 'st-prov', 'Aa'); t.style.fontFamily = "'" + q[0] + "', Inter, sans-serif"; if (q[2]) t.style.fontWeight = q[2]; b.appendChild(t); b.appendChild(el('div', 'h3-under', f[1])); r.appendChild(b); });
    laddaFont(); e.appendChild(r);
  }
  function vText(e) {
    var t = (L().t || {}).alla || {};
    topp(e, 'All text', true);
    fontVal(e, t.f || 'rak', function (f) { andra(function () { var a = {f: f}; if (t.s) a.s = t.s; L().t = {alla: a}; klSatt(f, null); }, true); ritaRuta(); });
    drag(e, 'Textstorlek', t.s || 1, 0.75, 1.5, function (v) { del('t').alla = {f: t.f || 'rak', s: Math.round(v * 100) / 100}; texter(); }, function () { var a = L().t.alla; L().t = {alla: a}; texter(); rensa(''); });
    e.appendChild(el('div', 'h3-under st-hjalp', 'Klockans storlek ändrar du genom att trycka på klockan.'));
  }
  function vRuta(e, id) {
    var so = sort(id), t = text(id), s = skalan(id), k = T.klNu();
    topp(e, rutNamn(id), true);
    if (so === 'knapp' && !FAST.some(function (x) { return x === id; })) knappVal(e, id);
    if (so === 'ned') nedVal(e, id);
    if (id === 'klocka') {
      fontVal(e, k.f[0], function (f) { andra(function () { klSatt(f, null); }); rensaSpara('klocka'); });
      drag(e, 'Storlek', k.s, 64, k.max, function (v) { klSatt(null, Math.round(v)); }, function () { trang('klocka'); });
    } else {
      function storlek(v) { var r = rutan(id), z = skalan(id); v = Math.round(v * 100) / 100; if (!r) return; var w = r.w * v / z, h = r.h * v / z, q = {x: klam(r.x + (r.x + r.w / 2 > B / 2 ? r.w - w : 0), 12, B - w - 12), y: klam(r.y + (r.y + r.h / 2 > HO / 2 ? r.h - h : 0), 12, HO - h - 12), w: w, h: h}; satPlats(id, q, v); lagg(); var m = val.ramar[id]; if (m) stall(m, rutan(id), id); }
      rad(e, [['Liten', 0.8], ['Mellan', 1], ['Stor', 1.3]].map(function (x) { return chip(x[0], Math.abs(s - x[1]) < 0.03, function () { minns(); storlek(x[1]); trang(id); spara(); T.rita(); ritaRuta(); }); }));
      drag(e, 'Storlek', s, 0.6, 2.2, storlek, function () { trang(id); });
      if (id !== 'knappar' && so !== 'dorr') {
        under(e, 'Text');
        fontVal(e, t.f, function (f) { andra(function () { var a = del('t')[id] || {}; a.f = f; L().t[id] = a; }); rensaSpara(id); });
        drag(e, 'Textstorlek', t.s, 0.75, 1.5, function (v) { var a = del('t')[id] || {}; a.s = Math.round(v * 100) / 100; L().t[id] = a; texter(); var m = val.ramar[id]; if (m) stall(m, rutan(id), id); }, function () { trang(id); });
      }
    }
    rad(e, [chip('Som från början', false, function () { andra(function () { if (L().r) delete L().r[id]; if (L().t) delete L().t[id]; if (id === 'klocka') klSatt('rak', 104); if (FAST.indexOf(id) < 0) laggNy(id); }); rensaSpara(id); }), chip('Ta bort', false, function () { taBort(id); })]);
  }
  /** Rutan växte: får den inte plats flyttas den till närmaste lediga plats. */
  function trang(id) { lagg(); var r = rutan(id), p; if (r && (ute(r) || krockar(r, id, andras(id)))) { p = plats(r, id); if (p) satPlats(id, p, id === 'klocka' ? 1 : skalan(id)); lagg(); } }
  function rensaSpara(id) { trang(id); spara(); T.rita(); ritaRuta(); }

  function vNy(e) {
    topp(e, 'Lägg till', true);
    var g = el('div', 'st-katalog'), b = Object.keys(L().bort || {}), h = husLage().bort;
    function kort(ic, namn, sub, fn, pa) { var k = knapp('st-ny2' + (pa ? ' vald' : ''), '', fn, 'Lägg till ' + namn); k.appendChild(ikon(ic)); var t = el('div', ''); t.appendChild(el('b', '', namn)); t.appendChild(el('div', 'h3-under', sub)); k.appendChild(t); g.appendChild(k); }
    b.forEach(function (id) { kort('restart', rutNamn(id), 'Ta tillbaka', function () { andra(function () { delete L().bort[id]; }); trang(id); spara(); valj(id); }); });
    if (h) kort('home', 'Lägenheten', 'Ta tillbaka', function () { andra(function () { delete L().hus.bort; }); valj('hus'); });
    Object.keys(NYA).forEach(function (so) {
      var har = so !== 'knapp' && so !== 'ned' && finns(so);
      kort(NYA[so][0], NYA[so][1], har ? 'Finns redan' : NYA[so][2], function () {
        if (har) { valj(so); return; }
        var id = so, i = 2; while ((L().nya || {})[id]) id = so + i++;
        if (i > 9) return;
        andra(function () { del('nya')[id] = {}; });
        if (!laggNy(id)) { angra(); val.flik = 'ny'; ritaRuta(); n.struta.firstChild.appendChild(el('div', 'h3-under st-hjalp', 'Den får inte plats. Ta bort eller förminska något först.')); return; }
        spara(); T.rita(); valj(id);
      }, har);
    });
    e.appendChild(g);
  }
  function laggNy(id) { ritaNya(); texter(); var r = nya[id] ? {w: nya[id].offsetWidth, h: nya[id].offsetHeight} : null, p; if (!r) return false; r.x = 176; r.y = 520; if (L().r) delete L().r[id]; nya[id].style.left = '-3000px'; p = plats(r, id, true); if (!p) return false; satPlats(id, p); lagg(); return true; }
  function falt(typ, v, tips, klar) {
    var i = el('input', 's3-falt st-falt'); i.type = typ; i.value = v || ''; if (tips) i.placeholder = tips; i.setAttribute('aria-label', tips || 'Datum');
    i.onchange = function () { klar(i.value); }; i.onkeydown = function (ev) { ev.stopPropagation(); if (ev.keyCode === 13) i.blur(); }; return i;
  }
  function nedVal(e, id) {
    var o = L().nya[id] || {}, r;
    r = rad(e, [falt('text', o.n, 'Till vad?', function (v) { andra(function () { L().nya[id].n = v.slice(0, 40); }); }), falt('date', o.d, 'Dag', function (v) { andra(function () { if (v) L().nya[id].d = v; else delete L().nya[id].d; }); })]); r.className += ' tva';
    e.appendChild(el('div', 'h3-under st-hjalp', 'Utan egen dag visas samma nedräkning som på My TV.'));
  }
  function knappVal(e, id) {
    var o = L().nya[id] || {}, g = H().grupper(), l = [], r;
    if (T.mer() && T.mer().mys()) l.push(['mys', 'Mys']);
    H().scener().concat(g.light || [], g.fan || []).slice(0, 40).forEach(function (s) { l.push([s.entity_id, H().name(s)]); });
    under(e, 'Vad ska knappen göra?');
    r = rad(e, l.map(function (x) { return chip(x[1], o.e === x[0], function () { andra(function () { L().nya[id].e = x[0]; }); ritaRuta(); }); })); r.className += ' lang';
  }
  function vHus(e) {
    var h = husLage();
    topp(e, 'Lägenheten', true);
    function s(v) { satHus({x: husLage().x, y: husLage().y, s: v}); T.zooma(); if (val.ramar.hus && husram()) stall(val.ramar.hus, husram(), 'hus'); }
    if (!h.bort) drag(e, 'Storlek', h.s, 0.5, 1.35, s, function () {});
    function p(namn, x) { return chip(namn, !h.bort && Math.abs(h.x - x) < 5 && Math.abs(h.y) < 40, function () { andra(function () { L().hus = {x: x, y: 0, s: h.s}; }); ritaRuta(); }); }
    rad(e, [p('Vänster', -190), p('Mitten', 0), p('Höger', 190), chip('Dölj', h.bort, function () { andra(function () { L().hus = {x: h.x, y: h.y, s: h.s}; if (!h.bort) L().hus.bort = true; }); ritaRuta(); })]);
    rad(e, [chip('Som från början', false, function () { andra(function () { delete L().hus; }); ritaRuta(); })]);
    e.appendChild(el('div', 'h3-under st-hjalp', 'Dra i lägenheten för att lägga den precis där du vill.'));
  }
  function vSkylt(e) {
    var s = skylt(), t = L().skylt || {};
    topp(e, 'Skyltarna', true);
    function vx(k, namn) { return chip(namn, s[k], function () { andra(function () { del('skylt')[k] = !s[k]; }); ritaRuta(); }); }
    under(e, 'Det här ska synas'); rad(e, [vx('lampor', 'Lampor'), vx('musik', 'Musik och tv'), vx('temp', 'Temperatur'), vx('namn', 'Rummets namn')]);
    under(e, 'När'); rad(e, [chip('Alltid', !s.pa, function () { andra(function () { del('skylt').pa = false; }); ritaRuta(); }), chip('Bara när något är på', s.pa, function () { andra(function () { del('skylt').pa = true; }); ritaRuta(); })]);
    drag(e, 'Storlek', t.s || 1, 0.7, 1.5, function (v) { del('skylt').s = Math.round(v * 100) / 100; T.omSkyltar(); }, function () {});
    under(e, 'Typsnitt'); fontVal(e, text('skylt').f, function (f) { andra(function () { del('t').skylt = {f: f}; }); ritaRuta(); });
  }
  function vMeny(e) {
    var m = meny(), l = menyRad(T.radAlla(), true), v = val.knapp, r;
    topp(e, 'Menyn', true);
    rad(e, [['Vänster', 'v'], ['Längst ner', 'n'], ['Höger', 'h']].map(function (x) { return chip(x[0], m.p === x[1], function () { andra(function () { del('meny').p = x[1]; T.glomRad(); }, true); ritaRuta(); }); }));
    under(e, 'Tryck på en knapp för att flytta eller dölja den');
    r = el('div', 'st-meny');
    l.forEach(function (x) { var b = knapp('st-mk' + (v === x[1] ? ' vald' : '') + (m.dolda[x[1]] ? ' dold' : ''), '', function () { val.knapp = v === x[1] ? '' : x[1]; ritaRuta(); }, x[1]); b.appendChild(ikon(x[0])); b.appendChild(el('span', '', x[1])); r.appendChild(b); });
    e.appendChild(r);
    if (v) {
      function flytta(d) { return function () { andra(function () { var o = l.map(function (x) { return x[1]; }), i = o.indexOf(v), j = klam(i + d, 0, o.length - 1); o.splice(i, 1); o.splice(j, 0, v); del('meny').ordn = o; T.glomRad(); }); ritaRuta(); }; }
      r = [chip('Tidigare', false, flytta(-1)), chip('Senare', false, flytta(1))];
      if (v !== 'Hem' && v !== 'Anpassa') r.push(chip(m.dolda[v] ? 'Visa' : 'Dölj', false, function () { andra(function () { var q = del('meny'); q.dolda = q.dolda || {}; if (q.dolda[v]) delete q.dolda[v]; else q.dolda[v] = 1; T.glomRad(); }); ritaRuta(); }));
      rad(e, r);
    }
    under(e, 'Typsnitt'); fontVal(e, text('rad').f, function (f) { andra(function () { del('t').rad = {f: f}; }); ritaRuta(); });
    rad(e, [chip('Som från början', false, function () { andra(function () { delete L().meny; if (L().t) delete L().t.rad; val.knapp = ''; T.glomRad(); }, true); ritaRuta(); })]);
  }
  function vBg(e) {
    var g = L().bg || {}, r = el('div', 'st-farger'), lista = val.foton;
    topp(e, 'Bakgrund', true);
    function satt2(t) { andra(function () { if (t) del('bg').t = t; else delete del('bg').t; }); ritaRuta(); }
    function prov(ut, namn, bg, id) { var b = knapp('st-farg' + ((g.t || '') === id ? ' vald' : ''), '', function () { satt2(id); }, 'Bakgrund: ' + namn), p = el('div', 'st-fprov'); p.style.background = bg; b.appendChild(p); b.appendChild(el('div', '', id === 'svart' && !T.natt() ? 'Vit' : namn)); ut.appendChild(b); }
    FARG.forEach(function (f) { prov(r, f[1], f[T.natt() ? 3 : 2], f[0]); }); e.appendChild(r);
    under(e, 'Foton från Uppsala'); r = el('div', 'st-farger'); FOTO.forEach(function (f) { prov(r, f[1], 'center / cover url("' + T.BAS + 'v-' + f[0] + '-l.webp")', 'uppsala:' + f[0]); }); e.appendChild(r);
    under(e, 'Egna foton');
    if (!H().bildLista || lista === false) e.appendChild(el('div', 'h3-under st-hjalp', 'Lägg foton i mappen Paddan-bilder på Drive, samma som bildspelet, så dyker de upp här.'));
    else if (!lista) { e.appendChild(el('div', 'h3-under st-hjalp', 'Hämtar …')); if (!val.hamtar) { val.hamtar = true; H().bildLista(function (l) { val.hamtar = false; val.foton = l && l.length ? l.slice(0, 24) : false; if (val.flik === 'bg') ritaRuta(); }); } }
    else rad(e, lista.map(function (x, i) { return chip(x.namn || 'Foto ' + (i + 1), g.t === 'egen:' + x.id, function () { satt2('egen:' + x.id); }); })).className += ' lang';
    under(e, 'Rutorna');
    drag(e, 'Genomskinligt glas', g.g === undefined ? 32 : g.g, 0, 100, function (v) { del('bg').g = Math.round(v); bakgrund(); }, function () {});
    if (g.g !== undefined) rad(e, [chip('Vanligt glas', false, function () { andra(function () { delete L().bg.g; }); ritaRuta(); })]);
  }
  var PROV = [['newyear', 'Nyår', 'Nyårsafton'], ['christmas', 'Jul', 'Julafton'], ['lucia', 'Lucia', 'Lucia'], ['hearts', 'Alla hjärtans dag', 'Alla hjärtans dag'], ['easter', 'Påsk', 'Påskafton'], ['valborg', 'Valborg', 'Valborgsmässoafton'], ['flags', 'Nationaldagen', 'Sveriges nationaldag'],
    ['midsummer', 'Midsommar', 'Midsommarafton'], ['halloween', 'Halloween', 'Halloween'], ['birthday-g', 'Födelsedag', 'Grattis på födelsedagen!'], ['barca', 'Matchdag', 'Matchdag 21:00']];
  function vHog(e) {
    var pa = D().hog !== false, d = window.Festive && Festive.today ? Festive.today() : null;
    topp(e, 'Högtider', true);
    e.appendChild(el('div', 'h3-under st-hjalp', 'Startsidan följer samma högtider, födelsedagar och matchdagar som My TV: namnet på dagen, färgerna och rörelsen.'));
    rad(e, [chip('På', pa, function () { andra(function () { D().hog = true; }); ritaRuta(); }), chip('Av', !pa, function () { andra(function () { D().hog = false; }); ritaRuta(); })]);
    if (!window.Festive) return;
    if (pa) {
      under(e, 'Titta hur det ser ut');
      rad(e, PROV.map(function (x) { return chip(x[1], val.prov === x[0], function () { val.prov = x[0]; Festive.preview(x[0], x[2], false); T.rita(); ritaRuta(); }); }).concat(val.prov ? [chip('Tillbaka till i dag', false, function () { val.prov = ''; Festive.preview(); T.rita(); ritaRuta(); })] : []));
      if (!val.prov) e.appendChild(el('div', 'h3-under st-hjalp', d ? 'I dag: ' + d.name : 'I dag är en vanlig dag.'));
    }
  }
  function vSidor(e) {
    var d = D(), nu = sidan();
    topp(e, 'Mina startsidor', true);
    d.sidor.forEach(function (s) {
      var r = el('div', 'st-sida' + (s === nu ? ' vald' : '')), v = knapp('st-snamn', '', function () { minns(); val.sida = s.id; d.vald = s.id; d.vid = Date.now(); klFran(s); spara(); T.glomRad(); T.rita(); ritaRuta(); }, 'Visa startsidan ' + s.n);
      v.appendChild(el('b', '', s.n)); v.appendChild(el('div', 'h3-under', (s === nu ? 'Visas nu' : 'Tryck för att byta') + (d.auto && s.fran ? ', från ' + s.fran : ''))); r.appendChild(v);
      if (d.auto) { r.appendChild(knapp('s3-steg', '−', function () { tid(s, -30); }, 'Tidigare')); r.appendChild(el('span', 'st-tid', s.fran || 'Ingen tid')); r.appendChild(knapp('s3-steg', '+', function () { tid(s, 30); }, 'Senare')); }
      e.appendChild(r);
    });
    function tid(s, x) { andra(function () { var m = /^(\d\d):(\d\d)$/.exec(s.fran || ''), t = m ? (+m[1] * 60 + +m[2] + x + 1440) % 1440 : 1080; s.fran = T.tva(Math.floor(t / 60)) + ':' + T.tva(t % 60); }); ritaRuta(); }
    if (val.dop) rad(e, [falt('text', nu.n, 'Sidans namn', function (v) { v = v.trim(); if (v) andra(function () { nu = sidan(); nu.n = v.slice(0, 24); }); val.dop = false; ritaRuta(); })]);
    var k = [];
    if (d.sidor.length < 6) k.push(chip('Spara som ny', true, function () {
      minns(); var id = 1, namn = ['Vardag', 'Kväll', 'Helg', 'Fest', 'Natt', 'Resa'], ny;
      d.sidor.forEach(function (s) { id = Math.max(id, s.id + 1); namn = namn.filter(function (x) { return x !== s.n; }); });
      klI(nu); ny = {id: id, n: namn[0] || 'Sida ' + id, l: kopia(nu.l)}; d.sidor.push(ny); d.vald = val.sida = id; d.vid = Date.now(); val.dop = true; spara(); T.rita(); ritaRuta();
    }));
    k.push(chip('Byt namn', false, function () { val.dop = !val.dop; ritaRuta(); }));
    if (d.sidor.length > 1) k.push(chip('Ta bort ' + nu.n, false, function () { minns(); d.sidor = d.sidor.filter(function (s) { return s.id !== nu.id; }); d.vald = val.sida = d.sidor[0].id; d.vid = Date.now(); klFran(d.sidor[0]); spara(); T.glomRad(); T.rita(); ritaRuta(); }));
    rad(e, k);
    if (d.sidor.length > 1) { under(e, 'Byt efter klockan'); rad(e, [chip('Paddan byter själv', !!d.auto, function () { andra(function () { d.auto = true; d.vid = Date.now(); if (!d.sidor.some(function (s) { return s.fran; })) { d.sidor[0].fran = '07:00'; d.sidor[1].fran = '18:00'; } }); ritaRuta(); }), chip('Jag byter själv', !d.auto, function () { andra(function () { d.auto = false; }); ritaRuta(); })]); }
    else e.appendChild(el('div', 'h3-under st-hjalp', 'Spara den du har nu som en ny, och ändra den sedan hur du vill. Den gamla finns kvar.'));
  }
  // Klockans stil: 'hus.klocka' tills den ändras här eller det finns flera startsidor, sedan har varje sida sin egen
  function klSatt(f, s) { var k = T.klNu(); L().kl = {f: f || k.f[0], s: s || k.s}; T.klLagg(); lagg(); }
  function klI(s) { if (!s.l.kl) { var k = T.klNu(); s.l.kl = {f: k.f[0], s: k.s}; } }
  function klFran(s) { klI(s); }

  // MARK: - Ihop med hem3d.js

  return {
    bygg: function () {
      n.stbg = el('div', 'st-bg'); n.stbg.style.display = 'none'; n.stfest = el('div', 'st-fest');
      n.yta.insertBefore(n.stfest, n.hus); n.yta.insertBefore(n.stbg, n.stfest);
      n.stdag = el('span', 'st-dag'); n.stned = el('div', 'st-ned'); n.hej.appendChild(n.stned);
      var r = el('div', 'st-drad'); n.hej.insertBefore(r, n.datum); r.appendChild(n.datum); r.appendChild(n.stdag);
      lyssna();
    },
    rita: function () { if (!val.drar) { las(); if (val.pa && val.sida && !hitta(val.sida)) val.sida = dok.vald; } ritaNya(); texter(); bakgrund(); ritaFest(); T.klLagg(); lagg(); if (!T.vy()) T.zooma(); ramar(); },
    tick: function () { if (!H() || val.drar) return; var id = sidan().id; if (this._id && this._id !== id && !T.vy()) { this._id = id; T.glomRad(); T.rita(); return; } this._id = id; ritaFest(); if (!T.vy()) ritaNya(); },
    klass: function () { return (val.pa ? ' st-andra' : '') + (lagd.foto && !T.vy() ? ' st-foto' : '') + (lagd.glas && !T.vy() ? ' st-g' : '') + (fest.k && !T.vy() ? ' st-hog' : ''); },
    lagg: lagg, hus: husT, meny: menyRad, skylt: skylt, skyltText: skyltText, pa: function () { return val.pa; }, oppna: oppna, stang: stang, valj: valj,
    klPref: function () { return L().kl || null; }, klSpar: function (k) { if (D().sidor.length > 1 || L().kl) { L().kl = k; spara(); } },
    klNyckel: function () { var r = L().r || {}; return JSON.stringify([r.klocka, r.knappar]); }, egen: function (id) { return !T.vy() && !!(L().r || {})[id]; },
    bakat: function () { if (!val.pa) return false; if (val.id || val.flik) { val.id = val.flik = ''; ramar(); ritaRuta(); } else stang(); return true; },
    _sidan: function () { return sidan(); }, _rutan: rutan, _alla: alla
  };
};
