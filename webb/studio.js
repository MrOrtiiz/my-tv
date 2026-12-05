/*
 * O.R.T.I. Studio (studio/index.html): prova ändringar i den riktiga O.R.T.I. och få en färdig prompt till Claude.
 *
 * Ramen visar O.R.T.I. från grenen webb (samma adress som Yuris genväg) på samma värd, så studion når sidans innehåll.
 * Allt studion gör syns bara i ramen: inga anrop som sparar i O.R.T.I. (OrtiUtseende.set skulle spara och synka via
 * valvet, Prefs.set sparar på TV:n), inga nycklar i O.R.T.I.:s lagring. Där studion behöver ändra ett val i ramen (Barça-
 * läget, rutornas spalter på TV:n) byts läsfunktionen ut i minnet, aldrig det som sparas. Utkastet: studio.utkast.
 * Modern JavaScript går bra här (studion körs i en vanlig webbläsare, inte på TV:arna).
 */
(function () {
  'use strict';

  // MARK: - Adresser och vyer

  // Studion är webb/studio.html. Förhandsvisningen visar samma gren som adressen (…/my-tv/<gren>/webb/studio.html), via
  // grenens adress, så att pin.js i ramen hämtar den senaste commiten som vanligt. ?gren= visar en annan gren.
  var q = new URLSearchParams(location.search);
  var m = /^\/MrOrtiiz\/my-tv\/([^\/]+)\/webb\//i.exec(location.pathname);
  var GREN = (q.get('gren') || (m ? m[1] : 'webb')).replace(/[^\w.\-]/g, '');
  var ROT = m ? '/MrOrtiiz/my-tv/' + GREN + '/' : new URL('../', location.href).pathname;

  var VYER = {
    mobil: {namn: 'Mobilen', url: 'webb/mobil.html', w: 393, h: 852, telefon: true, grupp: 'webb',
      plats: 'mobilvyn: webb/mobil.html, mobil.css, mobil.js'},
    frame: {namn: 'The Frame', url: 'webb/ram.html?flik=hemma', w: 1920, h: 1080, grupp: 'tv', tv: true,
      plats: 'hemskärmen på TV:arna hemma: tv/'},
    jobbet: {namn: 'Jobbets TV', url: 'webb/ram.html?flik=jobbet', w: 1920, h: 1080, grupp: 'kontor', tv: true,
      plats: 'jobbets TV: kontor/ med android/kontor.js'},
    webb: {namn: 'Webben', url: 'webb/index.html', w: 1440, h: 900, grupp: 'webb',
      plats: 'My TV på datorn: webb/index.html'},
    connect: {namn: 'Connect', url: 'phone/index.html', w: 393, h: 852, telefon: true, grupp: 'phone',
      plats: 'O.R.T.I. Connect: phone/index.html, connect.css, connect.js'}
  };
  var GRUPPNAMN = {tv: 'TV:arna hemma (tv/)', webb: 'Webben och mobilen (webb/)', kontor: 'Jobbets TV (kontor/)', phone: 'O.R.T.I. Connect (phone/)'};
  var FARGNAMN = {bg: 'Bakgrund', panel: 'Rutor', text: 'Text', muted: 'Dämpad text', line: 'Linjer', accent: 'Accent', ink: 'Text på accent'};
  var STILNAMN = {sans: 'Inter', system: 'systemets (SF Pro)', mono: 'teknisk (jämnbred)', serif: 'rubriker i serif'};
  var PALETT = [['Midnight Black', '#02060D'], ['Deep Cosmic Navy', '#0C2033'], ['Steel Blue', '#487C9C'],
    ['Ice Blue', '#C4E4F2'], ['Champagne Gold', '#D9A441'], ['Warm Luminous White', '#FFF1CF']];
  var MATT = [['bredd', 'Bredd', 'width'], ['hojd', 'Höjd', 'height'], ['marg', 'Avstånd runt', 'margin'],
    ['pad', 'Avstånd inuti', 'padding'], ['horn', 'Hörn', 'border-radius']];
  var SAVERS = [['tv-karna', 'O.R.T.I. – Kärnan'], ['tv-barca', 'O.R.T.I. – Barça'], ['karna', 'Levande kärna'],
    ['horisont', 'Lugn horisont'], ['match', 'Matchkväll'], ['instrument', 'Instrument']];
  var INTRONAMN = {original: 'Originalet (videon)', karnan: 'Kärnan vaknar', glas: 'Glas och ljus', fart: 'Full fart'};
  var NARNAMN = {kall: 'varje gång O.R.T.I. startar', forsta: 'bara första gången', aldrig: 'aldrig'};
  var TVRUTOR = [['kalender', 'kalender', 'Kalendern'], ['trafik', 'trafik', 'Trafiken'], ['barca', 'barca', 'Barça-rutan'], ['vader', 'wxtop', 'Vädret']];
  var SIDNAMN = {left: 'Vänster', auto: 'Auto', right: 'Höger'};
  var VYGRUPP = {'v-hem': 'Hem', 'v-jobb': 'Jobbet', 'v-nöje': 'Nöje', 'v-noje': 'Nöje', 'v-mer': 'Mer', 'v-bil': 'Garage', 'v-garage': 'Garage'};

  var $ = function (id) { return document.getElementById(id); };
  var T = null;
  // Tillbaka: till My TV på grenens adress (den som inte ändras); mobilvyn på telefoner, som index.html gör
  if ($('tillbaka')) $('tillbaka').href = (window.WEBB_home || String)(/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'mobil.html' : 'index.html');   // OrtiTeman, laddas från samma gren

  // MARK: - Utkastet (sparas i webbläsaren, bara studions egen nyckel)

  var KEY = 'studio.utkast';
  var s = {vy: 'mobil', tema: null, lage: 'dark', farg: {dark: {}, light: {}}, radie: null, stil: null, temaRord: false,
    barcaAv: false, delar: [], rutor: {}, vila: null, var: [], extra: ''};
  try { Object.assign(s, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  if (q.get('vy') && VYER[q.get('vy')]) s.vy = q.get('vy');
  if (!VYER[s.vy]) s.vy = 'mobil';
  s.rutor = s.rutor || {};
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

  var STIL = {
    sans: {f: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'},
    system: {f: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif'},
    mono: {f: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace'},
    serif: {f: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif', r: 'Georgia, "Times New Roman", serif'}
  };
  Object.keys(STIL).forEach(function (k) { STIL[k].r = STIL[k].r || STIL[k].f; });
  function bas() { return T.hamta(s.tema || T.standard); }
  function provTema() {
    var b = bas(), t = Object.assign({}, b, {dark: Object.assign({}, b.dark, s.farg.dark), light: Object.assign({}, b.light, s.farg.light)});
    if (s.radie != null) t.radie = s.radie;
    if (s.stil) { t.stil = s.stil; t.typsnitt = STIL[s.stil].f; t.rubrik = STIL[s.stil].r; }
    return t;
  }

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
      h.setAttribute('data-design', 'ny');
      h.setAttribute('data-lage', s.lage);
      h.style.colorScheme = s.lage;
      try { if (w.MobilHud && w.MobilHud.setPalette) w.MobilHud.setPalette(hudPal(t)); } catch (e) {}
    } else {
      // TV-sidorna och Connect: som utseende.js ram() – Kontrollrummets variabler ur temats mörka palett
      var st = doc.getElementById('studio-tema');
      if (!st) { st = doc.createElement('style'); st.id = 'studio-tema'; (doc.head || h).appendChild(st); }
      var d = t.dark;
      st.textContent = ':root{--acc:' + trip(mix(d.muted, d.text, 0.35)) + ';--acc2:' + trip(d.text) + ';--dimc:' + trip(d.line) +
        ';--amber:' + trip(d.accent) + ';--bg0:' + d.bg + ';--bg1:' + hex(mix(d.bg, d.panel, 0.5)) + ';--bg2:' + d.panel + '}';
    }
  }

  /** Barça-läget på matchdag av, bara i ramen: webben får matchdag(false), TV:n läser Barça-läget som avstängt. */
  function barcaIRam(doc) {
    var w = doc.defaultView; if (!w) return;
    try {
      if (w.OrtiUtseende && w.OrtiUtseende.matchdag) w.OrtiUtseende.matchdag(!s.barcaAv && !!w.__studioMatch);
      if (w.Prefs && w.Prefs.o3 && !w.Prefs.__studioO3) {
        var o3 = w.Prefs.o3;
        w.Prefs.o3 = function (k, d) { if (k === 'barca.auto' && s.barcaAv) return false; return o3.apply(this, arguments); };
        w.Prefs.__studioO3 = true;
      }
      if (w.Holo4 && w.Holo4.refresh && w.__studioBarca !== s.barcaAv) { w.__studioBarca = s.barcaAv; w.Holo4.refresh(); }
    } catch (e) {}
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
    dokument().forEach(function (d) { if (d.vag.join('.') === (vag || []).join('.')) hit = d.doc; });
    return hit;
  }
  function fonsterMed(namn) {
    var hit = null;
    dokument().forEach(function (d) { try { if (!hit && d.doc.defaultView[namn]) hit = d.doc.defaultView; } catch (e) {} });
    return hit;
  }

  // MARK: - Välja en del

  var valjer = false, vald = null;
  var MARK = '[data-studio-hov]{outline:2px solid #D9A441 !important;outline-offset:-2px !important;cursor:crosshair !important}' +
    '[data-studio-vald]{outline:2px dashed #FFF1CF !important;outline-offset:-2px !important}' +
    '[data-studio-ny]{outline:2px dashed #D9A441 !important;outline-offset:-2px !important}';

  function koppla(d) {
    var doc = d.doc;
    if (doc.__studio) return;
    doc.__studio = true;
    var st = doc.createElement('style'); st.id = 'studio-mark'; st.textContent = MARK; (doc.head || doc.documentElement).appendChild(st);
    var stopp = function (e) { if (!valjer) return; e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
    ['pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'touchend', 'dblclick'].forEach(function (n) { doc.addEventListener(n, stopp, true); });
    doc.addEventListener('mouseover', function (e) { if (valjer && e.target.setAttribute) e.target.setAttribute('data-studio-hov', ''); }, true);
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
        var lika = Array.prototype.filter.call(par.children, function (c) { return c.tagName === el.tagName && !c.hasAttribute('data-studio-ny'); });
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
    var namn = (el.tagName || '').toLowerCase() + (el.classList && el.classList.length ? '.' + Array.prototype.slice.call(el.classList, 0, 2).join('.') : '');
    return {namn: namn, text: kortText(el), ruta: ruta ? ruta.getAttribute('data-ruta') : ''};
  }

  function postFor(el) { return s.delar.find(function (d) { return d.el === el; }); }
  function origFor(el) {
    var cs = el.ownerDocument.defaultView.getComputedStyle(el);
    return {text: el.textContent, stil: el.getAttribute('style'), par: el.parentNode, nasta: el.nextSibling, fs: parseFloat(cs.fontSize) || 16};
  }
  function nyPost(el, vag) {
    var p = {id: Date.now() + '' + Math.random().toString(16).slice(2, 6), vy: s.vy, vag: vag, valjare: valjare(el), del: beskriv(el),
      op: {}, not: '', el: el, orig: origFor(el)};
    s.delar.push(p);
    return p;
  }

  function valj(el, vag) {
    if (vald && vald.el) vald.el.removeAttribute('data-studio-vald');
    vald = {el: el, vag: vag, post: postFor(el)};
    el.setAttribute('data-studio-vald', '');
    visaFlik('del');
    visaDel();
  }

  function visaDel() {
    var el = vald && vald.el, ok = !!(el && el.isConnected);
    $('del-tom').hidden = ok; $('del').hidden = !ok;
    if (!ok) return;
    var p = vald.post, o = p ? p.op : {}, b = p && p.op.ny ? {text: o.text || NYTT[o.ny.typ], namn: 'ny ' + o.ny.typ, ruta: ''} : beskriv(el);
    var cs = el.ownerDocument.defaultView.getComputedStyle(el);
    $('del-namn').textContent = b.text ? '”' + b.text + '”' : b.namn;
    var sm = document.createElement('small');
    sm.textContent = p && o.ny ? 'Ny ' + o.ny.typ + ', bara i studion tills Claude har byggt den' : (b.ruta ? 'I rutan ' + b.ruta + ' · ' : '') + b.namn;
    $('del-namn').append(sm);
    $('del-text-falt').hidden = !(el.children.length === 0 || o.text != null || o.ny);
    $('del-text').value = o.text != null ? o.text : (o.ny ? NYTT[o.ny.typ] : (el.textContent || '').trim());
    var pct = o.storlek || 100;
    $('del-storlek').value = pct; $('del-storlek-ut').textContent = pct + ' %';
    $('del-farg').value = o.farg || tillHex(cs.color) || '#c4e4f2';
    $('del-bg').value = o.bg || tillHex(cs.backgroundColor) || '#02060d';
    $('del-dolj').textContent = o.dolj ? 'Visa igen' : 'Dölj';
    $('del-not').value = p ? p.not : '';
    $('del-upp').hidden = !el.parentElement || el.parentElement.tagName === 'BODY';
    $('del-angra').hidden = !p;
    MATT.forEach(function (m) {
      var inp = $('matt-' + m[0]);
      inp.placeholder = Math.round(parseFloat(cs.getPropertyValue(m[2] === 'margin' ? 'margin-top' : m[2] === 'padding' ? 'padding-top' : m[2] === 'border-radius' ? 'border-top-left-radius' : m[2])) || 0);
      inp.value = o[m[0]] != null ? o[m[0]] : '';
    });
    var mal = ikonMal(el);
    document.querySelectorAll('#ikoner button').forEach(function (k) { k.setAttribute('aria-selected', String(o.ikon === k.dataset.ikon)); k.disabled = !mal; });
    $('ikon-hjalp').textContent = mal ? 'Tryck på en ikon för att prova den här.' :
      'Den här delen har ingen ikon. Välj en ikon eller en knapp med ikon, så kan du byta den. Ikonerna är ritade i samma stil som Apples SF Symbols.';
  }

  function andra(fn) {
    if (!vald || !vald.el) return;
    if (!vald.post) vald.post = nyPost(vald.el, vald.vag);
    fn(vald.post.op);
    tillampa(vald.post, vald.el);
    visaDel(); visaLista(); spara();
  }

  // MARK: - Ikoner

  function ikonMal(el) {
    if (!el || !el.closest) return null;
    var t = el.closest('svg');
    if (t) { while (t.ownerSVGElement) t = t.ownerSVGElement; return t; }
    if (el.tagName === 'IMG') return el;
    return el.querySelector && el.querySelector('svg, img');
  }
  function ikonInre(namn) {
    var ik = (window.StudioIkoner || []).find(function (i) { return i[0] === namn; });
    if (!ik) return '';
    return ik[2].map(function (b) {
      var fylld = b.indexOf('f:') === 0;
      return '<path d="' + (fylld ? b.slice(2) : b) + '" style="fill:' + (fylld ? 'currentColor' : 'none') + ' !important;stroke:' +
        (fylld ? 'none' : 'currentColor') + ' !important;stroke-width:1.8px !important;stroke-linecap:round;stroke-linejoin:round"/>';
    }).join('');
  }
  function ikonPa(p, el) {
    var mal = ikonMal(el); if (!mal) return;
    if (!p.orig) p.orig = origFor(el);
    if (!p.orig.ikon) p.orig.ikon = {el: mal, html: mal.tagName === 'IMG' ? null : mal.innerHTML, vb: mal.getAttribute('viewBox'), stil: mal.getAttribute('style')};
    if (mal.tagName === 'IMG') {
      var sp = mal.nextSibling && mal.nextSibling.getAttribute && mal.nextSibling.hasAttribute('data-studio-ikonbild') ? mal.nextSibling : null;
      var r = mal.getBoundingClientRect();
      if (!sp) { sp = mal.ownerDocument.createElement('span'); sp.setAttribute('data-studio-ikonbild', ''); mal.parentNode.insertBefore(sp, mal.nextSibling); }
      sp.style.cssText = 'display:inline-block;width:' + (r.width || 24) + 'px;height:' + (r.height || 24) + 'px;color:inherit';
      sp.innerHTML = '<svg viewBox="0 0 24 24" width="100%" height="100%">' + ikonInre(p.op.ikon) + '</svg>';
      mal.style.setProperty('display', 'none', 'important');
    } else if (mal.getAttribute('data-studio-ikon') !== p.op.ikon) {
      mal.setAttribute('viewBox', '0 0 24 24');
      mal.innerHTML = ikonInre(p.op.ikon);
      mal.setAttribute('data-studio-ikon', p.op.ikon);
    }
  }
  function ikonAv(p) {
    var o = p.orig && p.orig.ikon; if (!o) return;
    if (o.el.tagName === 'IMG') {
      o.el.style.removeProperty('display');
      var sp = o.el.nextSibling; if (sp && sp.hasAttribute && sp.hasAttribute('data-studio-ikonbild')) sp.remove();
    } else {
      o.el.innerHTML = o.html;
      if (o.vb == null) o.el.removeAttribute('viewBox'); else o.el.setAttribute('viewBox', o.vb);
      o.el.removeAttribute('data-studio-ikon');
    }
  }
  (window.StudioIkoner || []).forEach(function (ik) {
    var k = document.createElement('button'); k.type = 'button'; k.dataset.ikon = ik[0]; k.title = ik[1] + ' (' + ik[0] + ')';
    k.setAttribute('aria-label', ik[1]); k.setAttribute('role', 'option');
    k.innerHTML = window.StudioIkonSvg(ik[0], 20);
    k.addEventListener('click', function () { andra(function (o) { o.ikon = o.ikon === ik[0] ? null : ik[0]; }); if (!vald.post.op.ikon) ikonAv(vald.post); });
    $('ikoner').append(k);
  });

  // MARK: - Nya rutor och knappar

  var NYTT = {ruta: 'Ny ruta', knapp: 'Ny knapp'};
  function nyBas(el, typ) {
    if (typ === 'ruta') return el.closest('[data-ruta]') || el.closest('section, .panel, .hp, .card') || el;
    return el.closest('button, a, [role="button"]') || el;
  }
  /** Bygger platshållaren efter ankaret: rutans eller knappens form, med en etikett. */
  function byggNy(bas, typ) {
    var doc = bas.ownerDocument, ny;
    if (typ === 'ruta') {
      ny = bas.cloneNode(false);
      ny.removeAttribute('id'); ny.removeAttribute('data-ruta');
      var et = doc.createElement('div');
      et.setAttribute('data-studio-etikett', '');
      et.style.cssText = 'display:flex;align-items:center;justify-content:center;min-height:110px;padding:16px;font-weight:600;opacity:.9';
      ny.append(et);
    } else {
      ny = bas.cloneNode(true);
      ny.removeAttribute('id');
      ny.querySelectorAll('[id]').forEach(function (n) { n.removeAttribute('id'); });
      var walker = doc.createTreeWalker(ny, NodeFilter.SHOW_TEXT), langst = null, n;
      while ((n = walker.nextNode())) if (n.nodeValue.trim() && (!langst || n.nodeValue.trim().length > langst.nodeValue.trim().length)) langst = n;
      var sp = doc.createElement('span'); sp.setAttribute('data-studio-etikett', '');
      if (langst) langst.parentNode.replaceChild(sp, langst); else ny.append(sp);
      ny.removeAttribute('href'); ny.removeAttribute('onclick');
    }
    ny.setAttribute('data-studio-ny', typ);
    bas.parentNode.insertBefore(ny, bas.nextSibling);
    return ny;
  }
  function laggTillNy(typ) {
    if (!vald || !vald.el) return;
    var b = nyBas(vald.el, typ), ny = byggNy(b, typ);
    var p = {id: Date.now() + '' + Math.random().toString(16).slice(2, 6), vy: s.vy, vag: vald.vag, valjare: '', ankare: valjare(b),
      ankareDel: beskriv(b), del: {namn: 'ny ' + typ, text: '', ruta: ''}, op: {ny: {typ: typ}, text: NYTT[typ]}, not: '', el: ny, orig: origFor(ny)};
    s.delar.push(p);
    tillampa(p, ny);
    vald.el.removeAttribute('data-studio-vald');
    vald = {el: ny, vag: vald.vag, post: p};
    ny.setAttribute('data-studio-vald', '');
    try { ny.scrollIntoView({block: 'nearest', behavior: 'smooth'}); } catch (e) {}
    visaDel(); visaLista(); spara();
    toast(NYTT[typ] + ' tillagd. Ge den ett namn och beskriv vad den ska visa.');
  }
  $('ny-ruta').addEventListener('click', function () { laggTillNy('ruta'); });
  $('ny-knapp').addEventListener('click', function () { laggTillNy('knapp'); });

  /** Lägger postens ändringar på elementet (stil, text, ikon; flytt bara en gång). */
  function tillampa(p, el) {
    var o = p.op, orig = p.orig || origFor(el);
    if (o.ny) {
      var et = el.querySelector('[data-studio-etikett]') || el;
      var txt = o.text != null && o.text.trim() ? o.text : NYTT[o.ny.typ];
      if (et.textContent !== txt) et.textContent = txt;
    } else if (o.text != null && el.textContent !== o.text) el.textContent = o.text;
    if (o.storlek && o.storlek !== 100) el.style.setProperty('font-size', (orig.fs * o.storlek / 100).toFixed(1) + 'px', 'important');
    else el.style.removeProperty('font-size');
    if (o.farg) el.style.setProperty('color', o.farg, 'important');
    if (o.bg) el.style.setProperty('background', o.bg, 'important');
    MATT.forEach(function (m) {
      if (o[m[0]] != null && o[m[0]] !== '') el.style.setProperty(m[2], o[m[0]] + 'px', 'important');
      else if (el.style.getPropertyPriority(m[2]) === 'important') el.style.removeProperty(m[2]);
    });
    if (o.dolj) el.style.setProperty('display', 'none', 'important'); else if (el.style.display === 'none') el.style.removeProperty('display');
    if (o.ikon) ikonPa(p, el);
  }

  function angra(p) {
    var el = p.el;
    if (p.op.ikon) ikonAv(p);
    if (el && p.op.ny) el.remove();
    else if (el && p.orig) {
      if (p.op.text != null) el.textContent = p.orig.text;
      if (p.orig.stil == null) el.removeAttribute('style'); else el.setAttribute('style', p.orig.stil);
      if (p.op.flytt && p.orig.par) { try { p.orig.par.insertBefore(el, p.orig.nasta && p.orig.nasta.parentNode === p.orig.par ? p.orig.nasta : null); } catch (e) {} }
    }
    if (el) el.removeAttribute('data-studio-vald');
    s.delar = s.delar.filter(function (d) { return d !== p; });
    if (vald && vald.post === p) { vald = p.op.ny ? null : Object.assign(vald, {post: null}); }
  }

  // Panelens kontroller för vald del
  MATT.forEach(function (m) {
    var lab = document.createElement('label'); lab.className = 'rad-val';
    var sp = document.createElement('span'); sp.textContent = m[1];
    var inp = document.createElement('input'); inp.type = 'number'; inp.min = '0'; inp.max = '2000'; inp.step = '1'; inp.id = 'matt-' + m[0]; inp.className = 'tal';
    var px = document.createElement('i'); px.textContent = 'px';
    inp.addEventListener('input', function () { var v = inp.value === '' ? null : Math.max(0, +inp.value); andra(function (o) { o[m[0]] = v; }); });
    lab.append(sp, inp, px); $('matt').append(lab);
  });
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

  // MARK: - Rutor: ordna och dölj hela rutor

  /** Rutorna i den här vyn. Webben: [data-ruta] per grupp (Hem, Jobbet …). TV:n: Rutor-modulens fyra rutor. */
  function rutorNu() {
    var v = VYER[s.vy], ut = {typ: v.tv ? 'tv' : 'webb', grupper: []};
    dokument().forEach(function (d) {
      var w = d.doc.defaultView;
      if (v.tv) {
        if (!w || !w.Rutor) return;
        var g = {id: 'tv', namn: 'Rutorna på skärmen', rutor: []};
        TVRUTOR.forEach(function (r) { if (d.doc.getElementById(r[1])) g.rutor.push({id: r[0], namn: r[2]}); });
        if (g.rutor.length) { g.doc = d.doc; ut.grupper.push(g); }
        return;
      }
      var per = new Map();
      d.doc.querySelectorAll('[data-ruta]').forEach(function (el) {
        var par = el.parentElement; if (!par) return;
        if (!per.has(par)) per.set(par, []);
        per.get(par).push(el);
      });
      per.forEach(function (els, par) {
        var vy = par.closest('[id^="v-"]'), gid = (vy ? vy.id : par.id || 'rutor') + '|' + d.vag.join('.');
        ut.grupper.push({id: gid, namn: vy ? (VYGRUPP[vy.id] || vy.id.slice(2)) : 'Rutor', par: par, doc: d.doc,
          rutor: els.map(function (el) {
            return {id: el.getAttribute('data-ruta'), namn: rutNamn(el), el: el};
          })});
      });
    });
    return ut;
  }
  /** Rutans rubrik utan siffror och tillägg ("Vecka 49 78 %" → "Vecka"): första textbiten i rubriken. */
  function rutNamn(el) {
    var h = el.querySelector('.hn, h2, h3'), id = el.getAttribute('data-ruta');
    if (h) {
      var w = el.ownerDocument.createTreeWalker(h, NodeFilter.SHOW_TEXT), n;
      while ((n = w.nextNode())) { var t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (t) return t.replace(/\s*[\d:%·.\-]+.*$/, '') || t; }
    }
    return id.charAt(0) + id.slice(1).toLowerCase();
  }
  function rutState() {
    var r = s.rutor[s.vy];
    if (!r) r = s.rutor[s.vy] = {order: {}, orig: {}, hide: {}, side: {}};
    return r;
  }
  /** Lägger studions ordning och dolda rutor på ramen. */
  function rutorIRam() {
    var r = s.rutor[s.vy]; if (!r) return;
    var nu = rutorNu();
    nu.grupper.forEach(function (g) {
      if (nu.typ === 'tv') {
        var w = g.doc.defaultView;
        if (!Object.keys(r.side).length) return;
        try {
          if (w.Prefs && w.Prefs.rutor && !w.Prefs.__studioRutor) {
            var orig = w.Prefs.rutor;
            w.Prefs.rutor = function () {
              var x = s.rutor[s.vy]; if (!x || !Object.keys(x.side).length) return orig.apply(this, arguments);
              var o = orig.apply(this, arguments) || {};
              return {side: Object.assign({}, o.side || {}, x.side), order: x.order.tv && x.order.tv.length ? x.order.tv : o.order || []};
            };
            w.Prefs.__studioRutor = true;
          }
          var nyckel = JSON.stringify([r.side, r.order.tv]);
          if (w.__studioRutorNyckel !== nyckel) { w.__studioRutorNyckel = nyckel; w.Rutor.apply(); }
        } catch (e) {}
        return;
      }
      var ord = r.order[g.id];
      g.rutor.forEach(function (x) {
        if (r.hide[g.id + ':' + x.id]) x.el.style.setProperty('display', 'none', 'important');
        else if (x.el.style.getPropertyPriority('display') === 'important' && x.el.style.display === 'none') x.el.style.removeProperty('display');
      });
      if (!ord) return;
      var nuOrd = g.rutor.map(function (x) { return x.id; });
      if (nuOrd.join() === ord.filter(function (id) { return nuOrd.indexOf(id) >= 0; }).join()) return;
      var byId = {}; g.rutor.forEach(function (x) { byId[x.id] = x.el; });
      var sista = g.rutor[g.rutor.length - 1].el, ankare = sista.nextSibling;
      ord.concat(nuOrd.filter(function (id) { return ord.indexOf(id) < 0; })).forEach(function (id) {
        if (byId[id]) g.par.insertBefore(byId[id], ankare);
      });
    });
  }
  function visaRutor() {
    var nu = rutorNu(), r = rutState(), box = $('rutor');
    box.innerHTML = '';
    $('rutor-hjalp').textContent = nu.typ === 'tv'
      ? 'Välj vilken spalt varje ruta står i på TV:n och i vilken ordning. Auto betyder där utseendet lägger den.'
      : 'Flytta och dölj hela rutor. Rutorna högst upp i mobilen, med kärnan och knapparna, står alltid kvar överst.';
    if (!nu.grupper.length) {
      var p = document.createElement('p'); p.className = 'tom';
      p.textContent = s.vy === 'connect' ? 'Connect har inga rutor att ordna. Använd Välj en del för att flytta saker där.' :
        'Inga rutor hittades i den här vyn än. Vänta tills O.R.T.I. har laddat, eller öppna en annan flik i förhandsvisningen.';
      box.append(p); return;
    }
    nu.grupper.forEach(function (g) {
      if (!r.orig[g.id]) r.orig[g.id] = g.rutor.map(function (x) { return x.id; });
      var namn = {}; r.namn = r.namn || {};
      g.rutor.forEach(function (x) { namn[x.id] = x.namn; r.namn[x.id] = x.namn; });
      var ord = (r.order[g.id] || g.rutor.map(function (x) { return x.id; })).filter(function (id) { return namn[id]; });
      g.rutor.forEach(function (x) { if (ord.indexOf(x.id) < 0) ord.push(x.id); });
      var rub = document.createElement('p'); rub.className = 'rubrik'; rub.textContent = g.namn;
      var lista = document.createElement('div'); lista.className = 'grupp';
      ord.forEach(function (id, i) {
        var rad = document.createElement('div'); rad.className = 'rad-val ruta';
        var dold = !!r.hide[g.id + ':' + id];
        var sp = document.createElement('span'); sp.textContent = namn[id]; if (dold) sp.className = 'dold';
        var upp = pil('Flytta upp', 'M6 14l6-6 6 6', i === 0, function () { flyttaRuta(g.id, ord, i, -1); });
        var ner = pil('Flytta ner', 'M6 10l6 6 6-6', i === ord.length - 1, function () { flyttaRuta(g.id, ord, i, 1); });
        rad.append(sp, upp, ner);
        if (nu.typ === 'tv') {
          var seg = document.createElement('div'); seg.className = 'seg liten';
          ['left', 'auto', 'right'].forEach(function (sd) {
            var k = document.createElement('button'); k.type = 'button'; k.textContent = SIDNAMN[sd].charAt(0);
            k.title = SIDNAMN[sd]; k.setAttribute('aria-label', namn[id] + ': ' + SIDNAMN[sd]);
            k.setAttribute('aria-pressed', String((r.side[id] || 'auto') === sd));
            k.addEventListener('click', function () {
              var fore = r.side[id] || 'auto';
              if (sd === 'auto') delete r.side[id]; else r.side[id] = sd;
              spara(); visaLista(); visaRutor();
              if (fore !== 'auto' && sd === 'auto') laddaRam(); else rutorIRam();
            });
            seg.append(k);
          });
          rad.append(seg);
        } else {
          var bry = document.createElement('input'); bry.type = 'checkbox'; bry.className = 'brytare'; bry.checked = !dold;
          bry.setAttribute('aria-label', 'Visa ' + namn[id]);
          bry.addEventListener('change', function () {
            if (bry.checked) delete r.hide[g.id + ':' + id]; else r.hide[g.id + ':' + id] = true;
            spara(); visaLista(); rutorIRam(); visaRutor();
          });
          rad.append(bry);
        }
        lista.append(rad);
      });
      box.append(rub, lista);
    });
  }
  function pil(namn, d, av, fn) {
    var k = document.createElement('button'); k.type = 'button'; k.className = 'pil'; k.disabled = av; k.setAttribute('aria-label', namn); k.title = namn;
    k.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
    k.addEventListener('click', fn);
    return k;
  }
  function flyttaRuta(gid, ord, i, steg) {
    var r = rutState(), ny = ord.slice(), j = i + steg;
    var x = ny[i]; ny[i] = ny[j]; ny[j] = x;
    r.order[gid] = ny;
    spara(); rutorIRam(); visaRutor(); visaLista();
  }
  $('rutor-noll').addEventListener('click', function () { delete s.rutor[s.vy]; spara(); visaLista(); laddaRam(); });

  function rutorAndringar() {
    var ut = [];
    Object.keys(s.rutor).forEach(function (vy) {
      var r = s.rutor[vy], v = VYER[vy], rader = [];
      if (!r || !v) return;
      var nm = function (id) { var n = r.namn && r.namn[id]; return n && n.toUpperCase() !== id ? n + ' (' + id + ')' : (n || id); };
      Object.keys(r.order).forEach(function (gid) {
        var o = r.orig[gid] || [], n = r.order[gid];
        if (gid === 'tv') return;
        if (n.join() !== o.join()) rader.push((gid.split('|')[0].replace(/^v-/, '') || 'rutor') + ': ordningen blir ' + n.map(nm).join(', ') + ' (i dag ' + o.map(nm).join(', ') + ')');
      });
      var dolda = Object.keys(r.hide).map(function (k) { var x = k.split(':'); return nm(x[1]) + ' i ' + x[0].split('|')[0].replace(/^v-/, ''); });
      if (dolda.length) rader.push('dölj ' + dolda.join(', '));
      var sid = Object.keys(r.side).map(function (k) { return nm(k) + ' → ' + SIDNAMN[r.side[k]].toLowerCase() + ' spalt'; });
      if (sid.length) rader.push('rutornas spalt: ' + sid.join(', '));
      if (r.order.tv && r.order.tv.join() !== (r.orig.tv || []).join()) rader.push('rutornas ordning: ' + r.order.tv.map(nm).join(', '));
      if (rader.length) ut.push({vy: vy, rader: rader});
    });
    return ut;
  }

  // MARK: - Vila: skärmsläckare och intro

  SAVERS.forEach(function (x) { var o = document.createElement('option'); o.value = x[0]; o.textContent = x[1]; $('saver').append(o); });
  function vilaNu() {
    if (s.vila) return s.vila;
    var w = fonsterMed('OrtiUtseende'), c = w ? w.OrtiUtseende.cfg() : null;
    return {saver: c && c.saver && c.saver.val || 'tv-karna', min: c && c.saver && c.saver.min || 5,
      intro: c && c.intro && c.intro.val || 'original', nar: c && c.intro && c.intro.nar || 'kall', med: false};
  }
  function visaVila() {
    var v = vilaNu();
    $('saver').value = v.saver; $('saver-min').value = v.min; $('saver-min-ut').textContent = v.min + ' min';
    $('intro').value = v.intro; $('intro-nar').value = v.nar; $('vila-med').checked = !!v.med;
    var harVila = !!fonsterMed('OrtiVila');
    $('saver-visa').disabled = !harVila; $('intro-visa').disabled = !harVila && !fonsterMed('OrtiIntro');
    $('vila-hjalp').textContent = harVila ? 'Skärmsläckaren stängs när du klickar i förhandsvisningen.' :
      'Byt till Mobilen eller Webben för att se skärmsläckarna och introna. TV:arna har samma val under Hemskärm.';
  }
  function vilaAndra(k, v) { var x = Object.assign({}, vilaNu()); x[k] = v; s.vila = x; spara(); visaLista(); }
  $('saver').addEventListener('change', function () { vilaAndra('saver', this.value); vilaAndra('med', true); $('vila-med').checked = true; });
  $('saver-min').addEventListener('input', function () { $('saver-min-ut').textContent = this.value + ' min'; vilaAndra('min', +this.value); vilaAndra('med', true); $('vila-med').checked = true; });
  $('intro').addEventListener('change', function () { vilaAndra('intro', this.value); vilaAndra('med', true); $('vila-med').checked = true; });
  $('intro-nar').addEventListener('change', function () { vilaAndra('nar', this.value); vilaAndra('med', true); $('vila-med').checked = true; });
  $('vila-med').addEventListener('change', function () { vilaAndra('med', this.checked); });
  /**
   * vila.js visar inget i en ram (framed(): window.frameElement). Under själva anropet låter studion ramen se ut som ett
   * eget fönster, sedan tas det bort igen. Inget sparas.
   */
  function somFonster(w, fn) {
    var ok = false;
    try { Object.defineProperty(w, 'frameElement', {configurable: true, get: function () { return null; }}); ok = true; } catch (e) {}
    try { return fn(); } finally { if (ok) { try { delete w.frameElement; } catch (e) {} } }
  }
  $('saver-visa').addEventListener('click', function () {
    var w = fonsterMed('OrtiVila'); if (!w) return;
    var r = false;
    try { r = somFonster(w, function () { return w.OrtiVila.saver($('saver').value, {forhand: true}); }); } catch (e) {}
    if (!r) toast('Skärmsläckaren gick inte att visa här.');
  });
  $('intro-visa').addEventListener('click', function () {
    var val = $('intro').value, w = fonsterMed('OrtiVila'), wi = fonsterMed('OrtiIntro'), r = false;
    try {
      if (val === 'original' && wi && wi.OrtiIntro.again) r = somFonster(wi, function () { wi.OrtiIntro.again(); return true; });
      else if (w) r = somFonster(w, function () { return w.OrtiVila.intro(val, {forhand: true}); });
    } catch (e) {}
    if (r === false) toast('Introt gick inte att spela. Om rörelser är avstängda på enheten hoppar O.R.T.I. över introt.');
  });

  // MARK: - Färgpanelen

  function fyllTema() {
    var sel = $('tema');
    sel.innerHTML = '';
    T.lista.forEach(function (t) { var o = document.createElement('option'); o.value = t.id; o.textContent = t.namn; sel.append(o); });
    sel.value = bas().id;
    visaTema();
  }
  function visaTema() {
    var t = provTema(), m = s.lage;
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
    $('barca').checked = !s.barcaAv;
    $('tema-hjalp').textContent = (varning.length ? 'Obs: ' + varning.join(', ') + ' ligger i lila, rosa eller grönt, som O.R.T.I.:s identitet undviker. ' : '') +
      (VYER[s.vy].tv
        ? 'På TV:arna syns temats mörka färger i Kontrollrummet. TV-temana med ljust läge, hörn och typsnitt är inte inlagda i O.R.T.I. än.'
        : 'Färgerna syns direkt i förhandsvisningen.');
  }
  function efterTema() { dokument().forEach(function (d) { temaIRam(d.doc); }); visaLista(); spara(); }
  $('tema').addEventListener('change', function () { s.tema = this.value; s.farg = {dark: {}, light: {}}; s.radie = null; s.stil = null; s.temaRord = true; visaTema(); efterTema(); });
  document.querySelectorAll('.lage button').forEach(function (k) {
    k.addEventListener('click', function () { s.lage = k.dataset.lage; s.temaRord = true; visaTema(); efterTema(); });
  });
  $('radie').addEventListener('input', function () { s.radie = +this.value; s.temaRord = true; $('radie-ut').textContent = this.value + ' px'; efterTema(); });
  $('typsnitt').addEventListener('change', function () { s.stil = this.value; s.temaRord = true; efterTema(); });
  $('barca').addEventListener('change', function () {
    s.barcaAv = !this.checked; spara();
    dokument().forEach(function (d) { barcaIRam(d.doc); });
    if (!s.barcaAv) laddaRam();
  });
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
    var b = bas(), rader = [];
    ['dark', 'light'].forEach(function (m) {
      Object.keys(s.farg[m]).forEach(function (k) {
        if (s.farg[m][k].toLowerCase() !== b[m][k].toLowerCase()) rader.push((m === 'dark' ? 'Mörkt' : 'Ljust') + ' läge, ' + FARGNAMN[k].toLowerCase() + ' (' + k + '): ' + b[m][k] + ' → ' + s.farg[m][k].toUpperCase());
      });
    });
    if (s.radie != null && s.radie !== b.radie) rader.push('Hörnradie: ' + b.radie + ' → ' + s.radie + ' px');
    if (s.stil && s.stil !== b.stil) rader.push('Typsnitt: ' + STILNAMN[b.stil] + ' → ' + STILNAMN[s.stil]);
    return {bas: b, lage: s.lage, rader: rader};
  }

  function postText(p) {
    var o = p.op, d = [];
    if (o.ny) d.push('ny ' + o.ny.typ + ' med namnet ”' + ((o.text || '').trim() || NYTT[o.ny.typ]) + '”');
    else if (o.text != null && o.text.trim() !== p.del.text) d.push('texten blir ”' + o.text.trim() + '”');
    if (o.storlek && o.storlek !== 100) d.push('textstorlek ' + o.storlek + ' %');
    if (o.farg) d.push('textfärg ' + o.farg.toUpperCase());
    if (o.bg) d.push('bakgrund ' + o.bg.toUpperCase());
    MATT.forEach(function (m) { if (o[m[0]] != null && o[m[0]] !== '') d.push(m[1].toLowerCase() + ' ' + o[m[0]] + ' px'); });
    if (o.ikon) d.push('ikonen blir ' + o.ikon + ' (SF Symbol, Apple-stil)');
    if (o.dolj) d.push('dold');
    if (o.flytt) d.push('flyttad ' + (o.flytt < 0 ? 'upp' : 'ner') + ' ' + Math.abs(o.flytt) + ' steg (förbi ”' + o.granne + '”)');
    return d;
  }
  function vilaMed() { return s.vila && s.vila.med ? s.vila : null; }

  function visaLista() {
    var ol = $('lista'); ol.innerHTML = '';
    var tm = temaAndringar(), n = 0;
    function rad(rubrik, under, fn) {
      n++;
      var li = document.createElement('li'); li.textContent = rubrik;
      var sm = document.createElement('small'); sm.textContent = under;
      li.append(sm, ta(fn)); ol.append(li);
    }
    if (tm) rad('Färger: ' + tm.bas.namn + ', ' + (tm.lage === 'dark' ? 'mörkt' : 'ljust') + ' läge',
      tm.rader.length ? tm.rader.length + (tm.rader.length === 1 ? ' ändrat värde' : ' ändrade värden') : 'Byte av tema', function () { $('tema-noll').click(); });
    rutorAndringar().forEach(function (r) {
      rad(VYER[r.vy].namn + ': rutorna', r.rader.join('; '), function () { delete s.rutor[r.vy]; spara(); visaLista(); if (r.vy === s.vy) laddaRam(); });
    });
    var vm = vilaMed();
    if (vm) rad('Skärmsläckare och intro', (SAVERS.find(function (x) { return x[0] === vm.saver; }) || [0, vm.saver])[1] + ' efter ' + vm.min + ' min, ' +
      INTRONAMN[vm.intro].toLowerCase() + ' ' + NARNAMN[vm.nar], function () { s.vila = null; spara(); visaVila(); visaLista(); });
    s.delar.forEach(function (p) {
      var d = postText(p); if (!d.length && !p.not) return;
      rad(VYER[p.vy].namn + ': ' + (p.op.ny ? NYTT[p.op.ny.typ] : p.del.text ? '”' + p.del.text.slice(0, 40) + '”' : p.del.namn),
        d.concat(p.not ? ['”' + p.not + '”'] : []).join(', '), function () { angra(p); visaDel(); visaLista(); spara(); });
    });
    $('antal').textContent = n; $('antal').hidden = n === 0;
    $('lista-tom').hidden = n > 0;
    $('skapa').disabled = n === 0 && !$('extra').value.trim();
  }
  function ta(fn) {
    var k = document.createElement('button'); k.type = 'button'; k.textContent = '×'; k.title = 'Ta bort'; k.setAttribute('aria-label', 'Ta bort ändringen');
    k.addEventListener('click', fn); return k;
  }

  function skapaPrompt() {
    var tm = temaAndringar(), rader = [], rut = rutorAndringar(), vm = vilaMed();
    var delar = s.delar.filter(function (p) { return postText(p).length || p.not; });
    var provade = [s.vy].concat(delar.map(function (p) { return p.vy; }), rut.map(function (r) { return r.vy; }));
    var grupper = s.var.length ? s.var : uniq(provade.map(function (v) { return VYER[v].grupp; }));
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
    }
    if (rut.length) {
      rader.push('');
      rader.push('Rutorna');
      rut.forEach(function (r) { rader.push('- ' + VYER[r.vy].namn + ' (' + VYER[r.vy].plats + '): ' + r.rader.join('; ') + '. Gör det till standard, så att det går att ändra tillbaka under Rutor som i dag.'); });
    }
    if (vm) {
      rader.push('');
      rader.push('Skärmsläckare och intro (gör till standard)');
      rader.push('- Skärmsläckare: ' + (SAVERS.find(function (x) { return x[0] === vm.saver; }) || [0, vm.saver])[1] + ' (' + vm.saver + '), startar efter ' + vm.min + ' min.');
      rader.push('- Intro: ' + INTRONAMN[vm.intro] + ' (' + vm.intro + '), visas ' + NARNAMN[vm.nar] + '.');
      rader.push('- På webben är det standardvärdena i webb/utseende.js; på TV:arna motsvarande val under Hemskärm.');
    }
    if (delar.length) {
      rader.push('');
      rader.push('Delar jag ändrade');
      delar.forEach(function (p, i) {
        var v = VYER[p.vy], d = postText(p);
        if (p.op.ny) {
          rader.push((i + 1) + '. ' + v.namn + ' (' + v.plats + '): lägg till en ny ' + p.op.ny.typ + ' direkt efter ' +
            (p.ankareDel.ruta ? 'rutan ' + p.ankareDel.ruta : p.ankareDel.text ? '”' + p.ankareDel.text.slice(0, 50) + '”' : p.ankareDel.namn) +
            ', i samma stil som den.');
        } else {
          rader.push((i + 1) + '. ' + v.namn + ' (' + v.plats + ')' + (p.del.ruta ? ', rutan ' + p.del.ruta : '') +
            ': ' + (p.del.text ? 'delen med texten ”' + p.del.text + '”' : 'elementet ' + p.del.namn) + '.');
        }
        if (d.length) rader.push('   Ändring: ' + d.join(', ') + '.');
        if (p.not) rader.push('   Med mina ord: ' + p.not.trim());
        rader.push('   Väljare i studion: ' + (p.op.ny ? p.ankare + ' (den nya ska ligga efter den)' : p.valjare));
      });
    }
    var extra = $('extra').value.trim();
    if (extra) { rader.push(''); rader.push('Mer från mig: ' + extra); }
    rader.push('');
    rader.push('Designregel (O.R.T.I. 2.0): allt ska se ut och kännas som en Apple-produkt. Följ Apples Human Interface Guidelines:' +
      ' systemtypsnittet (SF Pro), tydlig hierarki och mycket luft, mjuka material och avrundade hörn, systemets reglage och mönster' +
      ' (segmentreglage, grupperade listor, ark), ikoner i SF Symbols-stil, lugna och meningsfulla rörelser, inga onödiga dekorationer.' +
      ' Färgerna är O.R.T.I.:s egna.');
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
    s.farg = {dark: {}, light: {}}; s.radie = null; s.stil = null; s.temaRord = false; s.extra = ''; s.var = []; s.rutor = {}; s.vila = null;
    $('extra').value = ''; document.querySelectorAll('.var input').forEach(function (c) { c.checked = false; });
    $('prompt-yta').hidden = true; spara(); visaTema(); visaVila(); visaLista(); laddaRam(); toast('Allt är återställt.');
  });

  // MARK: - Flikar, vyer och scenen

  var FLIKAR = ['tema', 'del', 'rutor', 'vila', 'lista'];
  function visaFlik(n) {
    FLIKAR.forEach(function (k) {
      $('f-' + k).setAttribute('aria-selected', String(k === n));
      $('p-' + k).hidden = k !== n;
    });
    if (n === 'rutor') visaRutor();
    if (n === 'vila') visaVila();
  }
  FLIKAR.forEach(function (k) { $('f-' + k).addEventListener('click', function () { visaFlik(k); }); });

  Object.keys(VYER).forEach(function (id) {
    var k = document.createElement('button'); k.type = 'button'; k.textContent = VYER[id].namn; k.dataset.vy = id;
    k.addEventListener('click', function () { if (s.vy !== id) { s.vy = id; spara(); laddaRam(); } });
    $('vyer').append(k);
  });

  function skala() {
    var v = VYER[s.vy], sc = $('scen'), e = $('enhet');
    var bw = sc.clientWidth - 56, bh = sc.clientHeight - 84;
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
    visaTema();
    setTimeout(function () { if (!$('p-rutor').hidden) visaRutor(); if (!$('p-vila').hidden) visaVila(); }, 4000);
  }
  $('ladda').addEventListener('click', laddaRam);
  $('valj').addEventListener('click', function () { satValjer(!valjer); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && valjer) satValjer(false); });

  var toastT;
  function toast(t) { var el = $('toast'); el.textContent = t; el.classList.add('syns'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('syns'); }, 2600); }

  // Varje sekund: koppla nya inre ramar, lägg på temat, rutorna och delarna igen om O.R.T.I. har ritat om dem.
  function vakt() {
    dokument().forEach(function (d) {
      koppla(d);
      var w = d.doc.defaultView;
      // Kom ihåg om det är matchdag innan studion stänger av Barça-läget (för att kunna slå på det igen)
      try { if (w.OrtiUtseende && w.__studioMatch == null) w.__studioMatch = !!w.document.documentElement.hasAttribute('data-matchdag'); } catch (e) {}
      if (s.barcaAv) barcaIRam(d.doc);
      if (s.temaRord) temaIRam(d.doc);
      else {   // utgå från temat som O.R.T.I. visar just nu
        var u = null; try { u = w.OrtiUtseende; } catch (e) {}
        var id = u && u.cfg && u.cfg().tema;
        if (id && T.finns(id) && id !== s.tema) { s.tema = id; $('tema').value = id; visaTema(); }
      }
    });
    rutorIRam();
    s.delar.forEach(function (p) {
      if (p.vy !== s.vy) return;
      if (p.el && p.el.isConnected) { tillampa(p, p.el); return; }
      var doc = docPaVag(p.vag); if (!doc) return;
      var el = null;
      try {
        if (p.op.ny) { var ank = doc.querySelector(p.ankare); if (ank) el = byggNy(ank, p.op.ny.typ); }
        else el = doc.querySelector(p.valjare);
      } catch (e) {}
      if (!el) return;
      p.el = el; p.orig = origFor(el);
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
