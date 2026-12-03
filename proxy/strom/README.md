# Strömproxyn (My TV på webben)

`webb/` (My TV i webbläsaren) behöver en mellanserver för IPTV: sidan ligger på https, och en sådan sida får inte
hämta http-adresser, och IPTV-servrar skickar inga CORS-huvuden. TV:arna och telefonens O.R.T.I. Connect använder
den inte.

- `worker.js` – Cloudflare Worker. `GET /<hemlighet>/<http|https>/<värd[:port]>/<sökväg>?…` hämtar adressen och
  skickar svaret vidare med CORS. HLS-listor skrivs om så att segmenten också går via proxyn; stora M3U-listor och
  videoströmmar skickas vidare utan att läsas in. Range skickas med (spola i filmer). Bara med hemligheten, och inga
  adresser i hemnätet.
- `satt-upp.command` – sätter upp den från Macen (Node behövs):

      bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/proxy/strom/satt-upp.command)

  Raden den skriver ut (`https://orti-strom.….workers.dev#hemlighet`) klistras in i My TV → Inställningar →
  Strömproxy för IPTV, en gång per webbläsare. Att köra skriptet igen ger en ny hemlighet (den gamla slutar gälla).

Att köra skriptet igen uppdaterar proxyn och behåller hemligheten (raden i My TV gäller fortfarande); `NY=1` före
kommandot ger en ny hemlighet.

**Hemreläet (v5):** IPTV-leverantören nekar strömmar från Cloudflare (407), så när reläet på Macen är igång
(`proxy/hem/`) går strömmarna via hemadressen. Strömproxyn skickar vidare till reläets tunnel (lagringen `HEM`,
hemligheten `HEM_SECRET`), annars hämtar den direkt. `GET /<hemlighet>/_hem` visar om reläet lever;
`/<hemlighet>/_diag/http/…` visar varje steg; `?_direkt` hoppar över reläet. En 407 skickas som 502 med text (Chrome
visar annars bara "Failed to fetch"). `satt-upp.command` tar med lagringen `orti-strom-hem` om den finns.

Att tänka på:
- Cloudflare låter inte en Worker hämta från en IP-adress direkt (fel 1003). En IPTV-server som bara har en IP-adress
  nås därför via `<ip>.sslip.io`, ett namn som pekar på samma adress (sedan version 2).
- Cloudflare skickar bara vidare till port 80 och 443 på https; på http fungerar andra portar (8080 m.fl.) enligt
  det som är känt, men en ovanlig port kan stoppas. My TV provar IPTV-länken genom proxyn när raden sparas.
- Gratisnivån: 100 000 anrop per dygn. En HLS-kanal är ungefär ett anrop per segment (6–10 s), alltså några hundra
  i timmen. Cloudflares villkor begränsar video genom deras nät; för eget tittande märks det sällan, men det är inte
  garanterat.
- Jobbdatorns IT-filter stoppar workers.dev-adresser (samma som reläet), så IPTV på webben fungerar inte på
  jobb-Macen. Mobilen och Macen hemma påverkas inte.
