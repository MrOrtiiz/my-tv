/*
 * O.R.T.I. Hem, stilen "Ljus 3D" (2026-12-29, Yuri valde förslag 11 av 15: "vi börjar med A"). Laddas av hemstyr.js
 * första gången stilen är vald (Anpassa → Utseende → Stil), och ligger som ett lager ovanpå rutorna. ES5.
 *
 *   hemmet    Lägenheten i 3D (färdigritade bilder i tv/hem3d/, gjorda ur tv/hus3d-modell.js). Ett tryck på ett rum
 *             tänder eller släcker dess lampor. Ljust eller mörkt läge väljs i Anpassa (eller sol/måne-knappen); Automatiskt följer solen (sun.sun). Varje rums
 *             ljus är en egen bild som läggs på grundbilden i en canvas, så starkt som lamporna lyser; canvasen ritas
 *             bara om när något ändrats, så inget rör sig i vardagsläget.
 *   vädret    Ett tryck på väderrutan (Yuri: "med en bild som matchar vädret och den ska animeras"): foto efter vädret
 *             (sol, halvklart, moln, dimma, regn, åska, snö, stjärnklart) med regn, snö, blixtar, dimma eller stjärnor
 *             som rör sig. Bara transform och opacity, och bara medan sidan är öppen.
 *   hologram  När man pratar med O.R.T.I. (Hej ORTI, eller ett tryck på ugglan) reser sig ugglan som ett hologram, med
 *             samtalet bredvid. Stängs av sig självt en stund efter svaret.
 *
 * Hem3D.rita(H), stang(), holo(på), sagt(vem, text), lage(läge). H = funktionerna från hemstyr.js (hem3dApi).
 * Foton och upphov: tv/hem3d/BILDER.md.
 */
var Hem3D = (function () {
  'use strict';
  var BAS = (function () {
    try { var s = document.currentScript && document.currentScript.src; return s ? s.replace(/[^\/]*$/, '') + 'hem3d/' : 'hem3d/'; } catch (e) { return 'hem3d/'; }
  })();
  var W = 1380, H0 = 1136;   // lägenhetsbildens storlek
  /* rummen i bilden: p = golvets hörn, c = mitten, l = ljusbildens plats [x, y, bredd, höjd] (tools/hem3d/lager.py) */
  var PLAN = {/*PLAN*/
    balkong: {p: [736, 102, 924, 215, 836, 300, 648, 188], c: [786, 201], l: [498, 36, 441, 339], n: [623, 34, 326, 287]},
    matsal: {p: [634, 201, 843, 325, 706, 458, 498, 334], c: [670, 330], l: [492, 42, 536, 437], n: [473, 133, 395, 346]},
    huvudsovrum: {p: [489, 343, 692, 464, 619, 536, 559, 551, 383, 447], c: [539, 450], l: [354, 282, 345, 434], n: [358, 275, 359, 294]},
    kok: {p: [884, 285, 1022, 367, 761, 622, 623, 540], c: [832, 433], l: [600, 226, 527, 408], n: [598, 217, 449, 425]},
    bad: {p: [1031, 371, 1144, 438, 1031, 548, 919, 481], c: [1031, 460], l: [666, 280, 481, 215], n: [894, 303, 275, 266]},
    hallen: {p: [623, 540, 761, 622, 725, 657, 726, 658, 672, 711, 774, 772, 824, 723, 853, 741, 738, 853, 467, 692, 533, 628, 528, 625, 576, 578, 549, 561, 559, 551, 619, 536], c: [572, 679], l: [212, 286, 669, 559], n: [443, 470, 435, 403]},
    entre: {p: [756, 628, 801, 655, 772, 684, 727, 657], c: [764, 656], l: [514, 438, 516, 221], n: [702, 560, 124, 144]},
    wc: {p: [729, 671, 820, 724, 775, 768, 684, 715], c: [752, 720], l: [652, 614, 167, 210], n: [659, 602, 186, 187]},
    badrum: {p: [852, 751, 941, 804, 860, 883, 771, 830], c: [856, 817], l: [440, 668, 505, 166], n: [746, 682, 220, 222]},
    vardagsrum: {p: [351, 444, 549, 561, 576, 578, 438, 713, 213, 579], c: [389, 589], l: [70, 340, 641, 396], n: [188, 375, 413, 358]},
    jewel: {p: [205, 587, 362, 680, 228, 811, 71, 717], c: [216, 699], l: [66, 524, 377, 273], n: [46, 518, 341, 314]},
    sovrum: {p: [466, 701, 635, 802, 475, 958, 306, 857], c: [470, 830], l: [302, 488, 464, 422], n: [281, 633, 379, 346]},
    kimmi: {p: [645, 808, 826, 916, 666, 1072, 485, 964], c: [655, 940], l: [480, 618, 375, 398], n: [460, 740, 391, 353]},
    tv: {p: [0, 0], c: [0, 0], l: [216, 410, 339, 234]}};
  var PLUPP = {vardagsrum: [-70, -120], kok: [40, -110], matsal: [-40, -90], huvudsovrum: [-60, -90], hallen: [40, 60], sovrum: [-20, 70],
    kimmi: [60, 40], jewel: [-60, 60], bad: [60, -60], badrum: [70, -40], wc: [50, -60], entre: [40, -50], balkong: [30, -80]};
  var H = null, n = {}, bilder = {}, sist = {}, lage = '', natt = null, vald = '', drar = false, tid = 0;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function knapp(cls, text, fn, namn) {
    var b = el('div', cls, text);
    b.setAttribute('role', 'button');
    if (namn) b.setAttribute('aria-label', namn);
    b.onclick = function (e) { if (e) e.stopPropagation(); fn(e); };
    return b;
  }
  function ikon(k, cls) { var s = el('span', 'h3-ic' + (cls ? ' ' + cls : '')); s.innerHTML = H.svg(k); return s; }
  function tom(e) { while (e.firstChild) e.removeChild(e.firstChild); }
  function txt(e, t) { if (e.textContent !== t) e.textContent = t; }
  function grad(v, d) { return (d ? v.toFixed(d).replace('.', ',') : String(Math.round(v))).replace('-', '−').replace(/^−0$/, '0') + '°'; }
  function tva(x) { return (x < 10 ? '0' : '') + x; }
  function bild(namn, klar) {
    var b = bilder[namn];
    if (!b) {
      b = bilder[namn] = new Image();
      b._v = [];
      b.onload = function () { b._ok = true; var v = b._v; b._v = []; for (var i = 0; i < v.length; i++) v[i](); };
      b.onerror = function () { delete bilder[namn]; };   // provas igen nästa gång
      b.src = BAS + namn;
    }
    if (b._ok) klar(); else b._v.push(klar);
    return b;
  }
  var DAGAR = ['Söndag', 'Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag'];
  var MAN = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];

  // MARK: - Hemmet

  function bygg(root) {
    n.lager = el('div', 'h3');
    n.yta = el('div', 'h3-yta');   // 1920 × 1200, skalas ner på en lägre skärm (webbens Paddan-flik)
    n.lager.appendChild(n.yta);
    n.yta.appendChild(el('div', 'h3-nattbg'));

    n.hus = el('div', 'h3-hus');
    n.dukar = [];
    for (var i = 0; i < 2; i++) {
      var c = el('canvas', 'h3-duk');
      c.width = W; c.height = H0;
      n.hus.appendChild(c);
      n.dukar.push(c);
    }
    n.nara = el('canvas', 'h3-nara');   // det förstorade rummet, i dubbel upplösning
    n.hus.appendChild(n.nara);
    n.fram = 0;
    n.hus.onclick = function (e) {
      var r = n.hus.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H0 / r.height, a = traff(x, y);
      if (!a || vy === 'rum') return;
      if (vy) tryckRum(a); else visaRum(a);   // på Ljus-sidan tänder och släcker trycket, på hemmet förstoras rummet
    };
    n.pluppar = el('div', 'h3-pluppar');
    n.hus.appendChild(n.pluppar);
    n.yta.appendChild(n.hus);

    var top = el('div', 'h3-hej');
    n.datum = el('div', 'h3-datum');
    n.halsn = el('div', 'h3-halsning');
    top.appendChild(n.datum);
    top.appendChild(n.halsn);
    n.yta.appendChild(top);
    n.klocka = el('div', 'h3-klocka');
    n.yta.appendChild(n.klocka);
    n.lage = knapp('h3-lage h3-glas', '', function () { H.bytLage(); }, 'Byt mellan ljust och mörkt');
    n.lage.appendChild(ikon('sun', 'sol')); n.lage.appendChild(ikon('moon', 'mane'));
    n.yta.appendChild(n.lage);
    n.batt = el('div', 'h3-batt');
    n.yta.appendChild(n.batt);

    n.rad = el('div', 'h3-rad h3-glas');
    n.yta.appendChild(n.rad);
    n.vader = knapp('h3-kort h3-glas h3-vader', '', oppnaVader, 'Visa vädret');
    n.yta.appendChild(n.vader);
    n.inne = el('div', 'h3-kort h3-glas h3-inne');
    n.yta.appendChild(n.inne);

    n.rum = el('div', 'h3-kort h3-glas h3-rum');
    var rh = el('div', 'h3-rub');
    rh.appendChild(el('span', '', 'Rum'));
    n.allarum = knapp('h3-lank', '', function () { H.oppna('huset'); });
    rh.appendChild(n.allarum);
    n.rum.appendChild(rh);
    n.rumlista = el('div', 'h3-rumlista');
    n.rum.appendChild(n.rumlista);
    n.yta.appendChild(n.rum);

    n.ljus = el('div', 'h3-kort h3-glas h3-ljus');
    var lh = el('div', 'h3-rub');
    n.ljusnamn = el('span', '');
    n.ljuspct = el('span', 'h3-pct');
    lh.appendChild(n.ljusnamn);
    lh.appendChild(n.ljuspct);
    n.ljus.appendChild(lh);
    n.stapel = el('div', 'h3-stapel');
    n.stapel.setAttribute('role', 'slider');
    n.stapel.setAttribute('aria-label', 'Ljusstyrka');
    n.fyll = el('div', 'h3-fyll');
    n.stapel.appendChild(n.fyll);
    n.ljus.appendChild(n.stapel);
    drabar(n.stapel);
    n.scener = el('div', 'h3-scener');
    n.ljus.appendChild(n.scener);
    n.yta.appendChild(n.ljus);

    n.media = el('div', 'h3-kort h3-glas h3-media');
    n.yta.appendChild(n.media);
    n.botten = el('div', 'h3-botten');
    n.nasta = knapp('h3-pill h3-glas', '', function () { H.oppna('kalender'); }, 'Öppna kalendern');
    n.slack = knapp('h3-pill h3-glas', '', slackAllt);
    n.botten.appendChild(n.nasta);
    n.botten.appendChild(n.slack);
    n.yta.appendChild(n.botten);
    n.vy = el('div', 's3-vy');
    n.yta.appendChild(n.vy);
    root.appendChild(n.lager);
    window.addEventListener('resize', skala);
  }
  function skala() {
    if (!n.lager || !n.lager.parentNode) return;
    var h = n.lager.parentNode.clientHeight || 1200, k = Math.min(1, h / 1200), t = k < 0.999 ? 'scale(' + k.toFixed(4) + ')' : '';
    var y = [n.yta, vad.yta, hol.yta];
    for (var i = 0; i < y.length; i++) if (y[i]) y[i].style.transform = t;
  }

  /** Vilket rum en punkt i bilden hör till (punkt i polygon). */
  function traff(x, y) {
    for (var a in PLAN) if (PLAN.hasOwnProperty(a)) {
      var p = PLAN[a].p, inne = false;
      for (var i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        if ((p[i + 1] > y) !== (p[j + 1] > y) && x < (p[j] - p[i]) * (y - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) inne = !inne;
      }
      if (inne) return a;
    }
    return '';
  }
  function lampor(a) { return (H.saker(a).belysning || []).filter(function (s) { return s.state !== 'unavailable'; }); }
  function ids(l) { return l.map(function (s) { return s.entity_id; }); }
  function rumNamn(a) { for (var i = 0; i < H.RUM.length; i++) if (H.RUM[i].a === a) return H.rumNamn(H.RUM[i]); return a; }
  function tryckRum(a) {
    H.ny();
    var l = lampor(a);
    if (!l.length) { H.husRum(a); return; }
    vald = a;
    H.call('light', H.rumLjus(a).n ? 'turn_off' : 'turn_on', {entity_id: ids(l)});
    rita(H);   // det valda rummet; ljuset följer när lamporna svarat
  }
  function slackAllt() {
    var all = H.all(), l = [];
    for (var i = 0; i < all.length; i++) if (/^light\./.test(all[i].entity_id) && all[i].state === 'on' && H.allowed(all[i])) l.push(all[i].entity_id);
    if (l.length) H.call('light', 'turn_off', {entity_id: l});
  }
  /** Lägenheten: grundbilden (dag eller kväll) och de tända rummens ljus ovanpå, på den dolda duken som sedan tonas fram. */
  function tanda() {
    var ljus = [], a, tv = '';
    for (a in PLAN) if (PLAN.hasOwnProperty(a)) {
      if (a === 'tv') continue;
      var l = H.rumLjus(a);
      if (l.n) ljus.push([a, Math.round((0.35 + 0.65 * l.max) * 20) / 20]);
    }
    var m = H.saker('vardagsrum').media || [];
    for (var i = 0; i < m.length; i++) if (H.kind(m[i]) === 'tv' && H.isOn(m[i])) tv = 1;
    if (tv && PLAN.tv) ljus.push(['tv', 1]);
    return ljus;
  }
  /** Grundbilden och ljuset ovanpå. ruta = [x, y, b, h] på duken, z = skala, x0/y0 = dukens hörn i lägenhetsbilden. */
  function laggLjus(g, grund, ljus, ruta, z, x0, y0) {
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, ruta[2], ruta[3]);
    g.drawImage(bilder[grund], 0, 0, ruta[2], ruta[3]);
    g.globalCompositeOperation = 'lighter';   // ljus läggs ihop, som riktiga lampor
    for (var k = 0; k < ljus.length; k++) {
      var b = PLAN[ljus[k][0]].l;
      g.globalAlpha = ljus[k][1] * (lage === 'natt' ? 1 : 0.42);
      g.drawImage(bilder['l-' + ljus[k][0] + '.webp'], (b[0] - x0) * z, (b[1] - y0) * z, b[2] * z, b[3] * z);
    }
    // 'lighter' får inte lysa upp det genomskinliga runt huset
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(bilder[grund], 0, 0, ruta[2], ruta[3]);
  }
  function ritaHus() {
    var ljus = tanda(), i;
    var nyckel = lage + JSON.stringify(ljus);
    if (nyckel === sist.hus) return;
    sist.hus = nyckel;
    var behov = [lage === 'natt' ? 'kvall.webp' : 'dag.webp'], kvar;
    for (i = 0; i < ljus.length; i++) behov.push('l-' + ljus[i][0] + '.webp');
    kvar = behov.length;
    function klar() {
      if (--kvar > 0 || sist.hus !== nyckel) return;
      var bak = n.dukar[1 - n.fram], fram = n.dukar[n.fram], g = bak.getContext('2d');
      laggLjus(g, behov[0], ljus, [0, 0, W, H0], 1, 0, 0);
      n.fram = 1 - n.fram;
      bak.className = 'h3-duk fram';
      fram.className = 'h3-duk';
    }
    for (i = 0; i < behov.length; i++) bild(behov[i], klar);
  }

  /** Temperaturen per rum: temperatursensorerna i rummets område, utan kyl, frys och ute. */
  function temperaturer() {
    var all = H.all(), ut = [], per = {};
    for (var i = 0; i < all.length; i++) {
      var s = all[i], at = s.attributes || {}, v = parseFloat(s.state);
      if (!/^sensor\./.test(s.entity_id) || at.device_class !== 'temperature' || isNaN(v) || v < 12 || v > 35) continue;
      if (/batter|processor|cpu|chip|device_temp|enhet|kyl|frys|fridge|freez|ute|outdoor|outside/i.test(s.entity_id + ' ' + (at.friendly_name || ''))) continue;
      var a = H.omrade(s.entity_id);
      if (a && per[a]) continue;
      var o = {v: v, n: a ? rumNamn(a) : String(at.friendly_name || s.entity_id).replace(/\s*temperatur$/i, ''), a: a};
      if (a) per[a] = o;
      ut.push(o);
    }
    ut.sort(function (x, y) { return y.v - x.v; });
    return {lista: ut, per: per};
  }

  function ritaRad() {
    var g = H.grupper(), rad = [['home', 'Hem', 'hem'], ['light', 'Ljus', 'belysning'], ['speaker', 'Musik', 'media'], ['vacuum', 'Städa', 'stadning'], ['camera', 'Kameror', 'kameror'], ['people', 'Hemma', 'hemma'],
      ['calendar', 'Kalender', 'kalender'], ['apps', 'Appar', 'appar'], ['menu', 'Allt', 'alla'], ['gear', 'Anpassa', '']], k = '', i, vis = [];
    for (i = 0; i < rad.length; i++) {
      var x = rad[i][2];
      if ((x && x !== 'alla' && x !== 'hem' && x !== 'kalender' && !H.finns(x, g)) || (x === 'kalender' && !H.calendars().length)) continue;
      vis.push(rad[i]); k += rad[i][0];
    }
    k += vy + del;
    if (k === sist.rad) return;
    sist.rad = k;
    var hojd = Math.min(100, Math.floor(900 / vis.length));
    tom(n.rad);
    for (i = 0; i < vis.length; i++) (function (r) {
      var b = knapp('h3-radk' + (r[2] === (del || vy || 'hem') ? ' vald' : ''), '', function () {
        if (r[2] === 'hem') visaVy(''); else if (VYER[r[2]]) visaVy(r[2]); else if (r[2]) H.oppna(r[2]); else H.anpassa();
      }, r[1]);
      b.style.height = hojd + 'px';
      b.appendChild(ikon(r[0]));
      b.appendChild(el('span', 'h3-radt', r[1]));
      n.rad.appendChild(b);
    })(vis[i]);
  }

  function ritaVaderkort() {
    var id = H.weatherId(), w = id ? H.state(id) : null, at = w ? w.attributes || {} : {}, nu = w ? nasta(w) : null;
    var k = w ? w.state + at.temperature + (nu ? nu.kort : '') : '-';
    if (k === sist.vader) return;
    sist.vader = k;
    tom(n.vader);
    n.vader.style.display = w ? '' : 'none';
    if (!w) return;
    var r = el('div', 'h3-rub');
    r.appendChild(el('span', '', 'Väder'));
    r.appendChild(ikon(H.wxIcon(w.state), 'bla'));
    n.vader.appendChild(r);
    n.vader.appendChild(el('div', 'h3-stor', at.temperature !== undefined ? grad(at.temperature) : '–'));
    n.vader.appendChild(el('div', 'h3-under', H.WX[w.state] || w.state));
    n.vader.appendChild(el('div', 'h3-under', nu ? nu.kort : ''));
  }

  function ring(medel) {
    var R = 82, o = 2 * Math.PI * R, d = Math.max(0.05, Math.min(1, (medel - 14) / 12));
    return '<svg width="190" height="190" viewBox="0 0 190 190"><circle cx="95" cy="95" r="82" class="h3-r1"/><circle cx="95" cy="95" r="82" class="h3-r2" stroke-dasharray="' +
      (o * d).toFixed(0) + ' ' + o.toFixed(0) + '" transform="rotate(-90 95 95)"/><text x="95" y="106" text-anchor="middle" class="h3-rt">' + grad(medel) +
      '</text><text x="95" y="138" text-anchor="middle" class="h3-rs">medel</text></svg>';
  }
  function ritaInne(t) {
    var l = t.lista, k = '', i, r;
    if (l.length) {
      var m = 0;
      for (i = 0; i < l.length; i++) { m += l[i].v; k += l[i].n + l[i].v; }
      if (k === sist.inne) return;
      sist.inne = k;
      tom(n.inne);
      n.inne.appendChild(el('div', 'h3-rub', 'Inne'));
      var d = el('div', 'h3-innerad'), rr = el('div', 'h3-ring'), ns = el('div', 'h3-tlista');
      rr.innerHTML = ring(m / l.length);
      d.appendChild(rr);
      var visa = l.length > 1 ? [l[0], l[l.length - 1]] : [l[0]];
      for (i = 0; i < visa.length; i++) { ns.appendChild(el('div', '', visa[i].n)); ns.appendChild(el('b', '', grad(visa[i].v, 1))); }
      d.appendChild(ns);
      n.inne.appendChild(d);
      n.inne.onclick = null;
      return;
    }
    // Inga temperaturer i Home Assistant: vilka som är hemma i stället
    var p = H.personer();
    for (i = 0; i < p.length; i++) k += p[i].n + p[i].hemma;
    if ('p' + k === sist.inne) return;
    sist.inne = 'p' + k;
    tom(n.inne);
    n.inne.style.display = p.length ? '' : 'none';
    n.inne.appendChild(el('div', 'h3-rub', 'Hemma'));
    for (i = 0; i < p.length && i < 5; i++) {
      r = el('div', 'h3-person');
      r.appendChild(el('span', '', p[i].n));
      r.appendChild(el('span', 'h3-under', p[i].hemma ? 'Hemma' : 'Borta'));
      n.inne.appendChild(r);
    }
    n.inne.onclick = function () { H.oppna('hemma'); };
  }

  function rumSub(a, t) {
    var l = H.rumLjus(a), m = H.saker(a), d = [], i, med = m.media || [];
    if (l.n) d.push(l.n + (l.n === 1 ? ' lampa' : ' lampor'));
    for (i = 0; i < med.length; i++) if (H.isOn(med[i])) { d.push(H.kind(med[i]) === 'tv' ? 'tv' : med[i].state === 'playing' ? 'musik' : H.name(med[i])); break; }
    if (!d.length) d.push((m.belysning || []).length ? 'Släckt' : 'Allt av');
    if (t.per[a]) d.push(grad(t.per[a].v, 1));
    return d.join(', ');
  }
  function ritaRum(t) {
    var vis = [], i, k = '', st = [];
    for (i = 0; i < H.RUM.length; i++) {
      var a = H.RUM[i].a, m = H.saker(a), har = false;
      for (var d in m) if (m.hasOwnProperty(d)) har = true;
      if (har || t.per[a]) vis.push(a);
    }
    // Vardagsrummet och köket först, sedan rummen med lampor, sist resten
    vis.sort(function (x, y) {
      function v(q) { return q === 'vardagsrum' ? 0 : q === 'kok' ? 1 : lampor(q).length ? 2 : 3; }
      return v(x) - v(y);
    });
    for (i = 0; i < vis.length; i++) { st.push([vis[i], rumNamn(vis[i]), rumSub(vis[i], t), lampor(vis[i]).length > 0, H.rumLjus(vis[i]).n > 0]); }
    if (!vald || vis.indexOf(vald) < 0 || !lampor(vald).length) {
      vald = '';
      for (i = 0; i < vis.length && !vald; i++) if (H.rumLjus(vis[i]).n) vald = vis[i];
      for (i = 0; i < vis.length && !vald; i++) if (lampor(vis[i]).length) vald = vis[i];
    }
    k = JSON.stringify(st) + vald;
    if (k === sist.rum) return;
    sist.rum = k;
    txt(n.allarum, 'Visa alla');
    var topp = n.rumlista.scrollTop;
    tom(n.rumlista);
    if (!st.length) n.rumlista.appendChild(el('div', 'h3-under', H.rumOk() ? 'Lägg lampor och annat i rummen i Home Assistant, så syns de här.' : 'Hämtar rummen …'));
    for (i = 0; i < st.length; i++) (function (r) {
      var rad = knapp('h3-rumrad' + (r[0] === vald ? ' vald' : ''), '', function () {
        visaRum(r[0]);
      }, r[1]);
      var mini = el('div', 'h3-mini'), c = PLAN[r[0]] ? PLAN[r[0]].c : [W / 2, H0 / 2];
      mini.style.backgroundImage = 'url("' + BAS + 'dag.webp")';
      mini.style.backgroundPosition = Math.round(38 - c[0] * 0.62) + 'px ' + Math.round(38 - c[1] * 0.62) + 'px';
      rad.appendChild(mini);
      var tx = el('div', 'h3-rumtx');
      tx.appendChild(el('div', 'h3-rumnamn', r[1]));
      tx.appendChild(el('div', 'h3-under', r[2]));
      rad.appendChild(tx);
      if (r[3]) {
        var sw = knapp('h3-sw' + (r[4] ? ' on' : ''), '', function () { tryckRum(r[0]); }, (r[4] ? 'Släck ' : 'Tänd ') + r[1]);
        sw.appendChild(el('i'));
        rad.appendChild(sw);
      }
      n.rumlista.appendChild(rad);
    })(st[i]);
    n.rumlista.scrollTop = topp;
  }

  function ritaLjus() {
    if (drar) return;
    n.ljus.style.display = vald ? '' : 'none';
    if (!vald) return;
    var l = H.rumLjus(vald), p = l.n ? Math.max(1, Math.round(l.max * 100)) : 0, sc = H.scener().slice(0, 3), k = vald + p, i;
    for (i = 0; i < sc.length; i++) k += sc[i].entity_id;
    if (k === sist.ljus) return;
    sist.ljus = k;
    txt(n.ljusnamn, 'Ljus, ' + rumNamn(vald).toLowerCase());
    stapel(p);
    tom(n.scener);
    var kn = [];
    if (sc.length) for (i = 0; i < sc.length; i++) (function (s) {
      kn.push([H.name(s), function () { H.call(s.entity_id.split('.')[0], 'turn_on', {entity_id: s.entity_id}); }]);
    })(sc[i]);
    else kn = [['Mys', function () { satt(30); }], ['Halvt', function () { satt(60); }], ['Fullt', function () { satt(100); }]];
    for (i = 0; i < kn.length; i++) n.scener.appendChild(knapp('h3-scen', kn[i][0], kn[i][1]));
  }
  function stapel(p) {
    txt(n.ljuspct, p ? p + ' %' : 'Av');
    n.fyll.style.transform = 'translateX(' + (p - 100) + '%)';
  }
  function satt(p) {
    var i = ids(lampor(vald));
    if (i.length) H.call('light', p ? 'turn_on' : 'turn_off', p ? {entity_id: i, brightness_pct: p} : {entity_id: i});
  }
  function drabar(e) {
    var p = 0;
    function flytta(ev) {
      var t = ev.touches && ev.touches[0] ? ev.touches[0] : ev, r = e.getBoundingClientRect();
      p = Math.max(0, Math.min(100, Math.round((t.clientX - r.left) / r.width * 100)));
      if (p < 3) p = 0;
      stapel(p);
      if (ev.cancelable) ev.preventDefault();
    }
    function slut() {
      document.removeEventListener('mousemove', flytta); document.removeEventListener('mouseup', slut);
      if (!drar) return;
      drar = false; sist.ljus = ''; satt(p);
    }
    e.addEventListener('touchstart', function (ev) { drar = true; flytta(ev); }, {passive: false});
    e.addEventListener('touchmove', flytta, {passive: false});
    e.addEventListener('touchend', slut);
    e.addEventListener('touchcancel', slut);
    e.addEventListener('mousedown', function (ev) { drar = true; flytta(ev); document.addEventListener('mousemove', flytta); document.addEventListener('mouseup', slut); });
  }

  function ritaMedia() {
    var g = H.grupper().media_player || [], s = null, i;
    for (i = 0; i < g.length && !s; i++) if (g[i].state === 'playing') s = g[i];
    for (i = 0; i < g.length && !s; i++) if (g[i].state === 'paused') s = g[i];
    var at = s ? s.attributes || {} : {}, art = s ? H.artUrl(s) : '', t = s ? at.media_title || at.app_name || H.name(s) : 'Inget spelas';
    var u = s ? [at.media_artist, H.name(s)].filter(function (x) { return x && x !== t; }).join(', ') : 'Välj musik eller tv', k = t + u + art + (s ? s.state : '');
    n.media.style.display = g.length ? '' : 'none';
    if (k === sist.media) return;
    sist.media = k;
    tom(n.media);
    n.media.onclick = function () { valdM = s ? s.entity_id : ''; visaVy('media'); };
    var o = el('div', 'h3-omslag');
    if (art) { var im = el('img'); im.src = art; im.alt = ''; im.onerror = function () { tom(o); o.appendChild(ikon(H.kind(s))); }; o.appendChild(im); }
    else o.appendChild(ikon(s ? H.kind(s) : 'speaker'));
    n.media.appendChild(o);
    var tx = el('div', 'h3-rumtx');
    tx.appendChild(el('div', 'h3-rumnamn', t));
    tx.appendChild(el('div', 'h3-under', u));
    n.media.appendChild(tx);
    if (s) {
      var b = knapp('h3-spela', '', function () { H.call('media_player', 'media_play_pause', {entity_id: s.entity_id}); }, s.state === 'playing' ? 'Pausa' : 'Spela');
      b.appendChild(ikon(s.state === 'playing' ? 'pause' : 'play'));
      n.media.appendChild(b);
    }
  }

  /** Lapparna på lägenheten: rum där något är på eller som har en temperatur. */
  function ritaPluppar(t) {
    var st = [], a, i;
    for (a in PLUPP) if (PLUPP.hasOwnProperty(a) && PLAN[a]) {
      var l = H.rumLjus(a), m = H.saker(a), d = '', ic = '', med = m.media || [], du = m.stadning || [];
      for (i = 0; i < med.length; i++) if (med[i].state === 'playing') { ic = H.kind(med[i]) === 'tv' ? 'tv' : 'speaker'; d = ic === 'tv' ? 'tv' : 'musik'; break; }
      for (i = 0; i < du.length; i++) if (H.isOn(du[i])) { ic = 'vacuum'; d = 'städas'; }
      if (l.n) ic = 'light';
      if (!ic && !t.per[a]) continue;
      st.push([a, ic || 'home', rumNamn(a) + (t.per[a] ? ' ' + grad(t.per[a].v, 1) : d ? ', ' + d : ''), l.n > 0]);
    }
    var k = JSON.stringify(st);
    if (k === sist.pluppar) return;
    sist.pluppar = k;
    tom(n.pluppar);
    var lagda = [];
    for (i = 0; i < st.length; i++) {
      var r = st[i], c = PLAN[r[0]].c, x = c[0] + PLUPP[r[0]][0], y = c[1] + PLUPP[r[0]][1];
      var w = 84 + r[2].length * 12.6, v = x - w / 2;
      v = Math.max(8, Math.min(W - 204 - w, v));   // inte in under korten till höger
      for (var j = 0; j < lagda.length; j++) if (v < lagda[j][0] + lagda[j][2] + 8 && v + w + 8 > lagda[j][0] && Math.abs(y - lagda[j][1]) < 66) { y = lagda[j][1] + (y >= lagda[j][1] ? 68 : -68); j = -1; if (lagda.length > 12) break; }
      lagda.push([v, y, w]);
      var led = el('div', 'h3-led'), y1 = Math.min(y, c[1]), y2 = Math.max(y, c[1]), px = Math.max(v + 30, Math.min(v + w - 30, c[0]));
      led.style.left = px + 'px'; led.style.top = y1 + 'px'; led.style.height = (y2 - y1) + 'px';
      n.pluppar.appendChild(led);
      var p = el('div', 'h3-punkt' + (r[3] ? ' on' : ''));
      p.style.left = (px - 13) + 'px'; p.style.top = (c[1] - 13) + 'px';
      n.pluppar.appendChild(p);
      var e = (function (a2) { return knapp('h3-lapp' + (r[3] ? ' on' : ''), '', function () { visaRum(a2); }, r[2]); })(r[0]);
      e.style.left = v + 'px'; e.style.top = (y - 30) + 'px';
      e.appendChild(ikon(r[1]));
      e.appendChild(el('span', '', r[2]));
      n.pluppar.appendChild(e);
    }
  }

  function klocka() {
    if (!n.klocka) return;
    var d = new Date(), h = d.getHours();
    txt(n.klocka, tva(h) + ':' + tva(d.getMinutes()));
    txt(n.datum, DAGAR[d.getDay()] + ' ' + d.getDate() + ' ' + MAN[d.getMonth()]);
    txt(n.halsn, vy === 'rum' ? rumNamn(rumA) : vy ? VYER[vy] : h < 5 ? 'God natt' : h < 10 ? 'God morgon' : h < 17 ? 'God dag' : 'God kväll');
    var b = H.batteri();
    if (sist.batt !== b) { sist.batt = b; n.batt.innerHTML = b.indexOf('⚡') < 0 ? b : b.replace('⚡', '') + ', laddar'; }
  }
  function ritaBotten() {
    var ev = H.nastaHandelse(), k = ev + '|' + H.tanda();
    if (k === sist.botten) return;
    sist.botten = k;
    tom(n.nasta); tom(n.slack);
    n.nasta.style.display = ev ? '' : 'none';
    n.nasta.appendChild(ikon('calendar'));
    n.nasta.appendChild(el('span', 'h3-klipp', ev));
    n.slack.style.display = H.tanda() ? '' : 'none';
    n.slack.appendChild(ikon('power'));
    n.slack.appendChild(el('span', '', 'Släck allt'));
  }

  function rita(api) {
    H = api;
    H.ny();   // läs lägena på nytt (sparade under en omritning)
    if (!n.lager) { bygg(api.root); skala(); }
    var x = H.lage();
    if (x !== lage) { lage = x; natt = x !== 'ljust'; klass(); }   // natt = vit text på mörkt, även i mörkt läge
    var t = temperaturer();
    klocka(); ritaRad(); ritaVaderkort(); ritaInne(t); ritaRum(t); ritaLjus(); ritaMedia(); ritaPluppar(t); ritaBotten(); ritaHus(); ritaNara(); ritaVy(t);
    clearInterval(tid);
    tid = setInterval(klocka, 5000);
  }

  // MARK: - Styra (Yuri 2026-12-29: "hur man styr lampor enheter musik robotdammsugaren osv")
  // Tre sidor bredvid raden till vänster: ljuset rum för rum (lägenheten följer med), musik och tv, dammsugaren.

  var vy = '', rumA = '', del = '', valdM = '', VYER = {belysning: 'Ljus', media: 'Musik och tv', stadning: 'Dammsugare'};
  function visaVy(v) {
    H.stangKort();
    stangVader();
    vy = v; sist.vy = ''; sist.rad = '';
    tom(n.vy);
    klass();
    rita(H);
  }
  function klass() {
    var k = 'h3' + (natt ? ' natt' : '') + (lage === 'morkt' ? ' mork' : '') + (vy ? ' s3 s3-' + vy : '');
    if (n.lager.className !== k) n.lager.className = k;
    zooma();
  }

  // MARK: - Ett rum (Yuri 2026-12-29: "när jag klickar på ett rum så ska rummet förstoras och enheterna komma upp i en egen ruta")

  function visaRum(a) {
    if (!PLAN[a] || !PLAN[a].n) { H.husRum(a); return; }
    H.ny();
    if (lampor(a).length) vald = a;
    rumA = a;
    visaVy('rum');
  }
  /** Flyttar och förstorar lägenheten så att rummet fyller ytan till vänster om rutan (mitten 616, 640). */
  function zooma() {
    var t = '';
    if (vy === 'rum') {
      var b = PLAN[rumA].n, k = Math.min(850 / b[2], 780 / b[3], 2.8);
      t = 'translate(' + Math.round(616 - 372 - k * (b[0] + b[2] / 2)) + 'px, ' + Math.round(640 - 62 - k * (b[1] + b[3] / 2)) + 'px) scale(' + k.toFixed(3) + ')';
    }
    if (n.hus.style.transform !== t) n.hus.style.transform = t;
    if (vy !== 'rum') { n.hus.className = 'h3-hus'; sist.nara = ''; }
  }
  /** Rummet för sig, med det ljus som är tänt just nu. Resten av lägenheten tonas bort när bilden är klar. */
  function ritaNara() {
    if (vy !== 'rum') return;
    var b = PLAN[rumA].n, ljus = tanda(), nyckel = rumA + lage + JSON.stringify(ljus), i;
    if (nyckel === sist.nara) return;
    sist.nara = nyckel;
    var behov = ['n-' + rumA + (lage === 'natt' ? '-k' : '-d') + '.webp'], kvar;
    for (i = 0; i < ljus.length; i++) behov.push('l-' + ljus[i][0] + '.webp');
    kvar = behov.length;
    function klar() {
      if (--kvar > 0 || sist.nara !== nyckel) return;
      var c = n.nara, g = c.getContext('2d');
      c.width = b[2] * 2; c.height = b[3] * 2;
      c.style.left = b[0] + 'px'; c.style.top = b[1] + 'px'; c.style.width = b[2] + 'px'; c.style.height = b[3] + 'px';
      laggLjus(g, behov[0], ljus, [0, 0, c.width, c.height], 2, b[0], b[1]);
      n.hus.className = 'h3-hus nara';
    }
    for (i = 0; i < behov.length; i++) bild(behov[i], klar);
  }
  /** En rad i rummets ruta: tryck = öppna, reglaget till höger = av/på. */
  function enhet(s, sub, oppna, pa, byt) {
    var e = knapp('s3-spelare', '', oppna, H.name(s)), o = el('div', 'h3-omslag'), t = el('div', 'h3-rumtx'), w;
    o.appendChild(ikon(H.kind(s))); e.appendChild(o);
    t.appendChild(el('div', 'h3-rumnamn', H.name(s))); t.appendChild(el('div', 'h3-under', sub)); e.appendChild(t);
    if (byt) { w = knapp('h3-sw' + (pa ? ' on' : ''), '', byt, (pa ? 'Stäng av ' : 'Sätt på ') + H.name(s)); w.appendChild(el('i')); e.appendChild(w); }
    return e;
  }
  function vyRum(t) {
    var m = H.saker(rumA), l = m.belysning || [], tmp = t.per[rumA], st = [], d;
    for (d in m) if (m.hasOwnProperty(d)) st.push(m[d].map(function (s) { var a = s.attributes || {}; return [s.entity_id, s.state, a.brightness, a.media_title, a.volume_level, a.battery_level, a.percentage]; }));
    return {k: rumA + JSON.stringify(st) + (tmp ? tmp.v : ''), rita: function (e) {
      var kort = el('div', 'h3-glas s3-hoger'), li = el('div', 's3-lista'), f = el('div', 's3-scener'), g, i;
      function rubrik(a, b) { g = el('div', 's3-grupp'); g.appendChild(el('span', '', a)); if (b) g.appendChild(b); li.appendChild(g); }
      function gor(dom, tj, s, x) { return function () { x = x || {}; x.entity_id = s.entity_id; H.call(dom, tj, x); }; }
      if (tmp) rubrik('Temperatur', el('span', '', grad(tmp.v, 1)));
      if (l.length) {
        var pa = l.some(function (s) { return s.state === 'on'; }), sw = knapp('h3-sw' + (pa ? ' on' : ''), '', function () { H.call('light', pa ? 'turn_off' : 'turn_on', {entity_id: ids(l)}); }, pa ? 'Släck rummet' : 'Tänd rummet'), p = el('div', 's3-par');
        sw.appendChild(el('i')); rubrik('Lampor', sw);
        for (i = 0; i < l.length; i++) p.appendChild(lampReglage(l[i]));
        li.appendChild(p);
      }
      if (m.media) {
        rubrik('Musik och tv');
        m.media.forEach(function (s) {
          var a = s.attributes || {}, on = H.isOn(s);
          li.appendChild(enhet(s, s.state === 'playing' ? 'Spelar' + (a.media_title ? ' ' + a.media_title : '') : s.state === 'paused' ? 'Pausad' : on ? 'På' : 'Av', function () { valdM = s.entity_id; visaVy('media'); }, on, gor('media_player', on ? 'turn_off' : 'turn_on', s)));
          if (!on || a.volume_level === undefined) return;
          var v = Math.round(a.volume_level * 100), r = el('div', 's3-par');
          r.appendChild(reglage({p: v, pa: true, ic: 'vol', namn: 'Volym', sub: v + ' %', tryck: function () {}, satt: function (x) { H.call('media_player', 'volume_set', {entity_id: s.entity_id, volume_level: x / 100}); }}));
          r.className += ' s3-volym'; li.appendChild(r);
        });
      }
      if (m.stadning) {
        rubrik('Dammsugare');
        m.stadning.forEach(function (s) { var st1 = s.state === 'cleaning'; li.appendChild(enhet(s, DAMM[s.state] || s.state, function () { visaVy('stadning'); }, st1, gor('vacuum', st1 ? 'return_to_base' : 'start', s))); });
      }
      var ovr = [].concat(m.kameror || [], m.flaktar || [], m.gardiner || [], m.sakerhet || []);
      if (ovr.length) rubrik(l.length || m.media || m.stadning ? 'Övrigt' : 'Enheter');
      ovr.forEach(function (s) {
        var k = H.kind(s), on = H.isOn(s), byt = k === 'fan' ? gor('fan', on ? 'turn_off' : 'turn_on', s) : k === 'cover' ? gor('cover', on ? 'close_cover' : 'open_cover', s) : null;
        li.appendChild(enhet(s, s.state === 'unavailable' ? 'Svarar inte' : k === 'camera' ? 'Visa bilden' : k === 'cover' ? (on ? 'Öppen' : 'Stängd') : k === 'smoke' ? (on ? 'Larmar' : 'Allt lugnt') : on ? 'På' : 'Av', function () { H.kort(s.entity_id); }, on, byt));
      });
      if (!st.length) li.appendChild(el('div', 'h3-under', 'Här finns inga enheter än. Lägg dem i rummet i Home Assistant, så syns de här.'));
      kort.appendChild(li); e.appendChild(kort);
      var b = knapp('h3-pill h3-glas', '', function () { visaVy(''); });
      b.appendChild(ikon('home')); b.appendChild(el('span', '', 'Hela lägenheten'));
      f.appendChild(b); e.appendChild(f);
    }};
  }
  /** Ett brett reglage: tryck = av/på, dra i sidled = nivån. o = {p, pa, ic, namn, sub, tryck, satt} */
  function reglage(o) {
    var e = el('div', 's3-reg' + (o.pa ? ' on' : '')), f = el('div', 's3-fyll'), t = el('div', 's3-regtx'), sub = el('div', 's3-sub', o.sub);
    var x0 = 0, y0 = 0, p = o.p, p0 = 0, drog = false, nere = false;
    function visa() { f.style.transform = 'translateX(' + (p - 100) + '%)'; }
    e.setAttribute('role', 'slider'); e.setAttribute('aria-label', o.namn); e.setAttribute('aria-valuenow', p);
    visa();
    e.appendChild(f); e.appendChild(ikon(o.ic));
    t.appendChild(el('div', 's3-namn', o.namn)); t.appendChild(sub); e.appendChild(t);
    function pkt(ev) { return ev.touches && ev.touches[0] ? ev.touches[0] : ev; }
    function ned(ev) { var q = pkt(ev); nere = true; drog = false; x0 = q.clientX; y0 = q.clientY; p0 = p; }
    function flytta(ev) {
      if (!nere) return;
      var q = pkt(ev), dx = q.clientX - x0, dy = Math.abs(q.clientY - y0);
      if (!drog) {
        if (dy > 14 && dy > Math.abs(dx)) { nere = false; return; }   // listan rullas
        if (!o.satt || Math.abs(dx) < 10) return;
        drog = drar = true;
      }
      p = Math.max(0, Math.min(100, Math.round(p0 + dx / e.getBoundingClientRect().width * 100)));
      visa(); txt(sub, p ? p + ' %' : 'Av');
      if (ev.cancelable) ev.preventDefault();
    }
    function upp(ev) {
      if (ev && ev.type === 'touchend' && nere && ev.cancelable) ev.preventDefault();   // inget klick till
      if (nere && !drog) o.tryck();
      if (drog) { drar = false; o.satt(p); }
      nere = drog = false;
    }
    e.addEventListener('touchstart', ned, {passive: true});
    e.addEventListener('touchmove', flytta, {passive: false});
    e.addEventListener('touchend', upp);
    e.addEventListener('touchcancel', function () { if (drog) drar = false; nere = drog = false; });
    e.addEventListener('mousedown', function (ev) {
      ned(ev);
      function slut() { document.removeEventListener('mousemove', flytta); document.removeEventListener('mouseup', slut); upp(); }
      document.addEventListener('mousemove', flytta); document.addEventListener('mouseup', slut);
    });
    return e;
  }
  function rund(ic, namn, fn, cls) {
    var b = knapp('s3-rund' + (cls ? ' ' + cls : ''), '', fn, namn), i = el('div', 's3-rk');
    i.appendChild(ikon(ic)); b.appendChild(i); b.appendChild(el('span', '', namn));
    return b;
  }
  function lampReglage(s) {
    var at = s.attributes || {}, on = s.state === 'on', m = at.supported_color_modes || [], dim = !(m.length === 1 && m[0] === 'onoff');
    var p = on ? (at.brightness ? Math.max(1, Math.round(at.brightness / 2.55)) : 100) : 0, id = s.entity_id;
    return reglage({p: p, pa: on, ic: 'light', namn: H.name(s), sub: s.state === 'unavailable' ? 'Svarar inte' : !on ? 'Av' : dim ? p + ' %' : 'På',
      tryck: function () { H.call('light', on ? 'turn_off' : 'turn_on', {entity_id: id}); },
      satt: dim ? function (v) { H.call('light', v ? 'turn_on' : 'turn_off', v ? {entity_id: id, brightness_pct: v} : {entity_id: id}); } : null});
  }
  var ordning = {};   // rummens ordning när sidan öppnades: raderna hoppar inte runt medan man trycker
  function vyLjus() {
    var grp = [], med = {}, i, j, l, all = H.grupper().light || [], rest, ny = !n.vy.firstChild;
    for (i = 0; i < H.RUM.length; i++) {
      l = H.saker(H.RUM[i].a).belysning || [];
      if (l.length) grp.push([H.RUM[i].a, rumNamn(H.RUM[i].a), l]);
      for (j = 0; j < l.length; j++) med[l[j].entity_id] = 1;
    }
    rest = all.filter(function (s) { return !med[s.entity_id]; });
    if (rest.length) grp.push(['', grp.length ? 'Övrigt' : 'Lampor', rest]);
    if (ny) { ordning = {}; for (i = 0; i < grp.length; i++) ordning[grp[i][1]] = i + (grp[i][0] && H.rumLjus(grp[i][0]).n ? 0 : 100); }
    grp.sort(function (a, b) { return (ordning[a[1]] || 0) - (ordning[b[1]] || 0); });
    var sc = H.scener().slice(0, 5);
    var k = JSON.stringify([grp.map(function (g) { return [g[1], g[2].map(function (s) { return [s.entity_id, s.state, s.attributes.brightness]; })]; }), sc.length]);
    return {k: k, rita: function (e) {
      var kort = el('div', 'h3-glas s3-hoger'), lista = el('div', 's3-lista'), f = el('div', 's3-scener');
      for (i = 0; i < grp.length; i++) (function (g) {
        var r = el('div', 's3-grupp'), pa = g[2].some(function (s) { return s.state === 'on'; });
        var sw = knapp('h3-sw' + (pa ? ' on' : ''), '', function () { H.call('light', pa ? 'turn_off' : 'turn_on', {entity_id: ids(g[2])}); }, (pa ? 'Släck ' : 'Tänd ') + g[1]);
        r.appendChild(el('span', '', g[1])); sw.appendChild(el('i')); r.appendChild(sw);
        lista.appendChild(r);
        var rad = el('div', 's3-par');
        for (j = 0; j < g[2].length; j++) rad.appendChild(lampReglage(g[2][j]));
        lista.appendChild(rad);
      })(grp[i]);
      kort.appendChild(lista); e.appendChild(kort);
      for (i = 0; i < sc.length; i++) (function (s) {
        f.appendChild(knapp('h3-pill h3-glas', H.name(s), function () { H.call(s.entity_id.split('.')[0], 'turn_on', {entity_id: s.entity_id}); }));
      })(sc[i]);
      if (H.tanda()) f.appendChild(knapp('h3-pill h3-glas', 'Släck allt', slackAllt));
      e.appendChild(f);
    }};
  }
  function vyMedia() {
    var l = (H.grupper().media_player || []).slice(), s = null, i;
    for (i = 0; i < l.length; i++) if (l[i].entity_id === valdM) s = l[i];
    for (i = 0; i < l.length && !s; i++) if (l[i].state === 'playing') s = l[i];
    for (i = 0; i < l.length && !s; i++) if (H.isOn(l[i])) s = l[i];
    s = s || l[0];
    var k = valdM + JSON.stringify(l.map(function (x) { var a = x.attributes || {}; return [x.entity_id, x.state, a.media_title, a.media_artist, a.volume_level, a.is_volume_muted, a.source, H.artUrl(x)]; }));
    return {k: k, rita: function (e) {
      if (!s) { e.appendChild(el('div', 'h3-glas s3-spelar', 'Inga högtalare eller tv-apparater i Home Assistant.')); return; }
      var a = s.attributes || {}, id = s.entity_id, on = H.isOn(s), tv = H.kind(s) === 'tv', art = H.artUrl(s), v = el('div', 'h3-glas s3-spelar'), o = el('div', 's3-omslag'), im;
      function gor(t, d) { return function () { var x = d || {}; x.entity_id = id; H.call('media_player', t, x); }; }
      if (art) { im = el('img'); im.alt = ''; im.onerror = function () { tom(o); o.appendChild(ikon(H.kind(s))); }; im.src = art; o.appendChild(im); }
      else o.appendChild(ikon(H.kind(s)));
      v.appendChild(o);
      v.appendChild(el('div', 's3-titel', a.media_title || a.app_name || a.source || H.name(s)));
      v.appendChild(el('div', 's3-rad2', !on ? 'Avstängd' : a.media_title || a.app_name || a.source ? (a.media_artist ? a.media_artist + ', ' : '') + H.name(s) : 'På'));
      var kn = el('div', 's3-knappar');
      kn.appendChild(rund('power', on ? 'Stäng av' : 'Sätt på', gor(on ? 'turn_off' : 'turn_on')));
      if (on) {
        kn.appendChild(rund('prev', 'Förra', gor('media_previous_track')));
        kn.appendChild(rund(s.state === 'playing' ? 'pause' : 'play', s.state === 'playing' ? 'Pausa' : 'Spela', gor('media_play_pause'), 'stor'));
        kn.appendChild(rund('next', 'Nästa', gor('media_next_track')));
      }
      if (tv) kn.appendChild(rund('grid', 'Fjärrkontroll', function () { H.kort(id); }));
      else if (on) kn.appendChild(rund(a.is_volume_muted ? 'mute' : 'vol', a.is_volume_muted ? 'Ljud på' : 'Ljud av', gor('volume_mute', {is_volume_muted: !a.is_volume_muted})));
      v.appendChild(kn);
      if (on && a.volume_level !== undefined) v.appendChild(reglage({p: Math.round(a.volume_level * 100), pa: true, ic: 'vol', namn: 'Volym', sub: Math.round(a.volume_level * 100) + ' %', tryck: function () {},
        satt: function (x) { H.call('media_player', 'volume_set', {entity_id: id, volume_level: x / 100}); }}));
      e.appendChild(v);
      var h = el('div', 'h3-glas s3-hoger'), li = el('div', 's3-lista'), src = a.source_list || [];
      li.appendChild(el('div', 's3-grupp', 'Högtalare och tv'));
      for (i = 0; i < l.length; i++) (function (x) {
        var r = knapp('s3-spelare' + (x === s ? ' vald' : ''), '', function () { valdM = x.entity_id; rita(H); }, H.name(x)), t = el('div', 'h3-rumtx'), xa = x.attributes || {}, ob = el('div', 'h3-omslag');
        ob.appendChild(ikon(H.kind(x))); r.appendChild(ob);
        t.appendChild(el('div', 'h3-rumnamn', H.name(x)));
        t.appendChild(el('div', 'h3-under', x.state === 'playing' ? 'Spelar' + (xa.media_title ? ' ' + xa.media_title : '') : x.state === 'paused' ? 'Pausad' : H.isOn(x) ? 'På' : 'Av'));
        r.appendChild(t); li.appendChild(r);
      })(l[i]);
      if (on && src.length) {
        li.appendChild(el('div', 's3-grupp', 'Källor på ' + H.name(s)));
        var p = el('div', 's3-kallor');
        for (i = 0; i < src.length && i < 16; i++) (function (q) {
          p.appendChild(knapp('h3-scen' + (q === a.source ? ' vald' : ''), q, function () { H.call('media_player', 'select_source', {entity_id: id, source: q}); }));
        })(src[i]);
        li.appendChild(p);
      }
      li.appendChild(knapp('h3-scen s3-fler', 'Spotify och mer', function () { H.oppna('media'); }));
      h.appendChild(li); e.appendChild(h);
    }};
  }
  /** Dammsugaren uppifrån, med batteriet som en ring runt om. */
  function robot(b) {
    var o = 2 * Math.PI * 186;
    return '<svg viewBox="0 0 420 420"><defs><linearGradient id="s3g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#C3D1DB"/></linearGradient></defs>' +
      '<circle cx="210" cy="210" r="186" class="s3-b1"/><circle cx="210" cy="210" r="186" class="s3-b2" stroke-dasharray="' + (o * b / 100).toFixed(0) + ' ' + o.toFixed(0) + '" transform="rotate(-90 210 210)"/>' +
      '<circle cx="210" cy="210" r="150" fill="url(#s3g)"/><path d="M65 172a150 150 0 0 1 290 0q-145 34-290 0z" fill="#8FA5B4" opacity=".4"/>' +
      '<circle cx="210" cy="158" r="46" fill="#22384A"/><circle cx="210" cy="158" r="35" fill="#36536A"/><circle cx="210" cy="158" r="8" fill="#FFC24D"/>' +
      '<rect x="170" y="236" width="80" height="32" rx="16" fill="#22384A"/><circle cx="191" cy="252" r="5" fill="#C4E4F2"/><circle cx="229" cy="252" r="5" fill="#C4E4F2"/>' +
      '<path d="M118 306q92 50 184 0" fill="none" stroke="#93A8B6" stroke-width="5" stroke-linecap="round"/></svg>';
  }
  var DAMM = {docked: 'Står i dockan', cleaning: 'Städar nu', returning: 'På väg till dockan', paused: 'Pausad', idle: 'Väntar', error: 'Behöver hjälp', unavailable: 'Svarar inte'};
  var SUG = {quiet: 'Tyst', silent: 'Tyst', balanced: 'Normal', standard: 'Normal', medium: 'Mellan', turbo: 'Stark', strong: 'Stark', max: 'Max', max_plus: 'Max+', gentle: 'Mjuk', off: 'Av', custom: 'Eget'};
  function vyDamm() {
    var l = H.grupper().vacuum || [];
    return {k: JSON.stringify(l.map(function (s) { return [s.entity_id, s.state, s.attributes.battery_level, s.attributes.fan_speed]; })), rita: function (e) {
      var h = el('div', 'h3-glas s3-hoger s3-damm'), li = el('div', 's3-lista'), i;
      for (i = 0; i < l.length; i++) (function (s) {
        var a = s.attributes || {}, id = s.entity_id, st = s.state === 'cleaning', b = a.battery_level, r = el('div', 's3-robot'), kn = el('div', 's3-knappar'), sp = a.fan_speed_list || [], p, j;
        function gor(t) { return function () { H.call('vacuum', t, {entity_id: id}); }; }
        r.innerHTML = robot(Math.max(0, Math.min(100, +b || 0)));
        li.appendChild(r);
        li.appendChild(el('div', 's3-titel', DAMM[s.state] || s.state));
        li.appendChild(el('div', 's3-rad2', H.name(s) + (b !== undefined ? ', batteri ' + b + ' %' : '')));
        kn.appendChild(rund('dock', 'Till dockan', gor('return_to_base')));
        kn.appendChild(rund(st ? 'pause' : 'play', st ? 'Pausa' : 'Starta', gor(st ? 'pause' : 'start'), 'stor'));
        kn.appendChild(rund('locate', 'Hitta', gor('locate')));
        li.appendChild(kn);
        if (!sp.length) return;
        li.appendChild(el('div', 's3-grupp', 'Sugstyrka'));
        p = el('div', 's3-kallor');
        for (j = 0; j < sp.length; j++) (function (q) {
          p.appendChild(knapp('h3-scen' + (q === a.fan_speed ? ' vald' : ''), SUG[q] || q, function () { H.call('vacuum', 'set_fan_speed', {entity_id: id, fan_speed: q}); }));
        })(sp[j]);
        li.appendChild(p);
      })(l[i]);
      h.appendChild(li); e.appendChild(h);
    }};
  }
  function ritaVy(t) {
    if (!vy || drar) return;
    var x = vy === 'rum' ? vyRum(t) : vy === 'belysning' ? vyLjus() : vy === 'media' ? vyMedia() : vyDamm(), k = vy + x.k;
    if (k === sist.vy) return;
    sist.vy = k;
    var g = n.vy.querySelector('.s3-lista'), topp = g ? g.scrollTop : 0;
    tom(n.vy);
    x.rita(n.vy);
    g = n.vy.querySelector('.s3-lista');
    if (g) g.scrollTop = topp;
  }

  // MARK: - Vädret

  var vad = {yta: null, lager: null, dygn: null, dygnId: '', at: 0, timer: 0};
  var REGN = /rain|pouring|hail/, SNO = /snow/, ASKA = /lightning/;
  function blott(c) { return SNO.test(c) ? 'Snö' : ASKA.test(c) ? 'Åska' : REGN.test(c) ? (c === 'pouring' ? 'Skyfall' : 'Regn') : ''; }
  function sorten(c, mork) {
    if (ASKA.test(c)) return 'aska';
    if (SNO.test(c)) return 'sno';
    if (REGN.test(c)) return 'regn';
    if (c === 'fog') return 'dimma';
    if (c === 'clear-night' || (mork && c === 'sunny')) return 'natt';
    if (c === 'sunny') return 'sol';
    if (c === 'partlycloudy') return mork ? 'natt' : 'halvklart';
    return 'moln';
  }
  function timmar() {
    var f = H.prognos() || [], nu = Date.now() - 1800000;
    return f.filter(function (x) { return new Date(x.datetime).getTime() > nu; });
  }
  /** Vad som händer härnäst: när regnet eller snön slutar eller börjar (de närmaste 18 timmarna). */
  function nasta(w) {
    var f = timmar().slice(0, 18), nu = blott(w.state), i, d;
    function kl(x) { d = new Date(x.datetime); return tva(d.getHours()); }
    if (nu) {
      for (i = 0; i < f.length; i++) if (!blott(f[i].condition || '')) return {rad: 'till klockan ' + kl(f[i]), kort: 'Slutar vid ' + kl(f[i])};
      return {rad: 'hela dygnet', kort: 'Håller i sig'};
    }
    for (i = 0; i < f.length; i++) if (blott(f[i].condition || '') && new Date(f[i].datetime).getTime() > Date.now()) return {rad: blott(f[i].condition).toLowerCase() + ' från ' + kl(f[i]), kort: blott(f[i].condition) + ' från ' + kl(f[i]), komma: 1};
    d = new Date().getHours();
    return {rad: d < 10 ? 'i förmiddag' : d < 17 ? 'i eftermiddag' : 'i kväll', kort: f.length ? 'Inget regn på väg' : ''};
  }
  function beskriv(w, f) {
    var a = w.attributes || {}, lo = 99, hi = -99, mm = 0, i, d = [];
    for (i = 0; i < f.length && i < 24; i++) { if (f[i].temperature !== undefined) { lo = Math.min(lo, f[i].temperature); hi = Math.max(hi, f[i].temperature); } mm += +f[i].precipitation || 0; }
    if (hi > -99) d.push(Math.round(lo) === Math.round(hi) ? 'Runt ' + grad(lo) + ' det närmaste dygnet.' : 'Mellan ' + grad(lo) + ' och ' + grad(hi) + ' det närmaste dygnet.');
    if (mm >= 0.5) d.push(SNO.test(w.state) || hi < 0.5 ? 'Snö motsvarande ' + mm.toFixed(0) + ' mm vatten.' : 'Omkring ' + Math.max(1, Math.round(mm)) + ' mm regn.');
    var v = a.wind_speed !== undefined ? a.wind_speed * (/km/i.test(a.wind_speed_unit || 'km/h') ? 1 / 3.6 : 1) : null;
    if (v !== null) d.push(v < 3 ? 'Nästan ingen vind.' : v < 8 ? 'Lätt vind.' : v < 14 ? 'Det blåser en hel del.' : 'Hård vind, håll i mössan.');
    if (SNO.test(w.state)) d.push('Räkna med hala vägar.');
    else if (blott(w.state)) d.push('Ta med paraply.');
    return d.join(' ');
  }
  function mjuk(p) {
    var d = 'M' + p[0][0] + ' ' + p[0][1];
    for (var i = 0; i < p.length - 1; i++) {
      var a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)];
      d += 'C' + (b[0] + (c[0] - a[0]) / 6).toFixed(1) + ' ' + (b[1] + (c[1] - a[1]) / 6).toFixed(1) + ' ' + (c[0] - (e[0] - b[0]) / 6).toFixed(1) + ' ' +
        (c[1] - (e[1] - b[1]) / 6).toFixed(1) + ' ' + c[0] + ' ' + c[1];
    }
    return d;
  }
  function hamtaDygn() {
    var id = H.weatherId();
    if (!id || (vad.dygnId === id && Date.now() - vad.at < 1800000)) return;
    vad.at = Date.now();
    H.request({type: 'call_service', domain: 'weather', service: 'get_forecasts', target: {entity_id: id}, service_data: {type: 'daily'}, return_response: true}, function (err, res) {
      var r = !err && res && res.response && res.response[id];
      if (!r || !r.forecast) { vad.at = 0; return; }
      vad.dygn = r.forecast; vad.dygnId = id;
      if (vad.lager) ritaVader();
    });
  }
  /** Rutorna är frostat glas: fotot i liten, suddig version ligger som bakgrund på samma plats (ingen dyr oskärpa på plattan). */
  function glas(e, x, y, b, h) {
    e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.width = b + 'px'; e.style.height = h + 'px';
    e.style.backgroundImage = 'linear-gradient(135deg,rgba(34,54,76,.30),rgba(18,34,54,.50)),url("' + BAS + 'v-' + vad.sort + '-g.webp")';
    e.style.backgroundSize = '100% 100%,1920px 1200px';
    e.style.backgroundPosition = '0 0,' + (-x) + 'px ' + (-y) + 'px';
    return e;
  }
  function rorelse(s, v) {
    var i, e;
    function lager(cls, b) { e = el('div', 'v3-l ' + cls); if (b) e.style.backgroundImage = 'url("' + BAS + b + '")'; v.appendChild(e); return e; }
    if (s === 'sno') { lager('v3-s0', 'sno0.webp'); lager('v3-s1', 'sno1.webp'); lager('v3-s2', 'sno2.webp'); }
    if (s === 'regn' || s === 'aska') { lager('v3-r0', 'regn0.webp'); lager('v3-r1', 'regn1.webp'); }
    if (s === 'aska') {
      lager('v3-blank');
      for (i = 0; i < 2; i++) { e = el('img', 'v3-blixt v3-b' + i); e.src = BAS + 'blixt' + i + '.webp'; e.alt = ''; v.appendChild(e); }
      lager('v3-slo v3-mork', 'slojor.webp');
    }
    if (s === 'moln' || s === 'dimma' || s === 'halvklart') lager('v3-slo' + (s === 'dimma' ? ' v3-tat' : s === 'halvklart' ? ' v3-latt' : ''), 'slojor.webp');
    if (s === 'dimma') lager('v3-slo v3-tat v3-slo2', 'slojor.webp');
    if (s === 'sol') lager('v3-sol');
    if (s === 'natt') { lager('v3-st0', 'stjarnor.webp'); lager('v3-st1', 'stjarnor.webp'); lager('v3-fall'); }
  }
  function oppnaVader() {
    if (vad.lager) return;
    var id = H.weatherId(), w = id ? H.state(id) : null;
    if (!w) return;
    vad.sort = sorten(w.state, H.solNere());
    var foto = 'v-' + vad.sort + '.webp', l = vad.lager = el('div', 'v3');
    H.root.appendChild(l);
    vad.yta = el('div', 'v3-yta');
    l.appendChild(vad.yta);
    hamtaDygn();
    bild(foto, function () {   // sidan visas när fotot är framme, så att inget hoppar
      if (vad.lager !== l) return;
      var f = el('div', 'v3-foto');
      f.style.backgroundImage = 'url("' + BAS + foto + '")';
      vad.yta.appendChild(f);
      if (H.solNere() && vad.sort !== 'natt') vad.yta.appendChild(el('div', 'v3-skymning'));
      var r = el('div', 'v3-ror');
      rorelse(vad.sort, r);
      vad.yta.appendChild(r);
      vad.yta.appendChild(el('div', 'v3-skugga'));
      vad.inne = el('div', 'v3-inne');
      vad.yta.appendChild(vad.inne);
      ritaVader();
      skala();
      l.className = 'v3 on';
      matFart(l);
    });
  }
  /** Orkar plattan inte (under 18 bilder i sekunden) tas de tyngsta lagren bort. */
  function matFart(l) {
    if (!window.requestAnimationFrame) return;
    var a = 0, k = 0;
    setTimeout(function () {
      function steg(t) {
        if (vad.lager !== l) return;
        if (!a) a = t; else k++;
        if (t - a < 2000) { requestAnimationFrame(steg); return; }
        if (k / ((t - a) / 1000) < 18) l.className = 'v3 on lugn';
      }
      requestAnimationFrame(steg);
    }, 2500);
  }
  function ritaVader() {
    var id = H.weatherId(), w = id ? H.state(id) : null, v = vad.inne, i, e;
    if (!w || !v) return;
    var a = w.attributes || {}, f = timmar(), nu = nasta(w), d = new Date();
    tom(v);
    // Menyn till vänster
    var rad = glas(el('div', 'v3-rad'), 36, 36, 104, 1128);
    var kn = [['back', 'Tillbaka', stangVader], ['light', 'Ljus', 'belysning'], ['speaker', 'Musik', 'media'], ['camera', 'Kameror', 'kameror'], ['calendar', 'Kalender', 'kalender'], ['menu', 'Allt', 'alla']];
    for (i = 0; i < kn.length; i++) (function (k) {
      var b = knapp('v3-radk', '', function () { if (typeof k[2] === 'function') k[2](); else if (VYER[k[2]]) visaVy(k[2]); else { stangVader(); H.oppna(k[2]); } }, k[1]);
      b.appendChild(ikon(k[0]));
      rad.appendChild(b);
    })(kn[i]);
    v.appendChild(rad);
    e = el('div', 'v3-topp');
    e.appendChild(el('div', 'v3-plats', DAGAR[d.getDay()] + ' ' + d.getDate() + ' ' + MAN[d.getMonth()]));
    e.appendChild(el('div', 'v3-hem', 'Hemma'));
    v.appendChild(e);
    v.appendChild(el('div', 'v3-klocka', tva(d.getHours()) + ':' + tva(d.getMinutes())));
    // Rubriken
    e = el('div', 'v3-text v3-in1');
    var pill = glas(el('div', 'v3-pill', 'Väderprognos'), 196, 240, 220, 56);
    pill.className += ' v3-in1';
    v.appendChild(pill);
    e.appendChild(el('div', 'v3-rubrik', (H.WX[w.state] || w.state) + (nu.komma ? ',' : '')));
    e.appendChild(el('div', 'v3-rubrik', nu.rad));
    e.appendChild(el('div', 'v3-ingress', beskriv(w, f)));
    v.appendChild(e);
    // Timmarna med kurvan
    var P = [], N = 7, steg = f.length >= 19 ? 3 : f.length >= 13 ? 2 : 1;
    for (i = 0; i < f.length && P.length < N; i += steg) if (f[i].temperature !== undefined) P.push(f[i]);
    if (P.length > 2) {
      var kur = el('div', 'v3-kurva v3-in2'), B = 1140, lo = 99, hi = -99, pt = [], sx = (B - 120) / (P.length - 1);
      for (i = 0; i < P.length; i++) { lo = Math.min(lo, P[i].temperature); hi = Math.max(hi, P[i].temperature); }
      for (i = 0; i < P.length; i++) pt.push([Math.round(60 + i * sx), Math.round(130 - (hi === lo ? 0.5 : (P[i].temperature - lo) / (hi - lo)) * 100)]);
      var dd = mjuk(pt), sl = P.length - 1, sv = el('div', 'v3-svg');
      sv.innerHTML = '<svg width="' + B + '" height="250"><defs><linearGradient id="v3g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>' +
        '<path d="' + dd + 'L' + pt[sl][0] + ' 250L' + pt[0][0] + ' 250Z" fill="url(#v3g)"/><path class="v3-linje" d="' + dd + '"/>' +
        '<line x1="' + pt[0][0] + '" x2="' + pt[0][0] + '" y1="' + (pt[0][1] - 70) + '" y2="' + (pt[0][1] + 90) + '" stroke="#fff" stroke-width="2" opacity=".7"/><circle cx="' + pt[0][0] + '" cy="' + pt[0][1] + '" r="20" fill="#fff" opacity=".28"/><circle cx="' +
        pt[0][0] + '" cy="' + pt[0][1] + '" r="9" fill="#fff"/></svg>';
      for (i = 0; i < P.length; i++) {
        var g = el('div', 'v3-tim' + (i ? '' : ' nu')), dt = new Date(P[i].datetime), h = dt.getHours(), c = P[i].condition || '';
        g.style.left = (pt[i][0] - 75) + 'px';
        if (c === 'sunny' && (h < 5 || h > 21)) c = 'clear-night';
        g.appendChild(el('span', '', grad(P[i].temperature)));
        g.appendChild(ikon(H.wxIcon(c)));
        kur.appendChild(g);
        g = el('div', 'v3-kl' + (i ? '' : ' nu'), i ? tva(h) + ':00' : 'Nu');
        g.style.left = (pt[i][0] - 75) + 'px';
        kur.appendChild(g);
      }
      kur.appendChild(sv);
      v.appendChild(kur);
    }
    // Till höger: nu, och dagarna som kommer
    var K = glas(el('div', 'v3-kort v3-in1'), 1400, 190, 480, 300);
    e = el('div', 'v3-krub');
    e.appendChild(ikon('home'));
    e.appendChild(el('span', '', 'Ute hemma'));
    K.appendChild(e);
    K.appendChild(el('div', 'v3-grad', a.temperature !== undefined ? grad(a.temperature) + 'C' : '–'));
    var fk = [];
    if (a.wind_speed !== undefined) fk.push('Vind ' + Math.round(a.wind_speed * (/km/i.test(a.wind_speed_unit || 'km/h') ? 1 / 3.6 : 1)) + ' m/s');
    if (a.humidity !== undefined) fk.push('Fukt ' + Math.round(a.humidity) + ' %');
    if (a.apparent_temperature !== undefined) fk.unshift('Känns ' + grad(a.apparent_temperature));
    e = el('div', 'v3-fakta');
    for (i = 0; i < fk.length; i++) e.appendChild(el('span', '', fk[i]));
    K.appendChild(e);
    v.appendChild(K);
    var dag0 = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate(), D = (vad.dygnId === id && vad.dygn || []).filter(function (x) {
      var q = new Date(x.datetime);
      return q.getFullYear() * 400 + q.getMonth() * 31 + q.getDate() > dag0;
    }).slice(0, 4);
    for (i = 0; i < D.length; i++) {
      var q = new Date(D[i].datetime), kd = glas(el('div', 'v3-dag v3-in2'), 1400, 514 + i * 162, 480, 142), tx = el('div', 'v3-dagtx');
      tx.appendChild(el('div', 'v3-dagn', i ? DAGAR[q.getDay()] : 'I morgon'));
      tx.appendChild(el('div', 'v3-dags', H.WX[D[i].condition] || ''));
      kd.appendChild(tx);
      kd.appendChild(el('div', 'v3-dagt', grad(D[i].temperature)));
      if (D[i].templow !== undefined && D[i].templow !== null) kd.appendChild(el('div', 'v3-dagl', grad(D[i].templow)));
      kd.appendChild(ikon(H.wxIcon(D[i].condition)));
      v.appendChild(kd);
    }
    v.appendChild(el('div', 'v3-kalla', H.vaderKalla()));
    clearTimeout(vad.timer);
    vad.timer = setTimeout(ritaVader2, 60000);
  }
  function ritaVader2() { if (vad.lager && !document.hidden) { vad.inne.className = 'v3-inne still'; ritaVader(); } }   // var minut, utan att tona in igen
  function stangVader() {
    clearTimeout(vad.timer);
    var l = vad.lager;
    vad.lager = vad.yta = vad.inne = null;
    if (!l) return;
    l.className = 'v3';
    setTimeout(function () { if (l.parentNode) l.parentNode.removeChild(l); }, 350);
  }

  // MARK: - Hologrammet

  var hol = {yta: null, lager: null, lage: '', sist: 0, timer: 0, svar: false};
  var LAGEN = {listening: 'Lyssnar', thinking: 'Tänker', speaking: 'Pratar', idle: 'Redo'};
  var PROVA = ['Vad händer i kväll?', 'Hur blir vädret i morgon?', 'Släck i köket', 'Starta dammsugaren'];
  function holo(pa) {
    if (!pa) { stangHolo(); return; }
    hol.sist = Date.now();
    if (hol.lager) return;
    stangVader();
    hol.svar = false; hol.lage = '';
    var l = hol.lager = el('div', 'o3'), y = hol.yta = el('div', 'o3-yta'), i, e;
    l.appendChild(y);
    e = el('div', 'o3-scen'); e.style.backgroundImage = 'url("' + BAS + 'holo.webp")'; y.appendChild(e);
    e = el('div', 'o3-ring'); y.appendChild(e);
    e = el('img', 'o3-kagla'); e.src = BAS + 'kagla.webp'; e.alt = ''; y.appendChild(e);
    var upp = el('div', 'o3-upp'), fly = el('div', 'o3-fly');
    e = el('img', 'o3-uggla'); e.src = BAS + 'uggla-holo.webp'; e.alt = 'O.R.T.I. som hologram'; fly.appendChild(e);
    // ett ljust band som sveper över ugglan: fönstret flyttas nedåt och bilden i det lika mycket uppåt
    var sv = el('div', 'o3-svep'), si = el('img', 'o3-svepb'); si.src = BAS + 'uggla-sken.webp'; si.alt = ''; sv.appendChild(si); fly.appendChild(sv);
    upp.appendChild(fly);
    y.appendChild(upp);
    for (i = 0; i < 9; i++) { e = el('i', 'o3-korn'); e.style.left = (690 + (i * 211) % 540) + 'px'; e.style.animationDelay = (-i * 0.83).toFixed(2) + 's'; y.appendChild(e); }

    var t = el('div', 'o3-tid');
    t.appendChild(el('b', '', tva(new Date().getHours()) + ':' + tva(new Date().getMinutes())));
    y.appendChild(t);
    hol.jag = el('div', 'o3-bubbla o3-jag'); hol.jag.style.display = 'none'; y.appendChild(hol.jag);
    hol.orti = el('div', 'o3-bubbla o3-orti'); y.appendChild(hol.orti);
    bubbla(hol.orti, 'O.R.T.I.', 'Hej! Vad kan jag hjälpa dig med?');
    var p = el('div', 'o3-prova');
    p.appendChild(el('div', 'o3-prub', 'Prova att säga'));
    for (i = 0; i < PROVA.length; i++) (function (s) { p.appendChild(knapp('o3-pk', s, function () { H.fraga(s); })); })(PROVA[i]);
    y.appendChild(p);
    // Längst ner: läget, och ett fält att skriva i
    var b = el('div', 'o3-botten');
    var vag = el('div', 'o3-vag');
    for (i = 0; i < 9; i++) { e = el('i'); e.style.animationDelay = (-i * 0.17).toFixed(2) + 's'; vag.appendChild(e); }
    b.appendChild(vag);
    hol.status = el('div', 'o3-status', 'Redo');
    b.appendChild(hol.status);
    var inp = hol.inp = el('input', 'o3-inp');
    inp.type = 'text'; inp.placeholder = 'Skriv till O.R.T.I.'; inp.setAttribute('enterkeyhint', 'send');
    inp.onkeydown = function (ev) { hol.sist = Date.now(); if (ev.keyCode === 13) { ev.preventDefault(); var v = inp.value.trim(); inp.value = ''; if (v) H.fraga(v); } };
    b.appendChild(inp);
    y.appendChild(b);
    y.appendChild(knapp('o3-x', '✕', stangHolo, 'Stäng'));
    H.root.appendChild(l);
    skala();
    void l.offsetWidth;
    l.className = 'o3 on';
    clearInterval(hol.timer);
    hol.timer = setInterval(holoKoll, 500);
    holoKoll();
  }
  function bubbla(e, vem, text) {
    tom(e);
    e.appendChild(el('div', 'o3-vem', vem));
    e.appendChild(el('div', 'o3-text' + (text.length > 230 ? ' liten' : ''), text));
    e.style.display = '';
  }
  /** Läget (kärnan: lyssnar, tänker, pratar), och stäng en stund efter svaret när ingen skriver. */
  function holoKoll() {
    if (!hol.lager) return;
    var k = H.karna();
    if (k !== hol.lage) {
      hol.lage = k;
      txt(hol.status, LAGEN[k] || 'Redo');
      hol.lager.className = 'o3 on l-' + k;
    }
    if (k !== 'idle' || H.upptagen()) hol.sist = Date.now();
    var skriver = document.activeElement === hol.inp && hol.inp.value;
    if (!skriver && Date.now() - hol.sist > (hol.svar ? 20000 : 45000)) stangHolo();
  }
  /** Allt som sägs i samtalet (hemstyr.js say) syns också vid hologrammet. */
  function sagt(vem, text) {
    if (!hol.lager) return;
    hol.sist = Date.now();
    if (/^me/.test(vem)) {
      if (/wait/.test(vem)) return;
      bubbla(hol.jag, 'Du', text);
      bubbla(hol.orti, 'O.R.T.I.', '…');
    } else if (/wait/.test(vem)) bubbla(hol.orti, 'O.R.T.I.', '…');
    else { hol.svar = true; bubbla(hol.orti, 'O.R.T.I.', text); }
  }
  function stangHolo() {
    clearInterval(hol.timer);
    var l = hol.lager;
    hol.lager = hol.yta = hol.jag = hol.orti = hol.inp = null;
    if (!l) return;
    l.className = 'o3';
    setTimeout(function () { if (l.parentNode) l.parentNode.removeChild(l); }, 400);
  }

  return {
    rita: rita,
    /** Tillbaka: stänger hologrammet eller vädret; false om inget var öppet. */
    bakat: function () { if (hol.lager) { stangHolo(); return true; } if (vad.lager) { stangVader(); return true; } if (vy) { visaVy(''); return true; } return false; },
    stang: function () { stangHolo(); stangVader(); if (vy) { vy = ''; sist.rad = ''; tom(n.vy); klass(); } },
    /** Styrsidan 'belysning', 'media' eller 'stadning' ('' = hemmet). */
    vy: visaVy,
    /** Delen som är öppen i ett kort ovanpå (raden visar den). */
    rad: function (k) { if (k !== del) { del = k; if (n.rad && H) ritaRad(); } },
    holo: holo, sagt: sagt, vader: oppnaVader,
    oppet: function () { return hol.lager ? 'holo' : vad.lager ? 'vader' : ''; },
    /** För tester: visar vädersidan för ett visst väder. */
    glom: function () { vad.at = 0; }, _sort: sorten
  };
})();
