/**
 * Hej ORTI på webben (mobilvyn, 2026-12-10): telefonen hör "Hej ORTI" medan My TV är öppen, som Paddan gör.
 *
 * Samma väckordsmotor och modell som Paddan (webb/hejorti/hejorti.wasm, byggd av android/jni/microwakeword på main,
 * se tools/hejorti-wasm/README.md). Mikrofonen tas om till 16 kHz i webb/hejorti/worklet.js och matas till motorn
 * i steg om 10 ms. Hörs väckordet strömmas talet till Home Assistants Assist (assist_pipeline/run från stt till tts,
 * samma som tv/hemstyr.js gör på Paddan): Home Assistants taligenkänning, Claude som svarar, och svaret läses upp med
 * Home Assistants röst. Kärnan/ugglan i mitten (mobil-hud.js) visar läget med färg: lyssnar, tänker, pratar, fel.
 *
 * Begränsningar (iPhone): webben får bara lyssna medan sidan syns. Låst skärm, annan app eller bakgrund = inget
 * lyssnande; då är det "Hej Siri, ORTI" (genvägen, docs/hejorti.md) som gäller. Den orange pricken i iOS syns
 * medan mikrofonen är på. Safari kan fråga om mikrofonen igen när appen startas om.
 *
 * Home Assistant nås utifrån (sidan är https): adressen utifrån (Nabu Casa, https://….ui.nabu.casa) ligger i valvet
 * som hemma.hass.fjarr, token är samma hemma.hass.token som TV:arna använder (webb.valv.hass i webbläsaren).
 * Inställningen (på/av) gäller bara den här webbläsaren: webb.hejorti.
 */
var HejOrti = (function () {
  'use strict';
  var KEY = 'webb.hejorti', HASSK = 'webb.valv.hass';
  var CUTOFF = 0.94, WINDOW = 5, STEP_MS = 10, MAX_TALK = 12000;
  var LS = window.localStorage;
  var subs = [];
  var S = {state: 'av', note: ''};   // av, startar, lyssnar, hör, nekad, ingen-ha, fel, stödsaknas
  var eng = null, ctx = null, stream = null, node = null, src = null;
  var run = null, convId = '', convAt = 0, player = null, unlocked = false;

  function read(k, d) { try { var v = JSON.parse(LS.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function setState(s, note) { S.state = s; S.note = note || ''; subs.forEach(function (f) { try { f(S.state, S.note); } catch (e) {} }); }
  function lage(l) { if (window.MobilHud && MobilHud.setLage) MobilHud.setLage(l); }

  // MARK: - Home Assistant utifrån

  function hass() {
    var h = read(HASSK, {}) || {};
    var url = String(h['hass.fjarr'] || '').trim();
    if (!url && /^https:/i.test(h['hass.url'] || '')) url = String(h['hass.url']).trim();
    return {url: url.replace(/\/+$/, ''), token: String(h['hass.token'] || '').trim()};
  }
  function haReady() { var h = hass(); return !!(h.url && h.token && /^https:\/\//i.test(h.url)); }

  // MARK: - Motorn (WebAssembly)

  function loadEngine() {
    if (eng) return Promise.resolve(eng);
    var base = document.baseURI;
    var wasi = {
      fd_close: function () { return 0; }, fd_seek: function () { return 0; },
      fd_write: function (fd, iov, cnt, np) {
        var v = new DataView(x.memory.buffer), n = 0;
        for (var i = 0; i < cnt; i++) n += v.getUint32(iov + i * 8 + 4, true);
        v.setUint32(np, n, true);
        return 0;
      }
    };
    var x = null;
    return Promise.all([
      fetch(new URL('hejorti/hejorti.wasm', base)).then(function (r) { if (!r.ok) throw new Error('motorn ' + r.status); return r.arrayBuffer(); }),
      fetch(new URL('hejorti/hej_orti.tflite', base)).then(function (r) { if (!r.ok) throw new Error('modellen ' + r.status); return r.arrayBuffer(); })
    ]).then(function (b) {
      return WebAssembly.instantiate(b[0], {wasi_snapshot_preview1: wasi}).then(function (res) {
        x = res.instance.exports;
        if (x._initialize) x._initialize();
        var model = new Uint8Array(b[1]), mp = x.mww_alloc(model.length);
        new Uint8Array(x.memory.buffer, mp, model.length).set(model);   // modellen måste ligga kvar (motorn läser den)
        var e = x.mww_create(mp, model.length, CUTOFF, WINDOW, STEP_MS);
        if (!e) throw new Error('motorn startade inte');
        var buf = x.mww_alloc(320);
        eng = {
          /** 480 sampel (30 ms) i block om 160; true när väckordet hörts. */
          feed: function (pcm) {
            var hit = false;
            for (var i = 0; i + 160 <= pcm.length; i += 160) {
              new Int16Array(x.memory.buffer, buf, 160).set(pcm.subarray(i, i + 160));
              if (x.mww_process(e, buf, 160)) hit = true;
            }
            return hit;
          },
          reset: function () { x.mww_reset(e); },
          prob: function () { return x.mww_last_prob(e) / 255; }
        };
        return eng;
      });
    });
  }

  // MARK: - Mikrofonen

  /** Safari 17+ (navigator.audioSession): 'ambient' = blandas med musiken, 'play-and-record' = mikrofonen på. */
  function session(t) { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (e) {} }

  function start() {
    if (ctx) return;
    if (!window.AudioWorkletNode || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.WebAssembly) { setState('stödsaknas'); return; }
    if (!haReady()) { setState('ingen-ha'); return; }
    setState('startar');
    session('play-and-record');   // mikrofonen kräver det; musiken pausas bara medan Hej ORTI lyssnar
    var AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    var myCtx = ctx;
    Promise.all([
      loadEngine(),
      navigator.mediaDevices.getUserMedia({audio: {channelCount: 1, echoCancellation: true, noiseSuppression: false, autoGainControl: false}}),
      ctx.audioWorklet.addModule(new URL('hejorti/worklet.js', document.baseURI).href)
    ]).then(function (r) {
      if (ctx !== myCtx) { r[1].getTracks().forEach(function (t) { t.stop(); }); return; }   // stoppad under tiden
      stream = r[1];
      src = ctx.createMediaStreamSource(stream);
      node = new AudioWorkletNode(ctx, 'hejorti-mic', {numberOfInputs: 1, numberOfOutputs: 0});
      node.port.onmessage = function (m) { onAudio(new Int16Array(m.data)); };
      src.connect(node);
      stream.getAudioTracks()[0].onended = function () { stop(); if (want() && !document.hidden) setState('fel', 'Mikrofonen stängdes'); };
      eng.reset();
      if (ctx.state === 'suspended') ctx.resume();
      setState('lyssnar');
    }).catch(function (err) {
      var denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
      stop();
      setState(denied ? 'nekad' : 'fel', denied ? '' : (err && err.message) || String(err));
    });
  }

  function stop() {
    if (run) endRun(true);
    if (node) { try { node.port.postMessage('stop'); node.disconnect(); } catch (e) {} }
    if (src) { try { src.disconnect(); } catch (e) {} }
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    if (ctx) { try { ctx.close(); } catch (e) {} }
    node = src = stream = ctx = null;
    session('ambient');   // musiken får spela igen
    if (S.state === 'lyssnar' || S.state === 'hör' || S.state === 'startar') setState('av');
  }

  var speaking = false;
  function onAudio(pcm) {
    if (run) { run.audio(pcm); return; }
    if (speaking) return;   // svaret läses upp: hör inte sig själv
    if (eng.feed(pcm)) wake();
  }

  // MARK: - Assist (samma flöde som Paddan i tv/hemstyr.js)

  function wake() {
    if (run) return;
    if (!haReady()) { setState('ingen-ha'); lage('fel'); setTimeout(function () { lage('redo'); }, 2500); return; }
    if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) {}
    setState('hör');
    lage('lyssnar');
    bubble('', '');
    var h = hass(), ws, nextId = 1, runId = 0, handler = -1, queue = [], ended = false, started = Date.now();
    var r = run = {
      audio: function (pcm) {
        if (ended) return;
        if (Date.now() - started > MAX_TALK) { endAudio(); return; }
        if (handler >= 0) sendAudio(pcm); else if (queue.length < 400) queue.push(pcm);
      },
      close: function () { try { ws.close(); } catch (e) {} }
    };
    function sendAudio(pcm) {
      var b = new Uint8Array(pcm.length * 2 + 1);
      b[0] = handler;
      b.set(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.length * 2), 1);
      if (ws.readyState === 1) ws.send(b);
    }
    function endAudio() {
      if (ended) return;
      ended = true;
      lage('tanker');
      if (handler >= 0 && ws.readyState === 1) ws.send(new Uint8Array([handler]));
    }
    function fail(text) {
      bubble('', text);
      lage('fel');
      endRun();
      setTimeout(function () { if (!run && !speaking) lage('redo'); }, 3000);
    }
    try { ws = new WebSocket(h.url.replace(/^http/i, 'ws') + '/api/websocket'); } catch (e) { fail('Når inte Home Assistant.'); return; }
    ws.binaryType = 'arraybuffer';
    var timer = setTimeout(function () { if (run === r) fail('Home Assistant svarar inte.'); }, 30000);
    r.timer = timer;
    ws.onerror = function () { if (run === r) fail('Når inte Home Assistant.'); };
    ws.onclose = function () { if (run === r) fail('Kontakten med Home Assistant bröts.'); };
    ws.onmessage = function (m) {
      if (run !== r) return;
      var msg; try { msg = JSON.parse(m.data); } catch (e) { return; }
      if (msg.type === 'auth_required') ws.send(JSON.stringify({type: 'auth', access_token: h.token}));
      else if (msg.type === 'auth_invalid') fail('Fel token till Home Assistant.');
      else if (msg.type === 'auth_ok') {
        runId = nextId++;
        var q = {id: runId, type: 'assist_pipeline/run', start_stage: 'stt', end_stage: 'tts', input: {sample_rate: 16000}, timeout: 60};
        if (convId && Date.now() - convAt < 300000) q.conversation_id = convId;
        ws.send(JSON.stringify(q));
      } else if (msg.type === 'result' && msg.id === runId && !msg.success) {
        fail('Det gick inte: ' + ((msg.error && msg.error.message) || 'okänt fel'));
      } else if (msg.type === 'event' && msg.id === runId) {
        var ev = msg.event || {}, d = ev.data || {};
        if (ev.type === 'run-start') {
          handler = d.runner_data && d.runner_data.stt_binary_handler_id;
          if (handler === undefined || handler === null) handler = -1;
          if (handler >= 0) { queue.forEach(sendAudio); queue = []; if (ended) ws.send(new Uint8Array([handler])); }
        } else if (ev.type === 'stt-vad-end') endAudio();
        else if (ev.type === 'stt-end') {
          endAudio();
          var text = d.stt_output && d.stt_output.text;
          if (!text) { fail('Jag hörde inget.'); return; }
          bubble(text, '…');
        } else if (ev.type === 'intent-end') {
          var out = d.intent_output || {};
          if (out.conversation_id) { convId = out.conversation_id; convAt = Date.now(); }
          var sp = out.response && out.response.speech && out.response.speech.plain && out.response.speech.plain.speech;
          r.reply = sp || 'Klart.';
          bubble(null, r.reply);
        } else if (ev.type === 'tts-end') {
          var u = d.tts_output && d.tts_output.url;
          r.say = u ? (/^https?:/i.test(u) ? u : h.url + u) : '';
        } else if (ev.type === 'error') {
          fail(d.code === 'stt-no-text-recognized' ? 'Jag hörde inget.' : 'Det gick inte: ' + (d.message || d.code || ''));
        } else if (ev.type === 'run-end') {
          var say = r.say, reply = r.reply;
          endRun();
          speak(say, reply);
        }
      }
    };
  }

  function endRun(quiet) {
    var r = run;
    if (!r) return;
    run = null;
    clearTimeout(r.timer);
    r.close();
    if (eng) eng.reset();
    if (S.state === 'hör') setState(ctx ? 'lyssnar' : 'av');
    if (quiet) lage('redo');
  }

  // MARK: - Svaret: Home Assistants röst, annars talsyntesen i telefonen

  /** iPhone spelar bara upp ljud som en knapptryckning har "låst upp": samma ljudspelare används sedan för svaren. */
  function unlock() {
    if (unlocked || !want()) return;   // bara när Hej ORTI är på: annars stoppar ljudspelaren musiken (Spotify) på iPhone
    unlocked = true;
    player = new Audio();
    player.setAttribute('playsinline', '');
    player.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
    var p = player.play(); if (p && p.catch) p.catch(function () {});
    try { if (window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch (e) {}
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  function speak(url, text) {
    function done() { speaking = false; if (eng) eng.reset(); if (!run) lage('redo'); }
    if (!url && !text) { done(); return; }
    speaking = true;
    lage('pratar');
    var fallback = function () {
      if (!text || !window.speechSynthesis) { done(); return; }
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'sv-SE';
      u.onend = u.onerror = done;
      speechSynthesis.speak(u);
    };
    if (!url || !player) { fallback(); return; }
    player.onended = done;
    player.onerror = fallback;
    player.src = url;
    var p = player.play();
    if (p && p.catch) p.catch(fallback);
  }

  // MARK: - Bubblan (vad du sa och vad O.R.T.I. svarade)

  var bub = null, bubT = 0;
  function bubble(me, orti) {
    if (!bub) {
      bub = document.createElement('div');
      bub.className = 'hejorti-bubbla';
      bub.innerHTML = '<p class="hb-me"></p><p class="hb-orti"></p>';
      bub.onclick = function () { bub.classList.remove('on'); };
      document.body.appendChild(bub);
    }
    if (me !== null) bub.querySelector('.hb-me').textContent = me || '';
    if (orti !== null) bub.querySelector('.hb-orti').textContent = orti || (me === '' ? 'Lyssnar …' : '');
    bub.classList.add('on');
    clearTimeout(bubT);
    bubT = setTimeout(function () { if (!run) bub.classList.remove('on'); }, 9000);
  }

  // MARK: - På/av och sidans synlighet

  function want() { return !!(read(KEY, {}) || {}).on; }
  function sync() { if (want() && !document.hidden) start(); else stop(); }

  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', stop);
  // Safari vill ha en knapptryckning innan ljudet får starta: första tryck på sidan startar lyssnandet och låser upp
  // uppspelningen. Sidan försöker ändå direkt (har mikrofonen godkänts förut går det ofta utan tryck).
  ['pointerdown', 'touchend', 'keydown'].forEach(function (t) {
    document.addEventListener(t, function () { unlock(); if (want() && !ctx) sync(); else if (ctx && ctx.state === 'suspended') ctx.resume(); }, {capture: true, passive: true});
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync); else setTimeout(sync, 0);

  var LABEL = {av: 'Av', startar: 'Startar …', lyssnar: 'Lyssnar', 'hör': 'Hör dig', nekad: 'Mikrofonen nekad',
    'ingen-ha': 'Saknar Home Assistant utifrån', fel: 'Fel', 'stödsaknas': 'Fungerar inte här'};

  return {
    on: want,
    /** Slår på eller av (från en knapptryckning i Mer, så att Safari släpper fram mikrofonen). */
    set: function (on) { write(KEY, {on: !!on}); if (on) unlock(); sync(); },
    state: function () { return S.state; },
    note: function () { return S.note; },
    label: function () { return want() ? (LABEL[S.state] || S.state) : 'Av'; },
    haReady: haReady,
    /** Adressen utifrån (Nabu Casa). Tom = ta bort. Svarar false om den inte är en https-adress. */
    setFjarr: function (url) {
      url = String(url || '').trim().replace(/\/+$/, '');
      if (url && !/^https:\/\/[^\s\/]+/i.test(url)) return false;
      var h = read(HASSK, {}) || {};
      if (url) h['hass.fjarr'] = url; else delete h['hass.fjarr'];
      write(HASSK, h);
      if (window.Valv && Valv.on()) Valv.sync();
      if (want()) { stop(); sync(); }
      return true;
    },
    fjarr: function () { return String((read(HASSK, {}) || {})['hass.fjarr'] || ''); },
    onChange: function (f) { subs.push(f); },
    /** Test: motorns senaste sannolikhet (0–1). */
    _prob: function () { return eng ? eng.prob() : 0; },
    /** Test: låtsas att väckordet hördes (utan mikrofon). */
    _wake: function () { wake(); }
  };
})();
