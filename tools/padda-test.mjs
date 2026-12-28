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
function dygn({commits = [], laddarFel = false, andra, prefs, vack} = {}) {
  let now = START, q = [], id = 0, gen = 0, visad = 0;
  const wakes = [], reloads = [], anrop = [], store = prefs ? {'fmtv.prefs': JSON.stringify(prefs)} : {}, prov = [];
  const tid = () => new Date(now).toLocaleTimeString('sv-SE');
  const sched = (f, d, rep, g) => { q.push({f, t: now + d, rep, id: ++id, g}); return id; };
  const head = () => commits.filter((c) => START + c.h * H <= now).length;   // commit nr 0 = den som körs från början

  const J = {want: false, natt: false, dimmed: false, timer: 0, min: 5};
  const ev = (e) => { if (J.w && J.w.Rorelse) J.w.Rorelse._native({ev: e}); };
  const dim = () => { if ((J.want || J.natt) && !J.dimmed) { J.dimmed = true; ev('vila'); } };
  const awake = (fel) => {
    if (!J.want && !J.natt) return;
    if (J.dimmed && fel) wakes.push(tid());
    const var_ = J.dimmed;
    J.dimmed = false;
    if (var_) ev('vaken');
    q = q.filter((x) => x.id !== J.timer);
    J.timer = sched(dim, J.natt ? 60000 : J.min * 60000, 0, 'app');
  };
  const app = {
    keepScreenOn() {}, rorelseKamera(on) { J.kamera = on; },
    rorelse(on, min, url) { anrop.push(url); J.want = on; J.min = min; if (J.natt) return 'natt'; if (!on) { J.dimmed = false; q = q.filter((x) => x.id !== J.timer); return 'off'; } awake(true); return 'ok'; },
    natt(on) { if (J.natt === on) return; J.natt = on; J.dimmed = on; if (!on) awake(false); }
  };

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
    J.w = w;
    vm.runInNewContext(src, w);
    L.DOMContentLoaded.forEach((f) => f());
    script.onload();
  }
  load();
  if (andra) sched(() => andra.f(store), andra.h * H, 0, 'app');
  if (vack) sched(() => awake(false), vack * H, 0, 'app');   // ett tryck eller "Hej ORTI"
  // Var tionde minut: är skärmen svart, tror sidan det, lyssnar Hej ORTI (inte i appens nattläge), är kameran på?
  sched(() => prov.push({h: (now - START) / H, svart: J.dimmed, sida: !!J.w.PaddanSvart, hej: !J.natt, kamera: J.want && J.kamera}), 300000, 600000, 'app');
  while (q.length) {
    q.sort((a, b) => a.t - b.t || a.id - b.id);
    const e = q[0];
    if (e.t > START + 24 * H) break;
    now = e.t;
    if (e.rep) e.t += e.rep; else q.shift();
    e.f();
  }
  return {wakes, reloads, anrop, prov};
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
r = dygn({prefs: {'rorelse.dag': true}, andra: {h: 15, f: (s) => { s['hass.url'] = 'http://ny'; }}});
check('ny Home Assistant-adress når appen', r.anrop.includes('http://ny'), '');
// Yuri 2026-12-28: tänd hela dagen, på natten svart tills ett tryck eller "Hej ORTI" (måndag: natt 00–07 och 23–24).
r = dygn({vack: 3});
const natt = (p) => p.h < 7 || p.h >= 23, fel = (f) => r.prov.filter(f).map((p) => p.h.toFixed(2)).join(' ');
check('dagen: alltid tänd, och bildspelet går', !fel((p) => !natt(p) && (p.svart || p.sida)), fel((p) => !natt(p) && (p.svart || p.sida)));
check('natten: svart, även efter att någon väckt den kl. 3', !fel((p) => natt(p) && (!p.svart || !p.sida)), fel((p) => natt(p) && (!p.svart || !p.sida)));
check('Hej ORTI lyssnar hela dygnet, kameran är av', r.prov.length > 140 && !fel((p) => !p.hej || p.kamera), '');
r = dygn({prefs: {'rorelse.dag': true}});
check("'rorelse.dag' ger tillbaka vakten med kameran på dagen", r.prov.some((p) => p.h > 8 && p.h < 22 && p.svart && p.kamera), '');
process.exit(fails ? 1 : 0);
