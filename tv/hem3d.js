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
  /* Kommer från Mac minin (tv/hemmet.js) innan den här filen laddas. Rummen i bilden: p = golvets hörn, c = mitten, l = ljusbildens plats [x, y, bredd, höjd] (tools/hem3d/lager.py) */
  var PLAN = window.HEM3D_HUS.plan, PLUPP = window.HEM3D_HUS.plupp;
  var H = null, n = {}, bilder = {}, sist = {}, lage = '', natt = null, drar = false, tid = 0, mer = null, st = null;   // mer = tilläggen i hem3d-mer.js, st = startsidan som går att ändra (hem3d-start.js)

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
  /** Lägenhetens bilder kommer från plattans kopia eller Mac minin, vädret och ugglan från repot (tv/hemmet.js). */
  function hamtaBild(b, namn) {
    Hemmet.adress(namn, function (url) { b._u = /^blob:/.test(url) ? url : ''; b.src = b._n && !/^(blob|data):/.test(url) ? url + '?f=' + b._n : url; }, true);
  }
  function bild(namn, klar, tyst) {   // tyst = bara förberedelse: säger inget om bilden inte går att hämta
    var b = bilder[namn];
    if (b && !tyst) b._tyst = false;
    if (!b) {
      b = bilder[namn] = new Image();
      b._tyst = !!tyst;
      b._v = [];
      b.onload = function () { b._ok = true; if (b._u) { URL.revokeObjectURL(b._u); b._u = ''; } var v = b._v; b._v = []; for (var i = 0; i < v.length; i++) v[i](); };
      b.onerror = function () {
        b._n = (b._n || 0) + 1;
        if (b._n < 5) { setTimeout(function () { hamtaBild(b, namn); }, 700 * b._n * b._n); return; }   // nätet kan hicka: samma väntan fortsätter
        delete bilder[namn];
        if (b._tyst) { inr.tyst = null; clearTimeout(inr.ft); inr.ft = setTimeout(forbered, 600000); return; }
        if (namn.indexOf('inred/') === 0) inrFel('Bilden ' + namn.slice(6) + ' gick inte att hämta' + (Hemmet.varfor() ? '. ' + Hemmet.varfor() : ''));
      };
      // Inredningen läser bildpunkterna. Alltid 'anonymous', även från samma adress: raw.githack (webbens Paddan-flik) skickar bilderna
      // vidare till GitHub, och utan den spärrar webbläsaren dem (Yuri 2026-12-29: "tainted by cross-origin data").
      if (!window.HEM3D_PAKET && /^https?:/.test(BAS)) b.crossOrigin = 'anonymous';
      hamtaBild(b, namn);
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
      if (Date.now() - svep.slut < 500) return;   // det var ett svep, inget tryck
      var r = n.hus.getBoundingClientRect(), x = (e.clientX - r.left) * W / r.width, y = (e.clientY - r.top) * H0 / r.height, a = traff(x, y);
      if (vy === 'el') { elTryck(x, y, a); return; }
      if (!a || iRum()) return;
      if (vy === 'stadning') { if (mer) mer.stadaVal(a); return; }   // väljer rum att städa
      if (vy && vy !== 'belysning') return;
      if (vy) tryckRum(a); else visaRum(a);   // på Ljus-sidan tänder och släcker trycket, på hemmet förstoras rummet
    };
    n.pluppar = el('div', 'h3-pluppar');
    n.hus.appendChild(n.pluppar);
    n.natled = el('div', 'h3-pluppar h3-natfel h3-natled');
    n.hus.insertBefore(n.natled, n.pluppar);
    n.natfel = el('div', 'h3-pluppar h3-natfel');
    n.hus.appendChild(n.natfel);
    n.elp = el('div', 'h3-elp');   // el och nätverk: uttag, knappar, router …
    n.hus.appendChild(n.elp);
    n.yta.appendChild(n.hus);

    var top = n.hej = el('div', 'h3-hej');
    n.datum = el('div', 'h3-datum');
    n.halsn = el('div', 'h3-halsning');
    top.appendChild(n.datum);
    top.appendChild(n.halsn);
    n.yta.appendChild(top);
    n.klocka = knapp('h3-klocka', '', function () { if (klv.pa) return; if (vy) visaVy(''); if (st && st.egen('klocka')) { st.oppna(); st.valj('klocka'); } else klValj(true); }, 'Klockan, tryck för att välja typsnitt och storlek');
    n.yta.appendChild(n.klocka);
    n.lage = knapp('h3-lage h3-glas', '', function () { H.bytLage(); }, 'Byt mellan ljust och mörkt');
    n.lage.appendChild(ikon('sun', 'sol')); n.lage.appendChild(ikon('moon', 'mane'));
    n.yta.appendChild(n.lage);
    n.gast = knapp('h3-lage h3-glas h3-gast', '', function () { H.oppna('gast'); }, 'Visa QR-koden för gäst-wifi');   // Yuri 2026-12-29: en ikon, koden först vid tryck
    n.gast.appendChild(ikon('wifi'));
    n.yta.appendChild(n.gast);
    n.snurra = knapp('h3-lage h3-glas h3-snurra', '', function () { snurra(1); }, 'Snurra lägenheten');
    n.snurra.appendChild(ikon('restart')); n.yta.appendChild(n.snurra);
    n.yta.addEventListener('touchstart', svepNed, {passive: true, capture: true}); n.yta.addEventListener('touchend', svepUpp, true);
    n.yta.addEventListener('mousedown', svepNed, true); document.addEventListener('mouseup', svepUpp, true);
    n.batt = el('div', 'h3-batt');
    n.yta.appendChild(n.batt);

    n.rad = el('div', 'h3-rad h3-glas');
    n.yta.appendChild(n.rad);
    n.vader = knapp('h3-kort h3-glas h3-vader', '', oppnaVader, 'Visa vädret');
    n.yta.appendChild(n.vader);
    n.inne = el('div', 'h3-kort h3-glas h3-inne');
    n.yta.appendChild(n.inne);

    n.media = el('div', 'h3-kort h3-glas h3-media');
    n.yta.appendChild(n.media);
    n.botten = el('div', 'h3-botten');
    n.slack = knapp('h3-pill h3-glas', '', slackAllt);
    n.botten.appendChild(n.slack);
    n.yta.appendChild(n.botten);
    n.vy = el('div', 's3-vy');
    n.yta.appendChild(n.vy);
    mer = window.Hem3DMer ? window.Hem3DMer(verktyg()) : null;
    if (mer) { mer.bygg(); for (var v in mer.VYER) VYER[v] = mer.VYER[v]; }
    st = window.Hem3DStart ? window.Hem3DStart(verktyg()) : null;
    if (st) st.bygg();
    root.appendChild(n.lager);
    window.addEventListener('resize', skala);
  }
  /** Det tilläggen (hem3d-mer.js) behöver härifrån. */
  function verktyg() {
    return {n: n, el: el, knapp: knapp, ikon: ikon, tom: tom, txt: txt, tva: tva, PLAN: PLAN, DAGAR: DAGAR, MAN: MAN, rumNamn: rumNamn, lampor: lampor, ids: ids, visaVy: visaVy, snurra: snurra, klass: klass,
      H: function () { return H; }, vy: function () { return vy; }, sida: function () { return sida; }, rita: function () { if (H) rita(H); },
      // till hem3d-start.js
      BAS: BAS, KLF: KLF, DAMM: DAMM, natt: function () { return !!natt; }, mer: function () { return mer; }, reglage: reglage, dorrkamera: dorrkamera, zooma: zooma, klNu: klNu, klLagg: klLagg, klPa: function () { return klv.pa; },
      klOm: function () { sist.kl = ''; klLagg(); }, klHojd: function () { return Math.round(klNu().s * 1.1); }, glomSkyltar: function () { sist.pluppar = ''; }, omSkyltar: function () { ritaPluppar(temperaturer()); }, glomRad: function () { sist.rad = ''; }, radAlla: function () { return radAlla; },
      dra: function (v) { drar = v; }, slappSvep: function () { svep.pa = false; },
      glom: function () { var k; for (k in sist) if (k !== 'batt') sist[k] = ''; },
      bytInredning: function (a) { inr.angra.push(kopia(H.inredning())); if (inr.angra.length > 40) inr.angra.shift(); inr.val = vagg.val = ''; H.sparaInredning(kopia(a)); rita(H); }};
  }
  function skala() {
    if (!n.lager || !n.lager.parentNode) return;
    var h = n.lager.parentNode.clientHeight || 1200, k = Math.min(1, h / 1200), t = k < 0.999 ? 'scale(' + k.toFixed(4) + ')' : '';
    var y = [n.yta, vad.yta, hol.yta];
    for (var i = 0; i < y.length; i++) if (y[i]) y[i].style.transform = t;
  }

  // MARK: - Snurra lägenheten (Yuri 2026-12-30: "3d modellen av lägenheten ska kunna snurra så att jag ser alla väggar")
  // Lägenheten finns färdigritad från fyra håll. Kameran och solen vrids lika mycket, så möblernas bilder räcker: de visas bara vridna.
  // PLAN, HEM3D_INRED.q och .ljus byts mot sidans egna, och bilderna i inred/ heter s1-…, s2-… och s3-….
  var sida = 0, forst = null, svep = {pa: false, x: 0, y: 0, slut: 0};
  function sidfil(namn) { return 'inred/' + (sida ? 's' + sida + '-' : '') + namn; }
  function minnsForst() { var d = window.HEM3D_INRED, a; if (!forst) { forst = {q: d.q, ljus: d.ljus, plan: {}}; for (a in PLAN) if (PLAN[a].n) forst.plan[a] = {p: PLAN[a].p, c: PLAN[a].c, n: PLAN[a].n}; } }
  function satSida(k) {
    var a, q, d = window.HEM3D_INRED;
    k = ((k % 4) + 4) % 4;
    if (!d || !d.sidor || d.sidor.length < 3 || k === sida) return false;
    minnsForst();
    q = k ? d.sidor[k - 1] : forst; sida = k; d.q = q.q; d.ljus = q.ljus;
    for (a in q.plan) { PLAN[a].p = q.plan[a].p; PLAN[a].c = q.plan[a].c; PLAN[a].n = q.plan[a].n; }
    sist.hus = sist.nara = sist.pluppar = sist.vy = sist.elp = ''; vagg.nyckel = ''; planNu();
    return true;
  }
  /** Kör f som om lägenheten var vriden till sidan k, utan att något på skärmen ändras. */
  function iSida(k, f) {
    var d = window.HEM3D_INRED, s0 = sida, q0 = d.q, l0 = d.ljus, q;
    if (k === sida) return f();
    minnsForst();
    q = k ? d.sidor[k - 1] : forst;
    sida = k; d.q = q.q; d.ljus = q.ljus;
    try { return f(); } finally { sida = s0; d.q = q0; d.ljus = l0; }
  }
  function sidnyckel() { return sida + (morkBild() ? 'n' : 'd') + egen(); }
  /** När ingen rör plattan ritas de andra sidorna i förväg, en i taget och i små bitar, så att snurran går direkt (2026-12-31: 5,1 s väntan på plattan). */
  function forbered() {
    var d = window.HEM3D_INRED, i, k = -1, o = [1, 3, 2];
    clearTimeout(inr.ft);
    if (!H || inr.fel || inr.data !== 2 || !d || !d.sidor || d.sidor.length < 3) return;
    if (document.hidden || drar || svep.vantar || svep.tona || inr.jobb || inr.tyst || vy === 'rum' || vy === 'inred' || Date.now() - inr.ror < 5000) { inr.ft = setTimeout(forbered, 5000); return; }
    for (i = 0; i < 3 && k < 0; i++) (function (x) {
      var f = inr.klara['sida' + x];
      if (!f || f.nyckel !== iSida(x, sidnyckel)) k = x;
    })((sida + o[i]) % 4);
    if (k < 0) return;
    iSida(k, function () {
      tanda().forEach(function (l) { if (d.ljus[l[0]]) bild(ljusfil(l[0]), function () {}, true); });
      satthop('', function () { inr.ft = setTimeout(forbered, 1500); }, true);
    });
  }
  function snurra(steg) {
    if (drar || svep.vantar) return;
    inrLadda(function () {
      svep.vantar = true; n.hus.style.opacity = '0'; if (n.ram) n.ram.style.opacity = '0';
      setTimeout(function () {   // byt håll medan bilden är borta, tona in den när den är klar
        svep.vantar = false; svep.tona = true; svep.varv = 0; clearTimeout(svep.t); svep.t = setTimeout(vantaIn, 2500);
        if (satSida(sida + steg)) { klass(); rita(H); } else tonaIn();
      }, 220);
    });
  }
  function vantaIn() { if (inr.jobb && ++svep.varv < 8) svep.t = setTimeout(vantaIn, 1500); else tonaIn(); }   // ritas den än? visa inte den gamla sidan under tiden
  function tonaIn() { if (!svep.tona) return; svep.tona = false; clearTimeout(svep.t); n.hus.style.opacity = ''; if (n.ram) n.ram.style.opacity = ''; }
  function svepNed(ev) {
    inr.ror = Date.now();   // dra i sidled på lägenheten (inte på en möbel) snurrar den
    var t = ev.touches ? ev.touches[0] : ev;
    svep.pa = !!t && !(ev.touches && ev.touches.length > 1) && (!vy || vy === 'rum' || vy === 'inred' || vy === 'belysning') && (n.hus.contains(ev.target) || ev.target === n.ram);
    if (svep.pa) { svep.x = t.clientX; svep.y = t.clientY; }
  }
  function svepUpp(ev) {
    var t = ev.changedTouches ? ev.changedTouches[0] : ev, dx = t ? t.clientX - svep.x : 0;
    if (!svep.pa) return;
    svep.pa = false;
    if (drar || Math.abs(dx) < 90 || Math.abs(dx) < 1.5 * Math.abs(t.clientY - svep.y)) return;
    svep.slut = Date.now(); snurra(dx > 0 ? -1 : 1);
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
  function laggLjus(g, grund, ljus, ruta, z, x0, y0, mask) {
    var eget = typeof grund !== 'string', bg = eget ? grund : bilder[grund];
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, ruta[2], ruta[3]);
    if (eget) g.drawImage(bg, 0, 0, ruta[2], ruta[3]); else g.drawImage(bg, 0, ruta[1], ruta[2], ruta[3] - ruta[1]);
    g.globalCompositeOperation = 'lighter';   // ljus läggs ihop, som riktiga lampor
    var till = g, sv = eget && ljus.length && bg.svart, c = null;   // svarta möbler lyser inte upp som en vit vägg: ljuset läggs ihop för sig och dämpas där
    if (sv) { c = duk(ruta[2], ruta[3]); g = c.getContext('2d'); g.globalCompositeOperation = 'lighter'; }
    for (var k = 0; k < ljus.length; k++) {
      var b = HEM3D_INRED.ljus[ljus[k][0]];
      if (!b) continue;
      g.globalAlpha = ljus[k][1] * (morkBild() ? 1 : 0.42);
      if (eget && bg.nyljus && ljus[k][0] === 'tv' && vagg.lg['vardagsrum-hall']) continue;   // tv:n satt på den väggen
      if (eget && bg.nyljus && bg.nyljus.rum[ljus[k][0]]) { g.drawImage(nyttLjus(bg.nyljus, ljus[k][0], z, x0, y0), 0, 0); continue; }   // väggar har flyttats: ljuset räknas ut
      g.drawImage(bilder[ljusfil(ljus[k][0])], (b[0] - x0) * z, (b[1] - y0) * z, b[2] * z, b[3] * z);
    }
    if (sv) { g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(sv, 0, 0); g = till; g.globalAlpha = 1; g.drawImage(c, 0, 0); }
    // 'lighter' får inte lysa upp det genomskinliga runt huset
    if (eget) lampsken(g, ljus, z, x0, y0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-in';
    if (mask) g.drawImage(bilder[mask], 0, ruta[1], ruta[2], ruta[3] - ruta[1]); else g.drawImage(bg, 0, 0, ruta[2], ruta[3]);
    // höga möbler (garderob, våningssäng) når över väggarna: det som masken tog läggs tillbaka
    if (mask && eget && bg.hoga) { g.globalCompositeOperation = 'destination-over'; g.drawImage(bg.hoga, 0, 0); }
  }
  function ljusfil(a) { return sidfil('l-' + a + '.webp'); }
  function ritaHus() {
    var ljus = tanda(), i;
    if (!window.HEM3D_INRED) ljus = [];   // lampskenet ligger i samma fil som möblerna
    var eget = egen(), nyckel = sida + lage + JSON.stringify(ljus) + eget;
    if (nyckel === sist.hus) return;
    sist.hus = nyckel;
    var grund = morkBild() + JSON.stringify(H.inredning());
    if (grund !== inr.grund) { inr.grund = grund; inr.tyst = null; }   // det som förbereds stämmer inte längre
    var behov = [sidfil('tom-' + (lage === 'natt' ? 'k' : 'd') + '.webp')], kvar;   // tomma rum tills den egna inredningen är klar
    for (i = 0; i < ljus.length; i++) if (HEM3D_INRED.ljus[ljus[i][0]]) behov.push(ljusfil(ljus[i][0]));
    kvar = behov.length + (eget ? 1 : 0);
    var egenbild = null;
    if (eget) satthop('', function (c) { egenbild = c; klar(); });
    function klar() {
      if (--kvar > 0 || sist.hus !== nyckel) return;
      var bak = n.dukar[1 - n.fram], fram = n.dukar[n.fram], g = bak.getContext('2d');
      laggLjus(g, egenbild || behov[0], ljus, [0, 0, W, H0], 1, 0, 0);
      n.fram = 1 - n.fram;
      bak.className = 'h3-duk fram';
      fram.className = 'h3-duk';
      if (!iRum()) tonaIn();
      clearTimeout(inr.ft); inr.ft = setTimeout(forbered, 8000);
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

  var radAlla = [];
  function ritaRad() {
    var g = H.grupper(), rad = [['home', 'Hem', 'hem'], ['light', 'Ljus', 'belysning'], ['speaker', 'Musik', 'media'], ['vacuum', 'Städa', 'stadning'], ['camera', 'Kameror', 'kameror'], ['people', 'Hemma', 'hemma'],
      ['calendar', 'Kalender', 'kalender'], ['lista', 'Lista', 'lista'], ['apps', 'Appar', 'appar'], ['menu', 'Allt', 'alla'], ['gear', 'Anpassa', '']], k = '', i, vis = [];
    for (i = 0; i < rad.length; i++) {
      var x = rad[i][2];
      if ((x && x !== 'alla' && x !== 'hem' && x !== 'kalender' && x !== 'lista' && !H.finns(x, g)) || (x === 'kalender' && !H.calendars().length) || (x === 'lista' && !mer)) continue;
      vis.push(rad[i]);
    }
    radAlla = vis; if (st) vis = st.meny(vis);
    for (i = 0; i < vis.length; i++) k += vis[i][0];
    // Hur många som är hemma, som siffran på en app (Yuri 2026-12-31): ansiktena syns först när man trycker på Hemma
    var antal = H.folk().filter(function (p) { return p.hemma; }).length;
    k += vy + del + '|' + antal;
    if (k === sist.rad) return;
    sist.rad = k;
    var hojd = Math.min(100, Math.floor(900 / vis.length));
    tom(n.rad); n.rad._p = '';
    for (i = 0; i < vis.length; i++) (function (r) {
      var b = knapp('h3-radk' + (r[2] === (del || vy || 'hem') ? ' vald' : ''), '', function () {
        if (r[2] === 'hem') visaVy(''); else if (VYER[r[2]]) visaVy(r[2]); else if (r[2]) H.oppna(r[2]); else H.anpassa();
      }, r[2] === 'hemma' ? 'Hemma, ' + (antal || 'ingen') + ' just nu' : r[1]);
      b.style.height = hojd + 'px';
      b.appendChild(ikon(r[0]));
      b.appendChild(el('span', 'h3-radt', r[1]));
      if (r[2] === 'hemma' && antal) b.appendChild(el('span', 'h3-antal', String(antal)));
      n.rad.appendChild(b);
    })(vis[i]);
  }

  /** Väderrutans rörelse (Yuri 2026-12-30: "animerade så som regn är"): små lager som bara flyttas eller tonas, så att plattan orkar. */
  function rorelseLiten(s, f) {
    function l(cls, fil) { var e = el('div', 'h3-vl ' + cls); if (fil) e.style.backgroundImage = 'url("' + BAS + fil + '")'; f.appendChild(e); }
    if (s === 'sno') { l('h3-vs0', 'sno1.webp'); l('h3-vs1', 'sno2.webp'); }
    if (s === 'regn' || s === 'aska') { l('h3-vr0', 'regn0.webp'); l('h3-vr1', 'regn1.webp'); }
    if (s === 'aska') l('h3-vblank');
    if (s === 'moln' || s === 'dimma' || s === 'halvklart' || s === 'sol' || s === 'natt') l('h3-vmoln' + (s === 'dimma' ? ' tat' : s === 'sol' || s === 'natt' ? ' latt' : ''), 'slojor.webp');
    if (s === 'sol' || s === 'halvklart') l('h3-vsol');
    if (s === 'natt') { l('h3-vst', 'stjarnor.webp'); l('h3-vst b', 'stjarnor.webp'); l('h3-vfall'); }
  }
  /** Orkar plattan inte rörelsen stannar den, så att tryck alltid går fort. */
  function provaFart(f) {
    if (!window.requestAnimationFrame) return;
    setTimeout(function () {
      var a = 0, k = 0;
      function steg(t) {
        if (!f.parentNode || !f.offsetWidth) return;
        if (!a) a = t; else k++;
        if (t - a < 2000) { requestAnimationFrame(steg); return; }
        if (k / ((t - a) / 1000) < 15) f.className = 'h3-vfoto stilla';
      }
      requestAnimationFrame(steg);
    }, 9000);
  }
  function ritaVaderkort() {
    var id = H.weatherId(), w = id ? H.state(id) : null, at = w ? w.attributes || {} : {}, nu = w ? nasta(w) : null;
    var sort = w ? sorten(w.state, H.solNere()) : '', k = w ? w.state + at.temperature + (nu ? nu.kort : '') + sort : '-';
    if (k === sist.vader) return;
    sist.vader = k;
    tom(n.vader);
    n.vader.style.display = w ? '' : 'none';
    if (!w) return;
    var f = el('div', 'h3-vfoto');   // samma foto som när vädret är öppet (Yuri 2026-12-30)
    var fb = el('div', 'h3-vbild'); fb.style.backgroundImage = 'url("' + BAS + 'v-' + sort + '-l.webp")'; f.appendChild(fb);
    rorelseLiten(sort, f); n.vader.appendChild(f); provaFart(f);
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
      n.inne.style.display = '';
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
    if (mer) { n.inne.style.display = 'none'; return; }   // de som är hemma har en egen ruta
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

  /** Högtalargruppen visas med rummen den hörs i (Köket och Matsal), allt annat med sitt namn. */
  function varNamn(s) { return (mer && mer.musRumNamn && mer.musRumNamn(s)) || H.name(s); }
  function ritaMedia() {
    var g = H.grupper().media_player || [], s = null, i;
    var sp = mer && mer.musSpelar ? mer.musSpelar() : '';   // rätt högtalare när flera säger att de spelar
    for (i = 0; i < g.length && !s; i++) if (g[i].state === 'playing') s = g[i];
    if (s && sp && /spotify/i.test((s.attributes.app_name || '') + s.entity_id)) for (i = 0; i < g.length; i++) if (g[i].entity_id === sp) s = g[i];
    for (i = 0; i < g.length && !s; i++) if (g[i].state === 'paused') s = g[i];
    var at = s ? s.attributes || {} : {}, art = s ? H.artUrl(s) : '', t = s ? at.media_title || at.app_name || H.name(s) : 'Musik';
    var u = s ? [at.media_artist, varNamn(s)].filter(function (x) { return x && x !== t; }).join(', ') : '', k = t + u + art + (s ? s.state : '') + (st && st.pa());
    n.media.style.display = g.length ? '' : 'none';
    if (k === sist.media) return;
    sist.media = k;
    // Tre storlekar (Yuri 2026-12-31): en liten knapp när inget spelas, stor med omslaget när något spelas, mellan när det är pausat
    var stl = !s ? ' liten' : s.state === 'playing' ? ' stor' : '';
    if (st && st.pa()) stl = ' stor';   // medan man ändrar: så stor som den blir när något spelas
    if (stl !== sist.mediaStl) { n.media.className = 'h3-kort h3-glas h3-media' + stl; if (sist.mediaStl !== undefined) { void n.media.offsetWidth; n.media.className += ' vaxla'; } sist.mediaStl = stl; }
    n.media.setAttribute('role', 'button'); n.media.setAttribute('aria-label', s ? t : 'Inget spelas, välj musik eller tv');
    tom(n.media);
    n.media.onclick = function () { valdM = s ? s.entity_id : ''; visaVy('media'); };
    var o = el('div', 'h3-omslag');
    if (art) { var im = el('img'); im.src = art; im.alt = ''; im.onerror = function () { tom(o); o.appendChild(ikon(H.kind(s))); }; o.appendChild(im); }
    else o.appendChild(ikon(s ? H.kind(s) : 'speaker'));
    n.media.appendChild(o);
    var tx = el('div', 'h3-rumtx');
    tx.appendChild(el('div', 'h3-rumnamn', t));
    if (u) tx.appendChild(el('div', 'h3-under', u));
    n.media.appendChild(tx);
    if (s) {
      var b = knapp('h3-spela', '', function () { H.call('media_player', 'media_play_pause', {entity_id: s.entity_id}); }, s.state === 'playing' ? 'Pausa' : 'Spela');
      b.appendChild(ikon(s.state === 'playing' ? 'pause' : 'play'));
      n.media.appendChild(b);
    }
  }

  /** Lapparna på lägenheten: rum där något är på eller som har en temperatur. */
  /** Det som är på i rummet: [[symbol, text], …]. Högtalare och tv som bara väntar räknas inte som musik. */
  function rumPa(a) {
    var m = H.saker(a), l = H.rumLjus(a), med = m.media || [], ut = [], musik = 0;
    (m.sakerhet || []).forEach(function (s) { if (H.isOn(s)) ut.push(['smoke', 'larmar']); });
    if (l.n) ut.push(['light', l.n > 1 ? l.n + ' lampor' : '1 lampa']);
    med.forEach(function (s) { if (H.kind(s) === 'tv' && H.isOn(s)) ut.push(['tv', H.name(s)]); });
    med.forEach(function (s) { if (H.kind(s) !== 'tv' && s.state === 'playing' && !musik++) ut.push(['speaker', 'musik']); });
    (m.stadning || []).forEach(function (s) { if (H.isOn(s)) ut.push(['vacuum', s.state === 'returning' ? 'på väg hem' : 'städar']); });
    (m.flaktar || []).forEach(function (s) { if (H.isOn(s)) ut.push(['fan', H.name(s)]); });
    return ut;
  }
  var matare = null, skyltar = [];   // skyltar: rutorna som ligger ute, [x, y, b, h] på lägenhetens duk
  function textbredd(t, font, familj) {
    if (!matare) { matare = duk(1, 1).getContext('2d'); matare._f = window.getComputedStyle(n.yta).fontFamily; }
    matare.font = font + ' ' + (familj || matare._f);
    return Math.ceil(matare.measureText(t).width);
  }
  /** Den lediga plats som ligger närmast den tänkta. lagda = [x, y, b, h] som redan ligger där, prickar = rummens mitt (täcks helst inte). */
  function ledigPlats(x, y, w, h, lagda, prickar) {
    var bast = null, bp = 1e9, i, dx, dy, q, v, u, p;
    for (dy = -480; dy <= 480; dy += 20) for (dx = -240; dx <= 240; dx += 40) {
      p = Math.abs(dy) + Math.abs(dx) * 1.2;
      if (p >= bp) continue;
      v = Math.max(8, Math.min(W - w - 8, x + dx)); u = Math.max(8, Math.min(H0 - h - 8, y + dy));
      for (i = 0; i < lagda.length; i++) { q = lagda[i]; if (v < q[0] + q[2] + 8 && v + w + 8 > q[0] && u < q[1] + q[3] + 8 && u + h + 8 > q[1]) break; }
      if (i < lagda.length) continue;
      for (i = 0; i < prickar.length; i++) { q = prickar[i]; if (q[0] > v - 14 && q[0] < v + w + 14 && q[1] > u - 14 && q[1] < u + h + 14) p += 120; }
      if (p < bp) { bp = p; bast = [v, u]; }
    }
    return bast || [Math.max(8, Math.min(W - w - 8, x)), y];
  }
  /** Skyltarna: varje rum där något är på visar vad (Yuri 2026-12-31: "så som kök visas visa vad som är på i de olika rum"). */
  function ritaPluppar(t) {
    var l = [], a, i, v0 = st ? st.skylt() : null, tx0 = st ? st.skyltText() : {f: '', w: 0, z: 1, s: 1};   // v0 = vad han valt att skyltarna visar
    for (a in PLUPP) if (PLUPP.hasOwnProperty(a) && PLAN[a]) {
      var pa = rumPa(a), tp = t.per[a] && (!v0 || v0.temp) ? grad(t.per[a].v, 1) : '';
      if (v0) pa = pa.filter(function (q) { return q[0] === 'light' ? v0.lampor : q[0] === 'tv' || q[0] === 'speaker' ? v0.musik : true; });
      var namn = [!v0 || v0.namn ? rumNamn(a) : '', tp].filter(Boolean).join(' ');
      if ((pa.length || (tp && !(v0 && v0.pa)))) l.push([a, pa, namn]);
    }
    var k = JSON.stringify([l, tx0]);
    if (k === sist.pluppar) return;
    sist.pluppar = k;
    tom(n.pluppar);
    var lagda = [], prickar = l.map(function (r) { return PLAN[r[0]].c; });
    for (i = 0; i < l.length; i++) {
      var r = l[i], c = PLAN[r[0]].c, on = r[1].length > 0, x = c[0] + (sida ? (c[0] - 690) * 0.15 : PLUPP[r[0]][0]), y = c[1] + (sida ? (c[1] < 640 ? -90 : 60) : PLUPP[r[0]][1]);
      var ic = on ? r[1].map(function (q) { return q[0]; }).filter(function (q, j, m) { return m.indexOf(q) === j; }).slice(0, 4) : ['home'];
      var under = r[1].map(function (q) { return q[1]; }).join(', ').replace(/^./, function (q) { return q.toUpperCase(); }), h = on ? 72 : 60;
      var w = 7 + ic.length * 52 + 5 + Math.min(300, Math.max(r[2] ? textbredd(r[2], (tx0.w || 600) + ' ' + 24 * tx0.z + 'px', tx0.f) : 0, under ? textbredd(under, (tx0.w || 500) + ' ' + 19 * tx0.z + 'px', tx0.f) : 0)) + 24, bw = w;
      w *= tx0.s; h *= tx0.s;
      var v = ledigPlats(x - w / 2, y - h / 2, w, h, lagda, prickar);
      lagda.push([v[0], v[1], w, h]);
      var my = v[1] + h / 2, led = el('div', 'h3-led'), px = Math.max(v[0] + 30, Math.min(v[0] + w - 30, c[0])), vag = Math.abs(px - c[0]) > 1;
      led.style.left = px + 'px'; led.style.top = Math.min(my, c[1]) + 'px'; led.style.height = Math.abs(my - c[1]) + 'px';
      n.pluppar.appendChild(led);
      if (vag) { led = el('div', 'h3-led vag'); led.style.left = Math.min(px, c[0]) + 'px'; led.style.top = c[1] + 'px'; led.style.width = Math.abs(px - c[0]) + 'px'; n.pluppar.appendChild(led); }
      var p = el('div', 'h3-punkt' + (on ? ' on' : ''));
      p.style.left = (c[0] - 13) + 'px'; p.style.top = (c[1] - 13) + 'px';
      n.pluppar.appendChild(p);
      var e = (function (a2) { return knapp('h3-lapp' + (on ? ' on' : ''), '', function () { visaRum(a2); }, r[2] + (under ? ', på: ' + under : '')); })(r[0]);
      e.style.left = v[0] + 'px'; e.style.top = v[1] + 'px'; e.style.width = bw + 'px';
      if (tx0.s !== 1) { e.style.transformOrigin = '0 0'; e.style.transform = 'scale(' + tx0.s + ')'; }
      if (tx0.f) { e.style.fontFamily = tx0.f; e.style.fontWeight = tx0.w || ''; }
      ic.forEach(function (q) { e.appendChild(ikon(q)); });
      var tx = el('div', 'h3-lapptx'); if (r[2]) { tx.appendChild(el('div', '', r[2])); if (tx0.z !== 1) tx.lastChild.style.fontSize = 24 * tx0.z + 'px'; } if (under) { tx.appendChild(el('div', 'h3-lappu', under)); if (tx0.z !== 1) tx.lastChild.style.fontSize = 19 * tx0.z + 'px'; }
      e.appendChild(tx);
      n.pluppar.appendChild(e);
    }
    skyltar = lagda;
  }

  function klocka() {
    if (!n.klocka) return;
    klLagg();
    var d = new Date(), h = d.getHours();
    txt(n.klocka, tva(h) + ':' + tva(d.getMinutes()));
    txt(n.datum, DAGAR[d.getDay()] + ' ' + d.getDate() + ' ' + MAN[d.getMonth()]);
    txt(n.halsn, iRum() ? rumNamn(rumA) : vy ? VYER[vy] : h < 5 ? 'God natt' : h < 10 ? 'God morgon' : h < 17 ? 'God dag' : 'God kväll');
    var b = H.batteri();
    if (sist.batt !== b) { sist.batt = b; n.batt.innerHTML = b.indexOf('⚡') < 0 ? b : b.replace('⚡', '') + ', laddar'; }
  }
  // MARK: - Klockan (Yuri 2026-12-31: "jag ska kunna välja font och storlek på klockan så som på en iphone")
  // Tryck på klockan: typsnitten i en ruta, och klockan får en ram med ett handtag att dra i. Sparas i Prefs 'hus.klocka' ({f, s}, i valvet).
  // [id, namn, typsnitt, tjocklek, bredden på "00:00" i em, bokstavsavstånd i em]. Typsnitten ligger i hem3d.css (bara siffrorna, OFL).
  var KLF = [['rak', 'Rak', 'Inter', 600, 2.63, -0.038], ['tunn', 'Tunn', 'Inter', 200, 2.63, -0.03], ['rund', 'Rund', 'Klocka rund', 400, 2.61, -0.01], ['serif', 'Bok', 'Klocka serif', 400, 2.22, 0],
    ['smal', 'Smal', 'Klocka smal', 400, 2.38, 0], ['sten', 'Schablon', 'Klocka sten', 400, 2.3, 0], ['slab', 'Kraftig', 'Klocka slab', 400, 2.55, 0], ['orb', 'Rymd', 'Klocka orb', 400, 3.47, -0.02]];
  var KLMIN = 64, KLSTD = 104, klv = {pa: false, f: '', s: 0, t: 0};
  function klNu() {
    var p = H && (st && st.klPref() || H.pref('hus.klocka')) || {}, id = klv.pa ? klv.f : p.f, f = KLF[0], i;
    for (i = 0; i < KLF.length; i++) if (KLF[i][0] === id) f = KLF[i];
    var max = Math.floor(520 / f[4]);   // längre åt vänster når den lägenheten
    return {f: f, max: max, s: Math.max(KLMIN, Math.min(max, Math.round((klv.pa ? klv.s : +p.s) || KLSTD)))};
  }
  /** Klockan, batteriet under den och de runda knapparna: en bred klocka får knapparna under sig. På de andra sidorna är den som mest i vanlig storlek. */
  function klLagg() {
    if (!n.klocka || !n.gast) return;
    var k = klNu(), f = k.f, s = vy ? Math.min(k.s, KLSTD, Math.floor(300 / f[4])) : k.s, nyckel = f[0] + s + klv.pa + (st && !vy ? st.klNyckel() : ''), i;
    if (nyckel === sist.kl) return;
    sist.kl = nyckel;
    var h = Math.round(s * 1.1), bred = s * f[4] > 304 && !(st && st.egen('klocka')), c = n.klocka.style, kn = [n.lage, n.gast, n.snurra];
    c.fontFamily = "'" + f[2] + "', Inter, sans-serif"; c.fontWeight = f[3]; c.fontSize = s + 'px'; c.lineHeight = c.height = h + 'px'; c.letterSpacing = (f[5] * s).toFixed(1) + 'px';
    if (!st || !st.egen('klocka')) n.batt.style.top = 36 + h + 'px';
    if (!st || !st.egen('knappar')) for (i = 0; i < 3; i++) { kn[i].style.top = bred ? 36 + h + 46 + 'px' : ''; kn[i].style.right = bred ? 42 + i * 92 + 'px' : ''; }
  }
  function klSpara() { H.sparaPref('hus.klocka', {f: klv.f, s: klv.s}); if (st) st.klSpar({f: klv.f, s: klv.s}); }
  function klValj(pa) {
    if (pa === klv.pa || !n.klocka) return;
    var k = klNu();
    clearTimeout(klv.t);
    klv.pa = pa; klv.f = k.f[0]; klv.s = k.s;
    if (!pa) { drar = false; [n.klbak, n.klram, n.klruta].forEach(function (e) { if (e && e.parentNode) e.parentNode.removeChild(e); }); n.klram = null; n.klocka.className = 'h3-klocka'; klLagg(); return; }
    n.klocka.className = 'h3-klocka valj';
    n.klbak = el('div', 'h3-klbak'); n.klbak.onclick = function () { klValj(false); }; n.yta.appendChild(n.klbak);
    n.klram = el('div', 'h3-klram'); var g = el('div', 'h3-klgrepp'); n.klram.appendChild(g); n.yta.appendChild(n.klram); klDra(g);
    n.klruta = el('div', 'h3-kort h3-glas h3-klruta'); n.yta.appendChild(n.klruta);
    klRita();
  }
  /** Ramen och reglaget följer klockan medan man drar. */
  function klFolj() { var k = klNu(), b = Math.ceil(k.s * k.f[4]), r = n.klram.style; klLagg(); r.width = b + 36 + 'px'; r.height = Math.round(k.s * 1.1) + 12 + 'px'; }
  function klRita() {
    var k = klNu(), r = n.klruta, hu = el('div', 's3-grupp'), rad = el('div', 'h3-klval'), par = el('div', 's3-par'), fot = el('div', 's3-kallor');
    clearTimeout(klv.t); klv.t = setTimeout(function () { klValj(false); }, 90000);   // glömd: stängs av sig själv
    klFolj(); tom(r);
    hu.appendChild(el('span', '', 'Klockan')); hu.appendChild(knapp('h3-scen vald', 'Klar', function () { klValj(false); })); r.appendChild(hu);
    KLF.forEach(function (f) {
      var b = knapp('h3-klf' + (f[0] === k.f[0] ? ' vald' : ''), '', function () { klv.f = f[0]; klv.s = klNu().s; klSpara(); klRita(); }, 'Typsnittet ' + f[1]), t = el('div', 'h3-klprov', '12');
      t.style.fontFamily = "'" + f[2] + "', Inter, sans-serif"; t.style.fontWeight = f[3]; b.appendChild(t); b.appendChild(el('div', 'h3-under', f[1])); rad.appendChild(b);
    });
    r.appendChild(rad);
    function satt(p) { klv.s = Math.round(KLMIN + (k.max - KLMIN) * p / 100); klFolj(); }
    par.appendChild(reglage({p: Math.round((k.s - KLMIN) / (k.max - KLMIN) * 100), pa: true, ic: 'search', namn: 'Storlek', sub: 'Dra åt sidan', tryck: function () {}, flyt: satt, satt: function (p) { satt(p); klSpara(); klRita(); }})); r.appendChild(par);
    fot.appendChild(knapp('h3-scen', 'Som från början', function () { klv.f = 'rak'; klv.s = KLSTD; klSpara(); klRita(); })); r.appendChild(fot);
  }
  /** Handtaget i ramens nedre vänstra hörn: åt vänster eller nedåt gör klockan större. */
  function klDra(g) {
    var x0 = 0, y0 = 0, s0 = 0;
    function pkt(ev) { return ev.touches && ev.touches[0] ? ev.touches[0] : ev; }
    function ned(ev) { var q = pkt(ev); x0 = q.clientX; y0 = q.clientY; s0 = klNu().s; drar = true; }
    function flytta(ev) {
      var q = pkt(ev), k = klNu(), z = n.yta.getBoundingClientRect().width / n.yta.offsetWidth || 1, a = (x0 - q.clientX) / z / k.f[4], b = (q.clientY - y0) / z / 1.1;
      klv.s = Math.max(KLMIN, Math.min(k.max, Math.round(s0 + (Math.abs(a) > Math.abs(b) ? a : b)))); klFolj();
      if (ev.cancelable) ev.preventDefault();
    }
    function upp(ev) { if (!drar) return; drar = false; if (ev && ev.cancelable) ev.preventDefault(); klSpara(); klRita(); }
    g.addEventListener('touchstart', ned, {passive: true}); g.addEventListener('touchmove', flytta, {passive: false}); g.addEventListener('touchend', upp); g.addEventListener('touchcancel', upp);
    g.addEventListener('mousedown', function (ev) { ned(ev); function slut() { document.removeEventListener('mousemove', flytta); document.removeEventListener('mouseup', slut); upp(); } document.addEventListener('mousemove', flytta); document.addEventListener('mouseup', slut); });
  }
  function ritaBotten() {
    var k = 't' + H.tanda();
    if (k === sist.botten) return;
    sist.botten = k;
    tom(n.slack);
    n.slack.style.display = H.tanda() ? '' : 'none';
    n.slack.appendChild(ikon('power'));
    n.slack.appendChild(el('span', '', 'Släck allt'));
  }

  function rita(api) {
    var t0 = mer ? mer.nu() : 0;
    H = api;
    H.ny();   // läs lägena på nytt (sparade under en omritning)
    if (!n.lager) { bygg(api.root); skala(); }
    var x = H.lage();
    if (x !== lage) { lage = x; natt = x !== 'ljust'; klass(); }   // natt = vit text på mörkt, även i mörkt läge
    var t = temperaturer();
    planNu(); klocka(); ritaRad(); ritaVaderkort(); ritaInne(t); ritaMedia(); ritaPluppar(t); ritaNatfel(); ritaBotten(); ritaHus(); ritaNara(); ritaVy(t); if (mer) { mer.rita(); mer.tid(mer.nu() - t0); }
    if (st) st.rita();
    clearInterval(tid);
    tid = setInterval(function () { klocka(); if (st) st.tick(); }, 5000);
  }

  // MARK: - Styra (Yuri 2026-12-29: "hur man styr lampor enheter musik robotdammsugaren osv")
  // Tre sidor bredvid raden till vänster: ljuset rum för rum (lägenheten följer med), musik och tv, dammsugaren.

  var vy = '', rumA = '', del = '', valdM = '', VYER = {el: 'El och nätverk', belysning: 'Ljus', media: 'Musik och tv', stadning: 'Dammsugare'};
  function visaVy(v) {
    if (v && st) st.stang();
    H.stangKort();
    stangVader();
    if (mer && vy !== v) mer.lamnar(vy);
    if (v && v !== vy) { n.vy.className = 's3-vy in'; clearTimeout(n.inT); n.inT = setTimeout(function () { n.vy.className = 's3-vy'; }, 600); }   // mjuk öppning, en gång
    vy = v; sist.vy = ''; sist.rad = '';
    tom(n.vy);
    klass();
    rita(H);
  }
  /** Skuggan under lägenheten (hem3d.css): bilden kommer samma väg som de andra. */
  var skuggor = {};
  function skuggbild() {
    var s = sida;
    if (skuggor[s]) return;
    skuggor[s] = 1;
    Hemmet.adress('skugga' + (s || '') + '.webp', function (url) {
      var e = document.createElement('style');
      e.textContent = '.h3' + (s ? '.sida' + s : ':not(.sida1):not(.sida2):not(.sida3)') + ' .h3-hus:before { background-image: url("' + url + '"); }';
      document.head.appendChild(e);
    });
  }
  function klass() {
    skuggbild();
    var k = 'h3' + (natt ? ' natt' : '') + (lage === 'morkt' ? ' mork' : '') + (vy ? ' s3 s3-' + vy : '') + (vy !== 'rum' && iRum() ? ' s3-rum' : '') + (sida ? ' sida' + sida : '') + (mer && mer.bred(vy) ? ' s3-bred' : '') + (st ? st.klass() : '');
    if (n.lager.className !== k) n.lager.className = k;
    if (vy && klv.pa) klValj(false);
    klLagg();
    zooma();
  }

  // MARK: - Ett rum (Yuri 2026-12-29: "när jag klickar på ett rum så ska rummet förstoras och enheterna komma upp i en egen ruta")

  function visaRum(a) {
    if (!PLAN[a] || !PLAN[a].n) { H.husRum(a); return; }
    H.ny();
    rumA = a;
    visaVy('rum');
  }
  /** Flyttar och förstorar lägenheten så att rummet fyller ytan till vänster om rutan (mitten 616, 640). */
  function zooma() {
    var t = '';
    if (iRum()) {
      var b = PLAN[rumA].n, k = Math.min(850 / b[2], 780 / b[3], 2.8);
      t = 'translate(' + Math.round(616 - 372 - k * (b[0] + b[2] / 2)) + 'px, ' + Math.round(640 - 62 - k * (b[1] + b[3] / 2)) + 'px) scale(' + k.toFixed(3) + ')';
    }
    else if (!vy && st) t = st.hus();
    if (n.hus.style.transform !== t) n.hus.style.transform = t;
    if (!iRum()) { n.hus.className = 'h3-hus' + (/ st-bort\b/.test(n.hus.className) && !vy ? ' st-bort' : ''); sist.nara = ''; }
  }
  /** Rummet för sig, med det ljus som är tänt just nu. Resten av lägenheten tonas bort när bilden är klar. */
  function ritaNara() {
    if (!iRum()) return;
    var eget = egen(), b = PLAN[rumA].n, ljus = window.HEM3D_INRED ? tanda() : [], nyckel = sida + rumA + lage + morkBild() + JSON.stringify(ljus) + eget + (vy === 'inred' ? inr.drar : ''), i;
    if (nyckel === sist.nara) return;
    sist.nara = nyckel;
    var behov = [sidfil('tom-' + rumA + (morkBild() ? '-k' : '-d') + '.webp'), PLAN[rumA].nytt || (sida ? sidfil('n-' + rumA + '.webp') : 'n-' + rumA + (morkBild() ? '-k' : '-d') + '.webp')], kvar;   // n-: rummets mjuka kant
    for (i = 0; i < ljus.length; i++) if (HEM3D_INRED.ljus[ljus[i][0]]) behov.push(ljusfil(ljus[i][0]));
    kvar = behov.length + (eget ? 1 : 0);
    var egenbild = null;
    if (eget) satthop(rumA, function (c) { egenbild = c; klar(); });
    function klar() {
      if (--kvar > 0 || sist.nara !== nyckel) return;
      var c = n.nara, g = c.getContext('2d');
      c.width = b[2] * 2; c.height = (b[3] + LUFT) * 2;
      c.style.left = b[0] + 'px'; c.style.top = b[1] - LUFT + 'px'; c.style.width = b[2] + 'px'; c.style.height = b[3] + LUFT + 'px';
      laggLjus(g, egenbild || behov[0], ljus, [0, LUFT * 2, c.width, c.height], 2, b[0], b[1] - LUFT, behov[1]);
      n.hus.className = 'h3-hus nara';
      tonaIn();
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
        if (l.length > 1) {   // hela rummet på en gång
          var hr = H.rumLjus(rumA), hp = hr.n ? Math.max(1, Math.round(hr.max * 100)) : 0; p = el('div', 's3-par s3-hela');
          p.appendChild(reglage({p: hp, pa: pa, ic: 'light', namn: 'Hela rummet', sub: hp ? hp + ' %' : 'Av', tryck: function () { H.call('light', pa ? 'turn_off' : 'turn_on', {entity_id: ids(l)}); }, satt: function (v) { H.call('light', v ? 'turn_on' : 'turn_off', v ? {entity_id: ids(l), brightness_pct: v} : {entity_id: ids(l)}); }}));
          li.insertBefore(p, li.lastChild);
        }
        var sc = H.scener().slice(0, 3), sr = el('div', 's3-kallor s3-rumscen');
        if (sc.length) sc.forEach(function (s) { sr.appendChild(knapp('h3-scen', H.name(s), function () { H.call(s.entity_id.split('.')[0], 'turn_on', {entity_id: s.entity_id}); })); });
        else [['Mys', 30], ['Halvt', 60], ['Fullt', 100]].forEach(function (x) { sr.appendChild(knapp('h3-scen', x[0], function () { H.call('light', 'turn_on', {entity_id: ids(l), brightness_pct: x[1]}); })); });
        li.appendChild(sr);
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
      f.appendChild(b);
      b = knapp('h3-pill h3-glas', '', function () { oppnaInred(); });
      b.appendChild(ikon('brush')); b.appendChild(el('span', '', 'Inred rummet'));
      f.appendChild(b);
      b = knapp('h3-pill h3-glas', '', function () { oppnaEl(rumA); });
      b.appendChild(ikon('bolt')); b.appendChild(el('span', '', mer ? 'El och nät' : 'El och nätverk'));
      f.appendChild(b);
      if (mer && mer.kanStada(rumA)) f.appendChild(mer.pill('vacuum', 'Städa', function () { mer.stadaRum(rumA); }));
      e.appendChild(f);
    }};
  }

  // MARK: - Inredningen (Yuri 2026-12-29: "jag vill även ha möjlighet att inreda lägenheten med nya möbler och färg på väggarna")
  // Tomma rum + varje möbel för sig (tools/hem3d/inred.py, packa.py). Kameran är rak, så en möbel ser likadan ut var den än står,
  // och höjden i varje bildpunkt avgör vad som skymmer vad: högst upp är närmast. Sparas i Prefs 'hus.mobler' (samma som Huset):
  // andra[nyckel] = {x, y, r, t, bort}, extra = [{t, kat, b, d, h, x, y, r}] och rum[a].vagg = '#rrggbb'.

  var inr = {data: 0, vantar: [], fel: false, varfor: '', laddar: false, flik: 'mobler', grupp: 'nu', val: '', angra: [], drar: '', klara: {}, agare: null, prick: 0, jobb: null, tyst: null, ft: 0, ror: 0, grund: ''};
  var GAMLA = {sang: 'enkel-vit', dubbelsang: 'dubbel-vit', soffa: 'divan-beige', rakSoffa: 'soffa3-beige', fatolj: 'fatolj-beige', soffbord: 'soffbord-ek', matbord: 'matbord-ek', skrivbord: 'skrivbord', tv: 'tvbank', byra: 'byra-vit', balkongbord: 'soffbord-rund'};
  var FARGER = [['', 'Som nu'], ['#F4F1EA', 'Varmvit'], ['#E3DACB', 'Linne'], ['#D3C2A8', 'Sand'], ['#C9A98A', 'Lera'], ['#B5785A', 'Terrakotta'], ['#D9B45F', 'Ockra'], ['#C6CEC2', 'Ljus salvia'], ['#8FA08C', 'Salvia'], ['#5C7061', 'Skogsgrön'],
    ['#C9D9E2', 'Isblå'], ['#8FB0C4', 'Himmel'], ['#4F7690', 'Havsblå'], ['#2B4660', 'Midnatt'], ['#D5D7D8', 'Ljusgrå'], ['#9A9FA3', 'Grå'], ['#4A4F54', 'Grafit'], ['#7A5B48', 'Kastanj']];
  // Yuris egna väggar, avlästa ur hans foton 2026-12-30 (lampljuset påverkar, en färgkod från burken blir exaktare)
  var DINA = [['#968D86', 'Varmgrå'], ['#C3B9A8', 'Ljusbeige'], ['#9C7042', 'Karamell'], ['#87827A', 'Stengrå'], ['#ADA396', 'Greige']];
  // Kökets och badrummens delar finns i flera färger: id slutar på färgen (tools/hem3d/inred.py, LF)
  var LUCKOR = [['greige', 'Greige', '#DAD5CB'], ['vit', 'Vit', '#F1F1EF'], ['ek', 'Ek', '#C09566'], ['gron', 'Grön', '#5F7263'], ['svart', 'Svart', '#2B2D30']];
  function luckId(t, f) { var d = /^((?:kok|bad)-[a-z]+)-(greige|vit|ek|gron|svart)$/.exec(t || ''); return d && (f ? HEM3D_INRED.mobler[d[1] + '-' + f] ? d[1] + '-' + f : '' : d[2]); }
  var LUFT = 64;   // plats ovanför rummet för möbler som är högre än de kapade väggarna
  function morkBild() { return lage === 'natt' && vy !== 'inred'; }   // man inreder alltid i dagsljus, så att färgerna syns
  function iRum() { return vy === 'rum' || vy === 'inred' || (vy === 'el' && !!elk.rum); }
  function inrLadda(klar) {
    if (inr.data === 2) { klar(); return; }
    inr.vantar.push(klar);
    if (inr.data === 1) return;
    inr.data = 1;
    Hemmet.skript('inred', function (ok) {
      var v = inr.vantar; inr.vantar = [];
      inr.data = ok ? 2 : 0;
      if (!ok) { inrFel('Möbellistan gick inte att hämta' + (Hemmet.varfor() ? '. ' + Hemmet.varfor() : '')); return; }
      for (var i = 0; i < v.length; i++) v[i]();
    });
  }
  /** Tom text = lägenheten är som i dag (den färdiga bilden används), annars en nyckel för den egna inredningen. */
  /** Inredningen gick inte att visa: den färdiga bilden så länge, och rutan i "Inred rummet" säger varför (Försök igen). */
  function inrFel(varfor) {
    if (inr.fel) return;
    inr.fel = true; inr.varfor = varfor; inr.laddar = false;
    setTimeout(inrIgen, 300000);
    setTimeout(function () { if (H) rita(H); }, 0);
  }
  function inrIgen() { if (!inr.fel) return; inr.fel = false; inr.varfor = ''; if (H) rita(H); }
  function inrVisa() { if (n.inrLaddar) n.inrLaddar.style.display = inr.laddar ? '' : 'none'; }
  function egen() {
    var a = H.inredning(), k, eget = vy === 'inred' || sida > 0;
    for (k in a.andra) eget = true;
    if (a.extra.length) eget = true;
    for (k in a.rum) if (a.rum[k] && (a.rum[k].vagg || a.rum[k].golv)) eget = true;
    if (!eget || inr.fel) return '';
    if (inr.data !== 2) { inrLadda(function () { if (H) rita(H); }); return ''; }
    return JSON.stringify([a.andra, a.extra, a.rum]);
  }
  function rumVid(x, y) {
    for (var a in HEM3D_INRED.golv) {
      var p = HEM3D_INRED.golv[a], inne = false;
      for (var i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inne = !inne;
      if (inne) return a;
    }
    return '';
  }
  /** Alla möbler just nu: [{k: nyckel, t: möbel i katalogen, x, y, r, rum}] */
  function moblerNu() {
    var a = H.inredning(), ut = [], i;
    function lagg(k, t, x, y, r) {
      var las = k.indexOf('fast:dorr') === 0, b = las ? {} : a.andra[k] || {}, m = HEM3D_INRED.mobler[t];   // ytterdörren och trapphuset syns alltid (Yuri 2026-12-30)
      if (b.t && HEM3D_INRED.mobler[b.t]) { t = b.t; m = HEM3D_INRED.mobler[t]; }   // bytt lucka
      if (b.bort || !m) return;
      if (b.x !== undefined) { x = b.x; y = b.y; }
      if (b.r !== undefined) r = b.r;
      m = matt(m, b);
      ut.push({k: k, t: t, m: m, x: +x, y: +y, r: ((Math.round(r / 90) % 4) + 4) % 4, rum: rumVid(x, y), las: las});
    }
    for (i = 0; i < HEM3D_INRED.start.length; i++) { var s = HEM3D_INRED.start[i]; lagg(s[0], s[1], s[2], s[3], s[4]); }
    for (i = 0; i < a.extra.length; i++) { var e = a.extra[i]; if (e) lagg('x' + i, HEM3D_INRED.mobler[e.t] ? e.t : GAMLA[e.t] || '', e.x, e.y, e.r || 0); }
    return ut;
  }
  // Storlek och höjd (Yuri 2026-12-30: "jag ska kunna ändra storlek på möblerna och höjden vart de är placerade").
  // andra[nyckel] = {.., b, d, h, z}: bredd, djup, möbelns egen höjd och undersidans höjd över golvet, i meter. m.l = undersidan från början.
  // m.s = [bredd, djup, höjd som faktorer, lyft i cm]: då böjs möbelns bild om i omforma(), med höjden i varje bildpunkt som hjälp.
  function matt(m, b) {
    var z0 = m.l || 0, eh = Math.max(0.01, m.h - z0), s, m2, k;
    if (b.b === undefined && b.d === undefined && b.h === undefined && b.z === undefined) return m;
    s = [(b.b || m.b) / m.b, (b.d || m.d) / m.d, (b.h || eh) / eh, Math.round(((b.z === undefined ? z0 : b.z) - z0) * 100)];
    if (Math.abs(s[0] - 1) < 0.002 && Math.abs(s[1] - 1) < 0.002 && Math.abs(s[2] - 1) < 0.002 && !s[3]) return m;
    m2 = {}; for (k in m) m2[k] = m[k];
    m2.s = s; m2.b = m.b * s[0]; m2.d = m.d * s[1]; m2.h = z0 + s[3] / 100 + eh * s[2];
    return m2;
  }
  var omf = {}, omfl = [], SOL = [0.532, -0.885];   // solens lutning i bilderna: skuggan flyttas så många meter i x och y per meter höjd
  /** Möbelns bild i en annan storlek och höjd: {c: bilden, z: höjderna, x, y} i dubbel upplösning, räknat från möbelns mitt på golvet. */
  function omforma(o, k) {
    var l = o.m.r, t = (o.r + sida) % l.length, vand = (o.r + sida) % 2, s = o.m.s, nyckel = [o.t, t, vand, k, s.join('/')].join('|'), i, j, a, b;
    if (omf[nyckel]) return omf[nyckel];
    var bi = bilder['inred/' + o.t + '-' + k + '.webp'], zi = bilder['inred/' + o.t + '-z.png'];
    if (!bi || !bi._ok || !zi || !zi._ok) return null;
    var q = (forst || HEM3D_INRED).q, x0 = 0, w = l[t][2], h = l[t][3], N = w * h, F, zf, cz = q[3] * 2 / 100, z0 = Math.round((o.m.l || 0) * 100), fx = vand ? s[1] : s[0], fy = vand ? s[0] : s[1], fh = s[2];
    for (i = 0; i < t; i++) x0 += l[i][2];
    F = punkter(bi, [x0, 0, w, h], w, h, false); zf = punkter(zi, [x0, 0, w, h], w, h, false);
    // skärmen → golvets axlar → skalat → skärmen
    var A = q[1][0], B = q[2][0], C = q[1][1], D = q[2][1], det = A * D - B * C;
    var L0 = (A * fx * D - B * fy * C) / det, L1 = (B * fy * A - A * fx * B) / det, L2 = (C * fx * D - D * fy * C) / det, L3 = (D * fy * A - C * fx * B) / det;
    var U = new Float32Array(N), V = new Float32Array(N), Zn = new Float32Array(N), u, v, z, nx0 = 1e9, nx1 = -1e9, ny0 = 1e9, ny1 = -1e9;
    var sx = 2 * (A * SOL[0] + B * SOL[1]) / 100, sy = 2 * (C * SOL[0] + D * SOL[1]) / 100, lika = Math.abs(fx - fy) < 0.01 && Math.abs(fx - fh) < 0.01, hist = [], styrka = 0, antal = 0;
    function med(x, y) { if (x < nx0) nx0 = x; if (x > nx1) nx1 = x; if (y < ny0) ny0 = y; if (y > ny1) ny1 = y; }
    for (j = 0, i = 0; j < h; j++) for (a = 0; a < w; a++, i++) {
      if (!F[i * 4 + 3]) { Zn[i] = -1; continue; }
      if (zf[i * 4] === 255) { Zn[i] = -1; if (F[i * 4 + 3] > 20) { b = F[i * 4 + 3]; hist[b] = (hist[b] || 0) + 1; antal++; } continue; }
      z = zf[i * 4]; u = a + 0.5 + l[t][0]; v = j + 0.5 + l[t][1] - cz * z; Zn[i] = Math.max(0, z0 + (z - z0) * fh + s[3]);
      U[i] = L0 * u + L1 * v; V[i] = L2 * u + L3 * v;   // foten på golvet, höjden läggs på nedan
      med(U[i] + sx * Zn[i], V[i] + sy * Zn[i]); V[i] += cz * Zn[i]; med(U[i], V[i]);
    }
    for (i = 255, a = 0; i > 0; i--) { a += hist[i] || 0; if (a > antal * 0.3) { styrka = i; break; } }
    if (nx1 < nx0) { nx0 = ny0 = 0; nx1 = ny1 = 1; }
    nx0 = Math.floor(nx0) - 14; ny0 = Math.floor(ny0) - 14; nx1 = Math.ceil(nx1) + 14; ny1 = Math.ceil(ny1) + 14;
    var W2 = Math.min(3000, nx1 - nx0), H2 = Math.min(3000, ny1 - ny0), c = duk(W2, H2), g = lasbar(c), c1, g1, d1, e, ut, ud, zd, P = new Float32Array(W2 * H2);
    // skuggan: den gamla flyttad och skalad om allt ändras lika mycket, och under den (eller i stället för den) möbelns egen form längs solen
    if (styrka) {
      var sw = Math.ceil(W2 / 2), sh = Math.ceil(H2 / 2), rr = Math.max(2, Math.ceil(Math.max(fx, fy, fh))), xx, yy;
      c1 = duk(sw, sh); g1 = c1.getContext('2d'); d1 = g1.createImageData(sw, sh);
      for (i = 0; i < N; i++) if (Zn[i] >= 0 && F[i * 4 + 3] > 120) {
        xx = (U[i] + sx * Zn[i] - nx0) / 2 | 0; yy = (V[i] - cz * Zn[i] + sy * Zn[i] - ny0) / 2 | 0;
        for (a = 0; a < rr; a++) for (b = 0; b < rr; b++) if (xx + a < sw && yy + b < sh) d1.data[((yy + b) * sw + xx + a) * 4 + 3] = styrka;
      }
      g1.putImageData(d1, 0, 0);
      for (e = c1, i = 0; i < 2; i++) { a = duk(Math.ceil(e.width / 2), Math.ceil(e.height / 2)); a.getContext('2d').drawImage(e, 0, 0, a.width, a.height); e = a; }   // mjuk kant: ner till en fjärdedel och upp igen
      a = duk(sw, sh); a.getContext('2d').drawImage(e, 0, 0, sw, sh); e = a;
      g.imageSmoothingEnabled = true; g.drawImage(e, 0, 0, W2, H2);
      if (lika) {
        a = g.getImageData(0, 0, W2, H2); g.clearRect(0, 0, W2, H2);
        c1 = duk(w, h); g1 = c1.getContext('2d'); d1 = g1.createImageData(w, h);
        for (i = 0; i < N; i++) if (zf[i * 4] === 255) { d1.data[i * 4] = F[i * 4]; d1.data[i * 4 + 1] = F[i * 4 + 1]; d1.data[i * 4 + 2] = F[i * 4 + 2]; d1.data[i * 4 + 3] = F[i * 4 + 3]; }
        g1.putImageData(d1, 0, 0); z = z0 - z0 * fh + s[3];
        g.drawImage(c1, l[t][0] * fx + sx * z - nx0, l[t][1] * fx + sy * z - ny0, w * fx, h * fx);
        ut = g.getImageData(0, 0, W2, H2); ud = ut.data;
        for (i = 3; i < ud.length; i += 4) if (a.data[i] > ud[i]) { ud[i] = a.data[i]; ud[i - 3] = ud[i - 2] = ud[i - 1] = 0; }
      }
    }
    if (!ut) { ut = g.getImageData(0, 0, W2, H2); ud = ut.data; }
    zd = g.createImageData(W2, H2); for (i = 0; i < zd.data.length; i++) zd.data[i] = 255;
    // möbeln: rutnätet mellan bildpunkterna flyttas med, och varje ruta fylls. Rutor över en kant sträcks bakom allt annat, så att inget glipar.
    function tri(p0, p1, p2, kant) {
      var ax = U[p0] - nx0, ay = V[p0] - ny0, bx = U[p1] - nx0, by = V[p1] - ny0, cx = U[p2] - nx0, cy = V[p2] - ny0, ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay), x, y, w0, w1, w2, zz, q2, f0 = p0 * 4, f1 = p1 * 4, f2 = p2 * 4;
      if (Math.abs(ar) < 1e-6) return;
      var xa = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), xb = Math.min(W2 - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), ya = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), yb = Math.min(H2 - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
      for (y = ya; y <= yb; y++) for (x = xa; x <= xb; x++) {
        w1 = ((x + 0.5 - ax) * (cy - ay) - (cx - ax) * (y + 0.5 - ay)) / ar; w2 = ((bx - ax) * (y + 0.5 - ay) - (x + 0.5 - ax) * (by - ay)) / ar; w0 = 1 - w1 - w2;
        if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;
        zz = kant ? Math.min(Zn[p0], Zn[p1], Zn[p2]) : w0 * Zn[p0] + w1 * Zn[p1] + w2 * Zn[p2]; q2 = y * W2 + x;
        if ((kant ? 1 : 1000 + zz) <= P[q2]) continue;
        P[q2] = kant ? 1 : 1000 + zz; q2 *= 4;
        ud[q2] = w0 * F[f0] + w1 * F[f1] + w2 * F[f2]; ud[q2 + 1] = w0 * F[f0 + 1] + w1 * F[f1 + 1] + w2 * F[f2 + 1]; ud[q2 + 2] = w0 * F[f0 + 2] + w1 * F[f1 + 2] + w2 * F[f2 + 2]; ud[q2 + 3] = w0 * F[f0 + 3] + w1 * F[f1 + 3] + w2 * F[f2 + 3];
        zd.data[q2] = Math.max(1, Math.min(254, Math.round(zz)));
      }
    }
    for (j = 0; j < h - 1; j++) for (a = 0; a < w - 1; a++) {
      i = j * w + a;
      if (Zn[i] < 0 || Zn[i + 1] < 0 || Zn[i + w] < 0 || Zn[i + w + 1] < 0) continue;
      z = Math.max(zf[i * 4], zf[i * 4 + 4], zf[(i + w) * 4], zf[(i + w + 1) * 4]) - Math.min(zf[i * 4], zf[i * 4 + 4], zf[(i + w) * 4], zf[(i + w + 1) * 4]);
      tri(i, i + 1, i + w, z > 5); tri(i + 1, i + w + 1, i + w, z > 5);
    }
    // mjuk kant: tomma bildpunkter intill möbeln får halva dess färg (de ritas med skuggorna, som i de färdiga bilderna)
    for (j = 1; j < H2 - 1; j++) for (a = 1; a < W2 - 1; a++) {
      i = j * W2 + a;
      if (P[i]) continue;
      b = P[i - 1] ? i - 1 : P[i + 1] ? i + 1 : P[i - W2] ? i - W2 : P[i + W2] ? i + W2 : -1;
      if (b < 0) continue;
      z = ud[b * 4 + 3] / 510; u = ud[i * 4 + 3] / 255; v = z + u * (1 - z);
      for (x0 = 0; x0 < 3; x0++) ud[i * 4 + x0] = (ud[b * 4 + x0] * z + ud[i * 4 + x0] * u * (1 - z)) / v;
      ud[i * 4 + 3] = v * 255;
    }
    g.putImageData(ut, 0, 0); e = duk(W2, H2); e.getContext('2d').putImageData(zd, 0, 0);
    omf[nyckel] = {c: c, z: e, x: nx0, y: ny0, b: W2, d: H2}; omfl.push(nyckel);
    if (omfl.length > 40) delete omf[omfl.shift()];
    return omf[nyckel];
  }
  // MARK: - Flytta väggar och byta golv (Yuri 2026-12-30: "jag vill kunna flytta väggar och byta golv om det behövs")
  // Lägenheten är färdiga bilder. HEM3D_INRED.vaggar är väggarna som lådor och .flytt de som går att flytta. Sparas i andra['vagg:<id>'] = {d: meter} eller {bort: true}.
  // En strål per bildpunkt mot lådorna (kameran är rak: samma punkt på höjden z ligger E·z längre bort) säger vad som syntes förut och vad som syns nu.
  // Är det samma sak behålls bilden, annars målas golv, vägg och skugga dit med de ljus som är uppmätta i de färdiga bilderna.
  var VH = 1.35, vagg = {nyckel: '', bas: null, l: null, val: ''};
  var LJUS = {d: {topp: [222, 220, 217], sol: [216, 210, 201], skugga: [174, 166, 157], bort: [184, 180, 172], golv: [[209, 205, 200], [166, 167, 167]], ek: [[1, 1, 1], [0.756, 0.723, 0.653]]},
    k: {topp: [31, 88, 119], sol: [57, 94, 115], skugga: [14, 42, 53], bort: [18, 54, 69], golv: [[61, 110, 139], [16, 63, 85]], ek: [[0.17, 0.243, 0.26], [0.0585, 0.119, 0.14]]}};
  function vaggInfo(id) { var f = HEM3D_INRED.flytt || [], i; for (i = 0; i < f.length; i++) if (f[i][0] === id) return f[i]; return null; }
  function vaggLage(a) {   // {id: {d, bort}} för de väggar som är ändrade
    var ut = {}, f = HEM3D_INRED.flytt || [], i, b;
    for (i = 0; i < f.length; i++) { b = a.andra['vagg:' + f[i][0]]; if (b && (b.bort || Math.abs(+b.d || 0) > 0.004)) ut[f[i][0]] = {d: b.bort ? 0 : Math.max(f[i][5], Math.min(f[i][6], +b.d)), bort: !!b.bort}; }
    return ut;
  }
  /** Ett rums hörn när en vägg flyttas: kanten längs väggen flyttas, och når väggen bara en bit av kanten blir det ett hack. */
  function flyttaKant(p, f, d) {
    var ax = f[3] === 'x' ? 0 : 1, c = f[4], c0 = c[ax * 2] - 0.1, c1 = c[ax * 2 + 1] + 0.1, r0 = c[2 - ax * 2], r1 = c[3 - ax * 2], n1 = p.length, med = [], mell = [], i, j, a, b, s, e, ut = [];
    function P(v, l) { return ax ? [l, v] : [v, l]; }
    for (i = 0; i < n1; i++) {
      j = (i + 1) % n1;
      if (Math.abs(p[i][ax] - p[j][ax]) > 0.02 || p[i][ax] < c0 || p[i][ax] > c1) continue;
      a = p[i][1 - ax]; b = p[j][1 - ax]; s = Math.max(Math.min(a, b), r0); e = Math.min(Math.max(a, b), r1);
      if (e - s < 0.25) continue;
      if (s - Math.min(a, b) < 0.2) { med[a < b ? i : j] = 1; s = null; }
      if (Math.max(a, b) - e < 0.2) { med[a < b ? j : i] = 1; e = null; }
      mell[i] = a < b ? [s, e] : [e, s];
    }
    for (i = 0; i < n1; i++) {
      s = p[i][ax]; ut.push(med[i] ? P(s + d, p[i][1 - ax]) : p[i]);
      if (!mell[i]) continue;
      if (mell[i][0] !== null) ut.push(P(s, mell[i][0]), P(s + d, mell[i][0]));
      if (mell[i][1] !== null) ut.push(P(s + d, mell[i][1]), P(s, mell[i][1]));
    }
    return ut;
  }
  /** Lådorna: st = står kvar, gam = de flyttade där de stod, ny = där de står nu (och de bitar som håller ihop hörnen). l[7] = märke. */
  function vaggLador(lg) {
    var st = [], gam = [], ny = [], id, f, i, j, l, b, m, c, ax, p, u, v, nst;
    for (i = 0; i < HEM3D_INRED.vaggar.length; i++) { l = HEM3D_INRED.vaggar[i].slice(0, 7); l.push(i + 1); st.push(l); }
    for (id in lg) {
      f = vaggInfo(id); c = f[4]; ax = f[3] === 'x' ? 0 : 1; m = []; nst = [];
      p = 2 - ax * 2;   // väggens längd ligger i l[p], l[p + 1], tjockleken i l[ax * 2], l[ax * 2 + 1]
      for (i = 0; i < st.length; i++) {
        l = st[i]; u = Math.max(l[p], c[p]); v = Math.min(l[p + 1], c[p + 1]);
        if (l[6] || v - u < 0.02 || l[ax * 2] < c[ax * 2] - 0.07 || l[ax * 2 + 1] > c[ax * 2 + 1] + 0.07) { nst.push(l); continue; }
        if (u - l[p] > 0.02) { b = l.slice(); b[p + 1] = u; nst.push(b); }
        if (l[p + 1] - v > 0.02) { b = l.slice(); b[p] = v; nst.push(b); }
        b = l.slice(); b[p] = u; b[p + 1] = v; m.push(b);
      }
      st = nst;
      for (i = 0; i < m.length; i++) {
        b = m[i].slice(); b[7] = 1000 + gam.length; for (j = 0; j < 4; j++) b[j] += j % 2 ? 0.03 : -0.03; gam.push(b);
        if (lg[id].bort) continue;
        b = m[i].slice(); b[7] = 2000 + ny.length; b[ax * 2] += lg[id].d; b[ax * 2 + 1] += lg[id].d; b[8] = id; ny.push(b);
      }
      if (lg[id].bort) continue;
      for (j = 0; j < 2; j++) {   // i var ände: förläng väggen som den mötte, om det blir ett hål
        var e = c[p + j], t0 = 1e9, t1 = -1e9, mitt = (c[ax * 2] + c[ax * 2 + 1]) / 2 + lg[id].d, stot = false, tackt = false;
        for (i = 0; i < m.length; i++) if (Math.abs(m[i][p + j] - e) < 0.05) { t0 = Math.min(t0, m[i][ax * 2]); t1 = Math.max(t1, m[i][ax * 2 + 1]); }
        if (t0 > t1) continue;
        u = 0;
        for (i = 0; i < st.length; i++) {
          l = st[i]; v = e + (j ? 0.06 : -0.06);
          if (l[p] > v || l[p + 1] < v) continue;
          if (l[ax * 2] <= mitt && l[ax * 2 + 1] >= mitt) tackt = true;
          if (l[ax * 2] < t1 && l[ax * 2 + 1] > t0 && !l[6]) { stot = true; u = Math.max(u, Math.min(0.24, j ? l[p + 1] - e : e - l[p])); }
        }
        if (!stot || tackt) continue;
        b = [0, 0, 0, 0, 0, VH, 0, 3000 + ny.length, id]; b[ax * 2] = Math.min(t0, t0 + lg[id].d); b[ax * 2 + 1] = Math.max(t1, t1 + lg[id].d); b[p] = j ? e : e - u; b[p + 1] = j ? e + u : e; ny.push(b);
      }
    }
    return {st: st, gam: gam, ny: ny};
  }
  /** Rummens former, tryckytor och utsnitt efter de flyttade väggarna. Körs före varje ritning, gör något bara när väggarna eller sidan ändrats. */
  function planNu() {
    if (!window.HEM3D_INRED || !HEM3D_INRED.flytt || !H) return;
    var lg = vaggLage(H.inredning()), nyckel = sida + JSON.stringify(lg), a, i, id, q, p, golv, bas, x0, x1, y0, y1, u;
    if (vagg.nyckel === nyckel) return;
    vagg.nyckel = nyckel; vagg.lg = lg; vagg.l = null;
    if (!vagg.golv0) vagg.golv0 = HEM3D_INRED.golv;
    minnsForst();
    bas = sida ? HEM3D_INRED.sidor[sida - 1].plan : forst.plan; golv = {};
    for (a in vagg.golv0) golv[a] = vagg.golv0[a];
    for (id in lg) { vagg.l = 1; if (!lg[id].bort) for (a in golv) golv[a] = flyttaKant(golv[a], vaggInfo(id), lg[id].d); }
    if (vagg.l) vagg.l = vaggLador(lg);
    HEM3D_INRED.golv = golv;
    for (a in bas) {
      PLAN[a].p = bas[a].p; PLAN[a].c = bas[a].c; PLAN[a].n = bas[a].n; PLAN[a].nytt = '';
      if (!golv[a] || JSON.stringify(golv[a]) === JSON.stringify(vagg.golv0[a])) continue;
      p = []; x0 = y0 = 1e9; x1 = y1 = -1e9; q = [0, 0];
      for (i = 0; i < golv[a].length; i++) { u = pkt(golv[a][i][0], golv[a][i][1]); p.push(Math.round(u[0]), Math.round(u[1])); x0 = Math.min(x0, golv[a][i][0]); x1 = Math.max(x1, golv[a][i][0]); y0 = Math.min(y0, golv[a][i][1]); y1 = Math.max(y1, golv[a][i][1]); }
      if (a !== 'hallen') { u = pkt((x0 + x1) / 2, (y0 + y1) / 2); PLAN[a].c = [Math.round(u[0]), Math.round(u[1])]; }
      PLAN[a].p = p; rumMask(a, golv[a]);
    }
    sist.hus = sist.nara = sist.pluppar = '';
    if (iRum()) zooma();
  }
  function rumMask(a, g) {   // rummets utsnitt: golvet 20 cm utanför kanten, upp till väggarnas överkant, med mjuk kant
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, i, j, k, u, B = [], m, c, o, namn = 'mask:' + a + vagg.nyckel, R = 0.2, yta = 0;
    for (i = 0; i < g.length; i++) { j = (i + 1) % g.length; yta += g[i][0] * g[j][1] - g[j][0] * g[i][1]; }
    for (i = 0; i < g.length; i++) {   // utåt längs båda kanternas normaler
      j = (i + g.length - 1) % g.length; k = (i + 1) % g.length; u = [0, 0];
      [[g[j], g[i]], [g[i], g[k]]].forEach(function (e) { var dx = e[1][0] - e[0][0], dy = e[1][1] - e[0][1], l = Math.sqrt(dx * dx + dy * dy) || 1, s = yta > 0 ? 1 : -1; if (Math.abs(dy / l) > 0.3) u[0] = s * R * (dy > 0 ? 1 : -1); if (Math.abs(dx / l) > 0.3) u[1] = -s * R * (dx > 0 ? 1 : -1); });
      B.push([g[i][0] + u[0], g[i][1] + u[1]]);
    }
    m = B.map(function (v) { return [pkt(v[0], v[1], 0), pkt(v[0], v[1], VH + 0.02)]; });
    m.forEach(function (v) { v.forEach(function (w) { x0 = Math.min(x0, w[0]); x1 = Math.max(x1, w[0]); y0 = Math.min(y0, w[1]); y1 = Math.max(y1, w[1]); }); });
    x0 = Math.max(0, Math.floor(x0) - 6); y0 = Math.max(0, Math.floor(y0) - 6); x1 = Math.min(W, Math.ceil(x1) + 7); y1 = Math.min(H0, Math.ceil(y1) + 7);
    c = duk(x1 - x0, y1 - y0); o = c.getContext('2d'); o.translate(-x0, -y0); o.fillStyle = '#000';
    function yt(l) { o.beginPath(); l.forEach(function (w, i2) { o[i2 ? 'lineTo' : 'moveTo'](w[0], w[1]); }); o.closePath(); o.fill(); }
    yt(m.map(function (v) { return v[0]; })); yt(m.map(function (v) { return v[1]; }));
    for (i = 0; i < m.length; i++) { j = (i + 1) % m.length; yt([m[i][0], m[j][0], m[j][1], m[i][1]]); }
    c._ok = true; c._v = [];
    for (k in bilder) if (k.indexOf('mask:' + a + sida) === 0) delete bilder[k];
    bilder[namn] = c; PLAN[a].n = [x0, y0, x1 - x0, y1 - y0]; PLAN[a].nytt = namn;
  }
  function solNu() { var x = SOL[0], y = SOL[1]; return [[x, y], [y, -x], [-x, -y], [-y, x]][sida]; }
  function strale() { var q = HEM3D_INRED.q, d = q[1][0] * q[2][1] - q[2][0] * q[1][1]; return [q[2][0] * q[3] / d, -q[1][0] * q[3] / d]; }
  /** Vad som syns i varje bildpunkt av rutan R: höjd (Z), lådans märke (I) och yta (K: 0 golv, 1 ovansida, 2 = mot x, 3 = mot y). */
  function traffyta(L, R, s, x0, y0) {
    var w = R[2] - R[0], h = R[3] - R[1], Z = new Float32Array(w * h), I = new Uint16Array(w * h), K = new Uint8Array(w * h), E = strale(), i, j, x, y, b, u, a0, a1, b0, b1, f, gx, gy, m1, M1, m2, M2, t, M, m;
    var o = golvpunkt(x0, y0), ox = golvpunkt(x0 + 1 / s, y0), oy = golvpunkt(x0, y0 + 1 / s), dx = [ox[0] - o[0], ox[1] - o[1]], dy = [oy[0] - o[0], oy[1] - o[1]];
    for (i = 0; i < L.length; i++) {
      b = L[i]; if (b[6]) continue;
      a0 = b0 = 1e9; a1 = b1 = -1e9;
      for (j = 0; j < 8; j++) { u = pkt(b[j & 1], b[2 + (j >> 1 & 1)], b[4 + (j >> 2)]); a0 = Math.min(a0, u[0]); a1 = Math.max(a1, u[0]); b0 = Math.min(b0, u[1]); b1 = Math.max(b1, u[1]); }
      a0 = Math.max(R[0], Math.floor((a0 - x0) * s)); a1 = Math.min(R[2], Math.ceil((a1 - x0) * s)); b0 = Math.max(R[1], Math.floor((b0 - y0) * s)); b1 = Math.min(R[3], Math.ceil((b1 - y0) * s));
      for (y = b0; y < b1; y++) for (x = a0; x < a1; x++) {
        gx = o[0] + dx[0] * (x + 0.5) + dy[0] * (y + 0.5); gy = o[1] + dx[1] * (x + 0.5) + dy[1] * (y + 0.5);
        m1 = (b[0] - gx) / E[0]; M1 = (b[1] - gx) / E[0]; if (m1 > M1) { t = m1; m1 = M1; M1 = t; }
        m2 = (b[2] - gy) / E[1]; M2 = (b[3] - gy) / E[1]; if (m2 > M2) { t = m2; m2 = M2; M2 = t; }
        M = Math.min(M1, M2, b[5]); m = Math.max(m1, m2, b[4]); f = (y - R[1]) * w + x - R[0];
        if (M > m + 1e-6 && M > Z[f]) { Z[f] = M; I[f] = b[7]; K[f] = M === b[5] ? 1 : M1 < M2 ? 2 : 3; }
      }
    }
    return {Z: Z, I: I, K: K, o: o, dx: dx, dy: dy, w: w, h: h, E: E};
  }
  function skuggad(L, x, y, z, S) {
    for (var i = 0; i < L.length; i++) {
      var b = L[i], a0, a1, c0, c1, t; if (b[6]) continue;
      a0 = (x - b[0]) / S[0]; a1 = (x - b[1]) / S[0]; if (a0 > a1) { t = a0; a0 = a1; a1 = t; }
      c0 = (y - b[2]) / S[1]; c1 = (y - b[3]) / S[1]; if (c0 > c1) { t = c0; c0 = c1; c1 = t; }
      if (Math.min(a1, c1, b[5] - z) > Math.max(a0, c0, b[4] - z, 0.015) + 0.001) return true;
    }
    return false;
  }
  /** Målar om bilden d där väggar har flyttats. Returnerar ljuset per bildpunkt (0 = som i bilden, 1 = sol, 2 = skugga) eller null. */
  function byggOm(d, Z, G, w, h, s, x0, y0, k) {
    if (!vagg.l) return null;
    var V = vagg.l, S = solNu(), LK = LJUS[k], R = [w, h, 0, 0], i, j, b, u, z, f, q, x, y, px, py, g, n1, rum, c, r, alla = V.gam.concat(V.ny), nyL = V.st.concat(V.ny), gaL = V.st.concat(V.gam), F = new Uint8Array(w * h), kant = [], iS, nS, tx, v;
    if (!alla.length) return null;
    for (i = 0; i < alla.length; i++) for (j = 0; j < 12; j++) {   // rutan: lådorna och deras skuggor
      b = alla[i]; z = j < 8 ? b[4 + (j >> 2 & 1)] : 0; u = pkt(b[j & 1] + (j < 8 ? 0 : S[0] * VH), b[2 + (j >> 1 & 1)] + (j < 8 ? 0 : S[1] * VH), z);
      R[0] = Math.min(R[0], Math.floor((u[0] - x0) * s) - 4); R[1] = Math.min(R[1], Math.floor((u[1] - y0) * s) - 4); R[2] = Math.max(R[2], Math.ceil((u[0] - x0) * s) + 4); R[3] = Math.max(R[3], Math.ceil((u[1] - y0) * s) + 4);
    }
    R = [Math.max(0, R[0]), Math.max(0, R[1]), Math.min(w, R[2]), Math.min(h, R[3])];
    if (R[2] <= R[0] || R[3] <= R[1]) return null;
    var o = traffyta(gaL, R, s, x0, y0), n2 = traffyta(nyL, R, s, x0, y0), ek = golvTx('ek-nu', s), inom = nyL, rumI = {};
    for (i = 0; i < HEM3D_INRED.rum.length; i++) rumI[HEM3D_INRED.rum[i]] = i;
    for (y = R[1], f = 0; y < R[3]; y++) for (x = R[0]; x < R[2]; x++, f++) {
      i = y * w + x; q = i * 4; z = n2.Z[f]; g = n2.K[f];
      px = n2.o[0] + n2.dx[0] * (x + 0.5) + n2.dy[0] * (y + 0.5) + n2.E[0] * z; py = n2.o[1] + n2.dx[1] * (x + 0.5) + n2.dy[1] * (y + 0.5) + n2.E[1] * z;
      if (o.I[f] === n2.I[f] && o.K[f] === g) {
        if (!d[q + 3]) continue;
        if (g !== 1) { rum = g === 0 ? rumVid(px, py) : g === 2 ? rumVid(px - (n2.E[0] > 0 ? -0.13 : 0.13), py) : rumVid(px, py - (n2.E[1] > 0 ? -0.13 : 0.13)); if (g === 0) { if (rum && G[i] > 100) G[i] = 101 + rumI[rum]; } else if (G[i] < 100 && rum) G[i] = 1 + rumI[rum]; }
        if (g === 1 || (g === 2 && S[0] * n2.E[0] > 0) || (g === 3 && S[1] * n2.E[1] > 0)) continue;   // ovansidan har alltid sol, bortvända sidor aldrig
        iS = skuggad(V.gam, px, py, z, S); nS = skuggad(V.ny, px, py, z, S);
        if (iS === nS || skuggad(V.st, px, py, z, S)) continue;
        F[i] = nS ? 2 : 1;
        rum = GRATT[HEM3D_INRED.rum[G[i] - 101]] ? LK.golv : LK.ek;
        for (j = 0; j < 3; j++) { r = g ? LK.skugga[j] / LK.sol[j] : rum[1][j] / rum[0][j]; if (nS) d[q + j] *= r; else {   // skuggans mjuka kant är redan ljus: aldrig ljusare än i full sol
            v = g ? LK.sol[j] : (rum === LK.ek ? [205, 177, 150][j] * LK.ek[0][j] : LK.golv[0][j]); d[q + j] = Math.max(d[q + j], Math.min(d[q + j] / r, v * 1.04)); } }
        continue;
      }
      nS = g !== 1 && skuggad(nyL, px, py, z, S); F[i] = nS ? 2 : 1; d[q + 3] = 255; Z[i] = Math.round(z * 100); kant.push(i);
      if (g === 0) {
        rum = rumVid(px, py) || rumVid(px + 0.13, py) || rumVid(px - 0.13, py) || rumVid(px, py + 0.13) || rumVid(px, py - 0.13);
        G[i] = rum ? 101 + rumI[rum] : 0; r = LK.ek[nS ? 1 : 0]; tx = golvPos(ek, px, py);
        for (j = 0; j < 3; j++) d[q + j] = ek.d[tx + j] * r[j];
      } else {
        rum = g === 1 ? '' : g === 2 ? rumVid(px + (n2.E[0] > 0 ? 0.13 : -0.13), py) : rumVid(px, py + (n2.E[1] > 0 ? 0.13 : -0.13));
        G[i] = rum ? 1 + rumI[rum] : 0; c = g === 1 ? LK.topp : (g === 2 ? S[0] * n2.E[0] : S[1] * n2.E[1]) > 0 ? LK.bort : nS ? LK.skugga : LK.sol;
        d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2];
      }
    }
    // mjuka kanter: där två ytor möts blandas grannarna, som i de färdiga bilderna
    c = [];
    for (u = 0; u < kant.length; u++) {
      i = kant[u]; x = i % w; y = (i - x) / w; if (x <= R[0] || y <= R[1] || x >= R[2] - 1 || y >= R[3] - 1) continue;
      f = (y - R[1]) * n2.w + x - R[0];
      if (n2.K[f] === n2.K[f - 1] && n2.K[f] === n2.K[f + 1] && n2.K[f] === n2.K[f - n2.w] && n2.K[f] === n2.K[f + n2.w]) continue;
      q = i * 4; for (j = 0; j < 3; j++) c.push((d[q + j] * 2 + d[q - 4 + j] + d[q + 4 + j] + d[q - 4 * w + j] + d[q + 4 * w + j]) / 6); c.push(q);
    }
    for (u = 0; u < c.length; u += 4) { d[c[u + 3]] = c[u]; d[c[u + 3] + 1] = c[u + 1]; d[c[u + 3] + 2] = c[u + 2]; }
    return F;
  }

  /** Rummen vid ändrade väggar: lampskenet i bilderna har de gamla väggarna i sig. {rum: {rum som lyses upp: 1}}, två rum utan vägg emellan delar ljus. */
  function ljusRum() {
    var ut = {}, id, f, a, b;
    for (id in vagg.lg) for (f = vaggInfo(id), a = 0; a < 2; a++) if (f[1 + a]) {
      b = f[1 + a]; ut[b] = ut[b] || {}; ut[b][b] = 1;
      if (vagg.lg[id].bort && f[2 - a]) ut[b][f[2 - a]] = 1;
    }
    return ut;
  }
  function nyttLjus(b, rum, s, x0, y0) {
    if (b.klar[rum]) return b.klar[rum];
    var g = HEM3D_INRED.golv[rum], c = duk(b.w, b.h), o = c.getContext('2d'), im = o.createImageData(b.w, b.h), d = im.data, E = strale(), L = [], lyser = [], i, j, x, y, q, m, z, r, v, X0 = 1e9, X1 = -1e9, Y0 = 1e9, Y1 = -1e9, nx, ny, px, py;
    for (i = 0; i < g.length; i++) { X0 = Math.min(X0, g[i][0]); X1 = Math.max(X1, g[i][0]); Y0 = Math.min(Y0, g[i][1]); Y1 = Math.max(Y1, g[i][1]); }
    nx = Math.max(1, Math.round((X1 - X0) / 3.4)); ny = Math.max(1, Math.round((Y1 - Y0) / 3.4));   // en lampa ungefär var tredje meter
    for (i = 0; i < nx; i++) for (j = 0; j < ny; j++) { x = X0 + (i + 0.5) * (X1 - X0) / nx; y = Y0 + (j + 0.5) * (Y1 - Y0) / ny; if (rumVid(x, y) === rum) L.push([x, y]); }
    if (!L.length) L.push(golvpunkt(PLAN[rum].c[0], PLAN[rum].c[1]));
    for (i = 0; i < HEM3D_INRED.rum.length; i++) if (b.rum[rum][HEM3D_INRED.rum[i]]) lyser[i + 1] = lyser[101 + i] = 1;
    var p0 = golvpunkt(x0, y0), ax = golvpunkt(x0 + 1 / s, y0), ay = golvpunkt(x0, y0 + 1 / s); ax = [ax[0] - p0[0], ax[1] - p0[1]]; ay = [ay[0] - p0[0], ay[1] - p0[1]];
    for (y = 0, i = 0; y < b.h; y++) for (x = 0; x < b.w; x++, i++) {
      if (!lyser[b.G[i]]) continue;
      z = b.Z[i] / 100; px = p0[0] + ax[0] * x + ay[0] * y + E[0] * z; py = p0[1] + ax[1] * x + ay[1] * y + E[1] * z;
      for (j = 0, m = 99; j < L.length; j++) { r = (px - L[j][0]) * (px - L[j][0]) + (py - L[j][1]) * (py - L[j][1]); if (r < m) m = r; }
      v = 1 / (1 + m / 6); q = i * 4; d[q + 3] = 255;
      if (b.G[i] > 100) { d[q] = 88 * v; d[q + 1] = 30 * v; d[q + 2] = 5 * v; } else { d[q] = 135 * v; d[q + 1] = 58 * v; d[q + 2] = 18 * v; }
    }
    o.putImageData(im, 0, 0);
    for (j = 0; j < L.length; j++) { q = pkt(L[j][0], L[j][1], 1.1); o.fillStyle = '#F4DDC0'; o.beginPath(); o.arc((q[0] - x0) * s, (q[1] - y0) * s, 4.5 * s, 0, 7); o.fill(); }
    return (b.klar[rum] = c);
  }

  // Golven: ett mönster som upprepas, uträknat en gång per golv, och ljuset ur bilden gl- (alla golv i samma grå).
  // [id, namn, sort, färg 1, färg 2, sida x, sida y, fogfärg]
  var GOLV = [['ek', 'Ekparkett', 'stav', '#D9BA92', '#C39E74', 0.1, 0.6], ['ljusek', 'Ljus ek', 'planka', '#E2D0B2', '#D3BE9C', 0.2, 2.4], ['valnot', 'Valnöt', 'planka', '#8E6646', '#724E34', 0.2, 2.4], ['rokt', 'Rökt ek', 'planka', '#6F5B4B', '#594839', 0.2, 2.4], ['vitplank', 'Vitlaserad', 'planka', '#EBE6DD', '#DCD5C9', 0.2, 2.4], ['graplank', 'Grå planka', 'planka', '#B9B2A8', '#A29B91', 0.2, 2.4],
    ['fiskben', 'Fiskben, ek', 'fiskben', '#DDC09A', '#C4A078', 0.08, 0.4], ['fiskbenmork', 'Fiskben, mörk', 'fiskben', '#8A6345', '#6C4931', 0.08, 0.4], ['grategel', 'Grå klinker', 'forband', '#8D9196', '#7B7F85', 0.2, 0.1, '#C9C2B2'], ['blategel', 'Blå klinker', 'forband', '#64748A', '#4D5B70', 0.2, 0.1, '#B9B6A8'], ['vitplatta', 'Vit klinker', 'platta', '#EEEDEA', '#E4E3DF', 0.3, 0.3, '#BDBBB6'], ['skiffer', 'Mörk skiffer', 'platta', '#50555A', '#43474C', 0.6, 0.3, '#6E7275'],
    ['marmor', 'Marmor', 'marmor', '#F1EFEC', '#B9B7B6', 0.6, 0.6, '#D8D5D0'], ['schack', 'Schackrutor', 'schack', '#EDEBE6', '#3C3F43', 0.3, 0.3, '#8F8E8B'], ['terrazzo', 'Terrazzo', 'terrazzo', '#DAD6CE', '#8E8A84', 0, 0], ['betong', 'Betong', 'slat', '#B7B6B3', '#A4A3A0', 0, 0], ['mattbeige', 'Beige matta', 'matta', '#D6CAB8', '#C5B8A4', 0, 0], ['mattgra', 'Grå matta', 'matta', '#A3A6A9', '#8F9296', 0, 0]];
  var GRATT = {bad: 1, badrum: 1, wc: 1, entre: 1, balkong: 1};   // golv som inte är parkett i bilden
  var GOLV0 = {bad: 'grategel', badrum: 'grategel', wc: 'blategel'};   // hans riktiga golv, efter fotona 2026-12-30. Övriga rum: ekparketten i bilden
  var EKNU = ['ek-nu', '', 'nu', '#D8BDA3', '#C3A488', 0.17, 1.7], PER = 2.4, golvt = {};
  function golvId(a, rum) { var v = a.rum[rum]; v = v && v.golv; return v === 'ek0' ? '' : v && golvInfo(v) ? v : GOLV0[rum] || ''; }
  function golvInfo(id) { for (var i = 0; i < GOLV.length; i++) if (GOLV[i][0] === id) return GOLV[i]; return null; }
  function golvval() { if (!HEM3D_INRED.flytt) return false; var a = H.inredning(), i; for (i = 0; i < HEM3D_INRED.rum.length; i++) if (golvId(a, HEM3D_INRED.rum[i])) return true; return false; }
  function slump(a, b, c) { var v = Math.imul(a + 7, 374761393) + Math.imul(b + 13, 668265263) + Math.imul(c + 3, 2147483647 % 1274126177); v = Math.imul(v ^ v >>> 13, 1274126177); return ((v ^ v >>> 16) >>> 0) / 4294967296; }
  function brus(x, y, nx, ny, c) {   // mjukt brus som upprepas efter nx × ny rutor
    var a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    function p(i, j) { return slump((i % nx + nx) % nx, (j % ny + ny) % ny, c); }
    return (p(a, b) * (1 - u) + p(a + 1, b) * u) * (1 - v) + (p(a, b + 1) * (1 - u) + p(a + 1, b + 1) * u) * v;
  }
  /** Golvets färg i en punkt (meter): [hur mycket av färg 2 (0–1), ljushet, fog (0–1)] */
  function golvPunkt(g, x, y, px) {
    var t = g[2], a = g[5], b = g[6], i, j, m, u, v, r, n1, f = 0;
    if (t === 'planka' || t === 'stav' || t === 'nu') { u = x; x = t === 'nu' ? 3.4 - y : y; y = u; }   // brädorna går längs x, som parketten i bilden
    function fog(p, q, br) { return Math.max(0, Math.min(1, (br / 2 + px / 2 - Math.min(p, q - p)) / px)) * Math.min(1, br / px); }
    if (t === 'nu') {   // samma mönster som i lager.py (golv), så att skarven inte syns
      i = Math.floor(x / a); y += i % 2 ? 0 : 0.85; j = Math.floor(y / b); u = x - i * a; v = y - j * b;
      return [slump(i, j % 2, 9) * 0.45 + brus(x * 16 * 1.25, y * 20 / 17 * 2, 68, 8, 20) * 0.35 + brus(x * 60, y * 5, 204, 17, 3) * 0.2, 1 - 0.2 * Math.max(fog(u, a, 0.008), fog(v, b, 0.008)), 0];
    }
    if (t === 'planka' || t === 'stav') {   // längs y
      n1 = Math.round(PER / a); i = Math.floor(x / a); r = Math.round(slump(i % n1, 1, 5) * PER / b * 4) / 4 * b + (i % 3) * b / 3; j = Math.floor((y + r) / b); u = x - i * a; v = y + r - j * b; m = Math.round(PER / b);
      r = slump(i, (j % m + m) % m, 9); n1 = brus(x * 60, y * 2.5, 144, 6, i + 20) * 0.6 + brus(x * 170, y * 5, 408, 12, 3) * 0.4;
      return [r * 0.65 + n1 * 0.5 - 0.08, 1 - 0.32 * Math.max(fog(u, a, 0.003), fog(v, b, 0.003)), 0];
    }
    if (t === 'fiskben') {
      n1 = Math.round(b / a); i = Math.floor(x / a); j = Math.floor(y / a); m = ((i - j) % (2 * n1) + 2 * n1) % (2 * n1); r = Math.round(PER / a);
      if (m < n1) { u = y - j * a; v = x - (i - m) * a; r = slump(((i - m) % r + r) % r, j % r, 4); f = brus(y * 90, x * 4, 216, 10, 6); } else { u = x - i * a; v = y - (j - (2 * n1 - 1 - m)) * a; r = slump(i % r, ((j - (2 * n1 - 1 - m)) % r + r) % r, 8); f = brus(x * 90, y * 4, 216, 10, 7); }
      return [r * 0.6 + f * 0.45, (m < n1 ? 1.03 : 0.96) - 0.32 * Math.max(fog(u, a, 0.003), fog(v, b, 0.003)), 0];
    }
    if (t === 'forband' || t === 'platta' || t === 'marmor' || t === 'schack') {
      j = Math.floor(y / b); u = x + (t === 'forband' && j % 2 ? a / 2 : 0); i = Math.floor(u / a); m = Math.round(PER / a); r = slump(i % m, j, 2); f = Math.max(fog(u - i * a, a, t === 'marmor' ? 0.002 : 0.005), fog(y - j * b, b, t === 'marmor' ? 0.002 : 0.005));
      if (t === 'schack') return [(i + j) % 2, 1 - 0.03 * r, f];
      if (t === 'marmor') { v = brus(x * 2.5, y * 2.5, 6, 6, 1) + 0.5 * brus(x * 7.5, y * 7.5, 18, 18, 2) + 0.25 * brus(x * 20, y * 20, 48, 48, 3); v = Math.abs((v * 3.2) % 1 - 0.5) * 2; return [Math.pow(1 - v, 9) * 0.75, 1 - 0.03 * r, f]; }
      return [r * 0.7 + brus(x * 20, y * 20, 48, 48, 3) * 0.4, 1, f];
    }
    if (t === 'terrazzo') { v = brus(x * 45, y * 45, 108, 108, 1); u = brus(x * 70, y * 70, 168, 168, 2); return [v > 0.74 ? 0.9 : u > 0.8 ? 0.5 : 0.05, u < 0.16 ? 1.06 : 1, 0]; }
    if (t === 'matta') return [slump(Math.floor(x * 160), Math.floor(y * 160), 2) * 0.8 + brus(x * 5, y * 5, 12, 12, 4) * 0.3, 1, 0];
    return [brus(x * 2.5, y * 2.5, 6, 6, 1) * 0.6 + brus(x * 10, y * 10, 24, 24, 2) * 0.4 + slump(Math.floor(x * 160), Math.floor(y * 160), 2) * 0.15, 1, 0];
  }
  function golvTx(id, s) {   // mönstret som en bild på 2,4 × 2,4 m
    var n1 = s > 1 ? 384 : 192, k = id + n1, g, d, x, y, i, j, p, A, B, F, m, per;
    if (golvt[k]) return golvt[k];
    g = id === 'ek-nu' ? EKNU : golvInfo(id); per = g[2] === 'nu' ? 3.4 : PER; if (per > PER) n1 *= 4 / 3; d = new Float32Array(n1 * n1 * 3); m = per / n1;
    function f3(h) { h = h || '#000000'; return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
    A = f3(g[3]); B = f3(g[4]); F = f3(g[7]);
    for (y = 0, i = 0; y < n1; y++) for (x = 0; x < n1; x++) for (p = golvPunkt(g, (x + 0.5) * m, (y + 0.5) * m, m * 1.2), p[0] = Math.max(0, Math.min(1, p[0])), j = 0; j < 3; j++, i++) d[i] = (A[j] + (B[j] - A[j]) * p[0]) * p[1] * (1 - p[2]) + F[j] * p[2];
    return (golvt[k] = {d: d, n: n1, p: per});
  }
  function golvPos(t, x, y) { var a = Math.floor((x % t.p + t.p) % t.p / t.p * t.n), b = Math.floor((y % t.p + t.p) % t.p / t.p * t.n); return (Math.min(b, t.n - 1) * t.n + Math.min(a, t.n - 1)) * 3; }
  /** Färgen i det ljus som är: en mörkare färg mörknar mer i skugga och på kvällen (uppmätt på parketten och klinkern). Tabell [ljus 0–8][färgkanal][golvets färg]. */
  function ljusTabell(k) {
    if (golvt['l' + k]) return golvt['l' + k];
    var t = [], i, j, v, e, r, L = LJUS[k].golv, ref = LJUS.d.golv[0];
    for (i = 0; i <= 8; i++) for (j = 0, t[i] = []; j < 3; j++) for (v = 0, t[i][j] = new Float32Array(256); v < 256; v++) {
      e = k === 'd' ? 1 + 0.8 * (1 - i / 8) : 2.5 - 0.2 * i / 8; r = v / ref[j]; t[i][j][v] = Math.pow(r, r > 1 ? 1 : e);
    }
    return (golvt['l' + k] = t);
  }
  function laggGolv(d, G, F, L, u0, w, h, s, x0, y0, k, y1, y2) {   // raderna y1 till y2
    var a = H.inredning(), T = [], i, j, x, y, q, l, t, p, v, c, M = ljusTabell(k), LK = LJUS[k].golv, o = golvpunkt(x0, y0), ox = golvpunkt(x0 + 1 / s, y0), oy = golvpunkt(x0, y0 + 1 / s), ax = ox[0] - o[0], ay = ox[1] - o[1], bx = oy[0] - o[0], by = oy[1] - o[1];
    for (i = 0; i < HEM3D_INRED.rum.length; i++) { v = golvId(a, HEM3D_INRED.rum[i]); if (v) T[101 + i] = golvTx(v, s); }
    for (y = y1; y < y2; y++) for (x = 0; x < w; x++) {
      i = y * w + x; t = T[G[i]];
      if (!t) continue;
      p = golvPos(t, o[0] + ax * (x + 0.5) + bx * (y + 0.5), o[1] + ay * (x + 0.5) + by * (y + 0.5)); q = i * 4; l = (i - u0 * w) * 4; v = F && F[i];
      c = v ? (v === 1 ? 8 : 0) : Math.max(0, Math.min(8, Math.round((L[l + 1] - LK[1][1]) / (LK[0][1] - LK[1][1]) * 8)));
      for (j = 0; j < 3; j++) d[q + j] = Math.min(255, (v ? LK[v - 1][j] : L[l + j]) * M[c][j][Math.min(255, t.d[p + j]) | 0]);
    }
  }
  // Vad man gör: välj en vägg (i listan eller i bilden), dra den eller tryck på knapparna. 5 cm i taget.
  function rumVaggar() { return (HEM3D_INRED.flytt || []).filter(function (f) { return f[1] === rumA || f[2] === rumA; }); }
  function vaggNamn(f) { var a = f[1] === rumA ? f[2] : f[1]; return 'Vägg mot ' + (a ? rumNamn(a).toLowerCase() : 'klädkammare'); }
  function vaggNu(id) { var b = H.inredning().andra['vagg:' + id] || {}; return {d: +b.d || 0, bort: !!b.bort}; }
  function satVagg(id, d, bort) {
    var f = vaggInfo(id); d = Math.round(Math.max(f[5], Math.min(f[6], d)) * 100) / 100;
    andraInr(function (a) { if (bort) a.andra['vagg:' + id] = {bort: true, d: d}; else if (Math.abs(d) < 0.005) delete a.andra['vagg:' + id]; else a.andra['vagg:' + id] = {d: d}; });
  }
  function vaggRam(id, d) {   // den valda väggen med gul kant, där den står eller dit man drar den
    var c = n.ram, b = PLAN[rumA].n, g, f = id && vaggInfo(id), i, q, l, z;
    if (!c) return;
    c.width = b[2] * 2; c.height = b[3] * 2;
    if (!f) return;
    g = c.getContext('2d'); l = f[4].slice(); l[f[3] === 'x' ? 0 : 2] += d; l[f[3] === 'x' ? 1 : 3] += d;
    function P(i2, z2) { var h = [[0, 2], [1, 2], [1, 3], [0, 3]][i2 % 4], q2 = pkt(l[h[0]], l[h[1]], z2); return [(q2[0] - b[0]) * 2, (q2[1] - b[1]) * 2]; }
    g.beginPath();
    for (z = 0; z < 2; z++) for (i = 0; i <= 4; i++) { q = P(i, z * VH); g[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }
    for (i = 0; i < 4; i++) { q = P(i, 0); g.moveTo(q[0], q[1]); q = P(i, VH); g.lineTo(q[0], q[1]); }
    g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = 'rgba(12,32,51,0.55)'; g.stroke(); g.lineWidth = 3.5; g.strokeStyle = '#FFC24D'; g.stroke();
    g.beginPath(); for (i = 0; i < 4; i++) { q = P(i, VH); g[i ? 'lineTo' : 'moveTo'](q[0], q[1]); } g.closePath(); g.fillStyle = 'rgba(255,194,77,0.45)'; g.fill();
  }
  function vaggUnder(p) {   // väggen under fingret, med 8 cm marginal
    var g = golvpunkt(p[0], p[1]), E = strale(), bast = null, zb = -1;
    rumVaggar().forEach(function (f) {
      var v = vaggNu(f[0]), l = f[4].slice(), ax = f[3] === 'x' ? 0 : 2, z, x, y;
      if (v.bort) return;
      l[ax] += v.d - 0.08; l[ax + 1] += v.d + 0.08;
      for (z = VH; z >= 0; z -= 0.05) { x = g[0] + E[0] * z; y = g[1] + E[1] * z; if (x >= l[0] && x <= l[1] && y >= l[2] && y <= l[3]) { if (z > zb) { zb = z; bast = f[0]; } break; } }
    });
    return bast;
  }
  function vaggLista(li) {
    var l = rumVaggar(), i;
    if (!l.length) return;
    li.appendChild(el('div', 's3-grupp', 'Flytta väggar'));
    li.appendChild(el('div', 'h3-under s3-hjalp', 'Tryck på en vägg i bilden och dra den, eller använd knapparna.' + (MUS ? ' Piltangenterna fungerar också.' : '')));
    for (i = 0; i < l.length; i++) (function (f) {
      var v = vaggNu(f[0]), e = el('div', 's3-matt s3-vagg' + (vagg.val === f[0] ? ' vald' : '')), r = el('div', 's3-mattrad'), p = el('div', 's3-kallor s3-matthel'), t = f[1] === rumA ? 1 : -1, cm = Math.round(v.d * t * 100);
      function steg(tx, d, namn) { p.appendChild(knapp('h3-scen', tx, function () { vagg.val = f[0]; satVagg(f[0], v.d + d * t, false); }, namn)); }
      r.appendChild(knapp('s3-vaggnamn', vaggNamn(f), function () { vagg.val = vagg.val === f[0] ? '' : f[0]; rita(H); }));
      r.appendChild(el('div', 's3-vaggcm', v.bort ? 'borttagen' : cm ? (cm > 0 ? '+' : '−') + Math.abs(cm) + ' cm' : ''));
      e.appendChild(r);
      if (vagg.val === f[0]) {
        if (!v.bort) { steg('Rummet mindre', -0.1, 'Flytta väggen inåt'); steg('Rummet större', 0.1, 'Flytta väggen utåt'); }
        if (v.bort) p.appendChild(knapp('h3-scen', 'Sätt tillbaka väggen', function () { satVagg(f[0], v.d, false); })); else p.appendChild(knapp('h3-scen', 'Ta bort väggen', function () { satVagg(f[0], v.d, true); }));
        if (!v.bort && cm) p.appendChild(knapp('h3-scen', 'Som från början', function () { satVagg(f[0], 0, false); }));
        e.appendChild(p);
      }
      li.appendChild(e);
    })(l[i]);
  }
  function golvLista(li) {
    var a = H.inredning(), nu = golvId(a, rumA) || 'ek0', p = el('div', 's3-farger s3-golv'), l = [['ek0', GOLV0[rumA] ? 'Parkett' : 'Som nu']].concat(GOLV);
    li.appendChild(el('div', 'h3-under s3-hjalp', 'Välj ett golv, så läggs det i hela rummet direkt.'));
    l.forEach(function (g) {
      var b = knapp('s3-farg' + (nu === g[0] ? ' vald' : ''), '', function () { andraInr(function (x) { x.rum[rumA] = x.rum[rumA] || {}; if (g[0] === (GOLV0[rumA] || 'ek0')) delete x.rum[rumA].golv; else x.rum[rumA].golv = g[0]; }); }, g[1]), r = el('div', 's3-prov'), t = golvTx(g[0] === 'ek0' ? 'ek-nu' : g[0], 1), c = duk(150, 88), o = c.getContext('2d'), d = o.createImageData(150, 88), x, y, i, q;
      for (y = 0, q = 0; y < 88; y++) for (x = 0; x < 150; x++, q += 4) { i = golvPos(t, x / 110, y / 110); d.data[q] = t.d[i]; d.data[q + 1] = t.d[i + 1]; d.data[q + 2] = t.d[i + 2]; d.data[q + 3] = 255; }
      o.putImageData(d, 0, 0); r.appendChild(c); b.appendChild(r); b.appendChild(el('div', '', g[1])); p.appendChild(b);
    });
    li.appendChild(p);
  }
  function pkt(x, y, z) { var q = HEM3D_INRED.q; return [q[0][0] + q[1][0] * x + q[2][0] * y, q[0][1] + q[1][1] * x + q[2][1] * y + q[3] * (z || 0)]; }
  function golvpunkt(px, py) {
    var q = HEM3D_INRED.q, a = px - q[0][0], b = py - q[0][1], d = q[1][0] * q[2][1] - q[2][0] * q[1][1];
    return [(a * q[2][1] - q[2][0] * b) / d, (q[1][0] * b - a * q[1][1]) / d];
  }
  /** Möbelns plats i remsan och i lägenhetsbilden. s = skala (1 eller 2), x0/y0 = dukens hörn. */
  function remsa(o, s, x0, y0, om) {
    if (om) { var pp = pkt(o.x, o.y); return {sx: 0, w: om.b, h: om.d, x: Math.round((pp[0] - x0) * s + om.x * s / 2), y: Math.round((pp[1] - y0) * s + om.y * s / 2), b: Math.max(1, Math.round(om.b * s / 2)), d: Math.max(1, Math.round(om.d * s / 2))}; }
    var l = o.m.r, t = (o.r + sida) % l.length, sx = 0, p = pkt(o.x, o.y);
    for (var i = 0; i < t; i++) sx += l[i][2];
    return {sx: sx, w: l[t][2], h: l[t][3], x: Math.round((p[0] - x0) * s + l[t][0] * s / 2), y: Math.round((p[1] - y0) * s + l[t][1] * s / 2), b: Math.round(l[t][2] * s / 2), d: Math.round(l[t][3] * s / 2)};
  }
  function duk(b, h) { var c = document.createElement('canvas'); c.width = b; c.height = h; return c; }
  /** Dukar som läses punkt för punkt hålls i vanligt minne: att hämta dem från grafikkretsen är långsamt på plattan. */
  function lasbar(c) { return c.getContext('2d', {willReadFrequently: true}) || c.getContext('2d'); }
  function punkter(im, r, b, d, mjuk) {
    var c = duk(b, d), g = lasbar(c);
    g.imageSmoothingEnabled = mjuk;
    g.drawImage(im, r[0], r[1], r[2], r[3], 0, 0, b, d);
    return g.getImageData(0, 0, b, d).data;
  }
  /** Sätter ihop lägenheten (rum = '') eller ett rum i dubbel upplösning. klar(duk); null om det inte gick. */
  function satthop(rum, klar, tyst) {   // tyst = förbered i bakgrunden
    var nyckel = rum ? sida + rum + (morkBild() ? 'n' : 'd') + egen() + inr.drar : sidnyckel(), k = morkBild() ? 'k' : 'd', plats = rum ? 'rum' : 'sida' + sida;   // varje sida sparas för sig: bara första gången tar tid
    if (inr.klara[plats] && inr.klara[plats].nyckel === nyckel) { if (rum) inr.agare = inr.klara[plats].agare; else inr.jobb = null; klar(inr.klara[plats].duk); return; }
    var nytt = rum && PLAN[rum].nytt, bas = sidfil((nytt ? 'tom2-' : 'tom-' + (rum ? rum + '-' : '')) + k + '.webp'), hojd = sidfil('z' + (nytt ? '2' : rum ? '-' + rum : '') + '.png'), ljusbild = golvval() ? sidfil('gl-' + k + '.webp') : '', behov = ljusbild ? [bas, hojd, ljusbild] : [bas, hojd], l = moblerNu(), kvar, i;
    // Hela lägenheten ritas i små bitar (gor): samma bild som redan är på gång delas, en äldre avbryts.
    var jobb = null;
    if (!rum) {
      if (inr.jobb && inr.jobb.nyckel === nyckel) { inr.jobb.klara.push(klar); return; }
      if (!tyst && inr.tyst && inr.tyst.nyckel === nyckel) {   // förbereds redan: gör klart den med full fart
        inr.jobb = inr.tyst; inr.tyst = null; inr.jobb.klara.push(klar);
        inr.jobb.behov.forEach(function (x) { bild(x, function () {}); });
        return;
      }
      jobb = {nyckel: nyckel, klara: [klar], sida: sida, behov: []};
      if (tyst) inr.tyst = jobb; else inr.jobb = jobb;
    }
    var s = rum ? 2 : 1, upp = rum ? LUFT : 0, r = rum ? [PLAN[rum].n[0], PLAN[rum].n[1] - upp, PLAN[rum].n[2], PLAN[rum].n[3] + upp] : [0, 0, W, H0], w = r[2] * s, h = r[3] * s, u0 = upp * s;
    l = l.filter(function (o) { if (rum && o.k === inr.drar) return false; o.p = remsa(o, s, r[0], r[1]); return o.m.s || o.p.x < w && o.p.y < h && o.p.x + o.p.b > 0 && o.p.y + o.p.d > 0; });
    for (i = 0; i < l.length; i++) { if (behov.indexOf('inred/' + l[i].t + '-z.png') < 0) behov.push('inred/' + l[i].t + '-z.png', 'inred/' + l[i].t + '-' + k + '.webp'); }
    if (jobb) jobb.behov = behov;
    kvar = behov.length;
    if (rum) { inr.laddar = true; inrVisa(); }
    function ett() {
      if (--kvar > 0) return;
      if (rum) inr.laddar = false;
      try {
        var g = gor();
        if (rum) { while (g.steg.length) g.steg.shift()(); klar(g.c); } else bitvis(g);
      } catch (e) { trasig(e); }
      if (rum) inrVisa();
    }
    function trasig(e) {
      if (jobb && inr.tyst === jobb) { inr.tyst = null; if (window.console) console.error('förberedelse', e); return; }
      if (jobb && inr.jobb === jobb) inr.jobb = null; if (window.console) console.error('inredning', e); inrFel('Rummet gick inte att rita: ' + (e && e.message || e));
    }
    /** Några millisekunder i taget, så att skärmen svarar och ugglan rör sig medan lägenheten ritas (2026-12-31: hacket var 463 ms även på en snabb dator). */
    function bitvis(g) {
      var tyst = inr.tyst === jobb;
      if (inr.jobb === jobb && jobb.sida !== sida) inr.jobb = null;
      if (inr.jobb !== jobb && !tyst) return;   // snurrad eller ändrad igen: den nya bilden gäller
      if (tyst && (inr.jobb || drar || document.hidden || Date.now() - inr.ror < 3000)) { setTimeout(function () { bitvis(g); }, 1000); return; }
      try {
        var t = Date.now();
        iSida(jobb.sida, function () { while (g.steg.length && Date.now() - t < (tyst ? 5 : 14)) g.steg.shift()(); });
        if (g.steg.length) { setTimeout(function () { bitvis(g); }, tyst ? 40 : 0); return; }
        if (tyst) inr.tyst = null; else inr.jobb = null;
        for (var i = 0; i < jobb.klara.length; i++) jobb.klara[i](g.c);
      } catch (e) { trasig(e); }
    }
    function hog(m) { return m.las ? m.m.h > 2 && (rum === 'hallen' || rum === 'entre') : m.rum === rum && m.m.h > 1.25; }   // når över väggarna: ritas också utanför rummets mask
    /** Arbetet delat i små steg som körs i ordning. Ger {c: duken, steg: [funktioner]}. */
    function gor() {
      var c = duk(w, h), g = lasbar(c), bild1, d, zz, N = w * h, Z = new Uint8Array(N), G = new Uint8Array(N), A = new Uint8Array(N), a = H.inredning(), ton = [], F, L, sv, ho, steg = [], i;
      function rader(y0, f) { for (var y = y0; y < h; y += 80) (function (y1, y2) { steg.push(function () { f(y1, y2); }); })(y, Math.min(h, y + 80)); }
      function varje(f) { l.forEach(function (o, j) { steg.push(function () { f(o, j); }); }); }
      steg.push(function () {
        if (nytt) g.drawImage(bilder[bas], r[0] * 2, (r[1] + upp) * 2, w, h - u0, 0, u0, w, h - u0); else g.drawImage(bilder[bas], 0, u0, w, h - u0);
      }, function () { bild1 = g.getImageData(0, 0, w, h); d = bild1.data; }, function () {
        zz = punkter(bilder[hojd], nytt ? [r[0] * 2, (r[1] + upp) * 2, w, h - u0] : [0, 0, w, h - u0], w, h - u0, false);
        for (var j = 0, v; j < HEM3D_INRED.rum.length; j++) {
          v = a.rum[HEM3D_INRED.rum[j]]; v = v && v.vagg;
          if (/^#[0-9a-f]{6}$/i.test(v || '')) ton[j + 1] = [parseInt(v.slice(1, 3), 16) / 236, parseInt(v.slice(3, 5), 16) / 233, parseInt(v.slice(5, 7), 16) / 227];
        }
      });
      rader(u0, function (y1, y2) { for (var j = y1 * w, o = (y1 - u0) * w * 4; j < y2 * w; j++, o += 4) { Z[j] = zz[o] === 255 ? 0 : zz[o]; G[j] = zz[o + 1]; } });
      steg.push(function () {
        F = byggOm(d, Z, G, w, h, s, r[0], r[1], k);
        if (vagg.l) c.nyljus = {G: G, Z: new Uint8Array(Z), w: w, h: h, rum: ljusRum(), klar: {}};
      });
      if (ljusbild) {
        steg.push(function () { L = punkter(bilder[ljusbild], [r[0], r[1] + upp, w / s, (h - u0) / s], w, h - u0, true); });
        HEM3D_INRED.rum.forEach(function (x) { var v = golvId(a, x); if (v) steg.push(function () { golvTx(v, s); }); });
        steg.push(function () { ljusTabell(k); });
        rader(u0, function (y1, y2) { laggGolv(d, G, F, L, u0, w, h, s, r[0], r[1], k, y1, y2); });
      }
      rader(u0, function (y1, y2) {
        if (!ton.length) return;
        for (var j = y1 * w, q = j * 4, v; j < y2 * w; j++, q += 4) {
          v = ton[G[j]];
          if (v) { d[q] = Math.min(255, d[q] * v[0]); d[q + 1] = Math.min(255, d[q + 1] * v[1]); d[q + 2] = Math.min(255, d[q + 2] * v[2]); }
        }
      });
      // mattorna, sedan alla skuggor på golvet, sedan möblerna (höjden avgör vad som syns)
      varje(function (o) {
        var u = o.m.s ? omforma(o, k) : null;
        if (u) o.p = remsa(o, s, r[0], r[1], u);
        o.f = punkter(u ? u.c : bilder['inred/' + o.t + '-' + k + '.webp'], [o.p.sx, 0, o.p.w, o.p.h], o.p.b, o.p.d, true);
        o.z = punkter(u ? u.z : bilder['inred/' + o.t + '-z.png'], [o.p.sx, 0, o.p.w, o.p.h], o.p.b, o.p.d, false);
        o.g = 101 + HEM3D_INRED.rum.indexOf(o.rum);
      });
      function mobel(pass, o, j) {
        var matta = o.m.k === 'rug', f = o.f, fz = o.z, b = o.p.b, x, y, u, q;
        if ((pass === 0 && !matta) || (pass === 2 && matta)) return;
        for (y = Math.max(0, -o.p.y); y < o.p.d && y + o.p.y < h; y++) for (x = Math.max(0, -o.p.x); x < b && x + o.p.x < w; x++) {
          u = (y * b + x) * 4;
          var al = f[u + 3], zv = fz[u], i1 = (y + o.p.y) * w + x + o.p.x;
          if (!al) continue;
          if (pass === 1) { if (zv !== 255 || Z[i1] > 1 || G[i1] !== o.g) continue; }
          else if (zv === 255 || (pass ? zv + 1 < Z[i1] : Z[i1] > 1)) continue;
          q = i1 * 4; al /= 255;
          d[q] += (f[u] - d[q]) * al; d[q + 1] += (f[u + 1] - d[q + 1]) * al; d[q + 2] += (f[u + 2] - d[q + 2]) * al;
          if (pass !== 1) { A[i1] = j + 1; Z[i1] = pass ? zv : 1; if (d[q + 3] < f[u + 3]) d[q + 3] = f[u + 3]; }
        }
      }
      for (i = 0; i < 3; i++) (function (pass) { varje(function (o, j) { mobel(pass, o, j); }); })(i);
      steg.push(function () { g.putImageData(bild1, 0, 0); }, function () { c.svart = duk(w, h); sv = c.svart.getContext('2d').createImageData(w, h); });
      rader(0, function (y1, y2) { for (var j = y1 * w, q = j * 4, u; j < y2 * w; j++, q += 4) if (A[j]) { u = Math.max(d[q], d[q + 1], d[q + 2]) / (k === 'k' ? 110 : 190); if (u < 1) sv.data[q + 3] = 235 * (1 - u); } });
      steg.push(function () { c.svart.getContext('2d').putImageData(sv, 0, 0); });
      if (rum && l.some(function (m) { return hog(m); })) steg.push(function () {
        c.hoga = duk(w, h); ho = c.hoga.getContext('2d').createImageData(w, h);
        for (var j = 0, q = 0; j < N; j++, q += 4) if (A[j] && hog(l[A[j] - 1])) { ho.data[q] = d[q]; ho.data[q + 1] = d[q + 1]; ho.data[q + 2] = d[q + 2]; ho.data[q + 3] = d[q + 3]; }
        c.hoga.getContext('2d').putImageData(ho, 0, 0);
      });
      steg.push(function () {
        inr.klara[plats] = {nyckel: nyckel, duk: c, agare: rum ? {a: A, w: w, h: h, l: l} : null};
        if (rum) inr.agare = inr.klara[plats].agare;
      });
      return {c: c, steg: steg};
    }
    for (i = 0; i < behov.length; i++) bild(behov[i], ett, tyst);
  }
  /** Golvlamporna lyser när ljuset är tänt i rummet där de står. */
  function lampsken(g, ljus, z, x0, y0) {
    var l = moblerNu(), pa = {}, i;
    for (i = 0; i < ljus.length; i++) pa[ljus[i][0]] = ljus[i][1];
    for (i = 0; i < l.length; i++) {
      if (l[i].m.k !== 'lamp' || !pa[l[i].rum]) continue;
      var lm = l[i].m, l0 = lm.l || 0, gm = HEM3D_INRED.mobler[l[i].t], gl = gm.h > 1.4 ? 1.33 : l0 + 0.7 * (gm.h - l0), p = pkt(l[i].x, l[i].y, lm.s ? l0 + lm.s[3] / 100 + (gl - l0) * lm.s[2] : gl), x = (p[0] - x0) * z, y = (p[1] - y0) * z, R = 46 * z, t = g.createRadialGradient(x, y, 0, x, y, R);
      t.addColorStop(0, 'rgba(255,206,140,0.95)'); t.addColorStop(0.2, 'rgba(255,186,110,0.55)'); t.addColorStop(1, 'rgba(255,170,90,0)');
      g.globalAlpha = pa[l[i].rum] * (morkBild() ? 1 : 0.6); g.fillStyle = t; g.fillRect(x - R, y - R, 2 * R, 2 * R);
    }
  }

  function oppnaInred() {
    inr.fel = false; inr.varfor = ''; inr.angra = []; inr.val = ''; inr.grupp = 'nu';
    inrLadda(function () { if (vy === 'rum') visaVy('inred'); });
  }
  function kopia(o) { return JSON.parse(JSON.stringify(o)); }
  /** Gör en ändring i inredningen: f(a) ändrar kopian, som sparas. */
  function andraInr(f) {
    var a = H.inredning();
    inr.angra.push(kopia(a));
    if (inr.angra.length > 40) inr.angra.shift();
    a = kopia(a); f(a);
    H.sparaInredning(a);
    rita(H);
  }
  function valdMobel() { var l = moblerNu(); for (var i = 0; i < l.length; i++) if (l[i].k === inr.val) return l[i]; return null; }
  /** Håller möbeln inne i rummet (5 cm i taget). */
  function inne(o, x, y) {
    var p = HEM3D_INRED.golv[rumA], x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, b = o.r % 2 ? o.m.d : o.m.b, d = o.r % 2 ? o.m.b : o.m.d;
    for (var i = 0; i < p.length; i++) { x0 = Math.min(x0, p[i][0]); x1 = Math.max(x1, p[i][0]); y0 = Math.min(y0, p[i][1]); y1 = Math.max(y1, p[i][1]); }
    function hall(v, a, c, m) { return c - a <= m ? (a + c) / 2 : Math.max(a + m / 2, Math.min(c - m / 2, Math.round(v * 20) / 20)); }
    x = hall(x, x0, x1, b); y = hall(y, y0, y1, d);
    return rumVid(x, y) === rumA ? [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000] : null;
  }
  function flyttaTill(k, x, y, r) { andraInr(function (a) { var b = a.andra[k] || {}; b.x = x; b.y = y; b.r = r; a.andra[k] = b; }); }
  // Tangenterna (Yuri 2026-12-30: "om jag lägger ut möbler på mac så ska jag kunna styra med pilarna"): pilarna flyttar den valda möbeln
  // 5 cm åt det håll pilen pekar i bilden (Skift = 25 cm), R vrider, Backsteg tar bort, Cmd+Z ångrar. Sparas när tangenten släpps.
  var pil = {o: null, t: 0};
  function pilKlar() {
    var o = pil.o; clearTimeout(pil.t); pil.o = null;
    if (!o) return;
    drar = false; inr.drar = '';
    flyttaTill(o.k, o.x, o.y, o.r * 90);
  }
  function pilVagg(k, steg) {   // den valda väggen, åt det håll pilen pekar i bilden
    var f = vagg.val && vaggInfo(vagg.val), v = f && vaggNu(vagg.val), e;
    if (!f || v.bort) return false;
    e = HEM3D_INRED.q[f[3] === 'x' ? 1 : 2]; satVagg(vagg.val, v.d + steg * ((k === 37 || k === 39 ? e[0] : e[1]) * (k === 39 || k === 40 ? 1 : -1) > 0 ? 1 : -1), false);
    return true;
  }
  function pilTryck(k, steg) {   // 37 vänster, 38 upp, 39 höger, 40 ner. Golvets axlar går snett i bilden: höger = snett ner åt höger
    if (inr.flik === 'vaggar') return pilVagg(k, steg);
    var v = pil.o || valdMobel(), q = HEM3D_INRED.q, h = k === 37 || k === 40 ? -1 : 1, ner = k === 39 || k === 40 ? 1 : -1, i, d, p;
    if (!v) return false;
    if (!pil.o) { pil.o = {k: v.k, t: v.t, m: v.m, r: v.r, x: v.x, y: v.y}; drar = true; inr.drar = v.k; ritaNara(); }
    v = pil.o;
    for (i = 0; i < 4; i++) {
      d = [[1, 0], [-1, 0], [0, 1], [0, -1]][i];
      if ((q[1][0] * d[0] + q[2][0] * d[1]) * h <= 0 || (q[1][1] * d[0] + q[2][1] * d[1]) * ner <= 0) continue;
      p = inne(v, v.x + d[0] * steg, v.y + d[1] * steg);
      if (p) { v.x = p[0]; v.y = p[1]; }
    }
    ritaRam(v, true);
    clearTimeout(pil.t); pil.t = setTimeout(pilKlar, 1200);
    return true;
  }
  function angraInr() { if (!inr.angra.length) return; H.sparaInredning(inr.angra.pop()); if (!valdMobel()) inr.val = ''; rita(H); }
  window.addEventListener('keydown', function (e) {
    var k = e.keyCode, a = document.activeElement, gjort = true;
    if (!H || vy !== 'inred' || inr.data !== 2 || !n.vy || !n.vy.offsetWidth || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) return;
    if (k >= 37 && k <= 40 && !e.metaKey && !e.ctrlKey && !e.altKey) gjort = pilTryck(k, e.shiftKey ? 0.25 : 0.05);
    else if (k === 188 || k === 190) { pilKlar(); snurra(k === 190 ? 1 : -1); }   // , och .
    else if (k === 90 && (e.metaKey || e.ctrlKey)) { pilKlar(); angraInr(); }
    else if (k === 82 && !e.metaKey && !e.ctrlKey && valdMobel()) { pilKlar(); vridVald(); }
    else if ((k === 8 || k === 46) && valdMobel()) { pilKlar(); taBort(inr.val); }
    else gjort = false;
    if (gjort) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  window.addEventListener('keyup', function (e) { if (pil.o && e.keyCode >= 37 && e.keyCode <= 40) pilKlar(); }, true);
  window.addEventListener('blur', pilKlar);
  var MUS = !!(window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches);   // dator: visa vad tangenterna gör
  /** Närmaste lediga plats från rummets mitt, även vriden. Mattor får ligga under annat. */
  function ledigt(o, g) {
    var l = o.m.k === 'rug' ? [] : moblerNu().filter(function (q) { return q.rum === rumA && q.m.k !== 'rug'; }), bast = null, r, i, x, y;
    for (r = 0; r < Math.min(2, o.m.r.length); r++) for (x = -4; x <= 4; x += 0.2) for (y = -4; y <= 4; y += 0.2) {
      var p = inne({m: o.m, r: r}, g[0] + x, g[1] + y), b = r ? o.m.d : o.m.b, d = r ? o.m.b : o.m.d, fri = !!p;
      for (i = 0; fri && i < l.length; i++) { var q = l[i], v = q.r % 2; if (Math.abs(p[0] - q.x) < (b + (v ? q.m.d : q.m.b)) / 2 && Math.abs(p[1] - q.y) < (d + (v ? q.m.b : q.m.d)) / 2) fri = false; }
      if (!fri) continue;
      var c = Math.pow(p[0] - g[0], 2) + Math.pow(p[1] - g[1], 2) + r * 0.1;
      if (!bast || c < bast[3]) bast = [p[0], p[1], r * 90, c];
    }
    return bast;
  }
  function laggTill(t) {
    var m = HEM3D_INRED.mobler[t], g = golvpunkt(PLAN[rumA].c[0], PLAN[rumA].c[1]), o = {m: m, r: 0}, p = ledigt(o, g) || inne(o, g[0], g[1]) || g;
    inr.val = 'x' + H.inredning().extra.length;
    andraInr(function (a) { a.extra.push({t: t, kat: m.k, b: m.b, d: m.d, h: m.h, x: p[0], y: p[1], r: p[2] || 0}); });
  }
  /** Byter färg på luckorna: på den valda delen, eller på allt i rummet som har luckor. */
  function bytLucka(f, alla) {
    var l = moblerNu().filter(function (o) { return o.rum === rumA && (alla || o.k === inr.val) && luckId(o.t, f); });
    andraInr(function (a) { l.forEach(function (o) { var b = a.andra[o.k] || {}; b.t = luckId(o.t, f); a.andra[o.k] = b; }); });
  }
  // MARK: storlek och höjd i rutan
  function mattNu(o) { var z = o.m.l || 0, l = o.m.s ? o.m.s[3] / 100 : 0; return {b: o.m.b, d: o.m.d, h: o.m.h - z - l, z: z + l}; }
  /** Nytt mått på den valda möbeln, sparas som en ändring. En sida som stod mot väggen gör det efteråt också. */
  function sparaMatt(o, v) {
    var g = HEM3D_INRED.mobler[o.t], m = matt(g, v), p = HEM3D_INRED.golv[rumA], ny = [o.x, o.y], i, j;
    for (i = 0; i < 2; i++) {
      var hf = ((o.r % 2) === i ? o.m.b : o.m.d) / 2, hn = ((o.r % 2) === i ? m.b : m.d) / 2, lo = 1e9, hi = -1e9;
      for (j = 0; j < p.length; j++) { lo = Math.min(lo, p[j][i]); hi = Math.max(hi, p[j][i]); }
      if (ny[i] - hf < lo + 0.06) ny[i] += hn - hf; else if (ny[i] + hf > hi - 0.06) ny[i] -= hn - hf;
    }
    if (Math.abs(ny[0] - o.x) + Math.abs(ny[1] - o.y) < 0.001 && m.b <= o.m.b + 0.001 && m.d <= o.m.d + 0.001) i = [o.x, o.y];
    else i = inne({m: m, r: o.r}, ny[0], ny[1]) || [o.x, o.y];
    andraInr(function (a) {
      var b = a.andra[o.k] || {}, k;
      b.x = i[0]; b.y = i[1]; b.r = o.r * 90;
      for (k in {b: 1, d: 1, h: 1, z: 1}) if (v[k] === undefined) delete b[k]; else b[k] = Math.round(v[k] * 1000) / 1000;
      a.andra[o.k] = b;
    });
  }
  function storlek(o) {
    var e = el('div', 's3-matt'), v = mattNu(o), g = HEM3D_INRED.mobler[o.t], bas = mattNu({m: g}), matta = o.m.k === 'rug', falt = {}, t = 0, hall = 0;
    var GR = {b: [0.05, 6], d: [0.02, 6], h: [0.02, 2.5], z: [0, 2.4]};
    function grans(k, x) { x = Math.max(GR[k][0], Math.min(k === 'h' ? Math.max(0.02, 2.54 - v.z) : k === 'z' ? Math.max(0, 2.54 - v.h) : GR[k][1], x)); return Math.round(x * 1000) / 1000; }
    function visa() { for (var k in falt) falt[k].value = String(Math.round(v[k] * 1000) / 10).replace('.', ','); var m = {k: o.k, t: o.t, m: matt(g, v), r: o.r, x: o.x, y: o.y}; ritaRam(m); }
    function klart() { clearTimeout(t); t = 0; if (!drar) return; drar = false; sparaMatt(o, v); }
    function andra(f) { drar = true; f(); visa(); clearTimeout(t); t = setTimeout(klart, 700); }
    function stega(k, d) { andra(function () { v[k] = grans(k, Math.round((v[k] + d) * 100) / 100); }); }
    function knappen(k, namn, tecken, d) {   // håll inne = fortsätter, snabbare efter en stund
      var b = el('div', 's3-steg', tecken), nu = 0; b.setAttribute('role', 'button'); b.setAttribute('aria-label', namn);
      function sluta() { clearTimeout(hall); hall = 0; document.removeEventListener('mouseup', sluta); }
      function mer() { nu++; stega(k, nu > 10 ? d * 5 : d); hall = setTimeout(mer, nu === 1 ? 420 : 110); }
      b.addEventListener('touchstart', function (ev) { if (ev.cancelable) ev.preventDefault(); sluta(); nu = 0; mer(); }, {passive: false});
      b.addEventListener('touchend', sluta); b.addEventListener('touchcancel', sluta);
      b.addEventListener('mousedown', function (ev) { ev.preventDefault(); sluta(); nu = 0; mer(); document.addEventListener('mouseup', sluta); });
      return b;
    }
    function rad(k, namn) {
      var r = el('div', 's3-mattrad'), i = document.createElement('input');
      i.type = 'text'; i.setAttribute('inputmode', 'decimal'); i.className = 's3-mattal'; i.setAttribute('aria-label', namn + ' i centimeter'); falt[k] = i;
      i.onfocus = function () { klart0(); i.select(); };
      i.onchange = function () { var x = parseFloat(i.value.replace(',', '.')); if (isNaN(x)) { visa(); return; } v[k] = grans(k, x / 100); drar = true; klart(); };
      i.onkeydown = function (ev) { if (ev.keyCode === 13) i.blur(); };
      r.appendChild(el('div', 's3-mattnamn', namn)); r.appendChild(knappen(k, namn + ' mindre', '−', -0.01)); r.appendChild(i); r.appendChild(el('div', 's3-cm', 'cm')); r.appendChild(knappen(k, namn + ' mer', '+', 0.01));
      e.appendChild(r);
    }
    function klart0() { if (t) { clearTimeout(t); t = 0; } }
    function hela(f) { andra(function () { ['b', 'd', 'h'].forEach(function (k) { if (k !== 'h' || !matta) v[k] = grans(k, v[k] * f); }); }); }
    rad('b', 'Bredd'); rad('d', 'Djup');
    if (!matta) { rad('h', 'Höjd'); rad('z', 'Över golvet'); }
    var p = el('div', 's3-kallor s3-matthel');
    p.appendChild(knapp('h3-scen', 'Mindre', function () { hela(1 / 1.05); }, 'Hela möbeln mindre')); p.appendChild(knapp('h3-scen', 'Större', function () { hela(1.05); }, 'Hela möbeln större'));
    if (o.m.s) p.appendChild(knapp('h3-scen', 'Som från början', function () { klart0(); drar = false; sparaMatt(o, {}); }));
    e.appendChild(p);
    for (var k in falt) falt[k].value = String(Math.round(v[k] * 1000) / 10).replace('.', ',');
    return e;
  }
  function vridVald() { var o = valdMobel(); if (!o) return; var r = (o.r + 1) % 4, p = inne({m: o.m, r: r}, o.x, o.y) || [o.x, o.y]; flyttaTill(o.k, p[0], p[1], r * 90); }
  function taBort(k) { inr.val = ''; andraInr(function (a) { var b = a.andra[k] || {}; b.bort = true; a.andra[k] = b; }); }
  function aterstall() {
    inr.val = '';
    var l = moblerNu();
    andraInr(function (a) {
      for (var i = 0; i < l.length; i++) if (l[i].rum === rumA && l[i].k.charAt(0) === 'x') a.andra[l[i].k] = {bort: true};
      for (i = 0; i < HEM3D_INRED.start.length; i++) { var s = HEM3D_INRED.start[i]; if (rumVid(s[2], s[3]) === rumA) delete a.andra[s[0]]; }
      if (a.rum[rumA]) { delete a.rum[rumA].vagg; delete a.rum[rumA].golv; }
      rumVaggar().forEach(function (f) { delete a.andra['vagg:' + f[0]]; });
    });
  }
  /** Ramen runt den valda möbeln, och möbeln själv medan man drar den. */
  function ritaRam(o, dra) {
    var c = n.ram, b = PLAN[rumA].n, g;
    if (!c) return;
    c.width = b[2] * 2; c.height = b[3] * 2;
    if (!o) return;
    g = c.getContext('2d');
    if (dra) { var im = bilder['inred/' + o.t + (morkBild() ? '-k.webp' : '-d.webp')], om = o.m.s ? omforma(o, morkBild() ? 'k' : 'd') : null, p = remsa(o, 2, b[0], b[1], om); if (om || (im && im._ok)) g.drawImage(om ? om.c : im, p.sx, 0, p.w, p.h, p.x, p.y, p.b, p.d); }
    var w = (o.r % 2 ? o.m.d : o.m.b) / 2 + 0.05, d = (o.r % 2 ? o.m.b : o.m.d) / 2 + 0.05, h = [[-w, -d], [w, -d], [w, d], [-w, d]];
    g.beginPath();
    for (var i = 0; i < 4; i++) { var q = pkt(o.x + h[i][0], o.y + h[i][1]); g[i ? 'lineTo' : 'moveTo']((q[0] - b[0]) * 2, (q[1] - b[1]) * 2); }
    g.closePath(); g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = 'rgba(12,32,51,0.55)'; g.stroke(); g.lineWidth = 3.5; g.strokeStyle = '#FFC24D'; g.stroke();
    if (o.m.s && !dra) {   // ändrad storlek eller höjd: hela lådan syns, från undersidan till ovansidan
      var bo = (o.m.l || 0) + o.m.s[3] / 100, nivaer = bo > 0.02 ? [bo, o.m.h] : [o.m.h], j;
      g.lineWidth = 2; g.setLineDash([9, 7]); g.beginPath();
      for (j = 0; j < nivaer.length; j++) for (i = 0; i <= 4; i++) { q = pkt(o.x + h[i % 4][0], o.y + h[i % 4][1], nivaer[j]); g[i ? 'lineTo' : 'moveTo']((q[0] - b[0]) * 2, (q[1] - b[1]) * 2); }
      for (i = 0; i < 4; i++) { q = pkt(o.x + h[i][0], o.y + h[i][1]); g.moveTo((q[0] - b[0]) * 2, (q[1] - b[1]) * 2); q = pkt(o.x + h[i][0], o.y + h[i][1], o.m.h); g.lineTo((q[0] - b[0]) * 2, (q[1] - b[1]) * 2); }
      g.stroke(); g.setLineDash([]);
    }
  }
  function byggRam(e) {
    var b = PLAN[rumA].n, k = Math.min(850 / b[2], 780 / b[3], 2.8), c = el('canvas', 's3-ram'), d = null;
    c.style.width = b[2] * k + 'px'; c.style.height = b[3] * k + 'px'; c.style.left = 616 - b[2] * k / 2 + 'px'; c.style.top = 640 - b[3] * k / 2 + 'px';
    n.ram = c; e.appendChild(c);
    function plats(ev) { var t = ev.touches && ev.touches[0] ? ev.touches[0] : ev, r = c.getBoundingClientRect(); return [(t.clientX - r.left) / r.width * b[2] + b[0], (t.clientY - r.top) / r.height * b[3] + b[1]]; }
    function traffa(p) {   // möbeln under fingret, eller den närmaste inom en halv fingerbredd
      var a = inr.agare, x = Math.round((p[0] - b[0]) * 2), y = Math.round((p[1] - b[1] + LUFT) * 2), R, i, v;
      for (R = 0; a && R <= 24; R += 8) for (i = 0; i < (R ? 8 : 1); i++) {
        var xx = x + Math.round(Math.cos(i * 0.785) * R), yy = y + Math.round(Math.sin(i * 0.785) * R);
        v = xx >= 0 && yy >= 0 && xx < a.w && yy < a.h ? a.a[yy * a.w + xx] : 0;
        if (v && a.l[v - 1].rum === rumA && !a.l[v - 1].las) return a.l[v - 1];
      }
      return null;
    }
    function ned(ev) {
      if (inr.flik === 'vaggar') {
        var pv = plats(ev), id = vaggUnder(pv), gv = golvpunkt(pv[0], pv[1]);
        if (ev.cancelable && id) ev.preventDefault();
        if (id !== vagg.val && (id || vagg.val)) { vagg.val = id || ''; rita(H); }
        if (id) d = {vagg: id, ax: vaggInfo(id)[3] === 'x' ? 0 : 1, fran: vaggNu(id).d, till: vaggNu(id).d, g: gv, px: pv[0], py: pv[1], ror: false};
        return;
      }
      if (inr.flik !== 'mobler') return;
      var p = plats(ev), o = traffa(p), g = golvpunkt(p[0], p[1]);
      if (ev.cancelable) ev.preventDefault();
      if (!o) { if (inr.val) { inr.val = ''; rita(H); } return; }
      if (inr.val !== o.k) { inr.val = o.k; rita(H); }
      d = {o: {k: o.k, t: o.t, m: o.m, r: o.r, x: o.x, y: o.y}, dx: g[0] - o.x, dy: g[1] - o.y, px: p[0], py: p[1], ror: false};
    }
    function flytta(ev) {
      if (!d) return;
      var p = plats(ev), g = golvpunkt(p[0], p[1]);
      if (ev.cancelable) ev.preventDefault();
      if (d.vagg) {
        if (!d.ror) { if (Math.abs(p[0] - d.px) + Math.abs(p[1] - d.py) < 5) return; d.ror = drar = true; }
        var fv = vaggInfo(d.vagg); d.till = Math.max(fv[5], Math.min(fv[6], Math.round((d.fran + g[d.ax] - d.g[d.ax]) * 20) / 20)); vaggRam(d.vagg, d.till); return;
      }
      if (!d.ror) { if (Math.abs(p[0] - d.px) + Math.abs(p[1] - d.py) < 5) return; d.ror = drar = true; inr.drar = d.o.k; ritaNara(); }
      var q = inne(d.o, g[0] - d.dx, g[1] - d.dy);
      if (q) { d.o.x = q[0]; d.o.y = q[1]; }
      ritaRam(d.o, true);
    }
    function upp() {
      document.removeEventListener('mousemove', flytta); document.removeEventListener('mouseup', upp);
      if (!d) return;
      if (d.vagg) { var dv = d; d = null; drar = false; if (dv.ror && Math.abs(dv.till - dv.fran) > 0.004) satVagg(dv.vagg, dv.till, false); return; }
      var o = d.o, r = d.ror; d = null; drar = false; inr.drar = '';
      if (r) flyttaTill(o.k, o.x, o.y, o.r * 90);
    }
    c.addEventListener('touchstart', ned, {passive: false}); c.addEventListener('touchmove', flytta, {passive: false}); c.addEventListener('touchend', upp); c.addEventListener('touchcancel', upp);
    c.addEventListener('mousedown', function (ev) { ned(ev); document.addEventListener('mousemove', flytta); document.addEventListener('mouseup', upp); });
  }
  function vyInred() {
    var a = H.inredning(), vfarg = (a.rum[rumA] && a.rum[rumA].vagg) || '', o = valdMobel();
    return {k: rumA + lage + inr.fel + inr.flik + inr.grupp + JSON.stringify(a) + inr.val + vagg.val + inr.angra.length, rita: function (e) {
      var kort = el('div', 'h3-glas s3-hoger'), li = el('div', 's3-lista'), f = el('div', 's3-scener'), fl = el('div', 's3-flikar'), i, p;
      function flik(id, namn) { fl.appendChild(knapp('h3-scen' + (inr.flik === id ? ' vald' : ''), namn, function () { inr.flik = id; inr.val = vagg.val = ''; rita(H); })); }
      function pill(ic, namn, fn) { var b = knapp('h3-pill h3-glas', '', fn); if (ic) b.appendChild(ikon(ic)); b.appendChild(el('span', '', namn)); f.appendChild(b); }
      flik('mobler', 'Möbler'); flik('vaggar', 'Väggar'); if (HEM3D_INRED.flytt) flik('golv', 'Golv'); li.appendChild(fl);
      n.inrLaddar = el('div', 'h3-under s3-laddar', 'Laddar rummet …'); li.appendChild(n.inrLaddar); inrVisa();
      if (inr.fel) {
        p = el('div', 's3-fel'); p.appendChild(el('div', '', inr.varfor + '. Därför syns ändringarna inte än, men de är sparade.')); p.appendChild(knapp('h3-scen', 'Försök igen', inrIgen)); li.appendChild(p);
      }
      if (inr.flik === 'golv') golvLista(li);
      else if (inr.flik === 'vaggar') {
        vaggLista(li);
        li.appendChild(el('div', 's3-grupp', 'Färg på väggarna'));
        var farger = function (rad, lista) {
        if (rad) li.appendChild(el('div', 's3-grupp', rad));
        p = el('div', 's3-farger' + (lista === DINA ? ' s3-fem' : ''));
        lista.forEach(function (q) {
          var b = knapp('s3-farg' + (q[0].toLowerCase() === vfarg.toLowerCase() ? ' vald' : ''), '', function () { andraInr(function (x) { x.rum[rumA] = x.rum[rumA] || {}; if (q[0]) x.rum[rumA].vagg = q[0]; else delete x.rum[rumA].vagg; }); }, q[1]), r = el('div', 's3-prov');
          r.style.background = q[0] || '#ECE9E3'; b.appendChild(r); b.appendChild(el('div', '', q[1])); p.appendChild(b);
        });
        li.appendChild(p);
        };
        farger('Dina väggar', DINA); farger('Fler färger', FARGER);
      } else {
        li.appendChild(el('div', 'h3-under s3-hjalp', o ? o.m.n + ' är vald. Dra den dit du vill ha den.' + (MUS ? ' Eller använd piltangenterna: Skift tar längre steg, R vrider.' : '') : inr.grupp === 'nu' ? 'Det här står i rummet. Tryck på en möbel för att flytta den, eller på Ta bort.' : 'Tryck på en möbel för att ställa in den i rummet.'));
        if (o) li.appendChild(storlek(o));
        if (o && luckId(o.t)) {
          p = el('div', 's3-farger s3-fem');
          LUCKOR.forEach(function (q) {
            if (!luckId(o.t, q[0])) return;
            var b = knapp('s3-farg' + (luckId(o.t) === q[0] ? ' vald' : ''), '', function () { bytLucka(q[0]); }, 'Luckor: ' + q[1]), r = el('div', 's3-prov');
            r.style.background = q[2]; b.appendChild(r); b.appendChild(el('div', '', q[1])); p.appendChild(b);
          });
          li.appendChild(p);
          if (moblerNu().some(function (x) { return x.rum === rumA && luckId(x.t) && luckId(x.t) !== luckId(o.t); })) li.appendChild(knapp('h3-scen s3-fler', 'Samma luckor i hela rummet', function () { bytLucka(luckId(o.t), true); }));
        }
        var g = [], k, m = HEM3D_INRED.mobler, bas = function (id) { return !luckId(id) || luckId(id) === (id.charAt(0) === 'k' ? 'greige' : 'vit'); };   // en ruta per del, färgen väljs i rummet
        p = el('div', 's3-kallor');
        for (k in m) if (m[k].g && g.indexOf(m[k].g) < 0) g.push(m[k].g);
        p.appendChild(knapp('h3-scen' + (inr.grupp === 'nu' ? ' vald' : ''), 'I rummet nu', function () { inr.grupp = 'nu'; rita(H); }));
        g.forEach(function (x) { p.appendChild(knapp('h3-scen' + (x === inr.grupp ? ' vald' : ''), x, function () { inr.grupp = x; rita(H); })); });
        li.appendChild(p);
        p = el('div', 's3-katalog');
        var ruta = function (id, q, namn, fn, cls) {
          var b = knapp('s3-mobel' + (cls || ''), '', fn, namn), c = el('div', 's3-mbild'), im = el('div'), r = q.r[0], s = Math.min(200 / r[2], 150 / r[3], 1), bredd = 0;
          for (var j = 0; j < q.r.length; j++) bredd += q.r[j][2];
          im.style.width = r[2] * s + 'px'; im.style.height = r[3] * s + 'px'; Hemmet.adress('inred/' + id + '-d.webp', function (url) { im.style.backgroundImage = 'url("' + url + '")'; }); im.style.backgroundSize = bredd * s + 'px auto';
          c.appendChild(im); b.appendChild(c); b.appendChild(el('div', '', q.n)); return b;
        };
        if (inr.grupp === 'nu') {
          var nu = moblerNu().filter(function (x) { return x.rum === rumA && !x.las; });
          nu.forEach(function (x) {
            var b = ruta(x.t, x.m, 'Välj ' + x.m.n, function () { inr.val = inr.val === x.k ? '' : x.k; rita(H); }, inr.val === x.k ? ' vald' : '');
            b.appendChild(knapp('h3-scen s3-bort', 'Ta bort', function (ev) { if (ev) ev.stopPropagation(); taBort(x.k); }, 'Ta bort ' + x.m.n)); p.appendChild(b);
          });
          if (!nu.length) p.appendChild(el('div', 'h3-under s3-tomt', 'Rummet är tomt. Välj bland Mina möbler, Soffor, Sängar och de andra knapparna.'));
        } else for (k in m) if (m[k].g === inr.grupp && bas(k)) (function (id, q) {
          var b = ruta(id, q, 'Ställ in ' + q.n, function () { laggTill(id); }); b.appendChild(el('div', 'h3-under', String(Math.round(q.b * 100) / 100).replace('.', ',') + ' × ' + String(Math.round(q.d * 100) / 100).replace('.', ',') + ' m')); p.appendChild(b);
        })(k, m[k]);
        li.appendChild(p);
      }
      kort.appendChild(li); e.appendChild(kort);
      byggRam(e); if (inr.flik === 'vaggar') vaggRam(vagg.val, vagg.val ? vaggNu(vagg.val).d : 0); else ritaRam(o);
      if (o) { pill('restart', 'Vrid', vridVald); pill('', 'Ta bort', function () { taBort(o.k); }); }
      if (inr.angra.length) pill('back', 'Ångra', angraInr);
      if (!o) pill('', 'Återställ rummet', aterstall);
      if (!o && mer) pill('', 'Inredningar', function () { mer.inredningar('inred'); });
      pill('', 'Klar', function () { visaVy('rum'); });
      e.appendChild(f);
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
      visa(); if (o.flyt) o.flyt(p); else txt(sub, p ? p + ' %' : 'Av');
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
    var my = mer && mer.mys ? mer.mys() : null, sc = H.scener().filter(function (s) { return !my || s.entity_id !== my[1]; }).slice(0, my ? 4 : 5);
    var k = JSON.stringify([my && my[0], grp.map(function (g) { return [g[1], g[2].map(function (s) { return [s.entity_id, s.state, s.attributes.brightness]; })]; }), sc.length]);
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
      if (my) { var mk = knapp('h3-pill h3-glas', '', my[2]); mk.appendChild(ikon('scene')); mk.appendChild(el('span', '', my[0])); f.appendChild(mk); }
      for (i = 0; i < sc.length; i++) (function (s) {
        f.appendChild(knapp('h3-pill h3-glas', H.name(s), function () { H.call(s.entity_id.split('.')[0], 'turn_on', {entity_id: s.entity_id}); }));
      })(sc[i]);
      if (H.tanda()) f.appendChild(knapp('h3-pill h3-glas', 'Släck allt', slackAllt));
      e.appendChild(f);
    }};
  }
  function vyMedia() {
    var l = (H.grupper().media_player || []).slice(), s = null, i, vm = valdM || (mer && mer.musSpelar ? mer.musSpelar() : '');
    for (i = 0; i < l.length; i++) if (l[i].entity_id === vm) s = l[i];
    for (i = 0; i < l.length && !s; i++) if (l[i].state === 'playing') s = l[i];
    for (i = 0; i < l.length && !s; i++) if (H.isOn(l[i])) s = l[i];
    s = s || l[0];
    var k = valdM + (s ? varNamn(s) : '') + JSON.stringify(l.map(function (x) { var a = x.attributes || {}; return [x.entity_id, x.state, a.media_title, a.media_artist, a.volume_level, a.is_volume_muted, a.source, H.artUrl(x)]; })) + (mer && mer.musNyckel ? mer.musNyckel() : '');
    return {k: k, rita: function (e) {
      if (!s) { e.appendChild(el('div', 'h3-glas s3-spelar', 'Inga högtalare eller tv-apparater i Home Assistant.')); return; }
      var a = s.attributes || {}, id = s.entity_id, on = H.isOn(s), tv = H.kind(s) === 'tv', art = H.artUrl(s), v = el('div', 'h3-glas s3-spelar'), o = el('div', 's3-omslag'), im;
      function gor(t, d) { return function () { var x = d || {}; x.entity_id = id; H.call('media_player', t, x); }; }
      if (art) { im = el('img'); im.alt = ''; im.onerror = function () { tom(o); o.appendChild(ikon(H.kind(s))); }; im.src = art; o.appendChild(im); }
      else o.appendChild(ikon(H.kind(s)));
      v.appendChild(o);
      v.appendChild(el('div', 's3-titel', a.media_title || a.app_name || a.source || H.name(s)));
      v.appendChild(el('div', 's3-rad2', !on ? 'Avstängd' : a.media_title || a.app_name || a.source ? (a.media_artist ? a.media_artist + ', ' : '') + varNamn(s) : 'På'));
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
      if (mer && mer.musRuta) mer.musRuta(li, function (id) { valdM = id; });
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
    return {k: JSON.stringify(l.map(function (s) { return [s.entity_id, s.state, s.attributes.battery_level, s.attributes.fan_speed]; })) + (mer ? mer.dammNyckel() : ''), rita: function (e) {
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
        if (mer && s === l[0]) mer.dammRum(li);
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
    if (vy !== 'el' && sist.elp) { sist.elp = ''; tom(n.elp); }
    if (!vy || drar) return;
    var x = mer && mer.vyer[vy] ? mer.vyer[vy]() : vy === 'rum' ? vyRum(t) : vy === 'inred' ? vyInred() : vy === 'el' ? vyEl() : vy === 'belysning' ? vyLjus() : vy === 'media' ? vyMedia() : vyDamm(), k = vy + x.k;
    if (k === sist.vy) { if (x.upp) x.upp(); return; }
    sist.vy = k;
    var skriver = document.activeElement, g = n.vy.querySelector('.s3-lista'), topp = g ? g.scrollTop : 0;
    tom(n.vy);
    x.rita(n.vy);
    g = n.vy.querySelector('.s3-lista');
    if (g) g.scrollTop = topp;
    if (skriver && skriver.tagName === 'INPUT' && skriver !== document.activeElement && n.vy.contains(skriver)) skriver.focus();   // mitt i en text
  }

  // MARK: - El och nätverk (Yuri 2026-12-29: "vart det finns uttag och lamp knappar och vad propparna styr", "vi lägger ut de tsm")
  // Prefs 'hus.el' (i valvet): {v: 1, proppar: [{id, a}], punkter: [{id, t, x, y, rum, p}]}, x och y i meter, p = proppens id.

  var elk = {rum: '', flik: 'el', val: '', propp: 0, lagg: '', lu: '', wifi: '', angra: [], dold: 0};
  var ELT = {uttag: ['Uttag', 'uttag', 'outlet', 'el'], knapp: ['Lampknapp', 'lampknappar', 'switch', 'el'], dimmer: ['Dimmer', 'dimrar', 'switch', 'el'], lampa: ['Taklampa', 'taklampor', 'light', 'el'], skap: ['Elskåp', 'elskåp', 'fuse', 'el'],
    router: ['Router', 'routrar', 'router', 'nat'], wifi: ['Wifi-punkt', 'wifi-punkter', 'wifi', 'nat'], natuttag: ['Nätverksuttag', 'nätverksuttag', 'lan', 'nat'], pryl: ['Pryl', 'prylar', 'tv', 'nat']};
  function elData() { var a = H.elnat(); a = a && a.punkter ? kopia(a) : {}; return {v: 1, proppar: a.proppar || [], punkter: (a.punkter || []).filter(function (p) { return p && ELT[p.t]; })}; }

  // UniFi (Yuri 2026-12-30: "hur kan vi intregrera unifi på 3d modellen"), genom Home Assistants UniFi-koppling. Bara läsning.
  // Punktens u = sändarens MAC (router, wifi) eller prylens device_tracker. unifi.s = sändarna: [{mac, namn, modell, st, tr}].
  var unifi = {s: null, pl: {}, at: 0, laddar: false}, WIFIR = [4, 8];   // ringarna, meter: ungefär starkt och svagare
  function unifiHamta(ms) {
    if (unifi.laddar || Date.now() - unifi.at < (unifi.s && unifi.s.length ? ms || 600000 : 15000)) return;
    var dev = null, ents = null, kvar = 2;
    unifi.laddar = true; unifi.at = Date.now();
    function slut() {
      if (--kvar) return;
      unifi.laddar = false;
      if (!dev || !ents) { rita(H); return; }
      var per = {}, ut = [];
      unifi.pl = {};
      ents.forEach(function (e) {
        var id = e.ei || e.entity_id, d = e.di || e.device_id;
        if ((e.pl || e.platform) !== 'unifi') return;
        (per[d] = per[d] || []).push([id, e.tk || e.translation_key || '']);
        if (/^device_tracker\./.test(id)) unifi.pl[id] = d;
      });
      dev.forEach(function (d) {
        var m = '', st = '', tr = '';
        (d.connections || []).forEach(function (c) { if (c[0] === 'mac') m = String(c[1]).toLowerCase(); });
        if (!m || !per[d.id] || !/^ubiquiti/i.test(d.manufacturer || '')) return;
        per[d.id].forEach(function (e) { if (e[1] === 'device_state' || (!st && /^sensor\..*_(state|status|tillstand)$/.test(e[0]))) st = e[0]; if (/^device_tracker\./.test(e[0])) { tr = e[0]; delete unifi.pl[e[0]]; } });
        if (st || tr) ut.push({mac: m, namn: d.name_by_user || d.name || d.model || 'Sändare', modell: d.model || '', st: st, tr: tr});
      });
      unifi.s = ut;
      rita(H);
    }
    H.request({type: 'config/device_registry/list'}, function (err, res) { dev = err ? null : res; slut(); });
    H.request({type: 'config/entity_registry/list_for_display'}, function (err, res) { ents = err || !res ? null : res.entities; slut(); });
  }
  // Enheter som UniFi känner till men som är avstängda i Home Assistant (så är de från början). Slås bara på när någon trycker.
  var avst = {l: null, at: 0, visa: false, kor: 0, svar: ''};
  function avHamta(ms) {
    if (Date.now() - avst.at < (ms === undefined ? 600000 : ms)) return;
    avst.at = Date.now();
    var ents = null, namn = {}, kvar = 2;
    function slut() {
      if (--kvar || !ents) return;
      avst.l = ents.filter(function (e) { return e.platform === 'unifi' && /^device_tracker\./.test(e.entity_id) && e.disabled_by === 'integration'; })
        .map(function (e) { return [e.entity_id, e.name || namn[e.device_id] || e.original_name || e.entity_id.slice(15).replace(/_/g, ' ')]; })
        .sort(function (a, b) { return a[1].localeCompare(b[1], 'sv'); });
      rita(H);
    }
    H.request({type: 'config/entity_registry/list'}, function (err, res) { ents = err ? null : res; slut(); });
    H.request({type: 'config/device_registry/list'}, function (err, res) { (!err && res || []).forEach(function (d) { namn[d.id] = d.name_by_user || d.name; }); slut(); });
  }
  function slaPa(l) {
    if (avst.kor || !l.length) return;
    var i = 0, ok = 0, fel = '';
    avst.kor = l.length; avst.svar = 'Slår på …'; rita(H);
    (function nasta() {
      if (i >= l.length || fel) {
        avst.kor = 0;
        avst.svar = fel ? (/unauth|permission|admin/i.test(fel) ? 'Paddans konto får inte ändra i Home Assistant. Det går att slå på dem där i stället.' : 'Det gick inte: ' + fel) : ok === 1 ? 'Enheten är påslagen. Den syns här inom en minut.' : ok + ' enheter är påslagna. De syns här inom en minut.';
        if (ok) { avst.l = avst.l.filter(function (x) { return !l.slice(0, ok).some(function (y) { return y[0] === x[0]; }); }); [40000, 75000].forEach(function (ms) { setTimeout(function () { unifi.at = 0; if (H) rita(H); }, ms); }); }
        rita(H); return;
      }
      H.request({type: 'config/entity_registry/update', entity_id: l[i][0], disabled_by: null}, function (e) { if (e) fel = typeof e === 'string' ? e : e.message || e.code || 'okänt fel'; else ok++; i++; nasta(); });
    })();
  }
  /** Alla enheter i nätet: [id, namn, läge, sändare, wifi och band, wifi]. Uppkopplade först. */
  function enheter() {
    var ut = [], n2 = {}, ord = {ok: 0, '': 1, av: 2};
    (unifi.s || []).forEach(function (x) { n2[x.mac] = x.namn; });
    H.all().forEach(function (e) {
      if (!unifi.pl[e.entity_id]) return;
      var m = String((e.attributes || {}).ap_mac || '').toLowerCase(), g = e.state === 'home' ? 'ok' : /^un(available|known)$/.test(e.state) ? '' : 'av';
      var a = e.attributes || {}, bd = {ng: '2,4 GHz', na: '5 GHz', '6e': '6 GHz'}[a.radio] || '';
      ut.push([e.entity_id, H.name(e), g, g === 'ok' ? (m ? n2[m] || 'Wifi' : 'Med kabel') : g ? 'Borta' : 'Okänt', g === 'ok' && m ? [a.essid || '', bd].filter(Boolean).join(' ') : '', g === 'ok' && m ? a.essid || '' : '']);
    });
    return ut.sort(function (a, b) { return ord[a[2]] - ord[b[2]] || a[1].localeCompare(b[1], 'sv'); });
  }
  /** Sändarens läge: ok, vantar (startar om eller uppdateras), nere eller '' (Home Assistant når inte UniFi). */
  function sandLage(q) {
    var a = q.st && H.state(q.st), b = q.tr && H.state(q.tr), v = a && !/^un(available|known)$/.test(a.state) ? a.state : '';
    if (v) return v === 'connected' ? 'ok' : /^(adopting|pending|provisioning|upgrading|heartbeat_missed)$/.test(v) ? 'vantar' : 'nere';
    return !b || /^un(available|known)$/.test(b.state) ? '' : b.state === 'home' ? 'ok' : 'nere';
  }
  var LAGT = {ok: 'Fungerar', vantar: 'Startar om eller uppdateras', nere: 'Nere just nu', '': 'Läget är okänt'};
  /** Allt som är uppkopplat nu: per sändare (mac) och med kabel ('kabel'). */
  function anslutna() {
    var ut = {kabel: []};
    H.all().forEach(function (e) {
      if (!unifi.pl[e.entity_id] || e.state !== 'home') return;
      var a = e.attributes || {}, m = String(a.ap_mac || '').toLowerCase() || 'kabel';
      (ut[m] = ut[m] || []).push(H.name(e));
    });
    for (var k in ut) ut[k].sort(function (a, b) { return a.localeCompare(b, 'sv'); });
    return ut;
  }
  /** Punkt → sändare: den Yuri valt, annars rummets namn i sändarens namn, sedan routern, sedan den enda som är kvar. */
  function sandare(d) {
    var ut = {}, tagna = {}, l = (unifi.s || []).slice(), p = d.punkter.filter(function (q) { return q.t === 'router' || q.t === 'wifi'; });
    function satt(q, x) { ut[q.id] = x; tagna[x.mac] = 1; }
    function lediga() { return l.filter(function (x) { return !tagna[x.mac]; }); }
    function utan() { return p.filter(function (q) { return !ut[q.id]; }); }
    p.forEach(function (q) { l.forEach(function (x) { if (q.u === x.mac) satt(q, x); }); });
    utan().forEach(function (q) { var t = lediga().filter(function (x) { return x.namn.toLowerCase().split(/[^a-zåäö0-9]+/).indexOf(String(q.rum).toLowerCase()) >= 0; }); if (t.length === 1) satt(q, t[0]); });
    utan().forEach(function (q) { var t = q.t === 'router' ? lediga().filter(function (x) { return /express|gateway|dream|^ux|^udm|^udr|^ucg|^usg|^uxg/i.test(x.modell + ' '); }) : []; if (t.length === 1) satt(q, t[0]); });
    if (utan().length === 1 && lediga().length === 1) satt(utan()[0], lediga()[0]);
    return ut;
  }
  function punktLage(p, sa) {
    if (p.t === 'pryl') { var e = p.u && H.state(p.u); return !e || /^un(available|known)$/.test(e.state) ? '' : e.state === 'home' ? 'ok' : 'av'; }
    return sa[p.id] ? sandLage(sa[p.id]) : '';
  }
  function punktNamn(p, sa) { var e = p.t === 'pryl' && p.u && H.state(p.u); return e ? H.name(e) : sa[p.id] ? sa[p.id].namn : ELT[p.t][0]; }

  // Nätet på startsidan (Yuri 2026-12-31: "om ett nätverk strular kan den visa det 3d kartan"): en röd skylt vid sändaren
  // som är nere, prylen som tappat kontakten (bara de Yuri valt att bevaka: en avstängd tv eller en telefon som gått hemifrån
  // är inget fel), och när internet är borta fast hemmet svarar. Dörrklockan sitter vid ytterdörren: ett tryck visar bilden.
  var VANTA = window.HEM3D_NATVANTA || {sand: 120000, pryl: 600000, prov: 180000, igen: 30000}, natf = {sedan: {}, t: 0, prov: 0, fel: 0};
  var PROV = ['https://www.gstatic.com/generate_204', 'https://cdn.jsdelivr.net/'];
  function kl(ms) { var d = new Date(ms); return tva(d.getHours()) + ':' + tva(d.getMinutes()); }
  /** Når Paddan ut? Två olika platser provas; tre prov i rad där ingen svarar = internet är borta. Inte i webbläsaren (WEBB). */
  function provaNat() {
    if (natf.prov || window.WEBB || !window.fetch) return;
    function nasta(ms) { natf.prov = setTimeout(prova, ms); }
    function klar(ok) { var fore = natf.fel; natf.fel = ok ? 0 : natf.fel + 1; if ((fore > 2) !== (natf.fel > 2) && H) rita(H); nasta(ok ? VANTA.prov : VANTA.igen); }
    function prova() {
      if (document.hidden || !H || !H.kontakt()) { natf.fel = 0; nasta(VANTA.igen); return; }
      var l = window.HEM3D_PROV || PROV, kvar = l.length, slut = false;
      function svar(ok) { if (slut) return; if (ok || !--kvar) { slut = true; clearTimeout(tt); klar(ok); } }
      var tt = setTimeout(function () { if (!slut) { slut = true; klar(false); } }, 9000);
      l.forEach(function (u) { fetch(u, {mode: 'no-cors', cache: 'no-store'}).then(function () { svar(true); }, function () { svar(false); }); });
    }
    nasta(VANTA.igen);
  }
  /** Felet räknas först när det hållit i sig en stund: en omstart eller en hicka syns inte. Svarar när det började, eller 0. */
  function halls(k, fel, ms) {
    if (!fel) { delete natf.sedan[k]; return 0; }
    var t = natf.sedan[k] = natf.sedan[k] || Date.now(), kvar = t + ms - Date.now();
    if (kvar <= 0) return t;
    if (!natf.t) natf.t = setTimeout(function () { natf.t = 0; if (H) rita(H); }, Math.min(kvar + 200, 60000));
    return 0;
  }
  /** Kameran vid dörren: den som ligger i entrén eller heter något med dörr. */
  function dorrkamera() {
    var l = H.all(), i;   // alla, också den som inte svarar
    for (i = 0; i < l.length; i++) if (/^camera\./.test(l[i].entity_id) && (/entre|dorr|dörr|doorbell/i.test(l[i].entity_id + ' ' + H.name(l[i])) || H.omrade(l[i].entity_id) === 'entre')) return l[i];
    return null;
  }
  /** Ringklockans plats på karmen, ur ytterdörrens plats i ritningen: [x, y] i bilden, eller null innan ritningen är laddad. */
  function klockplats() {
    var d = window.HEM3D_INRED, i, s, m;
    if (!d) return null;
    for (i = 0; i < d.start.length; i++) {
      s = d.start[i]; m = d.mobler[s[1]];
      if (s[1] === 'yuri-ytterdorr') { var v = s[4] * Math.PI / 180, a = -m.b / 2, b = -m.d / 2; return pkt(s[2] + a * Math.cos(v) - b * Math.sin(v), s[3] + a * Math.sin(v) + b * Math.cos(v), m.h * 0.6); }
    }
    return null;
  }
  function natfel() {
    var ut = [], d = elData(), sa, q, k = dorrkamera();
    if (!H.kontakt()) return ut;   // då säger bandet "Ingen kontakt" det redan
    sa = sandare(d);
    if (natf.fel > 2) { q = d.punkter.filter(function (p) { return p.t === 'router'; })[0]; ut.push(['router', 'Internet är borta', q || null, q ? q.id : '']); }
    (unifi.s || []).forEach(function (x) {
      if (!halls(x.mac, sandLage(x) === 'nere', VANTA.sand)) return;
      q = d.punkter.filter(function (p) { return sa[p.id] === x; })[0];
      ut.push(['wifi', x.namn + ' är nere', q || null, q ? q.id : '']);
    });
    d.punkter.forEach(function (p) { if (p.t === 'pryl' && halls('p' + p.id, p.v && punktLage(p, sa) === 'av', VANTA.pryl)) ut.push(['tv', punktNamn(p, sa) + ' har tappat kontakten', p, p.id]); });
    if (k && halls('klocka', k.state === 'unavailable', VANTA.pryl)) ut.push(['camera', 'Dörrklockan svarar inte', 'klocka', '']);
    return ut;
  }
  function visaNat(id) { inrLadda(function () { elk.flik = 'nat'; elk.lagg = elk.lu = elk.rum = ''; elk.propp = 0; elk.angra = []; elk.val = id === '' ? '' : String(id); visaVy('el'); }); }
  function visaKlocka() { var k = dorrkamera(); if (k && mer) mer.visaKamera(k.entity_id); else visaVy('kameror'); }
  function ritaNatfel() {
    provaNat();
    if (H.kontakt()) unifiHamta(3600000);
    var l = natfel(), kam = dorrkamera(), kp = kam && klockplats(), k = JSON.stringify([l, kp, sida, sist.pluppar, vy]);
    if (k === sist.natfel) return;
    sist.natfel = k;
    tom(n.natfel); tom(n.natled);
    if (vy) return;
    var lagda = [], i, b, e;
    if (kp) {
      e = knapp('h3-ringklocka' + (l.some(function (x) { return x[2] === 'klocka'; }) ? ' fel' : ''), '', visaKlocka, 'Dörrklockan, visa kameran');
      e.innerHTML = '<svg viewBox="0 0 30 76" width="30" height="76"><rect x="1" y="1" width="28" height="74" rx="14" fill="#F6F4EF" stroke="#B9B4AA"/><circle cx="15" cy="15" r="12.5" fill="#15181B"/><circle cx="15" cy="15" r="4.4" fill="#33424F"/><circle cx="13.6" cy="13.6" r="1.4" fill="#9FC2DA"/><circle cx="15" cy="61" r="10.5" fill="#FDFCFA" stroke="#A9A49A"/></svg>';
      e.style.left = (kp[0] - 15) + 'px'; e.style.top = (kp[1] - 38) + 'px';
      n.natfel.appendChild(e);
    }
    for (i = 0; i < n.pluppar.childNodes.length; i++) { b = n.pluppar.childNodes[i]; if (/h3-lapp/.test(b.className)) lagda.push([b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight]); }
    if (kp) lagda.push([kp[0] - 15, kp[1] - 38, 30, 76]);
    l.forEach(function (x) {
      var p = x[2] === 'klocka' ? kp : x[2] ? (window.HEM3D_INRED ? pkt(x[2].x, x[2].y) : PLAN[x[2].rum] && PLAN[x[2].rum].c) : null, v, y, j, f, w, d;
      e = knapp('h3-lapp h3-fel', '', function () { if (x[2] === 'klocka') visaKlocka(); else visaNat(x[3]); }, x[1]);
      e.appendChild(ikon(x[0])); e.appendChild(el('span', '', x[1]));
      n.natfel.appendChild(e);
      w = e.offsetWidth; p = p || null;
      v = Math.max(8, Math.min(W - w - 8, (p ? p[0] : 690) - w / 2)); y = p ? p[1] - 118 : 1010;
      for (d = 0; d < 26; d++) {   // närmaste lediga plats uppåt eller nedåt, så att rummens skyltar går att läsa
        f = y + (d % 2 ? 1 : -1) * Math.ceil(d / 2) * 34;
        if (f < 4 || f > H0 - 64) continue;
        for (j = 0; j < lagda.length; j++) if (v < lagda[j][0] + lagda[j][2] + 8 && v + w + 8 > lagda[j][0] && f < lagda[j][1] + lagda[j][3] + 6 && f + 66 > lagda[j][1]) break;
        if (j === lagda.length && (!p || f + 60 < p[1] - 14 || f > p[1] + 14)) { y = f; break; }
      }
      e.style.left = v + 'px'; e.style.top = y + 'px';
      lagda.push([v, y, w, 60]);
      if (!p) return;
      var led = el('div', 'h3-led h3-felled'), pr = el('div', 'h3-punkt h3-felpunkt'), px = Math.max(v + 30, Math.min(v + w - 30, p[0])), y1 = Math.min(y + 30, p[1]);
      led.style.left = px + 'px'; led.style.top = y1 + 'px'; led.style.height = Math.abs(p[1] - y - 30) + 'px'; n.natled.appendChild(led);
      if (x[2] === 'klocka') return;
      pr.style.left = (p[0] - 13) + 'px'; pr.style.top = (p[1] - 13) + 'px'; n.natfel.insertBefore(pr, e);
    });
  }
  function wifiRingar(d, sa) {
    var s = '', c = '', a, id = 'h3wk';
    for (a in PLAN) c += '<polygon points="' + PLAN[a].p.join(' ') + '"/>';
    d.punkter.forEach(function (p) {
      if ((p.t !== 'router' && p.t !== 'wifi') || (elk.val && sa[p.id] && String(p.id) !== elk.val)) return;
      var l = punktLage(p, sa);
      if (l === 'nere') return;
      WIFIR.slice().reverse().forEach(function (r) {
        var u = [], i, q;
        for (i = 0; i < 48; i++) { q = pkt(p.x + r * Math.cos(i * Math.PI / 24), p.y + r * Math.sin(i * Math.PI / 24)); u.push(q[0].toFixed(1) + ',' + q[1].toFixed(1)); }
        s += '<polygon points="' + u.join(' ') + '"/>';
      });
    });
    return s ? '<defs><clipPath id="' + id + '">' + c + '</clipPath></defs><g clip-path="url(#' + id + ')">' + s + '</g>' : '';
  }
  function elSpara(f) { var a = elData(); elk.angra.push(kopia(a)); if (elk.angra.length > 40) elk.angra.shift(); f(a); H.sparaElnat(a); rita(H); }
  function elNy(l) { var m = 0; for (var i = 0; i < l.length; i++) m = Math.max(m, l[i].id); return m + 1; }
  function oppnaEl(rum) { inrLadda(function () { elk.flik = 'nat'; elk.val = elk.lagg = elk.lu = ''; elk.propp = 0; elk.angra = []; elk.rum = rum && PLAN[rum] ? rum : ''; if (elk.rum) rumA = rum; visaVy('el'); }); }
  function elRum(a) { elk.rum = a; elk.val = ''; if (a) rumA = a; visaVy('el'); }
  function elTryck(x, y, a) {
    if (Date.now() - elk.dold < 400) return;   // samma tryck som nyss flyttade en punkt
    if (elk.lagg) {
      if (!a || (elk.rum && a !== elk.rum)) return;
      var g = golvpunkt(x, y), t = elk.lagg;
      elSpara(function (d) { if (elk.lu) d.punkter.forEach(function (o) { if (o.u === elk.lu) delete o.u; }); var p = {id: elNy(d.punkter), t: t, x: Math.round(g[0] * 100) / 100, y: Math.round(g[1] * 100) / 100, rum: a}; if (ELT[t][3] === 'el' && t !== 'skap' && elk.propp) p.p = elk.propp; if (elk.lu) p.u = elk.lu; d.punkter.push(p); if (t === 'pryl' || elk.lu) { elk.val = String(p.id); elk.lagg = elk.lu = ''; } });
      return;
    }
    if (elk.val) { elk.val = ''; rita(H); return; }
    if (a && !elk.rum && PLAN[a].n) elRum(a);
  }
  /** "Kök: 3 uttag, 1 lampknapp. Matsal: 1 taklampa." */
  function elText(l) {
    var per = {}, ord = [], ut, a, t;
    l.forEach(function (p) { if (!per[p.rum]) { per[p.rum] = {}; ord.push(p.rum); } per[p.rum][p.t] = (per[p.rum][p.t] || 0) + 1; });
    ut = ord.map(function (r) { a = []; for (t in per[r]) a.push(per[r][t] + ' ' + (per[r][t] === 1 ? (t === 'wifi' ? 'wifi-punkt' : ELT[t][0].toLowerCase()) : ELT[t][1])); return rumNamn(r) + ': ' + a.join(', '); });
    return ut.join('. ');
  }
  function elPunkter(d, sa) {
    var visa = vy === 'el', k = visa ? JSON.stringify([d, elk.rum, elk.flik, elk.val, elk.propp, elk.flik === 'nat' ? d.punkter.map(function (p) { return punktLage(p, sa) + (sa[p.id] ? 1 : 0) + punktNamn(p, sa); }) : 0]) : '';
    if (sist.elp === k) return;
    sist.elp = k;
    tom(n.elp);
    if (!visa) return;
    var z = elk.rum ? Math.min(850 / PLAN[elk.rum].n[2], 780 / PLAN[elk.rum].n[3], 2.8) : 0.66, rum = {}, s = '', a;
    if (elk.flik === 'el' && elk.propp) d.punkter.forEach(function (p) { if (p.p === elk.propp) rum[p.rum] = 1; });
    for (a in rum) if (PLAN[a] && (!elk.rum || a === elk.rum)) s += '<polygon points="' + PLAN[a].p.join(' ') + '"/>';
    if (s) { a = el('div', 'h3-elrum'); a.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H0 + '" width="' + W + '" height="' + H0 + '">' + s + '</svg>'; n.elp.appendChild(a); }
    s = elk.flik === 'nat' ? wifiRingar(d, sa) : '';
    if (s) { a = el('div', 'h3-elrum h3-ringar'); a.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H0 + '" width="' + W + '" height="' + H0 + '">' + s + '</svg>'; n.elp.appendChild(a); }
    d.punkter.forEach(function (p) {
      if (ELT[p.t][3] !== elk.flik || (elk.rum && p.rum !== elk.rum)) return;
      var q = pkt(p.x, p.y), av = elk.flik === 'el' && elk.propp && p.p !== elk.propp && p.t !== 'skap', pa = String(p.id) === elk.val || (elk.propp && p.p === elk.propp);
      var e = el('div', 'h3-elpunkt' + (elk.rum ? '' : ' liten') + (pa ? ' pa' : '') + (av ? ' av' : '') + (elk.flik === 'nat' && (p.u || sa[p.id]) ? ' n-' + (punktLage(p, sa) || 'okand') : ''));
      e.setAttribute('role', 'button'); e.setAttribute('aria-label', punktNamn(p, sa) + ', ' + rumNamn(p.rum));
      e.style.left = q[0] + 'px'; e.style.top = q[1] + 'px'; e.style.transform = 'translate(-50%, -50%) scale(' + (1 / z).toFixed(3) + ')';
      e.appendChild(ikon(ELT[p.t][2])); n.elp.appendChild(e);
      elDrag(e, p);
    });
  }
  /** Tryck = välj punkten, dra = flytta den inom rummet. */
  function elDrag(e, p) {
    var d = null;
    function pos(ev) { var t = ev.touches && ev.touches[0] ? ev.touches[0] : ev, r = n.hus.getBoundingClientRect(); return [(t.clientX - r.left) * W / r.width, (t.clientY - r.top) * H0 / r.height, t.clientX, t.clientY]; }
    function ned(ev) { d = {s: pos(ev), g: null}; if (ev.cancelable) ev.preventDefault(); ev.stopPropagation(); }
    function flytta(ev) {
      if (!d) return;
      var q = pos(ev);
      if (ev.cancelable) ev.preventDefault();
      if (!d.g && Math.abs(q[2] - d.s[2]) + Math.abs(q[3] - d.s[3]) < 12) return;
      drar = true;
      var o = pkt(p.x, p.y), x = o[0] + q[0] - d.s[0], y = o[1] + q[1] - d.s[1];
      if (traff(x, y) !== p.rum && d.g) return;
      d.g = golvpunkt(x, y); e.style.left = x + 'px'; e.style.top = y + 'px';
    }
    function upp() {
      document.removeEventListener('mousemove', flytta); document.removeEventListener('mouseup', upp);
      if (!d) return;
      var g = d.g; d = null; drar = false; elk.dold = Date.now(); elk.lagg = '';
      if (!g) { elk.val = elk.val === String(p.id) ? '' : String(p.id); elk.propp = 0; rita(H); return; }
      elk.val = String(p.id);
      elSpara(function (a) { a.punkter.forEach(function (q) { if (q.id === p.id) { q.x = Math.round(g[0] * 100) / 100; q.y = Math.round(g[1] * 100) / 100; } }); });
    }
    e.addEventListener('touchstart', ned, {passive: false}); e.addEventListener('touchmove', flytta, {passive: false}); e.addEventListener('touchend', upp); e.addEventListener('touchcancel', upp);
    e.addEventListener('mousedown', function (ev) { ned(ev); document.addEventListener('mousemove', flytta); document.addEventListener('mouseup', upp); });
    e.onclick = function (ev) { ev.stopPropagation(); };
  }
  function vyEl() {
    var d = elData(), v = null;
    d.punkter.forEach(function (p) { if (String(p.id) === elk.val) v = p; });
    if (elk.flik === 'nat') { unifiHamta(); avHamta(); }
    var sa = sandare(d), an = elk.flik === 'nat' && unifi.s ? anslutna() : {kabel: []};
    elPunkter(d, sa);
    return {k: JSON.stringify([d, elk.rum, elk.flik, elk.val, elk.propp, elk.lagg, elk.lu, elk.angra.length, lage, elk.flik === 'nat' ? [unifi.s, unifi.laddar, natf.fel > 2, avst.l, avst.visa, avst.kor, avst.svar, elk.wifi, enheter(), an, (unifi.s || []).map(sandLage), d.punkter.map(function (p) { return punktLage(p, sa); })] : 0]), rita: function (e) {
      var kort = el('div', 'h3-glas s3-hoger'), li = el('div', 's3-lista'), f = el('div', 's3-scener'), fl = el('div', 's3-flikar'), p, t;
      function flik(id, namn) { fl.appendChild(knapp('h3-scen' + (elk.flik === id ? ' vald' : ''), namn, function () { elk.flik = id; elk.val = elk.lagg = elk.lu = ''; elk.propp = 0; rita(H); })); }
      function pill(ic, namn, fn) { var b = knapp('h3-pill h3-glas', '', fn); if (ic) b.appendChild(ikon(ic)); b.appendChild(el('span', '', namn)); f.appendChild(b); }
      function val(rad, text, pa, fn, ic) { var b = knapp('h3-scen s3-elval' + (pa ? ' vald' : ''), '', fn, text); if (ic) b.appendChild(ikon(ic)); b.appendChild(el('span', '', text)); rad.appendChild(b); }
      function rub(x) { li.appendChild(el('div', 's3-rubrik', x)); }
      function rad(ic, namn, under, pa, fn) { var b = knapp('s3-spelare s3-elrad' + (pa ? ' vald' : ''), '', fn, namn), o = el('div', 'h3-omslag'), x = el('div', 'h3-rumtx'); o.appendChild(ikon(ic)); b.appendChild(o); x.appendChild(el('div', 'h3-rumnamn', namn)); x.appendChild(el('div', 'h3-under s3-elunder', under)); b.appendChild(x); li.appendChild(b); }
      function namnen(l) { li.appendChild(el('div', 'h3-under s3-hjalp', l.length ? l.join(', ') : 'Inget just nu.')); }
      /** En vald router, wifi-punkt eller pryl: läget, vad som är anslutet och vilken den är i UniFi. */
      function natPunkt(v) {
        var x = sa[v.id], g = punktLage(v, sa), l = [], p2 = el('div', 's3-kallor'), id;
        if (v.t === 'pryl') {
          li.appendChild(el('div', 'h3-under s3-hjalp', v.u ? (g === 'ok' ? 'Uppkopplad just nu.' : g ? 'Inte uppkopplad just nu.' : 'Läget är okänt.') : 'Vilken pryl är det?'));
          H.all().forEach(function (e) { if (unifi.pl[e.entity_id]) l.push([e.entity_id, H.name(e)]); });
          l.sort(function (a, b) { return a[1].localeCompare(b[1], 'sv'); });
          if (v.u) {
            rub('Visa på startsidan'); g = el('div', 's3-kallor');
            val(g, 'Varna om den tappar kontakten', !!v.v, function () { elSpara(function (a) { a.punkter.forEach(function (o) { if (o.id === v.id) { if (o.v) delete o.v; else o.v = 1; } }); }); });
            li.appendChild(g); li.appendChild(el('div', 'h3-under s3-hjalp', 'Passar det som alltid ska vara på, till exempel skrivaren. En tv som stängs av ser ut som tappad.'));
            rub('Byt pryl');
          }
        } else {
          if (v.t === 'router' && natf.fel > 2) li.appendChild(el('div', 'h3-under s3-hjalp', 'Internet är borta, men hemmet svarar. Vänta några minuter. Kommer det inte tillbaka kan du starta om routern.'));
          if (x) {
            li.appendChild(el('div', 'h3-under s3-hjalp', LAGT[g] + (natf.sedan[x.mac] ? ', sedan ungefär ' + kl(natf.sedan[x.mac]) : '') + '. Ringarna visar ungefär hur långt wifi når, väggar är inte medräknade.'));
            rub('Anslutet hit (' + (an[x.mac] || []).length + ')'); namnen(an[x.mac] || []);
          } else li.appendChild(el('div', 'h3-under s3-hjalp', unifi.s && unifi.s.length ? 'Vilken sändare är det?' : unifi.laddar ? 'Hämtar från UniFi …' : 'Home Assistant visar ingen sändare från UniFi just nu.'));
          (unifi.s || []).forEach(function (q) { l.push([q.mac, q.namn]); });
          if (x && l.length > 1) rub('Är det en annan sändare?');
          if (x && l.length < 2) l = [];
        }
        for (id = 0; id < l.length; id++) (function (q) { val(p2, q[1], x ? x.mac === q[0] : v.u === q[0], function () { elSpara(function (a) { a.punkter.forEach(function (o) { if (o.id === v.id) o.u = q[0]; else if (o.u === q[0]) delete o.u; }); }); }); })(l[id]);
        if (l.length) li.appendChild(p2);
        li.appendChild(el('div', 'h3-under s3-hjalp', 'Dra punkten om den sitter fel.'));
      }
      function natLista() {
          if (elk.lagg) li.appendChild(el('div', 'h3-under s3-hjalp s3-nu', 'Tryck i lägenheten där det sitter.'));
          var t = d.punkter.filter(function (q) { return ELT[q.t][3] === 'nat' && q.t !== 'pryl'; });
          if (t.length) rub('Sändare');
          t.forEach(function (q) { var g = punktLage(q, sa), a = sa[q.id] ? (an[sa[q.id].mac] || []).length : 0; rad(ELT[q.t][2], punktNamn(q, sa), rumNamn(q.rum) + (q.t === 'natuttag' ? '' : q.t === 'pryl' ? (q.u ? (g === 'ok' ? ', uppkopplad' : g ? ', inte uppkopplad' : ', läget är okänt') : ', välj vilken pryl') : sa[q.id] ? '. ' + LAGT[g] + (g === 'ok' ? ', ' + a + (a === 1 ? ' ansluten' : ' anslutna') : '') : unifi.s && unifi.s.length ? ', välj vilken sändare' : ''), false, function () { if (elk.rum && elk.rum !== q.rum) elRum(q.rum); elk.lagg = ''; elk.val = String(q.id); rita(H); }); });
          natOversikt();
          var l = enheter(), upp = l.filter(function (x) { return x[2] === 'ok'; }).length, p3, b;
          if (unifi.s) rub('Enheter' + (l.length ? ': ' + upp + (upp === 1 ? ' uppkopplad' : ' uppkopplade') + (l.length > upp ? ', ' + (l.length - upp) + ' borta' : '') : ''));
          var wf = {}, w; l.forEach(function (x) { if (x[5]) wf[x[5]] = (wf[x[5]] || 0) + 1; });
          if (elk.wifi && !wf[elk.wifi]) elk.wifi = '';
          if (Object.keys(wf).length) {
            p3 = el('div', 's3-kallor'); val(p3, 'Alla', !elk.wifi, function () { elk.wifi = ''; rita(H); });
            Object.keys(wf).sort().forEach(function (k) { val(p3, k + ' (' + wf[k] + ')', elk.wifi === k, function () { elk.wifi = elk.wifi === k ? '' : k; rita(H); }, 'wifi'); });
            li.appendChild(p3);
          }
          l.forEach(function (x) {
            if (elk.wifi && x[5] !== elk.wifi) return;
            var pt = d.punkter.filter(function (q) { return q.u === x[0]; })[0], pa = elk.lu === x[0], rd = knapp('s3-enhet' + (pa ? ' vald' : ''), '', function () {
              if (pt) { if (elk.rum && elk.rum !== pt.rum) elRum(pt.rum); elk.lagg = elk.lu = ''; elk.val = String(pt.id); } else { elk.lu = pa ? '' : x[0]; elk.lagg = pa ? '' : 'pryl'; }
              rita(H);
            }, x[1] + ', ' + (x[2] === 'ok' ? 'uppkopplad, ' : '') + x[3] + (x[4] ? ', ' + x[4] : ''));
            rd.appendChild(el('span', 's3-prick n-' + (x[2] || 'okand'))); rd.appendChild(el('span', 's3-enamn', x[1])); w = el('span', 's3-evar', pa ? 'Tryck i lägenheten' : x[3]); if (!pa && x[4]) w.appendChild(el('div', 's3-ewifi', x[4])); rd.appendChild(w); li.appendChild(rd);
          });
          if (l.length) li.appendChild(el('div', 'h3-under s3-hjalp', 'Tryck på en enhet för att se den eller sätta ut den i lägenheten.'));
          if ((avst.l && avst.l.length) || avst.svar) {
            rub('Avstängda i Home Assistant' + (avst.l.length ? ' (' + avst.l.length + ')' : ''));
            li.appendChild(el('div', 'h3-under s3-hjalp', avst.svar || 'UniFi känner till de här, men Home Assistant visar dem inte förrän de slås på.'));
            p3 = el('div', 's3-kallor');
            if (avst.l.length && !avst.kor) { val(p3, avst.visa ? 'Dölj dem' : 'Visa dem', false, function () { avst.visa = !avst.visa; avst.svar = ''; rita(H); }); if (avst.visa) val(p3, 'Slå på alla ' + avst.l.length, false, function () { slaPa(avst.l.slice()); }); }
            li.appendChild(p3);
            if (avst.visa && !avst.kor) avst.l.forEach(function (x) { b = knapp('s3-enhet', '', function () { slaPa([x]); }, 'Slå på ' + x[1]); b.appendChild(el('span', 's3-prick n-okand')); b.appendChild(el('span', 's3-enamn', x[1])); b.appendChild(el('span', 's3-evar', 'Slå på')); li.appendChild(b); });
          }
      }
      function natOversikt() {
        var har = {}, id, kvar;
        if (!unifi.s) { li.appendChild(el('div', 'h3-under s3-hjalp', unifi.laddar ? 'Hämtar från UniFi …' : 'Home Assistant svarar inte just nu.')); return; }
        for (id in sa) har[sa[id].mac] = 1;
        kvar = unifi.s.filter(function (q) { return !har[q.mac]; });
        if (kvar.length) {
          rub('I UniFi, inte utlagt');
          kvar.forEach(function (q) { var pa = elk.lu === q.mac; rad('wifi', q.namn, pa ? 'Tryck i lägenheten där den står' : LAGT[sandLage(q)], pa, function () { elk.lu = pa ? '' : q.mac; elk.lagg = pa ? '' : 'wifi'; rita(H); }); });
        }
        if (!unifi.s.length) li.appendChild(el('div', 'h3-under s3-hjalp', 'Home Assistant visar ingen sändare från UniFi just nu.'));
      }
      flik('el', 'El'); flik('nat', 'Nätverk'); li.appendChild(fl);
      if (v) {
        rub(elk.flik === 'nat' ? punktNamn(v, sa) + ', ' + rumNamn(v.rum) : ELT[v.t][0] + ' i ' + rumNamn(v.rum).toLowerCase());
        if (elk.flik === 'el' && v.t !== 'skap') {
          li.appendChild(el('div', 'h3-under s3-hjalp', d.proppar.length ? 'Vilken propp styr ' + (v.t === 'uttag' ? 'uttaget' : v.t === 'knapp' ? 'knappen' : v.t === 'dimmer' ? 'dimmern' : 'lampan') + '? Du kan också dra punkten om den sitter fel.' : 'Lägg till en propp först, så kan du välja vilken som styr. Dra punkten om den sitter fel.'));
          p = el('div', 's3-kallor');
          d.proppar.forEach(function (x) { val(p, 'Propp ' + x.id, v.p === x.id, function () { elSpara(function (a) { a.punkter.forEach(function (q) { if (q.id === v.id) { if (q.p === x.id) delete q.p; else q.p = x.id; } }); }); }); });
          li.appendChild(p);
        } else if (elk.flik === 'nat' && v.t !== 'natuttag') natPunkt(v);
        else li.appendChild(el('div', 'h3-under s3-hjalp', 'Dra punkten om den sitter fel.'));
      } else {
        if (elk.flik === 'nat') natLista();
        rub(elk.flik === 'nat' ? 'Sätt ut i lägenheten' : 'Lägg till');
        p = el('div', 's3-kallor');
        for (t in ELT) if (ELT[t][3] === elk.flik) (function (t) { val(p, ELT[t][0], elk.lagg === t, function () { elk.lagg = elk.lagg === t ? '' : t; elk.lu = ''; rita(H); }, ELT[t][2]); })(t);
        li.appendChild(p);
        li.appendChild(el('div', 'h3-under s3-hjalp', elk.lagg ? 'Tryck i lägenheten där det sitter' + (elk.propp && elk.flik === 'el' && elk.lagg !== 'skap' ? '. Det kopplas till propp ' + elk.propp + '.' : '. Tryck flera gånger för att lägga ut fler.') : elk.rum ? 'Välj vad du vill lägga ut, och tryck sedan i rummet.' : 'Tryck på ett rum för att förstora det, så blir det lättare att träffa rätt.'));
        if (elk.flik === 'el') {
          rub('Proppar');
          if (!d.proppar.length) li.appendChild(el('div', 'h3-under s3-hjalp', 'Lägg till en propp för varje propp i elskåpet, i samma ordning. Tryck sedan på en propp för att se vad den styr.'));
          d.proppar.forEach(function (x) {
            var l = d.punkter.filter(function (q) { return q.p === x.id; }), pa = elk.propp === x.id;
            rad('bolt', 'Propp ' + x.id + (x.a ? ', ' + x.a + ' ampere' : ''), elText(l) || 'Inget kopplat än', pa, function () { elk.propp = pa ? 0 : x.id; rita(H); });
            if (!pa) return;
            p = el('div', 's3-kallor s3-elamp');
            [6, 10, 13, 16, 20].forEach(function (a) { val(p, a + ' A', x.a === a, function () { elSpara(function (q) { q.proppar.forEach(function (y) { if (y.id === x.id) y.a = a; }); }); }); });
            val(p, 'Ta bort', false, function () { elk.propp = 0; elSpara(function (q) { q.proppar = q.proppar.filter(function (y) { return y.id !== x.id; }); q.punkter.forEach(function (y) { if (y.p === x.id) delete y.p; }); }); });
            li.appendChild(p);
          });
          p = el('div', 's3-kallor');
          val(p, 'Lägg till propp', false, function () { elSpara(function (a) { var i = 1; while (a.proppar.some(function (y) { return y.id === i; })) i++; a.proppar.push({id: i, a: 10}); a.proppar.sort(function (x, y) { return x.id - y.id; }); }); });
          li.appendChild(p);
          t = d.punkter.filter(function (q) { return ELT[q.t][3] === 'el' && q.t !== 'skap' && !q.p; }).length;
          if (t && d.proppar.length) li.appendChild(el('div', 'h3-under s3-hjalp', t + (t === 1 ? ' punkt har' : ' punkter har') + ' ingen propp än.'));
        }
      }
      kort.appendChild(li); e.appendChild(kort);
      if (elk.rum) pill('home', 'Hela lägenheten', function () { elk.lagg = ''; elRum(''); });
      if (v) pill('', 'Ta bort', function () { elk.val = ''; elSpara(function (a) { a.punkter = a.punkter.filter(function (q) { return q.id !== v.id; }); }); });
      if (elk.angra.length) pill('back', 'Ångra', function () { elk.val = ''; elk.propp = 0; H.sparaElnat(elk.angra.pop()); rita(H); });
      pill('', 'Klar', function () { var a = elk.rum; elk.lagg = ''; if (a) { rumA = a; visaVy('rum'); } else visaVy(''); });
      e.appendChild(f);
    }};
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
    if (s === 'sol') { lager('v3-slo v3-latt', 'slojor.webp'); lager('v3-sol'); }
    if (s === 'natt') { lager('v3-slo v3-latt', 'slojor.webp'); lager('v3-st0', 'stjarnor.webp'); lager('v3-st1', 'stjarnor.webp'); lager('v3-fall'); }
  }
  function oppnaVader() {
    if (vad.lager) return;
    var id = H.weatherId(), w = id ? H.state(id) : null;
    if (!w) return;
    vad.sort = sorten(w.state, H.solNere());
    var foto = 'v-' + vad.sort + '.webp', l = vad.lager = el('div', 'v3');
    H.root.appendChild(l); if (n.vader) n.vader.className += ' paus';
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
    vad.lager = vad.yta = vad.inne = null; if (n.vader) n.vader.className = n.vader.className.replace(/ paus/g, '');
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
    bakat: function () { if (st && st.bakat()) return true; if (klv.pa) { klValj(false); return true; } if (hol.lager) { stangHolo(); return true; } if (vad.lager) { stangVader(); return true; } if (mer && mer.bakat(vy)) return true; if (vy === 'inred') { visaVy('rum'); return true; } if (vy === 'el' && elk.rum) { elRum(''); return true; } if (vy) { visaVy(''); return true; } return false; },
    stang: function () { if (st) st.stang(); klValj(false); stangHolo(); stangVader(); if (vy) { if (mer) mer.lamnar(vy); vy = ''; sist.rad = ''; tom(n.vy); klass(); } if (sida && satSida(0) && H) { klass(); rita(H); } },
    /** Vilket håll lägenheten ses från (0–3), och snurra den ett kvarts varv. */
    sida: function () { return sida; }, snurra: snurra,
    /** Styrsidan 'belysning', 'media' eller 'stadning' ('' = hemmet). */
    vy: visaVy,
    /** Har delen en egen sida här? (annars öppnar hemstyr.js den i ett fönster) */
    harVy: function (k) { return !!VYER[k]; },
    /** El och nätverk för hela lägenheten (knappen under Allt). */
    el: function () { oppnaEl(''); },
    /** Något trycktes fast Home Assistant inte svarar. */
    utan: function () { if (mer && n.band) mer.utan(); },
    /** Rösten: true om det sagda togs om hand här (ropa, inköpslistan). */
    tal: function (t, svara) { return !!(mer && H && mer.tal(t, svara)); }, _mer: function () { return mer; }, _start: function () { return st; },
    /** Delen som är öppen i ett kort ovanpå (raden visar den). */
    rad: function (k) { if (k !== del) { del = k; if (n.rad && H) ritaRad(); } },
    holo: holo, sagt: sagt, vader: oppnaVader,
    oppet: function () { return hol.lager ? 'holo' : vad.lager ? 'vader' : ''; },
    /** För tester: visar vädersidan för ett visst väder. */
    glom: function () { vad.at = 0; }, _sort: sorten
  };
})();
