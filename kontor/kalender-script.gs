/**
 * Kalendern på jobbets TV – Google Kalender-skriptet.
 *
 * Lämnar ut dina Google-kalendrar och deras kommande händelser till kalenderrutan på jobbets TV (kontor/kalender.js).
 * Skriptet körs som du, så kalendrarna kan vara helt privata: bara den som har webbappens adress kommer åt dem.
 * Håll adressen för dig själv (den sparas bara på TV:n, aldrig i repot).
 *
 * Så här (en gång):
 * 1. Logga in på script.google.com med Google-kontot som har kalendrarna → Nytt projekt.
 *    Ta bort det som står där och klistra in hela den här filen. Spara.
 * 2. Driftsätt → Ny driftsättning → kugghjulet → Webbapp. "Kör som": Jag. "Vem har åtkomst": Alla.
 *    Driftsätt och ge åtkomst till Kalender (Google varnar för att appen inte är verifierad: det är ditt eget
 *    skript, välj Avancerat → Gå till … ).
 * 3. Kopiera webbappens URL (slutar på /exec). På TV:n: Inställningar → Hemskärm → Kalenderlänk. Tryck på knappen
 *    Mobilen uppe till höger först, så kan du klistra in länken från mobilen.
 * 4. Under Inställningar → Hemskärm står nu en knapp per kalender: slå på dem du vill se i rutan.
 *
 * Ändrar du skriptet senare: Driftsätt → Hantera driftsättningar → pennan → Version: Ny version, så behåller
 * länken samma adress.
 */
var DAYS = 14;        // så här många dagar framåt
var MAX = 200;        // högst så många händelser i svaret

function doGet(e) {
  try {
    return out(list());
  } catch (err) {
    return out({error: String(err && err.message || err)});
  }
}

/** Alla kalendrar du äger eller prenumererar på, och deras händelser från i dag och DAYS dagar framåt. */
function list() {
  var start = new Date(), end = new Date();
  start.setHours(0, 0, 0, 0);
  end.setTime(start.getTime() + DAYS * 86400000);
  var cals = CalendarApp.getAllCalendars(), calendars = [], events = [], tz = Session.getScriptTimeZone();
  for (var i = 0; i < cals.length; i++) {
    var c = cals[i], id = c.getId();
    if (c.isHidden && c.isHidden()) continue;
    calendars.push({id: id, name: c.getName(), color: c.getColor(), primary: !!(c.isMyPrimaryCalendar && c.isMyPrimaryCalendar())});
    var evs = [];
    try { evs = c.getEvents(start, end); } catch (x) {}
    for (var j = 0; j < evs.length; j++) {
      var ev = evs[j], all = ev.isAllDayEvent();
      var o = {
        cal: id,
        title: ev.getTitle() || '(Ingen titel)',
        start: (all ? ev.getAllDayStartDate() : ev.getStartTime()).getTime(),
        end: (all ? ev.getAllDayEndDate() : ev.getEndTime()).getTime(),
        allDay: all,
        where: ev.getLocation() || ''
      };
      // Heldagar också som datum ("2026-12-01"), så att TV:n visar rätt dag oavsett skriptets tidszon.
      if (all) {
        o.from = Utilities.formatDate(ev.getAllDayStartDate(), tz, 'yyyy-MM-dd');
        o.to = Utilities.formatDate(ev.getAllDayEndDate(), tz, 'yyyy-MM-dd');
      }
      events.push(o);
    }
  }
  events.sort(function (a, b) { return a.start - b.start; });
  if (events.length > MAX) events.length = MAX;
  return {ok: true, calendars: calendars, events: events, time: Date.now()};
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
