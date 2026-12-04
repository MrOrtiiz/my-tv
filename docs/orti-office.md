# O.R.T.I. Office Command Center v5 (jobbets TV)

Bara `kontor/` (jobbets TV) och Office Control i mobilappen (`phone/office.js`, laddas bara för KONTOR).
Hemma (`tv/`) och kompisens projektor (`kompis/`) är orörda. Utvecklas på grenen `orti-office`; säkerhetskopia och
återställning: [aterstallning.md](aterstallning.md).

## Delarna

| Fil | Vad |
|---|---|
| `kontor/office.js` | Kärnan: inställningar (`Prefs` → `office`, vitlista per värde), händelser (`Office.on/emit`), Stockholmstid med sommar/vintertid, röstspärren `allowVoice(typ)`, integritetsläget, ögonblicksbilden till mobilen |
| `kontor/lagen.js` | Arbetslägen: manuellt (tillfälligt till nästa schemabyte, eller låst) > fokus > schema > standard. Klasser på body (`office-on`, `om-…`), mjuka byten, lägestaggen, återställs efter omstart |
| `kontor/fokus.js` | Deep Focus: 15–90 min eller egen tid, paus/återuppta/avsluta, ringen och tiden i kärnan, fokuslogg per dag |
| `kontor/rotation.js` | `OfficeView`: sju platser (ltop, lmid, lbot, rtop, rmid, rbot och cbot mitt nere över Favoriter, där Spotify ligger; Favoriter syns igen när fjärren går ner till dem), rotation, visningstid per panel, prioritet vid viktiga händelser, `show(id, ms)` för att visa något en stund. En tom plats lämnar sitt utrymme (rutan ovanför växer, rutan under flyttar upp). Befintliga rutor (väder, Barça, trafik, Spotify) flyttas bara med CSS |
| `kontor/agenda.js` | Daily Briefing: tidslinje, pågående, nästa med nedräkning, klara tonade, lediga luckor, morgondagen i End of Day |
| `kontor/uppdrag.js` | Mission Control: arbetsuppgifterna från Påminnelser (iPhonens Genväg → TV:ns ntfy-ämne), färger, prioriteringar; bara läsning |
| `kontor/arshjul.js`, `kontor/hul-script.gs` | HUL:s årshjul: panelerna ÅRSHJUL och HUL-ÄRENDEN, hela årshjulet över skärmen (OK), filtret och sparandet genom årshjulsskriptet; se nedan |
| `kontor/system.js` | Systemövervakning: nät, svarstid mot kontrollpunkten, kalender, trafik, väder, röst; grått tills det är verifierat. Panelen har ingen plats: den visas 90 s när Yuri frågar O.R.T.I. om system/status (svaret är lokalt, inget till Claude) och 10 min vid en driftstörning |
| `kontor/prestanda.js` | Performance Monitor: `ring()` ger arbetsdagen till kärnan, där `holo4.js` ritar den i mätarringens nedre båge (150°–210°): förloppet med visare, dagens möten som streck, och under bågen ARBETSDAG %, MÖTEN, UPPDRAG och FOKUS. Panelen (SVG-mätare) finns kvar och kan läggas på en plats |
| `kontor/ortihud.js` | Skärmsläckaren Neural Intelligence visar Office under arbetsdagen: arbetsläget i statusraden, mätarna ARBETSDAG / MÖTEN / UPPDRAG, och till höger DAGENS AGENDA och MISSION CONTROL (integritetsläget: inga titlar) |
| `kontor/briefing.js` | Morgon-, lunch- och dagsslutssammanfattningar ur riktiga data, en gång per arbetsdag |
| `kontor/office.css` | Panelerna i v4:s stil, platserna, lägena, fokusringen |
| `phone/office.js`, `office.css` | O.R.T.I. Office Control i O.R.T.I. Connect (fliken O.R.T.I.) |

Ändrat i befintliga filer: `orti.js` (typ per röstmeddelande, påminnelser 15/10/5/1 med Spotify-pausen, integritetsläget,
`notify/since/health/test`), `holo4.js` (System, Cykler och Vecka vilar medan panelerna syns; ledlinjer till panelerna),
`kalender.js` och `trafik.js` (`health()`), `koppla.js` (meddelandet `office`), `home.js` (Hemskärm: O.R.T.I. Office,
Arbetsläge, Deep Focus, Integritetsläge, Kodversion), `data.js` (`Prefs.office`), `android/kontor.js` (laddar delarna),


## Lägen (standardschema, måndag–fredag)

| Tid | Läge | Syns | Röst |
|---|---|---|---|
| 07–09 | Morning Briefing | agenda, uppdrag, väder; varm ton | morgonsammanfattning 08:15 |
| 09–12, 13–15 | Command Mode | alla sex platser | allt |
| 12–13 | Lunch Mode | klocka, väder, Spotify först; arbetet tonat | bara mötespåminnelser (inställbart) |
| manuellt | Deep Focus | fokusringen; allt annat tonat | bara "fokusperioden är klar" |
| 15–16 | End of Day | resultat, morgondagens agenda, trafik; lila ton | dagsslutssammanfattning 15:30 |
| före 07, efter 16, helger | Off Duty | startsidan som i standardläget; Command Center som skärmsläckare; möten och uppgifter anonyma (integritetsläget gäller) | som förut |
| Off Duty avslaget (Office → Schemaläggning) | Standardläge | startsidan som förut | som förut |

Panelerna syns med utseendet Kontrollrum v4; med andra utseenden fungerar lägen, röst och fokus ändå.

## Kodlåset (Off Duty)

`kontor/kodlas.js` + `kodlas.css` (2026-12-03, planen i `docs/plan-kodlas.md`). I Off Duty, enligt schemat eller valt
för hand, frågar TV:n efter Yuris kod när någon trycker på fjärrkontrollen; Command Center ligger kvar under. Koden är
en knappföljd (4–8 av upp, ner, vänster, höger, OK) som väljs i O.R.T.I. Connect (Office → Kodlås) och sparas på TV:n
bara som SHA-256 med salt (`fmtv.office.lock`). Rätt kod: upplåst tills TV:n stått orörd i `lock.idle` minuter (5).
Tre fel i följd: paus 30 s, 2 min, sedan 10 min; försöken loggas och mobilen visar en notis när den får dem. Mobilens
fjärr (koppla.js, `fromPhone`) går alltid igenom. Mobilen kan låsa, låsa upp, byta och ta bort koden
(`{t:'office', a:'lock', op:'set'|'now'|'open'|'clear'|'clearlog'}`).

Jobbappen 1.13.0 (`HomeKeyService.setLock`, `FMTVAndroid.setLock`): medan låset är på går bara pilarna, OK, Tillbaka,
volymen och strömmen fram; Hem, Google TV, appknapparna och inställningarna öppnar Kontor, och en annan app som ändå
kommer fram byts mot Kontor. Har sidan inte hörts av på två minuter släpper låset i appen. Med äldre jobbapp gäller
låset bara i Free My TV.

## Integritetsläget

Rubriker, platser och uppgifter döljs ("Möte", "Uppdrag 1"); rösten säger "Om 10 minuter börjar ett möte"; hälsningen
utan namn; inget om kalendern eller uppgifterna går till Claude (fria svar). Utanför integritetsläget skickas kalendern
till Claude och Fish som förut (Yuris val 2026-11-30). Uppgifterna går aldrig till Claude, bara antal.

## Mobilen (fjärrkanalen, ntfy)

`{t:'office', a:'get'|'set'|'mode'|'focus'|'orti'|'test'|'brief'|'reset', …}` → TV:n svarar
`{t:'office', s: Office.snapshot(), note, ok}` och `{t:'otasks', p, n, l: [[id, titel, prio, status, deadline, idag,
klar]…]}` i delar om 12. TV:n skickar själv när läget, fokus eller uppdragen ändras (om mobilen hörts senaste 30 min).
`Office.set` tar bara värden som finns i vitlistan (`valid()` i office.js).

## Arbetsuppgifterna: Påminnelser (Yuris val 2026-11-30)

Källan är Påminnelser på iPhonen/Macen, bara läsning: TV:n ändrar aldrig där. En Genväg på iPhonen ("O.R.T.I.
uppdrag") hittar påminnelserna i jobblistan och skickar dem som text till TV:ns eget ntfy-ämne (`fmtv.office.rem`,
adressen visas i O.R.T.I. Connect → Office → Arbetsuppgifter och under Hemskärm → Påminnelser (iPhone)). TV:n lyssnar
med `since` = senaste id, så det som skickades medan stickan sov kommer fram när Kontor syns igen (ntfy sparar 12 h).

En rad per påminnelse: `titel ¦ förfallodatum (ISO 8601) ¦ prioritet ¦ flaggad ¦ slutförd ¦ slutförandedatum`, först
gärna `ORTI¦Jobb`. Flaggad = dagens prioritering, `#pågår` i titeln = pågående. Automation: Wi-Fi Imperial Command +
några tider om dagen. Stegen står i mobilappen.

## HUL:s årshjul och HUL-ärendena (Yuris val 2026-12-02)

**Originalet** är filen `hul-arshjul-tv.json` i Yuris Google Drive (yuri@ortiz.se, mappen Claude). Tre ställen läser
och ändrar den:

| Var | Hur |
|---|---|
| Jobbets TV (`kontor/arshjul.js`) | Genom årshjulsskriptet `kontor/hul-script.gs`, ett eget Apps Script under kontot som äger filen (kalenderskriptet ligger under ett annat konto och rörs inte). GET `?d=hul` läser, POST `{d:'hul', ops}` sparar (`hulRead`/`hulWrite`/`hulApply`). Länken (`hul.url`) läggs in från O.R.T.I. Connect, provas och sparas bara på TV:n. Hämtar var 5:e minut och när Kontor syns igen; sparar det senaste på TV:n (`fmtv.office.hul`) |
| O.R.T.I. Connect → O.R.T.I. → Årshjul · HUL (`phone/office.js`) | Via TV:n (`koppla.js`, meddelandet `hul`): årshjulslänken, ändra, lägga till och ta bort ärenden och aktiviteter, sätta filtret, visa hela årshjulet på TV:n |
| Årshjulet i Claude (artefakten) | Via Yuris Drive-koppling (mcp): läser den nyaste filen, gör ändringen med samma regler (`hulApply`) och sparar en ny fil; den gamla läggs i papperskorgen |

Skriptet tar alltid den nyaste filen med namnet och lägger äldre kopior i papperskorgen när det sparar. Inget om HUL
ligger i repot, eftersom repot är publikt.

En gång: gör skriptet enligt stegen överst i `kontor/hul-script.gs` (nytt projekt under yuri@ortiz.se, kör testHul,
driftsätt som webbapp för Alla) och klistra in adressen i O.R.T.I. Connect → O.R.T.I. → Årshjul · HUL. Innan dess
syns inte panelerna på TV:n.

**På TV:n:** ÅRSHJUL roterar med agendan uppe till vänster och HUL-ÄRENDEN med Mission Control i mitten (standard från
Office-inställningarna v4; platser som Yuri ändrat själv rörs inte). OK på någon av dem öppnar hela årshjulet över
skärmen, som Barça-rutan: hjulet med månader, veckor och aktiviteterna, ärendena (efter filtret) och årets aktiviteter
månad för månad. ◀ ▶ byter år, ▲ ▼ bläddrar, Tillbaka eller OK stänger.

**Filtret** (vilka ärenden panelen och helskärmen visar) sätts i O.R.T.I. Connect och sparas bara på TV:n
(`fmtv.office.hulf`): öppna/klara/alla, ansvarig (eller utan), status (eller ingen), prioritet (eller ingen).

**Integritetsläget:** "Aktivitet 1", "Ärende 1", inga namn. Ärendena går aldrig till Claude.

**Filen (v 2):** `{v, rev, at, by, rings: [{id, name, c}], acts: [{id, ring, from, to, title, label, note, status
('fast'|'forslag')}], arenden: [{id, code, title, desc, owner, status ('', 'Ej påbörjad', 'Pågår', 'Klar'), total, done,
steps: [{t, d}], reg, prio (1–4 eller null), dl}]}`. `steps` är delmomenten (högst 20, namn och klar); finns de räknas
`total` och `done` ut ur dem. Ändringarna: `{op: 'set', kind: 'arende'|'act', item}` (utan id = ny) och
`{op: 'del', kind, id}`; allt eller inget, `rev` räknas upp.

## Command Center (skärmsläckaren för arbetsdagen)

`kontor/kommando.js` + `kommando.css`. Under arbetsdagen (ett Office-läge gäller) visas den i stället för den valda
skärmsläckaren (Hemskärm → Command Center under arbetstid, på som standard); den kan också väljas som skärmsläckare och
visas direkt (Visa Command Center nu). Samma tema som startsidan (2026-12-02): O.R.T.I.-raden överst, tunn ram med
skalstreck längs kanterna, svaga ringar i mitten, diskreta rubriker utan ramar och bärnsten för "nu".

Nio platser i tre rader och tre spalter, valda i O.R.T.I. Connect (Office → Skärmsläckaren Command Center,
`cmd.slots`). Standard: chippet med läget, SYSTEM :: NU (sex mätare: arbetsdag, möten, uppdrag, fokus, wifi,
svarstid), klockan; AGENDA :: IDAG (dagens möten på tidsaxeln och mötesbelastningen per tio minuter under),
ATMOSFÄR :: 12 H, nätet med signalen senaste 10 min; AGENDA :: VECKAN (de fem närmaste arbetsdagarna, i dag först, en
rad per dag och veckans snitt per tio minuter under; kalenderskriptet hämtar bara från i dag), TRAFIKEN HEM (trafik.js
sparar varje svar, `fmtv.traffic.day`, med TomToms prognos 30–180 min framåt) och Mission Control. Också valbara:
Årshjul, HUL-ärenden, Spotify och Barça. Office-inställningarna v6 flyttar en sparad `load` (mötesbelastningen) till
`week`. Integritetsläget: inga titlar. Ingen WebGL; bara chippets ringar roterar.

## Wifi och signal i Neural Intelligence (appen 1.10)

NEURALT NÄT visar nätets namn, status (ANSLUTEN / SVAG SIGNAL / LÅNGSAMT / INGET INTERNET / FRÅNKOPPLAD), band,
hastighet, svarstid och IP; SIGNAL visar dBm, ett ord och fem staplar, och signalen de senaste sex minuterna som en
linje bland vågorna. Uppgifterna kommer från `FMTVAndroid.network()` (MainActivity.java, ACCESS_WIFI_STATE).

Android visar nätets namn bara med platsbehörigheten och platstjänsten på. En gång, med adb:

```
adb -s IP:PORT install -r FreeMyTV-kontor.apk
adb -s IP:PORT shell pm grant io.freemytv.kontor android.permission.ACCESS_FINE_LOCATION
adb -s IP:PORT shell cmd location set-location-enabled true    # Android 11; äldre: settings put secure location_mode 3
```

Utan den står "WIFI · NAMNET DOLT", allt annat fungerar.

## Förberett för O.R.T.I. Core (Mac mini)

Allt går genom `Office.on/emit`; `Office.setTransport({send})` och `Office.receive(ev, data)` är kopplingen en central
server senare kan använda (gemensamma inställningar, schemaläggning, händelser, rösten). Ingen server byggs nu; TV:n
fungerar själv.

## Tester

```
python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
python3 tools/office/test.py          # TV:n: lägen, moduler, Påminnelser, årshjulet, röst, fokus, rotation, omstart, sommartid (97)
python3 tools/office/phone_test.py    # mobilen mot TV:n (också Årshjul · HUL), och att hemma-TV:n inte laddar Office Control (29)
node tools/office/hul_script_test.js  # årshjulsskriptets ändringar i filen, också delmomenten (17)
python3 tools/office/loader_test.py   # säkerhetsnätet i laddaren (13)
python3 tools/orti-connect/test.py http://localhost:8800   # mobilappen, regression (51)
```

## Språk och röst (2026-12-04, Yuri: "använder olika röster och blandar svenska och engelska")

Orsakerna: (1) de svenska raderna skrivs om till engelska av Claude; när det inte gick inom 12 s (nätet, 429, 529)
sades den svenska raden med den svenska rösten. (2) Fish fick bara 8 s på sig för första meningen (gratismodellen är
ibland långsammare); då tog Googles röst över och Fish vilade 3 min.
Ändrat i `kontor/orti.js` och `kontor/fish.js`:
- Engelskt läge: omskrivningen får ett nytt försök (nätet, tidsgräns, 429, 5xx) och sparas (`fmtv.orti.encache`, 80
  rader). Går det ändå inte säger O.R.T.I. "Sir, there is a notice for you on the screen." (svar på frågor: en kort
  ursäkt, den svenska texten till mobilen) och visar den svenska texten. Aldrig den svenska rösten i engelskt läge.
- Fish: första meningen 18 s (orti.js vakt 22 s), ett nytt försök med Fish innan reserven, vila bara efter 429 (1 min)
  eller två fel i följd (2 min).
- Röstloggen (`fmtv.orti.vlog`, 20 rader): röst, språk och orsak per replik. "Status" säger rösten (Fish Jarvis med
  ID:ts början, eller Googles brittiska röst) och de tre senaste replikerna; `Orti.voiceLog(n)`.
Test: låtsad Claude/Fish/app-röst, 11/11 (Claude ok, sparad rad, 529 en gång, Claude nere, Fish ok, Fish fel en gång,
Fish nere, vila, loggen, inga fel). tools/office/karna_test.py: samma 18 godkända som före ändringen.
