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

  // Samma som tv/hemstyr.js (RUM, RUM_FARG, HUS_STIL)
  var RUM = [['balkong', 'Balkong', '#6FA37A'], ['matsal', 'Matsal', '#D4A82F'], ['huvudsovrum', 'Huvudsovrum', '#9A78CC'],
    ['kok', 'Kök', '#E08A35'], ['bad', 'Bad', '#45B3C2'], ['hallen', 'Hallen', '#8C99A6'], ['entre', 'Entré', '#5FA2DE'],
    ['wc', 'WC', '#58BFA8'], ['badrum', 'Badrum', '#3A8FC4'], ['vardagsrum', 'Vardagsrum', '#D0604A'], ['jewel', 'Jewel', '#D77AB0'],
    ['sovrum', 'Flickornas rum', '#9CC84A'], ['kimmi', 'Kimmi', '#5B7CF0']];
  var STIL = {golv: '#0A1520', rumAlfa: 0.3, rumKant: true, golvKant: null, tomt: '#070E16', vagg: '#E9C46A', vaggSida: '#5A4719',
    vaggKant: null, glas: 'rgba(90,200,250,0.65)', mobel: 'mono', monoFarg: '#233547', vaggH: 0.55,
    tre: {vaggKant: 'rgba(255,225,150,0.9)', monoFarg: '#33475C'}, bg: '#050B12'};
  var KAT = {bed: 'Säng', sofa: 'Soffa', hornsoffa: 'Hörnsoffa', chair: 'Stol', table: 'Bord', storage: 'Skåp', television: 'TV',
    toilet: 'Toalett', sink: 'Handfat', bathtub: 'Badkar', stove: 'Spis', oven: 'Ugn', washerdryer: 'Tvättmaskin', refrigerator: 'Kyl'};
  // Nya möbler: typ → [namn, bredd, djup, höjd, kategori]
  var NYA = {sang: ['Säng 90', 1.0, 2.0, 0.5, 'bed'], sang150: ['Säng 150', 1.55, 2.05, 0.5, 'bed'], dubbelsang: ['Dubbelsäng 180', 1.85, 2.05, 0.5, 'bed'],
    rakSoffa: ['Soffa', 2.0, 0.85, 0.8, 'sofa'], hornsoffa: ['Hörnsoffa', 2.5, 1.65, 0.8, 'hornsoffa'], fatolj: ['Fåtölj', 0.8, 0.8, 0.8, 'sofa'],
    soffbord: ['Soffbord', 1.2, 0.7, 0.45, 'table'], matbord: ['Matbord', 2.0, 1.0, 0.75, 'table'], skrivbord: ['Skrivbord', 1.3, 0.65, 0.75, 'table'],
    stol: ['Stol', 0.45, 0.5, 0.9, 'chair'], tv: ['TV', 1.3, 0.1, 1.1, 'television'], tvbank: ['TV-bänk', 1.8, 0.4, 0.5, 'storage'],
    byra: ['Byrå', 1.0, 0.5, 0.8, 'storage'], garderob: ['Garderob', 1.0, 0.6, 2.0, 'storage'], bokhylla: ['Bokhylla', 0.8, 0.3, 1.9, 'storage'],
    kyl: ['Kyl', 0.6, 0.65, 1.8, 'refrigerator'], tvatt: ['Tvättmaskin', 0.6, 0.6, 0.85, 'washerdryer']};
  // Enheternas typer i listan (sensorer m.m. bara med "Visa allt")
  var TYPER = {light: 'Lampa', switch: 'Brytare', media_player: 'Media', camera: 'Kamera', climate: 'Klimat', fan: 'Fläkt', cover: 'Gardin/port',
    vacuum: 'Dammsugare', lock: 'Lås', humidifier: 'Luftfuktare', water_heater: 'Varmvatten', remote: 'Fjärr', siren: 'Siren'};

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
      var vald = sel && sel.typ === 'm' && sel.n === m.nyckel;
      nod('polygon', {points: pts(hornen(m)), fill: vald ? '#3E5C7A' : '#2A3F55', stroke: vald ? '#D9A441' : '#7FA8C8',
        'stroke-width': (vald ? 2.4 : 1) * k}, mg);
      // framsidan (+djup): en kort linje, så att man ser vart möbeln vänder sig
      var h = hornen(m); nod('line', {x1: r2(h[2][0]), y1: r2(h[2][1]), x2: r2(h[3][0]), y2: r2(h[3][1]), stroke: vald ? '#D9A441' : '#C4E4F2', 'stroke-width': 2 * k, opacity: 0.7}, mg);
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
    if (sel && sel.typ === 'm') {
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
    sc.mobler.forEach(function (m) { if (inuti(pt, hornen(m)) && m.b * m.d < yta) { bast = m; yta = m.b * m.d; } });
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
    if (h === 'vrid' && sel && sel.typ === 'm') { drag.typ = 'vrid'; }
    else if (h && /^ande/.test(h) && sel) { drag.typ = 'ande'; drag.ande = +h.slice(4); drag.v = kopia((sel.typ === 'v' ? vaggar() : fonster())[sel.i]); }
    else if (tab === 'mobler') {
      var m = traffMobel(pt);
      if (m) { sel = {typ: 'm', n: m.nyckel}; drag.typ = 'mobel'; drag.c0 = m.c.slice(); rumVal = m.rum || rumVid(m.c); }
      else { sel = null; drag.typ = 'pan'; rumVal = rumVid(pt) || rumVal; }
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
    if (!drag.flyttat) { drag.flyttat = true; if (drag.typ !== 'pan') hist.push(drag.fore); $('undo').disabled = !hist.length; }
    if (drag.typ === 'pan') {
      if (zoom <= 1) return;
      var skala = mpp();
      pan = [drag.pan0[0] - (e.clientX - drag.klient[0]) * skala, drag.pan0[1] - (e.clientY - drag.klient[1]) * skala];
    } else if (drag.typ === 'mobel') {
      satt(sel.n, {x: r2(snap(drag.c0[0] + dx)), y: r2(snap(drag.c0[1] + dy))});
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
    if (!ram) ram = requestAnimationFrame(function () { ram = 0; if (drag && drag.typ !== 'pan') bygg(); rita(); });
  }
  function upp() {
    if (!drag) return;
    var d = drag; drag = null;
    if (d.flyttat && d.typ !== 'pan') { bygg(); rita(); panel(); spara(); }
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
    var t = {mobler: 'Dra en möbel för att flytta den. Det gula handtaget vrider den.', rum: 'Tryck på ett rum för att byta namn eller färg.',
      enheter: 'Tryck på ett rum för att se och flytta dess enheter.', vaggar: 'Tryck på en vägg eller ett fönster. Dra för att flytta, de gula rutorna förlänger.'}[tab];
    if (laget === 'dorr') t = 'Tryck på väggen där dörren ska vara.';
    $('hint').textContent = t;
  }
  function panel() {
    var p = $('panel'); p.textContent = '';
    ({mobler: panelMobler, rum: panelRum, enheter: panelEnheter, vaggar: panelVaggar})[tab](p);
    hint();
  }

  function panelMobler(p) {
    var m = sel && sel.typ === 'm' ? mobel(sel.n) : null;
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
      var vr = el('div', 'rad knappar', kort); el('span', '', vr, 'Vrid ' + Math.round(m.yaw) + '°');
      [-90, -15, 15, 90].forEach(function (d) {
        knapp(vr, (d > 0 ? '+' : '−') + Math.abs(d) + '°', function () { andra(function () { satt(m.nyckel, {x: m.c[0], y: m.c[1], r: (((m.yaw + d) % 360) + 360) % 360}); }); });
      });
      var bk = el('div', 'rad knappar', kort);
      knapp(bk, 'Kopiera', function () {
        andra(function () { data.extra.push({t: 'egen', kat: m.kat, b: r2(m.b), d: r2(m.d), h: r2(m.z1), x: r2(m.c[0] + 0.3), y: r2(m.c[1] + 0.3), r: m.yaw}); sel = {typ: 'm', n: 'x' + (data.extra.length - 1)}; }, 'Kopierad');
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
        andra(function () { data.extra.push({t: 'egen', kat: n[4], b: n[1], d: n[2], h: n[3], x: r2(snap(c[0])), y: r2(snap(c[1])), r: 0}); sel = {typ: 'm', n: 'x' + (data.extra.length - 1)}; }, n[0] + ' tillagd');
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
    s.addEventListener('pointerdown', ner);
    s.addEventListener('pointermove', flytta);
    s.addEventListener('pointerup', upp);
    s.addEventListener('pointercancel', upp);
    $('tabs').addEventListener('click', function (e) { var t = e.target.getAttribute('data-tab'); if (t) valjFlik(t); });
    $('undo').addEventListener('click', angra);
    $('d3').addEventListener('click', function () { visa3d(!tre.pa); });
    $('zin').addEventListener('click', function () { zoom = Math.min(4, zoom * 1.5); rita(); });
    $('zut').addEventListener('click', function () { zoom = Math.max(1, zoom / 1.5); if (zoom === 1) pan = [0, 0]; rita(); });
    document.addEventListener('keydown', function (e) {
      if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); angra(); return; }
      if (sel && (e.key === 'Backspace' || e.key === 'Delete')) {
        e.preventDefault();
        if (sel.typ === 'm') andra(function () { taBort(sel.n); sel = null; }, 'Borttagen');
        else andra(function () { (sel.typ === 'v' ? egenPlan().vaggar : egenPlan().fonster).splice(sel.i, 1); sel = null; }, 'Borttagen');
        return;
      }
      var pil = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key];
      if (pil && sel) {
        e.preventDefault(); var st = e.shiftKey ? 0.25 : 0.05;
        andra(function () {
          if (sel.typ === 'm') { var m = mobel(sel.n); satt(sel.n, {x: r2(m.c[0] + pil[0] * st), y: r2(m.c[1] + pil[1] * st), r: m.yaw}); }
          else { var w = (sel.typ === 'v' ? egenPlan().vaggar : egenPlan().fonster), v = w[sel.i]; w[sel.i] = [r2(v[0] + pil[0] * st), r2(v[1] + pil[1] * st), r2(v[2] + pil[0] * st), r2(v[3] + pil[1] * st)]; }
        });
      }
      if (e.key === 'r' && sel && sel.typ === 'm') { var mm = mobel(sel.n); andra(function () { satt(sel.n, {x: mm.c[0], y: mm.c[1], r: (mm.yaw + (e.shiftKey ? 270 : 90)) % 360}); }); }
      if (e.key === 'Escape') { sel = null; laget = ''; rita(); panel(); }
    });
    window.addEventListener('resize', function () { rita(); if (tre.pa) rita3d(); });
    valjFlik('mobler');
    status(window.Valv && Valv.on() ? 'Kopplad till valvet · ändringar sparas själva' : 'Inte upplåst · sparas bara här');
  }

  function start() {
    var on = window.Valv && Valv.on();
    $('login').hidden = !!on;
    if (!on) { status('Låst · lås upp med huvudfrasen'); return; }
    status('Hämtar från valvet …');
    var hamta = Valv.sync().catch(function () {});
    Promise.all([hamta, mainSha().then(function () {
      return skript(SRC + 'tv/hus3d-modell.js').then(function () { return skript(SRC + 'tv/hus3d.js'); });
    })]).then(function () {
      M = window.HUS3D_MODELL;
      if (!M || !M.plan || !window.Hus3D) throw new Error('Ritningen saknas');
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
