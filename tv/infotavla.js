/*
 * Infotavlan: skärmsläckaren som samlar det man vill se i förbifarten (Hemskärm → Skärmsläckare: Infotavlan, 2027-01-01,
 * Yuris ja på förslaget efter en film om en tv som infotavla). Klockan, vädret nu och tre dagar, det som är på gång i
 * kalendern, temperaturen inne, solen och månen, och det som spelas i huset.
 *
 *   väder     Data.weather (Open-Meteo, samma som startsidan)
 *   på gång   Kalender.next (samma kalendrar som i kalenderrutan; utan länk syns ingen rubrik)
 *   inne      temperatursensorer och termostater i Home Assistant (hass.js), med fukt när samma givare har det
 *   spelas    en högtalare som spelar i Home Assistant (tv-apparater räknas inte)
 *   månen     räknas ut här ur datumet
 *
 * Bara riktiga värden: saknas något visas inte den delen. Ringer det på dörren lägger dorrklocka.js sin bild överst till
 * vänster, där musiken annars står. Allt glider några pixlar på tio minuter mot inbränning. Ingen canvas, ES5.
 */
var InfoTavla = (function () {
  'use strict';

  var DAGAR = ['Söndag', 'Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag'];
  var KORT = ['sön', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör'];
  var MANADER = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
  var FASER = ['nymåne', 'tilltagande skära', 'tilltagande halvmåne', 'tilltagande måne', 'fullmåne', 'avtagande måne', 'avtagande halvmåne', 'avtagande skära'];
  var MAX_RUM = 4, MAX_HANDELSER = 4;
  // Givare som mäter en apparat, inte ett rum
  var APPARAT = /cpu|processor|disk|ssd|nvme|batter|kyl|frys|ugn|dator|nas\b|unifi|switch|gateway|router|server|skrivare|vatten|utomhus|\bute\b|outdoor|outside|chip|device[ _]temp/i;
  var root = null, flytt = null, e = {}, on = false, timer = 0, lyssnar = false;

  function el(tag, cls, parent, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ms) { var d = new Date(ms); return two(d.getHours()) + ':' + two(d.getMinutes()); }
  function satt(n, t) { if (n.textContent !== t) n.textContent = t; }
  function syns(n, ja) { var v = ja ? '' : 'none'; if (n.style.display !== v) n.style.display = v; }
  function grader(v) { return Data.degrees(v).replace('-', '−'); }

  // MARK: - Väderbilderna

  var MOLN = '<path d="M22 62a15 15 0 0 1 1-30 22 22 0 0 1 42-4 17 17 0 0 1 4 34z" fill="#E4ECF5"/>';
  function sol(x, y, r) {
    var s = '<g stroke="#FFD26A" stroke-width="4" stroke-linecap="round"><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#FFD26A"/>';
    for (var i = 0; i < 8; i++) {
      var c = Math.cos(i * Math.PI / 4), q = Math.sin(i * Math.PI / 4);
      s += '<path d="M' + (x + c * (r + 7)).toFixed(1) + ' ' + (y + q * (r + 7)).toFixed(1) + 'L' + (x + c * (r + 14)).toFixed(1) + ' ' + (y + q * (r + 14)).toFixed(1) + '"/>';
    }
    return s + '</g>';
  }
  function mane(k) { return '<path transform="' + k + '" d="M56 16a30 30 0 1 0 18 46 26 26 0 0 1-18-46z" fill="#F3E7C0"/>'; }
  function prickar(f) { return '<g fill="' + f + '"><circle cx="30" cy="74" r="4"/><circle cx="46" cy="82" r="4"/><circle cx="62" cy="74" r="4"/></g>'; }
  var STRECK = '<path d="M32 70l-5 13M48 70l-5 13M64 70l-5 13" stroke="#8FC1F5" stroke-width="5" stroke-linecap="round"/>';
  var BILD = {
    sunny: sol(45, 45, 18), clear_night: mane(''),
    partly_cloudy_day: sol(62, 28, 12) + MOLN, partly_cloudy_night: mane('translate(36 -2) scale(.55)') + MOLN,
    cloud: MOLN, foggy: MOLN + '<path d="M20 74h50M28 84h34" stroke="#B9C6D8" stroke-width="5" stroke-linecap="round"/>',
    snowflake: MOLN + prickar('#CFE2FF'), rainy: MOLN + STRECK,
    thunderstorm: MOLN + '<path d="M48 64L38 78h9l-4 11 13-15h-9l5-10z" fill="#FFD26A"/>'
  };
  function ikon(n, kod, dag) {
    var k = Data.symbol(kod, dag);
    if (n.getAttribute('data-k') === k) return;
    n.setAttribute('data-k', k);
    n.innerHTML = '<svg viewBox="0 0 92 92">' + (BILD[k] || MOLN) + '</svg>';
  }

  // MARK: - Uppbyggnad

  function build() {
    root = el('div', '', document.body);
    root.id = 'infotavla';
    flytt = el('div', 'i-flytt', root);
    e.spelas = el('div', 'i-box i-spelas', flytt);
    e.var_ = el('h2', '', e.spelas); e.lat = el('div', 'i-kapa', e.spelas); e.artist = el('div', 'i-svag i-kapa', e.spelas);
    var m = el('div', 'i-mitt', flytt);
    e.klocka = el('div', 'i-klocka', m); e.datum = el('div', 'i-datum', m);
    e.nu = el('div', 'i-nu', m);
    e.ikon = el('span', 'i-ikon', e.nu); e.temp = el('b', '', e.nu);
    var t = el('div', '', e.nu); e.lage = el('div', '', t); e.spann = el('div', 'i-svag', t);
    e.dagar = el('div', 'i-dagar', m);
    e.gang = el('div', 'i-box i-gang', flytt); el('h2', '', e.gang, 'På gång'); e.handelser = el('div', '', e.gang);
    e.inne = el('div', 'i-box i-inne', flytt); el('h2', '', e.inne, 'Inne'); e.rum = el('div', '', e.inne);
    e.himmel = el('div', 'i-box i-himmel', flytt); el('h2', '', e.himmel, 'Himlen');
    e.upp = himmelrad('Solen upp '); e.ner = himmelrad('Solen ner '); e.manen = himmelrad('Månen ');
  }
  function himmelrad(t) { var r = el('div', '', e.himmel); el('span', 'i-svag', r, t); return el('span', '', r); }

  // MARK: - Värdena

  /** Månens fas ur datumet (synodisk månad från nymånen 6 jan 2000 18:14 UTC): 0 = nymåne, 4 = fullmåne. */
  function manfas(ms) {
    var M = 29.530588853, a = ((ms - Date.UTC(2000, 0, 6, 18, 14)) / 86400000) % M;
    if (a < 0) a += M;
    return Math.floor(a / M * 8 + 0.5) % 8;
  }

  function namn(s) { return String((s.attributes && s.attributes.friendly_name) || s.entity_id); }
  /** "Vardagsrum temperatur" och "Vardagsrum luftfuktighet" blir samma namn. */
  function rumsnamn(t) {
    return t.replace(/\b(temperature?n?|temperatur(en)?|luftfuktighet(en)?|humidity|fuktighet|termostat|thermostat)\b/ig, '').replace(/\s+/g, ' ').replace(/^[\s\-–:]+|[\s\-–:]+$/g, '');
  }
  function tal(v) { var n = parseFloat(v); return isNaN(n) ? null : n; }

  /** Rummen med temperatur: [{namn, temp, fukt}]. Ett rum som har både termostat och givare kommer bara en gång. */
  function rum() {
    var alla = window.Hass && Hass.status() === 'ok' ? Hass.all() : [], fukt = {}, ut = [], sett = {}, i, s, a, n, t;
    for (i = 0; i < alla.length; i++) {
      s = alla[i]; a = s.attributes || {};
      if (/^sensor\./.test(s.entity_id) && a.device_class === 'humidity' && tal(s.state) !== null) fukt[rumsnamn(namn(s)).toLowerCase()] = tal(s.state);
    }
    for (i = 0; i < alla.length; i++) {
      s = alla[i]; a = s.attributes || {}; t = null;
      if (/^sensor\./.test(s.entity_id) && a.device_class === 'temperature') t = tal(s.state);
      else if (/^climate\./.test(s.entity_id)) t = tal(a.current_temperature);
      if (t === null || APPARAT.test(namn(s) + ' ' + s.entity_id.replace(/_/g, ' '))) continue;
      if (/F/.test(a.unit_of_measurement || '')) t = (t - 32) * 5 / 9;
      n = rumsnamn(namn(s)); if (!n || sett[n.toLowerCase()]) continue;
      sett[n.toLowerCase()] = true;
      var f = fukt[n.toLowerCase()]; if (f === undefined) f = tal(a.current_humidity);
      ut.push({namn: n, temp: t, fukt: f});
    }
    function plats(r) { return /vardagsrum/i.test(r.namn) ? 0 : /kök/i.test(r.namn) ? 1 : /sov/i.test(r.namn) ? 2 : 3; }
    ut.sort(function (x, y) { return plats(x) - plats(y) || (x.namn < y.namn ? -1 : 1); });
    return ut.slice(0, MAX_RUM);
  }

  /** Högtalaren som spelar just nu; tv-apparaterna räknas inte (de syns ju). */
  function musik() {
    var alla = window.Hass && Hass.status() === 'ok' ? Hass.all() : [];
    for (var i = 0; i < alla.length; i++) {
      var s = alla[i], a = s.attributes || {};
      if (/^media_player\./.test(s.entity_id) && s.state === 'playing' && a.media_title && a.device_class !== 'tv' && !/\btv\b|frame/i.test(namn(s))) return s;
    }
    return null;
  }

  function dagnamn(ms) {
    var d = new Date(ms), n = new Date(), dagar = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 86400000);
    return dagar <= 0 ? 'I dag' : dagar === 1 ? 'I morgon' : DAGAR[d.getDay()].slice(0, KORT[d.getDay()].length);
  }

  function klocka() {
    var d = new Date();
    satt(e.klocka, two(d.getHours()) + ':' + two(d.getMinutes()));
    satt(e.datum, DAGAR[d.getDay()] + ' ' + d.getDate() + ' ' + MANADER[d.getMonth()]);
  }

  function rita() {
    if (!on) return;
    klocka();
    var i, r, w = typeof Data !== 'undefined' ? Data.weather : null, natt = typeof Data !== 'undefined' && Data.isNight(Date.now());
    root.className = 'on' + (natt ? ' natt' : '');

    syns(e.nu, !!w); syns(e.dagar, !!w); syns(e.upp.parentNode, !!(w && w.sunrise)); syns(e.ner.parentNode, !!(w && w.sunset));
    if (w) {
      ikon(e.ikon, w.code, w.isDay); satt(e.temp, grader(w.temp)); satt(e.lage, Data.condition(w.code, w.isDay));
      satt(e.spann, 'Högst ' + grader(w.max) + ', lägst ' + grader(w.min));
      if (w.sunrise) satt(e.upp, hm(w.sunrise)); if (w.sunset) satt(e.ner, hm(w.sunset));
      var dag = (w.days || []).slice(0, 3);
      while (e.dagar.childNodes.length > dag.length) e.dagar.removeChild(e.dagar.lastChild);
      for (i = 0; i < dag.length; i++) {
        r = e.dagar.childNodes[i];
        if (!r) { r = el('div', '', e.dagar); el('b', '', r); el('span', 'i-ikon', r); el('span', '', r); el('span', 'i-svag', r); }
        satt(r.childNodes[0], KORT[new Date(dag[i].at).getDay()]); ikon(r.childNodes[1], dag[i].code, true);
        satt(r.childNodes[2], grader(dag[i].max)); satt(r.childNodes[3], grader(dag[i].min));
      }
    }
    satt(e.manen, FASER[manfas(Date.now())]);

    var h = window.Kalender && Kalender.shown() ? Kalender.next(MAX_HANDELSER) : [];
    syns(e.gang, h.length > 0); e.handelser.innerHTML = '';
    for (i = 0; i < h.length; i++) {
      r = el('div', 'i-handelse', e.handelser);
      el('span', 'i-svag', r, !h[i].allDay && h[i].start <= Date.now() ? 'Nu' : dagnamn(h[i].start) + (h[i].allDay ? '' : ' ' + hm(h[i].start)));
      el('span', 'i-kapa', r, h[i].title);
    }

    var l = rum();
    syns(e.inne, l.length > 0); e.rum.innerHTML = '';
    for (i = 0; i < l.length; i++) {
      r = el('div', 'i-rum', e.rum);
      el('span', 'i-kapa', r, l[i].namn); el('b', '', r, l[i].temp.toFixed(1).replace('.', ',').replace('-', '−') + '°');
      el('span', 'i-svag', r, l[i].fukt === null || l[i].fukt === undefined ? '' : Math.round(l[i].fukt) + ' % fukt');
    }

    var m = musik();
    syns(e.spelas, !!m);
    if (m) { satt(e.var_, 'Spelas: ' + namn(m)); satt(e.lat, String(m.attributes.media_title)); satt(e.artist, String(m.attributes.media_artist || m.attributes.app_name || '')); }

    // Mot inbränning: ±16 × 9 px på tio minuter
    var f = 2 * Math.PI * (Date.now() / 1000 % 600) / 600, tr = 'translate(' + Math.round(16 * Math.sin(f)) + 'px,' + Math.round(9 * Math.sin(2 * f + 0.7)) + 'px)';
    flytt.style.webkitTransform = flytt.style.transform = tr;
  }

  // MARK: - Visa och dölj (home.js showExtra/hideExtra)

  function show() {
    if (on) return true;
    if (!root) build();
    on = true;
    if (window.Hass) { if (!lyssnar) { lyssnar = true; Hass.onChange(rita); } Hass.start(); }
    rita();
    clearInterval(timer);
    timer = setInterval(rita, 5000);
    return true;
  }
  function hide() {
    if (!on) return;
    on = false;
    clearInterval(timer);
    root.className = root.className.replace(/\bon\b/, '');
    if (window.Hass) Hass.stop();
  }

  return {show: show, hide: hide, isOn: function () { return on; }, manfas: manfas, rum: rum};
})();
