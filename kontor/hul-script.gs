/**
 * HUL:s årshjul – skriptet för jobbets TV och O.R.T.I. Connect (kontor/arshjul.js).
 *
 * Läser och sparar filen hul-arshjul-tv.json i din Google Drive (mappen Claude), originalet till årshjulet. Skriptet
 * körs som du, så filen kan vara privat: bara den som har webbappens adress kommer åt den. Håll adressen för dig själv
 * (den sparas bara på TV:n, aldrig i repot).
 *   GET  (?d=hul)          → {ok, hul: filen}
 *   POST {d: 'hul', ops}   → ändringarna sparas i filen (allt eller inget) → {ok, hul: den nya filen}
 * Ett ärende kan ha delmoment: steps = [{t: namn, d: klar}] (högst 20); då räknas totalt och klara ut ur dem.
 * Skriptet tar den nyaste filen med namnet och lägger äldre kopior i papperskorgen när det sparar. Årshjulet i Claude
 * sparar i samma fil.
 *
 * Så här (en gång), inloggad som kontot som äger filen (yuri@ortiz.se):
 * 1. script.google.com → Nytt projekt. Döp det till "HUL årshjul". Ta bort det som står i Code.gs, klistra in hela den
 *    här filen och spara.
 * 2. Välj funktionen testHul överst och tryck Kör. Godkänn åtkomsten till Drive (Google varnar för att appen inte är
 *    verifierad: det är ditt eget skript, välj Avancerat → Gå till …). I Körningsloggen ska antalet aktiviteter och
 *    ärenden stå.
 * 3. Driftsätt → Ny driftsättning → kugghjulet → Webbapp. "Kör som": Jag. "Vem har åtkomst": Alla. Driftsätt.
 * 4. Kopiera webbappens URL (slutar på /exec). I O.R.T.I. Connect: fliken O.R.T.I. → Årshjul · HUL → Årshjulslänk,
 *    klistra in och Spara. TV:n provar länken innan den sparas.
 *
 * Ändrar du skriptet senare: Driftsätt → Hantera driftsättningar → pennan → Version: Ny version, så behåller länken
 * samma adress.
 */

function doGet(e) {
  try {
    return out(hulRead());
  } catch (err) {
    return out({error: String(err && err.message || err)});
  }
}

// MARK: - HUL:s årshjul (kontor/arshjul.js och O.R.T.I. Connect)

var HUL_FIL = 'hul-arshjul-tv.json';
var HUL_STATUS = ['', 'Ej påbörjad', 'Pågår', 'Klar'];

/** Den nyaste filen med namnet (originalet) och de äldre (kopior som kan tas bort). */
function hulFiles() {
  var it = DriveApp.getFilesByName(HUL_FIL), all = [];
  while (it.hasNext()) { var x = it.next(); if (!x.isTrashed()) all.push(x); }
  all.sort(function (a, b) { return b.getLastUpdated() - a.getLastUpdated(); });
  return {file: all[0] || null, older: all.slice(1)};
}

function hulRead() {
  var r = hulFiles();
  if (!r.file) return {error: 'hittar inte ' + HUL_FIL + ' i Drive'};
  return {ok: true, hul: JSON.parse(r.file.getBlob().getDataAsString('UTF-8'))};
}

/** En eller flera ändringar från TV:n (som fått dem från mobilen): {d: 'hul', ops: [...]}. Svaret är hela filen. */
function doPost(e) {
  try {
    var b = JSON.parse(e && e.postData && e.postData.contents || '{}');
    if (b.d !== 'hul') return out({error: 'okänd begäran'});
    return out(hulWrite(b.ops));
  } catch (err) {
    return out({error: String(err && err.message || err)});
  }
}

function hulWrite(ops) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var r = hulFiles();
    if (!r.file) return {error: 'hittar inte ' + HUL_FIL + ' i Drive'};
    var doc = JSON.parse(r.file.getBlob().getDataAsString('UTF-8'));
    var res = hulApply(doc, ops, new Date());
    if (res.error) return res;
    r.file.setContent(JSON.stringify(doc));
    for (var i = 0; i < r.older.length; i++) { try { r.older[i].setTrashed(true); } catch (e2) {} }
    return {ok: true, hul: doc, done: res.done};
  } finally {
    lock.releaseLock();
  }
}

/**
 * Ändringarna, kontrollerade fält för fält (samma regler som årshjulet i Claude):
 *   {op: 'set', kind: 'arende' | 'act', item: {...}}  ny (utan id) eller ändrad
 *   {op: 'del', kind: 'arende' | 'act', id: '...'}
 * Allt eller inget: ett fel och filen lämnas som den var. Räknar upp rev.
 */
function hulApply(doc, ops, now) {
  if (!doc || doc.v !== 2) return {error: 'filen har fel format'};
  if (!Array.isArray(ops) || !ops.length || ops.length > 20) return {error: 'inga ändringar'};
  var acts = (doc.acts || []).slice(), ars = (doc.arenden || []).slice(), rings = {}, done = [], i, j;
  for (i = 0; i < (doc.rings || []).length; i++) rings[doc.rings[i].id] = 1;
  function str(v, n) { return String(v === undefined || v === null ? '' : v).replace(/\r\n?/g, '\n').trim().slice(0, n); }
  function day(v) { v = str(v, 10); return /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v + 'T00:00:00Z')) ? v : ''; }
  function num(v) { v = Math.floor(+v || 0); return v < 0 ? 0 : v > 99 ? 99 : v; }
  function find(l, id) { for (var k = 0; k < l.length; k++) if (l[k].id === id) return k; return -1; }
  function newId() { return 'x' + now.getTime().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  for (i = 0; i < ops.length; i++) {
    var o = ops[i] || {}, kind = o.kind, l = kind === 'act' ? acts : kind === 'arende' ? ars : null;
    if (!l) return {error: 'okänd sorts ändring'};
    if (o.op === 'del') {
      j = find(l, str(o.id, 60));
      if (j < 0) return {error: 'finns inte längre'};
      l.splice(j, 1);
      done.push('del');
      continue;
    }
    if (o.op !== 'set' || !o.item) return {error: 'okänd ändring'};
    var x = o.item, id = str(x.id, 60), at = id ? find(l, id) : -1, it;
    if (id && at < 0) return {error: 'finns inte längre'};
    if (kind === 'act') {
      it = {id: id || newId(), ring: str(x.ring, 20), from: day(x.from), to: day(x.to), title: str(x.title, 80),
        label: str(x.label, 22), note: str(x.note, 600), status: x.status === 'fast' ? 'fast' : 'forslag'};
      if (!rings[it.ring]) return {error: 'okänt område'};
      if (!it.title) return {error: 'aktiviteten saknar namn'};
      if (!it.from) return {error: 'startdatum saknas'};
      if (!it.to) it.to = it.from;
      if (it.to < it.from) return {error: 'slutdatum före startdatum'};
      if (it.to.slice(0, 4) !== it.from.slice(0, 4)) return {error: 'en aktivitet kan inte gå över årsskiftet'};
      if (!it.label) it.label = it.title.slice(0, 22);
    } else {
      var p = Math.floor(+x.prio || 0), steps = [], nd = 0;
      // Delmomenten: högst 20, namn och klar. Finns de räknas totalt och klara ut ur dem.
      if (Array.isArray(x.steps)) for (var q = 0; q < x.steps.length && steps.length < 20; q++) {
        var sq = x.steps[q] || {}, tq = str(sq.t, 80);
        if (tq) { steps.push({t: tq, d: sq.d === true}); if (sq.d === true) nd++; }
      }
      it = {id: id, code: str(x.code, 20), title: str(x.title, 140), desc: str(x.desc, 2000), owner: str(x.owner, 40),
        status: HUL_STATUS.indexOf(x.status) >= 0 ? x.status : '', total: steps.length ? steps.length : num(x.total),
        done: steps.length ? nd : num(x.done), steps: steps, reg: day(x.reg), prio: p >= 1 && p <= 4 ? p : null, dl: day(x.dl)};
      if (!/^[0-9A-Za-zÅÄÖåäö._-]{1,20}$/.test(it.code)) return {error: 'ärende-id saknas eller har konstiga tecken'};
      if (!it.title) return {error: 'ärendet saknar rubrik'};
      if (it.done > it.total) return {error: 'fler klara delmoment än totalt'};
      for (j = 0; j < ars.length; j++) if (ars[j].code === it.code && ars[j].id !== id) return {error: it.code + ' finns redan'};
      if (!it.id) it.id = it.code;
      if (!id && find(ars, it.id) >= 0) it.id = newId();
    }
    if (at >= 0) l[at] = it; else l.push(it);
    done.push(it.id);
  }
  doc.acts = acts;
  doc.arenden = ars;
  doc.rev = (+doc.rev || 0) + 1;
  doc.at = now.toISOString();
  doc.by = 'tv';
  return {ok: true, done: done};
}

/** Kör i redigeraren för att se vad årshjulet på TV:n får. */
function testHul() {
  var r = hulRead();
  if (r.error) { Logger.log(r.error); return; }
  Logger.log('Version ' + r.hul.rev + ' (' + r.hul.at + '): ' + (r.hul.acts || []).length + ' aktiviteter, ' + (r.hul.arenden || []).length + ' ärenden');
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
