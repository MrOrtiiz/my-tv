/*
 * My TV – mobilvyn för iPhone och iPad (webb/mobil.html). Samma data som TV:arna, byggd för pekskärm:
 *   Hem     klockan, vädret i Uppsala, Barças matcher (Titta spelar matchen från IPTV), snabbval och favoriterna
 *   Garage  bilarna från MyPeugeot och MyToyota (bil.js, bilservern proxy/bil): bränsle, hälsa, stationer, tankningar, resor
 *   IPTV    samma app som IPTV på The Frame, för pekskärm (mobil-iptv.js): Favoriter, Sport, Live, TV-guide,
 *           Filmer, Serier och Inställningar, med sök, föräldralås, påminnelser, ljud och undertext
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
    lista: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
    sort: '<path d="M7 4v16M3.5 7.5L7 4l3.5 3.5M17 20V4M13.5 16.5L17 20l3.5-3.5"/>',
    live: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M8 2.5l4 3.5 4-3.5"/>',
    film: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 8h16M4 16h16M9 3v5M15 3v5M9 16v5M15 16v5"/>',
    sok: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    connect: '<rect x="7" y="2.5" width="10" height="19" rx="5"/><circle cx="12" cy="8.5" r="2.2"/><path d="M10 14h4M10 17h4"/>',
    tv: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8 20h8M12 16.5V20"/>',
    play: '<path d="M8 5.5v13l11-6.5z" fill="currentColor"/>',
    pause: '<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" stroke="none"/>',
    next: '<path d="M6 5.5v13l9-6.5zM16.5 5.5h2v13h-2z" fill="currentColor" stroke="none"/>',
    prev: '<path d="M18 5.5v13l-9-6.5zM5.5 5.5h2v13h-2z" fill="currentColor" stroke="none"/>',
    music: '<path d="M9 18.5V6l11-2v12.5"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="16.5" r="2.5"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" fill="currentColor"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    hjarna: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="1.8"/><circle cx="8" cy="7.8" r="1.1"/><circle cx="16.6" cy="9" r="1.1"/><circle cx="9.2" cy="16.6" r="1.1"/><path d="M8.7 8.7l2 2M15.6 9.6l-2 1.4M9.8 15.6l1.2-2"/>',
    budget: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M3.5 9.5h17M7 14.5h4"/><circle cx="16.5" cy="14.5" r="1.3"/>',
    arshjul: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.8"/><path d="M12 3.5v4.7M20.5 12h-4.7M12 20.5v-4.7"/>',
    lager: '<path d="M3.5 20.5V9.2L12 4l8.5 5.2v11.3"/><path d="M7.5 20.5v-7.5h9v7.5M7.5 16.7h9"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>',
    sync: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>',
    trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
    check: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.2l2.4 2.4 4.6-5"/>',
    mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    work: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4.5h6V7M3 12.5h18"/>',
    sport: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.6l3.9 2.8-1.5 4.6H9.6l-1.5-4.6zM12 3.5v4.1M15.9 10.4l4.2-1.5M14.4 15l2.6 3.6M9.6 15L7 18.6M8.1 10.4L3.9 8.9"/>',
    car: '<path d="M5 16l1.4-5.2A2 2 0 0 1 8.3 9.3h7.4a2 2 0 0 1 1.9 1.5L19 16"/><rect x="3.5" y="16" width="17" height="3.5" rx="1.2"/><path d="M7 19.5v1.5M17 19.5v1.5"/>',
    home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/>',
    fjarr: '<rect x="7" y="2.5" width="10" height="19" rx="3"/><circle cx="12" cy="8.5" r="2.2"/><path d="M10 14h.01M14 14h.01M10 17h.01M14 17h.01"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
    audio: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'
  };
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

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

  var VIEWS = ['hem', 'bil', 'jobb', 'iptv', 'connect', 'sok', 'mer', 'budget'];
  var TITLES = {hem: 'Hem', bil: 'Garage', jobb: 'Jobbet', iptv: 'Nöje', connect: 'Connect', sok: 'Sök', mer: 'Mer', budget: 'Budget'};
  // Huvudnavigeringen (Hem, Garage, Jobbet, Nöje, Mer; Yuri 2026-12-04: "knappen bilen ska heta garage"); Sök, O.R.T.I. och Connect nås överst i hela appen.
  var TABS = ['hem', 'bil', 'jobb', 'iptv', 'mer'];
  // Gamla adresser: #live och #film är flikarna Live och Filmer i IPTV.
  var OLD = {live: 'iptv/live', film: 'iptv/films'};
  var drawn = {}, cur = '';
  /** Visar en vy; 'iptv/live' öppnar IPTV på fliken Live (som appen öppnar IPTV på Sport). */
  function show(v) {
    v = OLD[v] || v;
    var sub = '';
    if (v.indexOf('iptv/') === 0) { sub = v.slice(5); v = 'iptv'; }
    if (VIEWS.indexOf(v) < 0) v = 'hem';
    if (cur === 'iptv' && v !== 'iptv') MI.pause();
    if (cur === 'jobb' && v !== 'jobb') Jobb.leave();
    if (cur === 'hem' && v !== 'hem') Hem.leave();
    // Från Connect: en TV kan ha kopplats eller hämtats där, så Mer ritas om (knappen blir "Hämta från …").
    if (cur === 'connect' && v !== 'connect') { Inbyggd.stop(); if (v !== 'mer') drawn.mer = false; else { drawn.mer = true; Mer.draw(); } }
    if (cur !== 'jobb' && v === 'jobb' && drawn.jobb) Jobb.again();
    if (cur !== 'iptv' && v === 'iptv' && drawn.iptv) MI.resume();
    cur = v;
    // Agenten följer platsen (Yuri 2026-12-15): Jobbet → S.E.L.M.A; Hem, Garage och Nöje → O.R.T.I. (Mer, Sök och
    // Connect behåller den som gällde, så att samtalet hör ihop med vyn du kom från.)
    if (window.OrtiAgent && OrtiAgent.plats) {
      if (v === 'jobb') OrtiAgent.plats('jobb');
      else if (v === 'hem' || v === 'bil' || v === 'iptv' || v === 'budget') OrtiAgent.plats('hem');
    }
    // Temat följer platsen: O.R.T.I.:s, S.E.L.M.A:s eller Garagets (webb/utseende.js, Yuri 2026-12-18)
    if (window.OrtiUtseende && OrtiUtseende.plats) {
      if (v === 'jobb') OrtiUtseende.plats('jobb');
      else if (v === 'bil') OrtiUtseende.plats('garage');
      else if (v === 'hem' || v === 'iptv' || v === 'budget') OrtiUtseende.plats('hem');
    }
    VIEWS.forEach(function (x) { $('v-' + x).hidden = x !== v; });
    document.body.classList.toggle('ipon', v === 'iptv');
    document.body.classList.toggle('con', v === 'connect');
    var b = $('tabbar').children, ti = TABS.indexOf(v === 'budget' ? 'hem' : v);
    for (var i = 0; i < b.length; i++) {
      var sel = b[i].getAttribute('data-v') === v;
      b[i].setAttribute('aria-selected', sel ? 'true' : 'false');
      if (sel) b[i].setAttribute('aria-current', 'page'); else b[i].removeAttribute('aria-current');
    }
    // Den glidande markeringen (tema.css): ingen när Sök eller Connect är öppna (de hör inte till flikraden).
    $('tabbar').style.setProperty('--tab-i', String(Math.max(0, ti)));
    $('tabbar').toggleAttribute('data-ingen', ti < 0);
    $('title').textContent = TITLES[v];
    if (v === 'iptv') {
      if (!drawn.iptv) { drawn.iptv = true; MI.draw($('v-iptv'), sub); }
      else if (sub && sub !== MI.tab()) MI.open(sub);
      else history.replaceState(null, '', '#iptv/' + MI.tab());
      return;
    }
    // Budgeten (budget.html, krypterad i valvet): hämtar det senaste när den visas igen.
    if (v === 'budget') { Budget.show(); if (location.hash !== '#budget') history.replaceState(null, '', '#budget'); return; }
    if (v === 'connect') { Inbyggd.start(); if (location.hash !== '#connect') history.replaceState(null, '', '#connect'); return; }
    if (!drawn[v]) { drawn[v] = true; DRAW[v](); }
    else if (v === 'hem') Hem.tick();
    else if (v === 'bil') Bil.again();
    if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
  }
  $('tabbar').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-v]');
    if (!b) return;
    if (!$('sheet').hidden) Sheet.close();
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

  // MARK: - Data som Hem och Jobbet delar: vädret, Barça och nedräkningen

  var WMO = {0: 'Klart', 1: 'Mest klart', 2: 'Halvklart', 3: 'Mulet', 45: 'Dimma', 48: 'Rimfrost och dimma', 51: 'Lätt duggregn',
    53: 'Duggregn', 55: 'Kraftigt duggregn', 56: 'Underkylt duggregn', 57: 'Underkylt duggregn', 61: 'Lätt regn', 63: 'Regn',
    65: 'Kraftigt regn', 66: 'Underkylt regn', 67: 'Underkylt regn', 71: 'Lätt snöfall', 73: 'Snöfall', 75: 'Kraftigt snöfall',
    77: 'Snökorn', 80: 'Regnskurar', 81: 'Regnskurar', 82: 'Kraftiga skurar', 85: 'Snöbyar', 86: 'Kraftiga snöbyar',
    95: 'Åska', 96: 'Åska med hagel', 99: 'Åska med hagel'};
  var HUD = window.MobilHud;
  var DAY3 = ['SÖN', 'MÅN', 'TIS', 'ONS', 'TOR', 'FRE', 'LÖR'];

  /** Ett anrop i taget och en kopia en stund: Hem och Jobbet visar samma väder och samma matcher. */
  function shared(ttl, get) {
    var data = null, at = 0, wait = [], busy = false;
    return function (cb, fresh) {
      if (data && !fresh && NOW() - at < ttl) { cb(data); return; }
      wait.push(cb);
      if (busy) return;
      busy = true;
      get(function (d) {
        if (d) { data = d; at = NOW(); }
        busy = false;
        var l = wait; wait = [];
        l.forEach(function (f) { f(data); });
      });
    };
  }

  /** Vädret (Open-Meteo, som TV:n): nu, 12 timmar, fem dagar och solen. */
  var weather = shared(15 * 60000, function (done) {
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + CITY.lat + '&longitude=' + CITY.lon
      + '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code'
      + '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=Europe%2FStockholm&forecast_days=6&wind_speed_unit=ms')
      .then(function (r) { return r.json(); }).then(function (j) {
        var c = j.current || {}, d = j.daily || {}, now = NOW(), w = {hours: [], days: []};
        w.temp = c.temperature_2m; w.feel = c.apparent_temperature; w.wind = c.wind_speed_10m; w.cond = WMO[c.weather_code] || '';
        w.max = d.temperature_2m_max ? d.temperature_2m_max[0] : undefined;
        w.min = d.temperature_2m_min ? d.temperature_2m_min[0] : undefined;
        if (d.sunrise && d.sunset) { w.riseAt = Date.parse(d.sunrise[0]); w.setAt = Date.parse(d.sunset[0]); }
        (j.hourly && j.hourly.time || []).forEach(function (ts, i) {
          var at = Date.parse(ts);
          if (at < now - 3600000 || w.hours.length >= 12) return;
          w.hours.push({at: at, temp: j.hourly.temperature_2m[i]});
        });
        (d.time || []).forEach(function (ts, i) {
          if (i === 0 || w.days.length >= 5) return;
          w.days.push({at: Date.parse(ts + 'T12:00'), cond: WMO[d.weather_code[i]] || '', max: d.temperature_2m_max[i], min: d.temperature_2m_min[i]});
        });
        done(isNaN(w.temp) ? null : w);
      }).catch(function () { done(null); });
  });
  function dayPart(ms) { var d = new Date(ms); return (d.getHours() * 60 + d.getMinutes()) / 1440; }
  /** Det kärnan behöver ur vädret. */
  function coreWx(w) { return w ? {temp: w.temp, max: w.max, min: w.min, rise: w.riseAt ? dayPart(w.riseAt) : undefined, set: w.setAt ? dayPart(w.setAt) : undefined} : {}; }

  var BARCA = ['https://api.github.com/repos/MrOrtiiz/my-tv/contents/data/barca.json?ref=main', 'https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/data/barca.json'];
  var barca = shared(5 * 60000, function (done) {
    (function next(i) {
      if (i >= BARCA.length) { done(null); return; }
      fetch(BARCA[i], {headers: i === 0 ? {Accept: 'application/vnd.github.raw+json'} : {}, cache: 'no-store'})
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (d) { done(d); })
        .catch(function () { next(i + 1); });
    })(0);
  });
  function upcoming(d) { var now = NOW(); return ((d && d.matches) || []).filter(function (m) { return (m.stop || m.start + 7200000) > now; }); }
  function sameDay(a, b) { var x = new Date(a), y = new Date(b); return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate(); }
  /** Dagens match (Barça-läget hela matchdagen, som på TV:n), annars null. */
  function matchToday(d) {
    var now = NOW(), l = ((d && d.matches) || []).filter(function (m) { return sameDay(m.start, now); });
    return l[0] || null;
  }
  function shortTitle(t) { return String(t || '').replace(/FC Barcelona|^Barcelona\b|\bBarcelona$/g, 'Barça').replace(/^FC /, ''); }
  function isLive(m) { var now = NOW(); return !!(m.live || (m.start <= now && now < (m.stop || m.start + 7200000))); }

  // Nedräkningen som på TV:n (tv/festive.js: countdown): listan från O.R.T.I. Connect om webben har fått den (TV-vyns
  // fmtv.fest), annars TV:ns egna premiärer och familjens födelsedagar (samma som i tv/festive.js, bara datum).
  var FEST = [[2026, 11, 19, 'GTA VI'], [2026, 12, 16, 'Avengers: Doomsday']];
  var BDAYS = [[11, 25], [1, 6], [1, 16], [5, 11], [6, 29], [7, 16], [10, 7]];
  function countdown(group) {
    var doc = read('webb.' + (group === 'kontor' ? 'jobbet' : 'hemma') + ':fmtv.fest', null), list = [], t = new Date();
    var today0 = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime(), best = null, bestN = 1e9, i;
    if (doc && Array.isArray(doc.cd)) doc.cd.forEach(function (e) {
      if (!Array.isArray(e.where) || e.where.indexOf(group) >= 0) list.push({y: e.y, m: e.m, d: e.d, label: e.label, before: e.before >= 0 ? e.before : 30});
    });
    else FEST.forEach(function (e) { list.push({y: e[0], m: e[1], d: e[2], label: e[3], before: 30}); });
    for (i = 0; i < list.length; i++) {
      var n = Math.round((new Date(list[i].y, list[i].m - 1, list[i].d).getTime() - today0) / 86400000);
      if (n >= 1 && n <= list[i].before && n < bestN) { best = list[i]; bestN = n; }
    }
    var bd = 0;
    BDAYS.forEach(function (b) {
      for (var y = t.getFullYear(); y <= t.getFullYear() + 1; y++) {
        var n = Math.round((new Date(y, b[0] - 1, b[1]).getTime() - today0) / 86400000);
        if (n >= 1 && n <= 7 && (!bd || n < bd)) bd = n;
      }
    });
    var parts = [];
    if (bd) parts.push({label: 'Födelsedag', days: bd});
    if (best) parts.push({label: best.label, days: bestN});
    return parts;
  }

  // MARK: - Delarna i båda vyerna

  /** Statusradens text: den valda agentens fulla namn (agent.js); O.R.T.I. som förut. */
  function agentRad() {
    var a = window.OrtiAgent && OrtiAgent.def();
    return a && a.id !== 'orti' ? a.utlast.toUpperCase() : "ORTIZ'S RESPONSIVE TACTICAL INTELLIGENCE";
  }
  window.WEBB_agentRad = agentRad;

  /** Statusraden, knapparna under den och kärnan. */
  function hudTop(v0, label, buttons, opts) {
    // Toppen (raden, knapparna, kärnan, noderna) i en egen behållare: på stora liggande skärmar står den i vänstra
    // spalten och panelerna i den högra (mobil.css), så att vyn fyller skärmen.
    var v = el('div', 'htop', v0);
    var lab = HUD.bar(v, label);
    fillBtns(el('div', 'hbtns', v), buttons);
    var core = HUD.Core(v, opts);
    var nodes = el('div', 'hnodes', v);
    return {label: lab, core: core, match: el('div', 'hnode m', nodes), count: el('div', 'hnode c', nodes)};
  }

  function fillBtns(bt, buttons) {
    bt.textContent = '';
    buttons.forEach(function (x) {
      var b = el('button', 'hbtn', bt);
      if (x[1] === 'emblem') el('img', 'em', b).src = 'ikoner/emblem.png';   // O.R.T.I.: emblemet, samma överallt
      else if (x[1] === 'selma') el('img', 'em ag', b).src = 'selma/selma-ikon-96.webp';   // SELMA: hennes emblem
      else svg(x[1], b);
      el('span', '', b, x[0]);
      b.onclick = x[2];
    });
  }

  /** Datanoderna under kärnan: nästa match (vänster) och nedräkningen (höger), med cellstaplarna. */
  function drawNodes(top, d, group) {
    var m = upcoming(d)[0], n = top.match;
    n.textContent = '';
    el('span', 'ntag o', n, 'NÄSTA MATCH');
    if (m) {
      var left = Math.max(0, m.start - NOW());
      el('b', '', n, shortTitle(m.title));
      // Skärmsläckaren Matchkväll visar samma riktiga match (vila.js); utan match visar den sitt reservläge.
      if (window.OrtiVila) OrtiVila.match({title: m.title, when: isLive(m) ? 'Pågår nu' : dayLabel(m.start) + ' ' + hhmm(m.start)});
      el('span', 'nsub', n, isLive(m) ? 'PÅGÅR NU' : dayLabel(m.start).toUpperCase() + ' ' + hhmm(m.start));
      if (left >= 86400000) HUD.cells(el('div', 'ncell', n), 14, Math.ceil(left / 86400000), Math.ceil(left / 86400000) + ' D', true);
      else if (left >= 3600000) HUD.cells(el('div', 'ncell', n), 24, Math.ceil(left / 3600000), Math.floor(left / 3600000) + ' H ' + pad2(Math.floor(left / 60000) % 60) + ' MIN', true);
      else if (left > 0) HUD.cells(el('div', 'ncell', n), 12, Math.ceil(left / 300000), Math.ceil(left / 60000) + ' MIN', true);
    } else el('b', 'dim', n, d ? 'Ingen inplanerad' : '–');
    var c = top.count, cd = countdown(group)[0];
    c.textContent = '';
    el('span', 'ntag f', c, 'NEDRÄKNING');
    if (cd) {
      el('b', '', c, cd.label);
      el('span', 'nsub', c, cd.days === 1 ? 'I MORGON' : 'OM ' + cd.days + ' DAGAR');
      HUD.cells(el('div', 'ncell', c), 30, Math.min(30, cd.days), 'T−' + cd.days + ' D', false);
    } else el('b', 'dim', c, 'Inget på gång');
  }

  /** FC Barcelona-noden: matcherna med tid, turnering och kanaler; Titta när den börjar snart. */
  function barcaPanel(parent) {
    var p = HUD.panel(parent, 'FC BARCELONA');
    el('div', 'spin', p.body);
    return function (d) {
      p.body.textContent = '';
      if (!d) { el('p', 'hint', p.body, 'Matcherna gick inte att läsa just nu.'); return; }
      if (d.updated) p.stamp.textContent = 'UPPDATERAD ' + hhmm(typeof d.updated === 'number' ? d.updated : Date.parse(d.updated));
      var list = upcoming(d).slice(0, 3), now = NOW();
      if (!list.length) { el('p', 'hint', p.body, 'Inga matcher de närmaste dagarna.'); return; }
      list.forEach(function (m) {
        var live = isLive(m), r = el('div', 'hm' + (live ? ' live' : ''), p.body);
        el('div', 'when', r, live ? 'LIVE · ' + (m.competition || '').toUpperCase() : dayLabel(m.start).toUpperCase() + ' ' + hhmm(m.start) + ' · ' + (m.competition || '').toUpperCase());
        var t = el('div', 'title', r);
        if (m.rival_logo) img(m.rival_logo, t).className = 'rival';
        t.appendChild(document.createTextNode(m.title));
        el('div', 'ch', r, m.channels && m.channels.length ? m.channels.slice(0, 2).join(' · ') + (m.channels.length > 2 ? ' · +' + (m.channels.length - 2) : '')
          : 'Kanalerna visas när matchen kommer in i din tablå');
        if ((live || m.start - now < 2 * 3600000) && m.channels && m.channels.length) {
          var b = el('button', 'hplay', r);
          svg(ICON.play, b);
          b.appendChild(document.createTextNode('Titta'));
          b.onclick = function () { playMatch(m); };
        }
      });
    };
  }

  /** Atmosfären: nuläget stort, timmarna som staplar, fem dagar som tabell. */
  function wxPanel(parent) {
    var p = HUD.panel(parent, 'ATMOSFÄR  ::  NU', {cls: 'hwx'});
    el('div', 'spin', p.body);
    return function (w) {
      p.body.textContent = '';
      if (!w) { el('p', 'hint', p.body, 'Vädret gick inte att hämta just nu.'); return; }
      p.stamp.textContent = CITY.name.toUpperCase();
      var now = el('div', 'wnow', p.body);
      el('div', 'temp', now, Math.round(w.temp) + '°');
      var t = el('div', 'wt', now);
      el('div', 'cond', t, w.cond);
      el('div', 'meta', t, 'KÄNNS SOM ' + Math.round(w.feel) + '° · VIND ' + Math.round(w.wind) + ' M/S');
      if (w.max !== undefined) el('div', 'meta', t, 'HÖGST ' + Math.round(w.max) + '° · LÄGST ' + Math.round(w.min) + '°');
      if (w.riseAt) el('div', 'meta', t, 'SOL ' + hhmm(w.riseAt) + '–' + hhmm(w.setAt));
      if (w.hours.length) {
        el('div', 'wlab', p.body, 'TIMMAR  ::  ' + w.hours.length + ' H');
        var hb = el('div', 'wbars', p.body), maxT = -99, minT = 99;
        w.hours.forEach(function (x) { maxT = Math.max(maxT, x.temp); minT = Math.min(minT, x.temp); });
        var span = Math.max(4, maxT - minT);
        w.hours.forEach(function (x) {
          var c = el('div', '', hb);
          el('b', '', c, Math.round(x.temp) + '°');
          var bar = el('i', '', c);
          bar.style.height = (8 + (x.temp - minT) / span * 30) + 'px';
          el('span', '', c, pad2(new Date(x.at).getHours()));
        });
      }
      if (w.days.length) {
        var tb = el('div', 'wdays', p.body);
        w.days.forEach(function (x) {
          var r = el('div', '', tb);
          el('span', 'd', r, DAY3[new Date(x.at).getDay()]);
          el('span', 'c', r, x.cond);
          el('span', 'v', r, Math.round(x.max) + '° / ' + Math.round(x.min) + '°');
        });
      }
    };
  }

  /** Dockan: favoriterna i samma ordning som på TV:n (gruppens hylla). */
  var SHELF = {
    hemma: ['Netflix', 'YouTube', 'Prime Video', 'Disney+', 'HBO Max', 'Apple TV', 'Spotify', 'IPTV', 'Plex', 'SkyShowtime', 'SVT Play', 'Viaplay', 'SF Anytime', 'Stremio', 'TV4 Play'],
    kontor: ['YouTube', 'Spotify', 'SVT Play', 'Netflix', 'Prime Video', 'Disney+', 'HBO Max', 'TV4 Play', 'Plex', 'Stremio']   // android/kontor.js
  };
  function dock(parent, group) {
    var all = window.WEBB_APPAR || [], list = SHELF[group].map(function (n) { return all.filter(function (a) { return a[1] === n; })[0]; }).filter(Boolean);
    var p = HUD.panel(parent, 'FAVORITER  ::  ' + list.length, {cls: 'hdock'});
    apps(el('div', 'apps', p.body), list);
  }

  // MARK: - Knapparna överst i Hem och Jobbet (2026-12-11): välj vilka och i vilken ordning

  /** Alla knappar som går att välja, per vy. Sport, Live och Filmer finns under Nöje, så de är inte med i Hem från början. */
  var Knappar = (function () {
    var KEY = 'webb.mobil.knappar';   // {hem: [id, …], jobb: […]}: de som syns, i ordning; bara den här webbläsaren
    var KAT = {
      hem: [
        ['budget', 'Budget', 'budget', function () { show('budget'); }],
        ['lista', 'Lista', 'lista', function () { openHemmalistan(); }],
        ['fjarr', 'Fjärr', 'fjarr', function () { if (window.FjarrHA) FjarrHA.open(); }],
        ['connect', 'Connect', 'emblem', function () { openConnect(); }],
        ['omstart', 'Starta om', 'sync', function () { restart(); }],
        ['sport', 'Sport', 'sport', function () { show('iptv/sport'); }],
        ['live', 'Live', 'live', function () { show('iptv/live'); }],
        ['filmer', 'Filmer', 'film', function () { show('iptv/films'); }],
        ['hjarna', 'Hjärnan', 'hjarna', function () { openHjarnan(); }],
        ['garage', 'Garage', 'car', function () { show('bil'); }],
        ['jobbet', 'Jobbet', 'work', function () { show('jobb'); }],
        ['tvvy', 'TV-vyn', 'tv', function () { tvView('hemma'); }]
      ],
      jobb: [
        // Jobbets agent är S.E.L.M.A (Yuri 2026-12-15: O.R.T.I. hemma, S.E.L.M.A på jobbet)
        ['selma', 'S.E.L.M.A', 'selma', function () { prataMed('selma'); }],
        ['paminn', 'Påminn.', 'check', function () { location.href = 'x-apple-reminderkit://'; }],
        ['outlook', 'Outlook', 'mail', function () { location.href = 'ms-outlook://'; }],
        ['arshjul', 'Årshjul', 'arshjul', function () { openArshjul(); }],
        ['lager', 'Lager', 'lager', function () { if (window.Valv) Valv.openJobbLink('lagerkarta.url', 'HUL Lagerkarta'); }],
        ['tvvy', 'TV-vyn', 'tv', function () { tvView('jobbet'); }],
        ['fjarr', 'Fjärr', 'fjarr', function () { if (window.FjarrHA) FjarrHA.open(); }],
        ['lista', 'Lista', 'lista', function () { openHemmalistan(); }],
        ['hem', 'Hem', 'home', function () { show('hem'); }]
      ]
    };
    var DEF = {hem: ['budget', 'lista', 'fjarr', 'connect', 'omstart'], jobb: ['selma', 'paminn', 'outlook', 'arshjul', 'lager', 'tvvy']};
    var VY = {hem: 'v-hem', jobb: 'v-jobb'};

    function byId(view, id) { return KAT[view].filter(function (k) { return k[0] === id; })[0]; }
    function shown(view) {
      var a = (read(KEY, {}) || {})[view];
      return (Array.isArray(a) ? a : DEF[view]).filter(function (id) { return byId(view, id); });
    }
    function icon(k) { return k[2] === 'emblem' || k[2] === 'selma' ? k[2] : ICON[k[2]] || ICON.tv; }
    /** Knapparna för hudTop: [namn, ikon, funktion]. */
    function list(view) { return shown(view).map(function (id) { var k = byId(view, id); return [k[1], icon(k), k[3]]; }); }
    function set(view, ids) {
      var a = read(KEY, {}) || {};
      a[view] = ids; write(KEY, a);
      var v = $(VY[view]), bt = v && v.querySelector('.hbtns');
      if (bt) fillBtns(bt, list(view));
    }

    /** Delen överst i arket Ordna: knapparna som syns (upp, ner, dölj) och de som går att lägga till. */
    function section(view, b, repaint) {
      el('h4', 'rsub', b, 'Knapparna överst');
      var ids = shown(view), list1 = el('div', 'list rlist', b);
      ids.forEach(function (id, i) {
        var k = byId(view, id), r = el('div', 'rrow', list1);
        el('b', '', r, k[1]);
        var up = el('button', 'rbtn', r, '↑'), dn = el('button', 'rbtn', r, '↓'), x = el('button', 'rbtn eye', r, 'Ta bort');
        up.setAttribute('aria-label', 'Flytta upp ' + k[1]); dn.setAttribute('aria-label', 'Flytta ner ' + k[1]);
        up.disabled = i === 0; dn.disabled = i === ids.length - 1;
        up.onclick = function () { var o = ids.slice(); o[i] = o[i - 1]; o[i - 1] = id; set(view, o); repaint(); };
        dn.onclick = function () { var o = ids.slice(); o[i] = o[i + 1]; o[i + 1] = id; set(view, o); repaint(); };
        x.onclick = function () { set(view, ids.filter(function (y) { return y !== id; })); repaint(); };
      });
      if (!ids.length) el('p', 'hint', list1, 'Inga knappar: raden är tom.');
      var rest = KAT[view].filter(function (k) { return ids.indexOf(k[0]) < 0; });
      if (rest.length) {
        el('p', 'hint', b, 'Lägg till:');
        var add = el('div', 'radd', b);
        rest.forEach(function (k) {
          var a = el('button', 'radd-b', add, '+ ' + k[1]);
          a.onclick = function () { set(view, shown(view).concat(k[0])); repaint(); };
        });
      }
      var rs = el('button', 'btn', el('div', 'racts', b), 'Standardknappar');
      rs.onclick = function () { var a = read(KEY, {}) || {}; delete a[view]; write(KEY, a); set(view, DEF[view]); repaint(); };
      el('h4', 'rsub', b, 'Rutorna');
    }

    return {list: list, section: section, has: function (view) { return !!KAT[view]; }};
  })();

  // MARK: - Ordna rutorna (Hem och Jobbet): ordningen och vilka som syns, som Rutor på TV:arna

  var Rutor = (function () {
    var KEY = 'webb.mobil.rutor';   // {hem: {order: [id], hide: [id]}, jobb: {…}}; bara den här webbläsaren
    var NAMN = {BILEN: 'Bilen (vald bil)', KARTA: 'Karta', 'HÄLSA': 'Hälsa och service', 'DÖRRAR': 'Dörrar och fönster', RESOR: 'Resor och kostnad',
      KALENDER: 'Kalender (privat)', FC: 'FC Barcelona', 'ATMOSFÄR': 'Atmosfär', SYSTEM: 'System', CYKLER: 'Cykler', VECKA: 'Vecka', FAVORITER: 'Favoriter',
      AGENDA: 'Agenda', MISSION: 'Mission Control', SPOTIFY: 'Spotify', TRAFIKEN: 'Trafiken', 'ÅRSHJUL': 'Årshjul', 'HUL-ÄRENDEN': 'HUL-ärenden'};
    var DEF = {bil: ['BILEN', 'KARTA', 'HÄLSA', 'DÖRRAR', 'RESOR'], hem: ['KALENDER', 'FC', 'ATMOSFÄR', 'SYSTEM', 'CYKLER', 'VECKA', 'FAVORITER'], jobb: ['AGENDA', 'ÅRSHJUL', 'MISSION', 'HUL-ÄRENDEN', 'ATMOSFÄR', 'FC', 'TRAFIKEN', 'SPOTIFY', 'FAVORITER']};
    var VY = {hem: 'v-hem', jobb: 'v-jobb', bil: 'v-bil'}, RUBRIK = {hem: 'Hem', jobb: 'Jobbet', bil: 'Garage'};

    function conf(view) { var a = read(KEY, {}) || {}, c = a[view] || {}; return {order: c.order || [], hide: c.hide || []}; }
    function save(view, c) { var a = read(KEY, {}) || {}; a[view] = c; write(KEY, a); }
    /** Rutornas ordning: den sparade först, sedan nya rutor i standardordningen. */
    function order(view) {
      var o = conf(view).order.filter(function (id) { return DEF[view].indexOf(id) >= 0; });
      DEF[view].forEach(function (id) { if (o.indexOf(id) < 0) o.push(id); });
      return o;
    }
    function panels(v) { return [].slice.call(v.children).filter(function (c) { return c.classList && c.classList.contains('hp'); }); }
    function idOf(p) {
      if (!p.getAttribute('data-ruta')) p.setAttribute('data-ruta', ((p.querySelector('.hn') || {}).textContent || '').trim().split(/\s+/)[0].toUpperCase());
      return p.getAttribute('data-ruta');
    }

    /** Ordnar vyns rutor (efter draw) och lägger knappen Ordna rutorna sist. */
    function apply(view) {
      var v = $(VY[view]);
      if (!v) return;
      var o = order(view), hide = conf(view).hide, ps = panels(v);
      ps.forEach(function (p, i) { p._i = i; idOf(p); });
      ps.sort(function (a, b) {
        var x = o.indexOf(idOf(a)), y = o.indexOf(idOf(b));
        return (x < 0 ? 99 + a._i : x) - (y < 0 ? 99 + b._i : y);
      });
      var btn = v.querySelector(':scope > .rordna');
      ps.forEach(function (p) { v.insertBefore(p, btn); p.style.display = hide.indexOf(idOf(p)) >= 0 ? 'none' : ''; });
      if (!btn) {
        btn = el('button', 'rordna', v);
        svg(ICON.sort, btn);
        btn.appendChild(document.createTextNode(Knappar.has(view) ? 'Ordna knappar och rutor' : 'Ordna rutorna'));
        btn.onclick = function () { open(view); };
      }
    }

    /** Arket: rutorna i ordning, med upp, ner och visa/dölj. Ändringarna syns direkt bakom arket. */
    function open(view) {
      var b = Sheet.open();
      function paint() {
        b.textContent = '';
        el('h3', 'rtitle', b, (Knappar.has(view) ? 'Ordna knappar och rutor · ' : 'Ordna rutorna · ') + RUBRIK[view]);
        el('p', 'hint', b, 'Flytta upp och ner, och välj vilka som syns. Gäller mobilvyn i den här webbläsaren.');
        if (Knappar.has(view)) Knappar.section(view, b, paint);
        var o = order(view), hide = conf(view).hide, list = el('div', 'list rlist', b);
        o.forEach(function (id, i) {
          var r = el('div', 'rrow' + (hide.indexOf(id) >= 0 ? ' off' : ''), list);
          el('b', '', r, NAMN[id] || id);
          var up = el('button', 'rbtn', r, '↑'), dn = el('button', 'rbtn', r, '↓'), eye = el('button', 'rbtn eye', r, hide.indexOf(id) >= 0 ? 'Dold' : 'Visas');
          up.setAttribute('aria-label', 'Flytta upp ' + (NAMN[id] || id)); dn.setAttribute('aria-label', 'Flytta ner ' + (NAMN[id] || id));
          up.disabled = i === 0; dn.disabled = i === o.length - 1;
          up.onclick = function () { move(i, -1); };
          dn.onclick = function () { move(i, 1); };
          eye.onclick = function () {
            var c = conf(view), k = c.hide.indexOf(id);
            if (k >= 0) c.hide.splice(k, 1); else c.hide.push(id);
            c.order = order(view); save(view, c); apply(view); paint();
          };
        });
        var acts = el('div', 'racts', b);
        var reset = el('button', 'btn', acts, 'Standardordning');
        reset.onclick = function () { save(view, {order: [], hide: []}); apply(view); paint(); };
        var done = el('button', 'btn primary', acts, 'Klar');
        done.onclick = Sheet.close;
      }
      function move(i, d) {
        var c = conf(view), o = order(view), t = o[i];
        o[i] = o[i + d]; o[i + d] = t;
        c.order = o; save(view, c); apply(view); paint();
      }
      paint();
    }

    return {apply: apply, open: open};
  })();

  // MARK: - Hem (som fliken Hemma på TV:n: Kontrollrum v5)

  var Hem = (function () {
    var top = null, sys = null, cyc = null, wk = null, timer = 0, opened = NOW(), wx = null, drawBarca = null, drawWx = null, kalP = null, kalN = 0;

    function draw() {
      var v = $('v-hem');
      v.textContent = '';
      top = hudTop(v, agentRad(), Knappar.list('hem'));
      kalP = HUD.panel(v, 'KALENDER  ::  PRIVAT');
      kalN = 0;   // ny ruta: hämta kalendern direkt
      drawBarca = barcaPanel(v);
      drawWx = wxPanel(v);
      sys = HUD.panel(v, 'SYSTEM  ::  HEMMA');
      var cp = HUD.panel(v, 'CYKLER  ::  TID');
      cyc = HUD.cycles(cp.body);
      var wp = HUD.panel(v, 'VECKA');
      wk = HUD.weekLine(wp.body);
      wk.panel = wp;
      dock(v, 'hemma');
      Rutor.apply('hem');
      refresh();
      tick();
      clearInterval(timer);
      timer = setInterval(function () { if (cur === 'hem' && !document.hidden) refresh(); }, 60000);
    }

    function refresh() {
      if (kalN++ % 5 === 0) kalender();   // var femte minut
      weather(function (w) { wx = w; top.core.update(coreWx(w)); if (drawWx) drawWx(w); renderSys(); });
      barca(function (d) {
        var today = matchToday(d), m = upcoming(d)[0];
        if (window.OrtiUtseende) OrtiUtseende.matchdag(!!today); else HUD.setBarca(!!today);
        top.label.textContent = today ? 'BARÇA INTELLIGENCE  ·  MATCHDAG  ·  MÉS QUE UN CLUB' : agentRad();
        top.core.update({match: m ? {start: m.start} : null, matchDay: !!today});
        wk.match(m ? {start: m.start} : null);
        drawBarca(d);
        drawNodes(top, d, 'hemma');
      });
    }

    /**
     * Den privata kalendern (som The Frames, tv/kalender.js): Yuris egen länk till kalenderskriptet, skild från jobbets.
     * Ligger i webb.hemma:fmtv.prefs ('kal.url', 'kal.on'), följer med valvet (hemma.kal.*) och delas med TV-vyns Hemma.
     */
    function kalender() {
      if (!kalP) return;
      var u = String(hpref('kal.url', '') || '').trim(), box = kalP.body, extra = KalExtra.list();
      if (!u && !extra.length) {
        box.textContent = '';
        kalP.stamp.textContent = 'SAKNAS';
        el('p', 'hint', box, 'Din privata kalender är inte kopplad. Samma länk som på TV:n hemma (ditt kalenderskript), inte jobbets.');
        var b = el('button', 'hbtn wide', box, 'Lägg in kalenderlänken');
        b.onclick = function () { show('mer'); Mer.open('hkal'); };
        return;
      }
      var main = !u ? Promise.resolve({calendars: [], events: []}) :
        fetch(u + (u.indexOf('?') < 0 ? '?' : '&') + 't=' + NOW()).then(function (r) { return r.json(); }).then(function (j) {
          if (!j || !j.ok || !j.calendars) throw new Error(j && j.error || 'inget svar från kalenderskriptet');
          return j;
        });
      // De egna länkarna (lag, Formel 1 …) via strömproxyn; ett fel i en av dem stoppar inte resten.
      Promise.all([main.catch(function (e) { return {failed: e}; }), KalExtra.load()]).then(function (r) {
        var j = r[0], x = r[1];
        if (j.failed && !x.calendars.length) throw j.failed;
        var all = {calendars: (j.calendars || []).concat(x.calendars), events: (j.events || []).concat(x.events),
          errors: (j.failed ? ['Kalenderskriptet: ' + j.failed.message] : []).concat(x.errors), at: NOW()};
        try { localStorage.setItem(HKAL, JSON.stringify(all)); } catch (e) {}
        drawKal(all);
      }).catch(function (e) {
        var old = read(HKAL, null);
        if (old && old.events) { drawKal(old); el('p', 'hint', box, 'Visar det som hämtades ' + hhmm(old.at) + ' (' + e.message + ').'); return; }
        box.textContent = '';
        kalP.stamp.textContent = 'FEL';
        el('p', 'hint', box, 'Kalendern gick inte att hämta (' + e.message + ').');
      });
    }
    function drawKal(j) {
      var on = hpref('kal.on', null), cals = {}, now = NOW(), box = kalP.body;
      (j.calendars || []).forEach(function (c) { cals[c.id] = c; });
      function isOn(id) { if (on && typeof on === 'object' && (on[id] === true || on[id] === false)) return on[id]; return !cals[id] || !!cals[id].on; }
      function dayMs(s, fb) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]).getTime() : fb; }
      var today = new Date(); today.setHours(0, 0, 0, 0);
      var until = today.getTime() + 7 * 86400000;
      var evs = (j.events || []).filter(function (e) { return isOn(e.cal) && !e.cancelled; }).map(function (e) {
        var st = e.allDay ? dayMs(e.from, e.start) : e.start, en = e.allDay ? dayMs(e.to, e.end) : e.end;
        return {title: String(e.title || '').trim() || 'Namnlöst', start: st, end: en, allDay: !!e.allDay, where: e.where || '',
          cal: cals[e.cal] && cals[e.cal].extra ? cals[e.cal].name : ''};
      }).filter(function (e) { return e.end > (e.allDay ? today.getTime() : now) && e.start < until; })
        .sort(function (a, b) { return a.start - b.start || (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0); });
      box.textContent = '';
      var todays = evs.filter(function (e) { return e.start < today.getTime() + 86400000; }).length;
      kalP.stamp.textContent = todays ? todays + ' IDAG' : 'INGET IDAG';
      if (!evs.length) el('p', 'hint', box, 'Inget i kalendern den närmaste veckan.');
      var day = '', MAX = 8;
      evs.slice(0, MAX).forEach(function (e) {
        var dl = dayLabel(Math.max(e.start, today.getTime()));
        if (dl !== day) { day = dl; el('div', 'jday', box, dl); }
        var live = !e.allDay && e.start <= now && now < e.end;
        var r = el('div', 'jev' + (live ? ' now' : ''), box);
        el('div', 'jt', r, e.allDay ? 'HELDAG' : hhmm(e.start) + '\n' + hhmm(e.end));
        var t = el('div', 'jx', r);
        el('b', '', t, e.title);
        var w = [e.where, e.cal].filter(Boolean).join(' · ');
        var sub = live ? 'Pågår · ' + Math.max(1, Math.round((e.end - now) / 60000)) + ' min kvar' + (w ? ' · ' + w : '') : w;
        if (sub) el('span', '', t, sub);
      });
      if (evs.length > MAX) el('div', 'hint', box, '+ ' + (evs.length - MAX) + ' till den närmaste veckan');
      (j.errors || []).forEach(function (m) { el('p', 'hint', box, m); });
      // Välj vilka kalendrar som syns (som Inställningar → Hemskärm på The Frame), och länken till kalendern själv.
      var acts = el('div', 'kacts', box);
      var v = el('button', 'hbtn wide', acts, 'Välj kalendrar');
      v.onclick = function () { pickCals(j); };
      var b = el('button', 'hbtn wide', acts, 'Öppna kalendern');
      b.onclick = function () {
        if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) location.href = 'calshow:';
        else window.open('https://calendar.google.com/calendar/r', '_blank', 'noopener');
      };
    }

    /**
     * Välj kalendrar: en knapp per kalender i skriptets svar. Valet sparas i 'kal.on' ({id: true/false}) i
     * webb.hemma:fmtv.prefs, samma som TV-vyns Hemma, och följer med valvet (hemma.kal.on) till de andra webbläsarna.
     * En kalender som inte har valts än är på om skriptet säger det.
     */
    function pickCals(j) {
      var b = Sheet.open();
      function isOn(c) { var p = hpref('kal.on', null) || {}; return p[c.id] === true || p[c.id] === false ? p[c.id] : !!c.on; }
      function cur() { var o = read(HKAL, null); return o && o.calendars ? o : j; }
      function redraw() { drawKal(cur()); }
      function toggleRow(list, c) {
        var on = isOn(c), r = el('div', 'rrow' + (on ? '' : ' off'), list);
        el('b', '', r, c.name || c.id);
        if (c.extra) {
          var x = el('button', 'rbtn', r, '✕');
          x.setAttribute('aria-label', 'Ta bort ' + (c.name || 'kalendern'));
          x.onclick = function () {
            if (!confirm('Ta bort ' + (c.name || 'kalendern') + '?')) return;
            KalExtra.remove(c.extraId);
            var o = cur(); o.calendars = o.calendars.filter(function (k) { return k.id !== c.id; });
            o.events = o.events.filter(function (e) { return e.cal !== c.id; });
            try { localStorage.setItem(HKAL, JSON.stringify(o)); } catch (e) {}
            redraw(); paint();
          };
        }
        var t = el('button', 'rbtn eye', r, on ? 'Visas' : 'Dold');
        t.setAttribute('aria-pressed', on ? 'true' : 'false');
        t.setAttribute('aria-label', (on ? 'Dölj ' : 'Visa ') + (c.name || c.id));
        t.onclick = function () {
          var p = {}, cu = hpref('kal.on', null) || {};
          for (var k in cu) if (cu.hasOwnProperty(k)) p[k] = cu[k];
          p[c.id] = !isOn(c);
          setHpref('kal.on', p);
          redraw();   // rutan bakom arket ändras direkt
          paint();
        };
      }
      function paint() {
        b.textContent = '';
        var o = cur(), groups = {}, order = [];
        el('h3', 'rtitle', b, 'Välj kalendrar · Privat');
        el('p', 'hint', b, 'Det du väljer här syns i Hem och i TV-vyns Hemma, och följer med valvet till dina andra enheter. The Frame väljer du på TV:n (Inställningar → Hemskärm).');
        (o.calendars || []).forEach(function (c) {
          var g = c.extra ? (c.grupp || 'Egna') : 'Google-kalendern';
          if (!groups[g]) { groups[g] = []; order.push(g); }
          groups[g].push(c);
        });
        order.sort(function (a, c) { return (a === 'Google-kalendern') - (c === 'Google-kalendern'); });
        order.forEach(function (g) {
          el('div', 'jday', b, g);
          var list = el('div', 'list rlist', b);
          groups[g].forEach(function (c) { toggleRow(list, c); });
        });
        if (!order.length) el('p', 'hint', b, 'Inga kalendrar än.');
        addForm();
        var acts = el('div', 'racts', b);
        var done = el('button', 'btn primary', acts, 'Klar');
        done.onclick = function () {
          Sheet.close();
          redraw();
          if (window.Valv && Valv.on()) Valv.sync();
        };
      }
      /** Lägg till en egen länk (.ics, webcal:// eller ett lags Forza-adress) under en grupp, t.ex. Yuri. */
      function addForm() {
        el('div', 'jday', b, 'Lägg till en kalenderlänk');
        var f = el('div', 'kadd', b);
        var n = el('input', '', f); n.placeholder = 'Namn (t.ex. Fotbollslaget)'; n.autocomplete = 'off';
        var u = el('input', '', f); u.placeholder = 'Länk: .ics, webcal:// eller Forza'; u.inputMode = 'url'; u.autocapitalize = 'off'; u.spellcheck = false;
        var g = el('input', '', f); g.placeholder = 'Grupp'; g.value = 'Yuri'; g.autocomplete = 'off';
        var m = el('p', 'hint', f, 'Länken sparas bara i den här webbläsaren och krypterad i valvet, aldrig i repot. Den hämtas via strömproxyn.');
        var add = el('button', 'btn', f, 'Lägg till');
        add.onclick = function () {
          var r = KalExtra.add({namn: n.value, url: u.value, grupp: g.value});
          if (r.error) { m.textContent = r.error; return; }
          m.textContent = 'Hämtar…';
          kalender();
          setTimeout(function () { paint(); }, 2500);
          if (window.Valv && Valv.on()) Valv.sync();
        };
      }
      paint();
    }

    function renderSys() {
      if (!sys) return;
      var t = HUD.time(), up = Math.floor((NOW() - opened) / 60000), rows = [
        ['DAG', t.doy + ' / ' + t.yearLen],
        ['ÅRET', (t.doy / t.yearLen * 100).toFixed(1).replace('.', ',') + ' %'],
        wx && wx.riseAt ? ['DAGSLJUS', Math.floor((wx.setAt - wx.riseAt) / 3600000) + ' H ' + pad2(Math.round((wx.setAt - wx.riseAt) / 60000) % 60) + ' MIN'] : null,
        wx && wx.riseAt ? ['SOL', hhmm(wx.riseAt) + ' – ' + hhmm(wx.setAt)] : null,
        ['FAVORITER', SHELF.hemma.length + ' APPAR'],
        ['UPPTID', Math.floor(up / 60) + ' H ' + pad2(up % 60) + ' MIN']
      ];
      sys.body.textContent = '';
      rows.forEach(function (r) {
        if (!r) return;
        var x = el('div', 'hrow', sys.body);
        el('span', 'k', x, r[0]);
        el('span', 'v', x, r[1]);
      });
    }

    /** Minuten: siffrorna, cyklerna och veckan (kärnan ritar sig själv). */
    function tick() {
      if (!top) return;
      top.core.start();
      renderSys();
      cyc.paint();
      wk.paint();
      var t = HUD.time();
      HUD.title(wk.panel.name, 'VECKA ' + t.week + '  ::  ' + Math.round(t.weekFrac * 100) + ' %');
      barca(function (d) { drawNodes(top, d, 'hemma'); });
    }
    function leave() { if (top) top.core.stop(); }

    return {draw: draw, tick: tick, leave: leave, palette: function () { if (cyc) { cyc.paint(); wk.paint(); } }};
  })();

  function apps(box, list) {
    (list || window.WEBB_APPAR || []).forEach(function (a) {
      var isIptv = a[2] === 'flik:iptv';
      var x = el(isIptv ? 'button' : 'a', 'app', box);
      if (isIptv) x.onclick = function () { show('iptv'); };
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
    if (icon === 'emblem') el('img', 'em', ri).src = 'ikoner/emblem.png'; else svg(icon, ri);
    var t = el('div', 'rt', r);
    el('b', '', t, title);
    if (sub) el('span', '', t, sub);
    if (value !== undefined) el('div', 'rv', r, value);
    svg(ICON.chev, r);
    r.onclick = onclick;
    return r;
  }

  /** 3D-hjärnan (neural-universe-test.html), på grenens adress så att den alltid är den senaste. */
  function openHjarnan() { location.href = (window.WEBB_home || String)('neural-universe-test.html'); }
  function tvView(flik) { location.href = (window.WEBB_home || String)('index.html') + '?vy=tv#' + flik; }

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

  // MARK: - Spelaren

  var Player = (function () {
    var arr = [], i = 0, opts = {}, hls = null, eng = null, saveAt = 0, video = $('p-video');

    function msg(t) { $('p-msg').textContent = t || ''; }
    function stop() {
      if (eng) { eng.stop(); eng = null; }
      hls = null;
      $('p-ext').hidden = true;
      video.parentNode.classList.remove('ext');
    }
    // MKV på iPhone/iPad: Safari spelar inte MKV, så filen öppnas i VLC (gratis) eller Infuse, som spelar den direkt
    // från IPTV-adressen. Fortsätt från-läget sparas inte där; avsnittet räknas som sett i My TV.
    var APPAR = [
      {namn: 'VLC', url: function (u) { return 'vlc-x-callback://x-callback-url/stream?url=' + encodeURIComponent(u); }},
      {namn: 'Infuse', url: function (u) { return 'infuse://x-callback-url/play?url=' + encodeURIComponent(u); }}
    ];
    function ext(it, url) {
      msg('');
      var box = $('p-ext');
      box.textContent = '';
      var p = document.createElement('p');
      p.textContent = 'Det här är en MKV-fil, som iPhone inte spelar i webbläsaren. Öppna den i VLC eller Infuse.';
      box.appendChild(p);
      var row = document.createElement('div');
      row.className = 'pextrow';
      APPAR.forEach(function (a, n) {
        var b = document.createElement('button');
        b.className = 'pill' + (n ? '' : ' gold');
        b.textContent = 'Öppna i ' + a.namn;
        b.onclick = function () {
          try { Store.watched(it, 0, 0); } catch (e) {}
          var t0 = Date.now();
          location.href = a.url(url);
          setTimeout(function () {
            if (document.hidden || Date.now() - t0 > 2500 || $('player').hidden) return;
            hint.hidden = false;
          }, 1800);
        };
        row.appendChild(b);
      });
      box.appendChild(row);
      var hint = document.createElement('p');
      hint.className = 'pexthint';
      hint.hidden = true;
      hint.innerHTML = 'Öppnades inget? <a href="https://apps.apple.com/app/id650377962" target="_blank" rel="noopener">Hämta VLC gratis i App Store</a>.';
      box.appendChild(hint);
      box.hidden = false;
      video.parentNode.classList.add('ext');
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
      $('p-tracks').hidden = true;
      document.body.style.overflow = '';
      var cb = opts.onClose, it = item();
      opts = {};
      if (cb) cb(it);
    }

    function item() { return arr[i]; }
    function kind() { return (item() && item().kind) || 'live'; }

    function play() {
      var it = item();
      stop();
      msg('Startar…');
      $('p-name').textContent = opts.match ? opts.title : (it.kind === 'episode' ? it.seriesName : it.name || it.title);
      $('p-sub').textContent = opts.match ? it.name : it.kind === 'episode' ? 'S' + it.season + ' · A' + it.n + ' · ' + it.title : it.kind === 'film' ? (it.year || 'Film') : opts.title ? 'Live · ' + opts.title : 'Live';
      $('p-tr').hidden = true;
      $('p-tracks').hidden = true;
      $('p-fav').classList.toggle('on', Store.isFav(it.kind === 'episode' ? {kind: 'series', id: it.series} : it));
      $('p-fav').hidden = it.kind === 'episode';
      $('p-prev').disabled = i <= 0;
      $('p-next').disabled = i >= arr.length - 1;
      info();
      var start = kind() === 'live' ? 0 : Store.position(it);
      if (kind() === 'live') Store.watched(it);
      var url = it.hls || it.url || it.ts, live = kind() === 'live';
      if (/\.mkv(\?|$)/i.test(url) && ios) { ext(it, url); return; }
      video.onloadedmetadata = function () { if (start > 30) { try { video.currentTime = start; } catch (e) {} } if (!hls) setTimeout(prefs, 300); };
      // Safaris egen HLS → hls.js → MPEG-TS (mpegts.js, även iPhone/iPad från iOS 17.1), tills något spelar.
      eng = MobilStrom.play(video, MobilStrom.plan(url, live ? it.ts : '', video), {
        wait: live ? 12000 : 25000, hlsConfig: {maxBufferLength: 30},
        parsed: function (h) { hls = h; h.on(Hls.Events.AUDIO_TRACKS_UPDATED, trButton); h.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, trButton); setTimeout(prefs, 300); },
        ok: function () { msg(''); },
        fail: function (tried) {
          var head = (live ? 'Kanalen gick inte att spela' : 'Det gick inte att spela') + ' (provade ' + tried.join(', ') + ')';
          msg(head + '. Frågar servern…');
          MobilStrom.probe(live ? (it.ts || url) : url, function (why) { if (item() === it && !$('player').hidden) msg(head + ': ' + why); });
        }
      });
    }

    // MARK: Ljud och undertext: valet från kanalens eller filmens sida (opts.pick), annars dina sparade språk (som
    // IPTV-appen). Knappen 🔊 i spelarens list visar spåren när det finns fler än ett ljud eller några undertexter.
    function tracks() {
      var audio = [], subs = [], k, t;
      if (hls) {
        (hls.audioTracks || []).forEach(function (x, n) { audio.push({name: MI.trackName({lang: x.lang, name: x.name}, n), lang: x.lang, on: hls.audioTrack === n, pick: function () { hls.audioTrack = n; }}); });
        (hls.subtitleTracks || []).forEach(function (x, n) { subs.push({name: MI.trackName({lang: x.lang, name: x.name}, n), lang: x.lang, on: hls.subtitleDisplay && hls.subtitleTrack === n, pick: function () { hls.subtitleDisplay = true; hls.subtitleTrack = n; }}); });
        if (subs.length) subs.unshift({name: 'Av', lang: 'off', on: hls.subtitleTrack < 0 || !hls.subtitleDisplay, pick: function () { hls.subtitleTrack = -1; }});
        return {audio: audio, subs: subs};
      }
      var at = video.audioTracks, tt = video.textTracks;
      if (at && at.length) for (k = 0; k < at.length; k++) (function (n) {
        audio.push({name: MI.trackName({lang: at[n].language, name: at[n].label}, n), lang: at[n].language, on: at[n].enabled, pick: function () { for (var j = 0; j < at.length; j++) at[j].enabled = j === n; }});
      })(k);
      var texts = [];
      if (tt) for (k = 0; k < tt.length; k++) if (/subtitles|captions/.test(tt[k].kind)) texts.push(tt[k]);
      texts.forEach(function (x, n) {
        subs.push({name: MI.trackName({lang: x.language, name: x.label}, n), lang: x.language, on: x.mode === 'showing', pick: function () { texts.forEach(function (y) { y.mode = y === x ? 'showing' : 'disabled'; }); }});
      });
      if (subs.length) subs.unshift({name: 'Av', lang: 'off', on: !texts.some(function (y) { return y.mode === 'showing'; }), pick: function () { texts.forEach(function (y) { y.mode = 'disabled'; }); }});
      return {audio: audio, subs: subs};
    }
    function prefs() {
      var t = tracks(), want = Store.tracks(), pk = opts.pick || {}, n;
      var a = pk.audio && pk.audio.lang ? MI.base(pk.audio.lang) : want.audio;
      var sb = pk.sub === 'off' ? 'off' : pk.sub && pk.sub.lang ? MI.base(pk.sub.lang) : want.sub;
      if (a) for (n = 0; n < t.audio.length; n++) if (MI.base(t.audio[n].lang) === a) { if (!t.audio[n].on) t.audio[n].pick(); break; }
      if (sb && t.subs.length) for (n = 0; n < t.subs.length; n++) if (sb === 'off' ? t.subs[n].lang === 'off' : MI.base(t.subs[n].lang) === sb) { if (!t.subs[n].on) t.subs[n].pick(); break; }
      trButton();
    }
    function trButton() { var t = tracks(); $('p-tr').hidden = !(t.audio.length > 1 || t.subs.length > 1); }
    function trMenu() {
      var box = $('p-tracks');
      if (!box.hidden) { box.hidden = true; return; }
      box.textContent = '';
      var t = tracks();
      [['Ljud', t.audio, 'audio'], ['Undertext', t.subs, 'sub']].forEach(function (g) {
        if (g[1].length < 2) return;
        el('div', 'th', box, g[0]);
        g[1].forEach(function (x) {
          var b = el('button', 'tr' + (x.on ? ' on' : ''), box, (x.on ? '✓  ' : '') + x.name);
          b.onclick = function () {
            x.pick();
            var w = Store.tracks();
            w[g[2]] = x.lang === 'off' ? 'off' : MI.base(x.lang);
            Store.tracks(w);
            box.hidden = true;
            setTimeout(trButton, 200);
          };
        });
      });
      box.hidden = false;
    }
    $('p-tr').onclick = trMenu;
    if (video.audioTracks && video.audioTracks.addEventListener) video.audioTracks.addEventListener('addtrack', trButton);
    if (video.textTracks && video.textTracks.addEventListener) video.textTracks.addEventListener('addtrack', trButton);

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
        el('div', 'prog', box).appendChild(document.createTextNode('Matchens kanaler (spanska, engelska, svenska först):'));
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

  // MARK: - HUL:s årshjul (som kontor/arshjul.js): hämtas från årshjulsskriptet med TV-vyns länk 'hul.url'

  var Hul = (function () {
    var CACHE = 'webb.mobil.hul', data = read(CACHE, null), err = '', busy = false, last = 0, subs = [];
    function link() { return String(jpref('hul.url', '') || '').trim(); }
    function emit() { subs.forEach(function (f) { try { f(); } catch (e) {} }); }
    function load(force) {
      var u = link();
      if (!u) { err = 'nolink'; emit(); return; }
      if (busy || (!force && NOW() - last < 60000)) return;
      busy = true; last = NOW();
      fetch(u + (u.indexOf('?') < 0 ? '?' : '&') + 'd=hul&t=' + NOW()).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (j) {
        if (!j || j.error) throw new Error(j && j.error ? String(j.error) : 'tomt svar');
        if (!j.hul || j.hul.v !== 2) throw new Error('svaret är inte från årshjulsskriptet');
        data = {hul: j.hul, at: NOW()}; write(CACHE, data); err = '';
      }).catch(function (e) { err = String(e && e.message || e).slice(0, 120); }).then(function () { busy = false; emit(); });
    }
    return {load: load, on: function (f) { subs.push(f); }, doc: function () { return data && data.hul; }, at: function () { return data && data.at; },
      err: function () { return err; }, link: link};
  })();

  // MARK: - Jobbet (som O.R.T.I. Office på jobbets TV, för telefonen)

  /**
   * Jobbets inställningar ligger där fliken Jobbet (TV-vyn) har dem: webb.jobbet:fmtv.prefs ('kal.url', 'kal.on',
   * 'tomtomKey'), så att de gäller i båda vyerna och kan skickas dit från Connect (Samma inställningar).
   */
  var JP = 'webb.jobbet:fmtv.prefs';
  function jpref(k, d) { var o = read(JP, {}) || {}; return o[k] === undefined || o[k] === null ? d : o[k]; }
  // Hemmas privata kalender (som The Frames): webb.hemma:fmtv.prefs, samma som TV-vyns Hemma och valvets hemma.kal.*.
  var HP = 'webb.hemma:fmtv.prefs', HKAL = 'webb.hemma:fmtv.kalender';
  function hpref(k, d) { var o = read(HP, {}) || {}; return o[k] === undefined || o[k] === null ? d : o[k]; }
  function setHpref(k, v) { var o = read(HP, {}) || {}; if (v === '' || v === null || v === undefined) delete o[k]; else o[k] = v; write(HP, o); }
  function setJpref(k, v) { var o = read(JP, {}) || {}; if (v === '' || v === null || v === undefined) delete o[k]; else o[k] = v; write(JP, o); }
  // Sträckan från android/kontor.js (CONFIG.traffic).
  var ROUTE = {a: {name: 'Palmbladsgatan 8', at: [59.8600155, 17.7018762]}, b: {name: 'Ritargatan 4', at: [59.8731401, 17.6755244]}};

  /**
   * Mission Control (som kontor/uppdrag.js): Påminnelser från iPhonen, via stickans eget ämne i reläet (Mer → Mission
   * Control). Samma format och samma lagring som TV-vyns Jobbet (webb.jobbet:fmtv.office.tasks), så båda visar samma.
   */
  var Mission = (function () {
    var STORE = 'webb.jobbet:fmtv.office.tasks', RELAY = 'https://orti-relay.ynafcop90.workers.dev/', SOON = 4 * 3600000;
    var db = read(STORE, null), es = null, subs = [];
    if (!db || db.v !== 2 || !Array.isArray(db.items)) db = {v: 2, items: [], rev: 0, at: 0, list: ''};
    function clip(s, n) { return String(s || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, n); }
    function yes(v) { return /^(ja|yes|true|1|sant)$/i.test(String(v || '').trim()); }
    function prio(v) { v = String(v || '').trim().toLowerCase(); return /^(hög|high|!!!|1)$/.test(v) ? 1 : /^(låg|low|!|9)$/.test(v) ? 3 : 2; }
    function when(v) { v = String(v || '').trim(); if (!v) return null; var t = Date.parse(v); if (isNaN(t)) t = Date.parse(v.replace(' ', 'T')); return isNaN(t) ? null : t; }
    function hash(s) { var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return 'r' + (h >>> 0).toString(36); }
    function parse(text) {
      var lines = String(text || '').replace(/\r/g, '').split('\n'), items = [], list = '', seen = {};
      for (var i = 0; i < lines.length && items.length < 60; i++) {
        var ln = lines[i].trim();
        if (!ln) continue;
        var f = ln.split(/\s*[¦|\t]\s*/);
        if (/^ORTI$/i.test(f[0])) { list = clip(f[1], 40); continue; }
        var t = clip(f[0], 120);
        if (!t) continue;
        var doing = /#pågår|#pagar|#doing/i.test(t) || /^▶/.test(t);
        t = clip(t.replace(/#pågår|#pagar|#doing/ig, '').replace(/^▶\s*/, ''), 80) || 'Uppdrag';
        var due = when(f[1]), done = yes(f[4]), id = hash(t + '|' + (due || ''));
        while (seen[id]) id += 'x';
        seen[id] = 1;
        items.push({id: id, t: t, p: prio(f[2]), today: yes(f[3]), due: due, s: done ? 'done' : doing ? 'doing' : 'plan', doneAt: done ? when(f[5]) || NOW() : 0, at: 0});
      }
      return items.length || list ? {items: items, list: list} : null;
    }
    function receive(text, at) {
      var r = parse(text);
      if (!r || at < (db.at || 0)) return;
      db = {v: 2, items: r.items, list: r.list || db.list || '', at: at, rev: (db.rev || 0) + 1};
      write(STORE, db);
      subs.forEach(function (f) { f(); });
    }
    // Påminnelserna kommer från iPhonens genväg och jobb-Macens skript. De skickar till ntfy.sh, stickan också till
    // det egna reläet: lyssna på båda (som kontor/uppdrag.js), den senaste listan vinner (receive jämför tiden).
    // Först en hämtning av det senaste (12 timmar bakåt), sedan en öppen anslutning för det som kommer.
    var SOURCES = [RELAY, 'https://ntfy.sh/'], lastTopic = '';
    function handle(m) {
      if (!m || m.event !== 'message') return;
      var at = m.time ? m.time * 1000 : NOW();
      if (m.attachment && /^https:\/\//.test(m.attachment.url || '')) fetch(m.attachment.url).then(function (r) { return r.text(); }).then(function (t) { receive(t, at); }).catch(function () {});
      else receive(m.message, at);
    }
    function listen() {
      var topic = TvNycklar.remTopic();
      if (topic !== lastTopic) stop();
      if (!topic || !window.EventSource || es) return;
      lastTopic = topic;
      es = [];
      SOURCES.forEach(function (base) {
        var c = window.AbortController ? new AbortController() : null;
        if (c) setTimeout(function () { try { c.abort(); } catch (e) {} }, 8000);
        fetch(base + topic + '/json?poll=1&since=12h', {cache: 'no-store', signal: c ? c.signal : undefined}).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
          String(t || '').split('\n').forEach(function (l) { if (!l) return; try { handle(JSON.parse(l)); } catch (e) {} });
        }).catch(function () {});
        try {
          var x = new EventSource(base + topic + '/sse?since=12h');
          x.onmessage = function (e) { try { handle(JSON.parse(e.data)); } catch (er) {} };
          es.push(x);
        } catch (e) {}
      });
    }
    function stop() { if (es) { es.forEach(function (x) { try { x.close(); } catch (e) {} }); es = null; } }
    function status(x, t) {
      if (x.s === 'done') return 'done';
      if (x.due && x.due < t) return 'late';
      if (x.due && x.due - t <= SOON) return 'soon';
      return x.s === 'doing' ? 'doing' : 'plan';
    }
    var ORDER = {late: 0, soon: 1, doing: 2, plan: 3, done: 4};
    function sorted() {
      var t = NOW();
      return db.items.slice().sort(function (a, b) {
        var sa = status(a, t), sb = status(b, t);
        if (sa !== sb) return ORDER[sa] - ORDER[sb];
        if (!!a.today !== !!b.today) return a.today ? -1 : 1;
        if (a.p !== b.p) return a.p - b.p;
        return (a.due || 9e15) - (b.due || 9e15);
      });
    }
    function stats() {
      var t = NOW(), r = {done: 0, doneToday: 0, left: 0, late: 0, doing: 0, prio: 0};
      db.items.forEach(function (x) {
        var s = status(x, t);
        if (s === 'done') { r.done++; if (x.doneAt && sameDay(x.doneAt, t)) r.doneToday++; return; }
        r.left++;
        if (s === 'late') r.late++;
        if (x.s === 'doing') r.doing++;
        if (x.today || x.p === 1) r.prio++;
      });
      return r;
    }
    return {listen: listen, stop: stop, status: status, sorted: sorted, stats: stats, db: function () { return db; },
      on: function (f) { subs.push(f); }, topic: function () { return TvNycklar.remTopic(); }};
  })();

  // MARK: - Jobbet (som fliken Jobbet på TV:n: O.R.T.I. Office i Kontrollrum v5)

  var Jobb = (function () {
    var top = null, plate = null, agendaP = null, missionP = null, timer = 0, tick = 0, events = [], drawWx = null, drawBarcaJ = null, hjulP = null, arP = null;
    var DAY = {start: '07:00', end: '16:00', days: [1, 2, 3, 4, 5]};   // kontor/office.js

    function draw() {
      var v = $('v-jobb');
      v.textContent = '';
      top = hudTop(v, agentRad(), Knappar.list('jobb'), {work: true, music: function () { return window.WebMusik ? WebMusik.levels() : null; }});
      plate = el('div', 'hplate');
      top.core.el.after(plate);

      agendaP = HUD.panel(v, 'AGENDA  ::  IDAG');
      el('div', 'spin', agendaP.body);
      missionP = HUD.panel(v, 'MISSION CONTROL');
      drawWx = wxPanel(v);
      var sp = HUD.panel(v, 'SPOTIFY', {cls: 'hspot'});
      spotify(sp.body);
      traffic(HUD.panel(v, 'TRAFIKEN').body);
      drawBarcaJ = barcaPanel(v);
      hjulP = HUD.panel(v, 'ÅRSHJUL');
      arP = HUD.panel(v, 'HUL-ÄRENDEN');
      hul();
      Hul.load();
      dock(v, 'kontor');
      Rutor.apply('jobb');

      Mission.on(function () { if (missionP) mission(); work(); });
      Mission.listen();
      mission();
      agenda();
      refresh();
      top.core.start();
      clearInterval(timer);
      timer = setInterval(function () {
        if (cur !== 'jobb' || document.hidden) return;
        if (++tick % 10 === 0) agenda(); else nextUp();
        mission();
        work();
        if (tick % 2 === 0) refresh();
      }, 30000);
    }

    function refresh() {
      weather(function (w) { top.core.update(coreWx(w)); drawWx(w); });
      barca(function (d) {
        var today = matchToday(d), m = upcoming(d)[0];
        if (window.OrtiUtseende) OrtiUtseende.matchdag(!!today); else HUD.setBarca(!!today);
        top.label.textContent = today ? 'BARÇA INTELLIGENCE  ·  MATCHDAG  ·  MÉS QUE UN CLUB' : agentRad();
        top.core.update({match: m ? {start: m.start} : null, matchDay: !!today});
        drawNodes(top, d, 'kontor');
        if (drawBarcaJ) drawBarcaJ(d);
      });
      work();
      Hul.load();
    }

    // Årshjulet och HUL-ärendena (som rutorna ÅRSHJUL och HUL-ÄRENDEN i TV-vyns Jobbet)
    var HJUL_URL = 'https://claude.ai/artifact/DKBw7fNRDwkyS4hJQs31BR';
    function hjulBtn(body) {
      var b = el('button', 'hbtn wide', body);
      svg(ICON.arshjul, b); el('span', '', b, 'Öppna årshjulet');
      b.onclick = function () { window.open(HJUL_URL, '_blank', 'noopener'); };
    }
    function hul() {
      if (!hjulP || !arP) return;
      var d = Hul.doc(), e = Hul.err();
      [hjulP, arP].forEach(function (p) { p.body.textContent = ''; });
      if (!d) {
        var msg = e === 'nolink' ? 'Årshjulslänken saknas här. Logga in i valvet eller hämta TV-nycklarna från jobbets TV (Mer → Valvet).'
          : e ? 'Årshjulet kunde inte hämtas: ' + e : 'Hämtar årshjulet…';
        el('p', 'hint', hjulP.body, msg); hjulBtn(hjulP.body);
        el('p', 'hint', arP.body, e ? 'Ärendena kommer från årshjulet.' : 'Hämtar ärendena…');
        return;
      }
      var rings = {}, i;
      (d.rings || []).forEach(function (r, k) { rings[r.id] = {c: r.c || '#7FA6DE', k: k, name: r.name}; });
      var now = new Date(), y = now.getFullYear(), t0 = new Date(y, now.getMonth(), now.getDate());
      function dt(s) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
      function kort(x) { return x.getDate() + '/' + (x.getMonth() + 1); }
      var acts = (d.acts || []).map(function (a) { return {t: a.title || '', f: dt(a.from), to: dt(a.to || a.from), r: rings[a.ring], fast: a.status === 'fast'}; })
        .filter(function (a) { return a.f && a.to && a.r; });
      // Hjulet: månaderna och områdenas ringar för i år, linjen för idag
      var cv = el('canvas', 'hjulc', hjulP.body), W = 260, dpr = window.devicePixelRatio || 1;
      cv.width = W * dpr; cv.height = W * dpr; cv.style.width = W + 'px'; cv.style.height = W + 'px';
      var g = cv.getContext('2d'); g.scale(dpr, dpr);
      var cx = W / 2, cy = W / 2, R0 = 118, n = new Date(y, 1, 29).getMonth() === 1 ? 366 : 365;
      function doy(x) { return Math.round((new Date(x.getFullYear(), x.getMonth(), x.getDate()) - new Date(x.getFullYear(), 0, 1)) / 864e5); }
      function ang(v) { return v / n * Math.PI * 2 - Math.PI / 2; }
      g.lineCap = 'butt';
      for (i = 0; i < 12; i++) {
        g.strokeStyle = 'rgba(172,208,225,' + (now.getMonth() === i ? .8 : i % 2 ? .16 : .28) + ')'; g.lineWidth = 9;
        g.beginPath(); g.arc(cx, cy, R0, ang(doy(new Date(y, i, 1))) + .01, ang(doy(new Date(y, i + 1, 0)) + 1) - .01); g.stroke();
      }
      g.font = '600 8px system-ui'; g.fillStyle = 'rgba(172,208,225,.7)'; g.textAlign = 'center'; g.textBaseline = 'middle';
      'JFMAMJJASOND'.split('').forEach(function (ch, k) { var a = ang(doy(new Date(y, k, 15))); g.fillText(ch, cx + Math.cos(a) * R0, cy + Math.sin(a) * R0); });
      var w = 10;
      (d.rings || []).forEach(function (r, k) {   // spåren
        g.strokeStyle = 'rgba(172,208,225,.07)'; g.lineWidth = w; g.beginPath(); g.arc(cx, cy, R0 - 18 - k * (w + 3), 0, Math.PI * 2); g.stroke();
      });
      acts.forEach(function (a) {
        if (a.f.getFullYear() !== y) return;
        var rr = R0 - 18 - a.r.k * (w + 3);
        g.strokeStyle = a.r.c; g.globalAlpha = a.fast ? 1 : .45; g.lineWidth = w;
        g.beginPath(); g.arc(cx, cy, rr, ang(doy(a.f)) + .004, Math.max(ang(doy(a.to) + 1) - .004, ang(doy(a.f)) + .02)); g.stroke();
        g.globalAlpha = 1;
      });
      var an = ang(doy(now) + .5);
      g.strokeStyle = '#FB923C'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + Math.cos(an) * 30, cy + Math.sin(an) * 30); g.lineTo(cx + Math.cos(an) * (R0 + 6), cy + Math.sin(an) * (R0 + 6)); g.stroke();
      g.fillStyle = '#EBF5FA'; g.font = '300 22px system-ui'; g.fillText(String(y), cx, cy);
      // De närmaste aktiviteterna
      var up = acts.filter(function (a) { return a.to >= t0; }).sort(function (p, q) { return p.f - q.f || p.r.k - q.r.k; });
      el('div', 'jday', hjulP.body, up.length ? 'Närmast' : 'Inget planerat framöver');
      up.slice(0, 5).forEach(function (a) {
        var row = el('div', 'hrow hjr', hjulP.body), on = a.f <= t0;
        var dot = el('i', 'hjd', row); dot.style.background = a.r.c; dot.style.opacity = a.fast ? 1 : .5;
        var tx = el('div', 'hjx', row);
        el('b', '', tx, a.t);
        el('span', on ? 'hjon' : '', tx, (on ? 'PÅGÅR → ' + kort(a.to) : +a.f === +a.to ? kort(a.f) : kort(a.f) + ' – ' + kort(a.to)) + '  ·  ' + a.r.name.toUpperCase());
      });
      hjulBtn(hjulP.body);
      // HUL-ärendena: öppna, viktigast först
      var td = y + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
      var ars = (d.arenden || []).filter(function (a) { return a.status !== 'Klar' && a.status !== 'Avbruten'; })
        .sort(function (p, q) { return (p.prio || 9) - (q.prio || 9) || String(p.dl || '9').localeCompare(String(q.dl || '9')) || String(p.code).localeCompare(String(q.code)); });
      arP.root.querySelector('.hn') && (arP.root.querySelector('.hn').textContent = 'HUL-ÄRENDEN  ::  ' + ars.length + ' ÖPPNA');
      if (!ars.length) el('p', 'hint', arP.body, 'Inga öppna ärenden.');
      ars.slice(0, 6).forEach(function (a) {
        var late = a.dl && a.dl < td, row = el('div', 'hrow hjr' + (late ? ' late' : ''), arP.body);
        el('i', 'hjd bar', row);
        var tx = el('div', 'hjx', row);
        el('b', '', tx, a.code + '  ' + a.title);
        var m = [a.owner ? a.owner.toUpperCase() : 'EJ TILLDELAD', (a.status || 'INGEN STATUS').toUpperCase()];
        if (a.total) m.push(a.done + '/' + a.total);
        if (a.prio) m.push('P' + a.prio);
        if (a.dl) m.push((late ? 'FÖRSENAD ' : 'KLART ') + a.dl.slice(8) + '/' + (+a.dl.slice(5, 7)));
        el('span', late ? 'hjlate' : '', tx, m.join('  ·  '));
      });
      if (ars.length > 6) el('p', 'hint', arP.body, '+ ' + (ars.length - 6) + ' till i årshjulet');
      hjulBtn(arP.body);
    }
    Hul.on(function () { if (cur === 'jobb') hul(); });

    function mins(s) { var m = /^(\d+):(\d+)/.exec(s); return +m[1] * 60 + +m[2]; }
    /** Arbetsdagen (kontor/prestanda.js: ring): förloppet, dagens möten och uppdragen, i kärnan och plattan under. */
    function work() {
      if (!top) return;
      var d = new Date(), a = mins(DAY.start), b = mins(DAY.end), nowMin = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
      plate.textContent = '';
      if (DAY.days.indexOf(d.getDay()) < 0) {
        top.core.update({work: null});
        el('span', 't', plate, 'LEDIG DAG');
        return;
      }
      var ms = NOW(), meetings = [], planned = 0, held = 0;
      events.forEach(function (e) {
        if (e.allDay || !sameDay(e.start, ms)) return;
        planned++;
        if (e.end <= ms) held++;
        var s0 = nowMin + (e.start - ms) / 60000, s1 = nowMin + (e.end - ms) / 60000;
        if (s1 <= a || s0 >= b) return;
        meetings.push({a: (Math.max(a, s0) - a) / (b - a), b: (Math.min(b, s1) - a) / (b - a), st: e.end <= ms ? 'done' : e.start <= ms ? 'now' : 'next'});
      });
      var frac = Math.max(0, Math.min(1, (nowMin - a) / (b - a))), st = Mission.stats();
      top.core.update({work: {start: DAY.start, end: DAY.end, hours: (b - a) / 60, frac: frac, started: nowMin >= a, over: nowMin >= b, meetings: meetings}});
      el('span', 't', plate, nowMin >= b ? 'DAGENS RESULTAT' : 'ARBETSDAG');
      el('b', '', plate, Math.round(frac * 100) + ' %');
      var parts = [];
      if (planned) parts.push('MÖTEN ' + held + '/' + planned);
      parts.push('UPPDRAG ' + st.doneToday + '/' + (st.doneToday + st.left));
      el('span', 's', plate, parts.join('  ·  '));
    }

    function mission() {
      var p = missionP, db = Mission.db(), r = Mission.stats(), t = NOW();
      p.body.textContent = '';
      p.stamp.textContent = (db.at ? (t - db.at > 8 * 3600000 ? 'INAKTUELL ' : '') + hhmm(db.at) : 'VÄNTAR') + '  ·  ' + r.doneToday + ' KLARA';
      var counts = el('div', 'mcount', p.body);
      [[r.prio, 'PRIO', 'prio'], [r.doing, 'PÅGÅR', 'doing'], [r.left, 'KVAR', 'left'], [r.late, 'FÖRSENADE', r.late ? 'late' : 'zero']].forEach(function (c) {
        var b = el('span', c[2], counts);
        el('b', '', b, String(c[0]));
        el('i', '', b, c[1]);
      });
      if (!Mission.topic()) {
        el('p', 'hint', p.body, 'Klistra in stickans adress för Påminnelser (orti-rem-…), så visas samma uppgifter här.');
        var bt = el('button', 'hbtn wide', p.body, 'Lägg in under Mer');
        bt.onclick = function () { show('mer'); Mer.open('rem'); };
        return;
      }
      if (!db.items.length) {
        el('p', 'hint', p.body, db.at ? 'Inga öppna påminnelser' + (db.list ? ' i ' + db.list : '') + '.' : 'Väntar på Påminnelser från iPhonen (Genvägen "O.R.T.I. uppdrag", se O.R.T.I. Connect → Office).');
        return;
      }
      var LABEL = {late: 'FÖRSENAD', soon: 'SNART', doing: 'PÅGÅR', plan: 'PLANERAD', done: 'KLAR'}, shown = 0;
      Mission.sorted().forEach(function (x) {
        var s = Mission.status(x, t);
        if (shown >= 6 || (s === 'done' && !(x.doneAt && sameDay(x.doneAt, t)))) return;
        shown++;
        var row = el('div', 'mtask ' + s + (x.today || x.p === 1 ? ' prio' : ''), p.body);
        el('b', '', row, x.t);
        el('span', '', row, LABEL[s] + (x.due ? '  ·  ' + dayLabel(x.due).toUpperCase() + ' ' + hhmm(x.due) : '') + (x.p === 1 ? '  ·  HÖG' : ''));
      });
      if (r.left > shown) el('div', 'hint', p.body, '+ ' + (r.left - Math.min(r.left, shown)) + ' till');
    }

    function agenda() {
      var u = String(jpref('kal.url', '') || '').trim(), box = agendaP.body;
      if (!u) {
        box.textContent = '';
        agendaP.stamp.textContent = 'SAKNAS';
        el('p', 'hint', box, 'Kalendern är inte kopplad. Samma länk som på jobbets TV (ditt Apps Script med Outlook och Google).');
        var b = el('button', 'hbtn wide', box, 'Lägg in kalenderlänken');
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
      var on = jpref('kal.on', null), cals = {}, now = NOW(), box = agendaP.body;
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
      var todays = events.filter(function (e) { return e.start < today.getTime() + 86400000; });
      agendaP.stamp.textContent = todays.length ? todays.length + (todays.length === 1 ? ' MÖTE' : ' MÖTEN') : 'FRI DAG';
      el('div', 'anext', box).id = 'j-next';
      if (!events.length) { el('p', 'hint', box, 'Inget i kalendern den närmaste veckan.'); nextUp(); work(); return; }
      var day = '';
      events.forEach(function (e) {
        var dl = dayLabel(Math.max(e.start, today.getTime()));
        if (dl !== day) { day = dl; el('div', 'jday', box, dl); }
        var live = !e.allDay && e.start <= now && now < e.end, done = !e.allDay && e.end <= now;
        var r = el('div', 'jev' + (live ? ' now' : '') + (done ? ' done' : ''), box);
        el('div', 'jt', r, e.allDay ? 'HELDAG' : hhmm(e.start) + '\n' + hhmm(e.end));
        var t = el('div', 'jx', r);
        el('b', '', t, e.title);
        var sub = [e.where, e.cal].filter(Boolean).join(' · ');
        if (live) sub = 'Pågår · ' + Math.max(1, Math.round((e.end - now) / 60000)) + ' min kvar' + (sub ? ' · ' + sub : '');
        if (sub) el('span', '', t, sub);
      });
      nextUp();
      work();
    }

    /** Överst i agendan: pågående möte eller nästa, med nedräkning. */
    function nextUp() {
      var n = $('j-next');
      if (!n) return;
      var now = NOW(), live = null, next = null;
      events.forEach(function (e) {
        if (e.allDay) return;
        if (e.start <= now && now < e.end && !live) live = e;
        if (e.start > now && !next) next = e;
      });
      n.textContent = '';
      n.hidden = !live && !next;
      if (live) { el('span', 'ntag f', n, 'PÅGÅR'); el('b', '', n, live.title); el('span', 's', n, Math.max(1, Math.round((live.end - now) / 60000)) + ' MIN KVAR'); }
      else if (next) {
        var m = Math.round((next.start - now) / 60000);
        el('span', 'ntag o', n, 'NÄSTA');
        el('b', '', n, next.title);
        el('span', 's', n, m < 60 ? 'OM ' + m + ' MIN' : (dayLabel(next.start) + ' ' + hhmm(next.start)).toUpperCase());
      }
    }
    // Spotify-rutan som på stickan (kontor/spotify.js), från Spotifys Web API (spotify-web.js): det som spelas på
    // kontot, var det än spelas, med paus/spela och byt låt.
    var spOff = null, spTick = 0, spAt = null;
    function spotify(parent) {
      spAt = parent;
      if (spOff) { spOff(); spOff = null; }
      clearInterval(spTick);
      parent.textContent = '';
      if (!WebSpotify.connected()) {
        el('p', 'hint', parent, 'Visar det som spelas på ditt Spotify-konto, på stickan, mobilen eller datorn.');
        var b0 = el('button', 'hbtn wide', parent, WebSpotify.configured() ? 'Logga in på Spotify' : 'Koppla Spotify');
        b0.onclick = function () { if (WebSpotify.configured()) WebSpotify.login(location.href); else { show('mer'); Mer.open('spotify'); } };
        return;
      }
      var c = el('div', 'spcard', parent);
      function paint(st) {
        st = WebSpotify.state();
        c.textContent = '';
        if (!st.active) {
          el('div', 'spidle', c, WebSpotify.error() || 'Inget spelas just nu.');
          return;
        }
        var top = el('div', 'sptop', c), art = el('div', 'spart', top);
        if (WebSpotify.cover()) img(WebSpotify.cover(), art);
        var info = el('div', 'spinfo', top);
        el('div', 'sphead', info, (st.playing ? 'Spelar' : 'Pausad') + (st.device ? ' · ' + st.device : ''));
        el('b', '', info, st.title);
        el('span', '', info, st.artist || st.album);
        if (st.duration > 0) {
          var bar = el('div', 'spbar', c), f = el('i', '', bar);
          f.style.width = Math.min(100, 100 * st.position / st.duration) + '%';
        }
        var ctl = el('div', 'spctl', c);
        [['prev', 'previous', 'Förra'], [st.playing ? 'pause' : 'play', 'toggle', st.playing ? 'Pausa' : 'Spela'], ['next', 'next', 'Nästa']].forEach(function (x) {
          var b = el('button', x[1] === 'toggle' ? 'main' : '', ctl);
          svg(ICON[x[0]], b);
          b.setAttribute('aria-label', x[2]);
          b.onclick = function () { WebSpotify.control(x[1]); setTimeout(function () { paint(); }, 50); };
        });
        if (WebSpotify.error()) el('div', 'spidle', c, WebSpotify.error());
        // Animationen (webb/musik.js): staplarna följer samma nivåer som ringen runt kärnan; knappen slår på takten.
        if (window.WebMusik && st.playing) {
          var mrow = el('div', 'spmus', c), eq = el('span', 'speq', mrow);
          for (var q = 0; q < 5; q++) el('i', '', eq);
          var mb = el('button', 'spmic' + (WebMusik.options().mic ? ' on' : ''), mrow, WebMusik.label());
          mb.onclick = function () { mb.textContent = 'Frågar om mikrofonen…'; WebMusik.toggleMic().then(function () { paint(); }); };
          eqLoop(eq);
        }
      }
      var eqRaf = 0;
      function eqLoop(eq) {
        cancelAnimationFrame(eqRaf);
        var bars = eq.querySelectorAll('i'), pick = [1, 4, 8, 13, 18], sm = [0, 0, 0, 0, 0];
        (function f() {
          if (!eq.isConnected || document.hidden) return;
          var x = WebMusik.levels();
          for (var j = 0; j < 5; j++) {
            var v = x ? x.b[pick[j]] || 0 : 0;
            sm[j] += (v - sm[j]) * (v > sm[j] ? 0.55 : 0.2);
            bars[j].style.height = Math.round(3 + 17 * sm[j]) + 'px';
          }
          eqRaf = requestAnimationFrame(f);
        })();
      }
      paint();
      spOff = WebSpotify.use(function () { if (c.isConnected) paint(); });
      spTick = setInterval(function () { if (c.isConnected && cur === 'jobb') paint(); }, 1000);
    }
    function leave() { if (spOff) { spOff(); spOff = null; } clearInterval(spTick); if (top) top.core.stop(); Mission.stop(); }
    function again() { if (spAt && spAt.isConnected) spotify(spAt); if (top) { top.core.start(); refresh(); } Mission.listen(); }

    function traffic(parent) {
      var key = String(jpref('tomtomKey', '') || '').trim();
      if (!key) {
        el('p', 'hint', parent, 'Restiden mellan ' + ROUTE.a.name + ' och ' + ROUTE.b.name + ' kräver TomTom-nyckeln (samma som på jobbets TV).');
        var b = el('button', 'hbtn wide', parent, 'Lägg in TomTom-nyckeln');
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

    return {draw: draw, leave: leave, again: again};
  })();

  // MARK: - Ark (film, serie, sökträff)

  /**
   * Arket (film, serie, inställningar, Garage …). Tillbaka överst går ett steg bakåt: ett ark som öppnas med
   * Sheet.open(visaIgen) kommer ihåg vägen dit, så Tillbaka öppnar föregående ark (eller stänger det sista).
   * Flikraden syns alltid under arket, och en flik stänger det.
   */
  var Sheet = (function () {
    var stack = [];
    function chrome() {
      $('s-back').querySelector('span').textContent = stack.length > 1 ? 'Tillbaka' : 'Stäng';
      $('s-x').hidden = stack.length <= 1;
    }
    function open(again) {
      var b = $('s-body'); b.textContent = ''; b.className = '';
      if ($('sheet').hidden) stack = [];
      stack.push(typeof again === 'function' ? again : null);
      $('sheet').hidden = false; $('sheet').firstChild.scrollTop = 0;
      chrome();
      return b;
    }
    function close() { stack = []; $('sheet').hidden = true; }
    function back() {
      stack.pop();
      while (stack.length && !stack[stack.length - 1]) stack.pop();
      var prev = stack.pop();
      if (prev) prev(); else close();
    }
    /** Tar bort det översta steget utan att visa något (när ett ark ritas om med sig självt). */
    function pop() { stack.pop(); }
    return {open: open, close: close, back: back, pop: pop};
  })();
  $('sheet').addEventListener('click', function (e) { if (e.target === $('sheet')) Sheet.close(); });
  $('s-back').onclick = function () { Sheet.back(); };
  $('s-x').onclick = function () { Sheet.close(); };

  function header(body, title, sub, poster, backdrop) {
    var bk = el('div', 'sback', body);
    if (backdrop) bk.style.backgroundImage = 'url("' + backdrop.replace(/"/g, '') + '")';
    var h = el('div', 'shead', body), pic = el('div', 'pic', h);
    if (poster) img(poster, pic);
    var t = el('div', '', h);
    el('h3', '', t, title);
    if (sub) el('span', '', t, sub);
  }

  // Filmer och serier öppnas på samma sida som i IPTV (mobil-iptv.js).
  function openFilm(f) { MI.openDetail(f); }
  function openSeries(x) { MI.openDetail(x); }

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
        b.onclick = function () { Sheet.close(); if (tv) openSeries(hit); else openFilm(hit); };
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

      // Utseende först: tema, ljust/mörkt, rörelse, skärmsläckare och intro (webb/utseende-vy.js)
      if (window.OrtiUtseendeVy) {
        el('h2', 'sec', v, 'Utseende');
        var ul = el('div', 'list', v);
        var us = OrtiUtseende.state();
        var ur = row(ul, '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 0 0 17z" fill="currentColor" stroke="none"/>', 'Tema och färgläge', 'O.R.T.I. ' + OrtiTeman.hamta(us.cfg.tema).namn + ', S.E.L.M.A ' + OrtiTeman.hamta(us.cfg.temaJobb || 'selma').namn + ', Garage ' + OrtiTeman.hamta(us.cfg.temaGarage || us.cfg.tema).namn, function () {
          OrtiUtseendeVy.open({sheet: Sheet, toast: toast, el: el, svg: svg, ICON: ICON, after: function () { drawn.mer = false; },
            prata: function () { Sheet.close(); prataMed(window.OrtiAgent ? OrtiAgent.valt() : 'orti'); }});
        });
      }

      // Agenten: vem som svarar i Connects flik O.R.T.I. (agent.js, data/orti-agenter.js)
      if (window.OrtiAgent) {
        el('h2', 'sec', v, 'Agent');
        var al = el('div', 'list', v), ad = OrtiAgent.def();
        var ar = row(al, 'emblem', 'Agenterna', 'Hemma O.R.T.I., på Jobbet S.E.L.M.A', function () {
          var body = Sheet.open();
          el('h2', 'sec', body, 'Agenterna').style.marginTop = '0';
          OrtiAgent.picker(body, {prata: function () { Sheet.close(); prataMed(OrtiAgent.valt()); }});
          drawn.mer = false;
        });
        var ari = ar.querySelector('.ri img');
        if (ari) ari.src = ad.id === 'orti' ? 'ikoner/emblem.png' : OrtiAgent.src(ad.ikon);
      }

      valvSection(v);
      tvKeysSection(v);

      el('h2', 'sec', v, 'Som på TV:n');
      var l = el('div', 'list', v);
      row(l, ICON.tv, 'Hemma', 'Hela TV-hemskärmen (liggande)', function () { tvView('hemma'); });
      row(l, ICON.work, 'Jobbet', 'O.R.T.I. Office v5', function () { tvView('jobbet'); });
      row(l, ICON.tv, 'Paddan', 'O.R.T.I. Hem som på plattan: styr huset (liggande)', function () { tvView('paddan'); });
      // Bilder till Paddans skärmsläckare (tools/paddan-bilder, 2026-12-18): webbappens sida för att välja bilder i telefonen.
      row(l, ICON.tv, 'Bilder till Paddan', 'Välj bilder i telefonen till skärmsläckaren', function () {
        var u = '';
        try { u = String((JSON.parse(localStorage.getItem('webb.hemma:fmtv.prefs')) || {})['bilder.url'] || ''); } catch (e) { u = ''; }
        if (!/^https:\/\/script\.google\.com\//.test(u)) { toast('Paddan-bilder finns inte i valvet än. Synka valvet först.'); return; }
        window.open(u + (u.indexOf('?') >= 0 ? '&' : '?') + 'a=ladda', '_blank');
      });
      row(l, ICON.live, 'IPTV-appen', 'Som på TV:n, med fjärrkontrollens knappar (liggande)', function () { tvView('iptv'); });

      el('h2', 'sec', v, 'Rutorna');
      var ru = el('div', 'list', v);
      row(ru, ICON.tv, 'Ordna knappar och rutor i Hem', 'Vilka knappar överst, ordningen och vilka rutor som syns', function () { show('hem'); Rutor.open('hem'); });
      row(ru, ICON.work, 'Ordna knappar och rutor i Jobbet', 'Vilka knappar överst, ordningen och vilka rutor som syns', function () { show('jobb'); Rutor.open('jobb'); });
      row(ru, ICON.sort, 'Ordna rutorna i Garage', 'Ordningen och vilka som syns', function () { show('bil'); Rutor.open('bil'); });

      el('h2', 'sec', v, 'O.R.T.I.');
      var o = el('div', 'list', v);
      row(o, 'emblem', 'O.R.T.I. Connect', 'Styr TV:arna, sök och prata med O.R.T.I.', openConnect);
      row(o, ICON.budget, 'Hushållsbudget', 'Privat, krypterad i valvet', function () { show('budget'); });
      row(o, '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>', 'Hemma i 3D', 'Tänd, dimra och färga lamporna i en levande modell av hemmet', function () { location.href = (window.WEBB_home || String)('hemma3d.html'); });
      row(o, ICON.home, 'Huset', 'Möbler, rum, enheter, väggar och dörrar i Paddans planritning', function () { location.href = (window.WEBB_home || String)('huset.html'); });
      if (window.FjarrHA) row(o, ICON.fjarr, 'Fjärrkontroll', 'TV:arna hemma via Home Assistant: pilar, OK, volym, källor', function () { FjarrHA.open(); });
      row(o, ICON.lista, 'Hemmalistan', 'Inköpslistan, det vi har hemma och butikernas priser', openHemmalistan);
      row(o, '<path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10z"/><path d="M13.5 7.5l3 3"/><path d="M18 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>', 'O.R.T.I. Studio', 'Prova ändringar och skapa en prompt till Claude', function () {
        location.href = (window.WEBB_home || String)('studio.html');
      });
      if (window.OrtiFraga) row(o, '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-7l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"/><path d="M8 10h8M8 13h5"/>', 'Fråga AI:n hemma', 'Skriv en fråga, Mac minin svarar. Inget lämnar huset', function () { OrtiFraga.open(); });
      // 3D-hjärnan (Yuri 2026-12-28): börjar vid ugglan; trycket på ugglan eller hjärnan i Hem öppnar samma sida.
      row(o, ICON.hjarna, 'O.R.T.I.:s hjärna', 'Hela O.R.T.I. i 3D: flyg in genom ugglan och res mellan solsystemen', openHjarnan);
      // Roadmapen (Yuri 2026-12-20): ORTI 3.0 med projektstatus i hjärnan (orti3-status.json); 2.0 ligger kvar som historik.
      row(o, '<path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5"/><path d="M15 6.5V20"/>', 'O.R.T.I. Roadmap', 'ORTI 3.0: var vi är, vad som är kvar och processen', function () {
        location.href = (window.WEBB_home || String)('neural-universe-test.html?orti3=karta');
      });
      row(o, '<path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z"/><path d="M9 4v13.5"/><path d="M15 6.5V20"/>', 'Roadmap 2.0 (historik)', 'Den gamla planen för O.R.T.I. 2.0', function () {
        location.href = (window.WEBB_home || String)('roadmap.html');
      });
      row(o, ICON.sync, 'Starta om', 'Laddar om My TV med den senaste koden', restart);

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
      editRow(s, 'hkal', ICON.cal, 'Kalenderlänk (Hemma, privat)', function () { return hpref('kal.url', '') ? 'inlagd' : 'saknas'; },
        'https://script.google.com/macros/s/…/exec', function () { return hpref('kal.url', ''); }, function (val, msg, done) {
          if (val && !/^https:\/\//.test(val)) { msg('Länken ska börja med https://.', 'err'); return; }
          setHpref('kal.url', val); drawn.hem = false; msg(val ? 'Sparad.' : 'Borttagen.', 'ok');
          if (window.Valv && Valv.on()) Valv.sync();
          done();
        });
      editRow(s, 'kal', ICON.work, 'Kalenderlänk (Jobbet)', function () { return jpref('kal.url', '') ? 'inlagd' : 'saknas'; },
        'https://script.google.com/macros/s/…/exec', function () { return jpref('kal.url', ''); }, function (val, msg, done) {
          if (val && !/^https:\/\//.test(val)) { msg('Länken ska börja med https://.', 'err'); return; }
          setJpref('kal.url', val); drawn.jobb = false; msg(val ? 'Sparad.' : 'Borttagen.', 'ok'); done();
        });
      editRow(s, 'spotify', ICON.music, 'Spotify (Client ID)', function () { return WebSpotify.connected() ? 'inloggad' : WebSpotify.configured() ? 'inte inloggad' : 'saknas'; },
        'Client ID från developer.spotify.com (32 tecken)', function () { return WebSpotify.clientId(); }, function (val, msg, done) {
          if (val && !/^[0-9a-f]{32}$/i.test(val)) { msg('Client ID är 32 tecken (0–9, a–f), från Spotify-appens Settings.', 'err'); return; }
          WebSpotify.setClientId(val);
          if (!val) { msg('Borttagen.', 'ok'); done(); return; }
          msg('Sparad. Loggar in på Spotify…', 'ok'); done();
          setTimeout(function () { WebSpotify.login(location.href.replace(/#.*$/, '') + '#jobb'); }, 700);
        });
      el('p', 'hint', s.lastChild, 'Spotify-appen: developer.spotify.com/dashboard → Create app → Redirect URI ' + WebSpotify.redirect() + ' → Web API. Ditt konto behöver Premium.');
      if (WebSpotify.connected()) row(s, ICON.music, 'Logga ut från Spotify', 'Bara i den här webbläsaren', function () { WebSpotify.logout(); drawn.mer = false; drawn.jobb = false; show('mer'); });
      editRow(s, 'rem', ICON.work, 'Mission Control (Jobbet)', function () { return TvNycklar.remTopic() ? 'inlagd' : 'saknas'; },
        'Adressen stickan visar: …/orti-rem-…', function () { return TvNycklar.remTopic(); }, function (val, msg, done) {
          var t = TvNycklar.setRemTopic(val);
          if (t === null) { msg('Hittar inget orti-rem-… i det du klistrade in. Kopiera hela raden som stickan visar.', 'err'); return; }
          msg(t ? 'Sparad. Jobbet visar nu stickans uppgifter.' : 'Borttagen.', 'ok'); done();
          Mission.listen();
        });
      editRow(s, 'tomtom', ICON.key, 'TomTom-nyckel (Jobbet)', function () { return jpref('tomtomKey', '') ? '•••• ' + String(jpref('tomtomKey', '')).slice(-4) : 'saknas'; },
        'Nyckel från developer.tomtom.com', function () { return jpref('tomtomKey', ''); }, function (val, msg, done) {
          setJpref('tomtomKey', val); drawn.jobb = false; msg(val ? 'Sparad.' : 'Borttagen.', 'ok'); done();
        });
      row(s, ICON.sync, 'Uppdatera kanallistan', 'Hämtar listan från IPTV-servern igen', function () {
        if (!iptvReady()) { toast('Lägg in IPTV-länken och strömproxyn först.'); return; }
        toast('Hämtar kanallistan…');
        LIVE = null;
        channels(function (err, list) { toast(err ? 'Gick inte: ' + err.message : list.length + ' kanaler.'); MI.reset(); }, true);
      });
      // Hej ORTI (hejorti.js, 2026-12-10): telefonen hör väckordet medan My TV syns, som Paddan.
      if (window.HejOrti) {
        var hej = row(s, ICON.mic, 'Hej ORTI', 'Lyssnar efter väckordet medan My TV är öppen', function () {
          if (!HejOrti.on() && !HejOrti.haReady()) { toast('Lägg in Home Assistant utifrån (Nabu Casa-adressen) först.'); return; }
          HejOrti.set(!HejOrti.on());
        }, HejOrti.label());
        HejOrti.onChange(function () { var v = hej.querySelector('.rv'); if (v) v.textContent = HejOrti.label(); });
        editRow(s, 'hassfjarr', ICON.link, 'Home Assistant utifrån', function () { return HejOrti.fjarr() ? 'inlagd' : 'saknas'; },
          'https://….ui.nabu.casa', function () { return HejOrti.fjarr(); }, function (val, msg, done) {
            if (!HejOrti.setFjarr(val)) { msg('Adressen ska börja med https:// (Nabu Casa: Inställningar → Home Assistant Cloud → Fjärråtkomst).', 'err'); return; }
            msg(val ? 'Sparad. Token är samma som TV:arna har i valvet.' : 'Borttagen.', 'ok'); done();
          });
      }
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
      LIVE = null; GROUPS = null; useAt = ''; MI.reset();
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

    return {draw: draw, saveIptv: saveIptv, open: function (id) { if (!drawn.mer) show('mer'); setTimeout(function () { if (edits[id]) edits[id](true); }, 30); }};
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
      row(card, ICON.key, 'Valvet och kopplingar', 'Vilka nycklar som finns, alla kopplingar och konton, och TV:arna', function () {
        location.href = (window.WEBB_home || String)('valvet.html');
      });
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

  /**
   * O.R.T.I. Connect inbyggd som en flik (connect-ram.html: phone/ i en ram, samma adress och samma kopplingar som förut,
   * med webb/lokal.js så att den pratar direkt med webbens flikar i samma webbläsare).
   * Connects egna flikar flyttas upp under TV-väljaren och loggan överst tas bort, så att My TV:s flikrad är den enda
   * längst ner: webb/connect-inbyggd.css läggs in i ramen (samma ursprung). Laddaren skriver om sidan när appen har
   * hämtats, så ramen kollas tills appen finns och lagret sitter på plats. Inget i phone/ ändras för webbens skull.
   */
  var Inbyggd = (function () {
    var f = $('c-frame'), timer = 0, CSS = new URL('connect-inbyggd.css', location.href).href;
    function fit(doc) {
      var top = doc.getElementById('top'), nav = doc.getElementById('nav');
      if (!top || !nav) return;
      if (doc.body.classList.contains('desk')) { nav.style.top = ''; return; }   // datorläget: Connects meny till vänster
      var h = top.offsetHeight;
      nav.style.top = h + 'px';
      doc.documentElement.style.setProperty('--top-real', (h + nav.offsetHeight) + 'px');
    }
    var wantTab = '', wantTries = 0;
    function check() {
      var doc = null;
      try { doc = f.contentDocument; } catch (e) { return; }
      if (!doc || !doc.getElementById('nav')) return;
      // Assistentknappen: Connects flik O.R.T.I. Klickas tills Connect har tagit emot det (connect.js kan starta efter #nav).
      if (wantTab) {
        var tb = doc.querySelector('#nav [data-tab="' + wantTab + '"]');
        if (!tb || tb.classList.contains('on') || ++wantTries > 25) { wantTab = ''; wantTries = 0; }
        else tb.click();
      }
      if (window.OrtiUtseende && window.OrtiTemaRam) OrtiTemaRam(doc);
      if (!doc.getElementById('webb-inbyggd')) {
        var l = doc.createElement('link');
        l.id = 'webb-inbyggd'; l.rel = 'stylesheet'; l.href = CSS;
        l.onload = function () { fit(doc); };
        doc.head.appendChild(l);
        doc.documentElement.classList.add('inbyggd');
      }
      fit(doc);
    }
    function load(hash) {
      if (typeof hash === 'string' && hash) f.src = 'connect-ram.html' + hash;
      else if (!f.getAttribute('src')) f.src = 'connect-ram.html';
    }
    var stale = false, picked = false;
    return {
      load: load,
      wantTab: function (t) { wantTab = t; wantTries = 0; },
      start: function () {
        // Den TV som är på (anmält sig nyss, webben också) väljs om den valda inte är det. Bara en gång varje gång
        // fliken öppnas: start() körs också när ramen laddats, och Connect väljer sin standard-TV igen när den startar.
        // Utan spärren laddades ramen om i en evig slinga (ca 14 gånger i sekunden), och Safari på iPhone kraschade.
        if (window.ConnectWebb && !picked && ConnectWebb.select() && f.getAttribute('src')) { stale = true; picked = true; }
        if (stale && f.getAttribute('src')) { stale = false; f.src = f.src; }
        load(); check(); clearInterval(timer); timer = setInterval(check, 400);
      },
      stop: function () { clearInterval(timer); picked = false; },
      /** Connects lista ändrades utanför (valvet): ramen läses om nästa gång fliken visas, eller nu om den inte syns. */
      changed: function () { if (!f.getAttribute('src')) return; if (cur === 'connect') stale = true; else f.src = f.src; }
    };
  })();
  $('c-frame').addEventListener('load', function () { setTimeout(function () { if (cur === 'connect') Inbyggd.start(); }, 50); });
  // Webben är alltid kopplad i Connect, och Connects TV:ar följer med valvet (connect-webb.js). TV:arna som anmäler
  // sig läggs till direkt.
  if (window.ConnectWebb) {
    ConnectWebb.ensure();
    setTimeout(function () {
      ConnectWebb.listen(function () { if (window.Valv && Valv.on()) Valv.sync(); Inbyggd.changed(); });
    }, 1500);
  }
  var connectIntro = false;   // O.R.T.I.-introt första gången Connect öppnas (intro.js; ramen hoppar över sitt eget)
  /**
   * Starta om (som knappen sist i raden på TV:arna hemma, tv/home.js): laddar om My TV. Den sparade commiten glöms
   * först, så att pin.js frågar GitHub och den senaste koden laddas direkt, inte först efter en minut.
   */
  /** Hemmalistan (egen app i Lovable, https://hemmalistan.lovable.app): familjens inköpslista och det vi har hemma. Öppnas i en egen flik,
   *  eftersom den har egen inloggning och kan läggas på hemskärmen som egen app. Kopplingen: kopplingar.json "hemmalistan". */
  var HEMMALISTAN_URL = 'https://hemmalistan.lovable.app';
  function openHemmalistan() {
    var w = null;
    try { w = window.open(HEMMALISTAN_URL, '_blank'); if (w) w.opener = null; } catch (e) {}
    if (!w) location.href = HEMMALISTAN_URL;
  }

  function restart() {
    toast('Startar om…');
    try {
      for (var i = localStorage.length - 1; i >= 0; i--) {
        var k = localStorage.key(i);
        if (k && k.indexOf('webb.pin.') === 0 && k !== 'webb.pin.test') localStorage.removeItem(k);
      }
    } catch (e) {}
    setTimeout(function () { location.reload(); }, 400);
  }

  /**
   * Egna kalenderlänkar i den privata kalendern (Yuri 2026-12-03: Formel 1, lagens kalendrar …): .ics/webcal-länkar och
   * ett lags matcher från Forza. Ligger i webb.hemma:fmtv.prefs 'kal.extra' = [{id, namn, url, grupp}] och följer med
   * valvet (hemma.kal.extra), aldrig i repot. Hämtas via strömproxyn (sajterna skickar inga CORS-huvuden) och läses
   * med webb/ics.js. Kalendrarna heter 'x:<id>' i 'kal.on' och visas under sin grupp i Välj kalendrar.
   */
  var KalExtra = (function () {
    var DAYS = 14;
    function list() { var a = hpref('kal.extra', null); return Array.isArray(a) ? a : []; }
    function save(a) { setHpref('kal.extra', a.length ? a : null); }
    function norm(u) { return String(u || '').trim().replace(/^webcals?:\/\//i, 'https://'); }
    function add(o) {
      var u = norm(o.url);
      if (!/^https?:\/\/[^\s]+$/i.test(u)) return {error: 'Länken ska börja med https://, http:// eller webcal://.'};
      var a = list();
      if (a.some(function (x) { return norm(x.url) === u; })) return {error: 'Den länken finns redan.'};
      var id = 'k' + NOW().toString(36) + Math.random().toString(36).slice(2, 5);
      a.push({id: id, namn: String(o.namn || '').trim(), url: u, grupp: String(o.grupp || '').trim() || 'Yuri'});
      save(a);
      return {id: id};
    }
    function remove(id) {
      save(list().filter(function (x) { return x.id !== id; }));
      var p = hpref('kal.on', null);
      if (p && p['x:' + id] !== undefined) { delete p['x:' + id]; setHpref('kal.on', p); }
    }
    function via(u) {
      var s = read('webb.strom', null);
      if (!s || !s.url || !s.secret) return null;
      var a = new URL(u);
      return s.url.replace(/\/+$/, '') + '/' + encodeURIComponent(s.secret) + '/' + a.protocol.replace(':', '') + '/' + a.host + a.pathname + a.search;
    }
    function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return 'Kalender'; } }

    /** Forza: lagets matcher (JSON). Formatet är inte dokumenterat, så matcherna letas upp: objekt med en tid och två lag. */
    function forza(j, from, to) {
      var out = [], teams = {};
      function nm(t) { return !t ? '' : typeof t === 'string' ? t : t.name || t.short_name || t.shortName || t.display_name || ''; }
      function when(o) {
        var keys = ['kickoff_at', 'kickoffAt', 'kickoff', 'kick_off', 'start_time', 'startTime', 'starts_at', 'start', 'date', 'match_time', 'scheduled_at', 'time'];
        for (var i = 0; i < keys.length; i++) {
          var v = o[keys[i]];
          if (v === undefined || v === null || v === '') continue;
          if (typeof v === 'number') return v < 1e12 ? v * 1000 : v;
          var t = Date.parse(v);
          if (!isNaN(t)) return t;
        }
        return null;
      }
      (function walk(o, depth) {
        if (!o || typeof o !== 'object' || depth > 6) return;
        if (Array.isArray(o)) { o.forEach(function (x) { walk(x, depth + 1); }); return; }
        var h = nm(o.home_team || o.homeTeam || o.home), a = nm(o.away_team || o.awayTeam || o.away), t = when(o);
        if (h && a && t) {
          teams[h] = (teams[h] || 0) + 1; teams[a] = (teams[a] || 0) + 1;
          if (t + 2 * 3600000 > from && t < to) {
            var tour = o.tournament || o.competition || o.league || {};
            out.push({title: h + ' – ' + a, where: nm(tour) || (o.venue && nm(o.venue)) || '', start: t, end: t + 2 * 3600000, allDay: false,
              cancelled: /postpon|cancel/i.test(String(o.status || o.match_status || ''))});
          }
          return;
        }
        Object.keys(o).forEach(function (k) { walk(o[k], depth + 1); });
      })(j, 0);
      var best = '', n = 0;
      Object.keys(teams).forEach(function (k) { if (teams[k] > n) { n = teams[k]; best = k; } });
      return {events: out, name: best};
    }

    /** Hämtar alla länkar: {calendars, events, errors}. */
    function load() {
      var a = list(), today = new Date();
      today.setHours(0, 0, 0, 0);
      var from = today.getTime(), to = from + DAYS * 86400000;
      if (!a.length) return Promise.resolve({calendars: [], events: [], errors: []});
      return Promise.all(a.map(function (x) {
        var id = 'x:' + x.id, cal = {id: id, name: x.namn || host(x.url), on: true, extra: true, extraId: x.id, grupp: x.grupp || 'Yuri'};
        var p = via(x.url);
        if (!p) return {cal: cal, events: [], error: (cal.name) + ': strömproxyn behövs (Mer → Strömproxy).'};
        return fetch(p, {cache: 'no-store'}).then(function (r) {
          if (!r.ok) throw new Error('svarade ' + r.status);
          return r.text();
        }).then(function (t) {
          var evs;
          if (t.indexOf('BEGIN:VCALENDAR') >= 0) {
            evs = IcsWeb.events(t, from, to);
            if (!x.namn) cal.name = IcsWeb.name(t) || cal.name;
          } else {
            var j;
            try { j = JSON.parse(t); } catch (e) { throw new Error('länken gav ingen kalender'); }
            var f = forza(j, from, to);
            if (!f.name && !f.events.length) throw new Error('hittade inga matcher i svaret');
            evs = f.events;
            if (!x.namn && f.name) cal.name = f.name;
          }
          evs.forEach(function (e) { e.cal = id; });
          return {cal: cal, events: evs};
        }).catch(function (e) { return {cal: cal, events: [], error: cal.name + ': ' + e.message}; });
      })).then(function (rs) {
        var out = {calendars: [], events: [], errors: []};
        rs.forEach(function (r) { out.calendars.push(r.cal); out.events = out.events.concat(r.events); if (r.error) out.errors.push(r.error); });
        return out;
      });
    }

    /**
     * Länkar från en länk i chatten: mobil.html#kalendrar=<base64url av [{namn, url, grupp}]>. Delen efter # skickas
     * aldrig till någon server; länkarna läggs in här och i valvet, och adressen blir #hem igen.
     */
    function fromHash() {
      var m = /^#kalendrar=([A-Za-z0-9_\-]+)/.exec(location.hash || '');
      if (!m) return false;
      history.replaceState(null, '', '#hem');
      var arr;
      try {
        var b = m[1].replace(/-/g, '+').replace(/_/g, '/');
        while (b.length % 4) b += '=';
        arr = JSON.parse(decodeURIComponent(escape(atob(b))));
      } catch (e) { toast('Kalenderlänken gick inte att läsa.'); return false; }
      var n = 0, g = '';
      (Array.isArray(arr) ? arr : []).forEach(function (o) { if (!add(o).error) { n++; g = o.grupp || 'Yuri'; } });
      toast(n ? n + (n === 1 ? ' kalender tillagd' : ' kalendrar tillagda') + ' under ' + g + '.' : 'Kalendrarna fanns redan.');
      if (n && window.Valv && Valv.on()) Valv.sync();
      return true;
    }

    return {list: list, add: add, remove: remove, load: load, fromHash: fromHash, forza: forza};
  })();

  /** Hushållsbudgeten (budget.html) i en ram, som Connect. Beloppen ligger krypterade i valvet, aldrig i repot. */
  var Budget = {
    show: function () {
      var f = $('b-frame');
      if (!f.getAttribute('src')) f.src = 'budget.html?inbyggd=1';
      else try { f.contentWindow.postMessage('budget:visas', location.origin); } catch (e) {}
    }
  };

  /** HUL:s årshjul i Claude (hjulet, ärendena och importen från Excel), i en ny flik. */
  function openArshjul() { window.open('https://claude.ai/artifact/DKBw7fNRDwkyS4hJQs31BR', '_blank', 'noopener'); }

  function openConnect(hash) {
    if (!connectIntro && window.OrtiIntro && OrtiIntro.again) connectIntro = OrtiIntro.again() || connectIntro;
    Inbyggd.load(hash);
    show('connect');
  }
  $('t-connect').onclick = function () { openConnect(); };
  $('t-sok').onclick = function () { if (!$('sheet').hidden) Sheet.close(); show('sok'); };
  // Assistenten: Connects flik O.R.T.I. (prata, mikrofonen, svaren) – samma som förut, nu ett tryck från varje vy.
  $('t-orti').onclick = function () { Inbyggd.wantTab('orti'); openConnect(); };
  /** Prata med en agent: platsen följer (selma = Jobbet, annars Hem) och samtalet öppnas i Connect. */
  window.WEBB_prataMed = function (id) { prataMed(id); };
  function prataMed(id) {
    if (window.OrtiAgent) OrtiAgent.plats(id === 'selma' ? 'jobb' : 'hem');
    if (window.ConnectWebb && ConnectWebb.forAgent && ConnectWebb.forAgent()) Inbyggd.changed();
    Inbyggd.wantTab('orti');
    openConnect();
  }

  // MARK: - Start

  // IPTV: samma app som på The Frame (mobil-iptv.js), med mobilvyns verktyg.
  var MI = window.MobilIptv({
    el: el, svg: svg, ICON: ICON, img: img, toast: toast, hhmm: hhmm, Player: Player, ios: ios,
    link: link, api: api, iptvReady: iptvReady, needIptv: needIptv,
    saveIptv: function (v, msg, done) { Mer.saveIptv(v, msg, function () { if (window.Valv && Valv.on()) Valv.sync(); done(); }); },
    changed: function () { LIVE = null; GROUPS = null; }
  });

  // Garage (bil.js, flik-id 'bil'): MyPeugeot och MyToyota via bilservern (proxy/bil). Bara webbversionen, inte TV-apparna.
  var Bil = window.MobilBil({el: el, toast: toast, HUD: HUD, Sheet: Sheet, show: show, jpref: jpref, ROUTE: ROUTE, hhmm: hhmm, rutor: Rutor.apply});

  var DRAW = {hem: Hem.draw, bil: Bil.draw, jobb: Jobb.draw, sok: Sok.draw, mer: Mer.draw};
  // Skärmen ändrar storlek (iPad vrids, fönstret på Macen dras): kärnan ritas om i den storlek som nu får plats,
  // med skärmens upplösning, så att vyn alltid fyller skärmen utan att ändra form.
  (function () {
    var t = 0, was = HUD.coreSize();
    function again() {
      var now = HUD.coreSize();
      if (Math.abs(now - was) < 24) return;
      was = now;
      if (cur === 'hem') Hem.leave();
      if (cur === 'jobb') Jobb.leave();
      HUD.stopCores();
      drawn.hem = drawn.jobb = false;
      if (cur === 'hem' || cur === 'jobb') { var v = cur; cur = ''; show(v); }
    }
    window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(again, 300); });
    window.addEventListener('orientationchange', function () { clearTimeout(t); t = setTimeout(again, 500); });
  })();
  // Till TV-vyn med den flik som hör ihop med det du tittar på: Jobbet → Jobbet (O.R.T.I. Office), IPTV → IPTV.
  $('t-tv').onclick = function () { tvView(cur === 'jobb' ? 'jobbet' : cur === 'iptv' ? 'iptv' : 'hemma'); };
  // #hamta: hämtar nycklarna från alla kopplade TV:ar och tar över dem direkt (en länk som gör allt på en gång).
  KalExtra.fromHash();   // #kalendrar=… från en länk i chatten: egna kalenderlänkar läggs in, sedan Hem
  window.addEventListener('hashchange', function () { if (KalExtra.fromHash()) { drawn.hem = false; cur = ''; show('hem'); } });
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
      Object.keys(drawn).forEach(function (k) { if (k !== cur && k !== 'iptv') drawn[k] = false; });
      MI.reset();
      Inbyggd.changed();
      toast('Nycklarna uppdaterades från valvet.');
    });
    Valv.auto(function () { location.reload(); });
    window.MobilVisa = show;   // fjarr-ha.js: knappen Till Mer
  }
  // Rörelsen står still när My TV inte syns (batteriet); tillbaka: minuten och kärnan igen.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { Hem.leave(); if (cur === 'jobb') Jobb.leave(); return; }
    if (cur === 'hem') Hem.tick();
    else if (cur === 'jobb' && drawn.jobb) Jobb.again();
  });

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register((window.WEBB_home || String)('sw.js')).catch(function () {});
})();
