# O.R.T.I. Connect – Free My TV – Mobile Control Center

**Publicerat 2026-11-30 (Yuris val "Hemma + mobilappen"):** `phone/` och `tv/` ligger i `main`. Jobbets TV (`kontor/`) och
kompisens projektor (`kompis/`) har kvar sin kod; deras gamla QR-koder öppnar den nya appen (fjarr.html skickar vidare), vilket är
testat (avsnitt 11, compat). TV-ändringarna för `kontor/` och `kompis/` (en QR-kod, livestatus, O.R.T.I.:s läge, tyst svar,
TV-inställningar från mobilen) finns bara på branchen `orti-connect` och väntar på beslut.

## 1. Sammanfattning

`phone/index.html` (söksidan) och `phone/fjarr.html` (fjärrkontrollen) är nu en app: **O.R.T.I. Connect**, med fem
flikar (Kontroll, Sök, O.R.T.I., Sparat, System) och en gemensam TV-väljare. Appen talar samma protokoll som förut
(ntfy.sh), så den fungerar mot TV-koden som ligger i `main` i dag. TV-ändringarna i branchen är valfria tillägg som
appen känner av: en QR-kod i stället för två, livestatus, temasynk, O.R.T.I.:s läge, TV-inställningar och betyg i
sökresultaten.

## 2. Förstudien: det som fanns

| | `fmtv-<24>` (Sök) | `fmtv-r-<24>` (Fjärr) |
|---|---|---|
| TV-kod | `search.js` i `tv/`, `kompis/`, `kontor/` | `koppla.js`, laddas av `android/kompis.js` och `android/kontor.js`; `tv/koppla.js` fanns men laddades inte hemma |
| QR | Sök → Koppla mobilen → `phone/index.html#ämne` | Knappen Mobilen → `phone/fjarr.html#ämne` |
| TV sparar | `fmtv.search` → `topic` | `fmtv.remote` → `topic` |
| Mobilen sparar | `fmtv.tvs` (lista), `fmtv.topic`, `fmtv.lang`, `fmtv.snap`, `fmtv.sendTo` | `fmtv.remote.topic` (en TV) |
| Mobil → TV | hello, ask, later, open, key (Claude), iptv, games, getprefs, setprefs, close | hello, key (pilar, OK, Tillbaka), text, tmdb, orti, azure |
| TV → mobil | note, busy, res, prefs, part (delar om 3000 tecken) | hi, note, orti |
| Gamla meddelanden | tas inte emot efter 3 min (setprefs: 12 h) | tas inte emot efter 2 min |

Följder: jobbets TV och kompisens projektor hade två QR-koder och två ämnen för samma TV. Mobilen kunde inte veta att de
hörde ihop. TV:arna hemma hade ingen fjärrkontroll från mobilen alls. O.R.T.I. finns bara på jobbets TV (`kontor/orti.js`).
Fjärrprotokollet har bara pilar, OK och Tillbaka: Hem, Spela, Pausa, volym och ström finns inte.

Designsystemet (Kontrollrum v4, `tv/holo4.js`/`holo4.css`): turkos `95,230,235`, is `223,251,255`, dämpad `38,110,120`,
bärnsten `255,196,72`, botten `#020507`/`#06161A`. Typsnittet Inter (`tv/fonts/InterVariable.ttf`). O.R.T.I.-märket
är en tagg, ett fyllt turkost band med mörk text (`#h4bar .tag`). Det finns ingen logotypfil. Nattläget (`h4-night`)
lägger ett varmt mörkt lager över allt. Dagens teman kommer från `festive.js` (`fest-<namn>`, `--fa`, `--fb`).

### Flera enheter och många TV:ar (1.6.7)

Mobil, iPad och dator kan vara anslutna samtidigt: varje enhet har sin egen lyssnare och får alla svar. Reläet tar
högst 8 ämnen per anslutning (`topicsOf` i `proxy/relay/worker.js`, nu höjt till 40 men servern behöver inte
uppdateras), och varje TV är två ämnen. Med fem TV:ar gick lyssnaren mot den egna servern därför fel, och TV:ns svar
(som går via den egna servern) kom aldrig fram: Svarar inte. `Conn.group` delar nu upp ämnena i grupper om 8. Svarar
den valda TV:n inte frågar appen igen var 20:e sekund medan den syns. På jobbets TV väcker en hälsning (hello,
tvprefs, getprefs, fest, festget) inte längre skärmen, så att Command Center ligger kvar när appen öppnas hemifrån.
Testet: `tools/orti-connect/multi_test.py` (tre enheter, fem TV:ar var). `mockserver.py` tar som reläet högst 8 ämnen.

### Högtider och nedräkning (1.6.5)

System → Högtider och nedräkning (`Fest` i `phone/connect.js`) ändrar `festive.js` på alla TV:ar: slå av en högtid
hemma, på jobbet eller hos kompisen, byt animation och färger, lägg till egna dagar (ett år eller varje år, röd dag)
och ändra nedräkningarna (datum, texter, hur många dagar innan de syns). Mobilen håller listan (`fmtv.fest`, med
`rev`); TV:n sparar sin (`fmtv.fest`) och visar bara det som gäller dess grupp (`GROUP` i `festive.js`: hemma, kontor,
kompis). TV:n berättar vilken version den har (`fr` i statusen hemma och på jobbet, i hälsningen hos kompisen); en
äldre får listan (`{t: 'fest', doc}` → `{t: 'festok', fr}`), en nyare hämtas till mobilen (`festget`). Prova på TV:n:
`{t: 'festtry', anim, name, red, theme}` i 20 sekunder. Utan lista visar TV:arna högtiderna och nedräkningarna som
förut. Testet: `tools/orti-connect/fest_test.py` (15).

## 3. Filer

Nya: `phone/connect.js`, `phone/connect.css`, `phone/manifest.json`, `phone/icons/orti-{180,192,512}.png`,
`docs/orti-connect.md`, `tools/orti-connect/` (testserver och tester).

Ändrade:
- `phone/index.html`: appens skal (ersätter söksidan, samma adress).
- `phone/fjarr.html`: kompatibilitetsingång som skickar vidare till `index.html#…&tab=kontroll` och tar med ämnet (eller `fmtv.remote.topic`).
- `tv/search.js`, `kompis/search.js`, `kontor/search.js` (samma ändring i alla tre):
  `GROUP`, betyg (`rating`), QR med båda ämnena, `phoneStatus()` med livestatus (skickas bara vid ändring och bara 30 min efter att mobilen hördes av),
  `tvprefs`/`settv` (vitlista, inga nycklar), `rt` och `status` i svaret på hello, `Search.ensure`/`Search.status`, resultaten med `r` och `o` (fler titlar innan de kortas).
- `tv/koppla.js`, `kompis/koppla.js`, `kontor/koppla.js`: QR:n öppnar `phone/index.html` med båda ämnena; `hi` med `keys`, `st`, `oq` och `status`; Tillbaka-koden från `TV.keys` (rätt på Samsung); `Koppla.ensure`/`Koppla.tell`.
- `kontor/orti.js`: `ask(q, reply, {quiet})` (mobilen läser upp, TV:n är tyst), läget skickas till mobilen (`ostate`), `Orti.status()`.
- `tv/index.html`: laddar `koppla.js` (utan knapp), så att TV:arna hemma får fjärrkontrollen genom samma QR-kod.

ES5 kontrollerat med acorn i alla TV-filer.

## 4. Arkitektur (`phone/connect.js`)

Store (localStorage `orti.connect`; skriver också de gamla nycklarna) · Devices (TV:ar med kanalerna `s` och `r`,
namn, grupp, favorit, standard) · Link (adressens #, gamla och nya QR-koder, export till hemskärmen) · Conn (en
EventSource för alla TV:ar, hello/svar, kanalernas läge, skicka i delar) · Router (TV:arnas svar) · Theme · Motion ·
UI · Sheet (TV-väljaren) · Remote · Search · AI (utbytbart lager) · Orti · Saved · System · Diag.

Adressen: `#fmtv-AAA` (gammal sök-QR), `#fmtv-r-BBB` (gammal fjärr-QR), `#fmtv-AAA&r=fmtv-r-BBB` (ny QR),
`&tab=kontroll|sok|orti|sparat|system`, `&k=` (alla TV:ar, för hemskärmen på iPhone). `?relay=` byter ntfy-server (tester).

Anslutningsstatus per TV: **Ansluten** bara när TV:n har svarat på senaste hello. Annars Ansluter, Återansluter,
Offline eller Anslutningsfel. Ingen polling: hello när appen öppnas, kommer tillbaka från bakgrunden, byter TV eller trycker
Återanslut. Kommandon går bara till den valda TV:ns ämne; upprepningen av pilarna stoppas när TV:n byts.

AI-lagret: en aktiv leverantör, O.R.T.I. via TV:n (TV:n frågar Claude med sin egen nyckel). Claude direkt, OpenAI,
lokala modeller och O.R.T.I.-servern på Mac mini är förberedda platser (`AI.register`), inte påslagna. Inga nya API-anrop.

## 5. Säkerhetsgranskning

- Inga nycklar i repot eller i appen. Nycklar och länkar (TMDB, Claude, IPTV, Azure, spel) skickas med `?cache=no`: ntfy.sh
  lämnar dem bara till en TV som lyssnar just då. **Rättat fel:** den gamla `fjarr.html` skickade TMDB- och Azure-nyckeln
  utan `cache=no`, så ntfy.sh sparade dem i upp till 12 timmar.
- Kvar som förut (medvetet): "Samma inställningar på alla TV:ar" skickar `setprefs` med cache, för att en avstängd TV
  ska få dem. Då ligger TMDB-nyckel, IPTV-länk och Claude-nyckel hos ntfy.sh i upp till 12 h. Alternativ: en egen
  ntfy-server på Mac mini (`CONFIG.relay` finns redan), eller att bara skicka till TV:ar som är på.
- Ämnena är hemligheten (24 tecken, cirka 143 bitar). De finns i adressens #, som inte skickas till någon server. Diagnostiken visar
  bara början av dem. Exporten innehåller inga ämnen eller nycklar.
- `settv` tar bara emot nycklar och värden i en vitlista på TV:n. Testat: `tmdbKey` via `settv` avvisas.
- Inkommande meddelanden: bara från parkopplade ämnen, JSON kontrolleras, längder kapas, allt visas med `textContent`, och affischsökvägar kontrolleras.
- Mikrofonen: bara medan O.R.T.I. eller Sök lyssnar, med en synlig indikator. Ljudnivån räknas i mobilen; inget spelas in och inget sparas.
- `referrer` skickas inte (meta och fetch).
- AI-nycklar i frontend: Claude-nyckeln ligger på TV:n (som förut). Ska den bort därifrån krävs en server, se avsnitt 9.

## 6. Tekniska begränsningar

- Riktig hårdvara är **inte testad**. Allt är testat i Chrome (Linux): TV-sidorna `tv/` och `kontor/` (med `android/kontor.js`, som Android-laddaren gör), mot en låtsad ntfy-server.
  iPhone-storleken är simulerad. Safari på iPhone, Chrome på Android och PWA-installationen är inte provade.
- Hem, Spela, Pausa, volym och ström: TV:ns fjärrprotokoll har dem inte. Knapparna visas automatiskt om en TV rapporterar dem (`keys` i `hi`).
- Dynamiska kontroller: TV:n rapporterar hemskärm, sök, uppspelning och skärmsläckare. Vilken film som spelas rapporteras inte.
- Sparat: Titta senare ligger på TV:n. Att hämta listan öppnar den på TV:n också (så fungerar `later` i dag).
- O.R.T.I. finns bara på jobbets TV. Utan TV-uppdateringen läser TV:n upp även när mobilen är vald.
- Mikrofonens nivå: Safari kan vägra mätare och taligenkänning samtidigt. Då stängs mätaren av automatiskt, och ringarna rör sig utan nivå.
- Haptik: Safari på iPhone har inget vibrations-API. Inget i appen är beroende av det.
- PWA på raw.githack: manifest och hemskärmsikon finns, men ingen service worker. raw.githack är en utvecklingsproxy med egen cache, och en service worker där riskerar
  gammal kod; appen behöver dessutom nätet för att nå TV:n. Uppdateringar styrs med `?v=` på css/js. På iPhone har en app på hemskärmen egen lagring:
  System → Om → Installera på hemskärmen → "Förbered: ta med alla TV:ar" lägger dem i adressen innan sidan läggs till.

## 7. Framtida kostnader

Inga i den här etappen. Möjliga senare: ingen för GitHub Pages; ingen för en egen ntfy på Mac mini (el och drift); Claude-anrop kostar
per fråga som i dag (Haiku), oavsett om de går via TV:n eller en server.

## 8. Avvikelser från masterprompten (kräver ditt beslut)

- Svenska som standardspråk för O.R.T.I.: jobbets O.R.T.I. är i dag inställd på brittisk engelska i Jarvis-stil (ditt val 2026-11-29). Inget ändrat på TV:n; i appen är taligenkänningen svenska som standard.
- "En eller två meningar" i röstläge: TV:ns prompt säger högst tre. Inte ändrat.
- Kontorstema: finns inte på TV:n (jobbet använder samma v4-färger). Därför finns det inte som eget tema i appen.

## 9. Rekommendationer för nästa etapp

1. Testa på riktigt: telefonappen från branchen (adressen nedan) mot TV:arna som de är i dag, sedan merge och test med TV-ändringarna.
2. Fjärrknappar för Hem och Spela/Paus i `koppla.js`, per plattform (Tizen 10252/415/19, webOS 415/19, Android via bryggan).
3. GitHub Pages för `phone/` (riktig PWA med service worker), eller O.R.T.I.-servern på Mac mini som värd.
4. O.R.T.I.-servern på Mac mini: Claude-nyckeln, Fish-rösten, eget ntfy-relä och automatiseringar på ett ställe; appen pratar med den genom `AI.register` och `CONFIG.relay`.

## 10. Instruktioner

**Testa branchen utan att röra TV:arna:** `https://raw.githack.com/MrOrtiiz/my-tv/orti-connect/phone/index.html`.
Öppna den gamla QR-koden som vanligt, byt `main` mot `orti-connect` i adressen och behåll allt efter `#`.

**Installera på iPhone:** öppna appen i Safari → System → Om → Installera på hemskärmen → "Förbered: ta med alla TV:ar" → Dela → Lägg till på hemskärmen.

**Parkoppla:** på TV:n Sök → Koppla mobilen (alla TV:ar) eller knappen Mobilen (jobbet, kompisen) och skanna. Med TV-uppdateringen räcker en av dem.
Utan den: skanna båda, eller slå ihop dem under System → Enheter → Slå ihop med.

**Återställa:** `git revert` av merge-commiten (eller `git checkout main~1 -- phone/ tv/ kompis/ kontor/`). Appen skriver hela tiden
de gamla nycklarna (`fmtv.tvs`, `fmtv.topic`, `fmtv.remote.topic`, `fmtv.lang`), så de gamla sidorna hittar samma TV:ar igen.

## 11. Testresultat (2026-11-30, Chrome, simulerat; ingen fysisk hårdvara)

Huvudsviten `tools/orti-connect/test.py` (nya TV-koden) och `compat.py` (TV-koden i `main` i dag).

| Test | Resultat | Notering |
|---|---|---|
| TV hemma: Search och Koppla laddas (koppla.js utan knapp) | Godkänt | [True, True, True] |
| En QR-kod: sökämne och fjärrämne i samma adress | Godkänt | fmtv-M1xqEWgRCfR… |
| Parkoppling med ny QR: en enhet med båda kanalerna | Godkänt | [{"n": "TV OLED55C1", "s": true, "r": true, "g": "hemma"}] |
| Anslutningsstatus: grönt först när TV:n har svarat | Godkänt | dot connected |
| Grupp från TV:n (HEMMA) | Godkänt | hemma |
| Fjärrkommandon når TV:n (upp, ner, vänster, höger, OK, Tillbaka) | Godkänt | [38, 40, 37, 39, 13, 461] |
| Håll in en pil: upprepas | Godkänt | 4 tryck på 1,2 s |
| Hem/Spela/Pausa/volym/ström visas inte när TV:n inte stöder dem | Godkänt |  |
| Touchpad: svep höger, svep upp, tryck = OK | Godkänt | [39, 39, 38, 13] |
| Tangentbord: text till TV:ns textfält, svar i mobilen | Godkänt | Narcos / Skrivet på Projektorn. |
| Tangentbord: Rensa text på TV:n | Godkänt | '' |
| Temasynk: mobilen följer TV:ns tema (Barça) | Godkänt | 220,30,80 |
| Livestatus: bara det TV:n rapporterar (vyn stämmer med TV:n) | Godkänt | LIVE FRÅN TV OLED55C1Visar SökUtseende Kontrollrum v4Tema Barça / TV: Sök |
| Temasynk: tillbaka till O.R.T.I. Standard | Godkänt | 95,230,235 |
| Sök: frågan går till TV:n och TV:n svarar | Godkänt | Kunde inte söka: ingen TMDB-nyckel |
| Sök: resultat med affisch, år, betyg och beskrivning | Godkänt | 3 titlar |
| Sök: filter Serier | Godkänt | 1 |
| Sök: tryck på en plats öppnar den på TV:n (open r/s) | Godkänt | {"t":"open","r":0,"s":0} |
| Sök: senaste sökningar sparas i mobilen | Godkänt |  |
| O.R.T.I.: tydligt kort när TV:n inte har O.R.T.I. | Godkänt | O.R.T.I. svarar i dag bara på jobbets TV. Röstassistenten hemma väntar på ditt godkännande |
| Sparat: hämtar Titta senare från TV:n | Godkänt | Inget sparat än. Välj ☆ Titta senare på en titel i sökningen. |
| Sparat: affischer; en titel som inte längre är sparad (☆) visas inte | Godkänt | 5 kort |
| Sparat: sök bland sparat | Godkänt |  |
| Sparat: filter Serier | Godkänt |  |
| Sparat: Öppna på TV:n (rätt rad i TV:ns lista) | Godkänt | {"t": "open", "r": 1, "s": 0} |
| Sparat: Ta bort (★ på TV:n) och kortet försvinner | Godkänt | {"t": "open", "r": 0, "s": 2} |
| TV-inställningar: hämtas från TV:n (tvprefs) | Godkänt | 10 inställningar |
| TV-inställningar: ändring sparas på TV:n (settv, vitlista) | Godkänt | saverAfter=15 |
| Säkerhet: TV:n vägrar ändra något utanför vitlistan | Godkänt | None |
| Bakåtkompatibilitet: fmtv.tvs, fmtv.topic och fmtv.remote.topic skrivs kvar | Godkänt |  |
| Jobbets TV laddas med Search, Koppla och O.R.T.I. | Godkänt | [True, True, True] |
| Andra TV:n parkopplad: två enheter, grupperna HEMMA och KONTOR | Godkänt | [{"n": "TV OLED55C1", "g": "hemma", "s": true, "r": true, "orti": false}, {"n": "TV OLED55 |
| Byte av TV via länk: väljaren visar jobbets TV | Godkänt |  |
| O.R.T.I.: fråga från mobilen, svar från TV:n i loggen | Godkänt | O.R.T.I.Klockan är 2:21. Det är måndag den 30 november.DUvad är klockan |
| O.R.T.I.: läget Bearbetar medan svaret hämtas | Godkänt | BEARBETAR |
| O.R.T.I.: TV:ns läge synkas till mobilen (ostate) | Godkänt | lyssnar,talar,fel |
| O.R.T.I.: Uppläsning på mobilen skickar quiet till TV:n | Godkänt | {"t": "orti", "q": "status", "quiet": true} |
| O.R.T.I.: Stoppa skickar "tyst" (TV:ns befintliga stopp) | Godkänt | tyst |
| Byte mellan TV:ar: kommandot går bara till den valda TV:n | Godkänt | vald=hemma hemma=[13] kontor=[] |
| Nätavbrott: tydlig offlineindikering, ingen grön status | Godkänt | dot offline |
| Automatisk återanslutning efter nätavbrott | Godkänt | dot connected |
| App i bakgrunden: animationer pausas, ansluter igen när den öppnas | Godkänt | dot connected |
| Ingen horisontell scroll (440 pt bred) | Godkänt |  |
| Inga JavaScript-fel i mobilen | Godkänt |  |
| Liggande läge: ingen horisontell scroll | Godkänt | [956, 956] |
| Liten iPhone (375 pt): ingen horisontell scroll | Godkänt | [375, 375] |
| Gammal fjärr-QR (fjarr.html#fmtv-r-…): öppnar appen på Kontroll | Godkänt | index.html?relay=http%3A%2F%2Flocalhost%… tab-kontroll |
| Gammal fjärr-QR: TV:n berättar sitt sökämne och kanalerna slås ihop | Godkänt | [{"s": true, "r": true}] |
| Gammal sök-QR (index.html#fmtv-…): fungerar, fjärren läggs till av TV:n | Godkänt | [{"s": true, "r": true}] |
| Migrering: befintliga parkopplingar (fmtv.tvs, fmtv.remote.topic) och språk bevaras | Godkänt | [{"n": "The Frame", "s": true, "r": true}, {"n": "TV (fjärrkontroll)", "s": false, "r": tr |
| Reducerad rörelse: följer systemets inställning | Godkänt |  |
| Gammal TV-kod: fjärr-QR (fjarr.html) ansluter | Godkänt | dot connected |
| Gammal TV-kod: fjärrkommandon fungerar | Godkänt | [40, 13] |
| Gammal TV-kod: O.R.T.I.-fråga och svar | Godkänt | O.R.T.I.Klockan är 2:20. Det är måndag den 30 november.DUvad är klockan |
| Gammal TV-kod: sök-QR läggs till (två poster, TV:n kan inte säga att de hör ihop) | Godkänt | 2 |
| Slå ihop för hand (System → Enheter): en TV med båda kanalerna | Godkänt | [{"s": true, "r": true}] |
| Gammal TV-kod: sök svarar | Godkänt | Kunde inte söka: ingen TMDB-nyckel |
| Gammal TV-kod: TV-inställningar säger ärligt att TV-uppdateringen saknas | Godkänt | TV OLED55C1 svarade inte på frågan. Antingen är Free My TV inte öppen, eller så har TV:n i |
| Inga JavaScript-fel | Godkänt |  |
| Safari på iPhone | Blockerat | Ingen fysisk iPhone i testmiljön |
| Chrome på Android | Blockerat | Ingen fysisk Android-telefon |
| PWA-installation | Blockerat | Kräver en riktig iPhone/Android |
| Samtliga befintliga TV-versioner på hårdvara | Blockerat | TV:arna läser `main`; testat med TV-koden i Chrome |
| Röstsökning (mikrofon) | Blockerat | Ingen mikrofon i testmiljön; koden är samma igenkänning som förut |
| Röstuppspelning | Blockerat | Kräver jobbappen 1.5+ eller en mobil med talsyntes |
| Kompisens projektor (`kompis/`) | Inte tillämpligt i körningen | Samma ändring som `tv/`/`kontor/`, ES5- och syntaxkontrollerad, inte körd |

## 12. Kopplingskod och knappen Mobilen på The Frame (2026-11-30, Yuris önskan)

- **The Frame** har knappen **Mobilen** först uppe till höger (`tv/home.js`, `phoneButton()`: Tizen-modell med `LS0x`).
  Projektorn och barnens LG får den inte. `CONFIG.phoneButton: true` visar den på alla TV:ar hemma, `false` på ingen.
- Fönstret (`tv/koppla.js`, `koppla.css`, nu laddade i `tv/index.html`) visar QR-koden till O.R.T.I. Connect (sök- och fjärrämnet) och en
  **kopplingskod** på 8 tecken (t.ex. `K7QM-4XPA`; utan I, L, O, 0 och 1).
- Koden: TV:n lyssnar på `fmtv-p-<kod>-tv` bara medan fönstret är öppet (högst 15 min). Mobilen lyssnar på `fmtv-p-<kod>-ph`, skickar
  `{t: 'pair'}` och får `{t: 'paired', tv, s, r}`. Allt med `cache=no`. Koden byts efter varje koppling och när fönstret öppnas igen.
  31^8 ≈ 850 miljarder koder.
- I appen: Kontroll-fliken visar fältet när ingen TV är kopplad. Fältet finns också i TV-väljaren och under System → Lägg till enhet.
  Små bokstäver, mellanslag och bindestreck går bra. En inklistrad länk fungerar i samma fält.

| Test | Resultat | Notering |
|---|---|---|
| The Frame: knappen Mobilen finns på hemskärmen | Godkänt |  |
| Fönstret Mobilen visar en kopplingskod (8 tecken) | Godkänt | E4MX-UH2P |
| Mobilen utan TV: Kontroll visar fältet för kopplingskoden | Godkänt |  |
| Koppling med koden: TV:n läggs till med sök och fjärr, ansluten | Godkänt | [{"n": "TV OLED55C1", "s": true, "r": true}] dot connected |
| TV:n visar att mobilen är kopplad och byter kod (en kod, en gång) | Godkänt | ● Mobilen är kopplad / ny kod 3YUV-XM62 |
| Fjärrkontrollen fungerar efter koppling med kod | Godkänt | [39, 13] |
| Säkerhet: en använd kod (fönstret stängt) kopplar inte | Godkänt | TV:n svarade inte. Är fönstret Mobilen öppet på TV:n och koden rätt? |
| Felskriven kod: tydligt besked | Godkänt | Det ser inte ut som en kopplingskod eller länk. |
| Inga JavaScript-fel i mobilen | Godkänt |  |
| Andra TV:ar hemma (inte The Frame): ingen ny knapp | Godkänt |  |
| Knappen på riktig The Frame (modellnamnet) | Blockerat | Testat med `CONFIG.phoneButton`; modellkontrollen är samma som `tvName()` i search.js |

## 13. Skanna QR-koden i appen (1.1.0, 2026-11-30)

- Kameraknappen i toppanelen (bredvid kugghjulet) och den stora knappen **Skanna QR-koden på TV:n** (Kontroll utan TV, TV-väljaren,
  System → Lägg till enhet) öppnar kameran i appen. Det behövs särskilt när appen ligger på hemskärmen, eftersom iPhonens kamera-app då
  öppnar Safari i stället för appen.
- Läsaren: webbläsarens egen (`BarcodeDetector`, t.ex. Chrome på Android), annars jsQR 1.4.0 (`phone/vendor/jsQR.min.js`, Apache 2.0,
  `jsQR-LICENSE.txt`), som laddas först när kameran öppnas (130 kB). Kamerabilden lämnar aldrig mobilen. Kameran stängs när koden är läst,
  vid Avbryt och när appen går i bakgrunden.
- En QR-kod som inte kommer från Free My TV kopplar inget; läsningen fortsätter med ett besked. Nekad kamera: appen förklarar hur
  kameran tillåts (iPhone: aA → Webbplatsinställningar → Kamera), och kopplingskoden finns kvar.
- Test (`tools/orti-connect/scantest.py` + `mkqr.js`: Chrome med låtsad kamera som visar TV:ns QR-kod):

| Test | Resultat | Notering |
|---|---|---|
| Kameraknappen finns i toppanelen | Godkänt |  |
| Stora knappen "Skanna QR-koden på TV:n" när ingen TV är kopplad | Godkänt |  |
| QR-koden läses med kameran: TV:n läggs till med sök och fjärr | Godkänt | läsare: jsQR |
| Kameran stängs när koden är läst | Godkänt |  |
| TV:n svarar: ansluten | Godkänt | dot connected |
| Fjärrkontrollen styr TV:n efter skanningen | Godkänt | [13] |
| Kameraknappen i toppanelen öppnar kameran | Godkänt |  |
| Inga JavaScript-fel | Godkänt |  |
| En annan QR-kod: inget kopplas, tydligt besked, kameran fortsätter | Godkänt | Det där är inte QR-koden från Free My TV. Rikta mot koden i fönstret Mobilen. |
| Nekad kamera: förklarar hur kameran tillåts, och kopplingskoden finns kvar | Godkänt | Kameran är inte tillåten. iPhone: tryck på aA i adressfältet → Webbplatsinställningar → Ka |
| Kamera på riktig iPhone/Android | Blockerat | Ingen fysisk telefon i testmiljön; testat med jsQR (Safari-vägen), inte BarcodeDetector |

Branchen `orti-connect` saknar 1.1.0; slå ihop `main` in i den innan `kontor/` och `kompis/` publiceras.
