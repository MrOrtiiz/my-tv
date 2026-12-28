/*
 * My TV – mobilvyn i TV:ns utseende: Kontrollrum v5 (tv/holo4.js, holo4.css) ombyggt för en stående mobil.
 * Samma delar som på TV:n: O.R.T.I.:s atom i mitten med HUD-ringen, veckoringen med datumet, dygnsringen med tiden och
 * dagsljuset, utemätaren (höger) och matchmätaren (vänster), på jobbet arbetsdagen i den nedre bågen. Panelerna har
 * TV:ns avfasade ramar och rubriker; på matchdagen byts turkos mot Barças blått och guld (holo4barca.css).
 *
 * Bara webbläsare på mobilen (inte ES5-kravet, se CLAUDE.md). Rörelsen (atomen, ringen) går i 30 bilder/s bara medan
 * vyn syns och står still med "minska rörelse". Allt syns via window.MobilHud.
 */
window.MobilHud = (function () {
  'use strict';

  // MARK: - Färger (tv/holo4.js: PALETTE)

  var PAL = {
    std: {acc: '172, 208, 225', dim: '58, 103, 132', ice: '236, 246, 251', amb: '218, 167, 70', gold: '217, 164, 65', blue: '111, 160, 190'},
    barca: {acc: '96, 150, 255', dim: '150, 30, 80', ice: '255, 246, 226', amb: '255, 198, 41', gold: '255, 198, 41', blue: '96, 150, 255'}
  };
  var C = PAL.std, barcaOn = false;
  function rgba(c, a) { return 'rgba(' + c + ', ' + a + ')'; }
  function repaint() {
    cores.forEach(function (c) { c.paint(); });
    extras.forEach(function (f) { f(); });
  }
  function setBarca(on) {
    barcaOn = !!on;
    C = on ? PAL.barca : PAL.std;
    document.body.classList.toggle('barca', !!on);
    repaint();
  }
  // Temat (webb/utseende.js) byter bara färgerna: PAL.std blir temats urtavla, rörelsen och geometrin är desamma.
  // null = O.R.T.I.:s ursprungliga palett (temat Kontrollrum). Matchdagens Barça-palett går före, som förut.
  var STD0 = PAL.std;
  function setPalette(p) {
    PAL.std = p || STD0;
    if (!barcaOn) C = PAL.std;
    repaint();
  }
  var extras = [];

  var DAYS = ['SÖN', 'MÅN', 'TIS', 'ONS', 'TOR', 'FRE', 'LÖR'];
  var MON3 = ['JAN', 'FEB', 'MARS', 'APR', 'MAJ', 'JUNI', 'JULI', 'AUG', 'SEP', 'OKT', 'NOV', 'DEC'];
  var FONT = 'Inter, -apple-system, system-ui, sans-serif';
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Mer → Utseende → Rörelse: utseende.js avgör (minskad/pausad = det befintliga stilla läget; Full = rörelse även
  // när enheten har Minska rörelse på). Utan utseende.js gäller enheten som förut.
  function setLugn(on) {
    if (on === reduce) return;
    reduce = on;
    cores.forEach(function (c) { if (c.running()) { c.stop(); c.start(); } });
  }

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function week(d) {
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), n = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - n);
    return Math.ceil(((t - new Date(Date.UTC(t.getUTCFullYear(), 0, 1))) / 86400000 + 1) / 7);
  }

  // MARK: - Ritning (som holo4.js: 0° uppåt, medurs)

  function rad(d) { return (d - 90) * Math.PI / 180; }
  function arcAt(g, x, y, r, from, to, w, color) {
    g.strokeStyle = color; g.lineWidth = w;
    g.beginPath(); g.arc(x, y, r, rad(from), rad(to)); g.stroke();
  }
  function tickAt(g, x, y, r1, r2, d, w, color) {
    var a = rad(d), c = Math.cos(a), s = Math.sin(a);
    g.strokeStyle = color; g.lineWidth = w;
    g.beginPath(); g.moveTo(x + c * r1, y + s * r1); g.lineTo(x + c * r2, y + s * r2); g.stroke();
  }
  /** Text längs en ring runt (cx, cy), centrerad på vinkeln deg (0° uppåt, medurs), som TV:arnas Kontrollrum v5
   * (arcText i tv/holo4.js och kontor/holo4.js). På ringens nedre halva vänds den, så att den läses från vänster. */
  function arcTextAt(g, cx, cy, s, r, deg, size, color, weight, spacing) {
    g.font = (weight || 600) + ' ' + size + 'px ' + FONT;
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    var w = [], tot = 0, i, d = ((deg % 360) + 360) % 360, bottom = d > 90 && d < 270, dir = bottom ? -1 : 1, sp = spacing || 0;
    for (i = 0; i < s.length; i++) { w.push(g.measureText(s.charAt(i)).width + sp); tot += w[i]; }
    tot -= sp;
    var a0 = rad(deg) - dir * tot / 2 / r, cum = 0;
    for (i = 0; i < s.length; i++) {
      var aa = a0 + dir * (cum + (w[i] - sp) / 2) / r;
      g.save();
      g.translate(cx + Math.cos(aa) * r, cy + Math.sin(aa) * r);
      g.rotate(aa + (bottom ? -Math.PI / 2 : Math.PI / 2));
      g.fillText(s.charAt(i), 0, 0);
      g.restore();
      cum += w[i];
    }
  }

  function text(g, s, x, y, size, color, align, weight, spacing) {
    g.font = (weight || 600) + ' ' + size + 'px ' + FONT;
    g.fillStyle = color;
    g.textBaseline = 'middle';
    if (!spacing) { g.textAlign = align || 'left'; g.fillText(s, x, y); return; }
    // Bokstavsavstånd för hand (som på TV:n): mät bokstäverna och flytta startpunkten efter justeringen.
    var w = 0, i;
    for (i = 0; i < s.length; i++) w += g.measureText(s.charAt(i)).width + spacing;
    w -= spacing;
    var x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    g.textAlign = 'left';
    for (i = 0; i < s.length; i++) { g.fillText(s.charAt(i), x0, y); x0 += g.measureText(s.charAt(i)).width + spacing; }
  }
  /** En canvas i skärmens upplösning; ritas i CSS-pixlar. */
  function canvas(parent, w, h, cls) {
    var c = el('canvas', cls || '', parent), dpr = Math.min(3, window.devicePixelRatio || 1);
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    c.style.width = w + 'px'; c.style.height = h + 'px';
    var g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    return {c: c, g: g, w: w, h: h, dpr: dpr};
  }

  // MARK: - Tiden (holo4.js: readModel)

  function time() {
    var d = new Date(), m = {now: d};
    m.day = d.getDay();
    m.dayFrac = (d.getHours() * 60 + d.getMinutes()) / 1440;
    m.wday = (d.getDay() + 6) % 7;
    m.hourOfWeek = m.wday * 24 + d.getHours();
    m.weekFrac = (m.hourOfWeek + d.getMinutes() / 60) / 168;
    var start = new Date(d.getFullYear(), 0, 1), leap = new Date(d.getFullYear(), 1, 29).getMonth() === 1;
    m.doy = Math.floor((d - start) / 86400000) + 1;
    m.yearLen = leap ? 366 : 365;
    m.yearFrac = (m.doy - 1 + m.dayFrac) / m.yearLen;
    m.week = week(d);
    return m;
  }

  // MARK: - Panelerna: avfasad ram, rubriken i dämpat guld (Barça: ett fyllt band), tre punkter uppe till höger

  function panel(parent, title, opts) {
    opts = opts || {};
    var root = el('section', 'hp' + (opts.cls ? ' ' + opts.cls : ''), parent);
    var inn = el('div', 'hpi', root);
    var head = el('div', 'hh', inn);
    var name = el('span', 'hn', head);
    title_(name, title);
    var stamp = el('span', 'hs', head, opts.stamp || '');
    var body = el('div', 'hb', inn);
    return {root: root, head: head, name: name, stamp: stamp, body: body};
  }

  /**
   * Panelens rubrik: TV:ns versaler ("KALENDER  ::  PRIVAT") blir "Kalender" + en dämpad del ("Privat") i de nya temana;
   * temat Kontrollrum visar den som förut med versaler och "::" (tema.css).
   */
  var NAMN = {fc: 'FC', 'o.r.t.i.': 'O.R.T.I.', hul: 'HUL', 'barça': 'Barça', barcelona: 'Barcelona', uppsala: 'Uppsala', outlook: 'Outlook',
    spotify: 'Spotify', tomtom: 'TomTom', iptv: 'IPTV', tv: 'TV', ac: 'AC'};
  function nice(t) {
    var w = String(t).trim().toLowerCase().split(/\s+/).map(function (x) { return NAMN[x] || x.replace(/^hul(?=-)/, 'HUL'); }).join(' ');
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  function title_(name, title) {
    var parts = String(title || '').split(/\s*::\s*/);
    name.textContent = nice(parts[0]);
    if (parts.length > 1 && parts[1]) el('small', 'hn2', name, nice(parts.slice(1).join(' ')));
  }

  /** Statusraden överst: [O.R.T.I.] och vad rummet är. */
  function bar(parent, label) {
    var b = el('div', 'hbar', parent);
    // Som raden överst på TV:n (v5): emblemet, sedan namnet i ett fyllt band.
    var em = el('img', 'em', b);
    // Den valda agenten (agent.js): O.R.T.I. som förut, eller SELMA med hennes emblem
    var ag = window.OrtiAgent && OrtiAgent.def();
    em.alt = ''; em.src = ag && ag.id !== 'orti' ? OrtiAgent.src(ag.ikon) : 'ikoner/emblem.png';
    el('span', 'tag', b, ag ? ag.namn : 'O.R.T.I.');
    if (ag && ag.id === 'selma') b.classList.add('ag-selma');
    var l = el('span', 'l', b, label);
    return l;
  }

  // MARK: - Lägesfärgen (som tv/uggla.js): med ugglan visar segmentringen O.R.T.I.:s läge som färg, ingen text.
  // Standardfärgerna är TV:ns; har du valt egna under Hemskärm → Utseende i TV-vyn på webben (Prefs 'orti.farg.<läge>') används de.
  var LPAL = {cyan: '112, 223, 251', bla: '96, 150, 255', isvit: '236, 244, 255', guld: '217, 164, 65', barnsten: '255, 189, 89',
    rodorange: '255, 104, 79', rod: '255, 69, 58', gron: '135, 230, 191', violett: '189, 155, 255', rosa: '255, 122, 180'};
  var LFARG = {redo: 'cyan', lyssnar: 'bla', tanker: 'isvit', pratar: 'barnsten', musik: 'violett', fel: 'rodorange', klart: 'gron'};
  var lage = 'redo';
  function lageColor() {
    var n = LFARG[lage] || 'cyan';
    try { var p = JSON.parse(localStorage.getItem('fmtv.prefs') || '{}')['orti.farg.' + lage]; if (LPAL[p]) n = p; } catch (e) {}
    return LPAL[n];
  }
  function setLage(l) { if (!LFARG[l] || l === lage) return; lage = l; cores.forEach(function (c) { if (c.setLage) c.setLage(l); }); }

  // MARK: - Kärnan: ringarna, mätarna och atomen

  var cores = [];
  /** Kärnans största storlek: 440 på en telefon; på iPad och Mac så stor som skärmens höjd tillåter (högst 640),
   * så att hela toppen (knapparna, kärnan, noderna) får plats ovanför flikraden. Canvasarna ritas i skärmens täthet. */
  function coreMax() {
    var w = window.innerWidth, h = window.innerHeight;
    if (w < 700) return 440;
    return Math.max(360, Math.min(640, h - 330));
  }

  /**
   * opts: {work: true} på jobbet (arbetsdagen i den nedre bågen). Data via update({temp, max, min, rise, set, match,
   * work}); rise/set i dygnsdelar, match = {start}, work = {start: '07:00', end: '16:00', frac, started, over, meetings}.
   */
  function Core(parent, opts) {
    opts = opts || {};
    var wrap = el('div', 'hcore', parent);
    var S = Math.min(coreMax(), Math.max(300, wrap.clientWidth || parent.clientWidth || 360)), k = S / 390, H = S;
    wrap.style.height = H + 'px';
    if ((wrap.clientWidth || 0) > S + 1) { wrap.style.width = S + 'px'; wrap.style.marginLeft = wrap.style.marginRight = 'auto'; }
    var CX = S / 2, CY = H / 2;
    var R = {week: 98 * k, day: 120 * k, gauge: 150 * k, outer: 178 * k};
    var stat = canvas(wrap, S, H, 'hc-static');
    // Spotify-ringen (bara Jobbet, opts.music → WebMusik.levels()): 72 staplar utanför den yttre ringen, som stickans
    // ring runt klockan, och kärnan som slår med basen. Lugn rörelse eller i takt via mikrofonen (webb/musik.js).
    var mus = opts.music ? canvas(wrap, S, H, 'hc-music') : null, mlv = 0, msm = [];
    var ATOM = Math.round(230 * k), HUD = Math.round(196 * k);
    var hud = canvas(wrap, HUD, HUD, 'hc-hud');
    hud.c.style.left = (CX - HUD / 2) + 'px'; hud.c.style.top = (CY - HUD / 2) + 'px';
    var aw = el('div', 'hc-atom', wrap);
    aw.style.width = aw.style.height = ATOM + 'px';
    aw.style.left = (CX - ATOM / 2) + 'px'; aw.style.top = (CY - ATOM / 2) + 'px';
    var root = (window.WEBB && WEBB.rot) || '../', imgs = {};
    ['orbits', 'fil', 'glow', 'core'].forEach(function (n) {
      if (n === 'glow') { imgs.glow = el('div', 'a-glow', aw); return; }
      var im = el('img', 'a-' + n, aw);
      im.alt = '';
      im.src = root + 'tv/atom/' + n + '.webp';
      imgs[n] = im;
    });
    var elc = canvas(aw, ATOM, ATOM, 'a-el');
    // Assistenten (Mer → Utseende): atomen (som nu), ugglan (shared/uggla.js) eller hjärnan (hjarna.html?mini) i mitten.
    // Atomen döljs bara när något annat visas; ringen, tiden och mätarna är desamma.
    var asEl = null, asKind = 'karna', ugg = null, fc = null, fcAt = 0, selmaMus = false;
    function ringCol() {
      var t = lageColor().split(',').map(Number), now = Date.now(), kk = fc ? Math.min(1, (now - fcAt) / 400) : 1;
      fcAt = now;
      if (!fc) fc = t.slice();
      for (var q = 0; q < 3; q++) fc[q] += (t[q] - fc[q]) * (kk > 0.25 ? 0.25 : kk);
      return Math.round(fc[0]) + ', ' + Math.round(fc[1]) + ', ' + Math.round(fc[2]);
    }
    function brainWin() { try { var f = asEl && asEl.querySelector('iframe'); return f && f.contentWindow && f.contentWindow.OrtiHjarna; } catch (e) { return null; } }
    function setAssist(v) {
      // O.R.T.I. hemma, S.E.L.M.A på jobbet (Yuri 2026-12-15): Jobbets kärna är alltid S.E.L.M.A; i Hem väljs
      // Kärnan, Ugglan eller Hjärnan (Mer → Utseende → Assistenten).
      v = opts.work && window.OrtiSelma ? 'selma' : v === 'uggla' || v === 'hjarna' ? v : 'karna';
      if (v === asKind && (v === 'karna' || asEl)) return;
      if (ugg) { try { ugg.destroy(); } catch (e) {} ugg = null; }
      if (asEl) { asEl.remove(); asEl = null; }
      asKind = v;
      aw.style.visibility = v === 'karna' ? '' : 'hidden';
      if (v === 'uggla' && window.OrtiUggla) {
        // Som på TV:n (shared/uggla.css #ugglaplats.mitt): 340 px bred i atomens 480, bildens mitt på atomens mitt.
        var UW = Math.round(ATOM * 340 / 480), UH = Math.round(UW * 870 / 1000);
        // Tryck = in genom ugglan till 3D-hjärnan (Yuri 2026-12-28); ?dyk startar flygningen av sig själv.
        asEl = el('button', 'hc-uggla', wrap);
        asEl.type = 'button';
        asEl.setAttribute('aria-label', 'Öppna O.R.T.I.:s hjärna');
        asEl.style.width = UW + 'px'; asEl.style.left = (CX - UW / 2) + 'px'; asEl.style.top = (CY - UH / 2) + 'px';
        ugg = OrtiUggla.mount(asEl, {detail: 'mobil', shown: false, calm: function () { return reduce; }});
        ugg.set(lage); ugg.show(true);
        asEl.onclick = function () { location.href = (window.WEBB_home || String)('neural-universe-test.html?dyk'); };
      } else if (v === 'hjarna') {
        var D = Math.round(HUD * 0.97);
        asEl = el('button', 'hc-hjarna', wrap);
        asEl.type = 'button';
        asEl.setAttribute('aria-label', 'Öppna O.R.T.I.:s hjärna');
        asEl.style.width = asEl.style.height = D + 'px'; asEl.style.left = (CX - D / 2) + 'px'; asEl.style.top = (CY - D / 2) + 'px';
        var fr = el('iframe', '', asEl);
        fr.title = 'O.R.T.I.:s hjärna'; fr.setAttribute('tabindex', '-1'); fr.setAttribute('aria-hidden', 'true');
        fr.src = 'hjarna.html?mini';
        fr.onload = function () { var h = brainWin(); if (h) h.pause(!on); };
        asEl.onclick = function () { location.href = (window.WEBB_home || String)('neural-universe-test.html?niva=1'); };
      } else if (v === 'selma' && window.OrtiSelma) {
        // SELMA (webb/selma-assistent.js): Yuris emblem utan runorna, centrerat och levande som ugglan, samma lägen.
        // Tryck = prata med SELMA (Connect, flik O.R.T.I.).
        var SD = Math.round(HUD * 0.74);   // innanför den snurrande segmentringen, så att ringarna syns runt henne
        asEl = el('button', 'hc-selma', wrap);
        asEl.type = 'button';
        asEl.setAttribute('aria-label', 'Prata med S.E.L.M.A');
        asEl.style.width = asEl.style.height = SD + 'px'; asEl.style.left = (CX - SD / 2) + 'px'; asEl.style.top = (CY - SD / 2) + 'px';
        ugg = OrtiSelma.mount(asEl, {calm: function () { return reduce; }});
        ugg.set(lage); ugg.show(true);
        asEl.onclick = function () { if (window.WEBB_prataMed) WEBB_prataMed('selma'); };
      }
      fc = null; drawHud(0);
    }
    var sprite = new Image();
    sprite.src = root + 'tv/atom/electron.png';
    var model = {};

    var fs = function (px) { return Math.max(8.5, Math.round(px * k * 10) / 10); };   // textstorlek, aldrig mindre än 8,5 px
    function at(r, d) { var a = rad(d); return [CX + Math.cos(a) * r, CY + Math.sin(a) * r]; }
    function arc(g, r, a, b, w, c) { arcAt(g, CX, CY, r, a, b, w, c); }
    function tick(g, r1, r2, d, w, c) { tickAt(g, CX, CY, r1, r2, d, w, c); }

    var TEMP_LO = -20, TEMP_HI = 30;
    function clampT(t) { return Math.max(TEMP_LO, Math.min(TEMP_HI, t)); }
    function tempDeg(t) { return 130 - (t - TEMP_LO) / (TEMP_HI - TEMP_LO) * 80; }
    function matchDeg(days) { return 230 + (14 - Math.max(0, Math.min(14, days))) / 14 * 80; }
    function workDeg(f) { return 210 - Math.max(0, Math.min(1, f)) * 60; }

    /** Det som står still: ritas om varje minut och när datan ändras. */
    function paint() {
      var g = stat.g, t = time(), i, p;
      g.clearRect(0, 0, S, H);
      g.lineCap = 'butt';

      // Ramens hörn och ett svagt koordinatnät (som rummets ram på TV:n)
      g.fillStyle = rgba(C.dim, 0.35);
      for (var gx = 14; gx < S; gx += 26) for (var gy = 14; gy < H; gy += 26) {
        if (Math.hypot(gx - CX, gy - CY) < R.outer + 6) continue;
        g.fillRect(gx, gy, 1.2, 1.2);
      }
      g.strokeStyle = rgba(C.acc, 0.6); g.lineWidth = 1.5;
      var e = 4, L = 18;
      g.beginPath();
      g.moveTo(e, e + L); g.lineTo(e, e); g.lineTo(e + L, e);
      g.moveTo(S - e - L, e); g.lineTo(S - e, e); g.lineTo(S - e, e + L);
      g.moveTo(e, H - e - L); g.lineTo(e, H - e); g.lineTo(e + L, H - e);
      g.moveTo(S - e - L, H - e); g.lineTo(S - e, H - e); g.lineTo(S - e, H - e - L);
      g.stroke();

      // Veckoringen: sju fält, i dag ljust med datumet (v5), dagarnas namn mellan ringarna.
      for (i = 0; i < 7; i++) {
        var wd = (i + 1) % 7, from = i * (360 / 7) + 1.6, to = (i + 1) * (360 / 7) - 1.6, now = wd === t.day;
        arc(g, R.week, from, to, now ? 4 : 1.6, rgba(now ? C.acc : C.dim, now ? 0.95 : 0.7));
        p = at(R.week + 9 * k, (from + to) / 2);
        if (now) arcTextAt(g, CX, CY, DAYS[wd] + ' ' + t.now.getDate() + ' ' + MON3[t.now.getMonth()], R.week + 9 * k, (from + to) / 2, fs(9.5), rgba(C.ice, 1), 700, 1.2);
        else text(g, DAYS[wd], p[0], p[1], fs(8), rgba(C.acc, 0.5), 'center', 600, 1);
      }

      // Dygnsringen: 24 timmar, dagsljuset i bärnsten, det som gått av dygnet, nu-punkten och tiden.
      arc(g, R.day, 0, 360, 0.8, rgba(C.dim, 0.8));
      for (i = 0; i < 96; i++) tick(g, R.day - (i % 24 === 0 ? 6 : i % 4 === 0 ? 3.5 : 1.5) * k, R.day, i * 3.75, i % 4 === 0 ? 1 : 0.7, rgba(C.acc, i % 24 === 0 ? 0.8 : i % 4 === 0 ? 0.45 : 0.2));
      for (i = 0; i < 4; i++) { p = at(R.day + 8.5 * k, i * 90); text(g, two(i * 6), p[0], p[1], fs(8), rgba(C.acc, 0.75), 'center', 600); }
      if (model.rise !== undefined) arc(g, R.day + 2 * k, model.rise * 360, model.set * 360, 2.2 * k, rgba(C.amb, 0.6));
      arc(g, R.day - 2 * k, 0, t.dayFrac * 360, 1.2, rgba(C.acc, 0.8));
      p = at(R.day, t.dayFrac * 360);
      g.fillStyle = rgba(C.ice, 1);
      g.beginPath(); g.arc(p[0], p[1], 2.8 * k, 0, Math.PI * 2); g.fill();
      // Tiden böjd längs dygnsringen vid nu-punkten, i samma stil som datumet (som TV:arnas Kontrollrum v5).
      arcTextAt(g, CX, CY, hm(t.now.getTime()), R.day + 17 * k, t.dayFrac * 360, fs(9.5), rgba(C.ice, 1), 700, 1.2);

      // Utemätaren (höger, 50°–130°): −20…+30 °C, dagens min–max som ett band, visaren och värdet.
      arc(g, R.gauge, 50, 130, 1, rgba(C.dim, 0.9));
      for (i = TEMP_LO; i <= TEMP_HI; i += 5) tick(g, R.gauge, R.gauge + (i % 10 === 0 ? 7 : 4) * k, tempDeg(i), i === 0 ? 1.5 : 0.8, rgba(C.acc, i === 0 ? 0.9 : 0.5));
      p = at(R.gauge + 13 * k, tempDeg(TEMP_HI)); text(g, TEMP_HI + '°', p[0], p[1], fs(8), rgba(C.acc, 0.6), 'center', 600);
      p = at(R.gauge + 13 * k, tempDeg(TEMP_LO)); text(g, TEMP_LO + '°', p[0], p[1], fs(8), rgba(C.acc, 0.6), 'center', 600);
      p = at(R.gauge + 14 * k, 50); text(g, 'UTE', p[0], p[1] - 10 * k, fs(9), rgba(C.acc, 0.85), 'center', 600, 2);
      if (model.max !== undefined) arc(g, R.gauge - 3.5 * k, tempDeg(clampT(model.max)), tempDeg(clampT(model.min)), 2.2 * k, rgba(C.acc, 0.35));
      if (model.temp !== undefined) {
        var td = tempDeg(clampT(model.temp));
        tick(g, R.gauge - 9 * k, R.gauge + 9 * k, td, 2, rgba(C.ice, 1));
        p = at(R.gauge + 13 * k, td);
        text(g, Math.round(model.temp) + '°', p[0] + 3, p[1], fs(13), rgba(C.ice, 1), 'left', 500);
      }

      // Matchmätaren (vänster, 230°–310°): dagar kvar till nästa match, 14 dagar längst ner, avspark högst upp.
      arc(g, R.gauge, 230, 310, 1, rgba(C.dim, 0.9));
      for (i = 0; i <= 14; i++) tick(g, R.gauge, R.gauge + (i % 7 === 0 ? 7 : 4) * k, matchDeg(i), 0.8, rgba(C.acc, 0.5));
      p = at(R.gauge + 14 * k, matchDeg(14)); text(g, '14 D', p[0], p[1], fs(8), rgba(C.acc, 0.6), 'center', 600);
      p = at(R.gauge + 14 * k, 310); text(g, 'MATCH', p[0], p[1] - 10 * k, fs(9), rgba(C.amb, model.match ? 0.85 : 0.4), 'center', 600, 2);
      if (model.match) {
        var left = Math.max(0, model.match.start - Date.now()), days = left / 86400000;
        if (days <= 14) {
          var md = matchDeg(days);
          tick(g, R.gauge - 9 * k, R.gauge + 9 * k, md, 2, rgba(C.amb, 1));
          p = at(R.gauge + 13 * k, md);
          var lab = left >= 86400000 ? Math.ceil(days) + ' D' : left >= 3600000 ? Math.floor(left / 3600000) + ' H' : Math.ceil(left / 60000) + ' MIN';
          text(g, lab, p[0] - 3, p[1], fs(12), rgba(C.amb, 1), 'right', 600, 0.5);
        }
      }
      // Matchdag: en bärnstensring runt allt
      if (model.matchDay) {
        arc(g, R.outer, 0, 360, 1, rgba(C.amb, 0.45));
        for (i = 0; i < 72; i++) tick(g, R.outer, R.outer + (i % 6 === 0 ? 6 : 3) * k, i * 5, 0.8, rgba(C.amb, i % 6 === 0 ? 0.7 : 0.35));
      }

      // Jobbet: arbetsdagen i den nedre bågen (150°–210°), mötena innanför, förloppet och visaren.
      var w = opts.work ? model.work : null;
      if (w) {
        arc(g, R.gauge, 150, 210, 1, rgba(C.dim, 0.9));
        var hrs = Math.max(1, Math.round(w.hours * 60));
        for (i = 0; i <= hrs; i += 60) { var edge = i === 0 || i + 60 > hrs; tick(g, R.gauge, R.gauge + (edge ? 7 : 4) * k, workDeg(i / hrs), 0.8, rgba(C.acc, edge ? 0.7 : 0.45)); }
        p = at(R.gauge + 14 * k, workDeg(0)); text(g, w.start, p[0], p[1], fs(8), rgba(C.acc, 0.6), 'center', 600);
        p = at(R.gauge + 14 * k, workDeg(1)); text(g, w.end, p[0], p[1], fs(8), rgba(C.acc, 0.6), 'center', 600);
        (w.meetings || []).forEach(function (m) {
          var m0 = workDeg(m.b) + 0.35, m1 = workDeg(m.a) - 0.35;
          if (m1 <= m0) m1 = m0 + 0.4;
          arc(g, R.gauge - 4.5 * k, m0, m1, 2.5 * k, m.st === 'now' ? rgba(C.ice, 0.6) : m.st === 'done' ? rgba(C.acc, 0.75) : rgba(C.acc, 0.28));
        });
        var wdg = workDeg(w.frac);
        if (w.frac > 0) arc(g, R.gauge, wdg, 210, 2.2 * k, rgba(C.acc, 0.8));
        if (w.started && !w.over) tick(g, R.gauge - 9 * k, R.gauge + 9 * k, wdg, 2, rgba(C.ice, 1));
      }
    }

    // HUD-ringen runt atomen (holo4.js: paintHudStatic + drawHud i vila): tunna cirklar, skalan, fyra guldnoder,
    // segmentringen (24 block, vart sjätte i guld) som vrids och fyra inre bågar åt andra hållet.
    var HC = HUD / 2, hk = k * 0.48;
    function drawHud(ts) {
      var g = hud.g, i;
      g.clearRect(0, 0, HUD, HUD);
      g.lineCap = 'butt';
      [178, 155, 136].forEach(function (r) { arcAt(g, HC, HC, r * hk, 0, 360, 0.6, rgba(C.blue, 0.18)); });
      for (i = 0; i < 96; i++) tickAt(g, HC, HC, 170 * hk, (i % 8 ? 173 : 176) * hk, i * 3.75, 0.6, rgba(C.blue, i % 8 ? 0.16 : 0.32));
      for (i = 0; i < 4; i++) {
        var a = rad(45 + i * 90), nx = HC + Math.cos(a) * 184 * hk, ny = HC + Math.sin(a) * 184 * hk;
        g.fillStyle = rgba(C.gold, 0.65);
        g.beginPath(); g.arc(nx, ny, 1.5, 0, Math.PI * 2); g.fill();
      }
      var rot = (ts / 1000) * 3 % 360, back = -(ts / 1000) * 9 % 360;
      // Ugglan: ringen har alltid lägets färg. Kärnan och hjärnan: bara medan O.R.T.I. lyssnar, tänker, pratar … (Hej ORTI).
      var lc = asKind === 'uggla' || lage !== 'redo' ? ringCol() : (fc = null);
      if (asKind === 'selma') {
        // SELMA: ringarna runt henne tydligare, i hennes smaragd och guld (lägets färg när O.R.T.I. är upptagen).
        var SE = '63, 196, 138', SG = '226, 184, 102';
        [178, 155].forEach(function (r) { arcAt(g, HC, HC, r * hk, 0, 360, 1, rgba(SG, 0.35)); });
        for (i = 0; i < 24; i++) {
          var s0 = i * 15 + rot * 2, sg = i % 6 === 0;
          arcAt(g, HC, HC, 164 * hk, s0, s0 + 10.3, 5.5 * k, rgba(lc || (sg ? SG : SE), sg ? 0.95 : 0.75));
        }
        for (i = 0; i < 4; i++) { var t0 = i * 90 + back * 1.5; arcAt(g, HC, HC, 147 * hk, t0, t0 + 40, 2.4 * k, rgba(i % 2 ? SG : SE, 0.85)); }
        return;
      }
      for (i = 0; i < 24; i++) {
        var d0 = i * 15 + rot, gold = i % 6 === 0;
        if (lc) arcAt(g, HC, HC, 164 * hk, d0, d0 + 10.3, 4 * k, rgba(lc, gold ? 0.62 : 0.44));
        else arcAt(g, HC, HC, 164 * hk, d0, d0 + 10.3, 4 * k, rgba(gold ? C.gold : C.blue, gold ? 0.5 : 0.26));
      }
      for (i = 0; i < 4; i++) { var b0 = i * 90 + back; arcAt(g, HC, HC, 146 * hk, b0, b0 + 32, 1.4, rgba(i % 2 ? C.gold : C.blue, 0.4)); }
    }

    // Elektronerna i atomens ellips (holo4.js: atomAt, drawAtom), med en svans.
    var ARX = 262 * ATOM / 1000, ARY = 80 * ATOM / 1000, AROT = 135 * Math.PI / 180, phase = 0, lastT = 0;
    function atomAt(a) {
      var x = Math.cos(a) * ARX, y = Math.sin(a) * ARY, h = ATOM / 2;
      return [h + x * Math.cos(AROT) - y * Math.sin(AROT), h + x * Math.sin(AROT) + y * Math.cos(AROT)];
    }
    function drawMusic() {
      if (!mus) return;
      var x = null;
      try { x = opts.music(); } catch (e) { x = null; }
      // S.E.L.M.A i mitten: musiken syns i hennes kärna (selma-assistent.js, läget musik), inte bara i ringen
      if (asKind === 'selma' && ugg) {
        var spelar = !!(x && x.l > 0.02);
        if (spelar) { ugg.set('musik'); ugg.music({bands: x.b || []}); } else if (selmaMus) ugg.set(lage);
        selmaMus = spelar;
      }
      var target = x ? x.l : 0, bands = x ? x.b : [], g = mus.g, i;
      mlv += (target - mlv) * (target > mlv ? 0.6 : 0.18);
      var any = mlv > 0.005;
      for (i = 0; i < 24; i++) {
        var b = bands[i] || 0, m = msm[i] || 0;
        msm[i] = m + (b - m) * (b > m ? 0.55 : 0.2);
        if (msm[i] > 0.005) any = true;
      }
      g.clearRect(0, 0, S, H);
      if (!any) return;
      var n = 72, r0 = R.outer - 6 * k, max = Math.min(CX, CY) - r0 - 2;
      g.lineCap = 'round';
      g.lineWidth = Math.max(2, 2.6 * k);
      for (i = 0; i < n; i++) {
        var half = i < n / 2 ? i : n - 1 - i, band = Math.min(23, Math.floor(half / (n / 2) * 24));
        var v = msm[band] || 0, len = 1.5 * k + v * max;
        var ang = (i / n) * Math.PI * 2 + Math.PI / 2, ca = Math.cos(ang), sa = Math.sin(ang);
        g.strokeStyle = rgba(C.acc, (0.3 + 0.65 * v).toFixed(2));
        g.beginPath();
        g.moveTo(CX + ca * r0, CY + sa * r0);
        g.lineTo(CX + ca * (r0 + len), CY + sa * (r0 + len));
        g.stroke();
      }
    }

    function drawAtom(ts) {
      if (asKind !== 'karna') { lastT = ts; return; }
      var dt = lastT ? Math.min(0.25, (ts - lastT) / 1000) : 0, g = elc.g, kk, j;
      lastT = ts;
      phase -= dt * (Math.PI * 2 / 26);
      g.clearRect(0, 0, ATOM, ATOM);
      g.globalCompositeOperation = 'lighter';
      for (kk = 0; kk < 2; kk++) {
        var a0 = phase + Math.PI * 0.75 + kk * Math.PI;
        for (j = 14; j >= 1; j--) {
          var tp = atomAt(a0 + j * 0.03);
          g.fillStyle = rgba(C.acc, ((1 - j / 15) * 0.32).toFixed(3));
          g.beginPath(); g.arc(tp[0], tp[1], (1.6 * (1 - j / 18) + 0.3) * k, 0, Math.PI * 2); g.fill();
        }
        var q = atomAt(a0), front = 0.75 + 0.25 * Math.sin(a0 + 0.6), sz = 28 * k * front;
        if (sprite.complete && sprite.naturalWidth) {
          g.globalAlpha = 0.6 + 0.4 * front;
          g.drawImage(sprite, q[0] - sz / 2, q[1] - sz / 2, sz, sz);
          g.globalAlpha = 1;
        }
      }
      g.globalCompositeOperation = 'source-over';
      // Kärnan andas långsamt och filamenten vrids med elektronerna (som karna.js i vila)
      var p = 0.5 + 0.5 * Math.sin(ts / 1000 * Math.PI * 2 / 7);
      imgs.core.style.transform = 'scale(' + (0.985 + 0.04 * p + 0.1 * mlv).toFixed(3) + ')';
      imgs.core.style.opacity = Math.min(1, 0.86 + 0.14 * p + 0.2 * mlv).toFixed(2);
      imgs.glow.style.opacity = Math.min(1, 0.12 + 0.4 * p + 0.5 * mlv).toFixed(2);
      imgs.fil.style.transform = 'rotate(' + (phase * 180 / Math.PI * 0.37 % 360).toFixed(1) + 'deg)';
    }

    var raf = 0, last = 0, on = false, minute = -1;
    function loop(ts) {
      raf = 0;
      if (!on) return;
      if (ts - last >= 33) {
        last = ts;
        drawHud(ts);
        drawMusic();
        drawAtom(ts);
        var m = Math.floor(Date.now() / 60000);
        if (m !== minute) { minute = m; paint(); }
      }
      raf = requestAnimationFrame(loop);
    }
    function start() {
      if (on) return;
      on = true;
      minute = -1;
      var hb = brainWin(); if (hb) hb.pause(false);
      if (reduce) { paint(); drawHud(0); drawAtom(1); clock = setInterval(paint, 30000); return; }
      raf = requestAnimationFrame(loop);
    }
    var clock = 0;
    function stop() { on = false; if (raf) cancelAnimationFrame(raf); raf = 0; clearInterval(clock); lastT = 0; var hb = brainWin(); if (hb) hb.pause(true); }

    paint();
    drawHud(0);
    var api = {
      el: wrap, start: start, stop: stop, paint: paint, running: function () { return on; }, setAssist: setAssist,
      setLage: function (l) { if (ugg && !(asKind === 'selma' && selmaMus)) ugg.set(l); if (!on || reduce) drawHud(0); },
      update: function (o) { for (var key in o) if (Object.prototype.hasOwnProperty.call(o, key)) model[key] = o[key]; paint(); }
    };
    setAssist(window.OrtiUtseende ? OrtiUtseende.cfg().assistent : 'karna');
    cores.push(api);
    return api;
  }

  // MARK: - Cykler, veckan och cellstaplarna (holo4.js: drawCycles, drawWeek, drawTags)

  function cycles(parent) {
    var w = Math.max(260, parent.clientWidth || 320), h = 132, cv = canvas(parent, w, h, 'hcyc');
    function paint() {
      var g = cv.g, t = time(), list = [['DYGNET', t.dayFrac], ['VECKAN', t.weekFrac], ['ÅRET', t.yearFrac]], r = 38;
      g.clearRect(0, 0, w, h);
      g.lineCap = 'butt';
      for (var i = 0; i < 3; i++) {
        var x = w / 6 + i * w / 3, y = 56, f = list[i][1];
        arcAt(g, x, y, r, 0, 360, 0.8, rgba(C.dim, 0.9));
        for (var q = 0; q < 40; q++) tickAt(g, x, y, r + 3.5, r + (q % 10 === 0 ? 8 : 5.5), q * 9, 0.8, rgba(C.acc, q % 10 === 0 ? 0.6 : 0.25));
        arcAt(g, x, y, r - 4, 0, f * 360, 4, rgba(C.acc, 0.85));
        arcAt(g, x, y, r - 11, 0, 360, 0.8, rgba(C.dim, 0.6));
        text(g, Math.round(f * 100) + '', x, y - 2, 20, rgba(C.ice, 0.95), 'center', 300);
        text(g, '%', x, y + 15, 9, rgba(C.acc, 0.7), 'center', 600, 1);
        text(g, list[i][0], x, y + r + 20, 10, rgba(C.acc, 0.8), 'center', 600, 2);
      }
    }
    paint();
    extras.push(paint);
    return {paint: paint};
  }

  /** Veckans tidslinje: 7 dagar × 24 timmar, timmarna som gått lysande, matchen markerad. */
  function weekLine(parent) {
    var w = Math.max(260, parent.clientWidth || 320), h = 62, cv = canvas(parent, w, h, 'hweek'), match = null;
    function paint() {
      var g = cv.g, t = time(), step = w / 168, y = 18;
      g.clearRect(0, 0, w, h);
      for (var hh = 0; hh < 168; hh++) {
        var ds = hh % 24 === 0;
        g.fillStyle = hh < t.hourOfWeek ? rgba(C.acc, 0.6) : hh === t.hourOfWeek ? rgba(C.ice, 1) : rgba(C.dim, 0.45);
        g.fillRect(hh * step, y - (ds ? 5 : 0), Math.max(0.9, step * 0.62), ds ? 22 : hh % 6 === 0 ? 16 : 11);
      }
      for (var d = 0; d < 7; d++) text(g, DAYS[(d + 1) % 7], d * 24 * step + 2, y + 30, 9, rgba(C.acc, d === t.wday ? 1 : 0.45), 'left', 600, 1);
      if (match) {
        var now = t.now, monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - t.wday).getTime(), mh = Math.floor((match.start - monday) / 3600000);
        if (mh >= 0 && mh < 168) {
          g.fillStyle = rgba(C.amb, 1);
          g.fillRect(mh * step - 1.5, y - 10, 3, 32);
          text(g, 'MATCH', Math.min(w - 34, mh * step + 5), y - 6, 8.5, rgba(C.amb, 1), 'left', 600, 1);
        }
      }
    }
    paint();
    extras.push(paint);
    return {paint: paint, match: function (m) { match = m; paint(); }};
  }

  /** Cellstapeln under en tagg: n tända av cells, den första starkast. */
  function cells(parent, cells, lit, label, right) {
    var w = parent.clientWidth || 160, h = 14, cv = canvas(parent, w, h, 'hcells'), g = cv.g;
    g.font = '600 9px ' + FONT;
    var lw = 0;
    for (var i = 0; i < label.length; i++) lw += g.measureText(label.charAt(i)).width + 1;
    var gap = cells > 20 ? 2 : 3, room = Math.max(40, w - lw - 8);
    var cw = Math.max(1.5, Math.min(6, (room + gap) / cells - gap)), total = cells * (cw + gap) - gap;
    var x0 = right ? w - total : 0;
    for (var c = 0; c < cells; c++) {
      var on = right ? cells - 1 - c < lit : c < lit, first = right ? cells - 1 - c === lit - 1 : c === 0;
      g.fillStyle = on ? rgba(C.amb, first ? 0.95 : 0.62) : rgba(C.dim, 0.45);
      g.fillRect(x0 + c * (cw + gap), 4, cw, 6);
    }
    text(g, label, right ? x0 - 7 : x0 + total + 7, 7.5, 9, rgba(C.amb, 0.9), right ? 'right' : 'left', 600, 1);
  }

  return {coreSize: function () { var w = window.innerWidth, pad = w >= 700 ? 56 : 0, col = w >= 1000 && w > window.innerHeight ? (Math.min(w, 1400) - 84) * 0.5 : Math.min(w - pad, 720); return Math.round(Math.min(coreMax(), Math.max(300, col))); },
    stopCores: function () { cores.forEach(function (c) { try { c.stop(); } catch (e) {} }); cores.length = 0; },
    setAssist: function (v) { cores.forEach(function (c) { if (c.setAssist) c.setAssist(v); }); },
    /** O.R.T.I.:s läge för ugglan och lägesfärgen: redo, lyssnar, tanker, pratar, musik, fel, klart. */
    setLage: setLage, lage: function () { return lage; },
    panel: panel, bar: bar, Core: Core, cycles: cycles, weekLine: weekLine, cells: cells, time: time, setBarca: setBarca, setPalette: setPalette, setLugn: setLugn, title: title_,
    rgba: rgba, color: function () { return C; }};
})();
// Temat (webb/utseende.js laddas i <head>): urtavlans färger och rörelseval från början.
if (window.OrtiUtseende) OrtiUtseende.apply(false);
