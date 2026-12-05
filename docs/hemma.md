# Hemma: O.R.T.I. – Kärnan och Command Center (Home Assistant)

Bara TV:arna hemma (`tv/`: The Frame, Freestyle-projektorn, barnens LG). Båda väljs under Inställningar → Hemskärm →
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
   (t.ex. `http://192.168.86.21:8123` när Home Assistant körs på Macen) och token → Skicka.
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

## Skärmsläckarna från webben, färgtema och intro (2026-12-05)

Levande kärna, Lugn horisont, Matchkväll och Instrument (`tv/vila.js`, `tv/vila.css`) går att välja under Hemskärm →
Skärmsläckare bredvid Kärnan och Command Center, och visas direkt med **Visa … nu**. Färgtemat (`tv/tema.js`) och introt
(`tv/intro.js`) väljs under Hemskärm → Färgtema, Färgtemats läge, Intro och Visa introt. Allt beskrivet i
`docs/utseende.md` (avsnittet TV:arna hemma); test `python3 tools/tema/test.py`.
