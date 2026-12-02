# Plan: kodlås i Off Duty (jobbets TV) – förberett 2026-12-02, byggs 2026-12-03

## Vad Yuri vill

När någon trycker på fjärrkontrollen till jobbets TV medan den är i Off Duty under den schemalagda tiden (före 07, efter
16, lediga dagar) ska TV:n be om en kod som Yuri själv väljer. Utan rätt kod händer inget annat.

## Så som det fungerar i dag (det låset ska bygga på)

- Off Duty: `Lagen.current().mode === 'off'` och `source === 'off'` (schemat, `kontor/lagen.js`). Valt för hand blir
  `source === 'manual'`.
- Alla knapptryck i Free My TV går till en `keydown` på `document` i `kontor/home.js` (rad ~2484). Det första trycket
  väcker bara skärmen (`poke()`: stänger Command Center, Kontrollrum, O.R.T.I.-skärmsläckaren).
- Andra lyssnare finns i `arshjul.js`, `iptv.js`, `kanaler.js`, `marvel.js`, `dance.js`, `koppla.js`, `orti.js`,
  `fish.js` och trailern i `home.js`. Låset måste ligga före alla: `window.addEventListener('keydown', …, true)` i ett
  skript som laddas först, och `stopImmediatePropagation()` på allt medan låset är på.
- Mobilens fjärr (`kontor/koppla.js`, `press()`) skickar påhittade `keydown` på samma väg. De ska inte låsas (det är
  Yuri som styr hemifrån): märk dem (t.ex. `press()` sätter en flagga runt `dispatchEvent`), så släpper låset igenom dem.
- Android-delen (`android/src/.../MainActivity.java`, `dispatchKeyEvent`) skickar Tillbaka och mediaknapparna in i
  sidan. `HomeKeyService.java` tar tillbaka Kontor när stickans startsida visas.

## Förslag (Yuri bekräftar i morgon)

1. Ny fil `kontor/kodlas.js` (ES5), laddas i `android/kontor.js` före de andra tilläggen. Visar en helskärm i
   startsidans tema: "O.R.T.I. · OFF DUTY · ANGE KOD".
2. Koden: stickans fjärr har inga sifferknappar. Två sätt att välja mellan:
   - **A. Fyra siffror med pilarna**: upp/ner byter siffra, höger/vänster flyttar, OK prövar.
   - **B. En knappföljd**, t.ex. upp, upp, vänster, OK, med 4–8 knapptryck. Snabbare, men lättare att se över axeln.
3. Koden väljs i O.R.T.I. Connect (Office → Schemaläggning → Kodlås). Den skickas till TV:n och sparas där bara som en
   hash (SHA-256 med ett salt, `crypto.subtle` finns i stickans WebView). Den finns aldrig i repot eller i Drive.
4. Låst: när Off Duty börjar enligt schemat och när skärmsläckaren startat i Off Duty. Upplåst: tills Off Duty är slut,
   eller tills TV:n står orörd i t.ex. 10 minuter (Yuri väljer).
5. Fel kod: tre försök, sedan en paus som blir längre (30 s, 2 min, 10 min). Mobilen får en notis: "Någon försökte
   låsa upp jobbets TV kl. 18:42".
6. Nödutgång: "Lås upp" och "Lås nu" i O.R.T.I. Connect, och "Glömt koden" = välj en ny kod från mobilen.
7. Medan låset är på: Command Center fortsätter (anonymt), ingen app kan startas från fjärren, inställningarna går
   inte att öppna.

## Det som inte går att låsa från webbsidan

- Knappar som Android tar själv: Hem/Google TV-knappen och appknapparna på fjärren (t.ex. YouTube, Netflix) och
  strömknappen. Webbsidan ser dem aldrig.
- Möjlig lösning: `HomeKeyService` (APK) kan ta tillbaka Kontor när en annan app öppnas medan låset är på. Det kräver en
  ny jobbapp (APK) som installeras på stickan. Annars gäller låset bara inne i Free My TV.

## Filer som ändras

`kontor/kodlas.js` (ny), `kontor/kodlas.css` (ny), `android/kontor.js` (laddar dem), `kontor/home.js` (inställningsraden
och respekt för låset), `kontor/koppla.js` (mobilens knapptryck märks, `office`-kommandona lock/unlock/setpin),
`kontor/office.js` (inställningen `lock`: på/av, sätt, upplåst-tid), `phone/office.js` (Kodlås i Schemaläggning),
`phone/connect.js` (notisen om fel kod), eventuellt `android/src/.../HomeKeyService.java` (se ovan).
Bara jobbets grupp (`kontor/`) och den gemensamma `phone/` (som bara laddar Office Control för KONTOR).

## Tester

`tools/office/test.py`: låst vid 18:00 men inte vid 10:00; fel kod tre gånger ger paus; rätt kod låser upp; mobilens
knapptryck går igenom; Lås nu och Lås upp från mobilen; låset kommer tillbaka efter tiden utan tryck; koden finns inte i
klartext i localStorage. `tools/office/phone_test.py`: välj kod i mobilen, notisen om fel kod.

## Frågor till Yuri i morgon

1. Siffror med pilarna (A) eller en knappföljd (B)? Hur lång?
2. Hur länge ska det vara upplåst: tills Off Duty är slut, eller låst igen efter en stund utan tryck (hur länge)?
3. Ska låset också gälla när Off Duty väljs för hand, eller bara enligt schemat?
4. Notis i mobilen vid fel kod: ja/nej?
5. Ska vi göra en ny jobbapp (APK) så att låset också stoppar Hem- och appknapparna på fjärren?
