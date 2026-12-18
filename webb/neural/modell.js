/*
 * O.R.T.I. Neural Universe: den gemensamma datamodellen (webb/neural/modell.js).
 * Läser samma källor som hjärnan och roadmapen, utan att kopiera dem:
 *   kopplingar.json (fetch, cache: no-cache), roadmap-data.js (STAGES, N, E, C, TODAY …) och hjarna-data.js (REG, ALIAS,
 *   KAT_REG, ID_REG, ZONE_REG, N_REG, STAGE_REG, KROCK_REL, EXTRA, BORN).
 * Ger NU.model: areas (tio solsystem), comps (planeter), moons (underfunktioner), rels (kopplingar), conflicts, sources.
 * Inget hittas på: fält som saknas i källan blir null, och riktning anges aldrig (källorna har ingen).
 */
(function () {
'use strict';
const NU = window.NU = window.NU || {};

// Två hjärnor (uppdelningen 18 dec 2026): O.R.T.I. = allt privat, S.E.L.M.A = allt som rör jobbet.
// window.NU_VARIANT = 'selma' (selma-hjarna.html) eller ?selma ger SELMA-hjärnan; annars O.R.T.I.:s.
NU.VARIANT = window.NU_VARIANT || (new URLSearchParams(location.search).has('selma') ? 'selma' : 'orti');
NU.SELMA = NU.VARIANT === 'selma';

// Tio solsystem: hjärnans områden (REG i hjarna-data.js) med var sin färg. Ordningen styr bara placeringen.
// Systemet jobb heter SELMA i O.R.T.I.:s hjärna: där syns bara en sammanfattning, detaljerna finns i SELMA-hjärnan.
NU.AREA_ORDER = ['ai', 'hem', 'skarmar', 'moln', 'framtid', 'drift', 'jobb', 'familj', 'data', 'media'];
NU.AREA_COLOR = {
  moln: '#509EFF', ai: '#A58AFF', hem: '#42D9AA', skarmar: '#48DFF5', framtid: '#E3AE4A',
  drift: '#6475E8', jobb: '#3FC48A', familj: '#E88EBD', data: '#F28B42', media: '#D05EE8'
};
NU.AREA_FALLBACK = {
  moln: 'Molnet', ai: 'AI och röst', hem: 'Hemma', skarmar: 'Skärmar och appar', framtid: 'Mac mini och Core',
  drift: 'Kod och drift', jobb: 'SELMA', familj: 'Familjen', data: 'Sport, väder och bilen', media: 'Film, TV och musik'
};

// SELMA-hjärnan: fem system för jobbet. Bara delar ur de publika källorna (kopplingar.json, roadmap-data.js,
// hjarna-data.js) som rör jobbet tas med; inga jobbdata hämtas. Allt annat hör till O.R.T.I. och visas inte.
NU.SELMA_AREAS = {
  stickan: {n: 'Jobbstickan', c: '#3FC48A', t: 'TV:n på jobbet med S.E.L.M.A: kodlåset, påminnelserna, ankomsthälsningen och genvägarna.'},
  planering: {n: 'Årshjul och kalender', c: '#E2B866', t: 'HUL:s årshjul, jobbkalendern och Jira-fönstret som kommer.'},
  lager: {n: 'Lager och Myloc', c: '#7FD8C3', t: 'Lagerkartan för HUL Årsta och databasen bakom den (eget privat repo, inte my-tv).'},
  agent: {n: 'SELMA-agenten', c: '#F3DDAE', t: 'S.E.L.M.A:s röst och svar: Claude, Fish Audio och Azure-reserven.'},
  drift: {n: 'SELMA:s drift', c: '#5FA88A', t: 'Det som håller jobbets delar igång: reläet, jsDelivr, Connect och GitHub.'}
};
NU.SELMA_OF = {
  'stick': 'stickan', 'k:kodlaset': 'stickan', 'k:ankomst': 'stickan', 'k:genvagar-iphone': 'stickan', 'k:mission': 'stickan', 'k:kasta': 'stickan',
  'k:arshjul': 'planering', 'k:kalender': 'planering',
  'k:lagerkarta': 'lager', 'k:supabase': 'lager',
  'k:claude-api': 'agent', 'k:fish': 'agent', 'k:fishproxy': 'agent', 'k:azure': 'agent',
  'k:relay': 'drift', 'k:jsdelivr': 'drift', 'connect': 'drift', 'k:github': 'drift'
};
if (NU.SELMA) {
  NU.AREA_ORDER = Object.keys(NU.SELMA_AREAS);
  NU.AREA_COLOR = {}; NU.AREA_FALLBACK = {};
  for (const [k, a] of Object.entries(NU.SELMA_AREAS)) { NU.AREA_COLOR[k] = a.c; NU.AREA_FALLBACK[k] = a.n; }
}
NU.STATUS = {
  installerat: {n: 'Installerat', c: '#8FD3F0', sym: '●'},
  kommer: {n: 'Kommer', c: '#E3AE4A', sym: '◌'},
  krock: {n: 'Krockar', c: '#FF5A5F', sym: '!'},
  losning: {n: 'Lösningar', c: '#4ED6A0', sym: '✓'},
  forslag: {n: 'Förslag', c: '#B58CFF', sym: '✦'}
};
NU.REL = {
  integration: {n: 'Integration (kopplingskartan)', c: '#8FD3F0'},
  planerad: {n: 'Planerad relation', c: '#E3AE4A'},
  konflikt: {n: 'Konflikt', c: '#FF5A5F'},
  losning: {n: 'Lösning', c: '#4ED6A0'}
};

const hash = NU.hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const day = s => s == null ? null : typeof s === 'number' ? s : Date.parse(s + 'T00:00:00Z');
// Globalerna från roadmap-data.js och hjarna-data.js (klassiska skript, const på global nivå). typeof tål att de saknas.
const GLOBALS = () => ({
  STAGES: typeof STAGES !== 'undefined' ? STAGES : undefined, N: typeof N !== 'undefined' ? N : undefined,
  E: typeof E !== 'undefined' ? E : undefined, C: typeof C !== 'undefined' ? C : undefined,
  TODAY: typeof TODAY !== 'undefined' ? TODAY : undefined, T1: typeof T1 !== 'undefined' ? T1 : undefined,
  REG: typeof REG !== 'undefined' ? REG : undefined, ALIAS: typeof ALIAS !== 'undefined' ? ALIAS : undefined,
  KAT_REG: typeof KAT_REG !== 'undefined' ? KAT_REG : undefined, ID_REG: typeof ID_REG !== 'undefined' ? ID_REG : undefined,
  ZONE_REG: typeof ZONE_REG !== 'undefined' ? ZONE_REG : undefined, N_REG: typeof N_REG !== 'undefined' ? N_REG : undefined,
  STAGE_REG: typeof STAGE_REG !== 'undefined' ? STAGE_REG : undefined, KROCK_REL: typeof KROCK_REL !== 'undefined' ? KROCK_REL : undefined,
  EXTRA: typeof EXTRA !== 'undefined' ? EXTRA : undefined, BORN: typeof BORN !== 'undefined' ? BORN : undefined
});
let GL = {};
const has = name => GL[name] !== undefined;
const G = name => GL[name];

NU.T_START = Date.UTC(2026, 10, 5);
NU.TODAY_PLAN = null;
NU.T_END = Date.UTC(2027, 7, 20);
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
NU.fmtDate = t => { if (t == null) return '–'; const d = new Date(t); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };

// Framtida liveövervakning: en egen modul kan anropa NU.live.set(id, {state, verifiedAt}) utan att visualiseringen byggs om.
// state: 'online' | 'offline' | 'underhall' | 'okand'. Inget anropar den än, så allt visas som Okänd driftstatus.
NU.live = {
  states: {online: 'Online', offline: 'Offline', underhall: 'Underhåll', okand: 'Okänd driftstatus'},
  data: {},
  set(id, v) { this.data[id] = Object.assign({}, this.data[id], v); if (NU.onLive) NU.onLive(id); },
  get(id) { return this.data[id] || {state: 'okand', verifiedAt: null}; }
};

NU.loadModel = function (onReady) {
  const done = reg => { NU.model = build(reg); onReady(NU.model); };
  if (window.__KOPPLINGAR) return done(window.__KOPPLINGAR);
  if (new URLSearchParams(location.search).has('utanregister')) return done(null);
  fetch('kopplingar.json', {cache: 'no-cache'}).then(r => r.ok ? r.json() : null).catch(() => null).then(done);
};

function build(reg) {
  GL = GLOBALS();
  const HAVE_RM = has('STAGES') && has('N') && has('E') && has('C');
  const HAVE_HD = has('REG') && has('ALIAS') && has('EXTRA');
  const REG = HAVE_HD ? G('REG') : null;
  const ALIAS = HAVE_HD ? G('ALIAS') : {};
  const KAT_REG = HAVE_HD ? G('KAT_REG') : {};
  const ID_REG = HAVE_HD ? G('ID_REG') : {};
  const ZONE_REG = HAVE_HD ? G('ZONE_REG') : [];
  const N_REG = HAVE_HD ? G('N_REG') : {};
  const STAGE_REG = HAVE_HD ? G('STAGE_REG') : {};
  const KROCK_REL = HAVE_HD ? G('KROCK_REL') : [];
  const EXTRA = HAVE_HD ? G('EXTRA') : [];
  const BORN = HAVE_HD && has('BORN') ? G('BORN') : {};
  if (HAVE_RM && has('TODAY')) NU.TODAY_PLAN = G('TODAY');
  if (HAVE_RM && has('T1')) NU.T_END = G('T1');

  const m = {areas: [], areaById: {}, comps: [], byId: {}, moons: [], rels: [], conflicts: [], warnings: [],
    sources: {register: false, roadmap: HAVE_RM, hjarnaData: HAVE_HD, demo: false}, stages: HAVE_RM ? G('STAGES') : []};

  NU.AREA_ORDER.forEach((k, i) => {
    const sa = NU.SELMA ? NU.SELMA_AREAS[k] : null;
    const a = {id: k, idx: i, name: sa ? sa.n : (REG && REG[k] && REG[k].n) || NU.AREA_FALLBACK[k], text: sa ? sa.t : (REG && REG[k] && REG[k].t) || '',
      color: NU.AREA_COLOR[k], comps: []};
    m.areas.push(a); m.areaById[k] = a;
  });

  const add = c => {
    if (m.byId[c.id]) return m.byId[c.id];
    // SELMA-hjärnan: bara jobbets delar, i SELMA:s fem system. Övriga byggs men räknas inte (inga planeter, inga kopplingar).
    if (NU.SELMA) {
      const to = NU.SELMA_OF[c.id] || (c.area === 'jobb' ? (/Jira|kalender|årshjul/i.test(c.name) ? 'planering' : 'stickan') : null);
      if (!to) return Object.assign({functions: [], nb: new Set()}, c);
      c.area = to;
    }
    c = Object.assign({description: '', registeredAt: null, installedAt: null, installedSrc: null, plannedAt: null, lastVerifiedAt: null,
      where: [], files: [], functions: [], conflicts: [], solutions: [], links: [], note: ''}, c);
    if (!m.areaById[c.area]) c.area = 'drift';
    c.seed = hash(c.id); c.nb = new Set();
    m.comps.push(c); m.byId[c.id] = c; m.areaById[c.area].comps.push(c);
    return c;
  };
  const rel = (a, b, type, source) => {
    const A = m.byId[a], B = m.byId[b];
    if (!A || !B || A === B) return;
    const key = [a, b].sort().join('|') + '|' + type;
    if (m._relKeys && m._relKeys.has(key)) return;
    (m._relKeys = m._relKeys || new Set()).add(key);
    A.nb.add(b); B.nb.add(a);
    m.rels.push({a: A, b: B, type, directed: false, source, cross: A.area !== B.area, h: (hash(key) % 2000) / 1000 - 1});
  };

  // 1. Kopplingsregistret
  const list = (reg && reg.kopplingar) || [];
  m.sources.register = !!list.length;
  if (!list.length) m.warnings.push('Kopplingsregistret (kopplingar.json) kunde inte läsas. Resten av hjärnan visas ändå.');
  for (const k of list) {
    const id = 'k:' + k.id;
    add({id, name: k.namn, description: k.vad || '', area: ID_REG[k.id] || KAT_REG[k.kategori] || 'drift',
      status: k.status === 'aktiv' ? 'installerat' : 'kommer', kind: 'Koppling', source: 'Kopplingsregistret (kopplingar.json)',
      registeredAt: day(k.registrerad), installedAt: k.status === 'aktiv' && BORN[id] ? day(BORN[id]) : null,
      installedSrc: BORN[id] ? 'första commit i repot' : null, where: k.var || [], files: k.filer || []});
  }

  // 2. Kopplingskartan, etapperna och krockarna i roadmap-data.js
  const nid = id => (ALIAS[id] && m.byId[ALIAS[id]]) ? ALIAS[id] : id;
  const ref = id => m.byId[id] ? id : m.byId[nid(id)] ? nid(id) : null;
  if (HAVE_RM) {
    for (const n of G('N')) {
      if (ALIAS[n[0]] && m.byId[ALIAS[n[0]]]) { const c = m.byId[ALIAS[n[0]]]; if (!c.mapText) c.mapText = n[4]; continue; }
      add({id: n[0], name: n[2], description: n[4], area: N_REG[n[0]] || ZONE_REG[n[1]] || 'drift',
        status: n[3] === 'plan' ? 'kommer' : 'installerat', kind: 'Del på kopplingskartan', source: 'Kopplingskartan (roadmap-data.js)',
        note: n[3] === 'temp' ? 'Tillfälligt på PC:n enligt kopplingskartan.' : '',
        installedAt: n[3] !== 'plan' && BORN[n[0]] ? day(BORN[n[0]]) : null, installedSrc: BORN[n[0]] ? 'första commit i repot' : null});
    }
    for (const [a, b] of G('E')) rel(nid(a), nid(b), 'integration', 'Kopplingskartan (roadmap-data.js)');
    for (const s of G('STAGES')) {
      const id = 's:' + s.k;
      const c = add({id, name: s.k === 'B' ? 'Buffert' : 'Etapp ' + s.k + ': ' + s.n, area: STAGE_REG[s.k] || 'familj',
        description: `${s.p} % klart enligt roadmapen. ${NU.fmtDate(s.s)} till ${NU.fmtDate(s.e)}.`,
        status: s.p >= 100 ? 'installerat' : 'kommer', kind: 'Etapp i roadmapen', source: 'Roadmapen (roadmap-data.js)',
        plannedAt: s.e, startAt: s.s, progress: s.p, isStage: true});
      s.ok.forEach((x, i) => c.functions.push({id: id + ':ok' + i, name: x, status: 'installerat'}));
      s.no.forEach((x, i) => c.functions.push({id: id + ':no' + i, name: x, status: 'kommer', plannedAt: s.e}));
    }
  }

  // 3. Arbetslistan och förslagen (EXTRA i hjarna-data.js)
  const krockList = [];
  if (HAVE_RM) G('C').forEach((c, i) => krockList.push({id: 'c:' + i, title: c[1], problem: c[2], fix: c[3], when: c[4], level: c[0],
    source: 'Roadmapen (roadmap-data.js)', date: NU.TODAY_PLAN}));
  EXTRA.forEach((x, i) => {
    if (x.cat === 'krock') { krockList.push({id: x.id, title: x.n, problem: x.t, fix: x.fix, when: x.when, level: 'mid', area: x.reg, source: 'Hjärnans egen lista (hjarna-data.js)', date: day(x.d)}); return; }
    const c = add({id: 'x:' + i, name: x.n, description: x.t, area: x.reg, status: x.cat === 'forslag' ? 'forslag' : 'kommer',
      kind: x.cat === 'forslag' ? 'Förslag' : 'Planerad funktion', source: x.cat === 'forslag' ? 'Förslag från Claude (hjarna-data.js)' : 'Arbetslistan i Drive (hjarna-data.js)',
      plannedAt: x.cat === 'kommer' && x.d ? day(x.d) : null, registeredAt: x.cat === 'forslag' ? null : null});
    (x.rel || []).map(ref).filter(Boolean).forEach(r => rel(c.id, r, 'planerad', c.source));
  });

  // 4. Krockar och lösningar: knutna till de delar KROCK_REL anger
  for (const k of krockList) {
    const mm = KROCK_REL.find(([re]) => re.test(k.title));
    k.rel = (mm ? mm[1] : []).map(ref).filter(Boolean);
    if (NU.SELMA && !k.rel.length) continue;
    k.area = NU.SELMA ? m.byId[k.rel[0]].area : k.area || (k.rel.length ? m.byId[k.rel[0]].area : null);
    k.solved = /^Beslutat|Klart/.test(k.fix || '') || /^Klart/.test(k.when || '');
    for (const r of k.rel) { m.byId[r].conflicts.push(k); if (k.fix) m.byId[r].solutions.push(k); }
    for (let i = 0; i < k.rel.length; i++) for (let j = i + 1; j < k.rel.length; j++) rel(k.rel[i], k.rel[j], 'konflikt', k.source);
    m.conflicts.push(k);
  }

  // 5. Demodata bara när ingen källa alls gick att läsa (tydligt märkt)
  if (!m.comps.length) {
    m.sources.demo = true;
    m.warnings.push('Inga datakällor kunde läsas. Det som visas är DEMODATA, inte O.R.T.I.');
    m.areas.forEach((a, ai) => { for (let i = 0; i < 5; i++) add({id: 'demo:' + a.id + i, name: 'Demokomponent ' + (ai + 1) + '.' + (i + 1), area: a.id, status: ['installerat', 'installerat', 'kommer', 'forslag', 'installerat'][i], kind: 'Demodata', source: 'Demodata', description: 'Demodata. Datakällorna kunde inte läsas.', registeredAt: NU.T_START + (ai * 5 + i) * 864e5}); });
  }
  if (!HAVE_RM) m.warnings.push('Roadmapen (roadmap-data.js) saknas: etapper, kopplingskartan och krockar visas inte.');
  if (!HAVE_HD) m.warnings.push('hjarna-data.js saknas: områdesindelningen är förenklad.');

  // Härledda fält
  for (const c of m.comps) {
    c.hasConflict = c.conflicts.some(k => !k.solved);
    c.hasSolution = c.solutions.length > 0;
    c.links = [...c.nb];
    c.degree = c.nb.size;
    // När den syns på tidslinjen: installerat = första commit eller registrering; planerat = planerat datum, annars bara i "Allt planerat"
    c.appearAt = c.status === 'installerat' ? (c.installedAt || c.registeredAt || c.startAt || NU.TODAY_PLAN || NU.T_START)
      : (c.plannedAt || null);
    c.appearKnown = c.appearAt != null;
    for (const f of c.functions) m.moons.push(Object.assign(f, {parent: c, area: c.area, seed: hash(f.id)}));
  }
  m.areas.forEach(a => a.comps.sort((x, y) => (y.degree - x.degree) || x.name.localeCompare(y.name, 'sv')));
  delete m._relKeys;
  m.counts = {};
  for (const k of Object.keys(NU.STATUS)) m.counts[k] = 0;
  for (const c of m.comps) m.counts[c.status]++;
  m.counts.krock = m.conflicts.filter(k => !k.solved).length;
  m.counts.losning = m.conflicts.filter(k => k.fix).length;
  if (HAVE_RM) { const S = G('STAGES').filter(s => !s.buf); const tot = S.reduce((a, s) => a + (s.e - s.s), 0); m.progress = Math.round(S.reduce((a, s) => a + s.p * (s.e - s.s), 0) / tot); }
  return m;
}
})();
