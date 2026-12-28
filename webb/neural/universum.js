/*
 * O.R.T.I. Neural Universe: renderingsmotorn och scenen (webb/neural/universum.js).
 * Canvas 2D med egen 3D-projektion (inga bibliotek). Samma objekt (komponent-ID:n) genom alla lägen:
 *   Neural Sphere (stängd hjärna) ⇄ Neural Universe (tio solsystem) med en morph i fem faser,
 *   plus Intelligence Tree, Network View och Evolution View som mjuka omplaceringar av samma objekt.
 * Dekorativa partiklar räknas aldrig som komponenter och kan inte väljas.
 */
(function () {
'use strict';
const NU = window.NU;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const gaussOf = r => () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * r()); };
const hexRgb = h => { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a, 0, 1).toFixed(3)})`;
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const sat = (c, s) => { const l = .3 * c[0] + .59 * c[1] + .11 * c[2]; return c.map(v => clamp(l + (v - l) * s, 0, 255)); };
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ======================================================================================================
// Inställningar (utvecklingspanelen): förinställningar, lokalt sparade, export/import som JSON
// ======================================================================================================
const DEF = {brightness: 1, core: 1, suns: 1, planetSize: 1, particles: 1, particleSize: 1, particleAlpha: 1, lineWidth: 1, lineAlpha: 1,
  shell: 1, orbits: 1, saturation: 1, glow: 1, spacing: 1, rotation: 1, persp: 1, animSpeed: 1, pulses: 1, bg: 1, holo: 1, labels: 1, colors: {}};
NU.PRESETS = {
  reference: {n: 'Reference', v: {}},
  cinematic: {n: 'Cinematic', v: {brightness: 1.12, glow: 1.45, pulses: 1.7, particles: 1.3, bg: 1.35, holo: 1.25, persp: 1.12, lineAlpha: 1.25, suns: 1.2, saturation: 1.1}},
  minimal: {n: 'Minimal', v: {particles: .45, glow: .7, holo: .35, pulses: .4, lineAlpha: .7, shell: .5, orbits: .7, saturation: .85, bg: .8}},
  presentation: {n: 'Presentation', v: {planetSize: 1.3, particleSize: 1.25, brightness: 1.08, glow: 1.2, rotation: .7, labels: 1.3, lineWidth: 1.3}}
};
NU.SETTING_DEFS = [
  ['brightness', 'Total ljusstyrka', .3, 2], ['core', 'Kärnans ljusstyrka', 0, 2.5], ['suns', 'Solarnas ljusstyrka', 0, 2.5],
  ['planetSize', 'Planeternas storlek', .4, 2.5], ['particles', 'Partikelantal', .1, 1.6], ['particleSize', 'Partikelstorlek', .3, 2.5],
  ['particleAlpha', 'Partiklarnas transparens', .1, 2], ['lineWidth', 'Linjernas tjocklek', .3, 3], ['lineAlpha', 'Linjernas opacitet', 0, 3],
  ['shell', 'Sfärens transparens', 0, 2.5], ['orbits', 'Omloppsbanornas synlighet', 0, 2.5], ['saturation', 'Färgmättnad', 0, 1.6],
  ['glow', 'Glödens radie', .3, 2.5], ['spacing', 'Avstånd mellan solsystem', .6, 1.8], ['rotation', 'Rotationshastighet', 0, 4],
  ['persp', 'Kamerans perspektiv', .6, 1.6], ['animSpeed', 'Animationshastighet', .3, 3], ['pulses', 'Energipulsernas intensitet', 0, 3],
  ['bg', 'Bakgrundens ljusstyrka', 0, 3], ['holo', 'Holografiska detaljer', 0, 2.5], ['labels', 'Etiketternas storlek', .7, 1.6]
];
const KEY = 'orti.neural.v1';
NU.settings = Object.assign({}, DEF, {colors: {}});
try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s === 'object') { for (const k in DEF) if (k in s) NU.settings[k] = s[k]; NU.settings.preset = s.preset || 'reference'; } } catch (e) {}
NU.saveSettings = () => { try { localStorage.setItem(KEY, JSON.stringify(NU.settings)); } catch (e) {} };
NU.applyPreset = name => { NU.settings = Object.assign({}, DEF, {colors: {}}, (NU.PRESETS[name] || NU.PRESETS.reference).v, {preset: name}); NU.saveSettings(); S.dirtyColors = true; };
NU.importSettings = obj => { if (!obj || typeof obj !== 'object') return false; const n = Object.assign({}, DEF, {colors: {}}); for (const k in DEF) if (k in obj) { if (k === 'colors') { for (const a in obj.colors) if (/^#[0-9a-f]{6}$/i.test(obj.colors[a])) n.colors[a] = obj.colors[a]; } else if (typeof obj[k] === 'number' && isFinite(obj[k])) n[k] = obj[k]; } n.preset = 'egen'; NU.settings = n; NU.saveSettings(); S.dirtyColors = true; return true; };

// Visuella tillstånd (demonstration; påverkar rotation, partiklar, puls, energipulser, ljus, berörda delar och kameran)
NU.STATES = {
  vila: {n: 'Viloläge', rot: .55, hz: .22, amp: .07, flow: .5, light: .9, pulse: .6},
  aktiv: {n: 'Aktivt läge', rot: 1, hz: .45, amp: .11, flow: 1, light: 1, pulse: 1},
  bearbetar: {n: 'Bearbetar information', rot: 1.25, hz: 1.1, amp: .16, flow: 2.4, light: 1.05, pulse: 2.2},
  soker: {n: 'Söker information', rot: .8, hz: .6, amp: .1, flow: 1.2, light: 1, pulse: 1, scan: 1},
  fel: {n: 'Systemfel', rot: .6, hz: .5, amp: .09, flow: .8, light: .92, pulse: .8, hit: 'fel'},
  lost: {n: 'Problem löst', rot: .9, hz: .4, amp: .1, flow: 1, light: 1.02, pulse: 1, hit: 'lost'},
  rost: {n: 'Röstläge', rot: .7, hz: 0, amp: .18, flow: 1, light: 1, pulse: 1, voice: 1},
  natt: {n: 'Nattläge', rot: .3, hz: .15, amp: .05, flow: .35, light: .55, pulse: .3, night: 1},
  ny: {n: 'Ny komponent', rot: .8, hz: .45, amp: .1, flow: 1, light: 1, pulse: 1, hit: 'ny'},
  synk: {n: 'Synkronisering', rot: 1, hz: .7, amp: .1, flow: 1.4, light: 1, pulse: 1.4, sync: 1},
  underhall: {n: 'Underhåll', rot: .5, hz: .3, amp: .06, flow: .6, light: .9, pulse: .5, maint: 'drift'}
};

// ======================================================================================================
// Scenen
// ======================================================================================================
const S = NU.scene = {
  level: 1, area: null, comp: null, mode: 'universe', M: 0, Mgoal: 0, morphing: false, paused: false, autoRot: !REDUCE,
  filters: {area: {}, status: {}}, time: null, highlight: null, state: 'aktiv', demo: false, t: 0, dirtyColors: true,
  B: 0, altFrom: null, altTo: null, altT: 1, altMode: null, lod: 1, hover: null, labelsAlpha: 0
};
let cv, ctx, W = 0, H = 0, DPR = 1, F = 600, model;
const cam = {yaw: .6, pitch: .28, dist: 3.6, tx: 0, ty: 0, tz: 0};
const goal = {yaw: .6, pitch: .28, dist: 3.6, tx: 0, ty: 0, tz: 0};
let track = null; // objekt som kameran följer
let areas = [], planets = [], moons = [], rels = [], P = null, NP = 0, stars = [], microLinks = [];
const MAXP = 4200;

const STYLE = {
  moln: {scale: 1, tiltVar: .9, ecc: 0, rings: 3, pstyle: 'shells'},
  ai: {scale: 1, tiltVar: .25, ecc: .05, rings: 3, pstyle: 'filaments'},
  hem: {scale: 1.05, tiltVar: .12, ecc: 0, rings: 4, pstyle: 'disk'},
  skarmar: {scale: 1, tiltVar: 0, ecc: 0, rings: 3, pstyle: 'rings'},
  framtid: {scale: .72, tiltVar: .3, ecc: 0, rings: 2, pstyle: 'dense'},
  drift: {scale: 1, tiltVar: .15, ecc: 0, rings: 4, pstyle: 'lattice'},
  jobb: {scale: .95, tiltVar: .05, ecc: 0, rings: 3, pstyle: 'quiet'},
  familj: {scale: 1.05, tiltVar: .18, ecc: .03, rings: 2, pstyle: 'soft'},
  data: {scale: 1.05, tiltVar: .55, ecc: .28, rings: 3, pstyle: 'dynamic'},
  media: {scale: 1, tiltVar: .2, ecc: 0, rings: 3, pstyle: 'waves'}
};

function rotMat(ax, az) { const ca = Math.cos(ax), sa = Math.sin(ax), cz = Math.cos(az), sz = Math.sin(az);
  // först runt x, sedan runt z
  return [cz, -sz * ca, sz * sa, sz, cz * ca, -cz * sa, 0, sa, ca]; }
const mulM = (m, x, y, z, o) => { o[0] = m[0] * x + m[1] * y + m[2] * z; o[1] = m[3] * x + m[4] * y + m[5] * z; o[2] = m[6] * x + m[7] * y + m[8] * z; return o; };

S.init = function (canvas, m) {
  cv = canvas; ctx = cv.getContext('2d'); model = m;
  const mobile = Math.min(innerWidth, innerHeight) < 600 || matchMedia('(pointer: coarse)').matches;
  S.baseP = mobile ? 1500 : 2800;
  S.lodFixed = new URLSearchParams(location.search).has('lod');
  build();
  resize(); addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) last = performance.now(); });
  requestAnimationFrame(frame);
};

function build() {
  const n = NU.AREA_ORDER.length;
  areas = model.areas.map((a, i) => {
    const r = rng(NU.hash('area' + a.id)), st = STYLE[a.id];
    // Sfären: klustrens riktningar (fibonacci), lite lutade så att alla tio syns från kameran
    const y = 1 - (i + .5) / n * 2, rr = Math.sqrt(1 - y * y), th = i * 2.399963 + .5;
    const dir = [Math.cos(th) * rr, y * .85, Math.sin(th) * rr];
    // Universum: tio system runt kärnan i olika höjd, djup och lutning (inte en platt cirkel)
    const ang = i * 2.399963 + .3, fy = 1 - (i + .5) / n * 2, rad = 4.6 * Math.sqrt(1 - fy * fy) + 1.2, hy = fy * 2.1;
    const tiltX = (r() - .5) * Math.min(.4, st.tiltVar) + .12, tiltZ = (r() - .5) * Math.min(.4, st.tiltVar);
    return {a, id: a.id, i, st, dir, sC: [dir[0] * .6, dir[1] * .6, dir[2] * .6], uBase: [Math.cos(ang) * rad, hy, Math.sin(ang) * rad],
      tilt: rotMat(tiltX, tiltZ), spin: i % 3 === 1 ? -1 : 1, pos: [0, 0, 0], uC: [0, 0, 0], alpha: 1, ga: 1, scr: null, rgb: [255, 255, 255],
      treeEnd: null, netC: [0, 0, 0], evoC: [0, 0, 0]};
  });
  const AB = {}; areas.forEach(x => { AB[x.id] = x; });
  S.areaById = AB;
  planets = []; moons = [];
  for (const A of areas) {
    const list = A.a.comps, nP = list.length, rings = Math.min(A.st.rings, Math.max(1, Math.ceil(nP / 3)));
    list.forEach((c, j) => {
      const r = rng(c.seed), g = gaussOf(r);
      // i sfären: i klustret, organiskt utspritt och delvis sammanvävt med grannarna
      let p = [A.dir[0] * (.48 + r() * .36) + g() * .17, A.dir[1] * (.48 + r() * .36) + g() * .17, A.dir[2] * (.48 + r() * .36) + g() * .17];
      const l = Math.hypot(p[0], p[1], p[2]); if (l > .9) p = p.map(v => v * .9 / l);
      const ring = j % rings, k = Math.floor(j / rings), perRing = Math.ceil(nP / rings);
      const R = (.34 + ring * (.62 / Math.max(1, rings - 1 || 1)) * (rings > 1 ? 1 : 0)) * A.st.scale;
      const P0 = {c, A, id: c.id, sp: p, ring, R: rings === 1 ? .45 * A.st.scale : R, a0: k / perRing * TAU + ring * 1.1 + r() * .3,
        w: (.16 / Math.pow(R + .2, 1.5)) * A.spin, ecc: A.st.ecc * (ring % 2 ? 1 : -.6), eccRot: r() * TAU,
        size: (c.isStage ? .034 : .021 + .0055 * Math.sqrt(c.degree)) * (c.status === 'installerat' ? 1 : .9),
        pos: [0, 0, 0], alpha: 0, ga: 1, scr: null, born: 1, delay: r(), alt: [0, 0, 0], moons: []};
      if (A.id === 'data') P0.ringTilt = rotMat((r() - .5) * .9, (r() - .5) * .9);
      if (A.id === 'moln') P0.ringTilt = rotMat(ring * .7 - .5, ring * .45);
      planets.push(P0); c._p = P0;
    });
  }
  for (const m of model.moons) {
    const pp = m.parent._p; if (!pp) continue;
    const r = rng(m.seed), idx = pp.moons.length;
    const mo = {m, id: m.id, parent: pp, R: pp.size * 2.2 + .022 + idx * .011, a0: r() * TAU, w: .9 / (1 + idx * .25), tilt: rotMat((r() - .5) * 1.2, (r() - .5) * 1.2),
      size: .0075, pos: [0, 0, 0], alpha: 0, scr: null};
    pp.moons.push(mo); moons.push(mo);
  }
  rels = model.rels;
  // Dekorativa partiklar: Float32-fält (återanvänds, skapas en gång)
  P = {area: new Uint8Array(MAXP), type: new Uint8Array(MAXP), sx: new Float32Array(MAXP), sy: new Float32Array(MAXP), sz: new Float32Array(MAXP),
    r: new Float32Array(MAXP), a: new Float32Array(MAXP), y: new Float32Array(MAXP), w: new Float32Array(MAXP), d: new Float32Array(MAXP),
    b: new Float32Array(MAXP), s: new Float32Array(MAXP), x: new Float32Array(MAXP), px: new Float32Array(MAXP), py: new Float32Array(MAXP), pz: new Float32Array(MAXP),
    ax: new Float32Array(MAXP), ay: new Float32Array(MAXP), az: new Float32Array(MAXP), bx: new Float32Array(MAXP), by: new Float32Array(MAXP), bz: new Float32Array(MAXP)};
  const r = rng(7), g = gaussOf(r);
  for (let i = 0; i < MAXP; i++) {
    const kind = i % 7 === 0 ? 1 : 0; // var sjunde: sfärens holografiska skal (löses upp när hjärnan öppnas)
    let ai = (i * 7 + (i >> 3)) % areas.length;
    P.type[i] = kind; P.d[i] = r(); P.b[i] = .25 + Math.pow(r(), 2.2) * .9; P.s[i] = .6 + r() * .9;
    if (kind === 1) { // skalet: jämnt på sfärens yta
      const u = r() * 2 - 1, th = r() * TAU, q = Math.sqrt(1 - u * u), rr = 1 + g() * .012;
      P.sx[i] = Math.cos(th) * q * rr; P.sy[i] = u * rr; P.sz[i] = Math.sin(th) * q * rr;
    } else if (r() < .42) { // jämnt fält genom hela hjärnan, tätare mot mitten; området blir närmaste kluster
      const u = r() * 2 - 1, th = r() * TAU, q = Math.sqrt(1 - u * u), rad = .08 + Math.pow(r(), .75) * .88;
      const x = Math.cos(th) * q * rad, y = u * rad, z = Math.sin(th) * q * rad;
      let best = 0, bd = -9; areas.forEach((B, k) => { const d = x * B.dir[0] + y * B.dir[1] + z * B.dir[2]; if (d > bd) { bd = d; best = k; } }); ai = best;
      P.sx[i] = x; P.sy[i] = y; P.sz[i] = z;
    } else { // klustret, med en del partiklar som vävs in mot en granne
      const A = areas[ai], nb = areas[(ai + 1 + (i % 3)) % areas.length], t = r() < .22 ? r() * .5 : 0;
      const cx = lerp(A.dir[0], nb.dir[0], t), cy = lerp(A.dir[1], nb.dir[1], t), cz = lerp(A.dir[2], nb.dir[2], t);
      const rad = .22 + Math.pow(r(), .6) * .66;
      let x = cx * rad + g() * .2, y = cy * rad + g() * .2, z = cz * rad + g() * .2; const l = Math.hypot(x, y, z); if (l > .95) { x *= .95 / l; y *= .95 / l; z *= .95 / l; }
      P.sx[i] = x; P.sy[i] = y; P.sz[i] = z;
    }
    P.area[i] = ai; const A = areas[ai];
    // universums parametrar per stil
    const st = A.st.pstyle; let R = 0, a = r() * TAU, y = 0, w = 0;
    if (kind === 1) { R = 5.5 + r() * 4.5; y = (r() - .5) * 2; w = .004; }
    else if (st === 'shells') { R = [.3, .55, .82][i % 3] + g() * .015; y = (r() - .5) * 2; w = .05; }
    else if (st === 'filaments') { const arm = i % 3; const q = Math.pow(r(), .8); R = .12 + q * .95; a = arm * TAU / 3 + q * 2.6 + g() * .16; y = g() * .035; w = .07; }
    else if (st === 'rings') { R = [.34, .65, .96][i % 3] + g() * .006; y = g() * .004; w = .06; }
    else if (st === 'dense') { R = Math.abs(g()) * .2 + .05; y = g() * .12; w = .1; }
    else if (st === 'lattice') { const gx = Math.round((r() - .5) * 18), gz = Math.round((r() - .5) * 18); const tx = (gx + (gz % 2) * .5) * .1, tz = gz * .0866; R = Math.hypot(tx, tz); a = Math.atan2(tz, tx); y = 0; w = .03; if (R > .95 || R < .1) { R = .3 + r() * .6; } }
    else if (st === 'waves') { R = .15 + r() * .85; y = 0; w = .05; }
    else if (st === 'dynamic') { R = .2 + r() * .85; y = g() * .06; w = .06 + r() * .08; }
    else if (st === 'soft') { R = .25 + Math.pow(r(), .7) * .7; y = g() * .05; w = .035; }
    else if (st === 'quiet') { R = .3 + r() * .65; y = g() * .02; w = .025; }
    else { R = .18 + Math.pow(r(), .7) * .8; y = g() * .03; w = .045; }
    P.r[i] = R * A.st.scale; P.a[i] = a; P.y[i] = y; P.w[i] = w * (st === 'dynamic' ? 1 : A.spin) * (.7 + r() * .6);
  }
  // Mikrokopplingar i den stängda hjärnan: närmaste granne inom samma kluster, beräknat en gång
  microLinks = [];
  const sample = []; for (let i = 0; i < 2600; i++) if (P.type[i] === 0) sample.push(i);
  const NB = 3, cell = .14, grid = new Map(), key = (x, y, z) => ((x + 20) * 64 + (y + 20)) * 64 + (z + 20);
  for (const i of sample) { const k = key(Math.floor(P.sx[i] / cell), Math.floor(P.sy[i] / cell), Math.floor(P.sz[i] / cell)); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
  const seen = new Set();
  for (const i of sample) {
    const gx = Math.floor(P.sx[i] / cell), gy = Math.floor(P.sy[i] / cell), gz = Math.floor(P.sz[i] / cell), best = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) for (const j of grid.get(key(gx + a, gy + b, gz + c)) || []) {
      if (j === i) continue; const dx = P.sx[i] - P.sx[j], dy = P.sy[i] - P.sy[j], dz = P.sz[i] - P.sz[j], d = dx * dx + dy * dy + dz * dz;
      if (d > cell * cell) continue; best.push([d, j]);
    }
    best.sort((x, y) => x[0] - y[0]);
    for (const [, j] of best.slice(0, NB)) { const k2 = i < j ? i * 8192 + j : j * 8192 + i; if (seen.has(k2)) continue; seen.add(k2); microLinks.push(i, j); }
  }
  S.areaIdx = areas.map((A, k) => { const out = []; for (let i = 0; i < MAXP; i++) if (P.type[i] === 0 && P.area[i] === k) out.push(i); return out; });
  // Stjärnhimmel (bakgrund)
  stars = []; const rs = rng(99);
  for (let i = 0; i < 420; i++) { const u = rs() * 2 - 1, th = rs() * TAU, q = Math.sqrt(1 - u * u); stars.push([Math.cos(th) * q * 40, u * 40, Math.sin(th) * q * 40, .15 + rs() * .5, rs()]); }
  computeAlt();
}

// ======================================================================================================
// Alternativa lägen: Intelligence Tree, Network View och Evolution View (positioner räknas en gång)
// ======================================================================================================
const ROOTS = ['moln', 'drift', 'framtid'];
function computeAlt() {
  // Träd: kärnan vid stammens fot, infrastrukturen som rötter, övriga områden som grenar
  const br = areas.filter(A => !ROOTS.includes(A.id)), rt = areas.filter(A => ROOTS.includes(A.id));
  const trunkTop = [0, 1.0, 0];
  br.forEach((A, i) => { const a = i / br.length * TAU + .3; A.treeStart = trunkTop; A.treeEnd = [Math.cos(a) * 2.3, 2.1 + (i % 2) * .55, Math.sin(a) * 2.3]; A.treeCtl = [Math.cos(a) * .8, 2.3, Math.sin(a) * .8]; });
  rt.forEach((A, i) => { const a = i / rt.length * TAU + .9; A.treeStart = [0, -.15, 0]; A.treeEnd = [Math.cos(a) * 2.0, -2.0, Math.sin(a) * 2.0]; A.treeCtl = [Math.cos(a) * .4, -1.5, Math.sin(a) * .4]; });
  const bez = (A, t) => { const u = 1 - t, p0 = A.treeStart, c = A.treeCtl, p1 = A.treeEnd; return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1], u * u * p0[2] + 2 * u * t * c[2] + t * t * p1[2]]; };
  S.bez = bez;
  for (const p of planets) { const r = rng(p.c.seed + 3), n = p.A.a.comps.length, j = p.A.a.comps.indexOf(p.c); const t = .35 + .62 * (j + .5) / n; const q = bez(p.A, t); p.tree = [q[0] + (r() - .5) * .34, q[1] + (r() - .5) * .3, q[2] + (r() - .5) * .34]; }
  // Nätverk: enkel deterministisk kraftlayout över de verkliga kopplingarna (körs en gång, inte varje bildruta)
  const n = planets.length, pos = planets.map(p => { const A = p.A; const r = rng(p.c.seed + 9); return [A.uBase[0] * .45 + (r() - .5), A.uBase[1] * .45 + (r() - .5), A.uBase[2] * .45 + (r() - .5)]; });
  const idx = new Map(planets.map((p, i) => [p.c.id, i]));
  const E = rels.filter(e => e.type !== 'planerad').map(e => [idx.get(e.a.id), idx.get(e.b.id)]).filter(x => x[0] != null && x[1] != null);
  for (let it = 0; it < 220; it++) {
    const f = pos.map(() => [0, 0, 0]), k = .55;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const dx = pos[i][0] - pos[j][0], dy = pos[i][1] - pos[j][1], dz = pos[i][2] - pos[j][2]; const d2 = dx * dx + dy * dy + dz * dz + .01, rep = k * k / d2 * .06; f[i][0] += dx * rep; f[i][1] += dy * rep; f[i][2] += dz * rep; f[j][0] -= dx * rep; f[j][1] -= dy * rep; f[j][2] -= dz * rep; }
    for (const [a, b] of E) { const dx = pos[a][0] - pos[b][0], dy = pos[a][1] - pos[b][1], dz = pos[a][2] - pos[b][2]; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-4, att = (d - .45) * .12 / d; f[a][0] -= dx * att; f[a][1] -= dy * att; f[a][2] -= dz * att; f[b][0] += dx * att; f[b][1] += dy * att; f[b][2] += dz * att; }
    for (let i = 0; i < n; i++) { const A = planets[i].A; const g = .012; f[i][0] += (A.uBase[0] * .5 - pos[i][0]) * g; f[i][1] += (A.uBase[1] * .5 - pos[i][1]) * g; f[i][2] += (A.uBase[2] * .5 - pos[i][2]) * g;
      const step = Math.min(.08, Math.hypot(f[i][0], f[i][1], f[i][2])), l = Math.hypot(f[i][0], f[i][1], f[i][2]) || 1; pos[i][0] += f[i][0] / l * step; pos[i][1] += f[i][1] / l * step; pos[i][2] += f[i][2] / l * step; }
  }
  // centrera och skala så att nätverket ryms runt kärnan
  const cen = [0, 0, 0]; pos.forEach(q => { cen[0] += q[0] / n; cen[1] += q[1] / n; cen[2] += q[2] / n; });
  let rmax = 0; pos.forEach(q => { q[0] -= cen[0]; q[1] -= cen[1]; q[2] -= cen[2]; rmax = Math.max(rmax, Math.hypot(q[0], q[1], q[2])); });
  const sc = 3.4 / (rmax || 1); pos.forEach(q => { q[0] *= sc; q[1] *= sc; q[2] *= sc; });
  planets.forEach((p, i) => { p.net = pos[i]; });
  areas.forEach(A => { const ps = planets.filter(p => p.A === A); const c = [0, 0, 0]; ps.forEach(p => { c[0] += p.net[0]; c[1] += p.net[1]; c[2] += p.net[2]; }); const k = ps.length || 1; A.netC = [c[0] / k, c[1] / k, c[2] / k]; });
  // Utveckling: tiden längs x, områdena runt axeln
  const t0 = NU.T_START, t1 = NU.T_END, X = t => -3.6 + 7.2 * clamp((t - t0) / (t1 - t0), 0, 1);
  S.evoX = X;
  areas.forEach((A, i) => { A.evoAng = i / areas.length * TAU; const first = Math.min(...A.a.comps.map(c => c.appearAt || t1), t1); A.evoC = [X(first) - .25, Math.cos(A.evoAng) * 1.25, Math.sin(A.evoAng) * 1.25]; });
  for (const p of planets) { const r = rng(p.c.seed + 5), t = p.c.appearAt || t1; const rr = 1.25 + (r() - .5) * .45, a = p.A.evoAng + (r() - .5) * .5; p.evo = [X(t) + (r() - .5) * .06, Math.cos(a) * rr, Math.sin(a) * rr]; }
}

function altPosPlanet(p, mode) { return mode === 'tree' ? p.tree : mode === 'network' ? p.net : p.evo; }
function altPosArea(A, mode) { return mode === 'tree' ? A.treeEnd : mode === 'network' ? A.netC : A.evoC; }

S.setMode = function (mode) {
  if (mode === 'sphere' || mode === 'universe') {
    S.altMode = null; S.mode = mode;
    if (mode === 'sphere') S.close(); else S.open();
    return;
  }
  // snapshot av nuvarande alternativa position → ny
  const prev = S.altMode, cur = S.altT;
  for (const p of planets) { const a = p.alt; if (prev && p.altFrom) { const f = p.altFrom, to = altPosPlanet(p, prev), e = ease(cur); a[0] = lerp(f[0], to[0], e); a[1] = lerp(f[1], to[1], e); a[2] = lerp(f[2], to[2], e); } else { a[0] = p.pos[0]; a[1] = p.pos[1]; a[2] = p.pos[2]; } p.altFrom = a.slice(); }
  for (const A of areas) { A.altFrom = A.pos.slice(); }
  if (!prev) { for (let i = 0; i < MAXP; i++) { P.ax[i] = P.px[i]; P.ay[i] = P.py[i]; P.az[i] = P.pz[i]; } }
  else for (let i = 0; i < MAXP; i++) { P.ax[i] = P.px[i]; P.ay[i] = P.py[i]; P.az[i] = P.pz[i]; }
  S.altMode = mode; S.mode = mode; S.altT = 0; S.altFromB = S.B;
  if (S.M < .5) { S.Mgoal = 1; S.M = 1; } // alternativa lägen utgår från det öppna universumet
  for (let i = 0; i < MAXP; i++) { const p = altParticle(i, mode); P.bx[i] = p[0]; P.by[i] = p[1]; P.bz[i] = p[2]; }
  S.onChange && S.onChange();
};
function altParticle(i, mode) {
  const A = areas[P.area[i]], d = P.d[i], r = P.r[i], a = P.a[i];
  if (P.type[i] === 1) { const s = mode === 'evolution' ? 1.6 : 1; return [Math.cos(a) * (5 + d * 4) * s, P.y[i] * 3, Math.sin(a) * (5 + d * 4) * s]; }
  if (mode === 'tree') { const q = S.bez(A, .1 + d * .9); return [q[0] + Math.cos(a) * r * .22, q[1] + Math.sin(a * 1.7) * r * .2, q[2] + Math.sin(a) * r * .22]; }
  if (mode === 'network') { const c = A.netC; return [c[0] + Math.cos(a) * r * .55, c[1] + P.y[i] * 2 + Math.sin(a * 2) * r * .2, c[2] + Math.sin(a) * r * .55]; }
  const x = -3.6 + 7.2 * d, rr = 1.25 + (r - .5) * .5, an = A.evoAng + Math.sin(a) * .25; return [x, Math.cos(an) * rr, Math.sin(an) * rr];
}

// ======================================================================================================
// Öppna och stäng hjärnan (morph), nivåer och kamera
// ======================================================================================================
S.morphDur = () => REDUCE ? .35 : 4.6 / (NU.settings.animSpeed || 1);
S.open = function () { if (S.altMode) { S.altMode = null; S.mode = 'universe'; } S.Mgoal = 1; S.mode = 'universe'; S.onChange && S.onChange(); };
S.close = function () { S.altMode = null; S.mode = 'sphere'; S.Mgoal = 0; S.onChange && S.onChange(); };
S.skip = function () { S.M = S.Mgoal; };
S.isMorphing = () => S.M !== S.Mgoal;

function aspectK() { const a = W / H; return a < 1 ? Math.pow(1 / a, .5) : 1; }
S.camFor = function (level, areaId, compId) {
  const k = aspectK(), sp = NU.settings.spacing;
  track = null;
  if (S.altMode) { Object.assign(goal, {tx: 0, ty: S.altMode === 'tree' ? .4 : 0, tz: 0, dist: (S.altMode === 'evolution' ? 9 : 8.5) * k}); goal.pitch = S.altMode === 'evolution' ? .2 : .3; if (S.altMode === 'evolution') goal.yaw = 0; }
  else if (level <= 1) Object.assign(goal, {tx: 0, ty: 0, tz: 0, dist: 3.5 * k, pitch: .28});
  else if (level === 2) Object.assign(goal, {tx: 0, ty: 0, tz: 0, dist: 12 * sp * k * (W < 760 ? .74 : 1), pitch: .45});
  if (level === 3 && areaId) { track = S.areaById[areaId]; goal.dist = 3.3 * k * (S.altMode ? .8 : 1) * (S.areaById[areaId].st.scale); goal.pitch = .78; }
  if (level === 4 && compId) { const c = model.byId[compId]; track = c && c._p; goal.dist = (.95 + (c && c._p.moons.length ? .25 : 0)) * k; goal.pitch = .38; }
};
S.reset = function () { S.camFor(S.level, S.area, S.comp); };
S.zoom = f => { goal.dist = clamp(goal.dist * f, .25, 40); };
S.rotate = (dy, dp) => { goal.yaw += dy; goal.pitch = clamp(goal.pitch + dp, -1.4, 1.4); };
S.setLevel = function (level, areaId, compId) {
  S.level = level; S.area = areaId || null; S.comp = compId || null;
  if (level >= 2 && S.Mgoal < 1 && !S.altMode) S.open();
  if (level === 1 && S.Mgoal > 0) S.close();
  S.camFor(level, areaId, compId);
};

// ======================================================================================================
// Bildrutan
// ======================================================================================================
let last = performance.now(), frameMs = 16, slowFor = 0, fastFor = 0;
const sprites = {};
function sprite(key, rgb, hard) {
  const k = key + (hard ? 'h' : '');
  if (sprites[k]) return sprites[k];
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  if (hard) { gr.addColorStop(0, rgba(mix(rgb, [255, 255, 255], .55), 1)); gr.addColorStop(.18, rgba(rgb, .9)); gr.addColorStop(.45, rgba(rgb, .22)); gr.addColorStop(1, rgba(rgb, 0)); }
  else { gr.addColorStop(0, rgba(rgb, .55)); gr.addColorStop(.3, rgba(rgb, .2)); gr.addColorStop(1, rgba(rgb, 0)); }
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); sprites[k] = c; return c;
}
function planetSprite(key, rgb) {
  const k = 'pl' + key; if (sprites[k]) return sprites[k];
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
  const gr = g.createRadialGradient(36, 34, 2, 48, 48, 44);
  gr.addColorStop(0, rgba(mix(rgb, [255, 255, 255], .5), 1)); gr.addColorStop(.35, rgba(rgb, .95)); gr.addColorStop(.8, rgba(mix(rgb, [2, 6, 13], .62), 1)); gr.addColorStop(1, rgba(mix(rgb, [2, 6, 13], .8), 1));
  g.fillStyle = gr; g.beginPath(); g.arc(48, 48, 44, 0, TAU); g.fill();
  // tunn atmosfär
  g.strokeStyle = rgba(mix(rgb, [255, 255, 255], .3), .35); g.lineWidth = 1.5; g.beginPath(); g.arc(48, 48, 43.5, 0, TAU); g.stroke();
  sprites[k] = c; return c;
}
function refreshColors() {
  const st = NU.settings;
  for (const k in sprites) delete sprites[k];
  for (const A of areas) A.rgb = sat(hexRgb(st.colors[A.id] || A.a.color), st.saturation);
  S.coreRgb = sat(hexRgb('#E3AE4A'), st.saturation); S.cream = hexRgb('#FFF1CF');
  S.shellRgb = sat(hexRgb('#8FB8D0'), st.saturation * .8);
  S.statusRgb = {}; for (const k in NU.STATUS) S.statusRgb[k] = sat(hexRgb(NU.STATUS[k].c), Math.max(.7, st.saturation));
  S.dirtyColors = false;
}

function resize() {
  const big = innerWidth * innerHeight > 2.2e6;
  DPR = Math.min(window.devicePixelRatio || 1, big ? 1.25 : 2);
  W = cv.clientWidth; H = cv.clientHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  S.camFor(S.level, S.area, S.comp);
}

const o3 = [0, 0, 0];
const pr = {x: 0, y: 0, s: 0, z: 0};
let cyaw = 1, syaw = 0, cpit = 1, spit = 0, CX = 0, CY = 0;
function proj(x, y, z) {
  const dx = x - cam.tx, dy = y - cam.ty, dz = z - cam.tz;
  const x1 = dx * cyaw - dz * syaw, z1 = dx * syaw + dz * cyaw;
  const y2 = dy * cpit - z1 * spit, z2 = dy * spit + z1 * cpit;
  const zz = z2 + cam.dist;
  if (zz < .06) { pr.s = 0; return pr; }
  const s = F / zz; pr.x = CX + x1 * s; pr.y = CY - y2 * s; pr.s = s; pr.z = zz; return pr;
}
S.project = (x, y, z) => { const p = proj(x, y, z); return {x: p.x / DPR, y: p.y / DPR, s: p.s, z: p.z}; };

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  let dt = (now - last) / 1000; last = now; if (dt > .1) dt = .1; if (dt <= 0) return;
  frameMs = lerp(frameMs, dt * 1000, .05);
  // adaptiv detaljnivå
  if (S.lodFixed) {} else if (frameMs > 24) { slowFor += dt; fastFor = 0; if (slowFor > 1.5 && S.lod > .35) { S.lod = Math.max(.35, S.lod * .8); slowFor = 0; } }
  else if (frameMs < 13) { fastFor += dt; slowFor = 0; if (fastFor > 3 && S.lod < 1) { S.lod = Math.min(1, S.lod * 1.15); fastFor = 0; } }
  if (S.dirtyColors) refreshColors();
  const st = NU.settings, STT = NU.STATES[S.state] || NU.STATES.aktiv;
  const run = !S.paused;
  if (run) S.t += dt * (REDUCE ? .25 : 1) * STT.flow * st.rotation;
  // morph
  if (S.M !== S.Mgoal) { const step = dt / S.morphDur(); S.M = S.Mgoal > S.M ? Math.min(S.Mgoal, S.M + step) : Math.max(S.Mgoal, S.M - step); }
  const Bgoal = S.altMode ? 1 : 0; if (S.B !== Bgoal) S.B = Bgoal > S.B ? Math.min(1, S.B + dt / 1.4) : Math.max(0, S.B - dt / 1.4);
  if (S.altT < 1) S.altT = Math.min(1, S.altT + dt / 1.6);
  if (REDUCE) { S.B = Bgoal; S.altT = 1; }
  update(dt, STT);
  // kamera
  if (S.autoRot && run && !S.dragging) goal.yaw += dt * .045 * st.rotation * STT.rot * (S.M < 1 ? (1 - Math.sin(Math.PI * sm(0, .5, S.M)) * .8) : 1) * (S.level >= 4 ? .4 : 1);
  if (track) { const p = track.pos; goal.tx = p[0]; goal.ty = p[1]; goal.tz = p[2]; }
  const k = 1 - Math.exp(-dt * (REDUCE ? 12 : 2.6)), kt = 1 - Math.exp(-dt * (REDUCE ? 12 : (track ? 4 : 2.6)));
  cam.yaw = lerp(cam.yaw, goal.yaw, k); cam.pitch = lerp(cam.pitch, goal.pitch, k); cam.dist = lerp(cam.dist, goal.dist, k);
  cam.tx = lerp(cam.tx, goal.tx, kt); cam.ty = lerp(cam.ty, goal.ty, kt); cam.tz = lerp(cam.tz, goal.tz, kt);
  cyaw = Math.cos(cam.yaw); syaw = Math.sin(cam.yaw); cpit = Math.cos(cam.pitch); spit = Math.sin(cam.pitch);
  F = Math.min(W, H) * DPR * .92 * st.persp; S.offsetX = lerp(S.offsetX || 0, S.offsetGoal || 0, k); CX = W * DPR / 2 + S.offsetX * DPR; S.offsetY = lerp(S.offsetY || 0, S.offsetYGoal || 0, k); CY = H * DPR / 2 + S.offsetY * DPR;
  draw(dt, STT);
}

// ---- positioner och synlighet ----
function visibleComp(c) {
  const f = S.filters;
  if (f.area[c.area] === false) return 0;
  if (f.status[c.status] === false) return 0;
  if (f.onlyKrock && !c.conflicts.length) return 0;
  if (f.onlySolution && !c.hasSolution) return 0;
  if (S.time != null) { if (c.appearAt == null) return S.time >= NU.T_END - 864e5 ? 1 : 0; if (c.appearAt > S.time) return 0; }
  return 1;
}
S.visibleComp = visibleComp;
function update(dt, STT) {
  const M = S.M, st = NU.settings, sp = st.spacing, t = S.t;
  const e1 = ease(sm(.12, .6, M));
  const uRot = t * .012 * M;
  const cu = Math.cos(uRot), su = Math.sin(uRot);
  const B = ease(S.B), aT = ease(S.altT), mode = S.altMode;
  const kA = 1 - Math.exp(-dt * 5);
  const hl = S.highlight, lvl = S.level;
  // fokus: dämpning till ca 15 % (13–20 %)
  const DIM = .15;
  for (const A of areas) {
    const b = A.uBase; A.uC[0] = (b[0] * cu - b[2] * su) * sp; A.uC[1] = b[1] * sp; A.uC[2] = (b[0] * su + b[2] * cu) * sp;
    A.pos[0] = lerp(A.sC[0], A.uC[0], e1); A.pos[1] = lerp(A.sC[1], A.uC[1], e1); A.pos[2] = lerp(A.sC[2], A.uC[2], e1);
    if (B > 0 && A.altFrom !== undefined) { const to = altPosArea(A, mode || S.lastAlt || 'tree'), from = A.altFrom || A.pos; const x = mode ? [lerp(from[0], to[0], aT), lerp(from[1], to[1], aT), lerp(from[2], to[2], aT)] : to; A.pos[0] = lerp(A.pos[0], x[0], B); A.pos[1] = lerp(A.pos[1], x[1], B); A.pos[2] = lerp(A.pos[2], x[2], B); }
    let g = S.filters.area[A.id] === false ? 0 : 1;
    if (lvl >= 3 && S.area && A.id !== S.area) g *= DIM;
    if (lvl === 4 && hl && !hl.has('area:' + A.id)) g *= S.area === A.id ? .5 : 1;
    if (STT.maint && A.id === STT.maint && S.demo) g *= .55 + .2 * Math.sin(S.t * 2);
    A.ga = g; A.alpha = lerp(A.alpha, g, kA);
  }
  if (mode) S.lastAlt = mode;
  const tmp = [0, 0, 0];
  for (const p of planets) {
    const A = p.A, c = p.c;
    // omloppet i systemets plan
    const ang = p.a0 + t * p.w * 1.0;
    let lx = Math.cos(ang) * p.R, lz = Math.sin(ang) * p.R * (1 - Math.abs(p.ecc));
    if (p.ecc) { const ca = Math.cos(p.eccRot), sa = Math.sin(p.eccRot); const x = lx * ca - lz * sa; lz = lx * sa + lz * ca; lx = x + p.ecc * p.R * .5; }
    if (p.ringTilt) mulM(p.ringTilt, lx, 0, lz, tmp); else { tmp[0] = lx; tmp[1] = 0; tmp[2] = lz; }
    mulM(A.tilt, tmp[0], tmp[1], tmp[2], tmp);
    const ux = A.uC[0] + tmp[0], uy = A.uC[1] + tmp[1], uz = A.uC[2] + tmp[2];
    // fas 2–4: klustret flyttar ut som grupp, sedan intar planeten sin bana
    const p1x = p.sp[0] + (A.pos[0] - A.sC[0]) * (1 - B), p1y = p.sp[1] + (A.pos[1] - A.sC[1]) * (1 - B), p1z = p.sp[2] + (A.pos[2] - A.sC[2]) * (1 - B);
    const e2 = ease(sm(.3 + p.delay * .12, .78 + p.delay * .1, M));
    let x = lerp(p1x, ux, e2), y = lerp(p1y, uy, e2), z = lerp(p1z, uz, e2);
    if (B > 0) { const to = mode ? altPosPlanet(p, mode) : altPosPlanet(p, S.lastAlt || 'tree'); const f = p.altFrom || to; const ax = mode ? lerp(f[0], to[0], aT) : to[0], ay = mode ? lerp(f[1], to[1], aT) : to[1], az = mode ? lerp(f[2], to[2], aT) : to[2]; x = lerp(x, ax, B); y = lerp(y, ay, B); z = lerp(z, az, B); }
    p.pos[0] = x; p.pos[1] = y; p.pos[2] = z;
    // synlighet
    const vis = visibleComp(c);
    let g = vis * (S.filters.area[A.id] === false ? 0 : 1);
    if (lvl >= 3 && S.area && A.id !== S.area && !(hl && hl.has(c.id))) g *= DIM;
    if (hl && lvl >= 3) g *= hl.has(c.id) ? 1 : (lvl === 4 ? DIM : .35);
    p.ga = g; p.alpha = lerp(p.alpha, g, kA);
    // tillväxt på tidslinjen
    p.born = lerp(p.born, vis ? 1 : 0, kA * .8);
  }
  for (const mo of moons) {
    const pp = mo.parent, ang = mo.a0 + t * mo.w; mulM(mo.tilt, Math.cos(ang) * mo.R, 0, Math.sin(ang) * mo.R, tmp);
    mo.pos[0] = pp.pos[0] + tmp[0]; mo.pos[1] = pp.pos[1] + tmp[1]; mo.pos[2] = pp.pos[2] + tmp[2];
    let show = (lvl >= 3 && S.area === pp.A.id) || (lvl === 4 && S.comp === pp.c.id) ? 1 : 0;
    if (S.time != null && mo.m.status === 'kommer' && mo.m.plannedAt && mo.m.plannedAt > S.time) show *= .25;
    mo.alpha = lerp(mo.alpha, show * pp.alpha * (M > .9 ? 1 : 0), kA);
  }
  // partiklar
  const n = S.np = Math.min(MAXP, Math.round(S.baseP * st.particles * S.lod));
  for (let i = 0; i < n; i++) {
    const A = areas[P.area[i]], d = P.d[i];
    let x, y, z;
    if (P.type[i] === 1) {
      const e = ease(sm(.12 + d * .18, .5 + d * .2, M));
      const a = P.a[i] + t * P.w[i];
      const fx = Math.cos(a) * P.r[i], fy = P.y[i] * 2.2, fz = Math.sin(a) * P.r[i];
      x = lerp(P.sx[i], fx, e); y = lerp(P.sy[i], fy, e); z = lerp(P.sz[i], fz, e);
    } else {
      const a = P.a[i] + t * P.w[i] * 3;
      let lx = Math.cos(a) * P.r[i], ly = P.y[i], lz = Math.sin(a) * P.r[i];
      if (A.st.pstyle === 'waves') ly = Math.sin(P.a[i] * 6 + t * 1.5) * .06 * P.r[i];
      if (A.st.pstyle === 'shells') { const u = P.y[i], q = Math.sqrt(Math.max(0, 1 - u * u)); lx = Math.cos(a) * q * P.r[i]; ly = u * P.r[i]; lz = Math.sin(a) * q * P.r[i]; }
      if (A.st.pstyle === 'dynamic') { lz *= .72; }
      mulM(A.tilt, lx, ly, lz, tmp);
      const ux = A.uC[0] + tmp[0], uy = A.uC[1] + tmp[1], uz = A.uC[2] + tmp[2];
      const p1x = P.sx[i] + (A.pos[0] - A.sC[0]), p1y = P.sy[i] + (A.pos[1] - A.sC[1]), p1z = P.sz[i] + (A.pos[2] - A.sC[2]);
      const e2 = ease(sm(.22 + d * .2, .7 + d * .15, M));
      // organisk rörelse i den stängda hjärnan
      const wob = (1 - M) * .012 * STT.flow;
      x = lerp(p1x, ux, e2) + Math.sin(t * .9 + d * 40) * wob; y = lerp(p1y, uy, e2) + Math.cos(t * .7 + d * 30) * wob; z = lerp(p1z, uz, e2);
    }
    if (B > 0) { const ax = S.altMode ? lerp(P.ax[i], P.bx[i], aT) : P.bx[i], ay = S.altMode ? lerp(P.ay[i], P.by[i], aT) : P.by[i], az = S.altMode ? lerp(P.az[i], P.bz[i], aT) : P.bz[i]; x = lerp(x, ax, B); y = lerp(y, ay, B); z = lerp(z, az, B); }
    P.px[i] = x; P.py[i] = y; P.pz[i] = z;
  }
}

// ---- ritning ----
const hits = [];
S.hits = hits;
function draw(dt, STT) {
  const st = NU.settings, M = S.M, w = cv.width, h = cv.height, t = S.t;
  const night = S.demo && STT.night ? 1 : 0;
  const light = st.brightness * (S.demo ? STT.light : 1);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  // bakgrund
  const bgA = st.bg * (night ? .5 : 1);
  ctx.fillStyle = '#02060D'; ctx.fillRect(0, 0, w, h);
  const gr = ctx.createRadialGradient(CX, CY, 0, CX, CY, Math.max(w, h) * .7);
  gr.addColorStop(0, rgba([7, 21, 36], .9 * clamp(bgA, 0, 1.5))); gr.addColorStop(.55, rgba([4, 12, 22], .5 * clamp(bgA, 0, 1.5))); gr.addColorStop(1, 'rgba(3,5,9,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
  hits.length = 0;
  ctx.globalCompositeOperation = 'lighter';
  // stjärnor
  const starS = sprite('star', [196, 228, 242]);
  for (const s of stars) { const p = proj(s[0] + cam.tx * .9, s[1] + cam.ty * .9, s[2] + cam.tz * .9); if (!p.s) continue; const a = s[3] * .5 * bgA * (.7 + .3 * Math.sin(t * .5 + s[4] * 20)); const r = 1.1 * DPR; ctx.globalAlpha = clamp(a, 0, 1); ctx.drawImage(starS, p.x - r * 2, p.y - r * 2, r * 4, r * 4); }
  // den stängda hjärnan: glaset bakom (nästan osynlig ton och djup)
  const crisp = (1 - sm(.12, .5, M)) * (1 - S.B);
  if (crisp > .01) drawGlass(crisp);
  // dekorativa partiklar (additivt, ingen sortering behövs)
  const pa = st.particleAlpha * light, psz = st.particleSize * DPR, n = S.np;
  const shellA = st.shell, NEU = [104, 188, 236];
  // neurala trådar mellan närmaste grannar: tunna, mjukt böjda, i områdets ton (dras per område i en enda bana)
  const mA = (1 - sm(.03, .2, M)) * (1 - S.B) * st.lineAlpha * .3 * light;
  if (mA > .005) {
    const paths = areas.map(() => []);
    for (let k = 0; k < microLinks.length; k += 2) { const i = microLinks[k], j = microLinks[k + 1]; if (i >= n || j >= n) continue; paths[P.area[i]].push(i, j); }
    ctx.lineWidth = .5 * DPR * st.lineWidth;
    areas.forEach((A, ai) => {
      const L = paths[ai]; if (!L.length || A.alpha < .02) return;
      ctx.beginPath();
      for (let k = 0; k < L.length; k += 2) {
        const i = L[k], j = L[k + 1]; const p = proj(P.px[i], P.py[i], P.pz[i]); if (!p.s) continue; const x1 = p.x, y1 = p.y, z1 = p.z;
        const q = proj(P.px[j], P.py[j], P.pz[j]); if (!q.s) continue; const hh = ((i * 31 + j) % 7 - 3) * .06;
        ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + q.x) / 2 - (q.y - y1) * hh, (y1 + q.y) / 2 + (q.x - x1) * hh, q.x, q.y);
      }
      ctx.strokeStyle = rgba(mix(NEU, A.rgb, .45), 1); ctx.globalAlpha = clamp(mA * A.alpha, 0, 1); ctx.stroke();
    });
    ctx.globalAlpha = 1;
  }
  // i den stängda hjärnan: skarpa små ljuspunkter; några få glöder. I universumet: mjuka partiklar.
  if (crisp > .02) {
    areas.forEach((A, ai) => {
      if (A.alpha < .02) return;
      ctx.fillStyle = rgba(mix(NEU, A.rgb, .55), 1);
      const glowS = sprite('p' + A.id, mix([196, 230, 250], A.rgb, .5), true);
      for (const i of S.areaIdx[ai]) {
        if (i >= n) continue; const p = proj(P.px[i], P.py[i], P.pz[i]); if (!p.s) continue;
        const depth = clamp(1.6 - (p.z - cam.dist) * .9, .25, 1.3);
        const a = P.b[i] * P.b[i] * pa * crisp * A.alpha * depth * (.85 + .15 * Math.sin(t * 1.3 + P.d[i] * 50));
        if (a < .02) continue;
        const sz = Math.max(.7 * DPR, P.s[i] * psz * (p.s / F) * 1.5);
        if (P.b[i] > .95) { const g2 = sz * 4 * st.glow; ctx.globalAlpha = clamp(a * .5, 0, 1); ctx.drawImage(glowS, p.x - g2, p.y - g2, g2 * 2, g2 * 2); }
        ctx.globalAlpha = clamp(a * 1.1, 0, 1); ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
      }
    });
  }
  for (let i = 0; i < n; i++) {
    const isShell = P.type[i] === 1;
    if (!isShell && crisp > .98) continue;
    const A = areas[P.area[i]]; const p = proj(P.px[i], P.py[i], P.pz[i]); if (!p.s) continue;
    let a, rgb;
    // skalet: knappt synligt när hjärnan är stängd, lyser upp när det löses upp i partiklar (fas 2) och blir stjärnstoft
    if (isShell) { const diss = Math.sin(Math.PI * sm(.08, .55, M)); a = P.b[i] * shellA * (.12 * (1 - M) + .6 * diss + .25 * sm(.5, 1, M)) * (S.B > 0 ? 1 - S.B * .5 : 1); rgb = S.shellRgb; }
    else { a = P.b[i] * (.75 - .2 * M) * A.alpha * (1 - crisp); rgb = A.rgb; }
    a *= pa; if (a < .01) continue;
    const r = Math.max(.6 * DPR, P.s[i] * psz * (p.s / F) * 2.6 * (isShell ? .8 : 1));
    const spr = sprite('p' + (isShell ? 'shell' : A.id), rgb, true);
    ctx.globalAlpha = clamp(a, 0, 1); ctx.drawImage(spr, p.x - r * 2.2, p.y - r * 2.2, r * 4.4, r * 4.4);
  }
  drawOrbits();
  drawRels(STT);
  drawCore(STT);
  drawSuns(STT);
  // planeter och månar: djupsorterade, normal blandning
  ctx.globalCompositeOperation = 'source-over';
  drawBodies(STT);
  drawShell(STT);
  drawLabels();
  ctx.globalAlpha = 1;
}

function sphereR() { const c = proj(0, 0, 0); if (!c.s) return null; const d = Math.max(1.05, cam.dist); return {x: c.x, y: c.y, r: F * 1.02 / Math.sqrt(d * d - 1)}; }
function drawGlass(w) {
  const c = sphereR(); if (!c) return; const a = NU.settings.shell * w;
  ctx.globalCompositeOperation = 'source-over';
  const gr = ctx.createRadialGradient(c.x, c.y, c.r * .2, c.x, c.y, c.r);
  gr.addColorStop(0, 'rgba(7,21,36,0)'); gr.addColorStop(.78, rgba([7, 21, 36], .22 * a)); gr.addColorStop(.93, rgba([20, 43, 64], .34 * a)); gr.addColorStop(.985, rgba([139, 200, 232], .09 * a)); gr.addColorStop(1, 'rgba(139,200,232,0)');
  ctx.fillStyle = gr; ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
}
function drawShell(STT) {
  const st = NU.settings, w = (1 - sm(.12, .45, S.M)) * (1 - S.B), a = st.shell * w, holo = st.holo * w;
  if (a < .005) return;
  const c = sphereR(); if (!c) return; const r = c.r, CXs = c.x, CYs = c.y;
  ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'round';
  // tunn kant med fresnelljus på två ställen (inte en lysande ring)
  for (let i = 0; i < 96; i++) {
    const a0 = i / 96 * TAU, a1 = (i + 1.05) / 96 * TAU, m = (a0 + a1) / 2;
    const f = Math.pow(Math.max(0, Math.cos(m + 2.35)), 6) + .7 * Math.pow(Math.max(0, Math.cos(m - .55)), 10) + .25 * Math.pow(Math.max(0, Math.cos(m - 3.4)), 14);
    ctx.globalAlpha = clamp(a * (.18 + .9 * f), 0, .85); ctx.strokeStyle = 'rgb(196,228,242)'; ctx.lineWidth = (.7 + 1.1 * f) * DPR;
    ctx.beginPath(); ctx.arc(CXs, CYs, r, a0, a1); ctx.stroke();
  }
  // inre delbågar som roterar med kameran
  ctx.lineWidth = .6 * DPR; ctx.strokeStyle = 'rgb(139,200,232)'; const spin = cam.yaw * .35;
  [[.962, -2.9, -1.55, .12], [.93, .15, 1.25, .08], [.945, 2.2, 3.0, .06], [.985, -.9, -.2, .09]].forEach(([k, s0, s1, al]) => { ctx.globalAlpha = al * holo; ctx.beginPath(); ctx.arc(CXs, CYs, r * k, s0 + spin, s1 + spin); ctx.stroke(); });
  // högdager uppe och en svag båge nere (glaskupolen)
  ctx.save(); ctx.translate(CXs, CYs - r * .78); ctx.scale(1, .36);
  const hg = ctx.createRadialGradient(0, 0, 0, 0, 0, r * .6); hg.addColorStop(0, rgba([214, 238, 250], .09 * a)); hg.addColorStop(1, 'rgba(214,238,250,0)');
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1; ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(0, 0, r * .6, 0, TAU); ctx.fill(); ctx.restore(); ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = .28 * a; ctx.strokeStyle = 'rgb(214,238,250)'; ctx.lineWidth = .9 * DPR;
  ctx.beginPath(); ctx.ellipse(CXs, CYs - r * .70, r * .55, r * .22, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.globalAlpha = .18 * a; ctx.lineWidth = 1.2 * DPR;
  ctx.beginPath(); ctx.ellipse(CXs, CYs + r * .72, r * .6, r * .2, 0, Math.PI * .12, Math.PI * .88); ctx.stroke();
  // fina markeringar runt kanten
  ctx.strokeStyle = 'rgb(139,200,232)';
  for (let i = 0; i < 120; i++) { const an = i / 120 * TAU + cam.yaw * .5, long = i % 10 === 0; ctx.globalAlpha = (long ? .12 : .05) * holo; ctx.lineWidth = .6 * DPR; const r0 = r * .987, r1 = r0 - (long ? 7 : 3) * DPR; ctx.beginPath(); ctx.moveTo(CXs + Math.cos(an) * r0, CYs + Math.sin(an) * r0); ctx.lineTo(CXs + Math.cos(an) * r1, CYs + Math.sin(an) * r1); ctx.stroke(); }
  // spegling i golvet under sfären
  const fy = CYs + r * 1.16, rg = ctx.createRadialGradient(CXs, fy, 0, CXs, fy, r * .85);
  rg.addColorStop(0, rgba([139, 200, 232], .07 * a)); rg.addColorStop(1, 'rgba(139,200,232,0)');
  ctx.globalAlpha = 1; ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(CXs, fy, r * .85, r * .13, 0, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1;
}
function drawOrbits() {
  const st = NU.settings, oa = sm(.48, .85, S.M) * (1 - S.B) * st.orbits;
  if (oa < .01) return;
  const tmp = [0, 0, 0];
  ctx.lineWidth = .6 * DPR * st.lineWidth;
  for (const A of areas) {
    if (A.alpha < .02) continue;
    const seen = new Set();
    for (const p of planets) {
      if (p.A !== A || p.alpha < .02) continue;
      const key = p.ring + '|' + (p.ringTilt ? p.ring : 0); if (seen.has(key) && !p.ecc) continue; seen.add(key);
      ctx.beginPath(); let first = true;
      for (let k = 0; k <= 96; k++) {
        const th = k / 96 * TAU; let lx = Math.cos(th) * p.R, lz = Math.sin(th) * p.R * (1 - Math.abs(p.ecc));
        if (p.ecc) { const ca = Math.cos(p.eccRot), sa = Math.sin(p.eccRot); const x = lx * ca - lz * sa; lz = lx * sa + lz * ca; lx = x + p.ecc * p.R * .5; }
        if (p.ringTilt) mulM(p.ringTilt, lx, 0, lz, tmp); else { tmp[0] = lx; tmp[1] = 0; tmp[2] = lz; }
        mulM(A.tilt, tmp[0], tmp[1], tmp[2], tmp);
        const q = proj(A.uC[0] + tmp[0], A.uC[1] + tmp[1], A.uC[2] + tmp[2]); if (!q.s) { first = true; continue; }
        if (first) { ctx.moveTo(q.x, q.y); first = false; } else ctx.lineTo(q.x, q.y);
      }
      ctx.strokeStyle = rgba(A.rgb, oa * .2 * A.alpha * (S.level >= 3 && S.area === A.id ? 1.6 : 1)); ctx.stroke();
    }
  }
}

function curvePt(a, b, hh, t, o) {
  // böj kopplingar mellan områden mot kärnan, så att de blir mjuka filament
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, mz = (a[2] + b[2]) / 2;
  const cx = mx * .55, cy = my * .55 + hh * .5, cz = mz * .55, u = 1 - t;
  o[0] = u * u * a[0] + 2 * u * t * cx + t * t * b[0]; o[1] = u * u * a[1] + 2 * u * t * cy + t * t * b[1]; o[2] = u * u * a[2] + 2 * u * t * cz + t * t * b[2]; return o;
}
S.curvePt = curvePt;
function drawRels(STT) {
  const st = NU.settings, M = S.M, hl = S.highlight, lvl = S.level, o = [0, 0, 0];
  const base = (.07 + .13 * sm(.7, .95, M)) * st.lineAlpha * st.brightness;
  const pulse = sm(.75, 1, M) * st.pulses * (S.demo ? STT.pulse : 1) * (REDUCE ? 0 : 1);
  const pulseS = sprite('pulse', [255, 241, 207], true);
  for (const e of rels) {
    const A = e.a._p, B = e.b._p; if (!A || !B) continue;
    let a = Math.min(A.alpha, B.alpha);
    if (a < .02) continue;
    const isHl = hl && hl.has(e.a.id) && hl.has(e.b.id) && (!S.relTypes || S.relTypes[e.type] !== false);
    if (hl && lvl >= 3) a *= isHl ? 3.2 : .35;
    if (S.relTypes && S.relTypes[e.type] === false) continue;
    const ty = NU.REL[e.type]; let rgb = hexRgb(ty.c);
    if (S.demo && STT.hit && S.hitSet && S.hitSet.has(e.a.id) && S.hitSet.has(e.b.id)) { a *= 2.5; rgb = STT.hit === 'lost' ? hexRgb('#4ED6A0') : STT.hit === 'fel' ? hexRgb('#FF5A5F') : rgb; }
    let al = a * base * (e.type === 'integration' ? 1 : .85) * (e.cross ? 1 : .8);
    if (al < .005) continue;
    ctx.strokeStyle = rgba(rgb, clamp(al, 0, .9)); ctx.lineWidth = (isHl ? 1.1 : .6) * DPR * st.lineWidth;
    ctx.setLineDash(e.type === 'planerad' ? [3 * DPR, 4 * DPR] : e.type === 'konflikt' ? [6 * DPR, 3 * DPR] : []);
    ctx.beginPath(); let first = true;
    const segs = e.cross && M > .5 ? 18 : 1;
    for (let k = 0; k <= segs; k++) { const tt = k / segs; const pnt = segs === 1 ? (k ? B.pos : A.pos) : curvePt(A.pos, B.pos, e.h, tt, o); const q = proj(pnt[0], pnt[1], pnt[2]); if (!q.s) { first = true; continue; } if (first) { ctx.moveTo(q.x, q.y); first = false; } else ctx.lineTo(q.x, q.y); }
    ctx.stroke();
    // energipuls längs filamentet (ingen riktning: pulsen pendlar)
    if (pulse > .02 && e.cross && (isHl || ((e.h * 1000) | 0) % 3 === 0)) {
      const ph = (S.t * .11 + e.h + 1) % 1, tt = .5 - .5 * Math.cos(ph * TAU);
      const pnt = curvePt(A.pos, B.pos, e.h, tt, o); const q = proj(pnt[0], pnt[1], pnt[2]);
      if (q.s) { const r = 3 * DPR * (isHl ? 1.4 : 1); ctx.globalAlpha = clamp(a * pulse * .55, 0, 1); ctx.drawImage(pulseS, q.x - r * 2, q.y - r * 2, r * 4, r * 4); ctx.globalAlpha = 1; }
    }
  }
  ctx.setLineDash([]);
  // synkronisering (demo): pulser från varje sol in mot kärnan
  if (S.demo && STT.sync && M > .9) {
    for (const A of areas) { for (let k = 0; k < 2; k++) { const tt = (S.t * .35 + A.i * .1 + k * .5) % 1; const q = proj(lerp(A.pos[0], 0, tt), lerp(A.pos[1], 0, tt), lerp(A.pos[2], 0, tt)); if (!q.s) continue; const r = 3.2 * DPR; ctx.globalAlpha = .6 * A.alpha; ctx.drawImage(sprite('p' + A.id, A.rgb, true), q.x - r * 2, q.y - r * 2, r * 4, r * 4); } }
    ctx.globalAlpha = 1;
  }
  // tunna förbindelser kärna → sol i universumet
  const ca = sm(.6, .95, S.M) * (1 - S.B) * .1 * st.lineAlpha;
  if (ca > .005) for (const A of areas) { const p = proj(0, 0, 0), x0 = p.x, y0 = p.y; const q = proj(A.pos[0], A.pos[1], A.pos[2]); if (!q.s || !p.s) continue; const g = ctx.createLinearGradient(x0, y0, q.x, q.y); g.addColorStop(0, rgba(S.coreRgb, ca * A.alpha)); g.addColorStop(1, rgba(A.rgb, ca * A.alpha * 1.4)); ctx.strokeStyle = g; ctx.lineWidth = .6 * DPR * st.lineWidth; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(q.x, q.y); ctx.stroke(); }
}

function drawCore(STT) {
  const st = NU.settings, M = S.M, t = S.t;
  const c = proj(0, 0, 0); if (!c.s) return;
  let pulse = 1;
  const hz = S.demo ? STT.hz : .45, amp = S.demo ? STT.amp : .11;
  pulse += Math.sin(t / Math.max(.2, st.rotation) * TAU * hz * .5) * amp * (REDUCE ? .3 : 1);
  if (S.demo && STT.voice) pulse += (Math.abs(Math.sin(performance.now() / 90)) * .5 + Math.abs(Math.sin(performance.now() / 210)) * .5) * .22;
  pulse += Math.sin(Math.PI * sm(0, .22, M)) * .35 * (M < 1 && M > 0 ? 1 : 0); // fas 1: kärnan pulserar när hjärnan öppnas
  const k = st.core * st.brightness * (S.demo ? STT.light : 1);
  const R = .085 * c.s * pulse * st.glow;
  const gs = sprite('core', S.coreRgb), gh = sprite('coreh', S.coreRgb, true), wh = sprite('white', [255, 255, 255], true);
  ctx.globalAlpha = clamp(.38 * k, 0, 1); ctx.drawImage(gs, c.x - R * 5, c.y - R * 5, R * 10, R * 10);
  ctx.globalAlpha = clamp(.9 * k, 0, 1); ctx.drawImage(gh, c.x - R * 2.2, c.y - R * 2.2, R * 4.4, R * 4.4);
  ctx.globalAlpha = clamp(.85 * k, 0, 1); ctx.drawImage(sprite('cream', S.cream, true), c.x - R, c.y - R, R * 2, R * 2);
  ctx.globalAlpha = clamp(.9 * k, 0, 1); ctx.drawImage(wh, c.x - R * .45, c.y - R * .45, R * .9, R * .9);
  ctx.globalAlpha = 1;
  // holografiska ringar runt kärnan
  const ha = .22 * st.holo * (1 - S.B * .7);
  if (ha > .01) {
    ctx.lineWidth = .7 * DPR; const o = [0, 0, 0];
    const rings = [[.16, 1.1, .4], [.22, .3, 1.3], [.3, -.6, .2]];
    rings.forEach(([rr, ax, az], i) => {
      const m = rotMat(ax + t * .05 * (i % 2 ? 1 : -1), az); ctx.beginPath(); let first = true;
      const seg = i === 2 ? [0, .7] : [0, 1];
      for (let q = 0; q <= 64; q++) { const th = (seg[0] + (seg[1] - seg[0]) * q / 64) * TAU + t * .1 * (i + 1); mulM(m, Math.cos(th) * rr, 0, Math.sin(th) * rr, o); const p = proj(o[0], o[1], o[2]); if (!p.s) continue; if (first) { ctx.moveTo(p.x, p.y); first = false; } else ctx.lineTo(p.x, p.y); }
      ctx.strokeStyle = rgba(S.cream, ha * (1 - i * .2)); ctx.stroke();
    });
  }
}

function drawSuns(STT) {
  const st = NU.settings, M = S.M;
  const sa = sm(.25, .8, M) + (1 - sm(.25, .8, M)) * .35; // i den stängda hjärnan: klustrets mjuka centrum
  for (const A of areas) {
    const p = proj(A.pos[0], A.pos[1], A.pos[2]); if (!p.s) { A.scr = null; continue; }
    const a = A.alpha * st.suns * st.brightness * (S.demo ? STT.light : 1);
    if (a < .01) { A.scr = null; continue; }
    const R = (.05 + .025 * M) * p.s * st.glow * A.st.scale * (S.level >= 3 && S.area === A.id ? 1.15 : 1);
    let extra = 1;
    if (S.demo && STT.maint === A.id) extra = .6 + .4 * Math.sin(S.t * 1.5);
    const RG = Math.min(R * 7, Math.min(W, H) * DPR * .22); ctx.globalAlpha = clamp(.3 * a * sa * extra, 0, 1); ctx.drawImage(sprite('sg' + A.id, A.rgb), p.x - RG, p.y - RG, RG * 2, RG * 2);
    ctx.globalAlpha = clamp(.85 * a * sa * extra, 0, 1); ctx.drawImage(sprite('p' + A.id, A.rgb, true), p.x - R * 2.2, p.y - R * 2.2, R * 4.4, R * 4.4);
    ctx.globalAlpha = clamp(.8 * a * sm(.3, .8, M), 0, 1); ctx.drawImage(sprite('white', [255, 255, 255], true), p.x - R * .55, p.y - R * .55, R * 1.1, R * 1.1);
    A.scr = {x: p.x, y: p.y, r: Math.max(R * 1.6, 14 * DPR), z: p.z};
    if (A.alpha > .3) hits.push({kind: 'area', o: A, x: p.x, y: p.y, r: Math.max(R * 2, (S.M < .5 ? 40 : 18) * DPR), z: p.z});
  }
  ctx.globalAlpha = 1;
}

const bodies = [];
function drawBodies(STT) {
  const st = NU.settings, M = S.M, lvl = S.level;
  bodies.length = 0;
  for (const p of planets) { if (p.alpha < .015 || p.born < .02) { p.scr = null; continue; } const q = proj(p.pos[0], p.pos[1], p.pos[2]); if (!q.s) { p.scr = null; continue; } bodies.push({p, x: q.x, y: q.y, s: q.s, z: q.z, moon: false}); }
  for (const m of moons) { if (m.alpha < .02) { m.scr = null; continue; } const q = proj(m.pos[0], m.pos[1], m.pos[2]); if (!q.s) continue; bodies.push({p: m, x: q.x, y: q.y, s: q.s, z: q.z, moon: true}); }
  bodies.sort((a, b) => b.z - a.z);
  const bodyA = sm(.5, .85, M) * (1 - S.B * .3) + S.B * .3;
  const now = performance.now() / 1000;
  for (const b of bodies) {
    const p = b.p;
    if (b.moon) {
      const A = p.parent.A, r = Math.max(1.5 * DPR, p.size * b.s * st.planetSize);
      ctx.globalAlpha = clamp(p.alpha, 0, 1);
      ctx.drawImage(planetSprite('m' + A.id, mix(A.rgb, [255, 255, 255], .35)), b.x - r, b.y - r, r * 2, r * 2);
      const sc = S.statusRgb[p.m.status]; ctx.strokeStyle = rgba(sc, p.alpha * .8); ctx.lineWidth = .8 * DPR; ctx.setLineDash(p.m.status === 'kommer' ? [2 * DPR, 2 * DPR] : []);
      ctx.beginPath(); ctx.arc(b.x, b.y, r + 2.5 * DPR, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      p.scr = {x: b.x, y: b.y, r: r + 4 * DPR};
      hits.push({kind: 'moon', o: p, x: b.x, y: b.y, r: Math.max(r + 5 * DPR, 9 * DPR), z: b.z});
      continue;
    }
    const A = p.A, c = p.c, a = clamp(p.alpha, 0, 1) * st.brightness * (S.demo ? STT.light : 1);
    const r = Math.max(1.6 * DPR, p.size * b.s * st.planetSize * (.55 + .45 * p.born)) * (lvl === 4 && S.comp === c.id ? 1.15 : 1);
    // i den stängda hjärnan: ljusnod, i universumet: planet
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(a * (.45 - bodyA * .15), 0, 1); const gr = r * (.75 + bodyA * .5) * st.glow; ctx.drawImage(sprite('p' + A.id, A.rgb, true), b.x - gr * 2, b.y - gr * 2, gr * 4, gr * 4);
    if (bodyA < .6) { const d = Math.max(1.1 * DPR, r * .32); ctx.globalAlpha = clamp(a * (1 - bodyA * 1.6), 0, 1); ctx.fillStyle = rgba(mix(A.rgb, [255, 255, 255], .55), 1); ctx.beginPath(); ctx.arc(b.x, b.y, d, 0, TAU); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
    if (bodyA > .02) { ctx.globalAlpha = clamp(a * bodyA, 0, 1); ctx.drawImage(planetSprite(A.id, A.rgb), b.x - r, b.y - r, r * 2, r * 2); }
    // statusring (separat från områdets färg): heldragen = installerat, streckad = kommer, prickad = förslag
    const ringA = a * bodyA;
    if (ringA > .03 && r > 2 * DPR) {
      const sc = S.statusRgb[c.status], rr = r + 3.2 * DPR;
      ctx.lineWidth = 1.05 * DPR; ctx.strokeStyle = rgba(sc, ringA * .9);
      ctx.setLineDash(c.status === 'kommer' ? [3 * DPR, 2.5 * DPR] : c.status === 'forslag' ? [1 * DPR, 2.5 * DPR] : []);
      ctx.beginPath(); ctx.arc(b.x, b.y, rr, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (c.hasConflict) { // röd yttre ring (planetens färg ändras inte) och en liten markering
        ctx.strokeStyle = rgba(S.statusRgb.krock, ringA * .85); ctx.lineWidth = .9 * DPR; ctx.beginPath(); ctx.arc(b.x, b.y, rr + 3 * DPR, -Math.PI * .85, -Math.PI * .15); ctx.stroke();
      }
      if (c.hasSolution) { ctx.strokeStyle = rgba(S.statusRgb.losning, ringA * .85); ctx.lineWidth = .9 * DPR; ctx.beginPath(); ctx.arc(b.x, b.y, rr + 3 * DPR, Math.PI * .15, Math.PI * .85); ctx.stroke(); }
      if (S.time != null && c.appearAt && c.appearAt > (NU.todayT || Date.now())) { ctx.strokeStyle = rgba(S.statusRgb.kommer, ringA * .5); ctx.setLineDash([1 * DPR, 3 * DPR]); ctx.beginPath(); ctx.arc(b.x, b.y, rr + 6 * DPR, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    }
    // driftstatus (neural/lage.js): litet märke uppe till höger, bara på delar som kollas. Fylld = igång, kryss = avstängd,
    // tom = okänd, så att läget syns även utan färg. Inte när tidslinjen visar en annan dag.
    const lv = NU.live.data[c.id];
    if (lv && ringA > .03 && S.time == null) {
      const mr = Math.max(3 * DPR, Math.min(5.5 * DPR, r * .3)), mx = b.x + (r + 3.2 * DPR) * .72, my = b.y - (r + 3.2 * DPR) * .72;
      ctx.globalAlpha = clamp(ringA, 0, 1); ctx.fillStyle = '#02060D'; ctx.beginPath(); ctx.arc(mx, my, mr + 1.5 * DPR, 0, TAU); ctx.fill();
      ctx.fillStyle = ctx.strokeStyle = NU.live.colors[lv.state]; ctx.lineWidth = 1.3 * DPR;
      ctx.beginPath(); ctx.arc(mx, my, lv.state === 'online' ? mr : mr - .6 * DPR, 0, TAU);
      if (lv.state === 'online') ctx.fill(); else ctx.stroke();
      if (lv.state === 'offline') { const q = mr * .4; ctx.beginPath(); ctx.moveTo(mx - q, my - q); ctx.lineTo(mx + q, my + q); ctx.moveTo(mx + q, my - q); ctx.lineTo(mx - q, my + q); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    // demonstrationstillstånd: bara berörda komponenter markeras
    if (S.demo && S.hitSet && S.hitSet.has(c.id)) {
      const col = STT.hit === 'lost' ? S.statusRgb.losning : STT.hit === 'fel' ? S.statusRgb.krock : S.cream;
      const ph = (now * .8) % 1; ctx.strokeStyle = rgba(col, (1 - ph) * .8 * a); ctx.lineWidth = 1.2 * DPR; ctx.beginPath(); ctx.arc(b.x, b.y, r + 4 * DPR + ph * 16 * DPR, 0, TAU); ctx.stroke();
    }
    if (S.demo && STT.scan) { const sweep = Math.sin(now * .9) * 4, d = Math.abs(p.pos[0] - sweep); if (d < .35) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - d / .35) * .6 * a; const g2 = r * 3; ctx.drawImage(sprite('white', [255, 255, 255], true), b.x - g2, b.y - g2, g2 * 2, g2 * 2); ctx.globalCompositeOperation = 'source-over'; } }
    p.scr = {x: b.x, y: b.y, r};
    if (p.alpha > .25) hits.push({kind: 'comp', o: p, x: b.x, y: b.y, r: Math.max(r + 4 * DPR, 10 * DPR), z: b.z});
  }
  ctx.globalAlpha = 1;
}

// etiketter: diskreta, med enkel krockkontroll
const STATUS_SYM = {kommer: '◌ ', forslag: '✦ ', installerat: ''};
function drawLabels() {
  const st = NU.settings, M = S.M, lvl = S.level, la = S.labelsAlpha = sm(.86, 1, M) * (1 - S.B * .2) + S.B * .8;
  const boxes = [];
  const fs = Math.round(11.5 * DPR * st.labels), fsBig = Math.round(13 * DPR * st.labels);
  const free = (x, y, w, h) => { for (const b of boxes) if (x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]) return false; boxes.push([x, y, w, h]); return true; };
  ctx.textBaseline = 'middle';
  const txt = (s, x, y, col, a, size, weight, center) => {
    ctx.font = `${weight || 500} ${size}px -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif`;
    const w = ctx.measureText(s).width, x0 = center ? x - w / 2 : x;
    if (!free(x0 - 3, y - size * .7, w + 6, size * 1.4)) return;
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.fillStyle = 'rgba(2,6,13,.55)'; ctx.fillText(s, x0 + .8 * DPR, y + .8 * DPR);
    ctx.fillStyle = col; ctx.fillText(s, x0, y);
  };
  // vald och hovrad först (vinner krockar)
  const sel = S.comp && model.byId[S.comp] && model.byId[S.comp]._p;
  const hov = S.hover && S.hover.kind === 'comp' ? S.hover.o : null;
  for (const p of [sel, hov]) if (p && p.scr && p.alpha > .1) { const c = p.c; txt((STATUS_SYM[c.status] || '') + c.name + (c.hasConflict ? '  !' : ''), p.scr.x + p.scr.r + 8 * DPR, p.scr.y, '#E6F3FA', 1, fsBig, 600); }
  if (S.hover && S.hover.kind === 'moon') { const m = S.hover.o; if (m.scr) txt(m.m.name, m.scr.x + m.scr.r + 6 * DPR, m.scr.y, '#C4E4F2', 1, fs, 500); }
  // solarnas namn
  if (la > .02 && lvl <= 3 && S.B <= .5) for (const A of areas) { if (!A.scr || A.alpha < .25) continue; if (lvl === 3 && A.id === S.area) continue; const n = A.a.comps.filter(c => c._p && c._p.ga > 0).length; txt(A.a.name + (M > .9 ? '  ' + n : ''), A.scr.x, A.scr.y + A.scr.r + 14 * DPR, rgba(mix(A.rgb, [196, 228, 242], .45), 1), la * A.alpha * .95, fs, 600, true); }
  // planeternas namn i valt system
  if (lvl >= 3 && S.area) {
    const ps = planets.filter(p => p.A.id === S.area && p.scr && p.alpha > .3 && p !== sel).sort((a, b) => b.c.degree - a.c.degree);
    for (const p of ps) txt((STATUS_SYM[p.c.status] || '') + p.c.name + (p.c.hasConflict ? '  !' : ''), p.scr.x + p.scr.r + 7 * DPR, p.scr.y, rgba(mix(p.A.rgb, [196, 228, 242], .6), 1), .9 * p.alpha, fs, 500);
    if (lvl === 4 && sel) for (const m of sel.moons) if (m.scr && m.alpha > .3) txt((m.m.status === 'kommer' ? '◌ ' : '') + m.m.name, m.scr.x + m.scr.r + 5 * DPR, m.scr.y, '#9FB7C6', .85 * m.alpha, Math.round(fs * .9), 400);
    if (lvl === 4 && S.highlight) for (const p of planets) if (p !== sel && p.scr && S.highlight.has(p.c.id) && p.A.id !== S.area) txt(p.c.name, p.scr.x + p.scr.r + 6 * DPR, p.scr.y, rgba(mix(p.A.rgb, [196, 228, 242], .5), 1), .85, fs, 500);
  }
  // alternativa lägen: områdesnamn
  if (S.B > .5) for (const A of areas) { if (!A.scr || A.alpha < .25) continue; txt(A.a.name, A.scr.x, A.scr.y - A.scr.r - 10 * DPR, rgba(mix(A.rgb, [196, 228, 242], .45), 1), S.B * A.alpha, fs, 600, true); }
  ctx.globalAlpha = 1;
}

// ======================================================================================================
// Träffar (klick och hovring)
// ======================================================================================================
S.pick = function (x, y) {
  x *= DPR; y *= DPR;
  let best = null, bd = 1e9;
  // i universumet vinner solarna (tryck på en sol = resa in), inne i ett system vinner planeterna
  const pri = S.level <= 2 && !S.altMode ? {comp: 40 * DPR, moon: 99 * DPR, area: -20 * DPR} : {comp: 0, moon: -4 * DPR, area: 6 * DPR};
  for (const h of hits) { const d = Math.hypot(h.x - x, h.y - y); if (d > h.r) continue; const score = d + (pri[h.kind] || 0) + (S.M < .5 && h.kind !== 'area' ? 30 * DPR : 0); if (score < bd) { bd = score; best = h; } }
  return best;
};
S.areaAt = function (x, y) { // i den stängda hjärnan: närmaste kluster
  x *= DPR; y *= DPR; let best = null, bd = 1e9;
  for (const A of areas) if (A.scr) { const d = Math.hypot(A.scr.x - x, A.scr.y - y); if (d < bd) { bd = d; best = A; } }
  return best;
};
S.cam = cam; S.goal = goal;
S.planetOf = id => model.byId[id] && model.byId[id]._p;
S.areas = () => areas;
S.fps = () => Math.round(1000 / frameMs);
S.setTrack = o => { track = o; };
S.followPath = function (fromId, toId) { // kameran följer en koppling mellan två system
  const a = S.planetOf(fromId), b = S.planetOf(toId); if (!a || !b) return;
  const e = rels.find(r => (r.a.id === fromId && r.b.id === toId) || (r.b.id === fromId && r.a.id === toId));
  const h = e ? e.h : 0, o = [0, 0, 0], t0 = performance.now(), dur = REDUCE ? 1 : 3200;
  const obj = {pos: [0, 0, 0]}; track = obj; const d0 = goal.dist; goal.dist = Math.max(goal.dist, 2.2);
  const step = () => { const tt = clamp((performance.now() - t0) / dur, 0, 1), e2 = ease(tt); curvePt(a.pos, b.pos, h, e2, o); obj.pos[0] = o[0]; obj.pos[1] = o[1]; obj.pos[2] = o[2]; goal.dist = lerp(2.2, d0, Math.abs(tt - .5) * 2) ; if (tt < 1 && track === obj) requestAnimationFrame(step); else if (track === obj) { S.onFollowDone && S.onFollowDone(toId); } };
  requestAnimationFrame(step);
};
})();
