/*
 * O.R.T.I.:s kärna i Kontrollrum v5 (jobbets TV): tillståndet och nivåerna som atomen, ringarna och statuslamporna
 * följer. Ritar ingenting själv; holo4.js läser frame() en gång per bildruta och ritar efter den.
 *
 * Allt kommer från riktiga händelser, ingen tidsstyrd demonstration:
 *   status(s)     orti.js setStatus: redo, lyssnar, tanker, genererar, talar, fel
 *   voice(lv)     orti.js Visual: ljudnivån 0–1 ur talet som spelas (OrtiVoice.java eller Fish-ljudet), var 30:e ms
 *   mic.*         mobilens mikrofon (O.R.T.I. Connect → koppla.js → orti.js): på, nivåer var 40:e ms i paket, av
 *
 * Lägena: idle (vila), listening (mikrofonen är på), thinking (Claude bearbetar, Fish skapar ljudet), speaking (talet
 * spelas), error. Lägena tonas in och ut (vikter i w), så att inget hoppar. Vila kommer 0,25 s efter de andra, så att
 * korta mellanlägen (svaret kommit, talet inte börjat) inte blinkar till.
 *
 * En gemensam fas driver elektronerna, filamenten, ringarnas segment och kärnans puls, så att allt rör sig ihop.
 * Minskad rörelse (prefers-reduced-motion, Androids "Ta bort animationer", eller Hemskärm → O.R.T.I. minskad rörelse): ingen rotation, inga vågor, bara lugna steg
 * i ljuset högst fyra gånger i sekunden. ES5.
 */
var OrtiKarna = (function () {
  'use strict';

  var MAP = {redo: 'idle', av: 'idle', lyssnar: 'listening', tanker: 'thinking', genererar: 'thinking', talar: 'speaking', fel: 'error'};
  var STATES = ['idle', 'listening', 'thinking', 'speaking', 'error'];
  var TURN = Math.PI * 2 / 26;          // vilans varv: 26 s (som elektronerna hade förut)
  var SAMPLE = 40;                      // mikrofonens nivåer: en var 40:e ms (mobilen)
  var HIST = 32;                        // mikrofonens historik för ringens krusning

  var state = 'idle', raw = 'redo', idleTimer = 0, changedAt = 0;
  var w = {idle: 1, listening: 0, thinking: 0, speaking: 0, error: 0};
  var voiceT = 0, voiceS = 0, voiceAt = 0;
  var micQ = [], micS = 0, micCur = 0, micAcc = 0, micHas = false, hist = [], histAcc = 0;
  var phase = 0, spin = 1, pulse = 0.2, act = 0, calmStep = 0;
  var snap = {state: 'idle', w: w, pulse: 0.2, act: 0, voice: 0, mic: 0, micLevels: false, phase: 0, spin: 1, calm: false, hist: hist};
  for (var hi = 0; hi < HIST; hi++) hist.push(0);

  var mq = null;
  try { mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) {}
  function calm() { return !!(mq && mq.matches) || (typeof Prefs !== 'undefined' && Prefs.orti && Prefs.orti('calm', false) === true); }

  function now() { return Date.now(); }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  /** Mjuk övergång oberoende av bildfrekvensen: tau = tidskonstanten i sekunder. */
  function ease(cur, target, dt, tau) { return cur + (target - cur) * (1 - Math.exp(-dt / tau)); }

  function apply(s) {
    clearTimeout(idleTimer); idleTimer = 0;
    if (s === state) return;
    state = s;
    changedAt = now();
    if (s !== 'listening') { micQ = []; micHas = false; }
  }

  /** orti.js setStatus. Vilan väntar en kort stund: kommer ett annat läge under tiden blir det aldrig vila. */
  function status(s) {
    raw = s;
    var t = MAP[s] || 'idle';
    if (t === 'idle' && state !== 'idle') {
      if (!idleTimer) idleTimer = setTimeout(function () { idleTimer = 0; if ((MAP[raw] || 'idle') === 'idle') apply('idle'); }, 250);
      return;
    }
    apply(t);
  }

  /** Talets ljudnivå just nu (orti.js Visual). Kommer inget på 0,4 s räknas det som tyst. */
  function voice(lv) { voiceT = clamp(+lv || 0); voiceAt = now(); }

  /** Mikrofonen (mobilen): nivåerna kommer i paket om 15 värden 0–99 med en halv sekunds fördröjning; de spelas upp i
   *  samma takt som de mättes, med en liten buffert. Ligger bufferten mer än en sekund efter kastas det äldsta. */
  var mic = {
    on: function () { micQ = []; micHas = false; micCur = 0; },
    levels: function (arr) {
      if (!arr || !arr.length) return;
      for (var i = 0; i < arr.length && i < 64; i++) micQ.push(clamp((+arr[i] || 0) / 99));
      if (micQ.length > 25) micQ = micQ.slice(micQ.length - 10);
      micHas = true;
    },
    off: function () { micQ = []; micHas = false; }
  };

  function weightTarget(s) { return s === state ? 1 : 0; }

  /** En bildruta: dt i sekunder. Ger samma objekt varje gång (inget skräp för gamla TV-stickor). */
  function frame(dt) {
    dt = Math.max(0, Math.min(0.25, dt || 0));
    var c = calm(), t = now(), i;

    // Talet: snabbt upp, lugnare ner, så att pauser i talet blir lugnare rörelse.
    if (t - voiceAt > 400) voiceT = 0;
    voiceS = ease(voiceS, state === 'speaking' ? voiceT : 0, dt, voiceT > voiceS ? 0.06 : 0.22);

    // Mikrofonen: ett värde var 40:e ms ur bufferten.
    if (state === 'listening' && micQ.length) {
      micAcc += dt * 1000;
      while (micAcc >= SAMPLE && micQ.length) { micCur = micQ.shift(); micAcc -= SAMPLE; }
    } else { micAcc = 0; if (!micQ.length) micCur = 0; }
    micS = ease(micS, state === 'listening' ? micCur : 0, dt, micCur > micS ? 0.08 : 0.3);
    histAcc += dt;
    if (histAcc >= 0.08) { histAcc = 0; hist.pop(); hist.unshift(micS); }

    for (i = 0; i < STATES.length; i++) w[STATES[i]] = ease(w[STATES[i]], weightTarget(STATES[i]), dt, 0.35);

    // Varvtakten: lugn i vila, jämn och snabbare när den tänker, följer rösten och mikrofonen.
    var spinT = w.idle * 1 + w.listening * (1.25 + 0.9 * micS) + w.thinking * 2.3 + w.speaking * (1.1 + 1.3 * voiceS) + w.error * 0.5;
    spin = ease(spin, spinT, dt, 0.5);
    if (!c) phase += dt * spin * TURN;

    // Kärnans puls, i takt med fasen: andas i vila (två andetag per elektronvarv), samlade pulser när den tänker.
    var breath = 0.5 + 0.5 * Math.sin(phase * 4), gather = 0.5 + 0.5 * Math.sin(phase * 6);
    var p = w.idle * (0.18 + 0.12 * breath) + w.listening * (0.24 + 0.7 * micS)
      + w.thinking * (0.32 + 0.38 * gather * gather * gather) + w.speaking * (0.26 + 0.74 * voiceS) + w.error * 0.12;
    var a = w.listening * micS + w.thinking * 0.45 + w.speaking * voiceS;
    if (c) {   // minskad rörelse: lugna steg, högst fyra gånger i sekunden, ingen andning
      calmStep += dt;
      if (calmStep >= 0.25) {
        calmStep = 0;
        p = w.idle * 0.24 + w.listening * (0.3 + 0.4 * micS) + w.thinking * 0.5 + w.speaking * (0.3 + 0.4 * voiceS) + w.error * 0.12;
        pulse = Math.round(p * 8) / 8; act = Math.round(a * 4) / 4;
      }
    } else { pulse = p; act = a; }

    snap.state = state; snap.pulse = clamp(pulse); snap.act = clamp(act); snap.voice = voiceS; snap.mic = micS;
    snap.micLevels = micHas; snap.phase = phase; snap.spin = spin; snap.calm = c;
    return snap;
  }

  return {
    status: status,
    voice: voice,
    mic: mic,
    frame: frame,
    calm: calm,
    state: function () { return state; },
    /** För tester: läget, vikterna och nivåerna. */
    debug: function () {
      return {state: state, raw: raw, since: changedAt, w: {idle: +w.idle.toFixed(2), listening: +w.listening.toFixed(2), thinking: +w.thinking.toFixed(2),
        speaking: +w.speaking.toFixed(2), error: +w.error.toFixed(2)}, pulse: +pulse.toFixed(3), act: +act.toFixed(3), voice: +voiceS.toFixed(3),
        mic: +micS.toFixed(3), micQueue: micQ.length, spin: +spin.toFixed(2), calm: calm()};
    }
  };
})();
