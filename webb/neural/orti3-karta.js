/*
 * ORTI 3.0-kartan i hjärnan (webb/neural/orti3-karta.js): en visuell roadmap och en processkarta över hjärnan.
 *   Roadmap   ritas helt från statuskällan orti3-status.json (via neural/orti3.js): etapper, alla uppgifter, status,
 *             beroenden och "Vi är här". Inga egna siffror här.
 *   Processen visar hur en uppgift går från idé till klar enligt Nexus gemensamma regler (AGENTS.md, coordinator/README.md):
 *             egen gren, förfrågan, oberoende granskning (högst tre rundor), Yuri godkänner och för in, statusen uppdateras.
 * Öppnas med ?orti3=karta, ?orti3=process (eller #orti3=karta), knappen Karta i statuspanelen och vänsterpanelen,
 * sökorden "karta"/"process", och NU.orti3.karta('roadmap' | 'process').
 */
(function () {
'use strict';
const NU = window.NU, O3 = NU.orti3;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
let view = 'roadmap', R = null;

// MARK: - Processen (från Nexus regler; ändras bara när reglerna ändras)

const LANES = [
  {id: 'yuri', n: 'Yuri', s: 'äger besluten', c: '#E3AE4A'},
  {id: 'utf', n: 'Utförare', s: 'Claude eller GPT', c: '#48DFF5'},
  {id: 'gr', n: 'Granskare', s: 'den andra AI:n', c: '#B58CFF'},
  {id: 'gh', n: 'Nexus på GitHub', s: 'allt sparas här', c: '#C4E4F2'},
  {id: 'nu', n: 'Hjärnan', s: 'ORTI 3.0-status', c: '#4ED6A0'}
];
const STEPS = [
  {nr: 1, lane: 'yuri', col: 0, n: 'Idé eller beslut', t: 'Du säger vad som ska göras, eller tar ett ägarbeslut på ett kort.'},
  {nr: 2, lane: 'utf', col: 1, n: 'Reservera uppgiften', t: 'Utföraren skriver sitt namn, sin gren och datum i uppgiftsregistret, så ingen annan tar samma sak.'},
  {nr: 3, lane: 'utf', col: 2, n: 'Ändra i egen gren', t: 'Allt görs i en egen gren (claude/… eller gpt/…). Aldrig direkt i huvudgrenen.'},
  {nr: 4, lane: 'gh', col: 3, n: 'Förfrågan', t: 'En förfrågan (pull request) med uppgifts-ID och hela commit-koden, så alla vet exakt vad som granskas.'},
  {nr: 5, lane: 'gr', col: 4, n: 'Oberoende granskning', t: 'Den andra AI:n granskar. Codex startas med ”@codex review”. Ingen AI godkänner sitt eget arbete.'},
  {nr: 6, lane: 'utf', col: 4, n: 'Rättelser', t: 'Utföraren rättar fynden och lämnar en ny commit. Högst tre rundor, sedan avgör du.'},
  {nr: 7, lane: 'yuri', col: 5, n: 'Godkänn och för in', t: 'Bara du, som MrOrtiiz: Approve och sedan Merge. Huvudgrenen är låst för alla andra.'},
  {nr: 8, lane: 'nu', col: 6, n: 'Statusen uppdateras', t: 'Claude för in resultatet i statuskällan. Då syns det här i hjärnan och i roadmapen.'}
];
// pilar: [från, till, etikett, typ]
const FLOW = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 6, 'fynd', 'loop'], [6, 5, 'ny commit', 'loop'], [5, 7, 'inga fynd'], [7, 8]];
const GATES = [
  ['Inga hemligheter', 'Nycklar, lösenord och privata loggar hamnar aldrig i repot eller i chatten.'],
  ['Ingen automation', 'AI:erna körs bara för hand tills du beslutat annat (O3-110).'],
  ['0 kr i nya API-kostnader', 'Inga betalda anrop utan ditt beslut.'],
  ['Konflikt → du avgör', 'Säger Drive och GitHub olika saker gäller GitHub, och du får frågan.'],
  ['Stopp när som helst', 'Du kan stoppa allt. Omstart kräver ditt ja.']
];

// MARK: - Öppna och stänga

function init() {
  const host = document.createElement('section');
  host.id = 'o3map'; host.className = 'closed'; host.setAttribute('aria-label', 'ORTI 3.0: karta och process');
  host.innerHTML = `<div class="mhead glass"><div><div class="muted small">ORTI 3.0 · ny roadmap</div><h2>Karta</h2></div>
    <div class="seg" role="tablist"><button type="button" data-v="roadmap" role="tab">Roadmap</button><button type="button" data-v="process" role="tab">Processen</button></div>
    <button class="ib icon x" type="button" id="b-o3mapclose" aria-label="Stäng kartan"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="mbody" id="o3mapbody"></div>`;
  document.body.appendChild(host);
  host.querySelectorAll('.seg button').forEach(b => b.onclick = () => { view = b.dataset.v; render(); });
  $('b-o3mapclose').onclick = close;
  addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) close(); });
  addEventListener('resize', () => { if (isOpen() && view === 'process') render(); });
}
const isOpen = () => $('o3map') && !$('o3map').classList.contains('closed');
function open(v) {
  if (!$('o3map')) init();
  const res = window.__o3 && window.__o3.res();
  R = res && res.calc || null;
  view = v === 'process' ? 'process' : 'roadmap';
  $('o3map').classList.remove('closed');
  document.body.classList.add('o3map-on');
  render();
}
function close() {
  if (!isOpen()) return;
  $('o3map').classList.add('closed');
  document.body.classList.remove('o3map-on');
}

function render() {
  $('o3map').querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === view)));
  $('o3map').querySelector('h2').textContent = view === 'roadmap' ? 'Roadmap' : 'Så går en uppgift till';
  const body = $('o3mapbody');
  body.innerHTML = view === 'roadmap' ? roadmap() : process();
  body.scrollTop = 0;
  if (view === 'roadmap') bindRoadmap(body);
}

// MARK: - Roadmap

const STO = {klar: 0, granskning: 1, pagar: 1, blockerad: 4, planerad: 4};
function card(u) {
  const s = O3.STATUS[u.status];
  return `<button type="button" class="mcard s-${u.status}${u.villkorad ? ' vill' : ''}" data-id="${esc(u.id)}" data-dep="${esc((u.beroenden || []).join(' '))}" style="--c:${s.c}">
    <span class="top"><span class="o3dot" style="background:${s.c}"></span><span class="id">${esc(u.id)}</span><span class="who">${esc(u.ansvarig)}</span></span>
    <span class="nm">${esc(u.namn)}</span>
    <span class="st">${esc(s.n)}${u.villkorad ? ' · bara om du beslutar' : ''}${u.status !== 'klar' ? ` · ${O3.range(u.kvar)} h` : ''}</span></button>`;
}
function roadmap() {
  if (!R) return `<div class="o3alert">Statusen kunde inte läsas, så ingen roadmap visas hellre än en gissad.</div>`;
  const cur = R.current;
  const order = R.aterstar.map(u => u.id);
  const sortE = e => e.uppg.slice().sort((a, b) => (a.status === 'klar') - (b.status === 'klar') || (STO[a.status] - STO[b.status]) || (order.indexOf(a.id) - order.indexOf(b.id)));
  let h = `<div class="mtrack">${R.etapper.map(e => {
    const w = Math.max(e.progress.min, 0), w2 = Math.max(e.progress.max, 2);
    return `<div class="seg3 ${e === cur ? 'cur' : e.klar ? 'done' : ''}"><div class="lbl"><b>Etapp ${e.nr}</b>${e.klar ? ' · klar' : e === cur ? ' · vi är här' : ''}</div>
      <div class="bar"><i style="width:${w2}%;opacity:.45"></i><i style="width:${w}%"></i>${e === cur ? `<span class="here" style="left:${Math.min(96, Math.max(4, w2))}%"></span>` : ''}</div></div>`;
  }).join('<span class="arr">›</span>')}</div>`;
  h += `<div class="msum"><span><b>${O3.pctRange(R.progress)}</b> verifierat klart</span><span><b>${R.klara.length}</b> av ${R.data.uppgifter.length} steg klara</span><span><b>${O3.range(R.kvar)} h</b> kvar</span>
    <span class="legend">${Object.entries(O3.STATUS).map(([, s]) => `<i><span class="o3dot" style="background:${s.c}"></span>${s.n}</i>`).join('')}</span></div>`;
  h += `<div class="mcols">${R.etapper.map(e => {
    const list = sortE(e), done = list.filter(u => u.status === 'klar'), vill = list.filter(u => u.villkorad && u.status !== 'klar'), rest = list.filter(u => u.status !== 'klar' && !u.villkorad);
    return `<div class="mcol ${e === cur ? 'cur' : e.klar ? 'done' : ''}">
      <div class="mch"><div class="nr">${e.nr}</div><div><h3>${esc(e.namn)}</h3><div class="muted small">${e.klar ? `Klar · alla ${done.length} steg verifierade` : `${done.length} av ${list.length - vill.length} klara · ${O3.pctRange(e.progress)} · kvar ${O3.range(e.kvar)} h`}</div></div></div>
      ${e === cur ? `<div class="mhere">● Vi är här</div>` : ''}
      <p class="mgoal">${esc(e.mal)}</p>
      ${rest.length ? `<div class="mlist">${rest.map(card).join('')}</div>` : `<div class="mallklar">✓ Alla steg är verifierat klara</div>`}
      ${vill.length ? `<div class="mvill"><div class="muted small">Görs bara om du beslutar det</div><div class="mlist">${vill.map(card).join('')}</div></div>` : ''}
      ${done.length ? `<details class="mdone"><summary>✓ ${done.length} klara steg</summary><div class="mlist">${done.map(card).join('')}</div></details>` : ''}
    </div>`;
  }).join('')}</div>`;
  h += `<div class="note">Tryck på ett steg för att se det i hjärnan. Håll pekaren över ett steg (eller tryck länge) för att se vad det väntar på. Siffrorna kommer från statuskällan, revision ${R.data.roadmap.revision}, verifierad ${esc(O3.fmtTime(R.verifiedAt))}.</div>`;
  return h;
}
function bindRoadmap(body) {
  const cards = [...body.querySelectorAll('.mcard')];
  const mark = id => {
    cards.forEach(c => c.classList.remove('dep', 'req', 'me'));
    if (!id) { body.classList.remove('hl'); return; }
    const me = cards.find(c => c.dataset.id === id); if (!me) return;
    body.classList.add('hl'); me.classList.add('me');
    const deps = new Set(me.dataset.dep.split(' ').filter(Boolean));
    cards.forEach(c => { if (deps.has(c.dataset.id)) c.classList.add('dep'); if (c.dataset.dep.split(' ').includes(id)) c.classList.add('req'); });
    body.querySelectorAll('details.mdone').forEach(d => { if (d.querySelector('.dep,.req')) d.open = true; });
  };
  cards.forEach(c => {
    c.onmouseenter = c.onfocus = () => mark(c.dataset.id);
    c.onmouseleave = c.onblur = () => mark(null);
    let t = null;
    c.ontouchstart = () => { t = setTimeout(() => { t = 'long'; mark(c.dataset.id); }, 420); };
    c.ontouchend = e => { if (t === 'long') { e.preventDefault(); setTimeout(() => mark(null), 1800); } else clearTimeout(t); t = null; };
    c.onclick = () => { close(); O3.open({fokus: c.dataset.id}); };
  });
}

// MARK: - Processen

function process() {
  const narrow = innerWidth < 760;
  let h = `<p class="mintro">Varje uppgift i ORTI 3.0 går samma väg. Två AI delar på arbetet: den ena gör, den andra granskar. Bara du kan föra in något i Nexus huvudgren.</p>`;
  h += narrow ? processList() : processSvg();
  h += `<h3 class="o3h">Grindar som alltid gäller</h3><div class="mgates">${GATES.map(([n, t]) => `<div><b>${esc(n)}</b><span>${esc(t)}</span></div>`).join('')}</div>`;
  h += `<div class="note">Exempel: meddelandevägen (O3-107) gick hela vägen den 17 december. GPT reserverade och gjorde ändringen, Claude granskade och svarade, GPT kvitterade, och du förde in den.</div>`;
  return h;
}
function processList() {
  const L = Object.fromEntries(LANES.map(l => [l.id, l]));
  return `<ol class="mvlist">${STEPS.map(s => `<li style="--c:${L[s.lane].c}"><span class="nr">${s.nr}</span><div><span class="who">${esc(L[s.lane].n)}</span><b>${esc(s.n)}</b><p>${esc(s.t)}</p>${s.nr === 6 ? '<span class="loop">↺ Tillbaka till granskningen, högst tre rundor</span>' : ''}</div></li>`).join('')}</ol>`;
}
function processSvg() {
  const LW = 140, CW = 172, NW = 150, NH = 62, LH = 92, TOP = 8, W = LW + 14 + 6 * CW + NW + 96;
  const H = TOP + LANES.length * LH + 8;
  const li = Object.fromEntries(LANES.map((l, i) => [l.id, i]));
  const pos = s => ({x: LW + 14 + s.col * CW, y: TOP + li[s.lane] * LH + (LH - NH) / 2});
  const S = Object.fromEntries(STEPS.map(s => [s.nr, s]));
  let g = `<svg class="mproc" viewBox="0 0 ${W} ${H}" role="img" aria-label="Processkarta: hur en uppgift går från idé till klar"><defs>
    <marker id="o3ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#C4E4F2"/></marker>
    <marker id="o3arl" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#B58CFF"/></marker></defs>`;
  LANES.forEach((l, i) => {
    const y = TOP + i * LH;
    g += `<rect x="0" y="${y + 3}" width="${W}" height="${LH - 6}" rx="16" fill="${l.c}" fill-opacity="${i % 2 ? .035 : .055}"/>`;
    g += `<text x="18" y="${y + LH / 2 - 3}" class="ln" fill="${l.c}">${esc(l.n)}</text><text x="18" y="${y + LH / 2 + 15}" class="ls">${esc(l.s)}</text>`;
  });
  FLOW.forEach(([a, b, lbl, typ]) => {
    const A = pos(S[a]), B = pos(S[b]);
    let d, lx, ly;
    if (typ === 'loop') {
      const up = li[S[a].lane] > li[S[b].lane];
      const x = A.x + NW / 2 + (up ? 26 : -26);
      d = up ? `M${x} ${A.y} L${x} ${B.y + NH}` : `M${x} ${A.y + NH} L${x} ${B.y}`;
      lx = x + (up ? 8 : -8); ly = (A.y + B.y + NH) / 2 + 4;
      g += `<path d="${d}" class="fl loop" marker-end="url(#o3arl)"/><text x="${lx}" y="${ly}" class="fll" text-anchor="${up ? 'start' : 'end'}">${esc(lbl)}</text>`;
      return;
    }
    const x1 = A.x + NW, y1 = A.y + NH / 2, x2 = B.x, y2 = B.y + NH / 2, mx = (x1 + x2) / 2;
    d = y1 === y2 ? `M${x1} ${y1} L${x2 - 2} ${y2}` : `M${x1} ${y1} C${mx + 10} ${y1} ${mx - 10} ${y2} ${x2 - 2} ${y2}`;
    g += `<path d="${d}" class="fl" marker-end="url(#o3ar)"/>`;
    if (lbl) g += `<text x="${x1 + 6}" y="${y1 + 18}" class="fll" text-anchor="start">${esc(lbl)}</text>`;
  });
  STEPS.forEach(s => {
    const p = pos(s), l = LANES[li[s.lane]];
    g += `<g class="nd" tabindex="0"><title>${esc(s.n)}: ${esc(s.t)}</title><rect x="${p.x}" y="${p.y}" width="${NW}" height="${NH}" rx="14" fill="#071524" fill-opacity=".85" stroke="${l.c}" stroke-opacity=".55"/>
      <circle cx="${p.x + 18}" cy="${p.y + 20}" r="10" fill="${l.c}" fill-opacity=".18" stroke="${l.c}" stroke-opacity=".6"/><text x="${p.x + 18}" y="${p.y + 24}" class="nn" text-anchor="middle" fill="${l.c}">${s.nr}</text>
      ${wrap(s.n, 13).map((t, i) => `<text x="${p.x + 34}" y="${p.y + 24 + i * 16}" class="nt">${esc(t)}</text>`).join('')}</g>`;
  });
  // klar-flagga
  const e = pos(S[8]);
  g += `<path d="M${e.x + NW} ${e.y + NH / 2} L${e.x + NW + 30} ${e.y + NH / 2}" class="fl" marker-end="url(#o3ar)"/><text x="${e.x + NW + 36}" y="${e.y + NH / 2 + 5}" class="done">✓ Klar</text></svg>`;
  g += `<div class="msteps">${STEPS.map(s => `<div style="--c:${LANES[li[s.lane]].c}"><span class="nr">${s.nr}</span><b>${esc(s.n)}</b><span>${esc(s.t)}</span></div>`).join('')}</div>`;
  return `<div class="mprocwrap">${g}</div>`;
}
function wrap(t, n) {
  const out = []; let line = '';
  t.split(' ').forEach(w => { if ((line + ' ' + w).trim().length > n && line) { out.push(line); line = w; } else line = (line + ' ' + w).trim(); });
  if (line) out.push(line);
  return out.slice(0, 2);
}

O3.karta = open;
NU.o3karta = {open, close, isOpen};
})();
