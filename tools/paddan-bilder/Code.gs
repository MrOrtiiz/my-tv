/**
 * Paddan-bilder (2026-12-18): bildspelet i Paddans skärmsläckare (tv/hemstyr.js, vilan) från en privat Drive-mapp.
 * Google Apps Script, webbapp i O.R.T.I.-kontot (kör som jag, alla med länken). Mappen delas aldrig: bara den som har
 * webbappens adress med nyckeln (k) får listan och bilderna. Adressen ligger i O.R.T.I.-valvet (hemma.bilder.url).
 *
 *   ?k=…&a=lista              {bilder: [{id, namn, tid}]}  bilderna i mappen, nyast först (cachas 5 min)
 *   ?k=…&a=bild&id=…          {id, typ, data}               bilden som JPEG i högst 1920 px (Drives förhandsbild,
 *                                                           så att även iPhonens HEIC fungerar), base64
 *   ?k=…&a=ladda              en sida för mobilen: välj bilder i telefonen och lägg dem i mappen
 *
 * Inställning (Projektinställningar → Skriptegenskaper): MAPP = mappens id, NYCKEL = en lång slumpad text.
 * Inga nycklar i repot: det här är bara koden.
 */
var CACHE_S = 300;

function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ''; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function mapp_() { return DriveApp.getFolderById(prop_('MAPP')); }
function ok_(e) { var n = prop_('NYCKEL'); return n && e && e.parameter && e.parameter.k === n; }

function doGet(e) {
  if (!ok_(e)) return json_({fel: 'nyckel'});
  var a = e.parameter.a || 'lista';
  if (a === 'lista') return json_({bilder: lista_()});
  if (a === 'bild') return json_(bild_(e.parameter.id));
  if (a === 'ladda') {
    var t = HtmlService.createTemplateFromFile('Ladda');
    t.k = e.parameter.k;
    return t.evaluate().setTitle('Bilder till Paddan').addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  return json_({fel: 'okänt'});
}

function lista_() {
  var c = CacheService.getScriptCache(), hit = c.get('lista');
  if (hit) return JSON.parse(hit);
  var it = mapp_().getFiles(), out = [];
  while (it.hasNext()) {
    var f = it.next(), typ = f.getMimeType() || '';
    if (typ.indexOf('image/') !== 0 || f.isTrashed()) continue;
    out.push({id: f.getId(), namn: f.getName(), tid: f.getDateCreated().getTime()});
  }
  out.sort(function (x, y) { return y.tid - x.tid; });
  try { c.put('lista', JSON.stringify(out), CACHE_S); } catch (err) {}
  return out;
}

function bild_(id) {
  if (!id) return {fel: 'id'};
  var f;
  try { f = DriveApp.getFileById(id); } catch (err) { return {fel: 'finns inte'}; }
  var i = f.getParents(), inne = false, mid = prop_('MAPP');
  while (i.hasNext()) if (i.next().getId() === mid) inne = true;
  if (!inne) return {fel: 'inte i mappen'};
  var tok = ScriptApp.getOAuthToken(), blob = null;
  try {
    var m = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + id + '?fields=thumbnailLink',
      {headers: {Authorization: 'Bearer ' + tok}, muteHttpExceptions: true});
    var link = JSON.parse(m.getContentText()).thumbnailLink;
    if (link) {
      var r = UrlFetchApp.fetch(link.replace(/=s\d+$/, '=s1920'), {headers: {Authorization: 'Bearer ' + tok}, muteHttpExceptions: true});
      if (r.getResponseCode() === 200) blob = r.getBlob();
    }
  } catch (err) {}
  if (!blob) {
    if (f.getSize() > 4 * 1024 * 1024) return {fel: 'för stor'};
    blob = f.getBlob();
  }
  return {id: id, typ: blob.getContentType() || 'image/jpeg', data: Utilities.base64Encode(blob.getBytes())};
}

/** Från sidan Ladda (google.script.run): en bild i taget, base64. */
function spara(k, namn, typ, data) {
  if (!prop_('NYCKEL') || k !== prop_('NYCKEL')) throw new Error('nyckel');
  if (String(typ).indexOf('image/') !== 0) throw new Error('inte en bild');
  var b = Utilities.newBlob(Utilities.base64Decode(data), typ, String(namn || 'bild').slice(0, 120));
  mapp_().createFile(b);
  CacheService.getScriptCache().remove('lista');
  return true;
}

/** Kör en gång i redigeraren: ger skriptet behörighet till Drive och nätet. */
function behorighet() { DriveApp.getRootFolder(); UrlFetchApp.fetch('https://www.google.com', {muteHttpExceptions: true}); }
