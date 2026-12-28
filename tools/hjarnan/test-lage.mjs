// Driftstatusen i 3D-hjärnan (webb/neural/lage.js). Kör: node tools/hjarnan/test-lage.mjs
import fs from 'node:fs';
import vm from 'node:vm';
const ctx = {module: {exports: {}}, Date, Math, Object};
vm.runInNewContext(fs.readFileSync(new URL('../../webb/neural/lage.js', import.meta.url), 'utf8'), ctx);
const {taEmot, raknaUt, hamtaStatus} = ctx.module.exports;
let ok = 0, fel = 0;
const t = (namn, v, info) => { if (v) ok++; else { fel++; console.log('✗ ' + namn, info === undefined ? '' : JSON.stringify(info)); } };
const NU = Date.parse('2026-12-28T12:00:00Z'), MIN = 60e3, for_ = m => new Date(NU - m * MIN).toISOString();
const brev = (avsandare, text, min, nr = 1, amne = 'status') => ({nr, avsandare, amne, text, tid: for_(min)});
const ut = (b, x = {}) => raknaUt({nu: NU, brevlada: 'ok', senast: taEmot({}, b), kopia: null, dorr: null, prov: {}, ...x});

t('färskt igång', ut([brev('homeassistant', 'igang', 4)])['k:homeassistant'].state === 'online');
t('datorn följer Home Assistant', ut([brev('homeassistant', 'igang', 4)]).pc.state === 'online');
t('16 minuter gammalt är okänt', ut([brev('homeassistant', 'igang', 16)])['k:homeassistant'].state === 'okand');
{ const l = ut([brev('homeassistant', 'igang', 9), brev('homeassistant', 'svarar-inte', 4, 2)])['k:homeassistant'];
  t('svarar-inte är okänd, aldrig avstängd, och minns när den var igång', l.state === 'okand' && l.verifiedAt === NU - 9 * MIN && /Svarade inte/.test(l.text), l); }
t('avstängd bara på delens eget ord', ut([brev('pc', 'avstangd', 300)]).pc.state === 'offline');
t('nyare besked vinner över avstängd', ut([brev('pc', 'avstangd', 30), brev('pc', 'igang', 2, 2)]).pc.state === 'online');
t('äldre besked skriver inte över nyare', ut([brev('pc', 'igang', 2, 2), brev('pc', 'avstangd', 30)]).pc.state === 'online');
t('tomt är okänt överallt', Object.values(ut([])).every(l => l.state === 'okand'));
t('okänd avsändare och okänd text ignoreras', Object.keys(taEmot({}, [brev('hacker', 'igang', 1), brev('pc', '<b>192.168.1.1</b>', 1)])).length === 0);
t('ej kopplad säger varför', /inte kopplad/.test(ut([], {brevlada: 'ej-kopplad'})['k:homeassistant'].text));
t('Mac minin igång när en dörr lämnat besked', ut([brev('hemmadorren', 'svarar-inte', 3)])['k:server'].state === 'online');
t('Mac minin igång när dörren svarar oss', ut([], {brevlada: 'ingen-ratt', dorr: {ok: true, hjarnan: true, tid: NU}})['k:server'].state === 'online');
t('dörren svarar men inte hjärnan = okänd', ut([brev('hemmadorren', 'igang', 3)], {brevlada: 'hjarnan-nere', dorr: {ok: true, hjarnan: false, tid: NU}})['k:server'].state === 'okand');
{ const rad = k => ut([], {kopia: k})['k:server'].rader[2][1].state;
  t('nattkopian: klar, misslyckad, för gammal', rad({lage: 'klar', tid: NU - 8 * 60 * MIN}) === 'klar' && rad({lage: 'misslyckad', tid: NU - MIN}) === 'misslyckad' && rad({lage: 'klar', tid: NU - 27 * 60 * MIN}) === 'okand'); }
t('server som inte svarar är okänd', ut([], {prov: {'k:relay': {ok: false, kollad: true}}})['k:relay'].state === 'okand');

// Brevlådan: samma regler som orti-core src/brevlada.js (50 per svar, äldst först, börjar om vid för högt bokmärke)
const lada = rader => { let anrop = 0; return {antal: () => anrop, sida: async e => { anrop++;
  const sist = rader.length ? rader.at(-1).nr : 0, r = rader.filter(b => b.nr > (e > sist ? 0 : e)).slice(0, 51), fler = r.length > 50, brev = r.slice(0, 50);
  return {brev, nasta: fler ? brev.at(-1).nr : sist, fler}; }}; };
const vecka = (forsta = 1) => { const r = []; let nr = forsta; for (let m = 7 * 24 * 60; m >= 0; m -= 5) for (const a of ['hemmadorren', 'tailscaledorren', 'homeassistant', 'pc']) r.push(brev(a, m === 0 && a === 'pc' ? 'svarar-inte' : 'igang', m, nr++)); return r; };
for (const forsta of [1, 90001]) {
  const v = vecka(forsta), l = lada(v), m = await hamtaStatus(l.sida, {efter: 0, senast: {}}, NU);
  t('en vecka från början: rätt slut, få frågor (nr ' + forsta + ')', m.efter === v.at(-1).nr && m.senast.pc.lage === 'svarar-inte' && m.senast.homeassistant.tid === NU && l.antal() < 35, [m, l.antal()]);
  const l2 = lada(v), m2 = await hamtaStatus(l2.sida, m, NU);
  t('inget nytt: en fråga', l2.antal() === 1 && m2.senast.homeassistant.lage === 'igang');
}
{ const l = lada([brev('pc', 'igang', 1, 1)]), m = await hamtaStatus(l.sida, {efter: 5000, senast: {homeassistant: {lage: 'avstangd', tid: 1}}}, NU);
  t('brevlådan har börjat om: gammalt glöms', m.efter === 1 && !m.senast.homeassistant && m.senast.pc.lage === 'igang', m); }
{ const l = lada([]), m = await hamtaStatus(l.sida, {efter: 0, senast: {}}, NU); t('tom brevlåda', m.efter === 0 && l.antal() === 1); }
console.log(`${ok} ok, ${fel} fel`);
process.exit(fel ? 1 : 0);
