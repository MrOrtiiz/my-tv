/*
 * Huset i 3D (2026-12-20, Yuri: "spela in hela huset och du gör en 3d modell"). Lägenheten snett ovanifrån som ett
 * dockskåp: golven, väggarna (avskurna i midjehöjd), fönstren, dörröppningarna och möblerna. Rummen som är skannade
 * (tv/hus3d-modell.js, RoomPlan) har sina riktiga väggar och möbler; de andra (och möblerna i dem) tas från
 * planritningen och "Flytta möbler" i tv/hemstyr.js. Ett rum med tänd lampa lyser gult.
 *
 * Möblerna byggs av delar (2026-12-20, "kan möblerna visas bättre"): säng med ram, madrass, kuddar, täcke och
 * huvudgavel; soffa med sits, rygg och armstöd; stol med rygg och ben; bord med skiva och ben; skåp med dörrar;
 * toalett, handfat, badkar, spis och TV. Samma delar ritas här (canvas 2D, reserven) och med Three.js
 * (tv/hus3d-gl.js, ljus och skuggor) när plattan klarar WebGL.
 *
 * Bara ES5 och canvas 2D: ritas om bara när något ändras eller när man vrider.
 *   Hus3D.scen(opt)              opt: {rum: [{a, p (px), liten}], mobler: [{t, x, y, r}] (px), oppna, fonster (px)}
 *   Hus3D.delar(m)               en möbel som lådor: [{p: 4 hörn, z0, z1, farg}]
 *   Hus3D.rita(canvas, scen, vy) vy: {yaw, tilt, val, ljus: {område: 0–1}, namn: {område: text}, under: {område: text}}
 *   Hus3D.traff(canvas, scen, vy, x, y)   område under punkten (bildpunkter i canvas), eller ''
 */
var Hus3D = (function () {
  'use strict';

  var VH = 1.1;      // väggarnas höjd i vyn (m), avskurna så att man ser in
  var MAXH = 1.25;   // möbler kapas här (garderober skymmer annars)
  var TJ = 0.12;     // väggtjocklek
  var F = {
    tra: '#A47B55', traMork: '#6E4F37', soffa: '#9E5B47', sang: '#E9E4DA', tacke: '#6F8FB8',
    kudde: '#F4F1EA', bord: '#B08A62', ben: '#4A3A2C', skap: '#C9CFD6', skapDorr: '#B5BCC4', porslin: '#EEF1F4',
    porslinMork: '#C8D0D8', vatten: '#9CC3DE', svart: '#151A21', stal: '#9AA4AE', vit: '#E4E8EC', vagg: '#D6DEE6'
  };
  // Möblerna från planritningen (tv/hemstyr.js MOBEL): bredd, djup (m), höjd och kategori.
  var MOBEL_MATT = {
    dubbelsang: [1.55, 2.05, 0.5, 'bed'], sang: [1.0, 2.0, 0.5, 'bed'], soffa: [1.65, 1.9, 0.8, 'hornsoffa'],
    rakSoffa: [2.0, 0.85, 0.8, 'sofa'], fatolj: [0.8, 0.8, 0.8, 'sofa'], matbord: [2.0, 1.0, 0.75, 'table'],
    soffbord: [1.2, 0.7, 0.45, 'table'], tv: [1.3, 0.1, 1.1, 'television'], skrivbord: [1.3, 0.65, 0.75, 'table'],
    byra: [1.0, 0.5, 0.8, 'storage'], balkongbord: [0.7, 0.7, 0.72, 'table']
  };

  function rektangel(cx, cy, b, d, yawDeg) {
    var a = yawDeg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux, w = b / 2, h = d / 2;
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

  /**
   * En möbel som delar. Lokala axlar: x längs bredden (b), y längs djupet (d), +y är framsidan (baksidan mot väggen,
   * som RoomPlan lägger dem), z uppåt från möbelns underkant. Varje del: [x, y, bredd, djup, z0, z1, färg].
   */
  function lokalaDelar(kat, b, d, H) {
    var D = [], i, n;
    function del(x, y, bb, dd, z0, z1, f) { if (bb > 0.01 && dd > 0.01 && z1 > z0) D.push([x, y, bb, dd, z0, z1, f]); }
    function ben(bb, dd, h, t, f) {
      var ix = bb / 2 - t, iy = dd / 2 - t;
      del(-ix, -iy, t, t, 0, h, f); del(ix, -iy, t, t, 0, h, f); del(-ix, iy, t, t, 0, h, f); del(ix, iy, t, t, 0, h, f);
    }
    if (kat === 'bed') {
      var ram = Math.min(0.28, H * 0.55), mad = Math.max(ram + 0.12, Math.min(H, 0.5));
      del(0, 0, b, d, 0, ram, F.tra);
      del(0, 0.02, b - 0.06, d - 0.08, ram, mad, F.sang);
      del(0, -d / 2 + 0.04, b + 0.02, 0.08, 0, mad + 0.45, F.traMork);                      // huvudgavel
      n = b > 1.25 ? 2 : 1;
      for (i = 0; i < n; i++) del(n === 1 ? 0 : (i ? 1 : -1) * b / 4, -d / 2 + 0.3, b / n - 0.14, 0.34, mad, mad + 0.12, F.kudde);
      del(0, d * 0.12, b - 0.02, d * 0.62, mad, mad + 0.06, F.tacke);                       // täcket
    } else if (kat === 'sofa' || kat === 'hornsoffa') {
      var sits = 0.42, arm = b > 1.0 ? Math.min(0.18, b * 0.1) : 0, rygg = Math.min(0.22, d * 0.3);
      del(0, rygg / 2, b, d - rygg, 0, sits, F.soffa);
      del(0, -d / 2 + rygg / 2, b, rygg, 0, Math.max(H, 0.75), F.soffa);
      if (arm) { del(-b / 2 + arm / 2, rygg / 2, arm, d - rygg, sits, 0.6, F.soffa); del(b / 2 - arm / 2, rygg / 2, arm, d - rygg, sits, 0.6, F.soffa); }
      del(0, rygg / 2 + 0.02, b - 2 * arm - 0.04, d - rygg - 0.08, sits, sits + 0.08, '#B36A54');   // dynorna
    } else if (kat === 'chair') {
      var s = Math.min(0.47, H * 0.5);
      ben(b * 0.85, d * 0.85, s - 0.04, 0.04, F.ben);
      del(0, 0.02, b * 0.85, d * 0.85, s - 0.04, s, F.tra);
      del(0, -d * 0.85 / 2 + 0.03, b * 0.85, 0.05, s, Math.max(s + 0.35, Math.min(H, 0.95)), F.tra);
    } else if (kat === 'table') {
      var skiva = 0.04;
      ben(b, d, H - skiva, 0.06, F.ben);
      del(0, 0, b, d, H - skiva, H, F.bord);
    } else if (kat === 'storage') {
      del(0, 0, b, d, 0, H, F.skap);
      n = b > 0.65 ? 2 : 1;
      for (i = 0; i < n; i++) del((n === 1 ? 0 : (i ? 1 : -1) * b / 4), d / 2 - 0.005, b / n - 0.03, 0.012, 0.06, H - 0.04, F.skapDorr);
      del(0, 0, b + 0.01, d + 0.01, H - 0.025, H, '#DDE2E7');
    } else if (kat === 'television') {
      del(0, 0, b, Math.max(0.05, d), 0, H, F.svart);
    } else if (kat === 'toilet') {
      del(0, d * 0.1, b * 0.62, d * 0.62, 0, 0.4, F.porslin);
      del(0, d * 0.1, b * 0.5, d * 0.5, 0.4, 0.43, F.porslinMork);
      del(0, -d / 2 + 0.1, b * 0.9, 0.18, 0.35, Math.max(0.75, Math.min(H, 0.85)), F.porslin);
    } else if (kat === 'sink') {
      del(0, 0, b, d, Math.max(0, H - 0.18), H, F.porslin);
      del(0, 0.02, b - 0.1, d - 0.1, H - 0.02, H + 0.005, F.vatten);
    } else if (kat === 'bathtub') {
      del(0, 0, b, d, 0, Math.max(0.5, H), F.porslin);
      del(0, 0, b - 0.14, d - 0.14, Math.max(0.5, H) - 0.01, Math.max(0.5, H) + 0.005, F.vatten);
    } else if (kat === 'stove' || kat === 'oven') {
      del(0, 0, b, d, 0, Math.max(0.85, H), F.stal);
      del(0, 0, b - 0.04, d - 0.04, Math.max(0.85, H), Math.max(0.85, H) + 0.01, F.svart);
    } else if (kat === 'washerdryer' || kat === 'refrigerator') {
      del(0, 0, b, d, 0, H, F.vit);
    } else del(0, 0, b, d, 0, H, '#8A939C');
    return D;
  }

  /** En möbel i världen: lådor med fyra hörn och höjd. */
  function delar(m) {
    var a = m.yaw * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
    var L = lokalaDelar(m.kat, m.b, m.d, Math.max(0.05, m.z1 - m.z0)), ut = [];
    for (var i = 0; i < L.length; i++) {
      var q = L[i], cx = m.c[0] + ux * q[0] + vx * q[1], cy = m.c[1] + uy * q[0] + vy * q[1];
      ut.push({p: rektangel(cx, cy, q[2], q[3], m.yaw), z0: m.z0 + q[4], z1: Math.min(MAXH + 0.1, m.z0 + q[5]), farg: q[6], rum: m.rum});
    }
    return ut;
  }

  /** En vägg [x1, y1, x2, y2] med öppningarna som ligger i den: bitar (≤ 0,6 m, för ritordningen) av vägg och glas. */
  function vagg(lador, v, oppn, rum, hela) {
    var dx = v[2] - v[0], dy = v[3] - v[1], L = Math.sqrt(dx * dx + dy * dy);
    if (L < 0.05) return;
    var ux = dx / L, uy = dy / L, hal = [], i;
    for (i = 0; i < oppn.length; i++) {
      var o = oppn[i], mx = (o[1] + o[3]) / 2, my = (o[2] + o[4]) / 2;
      var t = (mx - v[0]) * ux + (my - v[1]) * uy, n = Math.abs(-(mx - v[0]) * uy + (my - v[1]) * ux);
      if (n > 0.2 || t < -0.1 || t > L + 0.1) continue;
      var ob = Math.sqrt((o[3] - o[1]) * (o[3] - o[1]) + (o[4] - o[2]) * (o[4] - o[2])) / 2;
      hal.push({a: Math.max(0, t - ob), b: Math.min(L, t + ob), typ: o[0], under: o[5]});
    }
    hal.sort(function (p, q) { return p.a - q.a; });
    var bitar = [], pos = 0;
    for (i = 0; i < hal.length; i++) {
      if (hal[i].a > pos) bitar.push({a: pos, b: hal[i].a, typ: 'v'});
      bitar.push(hal[i]);
      pos = Math.max(pos, hal[i].b);
    }
    if (pos < L) bitar.push({a: pos, b: L, typ: 'v'});
    for (i = 0; i < bitar.length; i++) {
      var bt = bitar[i];
      if (bt.typ === 'd') continue;   // dörr: öppning
      if (hela) {   // Three.js: hela bitar (inga skarvar), glaset för sig
        var hx = v[0] + ux * (bt.a + bt.b) / 2, hy = v[1] + uy * (bt.a + bt.b) / 2;
        var hp = rektangel(hx, hy, bt.b - bt.a + 0.01, TJ, Math.atan2(uy, ux) * 180 / Math.PI);
        var sl = bt.typ === 'w' ? Math.max(0.2, Math.min(VH - 0.15, bt.under || 0.9)) : VH;
        hela.push({p: hp, z0: 0, z1: sl, farg: F.vagg, rum: rum, vagg: true});
        if (bt.typ === 'w') hela.push({p: hp, z0: sl, z1: VH, farg: 'glas', rum: rum, vagg: true, glas: true});
      }
      var steg = Math.max(1, Math.ceil((bt.b - bt.a) / 0.6)), len = (bt.b - bt.a) / steg;
      for (var k = 0; k < steg; k++) {
        var s0 = bt.a + k * len, s1 = s0 + len, cx = v[0] + ux * (s0 + s1) / 2, cy = v[1] + uy * (s0 + s1) / 2;
        var p = rektangel(cx, cy, len + 0.01, TJ, Math.atan2(uy, ux) * 180 / Math.PI);
        if (bt.typ === 'w') {
          var sill = Math.max(0.2, Math.min(VH - 0.15, bt.under || 0.9));
          lador.push({p: p, z0: 0, z1: sill, farg: F.vagg, rum: rum, vagg: true});
          lador.push({p: p, z0: sill, z1: VH, farg: 'rgba(110,190,240,0.55)', rum: rum, vagg: true, glas: true});
        } else lador.push({p: p, z0: 0, z1: VH, farg: F.vagg, rum: rum, vagg: true});
      }
    }
  }

  function scen(opt) {
    var M = window.HUS3D_MODELL || {rum: {}}, PX = M.px || 90, golv = [], lador = [], hela = [], mobler = [], i, j;
    var oppnaM = [], fonsterM = [];
    for (i = 0; opt.oppna && i < opt.oppna.length; i++) { var q = opt.oppna[i]; oppnaM.push(['d', q[0] / PX, q[1] / PX, q[2] / PX, q[3] / PX, 0, 2]); }
    for (i = 0; opt.fonster && i < opt.fonster.length; i++) { var f = opt.fonster[i]; fonsterM.push(['w', f[0] / PX, f[1] / PX, f[2] / PX, f[3] / PX, 0.9, 2.2]); }
    for (i = 0; i < opt.rum.length; i++) {
      var r = opt.rum[i], s = M.rum[r.a], plan = [];
      for (j = 0; j < r.p.length; j += 2) plan.push([r.p[j] / PX, r.p[j + 1] / PX]);
      golv.push({a: r.a, p: s && s.golv ? s.golv : plan, plan: plan, liten: r.liten});
      if (s) {
        for (j = 0; j < s.v.length; j++) vagg(lador, s.v[j], s.o, r.a, hela);
        for (j = 0; j < s.s.length; j++) {
          var t = s.s[j], z1 = t[6];
          if (t[0] === 'television') z1 = Math.max(t[6], 1.0);
          mobler.push({kat: t[0], c: [t[1], t[2]], b: t[3], d: t[4], yaw: t[7], z0: Math.min(t[5], z1 - 0.05), z1: Math.min(MAXH, z1), rum: r.a});
        }
      } else if (!r.liten) {
        var alla = oppnaM.concat(fonsterM);
        for (j = 0; j < plan.length; j++) {
          var a = plan[j], b = plan[(j + 1) % plan.length];
          vagg(lador, [a[0], a[1], b[0], b[1]], alla, r.a, hela);
        }
        for (j = 0; opt.mobler && j < opt.mobler.length; j++) {
          var mb = opt.mobler[j], mm = MOBEL_MATT[mb.t];
          if (!mm || !inuti([mb.x / PX, mb.y / PX], plan)) continue;
          mobler.push({kat: mm[3] === 'hornsoffa' ? 'sofa' : mm[3], c: [mb.x / PX, mb.y / PX], b: mm[0], d: mm[1], yaw: mb.r || 0,
            z0: mm[3] === 'television' ? 0.5 : 0, z1: mm[3] === 'television' ? 1.15 : mm[2], rum: r.a});
        }
      }
    }
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (i = 0; i < golv.length; i++) for (j = 0; j < golv[i].p.length; j++) {
      var g = golv[i].p[j]; x0 = Math.min(x0, g[0]); x1 = Math.max(x1, g[0]); y0 = Math.min(y0, g[1]); y1 = Math.max(y1, g[1]);
    }
    return {golv: golv, lador: lador, vaggar: hela, mobler: mobler, c: [(x0 + x1) / 2, (y0 + y1) / 2],
      r: Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) / 2, VH: VH};
  }

  /** Projektionen: vrid runt mitten (yaw), luta (tilt, radianer från lodrätt), skala så att huset fyller canvasen. */
  function proj(cv, sc, vy) {
    var W = cv.width, H = cv.height, cy = Math.cos(vy.yaw), sy = Math.sin(vy.yaw), ct = Math.cos(vy.tilt), st = Math.sin(vy.tilt);
    function ra(x, y, z) {
      var X = (x - sc.c[0]) * cy - (y - sc.c[1]) * sy, Y = (x - sc.c[0]) * sy + (y - sc.c[1]) * cy;
      return [X, Y * ct - z * st, Y];
    }
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (var i = 0; i < sc.golv.length; i++) for (var j = 0; j < sc.golv[i].p.length; j++) {
      for (var z = 0; z <= VH; z += VH) {
        var q = ra(sc.golv[i].p[j][0], sc.golv[i].p[j][1], z);
        x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]);
      }
    }
    var k = Math.min(W * 0.94 / (x1 - x0), H * 0.94 / (y1 - y0)), ox = W / 2 - (x0 + x1) / 2 * k, oy = H / 2 - (y0 + y1) / 2 * k;
    return function (x, y, z) { var q = ra(x, y, z); return [ox + q[0] * k, oy + q[1] * k, q[2]]; };
  }
  function skugga(hex, f) {
    if (hex.charAt(0) !== '#') return hex;
    var n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + Math.round(r * f) + ',' + Math.round(g * f) + ',' + Math.round(b * f) + ')';
  }
  function yta(c, pts) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
  }
  function rgba(hex, a) {
    var n = parseInt((hex || '#8C99A6').slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  /** Rummens färger på golvet (vy.farg) och en lampa svävande över rum med tänt ljus. Delas med tv/hus3d-gl.js. */
  function lampor(c, sc, vy, P, px) {
    for (var i = 0; i < sc.golv.length; i++) {
      var g = sc.golv[i], l = vy.ljus && vy.ljus[g.a];
      if (!l || g.liten) continue;
      var mc = centroid(g.plan), m = P(mc[0], mc[1], VH + 0.35), r = 9 * px;
      var gr = c.createRadialGradient(m[0], m[1], 0, m[0], m[1], r * 3);
      gr.addColorStop(0, 'rgba(255,214,120,0.9)'); gr.addColorStop(1, 'rgba(255,190,90,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(m[0], m[1], r * 3, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#FFE3A1'; c.beginPath(); c.arc(m[0], m[1], r, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(5,9,15,0.6)'; c.lineWidth = 2 * px; c.stroke();
    }
  }
  function centroid(pl) { var x = 0, y = 0; for (var j = 0; j < pl.length; j++) { x += pl[j][0]; y += pl[j][1]; } return [x / pl.length, y / pl.length]; }
  function area(pl) { var a = 0; for (var j = 0; j < pl.length; j++) { var p = pl[j], q = pl[(j + 1) % pl.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; }

  /** Texterna (rummets namn och vad som är på) där P(x, y, z) ger bildpunkten. Delas med tv/hus3d-gl.js. */
  function etiketter(c, sc, vy, P, px) {
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (var i = 0; i < sc.golv.length; i++) {
      var g = sc.golv[i], namn = vy.namn && vy.namn[g.a];
      if (!namn || g.liten) continue;
      var mc = centroid(g.plan), m = P(mc[0], mc[1], VH + 0.3), sub = vy.under && vy.under[g.a], litet = area(g.plan) < 3;
      c.font = '600 ' + Math.round((litet ? 13 : 19) * px) + 'px sans-serif';
      c.lineWidth = 4 * px; c.strokeStyle = 'rgba(5,9,15,0.85)';
      c.strokeText(namn, m[0], m[1] - (sub ? 10 * px : 0));
      c.fillStyle = '#FFFFFF'; c.fillText(namn, m[0], m[1] - (sub ? 10 * px : 0));
      if (sub) {
        c.font = Math.round(14 * px) + 'px sans-serif';
        c.strokeText(sub, m[0], m[1] + 12 * px);
        c.fillStyle = '#FFD27A'; c.fillText(sub, m[0], m[1] + 12 * px);
      }
    }
  }

  function rita(cv, sc, vy) {
    var c = cv.getContext('2d'), P = proj(cv, sc, vy), i, j;
    c.clearRect(0, 0, cv.width, cv.height);
    var px = cv.width / 640;
    // Golven
    var gl = [];
    for (i = 0; i < sc.golv.length; i++) {
      var g = sc.golv[i], pp = [], d = 0;
      for (j = 0; j < g.p.length; j++) { var q = P(g.p[j][0], g.p[j][1], 0); pp.push(q); d += q[2]; }
      gl.push({g: g, pp: pp, d: d / g.p.length});
    }
    gl.sort(function (a, b) { return a.d - b.d; });
    for (i = 0; i < gl.length; i++) {
      var l = (vy.ljus && vy.ljus[gl[i].g.a]) || 0, fg = vy.farg && vy.farg[gl[i].g.a];
      yta(c, gl[i].pp);
      c.fillStyle = '#1A2633'; c.fill();
      if (fg) { c.fillStyle = rgba(fg, l ? (0.6 + 0.35 * l).toFixed(2) : 0.38); c.fill(); }
      else if (l) { c.fillStyle = 'rgba(255,186,84,' + (0.35 + 0.55 * l).toFixed(2) + ')'; c.fill(); }
      c.strokeStyle = 'rgba(214,222,230,0.25)'; c.lineWidth = 1; c.stroke();
    }
    // Väggar och möbler, bakifrån och fram: varje möbel som en grupp (dess delar nerifrån och upp, bakifrån och fram)
    var grupper = [];
    function grupp(lador, vaggBit) {
      var gd = 0, n = 0, dl = [];
      for (var a = 0; a < lador.length; a++) {
        var ld = lador[a], bot = [], top = [], dd = 0;
        for (var b = 0; b < 4; b++) { var b0 = P(ld.p[b][0], ld.p[b][1], ld.z0); bot.push(b0); top.push(P(ld.p[b][0], ld.p[b][1], ld.z1)); dd += b0[2]; }
        dl.push({l: ld, bot: bot, top: top, d: dd / 4});
        gd += dd / 4; n++;
      }
      dl.sort(function (p, q) { return (p.l.z0 - q.l.z0) || (p.d - q.d); });
      grupper.push({delar: dl, d: gd / Math.max(1, n) + (vaggBit ? 0.02 : 0)});
    }
    for (i = 0; i < sc.lador.length; i++) grupp([sc.lador[i]], true);
    for (i = 0; i < sc.mobler.length; i++) grupp(delar(sc.mobler[i]), false);
    grupper.sort(function (a, b) { return a.d - b.d; });
    for (i = 0; i < grupper.length; i++) {
      var G = grupper[i].delar;
      for (var k = 0; k < G.length; k++) {
        var e = G[k], f = e.l.farg;
        for (j = 0; j < 4; j++) {
          var k2 = (j + 1) % 4;
          if ((e.bot[j][2] + e.bot[k2][2]) / 2 <= e.d + 1e-6) continue;   // sidan vetter bort
          yta(c, [e.bot[j], e.bot[k2], e.top[k2], e.top[j]]);
          c.fillStyle = e.l.glas ? f : skugga(f, j % 2 ? 0.7 : 0.84);
          c.fill();
        }
        yta(c, e.top);
        c.fillStyle = f; c.fill();
        if (!e.l.glas) { c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 1; c.stroke(); }
      }
    }
    // Valt rum och texterna
    for (i = 0; i < gl.length; i++) {
      var gg = gl[i];
      if (vy.val === gg.g.a) {
        var tp = [];
        for (j = 0; j < gg.g.p.length; j++) tp.push(P(gg.g.p[j][0], gg.g.p[j][1], VH));
        yta(c, tp);
        c.strokeStyle = vy.valFarg || '#FFFFFF'; c.lineWidth = 3 * px; if (c.setLineDash) c.setLineDash([10 * px, 6 * px]);
        c.stroke();
        if (c.setLineDash) c.setLineDash([]);
      }
    }
    if (vy.namn) etiketter(c, sc, vy, P, px);
    lampor(c, sc, vy, P, px);
  }

  function traff(cv, sc, vy, x, y) {
    var P = proj(cv, sc, vy), bast = '', bd = -1e9;
    for (var i = 0; i < sc.golv.length; i++) {
      var g = sc.golv[i], pp = [], d = 0;
      for (var j = 0; j < g.plan.length; j++) { var q = P(g.plan[j][0], g.plan[j][1], 0); pp.push([q[0], q[1]]); d += q[2]; }
      if (inuti([x, y], pp) && d / g.plan.length > bd) { bd = d / g.plan.length; bast = g.a; }
    }
    return bast;
  }

  return {scen: scen, delar: delar, rita: rita, traff: traff, etiketter: etiketter, lampor: lampor, centroid: centroid, inuti: inuti, VH: VH};
})();
