# Arkiv: utseendena före Kontrollrum v5

Sedan 2026-12-05 (Yuri: "ha bara v5 kvar överallt, skapa ett arkiv och lägg det där") är **Kontrollrum v5** det
enda utseendet på O.R.T.I.-enheterna: hemma (`tv/`: The Frame, Freestyle-projektorn, barnens LG), jobbet (`kontor/`),
webben (`webb/`, som visar `tv/` och `kontor/`) och O.R.T.I. Connect (`phone/`). Kompisens projektor (`kompis/`) är
inte ändrad.

## Vad som togs bort

| Var | Förut | Nu |
|---|---|---|
| Hemma, Hemskärm → Utseende | Standard, Kontrollrum v4, Kontrollrum v5 | Raden borta, alltid v5 |
| Jobbet, Hemskärm → Utseende | Kontrollrum v2 (grundutseendet), v4, v5 | Raden borta, alltid v5 |
| O.R.T.I. Connect, System → TV-inställningar | Utseende: Standard, v4, v5 | Raden borta |
| Mobilen → TV (`settv look`) | standard, v2, v4, v5 | bara v5 |

`Prefs.look()` (`tv/data.js`, `kontor/data.js`) läser inte längre det sparade valet: en TV som hade v2, v4 eller
Standard sparat hamnar automatiskt på v5 vid nästa start. Bara om `holo4.js` inte går att ladda visas den gamla
startsidan som reserv (det är inget val).

Undantag (Yuri 2026-12-08): Paddan (`android/padda.js`, `CONFIG.look = 'standard'`) behåller det lätta
standardutseendet, eftersom v5 tar för lång tid att starta på plattan. Det går inte att välja på plattan heller.

## Vad som ligger här

Filerna precis som de såg ut före ändringen (commit `26cbe25` på `main`), med samma sökvägar som i repot:

- `tv/` och `kontor/`: `data.js`, `home.js`, `index.html`, `search.js` (valet av utseende och menyraden)
- `kontor/hudtheme.css`: v2:s stil på startsidan (body.hud). Den finns också kvar i `kontor/`, eftersom
  skärmsläckaren Kontrollrum och reserven använder den.
- `phone/connect.js`, `android/kontor.js`

Filerna här laddas inte av någon enhet. Själva rummet (`holo4.js`, `holo4.css`) delas av v4 och v5 och ligger kvar
där det var; v4 är samma rum utan atomen.

## Ta tillbaka ett gammalt utseende

Kopiera tillbaka de fyra filerna för gruppen (t.ex. `arkiv/utseenden-fore-v5/kontor/*.js` och `index.html` till
`kontor/`), eller se hela repot som det var med `git show 26cbe25:kontor/home.js`.
