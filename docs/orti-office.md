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
| `kontor/rotation.js` | `OfficeView`: sex platser (ltop, lmid, lbot, rtop, rmid, rbot), rotation, visningstid per panel, prioritet vid viktiga händelser. Befintliga rutor (väder, Barça, trafik, Spotify) flyttas bara med CSS |
| `kontor/agenda.js` | Daily Briefing: tidslinje, pågående, nästa med nedräkning, klara tonade, lediga luckor, morgondagen i End of Day |
| `kontor/uppdrag.js` | Mission Control: uppgifter (fmtv.office.tasks), färger, prioriteringar, kopia i Google Sheet |
| `kontor/system.js` | Systemövervakning: nät, svarstid mot kontrollpunkten, kalender, trafik, väder, röst; grått tills det är verifierat |
| `kontor/prestanda.js` | Performance Monitor: dagens förlopp, möten, uppdrag (SVG-mätare), fokustid, tid kvar |
| `kontor/briefing.js` | Morgon-, lunch- och dagsslutssammanfattningar ur riktiga data, en gång per arbetsdag |
| `kontor/office.css` | Panelerna i v4:s stil, platserna, lägena, fokusringen |
| `phone/office.js`, `office.css` | O.R.T.I. Office Control i O.R.T.I. Connect (fliken O.R.T.I.) |

Ändrat i befintliga filer: `orti.js` (typ per röstmeddelande, påminnelser 15/10/5/1 med Spotify-pausen, integritetsläget,
`notify/since/health/test`), `holo4.js` (System, Cykler och Vecka vilar medan panelerna syns; ledlinjer till panelerna),
`kalender.js` och `trafik.js` (`health()`), `koppla.js` (meddelandet `office`), `home.js` (Hemskärm: O.R.T.I. Office,
Arbetsläge, Deep Focus, Integritetsläge, Kodversion), `data.js` (`Prefs.office`), `android/kontor.js` (laddar delarna),
`kalender-script.gs` (uppgifterna i Google Sheet).

## Lägen (standardschema, måndag–fredag)

| Tid | Läge | Syns | Röst |
|---|---|---|---|
| 07–09 | Morning Briefing | agenda, uppdrag, väder; varm ton | morgonsammanfattning 08:15 |
| 09–12, 13–15 | Command Mode | alla sex platser | allt |
| 12–13 | Lunch Mode | klocka, väder, Spotify först; arbetet tonat | bara mötespåminnelser (inställbart) |
| manuellt | Deep Focus | fokusringen; allt annat tonat | bara "fokusperioden är klar" |
| 15–16 | End of Day | resultat, morgondagens agenda, trafik; lila ton | dagsslutssammanfattning 15:30 |
| därefter, helger | Standardläge | startsidan som förut | som förut |

Panelerna syns med utseendet Kontrollrum v4; med andra utseenden fungerar lägen, röst och fokus ändå.

## Integritetsläget

Rubriker, platser och uppgifter döljs ("Möte", "Uppdrag 1"); rösten säger "Om 10 minuter börjar ett möte"; hälsningen
utan namn; inget om kalendern eller uppgifterna går till Claude (fria svar). Utanför integritetsläget skickas kalendern
till Claude och Fish som förut (Yuris val 2026-11-30). Uppgifterna går aldrig till Claude, bara antal.

## Mobilen (fjärrkanalen, ntfy)

`{t:'office', a:'get'|'set'|'mode'|'focus'|'task'|'orti'|'test'|'brief'|'backup'|'restore'|'reset', …}` → TV:n svarar
`{t:'office', s: Office.snapshot(), note, ok}` och `{t:'otasks', p, n, l: [[id, titel, prio, status, deadline, idag,
klar]…]}` i delar om 12. TV:n skickar själv när läget, fokus eller uppdragen ändras (om mobilen hörts senaste 30 min).
`Office.set` tar bara värden som finns i vitlistan (`valid()` i office.js).

## Google Sheet (uppgifterna)

Ny version av kalenderskriptet behövs (`kontor/kalender-script.gs`: doPost + `?action=tasks`): klistra in filen,
Driftsätt → Hantera driftsättningar → pennan → Ny version, godkänn Google Sheets. Arket heter "O.R.T.I. Uppgifter".

## Förberett för O.R.T.I. Core (Mac mini)

Allt går genom `Office.on/emit`; `Office.setTransport({send})` och `Office.receive(ev, data)` är kopplingen en central
server senare kan använda (gemensamma inställningar, schemaläggning, händelser, rösten). Ingen server byggs nu; TV:n
fungerar själv.

## Tester

```
python3 tools/orti-connect/mockserver.py "$PWD" 8800 &
python3 tools/office/test.py          # TV:n: lägen, moduler, röst, fokus, rotation, omstart, sommartid (61)
python3 tools/office/phone_test.py    # mobilen mot TV:n, och att hemma-TV:n inte laddar Office Control (16)
python3 tools/office/loader_test.py   # säkerhetsnätet i laddaren (13)
python3 tools/orti-connect/test.py http://localhost:8800   # mobilappen, regression (51)
```
