/*
 * O.R.T.I. Neural Universe: styr hjärnan med händerna (webb/neural/handstyrning.js). TESTVERSION.
 * Kameran ser händerna, Googles MediaPipe (Hand Landmarker) hittar 21 punkter per hand, direkt i webbläsaren.
 * Ingen bild sparas eller skickas. Gester (som Apple Vision Pro):
 *   peka (öppen hand)              → en ljusprick (mellan tumme och pekfinger) följer handen, det den står på lyser upp
 *   nyp (tumme mot pekfinger)      → tryck där pricken är (två snabba nyp = dubbeltryck)
 *   nyp och dra                    → vrid hjärnan
 *   nyp med båda händerna, dra isär → zooma in (ihop = zooma ut)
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
function thresholds() {
  if (!cal || !(cal.open > cal.closed)) return {on: .3, off: .48};
  const span = cal.open - cal.closed; return {on: cal.closed + span * .3, off: cal.closed + span * .55};
}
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
      <li><span class="g">${ICON.zoom}</span><span><b>Nyp med båda händerna</b> och dra isär för att zooma.</span></li></ul>
      <p style="margin:-4px 0 14px">Första gången lär sig O.R.T.I. hur din hand ser ut (4 sekunder).</p>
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
  w.innerHTML = '<div class="vid"><video playsinline muted autoplay></video><canvas></canvas></div><div class="hc-seg" role="group" aria-label="Känslighet">' + Object.keys(SENS).map(k => '<button type="button" data-s="' + k + '">' + SENS[k].n + '</button>').join('') + '</div><div class="hc-bar"><span class="st"></span><button type="button" class="cal" aria-label="Lär känna din hand igen" title="Lär känna din hand igen">' + ICON.cal + '</button><button type="button" class="x" aria-label="Stäng av handstyrningen">' + ICON.x + '</button></div>';
  document.body.appendChild(w);
  const curs = [0, 1].map(() => { const c = document.createElement('div'); c.className = 'hand-cur'; document.body.appendChild(c); return c; });
  ui = {w, video: w.querySelector('video'), cv: w.querySelector('canvas'), st: w.querySelector('.st'), curs};
  w.querySelector('.hc-bar .x').onclick = () => stop();
  w.querySelector('.hc-bar .cal').onclick = () => calibrate();
  w.querySelectorAll('.hc-seg button').forEach(b => b.onclick = () => setSens(b.dataset.s));
  setSens(sens, true);
  requestAnimationFrame(() => w.classList.add('on'));
}
function setSens(k, quiet) {
  if (!SENS[k]) return; sens = k; try { localStorage.setItem(SENS_KEY, k); } catch (e) {}
  if (ui) ui.w.querySelectorAll('.hc-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.s === k)));
  if (!quiet) hint('Känslighet: ' + SENS[k].n + '.');
}
function removeUi() {
  endCalib(); if (!ui) return; const u = ui; ui = null; u.w.classList.remove('on'); u.curs.forEach(c => c.remove()); setTimeout(() => u.w.remove(), 400);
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
  if (!cal) calibrate(); else hint('Handstyrningen är på. Nyp för att trycka.');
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
  for (const l of list) { x.beginPath(); for (const [a, b] of BONES) { x.moveTo(l[a].x * w, l[a].y * h); x.lineTo(l[b].x * w, l[b].y * h); } x.stroke(); for (const p of [l[4], l[8]]) { x.beginPath(); x.arc(p.x * w, p.y * h, 4, 0, 6.3); x.fill(); } }
}

// ---------------------------------------------------------------------------------------------- gesterna
// Kamerans mittersta del täcker hela skärmen, spegelvänt (som en spegel).
function toScreen(p) { return [clamp((1 - (p.x - .12) / .76) * innerWidth, 0, innerWidth - 1), clamp((p.y - .12) / .7 * innerHeight, 0, innerHeight - 1)]; }
function pinchRatio(l) { const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y); return d(l[4], l[8]) / Math.max(1e-4, d(l[0], l[9])); }

// ---------------------------------------------------------------------------------------------- kalibrering
// Två steg à 2 sekunder med handen synlig: öppen hand, sedan nyp. Medianen av varje steg sparas.
const CAL_STEPS = [
  {t: 'Håll upp en öppen hand', p: 'Sträck ut fingrarna mot kameran och håll handen stilla.', icon: 'hand'},
  {t: 'Nyp och håll kvar', p: 'Tryck ihop tummen och pekfingret och håll dem ihop.', icon: 'pinch'}
];
function calibrate() {
  if (!ui) return; endCalib();
  const d = document.createElement('div'); d.id = 'hand-cal'; d.className = 'glass'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Lär känna din hand');
  document.body.appendChild(d); requestAnimationFrame(() => d.classList.add('on'));
  calib = {el: d, step: 0, got: [], ms: 0, last: 0, open: 0};
  drawCalib();
}
function drawCalib(done, fail) {
  const c = calib; if (!c) return; const d = c.el;
  if (done) { d.innerHTML = '<div class="ringp"><div class="ic2" style="color:#6FD39A"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div></div><h2>Klart</h2><p>Nu känner O.R.T.I. din hand.</p>'; setTimeout(endCalib, 1600); return; }
  if (fail) { d.innerHTML = '<h2>Försök igen</h2><p>Öppen hand och nyp såg för lika ut. Håll handen närmare kameran och nyp ordentligt.</p><div class="row"><button type="button" class="no">Hoppa över</button><button type="button" class="yes">Försök igen</button></div>'; d.querySelector('.no').onclick = endCalib; d.querySelector('.yes').onclick = calibrate; return; }
  const st = CAL_STEPS[c.step], pr = Math.min(1, c.ms / 2000), C = 2 * Math.PI * 28;
  d.innerHTML = `<div class="step">Lär känna din hand · ${c.step + 1} av 2</div><div class="ringp"><svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="none" stroke="rgba(139,200,232,.15)" stroke-width="4"/><circle cx="32" cy="32" r="28" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pr)}"/></svg><div class="ic2">${ICON[st.icon]}</div></div><h2>${st.t}</h2><p>${st.p}</p><div class="row"><button type="button" class="no">Hoppa över</button></div>`;
  d.querySelector('.no').onclick = endCalib;
}
function endCalib() { if (!calib) return; const d = calib.el; calib = null; d.classList.remove('on'); setTimeout(() => d.remove(), 300); }
function calibFeed(list, now) {
  const c = calib, dt = c.last ? Math.min(100, now - c.last) : 0; c.last = now;
  if (!list.length) { drawCalib(); return; }
  const r = pinchRatio(list[0].lm); c.got.push(r); c.ms += dt;
  if (c.ms < 2000) { if ((c.ms / 100 | 0) !== (c.drawn | 0)) { c.drawn = c.ms / 100 | 0; drawCalib(); } return; }
  const med = c.got.slice().sort((a, b) => a - b)[c.got.length >> 1];
  if (c.step === 0) { c.open = med; c.step = 1; c.got = []; c.ms = 0; drawCalib(); return; }
  if (!(c.open > med * 1.8)) { drawCalib(false, true); c.ms = -1e9; return; }
  cal = {open: c.open, closed: med}; try { localStorage.setItem(CAL_KEY, JSON.stringify(cal)); } catch (e) {}
  c.ms = -1e9; drawCalib(true);
}

function process(list, now) {
  if (calib) { if (ui) ui.curs.forEach(c => c.classList.remove('on')); if (calib.ms >= 0) calibFeed(list, now); if (ui) setStatus(list.length ? 'Lär känna din hand' : 'Visa handen', !!list.length); return; }
  const P = SENS[sens], TH = thresholds();
  const seen = {};
  list.forEach((h, i) => {
    const l = h.lm, k = h.side; seen[k] = 1;
    const st = hands[k] || (hands[k] = {x: 0, y: 0, fx: {}, fy: {}, pinch: false, cand: 0, t0: 0, x0: 0, y0: 0, moved: 0, used: false, seen: now});
    const mid = {x: (l[4].x + l[8].x) / 2, y: (l[4].y + l[8].y) / 2};
    const r = pinchRatio(l), wasPinch = st.pinch, dt = Math.max(.008, Math.min(.1, (now - st.seen) / 1000 || .033));
    // nyp: under gränsen en stund (hold) → nyp; släpps först över den högre gränsen (inget fladder)
    if (!wasPinch) { if (r < TH.on) { st.cand = st.cand || now; st.pinch = now - st.cand >= P.hold; } else st.cand = 0; }
    else if (r > TH.off) { st.pinch = false; st.cand = 0; }
    const [tx, ty] = toScreen(mid); // punkten mellan tumme och pekfinger står still när man nyper
    st.px = st.x; st.py = st.y; st.x = euro(st.fx, tx, dt, P); st.y = euro(st.fy, ty, dt, P); st.seen = now;
    if (st.pinch && !wasPinch) { st.t0 = now; st.x0 = st.cx != null ? st.cx : st.x; st.y0 = st.cy != null ? st.cy : st.y; st.moved = 0; st.used = false; st.px = st.x; st.py = st.y; }
    if (!st.pinch && !st.cand) { st.cx = st.x; st.cy = st.y; } // där pricken stod precis innan nypet började
    st.idx = i;
  });
  for (const k in hands) if (!seen[k] && now - hands[k].seen > 350) { if (hands[k].pinch) S.dragging = false; delete hands[k]; }
  const ks = Object.keys(hands).filter(k => seen[k]), pin = ks.filter(k => hands[k].pinch);

  if (pin.length >= 2) { // två händer: zooma
    const a = hands[pin[0]], b = hands[pin[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (zoomD) S.zoom(Math.pow(clamp(zoomD / d, .8, 1.25), P.zoom)); zoomD = d; a.used = b.used = true; S.dragging = false;
  } else {
    zoomD = 0;
    if (pin.length === 1) { // en hand: vrid när den dras
      const s = hands[pin[0]]; let dx = s.x - s.px, dy = s.y - s.py; s.moved = Math.max(s.moved, Math.hypot(s.x - s.x0, s.y - s.y0));
      if (Math.hypot(dx, dy) < P.dead) dx = dy = 0;
      if (!s.used && s.moved > P.drag && overCanvas(s.x0, s.y0)) { s.used = true; S.dragging = true; }
      if (s.used && S.dragging) { S.rotate(dx * P.rot, dy * P.rot * .85); }
    }
  }
  // släppta nyp: tryck
  for (const k of ks) { const s = hands[k]; if (s._was && !s.pinch) { if (!s.used && s.moved <= P.drag && now - s.t0 < 900) tap(s.x0, s.y0, now); else if (s.used) S.dragging = false; } s._was = s.pinch; }

  // prickarna och vad de står på
  if (ui) ui.curs.forEach((c, i) => { const k = ks[i], s = k && hands[k]; c.classList.toggle('on', !!s); if (!s) return; c.style.transform = `translate(${s.x}px,${s.y}px)`; c.classList.toggle('pinch', s.pinch); });
  const p = ks.length ? hands[ks[0]] : null;
  if (p && !p.pinch) { const el = target(p.x, p.y); setHover(el && el.id !== 'cv' ? el : null); if (el && el.id === 'cv') { const h = S.pick(p.x, p.y); S.hover = h; } }
  else if (!p) { setHover(null); }
  if (ui) setStatus(!ks.length ? 'Visa handen' : pin.length >= 2 ? 'Zoomar' : pin.length && hands[pin[0]].used ? 'Vrider' : 'Ser din hand', !!ks.length);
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
NU.hand = {start, stop, get on() { return on; }, _process: process, calibrate, setSens, get calib() { return cal; }, _buildUi: () => { if (!ui) buildUi(); on = true; }};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
