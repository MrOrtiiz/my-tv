/**
 * O.R.T.I. – mappstrukturen och Mappkartan i O.R.T.I.-kontots Google Drive.
 *
 * Skapar mappen "O.R.T.I." med en fast, numrerad struktur och ett Google-dokument, Mappkartan, som visar alla mappar,
 * vad som ligger i dem, vad de är till för och vilka delar av O.R.T.I. de är kopplade till. Dokumentet skrivs om av
 * sig självt var 15:e minut när något har ändrats (ny mapp, ny fil, nytt namn, ny beskrivning). En ny mapp ger också
 * ett mejl till O.R.T.I.-kontot med en påminnelse om att beskriva den.
 *
 * Varje mapps beskrivning (Drive → högerklicka på mappen → Filinformation → Information → Beskrivning) är det
 * Mappkartan visar:
 *   rad 1 och framåt          vad mappen är till för
 *   "Kopplad till: A, B"       vilka delar av O.R.T.I. som läser eller skriver där (egen rad)
 * Samma sak för filer: filens beskrivning blir "Vad den gör" i tabellen.
 *
 * Inga nycklar, lösenord eller e-postadresser i det här skriptet: det ligger i det publika repot
 * (tools/orti-konto/mappkarta.gs). Skriptet körs bara i O.R.T.I.-kontot.
 *
 * Så här (en gång), inloggad som O.R.T.I.-kontot:
 * 1. script.google.com → Nytt projekt. Döp det till "O.R.T.I. Mappkartan". Ta bort det som står i Code.gs, klistra
 *    in hela den här filen och spara.
 * 2. Välj funktionen installera överst och tryck Kör. Godkänn åtkomsten till Drive, Dokument och e-post (Google
 *    varnar för att appen inte är verifierad: det är ditt eget skript, välj Avancerat → Gå till …).
 *    Körningsloggen visar länken till Mappkartan. Mappen O.R.T.I. finns nu i Min enhet.
 * 3. Klart. Uppdatera direkt i stället för att vänta: kör uppdateraNu.
 *
 * Ändras STRUKTUR nedan: kör installera igen. Den skapar bara det som saknas och skriver aldrig över en beskrivning
 * som du har ändrat.
 */

var ROT_NAMN = 'O.R.T.I.';
var KARTA_NAMN = 'Mappkartan – alla mappar i O.R.T.I.';
var KARTA_MAPP = '00 Start här';
var INTERVALL_MIN = 15;              // 1, 5, 10, 15 eller 30 (Googles tillåtna värden)
var TIDSZON = 'Europe/Stockholm';

// [sökväg under O.R.T.I., vad den är till för, kopplad till]
var STRUKTUR = [
  ['00 Start här', 'Börja här. Mappkartan ligger här och visar alla mappar; den uppdateras av sig själv.',
    'Mappkartan-skriptet'],
  ['01 Konton', 'Lista över O.R.T.I.:s konton: tjänst, att inloggningen är O.R.T.I.-mailen och var lösenordet finns. ' +
    'Aldrig lösenord, nycklar eller återställningskoder här – de finns i lösenordshanteraren och nödpärmen.',
    'Kopplingsregistret (webb/kopplingar.json), O.R.T.I.-valvet'],
  ['02 Säkerhetskopior', 'Kopior som gör att O.R.T.I. kan återställas.', ''],
  ['02 Säkerhetskopior/Kod (nattlig)', 'Repot my-tv som git-bundle varje natt kl. 00: 7 dagliga, 4 veckovisa och ' +
    '6 månadsvisa. Läs ÅTERSTÄLL-filen först.', 'Nattliga säkerhetskopian (schemalagd uppgift i Claude), GitHub'],
  ['02 Säkerhetskopior/Valvet (krypterad)', 'Krypterade exporter av O.R.T.I.-valvet. Öppnas bara med huvudfrasen. ' +
    'Budget och ekonomi hör inte hit: de stannar lokalt på Mac minin.', 'orti-valv, webb/valv.js'],
  ['02 Säkerhetskopior/TV-inställningar', 'Exporter av varje TV:s inställningar utan nycklar, för att lägga ' +
    'tillbaka efter en ominstallation.', 'O.R.T.I. Connect, tv/, kontor/'],
  ['03 Planer och beslut', 'Planer, rapporter och beslutslogg för O.R.T.I. (kopior av dokumenten i Claude).',
    'Claude-projektet O.R.T.I.'],
  ['04 Utseende och media', 'Emblem, ikoner, intron och animationer.', ''],
  ['04 Utseende och media/Emblem och ikoner', 'Atomen i alla storlekar och appikonerna.',
    'tv/, kontor/, phone/, webb/, android/'],
  ['04 Utseende och media/Intro och animationer', 'Introvideon (4,40 s) och förslagen till startanimationer.',
    'tv/intro/, kontor/intro/, phone/intro/, webb/intro.js'],
  ['05 Servrar', 'Uppsättning och loggar för O.R.T.I.:s servrar. Inga hemligheter.', ''],
  ['05 Servrar/Cloudflare', 'Anteckningar för orti-valv, orti-relay, orti-strom, orti-fish och orti-bil.',
    'Cloudflare-kontot, proxy/'],
  ['05 Servrar/Mac mini', 'Uppsättningen av Mac minin: Core, Ollama, hemreläet, Docker. Fylls i etapp 2.',
    'O.R.T.I. Core, proxy/hem/'],
  ['06 Hemmet', 'Det smarta hemmet.', ''],
  ['06 Hemmet/Home Assistant', 'Säkerhetskopior och anteckningar för Home Assistant och de tre Home Assistant Voice.',
    'Home Assistant, tv/hass.js, tv/hemcc.js'],
  ['06 Hemmet/Enheter', 'Manualer och anteckningar för TV:arna, projektorn, dörrklockan, högtalarna och DIRIGERA.',
    ''],
  ['07 Jobbets O.R.T.I.', 'Inställningar och anteckningar för jobbets O.R.T.I. (stickan). Inga jobbdata: möten, ' +
    'årshjulet och HUL-ärenden stannar i jobbets egna system.', 'kontor/, android/kontor.js'],
  ['08 My TV för andra', 'My TV-appen som installeras hos andra, utanför O.R.T.I. En undermapp per installation.',
    'kompis/, android/kompis.js'],
  ['08 My TV för andra/Kompisens projektor', 'HY300 Pro+ i Uppsala.', 'kompis/'],
  ['09 Spel', 'Material till spelen: Dansgolvet och Ö-ruset.', 'tv/dance.js, tv/rush.js'],
  ['99 Arkiv', 'Sådant som inte används längre men sparas.', '']
];

// MARK: - Installera och uppdatera

/** Skapar mappträdet och Mappkartan, sätter utlösaren och skriver kartan första gången. */
function installera() {
  var rot = mappMedNamn_(DriveApp.getRootFolder(), ROT_NAMN, true);
  if (!rot.getDescription()) rot.setDescription('Allt som hör till O.R.T.I. Se Mappkartan i "' + KARTA_MAPP + '".');
  for (var i = 0; i < STRUKTUR.length; i++) {
    var delar = STRUKTUR[i][0].split('/');
    var mapp = rot;
    for (var j = 0; j < delar.length; j++) mapp = mappMedNamn_(mapp, delar[j], true);
    if (!mapp.getDescription()) {
      mapp.setDescription(STRUKTUR[i][1] + (STRUKTUR[i][2] ? '\nKopplad till: ' + STRUKTUR[i][2] : ''));
    }
  }
  var karta = kartan_(rot);
  var p = PropertiesService.getScriptProperties();
  p.setProperty('rot', rot.getId());
  p.setProperty('karta', karta.getId());

  var finns = ScriptApp.getProjectTriggers();
  for (var t = 0; t < finns.length; t++) {
    if (finns[t].getHandlerFunction() === 'uppdatera') ScriptApp.deleteTrigger(finns[t]);
  }
  ScriptApp.newTrigger('uppdatera').timeBased().everyMinutes(INTERVALL_MIN).create();

  var r = uppdatera_(true, false);
  Logger.log('Klart. Mappkartan: ' + karta.getUrl() + ' (' + r.mappar + ' mappar, ' + r.filer + ' filer)');
  return r;
}

/** Utlösaren (var 15:e minut). Skriver bara om kartan när något har ändrats. */
function uppdatera() {
  return uppdatera_(false, true);
}

/** Skriv om kartan direkt, oavsett om något har ändrats. */
function uppdateraNu() {
  return uppdatera_(true, true);
}

function uppdatera_(tvinga, meddela) {
  var p = PropertiesService.getScriptProperties();
  var rot = DriveApp.getFolderById(p.getProperty('rot'));
  var mappar = [];
  skanna_(rot, ROT_NAMN, 0, mappar);

  var avtryck = avtryck_(mappar);
  if (!tvinga && avtryck === p.getProperty('avtryck')) return {andrad: false, mappar: mappar.length, filer: antalFiler_(mappar)};

  var kanda = JSON.parse(p.getProperty('kanda') || '[]');
  var nya = [];
  for (var i = 0; i < mappar.length; i++) if (kanda.indexOf(mappar[i].id) < 0) nya.push(mappar[i]);

  var karta = kartan_(rot);                     // skapar en ny om någon tagit bort den
  p.setProperty('karta', karta.getId());
  skrivKartan_(karta, mappar);

  if (meddela && kanda.length && nya.length) mejlaNya_(nya, karta.getUrl());
  p.setProperty('kanda', JSON.stringify(mappar.map(function (m) { return m.id; })));
  p.setProperty('avtryck', avtryck);
  return {andrad: true, mappar: mappar.length, filer: antalFiler_(mappar), nya: nya.map(function (m) { return m.sokvag; })};
}

// MARK: - Läsa Drive

/** Går igenom mappen och alla undermappar (i namnordning) och samlar det kartan behöver. */
function skanna_(mapp, sokvag, djup, ut) {
  var beskr = las_(mapp.getDescription());
  var post = {
    id: mapp.getId(), namn: mapp.getName(), sokvag: sokvag, djup: djup, url: mapp.getUrl(),
    vad: beskr.vad, kopplad: beskr.kopplad, andrad: mapp.getLastUpdated(), filer: [], under: 0
  };
  ut.push(post);

  var filer = [];
  var fi = mapp.getFiles();
  while (fi.hasNext()) {
    var f = fi.next();
    if (f.isTrashed()) continue;
    filer.push({
      id: f.getId(), namn: f.getName(), typ: typ_(f.getMimeType()), url: f.getUrl(),
      andrad: f.getLastUpdated(), vad: las_(f.getDescription()).vad
    });
  }
  filer.sort(efterNamn_);
  post.filer = filer;

  var under = [];
  var mi = mapp.getFolders();
  while (mi.hasNext()) {
    var u = mi.next();
    if (!u.isTrashed()) under.push(u);
  }
  under.sort(function (a, b) { return efterNamn_({namn: a.getName()}, {namn: b.getName()}); });
  post.under = under.length;
  for (var i = 0; i < under.length; i++) skanna_(under[i], sokvag + ' / ' + under[i].getName(), djup + 1, ut);
}

/** Beskrivningen delas i "vad den är till för" och "Kopplad till:"-raden. */
function las_(text) {
  var vad = [], kopplad = [];
  var rader = String(text || '').split(/\r?\n/);
  for (var i = 0; i < rader.length; i++) {
    var r = rader[i].replace(/^\s+|\s+$/g, '');
    if (!r) continue;
    var m = r.match(/^kopplad till:\s*(.*)$/i);
    if (m) {
      var delar = m[1].split(',');
      for (var j = 0; j < delar.length; j++) {
        var d = delar[j].replace(/^\s+|\s+$/g, '');
        if (d && kopplad.indexOf(d) < 0) kopplad.push(d);
      }
    } else {
      vad.push(r);
    }
  }
  return {vad: vad.join(' '), kopplad: kopplad};
}

function avtryck_(mappar) {
  var s = [];
  for (var i = 0; i < mappar.length; i++) {
    var m = mappar[i];
    s.push(m.id + '|' + m.sokvag + '|' + m.vad + '|' + m.kopplad.join(','));
    for (var j = 0; j < m.filer.length; j++) {
      var f = m.filer[j];
      s.push(f.id + '|' + f.namn + '|' + f.vad + '|' + +f.andrad);
    }
  }
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s.join('\n'), Utilities.Charset.UTF_8);
  return Utilities.base64Encode(d);
}

// MARK: - Skriva Mappkartan

function skrivKartan_(doc, mappar) {
  var B = DocumentApp.ParagraphHeading;
  var body = doc.getBody();
  body.clear();
  var nu = tid_(new Date());
  var filer = antalFiler_(mappar);

  body.appendParagraph('Mappkartan – O.R.T.I.').setHeading(B.TITLE);
  body.appendParagraph(mappar.length + ' mappar och ' + filer + ' filer. Uppdaterad ' + nu + '. Dokumentet skrivs ' +
    'om av sig självt inom ' + INTERVALL_MIN + ' minuter när en mapp eller fil läggs till, byter namn eller får ny ' +
    'beskrivning. Ändra inte här: ändra mappens beskrivning i Drive.');
  body.appendParagraph('Så skriver du en beskrivning: högerklicka på mappen i Drive → Filinformation → Information → ' +
    'Beskrivning. Första raderna = vad mappen är till för. En egen rad "Kopplad till: A, B" = vilka delar av O.R.T.I. ' +
    'som använder den.');

  var saknar = mappar.filter(function (m) { return !m.vad; });
  if (saknar.length) {
    body.appendParagraph('Saknar beskrivning (' + saknar.length + ')').setHeading(B.HEADING1);
    for (var s = 0; s < saknar.length; s++) body.appendListItem(saknar[s].sokvag).setLinkUrl(saknar[s].url);
  }

  body.appendParagraph('Alla mappar').setHeading(B.HEADING1);
  for (var i = 0; i < mappar.length; i++) {
    var m = mappar[i];
    var rad = body.appendListItem(m.namn + (m.filer.length ? '  (' + m.filer.length + ' filer)' : ''));
    rad.setNestingLevel(Math.min(m.djup, 8));
    rad.setLinkUrl(m.url);
  }

  var index = kopplingsindex_(mappar);
  if (index.length) {
    body.appendParagraph('Kopplingar').setHeading(B.HEADING1);
    body.appendParagraph('Vilka delar av O.R.T.I. som använder vilka mappar (från raden "Kopplad till:").');
    var rader = [['Kopplad till', 'Mappar']];
    for (var k = 0; k < index.length; k++) rader.push([index[k].namn, index[k].mappar.join('\n')]);
    fetRubrik_(body.appendTable(rader));
  }

  body.appendParagraph('Mapparna i detalj').setHeading(B.HEADING1);
  for (var n = 0; n < mappar.length; n++) {
    var p = mappar[n];
    body.appendParagraph(p.sokvag).setHeading(rubrik_(p.djup)).setLinkUrl(p.url);
    body.appendParagraph('Till för: ' + (p.vad || 'Beskrivning saknas – skriv en i Drive.'));
    if (p.kopplad.length) body.appendParagraph('Kopplad till: ' + p.kopplad.join(', '));
    body.appendParagraph((p.under ? p.under + ' undermappar · ' : '') + p.filer.length + ' filer · ändrad ' +
      tid_(p.andrad));
    if (p.filer.length) {
      var t = [['Fil', 'Typ', 'Ändrad', 'Vad den gör']];
      for (var f = 0; f < p.filer.length; f++) {
        var fil = p.filer[f];
        t.push([fil.namn, fil.typ, tid_(fil.andrad), fil.vad || '–']);
      }
      var tabell = body.appendTable(t);
      fetRubrik_(tabell);
      for (var r = 0; r < p.filer.length; r++) tabell.getRow(r + 1).getCell(0).editAsText().setLinkUrl(p.filer[r].url);
    }
  }
  doc.saveAndClose();
}

function kopplingsindex_(mappar) {
  var karta = {}, ordning = [];
  for (var i = 0; i < mappar.length; i++) {
    for (var j = 0; j < mappar[i].kopplad.length; j++) {
      var k = mappar[i].kopplad[j];
      if (!karta[k]) { karta[k] = []; ordning.push(k); }
      karta[k].push(mappar[i].sokvag);
    }
  }
  ordning.sort(function (a, b) { return a.localeCompare(b, 'sv'); });
  return ordning.map(function (k) { return {namn: k, mappar: karta[k]}; });
}

function mejlaNya_(nya, url) {
  var rader = nya.map(function (m) {
    return '• ' + m.sokvag + (m.vad ? '' : '  – saknar beskrivning');
  });
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
    'O.R.T.I.: ' + (nya.length === 1 ? 'ny mapp' : nya.length + ' nya mappar') + ' i Drive',
    'Mappkartan har uppdaterats med:\n\n' + rader.join('\n') + '\n\nSkriv en beskrivning i Drive (högerklicka → ' +
    'Filinformation → Information → Beskrivning), gärna med en rad "Kopplad till: …".\n\nMappkartan: ' + url);
}

// MARK: - Hjälp

function kartan_(rot) {
  var p = PropertiesService.getScriptProperties();
  var id = p.getProperty('karta');
  if (id) {
    try {
      if (!DriveApp.getFileById(id).isTrashed()) return DocumentApp.openById(id);
    } catch (e) { /* borttagen för gott: skapa en ny */ }
  }
  var start = mappMedNamn_(rot, KARTA_MAPP, true);
  var ny = DocumentApp.create(KARTA_NAMN);
  var fil = DriveApp.getFileById(ny.getId());
  fil.moveTo(start);
  fil.setDescription('Visar alla mappar i O.R.T.I., vad de innehåller och vad de är kopplade till. Skrivs av ' +
    'skriptet "O.R.T.I. Mappkartan" i det här kontot.');
  return ny;
}

function mappMedNamn_(foralder, namn, skapa) {
  var it = foralder.getFoldersByName(namn);
  while (it.hasNext()) {
    var m = it.next();
    if (!m.isTrashed()) return m;
  }
  return skapa ? foralder.createFolder(namn) : null;
}

function rubrik_(djup) {
  var B = DocumentApp.ParagraphHeading;
  return [B.HEADING2, B.HEADING3, B.HEADING4, B.HEADING5][Math.min(djup, 3)];
}

function fetRubrik_(tabell) {
  tabell.getRow(0).editAsText().setBold(true);
}

function antalFiler_(mappar) {
  var n = 0;
  for (var i = 0; i < mappar.length; i++) n += mappar[i].filer.length;
  return n;
}

function efterNamn_(a, b) {
  return String(a.namn).localeCompare(String(b.namn), 'sv', {numeric: true});
}

function tid_(d) {
  return d ? Utilities.formatDate(d, TIDSZON, 'yyyy-MM-dd HH:mm') : '–';
}

var TYPER = {
  'application/vnd.google-apps.document': 'Google-dokument',
  'application/vnd.google-apps.spreadsheet': 'Google-kalkylark',
  'application/vnd.google-apps.presentation': 'Google-presentation',
  'application/vnd.google-apps.form': 'Google-formulär',
  'application/vnd.google-apps.script': 'Apps Script',
  'application/vnd.google-apps.shortcut': 'Genväg',
  'application/pdf': 'PDF',
  'text/plain': 'Text',
  'text/markdown': 'Markdown',
  'application/json': 'JSON',
  'application/zip': 'Zip',
  'application/octet-stream': 'Fil'
};

function typ_(mime) {
  if (TYPER[mime]) return TYPER[mime];
  if (/^image\//.test(mime)) return 'Bild';
  if (/^video\//.test(mime)) return 'Video';
  if (/^audio\//.test(mime)) return 'Ljud';
  return mime || 'Fil';
}
