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

  // [id, namn, webbsida, ikon (från flikens icons/), färg]. Id:t eller namnet matchar CONFIG.defaultShelf.
  var APPS = [
    ['netflix', 'Netflix', 'https://www.netflix.com/browse', 'icons/netflix.svg', '#E50914'],
    ['youtube', 'YouTube', 'https://www.youtube.com/', 'icons/youtube.png', '#FF0033'],
    ['primevideo', 'Prime Video', 'https://www.primevideo.com/', 'icons/prime.png', '#1A98FF'],
    ['disneyplus', 'Disney+', 'https://www.disneyplus.com/', '', '#1838C8'],
    ['hbomax', 'HBO Max', 'https://play.hbomax.com/', 'icons/max.svg', '#6C3BE0'],
    ['appletv', 'Apple TV', 'https://tv.apple.com/', 'icons/appletv.svg', '#B8BCC6'],
    ['spotify', 'Spotify', 'https://open.spotify.com/', 'icons/spotify.svg', '#1DB954'],
    ['FreeMyIPTV.IPTV', 'IPTV', 'flik:iptv', '../webb/ikoner/iptv.svg', '#0C2033'],
    ['plex', 'Plex', 'https://app.plex.tv/', 'icons/plex.svg', '#E5A00D'],
    ['skyshowtime', 'SkyShowtime', 'https://www.skyshowtime.com/se', '', '#1B1464'],
    ['svtplay', 'SVT Play', 'https://www.svtplay.se/', '', '#1F8F4E'],
    ['viaplay', 'Viaplay', 'https://viaplay.se/', '', '#E8175D'],
    ['sfanytime', 'SF Anytime', 'https://www.sfanytime.com/sv', '', '#C8102E'],
    ['stremio', 'Stremio', 'https://web.stremio.com/', '', '#7B5BF5'],
    ['tv4play', 'TV4 Play', 'https://www.tv4play.se/', '', '#E0001B'],
    ['twitch', 'Twitch', 'https://www.twitch.tv/', 'icons/twitch.svg', '#9146FF'],
    ['crunchyroll', 'Crunchyroll', 'https://www.crunchyroll.com/', 'icons/crunchyroll.svg', '#F47521']
  ];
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
})();
