/**
 * HUL:s årshjul – skriptet för jobbets TV och O.R.T.I. Connect (kontor/arshjul.js).
 *
 * Läser och sparar filen hul-arshjul-tv.json i Drive, originalet till årshjulet. Ligger filen i en mapp som någon
 * annan delat med kontot: skriv mappens id i HUL_MAPP (bara i Google, inte i repot). Skriptet
 * körs som du, så filen kan vara privat: bara den som har webbappens adress kommer åt den. Håll adressen för dig själv
 * (den sparas bara på TV:n, aldrig i repot).
 *   GET  (?d=hul)          → {ok, hul: filen}
 *   POST {d: 'hul', ops}   → ändringarna sparas i filen (allt eller inget) → {ok, hul: den nya filen}
 * Ett ärende kan ha delmoment: steps = [{t: namn, d: klar}] (högst 20); då räknas totalt och klara ut ur dem.
 * Områdena (ringarna) ändras med kind 'ring': {op: 'set', kind: 'ring', item: {id, name, c}} (utan id = nytt område)
 * och {op: 'del', kind: 'ring', id} (bara tomma områden). Reglerna är desamma som i årshjulet i Claude.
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
var HUL_STATUS = ['', 'Ej påbörjad', 'Pågår', 'Väntar', 'Blockerad', 'Klar', 'Avbruten'];
// Mappens id (ur adressen i Drive) skrivs bara in i skriptet i Google, aldrig i repot. Tomt: filen söks på namnet i hela Drive.
var HUL_MAPP = '';

/** Den nyaste filen med namnet i mappen (originalet) och de äldre (kopior som kan tas bort). */
function hulFiles() {
  var it = HUL_MAPP ? DriveApp.getFolderById(HUL_MAPP).getFilesByName(HUL_FIL) : DriveApp.getFilesByName(HUL_FIL), all = [];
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
 *   {op: 'set' | 'del', kind: 'ring', ...}  områden
 * Allt eller inget: ett fel och filen lämnas som den var. Räknar upp rev.
 */
function hulApply(doc, ops, now) {
  if (!doc || doc.v !== 2) return {error: 'filen har fel format'};
  if (!Array.isArray(ops) || !ops.length || ops.length > 20) return {error: 'inga ändringar'};
  var acts = (doc.acts || []).slice(), ars = (doc.arenden || []).slice(), rings = {}, done = [], i, j, akm = Object.assign({}, doc.aktiviteter || {}), omr = Object.assign({}, doc.arendeOmrade || {});
  var rlist = (doc.rings || []).slice(), PAL = ['#D98CC8', '#C9B458', '#8FB8C9', '#B5A08A', '#9CC46E', '#E39A6B'];
  for (i = 0; i < rlist.length; i++) rings[rlist[i].id] = 1;
  function str(v, n) { return String(v === undefined || v === null ? '' : v).replace(/\r\n?/g, '\n').trim().slice(0, n); }
  function day(v) { v = str(v, 10); return /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v + 'T00:00:00Z')) ? v : ''; }
  function num(v) { v = Math.floor(+v || 0); return v < 0 ? 0 : v > 99 ? 99 : v; }
  function find(l, id) { for (var k = 0; k < l.length; k++) if (l[k].id === id) return k; return -1; }
  function newId() { return 'x' + now.getTime().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  for (i = 0; i < ops.length; i++) {
    var o = ops[i] || {}, kind = o.kind, l = kind === 'act' ? acts : kind === 'arende' ? ars : null;
    if (kind === 'serie') {   // återkommande aktiviteter: regeln blir en aktivitet per tillfälle, med samma serie-id
      if (o.op === 'del') {   // ta bort serien, eller från ett datum och framåt
        var sid = str(o.id, 20), sfrom = day(o.from), n0 = acts.length;
        if (!sid) return {error: 'serien saknas'};
        acts = acts.filter(function (a) { return !(a.serie === sid && (!sfrom || a.from >= sfrom)); });
        if (acts.length === n0) return {error: 'serien finns inte längre'};
        done.push('del'); continue;
      }
      if (o.op !== 'set' || !o.item) return {error: 'okänd ändring'};
      var sx = o.item, REP = {vecka: [0, 7], '2veckor': [0, 14], manad: [1, 0], kvartal: [3, 0], halvar: [6, 0], ar: [12, 0]}, step = REP[sx.rep];
      if (!step) return {error: 'okänt intervall'};
      var f0 = day(sx.from), t0 = day(sx.to) || f0, until = day(sx.until), sring = str(sx.ring, 20), stitle = str(sx.title, 80);
      if (!rings[sring]) return {error: 'okänt område'};
      if (!stitle) return {error: 'aktiviteten saknar namn'};
      if (!f0) return {error: 'startdatum saknas'};
      if (t0 < f0) return {error: 'slutdatum före startdatum'};
      if (t0.slice(0, 4) !== f0.slice(0, 4)) return {error: 'en aktivitet kan inte gå över årsskiftet'};
      if (!until || until < f0) return {error: 'till och med-datumet måste vara efter startdatumet'};
      var len = Math.round((Date.parse(t0 + 'T00:00:00Z') - Date.parse(f0 + 'T00:00:00Z')) / 864e5), sid2 = 's' + newId().slice(1), k2;
      var sbase = {ring: sring, title: stitle, label: str(sx.label, 22) || stitle.slice(0, 22), note: str(sx.note, 600), status: sx.status === 'fast' ? 'fast' : 'forslag'};
      for (k2 = 0; k2 < 60; k2++) {
        var s0 = new Date(f0 + 'T00:00:00Z');
        if (step[0]) {   // månader: samma dag i månaden, eller sista dagen om månaden är kortare
          var dd = s0.getUTCDate(); s0.setUTCDate(1); s0.setUTCMonth(s0.getUTCMonth() + step[0] * k2);
          s0.setUTCDate(Math.min(dd, new Date(Date.UTC(s0.getUTCFullYear(), s0.getUTCMonth() + 1, 0)).getUTCDate()));
        } else s0.setUTCDate(s0.getUTCDate() + step[1] * k2);
        var fs = s0.toISOString().slice(0, 10);
        if (fs > until) break;
        var es = new Date(s0.getTime() + len * 864e5).toISOString().slice(0, 10);
        if (es.slice(0, 4) !== fs.slice(0, 4)) es = fs.slice(0, 4) + '-12-31';   // ett tillfälle slutar senast vid årsskiftet
        acts.push({id: sid2 + '-' + k2, ring: sbase.ring, from: fs, to: es, title: sbase.title, label: sbase.label, note: sbase.note, status: sbase.status, serie: sid2, rep: String(sx.rep)});
      }
      if (k2 >= 60) return {error: 'högst 60 tillfällen i en serie – välj ett tidigare till och med-datum'};
      done.push(sid2); continue;
    }
    if (kind === 'ring') {   // områden (ringarna i hjulet)
      var k = -1, rid = str(o.op === 'del' ? o.id : (o.item || {}).id, 20);
      for (j = 0; j < rlist.length; j++) if (rlist[j].id === rid) k = j;
      if (rid && k < 0) return {error: 'området finns inte längre'};
      if (o.op === 'del') {
        if (k < 0) return {error: 'området finns inte längre'};
        if (rlist.length <= 1) return {error: 'minst ett område måste finnas'};
        for (j = 0; j < acts.length; j++) if (acts[j].ring === rid && String(acts[j].id).indexOf('auto-') !== 0) return {error: 'området har aktiviteter – flytta eller ta bort dem först'};
        for (var oa in omr) if (omr[oa] === rid) return {error: 'ett ärende har området – byt område på ärendet först'};
        rlist.splice(k, 1); delete rings[rid]; done.push('del'); continue;
      }
      if (o.op !== 'set' || !o.item) return {error: 'okänd ändring'};
      var rn = str(o.item.name, 40), rc = /^#[0-9A-Fa-f]{6}$/.test(String(o.item.c || '')) ? String(o.item.c) : '';
      if (!rn) return {error: 'området saknar namn'};
      for (j = 0; j < rlist.length; j++) if (j !== k && String(rlist[j].name).toLowerCase() === rn.toLowerCase()) return {error: rn + ' finns redan'};
      if (k >= 0) { rlist[k] = {id: rid, name: rn, c: rc || rlist[k].c}; done.push(rid); continue; }
      if (rlist.length >= 8) return {error: 'högst 8 områden'};
      var base = rn.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 12) || 'omrade', nid = base, q4 = 2;
      while (rings[nid]) nid = base + (q4++);
      rlist.push({id: nid, name: rn, c: rc || PAL[rlist.length % PAL.length]}); rings[nid] = 1; done.push(nid); continue;
    }
    if (!l) return {error: 'okänd sorts ändring'};
    if (o.op === 'del') {
      j = find(l, str(o.id, 60));
      if (j < 0) return {error: 'finns inte längre'};
      if (kind === 'arende') { delete akm[l[j].id]; delete omr[l[j].id]; }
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
      if (at >= 0 && l[at].serie) { it.serie = str(l[at].serie, 20); it.rep = str(l[at].rep, 10); }   // ett tillfälle i en serie behåller serien
    } else {
      var p = Math.floor(+x.prio || 0), steps = [], nd = 0;
      if (Array.isArray(x.steps)) for (var q = 0; q < x.steps.length && steps.length < 20; q++) {
        var sq = x.steps[q] || {}, tq = str(sq.t, 80);
        if (tq) { steps.push({t: tq, d: sq.d === true}); if (sq.d === true) nd++; }
      }
      var ak = null;
      if (Array.isArray(x.akts)) {   // aktiviteter med ansvarig, datum, status och beskrivning; delmomenten följer dem
        ak = []; steps = []; nd = 0;
        for (var q2 = 0; q2 < x.akts.length && ak.length < 20; q2++) {
          var a2 = x.akts[q2] || {}, t2 = str(a2.t, 80), s2 = HUL_STATUS.indexOf(a2.status) >= 0 ? a2.status : '';
          if (!t2) continue;
          var d2 = day(a2.date), u2 = day(a2.to); if (!d2 || u2 <= d2 || u2.slice(0, 4) !== d2.slice(0, 4)) u2 = '';
          ak.push({t: t2, owner: str(a2.owner, 40), date: d2, to: u2, status: s2, desc: str(a2.desc, 600)});
          steps.push({t: t2, d: s2 === 'Klar'}); if (s2 === 'Klar') nd++;
        }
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
      if (ak) { if (ak.length) akm[it.id] = ak; else delete akm[it.id]; }
      if (x.ring !== undefined) { var rg2 = str(x.ring, 20); if (rg2 && rings[rg2]) omr[it.id] = rg2; else delete omr[it.id]; }
    }
    if (at >= 0) l[at] = it; else l.push(it);
    done.push(it.id);
  }
  // Ärendenas aktiviteter med datum och ett område ritas i hjulet (id auto-…); de räknas om vid varje sparning
  acts = acts.filter(function (a) { return String(a.id).indexOf('auto-') !== 0; });
  for (i = 0; i < ars.length; i++) {
    var A = ars[i], rg3 = omr[A.id], L3 = akm[A.id] || [];
    if (!rg3 || !rings[rg3]) continue;
    for (j = 0; j < L3.length; j++) {
      var B = L3[j]; if (!B.date) continue;
      acts.push({id: 'auto-' + A.id + '-' + j, ring: rg3, from: B.date, to: B.to || B.date, title: (A.code + ' ' + B.t).slice(0, 80),
        label: B.t.slice(0, 22), note: B.desc || '', status: 'fast', auto: A.id});
    }
  }
  doc.acts = acts;
  doc.arenden = ars;
  doc.aktiviteter = akm;
  doc.rings = rlist;
  doc.arendeOmrade = omr;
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
