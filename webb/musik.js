/*
 * My TV på webben: Spotify-animationen (WebMusik). På stickan rör sig ringen runt klockan, rutans staplar och
 * skärmsläckarna med musiken, eftersom Android läser ljudet som går ut (FMTVAndroid.musicMeter/musicLevels). En
 * webbläsare kan inte läsa Spotifys ljud, och Spotify ger inte nya appar takt eller tempo (Audio Analysis och Audio
 * Features stängdes 2024-11-27). Yuris val 2026-12-03, "Båda":
 *  - Mikrofonen: riktig takt från ljudet i rummet. Startas bara när han tryckt på knappen (webbläsaren frågar om lov)
 *    och bara medan Spotify spelar och My TV syns. Inget spelas in, sparas eller skickas; bara nivåerna räknas här.
 *  - Lugn: hör mikrofonen inget (hörlurar, tyst rum) eller är den av, rör sig ringen lugnt så länge musik spelas.
 *    Den följer inte låten och säger inte att den gör det.
 * Samma form som stickans musicLevels(): {age, l (0–1), b (24 band 0–1), src: 'mic' | 'lugn'}.
 * Används av TV-vyns Jobbet (tv-web.js lägger musicMeter/musicLevels på FMTVAndroid) och mobilvyns Jobbet (kärnan och
 * Spotify-kortet). Inställningen: webb.musik = {anim: true/false, mic: true/false}.
 */
window.WebMusik = (function () {
  'use strict';
  var KEY = 'webb.musik', BANDS = 24, QUIET = 4000;
  var stream = null, ctx = null, an = null, data = null, micState = '', micAt = 0, lastAsk = 0, starting = null;
  var listeners = [];

  function read() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function write(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
  function opt() { var o = read(); return {anim: o.anim !== false, mic: !!o.mic}; }
  function set(k, v) { var o = opt(); o[k] = v; write(o); emit(); }
  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }

  function playing() {
    var W = window.WebSpotify;
    try { return !!(W && W.connected() && W.state().playing); } catch (e) { return false; }
  }

  // MARK: - Mikrofonen

  function startMic() {
    if (stream) return Promise.resolve(true);
    if (starting) return starting;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { micState = 'saknas'; emit(); return Promise.resolve(false); }
    starting = navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false}})
      .then(function (s) {
        stream = s;
        var AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
        var src = ctx.createMediaStreamSource(s);
        an = ctx.createAnalyser();
        an.fftSize = 2048;
        an.smoothingTimeConstant = 0.55;
        src.connect(an);   // inte vidare till högtalarna
        data = new Uint8Array(an.frequencyBinCount);
        if (ctx.state === 'suspended') ctx.resume().catch(function () {});
        micState = 'på';
        micAt = Date.now();
        starting = null;
        emit();
        return true;
      }, function (e) {
        starting = null;
        micState = e && e.name === 'NotAllowedError' ? 'nekad' : 'saknas';
        if (micState === 'nekad') set('mic', false);
        emit();
        return false;
      });
    return starting;
  }
  function stopMic() {
    if (stream) stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} });
    if (ctx) try { ctx.close(); } catch (e) {}
    stream = null; ctx = null; an = null; data = null;
    try { if (navigator.audioSession && !(window.HejOrti && HejOrti.on())) navigator.audioSession.type = 'ambient'; } catch (e) {}
    if (micState === 'på') micState = '';
  }
  /** Startar mikrofonen utan att fråga, men bara om webbläsaren redan har gett lov. */
  function resumeIfAllowed() {
    if (stream || starting || Date.now() - lastAsk < 5000) return;
    lastAsk = Date.now();
    if (!navigator.permissions || !navigator.permissions.query) return;
    navigator.permissions.query({name: 'microphone'}).then(function (p) { if (p.state === 'granted' && want()) startMic(); }, function () {});
  }
  function want() { var o = opt(); return o.anim && o.mic && playing() && !document.hidden; }

  // Mikrofonen är bara på medan den behövs: av när musiken tystnar, sidan göms eller ingen frågat på 3 sekunder.
  var lastUse = 0;
  setInterval(function () { if (stream && (!want() || Date.now() - lastUse > 3000)) { stopMic(); emit(); } }, 1000);
  document.addEventListener('visibilitychange', function () { if (document.hidden && stream) { stopMic(); emit(); } });

  // 24 band, logaritmiskt 40 Hz–12 kHz, som stickans Visualizer.
  var edges = null;
  function bandsFromMic() {
    an.getByteFrequencyData(data);
    var rate = ctx.sampleRate, n = data.length, hz = rate / 2 / n;
    if (!edges) {
      edges = [];
      for (var i = 0; i <= BANDS; i++) edges.push(Math.max(1, Math.round(40 * Math.pow(12000 / 40, i / BANDS) / hz)));
    }
    var b = [], bass = 0, all = 0;
    for (var j = 0; j < BANDS; j++) {
      var a = edges[j], z = Math.max(a + 1, edges[j + 1]), s = 0;
      for (var x = a; x < z && x < n; x++) s += data[x];
      var v = s / Math.max(1, Math.min(z, n) - a) / 255;
      v = Math.max(0, Math.min(1, (v - 0.12) * 1.7));
      b.push(v);
      if (j < 6) bass += v;
      all += v;
    }
    return {b: b, l: Math.min(1, bass / 6 * 1.2), heard: all / BANDS};
  }

  // MARK: - Lugn: rörelse utan takt

  function calm(t) {
    var s = t / 1000, b = [];
    for (var i = 0; i < BANDS; i++) {
      var w = 0.5 + 0.5 * Math.sin(s * 0.9 + i * 0.55) * Math.sin(s * 0.37 + i * 0.21);
      b.push(Math.max(0, (0.32 - i * 0.008) * (0.45 + 0.55 * w)));
    }
    return {b: b, l: 0.12 + 0.07 * (0.5 + 0.5 * Math.sin(s * Math.PI * 2 / 3.2))};
  }

  /** Nivåerna just nu, eller null när inget ska röra sig (av, inget spelas). */
  function levels() {
    var o = opt();
    if (!o.anim || !playing()) return null;
    lastUse = Date.now();
    if (o.mic && !stream) resumeIfAllowed();
    if (stream && an) {
      var m = bandsFromMic();
      if (m.heard > 0.03) micAt = Date.now();
      if (Date.now() - micAt < QUIET) return {age: 0, l: m.l, b: m.b, src: 'mic'};
    }
    var c = calm(Date.now());
    return {age: 0, l: c.l, b: c.b, src: 'lugn'};
  }

  function label() {
    var o = opt();
    if (!o.anim) return 'Av';
    if (o.mic && stream && Date.now() - micAt < QUIET) return 'I takt (mikrofonen)';
    if (o.mic && stream) return 'Lugn · mikrofonen hör inget';
    if (o.mic) return 'Lugn · mikrofonen startar när musik spelas';
    return micState === 'nekad' ? 'Lugn · mikrofonen nekad' : 'Lugn (inte i takt)';
  }

  return {
    levels: levels, label: label, options: opt,
    /** Som stickans FMTVAndroid.musicMeter(on): 'ok' när animationen kan gå. */
    meter: function (on) { if (!on) { stopMic(); return ''; } return opt().anim ? 'ok' : 'av'; },
    setAnim: function (on) { set('anim', !!on); if (!on) stopMic(); },
    /** Från en knapptryckning: slår på mikrofonen (webbläsaren frågar om lov) eller av. */
    toggleMic: function () {
      var o = opt();
      if (o.mic) { set('mic', false); stopMic(); emit(); return Promise.resolve(false); }
      set('mic', true);
      if (!o.anim) set('anim', true);
      return startMic().then(function (ok) { if (!playing() && ok) { stopMic(); emit(); } return ok; });
    },
    micOn: function () { return !!stream; },
    micState: function () { return micState; },
    on: function (f) { listeners.push(f); return function () { listeners = listeners.filter(function (x) { return x !== f; }); }; }
  };
})();
