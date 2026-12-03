/*
 * O.R.T.I.:s kärna i Kontrollrum v5 (jobbets TV): tillståndet och nivåerna som atomen, ringarna och statuslamporna
 * följer. Ritar ingenting själv; holo4.js läser frame() en gång per bildruta och ritar efter den.
 *
 * Allt kommer från riktiga händelser, ingen tidsstyrd demonstration:
 *   status(s)     orti.js setStatus: redo, lyssnar, tanker, genererar, talar, fel
 *   voiceEnv(e)   orti.js Visual.start: ljudkurvan (0–1 var 20:e ms) för talet som just börjat spelas, ur själva ljudet
 *                 (OrtiVoice.java eller Fish-ljudet via Web Audio); nivån läses här i takt med uppspelningen. Inget eget
 *                 ljud, ingen egen analys: samma kurva som rösten redan har. voice(lv) finns kvar som reserv.
 *   mic.*         mobilens mikrofon (O.R.T.I. Connect → koppla.js → orti.js): på, nivåer var 40:e ms i paket, av
 *   music(lv)     Spotify (spotify.js): musikens nivå 0–1 ur stickans ljudutgång. Kärnan slår med musiken i vila; rösten
 *                 och mikrofonen går före. Kommer inget på 0,5 s räknas det som tyst.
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
  var HIST = 24;                        // aktivitetens historik (var 40:e ms) för ringens krusning och ljudvågen

  var state = 'idle', raw = 'redo', idleTimer = 0, changedAt = 0;
  var w = {idle: 1, listening: 0, thinking: 0, speaking: 0, error: 0};
  var voiceT = 0, voiceS = 0, voiceAt = 0;
  var micQ = [], micS = 0, micCur = 0, micAcc = 0, micHas = false, hist = [], histAcc = 0;
  var musicT = 0, musicS = 0, musicAt = 0;
  var env = null, envT0 = 0, dev = null;   // dev: utvecklingsläget (#karnadev), aldrig i det vanliga gränssnittet
  var phase = 0, spin = 1, pulse = 0.2, act = 0, calmStep = 0, ringPh = 0, arcPh = 0;
  var snap = {state: 'idle', w: w, pulse: 0.2, act: 0, voice: 0, mic: 0, music: 0, micLevels: false, phase: 0, spin: 1, calm: false, hist: hist, ring: 0, arcs: 0};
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
  /** Talet som spelas nu: kurvan och när uppspelningen började. null = talet slut. */
  /** Musikens nivå just nu (spotify.js, ca 30 gånger i sekunden). */
  function music(lv) { musicT = clamp(+lv || 0); musicAt = now(); }
  function voiceEnv(e) { env = e && e.length ? e : null; envT0 = now(); if (!env) voiceT = 0; }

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

    // Utvecklingsläget: tvingat läge med påhittade nivåer, bara för att granska utseendet (#karnadev).
    if (dev) {
      if (dev.state !== state) apply(dev.state);
      var dt2 = t / 1000;
      if (dev.state === 'speaking') { voiceT = clamp(0.3 + 0.36 * Math.abs(Math.sin(dt2 * 3.7) * Math.sin(dt2 * 6.3)) + 0.16 * Math.sin(dt2 * 11)); voiceAt = t; }
      if (dev.state === 'listening') { micQ = [clamp(0.35 + 0.26 * Math.sin(dt2 * 3) + 0.12 * Math.sin(dt2 * 7))]; micHas = true; }
      if (dev.paused) dt = 0;
    } else if (env) {
      // Talet: kurvan läses i takt med uppspelningen (en punkt var 20:e ms)
      var ei = Math.floor((t - envT0) / 20);
      voiceT = ei < env.length ? clamp(env[ei] || 0) : 0;
      voiceAt = t;
    }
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
    if (histAcc >= 0.04) { histAcc = 0; hist.pop(); hist.unshift(state === 'speaking' ? voiceS : state === 'listening' ? micS : 0); }

    for (i = 0; i < STATES.length; i++) w[STATES[i]] = ease(w[STATES[i]], weightTarget(STATES[i]), dt, 0.35);

    // Musiken: snabbt upp på slaget, lugnare ner. Bara i vila (w.idle), så att rösten och mikrofonen tar över mjukt.
    if (t - musicAt > 500) musicT = 0;
    musicS = ease(musicS, musicT, dt, musicT > musicS ? 0.04 : 0.16);
    var mus = c ? 0 : w.idle * musicS;

    // Varvtakten: lugn i vila, jämn och snabbare när den tänker, följer rösten och mikrofonen.
    var spinT = w.idle * 1 + w.listening * (1.25 + 0.9 * micS) + w.thinking * 2.3 + w.speaking * (1.1 + 1.3 * voiceS) + w.error * 0.5;
    spin = ease(spin, spinT, dt, 0.5);
    if (!c) {
      phase += dt * spin * TURN;
      // Ringarna: segmentringen medurs, de fyra inre bågarna moturs; lugnt i vila, en jämn bearbetningsrörelse när den
      // tänker, lite mer med rösten. Samma klocka (dt) och samma vikter som kärnan och elektronerna.
      ringPh += dt * (0.035 + 0.155 * w.thinking + 0.03 * (w.speaking * voiceS + w.listening * micS));
      arcPh -= dt * (0.075 + 0.305 * w.thinking + 0.06 * (w.speaking * voiceS + w.listening * micS));
    }

    // Kärnans puls, i takt med fasen: andas i vila (två andetag per elektronvarv), samlade pulser när den tänker.
    var breath = 0.5 + 0.5 * Math.sin(phase * 4), gather = 0.5 + 0.5 * Math.sin(phase * 6);
    var p = w.idle * ((0.18 + 0.12 * breath) * (1 - musicS) + musicS * (0.2 + 0.8 * musicT)) + w.listening * (0.24 + 0.7 * micS)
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

    snap.state = state; snap.pulse = clamp(pulse); snap.act = clamp(act); snap.voice = voiceS; snap.mic = micS; snap.music = mus;
    snap.micLevels = micHas; snap.phase = phase; snap.spin = spin; snap.calm = c; snap.ring = ringPh; snap.arcs = arcPh;
    return snap;
  }

  // Utvecklingsläget (bara med #karnadev i adressen, aldrig i det vanliga gränssnittet): knappar som tvingar ett läge
  // med påhittade nivåer, som i förhandsvisningen, för att granska utseendet. "Riktiga" går tillbaka till händelserna.
  function devPanel() {
    if (!/karnadev/.test(String(location.hash) + String(location.search))) return;
    var box = document.createElement('div'), cur = {state: '', paused: false};
    box.id = 'karnadev';
    box.setAttribute('style', 'position:fixed;left:12px;bottom:12px;z-index:99999;padding:8px;background:#07121B;border:1px solid #53616A;'
      + 'font:13px Inter,Arial,sans-serif;color:#C4E4F2');
    var lab = document.createElement('div');
    lab.textContent = 'UTVECKLINGSLÄGE – simulerad aktivitet';
    lab.setAttribute('style', 'margin-bottom:6px;color:#D9A441;letter-spacing:1px');
    box.appendChild(lab);
    var modes = [['', 'Riktiga'], ['idle', 'Vila'], ['listening', 'Lyssnar'], ['thinking', 'Tänker'], ['speaking', 'Talar'], ['pause', 'Pausa']];
    for (var i = 0; i < modes.length; i++) (function (m) {
      var b = document.createElement('button');
      b.textContent = m[1];
      b.setAttribute('data-k', m[0] || 'real');
      b.setAttribute('style', 'margin-right:4px;padding:5px 10px;background:#101B23;color:#CDD8DD;border:1px solid #40525C;font:inherit');
      b.onclick = function () {
        if (m[0] === 'pause') cur.paused = !cur.paused; else cur.state = m[0];
        if (!cur.state) { cur.paused = false; OrtiKarnaApi.dev(null); } else OrtiKarnaApi.dev(cur);
      };
      box.appendChild(b);
    })(modes[i]);
    document.body.appendChild(box);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', devPanel); else setTimeout(devPanel, 0);

  var OrtiKarnaApi = {
    status: status,
    voice: voice,
    voiceEnv: voiceEnv,
    music: music,
    /** Utvecklingsläget: {state: 'idle'|'listening'|'thinking'|'speaking', paused} eller null (tillbaka till de riktiga
     *  händelserna). Bara från utvecklingspanelen (#karnadev). */
    dev: function (o) { dev = o && STATES.indexOf(o.state) >= 0 ? {state: o.state, paused: !!o.paused} : null; if (!dev) { micQ = []; micHas = false; status(raw); } },
    isDev: function () { return !!dev; },
    mic: mic,
    frame: frame,
    calm: calm,
    state: function () { return state; },
    /** För tester: läget, vikterna och nivåerna. */
    debug: function () {
      return {state: state, raw: raw, since: changedAt, w: {idle: +w.idle.toFixed(2), listening: +w.listening.toFixed(2), thinking: +w.thinking.toFixed(2),
        speaking: +w.speaking.toFixed(2), error: +w.error.toFixed(2)}, pulse: +pulse.toFixed(3), act: +act.toFixed(3), voice: +voiceS.toFixed(3),
        mic: +micS.toFixed(3), music: +musicS.toFixed(3), micQueue: micQ.length, spin: +spin.toFixed(2), calm: calm(), dev: !!dev, wave: +Math.max.apply(null, hist).toFixed(3)};
    }
  };
  return OrtiKarnaApi;
})();
