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
