/*
 * My TV på webben: körs först i varje flik (Hemma = tv/, Jobbet = kontor/, IPTV = iptv/), före flikens egna skript.
 * webb/ram.html lägger in den i sidan med window.WEBB = {flik, strom}.
 *
 *  - Lagringen: varje flik får sina egna inställningar (nycklarna får förledet "webb.<flik>:"), så att Hemma och
 *    Jobbet inte skriver över varandra. IPTV-länken, TMDB-nyckeln, Claude-nyckeln, Plex och Stremio delas mellan
 *    flikarna (webb.delat): skrivs de in i en flik finns de i alla.
 *  - Nätet: IPTV-servern och http-adresser går via strömproxyn (proxy/strom), om den är inlagd. En sida på https får
 *    inte hämta http (blandat innehåll), och IPTV-servrar skickar inga CORS-huvuden.
 *  - Pekskärmen: ett svep flyttar markeringen som pilarna, en tryckning väcker skärmen. Musens hjul går upp och ner.
 */
(function () {
  'use strict';

  var W = window.WEBB || {};
  var FLIK = W.flik || 'hemma';
  var PRE = 'webb.' + FLIK + ':';
  var DELAT = 'webb.delat';

  // Hemma på webben har knappen Mobilen (koppla.js: QR-kod och kopplingskod till O.R.T.I. Connect) uppe till höger,
  // som The Frame. tv/home.js visar den bara på The Frame (Tizen-modellen), eller när CONFIG.phoneButton är true:
  // det sätts här när tv/config.js lägger in CONFIG, utan att röra TV-koden. Namnet i kopplingsfönstret blir fliken
  // (samma namn som connect-webb.js ger den i Connect), inte förhandsvisningens låtsasmodell.
  if (FLIK === 'hemma') {
    var cfgObj;
    try {
      Object.defineProperty(window, 'CONFIG', {configurable: true, enumerable: true,
        get: function () { return cfgObj; },
        set: function (v) { cfgObj = v; if (v && typeof v === 'object') { if (v.phoneButton === undefined) v.phoneButton = true; if (!v.tvName) v.tvName = 'My TV Hemma (webb)'; } }});
    } catch (e) {}
  }

  // MARK: - Storleken (WebKit): ramen har sin riktiga storlek och sidan zoomas, men TV-koden ser 1920 × 1080

  var P = null;
  try { P = window.parent !== window ? window.parent : null; if (P) void P.document; } catch (e) { P = null; }
  if (P && P.WEBB_zoomMode) {
    var html = document.documentElement;
    window.WEBB_zoom = function (z) { html.style.zoom = String(z); };
    try { window.WEBB_zoom(P.WEBB_scale ? P.WEBB_scale() : 1); } catch (e) {}
    try {
      Object.defineProperty(window, 'innerWidth', {configurable: true, get: function () { return 1920; }});
      Object.defineProperty(window, 'innerHeight', {configurable: true, get: function () { return 1080; }});
    } catch (e) {}
  }
  // Telefonen: inga mjuka skuggor på det som rör sig (samma lättnad som TV:ar med lite minne, tv.js "flat").
  if (P && P.WEBB_mobil && !/\b(flat|lite)\b/.test(document.documentElement.className)) document.documentElement.className += ' flat';

  // MARK: - Lagringen

  var S = Storage.prototype, rawGet = S.getItem, rawSet = S.setItem, rawDel = S.removeItem;
  var LS = null;
  try { LS = window.localStorage; } catch (e) { LS = null; }

  // Delade fält: lagringsnyckel → {fält i JSON-objektet: namn i webb.delat}. iptv.link är en JSON-sträng.
  var SHARE = {
    'fmtv.prefs': {iptv: 'iptv', tmdbKey: 'tmdb'},
    'fmtv.search': {claude: 'claude', plex: 'plex', stremio: 'stremio'}
  };

  function delat() {
    if (!LS) return {};
    try { return JSON.parse(rawGet.call(LS, DELAT)) || {}; } catch (e) { return {}; }
  }
  function setDelat(d) { try { rawSet.call(LS, DELAT, JSON.stringify(d)); } catch (e) {} }
  function parse(v) { try { return v === null ? null : JSON.parse(v); } catch (e) { return null; } }
  function filled(v) { return v !== undefined && v !== null && v !== ''; }

  /** Det som skrevs: värden in i webb.delat; ett fält som togs bort (fanns förut) tas bort där också. */
  function remember(key, before, after) {
    var d = delat(), changed = false;
    if (key === 'iptv.link') {
      var nb = parse(before), na = parse(after);
      if (filled(na) && d.iptv !== na) { d.iptv = na; changed = true; }
      else if (!filled(na) && filled(nb) && filled(d.iptv)) { delete d.iptv; changed = true; }
    } else {
      var map = SHARE[key], ob = parse(before) || {}, oa = parse(after) || {};
      for (var f in map) {
        var n = map[f];
        if (filled(oa[f])) { if (d[n] !== oa[f]) { d[n] = oa[f]; changed = true; } }
        else if (filled(ob[f]) && filled(d[n])) { delete d[n]; changed = true; }
      }
    }
    if (changed) setDelat(d);
  }

  /** Det som läses: fält som saknas i fliken fylls i från webb.delat. */
  function fillIn(key, v) {
    var d = delat();
    if (key === 'iptv.link') return filled(parse(v)) || !filled(d.iptv) ? v : JSON.stringify(d.iptv);
    var map = SHARE[key], o = parse(v), any = false;
    if (o === null || typeof o !== 'object') o = {};
    for (var f in map) if (!filled(o[f]) && filled(d[map[f]])) { o[f] = d[map[f]]; any = true; }
    return any ? JSON.stringify(o) : v;
  }

  // Utan förled (för mobilvyn, som läser Connects egna nycklar: orti.connect, fmtv.snap).
  window.WEBB_raw = {
    get: function (k) { try { return rawGet.call(LS, k); } catch (e) { return null; } },
    set: function (k, v) { try { rawSet.call(LS, k, v); } catch (e) {} }
  };

  // webb.* är skalets egna (webb.delat, webb.strom, webb.skal): aldrig med förled.
  function own(k) { return k.indexOf('webb.') === 0; }
  function shared(k) { return SHARE.hasOwnProperty(k) || k === 'iptv.link'; }
  function ours(store) { return store === LS || (function () { try { return store === window.sessionStorage; } catch (e) { return false; } })(); }

  S.getItem = function (k) {
    k = String(k);
    if (!ours(this) || own(k)) return rawGet.call(this, k);
    var v = rawGet.call(this, PRE + k);
    return this === LS && shared(k) ? fillIn(k, v) : v;
  };
  S.setItem = function (k, v) {
    k = String(k);
    if (!ours(this) || own(k)) return rawSet.call(this, k, v);
    v = String(v);
    var before = this === LS && shared(k) ? rawGet.call(this, PRE + k) : null;
    rawSet.call(this, PRE + k, v);
    if (this === LS && shared(k)) remember(k, before, v);
  };
  S.removeItem = function (k) {
    k = String(k);
    if (!ours(this) || own(k)) return rawDel.call(this, k);
    var before = this === LS && shared(k) ? rawGet.call(this, PRE + k) : null;
    rawDel.call(this, PRE + k);
    if (this === LS && shared(k)) remember(k, before, null);
  };

  // Paddan på webben (ram.html ?flik=paddan, Yuri 2026-12-18): O.R.T.I. Hem som på plattan. Home Assistant nås utifrån
  // (Nabu Casa, hemma.hass.fjarr) med samma token som TV:arna (webb.valv.hass, från valvet): en sida på https når inte
  // ws://192.168.1.8 i hemnätet. Skrivs in i flikens egna inställningar varje gång fliken startar.
  if (FLIK === 'paddan' && LS) {
    try {
      var hv = parse(rawGet.call(LS, 'webb.valv.hass')) || {}, pk = PRE + 'fmtv.prefs', pp = parse(rawGet.call(LS, pk)) || {};
      var hu = String(hv['hass.fjarr'] || '').trim().replace(/\/+$/, ''), ht = String(hv['hass.token'] || '').trim();
      if (hu && ht && (pp['hass.url'] !== hu || pp['hass.token'] !== ht)) {
        pp['hass.url'] = hu; pp['hass.token'] = ht;
        rawSet.call(LS, pk, JSON.stringify(pp));
      }
    } catch (e) {}
  }

  // Paddan-fliken: O.R.T.I. Hems Anpassa (tv/hemstyr.js, Prefs 'hemstyr.anpassa') är samma som Hemmas, som valvet
  // läser (webb/valv.js HEMMA, hemma.hemstyr.anpassa). Läses därifrån, skrivs dit, och valvet synkas när den sparas.
  if (FLIK === 'paddan' && LS) {
    var HEMP = 'webb.hemma:fmtv.prefs', DELADE = ['hemstyr.anpassa', 'bilder.url', 'gast.namn', 'gast.losen', 'hus.mobler', 'hus.sparade', 'lista.url', 'lista.key'];   // + bildspelets adress (2026-12-18), gäst-wifi, möblerna på husritningen (2026-12-19)
    var getP = S.getItem, setP = S.setItem;
    S.getItem = function (k) {
      var v = getP.call(this, k);
      if (this !== LS || String(k) !== 'fmtv.prefs') return v;
      try {
        var hp = parse(rawGet.call(LS, HEMP)) || {}, o = parse(v) || {};
        DELADE.forEach(function (ANP) { if (hp[ANP] !== undefined) o[ANP] = hp[ANP]; else delete o[ANP]; });
        return JSON.stringify(o);
      } catch (e) { return v; }
    };
    S.setItem = function (k, v) {
      setP.call(this, k, v);
      if (this !== LS || String(k) !== 'fmtv.prefs') return;
      try {
        var o = parse(String(v)) || {}, hp = parse(rawGet.call(LS, HEMP)) || {}, andrad = false;
        DELADE.forEach(function (ANP) {
          if (JSON.stringify(o[ANP]) === JSON.stringify(hp[ANP])) return;
          if (o[ANP] === undefined || o[ANP] === null) delete hp[ANP]; else hp[ANP] = o[ANP];
          andrad = true;
        });
        if (andrad) rawSet.call(LS, HEMP, JSON.stringify(hp));
      } catch (e) {}
    };
    window.WEBB_hemstyrSparad = function () {
      try { if (P && P.Valv && P.Valv.on()) { clearTimeout(window.WEBB_hemstyrT); window.WEBB_hemstyrT = setTimeout(function () { P.Valv.sync(); }, 1500); } } catch (e) {}
    };
  }

  // MARK: - Nätet: strömproxyn

  var STROM = W.strom || null;   // {url: 'https://….workers.dev/', secret: '…'}
  var VIA = STROM && STROM.url && STROM.secret ? STROM.url.replace(/\/+$/, '') + '/' + STROM.secret + '/' : '';
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/i;

  function iptvHost() {
    var l = delat().iptv || '';
    if (!l) { try { l = (parse(rawGet.call(LS, PRE + 'fmtv.prefs')) || {}).iptv || parse(rawGet.call(LS, PRE + 'iptv.link')) || ''; } catch (e) { l = ''; } }
    var m = /^https?:\/\/([^\/?#@]+@)?([^\/?#]+)/i.exec(String(l).trim());
    return m ? m[2].toLowerCase() : '';
  }

  /** Adressen som den ska hämtas: via proxyn när det behövs (http, IPTV-servern), annars som den är. */
  function route(u) {
    if (!VIA || typeof u !== 'string' || u.indexOf(VIA) === 0) return u;
    var url;
    try { url = new URL(u, document.baseURI); } catch (e) { return u; }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return u;
    if (LOCAL.test(url.hostname)) return u;
    var host = url.host.toLowerCase(), ih = iptvHost();
    var mixed = url.protocol === 'http:' && location.protocol === 'https:';
    if (!mixed && (!ih || host !== ih)) return u;
    return VIA + url.protocol.slice(0, -1) + '/' + url.host + url.pathname + url.search;
  }
  window.WEBB_route = route;

  var xOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    var a = Array.prototype.slice.call(arguments);
    a[1] = route(String(url));
    return xOpen.apply(this, a);
  };

  if (window.fetch) {
    var rawFetch = window.fetch;
    window.fetch = function (input, init) {
      try {
        if (typeof input === 'string' || input instanceof URL) input = route(String(input));
        else if (input && input.url) { var r = route(input.url); if (r !== input.url) input = new Request(r, input); }
      } catch (e) {}
      return rawFetch.call(this, input, init);
    };
  }

  // <video src> och <source src>: samma väg (Safari spelar HLS själv, utan hls.js).
  function patchSrc(proto) {
    var d = Object.getOwnPropertyDescriptor(proto, 'src');
    if (!d || !d.set) return;
    Object.defineProperty(proto, 'src', {
      configurable: true, enumerable: d.enumerable,
      get: function () { return d.get.call(this); },
      set: function (v) { d.set.call(this, v ? route(String(v)) : v); }
    });
  }
  patchSrc(HTMLMediaElement.prototype);
  if (window.HTMLSourceElement) patchSrc(HTMLSourceElement.prototype);
  var setAttr = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (n, v) {
    if (String(n).toLowerCase() === 'src' && (this instanceof HTMLMediaElement || (window.HTMLSourceElement && this instanceof HTMLSourceElement))) v = route(String(v));
    return setAttr.call(this, n, v);
  };

  // MARK: - Tangenter från skalet (pilarna, OK, Tillbaka) och från pekskärmen

  var CODES = {ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Enter: 13, Escape: 27, Backspace: 8};

  /** Skickar en tangent till sidan, som om den kom från tangentbordet (keyCode som TV:ns fjärrkontroll). */
  function press(key) {
    var code = CODES[key] || 0;
    var t = document.activeElement && document.activeElement !== document.body ? document.activeElement : document;
    ['keydown', 'keyup'].forEach(function (type) {
      var e = new KeyboardEvent(type, {key: key, code: key, bubbles: true, cancelable: true});
      Object.defineProperty(e, 'keyCode', {get: function () { return code; }});
      Object.defineProperty(e, 'which', {get: function () { return code; }});
      t.dispatchEvent(e);
    });
  }
  window.WEBB_press = press;

  function wake() {
    try { document.dispatchEvent(new MouseEvent('mousemove', {bubbles: true})); } catch (e) {}
  }

  // Mobilvyn (mobil.html) har egen pekstyrning: inga svep- eller hjultangenter där.
  if (W.mobil) { window.WEBB_tell = function () {}; return; }

  // Svep: riktningen flyttar markeringen (som Apple TV:s fjärrkontroll). Sidan är 1920 punkter bred, så 70 punkter
  // är ett kort svep på en telefon.
  var t0 = null;
  document.addEventListener('touchstart', function (e) {
    wake();
    if (e.touches.length !== 1) { t0 = null; return; }
    t0 = {x: e.touches[0].clientX, y: e.touches[0].clientY, at: Date.now()};
  }, {passive: true, capture: true});
  document.addEventListener('touchend', function (e) {
    if (!t0 || !e.changedTouches.length) return;
    var dx = e.changedTouches[0].clientX - t0.x, dy = e.changedTouches[0].clientY - t0.y, ms = Date.now() - t0.at;
    t0 = null;
    if (ms > 900 || Math.max(Math.abs(dx), Math.abs(dy)) < 70) return;
    if (scrolls(e.target, Math.abs(dy) > Math.abs(dx))) return;
    if (Math.abs(dx) > Math.abs(dy)) press(dx > 0 ? 'ArrowRight' : 'ArrowLeft');
    else press(dy > 0 ? 'ArrowDown' : 'ArrowUp');
  }, {capture: true});

  /** Om svepet rullade något på sidan (en lista som går att rulla) ska det inte också flytta markeringen. */
  function scrolls(node, vertical) {
    for (var n = node; n && n !== document.body && n.nodeType === 1; n = n.parentNode) {
      var cs = getComputedStyle(n), o = vertical ? cs.overflowY : cs.overflowX;
      if ((o === 'auto' || o === 'scroll') && (vertical ? n.scrollHeight > n.clientHeight : n.scrollWidth > n.clientWidth)) return true;
    }
    return false;
  }

  // Musens hjul (eller styrplattan): upp och ner, högst en gång per 160 ms, om inget på sidan rullar.
  var wheelAt = 0;
  document.addEventListener('wheel', function (e) {
    if (Math.abs(e.deltaY) < 12 || scrolls(e.target, true)) return;
    var now = Date.now();
    if (now - wheelAt < 160) return;
    wheelAt = now;
    press(e.deltaY > 0 ? 'ArrowDown' : 'ArrowUp');
  }, {passive: true});

  // Skalet frågar efter fliken och skickar tangenter.
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || !e.data || !e.data.webb) return;
    if (e.data.webb === 'tangent') press(e.data.key);
    else if (e.data.webb === 'vakna') wake();
  });

  /** Till skalet: byt flik, öppna en länk, visa ett meddelande. */
  window.WEBB_tell = function (msg) {
    msg.webb = msg.webb || 'skal';
    try { window.parent.postMessage(msg, '*'); } catch (e) {}
  };
})();
