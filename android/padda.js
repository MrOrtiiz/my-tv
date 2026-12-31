/*
 * Paddan (Abilia-plattan hemma, Android 10, pekskärm): det som skiljer från The Frame. Läses efter tv/config.js, bara där.
 * Paddan hör till Hemma och läser tv/ (android/index.html: PROFILE 'padda' → DIR 'tv/'), så allt annat är samma kod som
 * på The Frame. Paddan styr hela huset: O.R.T.I. Hem (tv/hemstyr.js, Home Assistant) laddas bara här och visas vid start.
 *
 *  - 2026-12-19 (kväll): O.R.T.I. Hem är åter den enda sidan. Kontrollrummet visas från Anpassa → Utseende → Visa
 *    Kontrollrummet (window.PaddanKontrollrum) tills någon trycker på favoriten O.R.T.I. Hem eller plattan vilar.
 *  - O.R.T.I. Hem öppnas när appen startar, i vila (stor uggla, klockan, vädret; ett tryck visar huset med ugglan i hörnet,
 *    tv/hemstyr.js). En skärm (CONFIG.hemstyrEnda, 2026-12-09): My TV är ingen egen skärm här, favoriterna, Sök, Alla
 *    appar och Inställningar ligger under Appar i panelen, och panelen kommer tillbaka när hemskärmens fönster stängs.
 *  - Home Assistant: adressen är förifylld (http://192.168.1.8, hemnätet); token skickas från O.R.T.I. Connect
 *    (System → Integrationer → Koppla Home Assistant) och sparas bara på plattan. Inga nycklar i repot.
 *  - Första starten: skärmsläckaren blir Command Center Hemma ('hem'), som visar husets läge.
 *  - Inget intro: videon är för tung för plattan (Hemskärm → Visa introt = aldrig, om inget annat valts på plattan).
 *  - Kontrollrum v5 Superlätt (2026-12-08): v5 med atomen som överallt, men grafiken 'lite' (holo4.js): 5 bilder/s,
 *    inga ringar, svep, pulser, skuggor, oskärpa eller CSS-animationer, och inga festpartiklar (festive.js). Vanliga v5
 *    är för tungt för plattan (PowerVR SGX, WebView 81: 40 s till första bilden). Grafiken går att byta på plattan.
 *  - Skärmen hålls vaken medan appen syns (FMTVAndroid.keepScreenOn).
 *  - Pekskärm: en tryckning väljer och öppnar (som pekaren på LG), ett svep flyttar markeringen som pilarna.
 *  - Hej ORTI (2026-12-09): appen lyssnar efter väckordet (HejOrti.java, microWakeWord på plattan); O.R.T.I. Hem
 *    öppnas, talet går till Assist och svaret läses upp med Jarvis-rösten (Fish Audio, tv/orti.js). Paddan är husets
 *    hjärta: O.R.T.I. pratar här (hälsningar, väder, Barça, svar), inte på The Frame (CONFIG.ortiHjarta).
 * ES5.
 */
(function (c) {
  if (!c) return;
  c.hemstyr = true;
  // En skärm igen (2026-12-19, Yuri: "orti hem ska vara enda sidan som visas, flytta in kontrollrum under anpassa"):
  // O.R.T.I. Hem är alltid framme; Kontrollrummet nås från Anpassa (window.PaddanKontrollrum nedan).
  // (Kontrollrummet som startsida, c.hemstyrStart = 'kontrollrum', var på några timmar samma dag.)
  c.hemstyrEnda = true;
  // Hemmalistan på sidan Lista (tv/hem3d-mer.js): databasens adress och PUBLIKA nyckel, samma som står öppet i webbappen
  // hemmalistan.lovable.app. De öppnar ingenting utan inloggning. Yuri sa ja till att de ligger här (2026-12-30).
  c.hemmalista = {url: 'https://c--afe48581-9a98-4ed2-b8a0-ab5e9a13092d-prod.lovable.cloud', key: 'sb_publishable__UILRGTDb-1To8l_Is4kCQ_aO2l1rKc'};
  c.lagesfarg = true;   // ugglans läge som färg i första ringen, ingen lägestext (tv/uggla.js; samma som grenen lagesfarg)
  c.tvName = 'Paddan';   // namnet i O.R.T.I. Connect (tv/koppla.js)
  c.ortiHjarta = true;   // Paddan är husets hjärta: O.R.T.I.:s röst (tv/orti.js) är på här, inte på The Frame
  // O.R.T.I. Hem och O.R.T.I. Connect först bland favoriterna (tv/home.js egnaFavoriter), med ikoner i Apples stil:
  // en färgad yta med mjuk övertoning och en vit symbol. Hem öppnar styrpanelen (hemstyr.js), Connect QR-koden (koppla.js).
  var SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">';
  c.egnaFavoriter = [
    {id: 'orti.hem', title: 'O.R.T.I. Hem', egen: true, open: function () { visaKR = false; if (window.HemStyr) HemStyr.open(); },
      svg: SVG + '<defs><linearGradient id="oh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD25E"/>' +
        '<stop offset="1" stop-color="#FF9500"/></linearGradient></defs><rect width="100" height="100" fill="url(#oh)"/>' +
        '<path d="M50 26 L25 46.5 V73 H41 V59 Q41 56 44 56 H56 Q59 56 59 59 V73 H75 V46.5 Z" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/>' +
        '<path d="M19 47 L50 22 L81 47" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>'},
    {id: 'orti.connect', title: 'Connect', egen: true, open: function () { if (window.Koppla) Koppla.open(); },
      svg: SVG + '<defs><linearGradient id="oc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5AC8FA"/>' +
        '<stop offset="1" stop-color="#007AFF"/></linearGradient></defs><rect width="100" height="100" fill="url(#oc)"/>' +
        '<rect x="24" y="21" width="32" height="58" rx="9" fill="#fff"/><rect x="29" y="29" width="22" height="40" rx="3" fill="#2C8CFF"/>' +
        '<rect x="35" y="72.5" width="10" height="2.5" rx="1.25" fill="#2C8CFF"/>' +
        '<path d="M64 40 A13 13 0 0 1 64 60" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/>' +
        '<path d="M71.5 32 A24 24 0 0 1 71.5 68" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/></svg>'},
    // O.R.T.I. på webben (My TV-webbappen, mobilvyn) (Yuri 2026-12-18: "i Appar ska även ORTI webbapp finnas").
    // 2026-12-19 ("Orti webb funkar inte"): öppnas i ett eget fönster inne i My TV (webbRuta), inte i plattans
    // webbläsare: Abilia-plattan har ingen webbläsare att lämna över till, och det kräver ingen ny app.
    {id: 'orti.webb', title: 'O.R.T.I. webb', egen: true, open: function () {
      var u = 'https://raw.githack.com/MrOrtiiz/my-tv/webb/webb/mobil.html';
      if (!window.FMTVAndroid) { window.open(u, '_blank'); return; }   // Paddan-fliken på webben: en ny flik
      webbRuta(u);
    },
      svg: SVG + '<defs><linearGradient id="ow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1B3550"/>' +
        '<stop offset="1" stop-color="#02060D"/></linearGradient></defs><rect width="100" height="100" fill="url(#ow)"/>' +
        '<circle cx="50" cy="50" r="27" fill="none" stroke="#D9A441" stroke-width="5"/>' +
        '<ellipse cx="50" cy="50" rx="27" ry="10" fill="none" stroke="#C4E4F2" stroke-width="3" transform="rotate(-30 50 50)"/>' +
        '<ellipse cx="50" cy="50" rx="27" ry="10" fill="none" stroke="#C4E4F2" stroke-width="3" transform="rotate(30 50 50)"/>' +
        '<circle cx="50" cy="50" r="6" fill="#D9A441"/></svg>'}];
  var HASS_URL = 'http://192.168.1.8';

  // Ett webbfönster över hela skärmen (O.R.T.I. webb): ✕ uppe till höger eller Tillbaka stänger det.
  var webb = null;
  function webbRuta(u) {
    if (webb) return;
    var d = document.createElement('div');
    d.id = 'padda-webb';
    d.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;background:#02060D;';
    var f = document.createElement('iframe');
    f.src = u;
    f.setAttribute('allow', 'microphone; autoplay; fullscreen');
    f.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;border:0;background:#02060D;';
    d.appendChild(f);
    var x = document.createElement('div');
    x.setAttribute('role', 'button');
    x.setAttribute('aria-label', 'Stäng');
    x.textContent = '\u2715';
    x.style.cssText = 'position:absolute;right:28px;top:28px;width:84px;height:84px;border-radius:42px;background:rgba(28,28,30,0.85);' +
      'color:#fff;font:400 40px/84px -apple-system,Roboto,sans-serif;text-align:center;box-shadow:0 4px 18px rgba(0,0,0,0.5);';
    x.onclick = function (e) { if (e) e.stopPropagation(); webbStang(); };
    d.appendChild(x);
    document.body.appendChild(d);
    webb = d;
  }
  function webbStang() {
    if (!webb) return;
    try { webb.parentNode.removeChild(webb); } catch (e) {}
    webb = null;
    if (!visaKR && window.HemStyr && !HemStyr.isOpen()) HemStyr.open();
  }
  // Tillbaka (461 från appen) och Escape stänger webbfönstret innan något annat får knappen.
  document.addEventListener('keydown', function (e) {
    if (!webb) return;
    var k = e.keyCode || e.which;
    if (k === 461 || k === 27 || k === 8 || k === 10009) { e.preventDefault(); e.stopPropagation(); webbStang(); }
  }, true);

  // Ny version (2026-12-19, Yuri: "starta om knappen syns fortfarande inte"): var tionde minut frågar plattan GitHub
  // efter senaste commit på main. Är den nyare än den som körs laddas sidan om när panelen vilar (utan intro), så att
  // det som förs in kommer fram utan att någon startar om appen.
  // 2026-12-28 (Yuri: "den startar om sig hela tiden"): bara när Paddans egen kod ändrats (PADDA_KOD). Botens commits
  // i data/ (Barça, fria kanaler, 4–6 om dygnet) laddade om sidan i onödan; datan hämtas ändå av sig själv. Och samma
  // version provas högst en gång i timmen: gick den inte att hämta öppnar laddaren den förra, som annars laddades om igen.
  var KOR = window.FMTV_LOADER && FMTV_LOADER.commit ? String(FMTV_LOADER.commit) : '';
  var rord = Date.now();   // senaste beröringen
  var visaKR = false;      // Kontrollrummet visas (från Anpassa), O.R.T.I. Hem väntar
  /** Anpassa → Visa Kontrollrummet (tv/hemstyr.js): panelen stängs och kommer inte tillbaka förrän favoriten O.R.T.I.
   *  Hem trycks eller plattan vilar ("Skärmsläckare efter" minuter utan beröring). */
  window.PaddanKontrollrum = function () { visaKR = true; rord = Date.now(); if (window.HemStyr) HemStyr.close(); };
  var PADDA_KOD = /^(tv\/|shared\/|android\/padda\.js$)/;
  var API = 'https://api.github.com/repos/MrOrtiiz/my-tv/';
  var kollad = KOR;        // senaste commit som jämförts
  var nyKod = KOR === 'inbyggd';   // ny kod för Paddan väntar på att plattan vilar (den inbyggda kopian: alltid)
  function hamta(path, accept, done) {
    var x = new XMLHttpRequest();
    try {
      x.open('GET', API + path, true);
      x.setRequestHeader('Accept', accept);
      x.timeout = 8000;
      x.onload = function () { if (x.status === 200) done(String(x.responseText || '')); };
      x.send();
    } catch (e) {}
  }
  function nyVersion() {
    if (!KOR || document.hidden) return;
    hamta('commits/main', 'application/vnd.github.sha', function (t) {
      var s = t.trim();
      if (!/^[0-9a-f]{40}$/.test(s) || s.slice(0, KOR.length) === KOR) return;
      if (nyKod || s.slice(0, kollad.length) === kollad) { laddaOm(s); return; }
      hamta('compare/' + kollad + '...' + s, 'application/vnd.github+json', function (j) {
        var f;
        try { f = JSON.parse(j).files; } catch (e) { return; }
        if (!f || f.length >= 300) nyKod = true;   // GitHub visar högst 300 filer: hellre en omladdning för mycket
        else for (var i = 0; i < f.length; i++) if (PADDA_KOD.test(f[i].filename) || PADDA_KOD.test(f[i].previous_filename || '')) nyKod = true;
        kollad = s;
        laddaOm(s);
      });
    });
  }
  function laddaOm(sha) {
    if (!nyKod) return;
    var vilar = window.HemStyr && (HemStyr.vila() || (!HemStyr.isOpen() && Date.now() - rord > 180000));
    if (!vilar || webb) return;   // väntar tills plattan vilar (eller ingen rört den på 3 minuter)
    var prov = ls('padda.omladdad').split(' ');   // "sha tid"
    if (prov[0] === sha && Math.abs(Date.now() - (+prov[1] || 0)) < 3600000) return;
    lsSet('padda.omladdad', sha + ' ' + Date.now());
    try { sessionStorage.setItem('fmtv.introHoppa', '1'); } catch (e) {}
    location.reload();
  }
  setInterval(nyVersion, 600000);

  // Nyaste koden även utan omstart: när appen kommer tillbaka och sidan är äldre än en timme laddas den om.
  var loadedAt = Date.now();
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Date.now() - loadedAt > 3600000) location.reload();
  });

  function ls(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  document.addEventListener('DOMContentLoaded', function () {
    // Plattans skärm är 16:10, sidan 16:9: fönstret blir 1920 × 1200 och under scenen (1080) syntes en ljus remsa
    // (bakgrunden i home.css). Mörk bakgrund där, och O.R.T.I. Hem fyller hela höjden (2026-12-09).
    var st = document.createElement('style');
    st.appendChild(document.createTextNode('html, body { background: #05090F !important; } #hemstyr { height: 100% !important; }'));
    document.head.appendChild(st);
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'hemstyr.css'; document.head.appendChild(l);
    var s = document.createElement('script'); s.src = 'hemstyr.js'; s.onload = ready; document.body.appendChild(s);
  });

  function ready() {
    // Förval första gången (ändras sedan på plattan som vanligt).
    try {
      if (typeof Prefs !== 'undefined') {
        if (Prefs.hass && !String(Prefs.hass('url', '') || '').trim()) Prefs.set('hass.url', HASS_URL);
        // Google Nest-nätet (192.168.86.x) stängdes 2026-12-18; Home Assistant har fast adress 192.168.1.8 i UniFi.
        // En sparad gammal adress får den nya (samma port som förut), och anslutningen startas om med den.
        var oldHass = String((Prefs.hass && Prefs.hass('url', '')) || '').trim();
        if (/^https?:\/\/192\.168\.86\.44(?=[:\/]|$)/i.test(oldHass)) {
          Prefs.set('hass.url', oldHass.replace('192.168.86.44', '192.168.1.8'));
          try { if (window.Hass && Hass.reconnect) Hass.reconnect(); } catch (e) {}
        }
        if (!ls('padda.init')) { Prefs.set('saver', 'hem'); lsSet('padda.init', '1'); }
        // intro.js läser valet innan den här filen laddas: gäller från nästa start.
        var raw = {};
        try { raw = JSON.parse(ls('fmtv.prefs') || '{}') || {}; } catch (e) {}
        if (raw.introNar === undefined) Prefs.set('introNar', 'aldrig');
        // v5 Superlätt: grafiken 'lite' en gång (sedan som plattan väljer, Hemskärm → Grafik).
        if (!ls('padda.v5lite')) { Prefs.set('holoQuality', 'lite'); lsSet('padda.v5lite', '1'); }
        // Ugglan i mitten en gång (sedan som plattan väljer, Hemskärm → Utseende → Assistenten).
        if (!ls('padda.uggla')) { Prefs.set('orti.visas', 'uggla'); lsSet('padda.uggla', '1'); }
        // Jarvis-rösten (Fish Audio, samma som The Frame och jobbet; servern och nyckeln kommer från valvet) en gång:
        // O.R.T.I. pratar här i stället för på The Frame. Går att stänga av under Hemskärm → O.R.T.I. röst.
        if (!ls('padda.fish')) { Prefs.set('orti.provider', 'fish'); lsSet('padda.fish', '1'); }
        // Jarvis-rösten (Yuris Fish-röst, samma som tv/orti.js JARVIS_ID): valvet har ingen jobb.orti.fishVoice, så utan
        // den talade Paddan med Fish standardröst (2026-12-18, Yuri: "låter som JARVIS även på Paddan"). Bara om ingen
        // annan röst valts på plattan.
        if (Prefs.orti && !String(Prefs.orti('fishVoice', '') || '').trim()) Prefs.set('orti.fishVoice', '14129c3e320149449d6bada6862f7338');
      }
    } catch (e) {}
    try { if (window.FMTVAndroid && FMTVAndroid.keepScreenOn) FMTVAndroid.keepScreenOn(true); } catch (e) {}

    // O.R.T.I. Hem och O.R.T.I. Connect är favoriter (c.egnaFavoriter ovan). Fönstret med QR-koden (tv/koppla.js):
    // ett tryck var som helst i det stänger det.
    document.addEventListener('click', function (e) {
      var t = e.target;
      while (t && t.id !== 'koppla') t = t.parentNode;
      if (t && window.Koppla && Koppla.isOpen()) Koppla.close();
    }, false);

    // Hej ORTI (tv/hemstyr.js + HejOrti.java i appen): plattan lyssnar efter väckordet hela tiden medan My TV syns.
    // Känsligheten kan ändras med Prefs 'hejorti.cutoff' (0–1, lägre = lättare att väcka; 0 = modellens egen).
    try { if (window.HejOrti) HejOrti.start(+(JSON.parse(ls('fmtv.prefs') || '{}')['hejorti.cutoff']) || 0); } catch (e) {}

    // Rörelsevakten (Rorelse.java i appen, 2026-12-18): efter 5 minuter utan rörelse blir skärmen svart; den som går
    // förbi kameran, ett tryck eller "Hej ORTI" väcker den, med O.R.T.I. Hem framme. Rörelsen blir också
    // binary_sensor.paddan_rorelse i Home Assistant. Prefs 'rorelse.min' (minuter) och 'rorelse.av' (true = avstängd).
    // Kameran är på från början (Prefs 'rorelse.kamera' = false stänger av den, då väcker bara ett tryck eller "Hej ORTI").
    // 2026-12-20 kväll, Yuri: "sleep mode efter 5 min, aktiveras vid rörelse eller hej ORTI". Nattläget stänger ändå
    // av kameran på natten, så batteriet räcker.
    // Kollas var tionde minut, så att en ny Home Assistant-adress eller token (från valvet) följer med. Appen får anropet
    // bara när något ändrats (eller kameran inte kom igång): varje anrop väcker skärmen (2026-12-28).
    rorelse();
    setInterval(function () { rorelse(true); }, 600000);

    // Nattläget (2026-12-19, Yuri: "mellan 23-07 m-f 00-10 l-s"): kameran och "Hej ORTI" av och skärmen svart, så att
    // batteriet räcker natten. Ett tryck väcker en minut i taget. Kollas varje minut; kräver appen med FMTVAndroid.natt.
    nattKoll();
    setInterval(nattKoll, 60000);
    setInterval(hejKoll, 60000);

    var rort = function () { rord = Date.now(); };
    document.addEventListener('touchstart', rort, true);
    document.addEventListener('mousedown', rort, true);
    document.addEventListener('keydown', rort, true);

    // Introt (intro.js) spelas först; panelen öppnas när det är klart, i vila.
    setTimeout(function () {
      // Stilen Ljus 3D en gång (2026-12-29, Yuri valde den); sedan som plattan väljer, Anpassa → Utseende → Stil.
      if (window.HemStyr && HemStyr.stil && !ls('padda.hem3d')) { HemStyr.stil('hem3d'); lsSet('padda.hem3d', '1'); }
      if (window.HemStyr) HemStyr.open({vila: true});   // börjar i vila: ugglan eller bilderna, klockan, vädret
      // En skärm: O.R.T.I. Hem är alltid framme. När hemskärmens fönster (Alla appar, Inställningar) stängs, eller panelen
      // stängts på annat sätt, kommer den tillbaka. Sök, Connect, kanalerna och IPTV ligger ovanpå panelen och får vara.
      // Kontrollrummet (visaKR) får stå kvar tills ingen rört plattan på "Skärmsläckare efter" minuter: då vilan.
      setInterval(function () {
        if (!window.HemStyr || HemStyr.isOpen() || document.hidden || webb) return;
        var F = window.FreeMyTV;
        if (F && F.sheetOpen && F.sheetOpen()) return;
        if ((window.Search && Search.isOpen()) || (window.Koppla && Koppla.isOpen()) || (window.Kanaler && Kanaler.isOpen()) ||
            (window.IPTV && IPTV.playing && IPTV.playing()) || document.querySelector('#trailer.on')) return;
        if (visaKR) {
          var min = typeof Prefs !== 'undefined' && Prefs.saverAfter ? Prefs.saverAfter() : 5;
          if (Date.now() - rord < Math.max(1, min) * 60000 - 10000) return;   // före hemskärmens egen skärmsläckare
          visaKR = false;
          HemStyr.open({vila: true});
          return;
        }
        HemStyr.open();
      }, 700);
    }, 5000);
  }

  /** Är det natt nu? Vardagsmorgnar (mån–fre) 23–07, helgmorgnar (lör–sön) 00–10. Prefs 'natt.av' = true stänger av,
   *  'natt.schema' = {vardag: [23, 7], helg: [0, 10]} ändrar tiderna (timmar; början kvällen före när den är efter slutet). */
  function arNatt(d) {
    var raw = {};
    try { raw = JSON.parse(ls('fmtv.prefs') || '{}') || {}; } catch (e) {}
    if (raw['natt.av'] === true) return false;
    var sch = raw['natt.schema'] || {}, vardag = sch.vardag || [23, 7], helg = sch.helg || [0, 10];
    var h = d.getHours() + d.getMinutes() / 60, dag = d.getDay();   // 0 = söndag
    function helgDag(x) { return x === 0 || x === 6; }
    var idag = helgDag(dag) ? helg : vardag, imorgon = helgDag((dag + 1) % 7) ? helg : vardag;
    if (h < idag[1] && (idag[0] < idag[1] ? h >= idag[0] : true)) return true;          // morgonen
    if (imorgon[0] > imorgon[1] && h >= imorgon[0]) return true;                           // kvällen före
    return false;
  }
  var nattNu = null;
  function nattKoll() {
    if (!window.FMTVAndroid) return;
    var n = arNatt(new Date());
    if (n === nattNu) return;
    nattNu = n;
    // Lyssnandet stängs av också härifrån: en äldre app utan nattläget lyssnade annars hela natten (2026-12-31).
    if (n) { try { if (window.HejOrti && HejOrti.stop) HejOrti.stop(); } catch (e3) {} }
    try { if (FMTVAndroid.natt) FMTVAndroid.natt(n); } catch (e) {}
    if (!n) { rorelse(); try { if (window.HejOrti) HejOrti.start(+(JSON.parse(ls('fmtv.prefs') || '{}')['hejorti.cutoff']) || 0); } catch (e2) {} }
  }
  /** Har lyssnandet stannat (mikrofonen tappades, 2026-12-31) startas det igen inom en minut. Förut var "Hej ORTI" dött
   *  tills nästa morgon eller omstart. Inte på natten, och inte när mikrofonen är nekad eller saknas. */
  function hejKoll() {
    if (nattNu || document.hidden || !window.HejOrti || !HejOrti.state) return;
    var st = HejOrti.state();
    if (st !== 'av' && st !== 'fel') return;
    try { HejOrti.start(+(JSON.parse(ls('fmtv.prefs') || '{}')['hejorti.cutoff']) || 0); } catch (e) {}
  }
  window.PaddanNatt = {nu: function () { return !!window.FMTVAndroid && arNatt(new Date()); }, ar: arNatt};

  var RORELSE_MIN = 5, rorelseSist = '';
  /** Vakten på med plattans val. bara = true: bara om något ändrats sedan den senast kom igång. */
  function rorelse(bara) {
    if (!window.FMTVAndroid || !FMTVAndroid.rorelse) return;   // äldre app utan vakten: inget händer
    var raw = {}, url = '', token = '';
    try { raw = JSON.parse(ls('fmtv.prefs') || '{}') || {}; } catch (e) {}
    try {
      if (typeof Prefs !== 'undefined' && Prefs.hass) {
        url = String(Prefs.hass('url', '') || '').trim().replace(/\/+$/, '');
        token = String(Prefs.hass('token', '') || '').trim();
      }
    } catch (e) {}
    var kamera = raw['rorelse.kamera'] !== false, pa = raw['rorelse.av'] !== true, min = +raw['rorelse.min'] || RORELSE_MIN;
    var val = JSON.stringify([kamera, pa, min, url, token]);
    if (bara && val === rorelseSist) return;
    rorelseSist = '';
    try { if (FMTVAndroid.rorelseKamera) FMTVAndroid.rorelseKamera(kamera); } catch (e) {}   // före vakten
    try {
      var svar = FMTVAndroid.rorelse(pa, min, url, token);
      if (svar === 'ok' || svar === 'off') rorelseSist = val;
    } catch (e) {}
  }
  // Appens händelser: 'vila' (skärmen svart), 'vaken' (väckt), 'perm' (svar på frågan om kameran).
  window.Rorelse = {
    _native: function (m) {
      if (!m) return;
      if (m.ev === 'vila') window.PaddanSvart = true;        // skärmen svart: ugglan och bildspelet står still
      if (m.ev === 'vaken') window.PaddanSvart = false;
      if (m.ev === 'vaken' && !visaKR && window.HemStyr && !HemStyr.isOpen()) HemStyr.open();
    }
  };

  // Svep: riktningen flyttar markeringen på hemskärmen (inte i panelen, där rullar man).
  var KEYS = {left: 37, up: 38, right: 39, down: 40};
  function press(code) {
    var t = document.activeElement || document.body;
    var types = ['keydown', 'keyup'];
    for (var i = 0; i < types.length; i++) {
      var e = document.createEvent('Event');
      e.initEvent(types[i], true, true);
      try { Object.defineProperty(e, 'keyCode', {get: function () { return code; }}); } catch (x) { e.keyCode = code; }
      try { Object.defineProperty(e, 'which', {get: function () { return code; }}); } catch (x) {}
      t.dispatchEvent(e);
    }
  }
  function scrolls(node, vertical) {
    for (var n = node; n && n !== document.body && n.nodeType === 1; n = n.parentNode) {
      var cs = getComputedStyle(n), o = vertical ? cs.overflowY : cs.overflowX;
      if ((o === 'auto' || o === 'scroll') && (vertical ? n.scrollHeight > n.clientHeight : n.scrollWidth > n.clientWidth)) return true;
    }
    return false;
  }
  var t0 = null;
  document.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) { t0 = null; return; }
    t0 = {x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now()};
  }, true);
  document.addEventListener('touchend', function (e) {
    if (!t0 || !e.changedTouches.length) return;
    var dx = e.changedTouches[0].clientX - t0.x, dy = e.changedTouches[0].clientY - t0.y, ms = Date.now() - t0.at;
    t0 = null;
    if (window.HemStyr && HemStyr.isOpen()) return;
    if (ms > 900 || Math.max(Math.abs(dx), Math.abs(dy)) < 70) return;
    if (scrolls(e.target, Math.abs(dy) > Math.abs(dx))) return;
    if (Math.abs(dx) > Math.abs(dy)) press(dx > 0 ? KEYS.right : KEYS.left);
    else press(dy > 0 ? KEYS.down : KEYS.up);
  }, true);
})(window.CONFIG);
