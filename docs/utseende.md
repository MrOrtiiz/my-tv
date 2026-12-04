# O.R.T.I.: utseende, teman, skärmsläckare och intron (webben)

Från 2026-12-04, efter Yuris designpaket (`ORTI-designpaket-Claude.zip`: PROMPT-TILL-CLAUDE.txt och fem mockuper).
Gäller **webben** (`webb/mobil.html`, iPhone/iPad/dator, och TV-vyns skal `webb/index.html`). TV:arna (`tv/`, `kontor/`)
och `phone/` är inte ändrade, se "Kvar" nedan.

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

## Kvar

- **TV:arna (`tv/`, `kontor/`)**: inte omgjorda. HUD:en har ~300 hårdkodade färger i ES5-CSS och canvas för Tizen/webOS/
  Android-WebView utan säkra CSS-variabler. Vägen: `Holo4.setPalette` får temapaletter från `data/orti-teman.js` och en
  genererad stil per tema ersätter rutornas färger; inställningen under Inställningar → Hemskärm. Kräver prov på
  TV:arna.
- **O.R.T.I. Connect (`phone/`)**: inbyggd i webben får den temats mörka färger (egna variabler, `phone/` orörd). Ljust
  läge och teman i den fristående appen/iOS-skalet kräver ändringar i `phone/` (delad av alla).
- **iOS-appen**: skalet laddar `phone/`; inget eget att ändra.
