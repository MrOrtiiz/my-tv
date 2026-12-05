# O.R.T.I.: utseende, teman, skärmsläckare och intron (webben)

Från 2026-12-04, efter Yuris designpaket (`ORTI-designpaket-Claude.zip`: PROMPT-TILL-CLAUDE.txt och fem mockuper).
Gäller **webben** (`webb/mobil.html`, iPhone/iPad/dator, och TV-vyns skal `webb/index.html`) och sedan 2026-12-05 även
TV:arna hemma (`tv/`, se nedan). Jobbets TV (`kontor/`) och `phone/` är inte omgjorda, se "Kvar".

## Filer

| Fil | Vad |
|---|---|
| `data/orti-teman.js` | Den gemensamma källan: 22 teman + Kontrollrum, var och en med en mörk och en ljus palett (bakgrund, yta, text, dämpad, linje, accent, text på accent), hörnradie, typsnitt, statusfärger och referenser till originalanimationernas tider. ES5, så att TV-mapparna kan läsa samma fil. |
| `webb/utseende.js` | Temamotorn: CSS-variabler (`--t-*`, scenens `--s-*`) på `<html>`, ljust/mörkt/följ enheten, rörelse, sparar i `webb.utseende`, synk via valvet (`Valv.post('utseende')`). |
| `webb/tema.css` | Designlagret för de nya temana (`html[data-design=ny]`) och varje temas egna uttryck från mockuperna. Kontrollrum behåller mobil.css. |
| `webb/utseende-vy.js` | Mer → Utseende (mobilvyn) och knappen Utseende i TV-vyns list. |
| `webb/vila.js`, `webb/vila.css` | Skärmsläckarna och de tre extra introna, portade från mockupen. |

## Var du väljer

- **Mobilvyn:** Mer → Utseende → Tema och färgläge (tema, Ljust/Mörkt/Följ enheten, Rörelse, Skärmsläckare, Intro, Dina enheter).
- **TV-vyn på datorn:** den halvfyllda cirkeln i listen uppe till höger.
- "Samma utseende på alla enheter" (på som standard) lägger tema, färgläge, rörelse och intro i valvet när du är inloggad
  där. Av = undantag för just den enheten. Skärmsläckaren är alltid per enhet.

## Navigering (mobilvyn)

Flikraden: Hem, Garage, Jobbet, Nöje, Mer. Överst i hela appen: Sök, O.R.T.I. (öppnar Connect på fliken O.R.T.I.), TV-vyn
och Connect. På dator i liggande läge (≥ 1100 punkter) blir flikraden en sidonavigering till vänster.
Nöje (IPTV-appen) är en mörk mediayta även i ljust läge, i temats mörka palett.

## Originalanimationerna (bevarade)

| Animation | Var | Vad temat gör |
|---|---|---|
| Introvideon supernovan → ORTI, 4,40 s | `webb/intro.js` + `phone/intro/orti-intro.mp4` | Inget. Standardvalet. Inställningen avgör bara om/när den visas. |
| HUD-urtavlan med atomen (30 bilder/s) | `webb/mobil-hud.js` | Bara färgerna (`MobilHud.setPalette`) och ytan runt (en mörk scen). Kontrollrum = originalpaletten. Storleken följer kolumnen via originalets egen skala (`k = S / 390`). |
| Kärnan v5, Kontrollrummets ringar, TV:ns skärmsläckare | `kontor/`, `tv/` | Orörda. |

Rörelse → Minskad/Pausad använder urtavlans befintliga stilla läge (samma som enhetens "minska rörelse"). Rörelse →
**Full** (2026-12-04, Yuris iPhone har Minska rörelse på): introt, skärmsläckaren och urtavlan rör sig ändå i O.R.T.I.
På telefoner finns **Håll skärmen tänd** (Screen Wake Lock) så att skärmsläckaren hinner starta före iOS Autolås.

**Kontroll 2026-12-04** (Chrome, låtsad klocka): urtavlans statiska lager är pixelidentiskt med grenen före
ändringen i temat Kontrollrum; de rörliga lagren och atomens rotation har samma hastighet (25,6° per 5 s i båda),
skillnaden är bara bildfasen vid start (< 0,4 % av punkterna, ≤ 0,3°). Övriga teman: samma kod och geometri, andra färger.

## Barça-läget på matchdag och TV:ns skärmsläckare (2026-12-04)

Yuri: "på The Frame och hemma har jag massa Barça-animationer och tema när Barça har matchdag, ha även med det".
- **Barça-läge på matchdag** (Mer → Utseende → Matchdag, på som standard, följer med valvet): samma dag som The Frame
  byter till Barça (mobil.js `matchToday`) får hela appen Barças färger i alla teman (`OrtiTeman.matchdag`: TV:ns blå,
  guld och gräddvitt på nattblått; ljust läge = temat FC Barcelonas ljusa), tröjans ränder i listen och scenen, och
  urtavlan sina Barça-färger som förut. Kontrollrum gör som förut (body.barca i mobil.css).
- **TV:ns egna skärmsläckare** på webben: O.R.T.I. – Kärnan och O.R.T.I. – Barça. vila.js laddar TV:ns Hemma-app
  (`ram.html?flik=hemma`) i en ram på 1920 × 1080, skalad till skärmen, och anropar `OrtiSaver.show('orti'|'barca')`.
  All grafik och rörelse är TV:ns kod (3D-kärnan, stadion, liveställning, mål och konfetti). O.R.T.I. – Kärnan är
  standardvalet. På matchdag startar O.R.T.I. – Barça, som på The Frame. Utan WebGL: Levande kärna i stället.

## Från mockuperna (nya val, ersätter inget)

- **Skärmsläckare:** Levande kärna (70 × 14 punkter på en torus), Lugn horisont, Matchkväll (Barcelona, riktig nästa match
  från Hem, annars "Ingen match inplanerad just nu"), Instrument. Exakt mockupens rörelser och tider; skalade
  proportionellt till helskärm (låda 1000 × 562,5 eller 300 × 520 på stående skärm). Startar efter 1–30 min inaktivitet,
  inte över video/ljud som spelar, Connect, spelaren, ett intro eller en dold sida. På Hemma-fliken i TV-vyn väntar den
  (tv/ har sina egna). Första trycket/tangenten väcker bara. Av som standard på telefoner. Visar ingen privat information.
- **Intron:** Kärnan vaknar (2,6 s), Glas och ljus (1,8 s), Full fart (2 s), mockupens WAAPI-nyckelbilder oförändrade,
  sedan 350 ms in till den riktiga appen. Visas: vid varje start, bara första gången eller aldrig. Hoppa över med knappen,
  ett tryck eller en tangent. Aldrig vid flikbyten eller återkomst.
- **Rörelser i gränssnittet:** glidande flikmarkering 380 ms, tryck 220 ms (.975/.94), färgbyte 360/300 ms.

## TV:arna hemma (`tv/`: The Frame, projektorn, barnens LG), sedan 2026-12-05

Yuri: "uppdatera the frame med det nya utseendet och teman som finns på ORTI WEBB". Valt per TV (inte via valvet), på
TV:n under **Hemskärm** eller i **O.R.T.I. Connect → System → TV-inställningar**. Utan val ser allt ut som förut.

| Del | Filer | Vad |
|---|---|---|
| Färgtema + Färgtemats läge | `tv/tema.js`, `tv/tema-mall.js` (genererad), `tools/tema/bygg.py` | De 22 temana + Kontrollrum i Kontrollrum v4/v5. Läge: Mörkt (standard), Ljust, Temats eget eller Följ dygnet. |
| Skärmsläckare | `tv/vila.js`, `tv/vila.css` | Levande kärna, Lugn horisont, Matchkväll, Instrument (webbens/mockupens), bredvid de tidigare. |
| Intro + Visa introt | `tv/intro.js` | Originalet (videon, standard), Kärnan vaknar, Glas och ljus, Full fart; varje start / bara första gången / aldrig. Hemskärm → Visa introt nu. |

**Hur temat färgar kontrollrummet.** Rummet är byggt på temat Kontrollrums skala (bakgrund #02060D → yta #0C2033 →
linje #2A4A5E → dämpad #8FB0C0 → text #C4E4F2 → vitt, och guldet #D9A441). `tema.js` lägger varje färg i rummet på den
skalan efter ljushet och ger den samma plats på valt temas skala; guldtonerna blir temats accent; röda statusfärger
(DIREKT) står kvar; genomskinligheten behålls. Det gäller holo4.css:s och Apple-stilens (`shared/apple-tv.css`) färgregler (mallen, med `body.tema-on` för högre
vikt) och holo4.js:s ringar och texter (`tc()`, `Holo4.retema`). Ljust läge vänder skalan; atomen står kvar på en mörk
scen (som på webben). Bara en stil för valt tema läggs in (~14 kB). Barça-läget på matchdag går före temat
(`OrtiTemaTV.paus`). Ändras `data/orti-teman.js`, `tv/holo4.css` eller `shared/apple-tv.css`: kör `python3 tools/tema/bygg.py`
(`tools/tema/test.py` kontrollerar det).

**Skärmsläckarna och introna på TV:n** är webbens: samma markup, nyckelbilder och tider; lådan 1000 × 562,5 skalad 1,92
gånger. ES5 och utan CSS-variabler/color-mix (färgerna räknas ut i JS); introna använder Web Animations och faller
tillbaka på videon om TV:n saknar det. Färgerna: valt temas mörka palett (mockupens egna för tolv av temana), sparad i
`fmtv.temaPal` så att introt kan läsa den före allt annat.

**Connect 1.6.8:** Färgtema (TV:ns lista, `opts.tema`), Färgtemats läge, Intro, Visa introt och de nya skärmsläckarna under
TV-inställningar. Raderna syns bara för TV:ar som har dem (`need`), så jobbets TV och kompisens projektor är oförändrade.

Test: `python3 tools/tema/test.py` (30 kontroller: standard orört, teman i båda lägena, byte utan omstart, matchdag,
skärmsläckarna, introna, inga fel) och `tools/orti-connect/test.py`.

## Kvar

- **Jobbets TV (`kontor/`)**: inga teman än (bara `tv/` hemma är gjort).
- **O.R.T.I. Connect (`phone/`)**: inbyggd i webben får den temats mörka färger (egna variabler, `phone/` orörd). Ljust
  läge och teman i den fristående appen/iOS-skalet kräver ändringar i `phone/` (delad av alla).
- **iOS-appen**: skalet laddar `phone/`; inget eget att ändra.
- **Prov på riktiga TV:ar**: testat i Chrome (1920 × 1080); inte på The Frame, projektorn eller LG än.
