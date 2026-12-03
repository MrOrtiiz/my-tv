# O.R.T.I.-introt (supernovan → ORTI)

Yuris video `orti-intro.mp4` (4,40 s, 3840 × 2160, 30 fps, utan ljud) spelas en gång när appen startar, i ett eget
lager ovanpå appen. Lagt in 2026-12-03 i **tv/** (hemma), **kontor/** (jobbet) och **phone/** (O.R.T.I. Connect: webb,
PWA, Mac-läget och iPhone-appen som laddar phone/).

| Fil | Vad |
|---|---|
| `tv/intro.js`, `kontor/intro.js`, `phone/intro.js` | lagret (samma fil i alla tre, ES5, inga beroenden) |
| `tv/intro/orti-intro.mp4` m.fl. | videon, oförändrad, en kopia per mapp (de inbyggda kopiorna i APK och LG-paketet får den också) |
| `tv/index.html`, `kontor/index.html`, `phone/app.html` | en rad: `<script src="intro.js">` först i `<body>` |

Startsidorna är inte ändrade. Lagret läser ingenting från dem, så ändringar i startsidorna kräver inga ändringar här.

## Så fungerar det

- Startsidan laddas och startar som vanligt bakom lagret (även Kontrollrummets egen startsekvens, som hinner bli klar
  under videon). Efter videon syns den riktiga, aktuella startsidan.
- Hela 16:9-bilden visas proportionellt (`object-fit: contain`), resten fylls med #02060D; på iPhone inom den säkra
  ytan. Ingen text, logga, laddningsindikator eller spelarkontroll ovanpå. `autoplay muted playsinline`, ingen loop.
- Slutet kommer från videons `ended`. Sista bilden står kvar medan lagret tonas bort på 200 ms, sedan tas lagret, stilen,
  videon och alla lyssnare bort.
- En gång per sidladdning. Omritning, intern navigering och återkomst till fliken startar inte om det. En ny
  fullständig laddning räknas som ny appstart (även knappen Starta om, och iPhone-appens omladdning efter 1 h i
  bakgrunden).

**Hoppas över:** reducerad rörelse, sidan dold vid start, sidan inbäddad i en annan egen sida (flikarna och Connect i My
TV på webben: ramen runt äger appstarten), ingen mp4-uppspelning.
**Avbryts direkt (appen tar över):** blockerad autoplay, fel i videon, appen läggs i bakgrunden, en knapp på
fjärrkontrollen/tangentbordet eller ett tryck (den knappen går inte vidare till appen). Vakt: inte igång efter 6 s,
stilla i 3 s eller över 20 s totalt. Vakten avslutar aldrig en normal uppspelning.

## Prova

- `window.OrtiIntro` visar `state` (`loading`, `playing`, `closing`, `done`, `skipped`) och `reason` (`ended`, `skip`,
  `blocked`, `error`, `slow`, `stall`, `hidden`, `framed`, `reduced-motion` …). `OrtiIntro.skip()` hoppar över.
- Webben: öppna `tv/index.html`, `kontor/index.html` eller `phone/index.html?local=1` direkt från grenen på
  raw.githack.com.
- TV:arna och iPhone: ingen ny installation; de hämtar koden från main vid nästa start.
