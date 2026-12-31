/*
 * O.R.T.I. Hem: styrpanelen för hela huset (Home Assistant), för Paddan (plattan hemma). Laddas bara där
 * (android/padda.js); The Frame, projektorn och barnens LG har den inte, fast filen ligger i tv/.
 *
 *   utseende  Som Apples Hem-app i mörkt läge (2026-12-08): rutor med en rund symbol, namnet och läget; en ruta som är
 *             på blir ljus. Överst en rad med det viktigaste (lampor som lyser, det som spelas, dammsugaren).
 *             Inga skuggor eller oskärpa som kostar på plattans grafikkrets.
 *   koppling  Samma som Command Center Hemma: tv/hass.js med adressen och en långlivad token, från valvet (Valvet och
 *             kopplingar → TV:arna), O.R.T.I. Connect eller inskrivna i panelen när den inte är kopplad (connectForm).
 *             Sparas bara på plattan. Panelen håller anslutningen öppen.
 *   styrning  Symbolen i en ruta slår av och på direkt. Resten av rutan öppnar enhetens eget kort (openSheet):
 *               lampa        ljusstyrka (dra i stapeln), färgtemperatur och färg när lampan kan det
 *               TV/högtalare ström, volym (dra), ljud av, spela/pausa/nästa, källor och appar (select_source), och för
 *                            en TV med fjärrkontroll i Home Assistant (remote.<samma namn>): pilar, OK, Tillbaka, Hem,
 *                            kanal upp/ner (remote.send_command, Samsungs KEY_… eller Android TV:s DPAD_…)
 *               dammsugare   starta, pausa, docka, hitta, sugstyrka
 *               gardin       öppna, stoppa, stäng, läge (dra)
 *               fläkt        av/på och hastighet (dra)
 *             Scener och skript körs med en tryckning. Hass.call(domän, tjänst, data).
 *   idag      Överst (2026-12-09): vädret (SMHI om det finns, annars väderentiteten som finns) med prognosen för de
 *             närmaste timmarna (weather.get_forecasts), och kalendrarnas händelser i dag och i morgon
 *             (calendar.get_events), hämtade när panelen öppnas och var 15:e minut. Sedan Hemma: vilka som är hemma
 *             (person.*) och mobilernas batteri. Mediaspelare med bild (Spotify, Plex, Cast) visar omslaget i kortet.
 *   aldrig    Lås, larm, garage, portar och dörrar visas inte och styrs inte, inte ens via O.R.T.I. (Yuris regel).
 *   O.R.T.I.  Fältet till höger skickar texten till Home Assistants Assist (conversation/process), som går till
 *             Claude. Svaret visas i samtalet; samma samtal fortsätter tills panelen stängs.
 *   pek       Byggd för pekskärm. Tillbaka (Androids bakåtknapp) stänger kortet, lämnar textfältet eller stänger panelen.
 *   ugglan    (2026-12-09, Yuris skiss "vila och ugglan i hörnet") Ugglan Observatören (shared/uggla.js) sitter uppe till
 *             vänster i stället för rubriken. Ett tryck på den: O.R.T.I. lyssnar direkt (FMTVAndroid.hejOrtiNow i nya
 *             appen), annars textfältet. Läget syns som färg i ringen runt ugglan (samma färger som Hemskärm → Utseende,
 *             OrtiUgglaLage.farg), ingen lägestext.
 *   vila      Har ingen rört plattan på "Skärmsläckare efter" minuter (Prefs.saverAfter) blir panelen vila: en stor uggla,
 *             klockan, datum och vädret, nästa händelse och vilka som är hemma. Ett tryck var som helst eller Hej ORTI
 *             väcker: ugglan glider upp i hörnet och rutorna syns. Plattan startar i vila (android/padda.js).
 *             Medan panelen är öppen är vilan skärmsläckaren (home.js visar ingen annan över den).
 *             Ljus 3D har ingen skärmsläckare (2026-12-29): panelen går bara tillbaka till startsidan.
 *   en skärm  (CONFIG.hemstyrEnda, Paddan, 2026-12-09: "O.R.T.I. Hem är allt") My TV är ingen egen skärm: favoriterna
 *             (FreeMyTV.shelfApps), Sök, Alla appar, Inställningar och Starta om ligger under Appar i panelen, ingen My TV-knapp.
 *             Alla appar och Inställningar är hemskärmens fönster: panelen går undan medan de syns och android/padda.js
 *             tar fram den igen när de stängs. Tillbaka utan något öppet ger vilan i stället för att stänga panelen.
 *   hitta     Ett tryck på en person under Hemma spelar ett ljud på personens telefon via skriptet script.hitta_telefon
 *             i Home Assistant (person = personens id utan "person.", t.ex. yuri), samma skript som "Hej ORTI, var är
 *             … telefon". Finns inte skriptet säger rutan det.
 *
 *   anpassa   (2026-12-18, Yuri: "ändra utseende och plats") Knappen Anpassa överst: delarnas ordning (Idag, Appar,
 *             Hemma, Media, Belysning …) och vilka som syns, varje rutas plats, om den syns och ett eget namn, och
 *             utseendet (färg på rutor som är på, bakgrund, rutornas storlek). Sparas i Prefs 'hemstyr.anpassa' och
 *             följer med valvet (hemma.hemstyr.anpassa): samma på Paddan och i webbens Paddan-flik.
 *
 *   samlat    (2026-12-18, Yuri: "samlade rutor som Hemma") Under Idag visas en ruta per del (Hemma, Appar, Belysning,
 *             Media, Kameror, Säkerhet …) med en sammanfattning. Ett tryck öppnar delen i ett fönster med alla rutor;
 *             en enhets kort öppnas därifrån och Tillbaka/✕ går tillbaka till delen. Anpassa → Utseende → Visning:
 *             Samlade rutor (standard) eller Allt utfällt (som förut). O.R.T.I.-samtalet blir då också en ruta (O.R.T.I.)
 *             som öppnar samtalet i ett fönster, och rutorna får hela bredden; "Hej ORTI" öppnar fönstret själv.
 *   bilder    (2026-12-18) Skärmsläckaren (vilan) visar ett bildspel från Drive-mappen Paddan-bilder i helbild, en ny
 *             bild var 30:e sekund, med klockan, dagen och nästa händelse nere till vänster. Bilderna hämtas från
 *             webbappen i tools/paddan-bilder (Apps Script) vars adress ligger i valvet (hemma.bilder.url → Prefs
 *             'bilder.url'). Utan adress eller bilder: vilan som förut med den stora ugglan.
 *   kameror   camera.* (stillbild via Home Assistant, uppdateras var 5:e sekund i kortet) och Säkerhet: brand- och
 *             gasvarnare (binary_sensor med device_class smoke, carbon_monoxide, gas, heat), bara läsning. Syns när
 *             de finns i Home Assistant (Google Nest-integrationen, Nest Protect).
 *   gäst      (2026-12-19, Yuri: "en ruta för orti gäst wifi") Rutan Gäst-wifi: hur många som är anslutna (UniFi,
 *             sensor.o_r_t_i_gast_klienter) och ett tryck visar QR-koden (WIFI:…) med namn och lösenord, så att gäster
 *             ansluter med kameran. Namn och lösenord skrivs in i telefonens Paddan-flik (inte på plattan) och ligger i valvet (hemma.gast.namn,
 *             hemma.gast.losen → Prefs 'gast.namn', 'gast.losen'), aldrig i repot.
 *   påminn    (2026-12-19, Yuri: "när en kalenderbokning har påminnelser ska Orti ropa ut i paddan") Händelsen
 *             orti_paminnelse från automationen i Home Assistant (tools/ha/orti-paminnelse.yaml) sägs med O.R.T.I.:s röst
 *             och väcker skärmen; samma text går till Google-högtalarna från Home Assistant.
 *   kod       (2026-12-19) Anpassa → Utseende: en kod (fyra siffror, i hemstyr.anpassa och valvet) som Paddan frågar
 *             efter innan Anpassa öppnas. Starta om (laddar om My TV med den nyaste koden) står överst på startsidan.
 *   batteri   (2026-12-19) Paddans batteri i procent överst bredvid klockan (navigator.getBattery på Paddan, annars
 *             sensor.paddan_battery_level), grönt när den laddar och rött under 20 %.
 *   startsida (2026-12-19, Yuri: "kan vi göra så att det ser ut så här", bilden på Kontrollrummet) CONFIG.hemstyrStart
 *             'kontrollrum' (android/padda.js): Kontrollrummet är Paddans startsida, panelen har knappen Kontrollrum
 *             och ett tryck på vilan går tillbaka dit.
 *   stil      (2026-12-19, Yuri: "hur skulle den sidan [se ut] med den nya stilen" → "för in allt") Anpassa → Utseende →
 *             Stil: Standard eller Kontrollrum (klassen st-hud, hemstyr.css): Kontrollrummets mörka botten, avfasade ramar,
 *             rubriker i guld, det som är på med guldkant; på matchdag (body.h4-barca) blått, mörkrött och guld.
 *   kameror+  (2026-12-19) Kamerorna är alltid utfällda: en stor bild per kamera direkt i panelen (liveCams), också med
 *             samlade rutor; Nest-dörrklockan (Google Nest i Home Assistant) är camera.entre_entre.
 *   huset     (2026-12-19, Yuri: "husritningen visas på paddan") Rutan Huset öppnar lägenhetens planritning (SVG): rum
 *             med tänd lampa lyser gult, ett tryck på ett rum visar dess saker med Tänd/Släck rummet. Rummen är
 *             områdena i Home Assistant (config/area_registry, device_registry, entity_registry/list_for_display).
 *   kalender  (2026-12-19, Yuri: "klickar på kalendern så vill jag att den ska öppnas upp") Ett tryck på kalendern i
 *             Idag, eller på nästa händelse i vilan, öppnar fönstret Kalender: alla kalendrar de kommande 30 dagarna,
 *             dag för dag, med tid, plats och kalenderns namn och färg (calendar.get_events, hämtas var 5:e minut).
 *             Välj kalendrar (2026-12-31, Yuri: "välja vilka kalendrar som ska visas … samma kod som till anpassa"): de
 *             valda gäller hela panelen. De dolda sparas i hemstyr.anpassa.kal och valvet; en ny kalender syns från början.
 *
 *   ljus 3d   (2026-12-29, Yuri: "vi börjar med A") Stilen Ljus 3D: tv/hem3d.js ritar startsidan med lägenheten i 3D, vädret som
 *             rör sig och ugglan som hologram; allt annat (delarna, korten, vilan) är detsamma. Bilderna i tv/hem3d/.
 *
 * HemStyr.open({vila}), close(), isOpen(), vila(on). ES5.
 */
var HemStyr = (function () {
  'use strict';

  // Mappen som hemstyr.js laddades från (Paddan: tv/ via appens laddare; webben: samma): där ligger hus3d.js.
  var HS_BAS = (function () {
    try { var sc = document.currentScript && document.currentScript.src; return sc ? sc.replace(/[^\/]*$/, '') : ''; } catch (e) { return ''; }
  })();

  var root = null, opened = false, built = false, convId = null, busy = false, clockTimer = 0;
  var els = {}, sheetId = '', dragging = false;
  var info = {fc: null, fcId: '', cal: [], at: 0, busy: false};   // prognosen och kalendern (fetchInfo)
  var owl = {view: null, host: null, ring: null, mode: '', color: '', timer: 0};   // ugglan i hörnet / i vilan
  var vila = {on: false, hem: false, layer: null, touched: Date.now()};
  var ringing = {};   // person → tid då telefonen började ringa (rutans text)
  var NEVER = /^(lock|alarm_control_panel)\./;
  var NEVER_CLASS = /^(garage|garage_door|door|gate)$/;
  var SHOW = /^(light|media_player|vacuum|fan|scene|script|cover|camera|binary_sensor)\./;
  var SAFETY = /^(smoke|carbon_monoxide|gas|heat)$/;   // brand- och gasvarnare (Säkerhet)

  // Symbolerna (24 × 24, fylls med textfärgen), enkla former i samma stil som Apples.
  var ICON = {
    light: '<path d="M12 2.5a6.5 6.5 0 0 0-3.9 11.7c.6.5.9 1.1.9 1.8V17h6v-1c0-.7.3-1.3.9-1.8A6.5 6.5 0 0 0 12 2.5z"/><rect x="9" y="18.2" width="6" height="1.6" rx=".8"/><rect x="10" y="20.6" width="4" height="1.4" rx=".7"/>',
    tv: '<rect x="2" y="4" width="20" height="13" rx="2.2"/><rect x="8" y="18.6" width="8" height="1.8" rx=".9"/>',
    speaker: '<path d="M7 2.5h10a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zm5 9a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm0-6a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z" fill-rule="evenodd"/>',
    vacuum: '<path d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm0 4.5a5 5 0 1 0 0 10 5 5 0 0 0 0-10zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4z" fill-rule="evenodd"/>',
    fan: '<path d="M12 10.2c-.3-3.4.6-7.2 3.6-7.2 2.6 0 3.2 3.4.6 5.6-1.2 1-2.6 1.6-4.2 1.6zm1.8 1.8c3.4-.3 7.2.6 7.2 3.6 0 2.6-3.4 3.2-5.6.6-1-1.2-1.6-2.6-1.6-4.2zm-3.6 0c.3 3.4-.6 7.2-3.6 7.2-2.6 0-3.2-3.4-.6-5.6 1.2-1 2.6-1.6 4.2-1.6zm0-1.8C6.8 10.5 3 9.6 3 6.6 3 4 6.4 3.4 8.6 6c1 1.2 1.6 2.6 1.6 4.2zM12 10.4a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z"/>',
    cover: '<rect x="3" y="3" width="18" height="2.4" rx="1.2"/><rect x="4.5" y="7" width="15" height="2" rx="1"/><rect x="4.5" y="10.6" width="15" height="2" rx="1"/><rect x="4.5" y="14.2" width="15" height="2" rx="1"/><rect x="11.2" y="17" width="1.6" height="4" rx=".8"/>',
    scene: '<path d="M12 2.5l2.3 5.7 5.7 2.3-5.7 2.3L12 18.5l-2.3-5.7L4 10.5l5.7-2.3zM18.5 15l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>',
    power: '<path d="M11 2.5h2v9h-2z"/><path d="M7.1 5.4l1.4 1.4a6.5 6.5 0 1 0 7 0l1.4-1.4A8.5 8.5 0 1 1 7.1 5.4z"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    pause: '<rect x="6" y="4.5" width="4.2" height="15" rx="1.2"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2"/>',
    prev: '<rect x="4.5" y="5" width="2.4" height="14" rx="1"/><path d="M19.5 5v14L8.5 12z"/>',
    next: '<rect x="17.1" y="5" width="2.4" height="14" rx="1"/><path d="M4.5 5v14l11-7z"/>',
    vol: '<path d="M3.5 9h4l5-4.5v15l-5-4.5h-4z"/><path d="M15.5 8.2a5 5 0 0 1 0 7.6l-1.3-1.4a3 3 0 0 0 0-4.8z"/>',
    mute: '<path d="M3.5 9h4l5-4.5v15l-5-4.5h-4z"/><path d="M15.3 9.1l1.4-1.4 2.2 2.2 2.2-2.2 1.4 1.4-2.2 2.2 2.2 2.2-1.4 1.4-2.2-2.2-2.2 2.2-1.4-1.4 2.2-2.2z"/>',
    home: '<path d="M12 3l9 7.6-1.3 1.5-1.2-1V20h-5v-5.5h-3V20h-5v-8.9l-1.2 1L3 10.6z"/>',
    back: '<path d="M9.5 5L3 11.5 9.5 18v-4.2c4.5 0 7.6 1.4 10 4.7-.9-4.8-3.8-9-10-9.6z"/>',
    menu: '<rect x="4" y="6" width="16" height="2.2" rx="1.1"/><rect x="4" y="11" width="16" height="2.2" rx="1.1"/><rect x="4" y="16" width="16" height="2.2" rx="1.1"/>',
    up: '<path d="M12 6l7 8-1.6 1.4L12 9.2l-5.4 6.2L5 14z"/>',
    down: '<path d="M12 18l-7-8 1.6-1.4 5.4 6.2 5.4-6.2L19 10z"/>',
    info: '<path d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm-1.2 8v7h2.4v-7zm1.2-4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z" fill-rule="evenodd"/>',
    dock: '<path d="M12 3l9 7.6-1.3 1.5-1.2-1V20h-13v-8.9l-1.2 1L3 10.6z"/>',
    locate: '<path d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm0 2.2a7.3 7.3 0 1 0 0 14.6 7.3 7.3 0 0 0 0-14.6zm0 3.8a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z" fill-rule="evenodd"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    person: '<path d="M12 3a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9zm0 10.5c4.8 0 8.5 2.4 8.5 5.5v2H3.5v-2c0-3.1 3.7-5.5 8.5-5.5z"/>',
    sun: '<path d="M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10z"/><path d="M11 1.5h2v3h-2zm0 18h2v3h-2zM1.5 11h3v2h-3zm18 0h3v2h-3zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4zm12.1 12.1l1.4-1.4 2.1 2.1-1.4 1.4zM4.2 18.4l2.1-2.1 1.4 1.4-2.1 2.1zM16.3 6.3l2.1-2.1 1.4 1.4-2.1 2.1z"/>',
    moon: '<path d="M14.5 2.5A9.5 9.5 0 1 0 21.5 15 7.5 7.5 0 0 1 14.5 2.5z"/>',
    cloud: '<path d="M7 19a5 5 0 0 1-.6-10 6.5 6.5 0 0 1 12.4 2A4 4 0 0 1 18 19z"/>',
    partly: '<path d="M8.5 3.5a4.5 4.5 0 0 1 4.3 3.1A6.5 6.5 0 0 0 7.6 10 5 5 0 0 0 4.3 11.2 4.5 4.5 0 0 1 8.5 3.5z"/><path d="M9 20a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.4 1.8A3.6 3.6 0 0 1 19.2 20z"/>',
    rain: '<path d="M7 15a5 5 0 0 1-.6-10 6.5 6.5 0 0 1 12.4 2A4 4 0 0 1 18 15z"/><path d="M8 17l1.6 1-1.6 3-1.6-1zm5 0l1.6 1-1.6 3-1.6-1zm5 0l1.6 1-1.6 3-1.6-1z"/>',
    snow: '<path d="M7 14a5 5 0 0 1-.6-10 6.5 6.5 0 0 1 12.4 2A4 4 0 0 1 18 14z"/><circle cx="8" cy="18" r="1.4"/><circle cx="12" cy="20.5" r="1.4"/><circle cx="16" cy="18" r="1.4"/>',
    storm: '<path d="M7 14a5 5 0 0 1-.6-10 6.5 6.5 0 0 1 12.4 2A4 4 0 0 1 18 14z"/><path d="M12.5 14l-3 5h2.5l-1 4 4-6h-2.5l1.5-3z"/>',
    fog: '<rect x="3" y="7" width="18" height="2" rx="1"/><rect x="5" y="11" width="14" height="2" rx="1"/><rect x="3" y="15" width="18" height="2" rx="1"/>',
    bolt: '<path d="M13.6 2L5 13.4h5.6L9.2 22 19 9.8h-6z"/>',
    outlet: '<path d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zM8.3 10.3a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4zm7.4 0a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4z" fill-rule="evenodd"/>',
    switch: '<path d="M7 2.5h10A2.5 2.5 0 0 1 19.5 5v14a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 19V5A2.5 2.5 0 0 1 7 2.5zM8 6v6h8V6z" fill-rule="evenodd"/>',
    fuse: '<path d="M5.5 2.5h13A2 2 0 0 1 20.5 4.5v15a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zM7 7v10h2.5V7zm3.8 0v10h2.5V7zm3.7 0v10H17V7z" fill-rule="evenodd"/>',
    router: '<path d="M16 4.5h2V13h1a2.5 2.5 0 0 1 2.5 2.5v2A2.5 2.5 0 0 1 19 20H5a2.5 2.5 0 0 1-2.5-2.5v-2A2.5 2.5 0 0 1 5 13h11zM6.5 15.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6zm4 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z" fill-rule="evenodd"/>',
    lan: '<path d="M4 4h16v13h-3v3H7v-3H4zm3.5 2.5v4h1.8v-4zm3.6 0v4h1.8v-4zm3.6 0v4h1.8v-4z" fill-rule="evenodd"/>',
    brush: '<path d="M20.6 3.4a1.9 1.9 0 0 0-2.7 0l-8.3 8.7 2.5 2.5 8.6-8.4a2 2 0 0 0-.1-2.8zM8.4 13.4c-2 0-3.5 1.5-3.5 3.6 0 1.3-.8 2.2-2.1 2.5 1.2 1 2.7 1.5 4.2 1.5 2.5 0 4.6-1.7 4.6-4.2z"/>',
    search: '<path d="M10.5 3a7.5 7.5 0 0 1 6 12l4.5 4.5-1.5 1.5-4.5-4.5A7.5 7.5 0 1 1 10.5 3zm0 2.2a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6z" fill-rule="evenodd"/>',
    ropa: '<path d="M17.5 3.2v14.6l-7-3.3H9.2l1.3 5.2a1 1 0 0 1-1 1.3H7.4a1 1 0 0 1-1-.8L5.2 14.3A4 4 0 0 1 6 6.5h4.5z"/><path d="M19.2 7.6a3.2 3.2 0 0 1 0 5.8z"/>',
    lista: '<path d="M4.2 5.2l1.4 1.4 2.6-2.8 1.3 1.2-3.8 4.1-2.8-2.6zm0 7l1.4 1.4 2.6-2.8 1.3 1.2-3.8 4.1-2.8-2.6z"/><rect x="11.5" y="5.4" width="9.5" height="2.2" rx="1.1"/><rect x="11.5" y="12.2" width="9.5" height="2.2" rx="1.1"/><circle cx="6" cy="19.4" r="1.7"/><rect x="11.5" y="18.3" width="9.5" height="2.2" rx="1.1"/>',
    grid: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
    gear: '<path d="M10.3 2.5h3.4l.5 2.6 1.6.9 2.5-.9 1.7 2.9-2 1.7v1.9l2 1.7-1.7 2.9-2.5-.9-1.6.9-.5 2.6h-3.4l-.5-2.6-1.6-.9-2.5.9-1.7-2.9 2-1.7v-1.9l-2-1.7 1.7-2.9 2.5.9 1.6-.9zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" fill-rule="evenodd"/>',
    restart: '<path d="M12 4a8 8 0 1 1-7.7 10.1l2.1-.6A5.8 5.8 0 1 0 8.2 7.6L10.5 10H4V3.5l2.6 2.6A8 8 0 0 1 12 4z"/>',
    bell: '<path d="M12 2.5a1.5 1.5 0 0 1 1.5 1.5v.7A6 6 0 0 1 18 10.6V15l2 2.5V19H4v-1.5L6 15v-4.4a6 6 0 0 1 4.5-5.9V4A1.5 1.5 0 0 1 12 2.5zM9.6 20.3h4.8a2.4 2.4 0 0 1-4.8 0z"/>',
    calendar: '<path d="M7 2.5h2v2h6v-2h2v2h1.5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2H7zm-1.5 7v10h13v-10z" fill-rule="evenodd"/>',
    camera: '<path d="M3 7.5a2 2 0 0 1 2-2h9.5a2 2 0 0 1 2 2v1.7l4.5-2.7v11l-4.5-2.7v1.7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    wifi: '<path d="M12 18.2a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8zM12 13c2 0 3.8.8 5.1 2.1l-1.6 1.6A5 5 0 0 0 12 15.2a5 5 0 0 0-3.5 1.5l-1.6-1.6A7.2 7.2 0 0 1 12 13zm0-4.6c3.3 0 6.3 1.3 8.5 3.5l-1.6 1.6A9.8 9.8 0 0 0 12 10.6a9.8 9.8 0 0 0-6.9 2.9l-1.6-1.6A12 12 0 0 1 12 8.4zm0-4.6c4.6 0 8.7 1.8 11.8 4.8l-1.6 1.6A14.2 14.2 0 0 0 12 6a14.2 14.2 0 0 0-10.2 4.2L.2 8.6A16.4 16.4 0 0 1 12 3.8z"/>',
    smoke: '<path d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 0 1 0-19zm0 3a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zm0 3.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" fill-rule="evenodd"/>',
    people: '<path d="M9 4a3.8 3.8 0 1 1 0 7.6A3.8 3.8 0 0 1 9 4zm7.5 1.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM9 13c4 0 7 2 7 4.6V20H2v-2.4C2 15 5 13 9 13zm8.3.4c2.6.3 4.7 1.9 4.7 4V20h-4.4v-2.4c0-1.6-.8-3-2.1-4z"/>',
    chat: '<path d="M12 3c5.2 0 9.5 3.6 9.5 8s-4.3 8-9.5 8c-1 0-2-.1-2.9-.4L4.5 21l1.2-3.9C3.8 15.6 2.5 13.4 2.5 11c0-4.4 4.3-8 9.5-8z"/>',
    apps: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>'
  };
  function svg(k) { return '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor">' + (ICON[k] || ICON.scene) + '</svg>'; }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function attr(s) { return (s && s.attributes) || {}; }
  function realName(s) { return attr(s).friendly_name || s.entity_id; }
  /** Namnet i panelen: ett eget namn från Anpassa, annars Home Assistants. */
  function name(s) { var n = cfg().namn[s.entity_id]; return n || realName(s); }
  function domain(id) { return id.split('.')[0]; }
  function allowed(s) {
    if (!s || !SHOW.test(s.entity_id) || NEVER.test(s.entity_id)) return false;
    if (s.entity_id === 'script.hitta_telefon') return false;   // körs från Hemma (personerna) och rösten, ingen egen ruta
    if (s.state === 'unavailable') return false;
    if (domain(s.entity_id) === 'binary_sensor' && !SAFETY.test(attr(s).device_class || '')) return false;
    if (domain(s.entity_id) === 'camera' && /artwork/i.test(s.entity_id)) return false;   // The Frames konstbild
    if (domain(s.entity_id) === 'cover') {
      var dc = attr(s).device_class || '';
      if (!dc || NEVER_CLASS.test(dc)) return false;   // bara gardiner, persienner och markiser
    }
    return true;
  }
  function byName(a, b) { return name(a).localeCompare(name(b), 'sv'); }
  function pct(s) { var b = attr(s).brightness; return b ? Math.round(b / 2.55) : 0; }
  function call(d, svc, data) { if (window.Hass) Hass.call(d, svc, data); }
  function state(id) { return window.Hass ? Hass.state(id) : null; }

  var STATE_SV = {on: 'På', off: 'Av', playing: 'Spelar', paused: 'Pausad', idle: 'Väntar', standby: 'Vilar',
    docked: 'Dockad', cleaning: 'Städar', returning: 'På väg hem', error: 'Fel', unknown: '–', open: 'Öppen', closed: 'Stängd',
    opening: 'Öppnas', closing: 'Stängs', buffering: 'Laddar'};
  function sv(st) { return STATE_SV[st] || st; }

  /** Vilken sorts enhet (symbol och färg): light, tv, speaker, vacuum, fan, cover, scene. */
  function kind(s) {
    var d = domain(s.entity_id);
    if (d === 'media_player') return attr(s).device_class === 'tv' || remoteFor(s) || /\b(tv|frame)\b/i.test(realName(s)) ? 'tv' : 'speaker';
    if (d === 'script') return 'scene';
    if (d === 'binary_sensor') return 'smoke';
    return d;
  }
  function isOn(s) {
    var d = domain(s.entity_id);
    if (d === 'media_player') return s.state !== 'off' && s.state !== 'standby' && s.state !== 'unknown';
    if (d === 'vacuum') return s.state === 'cleaning' || s.state === 'returning';
    if (d === 'cover') return s.state === 'open' || s.state === 'opening';
    if (d === 'camera') return false;
    return s.state === 'on';
  }
  function statusText(s) {
    var a = attr(s), d = domain(s.entity_id);
    if (d === 'light') return s.state === 'on' ? (pct(s) ? pct(s) + ' %' : 'På') : 'Av';
    if (d === 'media_player') {
      if (!isOn(s)) return 'Av';
      if (a.media_title) return (a.media_artist ? a.media_artist + ' – ' : '') + a.media_title;
      return a.app_name || a.source || sv(s.state);
    }
    if (d === 'vacuum') return sv(s.state) + (a.battery_level ? ' · ' + a.battery_level + ' %' : '');
    if (d === 'cover') return a.current_position !== undefined && s.state === 'open' ? a.current_position + ' % öppen' : sv(s.state);
    if (d === 'fan') return s.state === 'on' ? (a.percentage ? a.percentage + ' %' : 'På') : 'Av';
    if (d === 'binary_sensor') return s.state === 'on' ? 'LARM!' : 'Allt lugnt';
    if (d === 'camera') return s.state === 'streaming' ? 'Direkt' : s.state === 'recording' ? 'Spelar in' : 'Kamera';
    if (d === 'script') return 'Skript';
    if (d === 'scene') return 'Scen';
    return sv(s.state);
  }

  /** TV:ns fjärrkontroll i Home Assistant: remote.<samma namn som mediaspelaren> (Samsung, Android TV). */
  function remoteFor(s) {
    if (!s || domain(s.entity_id) !== 'media_player') return null;
    var r = state('remote.' + s.entity_id.split('.')[1]);
    return r && r.state !== 'unavailable' ? r : null;
  }

  // MARK: - Bygga

  function build() {
    if (built) return;
    built = true;
    root = el('div', 'hemstyr');
    root.id = 'hemstyr';

    var top = el('div', 'hs-top');
    var brand = el('div', 'hs-brand' + (window.OrtiUggla ? ' med-uggla' : ''));
    brand.appendChild(el('div', 'hs-kicker', 'O.R.T.I.'));
    var line = el('div', 'hs-line');
    line.appendChild(el('span', 'hs-title', 'Hem'));
    els.status = el('span', 'hs-status', '');
    line.appendChild(els.status);
    brand.appendChild(line);
    top.appendChild(brand);
    var acts = el('div', 'hs-acts');
    els.batt = el('span', 'hs-pbatt', '');   // Paddans batteri (2026-12-19)
    acts.appendChild(els.batt);
    els.clock = el('span', 'hs-clock', '');
    acts.appendChild(els.clock);
    acts.appendChild(button('hs-btn', 'Släck allt', function () {
      var list = window.Hass ? Hass.all() : [];
      for (var i = 0; i < list.length; i++) if (domain(list[i].entity_id) === 'light' && list[i].state === 'on' && allowed(list[i])) call('light', 'turn_off', {entity_id: list[i].entity_id});
    }));
    acts.appendChild(button('hs-btn', 'Starta om', omstart));   // på startsidan (Yuri 2026-12-19)
    acts.appendChild(button('hs-btn', 'Anpassa', anpassaMedKod));
    if (!enda()) acts.appendChild(button('hs-btn hs-tv', kontrollrum() ? 'Kontrollrum' : 'My TV', close));
    top.appendChild(acts);
    root.appendChild(top);

    els.chips = el('div', 'hs-chips');
    root.appendChild(els.chips);

    var body = el('div', 'hs-body');
    els.grid = el('div', 'hs-grid');
    body.appendChild(els.grid);

    var chat = el('div', 'hs-chat');
    els.chat = chat;
    els.body = body;
    var head = el('div', 'hs-head');
    head.appendChild(el('span', 'hs-orb'));
    head.appendChild(el('span', '', 'O.R.T.I.'));
    els.hint = el('span', 'hs-hint', '');   // Hej ORTI: "Säg Hej ORTI" eller varför den inte lyssnar
    head.appendChild(els.hint);
    els.head = head;
    hejStatus();
    chat.appendChild(head);
    els.log = el('div', 'hs-log');
    say('orti', 'Hej! Säg vad du vill göra i huset, till exempel "tänd köksbänken" eller "starta dammsugaren".');
    chat.appendChild(els.log);
    var form = el('div', 'hs-form');
    els.input = el('input', 'hs-input');
    els.input.type = 'text';
    els.input.placeholder = 'Fråga O.R.T.I. …';
    els.input.setAttribute('enterkeyhint', 'send');
    els.input.onkeydown = function (e) { if (e.keyCode === 13) { e.preventDefault(); send(); } };
    form.appendChild(els.input);
    var go = button('hs-send', '', send);
    go.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor"><path d="M12 4l7 7-1.4 1.4L13 7.8V20h-2V7.8l-4.6 4.6L5 11z"/></svg>';
    form.appendChild(go);
    chat.appendChild(form);
    body.appendChild(chat);
    root.appendChild(body);

    buildVila();

    // Enhetens kort (openSheet): ovanpå panelen, en tryckning utanför stänger det.
    els.sheet = el('div', 'hs-sheet');
    els.sheet.onclick = function (e) { if (e.target === els.sheet) closeSheet(); };
    els.card = el('div', 'hs-card');
    els.sheet.appendChild(els.card);
    root.appendChild(els.sheet);

    buildOwl();
    // Varje beröring räknas (vilan kommer efter "Skärmsläckare efter" minuter utan beröring).
    var touched = function () { vila.touched = Date.now(); vila.hem = false; };
    root.addEventListener('touchstart', touched, true);
    root.addEventListener('mousedown', touched, true);
    root.addEventListener('keydown', touched, true);

    // Tangenterna i panelen (textfältet) ska inte nå hemskärmen (home.js lyssnar på document).
    root.addEventListener('keydown', function (e) { e.stopPropagation(); }, false);
    root.addEventListener('keyup', function (e) { e.stopPropagation(); }, false);
    document.body.appendChild(root);
    look();
    if (window.Hass) Hass.onChange(paminnLyssna);
    if (window.Hass) Hass.onChange(function () { if (!batt.live) drawBatt(); });   // kalenderns påminnelser (orti_paminnelse)
    if (window.Hass) Hass.onChange(function () { if (opened) { render(); if (sheetId && !dragging) drawSheet(); else if (grp.key && !sheetId && !(grp.key === 'gast' && gastAndra)) drawGroup(); } });
  }

  // MARK: - En skärm: My TV:s appar i panelen (CONFIG.hemstyrEnda)

  function enda() { return typeof CONFIG !== 'undefined' && !!CONFIG.hemstyrEnda; }
  /** Kontrollrummet är startsidan (CONFIG.hemstyrStart, Paddan 2026-12-19): panelen öppnas med en knapp och stängs dit. */
  function kontrollrum() { return typeof CONFIG !== 'undefined' && CONFIG.hemstyrStart === 'kontrollrum'; }
  /** Hemskärmens fönster (Alla appar, Inställningar) ligger under panelen: panelen går undan, padda.js tar fram den igen. */
  function leaveTo(fn) { close(); try { fn(); } catch (e) {} }
  function apps() {
    var F = window.FreeMyTV;
    if (!enda() || !F || !F.shelfApps) return;
    var list = F.shelfApps().filter(function (a) { return a && a.id !== 'orti.hem'; });
    var h = el('div', 'hs-sec', 'Appar');
    h.setAttribute('data-t', 'Appar');
    els.grid.appendChild(h);
    var row = el('div', 'hs-apps');
    function item(title, fn, paint) {
      var b = button('hs-app', '', fn);
      var ic = el('div', 'hs-app-ic');
      b.appendChild(ic);
      b.appendChild(el('div', 'hs-app-n', title));
      row.appendChild(b);
      paint(ic);
    }
    for (var i = 0; i < list.length; i++) (function (a) {
      item(a.title, function () { F.openApp(a); }, function (ic) { try { F.face(a, ic, 18); } catch (e) { ic.textContent = a.title; } });
    })(list[i]);
    function sym(k) { return function (ic) { ic.className += ' sym'; ic.innerHTML = svg(k); }; }
    if (window.Search) item('Sök', function () { Search.open(); }, sym('search'));
    if (F.openApps) item('Alla appar', function () { leaveTo(F.openApps); }, sym('grid'));
    if (F.openSettings) item('Inställningar', function () { leaveTo(F.openSettings); }, sym('gear'));
    // Starta om (som knappen på hemskärmen): laddar om appen, som då hämtar senaste koden från GitHub.
    item('Starta om', function () { if (F.toast) F.toast('Startar om…'); setTimeout(function () { location.reload(); }, 400); }, sym('restart'));
    els.grid.appendChild(row);
  }

  // MARK: - Ugglan och vilan (2026-12-09)

  var LAGE = {listening: 'lyssnar', thinking: 'tanker', speaking: 'pratar', error: 'fel'};
  function lite() { return typeof Prefs !== 'undefined' && Prefs.holoQuality && Prefs.holoQuality() === 'lite'; }

  /** Ugglan: en enda (sparar grafikkretsen), som flyttas mellan vilan (stor, i mitten) och hörnet. */
  function buildOwl() {
    if (!window.OrtiUggla) return;
    owl.host = el('div', 'hs-owl horn');
    owl.host.setAttribute('role', 'button');
    owl.host.setAttribute('aria-label', 'Prata med O.R.T.I.');
    owl.ring = el('div', 'hs-owl-ring');
    owl.host.appendChild(owl.ring);
    var spot = el('div', 'hs-owl-spot');
    owl.host.appendChild(spot);
    owl.view = OrtiUggla.mount(spot, {detail: 'tv', shown: false, calm: lite});
    owl.host.onclick = function (e) {
      if (e) e.stopPropagation();
      if (vila.on) { setVila(false); return; }
      talk();
    };
    root.appendChild(owl.host);
  }

  /** Ett tryck på ugglan: lyssna direkt (nya appen), annars skriv i O.R.T.I.-fältet. */
  function talk() {
    var ok = false;
    try { ok = !!(window.FMTVAndroid && FMTVAndroid.hejOrtiNow && FMTVAndroid.hejOrtiNow()); } catch (e) {}
    if (hem3dPa()) { Hem3D.holo(true); return; }   // ugglan som hologram; med mikrofonen lyssnar den redan
    if (!ok && els.input) {
      if (chatSamlad() && grp.key !== 'orti') openGroup('orti');
      try { els.input.focus(); } catch (e2) {}
    }
  }

  /** Ugglans läge följer kärnan (karna.js: rösten, Hej ORTI); färgen i ringen som Hemskärm → Utseende. */
  function owlStep() {
    if (!owl.view || window.PaddanSvart) return;   // Paddans skärm är svart (rörelsevakten, nattläget): inget att rita
    var k = window.OrtiKarna && OrtiKarna.state ? OrtiKarna.state() : 'idle';
    var m = LAGE[k] || 'redo';
    if (m !== owl.mode) { owl.mode = m; owl.view.set(m, ''); }
    var c = window.OrtiUgglaLage && OrtiUgglaLage.farg ? OrtiUgglaLage.farg(m) : '';
    if (c && c !== owl.color) { owl.color = c; owl.ring.style.borderColor = c; owl.ring.style.color = c; }
    owl.view.show(opened);
    // Vilan kommer när ingen rört plattan på en stund, inget kort är öppet och O.R.T.I. inte pratar.
    if (vila.on && utanVila()) setVila(true);   // startbilden går undan när lägenheten är klar
    if (opened && !vila.on && !vila.hem && !sheetId && !voice.run && !(window.Hem3D && Hem3D.oppet() === 'holo') && k === 'idle' && Date.now() - vila.touched > vilaAfter()) setVila(true);
    if (vila.on) drawVila();
  }
  /** Ljus 3D har ingen skärmsläckare (Yuri 2026-12-29: "vi behöver ingen skärmsläckare"): efter samma stund går panelen
   *  bara tillbaka till startsidan (vila.hem). Tills lägenheten är laddad och Home Assistant svarat syns ugglan som startbild. */
  function utanVila() { return hem3dPa() && !kontrollrum(); }
  function vilaAfter() {
    var m = typeof Prefs !== 'undefined' && Prefs.saverAfter ? Prefs.saverAfter() : 5;
    return Math.max(1, m) * 60000;
  }

  // MARK: - Bildspelet i vilan (Drive-mappen Paddan-bilder via tools/paddan-bilder)

  var bild = {a: null, b: null, list: [], at: 0, i: 0, timer: 0, busy: false, shown: false, front: 'a'};
  var BILD_MS = 30000, LISTA_MS = 30 * 60000;
  function bildUrl() {
    var u = '';
    try { u = String((JSON.parse(localStorage.getItem('fmtv.prefs')) || {})['bilder.url'] || '').trim(); } catch (e) { u = ''; }
    return /^https:\/\/script\.google(usercontent)?\.com\//.test(u) ? u : '';
  }
  function bildGet(params, done) {
    var u = bildUrl();
    if (!u) { done(null); return; }
    var x = new XMLHttpRequest();
    x.open('GET', u + (u.indexOf('?') >= 0 ? '&' : '?') + params, true);
    x.timeout = 30000;
    x.onload = function () { var j = null; try { j = JSON.parse(x.responseText); } catch (e) { j = null; } done(j && !j.fel ? j : null); };
    x.onerror = x.ontimeout = function () { done(null); };
    x.send();
  }
  function bildStart() {
    clearInterval(bild.timer);
    if (!bildUrl()) { bildShown(false); return; }
    bildNext();
    bild.timer = setInterval(bildNext, BILD_MS);
  }
  function bildStop() {
    clearInterval(bild.timer);
    bild.timer = 0;
  }
  function bildShown(on) {
    bild.shown = on;
    if (root) root.className = root.className.replace(/ bild\b/g, '') + (on && vila.on ? ' bild' : '');
  }
  /** Nästa bild: listan hämtas när den är äldre än en halvtimme; bilden laddas dold och tonas sedan fram. */
  function bildNext() {
    if (bild.busy || !vila.on || window.PaddanSvart) return;
    if (!bild.list.length || Date.now() - bild.at > LISTA_MS) {
      bild.busy = true;
      bildGet('a=lista', function (j) {
        bild.busy = false;
        bild.at = Date.now();
        bild.list = j && j.bilder ? j.bilder : bild.list;
        if (bild.list.length) bildNext(); else bildShown(false);
      });
      return;
    }
    var it = bild.list[bild.i++ % bild.list.length];
    bild.busy = true;
    bildGet('a=bild&id=' + encodeURIComponent(it.id), function (j) {
      bild.busy = false;
      if (!j || !j.data || !vila.on) return;
      var back = bild.front === 'a' ? bild.b : bild.a, front = bild.front === 'a' ? bild.a : bild.b;
      back.onload = function () {
        back.className = 'hs-v-ph on';
        front.className = 'hs-v-ph';
        bild.front = bild.front === 'a' ? 'b' : 'a';
        bildShown(true);
      };
      back.src = 'data:' + (j.typ || 'image/jpeg') + ';base64,' + j.data;
    });
  }

  function buildVila() {
    var v = el('div', 'hs-vila');
    bild.a = el('img', 'hs-v-ph');
    bild.b = el('img', 'hs-v-ph');
    v.appendChild(bild.a);
    v.appendChild(bild.b);
    v.appendChild(el('div', 'hs-v-shade'));
    v.setAttribute('role', 'button');
    v.setAttribute('aria-label', 'Väck O.R.T.I. Hem');
    els.vClock = el('div', 'hs-v-clock', '');
    els.vDay = el('div', 'hs-v-day', '');
    els.vNext = el('div', 'hs-v-next', '');
    els.vHome = el('div', 'hs-v-home', '');
    els.vHint = el('div', 'hs-v-hint', 'Tryck var som helst eller säg "Hej ORTI"');
    var txt = el('div', 'hs-v-txt');
    txt.appendChild(els.vClock);
    txt.appendChild(els.vDay);
    txt.appendChild(els.vNext);
    txt.appendChild(els.vHome);
    v.appendChild(txt);
    v.appendChild(els.vHint);
    // Kontrollrummet som startsida (Paddan, 2026-12-19): ett tryck på vilan går tillbaka dit, inte till panelen.
    v.onclick = function (e) { if (e) e.stopPropagation(); if (kontrollrum()) close(); else setVila(false); };
    els.vNext.onclick = function (e) {
      if (e) e.stopPropagation();
      setVila(false);
      if (calendars().length) openGroup('kalender');
    };
    vila.layer = v;
    root.appendChild(v);
  }

  var DAGAR = ['Söndag', 'Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag'];
  var MAN = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
  function drawVila() {
    if (!els.vClock) return;
    var d = new Date();
    els.vClock.textContent = hhmm(d);
    var day = DAGAR[d.getDay()] + ' ' + d.getDate() + ' ' + MAN[d.getMonth()];
    var wid = weatherId(), w = wid ? state(wid) : null;
    if (w) {
      var a = attr(w);
      day += ' · ' + (a.temperature !== undefined ? Math.round(a.temperature) + '° ' : '') + (WX_SV[w.state] || w.state).toLowerCase();
    }
    els.vDay.textContent = day;
    var next = '', evs = synliga(info.cal);
    for (var j = 0; j < evs.length; j++) {
      var end = new Date(evs[j].end);
      if (!isNaN(end.getTime()) && String(evs[j].end).length > 10 && end.getTime() < Date.now()) continue;
      next = whenText(evs[j]) + '  ' + (evs[j].summary || 'Händelse');
      break;
    }
    els.vNext.textContent = next;
    var all = window.Hass && Hass.status() === 'ok' ? Hass.all() : [], home = [];
    for (var i = 0; i < all.length; i++) if (domain(all[i].entity_id) === 'person' && all[i].state === 'home') home.push(name(all[i]));
    home.sort(function (x, y) { return x.localeCompare(y, 'sv'); });
    els.vHome.textContent = home.length ? 'Hemma: ' + home.join(', ') : '';
    var hs = voice.state;
    var mal = kontrollrum() ? 'för Kontrollrummet' : 'för att visa huset';
    els.vHint.textContent = hs === 'lyssnar' ? 'Tryck var som helst eller säg "' + voice.word + '"' : 'Tryck var som helst ' + mal;
  }

  /** Vila på eller av. Av: ugglan glider upp i hörnet och rutorna syns (direkt med grafiken Superlätt). */
  function setVila(on) {
    if (!root) return;
    on = !!on && opened;
    vila.hem = on && utanVila();
    if (vila.hem) { closeSheet(true); Hem3D.stang(); try { els.input.blur(); } catch (e) {} on = false; }
    vila.on = on;
    if (!on) vila.touched = Date.now();
    else { closeSheet(true); if (window.Hem3D) Hem3D.stang(); try { els.input.blur(); } catch (e) {} drawVila(); }
    root.className = 'hemstyr on' + (on ? ' vilar' : '') + (lite() ? ' lite' : '') + (on && bild.shown ? ' bild' : '');
    look();
    if (on && cfg().stil !== 'hem3d') bildStart(); else bildStop();
    if (owl.host) {
      owl.host.className = 'hs-owl ' + (on ? 'stor' : 'horn');
      // Ritytan följer storleken: när flytten är klar (0,6 s), direkt i Superlätt.
      setTimeout(function () { if (owl.view) owl.view.resize(); }, lite() ? 0 : 650);
    }
  }

  /** Hemma: ett tryck på en person ringer personens telefon (script.hitta_telefon, samma som rösten). */
  function ringPhone(p) {
    var key = p.entity_id.split('.')[1];
    if (!state('script.hitta_telefon')) { ringing[key] = -1; render(); setTimeout(function () { delete ringing[key]; if (opened) render(); }, 6000); return; }
    call('script', 'hitta_telefon', {person: key});
    ringing[key] = Date.now();
    render();
    setTimeout(function () { delete ringing[key]; if (opened) render(); }, 8000);
  }

  function button(cls, text, fn) {
    var b = el('div', cls, text);
    b.setAttribute('role', 'button');
    b.onclick = function (e) { if (e) e.stopPropagation(); fn(); };
    return b;
  }

  // MARK: - Översikten

  function render() {
    if (!root) return;
    look();   // utseendet kan ha kommit från valvet
    var st = window.Hass ? Hass.status() : 'off';
    els.status.textContent = st === 'ok' ? 'Kopplad' : st === 'connecting' ? 'Ansluter …' : st === 'auth' ? 'Fel token'
      : st === 'error' ? 'Ingen kontakt' : 'Inte kopplad';
    els.status.className = 'hs-status ' + (st === 'ok' ? 'ok' : 'bad');
    var g = els.grid;
    while (g.firstChild) g.removeChild(g.firstChild);
    while (els.chips.firstChild) els.chips.removeChild(els.chips.firstChild);
    if (st !== 'ok') {
      // Ljus 3D: har Paddan varit kopplad står lägenheten kvar, och ett band säger att kontakten är borta (Yuri 2026-12-30).
      if (cfg().stil === 'hem3d' && h3Kvar() && hem3dRita()) return;
      apps();   // My TV:s appar fungerar utan Home Assistant
      var info = el('div', 'hs-empty');
      info.appendChild(el('div', 'hs-empty-big', st === 'connecting' ? 'Ansluter till Home Assistant …'
        : st === 'auth' ? 'Fel token – skapa en ny och koppla igen' : 'Home Assistant är inte kopplad'));
      if (st === 'connecting') info.appendChild(el('div', 'hs-empty-small', window.Hass ? Hass.url() : ''));
      else info.appendChild(connectForm());
      g.appendChild(info);
      return;
    }
    var all = Hass.all(), groups = entityGroups(all, true), c = cfg();
    if (c.stil === 'hem3d' && hem3dRita()) return;
    if (c.stil === 'hem3d' && h3.varfor) g.appendChild(el('div', 'hs-hint hs-hemmet', h3.varfor));
    // Lampor och Media under Hem är borttagna (Yuri 2026-12-19: "behöver inte vara där"): rutorna Belysning och Media
    // visar samma sak.
    var order = delOrder(), samlad = c.visning !== 'utfalld', row = null;
    for (var o = 0; o < order.length; o++) {
      var key = order[o];
      if (c.dolda[key]) continue;
      if (key === 'idag') { today(); row = null; continue; }
      if (key === 'kameror') { liveCams(groups); row = null; continue; }   // alltid utfälld med bilden (2026-12-19)
      if (key === 'orti' && !samlad) continue;   // utfällt: samtalet står till höger som förut
      if (samlad) {
        var gt = groupTile(key, all, groups);
        if (!gt) continue;
        if (!row) { row = el('div', 'hs-row hs-groups'); els.grid.appendChild(row); }
        row.appendChild(gt);
        continue;
      }
      delContent(key, all, groups);
    }
  }

  /** En dels innehåll (rubrik och rutor) i els.grid: i panelen (Allt utfällt) eller i delens fönster (samlat). */
  function delContent(key, all, groups) {
    if (key === 'appar') apps();
    else if (key === 'kameror') liveCams(groups);
    else if (key === 'gast' || key === 'huset') {
      var gh = el('div', 'hs-sec', DEL_NAMN[key]);
      gh.setAttribute('data-t', DEL_NAMN[key]);
      els.grid.appendChild(gh);
      var gr = el('div', 'hs-row hs-groups');
      var gtl = groupTile(key, all, groups);
      if (gtl) gr.appendChild(gtl);
      els.grid.appendChild(gr);
    }
    else if (key === 'hemma') people(all);
    else if (key === 'media') { spotifyRuta(all); section(DEL_NAMN[key], ordered(key, (groups.media_player || []).filter(function (x) { return !arSpotify(x); }))); }
    else section(DEL_NAMN[key], ordered(key, groups[DEL_DOMAN[key]]));
  }

  // MARK: - Ljus 3D (2026-12-29): startsidan ur tv/hem3d.js

  var h3 = {lage: 0, api: null, kopplad: false};   // lage: 0 = inte laddad, 1 = laddar, 2 = klar, -1 = fel (då visas rutorna som vanligt)
  /** Syns Ljus 3D? Bara när den är vald, laddad och Home Assistant har svarat (annars behövs rutorna med kopplingen). */
  function hem3dPa() {
    var st = window.Hass ? Hass.status() : 'off';
    if (st === 'ok') { if (!h3.kopplad) { try { localStorage.setItem('hem3d.kopplad', '1'); } catch (e) {} } h3.kopplad = true; h3.form = false; }
    else h3.kopplad = h3Kvar();
    return cfg().stil === 'hem3d' && h3.lage === 2 && h3.kopplad;
  }
  /** Kontakten är borta men kopplingen finns: visa lägenheten med det senast kända. Formuläret bara vid fel token, utan koppling, eller om man ber om det. */
  function h3Kvar() {
    if (h3.form || !window.Hass || !Hass.configured() || Hass.status() === 'auth') return false;
    try { return h3.kopplad || localStorage.getItem('hem3d.kopplad') === '1'; } catch (e) { return h3.kopplad; }
  }
  function hem3dLadda() {
    if (h3.lage) return;
    h3.lage = 1;
    if (!h3.css) for (var i = 0; i < 3; i++) { var l = h3.css = el('link'); l.rel = 'stylesheet'; l.href = HS_BAS + ['hem3d.css', 'hem3d-mer.css', 'hem3d-start.css'][i]; document.head.appendChild(l); }
    var sm = el('script'), sc = el('script'), ss = el('script');
    sm.src = HS_BAS + 'hem3d-mer.js';   // tilläggen (2026-12-30) först: utan dem fungerar Ljus 3D ändå
    ss.src = HS_BAS + 'hem3d-start.js';   // startsidan som går att ändra (2026-12-31), också frivillig
    sc.src = HS_BAS + 'hem3d.js';
    function fel() { h3.lage = -1; h3.varfor = husetVarfor(); if (opened) render(); setTimeout(function () { if (h3.lage === -1 && !HUSET.ok) { h3.lage = 0; h3.varfor = ''; if (opened) render(); } }, 60000); }   // Mac minin kan vara på väg upp: prova igen
    sc.onload = function () { h3.lage = window.Hem3D ? 2 : -1; if (opened) render(); };
    sc.onerror = fel;
    sm.onload = sm.onerror = function () { document.body.appendChild(ss); };
    ss.onload = ss.onerror = function () { document.body.appendChild(sc); };
    husetLadda(function (ok) { if (ok) document.body.appendChild(sm); else fel(); });   // hem3d.js läser ritningen när den laddas
  }
  function hem3dRita() {
    if (h3.lage !== 2) { hem3dLadda(); return false; }
    husLadda();
    look();
    try { Hem3D.rita(hem3dApi()); } catch (e) { if (window.console) console.error('hem3d', e); h3.lage = -1; look(); return false; }
    return true;
  }
  /** Är solen nere? (sun.sun, annars klockan) */
  function solNere() {
    var s = state('sun.sun'), d = new Date(), h = d.getHours(), m = d.getMonth();
    if (s && (s.state === 'above_horizon' || s.state === 'below_horizon')) return s.state === 'below_horizon';
    return m >= 3 && m <= 8 ? h < 5 || h >= 21 : h < 8 || h >= 16;
  }
  /** Ljus 3D: 'ljust', 'morkt' eller 'natt' (2026-12-29, Yuri: "som på ios ha en ljus och mörk läge", sedan "mörkläge och natt läge
   *  ska inte vara samma, det ska vara som ljus men med mörka färger lättare för ögat"). Automatiskt: ljust när solen är uppe,
   *  mörkt när den gått ner och natt under Paddans nattider (android/padda.js; annars 23–07). */
  function hem3dLage() {
    var l = cfg().lage, d = new Date(), h = d.getHours();
    if (l !== 'auto') return l;
    if (window.PaddanNatt && PaddanNatt.ar ? PaddanNatt.ar(d) : h >= 23 || h < 7) return 'natt';
    return solNere() ? 'morkt' : 'ljust';
  }
  /** Det hem3d.js behöver härifrån. */
  function hem3dApi() {
    if (h3.api) return h3.api;
    var spar = {g: null, s: {}, l: {}, a: null};   // en omritning frågar många gånger om samma sak: räknas ut en gång
    function alla() { return spar.a || (spar.a = window.Hass ? Hass.all() : []); }
    /** Bara lamporna och personerna: det mesta i Home Assistant är sensorer, och varje rum frågar för sig. */
    function fa() { return spar.f || (spar.f = alla().filter(function (s) { return /^(light|person)\./.test(s.entity_id); })); }
    function grupper() { return spar.g || (spar.g = entityGroups(alla(), true)); }
    function ring(d, t, x) { if (window.Hass && Hass.status() === 'ok') call(d, t, x); else Hem3D.utan(); }   // utan kontakt händer inget: säg det
    h3.api = {ny: function () { spar = {g: null, s: {}, l: {}, a: null}; }, root: root, RUM: RUM, WX: WX_SV, svg: svg, name: name, kind: kind, isOn: isOn, allowed: allowed, state: state, call: ring, artUrl: artUrl,
      // Tilläggen i hem3d-mer.js (2026-12-30)
      kontakt: function () { return !!window.Hass && Hass.status() === 'ok'; }, forsok: function () { if (window.Hass) Hass.start(); }, koppla: function () { h3.form = true; h3.kopplad = false; Hem3D.stang(); look(); render(); },
      folk: hem3dFolk, ring: function (id) { var p = state(id); if (p) ringPhone(p); }, hassBild: hassBild,
      kal: function () { return {evs: kal.evs && synliga(kal.evs), err: kal.err, dagar: kal.dagar, inga: kalInga()}; }, valjKal: valjKalMedKod, hamtaKal: function () { fetchKal(false); }, kameraRuta: function (id) { var s = state(id); return camRuta(s || {entity_id: id, state: 'unavailable', attributes: {}}).box; },
      omradeFinns: function (a) { return hus.ok && !!hus.namn[a]; },
      pref: function (k) { return prefsObj()[k]; }, sparaPref: function (k, v) { husSparaMobler(v, k); },
      // Egna foton som bakgrund (hem3d-start.js): bildspelets mapp på Drive
      bildLista: bildUrl() || window.HEM3D_BILDER ? function (klar) { if (window.HEM3D_BILDER) klar(HEM3D_BILDER); else bildGet('a=lista', function (j) { klar(j && j.bilder); }); } : null,
      bildHamta: function (id, klar) { if (window.HEM3D_BILDER) { HEM3D_BILDER.forEach(function (b) { if (b.id === id) klar(b.url); }); return; } bildGet('a=bild&id=' + encodeURIComponent(id), function (j) { klar(j && j.data ? 'data:' + (j.typ || 'image/jpeg') + ';base64,' + j.data : ''); }); },
      lage: hem3dLage, solNere: solNere, bytLage: function () { var c = cfg(); c.lage = hem3dLage() === 'ljust' ? 'morkt' : 'ljust'; saveCfg(c); },
      weatherId: weatherId, wxIcon: wxIcon, calendars: calendars, all: alla, rumNamn: husNamn,
      request: function (m, done) { Hass.request(m, done); },
      grupper: grupper,
      finns: function (key, g) { if (cfg().dolda[key]) return false; return !!groupTile(key, fa(), g); },
      saker: function (a) { return spar.s[a] || (spar.s[a] = husSaker(a, grupper())); },
      rumLjus: function (a) { return spar.l[a] || (spar.l[a] = husRumLjus(a, fa())); },
      rumOk: function () { return hus.ok; },
      omrade: function (id) { return hus.omr[id] || ''; },
      tanda: function () { return fa().filter(function (s) { return domain(s.entity_id) === 'light' && s.state === 'on' && allowed(s); }).length; },
      scener: function () { return ordered('scener', grupper().scene); },
      personer: function () {
        return fa().filter(function (s) { return domain(s.entity_id) === 'person' && (attr(s).device_trackers || []).length; })
          .map(function (s) { return {n: name(s), hemma: s.state === 'home'}; });
      },
      prognos: function () { return info.fc; },
      vaderKalla: function () { var w = state(weatherId()); return w ? (/smhi/i.test(w.entity_id + ' ' + (attr(w).attribution || '')) ? 'SMHI' : String(attr(w).attribution || '').split(/[,.]/)[0]) : ''; },
      batteri: function () { return els.batt && els.batt.style.display !== 'none' ? els.batt.innerHTML : ''; },
      oppna: function (k) { openGroup(k, true); }, kort: openSheet, anpassa: anpassaMedKod, stangKort: function () { closeSheet(true); },
      inredning: husAndringar, sparaInredning: function (a) { hus.scen = null; husSparaMobler(a); },
      elnat: function () { return prefsObj()['hus.el']; }, sparaElnat: function (a) { husSparaMobler(a, 'hus.el'); },
      husRum: function (a) { hus.val = a; hus.allt = false; openGroup('huset'); },
      fraga: function (t) { els.input.value = t; send(); },
      karna: function () { var k = window.OrtiKarna && OrtiKarna.state ? OrtiKarna.state() : 'idle'; return k === 'idle' && busy ? 'thinking' : k; },
      upptagen: function () { return !!voice.run || busy; }};
    return h3.api;
  }

  /** Personerna med telefon, för startsidan och sidan Hemma. */
  function hem3dFolk() {
    return (window.Hass ? Hass.all() : []).filter(function (s) { return domain(s.entity_id) === 'person' && (attr(s).device_trackers || []).length; }).map(function (p) {
      var key = p.entity_id.split('.')[1], src = attr(p).source || '', bat = src ? state('sensor.' + src.split('.')[1] + '_battery_level') : null, b = bat ? parseFloat(bat.state) : NaN;
      return {id: p.entity_id, n: name(p), hemma: p.state === 'home', plats: p.state === 'home' ? 'Hemma' : p.state === 'not_home' ? 'Borta' : p.state === 'unknown' || p.state === 'unavailable' ? 'Okänt' : p.state,
        bild: attr(p).entity_picture || '', batteri: isNaN(b) ? null : Math.round(b), ringer: ringing[key] || 0};
    });
  }
  /** En bild från Home Assistant. Paddans sida är https och kan inte hämta från hemmets http-adress: då Nabu Casa först (som i camImg). */
  function hassBild(p, img, slut) {
    if (/^https?:/.test(p)) { img.onerror = function () { if (img.parentNode) img.parentNode.removeChild(img); if (slut) slut(); }; img.src = p; return; }
    var bas = [Hass.url()], f = '';
    try { f = String(Prefs.hass('fjarr', '') || '').trim().replace(/\/+$/, ''); } catch (e) {}
    if (f && f !== bas[0]) { if (location.protocol === 'https:' && /^http:/i.test(bas[0])) bas = [f]; else bas.push(f); }
    img.onerror = function () { if (bas.length) img.src = bas.shift() + p; else { if (img.parentNode) img.parentNode.removeChild(img); if (slut) slut(); } };
    img.src = bas.shift() + p;
  }

  // MARK: - Samlade rutor (2026-12-18): en ruta per del, ett tryck öppnar delen

  var grp = {key: ''};
  var DEL_IKON = {orti: 'chat', appar: 'apps', hemma: 'people', huset: 'home', gast: 'wifi', media: 'tv', belysning: 'light', stadning: 'vacuum', flaktar: 'fan',
    gardiner: 'cover', scener: 'scene', kameror: 'camera', sakerhet: 'smoke'};
  /** Delens ruta med en sammanfattning, eller null om delen är tom. */
  function groupTile(key, all, groups) {
    var sub = '', on = false, larm = false, i, n = 0;
    if (key === 'orti') {
      var last = els.log && els.log.lastChild ? els.log.lastChild.textContent : '';
      sub = voice.state === 'lyssnar' ? 'Säg "' + voice.word + '" eller tryck här' : (last || 'Fråga O.R.T.I.');
      on = !!voice.run;
    } else if (key === 'appar') {
      var F = window.FreeMyTV;
      if (!enda() || !F || !F.shelfApps) return null;
      n = F.shelfApps().filter(function (a) { return a && a.id !== 'orti.hem'; }).length;
      sub = n + ' appar · Sök, Inställningar';
    } else if (key === 'huset') {
      var hl = husLjus(all);
      if (!hus.ok) husLadda();
      sub = !hus.ok ? 'Husritningen' : hl ? hl + (hl === 1 ? ' rum med ljus' : ' rum med ljus') : 'Allt släckt · Husritningen';
      on = hl > 0;
    } else if (key === 'gast') {
      var gw = gastWifi(), gk = gastKlienter();
      sub = !gw.losen ? 'Tryck för att lägga in lösenordet' : (gk !== null ? gk + (gk === 1 ? ' ansluten' : ' anslutna') + ' · ' : '') + 'Visa QR-koden';
      on = gk > 0;
    } else if (key === 'hemma') {
      var ps = [], home = [];
      for (i = 0; i < all.length; i++) if (domain(all[i].entity_id) === 'person' && (attr(all[i]).device_trackers || []).length) ps.push(all[i]);
      if (!ps.length) return null;
      for (i = 0; i < ps.length; i++) if (ps[i].state === 'home') home.push(name(ps[i]));
      home.sort(function (x, y) { return x.localeCompare(y, 'sv'); });
      sub = home.length ? home.length + ' hemma: ' + home.join(', ') : 'Ingen hemma';
      on = home.length > 0;
    } else {
      var list = groups[DEL_DOMAN[key]] || [];
      if (!list.length) return null;
      var onList = list.filter(isOn);
      if (key === 'belysning') { sub = onList.length ? onList.length + ' tända' : 'Alla släckta'; on = onList.length > 0; }
      else if (key === 'media') {
        var pl = list.filter(function (s) { return s.state === 'playing'; }), spl = spotifyEntitet(list);
        sub = spl && spl.state === 'playing' ? 'Spotify: ' + (attr(spl).media_title || 'spelar') + (attr(spl).media_artist ? ' · ' + attr(spl).media_artist : '') : pl.length ? 'Spelar: ' + name(pl[0]) + (pl.length > 1 ? ' +' + (pl.length - 1) : '') : onList.length ? onList.length + ' på' : 'Allt av';
        on = onList.length > 0;
      } else if (key === 'stadning') { sub = list.length === 1 ? statusText(list[0]) : list.length + ' st'; on = onList.length > 0; }
      else if (key === 'sakerhet') {
        larm = onList.length > 0;
        sub = larm ? 'LARM: ' + name(onList[0]) : 'Allt lugnt · ' + list.length + (list.length === 1 ? ' varnare' : ' varnare');
      } else if (key === 'kameror') sub = list.length + (list.length === 1 ? ' kamera' : ' kameror');
      else if (key === 'scener') sub = list.length + (list.length === 1 ? ' scen' : ' scener');
      else { sub = onList.length ? onList.length + ' på' : 'Allt av'; on = onList.length > 0; }
    }
    var k = DEL_IKON[key] || 'scene';
    var t = el('div', 'hs-tile hs-gtile k-' + (k === 'people' ? 'person' : k === 'apps' ? 'app' : k) + (on ? ' on' : '') + (larm ? ' larm' : ''));
    t.setAttribute('role', 'button');
    t.setAttribute('aria-label', DEL_NAMN[key]);
    var ic = el('div', 'hs-ic');
    ic.innerHTML = svg(k);
    t.appendChild(ic);
    t.appendChild(el('div', 'hs-gchev', '›'));
    var txt = el('div', 'hs-txt');
    txt.appendChild(el('div', 'hs-name', DEL_NAMN[key]));
    txt.appendChild(el('div', 'hs-sub', sub));
    t.appendChild(txt);
    t.onclick = function () { flash(t); openGroup(key); };
    return t;
  }
  /** O.R.T.I.-samtalet i ett fönster: samma samtal (els.chat) flyttas in i kortet och tillbaka när det stängs. */
  function drawChatGroup() {
    var c = els.card;
    if (els.chat.parentNode === c) return;   // redan framme: ritas inte om (textfältet behåller fokus)
    while (c.firstChild) c.removeChild(c.firstChild);
    c.className = 'hs-card hs-grp hs-chatcard';
    c.appendChild(els.chat);
    c.appendChild(button('hs-x', '✕', function () { closeSheet(true); }));
    els.log.scrollTop = els.log.scrollHeight;
  }
  /** Alla delar som rutor i ett fönster, med Släck allt och Starta om (stilen Ljus 3D). */
  function drawAllaGroup() {
    chatHome();
    var c = els.card, all = window.Hass ? Hass.all() : [], g = entityGroups(all, true), o = delOrder();
    while (c.firstChild) c.removeChild(c.firstChild);
    c.className = 'hs-card hs-grp';
    var head = el('div', 'hs-chead'), tt = el('div', 'hs-ctitle hs-anp-title');
    tt.appendChild(el('div', 'hs-cname', 'Allt i hemmet'));
    head.appendChild(tt);
    head.appendChild(button('hs-x', '✕', function () { closeSheet(true); }));
    c.appendChild(head);
    var body = el('div', 'hs-grp-body'), row = el('div', 'hs-row hs-groups');
    for (var i = 0; i < o.length; i++) {
      if (o[i] === 'idag' || o[i] === 'orti' || cfg().dolda[o[i]]) continue;
      var t = groupTile(o[i], all, g);
      if (t) row.appendChild(t);
    }
    body.appendChild(row);
    if (hem3dPa() && window.Hem3D && Hem3D.el) body.appendChild(button('hs-pill', 'El och nät', function () { closeSheet(true); Hem3D.el(); }));
    body.appendChild(button('hs-pill', 'Starta om', omstart));
    c.appendChild(body);
  }
  function chatHome() { if (els.chat && els.body && els.chat.parentNode !== els.body) els.body.appendChild(els.chat); }
  function chatSamlad() { return cfg().visning !== 'utfalld'; }

  /** direkt: delens rutor även i Ljus 3D, där ljuset, median och städningen har egna sidor (Hem3D.vy). */
  function openGroup(key, direkt) {
    if (hem3dPa() && Hem3D.harVy(key) && (direkt !== true || key !== 'media')) { Hem3D.vy(key); return; }   // direkt + media: Spotify och mer, i ett fönster
    grp.key = key;
    sheetId = '';
    anp.open = false;
    drawGroup();
    els.sheet.className = 'hs-sheet on';
    if (hem3dPa()) Hem3D.rad(key);
  }
  /** Delens fönster: samma rutor som i panelen (els.grid pekas om medan de byggs). */
  function drawGroup() {
    if (!grp.key) return;
    if (grp.key === 'orti') { drawChatGroup(); return; }
    if (grp.key === 'alla') { drawAllaGroup(); return; }
    if (grp.key === 'kalender') { drawCalGroup(); return; }
    if (grp.key === 'gast') { drawGastGroup(); return; }
    if (grp.key === 'huset') { drawHusGroup(); return; }
    if (grp.key === 'spotify') { drawSpotifyGroup(); return; }
    chatHome();
    var c = els.card, old = c.querySelector('.hs-grp-body'), top = old ? old.scrollTop : 0;
    while (c.firstChild) c.removeChild(c.firstChild);
    c.className = 'hs-card hs-grp';
    var head = el('div', 'hs-chead');
    var tt = el('div', 'hs-ctitle hs-anp-title');
    tt.appendChild(el('div', 'hs-cname', DEL_NAMN[grp.key]));
    head.appendChild(tt);
    head.appendChild(button('hs-x', '✕', function () { closeSheet(true); }));
    c.appendChild(head);
    var body = el('div', 'hs-grp-body');
    c.appendChild(body);
    var all = window.Hass && Hass.status() === 'ok' ? Hass.all() : [], grid = els.grid;
    els.grid = body;
    try { delContent(grp.key, all, entityGroups(all, true)); } catch (e) {}
    els.grid = grid;
    var h = body.querySelector('.hs-sec');
    if (h) body.removeChild(h);   // rubriken står redan överst
    if (!body.childNodes.length) body.appendChild(el('div', 'hs-hint', 'Inget här just nu.'));
    body.scrollTop = top;
  }

  // MARK: - Kameror alltid utfällda (2026-12-19, Yuri: "gör så att kamera rutan är alltid utfällt")

  // Varje kamera som en stor bild direkt i panelen (inte en samlad ruta), uppdaterad var 10:e sekund medan panelen syns
  // och inte vilar. Bildrutorna behålls mellan omritningarna (render() bygger om rutnätet vid varje ändring i Home
  // Assistant), så att bilden inte blinkar. Ett tryck öppnar kamerans kort.
  var camLive = {}, camLiveT = 0;
  /** Kamerans bild till img (2026-12-19, Yuri: "bilden gick inte att hämta"): en färsk signerad adress från Home Assistant
   *  (auth/sign_path över websocketen, giltig två minuter) i stället för entity_picture, vars nyckel byts var 5:e minut och
   *  gav 403 med en gammal. Ett vanligt bildanrop, så inget hinder mellan adresser (Paddans sida och webbens flik).
   *  done(ok, status): status -1 = inget svar. */
  function camImg(id, img, done) {
    var klar = false, vakt = 0, steg = [];
    function slut(ok, kod) { if (klar) return; klar = true; clearTimeout(vakt); done(ok, kod, steg.join(', ')); }
    // Reserven: entity_picture (nyckeln från tillståndet), om signeringen inte går.
    function reserv() {
      var cur = state(id), p = cur ? attr(cur).entity_picture : '';
      if (!p) { steg.push('ingen bildadress'); slut(false, 0); return; }
      img.onload = function () { slut(true, 200); };
      img.onerror = function () { steg.push('reserven nekad'); slut(false, 403); };
      img.src = (/^https?:/.test(p) ? p : Hass.url() + p) + (p.indexOf('?') >= 0 ? '&' : '?') + 't=' + Date.now();
    }
    if (!window.Hass || Hass.status() !== 'ok') { steg.push('ingen kontakt'); slut(false, 0); return; }
    vakt = setTimeout(function () { steg.push('inget svar'); slut(false, -1); }, 20000);
    if (!Hass.request) { steg.push('ingen signering'); reserv(); return; }
    // På Paddan (sidan är https) laddas inte bilder från Home Assistants lokala http-adress (2026-12-19: "signerad bild
    // nekad" på plattan, fast samma adress fungerar från Macen). Då Nabu Casa (https, Prefs 'hass.fjarr' från valvet)
    // först, och den lokala adressen som andra försök.
    var fjarr = '';
    try { fjarr = typeof Prefs !== 'undefined' && Prefs.hass ? String(Prefs.hass('fjarr', '') || '').trim().replace(/\/+$/, '') : ''; } catch (e) {}
    var baser = [Hass.url()];
    if (fjarr && fjarr !== Hass.url()) {
      if (location.protocol === 'https:' && /^http:/i.test(Hass.url())) baser.unshift(fjarr); else baser.push(fjarr);
    }
    Hass.request({type: 'auth/sign_path', path: '/api/camera_proxy/' + id, expires: 120}, function (err, res) {
      if (klar) return;
      if (err || !res || !res.path) { steg.push('signering: ' + (err || 'tom')); reserv(); return; }
      var n = 0;
      function prova() {
        if (n >= baser.length) { reserv(); return; }
        var bas = baser[n++];
        img.onload = function () { slut(true, 200); };
        img.onerror = function () { steg.push((/nabu\.casa|^https:/i.test(bas) ? 'utifrån' : 'lokalt') + ' nekad'); prova(); };
        img.src = bas + res.path;   // ingen extra parameter: signaturen gäller hela adressen
      }
      prova();
    });
  }
  function camLoad(id) {
    var c = camLive[id];
    if (!c || c.busy) return;
    c.busy = true;
    camImg(id, c.img, function (ok) { c.busy = false; c.box.className = ok ? 'hs-camlive' : 'hs-camlive tom'; });
  }
  /** Kamerans ruta med bilden, samma ruta varje gång. Uppdateras var 10:e sekund medan den syns. */
  function camRuta(s) {
    var id = s.entity_id, c = camLive[id];
    if (!c) {
      c = {box: el('div', 'hs-camlive'), img: el('img', 'hs-camlive-img'), cap: el('div', 'hs-camcap')};
      c.box.setAttribute('role', 'button');
      c.box.appendChild(c.img);
      c.box.appendChild(c.cap);
      c.box.onclick = function () { flash(c.box); openSheet(id); };
      camLive[id] = c;
      camLoad(id);
    }
    var t = name(s) + ' · ' + statusText(s);
    if (c.cap.textContent !== t) c.cap.textContent = t;
    if (!camLiveT) camLiveT = setInterval(function () {
      if (!opened || vila.on || document.hidden) return;
      for (var k in camLive) if (camLive.hasOwnProperty(k) && root && root.contains(camLive[k].box)) camLoad(k);
    }, 10000);
    return c;
  }
  function liveCams(groups) {
    var list = ordered('kameror', groups.camera || []);
    if (!list.length) return;
    var h = el('div', 'hs-sec', DEL_NAMN.kameror);
    h.setAttribute('data-t', DEL_NAMN.kameror);
    els.grid.appendChild(h);
    var row = el('div', 'hs-row hs-camrow');
    for (var i = 0; i < list.length; i++) row.appendChild(camRuta(list[i]).box);
    els.grid.appendChild(row);
  }

  // MARK: - Gäst-wifi (2026-12-19): QR-koden för O.R.T.I Gäst, så att gäster kan ansluta med kameran

  var GAST_NAMN = 'O.R.T.I Gäst';
  var QRLIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
  var gastAndra = false;
  /** Namn och lösenord ändras bara i telefonens Paddan-flik (webb/shim.js), aldrig på plattan på väggen (Yuri 2026-12-29). */
  function gastFar() { return !!window.WEBB_hemstyrSparad; }
  /** Alla val, tolkade en gång tills något sparas (2026-12-30: cfg() frågar många gånger per omritning, och texten växer med inredningarna). Ändra aldrig i det som kommer härifrån utan att spara. */
  var prefsSpar = {s: null, o: {}};
  function prefsObj() {
    var s = null;
    try { s = localStorage.getItem('fmtv.prefs'); } catch (e) {}
    if (s === null) return {};
    if (s !== prefsSpar.s) { try { prefsSpar = {s: s, o: JSON.parse(s) || {}}; } catch (e2) { return {}; } }
    return prefsSpar.o;
  }
  /** Nätverkets namn och lösenord (Prefs 'gast.namn', 'gast.losen', i valvet som hemma.gast.*). */
  function gastWifi() {
    var o = prefsObj();
    return {namn: String(o['gast.namn'] || '').trim() || GAST_NAMN, losen: String(o['gast.losen'] || '')};
  }
  /** Hur många som är anslutna till gästnätet (UniFi: sensor.<nät>_klienter), eller null. */
  function gastKlienter() {
    var all = window.Hass && Hass.status() === 'ok' ? Hass.all() : [];
    for (var i = 0; i < all.length; i++) {
      var id = all[i].entity_id;
      if (/^sensor\..*g(a|ä)st.*klienter$/i.test(id) || /^sensor\..*guest.*clients$/i.test(id)) {
        var n = parseInt(all[i].state, 10);
        return isNaN(n) ? null : n;
      }
    }
    return null;
  }
  function gastSpara(namn, losen) {
    if (typeof Prefs === 'undefined') return;
    Prefs.set('gast.namn', namn && namn !== GAST_NAMN ? namn : '');
    Prefs.set('gast.losen', losen || '');
    try { if (window.ValvTV && ValvTV.on && ValvTV.on()) setTimeout(function () { ValvTV.sync(true); }, 1500); } catch (e) {}
    try { if (window.WEBB_hemstyrSparad) window.WEBB_hemstyrSparad(); } catch (e2) {}
    render();
  }
  var qrVantar = null;
  function medQr(done) {
    if (window.qrcode) { done(true); return; }
    if (qrVantar) { qrVantar.push(done); return; }
    qrVantar = [done];
    var sc = document.createElement('script');
    sc.src = QRLIB;
    sc.onload = sc.onerror = function () { var w = qrVantar; qrVantar = null; for (var i = 0; i < w.length; i++) w[i](!!window.qrcode); };
    document.head.appendChild(sc);
  }
  /** WIFI:-texten som telefonernas kamera förstår (\ ; , : " skyddas). */
  function wifiText(gw) {
    var e = function (x) { return String(x).replace(/([\\;,:"])/g, '\\$1'); };
    return 'WIFI:T:WPA;S:' + e(gw.namn) + ';P:' + e(gw.losen) + ';;';
  }
  function drawGastGroup() {
    chatHome();
    var c = els.card, gw = gastWifi(), gk = gastKlienter();
    while (c.firstChild) c.removeChild(c.firstChild);
    c.className = 'hs-card hs-grp hs-gast';
    var head = el('div', 'hs-chead');
    var tt = el('div', 'hs-ctitle hs-anp-title');
    tt.appendChild(el('div', 'hs-cname', 'Gäst-wifi'));
    tt.appendChild(el('div', 'hs-csub', gk === null ? gw.namn : gw.namn + ' · ' + gk + (gk === 1 ? ' ansluten' : ' anslutna')));
    head.appendChild(tt);
    head.appendChild(button('hs-x', '✕', function () { gastAndra = false; closeSheet(true); }));
    c.appendChild(head);
    var body = el('div', 'hs-grp-body');
    c.appendChild(body);
    if (!gw.losen && !gastFar()) {
      body.appendChild(el('div', 'hs-hint', 'Lösenordet är inte inskrivet än. Gör det på telefonen: My TV, Paddan, Gäst-wifi.'));
      return;
    }
    if (gastFar() && (!gw.losen || gastAndra)) {
      body.appendChild(el('div', 'hs-hint', 'Skriv in gästnätets namn och lösenord. De sparas i valvet, inte i koden.'));
      var f1 = el('input', 'hs-in hs-gast-in');
      f1.type = 'text'; f1.value = gw.namn; f1.setAttribute('placeholder', 'Nätverkets namn');
      var f2 = el('input', 'hs-in hs-gast-in');
      f2.type = 'text'; f2.value = gw.losen; f2.setAttribute('placeholder', 'Lösenord');
      f2.setAttribute('autocomplete', 'off'); f2.setAttribute('autocapitalize', 'off');
      body.appendChild(el('div', 'hs-gt', 'Nätverk'));
      body.appendChild(f1);
      body.appendChild(el('div', 'hs-gt', 'Lösenord'));
      body.appendChild(f2);
      var rad = el('div', 'hs-pills');
      rad.appendChild(button('hs-pill on', 'Spara', function () {
        var n = String(f1.value || '').trim(), l = String(f2.value || '');
        if (!l) { f2.focus(); return; }
        gastAndra = false;
        gastSpara(n, l);
        drawGastGroup();
      }));
      if (gw.losen) rad.appendChild(button('hs-pill', 'Avbryt', function () { gastAndra = false; drawGastGroup(); }));
      body.appendChild(rad);
      return;
    }
    var box = el('div', 'hs-gast-box');
    var q = el('div', 'hs-gast-qr', 'Hämtar QR-koden …');
    box.appendChild(q);
    var info = el('div', 'hs-gast-info');
    info.appendChild(el('div', 'hs-gast-tips', 'Rikta kameran mot koden för att ansluta'));
    info.appendChild(el('div', 'hs-gt', 'Nätverk'));
    info.appendChild(el('div', 'hs-gast-v', gw.namn));
    info.appendChild(el('div', 'hs-gt', 'Lösenord'));
    info.appendChild(el('div', 'hs-gast-v', gw.losen));
    if (gastFar()) {
      var rad2 = el('div', 'hs-pills');
      rad2.appendChild(button('hs-pill', 'Ändra', function () { gastAndra = true; drawGastGroup(); }));
      info.appendChild(rad2);
    }
    box.appendChild(info);
    body.appendChild(box);
    medQr(function (ok) {
      if (!ok) { q.textContent = 'QR-koden gick inte att ladda.'; return; }
      try {
        var qr = window.qrcode(0, 'M');
        qr.addData(unescape(encodeURIComponent(wifiText(gw))));   // UTF-8 (Gäst)
        qr.make();
        q.innerHTML = qr.createSvgTag({cellSize: 10, margin: 2});
      } catch (e) { q.textContent = 'QR-koden gick inte att göra.'; }
    });
  }

  // MARK: - Huset (2026-12-19, Yuri: "husritningen visas på paddan")

  // Lägenhetens planritning ritad som SVG (efter bilden Yuri skickade; rummen är områdena i Home Assistant). Ett rum
  // lyser gult när en lampa i det är tänd (starkare ju ljusare), och ett tryck på rummet visar dess lampor, media,
  // kameror och dammsugare till höger, med Tänd/Släck för hela rummet. Vilket rum en sak står i kommer från Home
  // Assistant (enhetens eller entitetens område), hämtat när panelen öppnas och var 10:e minut.
  // Koordinaterna: ritningens bildpunkter minus (40, 540).
  // Rummen delar väggar (samma kanter), så att ritningen blir en sammanhängande plan. l = textens plats.
  // Rummen, måtten och namnen kommer från Mac minin (tv/hemmet.js, HEM3D_HUS), inte från koden (Yuri 2026-12-30):
  // RUM = [{a: område, n: namn, p: hörnen, l: textens plats, liten}], oppna = öppningar [x1, y1, x2, y2], dorr = dörrbladens bågar
  // [gångjärn x, y, radie, från°, till°], fonster, fast = kök och badrum som SVG, mobler = standardplanen, stod = det som stod där.
  // Varje rum har sin färg (2026-12-20, Yuri: "färgkoda varje rum och ha rummens namn på en lista vid ritningen"):
  // golvet på ritningen och i 3D, och rutan framför namnet i listan bredvid.
  var HUSET = {ok: false, rumTomt: [], oppna: [], dorr: [], fonster: [], fast: '', mobler: [], stod: {}}, RUM = [], RUM_FARG = {};
  /** Laddar tv/hemmet.js och ritningen: klar(ok). Går det inte provar nästa öppning igen. */
  function husetLadda(klar) {
    if (HUSET.ok) { klar(true); return; }
    function data() {
      Hemmet.vila(function () { return opened && vila.on && !document.hidden; });
      Hemmet.data(function (ok) {
        var d = window.HEM3D_HUS, k;
        if (ok && d && !HUSET.ok) {
          for (k in d.rumFarg) RUM_FARG[k] = d.rumFarg[k];
          for (k = 0; k < d.rum.length; k++) RUM.push(d.rum[k]);
          d.ok = true; HUSET = d;
        }
        klar(HUSET.ok);
      });
    }
    if (window.Hemmet) { data(); return; }
    var sc = el('script');
    sc.src = HS_BAS + 'hemmet.js';
    sc.onload = function () { if (window.Hemmet) data(); else klar(false); };
    sc.onerror = function () { klar(false); };
    document.body.appendChild(sc);
  }
  /** Varför lägenheten inte syns, i ord. */
  function husetVarfor() { return 'Lägenheten kan inte visas just nu. ' + ((window.Hemmet && Hemmet.varfor()) || 'Filerna gick inte att hämta') + '.'; }
  function husFarg(a, alfa) {
    var h = husRumFarg(a), n = parseInt(h.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alfa + ')';
  }
  // Möblerna går att flytta (2026-12-19, Yuri: "jag vill kunna flytta runt på möblerna"): ritade kring (0, 0), placerade
  // med x, y och vridning r (0, 90, 180, 270). Sparas i Prefs 'hus.mobler' ([{t, x, y, r}]), annars standardplanen.
  var MOBEL = {
    dubbelsang: {n: 'Dubbelsäng', s: '<rect x="-70" y="-92" width="140" height="185" rx="10"/><rect x="-60" y="-80" width="57" height="32" rx="8"/><rect x="3" y="-80" width="57" height="32" rx="8"/>'},
    sang: {n: 'Säng', s: '<rect x="-48" y="-88" width="95" height="176" rx="10"/><rect x="-38" y="-78" width="75" height="34" rx="8"/>'},
    soffa: {n: 'Hörnsoffa', s: '<path d="M-75 -85h60v170h-60z M-75 -85h150v50h-150z"/>'},
    rakSoffa: {n: 'Soffa', s: '<rect x="-90" y="-35" width="180" height="70" rx="12"/><rect x="-90" y="-35" width="180" height="22" rx="8"/>'},
    fatolj: {n: 'Fåtölj', s: '<rect x="-35" y="-35" width="70" height="70" rx="14"/><rect x="-35" y="-35" width="70" height="18" rx="8"/>'},
    matbord: {n: 'Matbord', s: '<rect x="-100" y="-55" width="200" height="110" rx="14"/><rect x="-80" y="-80" width="40" height="18" rx="6"/><rect x="40" y="-80" width="40" height="18" rx="6"/><rect x="-80" y="62" width="40" height="18" rx="6"/><rect x="40" y="62" width="40" height="18" rx="6"/>'},
    soffbord: {n: 'Soffbord', s: '<rect x="-60" y="-40" width="120" height="80" rx="40"/>'},
    tv: {n: 'TV', s: '<rect x="-5" y="-60" width="10" height="120" rx="3"/>'},
    skrivbord: {n: 'Skrivbord', s: '<rect x="-60" y="-30" width="120" height="60" rx="6"/><circle cx="0" cy="48" r="16"/>'},
    byra: {n: 'Byrå', s: '<rect x="-45" y="-22" width="90" height="44" rx="4"/><line x1="-45" y1="0" x2="45" y2="0"/>'},
    balkongbord: {n: 'Balkongbord', s: '<rect x="-30" y="-22" width="60" height="44" rx="10"/><circle cx="-50" cy="0" r="16"/><circle cx="50" cy="0" r="16"/>'}
  };
  var MOBEL_ORDNING = ['sang', 'dubbelsang', 'rakSoffa', 'soffa', 'fatolj', 'soffbord', 'matbord', 'skrivbord', 'tv', 'byra', 'balkongbord'];
  function husMobler() {
    var m = prefsObj()['hus.mobler'], out = [], i;
    if (!(m instanceof Array)) m = HUSET.mobler;
    for (i = 0; i < m.length; i++) if (m[i] && MOBEL[m[i].t]) out.push({t: m[i].t, x: +m[i].x || 0, y: +m[i].y || 0, r: +m[i].r || 0});
    return out;
  }
  /** Sparar möblerna och för dem till valvet (hemma.hus.mobler), så att Macen (webbens Paddan-flik) och Paddan har samma. */
  var husValvT = 0;
  function husSparaMobler(list, nyckel) {
    if (typeof Prefs !== 'undefined') Prefs.set(nyckel || 'hus.mobler', list);
    clearTimeout(husValvT);
    husValvT = setTimeout(function () {
      try { if (window.ValvTV && ValvTV.on && ValvTV.on()) ValvTV.sync(true); } catch (e) {}
      try { if (window.WEBB_hemstyrSparad) window.WEBB_hemstyrSparad(); } catch (e2) {}
    }, 1500);
  }
  function husMobelSvg(list) {
    var x = '';
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      x += '<g class="hs-hus-m' + (hus.red && hus.mval === i ? ' val' : '') + '" data-i="' + i + '" transform="translate(' + m.x + ',' + m.y + ') rotate(' + m.r + ')">' + MOBEL[m.t].s + '</g>';
    }
    return x;
  }
  function husMask() {   // väggarnas mask: svart där väggen har en öppning
    var x = '<mask id="hsOppna" maskUnits="userSpaceOnUse" x="0" y="0" width="1120" height="1480"><rect x="0" y="0" width="1120" height="1480" fill="#fff"/>';
    for (var i = 0; i < HUSET.oppna.length; i++) {
      var o = HUSET.oppna[i];
      x += '<line x1="' + o[0] + '" y1="' + o[1] + '" x2="' + o[2] + '" y2="' + o[3] + '" stroke="#000" stroke-width="20"/>';
    }
    return x + '</mask>';
  }
  function husDetalj() {   // fönster, öppningar och dörrar, ritade ovanpå väggarna
    var x = '', i, o;
    for (i = 0; i < HUSET.fonster.length; i++) {
      o = HUSET.fonster[i];
      x += '<line class="hs-hus-fon" x1="' + o[0] + '" y1="' + o[1] + '" x2="' + o[2] + '" y2="' + o[3] + '"/>';
      x += '<line class="hs-hus-fon2" x1="' + o[0] + '" y1="' + o[1] + '" x2="' + o[2] + '" y2="' + o[3] + '"/>';
    }
    for (i = 0; i < HUSET.dorr.length; i++) {
      o = HUSET.dorr[i];
      var r = o[2], a1 = o[3] * Math.PI / 180, a2 = o[4] * Math.PI / 180;
      var x1 = o[0] + r * Math.cos(a1), y1 = o[1] + r * Math.sin(a1), x2 = o[0] + r * Math.cos(a2), y2 = o[1] + r * Math.sin(a2);
      x += '<path class="hs-hus-dorr" d="M' + o[0] + ' ' + o[1] + 'L' + x2.toFixed(1) + ' ' + y2.toFixed(1) + 'M' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
        'A' + r + ' ' + r + ' 0 0 1 ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + '"/>';
    }
    return x;
  }
  var HUS_DELAR = ['belysning', 'media', 'kameror', 'stadning', 'flaktar', 'gardiner', 'sakerhet'];
  var hus = {ok: false, laddar: false, t: 0, omr: {}, namn: {}, val: '', red: false, mval: '', drar: null,
    vy: '', yaw: 0.6, tilt: 0.95, vrider: null, d3: 0, scen: null, scenNyckel: '', glvy: null, glFel: false};   // d3: 0 = inte laddad, 1 = laddar, 2 = klar, -1 = fel

  /** Områdena från Home Assistant: entitet → område (entitetens eget, annars enhetens). */
  function husLadda() {
    if (hus.laddar || !window.Hass || Hass.status() !== 'ok' || !Hass.request) return;
    if (hus.ok && Date.now() - hus.t < 600000) return;
    hus.laddar = true;
    var klar = 0, areas = null, devs = null, ents = null;
    function slut() {
      if (++klar < 3) return;
      hus.laddar = false;
      if (!ents) return;
      var dev = {}, omr = {}, namn = {}, i;
      for (i = 0; devs && i < devs.length; i++) if (devs[i].area_id) dev[devs[i].id] = devs[i].area_id;
      for (i = 0; i < ents.length; i++) {
        var e = ents[i], id = e.ei || e.entity_id, a = e.ai || e.area_id || dev[e.di || e.device_id];
        if (id && a) omr[id] = a;
      }
      for (i = 0; areas && i < areas.length; i++) namn[areas[i].area_id] = areas[i].name;
      hus.omr = omr; hus.namn = namn; hus.ok = true; hus.t = Date.now();
      if (opened) { render(); if (grp.key === 'huset' && !sheetId) drawHusGroup(); }
    }
    Hass.request({type: 'config/area_registry/list'}, function (err, res) { areas = err ? null : res; slut(); });
    Hass.request({type: 'config/device_registry/list'}, function (err, res) { devs = err ? null : res; slut(); });
    Hass.request({type: 'config/entity_registry/list_for_display'}, function (err, res) {
      if (!err && res && res.entities) { ents = res.entities; slut(); return; }
      Hass.request({type: 'config/entity_registry/list'}, function (e2, r2) { ents = e2 ? null : r2; slut(); });
    });
  }
  /** Rummets saker, per del (Belysning, Media …), utan de gömda. */
  function husSaker(a, groups) {
    var out = {}, k, i;
    for (k = 0; k < HUS_DELAR.length; k++) {
      var list = groups[DEL_DOMAN[HUS_DELAR[k]]] || [], f = [];
      for (i = 0; i < list.length; i++) if (hus.omr[list[i].entity_id] === a) f.push(list[i]);
      if (f.length) out[HUS_DELAR[k]] = ordered(HUS_DELAR[k], f);
    }
    return out;
  }
  /** Ljuset i rummet: antal tända och den starkaste (0–1). */
  function husRumLjus(a, all) {
    var n = 0, max = 0;
    for (var i = 0; i < all.length; i++) {
      var s = all[i];
      if (domain(s.entity_id) !== 'light' || hus.omr[s.entity_id] !== a || s.state !== 'on') continue;
      n++;
      var b = attr(s).brightness;
      max = Math.max(max, b ? b / 255 : 1);
    }
    return {n: n, max: max};
  }
  function husLjus(all) {
    if (!hus.ok) return 0;
    var c = 0;
    for (var r = 0; r < RUM.length; r++) if (husRumLjus(RUM[r].a, all).n) c++;
    return c;
  }
  // Namnet och färgen: husportalen (webb/huset.html, Prefs 'hus.mobler'.rum) går före Home Assistants område och RUM_FARG.
  function husNamn(r) { var o = husAndringar().rum[r.a]; return (o && o.namn) || hus.namn[r.a] || r.n; }
  function husRumFarg(a) { var o = husAndringar().rum[a]; return (o && /^#[0-9a-f]{6}$/i.test(o.farg || '') && o.farg) || RUM_FARG[a] || '#8C99A6'; }
  function husFargKarta() { var k = {}; for (var a in RUM_FARG) if (RUM_FARG.hasOwnProperty(a)) k[a] = husRumFarg(a); return k; }
  function husUnder(r, all, groups) {
    var l = husRumLjus(r.a, all), m = husSaker(r.a, groups), d = [];
    if (l.n) d.push(l.n + (l.n === 1 ? ' tänd' : ' tända'));
    var med = m.media || [];
    for (var i = 0; i < med.length; i++) if (med[i].state === 'playing') { d.push('▶ ' + name(med[i])); break; }
    if (!d.length && med.length && med.filter(isOn).length) d.push(med.filter(isOn).length === 1 ? name(med.filter(isOn)[0]) + ' på' : 'Media på');
    var st = m.stadning || [];
    for (i = 0; i < st.length; i++) if (isOn(st[i])) { d.push(statusText(st[i])); break; }
    return d.join(' · ');
  }

  function drawHusGroup() {
    if (hus.drar || hus.vrider) return;   // ritas om när fingret släpper
    chatHome();
    husLadda();
    var c = els.card, gammal = c.querySelector('.hs-hus-info'), top = gammal ? gammal.scrollTop : 0;
    while (c.firstChild) c.removeChild(c.firstChild);
    if (!hus.vy) hus.vy = prefsObj()['hus.vy'] === '2d' ? '2d' : '3d';
    c.className = 'hs-card hs-grp hs-hus' + (hus.red ? ' redigera' : '') + (hus.d3 !== -1 || (hus.vy === '3d' && !hus.red) ? ' tre' : '');
    var head = el('div', 'hs-chead');
    var tt = el('div', 'hs-ctitle hs-anp-title');
    tt.appendChild(el('div', 'hs-cname', 'Huset'));
    head.appendChild(tt);
    if (!hus.vy) hus.vy = prefsObj()['hus.vy'] === '2d' ? '2d' : '3d';
    var tre = hus.vy === '3d' && !hus.red;
    head.appendChild(button('hs-pill hs-hus-vyknapp', tre ? '2D' : '3D', function () {
      hus.vy = tre ? '2d' : '3d'; hus.red = false; hus.mval = '';
      try { if (typeof Prefs !== 'undefined') Prefs.set('hus.vy', hus.vy); } catch (e) {}
      drawHusGroup();
    }));
    head.appendChild(button('hs-pill hs-hus-redknapp' + (hus.red ? ' on' : ''), hus.red ? 'Klar' : 'Flytta möbler', function () {
      hus.red = !hus.red; hus.mval = ''; drawHusGroup();
    }));
    head.appendChild(button('hs-x', '✕', function () { hus.val = ''; hus.red = false; hus.mval = ''; closeSheet(true); }));
    c.appendChild(head);
    var all = window.Hass && Hass.status() === 'ok' ? Hass.all() : [], groups = entityGroups(all, true);

    var plan = el('div', 'hs-hus-plan'), svgTxt = '', golv = '', vagg = '', text = '', i, j;
    if (hus.d3 === -1 && !HUSET.ok) { plan.appendChild(el('div', 'hs-hint hs-hus-laddar', husetVarfor())); c.appendChild(plan); return; }
    // Den riktiga planritningen (tv/hus3d.js, 2026-12-20) i 2D och 3D; den gamla SVG-ritningen bara om 3D-filerna inte går att ladda
    if (hus.d3 !== -1) { hus3dPlan(c, plan, all, groups, !tre); if (hus.red) { husRed3(c); return; } }
    else {
    // Ritningen: golven (med ljuset), möblerna, väggarna ovanpå, öppningarna, dörrarna och fönstren, sist texterna
    svgTxt += '<svg viewBox="15 5 1080 1465" width="100%" height="100%" preserveAspectRatio="xMinYMid meet">';
    svgTxt += '<defs><radialGradient id="hsGlod" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#FFD27A"/>' +
      '<stop offset=".55" stop-color="#F2A93B"/><stop offset="1" stop-color="#B9741C"/></radialGradient>' + husMask() + '</defs>';
    for (i = 0; i < HUSET.rumTomt.length; i++) {
      var t = HUSET.rumTomt[i], tp = t[0] + ',' + t[1] + ' ' + t[2] + ',' + t[1] + ' ' + t[2] + ',' + t[3] + ' ' + t[0] + ',' + t[3];
      golv += '<polygon class="hs-hus-tomt" points="' + tp + '"/>';
      vagg += '<polygon class="hs-hus-vagg" points="' + tp + '"/>';
    }
    for (i = 0; i < RUM.length; i++) {
      var r = RUM[i], l = hus.ok ? husRumLjus(r.a, all) : {n: 0, max: 0}, pts = [], minx = 1e4, maxx = 0, miny = 1e4, maxy = 0;
      for (j = 0; j < r.p.length; j += 2) {
        pts.push(r.p[j] + ',' + r.p[j + 1]);
        minx = Math.min(minx, r.p[j]); maxx = Math.max(maxx, r.p[j]); miny = Math.min(miny, r.p[j + 1]); maxy = Math.max(maxy, r.p[j + 1]);
      }
      var pp = pts.join(' '), cls = 'hs-hus-rum' + (l.n ? ' on' : '') + (hus.val === r.a ? ' val' : '');
      golv += '<g class="' + cls + '" data-a="' + r.a + '"><polygon class="hs-hus-golv" points="' + pp + '"/>' +
        '<polygon class="hs-hus-rumfarg" points="' + pp + '" fill="' + husFarg(r.a, l.n ? (0.55 + 0.35 * l.max).toFixed(2) : 0.3) + '"/></g>';
      vagg += '<polygon class="hs-hus-vagg" points="' + pp + '"/>';
      if (hus.val === r.a) text += '<polygon class="hs-hus-valkant" points="' + pp + '"/>';
      if (r.liten) {
        text += '<g class="' + cls + '" data-a="' + r.a + '"><rect x="' + (minx + 8) + '" y="' + (miny + 8) + '" width="' + (maxx - minx - 16) + '" height="' + (maxy - miny - 16) + '" rx="10" class="hs-hus-knapp"/>' +
          '<path transform="translate(' + ((minx + maxx) / 2 - 21) + ',' + ((miny + maxy) / 2 - 21) + ') scale(1.75)" d="' + ICON.camera.replace(/^<path d="|"\/>$/g, '') + '" class="hs-hus-ic"/></g>';
        continue;
      }
      // namnen står i listan bredvid; på ritningen bara en lampa där ljuset är tänt
      var lx = r.l ? r.l[0] : (minx + maxx) / 2, ly = r.l ? r.l[1] : (miny + maxy) / 2;
      if (l.n) text += '<g class="' + cls + '" data-a="' + r.a + '"><circle cx="' + lx + '" cy="' + ly + '" r="30" class="hs-hus-lampglod"/>' +
        '<circle cx="' + lx + '" cy="' + ly + '" r="13" class="hs-hus-lamp"/></g>';
    }
    svgTxt += golv + '<g class="hs-hus-mob">' + HUSET.fast + '</g><g class="hs-hus-mob hs-hus-flytt">' + husMobelSvg(husMobler()) + '</g><g mask="url(#hsOppna)">' + vagg + '</g>' + husDetalj() + text + '</svg>';
    plan.innerHTML = svgTxt;
    var gs = plan.querySelectorAll('.hs-hus-rum');
    for (i = 0; i < gs.length; i++) (function (g) {
      g.onclick = function (e) { if (e) e.stopPropagation(); var a = g.getAttribute('data-a'); hus.val = hus.val === a ? '' : a; drawHusGroup(); };
    })(gs[i]);
    c.appendChild(plan);
    }
    if (hus.red) { husFlyttbar(plan.querySelector('svg')); husRedPanel(c); return; }

    // Till höger: det valda rummet, annars en översikt
    var info = el('div', 'hs-hus-info');
    c.appendChild(info);
    if (!hus.ok) {
      info.appendChild(el('div', 'hs-hint', hus.laddar ? 'Hämtar rummen från Home Assistant …' : 'Rummen kunde inte hämtas från Home Assistant.'));
      return;
    }
    var vald = null;
    for (i = 0; i < RUM.length; i++) if (RUM[i].a === hus.val) vald = RUM[i];
    if (!vald) {
      // Rummen som en lista med sina färger (samma som på ritningen); ett tryck visar vad som är på där
      info.appendChild(el('div', 'hs-hus-rubrik', 'Rummen'));
      var tanda = 0;
      for (i = 0; i < RUM.length; i++) if (husRumLjus(RUM[i].a, all).n) tanda++;
      info.appendChild(el('div', 'hs-hus-under', tanda ? 'Ljus i ' + tanda + ' rum · tryck på ett rum' : 'Allt är släckt · tryck på ett rum'));
      var lista = el('div', 'hs-hus-lista');
      for (i = 0; i < RUM.length; i++) (function (r) {
        var pa = husPa(r.a, groups), rl = husRumLjus(r.a, all);
        var rad = el('div', 'hs-hus-legend' + (pa.length ? ' pa' : ''));
        rad.setAttribute('role', 'button');
        var ruta = el('span', 'hs-hus-swatch' + (rl.n ? ' tand' : ''));
        ruta.style.background = husRumFarg(r.a);
        rad.appendChild(ruta);
        var txt = el('span', 'hs-hus-legtext');
        txt.appendChild(el('span', 'hs-hus-legnamn', husNamn(r)));
        txt.appendChild(el('span', 'hs-hus-legsub', pa.length ? pa.length + ' på' + (rl.n ? ' · ' + rl.n + (rl.n === 1 ? ' tänd' : ' tända') : '') : 'Inget på'));
        rad.appendChild(txt);
        rad.onclick = function () { hus.val = r.a; hus.allt = false; drawHusGroup(); };
        lista.appendChild(rad);
      })(RUM[i]);
      info.appendChild(lista);
      info.scrollTop = top;
      return;
    }
    // Ett rum: det som är på just nu (och allt i rummet ett tryck bort)
    info.appendChild(button('hs-pill hs-hus-tillbaka', '‹ Alla rum', function () { hus.val = ''; drawHusGroup(); }));
    var rub = el('div', 'hs-hus-rubrik');
    var sw = el('span', 'hs-hus-swatch stor');
    sw.style.background = husRumFarg(vald.a);
    rub.appendChild(sw);
    rub.appendChild(document.createTextNode(husNamn(vald)));
    info.appendChild(rub);
    var m = husSaker(vald.a, groups), lampor = m.belysning || [], paNu = husPa(vald.a, groups), alla = 0;
    for (i = 0; i < HUS_DELAR.length; i++) if (m[HUS_DELAR[i]]) alla += m[HUS_DELAR[i]].length;
    info.appendChild(el('div', 'hs-hus-under', paNu.length ? paNu.length + ' på just nu' : (alla ? 'Inget är på just nu' : ' ')));
    if (lampor.length) {
      var ids = lampor.map(function (s) { return s.entity_id; }), knappar = el('div', 'hs-hus-knappar');
      knappar.appendChild(button('hs-pill', 'Tänd rummet', function () { call('light', 'turn_on', {entity_id: ids}); }));
      knappar.appendChild(button('hs-pill', 'Släck rummet', function () { call('light', 'turn_off', {entity_id: ids}); }));
      info.appendChild(knappar);
    }
    var grid = els.grid;
    els.grid = info;
    try {
      if (hus.allt) {
        for (i = 0; i < HUS_DELAR.length; i++) if (m[HUS_DELAR[i]]) section(DEL_NAMN[HUS_DELAR[i]], m[HUS_DELAR[i]]);
      } else if (paNu.length) section('På nu', paNu);
    } catch (e) {}
    els.grid = grid;
    if (!alla) info.appendChild(el('div', 'hs-hint', 'Inget kopplat i ' + husNamn(vald) + ' än. Lägg saker i rummet i Home Assistant (Inställningar → Områden).'));
    else if (alla > paNu.length || hus.allt) {
      var k2 = el('div', 'hs-hus-knappar');
      k2.appendChild(button('hs-pill', hus.allt ? 'Visa bara det som är på' : 'Visa allt i rummet (' + alla + ')', function () { hus.allt = !hus.allt; drawHusGroup(); }));
      info.appendChild(k2);
    }
    info.scrollTop = top;
  }
  /** Det som är på i rummet (lampor, media, dammsugare, fläktar, gardiner; inte kameror), i delarnas ordning. */
  function husPa(a, groups) {
    var m = husSaker(a, groups), ut = [];
    for (var i = 0; i < HUS_DELAR.length; i++) {
      var list = m[HUS_DELAR[i]] || [];
      for (var j = 0; j < list.length; j++) if (domain(list[j].entity_id) !== 'camera' && isOn(list[j])) ut.push(list[j]);
    }
    return ut;
  }
  // MARK: - Huset i 3D (2026-12-20): tv/hus3d.js laddas, och skanningarna (HUS3D_MODELL) kommer genom tv/hemmet.js, första gången.

  function hus3dLadda() {
    if (hus.d3) return;
    hus.d3 = 1;
    var filer = ['hus3d.js', 'hus3d-gl.js'], n = 0;
    function gick() { hus.d3 = -1; if (opened && grp.key === 'huset') drawHusGroup(); setTimeout(function () { if (!HUSET.ok) hus.d3 = 0; }, 60000); }
    function nasta() {
      if (n >= filer.length) { hus.d3 = window.Hus3D ? 2 : -1; if (opened && grp.key === 'huset' && !sheetId) drawHusGroup(); return; }
      var sc = document.createElement('script');
      sc.src = HS_BAS + filer[n++];
      sc.onload = nasta;
      sc.onerror = gick;
      document.body.appendChild(sc);
    }
    husetLadda(function (ok) { if (!ok) { gick(); return; } Hemmet.skript('modell', function (m) { if (m) nasta(); else gick(); }); });
  }
  // Kontrollrummets stil (2026-12-20, Yuri valde 3 av fem förslag): guldväggar mot svart, rummens färger på golvet
  // med en kant, mörka möbler och låga väggar. 2D är samma ritning rakt ovanifrån.
  var HUS_STIL = {golv: '#0A1520', rumAlfa: 0.3, rumKant: true, golvKant: null, tomt: '#070E16', vagg: '#E9C46A', vaggSida: '#5A4719',
    vaggKant: null, glas: 'rgba(90,200,250,0.65)', mobel: 'mono', monoFarg: '#233547', vaggH: 0.55,
    tre: {vaggKant: 'rgba(255,225,150,0.9)', monoFarg: '#33475C'}};
  var MOBEL_NAMN = {bed: 'Säng', sofa: 'Soffa', chair: 'Stol', table: 'Bord', storage: 'Skåp', television: 'TV', toilet: 'Toalett',
    sink: 'Handfat', bathtub: 'Badkar', stove: 'Spis', oven: 'Ugn', washerdryer: 'Tvättmaskin', refrigerator: 'Kyl'};
  var EXTRA_ORDNING = ['sang', 'dubbelsang', 'rakSoffa', 'fatolj', 'soffbord', 'matbord', 'skrivbord', 'tv', 'byra'];
  var EXTRA_NAMN = {sang: 'Säng', dubbelsang: 'Dubbelsäng', rakSoffa: 'Soffa', fatolj: 'Fåtölj', soffbord: 'Soffbord', matbord: 'Matbord',
    skrivbord: 'Skrivbord', tv: 'TV', byra: 'Byrå'};
  /** Möblernas ändringar (Prefs 'hus.mobler', i valvet): {v: 2, andra: {nyckel: {x, y, r, bort}}, extra: [{t, x, y, r}]}. */
  function husAndringar() {
    var m = prefsObj()['hus.mobler'];
    if (!m || m instanceof Array || m.v !== 2) m = {v: 2, andra: {}, extra: []};
    // + från husportalen (webb/huset.html, 2026-12-20): rum {område: {namn, farg}} och plan {vaggar, fonster} (rättad ritning)
    var andra = m.andra || {}, extra = m.extra || [], a, i;
    // Yuri 2026-12-30: "Ta bort alla möbler från alla rum". Allt som stod där räknas som borttaget en gång; märket 'tomt:1' följer
    // med nästa ändring som sparas, så det han ställer in sedan står kvar. Väggfärger, kök och badrum rörs inte.
    if (!andra['tomt:1'] && HUSET.ok) {
      andra = {'tomt:1': {bort: true}}; extra = [];
      for (a in HUSET.stod) for (i = 0; i < HUSET.stod[a].length; i++) andra[a + ':' + HUSET.stod[a][i]] = {bort: true};
    }
    return {v: 2, andra: andra, extra: extra, rum: m.rum || {}, plan: m.plan || null};
  }

  /** Ritningen: Three.js i 3D (tv/hus3d-gl.js) när plattan klarar WebGL, annars canvas (tv/hus3d.js); 2D och
   *  Flytta möbler är canvas rakt ovanifrån. 3D: dra för att vrida och luta. Tryck på ett rum för att välja det. */
  function hus3dPlan(c, plan, all, groups, platt) {
    c.appendChild(plan);
    if (hus.d3 !== 2) {
      hus3dLadda();
      plan.appendChild(el('div', 'hs-hint hs-hus-laddar', 'Bygger huset …'));
      return;
    }
    var rum = [], ljus = {}, i;
    for (i = 0; i < RUM.length; i++) {
      var r = RUM[i], l = hus.ok ? husRumLjus(r.a, all) : {n: 0, max: 0};
      rum.push({a: r.a, p: r.p, liten: r.liten});
      if (l.n) ljus[r.a] = l.max;
    }
    var and = husAndringar(), nyckel = JSON.stringify(and);
    if (!hus.scen || hus.scenNyckel !== nyckel) {
      hus.scen = Hus3D.scen({rum: rum, andra: and.andra, extra: and.extra, plan: and.plan, oppna: HUSET.oppna, fonster: HUSET.fonster, tomt: HUSET.rumTomt});
      hus.scenNyckel = nyckel;
      hus.glvy = null;   // ny scen: Three-vyn byggs om
    }
    var sc = hus.scen, bw = plan.clientWidth || 960, bh = plan.clientHeight || 852, dpr = Math.min(2, window.devicePixelRatio || 1);
    function vy() {
      return {yaw: platt ? 0 : hus.yaw, tilt: platt ? 0.0001 : hus.tilt, val: hus.red ? '' : hus.val, ljus: ljus, farg: husFargKarta(),
        stil: HUS_STIL, markera: hus.red ? hus.mval : '', valFarg: '#FFFFFF'};
    }
    var yta, ritaNu, traffNu, cv = null;
    if (!platt && window.Hus3DGL && Hus3DGL.status() === 2) {
      if (!hus.glvy) { try { var s3 = {}, k3; for (k3 in HUS_STIL) s3[k3] = HUS_STIL[k3]; for (k3 in HUS_STIL.tre) s3[k3] = HUS_STIL.tre[k3]; hus.glvy = Hus3DGL.skapa(sc, s3); } catch (e) { hus.glvy = null; hus.glFel = true; } }
    } else if (!platt && window.Hus3DGL && Hus3DGL.status() === 0 && !hus.glFel) {
      Hus3DGL.ladda(function (ok) { if (ok && opened && grp.key === 'huset' && !sheetId) drawHusGroup(); });
    }
    if (!platt && hus.glvy) {
      var gv = hus.glvy;
      yta = gv.el;
      plan.appendChild(yta);
      gv.storlek(bw, bh, dpr);
      ritaNu = function () { gv.rita(vy()); };
      traffNu = function (x, y) { return gv.traff(x, y); };
    } else {
      cv = document.createElement('canvas');
      cv.width = Math.round(bw * dpr); cv.height = Math.round(bh * dpr);
      cv.className = 'hs-hus-3d';
      plan.appendChild(cv);
      yta = cv;
      ritaNu = function () { Hus3D.rita(cv, sc, vy()); };
      traffNu = function (x, y) { return Hus3D.traff(cv, sc, vy(), x * cv.width / bw, y * cv.height / bh); };
    }
    var ritaPa = false;
    function rita() { ritaPa = false; ritaNu(); }
    rita();
    function pos(e) {
      var t = e.touches && e.touches.length ? e.touches[0] : (e.changedTouches && e.changedTouches.length ? e.changedTouches[0] : e);
      var b = yta.getBoundingClientRect();
      return [(t.clientX - b.left) * bw / (b.width || bw), (t.clientY - b.top) * bh / (b.height || bh), t.clientX, t.clientY];
    }
    function snart() { if (!ritaPa) { ritaPa = true; (window.requestAnimationFrame || function (f) { setTimeout(f, 30); })(rita); } }
    function flytta(e) {
      var d = hus.vrider;
      if (!d) return;
      if (e.preventDefault) e.preventDefault();
      var p = pos(e), dx = p[2] - d.x, dy = p[3] - d.y;
      if (!d.rort && Math.abs(dx) + Math.abs(dy) < 8) return;
      d.rort = true;
      if (d.mob) {   // Flytta möbler: möbeln följer fingret (5 cm i taget)
        var q = Hus3D.tillPlan(cv, sc, vy(), p[0] * cv.width / bw, p[1] * cv.height / bh);
        d.mob.c = [Math.round((q[0] - d.ox) * 20) / 20, Math.round((q[1] - d.oy) * 20) / 20];
        snart();
        return;
      }
      if (platt) return;
      hus.yaw = d.yaw + dx * 0.008;
      hus.tilt = Math.max(0.3, Math.min(1.2, d.tilt - dy * 0.004));
      snart();
    }
    function slapp() {
      var d = hus.vrider;
      document.removeEventListener('touchmove', flytta, false);
      document.removeEventListener('mousemove', flytta, false);
      document.removeEventListener('touchend', slapp, false);
      document.removeEventListener('mouseup', slapp, false);
      hus.vrider = null;
      if (!d) return;
      if (d.mob) {
        hus.mval = d.mob.nyckel;
        if (d.rort) husAndra(d.mob.nyckel, {x: d.mob.c[0], y: d.mob.c[1], r: d.mob.yaw});
      } else if (hus.red) {
        hus.mval = '';
      } else if (!d.rort) {
        var a = traffNu(d.cx, d.cy);
        if (a) { hus.val = hus.val === a ? '' : a; hus.allt = false; }
      }
      drawHusGroup();
    }
    function borja(e) {
      if (e.preventDefault) e.preventDefault();
      vila.touched = Date.now();
      var p = pos(e), d = {x: p[2], y: p[3], cx: p[0], cy: p[1], yaw: hus.yaw, tilt: hus.tilt, rort: false};
      if (hus.red && cv) {
        var ix = Hus3D.traffMobel(cv, sc, vy(), p[0] * cv.width / bw, p[1] * cv.height / bh);
        if (ix >= 0) {
          var q = Hus3D.tillPlan(cv, sc, vy(), p[0] * cv.width / bw, p[1] * cv.height / bh);
          d.mob = sc.mobler[ix]; d.ox = q[0] - d.mob.c[0]; d.oy = q[1] - d.mob.c[1];
        }
      }
      hus.vrider = d;
      document.addEventListener('touchmove', flytta, false);
      document.addEventListener('mousemove', flytta, false);
      document.addEventListener('touchend', slapp, false);
      document.addEventListener('mouseup', slapp, false);
    }
    yta.ontouchstart = borja;
    yta.onmousedown = borja;
  }
  /** Sparar en möbels ändring (flyttad, vriden, borttagen) och för den till valvet. */
  function husAndra(nyckel, varde) {
    var and = husAndringar();
    if (varde === null) delete and.andra[nyckel];
    else { var gl = and.andra[nyckel] || {}; for (var k in varde) if (varde.hasOwnProperty(k)) gl[k] = varde[k]; and.andra[nyckel] = gl; }   // behåll storleken
    husSparaMobler(and);
  }
  /** Panelen till höger i Flytta möbler: vald möbel (Vrid, Ta bort), Lägg till och Återställ. */
  function husRed3(c) {
    var info = el('div', 'hs-hus-info'), sc = hus.scen, m = null, i;
    c.appendChild(info);
    info.appendChild(el('div', 'hs-hus-rubrik', 'Flytta möbler'));
    info.appendChild(el('div', 'hs-hus-under', 'Dra en möbel dit du vill. Tryck på den för att vrida eller ta bort den.'));
    for (i = 0; sc && i < sc.mobler.length; i++) if (sc.mobler[i].nyckel === hus.mval) m = sc.mobler[i];
    if (m) {
      info.appendChild(el('div', 'hs-anp-h', (m.typ && EXTRA_NAMN[m.typ]) || MOBEL_NAMN[m.kat] || 'Möbel'));
      var k = el('div', 'hs-hus-knappar');
      k.appendChild(button('hs-pill', 'Vrid', function () { husAndra(m.nyckel, {x: m.c[0], y: m.c[1], r: (m.yaw + 90) % 360}); drawHusGroup(); }));
      k.appendChild(button('hs-pill', 'Ta bort', function () { husAndra(m.nyckel, {bort: true}); hus.mval = ''; drawHusGroup(); }));
      info.appendChild(k);
    }
    info.appendChild(el('div', 'hs-anp-h', 'Lägg till'));
    var l = el('div', 'hs-hus-knappar');
    for (i = 0; i < EXTRA_ORDNING.length; i++) (function (t) {
      l.appendChild(button('hs-pill', EXTRA_NAMN[t], function () {
        var and = husAndringar(), mitt = sc ? sc.c : [6, 8];
        and.extra.push({t: t, x: Math.round(mitt[0] * 20) / 20, y: Math.round(mitt[1] * 20) / 20, r: 0});
        hus.mval = 'x' + (and.extra.length - 1);
        husSparaMobler(and);
        drawHusGroup();
      }));
    })(EXTRA_ORDNING[i]);
    info.appendChild(l);
    var a = el('div', 'hs-hus-knappar');
    a.appendChild(button('hs-pill', 'Återställ möblerna', function () { var and = husAndringar(); and.andra = {}; and.extra = []; hus.mval = ''; husSparaMobler(and); drawHusGroup(); }));
    info.appendChild(a);
  }

  /** Möblerna går att dra (finger eller mus); ett tryck utan att dra väljer möbeln. */
  function husFlyttbar(sv) {
    if (!sv || !sv.createSVGPoint) return;
    var pt = sv.createSVGPoint();
    function pos(e) {
      var t = e.touches && e.touches.length ? e.touches[0] : (e.changedTouches && e.changedTouches.length ? e.changedTouches[0] : e);
      pt.x = t.clientX; pt.y = t.clientY;
      return pt.matrixTransform(sv.getScreenCTM().inverse());
    }
    function flytta(e) {
      var d = hus.drar;
      if (!d) return;
      if (e.preventDefault) e.preventDefault();
      var p = pos(e), nx = Math.round((p.x - d.dx) / 5) * 5, ny = Math.round((p.y - d.dy) / 5) * 5;
      nx = Math.max(30, Math.min(1090, nx)); ny = Math.max(10, Math.min(1460, ny));
      if (!d.flyttat && Math.abs(nx - d.m.x) < 8 && Math.abs(ny - d.m.y) < 8) return;
      d.flyttat = true; d.nx = nx; d.ny = ny;
      d.g.setAttribute('transform', 'translate(' + nx + ',' + ny + ') rotate(' + d.m.r + ')');
    }
    function slapp() {
      var d = hus.drar;
      document.removeEventListener('touchmove', flytta, false);
      document.removeEventListener('mousemove', flytta, false);
      document.removeEventListener('touchend', slapp, false);
      document.removeEventListener('mouseup', slapp, false);
      if (!d) return;
      hus.drar = null;
      if (d.flyttat) { d.list[d.i].x = d.nx; d.list[d.i].y = d.ny; husSparaMobler(d.list); }
      hus.mval = d.i;
      drawHusGroup();
    }
    var gs = sv.querySelectorAll('.hs-hus-m');
    for (var i = 0; i < gs.length; i++) (function (g) {
      function borja(e) {
        if (e.preventDefault) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
        vila.touched = Date.now();
        var list = husMobler(), idx = +g.getAttribute('data-i'), m = list[idx], p = pos(e);
        if (!m) return;
        hus.drar = {i: idx, g: g, m: m, list: list, dx: p.x - m.x, dy: p.y - m.y, flyttat: false};
        g.setAttribute('class', 'hs-hus-m val drar');
        document.addEventListener('touchmove', flytta, false);
        document.addEventListener('mousemove', flytta, false);
        document.addEventListener('touchend', slapp, false);
        document.addEventListener('mouseup', slapp, false);
      }
      g.addEventListener('touchstart', borja, false);
      g.addEventListener('mousedown', borja, false);
    })(gs[i]);
    sv.onclick = function (e) { if (e && e.target === sv && hus.mval >= 0) { hus.mval = -1; drawHusGroup(); } };
  }
  /** Panelen till höger när möblerna flyttas: vald möbel (Vrid, Ta bort), Lägg till och Återställ. */
  function husRedPanel(c) {
    var info = el('div', 'hs-hus-info'), list = husMobler(), i;
    c.appendChild(info);
    info.appendChild(el('div', 'hs-hus-rubrik', 'Flytta möbler'));
    info.appendChild(el('div', 'hs-hus-under', 'Dra en möbel dit du vill. Tryck på den för att vrida eller ta bort den.'));
    var m = list[hus.mval];
    if (m) {
      info.appendChild(el('div', 'hs-anp-h', MOBEL[m.t].n));
      var k = el('div', 'hs-hus-knappar');
      k.appendChild(button('hs-pill', 'Vrid', function () { list[hus.mval].r = (m.r + 90) % 360; husSparaMobler(list); drawHusGroup(); }));
      k.appendChild(button('hs-pill', 'Ta bort', function () { list.splice(hus.mval, 1); hus.mval = -1; husSparaMobler(list); drawHusGroup(); }));
      info.appendChild(k);
    }
    info.appendChild(el('div', 'hs-anp-h', 'Lägg till'));
    var l = el('div', 'hs-hus-knappar');
    for (i = 0; i < MOBEL_ORDNING.length; i++) (function (t) {
      l.appendChild(button('hs-pill', MOBEL[t].n, function () {
        var ny = husMobler();
        ny.push({t: t, x: 560, y: 900, r: 0});
        hus.mval = ny.length - 1;
        husSparaMobler(ny);
        drawHusGroup();
      }));
    })(MOBEL_ORDNING[i]);
    info.appendChild(l);
    var a = el('div', 'hs-hus-knappar');
    a.appendChild(button('hs-pill', 'Återställ möblerna', function () { hus.mval = -1; husSparaMobler(null); drawHusGroup(); }));
    info.appendChild(a);
  }
  function esc(x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // MARK: - Påminnelser (2026-12-19): O.R.T.I. ropar ut kalenderns händelser

  // Automationen "O.R.T.I. påminnelse" i Home Assistant (tools/ha/orti-paminnelse.yaml) skickar händelsen
  // orti_paminnelse {text, summary, start, location} före varje bokning, och samma text till Google-högtalarna.
  // Paddan säger den med O.R.T.I.:s röst (Jarvis) och väcker skärmen. Webbens Paddan-flik skriver den bara i samtalet.
  var pam = {id: 0, senast: ''};
  function paminnLyssna() {
    if (pam.id || !window.Hass || Hass.status() !== 'ok' || !Hass.stream) return;
    pam.id = Hass.stream({type: 'subscribe_events', event_type: 'orti_paminnelse'}, function (err, ev) {
      if (err) { pam.id = 0; return; }   // kontakten bröts: prenumereras igen när den är tillbaka
      if (ev && ev.data) paminn(ev.data);
    }) || 0;
  }
  function paminn(d) {
    var text = String(d.text || ('Påminnelse: ' + (d.summary || 'en händelse'))).trim();
    var nyckel = text + '|' + (d.start || '');
    if (nyckel === pam.senast) return;   // samma påminnelse två gånger (två kopplingar)
    pam.senast = nyckel;
    build();
    say('orti', text);
    if (!window.FMTVAndroid) return;      // webben: bara i samtalet
    try { if (FMTVAndroid.rorelseVaken) FMTVAndroid.rorelseVaken(); } catch (e) {}
    if (vila.on) setVila(false);
    if (!(window.Orti && Orti.say && Orti.say(text, true)) && window.FreeMyTV && FreeMyTV.toast) FreeMyTV.toast(text);
  }

  // MARK: - Kalendern (2026-12-19): ett tryck på kalendern öppnar de kommande 30 dagarna, dag för dag

  var kal = {evs: null, at: 0, busy: false, dagar: 30};
  var KAL_FARG = ['#FF453A', '#0A84FF', '#30D158', '#FF9F0A', '#BF5AF2', '#64D2FF', '#FFD60A', '#FF375F'];
  function dayKey(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  /** Händelserna från i dag 00:00 och kal.dagar framåt, från alla kalendrar (med kalenderns namn och färg). */
  function fetchKal(force) {
    if (!window.Hass || Hass.status() !== 'ok' || kal.busy) return;
    if (!force && kal.evs && Date.now() - kal.at < 300000) return;
    var cals = calendars();
    if (!cals.length) { kal.evs = []; kal.at = Date.now(); return; }
    kal.busy = true;
    var from = new Date(); from.setHours(0, 0, 0, 0);
    var to = new Date(from.getTime() + kal.dagar * 86400000);
    var iso = function (d) { return dayKey(d) + 'T00:00:00'; };
    Hass.request({type: 'call_service', domain: 'calendar', service: 'get_events', target: {entity_id: cals},
      service_data: {start_date_time: iso(from), end_date_time: iso(to)}, return_response: true}, function (err, res) {
      var all = [], r = !err && res && res.response;
      if (r) for (var k in r) if (r.hasOwnProperty(k) && r[k] && r[k].events) {
        var st = state(k), cn = st ? name(st) : k, ci = cals.indexOf(k);
        for (var i = 0; i < r[k].events.length; i++) {
          var ev = r[k].events[i];
          ev._cal = cn;
          ev._id = k;
          ev._farg = KAL_FARG[(ci < 0 ? 0 : ci) % KAL_FARG.length];
          all.push(ev);
        }
      }
      all.sort(function (a, b) {
        var x = String(a.start), y = String(b.start);
        // Heldag först samma dag
        if (x.slice(0, 10) === y.slice(0, 10) && (x.length <= 10) !== (y.length <= 10)) return x.length <= 10 ? -1 : 1;
        return x.localeCompare(y);
      });
      kal.evs = err ? (kal.evs || []) : all;
      kal.err = !!err;
      kal.at = Date.now();
      kal.busy = false;
      if (grp.key === 'kalender' && !sheetId) drawCalGroup();
      if (opened && hem3dPa()) hem3dRita();   // sidan Kalender
    });
  }
  function dagRubrik(key) {
    var t = new Date(); t.setHours(0, 0, 0, 0);
    if (key === dayKey(t)) return 'I dag';
    if (key === dayKey(new Date(t.getTime() + 86400000))) return 'I morgon';
    var p = key.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    return DAGAR[d.getDay()] + ' ' + d.getDate() + ' ' + MAN[d.getMonth()];
  }
  // Vilka kalendrar som visas (2026-12-31). Alla hämtas som förut; valet bestämmer bara vad som syns, så det slår igenom direkt.
  function synliga(evs) {
    var dolda = cfg().kal;
    return (evs || []).filter(function (ev) { return !dolda[ev._id]; });
  }
  function kalValda() {
    var dolda = cfg().kal;
    return calendars().filter(function (id) { return !dolda[id]; }).length;
  }
  /** Alla är dolda (inte: Home Assistant har inte svarat än). */
  function kalInga() { return calendars().length > 0 && !kalValda(); }
  /** Välj kalendrar, bakom samma kod som Anpassa. Från kalenderns fönster (inte sidan i Ljus 3D) går krysset tillbaka dit. */
  function valjKalMedKod() {
    var fran = grp.key === 'kalender';
    medKod(function () { sheetId = ''; grp.key = ''; drawValjKal(fran); els.sheet.className = 'hs-sheet on'; });
  }
  function drawValjKal(fran) {
    chatHome();
    var c = els.card, cf = cfg(), cals = calendars(), old = c.querySelector('.hs-valj'), top = old ? old.scrollTop : 0;
    while (c.firstChild) c.removeChild(c.firstChild);
    c.className = 'hs-card hs-anp';
    var head = el('div', 'hs-chead'), tt = el('div', 'hs-ctitle hs-anp-title');
    tt.appendChild(el('div', 'hs-cname', 'Välj kalendrar'));
    tt.appendChild(el('div', 'hs-csub', kalValda() + ' av ' + cals.length + ' visas på Paddan'));
    head.appendChild(tt);
    head.appendChild(button('hs-x', '✕', function () { closeSheet(true); if (fran) openGroup('kalender'); }));
    c.appendChild(head);
    var body = el('div', 'hs-anp-body hs-valj');
    c.appendChild(body);
    if (!cals.length) body.appendChild(el('div', 'hs-hint', 'Inga kalendrar från Home Assistant just nu.'));
    cals.map(function (id, i) { return {id: id, n: name(state(id)), f: KAL_FARG[i % KAL_FARG.length]}; })
      .sort(function (a, b) { return a.n.localeCompare(b.n, 'sv'); })
      .forEach(function (k) {
        var dold = !!cf.kal[k.id];
        var b = button('hs-anp-row hs-valj-rad' + (dold ? ' off' : ''), '', function () {
          var c2 = cfg();
          if (c2.kal[k.id]) delete c2.kal[k.id]; else c2.kal[k.id] = 1;
          saveCfg(c2);
          drawValjKal(fran);
        });
        var dot = el('span', 'hs-kal-dot'), t = el('div', 'hs-anp-t');
        dot.style.background = k.f;
        b.appendChild(dot);
        t.appendChild(el('div', 'hs-anp-n', k.n));
        b.appendChild(t);
        b.appendChild(el('div', 'hs-anp-b vis' + (dold ? '' : ' on'), dold ? 'Dold' : 'Visas'));
        b.setAttribute('aria-pressed', dold ? 'false' : 'true');
        b.setAttribute('aria-label', k.n);
        body.appendChild(b);
      });
    body.scrollTop = top;
  }
  function drawCalGroup() {
    chatHome();
    fetchKal(false);
    var c = els.card, old = c.querySelector('.hs-grp-body'), top = old ? old.scrollTop : 0;
    while (c.firstChild) c.removeChild(c.firstChild);
    c.className = 'hs-card hs-grp hs-kal';
    var head = el('div', 'hs-chead');
    var tt = el('div', 'hs-ctitle hs-anp-title');
    tt.appendChild(el('div', 'hs-cname', 'Kalender'));
    tt.appendChild(el('div', 'hs-csub', 'De kommande ' + kal.dagar + ' dagarna'));
    head.appendChild(tt);
    head.appendChild(button('hs-pill hs-kal-valj', 'Välj kalendrar', valjKalMedKod));
    head.appendChild(button('hs-x', '✕', function () { closeSheet(true); }));
    c.appendChild(head);
    var body = el('div', 'hs-grp-body');
    c.appendChild(body);
    if (!kal.evs) { body.appendChild(el('div', 'hs-hint', 'Hämtar kalendern …')); return; }
    if (kal.err && !kal.evs.length) { body.appendChild(el('div', 'hs-hint', 'Kunde inte hämta kalendern. Försöker igen om en stund.')); return; }
    if (kalInga()) { body.appendChild(el('div', 'hs-hint', 'Inga kalendrar är valda. Tryck på Välj kalendrar.')); return; }
    var now = Date.now(), t0 = new Date(); t0.setHours(0, 0, 0, 0);
    var idag = dayKey(t0), last = '', n = 0, evs = synliga(kal.evs);
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i], s = String(ev.start || ''), e = String(ev.end || ''), hel = s.length <= 10;
      var endT = new Date(hel ? e + 'T00:00:00' : e).getTime();
      if (!isNaN(endT) && endT <= now) continue;   // redan slut
      var key = s.slice(0, 10);
      if (key < idag) key = idag;                  // pågår sedan tidigare: står under I dag
      if (key !== last) {
        body.appendChild(el('div', 'hs-kal-dag' + (key === idag ? ' idag' : ''), dagRubrik(key)));
        last = key;
      }
      var row = el('div', 'hs-kal-ev');
      var dot = el('span', 'hs-kal-dot');
      dot.style.background = ev._farg;
      row.appendChild(dot);
      var tid = 'Heldag';
      if (!hel) {
        var ds = new Date(s), de = new Date(e);
        tid = isNaN(ds.getTime()) ? '' : (s.slice(0, 10) < idag ? 'Pågår' : hhmm(ds)) + (isNaN(de.getTime()) ? '' : '–' + hhmm(de));
      }
      row.appendChild(el('span', 'hs-kal-tid', tid));
      var txt = el('span', 'hs-kal-txt');
      txt.appendChild(el('span', 'hs-kal-s', ev.summary || 'Händelse'));
      var mer = [];
      if (ev.location) mer.push(ev.location);
      if (ev._cal) mer.push(ev._cal);
      if (mer.length) txt.appendChild(el('span', 'hs-kal-m', mer.join(' · ')));
      row.appendChild(txt);
      body.appendChild(row);
      n++;
    }
    if (!n) body.appendChild(el('div', 'hs-hint', 'Inget i kalendrarna de kommande ' + kal.dagar + ' dagarna.'));
    body.scrollTop = top;
  }

  // MARK: - Anpassa (2026-12-18): delarnas och rutornas ordning, vilka som syns, egna namn och utseendet

  var DELAR = ['idag', 'orti', 'hemma', 'huset', 'appar', 'gast', 'belysning', 'media', 'kameror', 'sakerhet', 'stadning', 'flaktar', 'gardiner', 'scener'];
  var DEL_NAMN = {idag: 'Idag', orti: 'O.R.T.I.', appar: 'Appar', hemma: 'Hemma', huset: 'Huset', gast: 'Gäst-wifi', media: 'Media', belysning: 'Belysning', stadning: 'Städning',
    flaktar: 'Fläktar', gardiner: 'Gardiner', scener: 'Scener', kameror: 'Kameror', sakerhet: 'Säkerhet'};
  var DEL_DOMAN = {media: 'media_player', belysning: 'light', stadning: 'vacuum', flaktar: 'fan', gardiner: 'cover', scener: 'scene',
    kameror: 'camera', sakerhet: 'smoke'};
  var FARGER = [['vit', 'Vit'], ['guld', 'Guld'], ['bla', 'Blå'], ['gron', 'Grön'], ['lila', 'Lila'], ['rosa', 'Rosa']];
  var BAKGRUNDER = [['bla', 'Djupblå'], ['svart', 'Svart'], ['grafit', 'Grafit'], ['natt', 'Midnatt']];
  var STORLEKAR = [['s', 'Små'], ['m', 'Normala'], ['l', 'Stora']];
  var VISNINGAR = [['samlad', 'Samlade rutor'], ['utfalld', 'Allt utfällt']];
  var STILAR = [['standard', 'Standard'], ['hud', 'Kontrollrum'], ['hem3d', 'Ljus 3D']];   // stilen (2026-12-19): Kontrollrum = st-hud i hemstyr.css
  var anp = {open: false, flik: 'utseende'};

  /** Inställningarna (läses varje gång, så att det valvet för med sig syns direkt). */
  function cfg() {
    var x = prefsObj()['hemstyr.anpassa'];
    x = x && typeof x === 'object' ? x : {};
    return {delar: x.delar instanceof Array ? x.delar : [], dolda: x.dolda || {}, ordning: x.ordning || {}, gomda: x.gomda || {}, kal: x.kal || {},
      namn: x.namn || {}, kod: /^\d{4}$/.test(x.kod || '') ? x.kod : '', farg: x.farg || 'vit', bakgrund: x.bakgrund || 'bla', storlek: x.storlek || 'm', visning: x.visning || 'samlad',
      stil: x.stil === 'hud' || x.stil === 'hem3d' ? x.stil : 'standard', lage: /^(ljust|morkt|natt)$/.test(x.lage) ? x.lage : 'auto'};
  }
  function saveCfg(c) {
    var o = {};
    if (c.delar.length) o.delar = c.delar;
    if (Object.keys(c.dolda).length) o.dolda = c.dolda;
    if (Object.keys(c.ordning).length) o.ordning = c.ordning;
    if (Object.keys(c.gomda).length) o.gomda = c.gomda;
    if (Object.keys(c.kal).length) o.kal = c.kal;
    if (Object.keys(c.namn).length) o.namn = c.namn;
    if (c.kod) o.kod = c.kod;
    if (c.farg !== 'vit') o.farg = c.farg;
    if (c.bakgrund !== 'bla') o.bakgrund = c.bakgrund;
    if (c.storlek !== 'm') o.storlek = c.storlek;
    if (c.stil !== 'standard') o.stil = c.stil;
    if (c.lage !== 'auto') o.lage = c.lage;
    if (c.visning !== 'samlad') o.visning = c.visning;
    if (typeof Prefs !== 'undefined') Prefs.set('hemstyr.anpassa', Object.keys(o).length ? o : {});
    look();
    render();
    // Till valvet direkt: Paddan (shared/valvtv.js) och webbens Paddan-flik (webb/shim.js, WEBB_hemstyrSparad).
    try { if (window.ValvTV && ValvTV.on && ValvTV.on()) setTimeout(function () { ValvTV.sync(true); }, 1500); } catch (e) {}
    try { if (window.WEBB_hemstyrSparad) window.WEBB_hemstyrSparad(); } catch (e2) {}
  }
  /** Delarnas ordning: den sparade, och delar som inte fanns när den sparades på sin vanliga plats. */
  function delOrder() {
    var saved = cfg().delar, out = [], i;
    for (i = 0; i < saved.length; i++) if (DEL_NAMN[saved[i]] && out.indexOf(saved[i]) < 0) out.push(saved[i]);
    for (i = 0; i < DELAR.length; i++) if (out.indexOf(DELAR[i]) < 0) out.splice(Math.min(i, out.length), 0, DELAR[i]);
    return out;
  }
  /** Enheterna per domän (lampor, media …); utan de gömda om hide. */
  function entityGroups(all, hide) {
    var g = {light: [], media_player: [], vacuum: [], fan: [], cover: [], scene: [], camera: [], smoke: []}, gomda = cfg().gomda;
    for (var i = 0; i < all.length; i++) {
      if (!allowed(all[i]) || (hide && gomda[all[i].entity_id])) continue;
      var d = domain(all[i].entity_id);
      if (d === 'script') d = 'scene';
      if (d === 'binary_sensor') d = 'smoke';
      if (g[d]) g[d].push(all[i]);
    }
    return g;
  }
  /** Rutorna i en del: den sparade ordningen först, nya efter i bokstavsordning. */
  function ordered(key, list) {
    var ord = cfg().ordning[key] || [];
    return (list || []).slice().sort(function (a, b) {
      var ia = ord.indexOf(a.entity_id), ib = ord.indexOf(b.entity_id);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0) return -1;
      if (ib >= 0) return 1;
      return byName(a, b);
    });
  }
  /** Utseendet som klasser på panelen (hemstyr.css): f- färg, b- bakgrund, z- storlek. */
  /** Ljus 3D täcker hela skärmen: hemskärmens rörliga bild (holo4.js) under den ritas inte så länge (2026-12-30, plattan är svag). */
  var tackt = false;
  function vilaUnder() {
    var on = opened && hem3dPa();
    if (!window.Holo4 || !Holo4.pause) return;
    if (on && Holo4.isRunning()) { tackt = true; Holo4.pause(true); }
    else if (!on && tackt) { tackt = false; Holo4.pause(false); }
  }
  function look() {
    if (!root) return;
    var c = cfg();
    vilaUnder();
    root.className = root.className.replace(/ (f|b|z|v)-[a-z]+/g, '').replace(/ st-(hud|hem3d|ljus|mork)/g, '') + ' f-' + c.farg + ' b-' + c.bakgrund
      + ' z-' + c.storlek + ' v-' + (c.visning === 'utfalld' ? 'utfalld' : 'samlad') + (c.stil === 'hud' ? ' st-hud' : hem3dPa() ? ' st-hem3d' + {ljust: ' st-ljus', morkt: ' st-mork', natt: ''}[hem3dLage()] : '');
  }
  function movable(arr, i, d) {
    var j = i + d;
    if (j < 0 || j >= arr.length) return arr;
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    return arr;
  }

  // MARK: - Kod för Anpassa och Starta om (2026-12-19, Yuri: "en kod för att öppna anpassa och lägg till starta om")

  /** Anpassa via koden: Paddan frågar efter den om en är satt (webbens Paddan-flik på mobilen öppnar direkt). */
  function anpassaMedKod() { medKod(openAnpassa); }
  function medKod(oppna) {
    var k = cfg().kod;
    if (!k || !window.FMTVAndroid) { oppna(); return; }
    openKod('Skriv koden', function (v) { return v === k ? (oppna(), true) : false; }, true);
  }
  /** Laddar om My TV (nyaste koden från jsDelivr), som en omstart av appen. */
  function omstart() {
    closeSheet(true);
    if (window.FreeMyTV && FreeMyTV.toast) FreeMyTV.toast('Startar om …');
    setTimeout(function () { try { location.reload(); } catch (e) {} }, 400);
  }
  /** Knappsatsen: fyra siffror. kolla: done(kod) svarar true om koden stämmer, annars skakar den och töms. */
  function openKod(title, done, kolla) {
    sheetId = '';
    anp.open = false;
    grp.key = '';
    var kod = '';
    var c = els.card;
    while (c.firstChild) c.removeChild(c.firstChild);
    c.className = 'hs-card hs-kod';
    var head = el('div', 'hs-chead');
    var tt = el('div', 'hs-ctitle hs-anp-title');
    tt.appendChild(el('div', 'hs-cname', title));
    head.appendChild(tt);
    head.appendChild(button('hs-x', '✕', function () { closeSheet(true); }));
    c.appendChild(head);
    var dots = el('div', 'hs-kod-dots');
    var pad = el('div', 'hs-kod-pad');
    function rita(fel) {
      dots.className = 'hs-kod-dots' + (fel ? ' fel' : '');
      var t = '';
      for (var i = 0; i < 4; i++) t += i < kod.length ? '●' : '○';
      dots.textContent = t;
    }
    function tryck(x) {
      if (x === '⌫') { kod = kod.slice(0, -1); rita(false); return; }
      if (kod.length >= 4) return;
      kod += x;
      rita(false);
      if (kod.length < 4) return;
      var v = kod;
      setTimeout(function () {
        if (!kolla) { closeSheet(true); done(v); els.sheet.className = 'hs-sheet on'; return; }
        if (done(v)) return;
        kod = '';
        rita(true);
      }, 150);
    }
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
    for (var i = 0; i < keys.length; i++) (function (x) {
      if (!x) { pad.appendChild(el('div', 'hs-kod-k tom')); return; }
      pad.appendChild(button('hs-kod-k', x, function () { tryck(x); }));
    })(keys[i]);
    c.appendChild(dots);
    c.appendChild(pad);
    rita(false);
    els.sheet.className = 'hs-sheet on';
  }

  function openAnpassa() {
    sheetId = '';
    anp.open = true;
    drawAnpassa();
    els.sheet.className = 'hs-sheet on';
  }
  function drawAnpassa() {
    chatHome();
    var c = els.card, cf = cfg();
    while (c.firstChild) c.removeChild(c.firstChild);
    c.className = 'hs-card hs-anp';
    var head = el('div', 'hs-chead');
    var tt = el('div', 'hs-ctitle hs-anp-title');
    tt.appendChild(el('div', 'hs-cname', 'Anpassa O.R.T.I. Hem'));
    tt.appendChild(el('div', 'hs-csub', 'Sparas i valvet: samma på Paddan och i Paddan-fliken på mobilen'));
    head.appendChild(tt);
    head.appendChild(button('hs-x', '✕', closeSheet));
    c.appendChild(head);
    var tabs = el('div', 'hs-pills hs-anp-tabs');
    var flikar = [['utseende', 'Utseende'], ['delar', 'Delar'], ['rutor', 'Rutor']];
    for (var i = 0; i < flikar.length; i++) (function (t) {
      tabs.appendChild(button('hs-pill' + (anp.flik === t[0] ? ' on' : ''), t[1], function () { anp.flik = t[0]; drawAnpassa(); }));
    })(flikar[i]);
    c.appendChild(tabs);
    var body = el('div', 'hs-anp-body');
    c.appendChild(body);
    if (anp.flik === 'utseende') anpUtseende(body, cf);
    else if (anp.flik === 'delar') anpDelar(body, cf);
    else anpRutor(body, cf);
  }
  function pills(parent, title, kind, list, cur, onPick) {
    var g = el('div', 'hs-group');
    g.appendChild(el('div', 'hs-gt', title));
    var ps = el('div', 'hs-pills');
    for (var i = 0; i < list.length; i++) (function (it) {
      var b = button('hs-pill sw' + (cur === it[0] ? ' on' : ''), '', function () { onPick(it[0]); });
      if (kind) b.appendChild(el('span', 'hs-dot ' + kind + '-' + it[0]));
      b.appendChild(document.createTextNode(it[1]));
      ps.appendChild(b);
    })(list[i]);
    g.appendChild(ps);
    parent.appendChild(g);
  }
  function anpUtseende(body, cf) {
    pills(body, 'Stil', '', STILAR, cf.stil, function (v) { cf.stil = v; saveCfg(cf); drawAnpassa(); });
    if (cf.stil === 'hem3d') { anpLage(body, cf); return anpResten(body, cf); }   // färgerna och storlekarna nedan gäller rutorna i de andra stilarna
    pills(body, 'Visning', '', VISNINGAR, cf.visning, function (v) { cf.visning = v; saveCfg(cf); drawAnpassa(); });
    pills(body, 'Färg på rutor som är på', 'dot-f', FARGER, cf.farg, function (v) { cf.farg = v; saveCfg(cf); drawAnpassa(); });
    pills(body, 'Bakgrund', 'dot-b', BAKGRUNDER, cf.bakgrund, function (v) { cf.bakgrund = v; saveCfg(cf); drawAnpassa(); });
    pills(body, 'Rutornas storlek', '', STORLEKAR, cf.storlek, function (v) { cf.storlek = v; saveCfg(cf); drawAnpassa(); });
    anpResten(body, cf);
  }
  /** Ljust, mörkt, natt eller automatiskt, med små bilder som i iPhones inställningar. */
  function anpLage(body, cf) {
    var g = el('div', 'hs-group'), r = el('div', 'hs-lagen'), L = [['ljust', 'Ljust'], ['morkt', 'Mörkt'], ['natt', 'Natt'], ['auto', 'Automatiskt']];
    g.appendChild(el('div', 'hs-gt', 'Läge'));
    for (var i = 0; i < L.length; i++) (function (l) {
      var b = button('hs-lage' + (cf.lage === l[0] ? ' on' : ''), '', function () { cf.lage = l[0]; saveCfg(cf); drawAnpassa(); }), m = el('div', 'hs-lagebild l-' + l[0]);
      m.appendChild(el('i')); m.appendChild(el('b')); m.appendChild(el('u'));
      b.appendChild(m); b.appendChild(el('div', 'hs-lagenamn', l[1])); b.appendChild(el('div', 'hs-lagering'));
      r.appendChild(b);
    })(L[i]);
    g.appendChild(r);
    g.appendChild(el('div', 'hs-hint', 'Automatiskt är ljust på dagen, mörkt när solen har gått ner och natt under Paddans nattider.'));
    body.appendChild(g);
  }
  function anpResten(body, cf) {
    // Mitten i Kontrollrummet (2026-12-19, Yuri: "jag ska kunna välja mellan de alternativen som finns"): samma val som
    // Hemskärm → Utseende → Assistenten (tv/uggla.js, Prefs 'orti.visas'). Kärnan visar Barça-märket på matchdag.
    // Kontrollrummet (2026-12-19, Yuri: "flytta in kontrollrum under anpassa"): på Paddan visas det härifrån
    // (window.PaddanKontrollrum, android/padda.js) tills favoriten O.R.T.I. Hem trycks eller plattan vilar.
    if (window.PaddanKontrollrum || kontrollrum()) {
      var gkr = el('div', 'hs-group');
      gkr.appendChild(el('div', 'hs-gt', 'Kontrollrum'));
      gkr.appendChild(button('hs-pill on', 'Visa Kontrollrummet', function () {
        closeSheet(true);
        if (window.PaddanKontrollrum) window.PaddanKontrollrum(); else close();
      }));
      body.appendChild(gkr);
    }
    if ((kontrollrum() || window.PaddanKontrollrum) && window.OrtiUgglaLage && typeof Prefs !== 'undefined') {
      pills(body, 'Mitten i Kontrollrummet', '', [['karna', 'Kärnan'], ['uggla', 'Ugglan']], OrtiUgglaLage.visas(), function (v) {
        Prefs.set('orti.visas', v);
        drawAnpassa();
      });
    }
    if (hem3dPa() && Hem3D.harVy('fart')) {   // mätningen av plattan (2026-12-30)
      var gf = el('div', 'hs-group');
      gf.appendChild(el('div', 'hs-gt', 'Farten'));
      gf.appendChild(button('hs-pill', 'Mät farten', function () { closeSheet(true); Hem3D.vy('fart'); }));
      body.appendChild(gf);
    }
    var g = el('div', 'hs-group');
    g.appendChild(button('hs-pill', 'Återställ allt', function () {
      if (window.confirm && !window.confirm('Återställa ordning, namn och utseende i O.R.T.I. Hem?')) return;
      saveCfg({delar: [], dolda: {}, ordning: {}, gomda: {}, namn: {}, kal: cf.kal, kod: cf.kod, farg: 'vit', bakgrund: 'bla', storlek: 'm', visning: 'samlad', stil: 'standard'});
      drawAnpassa();
    }));
    body.appendChild(g);
    // Kod för Anpassa (2026-12-19): fyra siffror som Paddan frågar efter innan Anpassa öppnas.
    var gk = el('div', 'hs-group');
    gk.appendChild(el('div', 'hs-gt', 'Kod för Anpassa' + (cf.kod ? ' · på' : ' · av')));
    gk.appendChild(button('hs-pill', cf.kod ? 'Byt kod' : 'Sätt en kod', function () {
      openKod('Välj en kod', function (k) { var c2 = cfg(); c2.kod = k; saveCfg(c2); anp.open = true; drawAnpassa(); });
    }));
    if (cf.kod) gk.appendChild(button('hs-pill', 'Ta bort koden', function () { var c2 = cfg(); c2.kod = ''; saveCfg(c2); drawAnpassa(); }));
    body.appendChild(gk);
  }
  /** En rad i listan: namnet, (byt namn), upp, ner och visas/dold. */
  function anpRow(parent, title, sub, hidden, onUp, onDown, onToggle, onRename) {
    var r = el('div', 'hs-anp-row' + (hidden ? ' off' : ''));
    var t = el('div', 'hs-anp-t');
    t.appendChild(el('div', 'hs-anp-n', title));
    if (sub) t.appendChild(el('div', 'hs-anp-s', sub));
    r.appendChild(t);
    var a = el('div', 'hs-anp-a');
    if (onRename) a.appendChild(button('hs-anp-b', 'Namn', onRename));
    var up = button('hs-anp-b sym', '', onUp); up.innerHTML = svg('up'); a.appendChild(up);
    var dn = button('hs-anp-b sym', '', onDown); dn.innerHTML = svg('down'); a.appendChild(dn);
    a.appendChild(button('hs-anp-b vis' + (hidden ? '' : ' on'), hidden ? 'Dold' : 'Visas', onToggle));
    r.appendChild(a);
    parent.appendChild(r);
  }
  function anpDelar(body, cf) {
    var order = delOrder();
    body.appendChild(el('div', 'hs-hint', 'Ordningen uppifrån och ner i panelen. Dolda delar syns inte alls.'));
    for (var i = 0; i < order.length; i++) (function (key, idx) {
      anpRow(body, DEL_NAMN[key], '', !!cf.dolda[key],
        function () { cf.delar = movable(delOrder(), idx, -1); saveCfg(cf); drawAnpassa(); },
        function () { cf.delar = movable(delOrder(), idx, 1); saveCfg(cf); drawAnpassa(); },
        function () { if (cf.dolda[key]) delete cf.dolda[key]; else cf.dolda[key] = 1; saveCfg(cf); drawAnpassa(); });
    })(order[i], i);
  }
  function anpRutor(body, cf) {
    var all = window.Hass && Hass.status() === 'ok' ? Hass.all() : [];
    if (!all.length) { body.appendChild(el('div', 'hs-hint', 'Home Assistant är inte kopplad, så rutorna går inte att visa just nu.')); return; }
    var groups = entityGroups(all, false), any = false, order = delOrder();
    for (var o = 0; o < order.length; o++) {
      var key = order[o], dom = DEL_DOMAN[key];
      if (!dom || !groups[dom].length) continue;
      any = true;
      body.appendChild(el('div', 'hs-anp-h', DEL_NAMN[key]));
      var list = ordered(key, groups[dom]), ids = [];
      for (var k = 0; k < list.length; k++) ids.push(list[k].entity_id);
      for (var i = 0; i < list.length; i++) (function (s, idx, key2, ids2) {
        var id = s.entity_id;
        anpRow(body, name(s), cf.namn[id] ? realName(s) : '', !!cf.gomda[id],
          function () { cf.ordning[key2] = movable(ids2.slice(), idx, -1); saveCfg(cf); drawAnpassa(); },
          function () { cf.ordning[key2] = movable(ids2.slice(), idx, 1); saveCfg(cf); drawAnpassa(); },
          function () { if (cf.gomda[id]) delete cf.gomda[id]; else cf.gomda[id] = 1; saveCfg(cf); drawAnpassa(); },
          function () {
            var n = window.prompt ? window.prompt('Namn i O.R.T.I. Hem (tomt = Home Assistants namn)', cf.namn[id] || realName(s)) : null;
            if (n === null || n === undefined) return;
            n = String(n).replace(/\s+/g, ' ').trim();
            if (!n || n === realName(s)) delete cf.namn[id]; else cf.namn[id] = n.slice(0, 40);
            saveCfg(cf);
            drawAnpassa();
          });
      })(list[i], i, key, ids);
    }
    if (!any) body.appendChild(el('div', 'hs-hint', 'Inga rutor från Home Assistant än.'));
  }

  /** Raden överst: det viktigaste just nu, som i Hem-appen. En tryckning går till delen (eller enheten). */
  function chips(groups) {
    var lit = groups.light.filter(isOn).length;
    if (groups.light.length) chip('light', 'Lampor', lit ? lit + ' tända' : 'Alla släckta', lit > 0, function () { jump('Belysning'); });
    var playing = groups.media_player.filter(function (s) { return s.state === 'playing'; });
    if (playing.length) chip(kind(playing[0]), 'Spelar', name(playing[0]) + (playing.length > 1 ? ' +' + (playing.length - 1) : ''), true, function () { openSheet(playing[0].entity_id); });
    else if (groups.media_player.length) {
      var onNow = groups.media_player.filter(isOn).length;
      chip('tv', 'Media', onNow ? onNow + ' på' : 'Allt av', onNow > 0, function () { jump('Media'); });
    }
    for (var i = 0; i < groups.vacuum.length; i++) (function (s) {
      chip('vacuum', name(s), statusText(s), isOn(s), function () { openSheet(s.entity_id); });
    })(groups.vacuum[i]);
  }
  function chip(k, title, sub, on, fn) {
    var c = button('hs-chip' + (on ? ' on' : ''), '', fn);
    var ic = el('span', 'hs-chip-ic k-' + k);
    ic.innerHTML = svg(k);
    c.appendChild(ic);
    var t = el('span', 'hs-chip-t');
    t.appendChild(el('b', '', title));
    t.appendChild(el('span', '', sub));
    c.appendChild(t);
    els.chips.appendChild(c);
  }
  function jump(title) {
    if (cfg().visning !== 'utfalld') { for (var k in DEL_NAMN) if (DEL_NAMN[k] === title) { openGroup(k); return; } }
    var secs = els.grid.querySelectorAll('.hs-sec');
    for (var i = 0; i < secs.length; i++) if (secs[i].getAttribute('data-t') === title) { els.grid.scrollTop = secs[i].offsetTop - 6; return; }
  }

  // MARK: - Idag (vädret och kalendern) och Hemma (vilka som är hemma)

  var WX_SV = {'clear-night': 'Klart', sunny: 'Sol', partlycloudy: 'Halvklart', cloudy: 'Molnigt', fog: 'Dimma', rainy: 'Regn',
    pouring: 'Skyfall', snowy: 'Snö', 'snowy-rainy': 'Snöblandat regn', hail: 'Hagel', lightning: 'Åska', 'lightning-rainy': 'Åska och regn',
    windy: 'Blåsigt', 'windy-variant': 'Blåsigt', exceptional: 'Ovanligt väder'};
  function wxIcon(c) {
    if (c === 'clear-night') return 'moon';
    if (c === 'sunny') return 'sun';
    if (c === 'partlycloudy') return 'partly';
    if (/snow/.test(c || '')) return 'snow';
    if (/lightning|hail/.test(c || '')) return 'storm';
    if (/rain|pouring/.test(c || '')) return 'rain';
    if (c === 'fog') return 'fog';
    return 'cloud';
  }
  /** Väderentiteten: SMHI:s om den finns, annars den första. */
  function weatherId() {
    var list = window.Hass ? Hass.all() : [], first = '';
    for (var i = 0; i < list.length; i++) {
      var id = list[i].entity_id;
      if (domain(id) !== 'weather' || list[i].state === 'unavailable') continue;
      if (/smhi/i.test(id + ' ' + (attr(list[i]).attribution || ''))) return id;
      if (!first) first = id;
    }
    return first;
  }
  function calendars() {
    var list = window.Hass ? Hass.all() : [], out = [];
    for (var i = 0; i < list.length; i++) {
      var id = list[i].entity_id;
      if (domain(id) === 'calendar' && !/veckonummer|week_number/i.test(id)) out.push(id);
    }
    return out;
  }
  /** Prognosen och kalendrarna (tjänster med svar, return_response): när panelen öppnas och var 15:e minut. */
  function fetchInfo(force) {
    if (!window.Hass || Hass.status() !== 'ok' || info.busy) return;
    if (!force && Date.now() - info.at < 900000) return;
    info.busy = true;
    info.at = Date.now();
    var left = 0;
    function done() { if (--left <= 0) { info.busy = false; if (opened) render(); } }
    var wid = weatherId(), cals = calendars();
    if (wid) {
      left++;
      Hass.request({type: 'call_service', domain: 'weather', service: 'get_forecasts', target: {entity_id: wid},
        service_data: {type: 'hourly'}, return_response: true}, function (err, res) {
        var r = !err && res && res.response && res.response[wid];
        info.fc = r && r.forecast ? r.forecast : null;
        info.fcId = wid;
        done();
      });
    }
    if (cals.length) {
      left++;
      Hass.request({type: 'call_service', domain: 'calendar', service: 'get_events', target: {entity_id: cals},
        service_data: {duration: {hours: 36}}, return_response: true}, function (err, res) {
        var all = [], r = !err && res && res.response;
        if (r) for (var k in r) if (r.hasOwnProperty(k) && r[k] && r[k].events) {
          for (var i = 0; i < r[k].events.length; i++) { r[k].events[i]._id = k; all.push(r[k].events[i]); }
        }
        all.sort(function (a, b) { return String(a.start).localeCompare(String(b.start)); });
        info.cal = all;
        done();
      });
    }
    if (!left) info.busy = false;
  }
  function hhmm(d) { return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }
  function whenText(ev) {
    var s = String(ev.start || ''), today = new Date(), tom = new Date(today.getTime() + 86400000);
    var day = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
    if (s.length <= 10) return s === day(today) ? 'I dag' : s === day(tom) ? 'I morgon' : s;   // heldag
    var d = new Date(s);
    if (isNaN(d.getTime())) return '';
    return (day(d) === day(today) ? '' : day(d) === day(tom) ? 'I morgon ' : day(d) + ' ') + hhmm(d);
  }

  function today() {
    var row = el('div', 'hs-today');
    // Vädret
    var wid = weatherId(), w = wid ? state(wid) : null;
    if (w) {
      var a = attr(w), card = el('div', 'hs-wx');
      var big = el('div', 'hs-wx-ic');
      big.innerHTML = svg(wxIcon(w.state));
      big.style.color = w.state === 'sunny' ? '#FFD60A' : '#FFFFFF';
      card.appendChild(big);
      var now = el('div', 'hs-wx-now');
      now.appendChild(el('div', 'hs-wx-t', a.temperature !== undefined ? Math.round(a.temperature) + '°' : '–'));
      now.appendChild(el('div', 'hs-wx-c', (WX_SV[w.state] || w.state) + (a.wind_speed !== undefined ? ' · vind ' + Math.round(a.wind_speed / 3.6) + ' m/s' : '')));
      card.appendChild(now);
      var hours = el('div', 'hs-wx-h');
      var fc = info.fcId === wid && info.fc ? info.fc : [];
      for (var i = 1, n = 0; i < fc.length && n < 5; i += 2, n++) {
        var h = el('div', 'hs-wx-hr'), d = new Date(fc[i].datetime);
        h.appendChild(el('div', 'hs-wx-hh', isNaN(d.getTime()) ? '' : hhmm(d).slice(0, 2)));
        var hi = el('div', 'hs-wx-hi');
        hi.innerHTML = svg(wxIcon(fc[i].condition));
        h.appendChild(hi);
        h.appendChild(el('div', 'hs-wx-ht', fc[i].temperature !== undefined ? Math.round(fc[i].temperature) + '°' : ''));
        hours.appendChild(h);
      }
      card.appendChild(hours);
      card.appendChild(el('div', 'hs-src', /smhi/i.test(wid + ' ' + (a.attribution || '')) ? 'SMHI' : (a.attribution ? String(a.attribution).split(/[,.]/)[0] : '')));
      row.appendChild(card);
    }
    // Kalendern
    var cals = calendars();
    if (cals.length) {
      var cc = el('div', 'hs-cal');
      var ch = el('div', 'hs-cal-h');
      var ci = el('span', 'hs-cal-ic');
      ci.innerHTML = svg('calendar');
      ch.appendChild(ci);
      ch.appendChild(el('span', '', 'I dag och i morgon'));
      cc.appendChild(ch);
      var evs = synliga(info.cal), shown = 0;
      for (var j = 0; j < evs.length && shown < 4; j++) {
        var end = new Date(evs[j].end);
        if (!isNaN(end.getTime()) && String(evs[j].end).length > 10 && end.getTime() < Date.now()) continue;   // redan slut
        var line = el('div', 'hs-ev');
        line.appendChild(el('span', 'hs-ev-w', whenText(evs[j])));
        line.appendChild(el('span', 'hs-ev-s', evs[j].summary || 'Händelse'));
        cc.appendChild(line);
        shown++;
      }
      if (!shown) cc.appendChild(el('div', 'hs-ev none', info.at ? 'Inget i kalendrarna i dag eller i morgon.' : 'Hämtar kalendern …'));
      cc.appendChild(el('div', 'hs-gchev', '›'));
      cc.setAttribute('role', 'button');
      cc.setAttribute('aria-label', 'Öppna kalendern');
      cc.onclick = function (e) { if (e) e.stopPropagation(); flash(cc); openGroup('kalender'); };
      row.appendChild(cc);
    }
    if (row.childNodes.length) els.grid.appendChild(row);
  }

  /** Hemma: personerna (person.*) och batteriet i deras mobiler (sensor.<mobil>_battery_level). */
  function people(all) {
    var ps = [];
    // Bara personer med en telefon (device_trackers): inga tjänstekonton som HA-MCP, och ingen med okänd plats.
    for (var i = 0; i < all.length; i++) if (domain(all[i].entity_id) === 'person' && (attr(all[i]).device_trackers || []).length) ps.push(all[i]);
    if (!ps.length) return;
    ps.sort(byName);
    var h = el('div', 'hs-sec', 'Hemma');
    h.setAttribute('data-t', 'Hemma');
    els.grid.appendChild(h);
    var row = el('div', 'hs-row');
    for (var j = 0; j < ps.length; j++) {
      var p = ps[j], home = p.state === 'home', key = p.entity_id.split('.')[1];
      var t = el('div', 'hs-tile k-person' + (home ? ' on' : '') + (ringing[key] > 0 ? ' ringer' : ''));
      t.setAttribute('role', 'button');
      t.setAttribute('aria-label', 'Spela ljud på ' + name(p) + 's telefon');
      t.onclick = (function (pp, tt) { return function () { flash(tt); ringPhone(pp); }; })(p, t);
      var ic = el('div', 'hs-ic');
      if (attr(p).entity_picture) {
        var img = el('img', 'hs-face');
        img.src = /^https?:/.test(attr(p).entity_picture) ? attr(p).entity_picture : Hass.url() + attr(p).entity_picture;
        ic.appendChild(img);
      } else ic.innerHTML = svg('person');
      t.appendChild(ic);
      var where = home ? 'Hemma' : p.state === 'not_home' ? 'Borta' : p.state === 'unknown' ? 'Okänt' : p.state;
      var src = attr(p).source || '', bat = src ? state('sensor.' + src.split('.')[1] + '_battery_level') : null;
      var txt = el('div', 'hs-txt');
      txt.appendChild(el('div', 'hs-name', name(p)));
      var sub = where + (bat && !isNaN(parseFloat(bat.state)) ? ' · mobilen ' + Math.round(parseFloat(bat.state)) + ' %' : '');
      if (ringing[key] > 0) sub = 'Ringer telefonen …';
      else if (ringing[key] === -1) sub = 'Skriptet hitta_telefon saknas i Home Assistant';
      txt.appendChild(el('div', 'hs-sub', sub));
      var bell = el('div', 'hs-bell');
      bell.innerHTML = svg('bell');
      t.appendChild(bell);
      t.appendChild(txt);
      row.appendChild(t);
    }
    els.grid.appendChild(row);
  }


  // MARK: - Spotify (2026-12-20, Yuri: "när man klickar på media ska man kunna välja spotify och styra musiken därifrån")
  //
  // Home Assistants Spotify-integration (media_player.spotify_…, kräver Spotify Premium och en egen Spotify-app i
  // Spotify for Developers, inloggad i Home Assistant). Överst i Media: en Spotify-ruta med det som spelas; ett tryck
  // öppnar Spotify: omslaget, spela/pausa, föregående/nästa, blanda, upprepa, volym, "Spela på" (Spotify Connect-
  // enheterna: mediaspelarens source_list) och biblioteket (media_player/browse_media: spellistor, gillade låtar,
  // senast spelat …), där ett tryck spelar. Saknas integrationen visar rutan hur den kopplas.

  var spot = {bibl: null, laddar: false, fel: '', vy: '', lista: null, listaId: '', listaLaddar: false, t: 0};
  function arSpotify(x) { return domain(x.entity_id) === 'media_player' && /(^|\.)spotify/i.test(x.entity_id); }
  function spotifyEntitet(all) {
    var l = (all || []).filter(arSpotify);
    for (var i = 0; i < l.length; i++) if (l[i].state === 'playing') return l[i];
    return l[0] || null;
  }
  function spotifyText(s) {
    if (!s) return 'Inte kopplad till Home Assistant än';
    var a = attr(s);
    if (s.state === 'playing' || s.state === 'paused') return (s.state === 'paused' ? 'Pausad: ' : '') + (a.media_title || 'Spelar') + (a.media_artist ? ' · ' + a.media_artist : '') + (a.source ? ' på ' + a.source : '');
    return 'Välj musik och högtalare';
  }
  function spotifyRuta(all) {
    var s = spotifyEntitet(all);
    var h = el('div', 'hs-sec', 'Spotify');
    h.setAttribute('data-t', 'Spotify');
    els.grid.appendChild(h);
    var row = el('div', 'hs-row hs-groups');
    var t = el('div', 'hs-tile hs-gtile k-spotify' + (s && s.state === 'playing' ? ' on' : ''));
    t.setAttribute('role', 'button');
    t.setAttribute('aria-label', 'Spotify');
    var ic = el('div', 'hs-ic'), art = s && s.state !== 'idle' && s.state !== 'off' ? artUrl(s) : '';
    if (art) {
      ic.className = 'hs-ic art';
      var im = el('img', 'hs-art');
      im.src = art;
      im.onerror = function () { ic.className = 'hs-ic'; ic.innerHTML = SPOTIFY_SVG; };
      ic.appendChild(im);
    } else ic.innerHTML = SPOTIFY_SVG;
    t.appendChild(ic);
    t.appendChild(el('div', 'hs-gchev', '›'));
    var txt = el('div', 'hs-txt');
    txt.appendChild(el('div', 'hs-name', 'Spotify'));
    txt.appendChild(el('div', 'hs-sub', spotifyText(s)));
    t.appendChild(txt);
    t.onclick = function () { flash(t); grp.key = 'spotify'; sheetId = ''; drawGroup(); els.sheet.className = 'hs-sheet on'; };
    row.appendChild(t);
    els.grid.appendChild(row);
  }
  var SPOTIFY_SVG = '<svg viewBox="0 0 24 24" width="100%" height="100%" fill="currentColor"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm4.6 14.4a.62.62 0 0 1-.86.2c-2.35-1.43-5.3-1.76-8.79-.96a.62.62 0 1 1-.28-1.22c3.81-.87 7.08-.5 9.72 1.12.3.18.39.57.2.86zm1.22-2.73a.78.78 0 0 1-1.07.26c-2.69-1.65-6.79-2.13-9.97-1.17a.78.78 0 1 1-.45-1.5c3.64-1.1 8.16-.57 11.24 1.33.37.23.48.71.25 1.08zm.1-2.84C14.7 8.92 9.38 8.74 6.3 9.68a.94.94 0 1 1-.54-1.8c3.53-1.07 9.4-.86 13.1 1.33a.94.94 0 0 1-.94 1.62z"/></svg>';

  function spotifyBladdra(id, innehall, typ, klar) {
    if (!window.Hass || Hass.status() !== 'ok' || !Hass.request) { klar('Ingen kontakt med Home Assistant'); return; }
    var msg = {type: 'media_player/browse_media', entity_id: id};
    if (innehall) { msg.media_content_id = innehall; msg.media_content_type = typ || ''; }
    Hass.request(msg, function (err, res) { klar(err ? String(err.message || err) : '', res); });
  }
  // Spotify i Home Assistant kan bara bläddra när något spelas på kontot (annars bara välja högtalare: 2048)
  function spotifyKanBladdra(s) { return ((attr(s).supported_features || 0) & 131072) !== 0; }
  function spotifyBibliotek(s) {
    if (!spotifyKanBladdra(s)) { spot.bibl = null; spot.fel = ''; spot.vy = ''; return; }
    if (spot.fel && Date.now() - spot.t > 20000) spot.fel = '';   // försök igen
    if (spot.bibl || spot.laddar || spot.fel) return;
    spot.t = Date.now();
    spot.laddar = true; spot.fel = '';
    spotifyBladdra(s.entity_id, '', '', function (fel, res) {
      spot.laddar = false;
      if (fel || !res) { spot.fel = fel || 'Biblioteket svarade inte'; } else {
        spot.bibl = (res.children || []).filter(function (c) { return c.can_expand || c.can_play; });
        // Spellistorna först
        var i, f = 0;
        for (i = 0; i < spot.bibl.length; i++) if (/playlist|spellist/i.test((spot.bibl[i].media_content_id || '') + ' ' + spot.bibl[i].title)) { f = i; break; }
        if (spot.bibl.length && !spot.vy) spotifyOppna(s, spot.bibl[f]);
      }
      if (grp.key === 'spotify') drawGroup();
    });
  }
  function spotifyOppna(s, nod) {
    spot.vy = nod.media_content_id; spot.listaId = nod.media_content_id; spot.lista = null; spot.listaLaddar = true; spot.titel = nod.title;
    spotifyBladdra(s.entity_id, nod.media_content_id, nod.media_content_type, function (fel, res) {
      if (spot.listaId !== nod.media_content_id) return;
      spot.listaLaddar = false;
      spot.lista = fel || !res ? {fel: fel || 'Tomt'} : {barn: res.children || [], kan: res.can_play ? res : null};
      if (grp.key === 'spotify') drawGroup();
    });
    if (grp.key === 'spotify') drawGroup();
  }
  function spotifySpela(s, nod) {
    var a = attr(s);
    if (!a.source && s.state !== 'playing' && s.state !== 'paused') {
      // Spotify behöver en aktiv högtalare: välj den förra (eller den första) först
      var l = a.source_list || [];
      if (l.length) call('media_player', 'select_source', {entity_id: s.entity_id, source: l[0]});
    }
    call('media_player', 'play_media', {entity_id: s.entity_id, media_content_id: nod.media_content_id, media_content_type: nod.media_content_type});
  }
  function drawSpotifyGroup() {
    chatHome();
    var c = els.card, old = c.querySelector('.hs-grp-body'), top = old ? old.scrollTop : 0;
    while (c.firstChild) c.removeChild(c.firstChild);
    c.className = 'hs-card hs-grp hs-spotify';
    var all = window.Hass && Hass.status() === 'ok' ? Hass.all() : [], s = spotifyEntitet(all);
    var head = el('div', 'hs-chead');
    var tt = el('div', 'hs-ctitle hs-anp-title');
    tt.appendChild(el('div', 'hs-cname', 'Spotify'));
    head.appendChild(tt);
    head.appendChild(button('hs-x', '✕', function () { closeSheet(true); }));
    c.appendChild(head);
    var body = el('div', 'hs-grp-body');
    c.appendChild(body);
    var tb = el('div', 'hs-pills hs-sp-tillbaka');
    pill(tb, '‹ Media', false, function () { grp.key = 'media'; drawGroup(); });
    body.appendChild(tb);
    if (!s) {
      body.appendChild(el('div', 'hs-hint', 'Spotify är inte kopplat till Home Assistant än. I Home Assistant: Inställningar → Enheter och tjänster → Lägg till integration → Spotify (kräver Spotify Premium och en egen app i Spotify for Developers). Sedan visas musiken här.'));
      return;
    }
    var a = attr(s), id = s.entity_id, spelar = s.state === 'playing', aktiv = spelar || s.state === 'paused';
    // Det som spelas
    var nu = el('div', 'hs-sp-nu');
    var omslag = el('div', 'hs-sp-omslag'), art = aktiv ? artUrl(s) : '';
    if (art) { var im = el('img', ''); im.src = art; omslag.appendChild(im); } else omslag.innerHTML = SPOTIFY_SVG;
    nu.appendChild(omslag);
    var info = el('div', 'hs-sp-info');
    info.appendChild(el('div', 'hs-sp-titel', aktiv ? (a.media_title || 'Spelar') : 'Inget spelas'));
    info.appendChild(el('div', 'hs-sp-artist', aktiv ? [a.media_artist, a.media_album_name].filter(Boolean).join(' · ') : 'Välj en högtalare och något att spela'));
    if (a.source) info.appendChild(el('div', 'hs-sp-pa', 'Spelar på ' + a.source));
    var kn = el('div', 'hs-rowbtn');
    round(kn, '⤮', 'Blanda', !!a.shuffle, function () { call('media_player', 'shuffle_set', {entity_id: id, shuffle: !a.shuffle}); });
    round(kn, svg('prev'), 'Föregående', false, function () { call('media_player', 'media_previous_track', {entity_id: id}); });
    round(kn, svg(spelar ? 'pause' : 'play'), spelar ? 'Pausa' : 'Spela', spelar, function () { call('media_player', spelar ? 'media_pause' : 'media_play', {entity_id: id}); });
    round(kn, svg('next'), 'Nästa', false, function () { call('media_player', 'media_next_track', {entity_id: id}); });
    var rep = a.repeat || 'off';
    round(kn, rep === 'one' ? '↻1' : '↻', rep === 'off' ? 'Upprepa' : rep === 'one' ? 'Låten' : 'Allt', rep !== 'off', function () {
      call('media_player', 'repeat_set', {entity_id: id, repeat: rep === 'off' ? 'all' : rep === 'all' ? 'one' : 'off'});
    });
    if (aktiv) info.appendChild(kn);   // utan något som spelas kan Spotify inte styras
    if (a.volume_level !== undefined && aktiv) {
      var vrow = el('div', 'hs-vrow');
      info.appendChild(vrow);
      slider(vrow, Math.round((a.volume_level || 0) * 100), false, function (v) { return 'Volym ' + v + ' %'; }, function (v) {
        call('media_player', 'volume_set', {entity_id: id, volume_level: Math.round(v) / 100});
      });
    }
    nu.appendChild(info);
    body.appendChild(nu);
    // Spela på
    var hl = a.source_list || [];
    var pg = group(body, 'Spela på');
    var box = el('div', 'hs-pills');
    pg.appendChild(box);
    if (!hl.length) pg.appendChild(el('div', 'hs-hint inline', 'Inga högtalare syns just nu. Spotify listar bara enheter där Spotify nyligen varit öppet.'));
    for (var i = 0; i < hl.length && i < 20; i++) (function (src) {
      pill(box, src, src === a.source, function () { call('media_player', 'select_source', {entity_id: id, source: src}); });
    })(hl[i]);
    // Biblioteket
    spotifyBibliotek(s);
    var bg = group(body, 'Ditt bibliotek');
    if (!spotifyKanBladdra(s)) bg.appendChild(el('div', 'hs-hint inline', 'Spotify visar biblioteket och högtalarna först när något spelas på kontot. Starta Spotify en gång på en högtalare, mobilen eller datorn, så går resten att styra härifrån.'));
    else if (spot.fel) bg.appendChild(el('div', 'hs-hint inline', 'Biblioteket: ' + spot.fel));
    else if (!spot.bibl) bg.appendChild(el('div', 'hs-hint inline', 'Hämtar …'));
    else {
      var flikar = el('div', 'hs-pills');
      bg.appendChild(flikar);
      for (var j = 0; j < spot.bibl.length; j++) (function (n) {
        pill(flikar, n.title, n.media_content_id === spot.vy, function () { spotifyOppna(s, n); });
      })(spot.bibl[j]);
      if (spot.listaLaddar) bg.appendChild(el('div', 'hs-hint inline', 'Hämtar …'));
      else if (spot.lista && spot.lista.fel) bg.appendChild(el('div', 'hs-hint inline', spot.lista.fel));
      else if (spot.lista) {
        var rut = el('div', 'hs-sp-rutnat');
        bg.appendChild(rut);
        var barn = spot.lista.barn;
        if (!barn.length) bg.appendChild(el('div', 'hs-hint inline', 'Tomt här.'));
        for (var k = 0; k < barn.length && k < 60; k++) (function (n) {
          var r = el('div', 'hs-sp-kort');
          r.setAttribute('role', 'button');
          var bild = el('div', 'hs-sp-bild');
          if (n.thumbnail) { var ib = el('img', ''); ib.src = /^https?:/.test(n.thumbnail) ? n.thumbnail : Hass.url() + n.thumbnail; bild.appendChild(ib); }
          else bild.innerHTML = SPOTIFY_SVG;
          r.appendChild(bild);
          r.appendChild(el('div', 'hs-sp-namn', n.title || ''));
          r.onclick = function () {
            flash(r);
            if (n.can_play) spotifySpela(s, n);
            else if (n.can_expand) spotifyOppna(s, n);
          };
          rut.appendChild(r);
        })(barn[k]);
      }
    }
    body.scrollTop = top;
  }

  /** Omslaget till det som spelas (Spotify, Plex, Cast): mediaspelarens entity_picture via Home Assistant. */
  function artUrl(s) {
    var p = attr(s).entity_picture;
    if (!p || !window.Hass) return '';
    return /^https?:/.test(p) ? p : Hass.url() + p;
  }

  /**
   * Koppla direkt på plattan (i stället för valvet eller O.R.T.I. Connect): adressen och en långlivad token, som
   * skrivs in här och sparas bara på plattan (Prefs 'hass.url', 'hass.token').
   */
  function connectForm() {
    var f = el('div', 'hs-connect');
    f.appendChild(el('div', 'hs-empty-small', 'Skapa en token i Home Assistant: ditt namn → Säkerhet → Långlivade åtkomsttokens → Skapa token. Klistra in den här, eller skicka valvet till Paddan från Valvet och kopplingar.'));
    var url = el('input', 'hs-field');
    url.type = 'text';
    url.value = (window.Hass && Hass.url()) || 'http://192.168.1.8';
    url.placeholder = 'Adress, t.ex. http://192.168.1.8';
    var tok = el('input', 'hs-field');
    tok.type = 'password';
    tok.placeholder = 'Långlivad token';
    tok.setAttribute('autocomplete', 'off');
    f.appendChild(url);
    f.appendChild(tok);
    var note = el('div', 'hs-note', '');
    f.appendChild(button('hs-btn hs-tv hs-go', 'Koppla', function () {
      var u = (url.value || '').trim().replace(/\/+$/, ''), t = (tok.value || '').trim();
      if (!/^https?:\/\//.test(u)) { note.textContent = 'Adressen ska börja med http:// eller https://'; return; }
      if (t.length < 20) { note.textContent = 'Klistra in hela token'; return; }
      if (typeof Prefs === 'undefined') return;
      Prefs.set('hass.url', u);
      Prefs.set('hass.token', t);
      tok.value = '';
      note.textContent = 'Ansluter …';
      if (window.Hass) { Hass.reconnect(); Hass.start(); }
      setTimeout(render, 300);
    }));
    f.appendChild(note);
    return f;
  }

  function section(title, list) {
    if (!list.length) return;
    var h = el('div', 'hs-sec', title);
    h.setAttribute('data-t', title);
    els.grid.appendChild(h);
    var row = el('div', 'hs-row');
    for (var i = 0; i < list.length; i++) row.appendChild(tile(list[i]));
    els.grid.appendChild(row);
  }

  /** En ruta: symbolen slår av och på, resten öppnar kortet. Scener körs direkt. */
  function tile(s) {
    var k = kind(s), on = isOn(s), d = domain(s.entity_id), scene = d === 'scene' || d === 'script';
    var t = el('div', 'hs-tile k-' + k + (on ? ' on' : ''));
    t.setAttribute('role', 'button');
    var ic = el('div', 'hs-ic');
    ic.innerHTML = svg(k);
    t.appendChild(ic);
    var txt = el('div', 'hs-txt');
    txt.appendChild(el('div', 'hs-name', name(s)));
    txt.appendChild(el('div', 'hs-sub', statusText(s)));
    t.appendChild(txt);
    if (scene) {
      t.onclick = function () { flash(t); call(d, 'turn_on', {entity_id: s.entity_id}); };
      return t;
    }
    if (d === 'binary_sensor') { if (isOn(s)) t.className += ' larm'; t.onclick = function () { flash(t); }; return t; }   // bara läsning
    if (d === 'camera') { t.onclick = function () { openSheet(s.entity_id); }; return t; }
    ic.onclick = function (e) { e.stopPropagation(); flash(t); toggle(s); };
    t.onclick = function () { openSheet(s.entity_id); };
    return t;
  }
  function flash(n) { n.className += ' tap'; setTimeout(function () { n.className = n.className.replace(/ tap/g, ''); }, 250); }

  function toggle(s) {
    var d = domain(s.entity_id), id = {entity_id: s.entity_id};
    if (d === 'light' || d === 'fan') call(d, 'toggle', id);
    else if (d === 'media_player') call('media_player', isOn(s) ? 'turn_off' : 'turn_on', id);
    else if (d === 'vacuum') call('vacuum', s.state === 'cleaning' ? 'pause' : 'start', id);
    else if (d === 'cover') call('cover', isOn(s) ? 'close_cover' : 'open_cover', id);
  }

  // MARK: - Enhetens kort

  function openSheet(id) {
    sheetId = id;
    drawSheet();
    els.sheet.className = 'hs-sheet on';
  }
  /** Stänger kortet. Öppnades det från en samlad del går det tillbaka dit, om inte all (allt stängs). */
  function closeSheet(all) {
    clearInterval(camTimer);
    dragging = false;
    if (all !== true && sheetId && grp.key) { sheetId = ''; drawGroup(); return; }
    chatHome();
    sheetId = '';
    anp.open = false;
    grp.key = '';
    if (els.sheet) els.sheet.className = 'hs-sheet';
    if (hem3dPa()) Hem3D.rad('');
  }

  function drawSheet() {
    chatHome();
    var s = state(sheetId);
    if (!s || !allowed(s)) { closeSheet(); return; }
    var c = els.card, k = kind(s), d = domain(s.entity_id);
    while (c.firstChild) c.removeChild(c.firstChild);
    c.className = 'hs-card k-' + k + (isOn(s) ? ' on' : '');

    var head = el('div', 'hs-chead');
    var ic = el('div', 'hs-ic'), art = d === 'media_player' && isOn(s) ? artUrl(s) : '';
    if (art) {
      ic.className = 'hs-ic art';
      var im = el('img', 'hs-art');
      im.src = art;
      im.onerror = function () { ic.className = 'hs-ic'; ic.innerHTML = svg(k); };
      ic.appendChild(im);
    } else ic.innerHTML = svg(k);
    head.appendChild(ic);
    var tt = el('div', 'hs-ctitle');
    tt.appendChild(el('div', 'hs-cname', name(s)));
    tt.appendChild(el('div', 'hs-csub', statusText(s)));
    head.appendChild(tt);
    head.appendChild(button('hs-x', '✕', closeSheet));
    c.appendChild(head);

    var body = el('div', 'hs-cbody');
    c.appendChild(body);
    if (d === 'light') lightCard(s, body);
    else if (d === 'media_player') mediaCard(s, body);
    else if (d === 'vacuum') vacuumCard(s, body);
    else if (d === 'cover') coverCard(s, body);
    else if (d === 'fan') fanCard(s, body);
    else if (d === 'camera') cameraCard(s, body);
  }

  /** Kameran: stillbilden via Home Assistant (entity_picture med kamerans token), ny bild var 5:e sekund. */
  var camTimer = 0;
  function cameraCard(s, body) {
    var box = el('div', 'hs-cam');
    var img = el('img', 'hs-cam-img');
    box.appendChild(img);
    var note = el('div', 'hs-hint', '');
    box.appendChild(note);
    body.appendChild(box);
    var busy = false;
    function load() {
      if (busy) return;
      busy = true;
      camImg(s.entity_id, img, function (ok, st, varfor) {
        busy = false;
        // Med orsaken och versionen (felsökning 2026-12-19: på Paddan kom ingen bild).
        var ver = window.FMTV_LOADER && FMTV_LOADER.commit ? ' · ' + FMTV_LOADER.commit : '';
        note.textContent = ok ? '' : (st === -1 ? 'Kameran svarar inte just nu' : 'Bilden gick inte att hämta') + ' (' + varfor + ver + ')';
      });
    }

    load();
    clearInterval(camTimer);
    camTimer = setInterval(function () { if (sheetId === s.entity_id) load(); else clearInterval(camTimer); }, 5000);
  }

  /** En stapel att dra i (lodrät som Hem-appens, eller vågrät). Värdet 0–100 skickas när fingret släpper. */
  function slider(parent, value, vertical, label, onSet) {
    var box = el('div', 'hs-slider' + (vertical ? ' v' : ' h'));
    var fill = el('div', 'hs-sfill'), txt = el('div', 'hs-sval', '');
    box.appendChild(fill);
    box.appendChild(txt);
    parent.appendChild(box);
    function show(v) {
      if (vertical) fill.style.height = v + '%'; else fill.style.width = v + '%';
      txt.textContent = label(v);
    }
    show(value);
    function at(e) {
      var r = box.getBoundingClientRect(), p = e.touches && e.touches.length ? e.touches[0] : (e.changedTouches && e.changedTouches.length ? e.changedTouches[0] : e);
      var x = vertical ? 1 - (p.clientY - r.top) / (r.height || 1) : (p.clientX - r.left) / (r.width || 1);
      return Math.max(0, Math.min(100, Math.round(x * 100)));
    }
    var cur = value;
    function down(e) { dragging = true; cur = at(e); show(cur); if (e.preventDefault) e.preventDefault(); }
    function move(e) { if (!dragging) return; cur = at(e); show(cur); if (e.preventDefault) e.preventDefault(); }
    function up() { if (!dragging) return; dragging = false; onSet(cur); }
    box.addEventListener('touchstart', down, false);
    box.addEventListener('touchmove', move, false);
    box.addEventListener('touchend', up, false);
    box.addEventListener('mousedown', function (e) {
      down(e);
      function mm(ev) { move(ev); }
      function mu() { document.removeEventListener('mousemove', mm, false); document.removeEventListener('mouseup', mu, false); up(); }
      document.addEventListener('mousemove', mm, false);
      document.addEventListener('mouseup', mu, false);
    }, false);
    return box;
  }

  function pill(parent, text, active, fn, cls) {
    var b = button('hs-pill' + (active ? ' on' : '') + (cls ? ' ' + cls : ''), text, fn);
    parent.appendChild(b);
    return b;
  }
  function round(parent, icon, label, active, fn) {
    var b = button('hs-round' + (active ? ' on' : ''), '', fn);
    var i = el('span', 'hs-rico');
    if (icon.charAt(0) === '<') i.innerHTML = icon; else i.textContent = icon;
    b.appendChild(i);
    if (label) b.appendChild(el('span', 'hs-rlab', label));
    parent.appendChild(b);
    return b;
  }
  function col(parent, cls) { var c = el('div', 'hs-col' + (cls ? ' ' + cls : '')); parent.appendChild(c); return c; }
  function group(parent, title) { var g = el('div', 'hs-group'); if (title) g.appendChild(el('div', 'hs-gt', title)); parent.appendChild(g); return g; }

  function lightCard(s, body) {
    var a = attr(s), id = s.entity_id, modes = a.supported_color_modes || [];
    var dims = !(modes.length === 1 && modes[0] === 'onoff');
    var left = col(body, 'narrow');
    if (dims) {
      slider(left, s.state === 'on' ? pct(s) || 100 : 0, true, function (v) { return v ? v + ' %' : 'Av'; }, function (v) {
        if (v < 2) call('light', 'turn_off', {entity_id: id});
        else call('light', 'turn_on', {entity_id: id, brightness_pct: Math.max(2, v)});
      });
    }
    round(left, svg('power'), s.state === 'on' ? 'Släck' : 'Tänd', s.state === 'on', function () { call('light', 'toggle', {entity_id: id}); });
    var right = col(body);
    if (modes.indexOf('color_temp') >= 0) {
      var g = group(right, 'Vitt ljus');
      var temps = [[2200, 'Levande ljus', '#FFB46B'], [2700, 'Varmt', '#FFC98A'], [3500, 'Mjukt', '#FFE2BE'], [4500, 'Neutralt', '#FFF1E0'], [6000, 'Dagsljus', '#E8F0FF']];
      for (var i = 0; i < temps.length; i++) (function (t) {
        var b = pill(g, t[1], Math.abs((a.color_temp_kelvin || 0) - t[0]) < 250 && a.color_mode === 'color_temp', function () {
          call('light', 'turn_on', {entity_id: id, color_temp_kelvin: t[0]});
        }, 'sw');
        var dot = el('span', 'hs-dot');
        dot.style.background = t[2];
        b.insertBefore(dot, b.firstChild);
      })(temps[i]);
    }
    if (/(hs|xy|rgb|rgbw|rgbww)/.test(modes.join(' '))) {
      var g2 = group(right, 'Färg');
      var cols = [[0, 'Röd'], [28, 'Orange'], [50, 'Gul'], [120, 'Grön'], [190, 'Turkos'], [225, 'Blå'], [275, 'Lila'], [320, 'Rosa']];
      for (var j = 0; j < cols.length; j++) (function (cc) {
        var b = pill(g2, cc[1], false, function () { call('light', 'turn_on', {entity_id: id, hs_color: [cc[0], 85]}); }, 'sw');
        var dot = el('span', 'hs-dot');
        dot.style.background = 'hsl(' + cc[0] + ',90%,58%)';
        b.insertBefore(dot, b.firstChild);
      })(cols[j]);
    }
    if (right.childNodes.length === 0) right.appendChild(el('div', 'hs-hint', dims ? 'Dra i stapeln för ljusstyrkan.' : 'Den här lampan kan bara tändas och släckas.'));
  }

  // Fjärrkontrollens knappar: Samsungs (KEY_…) och Android TV:s (remote med current_activity).
  var KEYS = {
    samsung: {up: 'KEY_UP', down: 'KEY_DOWN', left: 'KEY_LEFT', right: 'KEY_RIGHT', ok: 'KEY_ENTER', back: 'KEY_RETURN', home: 'KEY_HOME',
      menu: 'KEY_MENU', chup: 'KEY_CHUP', chdown: 'KEY_CHDOWN', info: 'KEY_INFO'},
    android: {up: 'DPAD_UP', down: 'DPAD_DOWN', left: 'DPAD_LEFT', right: 'DPAD_RIGHT', ok: 'DPAD_CENTER', back: 'BACK', home: 'HOME',
      menu: 'MENU', chup: 'CHANNEL_UP', chdown: 'CHANNEL_DOWN', info: 'INFO'}
  };

  function mediaCard(s, body) {
    var a = attr(s), id = s.entity_id, on = isOn(s), r = remoteFor(s);
    var left = col(body);
    var top = el('div', 'hs-rowbtn');
    left.appendChild(top);
    round(top, svg('power'), on ? 'Stäng av' : 'Sätt på', on, function () { call('media_player', on ? 'turn_off' : 'turn_on', {entity_id: id}); });
    if (on) {
      round(top, svg('prev'), 'Föregående', false, function () { call('media_player', 'media_previous_track', {entity_id: id}); });
      round(top, svg(s.state === 'playing' ? 'pause' : 'play'), s.state === 'playing' ? 'Pausa' : 'Spela', false, function () { call('media_player', 'media_play_pause', {entity_id: id}); });
      round(top, svg('next'), 'Nästa', false, function () { call('media_player', 'media_next_track', {entity_id: id}); });
      round(top, svg(a.is_volume_muted ? 'mute' : 'vol'), a.is_volume_muted ? 'Ljud på' : 'Ljud av', !!a.is_volume_muted, function () {
        call('media_player', 'volume_mute', {entity_id: id, is_volume_muted: !a.is_volume_muted});
      });
    }
    if (on) {
      var vg = group(left, 'Volym');
      var vrow = el('div', 'hs-vrow');
      vg.appendChild(vrow);
      vrow.appendChild(button('hs-k', '−', function () { call('media_player', 'volume_down', {entity_id: id}); }));
      if (a.volume_level !== undefined) {
        slider(vrow, Math.round((a.volume_level || 0) * 100), false, function (v) { return v + ' %'; }, function (v) {
          call('media_player', 'volume_set', {entity_id: id, volume_level: Math.round(v) / 100});
        });
      } else vrow.appendChild(el('div', 'hs-hint inline', 'Volym upp och ner'));
      vrow.appendChild(button('hs-k', '+', function () { call('media_player', 'volume_up', {entity_id: id}); }));
      var list = a.source_list || [];
      if (list.length) {
        var sg = group(left, 'Källa och appar');
        var box = el('div', 'hs-pills');
        sg.appendChild(box);
        for (var i = 0; i < list.length && i < 16; i++) (function (src) {
          pill(box, src, src === a.source, function () { call('media_player', 'select_source', {entity_id: id, source: src}); });
        })(list[i]);
      }
    }
    if (r) {
      var keys = attr(r).current_activity !== undefined || attr(r).activity_list ? KEYS.android : KEYS.samsung;
      var send = function (k) { return function () { call('remote', 'send_command', {entity_id: r.entity_id, command: keys[k]}); }; };
      var right = col(body, 'remote');
      right.appendChild(el('div', 'hs-gt', 'Fjärrkontroll'));
      var pad = el('div', 'hs-pad');
      right.appendChild(pad);
      var dirs = ['up', 'left', 'right', 'down'];
      for (var j = 0; j < dirs.length; j++) {
        var dbtn = button('hs-dir ' + dirs[j], '', send(dirs[j]));
        dbtn.innerHTML = svg('up');
        pad.appendChild(dbtn);
      }
      pad.appendChild(button('hs-ok', 'OK', send('ok')));
      var row1 = el('div', 'hs-rowbtn small');
      right.appendChild(row1);
      round(row1, svg('back'), 'Tillbaka', false, send('back'));
      round(row1, svg('home'), 'Hem', false, send('home'));
      round(row1, svg('menu'), 'Meny', false, send('menu'));
      var row2 = el('div', 'hs-rowbtn small');
      right.appendChild(row2);
      round(row2, svg('up'), 'Kanal +', false, send('chup'));
      round(row2, svg('down'), 'Kanal −', false, send('chdown'));
      round(row2, svg('info'), 'Info', false, send('info'));
    } else if (!on) left.appendChild(el('div', 'hs-hint', 'Sätt på ' + name(s) + ' för volym, källor och uppspelning.'));
  }

  function vacuumCard(s, body) {
    var a = attr(s), id = s.entity_id, cleaning = s.state === 'cleaning';
    var left = col(body);
    var row = el('div', 'hs-rowbtn');
    left.appendChild(row);
    round(row, svg(cleaning ? 'pause' : 'play'), cleaning ? 'Pausa' : 'Starta', cleaning, function () { call('vacuum', cleaning ? 'pause' : 'start', {entity_id: id}); });
    round(row, svg('dock'), 'Docka', s.state === 'returning', function () { call('vacuum', 'return_to_base', {entity_id: id}); });
    round(row, svg('locate'), 'Hitta', false, function () { call('vacuum', 'locate', {entity_id: id}); });
    if (a.battery_level !== undefined) {
      var bg = group(left, 'Batteri');
      var bar = el('div', 'hs-batt'), f = el('div', 'hs-bfill');
      f.style.width = Math.max(0, Math.min(100, a.battery_level)) + '%';
      bar.appendChild(f);
      bar.appendChild(el('div', 'hs-sval', a.battery_level + ' %'));
      bg.appendChild(bar);
    }
    var speeds = a.fan_speed_list || [];
    if (speeds.length) {
      var g = group(left, 'Sugstyrka');
      var box = el('div', 'hs-pills');
      g.appendChild(box);
      for (var i = 0; i < speeds.length; i++) (function (sp) {
        pill(box, sp, sp === a.fan_speed, function () { call('vacuum', 'set_fan_speed', {entity_id: id, fan_speed: sp}); });
      })(speeds[i]);
    }
  }

  function coverCard(s, body) {
    var a = attr(s), id = s.entity_id;
    var left = col(body, 'narrow');
    if (a.current_position !== undefined) {
      slider(left, a.current_position, true, function (v) { return v + ' %'; }, function (v) { call('cover', 'set_cover_position', {entity_id: id, position: v}); });
    }
    var right = col(body);
    var row = el('div', 'hs-rowbtn');
    right.appendChild(row);
    round(row, svg('up'), 'Öppna', s.state === 'open', function () { call('cover', 'open_cover', {entity_id: id}); });
    round(row, svg('stop'), 'Stoppa', false, function () { call('cover', 'stop_cover', {entity_id: id}); });
    round(row, svg('down'), 'Stäng', s.state === 'closed', function () { call('cover', 'close_cover', {entity_id: id}); });
  }

  function fanCard(s, body) {
    var a = attr(s), id = s.entity_id;
    var left = col(body, 'narrow');
    if (a.percentage !== undefined) {
      slider(left, s.state === 'on' ? a.percentage || 0 : 0, true, function (v) { return v ? v + ' %' : 'Av'; }, function (v) {
        if (v < 2) call('fan', 'turn_off', {entity_id: id}); else call('fan', 'set_percentage', {entity_id: id, percentage: v});
      });
    }
    round(left, svg('power'), s.state === 'on' ? 'Stäng av' : 'Sätt på', s.state === 'on', function () { call('fan', 'toggle', {entity_id: id}); });
  }

  // MARK: - O.R.T.I. (Assist → Claude)

  function say(who, text) {
    if (window.Hem3D) Hem3D.sagt(who, text);
    var m = el('div', 'hs-msg ' + who, text);
    els.log.appendChild(m);
    while (els.log.childNodes.length > 40) els.log.removeChild(els.log.firstChild);
    els.log.scrollTop = els.log.scrollHeight;
    return m;
  }

  /** Ropa och inköpslistan sköter Paddan själv (tv/hem3d-mer.js), utan att fråga Home Assistants assistent. */
  function egetTal(text, hogt) {
    if (!hem3dPa() || !Hem3D.tal) return false;
    return Hem3D.tal(text, function (svar) { say('orti', svar); if (hogt) speak(svar); });
  }
  function send() {
    var text = (els.input.value || '').trim();
    if (!text || busy) return;
    els.input.value = '';
    say('me', text);
    if (egetTal(text)) return;
    if (!window.Hass || Hass.status() !== 'ok') { say('orti bad', 'Home Assistant är inte kopplad än.'); return; }
    busy = true;
    var wait = say('orti wait', '…');
    var msg = {type: 'conversation/process', text: text, language: 'sv'};
    if (convId) msg.conversation_id = convId;
    Hass.request(msg, function (err, res) {
      busy = false;
      if (wait.parentNode) wait.parentNode.removeChild(wait);
      if (err) { say('orti bad', 'Det gick inte: ' + err); return; }
      if (res && res.conversation_id) convId = res.conversation_id;
      var sp = res && res.response && res.response.speech && res.response.speech.plain && res.response.speech.plain.speech;
      say('orti', sp || 'Klart.');
    });
  }

  // MARK: - Hej ORTI (rösten, 2026-12-09)
  //
  // Appen lyssnar efter väckordet på plattan (HejOrti.java, microWakeWord) och skickar {ev: 'wake'} hit. Då öppnas
  // panelen, och talet strömmas till Home Assistants Assist (assist_pipeline/run från stt till intent: Home Assistants
  // taligenkänning, sedan Claude). Assist hör själv när man slutat prata (stt-vad-end). Svaret visas i samtalet och
  // läses upp med O.R.T.I.:s röst (tv/orti.js: Jarvis, Fish Audio), samma samtal som textfältet.

  var voice = {run: 0, handler: -1, queue: [], wait: null, ended: false, word: 'Hej ORTI', state: 'av', n: 0, mic: ''};

  // Ugglan/kärnan (karna.js via orti.js) följer rösten var man än är: LYSSNAR med talets nivå medan man pratar,
  // TÄNKER tills svaret kommer, sedan PRATAR när O.R.T.I. läser upp det. Panelen öppnas inte av sig själv (2026-12-09,
  // Yuri: "även när jag ser ugglan"); är den öppen syns samtalet där också.
  function micOn() {
    voice.mic = 'hej' + (++voice.n);
    if (window.Orti && Orti.micEvent) Orti.micEvent({s: 'on', id: voice.mic});
  }
  function micLevels(b64) {
    if (!voice.mic || !window.Orti || !Orti.micEvent) return;
    var bin = atob(b64), n = bin.length >> 1, out = [], step = 640;   // en nivå per 40 ms (640 sampel)
    for (var start = 0; start < n; start += step) {
      var sum = 0, cnt = 0;
      for (var i = start; i < Math.min(n, start + step); i++) {
        var v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
        if (v > 32767) v -= 65536;
        sum += v * v; cnt++;
      }
      var rms = Math.sqrt(sum / Math.max(1, cnt));
      out.push(Math.max(0, Math.min(99, Math.round(Math.log(1 + rms) / Math.log(1 + 8000) * 99))));
    }
    Orti.micEvent({s: 'lv', id: voice.mic, l: out});
  }
  function micOff(thinking) {
    if (!voice.mic) return;
    if (window.Orti && Orti.micEvent) Orti.micEvent({s: 'off', id: voice.mic});
    voice.mic = '';
    if (thinking && window.OrtiKarna) OrtiKarna.status('tanker');
  }
  /** Ett svar eller fel högt (Jarvis) när panelen inte syns; i panelen syns det ändå. */
  function speak(text) {
    if (window.Orti && Orti.say && Orti.say(text)) return;
    if (!opened && window.FreeMyTV && FreeMyTV.toast) FreeMyTV.toast(text);
  }

  function hejDone() {
    try { if (window.FMTVAndroid && FMTVAndroid.hejOrtiDone) FMTVAndroid.hejOrtiDone(); } catch (e) {}
  }
  function b64bytes(b64, prefix) {
    var bin = atob(b64), out = new Uint8Array(bin.length + 1);
    out[0] = prefix;
    for (var i = 0; i < bin.length; i++) out[i + 1] = bin.charCodeAt(i);
    return out;
  }
  function endAudio() {
    if (voice.ended) return;
    voice.ended = true;
    micOff(true);
    hejDone();
    if (voice.handler >= 0 && window.Hass) Hass.binary(new Uint8Array([voice.handler]));
  }
  function voiceFinish() {
    if (voice.run && window.Hass) Hass.end(voice.run);
    voice.run = 0; voice.handler = -1; voice.queue = [];
    if (voice.wait && voice.wait.parentNode) voice.wait.parentNode.removeChild(voice.wait);
    voice.wait = null;
    endAudio();
    micOff(false);
    if (window.OrtiKarna && !(window.Orti && Orti.isSpeaking && Orti.isSpeaking())) OrtiKarna.status('redo');
    if (els.head) els.head.className = 'hs-head';
  }

  function wake() {
    if (window.PaddanNatt && PaddanNatt.nu()) { hejDone(); return; }   // nattläget: svarar aldrig, vad som än hördes
    // Redan igång (ordet hördes igen medan svaret tas fram): lyssna efter ordet direkt igen. Annars skickade appen ljud
    // som ingen tog emot i 12 sekunder, och nästa "Hej ORTI" hördes inte (2026-12-31).
    if (voice.run) { hejDone(); return; }
    if (window.Orti && Orti.isSpeaking && Orti.isSpeaking() && Orti.stop) Orti.stop();   // man får avbryta; och den lyssnar inte på sig själv
    build();   // samtalet förs i panelen också när den inte syns
    // En skärmsläckare (Command Center, bilderna …) går undan, så att ugglan syns.
    if (!opened && window.FreeMyTV && FreeMyTV.poke) { try { FreeMyTV.poke(); } catch (e) {} }
    if (vila.on) setVila(false);   // Hej ORTI väcker: ugglan i hörnet, samtalet syns
    if (opened && hem3dPa()) { closeSheet(true); Hem3D.holo(true); }
    else if (opened && chatSamlad() && grp.key !== 'orti') openGroup('orti');   // samlade rutor: samtalet i sitt fönster
    voice.ended = false; voice.handler = -1; voice.queue = [];
    micOn();
    if (els.head) els.head.className = 'hs-head listening';
    if (!window.Hass || Hass.status() !== 'ok') {
      say('orti bad', 'Home Assistant är inte kopplad än, så jag kan inte höra dig.');
      speak('Home Assistant är inte kopplad än.');
      voiceFinish();
      return;
    }
    voice.wait = say('me wait', 'Lyssnar …');
    var msg = {type: 'assist_pipeline/run', start_stage: 'stt', end_stage: 'intent', input: {sample_rate: 16000}, timeout: 60};
    if (convId) msg.conversation_id = convId;
    voice.run = Hass.stream(msg, function (err, ev) {
      if (err) { say('orti bad', 'Det gick inte: ' + err); speak('Det gick inte just nu.'); voiceFinish(); return; }
      var d = ev.data || {};
      if (ev.type === 'run-start') {
        voice.handler = d.runner_data && d.runner_data.stt_binary_handler_id;
        if (voice.handler === undefined || voice.handler === null) voice.handler = -1;
        for (var i = 0; i < voice.queue.length; i++) Hass.binary(b64bytes(voice.queue[i], voice.handler));
        voice.queue = [];
        if (voice.ended && voice.handler >= 0) Hass.binary(new Uint8Array([voice.handler]));
      } else if (ev.type === 'stt-vad-end') {
        endAudio();
      } else if (ev.type === 'stt-end') {
        endAudio();
        var text = d.stt_output && d.stt_output.text;
        if (voice.wait && voice.wait.parentNode) voice.wait.parentNode.removeChild(voice.wait);
        voice.wait = null;
        if (!text) { say('orti bad', 'Jag hörde inget.'); voiceFinish(); return; }   // bara i text: ofta har tv:n väckt den (2026-12-31)
        say('me', text);
        if (egetTal(text, true)) { if (voice.run) Hass.request({type: 'unsubscribe_events', subscription: voice.run}); voiceFinish(); return; }   // avbryter Home Assistants eget svar
        voice.wait = say('orti wait', '…');
      } else if (ev.type === 'intent-end') {
        var out = d.intent_output || {};
        if (out.conversation_id) convId = out.conversation_id;
        var sp = out.response && out.response.speech && out.response.speech.plain && out.response.speech.plain.speech;
        if (voice.wait && voice.wait.parentNode) voice.wait.parentNode.removeChild(voice.wait);
        voice.wait = null;
        say('orti', sp || 'Klart.');
        speak(sp || 'Klart.');
      } else if (ev.type === 'error') {
        var code = d.code || '', m = d.message || code;
        say('orti bad', code === 'stt-no-text-recognized' ? 'Jag hörde inget.' : 'Det gick inte: ' + m);
        if (code !== 'stt-no-text-recognized') speak('Det gick inte just nu.');
        voiceFinish();
      } else if (ev.type === 'run-end') {
        voiceFinish();
      }
    });
    if (!voice.run) voiceFinish();
  }

  /** Händelserna från appen (HejOrti.java): wake, audio, audio-end, listening, stopped, error, perm. */
  window.HejOrti = {
    _native: function (o) {
      if (!o) return;
      if (o.ev === 'audio') {
        if (voice.ended || !voice.run) return;
        micLevels(o.b64);
        if (voice.handler >= 0) Hass.binary(b64bytes(o.b64, voice.handler)); else if (voice.queue.length < 150) voice.queue.push(o.b64);
      } else if (o.ev === 'wake') { voice.word = o.word || voice.word; wake(); }
      else if (o.ev === 'audio-end') endAudio();
      else if (o.ev === 'listening') { voice.state = 'lyssnar'; voice.word = o.word || voice.word; hejStatus(); }
      else if (o.ev === 'stopped') { voice.state = 'av'; hejStatus(); }
      else if (o.ev === 'error') { voice.state = 'fel'; voice.note = o.message || ''; hejStatus(); }
      else if (o.ev === 'perm') { voice.state = o.result === 'ok' ? 'lyssnar' : o.result === 'denied' ? 'nekad' : voice.state; hejStatus(); }
    },
    /** Slår på lyssnandet (android/padda.js); svaret från appen: ok, perm, nolib, nomodel. */
    start: function (cutoff) {
      if (!window.FMTVAndroid || !FMTVAndroid.hejOrti) { voice.state = 'saknas'; return 'nolib'; }
      var r = '';
      try { r = FMTVAndroid.hejOrti(true, cutoff || 0); } catch (e) { r = 'error'; }
      voice.state = r === 'ok' ? 'lyssnar' : r === 'perm' ? 'frågar' : r === 'nolib' ? 'saknas' : r === 'nomodel' ? 'saknas' : 'fel';
      hejStatus();
      return r;
    },
    stop: function () { try { FMTVAndroid.hejOrti(false, 0); } catch (e) {} voice.state = 'av'; hejStatus(); },
    state: function () { return voice.state; },
    word: function () { return voice.word; },
    /** För tester: som om väckordet hörts. */
    _wake: wake
  };

  /** Raden under O.R.T.I. i samtalet: vad man säger för att väcka, eller varför den inte lyssnar. */
  function hejStatus() {
    if (!els.hint) return;
    var st = voice.state;
    els.hint.textContent = st === 'lyssnar' ? 'Säg "' + voice.word + '"'
      : st === 'frågar' ? 'Tillåt mikrofonen på plattan' : st === 'nekad' ? 'Mikrofonen är nekad (Androids inställningar → Appar)'
      : st === 'fel' ? 'Mikrofonen: ' + (voice.note || 'fel') : st === 'saknas' ? 'Installera nya appen för Hej ORTI' : '';
  }

  // MARK: - Öppna och stänga

  // MARK: - Paddans batteri (2026-12-19, Yuri: "jag vill även att paddans batteri procent syns")

  // På Paddan: plattans eget batteri (navigator.getBattery, direkt). Annars (webbens Paddan-flik): Home Assistant-appens
  // sensorer på plattan, sensor.paddan_battery_level och sensor.paddan_battery_state.
  var batt = {niva: -1, laddar: false, live: false};
  (function () {
    if (!window.FMTVAndroid || !navigator.getBattery) return;
    try {
      navigator.getBattery().then(function (b) {
        function upd() { batt.live = true; batt.niva = Math.round(b.level * 100); batt.laddar = !!b.charging; drawBatt(); }
        upd();
        b.addEventListener('levelchange', upd);
        b.addEventListener('chargingchange', upd);
      }, function () {});
    } catch (e) {}
  })();
  function drawBatt() {
    if (!els.batt) return;
    var niva = batt.niva, laddar = batt.laddar;
    if (!batt.live && window.Hass && Hass.status() === 'ok') {
      var s = state('sensor.paddan_battery_level'), ls = state('sensor.paddan_battery_state');
      var n = s ? parseInt(s.state, 10) : NaN;
      niva = isNaN(n) ? -1 : n;
      laddar = !!(ls && /charging|full/i.test(ls.state) && !/discharging|not_charging/i.test(ls.state));
    }
    if (niva < 0) { els.batt.style.display = 'none'; return; }
    els.batt.style.display = '';
    els.batt.className = 'hs-pbatt' + (laddar ? ' laddar' : niva <= 20 ? ' lag' : '');
    var w = Math.max(2, Math.round(niva / 100 * 22));
    els.batt.innerHTML = '<svg viewBox="0 0 32 16" width="40" height="20"><rect x="1" y="1" width="26" height="14" rx="3.5" fill="none" ' +
      'stroke="currentColor" stroke-width="2"/><rect x="28.5" y="5" width="2.5" height="6" rx="1" fill="currentColor"/>' +
      '<rect x="3" y="3" width="' + w + '" height="10" rx="2" fill="currentColor"/></svg>' +
      '<span class="hs-pbatt-t">' + (laddar ? '⚡' : '') + niva + ' %</span>';
  }

  function tick() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes();
    if (els.clock) els.clock.textContent = (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
    drawBatt();
    // Command Center (hemcc.js) stänger anslutningen två minuter efter att den döljs: panelen håller den öppen.
    if (opened && window.Hass) { Hass.start(); fetchInfo(false); }
  }

  /** opts.vila: börja i vila (plattan startar så, android/padda.js). */
  function open(opts) {
    build();
    opened = true;
    convId = null;
    setVila(!!(opts && opts.vila));
    if (window.Hass) Hass.start();
    paminnLyssna();
    tick();
    clearInterval(clockTimer);
    clockTimer = setInterval(tick, 10000);
    clearInterval(owl.timer);
    owl.timer = setInterval(owlStep, 250);
    owlStep();
    render();
    setTimeout(function () { fetchInfo(true); }, 1500);   // anslutningen hinner bli klar
  }

  function close() {
    if (!root) return;
    closeSheet(true);
    if (window.Hem3D) Hem3D.stang();
    opened = false;
    vila.on = vila.hem = false;
    root.className = 'hemstyr';
    look();
    bildStop();
    clearInterval(clockTimer);
    clearInterval(owl.timer);
    if (owl.view) owl.view.show(false);
    try { els.input.blur(); } catch (e) {}
  }

  // Tillbaka (Androids bakåtknapp: 461, Esc): stänger kortet, lämnar textfältet, annars stänger panelen.
  window.addEventListener('keydown', function (e) {
    if (!opened) return;
    var k = e.keyCode;
    if (k === 461 || k === 10009 || k === 27 || (window.TV && TV.keys && k === TV.keys.back)) {
      e.preventDefault();
      e.stopPropagation();
      if (vila.on) setVila(false);
      else if (sheetId || grp.key || anp.open) closeSheet();
      else if (window.Hem3D && Hem3D.bakat()) { /* hologrammet eller vädret stängdes */ }
      else if (document.activeElement === els.input) els.input.blur();
      else if (enda()) setVila(true);   // en skärm: Tillbaka ger vilan, panelen stängs inte
      else close();
    }
  }, true);

  return {open: open, close: close, isOpen: function () { return opened; },
    /** Ritar om panelen (Anpassa från valvet, tv/search.js). */
    refresh: function () { if (opened) { render(); if (anp.open) drawAnpassa(); else if (grp.key && !sheetId) drawGroup(); } },
    /** Stilen (android/padda.js väljer Ljus 3D en gång). */
    lage: function (v) { var c = cfg(); if (v && v !== c.lage) { c.lage = v; saveCfg(c); } return cfg().lage; },
    stil: function (v) { var c = cfg(); if (v && v !== c.stil) { c.stil = v; saveCfg(c); } return cfg().stil; },
    /** Vilan på/av, och om plattan vilar: skärmsläckaren, eller i Ljus 3D startsidan orörd (android/padda.js hämtar ny kod då). */
    vila: function (on) { if (on !== undefined) setVila(on); return vila.on || vila.hem; },
    _owl: function () { return {mode: owl.mode, color: owl.color, cls: owl.host ? owl.host.className : '', running: owl.view ? owl.view.running() : false}; },
    /** För tester: öppnar en enhets kort. */
    _sheet: function (id) { openSheet(id); }, _sheetId: function () { return sheetId; }};
})();
