# O.R.T.I.-valvet (webben, TV:arna, jobbstickan och Paddan)

Alla nycklar och länkar på ett ställe, så att en ny webbläsare bara behöver huvudfrasen.

**TV:arna (sedan 2026-12-09):** The Frame, projektorn, barnens LG och Paddan (`tv/`, Hemma) och jobbstickan (`kontor/`,
Jobbet) hämtar valvet själva med `shared/valvtv.js`, när valvet har kopplats en gång från Valvet och kopplingar →
TV:arna → Koppla valvet. Webben skickar då valvets id, token och nyckel (aldrig huvudfrasen) över det egna reläet.
TV:n tar bara sin grupps nycklar (IPTV, TMDB, Claude, Plex, Stremio; Hemma också kalendern och Home Assistant, Jobbet
kalendern, TomTom, årshjulet och rösten) när appen startar och var 15:e minut. Det går åt båda hållen: en nyckel som
läggs in eller ändras på en TV skrivs till valvet och når de andra. Kompisens projektor får aldrig valvet. Test:
`tools/valv-tv/test.py` (med `tools/valv-tv/mockvalv.py`).

- `worker.js` – Cloudflare Worker med KV-lagring (bindningen `VALV`). Sparar bara chiffertext: webbläsaren krypterar
  (AES-GCM) med en nyckel ur huvudfrasen (PBKDF2-SHA256, 310 000 varv). Valvets id och token räknas också fram ur
  frasen; valvet sparar bara en SHA-256 av token. Utan frasen går det varken att läsa eller skriva över.
- `satt-upp.command` – sätter upp valvet från Macen (hämtar en tillfällig Node om den saknas):

      GREN=webb bash <(curl -fsSL https://raw.githubusercontent.com/MrOrtiiz/my-tv/webb/proxy/valv/satt-upp.command)

  Kan köras igen utan att något i valvet försvinner. Adressen blir `https://orti-valv.<ditt namn>.workers.dev`;
  My TV använder `https://orti-valv.ynafcop90.workers.dev` om inget annat skrivs in (Valvets adress).

Webbläsarens del är `webb/valv.js`. Det som ligger i valvet: IPTV-länken, strömproxyn, TMDB, Claude, Plex, Stremio,
och för Jobbet kalenderlänken, kalendrarna, TomTom och O.R.T.I.:s röst (Azure, Fish). Synkas när My TV öppnas, när
den kommer tillbaka och var tredje minut; det som ändrats på en enhet vinner över det som fanns i valvet.

Huvudfrasen sparas inte någonstans – spara den i lösenordshanteraren. Glöms den: logga ut, välj en ny fras (ett nytt
valv) och lägg in nycklarna en gång till.

Kopplingsboken (konton, e-post och anteckningar per koppling på `webb/valvet.html`) ligger i samma valv som en egen
post: id och token räknas fram ur valvets egna, och den krypteras med samma nyckel. Valvet behöver inte ändras för den.
