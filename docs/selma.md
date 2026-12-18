# SELMA: andra agenten och SELMA-temat (2026-12-15)

SELMA = **S**amordning, **E**ffektivisering, **L**ogistik, **M**aterialflöden och **A**nalys. En lugn, kunnig kollega
för verksamhetsstöd, logistik, materialflöden, analys och administration. O.R.T.I. finns kvar som förut och är standard.

## Agenten

| Del | Fil | Vad |
|---|---|---|
| Listan | `data/orti-agenter.js` | O.R.T.I. och SELMA: namn, fulla namn, roll, bilder, accentfärger. Valet sparas per enhet i `localStorage 'orti.agent'` (rått, samma för webben och Connect i samma webbläsare). |
| Svaren | `kontor/orti.js`, `kontor/koppla.js` | Jobbets TV svarar. `{t:'orti', q, agent:'selma'}` ger SELMA:s systemtext, eget samtal (fem minuter), alltid svenska, Azure-rösten Sofie (eller Androids röst lite ljusare), aldrig Fish-rösten (den är O.R.T.I.:s). Svaret kommer tillbaka med `agent`. Utan Claude-nyckel: reglerna (tid, väder, trafik, kalender) på svenska. |
| Samtalet | `phone/connect.js`, `phone/app.html`, `phone/connect.css` | Fliken O.R.T.I. i Connect har agentväljaren. Mikrofonknappen, kärnans namn, loggen och fliken visar vem som svarar. Svarar en äldre TV som O.R.T.I. säger Connect det. |
| Webben | `webb/agent.js` | Knappen överst (mobilvyn `#t-orti`, TV-vyn `#b-agent`) och statusraden visar agenten; Mer → Agent och Utseende → Agent har väljaren; Jobbet kan få knappen SELMA (Ordna knappar). |

SELMA har inga egna kopplingar. Hon ser inga lager-, order-, ekonomi- eller affärssystem och säger det; hon resonerar
med det man berättar och det TV:n redan vet (samma underlag som O.R.T.I.). Ingen ny koppling, inga nya nycklar.

Hej ORTI (Home Assistant, `webb/hejorti.js`) är fortfarande O.R.T.I.

## Temat

- `data/orti-teman.js`: temat `selma` (serie 3, Agenter), bara mörkt läge (`endastMorkt`), bara webben (`baraWebb`:
  `tools/tema/bygg.py` kopierar det inte till TV:arna hemma), andra accenten guld (`accent2` → `--t-accent2`) och
  rubrikerna i ljust guld (`rubrik` → `--t-head`). Väljs under Utseende → Tema → Agenter, sparas och synkas som alla teman.
- `webb/tema.css` (SELMA): stilla stjärnhimmel och smaragdljus i CSS, HUD-hörn i guld på panelerna, guld i rubrikerna.
  Kontrast (WCAG): text 16:1, dämpad text 9:1, smaragd 8:1, guld 10:1 mot panelerna.
- TV-vyns flikar Hemma och Jobbet är TV:arnas egen kod och behåller TV:ns tema.

## Bilderna (lokala, ingen extern adress)

`webb/selma/`: `selma-ikon-{96,192,512}.webp` (emblemet utan text), `selma-emblem.webp` (med runskriften),
`selma-ordbild.webp` (runskriften S.E.L.M.A, bara i väljaren), `selma-reveal.mp4` (Yuris animation, de första 6,6 s,
480 px, H.264 utan ljudspår, 93 kB, så att musik som spelar inte stoppas). Originalen ligger i projektfilerna
(`selma/`). Revealen visas en gång när SELMA väljs som agent eller tema; med minskad rörelse visas emblemet stilla.
Runfonten fanns inte som fil: runorna finns bara som bild (ordbilden och emblemet), aldrig i brödtext.

## Testlänk före installation

`https://raw.githack.com/MrOrtiiz/my-tv/<commit>/webb/mobil.html?connect=samma` laddar Connect från samma commit
(`webb/connect-ram.html`), så att ändringarna i `phone/` syns innan de ligger på main. SELMA svarar bara från en TV
som har den nya `kontor/`-koden (fliken Jobbet på samma testlänk har den).

Tester: `tools/orti-connect/test.py` (SELMA-stegen i fliken O.R.T.I.).

## SELMA som assistent (mitten av HUD-ringen)

Mer → Tema och färgläge → Assistenten → **SELMA**. `webb/selma-assistent.js` (OrtiSelma, samma gränssnitt som
ugglan i `shared/uggla.js`: `set(läge)`, `voice`, `music`, `show`, `destroy`) ritar emblemet utan runorna
(`webb/selma/selma-mitt.webp`, svart bakgrund genomskinlig) centrerat och levande: ljusvåg genom ormen, kärnan
andas, planeterna går i sin bana, gnista längs ringen, och ett eget uttryck per läge (lyssnar: vågor, tänker:
guldbågar, pratar: kärnan följer rösten, musik: 24 streck, fel: rött, klart: ljusring). Minska rörelse: stilla bild
per läge. Mobilvyn (tryck = prata med SELMA) och fliken Hemma i TV-vyn.

## SELMA-introt (2026-12-15)

`webb/selma/selma-intro.mp4` och `kontor/selma/selma-intro.mp4` (13 s, 1920 × 1080, utan ljud; källa och skript i
projektfilerna selma/intro/). Galaxen i smaragd och guld, blixt, ringen, ormen kretsar in, kärnan tänds, hon vaknar,
AI-ringen, runorna och "Samordning, Effektivisering, Logistik, Materialflöden och Analys".
Spelas: i webben när SELMA väljs (agent.js reveal) och vid start när temat är SELMA (webb/intro.js); på jobbets TV vid
start när Assistenten är SELMA (kontor/intro.js). Annars O.R.T.I.-introt som förut.
