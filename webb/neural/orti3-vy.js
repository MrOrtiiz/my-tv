/*
 * ORTI 3.0 i hjärnan (webb/neural/orti3-vy.js): ingången, statuspanelen och kopplingen till solsystemen.
 * All logik och alla siffror kommer från neural/orti3.js och källan orti3-status.json, samma som det korta svaret
 * på statusfrågor och kommandoraden (tools/orti3/status.mjs). Den här filen ritar bara.
 *
 * Gränssnitt för att öppna statusen (dokumenterat i docs/orti3.md):
 *   adress   ?orti3 | ?orti3=O3-E1 | ?orti3=O3-203 | &fraga=Var%20är%20vi   (eller samma sak efter #, utan omladdning)
 *   skript   NU.orti3.open({fokus: 'O3-203', fraga: 'Hur mycket är kvar?'})
 *   meddelande  window.postMessage({typ: 'orti3', fokus, fraga}, origin)   (bara från samma ursprung)
 *   sökfältet   "Status på ORTI 3.0", "Var är vi?", "Hur mycket är kvar?", "Vad återstår att göra?"
 */
(function () {
'use strict';
const NU = window.NU, O3 = NU.orti3, S = NU.scene;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
let res = {state: 'laddar'}, R = null, tab = 'oversikt', focus = null, answer = null, focusing = false, UI = null;

const st = u => `<span class="st" style="color:${O3.STATUS[u.status].c}"><span class="o3dot" style="background:${O3.STATUS[u.status].c}"></span>${O3.STATUS[u.status].n}${u.villkorad ? ' · villkorad' : ''}</span>`;
const mark = m => m && m !== 'verifierat' ? `<span class="o3mark ${m}">${esc(O3.MARK[m])}</span>` : '';
const taskBtn = u => `<button type="button" class="o3task" data-o3="${esc(u.id)}"><span class="id">${esc(u.id)}</span><span class="nm">${esc(u.namn)}<br><span class="muted small">${esc(u.ansvarig)}${u.markning !== 'verifierat' ? ' · ' + esc(O3.MARK[u.markning]) : ''}</span></span>${st(u)}</button>`;
const stateTag = () => {
  const t = {ok: ['ok', 'Aktuell'], gammal: ['gammal', 'För gammal'], saknas: ['saknas', 'Data saknas'], fel: ['fel', 'Kunde inte hämtas'], laddar: ['', 'Hämtar …']}[res.state];
  return `<span class="o3state ${t[0]}">${t[1]}</span>`;
};

// MARK: - Start

function init() {
  UI = NU.ui;
  $('b-o3').onclick = () => isOpen() ? hide() : open({});
  $('b-o3close').onclick = () => hide();
  O3.load(O3.SRC, r => {
    res = r; R = r.calc || null; window.__o3 = {res: () => res};
    renderLeft(); if (isOpen()) render();
    fromUrl();
  });
  addEventListener('hashchange', fromUrl);
  addEventListener('message', e => { if (e.origin === location.origin && e.data && e.data.typ === 'orti3') open({fokus: e.data.fokus, fraga: e.data.fraga}); });
  addEventListener('resize', () => { if (isOpen()) UI.layoutOffset(); });
  renderLeft();
}
function fromUrl() {
  const q = new URLSearchParams(location.search), hp = location.hash.match(/^#orti3(?:=([^&]*))?(?:&(.*))?$/);
  let fokus = null, fraga = null, on = false;
  if (q.has('orti3')) { on = true; fokus = q.get('orti3') || null; fraga = q.get('fraga'); }
  if (hp) { on = true; fokus = hp[1] ? decodeURIComponent(hp[1]) : fokus; const hq = new URLSearchParams(hp[2] || ''); if (hq.has('fraga')) fraga = hq.get('fraga'); }
  if (on) open({fokus: fokus && fokus !== 'status' ? fokus : null, fraga});
}

// MARK: - Öppna, stäng och fokusera

function isOpen() { return $('o3') && !$('o3').classList.contains('closed'); }
function open(o) {
  o = o || {};
  const g = $('guardian'); if (g) g.remove();
  if (UI.nav().level < 2) { focusing = true; try { UI.go(2); } finally { focusing = false; } }
  $('right').classList.add('closed');
  if (UI.MOBILE()) UI.toggleLeft(false);
  $('o3').classList.remove('closed'); $('b-o3').setAttribute('aria-pressed', 'true');
  answer = o.fraga ? {q: o.fraga} : null;
  focus = null; tab = 'oversikt';
  const kv = String(o.fokus || '').toLowerCase();
  if (kv === 'karta' || kv === 'roadmap' || kv === 'process') { o.fokus = null; setTimeout(() => O3.karta && O3.karta(kv === 'process' ? 'process' : 'roadmap'), 0); }
  if (o.fokus && R) {
    const id = String(o.fokus).toUpperCase().replace(/^E(\d)$/, 'O3-E$1');
    if (R.byId[id]) { focus = id; tab = 'uppgift'; }
    else if (R.etapper.find(e => e.id === id)) { tab = 'uppgifter'; showArea(R.etapper.find(e => e.id === id).omrade, tasksIn(id)); }
  }
  render();
  if (focus) showTask(R.byId[focus]);
  UI.layoutOffset();
}
function hide(silent) {
  if (!isOpen()) return;
  $('o3').classList.add('closed'); $('b-o3').setAttribute('aria-pressed', 'false');
  if (!silent) { S.highlight = null; if (UI.nav().level === 3) { UI.go(2); } }
  UI.layoutOffset();
}
// komponent-ID i källan → hjärnans ID (kopplingskartans noder som också finns i registret heter k:… i hjärnan)
const cid = id => { const m = UI.model; if (m.byId[id]) return id; const al = typeof ALIAS !== 'undefined' && ALIAS[id]; return al && m.byId[al] ? al : null; };
const comps = u => [...new Set((u.komponenter || []).map(cid).filter(Boolean))];
const tasksIn = eid => R.data.uppgifter.filter(u => u.etapp === eid);
// Visa berörd del av hjärnan: res till solsystemet och lys upp komponenterna (detaljerna stannar i statuspanelen)
function showArea(area, tasks) {
  const m = UI.model, ids = new Set();
  (tasks || []).forEach(u => comps(u).forEach(c => ids.add(c)));
  if (!m.areaById[area]) return;
  focusing = true;
  try { UI.go(3, area); } finally { focusing = false; }
  $('right').classList.add('closed');
  const hl = new Set(ids); hl.add('area:' + area); ids.forEach(c => hl.add('area:' + m.byId[c].area));
  S.highlight = ids.size ? hl : null; S.relTypes = null;
  UI.layoutOffset();
}
function showTask(u) { if (!u) return; showArea(u.omrade, [u]); }

// MARK: - Vänsterpanelen: ingången

function renderLeft() {
  const el = $('o3sec'); if (!el) return;
  let h = `<h3>ORTI 3.0<span class="new">Ny roadmap</span></h3>`;
  if (res.state === 'laddar') h += `<div class="muted small">Hämtar statusen …</div>`;
  else if (!R) h += `<div class="o3alert">${esc(res.error || 'Statusen kunde inte läsas.')}</div>`;
  else {
    const e = R.current;
    h += `<div class="small"><b>Vi är här:</b> etapp ${e.nr} av ${R.etapper.length}, ${esc(e.namn)}</div>`;
    h += `<div class="o3band" title="Verifierat klart ${O3.pctRange(R.progress)}"><i style="left:${R.progress.min}%;width:${Math.max(1.5, R.progress.max - R.progress.min)}%"></i></div>`;
    h += `<div class="muted small" style="margin-top:6px">Verifierat klart ${O3.pctRange(R.progress)} · kvar ${O3.range(R.kvar)} h</div>`;
    if (res.state === 'gammal') h += `<div class="o3alert gammal" style="margin-top:8px">För gammal: senast verifierad ${esc(O3.fmtTime(R.verifiedAt))}.</div>`;
  }
  h += `<button class="ib open" type="button" id="b-o3left">Visa projektstatus</button>`;
  h += `<div class="o3leftmap"><button class="ib" type="button" data-map="roadmap">Roadmap</button><button class="ib" type="button" data-map="process">Processen</button></div>`;
  el.innerHTML = h;
  $('b-o3left').onclick = () => open({});
  el.querySelectorAll('[data-map]').forEach(b => b.onclick = () => O3.karta(b.dataset.map));
}

// MARK: - Statuspanelen

function render() {
  const sub = $('o3sub'), body = $('o3body');
  if (!R) {
    $('o3title').textContent = 'ORTI 3.0';
    sub.innerHTML = stateTag();
    $('o3tabs').innerHTML = '';
    body.innerHTML = res.state === 'laddar' ? '<div class="muted">Hämtar statusen …</div>'
      : `<div class="o3alert">${esc(res.error || 'Statusen kunde inte läsas.')}</div><p class="muted small">Ingen status visas hellre än gissad status. Källan är <code>webb/orti3-status.json</code>; se docs/orti3.md.</p>`;
    return;
  }
  const d = R.data;
  $('o3title').textContent = d.roadmap.namn;
  sub.innerHTML = `${stateTag()} <span class="muted">version ${esc(d.roadmap.version)} · senast verifierad ${esc(O3.fmtTime(R.verifiedAt))}</span>`;
  const T = [['oversikt', 'Översikt'], ['uppgifter', 'Uppgifter'], ['hinder', 'Hinder och beslut'], ['metod', 'Källa och metod']];
  if (focus) T.splice(1, 0, ['uppgift', focus]);
  if (!T.find(t => t[0] === tab)) tab = 'oversikt';
  $('o3tabs').innerHTML = T.map(([k, n]) => `<button type="button" role="tab" data-t="${k}" aria-selected="${k === tab}">${esc(n)}</button>`).join('');
  $('o3tabs').innerHTML += `<button type="button" class="o3maptab" data-map="roadmap" title="Visuell roadmap och processkarta">Karta</button>`;
  $('o3tabs').querySelectorAll('button').forEach(b => b.onclick = () => { if (b.dataset.map) { O3.karta(b.dataset.map); return; } tab = b.dataset.t; render(); });
  let h = '';
  if (res.state === 'gammal') h += `<div class="o3alert gammal">Statusen är för gammal: senast verifierad ${esc(O3.fmtTime(R.verifiedAt))}, mer än ${d.maxAlderDagar} dagar sedan. Den kan vara inaktuell.</div>`;
  if (answer && tab === 'oversikt') h += `<div class="o3answer"><span class="q">Du frågade: ”${esc(answer.q)}”</span>${esc(O3.summary(d))}</div>`;
  if (tab === 'oversikt') h += overview();
  else if (tab === 'uppgift') h += taskDetail(R.byId[focus]);
  else if (tab === 'uppgifter') h += taskList();
  else if (tab === 'hinder') h += blockers();
  else if (tab === 'metod') h += method();
  body.innerHTML = h;
  bind(body);
  body.querySelectorAll('[data-map]').forEach(b => b.onclick = () => O3.karta(b.dataset.map));
  body.querySelectorAll('[data-etapp]').forEach(b => b.onclick = () => { const e = R.etapper.find(x => x.id === b.dataset.etapp); tab = 'uppgifter'; focus = null; render(); showArea(e.omrade, e.uppg); });
  body.querySelectorAll('[data-comp]').forEach(b => b.onclick = () => { const c = UI.model.byId[b.dataset.comp]; if (!c) return; hide(true); UI.go(4, c.area, c.id); });
  body.querySelectorAll('[data-area3]').forEach(b => b.onclick = () => showArea(b.dataset.area3, focus ? [R.byId[focus]] : []));
}

function overview() {
  const d = R.data, e = R.current;
  let h = `<div class="o3mapbtns"><button type="button" class="ib" data-map="roadmap">◫ Visuell roadmap</button><button type="button" class="ib" data-map="process">⇢ Processkarta</button></div>`;
  h += `<div class="o3steps">${R.etapper.map(x => `<button type="button" data-etapp="${x.id}" class="${x === e ? 'cur' : x.klar ? 'done' : ''}"><b>ETAPP ${x.nr}</b>${esc(x.namn)}${x === e ? '<br><span class="o3here">● Vi är här</span>' : ''}</button>`).join('')}</div>`;
  h += `<div class="o3kpi"><div><div class="o3big">${O3.pctRange(R.progress)}</div><small>verifierat klart av hela ORTI 3.0 (arbetstimmar)</small><div class="o3band"><i style="left:${R.progress.min}%;width:${Math.max(1.5, R.progress.max - R.progress.min)}%"></i></div></div>`;
  h += `<div><div class="o3big">${O3.range(R.kvar)} h</div><small>kvar, osäkerhet ${O3.OSAK[R.osakerhet]}. Arbetstid, inte kalendertid.</small></div></div>`;
  h += `<div class="card"><h4>Etapp ${e.nr}: ${esc(e.namn)}</h4><p>${esc(e.mal)}</p>${mark(e.markning)}<dl><dt>Framsteg</dt><dd>${O3.pctRange(e.progress)} verifierat klart</dd><dt>Kvar</dt><dd>${O3.range(e.kvar)} h</dd><dt>Slutdatum</dt><dd>${e.slutdatum.datum ? O3.fmtDate(e.slutdatum.datum) : 'Saknas'}<br><span class="muted small">${esc(e.slutdatum.grund)}</span></dd></dl></div>`;
  h += `<h3 class="o3h">Nästa steg</h3><ol class="small" style="padding-left:18px;margin:6px 0 12px">${R.nasta.map(s => `<li style="margin:4px 0">${esc(s.text)}${s.uppgift ? ` <button type="button" class="muted" data-o3="${esc(s.uppgift)}">(${esc(s.uppgift)})</button>` : ''}</li>`).join('')}</ol>`;
  const grp = (title, list) => list.length ? `<h3 class="o3h">${title}</h3><div class="list">${list.map(taskBtn).join('')}</div>` : '';
  h += grp('Pågår', R.pagar);
  h += grp('Inväntar granskning', R.granskning);
  h += grp('Blockerat', R.blockerade.filter(u => !u.villkorad));
  h += grp('Verifierat klart', R.klara);
  h += `<div class="card"><h4>Beslut som behövs från Yuri: ${R.beslut.length}</h4><p>${esc(R.beslut[0] ? R.beslut[0].fraga : '')}</p><button type="button" class="ib" data-tab="hinder">Visa hinder och beslut</button></div>`;
  h += `<a class="ib" href="orti3-genomgang.html" style="margin:6px 0 4px;text-decoration:none">▶︎ Spela genomgången: alla steg som är kvar</a>`;
  h += `<div class="note">Projektstatus, inte driftstatus: att något är installerat säger inte om det är online. Ingen liveövervakning är inkopplad än (O3-304).</div>`;
  return h;
}

function taskList() {
  return R.etapper.map(e => `<div class="card"><h4>Etapp ${e.nr}: ${esc(e.namn)}</h4>${mark(e.markning)}<div class="muted small">${O3.pctRange(e.progress)} verifierat klart · kvar ${O3.range(e.kvar)} h · osäkerhet ${O3.OSAK[e.osakerhet]}</div>
    <details style="margin:8px 0"><summary class="small">Klart när</summary><ul class="small" style="padding-left:18px">${e.kriterier.map(k => `<li>${esc(k)}</li>`).join('')}</ul><div class="muted small">${esc(e.kriterierKalla || '')}</div></details>
    <div class="list">${R.aterstar.filter(u => u.etapp === e.id).concat(e.uppg.filter(u => u.status === 'klar' || u.villkorad)).map(taskBtn).join('')}</div></div>`).join('')
    + `<div class="note">Ordningen är den som återstår: beroenden först. Tryck på en uppgift för att se den i hjärnan.</div>`;
}

function taskDetail(u) {
  if (!u) return '<div class="muted">Uppgiften finns inte i källan.</div>';
  const m = UI.model, e = R.etapper.find(x => x.id === u.etapp);
  const cs = comps(u).map(id => m.byId[id]);
  const missing = (u.komponenter || []).filter(id => !cid(id));
  let h = `<div style="margin-bottom:8px">${st(u)} ${mark(u.markning)}</div><h3 style="font-size:16px;margin:4px 0 6px">${esc(u.namn)}</h3><p>${esc(u.text || '')}</p>`;
  h += `<div class="o3stg">${O3.STEG.map(([k, n]) => `<span class="${u.steg[k] ? 'on' : ''}">${u.steg[k] ? '✓' : '○'} ${n}</span>`).join('')}</div>`;
  h += `<dl><dt>ID</dt><dd>${esc(u.id)}${u.nexus ? ` · Nexus ${esc(u.nexus)}` : ''}</dd><dt>Etapp</dt><dd><button type="button" data-etapp="${e.id}">${e.nr}: ${esc(e.namn)}</button></dd><dt>Ansvarig</dt><dd>${esc(u.ansvarig)}${u.granskare ? ` · granskare ${esc(u.granskare)}` : ''}</dd><dt>Insats</dt><dd>${O3.range(u.insats)} h totalt</dd><dt>Kvar</dt><dd>${u.status === 'klar' ? '0 h' : O3.range(u.kvar) + ' h'} · osäkerhet ${O3.OSAK[u.osakerhet]}</dd>`;
  if (u.aldreDatum) h += `<dt>Äldre datum</dt><dd>${O3.fmtDate(u.aldreDatum)} <span class="muted small">(inte avstämt)</span></dd>`;
  if ((u.beroenden || []).length) h += `<dt>Beror på</dt><dd>${u.beroenden.map(b => `<button type="button" data-o3="${esc(b)}" style="color:${O3.STATUS[R.byId[b].status].c}">${esc(b)}</button>`).join(', ')}</dd>`;
  const after = R.data.uppgifter.filter(x => (x.beroenden || []).includes(u.id));
  if (after.length) h += `<dt>Krävs för</dt><dd>${after.map(b => `<button type="button" data-o3="${esc(b.id)}">${esc(b.id)}</button>`).join(', ')}</dd>`;
  h += `</dl>`;
  if (u.blockerare) h += `<div class="o3alert">${esc(u.blockerare)}</div>`;
  h += u.verifiering ? `<div class="card"><h4>Verifiering</h4><p>${esc(u.verifiering.underlag)}</p><div class="muted small">${esc(u.verifiering.av)} · ${esc(O3.fmtTime(u.verifiering.tid))}</div></div>` : `<div class="note">Ingen verifiering ännu.</div>`;
  const A = m.areaById[u.omrade];
  h += `<h3 class="o3h">Berörd del av hjärnan</h3>`;
  if (A) h += `<div class="list"><button type="button" data-area3="${A.id}"><span class="dot" style="background:${A.color}"></span>${esc(A.name)}<small>Solsystem</small></button>${cs.map(c => { const lv = NU.live.get(c.id); return `<button type="button" data-comp="${esc(c.id)}"><span class="ring ${c.status}" style="color:${m.areaById[c.area].color}"></span>${esc(c.name)}<small>${NU.STATUS[c.status].n} · ${NU.live.states[lv.state]}</small></button>`; }).join('')}</div>`;
  if (missing.length) h += `<div class="note">Finns inte i hjärnans källor: ${missing.map(esc).join(', ')}.</div>`;
  h += `<div class="note">Status i källan (installerat, kommer) är projektstatus. Driftstatus visas som okänd tills liveövervakningen är inkopplad.</div>`;
  return h;
}

function blockers() {
  let h = `<h3 class="o3h">Beslut som behövs från Yuri</h3>`;
  h += R.beslut.map(b => `<div class="card"><h4>${esc(b.id)}: ${esc(b.fraga)}</h4>${mark(b.markning)}<p>${esc(b.forslag || '')}</p><div class="muted small">${b.senast ? 'Senast ' + O3.fmtDate(b.senast) + ' (äldre plan) · ' : ''}Påverkar ${(b.paverkar || []).map(x => `<button type="button" data-o3="${esc(x)}">${esc(x)}</button>`).join(', ')}</div></div>`).join('');
  h += `<h3 class="o3h">Hinder</h3>` + R.hinder.map(x => `<div class="card"><h4>${esc(x.id)}</h4><p>${esc(x.text)}</p><div class="muted small">Påverkar ${(x.paverkar || []).map(y => `<button type="button" data-o3="${esc(y)}">${esc(y)}</button>`).join(', ')}</div></div>`).join('');
  if (R.villkorade.length) h += `<h3 class="o3h">Görs bara om Yuri beslutar det</h3><div class="list">${R.villkorade.map(taskBtn).join('')}</div>`;
  return h;
}

function method() {
  const d = R.data;
  return `<div class="card"><h4>Statuskälla</h4><p><code>webb/orti3-status.json</code>, revision ${d.roadmap.revision}. Samma fil används av den här panelen, det korta svaret och <code>tools/orti3/status.mjs</code>.</p><p class="muted small">Uppdaterad ${esc(O3.fmtTime(R.updatedAt))} · verifierad ${esc(O3.fmtTime(R.verifiedAt))} av ${esc(d.verifierad.av)}. Räknas som för gammal efter ${d.maxAlderDagar} dagar.</p></div>
  <div class="card"><h4>Underlag för senaste verifieringen</h4><ul class="small" style="padding-left:18px">${d.verifierad.underlag.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
  <div class="card"><h4>Så räknas framsteget</h4><p>${esc(d.metod.framsteg)}</p><p>${esc(d.metod.aterstaende)}</p><p>${esc(d.metod.kalender)}</p><p>${esc(d.metod.steg)}</p></div>
  <div class="card"><h4>Vad som är publikt</h4><p>${esc(d.publik.text)}</p></div>
  <div class="card"><h4>Den äldre planen</h4><p>${esc(d.roadmap.ersatter)}</p><a class="ib" href="roadmap.html">O.R.T.I. 2.0-roadmapen (historik)</a></div>`;
}

// knappar i paneler (även i hjärnans egna paneler): data-o3 öppnar en uppgift, data-tab byter flik
function bind(root) {
  root.querySelectorAll('[data-o3]').forEach(b => b.onclick = ev => { ev.stopPropagation(); open({fokus: b.dataset.o3}); });
  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });
}

// MARK: - Krokar i hjärnans egna paneler och sökfält

function compHtml(c) {
  if (!R) return '';
  const list = R.data.uppgifter.filter(u => comps(u).includes(c.id));
  if (!list.length) return '';
  return `<h3 style="font-size:13px;margin-top:14px">ORTI 3.0: uppgifter som berör den här delen</h3><div class="list">${list.map(taskBtn).join('')}</div>`;
}
function areaHtml(A) {
  if (!R) return '';
  const list = R.data.uppgifter.filter(u => u.omrade === A.id);
  if (!list.length) return '';
  return `<h3 style="font-size:13px;margin-top:14px">ORTI 3.0 i det här området</h3><div class="list">${list.map(taskBtn).join('')}</div>`;
}
function searchResults(q) {
  const out = [];
  const isQ = O3.isStatusQuestion(q) || /orti\s*3|roadmap|status/i.test(q);
  if (isQ) out.push({o3: true, html: `<span class="o3dot" style="background:#4ED6A0"></span><span>ORTI 3.0 · projektstatus</span><small>${O3.isStatusQuestion(q) ? 'Svar och vy' : 'Ny roadmap'}</small>`, act: () => open({fraga: O3.isStatusQuestion(q) ? q : null})});
  if (/karta|process|roadmap/i.test(q)) {
    out.push({o3: true, html: `<span class="o3dot" style="background:#4ED6A0"></span><span>ORTI 3.0 · visuell roadmap</span><small>Karta</small>`, act: () => O3.karta('roadmap')});
    out.push({o3: true, html: `<span class="o3dot" style="background:#B58CFF"></span><span>ORTI 3.0 · processkarta</span><small>Så går en uppgift till</small>`, act: () => O3.karta('process')});
  }
  if (R && q.length > 1) {
    const n = O3.norm(q);
    R.data.uppgifter.filter(u => O3.norm(u.id).includes(n) || O3.norm(u.namn).includes(n)).slice(0, 5)
      .forEach(u => out.push({o3: true, html: `<span class="o3dot" style="background:${O3.STATUS[u.status].c}"></span><span>${esc(u.namn)}</span><small>${esc(u.id)}</small>`, act: () => open({fokus: u.id})}));
  }
  return out;
}

NU.o3ui = {isOpen, isFocusing: () => focusing, hide, open, compHtml, areaHtml, bind, searchResults};
O3.open = open;
if (NU.ready) init(); else (NU.whenReady = NU.whenReady || []).push(init);
})();
