# O.R.T.I. relä – egen meddelandeserver i stället för ntfy.sh

TV:arna (tv/, kontor/, kompis/) och O.R.T.I. Connect (phone/) skickar sina meddelanden genom ett relä: mobilen
skickar knapptryck och sökningar, TV:n svarar. Förut var reläet ntfy.sh. Gratisnivån där är 250 meddelanden per dag
och **nät** (IP-adress), och den tog slut på jobbets nät 2026-12-01: då kom kopplingskoden och fjärrkontrollen inte
fram. Det här reläet körs på Yuris eget Cloudflare-konto och delas inte med någon annan.

## Lägga upp (en gång, från en Mac)

```
bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/relay/satt-upp.command)
```

Skriptet loggar in hos Cloudflare i webbläsaren, lägger upp servern (`orti-relay` på workers.dev), provar att ett
meddelande går fram och lägger adressen i urklipp. Saknas Node laddas en tillfällig kopia ner. Kör samma rad igen för
att uppdatera servern efter en ändring i `worker.js`.

## Vad den gör

Samma språk som ntfy.sh för det koden använder:

| Anrop | |
|---|---|
| `POST /<ämne>` (`?cache=no`) | skickar ett meddelande, högst 32 kB (ntfy.sh: 4 kB); sparas 12 h om inte `cache=no` |
| `GET /<ämne>[,<ämne>…]/sse?since=…` | lyssnar; `since` = `all`, `30s`/`2m`/`12h`, unixtid eller ett id |
| `GET /<ämne>/json` | samma sak, en rad JSON per meddelande (för curl) |
| `GET /<ämne>/publish?message=…` | skickar via en vanlig länk (även `/send`, `/trigger`) |
| `GET /v1/health` | `{"healthy":true}` |

- Bara ämnen som börjar med `fmtv-` eller `orti-` tas emot (`PREFIXES` i wrangler.toml), så att servern inte kan
  användas som allmänt relä. Ämnena är hemliga på samma sätt som förut: den som känner namnet kan läsa och skriva.
- Högst 300 meddelanden per minut från samma adress (`PER_MINUTE`), mot en kod som gått i loop. Dator, iPad och
  mobil hemma delar adress, och O.R.T.I.-mikrofonen skickar upp till 100 i minuten (förut 120).
- Högst 40 ämnen per lyssnare (förut 8). O.R.T.I. Connect 1.6.7 delar själv upp sina ämnen i grupper om 8, så den
  fungerar även med en server som inte har uppdaterats.
- Bilagor stöds inte. Dansgolvet (dance.js) använder bilagor och går därför kvar via ntfy.sh (`CONFIG.danceRelay`).

## Kostnad

Gratisplanen hos Cloudflare: 100 000 anrop per dag, och Durable Objects 100 000 anrop och 13 000 GB-s per dag. Allt
går genom en enda Durable Object, som är igång så länge någon TV lyssnar: dygnet runt blir det ungefär 11 000 GB-s.
Tar gratisnivån slut svarar servern med fel resten av dygnet (nollställs 00:00 UTC). Cloudflare tar aldrig betalt
på gratisplanen.

## Tillbaka till ntfy.sh

Ta bort raden `relay:` i `tv/config.js`, `android/kontor.js` och `android/kompis.js`, och sätt `DEFAULT_RELAY` i
`phone/connect.js` till `https://ntfy.sh/`. Starta om TV:arna.

## Test

`tools/orti-connect/codeall.py` och `test.py` kan köras mot servern lokalt: `wrangler dev --local --port 8787` i den
här mappen, sedan testservern med `FORWARD=http://127.0.0.1:8787` (mockserver.py skickar vidare och loggar), eller
`RELAY=http://127.0.0.1:8787/ python3 codeall.py`. Provat 2026-12-01: codeall 18/18, test.py 59/59.
