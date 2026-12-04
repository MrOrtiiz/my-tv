# O.R.T.I.-bilen (fliken Garage i webbversionen)

Bilarna från **MyPeugeot** (Peugeot 408 GT) och **MyToyota** (bZ4X, Yaris) i fliken Garage i O.R.T.I. på webben
(`webb/bil.js`, mellan Hem och Jobbet). Bara webbversionen: TV-apparna och My TV-appen berörs inte.

Peugeot och Toyota har inga öppna API:er för privatpersoner. Servern loggar in som apparna gör, samma väg som de öppna
Home Assistant-projekten [Stellantis Vehicles](https://github.com/andreadegiovine/homeassistant-stellantis-vehicles)
och [pytoyoda](https://github.com/pytoyoda/pytoyoda). Det är inofficiellt och kan sluta fungera om Stellantis eller
Toyota ändrar något.

## Filerna

- `worker.js` – Cloudflare Worker med KV-lagring (bindningen `BIL`) och ett schema var 15:e minut. Hämtar alla bilar på
  kontona, gör om dem till samma form, upptäcker tankningar och skickar Toyota-kommandon. Adresserna står överst i filen.
- `satt-upp.command` – sätter upp servern från Macen:

      GREN=webb bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/webb/proxy/bil/satt-upp.command)

  Skapar lagringen, lägger upp servern och sätter hemligheterna `BIL_KEY` (serverns egen nyckel, skapas en gång),
  `PEUGEOT_APP` och `TOYOTA_APP` (appernas id:n, hämtade från de öppna projekten – de ligger aldrig i repot). Kan köras
  igen, t.ex. om Peugeot eller Toyota byter appnyckel. Adressen blir `https://orti-bil.<ditt namn>.workers.dev`.
- `test.mjs` – tester mot låtsade Peugeot- och Toyota-servrar (`mock-upstream.mjs`): `node --test proxy/bil/test.mjs`.
- `prova-lokalt.mjs` – kör den riktiga servern lokalt mot låtsasservrarna (Peugeot-koden `GOODCODE`, Toyota
  `yuri@example.se` / `hemligt`).

## Valvet och undantaget (Yuris beslut 2026-12-03)

Inloggningarna ligger i O.R.T.I.-valvet, krypterade med huvudfrasen, i en egen post (`Valv.post('bil')`): Peugeots
refresh-token och Toyotas e-post och lösenord, plus tankningsloggen och tankarnas storlek. **Undantaget:** servern har en
egen kopia, krypterad med `BIL_KEY`, så att den kan hämta bilarna när appen är stängd. Allt servern sparar (inloggningar,
bilarnas läge och position, händelser) är krypterat i KV. Kontot hos servern räknas fram ur huvudfrasen
(`Valv.ident('bil')`); servern sparar bara en SHA-256 av token. Saknar servern en inloggning som finns i valvet (ny
server, borttagen lagring) skickar webbläsaren den dit igen.

## Koppla

- **MyPeugeot**: på Macen i Chrome. Fliken Garage → Lägg till bil → Öppna Peugeots inloggning. I den nya fliken, innan
  inloggningen: utvecklarverktygen (⌥⌘I) → Nätverk → kryssa i Bevara logg, filtrera på `code=`. Logga in; sidan går till
  `mymap://oauth2redirect/se?code=…` (MyPeugeot-appens adress) och blir tom. Högerklicka raden → Kopiera → Kopiera URL
  (eller Rubriker → `location`), klistra in och tryck Koppla direkt (koden gäller några minuter, och bara en gång).
  Konsolen visar ofta ingenting eftersom den töms när sidan byts. I mobilen går det inte: där tar MyPeugeot-appen koden.
- **MyToyota**: e-post och lösenord i Lägg till bil. Servern provar inloggningen innan något sparas.
- **PIN för kommandon** (Toyota): väljs i Lägg till bil. Fem fel PIN spärrar kommandon i 15 minuter.

## Vad som går

| | Peugeot 408 GT | Toyota bZ4X | Toyota Yaris |
|---|---|---|---|
| Bränsle/batteri, räckvidd, mätare, position | ✓ | ✓ (batteri, laddning) | ✓ |
| Lås, dörrar | ✓ (+ larm) | ✓ (+ fönster) | ✓ (+ fönster) |
| Service km/dagar, olja, kylvätska, 12V (%) | ✓ | – | – |
| Snittförbrukning | ✓ (bilens) | – | ✓ (månadens resor) |
| Varningslampor | provas (`/alerts`) | ✓ | ✓ |
| Kommandon | Mac minin (MQTT) | ✓ med PIN* | ✓ med PIN* |

\* Kräver Toyotas fjärrtjänster på bilen. Toyota har flyttat delar av sitt API (se pytoyoda); fungerar ett kommando
inte svarar servern med Toyotas fel. Däcktryck skickas inte av någon av bilarna.

## Normaliserad bil (det fliken får)

`{bil, konto, vin, namn, modell, drivmedel: bensin|hybrid|el|laddhybrid, at, bransle: {procent, km}, el: {procent, km,
laddar, kontakt, kvarMin}, km, snitt, manad, pos: {lat, lon, at, plats}, last: last|olast, dorrar: [{id, oppen}],
fonster, motor, rorsig, fart, ute, olja, kyl, batteri12, larm, service: {km, dagar}, varningar: [{namn, at}] | null,
kan: {las, lasupp, blinkers, lampor, tuta, baklucka}}`. `null` betyder att bilen inte skickat värdet.

## Ej provat mot de riktiga tjänsterna

Byggt och provat mot låtsasservrar (2026-12-04). Okänt tills Yuri kopplar: om Peugeot och Toyota släpper in anrop från
Cloudflares adresser, exakt vilka fält en 408 bensin och Yuris Toyotas skickar, och om Peugeots `/alerts` svarar.
