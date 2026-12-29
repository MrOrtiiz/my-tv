// Hjärnan för webben (webb/hjarnan-webb.js). Kör: node tools/hjarnan/test-webb.mjs
import fs from 'node:fs';
import vm from 'node:vm';
const src = fs.readFileSync(new URL('../../webb/hjarnan-webb.js', import.meta.url), 'utf8');
let fel = 0, ok = 0;
const t = (namn, v, info) => { if (v) ok++; else { fel++; console.log('✗ ' + namn, info === undefined ? '' : JSON.stringify(info)); } };

function miljo(svar, start = {}) {
  const store = {...start}, anrop = [];
  const fetch = (u, o) => { anrop.push({u, h: o.headers, o}); const r = svar(u, o.headers);
    return r === null ? Promise.reject(new TypeError('Failed to fetch')) : Promise.resolve({status: r.status, json: () => Promise.resolve(r.body || {})}); };
  const ctx = {fetch, Promise, JSON, Date, AbortController, setTimeout, clearTimeout, setInterval() {}, encodeURIComponent,
    document: {hidden: false, addEventListener() {}},
    localStorage: {getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; }}};
  ctx.window = ctx; ctx.HJARNAN_WEBB_NO_AUTO = true;
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.HjarnanWebb = HjarnanWebb;', ctx);
  return {H: ctx.HjarnanWebb, store, anrop};
}
const B = 'oc_' + 'b'.repeat(43);
const PAKET = JSON.stringify({orti: 'hjarnan-webb/1', enhet: 'webben', url: 'https://hjarnan.exempel.ts.net', biljett: B, nycklar: ['iptv', 'tmdb']});
const ja = (u, h) => h.authorization !== 'Bearer ' + B ? {status: 401} : u.endsWith('/halsa') ? {status: 200, body: {ok: true}}
  : {status: 200, body: {varde: u.endsWith('/iptv') ? 'http://ny-lank' : 'samma-tmdb'}};

{ // 1. Kopplar: hämtar, sparar bara det som skilde sig, IPTV-fliken får länken, biljetten syns inte i status
  const {H, store} = miljo(ja, {'webb.delat': JSON.stringify({iptv: 'gammal', tmdb: 'samma-tmdb', claude: 'rörs-inte'})});
  const r = await H.koppla(PAKET);
  const d = JSON.parse(store['webb.delat']);
  t('kopplad', r.ok && r.nas, r);
  t('bara iptv ändrad', r.changed.join() === 'iptv' && d.iptv === 'http://ny-lank' && d.claude === 'rörs-inte', d);
  t('IPTV-fliken', JSON.parse(store['webb.iptv:iptv.link']) === 'http://ny-lank');
  t('status utan biljett', !JSON.stringify(H.status()).includes(B) && !store['webb.hjarnan.st'].includes(B));
}
{ // 2. Utanför Tailscale: inget ändras, status säger nås inte
  const {H, store} = miljo(() => null, {'webb.delat': JSON.stringify({iptv: 'valvets'})});
  const r = await H.koppla(PAKET);
  t('nås inte', !r.nas && JSON.parse(store['webb.delat']).iptv === 'valvets' && !H.status().nas && H.status().on, r);
}
{ // 3. 401: slutar fråga tills paketet byts
  const {H, anrop} = miljo((u) => u.endsWith('/halsa') ? {status: 200} : {status: 401});
  await H.koppla(PAKET);
  const n = anrop.length;
  const r2 = await H.hamta(false);
  t('frågar inte igen', r2.av && anrop.length === n, {r2, n, m: anrop.length});
  t('status av', H.status().av);
}
{ // 4. Fel paket nekas: claude, http, fel biljett, TV-paket
  const {H, store} = miljo(ja);
  for (const p of [{nycklar: ['claude']}, {url: 'http://192.168.1.2:4748'}, {biljett: 'x'}, {orti: 'hjarnan-tv/1'}]) {
    const r = await H.koppla(JSON.stringify({...JSON.parse(PAKET), ...p}));
    t('nekas ' + JSON.stringify(p), !r.ok && r.err && !store['webb.hjarnan'], r);
  }
}
{ // 5. Plex och Stremio är text i hjärnan men objekt här (som text startade TV:arna om i en slinga, 2026-12-28)
  const plex = {token: 'T', servers: [{name: 'Hem'}]};
  const svar = (u) => ({status: 200, body: {varde: u.endsWith('/plex') ? JSON.stringify(plex) : 'trasigt'}});
  const {H, store} = miljo(svar, {'webb.delat': JSON.stringify({plex: JSON.stringify(plex), stremio: {authKey: 'S'}})});
  const paket = JSON.stringify({...JSON.parse(PAKET), nycklar: ['plex', 'stremio']});
  const r = await H.koppla(paket), d = JSON.parse(store['webb.delat']);
  t('plex blir objekt', r.changed.join() === 'plex' && d.plex.token === 'T', d);
  t('trasigt värde rör inget', d.stremio.authKey === 'S', d);
  t('andra gången: inget ändrat', !(await H.hamta(true)).changed.length);
}
{ // 6. Fråga AI:n hemma: märks alltid "får inte lämna huset". 403 stänger inte av resten av kopplingen, 401 gör det
  let kod = 200;
  const {H, anrop} = miljo((u, h) => u.endsWith('/fraga') ? {status: kod, body: kod === 200 ? {svar: 'Sex minuter.', ai: 'hemma'} : {fel: 'nej'}} : ja(u, h));
  await H.koppla(PAKET);
  const r = await H.fragaAI('Hur länge kokar ett ägg?'), a = anrop.at(-1);
  t('svar', r.status === 200 && r.body.svar === 'Sex minuter.', r);
  t('POST med biljett, aldrig till molnet', a.o.method === 'POST' && a.h.authorization === 'Bearer ' + B && a.o.body === JSON.stringify({fraga: 'Hur länge kokar ett ägg?', farLamnaHuset: false}), a.o);
  kod = 403;
  t('403 rör inte kopplingen', (await H.fragaAI('hej')).status === 403 && !H.status().av);
  kod = 401; await H.fragaAI('hej'); const n = anrop.length;
  t('401 slutar fråga', H.status().av && (await H.fragaAI('hej')).status === 401 && anrop.length === n);
}
console.log(ok + ' ok, ' + fel + ' fel');
process.exit(fel ? 1 : 0);
