/*
 * Yuris TV på jobbet (Samsung RM40D med Xiaomi TV Stick 4K, Google TV): det som skiljer från The Frame. Läses efter
 * kontor/config.js, bara här (appen FreeMyTV-kontor.apk, PROFILE=kontor i android/build.sh), som läser mappen kontor/.
 * Allt annat (väder i Uppsala, svenska, iOS-stilen, Barça-rutan, högtider) är samma kod som på The Frame.
 * Spelen laddas inte (android/index.html, SKIP). Trafikrutan (kontor/trafik.js) visar restiden hem med köer från TomTom;
 * nyckeln skrivs in på TV:n (Inställningar → Hemskärm → Trafiknyckel) och finns aldrig i repot.
 */
(function (c) {
  if (!c) return;
  // Reläet mellan TV:n och mobilen (proxy/relay), samma i alla grupper och i phone/connect.js.
  c.relay = 'https://orti-relay.ynafcop90.workers.dev/';
  c.defaultShelf = ['YouTube', 'Spotify', 'SVT Play', 'Netflix', 'Prime Video', 'Disney+', 'HBO Max', 'TV4 Play', 'Plex', 'Stremio'];
  c.picksOn = false;
  c.theme = 'dark';          // Kontrollrum-stilen är mörk dygnet runt
  c.saver = 'hud';
  c.look = 'v5';             // Kontrollrum v5 (holo4.js: v4 med O.R.T.I.:s atom i mitten); det enda utseendet sedan 2026-12-05 (v2, v4: arkiv/utseenden-fore-v5/)           // skärmsläckaren Kontrollrum (kontor/hud.js); byts under Hemskärm → Skärmsläckare         // filmtipsen kräver en TMDB-nyckel; slås på under Hemskärm om den läggs in
  c.ownInputs = {};          // PS5 på HDMI 4 gäller The Frame
  // Mobilen (koppla.js: mobilen som fjärrkontroll och tangentbord, bra för nyckeln), Sök, Ingångar, Genvägar; inga spel.
  // Hem först: knappen Google TV öppnar stickans egen startsida (Hem på fjärrkontrollen går till Kontor, HomeKeyService).
  // Starta om: laddar om appen med den senaste koden (efter en ändring i kontor/).
  c.buttons = ['home', 'restart', 'phone', 'search', 'inputs', 'shortcuts'];

  // O.R.T.I. (kontor/orti.js): rösten i kontrollrummet. Rösten kräver jobbappen 1.5.0 (android/OrtiVoice.java).
  c.orti = {name: 'Yuri'};

  // Trafikrutan: bil från jobbet (Palmbladsgatan 8) hem (Ritargatan 4B), koordinater från TomTom.
  c.traffic = {label: 'hem',
    from: [59.8600155, 17.7018762], to: [59.8731401, 17.6755244],
    days: [1, 2, 3, 4, 5], hours: [7, 18]};

  // Nyaste koden även utan omstart: när hemskärmen kommer tillbaka och sidan är äldre än en timme laddas den om.
  var loadedAt = Date.now();
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Date.now() - loadedAt > 3600000) location.reload();
  });

  // Tilläggen som bara laddas här, efter de andra skripten (samma ordning som kompis.js).
  document.addEventListener('DOMContentLoaded', function () {
    function add(src, done) { var s = document.createElement('script'); s.src = src; if (done) s.onload = done; document.body.appendChild(s); }
    function css(href) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); }
    if (!window.BarcaBox) add('barca.js');
    if (!window.Search) { css('search.css'); add('search.js'); }
    if (!window.IPTV) { css('iptv.css'); add('iptv.js'); }
    css('koppla.css');
    add('koppla.js');
    css('trafik.css');
    add('trafik.js');
    // Kontrollrum: skärmsläckaren och samma stil på hela startsidan (kontor/hudtheme.css, ringarna bakom).
    document.body.className += ' hud';
    css('hud.css');
    css('kommando.css');
    css('hudtheme.css');
    add('hud.js', function () { if (window.Hud) Hud.decorate(); });
    css('orti.css');
    add('fish.js');   // Fish Audio-rösten (Röstleverantör), via Yuris server proxy/fish; ingen nyckel på TV:n
    add('orti.js');
    add('kasta.js');  // Kasta från ORTI webb: Macens skärm i ett fönster ovanpå O.R.T.I. (webb/kasta.js)
    // O.R.T.I. Office v5 (docs/orti-office.md): kärnan först, sedan lägena, fokus, panelerna och sammanfattningarna,
    // i den ordningen (async = false: skripten körs i den ordning de läggs till).
    css('office.css');
    css('kodlas.css');
    // kodlas.js: kodlåset i Off Duty (efter lagen.js; fångar tangenterna före allt annat, i fångstfasen på window)
    var office = ['office.js', 'lagen.js', 'kodlas.js', 'fokus.js', 'rotation.js', 'agenda.js', 'uppdrag.js', 'arshjul.js', 'system.js', 'prestanda.js', 'briefing.js', 'kommando.js'];
    for (var oi = 0; oi < office.length; oi++) {
      var os = document.createElement('script');
      os.src = office[oi];
      os.async = false;
      document.body.appendChild(os);
    }
  });
})(window.CONFIG);
