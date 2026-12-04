// Provar mappkarta.gs mot en låtsad Google Drive (DriveApp, DocumentApp, ScriptApp m.fl.).
// Kör: node tools/orti-konto/test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';

const kod = fs.readFileSync(new URL('./mappkarta.gs', import.meta.url), 'utf8');
let ok = 0;
const prov = (namn, fn) => { fn(); ok++; console.log('✓ ' + namn); };

function iter(lista) { let i = 0; return {hasNext: () => i < lista.length, next: () => lista[i++]}; }

function miljo() {
  let nr = 0, klocka = Date.parse('2026-12-04T12:00:00Z');
  const tid = () => new Date(klocka += 60000);
  const alla = {};
  class Fil {
    constructor(namn, mime, foralder) {
      this.id = 'f' + (++nr); this.namn = namn; this.mime = mime; this.beskr = ''; this.foralder = foralder;
      this.andrad = tid(); this.trash = false; alla[this.id] = this;
    }
    getId() { return this.id; } getName() { return this.namn; } getMimeType() { return this.mime; }
    getUrl() { return 'https://drive/' + this.id; } getLastUpdated() { return this.andrad; }
    getDescription() { return this.beskr || null; } setDescription(d) { this.beskr = d; this.andrad = tid(); return this; }
    isTrashed() { return this.trash; }
    moveTo(m) { this.foralder.filer = this.foralder.filer.filter(f => f !== this); m.filer.push(this); this.foralder = m; }
  }
  class Mapp {
    constructor(namn) { this.id = 'm' + (++nr); this.namn = namn; this.beskr = ''; this.mappar = []; this.filer = [];
      this.andrad = tid(); this.trash = false; alla[this.id] = this; }
    getId() { return this.id; } getName() { return this.namn; } getUrl() { return 'https://drive/' + this.id; }
    getLastUpdated() { return this.andrad; } isTrashed() { return this.trash; }
    getDescription() { return this.beskr || null; } setDescription(d) { this.beskr = d; return this; }
    getFolders() { return iter(this.mappar); } getFiles() { return iter(this.filer); }
    getFoldersByName(n) { return iter(this.mappar.filter(m => m.namn === n)); }
    createFolder(n) { const m = new Mapp(n); this.mappar.push(m); return m; }
    fil(namn, mime) { const f = new Fil(namn, mime, this); this.filer.push(f); return f; }
  }
  const rot = new Mapp('Min enhet');
  const docs = {};
  class Text {
    constructor(o) { this.o = o; }
    setLinkUrl(u) { this.o.lank = u; return this; } setBold(b) { this.o.fet = b; return this; }
  }
  class Stycke {
    constructor(text, typ) { this.text = text; this.typ = typ; }
    setHeading(h) { this.rubrik = h; return this; } setLinkUrl(u) { this.lank = u; return this; }
    setNestingLevel(n) { this.niva = n; return this; } editAsText() { return new Text(this); }
  }
  class Tabell {
    constructor(rader) { this.typ = 'tabell'; this.rader = rader.map(r => r.map(c => ({text: c}))); }
    getRow(i) { const rad = this.rader[i]; return {getCell: j => ({editAsText: () => new Text(rad[j])}),
      editAsText: () => new Text(rad)}; }
  }
  class Kropp {
    constructor() { this.innehall = []; }
    clear() { this.innehall = []; return this; }
    appendParagraph(t) { const s = new Stycke(t, 'stycke'); this.innehall.push(s); return s; }
    appendListItem(t) { const s = new Stycke(t, 'punkt'); this.innehall.push(s); return s; }
    appendTable(r) { const t = new Tabell(r); this.innehall.push(t); return t; }
  }
  class Dok {
    constructor(namn) { this.namn = namn; this.kropp = new Kropp(); this.skrivningar = 0;
      this.fil = rot.fil(namn, 'application/vnd.google-apps.document'); docs[this.fil.id] = this; }
    getId() { return this.fil.id; } getUrl() { return 'https://docs/' + this.fil.id; }
    getBody() { return this.kropp; } saveAndClose() { this.skrivningar++; }
  }
  const props = {};
  const triggers = [];
  const mejl = [];
  const H = {TITLE: 'T', HEADING1: 'H1', HEADING2: 'H2', HEADING3: 'H3', HEADING4: 'H4', HEADING5: 'H5'};
  const ctx = {
    DriveApp: {
      getRootFolder: () => rot,
      getFolderById: id => alla[id],
      getFileById: id => alla[id]
    },
    DocumentApp: {
      create: n => new Dok(n),
      openById: id => { if (!docs[id] || alla[id].trash) throw new Error('saknas'); return docs[id]; },
      ParagraphHeading: H
    },
    PropertiesService: {getScriptProperties: () => ({
      getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); }
    })},
    ScriptApp: {
      getProjectTriggers: () => triggers.slice(),
      deleteTrigger: t => triggers.splice(triggers.indexOf(t), 1),
      newTrigger: fn => ({timeBased: () => ({everyMinutes: n => ({create: () => {
        const t = {fn, n, getHandlerFunction: () => fn}; triggers.push(t); return t; }})})})
    },
    Utilities: {
      DigestAlgorithm: {MD5: 'md5'}, Charset: {UTF_8: 'utf8'},
      computeDigest: (a, s) => [...crypto.createHash('md5').update(s, 'utf8').digest()],
      base64Encode: b => Buffer.from(b).toString('base64'),
      formatDate: (d, tz, f) => new Intl.DateTimeFormat('sv-SE', {timeZone: tz, year: 'numeric', month: '2-digit',
        day: '2-digit', hour: '2-digit', minute: '2-digit'}).format(d)
    },
    MailApp: {sendEmail: (till, amne, text) => mejl.push({till, amne, text})},
    Session: {getEffectiveUser: () => ({getEmail: () => 'orti@test'})},
    Logger: {log: () => {}}
  };
  vm.createContext(ctx);
  vm.runInContext(kod, ctx);
  return {ctx, rot, docs, props, triggers, mejl, alla, tid};
}

const textAv = dok => dok.kropp.innehall.map(b => b.typ === 'tabell'
  ? b.rader.map(r => r.map(c => c.text).join(' | ')).join('\n') : b.text).join('\n');

const m = miljo();
const r1 = m.ctx.installera();
const orti = m.rot.mappar.find(x => x.namn === 'O.R.T.I.');
const sok = (mapp, vag) => vag.split('/').reduce((a, n) => a.mappar.find(x => x.namn === n), mapp);
const dok = Object.values(m.docs)[0];

prov('installera skapar O.R.T.I. med hela strukturen', () => {
  assert.ok(orti);
  for (const [vag] of m.ctx.STRUKTUR) assert.ok(sok(orti, vag), 'saknas: ' + vag);
  assert.equal(r1.mappar, m.ctx.STRUKTUR.length + 1);
});

prov('beskrivningarna sätts med raden Kopplad till', () => {
  const b = sok(orti, '05 Servrar/Mac mini').beskr;
  assert.match(b, /^Uppsättningen av Mac minin/);
  assert.match(b, /\nKopplad till: O\.R\.T\.I\. Core, proxy\/hem\/$/);
  assert.ok(!/Kopplad till/.test(sok(orti, '99 Arkiv').beskr), 'tom koppling ska inte ge en rad');
});

prov('Mappkartan ligger i 00 Start här och har en beskrivning', () => {
  const start = sok(orti, '00 Start här');
  assert.equal(start.filer.length, 1);
  assert.equal(start.filer[0].mime, 'application/vnd.google-apps.document');
  assert.ok(start.filer[0].beskr.length > 20);
});

prov('en utlösare var 15:e minut, inga dubbletter vid ny installation', () => {
  m.ctx.installera();
  const u = m.triggers.filter(t => t.fn === 'uppdatera');
  assert.equal(u.length, 1);
  assert.equal(u[0].n, 15);
});

prov('installera igen skriver inte över en ändrad beskrivning och skapar inga dubbletter', () => {
  sok(orti, '09 Spel').beskr = 'Min egen text';
  m.ctx.installera();
  assert.equal(sok(orti, '09 Spel').beskr, 'Min egen text');
  assert.equal(orti.mappar.filter(x => x.namn === '09 Spel').length, 1);
  assert.equal(m.rot.mappar.filter(x => x.namn === 'O.R.T.I.').length, 1);
  assert.equal(Object.keys(m.docs).length, 1, 'bara en Mappkarta');
});

prov('kartan visar alla mappar, kopplingar och detaljer', () => {
  const t = textAv(dok);
  assert.match(t, /^Mappkartan – O\.R\.T\.I\./);
  assert.match(t, /22 mappar och 1 filer/);
  for (const [vag] of m.ctx.STRUKTUR) assert.ok(t.includes('O.R.T.I. / ' + vag.split('/').join(' / ')), vag);
  assert.match(t, /Kopplad till \| Mappar/);
  assert.match(t, /orti-valv, webb\/valv\.js|orti-valv \| O\.R\.T\.I\. \/ 02 Säkerhetskopior \/ Valvet/);
  assert.ok(!/Saknar beskrivning/.test(t));
});

prov('trädet i "Alla mappar" har rätt nivåer och länkar', () => {
  const punkter = dok.kropp.innehall.filter(b => b.typ === 'punkt');
  const mac = punkter.find(p => p.text === 'Mac mini');
  assert.equal(mac.niva, 2);
  assert.equal(mac.lank, 'https://drive/' + sok(orti, '05 Servrar/Mac mini').id);
});

prov('utan ändringar skrivs kartan inte om', () => {
  const fore = dok.skrivningar;
  const r = m.ctx.uppdatera();
  assert.equal(r.andrad, false);
  assert.equal(dok.skrivningar, fore);
});

prov('en ny mapp utan beskrivning: kartan uppdateras, listas under Saknar beskrivning, ett mejl', () => {
  const ny = sok(orti, '06 Hemmet').createFolder('Kameror');
  const r = m.ctx.uppdatera();
  assert.equal(r.andrad, true);
  assert.deepEqual([...r.nya], ['O.R.T.I. / 06 Hemmet / Kameror']);
  const t = textAv(dok);
  assert.match(t, /Saknar beskrivning \(1\)/);
  assert.match(t, /Beskrivning saknas – skriv en i Drive/);
  assert.equal(m.mejl.length, 1);
  assert.match(m.mejl[0].amne, /ny mapp/);
  assert.match(m.mejl[0].text, /06 Hemmet \/ Kameror  – saknar beskrivning/);
  assert.equal(m.mejl[0].till, 'orti@test');
  ny.beskr = 'Klipp från kamerorna.\nKopplad till: Home Assistant';
});

prov('en beskrivning som läggs till syns, och samma koppling samlas i indexet', () => {
  const r = m.ctx.uppdatera();
  assert.equal(r.andrad, true);
  assert.equal(m.mejl.length, 1, 'inget nytt mejl för en känd mapp');
  const t = textAv(dok);
  assert.ok(!/Saknar beskrivning/.test(t));
  const tabell = dok.kropp.innehall.find(b => b.typ === 'tabell' && b.rader[0][0].text === 'Kopplad till');
  const ha = tabell.rader.find(rad => rad[0].text === 'Home Assistant');
  assert.match(ha[1].text, /06 Hemmet \/ Home Assistant\nO\.R\.T\.I\. \/ 06 Hemmet \/ Kameror/);
});

prov('filer visas med typ, beskrivning och länk; papperskorgen räknas inte', () => {
  const kod = sok(orti, '02 Säkerhetskopior/Kod (nattlig)');
  kod.fil('ÅTERSTÄLL – läs mig.txt', 'text/plain').setDescription('Så återställer du repot.');
  kod.fil('my-tv-2026-12-04.bundle', 'application/octet-stream');
  kod.fil('gammal.bundle', 'application/octet-stream').trash = true;
  m.ctx.uppdatera();
  const tabeller = dok.kropp.innehall.filter(b => b.typ === 'tabell' && b.rader[0][0].text === 'Fil');
  const t = tabeller.find(x => x.rader.some(r => r[0].text.startsWith('ÅTERSTÄLL')));
  assert.equal(t.rader.length, 3);
  assert.equal(t.rader[1][0].text, 'my-tv-2026-12-04.bundle');
  assert.equal(t.rader[1][3].text, '–');
  assert.equal(t.rader[2][1].text, 'Text');
  assert.equal(t.rader[2][3].text, 'Så återställer du repot.');
  assert.match(t.rader[2][0].lank, /^https:\/\/drive\/f/);
  assert.equal(t.rader[0].fet, true, 'rubrikraden fet');
  assert.ok(!textAv(dok).includes('gammal.bundle'));
});

prov('nytt namn på en mapp ändrar kartan', () => {
  sok(orti, '99 Arkiv').namn = '99 Gammalt';
  const r = m.ctx.uppdatera();
  assert.equal(r.andrad, true);
  assert.ok(textAv(dok).includes('O.R.T.I. / 99 Gammalt'));
});

prov('raderad Mappkarta: installera skapar en ny', () => {
  const gammal = Object.values(m.docs)[0];
  gammal.fil.trash = true;
  m.ctx.installera();
  assert.equal(Object.keys(m.docs).length, 2);
  assert.notEqual(m.props.karta, gammal.getId());
});

prov('Mappkartan i papperskorgen: nästa uppdatering skapar en ny', () => {
  const nu = m.docs[m.props.karta];
  nu.fil.trash = true;
  sok(orti, '09 Spel').createFolder('Ö-ruset');
  m.ctx.uppdatera();
  assert.equal(Object.keys(m.docs).length, 3);
  assert.notEqual(m.props.karta, nu.getId());
  assert.ok(textAv(m.docs[m.props.karta]).includes('09 Spel / Ö-ruset'));
});

prov('las_ tål tomt, Windows-radslut och dubbletter', () => {
  const l = m.ctx.las_('Rad ett\r\n\r\nrad två\nKOPPLAD TILL: A, B ,A,\n');
  assert.equal(l.vad, 'Rad ett rad två');
  assert.deepEqual([...l.kopplad], ['A', 'B']);
  assert.equal(m.ctx.las_(null).vad, '');
});

prov('mappar sorteras som 00, 01 … 99 och 2 före 10', () => {
  const s = ['10 X', '2 Y', '01 Z'].map(namn => ({namn})).sort(m.ctx.efterNamn_).map(x => x.namn);
  assert.deepEqual(s, ['01 Z', '2 Y', '10 X']);
});

prov('inga nycklar eller e-postadresser i skriptet', () => {
  assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(kod), 'e-postadress i koden');
  assert.ok(!/sk-ant-|AIza|ghp_/.test(kod), 'nyckel i koden');
});

console.log(`\n${ok} av ${ok} gick igenom.`);
