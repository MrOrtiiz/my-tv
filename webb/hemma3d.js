/*
 * Hemma i levande 3D (2027-01-02, Yuri: ja, på Mac och telefon): lägenheten som modell, med de riktiga lamporna.
 *
 * Ljuset från varje lampa är uträknat i förväg (en ljuskarta per lampa, gjord i Blender), så grafikkortet behöver bara
 * lägga ihop dem: styrka och färg kan ändras direkt, med riktiga skuggor och studsljus. Lägena kommer från Home Assistant
 * och trycken går dit (hemma3d-ha.js, bara lampor, tv och högtalare).
 *
 * Modellen, ljuskartorna, rummens namn och ritningen kommer från Mac minin med webbens biljett (GET /hemmet/hemma3d/…,
 * via Tailscale), aldrig från repot. Inget av det sparas i webbläsaren: raw.githack delas med andra sidor.
 */
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {FARG, koppla, lasKanal, ljusAnrop, valjHogtalare, kontakt} from './hemma3d-ha.js';

const $ = id => document.getElementById(id), LUGN = matchMedia('(prefers-reduced-motion: reduce)').matches, smal = () => innerWidth <= 820;
const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
const las = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const IKON = {
  lampa: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.300 1.100 2.200h5c0-.900.400-1.600 1.100-2.200A6 6 0 0 0 12 3z"/>',
  golv: '<path d="M8 4h8l2.500 7h-13zM12 11v9M8.500 20.500h7"/>', tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 20.500h8"/>',
  lasa: '<path d="M12 6.500C10 5 7 4.500 4 5v13c3-.500 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.500-6 0-8 1.500zM12 6.500v13"/>',
  jobba: '<rect x="5" y="5" width="14" height="10" rx="1.500"/><path d="M3 19h18"/>', film: '<rect x="3" y="5" width="18" height="14" rx="2.500"/><path d="M8 5v14M16 5v14M3 12h18"/>',
  kvall: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>'
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${IKON[k] || IKON.lampa}</svg>`;
$('bak').href = (window.WEBB_home || String)(smal() ? 'mobil.html#mer' : 'index.html');

// ---------- Inloggningen och filerna ----------
function stopp(text, igen = true) { $('ladtext').textContent = text; $('ladmatt').hidden = true; $('igen').hidden = !igen; }
$('igen').onclick = () => location.reload();
const V = window.Valv;
if (!V || !V.on()) await new Promise(klar => {
  $('ladtext').textContent = 'Skriv samma huvudfras som i My TV, så hittar sidan ditt hem.'; $('ladmatt').hidden = true; $('lf').hidden = false; $('lp').focus();
  $('lf').onsubmit = async e => {
    e.preventDefault(); $('lgo').disabled = true; $('lmsg').textContent = 'Låser upp';
    try {
      const r = await V.login($('lp').value, '', false);
      if (r.nytt) throw new Error('Inget valv med den frasen. Stämmer den?'); if (!r.ok) throw new Error(r.error || 'Valvet svarar inte');
      $('lp').value = ''; $('lf').hidden = true; $('ladmatt').hidden = false; $('ladtext').textContent = 'Hämtar lägenheten'; klar();
    } catch (f) { $('lmsg').textContent = f.message; $('lgo').disabled = false; }
  };
});
else if (!las('webb.hjarnan', null) || !las('webb.valv.hass', null)) await V.sync().catch(() => {});   // ny webbläsare: hämta först
else V.sync().catch(() => {});

async function macen(fil) {
  const c = las('webb.hjarnan', null);
  if (!c || !/^https:\/\/[a-z0-9.-]+$/i.test(c.url || '') || !/^oc_[A-Za-z0-9_-]{16,}$/.test(c.biljett || '')) throw new Error('Den här webbläsaren är inte kopplad till Mac minin. Öppna Valvet och kopplingar och titta på Hjärnan.');
  let s; const gransen = new AbortController(), t = setTimeout(() => gransen.abort(), 45000);
  try { s = await fetch(c.url + '/hemmet/hemma3d/' + fil, {headers: {authorization: 'Bearer ' + c.biljett}, cache: 'no-store', referrerPolicy: 'no-referrer', signal: gransen.signal}); }
  catch { throw new Error('Når inte Mac minin. Slå på Tailscale på den här enheten och försök igen.'); } finally { clearTimeout(t); }
  if (s.status === 401 || s.status === 403) throw new Error('Mac minin känner inte igen den här webbläsaren. Koppla Hjärnan igen i Valvet.');
  if (s.status === 404) throw new Error('3D-hemmet ligger inte på Mac minin än.');
  if (!s.ok) throw new Error('Mac minin svarar inte just nu. Försök igen om en stund.');
  return s;
}
/** Modellen ligger packad som text i en json-fil: Mac minin lämnar bara ut bilder och json. */
async function uppackad(blob) {
  const b = atob(JSON.parse(await blob.text()).gz), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
  return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
let info;
try { info = await (await macen('hem.json')).json(); } catch (e) { stopp(e.message); throw e; }

// ---------- Läget ----------
// Rummens namn som Yuri döpt dem i Huset (hus.mobler) går före namnen i filen
const DOPT = ((las('webb.hemma:fmtv.prefs', {}) || {})['hus.mobler'] || {}).rum || {};
const RUM = info.rum.map(r => r.a), IRUM = r => info.rum.find(x => x.a === r).k, NAMN = Object.fromEntries(info.rum.map(r => [r.a, (DOPT[r.a] && DOPT[r.a].namn) || r.n]));
const KN = k => info.kanal[k].n, TV = info.tv.kanal, LAMPOR = info.kanaler.filter(k => k !== TV);
const L = Object.fromEntries(info.kanaler.map(k => [k, {pa: false, v: 60, f: '#FFD39A', vit: true, finns: false, nas: false, dimra: false, vitt: false, farg: false, last: 0, nu: new THREE.Color(0, 0, 0)}]));
let ha = null, K = {}, H = {}, lage = null, rum = null, tid = 'natt', valdTid = false, halage = 'ansluter', drar = false;
const states = () => ha ? ha.reg.states : {}, hogt = r => { const i = ha && H[r] ? valjHogtalare(H[r], states()) : null; return i ? states()[i] : null; };
const HALL = 2500;   // så länge (ms) litar sidan på ditt tryck innan lampans eget besked gäller, annars hoppar reglaget

// ---------- 3D ----------
let rit;
try { rit = new THREE.WebGLRenderer({canvas: $('duk'), antialias: true, alpha: true, powerPreference: 'high-performance'}); }
catch { stopp('Den här webbläsaren kan inte visa 3D. Prova i Safari eller Chrome på Macen eller telefonen.'); throw new Error('WebGL saknas'); }
rit.setClearColor(0, 0);
const scen = new THREE.Scene(), kam = new THREE.PerspectiveCamera(26, 1, 1, 120), styr = new OrbitControls(kam, $('duk'));
Object.assign(styr, {enableDamping: !LUGN, dampingFactor: .08, minDistance: 7, maxDistance: 75, minPolarAngle: .12, maxPolarAngle: 1.28, zoomSpeed: .8, rotateSpeed: .7, screenSpacePanning: false});
let smutsig = 3; const rita = (n = 2) => { smutsig = Math.max(smutsig, n); };
styr.addEventListener('change', () => rita());

// Hämtningen visar riktiga framsteg: storlekarna står i hem.json på Mac minin
let hamtat = 0, totalt = 1;
async function hamta(namn) {
  const d = await (await macen(namn)).blob(); hamtat += info.filer[namn]; $('ladstapel').style.width = Math.round(hamtat / totalt * 100) + '%'; return d;
}
const LITEN = smal() || rit.capabilities.maxTextureSize < 8192;
async function bild(namn, storlek) {
  const b = await hamta(namn), val = {imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none'};
  if (storlek) Object.assign(val, {resizeWidth: storlek, resizeHeight: storlek, resizeQuality: 'high'});
  const t = new THREE.Texture(await createImageBitmap(b, val)); t.flipY = false; t.needsUpdate = true; return t;
}
function fin(t, bas) { t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(8, rit.capabilities.getMaxAnisotropy()); if (bas) t.colorSpace = bas; return t; }

// Fyra gråa ljuskartor läggs i en bild (röd, grön, blå, alfa)
function packa(t4) {
  const mal = new THREE.WebGLRenderTarget(2048, 2048, {depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4});
  const m = new THREE.ShaderMaterial({uniforms: {a: {value: t4[0]}, b: {value: t4[1]}, c: {value: t4[2]}, d: {value: t4[3]}}, depthTest: false, blending: THREE.NoBlending,
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D a,b,c,d;void main(){gl_FragColor=vec4(texture2D(a,u).r,texture2D(b,u).r,texture2D(c,u).r,texture2D(d,u).r);}'});
  const s = new THREE.Scene(), g = new THREE.PlaneGeometry(2, 2); s.add(new THREE.Mesh(g, m));
  rit.setRenderTarget(mal); rit.render(s, new THREE.Camera()); rit.setRenderTarget(null); g.dispose(); m.dispose(); t4.forEach(t => t && t.dispose()); return mal.texture;
}

const U = {
  farg: {value: null}, dag: {value: null}, natt: {value: null}, k0: {value: null}, k1: {value: null}, k2: {value: null}, k3: {value: null},
  sol: {value: new THREE.Color(0, 0, 0)}, mane: {value: new THREE.Color(0, 0, 0)}, L: {value: Array.from({length: 16}, () => new THREE.Color(0, 0, 0))}, glod: {value: Array.from({length: 4}, () => new THREE.Color(0, 0, 0))}, ljus: {value: 1}
};
const VERT = `attribute vec4 yta; uniform vec3 lo, hi; varying vec2 u; varying vec3 n, v; varying vec4 y;
void main(){ vec3 p = mix(lo, hi, position); u = vec2(uv.x, 1. - uv.y); n = normal; y = yta; vec4 w = modelMatrix * vec4(p, 1.); v = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SLUT = `gl_FragColor = linearToOutputTexel(vec4(ton(c * ljus), ALFA));`;
const TON = `uniform float ljus; vec3 ton(vec3 x){ x = max(x, 0.); float l = max(max(x.r, x.g), x.b); vec3 a = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14); float m = (l * (2.51 * l + .03)) / (l * (2.43 * l + .59) + .14); return clamp(mix(a, x / max(l, 1e-4) * m, .45), 0., 1.); }`;
function form(d, m, namn) {
  const g = new THREE.BufferGeometry();
  // 20 byte per hörn: läge 3 x u16 (+2), normal 3 x i8 (+1), karta 2 x u16, yta 4 x u8
  const s = m.v, P = new Uint16Array(s * 3), N = new Int8Array(s * 3), T = new Uint16Array(s * 2), Y = new Uint8Array(s * 4), dv = new DataView(d, m.off);
  for (let i = 0, o = 0; i < s; i++, o += 20) {
    for (let j = 0; j < 3; j++) { P[i * 3 + j] = dv.getUint16(o + j * 2, true); N[i * 3 + j] = dv.getInt8(o + 8 + j); }
    T[i * 2] = dv.getUint16(o + 12, true); T[i * 2 + 1] = dv.getUint16(o + 14, true); for (let j = 0; j < 4; j++) Y[i * 4 + j] = dv.getUint8(o + 16 + j);
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3, true)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('yta', new THREE.BufferAttribute(Y, 4, true));
  if (namn === 'glas') g.setAttribute('fargen', new THREE.BufferAttribute(new Uint8Array(T.buffer), 4, true)); else g.setAttribute('uv', new THREE.BufferAttribute(T, 2, true));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(d.slice(m.off + s * 20, m.off + s * 20 + m.i * 4)), 1)); return g;
}
const punkt = (x, y, z) => new THREE.Vector3(x - info.mitt[0], z, y - info.mitt[1]);
const lampor = [];
function glodbild() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [s, a] of [[0, .9], [.1, .5], [.3, .16], [.6, .04], [1, 0]]) g.addColorStop(s, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function mark() {   // mjuk skugga under huset
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.filter = 'blur(16px)'; x.fillStyle = '#000';
  for (const g of info.golv) { x.beginPath(); for (const [a, b] of g.p) x.lineTo((a - info.mitt[0] + 12) / 24 * 512 - 7, (b - info.mitt[1] + 12) / 24 * 512 + 9); x.closePath(); x.fill(); x.lineWidth = 12; x.stroke(); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(c), transparent: true, opacity: .3, depthWrite: false, toneMapped: false})); m.position.y = -.13; scen.add(m); return m;
}
let skugga, tvskarm, ringar = [];
async function bygg() {
  totalt = Object.values(info.filer).reduce((a, b) => a + b, 0);
  const d = await uppackad(await hamta('form.json'));
  const filer = ['farg.webp', 'dag.webp', 'natt.webp', ...info.kanaler.map(n => 'l-' + n + '.webp')];
  const t = await Promise.all(filer.map((f, i) => bild(f, i === 0 && LITEN ? 2048 : 0)));
  U.farg.value = fin(t[0], THREE.SRGBColorSpace); U.dag.value = fin(t[1]); U.natt.value = fin(t[2]);
  for (let i = 0; i < 4; i++) U['k' + i].value = packa([0, 1, 2, 3].map(j => t[3 + i * 4 + j] || null));
  const m = info.form.solid, mat = new THREE.ShaderMaterial({uniforms: {...U, lo: {value: new THREE.Vector3(...m.lo)}, hi: {value: new THREE.Vector3(...m.hi)}}, vertexShader: VERT, fragmentShader: `
    uniform sampler2D farg, dag, natt, k0, k1, k2, k3; uniform vec3 sol, mane, L[16], glod[4]; varying vec2 u; varying vec3 n, v; varying vec4 y; ${TON}
    void main(){
      vec3 a = texture2D(farg, u).rgb, d = texture2D(dag, u).rgb, t = texture2D(natt, u).rgb; vec4 p = texture2D(k0, u), q = texture2D(k1, u), r = texture2D(k2, u), s = texture2D(k3, u); p *= p; q *= q; r *= r; s *= s;
      vec3 i = d * d * sol + t * t * mane + p.r * L[0] + p.g * L[1] + p.b * L[2] + p.a * L[3] + q.r * L[4] + q.g * L[5] + q.b * L[6] + q.a * L[7] + r.r * L[8] + r.g * L[9] + r.b * L[10] + r.a * L[11] + s.r * L[12] + s.g * L[13] + s.b * L[14] + s.a * L[15];
      float f = pow(1. - clamp(dot(normalize(n), normalize(v)), 0., 1.), 4.), blank = (1. - y.r) * (1. - y.r);
      vec3 c = a * i + i * blank * (.04 + .35 * f) + i * y.g * .15; int g = int(y.b * 5.1 + .5); if (g > 0) c += glod[g] * (.35 + .65 * a);
      ${SLUT.replace('ALFA', '1.')}
    }`});
  const hus = new THREE.Mesh(form(d, m, 'solid'), mat); hus.frustumCulled = false; scen.add(hus);
  const q = info.form.glas, gm = new THREE.ShaderMaterial({transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: {...U, lo: {value: new THREE.Vector3(...q.lo)}, hi: {value: new THREE.Vector3(...q.hi)}},
    vertexShader: VERT.replace("attribute vec4 yta;", "attribute vec4 yta, fargen; varying vec4 fa;").replace("u = vec2(uv.x, 1. - uv.y);", "u = vec2(0.); fa = fargen;"), fragmentShader: `uniform vec3 sol, mane; varying vec4 fa, y; varying vec3 n, v; ${TON}
    void main(){ float f = pow(1. - abs(dot(normalize(n), normalize(v))), 3.); vec3 c = fa.rgb * fa.rgb * (sol * 1.1 + mane * .35); ${SLUT.replace('ALFA', 'y.a + f * .25')} }`});
  const glas = new THREE.Mesh(form(d, q, 'glas'), gm); glas.frustumCulled = false; glas.renderOrder = 2; scen.add(glas);
  // Glödlamporna
  const kula = new THREE.SphereGeometry(.055, 20, 14), sken = glodbild();
  for (const n of info.kanaler) for (const [x, y] of info.lampor[n] || []) {
    const h = info.hojd[n]; if (h) lagg(n, x, y, h, .9, false); else lagg(n, x, y, 1.62, 1.1, true);   // egen höjd = lampa med skärm
  }
  function lagg(n, x, y, z, stor, medkula) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({map: sken, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true})); s.position.copy(punkt(x, y, z)); s.scale.setScalar(stor); s.renderOrder = 4; scen.add(s);
    let b = null; if (medkula) { b = new THREE.Mesh(kula, new THREE.MeshBasicMaterial()); b.position.copy(s.position); scen.add(b); } lampor.push({n, s, b});
  }
  // Tv:n: en målad bild som tänds
  const c = document.createElement('canvas'); c.width = 512; c.height = 288; const x = c.getContext('2d'); let g = x.createLinearGradient(0, 0, 0, 288);
  [[0, '#9FB4FF'], [.45, '#DCE4FF'], [.56, '#FFFFFF'], [.57, '#5A6FC8'], [1, '#1A2560']].forEach(s => g.addColorStop(...s)); x.fillStyle = g; x.fillRect(0, 0, 512, 288);
  x.fillStyle = 'rgba(30,42,110,.85)'; x.beginPath(); x.moveTo(0, 164); [[70, 96], [130, 140], [215, 62], [300, 142], [372, 92], [512, 164]].forEach(p => x.lineTo(...p)); x.fill();
  const tt = new THREE.CanvasTexture(c); tt.colorSpace = THREE.SRGBColorSpace; tvskarm = new THREE.Mesh(new THREE.PlaneGeometry(info.tv.b, info.tv.h).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({map: tt})); tvskarm.position.copy(punkt(...info.tv.p)); scen.add(tvskarm);
  const tr = new THREE.Mesh(new THREE.BoxGeometry(.05, info.tv.h + .06, info.tv.b + .06), new THREE.MeshBasicMaterial({color: '#2A211A'})); tr.position.copy(punkt(info.tv.p[0] + .03, info.tv.p[1], info.tv.p[2])); scen.add(tr); tvskarm.userData.ram = tr;
  for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(.96, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({color: '#FFC24D', transparent: true, opacity: 0, depthWrite: false})); r.position.copy(punkt(...info.hogtalare.p)); r.renderOrder = 5; scen.add(r); ringar.push(r); }
  skugga = mark();
}

// ---------- Kameran ----------
let resa = null;
const mitt = r => { const p = info.golv.find(g => g.a === r).p, x = p.map(q => q[0]), y = p.map(q => q[1]), a = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; return {p: punkt((a[0] + a[1]) / 2, (a[2] + a[3]) / 2, .35), s: Math.hypot(a[1] - a[0], a[3] - a[2])}; };
function fri() {   // ytan som inte täcks av panelen
  const r = $('panel').getBoundingClientRect(); return smal() ? {w: innerWidth, h: Math.max(200, r.top - 64), dx: 0, dy: (innerHeight - r.top - 64) / 2} : {w: r.left, h: innerHeight - 40, dx: (innerWidth - r.left) / 2, dy: 0};
}
function avstand(radie, f) { const h = Math.tan(kam.fov * Math.PI / 360); return Math.max(radie / (h * f.h / innerHeight), radie / (h * kam.aspect * f.w / innerWidth)); }
function storlek() {
  const f = fri(); rit.setPixelRatio(Math.min(devicePixelRatio, 2)); rit.setSize(innerWidth, innerHeight, false); kam.aspect = innerWidth / innerHeight;
  kam.setViewOffset(innerWidth, innerHeight, f.dx, f.dy, innerWidth, innerHeight); rita(3);
}
const POL = smal() && innerHeight > innerWidth ? [.42, .62] : [.66, .72];   // vinkel runt huset, vinkel från lodrätt
function aktill(mal, radie, az, pol, direkt) {
  const d = avstand(radie, fri()), till = mal.clone().add(new THREE.Vector3().setFromSphericalCoords(d, pol, az));
  if (direkt || LUGN) { kam.position.copy(till); styr.target.copy(mal); styr.update(); resa = null; rita(); return; }
  const s = new THREE.Spherical().setFromVector3(kam.position.clone().sub(styr.target)), e = new THREE.Spherical(d, pol, az); while (e.theta - s.theta > Math.PI) e.theta -= 2 * Math.PI; while (e.theta - s.theta < -Math.PI) e.theta += 2 * Math.PI;
  resa = {t0: performance.now(), fran: styr.target.clone(), till: mal.clone(), s, e}; rita();
}
function hem(direkt) { aktill(new THREE.Vector3(smal() ? -.95 : -.2, .2, .3), smal() ? 10.4 : 9.2, POL[0], POL[1], direkt); }
function narma(r) { const m = mitt(r), az = new THREE.Spherical().setFromVector3(kam.position.clone().sub(styr.target)).theta; aktill(m.p, Math.max(2, m.s * (smal() ? .54 : .66)), az, .6); }

// ---------- Bilden ----------
const TID = {dag: {sol: [1, 1, 1], mane: [0, 0, 0], e: .98, sk: .34}, kvall: {sol: [.05, .042, .045], mane: [.5, .37, .32], e: 1.5, sk: .5}, natt: {sol: [0, 0, 0], mane: [.3, .27, .27], e: 1.5, sk: .55}};
const T = new THREE.Color(), VITT = new THREE.Color(1, .93, .84), lampfarg = x => x.pa ? T.set(x.f).lerp(VITT, x.vit ? .3 : .05).multiplyScalar(Math.pow(x.v / 100, 1.5)) : T.setRGB(0, 0, 0);
let forst = true, spelar = null;
function mot(c, r, g, b, k) { const d = Math.abs(c.r - r) + Math.abs(c.g - g) + Math.abs(c.b - b); if (d < .0015) { c.setRGB(r, g, b); return false; } c.r += (r - c.r) * k; c.g += (g - c.g) * k; c.b += (b - c.b) * k; return true; }
let forra = 0;
function bilden(nu) {
  requestAnimationFrame(bilden); const dt = Math.min(.05, (nu - forra) / 1000); forra = nu;
  if (resa) {
    const t = Math.min(1, (nu - resa.t0) / 1100), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, s = new THREE.Spherical(...['radius', 'phi', 'theta'].map(k => resa.s[k] + (resa.e[k] - resa.s[k]) * e));
    styr.target.lerpVectors(resa.fran, resa.till, e); kam.position.setFromSpherical(s).add(styr.target); rita(); if (t === 1) resa = null;
  }
  styr.update();
  const k = forst || LUGN ? 1 : 1 - Math.exp(-dt * 7), m = TID[tid]; let ror = false;
  ror = mot(U.sol.value, ...m.sol.map(v => v * info.max.dag), k) || ror; ror = mot(U.mane.value, ...m.mane.map(v => v * info.max.natt), k) || ror; U.ljus.value += (m.e - U.ljus.value) * k; skugga.material.opacity += (m.sk - skugga.material.opacity) * k;
  spelar = hogt(info.hogtalare.rum); const pa3 = !!spelar && spelar.state === 'playing', vol = spelar ? (spelar.attributes.volume_level || 0) * 100 : 0;
  info.kanaler.forEach((n, i) => { const x = L[n], c = lampfarg(x); ror = mot(x.nu, c.r, c.g, c.b, k) || ror; U.L.value[i].copy(x.nu).multiplyScalar(info.styrka[n] * (tid === 'dag' ? 1.3 : 1.9)); });
  if (pa3 && !LUGN) { ror = true; }
  ringar.forEach((r, i) => { const t = (nu / 2600 + i / 3) % 1; r.visible = pa3; r.scale.setScalar(LUGN ? .3 + i * .2 : .15 + t * (.5 + vol / 90)); r.material.opacity = LUGN ? .5 : (1 - t) * .75; });
  if (ror) rita(); if (smutsig <= 0) return; smutsig--;
  for (const {n, s, b} of lampor) { const c = L[n].nu, l = Math.max(c.r, c.g, c.b); s.visible = l > .004; s.material.color.copy(c).multiplyScalar(tid === 'dag' ? .45 : 1).addScalar(0); s.material.opacity = Math.min(1, .35 + l); if (b) { b.visible = true; b.material.color.setRGB(.16 + c.r * 1.4, .16 + c.g * 1.4, .16 + c.b * 1.4).lerp(T.set('#fff'), Math.min(.6, l)); } }
  info.glod.forEach((n, i) => { if (n) U.glod.value[i].copy(L[n].nu).multiplyScalar(1.5); });
  const c = L[info.tv.kanal].nu, l = Math.max(c.r, c.g, c.b); tvskarm.material.color.setRGB(.05 + l * .75 + c.r * .5, .055 + l * .75 + c.g * .5, .07 + l * .75 + c.b * .5); tvskarm.userData.ram.material.color.set(tid === 'dag' ? '#8A6A48' : '#33281F');
  rit.render(scen, kam); marken(); forst = false;
}

// ---------- Panelen ----------
const lampor3 = r => IRUM(r).filter(k => k !== TV && L[k].nas), lyser = r => IRUM(r).filter(k => L[k].pa);
const rumsfarg = r => { const p = lyser(r); return p.length ? L[p.reduce((a, k) => L[k].v > L[a].v ? k : a)].f : '#FFD39A'; };
const reglage = (id, v, text, farg, av, last) => `<label class="reglage${last ? ' last' : ''}" style="--v:${av ? 0 : v};--f:${farg}"><i></i>${['', ' class="ljus" aria-hidden="true"'].map(c => `<span${c}><b>${esc(text)}</b><em>${av ? 'Av' : v + ' %'}</em></span>`).join('')}<input type="range" min="0" max="100" value="${av ? 0 : v}" data-r="${esc(id)}" aria-label="${esc(text)}"${last ? ' disabled' : ''}></label>`;
const brytare = (id, pa, namn, last) => `<button type="button" class="brytare" role="switch" aria-checked="${pa}" aria-label="${esc(namn)}" data-b="${esc(id)}"${last ? ' disabled' : ''}></button>`;
function text(r) {
  if (halage !== 'pa' && !ha?.last) return 'Väntar på Home Assistant';
  const ks = IRUM(r), p = lyser(r);
  if (!ks.some(k => L[k].finns)) return 'Ingen lampa kopplad'; if (!ks.some(k => L[k].nas)) return 'Svarar inte';
  if (!p.length) return 'Släckt'; if (p.length > 1) return p.length + ' av ' + ks.filter(k => L[k].finns).length + ' på';
  return (ks.length > 1 ? KN(p[0]) + (p[0] === TV ? ' på' : ', ') : '') + (p[0] === TV ? '' : L[p[0]].v + ' %');
}
const PROV = {ansluter: 'Ansluter till Home Assistant', pa: 'Kopplad till dina lampor', borta: 'Når inte Home Assistant. Försöker igen.', nekad: 'Home Assistant sa nej till nyckeln i valvet.', saknas: 'Home Assistant saknas i valvet.'};
const spela = '<path d="M8 5l11 7-11 7z"/>', paus = '<path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/>';
function kort(k) {
  const x = L[k], last = !x.nas, under = !x.finns ? 'Ingen lampa kopplad i Home Assistant' : 'Svarar inte';
  if (k === TV) return x.finns ? `<div class="extra"><div class="rubrik"><div><strong>${esc(KN(k))}</strong><small>${last ? 'Svarar inte' : x.pa ? 'På' : 'Av'}</small></div>${brytare('tv', x.pa, KN(k), last)}</div></div>` : '';
  if (last) return `<div class="del"><div class="tomt"><strong>${esc(KN(k))}</strong><small>${under}</small></div></div>`;
  const rad = x.dimra ? reglage(k, x.v, KN(k), x.f, !x.pa) : `<div class="extra"><div class="rubrik"><strong>${esc(KN(k))}</strong>${brytare('k:' + k, x.pa, KN(k))}</div></div>`;
  const f = FARG.filter(q => q[2] ? x.vitt : x.farg);
  return `<div class="del">${rad}${f.length ? `<div class="farger">${f.map(([n, c]) => `<button type="button" style="--c:${c}" data-f="${esc(k)}:${c}" aria-label="${esc(KN(k))}: ${n}" aria-pressed="${x.pa && x.f === c}"><i></i></button>`).join('')}</div>` : ''}</div>`;
}
function musikkort(r) {
  const s = hogt(r); if (!s) return ''; const a = s.attributes, p = s.state === 'playing', kan = p || s.state === 'paused';
  const vad = [a.media_title, a.media_artist].filter(Boolean).join(', ') || a.app_name || 'Musik';
  return `<div class="extra"><div class="rubrik"><div><strong>Högtalaren</strong><small>${kan ? esc(vad) + (p ? '' : ' (pausad)') : 'Inget spelas'}</small></div>${kan ? `<button type="button" class="spela" data-musik aria-label="${p ? 'Pausa' : 'Spela'}"><svg viewBox="0 0 24 24" aria-hidden="true">${p ? paus : spela}</svg></button>` : ''}</div>${typeof a.volume_level === 'number' ? reglage('musik', Math.round(a.volume_level * 100), 'Volym', 'var(--gul)', false) : ''}</div>`;
}
function panel() {
  const nas = LAMPOR.filter(k => L[k].nas), pa = nas.filter(k => L[k].pa), snitt = pa.length ? Math.round(pa.reduce((a, k) => a + L[k].v, 0) / pa.length) : 0;
  const akt = document.activeElement, f = akt && $('panel').contains(akt) && ['b', 'r', 'f', 'lage', 'rum', 'musik'].find(n => n in akt.dataset), igen = f && `[data-${f}="${akt.dataset[f]}"]`;
  $('panel').classList.toggle('rum', !!rum); $('hela').hidden = !rum; $('bak').hidden = !!rum;
  if (!rum) {
    $('huvud').innerHTML = `<div class="rubrik"><div><h1>Hemma</h1><p>${!nas.length ? esc(halage === 'pa' ? 'Hittar inga lampor' : 'Lamporna visas snart') : pa.length ? pa.length + ' av ' + nas.length + ' tända' : 'Allt är släckt'}</p></div>${brytare('allt', pa.length > 0, 'Alla lampor', !nas.length)}</div>${reglage('allt', snitt, 'Alla lampor', 'var(--gul)', !pa.length, !nas.length)}`;
    $('lista').innerHTML = RUM.map(r => { const p = lyser(r).length > 0, kan = lampor3(r); return `<div class="rad ${p ? 'pa' : ''}" style="--f:${rumsfarg(r)}"><button type="button" data-rum="${esc(r)}"><span class="ikon">${svg('lampa')}</span><span><strong>${esc(NAMN[r])}</strong><small>${esc(text(r))}</small></span></button>${kan.length ? brytare(r, kan.some(k => L[k].pa), NAMN[r]) : ''}</div>`; }).join('');
  } else {
    const kan = lampor3(rum);
    $('huvud').innerHTML = `<div class="rubrik"><div><h1>${esc(NAMN[rum])}</h1><p>${esc(text(rum))}</p></div>${kan.length ? brytare(rum, kan.some(k => L[k].pa), NAMN[rum]) : ''}</div>`;
    $('lista').innerHTML = IRUM(rum).filter((k, i) => i === 0 || L[k].finns).map(kort).join('') + musikkort(rum);
  }
  $('lagen').innerHTML = Object.entries(info.lagen).map(([k, [n]]) => `<button type="button" data-lage="${esc(k)}" aria-pressed="${lage === k}"${nas.length ? '' : ' disabled'}>${svg(k)}${esc(n)}</button>`).join('');
  $('prov').textContent = PROV[halage]; $('prov').classList.toggle('fel', /borta|nekad|saknas/.test(halage));
  document.querySelectorAll('#tid button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tid === tid)); document.body.className = tid;
  for (const r of RUM) { const m = MARK[r]; m.el.classList.toggle('pa', lyser(r).length > 0); m.el.classList.toggle('tom', !lampor3(r).length); m.el.style.setProperty('--f', rumsfarg(r)); m.el.setAttribute('aria-pressed', lyser(r).length > 0); }
  if (igen && document.activeElement !== akt) { const e = $('panel').querySelector(igen); if (e) e.focus({preventScroll: true}); }
  rita();
}
let sen = 0; const snart = () => { if (!sen) sen = setTimeout(() => { sen = 0; if (drar) snart(); else panel(); }, 80); };   // många lampor svarar samtidigt

// ---------- Home Assistant ----------
/** Lampans vita ljus → närmaste vita knapp, så att den markeras. Färger visas som de är. */
function narmast(s) { const b = parseInt(s.f.slice(5), 16); return !s.vit ? s.f : b < 110 ? FARG[0][1] : b < 185 ? FARG[1][1] : b < 235 ? FARG[2][1] : FARG[3][1]; }
function lasIn(tvinga) {   // lampornas riktiga läge in i modellen
  const nu = performance.now();
  for (const k of info.kanaler) {
    const x = L[k]; if (!tvinga && nu < x.last) { clearTimeout(x.t); x.t = setTimeout(() => { lasIn(); snart(); }, x.last - nu + 30); continue; }
    const s = lasKanal(K[k] || [], states(), k === TV); Object.assign(x, {pa: s.pa, finns: s.finns, nas: s.nas, dimra: s.dimra, vitt: s.vitt, farg: s.farg});
    if (k === TV) { x.v = 100; x.f = '#4B7BFF'; x.vit = false; } else if (s.pa) { x.v = s.v; if (s.f) { x.f = narmast(s); x.vit = s.vit; } }
  }
}
let fel = 0; function visaFel(e) { const t = $('toast'); t.textContent = e.message; t.classList.add('on'); clearTimeout(fel); fel = setTimeout(() => t.classList.remove('on'), 4000); for (const k in L) L[k].last = 0; lasIn(true); snart(); }
const skicka = lista => Promise.all(lista.map(a => ha.styr(...a))).catch(visaFel);
function satt(ks, v, f) {   // v: 0 = släck, null = som sist
  const lista = [];
  for (const k of ks) {
    const x = L[k]; if (!x.nas) continue;
    x.last = performance.now() + HALL; x.pa = v !== 0; if (v) x.v = v; if (f) { x.f = f; x.vit = !!FARG.find(q => q[1] === f && q[2]); }
    lista.push(...ljusAnrop(K[k], states(), v, f));
  }
  lage = null; return skicka(ihop(lista)).then(() => lasSen(ks));
}
const lasSen = ks => { for (const k of ks) { clearTimeout(L[k].t); L[k].t = setTimeout(() => { lasIn(); snart(); }, HALL + 50); } };
function ihop(lista) {   // samma order till flera lampor blir ett anrop
  const m = new Map(); for (const [d, t, x] of lista) { const {entity_id, ...r} = x, n = JSON.stringify([d, t, r]); if (!m.has(n)) m.set(n, [d, t, {...r, entity_id: []}]); m.get(n)[2].entity_id.push(...entity_id); } return [...m.values()];
}
function lages(k) {   // ett läge ändrar bara de gemensamma rummen, aldrig barnens
  const med = info.lagen[k][1], av = LAMPOR.filter(n => !med[n] && !info.orort.includes(n) && L[n].pa); if (av.length) satt(av, 0);
  const grupper = new Map(); for (const n in med) { const g = med[n].join(); if (!grupper.has(g)) grupper.set(g, []); grupper.get(g).push(n); }
  for (const [g, ns] of grupper) { const [v, f] = g.split(','); satt(ns, +v, f); } lage = k;
}
function vaxla(id) {
  if (id === 'tv') { const x = L[TV]; x.pa = !x.pa; x.last = performance.now() + 8000; skicka([['media_player', x.pa ? 'turn_on' : 'turn_off', {entity_id: K[TV]}]]); setTimeout(() => { lasIn(); snart(); }, 8100); }
  else { const ks = id === 'allt' ? LAMPOR.filter(k => L[k].nas) : id.startsWith('k:') ? [id.slice(2)] : lampor3(id); satt(ks, ks.some(k => L[k].pa) ? 0 : null); }
  panel();
}
function volym(v) { const s = hogt(rum); if (s) skicka([['media_player', 'volume_set', {entity_id: s.entity_id, volume_level: v / 100}]]); }
/** Medan man drar: högst fyra ändringar i sekunden till lamporna, och alltid den sista. */
let strypt = 0, kvar = null;
function strypa(fn) { if (strypt) { kvar = fn; return; } fn(); strypt = setTimeout(() => { strypt = 0; if (kvar) { const f = kvar; kvar = null; strypa(f); } }, 250); }

function valj(r) { rum = r; $('panel').classList.remove('uppe'); panel(); $('lista').scrollTop = 0; storlek(); if (r) narma(r); else hem(); }
$('panel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset;
  if (d.b) vaxla(d.b); else if (d.rum) valj(d.rum); else if (d.lage) { lages(d.lage); panel(); }
  else if (d.f) { const i = d.f.lastIndexOf(':'); satt([d.f.slice(0, i)], null, d.f.slice(i + 1)); panel(); }
  else if ('musik' in d) { const s = hogt(rum); if (s) skicka([['media_player', s.state === 'playing' ? 'media_pause' : 'media_play', {entity_id: s.entity_id}]]); }
  else if (b.id === 'grepp') { const u = $('panel').classList.toggle('uppe'); b.setAttribute('aria-expanded', u); b.firstChild.textContent = u ? 'Visa mindre' : 'Visa alla rum'; }
});
let alla = null;   // de lampor reglaget Alla lampor gäller, bestämda när draget börjar
$('panel').addEventListener('input', e => {
  const k = e.target.dataset.r, v = +e.target.value; if (!k) return; drar = true;
  if (k === 'musik') strypa(() => volym(v));
  else {
    if (k === 'allt' && !alla) { const nas = LAMPOR.filter(n => L[n].nas), pa = nas.filter(n => L[n].pa); alla = pa.length ? pa : nas; }
    const ks = k === 'allt' ? alla : [k]; for (const n of ks) { L[n].pa = v > 0; if (v) L[n].v = v; L[n].last = performance.now() + HALL; } strypa(() => satt(ks, v));
  }
  const l = e.target.parentNode; l.style.setProperty('--v', v); l.querySelectorAll('em').forEach(m => { m.textContent = v || k === 'musik' ? v + ' %' : 'Av'; }); rita();
});
$('panel').addEventListener('change', e => { if (e.target.dataset.r) { drar = false; alla = null; if (e.target.dataset.r !== 'musik') panel(); } });
$('hela').onclick = () => valj(null);
$('tid').onclick = e => { const t = e.target.dataset.tid; if (t) { tid = t; valdTid = true; panel(); } };
addEventListener('keydown', e => { if (e.key === 'Escape' && rum) valj(null); });
function solen() {   // Dag, Kväll eller Natt efter solen hemma, tills man själv väljer
  if (valdTid) return; const s = states()['sun.sun'], h = new Date().getHours(), e = s && s.attributes.elevation;
  tid = typeof e === 'number' ? (e > 0 ? 'dag' : h >= 22 || h < 6 ? 'natt' : 'kvall') : h >= 8 && h < 16 ? 'dag' : h >= 22 || h < 6 ? 'natt' : 'kvall';
}
function anslut() {
  const h = las('webb.valv.hass', {}) || {}, url = String(h['hass.fjarr'] || (/^https:/i.test(h['hass.url'] || '') ? h['hass.url'] : '')).trim().replace(/\/+$/, ''), token = String(h['hass.token'] || '').trim();
  if (!/^https:\/\//i.test(url) || !token) { halage = 'saknas'; panel(); return; }
  let omrade = {};
  ha = kontakt(url, token, {
    lage: l => { halage = l; snart(); },
    klar: reg => { ({K, H} = koppla(info.rum, info.kanal, reg)); omrade = Object.fromEntries([...Object.values(K), ...Object.values(H)].flat().map(i => [i, 1])); ha.last = true; lasIn(true); solen(); snart(); },
    andrad: i => { if (i === 'sun.sun') { const t = tid; solen(); if (t !== tid) snart(); } else if (omrade[i]) { lasIn(); snart(); } }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ha.vakna(); });
  addEventListener('pagehide', e => { if (!e.persisted) ha.stang(); });
}

// Skyltarna i rummen
const MARK = {};
for (const r of RUM) {
  const el = document.createElement('button'); el.type = 'button'; el.className = 'marke'; el.innerHTML = `<i>${svg('lampa')}</i><span>${esc(NAMN[r])}</span>`; el.setAttribute('aria-label', 'Tänd eller släck: ' + NAMN[r]);
  el.onclick = () => { if (lampor3(r).length) vaxla(r); else valj(r); }; $('marken').append(el); const m = mitt(r); MARK[r] = {el, p: m.p.clone().setY(1.5)};
}
const LAG = new THREE.Vector3();
function marken() {
  const f = fri(), upptaget = [], visa = [];
  for (const r of RUM) {
    const m = MARK[r]; LAG.copy(m.p).project(kam); const x = (LAG.x + 1) / 2 * innerWidth, y = (1 - LAG.y) / 2 * innerHeight, w = m.el.offsetWidth, h = m.el.offsetHeight;
    const inne = x > 8 + w / 2 && x < f.w - w / 2 - 8 && y > 84 && y < (smal() ? f.h + 50 : innerHeight - 24); let y2 = y;
    for (let i = 0; i < 8; i++) { const t = upptaget.find(o => Math.abs(o[0] - x) < (o[2] + w) / 2 + 4 && Math.abs(o[1] - y2) < h + 4); if (!t) break; y2 = t[1] + (y >= t[1] ? h + 5 : -h - 5); }
    const gom = !inne || !!rum; m.el.classList.toggle('gomd', gom); m.el.tabIndex = gom ? -1 : 0; if (!gom) upptaget.push([x, y2, w]); m.el.style.transform = `translate(${Math.round(x - w / 2)}px,${Math.round(y2 - h / 2)}px)`;
  }
}

// Tryck på ett rum
let ned = null; const stra = new THREE.Raycaster(), plan = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.3);
$('duk').addEventListener('pointerdown', e => { ned = [e.clientX, e.clientY, performance.now()]; resa = null; });
$('duk').addEventListener('pointerup', e => {
  if (!ned || Math.hypot(e.clientX - ned[0], e.clientY - ned[1]) > 7 || performance.now() - ned[2] > 500) return;
  stra.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), kam); const p = stra.ray.intersectPlane(plan, new THREE.Vector3()); if (!p) return; const x = p.x + info.mitt[0], y = p.z + info.mitt[1];
  const g = info.golv.find(({p: q}) => { let i = false; for (let a = 0, b = q.length - 1; a < q.length; b = a++) if ((q[a][1] > y) !== (q[b][1] > y) && x < (q[b][0] - q[a][0]) * (y - q[a][1]) / (q[b][1] - q[a][1]) + q[a][0]) i = !i; return i; });
  if (g && g.a && g.a !== rum) valj(g.a); else if (!g && rum) valj(null);
});
let vant; addEventListener('resize', () => { clearTimeout(vant); storlek(); vant = setTimeout(() => { storlek(); if (rum) narma(rum); else hem(true); }, 150); });
$('duk').addEventListener('webglcontextlost', e => e.preventDefault()); $('duk').addEventListener('webglcontextrestored', () => location.reload());

solen();
try {
  panel(); await bygg(); storlek(); hem(true); requestAnimationFrame(t => { forra = t; bilden(t); $('laddar').classList.add('klar'); }); anslut();
} catch (e) { console.error(e); stopp(/Mac minin|Tailscale/.test(e.message) ? e.message : 'Det gick inte att visa lägenheten. Ladda om sidan och prova igen.'); }
