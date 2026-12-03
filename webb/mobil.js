/*
 * My TV – mobilvyn för iPhone och iPad (webb/mobil.html). Samma data som TV:arna, byggd för pekskärm:
 *   Hem     klockan, vädret i Uppsala, Barças matcher (Titta spelar matchen från IPTV), snabbval och favoriterna
 *   Live    IPTV-kanalerna per grupp, sök, favoriter och senast sedda; spelaren visar tablån
 *   Filmer  filmer och serier från IPTV (Xtream), med säsonger, avsnitt och fortsätt där du slutade
 *   Sök     IPTV:ns kanaler, filmer och serier, och TMDB: var en titel finns (streamingtjänsterna) och trailer
 *   Mer     TV-vyn (Hemma, Jobbet, IPTV som på TV:n), O.R.T.I. Connect och inställningarna
 * IPTV-listan läses med iptv/api.js och iptv/store.js (samma favoriter, grupper och historik som fliken IPTV),
 * genom strömproxyn (webb/shim.js). Nycklarna delas med TV-vyn (webb.delat).
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function svg(path, parent) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.innerHTML = path;
    if (parent) parent.appendChild(s);
    return s;
  }
  var ICON = {
    live: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M8 2.5l4 3.5 4-3.5"/>',
    film: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 8h16M4 16h16M9 3v5M15 3v5M9 16v5M15 16v5"/>',
    sok: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    connect: '<rect x="7" y="2.5" width="10" height="19" rx="5"/><circle cx="12" cy="8.5" r="2.2"/><path d="M10 14h4M10 17h4"/>',
    tv: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8 20h8M12 16.5V20"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>',
    sync: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
    trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.4 2.4 4.6-5"/>',
    mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    work: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4.5h6V7M3 12.5h18"/>'
  };

  var ROOT = (window.WEBB && WEBB.rot) || '../';
  var CITY = {name: 'Uppsala', lat: 59.8586, lon: 17.6389};
  var NOW = function () { return Date.now(); };

  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function delat() { return read('webb.delat', {}); }
  function setDelat(k, v) { var d = delat(); if (v) d[k] = v; else delete d[k]; write('webb.delat', d); }

  var toastAt = 0;
  function toast(t) {
    var e = $('toast');
    e.textContent = t;
    e.hidden = false;
    clearTimeout(toastAt);
    toastAt = setTimeout(function () { e.hidden = true; }, 3600);
  }

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/\b(fhd|uhd|hd|sd|4k|hevc|h265|vip|\+1)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(ms) { var d = new Date(ms); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function dayLabel(ms) {
    var d = new Date(ms), t = new Date(), y = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
    var dd = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(), diff = Math.round((dd - y) / 86400000);
    if (diff === 0) return 'I dag';
    if (diff === 1) return 'I morgon';
    return d.toLocaleDateString('sv-SE', {weekday: 'short', day: 'numeric', month: 'short'});
  }
  function img(src, parent, alt) {
    var i = el('img', '', parent);
    i.loading = 'lazy';
    i.decoding = 'async';
    i.alt = alt || '';
    i.referrerPolicy = 'no-referrer';
    i.onerror = function () { i.remove(); };
    i.src = src;
    return i;
  }

  // MARK: - IPTV-listan (iptv/api.js)

  function link() { return String(Store.link() || delat().iptv || '').trim(); }
  function hasProxy() { var s = read('webb.strom', null); return !!(s && s.url && s.secret); }
  var useAt = '';
  function api() { var l = link(); if (l && l !== useAt) { Api.use(l); useAt = l; } return !!l; }
  function isXtream() { return !!Api.xtream(link()); }

  var LIVE = null, GROUPS = null, liveWait = null;
  function channels(done, fresh) {
    if (!api()) { done(new Error('ingen IPTV-länk')); return; }
    if (LIVE && !fresh) { done(null, LIVE, GROUPS); return; }
    if (liveWait) { liveWait.push(done); return; }
    liveWait = [done];
    Api.channels(function (err, list, groups) {
      if (!err) { LIVE = list; GROUPS = visibleGroups(groups || []); }
      var w = liveWait; liveWait = null;
      w.forEach(function (f) { f(err, LIVE, GROUPS); });
    }, fresh);
  }

  var ADULT = /adult|xxx|\+\s?18|18\s?\+|porn|erotic|for adults|adultos|vuxen|hentai|playboy|hustler|brazzers|private\s?tv/i;
  /** Grupperna i din ordning (fliken IPTV: Grupper), utan dolda och låsta (föräldralåset gäller här också). */
  function visibleGroups(groups) {
    var hidden = Store.hidden(), locks = Store.locks(), order = Store.groupOrder();
    var out = groups.filter(function (g) {
      if (hidden[g.id]) return false;
      if (locks.hasOwnProperty(g.id) ? locks[g.id] : ADULT.test(g.name || '')) return false;
      return true;
    });
    if (order && order.length) {
      var pos = {};
      order.forEach(function (id, i) { pos[id] = i; });
      out = out.map(function (g, i) { return {g: g, i: i}; }).sort(function (a, b) {
        var pa = pos.hasOwnProperty(a.g.id) ? pos[a.g.id] : 1e6 + a.i, pb = pos.hasOwnProperty(b.g.id) ? pos[b.g.id] : 1e6 + b.i;
        return pa - pb;
      }).map(function (x) { return x.g; });
    }
    return out;
  }
  function groupOk(cat) { return !GROUPS || GROUPS.some(function (g) { return g.id === cat; }); }

  // MARK: - Flikarna

  var VIEWS = ['hem', 'jobb', 'live', 'film', 'sok', 'mer'];
  var TITLES = {hem: 'My TV', jobb: 'Jobbet', live: 'Live', film: 'Filmer & serier', sok: 'Sök', mer: 'Mer'};
  var drawn = {}, cur = '';
  function show(v) {
    if (VIEWS.indexOf(v) < 0) v = 'hem';
    cur = v;
    VIEWS.forEach(function (x) { $('v-' + x).hidden = x !== v; });
    var b = $('tabbar').children;
    for (var i = 0; i < b.length; i++) b[i].setAttribute('aria-selected', b[i].getAttribute('data-v') === v ? 'true' : 'false');
    $('title').textContent = TITLES[v];
    if (!drawn[v]) { drawn[v] = true; DRAW[v](); }
    else if (v === 'hem') Hem.tick();
    if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
  }
  $('tabbar').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-v]');
    if (!b) return;
    if (b.getAttribute('data-v') === cur) { var s = $('v-' + cur); s.scrollTo({top: 0, behavior: 'smooth'}); }
    show(b.getAttribute('data-v'));
  });

  /** Inget att visa utan IPTV-länk eller proxy: en ruta som leder till inställningarna. */
  function needIptv(parent) {
    var c = el('div', 'card empty', parent);
    if (!link()) {
      el('b', '', c, 'Lägg in din IPTV-länk');
      el('div', '', c, 'Samma länk som på TV:n (M3U-länk eller Xtream-inloggning). Den sparas bara i den här webbläsaren.');
    } else {
      el('b', '', c, 'Strömproxyn saknas');
      el('div', '', c, 'IPTV i webbläsaren går via din strömproxy. Klistra in raden från satt-upp.command.');
    }
    var b = el('button', 'btn primary', c, 'Öppna inställningarna');
    b.style.marginTop = '14px';
    b.onclick = function () { show('mer'); Mer.open(link() ? 'strom' : 'iptv'); };
  }
  function iptvReady() { return !!link() && (hasProxy() || /^https:/i.test(link())); }

  // MARK: - Hem

  var WMO = {0: 'Klart', 1: 'Mest klart', 2: 'Halvklart', 3: 'Mulet', 45: 'Dimma', 48: 'Rimfrost och dimma', 51: 'Lätt duggregn',
    53: 'Duggregn', 55: 'Kraftigt duggregn', 56: 'Underkylt duggregn', 57: 'Underkylt duggregn', 61: 'Lätt regn', 63: 'Regn',
    65: 'Kraftigt regn', 66: 'Underkylt regn', 67: 'Underkylt regn', 71: 'Lätt snöfall', 73: 'Snöfall', 75: 'Kraftigt snöfall',
    77: 'Snökorn', 80: 'Regnskurar', 81: 'Regnskurar', 82: 'Kraftiga skurar', 85: 'Snöbyar', 86: 'Kraftiga snöbyar',
    95: 'Åska', 96: 'Åska med hagel', 99: 'Åska med hagel'};

  var Hem = (function () {
    var clockEl = null, dateEl = null, greetEl = null, wxBox = null, barcaBox = null;
    function greet() { var h = new Date().getHours(); return h < 5 ? 'God natt' : h < 10 ? 'God morgon' : h < 17 ? 'God dag' : 'God kväll'; }
    function tick() {
      if (!clockEl) return;
      var d = new Date();
      clockEl.textContent = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
      dateEl.textContent = d.toLocaleDateString('sv-SE', {weekday: 'long', day: 'numeric', month: 'long'});
      greetEl.textContent = greet() + ', Yuri';
    }

    function draw() {
      var v = $('v-hem');
      v.textContent = '';
      var grid = el('div', 'hemgrid', v), left = el('div', '', grid), right = el('div', '', grid);

      var hero = el('div', 'hero', left);
      img(ROOT + 'tv/orti-emblem.png', hero).className = 'atom';
      greetEl = el('div', 'greet', hero);
      clockEl = el('div', 'clock', hero);
      dateEl = el('div', 'date', hero);
      wxBox = el('div', '', hero);
      tick();
      setInterval(tick, 10000);
      weather();

      el('h2', 'sec', left, 'Snabbval');
      var q = el('div', 'quick', left);
      [['Live', 'live', function () { show('live'); }], ['Filmer', 'film', function () { show('film'); }],
        ['Sök', 'sok', function () { show('sok'); setTimeout(function () { var i = $('sok-q'); if (i) i.focus(); }, 60); }],
        ['Connect', 'connect', openConnect]].forEach(function (x) {
        var b = el('button', '', q);
        svg(ICON[x[1]], b);
        el('span', '', b, x[0]);
        b.onclick = x[2];
      });

      var h = el('h2', 'sec', right, 'FC Barcelona');
      el('small', '', h, '');
      barcaBox = el('div', '', right);
      el('div', 'spin', barcaBox);
      barca(h.lastChild);

      el('h2', 'sec', v, 'Favoriter');
      apps(el('div', 'apps', v));

    }

    function weather() {
      var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + CITY.lat + '&longitude=' + CITY.lon
        + '&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min'
        + '&timezone=Europe%2FStockholm&forecast_days=2';
      fetch(url).then(function (r) { return r.json(); }).then(function (j) {
        var c = j.current || {}, d = j.daily || {}, w = el('div', 'wx', wxBox);
        el('div', 't', w, Math.round(c.temperature_2m) + '°');
        var t = el('div', 'd', w);
        el('b', '', t, (WMO[c.weather_code] || '') + ' i ' + CITY.name);
        el('span', '', t, 'Högst ' + Math.round(d.temperature_2m_max[0]) + '° · lägst ' + Math.round(d.temperature_2m_min[0]) + '°');
        var hs = el('div', 'hours', wxBox), now = NOW(), n = 0;
        (j.hourly.time || []).forEach(function (ts, i) {
          var at = Date.parse(ts);
          if (at < now - 3600000 || n >= 12) return;
          n++;
          var h = el('div', '', hs, n === 1 ? 'Nu' : ts.slice(11, 13));
          el('b', '', h, Math.round(j.hourly.temperature_2m[i]) + '°');
        });
      }).catch(function () {});
    }

    var BARCA = ['https://api.github.com/repos/MrOrtiiz/my-tv/contents/data/barca.json?ref=main', 'https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/data/barca.json'];
    function barca(stamp) {
      (function next(i) {
        if (i >= BARCA.length) { barcaBox.textContent = ''; el('p', 'hint', barcaBox, 'Matcherna gick inte att läsa just nu.'); return; }
        fetch(BARCA[i], {headers: i === 0 ? {Accept: 'application/vnd.github.raw+json'} : {}, cache: 'no-store'})
          .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
          .then(function (d) { drawBarca(d, stamp); })
          .catch(function () { next(i + 1); });
      })(0);
    }
    function drawBarca(d, stamp) {
      barcaBox.textContent = '';
      var now = NOW(), list = (d.matches || []).filter(function (m) { return (m.stop || m.start + 7200000) > now; }).slice(0, 3);
      if (d.updated) stamp.textContent = 'uppdaterad ' + hhmm(typeof d.updated === 'number' ? d.updated : Date.parse(d.updated));
      if (!list.length) { el('p', 'hint', barcaBox, 'Inga matcher de närmaste dagarna.'); return; }
      list.forEach(function (m) {
        var live = m.live || (m.start <= now && now < (m.stop || m.start + 7200000));
        var c = el('div', 'match' + (live ? ' live' : ''), barcaBox);
        var cr = el('div', 'crests', c);
        if (d.crest) img(d.crest, cr);
        if (m.rival_logo) img(m.rival_logo, cr);
        var t = el('div', 'mt', c);
        el('b', '', t, m.title);
        var s = el('span', '', t);
        if (live) el('span', 'tag', s, 'LIVE');
        s.appendChild(document.createTextNode((live ? 'Pågår · ' : dayLabel(m.start) + ' ' + hhmm(m.start) + ' · ') + (m.competition || '')
          + (m.channels && m.channels.length ? ' · ' + m.channels.length + ' kanaler' : '')));
        var soon = m.start - now < 2 * 3600000;
        if ((live || soon) && m.channels && m.channels.length) {
          var b = el('button', 'btn ' + (live ? 'gold' : 'primary'), c);
          svg(ICON.play, b);
          b.appendChild(document.createTextNode('Titta'));
          b.onclick = function () { playMatch(m); };
        }
      });
    }

    return {draw: draw, tick: tick};
  })();

  function apps(box) {
    (window.WEBB_APPAR || []).forEach(function (a) {
      var isIptv = a[2] === 'flik:iptv';
      var x = el(isIptv ? 'button' : 'a', 'app', box);
      if (isIptv) x.onclick = function () { show('live'); };
      else { x.href = a[2]; x.target = '_blank'; x.rel = 'noopener'; }
      var ic = el('div', 'ic', x);
      // Loggan på mörkt glas med en ton av märkets färg (som favoriterna på TV:n); utan logga namnet på färgen.
      if (a[3]) {
        if (/iptv\.svg$/.test(a[3])) ic.className += ' full';
        else ic.style.background = 'radial-gradient(120% 120% at 30% 0%, ' + a[4] + '33, #0B1118 70%)';
        img(ROOT + a[3], ic, a[1]);
      } else { ic.className += ' txt'; ic.style.background = a[4]; ic.textContent = a[1]; }
      el('span', '', x, a[1]);
    });
  }

  function row(list, icon, title, sub, onclick, value) {
    var r = el('button', 'row', list);
    var ri = el('div', 'ri', r);
    svg(icon, ri);
    var t = el('div', 'rt', r);
    el('b', '', t, title);
    if (sub) el('span', '', t, sub);
    if (value !== undefined) el('div', 'rv', r, value);
    svg(ICON.chev, r);
    r.onclick = onclick;
    return r;
  }

  function tvView(flik) { location.href = 'index.html?vy=tv#' + flik; }

  /** Matchens kanaler i din IPTV-lista (tablå-id först, sedan namnet), i barca.json:s ordning (spanska först). */
  function playMatch(m) {
    if (!iptvReady()) { show('mer'); Mer.open(link() ? 'strom' : 'iptv'); toast('Lägg in IPTV-länken och strömproxyn först.'); return; }
    toast('Letar efter kanalerna…');
    channels(function (err, list) {
      if (err) { toast('Kunde inte läsa IPTV-listan: ' + err.message); return; }
      var byEpg = {}, byName = {};
      list.forEach(function (ch) {
        if (!groupOk(ch.cat)) return;
        if (ch.epg) byEpg[ch.epg.toLowerCase()] = byEpg[ch.epg.toLowerCase()] || ch;
        var n = norm(ch.name);
        byName[n] = byName[n] || ch;
      });
      var found = [], seen = {};
      (m.channels || []).forEach(function (name, i) {
        var id = (m.channel_ids && m.channel_ids[i] || '').toLowerCase();
        var ch = (id && byEpg[id]) || byName[norm(name)];
        if (ch && !seen[ch.id]) { seen[ch.id] = true; found.push(ch); }
      });
      if (!found.length) { toast('Matchens kanaler finns inte i din IPTV-lista.'); return; }
      Player.open(found, 0, {title: m.title, match: true});
    });
  }

  // MARK: - Live

  var Live = (function () {
    var list = null, head = null, chips = null, q = '', group = '', shown = 0, items = [];

    function draw() {
      var v = $('v-live');
      v.textContent = '';
      if (!iptvReady()) { needIptv(v); return; }
      head = el('div', 'search', v);
      var f = el('label', 'field', head);
      svg(ICON.sok, f);
      var inp = el('input', '', f);
      inp.type = 'search';
      inp.placeholder = 'Sök kanal';
      inp.autocomplete = 'off';
      inp.oninput = function () { q = inp.value.trim(); render(); };
      chips = el('div', 'chips', head);
      list = el('div', 'chlist', v);
      el('div', 'spin', list);
      channels(function (err) {
        if (err) { list.textContent = ''; var c = el('div', 'card empty', list); el('b', '', c, 'Kanallistan gick inte att läsa'); el('div', '', c, err.message); return; }
        var favs = Store.favs().filter(function (x) { return x.kind === 'live'; });
        group = favs.length ? '*fav' : (GROUPS[0] && GROUPS[0].id) || '';
        drawChips();
        render();
      });
    }

    function drawChips() {
      chips.textContent = '';
      var favs = Store.favs().filter(function (x) { return x.kind === 'live'; });
      var rec = Store.recent().filter(function (x) { return x.kind === 'live'; });
      var all = [];
      if (favs.length) all.push({id: '*fav', name: '★ Favoriter', n: favs.length});
      if (rec.length) all.push({id: '*rec', name: 'Senast', n: rec.length});
      all = all.concat(GROUPS);
      all.forEach(function (g) {
        var b = el('button', 'chip' + (g.id === group ? ' on' : ''), chips, g.name);
        if (g.n) el('span', 'n', b, g.n);
        b.onclick = function () {
          group = g.id;
          [].forEach.call(chips.children, function (c) { c.classList.toggle('on', c === b); });
          $('v-live').scrollTo({top: 0});
          render();
        };
      });
    }

    function current() {
      if (q) {
        var n = norm(q);
        return LIVE.filter(function (ch) { return groupOk(ch.cat) && norm(ch.name).indexOf(n) >= 0; }).slice(0, 300);
      }
      if (group === '*fav') return Store.favs().filter(function (x) { return x.kind === 'live'; });
      if (group === '*rec') return Store.recent().filter(function (x) { return x.kind === 'live'; });
      var own = Store.chanOrder(group), l = LIVE.filter(function (ch) { return ch.cat === group; });
      if (own) { var pos = {}; own.forEach(function (id, i) { pos[id] = i; }); l.sort(function (a, b) { return (pos.hasOwnProperty(a.id) ? pos[a.id] : 1e6) - (pos.hasOwnProperty(b.id) ? pos[b.id] : 1e6); }); }
      return l;
    }

    function render() {
      items = current();
      shown = 0;
      list.textContent = '';
      if (!items.length) { el('div', 'empty', list, q ? 'Ingen kanal heter så.' : 'Inga kanaler här.'); return; }
      more();
    }
    function more() {
      var old = list.querySelector('.more');
      if (old) old.remove();
      var end = Math.min(items.length, shown + 150);
      for (var i = shown; i < end; i++) chRow(items, i);
      shown = end;
      if (shown < items.length) {
        var b = el('button', 'btn more', list, 'Visa fler (' + (items.length - shown) + ')');
        b.onclick = more;
      }
    }
    function chRow(arr, i) {
      var ch = arr[i], r = el('button', 'ch', list), lg = el('div', 'logo', r);
      if (ch.logo) img(ch.logo, lg); else lg.textContent = (ch.name || '').replace(/^[A-Z]{2,3}\s*[|:]\s*/, '').slice(0, 4).toUpperCase();
      var n = el('div', 'nm', r);
      el('b', '', n, ch.name);
      var tag = Lang.tag(ch.name, ch.epg);
      if (tag) el('span', '', n, tag);
      var s = svg(ICON.star, r);
      s.setAttribute('class', 'star' + (Store.isFav(ch) ? '' : ' off'));
      r.onclick = function () { Player.open(arr, i, {}); };
    }

    return {draw: draw, refresh: function () { if (drawn.live) { drawn.live = false; if (cur === 'live') { drawn.live = true; draw(); } } }, chips: function () { if (chips) drawChips(); }};
  })();

  // MARK: - Spelaren

  var Player = (function () {
    var arr = [], i = 0, opts = {}, hls = null, ts = null, saveAt = 0, video = $('p-video');
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    var native = !!video.canPlayType('application/vnd.apple.mpegurl');

    function msg(t) { $('p-msg').textContent = t || ''; }
    function stop() {
      if (hls) { try { hls.destroy(); } catch (e) {} hls = null; }
      if (ts) { try { ts.destroy(); } catch (e) {} ts = null; }
      try { video.pause(); } catch (e) {}
      video.removeAttribute('src');
      try { video.load(); } catch (e) {}
    }
    function lib(name, url, done) {
      if (window[name]) { done(); return; }
      var s = document.createElement('script');
      s.src = url;
      s.onload = done;
      s.onerror = function () { msg('Spelaren gick inte att ladda.'); };
      document.head.appendChild(s);
    }

    function open(list, at, o) {
      arr = list; i = at; opts = o || {};
      $('player').hidden = false;
      document.body.style.overflow = 'hidden';
      play();
    }
    function close() {
      remember();
      stop();
      $('player').hidden = true;
      document.body.style.overflow = '';
      Live.chips();
    }

    function item() { return arr[i]; }
    function kind() { return (item() && item().kind) || 'live'; }

    function play() {
      var it = item();
      stop();
      msg('Startar…');
      $('p-name').textContent = opts.match ? opts.title : (it.kind === 'episode' ? it.seriesName : it.name || it.title);
      $('p-sub').textContent = opts.match ? it.name : it.kind === 'episode' ? 'S' + it.season + ' · A' + it.n + ' · ' + it.title : it.kind === 'film' ? (it.year || 'Film') : 'Live';
      $('p-fav').classList.toggle('on', Store.isFav(it.kind === 'episode' ? {kind: 'series', id: it.series} : it));
      $('p-fav').hidden = it.kind === 'episode';
      $('p-prev').disabled = i <= 0;
      $('p-next').disabled = i >= arr.length - 1;
      info();
      var start = kind() === 'live' ? 0 : Store.position(it);
      if (kind() === 'live') Store.watched(it);
      var url = it.hls || it.url || it.ts;
      if (/\.mkv(\?|$)/i.test(url) && ios) msg('Filmen är en MKV-fil, som iPhone inte spelar. Prova på Macen.');
      load(url, start, function () {
        if (it.ts && url !== it.ts) load(it.ts, 0, function () {
          msg(ios ? 'Kanalen gick inte att spela. Den finns kanske bara som MPEG-TS, som iPhone inte spelar.' : 'Kanalen gick inte att spela.');
        }, true);
        else msg('Det gick inte att spela. Kontrollera strömproxyn under Mer.');
      });
    }

    function load(url, start, failed, isTs) {
      var done = false;
      function ok() { if (!done) { done = true; msg(''); } }
      function bad() { if (!done) { done = true; failed(); } }
      video.onplaying = ok;
      video.onerror = bad;
      video.onloadedmetadata = function () { if (start > 30) { try { video.currentTime = start; } catch (e) {} } };
      var hlsUrl = /\.m3u8(\?|$)/i.test(url);
      if (isTs && !native) {
        lib('mpegts', 'https://cdn.jsdelivr.net/npm/mpegts.js@1.8.0/dist/mpegts.js', function () {
          if (!window.mpegts || !mpegts.isSupported()) { bad(); return; }
          ts = mpegts.createPlayer({type: 'mpegts', isLive: true, url: url}, {enableWorker: false, liveBufferLatencyChasing: true});
          ts.attachMediaElement(video);
          ts.on(mpegts.Events.ERROR, bad);
          ts.load();
          ts.play();
        });
      } else if (hlsUrl && !native) {
        lib('Hls', 'https://cdn.jsdelivr.net/npm/hls.js@1.5.20/dist/hls.min.js', function () {
          if (!window.Hls || !Hls.isSupported()) { video.src = url; return; }
          hls = new Hls({maxBufferLength: 30});
          hls.on(Hls.Events.ERROR, function (e, d) { if (d && d.fatal) bad(); });
          hls.loadSource(url);
          hls.attachMedia(video);
          hls.on(Hls.Events.MANIFEST_PARSED, function () { video.play().catch(function () {}); });
        });
      } else {
        video.src = url;
        video.play().catch(function () {});
      }
      setTimeout(function () { if (!done && video.readyState < 2) bad(); }, 20000);
    }

    function remember() {
      var it = item();
      if (!it || kind() === 'live' || !video.duration) return;
      Store.watched(it, video.currentTime, video.duration);
    }
    video.addEventListener('timeupdate', function () { if (NOW() - saveAt > 15000) { saveAt = NOW(); remember(); } });
    video.addEventListener('ended', function () { if (kind() === 'episode' && i < arr.length - 1) { remember(); i++; play(); } });

    function info() {
      var box = $('p-info'), it = item();
      box.textContent = '';
      if (opts.match) {
        el('div', 'prog', box).appendChild(document.createTextNode('Matchens kanaler i din IPTV-lista (spanska först):'));
        var cs = el('div', 'chans', box);
        arr.forEach(function (ch, k) {
          var b = el('button', 'chip' + (k === i ? ' on' : ''), cs, ch.name);
          b.onclick = function () { i = k; play(); };
        });
      }
      if (kind() === 'live') {
        var g = el('div', '', box);
        el('div', 'spin', g);
        Api.guide(it, function (err, l) {
          g.textContent = '';
          if (err || !l || !l.length) { el('p', 'hint', g, 'Ingen tablå för kanalen.'); return; }
          l.slice(0, 6).forEach(function (p, k) {
            var now = NOW(), on = p.start <= now && now < p.stop, d = el('div', 'prog' + (on ? ' now' : ''), g);
            el('div', 'pt', d, (on ? 'NU · ' : '') + hhmm(p.start) + '–' + hhmm(p.stop));
            el('b', '', d, p.title);
            if (on || k < 2) if (p.desc) el('p', '', d, p.desc);
            if (on) { var bar = el('div', 'bar', d); el('i', '', bar).style.width = Math.round((now - p.start) / (p.stop - p.start) * 100) + '%'; }
          });
        }, 8);
      } else if (it.plot) el('p', 'hint', box, it.plot);
    }

    $('p-close').onclick = close;
    $('p-prev').onclick = function () { if (i > 0) { remember(); i--; play(); } };
    $('p-next').onclick = function () { if (i < arr.length - 1) { remember(); i++; play(); } };
    $('p-fav').onclick = function () {
      var it = item(), on = Store.toggleFav(it);
      $('p-fav').classList.toggle('on', on);
      toast(on ? 'Sparad bland favoriterna.' : 'Borttagen från favoriterna.');
    };
    return {open: open, close: close, isOpen: function () { return !$('player').hidden; }};
  })();

  // MARK: - Jobbet (som O.R.T.I. Office på jobbets TV, för telefonen)

  /**
   * Jobbets inställningar ligger där fliken Jobbet (TV-vyn) har dem: webb.jobbet:fmtv.prefs ('kal.url', 'kal.on',
   * 'tomtomKey'), så att de gäller i båda vyerna och kan skickas dit från Connect (Samma inställningar).
   */
  var JP = 'webb.jobbet:fmtv.prefs';
  function jpref(k, d) { var o = read(JP, {}) || {}; return o[k] === undefined || o[k] === null ? d : o[k]; }
  function setJpref(k, v) { var o = read(JP, {}) || {}; if (v === '' || v === null || v === undefined) delete o[k]; else o[k] = v; write(JP, o); }
  // Sträckan från android/kontor.js (CONFIG.traffic).
  var ROUTE = {a: {name: 'Palmbladsgatan 8', at: [59.8600155, 17.7018762]}, b: {name: 'Ritargatan 4', at: [59.8731401, 17.6755244]}};

  var Jobb = (function () {
    var box = null, timer = 0, tick = 0;

    function draw() {
      var v = $('v-jobb');
      v.textContent = '';
      var d = new Date();
      var hero = el('div', 'hero jhero', v);
      el('div', 'greet', hero, 'O.R.T.I. Office');
      el('div', 'date', hero, d.toLocaleDateString('sv-SE', {weekday: 'long', day: 'numeric', month: 'long'}) + ' · vecka ' + week(d));
      var nx = el('div', 'jnext', hero);
      nx.id = 'j-next';

      var grid = el('div', 'hemgrid', v), left = el('div', '', grid), right = el('div', '', grid);
      el('h2', 'sec', left, 'Agenda');
      box = el('div', '', left);
      el('div', 'spin', box);

      el('h2', 'sec', right, 'Trafiken');
      traffic(el('div', '', right));

      el('h2', 'sec', right, 'Genvägar');
      var q = el('div', 'quick', right);
      [['O.R.T.I.', ICON.connect, openConnect],
        ['Påminnelser', ICON.check, function () { location.href = 'x-apple-reminderkit://'; }],
        ['Outlook', ICON.mail, function () { location.href = 'ms-outlook://'; }],
        ['TV-vyn', ICON.tv, function () { tvView('jobbet'); }]].forEach(function (x) {
        var b = el('button', '', q);
        svg(x[1], b);
        el('span', '', b, x[0]);
        b.onclick = x[2];
      });
      agenda();
      clearInterval(timer);
      timer = setInterval(function () { if (cur === 'jobb') { if (++tick % 10 === 0) agenda(); else countdown(); } }, 30000);
    }

    function week(d) {
      var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
      var n = t.getUTCDay() || 7;
      t.setUTCDate(t.getUTCDate() + 4 - n);
      return Math.ceil(((t - new Date(Date.UTC(t.getUTCFullYear(), 0, 1))) / 86400000 + 1) / 7);
    }

    var events = [];
    function agenda() {
      var u = String(jpref('kal.url', '') || '').trim();
      if (!u) {
        box.textContent = '';
        var c = el('div', 'card empty', box);
        el('b', '', c, 'Lägg in kalenderlänken');
        el('div', '', c, 'Samma länk som på jobbets TV (ditt Apps Script med Outlook och Google). Den stannar i den här webbläsaren.');
        var b = el('button', 'btn primary', c, 'Lägg in');
        b.style.marginTop = '14px';
        b.onclick = function () { show('mer'); Mer.open('kal'); };
        return;
      }
      fetch(u + (u.indexOf('?') < 0 ? '?' : '&') + 't=' + NOW()).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok || !j.calendars) throw new Error(j && j.error || 'inget svar från kalenderskriptet');
        try { localStorage.setItem('webb.jobbet:fmtv.kalender', JSON.stringify({calendars: j.calendars, events: j.events || [], at: NOW()})); } catch (e) {}
        drawAgenda(j);
      }).catch(function (e) {
        var old = read('webb.jobbet:fmtv.kalender', null);
        if (old && old.events) { drawAgenda(old); el('p', 'hint', box, 'Visar det som hämtades ' + hhmm(old.at) + ' (' + e.message + ').'); return; }
        box.textContent = '';
        el('p', 'hint', box, 'Kalendern gick inte att hämta (' + e.message + ').');
      });
    }

    function dayMs(s, fb) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]).getTime() : fb; }

    function drawAgenda(j) {
      var on = jpref('kal.on', null), cals = {}, now = NOW();
      (j.calendars || []).forEach(function (c) { cals[c.id] = c; });
      function isOn(id) { if (on && typeof on === 'object' && (on[id] === true || on[id] === false)) return on[id]; return !cals[id] || !!cals[id].on; }
      var today = new Date(); today.setHours(0, 0, 0, 0);
      var until = today.getTime() + 7 * 86400000;
      events = (j.events || []).filter(function (e) { return isOn(e.cal) && !e.cancelled; }).map(function (e) {
        var st = e.allDay ? dayMs(e.from, e.start) : e.start, en = e.allDay ? dayMs(e.to, e.end) : e.end;
        return {title: String(e.title || '').trim() || 'Namnlöst', start: st, end: en, allDay: !!e.allDay, where: e.where || '', cal: cals[e.cal] ? cals[e.cal].name : ''};
      }).filter(function (e) { return e.end > (e.allDay ? today.getTime() : now) && e.start < until; })
        .sort(function (a, b) { return a.start - b.start || (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0); });
      box.textContent = '';
      if (!events.length) { el('p', 'hint', box, 'Inget i kalendern den närmaste veckan.'); countdown(); return; }
      var day = '';
      events.forEach(function (e) {
        var dl = dayLabel(Math.max(e.start, today.getTime()));
        if (dl !== day) { day = dl; el('div', 'jday', box, dl); }
        var live = !e.allDay && e.start <= now && now < e.end, done = !e.allDay && e.end <= now;
        var r = el('div', 'jev' + (live ? ' now' : '') + (done ? ' done' : ''), box);
        el('div', 'jt', r, e.allDay ? 'Heldag' : hhmm(e.start) + '\n' + hhmm(e.end));
        var t = el('div', 'jx', r);
        el('b', '', t, e.title);
        var sub = [e.where, e.cal].filter(Boolean).join(' · ');
        if (live) sub = 'Pågår · ' + Math.max(1, Math.round((e.end - now) / 60000)) + ' min kvar' + (sub ? ' · ' + sub : '');
        if (sub) el('span', '', t, sub);
      });
      countdown();
    }

    /** Överst: pågående möte eller nästa, med nedräkning. */
    function countdown() {
      var n = $('j-next');
      if (!n) return;
      var now = NOW(), live = null, next = null;
      events.forEach(function (e) {
        if (e.allDay) return;
        if (e.start <= now && now < e.end && !live) live = e;
        if (e.start > now && !next) next = e;
      });
      n.textContent = '';
      if (live) { el('b', '', n, live.title); el('span', '', n, 'Pågår · ' + Math.max(1, Math.round((live.end - now) / 60000)) + ' min kvar'); }
      else if (next) {
        var m = Math.round((next.start - now) / 60000);
        el('b', '', n, next.title);
        el('span', '', n, 'Nästa · ' + (m < 60 ? 'om ' + m + ' min' : dayLabel(next.start) + ' ' + hhmm(next.start)));
      } else el('span', '', n, events.length ? 'Inga fler möten i dag' : '');
    }

    /** Restiden med bil just nu (TomTom, med köer), åt båda hållen; tryck öppnar vägbeskrivningen i Kartor. */
    function traffic(parent) {
      var key = String(jpref('tomtomKey', '') || '').trim();
      if (!key) {
        var c = el('div', 'card', parent);
        el('p', 'hint', c, 'Restiden mellan ' + ROUTE.a.name + ' och ' + ROUTE.b.name + ' kräver TomTom-nyckeln (samma som på jobbets TV).');
        var b = el('button', 'btn', c, 'Lägg in TomTom-nyckeln');
        b.onclick = function () { show('mer'); Mer.open('tomtom'); };
        return;
      }
      [[ROUTE.a, ROUTE.b], [ROUTE.b, ROUTE.a]].forEach(function (p) {
        var r = el('button', 'jtraf', parent), t = el('div', 'jx', r), v = el('div', 'jmin', r, '…');
        el('b', '', t, 'Till ' + p[1].name);
        var s = el('span', '', t, 'Från ' + p[0].name);
        r.onclick = function () { location.href = 'https://maps.apple.com/?saddr=' + p[0].at.join(',') + '&daddr=' + p[1].at.join(',') + '&dirflg=d'; };
        fetch('https://api.tomtom.com/routing/1/calculateRoute/' + p[0].at.join(',') + ':' + p[1].at.join(',')
          + '/json?traffic=true&travelMode=car&routeType=fastest&key=' + encodeURIComponent(key))
          .then(function (x) { if (!x.ok) throw new Error('TomTom ' + x.status); return x.json(); })
          .then(function (j) {
            var sm = j.routes && j.routes[0] && j.routes[0].summary;
            if (!sm) throw new Error('ingen väg');
            var min = Math.max(1, Math.round(sm.travelTimeInSeconds / 60)), delay = Math.round((sm.trafficDelayInSeconds || 0) / 60);
            v.textContent = min + ' min';
            r.className = 'jtraf ' + (delay >= 10 ? 'red' : delay >= 4 ? 'amber' : 'green');
            s.textContent = (delay ? '+' + delay + ' min kö' : 'Inga köer') + ' · framme ' + hhmm(NOW() + sm.travelTimeInSeconds * 1000);
          }).catch(function (e) { v.textContent = '–'; s.textContent = e.message; });
      });
    }

    return {draw: draw};
  })();

  // MARK: - Ark (film, serie, sökträff)

  var Sheet = {
    open: function () { var b = $('s-body'); b.textContent = ''; $('sheet').hidden = false; $('sheet').firstChild.scrollTop = 0; return b; },
    close: function () { $('sheet').hidden = true; }
  };
  $('sheet').addEventListener('click', function (e) { if (e.target === $('sheet')) Sheet.close(); });

  function header(body, title, sub, poster, backdrop) {
    var bk = el('div', 'sback', body);
    if (backdrop) bk.style.backgroundImage = 'url("' + backdrop.replace(/"/g, '') + '")';
    var h = el('div', 'shead', body), pic = el('div', 'pic', h);
    if (poster) img(poster, pic);
    var t = el('div', '', h);
    el('h3', '', t, title);
    if (sub) el('span', '', t, sub);
  }

  function openFilm(f) {
    var body = Sheet.open();
    header(body, f.name, [f.year, f.rating ? '★ ' + f.rating : ''].filter(Boolean).join(' · '), f.poster);
    var acts = el('div', 'sacts', body), pos = Store.position(f);
    var p = el('button', 'btn gold', acts);
    svg(ICON.play, p);
    p.appendChild(document.createTextNode(pos ? 'Fortsätt (' + Math.floor(pos / 60) + ' min)' : 'Spela'));
    p.onclick = function () { Sheet.close(); Player.open([f], 0, {}); };
    favButton(acts, f);
    var plot = el('p', 'splot', body, '');
    Api.filmInfo(f, function (err, i) {
      if (!i) return;
      if (i.backdrop) body.querySelector('.sback').style.backgroundImage = 'url("' + String(i.backdrop).replace(/"/g, '') + '")';
      plot.textContent = i.plot || '';
      f.plot = i.plot || '';
      var meta = [i.year, i.genre, i.duration].filter(Boolean).join(' · ');
      if (meta) body.querySelector('.shead span').textContent = meta;
    });
  }

  function openSeries(s) {
    var body = Sheet.open();
    header(body, s.name, [s.year, s.rating ? '★ ' + s.rating : ''].filter(Boolean).join(' · '), s.poster);
    var acts = el('div', 'sacts', body);
    favButton(acts, s);
    el('p', 'splot', body, s.plot || '');
    var box = el('div', '', body);
    el('div', 'spin', box);
    Api.seriesInfo(s, function (err, seasons, info) {
      box.textContent = '';
      if (err || !seasons || !seasons.length) { el('p', 'hint', box, 'Serien har inga avsnitt.'); return; }
      if (info && info.backdrop) body.querySelector('.sback').style.backgroundImage = 'url("' + String(info.backdrop).replace(/"/g, '') + '")';
      if (info && info.plot) body.querySelector('.splot').textContent = info.plot;
      // Fortsätt: det senaste avsnittet du såg av serien.
      var last = Store.recent().filter(function (x) { return x.kind === 'episode' && x.series === s.id; })[0];
      var chips = el('div', 'chips', box), eps = el('div', 'eps', box), sel = 0;
      if (last) seasons.forEach(function (se, k) { if (se.n === last.season) sel = k; });
      function list() {
        eps.textContent = '';
        var se = seasons[sel];
        se.episodes.forEach(function (e, k) {
          var r = el('button', 'ep', eps);
          el('div', 'no', r, e.n);
          el('b', '', r, e.title);
          var p = Store.position(e);
          if (p) el('span', 'badge', r, Math.floor(p / 60) + ' min');
          r.onclick = function () { Sheet.close(); Player.open(se.episodes, k, {}); };
        });
      }
      seasons.forEach(function (se, k) {
        var b = el('button', 'chip' + (k === sel ? ' on' : ''), chips, 'Säsong ' + se.n);
        b.onclick = function () { sel = k; [].forEach.call(chips.children, function (c) { c.classList.toggle('on', c === b); }); list(); };
      });
      if (last) {
        var go = el('button', 'btn gold', acts);
        svg(ICON.play, go);
        go.appendChild(document.createTextNode('Fortsätt S' + last.season + ' A' + last.n));
        go.onclick = function () {
          var se = seasons[sel], k = 0;
          se.episodes.forEach(function (e, x) { if (e.id === last.id) k = x; });
          Sheet.close();
          Player.open(se.episodes, k, {});
        };
      }
      list();
    });
  }

  function favButton(parent, it) {
    var b = el('button', 'btn', parent);
    function draw() { b.textContent = Store.isFav(it) ? '★ Favorit' : '☆ Spara'; }
    draw();
    b.onclick = function () { Store.toggleFav(it); draw(); };
  }

  // MARK: - Filmer och serier

  var Film = (function () {
    var kind = 'film', cats = {}, cat = {}, grid = null, chips = null, items = [], shown = 0;
    function draw() {
      var v = $('v-film');
      v.textContent = '';
      if (!iptvReady()) { needIptv(v); return; }
      api();
      if (!isXtream()) { var c = el('div', 'card empty', v); el('b', '', c, 'Filmer och serier kräver en Xtream-inloggning'); el('div', '', c, 'Din IPTV-länk är en vanlig M3U-lista; den har bara live-kanaler.'); return; }
      var head = el('div', 'search', v), seg = el('div', 'seg', head);
      [['film', 'Filmer'], ['series', 'Serier']].forEach(function (k) {
        var b = el('button', k[0] === kind ? 'on' : '', seg, k[1]);
        b.onclick = function () { kind = k[0]; [].forEach.call(seg.children, function (x) { x.classList.toggle('on', x === b); }); load(); };
      });
      chips = el('div', 'chips', head);
      grid = el('div', 'posters', v);
      load();
    }
    function load() {
      chips.textContent = '';
      grid.textContent = '';
      el('div', 'spin', grid);
      var get = kind === 'film' ? Api.filmCats : Api.seriesCats;
      if (cats[kind]) { drawChips(); return; }
      get(function (err, l) {
        if (err) { grid.textContent = ''; el('div', 'empty', grid, err.message); return; }
        var hidden = Store.hidden(), locks = Store.locks();
        cats[kind] = (l || []).filter(function (c) { return !ADULT.test(c.name) && !locks[c.id] && !hidden[(kind === 'film' ? 'films:' : 'series:') + c.id]; });
        drawChips();
      });
    }
    function drawChips() {
      chips.textContent = '';
      var favs = Store.favs().filter(function (x) { return x.kind === kind; });
      var rec = Store.recent().filter(function (x) { return kind === 'film' ? x.kind === 'film' && x.pos : x.kind === 'episode'; });
      var list = [];
      if (rec.length) list.push({id: '*rec', name: 'Fortsätt titta'});
      if (favs.length) list.push({id: '*fav', name: '★ Sparade'});
      list = list.concat(cats[kind]);
      if (!cat[kind] || !list.some(function (c) { return c.id === cat[kind]; })) cat[kind] = list[0] && list[0].id;
      list.forEach(function (c) {
        var b = el('button', 'chip' + (c.id === cat[kind] ? ' on' : ''), chips, c.name);
        b.onclick = function () { cat[kind] = c.id; [].forEach.call(chips.children, function (x) { x.classList.toggle('on', x === b); }); $('v-film').scrollTo({top: 0}); fill(); };
      });
      fill();
    }
    function fill() {
      grid.textContent = '';
      var c = cat[kind];
      if (!c) { el('div', 'empty', grid, 'Inga kategorier.'); return; }
      if (c === '*fav') { show2(Store.favs().filter(function (x) { return x.kind === kind; })); return; }
      if (c === '*rec') {
        var seen = {}, r = Store.recent().filter(function (x) {
          if (kind === 'film') return x.kind === 'film' && x.pos;
          if (x.kind !== 'episode' || seen[x.series]) return false;
          seen[x.series] = true;
          return true;
        }).map(function (x) { return x.kind === 'episode' ? {kind: 'series', id: x.series, name: x.seriesName, poster: x.poster || ''} : x; });
        show2(r);
        return;
      }
      el('div', 'spin', grid);
      (kind === 'film' ? Api.films : Api.series)(c, function (err, l) {
        if (cat[kind] !== c) return;
        grid.textContent = '';
        if (err) { el('div', 'empty', grid, err.message); return; }
        show2(l || []);
      });
    }
    function show2(l) { items = l; shown = 0; grid.textContent = ''; if (!l.length) { el('div', 'empty', grid, 'Tomt här.'); return; } more(); }
    function more() {
      var old = $('v-film').querySelector('.more');
      if (old) old.remove();
      var end = Math.min(items.length, shown + 90);
      for (var k = shown; k < end; k++) poster(items[k]);
      shown = end;
      if (shown < items.length) { var b = el('button', 'btn more', $('v-film'), 'Visa fler (' + (items.length - shown) + ')'); b.onclick = more; }
    }
    function poster(it) {
      var b = el('button', 'poster', grid), p = el('div', 'pic', b);
      if (it.poster) { p.className += ' has'; img(it.poster, p, it.name); } else p.textContent = it.name;
      el('b', '', b, it.name);
      el('span', '', b, [it.year, it.rating ? '★ ' + it.rating : ''].filter(Boolean).join(' · '));
      b.onclick = function () { if (it.kind === 'series') openSeries(it); else openFilm(it); };
    }
    return {draw: draw};
  })();

  // MARK: - Sök

  var Sok = (function () {
    var box = null, at = 0, gen = 0, vod = null;
    function tmdbKey() { return String(delat().tmdb || '').trim(); }
    function tmdb(path, done) {
      var k = tmdbKey(), bearer = k.length > 40;
      var url = 'https://api.themoviedb.org/3' + path + (bearer ? '' : (path.indexOf('?') >= 0 ? '&' : '?') + 'api_key=' + encodeURIComponent(k));
      fetch(url, {headers: bearer ? {Authorization: 'Bearer ' + k} : {}}).then(function (r) { if (!r.ok) throw new Error('TMDB ' + r.status); return r.json(); })
        .then(function (j) { done(null, j); }).catch(function (e) { done(e); });
    }
    function draw() {
      var v = $('v-sok');
      v.textContent = '';
      var head = el('div', 'search', v), f = el('label', 'field', head);
      svg(ICON.sok, f);
      var inp = el('input', '', f);
      inp.id = 'sok-q';
      inp.type = 'search';
      inp.placeholder = 'Film, serie eller kanal';
      inp.autocomplete = 'off';
      inp.enterKeyHint = 'search';
      box = el('div', '', v);
      el('p', 'hint', box, 'Sök i din IPTV (kanaler, filmer och serier) och se var en titel finns att streama' + (tmdbKey() ? '.' : ' (med en TMDB-nyckel under Mer).'));
      inp.oninput = function () { clearTimeout(at); var t = inp.value.trim(); at = setTimeout(function () { run(t); }, 380); };
      inp.onkeydown = function (e) { if (e.key === 'Enter') { inp.blur(); run(inp.value.trim()); } };
    }
    function loadVod(done) {
      if (vod) { done(vod); return; }
      if (!iptvReady() || !api() || !isXtream()) { done({films: [], series: []}); return; }
      var out = {films: [], series: []}, left = 2;
      Api.films('*', function (e, l) { out.films = l || []; if (!--left) { vod = out; done(out); } });
      Api.series('*', function (e, l) { out.series = l || []; if (!--left) { vod = out; done(out); } });
    }
    function run(t) {
      var my = ++gen;
      box.textContent = '';
      if (t.length < 2) return;
      var n = norm(t);
      var iptvSec = el('div', '', box), webSec = el('div', '', box);
      if (iptvReady()) {
        el('div', 'spin', iptvSec);
        channels(function (err, live) {
          loadVod(function (v) {
            if (my !== gen) return;
            iptvSec.textContent = '';
            var chs = err ? [] : live.filter(function (c) { return groupOk(c.cat) && norm(c.name).indexOf(n) >= 0; }).slice(0, 8);
            var fs = v.films.filter(function (f) { return norm(f.name).indexOf(n) >= 0; }).slice(0, 12);
            var ss = v.series.filter(function (s) { return norm(s.name).indexOf(n) >= 0; }).slice(0, 12);
            if (!chs.length && !fs.length && !ss.length) { el('p', 'hint', iptvSec, 'Inget i din IPTV.'); return; }
            el('h2', 'sec', iptvSec, 'I din IPTV');
            chs.forEach(function (c, k) { result(iptvSec, c.name, 'Live-kanal', '', c.logo, function () { Player.open(chs, k, {}); }, 'LIVE'); });
            fs.forEach(function (f) { result(iptvSec, f.name, [f.year, 'Film'].filter(Boolean).join(' · '), '', f.poster, function () { openFilm(f); }, 'FILM'); });
            ss.forEach(function (s) { result(iptvSec, s.name, [s.year, 'Serie'].filter(Boolean).join(' · '), s.plot, s.poster, function () { openSeries(s); }, 'SERIE'); });
          });
        });
      }
      if (!tmdbKey()) return;
      el('div', 'spin', webSec);
      tmdb('/search/multi?language=sv-SE&region=SE&include_adult=false&query=' + encodeURIComponent(t), function (err, j) {
        if (my !== gen) return;
        webSec.textContent = '';
        if (err) { el('p', 'hint', webSec, 'TMDB svarade inte (' + err.message + ').'); return; }
        var l = (j.results || []).filter(function (r) { return r.media_type === 'movie' || r.media_type === 'tv'; }).slice(0, 15);
        if (!l.length) return;
        el('h2', 'sec', webSec, 'Filmer och serier');
        l.forEach(function (r) {
          var title = r.title || r.name, year = (r.release_date || r.first_air_date || '').slice(0, 4);
          result(webSec, title, [year, r.media_type === 'tv' ? 'Serie' : 'Film'].filter(Boolean).join(' · '), r.overview,
            r.poster_path ? 'https://image.tmdb.org/t/p/w185' + r.poster_path : '', function () { openTmdb(r); });
        });
      });
    }
    function result(parent, title, sub, plot, pic, onclick, badge) {
      var b = el('button', 'res', parent), p = el('div', 'pic', b);
      if (pic) img(pic, p);
      var t = el('div', 'tx', b), h = el('b', '', t);
      if (badge) el('span', 'badge', h, badge);
      h.appendChild(document.createTextNode(title));
      el('span', '', t, sub);
      if (plot) el('p', '', t, plot);
      b.onclick = onclick;
    }

    /** En TMDB-träff: handling, var den finns i Sverige (öppnar tjänstens webbsida/app), trailer och din IPTV. */
    function openTmdb(r) {
      var tv = r.media_type === 'tv', title = r.title || r.name, year = (r.release_date || r.first_air_date || '').slice(0, 4);
      var body = Sheet.open();
      header(body, title, [year, tv ? 'Serie' : 'Film', r.vote_average ? '★ ' + r.vote_average.toFixed(1) : ''].filter(Boolean).join(' · '),
        r.poster_path ? 'https://image.tmdb.org/t/p/w342' + r.poster_path : '', r.backdrop_path ? 'https://image.tmdb.org/t/p/w780' + r.backdrop_path : '');
      var acts = el('div', 'sacts', body);
      el('p', 'splot', body, r.overview || '');
      // I din IPTV: samma namn (och år om det finns).
      loadVod(function (v) {
        var n = norm(title), l = tv ? v.series : v.films;
        var hit = l.filter(function (x) { return norm(x.name).replace(/\b(19|20)\d\d\b/g, '').trim() === n || norm(x.name).indexOf(n + ' ' + year) === 0; })[0]
          || l.filter(function (x) { return norm(x.name).indexOf(n) === 0; })[0];
        if (!hit) return;
        var b = el('button', 'btn gold', acts);
        svg(ICON.play, b);
        b.appendChild(document.createTextNode('Spela från IPTV'));
        b.onclick = function () { Sheet.close(); if (tv) openSeries(hit); else Player.open([hit], 0, {}); };
        acts.insertBefore(b, acts.firstChild);
      });
      var where = el('div', '', body);
      tmdb('/' + (tv ? 'tv' : 'movie') + '/' + r.id + '/watch/providers', function (err, j) {
        var se = j && j.results && j.results.SE;
        if (!se) return;
        var seen = {}, provs = [];
        ['flatrate', 'free', 'ads', 'rent', 'buy'].forEach(function (k) {
          (se[k] || []).forEach(function (p) { if (!seen[p.provider_id]) { seen[p.provider_id] = true; p.how = k; provs.push(p); } });
        });
        if (!provs.length) return;
        el('h2', 'sec', where, 'Finns hos');
        var box2 = el('div', 'provs', where);
        provs.slice(0, 10).forEach(function (p) {
          var app = appFor(p.provider_name), a = el('a', 'prov', box2);
          a.href = app ? app[2] : se.link;
          a.target = '_blank';
          a.rel = 'noopener';
          if (p.logo_path) img('https://image.tmdb.org/t/p/w92' + p.logo_path, a);
          a.appendChild(document.createTextNode(p.provider_name + ({rent: ' · hyr', buy: ' · köp', free: ' · gratis', ads: ' · gratis'}[p.how] || '')));
        });
      });
      tmdb('/' + (tv ? 'tv' : 'movie') + '/' + r.id + '/videos', function (err, j) {
        var v = j && (j.results || []).filter(function (x) { return x.site === 'YouTube' && /Trailer|Teaser/.test(x.type); })[0];
        if (!v) return;
        var a = el('a', 'btn', acts);
        a.href = 'https://www.youtube.com/watch?v=' + v.key;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = '▶ Trailer';
      });
    }
    function appFor(name) {
      var n = norm(name).replace(/\s/g, '');
      return (window.WEBB_APPAR || []).filter(function (a) {
        var k = norm(a[1]).replace(/\s/g, '');
        return a[2].indexOf('http') === 0 && (n.indexOf(k) === 0 || k.indexOf(n) === 0 || (k === 'hbomax' && n.indexOf('max') === 0));
      })[0];
    }
    return {draw: draw};
  })();

  // MARK: - Mer: TV-vyn, Connect, inställningarna

  var Mer = (function () {
    var edits = {};
    function draw() {
      var v = $('v-mer');
      v.textContent = '';

      valvSection(v);
      tvKeysSection(v);

      el('h2', 'sec', v, 'Som på TV:n');
      var l = el('div', 'list', v);
      row(l, ICON.tv, 'Hemma', 'Hela TV-hemskärmen (liggande)', function () { tvView('hemma'); });
      row(l, ICON.work, 'Jobbet', 'O.R.T.I. Office v5', function () { tvView('jobbet'); });
      row(l, ICON.live, 'IPTV-appen', 'Som på TV:n, med fjärrkontroll', function () { tvView('iptv'); });

      el('h2', 'sec', v, 'O.R.T.I.');
      var o = el('div', 'list', v);
      row(o, ICON.connect, 'O.R.T.I. Connect', 'Styr TV:arna, sök och prata med O.R.T.I.', openConnect);

      el('h2', 'sec', v, 'Inställningar');
      var s = el('div', 'list', v);
      editRow(s, 'iptv', ICON.link, 'IPTV-länk', function () { var m = /^https?:\/\/([^\/?#@]+@)?([^\/?#:]+)/i.exec(link()); return link() ? (m ? m[2] : 'inlagd') : 'saknas'; },
        'M3U-länk eller Xtream-inloggning', function () { return link(); }, saveIptv);
      editRow(s, 'strom', ICON.cloud, 'Strömproxy', function () { return hasProxy() ? 'inlagd' : 'saknas'; },
        'https://orti-strom.….workers.dev#hemlighet', function () { var st = read('webb.strom', null); return st ? st.url.replace(/\/+$/, '') + '#' + st.secret : ''; }, saveStrom);
      editRow(s, 'tmdb', ICON.key, 'TMDB-nyckel', function () { return delat().tmdb ? '•••• ' + String(delat().tmdb).slice(-4) : 'saknas'; },
        'API-nyckel eller token från themoviedb.org', function () { return delat().tmdb || ''; }, function (val, msg, done) {
          setDelat('tmdb', val); msg('Sparad.', 'ok'); done();
        });
      editRow(s, 'kal', ICON.work, 'Kalenderlänk (Jobbet)', function () { return jpref('kal.url', '') ? 'inlagd' : 'saknas'; },
        'https://script.google.com/macros/s/…/exec', function () { return jpref('kal.url', ''); }, function (val, msg, done) {
          if (val && !/^https:\/\//.test(val)) { msg('Länken ska börja med https://.', 'err'); return; }
          setJpref('kal.url', val); drawn.jobb = false; msg(val ? 'Sparad.' : 'Borttagen.', 'ok'); done();
        });
      editRow(s, 'tomtom', ICON.key, 'TomTom-nyckel (Jobbet)', function () { return jpref('tomtomKey', '') ? '•••• ' + String(jpref('tomtomKey', '')).slice(-4) : 'saknas'; },
        'Nyckel från developer.tomtom.com', function () { return jpref('tomtomKey', ''); }, function (val, msg, done) {
          setJpref('tomtomKey', val); drawn.jobb = false; msg(val ? 'Sparad.' : 'Borttagen.', 'ok'); done();
        });
      row(s, ICON.sync, 'Uppdatera kanallistan', 'Hämtar listan från IPTV-servern igen', function () {
        if (!iptvReady()) { toast('Lägg in IPTV-länken och strömproxyn först.'); return; }
        toast('Hämtar kanallistan…');
        LIVE = null;
        channels(function (err, list) { toast(err ? 'Gick inte: ' + err.message : list.length + ' kanaler.'); Live.refresh(); }, true);
      });
      var start = row(s, ICON.phone, 'Startvy', 'Vad My TV öppnar med på den här enheten', function () {
        var sk = read('webb.skal', {});
        sk.vy = sk.vy === 'tv' ? 'mobil' : 'tv';
        write('webb.skal', sk);
        start.querySelector('.rv').textContent = sk.vy === 'tv' ? 'TV-vy' : 'Mobilvy';
      }, read('webb.skal', {}).vy === 'tv' ? 'TV-vy' : 'Mobilvy');
      var forget = row(s, ICON.trash, 'Glöm allt i den här webbläsaren', 'Nycklar, favoriter och inställningar', function () {
        if (!forget.dataset.sure) { forget.dataset.sure = '1'; forget.querySelector('.rt b').textContent = 'Tryck igen för att glömma allt'; return; }
        var gone = [];
        for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^webb\./.test(k)) gone.push(k); }
        gone.forEach(function (k) { localStorage.removeItem(k); });
        location.reload();
      });

      var standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
      if (!standalone) el('p', 'hint', v, /iPhone|iPad/.test(navigator.userAgent) ? 'Som app: Dela-knappen i Safari → Lägg till på hemskärmen.' : 'Som app: webbläsarens meny → Installera / Lägg till på hemskärmen.');
    }

    function editRow(list, id, icon, title, value, ph, current, save) {
      var r = row(list, icon, title, '', function () { toggle(); }, value());
      var box = el('div', 'edit', null);
      box.hidden = true;
      r.after(box);
      el('label', '', box, title);
      var f = el('div', 'field', box), inp = el('input', '', f);
      inp.placeholder = ph;
      inp.autocomplete = 'off';
      inp.autocapitalize = 'off';
      inp.spellcheck = false;
      inp.setAttribute('autocorrect', 'off');
      var acts = el('div', 'acts', box), sv = el('button', 'btn primary', acts, 'Spara'), m = el('p', 'msg', box);
      function msg(t, cls) { m.textContent = t; m.className = 'msg' + (cls ? ' ' + cls : ''); }
      function toggle(open) {
        box.hidden = open === undefined ? !box.hidden : !open;
        if (!box.hidden) { inp.value = current(); msg(''); setTimeout(function () { inp.focus(); }, 50); }
      }
      sv.onclick = function () {
        save(inp.value.trim(), msg, function () {
          r.querySelector('.rv').textContent = value();
          if (window.Valv && Valv.on()) Valv.sync().then(function (st) { if (st.ok) msg(m.textContent + ' Sparad i valvet också.', 'ok'); });
        });
      };
      edits[id] = toggle;
    }

    function saveIptv(val, msg, done) {
      if (val && !/^https?:\/\//i.test(val)) { msg('Länken ska börja med http:// eller https://.', 'err'); return; }
      Store.link(val);
      setDelat('iptv', val);
      Store.forget();
      LIVE = null; GROUPS = null; useAt = ''; drawn.live = false; drawn.film = false;
      msg(val ? 'Sparad.' : 'Borttagen.', 'ok');
      done();
    }

    function saveStrom(val, msg, done) {
      if (!val) { write('webb.strom', null); msg('Borttagen. Laddar om…', 'ok'); setTimeout(function () { location.reload(); }, 600); return; }
      var m = /^\s*(https:\/\/[^\s#]+?)\/?#([A-Za-z0-9_-]{16,128})\s*$/.exec(val);
      if (!m) { msg('Raden ska se ut som https://….workers.dev#hemlighet.', 'err'); return; }
      var st = {url: m[1] + '/', secret: m[2]};
      msg('Provar proxyn…');
      fetch(st.url + st.secret + '/', {cache: 'no-store'}).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || !j.ok) throw new Error();
        write('webb.strom', st);
        msg('Sparad – proxyn svarar. Laddar om…', 'ok');
        done();
        setTimeout(function () { location.reload(); }, 900);
      }).catch(function () { msg('Proxyn svarade inte med den hemligheten.', 'err'); });
    }

    return {draw: draw, open: function (id) { if (!drawn.mer) show('mer'); setTimeout(function () { if (edits[id]) edits[id](true); }, 30); }};
  })();

  // MARK: - Nycklarna på TV:arna (tvnycklar.js): vad TV:arna har, hämtat via Connect, och ta över dem hit

  function tvKeysSection(v) {
    el('h2', 'sec', v, 'Nycklar på TV:arna');
    var box = el('div', '', v);
    function draw(note) {
      box.textContent = '';
      var tvs = TvNycklar.all(), paired = TvNycklar.paired();
      if (!tvs.length) el('p', 'hint', box, 'Tryck Hämta så frågar My TV dina TV:ar vilka nycklar och länkar de har. Nycklarna själva visas aldrig.');
      tvs.forEach(function (t) {
        var c = el('div', 'card tvk', box), h = el('div', 'tvkh', c);
        el('b', '', h, t.name);
        el('span', '', h, 'hämtad ' + TvNycklar.ago(t.at));
        var g = el('div', 'tvkg', c);
        t.items.forEach(function (i) {
          var x = el('div', 'tvki' + (i[1] ? ' on' : ''), g);
          el('span', 'm', x, i[1] ? '✓' : '–');
          el('span', '', x, i[0] + (i[2] ? ' · ' + i[2] : ''));
        });
        var full = TvNycklar.withValues(t.name);
        if (full) {
          var b = el('button', 'btn primary', c, 'Använd i webben' + (Valv.on() ? ' och valvet' : ''));
          b.style.marginTop = '12px';
          b.onclick = function () {
            var n = TvNycklar.take(full);
            toast(n + ' nycklar och länkar från ' + full.name + ' är nu i webben.');
            var done = function () { setTimeout(function () { location.reload(); }, 900); };
            if (Valv.on()) Valv.sync().then(done); else done();
          };
        }
      });
      var acts = el('div', 'acts', box);
      acts.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px';
      var get = el('button', 'btn primary', acts, paired.length ? 'Hämta från ' + (paired.length === 1 ? paired[0].name : 'alla ' + paired.length + ' TV:ar') : 'Koppla TV:arna i Connect');
      get.onclick = function () {
        if (!paired.length) { openConnect(''); toast('Koppla TV:n i Connect (QR-koden på TV:n), sen tillbaka hit.'); return; }
        get.disabled = true;
        draw('Frågar ' + paired.map(function (d) { return d.name; }).join(', ') + '… (Free My TV ska vara öppen på TV:n)');
        TvNycklar.fetchAll(null, function (r) {
          var miss = r.asked - r.answered;
          draw(r.answered ? r.answered + ' av ' + r.asked + ' svarade.' + (miss ? ' De andra: är Free My TV öppen där?' : '') : 'Ingen TV svarade. Free My TV behöver vara öppen på TV:n.');
        });
      };
      var via = el('button', 'btn', acts, 'Via Connect');
      via.onclick = function () { openConnect(TvNycklar.connectHash); toast('Välj TV:n överst → Samma inställningar på alla TV:ar → Hämta från …'); };
      el('p', 'hint', box, note || (paired.length ? 'Kopplade här: ' + paired.map(function (d) { return d.name; }).join(', ') + '.' : 'Inga TV:ar är kopplade i den här webbläsarens Connect än.'));
    }
    draw();
  }

  // MARK: - O.R.T.I.-valvet (webb/valv.js): alla nycklar och länkar på ett ställe, krypterade med huvudfrasen

  function valvSection(v) {
    el('h2', 'sec', v, 'O.R.T.I.-valvet');
    var card = el('div', 'list valv', v);
    var st = Valv.status();
    if (st) {
      var when = st.at ? 'synkat ' + dayLabel(st.at).toLowerCase() + ' ' + hhmm(st.at) : 'inte synkat än';
      row(card, ICON.sync, 'Synka nu', st.err ? 'Fel: ' + st.err : 'Nycklarna och länkarna följer med till dina andra webbläsare', function () {
        toast('Synkar…');
        Valv.sync().then(function (r) {
          if (!r.ok) { toast('Valvet: ' + r.error); return; }
          if (r.changed || r.reload) { toast('Uppdaterat från valvet.'); setTimeout(function () { location.reload(); }, 700); }
          else toast('Allt är redan synkat.');
        });
      }, when);
      var out = row(card, ICON.trash, 'Logga ut på den här enheten', 'Valvet och de andra enheterna påverkas inte', function () {
        if (!out.dataset.sure) { out.dataset.sure = '1'; out.querySelector('.rt b').textContent = 'Tryck igen för att logga ut'; return; }
        Valv.logout();
        drawn.mer = false;
        Mer.draw();
      });
      return;
    }
    // Ett riktigt formulär med ett fast kontonamn, så att Lösenord/nyckelringen (och andra lösenordshanterare) kan
    // spara huvudfrasen och fylla i den nästa gång.
    var box = el('form', 'edit', card);
    box.setAttribute('autocomplete', 'on');
    box.onsubmit = function (e) { e.preventDefault(); };
    el('p', 'hint', box, 'Skriv din huvudfras så hämtas IPTV-länken, strömproxyn, TMDB, Claude, TomTom, kalenderlänken och O.R.T.I.:s röst från valvet. Första gången skapas valvet med det som finns här.');
    var f0 = el('div', 'field', box), un = el('input', '', f0);
    un.type = 'text'; un.name = 'username'; un.autocomplete = 'username'; un.value = 'O.R.T.I.-valvet'; un.readOnly = true;
    un.setAttribute('aria-label', 'Konto');
    var f1 = el('div', 'field', box), p1 = el('input', '', f1);
    p1.name = 'password';
    p1.type = 'password'; p1.placeholder = 'Huvudfras'; p1.autocomplete = 'current-password';
    var f2 = el('div', 'field', box), p2 = el('input', '', f2);
    p2.type = 'password'; p2.placeholder = 'Skriv huvudfrasen igen'; p2.autocomplete = 'new-password';
    f2.hidden = true;
    var adv = el('button', 'link', box, 'Valvets adress');
    adv.style.cssText = 'display:block;margin:2px 2px 10px;font-size:13px';
    var f3 = el('div', 'field', box), u = el('input', '', f3);
    u.placeholder = Valv.defaultUrl; u.autocapitalize = 'off'; u.spellcheck = false; u.inputMode = 'url';
    f3.hidden = true;
    adv.onclick = function () { f3.hidden = !f3.hidden; };
    var acts = el('div', 'acts', box), go = el('button', 'btn primary', acts, 'Logga in'), m = el('p', 'msg', box);
    go.type = 'submit';
    adv.type = 'button';
    function msg(t, c) { m.textContent = t; m.className = 'msg' + (c ? ' ' + c : ''); }
    var creating = false;
    go.onclick = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      var phrase = p1.value;
      if (creating && p2.value !== phrase) { msg('Fraserna är inte lika.', 'err'); return; }
      go.disabled = true;
      msg(creating ? 'Skapar valvet…' : 'Låser upp…');
      Valv.login(phrase, u.value.trim(), creating).then(function (r) {
        go.disabled = false;
        if (r.nytt) {
          creating = true;
          f2.hidden = false;
          go.textContent = 'Skapa valv';
          msg('Inget valv med den frasen. Stämmer frasen? Skriv den igen för att skapa ett nytt valv med nycklarna härifrån.');
          p2.focus();
          return;
        }
        if (!r.ok) { msg('Valvet: ' + (r.error || 'fel'), 'err'); return; }
        msg(r.created ? 'Valvet är skapat. Spara huvudfrasen i lösenordshanteraren.' : 'Inloggad – nycklarna är hämtade.', 'ok');
        setTimeout(function () { location.reload(); }, 1400);
      }).catch(function (e) { go.disabled = false; msg(e.message, 'err'); });
    };
  }

  // MARK: - O.R.T.I. Connect (phone/, samma kopplingar som Connect i den här webbläsaren)

  function openConnect(hash) {
    var f = $('c-frame');
    if (typeof hash === 'string' && hash) f.src = ROOT + 'phone/index.html' + hash;
    else if (!f.getAttribute('src')) f.src = ROOT + 'phone/index.html';
    $('connect').hidden = false;
  }
  // Tillbaka från Connect: en TV kan ha kopplats eller hämtats där, så Mer ritas om (knappen blir "Hämta från …").
  $('c-close').onclick = function () {
    $('connect').hidden = true;
    drawn.mer = false;
    if (cur === 'mer') { drawn.mer = true; Mer.draw(); }
  };
  $('t-connect').onclick = openConnect;

  // MARK: - Start

  var DRAW = {hem: Hem.draw, jobb: Jobb.draw, live: Live.draw, film: Film.draw, sok: Sok.draw, mer: Mer.draw};
  // Till TV-vyn med den flik som hör ihop med det du tittar på: Jobbet → Jobbet (O.R.T.I. Office), Live/Filmer → IPTV.
  $('t-tv').onclick = function () { tvView(cur === 'jobb' ? 'jobbet' : cur === 'live' || cur === 'film' ? 'iptv' : 'hemma'); };
  $('t-sok').onclick = function () { show('sok'); setTimeout(function () { var i = $('sok-q'); if (i) i.focus(); }, 60); };
  // #hamta: hämtar nycklarna från alla kopplade TV:ar och tar över dem direkt (en länk som gör allt på en gång).
  var autoFetch = /^#hamta\b/.test(location.hash || '');
  show(autoFetch ? 'mer' : (location.hash || '').slice(1) || 'hem');
  if (autoFetch) {
    history.replaceState(null, '', '#mer');
    var pd = TvNycklar.paired();
    if (!pd.length) toast('Inga TV:ar är kopplade i den här webbläsarens Connect.');
    else {
      toast('Hämtar från ' + pd.map(function (d) { return d.name; }).join(', ') + '…');
      TvNycklar.fetchAll(null, function (r) {
        var n = 0, names = [];
        pd.forEach(function (d) { var t = TvNycklar.withValues(d.name); if (t) { n += TvNycklar.take(t); names.push(d.name); } });
        if (!names.length) { toast('Ingen TV svarade. Free My TV behöver vara öppen på TV:n.'); drawn.mer = false; show('mer'); return; }
        var done = function () { toast(n + ' nycklar och länkar från ' + names.join(' och ') + ' är nu i webben' + (Valv.on() ? ' och valvet.' : '.')); setTimeout(function () { location.reload(); }, 2500); };
        if (Valv.on()) Valv.sync().then(done); else done();
      });
    }
  }

  // Connect hämtade en TV:s inställningar: visa dem under Mer.
  TvNycklar.listen(function (t) {
    if (!t) return;
    toast('Hämtat från ' + t.name + '. Se Mer → Nycklar på TV:arna.');
    drawn.mer = false;
    if (cur === 'mer') { drawn.mer = true; Mer.draw(); }
  });

  // Valvet: synka vid start och när My TV kommer tillbaka. Kom något nytt ritas flikarna om (strömproxyn: hela sidan).
  if (window.Valv) {
    Valv.listen(function (st) {
      if (!st.ok || !st.changed || st.reload) return;
      LIVE = null; GROUPS = null; useAt = '';
      Object.keys(drawn).forEach(function (k) { if (k !== cur) drawn[k] = false; });
      toast('Nycklarna uppdaterades från valvet.');
    });
    Valv.auto(function () { location.reload(); });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) Hem.tick(); });

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
})();
