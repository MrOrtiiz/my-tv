# my-tv

Free My TV-hemskärmen i en egen version (Uppsala, svenska, väderbakgrund), för Yuris TV:ar och kompisens projektor.

Tre grupper, var och en med sin egen mapp. En ändring görs bara i den grupp den gäller; ska något in på alla TV:ar
säger Yuri det, och då görs det i alla tre mapparna (se CLAUDE.md).

| Grupp | Mapp | Enheter |
|---|---|---|
| Hemma | `tv/` | The Frame, Samsung Freestyle-projektorn, barnens LG och Paddan (plattan) |
| Kompisen | `kompis/` | Kompisens projektor (HY300 Pro+) |
| Jobbet | `kontor/` | TV:n på jobbet (Samsung RM40D med Xiaomi TV Stick 4K) |
| Webben | `webb/` | My TV i webbläsaren på Macen och mobilen (visar `tv/`, `kontor/` och `iptv/`) |

- `tv/` är det TV:arna hemma läser vid varje start: appen hämtar den senaste versionen härifrån via jsDelivr. En ändring
  som pushas hit syns nästa gång Free My TV startar, utan någon ny installation.
- `lg/` är barnens LG (webOS): laddaren som hämtar `tv/` på samma sätt, barn-TV:ns egna standardval (`barn.js`),
  förlängningen av Developer Mode (`devmode.js`) och `build.py`, som bygger `FreeMyTV-LG.ipk`.
- `kompis/` och `kontor/` läses av Android-appen i `android/` (WebView), en app per TV: `PROFILE=kompis` bygger
  `FreeMyTV-projektor.apk` (releasen [projektor](https://github.com/MrOrtiiz/my-tv/releases/tag/projektor)) och
  `PROFILE=kontor` bygger `FreeMyTV-kontor.apk` (releasen [kontor](https://github.com/MrOrtiiz/my-tv/releases/tag/kontor)).
  TV:ns egna val ligger i `android/kompis.js` och `android/kontor.js`. GitHub Actions (`android.yml`) bygger båda när
  något i `android/` ändras; ändringar i `kompis/` och `kontor/` behöver ingen ny APK.
  Kompisens projektor läser `kompis/` först när den har fått APK 1.4.0 eller senare (äldre läser `tv/`).
- **Paddan** (Abilia-plattan hemma, Android 10) hör till Hemma och läser `tv/` genom Android-appen (`PROFILE=padda`
  bygger `FreeMyTV-padda.apk`, releasen [padda](https://github.com/MrOrtiiz/my-tv/releases/tag/padda)). Plattans egna val
  ligger i `android/padda.js`: den är hemskärm, styr hela huset med **O.R.T.I. Hem** (`tv/hemstyr.js`, Home Assistant,
  laddas bara på Paddan) och hanterar pekskärmen. Se [docs/hemma.md](docs/hemma.md).
- `phone/` är mobilen: **O.R.T.I. Connect** (`index.html` + `connect.js`/`connect.css`), en app för alla TV:ar med flikarna
  Kontroll, Sök, O.R.T.I., Sparat och System och en gemensam TV-väljare. `fjarr.html` skickar vidare dit (gamla QR-koder).
  Se `docs/orti-connect.md`. `dance.html` är dansspelets mobilsida.
- `webb/` är **My TV på webben**: en webbapp (PWA) för Macen och mobilen med flikarna Hemma (`tv/`), Jobbet (`kontor/`)
  och IPTV (`iptv/`), samma kod som TV:arna läser. Adress: https://raw.githack.com/MrOrtiiz/my-tv/main/webb/index.html.
  IPTV går via strömproxyn `proxy/strom/`. Se [docs/webb.md](docs/webb.md).
- `source/web/` är källkoden för de filerna (från [simbasjungles/free-my-tv](https://github.com/simbasjungles/free-my-tv), MIT).

- O.R.T.I. (`kontor/orti.js`, bara jobbet): rösten i kontrollrummet. Läser upp korta meddelanden (hälsning, trafiken
  hem, Barça, väder, status) och svarar på frågor från mobilen (fliken O.R.T.I. i O.R.T.I. Connect, `phone/index.html`). Rösten kräver
  jobbappen 1.5.0 (`android/OrtiVoice.java`: Androids talsyntes eller Azure-rösten Mattias med nyckel från mobilen).
  Hemma pratar O.R.T.I. på **The Frame** (`tv/orti.js`, kopia av jobbets, sedan 2026-12-09) med Fish Audio-rösten:
  hälsning, väder, Barça, kalendern som syns i rutan och påminnelse före det som står där, frågor från mobilen. Inget
  från jobbet (trafik, Office, ankomst). Av som standard på projektorn, barnens LG och Paddan. Se [docs/hemma.md](docs/hemma.md).

- Kalenderrutan (`kontor/kalender.js`, bara jobbet): jobbets Outlook-kalender (speglad via sin ICS-länk) och dina
  Google-kalendrar. Kalendrarna
  hämtas från ditt eget Apps Script (`kontor/kalender-script.gs`, instruktionen står överst i filen); länken skrivs in på
  TV:n (Inställningar → Hemskärm → Kalenderlänk), och varje kalender har en egen knapp där.

- Rutor (`rutor.js` i `kontor/` och `tv/`): Inställningar → Hemskärm → Rutor, som Favoritappar. Kalendern, trafiken,
  Barça-rutan och vädret kan stå på Auto, i vänstra eller högra spalten och byta ordning; en flyttad ruta går runt det
  som redan står i spalten, och kalendern visar färre möten när luckan är liten.

- O.R.T.I. Office v5 (`kontor/office.js` med flera, bara jobbet): arbetslägen efter schemat (Morning Briefing, Command
  Mode, Lunch Mode, Deep Focus, End of Day), agenda, Mission Control (arbetsuppgifter), systemövervakning,
  produktivitet, röstsammanfattningar och integritetsläge. Styrs från mobilen (O.R.T.I. Connect → O.R.T.I. → Office
  Control). Se [docs/orti-office.md](docs/orti-office.md). Säkerhetskopia och återställning (jobbappen 1.9.0: kodkanal
  och automatisk återgång till senast fungerande version): [docs/aterstallning.md](docs/aterstallning.md).

- O.R.T.I.:s visuella identitet (atomen som emblem, paletten isblått, stålblått, champagneguld och midnatt) gäller alla
  O.R.T.I.-delar och appikonerna: [docs/identitet.md](docs/identitet.md).

- Jobbet, Kontrollrum v5: atomen i mitten är levande med O.R.T.I.:s riktiga tillstånd (vila, lyssnar på mobilens
  mikrofon, tänker medan Claude svarar, pratar med röstens nivå), med segmenterad HUD-ring och statuslampor:
  [docs/karna.md](docs/karna.md).

- Jobbet, Kontrollrum v5: ugglan 8F Observatören, O.R.T.I.:s personliga uttryck, nere till höger när något händer, med
  sju lägen ur riktiga händelser (redo, lyssnar, tänker, pratar, musik med equalizern i ögonen, fel, klart). Egen
  komponent i shared/, atomen orörd: [docs/uggla.md](docs/uggla.md). Förhandsvisning: `webb/uggla.html`.

- Webben och TV:arna hemma: 22 teman i ljust och mörkt läge (webben: Mer → Utseende; TV:n: Hemskärm → Färgtema, i
  Kontrollrum v4/v5), skärmsläckare och valbara intron (originalanimationerna orörda): [docs/utseende.md](docs/utseende.md).

- O.R.T.I.-introt (supernovan → ORTI, 4,40 s) när appen startar, i `tv/`, `kontor/` och `phone/`: ett eget lager
  ovanpå startsidan, som inte ändras: [docs/intro.md](docs/intro.md).

- Hemma: skärmsläckarna **O.R.T.I. – Kärnan** (atomen) och **O.R.T.I. – Command Center** (huset, med Home Assistant):
  [docs/hemma.md](docs/hemma.md).

Inga nycklar finns här: TMDB-nyckeln, TomTom-nyckeln (trafikrutan på jobbet) och kalenderlänken skrivs in på TV:n och stannar där.
