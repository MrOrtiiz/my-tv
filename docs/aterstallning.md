# Jobbets TV: säkerhetskopia och återställning

Gäller Free My TV Kontor (jobbets TV, Xiaomi-stickan) från appversion **1.9.0**. Äldre appar läser alltid `main`.

## Vad som finns

| Gren | Vad | Används när |
|---|---|---|
| `main` | den vanliga versionen | alltid, om inget annat är valt |
| `orti-office` | O.R.T.I. Office v5 under utveckling | Kodversion = Test, för att prova på stickan innan något publiceras |
| `kontor-saker` | senaste fungerande version före O.R.T.I. Office v5: `main` 2026-11-30 med Spotify-rutan (e52e160), plus raden Kodversion så att det går att byta tillbaka | om något i v5 skulle bli fel |

`kontor-saker` ändras inte. (Taggar går inte att skapa från Claudes miljö, därför en gren.)

## Automatiskt: senast fungerande version

Laddaren (`android/index.html`) skriver upp varje start. En version räknas som fungerande när klockan och
inställningarna har funnits i 30 sekunder; den sparas då som senast fungerande (`fmtv.good`). Startar samma version
tre gånger i rad utan att bli klar, räknas den som trasig och appen öppnar den senast fungerande i stället, med en gul
märkning nere till vänster: **SÄKER VERSION … · den nyaste startade inte**. När en nyare commit kommer provas den av
sig själv.

## Manuellt på TV:n

Inställningar → Hemskärm → **Kodversion**: Vanlig · Test (orti-office) · Sparad före v5. Appen startar om efter 4 s.
Allt annat än Vanlig visas med en gul märkning nere till vänster, så att det syns vilken version som körs.

## Manuellt med adb (om startsidan inte går att använda)

```
./platform-tools/adb -s IP:PORT shell am start -n io.freemytv.kontor/io.freemytv.projektor.MainActivity --es ref kontor-saker
```

`--es ref main` går tillbaka till det vanliga, `--es ref orti-office` till testgrenen. Använd inte `am start -S` eller
`am force-stop`: det stänger av Hem-knappens tjänst (HomeKeyService).

## I repot (om main själv behöver tillbaka)

Den gamla koden finns kvar i grenen `kontor-saker`. För att ställa tillbaka bara mappen `kontor/` i `main`:

```
git checkout kontor-saker -- kontor/ android/kontor.js
git commit -m "Jobbet: tillbaka till versionen före O.R.T.I. Office v5"
```

## Installera appen 1.9.0 (en gång)

Som vanligt, med `install -r` så att inställningarna finns kvar (avinstallera aldrig: appen har Androids
säkerhetskopiering avstängd, så allt som sparats på stickan försvinner då):

```
curl -LO https://github.com/MrOrtiiz/my-tv/releases/download/kontor/FreeMyTV-kontor.apk
./platform-tools/adb -s IP:PORT install -r FreeMyTV-kontor.apk
./platform-tools/adb -s IP:PORT shell settings get secure enabled_accessibility_services
```

Den sista raden ska visa `io.freemytv.kontor/io.freemytv.projektor.HomeKeyService`.
