// Årshjulsskriptets ändringar i HUL:s årshjul (hulApply i kontor/hul-script.gs), utan Google: node tools/office/hul_script_test.js
var fs = require('fs'), vm = require('vm');
var ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../../kontor/hul-script.gs', 'utf8'), ctx);
var ok = 0, bad = 0;
function rec(name, cond, note) { if (cond) ok++; else bad++; console.log((cond ? '✓ ' : '✗ ') + name + (cond || note === undefined ? '' : '  — ' + JSON.stringify(note))); }
function doc() {
  return {v: 2, rev: 4, rings: [{id: 'drift', name: 'Drift', c: '#7FA6DE'}, {id: 'lager', name: 'Lager', c: '#E0A95C'}],
    acts: [{id: 'a1', ring: 'drift', from: '2027-01-01', to: '2027-01-31', title: 'Releaseplan', label: 'Release', note: '', status: 'forslag'}],
    arenden: [{id: 'HUL-001', code: 'HUL-001', title: 'Kryckor', desc: '', owner: '', status: '', total: 1, done: 0, reg: '2026-08-27', prio: 4, dl: ''}]};
}
var now = new Date('2026-12-02T12:00:00Z'), d, r;

d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'arende', item: {id: 'HUL-001', code: 'HUL-001', title: 'Kryckor', owner: 'Yuri', status: 'Pågår', total: 2, done: 1, prio: 2, dl: '2026-12-20'}}], now);
rec('Ändra ett ärende: ansvarig, status, delmoment, prio och deadline', r.ok && d.arenden[0].owner === 'Yuri' && d.arenden[0].status === 'Pågår' && d.arenden[0].done === 1 && d.arenden[0].prio === 2 && d.arenden[0].dl === '2026-12-20', d.arenden[0]);
rec('Versionen räknas upp och ändringen märks som TV:ns', d.rev === 5 && d.by === 'tv' && d.at === now.toISOString(), [d.rev, d.by]);

d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'arende', item: {code: 'HUL-015', title: 'Nytt ärende', status: 'Ej påbörjad'}}], now);
rec('Nytt ärende får koden som id', r.ok && d.arenden.length === 2 && d.arenden[1].id === 'HUL-015', d.arenden[1]);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'arende', item: {code: 'HUL-001', title: 'Dubblett'}}], now);
rec('Samma ärende-id två gånger godtas inte', !!r.error && d.arenden.length === 1 && d.rev === 4, r);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'arende', item: {id: 'HUL-001', code: 'HUL-001', title: 'X', total: 1, done: 3}}], now);
rec('Fler klara delmoment än totalt godtas inte', !!r.error, r);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'arende', item: {id: 'HUL-001', code: 'HUL-001', title: 'X', status: 'Kanske'}}], now);
rec('Okänd status blir "ingen status"', r.ok && d.arenden[0].status === '', d.arenden[0].status);
d = doc(); r = ctx.hulApply(d, [{op: 'del', kind: 'arende', id: 'HUL-001'}], now);
rec('Ta bort ett ärende', r.ok && d.arenden.length === 0);
d = doc(); r = ctx.hulApply(d, [{op: 'del', kind: 'arende', id: 'HUL-999'}], now);
rec('Ta bort något som inte finns: fel, inget ändras', !!r.error && d.rev === 4);

d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'act', item: {ring: 'lager', from: '2027-11-15', to: '2027-12-10', title: 'Inventering', status: 'fast'}}], now);
rec('Ny aktivitet: id skapas, kort namn från titeln', r.ok && d.acts.length === 2 && /^x/.test(d.acts[1].id) && d.acts[1].label === 'Inventering' && d.acts[1].status === 'fast', d.acts[1]);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'act', item: {id: 'a1', ring: 'drift', from: '2027-12-20', to: '2028-01-10', title: 'X'}}], now);
rec('Aktivitet över årsskiftet godtas inte', !!r.error && d.acts[0].from === '2027-01-01', r);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'act', item: {id: 'a1', ring: 'okänd', from: '2027-01-01', title: 'X'}}], now);
rec('Okänt område godtas inte', !!r.error, r);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'act', item: {id: 'a1', ring: 'drift', from: '2027-02-01', to: '2027-01-01', title: 'X'}}], now);
rec('Slutdatum före startdatum godtas inte', !!r.error, r);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'act', item: {ring: 'drift', from: '2027-02-01', title: 'OK'}}, {op: 'del', kind: 'act', id: 'finnsinte'}], now);
rec('Allt eller inget: ett fel och inget av det sparas', !!r.error && d.acts.length === 1 && d.rev === 4, r);
d = doc(); d.v = 1; r = ctx.hulApply(d, [{op: 'del', kind: 'act', id: 'a1'}], now);
rec('Fel format på filen: inget ändras', !!r.error, r);

d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'arende', item: {id: 'HUL-001', code: 'HUL-001', title: 'Kryckor', total: 9, done: 9,
  steps: [{t: 'Inventera lagret', d: true}, {t: '  ', d: true}, {t: 'Beställ nya', d: false}, {t: 'Informera förskrivare'}]}}], now);
var a1 = d.arenden[0];
rec('Delmoment: namn och klar sparas, tomma hoppas över, antalet räknas ut (1 av 3)', r.ok && a1.steps.length === 3 && a1.total === 3 && a1.done === 1 && a1.steps[0].d === true && a1.steps[2].d === false, a1);
var many = []; for (var q = 0; q < 30; q++) many.push({t: 'Steg ' + q + ' ' + new Array(200).join('x'), d: false});
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'arende', item: {id: 'HUL-001', code: 'HUL-001', title: 'Kryckor', steps: many}}], now);
rec('Delmoment: högst 20, högst 80 tecken var', r.ok && d.arenden[0].steps.length === 20 && d.arenden[0].steps[0].t.length === 80, d.arenden[0].steps.length);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'arende', item: {id: 'HUL-001', code: 'HUL-001', title: 'Kryckor', total: 4, done: 2}}], now);
rec('Utan delmoment gäller antalen som förut', r.ok && d.arenden[0].total === 4 && d.arenden[0].done === 2 && d.arenden[0].steps.length === 0, d.arenden[0]);

// Områden (ringarna i hjulet)
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'ring', item: {id: '', name: 'Ledighet och bemanning', c: '#D98CC8'}}], now);
rec('Nytt område: id ur namnet, sist i listan', r.ok && d.rings.length === 3 && d.rings[2].id === 'ledighetochb' && d.rings[2].c === '#D98CC8' && d.rev === 5, d.rings);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'ring', item: {name: 'Ny ring'}}, {op: 'set', kind: 'act', item: {ring: 'nyring', from: '2027-03-01', title: 'I nya ringen'}}], now);
rec('En aktivitet kan läggas i ett nytt område i samma ändring', r.ok && d.acts.length === 2 && d.acts[1].ring === 'nyring', r);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'ring', item: {name: 'Ny'}}], now);
rec('Nytt område utan färg får en färg ur paletten', r.ok && /^#[0-9A-F]{6}$/.test(d.rings[2].c), d.rings[2]);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'ring', item: {id: 'lager', name: 'Lager & inventering', c: '#123456'}}], now);
rec('Byta namn och färg på ett område behåller id', r.ok && d.rings[1].id === 'lager' && d.rings[1].name === 'Lager & inventering' && d.rings[1].c === '#123456', d.rings[1]);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'ring', item: {name: 'drift'}}], now);
rec('Samma namn två gånger godtas inte', !!r.error && d.rings.length === 2, r);
d = doc(); r = ctx.hulApply(d, [{op: 'del', kind: 'ring', id: 'drift'}], now);
rec('Område med aktiviteter kan inte tas bort', !!r.error && d.rings.length === 2, r);
d = doc(); r = ctx.hulApply(d, [{op: 'del', kind: 'ring', id: 'lager'}], now);
rec('Tomt område tas bort', r.ok && d.rings.length === 1 && d.rings[0].id === 'drift', d.rings);
d = doc(); for (var q = 0; q < 6; q++) d.rings.push({id: 'r' + q, name: 'R' + q, c: '#000000'});
r = ctx.hulApply(d, [{op: 'set', kind: 'ring', item: {name: 'Nionde'}}], now);
rec('Högst 8 områden (så många som TV:n ritar)', !!r.error && d.rings.length === 8, r);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'ring', item: {name: 'OK'}}, {op: 'set', kind: 'ring', item: {name: ''}}], now);
rec('Områden: allt eller inget', !!r.error && d.rings.length === 2 && d.rev === 4, r);
d = doc(); r = ctx.hulApply(d, [{op: 'set', kind: 'arende', item: {id: 'HUL-001', code: 'HUL-001', title: 'Kryckor', status: 'Avbruten'}}], now);
rec('Statusarna Väntar, Blockerad och Avbruten finns', r.ok && d.arenden[0].status === 'Avbruten', d.arenden[0].status);

// Återkommande aktiviteter (kind 'serie')
function serie(rep, from, to, until) { return {op: 'set', kind: 'serie', item: {ring: 'lager', from: from, to: to, title: 'Kontroll', status: 'fast', rep: rep, until: until}}; }
d = doc(); r = ctx.hulApply(d, [serie('manad', '2027-01-31', '2027-01-31', '2027-05-31')], now);
var sa = d.acts.filter(function (a) { return a.serie === r.done[0]; });
rec('Varje månad: sista dagen när månaden är kortare (31 jan → 28 feb → 31 mar)', r.ok && sa.map(function (a) { return a.from; }).join(',') === '2027-01-31,2027-02-28,2027-03-31,2027-04-30,2027-05-31', sa.map(function (a) { return a.from; }));
rec('Varje tillfälle har serie, intervall och egna id', sa.every(function (a) { return a.rep === 'manad' && a.status === 'fast' && a.ring === 'lager'; }) && sa[0].id !== sa[1].id && d.rev === 5, sa[0]);
d = doc(); r = ctx.hulApply(d, [serie('vecka', '2027-03-01', '2027-03-03', '2027-03-31')], now);
sa = d.acts.filter(function (a) { return a.serie === r.done[0]; });
rec('Varje vecka: längden följer med (3 dagar), 5 tillfällen i mars', sa.length === 5 && sa[1].from === '2027-03-08' && sa[1].to === '2027-03-10', sa.map(function (a) { return a.from + '–' + a.to; }));
d = doc(); r = ctx.hulApply(d, [serie('2veckor', '2027-12-20', '2027-12-30', '2028-01-31')], now);
sa = d.acts.filter(function (a) { return a.serie === r.done[0]; });
rec('Ett tillfälle som skulle gå över årsskiftet slutar 31 december', sa[0].to === '2027-12-30' && sa[1].from === '2028-01-03' && sa.every(function (a) { return a.from.slice(0, 4) === a.to.slice(0, 4); }), sa.map(function (a) { return a.from + '–' + a.to; }));
d = doc(); r = ctx.hulApply(d, [serie('vecka', '2027-01-01', '', '2029-12-31')], now);
rec('Högst 60 tillfällen: inget sparas', !!r.error && d.acts.length === 1 && d.rev === 4, r);
d = doc(); r = ctx.hulApply(d, [serie('dagligen', '2027-01-01', '', '2027-02-01')], now);
rec('Okänt intervall godtas inte', !!r.error, r);
d = doc(); r = ctx.hulApply(d, [serie('manad', '2027-03-01', '', '2027-02-01')], now);
rec('Till och med före start godtas inte', !!r.error, r);
d = doc(); r = ctx.hulApply(d, [serie('kvartal', '2027-01-15', '', '2027-12-31')], now);
var sid = r.done[0]; sa = d.acts.filter(function (a) { return a.serie === sid; });
r = ctx.hulApply(d, [{op: 'set', kind: 'act', item: {id: sa[1].id, ring: 'lager', from: '2027-04-20', to: '2027-04-20', title: 'Kontroll (flyttad)', status: 'fast'}}], now);
var moved = d.acts.filter(function (a) { return a.id === sa[1].id; })[0];
rec('Ändra ett tillfälle: bara det ändras och det stannar i serien', r.ok && moved.from === '2027-04-20' && moved.serie === sid && moved.rep === 'kvartal' && d.acts.filter(function (a) { return a.serie === sid && a.title === 'Kontroll'; }).length === 3, moved);
r = ctx.hulApply(d, [{op: 'del', kind: 'serie', id: sid, from: '2027-07-15'}], now);
rec('Ta bort från ett datum och framåt: tidigare tillfällen blir kvar', r.ok && d.acts.filter(function (a) { return a.serie === sid; }).map(function (a) { return a.from; }).join(',') === '2027-01-15,2027-04-20', d.acts.filter(function (a) { return a.serie === sid; }).map(function (a) { return a.from; }));
r = ctx.hulApply(d, [{op: 'del', kind: 'serie', id: sid}], now);
rec('Ta bort hela serien', r.ok && !d.acts.some(function (a) { return a.serie === sid; }) && d.acts.length === 1, d.acts.length);
r = ctx.hulApply(d, [{op: 'del', kind: 'serie', id: sid}], now);
rec('Ta bort en serie som inte finns: fel', !!r.error, r);

console.log(ok + '/' + (ok + bad) + ' godkända');
process.exit(bad ? 1 : 0);
