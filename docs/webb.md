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

- **Hem**: klockan, vädret i Uppsala (timme för timme), Barças matcher (barca.json) med **Titta**, som spelar matchen
  från IPTV-kanalerna i barca.json:s ordning (tablå-id först, sedan namnet), snabbval, favoriterna (webbsidor/appar).
- **Jobbet** (som O.R.T.I. Office): pågående/nästa möte med nedräkning, agendan för veckan (kalenderlänken = ditt Apps
  Script, samma kalendrar påslagna som på jobbets TV), restiden med bil åt båda hållen Palmbladsgatan 8 ⇄ Ritargatan 4
  (TomTom, öppnar Kartor), genvägar till O.R.T.I. (Connect), Påminnelser, Outlook och TV-vyn. Kalenderlänken och
  TomTom-nyckeln (Mer) sparas som fliken Jobbets egna (`webb.jobbet:fmtv.prefs`), så de gäller i båda vyerna.
- **Live**: grupperna som chips (din ordning från fliken IPTV, dolda och låsta grupper syns inte), favoriter och
  senast sedda först, sök kanal. Spelaren visar tablån, byter kanal (Förra/Nästa) och sparar favoriter.
- **Filmer & serier** (Xtream): kategorier, affischer, film med handling, serier med säsonger och avsnitt,
  "Fortsätt titta" där du slutade (samma historik som fliken IPTV).
- **Sök** (förstoringsglaset uppe till höger): kanaler, filmer och serier i din IPTV, och TMDB (med nyckel): var titeln finns i Sverige (öppnar tjänsten),
  trailer, och "Spela från IPTV" när den finns där.
- **Mer**: TV-vyn (Hemma, Jobbet, IPTV-appen som på TV:n: `index.html?vy=tv`), O.R.T.I. Connect, IPTV-länk,
  strömproxy, TMDB-nyckel, uppdatera kanallistan, **Startvy** (mobil eller TV-vy på den enheten), glöm allt.
- TV-vyn har en mobilknapp i listen på pekskärmar, tillbaka till mobilvyn.
- iPad: Hem i två spalter, fler affischer och kanaler per rad; spelaren med tablån bredvid när iPaden ligger.
- Spelaren: iPhone spelar HLS själv (AirPlay till Apple TV fungerar); annars hls.js. MKV och rå MPEG-TS spelar inte på iPhone.
- IPTV via `iptv/api.js` + `iptv/store.js` och `shim.js` (proxyn, lagringen som fliken IPTV). Apparna i `appar.js`
  (delas med TV-vyn). På Macen: Inställningar → Mobilvy.

## O.R.T.I.-valvet: nycklarna på ett ställe (`valv.js`, `proxy/valv/`)

Mobilvyn: Mer → O.R.T.I.-valvet. TV-vyn: Inställningar → O.R.T.I.-valvet. Skriv huvudfrasen: finns valvet hämtas
allt; finns det inte (första gången) skapas det med nycklarna i den här webbläsaren efter att frasen skrivits två
gånger. Krypterat i webbläsaren, se `proxy/valv/README.md`. Bara webben; TV-apparna påverkas inte.

## Nycklar på TV:arna (`tvnycklar.js`)

Mobilvyn: Mer → Nycklar på TV:arna. TV-vyn: Inställningar → Nycklar på TV:arna. "Hämta från alla TV:ar" frågar
samtidigt varje TV som är kopplad i den här webbläsarens Connect (`orti.connect`): getprefs till `<ämne>-tv` på reläet
(orti-relay, ntfy.sh som reserv), svaret (i delar om det är stort) på `<ämne>-ph`; 12 sekunder per TV, Free My TV måste
vara öppen där. "Via Connect" gör samma sak för hand (System → Samma inställningar → Hämta från …). Connect sparar svaret som
`fmtv.snap` i webbläsaren; My TV visar vilka nycklar och länkar TV:n har (✓/–, länkarnas värd, aldrig nycklarna) och
minns varje hämtad TV (`webb.tvnycklar`, utan värden). "Använd i webben" tar över dem (fyller i, tar inte bort) och
synkar valvet. TV:arna ändras inte.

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

Begränsningar:
- iPhone spelar HLS (`.m3u8`) men inte rå MPEG-TS (`.ts`) – kanaler som bara finns som `.ts` spelar på Macen men
  kanske inte på iPhone.
- Cloudflare kan stoppa ovanliga portar på IPTV-servern; My TV säger till när länken provas.
- Jobb-Macens IT-filter stoppar workers.dev (strömproxyn, reläet och Fish-servern).

## Testat

I Chrome (headless) på Mac-storlek (1440 × 900) och iPhone-storlek liggande och stående: alla tre flikarna startar,
favoriterna, IPTV-rutan byter flik, de delade nycklarna syns i alla flikar, och en M3U-lista med en HLS-kanal spelar
genom en låtsad strömproxy. Inte provat mot den riktiga IPTV-servern eller på en riktig iPhone än.
