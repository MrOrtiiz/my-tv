/*
 * O.R.T.I. Neural Universe: gränssnittet (webb/neural/granssnitt.js).
 * Fem nivåer: 0 Neural Guardian (ugglan) → 1 Neural Core → 2 Neural Universe → 3 Solar System → 4 Component Focus.
 * Navigationshistorik med brödsmulor, sök, filter, beroendeanalys, tidslinje, demonstrationstillstånd och utvecklingspanelen.
 */
(function () {
'use strict';
const NU = window.NU, S = NU.scene;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const QS = new URLSearchParams(location.search);
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MOBILE = () => innerWidth <= 760;
const ICON = {
  sphere: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="8" ry="3"/></svg>',
  universe: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-20 12 12)"/><circle cx="19" cy="9" r="1.2"/></svg>',
  tree: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 21v-9M12 12l-5-5M12 12l5-5M12 15l-4 4M12 15l4 4"/><circle cx="7" cy="7" r="1.3"/><circle cx="17" cy="7" r="1.3"/></svg>',
  network: '<svg class="ic" viewBox="0 0 24 24"><circle cx="6" cy="7" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="12" cy="17" r="2"/><path d="M8 7.5l8-1M7 9l4 6.5M17 8l-4 7"/></svg>',
  evolution: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 12h18"/><circle cx="7" cy="12" r="1.6"/><circle cx="12" cy="12" r="2.2"/><circle cx="17.5" cy="12" r="2.8"/></svg>'
};
const MODES = [['sphere', 'Neural Sphere'], ['universe', 'Neural Universe'], ['tree', 'Intelligence Tree'], ['network', 'Network View'], ['evolution', 'Evolution View']];

let model, nav = {level: 0, area: null, comp: null}, hist = [];
let tab = 'oversikt', analysisMode = 'direkt', qSel = 0, qList = [], playing = 0, owl = null, morphWatch = 0, hintT = 0, dykt = false;
NU.todayT = (() => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); })();

NU.loadModel(m => {
  model = m;
  S.init($('cv'), m);
  buildLeft(); buildStatusMenu(); buildDev(); bindPointer(); bindKeys(); bindUi();
  if (m.warnings.length) { $('warn').textContent = m.warnings.join(' '); $('warn').classList.remove('hide'); setTimeout(() => $('warn').classList.add('hide'), 12000); }
  if (QS.has('tv')) { document.body.classList.add('tv'); NU.settings = Object.assign({}, NU.settings, NU.PRESETS.presentation.v); S.dirtyColors = true; }
  if (!MOBILE() && !QS.has('tv')) toggleLeft(true);
  const start = QS.get('niva');
  // ORTI 3.0-direktlänken (?orti3 eller #orti3) hoppar över ugglan och öppnar universumet bakom statuspanelen
  const o3direct = QS.has('orti3') || /^#orti3/.test(location.hash);
  if (start === '1' || start === '2' || QS.has('tv') || o3direct) { $('guardian').remove(); go(start === '1' ? 1 : 2, null, null, false); }
  else mountGuardian();
  S.onChange = refreshChrome;
  refreshChrome();
  // testkrok för webbläsartester
  window.__nu = {S, NU, go, model, nav: () => Object.assign({}, nav), setTime, analyse: a => analyse(a)};
  // ORTI 3.0-panelen (neural/orti3-vy.js) får de här delarna av gränssnittet
  NU.ui = {go, nav: () => Object.assign({}, nav), model, closeRight, layoutOffset, renderRight, toggleLeft, MOBILE, esc, hint};
  NU.ready = true; (NU.whenReady || []).forEach(f => { try { f(); } catch (e) { console.error(e); } });
});

// ======================================================================================================
// Nivå 0: Neural Guardian (den befintliga ugglan, shared/uggla.js)
// ======================================================================================================
function mountGuardian() {
  nav.level = 0;
  try { if (window.OrtiUggla) { owl = OrtiUggla.mount($('owl'), {detail: MOBILE() ? 'mobil' : 'dator'}); owl.set('redo'); } } catch (e) { owl = null; }
  S.Mgoal = 0; S.M = 0; S.goal.dist = 14; S.cam.dist = 14;
  $('b-open-brain').onclick = openFromGuardian;
  $('owl').onclick = openFromGuardian;
  if (QS.has('dyk')) setTimeout(openFromGuardian, 700);   // från ugglan i Hem: flygningen börjar av sig själv
  setTimeout(() => $('b-open-brain').focus(), 300);
}
function openFromGuardian() {
  if (dykt) return; dykt = true;
  try { owl && owl.set('tanker'); } catch (e) {}
  const el = $('owl'), r = el.getBoundingClientRect();
  go(1, null, null, true);
  layoutOffset();
  // punkten mellan ugglans ögon flyttas till hjärnans mitt och växer tills vi är inne i den
  const px = r.left + r.width / 2, py = r.top + r.height * .33;
  const tx = innerWidth / 2 + (S.offsetGoal || 0) - px, ty = innerHeight / 2 + (S.offsetYGoal || 0) - py;
  $('guardian').classList.add('go'); void el.offsetWidth;
  if (!REDUCE) {
    el.style.transform = `translate(${tx}px,${ty}px) scale(18)`;
    // kameran flyger in i hjärnan medan ugglan växer förbi (från en ljuspunkt mellan ögonen till hela sfären)
    const t0 = performance.now(), far = 70;
    const fly = () => { const t = (performance.now() - t0) / 1000, k = Math.min(1, Math.max(0, (t - .7) / 1.9)), e = 1 - Math.pow(1 - k, 3);
      S.cam.dist = far + (S.goal.dist - far) * e; if (k < 1 && nav.level === 1) requestAnimationFrame(fly); };
    fly();
  }
  setTimeout(() => { try { owl && owl.destroy(); } catch (e) {} owl = null; const g = $('guardian'); if (g) g.remove(); }, REDUCE ? 350 : 2500);
}
function backToGuardian() { location.href = location.pathname; }

// ======================================================================================================
// Navigation
// ======================================================================================================
function go(level, area, comp, push = true) {
  if (push && (nav.level !== level || nav.area !== area || nav.comp !== comp)) hist.push(Object.assign({}, nav));
  if (level === 4 && comp && !area) area = model.byId[comp].area;
  nav = {level, area: area || null, comp: comp || null};
  if (level <= 1 && S.altMode) S.altMode = null;
  S.setLevel(level, nav.area, nav.comp);
  if (level < 4) { S.highlight = level === 3 ? null : null; S.relTypes = null; analysisMode = 'direkt'; }
  if (level === 4) analyse(analysisMode || 'direkt');
  renderRight();
  refreshChrome();
  if (level >= 2) hint('');
}
function back() {
  if (!$('qres').classList.contains('hide')) { $('qres').classList.add('hide'); return; }
  if (!$('statusmenu').classList.contains('hide')) { $('statusmenu').classList.add('hide'); $('b-status').setAttribute('aria-pressed', S.demo); return; }
  if (!$('dev').classList.contains('hide')) { toggleDev(false); return; }
  if (S.isMorphing()) { S.skip(); return; }
  const prev = hist.pop();
  if (NU.o3ui && NU.o3ui.isOpen()) { NU.o3ui.hide(); return; }
  if (prev) { go(prev.level || 1, prev.area, prev.comp, false); return; }
  if (nav.level === 4) go(3, nav.area, null, false); else if (nav.level === 3) go(2, null, null, false); else if (nav.level === 2) go(1, null, null, false);
}
NU.go = go;

function layoutOffset() {
  S.offsetYGoal = 0;
  if (MOBILE()) { S.offsetGoal = 0; const open = !$('right').classList.contains('closed') || ($('o3') && !$('o3').classList.contains('closed')) || !document.body.classList.contains('noleft') || !$('dev').classList.contains('hide'); if (open) S.offsetYGoal = -Math.round(innerHeight * .2); return; }
  if (document.body.classList.contains('tv')) { S.offsetGoal = 0; return; }
  const o3 = $('o3') && !$('o3').classList.contains('closed');
  const L = document.body.classList.contains('noleft') ? 0 : 288, R = $('right').classList.contains('closed') && $('dev').classList.contains('hide') && !o3 ? 0 : 376;
  S.offsetGoal = (L - R) / 2;
}
function refreshChrome() {
  layoutOffset();
  // nivåraden: alla fem nivåer syns alltid och går att trycka på (brödsmulor med nästa steg i grått)
  const A = nav.area && model.areaById[nav.area], C = nav.comp && model.byId[nav.comp];
  const lv = nav.level;
  const steps = [[0, 'Ugglan'], [1, 'Hjärnan'], [2, S.altMode ? MODES.find(m => m[0] === S.altMode)[1] : 'Universum'], [3, A ? A.name : 'Solsystem'], [4, C ? C.name : 'Komponent']];
  $('crumbs').innerHTML = steps.map(([k, n], i) => (i ? '<span class="sep">›</span>' : '') + `<button type="button" data-c="${k}" class="${k === lv ? 'cur' : k > lv ? 'next' : ''}"${k === 3 && A ? ` style="color:${A.color}"` : ''}${k === lv ? ' aria-current="step"' : ''}>${esc(n)}</button>`).join('');
  $('crumbs').querySelectorAll('button').forEach(b => b.onclick = () => {
    const c = +b.dataset.c;
    if (c === 0) return backToGuardian();
    if (c === 1) return setView('sphere');
    if (c === 2) { if (S.altMode) return go(2); return setView('universe'), go(2); }
    const area = nav.area || (C && C.area) || 'ai';
    if (c === 3) return go(3, area);
    const comp = nav.comp || model.areaById[area].comps[0].id;
    go(4, area, comp);
  });
  const curEl = $('crumbs').querySelector('.cur'); if (curEl && curEl.scrollIntoView) curEl.scrollIntoView({block: 'nearest', inline: 'center'});
  // vyknappar
  const cur = S.altMode || (S.Mgoal < .5 ? 'sphere' : 'universe');
  $('views').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === cur));
  $('modes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === cur));
  // öppna/stäng-knappen
  const cta = $('cta');
  if (nav.level === 1 && !S.altMode) { cta.textContent = 'Öppna hjärnan'; cta.classList.remove('hide'); }
  else if (nav.level === 2 && !S.altMode) { cta.textContent = 'Stäng hjärnan'; cta.classList.remove('hide'); }
  else cta.classList.add('hide');
  if (nav.level === 0) cta.classList.add('hide');
}
setInterval(() => { // visa "Hoppa över" under animationen
  if (!S.isMorphing) return;
  const m = S.isMorphing() && !REDUCE; $('skip').classList.toggle('hide', !m);
  if (m) morphWatch = 1; else if (morphWatch) { morphWatch = 0; if (nav.level === 2 && !S.altMode) hint('Tryck på en sol för att resa in i området'); }
}, 120);
function hint(s) { const h = $('hint'); h.textContent = s; h.style.opacity = s ? 1 : 0; clearTimeout(hintT); if (s) hintT = setTimeout(() => { h.style.opacity = 0; }, 6000); }

// ======================================================================================================
// Vänsterpanelen: miniatyr, antal, status, lägen, områden, färdigställande
// ======================================================================================================
function buildLeft() {
  const m = model;
  $('total').textContent = m.comps.length;
  $('totalsub').textContent = `komponenter i ${m.areas.filter(a => a.comps.length).length} områden · ${m.rels.length} kopplingar · ${m.moons.length} underfunktioner`;
  $('lagesec').innerHTML = '<h3>Igång just nu</h3>' + live('lista');
  NU.onLive();
  const sc = $('statuschips');
  const rows = [['installerat', m.counts.installerat], ['kommer', m.counts.kommer], ['forslag', m.counts.forslag], ['krock', m.conflicts.length], ['losning', m.counts.losning]];
  sc.innerHTML = rows.map(([k, n]) => `<button class="chip" type="button" data-s="${k}" aria-pressed="true" title="${k === 'krock' || k === 'losning' ? 'Visa bara delar med ' + (k === 'krock' ? 'krockar' : 'lösningar') : 'Visa eller dölj ' + NU.STATUS[k].n.toLowerCase()}"><span class="ring ${k}" style="color:${NU.STATUS[k].c}"></span>${NU.STATUS[k].n}<span class="n">${n}</span></button>`).join('');
  sc.querySelectorAll('button').forEach(b => b.onclick = () => {
    const k = b.dataset.s, f = S.filters;
    if (k === 'krock') { f.onlyKrock = !f.onlyKrock; f.onlySolution = false; }
    else if (k === 'losning') { f.onlySolution = !f.onlySolution; f.onlyKrock = false; }
    else f.status[k] = f.status[k] === false ? true : false;
    syncChips();
  });
  $('modes').innerHTML = MODES.map(([k, n]) => `<button type="button" data-m="${k}">${ICON[k]}${n}</button>`).join('');
  $('modes').querySelectorAll('button').forEach(b => b.onclick = () => setView(b.dataset.m));
  const ac = $('areachips');
  ac.innerHTML = m.areas.map(a => `<button class="chip" type="button" data-a="${a.id}" aria-pressed="true"><span class="dot" style="color:${a.color};background:${a.color}"></span>${esc(a.name)}<span class="n">${a.comps.length}</span></button>`).join('');
  ac.querySelectorAll('button').forEach(b => {
    b.onclick = () => { const k = b.dataset.a; S.filters.area[k] = S.filters.area[k] === false ? true : false; syncChips(); };
    b.ondblclick = () => go(3, b.dataset.a);
  });
  if (m.progress != null) { $('prog').textContent = m.progress + ' %'; $('progbar').style.width = m.progress + '%'; } else $('progsec').classList.add('hide');
  const src = [];
  src.push(m.sources.register ? 'Kopplingsregistret ✓' : 'Kopplingsregistret saknas');
  src.push(m.sources.roadmap ? 'Roadmapen ✓' : 'Roadmapen saknas');
  if (m.sources.demo) src.push('<b style="color:#F6C9A0">DEMODATA</b>');
  $('srcnote').innerHTML = 'Datakällor: ' + src.join(' · ') + '<br>Partiklarna är dekoration och räknas aldrig som komponenter.';
  miniBrain();
}
function syncChips() {
  const f = S.filters;
  $('statuschips').querySelectorAll('button').forEach(b => { const k = b.dataset.s; const on = k === 'krock' ? true : k === 'losning' ? true : f.status[k] !== false; b.setAttribute('aria-pressed', on); b.classList.toggle('only', (k === 'krock' && f.onlyKrock) || (k === 'losning' && f.onlySolution)); });
  $('areachips').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', f.area[b.dataset.a] !== false));
}
function toggleLeft(on) { if (on == null) on = document.body.classList.contains('noleft'); document.body.classList.toggle('noleft', !on); $('b-left').setAttribute('aria-pressed', on); if (on && MOBILE()) closeRight(); layoutOffset(); }

// miniatyr av den stängda hjärnan (egen enkel rendering)
function miniBrain() {
  const c = $('mini'), g = c.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  const pts = []; const areas = S.areas();
  areas.forEach(A => { for (let i = 0; i < 46; i++) { const r = (NU.hash(A.id + i) % 1000) / 1000, r2 = (NU.hash(i + A.id) % 1000) / 1000, r3 = (NU.hash(A.id + 'z' + i) % 1000) / 1000; const d = .45 + r * .5; pts.push([A.dir[0] * d + (r2 - .5) * .35, A.dir[1] * d + (r3 - .5) * .35, A.dir[2] * d + (r - .5) * .3, A]); } });
  let a = 0;
  const draw = () => {
    requestAnimationFrame(draw);
    if (document.body.classList.contains('noleft') || document.hidden) return;
    const w = c.clientWidth, h = c.clientHeight; if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    if (!REDUCE && !S.paused) a += .004;
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) * .4, ca = Math.cos(a), sa = Math.sin(a);
    g.strokeStyle = 'rgba(139,200,232,.14)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
    g.globalCompositeOperation = 'lighter';
    for (const p of pts) { const x = p[0] * ca - p[2] * sa, z = p[0] * sa + p[2] * ca; const s = 1 / (2.6 + z) * 2.6; const on = S.filters.area[p[3].id] !== false; g.globalAlpha = on ? .55 : .1; g.fillStyle = p[3].a.color; g.beginPath(); g.arc(cx + x * R * s, cy - p[1] * R * s, 1.3 * s, 0, 6.3); g.fill(); }
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R * .3); gr.addColorStop(0, 'rgba(255,241,207,.9)'); gr.addColorStop(.3, 'rgba(227,174,74,.4)'); gr.addColorStop(1, 'rgba(227,174,74,0)'); g.globalAlpha = 1; g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R * .3, 0, 7); g.fill();
    g.globalCompositeOperation = 'source-over';
  };
  draw();
  c.onclick = () => setView('sphere');
}

// ======================================================================================================
// Vyer
// ======================================================================================================
function setView(v) {
  if (v === 'sphere') { S.altMode = null; go(1); return; }
  if (v === 'universe') { S.altMode = null; S.setMode('universe'); go(nav.level >= 2 && nav.level <= 4 && !S.altMode ? Math.max(2, nav.level) : 2, nav.level >= 3 ? nav.area : null, nav.level === 4 ? nav.comp : null); return; }
  S.setMode(v);
  if (nav.level < 2) nav.level = 2;
  S.camFor(nav.level, nav.area, nav.comp);
  if (v === 'evolution') { hint('Tiden går från vänster till höger. Dra i tidslinjen nedtill.'); }
  refreshChrome();
}

// ======================================================================================================
// Högerpanelen: område eller komponent
// ======================================================================================================
function closeRight() { $('right').classList.add('closed'); layoutOffset(); }
function renderRight() {
  const R = $('right');
  if (NU.o3ui && NU.o3ui.isFocusing()) { R.classList.add('closed'); layoutOffset(); return; } // ORTI 3.0-panelen visar detaljerna
  if (NU.o3ui && (nav.level >= 3)) NU.o3ui.hide(true);
  if (nav.level === 3 && nav.area) renderArea(model.areaById[nav.area]);
  else if (nav.level === 4 && nav.comp) renderComp(model.byId[nav.comp]);
  else { R.classList.add('closed'); layoutOffset(); return; }
  R.classList.remove('closed'); layoutOffset();
  if (MOBILE()) toggleLeft(false);
}
function tabs(list) {
  if (!list.find(t => t[0] === tab)) tab = list[0][0];
  $('tabs').innerHTML = list.map(([k, n]) => `<button type="button" role="tab" data-t="${k}" aria-selected="${k === tab}">${n}</button>`).join('');
  $('tabs').querySelectorAll('button').forEach(b => b.onclick = () => { tab = b.dataset.t; renderRight(); });
}
const statusTag = c => `<span class="tag"><span class="ring ${c.status}" style="color:${NU.STATUS[c.status].c}"></span>${NU.STATUS[c.status].n}</span>` + (c.hasConflict ? ` <span class="tag" style="border-color:rgba(255,90,95,.35)"><span style="color:#FF5A5F;font-weight:700">!</span>Krock</span>` : '') + (c.hasSolution ? ` <span class="tag" style="border-color:rgba(78,214,160,.3)"><span style="color:#4ED6A0">✓</span>Lösning finns</span>` : '');
// Driftstatus. Allt med data-live uppdateras på plats när lage.js får ett nytt besked (panelen ritas inte om).
const klock = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'), kl = p(d.getHours()) + ':' + p(d.getMinutes()); return d.toDateString() === new Date().toDateString() ? 'kl. ' + kl : d.getDate() + ' ' + ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'][d.getMonth()] + ' kl. ' + kl; };
const LIVE_HTML = {
  mark: id => { const l = NU.live.data[id]; return l ? `<i class="lv ${l.state}" role="img" aria-label="${NU.live.states[l.state]}" title="${NU.live.states[l.state]}"></i>` : ''; },
  rad: id => { const l = NU.live.get(id); return `<span class="lvt ${l.state}"><i class="lv ${l.state}"></i>${NU.live.states[l.state]}</span>`; },
  kort: id => {
    const l = NU.live.get(id), okand = l.state === 'okand', c = model.byId[id];
    const varfor = l.overvakad ? l.text : c && c.status !== 'installerat' ? 'Den här delen är inte installerad än.' : 'Ingen kollar den här delen än.';
    const tid = l.verifiedAt ? (okand ? 'Senast igång ' : l.state === 'offline' ? 'Avstängd ' : 'Kollad ') + klock(l.verifiedAt) : '';
    const rad = ([n, r]) => `<div class="it"><i class="lv ${r.state === 'klar' ? 'online' : r.state === 'misslyckad' ? 'offline' : r.state}"></i>${n}<small>${r.state === 'klar' ? 'Klar' : r.state === 'misslyckad' ? 'Misslyckades' : NU.live.states[r.state]}${r.verifiedAt && r.state !== 'okand' ? ' ' + klock(r.verifiedAt) : ''}</small></div>`;
    return `<div class="card lvcard"><h4>${LIVE_HTML.rad(id)}</h4>${varfor ? `<p>${esc(varfor)}</p>` : ''}${tid ? `<p class="muted small">${tid}</p>` : ''}${l.rader ? `<div class="list">${l.rader.map(rad).join('')}</div>` : ''}</div>`;
  },
  lista: () => {
    const ids = Object.keys(NU.live.data).filter(id => model.byId[id]), ord = {offline: 0, online: 1, okand: 2};
    ids.sort((a, b) => ord[NU.live.data[a].state] - ord[NU.live.data[b].state] || model.byId[a].name.localeCompare(model.byId[b].name, 'sv'));
    const n = s => ids.filter(id => NU.live.data[id].state === s).length, L = NU.lage;
    return `<div class="lvsum"><span class="lvt online"><i class="lv online"></i>${n('online')} igång</span><span class="lvt offline"><i class="lv offline"></i>${n('offline')} ${n('offline') === 1 ? 'avstängd' : 'avstängda'}</span><span class="lvt okand"><i class="lv okand"></i>${n('okand')} ${n('okand') === 1 ? 'okänd' : 'okända'}</span></div>`
      + `<div class="list">${ids.map(id => `<button type="button" data-id="${esc(id)}"><i class="lv ${NU.live.data[id].state}"></i><span>${esc(model.byId[id].name)}</span><small>${NU.live.states[NU.live.data[id].state]}</small></button>`).join('')}</div>`
      + (L && L.varfor() ? `<div class="note">Hemma: ${esc(L.varfor())} <a href="valvet.html">Öppna Valvet och kopplingar</a></div>` : '')
      + `<div class="lvfot"><span class="muted small">${L && L.kolladAt() ? 'Kollat ' + klock(L.kolladAt()) : 'Kollar …'}</span><button class="chip" type="button" data-kolla ${L && L.kollar() ? 'disabled' : ''}>${L && L.kollar() ? 'Kollar …' : 'Kolla igen'}</button></div>`
      + `<div class="note">Okänd betyder att inget färskt besked har kommit. Det behöver inte vara avstängt. ${model.comps.filter(c => c.status === 'installerat' && !NU.live.data[c.id]).length} andra installerade delar kollas inte än.</div>`;
  }
};
const live = (typ, id) => `<span class="lvh" data-live="${typ}" data-lid="${esc(id || '')}">${LIVE_HTML[typ](id)}</span>`;
NU.liveHtml = live;
NU.onLive = () => {
  document.querySelectorAll('[data-live]').forEach(el => {
    const h = LIVE_HTML[el.dataset.live](el.dataset.lid);
    if (el._h === h) return; // rör inte det som är lika: fokus och skärmläsare störs inte
    const fok = el.contains(document.activeElement) ? document.activeElement : null, sok = fok && (fok.dataset.id ? `[data-id="${CSS.escape(fok.dataset.id)}"]` : '[data-kolla]');
    el._h = h; el.innerHTML = h; bindList(el);
    const k = el.querySelector('[data-kolla]'); if (k) k.onclick = () => NU.lage && NU.lage.kolla(true);
    if (sok) { const ny = el.querySelector(sok); if (ny) ny.focus(); }
  });
};
const compBtn = (c, extra) => `<button type="button" data-id="${esc(c.id)}"><span class="ring ${c.status}" style="color:${model.areaById[c.area].color}"></span><span>${esc(c.name)}${c.hasConflict ? ' <span style="color:#FF5A5F">!</span>' : ''}</span>${live('mark', c.id)}<small>${extra != null ? extra : NU.STATUS[c.status].n}</small></button>`;
function bindList(root) { root.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { const id = b.dataset.id; const c = model.byId[id]; if (!c) return; if (nav.comp && c.area !== model.byId[nav.comp].area && b.closest('.follow')) { S.followPath(nav.comp, id); S.onFollowDone = () => go(4, c.area, id); } else go(4, c.area, id); }); root.querySelectorAll('[data-area]').forEach(b => b.onclick = () => go(3, b.dataset.area)); }

function renderArea(A) {
  $('rkind').textContent = 'Solsystem';
  $('rtitle').innerHTML = `<span class="dot" style="background:${A.color};width:10px;height:10px;margin-right:8px;vertical-align:1px"></span>${esc(A.name)}`;
  $('rsub').innerHTML = `<span class="muted">${A.comps.length} komponenter</span>`;
  const conf = model.conflicts.filter(k => k.rel.some(id => model.byId[id].area === A.id));
  const t = [['oversikt', 'Översikt'], ['komponenter', 'Komponenter'], ['kopplingar', 'Kopplingar'], ['status', 'Status']];
  if (conf.length) t.push(['konflikter', 'Konflikter och lösningar']);
  tabs(t);
  const b = $('rbody'); let h = '';
  const cnt = k => A.comps.filter(c => c.status === k).length;
  const cross = {}; model.rels.forEach(r => { if (!r.cross) return; const o = r.a.area === A.id ? r.b.area : r.b.area === A.id ? r.a.area : null; if (o) cross[o] = (cross[o] || 0) + 1; });
  if (tab === 'oversikt') {
    h += `<p>${esc(A.text)}</p><dl><dt>Komponenter</dt><dd>${A.comps.length}</dd><dt>Installerat</dt><dd>${cnt('installerat')}</dd><dt>Kommer</dt><dd>${cnt('kommer')}</dd><dt>Förslag</dt><dd>${cnt('forslag')}</dd><dt>Underfunktioner</dt><dd>${A.comps.reduce((a, c) => a + c.functions.length, 0)}</dd><dt>Kopplingar ut</dt><dd>${Object.values(cross).reduce((a, b) => a + b, 0)} till ${Object.keys(cross).length} områden</dd><dt>Krockar</dt><dd>${conf.length}</dd></dl>`;
    h += `<div class="note">Omloppsbanorna visar vilket område en del hör till, inte tekniska beroenden. Beroenden är de tunna filamenten.</div>`;
    if (NU.o3ui) h += NU.o3ui.areaHtml(A);
    if (A.id === 'jobb') h += `<div class="note">Jobbet visas bara som en allmän systembild ur det publika registret. Inga jobbdata hämtas eller kopieras hit.</div>`;
  } else if (tab === 'komponenter') {
    h += `<div class="list">${A.comps.map(c => compBtn(c)).join('')}</div>`;
  } else if (tab === 'kopplingar') {
    h += `<div class="list">${Object.entries(cross).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<button type="button" data-area="${k}"><span class="dot" style="background:${model.areaById[k].color}"></span>${esc(model.areaById[k].name)}<small>${n} kopplingar</small></button>`).join('') || '<div class="it muted">Inga dokumenterade kopplingar till andra områden.</div>'}</div>`;
  } else if (tab === 'status') {
    h += `<div class="list">${['installerat', 'kommer', 'forslag'].map(k => `<div class="it"><span class="ring ${k}" style="color:${NU.STATUS[k].c}"></span>${NU.STATUS[k].n}<small>${cnt(k)}</small></div>`).join('')}<div class="it"><span class="ring" style="color:#FF5A5F"></span>Med krock<small>${A.comps.filter(c => c.hasConflict).length}</small></div></div><div class="note">Installerat betyder inte att delen är igång just nu. Läget per del:</div><div class="list">${A.comps.filter(c => c.status === 'installerat' || NU.live.data[c.id]).map(c => `<button type="button" data-id="${esc(c.id)}"><span>${esc(c.name)}</span><small>${live('rad', c.id)}</small></button>`).join('')}</div>`;
  } else if (tab === 'konflikter') h += conflictCards(conf);
  b.innerHTML = h; bindList(b); if (NU.o3ui) NU.o3ui.bind(b);
  drawPreview(A);
}

function renderComp(c) {
  const A = model.areaById[c.area];
  $('rkind').textContent = c.kind;
  $('rtitle').textContent = c.name;
  $('rsub').innerHTML = `<button type="button" data-area="${A.id}" style="color:${A.color}">${esc(A.name)}</button>`;
  $('rsub').querySelector('button').onclick = () => go(3, A.id);
  const t = [['oversikt', 'Översikt'], ['kopplingar', 'Kopplingar'], ['status', 'Status'], ['historik', 'Historik']];
  if (c.conflicts.length) t.push(['konflikter', 'Konflikter och lösningar']);
  tabs(t);
  const b = $('rbody'); let h = '';
  if (tab === 'oversikt') {
    h += `<div>${statusTag(c)} <span class="tag">${live('rad', c.id)}</span></div><p>${esc(c.description) || '<span class="muted">Ingen beskrivning i datakällan.</span>'}</p>`;
    if (c.mapText && c.mapText !== c.description) h += `<p class="muted small">Kopplingskartan: ${esc(c.mapText)}</p>`;
    if (c.note) h += `<p class="muted small">${esc(c.note)}</p>`;
    h += `<dl><dt>Område</dt><dd>${esc(A.name)}</dd><dt>Datakälla</dt><dd>${esc(c.source)}</dd>${c.where.length ? `<dt>Används i</dt><dd>${c.where.map(esc).join(', ')}</dd>` : ''}${c.progress != null ? `<dt>Klart</dt><dd>${c.progress} %</dd>` : ''}</dl>`;
    if (c.functions.length) h += `<h3 style="font-size:13px;margin-top:14px">Dokumenterade funktioner (månar)</h3><div class="list">${c.functions.map(f => `<div class="it"><span class="ring ${f.status}" style="color:${NU.STATUS[f.status].c}"></span>${esc(f.name)}<small>${NU.STATUS[f.status].n}</small></div>`).join('')}</div>`;
    else h += `<div class="note">Inga underfunktioner är dokumenterade för den här delen, så den har inga månar.</div>`;
    const links = [];
    if (c.id.startsWith('k:')) links.push('<a href="valvet.html">Valvet och kopplingar</a>');
    if (c.isStage || c.conflicts.length) links.push('<a href="roadmap.html">Roadmapen</a>');
    links.push(`<a href="hjarna.html">Hjärnan (nuvarande)</a>`);
    h += `<div class="note">Genvägar: ${links.join(' · ')}</div>`;
    if (NU.o3ui) h += NU.o3ui.compHtml(c);
    if (c.files.length) h += `<div class="note">Filer i repot: ${c.files.map(f => `<code>${esc(f)}</code>`).join(', ')}</div>`;
  } else if (tab === 'kopplingar') {
    h += `<div class="pillrow">${[['direkt', 'Direkta'], ['tva', 'Två steg'], ['alla', 'Hela nätverket'], ['upp', 'Uppströms'], ['ned', 'Nedströms'], ['konflikt', 'Konflikter'], ['losning', 'Lösningar']].map(([k, n]) => `<button class="ib" type="button" data-an="${k}" aria-pressed="${analysisMode === k}">${n}</button>`).join('')}</div>`;
    h += analysisHtml(c);
  } else if (tab === 'status') {
    h += `<div>${statusTag(c)}</div><dl><dt>Status i källan</dt><dd>${NU.STATUS[c.status].n}</dd><dt>Krockar</dt><dd>${c.conflicts.length}</dd></dl><h3 class="lvh3">Just nu</h3>${live('kort', c.id)}<div class="note">Installerat betyder inte att delen är igång just nu.</div>`;
  } else if (tab === 'historik') {
    const fut = t => t && t > NU.todayT ? ' <span class="muted">(prognos)</span>' : '';
    h += `<dl><dt>Registrerad</dt><dd>${c.registeredAt ? NU.fmtDate(c.registeredAt) : '–'}</dd><dt>Installerad</dt><dd>${c.installedAt ? NU.fmtDate(c.installedAt) + ` <span class="muted small">(${esc(c.installedSrc)})</span>` : '–'}</dd>${c.startAt ? `<dt>Start</dt><dd>${NU.fmtDate(c.startAt)}${fut(c.startAt)}</dd>` : ''}<dt>Planerad</dt><dd>${c.plannedAt ? NU.fmtDate(c.plannedAt) + fut(c.plannedAt) : '–'}</dd><dt>Syns på tidslinjen</dt><dd>${c.appearAt ? NU.fmtDate(c.appearAt) : 'bara i Allt planerat (inget datum i källan)'}</dd></dl>`;
    h += `<div class="note">Det finns inga historiska ögonblicksbilder av O.R.T.I. Tidslinjen bygger bara på registreringsdatum, första commit i repot och roadmapens planerade datum. Framtida datum är prognoser.</div>`;
  } else if (tab === 'konflikter') h += conflictCards(c.conflicts);
  b.innerHTML = h; bindList(b); if (NU.o3ui) NU.o3ui.bind(b);
  b.querySelectorAll('[data-an]').forEach(x => x.onclick = () => { analyse(x.dataset.an); renderRight(); });
  drawPreview(A, c);
}
function conflictCards(list) {
  return list.map(k => `<div class="card"><h4><span style="color:#FF5A5F">!</span> ${esc(k.title)}</h4><p>${esc(k.problem)}</p>${k.fix ? `<p><span style="color:#4ED6A0">✓ Lösning:</span> ${esc(k.fix)}</p>` : ''}<div class="muted small">${esc(k.when || '')}${k.solved ? ' · Löst' : ''} · ${esc(k.source)}</div><div class="list">${k.rel.map(id => compBtn(model.byId[id], model.areaById[model.byId[id].area].name)).join('')}</div></div>`).join('') || '<div class="muted">Inga kända konflikter.</div>';
}

// Beroendeanalys (cirkulära kopplingar hanteras med besökt-mängd)
function analyse(mode) {
  analysisMode = mode;
  const c = nav.comp && model.byId[nav.comp]; if (!c) return;
  const set = new Set([c.id]), types = {integration: true, planerad: true, konflikt: true, losning: true};
  const nbOf = (id, filt) => model.rels.filter(r => (r.a.id === id || r.b.id === id) && (!filt || filt(r))).map(r => r.a.id === id ? r.b.id : r.a.id);
  let res = [];
  if (mode === 'direkt') res = nbOf(c.id).map(id => [id, 1]);
  else if (mode === 'tva' || mode === 'alla') {
    const max = mode === 'tva' ? 2 : 99, seen = new Map([[c.id, 0]]), q = [c.id];
    while (q.length) { const id = q.shift(), d = seen.get(id); if (d >= max) continue; for (const n of nbOf(id)) if (!seen.has(n)) { seen.set(n, d + 1); q.push(n); } }
    seen.delete(c.id); res = [...seen.entries()];
  } else if (mode === 'konflikt') { res = nbOf(c.id, r => r.type === 'konflikt').map(id => [id, 1]); for (const k of Object.keys(types)) types[k] = k === 'konflikt'; }
  else if (mode === 'losning') { const ids = new Set(); c.solutions.forEach(k => k.rel.forEach(id => id !== c.id && ids.add(id))); res = [...ids].map(id => [id, 1]); for (const k of Object.keys(types)) types[k] = k === 'konflikt'; }
  else res = [];
  res.forEach(([id]) => set.add(id));
  const hs = new Set(set); for (const id of set) hs.add('area:' + model.byId[id].area);
  S.highlight = hs; S.relTypes = types; S.analysis = res;
}
function analysisHtml(c) {
  const m = analysisMode;
  if (m === 'upp' || m === 'ned') return `<div class="card"><p>Datakällorna anger ingen riktning på kopplingarna (kopplingskartan i roadmap-data.js är oriktad), så uppströms- och nedströmsberoenden kan inte visas utan att gissa. Därför visas inget här.</p></div>`;
  const res = S.analysis || [];
  if (!res.length) return `<div class="muted">Inga ${m === 'konflikt' ? 'konflikter' : m === 'losning' ? 'dokumenterade lösningar' : 'dokumenterade kopplingar'} för den här delen.</div>`;
  const byArea = {};
  res.forEach(([id, d]) => { const x = model.byId[id]; (byArea[x.area] = byArea[x.area] || []).push([x, d]); });
  const relType = id => { const r = model.rels.find(r => (r.a.id === c.id && r.b.id === id) || (r.b.id === c.id && r.a.id === id)); return r ? NU.REL[r.type].n : null; };
  let h = `<div class="muted small">${res.length} delar i ${Object.keys(byArea).length} områden. Övriga tonas ned.</div>`;
  for (const [a, list] of Object.entries(byArea)) {
    const A = model.areaById[a];
    h += `<h3 style="font-size:12px;margin:12px 0 2px;color:${A.color}">${esc(A.name)}</h3><div class="list ${a !== c.area ? 'follow' : ''}">${list.sort((x, y) => x[1] - y[1]).map(([x, d]) => compBtn(x, (m === 'tva' || m === 'alla') ? (d === 1 ? 'direkt' : d + ' steg') : (relType(x.id) || '').replace(' (kopplingskartan)', ''))).join('')}</div>`;
  }
  h += `<div class="note">Tryck på en del i ett annat område så följer kameran kopplingen dit. Linjetyper: heldragen = integration (kopplingskartan, utan riktning), streckad guld = planerad relation, streckad röd = konflikt.</div>`;
  return h;
}

// liten förhandsvisning av valt solsystem
function drawPreview(A, sel) {
  const c = $('prev'), g = c.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = 'rgba(2,6,13,.35)'; g.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, k = Math.min(w / 2.6, h / 1.15);
  const ps = A.comps.map(x => x._p).filter(Boolean);
  const rings = [...new Set(ps.map(p => p.R))].sort();
  g.strokeStyle = A.color; g.globalAlpha = .22; g.lineWidth = 1;
  rings.forEach(R => { g.beginPath(); g.ellipse(cx, cy, R * k, R * k * .38, 0, 0, 7); g.stroke(); });
  g.globalAlpha = 1;
  const gr = g.createRadialGradient(cx, cy, 0, cx, cy, 22); gr.addColorStop(0, '#fff'); gr.addColorStop(.25, A.color); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 22, 0, 7); g.fill();
  ps.forEach(p => { const x = cx + Math.cos(p.a0) * p.R * k, y = cy + Math.sin(p.a0) * p.R * k * .38; const on = sel && p.c.id === sel.id; g.fillStyle = A.color; g.globalAlpha = on ? 1 : .75; g.beginPath(); g.arc(x, y, on ? 4.5 : 2.6, 0, 7); g.fill(); g.globalAlpha = 1; if (on) { g.strokeStyle = NU.STATUS[p.c.status].c; g.beginPath(); g.arc(x, y, 8, 0, 7); g.stroke(); } });
}

// ======================================================================================================
// Sök
// ======================================================================================================
function search(q) {
  const box = $('qres'); q = q.trim().toLowerCase();
  if (!q) { box.classList.add('hide'); return; }
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const nq = norm(q);
  qList = NU.o3ui ? NU.o3ui.searchResults(q) : [];
  model.areas.forEach(a => { if (norm(a.name).includes(nq)) qList.push({area: a}); });
  model.comps.forEach(c => { const n = norm(c.name), d = norm(c.description || ''); if (n.includes(nq) || d.includes(nq)) qList.push({c, score: n.startsWith(nq) ? 0 : n.includes(nq) ? 1 : 2}); });
  model.moons.forEach(m => { if (norm(m.name).includes(nq)) qList.push({m, score: 3}); });
  qList.sort((a, b) => (a.o3 ? -2 : a.area ? -1 : a.score) - (b.o3 ? -2 : b.area ? -1 : b.score)); qList = qList.slice(0, 14); qSel = 0;
  box.innerHTML = qList.map((r, i) => r.o3 ? `<button type="button" data-i="${i}">${r.html}</button>` : r.area ? `<button type="button" data-i="${i}"><span class="dot" style="background:${r.area.color}"></span>${esc(r.area.name)}<small>Solsystem</small></button>`
    : r.c ? `<button type="button" data-i="${i}"><span class="ring ${r.c.status}" style="color:${model.areaById[r.c.area].color}"></span>${esc(r.c.name)}<small>${esc(model.areaById[r.c.area].name)}</small></button>`
    : `<button type="button" data-i="${i}"><span class="dot" style="background:${model.areaById[r.m.area].color};width:5px;height:5px"></span>${esc(r.m.name)}<small>Underfunktion</small></button>`).join('') || '<div class="muted small" style="padding:8px">Inget hittades.</div>';
  box.classList.remove('hide');
  box.querySelectorAll('button').forEach(b => b.onclick = () => pickResult(+b.dataset.i));
  markQ();
}
function markQ() { $('qres').querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === qSel)); }
function pickResult(i) {
  const r = qList[i]; if (!r) return;
  $('qres').classList.add('hide'); $('q').blur();
  if (r.o3) return r.act();
  if (r.area) go(3, r.area.id); else if (r.c) go(4, r.c.area, r.c.id); else go(4, r.m.area, r.m.parent.id);
}

// ======================================================================================================
// Tidslinje
// ======================================================================================================
function setTime(v) {
  v = +v; $('t').value = v;
  const t = v >= 1000 ? null : NU.T_START + (NU.T_END - NU.T_START) * v / 1000;
  S.time = t;
  $('b-all').setAttribute('aria-pressed', t == null);
  const today = NU.todayT;
  $('tv').innerHTML = t == null ? 'Allt planerat<small>historik och prognos</small>' : NU.fmtDate(t) + `<small>${t > today + 864e5 ? 'prognos' : 'faktisk historik'}</small>`;
}
function play() {
  if (playing) { cancelAnimationFrame(playing); playing = 0; $('b-play').setAttribute('aria-label', 'Spela upp utvecklingen'); return; }
  const t0 = performance.now(), dur = REDUCE ? 2000 : 14000;
  $('b-play').setAttribute('aria-label', 'Stoppa uppspelningen');
  const step = () => { const k = (performance.now() - t0) / dur; if (k >= 1) { setTime(1000); playing = 0; return; } setTime(Math.round(k * 999)); playing = requestAnimationFrame(step); };
  step();
}

// ======================================================================================================
// Visuella tillstånd (demonstration)
// ======================================================================================================
function buildStatusMenu() {
  const m = $('statusmenu');
  m.innerHTML = `<div class="muted small" style="padding:4px 10px 8px">Demonstration. Visar inte verklig systemaktivitet.</div>` + Object.entries(NU.STATES).map(([k, s]) => `<button type="button" data-st="${k}" aria-pressed="false">${esc(s.n)}</button>`).join('') + `<button type="button" data-st="" style="margin-top:6px;color:var(--dim)">Avsluta demonstrationen</button>`;
  m.querySelectorAll('button').forEach(b => b.onclick = () => setState(b.dataset.st));
}
function setState(k) {
  if (!k) { S.demo = false; S.state = 'aktiv'; S.hitSet = null; $('banner').classList.add('hide'); }
  else {
    S.demo = true; S.state = k; const st = NU.STATES[k]; S.hitSet = null;
    if (st.hit === 'fel') { const k2 = model.conflicts.find(x => /HA-nyckeln/.test(x.title)) || model.conflicts.find(x => !x.solved); if (k2) S.hitSet = new Set(k2.rel); }
    if (st.hit === 'lost') { const k2 = model.conflicts.find(x => x.solved && x.rel.length); if (k2) S.hitSet = new Set(k2.rel); }
    if (st.hit === 'ny') { const c = model.comps.filter(c => c.status === 'installerat' && c.appearAt).sort((a, b) => b.appearAt - a.appearAt)[0]; if (c) { S.hitSet = new Set([c.id]); if (nav.level >= 2) go(4, c.area, c.id); } }
    if (st.hit === 'fel' && S.hitSet && nav.level === 2) { const first = model.byId[[...S.hitSet][0]]; if (first) go(3, first.area); }
    $('banner').innerHTML = `Demonstration: <b>${esc(st.n)}</b> · visar inte verklig aktivitet${S.hitSet ? ' · berörda delar är markerade' : ''}`;
    $('banner').classList.remove('hide');
  }
  $('statusmenu').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', !!b.dataset.st && b.dataset.st === S.state && S.demo));
  $('b-status').setAttribute('aria-pressed', S.demo);
}
NU.setState = setState;

// ======================================================================================================
// Utvecklingspanelen
// ======================================================================================================
function buildDev() {
  const d = $('dev'), s = NU.settings;
  d.innerHTML = `<div style="display:flex;align-items:center;gap:8px"><h3 style="font-size:15px">Utvecklingspanel</h3><button class="ib icon" type="button" id="b-devx" style="margin-left:auto" aria-label="Stäng"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  <div class="pillrow" style="margin-top:12px" id="presets">${Object.entries(NU.PRESETS).map(([k, p]) => `<button class="ib" type="button" data-p="${k}" aria-pressed="${(s.preset || 'reference') === k}">${p.n}</button>`).join('')}</div>
  <div id="sliders">${NU.SETTING_DEFS.map(([k, n, a, b]) => `<label>${n}<output id="o-${k}">${(+s[k]).toFixed(2)}</output><input type="range" min="${a}" max="${b}" step="0.01" value="${s[k]}" data-k="${k}"></label>`).join('')}</div>
  <h3 style="font-size:12px;margin:14px 0 6px;color:var(--dim);text-transform:uppercase;letter-spacing:.08em">Solsystemens färger</h3>
  <div class="cols">${model.areas.map(a => `<label><input type="color" data-c="${a.id}" value="${s.colors[a.id] || a.color}">${esc(a.name)}</label>`).join('')}</div>
  <h3 style="font-size:12px;margin:14px 0 6px;color:var(--dim);text-transform:uppercase;letter-spacing:.08em">Exportera och importera</h3>
  <div class="pillrow"><button class="ib" type="button" id="b-exp">Kopiera JSON</button><button class="ib" type="button" id="b-imp">Läs in JSON</button><button class="ib" type="button" id="b-reset">Återställ</button></div>
  <textarea id="json" spellcheck="false" aria-label="Inställningar som JSON"></textarea>
  <div class="note" id="perf"></div>`;
  d.querySelectorAll('input[type=range]').forEach(r => r.oninput = () => { NU.settings[r.dataset.k] = +r.value; NU.settings.preset = 'egen'; $('o-' + r.dataset.k).textContent = (+r.value).toFixed(2); if (r.dataset.k === 'saturation') S.dirtyColors = true; if (r.dataset.k === 'spacing') S.reset(); NU.saveSettings(); markPreset(); });
  d.querySelectorAll('input[type=color]').forEach(r => r.oninput = () => { NU.settings.colors[r.dataset.c] = r.value; S.dirtyColors = true; NU.saveSettings(); });
  d.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { NU.applyPreset(b.dataset.p); syncDev(); });
  $('b-devx').onclick = () => toggleDev(false);
  $('b-exp').onclick = () => { const j = JSON.stringify(NU.settings, null, 1); $('json').value = j; try { navigator.clipboard.writeText(j); } catch (e) {} };
  $('b-imp').onclick = () => { try { if (NU.importSettings(JSON.parse($('json').value))) syncDev(); } catch (e) { $('json').value = 'Kunde inte läsa JSON: ' + e.message; } };
  $('b-reset').onclick = () => { NU.applyPreset('reference'); syncDev(); };
  setInterval(() => { if (!d.classList.contains('hide')) $('perf').textContent = `${S.fps()} bilder/s · ${S.np} partiklar · detaljnivå ${Math.round(S.lod * 100)} % · ${model.comps.length} komponenter`; }, 500);
}
function markPreset() { $('presets').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === NU.settings.preset)); }
function syncDev() { const s = NU.settings; $('dev').querySelectorAll('input[type=range]').forEach(r => { r.value = s[r.dataset.k]; $('o-' + r.dataset.k).textContent = (+s[r.dataset.k]).toFixed(2); }); $('dev').querySelectorAll('input[type=color]').forEach(r => { r.value = s.colors[r.dataset.c] || model.areaById[r.dataset.c].color; }); markPreset(); S.reset(); }
function toggleDev(on) { const d = $('dev'); if (on == null) on = d.classList.contains('hide'); d.classList.toggle('hide', !on); $('b-dev').setAttribute('aria-pressed', on); if (on) closeRight(); else renderRight(); layoutOffset(); }

// ======================================================================================================
// Pekare, tangentbord och knappar
// ======================================================================================================
function bindPointer() {
  const cv = $('cv'), pts = new Map(); let downAt = null, moved = 0, pinch0 = 0, lastTap = 0;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); downAt = [e.clientX, e.clientY, performance.now()]; moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  cv.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) { const h = S.pick(e.clientX, e.clientY); S.hover = h; cv.classList.toggle('hot', !!h || S.M < .5); return; }
    const p = pts.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch0) S.zoom(pinch0 / d); pinch0 = d; moved += 10; return; }
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved > 4) { S.dragging = true; cv.classList.add('drag'); S.rotate(dx * .006, dy * .005); S.cam.yaw = S.goal.yaw - (S.goal.yaw - S.cam.yaw) * .5; }
  });
  const up = e => {
    pts.delete(e.pointerId); if (pts.size < 2) pinch0 = 0;
    cv.classList.remove('drag');
    if (S.dragging) { S.dragging = false; return; }
    if (!downAt || moved > 6 || performance.now() - downAt[2] > 600) return;
    const now = performance.now(), dbl = now - lastTap < 320; lastTap = now;
    click(e.clientX, e.clientY, dbl);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { pts.delete(e.pointerId); S.dragging = false; });
  cv.addEventListener('wheel', e => { e.preventDefault(); S.zoom(Math.exp(e.deltaY * (e.ctrlKey ? .01 : .0012))); }, {passive: false});
}
function click(x, y, dbl) {
  $('qres').classList.add('hide');
  const h = S.pick(x, y);
  if (nav.level <= 1 && !S.altMode) { // stängd hjärna: öppna och res mot klustret som trycktes på
    const A = h && h.kind === 'area' ? h.o : S.areaAt(x, y);
    go(2); if (A && dbl) setTimeout(() => go(3, A.id), REDUCE ? 400 : 4200); return;
  }
  if (!h) { if (dbl) S.reset(); return; }
  if (h.kind === 'area') { go(3, h.o.id); return; }
  if (h.kind === 'comp') { const c = h.o.c; if (nav.level === 4 && nav.comp === c.id && !dbl) return; go(4, c.area, c.id); return; }
  if (h.kind === 'moon') { const c = h.o.parent.c; go(4, c.area, c.id); tab = 'oversikt'; renderRight(); hint(h.o.m.name + ' (' + NU.STATUS[h.o.m.status].n.toLowerCase() + ')'); }
}
function cycle(dir) {
  if (nav.level === 2 || (nav.level === 3 && !nav.comp && dir === 0)) { const i = model.areas.findIndex(a => a.id === nav.area); const n = model.areas[(i + dir + model.areas.length) % model.areas.length]; go(3, n.id); return; }
  if (nav.level >= 3) { const A = model.areaById[nav.area]; const list = A.comps.filter(c => S.visibleComp(c)); if (!list.length) return; const i = list.findIndex(c => c.id === nav.comp); const n = list[(i + dir + list.length) % list.length]; go(4, A.id, n.id); }
}
function bindKeys() {
  addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') { if (e.key === 'Escape') { e.target.blur(); $('qres').classList.add('hide'); } return; }
    if (nav.level === 0) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFromGuardian(); } return; }
    const k = e.key;
    if (k === 'Escape' || k === 'Backspace') { e.preventDefault(); back(); }
    else if (k === 'ArrowLeft' && e.shiftKey) S.rotate(-.15, 0); else if (k === 'ArrowRight' && e.shiftKey) S.rotate(.15, 0);
    else if (k === 'ArrowUp' && e.shiftKey) S.rotate(0, -.1); else if (k === 'ArrowDown' && e.shiftKey) S.rotate(0, .1);
    else if (k === 'ArrowRight') cycle(1); else if (k === 'ArrowLeft') cycle(-1);
    else if (k === 'Enter') { if (nav.level === 1) go(2); else if (nav.level === 2) go(3, model.areas[0].id); else if (nav.level === 3) cycle(0); }
    else if (k === '+' || k === '=') S.zoom(.85); else if (k === '-') S.zoom(1.18);
    else if (k === ' ') { e.preventDefault(); togglePause(); }
    else if (k === '/' || (k === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); $('q').focus(); }
    else if (k >= '1' && k <= '5') setView(MODES[+k - 1][0]);
    else if (k === 'r') S.reset(); else if (k === 'f') fullscreen();
  });
}
function togglePause() { S.paused = !S.paused; S.autoRot = !S.paused && !REDUCE; $('b-pause').setAttribute('aria-pressed', S.paused); $('b-pause').setAttribute('aria-label', S.paused ? 'Fortsätt' : 'Pausa'); }
function fullscreen() { const d = document; if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else { const el = d.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen || (() => {})).call(el); } }
function bindUi() {
  $('views').querySelectorAll('button').forEach(b => b.onclick = () => setView(b.dataset.v));
  $('cta').onclick = () => { if (nav.level === 1) go(2); else go(1); };
  $('skip').onclick = () => S.skip();
  $('b-left').onclick = () => toggleLeft();
  $('b-rclose').onclick = () => { if (nav.level === 4) go(3, nav.area); else go(2); };
  $('b-status').onclick = () => { const m = $('statusmenu'); m.classList.toggle('hide'); $('b-status').setAttribute('aria-pressed', !m.classList.contains('hide') || S.demo); };
  $('b-dev').onclick = () => toggleDev();
  $('q').oninput = e => search(e.target.value);
  $('q').onkeydown = e => { if (e.key === 'ArrowDown') { qSel = Math.min(qList.length - 1, qSel + 1); markQ(); e.preventDefault(); } else if (e.key === 'ArrowUp') { qSel = Math.max(0, qSel - 1); markQ(); e.preventDefault(); } else if (e.key === 'Enter') pickResult(qSel); };
  $('t').oninput = e => setTime(e.target.value);
  $('b-play').onclick = play;
  $('b-today').onclick = () => setTime(Math.round((NU.todayT - NU.T_START) / (NU.T_END - NU.T_START) * 1000));
  $('b-all').onclick = () => setTime(1000);
  $('b-zi').onclick = () => S.zoom(.8); $('b-zo').onclick = () => S.zoom(1.25);
  $('b-cam').onclick = () => S.reset();
  $('b-pause').onclick = togglePause;
  $('b-fs').onclick = fullscreen;
  setTime(1000);
  // tillbaka-länken: på githack/localhost till My TV på samma gren
  addEventListener('resize', () => { if (nav.level >= 3 && !(NU.o3ui && NU.o3ui.isOpen())) renderRight(); });
}
})();
