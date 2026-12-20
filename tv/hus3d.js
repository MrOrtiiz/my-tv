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
  function lokalaDelar(kat, b, d, H, form) {
    var D = [], i, n;
    // fs: delens form ('rund' = ellips i b × d, 'rundad' = rundade hörn), annars en låda
    function del(x, y, bb, dd, z0, z1, f, fs) { if (bb > 0.01 && dd > 0.01 && z1 > z0) D.push([x, y, bb, dd, z0, z1, f, fs || '']); }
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
      if (form === 'rund') {   // runt eller ovalt bord: en pelare på en fot
        var fot = Math.min(b, d) * 0.5;
        del(0, 0, fot, fot * (d > b ? Math.min(1.6, d / b) : 1), 0, 0.03, F.ben, 'rund');
        del(0, 0, 0.11, 0.11, 0.03, H - skiva, F.ben, 'rund');
        if (Math.max(b, d) / Math.min(b, d) > 1.5) {   // långt ovalt: två pelare
          var lx = b > d ? b * 0.27 : 0, ly = d > b ? d * 0.27 : 0;
          del(-lx, -ly, 0.11, 0.11, 0.03, H - skiva, F.ben, 'rund'); del(lx, ly, 0.11, 0.11, 0.03, H - skiva, F.ben, 'rund');
        }
        del(0, 0, b, d, H - skiva, H, F.bord, 'rund');
      } else {
        ben(form === 'rundad' ? b - 0.06 : b, form === 'rundad' ? d - 0.06 : d, H - skiva, 0.06, F.ben);
        del(0, 0, b, d, H - skiva, H, F.bord, form === 'rundad' ? 'rundad' : '');
      }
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

  /** En form i planen: 'rund' (ellips), 'rundad' (rundade hörn) eller en rektangel. Hörnen i ordning runt om. */
  function formHorn(cx, cy, b, d, yawDeg, form) {
    if (form !== 'rund' && form !== 'rundad') return rektangel(cx, cy, b, d, yawDeg);
    var a = yawDeg * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux, ut = [], i, k;
    function pt(x, y) { ut.push([cx + x * ux + y * vx, cy + x * uy + y * vy]); }
    if (form === 'rund') {
      var N = Math.max(12, Math.min(28, Math.round((b + d) * 9)));
      for (i = 0; i < N; i++) { var t = -Math.PI + 2 * Math.PI * i / N; pt(Math.cos(t) * b / 2, Math.sin(t) * d / 2); }
      return ut;
    }
    var rr = Math.min(0.16, Math.min(b, d) * 0.3), hx = b / 2 - rr, hy = d / 2 - rr, H4 = [[-hx, -hy, Math.PI], [hx, -hy, 1.5 * Math.PI], [hx, hy, 0], [-hx, hy, 0.5 * Math.PI]];
    for (k = 0; k < 4; k++) for (i = 0; i <= 3; i++) { var v = H4[k][2] + Math.PI / 2 * i / 3; pt(H4[k][0] + Math.cos(v) * rr, H4[k][1] + Math.sin(v) * rr); }
    return ut;
  }

  /** En möbel i världen: delar (lådor, eller runda och rundade) med hörn och höjd. */
  function delar(m) {
    var a = m.yaw * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
    var L = lokalaDelar(m.kat, m.b, m.d, Math.max(0.05, m.z1 - m.z0), m.form), ut = [];
    for (var i = 0; i < L.length; i++) {
      var q = L[i], cx = m.c[0] + ux * q[0] + vx * q[1], cy = m.c[1] + uy * q[0] + vy * q[1];
      ut.push({p: formHorn(cx, cy, q[2], q[3], m.yaw, q[7]), z0: m.z0 + q[4], z1: Math.min(MAXH + 0.1, m.z0 + q[5]), farg: q[6], rum: m.rum});
    }
    return ut;
  }

  /** En vägg [x1, y1, x2, y2] med öppningarna som ligger i den: bitar (≤ 0,6 m, för ritordningen) av vägg och glas. */
  function vagg(lador, v, oppn, rum, hela, tj) {
    var TJV = tj || TJ;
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
        var hp = rektangel(hx, hy, bt.b - bt.a + 0.01, TJV, Math.atan2(uy, ux) * 180 / Math.PI);
        var sl = bt.typ === 'w' ? Math.max(0.2, Math.min(VH - 0.15, bt.under || 0.9)) : VH;
        hela.push({p: hp, z0: 0, z1: sl, farg: F.vagg, rum: rum, vagg: true});
        if (bt.typ === 'w') hela.push({p: hp, z0: sl, z1: VH, farg: 'glas', rum: rum, vagg: true, glas: true});
      }
      var steg = Math.max(1, Math.ceil((bt.b - bt.a) / 0.6)), len = (bt.b - bt.a) / steg;
      for (var k = 0; k < steg; k++) {
        var s0 = bt.a + k * len, s1 = s0 + len, cx = v[0] + ux * (s0 + s1) / 2, cy = v[1] + uy * (s0 + s1) / 2;
        var p = rektangel(cx, cy, len + 0.01, TJV, Math.atan2(uy, ux) * 180 / Math.PI);
        if (bt.typ === 'w') {
          var sill = Math.max(0.2, Math.min(VH - 0.15, bt.under || 0.9));
          lador.push({p: p, z0: 0, z1: sill, farg: F.vagg, rum: rum, vagg: true});
          lador.push({p: p, z0: sill, z1: VH, farg: 'rgba(110,190,240,0.55)', rum: rum, vagg: true, glas: true});
        } else lador.push({p: p, z0: 0, z1: VH, farg: F.vagg, rum: rum, vagg: true});
      }
    }
  }

  /**
   * Hela lägenhetens väggar ur planritningen (2026-12-20, Yuri: "allt ser ut som varje rum för sig"): rummens kanter
   * (alla raka, vågräta eller lodräta) läggs på samma linjer, så att två rum delar en vägg. En kant som bara ett rum har
   * är yttervägg (tjockare). Dörrar blir öppningar och fönster glas. Rutor om 5 px, svar i meter.
   */
  function enhetVaggar(rumPx, tomtPx, oppna, fonster, PX) {
    var linjer = {}, i, j, S = 5;
    function cell(key, a, b, falt, v) {
      var L = linjer[key] || (linjer[key] = {});
      for (var t = Math.round(Math.min(a, b) / S); t < Math.round(Math.max(a, b) / S); t++) {
        var c = L[t] || (L[t] = {n: 0, typ: 'v'});
        if (falt === 'n') c.n += v; else c.typ = v;
      }
    }
    function kant(x1, y1, x2, y2, falt, v) {
      if (Math.abs(y1 - y2) < 1) cell('h' + Math.round(y1), x1, x2, falt, v);
      else if (Math.abs(x1 - x2) < 1) cell('v' + Math.round(x1), y1, y2, falt, v);
    }
    for (i = 0; i < rumPx.length; i++) {
      var p = rumPx[i];
      for (j = 0; j < p.length; j += 2) kant(p[j], p[j + 1], p[(j + 2) % p.length], p[(j + 3) % p.length], 'n', 1);
    }
    for (i = 0; i < tomtPx.length; i++) {
      var t = tomtPx[i];
      kant(t[0], t[1], t[2], t[1], 'n', 2); kant(t[2], t[1], t[2], t[3], 'n', 2); kant(t[0], t[3], t[2], t[3], 'n', 2); kant(t[0], t[1], t[0], t[3], 'n', 2);
    }
    for (i = 0; i < fonster.length; i++) kant(fonster[i][0], fonster[i][1], fonster[i][2], fonster[i][3], 'typ', 'w');
    for (i = 0; i < oppna.length; i++) kant(oppna[i][0], oppna[i][1], oppna[i][2], oppna[i][3], 'typ', 'd');
    var ut = [];
    for (var key in linjer) {
      if (!linjer.hasOwnProperty(key)) continue;
      var L = linjer[key], h = key.charAt(0) === 'h', k = +key.slice(1), ts = [];
      for (var tt in L) if (L.hasOwnProperty(tt)) ts.push(+tt);
      ts.sort(function (a, b) { return a - b; });
      var start = null, prev = null, sig = '';
      for (var n = 0; n <= ts.length; n++) {
        var c = n < ts.length ? L[ts[n]] : null, cs = c ? (c.n > 1 ? 'i' : 'y') + c.typ : '';
        if (start !== null && (n === ts.length || ts[n] !== prev + 1 || cs !== sig)) {
          var a0 = start * S / PX, a1 = (prev + 1) * S / PX, kk = k / PX;
          ut.push({p: h ? [a0, kk, a1, kk] : [kk, a0, kk, a1], typ: sig.charAt(1), yttre: sig.charAt(0) === 'y'});
          start = null;
        }
        if (c && start === null) { start = ts[n]; sig = cs; }
        prev = c ? ts[n] : prev;
      }
    }
    return ut;
  }

  function par(p) { var ut = []; for (var i = 0; i < p.length; i += 2) ut.push([p[i], p[i + 1]]); return ut; }
  /** Planritningens väggar (rektanglar) och fönster: lådor, uppdelade i bitar om högst 0,6 m för canvas-vyns ritordning. */
  function planVaggar(PL, lador, hela) {
    function lada(lista, x0, y0, x1, y1, z0, z1, glas, delad) {
      var w = x1 - x0, h = y1 - y0, n = delad ? Math.max(1, Math.ceil(Math.max(w, h) / 0.6)) : 1;
      for (var k = 0; k < n; k++) {
        var a0 = w >= h ? x0 + w * k / n : x0, a1 = w >= h ? x0 + w * (k + 1) / n : x1;
        var b0 = w >= h ? y0 : y0 + h * k / n, b1 = w >= h ? y1 : y0 + h * (k + 1) / n;
        // första kanten längs väggen: canvas-vyn drar bara långsidornas linjer, så att bitarna inte syns som skarvar
        var pp = w >= h ? [[a0, b0], [a1, b0], [a1, b1], [a0, b1]] : [[a0, b0], [a0, b1], [a1, b1], [a1, b0]];
        lista.push({p: pp, z0: z0, z1: z1, farg: glas ? 'glas' : F.vagg, vagg: true, glas: glas});
      }
    }
    var i, v;
    for (i = 0; i < PL.vaggar.length; i++) {
      v = PL.vaggar[i];
      lada(lador, v[0], v[1], v[2], v[3], 0, VH, false, true);
      lada(hela, v[0], v[1], v[2], v[3], 0, VH, false, false);
    }
    for (i = 0; i < PL.fonster.length; i++) {
      v = PL.fonster[i];
      var x0 = Math.min(v[0], v[2]), x1 = Math.max(v[0], v[2]), y0 = Math.min(v[1], v[3]), y1 = Math.max(v[1], v[3]), sill = 0.75;
      lada(lador, x0, y0, x1, y1, 0, sill, false, true); lada(hela, x0, y0, x1, y1, 0, sill, false, false);
      lada(lador, x0, y0, x1, y1, sill, VH, true, true); lada(hela, x0, y0, x1, y1, sill, VH, true, false);
    }
  }

  function scen(opt) {
    var M = window.HUS3D_MODELL || {rum: {}}, PX = M.px || 90, golv = [], lador = [], hela = [], mobler = [], i, j;
    var oppnaM = [], fonsterM = [];
    for (i = 0; opt.oppna && i < opt.oppna.length; i++) { var q = opt.oppna[i]; oppnaM.push(['d', q[0] / PX, q[1] / PX, q[2] / PX, q[3] / PX, 0, 2]); }
    for (i = 0; opt.fonster && i < opt.fonster.length; i++) { var f = opt.fonster[i]; fonsterM.push(['w', f[0] / PX, f[1] / PX, f[2] / PX, f[3] / PX, 0.9, 2.2]); }
    var andra = opt.andra || {};   // flyttade, vridna eller borttagna möbler: {nyckel: {x, y, r, bort}}
    var PL = M.plan;   // den riktiga planritningen
    if (PL && opt.plan && opt.plan.vaggar) PL = {vaggar: opt.plan.vaggar, fonster: opt.plan.fonster || PL.fonster, rum: PL.rum, tomt: PL.tomt};   // rättad i husportalen (tools/hus3d/plan.py): väggar, fönster och rum i meter
    if (PL) {
      planVaggar(PL, lador, hela);
      for (i = 0; PL.tomt && i < PL.tomt.length; i++) golv.push({a: '', p: par(PL.tomt[i]), plan: [], tomt: true});
    }
    // Väggarna: hela lägenheten ur planritningen (gemensamma väggar)
    var rumPx = [];
    for (i = 0; i < opt.rum.length; i++) rumPx.push(opt.rum[i].p);
    var seg = PL ? [] : enhetVaggar(rumPx, opt.tomt || [], opt.oppna || [], opt.fonster || [], PX);
    for (i = 0; i < seg.length; i++) {
      var sg = seg[i];
      if (sg.typ === 'd') continue;
      vagg(lador, sg.p, sg.typ === 'w' ? [['w', sg.p[0], sg.p[1], sg.p[2], sg.p[3], 0.85, 2.2]] : [], '', hela, sg.yttre ? 0.2 : 0.1);
    }
    for (i = 0; !PL && opt.tomt && i < opt.tomt.length; i++) {   // garderoberna: golv utan rum
      var tq = opt.tomt[i];
      golv.push({a: '', p: [[tq[0] / PX, tq[1] / PX], [tq[2] / PX, tq[1] / PX], [tq[2] / PX, tq[3] / PX], [tq[0] / PX, tq[3] / PX]], plan: [], tomt: true});
    }
    for (i = 0; i < opt.rum.length; i++) {
      var r = opt.rum[i], s = M.rum[r.a], plan = [], px0 = 1e9, px1 = -1e9, py0 = 1e9, py1 = -1e9;
      var rp = PL && PL.rum && PL.rum[r.a], f0 = rp ? 1 : PX;
      if (!rp) rp = r.p;
      for (j = 0; j < rp.length; j += 2) {
        plan.push([rp[j] / f0, rp[j + 1] / f0]);
        px0 = Math.min(px0, rp[j] / f0); px1 = Math.max(px1, rp[j] / f0); py0 = Math.min(py0, rp[j + 1] / f0); py1 = Math.max(py1, rp[j + 1] / f0);
      }
      golv.push({a: r.a, p: plan, plan: plan, liten: r.liten});
      if (s) {
        // skanningens möbler flyttas in i planritningens rum (skanningens väggar → rummets kanter)
        var sx0 = 1e9, sx1 = -1e9, sy0 = 1e9, sy1 = -1e9;
        for (j = 0; j < s.v.length; j++) {
          sx0 = Math.min(sx0, s.v[j][0], s.v[j][2]); sx1 = Math.max(sx1, s.v[j][0], s.v[j][2]);
          sy0 = Math.min(sy0, s.v[j][1], s.v[j][3]); sy1 = Math.max(sy1, s.v[j][1], s.v[j][3]);
        }
        var kx = (px1 - px0) / Math.max(0.5, sx1 - sx0), ky = (py1 - py0) / Math.max(0.5, sy1 - sy0);
        if (!s.v.length) { sx0 = px0; sy0 = py0; kx = ky = 1; }   // tillagt för hand: redan på ritningen
        for (j = 0; j < s.s.length; j++) {
          var t = s.s[j], z1 = t[6];
          if (t[0] === 'television') z1 = Math.max(t[6], 1.0);
          var mx = px0 + (t[1] - sx0) * kx, my = py0 + (t[2] - sy0) * ky, nyc = r.a + ':' + j, an = andra[nyc];
          if (an && an.bort) continue;
          var bb = an && an.b ? +an.b : t[3], dd = an && an.d ? +an.d : t[4], hh = an && an.h ? +an.h : z1;
          mobler.push({kat: (an && an.kat) || t[0], c: an && an.x !== undefined ? [an.x, an.y] : [mx, my], b: bb, d: dd,
            yaw: an && an.r !== undefined ? an.r : t[7], z0: Math.min(t[5], hh - 0.05), z1: Math.min(MAXH, hh), rum: r.a, nyckel: nyc,
            form: (an && an.form) || ''});
        }
      } else if (!r.liten) {
        for (j = 0; opt.mobler && j < opt.mobler.length; j++) {
          var mb = opt.mobler[j], mm = MOBEL_MATT[mb.t];
          var mbx = mb.m ? mb.x : mb.x / PX, mby = mb.m ? mb.y : mb.y / PX;   // m: redan i meter (den nya ritningen)
          if (!mm || !inuti([mbx, mby], plan)) continue;
          mobler.push({kat: mm[3] === 'hornsoffa' ? 'sofa' : mm[3], c: [mbx, mby], b: mm[0], d: mm[1], yaw: mb.r || 0,
            z0: mm[3] === 'television' ? 0.5 : 0, z1: mm[3] === 'television' ? 1.15 : mm[2], rum: r.a});
        }
      }
    }
    // Tillagda möbler (Flytta möbler → Lägg till): [{t, x, y, r}] i meter, typer som MOBEL_MATT
    for (i = 0; opt.extra && i < opt.extra.length; i++) {
      var ex = opt.extra[i], em = MOBEL_MATT[ex.t] || (ex.kat ? [ex.b || 1, ex.d || 1, ex.h || 0.8, ex.kat] : null), en = 'x' + i, ea = andra[en];
      if (!em || (ea && ea.bort)) continue;
      if (ex.b) em = [+ex.b, +(ex.d || em[1]), +(ex.h || em[2]), ex.kat || em[3]];
      var erum = '';
      for (j = 0; j < golv.length; j++) if (golv[j].plan.length && inuti([ex.x, ex.y], golv[j].plan)) erum = golv[j].a;
      mobler.push({kat: em[3] === 'hornsoffa' ? 'sofa' : em[3], c: [ex.x, ex.y], b: em[0], d: em[1], yaw: ex.r || 0,
        z0: em[3] === 'television' ? 0.5 : 0, z1: em[3] === 'television' ? 1.15 : em[2], rum: erum, nyckel: en, typ: ex.t, form: ex.form || ''});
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

  /**
   * Utseendet (vy.stil, 2026-12-20: fem förslag att välja mellan). Fält: bg (bakgrund), golv (golvets grund),
   * rumAlfa (rummens färg på golvet, vy.farg), golvKant, rumKant (kant i rummets färg), tomt (garderobernas golv),
   * vagg (väggens ovansida), vaggSida ([två ljusheter] eller en färg), vaggKant, vaggH (väggens höjd), glas,
   * mobel ('real', 'mono', 'kontur' eller 'ingen'), monoFarg, monoKant, lampa (färgen på lampan över tända rum).
   */
  var STIL0 = {golv: '#1A2633', rumAlfa: 0.38, golvKant: 'rgba(214,222,230,0.25)', tomt: '#121A23', vagg: '#D6DEE6',
    vaggSida: [0.84, 0.7], vaggKant: 'rgba(0,0,0,0.16)', glas: 'rgba(110,190,240,0.55)', mobel: 'real'};
  function rita(cv, sc, vy) {
    var c = cv.getContext('2d'), P = proj(cv, sc, vy), i, j, st = {}, k0;
    for (k0 in STIL0) if (STIL0.hasOwnProperty(k0)) st[k0] = STIL0[k0];
    if (vy.stil) for (k0 in vy.stil) if (vy.stil.hasOwnProperty(k0)) st[k0] = vy.stil[k0];
    if (vy.stil && vy.stil.tre && vy.tilt > 0.1) for (k0 in vy.stil.tre) if (vy.stil.tre.hasOwnProperty(k0)) st[k0] = vy.stil.tre[k0];   // 3D-varianten
    var hk = st.vaggH ? st.vaggH / VH : 1;
    c.clearRect(0, 0, cv.width, cv.height);
    if (st.bg) { c.fillStyle = st.bg; c.fillRect(0, 0, cv.width, cv.height); }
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
      var gi = gl[i].g, l = (vy.ljus && vy.ljus[gi.a]) || 0, fg = vy.farg && vy.farg[gi.a];
      yta(c, gl[i].pp);
      c.fillStyle = gi.tomt ? st.tomt : st.golv; c.fill();
      if (fg && st.rumAlfa) { c.fillStyle = rgba(fg, l ? Math.min(1, st.rumAlfa + 0.3 + 0.25 * l).toFixed(2) : st.rumAlfa); c.fill(); }
      else if (l) { c.fillStyle = 'rgba(255,186,84,' + (0.35 + 0.55 * l).toFixed(2) + ')'; c.fill(); }
      if (st.rumKant && fg) { c.strokeStyle = rgba(fg, 0.95); c.lineWidth = 3 * px; c.stroke(); }
      else if (st.golvKant) { c.strokeStyle = st.golvKant; c.lineWidth = 1; c.stroke(); }
    }
    // Väggar och möbler, bakifrån och fram: varje möbel som en grupp (dess delar nerifrån och upp, bakifrån och fram)
    var grupper = [];
    function grupp(lador, vaggBit) {
      var gd = 0, n = 0, dl = [];
      for (var a = 0; a < lador.length; a++) {
        var ld = lador[a], z0 = vaggBit ? ld.z0 * hk : ld.z0, z1 = vaggBit ? ld.z1 * hk : ld.z1, bot = [], top = [], dd = 0, nh = ld.p.length;
        for (var b = 0; b < nh; b++) { var b0 = P(ld.p[b][0], ld.p[b][1], z0); bot.push(b0); top.push(P(ld.p[b][0], ld.p[b][1], z1)); dd += b0[2]; }
        dl.push({l: ld, bot: bot, top: top, d: dd / nh, vagg: vaggBit});
        gd += dd / nh; n++;
      }
      dl.sort(function (p, q) { return (p.l.z0 - q.l.z0) || (p.d - q.d); });
      grupper.push({delar: dl, d: gd / Math.max(1, n) + (vaggBit ? 0.02 : 0)});
    }
    for (i = 0; i < sc.lador.length; i++) grupp([sc.lador[i]], true);
    if (st.mobel !== 'ingen') for (i = 0; i < sc.mobler.length; i++) grupp(delar(sc.mobler[i]), false);
    grupper.sort(function (a, b) { return a.d - b.d; });
    for (i = 0; i < grupper.length; i++) {
      var G = grupper[i].delar;
      for (var k = 0; k < G.length; k++) {
        var e = G[k], glas = e.l.glas, f;
        if (e.vagg) f = glas ? st.glas : st.vagg;
        else if (st.mobel === 'mono' || st.mobel === 'kontur') f = st.monoFarg || '#C9D1D9';
        else f = e.l.farg;
        var nh2 = e.bot.length;
        for (j = 0; j < nh2; j++) {
          var k2 = (j + 1) % nh2;
          if ((e.bot[j][2] + e.bot[k2][2]) / 2 <= e.d + 1e-6) continue;   // sidan vetter bort
          yta(c, [e.bot[j], e.bot[k2], e.top[k2], e.top[j]]);
          if (glas) c.fillStyle = f;
          else if (e.vagg && typeof st.vaggSida === 'string') c.fillStyle = st.vaggSida;
          else if (nh2 > 4) {   // runda: skuggan efter sidans riktning på skärmen
            var sx = e.bot[k2][0] - e.bot[j][0], sy = e.bot[k2][1] - e.bot[j][1], sl = Math.sqrt(sx * sx + sy * sy) || 1;
            c.fillStyle = skugga(f, 0.7 + 0.14 * Math.abs(sx / sl));
            if (!(st.mobel === 'kontur' && !e.vagg)) { c.strokeStyle = c.fillStyle; c.lineWidth = 1; c.stroke(); }   // inga glipor mellan bitarna
          }
          else c.fillStyle = skugga(f, e.vagg ? st.vaggSida[j % 2] : (j % 2 ? 0.7 : 0.84));
          if (st.mobel === 'kontur' && !e.vagg) { c.strokeStyle = st.monoKant || f; c.lineWidth = 1.5 * px; c.stroke(); }
          else c.fill();
        }
        yta(c, e.top);
        if (st.mobel === 'kontur' && !e.vagg) { c.strokeStyle = st.monoKant || f; c.lineWidth = 1.5 * px; c.stroke(); continue; }
        c.fillStyle = f; c.fill();
        var kant = e.vagg ? st.vaggKant : 'rgba(0,0,0,0.16)';
        if (!glas && kant && e.vagg) {   // väggen: bara långsidorna, så att bitarna inte syns som skarvar
          c.beginPath(); c.moveTo(e.top[0][0], e.top[0][1]); c.lineTo(e.top[1][0], e.top[1][1]);
          c.moveTo(e.top[2][0], e.top[2][1]); c.lineTo(e.top[3][0], e.top[3][1]);
          c.strokeStyle = kant; c.lineWidth = 1.2 * px; c.stroke();
        } else if (!glas && kant) { c.strokeStyle = kant; c.lineWidth = 1; c.stroke(); }
      }
    }
    // Valt rum och texterna
    for (i = 0; i < gl.length; i++) {
      var gg = gl[i];
      if (vy.val && vy.val === gg.g.a) {
        var tp = [];
        for (j = 0; j < gg.g.p.length; j++) tp.push(P(gg.g.p[j][0], gg.g.p[j][1], VH * hk));
        yta(c, tp);
        c.strokeStyle = vy.valFarg || '#FFFFFF'; c.lineWidth = 3 * px; if (c.setLineDash) c.setLineDash([10 * px, 6 * px]);
        c.stroke();
        if (c.setLineDash) c.setLineDash([]);
      }
    }
    if (vy.markera) for (i = 0; i < sc.mobler.length; i++) {   // vald möbel (Flytta möbler)
      var mm = sc.mobler[i];
      if (mm.nyckel !== vy.markera) continue;
      var rk = rektangel(mm.c[0], mm.c[1], mm.b + 0.1, mm.d + 0.1, mm.yaw), rp = [];
      for (j = 0; j < 4; j++) rp.push(P(rk[j][0], rk[j][1], 0.02));
      yta(c, rp); c.strokeStyle = '#FFFFFF'; c.lineWidth = 3 * px; c.stroke();
    }
    if (vy.namn) etiketter(c, sc, vy, P, px);
    lampor(c, sc, vy, P, px);
  }
  /** Möbeln under punkten (överst först), eller -1. */
  function traffMobel(cv, sc, vy, x, y) {
    var P = proj(cv, sc, vy);
    for (var i = sc.mobler.length - 1; i >= 0; i--) {
      var m = sc.mobler[i], rk = rektangel(m.c[0], m.c[1], Math.max(m.b, 0.35), Math.max(m.d, 0.35), m.yaw), pp = [];
      for (var j = 0; j < 4; j++) { var q = P(rk[j][0], rk[j][1], 0); pp.push([q[0], q[1]]); }
      if (inuti([x, y], pp)) return i;
    }
    return -1;
  }
  /** Bildpunkt → planens meter, för vyn ovanifrån (tilt nära 0). */
  function tillPlan(cv, sc, vy, x, y) {
    var P = proj(cv, sc, vy), o = P(0, 0, 0), ex = P(1, 0, 0), ey = P(0, 1, 0);
    var a = ex[0] - o[0], b = ey[0] - o[0], cc = ex[1] - o[1], d = ey[1] - o[1], det = a * d - b * cc || 1e-9;
    var dx = x - o[0], dy = y - o[1];
    return [(d * dx - b * dy) / det, (-cc * dx + a * dy) / det];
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

  return {scen: scen, delar: delar, formHorn: formHorn, rita: rita, traff: traff, traffMobel: traffMobel, tillPlan: tillPlan, MOBEL_MATT: MOBEL_MATT, etiketter: etiketter, lampor: lampor, centroid: centroid, inuti: inuti, VH: VH};
})();
