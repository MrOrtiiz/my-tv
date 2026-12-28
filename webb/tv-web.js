/*
 * My TV på webben: TV:ns delar i en webbläsare (läggs in direkt efter tv.js i flikarna Hemma och Jobbet).
 *  - Apparna: favoritraden visar streamingtjänsternas webbsidor (öppnas i en ny flik, på mobilen i appen om den finns).
 *    IPTV byter till fliken IPTV.
 *  - Inga ingångar (HDMI) och inga TV-inställningar.
 *  - O.R.T.I.:s röst (bara Jobbet): webbläsarens talsyntes, eller Azure-rösten med nyckeln från TV:ns inställningar,
 *    i stället för jobbappens (android/OrtiVoice.java). Fish Audio sköter orti.js själv.
 *  - Skärmen hålls vaken medan sidan syns (Wake Lock), när kontor/home.js ber om det.
 */
(function () {
  'use strict';
  if (typeof TV === 'undefined') return;

  // Apparna (webb/appar.js); ikonerna från repots rot.
  var ROT = (window.WEBB && WEBB.rot) || '../';
  var APPS = (window.WEBB_APPAR || []).map(function (a) { return [a[0], a[1], a[2], a[3] ? ROT + a[3] : '', a[4]]; });
  var BY_ID = {};
  for (var i = 0; i < APPS.length; i++) BY_ID[APPS[i][0]] = APPS[i];

  function tell(msg) { if (window.WEBB_tell) window.WEBB_tell(msg); }

  /** Öppnar en webbsida i en ny flik. Stoppar webbläsaren det (ingen knapptryckning just nu) visar skalet en knapp. */
  function openUrl(url, title) {
    var w = null;
    try { w = window.open(url, '_blank'); } catch (e) { w = null; }
    if (w) { try { w.opener = null; } catch (e) {} }
    else tell({typ: 'lank', url: url, titel: title || ''});
    return w;
  }

  TV.hasInputs = false;
  TV.canOpenSettings = false;
  TV.apps = function (done) {
    setTimeout(function () {
      done(APPS.map(function (a) { return {id: a[0], title: a[1], icon: a[3], color: a[4]}; }));
    }, 0);
  };
  TV.launch = function (id, params, done) {
    var a = BY_ID[id];
    if (a && a[2] === 'flik:iptv') tell({typ: 'flik', flik: 'iptv'});
    else if (a) openUrl(a[2], a[1]);
    else if (/^https?:\/\//.test(String(id))) openUrl(id, '');
    if (done) setTimeout(function () { done(!!a); }, 0);
  };
  TV.inputs = function (done) { setTimeout(function () { done([]); }, 0); };
  TV.youtube = function (appId, video, done) {
    openUrl('https://www.youtube.com/watch?v=' + encodeURIComponent(video), 'YouTube');
    if (done) setTimeout(function () { done(true); }, 0);
  };
  TV.settings = function (done) { if (done) setTimeout(function () { done(false); }, 0); };
  TV.back = function () {};

  // Knappar som inte har något att göra i en webbläsare: Ingångar och Google TV:s egen startsida.
  if (window.CONFIG && CONFIG.buttons) {
    CONFIG.buttons = CONFIG.buttons.filter(function (b) { return b !== 'inputs' && b !== 'home'; });
  }

  // MARK: - O.R.T.I.:s röst och skärmen vaken (det jobbappen gör på TV:n)

  var lock = null, wantAwake = false;
  function awake() {
    if (!wantAwake || lock || document.hidden || !navigator.wakeLock) return;
    navigator.wakeLock.request('screen').then(function (l) {
      lock = l;
      l.addEventListener('release', function () { lock = null; });
    }).catch(function () {});
  }
  document.addEventListener('visibilitychange', awake);

  var synth = window.speechSynthesis || null, audio = null, speaking = null;

  function emit(o) { try { if (window.Orti && Orti._native) Orti._native(o); } catch (e) {} }

  function webVoices() {
    if (!synth) return [];
    return synth.getVoices().filter(function (v) { return /^(sv|en)/i.test(v.lang); });
  }

  function pickVoice(lang, wanted) {
    var list = webVoices(), i;
    if (wanted) for (i = 0; i < list.length; i++) if (list[i].name === wanted) return list[i];
    var pre = lang === 'en' ? /^en-GB/i : /^sv/i;
    var best = null;
    for (i = 0; i < list.length; i++) {
      if (!pre.test(list[i].lang)) continue;
      // Hellre en manlig, lugn röst (Daniel på Mac för engelska, Alva/Oskar för svenska) och en lokal röst.
      if (/Daniel|Oskar|Male|Ryan|Arthur/i.test(list[i].name)) return list[i];
      if (!best || (list[i].localService && !best.localService)) best = list[i];
    }
    return best;
  }

  function speakSynth(o) {
    if (!synth) { emit({id: o.id, ev: 'error', msg: 'Webbläsaren har ingen talsyntes.'}); return; }
    synth.cancel();
    var u = new SpeechSynthesisUtterance(o.text || '');
    var v = pickVoice(o.lang, o.voice);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = o.lang === 'en' ? 'en-GB' : 'sv-SE';
    u.rate = Math.max(0.5, Math.min(2, +o.rate || 1));
    u.pitch = Math.max(0, Math.min(2, +o.pitch || 1));
    u.volume = Math.max(0, Math.min(1, o.volume === undefined ? 0.9 : +o.volume));
    var words = String(o.text || '').split(/\s+/).length, dur = Math.max(1, words / (2.6 * u.rate));
    u.onstart = function () { emit({id: o.id, ev: 'start', dur: dur * 1000, env: []}); };
    u.onend = function () { if (speaking === o.id) speaking = null; emit({id: o.id, ev: 'end'}); };
    u.onerror = function (e) {
      if (speaking === o.id) speaking = null;
      emit(e && e.error === 'interrupted' ? {id: o.id, ev: 'end'} : {id: o.id, ev: 'error', msg: 'Talsyntesen: ' + (e && e.error || 'fel')});
    };
    speaking = o.id;
    synth.speak(u);
  }

  /** Azure: SSML:en till MP3 direkt från webbläsaren (Azure tar emot anrop från webbsidor). */
  function speakAzure(o) {
    var x = new XMLHttpRequest();
    x.open('POST', 'https://' + o.region + '.tts.speech.microsoft.com/cognitiveservices/v1', true);
    x.responseType = 'blob';
    x.setRequestHeader('Ocp-Apim-Subscription-Key', o.key);
    x.setRequestHeader('Content-Type', 'application/ssml+xml');
    x.setRequestHeader('X-Microsoft-OutputFormat', 'audio-24khz-48kbitrate-mono-mp3');
    x.onload = function () {
      if (x.status !== 200) { emit({id: o.id, ev: 'error', msg: 'Azure svarade ' + x.status + '.'}); return; }
      if (audio) { try { audio.pause(); } catch (e) {} }
      audio = new Audio(URL.createObjectURL(x.response));
      audio.volume = Math.max(0, Math.min(1, o.volume === undefined ? 0.9 : +o.volume));
      audio.onplaying = function () { emit({id: o.id, ev: 'start', dur: (audio.duration || 3) * 1000, env: []}); };
      audio.onended = function () { speaking = null; emit({id: o.id, ev: 'end'}); };
      audio.onerror = function () { speaking = null; emit({id: o.id, ev: 'error', msg: 'Ljudet gick inte att spela.'}); };
      speaking = o.id;
      audio.play().catch(function () { speaking = null; emit({id: o.id, ev: 'error', msg: 'Webbläsaren spelar inte ljud förrän du klickat på sidan.'}); });
    };
    x.onerror = function () { emit({id: o.id, ev: 'error', msg: 'Azure gick inte att nå.'}); };
    x.send(o.ssml || '');
  }

  // Bara det orti.js, kontor/home.js och kommando.js frågar efter; tv.js har redan avgjort att detta inte är Android.
  if (!window.FMTVAndroid) {
    window.FMTVAndroid = {
      ortiSpeak: function (json) {
        var o = {};
        try { o = JSON.parse(json) || {}; } catch (e) { return; }
        if (o.engine === 'azure' && o.key && o.ssml) speakAzure(o);
        else speakSynth(o);
      },
      ortiStop: function () {
        if (synth) synth.cancel();
        if (audio) { try { audio.pause(); } catch (e) {} }
        speaking = null;
      },
      ortiVoices: function () {
        var list = webVoices();
        return JSON.stringify({ready: list.length > 0, voices: list.map(function (v) {
          return {name: v.name, lang: v.lang, installed: !!v.localService, network: !v.localService, quality: v.localService ? 400 : 300};
        })});
      },
      keepScreenOn: function (on) {
        wantAwake = !!on;
        if (wantAwake) awake();
        else if (lock) { try { lock.release(); } catch (e) {} lock = null; }
      }
    };
    if (synth && synth.onvoiceschanged !== undefined) synth.onvoiceschanged = function () {};
  }

  // Spotify-rutan (kontor/spotify.js) läser på stickan Spotifys mediasession i Android. Här kommer samma uppgifter från
  // Spotifys Web API via skalets WebSpotify (webb/spotify-web.js): mediaState/mediaCover/mediaControl som på stickan.
  var WS = null;
  try { WS = window.parent !== window && window.parent.WebSpotify ? window.parent.WebSpotify : null; } catch (e) { WS = null; }
  if (WS && window.FMTVAndroid && !window.FMTVAndroid.mediaState) {
    var used = false;
    window.FMTVAndroid.mediaState = function () { if (!used) { used = true; WS.use(); } return JSON.stringify(WS.state()); };
    window.FMTVAndroid.mediaCover = function () { return WS.cover(); };
    window.FMTVAndroid.mediaControl = function (action) { return WS.control(action); };
  }
  // Ringen och staplarna som följer musiken: skalets WebMusik (webb/musik.js) i stället för Androids Visualizer.
  // Mikrofonen när Yuri slagit på den och den hör musiken, annars lugn rörelse medan något spelas.
  var WM = null;
  try { WM = window.parent !== window && window.parent.WebMusik ? window.parent.WebMusik : null; } catch (e) { WM = null; }
  if (WS && WM && window.FMTVAndroid && !window.FMTVAndroid.musicMeter) {
    window.FMTVAndroid.musicMeter = function (on) { return WM.meter(on); };
    window.FMTVAndroid.musicLevels = function () { var x = WM.levels(); return x ? JSON.stringify(x) : 'null'; };
  }
  (function spotifyRows(n) {
    if (window.Spotify && Spotify.settingRows && !Spotify._webb) {
      var orig = Spotify.settingRows;
      Spotify.settingRows = function () {
        if (!WS) return [{label: 'Spotify-ruta', value: 'Öppna My TV i TV-vyn', step: function () {}}];
        var rows = orig().filter(function (r) { return r.label !== 'Ringen följer musiken'; });
        if (WM) {   // webbens egna: lugn eller i takt via mikrofonen (stickans rad handlar om Androids ljudbehörighet)
          var o = WM.options();
          rows.splice(1, 0, {label: 'Ringen följer musiken', value: WM.label(), step: function () {
            if (!o.anim) WM.setAnim(true); else WM.setAnim(false);
            if (window.Prefs) Prefs.set('spotify.ring', WM.options().anim);
          }}, {label: 'I takt via mikrofonen', toggle: o.mic, step: function () { WM.toggleMic(); }});
        }
        if (!WS.connected()) {
          rows = [{label: 'Spotify-ruta', value: WS.configured() ? 'Logga in på Spotify' : 'Koppla i Inställningar', step: function () {
            if (WS.configured()) WS.login(window.parent.location.href);
            else if (window.WEBB_tell) window.WEBB_tell({typ: 'spotify'});
          }}];
        } else if (WS.error()) rows.push({label: 'Spotify', value: WS.error(), step: function () {}});
        return rows;
      };
      Spotify._webb = true;
      return;
    }
    if (n < 40) setTimeout(function () { spotifyRows(n + 1); }, 250);
  })(0);

  // MARK: - Skärmen: skärpan och prestandan efter skärmen det öppnas på (Yuris val 2026-12-03)
  //
  // Fliken ritas som en TV-bild på 1920 × 1080 och skalas till skärmen (skalet: app.js). Kontrollrummets canvasar
  // ritas annars i 1920 × 1080 oavsett skärm: suddigt på en stor eller skarp skärm, onödigt tungt på en liten. Här får
  // fliken skärmens verkliga täthet (skalan gånger skärmens devicePixelRatio), så ritas allt i den upplösning som
  // faktiskt syns. Grafiken (Prefs holoQuality) står den på Auto väljer webben: Hög på en dator som orkar när skärmen
  // behöver mer än 1920 × 1080, annars Auto (som sänker bilder/s själv). Hinner datorn inte med på Hög går den
  // tillbaka till Auto. Ett eget val under Hemskärm → Grafik gäller som vanligt.
  var PW = null;
  try { PW = window.parent !== window ? window.parent : null; } catch (e) { PW = null; }
  if (PW && PW.WEBB_scale) {
    var realDpr = PW.devicePixelRatio || 1;
    var need = function () { return Math.max(1, Math.min(3, (PW.WEBB_scale() || 1) * realDpr)); };
    try { Object.defineProperty(window, 'devicePixelRatio', {configurable: true, get: need}); } catch (e) {}
    var strong = !('ontouchstart' in window) && (navigator.hardwareConcurrency || 4) >= 8;
    var weak = false;
    try { weak = sessionStorage.getItem('webb.grafik.svag') === '1'; } catch (e) {}
    (function wrapQuality(n) {
      if (window.Prefs && Prefs.holoQuality && !Prefs._webbQ) {
        var own = Prefs.holoQuality;
        Prefs.holoQuality = function () {
          var v = own();
          if (v !== 'auto') return v;
          return strong && !weak && need() > 1.15 ? 'high' : 'auto';
        };
        Prefs._webbQ = true;
        // Kontrollrummet läser grafiken när det startar; startade det före den här raden sätts den nu.
        (function apply(m) {
          if (window.Holo4 && Holo4.setQuality && Holo4.isRunning && Holo4.isRunning()) { try { Holo4.setQuality(Prefs.holoQuality()); } catch (e) {} return; }
          if (m < 60) setTimeout(function () { apply(m + 1); }, 500);
        })(0);
        return;
      }
      if (n < 40) setTimeout(function () { wrapQuality(n + 1); }, 250);
    })(0);
    // Hinner den inte med på Hög (under 40 bilder/s i fyra sekunder medan kontrollrummet syns): Auto resten av besöket.
    var frames = 0, since = 0;
    (function meter(t) {
      if (!weak && window.Prefs && Prefs._webbQ && Prefs.holoQuality() === 'high' && !document.hidden && window.Holo4 && Holo4.isRunning && Holo4.isRunning()) {
        if (!since) since = t;
        frames++;
        if (t - since > 4000) {
          if (frames / ((t - since) / 1000) < 40) {
            weak = true;
            try { sessionStorage.setItem('webb.grafik.svag', '1'); } catch (e) {}
            try { Holo4.setQuality(Prefs.holoQuality()); } catch (e) {}
          }
          frames = 0; since = 0;
        }
      } else { frames = 0; since = 0; }
      if (!weak) requestAnimationFrame(meter);
    })(0);
    // Skalet säger till när skärmen ändrat storlek: upplösningen ritas om (en gång när storleken har satt sig).
    var resT = 0;
    window.WEBB_res = function () {
      clearTimeout(resT);
      resT = setTimeout(function () { try { if (window.Holo4 && Holo4.setQuality && window.Prefs) Holo4.setQuality(Prefs.holoQuality()); } catch (e) {} }, 350);
    };
    // Kanterna runt bilden får rummets bakgrund (skalet fyller dem), så att bilden fyller skärmen utan att ändra form.
    var rum = function () {
      try {
        var st = document.getElementById('stage') || document.body, c = getComputedStyle(st).backgroundColor;
        if (!c || /rgba\(0, 0, 0, 0\)|transparent/.test(c)) c = getComputedStyle(document.body).backgroundColor;
        if (PW.WEBB_rum && c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) PW.WEBB_rum(window, c);
      } catch (e) {}
    };
    setTimeout(rum, 800);
    setInterval(rum, 5000);
  }

  // MARK: - Assistenten (Mer → Utseende → Assistenten, webb/utseende.js; bara fliken Hemma)
  // Webbens val styr mitten av HUD-ringen här också: Ugglan via TV:ns eget val (Prefs orti.visas, tv/uggla.js), Hjärnan som
  // hjarna.html?mini över atomens plats (#h4atom: 720,228, 480 × 480 på scenen 1920 × 1080; atomen döljs bara). Fliken
  // Jobbet får aldrig den privata hjärnan. Ändras valet i mobilvyn eller arket syns det direkt (storage-händelsen).
  (function () {
    if (!/[?&]flik=hemma/.test(location.search) && /[?&]flik=/.test(location.search)) return;
    function val() { try { var c = JSON.parse(localStorage.getItem('webb.utseende') || 'null'); return c && c.assistent; } catch (e) { return null; } }
    var st = document.createElement('style');
    st.textContent = 'body.v5.hjarna-mitt #h4atom .a5-wrap,body.v5.hjarna-mitt #h4atom .a5-glow{visibility:hidden}' +
      '#hjarnaplats{position:absolute;left:770px;top:278px;width:380px;height:380px;border-radius:50%;overflow:hidden;z-index:4;cursor:pointer}' +
      '#hjarnaplats iframe{pointer-events:none}' +
      'body.v5.uggla-mitt #ugglaplats.mitt .uggla:not(.off){pointer-events:auto;cursor:pointer}' +
      '#hjarnaplats iframe{width:100%;height:100%;border:0;display:block;background:transparent;color-scheme:dark}' +
      '#hjarnaplats[data-v=selma]{left:800px;top:308px;width:320px;height:320px;overflow:visible}' +
      'body:not(.v5) #hjarnaplats,body:not(.hjarna-mitt) #hjarnaplats{display:none}';
    (document.head || document.documentElement).appendChild(st);
    // Tryck på ugglan eller hjärnan i mitten: 3D-hjärnan öppnas i hela fönstret (Yuri 2026-12-28). Bara på webben.
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target : null;
      var sida = t && (t.closest('#ugglaplats') ? '?dyk' : t.closest('#hjarnaplats[data-v=hjarna]') ? '?niva=1' : '');
      if (!sida) return;
      e.preventDefault(); e.stopPropagation();
      var w = PW || window;
      // Hel adress: en relativ skulle räknas från flikens sida, inte från skalet runt den.
      w.location.href = new URL((w.WEBB_home || String)('neural-universe-test.html' + sida), PW ? w.location.href : new URL(ROT + 'webb/', location.href)).href;
    }, true);
    var host = null, last = null, selma = null;
    function apply() {
      var v = val();
      if (!v || v === last) return;
      last = v;
      if (window.Prefs && Prefs.set) { try { Prefs.set('orti.visas', v === 'uggla' ? 'uggla' : 'karna'); } catch (e) {} }
      if (v === 'selma') v = 'karna';   // O.R.T.I. hemma, S.E.L.M.A på jobbet (2026-12-15): fliken Hemma visar aldrig SELMA
      var on = v === 'hjarna' || v === 'selma';
      document.body.classList.toggle('hjarna-mitt', on);
      if (host && (!on || host.getAttribute('data-v') !== v)) { if (selma) { selma.destroy(); selma = null; } host.remove(); host = null; }
      if (on && !host) {
        var stage = document.getElementById('stage');
        if (!stage) { last = null; return; }
        host = document.createElement('div');
        host.id = 'hjarnaplats';
        host.setAttribute('data-v', v);
        if (v === 'selma') {
          // SELMA (Mer → Utseende → Assistenten → SELMA): levande emblem utan runor, webb/selma-assistent.js.
          var mnt = function (h) { if (window.OrtiSelma && h === host) { selma = OrtiSelma.mount(h, {}); selma.set('redo'); } };
          if (window.OrtiSelma) setTimeout(function () { mnt(host); }, 0);
          else { var sc = document.createElement('script'), hh = host; sc.src = ROT + 'webb/selma-assistent.js'; sc.onload = function () { mnt(hh); }; document.head.appendChild(sc); }
        } else {
          var fr = document.createElement('iframe');
          fr.title = 'O.R.T.I.:s hjärna';
          fr.setAttribute('aria-hidden', 'true');
          fr.src = ROT + 'webb/hjarna.html?mini';
          host.appendChild(fr);
        }
        stage.appendChild(host);
      }
    }
    window.addEventListener('storage', function (e) { if (e.key === 'webb.utseende') apply(); });
    document.addEventListener('visibilitychange', function () { if (host) { try { var h = host.firstChild.contentWindow && host.firstChild.contentWindow.OrtiHjarna; if (h) h.pause(document.hidden); } catch (e) {} } });
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply); else apply();
    setTimeout(apply, 1500);
  })();
})();
