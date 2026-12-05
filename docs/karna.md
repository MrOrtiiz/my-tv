# O.R.T.I.:s kärna i Kontrollrum v5

Från 2026-12-01, utseendet efter Yuris förhandsvisning `orti-animation.html` från 2026-12-02. Jobbet (`kontor/`, med
rösten och mobilens mikrofon) och hemma (`tv/`: samma utseende, men hemma finns ingen O.R.T.I.-röst eller mikrofon, så
kärnan står i vila där). Kompisens projektor (`kompis/`) är inte ändrad. Layouten är v5 som förut: agenda och uppdrag
(hemma: system, cykler, vecka) till vänster, atomen i mitten, Barça/atmosfär och trafik (hemma: kalendern) till höger,
sammanfattningarna under kärnan och favoriterna längst ned.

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
| Lyssnar | mobilens mikrofon slås på (`omic on`) | mikrofonen av (`omic off`) eller inget från mobilen på 3 s |
| Tänker | frågan har kommit fram och Claude bearbetar (`aiAsk`, `restyle`), eller rösten skapas (Fish, appens talsyntes) | ljudet börjar spela, avbrott, fel |
| Talar | ljudet spelar faktiskt (appens start-händelse, Fish-ljudets start); nivån ur ljudets kurva var 20:e ms | talet slut eller avbrott |
| Fel | rösten misslyckades (`fel`) | efter 8 s, eller nästa händelse |
| Vila | inget av ovan (0,25 s fördröjning, så att korta mellanlägen inte blinkar) | |

TV:n har ingen egen mikrofon. Mobilen skickar `{t:'omic', s:'on'|'lv'|'off', id, l:[0–99 …], q}`: nivån var 40:e ms i
paket var 0,6 s (högst 100 meddelanden i minuten; reläet tar 120). Bara nivåer, aldrig ljud. TV:n spelar upp nivåerna i
samma takt med en liten buffert, så rörelsen ligger ungefär en halv sekund efter rösten. Utan mätare i mobilen (P.noMeter)
visar TV:n LYSSNAR utan nivå.

Prioritet: talet som spelas går före mikrofonen (mikrofonen öppen under talet: kärnan följer talet; talet slut med
mikrofonen på: LYSSNAR), mikrofonen före O.R.T.I.:s eget läge. Ett svar som kommit som text är inte TALAR; tystnad i
mikrofonen är inte TÄNKER. "tyst"/Stoppa gör att talet slutar och att ett svar som kommer efteråt aldrig sägs (`gen`,
anropen avbryts); kärnan går till det läge som då gäller. Ett sent mikrofonpaket efter "av" (samma `id`) ignoreras.
Medan mikrofonen är på väntar nya meddelanden i kön.

Ljudkällorna återanvänds: talets kurva är den rösten redan har (OrtiVoice.java räknar den ur WAV-filen, Fish ur det
avkodade ljudet); mobilen skickar nivån ur sin befintliga mätare (samma AnalyserNode, ingen extra mikrofonström). En
reservkurva ur texten (Fish utan Web Audio) används inte av kärnan. I v5 har orti.js ingen egen bildloop medan talet
pågår: holo4.js har den enda.

## Utseendet (som förhandsvisningen)

- Segmentringen (r 164): 24 block, vart sjätte i dämpat guld, vrids långsamt (snabbare och jämnt när den tänker).
  Fyra inre bågar (r 146, två guld, två blå) vrids åt andra hållet. Fin skala och tunna cirklar, fyra guldnoder på
  diagonalerna med korta förbindelselinjer. Två punkter följer elektronerna.
- Ljudvågen under ringarna: 35 staplar, nyast i mitten; platt i vila och när den tänker, följer talet eller mikrofonen.
- Panelerna har avfasade ramar (holo4.js lägger dem efter panelernas verkliga plats en gång i sekunden) och rubriker i
  dämpat guld utan fyllt band. Statusen: "O.R.T.I. i vila / lyssnar / tänker / talar" och lägena Vila, Lyssnar, Tänker,
  Talar smått efter. Sekundringen syns inte i v5 (segmentringen står där); tiden står kvar på dygnsringen.
- Utvecklingsläget (`#karnadev` i adressen): knappar Riktiga/Vila/Lyssnar/Tänker/Talar/Pausa med påhittade nivåer,
  märkt "UTVECKLINGSLÄGE – simulerad aktivitet". Finns inte i det vanliga gränssnittet.

### Från första versionen (2026-12-01)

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

`python3 tools/orti-connect/mockserver.py "$PWD" 8800 &`, sedan `tools/office/karna_test.py` (29/29),
`tools/office/karna_mic_test.py` (9/9), `tools/office/test.py` (83/83), `tools/office/phone_test.py` (16/16),
`tools/office/loader_test.py` (13/13) och `tools/orti-connect/test.py` (56/56). Flödet vila → lyssnar → tänker → pratar → vila med avbrott
provades i Chrome 2026-12-01 genom reläet (låtsad ntfy), med Chromes låtsade mikrofon i mobilen och `Orti._sim` för
talet (samma bild som rösten, ljudkurvan ur texten). **Inte provat på stickan än**: bildfrekvensen med HUD-ringen och
den riktiga röstens nivå där.

## Ringtemana (2026-12-05)

Hemskärm → Utseende → **Ringar** på jobbets TV (Prefs `h4rings`): Original (standard), Arc (isblått, utan guld),
Champagne (varmt guld) och Aurora (lavendel med mintgrönt). Bara färgerna byts, via paletterna i `kontor/holo4.js`
(`PALETTE`, `setPalette`, `Holo4.rings()`): ringarnas former, tider, segment och rörelser är originalets. Barça-läget
och larmet går före ringtemat och tar tillbaka sina egna färger. Valet ligger bredvid Assistenten (`kontor/uggla.js`).
