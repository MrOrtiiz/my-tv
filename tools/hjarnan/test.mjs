// Hjärnan på TV:arna (shared/hjarnan.js): koppla, hämta, reserv och stopp vid nej. Kör: node tools/hjarnan/test.mjs
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync(new URL('../../shared/hjarnan.js', import.meta.url), 'utf8');
let fel = 0, ok = 0;
const t = (namn, villkor, info) => { if (villkor) ok++; else { fel++; console.log('✗ ' + namn, info === undefined ? '' : JSON.stringify(info)); } };

function miljo(svar) {
  const store = {}, anrop = [];
  class XHR {
    open(m, u) { this.m = m; this.u = u; this.h = {}; }
    setRequestHeader(k, v) { this.h[k] = v; }
    send() {
      anrop.push({u: this.u, h: this.h});
      const r = svar(this.u, this.h);
      setTimeout(() => { if (r === null) this.onerror(); else { this.status = r.status; this.responseText = JSON.stringify(r.body || {}); this.onload(); } }, 1);
    }
  }
  const ctx = {window: {}, XMLHttpRequest: XHR, Promise, JSON, Date, setTimeout: (f) => 0, clearInterval() {}, setInterval() { return 0; },
    document: {hidden: false}, localStorage: {getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; }}};
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.Hjarnan = Hjarnan;', ctx);
  return {H: ctx.Hjarnan, store, anrop};
}
const PAKET = {url: 'http://192.168.0.10:4748', biljett: 'oc_' + 'a'.repeat(43), nycklar: ['tmdb', 'iptv']};
const vanta = (H, c) => new Promise(r => H.connect(c, (okk, text) => r({okk, text})));

// 1. Rätt biljett: nycklarna som skiljer sig sparas, biljetten syns aldrig i status
{
  const prefs = {tmdbKey: 'gammal', iptv: 'http://lank'};
  let sparat = null;
  const {H, anrop} = miljo((u, h) => h.Authorization === 'Bearer ' + PAKET.biljett
    ? {status: 200, body: {namn: u.split('/').pop(), varde: u.endsWith('tmdb') ? 'ny-tmdb' : 'http://lank'}} : {status: 401});
  H.init({enabled: () => true, local: () => prefs, apply: ch => { sparat = ch; }});
  const r = await vanta(H, PAKET);
  t('kopplad', r.okk, r);
  t('bara den som skilde sig', sparat && sparat.p.tmdbKey === 'ny-tmdb' && !('iptv' in sparat.p), sparat);
  t('rätt adress', anrop[0].u === 'http://192.168.0.10:4748/nyckel/tmdb', anrop[0]);
  t('status utan biljett', !JSON.stringify(H.status()).includes('oc_'), H.status());
}
// 2. Hjärnan nås inte: valvet behålls, inget sparas
{
  let sparat = null;
  const {H} = miljo(() => null);
  H.init({enabled: () => true, local: () => ({}), apply: ch => { sparat = ch; }});
  const r = await vanta(H, PAKET);
  t('nätfel ger reserv', !r.okk && /valvet/.test(r.text) && sparat === null, r);
  t('kopplingen finns kvar', H.on() === true);
}
// 3. 401: slutar fråga (inga fler anrop), tills den kopplas igen
{
  const {H, anrop} = miljo(() => ({status: 401}));
  H.init({enabled: () => true, local: () => ({}), apply: () => {}});
  await vanta(H, PAKET);
  t('stannar efter första nej', anrop.length === 1, anrop.length);
  const r2 = await H.fetch(true);
  t('frågar inte igen', anrop.length === 1 && r2.off, r2);
  t('status säger av', H.status().av === true);
}
// 4. Bara projektorn: andra TV:ar (och webben) kopplas inte
{
  const {H, anrop, store} = miljo(() => ({status: 200}));
  H.init({enabled: () => false, local: () => ({}), apply: () => {}});
  const r = await vanta(H, PAKET);
  t('annan TV nekas', !r.okk && anrop.length === 0 && !store['fmtv.hjarnan'], r);
}
// 5. Fel paket: okända nycklar, fel adress eller fel biljett sparas inte
{
  const {H, store} = miljo(() => ({status: 200}));
  H.init({enabled: () => true, local: () => ({}), apply: () => {}});
  for (const c of [{...PAKET, nycklar: ['claude']}, {...PAKET, url: 'http://evil.example:80'}, {...PAKET, biljett: 'fel'}, {...PAKET, nycklar: []}]) {
    const r = await vanta(H, c);
    t('fel paket nekas ' + JSON.stringify(c).slice(0, 60), !r.okk && !store['fmtv.hjarnan'], r);
  }
}
// 6. ES5: inga pilfunktioner, let/const, mallsträngar eller klasser
t('ES5', !/=>|\blet\s|\bconst\s|`|\bclass\s/.test(src));

// Paddans paket: inga nycklar men filrätten hemmet; inget annat godtas
{
  const {H, store, anrop} = miljo(() => ({status: 200}));
  H.init({enabled: () => true, local: () => ({}), apply: () => {}});
  t('tomt paket nekas', !(await vanta(H, {...PAKET, nycklar: []})).okk);
  t('okänd filrätt nekas', !(await vanta(H, {...PAKET, nycklar: [], filer: ['allt']})).okk && !store['fmtv.hjarnan']);
  const r = await vanta(H, {...PAKET, nycklar: [], filer: ['hemmet']});
  t('Paddan kopplas utan nycklar', r.okk && JSON.parse(store['fmtv.hjarnan']).filer[0] === 'hemmet' && !anrop.length, r);
}
console.log(ok + ' ok, ' + fel + ' fel');
process.exit(fel ? 1 : 0);
