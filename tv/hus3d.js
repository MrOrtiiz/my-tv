/*
 * Huset i 3D (2026-12-20, Yuri: "spela in hela huset och du gör en 3d modell"). Ritar lägenheten snett ovanifrån på en
 * canvas, som ett dockskåp: golven, väggarna (avskurna i midjehöjd), fönstren, dörröppningarna och möblerna. Rummen
 * som är skannade (tv/hus3d-modell.js, RoomPlan) har sina riktiga väggar och möbler; de andra (och möblerna i dem)
 * tas från planritningen och "Flytta möbler" i tv/hemstyr.js. Ett rum med tänd lampa lyser gult.
 *
 * Bara ES5 och canvas 2D (plattans grafikkrets är svag): ritas om bara när något ändras eller när man vrider.
 *   Hus3D.scen(opt)              opt: {rum: [{a, p (px), liten}], mobler: [{t, x, y, r}] (px), oppna, fonster (px)}
 *   Hus3D.rita(canvas, scen, vy) vy: {yaw, tilt, val, ljus: {område: 0–1}, namn: {område: text}, under: {område: text}}
 *   Hus3D.traff(canvas, scen, vy, x, y)   område under punkten (bildpunkter i canvas), eller ''
 */
var Hus3D = (function () {
  'use strict';

  var VH = 1.1;      // väggarnas höjd i vyn (m), avskurna så att man ser in
  var MAXH = 1.25;   // möbler kapas här (garderober skymmer annars)
  var TJ = 0.12;     // väggtjocklek
  var FARG = {
    bed: '#C99A5B', sofa: '#B5654A', table: '#7E9C6E', chair: '#6E8C60', storage: '#5E7C99', television: '#1C2430',
    toilet: '#D9DEE3', sink: '#D9DEE3', bathtub: '#D9DEE3', stove: '#8A939C', oven: '#8A939C', washerdryer: '#D9DEE3',
    refrigerator: '#C9D1D8', fireplace: '#8A5A44', stairs: '#9AA3AB'
  };
  // Möblerna från planritningen (tv/hemstyr.js MOBEL): bredd, djup (m) och höjd.
  var MOBEL_MATT = {
    dubbelsang: [1.55, 2.05, 0.5, 'bed'], sang: [1.05, 1.95, 0.5, 'bed'], soffa: [1.65, 1.9, 0.8, 'sofa'],
    rakSoffa: [2.0, 0.8, 0.8, 'sofa'], fatolj: [0.8, 0.8, 0.8, 'sofa'], matbord: [2.2, 1.2, 0.75, 'table'],
    soffbord: [1.3, 0.9, 0.45, 'table'], tv: [0.12, 1.3, 1.1, 'television'], skrivbord: [1.3, 0.65, 0.75, 'table'],
    byra: [1.0, 0.5, 0.8, 'storage'], balkongbord: [1.3, 0.5, 0.7, 'table']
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

  /** En vägg [x1, y1, x2, y2] med öppningarna som ligger i den: bitar (≤ 0,6 m, för ritordningen) av vägg och glas. */
  function vagg(lador, v, oppn, rum) {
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
      var steg = Math.max(1, Math.ceil((bt.b - bt.a) / 0.6)), len = (bt.b - bt.a) / steg;
      for (var k = 0; k < steg; k++) {
        var s0 = bt.a + k * len, s1 = s0 + len, cx = v[0] + ux * (s0 + s1) / 2, cy = v[1] + uy * (s0 + s1) / 2;
        var p = rektangel(cx, cy, len + 0.01, TJ, Math.atan2(uy, ux) * 180 / Math.PI);
        if (bt.typ === 'w') {
          var sill = Math.max(0.2, Math.min(VH - 0.15, bt.under || 0.9));
          lador.push({p: p, z0: 0, z1: sill, farg: '#D6DEE6', rum: rum, vagg: true});
          lador.push({p: p, z0: sill, z1: VH, farg: 'rgba(110,190,240,0.55)', rum: rum, vagg: true, glas: true});
        } else lador.push({p: p, z0: 0, z1: VH, farg: '#D6DEE6', rum: rum, vagg: true});
      }
    }
  }

  function scen(opt) {
    var M = window.HUS3D_MODELL || {rum: {}}, PX = M.px || 90, golv = [], lador = [], i, j;
    var oppnaM = [], fonsterM = [];
    for (i = 0; opt.oppna && i < opt.oppna.length; i++) { var q = opt.oppna[i]; oppnaM.push(['d', q[0] / PX, q[1] / PX, q[2] / PX, q[3] / PX, 0, 2]); }
    for (i = 0; opt.fonster && i < opt.fonster.length; i++) { var f = opt.fonster[i]; fonsterM.push(['w', f[0] / PX, f[1] / PX, f[2] / PX, f[3] / PX, 0.9, 2.2]); }
    for (i = 0; i < opt.rum.length; i++) {
      var r = opt.rum[i], s = M.rum[r.a], plan = [];
      for (j = 0; j < r.p.length; j += 2) plan.push([r.p[j] / PX, r.p[j + 1] / PX]);
      golv.push({a: r.a, p: s && s.golv ? s.golv : plan, plan: plan, liten: r.liten});
      if (s) {
        for (j = 0; j < s.v.length; j++) vagg(lador, s.v[j], s.o, r.a);
        for (j = 0; j < s.s.length; j++) {
          var t = s.s[j], z1 = Math.min(MAXH, t[6]);
          if (t[0] === 'television') z1 = Math.min(MAXH, Math.max(t[6], 1.0));
          lador.push({p: rektangel(t[1], t[2], t[3], t[4], t[7]), z0: Math.min(t[5], z1 - 0.05), z1: z1, farg: FARG[t[0]] || '#8A939C', rum: r.a});
        }
      } else if (!r.liten) {
        var alla = oppnaM.concat(fonsterM);
        for (j = 0; j < plan.length; j++) {
          var a = plan[j], b = plan[(j + 1) % plan.length];
          vagg(lador, [a[0], a[1], b[0], b[1]], alla, r.a);
        }
        for (j = 0; opt.mobler && j < opt.mobler.length; j++) {
          var mb = opt.mobler[j], mm = MOBEL_MATT[mb.t];
          if (!mm || !inuti([mb.x / PX, mb.y / PX], plan)) continue;
          lador.push({p: rektangel(mb.x / PX, mb.y / PX, mm[0], mm[1], mb.r || 0), z0: mm[3] === 'television' ? 0.5 : 0, z1: mm[2],
            farg: FARG[mm[3]] || '#8A939C', rum: r.a});
        }
      }
    }
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (i = 0; i < golv.length; i++) for (j = 0; j < golv[i].p.length; j++) {
      var g = golv[i].p[j]; x0 = Math.min(x0, g[0]); x1 = Math.max(x1, g[0]); y0 = Math.min(y0, g[1]); y1 = Math.max(y1, g[1]);
    }
    return {golv: golv, lador: lador, c: [(x0 + x1) / 2, (y0 + y1) / 2], r: Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) / 2};
  }

  /** Projektionen: vrid runt mitten (yaw), luta (tilt, radianer från lodrätt), skala så att huset fyller canvasen. */
  function proj(cv, sc, vy) {
    var W = cv.width, H = cv.height, cy = Math.cos(vy.yaw), sy = Math.sin(vy.yaw), ct = Math.cos(vy.tilt), st = Math.sin(vy.tilt);
    function ra(x, y, z) {
      var X = (x - sc.c[0]) * cy - (y - sc.c[1]) * sy, Y = (x - sc.c[0]) * sy + (y - sc.c[1]) * cy;
      return [X, Y * ct - z * st, Y];
    }
    // Skalan: hela huset (golven, och väggarnas överkant) fyller canvasen i den här vinkeln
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

  function rita(cv, sc, vy) {
    var c = cv.getContext('2d'), P = proj(cv, sc, vy), i, j;
    c.clearRect(0, 0, cv.width, cv.height);
    var px = cv.width / 640;   // textstorlek följer canvasen
    // Golven
    var gl = [];
    for (i = 0; i < sc.golv.length; i++) {
      var g = sc.golv[i], pp = [], d = 0;
      for (j = 0; j < g.p.length; j++) { var q = P(g.p[j][0], g.p[j][1], 0); pp.push(q); d += q[2]; }
      gl.push({g: g, pp: pp, d: d / g.p.length});
    }
    gl.sort(function (a, b) { return a.d - b.d; });
    for (i = 0; i < gl.length; i++) {
      var l = (vy.ljus && vy.ljus[gl[i].g.a]) || 0;
      yta(c, gl[i].pp);
      c.fillStyle = l ? 'rgba(255,186,84,' + (0.35 + 0.55 * l).toFixed(2) + ')' : (gl[i].g.liten ? '#16324A' : '#1A2633');
      c.fill();
      c.strokeStyle = 'rgba(214,222,230,0.25)'; c.lineWidth = 1; c.stroke();
    }
    // Väggar och möbler, bakifrån och fram
    var lista = [];
    for (i = 0; i < sc.lador.length; i++) {
      var ld = sc.lador[i], bot = [], top = [], dd = 0;
      for (j = 0; j < 4; j++) { var b0 = P(ld.p[j][0], ld.p[j][1], ld.z0); bot.push(b0); top.push(P(ld.p[j][0], ld.p[j][1], ld.z1)); dd += b0[2]; }
      lista.push({l: ld, bot: bot, top: top, d: dd / 4 + (ld.vagg ? 0.02 : 0)});
    }
    lista.sort(function (a, b) { return a.d - b.d; });
    for (i = 0; i < lista.length; i++) {
      var e = lista[i], f = e.l.farg;
      for (j = 0; j < 4; j++) {
        var k2 = (j + 1) % 4;
        // sidan syns om den vetter mot betraktaren: dess mitt ligger närmare (större Y) än lådans mitt
        if ((e.bot[j][2] + e.bot[k2][2]) / 2 <= e.d - (e.l.vagg ? 0.02 : 0) + 1e-6) continue;
        yta(c, [e.bot[j], e.bot[k2], e.top[k2], e.top[j]]);
        c.fillStyle = e.l.glas ? f : skugga(f, j % 2 ? 0.72 : 0.86);
        c.fill();
      }
      yta(c, e.top);
      c.fillStyle = f; c.fill();
      if (!e.l.glas) { c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 1; c.stroke(); }
    }
    // Valt rum och texterna
    for (i = 0; i < gl.length; i++) {
      var gg = gl[i];
      if (vy.val === gg.g.a) {
        var tp = [];
        for (j = 0; j < gg.g.p.length; j++) tp.push(P(gg.g.p[j][0], gg.g.p[j][1], VH));
        yta(c, tp);
        c.strokeStyle = vy.valFarg || '#FFFFFF'; c.lineWidth = 3 * px; c.setLineDash && c.setLineDash([10 * px, 6 * px]);
        c.stroke();
        c.setLineDash && c.setLineDash([]);
      }
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (i = 0; i < gl.length; i++) {
      var gx = gl[i].g, namn = vy.namn && vy.namn[gx.a];
      if (!namn || gx.liten) continue;
      var mx = 0, my = 0;
      for (j = 0; j < gx.plan.length; j++) { mx += gx.plan[j][0]; my += gx.plan[j][1]; }
      var m = P(mx / gx.plan.length, my / gx.plan.length, VH + 0.3), sub = vy.under && vy.under[gx.a];
      var yt = 0;
      for (j = 0; j < gx.plan.length; j++) { var g1 = gx.plan[j], g2 = gx.plan[(j + 1) % gx.plan.length]; yt += g1[0] * g2[1] - g2[0] * g1[1]; }
      var litet = Math.abs(yt) / 2 < 3;   // WC och små rum: mindre text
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

  function traff(cv, sc, vy, x, y) {
    var P = proj(cv, sc, vy), bast = '', bd = -1e9;
    for (var i = 0; i < sc.golv.length; i++) {
      var g = sc.golv[i], pp = [], d = 0;
      for (var j = 0; j < g.plan.length; j++) { var q = P(g.plan[j][0], g.plan[j][1], 0); pp.push([q[0], q[1]]); d += q[2]; }
      if (inuti([x, y], pp) && d / g.plan.length > bd) { bd = d / g.plan.length; bast = g.a; }
    }
    return bast;
  }

  return {scen: scen, rita: rita, traff: traff};
})();
