# Hemreläet (IPTV på webben via hemadressen)

IPTV-leverantören nekar strömmar som kommer från ett datacenter: strömproxyn hos Cloudflare (`proxy/strom/`) får
**407 Proxy Authentication Required** på kanaler och filmer, fast kanallistan (`player_api.php`) går igenom (provat
2026-12-03; leverantörens server ligger själv bakom Cloudflare och kontrollerar plats och behörighet). TV:arna
fungerar eftersom de hämtar från hemadressen. Reläet gör samma sak åt webben.

```
webbläsaren → strömproxyn (workers.dev) → Cloudflare Tunnel → hem.js på Macen → IPTV-servern
```

- **Ingenting ändras i My TV eller valvet**: strömproxyns rad är densamma. Strömproxyn (v5) skickar vidare hem när
  reläet har anmält sig de senaste 15 minuterna, annars hämtar den direkt som förut (och får 407 på strömmar).
- `hem.js` lyssnar bara på `127.0.0.1:47801`. `cloudflared tunnel --url …` (snabbtunnel, inget konto) ger en
  tillfällig `https://….trycloudflare.com`; reläet anmäler den till strömproxyn (`POST /_hem` med `X-Hem`) direkt och
  var 5:e minut, och avanmäler sig när det stängs. Adressen byts när cloudflared startar om; anmälan följer med.
- Säkerhet: bara strömproxyn känner reläets hemlighet (`HEM_SECRET` hos Cloudflare, `config.json` på Macen). Reläet
  hämtar aldrig från hemnätet (privata adresser prövas på den adress namnet pekar på när anslutningen öppnas, och vid
  varje omdirigering). Loggen har inga användarnamn, lösenord eller token.
- När webbläsaren slutar titta stängs strömmen mot IPTV-servern direkt, så att abonnemangets anslutning blir fri.

## Home Assistant för Huset i webbappen (v2, 2026-12-10)

```
webbläsaren → strömproxyn: GET /<hemlighet>/_ha → {url: wss://<tunneln>/ha/ws, t: biljett}
webbläsaren → wss://<tunneln>/ha/ws?t=… → hem.js → ws://<haUrl>/api/websocket
```

- `config.json` får `"haUrl": "http://192.168.86.44"`. Nyckeln (långlivad token) ges i miljövariabeln `HEM_HA_TOKEN`
  av det som startar reläet (på PC:n: startskriptet läser den krypterade filen i `C:\ORTI\ha`), eller som `haToken` i
  `config.json`. Webbläsaren får den aldrig: reläet loggar in själv.
- Biljetten är `<giltig till>.<HMAC-SHA256(HEM_SECRET, 'ha.' + tid)>`, gäller 2 minuter och en gång. Bara strömproxyn
  (v6) kan göra en.
- Vakten i `hem.js` släpper bara igenom `get_states`, `subscribe_events` (state_changed), `ping`, Assist
  (`conversation/process`) och tjänster för lampor, media, dammsugare, fläktar, gardiner, scener, skript, fjärrkontroller,
  väder- och kalenderhämtning, alltid på namngivna enheter. Lås, larm, garage, portar och dörrar syns inte och styrs inte.
- Bara det Huset visar går till webbläsaren (v3): personer, lampor, media, dammsugare, fläktar, gardiner, scener,
  skript, väder och kalendrar. Sensorer och annat stannar hemma, så att sidan går snabbt.
- Test utan nät: `node tools/ha-test.mjs`.

## Sätta upp, uppdatera, ta bort (Terminal på Macen)

    bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/hem/satt-upp.command)
    bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/hem/ta-bort.command)

`satt-upp.command` lägger Node och cloudflared (kontrollsummor provas) i `~/Library/Application Support/ORTI-hemrela`,
skapar lagringen `orti-strom-hem` (KV) och hemligheten hos Cloudflare, lägger upp strömproxyn med lagringen och startar
reläet med launchd (`~/Library/LaunchAgents/se.orti.hemrela.plist`, startar vid inloggning, startas om om det dör).
Köra igen = uppdatera; hemligheten behålls. `GREN=<gren eller commit>` före kommandot hämtar från en annan gren.

## Felsöka

- Logg: `~/Library/Application Support/ORTI-hemrela/hem.log` (start, tunnel, anmälningar, fel; vanligt tittande
  bara som en rad var 5:e minut).
- Strömproxyn: `GET /<hemlighet>/_hem` → `{hem: true, alder: …}`; `GET /<hemlighet>/_diag/http/…` visar varje steg
  (`via: hem|direkt`); `?_direkt` hoppar över reläet.
- Test utan nät: `node tools/hem-test.mjs` (låtsas-IPTV som nekar "datacentret", reläet och workern med låtsad KV).

## Att tänka på

- **Macen måste vara vaken.** Sover den hämtar strömproxyn direkt och strömmarna nekas. Systeminställningar →
  Energi → "Förhindra automatisk vila när skärmen är av" (på nätström) håller den vaken. Senare: flytta reläet till
  Mac minin (samma skript).
- Snabbtunnlar är gjorda för test enligt Cloudflare (ingen garanti, högst 200 samtidiga anrop) och video genom
  Cloudflare kan strida mot deras villkor – samma risk som strömproxyn. En egen tunnel med eget domännamn eller
  Tailscale är nästa steg om det strular.
- Hemma tittar du då med två anslutningar om TV:n är på samtidigt; har abonnemanget bara en kan den ena stängas.
- Jobb-Macen spärrar workers.dev; där hjälper inte reläet.
