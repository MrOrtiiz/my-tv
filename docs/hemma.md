# Hemma: O.R.T.I. – Kärnan och Command Center (Home Assistant)

Bara TV:arna hemma (`tv/`: The Frame, Freestyle-projektorn, barnens LG) och Paddan. Båda väljs under Inställningar → Hemskärm →
Skärmsläckare (eller i O.R.T.I. Connect → System), och kan visas direkt med **Visa O.R.T.I. – Kärnan nu** och **Visa
Command Center nu**. Ingen av dem kräver WebGL.

## O.R.T.I. – Kärnan (`tv/atom.js`, `tv/atom.css`, `tv/atom/`)

O.R.T.I.:s emblem, atomen, stort mitt i bilden (docs/identitet.md). Lagren är förritade av
`tools/identitet/emblem.html` (`layer=bg|hud|orbits|core|fil`) och ligger som WebP i `tv/atom/` (ca 600 kB totalt):
HUD-ringen vrider sig långsamt, kärnans filament åt andra hållet och kärnan andas (bara CSS). De två isblå elektronerna
ritas live på samma bana, diagonalt mittemot varandra. Runt om: klockan, datumet, vädret ute, solen och nästa Barça-match.

Rita om lagren: `python3 tools/identitet/render.py k-bg:1920:0:7:bg k-hud:1000:0:7:hud k-orbits:1000:0:7:orbits
k-core:1000:0:7:core k-fil:1000:0:7:fil` och spara som WebP i `tv/atom/` (bakgrunden beskuren till 1920 × 1080).

## O.R.T.I. – Command Center Hemma (`tv/hemcc.js`, `tv/hemcc.css`, `tv/hass.js`)

Husets kontrollpanel i samma form som jobbets Command Center: emblemet med husets läge (HEMMA, BORTA, NATT), mätare
(dygnet, veckan, dagsljus kvar, ute, lampor tända, hemma), klockan, temperaturen ute 12 h, **inomhus**
(temperaturgivare), **säkerhet** (larm, lås, öppna dörrar och fönster), **belysning** (tända lampor med ljusstyrka),
**media** (det som spelas) och händelser (solen, Barça, nedräkningen).

Husets värden kommer från **Home Assistant** via WebSocket-API:t (`tv/hass.js`): `get_states` och sedan
`state_changed`, så att ändringar syns direkt. Anslutningen öppnas när Command Center visas och stängs två minuter efter.
Innan Home Assistant är kopplad står rutorna kvar med "Home Assistant är inte kopplad än"; inga påhittade värden.

### Koppla Home Assistant

1. I Home Assistant: din profil → **Säkerhet** → **Långlivade åtkomsttokens** → Skapa token (t.ex. "The Frame").
2. I O.R.T.I. Connect: välj TV:n → **System** → **Integrationer** → **Koppla Home Assistant**: adressen i hemnätet
   (t.ex. `http://192.168.1.8` när Home Assistant körs på Macen) och token → Skicka.
3. TV:n sparar dem bara hos sig (`hass.url`, `hass.token`), aldrig i mobilen eller repot. Status syns under
   Hemskärm → Home Assistant och i mobilen.

Varje TV kopplas för sig (samma token går bra). Ingen ändring i Home Assistants konfiguration behövs: WebSocket-API:t
kräver ingen CORS-inställning.

Vad som räknas: `light.*`, `person.*`, `sensor.*` med `device_class: temperature`, `binary_sensor.*` med
`door/window/opening/garage_door`, `lock.*`, `alarm_control_panel.*` och `media_player.*` som spelar eller är pausade.
Namnen är Home Assistants egna (friendly_name). `Hass.call(domän, tjänst, data)` finns för att senare styra lampor.

### Test

`python3 tools/hemma/mockhass.py 8124` är en låtsad Home Assistant (token `test`), `python3 tools/hemma/test.py`
provar båda skärmsläckarna i Chrome (med `tools/orti-connect/mockserver.py` på port 8800).

## Infotavlan och dörrklockans bild (2027-01-01, `tv/infotavla.js`, `tv/infotavla.css`, `tv/dorrklocka.js`)

**Infotavlan** är en skärmsläckare (Hemskärm → Skärmsläckare, eller **Visa Infotavlan nu**): klockan, vädret nu och tre
dagar, På gång (samma kalendrar som kalenderrutan), Inne (temperatur och fukt från givare och termostater i Home Assistant),
solen och månen, och en högtalare som spelar. Det som saknar värden visas inte.

**Dörrklockans bild** visas uppe till vänster i 30 s när en `event.*` med `device_class: doorbell` ändras, över allt i
My TV, men bara när My TV är framme. Den lyssnar på anslutningen i `tv/ropa.js` (`Ropa.lyssna`). Rörlig bild går genom
Home Assistant (`camera/webrtc/offer`); går det inte visas stillbilder. En Nest-kamera med WebRTC har inga riktiga
stillbilder (Home Assistant ger en platshållare). Av/på: Hemskärm → Dörrklockans bild; **Prova dörrklockan** visar den
direkt. Finns inte på Paddan eller webben.

Test: `HASS=8128 python3 tools/hemma/infotavla_test.py` (med `mockserver.py` på 8800 och `mockhass.py` på 8128).

## Skärmsläckarna från webben, färgtema och intro (2026-12-05)

Levande kärna, Lugn horisont, Matchkväll och Instrument (`tv/vila.js`, `tv/vila.css`) går att välja under Hemskärm →
Skärmsläckare bredvid Kärnan och Command Center, och visas direkt med **Visa … nu**. Färgtemat (`tv/tema.js`) och introt
(`tv/intro.js`) väljs under Hemskärm → Färgtema, Färgtemats läge, Intro och Visa introt. Allt beskrivet i
`docs/utseende.md` (avsnittet TV:arna hemma); test `python3 tools/tema/test.py`.


## O.R.T.I. Hem på Paddan (`tv/hemstyr.js`, `tv/hemstyr.css`, `android/padda.js`)

Paddan (Abilia-plattan, Android 10, pekskärm) styr hela huset. Appen `FreeMyTV-padda.apk` (io.freemytv.padda,
`PROFILE=padda`) är hemskärm på plattan och läser `tv/` som The Frame; `android/padda.js` laddar O.R.T.I. Hem, som
bara finns där, och öppnar panelen när appen startar. "My TV ›" visar hemskärmen, där de två första favoriterna är
**O.R.T.I. Hem** (tar fram panelen igen) och **O.R.T.I. Connect** (QR-koden och kopplingskoden för mobilen, tv/koppla.js),
med ikoner i Apples stil (`CONFIG.egnaFavoriter` i padda.js). Androids bakåtknapp stänger panelen.

- **Utseendet** är som Apples Hem-app i mörkt läge (2026-12-08): rutor med en rund symbol, namnet och läget, och en
  ruta som är på blir ljus. Överst en rad med det viktigaste (lampor som lyser, det som spelas, dammsugaren). Inga
  skuggor eller oskärpa, plattans grafikkrets är svag.
- **Rutorna** byggs ur Home Assistants tillstånd: media, belysning, städning, fläktar, gardiner och scener/skript.
  **Symbolen** i en ruta slår av och på direkt; **resten av rutan** öppnar enhetens kort:
  - **lampa:** ljusstyrkan (dra i stapeln), vitt ljus (färgtemperatur) och färg när lampan kan det
  - **TV och högtalare:** ström, spela/pausa/föregående/nästa, ljud av, volymen (dra) och källor/appar
    (`select_source`). En TV med fjärrkontroll i Home Assistant (`remote.<samma namn som mediaspelaren>`, t.ex. The
    Frame via Samsung TV-integrationen) får också pilar, OK, Tillbaka, Hem, Meny, kanal upp/ner och Info
    (`remote.send_command`: Samsungs `KEY_…`, eller Android TV:s `DPAD_…` när fjärrkontrollen har aktiviteter)
  - **dammsugare:** starta/pausa, docka, hitta, batteriet och sugstyrkan · **gardin:** öppna, stoppa, stäng, läge ·
    **fläkt:** av/på och hastighet
  Scener och skript körs med en tryckning. **Släck allt** släcker alla lampor. Tillbaka stänger kortet.
- **Aldrig:** lås, larm, garage, portar och dörrar visas inte och styrs inte (Yuris regel).
- **Bilder i vilan** (2026-12-18): skärmsläckaren visar ett bildspel i helbild från Drive-mappen Paddan-bilder (O.R.T.I.-
  kontot, Claude/Paddan-bilder), en ny bild var 30:e sekund, med klockan, dagen och nästa händelse nere till vänster.
  Webbappen `tools/paddan-bilder` (Apps Script) ger listan och bilderna (Drives förhandsbild, 1920 px, så att HEIC
  fungerar) och en sida för mobilen att lägga till bilder (`?a=ladda`). Adressen med nyckeln ligger i valvet
  (`hemma.bilder.url` → Prefs `bilder.url`). Mappen delas aldrig.
- **Anpassa** (2026-12-18, knappen överst): flikarna Utseende (färg på rutor som är på, bakgrund, rutornas storlek),
  Delar (ordningen på Idag, Appar, Hemma, Media, Belysning, Städning, Fläktar, Gardiner, Scener och vilka som syns) och
  Rutor (varje rutas plats inom sin del, dölj, eget namn). Sparas i Prefs `hemstyr.anpassa` och i valvet
  (`hemma.hemstyr.anpassa`, shared/valvtv.js), så att Paddan och webbens Paddan-flik visar samma. En ändring som bara
  gäller Anpassa ritar om panelen utan omstart (tv/search.js).
- **Rörelsevakten** (2026-12-18, `Rorelse.java` i appen, startas av `android/padda.js`): frontkameran jämför ~3 bilder/s
  i låg upplösning (16 × 12 rutor, inget sparas eller skickas). Efter 5 minuter utan rörelse eller tryck blir skärmen
  svart och nästan släckt; fönstret håller den på, så plattan låser sig inte. Rörelse, ett tryck (som bara väcker) eller
  "Hej ORTI" väcker den med O.R.T.I. Hem framme. Rörelsen blir `binary_sensor.paddan_rorelse` ("Rörelse vid Paddan")
  i Home Assistant via REST (`/api/states`, samma adress och token som panelen); "off" en minut efter senaste rörelsen.
  Sensorn finns tills Home Assistant startas om och kommer tillbaka vid nästa rörelse. Prefs `rorelse.min` (minuter)
  och `rorelse.av` (true = avstängd). Kameran är av när en annan app syns. Kräver appen från 2026-12-18 eller senare.
- **O.R.T.I.-fältet** skickar texten till Assist (`conversation/process` via `Hass.request`), som går till Claude, och
  visar svaret. Samma samtal fortsätter tills panelen stängs.
- **Koppling:** adressen `http://192.168.1.8` är förifylld; token skickas från O.R.T.I. Connect som för TV:arna
  (välj Paddan → System → Integrationer → Koppla Home Assistant). Appen tillåter `ws://` i hemnätet (WebView med
  mixed content), vilket webbversionen inte kan.
- **Första starten** sätter skärmsläckaren till Command Center Hemma, och skärmen hålls vaken medan appen syns.
- **Pekskärm:** en tryckning väljer och öppnar på hemskärmen, ett svep flyttar markeringen som pilarna.
- **Ugglan och vilan** (2026-12-09, Yuris skiss "vila och ugglan i hörnet"): ugglan Observatören (`shared/uggla.js`)
  sitter uppe till vänster i stället för rubriken, med lägets färg i ringen runt sig (samma färger som Hemskärm →
  Utseende, `OrtiUgglaLage.farg`), ingen lägestext. Ett tryck på ugglan: O.R.T.I. lyssnar direkt
  (`FMTVAndroid.hejOrtiNow`, från nästa APK), annars textfältet. **Vila:** plattan startar i vila och går dit igen efter
  "Skärmsläckare efter" minuter utan beröring: stor uggla, klockan, datum och vädret, nästa händelse och vilka som är
  hemma. Ett tryck var som helst, Tillbaka eller Hej ORTI väcker; ugglan glider upp i hörnet (direkt med grafiken
  Superlätt). Medan panelen är öppen visar hemskärmen ingen annan skärmsläckare (`tv/home.js`), och ugglan på
  hemskärmen vilar bakom panelen (`tv/uggla.js`).
- **En skärm** (`CONFIG.hemstyrEnda` i padda.js, 2026-12-09, Yuri: "det ska vara en och samma"): på Paddan är My TV
  ingen egen skärm. Favoriterna (`FreeMyTV.shelfApps`, med sina ikoner), **Sök**, **Alla appar**, **Inställningar** och **Starta om**
  ligger under **Appar** i O.R.T.I. Hem, och knappen My TV finns inte. Alla appar och Inställningar är hemskärmens
  fönster: panelen går undan medan de syns och padda.js tar fram den igen när de stängs. Tillbaka i panelen ger vilan.
- **Hitta telefonen:** ett tryck på en person under Hemma kör `script.hitta_telefon` i Home Assistant med
  `person` = personens id utan `person.` (t.ex. `yuri`), samma skript som "Hej ORTI, var är … telefon". Rutan blir
  orange och säger "Ringer telefonen …"; saknas skriptet säger rutan det. Skriptet visas inte som egen ruta.

Test: `python3 tools/hemma/vila_test.py` (vilan, ugglan, Hitta telefonen, i Superlätt och vanlig grafik) och `python3 tools/hemma/hemstyr_test.py` (med testservern och `mockhass.py 8124` igång): rutorna, korten,
fjärrkontrollen, volymen, ljusstyrkan, sugstyrkan och O.R.T.I.-fältet. Prova i Chrome: `python3 tools/hemma/mockhass.py 8124` (låtsas-Assist och styrning ingår), `python3 android/assets.py
/tmp/padda padda`, servera `/tmp/padda` och öppna `app/index.html` med `fmtv.prefs` = `{"hass.url":
"http://localhost:8124", "hass.token": "test"}`.

### Kod för Anpassa och Starta om (2026-12-19)

Under Anpassa → Utseende: **Sätt en kod** (fyra siffror). Med en kod frågar Paddan efter den innan Anpassa öppnas;
fel kod skakar och töms. Koden ligger i `hemstyr.anpassa` (valvet), så den är samma på Paddan och i Paddan-fliken på
mobilen, men fliken på mobilen frågar inte efter den. **Starta om** överst på startsidan (bredvid Släck allt och Anpassa) laddar om My TV med den nyaste koden.

### Stil: Kontrollrum (2026-12-19)

Anpassa → Utseende → **Stil**: Standard (som förut) eller **Kontrollrum**: Kontrollrummets mörka marinblå botten,
avfasade ramar med tunn kant och tre guldprickar, rubriker i guld med versaler, och det som är på får guldkant i stället
för att fyllas. På matchdag blått, mörkrött och guld, och raden "Barça intelligence · matchdag · més que un club" under
Hem. Sparas med resten av Anpassa (valvet).

### Kontrollrummet från Anpassa och kamerorna utfällda (2026-12-19)

O.R.T.I. Hem är den enda sidan på Paddan (`CONFIG.hemstyrEnda`). Kontrollrummet (`tv/holo4.js`, Barça-läget på
matchdag) visas från **Anpassa → Utseende → Visa Kontrollrummet** och står kvar tills favoriten O.R.T.I. Hem trycks eller
ingen rört plattan på "Skärmsläckare efter" minuter (då vilan). Mitten (Kärnan eller Ugglan) väljs på samma ställe.
(Kontrollrummet som startsida, `CONFIG.hemstyrStart = 'kontrollrum'`, var på några timmar samma dag.)

**Kameror** är alltid utfällda: en stor bild per kamera direkt i panelen, uppdaterad var 10:e sekund medan panelen syns.
Ett tryck öppnar kamerans kort. Dörrklockan vid entrén kommer från Google Nest i Home Assistant (`camera.entre_entre`).

### Batteriet och nya versioner (2026-12-19)

Paddans batteri står överst bredvid klockan (plattans eget batteri; i Paddan-fliken på webben Home Assistant-appens
`sensor.paddan_battery_level`). Grönt med ⚡ när den laddar, rött under 20 %.

Paddan frågar GitHub var tionde minut efter senaste commit på main. Finns en nyare version laddas My TV om när
panelen vilar, utan intro, så att det som förs in kommer fram utan omstart.

### Gäst-wifi (2026-12-19)

Rutan **Gäst-wifi** visar hur många som är anslutna till O.R.T.I Gäst (UniFi i Home Assistant,
`sensor.o_r_t_i_gast_klienter`). Ett tryck öppnar QR-koden med nätverkets namn och lösenord: gäster riktar kameran mot
den och ansluter. Första gången skrivs namn och lösenord in i fönstret (Ändra byter dem). De sparas i valvet
(`hemma.gast.namn`, `hemma.gast.losen`), aldrig i repot. Rutan flyttas eller döljs under Anpassa → Delar.
### Påminnelser från kalendern (2026-12-19)

Automationen **O.R.T.I. påminnelse** i Home Assistant (`automation.o_r_t_i_paminnelse`, kopia i
`tools/ha/orti-paminnelse.yaml`) går 15 minuter före varje bokning med tid i familjens kalender
(`calendar.familjenortizgarcia`, inte heldag):

- Paddan får händelsen `orti_paminnelse` och säger till exempel "Påminnelse: Fotbollsträning klockan 18:15, Bälinge IP
  Kyrkstigen 15." med O.R.T.I.:s röst (Jarvis). Skärmen vaknar och texten står i samtalet.
- Samma text sägs på svenska (Home Assistant Cloud, sv-SE) i de Google-högtalare som är nåbara (Kök, Nest Hub …).

Home Assistant ser inte Google Kalenders egna påminnelser, så tiden före (15 minuter) står i automationen (`offset`).

### Nattläget och batteriet (2026-12-19)

Batteriet gick från 100 till 1 % på en natt: i vilan var skärmen bara svart (rörelsevaktens ridå), medan kameran,
mikrofonen ("Hej ORTI") och panelen bakom fortsatte. Nu:

- **Svart skärm ritar ingenting:** sidan görs osynlig bakom ridån, och ugglan och bildspelet står still
  (`window.PaddanSvart`, från appens händelser 'vila'/'vaken').
- **Nattläge** (`android/padda.js`, arNatt/nattKoll, appens `FMTVAndroid.natt`): vardagsmorgnar 23–07 (söndag–torsdag
  kväll till måndag–fredag morgon) och helgmorgnar 00–10 (lördag och söndag). Kameran och "Hej ORTI" stängs av och
  skärmen blir svart med lägsta ljuset. Ett tryck väcker en minut i taget. Prefs `natt.av` = true stänger av nattläget,
  `natt.schema` = `{vardag: [23, 7], helg: [0, 10]}` ändrar tiderna. Kräver appen från 2026-12-19 (releasen padda).

### Huset: planritningen (2026-12-19)

Rutan **Huset** öppnar lägenhetens planritning (ritad som SVG i `tv/hemstyr.js`, RUM, efter Yuris bild). Ett rum lyser
gult när en lampa i det är tänd, starkare ju ljusare. Ett tryck på ett rum visar till höger dess lampor, media,
kameror och dammsugare, med *Tänd rummet* och *Släck rummet*. Utan valt rum visas vilka rum som har ljus.

Rummen är områdena i Home Assistant (namnen ligger i `hus-data.json` på Mac minin, inte här). Var en sak står hämtas från Home Assistant (entitetens område, annars enhetens) när panelen öppnas och var 10:e minut. En ny lampa syns i
rätt rum när den läggs i området i Home Assistant (Inställningar → Områden).

**Den riktiga planritningen och Kontrollrum-stilen** (2026-12-20): väggarna, fönstren och rummen tas ur Yuris planritning
(`tools/hus3d/plan.py` läser de grå väggarna ur bilden, 100 bildpunkter per meter; bilden ligger inte i repot) och ligger i
`tv/hus3d-modell.js` (`plan`). Skanningarnas möbler flyttas in i ritningens rum. Både 2D (rakt ovanifrån) och 3D ritas
av `tv/hus3d.js` i stilen `HUS_STIL` i `tv/hemstyr.js` (guldväggar mot svart, rummens färger, mörka möbler); Three.js-vyn
får samma stil. *Flytta möbler* drar möblerna på ritningen ovanifrån (alla, även de skannade), Vrid/Ta bort/Lägg till;
ändringarna sparas som `{v: 2, andra, extra}` i Prefs `hus.mobler` (valvet).

**Färger och listan** (2026-12-20): varje rum har sin färg (`RUM_FARG` i `tv/hemstyr.js`) på golvet i 2D och 3D, och
namnen står inte på ritningen utan i en lista till höger (två spalter, färgrutan först; en gul ring och en lampa över rummet
när ljuset är tänt). Ett tryck på ett namn (eller på rummet) visar det som är på där just nu, med Tänd/Släck rummet och
*Visa allt i rummet*.

**3D** (2026-12-20, knappen 2D/3D överst; 3D är förvalt, Prefs `hus.vy`): lägenheten snett ovanifrån som ett dockskåp
(`tv/hus3d.js`, canvas, bara ES5). Rummen är skannade med iPhone (UGScan, RoomPlan) och satta efter planritningen
(`tv/hus3d-modell.js`, byggs av `tools/hus3d/`, se README där); rum som inte är skannade ritas från planritningen. Dra för att vrida och luta, tryck på ett rum för att välja det. Rum med tänd lampa lyser gult. Skriptet och
modellen laddas första gången 3D visas. Möblerna byggs av delar (säng med gavel, kuddar och täcke, soffa med rygg och
armstöd, stolar och bord med ben, skåp med dörrar, toalett, handfat, badkar). Klarar plattan WebGL och ES-moduler ritas
huset med Three.js (`tv/hus3d-gl.js`, r170 från jsDelivr): ljus, skuggor och en lampa per rum som tänds med rummets
lampor; annars, eller tills Three.js har laddats, canvas-vyn. Det skannern missade läggs till för hand i
`tools/hus3d/bygg.py` (TILLAGT).

**Flytta möbler** (knappen överst i fönstret): dra en möbel dit den ska stå, tryck på den för *Vrid* (90°) eller
*Ta bort*, och lägg till nya under *Lägg till*. *Återställ möblerna* tar tillbaka standardplanen. Placeringen sparas i
valvet (`hemma.hus.mobler` ↔ Prefs `hus.mobler`), så att det går lika bra att möblera om på Macen (webbens
Paddan-flik, med musen) och Paddan får samma. Kök, badrum och toaletter är fasta.

### Lägenhetens filer ligger på Mac minin (2026-12-31)

Bilderna av lägenheten, måtten och rummens namn hämtas från Mac minin hemma, inte från repot (`tv/hemmet.js`; Mac minins
del: orti-core `docs/HEMMET.md`). Paddan kopplas en gång: `koppla-tv.sh paddan` på Mac minin, sedan Valvet → TV:arna →
Paddan → *Koppla hjärnan*. Paddan sparar allt i IndexedDB, letar efter en ny version varje halvtimme och laddar om sig när
den vilar. Webben (Paddan-fliken och Huset) använder webbens egen biljett via Tailscale och sparar inget.

- Öppet i repot får bara väder- och ugglebilderna ligga (`v-*`, `holo`, `kagla`, `uggla-*`, `regn*`, `sno*`, `slojor`,
  `stjarnor`, `blixt*`). Skriv aldrig in mått, planlösning eller rummens namn i koden.
- Filerna och verktygen som gör dem är borttagna ur repot. Så får man tillbaka dem i sin mapp: `tools/hem3d/LAGENHETEN.md`.
- Ny möbel eller ny bild: kör `tools/hem3d/` som förut, sedan `node tools/hem3d/hemmet.mjs <källa> <ny mapp>` och lägg in
  mappen på Mac minin med `drift/lagg-in-hemmet.sh` (utan sudo).
- Test: `python3 tools/hem3d/hemmet_test.py` (allt privat i repot svarar 404, Mac minin av, ny version, utan koppling, webben).

### Kalendern (2026-12-19)

Ett tryck på kalendern i Idag, eller på nästa händelse i vilan, öppnar fönstret **Kalender**: alla kalendrar i Home
Assistant de kommande 30 dagarna, dag för dag (I dag, I morgon, Måndag 21 december …), med tid, plats och kalenderns
namn och färg. Händelser som pågår sedan tidigare står under I dag. ✕ eller ett tryck utanför stänger.

## O.R.T.I.:s röst på The Frame (`tv/orti.js`, `tv/fish.js`, `tv/orti.css`)

Samma röst, kö, regler och bild som på jobbet (kopia av `kontor/orti.js` 2026-12-09), men bara det som hör hemma:
hälsningen när fjärrkontrollen tas efter en stund (högst var tredje timme, 05–22), vädret, Barça (en timme och tio
minuter före avspark, mål, slutresultat), nedräkningen, kalendern som syns i rutan på startsidan med påminnelse 10 och
5 minuter före det som står där, och frågor från O.R.T.I. Connect (fliken O.R.T.I.). Ingen trafik, inget O.R.T.I.
Office och ingen ankomsthälsning. Tysta timmar 22–07 som standard (jobbet 19–07).

- **Var:** på som standard bara på The Frame (`Search.tvName()` efter modellnamnet). Projektorn, barnens LG och Paddan är
  tysta och visar inget tills rösten slås på under Inställningar → Hemskärm → O.R.T.I. röst.
- **Röst:** Fish Audio via `proxy/fish` (samma server som jobbet). The Frame är Tizen och har ingen Android-talsyntes, så
  utan Fish-servern blir det ingen röst. Serverraden (`https://…workers.dev#enhetsnyckel`) och röst-ID:t skickas från
  O.R.T.I. Connect → The Frame → System → Fish Audio och sparas bara på TV:n. En egen enhetsnyckel för The Frame läggs
  till i `DEVICE_KEYS` på servern (`proxy/fish/satt-upp.command`), eller så används jobbets.
- **Test:** `python3 tools/orti-connect/mockserver.py "$PWD" 8800 &` och ett Chrome-test med en låtsad Fish-server.


### Bordens form (2026-12-20)

Ett bord kan vara rektangulärt, ha rundade hörn (`form: 'rundad'`) eller vara runt eller ovalt (`form: 'rund'`, en ellips i
bredd × djup, på en pelarfot). Formen sätts i husportalen och ligger per möbel i `hus.mobler` (`andra[nyckel].form` eller
`extra[i].form`). `Hus3D.formHorn` ger formens hörn; båda renderarna (canvas och WebGL) ritar delar med fler än fyra hörn.

### Spotify i Media (2026-12-20)

Överst i Media på O.R.T.I. Hem: rutan Spotify (det som spelas, omslaget). Ett tryck öppnar Spotify: spela/pausa,
föregående/nästa, blanda, upprepa, volym, **Spela på** (Spotify Connect-högtalarna, `source_list`) och **Ditt bibliotek**
(`media_player/browse_media`: spellistor, gillade låtar, senast spelat …), där ett tryck spelar. Kräver Home Assistants
Spotify-integration (`media_player.spotify_fam_og`, kontot Fam OG, Premium; appen O.R.T.I. Home Assistant på
developer.spotify.com, kopplad 2026-12-20). Spotify låter bara styra och bläddra när något spelas på kontot
(`supported_features` 2048 = bara välja högtalare); då visar panelen hur man kommer igång.

### Välj var musiken ska spela (2026-12-31)

Yuri: "så att jag kan välja vilka enheter som ska spela musik". Överst på sidan Musik i Ljus 3D (`musRuta` i
`tv/hem3d-mer.js`): **Spela musiken på** (de enheter Spotify kan spela på och som svarar), ett sökfält och **Dina
spellistor**. Ett tryck på en enhet väljer den; spelar Spotify redan på en annan flyttas musiken dit. Valet ligger på
plattan (localStorage `hem3d.spelapa`). Allt går genom Spotcast i Home Assistant (`spotcast.play_media`,
`play_from_search`, `transfer_playback`, `spotcast/playlists`), som väcker en Google-högtalare fast inget spelas.

- Ett Spotify-konto spelar på en enhet i taget. **Alla** är en högtalargrupp i appen Google Home (går bara att göra där, på
  telefonen). Heter den Alla eller är den enda gruppen används den av sig själv; utan grupp förklarar knappen hur man gör.
- **Flera rum** (Yuri 2027-01-01: "om jag väljer kök ska jag kunna välja matsal och vardagsrum"): med gruppen på plats är varje rum ett
  kryss. Två eller fler rum spelar genom gruppen, och rummen som inte är valda tystas (`media_player.volume_mute`) innan musiken
  börjar. Att lägga till eller ta bort ett rum stoppar inte låten. `musVakta` öppnar rummen igen när gruppen har slutat spela, och ett
  rop öppnar dem först (localStorage `hem3d.spelarum`, `hem3d.tysta`). Medan musiken spelar hörs alltså inte annat heller i ett
  tystat rum, till exempel en påminnelse från Home Assistant. Gruppen måste innehålla alla rum.
- **Skicka aldrig `limit` till `spotcast/playlists`** (2027-01-01): har kontot färre listor än `limit` frågar Spotcast 6.6.12 Spotify utan
  slut, och Spotify stänger av appens nyckel i timmar ("Spotify is rate limiting this client id"). Listorna sparas ett dygn på plattan.
- Säger flera högtalare att de spelar gäller det man nyss valde, sedan enheten i Spotify-enhetens `source`.
- Telefoner och tv syns när Spotify är öppet på dem (Spotcasts egna enheter).
- Rösten och skrivrutan (`musTal`): "spela lugn jazz i köket på volym 20", "spela jazz i köket och matsalen", "flytta musiken till matsalen", "spela Håkan
  Hellström" (där man valt). Ett rum utan högtalare, tv, film och kanaler går vidare till Home Assistant som förut.
- **Test:** `python3 tools/hem3d/musik_test.py` (se filens början).

### Rörelse väcker Paddan igen (2026-12-20 kväll)

Yuri: "sleep mode när man inte har använt den på 5 min och att den aktiveras vid rörelse eller hej ORTI". Kameran i
rörelsevakten är på igen från början: skärmen blir svart efter `rorelse.min` minuter (5) utan rörelse eller tryck och
väcks av rörelse framför plattan, ett tryck eller "Hej ORTI". `binary_sensor.paddan_rorelse` uppdateras igen. Nattläget
stänger fortfarande av kameran och Hej ORTI på natten (batteriet). Prefs `rorelse.kamera` = false: bara tryck och
"Hej ORTI" väcker (som under eftermiddagen 20 dec).
