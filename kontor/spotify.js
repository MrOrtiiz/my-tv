/*
 * Spotify på jobbets TV (bara kontor/): när Spotify spelar på stickan visas en ruta på startsidan med låten, artisten,
 * omslaget och hur långt låten har kommit, och ringen runt klockan rör sig med musiken (i Kontrollrum v5: kärnan i atomen,
 * så att tiden och datumet på ringarna syns). O.R.T.I. pausar musiken för
 * mötespåminnelserna och fortsätter den efteråt (Spotify.hold/release, anropas från orti.js).
 *
 * Allt kommer från appen (Kontor 1.8.0, android/src/.../MediaBridge.java):
 *  - FMTVAndroid.mediaState(): Spotifys mediasession. Kräver att Kontors mediatjänst är påslagen med adb:
 *      adb shell cmd notification allow_listener io.freemytv.kontor/io.freemytv.projektor.MediaListener
 *  - FMTVAndroid.musicMeter(on) / musicLevels(): musikens frekvensband (Androids Visualizer på ljudutgången). Kräver:
 *      adb shell pm grant io.freemytv.kontor android.permission.RECORD_AUDIO
 *    Inget spelas in eller sparas. Går nivån inte att läsa rör sig ringen inte med musiken (ingen påhittad takt).
 * Inställningar: Hemskärm → Spotify-ruta, Ringen följer musiken, Pausa musiken för möten. ES5.
 */
var Spotify = (function () {
  'use strict';
  var A = window.FMTVAndroid;
  var POLL = 2000, SHOW_PAUSED = 120000;
  var st = null, box = null, coverKey = '', coverUrl = '', lastPlay = 0, timer = 0, held = null, heldTimer = 0;
  var meter = '', levelsOk = false, lastLevelAt = 0, raf = 0, canvas = null, g = null, glow = null, smooth = [], lv = 0, shown = false;

  function pref(k, d) { return typeof Prefs !== 'undefined' && Prefs.spotify ? Prefs.spotify(k, d) : d; }
  function setPref(k, v) { if (typeof Prefs !== 'undefined') Prefs.set('spotify.' + k, v); }
  function boxOn() { return pref('box', true) !== false; }
  function ringOn() { return pref('ring', true) !== false; }
  function meetOn() { return pref('meeting', true) !== false; }
  function supported() { return !!(A && A.mediaState); }

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function setClass(e, c, on) {
    if (!e) return;
    var has = (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0;
    if (on && !has) e.className = (e.className ? e.className + ' ' : '') + c;
    if (!on && has) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }
  function mmss(ms) {
    if (!(ms > 0)) return '0:00';
    var s = Math.floor(ms / 1000), m = Math.floor(s / 60);
    s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  // MARK: - Det som spelas

  function read() {
    if (!supported()) return null;
    try { return JSON.parse(A.mediaState()); } catch (e) { return null; }
  }

  function poll() {
    clearTimeout(timer);
    timer = setTimeout(poll, POLL);
    if (document.hidden) return;
    var s = read();
    st = s;
    if (s && s.active && s.playing) lastPlay = Date.now();
    // Spelar den igen av sig själv (eller med fjärrkontrollen) behövs ingen fortsättning efter O.R.T.I.
    if (held && s && s.playing && Date.now() - held.at > 4000) held = null;
    render();
    ring();
  }

  function playing() { return !!(st && st.active && st.playing); }

  /** Rutan syns medan Spotify spelar, och två minuter efter paus (O.R.T.I.:s paus: hela tiden). */
  function visible() {
    if (!boxOn() || !st || !st.active || !st.title) return false;
    if (st.playing || held) return true;
    return lastPlay > 0 && Date.now() - lastPlay < SHOW_PAUSED;
  }

  function render() {
    var top = document.getElementById('top');
    if (!top) return;
    var show = visible();
    if (!show) {
      if (box) { box.parentNode.removeChild(box); box = null; if (window.OfficeView) OfficeView.place(); }
      if (shown) { shown = false; relayout(); }
      return;
    }
    if (!box) { box = el('div', 'glass', top); box.id = 'spotify'; if (window.OfficeView) OfficeView.place(); }   // jobbets Office: på sin plats direkt
    if (!shown) { shown = true; setTimeout(relayout, 0); }
    if (st.artKey && st.artKey !== coverKey) {
      coverKey = st.artKey;
      coverUrl = '';
      try { coverUrl = String(A.mediaCover ? A.mediaCover() : '') || ''; } catch (e) {}
      if (!/^(data:image\/|https:\/\/)/.test(coverUrl)) coverUrl = '';
    }
    box.innerHTML = '';
    var head = el('div', 'head', box);
    el('span', 'dot', head);
    el('span', 'name', head, 'Spotify');
    el('span', 'stamp', head, held ? 'Pausad av O.R.T.I.' : st.playing ? 'Spelar' : 'Pausad');
    var body = el('div', 'body', box);
    var art = el('div', 'art', body);
    if (coverUrl) { var img = el('img', '', art); img.src = coverUrl; img.alt = ''; }
    var info = el('div', 'info', body);
    el('div', 'title', info, st.title);
    el('div', 'artist', info, st.artist || st.album || '');
    if (st.duration > 0) {
      var pos = Math.min(st.position || 0, st.duration);
      var bar = el('div', 'bar', info), fill = el('div', 'fill', bar);
      fill.style.width = Math.round(100 * pos / st.duration) + '%';
      el('div', 'times', info, mmss(pos) + ' / ' + mmss(st.duration));
    }
    var eq = el('div', 'eq', body);   // små staplar som följer musiken (när nivån går att läsa)
    for (var i = 0; i < 5; i++) el('i', '', eq);
    setClass(box, 'paused', !st.playing);
    setClass(box, 'live', levelsOk && st.playing);
  }

  /** Kalendern (kalender.js) går inte ner under rutan när den syns. */
  function relayout() { if (window.Kalender && Kalender.render) try { Kalender.render(); } catch (e) {} }

  // MARK: - Ringen som följer musiken

  function ring() {
    var want = ringOn() && playing() && !document.hidden && A && A.musicMeter;
    if (want && meter !== 'ok') {
      try { meter = String(A.musicMeter(true)); } catch (e) { meter = 'error:bryggan'; }
    } else if (!want && meter === 'ok') {
      try { A.musicMeter(false); } catch (e) {}
      meter = '';
    }
    if (want && meter === 'ok') { build(); if (!raf) raf = requestAnimationFrame(frame); }
  }

  function build() {
    if (canvas) return;
    var root = document.getElementById('stage') || document.body;
    canvas = el('canvas', 'spotify-ring', root);
    canvas.width = 720; canvas.height = 720;
    g = canvas.getContext('2d');
    glow = el('div', 'spotify-glow', root);
  }

  /** Mitten att rita runt: klockan när den syns, annars skärmens mitt (som O.R.T.I.:s vågform i orti.js). */
  function center() {
    var c = document.getElementById('clock'), s = document.getElementById('stage');
    var saver = document.querySelector('#hud.on, #saver.on, #ambient.on');
    if (c && s && c.offsetWidth && !saver) {
      var r = c.getBoundingClientRect(), q = s.getBoundingClientRect(), k = q.width / 1920;
      if (r.width) return [(r.left + r.width / 2 - q.left) / k, (r.top + r.height / 2 - q.top) / k];
    }
    return [960, 470];
  }

  var lastFrame = 0;
  function frame(now) {
    raf = 0;
    var go = ringOn() && playing() && meter === 'ok' && !document.hidden;
    if (now - lastFrame < 32 && go) { raf = requestAnimationFrame(frame); return; }   // 30 bilder/s räcker
    lastFrame = now;
    var x = null;
    if (go) { try { x = JSON.parse(A.musicLevels() || 'null'); } catch (e) { x = null; } }
    var fresh = !!(x && x.age >= 0 && x.age < 500 && x.b);
    if (fresh && x.l > 0.02) lastLevelAt = Date.now();
    var ok = fresh && Date.now() - lastLevelAt < 4000;   // tyst i fyra sekunder: nivån går inte att läsa (eller tyst låt)
    if (ok !== levelsOk) { levelsOk = ok; if (box) setClass(box, 'live', ok && st && st.playing); }
    var target = ok ? x.l : 0, bands = ok ? x.b : [];
    lv += (target - lv) * (target > lv ? 0.6 : 0.18);
    for (var i = 0; i < 24; i++) {
      var b = bands[i] || 0;
      smooth[i] = (smooth[i] || 0) + (b - (smooth[i] || 0)) * (b > (smooth[i] || 0) ? 0.55 : 0.2);
    }
    draw(now);
    if (box && levelsOk) {   // rutans staplar: samma band som ringen
      var bars = box.querySelectorAll('.eq i'), pick = [1, 4, 8, 13, 18];
      for (var j = 0; j < bars.length; j++) bars[j].style.height = Math.round(4 + 28 * (smooth[pick[j]] || 0)) + 'px';
    }
    // O.R.T.I.-skärmsläckarna (ortihud.js) pulserar med musiken när O.R.T.I. inte talar.
    var talking = (' ' + document.body.className + ' ').indexOf(' orti-talk ') >= 0;
    if (!talking && window.OrtiSaver && OrtiSaver.level) OrtiSaver.level(lv);
    // Kvar så länge något syns; sedan tonas allt bort.
    if (go || lv > 0.01) raf = requestAnimationFrame(frame);
    else clear();
  }

  /** Kontrollrum v5 med atomen: musiken går till kärnan (karna.js), ringen ritas inte (den skulle täcka tiden och
   *  datumet på ringarna). Inte när en skärmsläckare syns, där ringen följer mitten som förut. */
  function core() {
    return window.OrtiKarna && OrtiKarna.music && (' ' + document.body.className + ' ').indexOf(' v5 ') >= 0
      && !document.querySelector('#hud.on, #saver.on, #ambient.on');
  }

  function draw(t) {
    if (!g) return;
    var talking = (' ' + document.body.className + ' ').indexOf(' orti-talk ') >= 0;
    if (core()) {
      g.clearRect(0, 0, 720, 720);
      glow.style.opacity = '0';
      // Basen ger slaget, hela nivån resten. O.R.T.I.:s röst går före (karna.js tar bara musiken i vila).
      var bass = ((smooth[0] || 0) + (smooth[1] || 0) + (smooth[2] || 0)) / 3;
      OrtiKarna.music(talking || !levelsOk ? 0 : Math.min(1, 0.55 * bass + 0.45 * lv));
      return;
    }
    var c = center();
    canvas.style.left = (c[0] - 360) + 'px';
    canvas.style.top = (c[1] - 360) + 'px';
    glow.style.left = (c[0] - 300) + 'px';
    glow.style.top = (c[1] - 300) + 'px';
    g.clearRect(0, 0, 720, 720);
    if (talking || !levelsOk) { glow.style.opacity = '0'; return; }   // O.R.T.I.:s egen vågform har företräde
    // 72 staplar runt klockan: banden speglade, basen nedtill och högt upp, diskanten på sidorna.
    var n = 72, r0 = 252;
    g.lineCap = 'round';
    for (var k = 0; k < n; k++) {
      var half = k < n / 2 ? k : n - 1 - k, band = Math.min(23, Math.floor(half / (n / 2) * 24));
      var v = smooth[band] || 0, len = 3 + v * 46;
      var ang = (k / n) * Math.PI * 2 + Math.PI / 2, ca = Math.cos(ang), sa = Math.sin(ang);
      g.strokeStyle = 'rgba(172, 208, 225, ' + (0.25 + 0.7 * v).toFixed(2) + ')';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(360 + ca * r0, 360 + sa * r0);
      g.lineTo(360 + ca * (r0 + len), 360 + sa * (r0 + len));
      g.stroke();
    }
    // Ringen som slår med basen.
    g.beginPath();
    g.arc(360, 360, r0 - 14, 0, Math.PI * 2);
    g.lineWidth = 1.5 + 6 * lv;
    g.strokeStyle = 'rgba(236, 246, 251, ' + (0.15 + 0.6 * lv).toFixed(2) + ')';
    g.stroke();
    glow.style.opacity = (0.08 + 0.5 * lv).toFixed(2);
  }

  function clear() {
    if (g) g.clearRect(0, 0, 720, 720);
    if (window.OrtiKarna && OrtiKarna.music) OrtiKarna.music(0);
    if (glow) glow.style.opacity = '0';
    if (window.OrtiSaver && OrtiSaver.level && (' ' + document.body.className + ' ').indexOf(' orti-talk ') < 0) OrtiSaver.level(0);
    lv = 0;
  }

  // MARK: - O.R.T.I.: pausa för en påminnelse och fortsätt efteråt

  /** Pausar Spotify om det spelar och påminnelser får pausa. true när den pausades (då ska release() anropas efteråt). */
  function hold(tag) {
    if (!meetOn() || !playing() || !A || !A.mediaControl) return false;
    var ok = false;
    try { ok = !!A.mediaControl('pause'); } catch (e) {}
    if (!ok) return false;
    held = {tag: tag || 'orti', at: Date.now(), key: st && st.artKey};
    lastPlay = Date.now();
    clearTimeout(heldTimer);
    heldTimer = setTimeout(function () { release(tag); }, 90000);   // säkerhet: aldrig tyst längre än en och en halv minut
    st.playing = false;
    render();
    return true;
  }

  /** Fortsätter musiken om O.R.T.I. pausade den och ingen annan har rört den sedan dess. */
  function release(tag) {
    if (!held || (tag && held.tag !== tag)) return;
    var h = held;
    held = null;
    lastPlay = Date.now();
    clearTimeout(heldTimer);
    var now = read();
    if (now && now.active && !now.playing && (!h.key || now.artKey === h.key)) {
      try { A.mediaControl('play'); } catch (e) {}
    }
    setTimeout(poll, 800);
  }

  // MARK: - Inställningar (Hemskärm)

  function settingRows() {
    if (!supported()) {
      return [{label: 'Spotify-ruta', value: 'Kräver appen 1.8', step: function () {}}];
    }
    var s = st || read() || {}, rows = [];
    var perm = s.perm === false ? ' (behöver behörighet)' : '';
    rows.push({label: 'Spotify-ruta' + perm, toggle: boxOn(), step: function () { setPref('box', !boxOn()); render(); }});
    var rv = !ringOn() ? null : meter === 'perm' ? 'På · behöver ljudbehörighet' : /^error/.test(meter) ? 'På · ljudet går inte att läsa'
      : meter === 'ok' && playing() && !levelsOk ? 'På · ingen ljudnivå än' : null;
    rows.push(rv ? {label: 'Ringen följer musiken', value: rv, step: function () { setPref('ring', !ringOn()); ring(); }}
      : {label: 'Ringen följer musiken', toggle: ringOn(), step: function () { setPref('ring', !ringOn()); ring(); }});
    rows.push({label: 'Pausa musiken för möten', toggle: meetOn(), step: function () { setPref('meeting', !meetOn()); }});
    return rows;
  }

  // MARK: - Start

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { meter = ''; clear(); return; }   // appen stoppar mätaren när Kontor inte syns
    poll();
  });
  if (supported()) setTimeout(poll, 1500);

  return {
    playing: playing, hold: hold, release: release, settingRows: settingRows, supported: supported,
    /** OK på Spotify-rutan (O.R.T.I. Office): pausar eller spelar. */
    toggle: function () {
      if (!A || !A.mediaControl) return false;
      var p = playing();
      try { A.mediaControl(p ? 'pause' : 'play'); } catch (e) { return false; }
      setTimeout(poll, 600);
      return true;
    },
    /** Överkanten på rutan i scenens punkter (kalender.js stannar ovanför), 0 när den inte syns. */
    top: function () {
      if (!box) return 0;
      var s = document.getElementById('stage'), q = s ? s.getBoundingClientRect() : null, r = box.getBoundingClientRect();
      return q && q.width ? Math.round((r.top - q.top) / (q.width / 1920)) : 0;
    },
    /** För tester och felsökning. */
    state: function () { return {st: st, meter: meter, levelsOk: levelsOk, held: held}; },
    /** Musikens band just nu (samma utjämnade 24 band som ringen), för ugglan (kontor/uggla.js). ok = false: nivån går
     *  inte att läsa (ingen mätare, tyst i 4 s), då rör sig ugglan i sitt dekorativa reservläge. Läser bara, mäter inget. */
    levels: function () { return {ok: levelsOk && playing(), level: lv, bands: levelsOk ? smooth : null}; }
  };
})();
