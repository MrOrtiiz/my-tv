/*
 * My TV – IPTV i mobilvyn (webb/mobil.html, fliken IPTV): samma app som IPTV på The Frame (iptv/), för pekskärm.
 * - Samma flikar i samma ordning – Favoriter, Sport, Live, TV-guide, Filmer, Serier, Inställningar – och den öppnar på
 *   Sport som appen. 🔍 Sök först i vänsterkolumnen i alla flikar utom Inställningar; grupperna i din ordning (dolda
 *   borta), ES/EN/SV-taggar, ✎ Ordna, dölj och lås, föräldralåset (PIN), påminnelser, ljud och undertext.
 * - Samma data som appen: iptv/api.js, store.js, lang.js, search.js, mkv.js och ts.js. Favoriter, senast sedda,
 *   grupper, lås, PIN-kod och påminnelser ligger under webb.iptv: (shim.js) och delas med fliken IPTV i TV-vyn.
 *   Sporten kommer från sport.json (grenen sport-data) och data/barca.json, med appens regler (iptv/sport.js).
 * - iPhone: vänsterkolumnen är en knapprad (Sport, Favoriter) eller en lista du öppnar överst; kanalens panel (appens
 *   högra kolumn) öppnas med ⋯. iPad och dator (minst 900 punkter breda): kolumnerna bredvid varandra som på TV:n.
 * - Tryck gör det OK gör på TV:n: en kanal spelas, ett senare program i TV-guiden får en påminnelse. I Sport och
 *   TV-guiden markerar första trycket (och förhandsvisar, som appen), andra trycket spelar. Förhandsvisningen är en
 *   ström åt gången: den stoppas när spelaren öppnas och startar igen när den stängs.
 * Byggs av mobil.js: MobilIptv(U) med mobilvyns verktyg (el, svg, img, toast, Player, link, api …).
 */
/*
 * Strömmen till ett video-element, för spelaren (mobil.js) och förhandsvisningen (mobil-iptv.js). Provar i tur och
 * ordning tills något spelar: webbläsarens egen HLS (Safari) → hls.js → MPEG-TS med mpegts.js. hls.js och mpegts.js
 * går också på iPhone och iPad från iOS 17.1 (ManagedMediaSource), så en kanal som bara finns som .ts kan spelas där.
 */
window.MobilStrom = (function () {
  'use strict';
  var HLS = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.20/dist/hls.min.js', TS = 'https://cdn.jsdelivr.net/npm/mpegts.js@1.8.0/dist/mpegts.js';
  var NAMES = {native: 'HLS', hlsjs: 'hls.js', ts: 'MPEG-TS'};
  function lib(name, url, done, fail) {
    if (window[name]) { done(); return; }
    var sc = document.createElement('script');
    sc.src = url;
    sc.onload = done;
    sc.onerror = fail;
    document.head.appendChild(sc);
  }
  /** Vad som ska provas för en adress (+ kanalens .ts-adress): [{kind, url}]. */
  function plan(url, ts, video) {
    var out = [], native = !!video.canPlayType('application/vnd.apple.mpegurl'), isHls = /\.m3u8(\?|$)/i.test(url || ''), isTs = /\.ts(\?|$)/i.test(url || '');
    if (url && isHls) { if (native) out.push({kind: 'native', url: url}); out.push({kind: 'hlsjs', url: url}); }
    else if (url && !isTs) out.push({kind: 'native', url: url});   // filmer: mp4, mkv
    var t = isTs ? url : ts;
    if (t) out.push({kind: 'ts', url: t, live: !!ts || isTs});
    return out;
  }
  /** Spelar; o: {wait (ms per försök), hlsConfig, parsed(hls), ok(kind), fail(provade namn)}. Svarar {stop()}. */
  function play(video, list, o) {
    o = o || {};
    var h = {hls: null, ts: null, stopped: false, ok: false}, at = -1, timer = 0, tried = [];
    function cleanup() {
      clearTimeout(timer);
      if (h.hls) { try { h.hls.destroy(); } catch (e) {} h.hls = null; }
      if (h.ts) { try { h.ts.destroy(); } catch (e) {} h.ts = null; }
      try { video.pause(); } catch (e) {}
      video.removeAttribute('src');
      try { video.load(); } catch (e) {}
    }
    function next() {
      if (h.stopped) return;
      cleanup();
      at++;
      if (at >= list.length) { if (o.fail) o.fail(tried); return; }
      var a = list[at], mine = at;
      tried.push(NAMES[a.kind]);
      function bad() { if (mine === at && !h.stopped && !h.ok) next(); }
      video.onplaying = function () { if (mine === at && !h.ok) { h.ok = true; clearTimeout(timer); if (o.ok) o.ok(a.kind); } };
      video.onerror = bad;
      timer = setTimeout(function () { if (video.readyState < 2) bad(); }, o.wait || 12000);
      if (a.kind === 'native') { video.src = a.url; video.play().catch(function () {}); return; }
      if (a.kind === 'hlsjs') {
        lib('Hls', HLS, function () {
          if (mine !== at || h.stopped) return;
          if (!window.Hls || !Hls.isSupported()) { bad(); return; }
          h.hls = new Hls(o.hlsConfig || {});
          h.hls.on(Hls.Events.ERROR, function (e, d) { if (d && d.fatal) bad(); });
          h.hls.on(Hls.Events.MANIFEST_PARSED, function () { video.play().catch(function () {}); if (o.parsed) o.parsed(h.hls); });
          h.hls.loadSource(a.url);
          h.hls.attachMedia(video);
        }, bad);
        return;
      }
      lib('mpegts', TS, function () {
        if (mine !== at || h.stopped) return;
        if (!window.mpegts || !mpegts.isSupported()) { bad(); return; }
        try { video.disableRemotePlayback = true; } catch (e) {}   // krävs av ManagedMediaSource på iPhone
        h.ts = mpegts.createPlayer({type: 'mpegts', isLive: a.live !== false, url: a.url}, {enableWorker: false, liveBufferLatencyChasing: a.live !== false});
        h.ts.attachMediaElement(video);
        h.ts.on(mpegts.Events.ERROR, bad);
        h.ts.load();
        var pp = h.ts.play();
        if (pp && pp.catch) pp.catch(function () {});
      }, bad);
    }
    h.stop = function () { h.stopped = true; cleanup(); try { video.disableRemotePlayback = false; } catch (e) {} };
    next();
    return h;
  }
  /** Vad servern svarar på adressen (genom proxyn): en kort rad på svenska, för felrutan. */
  function probe(url, done) {
    if (!url) { done(''); return; }
    var ctl = window.AbortController ? new AbortController() : null, over = false;
    function end(t) { if (!over) { over = true; try { if (ctl) ctl.abort(); } catch (e) {} done(t); } }
    setTimeout(function () { end('servern svarade inte inom 8 sekunder'); }, 8000);
    fetch(url, {headers: {Range: 'bytes=0-4095'}, cache: 'no-store', signal: ctl ? ctl.signal : undefined}).then(function (r) {
      var type = r.headers.get('Content-Type') || '', via = r.headers.get('X-Strom') || '';
      var proxyOld = !via ? ' Strömproxyn är en äldre version: kör satt-upp.command igen.' : '';
      if (r.ok && /video|octet|mp2t|mpegurl/i.test(type)) { end('servern skickar video (' + type.split(';')[0] + '), men webbläsaren kunde inte spela den.' + proxyOld); return; }
      return r.text().then(function (t) {
        t = String(t || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
        end('servern svarade ' + r.status + (t ? ': "' + t + '"' : '') + '.' + proxyOld);
      });
    }).catch(function (e) { end('gick inte att nå (' + (e && e.message || 'fel') + ').'); });
  }
  return {plan: plan, play: play, probe: probe};
})();

window.MobilIptv = function (U) {
  'use strict';
  var el = U.el, svg = U.svg, ICON = U.ICON, toast = U.toast, hm = U.hhmm;
  var APP = '1.9';
  var TABS = [['favs', 'Favoriter'], ['sport', 'Sport'], ['live', 'Live'], ['guide', 'TV-guide'], ['films', 'Filmer'], ['series', 'Serier'], ['settings', 'Inställningar']];
  var I = {
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    more: '<circle cx="5.5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
    play: ICON.play
  };

  function wide() { return window.innerWidth >= 900; }
  function short(name) { return String(name || '').replace(/^\s*[A-Za-z]{2,3}\s*[:|\-]\s*|^\s*\|[A-Za-z]{2,3}\|\s*/, '').slice(0, 4).toUpperCase(); }
  function bare(name) { return String(name || '').replace(/^\s*[A-Z]{2,3}\s*[:|\-]\s*|^\|[A-Z]{2,3}\|\s*/, ''); }
  function logo(parent, src, name, cls) {
    var b = el('div', 'iplogo' + (cls ? ' ' + cls : ''), parent);
    el('span', '', b, short(name));
    if (src) U.img(src, b);
    return b;
  }
  function tag(parent, t) { if (t) el('span', 'iptag t-' + t.toLowerCase(), parent, t); }
  function btn(parent, cls, text, icon, onclick) {
    var b = el('button', 'ipbtn' + (cls ? ' ' + cls : ''), parent);
    if (icon) svg(icon, b);
    b.appendChild(document.createTextNode(text));
    b.onclick = onclick;
    return b;
  }
  function relabel(b, text) { var t = b.lastChild; if (t && t.nodeType === 3) t.nodeValue = text; else b.appendChild(document.createTextNode(text)); }
  function day(ms) { return new Date(ms).toLocaleDateString('sv-SE', {weekday: 'short', day: 'numeric', month: 'short'}); }
  function searchHint(q, what) { return q ? 'Inga ' + what + ' med "' + q + '". Tryck på 🔍 för att söka på något annat.' : 'Tryck på 🔍 Sök och skriv vad du letar efter.'; }

  // MARK: - Ark (appens överlägg): nerifrån på telefonen, i mitten på en stor skärm. Flera kan ligga på varandra.

  function pop(cls, title) {
    var o = el('div', 'ippop', document.body), box = el('div', 'ipbox' + (cls ? ' ' + cls : ''), o);
    var p = {o: o, box: box, onclose: null, open: true};
    p.close = function () {
      if (!p.open) return;
      p.open = false;
      if (o.parentNode) o.parentNode.removeChild(o);
      if (p.onclose) p.onclose();
    };
    o.addEventListener('click', function (e) { if (e.target === o) p.close(); });
    var top = el('div', 'iptop', box);
    p.title = el('div', 'iptitle', top, title || '');
    var x = el('button', 'ipx', top);
    svg(I.x, x);
    x.setAttribute('aria-label', 'Stäng');
    x.onclick = p.close;
    return p;
  }
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !document.querySelector('.ippop') || !$player().hidden) return;
    var all = document.querySelectorAll('.ippop'), last = all[all.length - 1];
    last.querySelector('.ipx').click();
  });
  function $player() { return document.getElementById('player'); }

  // MARK: - Kanalerna (som app.js)

  var channels = [], groups = [], byCat = {}, loadErr = null, loading = false, have = false, waiting = [];

  function load(fresh, done) {
    if (done) waiting.push(done);
    if (loading) return;
    if (!U.api()) { loadErr = new Error('ingen IPTV-länk'); flush(); return; }
    if (have && !fresh) { flush(); return; }
    loading = true;
    Api.channels(function (err, list, cats) {
      loading = false;
      loadErr = err || null;
      if (!err) {
        groups = cats; byCat = {};
        for (var i = 0; i < list.length; i++) (byCat[list[i].cat] = byCat[list[i].cat] || []).push(list[i]);
        channels = [];
        for (i = 0; i < cats.length; i++) channels = channels.concat(byCat[cats[i].id] || []);
        if (channels.length < list.length) {
          var seen = {};
          for (i = 0; i < channels.length; i++) seen[channels[i].id] = 1;
          for (i = 0; i < list.length; i++) if (!seen[list[i].id]) channels.push(list[i]);
        }
        for (i = 0; i < groups.length; i++) groups[i].lang = Lang.tag(groups[i].name);
        have = true;
      }
      flush();
    }, fresh);
  }
  function flush() { var w = waiting; waiting = []; w.forEach(function (f) { f(); }); }

  function orderedGroups() {
    var order = Store.groupOrder(), idx = {}, i;
    for (i = 0; i < order.length; i++) idx[order[i]] = i;
    var list = [];
    for (i = 0; i < groups.length; i++) list.push({g: groups[i], r: idx.hasOwnProperty(groups[i].id) ? idx[groups[i].id] : order.length + i});
    list.sort(function (a, b) { return a.r - b.r; });
    return list.map(function (x) { return x.g; });
  }
  function shownGroups() { var h = Store.hidden(); return orderedGroups().filter(function (g) { return !h[g.id]; }); }
  function groupById(id) { for (var i = 0; i < groups.length; i++) if (groups[i].id === id) return groups[i]; return null; }
  function open_(ch) { var g = groupById(ch.cat); return !g || (!Store.hidden()[g.id] && !Lock.locked(g)); }
  function groupItems() {
    var all = channels.filter(open_);
    var out = [{id: '*fav', name: '★  Favoriter'}, {id: '*recent', name: 'Senast sedda'}, {id: '*all', name: 'Alla kanaler', n: all.length}];
    out = out.concat(shownGroups());
    if (groups.length) out.push({id: '*edit', name: '✎  Ordna, dölj och lås'});
    return out;
  }
  function ordered(gid, list) {
    var ids = Store.chanOrder(gid);
    if (!ids) return list;
    var idx = {}, i, out = [];
    for (i = 0; i < ids.length; i++) idx[ids[i]] = i;
    for (i = 0; i < list.length; i++) out.push({c: list[i], r: idx.hasOwnProperty(list[i].id) ? idx[list[i].id] : ids.length + i});
    out.sort(function (a, b) { return a.r - b.r; });
    return out.map(function (x) { return x.c; });
  }
  function channelsOf(g) {
    if (!g || g.id === '*edit') return [];
    if (g.id === '*search') return g.q ? findChannels(g.q) : [];
    if (g.id === '*all') return channels.filter(open_);
    if (g.id === '*fav' || g.id === '*recent') {
      var src = g.id === '*fav' ? Store.favs() : Store.recent(), out = [];
      for (var i = 0; i < src.length; i++) if (src[i].kind === 'live' && open_(src[i])) out.push(src[i]);
      return out;
    }
    if (Lock.locked(g)) return [];
    return ordered(g.id, byCat[g.id] || []);
  }
  function findChannels(q) { return Search.filter(channels.filter(open_), q, function (c) { return c.name; }); }

  function norm(s) {
    s = String(s || '').toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
    s = s.replace(/^[a-z]{2,3}\s*[:|\-]\s*|^\|[a-z]{2,3}\|\s*/, '');
    s = s.replace(/\b(fhd|uhd|hd|sd|4k|hevc|h265|backup|raw|\d+fps)\b/g, '');
    return s.replace(/[^a-z0-9]+/g, '');
  }
  /** En kanal i listan från ett namn (och tablå-id): samma som appens find(). */
  function find(name, epg) {
    var i, n = norm(name), best = null;
    if (epg) for (i = 0; i < channels.length; i++) if (channels[i].epg && channels[i].epg === epg) return channels[i];
    for (i = 0; i < channels.length; i++) if (norm(channels[i].name) === n) return channels[i];
    if (n.length < 4) return null;
    for (i = 0; i < channels.length; i++) {
      var m = norm(channels[i].name);
      if (m.length >= 4 && (m.indexOf(n) >= 0 || n.indexOf(m) >= 0) && (!best || Math.abs(m.length - n.length) < Math.abs(norm(best.name).length - n.length))) best = channels[i];
    }
    return best;
  }

  // Tablån, fyra kanaler åt gången, sparad 10 minuter (som appen).
  var guides = {}, gq = [], gBusy = 0;
  function guideOf(ch, done) {
    var g = guides[ch.id];
    if (g && Date.now() - g.at < 600000) { done(g.list); return; }
    gq.push({ch: ch, done: done});
    pump();
  }
  function pump() {
    while (gBusy < 4 && gq.length) {
      var job = gq.shift(), g = guides[job.ch.id];
      if (g && Date.now() - g.at < 600000) { job.done(g.list); continue; }
      gBusy++;
      (function (job) {
        Api.guide(job.ch, function (err, list) {
          gBusy--;
          guides[job.ch.id] = {at: Date.now(), list: list || []};
          job.done(list || []);
          pump();
        }, 12);
      })(job);
    }
  }

  // MARK: - Föräldralåset (som lock.js): PIN-koden i Store, upplåst tills My TV stängs (högst 3 timmar)

  var ADULT = /adult|xxx|\+\s?18|18\s?\+|porn|erotic|for adults|adultos|vuxen|hentai|playboy|hustler|brazzers|private\s?tv/i;
  var Lock = (function () {
    var KEY = 'webb.iptv.upplast', HOURS = 3;
    function until() { try { return +sessionStorage.getItem(KEY) || 0; } catch (e) { return 0; } }
    function setUntil(t) { try { if (t) sessionStorage.setItem(KEY, String(t)); else sessionStorage.removeItem(KEY); } catch (e) {} }
    function on() { return !!Store.pin(); }
    function isOpen() { return Date.now() < until(); }
    function lockedBy(g) { var l = Store.locks(); if (l.hasOwnProperty(g.id)) return !!l[g.id]; return ADULT.test(g.name || ''); }
    function locked(g) { return !!g && on() && !isOpen() && g.id && g.id.charAt(0) !== '*' && lockedBy(g); }

    var KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'];
    function pad(title, sub, check, cancel) {
      var p = pop('ippin', title), code = '', msg = '';
      p.onclose = function () { document.removeEventListener('keydown', keys); if (cancel) cancel(); };
      var subEl = el('div', 'ipsub', p.box, sub), dots = el('div', 'ipdots', p.box), grid = el('div', 'ippad', p.box);
      function draw() {
        dots.textContent = '';
        for (var i = 0; i < 4; i++) el('span', i < code.length ? 'on' : '', dots);
        subEl.textContent = msg || sub;
        subEl.className = 'ipsub' + (msg ? ' err' : '');
      }
      function run() {
        var r = check(code, p);
        if (r === true) return;
        code = ''; msg = r || 'Fel kod, försök igen.'; draw();
      }
      function press(k) {
        if (k === '⌫') code = code.slice(0, -1);
        else if (k === '✓') { if (code.length === 4) run(); return; }
        else if (code.length < 4) { code += k; msg = ''; if (code.length === 4) setTimeout(run, 160); }
        draw();
      }
      KEYS.forEach(function (k) { var b = el('button', 'pk' + (k === '⌫' || k === '✓' ? ' fn' : ''), grid, k); b.onclick = function () { press(k); }; });
      function keys(e) { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('⌫'); }
      document.addEventListener('keydown', keys);
      draw();
      return p;
    }
    function ask(cb) {
      if (!on() || isOpen()) { cb(true); return; }
      var p = pad('Föräldralås', 'Skriv PIN-koden för att låsa upp', function (code, me) {
        if (code !== Store.pin()) return 'Fel kod, försök igen.';
        setUntil(Date.now() + HOURS * 3600000);
        me.onclose = null; me.close();
        toast('Upplåst tills My TV stängs (högst ' + HOURS + ' timmar).');
        cb(true);
        return true;
      }, function () { cb(false); });
      return p;
    }
    function newPin(then) {
      pad('Välj en PIN-kod', 'Fyra siffror', function (first, a) {
        a.onclose = null; a.close();
        pad('Skriv PIN-koden igen', 'Samma fyra siffror', function (again, b) {
          b.onclose = null; b.close();
          if (again !== first) { toast('Koderna var olika, börja om.'); newPin(then); return true; }
          Store.pin(first);
          setUntil(0);
          if (then) then();
          return true;
        });
        return true;
      });
    }
    function settings() {
      if (!on()) { newPin(function () { toast('Föräldralåset är på. Vuxengrupper är låsta, fler låser du under Grupper.'); redraw(); }); return; }
      ask(function (ok) {
        if (!ok) return;
        var p = pop('ipmenu', 'Föräldralås');
        el('div', 'ipsub', p.box, 'PIN-koden gäller här och i TV-vyns IPTV i den här webbläsaren.');
        var m = el('div', 'ipmbtns', p.box);
        btn(m, '', 'Lås igen nu', null, function () { setUntil(0); p.close(); toast('Låst.'); redraw(); });
        btn(m, '', 'Byt PIN-kod', null, function () { p.close(); newPin(function () { toast('Ny PIN-kod sparad.'); redraw(); }); });
        btn(m, 'danger', 'Stäng av föräldralåset', null, function () { Store.pin(''); setUntil(0); p.close(); toast('Föräldralåset är av.'); redraw(); });
      });
    }
    return {on: on, open: isOpen, lockedBy: lockedBy, locked: locked, ask: ask, newPin: newPin, settings: settings};
  })();

  /** Grupper, Filmer, Serier: ordna (▲ ▼), dölj och lås, med Lås alla och Dölj alla överst (som lock.js). */
  function editor(kind) {
    kind = kind || 'groups';
    if (kind === 'groups') {
      if (!have) { load(false, function () { if (have) editor('groups'); else toast('Kanallistan gick inte att läsa.'); }); return; }
      var items = orderedGroups().map(function (g) { return {id: g.id, name: g.name, lang: g.lang}; });
      editSheet('Grupper', items, Store.hidden(), function (h) { Store.hidden(h); }, function (l) { Store.groupOrder(l.map(function (g) { return g.id; })); });
      return;
    }
    if (!U.api() || !Api.hasVod()) { toast('Filmer och serier kräver en Xtream-inloggning.'); return; }
    toast('Hämtar kategorierna…');
    (kind === 'films' ? Api.filmCats : Api.seriesCats)(function (err, cats) {
      if (err) { toast('Kunde inte hämta: ' + err.message); return; }
      var items = vodOrdered(kind, cats).map(function (c) { return {id: kind + ':' + c.id, cid: c.id, name: c.name, lang: Lang.tag(c.name)}; });
      editSheet(kind === 'films' ? 'Filmer' : 'Serier', items, Store.vodHidden(), function (h) { Store.vodHidden(h); },
        function (l) { Store.vodOrder(kind, l.map(function (c) { return c.cid; })); });
    });
  }
  function editSheet(title, list, hidden, saveHidden, saveOrder) {
    var p = pop('ipeditor', title);
    p.onclose = function () { redraw(); };
    el('p', 'iphint', p.box, '▲ ▼ flyttar. Dolda syns inte i listorna, sporten eller sökningen. Låsta kräver PIN-koden. Ändringarna gäller även TV-vyns IPTV i den här webbläsaren.');
    var bar = el('div', 'ipbtns', p.box), host = el('div', 'iplist ed', p.box);
    function allLocked() { return Lock.on() && list.every(function (g) { return Lock.lockedBy(g); }); }
    function allShown() { return list.every(function (g) { return !hidden[g.id]; }); }
    function withPin(then) {
      if (!Lock.on()) { Lock.newPin(function () { toast('Föräldralåset är på.'); then(); }); return; }
      Lock.ask(function (ok) { if (ok) then(); });
    }
    function draw() {
      bar.textContent = '';
      btn(bar, '', allLocked() ? 'Öppna alla' : '🔒  Lås alla', null, function () {
        var lock = !allLocked();
        withPin(function () { var l = Store.locks(); list.forEach(function (g) { l[g.id] = lock; }); Store.locks(l); draw(); });
      });
      btn(bar, '', allShown() ? 'Dölj alla' : 'Visa alla', null, function () {
        var show = !allShown();
        list.forEach(function (g) { if (show) delete hidden[g.id]; else hidden[g.id] = true; });
        saveHidden(hidden); draw();
      });
      host.textContent = '';
      list.forEach(function (g, i) {
        var r = el('div', 'iprow edrow' + (hidden[g.id] ? ' off' : ''), host), t = el('div', 'tx', r);
        el('b', '', t, g.name);
        tag(r, g.lang);
        var u = el('button', 'ipicon', r); svg(I.up, u); u.disabled = i === 0; u.setAttribute('aria-label', 'Flytta upp');
        u.onclick = function () { move(i, -1); };
        var d = el('button', 'ipicon', r); svg(I.down, d); d.disabled = i === list.length - 1; d.setAttribute('aria-label', 'Flytta ner');
        d.onclick = function () { move(i, 1); };
        var v = el('button', 'ippill' + (hidden[g.id] ? '' : ' on'), r, hidden[g.id] ? 'Dold' : 'Visas');
        v.onclick = function () { if (hidden[g.id]) delete hidden[g.id]; else hidden[g.id] = true; saveHidden(hidden); draw(); };
        var lk = Lock.lockedBy(g), L = el('button', 'ippill' + (lk ? ' lock' : ''), r, lk ? '🔒 Låst' : 'Öppen');
        L.onclick = function () { withPin(function () { var l = Store.locks(); l[g.id] = !Lock.lockedBy(g); Store.locks(l); draw(); }); };
      });
    }
    function move(i, dd) {
      var j = i + dd;
      if (j < 0 || j >= list.length) return;
      var t = list[i]; list[i] = list[j]; list[j] = t;
      saveOrder(list); draw();
    }
    draw();
  }

  function vodOrdered(kind, cats) {
    var order = Store.vodOrder(kind), at = {}, i;
    for (i = 0; i < order.length; i++) at[order[i]] = i;
    var known = cats.filter(function (c) { return at.hasOwnProperty(c.id); }).sort(function (a, b) { return at[a.id] - at[b.id]; });
    return known.concat(cats.filter(function (c) { return !at.hasOwnProperty(c.id); }));
  }

  // MARK: - Sökfältet (som Search.ask): antalet träffar och de första medan du skriver; Visa alla lägger sökningen i fliken

  function ask(opts, done) {
    var p = pop('ipsearch', opts.title), seq = 0, timer = 0, finished = false;
    p.onclose = function () { if (!finished) done(null); };
    var f = el('label', 'ipfield', p.box);
    svg(ICON.sok, f);
    var input = el('input', '', f);
    input.type = 'search';
    input.value = Search.query(opts.tab);
    input.placeholder = opts.placeholder || '';
    input.autocomplete = 'off'; input.autocapitalize = 'off'; input.spellcheck = false; input.enterKeyHint = 'search';
    input.setAttribute('autocorrect', 'off');
    var count = el('div', 'ipcount', p.box, ' '), hits = el('div', 'iphits', p.box);
    var acts = el('div', 'ipbtns', p.box);
    btn(acts, 'gold', 'Visa alla träffar', ICON.sok, function () { finish(input.value); });
    if (Search.query(opts.tab)) btn(acts, '', 'Ta bort sökningen', null, function () { finish(''); });
    function preview() {
      var q = input.value, mine = ++seq;
      hits.textContent = '';
      if (!Search.fold(q)) { count.textContent = opts.empty || 'Skriv vad du letar efter.'; count.className = 'ipcount'; return; }
      count.textContent = 'Söker…';
      opts.find(q, function (list) {
        if (mine !== seq || !p.open) return;
        hits.textContent = '';
        if (!list) { count.textContent = opts.loading || 'Hämtar…'; return; }
        count.textContent = list.length ? list.length + (list.length === 1 ? ' träff' : ' träffar') : 'Inga träffar';
        count.className = 'ipcount' + (list.length ? ' some' : '');
        for (var i = 0; i < list.length && i < 6; i++) {
          var r = el('button', 'iphit', hits);
          el('b', '', r, opts.name(list[i]));
          var sub = opts.sub ? opts.sub(list[i]) : '';
          if (sub) el('span', '', r, sub);
          r.onclick = function () { finish(input.value); };
        }
        if (list.length > 6) el('div', 'iphit more', hits, '+ ' + (list.length - 6) + ' till');
      });
    }
    function finish(q) {
      clearTimeout(timer); seq++;
      finished = true;
      try { input.blur(); } catch (e) {}
      p.close();
      Search.query(opts.tab, q);
      done(Search.query(opts.tab));
    }
    input.oninput = function () { clearTimeout(timer); timer = setTimeout(preview, 250); };
    input.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); finish(input.value); } };
    preview();
    setTimeout(function () { input.focus(); }, 60);
  }
  function askChannels(t, after) {
    ask({tab: t, title: t === 'guide' ? 'Sök kanal i TV-guiden' : 'Sök kanal', placeholder: 'Kanalens namn, t.ex. DAZN, BBC One, TV4 Sport',
      find: function (q, cb) { cb(findChannels(q)); }, name: function (c) { return c.name; },
      sub: function (c) { var g = groupById(c.cat); return g ? g.name : ''; }}, after);
  }

  // MARK: - Ljud och undertext (som player.js och app.js): namnen på svenska, valet sparat per språk

  var NAMES = {spa: 'Spanska', es: 'Spanska', esp: 'Spanska', cas: 'Spanska', lat: 'Spanska (Latinamerika)', 'es-419': 'Spanska (Latinamerika)',
    eng: 'Engelska', en: 'Engelska', swe: 'Svenska', sv: 'Svenska', sve: 'Svenska', cat: 'Katalanska', ca: 'Katalanska',
    nor: 'Norska', no: 'Norska', nob: 'Norska', nb: 'Norska', dan: 'Danska', da: 'Danska', fin: 'Finska', fi: 'Finska',
    fre: 'Franska', fra: 'Franska', fr: 'Franska', ger: 'Tyska', deu: 'Tyska', de: 'Tyska', ita: 'Italienska', it: 'Italienska',
    por: 'Portugisiska', pt: 'Portugisiska', 'pt-br': 'Portugisiska (Brasilien)', pol: 'Polska', pl: 'Polska',
    dut: 'Nederländska', nld: 'Nederländska', nl: 'Nederländska', tur: 'Turkiska', tr: 'Turkiska', ara: 'Arabiska', ar: 'Arabiska',
    rus: 'Ryska', ru: 'Ryska', jpn: 'Japanska', ja: 'Japanska', kor: 'Koreanska', ko: 'Koreanska', chi: 'Kinesiska', zho: 'Kinesiska',
    zh: 'Kinesiska', hin: 'Hindi', hi: 'Hindi', gre: 'Grekiska', ell: 'Grekiska', el: 'Grekiska', heb: 'Hebreiska', he: 'Hebreiska',
    und: '', unk: ''};
  function base(code) {
    code = String(code || '').toLowerCase();
    var n = NAMES[code] !== undefined ? NAMES[code] : NAMES[code.split(/[-_]/)[0]];
    for (var k in NAMES) if (NAMES.hasOwnProperty(k) && NAMES[k] && NAMES[k] === n && k.length === 2) return k;
    return code.split(/[-_]/)[0];
  }
  function trackName(t, i) {
    var code = String(t.lang || t.language || '').toLowerCase(), n = NAMES[code] !== undefined ? NAMES[code] : NAMES[code.split(/[-_]/)[0]];
    var label = String(t.name || t.label || '').trim();
    if (/latin|latam|mexic/i.test(label) && (!n || /^Spanska/.test(n))) return 'Spanska (Latinamerika)';
    if (/^(espa[ñn]ol|castellano|english|svenska|fran[cç]ais|deutsch|italiano|portugu[eê]s|catal[aà]|norsk|dansk|suomi|nederlands|polski)$/i.test(label)) label = '';
    if (n && label && label.toLowerCase() !== code && label.toLowerCase().indexOf(n.toLowerCase()) < 0 && !/^(track|audio|subtitle|text|sub|spår)?[\s_-]*\d*$/i.test(label)) return n + ' · ' + label;
    return n || label || code.toUpperCase() || ('Spår ' + (i + 1));
  }
  /** Spåren som valbara rader: {audio, subs, a, s}, förvalt efter dina sparade språk. */
  function trackState(t, useDefault) {
    if (!t || !(t.audio.length > 1 || t.subs.length)) return null;
    var want = Store.tracks(), a = 0, s = -1, i;
    if (useDefault) for (i = 0; i < t.audio.length; i++) if (t.audio[i].def) { a = i; break; }
    for (i = 0; i < t.audio.length; i++) if (want.audio && base(t.audio[i].lang) === want.audio) { a = i; break; }
    for (i = 0; i < t.subs.length; i++) if (want.sub && want.sub !== 'off' && base(t.subs[i].lang) === want.sub && !t.subs[i].forced) { s = i; break; }
    return {audio: t.audio, subs: t.subs, a: a, s: s};
  }
  function trackRows(host, st) {
    host.textContent = '';
    if (!st) return;
    function line(label, list, picked, choose) {
      var l = el('div', 'iptrline', host);
      el('div', 'iptrlabel', l, label);
      var pills = el('div', 'iptrpills', l);
      list.forEach(function (x, i) {
        var on = picked(i), b = el('button', 'tp' + (on ? ' sel' : ''), pills, (on ? '✓ ' : '') + x);
        b.onclick = function () { choose(i); trackRows(host, st); };
      });
    }
    if (st.audio.length > 1) line('Ljud', st.audio.map(function (x, i) { return trackName(x, i); }), function (i) { return st.a === i; }, function (i) {
      st.a = i; var w = Store.tracks(); w.audio = base(st.audio[i].lang); Store.tracks(w);
    });
    if (st.subs.length) line('Undertext', ['Av'].concat(st.subs.map(function (x, i) { return trackName(x, i) + (x.forced ? ' (tvingad)' : ''); })), function (i) { return st.s + 1 === i; }, function (i) {
      st.s = i - 1; var w = Store.tracks(); w.sub = st.s < 0 ? 'off' : base(st.subs[st.s].lang); Store.tracks(w);
    });
  }
  function pickOf(st) {
    if (!st) return null;
    return {audio: st.audio.length > 1 ? {i: st.a, lang: st.audio[st.a].lang} : null, sub: !st.subs.length ? null : st.s < 0 ? 'off' : {i: st.s, lang: st.subs[st.s].lang}};
  }

  // MARK: - Påminnelser (som epg.js): ett kort en minut före start, var du än är i My TV

  var Rem = (function () {
    function keyOf(ch, p) { return ch.id + ':' + p.start; }
    function list() {
      var now = Date.now(), all = Store.reminders(), keep = all.filter(function (r) { return r.stop > now; });
      if (keep.length !== all.length) Store.reminders(keep);
      return keep.sort(function (a, b) { return a.start - b.start; });
    }
    function has(ch, p) { var k = keyOf(ch, p), r = Store.reminders(); for (var i = 0; i < r.length; i++) if (r[i].key === k) return true; return false; }
    function toggle(ch, p) {
      var k = keyOf(ch, p), r = Store.reminders(), out = r.filter(function (x) { return x.key !== k; });
      var on = out.length === r.length;
      if (on) out.push({key: k, ch: Store.slim(ch), title: p.title, start: p.start, stop: p.stop});
      Store.reminders(out);
      toast(on ? '🔔  Påminnelse ' + hm(p.start) + ': ' + p.title + '. My TV behöver vara öppen.' : 'Påminnelsen borttagen.');
      return on;
    }
    var card = null, timer = 0;
    function check() {
      var now = Date.now(), r = Store.reminders();
      for (var i = 0; i < r.length; i++) if (r[i].start - now <= 60000 && !r[i].shown && r[i].stop > now) {
        r[i].shown = true;
        Store.reminders(r);
        show(r[i]);
        return;
      }
    }
    function show(rem) {
      if (!card) card = el('div', '', document.body);
      card.id = 'iprem';
      card.textContent = '';
      el('div', 'rt', card, (rem.start > Date.now() ? 'Börjar ' + hm(rem.start) : 'Börjar nu') + '  ·  ' + rem.ch.name);
      el('div', 'rn', card, rem.title);
      var b = el('div', 'ipbtns', card);
      btn(b, 'gold', 'Byt kanal', I.play, function () {
        hide();
        var ch = (have && find(rem.ch.name, rem.ch.epg)) || rem.ch;
        if (U.Player.isOpen()) U.Player.close();
        playerOpen([ch], 0, {title: rem.title});
        Store.reminders(Store.reminders().filter(function (x) { return x.key !== rem.key; }));
      });
      btn(b, '', 'Stäng', null, hide);
      card.className = 'on';
      clearTimeout(timer);
      timer = setTimeout(hide, 45000);
      try { if (navigator.vibrate) navigator.vibrate(120); } catch (e) {}
    }
    function hide() { if (card) card.className = ''; }
    setInterval(check, 20000);
    setTimeout(check, 3000);
    return {list: list, has: has, toggle: toggle};
  })();

  // MARK: - Förhandsvisningen (som appens i TV-guiden och Sport): det markerade spelas litet, en ström åt gången

  /** Öppnar spelaren i fullskärm: förhandsvisningen stängs först (abonnemanget kan ha en enda anslutning) och
   *  startar igen när spelaren stängs. */
  function playerOpen(list, at, o) {
    o = o || {};
    Pv.pause();
    var cb = o.onClose;
    o.onClose = function (c) { if (cb) cb(c); Pv.resume(); };
    U.Player.open(list, at, o);
  }

  var Pv = (function () {
    var box = null, video = null, msg = null, tEl = null, sEl = null, eng = null, cur = null, timer = 0, sound = false, playFn = null, paused = false;
    /** Rutan: bilden med ljudknappen, och vad som visas med Spela. */
    function mount(parent, before) {
      unmount();
      var b = el('div', 'ippv');
      if (before) parent.insertBefore(b, before); else parent.appendChild(b);
      var v = el('div', 'pvv', b);
      video = el('video', '', v);
      video.muted = !sound; video.playsInline = true; video.autoplay = true;
      video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
      msg = el('div', 'pvmsg', v, '');
      var snd = el('button', 'pvsnd', v, sound ? '🔊' : '🔇');
      snd.setAttribute('aria-label', 'Ljud i förhandsvisningen');
      snd.onclick = function (e) { e.stopPropagation(); sound = !sound; video.muted = !sound; snd.textContent = sound ? '🔊' : '🔇'; if (sound) video.play().catch(function () {}); };
      v.onclick = function () { if (playFn) playFn(); };
      var t = el('div', 'pvt', b);
      el('div', 'pvh', t, 'Förhandsvisning');
      tEl = el('b', '', t, '');
      sEl = el('span', '', t, '');
      var go = btn(t, 'gold', 'Spela', I.play, function () { if (playFn) playFn(); });
      go.className += ' small';
      box = b;
      return b;
    }
    /** Visar ch (efter en kort stund, så att det inte startar för varje tryck). want = det som ska visas, cur = det
     *  som spelas just nu; paused = spelaren eller ett ark är öppet, så det väntar. */
    var want = null;
    function show(ch, title, sub, onPlay) {
      if (!box) return;
      clearTimeout(timer);
      playFn = onPlay || null;
      tEl.textContent = title || (ch ? ch.name : '');
      sEl.textContent = sub || '';
      box.classList.toggle('empty', !ch);
      want = ch || null;
      if (!ch) { stopStream(); cur = null; msg.textContent = ''; return; }
      if (paused || (cur && cur.id === ch.id)) return;
      timer = setTimeout(function () { start(ch); }, 650);
    }
    function start(ch) {
      stopStream();
      cur = null;
      if (!box || !box.isConnected || paused || document.hidden || U.Player.isOpen() || want !== ch) return;
      cur = ch;
      msg.textContent = 'Startar…';
      var mine = ch;
      eng = MobilStrom.play(video, MobilStrom.plan(ch.hls || ch.ts, ch.ts, video), {
        wait: 10000, hlsConfig: {maxBufferLength: 8, capLevelToPlayerSize: true, startLevel: 0},
        ok: function () { if (cur === mine) msg.textContent = ''; },
        fail: function (tried) {
          if (cur !== mine) return;
          msg.textContent = 'Går inte att förhandsvisa (provade ' + tried.join(', ') + '). Frågar servern…';
          MobilStrom.probe(ch.ts || ch.hls, function (why) { if (cur === mine) msg.textContent = 'Går inte att förhandsvisa: ' + why; });
        }
      });
    }
    function stopStream() { if (eng) { eng.stop(); eng = null; } }
    function stop() { clearTimeout(timer); stopStream(); cur = null; want = null; paused = false; }
    function pause() { clearTimeout(timer); stopStream(); cur = null; paused = true; }
    function resume() {
      paused = false;
      clearTimeout(timer);
      if (want && box && box.isConnected) { var c = want; timer = setTimeout(function () { start(c); }, 400); }
    }
    function unmount() { stop(); if (box && box.parentNode) box.parentNode.removeChild(box); box = null; }
    document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); else resume(); });
    return {mount: mount, show: show, stop: stop, pause: pause, resume: resume, unmount: unmount};
  })();

  // MARK: - Skalet: flikarna överst, vänsterkolumnen, listor som ritas efter hand

  var host = null, bar = null, body = null, tab = null, V = {};

  function draw(section, sub) {
    host = section;
    host.textContent = '';
    bar = el('div', 'iptabs', host);
    body = el('div', 'ipbody', host);
    open(sub || tab || 'sport');
  }

  function drawTabs() {
    bar.textContent = '';
    TABS.forEach(function (t) {
      var b = el('button', 'iptab' + (t[0] === tab ? ' on' : ''), bar, t[1]);
      b.onclick = function () { if (t[0] === tab) { host.scrollTo({top: 0, behavior: 'smooth'}); return; } open(t[0]); };
    });
    var on = bar.querySelector('.on');
    if (on) bar.scrollLeft = Math.max(0, on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2);
  }

  function leave() {
    clearInterval(V.gTimer); clearTimeout(V.trTimer); clearInterval(V.sTimer);
    Sport.leave();
    Pv.unmount();
    (V.ios || []).forEach(function (o) { o.disconnect(); });
    try { Ts.abort(); Mkv.abort(); } catch (e) {}
    V = {};
  }

  function open(name) {
    if (!host) return;
    if (TABS.every(function (t) { return t[0] !== name; })) name = 'sport';
    leave();
    tab = name;
    drawTabs();
    try { history.replaceState(null, '', '#iptv/' + name); } catch (e) {}
    body.textContent = '';
    host.scrollTop = 0;
    if (name === 'settings') { buildSettings(); return; }
    if (!U.iptvReady()) { U.needIptv(body); return; }
    if (name === 'films' || name === 'series') { buildVod(name); return; }
    if (!have) {
      el('div', 'spin', body);
      el('p', 'iphint center', body, 'Hämtar dina kanaler…');
      load(false, function () {
        if (tab !== name) return;
        if (loadErr) { body.textContent = ''; var c = el('div', 'card empty', body); el('b', '', c, 'Kanallistan gick inte att läsa'); el('div', '', c, loadErr.message); return; }
        render();
      });
      return;
    }
    render();
  }
  function render() {
    body.textContent = '';
    ({favs: buildFavs, sport: buildSport, live: buildLive, guide: buildGuide})[tab]();
  }
  function redraw() { if (host && host.isConnected && !host.hidden) open(tab); }

  var wasWide = wide();
  window.addEventListener('resize', function () {
    clearTimeout(V.rz);
    var t = setTimeout(function () { if (wide() !== wasWide) { wasWide = wide(); if (tab && tab !== 'settings') redraw(); } }, 250);
    V.rz = t;
  });

  /** Vänsterkolumnen, mitten och (Live) högerkolumnen. På telefonen syns bara mitten; vänsterkolumnen blir sel. */
  function cols(cls, side) {
    var c = el('div', 'ipcols ' + cls + (side ? ' hasside' : ''), body);
    var o = {c: c, left: el('div', 'ipleft', c), mid: el('div', 'ipmid', c)};
    o.sel = el('div', 'ipsel', o.mid);
    o.content = el('div', 'ipcontent', o.mid);
    if (side) o.side = el('div', 'ipside', c);
    return o;
  }

  /**
   * Appens vänsterkolumn: en lista på en stor skärm; på telefonen en knapprad (få val) eller en knapp som öppnar listan.
   * opts: {title, chips, render(item, row), pick(item, i) → false när valet inte ska markeras än, after(item, i)}.
   */
  function picker(P, items, at, opts) {
    var api = {items: items, at: at};
    function choose(i) {
      if (opts.pick && opts.pick(api.items[i], i) === false) return;
      api.at = i;
      paint();
      if (opts.after) opts.after(api.items[i], i);
    }
    // Egna lådor i kolumnerna, så att det som ligger under (statusraden, förhandsvisningen) får vara kvar.
    var lh = el('div', 'iplh', P.left), sh = el('div', 'iplh', P.sel);
    function paint() {
      lh.textContent = '';
      var l = el('div', 'iplist', lh);
      api.items.forEach(function (it, i) {
        var r = el('button', 'iprow pick' + (i === api.at ? ' on' : '') + (it.cls ? ' ' + it.cls : ''), l);
        opts.render(it, r);
        r.onclick = function () { choose(i); };
      });
      sh.textContent = '';
      if (opts.chips) {
        var ch = el('div', 'ipchips', sh);
        api.items.forEach(function (it, i) {
          var b = el('button', 'ipchip' + (i === api.at ? ' on' : '') + (it.cls ? ' ' + it.cls : ''), ch);
          opts.render(it, b);
          b.onclick = function () { choose(i); };
        });
        var on = ch.querySelector('.on');
        if (on) setTimeout(function () { if (on.offsetLeft + on.offsetWidth > ch.scrollLeft + ch.clientWidth) ch.scrollLeft = on.offsetLeft + on.offsetWidth - ch.clientWidth + 24; }, 0);
      } else {
        var cur = api.items[api.at], d = el('button', 'ipdrop', sh);
        if (cur) opts.render(cur, d);
        svg(I.down, d);
        d.onclick = list;
      }
    }
    function list() {
      var p = pop('iplistpop', opts.title || ''), l = el('div', 'iplist', p.box);
      api.items.forEach(function (it, i) {
        var r = el('button', 'iprow pick' + (i === api.at ? ' on' : '') + (it.cls ? ' ' + it.cls : ''), l);
        opts.render(it, r);
        r.onclick = function () { p.close(); choose(i); };
      });
      setTimeout(function () { var on = l.querySelector('.on'); if (on) on.scrollIntoView({block: 'center'}); }, 30);
    }
    api.set = function (list2, i) { api.items = list2; if (i !== undefined) api.at = Math.max(0, Math.min(i, list2.length - 1)); paint(); };
    api.current = function () { return api.items[api.at]; };
    api.paint = paint;
    api.select = function (i) { api.at = i; paint(); };
    paint();
    return api;
  }

  /** Långa listor (tusentals kanaler) ritas efter hand, medan du rullar. */
  function fill(host2, items, render, step, empty) {
    host2.textContent = '';
    if (!items.length) { el('div', 'ipempty', host2, empty || 'Inget här.'); return; }
    var shown = 0, sentinel = null, io = null;
    function more() {
      var end = Math.min(items.length, shown + (step || 120)), frag = document.createDocumentFragment();
      for (var i = shown; i < end; i++) render(items[i], i, frag);
      if (sentinel) host2.insertBefore(frag, sentinel); else host2.appendChild(frag);
      shown = end;
      if (shown >= items.length && sentinel) { io.disconnect(); sentinel.remove(); sentinel = null; }
    }
    more();
    if (shown < items.length) {
      sentinel = el('button', 'ipmore', host2, 'Visa fler (' + (items.length - shown) + ')');
      sentinel.onclick = more;
      if ('IntersectionObserver' in window) {
        io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) more(); }, {rootMargin: '700px'});
        io.observe(sentinel);
        (V.ios = V.ios || []).push(io);
      }
    }
  }

  function groupRender(g, r) {
    el('span', 'nm', r, g.name);
    tag(r, g.lang);
    if (Lock.locked(g)) el('span', 'n', r, '🔒');
    else if (g.n) el('span', 'n', r, String(g.n));
  }

  function progressBar(parent, p) {
    var now = Date.now(), b = el('div', 'ipprogress', parent), f = el('i', '', b);
    f.style.width = Math.min(100, Math.max(0, (now - p.start) / (p.stop - p.start) * 100)) + '%';
  }

  // MARK: - Live (grupper → kanaler → kanalens panel)

  function liveGroups() { return [Search.item('live')].concat(groupItems()); }

  function buildLive() {
    var P = V.P = cols('iplive', true), items = liveGroups(), at = 3;
    V.groups = picker(P, items, at, {title: 'Grupper', render: groupRender, pick: function (g, i) {
      if (g.id === '*edit') { editor('groups'); return false; }
      if (g.id === '*search') {
        askChannels('live', function (q) { if (q === null || tab !== 'live') return; V.groups.items[0] = Search.item('live'); V.groups.select(0); showGroup(); });
        return false;
      }
      if (Lock.locked(g)) { Lock.ask(function (ok) { if (ok && tab === 'live') { V.groups.set(liveGroups(), i); showGroup(); } }); return false; }
    }, after: function () { showGroup(); }});
    showGroup(Store.lastChannel());
  }

  function showGroup(selectCh) {
    var g = V.groups.current(), list = channelsOf(g);
    V.grab = false;
    if (g && g.id === '*search' && g.n !== (g.q ? list.length : 0)) { g.n = g.q ? list.length : 0; V.groups.paint(); }
    V.chans = list;
    V.empty = g && g.id === '*edit' ? 'Tryck för att flytta grupper, dölja dem du inte vill se och låsa grupper med föräldralåset.'
      : g && g.id === '*search' ? searchHint(g.q, 'kanaler')
      : g && Lock.locked(g) ? '🔒  Låst med föräldralåset. Tryck på gruppen och skriv PIN-koden.' : 'Inga kanaler här.';
    // Markerad: kanalen du såg senast (som appen); på en stor skärm annars den första, för panelen bredvid.
    var cur = wide() ? list[0] || null : null;
    if (selectCh) for (var i = 0; i < list.length; i++) if (list[i].id === selectCh.id) { cur = list[i]; break; }
    V.sel = cur;
    drawChans();
    if (wide()) side(cur);
  }

  function drawChans() {
    var c = V.P.content;
    c.textContent = '';
    if (V.grab) {
      var gb = el('div', 'ipgrab', c);
      el('span', '', gb, '▲ ▼ flyttar kanalerna. Ordningen sparas.');
      btn(gb, 'gold', 'Klar', null, function () { V.grab = false; toast('Sparat.'); drawChans(); });
    }
    var l = el('div', 'iplist chans', c);
    fill(l, V.chans, chanRow, V.grab ? V.chans.length : 120, V.empty);
  }

  function chanRow(ch, i, parent) {
    var r = el('div', 'iprow ch' + (V.sel && V.sel.id === ch.id ? ' on' : ''), parent);
    r.dataset.id = ch.id;
    logo(r, ch.logo, ch.name);
    var t = el('div', 'tx', r);
    el('b', '', t, ch.name);
    if (Store.isFav(ch)) el('span', 'star', r, '★');
    if (V.grab) {
      var u = el('button', 'ipicon', r); svg(I.up, u); u.disabled = i === 0; u.onclick = function (e) { e.stopPropagation(); moveChannel(i, -1); };
      var d = el('button', 'ipicon', r); svg(I.down, d); d.disabled = i === V.chans.length - 1; d.onclick = function (e) { e.stopPropagation(); moveChannel(i, 1); };
      return;
    }
    var m = el('button', 'ipicon', r);
    svg(I.more, m);
    m.setAttribute('aria-label', 'Kanalen: tablå, favorit, ljud och undertext');
    m.onclick = function (e) { e.stopPropagation(); side(ch); };
    r.onclick = function () { playChannel(i); };
  }

  function markSel(ch) {
    V.sel = ch;
    if (!V.P) return;
    [].forEach.call(V.P.content.querySelectorAll('.iprow.ch'), function (r) { r.classList.toggle('on', !!ch && r.dataset.id === ch.id); });
  }

  /** Appens högra kolumn: tablån, Spela, favorit, flytta och kanalens ljud och undertext. */
  function side(ch) {
    markSel(ch);
    var p = null, h;
    if (wide()) { h = V.P.side; h.textContent = ''; }
    else { if (!ch) return; p = pop('ipsidepop', ''); h = p.box; }
    if (!ch) { el('div', 'ipempty', h, ''); return; }
    var head = el('div', 'iphead', h);
    logo(head, ch.logo, ch.name, 'big');
    var ht = el('div', 'ht', head);
    el('h3', '', ht, ch.name);
    var g = groupById(ch.cat);
    if (g) el('span', '', ht, g.name);
    var bs = el('div', 'ipbtns col', h);
    btn(bs, 'gold', 'Spela', I.play, function () { if (p) p.close(); var at = V.chans.indexOf(ch); playChannel(at < 0 ? 0 : at, at < 0 ? [ch] : null); });
    var fav = btn(bs, '', Store.isFav(ch) ? '★  Ta bort från favoriter' : '☆  Lägg till i favoriter', null, function () {
      var on = Store.toggleFav(ch);
      toast(on ? 'Tillagd i favoriter' : 'Borttagen från favoriter');
      relabel(fav, on ? '★  Ta bort från favoriter' : '☆  Lägg till i favoriter');
      drawChans();
    });
    var gnow = V.groups && V.groups.current();
    if (gnow && gnow.id !== '*all' && gnow.id !== '*recent' && gnow.id !== '*search' && V.chans.length > 1 && V.chans.indexOf(ch) >= 0) {
      btn(bs, '', '↕  Flytta i listan', null, function () { if (p) p.close(); V.grab = true; drawChans(); toast('▲ ▼ flyttar kanalerna · Klar när du är klar', 5000); });
    }
    var tr = el('div', 'iptracks', h), progs = el('div', 'ipprogs', h);
    el('div', 'spin small', progs);
    guideOf(ch, function (list) {
      progs.textContent = '';
      if (!list.length) { el('p', 'iphint', progs, 'Ingen tablå för den här kanalen.'); return; }
      var now = Date.now();
      for (var i = 0; i < list.length && i < 4; i++) progRow(progs, list[i], now);
    });
    chanTracks(ch, tr);
  }

  function progRow(parent, pr, now) {
    var live = pr.start <= now && now < pr.stop, row = el('div', 'ipprog' + (live ? ' now' : ''), parent);
    el('span', 'time', row, hm(pr.start));
    var tt = el('div', 'tt', row);
    el('div', 'pt', tt, pr.title);
    if (live) { progressBar(tt, pr); if (pr.desc) el('div', 'pd', tt, pr.desc); }
    return row;
  }

  var trOf = {};
  /** Kanalens ljud och undertexter (Ts.tracks läser strömmens början en stund efter att panelen öppnats). */
  function chanTracks(ch, h) {
    clearTimeout(V.trTimer);
    var known = Ts.known(ch);
    if (known !== undefined) { trOf[ch.id] = trOf[ch.id] || trackState(known); trackRows(h, trOf[ch.id]); return; }
    V.trTimer = setTimeout(function () {
      if (!h.isConnected) return;
      el('div', 'ipnote', h, 'Läser ljud och undertexter…');
      Ts.tracks(ch, function (t) {
        trOf[ch.id] = trackState(t);
        if (h.isConnected) trackRows(h, trOf[ch.id]);
      });
    }, 900);
  }

  function moveChannel(a, d) {
    var l = V.chans, b = a + d;
    if (b < 0 || b >= l.length) return;
    var t = l[a]; l[a] = l[b]; l[b] = t;
    var g = V.groups.current();
    if (g.id === '*fav') {
      var favs = Store.favs(), lives = l.slice(), out = [], k = 0;
      for (var i = 0; i < favs.length; i++) out.push(favs[i].kind === 'live' && k < lives.length ? lives[k++] : favs[i]);
      Store.setFavs(out);
    } else Store.chanOrder(g.id, l.map(function (c) { return c.id; }));
    var y = host.scrollTop;
    drawChans();
    host.scrollTop = y;
  }

  function playChannel(at, list) {
    list = list || V.chans;
    if (!list || !list.length) return;
    clearTimeout(V.trTimer);
    Ts.abort();
    var ch = list[at];
    playerOpen(list, at, {pick: pickOf(trOf[ch.id]), onClose: function (c) {
      if (tab !== 'live' || !V.P) return;
      markSel(c);
      if (wide()) side(c);
    }});
  }

  // MARK: - TV-guide (rutnätet: kanalerna under en tidslinje, 6 timmar framåt, rullas i sidled)

  var STEP = 30 * 60000, SPAN = 6 * 3600000;
  function floorStep(t) { return t - t % STEP; }

  function buildGuide() {
    var P = V.P = cols('ipguide');
    var items = [Search.item('guide')].concat(groupItems().filter(function (g) { return g.id !== '*edit' && g.id !== '*recent'; }));
    var start = 0;
    for (var i = 0; i < items.length; i++) if (items[i].id === '*fav' && channelsOf(items[i]).length) { start = i; break; } else if (items[i].id === '*all') start = i;
    V.groups = picker(P, items, start, {title: 'Grupper', render: groupRender, pick: function (g, k) {
      if (g.id === '*search') {
        askChannels('guide', function (q) { if (q === null || tab !== 'guide') return; V.groups.items[0] = Search.item('guide'); V.groups.select(0); pickGroup(); });
        return false;
      }
      if (Lock.locked(g)) { Lock.ask(function (ok) { if (ok && tab === 'guide') { V.groups.select(k); pickGroup(); } }); return false; }
    }, after: function () { pickGroup(); }});
    pickGroup();
  }
  function pickGroup() {
    var g = V.groups.current(), rows = channelsOf(g);
    if (g && g.id === '*search') { g.n = rows.length; V.groups.paint(); }
    var empty = g && Lock.locked(g) ? '🔒  Låst med föräldralåset. Tryck på gruppen och skriv PIN-koden.' : g && g.id === '*search' ? searchHint(g.q, 'kanaler') : 'Inga kanaler här.';
    grid(V.P.content, rows, empty, null);
  }

  /** Rutnätet; fixed = funktionen som ger raderna (Favoriter → Kanaler: en kanal som tas bort försvinner). */
  function grid(h, rows, empty, fixed) {
    h.textContent = '';
    clearInterval(V.gTimer);
    if (!rows.length) { el('div', 'ipempty', h, empty); return; }
    var t0 = floorStep(Date.now()), CH = wide() ? 210 : 118;
    var ppm = wide() ? Math.max(6, (h.clientWidth - CH - 20) / 150) : 5.4, W = Math.round(SPAN / 60000 * ppm);
    function px(t) { return (t - t0) / 60000 * ppm; }
    el('p', 'iphint', h, 'Tryck på kanalen för att förhandsvisa den (igen: spela eller favorit). Tryck på det som går nu för att se kanalen, på ett senare program för en påminnelse (🔔). Svep i sidled för senare.');
    var sc = el('div', 'ipgscroll', h), wrap = el('div', 'ipgwrap', sc);
    // Förhandsvisningen: i vänsterkolumnen på en stor skärm, annars ovanför rutnätet.
    if (wide() && V.P) Pv.mount(V.P.left); else Pv.mount(h, sc);
    var sel = 0;
    function preview(i) {
      sel = i;
      [].forEach.call(gbody.querySelectorAll('.ipgrow'), function (r) { r.classList.toggle('sel', r._i === i); });
      var ch = rows[i];
      if (!ch) { Pv.show(null); return; }
      Pv.show(ch, ch.name, '', function () { playRows(rows, i, ch); });
      guideOf(ch, function (list) {
        if (sel !== i) return;
        var now = Date.now();
        for (var k = 0; k < list.length; k++) if (list[k].start <= now && now < list[k].stop) { Pv.show(ch, ch.name, 'Nu: ' + list[k].title, function () { playRows(rows, i, ch); }); break; }
      });
    }
    wrap.style.width = (CH + W) + 'px';
    var head = el('div', 'ipghead', wrap), corner = el('div', 'ipgcorner', head, 'Idag');
    corner.style.width = CH + 'px';
    for (var t = t0; t < t0 + SPAN; t += STEP) { var k = el('div', 'tick', head, hm(t)); k.style.left = (CH + px(t)) + 'px'; }
    var gbody = el('div', 'ipgbody', wrap), nl = el('div', 'ipnow', wrap);
    function placeNow() { nl.style.left = (CH + px(Date.now())) + 'px'; }
    placeNow();
    V.gTimer = setInterval(placeNow, 60000);
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); e.target._load(); } });
    }, {rootMargin: '200px'}) : null;
    if (io) (V.ios = V.ios || []).push(io);
    fill(gbody, rows, function (ch, i, parent) {
      var r = el('div', 'ipgrow' + (i === sel ? ' sel' : ''), parent), c = el('button', 'ipgch', r);
      r._i = i;
      c.style.width = CH + 'px';
      logo(c, ch.logo, ch.name);
      el('span', 'nm', c, ch.name);
      if (Store.isFav(ch)) el('span', 'star', c, '★');
      c.onclick = function () { if (sel === i) chanPop(ch, rows, i, fixed); else preview(i); };
      var lane = el('div', 'iplane', r);
      lane.style.width = W + 'px';
      r._load = function () {
        guideOf(ch, function (list) {
          lane.textContent = '';
          if (!list.length) { var n = el('div', 'cell none', lane, 'Ingen tablå'); n.style.width = Math.min(W, 260) + 'px'; return; }
          var now = Date.now();
          list.forEach(function (p) {
            if (p.stop <= t0 || p.start >= t0 + SPAN) return;
            var x = Math.max(0, px(p.start)), w = Math.min(W, px(p.stop)) - x;
            var cell = el('button', 'cell' + (p.start <= now && now < p.stop ? ' now' : '') + (Rem.has(ch, p) ? ' rem' : ''), lane);
            cell.style.left = x + 'px';
            cell.style.width = Math.max(4, w - 4) + 'px';
            if (w > 30) el('span', 'ct', cell, (Rem.has(ch, p) ? '🔔 ' : '') + p.title);
            cell.onclick = function () { progPop(ch, p, rows, i, function () { r._load(); }); };
          });
        });
      };
      if (io) setTimeout(function () { io.observe(r); }, 0); else r._load();
    }, 60, empty);
    preview(0);
  }

  /** Ett program: titel, tid, beskrivning; Spela om det går nu, annars påminnelsen (som OK i appens TV-guide). */
  function progPop(ch, pr, rows, i, after) {
    var now = Date.now(), live = pr.start <= now, p = pop('ipprogpop', pr.title);
    el('div', 'ipsub', p.box, hm(pr.start) + '–' + hm(pr.stop) + '  ·  ' + ch.name + (live ? '  ·  Pågår' : pr.start - now > 86400000 ? '  ·  ' + day(pr.start) : ''));
    if (live) progressBar(p.box, pr);
    if (pr.desc) el('p', 'ipplot', p.box, pr.desc);
    var b = el('div', 'ipbtns', p.box);
    if (live) btn(b, 'gold', 'Spela kanalen', I.play, function () { p.close(); playRows(rows, i, ch); });
    else {
      var rb = btn(b, 'gold', Rem.has(ch, pr) ? 'Ta bort påminnelsen' : '🔔  Påminn mig', null, function () {
        var on = Rem.toggle(ch, pr);
        relabel(rb, on ? 'Ta bort påminnelsen' : '🔔  Påminn mig');
        if (after) after();
      });
      btn(b, '', 'Se kanalen nu', I.play, function () { p.close(); playRows(rows, i, ch); });
    }
  }
  function chanPop(ch, rows, i, fixed) {
    var p = pop('ipprogpop', ch.name), b = el('div', 'ipbtns', p.box);
    btn(b, 'gold', 'Spela', I.play, function () { p.close(); playRows(rows, i, ch); });
    var f = btn(b, '', Store.isFav(ch) ? '★  Ta bort favorit' : '☆  Lägg till favorit', null, function () {
      var on = Store.toggleFav(ch);
      toast(on ? 'Tillagd i favoriter' : 'Borttagen från favoriter');
      relabel(f, on ? '★  Ta bort favorit' : '☆  Lägg till favorit');
      if (fixed) { p.close(); showSection(); }
    });
    var progs = el('div', 'ipprogs', p.box);
    guideOf(ch, function (list) { var now = Date.now(); for (var k = 0; k < list.length && k < 5; k++) progRow(progs, list[k], now); });
  }
  function playRows(rows, i, ch) {
    if (rows[i] !== ch) i = Math.max(0, rows.indexOf(ch));
    playerOpen(rows, i, {});
  }

  // MARK: - Sport (som sport.js: sport.json från GitHub-jobbet, Barça och Sirius först)

  var Sport = (function () {
    var BARCA = ['https://api.github.com/repos/MrOrtiiz/my-tv/contents/data/barca.json?ref=main', 'https://raw.githubusercontent.com/MrOrtiiz/my-tv/main/data/barca.json'];
    var FEED = ['https://raw.githubusercontent.com/MrOrtiiz/my-tv/sport-data/sport.json', 'https://api.github.com/repos/MrOrtiiz/my-tv/contents/sport.json?ref=sport-data'];
    var MAX = 180, AHEAD = 24 * 3600000, STALE = 12 * 3600000;
    var SPORT = /sport|deport|\bnba\b|basket|\bf1\b|formula|motor|eurosport|tennis|tenis|hockey|\bnhl\b|\bufc\b|fight|golf|rugby|cycling|ciclismo|f[uú]tbol|football|soccer|fotboll|laliga|la liga|premier|champions|dazn|espn|bein|eleven|movistar\s*(liga|deport|campeones|f[uú]tbol)|m\+\s*(liga|deport|campeones)|tnt sport|sky sport|tv4 sport|v sport|viaplay|c more|arena|\btudn\b|\bgol\b|win sports|tyc|fox sports|supersport|setanta|ziggo sport|canal\+\s*sport/i;
    var MATCH = /\S\s+(vs\.?|v\.?|–|—|-)\s+\S/i;
    var EVENT = /grand prix|\bgp\b|formula|f[oó]rmula 1|\bf1\b|motogp|ufc|boxing|boxeo|boxning|\bnba\b|\bnhl\b|\bnfl\b|tour de|giro|vuelta|atp|wta|wimbledon|roland|open\b|golf|\bpga\b|race|carrera/i;
    var NOT = /highlight|resumen|res[uú]menes|magazine|revista|noticias|news|preview|previa|post[\s-]?partido|an[aá]lisis|tertulia|programa|repetici[oó]n|replay|\(r\)|\brepris|diferido|\bclassic|cl[aá]sico hist|documental|studio|estudio|the debate|countdown|goals? of|goles de|best of|lo mejor/i;
    var FOOTBALL = /laliga|la liga|premier league|champions|europa league|conference league|allsvenskan|superettan|serie a|bundesliga|ligue 1|eredivisie|primeira|liga mx|copa|supercopa|f[uú]tbol|football|soccer|fotboll|uefa|fifa|mundial|world cup|eurocopa|\bfc\b|\bcf\b|\bif\b|\bfk\b|\bsk\b|united|\bcity\b|real |atl[eé]tico|barcelona|bar[cç]a|madrid|sevilla|valencia|betis|villarreal|athletic|osasuna|girona|liverpool|chelsea|arsenal|tottenham|newcastle|juventus|milan|inter|napoli|roma|bayern|dortmund|leverkusen|psg|marseille|ajax|psv|benfica|porto|sporting|celtic|rangers|aik|djurg[aå]rden|hammarby|malm[oö]|g[oö]teborg|elfsborg|h[aä]cken|boca|river|am[eé]rica|chivas|tigres|monterrey/i;
    var BARCA_RE = /bar[cç]a|barcelona/i;
    var FAVS = [['Barça', BARCA_RE], ['Sirius', /\bsirius\b/i]];
    var SPORTS = [
      ['f1', 'F1', /\bf1\b|formula\s*1|f[oó]rmula\s*1|formel\s*1|grand prix de f|\bf1 (gp|grand)/i],
      ['motor', 'Motorsport', /motogp|moto\s*gp|nascar|indycar|rally|\bwrc\b|\bwec\b|endurance|superbike|\bdtm\b|formula\s*e\b|le mans|porsche|carrera cup|supercup|autorace|\d+\s*(horas|hours|uur|timmar|heures|ore)\b|\bgt3?\b|\btcr\b|touring car|dakar|karting|grand prix|\bgp\b|speedway|motocross/i],
      ['basket', 'Basket', /\bnba\b|\bwnba\b|basket|baloncesto|b[aà]squet|euroleague|euroliga|\bacb\b|basketligan/i],
      ['hockey', 'Hockey', /\bnhl\b|hockey|\bshl\b|\bkhl\b|hockeyallsvenskan/i],
      ['tennis', 'Tennis', /tennis|tenis|\batp\b|\bwta\b|wimbledon|roland garros|us open|australian open|davis cup/i],
      ['fight', 'Kampsport', /\bufc\b|\bmma\b|boxing|boxeo|boxning|\bwwe\b|kickbox|fight night/i],
      ['nfl', 'Amerikansk fotboll', /\bnfl\b|super bowl|american football|f[uú]tbol americano|college football/i],
      ['golf', 'Golf', /\bgolf|\bpga\b|dp world tour|ryder cup|\blpga\b/i],
      ['cycling', 'Cykling', /cycling|ciclismo|cykling|tour de france|giro d|vuelta a|\buci\b/i],
      ['handball', 'Handboll', /handball|balonmano|handboll|\behf\b/i],
      ['rugby', 'Rugby', /rugby|six nations|seis naciones/i],
      ['football', 'Fotboll', null],
      ['other', 'Övrig sport', null]
    ];
    var FOOTBALL_AT = 11;
    var barca = null, barcaAt = 0, feed = null, feedAt = 0, feedTried = 0, S = null;

    function sportName(id) { for (var i = 0; i < SPORTS.length; i++) if (SPORTS[i][0] === id) return SPORTS[i][1]; return ''; }
    function clean(t) { return String(t || '').replace(/^\s*(live|en vivo|en directo|directo|direkt)\s*[:\-–|]\s*|^\s*\((d|en vivo|directo|live)\)\s*/i, '').replace(/\s*\((en )?(vivo|directo|live)\)\s*/ig, ' ').replace(/\s+/g, ' ').trim(); }
    function nkey(t) { return clean(t).toLowerCase().replace(/[^a-z0-9]+/g, ''); }
    function favOf(t) { for (var f = 0; f < FAVS.length; f++) if (FAVS[f][1].test(t)) return FAVS[f][0]; return ''; }
    function cat(sp, n) { return {id: sp[0], name: sp[1], n: n || 0, cls: sp[0] === 'barca' ? 'barca' : ''}; }
    function searchCat(n) { var s = Search.item('sport'); return {id: 'search', name: s.name, n: s.q ? n : 0}; }
    function findEvents(q) {
      var all = ((S && S.all) || []).concat((S && S.barcaMore) || []);
      return Search.filter(all, q, function (e) { return [e.title, e.desc, sportName(e.sport), e.channels.map(function (c) { return c.name; }).join(' ')].join(' '); },
        function (e) { return e.title; });
    }

    function get(url, done) {
      fetch(url, {headers: url.indexOf('api.github.com') >= 0 ? {Accept: 'application/vnd.github.raw+json'} : {}, cache: 'no-store'})
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (d) { done(d); }).catch(function () { done(null); });
    }
    function loadBarca(done) {
      if (barca && Date.now() - barcaAt < 30 * 60000) { done(); return; }
      (function next(i) {
        if (i >= BARCA.length) { done(); return; }
        get(BARCA[i], function (d) { if (d && d.matches) { barca = d; barcaAt = Date.now(); done(); } else next(i + 1); });
      })(0);
    }
    function loadFeed(done) {
      if (feed && Date.now() - feedAt < 15 * 60000) { done(); return; }
      if (!feed && Date.now() - feedTried < 2 * 60000) { done(); return; }
      feedTried = Date.now();
      (function next(i) {
        if (i >= FEED.length) { done(); return; }
        get(FEED[i] + (i === 0 ? '?t=' + Math.floor(Date.now() / 300000) : ''), function (d) {
          if (d && d.ev && d.ch) { feed = d; feedAt = Date.now(); done(); } else next(i + 1);
        });
      })(0);
    }
    function feedOk() { return !!(feed && Date.now() - feed.updated < STALE); }

    function sportChannels() {
      var by = {es: [], en: [], sv: [], xx: []}, out = [];
      shownGroups().forEach(function (g) {
        if (Lock.locked(g)) return;
        var all = channelsOf(g), byGroup = SPORT.test(g.name);
        for (var i = 0; i < all.length; i++) if (byGroup || SPORT.test(all[i].name)) {
          var l = Lang.of(g.name);
          if (l === 'xx') l = Lang.of(all[i].name, all[i].epg);
          (by[l] || by.xx).push(all[i]);
        }
      });
      for (var n = 0; out.length < MAX; n++) {
        var any = false;
        ['es', 'en', 'sv', 'xx'].forEach(function (l) { if (by[l][n] && out.length < MAX) { out.push(by[l][n]); any = true; } });
        if (!any) break;
      }
      return out;
    }

    function build() {
      var P = cols('ipsport');
      S = {P: P, read: 0, chans: [], loading: true, all: [], barcaMore: []};
      S.status = el('div', 'ipstatus', P.left);
      S.cats = picker(P, [searchCat(0), cat(['barca', 'Barça']), cat(SPORTS[FOOTBALL_AT])], 2, {title: 'Sport', chips: true, render: function (c, r) {
        el('span', 'nm', r, c.name);
        if (c.n) el('span', 'n', r, String(c.n));
      }, pick: function (c, i) {
        if (c.id === 'search') {
          ask({tab: 'sport', title: 'Sök i Sport', placeholder: 'Ett lag, en liga, en sport eller en kanal, t.ex. Sirius, NBA, DAZN',
            find: function (q, cb) { cb(findEvents(q)); }, name: function (e) { return (e.live ? 'NU  ' : hm(e.start) + '  ') + e.title; },
            sub: function (e) { return sportName(e.sport); }}, function (q) {
            if (q === null || !S) return;
            S.cats.items[0] = searchCat(q ? findEvents(q).length : 0);
            S.cats.select(0);
            show();
          });
          return false;
        }
      }, after: function () { show(); host.scrollTop = 0; }});
      var mine = S;
      // Statusraden sist i vänsterkolumnen, och på telefonen under knappraden.
      P.left.appendChild(S.status);
      S.status2 = el('div', 'ipstatus m', P.sel);
      if (wide()) Pv.mount(P.left); else Pv.mount(P.content);
      S.list = el('div', 'iplist events', P.content);
      el('div', 'spin', S.list);
      status();
      var waitN = 2;
      function ready() {
        if (S !== mine || --waitN) return;
        S.loading = false;
        if (feedOk()) { collect(); return; }
        S.chans = sportChannels();
        var left = S.chans.length;
        if (!left) { collect(); return; }
        S.chans.forEach(function (ch) {
          guideOf(ch, function () {
            if (S !== mine) return;
            S.read++;
            if (--left === 0 || S.read % 12 === 0) collect();
            status();
          });
        });
        status();
      }
      loadBarca(ready);
      loadFeed(ready);
      V.sTimer = setInterval(function () { if (S === mine && tab === 'sport') collect(); }, 60000);
    }

    function status() {
      if (!S) return;
      var t = S.loading ? 'Hämtar sporten…' : S.fromFeed ? S.all.length + ' sändningar · hela tablån ' + hm(feed.updated)
        : S.read < S.chans.length ? 'Läser tablån: ' + S.read + ' av ' + S.chans.length + ' sportkanaler' : S.chans.length + ' sportkanaler · ' + S.all.length + ' sändningar';
      S.status.textContent = t;
      if (S.status2) S.status2.textContent = t;
      if (!S.P.left.contains(S.status)) S.P.left.appendChild(S.status);
      if (!S.P.sel.contains(S.status2)) S.P.sel.appendChild(S.status2);
    }

    function feedChannels() {
      var byEpg = {}, out = [], i;
      if (feed._list === channels) return feed._map;
      for (i = 0; i < channels.length; i++) if (channels[i].epg) (byEpg[channels[i].epg] = byEpg[channels[i].epg] || []).push(channels[i]);
      for (i = 0; i < feed.ch.length; i++) {
        var f = feed.ch[i], got = (f[1] && byEpg[f[1]]) ? byEpg[f[1]].slice(0, 4) : [];
        if (!got.length) { var c = find(f[0], ''); if (c) got = [c]; }
        out.push(got);
      }
      feed._list = channels; feed._map = out;
      return out;
    }
    function allowed(c, fav, hidden) {
      var g = groupById(c.cat);
      if (!g) return true;
      if (Lock.locked(g)) return false;
      return !hidden[g.id] || !!fav;
    }
    function fromFeed(now, end) {
      var map = feedChannels(), hidden = Store.hidden(), list = [];
      for (var i = 0; i < feed.ev.length; i++) {
        var e = feed.ev[i];
        if (e.e <= now || e.s >= end) continue;
        var t = clean(e.t), fav = favOf(t), chans = [];
        for (var j = 0; j < e.c.length; j++) {
          var got = map[e.c[j]] || [];
          for (var k = 0; k < got.length; k++) if (chans.indexOf(got[k]) < 0 && allowed(got[k], fav, hidden)) chans.push(got[k]);
        }
        if (!chans.length) continue;
        list.push({title: t, desc: e.d || '', start: e.s, stop: e.e, channels: chans, sport: e.sp || 'other', barca: BARCA_RE.test(t), text: t});
      }
      return list;
    }
    function fromGuides(now, end) {
      var byKey = {}, list = [];
      S.chans.forEach(function (ch) {
        var g = guides[ch.id];
        var progs = g ? g.list : [];
        for (var i = 0; i < progs.length; i++) {
          var p = progs[i], t = clean(p.title);
          if (p.stop <= now || p.start >= end || !t || NOT.test(t)) continue;
          if (!MATCH.test(t) && !EVENT.test(t)) continue;
          var k = nkey(t) + '|' + Math.round(p.start / 600000), ev = byKey[k];
          if (!ev) {
            ev = byKey[k] = {title: t, desc: (p.desc || '').split(/[.\n]/)[0].slice(0, 90), start: p.start, stop: p.stop, channels: [], text: t + ' ' + (p.desc || '').slice(0, 200), barca: BARCA_RE.test(t)};
            list.push(ev);
          }
          if (ev.channels.indexOf(ch) < 0) ev.channels.push(ch);
        }
      });
      return list;
    }
    function barcaChans(m) {
      var out = [];
      (m.channels || []).forEach(function (n, j) {
        var c = find(n, (m.channel_ids || [])[j]), g = c && groupById(c.cat);
        if (c && out.indexOf(c) < 0 && !(g && Lock.locked(g))) out.push(c);
      });
      return out;
    }
    function sportOf(ev) {
      var names = ev.channels.map(function (c) { return c.name; }).join(' ');
      for (var i = 0; i < SPORTS.length; i++) if (SPORTS[i][2] && SPORTS[i][2].test(ev.text)) return SPORTS[i][0];
      if (FOOTBALL.test(ev.text)) return 'football';
      for (i = 0; i < SPORTS.length; i++) if (SPORTS[i][2] && SPORTS[i][2].test(names)) return SPORTS[i][0];
      return MATCH.test(ev.title) ? 'football' : 'other';
    }

    function collect() {
      if (!S) return;
      var now = Date.now(), end = now + AHEAD;
      S.fromFeed = feedOk();
      var list = S.fromFeed ? fromFeed(now, end) : fromGuides(now, end);
      var bm = barca && barca.matches && barca.matches[0];
      if (bm && bm.stop > now) {
        var found = null;
        for (var i = 0; i < list.length; i++) if (list[i].barca && (!list[i].sport || list[i].sport === 'football') && Math.abs(list[i].start - bm.start) < 3 * 3600000 && (!found || list[i].channels.length > found.channels.length)) found = list[i];
        var chans = barcaChans(bm);
        if (found) { found.title = bm.title; found.desc = bm.competition || found.desc; chans.forEach(function (c) { if (found.channels.indexOf(c) < 0) found.channels.push(c); }); found.next = true; found.sport = 'football'; }
        else list.push({title: bm.title, desc: bm.competition || '', start: bm.start, stop: bm.stop, channels: chans, sport: 'football', barca: true, next: true, text: bm.title});
      }
      var favs = (feedOk() && feed.fav) || [], nextOf = {};
      favs.forEach(function (m) {
        if (m.e <= now || nextOf[m.team]) return;
        nextOf[m.team] = m;
        var hit = null;
        for (var i2 = 0; i2 < list.length; i2++) if ((!list[i2].sport || list[i2].sport === 'football') && favOf(list[i2].title) === m.team && Math.abs(list[i2].start - m.s) < 90 * 60000) hit = list[i2];
        if (hit) hit.next = true;
        else list.push({title: m.t, desc: m.comp, start: m.s, stop: m.e, channels: [], sport: 'football', next: true, text: m.t});
      });
      list.forEach(function (ev) {
        ev.channels.sort(function (a, b) { return Lang.rank(a.name, a.epg) - Lang.rank(b.name, b.epg); });
        ev.live = ev.start <= now && now < ev.stop;
        if (!ev.sport) ev.sport = sportOf(ev);
        ev.fav = ev.sport === 'football' && MATCH.test(ev.title) ? favOf(ev.title) : '';
        var known = ev.fav === 'Barça' ? (barca && barca.matches ? barca.matches.map(function (m) { return m.start; }) : null)
          : ev.fav && feedOk() && feed.fav_ok ? favs.filter(function (m) { return m.team === ev.fav; }).map(function (m) { return m.s; }) : null;
        if (ev.fav && !ev.next && known) {
          var real = false;
          known.forEach(function (t) { if (Math.abs(t - ev.start) < 90 * 60000) real = true; });
          if (!real) { ev.fav = ''; ev.replay = true; }
        }
        ev.barca = ev.fav === 'Barça';
        ev.other = ev.channels.length && Lang.rank(ev.channels[0].name, ev.channels[0].epg) >= 3 ? 1 : 0;
      });
      list.sort(function (a, b) { return (!!b.fav - !!a.fav) || (a.other - b.other) || (b.live - a.live) || (a.start - b.start); });
      S.all = list;
      S.barcaMore = [];
      ((barca && barca.matches) || []).forEach(function (m) {
        if (m.stop <= now) return;
        for (var i3 = 0; i3 < list.length; i3++) if (list[i3].barca && Math.abs(list[i3].start - m.start) < 3 * 3600000) return;
        S.barcaMore.push({title: m.title, desc: m.competition || '', start: m.start, stop: m.stop, channels: barcaChans(m), sport: 'football',
          barca: true, fav: 'Barça', next: true, other: 0, live: m.start <= now && now < m.stop, text: m.title});
      });
      var n = {}, cats = [];
      list.forEach(function (e) { n[e.sport] = (n[e.sport] || 0) + 1; if (e.barca) n.barca = (n.barca || 0) + 1; });
      cats.push(searchCat(Search.query('sport') ? findEvents(Search.query('sport')).length : 0));
      cats.push(cat(['barca', 'Barça'], (n.barca || 0) + S.barcaMore.length));
      cats.push(cat(SPORTS[FOOTBALL_AT], n.football || 0));
      SPORTS.forEach(function (sp) { if (sp[0] !== 'football' && n[sp[0]]) cats.push(cat(sp, n[sp[0]])); });
      var cur = S.cats.current(), at = 2;
      for (var c = 0; c < cats.length; c++) if (cur && cats[c].id === cur.id) at = c;
      S.cats.set(cats, at);
      show();
    }

    function show() {
      if (!S) return;
      var f = (S.cats.current() || {id: 'football'}).id, q = Search.query('sport');
      var evs = f === 'search' ? (q ? findEvents(q) : [])
        : f === 'barca' ? S.all.filter(function (e) { return e.barca; }).concat(S.barcaMore).sort(function (a, b) { return a.start - b.start; })
        : S.all.filter(function (e) { return e.sport === f; });
      var empty = S.loading ? 'Hämtar sporten…' : !S.fromFeed && S.read < S.chans.length ? 'Läser tablån för sportkanalerna…'
        : f === 'search' ? searchHint(q, 'sändningar') : !S.fromFeed && !S.chans.length ? 'Hittade inga sportkanaler i din lista.' : 'Inget i tablån de närmaste timmarna.';
      fill(S.list, evs, row, 80, empty);
      // Förhandsvisningen: den markerade sändningen (från början den första med en kanal).
      if (!S.sel || evs.indexOf(S.sel) < 0) S.sel = evs.filter(function (e) { return e.channels.length; })[0] || null;
      mark();
      status();
    }

    function row(ev, i, parent) {
      var now = Date.now(), r = el('button', 'iprow ev' + (ev.barca ? ' barca' : ev.fav === 'Sirius' ? ' sirius' : ev.fav ? ' fav' : ''), parent);
      var time = el('div', 'etime' + (ev.live ? ' live' : ''), r);
      if (!ev.live && new Date(ev.start).getDate() !== new Date().getDate()) el('div', 'eday', time, ev.start - now > 2 * 86400000 ? day(ev.start) : 'imorgon');
      el('div', 'ehm', time, ev.live ? 'NU' : hm(ev.start));
      var t = el('div', 'tx', r);
      el('b', '', t, (ev.fav ? '★  ' : '') + ev.title);
      if (ev.replay && ev.desc.indexOf('Repris') !== 0) ev.desc = 'Repris' + (ev.desc ? ' · ' + ev.desc : '');
      var names = ev.channels.slice(0, 3).map(function (c) { var tg = Lang.tag(c.name, c.epg); return (tg ? tg + ' ' : '') + bare(c.name); });
      var sub = [ev.desc, names.length ? names.join(' · ') + (ev.channels.length > 3 ? ' +' + (ev.channels.length - 3) : '') : (ev.next ? 'Kanalerna kommer dagen före matchen' : '')].filter(function (x) { return x; }).join('  ·  ');
      el('span', '', t, sub);
      if (ev.live) progressBar(t, {start: ev.start, stop: ev.stop});
      r._ev = ev;
      if (ev === S.sel) r.className += ' on';
      // Som appen: första trycket markerar (och förhandsvisar), andra trycket är OK.
      r.onclick = function () { if (S.sel === ev) play(ev); else { S.sel = ev; mark(); } };
    }

    function mark() {
      if (!S) return;
      [].forEach.call(S.list.querySelectorAll('.iprow.ev'), function (r) { r.classList.toggle('on', r._ev === S.sel); });
      var ev = S.sel;
      if (!ev || !ev.channels.length) { Pv.show(null, ev ? ev.title : '', ev && ev.next ? 'Kanalerna kommer dagen före matchen' : ''); return; }
      var c = ev.channels[0], tg = Lang.tag(c.name, c.epg);
      Pv.show(c, ev.title, (ev.live ? 'Pågår · ' : hm(ev.start) + ' · ') + (tg ? tg + ' ' : '') + bare(c.name) + (ev.channels.length > 1 ? ' · +' + (ev.channels.length - 1) + ' kanaler' : ''), function () { play(ev); });
    }
    function play(ev) {
      if (!ev.channels.length) { toast(ev.next ? 'Kanalerna för matchen fylls i dagen före.' : 'Ingen kanal hittades.'); return; }
      var soon = !ev.live && ev.start - Date.now() > 10 * 60000;
      if (ev.channels.length === 1 && !soon) { playFrom(ev, 0); return; }
      pick(ev, soon);
    }
    function playFrom(ev, at) { playerOpen(ev.channels, at, {title: ev.title, match: ev.channels.length > 1}); }

    /** En match: alla kanaler den går på (ES, EN, SV, övriga) med vad de visar nu, och påminnelsen när den är senare. */
    function pick(ev, soon) {
      var p = pop('ipchpick', ev.title);
      var when = ev.live ? 'Pågår nu' : (new Date(ev.start).getDate() !== new Date().getDate() ? new Date(ev.start).toLocaleDateString('sv-SE', {weekday: 'long', day: 'numeric', month: 'short'}) + ' ' : 'Idag ') + hm(ev.start);
      el('div', 'ipsub', p.box, [when, ev.desc, ev.channels.length + (ev.channels.length === 1 ? ' kanal' : ' kanaler')].filter(function (x) { return x; }).join('  ·  '));
      if (soon) {
        var b0 = el('div', 'ipbtns', p.box);
        var rb = btn(b0, 'gold', Rem.has(ev.channels[0], {start: ev.start}) ? 'Ta bort påminnelsen' : '🔔  Påminn mig när matchen börjar', null, function () {
          var on = Rem.toggle(ev.channels[0], {title: ev.title, start: ev.start, stop: ev.stop});
          relabel(rb, on ? 'Ta bort påminnelsen' : '🔔  Påminn mig när matchen börjar');
        });
      }
      var l = el('div', 'iplist', p.box);
      ev.channels.forEach(function (c, i) {
        var r = el('button', 'iprow ch', l);
        logo(r, c.logo, c.name);
        var t = el('div', 'tx', r);
        el('b', '', t, bare(c.name));
        var nowEl = el('span', '', t, '');
        tag(r, Lang.tag(c.name, c.epg));
        r.onclick = function () { p.close(); playFrom(ev, i); };
        guideOf(c, function (progs) {
          var now = Date.now();
          for (var k = 0; k < (progs || []).length; k++) if (progs[k].start <= now && now < progs[k].stop) { nowEl.textContent = 'Nu: ' + progs[k].title; break; }
        });
      });
      el('p', 'iphint', p.box, 'Tryck på en kanal för att se matchen. I spelaren byter Förra/Nästa och knapparna under bilden mellan matchens kanaler.');
      p.onclose = function () { Pv.resume(); };
      Pv.pause();
    }

    return {build: build, leave: function () { S = null; }};
  })();
  function buildSport() { Sport.build(); }

  // MARK: - Filmer och Serier (kategorier → affischer → filmens eller seriens sida)

  function buildVod(kind) {
    U.api();
    if (!Api.hasVod()) { var c0 = el('div', 'card empty', body); el('b', '', c0, 'Filmer och serier kräver en Xtream-inloggning'); el('div', '', c0, 'Din IPTV-länk är en vanlig M3U-lista; den har bara live-kanaler.'); return; }
    var P = V.P = cols('ipvod');
    V.kind = kind;
    el('div', 'spin', P.content);
    (kind === 'films' ? Api.filmCats : Api.seriesCats)(function (err, cats) {
      if (tab !== kind) return;
      if (err) { P.content.textContent = ''; el('div', 'ipempty', P.content, 'Kunde inte hämta: ' + err.message + '.'); return; }
      var h = Store.vodHidden();
      V.catNames = {};
      cats.forEach(function (c) { V.catNames[c.id] = c.name; });
      cats = vodOrdered(kind, cats).filter(function (c) { return !h[kind + ':' + c.id]; });
      cats.push({id: '*edit', name: '✎  Ordna, dölj och lås'});
      cats.unshift(Search.item(kind));
      V.cats = picker(P, cats, Search.query(kind) ? 0 : 1, {title: kind === 'films' ? 'Filmer' : 'Serier', render: function (c, r) {
        el('span', 'nm', r, c.name);
        if (c.id === '*search') { if (c.n) el('span', 'n', r, String(c.n)); return; }
        if (c.id !== '*edit') tag(r, Lang.tag(c.name));
        if (c.id !== '*edit' && Lock.locked({id: kind + ':' + c.id, name: c.name})) el('span', 'n', r, '🔒');
      }, pick: function (c, i) {
        if (c.id === '*edit') { editor(kind); return false; }
        if (c.id === '*search') {
          var what = kind === 'films' ? 'film' : 'serie';
          ask({tab: kind, title: kind === 'films' ? 'Sök film' : 'Sök serie', placeholder: 'Namnet på en ' + what + ', t.ex. ' + (kind === 'films' ? 'Gladiator' : 'Narcos'),
            loading: 'Hämtar alla ' + (kind === 'films' ? 'filmer' : 'serier') + ' (första gången kan det ta en stund)…',
            find: function (q, cb) { cb(null); findVod(kind, q, function (e, l) { cb(e ? [] : l); }); },
            name: function (it) { return it.name; }, sub: function (it) { return [it.year, V.catNames && V.catNames[it.cat]].filter(function (x) { return x; }).join('  ·  '); }}, function (q) {
            if (q === null || tab !== kind) return;
            V.cats.items[0] = Search.item(kind);
            V.cats.select(0);
            showCat();
          });
          return false;
        }
        if (Lock.locked({id: kind + ':' + c.id, name: c.name})) { Lock.ask(function (ok) { if (ok && tab === kind) { V.cats.select(i); showCat(); } }); return false; }
      }, after: function () { showCat(); host.scrollTop = 0; }});
      showCat();
    });
  }

  function findVod(kind, q, done) {
    (kind === 'films' ? Api.films : Api.series)('*', function (err, items) {
      if (err) { done(err); return; }
      var h = Store.vodHidden(), names = V.catNames || {}, okCat = {};
      var open = (items || []).filter(function (it) {
        var id = kind + ':' + it.cat;
        if (!okCat.hasOwnProperty(id)) okCat[id] = !h[id] && !Lock.locked({id: id, name: names[it.cat] || ''});
        return okCat[id];
      });
      done(null, Search.filter(open, q, function (it) { return it.name; }));
    });
  }

  var catSeq = 0;
  function showCat() {
    var c = V.cats.current(), kind = V.kind, mine = ++catSeq, h = V.P.content;
    if (!c) return;
    h.textContent = '';
    var many = kind === 'films' ? 'filmer' : 'serier';
    if (c.id === '*search') {
      if (!c.q) { el('div', 'ipempty', h, 'Tryck på 🔍 Sök och skriv namnet på en ' + (kind === 'films' ? 'film' : 'serie') + '.'); return; }
      el('div', 'spin', h);
      el('p', 'iphint center', h, 'Söker bland alla ' + many + '…');
      findVod(kind, c.q, function (err, items) {
        if (mine !== catSeq || V.kind !== kind) return;
        c.n = (items || []).length; V.cats.paint();
        posters(h, items || [], err ? 'Kunde inte hämta: ' + err.message + '.' : searchHint(c.q, many));
      });
      return;
    }
    if (c.id === '*edit') { el('div', 'ipempty', h, 'Tryck för att flytta kategorier, dölja dem du inte vill se och låsa dem med föräldralåset.'); return; }
    if (Lock.locked({id: kind + ':' + c.id, name: c.name})) { el('div', 'ipempty', h, '🔒  Låst med föräldralåset. Tryck på kategorin och skriv PIN-koden.'); return; }
    el('div', 'spin', h);
    (kind === 'films' ? Api.films : Api.series)(c.id, function (err, items) {
      if (mine !== catSeq) return;
      posters(h, items || [], err ? 'Kunde inte hämta: ' + err.message + '.' : 'Inget här.');
    });
  }

  function posters(h, items, empty) {
    h.textContent = '';
    var g = el('div', 'ipposters', h);
    fill(g, items, function (it, i, parent) {
      var b = el('button', 'ipposter', parent), pic = el('div', 'pic', b);
      if (it.poster) { pic.className += ' has'; U.img(it.poster, pic, it.name); } else pic.textContent = it.name;
      if (Store.isFav(it)) el('span', 'star', b, '★');
      el('b', '', b, it.name);
      var pos = Store.position(it);
      el('span', '', b, [it.year, it.rating ? '★ ' + it.rating : '', pos ? Math.floor(pos / 60) + ' min in' : ''].filter(function (x) { return x; }).join(' · '));
      b.onclick = function () { openDetail(it); };
    }, 60, empty);
  }

  /** Filmens eller seriens sida (som appens): handling, år, genre, betyg, Fortsätt/Spela, favorit, ljud och undertext,
   *  säsonger och avsnitt. */
  function openDetail(item) {
    U.api();
    var p = pop('ipdetail', '');
    var bd = el('div', 'ipback none', p.box), head = el('div', 'iphead2', p.box), pic = el('div', 'pic', head);
    if (item.poster) U.img(item.poster, pic);
    var info = el('div', 'ht', head);
    el('h3', '', info, item.kind === 'episode' ? item.seriesName : item.name);
    var meta = el('span', '', info, [item.year, item.rating ? '★ ' + item.rating : ''].filter(function (x) { return x; }).join('   '));
    var btns = el('div', 'ipbtns', p.box), tr = el('div', 'iptracks', p.box), plot = el('p', 'ipplot', p.box, item.plot || '');
    var st = {item: null, tr: null};
    function readTracks(it) {
      st.item = it; st.tr = null;
      tr.textContent = '';
      Mkv.abort();
      if (!it || !/\.mkv(\?|$)/i.test(it.url || '')) return;
      el('div', 'ipnote', tr, 'Läser ljud och undertexter…');
      Mkv.tracks(it.url, function (t) {
        if (st.item !== it || !p.open) return;
        st.tr = trackState(t, true);
        trackRows(tr, st.tr);
      });
    }
    function play(list, at) {
      var it = list[at], pk = st.item === it ? pickOf(st.tr) : null;
      Mkv.abort();
      playerOpen(list, at, {pick: pk, onClose: function () { if (p.open) { p.onclose = null; p.close(); openDetail(item); } }});
    }
    function favBtn() {
      var f = btn(btns, '', Store.isFav(item) ? '★  Ta bort från favoriter' : '☆  Lägg till i favoriter', null, function () {
        var on = Store.toggleFav(item);
        toast(on ? 'Tillagd i favoriter' : 'Borttagen från favoriter');
        relabel(f, on ? '★  Ta bort från favoriter' : '☆  Lägg till i favoriter');
      });
    }
    if (item.kind !== 'series') {
      if (item.kind === 'film') Api.filmInfo(item, function (err, i) {
        if (!p.open) return;
        meta.textContent = [i.year, i.genre, i.duration, i.rating ? '★ ' + i.rating : ''].filter(function (x) { return x; }).join('   ');
        plot.textContent = i.plot;
        item.plot = i.plot || item.plot;
        if (i.backdrop) { bd.style.backgroundImage = 'url("' + String(i.backdrop).replace(/"/g, '') + '")'; bd.classList.remove('none'); }
      });
      var pos = Store.position(item);
      if (pos) btn(btns, 'gold', 'Fortsätt från ' + Math.floor(pos / 60) + ' min', I.play, function () { play([item], 0); });
      btn(btns, pos ? '' : 'gold', pos ? 'Spela från början' : 'Spela', pos ? null : I.play, function () { Store.watched(item, 0, 0); play([item], 0); });
      if (item.kind === 'film') favBtn();
      readTracks(item);
      if (/\.mkv(\?|$)/i.test(item.url || '') && U.ios) el('p', 'iphint', p.box, 'Filmen är en MKV-fil, som iPhone och iPad inte spelar i webbläsaren. Spela öppnar den i VLC eller Infuse.');
      return;
    }
    favBtn();
    var eps = el('div', 'ipeps', p.box);
    el('div', 'spin', eps);
    Api.seriesInfo(item, function (err, seasons, i) {
      if (!p.open) return;
      eps.textContent = '';
      if (err || !seasons || !seasons.length) { el('p', 'iphint', eps, err ? 'Kunde inte hämta: ' + err.message : 'Serien har inga avsnitt.'); return; }
      if (i.plot) plot.textContent = i.plot;
      meta.textContent = [i.year, i.genre].filter(function (x) { return x; }).join('   ');
      if (i.backdrop) { bd.style.backgroundImage = 'url("' + String(i.backdrop).replace(/"/g, '') + '")'; bd.classList.remove('none'); }
      var rec = Store.recent(), sAt = 0, last = null;
      for (var r = 0; r < rec.length; r++) if (rec[r].kind === 'episode' && rec[r].series === item.id) { last = rec[r]; for (var s = 0; s < seasons.length; s++) if (seasons[s].n === rec[r].season) sAt = s; break; }
      var chips = el('div', 'ipchips', eps), list = el('div', 'iplist', eps);
      function drawSeason() {
        chips.textContent = '';
        seasons.forEach(function (se, k) { var c = el('button', 'ipchip' + (k === sAt ? ' on' : ''), chips, 'Säsong ' + se.n); c.onclick = function () { sAt = k; drawSeason(); }; });
        list.textContent = '';
        var se = seasons[sAt], mark = null;
        se.episodes.forEach(function (e, k) {
          var row = el('button', 'iprow ep' + (last && last.id === e.id ? ' on' : ''), list);
          el('div', 'no', row, String(e.n));
          var t = el('div', 'tx', row);
          el('b', '', t, e.title);
          var pp = Store.position(e);
          if (pp) el('span', '', t, Math.floor(pp / 60) + ' min in');
          row.onclick = function () { play([e], 0); };
          if (last && last.id === e.id) mark = e;
        });
        // Ljud och undertext: för avsnittet du var på, annars det första.
        readTracks(mark || se.episodes[0]);
      }
      if (last) btn(btns, 'gold', 'Fortsätt S' + last.season + ' A' + last.n, I.play, function () {
        var k = 0, se = seasons[sAt];
        se.episodes.forEach(function (e, x) { if (e.id === last.id) k = x; });
        play([se.episodes[k]], 0);
      });
      drawSeason();
    });
  }

  // MARK: - Favoriter (Kanaler som TV-guiden, Filmer, Serier, Senast sedda, Påminnelser)

  var FAV_SECTIONS = [['Kanaler', 'live'], ['Filmer', 'film'], ['Serier', 'series'], ['Senast sedda', 'recent'], ['Påminnelser', 'rem']];
  function favSections() { var s = Search.item('favs'); return [{id: 'search', name: s.name, n: s.n, q: s.q}].concat(FAV_SECTIONS.map(function (x) { return {id: x[1], name: x[0]}; })); }

  function favChannels() {
    var f = Store.favs(), out = [];
    for (var i = 0; i < f.length; i++) if (f[i].kind === 'live' && open_(f[i])) out.push(find(f[i].name, f[i].epg) || f[i]);
    return out;
  }
  function remItems() {
    return Rem.list().map(function (r) { return {kind: 'rem', rem: r, name: r.title, logo: r.ch.logo, title: (r.start - Date.now() > 86400000 ? day(r.start) + ' ' : '') + hm(r.start) + '  ·  ' + r.ch.name}; });
  }
  function findFavs(q) {
    var seen = {}, all = [];
    Store.favs().concat(Store.recent()).forEach(function (it) {
      var k = it.kind + ':' + it.id;
      if (seen[k] || (it.kind === 'live' && !open_(it))) return;
      seen[k] = 1; all.push(it);
    });
    all = all.concat(remItems());
    return Search.filter(all, q, function (it) { return [it.name, it.seriesName, it.kind === 'rem' ? it.rem.ch.name : '', it.kind === 'episode' ? it.title : ''].join(' '); },
      function (it) { return it.kind === 'episode' ? it.seriesName : it.name; });
  }

  function buildFavs() {
    var P = V.P = cols('ipfavs');
    V.sections = picker(P, favSections(), 1, {title: 'Favoriter', chips: true, render: function (s, r) {
      el('span', 'nm', r, s.name);
      if (s.n) el('span', 'n', r, String(s.n));
    }, pick: function (s) {
      if (s.id === 'search') {
        ask({tab: 'favs', title: 'Sök i Favoriter', placeholder: 'En kanal, film, serie eller ett program',
          find: function (q, cb) { cb(findFavs(q)); },
          name: function (it) { return it.kind === 'episode' ? it.seriesName + '  ·  S' + it.season + ' A' + it.n : it.name; },
          sub: function (it) { return it.kind === 'live' ? 'Kanal' : it.kind === 'film' ? 'Film' : it.kind === 'series' ? 'Serie' : it.kind === 'rem' ? 'Påminnelse' : 'Avsnitt'; }}, function (q) {
          if (q === null || tab !== 'favs') return;
          V.sections.items[0] = favSections()[0];
          V.sections.select(0);
          showSection();
        });
        return false;
      }
    }, after: function () { showSection(); }});
    showSection();
  }

  function showSection() {
    if (tab !== 'favs' || !V.sections) return;
    var s = V.sections.current(), h = V.P.content, out = [];
    clearInterval(V.gTimer);
    h.textContent = '';
    if (s.id === 'live') {
      grid(h, favChannels(), 'Inga favoritkanaler än. Lägg till med ☆ i Live eller på kanalen i TV-guiden.', favChannels);
      return;
    }
    if (s.id === 'search') {
      var hits = s.q ? findFavs(s.q) : [];
      s.n = hits.length;
      V.sections.paint();
      favList(h, hits, searchHint(s.q, 'favoriter, sedda eller påminnelser'));
      return;
    }
    if (s.id === 'rem') { favList(h, remItems(), 'Inga påminnelser. Tryck på ett kommande program i TV-guiden, eller på en match som börjar senare i Sport.'); return; }
    var src = s.id === 'recent' ? Store.recent() : Store.favs();
    for (var i = 0; i < src.length; i++) if ((s.id === 'recent' || src[i].kind === s.id) && (src[i].kind !== 'live' || open_(src[i]))) out.push(src[i]);
    favList(h, out, s.id === 'recent' ? 'Inget sett än.' : 'Inga favoriter här än. Lägg till med ☆ på en kanal, film eller serie.');
  }

  function favList(h, items, empty) {
    var l = el('div', 'iplist favs', h);
    fill(l, items, function (it, i, parent) {
      var r = el('button', 'iprow fav', parent);
      logo(r, it.logo || it.poster, it.name, it.kind === 'film' || it.kind === 'series' ? 'poster' : '');
      var t = el('div', 'tx', r);
      el('b', '', t, it.kind === 'episode' ? it.seriesName + '  ·  S' + it.season + ' A' + it.n : it.name);
      var sub = it.kind === 'live' ? 'Kanal' : it.kind === 'film' ? 'Film' : it.kind === 'series' ? 'Serie' : it.kind === 'rem' ? it.title : it.title || 'Avsnitt';
      if (it.pos && it.len) sub += '  ·  ' + Math.floor(it.pos / 60) + ' av ' + Math.floor(it.len / 60) + ' min';
      el('span', '', t, sub);
      if (it.kind === 'rem') el('span', 'n', r, 'Ta bort');
      r.onclick = function () { openFavItem(it, items); };
    }, 120, empty);
  }

  function openFavItem(it, items) {
    if (it.kind === 'rem') { Rem.toggle(it.rem.ch, it.rem); showSection(); return; }
    if (it.kind === 'live') {
      var lives = [], at = 0;
      items.forEach(function (x) { if (x.kind === 'live') { if (x === it) at = lives.length; lives.push(find(x.name, x.epg) || x); } });
      playerOpen(lives, at, {onClose: function () { showSection(); }});
      return;
    }
    if (it.kind === 'episode') { playerOpen([it], 0, {onClose: function () { showSection(); }}); return; }
    openDetail(it);
  }

  // MARK: - Inställningar (som appens)

  function buildSettings() {
    var l = el('div', 'iplist set', body);
    var host2 = /^https?:\/\/([^\/?#@]+@)?([^\/?#:]+)/i.exec(U.link());
    var rows = [
      ['IPTV-länk', U.link() ? (host2 ? host2[2] : 'angiven') : 'Inte angiven', editLink],
      ['Uppdatera kanallistan', have ? channels.length + ' kanaler' : '', function () {
        if (!U.iptvReady()) { toast('Lägg in IPTV-länken och strömproxyn först.'); return; }
        Store.forget(); toast('Hämtar kanallistan…');
        have = false;
        load(true, function () { toast(loadErr ? 'Kunde inte läsa listan: ' + loadErr.message : channels.length + ' kanaler'); U.changed(); redraw(); });
      }],
      ['Grupper', 'ordna, dölj och lås', function () { editor('groups'); }],
      ['Filmer', 'ordna, dölj och lås', function () { editor('films'); }],
      ['Serier', 'ordna, dölj och lås', function () { editor('series'); }],
      ['Föräldralås', Store.pin() ? (Lock.open() ? 'på · upplåst nu' : 'på') : 'av', function () { Lock.settings(); }],
      ['Återställ grupperna', 'ordning och dolda', function () { Store.resetGroups(); toast('Grupperna, filmerna och serierna har sin vanliga ordning igen, inga är dolda.'); redraw(); }],
      ['Rensa senast sedda', '', function () { try { localStorage.removeItem('iptv.recent'); } catch (e) {} toast('Rensat.'); }],
      ['Om appen', 'IPTV ' + APP + ' · mobilvyn', function () { toast('Samma app som IPTV på The Frame, för iPhone och iPad. Koden kommer från GitHub.'); }]
    ];
    rows.forEach(function (x) {
      var r = el('button', 'iprow set', l);
      el('span', 'nm', r, x[0]);
      el('span', 'n', r, x[1] || '');
      svg(U.ICON.chev, r);
      r.onclick = x[2];
    });
    el('p', 'iphint', body, 'IPTV-länken delas med TV-vyn och O.R.T.I.-valvet (Mer → Inställningar). Favoriter, grupper, lås och påminnelser delas med TV-vyns IPTV i den här webbläsaren.');
  }

  function editLink() {
    var p = pop('ipinput', 'IPTV-länk'), f = el('label', 'ipfield', p.box), input = el('input', '', f);
    input.value = U.link();
    input.placeholder = 'http://server:port/get.php?username=…&password=…';
    input.autocomplete = 'off'; input.autocapitalize = 'off'; input.spellcheck = false; input.inputMode = 'url';
    input.setAttribute('autocorrect', 'off');
    el('p', 'iphint', p.box, 'M3U-länk eller Xtream-inloggning, samma som på TV:n.');
    var m = el('p', 'ipsub', p.box, ''), b = el('div', 'ipbtns', p.box);
    btn(b, 'gold', 'Spara', null, function () {
      U.saveIptv(String(input.value || '').replace(/\s+/g, ''), function (t, cls) { m.textContent = t; m.className = 'ipsub' + (cls === 'err' ? ' err' : ''); }, function () {
        setTimeout(function () { p.close(); redraw(); }, 700);
      });
    });
    input.onkeydown = function (e) { if (e.key === 'Enter') b.firstChild.click(); };
    setTimeout(function () { input.focus(); }, 60);
  }

  // MARK: - Utåt

  function reset() {
    have = false; channels = []; groups = []; byCat = {}; guides = {}; trOf = {};
    if (host && host.isConnected && !host.hidden && tab) open(tab);
  }

  return {
    draw: draw, open: open, openDetail: openDetail, reset: reset, tab: function () { return tab; },
    pause: function () { Pv.pause(); }, resume: function () { Pv.resume(); },
    base: base, trackName: trackName,
    find: function (n, e) { return have ? find(n, e) : null; }
  };
};
