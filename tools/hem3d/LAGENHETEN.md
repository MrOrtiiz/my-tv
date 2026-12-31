# Lägenhetens filer är privata

Bilderna av lägenheten, ritningen, måtten, rumsnamnen och verktygen som gör dem ligger inte i repot sedan 2026-12-31
(Yuri: de ska inte ligga öppet på GitHub). Paddan och webben hämtar dem från Mac minin (`tv/hemmet.js`, orti-core
`docs/HEMMET.md`).

De finns i projektets privata mapp: `orti-3-0/paddan-ljus3d/kalla/lagenheten.tgz`. Så här används de:

1. Packa upp i repots mapp: `tar xzf lagenheten.tgz -C <my-tv>`. `.gitignore` håller dem utanför git. Lägg aldrig till dem
   med `git add -f`.
2. Ändra, bygg och testa som vanligt (`tools/hem3d/`, `tools/hus3d/`).
3. Spara tillbaka: `git ls-files -oi --exclude-standard tv/hem3d tv/hus3d-modell.js tools/hem3d tools/hus3d | grep -v pycache | tar czf lagenheten.tgz -T -`.
4. Lägg in på Mac minin: `node tools/hem3d/hemmet.mjs tv/hem3d <ny mapp>` och sedan `drift/lagg-in-hemmet.sh <ny mapp>` där.
   Paddan byter själv när den vilar.

Till `test.py` och `mer_test.py`: starta `mockhass.py` med `HASS_RUM=<de två områden som saknas, se filen RUM.txt>`.

Test utan filerna i repot: `KALLA=<mapp med filerna> python3 tools/hem3d/hemmet_test.py`.
