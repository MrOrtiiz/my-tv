/*
 * O.R.T.I. Studio (studio/index.html): prova ändringar i den riktiga O.R.T.I. och få en färdig prompt till Claude.
 *
 * Ramen visar O.R.T.I. från grenen webb (samma adress som Yuris genväg) på samma värd, så studion når sidans innehåll.
 * Allt studion gör syns bara i ramen: inga anrop till O.R.T.I.:s egna inställningar (OrtiUtseende.set skulle spara och
 * synka via valvet), inga nycklar i O.R.T.I.:s lagring. Studion sparar sitt utkast under studio.utkast.
 * Modern JavaScript går bra här (studion körs i en vanlig webbläsare, inte på TV:arna).
 */
(function () {
  'use strict';

  // MARK: - Adresser och vyer

  var GH = location.hostname === 'raw.githack.com';
  var q = new URLSearchParams(location.search);
  var GREN = (q.get('gren') || 'webb').replace(/[^\w.\-]/g, '');
  var ROT = GH ? '/MrOrtiiz/my-tv/' + GREN + '/' : new URL('../', location.href).pathname;

  var VYER = {
    mobil: {namn: 'Mobilen', url: 'webb/mobil.html', w: 393, h: 852, telefon: true, grupp: 'webb',
      plats: 'mobilvyn: webb/mobil.html, mobil.css, mobil.js'},
    frame: {namn: 'The Frame', url: 'webb/ram.html?flik=hemma', w: 1920, h: 1080, grupp: 'tv',
      plats: 'hemskärmen på TV:arna hemma: tv/'},
    jobbet: {namn: 'Jobbets TV', url: 'webb/ram.html?flik=jobbet', w: 1920, h: 1080, grupp: 'kontor',
      plats: 'jobbets TV: kontor/ med android/kontor.js'},
    webb: {namn: 'Webben', url: 'webb/index.html', w: 1440, h: 900, grupp: 'webb',
      plats: 'My TV på datorn: webb/index.html'}
  };
  var GRUPPNAMN = {tv: 'TV:arna hemma (tv/)', webb: 'Webben och mobilen (webb/)', kontor: 'Jobbets TV (kontor/)', phone: 'O.R.T.I. Connect (phone/)'};
  var FARGNAMN = {bg: 'Bakgrund', panel: 'Rutor', text: 'Text', muted: 'Dämpad text', line: 'Linjer', accent: 'Accent', ink: 'Text på accent'};
  var STILNAMN = {sans: 'Inter', system: 'systemets', mono: 'teknisk (jämnbred)', serif: 'rubriker i serif'};
  var PALETT = [['Midnight Black', '#02060D'], ['Deep Cosmic Navy', '#0C2033'], ['Steel Blue', '#487C9C'],
    ['Ice Blue', '#C4E4F2'], ['Champagne Gold', '#D9A441'], ['Warm Luminous White', '#FFF1CF']];

  var $ = function (id) { return document.getElementById(id); };
  var T = null;   // OrtiTeman, laddas från samma gren

  // MARK: - Utkastet (sparas i webbläsaren, bara studions egen nyckel)

  var KEY = 'studio.utkast';
  var s = {vy: 'mobil', tema: null, lage: 'dark', farg: {dark: {}, light: {}}, radie: null, stil: null, temaRord: false,
    delar: [], var: [], extra: ''};
  try { Object.assign(s, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  if (q.get('vy') && VYER[q.get('vy')]) s.vy = q.get('vy');
  function spara() {
    var ut = Object.assign({}, s, {delar: s.delar.map(function (d) { return Object.assign({}, d, {el: undefined, orig: undefined}); })});
    try { localStorage.setItem(KEY, JSON.stringify(ut)); } catch (e) {}
  }

  // MARK: - Färghjälp

  function rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return [0, 1, 2].map(function (i) { return Math.round(x[i] + (y[i] - x[i]) * t); }); }
  function trip(c) { return (typeof c === 'string' ? rgb(c) : c).join(', '); }
  function hex(c) { return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join(''); }
  function tillHex(css) {
    var m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(css || '');
    if (!m || m[4] === '0') return null;
    return hex([+m[1], +m[2], +m[3]]);
  }
  /** Lila, rosa, magenta och grönt hör inte till O.R.T.I.:s identitet (docs/identitet.md). */
  function utanforIdentitet(h) {
    var c = rgb(h).map(function (v) { return v / 255; }), mx = Math.max.apply(0, c), mn = Math.min.apply(0, c), d = mx - mn;
    if (d < 0.18) return false;
    var hue = mx === c[0] ? ((c[1] - c[2]) / d) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
    hue = (hue * 60 + 360) % 360;
    return (hue > 75 && hue < 165) || (hue > 255 && hue < 345);
  }

  // MARK: - Temat som provas

  function bas() { return T.hamta(s.tema || T.standard); }
  function provTema() {
    var b = bas(), t = Object.assign({}, b, {dark: Object.assign({}, b.dark, s.farg.dark), light: Object.assign({}, b.light, s.farg.light)});
    if (s.radie != null) t.radie = s.radie;
    if (s.stil) { t.stil = s.stil; t.typsnitt = STIL[s.stil].f; t.rubrik = STIL[s.stil].r; }
    return t;
  }
  var STIL = {
    sans: {f: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'},
    system: {f: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif'},
    mono: {f: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace'},
    serif: {f: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif', r: 'Georgia, "Times New Roman", serif'}
  };
  Object.keys(STIL).forEach(function (k) { STIL[k].r = STIL[k].r || STIL[k].f; });

  /** Samma variabler som webb/utseende.js vars() (utan matchdagen), satta direkt i ramen och aldrig sparade. */
  function vars(t, m) {
    var p = t[m], d = t.dark, st = T.status[m], light = m === 'light';
    return {
      '--t-bg': p.bg, '--t-panel': p.panel, '--t-text': p.text, '--t-muted': p.muted, '--t-line': p.line,
      '--t-accent': p.accent, '--t-ink': p.ink, '--t-head': p.text,
      '--t-deep': hex(mix(p.bg, p.panel, light ? 0.65 : 0.45)),
      '--t-radius': t.radie + 'px', '--t-radius-s': Math.max(4, Math.round(t.radie * 0.6)) + 'px',
      '--t-font': t.typsnitt, '--t-head-font': t.rubrik,
      '--t-ok': st.ok, '--t-varn': st.varn, '--t-fel': st.fel, '--t-info': st.info,
      '--t-focus': light ? p.accent : hex(mix(p.accent, '#ffffff', 0.25)),
      '--s-bg': d.bg, '--s-panel': d.panel, '--s-text': d.text, '--s-muted': d.muted, '--s-line': d.line, '--s-accent': d.accent, '--s-ink': d.ink,
      '--acc': trip(mix(p.muted, p.text, light ? 0.55 : 0.35)), '--dimc': trip(p.line), '--icec': trip(p.text), '--amb': trip(p.accent),
      '--hdr': hex(mix(p.accent, p.muted, 0.35)), '--hline': p.line, '--frame': p.line, '--pin1': p.panel, '--pin2': hex(mix(p.bg, p.panel, 0.5))
    };
  }
  function hudPal(t) {
    var d = t.dark;
    return {acc: trip(mix(d.muted, d.text, 0.35)), dim: trip(mix(d.line, d.muted, 0.3)), ice: trip(d.text),
      amb: trip(d.accent), gold: trip(d.accent), blue: trip(mix(d.muted, d.accent, 0.3))};
  }

  function temaIRam(doc) {
    var t = provTema(), h = doc.documentElement, w = doc.defaultView;
    if (w && w.OrtiUtseende) {
      // Webbens egna sidor (mobil.html, index.html): variablerna på <html>, som utseende.js gör
      var v = vars(t, s.lage);
      Object.keys(v).forEach(function (k) { h.style.setProperty(k, v[k]); });
      h.setAttribute('data-tema', t.id);
      h.setAttribute('data-design', t.id === 'kontrollrum' && !s.temaRord ? 'kontrollrum' : 'ny');
      h.setAttribute('data-lage', s.lage);
      h.style.colorScheme = s.lage;
      try { if (w.MobilHud && w.MobilHud.setPalette) w.MobilHud.setPalette(t.id === 'kontrollrum' && !Object.keys(s.farg.dark).length ? null : hudPal(t)); } catch (e) {}
    } else {
      // TV-sidorna (tv/, kontor/): som utseende.js ram() – Kontrollrummets variabler ur temats mörka palett
      var st = doc.getElementById('studio-tema');
      if (!st) { st = doc.createElement('style'); st.id = 'studio-tema'; (doc.head || h).appendChild(st); }
      var d = t.dark;
      st.textContent = ':root{--acc:' + trip(mix(d.muted, d.text, 0.35)) + ';--acc2:' + trip(d.text) + ';--dimc:' + trip(d.line) +
        ';--amber:' + trip(d.accent) + ';--bg0:' + d.bg + ';--bg1:' + hex(mix(d.bg, d.panel, 0.5)) + ';--bg2:' + d.panel + '}';
    }
  }

  // MARK: - Ramarna (sidan och dess inre ramar, alla på samma värd)

  var ram = $('ram');
  function dokument() {
    var ut = [];
    (function gaa(w, vag) {
      var doc;
      try { doc = w.document; if (!doc || !doc.documentElement) return; } catch (e) { return; }
      ut.push({doc: doc, vag: vag});
      for (var i = 0; i < w.frames.length; i++) gaa(w.frames[i], vag.concat(i));
    })(ram.contentWindow, []);
    return ut;
  }
  function docPaVag(vag) {
    var hit = null;
    dokument().forEach(function (d) { if (d.vag.join('.') === vag.join('.')) hit = d.doc; });
    return hit;
  }

  // MARK: - Välja en del

  var valjer = false, vald = null;
  var MARK = '[data-studio-hov]{outline:2px solid #D9A441 !important;outline-offset:-2px !important;cursor:crosshair !important}' +
    '[data-studio-vald]{outline:2px dashed #FFF1CF !important;outline-offset:-2px !important}';

  function koppla(d) {
    var doc = d.doc;
    if (doc.__studio) return;
    doc.__studio = true;
    var st = doc.createElement('style'); st.id = 'studio-mark'; st.textContent = MARK; (doc.head || doc.documentElement).appendChild(st);
    var stopp = function (e) { if (!valjer) return; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
    ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'touchend', 'dblclick'].forEach(function (n) { doc.addEventListener(n, stopp, true); });
    doc.addEventListener('mouseover', function (e) {
      if (!valjer || !e.target.setAttribute) return;
      e.target.setAttribute('data-studio-hov', '');
    }, true);
    doc.addEventListener('mouseout', function (e) { if (e.target.removeAttribute) e.target.removeAttribute('data-studio-hov'); }, true);
    doc.addEventListener('click', function (e) {
      if (!valjer) return;
      stopp(e);
      e.target.removeAttribute('data-studio-hov');
      valj(e.target, d.vag);
      satValjer(false);
    }, true);
  }

  function satValjer(on) {
    valjer = on;
    $('valj').setAttribute('aria-pressed', String(on));
    $('valj').textContent = on ? 'Klicka på något i O.R.T.I.' : 'Välj en del';
    $('scen').classList.toggle('valjer', on);
    if (!on) dokument().forEach(function (d) { d.doc.querySelectorAll('[data-studio-hov]').forEach(function (n) { n.removeAttribute('data-studio-hov'); }); });
  }

  /** En väljare som går att hitta igen och som Claude kan söka efter i koden. */
  function valjare(el) {
    var delar = [];
    while (el && el.nodeType === 1 && el.tagName !== 'BODY' && el.tagName !== 'HTML') {
      if (el.id && !/^studio/.test(el.id)) { delar.unshift('#' + CSS.escape(el.id)); break; }
      var p = el.tagName.toLowerCase();
      if (el.getAttribute('data-ruta')) p += '[data-ruta="' + el.getAttribute('data-ruta') + '"]';
      var kl = Array.prototype.filter.call(el.classList, function (c) { return !/^(on|aktiv|active|vis|syns|fokus|focus|sel)$/.test(c); }).slice(0, 2);
      if (kl.length) p += '.' + kl.map(function (c) { return CSS.escape(c); }).join('.');
      var par = el.parentElement;
      if (par && !el.getAttribute('data-ruta')) {
        var lika = Array.prototype.filter.call(par.children, function (c) { return c.tagName === el.tagName; });
        if (lika.length > 1) p += ':nth-of-type(' + (lika.indexOf(el) + 1) + ')';
      }
      delar.unshift(p);
      el = par;
    }
    return delar.join(' > ');
  }
  function kortText(el) { return (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 70); }
  function beskriv(el) {
    var ruta = el.closest && el.closest('[data-ruta]');
    var namn = el.tagName.toLowerCase() + (el.classList.length ? '.' + Array.prototype.slice.call(el.classList, 0, 2).join('.') : '');
    return {namn: namn, text: kortText(el), ruta: ruta ? ruta.getAttribute('data-ruta') : '', rutaText: ruta && ruta !== el ? kortText(ruta.querySelector('.hn') || ruta).slice(0, 40) : ''};
  }

  function postFor(el) { return s.delar.find(function (d) { return d.el === el; }); }
  function nyPost(el, vag) {
    var b = beskriv(el), cs = el.ownerDocument.defaultView.getComputedStyle(el);
    var p = {id: Date.now() + '' + Math.random().toString(16).slice(2, 6), vy: s.vy, vag: vag, valjare: valjare(el), del: b,
      op: {}, not: '', el: el,
      orig: {text: el.textContent, stil: el.getAttribute('style'), par: el.parentNode, nasta: el.nextSibling, fs: parseFloat(cs.fontSize) || 16,
        farg: tillHex(cs.color), bg: tillHex(cs.backgroundColor)}};
    s.delar.push(p);
    return p;
  }

  function valj(el, vag) {
    if (vald && vald.el) vald.el.removeAttribute('data-studio-vald');
    var p = postFor(el);
    vald = {el: el, vag: vag, post: p};
    el.setAttribute('data-studio-vald', '');
    visaFlik('del');
    visaDel();
  }

  function visaDel() {
    var el = vald && vald.el, ok = !!(el && el.isConnected);
    $('del-tom').hidden = ok; $('del').hidden = !ok;
    if (!ok) return;
    var b = beskriv(el), p = vald.post, cs = el.ownerDocument.defaultView.getComputedStyle(el);
    $('del-namn').innerHTML = '';
    $('del-namn').append(document.createTextNode(b.text ? '”' + b.text + '”' : b.namn));
    var sm = document.createElement('small');
    sm.textContent = (b.ruta ? 'I rutan ' + b.ruta + ' · ' : '') + b.namn;
    $('del-namn').append(sm);
    var bladText = el.children.length === 0 || (p && p.op.text != null);
    $('del-text-falt').hidden = !bladText;
    $('del-text').value = p && p.op.text != null ? p.op.text : (el.textContent || '').trim();
    var pct = p && p.op.storlek || 100;
    $('del-storlek').value = pct; $('del-storlek-ut').textContent = pct + ' %';
    $('del-farg').value = (p && p.op.farg) || tillHex(cs.color) || '#c4e4f2';
    $('del-bg').value = (p && p.op.bg) || tillHex(cs.backgroundColor) || '#02060d';
    $('del-dolj').textContent = p && p.op.dolj ? 'Visa igen' : 'Dölj';
    $('del-not').value = p ? p.not : '';
    $('del-upp').disabled = !el.parentElement || el.parentElement.tagName === 'BODY';
    $('del-angra').hidden = !p;
  }

  function andra(fn) {
    if (!vald || !vald.el) return;
    if (!vald.post) vald.post = nyPost(vald.el, vald.vag);
    fn(vald.post.op);
    tillampa(vald.post, vald.el);
    visaDel(); visaLista(); spara();
  }

  /** Lägger postens ändringar på elementet (stil och text; flytt bara en gång). */
  function tillampa(p, el) {
    var o = p.op, orig = p.orig || {fs: parseFloat(el.ownerDocument.defaultView.getComputedStyle(el).fontSize) || 16};
    if (o.text != null && el.textContent !== o.text) el.textContent = o.text;
    if (o.storlek && o.storlek !== 100) el.style.setProperty('font-size', (orig.fs * o.storlek / 100).toFixed(1) + 'px', 'important');
    else el.style.removeProperty('font-size');
    if (o.farg) el.style.setProperty('color', o.farg, 'important');
    if (o.bg) el.style.setProperty('background', o.bg, 'important');
    if (o.dolj) el.style.setProperty('display', 'none', 'important'); else if (el.style.display === 'none') el.style.removeProperty('display');
    el.__studioPost = p.id;
  }

  function angra(p) {
    var el = p.el;
    if (el && p.orig) {
      if (p.op.text != null) el.textContent = p.orig.text;
      if (p.orig.stil == null) el.removeAttribute('style'); else el.setAttribute('style', p.orig.stil);
      if (p.op.flytt && p.orig.par) { try { p.orig.par.insertBefore(el, p.orig.nasta && p.orig.nasta.parentNode === p.orig.par ? p.orig.nasta : null); } catch (e) {} }
      el.removeAttribute('data-studio-vald');
    }
    s.delar = s.delar.filter(function (d) { return d !== p; });
    if (vald && vald.post === p) vald.post = null;
  }

  // Panelens kontroller för vald del
  $('del-text').addEventListener('input', function () { var v = this.value; andra(function (o) { o.text = v; }); });
  $('del-storlek').addEventListener('input', function () { var v = +this.value; $('del-storlek-ut').textContent = v + ' %'; andra(function (o) { o.storlek = v; }); });
  $('del-farg').addEventListener('input', function () { var v = this.value; andra(function (o) { o.farg = v; }); });
  $('del-bg').addEventListener('input', function () { var v = this.value; andra(function (o) { o.bg = v; }); });
  $('del-dolj').addEventListener('click', function () { andra(function (o) { o.dolj = !o.dolj; }); });
  function flytta(steg) {
    var el = vald && vald.el; if (!el) return;
    var syskon = steg < 0 ? el.previousElementSibling : el.nextElementSibling;
    if (!syskon) { toast(steg < 0 ? 'Den ligger redan först.' : 'Den ligger redan sist.'); return; }
    andra(function (o) { o.flytt = (o.flytt || 0) + steg; o.granne = kortText(syskon).slice(0, 40) || syskon.tagName.toLowerCase(); });
    if (steg < 0) el.parentNode.insertBefore(el, syskon); else el.parentNode.insertBefore(syskon, el);
  }
  $('del-flytt-upp').addEventListener('click', function () { flytta(-1); });
  $('del-flytt-ner').addEventListener('click', function () { flytta(1); });
  $('del-upp').addEventListener('click', function () { if (vald && vald.el.parentElement) valj(vald.el.parentElement, vald.vag); });
  $('del-not').addEventListener('input', function () { var v = this.value; andra(function () {}); vald.post.not = v; spara(); visaLista(); });
  $('del-spara').addEventListener('click', function () {
    andra(function () {});
    toast('Tillagd i ändringarna.');
    if (vald && vald.el) vald.el.removeAttribute('data-studio-vald');
    vald = null; visaDel();
  });
  $('del-angra').addEventListener('click', function () { if (vald && vald.post) { angra(vald.post); visaDel(); visaLista(); spara(); } });

  // MARK: - Färgpanelen

  function fyllTema() {
    var sel = $('tema');
    sel.innerHTML = '';
    T.lista.forEach(function (t) { var o = document.createElement('option'); o.value = t.id; o.textContent = t.namn; sel.append(o); });
    sel.value = bas().id;
    visaTema();
  }
  function visaTema() {
    var t = provTema(), b = bas(), m = s.lage;
    document.querySelectorAll('.lage button').forEach(function (k) { k.setAttribute('aria-checked', String(k.dataset.lage === m)); });
    var f = $('farger'); f.innerHTML = '';
    var varning = [];
    T.nycklar.forEach(function (k) {
      var lab = document.createElement('label'), inp = document.createElement('input'), sp = document.createElement('span');
      lab.className = 'farg' + (s.farg[m][k] ? ' andrad' : '');
      inp.type = 'color'; inp.value = t[m][k].toLowerCase(); sp.textContent = FARGNAMN[k];
      inp.addEventListener('input', function () { s.farg[m][k] = inp.value; s.temaRord = true; lab.classList.add('andrad'); efterTema(); });
      lab.append(inp, sp); f.append(lab);
      if (s.farg[m][k] && utanforIdentitet(s.farg[m][k])) varning.push(FARGNAMN[k].toLowerCase());
    });
    $('radie').value = t.radie; $('radie-ut').textContent = t.radie + ' px';
    $('typsnitt').value = t.stil;
    $('tema-hjalp').textContent = (varning.length ? 'Obs: ' + varning.join(', ') + ' ligger i lila, rosa eller grönt, som O.R.T.I.:s identitet undviker. ' : '') +
      (s.vy === 'mobil' || s.vy === 'webb'
        ? 'Färgerna syns direkt i webben och mobilen.'
        : 'På TV:arna visas temats mörka färger i Kontrollrummet (bakgrund, rutor, text, linjer och accent).');
  }
  function efterTema() { dokument().forEach(function (d) { temaIRam(d.doc); }); visaLista(); spara(); }
  $('tema').addEventListener('change', function () { s.tema = this.value; s.farg = {dark: {}, light: {}}; s.radie = null; s.stil = null; s.temaRord = true; visaTema(); efterTema(); });
  document.querySelectorAll('.lage button').forEach(function (k) {
    k.addEventListener('click', function () { s.lage = k.dataset.lage; s.temaRord = true; visaTema(); efterTema(); });
  });
  $('radie').addEventListener('input', function () { s.radie = +this.value; s.temaRord = true; $('radie-ut').textContent = this.value + ' px'; efterTema(); });
  $('typsnitt').addEventListener('change', function () { s.stil = this.value; s.temaRord = true; efterTema(); });
  $('tema-noll').addEventListener('click', function () {
    s.farg = {dark: {}, light: {}}; s.radie = null; s.stil = null; s.temaRord = false;
    visaTema(); spara(); visaLista(); laddaRam();
  });
  PALETT.forEach(function (p) {
    var k = document.createElement('button'); k.type = 'button'; k.style.background = p[1]; k.title = p[0] + ' ' + p[1];
    k.setAttribute('aria-label', p[0] + ' ' + p[1]);
    k.addEventListener('click', function () { if (navigator.clipboard) navigator.clipboard.writeText(p[1]); toast(p[0] + ' ' + p[1] + ' kopierad.'); });
    $('palett').append(k);
  });

  // MARK: - Ändringslistan och prompten

  function temaAndringar() {
    if (!s.temaRord) return null;
    var b = bas(), t = provTema(), rader = [];
    ['dark', 'light'].forEach(function (m) {
      Object.keys(s.farg[m]).forEach(function (k) {
        if (s.farg[m][k].toLowerCase() !== b[m][k].toLowerCase()) rader.push((m === 'dark' ? 'Mörkt' : 'Ljust') + ' läge, ' + FARGNAMN[k].toLowerCase() + ' (' + k + '): ' + b[m][k] + ' → ' + s.farg[m][k].toUpperCase());
      });
    });
    if (s.radie != null && s.radie !== b.radie) rader.push('Hörnradie: ' + b.radie + ' → ' + s.radie + ' px');
    if (s.stil && s.stil !== b.stil) rader.push('Typsnitt: ' + STILNAMN[b.stil] + ' → ' + STILNAMN[s.stil]);
    return {bas: b, lage: s.lage, rader: rader, t: t};
  }

  function postText(p) {
    var o = p.op, d = [];
    if (o.text != null && o.text !== (p.orig ? p.orig.text : null) && o.text.trim() !== p.del.text) d.push('texten blir ”' + o.text.trim() + '”');
    if (o.storlek && o.storlek !== 100) d.push('textstorlek ' + o.storlek + ' %');
    if (o.farg) d.push('textfärg ' + o.farg.toUpperCase());
    if (o.bg) d.push('bakgrund ' + o.bg.toUpperCase());
    if (o.dolj) d.push('dold');
    if (o.flytt) d.push('flyttad ' + (o.flytt < 0 ? 'upp' : 'ner') + ' ' + Math.abs(o.flytt) + ' steg (förbi ”' + o.granne + '”)');
    return d;
  }

  function visaLista() {
    var ol = $('lista'); ol.innerHTML = '';
    var tm = temaAndringar(), n = 0;
    if (tm) {
      n++;
      var li = document.createElement('li');
      li.textContent = 'Färger: utgå från ' + tm.bas.namn + ', ' + (tm.lage === 'dark' ? 'mörkt' : 'ljust') + ' läge';
      var sm = document.createElement('small'); sm.textContent = tm.rader.length ? tm.rader.length + (tm.rader.length === 1 ? ' ändrat värde' : ' ändrade värden') : 'Byte av tema';
      li.append(sm, ta(function () { $('tema-noll').click(); }));
      ol.append(li);
    }
    s.delar.forEach(function (p) {
      var d = postText(p); if (!d.length && !p.not) return;
      n++;
      var li = document.createElement('li');
      li.textContent = VYER[p.vy].namn + ': ' + (p.del.text ? '”' + p.del.text.slice(0, 40) + '”' : p.del.namn);
      var sm = document.createElement('small'); sm.textContent = d.concat(p.not ? ['”' + p.not + '”'] : []).join(', ');
      li.append(sm, ta(function () { angra(p); visaDel(); visaLista(); spara(); }));
      ol.append(li);
    });
    $('antal').textContent = n;
    $('lista-tom').hidden = n > 0;
    $('skapa').disabled = n === 0 && !$('extra').value.trim();
  }
  function ta(fn) {
    var k = document.createElement('button'); k.type = 'button'; k.textContent = '×'; k.title = 'Ta bort'; k.setAttribute('aria-label', 'Ta bort ändringen');
    k.addEventListener('click', fn); return k;
  }

  function skapaPrompt() {
    var tm = temaAndringar(), rader = [];
    var grupper = s.var.length ? s.var : uniq([VYER[s.vy].grupp].concat(s.delar.map(function (p) { return VYER[p.vy].grupp; })));
    rader.push('Gör den här ändringen live i O.R.T.I. (repo MrOrtiiz/my-tv). Jag har provat den i O.R.T.I. Studio på grenen ' + GREN + '.');
    rader.push('');
    rader.push('Gäller: ' + grupper.map(function (g) { return GRUPPNAMN[g]; }).join(', ') + (s.var.length ? '.' : ' (där jag provade; fråga om det ska gälla fler).'));
    if (tm) {
      rader.push('');
      rader.push('Färger och form');
      rader.push('- Temat ' + tm.bas.namn + ' (id ' + tm.bas.id + ' i data/orti-teman.js), visat i ' + (tm.lage === 'dark' ? 'mörkt' : 'ljust') + ' läge' +
        (tm.rader.length ? '. Ändra:' : '. Byt till det temat.'));
      tm.rader.forEach(function (r) { rader.push('  - ' + r); });
      if (tm.rader.length) rader.push('- Ändra temat ' + tm.bas.namn + ' med de här värdena. Om du hellre gör ett nytt tema: fråga mig först.');
      if (grupper.indexOf('tv') >= 0 || grupper.indexOf('kontor') >= 0) rader.push('- På TV:arna ska temat användas som standard där jag valt det ovan (som Hemskärm → Färgtema).');
    }
    var delar = s.delar.filter(function (p) { return postText(p).length || p.not; });
    if (delar.length) {
      rader.push('');
      rader.push('Delar jag ändrade');
      delar.forEach(function (p, i) {
        var v = VYER[p.vy], d = postText(p);
        rader.push((i + 1) + '. ' + v.namn + ' (' + v.plats + ')' + (p.del.ruta ? ', rutan ' + p.del.ruta : '') +
          ': ' + (p.del.text ? 'delen med texten ”' + p.del.text + '”' : 'elementet ' + p.del.namn) + '.');
        if (d.length) rader.push('   Ändring: ' + d.join(', ') + '.');
        if (p.not) rader.push('   Med mina ord: ' + p.not.trim());
        rader.push('   Väljare i studion: ' + p.valjare);
      });
    }
    var extra = $('extra').value.trim();
    if (extra) { rader.push(''); rader.push('Mer från mig: ' + extra); }
    rader.push('');
    rader.push('Designregel (O.R.T.I. 2.0): allt ska se ut och kännas som en Apple-produkt. Följ Apples Human Interface Guidelines:' +
      ' systemtypsnittet (SF Pro), tydlig hierarki och mycket luft, mjuka material och avrundade hörn, systemets reglage och mönster' +
      ' (segmentreglage, grupperade listor, ark), lugna och meningsfulla rörelser, inga onödiga dekorationer. Färgerna är O.R.T.I.:s egna.');
    rader.push('');
    rader.push('Följ CLAUDE.md i repot: ändra bara i de mappar som gäller, bara ES5 i tv/, kontor/ och lg/, och använd O.R.T.I.:s identitet (docs/identitet.md).' +
      ' Väljarna och texterna är från studion och visar var ändringen ska göras; hitta rätt ställe i koden i stället för att skriva in väljaren rakt av.' +
      ' Kör testerna som berörs, lägg ändringen på main och webb, och säg när den syns på enheterna. Fråga om något är oklart.');
    return rader.join('\n');
  }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }

  $('skapa').addEventListener('click', function () {
    $('prompt').value = skapaPrompt();
    $('prompt-yta').hidden = false;
    $('prompt').scrollIntoView({block: 'nearest', behavior: 'smooth'});
  });
  $('kopiera').addEventListener('click', function () {
    var t = $('prompt');
    (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(function () { toast('Prompten är kopierad.'); }, function () {
      t.select(); document.execCommand('copy'); toast('Prompten är kopierad.');
    });
  });
  $('extra').value = s.extra || '';
  $('extra').addEventListener('input', function () { s.extra = this.value; spara(); visaLista(); });
  document.querySelectorAll('.var input').forEach(function (c) {
    c.checked = s.var.indexOf(c.value) >= 0;
    c.addEventListener('change', function () { s.var = Array.prototype.filter.call(document.querySelectorAll('.var input'), function (x) { return x.checked; }).map(function (x) { return x.value; }); spara(); });
  });
  $('rensa').addEventListener('click', function () {
    s.delar.slice().forEach(angra);
    s.farg = {dark: {}, light: {}}; s.radie = null; s.stil = null; s.temaRord = false; s.extra = ''; s.var = [];
    $('extra').value = ''; document.querySelectorAll('.var input').forEach(function (c) { c.checked = false; });
    $('prompt-yta').hidden = true; spara(); visaTema(); visaLista(); laddaRam(); toast('Allt är återställt.');
  });

  // MARK: - Flikar, vyer och scenen

  function visaFlik(n) {
    ['tema', 'del', 'lista'].forEach(function (k) {
      $('f-' + k).setAttribute('aria-selected', String(k === n));
      $('p-' + k).hidden = k !== n;
    });
  }
  ['tema', 'del', 'lista'].forEach(function (k) { $('f-' + k).addEventListener('click', function () { visaFlik(k); }); });

  Object.keys(VYER).forEach(function (id) {
    var k = document.createElement('button'); k.type = 'button'; k.textContent = VYER[id].namn; k.dataset.vy = id;
    k.addEventListener('click', function () { if (s.vy !== id) { s.vy = id; spara(); laddaRam(); } });
    $('vyer').append(k);
  });

  function skala() {
    var v = VYER[s.vy], sc = $('scen'), e = $('enhet');
    var bw = sc.clientWidth - 48, bh = sc.clientHeight - 80;
    var k = Math.min(bw / v.w, bh / v.h, 1);
    e.style.width = Math.round(v.w * k) + 'px'; e.style.height = Math.round(v.h * k) + 'px';
    ram.style.width = v.w + 'px'; ram.style.height = v.h + 'px'; ram.style.transform = 'scale(' + k + ')';
    e.classList.toggle('telefon', !!v.telefon);
  }
  window.addEventListener('resize', skala);

  function laddaRam() {
    var v = VYER[s.vy];
    document.querySelectorAll('#vyer button').forEach(function (k) { k.setAttribute('aria-pressed', String(k.dataset.vy === s.vy)); });
    satValjer(false);
    if (vald && vald.el) vald.el.removeAttribute('data-studio-vald');
    vald = null; visaDel();
    s.delar.forEach(function (p) { p.el = null; p.orig = null; });
    skala();
    $('scenrad').textContent = v.namn + ' visar den riktiga O.R.T.I. från grenen ' + GREN + '. Det du ändrar här syns bara i studion tills Claude har gjort det på riktigt.';
    ram.src = ROT + v.url + (v.url.indexOf('?') < 0 ? '?' : '&') + 'studio=1';
  }
  $('ladda').addEventListener('click', laddaRam);
  $('valj').addEventListener('click', function () { satValjer(!valjer); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && valjer) satValjer(false); });

  var toastT;
  function toast(t) { var el = $('toast'); el.textContent = t; el.classList.add('syns'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('syns'); }, 2200); }

  // Varje sekund: koppla nya inre ramar, lägg på temat och delarna igen om O.R.T.I. har ritat om dem.
  function vakt() {
    dokument().forEach(function (d) {
      koppla(d);
      if (s.temaRord) temaIRam(d.doc);
      else {   // utgå från temat som O.R.T.I. visar just nu
        var u = null; try { u = d.doc.defaultView.OrtiUtseende; } catch (e) {}
        var id = u && u.cfg && u.cfg().tema;
        if (id && T.finns(id) && id !== s.tema) { s.tema = id; $('tema').value = id; visaTema(); }
      }
    });
    s.delar.forEach(function (p) {
      if (p.vy !== s.vy) return;
      if (p.el && p.el.isConnected) { if (p.op.text != null || p.op.dolj || p.op.farg || p.op.bg || p.op.storlek) tillampa(p, p.el); return; }
      var doc = docPaVag(p.vag || []); if (!doc) return;
      var el = null; try { el = doc.querySelector(p.valjare); } catch (e) {}
      if (!el) return;
      var cs = doc.defaultView.getComputedStyle(el);
      p.el = el;
      p.orig = {text: el.textContent, stil: el.getAttribute('style'), par: el.parentNode, nasta: el.nextSibling, fs: parseFloat(cs.fontSize) || 16};
      if (p.op.flytt) {
        for (var i = 0; i < Math.abs(p.op.flytt); i++) {
          var sy = p.op.flytt < 0 ? el.previousElementSibling : el.nextElementSibling; if (!sy) break;
          if (p.op.flytt < 0) el.parentNode.insertBefore(el, sy); else el.parentNode.insertBefore(sy, el);
        }
      }
      tillampa(p, el);
    });
  }

  // MARK: - Start

  var sk = document.createElement('script');
  sk.src = ROT + 'data/orti-teman.js';
  sk.onload = function () {
    T = window.OrtiTeman;
    fyllTema(); visaLista(); laddaRam(); setInterval(vakt, 1000);
  };
  sk.onerror = function () { $('scenrad').textContent = 'Kunde inte hämta O.R.T.I.:s teman från grenen ' + GREN + '. Kolla nätet och ladda om sidan.'; };
  document.head.append(sk);
})();
