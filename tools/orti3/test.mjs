// Tester för ORTI 3.0-statuskällan och statuslogiken: node tools/orti3/test.mjs
import {createRequire} from 'module';
import {readFileSync} from 'fs';
import {fileURLToPath} from 'url';
import path from 'path';
const here = path.dirname(fileURLToPath(import.meta.url));
const O3 = createRequire(import.meta.url)(path.join(here, '../../webb/neural/orti3.js'));
const real = JSON.parse(readFileSync(path.join(here, '../../webb/orti3-status.json'), 'utf8'));
let ok = 0, fail = 0;
const t = (name, cond, info) => { if (cond) ok++; else { fail++; console.log('FEL:', name, info !== undefined ? JSON.stringify(info) : ''); } };
const clone = () => JSON.parse(JSON.stringify(real));

// 1. Den riktiga källan är giltig
const errs = O3.validate(real);
t('källan är giltig', errs.length === 0, errs);

// 2. Kontrollen hittar fel
const bad = (name, mut, re) => { const d = clone(); mut(d); const e = O3.validate(d); t('hittar: ' + name, e.some(x => re.test(x)), e); };
bad('klar utan verifiering', d => { const u = d.uppgifter.find(u => u.id === 'O3-104'); u.status = 'klar'; u.kvar = {min: 0, max: 0}; u.steg.implementerad = true; }, /kräver verifiering/);
bad('klar med kvar', d => { d.uppgifter.find(u => u.status === 'klar').kvar = {min: 1, max: 2}; }, /kvar är inte 0/);
bad('okänt beroende', d => { d.uppgifter[0].beroenden = ['O3-999']; }, /okänt beroende/);
bad('cykel', d => { d.uppgifter.find(u => u.id === 'O3-104').beroenden = ['O3-101']; }, /Cykel/);
bad('okänd status', d => { d.uppgifter[0].status = 'klart'; }, /okänd status/);
bad('dubblett-id', d => { d.uppgifter[1].id = d.uppgifter[0].id; }, /Dubblett/);
bad('kvar större än insats', d => { d.uppgifter[5].kvar = {min: 1, max: 99}; }, /kvar kan inte/);
bad('blockerad utan blockerare', d => { const u = d.uppgifter.find(u => u.status === 'planerad'); u.status = 'blockerad'; u.blockerare = null; }, /blockerare/);
bad('e-post i publik källa', d => { d.uppgifter[0].text += ' kontakt namn@example.com'; }, /e-post/);
bad('token i publik källa', d => { d.uppgifter[0].text += ' ghp_' + 'a'.repeat(30); }, /nyckel eller token/);
bad('länk till privat repo', d => { d.uppgifter[0].text += ' https://github.com/x/orti-nexus/pull/1'; }, /privata källor/);
bad('återstående utan risk', d => { delete d.uppgifter.find(u => u.status !== 'klar').risk; }, /risk/);
bad('etapp utan slutdatumgrund', d => { delete d.etapper[0].slutdatum.grund; }, /slutdatum/);

// 3. Framsteg: bara verifierat klart räknas, intervall, avrundat utåt till 5 %, villkorade räknas inte
const mk = us => ({schema: 'orti3-status/1', roadmap: {namn: 'x', version: '1', revision: 1}, uppdaterad: '2026-12-12T00:00:00Z',
  verifierad: {tid: '2026-12-12T00:00:00Z', av: 'test', underlag: ['test']}, maxAlderDagar: 7, metod: {framsteg: 'x', aterstaende: 'x'},
  etapper: [{id: 'E', nr: 1, namn: 'E', mal: '', kriterier: ['k'], markning: 'verifierat', slutdatum: {datum: null, grund: 'g'}, osakerhet: 'lag', omrade: 'drift'}],
  uppgifter: us.map((u, i) => Object.assign({id: 'U' + i, etapp: 'E', namn: 'u' + i, ansvarig: 'x', markning: 'verifierat', osakerhet: 'lag', beroenden: [], enkelt: 'enkel text', konsekvens: 'konsekvens', risk: 'en risk här',
    steg: {implementerad: u.status === 'klar', granskad: false, testad: false, driftsatt: false}, verifiering: u.status === 'klar' ? {tid: '2026-12-12T00:00:00Z', underlag: 'x'} : null}, u))});
let d = mk([{status: 'klar', insats: {min: 10, max: 10}, kvar: {min: 0, max: 0}}, {status: 'planerad', insats: {min: 10, max: 30}, kvar: {min: 10, max: 30}}]);
t('syntetisk källa giltig', O3.validate(d).length === 0, O3.validate(d));
let c = O3.calc(d, Date.parse('2026-12-12T12:00:00Z'));
t('framsteg 25–50 %', c.progress.min === 25 && c.progress.max === 50, c.progress);
t('kvar 10–30 h', c.kvar.min === 10 && c.kvar.max === 30, c.kvar);
d = mk([{status: 'klar', insats: {min: 10, max: 10}, kvar: {min: 0, max: 0}}, {status: 'granskning', insats: {min: 10, max: 10}, kvar: {min: 1, max: 2}, steg: {implementerad: true, granskad: false, testad: true, driftsatt: false}}]);
c = O3.calc(d, Date.parse('2026-12-12T12:00:00Z'));
t('granskning räknas inte som klar', c.progress.max === 50 && c.progress.min === 50, c.progress);
d = mk([{status: 'klar', insats: {min: 10, max: 10}, kvar: {min: 0, max: 0}}, {status: 'blockerad', blockerare: 'b', villkorad: true, insats: {min: 90, max: 90}, kvar: {min: 90, max: 90}}]);
c = O3.calc(d, Date.parse('2026-12-12T12:00:00Z'));
t('villkorade räknas inte', c.progress.min === 100 && c.kvar.max === 0, [c.progress, c.kvar]);
// parallella uppgifter: varje uppgift räknas en gång även om två beror på samma
d = mk([{status: 'planerad', insats: {min: 5, max: 5}, kvar: {min: 5, max: 5}}, {status: 'planerad', beroenden: ['U0'], insats: {min: 3, max: 3}, kvar: {min: 3, max: 3}}, {status: 'planerad', beroenden: ['U0'], insats: {min: 2, max: 2}, kvar: {min: 2, max: 2}}]);
c = O3.calc(d, Date.parse('2026-12-12T12:00:00Z'));
t('ingen dubbelräkning', c.kvar.min === 10, c.kvar);
t('ordning: beroenden först', c.aterstar[0].id === 'U0', c.aterstar.map(u => u.id));

// 4. Ålder
c = O3.calc(real, Date.parse(real.verifierad.tid) + 2 * 864e5); t('färsk efter 2 dagar', !c.stale);
c = O3.calc(real, Date.parse(real.verifierad.tid) + 8 * 864e5); t('för gammal efter 8 dagar', c.stale);
t('svaret säger att den är för gammal', /ÄLDRE ÄN 7 DAGAR/.test(O3.summary(real, Date.parse(real.verifierad.tid) + 8 * 864e5)));

// 5. Statusfrågorna
for (const q of ['Status på ORTI 3.0', 'Var är vi?', 'Hur mycket är kvar?', 'Vad återstår att göra?', 'status på orti 3.0', 'Vad är status på ORTI 3.0?', 'var är vi', 'ORTI 3.0'])
  t('förstår: ' + q, O3.isStatusQuestion(q));
for (const q of ['Home Assistant', 'valvet', 'Barça', 'vad är klockan'])
  t('inte statusfråga: ' + q, !O3.isStatusQuestion(q));

// 6. Svaret bygger på samma källa
const sum = O3.summary(real, Date.parse(real.verifierad.tid) + 3600e3);
const rc = O3.calc(real, Date.parse(real.verifierad.tid) + 3600e3);
t('svaret: etapp', sum.includes('etapp ' + rc.current.nr + ' av ' + rc.etapper.length));
t('svaret: framsteg', sum.includes(O3.pctRange(rc.progress)));
t('svaret: kvar', sum.includes(O3.range(rc.kvar) + ' arbetstimmar'));
t('svaret: nästa steg', sum.includes(real.nastaSteg[0].text));
t('svaret: inget påhittat slutdatum', /Inget planerat slutdatum/.test(sum));
t('ingen exakt procent', !/\b\d+ % av/.test(sum.replace(/\d+–\d+ %/, '')), sum);

console.log(`${ok} ok, ${fail} fel`);
process.exit(fail ? 1 : 0);
