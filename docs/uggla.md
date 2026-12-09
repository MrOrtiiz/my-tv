# Ugglan 8F Observatören

O.R.T.I.:s personliga uttryck (Ortiz's Responsive Tactical Intelligence), från 2026-12-05. En egen komponent bredvid
atomkärnan: den ändrar inte atomen, kärnan v5, HUD:en, intron eller skärmsläckarna och ritar inget i holo4.js.

## Filerna

| Fil | Vad |
|---|---|
| `shared/uggla.js` | `OrtiUggla.mount(el, {detail})`: ritningen och de sju lägena. Vet inget om appen. ES5 |
| `shared/uggla.css` | Texten under ugglan (följer temat via `--t-text`/`--t-dim`, eller `--uggla-text`/`--uggla-dim`), platsen på jobbets TV |
| `shared/uggla/observatoren-720.png`, `-1254.png` | Huvudbilden `ORTI-holografisk-transparent.png` ur referenspaketet, med alfakanal (720 px för TV, 1254 px för dator och mobil) |
| `kontor/uggla.js` | `OrtiUgglaLage`: kopplingen till jobbets riktiga händelser och var ugglan syns |
| `kontor/spotify.js` | `Spotify.levels()`: läser de 24 band ringen redan har (inget nytt mäts) |
| `kontor/uppdrag.js` | Ett uppdrag som går från öppet till klart ger Klart |
| `webb/uggla.html` | Förhandsvisning av komponenten med lägesknappar (bara där, inte i det vanliga gränssnittet) |
| `tools/office/uggla_test.py` | Alla sju lägen genom de riktiga vägarna, prioritet, nedtoning, plats |

## Rörelserna

Tagna rakt ur `ORTI-Claude-paket/animation/orti-animation-kallfragment.html`: samma ljusbanor, tider (t.ex. 112 slag/min
för gungningen, blinkningen var 8:e s), former, färger och samma regel att allt ljus ligger inne i ugglans silhuett
(`source-atop`). Ändrat är bara varifrån energin kommer, se nedan. Jämförelse sida vid sida med referensen vid samma tid:
identisk bild i Musik, Redo, Lyssnar, Tänker, Fel och Klart.

Equalizern ligger i båda ögonens ljuskonturer (23 staplar längs varje ögas bärnstensbåge, klippt till ögat). Ingen
equalizer under ugglan, över kinderna eller som ruta.

## Lägena och var de kommer ifrån (jobbets TV)

| Ugglan | Utlöses av | Energin |
|---|---|---|
| Redo | inget pågår (kärnan `idle`) | lugn andning |
| Lyssnar | mobilens mikrofon är på (kärnan `listening`) | referensens puls |
| Tänker | Claude svarar eller rösten skapas (kärnan `thinking`); texten säger vilket | referensens svep |
| Pratar | talet spelas faktiskt (kärnan `speaking`) | talets nivå ur ljudet (samma kurva som kärnan) |
| Musik | Spotify spelar (mediasessionen) och inget annat pågår | Spotifys 24 band (Androids Visualizer) |
| Fel upptäckt | rösten misslyckades (kärnan `error`), texten säger vad | lokal rödorange puls |
| Klart | ett uppdrag i Uppdrag gick från öppet till klart | lugn grönaktig puls, 3 s |

Prioritet: fel, tal, lyssnar, tänker (kärnans egen ordning), sedan Klart, Musik, Redo. Musiken döljer aldrig ett annat
läge. Klart avbryter inget: kommer det under ett samtal väntar det (högst 15 s) och visas när samtalet är slut, sedan
tillbaka till det som gäller (Musik eller Redo). Talreaktionen stannar när talet slutar eller avbryts.

Kärnans femlägeskontrakt (`OrtiKarna`) är oförändrat: ugglan läser `OrtiKarna.state()` och `debug().voice`.

### Reservlägen (dekorativa)

- **Musik utan läsbar nivå** (ingen mätare i appen, RECORD_AUDIO saknas, eller tyst i 4 s): ögonen och gungningen
  rör sig med referensens egen takt. Texten säger "Ljudnivån går inte att läsa; ögonen rör sig i ett eget lugnt
  mönster." Den påstår inte att den följer bas, melodi eller frekvenser. Ingen mikrofon begärs för musiken.
- **Tal utan nivå** (ingen kurva kom med talet): referensens talrytm. `source()` säger `dekorativ`.

## Valet: Kärnan, Ugglan eller Båda

Hemskärm → Utseende → **Assistenten** på jobbets TV (och fliken Jobbet på webben), sparas per enhet i `Prefs`
som `orti.visas`:

| Val | Vad som syns |
|---|---|
| Kärnan (standard) | Atomen som förut. Ugglan syns inte och ritar inget |
| Ugglan | Ugglan i mitten av HUD-ringen i stället för atomen, hela tiden, med läget under. Atomen döljs bara (`body.uggla-mitt`); holo4.js, ringarna, tiden och statuslamporna är orörda |
| Båda | Atomen i mitten, ugglan nere till höger när något händer (se nedan) |

Bredvid ligger **Ringar** (Original, Arc, Champagne, Aurora), ringarnas färgtema: se `docs/karna.md`.

## Var den syns

- **Jobbets TV (Kontrollrum v5), valet Båda:** nere till höger under Trafiken hem, 310 × 330 punkter. Tonas fram när
  något händer och ned efter 4 s i Redo. Valet Ugglan: i mitten, alltid framme. Tonas också ned när en skärmsläckare, ett fönster (`.sheet.open`, sök, IPTV, fokus,
  kodlåset m.fl.) syns eller utseendet inte är v5. Dold = ingen bildloop.
- **Webben, fliken Jobbet:** samma sak (den visar kontor/).
- **Hemma (`tv/`, The Frame, LG, projektorn; Kontrollrum v5):** Hemskärm → Utseende → Assistenten, Kärnan (standard)
  eller Ugglan (`tv/uggla.js`, sedan 2026-12-05). Ugglan står i mitten i stället för atomen. Hemma finns ingen röst,
  mikrofon eller musikmätare, så den visar Redo; får kärnan riktiga händelser följer ugglan dem. Inget Båda hemma (det
  skulle aldrig visa något). Ringarnas färger hemma kommer från Färgtema (`tv/tema.js`). Test: `tools/hemma/uggla_test.py`.
- **Mobilvyn, Connect (`phone/`), dator utanför Jobbet-fliken:** inte inkopplad än. Komponenten klarar det (`detail:
  'mobil'|'dator'`, högupplöst bild), men det behövs riktiga händelser där först.

## Tillgänglighet och prestanda

- Läget står alltid i text under ugglan (`role="status"`, `aria-live="polite"`) och i bildens `aria-label`. Färgen är
  aldrig ensam signal.
- Minskad rörelse (systemets eller Hemskärm → O.R.T.I. minskad rörelse): tiden står still, en stilla bild per läge,
  högst fyra bilder i sekunden.
- TV: ritytan är hälften av referensens (500 × 435), 30 bilder/s, 720-pixelbilden. Ingen loop när ugglan är dold eller
  sidan inte syns. `destroy()` tar bort loopen och lyssnarna.

## Teman

Förberett: texten följer temats `--t-text`/`--t-dim` (eller `--uggla-text`/`--uggla-dim`). Ugglans silhuett, O-symbol,
gyllene ögon och cyanblå nät är bilden och ändras inte av temat. Fel (rödorange) och Klart (grönaktig) är fasta.
Den fullständiga anpassningen till alla 22 teman (ljust/mörkt, kontrast mot ljusa ytor) väntar.

## Testa

```
python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
python3 tools/office/uggla_test.py [/tmp/uggla] [reduce]
```

Förhandsvisning: `webb/uggla.html?lage=musik` (redo, lyssnar, tanker, pratar, musik, fel, klart).

## Lägesfärgen (installerad 2026-12-09)

När ugglan visas syns inte lägestexten ("Redo" osv.). I stället lyser första ringen (segmentringen i holo4.js) i en egen
färg per läge: Redo cyan, Lyssnar blå, Tänker isvit, Pratar bärnsten, Musik violett, Fel upptäckt röd-orange, Klart grön.
Färgerna väljs per TV under Hemskärm → Utseende ("Färg: Redo" … "Färg: Klart", tio färger, Prefs `orti.farg.<läge>`).
Gäller alla TV:ar hemma (tv/uggla.js; en TV kan stänga av med `CONFIG.lagesfarg = false`) och jobbets TV (kontor/uggla.js,
med Ugglan eller Båda). Med Kärnan vald är ringen som förut.
