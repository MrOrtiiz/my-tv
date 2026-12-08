/*
 * Paddan (Abilia-plattan hemma, Android 10, pekskärm): det som skiljer från The Frame. Läses efter tv/config.js, bara där.
 * Paddan hör till Hemma och läser tv/ (android/index.html: PROFILE 'padda' → DIR 'tv/'), så allt annat är samma kod som
 * på The Frame. Paddan styr hela huset: O.R.T.I. Hem (tv/hemstyr.js, Home Assistant) laddas bara här och visas vid start.
 *
 *  - O.R.T.I. Hem öppnas när appen startar; "My TV ›" visar hemskärmen och knappen O.R.T.I. HEM tar fram panelen igen.
 *  - Home Assistant: adressen är förifylld (http://192.168.86.44, hemnätet); token skickas från O.R.T.I. Connect
 *    (System → Integrationer → Koppla Home Assistant) och sparas bara på plattan. Inga nycklar i repot.
 *  - Första starten: skärmsläckaren blir Command Center Hemma ('hem'), som visar husets läge.
 *  - Inget intro: videon är för tung för plattan (Hemskärm → Visa introt = aldrig, om inget annat valts på plattan).
 *  - Kontrollrum v5 Superlätt (2026-12-08): v5 med atomen som överallt, men grafiken 'lite' (holo4.js): 5 bilder/s,
 *    inga ringar, svep, pulser, skuggor, oskärpa eller CSS-animationer, och inga festpartiklar (festive.js). Vanliga v5
 *    är för tungt för plattan (PowerVR SGX, WebView 81: 40 s till första bilden). Grafiken går att byta på plattan.
 *  - Skärmen hålls vaken medan appen syns (FMTVAndroid.keepScreenOn).
 *  - Pekskärm: en tryckning väljer och öppnar (som pekaren på LG), ett svep flyttar markeringen som pilarna.
 * ES5.
 */
(function (c) {
  if (!c) return;
  c.hemstyr = true;
  c.lagesfarg = true;   // ugglans läge som färg i första ringen, ingen lägestext (tv/uggla.js; samma som grenen lagesfarg)
  c.tvName = 'Paddan';   // namnet i O.R.T.I. Connect (tv/koppla.js)
  var HASS_URL = 'http://192.168.86.44';

  // Nyaste koden även utan omstart: när appen kommer tillbaka och sidan är äldre än en timme laddas den om.
  var loadedAt = Date.now();
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Date.now() - loadedAt > 3600000) location.reload();
  });

  function ls(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  document.addEventListener('DOMContentLoaded', function () {
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'hemstyr.css'; document.head.appendChild(l);
    var s = document.createElement('script'); s.src = 'hemstyr.js'; s.onload = ready; document.body.appendChild(s);
  });

  function ready() {
    // Förval första gången (ändras sedan på plattan som vanligt).
    try {
      if (typeof Prefs !== 'undefined') {
        if (Prefs.hass && !String(Prefs.hass('url', '') || '').trim()) Prefs.set('hass.url', HASS_URL);
        if (!ls('padda.init')) { Prefs.set('saver', 'hem'); lsSet('padda.init', '1'); }
        // intro.js läser valet innan den här filen laddas: gäller från nästa start.
        var raw = {};
        try { raw = JSON.parse(ls('fmtv.prefs') || '{}') || {}; } catch (e) {}
        if (raw.introNar === undefined) Prefs.set('introNar', 'aldrig');
        // v5 Superlätt: grafiken 'lite' en gång (sedan som plattan väljer, Hemskärm → Grafik).
        if (!ls('padda.v5lite')) { Prefs.set('holoQuality', 'lite'); lsSet('padda.v5lite', '1'); }
        // Ugglan i mitten en gång (sedan som plattan väljer, Hemskärm → Utseende → Assistenten).
        if (!ls('padda.uggla')) { Prefs.set('orti.visas', 'uggla'); lsSet('padda.uggla', '1'); }
      }
    } catch (e) {}
    try { if (window.FMTVAndroid && FMTVAndroid.keepScreenOn) FMTVAndroid.keepScreenOn(true); } catch (e) {}

    var b = document.createElement('div');
    b.id = 'hemstyr-open';
    b.textContent = 'O.R.T.I. HEM';
    b.onclick = function (e) { if (e) e.stopPropagation(); if (window.HemStyr) HemStyr.open(); };
    document.body.appendChild(b);

    // O.R.T.I. Connect (tv/koppla.js): QR-koden och kopplingskoden för mobilen. Ett tryck var som helst stänger fönstret.
    var k = document.createElement('div');
    k.id = 'connect-open';
    k.textContent = 'O.R.T.I. CONNECT';
    k.onclick = function (e) { if (e) e.stopPropagation(); if (window.Koppla) Koppla.open(); };
    document.body.appendChild(k);
    k.style.right = (40 + b.offsetWidth + 24) + 'px';
    document.addEventListener('click', function (e) {
      var t = e.target;
      while (t && t.id !== 'koppla') t = t.parentNode;
      if (t && window.Koppla && Koppla.isOpen()) Koppla.close();
    }, false);

    // Introt (intro.js) spelas först; panelen öppnas när det är klart.
    setTimeout(function () { if (window.HemStyr) HemStyr.open(); }, 5000);
  }

  // Svep: riktningen flyttar markeringen på hemskärmen (inte i panelen, där rullar man).
  var KEYS = {left: 37, up: 38, right: 39, down: 40};
  function press(code) {
    var t = document.activeElement || document.body;
    var types = ['keydown', 'keyup'];
    for (var i = 0; i < types.length; i++) {
      var e = document.createEvent('Event');
      e.initEvent(types[i], true, true);
      try { Object.defineProperty(e, 'keyCode', {get: function () { return code; }}); } catch (x) { e.keyCode = code; }
      try { Object.defineProperty(e, 'which', {get: function () { return code; }}); } catch (x) {}
      t.dispatchEvent(e);
    }
  }
  function scrolls(node, vertical) {
    for (var n = node; n && n !== document.body && n.nodeType === 1; n = n.parentNode) {
      var cs = getComputedStyle(n), o = vertical ? cs.overflowY : cs.overflowX;
      if ((o === 'auto' || o === 'scroll') && (vertical ? n.scrollHeight > n.clientHeight : n.scrollWidth > n.clientWidth)) return true;
    }
    return false;
  }
  var t0 = null;
  document.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) { t0 = null; return; }
    t0 = {x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now()};
  }, true);
  document.addEventListener('touchend', function (e) {
    if (!t0 || !e.changedTouches.length) return;
    var dx = e.changedTouches[0].clientX - t0.x, dy = e.changedTouches[0].clientY - t0.y, ms = Date.now() - t0.at;
    t0 = null;
    if (window.HemStyr && HemStyr.isOpen()) return;
    if (ms > 900 || Math.max(Math.abs(dx), Math.abs(dy)) < 70) return;
    if (scrolls(e.target, Math.abs(dy) > Math.abs(dx))) return;
    if (Math.abs(dx) > Math.abs(dy)) press(dx > 0 ? KEYS.right : KEYS.left);
    else press(dy > 0 ? KEYS.down : KEYS.up);
  }, true);
})(window.CONFIG);
