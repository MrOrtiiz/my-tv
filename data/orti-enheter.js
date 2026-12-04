/*
 * O.R.T.I.:s enhetsnamn – den gemensamma källan (Yuris namn, 2026-12-04).
 *
 * Alla delar som visar eller sätter ett enhetsnamn läser härifrån: TV:arna (tv/search.js, kontor/search.js och
 * koppla.js när de säger sitt namn till mobilen), webben (webb/connect-webb.js, shim.js, app.js, valvet.js,
 * tvnycklar.js) och O.R.T.I. Connect (phone/connect.js). Varje del har en reserv med samma namn om filen inte laddas.
 * Bara ES5 (filen laddas också av TV:arna). Se docs/enheter.md.
 *
 * - id är den tekniska identifieraren och ändras aldrig. Namn och beskrivning får ändras här, på ett ställe.
 * - koppling: vilken befintlig enhet namnet hör till. En enhet utan koppling skapas aldrig av koden; namnet används
 *   först när Yuri har bekräftat vilken enhet det gäller (docs/enheter.md, "Väntar på bekräftelse").
 * - TIDIGARE: de namn enheterna hade förut. Ett sparat namn i Connect (även ett eget) som är ett av dem byts till det
 *   nya när Connect startar. Webbens två flikar (posten har webb: 'hemma'/'jobbet') får alltid sitt namn. Bara säkra kopplingar står här. Loggar och historik ändras inte.
 */
var OrtiEnheter = (function () {
  var LISTA = [
    {id: 'home-lg', namn: 'ORTI HOME LG', bes: 'Hemmets primära TV-skärm.', grupp: 'hemma',
      koppling: 'Barnens LG (webOS, laddaren i lg/ läser tv/)'},
    {id: 'home-frame', namn: 'ORTI HOME FRAME', bes: 'Hemmets bild- och visningsyta.', grupp: 'hemma',
      koppling: 'Samsung The Frame (Tizen, tv/)'},
    {id: 'home-webb', namn: 'ORTI HOME WEBB', bes: 'Webbaserad kontroll för hemmets enheter.', grupp: 'hemma', webb: 'hemma',
      koppling: 'My TV på webben, fliken Hemma (webb/)'},
    {id: 'home-mobil', namn: 'ORTI HOME MOBIL', bes: 'Mobil kontroll för hemmets enheter.', grupp: 'hemma',
      koppling: ''},
    {id: 'command-panel', namn: 'ORTI COMMAND PANEL', bes: 'Kontorets centrala visningspanel.', grupp: 'kontor',
      koppling: 'Free My TV Kontor på Xiaomi-stickan i Samsung RM40D (Android, kontor/)'},
    {id: 'command-webb', namn: 'ORTI COMMAND WEBB', bes: 'Webbaserad kontroll för kontorets enheter.', grupp: 'kontor', webb: 'jobbet',
      koppling: 'My TV på webben, fliken Jobbet (webb/)'},
    {id: 'command-mobil', namn: 'ORTI COMMAND MOBIL', bes: 'Mobil kontroll för kontorets enheter.', grupp: 'kontor',
      koppling: ''}
  ];

  // Tidigare namn (små bokstäver) → id. "Control kontor på Android" står inte här: det namnet ser ut att vara
  // jobbstickan (Android, kontorets panel) och väntar på Yuris bekräftelse (docs/enheter.md).
  var TIDIGARE = {
    'the frame': 'home-frame',
    'my tv hemma (webb)': 'home-webb',
    'my tv hemma': 'home-webb',
    'my tv jobbet (webb)': 'command-webb',
    'control kontor (webb)': 'command-webb',
    'control kontor webb': 'command-webb'
  };

  function trim(s) { return String(s || '').replace(/^\s+|\s+$/g, ''); }
  function byId(id) { for (var i = 0; i < LISTA.length; i++) if (LISTA[i].id === id) return LISTA[i]; return null; }
  function byName(n) {
    n = trim(n).toUpperCase();
    for (var i = 0; i < LISTA.length; i++) if (LISTA[i].namn === n) return LISTA[i];
    return null;
  }
  function byWebb(f) { for (var i = 0; i < LISTA.length; i++) if (LISTA[i].webb === f) return LISTA[i]; return null; }

  /**
   * Ett namn som TV:n själv gav (inte eget, own = false) byts till det namn TV:n säger nu, utan att vänta på att den
   * hörs av: barnens LG (webOS) och jobbstickan (Android i gruppen Jobbet). Kompisens projektor rörs inte.
   */
  function standard(d) {
    if (d.own) return null;
    if (d.platform === 'webos' || (d.grp === 'hemma' && /^LG(\s|$)/.test(trim(d.name)))) return byId('home-lg');
    if (d.platform === 'android' && d.grp === 'kontor') return byId('command-panel');
    return null;
  }

  /** Id för ett tidigare namn, eller ''. */
  function tidigare(n) { var k = trim(n).toLowerCase(); return TIDIGARE.hasOwnProperty(k) ? TIDIGARE[k] : ''; }

  /** Enheten (posten i LISTA) som en enhet i Connect är: webbens flik, ett nuvarande namn eller ett tidigare namn. */
  function forDevice(d) {
    if (!d) return null;
    if (d.webb) { var w = byWebb(d.webb); if (w) return w; }
    return byName(d.name) || byId(tidigare(d.name));
  }

  /** Webbens egna enheter (flikarna Hemma och Jobbet), med nya och gamla namn. */
  function isWebb(d) {
    if (!d) return false;
    if (d.webb || /\(webb\)\s*$/i.test(d.name || '')) return true;
    var e = byName(d.name) || byId(tidigare(d.name));
    return !!(e && e.webb);
  }

  /**
   * Byter tidigare namn till de nya i en lista med enheter ({name, own, webb …}); id, ämnen, grupp och allt annat
   * ligger kvar. Svarar med det som byttes: [{fran, till}].
   */
  function migrera(list) {
    var out = [];
    for (var i = 0; list && i < list.length; i++) {
      var d = list[i];
      if (!d) continue;
      var e = d.webb ? byWebb(d.webb) : byId(tidigare(d.name)) || standard(d);
      if (!e || d.name === e.namn) continue;
      out.push({fran: d.name, till: e.namn});
      d.name = e.namn;
    }
    return out;
  }

  return {
    LISTA: LISTA,
    byId: byId,
    byName: byName,
    byWebb: byWebb,
    tidigare: tidigare,
    forDevice: forDevice,
    isWebb: isWebb,
    migrera: migrera,
    /** Namnet för ett id (med reserv). */
    namn: function (id, reserv) { var e = byId(id); return e ? e.namn : (reserv || ''); },
    /** Beskrivningen för ett id. */
    bes: function (id) { var e = byId(id); return e ? e.bes : ''; },
    /** Beskrivningen för en enhet i Connect (eller ett namn), '' om den inte är en av O.R.T.I.:s namngivna enheter. */
    beskriv: function (d) { var e = typeof d === 'string' ? byName(d) : forDevice(d); return e && d && (typeof d === 'string' || e.namn === d.name) ? e.bes : ''; }
  };
})();
