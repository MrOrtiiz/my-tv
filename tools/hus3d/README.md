# Huset i 3D

Skanningarna (UGScan, RoomPlan-läget, exporterade som zip med `RoomPlan.usdz`) ligger i Drive, mappen
**Claude/Huset 3d** (ortiquantum), aldrig i repot. Så byggs `tv/hus3d-modell.js` om, t.ex. när Jewels rum är skannat:

1. Packa upp varje zip till `u/<namn>/`, och `RoomPlan.usdz` i den till `u/<namn>/usd/` (`pip install usd-core`).
2. `python3 tools/hus3d/las.py u data.json` (väggar, dörrar, fönster och möbler ur varje skanning).
3. Lägg skanningen under rätt område i `RUM` i `bygg.py` (skanningens namn, rummets rektangel på planritningen i px,
   och en markör: fönster eller dörr och vilken sida den ska hamna på).
4. `python3 tools/hus3d/bygg.py` skriver `tv/hus3d-modell.js`. Rum utan skanning ritas från planritningen.

Skanningar 2026-12-20: matsal 12.32, flickornas rum (sovrum) 12.51, Kimmi 12.53, badrum 12.55, WC 12.56,
vardagsrum 12.57, kök 13.10, hallen 13.13, huvudsovrum 13.15; badet 2026-12-19 03.51. Saknas: Jewel, balkongen.
