/*
 * O.R.T.I. – gemensam källa för designvärdena (teman, färglägen, former, rörelsereferenser).
 *
 * En fil för alla klienter: webben (webb/utseende.js) läser den i dag; TV-mapparna kan läsa samma fil via jsDelivr
 * (data/ delas av alla grupper, se CLAUDE.md). Därför ES5: inga pilfunktioner, inga let/const, inga mallsträngar.
 *
 * Varje tema har en riktig palett per läge: [bakgrund, yta, text, dämpad text, linje, accent, text på accent].
 * Serie 1 (Midnight Gold … Pure iOS) kommer från orti-ten-themes.html, serie 2 (Iron Man … Prismatic Glass) från
 * orti-inspired-themes.html (båda lägena därifrån). Där mockupen bara gav ett läge är det andra lagt till här, i samma
 * familj (markerat "eget"). "Kontrollrum" är O.R.T.I.:s tidigare utseende (docs/identitet.md), kvar som val.
 *
 * Serie 3 är agenternas egna teman: SELMA (2026-12-15, Yuris bild och animation i webb/selma/). Ett nionde, valfritt fält
 * ger extra värden: endastMorkt (temat har bara ett mörkt läge, Ljust visar också det mörka), baraWebb (kopieras inte till
 * TV:arna hemma av tools/tema/bygg.py), accent2 (andra accentfärgen) och rubrik (rubrikernas färg).
 *
 * ROERELSE är bara referenser till originalanimationernas tider, för dokumentation och kontroll. Inget tema ändrar dem.
 */
(function (root) {
  'use strict';

  var KEYS = ['bg', 'panel', 'text', 'muted', 'line', 'accent', 'ink'];

  // id, namn, serie, hörnradie (px), typsnitt, mörk palett, ljus palett, vilket läge temat visas i från början
  var LISTA = [
    ['midnight', 'Midnight Gold', 1, 21, 'sans',
      ['#0c1421', '#182333', '#f2f4f8', '#a4b0c1', '#2b384b', '#debf7e', '#131b29'],
      ['#eef1f6', '#ffffff', '#14203a', '#5f6b80', '#d8dee8', '#8a6a22', '#ffffff'], 'dark'],          // ljus: eget
    ['nordic', 'Nordic Light', 1, 24, 'sans',
      ['#111820', '#1a232e', '#e9eef4', '#93a1b3', '#2c3846', '#8fb2db', '#0f1a27'],                    // mörk: eget
      ['#f1f3f6', '#ffffff', '#17253a', '#637084', '#e0e5ec', '#3d638f', '#ffffff'], 'light'],
    ['graphite', 'Graphite', 1, 12, 'sans',
      ['#141618', '#202326', '#f2f3f4', '#a5abb2', '#383d43', '#d2d7dc', '#17191c'],
      ['#eceef0', '#fafbfb', '#1b1e21', '#62686f', '#d3d7db', '#3f464d', '#ffffff'], 'dark'],           // ljus: eget
    ['aurora', 'Aurora', 1, 26, 'sans',
      ['#111525', '#1d233a', '#f0f0fc', '#aab0cb', '#343c5c', '#b6a8ff', '#18142d'],
      ['#f1f0fb', '#fdfcff', '#252645', '#6b6e8c', '#dcdaf0', '#5b4bc4', '#ffffff'], 'dark'],           // ljus: eget
    ['ocean', 'Ocean', 1, 22, 'sans',
      ['#0c202a', '#17333e', '#eff9fa', '#9cbac3', '#2c4b57', '#81d2df', '#0d2931'],
      ['#eaf5f7', '#fbfefe', '#0f3440', '#5a7b85', '#cfe3e8', '#1a7f91', '#ffffff'], 'dark'],           // ljus: eget
    ['sage', 'Sage', 1, 28, 'sans',
      ['#141c17', '#1e2a23', '#e8efe7', '#9db0a2', '#33443a', '#93c2a2', '#14261b'],                    // mörk: eget
      ['#eff2ec', '#fafcf7', '#243b30', '#64766b', '#d9e1d6', '#416c51', '#ffffff'], 'light'],
    ['sandstone', 'Sandstone', 1, 18, 'serif',
      ['#1c1814', '#29231d', '#f4ece1', '#b8a894', '#45392d', '#d9a46a', '#2a1c0f'],                    // mörk: eget
      ['#f4eee5', '#fffaf2', '#3b3128', '#7d7061', '#e6dacb', '#98602d', '#ffffff'], 'light'],
    ['mission', 'Mission Control', 1, 8, 'mono',
      ['#0b151a', '#10232b', '#e8f4f8', '#9bb9c2', '#2a4753', '#7cd3ee', '#0c2029'],
      ['#eaf2f5', '#fbfdfe', '#0f2a35', '#587480', '#cddde3', '#0f7896', '#ffffff'], 'dark'],           // ljus: eget
    ['cinema', 'Cinema', 1, 18, 'sans',
      ['#151017', '#261e2b', '#fcf5fa', '#bcaab9', '#46364c', '#efa4bd', '#32192b'],
      ['#f6eff3', '#fffafd', '#2e1b29', '#7a6474', '#e8d6e1', '#a33d63', '#ffffff'], 'dark'],           // ljus: eget
    ['pure', 'Pure iOS', 1, 12, 'system',
      ['#000000', '#1c1c1e', '#ffffff', '#98989f', '#38383a', '#0a84ff', '#ffffff'],                    // mörk: eget
      ['#f2f2f7', '#ffffff', '#1c1c1e', '#68686e', '#e1e1e6', '#0063cd', '#ffffff'], 'light'],

    ['ironman', 'Iron Man', 2, 8, 'sans',
      ['#120d10', '#281519', '#fff1e0', '#c4a99e', '#57362e', '#e5b866', '#29120d'],
      ['#faf1eb', '#fffaf5', '#44221e', '#82655c', '#e5cbbb', '#94601e', '#ffffff'], 'dark'],
    ['jarvis', 'JARVIS', 2, 12, 'mono',
      ['#05141d', '#0d2634', '#e5f7ff', '#91b8cb', '#234a60', '#7bd8ff', '#08202e'],
      ['#edf7fc', '#fcfeff', '#173d51', '#56798c', '#c7dfe9', '#126581', '#ffffff'], 'dark'],
    ['barca', 'FC Barcelona', 2, 20, 'sans',
      ['#101a37', '#19294a', '#fff6e8', '#acb9d1', '#34476a', '#f1c96e', '#172342'],
      ['#f0f3fb', '#ffffff', '#182f55', '#68768e', '#d7dfef', '#866319', '#ffffff'], 'dark'],
    ['iosconcept', 'iOS 27 · koncept', 2, 28, 'system',
      ['#121a2d', '#232d43', '#f0f4ff', '#a8b7d0', '#3a465e', '#a6baff', '#182440'],
      ['#eaf0f9', '#f9fbff', '#1e2943', '#63708b', '#d6e0ef', '#385ccf', '#ffffff'], 'light'],
    ['vice', 'GTA VI', 2, 16, 'sans',
      ['#24162f', '#39243e', '#fff2ef', '#d6b3cb', '#65425f', '#ffb3cb', '#36142c'],
      ['#fff0f6', '#fff9fc', '#4b224b', '#88657f', '#edccdf', '#993f70', '#ffffff'], 'dark'],
    ['racing', 'F1', 2, 7, 'sans',
      ['#111317', '#1f2329', '#f6f7fa', '#a8b0bc', '#363d47', '#ff8277', '#24110e'],
      ['#f2f3f5', '#ffffff', '#24282e', '#6b717b', '#d9dde3', '#b33428', '#ffffff'], 'dark'],
    ['holo', 'Holographic AI', 2, 22, 'sans',
      ['#0b1028', '#151c3d', '#eef1ff', '#a2afd3', '#2c3965', '#a5baff', '#101937'],
      ['#eef1ff', '#fcfcff', '#28345c', '#6a7394', '#d8def2', '#5559b4', '#ffffff'], 'dark'],
    ['matrix', 'Dot Matrix', 2, 9, 'mono',
      ['#1b1b1a', '#282826', '#f6f1e7', '#b5b2a7', '#42423e', '#ff9e7a', '#2c1b15'],
      ['#f1efe8', '#fffdf7', '#34332b', '#777366', '#dad5c7', '#a34828', '#ffffff'], 'dark'],
    ['amber', 'Amber Command', 2, 10, 'serif',
      ['#111916', '#1c2623', '#f5efdd', '#b2b9a9', '#35473d', '#e9bb71', '#2b2517'],
      ['#f5f1e7', '#fffdf7', '#3e3929', '#787461', '#ddd5c0', '#8c6229', '#ffffff'], 'dark'],
    ['obsidian', 'Obsidian Soft', 2, 29, 'sans',
      ['#252833', '#2d303d', '#f2efff', '#b2b1c7', '#414556', '#bda8ff', '#241b3d'],
      ['#eeedf5', '#f8f7fd', '#3b344f', '#7a738d', '#dad5e8', '#7352a6', '#ffffff'], 'dark'],
    ['datacore', 'Data Core', 2, 6, 'sans',
      ['#0b1027', '#141d3a', '#f0f3ff', '#a4afd2', '#2b3862', '#7ba8ff', '#0c1c3b'],
      ['#edf1fc', '#fcfdff', '#22375f', '#64769a', '#d2ddf1', '#315eb2', '#ffffff'], 'dark'],
    ['prism', 'Prismatic Glass', 2, 16, 'sans',
      ['#253349', '#35475e', '#f2f6ff', '#c1ccdc', '#607187', '#9cd9f1', '#193346'],
      ['#edf2f8', '#fbfdff', '#294459', '#6a8093', '#d3e1ec', '#256a86', '#ffffff'], 'dark'],

    // SELMA: svart rymd, smaragdgrönt och mjukt guld (emblemets färger). Bara mörkt läge; bara webben än så länge.
    ['selma', 'SELMA', 3, 14, 'sans',
      ['#020605', '#0B1714', '#ECF4EF', '#A3BCB0', '#21403A', '#3FC48A', '#02140C'],
      ['#020605', '#0B1714', '#ECF4EF', '#A3BCB0', '#21403A', '#3FC48A', '#02140C'], 'dark',
      {endastMorkt: true, baraWebb: true, accent2: '#E2B866', rubrik: '#F3DDAE'}],

    ['kontrollrum', 'Kontrollrum (tidigare)', 0, 14, 'sans',
      ['#02060D', '#0C2033', '#C4E4F2', '#8FB0C0', '#2A4A5E', '#D9A441', '#07121E'],
      ['#EEF3F6', '#FFFFFF', '#0C2033', '#4D6878', '#D3DFE6', '#8C6418', '#FFFFFF'], 'dark']          // ljus: eget
  ];

  var TYPSNITT = {
    sans: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
    system: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif',
    mono: 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
    serif: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif'   // brödtext; rubriker i serif
  };
  var RUBRIK = {sans: TYPSNITT.sans, system: TYPSNITT.system, mono: TYPSNITT.mono, serif: 'Georgia, "Times New Roman", serif'};

  // Statusfärger: samma betydelse i alla teman, egna toner per läge (text bredvid, aldrig bara färg).
  var STATUS = {
    dark: {ok: '#6fd39a', varn: '#f2c46b', fel: '#ff8a7a', info: '#8cc8ff'},
    light: {ok: '#1f7a4a', varn: '#8a5a00', fel: '#b3261e', info: '#1f5fae'}
  };

  /*
   * Originalanimationernas tider (oförändrade; källorna står bredvid). Teman får färga om, skala proportionellt och
   * placera om dem, aldrig ändra dessa värden.
   */
  var ROERELSE = {
    intro: {fil: 'tv|kontor|phone/intro/orti-intro.mp4', sekunder: 4.4, tonaUt: 200, kalla: 'docs/intro.md'},
    karnaV5: {kalla: 'kontor/karna.js, kontor/holo4.js', vilaFordrojning: 250, felTid: 8000, mikTyst: 3000},
    mobilHud: {kalla: 'webb/mobil-hud.js', bilderPerSekund: 30},
    kontrollrumRingar: {kalla: 'kontor/hudtheme.css', sekunder: {stars: 600, outer: 160, ticks: 240, band: 110, inner: 320}},
    skarmslackare: {kalla: 'tv/atom.js, tv/hemcc.js'},
    // Delar som bara finns i mockuperna (orti-screensavers-intros.html, orti-inspired-themes.html), portade utan ändring:
    mockup: {
      navMarkering: {ms: 380, kurva: 'cubic-bezier(.22,.85,.25,1)'},
      tryck: {ms: 220, kurva: 'cubic-bezier(.22,1,.36,1)', skala: 0.975, ikonSkala: 0.94},
      lage: {bakgrund: 360, text: 300},
      intro: {karnanVaknar: 2600, glasOchLjus: 1800, fullFart: 2000}
    }
  };

  // Barça-läget på matchdag (som The Frame: holo4barca.css / body.barca): Barças blå, guld och gräddvitt på en djup
  // nattblå botten. Mörkt läge från TV:n; ljust läge = temat FC Barcelonas ljusa palett.
  var MATCHDAG = {
    dark: {bg: '#0A0618', panel: '#1B1640', text: '#FFF6E2', muted: '#A9C6FF', line: '#2E3A78', accent: '#FFC629', ink: '#140A00'},
    light: null
  };

  var TEMAN = [], BY = {};
  for (var i = 0; i < LISTA.length; i++) {
    var r = LISTA[i], t = {id: r[0], namn: r[1], serie: r[2], radie: r[3], typsnitt: TYPSNITT[r[4]], rubrik: RUBRIK[r[4]],
      stil: r[4], dark: {}, light: {}, standardLage: r[7]};
    var x = r[8] || {};
    t.endastMorkt = !!x.endastMorkt; t.baraWebb = !!x.baraWebb;
    t.accent2 = x.accent2 || ''; t.rubrikFarg = x.rubrik || '';
    for (var k = 0; k < KEYS.length; k++) { t.dark[KEYS[k]] = r[5][k]; t.light[KEYS[k]] = r[6][k]; }
    TEMAN.push(t);
    BY[t.id] = t;
  }

  MATCHDAG.light = BY.barca.light;

  root.OrtiTeman = {
    matchdag: MATCHDAG,
    lista: TEMAN,
    hamta: function (id) { return BY[id] || BY.midnight; },
    finns: function (id) { return !!BY[id]; },
    standard: 'midnight',
    nycklar: KEYS,
    status: STATUS,
    roerelse: ROERELSE,
    version: 1
  };
})(typeof window !== 'undefined' ? window : this);
