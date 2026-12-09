/*
 * Skärmsläckaren Barnen (2026-12-09): bilderna på barnen i helskärm, en i taget, med klockan och datumet.
 *
 *   bilder    Ligger i Home Assistant, aldrig i repot (det är publikt): Media → Lokala media → mappen "Barnen"
 *             (i Home Assistant /media/Barnen). Undermappar tas med, ett steg ner. Bilderna stannar i hemnätet.
 *   koppling  Samma Home Assistant och token som Command Center och O.R.T.I. Hem (hass.js, Prefs 'hass.url'/'hass.token').
 *             media_source/browse_media listar mappen, media_source/resolve_media ger en signerad adress per bild
 *             (giltig i 24 h). Listan hämtas igen var 30:e minut, så nya bilder kommer med av sig själva.
 *   visning   Blandad ordning, en ny bild var 12:e sekund, mjuk toning (bara opacitet: Paddans grafik är svag).
 *             Liggande bilder fyller skärmen, stående visas hela på mörk botten.
 *   utan HA   Saknas adress eller token visas inget val; går mappen inte att läsa visas en kort rad om varför.
 *
 * Ligger över hela fönstret (position: fixed), så den fyller även Paddans högre skärm. ES5.
 */
var BarnSaver = (function () {
  'use strict';
  var FOLDER = 'media-source://media_source/local/Barnen';
  var EVERY = 12000, REFRESH = 1800000, EXPIRES = 86400;
  var MONTHS = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
  var DAYS = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];

  var root = null, layers = [], front = 0, clockEl = null, dateEl = null, noteEl = null;
  var on = false, ids = [], order = [], pos = 0, urls = {}, loadedAt = 0;
  var tick = 0, clockTimer = 0, waitTimer = 0, waited = 0, first = true;

  function hasHass() { return !!(window.Hass && Hass.configured && Hass.configured()); }

  function build() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'barnsaver';
    for (var i = 0; i < 2; i++) {
      var l = document.createElement('div');
      l.className = 'bs-photo';
      root.appendChild(l);
      layers.push(l);
    }
    var shade = document.createElement('div'); shade.className = 'bs-shade'; root.appendChild(shade);
    var c = document.createElement('div'); c.className = 'bs-clock';
    clockEl = document.createElement('div'); clockEl.className = 'bs-time'; c.appendChild(clockEl);
    dateEl = document.createElement('div'); dateEl.className = 'bs-date'; c.appendChild(dateEl);
    noteEl = document.createElement('div'); noteEl.className = 'bs-note'; c.appendChild(noteEl);
    root.appendChild(c);
    document.body.appendChild(root);
  }

  function two(n) { return n < 10 ? '0' + n : '' + n; }
  function drawClock() {
    var d = new Date();
    clockEl.textContent = two(d.getHours()) + ':' + two(d.getMinutes());
    var day = DAYS[d.getDay()];
    dateEl.textContent = day.charAt(0).toUpperCase() + day.slice(1) + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
  }
  function note(t) { if (noteEl) noteEl.textContent = t || ''; }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /** Bilderna i mappen och dess undermappar (ett steg ner). done(fel, [media_content_id]). */
  function list(done) {
    Hass.request({type: 'media_source/browse_media', media_content_id: FOLDER}, function (err, res) {
      if (err || !res) { done(err || 'fel'); return; }
      var out = [], dirs = [], kids = res.children || [];
      for (var i = 0; i < kids.length; i++) {
        if (kids[i].media_class === 'image' || /^image\//.test(kids[i].media_content_type || '')) out.push(kids[i].media_content_id);
        else if (kids[i].can_expand) dirs.push(kids[i].media_content_id);
      }
      var left = dirs.length;
      if (!left) { done(null, out); return; }
      for (var d = 0; d < dirs.length; d++) {
        Hass.request({type: 'media_source/browse_media', media_content_id: dirs[d]}, function (e2, r2) {
          var k2 = (!e2 && r2 && r2.children) || [];
          for (var j = 0; j < k2.length; j++) {
            if (k2[j].media_class === 'image' || /^image\//.test(k2[j].media_content_type || '')) out.push(k2[j].media_content_id);
          }
          if (--left === 0) done(null, out);
        });
      }
    });
  }

  /** Den signerade adressen till en bild (sparas i en timme mindre än den gäller). */
  function resolve(id, done) {
    var u = urls[id];
    if (u && u.until > Date.now()) { done(u.url); return; }
    Hass.request({type: 'media_source/resolve_media', media_content_id: id, expires: EXPIRES}, function (err, res) {
      if (err || !res || !res.url) { done(null); return; }
      var url = /^https?:/.test(res.url) ? res.url : Hass.url() + res.url;
      urls[id] = {url: url, until: Date.now() + (EXPIRES - 3600) * 1000};
      done(url);
    });
  }

  function refresh(done) {
    list(function (err, found) {
      if (err) {
        note(/not found|hittades|unknown|invalid/i.test(String(err))
          ? 'Lägg bilder i mappen Barnen under Media i Home Assistant' : 'Kommer inte åt bilderna i Home Assistant');
        if (done) done(false);
        return;
      }
      loadedAt = Date.now();
      ids = found;
      order = shuffle(found.slice());
      pos = 0;
      note(found.length ? '' : 'Mappen Barnen i Home Assistant är tom');
      if (done) done(found.length > 0);
    });
  }

  function next() {
    if (!on) return;
    clearTimeout(tick);
    if (Hass.status() !== 'ok') { whenReady(); return; }   // tappad kontakt: vänta, inga försök varje sekund
    if (!order.length || Date.now() - loadedAt > REFRESH && pos >= order.length) {
      refresh(function (ok) { if (on) tick = setTimeout(next, ok ? 0 : 60000); });
      return;
    }
    if (pos >= order.length) { order = shuffle(ids.slice()); pos = 0; }
    var id = order[pos++];
    resolve(id, function (url) {
      if (!on) return;
      if (!url) { tick = setTimeout(next, 1000); return; }
      var img = new Image();
      var shown = false;
      img.onload = function () {
        if (shown || !on) return;
        shown = true;
        var back = layers[1 - front];
        back.style.backgroundImage = 'url("' + url.replace(/"/g, '%22') + '")';
        var wide = img.naturalWidth >= img.naturalHeight * 1.1;
        back.className = 'bs-photo show ' + (wide ? 'cover' : 'contain');
        layers[front].className = layers[front].className.replace(' show', '');
        front = 1 - front;
        if (first) { first = false; note(''); }
        tick = setTimeout(next, EVERY);
      };
      img.onerror = function () { if (!shown && on) { shown = true; delete urls[id]; tick = setTimeout(next, 1000); } };
      img.src = url;
    });
  }

  /** Väntar på att hass.js ska få kontakt (högst 40 s), sedan första bilden. */
  function whenReady() {
    clearTimeout(waitTimer);
    if (!on) return;
    var st = Hass.status();
    if (st === 'ok') { next(); return; }
    if (st === 'auth') { note('Home Assistant tar inte emot token'); return; }
    if ((waited += 1000) > 40000) { note('Ingen kontakt med Home Assistant'); waited = 0; waitTimer = setTimeout(whenReady, 30000); return; }
    waitTimer = setTimeout(whenReady, 1000);
  }

  function show() {
    if (!hasHass()) return false;
    build();
    on = true; first = true; waited = 0;
    drawClock();
    clockTimer = setInterval(drawClock, 10000);
    if (!order.length) note('Hämtar bilderna …');
    root.className = 'on';
    Hass.start();
    whenReady();
    return true;
  }

  function hide() {
    if (!on) return;
    on = false;
    clearTimeout(tick); clearTimeout(waitTimer); clearInterval(clockTimer);
    if (root) root.className = '';
    for (var i = 0; i < layers.length; i++) { layers[i].className = 'bs-photo'; layers[i].style.backgroundImage = ''; }
    if (window.Hass) Hass.stop();
  }

  return {
    show: show,
    hide: hide,
    isOn: function () { return on; },
    /** Finns som val när Home Assistant är kopplad på TV:n. */
    available: hasHass
  };
})();
