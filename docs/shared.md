# Etapp 1 (O.R.T.I. 2.0): gemensam kod för tv/ och kontor/ – plan (2026-12-05)

Mål: en fil som är likadan hemma och på jobbet ligger på ett ställe (`shared/`) i stället för två. Regeln i CLAUDE.md
gäller fortfarande för allt som *får* skilja sig: en ändring i en grupp görs bara där.

## Läget i dag
23 filer är byte för byte lika i `tv/` och `kontor/`:
coins.js, dance.css, dance.js, festive.css, home.css, i18n.js, ios.css, iptv.css, kanaler.css, kanaler.js, koppla.css,
marvel.css, marvel.js, orti-emblem.png, orti3d.js, rush.css, rush.js, rutor.js, search.css, strings.js, tv.js,
weatherbg.js, zones.js (ca 570 kB). 17 filer finns i båda men skiljer sig (home.js 429 rader, holo4.js 124, koppla.js 226,
ortihud.js 220 …): de stannar i sina mappar.

## Hur sidorna hittar `shared/`
Laddarna skriver in `tv/index.html` med `<base href=".../<commit>/tv/">` (LG, Android, webben). `../shared/x.js` blir då
`.../<commit>/shared/x.js` på jsDelivr, samma commit. Inget i laddarna behöver ändras.

## Det som måste hanteras innan något flyttas
1. **Samsung-laddaren** (`FreeMyTV-samsung.wgt` på Macen, `~/Downloads/FreeMyTV`, inte i repot): kontrollerad
   2026-12-05. Den sätter `<base>` mot `.../<commit>/tv/` och gör `base + src` för skript och stilar, så
   `../shared/x.js` fungerar. Dess inbyggda kopia (app/ i paketet) får shared/ först när paketet byggs om.
2. **Inbyggda kopior utan internet** (`lg/build.py`, `android/assets.py`): lägger nu också `shared/` bredvid `app/`
   (gjort i steg 1). Gäller först vid nästa bygge; installerade TV:ar påverkas inte.
3. **Filer som laddas med namn i koden** (inte bara i index.html): marvel.js (home.js), kanaler.css/marvel.css
   (android/kompis.js), iptv.css/search.css/koppla.css (android/kontor.js), orti-emblem.png (holo4.js, koppla.js,
   hemcc.js), tv.js (webb/, android/), orti3d.js (home.js). Varje sådan rad pekas om, eller så stannar filen kvar.
4. **kompis/** är en egen produkt (beslut 3) och rörs inte.

## Ordning
- Steg 1 (gjort 2026-12-05): coins.js, weatherbg.js, zones.js, strings.js, i18n.js, rutor.js, festive.css ligger i
  `shared/`. dance/rush väntar: android/index.html tar bort dem med exakt `src="dance.js"` (SKIP), så de flyttas
  tillsammans med en ändring där.
- Steg 2: CSS som laddas med namn (iptv.css, search.css, koppla.css, home.css, ios.css).
- Steg 3: tv.js, orti3d.js, marvel (marvel tas bort efter 16/12 i stället).
Varje steg på en gren, testad med tools/hemma, tools/office, tools/orti-connect och webblänken för grenen
(`raw.githack.com/MrOrtiiz/my-tv/<gren>/webb/index.html`), innan den slås ihop med main.
