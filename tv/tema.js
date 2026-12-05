/*
 * O.R.T.I.:s teman på TV:arna hemma (2026-12-05): samma 22 teman + Kontrollrum som My TV på webben (data/orti-teman.js,
 * kopierade till tv/tema-mall.js av tools/tema/bygg.py), i mörkt eller ljust läge. Gäller Kontrollrum v4/v5.
 *
 * Kontrollrummets färger är byggda på temat Kontrollrums palett (bakgrund #02060D, yta #0C2033, linje #2A4A5E, dämpad
 * #8FB0C0, text #C4E4F2, guld #D9A441). Varje färg i rummet (holo4.css-reglerna i mallen och holo4.js:s ringar) läggs
 * på den skalan efter ljushet och får motsvarande plats på valt temas skala; guldtonerna blir temats accent, röda
 * statusfärger står kvar. Genomskinligheten behålls. Ljust läge vänder skalan (mörka linjer på ljus botten); atomen
 * i mitten står kvar på en mörk scen, som på webben. Kontrollrum = ingenting ändras.
 *
 * Valet görs per TV (Hemskärm → Tema och Färgläge, eller O.R.T.I. Connect → System → TV-inställningar). Barça-läget på
 * matchdag går före temat (holo4.js anropar paus). Paletten sparas i fmtv.temaPal så att introt (intro.js) kan läsa den
 * innan något annat har laddats. ES5.
 */
var OrtiTemaTV = (function () {
  'use strict';

  var MALL = window.ORTI_TEMA_MALL || {teman: {lista: []}, css: []};
  var LISTA = MALL.teman.lista || [], BY = {};
  for (var i = 0; i < LISTA.length; i++) BY[LISTA[i].id] = LISTA[i];

  // Kontrollrums skala (mörkt), nedifrån och upp; ljusheten räknas ut nedan.
  var BAS = ['#02060D', '#0C2033', '#2A4A5E', '#8FB0C0', '#C4E4F2', '#FFFFFF'], ROLL = ['bg', 'panel', 'line', 'muted', 'text', 'top'];
  var GULD = [217, 164, 65];

  function hex(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }
  function luma(c) { return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function sat(c) { var mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]); return mx ? (mx - mn) / mx : 0; }
  function hue(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
    if (!d) return -1;
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60;
    return h < 0 ? h + 360 : h;
  }
  var BASL = [];
  for (i = 0; i < BAS.length; i++) BASL.push(luma(hex(BAS[i])));
  var GULDL = luma(GULD), GULDS = sat(GULD);

  var state = {id: 'kontrollrum', lage: 'dark', pal: null, paus: false, style: null, cache: {}};

  /** Temats skala i valt läge: sex steg (som BAS) och accenten. */
  function skala(t, lage) {
    var p = t[lage], s = [], k;
    for (k = 0; k < 5; k++) s.push(hex(p[ROLL[k]]));
    s.push(lage === 'light' ? mix(hex(p.text), [0, 0, 0], 0.4) : mix(hex(p.text), [255, 255, 255], 0.65));
    return {steg: s, accent: hex(p.accent), ink: hex(p.ink), bg: hex(p.bg), raw: p};
  }

  function rund(c) { return [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])]; }

  /** En färg ur kontrollrummet → samma plats i valt tema. */
  function karta(c, P) {
    var key = c.join(','), hit = state.cache[key];
    if (hit) return hit;
    var h = hue(c), s = sat(c), l = luma(c), out, k;
    if (h >= 22 && h <= 58 && s > 0.2) {
      // Guld → accenten, lika ljus i förhållande till guldet; mindre mättat guld drar mot skalan
      var a = P.accent, t = l / GULDL;
      out = t <= 1 ? mix(P.steg[0], a, Math.max(0, t)) : mix(a, P.steg[5], Math.min(1, (t - 1) / (255 / GULDL - 1)));
      var grå = rampa(l, P), andel = Math.max(0, Math.min(1, 1 - s / GULDS));
      out = mix(out, grå, andel * 0.7);
    } else if (s > 0.45 && (h < 22 || h > 290)) {
      out = c;   // röda statusfärger (DIREKT, fel): samma betydelse i alla teman
    } else if (c[0] === 0 && c[1] === 0 && c[2] === 0) {
      out = c;   // skuggor
    } else {
      out = rampa(l, P);
    }
    out = rund(out);
    state.cache[key] = out;
    return out;
  }
  function rampa(l, P) {
    if (l <= BASL[0]) return mix([0, 0, 0], P.steg[0], BASL[0] ? l / BASL[0] : 1);
    for (var k = 1; k < BASL.length; k++) {
      if (l <= BASL[k]) return mix(P.steg[k - 1], P.steg[k], (l - BASL[k - 1]) / (BASL[k] - BASL[k - 1]));
    }
    return P.steg[5];
  }

  function toHex(c) { var s = '#'; for (var k = 0; k < 3; k++) s += ('0' + c[k].toString(16)).slice(-2); return s.toUpperCase(); }

  /** Byter varje färg i en CSS-deklaration. */
  function css(text, P) {
    return text.replace(/#[0-9A-Fa-f]{6}\b|#[0-9A-Fa-f]{3}\b|rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g, function (m, r, g, b) {
      if (m.charAt(0) === '#') return toHex(karta(hex(m), P));
      var o = karta([+r, +g, +b], P);
      return (m.indexOf('rgba') === 0 ? 'rgba(' : 'rgb(') + o[0] + ', ' + o[1] + ', ' + o[2];
    });
  }

  function aktiv() { return state.id !== 'kontrollrum' && !!BY[state.id] && !state.paus && look4(); }
  function look4() { return typeof Prefs !== 'undefined' && Prefs.look && /^v[45]$/.test(Prefs.look()); }

  function setClass(e, c, on) {
    var has = (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0;
    if (on && !has) e.className = (e.className ? e.className + ' ' : '') + c;
    if (!on && has) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }

  function valtLage(t) {
    var v = typeof Prefs !== 'undefined' && Prefs.temaLage ? Prefs.temaLage() : 'dark';
    if (v === 'light' || v === 'dark') return v;
    if (v === 'tema') return t.standardLage === 'light' ? 'light' : 'dark';
    // 'dygn': ljust på dagen, mörkt på kvällen (som hemskärmens natt)
    return document.body && /(^|\s)night(\s|$)/.test(document.body.className) ? 'dark' : 'light';
  }

  /** Lägger in valt tema (eller tar bort det). Anropas vid start, när valet ändras och när dag/natt byts. */
  function apply() {
    var id = typeof Prefs !== 'undefined' && Prefs.tema ? Prefs.tema() : 'kontrollrum';
    state.id = BY[id] ? id : 'kontrollrum';
    var t = BY[state.id], lage = t ? valtLage(t) : 'dark', on = aktiv(), b = document.body;
    var nyckel = state.id + '/' + lage + '/' + on;
    if (state.nyckel === nyckel) return;
    state.nyckel = nyckel;
    state.lage = lage;
    state.cache = {};
    state.pal = on ? skala(t, lage) : null;
    if (!state.style) { state.style = document.createElement('style'); state.style.id = 'orti-tema'; document.head.appendChild(state.style); }
    var out = [];
    if (on) {
      for (var k = 0; k < MALL.css.length; k++) out.push(MALL.css[k][0] + ' { ' + css(MALL.css[k][1], state.pal) + '; }');
      out.push(extra(t, lage));
    }
    state.style.textContent = out.join('\n');
    if (b) {
      setClass(b, 'tema-on', on);
      setClass(b, 'tema-ljus', on && lage === 'light');
      b.setAttribute('data-tema', on ? state.id : '');
    }
    spara(t, lage);
    if (window.Holo4 && Holo4.retema) Holo4.retema();
  }

  /** Det som inte är en färgregel i holo4.css: rummets botten, den mörka scenen runt atomen i ljust läge, temats hörn. */
  function extra(t, lage) {
    var p = t[lage], d = t.dark, ac = hex(p.accent), bg = hex(p.bg), pn = hex(p.panel), db = hex(d.bg), dp = hex(d.panel);
    var r = function (c, a) { c = rund(c); return 'rgba(' + c[0] + ', ' + c[1] + ', ' + c[2] + ', ' + a + ')'; };
    var s = 'body.tema-on.v4 #holo4 { background: ' + r(bg, 0.92) + '; background: radial-gradient(circle at 960px 468px, ' +
      r(mix(bg, [0, 0, 0], lage === 'light' ? 0 : 0.35), 0.97) + ' 0, ' + r(bg, 0.9) + ' 120px, ' + r(bg, 0) + ' 230px), radial-gradient(ellipse at 50% 43%, ' +
      r(mix(pn, ac, 0.08), 0.88) + ' 0%, ' + r(mix(bg, pn, 0.5), 0.9) + ' 38%, ' + r(bg, 0.95) + ' 78%, ' + r(mix(bg, [0, 0, 0], lage === 'light' ? 0.04 : 0.3), 0.97) + ' 100%); }\n';
    if (lage === 'light') {
      // Atomen är ljus på mörkt (identiteten): en mörk scen i temats mörka färger bakom den, som på webben
      s += 'body.tema-on.tema-ljus.v5 #h4atom::before { content: ""; position: absolute; left: 0; top: 0; width: 480px; height: 480px; border-radius: 50%;' +
        ' background: radial-gradient(circle closest-side, ' + r(db, 1) + ' 0, ' + r(mix(db, dp, 0.4), 0.98) + ' 58%, ' + r(dp, 0.7) + ' 68%, ' + r(dp, 0) + ' 80%); }\n';
      s += 'body.tema-on.tema-ljus #sky .veil { opacity: 0; }\n';
    }
    return s;
  }

  // Mockupens egna skärmsläckar- och introfärger (bakgrund, yta, accent) för de tolv temana den visade, som webb/vila.js;
  // övriga teman: temats mörka palett.
  var VILA = {jarvis: ['#06151e', '#102b38', '#92d8f6'], ironman: ['#160e12', '#301c21', '#e3b978'], barca: ['#111b36', '#203456', '#edcb78'],
    iosconcept: ['#151c2d', '#28334c', '#c1ccff'], vice: ['#25172e', '#4a2c48', '#ffb9d1'], racing: ['#111317', '#282d34', '#ff9c8c'],
    holo: ['#0d112b', '#21274e', '#b8b2ff'], matrix: ['#191a17', '#2c2d27', '#ffb28e'], amber: ['#151b16', '#293326', '#ebc887'],
    obsidian: ['#252833', '#34394b', '#c4b4ff'], datacore: ['#0c132b', '#1b2b4b', '#9ebcff'], prism: ['#24374b', '#3b536d', '#b3def4']};
  function vilaPalett(id) {
    var t = BY[id] || BY.kontrollrum, d = t ? t.dark : {bg: '#02060D', panel: '#0C2033', text: '#C4E4F2', muted: '#8FB0C0', line: '#2A4A5E', accent: '#D9A441', ink: '#07121E'};
    var v = VILA[id];
    return {id: id, bg: v ? v[0] : d.bg, panel: v ? v[1] : d.panel, accent: v ? v[2] : d.accent, text: d.text, muted: d.muted, line: d.line, ink: d.ink};
  }

  /** Paletten till introt och skärmsläckarna (läses före allt annat av intro.js). */
  function spara(t, lage) {
    try { localStorage.setItem('fmtv.temaPal', JSON.stringify(vilaPalett(state.id))); } catch (e) {}
  }

  return {
    lista: function () { var o = []; for (var k = 0; k < LISTA.length; k++) o.push([LISTA[k].id, LISTA[k].namn]); return o; },
    ids: function () { var o = []; for (var k = 0; k < LISTA.length; k++) o.push(LISTA[k].id); return o; },
    namn: function (id) { return BY[id] ? BY[id].namn : id; },
    finns: function (id) { return !!BY[id]; },
    hamta: function (id) { return BY[id] || BY.kontrollrum; },
    id: function () { return state.id; },
    lage: function () { return state.lage; },
    aktiv: aktiv,
    apply: apply,
    /** Barça-läget på matchdag (holo4.js): temat vilar hela dagen. */
    paus: function (on) { on = !!on; if (on === state.paus) return; state.paus = on; apply(); },
    /** 'r, g, b' ur kontrollrummet → valt temas 'r, g, b' (samma sträng när inget tema är på). */
    rgb: function (s) {
      if (!state.pal) return s;
      var c = String(s).split(','), o = karta([+c[0], +c[1], +c[2]], state.pal);
      return o[0] + ', ' + o[1] + ', ' + o[2];
    },
    /** Palett för skärmsläckarna och introna (mörk; mockupens egna färger för tolv av temana). */
    vilaPalett: function (id) { return vilaPalett(id || state.id); },
    _css: function () { return state.style ? state.style.textContent : ''; }
  };
})();
