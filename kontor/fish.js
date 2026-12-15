/*
 * Fish Audio-rösten för O.R.T.I. (kontor/orti.js, Hemskärm → Röstleverantör: Fish Audio). Texten går till Yuris egen
 * mellanserver (proxy/fish, en Cloudflare Worker), som lägger till Fish Audio-nyckeln; TV:n har bara serverns adress
 * och en enhetsnyckel. Svaret kommer som MP3.
 *
 * Snabbare: texten delas i meningar. Den första hämtas direkt och spelas medan nästa hämtas (högst två i förväg).
 * Ljudet: Web Audio avkodar MP3:n, räknar ljudkurvan (var 20:e ms, som appens egen röst) så att ringarna och vågformen
 * pulserar i takt, och spelar den genom en volymnod. Utan Web Audio: ett <audio>-element med en kurva ur texten.
 * Avbrott: stop() avbryter hämtningarna och tystar ljudet; en ny speak() stoppar den förra, så ljud spelas aldrig
 * ovanpå varandra. Fel (nätet, 401, 429, Fish nere, inget ljud på 8 s) går till ev.error, och orti.js tar då den
 * vanliga rösten om Automatisk fallback är på. Modellen är 'free' (s2.1-pro-free) om inte Pro har valts på TV:n;
 * servern nekar Pro om den inte är tillåten där. ES5.
 */
var FishVoice = (function () {
  'use strict';

  // Gratismodellen (s2.1-pro-free) är ibland långsam: 8 s räckte inte och den vanliga rösten tog över (Yuri 2026-12-04:
  // "olika röster"). Den första meningen får nu 18 s.
  var FIRST_TIMEOUT = 18000, NEXT_TIMEOUT = 20000, AHEAD = 2;

  function pref(k, d) { return typeof Prefs !== 'undefined' && Prefs.orti ? Prefs.orti(k, d) : d; }
  function server() { return String(pref('fishServer', '') || '').replace(/\/+$/, ''); }
  function key() { return String(pref('fishKey', '') || ''); }
  function configured() { return /^https:\/\//.test(server()) && key().length >= 16; }

  var AC = window.AudioContext || window.webkitAudioContext, ctx = null;
  function audio() {
    if (!AC) return null;
    if (!ctx) { try { ctx = new AC(); } catch (e) { AC = null; return null; } }
    if (ctx.state === 'suspended' && ctx.resume) { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  // Androids WebView kan starta ljudet först efter en knapptryckning: väck det vid första tangenten.
  window.addEventListener('keydown', function () { if (ctx && ctx.state === 'suspended' && ctx.resume) { try { ctx.resume(); } catch (e) {} } }, true);

  /** Meningarna (punkt, frågetecken, utropstecken, kolon), korta slås ihop så att det inte blir för många anrop. */
  function sentences(text) {
    var parts = String(text).match(/[^.!?…:]+[.!?…:]*\s*/g) || [String(text)], out = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i].replace(/\s+/g, ' ').trim();
      if (!p) continue;
      if (out.length && (out[out.length - 1].length < 40 || p.length < 12)) out[out.length - 1] += ' ' + p;
      else out.push(p);
    }
    return out.length ? out : [String(text)];
  }

  /**
   * S.E.L.M.A (Yuri 2026-12-15: "att den flyter på bättre"): varje bit läses av Fish för sig, och tonfallet börjar om
   * för varje bit. Hennes text skickas därför i större bitar: den första meningen för sig (snabb start), resten
   * ihop i bitar på upp till 280 tecken, så att meningarna hänger ihop med naturlig betoning och pauser.
   */
  function flyt(list) {
    if (list.length < 2) return list;
    var out = [list[0]], cur = '';
    for (var i = 1; i < list.length; i++) {
      if (cur && cur.length + list[i].length + 1 > 280) { out.push(cur); cur = ''; }
      cur = cur ? cur + ' ' + list[i] : list[i];
    }
    if (cur) out.push(cur);
    return out;
  }

  /** Ljudkurvan ur ett AudioBuffer: RMS var 20:e ms, 0–1 mot meningens starkaste del. */
  function envelope(buf) {
    var d = buf.getChannelData(0), step = Math.max(1, Math.round(buf.sampleRate * 0.02)), env = [], max = 0.0001, i, j;
    for (i = 0; i < d.length; i += step) {
      var s = 0, n = Math.min(step, d.length - i);
      for (j = 0; j < n; j += 4) s += d[i + j] * d[i + j];
      var v = Math.sqrt(s / Math.max(1, n / 4));
      env.push(v);
      if (v > max) max = v;
    }
    for (i = 0; i < env.length; i++) env[i] = Math.min(1, env[i] / max);
    return env;
  }
  function textEnvelope(s) {
    var env = [];
    for (var i = 0; i < s.length * 3; i++) {
      var ch = s.charAt(Math.floor(i / 3));
      env.push(/[ .,]/.test(ch) ? 0.08 : /[aeiouyåäö]/i.test(ch) ? 0.75 : 0.4);
    }
    return env;
  }

  // MARK: - Ett uppdrag (en replik), med sina meningar

  var job = null, seq = 0;

  function stop() {
    if (!job) return;
    var j = job;
    job = null;
    j.dead = true;
    for (var i = 0; i < j.parts.length; i++) { var x = j.parts[i].xhr; if (x) { try { x.abort(); } catch (e) {} } }
    if (j.src) { try { j.src.onended = null; j.src.stop(0); } catch (e) {} }
    if (j.el) { try { j.el.onended = null; j.el.pause(); j.el.removeAttribute('src'); } catch (e) {} }
    clearTimeout(j.timer);
  }

  /**
   * Läser upp text. o: {lang: 'sv'|'en', volume 0–1, rate 0.5–2, ref: Fish-röst (annars fishVoice, Jarvis)}. ev: {generating(), start(env, ms) (första meningen),
   * next(env, ms) (följande meningar), end(), error(meddelande, spelatNågot)}.
   */
  function speak(text, o, ev) {
    stop();
    o = o || {};
    var j = job = {id: ++seq, parts: [], at: 0, playing: -1, started: false, dead: false, ev: ev, o: o};
    var list = o.ref ? flyt(sentences(text)) : sentences(text);
    for (var i = 0; i < list.length; i++) j.parts.push({text: list[i], buf: null, err: '', done: false});
    if (ev.generating) ev.generating();
    pump(j);
    playNext(j);
  }

  /** Hämtar meningarna i förväg, högst AHEAD åt gången framför den som spelas. */
  function pump(j) {
    for (var i = 0; i < j.parts.length && i <= j.playing + AHEAD; i++) {
      var p = j.parts[i];
      if (!p.xhr && !p.done) fetchPart(j, p);
    }
  }

  function fetchPart(j, p) {
    var x = new XMLHttpRequest();
    p.xhr = x;
    try {
      x.open('POST', server() + '/tts', true);
      x.responseType = 'arraybuffer';
      x.timeout = NEXT_TIMEOUT;
      x.setRequestHeader('content-type', 'application/json');
      x.setRequestHeader('x-device-key', key());
      x.onload = function () {
        if (j.dead) return;
        if (x.status !== 200) { p.err = failure(x); p.done = true; settle(j); return; }
        decode(x.response, function (buf, err) { p.buf = buf; p.err = buf ? '' : err; p.done = true; settle(j); });
      };
      x.onerror = function () { if (!j.dead) { p.err = 'Fish-servern svarar inte (nätet).'; p.done = true; settle(j); } };
      x.ontimeout = function () { if (!j.dead) { p.err = 'Fish-servern svarade inte i tid.'; p.done = true; settle(j); } };
      // S.E.L.M.A (o.ref) pratar aldrig långsammare än normalt: långsamt tal låter mer uppläst.
      x.send(JSON.stringify({text: p.text, reference_id: String(j.o.ref || pref('fishVoice', '') || ''),   // o.ref: S.E.L.M.A:s röst
        // S.E.L.M.A: Fish nyare gratismodell och bästa kvalitet (servern faller tillbaka på den gamla om den nekar;
        // en äldre server läser 'free3' som 'free').
        model: pref('fishModel', 'free') === 'pro' && pref('fishProOk', false) === true ? 'pro' : j.o.ref ? 'free3' : 'free', quality: j.o.ref ? 'hog' : '',
        speed: Math.max(j.o.ref ? 1 : 0.5, Math.min(2, +j.o.rate || 1)), language: j.o.lang === 'en' ? 'en' : 'sv'}));
    } catch (e) { p.err = 'Kunde inte anropa Fish-servern.'; p.done = true; settle(j); }
  }

  function failure(x) {
    var o = null;
    try { o = JSON.parse(String.fromCharCode.apply(null, new Uint8Array(x.response || new ArrayBuffer(0)).subarray(0, 600))); } catch (e) {}
    var code = o && o.error;
    if (x.status === 401) return 'Fish-servern godtog inte enhetsnyckeln.';
    if (x.status === 429) return 'Fish Audio är upptaget just nu (429).';
    if (code === 'pro_disabled') return 'Pro-modellen är inte tillåten på servern.';
    if (code === 'fish_key') return 'Fish Audio godtog inte serverns nyckel.';
    if (code === 'fish_payment') return 'Fish Audio kräver betalning för det här.';
    return (o && o.message) || 'Fish-servern svarade ' + x.status + '.';
  }

  function decode(data, done) {
    var c = audio();
    if (!c) { done(null, 'nowebaudio'); return; }
    var called = false;
    function once(b, e) { if (!called) { called = true; done(b, e); } }
    try {
      var p = c.decodeAudioData(data, function (b) { once(b, ''); }, function () { once(null, 'Ljudet från Fish gick inte att avkoda.'); });
      if (p && p.then) p.then(function (b) { once(b, ''); }, function () { once(null, 'Ljudet från Fish gick inte att avkoda.'); });
    } catch (e) { once(null, 'Ljudet från Fish gick inte att avkoda.'); }
  }

  /** En mening är klar (eller misslyckades): spela om det är den som står på tur. */
  function settle(j) { if (job === j && !j.src && !j.el) playNext(j); }

  function playNext(j) {
    if (j.dead || job !== j) return;
    var i = j.playing + 1;
    if (i >= j.parts.length) { finish(j); return; }
    var p = j.parts[i];
    clearTimeout(j.timer);
    if (!p.done) {
      // Väntar på meningen; den första får inte dröja för länge (då tar den vanliga rösten över).
      if (!j.started) j.timer = setTimeout(function () { if (job === j && !j.started) fail(j, 'Fish Audio svarade inte inom ' + FIRST_TIMEOUT / 1000 + ' s.'); }, FIRST_TIMEOUT - (Date.now() - (j.at || (j.at = Date.now()))));
      return;
    }
    if (p.err === 'nowebaudio') { playElement(j, i); return; }
    if (p.err) { if (!j.started) fail(j, p.err); else { j.playing = i; playNext(j); } return; }   // en senare mening som fallerar hoppas över
    j.playing = i;
    pump(j);
    var c = audio(), src = c.createBufferSource(), gain = c.createGain();
    gain.gain.value = Math.max(0.05, Math.min(1, +j.o.volume || 0.9));
    src.buffer = p.buf;
    src.connect(gain);
    gain.connect(c.destination);
    src.onended = function () { if (job !== j) return; j.src = null; playNext(j); };
    j.src = src;
    var env = envelope(p.buf), ms = Math.round(p.buf.duration * 1000);
    p.buf = null;   // minnet: ljudet ligger nu i källan
    try { src.start(0); } catch (e) { fail(j, 'Ljudet kunde inte spelas.'); return; }
    if (!j.started) { j.started = true; if (j.ev.start) j.ev.start(env, ms); } else if (j.ev.next) j.ev.next(env, ms);
  }

  /** Utan Web Audio: hela repliken på en gång i ett <audio>-element (första meningens adress räcker inte, så hela texten). */
  function playElement(j, i) {
    var text = [];
    for (var k = i; k < j.parts.length; k++) text.push(j.parts[k].text);
    var x = new XMLHttpRequest();
    j.parts[i].xhr = x;
    x.open('POST', server() + '/tts', true);
    x.responseType = 'blob';
    x.setRequestHeader('content-type', 'application/json');
    x.setRequestHeader('x-device-key', key());
    x.onload = function () {
      if (job !== j) return;
      if (x.status !== 200) { fail(j, 'Fish-servern svarade ' + x.status + '.'); return; }
      var a = new Audio(URL.createObjectURL(x.response));
      a.volume = Math.max(0.05, Math.min(1, +j.o.volume || 0.9));
      j.el = a;
      a.onended = function () { if (job === j) finish(j); };
      a.onplaying = function () { if (!j.started) { j.started = true; var s = text.join(' '); var te = textEnvelope(s); te.text = true; if (j.ev.start) j.ev.start(te, (a.duration || s.length * 0.07) * 1000); } };   // te.text: ingen riktig ljudkurva (kärnan i v5 använder den inte)
      a.play();
      j.playing = j.parts.length - 1;
    };
    x.onerror = function () { if (job === j) fail(j, 'Fish-servern svarar inte (nätet).'); };
    x.send(JSON.stringify({text: text.join(' '), reference_id: String(pref('fishVoice', '') || ''), model: 'free',
      speed: Math.max(0.5, Math.min(2, +j.o.rate || 1)), language: j.o.lang === 'en' ? 'en' : 'sv'}));
  }

  function finish(j) {
    if (job !== j) return;
    job = null;
    clearTimeout(j.timer);
    if (j.ev.end) j.ev.end();
  }
  function fail(j, msg) {
    if (job !== j) return;
    var started = j.started;
    stop();
    if (j.ev.error) j.ev.error(msg, started);
  }

  /** Servern och enhetsnyckeln: done(null) om de svarar rätt, annars done(meddelande). */
  function check(url, devKey, done) {
    var x = new XMLHttpRequest();
    try {
      x.open('POST', String(url).replace(/\/+$/, '') + '/tts', true);
      x.timeout = 10000;
      x.setRequestHeader('content-type', 'application/json');
      x.setRequestHeader('x-device-key', devKey);
      x.onload = function () {
        // En tom text ger 400 "empty" när nyckeln godtas, 401 när den inte gör det: inget ljud skapas, inget kostar.
        if (x.status === 400) done(null);
        else if (x.status === 401) done('Servern godtog inte enhetsnyckeln. Kolla hemligheten DEVICE_KEYS i Cloudflare.');
        else if (x.status === 500) done('Servern saknar Fish-nyckeln. Kolla att hemligheten heter FISH_API_KEY i Cloudflare.');
        else done('Servern svarade ' + x.status + '.');
      };
      x.onerror = function () { done('Nådde inte servern.'); };
      x.ontimeout = function () { done('Servern svarade inte i tid.'); };
      x.send(JSON.stringify({text: ''}));
    } catch (e) { done('Det ser inte ut som en adress.'); }
  }

  return {
    configured: configured,
    speak: speak,
    stop: stop,
    check: check,
    isSpeaking: function () { return !!job; },
    _sentences: sentences
  };
})();
