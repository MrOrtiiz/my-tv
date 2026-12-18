/*
 * O.R.T.I. Neural Universe: styr hjärnan med händerna (webb/neural/handstyrning.js). TESTVERSION.
 * Kameran ser händerna, Googles MediaPipe (Hand Landmarker) hittar 21 punkter per hand, direkt i webbläsaren.
 * Ingen bild sparas eller skickas. Gester (som Apple Vision Pro):
 *   peka (öppen hand)              → en ljusprick (mellan tumme och pekfinger) följer handen, det den står på lyser upp
 *   nyp (tumme mot pekfinger)      → tryck där pricken är (två snabba nyp = dubbeltryck)
 *   nyp och dra                    → vrid hjärnan
 *   nyp med båda händerna, dra isär → zooma in (ihop = zooma ut)
 *   knytnäve (håll en stund)        → tillbaka ett steg
 * Varje rörelse kan få ett annat finger (tumme + pek-, lång-, ring- eller lillfinger), knytnäve, eller en egen inspelad gest och egen fart/hålltid i rutan Gester (GEST, sparas i localStorage).
 * Bibliotek och modell hämtas första gången: ?mp=<mapp> och ?mpmodel=<fil> byter källa (för test).
 */
(function () {
'use strict';
const NU = window.NU, S = NU.scene;
const $ = id => document.getElementById(id);
const QS = new URLSearchParams(location.search);
const MP = QS.get('mp') || 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0';
const MODEL = QS.get('mpmodel') || 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const OK_KEY = 'orti.neural.hand.ok';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]];

// ---------------------------------------------------------------------------------------------- utseende
const css = `
#hand-sheet{position:fixed;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;background:rgba(2,6,13,.45);opacity:0;transition:opacity .35s}
#hand-sheet.on{opacity:1}
#hand-sheet .card{width:min(400px,calc(100vw - 32px));padding:26px 24px 20px;border-radius:26px;background:rgba(9,24,39,.78);transform:translateY(12px) scale(.98);transition:transform .45s cubic-bezier(.2,.8,.2,1)}
#hand-sheet.on .card{transform:none}
#hand-sheet .big{width:52px;height:52px;margin:0 auto 12px;border-radius:16px;display:flex;align-items:center;justify-content:center;background:rgba(255,241,207,.08);color:var(--cream)}
#hand-sheet .big svg{width:28px;height:28px}
#hand-sheet h2{text-align:center;font-size:19px}
#hand-sheet p{margin:6px 0 16px;text-align:center;color:var(--dim);font-size:13px}
#hand-sheet ul{list-style:none;margin:0 0 14px;padding:0;display:grid;gap:10px}
#hand-sheet li{display:flex;gap:12px;align-items:center;font-size:13.5px}
#hand-sheet li b{font-weight:600;color:#E2F1F8}
#hand-sheet li span.g{width:30px;height:30px;flex:none;border-radius:10px;display:flex;align-items:center;justify-content:center;background:rgba(139,200,232,.08);color:var(--ink)}
#hand-sheet li span.g svg{width:17px;height:17px}
#hand-sheet .priv{display:flex;gap:8px;align-items:flex-start;font-size:12px;color:var(--dim);padding:10px 12px;border-radius:14px;background:rgba(139,200,232,.05);margin-bottom:16px}
#hand-sheet .priv svg{width:15px;height:15px;flex:none;margin-top:1px}
#hand-sheet .row{display:flex;gap:10px}
#hand-sheet .row button{flex:1;height:44px;border-radius:14px;font-size:15px;font-weight:500}
#hand-sheet .row .no{background:rgba(139,200,232,.08)}
#hand-sheet .row .yes{background:var(--cream);color:#0A1422}
#hand-cam{position:fixed;right:16px;bottom:calc(env(safe-area-inset-bottom) + 78px);z-index:7;width:156px;padding:6px;border-radius:20px;opacity:0;transform:translateY(8px);transition:opacity .4s,transform .4s;pointer-events:auto}
#hand-cam.on{opacity:1;transform:none}
#hand-cam .vid{position:relative;width:144px;height:108px;border-radius:14px;overflow:hidden;background:#02060D}
#hand-cam video,#hand-cam canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}
#hand-cam video{opacity:.55;filter:saturate(.2)}
#hand-cam .hc-bar{display:flex;align-items:center;gap:6px;padding:7px 2px 1px 6px;font-size:12px}
#hand-cam .hc-bar .st{flex:1;color:var(--dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#hand-cam .hc-bar .st.live{color:var(--ink)}
#hand-cam .hc-bar .st i{display:inline-block;width:6px;height:6px;border-radius:50%;background:#6FD39A;margin-right:6px;vertical-align:1px}
#hand-cam .hc-bar button{width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(139,200,232,.1)}
#hand-cam .hc-bar button svg{width:12px;height:12px}
.hand-cur{position:fixed;left:0;top:0;z-index:40;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;border:2px solid rgba(255,241,207,.9);box-shadow:0 0 18px rgba(255,241,207,.45);pointer-events:none;opacity:0;transition:opacity .25s,width .15s,height .15s,margin .15s,background .15s}
.hand-cur.on{opacity:1}
.hand-cur.pinch{width:16px;height:16px;margin:-8px 0 0 -8px;background:rgba(255,241,207,.9)}
.hand-hover{box-shadow:0 0 0 2px rgba(255,241,207,.55)!important}
@media (max-width:760px){#hand-cam{right:10px;bottom:calc(env(safe-area-inset-bottom) + 70px);width:140px}#hand-cam .vid{width:128px;height:84px}#hand-cam .hc-seg button{font-size:10.5px}}
@media (prefers-reduced-motion:reduce){#hand-sheet,#hand-sheet .card,#hand-cam{transition:none}}
body.tv #b-hand{display:none!important}
#hand-cam .hc-seg{display:flex;gap:2px;margin-top:6px;padding:2px;border-radius:999px;background:rgba(139,200,232,.06)}
#hand-cam .hc-seg button{flex:1;height:22px;border-radius:999px;font-size:11px;color:var(--dim)}
#hand-cam .hc-seg button[aria-pressed=true]{background:rgba(196,228,242,.14);color:var(--ink)}
#hand-panel{position:fixed;right:184px;bottom:calc(env(safe-area-inset-bottom) + 78px);z-index:30;width:min(380px,calc(100vw - 32px));max-height:calc(100vh - 150px);overflow:auto;padding:18px 16px 16px;border-radius:24px;background:rgba(9,24,39,.86);opacity:0;transform:translateY(8px);transition:opacity .3s,transform .35s cubic-bezier(.2,.8,.2,1);scrollbar-width:none}
#hand-panel.on{opacity:1;transform:none}
#hand-panel .ph{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}
#hand-panel .ph h2{font-size:20px}
#hand-panel .ph .done{font-size:15px;font-weight:600;color:var(--cream);padding:4px 6px}
#hand-panel .lead{margin:0 0 12px;font-size:12.5px;color:var(--dim)}
#hand-panel .grp{padding:12px;border-radius:16px;background:rgba(139,200,232,.05);margin-bottom:10px;transition:background .2s,box-shadow .2s,opacity .2s}
#hand-panel .grp.hit{background:rgba(111,211,154,.1);box-shadow:inset 0 0 0 1px rgba(111,211,154,.45)}
#hand-panel .grp.dim{opacity:.35}
#hand-panel .rowh{display:flex;align-items:center;gap:10px}
#hand-panel .rowh .g{width:30px;height:30px;flex:none;border-radius:10px;display:flex;align-items:center;justify-content:center;background:rgba(139,200,232,.08)}
#hand-panel .rowh .g svg{width:17px;height:17px}
#hand-panel .tt{flex:1;display:flex;flex-direction:column}
#hand-panel .tt b{font-size:14.5px;font-weight:600;color:#E2F1F8}
#hand-panel .tt small{font-size:12px;color:var(--dim)}
#hand-panel .live{width:8px;height:8px;border-radius:50%;background:rgba(139,200,232,.18)}
#hand-panel .grp.hit .live{background:#6FD39A;box-shadow:0 0 10px #6FD39A}
#hand-panel .gsel{display:flex;align-items:center;gap:10px;margin-top:10px;font-size:12.5px;color:var(--dim)}
#hand-panel .gsel select{flex:1;height:32px;border-radius:10px;border:1px solid var(--line);background:rgba(7,21,36,.6);color:var(--ink);padding:0 8px;font-size:13px}
#hand-panel .meter{display:grid;gap:6px;margin-top:12px}
#hand-panel .meter .f{display:flex;align-items:center;gap:10px;font-size:12px;color:var(--dim)}
#hand-panel .meter .f span{width:78px}
#hand-panel .meter .f b{flex:1;height:6px;border-radius:3px;background:rgba(139,200,232,.12);overflow:hidden}
#hand-panel .meter .f i{display:block;height:100%;width:0;background:rgba(255,241,207,.7);border-radius:3px;transition:width .08s}
#hand-panel .meter .f.on{color:#6FD39A}
#hand-panel .meter .f.on i{background:#6FD39A}
#hand-panel .rowb{display:flex;gap:8px;margin-top:10px}
#hand-panel .rowb button{height:32px;padding:0 12px;border-radius:10px;font-size:13px;background:rgba(139,200,232,.1)}
#hand-panel .rowb .recb{background:rgba(255,241,207,.12);color:var(--cream)}
#hand-panel .sl{display:flex;align-items:center;gap:10px;margin-top:10px;font-size:12.5px;color:var(--dim)}
#hand-panel .sl input{flex:1;accent-color:#FFF1CF}
#hand-panel .sl output{min-width:48px;text-align:right;color:var(--ink);font-variant-numeric:tabular-nums}
#hand-panel .hc-seg{display:flex;gap:2px;margin-top:10px;padding:2px;border-radius:999px;background:rgba(139,200,232,.06)}
#hand-panel .hc-seg button{flex:1;height:28px;border-radius:999px;font-size:13px;color:var(--dim)}
#hand-panel .hc-seg button[aria-pressed=true]{background:rgba(196,228,242,.14);color:var(--ink)}
#hand-panel .reset{width:100%;height:40px;border-radius:14px;font-size:14px;color:#FF8A80;background:rgba(255,138,128,.08)}
#hand-panel .recbox{display:flex;align-items:center;gap:12px;margin-top:10px;padding:10px;border-radius:12px;background:rgba(255,241,207,.06)}
#hand-panel .recbox .ringp{width:44px;height:44px;flex:none;color:var(--cream)}
#hand-panel .recbox .ringp svg{width:44px;height:44px;transform:rotate(-90deg)}
#hand-panel .recbox div:nth-child(2){flex:1;display:flex;flex-direction:column;font-size:13px}
#hand-panel .recbox small{color:var(--dim);font-size:12px}
#hand-panel .recbox .stop{font-size:13px;color:var(--dim)}
@media (max-width:760px){#hand-panel{left:8px;right:8px;width:auto;top:calc(env(safe-area-inset-top) + 60px);bottom:auto;max-height:calc(100vh - 230px)}}
#hand-cal{position:fixed;left:50%;top:50%;z-index:31;width:min(340px,calc(100vw - 32px));padding:24px 22px 20px;border-radius:26px;background:rgba(9,24,39,.82);text-align:center;transform:translate(-50%,-50%);opacity:0;transition:opacity .3s}
#hand-cal.on{opacity:1}
#hand-cal .step{font-size:12px;color:var(--dim);margin-bottom:6px}
#hand-cal h2{font-size:18px;margin-bottom:6px}
#hand-cal p{margin:0 0 16px;font-size:13px;color:var(--dim)}
#hand-cal .ringp{width:64px;height:64px;margin:0 auto 14px;position:relative;color:var(--cream)}
#hand-cal .ringp svg{width:64px;height:64px;transform:rotate(-90deg)}
#hand-cal .ringp .ic2{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
#hand-cal .ringp .ic2 svg{width:26px;height:26px;transform:none}
#hand-cal .row{display:flex;gap:10px}
#hand-cal .row button{flex:1;height:40px;border-radius:14px;font-size:14px;font-weight:500;background:rgba(139,200,232,.08)}
#hand-cal .row button.yes{background:var(--cream);color:#0A1422}
`;
const ICON = {
  hand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 12.5V6.2a1.4 1.4 0 0 1 2.8 0V11"/><path d="M10.8 10.5V4.9a1.4 1.4 0 0 1 2.8 0v5.6"/><path d="M13.6 10.5V6.1a1.4 1.4 0 0 1 2.8 0v6.4"/><path d="M16.4 9.6a1.4 1.4 0 0 1 2.8 0v4.6a6.6 6.6 0 0 1-6.6 6.6h-.8a6 6 0 0 1-4.6-2.2L4.4 15a1.5 1.5 0 0 1 2.2-2l1.4 1.3"/></svg>',
  point: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8" opacity=".45"/></svg>',
  pinch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 17c2-1 3.5-3 4-6"/><path d="M18 17c-2-1-3.5-3-4-6"/><circle cx="12" cy="9" r="1.6" fill="currentColor"/></svg>',
  turn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 0 1 14-5.3"/><path d="M18 3v4h-4"/><path d="M20 12a8 8 0 0 1-14 5.3"/><path d="M6 21v-4h4"/></svg>',
  zoom: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 15v5h-5"/><path d="M4 4l6 6M20 20l-6-6"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
  fist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="7" width="12" height="9" rx="3.5"/><path d="M9.5 7v4M12.5 7v4M15.5 7v4M10 16v4h6v-4"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};

// ---------------------------------------------------------------------------------------------- tillstånd
let on = false, starting = false, stream = null, video = null, lm = null, raf = 0, lastVT = -1, ui = null;
let hands = {};          // per hand (Left/Right): punkt, nyp, start, flyttat
let zoomD = 0, lastTap = 0, hoverEl = null;

// Känslighet. Lugn är standard: mjukare prick, darr räknas inte, nypet måste hållas en kort stund.
//   cut/beta: One Euro-filtret (lägre cut = lugnare prick när handen står still, beta = hur snabbt den hänger med i fart)
//   hold: ms ett nyp måste hållas · dead: px darr som inte vrider · drag: px innan ett nyp blir vridning
const SENS = {
  lugn:   {n: 'Lugn',   cut: .8,  beta: .004, rot: .0032, zoom: .5,  hold: 150, dead: 3,  drag: 40},
  mellan: {n: 'Mellan', cut: 1.2, beta: .007, rot: .0045, zoom: .75, hold: 100, dead: 2,  drag: 32},
  snabb:  {n: 'Snabb',  cut: 2,   beta: .012, rot: .006,  zoom: 1,   hold: 50,  dead: .5, drag: 26}
};
const SENS_KEY = 'orti.neural.hand.sens', CAL_KEY = 'orti.neural.hand.cal';
let sens = 'lugn'; try { sens = SENS[localStorage.getItem(SENS_KEY)] ? localStorage.getItem(SENS_KEY) : 'lugn'; } catch (e) {}
// Kalibrering: din öppna hand och ditt nyp (avstånd tumme–pekfinger delat med handens storlek)
let cal = null; try { cal = JSON.parse(localStorage.getItem(CAL_KEY) || 'null'); } catch (e) {}
// Varje nyp har ett "fingeravtryck": hur långt tummen är från pek-, lång-, ring- och lillfingret (fyra tal).
// När man nyper med långfingret kommer ofta pekfingret också nära tummen, så vi jämför hela mönstret,
// inte bara ett finger. Kalibreringen mäter din hand: öppen hand + ett nyp per finger.
const FKEYS = ['p8', 'p12', 'p16', 'p20'];
const SIG_DEF = {open: [.95, 1.05, 1.1, 1.15], p8: [.1, .45, .7, .9], p12: [.4, .1, .45, .7], p16: [.6, .4, .12, .45], p20: [.75, .6, .4, .14]};
function sigs() { const o = Object.assign({}, SIG_DEF); if (cal && cal.sig) for (const k in cal.sig) if (cal.sig[k]) o[k] = cal.sig[k]; return o; }
function fingerRatios(l) { return FKEYS.map(k => pinchRatio(l, FING[k])); }
function sdist(a, b) { let t = 0; for (let i = 0; i < 4; i++) { const d = Math.log(a[i] + .06) - Math.log(b[i] + .06); t += d * d * (i === 0 ? 1 : 1); } return Math.sqrt(t); }
function thresholds() { return sigs(); }
let calib = null; // pågående kalibrering
// One Euro-filter (Casiez m.fl.): lugn när handen står still, följer med när den rör sig snabbt
function lowA(cut, dt) { const tau = 1 / (2 * Math.PI * cut); return 1 / (1 + tau / dt); }
function euro(f, x, dt, P) {
  if (f.x == null) { f.x = x; f.dx = 0; return x; }
  const dx = (x - f.x) / dt; f.dx += (dx - f.dx) * lowA(1, dt);
  const cut = P.cut + P.beta * Math.abs(f.dx); f.x += (x - f.x) * lowA(cut, dt); return f.x;
}

function btn() { return $('b-hand'); }
function setStatus(t, live) { if (!ui) return; const s = ui.st; s.className = 'st' + (live ? ' live' : ''); s.innerHTML = (live ? '<i></i>' : '') + t; }
function hint(t) { const h = $('hint'); if (!h) return; h.textContent = t; h.classList.add('on'); clearTimeout(hint.t); hint.t = setTimeout(() => h.classList.remove('on'), 2600); }

function sheet() {
  return new Promise(res => {
    const d = document.createElement('div'); d.id = 'hand-sheet'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Styr med händerna');
    d.innerHTML = `<div class="card glass"><div class="big">${ICON.hand}</div><h2>Styr med händerna</h2>
      <p>Håll upp handen framför kameran, ungefär en armlängd bort.</p>
      <ul><li><span class="g">${ICON.point}</span><span><b>Peka</b>: en ljusprick följer din hand.</span></li>
      <li><span class="g">${ICON.pinch}</span><span><b>Nyp</b> tumme mot pekfinger för att trycka.</span></li>
      <li><span class="g">${ICON.turn}</span><span><b>Nyp och dra</b> för att vrida hjärnan.</span></li>
      <li><span class="g">${ICON.zoom}</span><span><b>Nyp med båda händerna</b> och dra isär för att zooma.</span></li>
      <li><span class="g">${ICON.fist}</span><span><b>Knytnäve</b> en stund för att gå tillbaka.</span></li></ul>
      <p style="margin:-4px 0 14px">Allt kan ändras och spelas in med dina egna gester under Gester.</p>
      <div class="priv">${ICON.lock}<span>Kameran används bara här i webbläsaren. Ingen bild sparas eller skickas någonstans.</span></div>
      <div class="row"><button type="button" class="no">Inte nu</button><button type="button" class="yes">Starta kameran</button></div></div>`;
    document.body.appendChild(d); requestAnimationFrame(() => d.classList.add('on'));
    const done = v => { d.classList.remove('on'); setTimeout(() => d.remove(), 350); removeEventListener('keydown', esc, true); res(v); };
    const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
    addEventListener('keydown', esc, true);
    d.querySelector('.no').onclick = () => done(false);
    d.querySelector('.yes').onclick = () => done(true);
    d.addEventListener('click', e => { if (e.target === d) done(false); });
    d.querySelector('.yes').focus();
  });
}

function buildUi() {
  const w = document.createElement('div'); w.id = 'hand-cam'; w.className = 'glass';
  w.innerHTML = '<div class="vid"><video playsinline muted autoplay></video><canvas></canvas></div><div class="hc-bar"><span class="st"></span><button type="button" class="cal" aria-label="Gester och inställningar" title="Gester och inställningar">' + ICON.sliders + '</button><button type="button" class="x" aria-label="Stäng av handstyrningen">' + ICON.x + '</button></div>';
  document.body.appendChild(w);
  const curs = [0, 1].map(() => { const c = document.createElement('div'); c.className = 'hand-cur'; document.body.appendChild(c); return c; });
  ui = {w, video: w.querySelector('video'), cv: w.querySelector('canvas'), st: w.querySelector('.st'), curs};
  w.querySelector('.hc-bar .x').onclick = () => stop();
  w.querySelector('.hc-bar .cal').onclick = () => panel ? closePanel() : openPanel();
  requestAnimationFrame(() => w.classList.add('on'));
}
function setSens(k, quiet) {
  if (!SENS[k]) return; sens = k; try { localStorage.setItem(SENS_KEY, k); } catch (e) {}
  if (panel) panel.querySelectorAll('.hc-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.s === k)));
  if (!quiet) hint('Känslighet: ' + SENS[k].n + '.');
}
function removeUi() {
  endCalib(); closePanel(); if (!ui) return; const u = ui; ui = null; u.w.classList.remove('on'); u.curs.forEach(c => c.remove()); setTimeout(() => u.w.remove(), 400);
  setHover(null);
}

// ---------------------------------------------------------------------------------------------- start/stopp
async function loadModel() {
  const v = await import(MP + '/vision_bundle.mjs');
  const fs = await v.FilesetResolver.forVisionTasks(MP + '/wasm');
  const opt = d => ({baseOptions: {modelAssetPath: MODEL, delegate: d}, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .6, minHandPresenceConfidence: .5, minTrackingConfidence: .5});
  try { return await v.HandLandmarker.createFromOptions(fs, opt('GPU')); }
  catch (e) { return await v.HandLandmarker.createFromOptions(fs, opt('CPU')); }
}
async function start() {
  if (on || starting) return; starting = true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { hint('Den här webbläsaren kan inte använda kameran.'); starting = false; return; }
  let ok = false; try { ok = localStorage.getItem(OK_KEY) === '1'; } catch (e) {}
  if (!ok && !(await sheet())) { starting = false; return; }
  try { localStorage.setItem(OK_KEY, '1'); } catch (e) {}
  buildUi(); setStatus('Startar kameran…'); btn() && btn().setAttribute('aria-pressed', 'true');
  try {
    const camP = navigator.mediaDevices.getUserMedia({video: {facingMode: 'user', width: {ideal: 640}, height: {ideal: 480}}, audio: false});
    const lmP = lm ? Promise.resolve(lm) : loadModel();
    stream = await camP; if (!ui) { stopTracks(); starting = false; return; }
    ui.video.srcObject = stream; await ui.video.play().catch(() => {});
    setStatus('Hämtar handigenkänning…');
    lm = await lmP; if (!ui) { stopTracks(); starting = false; return; }
  } catch (e) {
    const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
    const msg = denied ? 'Kameran fick inte startas. Tillåt kameran för den här sidan och försök igen.' : e && e.name === 'NotFoundError' ? 'Ingen kamera hittades på den här enheten.' : 'Handigenkänningen gick inte att hämta. Kontrollera internet och försök igen.';
    stopTracks(); removeUi(); btn() && btn().setAttribute('aria-pressed', 'false'); starting = false; hint(msg); return;
  }
  video = ui.video; on = true; starting = false; hands = {}; zoomD = 0;
  setStatus('Visa handen', false);
  loop();
  if (!cal || !cal.sig || !cal.sig.p12) calibrate(); else hint('Handstyrningen är på. Nyp för att trycka.');
}
function stopTracks() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }
function stop() {
  on = false; starting = false; cancelAnimationFrame(raf); stopTracks(); removeUi(); video = null; hands = {}; S.dragging = false;
  btn() && btn().setAttribute('aria-pressed', 'false');
}

// ---------------------------------------------------------------------------------------------- slingan
function loop() {
  if (!on) return; raf = requestAnimationFrame(loop);
  if (!video || video.readyState < 2 || video.currentTime === lastVT) return;
  lastVT = video.currentTime;
  let r; try { r = lm.detectForVideo(video, performance.now()); } catch (e) { return; }
  process((r.landmarks || []).map((l, i) => ({lm: l, side: (r.handedness && r.handedness[i] && r.handedness[i][0] && r.handedness[i][0].categoryName) || ('h' + i)})), performance.now());
  drawPreview(r.landmarks || []);
}
function drawPreview(list) {
  if (!ui) return; const c = ui.cv, x = c.getContext('2d'), w = c.width = c.clientWidth * 2, h = c.height = c.clientHeight * 2;
  x.clearRect(0, 0, w, h); x.lineWidth = 2.5; x.strokeStyle = 'rgba(255,241,207,.85)'; x.fillStyle = '#FFF1CF';
  for (const l of list) { x.beginPath(); for (const [a, b] of BONES) { x.moveTo(l[a].x * w, l[a].y * h); x.lineTo(l[b].x * w, l[b].y * h); } x.stroke(); const st = Object.values(hands).find(s => s.lmRef === l), on = st && FING[st.pose];
    for (const i of [4, 8, 12, 16, 20]) { const p = l[i], hot = on && (i === 4 || i === on); x.fillStyle = hot ? '#6FD39A' : '#FFF1CF'; x.beginPath(); x.arc(p.x * w, p.y * h, hot ? 7 : 4, 0, 6.3); x.fill(); } }
}

// ---------------------------------------------------------------------------------------------- gesterna
// Kamerans mittersta del täcker hela skärmen, spegelvänt (som en spegel).
function toScreen(p) { return [clamp((1 - (p.x - .12) / .76) * innerWidth, 0, innerWidth - 1), clamp((p.y - .12) / .7 * innerHeight, 0, innerHeight - 1)]; }
function pinchRatio(l, f) {
  f = f || 8; const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, ((a.z || 0) - (b.z || 0)) * .6);
  return Math.min(d(l[4], l[f]), d(l[4], l[f - 1]) * 1.15) / Math.max(1e-4, d(l[0], l[9])); // fingertoppen eller leden närmast den
}
// Pricken följer knogarna (pek-, lång-, ring- och lillfingrets knogar). De står still när du nyper med vilket finger som helst.
function anchor(l) { return {x: (l[5].x + l[9].x + l[13].x + l[17].x) / 4, y: (l[5].y + l[9].y + l[13].y + l[17].y) / 4}; }

// ---------------------------------------------------------------------------------------------- gesterna (inställningar)
// Fyra rörelser. Standardgester: nyp = välj och snurra, två händer som nyper = zooma, knytnäve = tillbaka.
// Varje rörelse kan få en egen inspelad gest (handens form, 2 s) och egen fart eller hålltid.
const G_KEY = 'orti.neural.hand.gester';
const ACT = {
  valj:     {n: 'Välj',     std: 'Nyp ihop tumme och pekfinger', egenTxt: 'Gör gesten snabbt där pricken står', icon: 'pinch', p: 'hall', pn: 'Hålltid', min: 30,  max: 400,  def: 0,   unit: 'ms'},
  snurra:   {n: 'Snurra',   std: 'Nyp och dra',                  egenTxt: 'Håll gesten och flytta handen',      icon: 'turn',  p: 'fart', pn: 'Fart',    min: .3,  max: 2.5,  def: 1,   unit: '×'},
  zooma:    {n: 'Zooma',    std: 'Nyp med båda händerna, dra isär', egenTxt: 'Håll gesten, handen upp = in, ner = ut', icon: 'zoom', p: 'fart', pn: 'Fart', min: .3, max: 2.5, def: 1, unit: '×'},
  tillbaka: {n: 'Tillbaka', std: 'Knytnäve en stund',            egenTxt: 'Håll gesten en stund',               icon: 'back',  p: 'hall', pn: 'Hålltid', min: 200, max: 1500, def: 600, unit: 'ms'}
};
// Gester att välja mellan för varje rörelse
const GOPT = {
  p8:   {n: 'Tumme + pekfinger', short: 'Nyp med pekfingret'},
  p12:  {n: 'Tumme + långfinger', short: 'Nyp med långfingret'},
  p16:  {n: 'Tumme + ringfinger', short: 'Nyp med ringfingret'},
  p20:  {n: 'Tumme + lillfinger', short: 'Nyp med lillfingret'},
  fist: {n: 'Knytnäve', short: 'Knytnäve'},
  two:  {n: 'Båda händerna isär', short: 'Nyp med båda händerna, dra isär', only: 'zooma'},
  egen: {n: 'Egen inspelad gest', short: 'Din egen gest'}
};
const GDEF = {valj: 'p8', snurra: 'p8', zooma: 'two', tillbaka: 'fist'};
const FING = {p8: 8, p12: 12, p16: 16, p20: 20};
let G = {};
try { G = JSON.parse(localStorage.getItem(G_KEY) || '{}') || {}; } catch (e) { G = {}; }
for (const k in ACT) { G[k] = Object.assign({egen: null, spread: 0}, G[k]); if (G[k][ACT[k].p] == null) G[k][ACT[k].p] = ACT[k].def; if (!GOPT[G[k].g]) G[k].g = G[k].egen ? 'egen' : GDEF[k]; }
function saveG() { try { localStorage.setItem(G_KEY, JSON.stringify(G)); } catch (e) {} }
function param(k) { const v = G[k][ACT[k].p]; return k === 'valj' && !v ? SENS[sens].hold : v; }

// Handens form: 20 punkter i förhållande till handleden, delat med handens storlek, vänster hand spegelvänd.
function features(l, side) {
  const s = Math.max(1e-4, Math.hypot(l[0].x - l[9].x, l[0].y - l[9].y)), m = side === 'Left' ? -1 : 1, f = [];
  for (let i = 1; i < 21; i++) f.push(m * (l[i].x - l[0].x) * 4 / 3 / s, (l[i].y - l[0].y) / s);
  return f;
}
function fdist(a, b) { let t = 0; for (let i = 0; i < a.length; i += 2) t += Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1]); return t / (a.length / 2); }
function nearest(f, set) { let d = 1e9; for (const t of set) { const x = fdist(f, t); if (x < d) d = x; } return d; }
function limit(k) { return clamp((G[k].spread || .05) * 3 + .1, .15, .42); }
function isFist(l) { const s = Math.hypot(l[0].x - l[9].x, l[0].y - l[9].y); return [8, 12, 16, 20].every(i => Math.hypot(l[i].x - l[0].x, l[i].y - l[0].y) < 1.15 * s) && pinchRatio(l) > .15; }
// Vilken gest visar handen just nu? Egna gester först, sedan knytnäve, sedan nyp.
function classify(l, side, prev, TH) {
  const f = features(l, side); let best = null, bd = 1e9;
  for (const k in ACT) if (G[k].g === 'egen' && G[k].egen) { const d = nearest(f, G[k].egen); if (d < limit(k) && d < bd) { bd = d; best = 'c:' + k; } }
  if (best && G.neutral && nearest(f, G.neutral) < bd) best = null; // liknar mer din vanliga öppna hand
  if (best) return best;
  if (isFist(l)) return 'fist';
  // nyp: vilket fingeravtryck liknar handen mest? Öppen hand vinner om inget nyp är tydligt närmare.
  const r = fingerRatios(l), dOpen = sdist(r, TH.open); let bf = null, bd2 = 1e9;
  for (const k of FKEYS) { const d = sdist(r, TH[k]); if (d < bd2) { bd2 = d; bf = k; } }
  lastRatios = {r, best: bf, dOpen, d: bd2};
  const ownOk = r[FKEYS.indexOf(bf)] < TH.open[FKEYS.indexOf(bf)] * (prev === bf ? .7 : .55); // fingret måste faktiskt vara nära tummen
  return ownOk && (prev === bf ? bd2 < dOpen * 1.05 : bd2 < dOpen * .7) ? bf : null;
}
let lastRatios = null;
const poseOf = {}; for (const k in ACT) poseOf[k] = () => { const g = G[k].g; return g === 'egen' ? (G[k].egen ? 'c:' + k : null) : g === 'two' ? null : g; };
function holdFor(pose) { if (pose === poseOf.valj()) return param('valj'); if (FING[pose]) return SENS[sens].hold; return 120; }

// ---------------------------------------------------------------------------------------------- kalibrering
// Två steg à 2 sekunder med handen synlig: öppen hand, sedan nyp. Medianen av varje steg sparas.
const CAL_STEPS = [
  {k: 'open', t: 'Håll upp en öppen hand', p: 'Sträck ut fingrarna mot kameran och håll handen stilla.', icon: 'hand'},
  {k: 'p8',  t: 'Nyp med pekfingret', p: 'Tryck ihop tummen och pekfingret och håll kvar.', icon: 'pinch'},
  {k: 'p12', t: 'Nyp med långfingret', p: 'Tryck ihop tummen och långfingret och håll kvar.', icon: 'pinch'},
  {k: 'p16', t: 'Nyp med ringfingret', p: 'Tryck ihop tummen och ringfingret och håll kvar.', icon: 'pinch'},
  {k: 'p20', t: 'Nyp med lillfingret', p: 'Tryck ihop tummen och lillfingret och håll kvar.', icon: 'pinch'}
];
function calibrate() {
  if (!ui) return; endCalib();
  const d = document.createElement('div'); d.id = 'hand-cal'; d.className = 'glass'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Lär känna din hand');
  document.body.appendChild(d); requestAnimationFrame(() => d.classList.add('on'));
  calib = {el: d, step: 0, got: [], ms: 0, last: 0, sig: {}};
  drawCalib();
}
function drawCalib(done, fail) {
  const c = calib; if (!c) return; const d = c.el;
  if (done) { d.innerHTML = '<div class="ringp"><div class="ic2" style="color:#6FD39A"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div></div><h2>Klart</h2><p>Nu känner O.R.T.I. din hand.</p>'; setTimeout(endCalib, 1600); return; }
  if (fail) { d.innerHTML = '<h2>Försök igen</h2><p>' + fail + '</p><div class="row"><button type="button" class="no">Hoppa över fingret</button><button type="button" class="yes">Försök igen</button></div>'; d.querySelector('.no').onclick = () => nextStep(); d.querySelector('.yes').onclick = () => { c.got = []; c.ms = 0; c.tried = 0; c.wait = c.last + 800; drawCalib(); }; return; }
  const st = CAL_STEPS[c.step], pr = Math.min(1, c.ms / 2000), C = 2 * Math.PI * 28;
  d.innerHTML = `<div class="step">Lär känna din hand · ${c.step + 1} av ${CAL_STEPS.length}</div><div class="ringp"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke="rgba(139,200,232,.15)" stroke-width="4"/><circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pr)}"/></svg><div class="ic2">${ICON[st.icon]}</div></div><h2>${st.t}</h2><p>${st.p}</p><div class="row"><button type="button" class="no">${c.step >= 2 ? 'Hoppa över fingret' : 'Hoppa över'}</button></div>`;
  d.querySelector('.no').onclick = () => c.step >= 2 ? nextStep() : endCalib();
}
function endCalib() { if (!calib) return; const d = calib.el; calib = null; d.classList.remove('on'); setTimeout(() => d.remove(), 300); }
function calibFeed(list, now) {
  const c = calib, dt = c.last ? clamp(now - c.last, 0, 100) : 0; c.last = now;
  if (!list.length) { drawCalib(); return; }
  if (c.wait && now < c.wait) return; // kort paus mellan stegen så att förra gesten inte räknas med
  const fr = fingerRatios(list[0].lm), st0 = CAL_STEPS[c.step];
  if (st0.k !== 'open') { // räkna bara bilder där just det fingret är närmast tummen och tydligt nära
    const i = FKEYS.indexOf(st0.k), o = (c.sig.open || SIG_DEF.open)[i];
    c.tried = (c.tried || 0) + dt;
    if (!(fr[i] === Math.min.apply(null, fr) && fr[i] < o * .55)) {
      if (c.tried > 7000) { c.ms = -1e9; drawCalib(false, 'Jag ser inte att tummen nuddar ' + st0.t.replace('Nyp med ', '') + '. Håll handen lite närmare kameran, med handflatan mot skärmen, och nyp ordentligt.'); }
      return;
    }
  }
  c.got.push(fr); c.ms += dt;
  if (c.step === 0 && c.got.length % 3 === 0) (c.neu = c.neu || []).push(features(list[0].lm, list[0].side));
  if (c.ms < 2000) { if ((c.ms / 100 | 0) !== (c.drawn | 0)) { c.drawn = c.ms / 100 | 0; drawCalib(); } return; }
  const med = [0, 1, 2, 3].map(i => c.got.map(v => v[i]).sort((x, y) => x - y)[c.got.length >> 1]);
  const st = CAL_STEPS[c.step];
  if (st.k !== 'open') { // fingret måste vara tydligt närmare tummen än i den öppna handen
    const i = FKEYS.indexOf(st.k), o = c.sig.open || SIG_DEF.open;
    if (!(med[i] < o[i] * .55)) { c.ms = -1e9; drawCalib(false, 'Tummen och ' + st.t.replace('Nyp med ', '') + ' kom inte tillräckligt nära. Håll handen lite närmare kameran, med handflatan mot skärmen, och nyp ordentligt.'); c.ms = -1e9; return; }
  }
  c.sig[st.k] = med; saveCal();
  nextStep();
}
function saveCal() {
  const c = calib; cal = Object.assign({}, cal || {}, {sig: Object.assign({}, (cal && cal.sig) || {}, c.sig), v: 2});
  try { localStorage.setItem(CAL_KEY, JSON.stringify(cal)); } catch (e) {}
  if (c.neu && c.neu.length) { G.neutral = c.neu.slice(0, 24); saveG(); }
}
function nextStep() {
  const c = calib; if (!c) return; c.step++; c.got = []; c.ms = 0; c.tried = 0; c.wait = c.last + 1000;
  if (c.step >= CAL_STEPS.length) { c.ms = -1e9; drawCalib(true); return; }
  drawCalib();
}

function process(list, now) {
  if (calib) { if (ui) ui.curs.forEach(c => c.classList.remove('on')); if (calib.ms >= 0) calibFeed(list, now); if (ui) setStatus(list.length ? 'Lär känna din hand' : 'Visa handen', !!list.length); return; }
  if (rec) { recFeed(list, now); return; }
  const P = SENS[sens], TH = thresholds(), sel = poseOf.valj(), rot = poseOf.snurra(), zp = poseOf.zooma(), bk = poseOf.tillbaka();
  const seen = {};
  list.forEach(h => {
    const l = h.lm, k = h.side; seen[k] = 1;
    const st = hands[k] || (hands[k] = {x: 0, y: 0, fx: {}, fy: {}, pose: null, raw: null, cand: null, ct: 0, miss: 0, t0: 0, x0: 0, y0: 0, moved: 0, used: false, seen: now});
    const dt = Math.max(.008, Math.min(.1, (now - st.seen) / 1000 || .033));
    const raw = classify(l, k, st.pose, TH); st.raw = raw; st.lmRef = l; st.rat = lastRatios;
    const [tx, ty] = toScreen(anchor(l)); // knogarna: står still när du nyper
    st.px = st.x; st.py = st.y; st.x = euro(st.fx, tx, dt, P); st.y = euro(st.fy, ty, dt, P); st.seen = now;
    const was = st.pose;
    // en gest räknas först när den hållits en stund; släpps när den varit borta i tre bilder
    if (raw && raw !== st.pose) { if (st.cand !== raw) { st.cand = raw; st.ct = now; } if (now - st.ct >= holdFor(raw)) { st.pose = raw; st.miss = 0; } }
    else if (raw === st.pose) { st.miss = 0; st.cand = null; }
    if (!raw) { st.cand = null; if (st.pose && ++st.miss >= (FING[st.pose] ? 1 : 3)) st.pose = null; }
    st.ended = was && was !== st.pose ? was : null;
    if (st.pose && st.pose !== was) { st.t0 = now; st.x0 = st.cx != null ? st.cx : st.x; st.y0 = st.cy != null ? st.cy : st.y; st.moved = 0; st.used = false; st.px = st.x; st.py = st.y; }
    if (!st.pose && !st.cand) { st.cx = st.x; st.cy = st.y; } // där pricken stod precis innan gesten började
  });
  for (const k in hands) if (!seen[k] && now - hands[k].seen > 350) { if (hands[k].pose) S.dragging = false; delete hands[k]; }
  const ks = Object.keys(hands).filter(k => seen[k]);
  if (panel) { livePanel(ks.map(k => hands[k])); cursors(ks); setStatus(ks.length ? 'Ser din hand' : 'Visa handen', !!ks.length); return; }
  let mode = '';

  const two = G.zooma.g === 'two' && ks.length >= 2 && hands[ks[0]].pose === 'p8' && hands[ks[1]].pose === 'p8';
  if (two) { // två händer som nyper: zooma
    const a = hands[ks[0]], b = hands[ks[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (zoomD) S.zoom(Math.pow(clamp(zoomD / d, .8, 1.25), P.zoom * G.zooma.fart)); zoomD = d; a.used = b.used = true; S.dragging = false; mode = 'Zoomar';
  } else {
    zoomD = 0;
    for (const k of ks) {
      const s = hands[k]; if (!s.pose) continue;
      let dx = s.x - s.px, dy = s.y - s.py; s.moved = Math.max(s.moved, Math.hypot(s.x - s.x0, s.y - s.y0));
      if (Math.hypot(dx, dy) < P.dead) dx = dy = 0;
      if (zp && s.pose === zp) { S.zoom(Math.exp(dy * .004 * G.zooma.fart)); s.used = true; mode = 'Zoomar'; continue; }
      if (bk && s.pose === bk) { if (!s.used && now - s.t0 >= G.tillbaka.hall) { s.used = true; NU.back && NU.back(); hint('Tillbaka'); } mode = 'Tillbaka'; continue; }
      if (rot && s.pose === rot) {
        const shared = rot === sel; // samma gest som Välj: vrid först när handen dragits en bit
        if (!s.used && (!shared || (s.moved > P.drag && overCanvas(s.x0, s.y0)))) { s.used = true; S.dragging = true; }
        if (s.used && S.dragging) { S.rotate(dx * P.rot * G.snurra.fart, dy * P.rot * .85 * G.snurra.fart); mode = 'Snurrar'; }
      }
    }
  }
  // avslutade gester: tryck
  for (const k of ks) { const s = hands[k]; if (!s.ended) continue; if (sel && s.ended === sel && !s.used && s.moved <= P.drag && now - s.t0 < 900) tap(s.x0, s.y0, now); if (s.ended === rot) S.dragging = false; }

  cursors(ks);
  const p = ks.length ? hands[ks[0]] : null;
  if (p && !p.pose) { const el = target(p.x, p.y); setHover(el && el.id !== 'cv' ? el : null); if (el && el.id === 'cv') { const h = S.pick(p.x, p.y); S.hover = h; } }
  else if (!p) { setHover(null); }
  const fp = p && FING[p.pose] ? 'Nyp: ' + GOPT[p.pose].n.replace('Tumme + ', '') : '';
  if (ui) setStatus(!ks.length ? 'Visa handen' : mode || fp || 'Ser din hand', !!ks.length);
}
function cursors(ks) {
  if (ui) ui.curs.forEach((c, i) => { const k = ks[i], s = k && hands[k]; c.classList.toggle('on', !!s); if (!s) return; c.style.transform = `translate(${s.x}px,${s.y}px)`; c.classList.toggle('pinch', !!s.pose); });
}

// ---------------------------------------------------------------------------------------------- rutan Gester
let panel = null, rec = null;
function fmt(k) { const a = ACT[k], v = param(k); return a.unit === 'ms' ? (Math.round(v / 10) / 100).toFixed(2).replace('.', ',') + ' s' : String(Math.round(v * 10) / 10).replace('.', ',') + '×'; }
function openPanel() {
  if (panel || !ui) return;
  const d = document.createElement('div'); d.id = 'hand-panel'; d.className = 'glass'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Gester');
  document.body.appendChild(d); panel = d; renderPanel(); requestAnimationFrame(() => d.classList.add('on'));
  hint('Prova en gest: raden lyser när O.R.T.I. ser den.');
}
function closePanel() { if (!panel) return; const d = panel; panel = null; rec = null; d.classList.remove('on'); setTimeout(() => d.remove(), 300); }
function renderPanel() {
  const d = panel; if (!d) return;
  let h = '<div class="ph"><h2>Gester</h2><button type="button" class="done">Klar</button></div><p class="lead">Välj vilket finger eller vilken gest som gör vad. Du kan också spela in en egen gest (håll handen still i 2 sekunder). Pricken följer dina knogar.</p>';
  for (const k in ACT) {
    const a = ACT[k], g = G[k], val = a.unit === 'ms' && k === 'valj' && !g.hall ? SENS[sens].hold : g[a.p];
    h += `<section class="grp" data-k="${k}"><div class="rowh"><span class="g">${ICON[a.icon]}</span><div class="tt"><b>${a.n}</b><small>${g.g === 'egen' ? (g.egen ? 'Din egen gest · ' + a.egenTxt : 'Ingen gest inspelad än') : GOPT[g.g].short + (k === 'zooma' && g.g !== 'two' ? ' · handen upp = in, ner = ut' : k === 'snurra' && g.g === poseOf.valj() ? ' och dra' : '')}</small></div><i class="live" aria-hidden="true"></i></div>
      <label class="gsel"><span>Gest</span><select aria-label="Gest för ${a.n}">${Object.keys(GOPT).filter(o => !GOPT[o].only || GOPT[o].only === k).map(o => `<option value="${o}"${o === g.g ? ' selected' : ''}>${GOPT[o].n}</option>`).join('')}</select></label>
      ${g.g === 'egen' ? `<div class="rowb"><button type="button" class="recb">${g.egen ? 'Spela in igen' : 'Spela in egen gest'}</button></div>` : ''}
      <label class="sl"><span>${a.pn}</span><input type="range" min="${a.min}" max="${a.max}" step="${a.unit === 'ms' ? 10 : .1}" value="${val}" aria-label="${a.pn} för ${a.n}"><output>${fmt(k)}</output></label></section>`;
  }
  h += `<section class="grp"><div class="rowh"><span class="g">${ICON.point}</span><div class="tt"><b>Pricken och fingrarna</b><small>Strecken visar hur nära varje finger är tummen. Grönt = nyp.</small></div></div>
    <div class="hc-seg" role="group" aria-label="Känslighet">${Object.keys(SENS).map(k => `<button type="button" data-s="${k}" aria-pressed="${k === sens}">${SENS[k].n}</button>`).join('')}</div>
    <div class="meter" aria-label="Hur nära varje finger är tummen">${FKEYS.map(k => `<div class="f"><span>${GOPT[k].n.replace('Tumme + ', '')}</span><b><i></i></b></div>`).join('')}</div>
    <div class="rowb"><button type="button" class="calb">Lär känna din hand igen</button></div></section>
    <button type="button" class="reset">Återställ alla gester</button>`;
  d.innerHTML = h;
  d.querySelector('.done').onclick = closePanel;
  d.querySelector('.calb').onclick = () => { closePanel(); calibrate(); };
  d.querySelectorAll('.hc-seg button').forEach(b => b.onclick = () => { setSens(b.dataset.s); renderPanel(); });
  d.querySelector('.reset').onclick = () => { for (const k in ACT) { G[k] = {egen: null, spread: 0, g: GDEF[k]}; G[k][ACT[k].p] = ACT[k].def; } saveG(); renderPanel(); hint('Alla gester är tillbaka till standard.'); };
  d.querySelectorAll('section[data-k]').forEach(sec => {
    const k = sec.dataset.k, a = ACT[k];
    const rb = sec.querySelector('.recb'); if (rb) rb.onclick = () => startRec(k);
    sec.querySelector('select').onchange = e => {
      const v = e.target.value, prev = G[k].g; G[k].g = v;
      // samma gest får bara användas av en rörelse (Välj och Snurra får dela: tryck eller dra)
      const used = v !== 'egen' && Object.keys(ACT).find(o => o !== k && poseOf[o]() === v && !((k === 'valj' && o === 'snurra') || (k === 'snurra' && o === 'valj')));
      if (used) { G[k].g = prev; renderPanel(); hint(GOPT[v].n + ' används redan för ' + ACT[used].n + '. Byt där först.'); return; }
      saveG(); renderPanel(); if (v === 'egen' && !G[k].egen) startRec(k);
    };
    const r = sec.querySelector('input'); r.oninput = () => { G[k][a.p] = +r.value; saveG(); sec.querySelector('output').textContent = fmt(k); };
  });
}
function livePanel(hs) {
  if (!panel || rec) return;
  const m = panel.querySelector('.meter');
  if (m) { const s0 = hs[0], TH = thresholds(); m.querySelectorAll('.f').forEach((el, i) => { let v = 0; const k = FKEYS[i];
    if (s0 && s0.rat) { const o = TH.open[i], c = TH[k][i]; v = clamp((o - s0.rat.r[i]) / Math.max(.05, o - c), 0, 1); }
    el.querySelector('i').style.width = Math.round(v * 100) + '%'; el.classList.toggle('on', !!s0 && s0.pose === k); }); }
  const poses = hs.map(s => s.pose || s.cand).filter(Boolean), two = G.zooma.g === 'two' && hs.length >= 2 && hs.every(s => (s.pose || s.cand) === 'p8');
  panel.querySelectorAll('section[data-k]').forEach(sec => {
    const k = sec.dataset.k, p = poseOf[k]();
    sec.classList.toggle('hit', k === 'zooma' ? (two || (!!p && poses.includes(p))) : (!two && poses.includes(p)));
  });
}
function startRec(k) {
  rec = {k, got: [], ms: 0, last: 0}; const sec = panel.querySelector(`section[data-k="${k}"]`);
  panel.querySelectorAll('section').forEach(s => s.classList.toggle('dim', s !== sec));
  const box = document.createElement('div'); box.className = 'recbox';
  box.innerHTML = `<div class="ringp"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke="rgba(139,200,232,.15)" stroke-width="4"/><circle class="arc" cx="32" cy="32" r="28" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-dasharray="176" stroke-dashoffset="176"/></svg></div><div><b>Visa din gest för ${ACT[k].n}</b><small>Håll handen still tills ringen är full.</small></div><button type="button" class="stop">Avbryt</button>`;
  sec.appendChild(box); rec.box = box;
  box.querySelector('.stop').onclick = () => { rec = null; renderPanel(); };
}
function recFeed(list, now) {
  const r = rec, dt = r.last ? clamp(now - r.last, 0, 100) : 0; r.last = now;
  if (ui) { ui.curs.forEach(c => c.classList.remove('on')); setStatus(list.length ? 'Spelar in' : 'Visa handen', !!list.length); }
  if (!list.length || !r.box) return;
  r.got.push(features(list[0].lm, list[0].side)); r.ms += dt;
  r.box.querySelector('.arc').setAttribute('stroke-dashoffset', String(176 * (1 - Math.min(1, r.ms / 2000))));
  if (r.ms < 2000) return;
  const set = r.got.filter((_, i) => i % 2 === 0).slice(0, 30), k = r.k;
  // hur lika proverna är varandra (för gränsen) och om gesten krockar med en annan
  let sp = 0; for (const f of set) { let m = 1e9; for (const g of set) if (g !== f) m = Math.min(m, fdist(f, g)); sp += m; } sp /= set.length;
  let clash = null;
  for (const o in ACT) if (o !== k && G[o].g === 'egen' && G[o].egen && nearest(set[set.length >> 1], G[o].egen) < Math.max(limit(o), .2)) clash = ACT[o].n;
  if (!clash && G.neutral && nearest(set[set.length >> 1], G.neutral) < .2) clash = 'din vanliga öppna hand';
  rec = null;
  if (clash) { renderPanel(); hint('Gesten liknar ' + clash + '. Välj en annan gest och försök igen.'); return; }
  G[k].egen = set; G[k].spread = sp; G[k].g = 'egen'; saveG(); renderPanel(); hint('Sparat. Prova gesten för ' + ACT[k].n + ' nu.');
}

function target(x, y) {
  const el = document.elementFromPoint(x, y); if (!el) return null;
  if (el.id === 'cv') return el;
  return el.closest('button,a,[role=button],[role=option],input[type=range]');
}
function overCanvas(x, y) { const el = document.elementFromPoint(x, y); return !!el && el.id === 'cv'; }
function setHover(el) { if (hoverEl === el) return; if (hoverEl) hoverEl.classList.remove('hand-hover'); hoverEl = el; if (el) el.classList.add('hand-hover'); }
function tap(x, y, now) {
  const dbl = now - lastTap < 450; lastTap = now;
  const el = target(x, y); if (!el) return;
  if (el.id === 'cv') { NU.tapAt && NU.tapAt(x, y, dbl); return; }
  if (el.closest('#hand-cam')) return; // stängknappen kräver fingret, så handen inte stänger av sig själv
  el.click();
}

// ---------------------------------------------------------------------------------------------- koppla in
function init() {
  const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
  const b = btn(); if (!b) return;
  b.addEventListener('click', () => (on || starting) ? stop() : start());
  document.addEventListener('visibilitychange', () => { if (document.hidden && on) stop(); });
  addEventListener('pagehide', stop);
}
NU.hand = {start, stop, get on() { return on; }, _process: process, _ratios: fingerRatios, get _cal() { return calib; }, calibrate, setSens, openPanel, closePanel, startRec, get calib() { return cal; }, get gester() { return G; }, _buildUi: () => { if (!ui) buildUi(); on = true; }};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
