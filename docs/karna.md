# O.R.T.I.:s kärna i Kontrollrum v5 (jobbets TV)

Från 2026-12-01. Bara `kontor/` (och mikrofonen i O.R.T.I. Connect, `phone/connect.js`). Layouten är v5 som förut:
agenda och uppdrag till vänster, atomen i mitten, Barça/atmosfär och trafik till höger, favoriter längst ned.

## Delarna

| Fil | Vad |
|---|---|
| `kontor/karna.js` | `OrtiKarna`: tillståndet (vila, lyssnar, tänker, pratar, fel), mjuka övergångar, nivåerna och en gemensam fas. Ritar inget |
| `kontor/holo4.js` | v5: HUD-ringen runt atomen (`drawHud`), kärnans puls och glöd, filamenten och elektronerna, allt ur `OrtiKarna.frame()`; pulserna på ledlinjerna efter läget |
| `kontor/orti.js` | skickar läget (`setStatus`) och talets nivå (`Visual`) till kärnan; mobilens mikrofon (`micEvent`); avbrott; statuslamporna |
| `kontor/koppla.js` | tar emot `{t:'omic'}` från mobilen och säger i `hi` att TV:n kan (`om: 1`) |
| `phone/connect.js` | Prata med O.R.T.I.: mikrofonen på/av och den uppmätta nivån till TV:n (1.6.2) |
| `kontor/holo4.css`, `kontor/orti.css` | HUD-lagret, glöden, lamporna, texten under kärnan, minskad rörelse |

## Varifrån lägena kommer (bara riktiga händelser)

| Läge | Startar | Slutar |
|---|---|---|
| Lyssnar | mobilens mikrofon slås på (`omic on`) | mikrofonen av (`omic off`), frågan kommer, eller inget från mobilen på 3 s |
| Tänker | Claude bearbetar (`aiAsk`, `restyle`), Fish skapar ljudet, eller mikrofonen gick av med en fråga på väg | svaret börjar talas, avbrott, fel; högst 10 s utan fråga |
| Pratar | rösten spelas (`talar`); nivån ur ljudet var 20:e ms (OrtiVoice.java eller Fish/Web Audio) | talet slut eller avbrott |
| Fel | rösten misslyckades (`fel`) | efter 8 s, eller nästa händelse |
| Vila | inget av ovan (0,25 s fördröjning, så att korta mellanlägen inte blinkar) | |

TV:n har ingen egen mikrofon. Mobilen skickar `{t:'omic', s:'on'|'lv'|'off', id, l:[0–99 …], q}`: nivån var 40:e ms i
paket var 0,6 s (högst 100 meddelanden i minuten; reläet tar 120). Bara nivåer, aldrig ljud. TV:n spelar upp nivåerna i
samma takt med en liten buffert, så rörelsen ligger ungefär en halv sekund efter rösten. Utan mätare i mobilen (P.noMeter)
visar TV:n LYSSNAR utan nivå.

Avbrott: mikrofonen på medan O.R.T.I. talar eller tänker tystar den direkt (`stop()`); "tyst"/Stoppa medan Claude tänker
gör att svaret som kommer efteråt aldrig sägs (`gen`, anropen avbryts). Ett sent mikrofonpaket efter "av" (samma `id`)
ignoreras. Medan mikrofonen är på väntar automatiska meddelanden i kön.

## Utseendet

- Segmentringen (r 158): fyra paneler om tolv block med luckor på diagonalerna, vrids långsamt med fasen.
  Vila: svagt stålblått. Lyssnar: guldet följer mikrofonen och krusar runt ringen. Tänker: två isblå svep som följer
  elektronerna, plus en jämn båge på den tunna ringen. Pratar: blocken följer talet med en lugn våg. Fel: var tredje
  block i dämpat guld.
- Ljudmarkörer (korta radiella streck innanför ringen) bara när han pratar eller O.R.T.I. talar. Fyra små romber på den
  tunna ringen följer elektronerna.
- Kärnan: puls och mjuk diffus guldglöd ur samma fas; inget ljushetsfilter, så kärnan bränns aldrig vit.
- Statusen uppe i mitten: O.R.T.I. + lamporna VILA, LYSSNAR (guld), TÄNKER, TALAR; AV, BEHÖVER APP och GENERERAR RÖST som
  text efter lamporna. Fel i guld, inte rött.
- Texten O.R.T.I. säger står under ringarna (y 778) med tät bakgrund; taggarna för nästa match och nedräkningen viker
  undan så länge.
- Minskad rörelse (`prefers-reduced-motion` eller Hemskärm → Minskad rörelse (kärnan)): ingen rotation eller våg, tända
  block och lugna ljussteg högst fyra gånger i sekunden.

## Test

`python3 tools/orti-connect/mockserver.py "$PWD" 8800 &`, sedan `tools/office/test.py` (83/83), `tools/office/phone_test.py`
(16/16) och `tools/orti-connect/test.py` (56 godkända). Flödet vila → lyssnar → tänker → pratar → vila med avbrott
provades i Chrome 2026-12-01 genom reläet (låtsad ntfy), med Chromes låtsade mikrofon i mobilen och `Orti._sim` för
talet (samma bild som rösten, ljudkurvan ur texten). **Inte provat på stickan än**: bildfrekvensen med HUD-ringen och
den riktiga röstens nivå där.
