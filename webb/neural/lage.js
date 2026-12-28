/*
 * O.R.T.I. Neural Universe: driftstatus på riktigt (webb/neural/lage.js, O3-304, 2026-12-28).
 * Fyller NU.live med tre lägen: igång, avstängd och okänd.
 *
 * Källor:
 *   1. Brevlådan i hjärnan på Mac minin (GET /brev/status och /brev/kopia via Tailscale, HjarnanWebb.fraga).
 *   2. Hjärnans dörr (GET /halsa): svarar den är Mac minin igång.
 *   3. Egna servrar på Cloudflare och ntfy: deras öppna hälsosidor. Hemreläet: strömproxyns /_hem.
 * Regler:
 *   - Tyst betyder okänd, aldrig avstängd. "svarar-inte" är också okänd. Avstängd visas bara när en del själv har sagt det.
 *   - Ett läge äldre än 15 minuter är okänt. Avstängd gäller tills något nyare kommer.
 *   - Det här läser bara. Ett meddelande får aldrig styra något.
 *   - Adresser, biljetter och meddelanden från okända avsändare visas aldrig.
 */
(function (root) {
'use strict';
const MIN = 60e3, FARSK = 15 * MIN, KOPIA_FARSK = 26 * 60 * MIN, FONSTER = 6 * 60 * MIN, KEY = 'webb.hjarnan.lage';
const TILLATNA = ['homeassistant', 'pc', 'hemmadorren', 'tailscaledorren'];
const LAGEN = ['igang', 'sparrad', 'svarar-inte', 'avstangd'];

// MARK: - Tolkningen (ren logik, testas i tools/hjarnan/test-lage.mjs)

/** Lägger in nya brev i minnet: {avsändare: {lage, tid, igang}}. igang = senast den var igång. */
function taEmot(senast, brev) {
  for (const b of brev) {
    if (b.amne !== 'status' || !TILLATNA.includes(b.avsandare) || !LAGEN.includes(b.text)) continue;
    const tid = Date.parse(b.tid), f = senast[b.avsandare];
    if (!(tid > 0) || (f && f.tid > tid)) continue;
    const uppe = b.text === 'igang' || b.text === 'sparrad';
    senast[b.avsandare] = {lage: b.text, tid, igang: uppe ? tid : (f && f.igang) || null};
  }
  return senast;
}

const okand = (text, verifiedAt) => ({state: 'okand', verifiedAt: verifiedAt || null, text});

/** En avsändares läge just nu. */
function lageFor(b, nu) {
  if (!b) return okand('Inget besked i brevlådan än.');
  if (b.lage === 'avstangd') return {state: 'offline', verifiedAt: b.tid, text: 'Delen har själv sagt att den stängs av.'};
  if (nu - b.tid > FARSK) return okand('Det senaste beskedet är för gammalt.', b.igang);
  if (b.lage === 'svarar-inte') return okand('Svarade inte när hjärnan frågade. Den kan vara avstängd, eller så är det fel på nätet.', b.igang);
  return {state: 'online', verifiedAt: b.tid, text: b.lage === 'sparrad' ? 'Igång, men stängd en stund efter för många fel biljetter.' : ''};
}

/**
 * Alla övervakade delar → {id: {state, verifiedAt, text, rader}}.
 * d: {nu, brevlada: 'ok'|'ej-kopplad'|'nas-inte'|'hjarnan-nere'|'ingen-ratt'|'nekad'|'kollar', senast, kopia, dorr, prov}
 */
const VARFOR = {
  'ej-kopplad': 'Den här webbläsaren är inte kopplad till hjärnan på Mac minin.',
  'nas-inte': 'Hjärnan på Mac minin nås inte härifrån. Är Tailscale på?',
  'hjarnan-nere': 'Dörren på Mac minin svarar, men inte hjärnan bakom den.',
  'ingen-ratt': 'Webben har inte fått läsa brevlådan än.',
  nekad: 'Hjärnan sa nej till webbens biljett.',
  kollar: 'Kollar …'
};
function raknaUt(d) {
  const ut = {}, nu = d.nu, s = d.senast || {};
  const ur = namn => {
    const l = lageFor(s[namn], nu);
    if (l.state === 'okand' && VARFOR[d.brevlada] && !(s[namn] && s[namn].lage === 'svarar-inte' && nu - s[namn].tid <= FARSK)) l.text = VARFOR[d.brevlada];
    return l;
  };
  const ha = ur('homeassistant');
  let pc = ur('pc');
  // Home Assistant körs på datorn: är den igång är datorn också det.
  if (ha.state === 'online' && pc.state !== 'online') pc = {state: 'online', verifiedAt: ha.verifiedAt, text: 'Home Assistant, som körs på datorn, är igång.'};
  ut['k:homeassistant'] = ha; ut.pc = pc;

  const hem = ur('hemmadorren'), ts = ur('tailscaledorren');
  // Dörrarnas besked skrivs av hjärnan själv. Ett färskt besked betyder därför att Mac minin är igång, vad det än säger.
  const brevTid = Math.max(0, ...TILLATNA.map(n => (s[n] ? s[n].tid : 0)));
  const dorr = d.dorr || {}, dorrTid = dorr.ok ? dorr.tid : 0;
  let srv;
  if (dorr.ok === true && dorr.hjarnan === false && dorrTid >= brevTid) srv = okand(VARFOR['hjarnan-nere'], brevTid);
  else if (nu - Math.max(brevTid, dorrTid) <= FARSK) srv = {state: 'online', verifiedAt: Math.max(brevTid, dorrTid), text: ''};
  else srv = okand(VARFOR[d.brevlada] || 'Inget färskt besked.', Math.max(brevTid, dorrTid));
  const k = d.kopia;
  srv.rader = [['Dörren hemma', hem], ['Dörren utifrån (Tailscale)', ts],
    ['Nattkopian', !k ? okand(VARFOR[d.brevlada] || 'Inget besked i brevlådan än.')
      : nu - k.tid > KOPIA_FARSK ? okand('Inget besked det senaste dygnet.', k.tid)
      : k.lage === 'klar' ? {state: 'klar', verifiedAt: k.tid, text: ''} : {state: 'misslyckad', verifiedAt: k.tid, text: ''}]];
  ut['k:server'] = srv;

  for (const [id, p] of Object.entries(d.prov || {})) {
    ut[id] = p.ok && nu - p.tid <= FARSK ? {state: 'online', verifiedAt: p.tid, text: p.text || ''}
      : okand(p.saknas || (p.kollad ? 'Svarade inte härifrån.' : 'Kollar …'), p.tid);
  }
  return ut;
}

// MARK: - Hämta ur brevlådan (högst 50 brev per svar, äldst först)

/**
 * Hämtar allt nytt i ämnet status. sida(efter) → {brev, nasta, fler}. m = {efter, senast}, ändras på plats.
 * En ny webbläsare har en veckas brev framför sig: då letas platsen för 6 timmar sedan upp först.
 */
async function hamtaStatus(sida, m, nu) {
  const cut = nu - FONSTER;
  const slut = (s, e) => !s.brev.length || s.brev[0].nr <= e;
  const ung = s => Date.parse(s.brev[0].tid) >= cut;
  let s = await sida(m.efter);
  if (s.brev.length && m.efter && s.brev[0].nr <= m.efter) { m.senast = {}; m.efter = 0; } // brevlådan har börjat om
  if (s.fler && !ung(s)) {
    m.senast = {};
    let lo = s.brev[0].nr, steg = 64, hi = lo + steg, p = await sida(hi);
    while (!slut(p, hi) && !ung(p)) { lo = hi; steg *= 2; hi += steg; p = await sida(hi); }
    while (hi - lo > 50) { const mitt = (lo + hi) >> 1; p = await sida(mitt); if (slut(p, mitt) || ung(p)) hi = mitt; else lo = mitt; }
    s = await sida(lo);
  }
  for (let i = 0; ; i++) {
    taEmot(m.senast, s.brev);
    m.efter = s.nasta;
    if (!s.fler || i >= 60) return m;
    s = await sida(m.efter);
  }
}

const api = {taEmot, lageFor, raknaUt, hamtaStatus, FARSK};
if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

// MARK: - I webbläsaren

const NU = root.NU = root.NU || {}, LS = root.localStorage;
const las = (k, d) => { try { const v = JSON.parse(LS.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const skriv = (k, v) => { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} };

let minne = las(KEY, null);
if (!minne || typeof minne.efter !== 'number' || !minne.senast) minne = {efter: 0, senast: {}, kopia: null};
let brevlada = 'kollar', dorr = null, vantaTill = 0, provAt = 0, kollar = null, kolladAt = 0;
const HALSA = {
  'k:valvet': 'https://orti-valv.ynafcop90.workers.dev/',
  'k:relay': 'https://orti-relay.ynafcop90.workers.dev/v1/health',
  'k:ntfy': 'https://ntfy.sh/v1/health'
};
const prov = {webb: {ok: true, tid: Date.now(), text: 'Du använder den just nu.'}, 'k:strom': {}, 'k:hemrela': {}};
Object.keys(HALSA).forEach(id => { prov[id] = {}; });

async function svar(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(url, {cache: 'no-store', referrerPolicy: 'no-referrer', signal: c.signal});
    if (!r.ok) throw new Error('svarade ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}
async function provaEn(id, f) {
  const p = prov[id];
  try { await f(); p.ok = true; p.tid = Date.now(); } catch (e) { p.ok = false; }
  p.kollad = true;
}
async function provaServrar() {
  const jobb = Object.entries(HALSA).map(([id, u]) => provaEn(id, () => svar(u)));
  const st = las('webb.strom', null);
  if (st && st.url && st.secret) {
    const bas = String(st.url).replace(/\/+$/, '');
    jobb.push(provaEn('k:strom', () => svar(bas + '/')));
    jobb.push(provaEn('k:hemrela', async () => { if (!JSON.parse(await svar(bas + '/' + encodeURIComponent(st.secret) + '/_hem')).hem) throw new Error('ingen anmälan'); }));
  } else prov['k:strom'].saknas = prov['k:hemrela'].saknas = 'Strömproxyn är inte inlagd i den här webbläsaren.';
  await Promise.all(jobb);
}

async function lasBrevladan(tvinga) {
  const H = root.HjarnanWebb;
  if (!H || !H.on()) { brevlada = 'ej-kopplad'; return; }
  if (Date.now() < vantaTill && !tvinga) return;
  try {
    const h = await H.fraga('/halsa', 5000);
    if (h.status === 401) throw Object.assign(new Error('nekad'), {status: 401});
    dorr = {ok: h.status === 200, hjarnan: !!(h.body && h.body.hjarnan), tid: Date.now()};
    if (!dorr.ok || !dorr.hjarnan) { brevlada = dorr.ok ? 'hjarnan-nere' : 'nas-inte'; return; }
    const hamta = async v => {
      const r = await H.fraga(v, 6000);
      if (r.status !== 200 || !r.body || !Array.isArray(r.body.brev)) throw Object.assign(new Error('svarade ' + r.status), {status: r.status});
      return r.body;
    };
    const m = {efter: minne.efter, senast: Object.assign({}, minne.senast)};
    await hamtaStatus(e => hamta('/brev/status?efter=' + e), m, Date.now());
    const kb = (await hamta('/brev/kopia?efter=0')).brev.filter(b => b.avsandare === 'nattkopian').pop();
    minne = {efter: m.efter, senast: m.senast, kopia: kb ? {lage: kb.text, tid: Date.parse(kb.tid)} : null};
    skriv(KEY, minne);
    brevlada = 'ok'; vantaTill = 0;
  } catch (e) {
    if (e && e.status === 403) { brevlada = 'ingen-ratt'; vantaTill = Date.now() + 10 * MIN; } // varje nej hamnar i hjärnans logg
    else if (e && e.status === 401) { brevlada = 'nekad'; vantaTill = Infinity; }              // dörren spärrar efter tio fel
    else { brevlada = 'nas-inte'; if (!dorr || Date.now() - dorr.tid > MIN) dorr = null; }
  }
}

function visa() {
  const nu = Date.now();
  prov.webb.tid = nu;
  const ut = raknaUt({nu, brevlada, senast: minne.senast, kopia: minne.kopia, dorr, prov});
  for (const id of Object.keys(ut)) NU.live.data[id] = Object.assign({overvakad: true}, ut[id]);
  if (NU.onLive) NU.onLive();
}

/** Kolla nu. tvinga = Yuri tryckte på knappen. */
function kolla(tvinga) {
  if (kollar) return kollar;
  const jobb = [lasBrevladan(tvinga)];
  if (tvinga || Date.now() - provAt > 5 * MIN) { provAt = Date.now(); jobb.push(provaServrar()); }
  kollar = Promise.all(jobb).catch(() => {}).then(() => { kollar = null; kolladAt = Date.now(); visa(); });
  visa();
  return kollar;
}

NU.lage = {varfor: () => (VARFOR[brevlada] && brevlada !== 'kollar' ? VARFOR[brevlada] : ''), kolla, kollar: () => !!kollar, kolladAt: () => kolladAt, brevlada: () => brevlada};
const start = () => {
  kolla();
  setInterval(() => { if (!document.hidden) kolla(); }, MIN);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kolla(); });
};
if (NU.ready) start(); else (NU.whenReady = NU.whenReady || []).push(start);
})(typeof window !== 'undefined' ? window : globalThis);
