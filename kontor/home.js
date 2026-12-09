/*
 * The home screen for web-app TVs (LG webOS, Samsung Tizen), with the Android app's design and behavior (HomeView):
 *  - top: the "For You" title and the tabs (Explore, Movies, Shows); icon-only glass buttons at the right (Search,
 *    Games, HDMI Inputs, Shortcuts) and the crypto quotes at the end of the tab row;
 *  - three picks for this hour in the selected tab; the background is the focused one's photo, blurred, almost white;
 *  - the glass shelf with the apps; ↓ opens the drawer (inputs, shortcuts, weather, prices); ↑ or Back closes it;
 *  - a night look from sunset to sunrise; a screensaver after a few idle minutes.
 * The remote's arrows, OK and Back move the focus; a pointer (LG's Magic Remote) focuses what it points at.
 */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function sym(name, parent, size) {
    var s = el('span', 'sym', parent);
    s.style.webkitMaskImage = 'url(symbols/' + name + '.png)';
    s.style.maskImage = 'url(symbols/' + name + '.png)';
    if (size) { s.style.width = size + 'px'; s.style.height = size + 'px'; }
    return s;
  }

  function coin(i, parent) {
    var c = window.COINS && window.COINS[i];
    if (!c) return;
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 32 32');
    // Old WebKit (Tizen 2) draws an SVG without them at 300×150; the CSS still sets the size everywhere it's shown.
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    for (var k = 0; k < c.length; k++) {
      var p = document.createElementNS(ns, 'path');
      p.setAttribute('d', c[k]);
      p.setAttribute('fill-rule', 'evenodd');
      svg.appendChild(p);
    }
    parent.appendChild(svg);
  }

  function hasClass(e, c) { return (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0; }
  function setClass(e, c, on) {
    if (!e) return;
    if (on && !hasClass(e, c)) e.className = (e.className + ' ' + c).replace(/^\s+/, '');
    else if (!on && hasClass(e, c)) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }

  var stage = $('stage'), body = document.body;

  /**
   * The 1920 × 1080 stage fills the window (on the TV it already is 1920 × 1080). A TV's window only gets shorter for
   * the keyboard (Samsung's resizes it while the city or key field has focus): there the stage keeps its width and the
   * keyboard covers its bottom, as in other apps. Fitted to the short window, it shrank into the top left beside a white
   * band (#399).
   */
  function fit() {
    var s = TV.name !== 'browser' ? window.innerWidth / 1920 : Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    stage.style.webkitTransform = stage.style.transform = s === 1 ? '' : 'scale(' + s + ')';
  }

  // MARK: - Apps on the shelf

  /** Shelf apps in this order when installed, like the Android app: key, LG app id, name on the TV, brand gradient. */
  var SHELF = [
    ['netflix', /^netflix$/, /netflix/i, ['#0A0A0A', '#000000']],
    ['youtube', /youtube/, /^youtube$/i, ['#1C1C1E', '#09090A']],
    ['prime', /^amazon$/, /prime video|amazon/i, ['#2AA8FF', '#0A68D4']],
    ['disney', /disney/, /disney/i, ['#173584', '#08143F']],
    ['max', /hbo|wbd/, /^(hbo )?max$|hbo max/i, ['#5C30E8', '#221684']],
    ['appletv', /appletv|apple\.tv/, /apple tv/i, ['#1C1C1E', '#000000']],
    ['hulu', /^hulu/, /hulu/i, ['#1CE783', '#0B8F4E']],
    ['paramount', /paramount|cbs/, /paramount/i, ['#0064FF', '#002A86']],
    ['peacock', /peacock/, /peacock/i, ['#1C1C1E', '#000000']],
    ['nfl', /nfl/, /^nfl/i, ['#013369', '#00163D']],
    ['globoplay', /globoplay/, /globoplay/i, ['#FF8A1F', '#FF2D5A']],
    ['jellyfin', /jellyfin/i, /jellyfin/i, ['#AA5CC3', '#00A4DC']],
    ['spotify', /spotify/, /spotify/i, ['#1DB954', '#0F7A36']]
  ];
  // Apps shown at once, as on Android: 8 (today's smallest tiles, 178 wide); the shelf scrolls for the rest. The
  // built-in list keeps 8 too.
  var SHELF_VISIBLE = 8, FEW_APPS = 8;

  function shelfKey(app) {
    for (var i = 0; i < SHELF.length; i++) if (SHELF[i][1].test(app.id) || SHELF[i][2].test(app.title)) return SHELF[i];
    return null;
  }

  function darken(hex, f) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#161618';
    var n = parseInt(m[1], 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    return 'rgb(' + Math.round(r * f) + ',' + Math.round(g * f) + ',' + Math.round(b * f) + ')';
  }

  /** A name that fits the tile on one line (the font shrinks for long names). */
  function wordFit(title, width, max) {
    return Math.max(18, Math.min(max, Math.floor(width * 0.8 / (Math.max(4, title.length) * 0.56))));
  }

  // MARK: - Logos

  // The TV's icons are small squares with their own background (white behind Netflix, black behind Max). Like the
  // Android app does with the TV art, the logo is lifted off it once: the background goes transparent and the rest is
  // cropped to the logo, which then fills the tile on the brand's color.
  var lifted = {};   // icon url -> {src, bg: [r, g, b], ink: luminance histogram} or false (keep the icon as it is)
  var LIFT_SIZE = 240;

  // sRGB (0-255) to linear light, computed once: lift() needs it for every pixel, and old TVs are slow at Math.pow.
  var LINEAR = [];
  for (var li = 0; li < 256; li++) LINEAR[li] = li <= 10 ? li / 255 / 12.92 : Math.pow((li / 255 + 0.055) / 1.055, 2.4);

  /** Relative luminance (0-1) of an sRGB color (whole numbers, as read from the canvas). */
  function luminance(r, g, b) {
    return 0.2126 * LINEAR[r] + 0.7152 * LINEAR[g] + 0.0722 * LINEAR[b];
  }

  function rgbOf(color) {
    var m = /^#?([0-9a-f]{6})$/i.exec(color || '');
    if (m) { var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    m = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(color || '');
    return m ? [+m[1], +m[2], +m[3]] : [0, 0, 0];
  }

  function lift(img) {
    var w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return false;
    var f = Math.min(1, LIFT_SIZE / Math.max(w, h));
    w = Math.max(1, Math.round(w * f));
    h = Math.max(1, Math.round(h * f));
    var canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    var g = canvas.getContext('2d');
    var data;
    try {
      g.drawImage(img, 0, 0, w, h);
      data = g.getImageData(0, 0, w, h);
    } catch (e) {
      return false;   // a TV that doesn't let the page read its icons
    }
    var px = data.data;
    // The background: the most common color a little inside the edges (rounded icons have transparent corners).
    var votes = {}, best = null, bestN = 0, inset = Math.round(Math.min(w, h) * 0.08);
    for (var s = 0; s < 64; s++) {
      var t = s % 16 / 16, side = s >> 4;
      var x = side < 2 ? Math.round(inset + t * (w - 2 * inset)) : side === 2 ? inset : w - 1 - inset;
      var y = side < 2 ? (side === 0 ? inset : h - 1 - inset) : Math.round(inset + t * (h - 2 * inset));
      var i = (y * w + x) * 4;
      var key = px[i + 3] < 128 ? 'clear' : (px[i] >> 4) + ',' + (px[i + 1] >> 4) + ',' + (px[i + 2] >> 4);
      votes[key] = (votes[key] || 0) + 1;
      if (votes[key] > bestN) { bestN = votes[key]; best = key === 'clear' ? null : [px[i], px[i + 1], px[i + 2]]; }
    }
    var minX = w, minY = h, maxX = -1, maxY = -1, ink = [0, 0, 0, 0, 0, 0, 0, 0], inkSum = 0;
    for (var p = 0; p < w * h; p++) {
      var j = p * 4, a = px[j + 3] / 255;
      if (best) {
        // color to alpha: how far each channel is from the background, as a share of how far it could go, so the
        // anti-aliased edges come out as the logo's color, partly clear, without a fringe of the background
        var k = 0, c;
        for (c = 0; c < 3; c++) {
          var v = px[j + c], o = best[c];
          k = Math.max(k, v > o ? (v - o) / Math.max(1, 255 - o) : (o - v) / Math.max(1, o));
        }
        k = Math.max(0, Math.min(1, (k - 0.1) / 0.9));   // compression noise stays clear
        if (k > 0 && k < 1) {
          for (c = 0; c < 3; c++) px[j + c] = Math.max(0, Math.min(255, best[c] + (px[j + c] - best[c]) / k));
        }
        a *= k;
      }
      px[j + 3] = Math.round(a * 255);
      if (a > 0.3) {
        var px0 = p % w, py0 = (p / w) | 0;
        if (px0 < minX) minX = px0;
        if (px0 > maxX) maxX = px0;
        if (py0 < minY) minY = py0;
        if (py0 > maxY) maxY = py0;
        ink[Math.min(7, Math.floor(Math.sqrt(luminance(px[j], px[j + 1], px[j + 2])) * 8))] += a;
        inkSum += a;
      }
    }
    // Nothing left, or nothing taken away (a picture rather than a logo on a background): keep the icon.
    if (maxX < 0 || (maxX - minX > w * 0.96 && maxY - minY > h * 0.96)) return false;
    var crop = document.createElement('canvas');
    crop.width = maxX - minX + 1;
    crop.height = maxY - minY + 1;
    g.putImageData(data, 0, 0);
    crop.getContext('2d').drawImage(canvas, minX, minY, crop.width, crop.height, 0, 0, crop.width, crop.height);
    for (var b = 0; b < 8; b++) ink[b] /= inkSum;
    try {
      return {src: crop.toDataURL('image/png'), bg: best, ink: ink};
    } catch (e2) {
      return false;
    }
  }

  /**
   * Share of the logo that hardly shows on a tile of this luminance (YouTube's black type on a dark tile). Each bin
   * of the histogram holds the ink whose square-root luminance falls in it.
   */
  function unseen(ink, tileLum) {
    var share = 0;
    for (var b = 0; b < 8; b++) {
      var l = Math.pow((b + 0.5) / 8, 2);
      if ((Math.max(l, tileLum) + 0.05) / (Math.min(l, tileLum) + 0.05) < 1.8) share += ink[b];
    }
    return share;
  }

  function paint(box, top, bottom) {
    box.style.background = '-webkit-linear-gradient(top, ' + top + ', ' + bottom + ')';
    box.style.background = 'linear-gradient(' + top + ', ' + bottom + ')';
  }

  /** A color that is clearly a hue (Crunchyroll's orange), not black, white or a gray. */
  function colorful(rgb) {
    return Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2]) >= 96;
  }

  /**
   * The logo's box in its own proportions, as large as object-fit: contain draws it. Chrome 38 (webOS 3) ignores
   * object-fit while a tile next to it animates, and the logo stretched to its 70% x 50% box until the move ended.
   * Not laid out yet (a closed sheet): object-fit stays, and fitLogos() runs when the sheet opens.
   */
  function fitLogo(img) {
    var box = img.parentNode, bw = img.offsetWidth, bh = img.offsetHeight, nw = img.naturalWidth, nh = img.naturalHeight;
    if (!box || !bw || !bh || !nw || !nh || img.style.width) return;
    var s = Math.min(bw / nw, bh / nh);
    img.style.width = nw * s / box.offsetWidth * 100 + '%';
    img.style.height = nh * s / box.offsetHeight * 100 + '%';
  }

  function fitLogos(root) {
    var imgs = root.querySelectorAll('img.logo');
    for (var i = 0; i < imgs.length; i++) if (imgs[i].complete) fitLogo(imgs[i]);
  }

  /** own: the tile has the TV's color for the app, not one of SHELF's. */
  function showLogo(img, box, top, bottom, logo, own) {
    img.className = 'logo';
    img.onload = function () { img.onload = null; fitLogo(img); };
    img.src = logo.src;
    if (img.complete) fitLogo(img);
    var a = rgbOf(top), z = rgbOf(bottom);
    var tileLum = (luminance(a[0], a[1], a[2]) + luminance(z[0], z[1], z[2])) / 2;
    // The tile takes the icon's background when the logo only reads on it, and when that background is the brand's
    // color: LG's bgColor isn't always the icon's (Crunchyroll's is black, on an orange icon).
    if (logo.bg && ((own && colorful(logo.bg)) || unseen(logo.ink, tileLum) > 0.35)) {
      var bg = 'rgb(' + logo.bg.join(',') + ')';
      var hex = '#' + ((1 << 24) | (logo.bg[0] << 16) | (logo.bg[1] << 8) | logo.bg[2]).toString(16).slice(1);
      paint(box, bg, darken(hex, 0.93));
    }
  }

  /** An app's face: its logo on its brand color (or its name, when the icon can't be read). */
  function face(app, box, wordSize) {
    var k = shelfKey(app);
    var top = k ? k[3][0] : app.color ? darken(app.color, 0.92) : '#2A2A2E';
    var bottom = k ? k[3][1] : app.color ? darken(app.color, 0.62) : '#161618';
    paint(box, top, bottom);
    var word = el('div', 'word', box, app.title);
    if (wordSize) word.style.fontSize = wordSize + 'px';
    if (app.icon) {
      var img = el('img', '', box), url = app.icon;
      word.style.visibility = 'hidden';
      img.onerror = function () { if (img.parentNode) img.parentNode.removeChild(img); word.style.visibility = ''; };
      if (lifted[url]) { showLogo(img, box, top, bottom, lifted[url], !k); return; }
      if (lifted[url] !== false) {
        img.onload = function () {
          img.onload = null;
          if (lifted[url] === undefined) lifted[url] = lift(img);
          if (lifted[url]) showLogo(img, box, top, bottom, lifted[url], !k);
        };
      }
      img.src = url;
    }
  }

  var apps = [], shelf = [], others = [], inputs = [];

  /** shelf_apps in config.properties: the shelf in that order, by id or name (part of it). */
  var WANTED = (CONFIG.shelfApps || []).map(function (s) { return s.toLowerCase(); });
  /** defaultShelf: the shelf for a fresh install only (no saved shelf yet), by id or name (part of it). Unlike
   *  shelfApps it never replaces a shelf already chosen on the TV. */
  var DEFAULT_SHELF = (CONFIG.defaultShelf || []).map(function (s) { return s.toLowerCase(); });

  function pickShelf() {
    if (WANTED.length && Prefs.shelfConfig() !== WANTED.join(',')) {
      Prefs.set('shelf', null);
      Prefs.set('shelfConfig', WANTED.join(','));
    }
    var chosen = Prefs.shelf(), out = [];
    if (chosen) {
      for (var i = 0; i < chosen.length; i++) {
        for (var j = 0; j < apps.length; j++) if (apps[j].id === chosen[i]) out.push(apps[j]);
      }
    } else if (WANTED.length || DEFAULT_SHELF.length) {
      var list = WANTED.length ? WANTED : DEFAULT_SHELF;
      for (var w = 0; w < list.length; w++) {
        for (var k = 0; k < apps.length; k++) {
          var id = apps[k].id.toLowerCase(), title = apps[k].title.toLowerCase();
          if ((id.indexOf(list[w]) >= 0 || title.indexOf(list[w]) >= 0) && out.indexOf(apps[k]) < 0) { out.push(apps[k]); break; }
        }
      }
      if (!out.length) out = apps.slice(0, FEW_APPS);
    } else {
      for (var s = 0; s < SHELF.length && out.length < FEW_APPS; s++) {
        for (var a = 0; a < apps.length; a++) {
          if ((SHELF[s][1].test(apps[a].id) || SHELF[s][2].test(apps[a].title)) && out.indexOf(apps[a]) < 0) { out.push(apps[a]); break; }
        }
      }
      if (!out.length) out = apps.slice(0, FEW_APPS);
    }
    shelf = out;
    others = apps.filter(function (x) { return shelf.indexOf(x) < 0; });
  }

  // MARK: - Focus

  var Z = {TOP: 'top', CARDS: 'cards', SHELF: 'shelf', DRAWER: 'drawer', APPS: 'apps', SETTINGS: 'settings', EDIT: 'edit', LANG: 'lang', CITY: 'city', KEY: 'key', ABOUT: 'about', PICK: 'pick', OFFICE: 'office'};
  /** The Barça box's place in the top row (after the tabs 0-2 and the buttons 3-6): OK plays the match (iptv.js). */
  // Barça-rutans plats i översta raden: utanför knapparnas (3, 4, …), hur många knappar det än blir (kontor/ har fler).
  var BARCA = 20;
  // Bara när rutan faktiskt syns (O.R.T.I. Office kan ha den på en plats som visar något annat just nu).
  function barcaShown() { var b = $('barca'); return !!b && b.offsetWidth > 0; }

  // O.R.T.I. Office (rotation.js): panelerna i spalterna går att välja med fjärrkontrollen. st.oslot är platsen
  // (ltop, lmid, lbot, rtop, rmid, rbot); det som syns där avgör vad OK gör (officeOk).
  var OCOL = {l: ['ltop', 'lmid', 'lbot'], r: ['rtop', 'rmid', 'rbot']};
  function officeOn() { return !!(window.OfficeView && OfficeView.active && OfficeView.active()); }
  function oVisible(slot) { var e = OfficeView.elementAt(slot); return !!e && e.offsetWidth > 0 && !hasClass(e, 'o-off'); }
  function oCol(side) { var out = []; for (var i = 0; i < 3; i++) if (oVisible(OCOL[side][i])) out.push(OCOL[side][i]); return out; }
  /** Går till en plats i spalten side: index i (−1 = sista); den andra spalten om den här är tom. */
  function oEnter(side, i) {
    var c = oCol(side);
    if (!c.length) { side = side === 'l' ? 'r' : 'l'; c = oCol(side); }
    if (!c.length) return false;
    st.zone = Z.OFFICE;
    st.oslot = c[i < 0 ? c.length - 1 : Math.min(i, c.length - 1)];
    return true;
  }
  function oHold() {   // rotationen står still på den valda panelen
    var id = st.zone === Z.OFFICE && window.OfficeView ? OfficeView.idAt(st.oslot) : '';
    if (id && window.Office) Office.emit('priority', {id: id, until: Date.now() + 45000});
  }
  function officeOk() {
    var id = OfficeView.idAt(st.oslot);
    if (id === 'barca') { if (window.BarcaBox && BarcaBox.play) BarcaBox.play(toast); return; }
    if (id === 'spotify') { if (!(window.Spotify && Spotify.toggle && Spotify.toggle())) toast('Spotify går inte att styra härifrån.'); return; }
    if (id === 'system') { toast('Kontrollerar systemen…'); if (window.OfficeSystem) OfficeSystem.checkAndTell(); return; }
    if (id === 'arshjul' || id === 'arenden') { if (window.Arshjul) Arshjul.open(id); return; }   // hela årshjulet, som Barça-rutan
    if (!window.Orti) return;
    if (id === 'agenda') Orti.tell('agenda');
    else if (id === 'atmos') Orti.tell('weather');
    else if (id === 'traffic') Orti.tell('traffic');
    else if (id === 'mission' && window.Uppdrag) Orti.say(Uppdrag.summary());
    else if (id === 'perf' && window.Prestanda) Orti.say(Prestanda.summary());
  }

  /**
   * The buttons at the top right, in order (they hold the top row's places 3, 4, …). CONFIG.buttons can leave some out
   * (android/kompis.js: no search or games on the friend's projector); Inputs only where the TV has inputs to show.
   */
  // [kind, symbol, tip, tip to translate, only where CONFIG.buttons names it]. Marvel: marvel.js (the friend's projector).
  // Google TV: stickans egen startsida (TV.stockHome), bara där CONFIG.buttons tar med 'home'. Hem-knappen på
  // fjärrkontrollen går ändå till Kontor (HomeKeyService i appen 1.6.0, påslagen med adb).
  // Starta om: laddar om appen, som då hämtar senaste koden från GitHub (sist i raden).
  var ALL_BUTTONS = [['home', 'home', 'Google TV', false, true], ['marvel', 'play', 'Marvel', false, true], ['phone', 'cast', 'Mobilen', false, true],
    ['channels', 'live_tv', 'TV-kanaler', false, true], ['search', 'search', 'Sök'], ['games', 'gamepad', 'Spel'],
    ['inputs', 'hdmi', 'Inputs', true], ['shortcuts', 'apps', 'Shortcuts', true], ['restart', 'sync', 'Starta om']];
  var BUTTONS = ALL_BUTTONS.filter(function (b) {
    if (CONFIG.buttons ? CONFIG.buttons.indexOf(b[0]) < 0 : b[4]) return false;
    return b[0] !== 'inputs' || TV.hasInputs !== false;
  });
  var SHORTCUTS = ALL_BUTTONS.filter(function (b) { return b[0] === 'shortcuts'; })[0];   // reserv om inga knappar finns kvar
  if (!BUTTONS.length) BUTTONS = [SHORTCUTS];
  var LAST_TOP = 2 + BUTTONS.length;   // the last button's place in the top row
  var st = {pick: 0, zone: Z.SHELF, top: 0, tab: 0, card: 0, shelf: 0, drawer: 0, grid: 0, row: 0, edit: 0, lang: 0, city: 0, key: 0, oslot: ''};
  var cards = [];

  function sheetOpen() { return st.zone === Z.APPS || st.zone === Z.SETTINGS || st.zone === Z.EDIT || st.zone === Z.LANG || st.zone === Z.CITY || st.zone === Z.KEY || st.zone === Z.ABOUT || st.zone === Z.PICK; }

  /** The iOS look with the picks on: the home screen as without them, and the picks under the favourites (scrolled to). */
  function picksBelow() { return Prefs.ios() && picksShown(); }

  function updateFocus() {
    var i, list;
    list = $('tabs').children;
    for (i = 0; i < list.length; i++) {
      setClass(list[i], 'on', i === st.tab);
      setClass(list[i], 'focus', st.zone === Z.TOP && st.top === i);
    }
    list = $('buttons').children;
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.TOP && st.top === 3 + i);
    setClass($('quotes'), 'hide', st.zone === Z.TOP && st.top >= 3);
    if ($('barca')) setClass($('barca'), 'focus', st.zone === Z.TOP && st.top === BARCA);
    if (st.zone === Z.OFFICE && (!officeOn() || !oVisible(st.oslot))) {   // läget bytte eller platsen blev tom
      if (!(officeOn() && oEnter(st.oslot && st.oslot.charAt(0) === 'r' ? 'r' : 'l', 0))) st.zone = shelf.length ? Z.SHELF : Z.TOP;
    }
    var onodes = document.querySelectorAll('[data-oslot]'), ofoc = st.zone === Z.OFFICE ? OfficeView.elementAt(st.oslot) : null;
    for (i = 0; i < onodes.length; i++) setClass(onodes[i], 'ofocus', onodes[i] === ofoc);
    oHold();
    layoutCards();
    list = $('cards').children;
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.CARDS && st.card === i);
    list = $('tiles').children;
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.SHELF && st.shelf === i);
    setClass(body, 'zshelf', st.zone === Z.SHELF);   // Office: Favoriter syns igen över Spotify mitt nere (rotation.js cbot)
    revealShelf();
    list = document.querySelectorAll('#drawer .key');
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.DRAWER && st.drawer === i);
    list = document.querySelectorAll('#apps .cell');
    for (i = 0; i < list.length; i++) setClass(list[i], 'focus', st.zone === Z.APPS && st.grid === i);
    var rows = Math.max(1, Math.ceil(others.length / 5)), r = Math.floor(st.grid / 5), first = Math.max(0, Math.min(rows - 3, r - 1));
    $('apps').lastChild.style.webkitTransform = $('apps').lastChild.style.transform = 'translateY(' + (-first * 239) + 'px)';
    focusRows($('settings'), st.row, st.zone === Z.SETTINGS);
    focusRows($('shelfedit'), st.edit, st.zone === Z.EDIT);
    focusRows($('langpick'), st.lang, st.zone === Z.LANG);
    if (langHint) langHint.textContent = (st.lang + 1) + ' / ' + languageChoices().length + '  ·  ' + tr('OK picks, Back cancels.');
    focusRows($('citypick'), st.city, st.zone === Z.CITY);
    focusRows($('keypick'), st.key, st.zone === Z.KEY);
    setClass(body, 'drawer-open', st.zone === Z.DRAWER);
    focusRows($('picker'), st.pick, st.zone === Z.PICK);
    setClass(body, 'picks-scroll', hasClass(body, 'picks-below') && (st.zone === Z.CARDS || (st.zone === Z.TOP && st.top < 3)));
    followSoon();
  }

  function focusRows(sheet, index, on) {
    var rows = sheet.querySelectorAll('.row');
    for (var i = 0; i < rows.length; i++) setClass(rows[i], 'focus', on && i === index);
    var holder = sheet.querySelector('.rows');
    if (!holder) return;
    markGroups(holder);
    var list = holder.parentNode, row = rows[index];
    if (!holder.querySelector('.grp') || !row) {
      var visible = 7, first = Math.max(0, Math.min(rows.length - visible, index - 3));
      holder.style.webkitTransform = holder.style.transform = 'translateY(' + (-first * 78) + 'px)';
      return;
    }
    // Med grupprubriker (Inställningar på iPhone): raden mitt i fönstret, rubriken ovanför syns när det går
    var h = list.offsetHeight, y = row.offsetTop - (h - 78) / 2;
    var prev = row.previousSibling;
    if (prev && hasClass(prev, 'grp') && row.offsetTop - prev.offsetTop < h) y = Math.min(y, prev.offsetTop);
    y = Math.max(0, Math.min(holder.offsetHeight - h, y));
    holder.style.webkitTransform = holder.style.transform = 'translateY(' + (-Math.round(y)) + 'px)';
  }

  /** Grupperna i en lista: första och sista raden i varje grupp får rundade hörn (apple-tv.css). */
  function markGroups(holder) {
    var kids = holder.childNodes;
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i];
      if (!hasClass(k, 'row')) continue;
      var p = kids[i - 1], n = kids[i + 1];
      setClass(k, 'gfirst', !p || hasClass(p, 'grp'));
      setClass(k, 'glast', !n || hasClass(n, 'grp'));
    }
  }

  /** Rubrik för en grupp i en lista, före raden den hör till. */
  function groupTitle(holder, text) { el('div', 'grp', holder, text); }

  /** Hemskärm i kategorier (Yuris önskan 2026-12-05): samma rader som förut, ordnade i grupper som Inställningar på
   *  iPhone. Sorteringen är stabil, så raderna står i samma ordning som förut inom sin grupp. */
  var SETTING_GROUPS = ['Allmänt', 'Utseende', 'Hemskärmen', 'Kontrollrum', 'Kalender', 'Skärmsläckare', 'Barça', 'Filmtips', 'Kopplingar', 'Den här TV:n'];
  function settingGroup(r) {
    var L = String(r.label || '');
    if (r.language || r.city || L === tr('Temperature')) return 'Allmänt';
    if (L === tr('Theme') || L === tr('Dim') || L === 'Utseende' || /^Grafik/.test(L) || L === tr('iOS look') ||
      L === tr('Holidays') || L === tr('Weather background') || L === 'Assistenten' || L === 'Ringar' || r.ugglaFarg) return 'Utseende';
    if (/^Barça |^Visa Barça/.test(L)) return 'Barça';
    if (r.h4 || ((L === 'Atmosfär' || L === 'Nattläge') && r.dim !== undefined)) return 'Kontrollrum';
    if (r.kalRow || /^Kalend|^Hämta kalendrarna/.test(L)) return 'Kalender';
    if (L === tr('Screensaver') || L === 'Skärmsläckare efter' || L === tr('Watch from the screensaver') ||
      /^O\.R\.T\.I\. |^Visa /.test(L)) return 'Skärmsläckare';
    if (r.tmdb || r.service || L === tr('Film picks') || L === tr('Picks per tab') || L === tr('Cartoons and anime') ||
      L === tr('Picks from') || L === tr('Open picks in') || /^Rensa/.test(L)) return 'Filmtips';
    if (r.iptvRow || L === 'Home Assistant' || /länk$/i.test(L)) return 'Kopplingar';
    if (r.about || L === tr('TV Settings')) return 'Den här TV:n';
    return 'Hemskärmen';
  }
  function groupSettings(rows) {
    for (var i = 0; i < rows.length; i++) { rows[i].grp = settingGroup(rows[i]); rows[i].pos = i; }
    rows.sort(function (a, b) { return (SETTING_GROUPS.indexOf(a.grp) - SETTING_GROUPS.indexOf(b.grp)) || (a.pos - b.pos); });
    return rows;
  }

  function nearest(nodes, x) {
    var best = 0, bestD = 1e9;
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect(), d = Math.abs((r.left + r.right) / 2 - x);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  function centerX(node) {
    if (!node) return 960;
    var r = node.getBoundingClientRect();
    return (r.left + r.right) / 2;
  }

  // MARK: - Top: title, tabs, buttons, quotes

  var TAB_KIND = [null, 'movie', 'tv'];

  function renderTop() {
    $('title').textContent = tr('For You');
    var tabs = $('tabs');
    tabs.innerHTML = '';
    var names = [tr('Explore'), tr('Movies'), tr('Shows')];
    for (var i = 0; i < 3; i++) {
      var t = el('button', 'tab', tabs, names[i]);
      hover(t, Z.TOP, i);
    }
    var buttons = $('buttons');
    buttons.innerHTML = '';
    // Live TV is under Inputs. Fewer buttons keep the same right edge.
    var n = BUTTONS.length;
    for (var b = 0; b < n; b++) {
      var r = el('button', 'round' + (b === n - 1 ? ' last' : ''), buttons);
      r.style.left = (1508 + 88 * (b + 4 - n)) + 'px';
      sym(BUTTONS[b][1], r);
      el('div', 'tip', r, BUTTONS[b][3] ? tr(BUTTONS[b][2]) : BUTTONS[b][2]);
      hover(r, Z.TOP, 3 + b);
    }
  }

  function renderQuotes() {
    var q = $('quotes'), coins = Data.activeCoins();
    q.innerHTML = '';
    for (var i = 0; i < coins.length; i++) {
      var item = el('span', 'q', q);
      coin(coins[i], item);
      el('span', '', item, Data.compact(Data.prices[coins[i]]));
    }
  }

  // MARK: - Picks and background

  function renderCards() {
    var shown = Data.hasKey() && Prefs.picksOn();   // Home Settings → Film picks
    var list = shown ? Data.picks(TAB_KIND[st.tab]) : [];
    var holder = $('cards');
    var below = picksBelow() && list.length > 0;
    setClass(body, 'no-picks', !list.length || below);   // with the picks below, the home screen stays as without them
    setClass(body, 'picks-below', below);
    if (wantGrid() !== gridMode && apps.length) renderShelf();
    setClass(body, 'no-key', !shown);   // as on Android: no title or tabs that could never show anything
    if (!shown && st.zone === Z.TOP && st.top < 3) st.top = 3;
    var same = list.length === cards.length;
    for (var i = 0; same && i < list.length; i++) same = list[i].id === cards[i].id && list[i].backdrop === cards[i].backdrop && list[i].meta === cards[i].meta;
    if (same && holder.children.length === list.length) return;
    cards = list;
    holder.innerHTML = '';
    for (var c = 0; c < list.length; c++) {
      var p = list[c], card = el('div', 'card', holder);
      var img = el('div', 'img', card);
      // Narrow: the poster (the backdrop cropped without one); the wide card fades its backdrop in over it, loaded then.
      var poster = el('div', 'layer', img);
      poster.style.backgroundImage = 'url(' + (p.poster ? Data.image(p.poster, 'w342') : Data.image(p.backdrop, 'w780')) + ')';
      el('div', 'layer back', img);
      el('div', 'name', card, p.title);
      if (p.meta) el('div', 'meta', card, p.meta);
      hover(card, Z.CARDS, c);
    }
    st.card = Math.min(st.card, Math.max(0, list.length - 1));
    if (!list.length && st.zone === Z.CARDS) st.zone = Z.SHELF;
    backdrop(list.length ? Data.image(list[st.card].backdrop, 'w300') : '');
    updateFocus();
  }

  /**
   * The card with focus (st.card, also while focus is elsewhere) is the wide one, the others narrow; past the third the
   * row scrolls a card at a time (the holder slides), and the cards at the edges lose their text. Only the holder's
   * transform and the backdrop's opacity animate: the widths change at once (older TVs).
   */
  function layoutCards() {
    var holder = $('cards'), nodes = holder.children, left = 80, scroll = Math.max(0, st.card - 2) * 360;
    for (var i = 0; i < nodes.length; i++) {
      var wide = i === st.card, w = wide ? 1040 : 320, n = nodes[i], at = left - scroll;
      n.style.left = left + 'px';
      n.style.width = w + 'px';
      setClass(n, 'wide', wide);
      setClass(n, 'edge', at < 0 || at > 1740);
      if (wide && !n.getAttribute('data-back') && cards[i]) {
        n.setAttribute('data-back', '1');
        n.querySelector('.back').style.backgroundImage = 'url(' + Data.image(cards[i].backdrop, 'w1280') + ')';
      }
      left += w + 40;
    }
    holder.style.webkitTransform = holder.style.transform = 'translateX(' + (-scroll) + 'px)';
  }

  var bgUrl = null, bgFront = 'bgA';

  /** The focused pick's photo as the background: drawn tiny and stretched, it's already as soft as a heavy blur. */
  function backdrop(url) {
    if (Prefs.weatherBg()) url = '';   // the weather is the background
    if (url === bgUrl) return;
    bgUrl = url;
    var next = bgFront === 'bgA' ? 'bgB' : 'bgA';
    if (!url) {
      setClass($('bgA'), 'on', false);
      setClass($('bgB'), 'on', false);
      return;
    }
    var img = new Image();
    img.onload = function () {
      if (bgUrl !== url) return;
      var canvas = $(next), ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setClass(canvas, 'on', true);
      setClass($(bgFront), 'on', false);
      bgFront = next;
    };
    img.src = url;
  }

  // As HomeView's bgFollow: the background follows the focused pick.
  var BG_FOLLOW_MS = 500, bgTimer = 0;

  /** The focused pick's photo as the background once the focus has rested on it: a quick run along the row fades once. */
  function followSoon() {
    clearTimeout(bgTimer);
    bgTimer = setTimeout(function () {
      if (cards.length) backdrop(Data.image(cards[Math.min(st.card, cards.length - 1)].backdrop, 'w300'));
    }, BG_FOLLOW_MS);
  }

  if (window.Festive) Festive.onChange = function () { renderClock(); };

  function renderClock() {
    var d = new Date(), c = $('clock');
    c.firstChild.textContent = formatDate('format|h:mm', d.getTime());
    // The Swedish calendar (festive.js): today's holiday or fun day, red on a red day, and the next release's count-down.
    var day = window.Festive ? Festive.today() : null, soon = window.Festive ? Festive.countdown() : '';
    c.lastChild.textContent = formatDate('format|EEEE, MMMM d', d.getTime()) + (day ? '  ·  ' + day.name : '');
    setClass(c, 'red', !!(day && day.red));
    // The count-downs in their own line, under the clock and over the weather.
    var cd = $('countdown');
    if (!cd) { cd = el('div', '', $('top')); cd.id = 'countdown'; }
    cd.textContent = soon;
    cd.style.display = soon ? '' : 'none';
  }

  /** On the minute, so the clock never runs late (the 30-second refresh could, by up to 30 s). */
  function tickClock() {
    renderClock();
    setTimeout(tickClock, 60000 - Date.now() % 60000 + 50);
  }

  // MARK: - Shelf

  var shelfFirst = 0, tileStep = 0, tileLeft = 0;

  // The iOS look without picks (ios.css): the favourite apps as round icons with their names, in rows, as on an iPhone's
  // home screen, not a row that scrolls. Every favourite shows: up to 8 in a row, as many rows as it takes; past 2 rows
  // the icons get smaller so the rows fit under the weather (y 600 to 1040).
  var GRID_COLS = 8, GRID_ROOM = 440, gridMode = false, gridCols = 1;
  function wantGrid() { return Prefs.ios() && hasClass(body, 'no-picks'); }
  function gridCount() { return shelf.length; }

  function renderGrid() {
    var n = gridCount(), rows = Math.max(1, Math.ceil(n / GRID_COLS));
    if (n > 3 && rows < 2) rows = 2;   // rows, not one long line
    var k = Math.min(1, GRID_ROOM / (rows * 168)), d = Math.round(104 * k), cell = Math.round(176 * Math.max(k, 0.85)), rowH = Math.round(168 * k);
    var top0 = 1040 - rows * rowH + 6;
    // Kontrollrum v4 (holo4.js): alla favoriter i en rad, i dockan längst ner (upp/ner går då direkt till raden ovanför).
    if (Prefs.look && /^v[45]$/.test(Prefs.look())) {
      rows = 1; cell = Math.min(116, Math.floor(1460 / Math.max(1, n))); d = Math.min(78, cell - 26); rowH = 0; top0 = 936;
    }
    setClass(body, 'grid-dense', k < 1);
    gridCols = Math.max(1, Math.ceil(n / rows));
    $('platter').style.display = 'none';
    var tiles = $('tiles');
    tiles.innerHTML = '';
    tiles.style.webkitTransform = tiles.style.transform = '';
    for (var i = 0; i < shelf.length; i++) {
      var t = el('div', 'tile circ', tiles), r = Math.floor(i / gridCols), c = i % gridCols;
      var inRow = Math.min(gridCols, n - r * gridCols), left = (1920 - inRow * cell) / 2 + c * cell + (cell - d) / 2;
      t.style.left = left + 'px';
      t.style.top = (top0 + r * rowH) + 'px';
      t.style.width = d + 'px';
      t.style.height = d + 'px';
      t.setAttribute('data-label', shelf[i].title);
      if (i >= n) { t.style.display = 'none'; continue; }
      roundFace(shelf[i], t, d);
      hover(t, Z.SHELF, i);
    }
    st.shelf = Math.min(st.shelf, Math.max(0, n - 1));
  }

  /** Does an icon reach its edges (a full square, maybe with rounded corners), or is it a logo on a clear background?
   *  Eight points along its edges, a little inside: opaque on most of them means it fills its square. */
  function iconBleeds(img) {
    var c = document.createElement('canvas'), n = 32;
    c.width = n; c.height = n;
    try {
      var g = c.getContext('2d');
      g.drawImage(img, 0, 0, n, n);
      var px = g.getImageData(0, 0, n, n).data, pts = [[16, 1], [16, 30], [1, 16], [30, 16], [7, 1], [24, 30], [1, 24], [30, 7]], hit = 0;
      for (var i = 0; i < pts.length; i++) if (px[(pts[i][1] * n + pts[i][0]) * 4 + 3] > 200) hit++;
      return hit >= 6;
    } catch (e) {
      return false;   // can't read it: shown whole, inside the icon
    }
  }

  /** An iPhone-style icon: a rounded square. An icon that fills its square fills it, as SkyShowtime's or Viaplay's on
   *  an iPhone; a logo on a clear background sits inside, on dark glass, as iOS shows icons in dark mode. Without an
   *  icon: the app's name on its brand's color. */
  // The logo's color on an iPhone in dark mode, for the TV's icons that carry a white logo on a clear background.
  var IPHONE_INK = {netflix: '#E50914', prime: '#1A98FF', spotify: '#1ED760', disney: '#2E7BFF', hulu: '#1CE783',
    paramount: '#0064FF', globoplay: '#FF5A1F'};
  // Logos the TV draws to its icon's edges (Netflix's N): shown inside, smaller, not as a picture filling the square.
  var LOGO_ONLY = {netflix: true};

  function roundFace(app, box, d) {
    var k = shelfKey(app), brand = k ? k[0] : '';
    paint(box, k ? k[3][0] : app.color ? darken(app.color, 0.92) : '#2A2A2E', k ? k[3][1] : app.color ? darken(app.color, 0.62) : '#161618');
    var word = el('div', 'word', box, app.title);
    word.style.fontSize = wordFit(app.title, d * 0.8, 20) + 'px';
    if (!app.icon) return;
    var img = el('img', 'full', box);
    img.style.visibility = 'hidden';
    img.onerror = function () { if (img.parentNode) img.parentNode.removeChild(img); word.style.visibility = ''; };
    img.onload = function () {
      word.style.visibility = 'hidden';
      // Netflix: its N reaches the icon's edges; shown inside, smaller.
      if (LOGO_ONLY[brand]) {
        setClass(box, 'inset', true);
        box.style.background = '';
        img.className = 'full mark';
        img.style.visibility = '';
        return;
      }
      // Spotify: the TV's icon is its logo in white and black; on an iPhone it's green and black. A green layer cut to
      // the icon's shape, and the icon multiplied over it: white turns green, black stays black.
      if (brand === 'spotify') {
        setClass(box, 'inset', true);
        box.style.background = '';
        var under = el('div', 'tintunder', box);
        under.style.webkitMaskImage = under.style.maskImage = 'url(' + app.icon + ')';
        box.appendChild(img);
        img.className = 'full multiply';
        img.style.visibility = '';
        return;
      }
      // An icon that is a full picture to its edges (SkyShowtime, Disney+): it fills the square, as on an iPhone.
      if (iconBleeds(img)) {
        setClass(box, 'bleed', true);
        img.style.visibility = '';
        return;
      }
      // As iOS draws icons in dark mode: the logo lifted off its background, on dark glass. A white logo on a brand
      // color takes that color (Prime Video's blue, Disney+'s), a colored logo keeps its colors (Netflix's red N,
      // Spotify's green), a dark one turns white so it shows.
      var url = app.icon, lf = lifted[url] !== undefined ? lifted[url] : (lifted[url] = lift(img));
      if (lf) {
        setClass(box, 'inset', true);
        box.style.background = '';
        var light = 0;
        for (var b = 5; b < 8; b++) light += lf.ink[b];
        var tint = light > 0.6 && lf.bg && colorful(lf.bg) ? 'rgb(' + lf.bg.join(',') + ')'
          : light > 0.6 && IPHONE_INK[brand] ? IPHONE_INK[brand]   // a white logo on clear: the brand's color
          : unseen(lf.ink, 0.02) > 0.35 ? '#FFFFFF' : '';
        if (img.parentNode) img.parentNode.removeChild(img);
        if (tint) {
          var mark = el('div', 'mark', box);
          mark.style.webkitMaskImage = mark.style.maskImage = 'url(' + lf.src + ')';
          mark.style.backgroundColor = tint;
        } else {
          el('img', 'mark', box).src = lf.src;
        }
        return;
      }
      // A picture that couldn't be lifted and doesn't reach its edges: inside, on dark glass.
      setClass(box, 'inset', true);
      box.style.background = '';
      img.style.visibility = '';
    };
    img.src = app.icon;
  }

  function renderShelf() {
    gridMode = wantGrid();
    if (gridMode) { renderGrid(); return; }
    $('tiles').style.webkitTransform = $('tiles').style.transform = '';
    var n = Math.min(shelf.length, SHELF_VISIBLE), gap = 48, pad = 40;
    // 16:9 tiles, as on Android: never taller than 126, and the glass keeps its bottom edge.
    var tw = Math.min(126 * 16 / 9, (1760 - Math.max(0, n - 1) * gap) / Math.max(1, n)), th = tw * 9 / 16;
    var width = n * tw + Math.max(0, n - 1) * gap, left = (1920 - width) / 2;
    var platter = $('platter');
    platter.style.display = n ? '' : 'none';
    platter.style.left = (left - pad) + 'px';
    platter.style.width = (width + 2 * pad) + 'px';
    platter.style.top = (814 + 126 - th) + 'px';
    platter.style.height = (th + 2 * pad) + 'px';
    $('quotes').style.right = (1920 - left - width) + 'px';
    var tiles = $('tiles');
    tiles.innerHTML = '';
    tileStep = tw + gap;
    tileLeft = left;
    shelfFirst = Math.max(0, Math.min(shelfFirst, shelf.length - n));
    for (var i = 0; i < shelf.length; i++) {
      var t = el('div', 'tile', tiles);
      t.style.top = (854 + 126 - th) + 'px';
      t.style.width = tw + 'px';
      t.style.height = th + 'px';
      face(shelf[i], t, wordFit(shelf[i].title, tw, 30));
      hover(t, Z.SHELF, i);
    }
    // More apps than fit: a small arrow inside the glass's edge on each side that has more, where no tile reaches
    // even focused (inside the screen's safe area, as on Android).
    platter.innerHTML = '';
    for (var a = 0; a < 2; a++) {
      var arrow = sym('chevron_right', platter);
      arrow.className += a ? ' more' : ' more back';
      arrow.style.left = (a ? width + 2 * pad - 14 : 14) - 8.5 + 'px';
      arrow.style.top = (pad + th / 2 - 8.5) + 'px';
    }
    st.shelf = Math.min(st.shelf, Math.max(0, shelf.length - 1));
    placeTiles();
  }

  /** The row slides (a transform on #tiles, which old TVs animate), and the apps it takes past the glass fade out. */
  function placeTiles() {
    if (gridMode) return;
    var row = $('tiles'), tiles = row.children, n = Math.min(shelf.length, SHELF_VISIBLE);
    for (var i = 0; i < shelf.length; i++) {
      var shown = i >= shelfFirst && i < shelfFirst + n;
      tiles[i].style.left = (tileLeft + i * tileStep) + 'px';
      tiles[i].style.opacity = shown ? '' : '0';
      tiles[i].style.pointerEvents = shown ? '' : 'none';
    }
    row.style.webkitTransform = row.style.transform = 'translateX(' + (-shelfFirst * tileStep) + 'px)';
    var arrows = $('platter').children;
    arrows[0].style.visibility = shelfFirst > 0 ? '' : 'hidden';
    arrows[1].style.visibility = shelfFirst + n < shelf.length ? '' : 'hidden';
  }

  /** Scrolls the shelf, one app at a time, so the focused app is shown. */
  function revealShelf() {
    if (gridMode) return;
    var n = Math.min(shelf.length, SHELF_VISIBLE);
    var first = Math.max(0, Math.min(Math.max(shelfFirst, st.shelf - n + 1), Math.min(st.shelf, shelf.length - n)));
    if (first === shelfFirst || !shelf.length) return;
    shelfFirst = first;
    placeTiles();
  }

  // MARK: - Drawer

  var drawerItems = [], drawerInputs = 0;
  // The HDMI ports by what's plugged into them: [name, symbol].
  var OWN_INPUTS = CONFIG.ownInputs || {hdmi4: ['PS5', 'gamepad']};   // lg/barn.js: inga på barnens TV

  function renderDrawer() {
    var d = $('drawer');
    d.innerHTML = '';
    drawerItems = [];
    for (var i = 0; i < inputs.length; i++) {
      var x = inputs[i], own = OWN_INPUTS[x.key];   // what's plugged in, by its own name and symbol
      var label = own ? own[0] : x.label || tr('Live TV');
      drawerItems.push({label: label, symbol: own ? own[1] : x.symbol, off: !x.connected, run: launcher(x.id, label)});
    }
    drawerInputs = drawerItems.length;
    drawerItems.push({label: tr('All Apps'), symbol: 'apps', run: openApps});
    drawerItems.push({label: tr('Home Settings'), symbol: 'settings', run: openSettings});
    if (TV.canOpenSettings) drawerItems.push({label: tr('TV Settings'), symbol: 'tv_settings', run: tvSettings});
    var n = drawerItems.length, gap = 18, groupGap = 56, groups = drawerInputs > 0 && drawerInputs < n ? 2 : 1;
    var tw = Math.min(230, (1760 - Math.max(0, n - groups) * gap - (groups - 1) * groupGap) / Math.max(1, n));
    var xPos = 80;
    for (var k = 0; k < n; k++) {
      if (k === drawerInputs && k > 0) {
        xPos += groupGap - gap;
        el('div', 'row-title', d, tr('Shortcuts')).style.left = (xPos + 4) + 'px';
      }
      if (k === 0 && drawerInputs) el('div', 'row-title', d, tr('Inputs')).style.left = '84px';
      var item = drawerItems[k], key = el('div', 'key glass' + (item.off ? ' off' : ''), d);
      key.style.left = xPos + 'px';
      key.style.width = tw + 'px';
      sym(item.symbol, key);
      el('div', 'label', key, item.label);
      hover(key, Z.DRAWER, k);
      xPos += tw + gap;
    }
    renderPanels();
    updateFocus();
  }

  function renderPanels() {
    var d = $('drawer');
    var old = d.querySelectorAll('.panel');
    for (var o = 0; o < old.length; o++) d.removeChild(old[o]);
    var wx = Prefs.weather(), coins = Data.activeCoins(), qt = coins.length > 0;
    // The weather sits in its own box at the top left of the home screen (renderTopWeather), not in the drawer.
    renderTopWeather(wx);
    wx = false;
    var split = 80 + 1760 * 0.585;
    if (qt) {
      var q = el('div', 'panel glass', d);
      q.id = 'prices';
      var left = wx ? split + 16 : 80;
      q.style.left = left + 'px';
      q.style.width = (1840 - left) + 'px';
      renderPrices(q, coins);
    }
  }

  /** The weather in a glass box at the top left: the symbol and the temperature, the sky, the city, high and low. */
  function renderTopWeather(on) {
    var box = $('wxtop');
    setClass(body, 'wxtop', on);
    if (!on) { if (box) box.parentNode.removeChild(box); return; }
    if (!box) { box = el('div', 'glass', $('top')); box.id = 'wxtop'; }
    box.innerHTML = '';
    var w = Data.weather;
    if (!w) {
      el('span', 'info', box).appendChild(el('div', 'cond', null, Data.city || tr('Weather')));
      return;
    }
    sym(Data.symbol(w.code, w.isDay), box);
    el('span', 'temp', box, Data.degrees(w.temp));
    var info = el('span', 'info', box);
    el('div', 'cond', info, Data.condition(w.code, w.isDay));
    el('div', 'meta', info, (Data.city ? Data.city + '  ·  ' : '') + trf('H:{max}', {max: Data.degrees(w.max)}) + '  ' + trf('L:{min}', {min: Data.degrees(w.min)}));
    // Home Settings → Forecast, as the drawer had it: the next 6 hours or the next 5 days (hours until there are days).
    var days = Prefs.forecast() === 'days' && w.days && w.days.length > 0, list = days ? w.days : w.hours, n = days ? 5 : 6;
    if (list && list.length) {
      el('span', 'split', box);
      var row = el('span', 'hours', box);
      for (var i = 0; i < list.length && i < n; i++) {
        var h = el('span', 'hour' + (days ? ' day' : ''), row), x = list[i];
        el('div', 't', h, days ? Data.weekday(x.at) : Data.hour(x.at));
        sym(Data.symbol(x.code, days || x.day), h);
        var t = el('div', 'd', h, Data.degrees(days ? x.max : x.temp));
        if (days) el('span', 'low', t, Data.degrees(x.min));
      }
    }
  }

  function renderWeather(card) {
    el('div', 'head', card, Data.city || tr('Weather'));
    var w = Data.weather;
    if (!w) {
      el('div', 'cond', card, tr('No weather data right now.')).style.top = '96px';
      return;
    }
    var now = el('div', 'now', card);
    sym(Data.symbol(w.code, w.isDay), now);
    el('span', 'temp', now, Data.degrees(w.temp));
    el('div', 'cond', card, Data.condition(w.code, w.isDay));
    el('div', 'range', card, trf('H:{max}', {max: Data.degrees(w.max)}) + '   ' + trf('L:{min}', {min: Data.degrees(w.min)}));
    el('div', 'split', card);
    // Home Settings → Forecast: the next 6 hours or the next 5 days (the hours until a forecast has days).
    var days = Prefs.forecast() === 'days' && w.days && w.days.length > 0, list = days ? w.days : w.hours, n = days ? 5 : 6;
    var hours = el('div', 'hours', card), width = parseFloat(card.style.width) - 30 - 422, hw = width / n;
    for (var i = 0; list && i < list.length && i < n; i++) {
      var h = el('div', 'hour', hours), x = list[i];
      h.style.left = (hw * i) + 'px';
      h.style.width = hw + 'px';
      el('div', 't', h, days ? Data.weekday(x.at) : Data.hour(x.at));
      sym(Data.symbol(x.code, days || x.day), h);
      var t = el('div', 'd', h, Data.degrees(days ? x.max : x.temp));
      if (days) el('span', 'low', t, Data.degrees(x.min));
    }
    var sun = el('div', 'sun', card);
    if (w.sunrise) { var a = el('span', '', sun); sym('sunrise', a); a.appendChild(document.createTextNode(trf('Sunrise {time}', {time: Data.time(w.sunrise)}))); }
    if (w.sunset) { var b = el('span', '', sun); sym('sunset', b); b.appendChild(document.createTextNode(trf('Sunset {time}', {time: Data.time(w.sunset)}))); }
  }

  function renderPrices(card, coins) {
    el('div', 'head', card, tr('Crypto'));
    var stale = Data.staleness(Data.pricesAt, 5 * 60000);
    el('div', 'side', card, stale ? trf('quotes|{ago}', {ago: stale}) : tr('24h change'));
    for (var j = 0; j < coins.length; j++) {
      var i = coins[j], row = el('div', 'coin', card);
      row.style.top = (86 + 52 * j) + 'px';
      coin(i, row);
      el('span', 'n', row, Data.coinName(i));
      el('span', 'p', row, Data.money(Data.prices[i]));
      var ch = Data.changes[i];
      if (!isNaN(ch)) el('span', 'c ' + (ch >= 0 ? 'up' : 'down'), row, Data.change(ch));
    }
  }

  function openDrawer() {
    if (!drawerItems.length) return;
    var tiles = $('tiles').children;
    st.zone = Z.DRAWER;
    st.drawer = Math.min(drawerItems.length - 1, nearest(document.querySelectorAll('#drawer .key'), centerX(tiles[st.shelf])));
    updateFocus();
  }

  /** The picks are on screen: a TMDB key, and Home Settings → Film picks on. */
  function picksShown() { return Data.hasKey() && Prefs.picksOn(); }

  function closeDrawer() {
    var keys = document.querySelectorAll('#drawer .key');
    st.zone = Z.SHELF;
    if (shelf.length && gridMode) {   // back to the nearest icon in the bottom row
      var all = $('tiles').children, n = gridCount(), firstLast = Math.floor((n - 1) / gridCols) * gridCols, last = [];
      for (var q = firstLast; q < n; q++) last.push(all[q]);
      st.shelf = firstLast + nearest(last, centerX(keys[st.drawer]));
    } else if (shelf.length) st.shelf = nearest($('tiles').children, centerX(keys[st.drawer]));
    updateFocus();
  }

  // MARK: - Inputs and Shortcuts: sheets from the buttons at the top right (they were the drawer under the favourites)

  var pickItems = [];

  function pickerItems(kind) {
    var out = [];
    if (kind === 'inputs') {
      for (var i = 0; i < inputs.length; i++) {
        var x = inputs[i], own = OWN_INPUTS[x.key], label = own ? own[0] : x.label || tr('Live TV');
        out.push({label: label, symbol: own ? own[1] : x.symbol, off: !x.connected, value: x.connected ? '' : 'Inte ansluten', run: launcher(x.id, label)});
      }
      return out;
    }
    if (kind === 'games') {   // our own games; more come here as they're made
      if (window.Dance) out.push({label: 'Dansgolvet', symbol: 'sparkles', run: function () { Dance.open(); }});
      if (window.Rush) out.push({label: 'Ö-ruset', symbol: 'bolt', run: function () { Rush.open(); }});
      out.push({label: 'Fler spel kommer', symbol: 'gamepad', off: true, value: 'Snart'});
      return out;
    }
    out.push({label: tr('All Apps'), symbol: 'apps', run: openApps, grp: 'Appar'});
    out.push({label: tr('Shelf'), symbol: 'apps', run: openShelfEdit});
    out.push({label: tr('Home Settings'), symbol: 'settings', run: openSettings, grp: 'Inställningar'});
    if (window.Rutor) out.push({label: 'Placera rutor', symbol: 'apps', run: function () { closePicker(); Rutor.open(function () { updateFocus(); }); }});
    if (window.IPTV) out.push({label: 'IPTV-länk', symbol: 'live_tv', run: function () { openKey('iptv'); }});
    var tvFirst = out.length;
    if (TV.canOpenSettings) out.push({label: tr('TV Settings'), symbol: 'tv_settings', run: tvSettings});
    if (TV.name === 'android') {   // kompisens projektor: skärpa och keystone finns i projektorns egen startskärm
      // Jobbets sticka: Google TV:s startsida (Hem på fjärrkontrollen går ändå till Kontor via HomeKeyService, så
      // "Gör Free My TV till startskärm" behövs inte här).
      out.push({label: 'Google TV:s startsida', symbol: 'home', run: function () { TV.stockHome(); }});
    }
    out.push({label: tr('About this TV'), symbol: 'settings', run: openAbout});
    out[tvFirst].grp = 'Den här TV:n';
    return out;
  }

  function openPicker(kind) {
    pickItems = pickerItems(kind);
    var box = $('picker').firstChild;
    box.innerHTML = '';
    var title = el('div', 'title', box);
    sym(kind === 'inputs' ? 'hdmi' : kind === 'games' ? 'gamepad' : 'apps', title);
    title.appendChild(document.createTextNode(kind === 'inputs' ? tr('Inputs') : kind === 'games' ? 'Spel' : tr('Shortcuts')));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = Math.min(pickItems.length, 7) * 78 + 'px';
    st.pick = 0;
    for (var i = 0; i < pickItems.length; i++) {
      if (pickItems[i].grp) groupTitle(holder, pickItems[i].grp);
      var it = pickItems[i], row = el('div', 'row' + (it.off ? ' dim' : ''), holder);
      sym(it.symbol, row);
      row.appendChild(document.createTextNode(it.label));
      if (it.value) el('span', 'value', row, it.value);
      else sym('chevron_right', el('span', 'value', row));
      hover(row, Z.PICK, i);
      if (kind === 'inputs' && !it.off && st.pick === 0 && i > 0 && pickItems[0].off) st.pick = i;
    }
    if (holder.querySelector('.grp')) list.style.height = 'auto';
    el('div', 'hint', box, 'OK öppnar, Tillbaka stänger.');
    setClass($('picker'), 'open', true);
    st.zone = Z.PICK;
    updateFocus();
  }

  function closePicker() {
    setClass($('picker'), 'open', false);
    st.zone = Z.SHELF;
  }

  // MARK: - All Apps

  function renderApps() {
    var sheet = $('apps');
    sheet.firstChild.textContent = tr('All Apps');
    var grid = sheet.lastChild;
    grid.innerHTML = '';
    for (var i = 0; i < others.length; i++) {
      var r = Math.floor(i / 5), c = i % 5, cell = el('div', 'cell', grid);
      cell.style.left = (130 + c * 340) + 'px';
      cell.style.top = (196 + r * 239) + 'px';
      face(others[i], el('div', 'face', cell), wordFit(others[i].title, 300, 34));
      el('div', 'label', cell, others[i].title);
      hover(cell, Z.APPS, i);
    }
  }

  function openApps() {
    renderApps();
    st.zone = Z.APPS;
    st.grid = 0;
    setClass($('apps'), 'open', true);
    fitLogos($('apps'));
    updateFocus();
  }

  function closeSheets() {
    setClass($('apps'), 'open', false);
    setClass($('settings'), 'open', false);
    setClass($('shelfedit'), 'open', false);
    setClass($('langpick'), 'open', false);
    setClass($('about'), 'open', false);
    setClass($('picker'), 'open', false);
    closeField('citypick');
    closeField('keypick');
    setClass($('citypick'), 'open', false);
    setClass($('keypick'), 'open', false);
    langHint = null;
    st.zone = Z.SHELF;
    updateFocus();
  }

  // MARK: - Home Settings

  function settingRows() {
    var unit = Prefs.temperature(), theme = Prefs.theme();
    var auto = tr('Automatic'), picked = pickedLanguage();
    var rows = [
      {label: tr('Language'), value: picked === 'auto' ? auto : I18N.languageName(picked), opens: true, language: true,
        step: function (d) { if (d >= 0) openLanguages(); }},
      {label: tr('Temperature'), value: unit === 'C' ? '°C' : unit === 'F' ? '°F' : tr('unit|Automatic'),
        step: function (d) { cycle('temperature', ['auto', 'C', 'F'], unit, d); renderPanels(); }},
      {label: tr('Theme'), value: theme === 'light' ? tr('Light') : theme === 'dark' ? tr('Dark') : auto,
        step: function (d) { cycle('theme', ['auto', 'light', 'dark'], theme, d); checkNight(); }},
      {label: tr('Dim'), value: dimName(),
        step: function (d) { cycle('dim', ['off', 'low', 'medium', 'high', 'auto'], Prefs.dim(), d); applyDim(); }},
      {label: tr('Screensaver'), value: {clock: tr('Clock'), hud: 'Kontrollrum', orti: 'O.R.T.I.', neural: 'O.R.T.I. – Neural Intelligence', command: 'O.R.T.I. – Command Center'}[saverMode()] || tr('Photos'),
        step: function (d) { cycle('saver', saverList(), saverMode(), d); }},
      window.CommandSaver ? {label: 'Command Center under arbetstid och Off Duty', toggle: Prefs.cmdWork(),
        step: function () { Prefs.set('cmdWork', !Prefs.cmdWork()); }} : null,
      window.CommandSaver ? {label: 'Visa Command Center nu', value: '', opens: true,
        step: function (d) { if (d >= 0) { closeSheets(); setTimeout(function () { if (window.CommandSaver) { CommandSaver.show(); restLater(); } }, 400); } }} : null,
      {label: 'Skärmsläckare efter', value: Prefs.saverAfter() + ' min',
        step: function (d) { cycle('saverAfter', [2, 5, 10, 15, 30], Prefs.saverAfter(), d); }},
      {label: 'Stickans skärmsläckare', value: {always: 'Aldrig, O.R.T.I. håller skärmen vaken', day: 'Bara kvällar och helger', system: 'Som stickan är inställd'}[Prefs.keepAwake()]
          + (canKeepAwake() ? '' : ' (kräver appen 1.7)'),
        step: function (d) { cycle('keepAwake', ['always', 'day', 'system'], Prefs.keepAwake(), d); keepAwake(); }},
      {label: tr('Holidays'), toggle: Prefs.holidays(),
        step: function () { Prefs.set('holidays', !Prefs.holidays()); if (window.Festive) Festive.update(); renderClock(); }},
      {label: tr('iOS look'), toggle: Prefs.ios(),
        step: function () { Prefs.set('ios', !Prefs.ios()); checkNight(); renderShelf(); }},
      {label: tr('Film picks'), toggle: Prefs.picksOn(),
        step: function () { Prefs.set('picksOn', !Prefs.picksOn()); renderCards(); updateFocus(); }},
      {label: tr('Picks per tab'), value: String(Prefs.cards()),
        step: function (d) { Prefs.set('cards', 3 + (Prefs.cards() - 3 + (d || 1) + 4) % 4); renderCards(); }},
      {label: tr('Cartoons and anime'), toggle: !Prefs.hideAnimation(),
        step: function () { Prefs.set('hideAnimation', !Prefs.hideAnimation()); Data.refresh(); }},
      {label: tr('Watch from the screensaver'), toggle: Prefs.saverWatch(),
        step: function () { Prefs.set('saverWatch', !Prefs.saverWatch()); }},
      {label: tr('Weather widget'), toggle: Prefs.weather(),
        step: function () { Prefs.set('weather', !Prefs.weather()); renderPanels(); }},
      {label: (CONFIG.team && CONFIG.team.label) || tr('Barça box'), toggle: Prefs.barca(),
        step: function () { Prefs.set('barca', !Prefs.barca()); if (window.BarcaBox) BarcaBox.refresh(); }},
      {label: tr('Weather background'), toggle: Prefs.weatherBg(),
        step: function () { Prefs.set('weatherBg', !Prefs.weatherBg()); bgUrl = null; checkNight(); followSoon(); }},
      {label: tr('City'), value: Prefs.city() || '—', opens: true, city: true,
        step: function (d) { if (d >= 0) openCities(); }},
      {label: tr('Forecast'), value: Prefs.forecast() === 'days' ? tr('Next days') : tr('Next hours'),
        step: function (d) { cycle('forecast', ['hours', 'days'], Prefs.forecast(), d); renderPanels(); }},
      {label: tr('Quotes widget'), toggle: Prefs.quotes(),
        step: function () { Prefs.set('quotes', !Prefs.quotes()); Data.settingsChanged(); }}
    ];
    rows = rows.filter(function (r) { return !!r; });   // rader som bara finns på jobbets TV (null annars)
    var names = ['Bitcoin', 'Ethereum', 'Solana', tr('Dollar')];
    var count = Data.currency === 'BRL' ? 4 : 3;
    for (var i = 0; i < count; i++) {
      (function (i) {
        rows.push({label: names[i], toggle: Prefs.quotes() && Prefs.coin(i), dim: !Prefs.quotes(),
          step: function () { if (Prefs.quotes()) { Prefs.setCoin(i, !Prefs.coin(i)); Data.settingsChanged(); } }});
      })(i);
    }
    rows.push({label: tr('TMDB key'), value: Prefs.tmdbKey().length >= 4 ? '•••• ' + Prefs.tmdbKey().slice(-4) : tr('Not set'), opens: true, tmdb: true,
      step: function (d) { if (d >= 0) openKey('tmdb'); }});
    var likedN = Data.taste().length;
    rows.push({label: 'Rensa "För dig"', value: likedN ? likedN + ' titlar' : 'Tom', opens: false,
      step: function () { Data.forgetTaste(); toast('"För dig" börjar om från början.'); renderSettings(); }});
    var iptvLink = Prefs.iptv(), iptvHost = /^https?:\/\/([^\/:?#]+)/i.exec(iptvLink);
    rows.push({label: 'IPTV-länk', value: iptvLink ? (iptvHost ? iptvHost[1] : '••••') : tr('Not set'), opens: true, iptvRow: true,
      step: function (d) { if (d >= 0) openKey('iptv'); }});
    if (window.Holo4) {   // Kontrollrum v5 (holo4.js) är det enda utseendet sedan 2026-12-05 (v2, v4: arkiv/utseenden-fore-v5/)
      var lookApply = function () { if (window.Holo4) Holo4.apply(); };
      var ql = {auto: 'Auto', high: 'Hög', medium: 'Mellan', low: 'Låg'};
      rows.push({label: 'Grafik (kontrollrum)', value: ql[Prefs.holoQuality()], dim: Prefs.look() === 'v2',
        step: function (d) { cycle('holoQuality', ['auto', 'high', 'medium', 'low'], Prefs.holoQuality(), d); lookApply(); }});
    }
    if (window.Holo4) {   // Kontrollrum v4: noderna av och på som Barça-rutan, och nattläget
      var notV4 = !/^v[45]$/.test(Prefs.look());
      var nodeRow = function (label, key) {
        rows.push({label: label, toggle: Prefs.h4node(key), dim: notV4, h4: true,
          step: function () { Prefs.set('h4' + key, !Prefs.h4node(key)); Holo4.relayout(); }});
      };
      nodeRow('System', 'sys');
      nodeRow('Cykler', 'cycles');
      nodeRow('Vecka', 'week');
      rows.push({label: 'Atmosfär', toggle: Prefs.weather(), dim: notV4,
        step: function () { Prefs.set('weather', !Prefs.weather()); renderPanels(); Holo4.relayout(); }});
      rows.push({label: 'Nattläge', value: Prefs.h4night() === 'auto' ? 'Auto 22–07' : 'Av', dim: notV4,
        step: function (d) { cycle('h4night', ['auto', 'off'], Prefs.h4night(), d); Holo4.relayout(); }});
    }
    if (window.OrtiSaver && OrtiSaver.supported()) {   // O.R.T.I.-skärmsläckarna från hemma (orti3d.js, ortihud.js)
      var notOrti = saverMode() !== 'orti' && saverMode() !== 'neural', o3 = function (k, d) { return Prefs.o3(k, d); };
      var o3set = function (k, v) { Prefs.set('o3.' + k, v); OrtiSaver.settingsChanged(); };
      var o3cycle = function (k, list, d0, d) { var i = list.indexOf(o3(k, d0)); o3set(k, list[(i + (d || 1) + list.length) % list.length]); };
      var qn = {auto: 'Auto', low: 'Låg', medium: 'Mellan', ultra: 'Ultra'};
      rows.push({label: 'O.R.T.I. kvalitet', value: qn[o3('quality', 'auto')] || 'Auto', dim: notOrti,
        step: function (d) { o3cycle('quality', ['auto', 'low', 'medium', 'ultra'], 'auto', d); }});
      rows.push({label: 'O.R.T.I. informationspaneler', toggle: o3('panels', true) !== false, dim: notOrti,
        step: function () { o3set('panels', o3('panels', true) === false); }});
      var sn = {'0.6': 'Långsam', '1': 'Normal', '1.5': 'Snabb'};
      rows.push({label: 'O.R.T.I. animationshastighet', value: sn[String(o3('speed', 1))] || 'Normal', dim: notOrti,
        step: function (d) { o3cycle('speed', [0.6, 1, 1.5], 1, d); }});
      rows.push({label: 'O.R.T.I. ljusstyrka', value: Math.round(o3('bright', 1) * 100) + ' %', dim: notOrti,
        step: function (d) { o3cycle('bright', [0.6, 0.8, 1, 1.2], 1, d); }});
      rows.push({label: 'O.R.T.I. nattläge', value: o3('night', 'auto') === 'auto' ? 'Auto 22–07' : 'Av', dim: notOrti,
        step: function (d) { o3cycle('night', ['auto', 'off'], 'auto', d); }});
      rows.push({label: 'Visa O.R.T.I. nu', value: '', opens: true,
        step: function (d) { if (d >= 0) { closeSheets(); setTimeout(function () { showOrti('orti'); }, 400); } }});
      rows.push({label: 'Visa Neural Intelligence nu', value: '', opens: true,
        step: function (d) { if (d >= 0) { closeSheets(); setTimeout(function () { showOrti('neural'); }, 400); } }});
    }
    if (window.Orti) {   // O.R.T.I. (orti.js): rösten, vad den säger av sig själv, tysta timmar, Azure-nyckeln från mobilen
      var ortiRows = Orti.settingRows(cycle, function () { closeSheets(); if (window.Koppla) Koppla.open(); },
        function () { closeSheets(); if (window.Search && Search.openClaude) setTimeout(function () { Search.openClaude(); }, 300); },
        function () { closeSheets(); }, function (m) { openKey(m); });
      for (var oi = 0; oi < ortiRows.length; oi++) rows.push(ortiRows[oi]);
    }
    if (window.Trafik) {   // kontorets TV (android/kontor.js): trafikrutan och dess TomTom-nyckel
      rows.push({label: 'Trafikruta', toggle: Prefs.traffic(),
        step: function () { Prefs.set('traffic', !Prefs.traffic()); Trafik.refresh(); }});
      rows.push({label: 'Trafikkarta (snabbaste vägen)', toggle: Prefs.trafficMap(),
        step: function () { Prefs.set('trafficMap', !Prefs.trafficMap()); Trafik.refresh(); }});
      var tt = Prefs.tomtomKey();
      rows.push({label: 'Trafiknyckel', value: tt.length >= 4 ? '•••• ' + tt.slice(-4) : tr('Not set'), opens: true, trafikRow: true,
        step: function (d) { if (d >= 0) openKey('trafik'); }});
    }
    if (window.Kalender) {   // kontorets TV: kalenderrutan, länken till Apps Script och en knapp per kalender
      var kalRows = Kalender.settingRows(function () { openKey('kalender'); });
      for (var ki = 0; ki < kalRows.length; ki++) rows.push(kalRows[ki]);
    }
    if (window.OrtiUgglaLage) {   // kontorets TV: kärnan, ugglan eller båda (kontor/uggla.js, docs/uggla.md)
      var ugRows = OrtiUgglaLage.settingRows();
      for (var ui = 0; ui < ugRows.length; ui++) rows.push(ugRows[ui]);
    }
    if (window.Spotify) {   // kontorets TV: Spotify-rutan, ringen som följer musiken, paus för möten (spotify.js)
      var spRows = Spotify.settingRows();
      for (var si = 0; si < spRows.length; si++) rows.push(spRows[si]);
    }
    var sv = Data.services();
    if (sv.length) {
      var someOff = false;   // only the services this TV has count
      for (var q = 0; q < sv.length; q++) someOff = someOff || Prefs.serviceOff(sv[q].key);
      rows.push({label: tr('Picks from'), value: someOff ? tr('services|Some') : tr('services|All'),
        step: function () { Prefs.set('servicesOff', []); Data.settingsChanged(); }});
      for (var j = 0; j < sv.length; j++) {
        (function (key, name) {
          rows.push({label: name, toggle: !Prefs.serviceOff(key), service: true,
            step: function () { Prefs.setServiceOff(key, !Prefs.serviceOff(key)); Data.refresh(); Data.settingsChanged(); }});
        })(sv[j].key, sv[j].name);
      }
    }
    if (nuvio()) {
      var open = Prefs.openPicks();
      rows.push({label: tr('Open picks in'), value: open === 'nuvio' ? 'Nuvio' : tr('Streaming apps'),
        step: function (d) { cycle('openPicks', ['apps', 'nuvio'], open, d); }});
    }
    if (window.Rutor) {   // Rutor (rutor.js): var kalendern, trafiken, Barça-rutan och vädret står, som Favoritappar
      rows.push({label: 'Placera rutor', value: '›', rutor: true, step: function (d) {
        if (d < 0) return;
        closeSheets();
        Rutor.open(function () { openSettings(); for (var ri = 0; ri < rowsNow.length; ri++) if (rowsNow[ri].rutor) st.row = ri; updateFocus(); });
      }});
    }
    if (window.Office && window.Lagen) {   // O.R.T.I. Office (office.js): det viktigaste här, resten i mobilen (Office Control)
      var offOn = Office.enabled(), curMode = Lagen.current(), notOff = !offOn;
      rows.push({label: 'O.R.T.I. Office', toggle: offOn, step: function () { Office.set('on', !Office.enabled()); }});
      var modeList = ['auto', 'morning', 'command', 'lunch', 'eod', 'off', 'std'];
      var modeNow = curMode.source === 'manual' ? curMode.manual : 'auto';
      rows.push({label: 'Arbetsläge', value: modeNow === 'auto' ? 'Automatiskt (' + Office.MODE_NAME[curMode.mode] + ')' : Office.MODE_NAME[modeNow], dim: notOff,
        step: function (d) {
          var mi = modeList.indexOf(modeNow);
          modeNow = modeList[(mi + (d < 0 ? -1 : 1) + modeList.length) % modeList.length];
          Lagen.choose(modeNow, false);
        }});
      var fs = window.Fokus ? Fokus.state() : null;
      rows.push({label: 'Deep Focus', value: fs ? 'Avsluta (' + Math.ceil(fs.left / 60000) + ' min kvar)' : 'Starta ' + Office.get('focus.def') + ' min', dim: notOff,
        step: function (d) { if (d < 0 || !window.Fokus) return; if (Fokus.active()) Fokus.stop(); else Fokus.start(Office.get('focus.def')); }});
      rows.push({label: 'Integritetsläge', toggle: Office.get('mod.privacy') === true, dim: notOff, step: function () { Office.set('mod.privacy', Office.get('mod.privacy') !== true); }});   // Off Duty är alltid anonymt
      if (window.Uppdrag && Uppdrag.source) {   // Mission Control läser Påminnelser: adressen till Genvägen på iPhonen
        var src = Uppdrag.source();
        rows.push({label: 'Påminnelser (iPhone)', value: (src.at ? src.n + ' st · ' : '') + 'Visa länken ›', dim: notOff, step: function (d) {
          if (d < 0 || !window.Orti || !Orti.showText) return;
          closeSheets();
          setTimeout(function () { Orti.showText('Påminnelser till Genvägar på iPhonen:  ' + Uppdrag.source().url.replace('https://', ''), 60000); }, 400);
        }});
      }
    }
    if (window.FMTV_LOADER && FMTV_LOADER.channels) {   // jobbappen 1.9.0+: vilken kodversion appen läser (android/index.html)
      var chName = CHANNEL_NAME[codeChannel()] || codeChannel();
      rows.push({label: 'Kodversion', value: chName + (FMTV_LOADER.fallback && !channelWanted ? ' · säker version' : ''), step: function (d) {
        var list = ['main', 'orti-office', 'kontor-saker'], i = list.indexOf(codeChannel());
        channelWanted = list[(i + (d < 0 ? -1 : 1) + list.length) % list.length];
        try {
          if (channelWanted === 'main') localStorage.removeItem('fmtv.channel'); else localStorage.setItem('fmtv.channel', channelWanted);
          localStorage.removeItem('fmtv.bad');
        } catch (e) {}
        clearTimeout(channelTimer);
        toast('Kodversion: ' + CHANNEL_NAME[channelWanted] + '. Startar om om 4 s…');
        channelTimer = setTimeout(function () { location.reload(); }, 4000);
      }});
    }
    rows.push({label: tr('Shelf'), value: '›', shelf: true, step: function (d) { if (d >= 0) openShelfEdit(); }});
    rows.push({label: tr('About this TV'), value: '›', about: true, step: function (d) { if (d >= 0) openAbout(); }});
    if (TV.canOpenSettings) rows.push({label: tr('TV Settings'), value: '›', step: function (d) { if (d >= 0) tvSettings(); }});
    return groupSettings(rows);
  }

  /** Skärmsläckarna som går att välja: Kontrollrum (hud.js) där den finns; O.R.T.I. och Neural kräver WebGL. */
  function saverList() {
    var l = ['photos', 'clock'];
    if (window.Hud) l.push('hud');   // jobbets Kontrollrum (hud.js)
    if (window.CommandSaver) l.push('command');   // O.R.T.I. – Command Center (kommando.js)
    if (window.OrtiSaver && OrtiSaver.supported()) l.push('orti', 'neural');
    return l;
  }

  // Kodversion (Hemskärm, jobbappen 1.9.0+): main, testgrenen eller den sparade versionen före O.R.T.I. Office v5.
  var CHANNEL_NAME = {'main': 'Vanlig', 'orti-office': 'Test (orti-office)', 'kontor-saker': 'Sparad före v5'};
  var channelWanted = '', channelTimer = 0;
  function codeChannel() { return channelWanted || (window.FMTV_LOADER && FMTV_LOADER.channel) || 'main'; }

  function cycle(name, values, current, d) {
    var i = values.indexOf(current);
    Prefs.set(name, values[(i + (d || 1) + values.length) % values.length]);
  }

  var rowsNow = [];

  function renderSettings() {
    var box = $('settings').firstChild;
    box.innerHTML = '';
    var title = el('div', 'title', box);
    sym('settings', title);
    title.appendChild(document.createTextNode(tr('Home Settings')));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    rowsNow = settingRows();
    list.style.height = Math.min(rowsNow.length, 7) * 78 + 'px';
    for (var i = 0; i < rowsNow.length; i++) {
      if (rowsNow[i].grp && (i === 0 || rowsNow[i - 1].grp !== rowsNow[i].grp)) groupTitle(holder, rowsNow[i].grp);
      var r = rowsNow[i], row = el('div', 'row' + (r.dim ? ' dim' : ''), holder, r.label);
      if (r.toggle !== undefined) setClass(el('div', 'toggle', row), 'on', r.toggle);
      else {
        var v = el('span', 'value', row);
        if (r.value === '›') v.textContent = '›';
        else if (r.opens) { v.appendChild(document.createTextNode(r.value)); el('span', 'chev', v, '›'); }
        else {
          el('span', 'chev', v, '‹');
          if (r.swatch) {   // färgprick framför värdet (lägesfärgerna, kontor/uggla.js)
            var sw = el('span', 'swatch', v);
            sw.style.cssText = 'display:inline-block;width:22px;height:22px;border-radius:11px;margin:0 12px 0 4px;vertical-align:-3px;' +
              'box-shadow:0 0 0 2px rgba(255,255,255,.25);background:' + r.swatch;
          }
          v.appendChild(document.createTextNode(r.value)); el('span', 'chev', v, '›');
        }
      }
      hover(row, Z.SETTINGS, i);
    }
    if (holder.querySelector('.grp')) list.style.height = '624px';
    el('div', 'hint', box, tr('OK or the arrows change the value.'));
    updateFocus();
  }

  function openSettings() {
    st.zone = Z.SETTINGS;
    st.row = 0;
    renderSettings();
    setClass($('settings'), 'open', true);
    updateFocus();
  }

  // MARK: - Language: a list of every catalogue in its own name, as on Android (moving through it doesn't switch the app)

  var langHint = null;

  function languageChoices() {
    return ['auto'].concat(I18N.languages());
  }

  /** The language in use: "auto", or the catalogue the setting resolved to ("pt-BR" in config.properties is "pt"). */
  function pickedLanguage() {
    return Prefs.language() === 'auto' ? 'auto' : I18N.lang;
  }

  function renderLanguages() {
    var box = $('langpick').firstChild, choices = languageChoices(), current = choices.indexOf(pickedLanguage());
    box.innerHTML = '';
    el('div', 'title', box, tr('Language'));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = Math.min(choices.length, 7) * 78 + 'px';
    for (var i = 0; i < choices.length; i++) {
      var row = el('div', 'row', holder, choices[i] === 'auto' ? tr('Automatic') : I18N.languageName(choices[i]));
      if (i === current) sym('check', el('span', 'value', row));
      hover(row, Z.LANG, i);
    }
    langHint = el('div', 'hint', box);
    updateFocus();
  }

  function openLanguages() {
    setClass($('settings'), 'open', false);
    st.zone = Z.LANG;
    st.lang = Math.max(0, languageChoices().indexOf(pickedLanguage()));
    renderLanguages();
    setClass($('langpick'), 'open', true);
    updateFocus();
  }

  /** OK: the language under the focus; Back: none. Either way, back to Home Settings, on the Language row. */
  function closeLanguages(pick) {
    setClass($('langpick'), 'open', false);
    langHint = null;
    var code = languageChoices()[st.lang];
    if (pick && code !== pickedLanguage()) {
      Prefs.set('language', code);
      I18N.set(Prefs.language());
      renderAll();
      Data.refresh();   // the picks' titles and genres come in the new language
    }
    openSettings();
    for (var i = 0; i < rowsNow.length; i++) if (rowsNow[i].language) st.row = i;
    updateFocus();
  }

  // MARK: - Text fields: typed with the TV's keyboard (the city, the TMDB key)

  /** A row with a text field; on the TV, the focus in it brings up the keyboard. */
  function textField(holder, zone, value, placeholder, label) {
    var field = el('input', '', el('div', 'row field', holder));
    field.type = 'text';
    field.value = value;
    field.placeholder = placeholder;
    field.setAttribute('aria-label', label);
    field.setAttribute('autocomplete', 'off');
    field.setAttribute('spellcheck', 'false');
    hover(field.parentNode, zone, 0);
    return field;
  }

  function fieldOf(sheet) { return $(sheet).querySelector('input'); }

  function typingIn(sheet) { var f = fieldOf(sheet); return !!f && document.activeElement === f; }

  /** Into the field: the TV shows its keyboard. */
  function openField(sheet) {
    var f = fieldOf(sheet);
    if (!f) return;
    f.focus();
    try { f.setSelectionRange(f.value.length, f.value.length); } catch (e) {}
  }

  function closeField(sheet) {
    if (typingIn(sheet)) fieldOf(sheet).blur();
  }

  // MARK: - City: typed with the TV's keyboard, found by Open-Meteo, as on Android (the weather is for its coordinates)

  var cityFound = [], cityStatus = '', cityTimer = 0, citySeq = 0;

  /** The field to type in, the Search row, then the places found. */
  function cityRows() { return 2 + cityFound.length; }

  function renderCities() {
    var box = $('citypick').firstChild, old = fieldOf('citypick'), typed = old ? old.value : '', inField = typingIn('citypick');
    box.innerHTML = '';
    el('div', 'title', box, tr('City'));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = Math.min(cityRows(), 7) * 78 + 'px';
    textField(holder, Z.CITY, typed, tr("Type the city's name"), tr('City'));
    var search = el('div', 'row', holder, tr('Search'));
    sym('chevron_right', el('span', 'value', search));
    hover(search, Z.CITY, 1);
    for (var i = 0; i < cityFound.length; i++) {
      var row = el('div', 'row', holder, cityFound[i].label);
      hover(row, Z.CITY, 2 + i);
    }
    el('div', 'hint', box, cityStatus || tr('OK picks, Back cancels.'));
    if (inField) openField('citypick');   // a message that went away while typing: the keyboard stays
    updateFocus();
  }

  function openCities() {
    setClass($('settings'), 'open', false);
    st.zone = Z.CITY;
    st.city = 0;
    cityFound = [];
    cityStatus = '';
    $('citypick').firstChild.innerHTML = '';
    renderCities();
    setClass($('citypick'), 'open', true);
    openField('citypick');
  }

  function setCityStatus(text) {
    cityStatus = text;
    clearTimeout(cityTimer);
    // Clears only the hint: a new render would rebuild the field and interrupt the TV's keyboard while someone types.
    if (text && text !== tr('Searching…')) cityTimer = setTimeout(function () {
      cityStatus = '';
      var hint = st.zone === Z.CITY && $('citypick').querySelector('.hint');
      if (hint) hint.textContent = tr('OK picks, Back cancels.');
    }, 4000);
    if (st.zone === Z.CITY) renderCities();
  }

  function searchCity() {
    var f = fieldOf('citypick'), name = f ? f.value : '';
    closeField('citypick');
    if (!name.trim()) { st.city = 0; openField('citypick'); updateFocus(); return; }
    if (cityStatus === tr('Searching…')) return;
    setCityStatus(tr('Searching…'));
    var mine = ++citySeq;   // an answer for a sheet already closed (and opened again) is dropped
    Data.findCity(name, function (err, found) {
      if (mine !== citySeq) return;
      if (st.zone !== Z.CITY) { cityStatus = ''; return; }
      cityFound = found || [];
      if (cityFound.length) st.city = 2;   // on the first place found
      setCityStatus(err ? trf("Couldn't search now: {error}", {error: err.message}) : cityFound.length ? '' : tr('No city with that name.'));
    });
  }

  /** OK on a place: the weather moves there. Back (pick false): nothing changes. Either way, back on the City row. */
  function closeCities(pick) {
    var place = pick && cityFound[st.city - 2];
    closeField('citypick');
    setClass($('citypick'), 'open', false);
    cityFound = [];
    citySeq++;
    clearTimeout(cityTimer);
    cityStatus = '';
    if (place) {
      Prefs.setCity(place.city, place.lat, place.lon);
      Data.cityChanged();
    }
    openSettings();
    for (var i = 0; i < rowsNow.length; i++) if (rowsNow[i].city) st.row = i;
    updateFocus();
  }

  function activateCity() {
    if (st.city === 0) openField('citypick');
    else if (st.city === 1) searchCity();
    else closeCities(true);
  }

  // MARK: - TMDB key: typed on the TV, so builds without one (the releases) get the picks too; TMDB checks it first

  var keyStatus = '', keyWarn = false, keyTimer = 0, keySeq = 0, keyAsking = false;
  /** The sheet asks for the TMDB key ('tmdb'), the IPTV list's link ('iptv', iptv.js), the TomTom key ('trafik',
   * trafik.js), the calendar script's link ('kalender', kalender.js), or O.R.T.I.'s Fish Audio server ('fish':
   * address#device key) and voice ('fishvoice', fish.js); all only on the TV. Fish Audio's own key never comes here: it
   * lives on the server (proxy/fish). */
  var keyMode = 'tmdb', CHECKING_IPTV = 'Kollar länken mot din IPTV…', CHECKING_TT = 'Provar nyckeln hos TomTom…', CHECKING_FISH = 'Provar Fish-servern…',
    CHECKING_KAL = 'Hämtar dina kalendrar…';
  var FISH_SHEET = {
    fish: {title: 'Fish-server', field: 'https://orti-fish.….workers.dev#enhetsnyckel', remove: 'Ta bort servern',
      ask: 'Ta bort Fish-servern?', has: function () { return !!Prefs.orti('fishServer', ''); },
      steps: 'Adressen till din Cloudflare Worker (proxy/fish i repot), ett #, och enhetsnyckeln du lade i DEVICE_KEYS.\n'
        + 'Fish Audio-nyckeln skrivs aldrig här: den ligger bara på servern (FISH_API_KEY).\n'
        + 'Tips: knappen Mobilen gör mobilen till tangentbord, så kan du klistra in raden.'},
    fishvoice: {title: 'Röst-ID (Fish Audio)', field: 'reference_id, 32 tecken', remove: 'Använd Fish standardröst',
      ask: 'Använda Fish standardröst?', has: function () { return !!Prefs.orti('fishVoice', ''); },
      steps: 'ID:t för rösten på fish.audio (sidan för rösten → Copy ID). Välj en egen eller en fri röst, inte en kopia av en skådespelare.\n'
        + 'Modellen är alltid gratis (s2.1-pro-free) om du inte själv väljer Pro under O.R.T.I.'}
  };
  function fishSheet() { return FISH_SHEET[keyMode] || null; }

  function keyOnTV() {
    if (fishSheet()) return fishSheet().has();
    return keyMode === 'iptv' ? !!Prefs.iptv() : keyMode === 'trafik' ? !!Prefs.tomtomKey()
      : keyMode === 'kalender' ? !!Prefs.kal('url', '') : Prefs.tmdbKeyOnTV();
  }
  function keyChecking() { return keyStatus === tr('Checking the key with TMDB…') || keyStatus === CHECKING_IPTV || keyStatus === CHECKING_TT || keyStatus === CHECKING_FISH
      || keyStatus === CHECKING_KAL; }

  function keyRows() { return keyAsking ? 2 : keyOnTV() ? 3 : 2; }

  function keySteps() {
    if (fishSheet()) return fishSheet().steps;
    if (keyMode === 'kalender') return 'Länken till ditt kalenderskript (kontor/kalender-script.gs i repot), slutar på /exec. '
      + 'Den sparas bara på TV:n.\n'
      + 'script.google.com → Nytt projekt → klistra in skriptet → Driftsätt som webbapp (Kör som: Jag, Åtkomst: Alla).\n'
      + 'Tips: knappen Mobilen gör mobilen till tangentbord, så kan du klistra in länken.';
    if (keyMode === 'trafik') return 'Nyckeln hämtar restiden hem med köer från TomTom. Den sparas bara på TV:n.\n'
      + 'Gratis: developer.tomtom.com → Dashboard → Keys (Routing API ska vara med).\n'
      + 'Tips: knappen Mobilen gör mobilen till tangentbord, så kan du klistra in nyckeln.';
    if (keyMode === 'iptv') return 'Din M3U-länk eller Xtream-inloggning (samma länk som i GitHub-hemligheten EPG_URL). '
      + 'Den sparas bara på TV:n och används för att spela Barças matcher från Barça-rutan.\n'
      + 'Tips: i SmartThings-appen på mobilen kan du klistra in länken i TV:ns tangentbord.';
    return tr("The key brings the picks: what's trending on your streaming apps, with their photos on the screensaver.") + '\n'
      + tr('Free, and it takes two minutes:') + '\n1. ' + tr('Create an account at themoviedb.org.')
      + '\n2. ' + tr('Open Settings → API and request a developer key.');
  }

  function renderKey() {
    var box = $('keypick').firstChild, old = fieldOf('keypick'), typed = old ? old.value : '', inField = typingIn('keypick');
    box.innerHTML = '';
    var iptv = keyMode === 'iptv', tt = keyMode === 'trafik', kal = keyMode === 'kalender', fs = fishSheet();
    el('div', 'title', box, keyAsking ? (fs ? fs.ask : iptv ? 'Ta bort IPTV-länken?' : tt ? 'Ta bort trafiknyckeln?' : kal ? 'Ta bort kalenderlänken?' : tr('Remove the TMDB key?'))
      : (fs ? fs.title : iptv ? 'IPTV-länk' : tt ? 'Trafiknyckel (TomTom)' : kal ? 'Kalenderlänk (Google Kalender)' : tr('TMDB key')));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = keyRows() * 78 + 'px';
    if (keyAsking) {
      hover(el('div', 'row', holder, tr('Cancel')), Z.KEY, 0);
      hover(el('div', 'row', holder, tr('Remove')), Z.KEY, 1);
      updateFocus();
      return;
    }
    var keyField = fs ? textField(holder, Z.KEY, typed, fs.field, fs.title)
      : iptv ? textField(holder, Z.KEY, typed, 'http://…', 'IPTV-länk')
      : tt ? textField(holder, Z.KEY, typed, 'TomTom API-nyckel', 'Trafiknyckel')
      : kal ? textField(holder, Z.KEY, typed, 'https://script.google.com/macros/s/…/exec', 'Kalenderlänk')
      : textField(holder, Z.KEY, typed, tr('API Read Access Token or API Key'), tr('TMDB key'));
    // A v3 key is lowercase hex: the TV's keyboard mustn't capitalize it (the city's field wants capitals).
    keyField.setAttribute('autocapitalize', 'none');
    keyField.setAttribute('autocorrect', 'off');
    var save = el('div', 'row', holder, tr('Save'));
    sym('chevron_right', el('span', 'value', save));
    hover(save, Z.KEY, 1);
    if (keyOnTV()) hover(el('div', 'row', holder, fs ? fs.remove : iptv || kal ? 'Ta bort länken' : tt ? 'Ta bort nyckeln' : tr('Remove the key')), Z.KEY, 2);
    if (keyStatus) setClass(el('div', 'hint', box, keyStatus), 'warn', keyWarn);
    el('div', 'hint steps', box, keySteps());
    if (inField) openField('keypick');
    updateFocus();
  }

  function openKey(mode) {
    keyMode = mode === 'iptv' || mode === 'trafik' || mode === 'kalender' || FISH_SHEET[mode] ? mode : 'tmdb';
    setClass($('settings'), 'open', false);
    st.zone = Z.KEY;
    st.key = 0;
    keyStatus = '';
    keyAsking = false;
    $('keypick').firstChild.innerHTML = '';
    renderKey();
    setClass($('keypick'), 'open', true);
    openField('keypick');
  }

  function setKeyStatus(text, warn) {
    keyStatus = text;
    keyWarn = !!warn;
    clearTimeout(keyTimer);
    if (text && text !== tr('Checking the key with TMDB…') && text !== CHECKING_IPTV && text !== CHECKING_TT && text !== CHECKING_FISH
      && text !== CHECKING_KAL) keyTimer = setTimeout(function () {
      keyStatus = '';
      var line = st.zone === Z.KEY && $('keypick').querySelector('.hint:not(.steps)');
      if (line) line.parentNode.removeChild(line);
    }, 6000);
    if (st.zone === Z.KEY) renderKey();
  }

  function cleanKey(typed) {
    var key = typed.replace(/\s+/g, '');
    return /^[A-Za-z0-9._-]{16,1024}$/.test(key) ? key : '';
  }

  function saveKey() {
    var f = fieldOf('keypick'), typed = f ? f.value : '', key = cleanKey(typed);
    closeField('keypick');
    if (!typed.replace(/\s+/g, '')) { st.key = 0; openField('keypick'); updateFocus(); return; }
    if (keyChecking()) return;
    if (keyMode === 'iptv') { saveIptv(typed.replace(/\s+/g, '')); return; }
    if (keyMode === 'trafik') { saveTrafik(key); return; }
    if (keyMode === 'fish') { saveFish(typed.replace(/\s+/g, '')); return; }
    if (keyMode === 'fishvoice') { saveFishVoice(typed.replace(/\s+/g, '')); return; }
    if (keyMode === 'kalender') { saveKalender(typed.replace(/\s+/g, '')); return; }
    if (!key) { setKeyStatus(tr("That doesn't look like a TMDB key."), true); return; }
    setKeyStatus(tr('Checking the key with TMDB…'));
    var mine = ++keySeq;   // an answer for a sheet already closed is dropped
    Data.checkKey(key, function (err) {
      if (mine !== keySeq || st.zone !== Z.KEY) return;
      if (err) { setKeyStatus(err.rejected ? tr('TMDB refused this key.') : trf("Couldn't reach TMDB: {error}", {error: err.message}), true); return; }
      Prefs.set('tmdbKey', key);
      if (fieldOf('keypick')) fieldOf('keypick').value = '';
      Data.keyChanged();
      setKeyStatus(tr('Saved. The picks arrive in a moment.'));
    });
  }

  /** The IPTV link: tried first (the channel list must load), then kept on the TV only. */
  function saveIptv(link) {
    if (!/^https?:\/\/[^\s\/]+/i.test(link)) { setKeyStatus('Det ser inte ut som en länk (den börjar med http:// eller https://).', true); return; }
    if (!window.IPTV) { setKeyStatus('IPTV-delen har inte laddats. Starta om appen.', true); return; }
    setKeyStatus(CHECKING_IPTV);
    var mine = ++keySeq;
    IPTV.check(link, function (err, n) {
      if (mine !== keySeq || st.zone !== Z.KEY) return;
      if (err) { setKeyStatus('Kunde inte läsa listan: ' + err.message + '.', true); return; }
      Prefs.set('iptv', link);
      if (fieldOf('keypick')) fieldOf('keypick').value = '';
      setKeyStatus('Sparad. ' + n + ' kanaler hittades. OK på Barça-rutan spelar matchen.');
    });
  }

  /** The TomTom key: TomTom answers a route with it first, then it's kept on the TV only. */
  function saveTrafik(key) {
    if (!key) { setKeyStatus('Det ser inte ut som en TomTom-nyckel.', true); return; }
    if (!window.Trafik) { setKeyStatus('Trafikrutan har inte laddats. Starta om appen.', true); return; }
    setKeyStatus(CHECKING_TT);
    var mine = ++keySeq;
    Trafik.check(key, function (err) {
      if (mine !== keySeq || st.zone !== Z.KEY) return;
      if (err) { setKeyStatus(err.rejected ? 'TomTom godkände inte nyckeln.' : 'Kunde inte nå TomTom: ' + err.message + '.', true); return; }
      Prefs.set('tomtomKey', key);
      if (fieldOf('keypick')) fieldOf('keypick').value = '';
      Trafik.refresh();
      setKeyStatus('Sparad. Trafikrutan visar restiden hem.');
    });
  }

  /** O.R.T.I.:s Fish-server: adress#enhetsnyckel. Servern provas (ett tomt anrop, inget ljud) innan den sparas. */
  function saveFish(line) {
    var m = /^(https:\/\/[^\s#]+?)\/*#([A-Za-z0-9._~-]{16,200})$/.exec(line);
    if (!m) { setKeyStatus('Skriv adressen (https://…), ett # och enhetsnyckeln (minst 16 tecken).', true); return; }
    if (!window.FishVoice) { setKeyStatus('Fish-delen har inte laddats. Starta om appen.', true); return; }
    setKeyStatus(CHECKING_FISH);
    var mine = ++keySeq;
    FishVoice.check(m[1], m[2], function (err) {
      if (mine !== keySeq || st.zone !== Z.KEY) return;
      if (err) { setKeyStatus(err, true); return; }
      Prefs.set('orti.fishServer', m[1]);
      Prefs.set('orti.fishKey', m[2]);
      Prefs.set('orti.provider', 'fish');
      if (fieldOf('keypick')) fieldOf('keypick').value = '';
      setKeyStatus('Sparad. O.R.T.I. talar nu med Fish Audio (gratismodellen). Testa rösten under O.R.T.I.');
    });
  }

  /** Fish Audios röst-ID (reference_id): bokstäver och siffror; Fish säger själv till om rösten inte finns. */
  function saveFishVoice(id) {
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(id)) { setKeyStatus('Det ser inte ut som ett röst-ID (32 tecken från fish.audio).', true); return; }
    Prefs.set('orti.fishVoice', id);
    if (fieldOf('keypick')) fieldOf('keypick').value = '';
    setKeyStatus('Sparat. Testa rösten under O.R.T.I.');
  }

  /** The calendar script's link: it must answer with the calendars first, then it's kept on the TV only. */
  function saveKalender(link) {
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/i.test(link)) {
      setKeyStatus('Länken ska börja med https://script.google.com/ och sluta på /exec.', true);
      return;
    }
    if (!window.Kalender) { setKeyStatus('Kalenderrutan har inte laddats. Starta om appen.', true); return; }
    setKeyStatus(CHECKING_KAL);
    var mine = ++keySeq;
    Kalender.check(link, function (err, n) {
      if (mine !== keySeq || st.zone !== Z.KEY) return;
      if (err) { setKeyStatus('Kunde inte läsa kalendrarna: ' + err.message + '.', true); return; }
      Prefs.set('kal.url', link);
      if (fieldOf('keypick')) fieldOf('keypick').value = '';
      Kalender.refresh();
      setKeyStatus('Sparad. ' + n + (n === 1 ? ' kalender' : ' kalendrar') + ' hittades: slå på dem under Inställningar → Hemskärm.');
    });
  }

  /** Back to config.properties' key (none in the releases): the picks go. */
  function removeKey() {
    if (keyMode === 'iptv') { Prefs.set('iptv', undefined); if (window.IPTV) IPTV.forget(); closeKey(); return; }
    if (keyMode === 'trafik') { Prefs.set('tomtomKey', undefined); closeKey(); if (window.Trafik) Trafik.refresh(); return; }
    if (keyMode === 'fish') { Prefs.set('orti.fishServer', undefined); Prefs.set('orti.fishKey', undefined); Prefs.set('orti.provider', 'standard'); closeKey(); return; }
    if (keyMode === 'fishvoice') { Prefs.set('orti.fishVoice', undefined); closeKey(); return; }
    if (keyMode === 'kalender') { Prefs.set('kal.url', undefined); if (window.Kalender) Kalender.forget(); closeKey(); return; }
    Prefs.set('tmdbKey', undefined);   // left out of the saved settings
    closeKey();
    Data.keyChanged();
  }

  /** Back on the TMDB key row of Home Settings. */
  function closeKey() {
    closeField('keypick');
    setClass($('keypick'), 'open', false);
    keySeq++;
    clearTimeout(keyTimer);
    keyStatus = '';
    keyAsking = false;
    var f = fieldOf('keypick');
    if (f) f.value = '';
    openSettings();
    for (var i = 0; i < rowsNow.length; i++) if (fishSheet() ? rowsNow[i].fishRow === keyMode : keyMode === 'iptv' ? rowsNow[i].iptvRow : keyMode === 'trafik' ? rowsNow[i].trafikRow
      : keyMode === 'kalender' ? rowsNow[i].kalRow : rowsNow[i].tmdb) st.row = i;
    updateFocus();
  }

  function askRemoveKey(on) {
    keyAsking = on;
    keyStatus = '';
    clearTimeout(keyTimer);
    st.key = on ? 0 : 2;
    renderKey();
  }

  function activateKey() {
    if (keyAsking) { if (st.key === 1) removeKey(); else askRemoveKey(false); }
    else if (st.key === 0) openField('keypick');
    else if (st.key === 1) saveKey();
    else askRemoveKey(true);
  }

  // MARK: - About this TV: what to quote when reporting a problem, without LG's or Samsung's slow menus

  function renderAbout(info) {
    var box = $('about').firstChild;
    box.innerHTML = '';
    el('div', 'title', box, tr('About this TV'));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    var rows = [
      [tr('Model'), info && info.model], [tr('Firmware'), info && info.firmware], [tr('System'), info && info.system],
      [tr('IP address'), info && info.ip], [tr('Time zone'), TV.zone()], ['Free My TV', info && info.version]
    ];
    // LG: när Developer Mode förlängdes senast (lg/devmode.js).
    if (window.DevMode) {
      var dm = DevMode.last(), dd = dm ? new Date(dm) : null;
      rows.push(['Developer Mode förlängd', dd ? dd.getDate() + '/' + (dd.getMonth() + 1) + ' ' + dd.getFullYear() : 'Inte än']);
    }
    for (var i = 0; i < rows.length; i++) {
      var row = el('div', 'row', holder), label = el('span', '', row, rows[i][0]);
      fitValue(row, label, el('span', 'value', row, info ? rows[i][1] || tr('Unavailable') : '…'));
    }
    el('div', 'hint', box, tr('Back closes.'));
  }

  /** A long value (Samsung's firmware) gets smaller instead of running over its label, and ends in "…" if even the smallest size is too wide. */
  function fitValue(row, label, value) {
    var room = row.clientWidth - label.offsetWidth - 2 * 24 - 24;   // the row's padding, and a gap after the label
    for (var size = 30; value.offsetWidth > room && size > 18; size -= 2) value.style.fontSize = size - 2 + 'px';
    if (value.offsetWidth > room) { value.style.maxWidth = room + 'px'; setClass(value, 'cut', true); }
  }

  function openAbout() {
    setClass($('settings'), 'open', false);
    st.zone = Z.ABOUT;
    renderAbout(null);
    setClass($('about'), 'open', true);
    updateFocus();
    TV.about(function (info) { if (st.zone === Z.ABOUT) renderAbout(info); });
  }

  function closeAbout() {
    setClass($('about'), 'open', false);
    openSettings();
    for (var i = 0; i < rowsNow.length; i++) if (rowsNow[i].about) st.row = i;
    updateFocus();
  }

  // MARK: - Shelf editor: which apps, in what order

  function editList() {
    var ids = shelf.map(function (a) { return a.id; });
    return {ids: ids, rows: apps.slice().sort(function (a, b) {
      var ia = ids.indexOf(a.id), ib = ids.indexOf(b.id);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      return a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1;
    })};
  }

  function renderShelfEdit() {
    var box = $('shelfedit').firstChild, e = editList();
    box.innerHTML = '';
    var title = el('div', 'title', box);
    sym('apps', title);
    title.appendChild(document.createTextNode(tr('Shelf')));
    var list = el('div', 'list', box), holder = el('div', 'rows', list);
    list.style.height = Math.min(e.rows.length, 7) * 78 + 'px';
    for (var i = 0; i < e.rows.length; i++) {
      var a = e.rows[i], at = e.ids.indexOf(a.id), row = el('div', 'row' + (a.id === grabId ? ' grab' : ''), holder, a.title);
      var place = el('span', 'value', row, a.id === grabId ? '↕  #' + (at + 1) : at >= 0 ? '#' + (at + 1) : tr('shelf|Off'));
      if (at >= 0 && a.id !== grabId) sym('check', place).style.marginLeft = '16px';   // on the shelf: a check, as in the pickers
      hover(row, Z.EDIT, i);
    }
    el('div', 'hint', box, grabId ? 'Flytta med ▲ ▼  ·  OK släpper appen här  ·  ◀ tar bort den från favoriterna'
      : 'OK på en favorit tar upp den så att du kan flytta den med ▲ ▼. OK på en app som är Av lägger till den. ◀ tar bort en favorit.');
    updateFocus();
  }

  // The app picked up to be moved (OK on a favourite): ▲ ▼ move it a place at a time, OK or Back put it down.
  var grabId = null;

  function editOk() {
    var e = editList(), app = e.rows[st.edit];
    if (!app) return;
    if (grabId) { grabId = null; renderShelfEdit(); return; }
    if (e.ids.indexOf(app.id) >= 0) { grabId = app.id; renderShelfEdit(); return; }
    editShelf(0);   // an app that's off: onto the shelf, last
  }

  function editRemove() {
    var e = editList(), app = e.rows[st.edit];
    if (!app || e.ids.indexOf(app.id) < 0) return;
    var keep = st.edit;
    grabId = null;
    editShelf(0);   // on the shelf: off it
    st.edit = Math.min(keep, apps.length - 1);   // the focus stays on the same line
    renderShelfEdit();
  }

  function openShelfEdit() {
    setClass($('settings'), 'open', false);
    st.zone = Z.EDIT;
    st.edit = 0;
    grabId = null;
    renderShelfEdit();
    setClass($('shelfedit'), 'open', true);
    updateFocus();
  }

  function editShelf(dx) {
    var e = editList(), app = e.rows[st.edit];
    if (!app) return;
    var ids = e.ids.slice(), at = ids.indexOf(app.id);
    if (dx === 0) {
      if (at >= 0) ids.splice(at, 1);
      else ids.push(app.id);
    } else {
      if (at < 0) return;
      var to = Math.max(0, Math.min(ids.length - 1, at + dx));
      ids.splice(at, 1);
      ids.splice(to, 0, app.id);
    }
    Prefs.set('shelf', ids);
    pickShelf();
    renderShelf();
    var again = editList();
    for (var i = 0; i < again.rows.length; i++) if (again.rows[i].id === app.id) st.edit = i;
    renderShelfEdit();
  }

  // MARK: - Opening things

  /** Nuvio, when the TV has it: picks can open on its page there (Home Settings, Open picks in). LG only for now:
   *  Samsung's launch passes no data, so Nuvio would open on its Home. */
  function nuvio() {
    if (TV.name !== 'webos') return null;
    for (var i = 0; i < apps.length; i++) if (/nuvio/i.test(apps[i].id) || /^nuvio\b/i.test(apps[i].title)) return apps[i];
    return null;
  }

  function pickTarget(p) {
    if (!p) return null;
    var via = Prefs.openPicks() === 'nuvio' ? nuvio() : null;
    var app = via || Data.appFor(p.app);
    if (!app) return null;
    // Nuvio's own link for the title, as on Android (nuvio://tmdb/movie/603); webOS apps get links as contentTarget.
    return {app: app, params: via ? {contentTarget: 'nuvio://tmdb/' + (p.kind === 'tv' ? 'series' : 'movie') + '/' + p.id} : null};
  }

  function launcher(id, name, params) {
    return function () {
      // The IPTV app gets the IPTV link with it, so it's typed only once (here).
      if (window.IPTV && id === IPTV.APP_ID && Prefs.iptv()) { IPTV.launchApp(null, function (ok) { if (!ok) TV.launch(id, null, function () {}); }); return; }
      if (window.Orti) Orti.opening(name);   // O.R.T.I.: "Öppnar Netflix."
      TV.launch(id, params || null, function (ok) {
        if (!ok) toast(trf("Couldn't open {app}.", {app: name || id}));
      });
    };
  }

  // MARK: - Trailers: OK on a pick plays its trailer (TMDB's YouTube video) in the TV's YouTube app, so it starts at once
  // with no profile to pick; where that can't open, here, over the home screen. Without a trailer: the pick's app, as before.

  function youtubeApp() {
    for (var i = 0; i < apps.length; i++) if (/^youtube$/i.test(apps[i].title)) return apps[i];
    return null;
  }

  var trailerSeq = 0;
  function playTrailer(p) {
    if (!p) return;
    var mine = ++trailerSeq;
    Data.liked(p);   // what he wants to see: "För dig" learns from it
    toast('Hämtar trailern…');
    Data.trailer(p, function (video) {
      if (mine !== trailerSeq) return;
      if (!video) {
        var target = pickTarget(p);
        if (target) { toast('Ingen trailer hittades. Öppnar ' + target.app.title + '.'); launcher(target.app.id, target.app.title, target.params)(); }
        else toast('Ingen trailer hittades.');
        return;
      }
      var yt = youtubeApp();
      TV.youtube(yt ? yt.id : '', video, function (ok) { if (!ok && mine === trailerSeq) trailerHere(video, p.title); });
    });
  }

  var trailerBox = null;
  function trailerHere(video, title) {
    if (!trailerBox) { trailerBox = el('div', '', body); trailerBox.id = 'trailer'; }
    trailerBox.innerHTML = '';
    var f = el('iframe', '', trailerBox);
    f.setAttribute('allow', 'autoplay; encrypted-media');
    f.src = 'https://www.youtube-nocookie.com/embed/' + video + '?autoplay=1&rel=0&playsinline=1';
    el('div', 'hint', trailerBox, (title ? title + '  ·  ' : '') + 'Tillbaka stänger');
    trailerBox.className = 'on';
  }
  function trailerOpen() { return !!(trailerBox && trailerBox.className === 'on'); }
  function closeTrailer() { trailerBox.className = ''; trailerBox.innerHTML = ''; }
  window.addEventListener('keydown', function (e) {
    if (!trailerOpen()) return;
    if (e.keyCode === TV.keys.back || e.keyCode === 27 || e.keyCode === 8) { e.preventDefault(); e.stopPropagation(); closeTrailer(); }
  }, true);

  function tvSettings() {
    TV.settings(function (ok) {
      if (!ok) toast(tr("Couldn't open TV Settings"));
    });
  }

  function liveTV() {
    for (var i = 0; i < inputs.length; i++) if (inputs[i].key === 'live') return inputs[i];
    return null;
  }

  function activate() {
    switch (st.zone) {
      case Z.OFFICE:
        officeOk();
        return;
      case Z.TOP:
        if (st.top < 3) return;
        if (st.top === BARCA) { if (window.BarcaBox && BarcaBox.play) BarcaBox.play(toast); return; }
        var kind = (BUTTONS[st.top - 3] || SHORTCUTS)[0];
        if (kind === 'search') { if (window.Search) Search.open(); }
        else if (kind === 'marvel') { if (window.Marvel) Marvel.open(); }
        else if (kind === 'phone') { if (window.Koppla) Koppla.open(); }
        else if (kind === 'restart') { toast('Startar om…'); setTimeout(function () { location.reload(); }, 400); }
        else if (kind === 'home') { TV.stockHome(function (ok) { if (ok === false) toast('Google TV:s startsida är avstängd på stickan. Den slås på med adb.'); }); }
        else if (kind === 'channels') { if (window.Kanaler) Kanaler.open(); }
        else openPicker(kind);
        return;
      case Z.CARDS:
        playTrailer(cards[st.card]);
        return;
      case Z.SHELF:
        if (shelf[st.shelf]) launcher(shelf[st.shelf].id, shelf[st.shelf].title)();
        return;
      case Z.DRAWER:
        if (drawerItems[st.drawer]) drawerItems[st.drawer].run();
        return;
      case Z.APPS:
        if (others[st.grid]) launcher(others[st.grid].id, others[st.grid].title)();
        return;
      case Z.SETTINGS:
        if (rowsNow[st.row]) { rowsNow[st.row].step(1); if (st.zone === Z.SETTINGS) renderSettings(); }
        return;
      case Z.EDIT:
        editOk();
        return;
      case Z.PICK:
        if (pickItems[st.pick] && !pickItems[st.pick].off) { var run = pickItems[st.pick].run; closePicker(); run(); }
        return;
      case Z.LANG:
        closeLanguages(true);
        return;
      case Z.CITY:
        activateCity();
        return;
      case Z.KEY:
        activateKey();
        return;
      case Z.ABOUT:
        closeAbout();
        return;
    }
  }

  function selectTab(i) {
    if (i === st.tab) return;
    st.tab = i;
    // A tab opens at its first pick, its row at the start: at once, as on Android, not sliding from the last tab's place.
    st.card = 0;
    var holder = $('cards');
    holder.style.webkitTransition = holder.style.transition = 'none';
    renderCards();
    layoutCards();   // renderCards returns early when this tab's picks are the same
    void holder.offsetWidth;   // the row is laid out where it lands before the slide comes back
    holder.style.webkitTransition = holder.style.transition = '';
  }

  function move(dx, dy) {
    var tiles = $('tiles').children, cardNodes = $('cards').children;
    switch (st.zone) {
      case Z.SHELF:
        if (gridMode) {   // rows of round icons: up and down move between the rows first
          var gn = gridCount();
          if (dx) { st.shelf = Math.max(0, Math.min(gn - 1, st.shelf + dx)); break; }
          if (dy > 0 && st.shelf + gridCols < gn) { st.shelf += gridCols; break; }
          if (dy > 0 && Math.floor(st.shelf / gridCols) < Math.floor((gn - 1) / gridCols)) { st.shelf = gn - 1; break; }
          if (dy < 0 && st.shelf - gridCols >= 0) { st.shelf -= gridCols; break; }
        }
        if (dx) st.shelf = Math.max(0, Math.min(shelf.length - 1, st.shelf + dx));
        else if (dy > 0) {   // the picks, when they're below the favourites (the drawer is gone: inputs and shortcuts are up top)
          if (cards.length && hasClass(body, 'picks-below')) { st.zone = Z.CARDS; st.card = Math.min(st.card, cards.length - 1); }
        }
        else if (dy < 0) {
          if (officeOn() && oEnter(tiles[st.shelf] && centerX(tiles[st.shelf]) > 960 ? 'r' : 'l', -1)) break;
          if (cards.length && !hasClass(body, 'picks-below')) { st.zone = Z.CARDS; st.card = nearest(cardNodes, centerX(tiles[st.shelf])); }
          else { st.zone = Z.TOP; st.top = barcaShown() ? BARCA : picksShown() && !picksBelow() ? st.tab : 3; }
        }
        break;
      case Z.CARDS:
        if (dx) st.card = Math.max(0, Math.min(cards.length - 1, st.card + dx));
        else if (dy < 0) { st.zone = Z.TOP; st.top = st.tab; }
        else if (shelf.length && !hasClass(body, 'picks-below')) { st.zone = Z.SHELF; st.shelf = nearest(tiles, centerX(cardNodes[st.card])); }
        break;
      case Z.OFFICE:
        var col = st.oslot.charAt(0), list = oCol(col), at = list.indexOf(st.oslot);
        if (dy < 0) { if (at > 0) st.oslot = list[at - 1]; else { st.zone = Z.TOP; st.top = col === 'r' ? LAST_TOP : 3; } }
        else if (dy > 0) {
          if (at >= 0 && at < list.length - 1) st.oslot = list[at + 1];
          else if (shelf.length) { st.zone = Z.SHELF; st.shelf = col === 'r' ? shelf.length - 1 : 0; }
        }
        else if (dx > 0 && col === 'l') oEnter('r', OCOL.l.indexOf(st.oslot));
        else if (dx < 0 && col === 'r') oEnter('l', OCOL.r.indexOf(st.oslot));
        break;
      case Z.TOP:
        var below = hasClass(body, 'picks-below');
        if (officeOn() && st.top >= 3) {   // O.R.T.I. Office: ner från knapparna till panelerna till höger, vänster till vänster
          if (dy > 0 && oEnter('r', 0)) break;
          if (dx < 0 && st.top === 3 && oEnter('l', 0)) break;
          if (st.top === BARCA && oEnter('r', 0)) break;
        }
        if (st.top === BARCA) {
          if (dy < 0 || dx > 0) st.top = 3;
          else if (dy > 0) { if (cards.length && !below) { st.zone = Z.CARDS; st.card = 0; } else st.zone = Z.SHELF; }
          break;
        }
        if (dy > 0 && st.top >= 3 && barcaShown() && (!cards.length || below)) { st.top = BARCA; break; }
        if (dy > 0 && st.top >= 3 && below) { st.zone = Z.SHELF; break; }
        if (dx < 0 && st.top === 3 && barcaShown() && (!picksShown() || below)) { st.top = BARCA; break; }
        if (below && st.top < 3) {   // the tabs over the picks, below the favourites
          if (dx) { st.top = Math.max(0, Math.min(2, st.top + dx)); selectTab(st.top); }
          else if (dy > 0 && cards.length) { st.zone = Z.CARDS; st.card = Math.min(st.card, cards.length - 1); }
          else if (dy < 0) st.zone = Z.SHELF;
          break;
        }
        if (below && dx < 0 && st.top === 3) break;
        if (dx) {
          st.top = Math.max(picksShown() ? 0 : 3, Math.min(LAST_TOP, st.top + dx));   // without the picks the tabs can't hold focus
          if (st.top < 3) selectTab(st.top);   // as on Apple TV: focusing a tab selects it
        } else if (dy > 0) {
          if (cards.length) { st.zone = Z.CARDS; st.card = Math.min(cards.length - 1, st.top < 3 ? 0 : cards.length - 1); }
          else st.zone = Z.SHELF;
        }
        break;
      case Z.DRAWER:
        if (dx) st.drawer = Math.max(0, Math.min(drawerItems.length - 1, st.drawer + dx));
        else if (dy < 0) { closeDrawer(); return; }
        break;
      case Z.APPS:
        var g = st.grid + dx + dy * 5;
        if (g >= 0 && g < others.length && (dx === 0 || Math.floor(g / 5) === Math.floor(st.grid / 5))) st.grid = g;
        break;
      case Z.SETTINGS:
        if (dy) st.row = Math.max(0, Math.min(rowsNow.length - 1, st.row + dy));
        else if (dx && rowsNow[st.row]) {
          var r = rowsNow[st.row];
          if (r.value !== '›') { r.step(dx); if (st.zone === Z.SETTINGS) renderSettings(); }
        }
        break;
      case Z.EDIT:
        if (grabId) { if (dy) editShelf(dy); else if (dx < 0) editRemove(); return; }
        if (dy) st.edit = Math.max(0, Math.min(apps.length - 1, st.edit + dy));
        else if (dx < 0) { editRemove(); return; }
        break;
      case Z.LANG:
        if (dy) st.lang = Math.max(0, Math.min(languageChoices().length - 1, st.lang + dy));
        break;
      case Z.CITY:
        if (dy) st.city = Math.max(0, Math.min(cityRows() - 1, st.city + dy));
        break;
      case Z.KEY:
        if (dy) st.key = Math.max(0, Math.min(keyRows() - 1, st.key + dy));
        break;
      case Z.PICK:
        if (dy) st.pick = Math.max(0, Math.min(pickItems.length - 1, st.pick + dy));
        break;
    }
    updateFocus();
  }

  function back() {
    if (st.zone === Z.EDIT) {
      if (grabId) { grabId = null; renderShelfEdit(); return; }   // Back puts the app down where it is
      setClass($('shelfedit'), 'open', false);
      openSettings();
      for (var i = 0; i < rowsNow.length; i++) if (rowsNow[i].shelf) st.row = i;   // back on the Shelf row, whatever follows it
      updateFocus();
      return;
    }
    if (st.zone === Z.PICK) { closePicker(); st.zone = Z.TOP; updateFocus(); return; }
    if (st.zone === Z.LANG) { closeLanguages(false); return; }
    if (st.zone === Z.CITY) { closeCities(false); return; }
    if (st.zone === Z.KEY) { if (keyAsking) askRemoveKey(false); else closeKey(); return; }
    if (st.zone === Z.ABOUT) { closeAbout(); return; }
    if (sheetOpen()) { closeSheets(); return; }
    if (st.zone === Z.DRAWER) { closeDrawer(); return; }
    if (st.zone !== Z.SHELF && shelf.length) { st.zone = Z.SHELF; updateFocus(); return; }
    TV.back();
  }

  /** The pointer focuses what it's over (the Magic Remote, or a mouse when previewing). */
  function hover(node, zone, index) {
    node.onmouseover = function () {
      if (saverOn || (sheetOpen() !== (zone === Z.APPS || zone === Z.SETTINGS || zone === Z.EDIT || zone === Z.LANG || zone === Z.CITY || zone === Z.KEY || zone === Z.ABOUT || zone === Z.PICK))) return;
      if (zone === Z.DRAWER && st.zone !== Z.DRAWER) return;
      if (zone !== Z.DRAWER && st.zone === Z.DRAWER && zone !== Z.SHELF) return;
      if (zone === Z.TOP && index < 3 && !picksShown()) return;   // the tabs are hidden without the picks
      if (zone === Z.SHELF && st.zone === Z.DRAWER) closeDrawer();
      st.zone = zone;
      if (zone === Z.TOP) { st.top = index; if (index < 3) selectTab(index); }
      else if (zone === Z.CARDS) st.card = index;
      else if (zone === Z.SHELF) st.shelf = index;
      else if (zone === Z.DRAWER) st.drawer = index;
      else if (zone === Z.APPS) st.grid = index;
      else if (zone === Z.SETTINGS) st.row = index;
      else if (zone === Z.EDIT) st.edit = index;
      else if (zone === Z.LANG) st.lang = index;
      else if (zone === Z.CITY) st.city = index;
      else if (zone === Z.KEY) st.key = index;
      else if (zone === Z.PICK) st.pick = index;
      updateFocus();
    };
    node.onclick = function () { node.onmouseover(); activate(); };
  }

  // MARK: - Toast

  var toastTimer = 0;
  function toast(text) {
    var t = $('toast');
    t.textContent = text;
    setClass(t, 'on', true);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { setClass(t, 'on', false); }, 6000);
  }

  // MARK: - Night, clock, screensaver

  var lastNight = null;

  function checkNight() {
    var night = Data.isNight(Date.now());
    setClass(body, 'night', night);
    setClass(body, 'ios', Prefs.ios());
    var w = Data.weather;
    WeatherBg.update(Prefs.weatherBg(), w ? w.code : null, w ? w.isDay : !night, night);
    if (night === lastNight) return;
    lastNight = night;
    document.documentElement.style.background = night ? '#0B0B0D' : '';
    try { localStorage.setItem('fmtv.night', night ? 'true' : 'false'); } catch (e) {}   // for index.html, next start
  }

  var saverOn = false, idleAt = Date.now(), saverIndex = 0, saverTimer = 0, saverPick = null, ortiOn = false;
  /** Hur länge utan knapptryck innan skärmsläckaren visas (Hemskärm → Skärmsläckare efter; 5 min som standard). */
  // MARK: - Stickans skärmsläckare
  //
  // Kontor räknas som aktivitet: så länge Kontor syns (också med Kontors egen skärmsläckare, O.R.T.I.) säger appen åt
  // Android att hålla skärmen vaken (FMTVAndroid.keepScreenOn, appen 1.7.0). Då startar inte stickans Ambient mode eller
  // viloläge. När en annan app syns gäller stickans vanliga inställningar. Hemskärm → Stickans skärmsläckare.

  var awakeNow = null, wakeSentinel = null;
  function canKeepAwake() { return !!(window.FMTVAndroid && FMTVAndroid.keepScreenOn); }
  function keepAwake() {
    var m = Prefs.keepAwake(), now = new Date(), wd = now.getDay(), h = now.getHours();
    var on = m === 'always' || (m === 'day' && wd >= 1 && wd <= 5 && h >= 7 && h < 19);
    if (canKeepAwake()) {
      if (on === awakeNow) return;
      awakeNow = on;
      try { FMTVAndroid.keepScreenOn(on); } catch (e) {}
      return;
    }
    // Äldre app: webbläsarens Screen Wake Lock, där WebView har den (annars händer inget)
    try {
      if (on && !wakeSentinel && !document.hidden && navigator.wakeLock && navigator.wakeLock.request) {
        navigator.wakeLock.request('screen').then(function (s) { wakeSentinel = s; s.addEventListener('release', function () { wakeSentinel = null; }); }, function () {});
      } else if (!on && wakeSentinel) { wakeSentinel.release(); wakeSentinel = null; }
    } catch (e) {}
  }
  keepAwake();
  setInterval(keepAwake, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { awakeNow = null; keepAwake(); } });

  function saverAfter() { return Prefs.saverAfter() * 60000; }

  /** "photos" (the picks' photos, as it always was) or "clock": what the screen shows when nobody touches it. */
  function saverMode() { return Prefs.saver(); }

  /** Kontrollrum (hud.js) eller Command Center (kommando.js) visas. */
  function hudOn() { return !!((window.Hud && Hud.isOn()) || (window.CommandSaver && CommandSaver.isOn())); }
  /** Command Center: under arbetsdagen (ett Office-läge gäller) i stället för den valda skärmsläckaren, eller när den är vald. */
  function commandNow() {
    if (!window.CommandSaver) return false;
    return saverMode() === 'command' || (Prefs.cmdWork() && CommandSaver.workday());
  }

  /** Dim, as the person picked it: off, low, medium, high, or automatic (medium from 22:00 to 07:00). */
  function dimName() {
    var v = Prefs.dim();
    return v === 'low' ? tr('dim|Low') : v === 'medium' ? tr('dim|Medium') : v === 'high' ? tr('dim|High')
      : v === 'auto' ? tr('Automatic') : tr('Off');
  }

  function dimLevel() {
    var v = Prefs.dim();
    if (v === 'auto') { var h = new Date().getHours(); return h >= 22 || h < 7 ? 2 : 0; }
    return v === 'low' ? 1 : v === 'medium' ? 2 : v === 'high' ? 3 : 0;
  }

  /** The panel's brightness is a private API: this is a black layer over the picture instead. */
  function applyDim() {
    var level = dimLevel();
    $('dim').className = 'layer' + (level ? ' d' + level : '');
  }

  /** The screensaver's photos: picks with an app on the TV. */
  function saverPhotos() {
    return Data.showcase().filter(function (p) { return p.backdrop && Data.usable(p.app); });
  }

  // MARK: - Övergångarna: skärmsläckaren tonar in och ut över en startsida som står still under den

  var restTimer = 0, revealSeq = 0;

  /**
   * Visar lagret när det är byggt. Först ritas det osynligt (prep: synligt men genomskinligt, så att bilden packas upp och
   * texten ritas i förväg), och två bildrutor senare börjar toningen, som då inte har något kvar att vänta på.
   */
  function reveal(layer) {
    var mine = ++revealSeq;
    setClass(layer, 'prep', true);
    function go() { if (mine === revealSeq) setClass(layer, 'on', true); }
    if (window.requestAnimationFrame) requestAnimationFrame(function () { requestAnimationFrame(go); }); else setTimeout(go, 40);
  }
  function conceal(layer) {
    revealSeq++;
    setClass(layer, 'on', false);
    setClass(layer, 'prep', false);
  }

  /** Kontrollrummet vilar först när skärmsläckaren täcker hela startsidan (då syns inte att ringarna stannar). */
  function restLater() {
    clearTimeout(restTimer);
    restTimer = setTimeout(function () {
      if (!saverOn && !ambientOn && !ortiOn && !hudOn()) return;
      if (window.Holo4) Holo4.pause(true);
    }, 1500);
  }

  /** Igång igen direkt när toningen ut har börjat; utan kontrollrummets startsekvens (holo4.js vaknar mjukt). */
  function wakeEngines(now) {
    clearTimeout(restTimer);
    function go() { if (window.Holo4) Holo4.pause(false); }
    if (now) go(); else setTimeout(go, 34);
  }

  function showSaver() {
    var photos = saverPhotos();
    saverOn = true;
    saverPick = null;
    var s = $('saver');
    s.innerHTML = '';
    var a = el('div', 'photo', s), b = el('div', 'photo', s);
    var shade = el('div', 'shade', s);
    if (window.Festive && Festive.into) Festive.into(s, shade);   // the day's animation over the photos, under the clock
    var clock = el('div', 'clock', s);
    el('div', 'time', clock);
    el('div', 'date', clock);
    el('div', 'title', clock);
    var hint = el('div', 'hint', clock);
    var front = a, first = true;
    function next() {
      if (!saverOn) return;
      var p = photos.length ? photos[saverIndex++ % photos.length] : null;
      var back = front === a ? b : a;
      if (p) {
        var url = Data.image(p.backdrop, 'original');
        back.style.backgroundImage = 'url(' + url + ')';
        back.style.webkitTransform = back.style.transform = 'scale(1.0)';
        clock.children[2].textContent = p.title;
        saverPick = p;
        // With Watch from the screensaver on, OK opens this title's app (any other key only closes).
        var target = Prefs.saverWatch() ? pickTarget(p) : null;
        hint.textContent = target ? trf('Press OK to watch on {app} · any other button to close', {app: target.app.title}) : '';
        if (first) {
          // Den första bilden finns redan när skärmsläckaren tonar in: startsidan glider direkt över i bilden,
          // inte via svart. Den laddas först, så att TV:n inte packar upp en stor bild mitt i toningen.
          first = false;
          back.style.webkitTransition = back.style.transition = 'none';
          setClass(back, 'on', true);
          back.offsetWidth;   // läget sätts innan toningen slås på igen
          back.style.webkitTransition = back.style.transition = '';
          front = back;
          var shown = false, img = new Image();
          var show = function () {
            if (shown || !saverOn) return;
            shown = true;
            reveal(s);
            setTimeout(function () { back.style.webkitTransform = back.style.transform = 'scale(1.08) translateX(-1.5%)'; }, 80);
          };
          img.onload = img.onerror = show;
          img.src = url;
          setTimeout(show, 1500);
        } else {
          setTimeout(function () {
            setClass(back, 'on', true);
            setClass(front, 'on', false);
            back.style.webkitTransform = back.style.transform = 'scale(1.08) translateX(-1.5%)';
            front = back;
          }, 60);
        }
      } else if (first) { first = false; reveal(s); }
      tickSaverClock(clock);
      saverTimer = setTimeout(next, 12000);
    }
    if (window.Holo4 && Holo4.saver) Holo4.saver(s, 'photos');   // Kontrollrum v4: skärmsläckaren i samma stil
    next();
    restLater();
  }

  function tickSaverClock(clock) {
    var d = new Date();
    clock.firstChild.textContent = formatDate('format|h:mm', d.getTime());
    clock.children[1].textContent = formatDate('format|EEEE, MMMM d', d.getTime()) + dayName();
  }

  /** Today's holiday, theme day or match day for the screensavers' date lines (festive.js), as on the home screen. */
  function dayName() {
    var day = window.Festive ? Festive.today() : null;
    return day ? '  ·  ' + day.name : '';
  }

  function hideSaver() {
    saverOn = false;
    clearTimeout(saverTimer);
    conceal($('saver'));
    if (window.Festive && Festive.into) Festive.into(null);   // tillbaka på startsidan, under skärmsläckaren som tonar ut
  }

  // MARK: - The clock screensaver: a clock, the date and the weather, drifting slowly for OLED panels

  var ambientOn = false, ambientTimer = 0;

  function showAmbient() {
    if (ambientOn) return;
    var a = $('ambient');
    a.innerHTML = '';
    var shift = el('div', 'shift', a);
    if (window.Festive && Festive.into) Festive.into(a, shift);   // the day's animation behind the clock
    el('div', 'clock', shift);
    el('div', 'date', shift);
    var side = el('div', 'side', shift);
    el('div', 'temp', side);
    el('div', 'cond', side);
    ambientOn = true;
    if (window.Holo4 && Holo4.saver) Holo4.saver(a, 'clock');   // Kontrollrum v4: viloläget i samma stil
    ambientTimer = setInterval(tickAmbient, 30000);
    tickAmbient();
    reveal(a);
    restLater();
  }

  function tickAmbient() {
    if (!ambientOn) return;
    var a = $('ambient'), d = new Date(), w = Prefs.weather() ? Data.weather : null;
    a.querySelector('.clock').textContent = formatDate('format|h:mm', d.getTime());
    a.querySelector('.date').textContent = formatDate('format|EEEE, MMMM d', d.getTime()) + dayName();
    // The forecast as it is now (a new one comes every 30 minutes), and only with the weather card on, as on Android.
    a.querySelector('.temp').textContent = w ? Data.degrees(w.temp) : '';
    a.querySelector('.cond').textContent = w ? Data.condition(w.code, w.isDay) : '';
    // A clock that never moves burns into an OLED: the drift of Android's clock without photos (40 × 26 px, 10 minutes).
    var phase = 2 * Math.PI * (d.getTime() / 1000 % 600) / 600, shift = a.querySelector('.shift');
    shift.style.webkitTransform = shift.style.transform =
      'translate(' + Math.round(40 * Math.sin(phase)) + 'px,' + Math.round(26 * Math.sin(2 * phase + 0.7)) + 'px)';
  }

  function hideAmbient() {
    ambientOn = false;
    clearInterval(ambientTimer);
    conceal($('ambient'));
    if (window.Festive && Festive.into) Festive.into(null);   // tillbaka på startsidan, under skärmsläckaren som tonar ut
  }

  /** O.R.T.I.-skärmsläckarna (ortihud.js): 'orti' eller 'neural' (Neural Intelligence); utan WebGL blir det klockan. */
  function showOrti(which) {
    if (ortiOn || saverOn || ambientOn) return;
    which = which === 'neural' || which === 'orti' || which === 'barca' ? which : saverMode() === 'neural' || saverMode() === 'barca' ? saverMode() : 'orti';
    if (!window.OrtiSaver || !OrtiSaver.show(which)) { showAmbient(); return; }
    ortiOn = true;
    restLater();
  }
  function hideOrti() {
    if (!ortiOn) return;
    ortiOn = false;
    OrtiSaver.hide();
  }

  function poke(ok) {
    idleAt = Date.now();
    if (ortiOn) { hideOrti(); wakeEngines(); return true; }
    if (window.Hud && Hud.isOn()) { Hud.hide(); wakeEngines(); return true; }
    if (window.CommandSaver && CommandSaver.isOn()) { CommandSaver.hide(); wakeEngines(); return true; }
    if (ambientOn) { hideAmbient(); wakeEngines(); return true; }
    if (!saverOn) { wakeEngines(true); return false; }
    var target = ok && Prefs.saverWatch() ? pickTarget(saverPick) : null;
    hideSaver();
    wakeEngines();
    if (target) launcher(target.app.id, target.app.title, target.params)();
    return true;
  }

  // MARK: - Keys

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (poke(k === TV.keys.ok)) { e.preventDefault(); return; }   // the first press only wakes the screen (or OK watches)
    if (typing(k)) return;
    if (k === TV.keys.left) move(-1, 0);
    else if (k === TV.keys.right) move(1, 0);
    else if (k === TV.keys.up) move(0, -1);
    else if (k === TV.keys.down) move(0, 1);
    else if (k === TV.keys.ok) activate();
    else if (k === TV.keys.back || k === 27 || k === 8) back();
    else return;
    e.preventDefault();
  });
  document.addEventListener('mousemove', function () { poke(); });

  /**
   * In a text field, the keys type (← → move in the text, Delete erases). OK or the keyboard's Done searches (or saves); Back,
   * its Cancel or ↑ ↓ leave the field. Samsung's keyboard sends Done as 65376 and Cancel as 65385. True: handled here.
   */
  function typing(k) {
    var sheet = st.zone === Z.CITY ? 'citypick' : st.zone === Z.KEY ? 'keypick' : '';
    if (!sheet || !typingIn(sheet)) return false;
    if (k === TV.keys.ok || k === 65376) { if (st.zone === Z.CITY) searchCity(); else saveKey(); }
    else if (k === TV.keys.back || k === 27 || k === 65385) { closeField(sheet); updateFocus(); }
    else if (k === TV.keys.up || k === TV.keys.down) { closeField(sheet); move(0, k === TV.keys.up ? -1 : 1); }
    return true;   // anything else types into the field
  }

  // MARK: - Start

  function renderAll() {
    renderTop();
    renderQuotes();
    cards = [];
    renderCards();
    renderShelf();
    renderDrawer();
    renderClock();
    checkNight();
    if (st.zone === Z.SETTINGS) renderSettings();
    updateFocus();
  }

  /** hide_apps in config.properties: left out of the shelf, All Apps and the picks, by id or name (part of it). */
  var HIDE = (CONFIG.hideApps || []).map(function (s) { return s.toLowerCase(); });
  function hidden(app) {
    var id = (app.id || '').toLowerCase(), title = (app.title || '').toLowerCase();
    for (var i = 0; i < HIDE.length; i++) if (id.indexOf(HIDE[i]) >= 0 || title.indexOf(HIDE[i]) >= 0) return true;
    return false;
  }

  function loadApps(done) {
    TV.apps(function (list) {
      apps = list.filter(function (a) { return !hidden(a); });
      Data.setApps(apps);
      pickShelf();
      TV.inputs(function (list2) {
        inputs = list2;
        if (done) done();
      });
    });
  }

  /** Back to the home screen (the app was opened again): the shelf, everything closed, the first tab at its first pick. */
  function reset() {
    hideSaver();
    hideAmbient();
    hideOrti();
    closeSheets();
    st.zone = Z.SHELF;
    st.shelf = 0;
    st.card = 0;
    selectTab(0);
    updateFocus();
    restInDrawer();   // drawer_first: out again at once, not only after the TV lists its apps
  }

  Data.onChange(function () {
    renderQuotes();
    renderCards();
    renderPanels();
    checkNight();
  });

  /** drawer_first: the home screen rests with the drawer open (shelf in the middle, inputs and weather below). */
  function restInDrawer() {
    if (!CONFIG.drawerFirst || !drawerItems.length || st.zone !== Z.SHELF) return;
    st.zone = Z.DRAWER;
    st.drawer = 0;
    updateFocus();
  }

  function reopened() {
    // LG: with handlesRelaunch the app has to come to the front itself, or opening it again while it runs shows nothing.
    if (window.PalmSystem && window.PalmSystem.activate) window.PalmSystem.activate();
    reset();
    loadApps(function () { renderShelf(); renderDrawer(); restInDrawer(); Data.refresh(); });
  }

  window.addEventListener('resize', fit);
  document.addEventListener('webOSRelaunch', reopened);   // LG: opened again while running
  window.addEventListener('appcontrol', reopened);        // Samsung: the same
  document.addEventListener('visibilitychange', function () {
    // Free My TV now keeps running behind the apps it opens (to come back when they close): nothing plays back there.
    if (document.hidden) { hideSaver(); hideAmbient(); hideOrti(); if (window.IPTV && IPTV.close) IPTV.close(); if (trailerOpen()) closeTrailer(); return; }
    idleAt = Date.now();
    loadApps(function () { renderShelf(); renderDrawer(); updateFocus(); Data.refresh(); });
  });

  I18N.set(Prefs.language());
  checkNight();   // now, from the last forecast: not after the TV lists its apps, with the day look until then
  // LG's screensaver waits only when ours will show: not under a sheet (ours waits there), and not without photos.
  TV.holdScreenSaver(function () { return (window.Dance && Dance.isOpen()) || (window.Rush && Rush.isOpen()) || (!sheetOpen() && (saverMode() !== 'photos' || saverPhotos().length > 0)); });
  fit();
  renderTop();
  applyDim();
  tickClock();
  loadApps(function () {
    renderAll();
    restInDrawer();
    Data.refresh();
  });
  setInterval(function () {
    if (document.hidden) return;   // behind another app: nothing to keep fresh until Free My TV is back
    checkNight();
    Data.refresh();
    applyDim();   // automatic: medium from 22:00, off again at 07:00
    if ((window.IPTV && IPTV.playing()) || (window.Search && Search.isOpen()) || (window.Dance && Dance.isOpen()) || (window.Rush && Rush.isOpen()) || (window.Marvel && Marvel.isOpen()) || (window.Koppla && Koppla.isOpen()) || (window.Rutor && Rutor.isOpen()) || (window.Kanaler && Kanaler.isOpen()) || (window.Arshjul && Arshjul.isOpen())) idleAt = Date.now();   // no screensaver over a match, a search or a game
    if (!document.hidden && !saverOn && !ambientOn && !ortiOn && !hudOn() && !sheetOpen() && Date.now() - idleAt > saverAfter()) {
      // Skärmsläckaren visas bara när startsidan syns och ingen har tryckt på den valda tiden, så en film aldrig avbryts.
      // Kontrollrummet (v3/v4) vilar när toningen är klar.
      var sm = saverMode();
      if (commandNow()) { CommandSaver.show(); restLater(); }
      else if (sm === 'orti' || sm === 'neural') showOrti(sm);
      else if (sm === 'hud') { Hud.show(); restLater(); }
      else if (sm === 'clock') showAmbient(); else showSaver();
    }
    if (saverOn) tickSaverClock($('saver').querySelector('.clock'));
    if (ambientOn) tickAmbient();
  }, 30000);

  // For the browser preview and tests.
  window.FreeMyTV = {state: st, move: move, activate: activate, back: back, showSaver: showSaver, hideSaver: hideSaver, toast: toast,
    trailer: playTrailer, poke: function () { poke(false); }, openSettings: function () { openSettings(); },
    showAmbient: showAmbient, hideAmbient: hideAmbient, showOrti: showOrti, hideOrti: hideOrti, applyDim: applyDim,
    showHud: function () { if (window.Hud) Hud.show(); },
    showCommand: function () { if (window.CommandSaver) { CommandSaver.show(); restLater(); } },
    /** Ett annat utseende (holo4.js): favoriterna läggs om (dockan i v4) och fokus ritas om. */
    relayout: function () { if (shelf.length) renderShelf(); updateFocus(); }};
})();
