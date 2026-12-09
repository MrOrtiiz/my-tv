# O.R.T.I. – visuell identitet

Gäller hela O.R.T.I. från 2026-12-01 (Yuris beslut: "på alla förutom kompis"): Kontrollrum v3/v4 hemma och på jobbet,
skärmsläckarna (O.R.T.I., Neural, Kontrollrum, Command Center), O.R.T.I. Office, kopplingsfönstret hemma och på jobbet,
O.R.T.I. Connect och appikonerna (Kontor-appen, barnens LG, mobilappen). **Kontrollrum v5** (samma rum och funktioner som
v4; mitt i ringarna står atomen, levande, i stället för klockan; tiden står som en tagg vid nu-punkten på dygnsringen och
datumet i dagens fält på veckoringen; loggan också uppe till vänster; ingen ute/sol-text vid knapparna) är standard hemma
(`tv/config.js`) och på jobbet (`android/kontor.js`, där atomen är levande med O.R.T.I.:s tillstånd – vila, lyssnar,
tänker, pratar – se [karna.md](karna.md)). v4 finns kvar som val.

**Symbolen är atomen**: champagneguld kärna i mitten, exakt fyra banor (vertikal, horisontell, två diagonala), exakt två
isblå elektroner diagonalt mittemot varandra, en J.A.R.V.I.S.-inspirerad HUD runt om. Ingen text i emblemet.

| Namn | Hex | Används till |
|---|---|---|
| Midnight Black | `#02060D` | bakgrund |
| Deep Cosmic Navy | `#0C2033` | ytor, paneler |
| Steel Blue | `#487C9C` | linjer, dämpat gränssnitt (ersätter DIM) |
| Ice Blue | `#C4E4F2` | gränssnittets accent (ersätter turkosen 95,230,235) |
| Champagne Gold | `#D9A441` | accent, Barça-match, varningar (ersätter bärnstenen 255,196,72) |
| Warm Luminous White | `#FFF1CF` | högdagrar, kärnan |

Inget lila, rosa, magenta eller grönt (grönt "OK" är isblått). Rött finns kvar för fel. Barças klubbfärger
(Barça-paletten i holo4.js, holo4barca.css, Barça-skärmsläckaren) är klubbens och rörs inte. Standardutseendet (iOS),
spelen och allt i `kompis/` har kvar sina färger.

## Filer

- `tools/identitet/recolor.py` flyttade alla färger i O.R.T.I.-delarna till paletten: samma ljushet, ny familj efter
  nyans. Kör det bara på en fil som ännu har de gamla färgerna (en andra körning flyttar färgerna en gång till).
- `tools/identitet/emblem.html` ritar emblemet (canvas, ingen bildgenerator): `python3 tools/identitet/render.py
  emblem:4096:0:7 ikon:1024:1:7` ger 4096 × 4096 och en ikonversion med tjockare linjer i `tools/identitet/ut/`.
- `orti-emblem.png` i `tv/`, `kontor/` och `phone/icons/`: atomen rund med mjuk kant, för mörka ytor
  (kopplingsfönstret, Command Center, mobilens startbild och rubrik).
- Appikoner: `phone/icons/orti-*.png`, `webb/ikoner/mytv-*.png`, `android/res/drawable-nodpi/icon.png` och `banner.png`
  (alla Android-appar sedan 2026-12-09: Kontor, Paddan, kompisens projektor och IPTV), `lg/icon.png`, `lg/largeIcon.png`
  och `tv/icon.png` (512 × 512, för Samsung-paketet på The Frame). Nya ikoner syns i en Android-app först när APK:n installerats om
  (`install -r`), och på barnens LG när IPK:n byggts om.
