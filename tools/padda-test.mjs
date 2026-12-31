// Test av android/padda.js: ett dygn på en låtsasklocka, utan nät och utan platta. Kollar att skärmen inte tänds av sig
// själv och att sidan bara laddas om när Paddans egen kod ändrats. Appens regler (MainActivity.java: rorelse, awake, dim,
// natt) är efterbildade här; GitHub svarar med commits ur scenariot.
// Kör: node tools/padda-test.mjs [annan padda.js]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

process.env.TZ = 'Europe/Stockholm';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = fs.readFileSync(process.argv[2] || path.join(ROOT, 'android/padda.js'), 'utf8');
const START = Date.parse('2026-12-28T00:00:00+01:00'), H = 3600000;
const sha = (n) => String(n).padStart(40, 'a');

/** commits: [{h: timme, files}]; laddarFel: laddaren får aldrig tag i nya versioner; andra: {h, f(store)}. */
function dygn({commits = [], laddarFel = false, andra, micDor, gammalApp} = {}) {
  let now = START, q = [], id = 0, gen = 0, visad = 0;
  const wakes = [], reloads = [], anrop = [], store = {}, hejStart = [];
  let hej = 'av';   // Hej ORTI i appen: lyssnar, av (mikrofonen tappad eller natt)
  const tid = () => new Date(now).toLocaleTimeString('sv-SE');
  const sched = (f, d, rep, g) => { q.push({f, t: now + d, rep, id: ++id, g}); return id; };
  const head = () => commits.filter((c) => START + c.h * H <= now).length;   // commit nr 0 = den som körs från början

  const J = {want: false, natt: false, dimmed: false, timer: 0, min: 5};
  const dim = () => { if (J.want || J.natt) J.dimmed = true; };
  const awake = (fel) => {
    if (!J.want && !J.natt) return;
    if (J.dimmed && fel) wakes.push(tid());
    J.dimmed = false;
    q = q.filter((x) => x.id !== J.timer);
    J.timer = sched(dim, J.natt ? 60000 : J.min * 60000, 0, 'app');
  };
  const app = {
    keepScreenOn() {}, rorelseKamera() {},
    rorelse(on, min, url) { anrop.push(url); J.want = on; J.min = min; if (J.natt) return 'natt'; if (!on) return 'off'; awake(true); return 'ok'; },
    natt(on) { if (J.natt === on) return; hej = on ? 'av' : 'lyssnar'; J.natt = on; J.dimmed = on; if (!on) awake(false); }
  };

  if (gammalApp) delete app.natt;
  let nattlyssnar = 0;

  function load() {
    const g = ++gen, L = {};
    let script, open = false, vila = false;
    class D extends Date { constructor(...a) { if (a.length) super(...a); else super(now); } static now() { return now; } }
    class X {
      open(m, u) { this.u = u; }
      setRequestHeader() {}
      send() {
        this.status = 200;
        const c = /compare\/(\w+)\.\.\.(\w+)/.exec(this.u);
        if (c) {
          const nr = (s) => +s.replace(/^a+/, '');
          const from = c[1].length === 40 ? nr(c[1]) : visad;
          this.responseText = JSON.stringify({files: commits.slice(from, nr(c[2])).flatMap((k) => k.files).map((filename) => ({filename}))});
        } else this.responseText = sha(head());
        this.onload();
      }
    }
    const el = () => ({style: {}, appendChild() {}, setAttribute() {}});
    const w = {
      CONFIG: {}, FMTVAndroid: app, FMTV_LOADER: {commit: 'v' + visad},
      HemStyr: {open(o) { open = true; if (o && o.vila) vila = true; }, isOpen: () => open, vila: () => vila, close() { open = false; }},
      HejOrti: {state: () => hej, stop() { hej = 'av'; }, start() { hejStart.push(now); hej = J.natt ? 'fel' : 'lyssnar'; return 'ok'; }},
      Prefs: {hass: (k) => store['hass.' + k] || '', set: (k, v) => { store[k] = v; }},
      XMLHttpRequest: X, Date: D,
      document: {hidden: false, addEventListener: (e, f) => (L[e] = L[e] || []).push(f), createElement: el, createTextNode: el,
        head: el(), body: {appendChild: (s) => { script = s; }}, querySelector: () => null},
      localStorage: {getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; }}, sessionStorage: {setItem() {}},
      location: {reload() {
        reloads.push(tid());
        q = q.filter((x) => x.g !== g);
        sched(() => { if (!laddarFel) visad = head(); load(); }, 40000, 0, 'app');
      }},
      setTimeout: (f, d) => sched(f, d, 0, g), setInterval: (f, d) => sched(f, d, d, g)
    };
    // Laddaren ger de sju första tecknen av commiten; här räcker det att de skiljer sig från de andra.
    w.FMTV_LOADER.commit = visad === head() ? sha(visad) : 'v' + visad;
    w.window = w;
    vm.runInNewContext(src, w);
    L.DOMContentLoaded.forEach((f) => f());
    script.onload();
  }
  load();
  if (andra) sched(() => andra.f(store), andra.h * H, 0, 'app');
  for (const h of micDor || []) sched(() => { hej = 'av'; }, h * H, 0, 'app');
  let dov = 0, sen = START;
  while (q.length) {
    q.sort((a, b) => a.t - b.t || a.id - b.id);
    const e = q[0];
    if (e.t > START + 24 * H) break;
    if (hej !== 'lyssnar' && !J.natt) dov = Math.max(dov, e.t - sen); else sen = e.t;
    now = e.t;
    { const h = new Date(now).getHours(); if (gammalApp && hej === 'lyssnar' && h >= 1 && h < 6) nattlyssnar++; }
    if (e.rep) e.t += e.rep; else q.shift();
    e.f();
  }
  return {nattlyssnar, wakes, reloads, anrop, dov: Math.round(dov / 60000), natt: hejStart.filter((t) => { const h = new Date(t).getHours(); return h >= 1 && h < 6; }).length};
}

let fails = 0;
function check(name, ok, extra) { console.log((ok ? '✓ ' : '✗ ') + name + '  ' + extra); if (!ok) fails++; }

const data = ['data/barca.json', 'data/fria-kanaler.json'];
let r = dygn();
check('ingen hemma: skärmen tänds aldrig av sig själv', r.wakes.length === 0, r.wakes.length + ' gånger');
r = dygn({commits: [5, 10, 14, 19].map((h) => ({h, files: data}))});
check('botens data-commits: ingen omladdning', r.reloads.length === 0, r.reloads.length + ' omladdningar');
r = dygn({commits: [{h: 11, files: data}, {h: 12, files: ['android/padda.js']}, {h: 13, files: ['kontor/home.js', 'webb/x.js']}, {h: 15, files: ['tv/hemstyr.js']}]});
check('ny kod för Paddan: en omladdning per gång', r.reloads.length === 2, r.reloads.join(', '));
r = dygn({commits: [{h: 12, files: ['shared/uggla.js']}], laddarFel: true});
check('nya versionen går inte att hämta: högst en gång i timmen', r.reloads.length >= 2 && r.reloads.length <= 12, r.reloads.length + ' omladdningar');
r = dygn({andra: {h: 15, f: (s) => { s['hass.url'] = 'http://ny'; }}});
check('ny Home Assistant-adress når appen', r.anrop.includes('http://ny'), '');
r = dygn({micDor: [9.3, 16.7]});
check('mikrofonen tappas mitt på dagen: Hej ORTI lyssnar igen inom ett par minuter', r.dov <= 2, 'döv som längst ' + r.dov + ' min');
check('på natten startas lyssnandet inte', r.natt === 0, r.natt + ' gånger');
r = dygn({gammalApp: true});
check('äldre app utan nattläget: lyssnar ändå inte på natten', r.nattlyssnar === 0, r.nattlyssnar + ' gånger');
process.exit(fails ? 1 : 0);
