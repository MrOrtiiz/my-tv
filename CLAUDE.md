# my-tv: regler för Claude

Yuris Free My TV-hemskärm. Läs README.md för hur repot hänger ihop.

## Tre grupper, tre mappar – ändra bara i den grupp som gäller

| Grupp | Mapp | Enheter | Egna val |
|---|---|---|---|
| Hemma | `tv/` | The Frame, Samsung Freestyle-projektorn, barnens LG | `tv/config.js`, `lg/barn.js` |
| Kompisen | `kompis/` | Kompisens projektor (HY300 Pro+, Android) | `android/kompis.js` |
| Jobbet | `kontor/` | TV:n på jobbet (RM40D + Xiaomi TV Stick 4K) | `android/kontor.js` |

- När Yuri ber om en ändring: gör den **bara** i mappen för den enhet eller grupp han nämner ("TV:n hemma",
  "projektorn", "barnens TV" → `tv/`; "kompisens projektor" → `kompis/`; "jobbet"/"kontoret" → `kontor/`).
- Ändra aldrig i de andra mapparna "för att hålla dem lika". De får skilja sig åt.
- Säger han "på alla", "överallt" eller "alla TV:ar": gör samma ändring i alla tre mapparna, och säg att du gjort det.
- Är det oklart vilken grupp han menar: fråga innan du ändrar.
- `data/` (Barça, Valencia, fria kanaler) och `phone/` delas av alla. En ändring där påverkar alla grupper: säg det
  och fråga först om den inte gäller alla.
- Inga nycklar i repot (det är publikt): TMDB-, TomTom- och IPTV-uppgifter skrivs in på TV:n.
- Koden körs på gamla TV:ar: bara ES5 i `tv/`, `kompis/`, `kontor/`, `lg/` och `android/index.html`.

## Webben (`webb/`): My TV på Macen och mobilen

- `webb/` är ett skal (PWA) som visar **samma** `tv/` (fliken Hemma), `kontor/` + `android/kontor.js` (Jobbet) och
  `iptv/` (IPTV) i en webbläsare. En ändring i `tv/` eller `kontor/` syns därför även på webben: säg det när det spelar roll.
- Det som bara gäller webben ändras i `webb/` (skalet, `shim.js`, `tv-web.js`), aldrig i TV-mapparna "för webbens skull".
  Säger Yuri "på webben"/"på Macen"/"på mobilen" om My TV: ändra i `webb/`.
- **Adressen sedan 2026-12-11: `https://orti-hem.pages.dev/`** (Cloudflare Pages, byggs från grenen `webb`, egen
  lagring). Den gamla `https://raw.githack.com/MrOrtiiz/my-tv/webb/webb/index.html` ska fortfarande fungera: `webb/flytt.js`
  flyttar inställningarna (krypterat via valvet), raderar nycklarna där och skickar sedan alltid vidare. Ta aldrig bort
  grenen `webb`. Test: `python3 tools/flytt/test.py`.
- `webb/` körs bara i moderna webbläsare (inte ES5-kravet). Strömproxyn för IPTV ligger i `proxy/strom/`. Se `docs/webb.md`.

## Kopplingsregistret (`webb/kopplingar.json`) – logga varje ny koppling

- Allt O.R.T.I. är kopplat till står i `webb/kopplingar.json` och visas på sidan Valvet och kopplingar (`webb/valvet.html`).
- **Varje gång en ny koppling byggs** (ett nytt API, en ny tjänst, ett nytt konto, en ny server, en ny nyckel): lägg till
  den i `kopplingar.json` i samma commit, med `registrerad` = dagens datum. Ändras en koppling: uppdatera posten.
  En ny nyckel som ska ligga i valvet läggs också i `webb/valv.js` (DELAT/JOBB/HEMMA) och i FIELDS/TVMAP i `webb/valvet.js`.
- Bara det som är publikt säkert: vad den gör, var, vilka valvnycklar den använder. Aldrig nycklar, lösenord, e-post
  eller kontonamn som inte redan är publika. Behöver Yuri komma ihåg en uppgift (t.ex. e-post för kontot): lägg till
  den under `uppgifter` med `"viktig": true`, så visar sidan att den saknas och han skriver in den (krypterad i valvet).
- Säg till Yuri att kopplingen är loggad.

## Två AI i samma repo (sedan 2026-12-10)

- ChatGPT har också tillgång till repot (kopplingen `gpt-github`). Dess regler står i `AGENTS.md`: egna grenar
  `gpt/…`, aldrig direkt till `main` eller `webb`.
- Hämta (`git fetch`) innan du pushar, och skriv aldrig över någon annans commit.
- Större ändringar (flera filer, något som syns på TV:arna, en ny koppling): gör dem i en egen gren `claude/…` och öppna
  en pull request mot `webb` eller `main`, så att Codex kan granska (reglerna i AGENTS.md, Code Review Rules). Små
  rättningar och text får gå direkt. Rätta det granskningen hittar; Yuri (eller Claude på hans ord) för in den.
- En `gpt/`-gren är ett förslag. För in den i `webb` eller `main` bara när Yuri ber om det, efter att ha läst diffen och
  kört testerna.
