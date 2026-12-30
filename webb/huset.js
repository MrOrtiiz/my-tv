/*
 * Husportalen (huset.html, 2026-12-20): justera planritningen som Paddan visar i O.R.T.I. Hem (gruppen Huset).
 *
 *   Möbler     flytta (dra), vrid (handtaget eller knapparna), ändra storlek och typ, ta bort, lägg till
 *   Rum        namn och färg (som listan och planen på Paddan visar)
 *   Enheter    vilka lampor, högtalare, TV:ar … som hör till vilket rum: Home Assistants områden, ändras direkt i HA
 *   Väggar     flytta, förläng, ta bort och lägg till väggar och fönster, och gör en dörr (en öppning) i en vägg
 *
 * Allt utom enheterna sparas i Prefs 'hus.mobler' (webb.hemma:fmtv.prefs → valvet hemma.hus.mobler), samma post som
 * Paddans egen redigering: {v: 2, andra: {nyckel: {x, y, r, b, d, h, kat, bort}}, extra: [{t, kat, x, y, r, b, d, h}],
 * rum: {område: {namn, farg}}, plan: {vaggar, fonster} | null}. Paddan (tv/hemstyr.js) hämtar valvet själv.
 * Ritningen och möblerna kommer från tv/hus3d-modell.js och tv/hus3d.js på main (samma kod som Paddan).
 * Enheterna: Home Assistant utifrån (Nabu Casa, hemma.hass.fjarr) och token (hemma.hass.token) ur valvet, över WebSocket.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var LS = window.localStorage, HP = 'webb.hemma:fmtv.prefs', HASSK = 'webb.valv.hass', NS = 'http://www.w3.org/2000/svg';
  function read(k, d) { try { var v = JSON.parse(LS.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function kopia(o) { return JSON.parse(JSON.stringify(o)); }
  function r2(v) { return Math.round(v * 100) / 100; }
  function snap(v, s) { return Math.round(v / (s || 0.05)) * (s || 0.05); }

  // Rummen [[område, namn, färg]] kommer från Mac minin med ritningen (tv/hemmet.js, HEM3D_HUS), inte från koden (2026-12-31)
  var RUM = [];
  // Samma som tv/hemstyr.js (HUS_STIL)
  var STIL = {golv: '#0A1520', rumAlfa: 0.3, rumKant: true, golvKant: null, tomt: '#070E16', vagg: '#E9C46A', vaggSida: '#5A4719',
    vaggKant: null, glas: 'rgba(90,200,250,0.65)', mobel: 'mono', monoFarg: '#233547', vaggH: 0.55,
    tre: {vaggKant: 'rgba(255,225,150,0.9)', monoFarg: '#33475C'}, bg: '#050B12'};
  var KAT = {bed: 'Säng', sofa: 'Soffa', hornsoffa: 'Hörnsoffa', chair: 'Stol', table: 'Bord', storage: 'Skåp', television: 'TV',
    toilet: 'Toalett', sink: 'Handfat', bathtub: 'Badkar', stove: 'Spis', oven: 'Ugn', washerdryer: 'Tvättmaskin', refrigerator: 'Kyl'};
  // Nya möbler: typ → [namn, bredd, djup, höjd, kategori]
  var NYA = {sang: ['Säng 90', 1.0, 2.0, 0.5, 'bed'], sang150: ['Säng 150', 1.55, 2.05, 0.5, 'bed'], dubbelsang: ['Dubbelsäng 180', 1.85, 2.05, 0.5, 'bed'],
    rakSoffa: ['Soffa', 2.0, 0.85, 0.8, 'sofa'], hornsoffa: ['Hörnsoffa', 2.5, 1.65, 0.8, 'hornsoffa'], fatolj: ['Fåtölj', 0.8, 0.8, 0.8, 'sofa'],
    soffbord: ['Soffbord', 1.2, 0.7, 0.45, 'table'], matbord: ['Matbord', 2.0, 1.0, 0.75, 'table'],
    runtBord: ['Runt bord', 1.1, 1.1, 0.75, 'table', 'rund'], ovaltBord: ['Ovalt bord', 1.9, 1.0, 0.75, 'table', 'rund'], skrivbord: ['Skrivbord', 1.3, 0.65, 0.75, 'table'],
    stol: ['Stol', 0.45, 0.5, 0.9, 'chair'], tv: ['TV', 1.3, 0.1, 1.1, 'television'], tvbank: ['TV-bänk', 1.8, 0.4, 0.5, 'storage'],
    byra: ['Byrå', 1.0, 0.5, 0.8, 'storage'], garderob: ['Garderob', 1.0, 0.6, 2.0, 'storage'], bokhylla: ['Bokhylla', 0.8, 0.3, 1.9, 'storage'],
    kyl: ['Kyl', 0.6, 0.65, 1.8, 'refrigerator'], tvatt: ['Tvättmaskin', 0.6, 0.6, 0.85, 'washerdryer']};
  // Enheternas typer i listan (sensorer m.m. bara med "Visa allt")
  var TYPER = {light: 'Lampa', switch: 'Brytare', media_player: 'Media', camera: 'Kamera', climate: 'Klimat', fan: 'Fläkt', cover: 'Gardin/port',
    vacuum: 'Dammsugare', lock: 'Lås', humidifier: 'Luftfuktare', water_heater: 'Varmvatten', remote: 'Fjärr', siren: 'Siren'};

  var FORMER = [['', 'Rektangel'], ['rundad', 'Rundade hörn'], ['oval', 'Oval'], ['rund', 'Rund']];
  var flerLage = false;   // "Välj flera": varje tryck lägger till eller tar bort en möbel (mobilen; på datorn Shift/⌘)
  var M = null, data = null, sc = null, tab = 'mobler', sel = null, rumVal = '', hist = [], laget = '', zoom = 1, pan = [0, 0];
  var BOX = null, tre = {pa: false, yaw: 0.6, tilt: 0.95};

  // MARK: - Ladda koden från main (samma som Paddan)

  var ROOT = new URL('../', document.baseURI).href;
  var SRC = ROOT.replace(/(\/MrOrtiiz\/my-tv\/)[^\/]+\/$/i, '$1main/');
  function mainSha() {
    // raw.githack ligger 10–15 minuter efter en gren: slå upp mains senaste commit (som ram.html)
    if (!/\/MrOrtiiz\/my-tv\/main\/$/i.test(SRC)) return Promise.resolve();
    return fetch('https://api.github.com/repos/MrOrtiiz/my-tv/commits/main', {headers: {Accept: 'application/vnd.github.sha'}, cache: 'no-cache'})
      .then(function (r) { return r.ok ? r.text() : ''; })
      .then(function (sha) { sha = String(sha || '').trim(); if (/^[0-9a-f]{40}$/.test(sha)) SRC = SRC.replace(/main\/$/, sha + '/'); }, function () {});
  }
  function skript(u) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = u; s.onload = res; s.onerror = function () { rej(new Error('Laddar inte ' + u)); };
      document.head.appendChild(s);
    });
  }

  // MARK: - Data

  function prefs() { return read(HP, {}) || {}; }
  function las() {
    var m = prefs()['hus.mobler'];
    if (!m || m instanceof Array || m.v !== 2) m = {};
    return {v: 2, andra: m.andra || {}, extra: m.extra || [], rum: m.rum || {}, plan: m.plan || null};
  }
  var sparTimer = 0;
  function spara(text) {
    var p = prefs(); p['hus.mobler'] = data; write(HP, p);
    status('Sparar …');
    clearTimeout(sparTimer);
    sparTimer = setTimeout(function () {
      if (!window.Valv || !Valv.on()) { status('Sparat här · lås upp valvet för Paddan'); return; }
      Valv.sync().then(function (r) {
        status(r && r.ok ? 'Sparat i valvet · Paddan hämtar det' : 'Valvet: ' + ((r && r.error) || 'sparade inte'));
      }, function (e) { status('Valvet: ' + e.message); });
    }, 1200);
    if (text) toast(text);
  }
  function andra(fn, text) {   // en ändring: ångra-steg, bygg om, spara
    hist.push(JSON.stringify(data)); if (hist.length > 60) hist.shift();
    fn();
    bygg(); rita(); panel(); spara(text);
    $('undo').disabled = !hist.length;
  }
  function angra() {
    if (!hist.length) return;
    data = JSON.parse(hist.pop()); sel = null;
    bygg(); rita(); panel(); spara('Ångrat');
    $('undo').disabled = !hist.length;
  }
  function rumNamn(a) { var o = data.rum[a]; if (o && o.namn) return o.namn; for (var i = 0; i < RUM.length; i++) if (RUM[i][0] === a) return RUM[i][1]; return a; }
  function rumFarg(a) { var o = data.rum[a]; if (o && /^#[0-9a-f]{6}$/i.test(o.farg || '')) return o.farg; for (var i = 0; i < RUM.length; i++) if (RUM[i][0] === a) return RUM[i][2]; return '#8C99A6'; }
  function vaggar() { return (data.plan && data.plan.vaggar) || M.plan.vaggar; }
  function fonster() { return (data.plan && data.plan.fonster) || M.plan.fonster; }
  function egenPlan() { if (!data.plan) data.plan = {vaggar: kopia(M.plan.vaggar), fonster: kopia(M.plan.fonster)}; return data.plan; }

  function bygg() {
    sc = Hus3D.scen({rum: RUM.map(function (r) { return {a: r[0], p: []}; }), andra: data.andra, extra: data.extra, plan: data.plan, oppna: [], fonster: [], tomt: []});
  }
  /** De valda möblerna (nycklar). sel = {typ: 'm', n: den senast valda, fler: alla valda}. */
  function valda() { return sel && sel.typ === 'm' ? (sel.fler || [sel.n]) : []; }
  function valjMobler(lista) { sel = lista.length ? {typ: 'm', n: lista[lista.length - 1], fler: lista.slice()} : null; }
  function formAv(m) { return Hus3D.formHorn && m.form ? Hus3D.formHorn(m.c[0], m.c[1], m.b, m.d, m.yaw, m.form) : hornen(m); }
  function taBortAlla(lista) {   // de skannade först, sedan de tillagda bakifrån (så att nycklarna stämmer)
    lista.filter(function (k) { return !/^x\d+$/.test(k); }).forEach(taBort);
    lista.filter(function (k) { return /^x\d+$/.test(k); }).sort(function (a, b) { return +b.slice(1) - +a.slice(1); }).forEach(taBort);
  }
  function mobel(nyckel) { for (var i = 0; sc && i < sc.mobler.length; i++) if (sc.mobler[i].nyckel === nyckel) return sc.mobler[i]; return null; }
  function satt(nyckel, v) {   // ändra en möbel: de skannade i andra, de tillagda i extra
    var m = /^x(\d+)$/.exec(nyckel);
    if (m) { var ex = data.extra[+m[1]]; for (var k in v) ex[k] = v[k]; return; }
    var gl = data.andra[nyckel] || {}; for (var k2 in v) gl[k2] = v[k2]; data.andra[nyckel] = gl;
  }
  function taBort(nyckel) {
    var m = /^x(\d+)$/.exec(nyckel);
    if (!m) { satt(nyckel, {bort: true}); return; }
    var i = +m[1], nya = {};
    data.extra.splice(i, 1);
    Object.keys(data.andra).forEach(function (k) {   // de tillagdas nycklar flyttas ett steg
      var q = /^x(\d+)$/.exec(k);
      if (!q) nya[k] = data.andra[k]; else if (+q[1] > i) nya['x' + (+q[1] - 1)] = data.andra[k]; else if (+q[1] < i) nya[k] = data.andra[k];
    });
    data.andra = nya;
  }

  // MARK: - Ritningen (SVG, meter)

  function hornen(m) {
    var a = m.yaw * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux, w = m.b / 2, h = m.d / 2, cx = m.c[0], cy = m.c[1];
    return [[cx - w * ux - h * vx, cy - w * uy - h * vy], [cx + w * ux - h * vx, cy + w * uy - h * vy],
      [cx + w * ux + h * vx, cy + w * uy + h * vy], [cx - w * ux + h * vx, cy - w * uy + h * vy]];
  }
  function inuti(pt, poly) {
    var c = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var a = poly[i], b = poly[j];
      if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  function mitt(poly) { var x = 0, y = 0; poly.forEach(function (p) { x += p[0]; y += p[1]; }); return [x / poly.length, y / poly.length]; }
  function pts(poly) { return poly.map(function (p) { return r2(p[0]) + ',' + r2(p[1]); }).join(' '); }
  function rumPoly(a) { var p = M.plan.rum[a], o = []; if (!p) return null; for (var i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; }
  function rumVid(pt) { for (var i = 0; i < RUM.length; i++) { var p = rumPoly(RUM[i][0]); if (p && inuti(pt, p)) return RUM[i][0]; } return ''; }
  function nod(namn, attr, foralder) {
    var e = document.createElementNS(NS, namn);
    for (var k in attr) if (attr[k] !== undefined && attr[k] !== null) e.setAttribute(k, attr[k]);
    if (foralder) foralder.appendChild(e);
    return e;
  }
  function grans() {
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    function ta(x, y) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    vaggar().forEach(function (v) { ta(v[0], v[1]); ta(v[2], v[3]); });
    Object.keys(M.plan.rum).forEach(function (a) { var p = M.plan.rum[a]; for (var i = 0; i < p.length; i += 2) ta(p[i], p[i + 1]); });
    return [x0 - 0.35, y0 - 0.35, x1 - x0 + 0.7, y1 - y0 + 0.7];
  }
  function vyBox() {
    var w = BOX[2] / zoom, h = BOX[3] / zoom;
    var x = Math.max(BOX[0], Math.min(BOX[0] + BOX[2] - w, BOX[0] + BOX[2] / 2 - w / 2 + pan[0]));
    var y = Math.max(BOX[1], Math.min(BOX[1] + BOX[3] - h, BOX[1] + BOX[3] / 2 - h / 2 + pan[1]));
    return [x, y, w, h];
  }

  var enh = {ok: false, laddar: false, fel: '', areas: [], ent: [], dev: {}, st: {}, allt: false};

  function rita() {
    var s = $('plan'); s.textContent = '';
    var vb = vyBox(); s.setAttribute('viewBox', vb.map(r2).join(' '));
    var k = mpp();   // meter per skärmpixel
    nod('rect', {x: BOX[0] - 5, y: BOX[1] - 5, width: BOX[2] + 10, height: BOX[3] + 10, fill: '#050B12'}, s);
    (M.plan.tomt || []).forEach(function (t) { var p = []; for (var i = 0; i < t.length; i += 2) p.push([t[i], t[i + 1]]); nod('polygon', {points: pts(p), fill: '#0B1520'}, s); });
    // Rummen
    var gr = nod('g', {}, s);
    RUM.forEach(function (r) {
      var p = rumPoly(r[0]); if (!p) return;
      var vald = (tab === 'rum' || tab === 'enheter') && rumVal === r[0];
      nod('polygon', {points: pts(p), fill: rumFarg(r[0]), 'fill-opacity': vald ? 0.5 : 0.26, stroke: rumFarg(r[0]), 'stroke-opacity': vald ? 1 : 0.6,
        'stroke-width': vald ? 3 * k : 1.2 * k, 'data-rum': r[0]}, gr);
    });
    // Väggar och fönster
    var vg = nod('g', {}, s);
    vaggar().forEach(function (v, i) {
      var vald = sel && sel.typ === 'v' && sel.i === i;
      nod('rect', {x: Math.min(v[0], v[2]), y: Math.min(v[1], v[3]), width: Math.abs(v[2] - v[0]), height: Math.abs(v[3] - v[1]),
        fill: vald ? '#FFF1CF' : '#E9C46A', stroke: vald ? '#D9A441' : 'none', 'stroke-width': 2 * k}, vg);
    });
    fonster().forEach(function (v, i) {
      var vald = sel && sel.typ === 'f' && sel.i === i;
      nod('rect', {x: Math.min(v[0], v[2]), y: Math.min(v[1], v[3]), width: Math.abs(v[2] - v[0]), height: Math.abs(v[3] - v[1]),
        fill: vald ? '#C4F0FF' : 'rgba(90,200,250,0.75)', stroke: vald ? '#D9A441' : 'none', 'stroke-width': 2 * k}, vg);
    });
    // Möblerna
    var mg = nod('g', {opacity: tab === 'mobler' ? 1 : 0.55}, s);
    sc.mobler.forEach(function (m) {
      var vald = valda().indexOf(m.nyckel) >= 0;
      nod('polygon', {points: pts(formAv(m)), fill: vald ? '#3E5C7A' : '#2A3F55', stroke: vald ? '#D9A441' : '#7FA8C8',
        'stroke-width': (vald ? 2.4 : 1) * k}, mg);
      // framsidan (+djup): en kort linje, så att man ser vart möbeln vänder sig (inte på runda bord)
      var h = hornen(m);
      if (m.form !== 'rund') nod('line', {x1: r2(h[2][0]), y1: r2(h[2][1]), x2: r2(h[3][0]), y2: r2(h[3][1]), stroke: vald ? '#D9A441' : '#C4E4F2', 'stroke-width': 2 * k, opacity: 0.7}, mg);
    });
    // Namnen (och antal enheter under Enheter)
    var ng = nod('g', {'pointer-events': 'none'}, s);
    RUM.forEach(function (r) {
      var p = rumPoly(r[0]); if (!p) return;
      var c = mitt(p), t = nod('text', {x: r2(c[0]), y: r2(c[1]), 'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: '#FFF1CF',
        'font-size': r2(12 * k), 'font-weight': 650, opacity: tab === 'mobler' ? 0.45 : 0.9}, ng);
      var n = tab === 'enheter' && enh.ok ? enhIRum(r[0]).length : -1;
      t.textContent = rumNamn(r[0]) + (n >= 0 ? ' · ' + n : '');
    });
    // Markering och handtag
    var hg = nod('g', {}, s);
    if (drag && drag.typ === 'ruta' && drag.slut) {   // rutan när man drar runt flera
      var r0 = drag.start, r1 = drag.slut;
      nod('rect', {x: r2(Math.min(r0[0], r1[0])), y: r2(Math.min(r0[1], r1[1])), width: r2(Math.abs(r1[0] - r0[0])), height: r2(Math.abs(r1[1] - r0[1])),
        fill: 'rgba(217,164,65,0.12)', stroke: '#D9A441', 'stroke-width': 1.5 * k, 'stroke-dasharray': 5 * k + ' ' + 3 * k}, hg);
    }
    if (valda().length === 1) {
      var m = mobel(sel.n);
      if (m) {
        var hr = vrid(m);
        nod('line', {x1: r2(m.c[0]), y1: r2(m.c[1]), x2: r2(hr[0]), y2: r2(hr[1]), stroke: '#D9A441', 'stroke-width': 1.5 * k, 'stroke-dasharray': 4 * k + ' ' + 3 * k}, hg);
        nod('circle', {cx: r2(hr[0]), cy: r2(hr[1]), r: r2(9 * k), fill: '#D9A441', stroke: '#1A1204', 'stroke-width': 1.5 * k, 'data-h': 'vrid'}, hg);
      }
    }
    if (sel && (sel.typ === 'v' || sel.typ === 'f')) {
      var v = (sel.typ === 'v' ? vaggar() : fonster())[sel.i];
      if (v) andar(v).forEach(function (e, i) {
        nod('rect', {x: r2(e[0] - 7 * k), y: r2(e[1] - 7 * k), width: r2(14 * k), height: r2(14 * k), rx: r2(3 * k), fill: '#D9A441', stroke: '#1A1204',
          'stroke-width': 1.5 * k, 'data-h': 'ande' + i}, hg);
      });
    }
  }
  function mpp() { var s = $('plan'), vb = vyBox(); return Math.max(vb[2] / Math.max(200, s.clientWidth || 600), vb[3] / Math.max(200, s.clientHeight || 600)); }
  function vrid(m) {   // vridhandtaget: framför möbeln
    var a = m.yaw * Math.PI / 180, l = m.d / 2 + 0.45;
    return [m.c[0] - Math.sin(a) * l, m.c[1] + Math.cos(a) * l];
  }
  function andar(v) {   // väggens två ändar (mitt på kortsidorna)
    var x0 = Math.min(v[0], v[2]), x1 = Math.max(v[0], v[2]), y0 = Math.min(v[1], v[3]), y1 = Math.max(v[1], v[3]);
    return x1 - x0 >= y1 - y0 ? [[x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]] : [[(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1]];
  }

  // MARK: - Dra, peka

  var drag = null;
  function punkt(e) {
    var s = $('plan'), p = s.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    var q = p.matrixTransform(s.getScreenCTM().inverse()); return [q.x, q.y];
  }
  function traffMobel(pt) {
    var bast = null, yta = 1e9;
    sc.mobler.forEach(function (m) { if (inuti(pt, formAv(m)) && m.b * m.d < yta) { bast = m; yta = m.b * m.d; } });
    return bast;
  }
  function traffRekt(lista, pt, tol) {
    var bast = -1, yta = 1e9;
    lista.forEach(function (v, i) {
      var x0 = Math.min(v[0], v[2]) - tol, x1 = Math.max(v[0], v[2]) + tol, y0 = Math.min(v[1], v[3]) - tol, y1 = Math.max(v[1], v[3]) + tol;
      var a = (x1 - x0) * (y1 - y0);
      if (pt[0] >= x0 && pt[0] <= x1 && pt[1] >= y0 && pt[1] <= y1 && a < yta) { bast = i; yta = a; }
    });
    return bast;
  }
  function ner(e) {
    if (e.button > 0) return;
    var pt = punkt(e), h = e.target.getAttribute && e.target.getAttribute('data-h'), k = mpp();
    drag = {start: pt, flyttat: false, klient: [e.clientX, e.clientY], fore: JSON.stringify(data)};
    if (laget === 'dorr' && tab === 'vaggar') {
      var wi = traffRekt(vaggar(), pt, 8 * k);
      if (wi >= 0) andra(function () { gorDorr(wi, pt); }, 'Dörren är gjord');
      else toast('Tryck på en vägg');
      laget = ''; hint(); drag = null; return;
    }
    if (h === 'vrid' && valda().length === 1) { drag.typ = 'vrid'; }
    else if (h && /^ande/.test(h) && sel) { drag.typ = 'ande'; drag.ande = +h.slice(4); drag.v = kopia((sel.typ === 'v' ? vaggar() : fonster())[sel.i]); }
    else if (tab === 'mobler') {
      var m = traffMobel(pt), lagg = flerLage || e.shiftKey || e.metaKey || e.ctrlKey, nu = valda();
      if (m) {
        if (lagg) {   // lägg till eller ta bort ur de valda
          var ix = nu.indexOf(m.nyckel);
          if (ix >= 0) nu.splice(ix, 1); else nu.push(m.nyckel);
          valjMobler(nu);
        } else if (nu.indexOf(m.nyckel) < 0) valjMobler([m.nyckel]);
        else sel.n = m.nyckel;
        rumVal = m.rum || rumVid(m.c);
        if (valda().indexOf(m.nyckel) >= 0) {
          drag.typ = 'mobel'; drag.c0 = {};
          valda().forEach(function (k2) { var q = mobel(k2); if (q) drag.c0[k2] = [q.c[0], q.c[1], q.yaw]; });
        } else drag.typ = 'inget';
      } else if (zoom > 1 && !lagg) { drag.typ = 'pan'; drag.tom = true; drag.lagg = false; }
      else { drag.typ = 'ruta'; drag.tom = true; drag.lagg = lagg; }
    } else if (tab === 'vaggar') {
      var fi = traffRekt(fonster(), pt, 6 * k), vi = fi >= 0 ? -1 : traffRekt(vaggar(), pt, 6 * k);
      if (fi >= 0) { sel = {typ: 'f', i: fi}; drag.typ = 'flytta'; drag.v = kopia(fonster()[fi]); }
      else if (vi >= 0) { sel = {typ: 'v', i: vi}; drag.typ = 'flytta'; drag.v = kopia(vaggar()[vi]); }
      else { sel = null; drag.typ = 'pan'; }
    } else {
      var a = rumVid(pt);
      if (a) { rumVal = a; sel = null; } drag.typ = 'pan';
    }
    drag.pan0 = pan.slice();
    try { $('plan').setPointerCapture(e.pointerId); } catch (x) {}
    rita(); panel();
    e.preventDefault();
  }
  var ram = 0;
  function flytta(e) {
    if (!drag) return;
    if (!drag.flyttat && Math.abs(e.clientX - drag.klient[0]) + Math.abs(e.clientY - drag.klient[1]) < 4) return;
    var pt = punkt(e), dx = pt[0] - drag.start[0], dy = pt[1] - drag.start[1];
    if (!drag.flyttat) { drag.flyttat = true; if (drag.typ !== 'pan' && drag.typ !== 'ruta' && drag.typ !== 'inget') hist.push(drag.fore); $('undo').disabled = !hist.length; }
    if (drag.typ === 'pan') {
      if (zoom <= 1) return;
      var skala = mpp();
      drag.tom = false;
      pan = [drag.pan0[0] - (e.clientX - drag.klient[0]) * skala, drag.pan0[1] - (e.clientY - drag.klient[1]) * skala];
    } else if (drag.typ === 'inget') {
      return;
    } else if (drag.typ === 'ruta') {
      drag.slut = pt; drag.tom = false;
    } else if (drag.typ === 'mobel') {   // alla valda flyttas lika mycket
      var sx2 = snap(dx), sy2 = snap(dy);
      Object.keys(drag.c0).forEach(function (k2) { var c0 = drag.c0[k2]; satt(k2, {x: r2(c0[0] + sx2), y: r2(c0[1] + sy2), r: c0[2]}); });
    } else if (drag.typ === 'vrid') {
      var m = mobel(sel.n); if (!m) return;
      var vinkel = Math.atan2(pt[1] - m.c[1], pt[0] - m.c[0]) * 180 / Math.PI - 90;
      vinkel = e.shiftKey ? Math.round(vinkel) : Math.round(vinkel / 15) * 15;
      satt(sel.n, {x: r2(m.c[0]), y: r2(m.c[1]), r: ((vinkel % 360) + 360) % 360});
    } else if (drag.typ === 'flytta') {
      var lista = sel.typ === 'v' ? egenPlan().vaggar : egenPlan().fonster, v = drag.v, sx = snap(dx), sy = snap(dy);
      lista[sel.i] = [r2(v[0] + sx), r2(v[1] + sy), r2(v[2] + sx), r2(v[3] + sy)];
    } else if (drag.typ === 'ande') {
      var l2 = sel.typ === 'v' ? egenPlan().vaggar : egenPlan().fonster, w = drag.v.slice();
      var x0 = Math.min(w[0], w[2]), x1 = Math.max(w[0], w[2]), y0 = Math.min(w[1], w[3]), y1 = Math.max(w[1], w[3]), lang = x1 - x0 >= y1 - y0;
      if (lang) { if (drag.ande === 0) x0 = Math.min(x1 - 0.05, snap(x0 + dx)); else x1 = Math.max(x0 + 0.05, snap(x1 + dx)); }
      else { if (drag.ande === 0) y0 = Math.min(y1 - 0.05, snap(y0 + dy)); else y1 = Math.max(y0 + 0.05, snap(y1 + dy)); }
      l2[sel.i] = [r2(x0), r2(y0), r2(x1), r2(y1)];
    }
    if (!ram) ram = requestAnimationFrame(function () { ram = 0; if (drag && drag.typ !== 'pan' && drag.typ !== 'ruta') bygg(); rita(); });
  }
  function upp() {
    if (!drag) return;
    var d = drag; drag = null;
    if (d.typ === 'ruta' && d.slut) {   // alla möbler vars mitt ligger i rutan
      var x0 = Math.min(d.start[0], d.slut[0]), x1 = Math.max(d.start[0], d.slut[0]), y0 = Math.min(d.start[1], d.slut[1]), y1 = Math.max(d.start[1], d.slut[1]);
      var nu = d.lagg ? valda() : [];
      sc.mobler.forEach(function (m) { if (m.c[0] >= x0 && m.c[0] <= x1 && m.c[1] >= y0 && m.c[1] <= y1 && nu.indexOf(m.nyckel) < 0) nu.push(m.nyckel); });
      valjMobler(nu); rita(); panel();
      if (nu.length > 1) toast(nu.length + ' möbler valda');
      return;
    }
    if (d.tom && !d.flyttat && tab === 'mobler') {   // tryck på golvet: välj rummet, och avmarkera (inte i Välj flera)
      rumVal = rumVid(d.start) || rumVal;
      if (!d.lagg) sel = null;
      rita(); panel(); return;
    }
    if (d.flyttat && d.typ !== 'pan' && d.typ !== 'inget') { bygg(); rita(); panel(); spara(); }
  }

  function gorDorr(i, pt) {
    var p = egenPlan(), v = p.vaggar[i], bred = Math.max(0.5, Math.min(2.5, +(read('webb.hus.dorr', 0.9)) || 0.9));
    var x0 = Math.min(v[0], v[2]), x1 = Math.max(v[0], v[2]), y0 = Math.min(v[1], v[3]), y1 = Math.max(v[1], v[3]), nya = [];
    if (x1 - x0 >= y1 - y0) {
      var a = snap(pt[0] - bred / 2), b = a + bred;
      if (a - x0 > 0.04) nya.push([x0, y0, r2(a), y1]);
      if (x1 - b > 0.04) nya.push([r2(b), y0, x1, y1]);
    } else {
      var c = snap(pt[1] - bred / 2), d = c + bred;
      if (c - y0 > 0.04) nya.push([x0, y0, x1, r2(c)]);
      if (y1 - d > 0.04) nya.push([x0, r2(d), x1, y1]);
    }
    p.vaggar.splice.apply(p.vaggar, [i, 1].concat(nya));
    sel = null;
  }

  // MARK: - Panelen

  function el(tag, cls, foralder, text) {
    var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text;
    if (foralder) foralder.appendChild(e); return e;
  }
  function knapp(foralder, text, fn, cls) { var b = el('button', cls || 'ghost', foralder, text); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function tal(foralder, etikett, varde, fn, steg) {
    var l = el('label', 'tal', foralder); el('span', '', l, etikett);
    var i = el('input', '', l); i.type = 'number'; i.step = steg || '0.05'; i.min = '0'; i.value = r2(varde); i.inputMode = 'decimal';
    i.addEventListener('change', function () { var v = parseFloat(String(i.value).replace(',', '.')); if (isFinite(v) && v > 0) fn(v); else i.value = r2(varde); });
    return i;
  }
  function hint() {
    var t = {mobler: flerLage ? 'Tryck på möblerna du vill välja, eller dra en ruta runt dem. Dra en vald för att flytta alla.'
        : 'Dra en möbel för att flytta den, det gula handtaget (eller två fingrar) vrider. Dra en ruta på golvet för att välja flera. Nyp för att zooma.', rum: 'Tryck på ett rum för att byta namn eller färg.',
      enheter: 'Tryck på ett rum för att se och flytta dess enheter.', vaggar: 'Tryck på en vägg eller ett fönster. Dra för att flytta, de gula rutorna förlänger.'}[tab];
    if (laget === 'dorr') t = 'Tryck på väggen där dörren ska vara.';
    $('hint').textContent = t;
  }
  function panel() {
    var p = $('panel'); p.textContent = '';
    if (hand.pa) panelHand(p);
    ({mobler: panelMobler, rum: panelRum, enheter: panelEnheter, vaggar: panelVaggar})[tab](p);
    hint();
  }

  function formKnappar(foralder, lista) {   // bordens form: rektangel, rundade hörn, oval, rund
    var bord = lista.filter(function (m) { return m.kat === 'table'; });
    if (!bord.length) return;
    var f = el('div', 'rad knappar', foralder); el('span', '', f, bord.length > 1 ? 'Borden' : 'Form');
    FORMER.forEach(function (fo) {
      var nu = bord.every(function (m) { return fo[0] === 'oval' ? m.form === 'rund' && Math.abs(m.b - m.d) > 0.01 : fo[0] === 'rund' ? m.form === 'rund' && Math.abs(m.b - m.d) <= 0.01 : (m.form || '') === fo[0]; });
      var b = knapp(f, fo[1], function () {
        andra(function () {
          bord.forEach(function (m) {
            var v = {x: m.c[0], y: m.c[1], r: m.yaw, form: fo[0] === 'oval' ? 'rund' : fo[0]};
            if (fo[0] === 'rund') { var dia = r2(Math.max(0.6, Math.min(m.b, m.d) > 0.3 ? (m.b + m.d) / 2 : m.b)); v.b = dia; v.d = dia; }
            if (fo[0] === 'oval' && Math.abs(m.b - m.d) <= 0.01) { v.b = r2(m.b * 1.6); v.d = r2(m.d); }
            satt(m.nyckel, v);
          });
        }, 'Formen är ändrad');
      }, 'chip');
      b.setAttribute('aria-pressed', nu ? 'true' : 'false');
    });
  }
  function panelMobler(p) {
    var lista = valda().map(mobel).filter(Boolean);
    var vl = el('div', 'rad knappar', p);
    var fb = knapp(vl, flerLage ? 'Välj flera: på' : 'Välj flera', function () { flerLage = !flerLage; panel(); hint(); });
    fb.setAttribute('aria-pressed', flerLage ? 'true' : 'false');
    if (rumVal) knapp(vl, 'Markera allt i ' + rumNamn(rumVal), function () {
      valjMobler(sc.mobler.filter(function (m) { return (m.rum || rumVid(m.c)) === rumVal; }).map(function (m) { return m.nyckel; })); rita(); panel();
    });
    if (lista.length) knapp(vl, 'Avmarkera', function () { sel = null; rita(); panel(); });
    if (lista.length > 1) {
      var fk = el('section', 'card', p);
      el('h2', '', fk, lista.length + ' möbler valda');
      el('p', 'dim', fk, 'Dra någon av dem för att flytta alla. Piltangenterna flyttar dem också.');
      var cx = 0, cy = 0; lista.forEach(function (m) { cx += m.c[0]; cy += m.c[1]; }); cx /= lista.length; cy /= lista.length;
      var vr2 = el('div', 'rad knappar', fk); el('span', '', vr2, 'Vrid gruppen');
      [-90, -15, 15, 90].forEach(function (dg) {
        knapp(vr2, (dg > 0 ? '+' : '−') + Math.abs(dg) + '°', function () {
          var a = dg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
          andra(function () {
            lista.forEach(function (m) {
              var x = m.c[0] - cx, y = m.c[1] - cy;
              satt(m.nyckel, {x: r2(cx + x * ca - y * sa), y: r2(cy + x * sa + y * ca), r: (((m.yaw + dg) % 360) + 360) % 360});
            });
          });
        });
      });
      formKnappar(fk, lista);
      var gk = el('div', 'rad knappar', fk);
      knapp(gk, 'Kopiera alla', function () {
        andra(function () {
          var nya = [];
          lista.forEach(function (m) {
            data.extra.push({t: 'egen', kat: m.kat, form: m.form || undefined, b: r2(m.b), d: r2(m.d), h: r2(m.z1), x: r2(m.c[0] + 0.3), y: r2(m.c[1] + 0.3), r: m.yaw});
            nya.push('x' + (data.extra.length - 1));
          });
          valjMobler(nya);
        }, 'Kopierade');
      });
      knapp(gk, 'Ta bort alla', function () { andra(function () { taBortAlla(valda()); sel = null; }, lista.length + ' borttagna'); }, 'ghost farlig');
    }
    var m = lista.length === 1 ? lista[0] : null;
    if (m) {
      var kort = el('section', 'card', p), ex = /^x(\d+)$/.exec(m.nyckel);
      el('h2', '', kort, (KAT[m.kat] || 'Möbel') + (m.rum ? ' · ' + rumNamn(m.rum) : ''));
      el('p', 'dim', kort, ex ? 'Tillagd här' : 'Från skanningen');
      var typ = el('label', 'rad', kort); el('span', '', typ, 'Typ');
      var s = el('select', '', typ);
      Object.keys(KAT).forEach(function (k) { var o = el('option', '', s, KAT[k]); o.value = k; if (k === m.kat || (k === 'hornsoffa' && m.kat === 'sofa' && false)) o.selected = true; });
      s.addEventListener('change', function () { andra(function () { satt(m.nyckel, {kat: s.value}); }); });
      var g = el('div', 'grid3', kort);
      tal(g, 'Bredd m', m.b, function (v) { andra(function () { satt(m.nyckel, {b: v, x: m.c[0], y: m.c[1], r: m.yaw}); }); });
      tal(g, 'Djup m', m.d, function (v) { andra(function () { satt(m.nyckel, {d: v, x: m.c[0], y: m.c[1], r: m.yaw}); }); });
      tal(g, 'Höjd m', m.z1, function (v) { andra(function () { satt(m.nyckel, {h: v, x: m.c[0], y: m.c[1], r: m.yaw}); }); });
      formKnappar(kort, [m]);
      var vr = el('div', 'rad knappar', kort); el('span', '', vr, 'Vrid ' + Math.round(m.yaw) + '°');
      [-90, -15, 15, 90].forEach(function (d) {
        knapp(vr, (d > 0 ? '+' : '−') + Math.abs(d) + '°', function () { andra(function () { satt(m.nyckel, {x: m.c[0], y: m.c[1], r: (((m.yaw + d) % 360) + 360) % 360}); }); });
      });
      var bk = el('div', 'rad knappar', kort);
      knapp(bk, 'Kopiera', function () {
        andra(function () { data.extra.push({t: 'egen', kat: m.kat, form: m.form || undefined, b: r2(m.b), d: r2(m.d), h: r2(m.z1), x: r2(m.c[0] + 0.3), y: r2(m.c[1] + 0.3), r: m.yaw}); valjMobler(['x' + (data.extra.length - 1)]); }, 'Kopierad');
      });
      if (!ex && data.andra[m.nyckel]) knapp(bk, 'Som skannat', function () { andra(function () { delete data.andra[m.nyckel]; }, 'Tillbaka som skannad'); });
      knapp(bk, 'Ta bort', function () { andra(function () { taBort(m.nyckel); sel = null; }, 'Borttagen'); }, 'ghost farlig');
    }
    var ny = el('section', 'card', p);
    el('h2', '', ny, 'Lägg till');
    el('p', 'dim', ny, rumVal ? 'Hamnar mitt i ' + rumNamn(rumVal) + '. Tryck på ett annat rum först för att välja.' : 'Tryck på ett rum först, annars hamnar den mitt i huset.');
    var lista = el('div', 'chips', ny);
    Object.keys(NYA).forEach(function (t) {
      knapp(lista, NYA[t][0], function () {
        var c = rumVal && rumPoly(rumVal) ? mitt(rumPoly(rumVal)) : sc.c, n = NYA[t];
        andra(function () { data.extra.push({t: 'egen', kat: n[4], form: n[5], b: n[1], d: n[2], h: n[3], x: r2(snap(c[0])), y: r2(snap(c[1])), r: 0}); valjMobler(['x' + (data.extra.length - 1)]); }, n[0] + ' tillagd');
      }, 'chip');
    });
    var borta = Object.keys(data.andra).filter(function (k) { return data.andra[k].bort && !/^x/.test(k); });
    var al = el('section', 'card', p);
    el('h2', '', al, 'Alla möbler');
    el('p', 'dim', al, sc.mobler.length + ' möbler' + (borta.length ? ', ' + borta.length + ' borttagna från skanningen' : '') + '. Paddan visar ändringarna inom några minuter.');
    var ak = el('div', 'rad knappar', al);
    if (borta.length) knapp(ak, 'Ta tillbaka borttagna', function () { andra(function () { borta.forEach(function (k) { delete data.andra[k].bort; if (!Object.keys(data.andra[k]).length) delete data.andra[k]; }); }, 'Tillbaka'); });
    knapp(ak, 'Återställ alla möbler', function () {
      if (!confirm('Alla möbler tillbaka som skannat? Tillagda möbler tas bort. (Det går att ångra.)')) return;
      andra(function () { data.andra = {}; data.extra = []; sel = null; }, 'Möblerna är återställda');
    }, 'ghost farlig');
  }

  function panelRum(p) {
    var kort = el('section', 'card', p);
    el('h2', '', kort, 'Rummen');
    el('p', 'dim', kort, 'Namnet och färgen som Paddan visar i planen och listan.');
    RUM.forEach(function (r) {
      var a = r[0], rad = el('div', 'rumrad' + (rumVal === a ? ' vald' : ''), kort);
      var f = el('input', 'farg', rad); f.type = 'color'; f.value = rumFarg(a); f.setAttribute('aria-label', 'Färg för ' + rumNamn(a));
      f.addEventListener('change', function () { andra(function () { var o = data.rum[a] || {}; o.farg = f.value; data.rum[a] = o; }); });
      var n = el('input', 'namn', rad); n.type = 'text'; n.value = rumNamn(a); n.setAttribute('aria-label', 'Namn');
      n.addEventListener('focus', function () { rumVal = a; rita(); });
      n.addEventListener('change', function () {
        var v = n.value.trim();
        andra(function () { var o = data.rum[a] || {}; if (v && v !== r[1]) o.namn = v; else delete o.namn; if (Object.keys(o).length) data.rum[a] = o; else delete data.rum[a]; });
      });
      if (data.rum[a]) knapp(rad, '↺', function () { andra(function () { delete data.rum[a]; }); }, 'ghost liten').title = 'Som förut';
    });
    if (enh.ok && rumVal) {
      var ha = el('section', 'card', p), ar = omrade(rumVal);
      el('h2', '', ha, 'Home Assistant');
      if (!ar) el('p', 'dim', ha, 'Rummet finns inte som område i Home Assistant.');
      else {
        el('p', 'dim', ha, 'Området heter "' + ar.name + '" i Home Assistant (röstassistenten och appen).');
        if (ar.name !== rumNamn(rumVal)) knapp(ha, 'Döp om det till "' + rumNamn(rumVal) + '"', function () {
          haAnrop({type: 'config/area_registry/update', area_id: ar.area_id, name: rumNamn(rumVal)}).then(function () { ar.name = rumNamn(rumVal); panel(); toast('Bytt namn i Home Assistant'); }, function (e) { toast(e.message); });
        });
      }
    } else if (!enh.ok) haStart();
  }

  // MARK: - Enheterna (Home Assistant)

  var ws = null, conn = null, nextId = 1, pend = {};
  function hass() {
    var h = read(HASSK, {}) || {}, url = String(h['hass.fjarr'] || '').trim();
    if (!url && /^https:/i.test(h['hass.url'] || '')) url = String(h['hass.url']).trim();
    return {url: url.replace(/\/+$/, ''), token: String(h['hass.token'] || '').trim()};
  }
  function haAnslut() {
    if (conn) return conn;
    var h = hass();
    if (!/^https:\/\//i.test(h.url) || !h.token) return Promise.reject(new Error('Home Assistant saknas i valvet (adressen utifrån och token)'));
    conn = new Promise(function (res, rej) {
      var klar = false, t = setTimeout(function () { fel(new Error('Home Assistant svarar inte')); }, 12000);
      function fel(e) { if (!klar) { klar = true; clearTimeout(t); rej(e); } slapp(e); }
      try { ws = new WebSocket(h.url.replace(/^http/i, 'ws') + '/api/websocket'); } catch (e) { fel(new Error('Når inte Home Assistant')); return; }
      ws.onerror = function () { fel(new Error('Når inte Home Assistant')); };
      ws.onclose = function () { fel(new Error('Kontakten med Home Assistant bröts')); };
      ws.onmessage = function (m) {
        var msg; try { msg = JSON.parse(m.data); } catch (e) { return; }
        if (msg.type === 'auth_required') ws.send(JSON.stringify({type: 'auth', access_token: h.token}));
        else if (msg.type === 'auth_invalid') fel(new Error('Fel token till Home Assistant'));
        else if (msg.type === 'auth_ok') { klar = true; clearTimeout(t); res(); }
        else if (msg.type === 'result' && pend[msg.id]) {
          var q = pend[msg.id]; delete pend[msg.id];
          if (msg.success) q.res(msg.result); else q.rej(new Error((msg.error && msg.error.message) || 'Home Assistant sa nej'));
        }
      };
    });
    return conn;
  }
  function slapp(e) {
    if (ws) { try { ws.onclose = ws.onerror = ws.onmessage = null; ws.close(); } catch (x) {} }
    ws = null; conn = null;
    Object.keys(pend).forEach(function (i) { pend[i].rej(e); delete pend[i]; });
  }
  function haAnrop(msg) {
    return haAnslut().then(function () {
      return new Promise(function (res, rej) {
        var i = nextId++; pend[i] = {res: res, rej: rej}; msg.id = i; ws.send(JSON.stringify(msg));
        setTimeout(function () { if (pend[i]) { delete pend[i]; rej(new Error('Inget svar från Home Assistant')); } }, 10000);
      });
    });
  }
  function haStart(tvinga) {
    if (enh.laddar || (enh.ok && !tvinga)) return;
    enh.laddar = true; enh.fel = '';
    Promise.all([haAnrop({type: 'config/area_registry/list'}), haAnrop({type: 'config/device_registry/list'}),
      haAnrop({type: 'config/entity_registry/list'}), haAnrop({type: 'get_states'})]).then(function (r) {
      enh.areas = r[0] || []; enh.dev = {}; (r[1] || []).forEach(function (d) { enh.dev[d.id] = d; });
      enh.ent = (r[2] || []).filter(function (e) { return !e.disabled_by; });
      enh.st = {}; (r[3] || []).forEach(function (s) { enh.st[s.entity_id] = s; });
      enh.ok = true; enh.laddar = false; rita(); panel();
    }, function (e) { enh.laddar = false; enh.fel = e.message; panel(); });
  }
  function omrade(a) {
    var ar = null;
    enh.areas.forEach(function (x) { if (x.area_id === a) ar = x; });
    if (!ar) enh.areas.forEach(function (x) { if ((x.aliases || []).concat([x.name]).some(function (n) { return String(n).toLowerCase() === rumNamn(a).toLowerCase(); })) ar = x; });
    return ar;
  }
  function enhOmrade(e) { return e.area_id || (e.device_id && enh.dev[e.device_id] && enh.dev[e.device_id].area_id) || ''; }
  function synlig(e) { var d = e.entity_id.split('.')[0]; return (enh.allt || TYPER[d]) && !e.hidden_by && !e.entity_category; }
  function enhIRum(a) { var ar = omrade(a); if (!ar) return []; return enh.ent.filter(function (e) { return synlig(e) && enhOmrade(e) === ar.area_id; }); }
  function enhNamn(e) { var s = enh.st[e.entity_id]; return e.name || (s && s.attributes && s.attributes.friendly_name) || e.original_name || e.entity_id; }
  function flyttaEnhet(e, nyttOmrade) {
    // ärver enheten (device) redan det området: ta bort entitetens eget, annars sätt det
    var dev = e.device_id && enh.dev[e.device_id], area = nyttOmrade || null;
    if (dev && dev.area_id && dev.area_id === area) area = null;
    return haAnrop({type: 'config/entity_registry/update', entity_id: e.entity_id, area_id: area}).then(function (res) {
      var ny = res && res.entity_entry; if (ny) { e.area_id = ny.area_id; } else e.area_id = area;
      rita(); panel(); toast(enhNamn(e) + ' → ' + (nyttOmrade ? omradeNamn(nyttOmrade) : 'inget rum'));
    }, function (er) { toast(er.message); });
  }
  function omradeNamn(id) { var n = id; enh.areas.forEach(function (x) { if (x.area_id === id) n = x.name; }); return n; }
  function enhRad(foralder, e) {
    var d = e.entity_id.split('.')[0], s = enh.st[e.entity_id], rad = el('div', 'enhrad', foralder);
    var t = el('div', 'enhtxt', rad); el('b', '', t, enhNamn(e));
    el('span', 'dim', t, (TYPER[d] || d) + (s ? ' · ' + (s.state === 'on' ? 'på' : s.state === 'off' ? 'av' : s.state) : ''));
    var v = el('select', '', rad); v.setAttribute('aria-label', 'Rum för ' + enhNamn(e));
    var nu = enhOmrade(e), o0 = el('option', '', v, 'Inget rum'); o0.value = '';
    enh.areas.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'sv'); }).forEach(function (a) {
      var o = el('option', '', v, a.name); o.value = a.area_id; if (a.area_id === nu) o.selected = true;
    });
    v.addEventListener('change', function () { flyttaEnhet(e, v.value); });
  }
  function panelEnheter(p) {
    var kort = el('section', 'card', p);
    if (!enh.ok) {
      el('h2', '', kort, 'Enheterna');
      el('p', enh.fel ? 'msg err' : 'dim', kort, enh.fel || (enh.laddar ? 'Hämtar från Home Assistant …' : 'Enheterna hämtas från Home Assistant.'));
      if (enh.fel) knapp(kort, 'Försök igen', function () { haStart(true); });
      haStart();
      return;
    }
    var allt = el('label', 'rad', kort), cb = el('input', '', allt); cb.type = 'checkbox'; cb.checked = enh.allt;
    el('span', '', allt, 'Visa även sensorer och annat');
    cb.addEventListener('change', function () { enh.allt = cb.checked; rita(); panel(); });
    if (!rumVal) { el('p', 'dim', kort, 'Tryck på ett rum i ritningen.'); }
    else {
      var ar = omrade(rumVal), lista = enhIRum(rumVal);
      el('h2', '', kort, rumNamn(rumVal) + ' · ' + lista.length);
      if (!ar) el('p', 'dim', kort, 'Rummet finns inte som område i Home Assistant.');
      else if (!lista.length) el('p', 'dim', kort, 'Inga enheter här än.');
      lista.sort(function (a, b) { return enhNamn(a).localeCompare(enhNamn(b), 'sv'); }).forEach(function (e) { enhRad(kort, e); });
    }
    var utan = enh.ent.filter(function (e) { return synlig(e) && !enhOmrade(e); });
    if (utan.length) {
      var u = el('section', 'card', p);
      el('h2', '', u, 'Utan rum · ' + utan.length);
      el('p', 'dim', u, 'Välj rummet de står i.');
      utan.sort(function (a, b) { return enhNamn(a).localeCompare(enhNamn(b), 'sv'); }).forEach(function (e) { enhRad(u, e); });
    }
    var ny = el('div', 'rad knappar', p); knapp(ny, 'Hämta igen', function () { haStart(true); });
  }

  // MARK: - Väggar och dörrar

  function panelVaggar(p) {
    var kort = el('section', 'card', p);
    if (sel && (sel.typ === 'v' || sel.typ === 'f')) {
      var lista = sel.typ === 'v' ? vaggar() : fonster(), v = lista[sel.i];
      if (v) {
        var x0 = Math.min(v[0], v[2]), x1 = Math.max(v[0], v[2]), y0 = Math.min(v[1], v[3]), y1 = Math.max(v[1], v[3]), lang = x1 - x0 >= y1 - y0;
        el('h2', '', kort, sel.typ === 'v' ? 'Vägg' : 'Fönster');
        var g = el('div', 'grid3', kort);
        tal(g, 'Längd m', lang ? x1 - x0 : y1 - y0, function (n) {
          andra(function () { var w = (sel.typ === 'v' ? egenPlan().vaggar : egenPlan().fonster); w[sel.i] = lang ? [x0, y0, r2(x0 + n), y1] : [x0, y0, x1, r2(y0 + n)]; });
        });
        tal(g, 'Tjocklek m', lang ? y1 - y0 : x1 - x0, function (n) {
          andra(function () { var w = (sel.typ === 'v' ? egenPlan().vaggar : egenPlan().fonster), m = lang ? (y0 + y1) / 2 : (x0 + x1) / 2;
            w[sel.i] = lang ? [x0, r2(m - n / 2), x1, r2(m + n / 2)] : [r2(m - n / 2), y0, r2(m + n / 2), y1]; });
        }, '0.01');
        var b = el('div', 'rad knappar', kort);
        if (sel.typ === 'v') knapp(b, 'Gör en dörr i den', function () { laget = 'dorr'; hint(); toast('Tryck där dörren ska vara'); });
        knapp(b, 'Vrid 90°', function () {
          andra(function () { var w = (sel.typ === 'v' ? egenPlan().vaggar : egenPlan().fonster), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
            w[sel.i] = [r2(cx - hh), r2(cy - hw), r2(cx + hh), r2(cy + hw)]; });
        });
        knapp(b, 'Ta bort', function () { andra(function () { (sel.typ === 'v' ? egenPlan().vaggar : egenPlan().fonster).splice(sel.i, 1); sel = null; }, 'Borttagen'); }, 'ghost farlig');
      }
    } else {
      el('h2', '', kort, 'Väggar och dörrar');
      el('p', 'dim', kort, 'En dörr är en öppning i väggen. Tryck på en vägg och välj Gör en dörr, eller dra väggens ände kortare.');
    }
    var d = el('section', 'card', p);
    el('h2', '', d, 'Ny');
    var dr = el('div', 'grid3', d);
    tal(dr, 'Dörrens bredd m', read('webb.hus.dorr', 0.9), function (n) { write('webb.hus.dorr', Math.max(0.5, Math.min(2.5, n))); });
    var nk = el('div', 'rad knappar', d);
    function mittpunkt() { return rumVal && rumPoly(rumVal) ? mitt(rumPoly(rumVal)) : sc.c; }
    knapp(nk, 'Ny dörr', function () { laget = 'dorr'; hint(); toast('Tryck på väggen där dörren ska vara'); });
    knapp(nk, 'Ny vägg', function () { var c = mittpunkt(); andra(function () { egenPlan().vaggar.push([r2(snap(c[0] - 0.5)), r2(snap(c[1])), r2(snap(c[0] + 0.5)), r2(snap(c[1]) + 0.1)]); sel = {typ: 'v', i: egenPlan().vaggar.length - 1}; }); });
    knapp(nk, 'Nytt fönster', function () { var c = mittpunkt(); andra(function () { egenPlan().fonster.push([r2(snap(c[0] - 0.6)), r2(snap(c[1])), r2(snap(c[0] + 0.6)), r2(snap(c[1]) + 0.12)]); sel = {typ: 'f', i: egenPlan().fonster.length - 1}; }); });
    if (data.plan) {
      var a = el('section', 'card', p);
      el('h2', '', a, 'Ritningen');
      el('p', 'dim', a, 'Du har rättat ritningen. Paddan visar din version.');
      knapp(a, 'Tillbaka till planritningen', function () {
        if (!confirm('Tillbaka till den ursprungliga ritningen? Väggarna, dörrarna och fönstren du ändrat försvinner. (Det går att ångra.)')) return;
        andra(function () { data.plan = null; sel = null; }, 'Ritningen är återställd');
      }, 'ghost farlig');
    }
  }

  // MARK: - 3D

  function rita3d() {
    var cv = $('tre'), r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    var farg = {}; RUM.forEach(function (x) { farg[x[0]] = rumFarg(x[0]); });
    Hus3D.rita(cv, sc, {yaw: tre.yaw, tilt: tre.tilt, val: '', ljus: {}, farg: farg, stil: STIL, namn: false});
  }
  function visa3d(pa) {
    tre.pa = pa; $('d3').setAttribute('aria-pressed', pa ? 'true' : 'false');
    $('tre').hidden = !pa; $('plan').style.visibility = pa ? 'hidden' : '';
    $('zoom').hidden = pa;
    if (pa) { rita3d(); $('hint').textContent = 'Dra för att vrida huset. Tryck på 3D igen för att redigera.'; } else hint();
  }
  (function () {
    var cv = $('tre'), d = null;
    cv.addEventListener('pointerdown', function (e) { d = [e.clientX, e.clientY, tre.yaw, tre.tilt]; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
    cv.addEventListener('pointermove', function (e) {
      if (!d) return;
      tre.yaw = d[2] + (e.clientX - d[0]) / 180; tre.tilt = Math.max(0.35, Math.min(1.45, d[3] + (e.clientY - d[1]) / 300));
      if (!ram) ram = requestAnimationFrame(function () { ram = 0; rita3d(); });
    });
    cv.addEventListener('pointerup', function () { d = null; });
  })();

  // MARK: - Fingrar på skärmen (mobilen, plattan, styrplattan)
  //
  // Två fingrar på golvet: nyp för att zooma, flytta dem för att flytta vyn. Håller ett finger en möbel (en vald) och
  // ett andra finger läggs till: vrid fingrarna för att vrida möbeln. Macens styrplatta: nyp zoomar (Chrome: ctrl + hjul,
  // Safari: gesture-händelser), två fingrar flyttar vyn när den är inzoomad, vrid med två fingrar vrider en vald möbel (Safari).

  var fingrar = {}, gest = null;
  function fingerLista() { return Object.keys(fingrar).map(function (k) { return fingrar[k]; }); }
  function avst(a, b) { return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }
  function vinkelMellan(a, b) { return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; }
  /** Zooma till z med världspunkten p (meter) under skärmpunkten m (klient-px). */
  function zoomaKring(z, p, m) {
    zoom = Math.max(1, Math.min(6, z));
    if (zoom === 1) { pan = [0, 0]; rita(); return; }
    var r = $('plan').getBoundingClientRect(), k = mpp();
    pan = [p[0] - (m[0] - (r.left + r.width / 2)) * k - (BOX[0] + BOX[2] / 2), p[1] - (m[1] - (r.top + r.height / 2)) * k - (BOX[1] + BOX[3] / 2)];
    rita();
  }
  function vridTill(nyckel, yaw, steg) {
    var m = mobel(nyckel); if (!m) return;
    var r = Math.round(yaw / (steg || 5)) * (steg || 5);
    satt(nyckel, {x: r2(m.c[0]), y: r2(m.c[1]), r: ((r % 360) + 360) % 360});
    if (!ram) ram = requestAnimationFrame(function () { ram = 0; bygg(); rita(); });
  }
  function startGest() {
    var f = fingerLista(), a = f[0], b = f[1], m0 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    var en = drag && drag.typ === 'mobel' && valda().length === 1 ? mobel(sel.n) : null;
    if (en) {   // vrid möbeln som fingret håller
      if (!drag.flyttat) { hist.push(drag.fore); drag.flyttat = true; $('undo').disabled = false; }
      drag.typ = 'gest';
      gest = {typ: 'vrid', v0: vinkelMellan(a, b), yaw0: en.yaw, nyckel: en.nyckel};
    } else {
      if (drag && drag.flyttat && drag.typ !== 'pan' && drag.typ !== 'ruta' && drag.typ !== 'inget') { bygg(); panel(); spara(); }
      drag = null;
      gest = {typ: 'zoom', d0: Math.max(10, avst(a, b)), z0: zoom, p0: punkt({clientX: m0[0], clientY: m0[1]})};
    }
    rita();
  }
  function flyttaGest() {
    var f = fingerLista(); if (f.length < 2 || !gest) return;
    var a = f[0], b = f[1];
    if (gest.typ === 'vrid') vridTill(gest.nyckel, gest.yaw0 + (vinkelMellan(a, b) - gest.v0), 5);
    else zoomaKring(gest.z0 * avst(a, b) / gest.d0, gest.p0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  }
  function slutGest() {
    var g = gest; gest = null;
    if (g && g.typ === 'vrid') { bygg(); rita(); panel(); spara(); }
  }
  function ned(e) {
    if (e.pointerType === 'touch') {
      fingrar[e.pointerId] = [e.clientX, e.clientY];
      var n = fingerLista().length;
      if (n === 2) { e.preventDefault(); startGest(); return; }
      if (n > 2) return;
    }
    ner(e);
  }
  function drar(e) {
    if (e.pointerType === 'touch' && fingrar[e.pointerId]) {
      fingrar[e.pointerId] = [e.clientX, e.clientY];
      if (gest) { flyttaGest(); return; }
    }
    if (gest) return;
    flytta(e);
  }
  function slapper(e) {
    if (e.pointerType === 'touch') delete fingrar[e.pointerId];
    if (gest) { if (fingerLista().length < 2) { slutGest(); drag = null; } return; }
    upp(e);
  }
  function hjul(e) {   // styrplattan och mushjulet
    if (e.ctrlKey) { e.preventDefault(); zoomaKring(zoom * Math.exp(-e.deltaY * 0.012), punkt(e), [e.clientX, e.clientY]); return; }
    if (zoom > 1) { e.preventDefault(); var k = mpp(); pan = [pan[0] + e.deltaX * k, pan[1] + e.deltaY * k]; rita(); }
  }
  var sg = null;   // Safari: nyp och vrid på styrplattan
  function gestStart(e) {
    if (fingerLista().length) return;   // pekskärmen sköts av fingrarna ovan
    e.preventDefault();
    var en = valda().length === 1 ? mobel(sel.n) : null;
    sg = {z0: zoom, p0: punkt(e), yaw0: en ? en.yaw : 0, nyckel: en ? en.nyckel : '', fore: JSON.stringify(data), vred: false};
  }
  function gestAndra(e) {
    if (!sg) return;
    e.preventDefault();
    if (sg.nyckel && Math.abs(e.rotation) > 4) {
      if (!sg.vred) { hist.push(sg.fore); sg.vred = true; $('undo').disabled = false; }
      vridTill(sg.nyckel, sg.yaw0 + e.rotation, 5);
    } else if (!sg.vred) zoomaKring(sg.z0 * e.scale, sg.p0, [e.clientX, e.clientY]);
  }
  function gestSlut(e) { if (!sg) return; e.preventDefault(); if (sg.vred) { bygg(); rita(); panel(); spara(); } sg = null; }

  // MARK: - Handen i luften (kameran)
  //
  // MediaPipe Hand Landmarker (Google, körs i webbläsaren: bilden lämnar aldrig datorn eller mobilen). Koden från
  // cdn.jsdelivr.net, modellen från storage.googleapis.com, inga nycklar. Varje hand har en egen markör (höger guld,
  // vänster blå) som följer pekfingret. Att nypa tummen mot ett finger gör det Yuri valt för det fingret och den handen
  // (panelen Handstyrning, sparas i webbläsaren: webb.hus.hand). Utan val:
  //   Höger:   pekfinger = ta tag och flytta (vrid handen för att vrida)   långfinger = vrid det valda
  //            ringfinger = välj fler                                     lillfinger = avmarkera
  //   Vänster: pekfinger = zooma (handen upp och ner)                     långfinger = flytta vyn
  //            ringfinger = ångra                                         lillfinger = 3D av/på
  // Båda händerna på Zooma samtidigt: zooma med avståndet mellan händerna. I 3D vrider Ta tag och Flytta vyn huset.

  var MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0';
  var MODELL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  var FINGRAR = [[8, 'Pekfingret'], [12, 'Långfingret'], [16, 'Ringfingret'], [20, 'Lillfingret']];
  var FUNK = {tag: 'Ta tag', vrid: 'Vrid', valj: 'Välj fler', ruta: 'Dra en ruta', zoom: 'Zooma', pan: 'Flytta vyn',
    bort: 'Ta bort', kopiera: 'Kopiera', angra: 'Ångra', avmarkera: 'Avmarkera', tre: '3D av/på', '': 'Inget'};
  var HALL = {tag: 1, vrid: 1, ruta: 1, zoom: 1, pan: 1};   // håller så länge man nyper; de andra gör en sak per nyp
  var HAND_STD = {h: {8: 'tag', 12: 'vrid', 16: 'valj', 20: 'avmarkera'}, v: {8: 'zoom', 12: 'pan', 16: 'angra', 20: 'tre'}};
  var SIDA = {h: 'Höger hand', v: 'Vänster hand'};
  function handVal() {
    var v = read('webb.hus.hand', null) || {}, ut = {h: {}, v: {}, byt: !!v.byt};
    ['h', 'v'].forEach(function (sd) { FINGRAR.forEach(function (f) { var x = v[sd] && v[sd][f[0]]; ut[sd][f[0]] = FUNK.hasOwnProperty(x) ? x : HAND_STD[sd][f[0]]; }); });
    return ut;
  }
  function nySida() { return {xy: null, finger: 0, kand: 0, kandN: 0, funk: '', borta: 99, agare: false, rull0: 0, yaw0: null, xy0: null, z0: 1, p0: null, pan0: null, tre0: null, grupp: null, andrat: false, pek: null}; }
  var hand = {pa: false, lm: null, strom: null, sist: -1, tva: null, s: {h: nySida(), v: nySida()}};
  function handStatus(t) { $('handtxt').textContent = t; }
  function handStart() {
    if (hand.pa) return handStopp();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Webbläsaren kan inte använda kameran'); return; }
    hand.pa = true; $('hand').setAttribute('aria-pressed', 'true'); $('handyta').hidden = false; panel();
    handStatus('Startar kameran …');
    var kamera = navigator.mediaDevices.getUserMedia({video: {facingMode: 'user', width: {ideal: 640}, height: {ideal: 480}}, audio: false});
    var modell = hand.lm ? Promise.resolve(hand.lm) : import(MP + '/vision_bundle.mjs').then(function (mp) {
      return mp.FilesetResolver.forVisionTasks(MP + '/wasm').then(function (vision) {
        function skapa(delegate) {
          return mp.HandLandmarker.createFromOptions(vision, {baseOptions: {modelAssetPath: MODELL, delegate: delegate}, runningMode: 'VIDEO',
            numHands: 2, minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.6, minTrackingConfidence: 0.5});
        }
        return skapa('GPU').catch(function () { return skapa('CPU'); });
      });
    });
    Promise.all([kamera, modell]).then(function (r) {
      if (!hand.pa) { r[0].getTracks().forEach(function (t) { t.stop(); }); return; }
      hand.strom = r[0]; hand.lm = r[1];
      var v = $('handvideo'); v.srcObject = hand.strom; v.muted = true; v.playsInline = true;
      return v.play().then(function () { handStatus('Visa händerna · nyp med ett finger'); requestAnimationFrame(handLoop); });
    }).catch(function (e) {
      handStopp();
      toast(e && e.name === 'NotAllowedError' ? 'Kameran fick inte startas. Tillåt kameran för sidan och försök igen.' : 'Handstyrningen startade inte: ' + ((e && e.message) || e));
    });
  }
  function handStopp() {
    ['h', 'v'].forEach(function (sd) { var st = hand.s[sd]; if (st.finger) slutNyp(sd); st.xy = null; if (st.pek) st.pek.hidden = true; });
    hand.pa = false; hand.tva = null;
    if (hand.strom) hand.strom.getTracks().forEach(function (t) { t.stop(); });
    hand.strom = null;
    $('handvideo').srcObject = null; $('hand').setAttribute('aria-pressed', 'false'); $('handyta').hidden = true;
    if ($('main') && !$('main').hidden) panel();
  }
  function handLoop() {
    if (!hand.pa || !hand.lm) return;
    var v = $('handvideo');
    if (v.readyState >= 2 && v.currentTime !== hand.sist) {
      hand.sist = v.currentTime;
      var res = null;
      try { res = hand.lm.detectForVideo(v, performance.now()); } catch (e) { res = null; }
      handBild(res && res.landmarks ? res.landmarks : [], res && res.handedness ? res.handedness.map(function (x) { return x && x[0] ? x[0].categoryName : ''; }) : []);
    }
    requestAnimationFrame(handLoop);
  }
  function lmAvst(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function tillSkarm(pt) {   // kamerans bild (spegelvänd) → ritningens ruta, med marginal så att kanterna nås
    var r = $('planbox').getBoundingClientRect(), x = (1 - pt.x - 0.15) / 0.7, y = (pt.y - 0.15) / 0.7;
    x = Math.max(0, Math.min(1, x)); y = Math.max(0, Math.min(1, y));
    return [r.left + x * r.width, r.top + y * r.height];
  }
  function rull(h) { return Math.atan2(h[9].y - h[0].y, -(h[9].x - h[0].x)) * 180 / Math.PI; }   // handens lutning (spegelvänd)
  function falsk(xy, lagg) {
    var mal = document.elementFromPoint(xy[0], xy[1]) || $('plan');
    if (!$('plan').contains(mal)) mal = $('plan');
    return {clientX: xy[0], clientY: xy[1], button: 0, pointerId: -7, pointerType: 'hand', shiftKey: !!lagg, metaKey: false, ctrlKey: false,
      target: mal, preventDefault: function () {}};
  }
  function pekare(sd) {
    var st = hand.s[sd];
    if (!st.pek) { st.pek = document.createElement('div'); st.pek.className = 'handpek ' + sd; st.pek.hidden = true; $('planbox').appendChild(st.pek); }
    return st.pek;
  }
  /** Vilket finger nyper tummen (8, 12, 16, 20) eller 0. Fingret som redan nyper släpper först vid 0,5. */
  function nypFinger(h, nu) {
    var str = Math.max(0.02, lmAvst(h[0], h[9])), bast = 0, br = 9;
    FINGRAR.forEach(function (f) {
      var r = lmAvst(h[4], h[f[0]]) / str, grans = f[0] === nu ? 0.5 : (f[0] >= 16 ? 0.36 : 0.33);
      if (r < grans && r < br) { br = r; bast = f[0]; }
    });
    if (nu && bast !== nu) { var rn = lmAvst(h[4], h[nu]) / str; if (rn < 0.5) bast = nu; }
    return bast;
  }
  function sidorna(hander, etiketter, val) {
    // MediaPipe räknar med en spegelvänd bild; kamerans bild är inte spegelvänd, så "Left" är din högra hand
    var sd = hander.map(function (h, i) {
      var e = etiketter[i], x = e === 'Left' ? 'h' : e === 'Right' ? 'v' : (h[0].x < 0.5 ? 'h' : 'v');
      return val.byt ? (x === 'h' ? 'v' : 'h') : x;
    });
    if (sd.length > 1 && sd[0] === sd[1]) sd[1] = sd[0] === 'h' ? 'v' : 'h';   // två händer, samma sida: den andra får andra sidan
    return sd;
  }
  /** En bild från kameran: händernas 21 punkter (0–1) och vilken hand ('Left'/'Right' som MediaPipe säger). För testerna också. */
  function handBild(hander, etiketter) {
    var val = handVal(), sd = sidorna(hander, etiketter || [], val), sedd = {h: false, v: false};
    hander.forEach(function (h, i) { sedd[sd[i]] = true; sidaBild(sd[i], h, val); });
    ['h', 'v'].forEach(function (x) {
      var st = hand.s[x];
      if (!sedd[x] && ++st.borta > 8) { if (st.finger) slutNyp(x); st.xy = null; if (st.pek) st.pek.hidden = true; }
    });
    // Båda händerna på Zooma: avståndet mellan dem
    var H = hand.s.h, V = hand.s.v;
    if (H.funk === 'zoom' && V.funk === 'zoom' && H.xy && V.xy && !tre.pa) {
      var m = [(H.xy[0] + V.xy[0]) / 2, (H.xy[1] + V.xy[1]) / 2];
      if (!hand.tva) hand.tva = {d0: Math.max(20, avst(H.xy, V.xy)), z0: zoom, p0: punkt({clientX: m[0], clientY: m[1]})};
      zoomaKring(hand.tva.z0 * avst(H.xy, V.xy) / hand.tva.d0, hand.tva.p0, m);
    } else hand.tva = null;
    if (!hander.length) handStatus('Visa händerna för kameran');
  }
  function sidaBild(sd, h, val) {
    var st = hand.s[sd], f = nypFinger(h, st.finger);
    st.borta = 0;
    if (!st.finger) {   // ett nyp måste synas två bilder i rad innan det räknas
      if (f && f === st.kand) st.kandN++; else { st.kand = f; st.kandN = f ? 1 : 0; }
      if (st.kandN < 2) f = 0;
    }
    var spets = f ? {x: (h[4].x + h[f].x) / 2, y: (h[4].y + h[f].y) / 2} : h[8], mal = tillSkarm(spets);
    st.xy = st.xy ? [st.xy[0] + (mal[0] - st.xy[0]) * 0.4, st.xy[1] + (mal[1] - st.xy[1]) * 0.4] : mal;
    var pek = pekare(sd), box = $('planbox').getBoundingClientRect();
    pek.hidden = false;
    pek.style.transform = 'translate(' + (st.xy[0] - box.left) + 'px,' + (st.xy[1] - box.top) + 'px)';
    if (f && !st.finger) startNyp(sd, f, h, val);
    else if (f && f === st.finger) haller(sd, h);
    else if (st.finger) { slutNyp(sd); if (f) startNyp(sd, f, h, val); }
    pek.className = 'handpek ' + sd + (st.finger ? ' nyp' : '');
    pek.setAttribute('data-f', st.finger ? FUNK[st.funk] || '' : '');
  }
  function startNyp(sd, f, h, val) {
    var st = hand.s[sd], funk = val[sd][f];
    st.finger = f; st.funk = funk; st.xy0 = st.xy.slice(); st.rull0 = rull(h); st.agare = false; st.andrat = false; st.yaw0 = null;
    handStatus(SIDA[sd] + ': ' + FUNK[funk]);
    if (!HALL[funk]) { engang(funk, st.xy); return; }
    if (tre.pa && (funk === 'tag' || funk === 'pan')) { st.tre0 = [st.xy[0], st.xy[1], tre.yaw, tre.tilt]; return; }
    if (tre.pa) return;
    if (funk === 'tag' && !drag) {
      ner(falsk(st.xy)); st.agare = !!drag;
      var en = drag && drag.typ === 'mobel' && valda().length === 1 ? mobel(sel.n) : null;
      st.yaw0 = en ? en.yaw : null;
    } else if (funk === 'ruta' && !drag && tab === 'mobler') {
      var pt = punkt(falsk(st.xy));
      drag = {start: pt, flyttat: false, klient: st.xy.slice(), fore: JSON.stringify(data), typ: 'ruta', tom: true, lagg: false, pan0: pan.slice()};
      st.agare = true;
    } else if (funk === 'vrid') {
      var lista = valda().map(mobel).filter(Boolean);
      if (!lista.length) { toast('Välj en möbel först'); st.funk = ''; return; }
      var cx = 0, cy = 0; lista.forEach(function (m) { cx += m.c[0]; cy += m.c[1]; });
      st.grupp = {c: [cx / lista.length, cy / lista.length], m: lista.map(function (m) { return [m.nyckel, m.c[0], m.c[1], m.yaw]; }), fore: JSON.stringify(data)};
    } else if (funk === 'zoom') {
      st.z0 = zoom; st.p0 = punkt(falsk(st.xy));
    } else if (funk === 'pan') {
      st.pan0 = pan.slice();
    }
  }
  function haller(sd, h) {
    var st = hand.s[sd], d;
    if (st.tre0) {
      tre.yaw = st.tre0[2] + (st.xy[0] - st.tre0[0]) / 180; tre.tilt = Math.max(0.35, Math.min(1.45, st.tre0[3] + (st.xy[1] - st.tre0[1]) / 300));
      if (!ram) ram = requestAnimationFrame(function () { ram = 0; rita3d(); });
      return;
    }
    if (st.funk === 'tag' && st.agare && drag) {
      flytta(falsk(st.xy));
      d = rull(h) - st.rull0; d = ((d + 540) % 360) - 180;
      if (st.yaw0 !== null && drag && drag.typ === 'mobel' && Math.abs(d) > 12) {
        if (!drag.flyttat) { drag.flyttat = true; hist.push(drag.fore); $('undo').disabled = false; }
        vridTill(sel.n, st.yaw0 + d, 15);
      }
    } else if (st.funk === 'ruta' && st.agare && drag) {
      flytta(falsk(st.xy));
    } else if (st.funk === 'vrid' && st.grupp) {
      d = rull(h) - st.rull0; d = ((d + 540) % 360) - 180;
      var steg = Math.abs(d) < 8 ? 0 : Math.round(d / 15) * 15, g = st.grupp, a = steg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      if (steg && !st.andrat) { st.andrat = true; hist.push(g.fore); $('undo').disabled = false; }
      if (!st.andrat) return;
      g.m.forEach(function (q) {
        var x = q[1] - g.c[0], y = q[2] - g.c[1];
        satt(q[0], {x: r2(g.c[0] + x * ca - y * sa), y: r2(g.c[1] + x * sa + y * ca), r: (((q[3] + steg) % 360) + 360) % 360});
      });
      if (!ram) ram = requestAnimationFrame(function () { ram = 0; bygg(); rita(); });
    } else if (st.funk === 'zoom' && !hand.tva) {
      zoomaKring(st.z0 * Math.exp(-(st.xy[1] - st.xy0[1]) / 180), st.p0, st.xy0);
    } else if (st.funk === 'pan' && zoom > 1) {
      var k = mpp(); pan = [st.pan0[0] - (st.xy[0] - st.xy0[0]) * k, st.pan0[1] - (st.xy[1] - st.xy0[1]) * k]; rita();
    }
  }
  function slutNyp(sd) {
    var st = hand.s[sd];
    if ((st.funk === 'tag' || st.funk === 'ruta') && st.agare && drag) upp(falsk(st.xy || [0, 0]));
    if (st.funk === 'vrid' && st.andrat) { bygg(); rita(); panel(); spara(); }
    st.finger = 0; st.funk = ''; st.agare = false; st.tre0 = null; st.grupp = null; st.andrat = false;
    handStatus('Visa händerna · nyp med ett finger');
  }
  function engang(funk, xy) {   // det som händer en gång per nyp
    if (funk === 'valj') {
      if (tre.pa) return;
      if (tab !== 'mobler') valjFlik('mobler');
      ner(falsk(xy, true)); upp(falsk(xy, true));
    } else if (funk === 'bort') {
      if (sel && sel.typ === 'm') andra(function () { taBortAlla(valda()); sel = null; }, 'Borttagen');
      else if (sel && (sel.typ === 'v' || sel.typ === 'f')) andra(function () { (sel.typ === 'v' ? egenPlan().vaggar : egenPlan().fonster).splice(sel.i, 1); sel = null; }, 'Borttagen');
      else toast('Inget valt att ta bort');
    } else if (funk === 'kopiera') {
      var lista = valda().map(mobel).filter(Boolean);
      if (!lista.length) { toast('Välj en möbel först'); return; }
      andra(function () {
        var nya = [];
        lista.forEach(function (m) {
          data.extra.push({t: 'egen', kat: m.kat, form: m.form || undefined, b: r2(m.b), d: r2(m.d), h: r2(m.z1), x: r2(m.c[0] + 0.3), y: r2(m.c[1] + 0.3), r: m.yaw});
          nya.push('x' + (data.extra.length - 1));
        });
        valjMobler(nya);
      }, 'Kopierad');
    } else if (funk === 'angra') angra();
    else if (funk === 'avmarkera') { sel = null; rita(); panel(); }
    else if (funk === 'tre') visa3d(!tre.pa);
  }
  function panelHand(p) {   // Handstyrningens val: en funktion per finger och hand
    var val = handVal(), kort = el('details', 'card handval', p), sum = el('summary', '', kort);
    el('b', '', sum, 'Handstyrning'); el('span', 'dim', sum, ' · välj vad varje finger gör');
    el('p', 'dim', kort, 'Nyp tummen mot ett finger. Höger hand har guld markör, vänster blå.');
    var tab2 = el('div', 'handgrid', kort);
    el('span', '', tab2, ''); el('b', '', tab2, 'Höger'); el('b', '', tab2, 'Vänster');
    FINGRAR.forEach(function (f) {
      el('span', '', tab2, f[1]);
      ['h', 'v'].forEach(function (sd) {
        var s2 = el('select', '', tab2); s2.setAttribute('aria-label', f[1] + ', ' + SIDA[sd]);
        Object.keys(FUNK).forEach(function (k) { var o = el('option', '', s2, FUNK[k]); o.value = k; if (val[sd][f[0]] === k) o.selected = true; });
        s2.addEventListener('change', function () { var v = handVal(); v[sd][f[0]] = s2.value; write('webb.hus.hand', v); });
      });
    });
    var rad = el('label', 'rad', kort), cb = el('input', '', rad); cb.type = 'checkbox'; cb.checked = val.byt;
    el('span', '', rad, 'Byt höger och vänster (om de blir fel)');
    cb.addEventListener('change', function () { var v = handVal(); v.byt = cb.checked; write('webb.hus.hand', v); });
    knapp(kort, 'Som från början', function () { LS.removeItem('webb.hus.hand'); panel(); });
    if (read('webb.hus.handOppen', false)) kort.open = true;
    kort.addEventListener('toggle', function () { write('webb.hus.handOppen', kort.open); });
  }
  window.HusHand = {bild: handBild};   // för testerna: HusHand.bild(händer, ['Left'|'Right' …])

  // MARK: - Övrigt

  var toastT = 0;
  function toast(t) { var e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { e.classList.remove('on'); }, 2200); }
  function status(t) { $('state').textContent = t; }
  function valjFlik(t) {
    tab = t; sel = null; laget = '';
    Array.prototype.forEach.call($('tabs').children, function (b) { b.setAttribute('aria-selected', b.getAttribute('data-tab') === t ? 'true' : 'false'); });
    if (t === 'enheter' || t === 'rum') haStart();
    rita(); panel();
  }

  function igang() {
    data = las(); BOX = grans(); bygg();
    $('main').hidden = false;
    var s = $('plan');
    s.addEventListener('pointerdown', ned);
    s.addEventListener('pointermove', drar);
    s.addEventListener('pointerup', slapper);
    s.addEventListener('pointercancel', slapper);
    s.addEventListener('wheel', hjul, {passive: false});
    s.addEventListener('gesturestart', gestStart);
    s.addEventListener('gesturechange', gestAndra);
    s.addEventListener('gestureend', gestSlut);
    $('hand').addEventListener('click', handStart);
    document.addEventListener('visibilitychange', function () { if (document.hidden && hand.pa) handStopp(); });
    $('tabs').addEventListener('click', function (e) { var t = e.target.getAttribute('data-tab'); if (t) valjFlik(t); });
    $('undo').addEventListener('click', angra);
    $('d3').addEventListener('click', function () { visa3d(!tre.pa); });
    $('zin').addEventListener('click', function () { zoom = Math.min(6, zoom * 1.5); rita(); });
    $('zut').addEventListener('click', function () { zoom = Math.max(1, zoom / 1.5); if (zoom === 1) pan = [0, 0]; rita(); });
    document.addEventListener('keydown', function (e) {
      if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); angra(); return; }
      if (sel && (e.key === 'Backspace' || e.key === 'Delete')) {
        e.preventDefault();
        if (sel.typ === 'm') andra(function () { taBortAlla(valda()); sel = null; }, 'Borttagen');
        else andra(function () { (sel.typ === 'v' ? egenPlan().vaggar : egenPlan().fonster).splice(sel.i, 1); sel = null; }, 'Borttagen');
        return;
      }
      var pil = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key];
      if (pil && sel) {
        e.preventDefault(); var st = e.shiftKey ? 0.25 : 0.05;
        andra(function () {
          if (sel.typ === 'm') valda().forEach(function (k2) { var m = mobel(k2); if (m) satt(k2, {x: r2(m.c[0] + pil[0] * st), y: r2(m.c[1] + pil[1] * st), r: m.yaw}); });
          else { var w = (sel.typ === 'v' ? egenPlan().vaggar : egenPlan().fonster), v = w[sel.i]; w[sel.i] = [r2(v[0] + pil[0] * st), r2(v[1] + pil[1] * st), r2(v[2] + pil[0] * st), r2(v[3] + pil[1] * st)]; }
        });
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'a' && tab === 'mobler') { e.preventDefault(); valjMobler(sc.mobler.map(function (q) { return q.nyckel; })); rita(); panel(); return; }
      if (e.key === 'r' && valda().length === 1) { var mm = mobel(sel.n); andra(function () { satt(sel.n, {x: mm.c[0], y: mm.c[1], r: (mm.yaw + (e.shiftKey ? 270 : 90)) % 360}); }); }
      if (e.key === 'Escape') { sel = null; laget = ''; rita(); panel(); }
    });
    window.addEventListener('resize', function () { rita(); if (tre.pa) rita3d(); });
    valjFlik('mobler');
    status(window.Valv && Valv.on() ? 'Kopplad till valvet · ändringar sparas själva' : 'Inte upplåst · sparas bara här');
  }

  /** Ritningen från Mac minin (via Tailscale). */
  function hemmet(vad) {
    return new Promise(function (ok, nej) {
      Hemmet.skript(vad, function (gick) { if (gick) ok(); else nej(new Error('Ritningen kan inte hämtas. ' + (Hemmet.varfor() || 'Mac minin svarar inte') + '.')); });
    });
  }

  function start() {
    var on = window.Valv && Valv.on();
    $('login').hidden = !!on;
    if (!on) { status('Låst · lås upp med huvudfrasen'); return; }
    status('Hämtar från valvet …');
    var hamta = Valv.sync().catch(function () {});
    Promise.all([hamta, mainSha().then(function () {
      window.WEBB = window.WEBB || {flik: 'huset'};   // hemmet.js: webbens biljett, spara inget
      return skript(SRC + 'tv/hemmet.js').then(function () { return hemmet('hus'); }).then(function () { return hemmet('modell'); })
        .then(function () { return skript(SRC + 'tv/hus3d.js'); });
    })]).then(function () {
      M = window.HUS3D_MODELL;
      if (!M || !M.plan || !window.Hus3D) throw new Error('Ritningen saknas');
      var h = window.HEM3D_HUS;
      RUM = h.rum.map(function (r) { return [r.a, r.n, h.rumFarg[r.a] || '#8C99A6']; });
      igang();
    }).catch(function (e) { status(e.message); });
  }

  $('lf').addEventListener('submit', function (e) { e.preventDefault(); });
  $('lgo').addEventListener('click', function (e) {
    e.preventDefault();
    var m = $('lmsg'); m.className = 'msg'; m.textContent = 'Låser upp…'; $('lgo').disabled = true;
    Valv.login($('lp').value, '', false).then(function (r) {
      $('lgo').disabled = false;
      if (r.nytt) { m.className = 'msg err'; m.textContent = 'Inget valv med den frasen. Stämmer den?'; return; }
      if (!r.ok) { m.className = 'msg err'; m.textContent = 'Valvet: ' + (r.error || 'fel'); return; }
      m.textContent = ''; $('lp').value = ''; start();
    }, function (er) { $('lgo').disabled = false; m.className = 'msg err'; m.textContent = er.message; });
  });
  // Tillbaka till sidan: hämta det Paddan kan ha ändrat
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || !M || drag || !window.Valv || !Valv.on()) return;
    Valv.sync().then(function (r) { if (r && r.changed) { data = las(); bygg(); rita(); panel(); } }, function () {});
  });

  start();
})();
