/*
 * ORTI 3.0: statuslogiken (webb/neural/orti3.js). Ren logik utan DOM, så samma kod används av
 *   - hjärnans statuspanel (webb/neural/orti3-vy.js, i webbläsaren som NU.orti3),
 *   - det korta svaret på statusfrågor ("Var är vi?") i samma panel,
 *   - kontrollen och textsvaret på kommandoraden (node tools/orti3/status.mjs, node tools/orti3/test.mjs).
 * Källan är webb/orti3-status.json. Metoden står i källans fält "metod" och i docs/orti3.md.
 * Inget räknas fram som inte står i källan: saknas ett datum visas att underlaget saknas.
 */
(function (root) {
'use strict';

const STATUS = {
  planerad: {n: 'Planerad', c: '#8FA6B8'},
  pagar: {n: 'Pågår', c: '#48DFF5'},
  blockerad: {n: 'Blockerad', c: '#FF7A6B'},
  granskning: {n: 'Inväntar granskning', c: '#E3AE4A'},
  klar: {n: 'Verifierat klar', c: '#4ED6A0'}
};
const MARK = {
  verifierat: 'Verifierat mot källan',
  forslag: 'Förslag (inte beslutat)',
  'aldre-plan': 'Äldre planering (10 dec), inte avstämd',
  osaker: 'Osäker uppgift'
};
const OSAK = {lag: 'låg', medel: 'medel', hog: 'hög'};
const STEG = [['implementerad', 'Implementerad'], ['granskad', 'Granskad'], ['testad', 'Testad'], ['driftsatt', 'Driftsatt']];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

const t = s => (s == null ? null : typeof s === 'number' ? s : Date.parse(/T/.test(s) ? s : s + 'T00:00:00Z'));
const fmtDate = s => { const v = t(s); if (v == null || isNaN(v)) return '–'; const d = new Date(v); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
// Tid i svensk tid (Europe/Stockholm) när webbläsaren/node kan, annars UTC
const fmtTime = s => {
  const v = t(s); if (v == null || isNaN(v)) return '–';
  try { return new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Stockholm', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'}).format(new Date(v)).replace('.', ''); }
  catch (e) { return new Date(v).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'; }
};
const h = x => (x >= 10 ? Math.round(x) : Math.round(x * 2) / 2).toLocaleString('sv-SE');
const range = r => r.min === r.max ? h(r.min) : h(r.min) + '–' + h(r.max);
const pctRange = r => r.min === r.max ? r.min + ' %' : r.min + '–' + r.max + ' %';

// MARK: - Kontroll av källan (används av testerna och visas i panelen om något är fel)

function validate(d) {
  const err = [];
  const need = (cond, msg) => { if (!cond) err.push(msg); };
  if (!d || typeof d !== 'object') return ['Källan är inte ett JSON-objekt.'];
  need(d.schema === 'orti3-status/1', 'schema ska vara "orti3-status/1".');
  need(d.roadmap && d.roadmap.namn && d.roadmap.version && Number.isInteger(d.roadmap.revision), 'roadmap.namn, roadmap.version och roadmap.revision (heltal) krävs.');
  need(!isNaN(t(d.uppdaterad)), 'uppdaterad ska vara en ISO-tid.');
  need(d.verifierad && !isNaN(t(d.verifierad.tid)) && Array.isArray(d.verifierad.underlag) && d.verifierad.underlag.length, 'verifierad.tid och verifierad.underlag krävs.');
  need(typeof d.maxAlderDagar === 'number' && d.maxAlderDagar > 0, 'maxAlderDagar ska vara ett positivt tal.');
  need(d.metod && d.metod.framsteg && d.metod.aterstaende, 'metod.framsteg och metod.aterstaende krävs.');
  const E = Array.isArray(d.etapper) ? d.etapper : [], U = Array.isArray(d.uppgifter) ? d.uppgifter : [];
  need(E.length > 0, 'Minst en etapp krävs.'); need(U.length > 0, 'Minst en uppgift krävs.');
  const ids = new Set();
  const uniq = (id, what) => { need(typeof id === 'string' && id.length, what + ' saknar id.'); need(!ids.has(id), 'Dubblett-id: ' + id); ids.add(id); };
  const eIds = new Set(E.map(e => e.id)), uIds = new Set(U.map(u => u.id));
  for (const e of E) {
    uniq(e.id, 'Etapp');
    need(e.namn && Array.isArray(e.kriterier) && e.kriterier.length, e.id + ': namn och kriterier krävs.');
    need(OSAK[e.osakerhet], e.id + ': osakerhet ska vara lag, medel eller hog.');
    need(MARK[e.markning], e.id + ': okänd markning.');
    need(e.slutdatum && 'datum' in e.slutdatum && e.slutdatum.grund, e.id + ': slutdatum.datum (eller null) och slutdatum.grund krävs.');
  }
  for (const u of U) {
    uniq(u.id, 'Uppgift');
    const p = u.id + ': ';
    need(eIds.has(u.etapp), p + 'okänd etapp ' + u.etapp);
    need(STATUS[u.status], p + 'okänd status ' + u.status);
    need(u.namn && u.ansvarig, p + 'namn och ansvarig krävs.');
    need(MARK[u.markning], p + 'okänd markning.');
    need(OSAK[u.osakerhet], p + 'osakerhet ska vara lag, medel eller hog.');
    need(u.steg && STEG.every(([k]) => typeof u.steg[k] === 'boolean'), p + 'steg ska ha implementerad, granskad, testad och driftsatt (true/false).');
    for (const k of ['insats', 'kvar']) need(u[k] && typeof u[k].min === 'number' && typeof u[k].max === 'number' && u[k].min >= 0 && u[k].min <= u[k].max, p + k + ' ska vara {min, max} med 0 ≤ min ≤ max.');
    if (u.insats && u.kvar) need(u.kvar.max <= u.insats.max, p + 'kvar kan inte vara större än insats.');
    (u.beroenden || []).forEach(b => need(uIds.has(b), p + 'okänt beroende ' + b));
    if (u.status === 'klar') {
      need(u.kvar && u.kvar.max === 0, p + 'verifierat klar men kvar är inte 0.');
      need(u.steg && u.steg.implementerad, p + 'verifierat klar men inte implementerad.');
      need(u.verifiering && u.verifiering.underlag && !isNaN(t(u.verifiering.tid)), p + 'verifierat klar kräver verifiering (tid och underlag).');
    }
    if (u.status === 'granskning') need(u.steg && u.steg.implementerad, p + 'inväntar granskning men är inte implementerad.');
    if (u.status === 'blockerad') need(u.blockerare, p + 'blockerad kräver en blockerare.');
    // det som återstår ska gå att förklara i genomgången: vad det är, vad som händer utan det, och risken
    if (u.status !== 'klar') for (const k of ['enkelt', 'konsekvens', 'risk']) need(typeof u[k] === 'string' && u[k].length > 5, p + k + ' (enkel förklaring) krävs för det som återstår.');
  }
  // inga cykler i beroendena
  const seen = {}, stack = {};
  const byId = Object.fromEntries(U.map(u => [u.id, u]));
  const dfs = id => { if (stack[id]) { err.push('Cykel i beroendena vid ' + id); return; } if (seen[id] || !byId[id]) return; seen[id] = stack[id] = 1; (byId[id].beroenden || []).forEach(dfs); stack[id] = 0; };
  U.forEach(u => dfs(u.id));
  for (const b of d.beslut || []) { uniq(b.id, 'Beslut'); need(b.fraga, b.id + ': fraga krävs.'); (b.paverkar || []).forEach(x => need(uIds.has(x), b.id + ': okänd uppgift ' + x)); }
  for (const x of d.hinder || []) { uniq(x.id, 'Hinder'); (x.paverkar || []).forEach(y => need(uIds.has(y), x.id + ': okänd uppgift ' + y)); }
  for (const s of d.nastaSteg || []) need(!s.uppgift || uIds.has(s.uppgift), 'nastaSteg: okänd uppgift ' + s.uppgift);
  // publikt repo: inget som ser ut som hemligheter, e-post eller privata länkar
  const txt = JSON.stringify(d);
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/.test(txt)) err.push('Källan innehåller något som liknar en e-postadress. Den är publik.');
  if (/(gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9-]{20,}|eyJ[A-Za-z0-9_-]{20,}\.|AKIA[0-9A-Z]{16}|-----BEGIN)/.test(txt)) err.push('Källan innehåller något som liknar en nyckel eller token.');
  if (/orti-nexus|drive\.google\.com|docs\.google\.com/i.test(txt)) err.push('Källan länkar till privata källor (Nexus-repot eller Drive). Den är publik.');
  return err;
}

// MARK: - Beräkning

function sum(list, k) { return list.reduce((a, u) => ({min: a.min + u[k].min, max: a.max + u[k].max}), {min: 0, max: 0}); }
function progress(list) {
  const counted = list.filter(u => !u.villkorad);
  const tot = sum(counted, 'insats'), done = sum(counted.filter(u => u.status === 'klar'), 'insats');
  if (!tot.max) return {min: 0, max: 0};
  const lo = Math.floor(done.min / tot.max * 100 / 5) * 5, hi = Math.ceil(Math.min(1, done.max / Math.max(tot.min, 1e-9)) * 100 / 5) * 5;
  return {min: lo, max: Math.max(lo, hi)};
}
function remaining(list) { return sum(list.filter(u => !u.villkorad && u.status !== 'klar'), 'kvar'); }
// ordning för det som återstår: beroenden först, sedan etapp och id
function order(list, byId) {
  const out = [], seen = new Set();
  const visit = u => { if (!u || seen.has(u.id)) return; seen.add(u.id); (u.beroenden || []).forEach(b => byId[b] && byId[b].status !== 'klar' && visit(byId[b])); out.push(u); };
  list.slice().sort((a, b) => a.id.localeCompare(b.id)).forEach(visit);
  return out.filter(u => list.includes(u));
}

function calc(d, now) {
  now = now == null ? Date.now() : now;
  const U = d.uppgifter, byId = Object.fromEntries(U.map(u => [u.id, u]));
  const etapper = d.etapper.map(e => {
    const uppg = U.filter(u => u.etapp === e.id);
    const cnt = {}; Object.keys(STATUS).forEach(k => { cnt[k] = uppg.filter(u => u.status === k && !u.villkorad).length; });
    return Object.assign({}, e, {uppg, cnt, progress: progress(uppg), kvar: remaining(uppg),
      klar: uppg.length > 0 && uppg.every(u => u.status === 'klar' || u.villkorad)});
  });
  const cur = etapper.find(e => !e.klar) || etapper[etapper.length - 1];
  const open = U.filter(u => u.status !== 'klar');
  const verifiedAt = t(d.verifierad.tid), ageDays = (now - verifiedAt) / 864e5;
  return {
    data: d, byId, etapper, current: cur,
    progress: progress(U), kvar: remaining(U),
    osakerhet: etapper.some(e => e.osakerhet === 'hog' && !e.klar) ? 'hog' : etapper.some(e => e.osakerhet === 'medel' && !e.klar) ? 'medel' : 'lag',
    klara: U.filter(u => u.status === 'klar'),
    pagar: U.filter(u => u.status === 'pagar'),
    granskning: U.filter(u => u.status === 'granskning'),
    blockerade: U.filter(u => u.status === 'blockerad'),
    aterstar: order(open.filter(u => !u.villkorad), byId),
    villkorade: open.filter(u => u.villkorad),
    beslut: d.beslut || [], hinder: d.hinder || [], nasta: d.nastaSteg || [],
    verifiedAt, updatedAt: t(d.uppdaterad), ageDays, stale: ageDays > d.maxAlderDagar
  };
}

// MARK: - Statusfrågor och det korta svaret

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[.,!?:;"'”“]/g, ' ').replace(/\s+/g, ' ').trim();
const FRAGOR = [
  /\bstatus\b.*\borti\s*3/, /\borti\s*3(\s*0)?\b.*\bstatus\b/, /^status$/, /\bprojektstatus\b/,
  /\bvar (ar|befinner) vi\b/, /\bhur (mycket|langt) (ar )?kvar\b/, /\bhur langt har vi kommit\b/,
  /\bvad (aterstar|ar kvar)\b/, /^orti\s*3(\s*0)?$/, /\broadmap(en)?\b.*\borti\s*3/
];
function isStatusQuestion(text) { const n = norm(text).replace(/(\d)\s+(\d)/g, '$1 $2'); return FRAGOR.some(re => re.test(n)); }

function summary(d, now) {
  const r = calc(d, now), e = r.current, L = [];
  L.push(`ORTI 3.0: vi är i etapp ${e.nr} av ${r.etapper.length}, ${e.namn.charAt(0).toLowerCase() + e.namn.slice(1)}.`);
  L.push(`Verifierat klart: ${pctRange(r.progress)} av det uppskattade arbetet (${r.klara.length} av ${d.uppgifter.filter(u => !u.villkorad).length} uppgifter).`);
  if (r.pagar.length) L.push('Pågår: ' + r.pagar.map(u => u.namn).join('; ') + '.');
  if (r.granskning.length) L.push('Inväntar granskning: ' + r.granskning.map(u => u.namn).join('; ') + '.');
  if (r.blockerade.length) L.push('Blockerat: ' + r.blockerade.filter(u => !u.villkorad).map(u => u.namn).join('; ') + '.');
  if (r.nasta.length) L.push('Nästa steg: ' + r.nasta[0].text);
  const bes = r.beslut.length; if (bes) L.push(`Beslut som behövs från Yuri: ${bes} (först: ${r.beslut[0].fraga})`);
  L.push(`Kvar: ${range(r.kvar)} arbetstimmar, osäkerhet ${OSAK[r.osakerhet]}. Etapp ${e.nr}: ${range(e.kvar)} timmar.`);
  const sd = e.slutdatum || {};
  L.push(sd.datum ? `Planerat slut för etapp ${e.nr}: ${fmtDate(sd.datum)}.` : `Inget planerat slutdatum för etapp ${e.nr}: ${sd.grund}`);
  const last = r.etapper[r.etapper.length - 1];
  if (last !== e) L.push(last.slutdatum.datum ? `Hela ORTI 3.0 planeras klart ${fmtDate(last.slutdatum.datum)}.` : `Inget slutdatum för hela ORTI 3.0${last.slutdatum.aldreDatum ? ' (den äldre planen sa ' + fmtDate(last.slutdatum.aldreDatum) + ', inte avstämt)' : ''}.`);
  L.push(`Senast verifierad ${fmtTime(r.verifiedAt)}${r.stale ? ' (ÄLDRE ÄN ' + d.maxAlderDagar + ' DAGAR, kan vara inaktuell)' : ''}.`);
  return L.join('\n');
}

const O3 = {STATUS, MARK, OSAK, STEG, validate, calc, summary, isStatusQuestion, norm, fmtDate, fmtTime, range, pctRange, SRC: 'orti3-status.json'};

// MARK: - Hämtning i webbläsaren: ok, gammal, saknas eller fel (visas alltid tydligt)
O3.load = function (url, cb) {
  if (typeof fetch === 'undefined') return cb({state: 'fel', error: 'fetch saknas'});
  let done = false;
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => { if (ctl) ctl.abort(); finish({state: 'fel', error: 'Tog för lång tid (10 s).'}); }, 10000);
  const finish = res => { if (done) return; done = true; clearTimeout(timer); cb(res); };
  fetch(url || O3.SRC, {cache: 'no-cache', signal: ctl ? ctl.signal : undefined})
    .then(r => r.status === 404 ? finish({state: 'saknas', error: 'Statuskällan finns inte (404).'}) : !r.ok ? finish({state: 'fel', error: 'Servern svarade ' + r.status + '.'}) : r.json().then(d => {
      const errs = validate(d);
      if (errs.length) return finish({state: 'fel', error: 'Statuskällan har fel: ' + errs.slice(0, 3).join(' '), data: d, errors: errs});
      const c = calc(d);
      finish({state: c.stale ? 'gammal' : 'ok', data: d, calc: c});
    }))
    .catch(e => finish({state: 'fel', error: 'Kunde inte hämta statuskällan (' + (e && e.message || e) + ').'}));
};

if (typeof module !== 'undefined' && module.exports) module.exports = O3;
else { root.NU = root.NU || {}; root.NU.orti3 = O3; }
})(typeof window !== 'undefined' ? window : globalThis);
