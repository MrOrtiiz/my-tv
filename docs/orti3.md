# ORTI 3.0: roadmap och projektstatus i hjärnan

ORTI 3.0 är den nya roadmapen (sedan 2026-12-12). Den äldre O.R.T.I. 2.0-roadmapen (`webb/roadmap-data.js`,
`webb/roadmap.html`, avstämd 2026-12-10) finns kvar oförändrad som historik.

## Filer

| Fil | Vad |
|---|---|
| `webb/orti3-status.json` | **Den enda statuskällan.** Etapper, uppgifter, beslut, hinder, nästa steg, verifiering. |
| `webb/neural/orti3.js` | Statuslogiken utan DOM: kontroll av källan, beräkning, kort svar, tolkning av statusfrågor. Körs både i webbläsaren (`NU.orti3`) och i node. |
| `webb/neural/orti3-vy.js` | Ingången (knappen ORTI 3.0, rutan i vänsterpanelen), statuspanelen och kopplingen till solsystemen. Ritar bara. |
| `webb/neural-universe-test.html`, `webb/neural/granssnitt.js` | Små krokar: knappen, panelen, sökfältet, komponentpanelerna. |
| `tools/orti3/status.mjs` | Samma korta svar på kommandoraden, eller beräknat läge som JSON (`--json`). |
| `tools/orti3/test.mjs`, `tools/orti3/test_vy.py` | Tester av källan och logiken (node) och av vyn i webbläsaren (Playwright). |

## Källans fält (`schema: orti3-status/1`)

- `roadmap`: `namn`, `version`, `revision` (heltal, höjs vid varje ändring), `ersatter`.
- `uppdaterad` (ISO-tid för senaste ändring), `verifierad` (`tid`, `av`, `underlag[]`), `maxAlderDagar` (sedan visas
  statusen som för gammal).
- `publik`: vad som får stå här. Repot är publikt; Nexus är privat.
- `metod`: hur framsteg, återstående tid och kalendertid räknas (visas i panelen under Källa och metod).
- `etapper[]`: `id` (stabilt, `O3-E1`…), `nr`, `namn`, `mal`, `kriterier[]` (klart när), `kriterierKalla`,
  `markning`, `slutdatum` (`datum` eller null, `grund`, ev. `aldreDatum`), `osakerhet` (lag/medel/hog), `omrade`.
- `uppgifter[]`: `id` (stabilt, `O3-101`…), `etapp`, `nexus` (Nexus-ID eller null), `namn`, `ansvarig`, `granskare`,
  `status` (`planerad`, `pagar`, `blockerad`, `granskning` = inväntar granskning, `klar` = verifierat klar),
  `steg` (`implementerad`, `granskad`, `testad`, `driftsatt`, var för sig), `beroenden[]`, `insats` och `kvar`
  (`{min, max}` timmar), `osakerhet`, `omrade` (hjärnans solsystem), `komponenter[]` (hjärnans ID:n), `text`,
  `blockerare`, `verifiering` (`tid`, `av`, `underlag`), `markning`, ev. `villkorad` och `aldreDatum`.
- `markning`: `verifierat` (stämt mot källan), `forslag` (inte beslutat), `aldre-plan` (från 2.0-roadmapen, inte
  avstämd), `osaker`.
- `beslut[]` (frågor till Yuri), `hinder[]`, `nastaSteg[]`.

Regler som kontrollen (`validate`) håller: unika ID:n, kända etapper och beroenden, inga cykler, `klar` kräver
`kvar = 0`, implementerad och en verifiering med underlag, `blockerad` kräver blockerare, och inget som liknar e-post,
nycklar eller länkar till privata källor (Nexus-repot, Drive).

## Metod

- **Framsteg** = verifierat klart arbete / hela arbetet, i uppskattade timmar. Bara `klar` räknas. Intervall:
  klar insats (min) / total insats (max) till klar insats (max) / total insats (min), avrundat utåt till 5 %.
  Ingen exakt procent visas. Villkorade uppgifter räknas inte.
- **Kvar** = summan av `kvar` för allt som inte är klart och inte villkorat. Varje uppgift hör till en etapp och
  räknas en gång. Timmarna är arbetstid, inte kalendertid.
- **Slutdatum** visas bara om ett datum finns i en plan att peka på. Annars står det att underlaget saknas.
- **Ålder**: äldre än `maxAlderDagar` sedan `verifierad.tid` → panelen och svaret säger att statusen är för gammal.
  Saknas filen, går den inte att hämta eller är den ogiltig visas det, aldrig gissad status.

## Öppna statusen (gränssnitt)

| Sätt | Exempel |
|---|---|
| Direktlänk | `neural-universe-test.html?orti3` (översikten, hoppar över ugglan) |
| Etapp | `?orti3=O3-E1` |
| Uppgift (visar berörd del av hjärnan) | `?orti3=O3-203` |
| Med fråga (visar det korta svaret) | `?orti3&fraga=Var%20är%20vi` |
| Utan omladdning | `location.hash = '#orti3=O3-203'` eller `#orti3&fraga=Hur%20mycket%20är%20kvar` |
| Skript på sidan | `NU.orti3.open({fokus: 'O3-203', fraga: 'Var är vi?'})` |
| Meddelande (samma ursprung) | `win.postMessage({typ: 'orti3', fokus: 'O3-E2'}, origin)` |
| Sökfältet | ”Status på ORTI 3.0”, ”Var är vi?”, ”Hur mycket är kvar?”, ”Vad återstår att göra?” → Enter |
| Knappar | ORTI 3.0 i toppraden, Visa projektstatus i vänsterpanelen, ORTI 3.0-raderna i solsystemens och komponenternas paneler |

Knappen som förut hette Status heter nu **Demo**: den visar bara demonstrationstillstånden, inte projektstatus.

## Vad som fungerar (2026-12-12)

- Fungerar och är testat: knappen, vänsterrutan, sökfältet/frågorna, direktlänken, hash, `postMessage`,
  skript-API:t, saknad/trasig/gammal källa, mobil (iPhone-bredd).
- **Inte inkopplat:** röst (Hej ORTI går till Home Assistants Assist, som svarar med Claude men inte känner till
  statuskällan eller hjärnan) och ChatGPT. Inget av dem kan i dag öppna vyn.

### Det som behöver anslutas

1. **Röst via Home Assistant:** en avsikt (intent) för de fyra fraserna i HA som läser
   `orti3-status.json` (eller får texten från `node tools/orti3/status.mjs`) och svarar, och som skickar
   `#orti3&fraga=…` till skärmen som visar hjärnan (via reläet eller `postMessage` från My TV-skalet).
   Kräver en giltig HA-nyckel och Yuris godkännande; Nexus regel 3 håller HA utanför Nexus.
2. **ChatGPT:** läser källan från GitHub (publik, ingen inloggning):
   `https://raw.githubusercontent.com/MrOrtiiz/my-tv/<gren>/webb/orti3-status.json` och ger länken
   `…/neural-universe-test.html?orti3&fraga=…` som svar. Att öppna vyn av sig själv kräver en skärm som tar emot
   kommandon (reläet), vilket inte finns för hjärnan än.

## Karta: visuell roadmap och processkarta (2026-12-18)

`webb/neural/orti3-karta.js` lägger en helskärmsvy över hjärnan med två lägen:

- **Roadmap**: tre etapper som kolumner med alla uppgifter som kort (status, ansvarig, timmar kvar), en tidslinje med
  "Vi är här" och klara steg ihopfällda. Pekaren över ett kort (eller långt tryck på iPhone) markerar vad det väntar på
  och vad som väntar på det. Ett tryck öppnar uppgiften i hjärnan. Allt räknas från statuskällan, inga egna siffror.
- **Processen**: hur en uppgift går från idé till klar enligt Nexus regler (egen gren, förfrågan, oberoende granskning
  i högst tre rundor, Yuri godkänner och för in, statusen uppdateras) och grindarna som alltid gäller. Ritas som
  simbanor på Mac/iPad och som lodrät lista på iPhone. Stegen står i `STEPS` i filen; ändra dem när reglerna ändras.

Öppnas med `?orti3=karta`, `?orti3=process` (även efter `#`), knappen Karta i statuspanelen, knapparna Roadmap/Processen
i vänsterpanelen, sökorden "karta"/"process" och `NU.orti3.karta('roadmap' | 'process')`. Tester: avsnitt 11 i
`tools/orti3/test_vy.py`.

## Uppdatera statusen

Ingen 3D-kod behöver ändras.
1. Ändra `webb/orti3-status.json` i en egen gren (`claude/…` eller `gpt/…`), höj `roadmap.revision`, sätt
   `uppdaterad`, och `verifierad` (tid, av, underlag) när läget faktiskt är kontrollerat.
2. Sätt `klar` bara när acceptanskriteriet är uppfyllt och underlaget anges. En commit eller PR räcker inte.
3. Kör `node tools/orti3/test.mjs` och `node tools/orti3/status.mjs`. Öppna en PR; Codex granskar, Yuri (eller Claude
   på hans ord) för in den.
4. Krockar: utgå alltid från senaste versionen. Har någon annan höjt `revision` sedan du började: hämta, gör om din
   ändring ovanpå och höj igen. Två PR:er som båda ändrar filen förs in en i taget.

Nexus är privat och har ingen teknisk koppling hit. Överföringen är manuell och envägs: Nexus → begränsad statusbild
här (ID, namn, status, ansvarig, beslut). Inga länkar till Nexus, inga konton, nycklar, loggar eller fynd i detalj.
Nexus egna agenter ändrar inte my-tv (Nexus regel 3: O.R.T.I. Current är utanför Nexus).
