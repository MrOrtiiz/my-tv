# My TV på webben (`webb/`)

My TV i webbläsaren på Macen och mobilen, med samma kod som TV:arna:

| Flik | Visar | Som |
|---|---|---|
| Hemma | `tv/` | The Frame: Kontrollrum, Barça-rutan, väder, favoriter, sök, skärmsläckare, Ö-ruset och Dansgolvet |
| Jobbet | `kontor/` + `android/kontor.js` | Jobbets TV: O.R.T.I. Office v5, kalender, trafik, O.R.T.I. |
| IPTV | `iptv/` | IPTV-appen: live, TV-guide, sport, filmer, serier |

Adress (gren `main`): https://raw.githack.com/MrOrtiiz/my-tv/main/webb/index.html – `#hemma`, `#jobbet` eller `#iptv`
öppnar en viss flik. På en testgren: byt `main` mot grenens namn.

## Som app

- **iPhone**: öppna adressen i Safari → Dela → Lägg till på hemskärmen.
- **Mac**: Chrome → ⋮ → Casta, spara och dela → Installera sidan som app (eller Safari → Arkiv → Lägg till i Dock).
- Inställningarna (reglagen uppe till höger i My TV) visar rätt sätt för den webbläsare du använder.

## Så hänger det ihop

- `index.html`, `app.js`, `app.css` – skalet: listen med flikarna, Tillbaka, fjärrkontrollen, helskärm och
  inställningarna. Varje flik är en ram på 1920 × 1080 som skalas till fönstret. Räcker höjden ligger listen ovanför
  bilden, annars flyter den ovanpå och göms efter några sekunder (musen överst eller en tryckning på kanten tar fram
  den). En telefon som hålls stående får bilden liggande (vrid telefonen); går att stänga av.
- **iPhone/iPad och Safari (WebKit):** ramen får sin riktiga storlek och sidan inuti zoomas (CSS `zoom`, `shim.js`;
  TV-koden ser ändå 1920 × 1080). En ram som skalats ner med transform ritas annars i full storlek gånger skärmens
  täthet, och hemskärmen kraschade i Chrome på iPhone (2026-12-02). På iPhone/iPad ligger bara fliken som syns i
  minnet, och rörliga delar får inga mjuka skuggor (`flat`). `?zoom=1`/`?zoom=0` tvingar läget.
- `ram.html?flik=…` – hämtar flikens `index.html` från samma gren och skriver in den med `shim.js` först och
  `tv-web.js` efter `tv.js` (samma sätt som Android-appen läser `kontor/`).
- `shim.js` – i varje flik:
  - egna inställningar per flik (`webb.<flik>:` före nyckeln), men **IPTV-länken, TMDB-, Claude-nyckeln, Plex och
    Stremio delas** (`webb.delat`): skriv in dem en gång i valfri flik;
  - IPTV-servern och http-adresser går via strömproxyn;
  - svep = pilarna, musens hjul = upp/ner.
- `tv-web.js` – TV:ns delar i webbläsaren: favoritraden öppnar tjänsternas webbsidor (på mobilen appen om den finns),
  IPTV-rutan byter till fliken IPTV, inga ingångar. Jobbet: O.R.T.I.:s röst med webbläsarens talsyntes (eller Azure med
  nyckeln från inställningarna; Fish Audio som vanligt) och skärmen vaken (Wake Lock).
- `sw.js` – sparar det som laddats, så att My TV startar även utan nät. `manifest.json`, `ikoner/` – appen.

## Ordna rutorna i mobilvyn (`mobil.js` Rutor, 2026-12-03)

Hem och Jobbet har knappen **Ordna rutorna** sist (och Mer → Rutorna): ett ark med rutorna i ordning, upp/ner och
Visas/Dold, som Rutor på TV:arna. Ändringen syns direkt bakom arket. Sparas i den här webbläsaren (`webb.mobil.rutor`,
{hem|jobb: {order, hide}}); nya rutor hamnar sist i standardordningen. Rutornas id är första ordet i rubriken
(`data-ruta`, t.ex. FC, ATMOSFÄR, MISSION). Toppen med kärnan och knapparna står kvar överst.

## O.R.T.I.-introt (`intro.js`, 2026-12-03)

Videon (supernovan → ORTI, 4,40 s) spelas en gång när TV-vyn (`index.html`) eller mobilvyn (`mobil.html`) öppnas,
som i TV-apparna och mobilappen. `webb/intro.js` är `phone/intro.js` med en annan adress till videon
(`../phone/intro/orti-intro.mp4`, ingen egen kopia). Flikarnas ramar (`ram.html` med tv/ och kontor/) hoppar själva över
sitt intro (`framed`), så skalet spelar det: när My TV öppnas och **första gången O.R.T.I. Connect öppnas** (`OrtiIntro.again()`
från `openConnect` i `mobil.js` och `app.js`, Yuris önskan 2026-12-03). Hoppas över med reducerad rörelse; ett tryck
eller en tangent hoppar över det. Mer i `docs/intro.md`.

## O.R.T.I. Connect inbyggd (Inställningar → O.R.T.I. Connect)

- **Öppna Connect** visar `phone/index.html` (samma Connect som på mobilen, senaste versionen från main) i en panel
  till höger, på en smal skärm över hela skärmen. Panelen vrids aldrig med bilden. "‹ My TV" eller Esc stänger.
- Kopplingarna sparas i webbläsaren (raw.githack.com), alltså samma som Connect öppnad i samma webbläsare. Connect
  som app på hemskärmen har egen lagring: koppla TV:arna här med QR-koden eller kopplingskoden.
- **Lägg till Hemma/Jobbet i Connect** lägger till fliken som enhet ("My TV Hemma (webb)") med flikens sökämne och
  fjärrämne, som TV:ns QR-kod. Då kan Connect styra webbläsaren, och System → Samma inställningar kan hämta nycklarna
  från The Frame och skicka dem hit. Fliken lyssnar så länge My TV är öppet.
- `phone/` är oförändrad; allt ligger i `webb/` (`index.html`, `app.js`, `app.css`).

## Mobilvyn: iPhone och iPad (`mobil.html`, `mobil.js`, `mobil.css`)

iPhone och iPad öppnar mobilvyn (index.html skickar dit). Byggd för pekskärm, stående och liggande:

- **Utseendet** (`mobil-hud.js`, 2026-12-03): samma som TV:arna, Kontrollrum v5 (`tv/holo4.js`), ombyggt för stående
  mobil: statusraden [O.R.T.I.], fyra knappar, kärnan (O.R.T.I.:s atom från `tv/atom/` med HUD-ringen, veckoringen med
  datumet, dygnsringen med tiden och dagsljuset, utemätaren till höger och matchmätaren till vänster), Nästa match och
  Nedräkning med cellstaplarna, och panelerna med TV:ns avfasade ramar och guldrubriker. På matchdagen byts turkos mot
  Barças blått och guld (`body.barca`, som holo4barca.css). Atomen rör sig i 30 bilder/s bara medan vyn syns.
- **Hem** (som fliken Hemma): FC Barcelona (barca.json) med **Titta**, som spelar matchen från IPTV-kanalerna i
  barca.json:s ordning (tablå-id först, sedan namnet), Atmosfär (nu, 12 timmar, fem dagar), System, Cykler, Vecka och
  favoriterna i hemmahyllans ordning. Knapparna: Sport, Live, Filmer, Connect.
- **Jobbet** (som fliken Jobbet, O.R.T.I. Office): arbetsdagen 07–16 i kärnans nedre båge med mötena och plattan
  ARBETSDAG / MÖTEN / UPPDRAG, Agenda (pågående/nästa möte överst, sedan veckan; kalenderlänken = ditt Apps Script,
  samma kalendrar påslagna som på jobbets TV), Mission Control (Påminnelser via stickans ämne i reläet, samma lagring
  som TV-vyn: `webb.jobbet:fmtv.office.tasks`), Atmosfär, Spotify, Trafiken (TomTom, Palmbladsgatan 8 ⇄ Ritargatan 4,
  öppnar Kartor) och jobbets favoriter (android/kontor.js). Knapparna: O.R.T.I., Påminnelser, Outlook, TV-vyn.
  Kalenderlänken och TomTom-nyckeln (Mer) sparas som fliken Jobbets egna (`webb.jobbet:fmtv.prefs`).
- **Connect** (fliken mellan Entertainment och Sök, 2026-12-03): O.R.T.I. Connect inbyggd, samma app och samma
  kopplingar som `phone/index.html`, i en ram. `webb/connect-inbyggd.css` läggs in i ramen (samma ursprung): loggan
  överst bort, TV-väljaren kvar och Connects flikar (Kontroll, Sök, O.R.T.I., Sparat, System) uppflyttade under den,
  så att My TV:s flikrad är den enda längst ner. Datorläget (≥ 960 punkter) lämnas som det är. `phone/` ändras inte.
- **Connect kommer ihåg TV:arna, och webben är alltid kopplad** (`connect-webb.js`, 2026-12-03): My TV på webben
  (Hemma = tv/, Jobbet = kontor/) har samma sök- och fjärrämnen i alla webbläsare (valvet: `webb.topics`) och står
  alltid i Connect som "My TV Hemma (webb)" och "My TV Jobbet (webb)", utan QR-kod; den webbläsare som har My TV
  öppen svarar, också med fliken stängd: skalet (app.js: Vakt) lyssnar på en ostartad fliks kanaler och startar
  den i bakgrunden när Connect hör av sig. I samma webbläsare pratar Connect och flikarna direkt (`lokal.js`,
  BroadcastChannel, inlagd i flikarna och i `connect-ram.html`), så Connect i My TV är kopplad till webben också när
  nätet stoppar reläet. TV-vyns Connect väljer fliken som syns; mobilvyns väljer den TV som är på.
- **TV:arna anmäler sig själva** (2026-12-03): hushållets hemliga kanal `fmtv-hus-…` ligger i valvet (`connect.hus`).
  My TV lär TV:arna den (`{t: 'hus'}` på deras sökkanal, sparat i reläet tills TV:n startar), och TV:arna
  (`tv/search.js`, `kontor/search.js`; inte kompisens) anmäler sig där vid start, när de kommer tillbaka och var femte
  minut. Webben lyssnar: en ny TV läggs till i Connect, en omkopplad får sina nya ämnen, och den som hörts av inom tio
  minuter räknas som på. En TV som aldrig varit kopplad i My TV:s Connect behöver kanalen en gång (koppla den en gång
  här, eller vänta tills den kopplas); sedan sköter den sig själv. TV-delen gäller när webb-grenen ligger på main.
  TV:arna som kopplas i Connect (Hemma, Jobbet; inte kompisens projektor) följer med valvet
  (`connect.tvs`, trevägs: kopplad på ett ställe = kopplad överallt, borttagen = borta överallt; en äldre version
  utan listan tar aldrig bort något). Vilken TV som används väljs i Connect, per enhet. Den fristående Connect-appen
  på hemskärmen har sitt eget minne (iPhonen skiljer på hemskärmsappar).
- **Nedräkningen** läser listan från O.R.T.I. Connect om webben har den (`fmtv.fest`), annars samma premiärer och
  födelsedagar som `tv/festive.js` (kopierade i mobil.js: ändras de där, ändra här också).
- **Entertainment** (`mobil-iptv.js`, hette IPTV): **samma app som IPTV på The Frame**, för pek. Samma flikar i samma ordning – Favoriter,
  Sport, Live, TV-guide, Filmer, Serier, Inställningar – och den öppnar på Sport. Samma regler och data som `iptv/`
  (api, store, lang, search, mkv, ts laddas därifrån; sporten med sport.js regler från sport.json och barca.json):
  - 🔍 Sök först i vänsterkolumnen i alla flikar utom Inställningar (antal träffar och de första medan du skriver,
    "Visa alla träffar" lägger sökningen i fliken). Filmer/Serier söker i hela katalogen.
  - Live: grupperna i din ordning (dolda borta, ES/EN/SV-taggar, 🔒), Favoriter, Senast sedda, Alla kanaler,
    ✎ Ordna, dölj och lås. Tryck på en kanal spelar den; ⋯ öppnar kanalens panel (appens högra kolumn): tablån,
    Spela, ☆ favorit, ↕ Flytta i listan (▲ ▼, Klar) och ljud/undertext (läses ur strömmen som i appen).
  - TV-guide: rutnätet med guldlinjen för nu, 6 timmar framåt (svep i sidled). Tryck på det som går nu = spela,
    på ett senare program = påminnelse (🔔). Tryck på kanalen = Spela / favorit.
  - Sport: Sök, Barça, Fotboll, F1 … som knapprad; Barça i blaugrana, Sirius svart/blå, ★ favoriter först. Tryck på en
    match = dess kanaler (ES, EN, SV, övriga) med vad de visar nu, och "Påminn mig" när den är senare.
  - Filmer/Serier: kategorier i din ordning, affischer, sidan med Fortsätt från N min / Spela från början, favorit,
    LJUD och UNDERTEXT (MKV-filens spår), säsonger och avsnitt.
  - Favoriter: Kanaler (som TV-guiden), Filmer, Serier, Senast sedda, Påminnelser.
  - Inställningar: IPTV-länk, Uppdatera kanallistan, Grupper/Filmer/Serier (ordna ▲ ▼, Visas/Dold, Öppen/🔒 Låst,
    Lås alla, Dölj alla), Föräldralås (PIN med knappsats; upplåst tills webbläsaren stängs, högst 3 timmar),
    Återställ grupperna, Rensa senast sedda.
  - Förhandsvisning (som appen) i Sport, TV-guiden och Favoriter → Kanaler: det markerade spelas litet, utan ljud
    tills du trycker 🔇. Första trycket på en match/kanal markerar och förhandsvisar, andra trycket spelar (som OK).
    En ström åt gången: den stoppas när spelaren öppnas, när du byter vy eller lämnar appen, och startar igen efteråt.
  - Påminnelser: kortet överst en minut före start (även över spelaren), "Byt kanal". My TV behöver vara öppen.
  - Strömmen (`MobilStrom` överst i `mobil-iptv.js`, för spelaren och förhandsvisningen): provar Safaris egen HLS →
    hls.js → MPEG-TS med mpegts.js tills något spelar (12 s per försök för live). hls.js och mpegts.js går på iPhone
    och iPad från iOS 17.1 (ManagedMediaSource), så kanaler som bara finns som .ts kan spelas där. Går inget visas
    vad som provades ("provade HLS, hls.js, MPEG-TS").
  - Spelaren: 🔊-knappen visar ljud och undertext när strömmen har flera (hls.js eller Safaris egna spår); valet
    sparas per språk som i appen.
  - iPhone: en kolumn; vänsterkolumnen är en knapprad (Sport, Favoriter) eller en lista överst. iPad/dator (≥ 900
    punkter): kolumnerna bredvid varandra som på TV:n.
  - Favoriter, grupper, lås, PIN och påminnelser ligger under `webb.iptv:` och delas med TV-vyns IPTV i samma
    webbläsare (inte med The Frame: de ligger på TV:n).
  - Gamla länkar `#live` och `#film` öppnar Live och Filmer; `#iptv/sport`, `#iptv/guide` osv. en viss flik.
- **Sök** (fliken längst ner): kanaler, filmer och serier i din IPTV, och TMDB (med nyckel): var titeln finns i Sverige (öppnar tjänsten),
  trailer, och "Spela från IPTV" när den finns där.
- **Mer**: TV-vyn (Hemma, Jobbet, IPTV-appen som på TV:n: `index.html?vy=tv`), O.R.T.I. Connect, IPTV-länk,
  strömproxy, TMDB-nyckel, uppdatera kanallistan, **Startvy** (mobil eller TV-vy på den enheten), glöm allt.
- TV-vyn har en mobilknapp i listen på pekskärmar, tillbaka till mobilvyn.
- iPad: Hem i två spalter, IPTV i kolumner som på TV:n; spelaren med tablån bredvid när iPaden ligger.
- Spelaren: iPhone spelar HLS själv (AirPlay till Apple TV fungerar); annars hls.js. MKV spelar inte i Safari: på iPhone/iPad visar spelaren Öppna i VLC / Infuse (`vlc-x-callback://…/stream?url=`, `infuse://…/play?url=`), som spelar filen direkt från IPTV-adressen; Fortsätt från sparas inte där (2026-12-10).
- IPTV via `iptv/api.js` + `iptv/store.js` och `shim.js` (proxyn, lagringen som fliken IPTV). Apparna i `appar.js`
  (delas med TV-vyn). På Macen: Inställningar → Mobilvy.

## Fjärrkontrollen i mobilvyn (`fjarr-ha.js`, 2026-12-10)

Hem → **Fjärr** (och Mer → Fjärrkontroll): TV:arna hemma via Home Assistant, som en riktig fjärr. TV:arna hittas i
Home Assistants entitetsregister: Samsung (`samsungtv`, The Frame och Freestyle-projektorn) med `remote.send_command`
(KEY_UP, KEY_ENTER, KEY_RETURN …), LG (`webostv`, barnens LG) med `webostv.button` (UP, ENTER, BACK …), Android TV
(`androidtv_remote`). Andra mediaspelare med `device_class: tv` får bara på/av, volym och källor. Knapparna: på/av,
pilar och OK (håll in = upprepa), tillbaka, hem, meny, källa, volym, ljud av, kanal, spela/paus och TV:ns källor/appar
(`media_player.select_source`). Läget uppdateras live (`state_changed`). Samma Home Assistant-uppgifter som Hej ORTI
(`hemma.hass.fjarr` + `hemma.hass.token`), över WebSocket, så den fungerar även utanför huset. Vald TV: `webb.fjarr`.

## Hej ORTI i mobilvyn (`hejorti.js`, `hejorti/`, 2026-12-10)

Mobilen hör "Hej ORTI" medan My TV är öppen: Paddans väckordsmotor och modell som WebAssembly, talet till Home
Assistants Assist via Nabu Casa (`hemma.hass.fjarr` i valvet), svaret uppläst och i en bubbla. Kärnan, ugglan eller
hjärnan visar läget i ringen (lyssnar, tänker, pratar, fel). På/av och adressen: Mer → Hej ORTI och Home Assistant
utifrån. Allt om det, och genvägen "Hej Siri, ORTI" för låst skärm: `docs/hejorti.md`. Bygget: `tools/hejorti-wasm/`.

## O.R.T.I.-valvet: nycklarna på ett ställe (`valv.js`, `proxy/valv/`)

Mobilvyn: Mer → O.R.T.I.-valvet. TV-vyn: Inställningar → O.R.T.I.-valvet. Skriv huvudfrasen: finns valvet hämtas
allt; finns det inte (första gången) skapas det med nycklarna i den här webbläsaren efter att frasen skrivits två
gånger. Krypterat i webbläsaren, se `proxy/valv/README.md`. Bara webben; TV-apparna påverkas inte.

## Den privata kalendern i mobilvyns Hem (2026-12-03)

Rutan Kalender (privat) först i Hem: den privata kalenderlänken (som The Frame, `hemma.kal.url`) plus **egna länkar**
(`hemma.kal.extra` = `[{id, namn, url, grupp}]`, i valvet, aldrig i repot): `.ics`/`webcal://` (läses med `ics.js`,
samma läsare som kalenderskriptet) och Forza-lag (JSON, matcherna letas upp: tid + hemma/borta-lag). Hämtas via
strömproxyn. **Välj kalendrar** visar kalendrarna per grupp (t.ex. Yuri, Google-kalendern) med Visas/Dold (`kal.on`,
egna heter `x:<id>`), ✕ tar bort en egen, och Lägg till en kalenderlänk. En länk `mobil.html#kalendrar=<base64url av
[{namn, url, grupp}]>` lägger in flera på en gång (delen efter # går aldrig till någon server).

## Hushållsbudgeten (`budget.html`, `budget.js`, `budget.css`, 2026-12-03)

Claude-artifacten Hushållsbudget inbakad i O.R.T.I. Hem: knappen Budget i mobilvyns Hem (vyn `#budget`, en ram som
Connect) och i TV-vyns verktygsrad, plus Mer → Hushållsbudget. Samma funktioner: Månad (budget mot utfall per rad),
Kreditkort (abonnemangen ger kortets budget), Året (diagram, månad för månad, per kategori), år Okt–dec 2026 och 2027
(nytt år: `YEARS` i `budget.js`).

- **Privat:** repot är publikt, så här finns bara koden. Beloppen ligger krypterade med huvudfrasen i valvet, en egen
  post per år (`Valv.post('budget-<år>')`, id och token härledda ur valvets, max 64 kB per post). De hålls bara i minnet
  medan sidan är öppen; service workern cachar inte valvet. Utan inloggning visas bara inloggningsrutan.
- **Dölj** suddar ut alla belopp (när någon tittar på skärmen); valet kommer ihåg.
- **Importera fil** läser `Hushallsbudget.json` (`{years: {"2026": …, "2027": …}}`, eller artifactens `{y2026, main}`).
  **Spara en kopia** laddar ner samma format, okrypterat.
- Två enheter samtidigt: sparar den andra emellan visas den senaste versionen och ändringen görs om.

## Fliken Garage, tidigare Bilen (`bil.js`, `proxy/bil/`, 2026-12-04)

Egen flik mellan Hem och Jobbet i mobilvyn (bara webbversionen, inte TV-apparna): bilarna från MyPeugeot och MyToyota,
hämtade av bilservern `orti-bil` var 15:e minut. Bilväljare (alla bilar på kontona), snabbknappar (Tanka/Ladda, Tankat,
Resor, Karta, Detaljer, Styr), panelerna Bilen, Hälsa och Resor, och arken Lägg till bil, Stationer/Laddare (karta från
OpenStreetMap, vägbeskrivning i Apple Kartor), Tankning (station, liter, kr/liter; upptäcks själv när bränslet stiger),
Resor och kostnad (kr/km, pendlingen och Räkna en resa med TomTom-nyckeln, tankningar per månad), Detaljer och Styr
(Toyota-kommandon med PIN). Inloggningarna och tankningsloggen ligger i valvet (`Valv.post('bil')`); bilservern har en
egen krypterad kopia av inloggningarna (Yuris beslut 2026-12-03). Se `proxy/bil/README.md`.

Kartorna (Leaflet, OpenStreetMap tonad med CSS-filter, Esri för satellit) har fem teman som väljs direkt på kartan och sparas
i `webb.bil.karta`: O.R.T.I., Neon, Mörk, Ljus och Satellit. Neon är ett eget tema i stil med en spel-GPS (mörk lila stad,
turkost vatten, rosa glödande GPS-linje, vita markörer); inga kartor, symboler eller logotyper från något spel. GPS-linjen
(`gps()` i `bil.js`) ritar vägen från TomTom: i Stationer till station 1 direkt och till den station man trycker på, i den
stora kartan från där du är till bilen (om du är mer än 50 m från den). Utan TomTom-nyckel blir det fågelvägen, streckad.
Bilens ikon på kartan väljs per bil (Detaljer → Bilens ikon, eller tryck på bilen på kartan): formerna Fastback, Bubbla,
SUV, Sport, Bricka och Pil (egna tecknade bilar med tjock kontur, lite i Waze-andan, inga Waze-ikoner) och tolv färger, där
Temats följer kart-temat. Sparas i valvet per bil: `bilar[<bil>].ikon = {form, farg}`. Arket har en bilrad överst
(byt bil där), och varje bils ikon syns också i bilväljaren i Garage.
Obs: den allmänna regeln `svg { width: 22px }` i `mobil.css` måste inte nå Leaflets svg-lager (`.bmap .leaflet-pane svg`).

## Nycklar på TV:arna (`tvnycklar.js`)

Mobilvyn: Mer → Nycklar på TV:arna. TV-vyn: Inställningar → Nycklar på TV:arna. "Hämta från alla TV:ar" frågar
samtidigt varje TV som är kopplad i den här webbläsarens Connect (`orti.connect`): getprefs till `<ämne>-tv` på reläet
(orti-relay, ntfy.sh som reserv), svaret (i delar om det är stort) på `<ämne>-ph`; 12 sekunder per TV, Free My TV måste
vara öppen där. "Via Connect" gör samma sak för hand (System → Samma inställningar → Hämta från …). Connect sparar svaret som
`fmtv.snap` i webbläsaren; My TV visar vilka nycklar och länkar TV:n har (✓/–, länkarnas värd, aldrig nycklarna) och
minns varje hämtad TV (`webb.tvnycklar`, utan värden). "Använd i webben" tar över dem (fyller i, tar inte bort) och
synkar valvet. TV:arna ändras inte.

Kalenderlänken hör till TV:n den kommer från: från jobbets TV (Kontor på stickan: Android, eller Office-inställningar)
hamnar den under Jobbet (`webb.jobbet:fmtv.prefs`), från en TV hemma (The Frame m.fl.) under Hemma
(`webb.hemma:fmtv.prefs`, den privata). Valvet har båda (`jobb.kal.*` och `hemma.kal.*`). 2026-12-03 hade The Frames
privata kalender hamnat under Jobbet; den flyttas till Hemma en gång när sidan öppnas (`webb.tvnycklar.kalflytt`), och
jobbets sparade kalenderkopia tas bort. Jobbets kalender kommer när stickan hämtas.

## Styrning

Klicka/tryck på det du vill öppna. Piltangenterna, Enter och Esc (Tillbaka) fungerar som fjärrkontrollen, även när
listen har fokus. Fjärrkontrollen på skärmen (knappen med fjärrkontrollen) har pilar, OK och Tillbaka; håll in en pil
så upprepas den. På mobilen flyttar ett svep markeringen.

## IPTV i webbläsaren: strömproxyn

En sida på https får inte hämta http, och IPTV-servrar skickar inga CORS-huvuden, så IPTV på webben går via en egen
Cloudflare Worker (`proxy/strom/`, se dess README). Sätts upp en gång från Macen:

    bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/strom/satt-upp.command)

Raden den skriver ut klistras in i My TV → Inställningar → Strömproxy för IPTV, en gång per webbläsare. Vid Spara
provas proxyn och, om IPTV-länken finns, även IPTV-servern genom den.

**Hemreläet (2026-12-03):** IPTV-leverantören nekar strömmar som kommer från Cloudflare (407 Proxy Authentication
Required) men inte kanallistan. Strömmarna går därför via reläet på Macen hemma (`proxy/hem/`, se dess README), som
sätts upp en gång med

    bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/hem/satt-upp.command)

Inget ändras i My TV. Reläets dator måste vara vaken. **Inte uppsatt än:** väntar på Mac minin (2026-12-03); tills dess
visar webben listor, tablå och Sport men spelar inte strömmar.

Begränsningar:
- iPhone spelar HLS (`.m3u8`) men inte rå MPEG-TS (`.ts`) – kanaler som bara finns som `.ts` spelar på Macen men
  kanske inte på iPhone.
- Cloudflare kan stoppa ovanliga portar på IPTV-servern; My TV säger till när länken provas.
- Jobb-Macens IT-filter stoppar workers.dev (strömproxyn, reläet och Fish-servern).

## Testat

I Chrome (headless) på Mac-storlek (1440 × 900) och iPhone-storlek liggande och stående: alla tre flikarna startar,
favoriterna, IPTV-rutan byter flik, de delade nycklarna syns i alla flikar, och en M3U-lista med en HLS-kanal spelar
genom en låtsad strömproxy. Inte provat mot den riktiga IPTV-servern eller på en riktig iPhone än.

## Jobbet på webben: Mission Control och Spotify

- Mission Control (kontor/uppdrag.js) visar påminnelserna som iPhonens Genväg skickar till **stickans** ämne
  (`orti-rem-…`). Webbens Jobbet skapar annars ett eget ämne som ingen skickar till. Inställningar → Mission Control
  (TV-vyn) eller Mer → Mission Control (mobilvyn): klistra in adressen stickan visar; den sparas i
  `webb.jobbet:fmtv.office.rem` (`satt: true`) och i valvet (`jobb.remTopic`). Bara ett ämne som lagts in för hand
  synkas, aldrig ett som webben skapat själv.
- Årshjulslänken (`hul.url`) följer med när stickans nycklar tas över, och i valvet.
- **Spotify** (`webb/spotify-web.js`, `webb/spotify.html`): på stickan läser rutan Spotifys mediasession i Android; på
  webben kommer samma uppgifter från Spotifys Web API, så rutan fungerar i TV-vyns Jobbet (tv-web.js ger
  kontor/spotify.js `mediaState`, `mediaCover`, `mediaControl`) och som kort i mobilvyns Jobbet (spela/pausa, förra,
  nästa, vilken enhet). Kräver en egen Spotify-app i Development Mode (developer.spotify.com/dashboard; kontoägaren
  måste ha Premium, högst fem användare): Redirect URI = `…/webb/spotify.html` på samma adress som My TV (lägg in både
  `webb/webb/` och `main/webb/`), Web API. Client ID i `webb.delat.spotifyId` (och valvet); inloggningen (PKCE, ingen
  hemlighet) en gång per webbläsare, nycklarna i `webb.spotify`. Ringen som följer musiken finns bara på stickan
  (Spotify ger ingen ljudnivå).

## Valvet och kopplingar (`valvet.html`, `valvet.js`, `valvet.css`, `kopplingar.json`)

Öppnas från Inställningar → O.R.T.I.-valvet → Valvet och kopplingar (mobilvyn: Mer → O.R.T.I.-valvet), eller direkt:
https://raw.githack.com/MrOrtiiz/my-tv/webb/webb/valvet.html (`#valv`, `#kopp`, `#tv`). Samma inloggning som My TV.

- **Valvet**: vilka nycklar, länkar och val som ligger i valvet (`Valv.names()`), grupperade, med vilka kopplingar som
  använder dem och läget på TV:arna. Värdena visas aldrig.
- **Kopplingar**: `kopplingar.json` (publikt: vad, var, konto, vilka valvnycklar). Konto, e-post och anteckning per
  koppling, och egna kopplingar, sparas i **kopplingsboken**: en egen post i valvet (id och token härledda ur valvets,
  samma AES-nyckel; `Valv.book.load/update`). Den ligger skild från nycklarna så att äldre My TV-versioner inte kan
  radera den. `uppgifter` med `viktig: true` visas som "Saknas" tills de fyllts i.
- **TV:arna**: TV:arna i webbläsarens Connect (`orti.connect`). Kolla = getprefs (som Connect), jämför med valvet.
  Skicka valvet hit = TV:ns egen snapshot + valvets nycklar för TV:ns grupp (Hemma: delat + hemmakalendern; Jobbet:
  delat + allt under jobb.*), skickad som setprefs (`?cache=no`); TV:n behåller allt annat och startar om. Gruppen tas
  från Connect; Kompisen får aldrig något. Ta TV:ns nycklar till valvet = TvNycklar.take + synk.
- Ny koppling: se CLAUDE.md (Kopplingsregistret).

## Spotify-animationen på webben (`musik.js`, Yuris val 2026-12-03: "Båda")

Stickan läser ljudet som går ut (Androids Visualizer). En webbläsare kan inte läsa Spotifys ljud, och Spotify stängde
Audio Analysis/Audio Features för nya appar 2024-11-27, så det finns ingen takt att hämta. `WebMusik` ger samma form
som stickans `musicLevels()` ({age, l, b[24], src}):
- **I takt via mikrofonen**: bara när Yuri slagit på den (knappen i mobilens Spotify-kort, eller TV-vyns Inställningar
  → Hemskärm → I takt via mikrofonen) och bara medan Spotify spelar och sidan syns. Inget spelas in eller skickas.
  Hör mikrofonen inget i 4 s (hörlurar, tyst rum) blir det lugnt. På iPhone kan mikrofonen störa musik som spelas på
  telefonen själv.
- **Lugn**: mjuk rörelse medan något spelas; följer inte låten. Inställning `webb.musik` = {anim, mic}.
- TV-vyns Jobbet: `tv-web.js` lägger `musicMeter/musicLevels` på FMTVAndroid, så `kontor/spotify.js` ritar ringen,
  staplarna och skärmsläckarnas puls som på stickan. Mobilvyns Jobbet: staplar runt kärnans yttre ring och kärnan som
  slår med basen (`mobil-hud.js`, opts.music), och staplar i Spotify-kortet.

## Alltid senaste versionen på samma länk (`pin.js`, 2026-12-03)

raw.githack ligger ofta 10–15 min efter GitHub för en gren. `pin.js` laddas först i index.html, mobil.html,
valvet.html och spotify.html: på grenens adress frågar den GitHub (`api.github.com/repos/MrOrtiiz/my-tv/commits/<gren>`,
högst en gång i minuten, `webb.pin.<gren>`) efter senaste commit, hämtar sidan från `…/my-tv/<sha>/webb/` och skriver in
den med `<base>` mot commiten (som ram.html). Adressen ändras aldrig: genvägarna, lagringen, Spotifys Redirect URI och
hemskärmsappen gäller som förut. `history.replaceState('#…')` och `#`-länkar pekas på den riktiga adressen; länkar
mellan sidorna går via `WEBB_home('mobil.html')`, och service workern registreras på grenens adress. Når den inte
GitHub: senast kända commit, annars grenens egen kopia.

**Länken `https://raw.githack.com/MrOrtiiz/my-tv/webb/webb/index.html` (och mobil.html) ska alltid fungera** – Yuri har
den som genväg på iPhone, iPad och Mac. Grenen `webb` tas aldrig bort; när allt flyttas till main sätts
`FOLLOW = {webb: 'main'}` i pin.js på grenen webb.

## Skärmen: fyller ut, rätt skärpa och prestanda (2026-12-03, Yuris val "Rummet fyller kanterna")

- **TV-vyn** behåller 16:9 (TV-koden är 1920 × 1080) och står i mitten; kanterna får rummets färg från fliken som syns
  (`tv-web.js` → `WEBB_rum`), inte svart. TV-mapparna ändras inte.
- **Skärpan**: i fliken är `devicePixelRatio` skalan gånger skärmens täthet (1–3), så kontrollrummets canvasar ritas i
  den upplösning som syns. Grafik = Auto (Prefs holoQuality) blir **Hög** på en dator (≥ 8 kärnor, ingen pekskärm) när
  skärmen behöver mer än 1920 × 1080; under 40 bilder/s i 4 s → Auto resten av besöket (`webb.grafik.svag`). Eget val
  under Hemskärm → Grafik gäller. Skalet säger till vid ny storlek (`WEBB_res`).
- **Mobilvyn**: kärnan så stor som skärmen tillåter (telefon 440, iPad/Mac upp till 640 efter höjden); iPad stående en
  bredare spalt (720), liggande ≥ 1000 px två spalter (toppen med kärnan till vänster, sticky; panelerna till höger).
  Vid ny storlek (vridning, fönster) ritas Hem/Jobbet om i den nya storleken.

## O.R.T.I. Studio (`studio.html`, 2026-12-05)

Mer → O.R.T.I. Studio (mobilvyn och TV-vyn): prova ändringar i den riktiga O.R.T.I. (färger, delar, rutor, skärmsläckare,
intro, ikoner) och få en prompt till Claude. Sparar aldrig något i O.R.T.I. Se `docs/studio.md`.

## O.R.T.I. Roadmap och hjärnan (`roadmap.html`, `hjarna.html`, 2026-12-10)

Mer → O.R.T.I. Roadmap (mobilvyn och TV-vyn) är en sida: rubriken och siffrorna, sedan **O.R.T.I.:s hjärna** i en ram
(`#hjarnan`, `hjarna.html?embed`), tidslinjen, etapperna, kopplingskartan, krockarna, veckoplanen och besluten.
"Öppna i helskärm" (och adressen `hjarna.html`) visar hjärnan ensam.

Hjärnan (Neural Intelligence Sphere): hela O.R.T.I. som tusentals ljuspunkter och tunna neurala trådar i en transparent
glassfär med en kvantkärna i mitten (Canvas 2D med egen 3D-projektion, inga bibliotek). Fem färger: installerat (isblå),
kommer (guld), krockar (röd), lösningar (grön), förslag (lila).
- Tre lägen med mjuka övergångar: Neural sfär, Kvantgalax och Intelligensträd (tangenterna 1–3).
- Dra för att vrida (i ramen: i sidled; lodrätt skrollar sidan), nyp, scrolla (i ramen: nyp) eller +/− för zoom.
  Tryck på en prick: kameran vrids dit, grannarna framhävs, panelen har beroendeanalys (direkta, två steg, hela kedjan).
- Filter på status och område, tidsreglage med uppspelning, sök, pausa rotationen, helskärm, presentationsläge (P).
- Demo: ▶ Utvecklingen (hjärnan växer fram från 5 nov till i dag) och nio simulerade tillstånd (vila, aktiv, bearbetar,
  söker, systemfel, problem löst, röst, natt, ny komponent).
- Inställningar: 16 reglage och förinställningarna Reference (standard), Cinematic och Minimal; sparas i webbläsaren
  (`orti.hjarna.test.v1`), Kopiera JSON.

Länkar åt båda håll: panelen har "Visa etappen/krocken i roadmapen" och "Visa på kopplingskartan" (händelsen
`orti:roadmap` till sidan runt ramen), och etappkorten, krockkorten och kartans panel har "Visa i hjärnan"
(`data-hjarna` → `OrtiHjarna.visa(id)` i ramen). Ramen pausas när den inte syns (`OrtiHjarna.pause`).

Data, så att allt följer med av sig själv:
- `kopplingar.json`: varje koppling (aktiv = installerat, annars kommer).
- `roadmap-data.js`: etapperna, kopplingskartan, krockarna med lösningar, veckoplanen och besluten. Ändra planen här.
- I `hjarna-data.js` (delas med `neural-universe-test.html` sedan 2026-12-11): `EXTRA` (det som bara står i arbetslistan i Drive, krockar som inte står i roadmapen än och förslagen),
  `KROCK_REL` (vilka prickar en krock gäller) och `BORN` (födelsedatum ur git-historiken, uträknade 2026-12-10: första
  commit som rör komponentens filer, annars första commit som nämner den; nya kopplingar utan datum där använder
  `registrerad`).

## O.R.T.I. Neural Universe, 3D-hjärnan (`neural-universe-test.html`, 2026-12-11, i menyerna sedan 2026-12-28)

Filen heter fortfarande `-test`, så att gamla länkar fungerar. Vägar in (allt i `webb/`, inget på TV:arna):
- Mer → O.R.T.I.:s hjärna, i mobilvyn och TV-vyn: börjar vid ugglan.
- Ugglan mitt i ringen (Hem i mobilvyn, fliken Hemma i TV-vyn): `?dyk`, flyger in av sig själv.
- Hjärnan mitt i ringen: `?niva=1`, den stängda hjärnan direkt.
- Knappen Hjärnan går att lägga till överst i Hem (Mer → Ordna knappar och rutor i Hem).

Fem nivåer:
Neural Guardian (ugglan, `shared/uggla.js`) → Neural Core (stängd hjärna, tio färgkluster) → Neural Universe (tio
solsystem, morph i fem faser, ca 4,6 s, Hoppa över, omvänd vid stängning) → Solar System → Component Focus.
- Moduler: `neural/modell.js` (normaliserad datamodell ur `kopplingar.json`, `roadmap-data.js`, `hjarna-data.js`;
  `NU.live` håller driftstatusen), `neural/universum.js` (Canvas 2D med egen 3D-projektion,
  lägena Sphere, Universe, Tree, Network, Evolution), `neural/granssnitt.js` (paneler, sök, filter, beroendeanalys,
  tidslinje, demonstrationstillstånd, utvecklingspanel sparad i `orti.neural.v1`).
- Områdesfärg och statusring hålls isär: planeten har områdets färg, ringen visar status (heldragen installerat,
  streckad kommer, prickad förslag, röd båge krock, grön båge lösning).
- Driftstatus (`neural/lage.js`, O3-304, 2026-12-28): igång, avstängd eller okänd per del. Läser brevlådan i hjärnan på
  Mac minin (`HjarnanWebb.fraga`, ämnena `status` och `kopia`), hjärnans `/halsa`, de egna servrarnas öppna hälsosidor
  och strömproxyns `/_hem`, varje respektive var femte minut när sidan syns. Ett besked gäller i 15 minuter. **Tyst och
  `svarar-inte` är okänd, aldrig avstängd**; avstängd kräver att delen själv lämnat `avstangd`. Okända avsändare visas
  inte, och inga adresser. Ny del: lägg avsändaren i `TILLATNA` och koppla den till en komponent i `raknaUt`.
  Test: `node tools/hjarnan/test-lage.mjs` och `python3 tools/hjarnan/test_lage_vy.py`.
- Kopplingarna saknar riktning i källorna, så uppströms/nedströms visas inte (panelen säger det).
- Adressval: `?dyk`, `?niva=1`, `?niva=2`, `?tv` (presentation), `?utanregister` (test av saknad källa), `?lod` (fast detaljnivå).
- `hjarna.html` finns kvar som miniatyren i ringen (`?mini`) och i Roadmap 2.0 (historik).
- ORTI 3.0 (2026-12-12, grenen `claude/orti3-status`): projektstatus för den nya roadmapen i samma sida, knappen
  ORTI 3.0, `?orti3`. Källan är `webb/orti3-status.json`. Allt om det: `docs/orti3.md`.

## Fråga AI:n hemma (`fraga-ai.js`, 2026-12-29)

Mer → Fråga AI:n hemma, i mobilvyn och TV-vyn: en ruta där du skriver en fråga och modellen på Mac minin svarar med text.
Går via `HjarnanWebb.fragaAI` (hjärnans dörr via Tailscale, `POST /fraga`) med webbens biljett.
- Märks alltid `farLamnaHuset: false`: frågan går aldrig till en AI i molnet. Inget sparas, varken i webbläsaren eller valvet.
- Varje fråga är fristående. AI:n kan bara svara med text, inte styra något.
- Webben behöver AI-rätten på Mac minin (`ai-ratt webben --ai hemma`). Utan den säger rutan det (403), och resten av kopplingen
  fungerar som förut.
- Test: `node tools/hjarnan/test-webb.mjs` och `python3 tools/hjarnan/test_fraga_vy.py`.

## Assistenten mitt i ringen (Mer → Utseende → Assistenten, 2026-12-10)

Kärnan (atomen, standard), Ugglan (`shared/uggla.js`) eller Hjärnan (`hjarna.html?mini`, en liten roterande sfär utan
knappar). Tryck på ugglan eller hjärnan öppnar 3D-hjärnan (`neural-universe-test.html`). Sparas per enhet i `webb.utseende` (`assistent`), följer inte med valvet.
- Mobilvyn: `mobil-hud.js` (`Core` → `setAssist`, `MobilHud.setAssist`); atomen döljs bara, ringen och tiden är desamma.
  Hjärnan pausas när kärnan står still.
- TV-vyn, fliken Hemma: `tv-web.js` läser valet (och `storage`-händelsen): Ugglan via TV:ns eget `Prefs orti.visas`,
  Hjärnan som `#hjarnaplats` över atomen (`body.hjarna-mitt`). Fliken Jobbet får aldrig den privata hjärnan.
- TV:arna har kvar sitt eget val (Hemskärm → Utseende → Assistenten: Kärnan eller Ugglan); inget i `tv/` är ändrat.
- Ugglan i mobilvyn sitter som på TV:n (340 av atomens 480, bildens mitt på atomens mitt) och har ingen text: läget syns
  som **lägesfärgen** i segmentringen (Redo cyan, Lyssnar blå, Tänker isvit, Pratar bärnsten, Musik violett, Fel
  röd-orange, Klart grön; egna färger ur TV-vyns `Prefs orti.farg.<läge>` om de finns). `MobilHud.setLage(läge)` byter läge.


## Husportalen (`huset.html`, `huset.js`, `huset.css`, 2026-12-20)

Planritningen som Paddan visar i O.R.T.I. Hem (gruppen Huset), att justera från Macen eller mobilen: Mer → Huset.
Ritningen och möblerna laddas från `tv/hus3d-modell.js` och `tv/hus3d.js` på main (samma kod som Paddan).

- **Möbler:** dra för att flytta (5 cm-steg), det gula handtaget vrider (15°, Shift fritt), bredd, djup, höjd och typ,
  Kopiera, Som skannat, Ta bort, Lägg till (säng, soffor, bord, skåp, kyl …). Piltangenterna flyttar, R vrider, ⌘Z ångrar.
  Flera på en gång: dra en ruta på golvet, Shift/⌘-klicka, knappen Välj flera (mobilen), Markera allt i rummet eller ⌘A.
  De valda flyttas tillsammans (dra en av dem eller piltangenterna), vrids som grupp, kopieras eller tas bort.
  Bordens form: Rektangel, Rundade hörn, Oval eller Rund (`form` per möbel, ritas av `Hus3D.formHorn` på main).
- **Fingrar och styrplatta:** nyp för att zooma, två fingrar flyttar vyn. Håller ett finger en möbel och ett andra läggs
  till vrids möbeln (5°-steg). Macen: nyp på styrplattan zoomar, två fingrar flyttar vyn när den är inzoomad, och i Safari
  vrider två fingrar en vald möbel.
- **Handen i luften (knappen Hand):** MediaPipe Hand Landmarker i webbläsaren (kopplingen `mediapipe-hand`, ingen bild
  lämnar enheten). Varje hand har en markör (höger guld, vänster blå) som följer pekfingret. Tummen mot ett finger gör
  det som valts för det fingret och den handen i kortet Handstyrning (sparas i webbläsaren, `webb.hus.hand`): Ta tag
  (vrid handen för att vrida), Vrid, Välj fler, Dra en ruta, Zooma (handen upp/ner, eller båda händerna isär/ihop),
  Flytta vyn, Ta bort, Kopiera, Ångra, Avmarkera, 3D av/på eller Inget. Från början: höger pek/lång/ring/lill = Ta tag,
  Vrid, Välj fler, Avmarkera; vänster = Zooma, Flytta vyn, Ångra, 3D. Byt höger och vänster om kameran tar fel.
  `window.HusHand.bild(händer, ['Left'|'Right'])` tar emot punkterna (för tester utan kamera).
- **Rum:** namn och färg, som Paddans plan och lista visar. Kan också döpa om området i Home Assistant.
- **Enheter:** lampor, media, kameror … per rum ur Home Assistant (Nabu Casa, `hemma.hass.fjarr` och token ur valvet).
  Att byta rum ändrar entitetens område i HA (`config/entity_registry/update`); ärver enheten redan det området tas
  entitetens eget bort.
- **Väggar och dörrar:** flytta, förläng (de gula rutorna), tjocklek, vrid, ta bort och lägg till väggar och fönster.
  En dörr är en öppning: Gör en dörr klipper ut dörrens bredd där man trycker.

Allt utom enheterna sparas i Prefs `hus.mobler` (`webb.hemma:fmtv.prefs`, i valvet `hemma.hus.mobler`):
`{v: 2, andra: {nyckel: {x, y, r, b, d, h, kat, bort}}, extra: [{t, kat, x, y, r, b, d, h}], rum: {område: {namn, farg}},
plan: {vaggar, fonster} | null}`. Paddan (`tv/hemstyr.js`) hämtar valvet själv och visar ändringarna.

## Hemma i 3D (`webb/hemma3d.html`, 2027-01-02)

Lägenheten som levande modell på Macen och i mobilen (Mer → Hemma i 3D). Lamporna är de riktiga.

- **Modellen** (form, ljuskartor, ritning, rummens namn, lägena): Mac minin, `GET /hemmet/hemma3d/<fil>` med webbens biljett via Tailscale. Inget av det får ligga i repot och inget sparas i webbläsaren.
- **Lamporna**: Home Assistant via Nabu Casa (`hemma3d-ha.js`). Enheterna hittas genom områdena. Bara `light` och `media_player` släpps fram, allt annat stoppas i `styr()`.
- Lägena (Läsa, Jobba, Film, Kväll) och vilka rum de aldrig rör (`orort`) står i `rum.json` i den privata källan.
- **Ny modell**: `node tools/hemma3d/packa.mjs <källa> <mapp>`, sedan `node tools/hemma3d/lagg-till.mjs <kopia av www på Mac minin> <mapp> <ny mapp>` och `lagg-in-hemmet.sh <ny mapp>` på Mac minin. Flyttas en möbel eller vägg måste ljuset räknas om i Blender.
- **Test**: `node tools/hemma3d/test.mjs` och `python3 tools/hemma3d/test_vy.py <packad mapp>`. `webb/three/` är three.js 0.180.0 från npm, oförändrad.
