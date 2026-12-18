/*
 * My TV på webben – skalet (webb/index.html): flikarna Hemma (tv/), Jobbet (kontor/) och IPTV (iptv/) som ramar på
 * 1920 × 1080, skalade till fönstret, med en list, fjärrkontroll, inställningar och strömproxyn.
 * Flikarna är samma kod som TV:arna läser: en ändring i tv/ eller kontor/ syns här också.
 */
(function () {
  'use strict';

  // Webben är alltid kopplad i Connect (connect-webb.js): samma ämnen i alla webbläsare, innan flikarna startar.
  if (window.ConnectWebb) ConnectWebb.ensure();
  // TV:arna som anmäler sig (Hemma, Jobbet): nya läggs till i Connect och följer med valvet.
  if (window.ConnectWebb) setTimeout(function () {
    ConnectWebb.listen(function () {
      if (window.Valv && Valv.on()) Valv.sync();
      var cf = document.getElementById('c-frame'), box = document.getElementById('connect');
      if (cf && cf.getAttribute('src') && box && box.hidden) cf.src = cf.src;
    });
  }, 1500);

  var FLIKAR = ['hemma', 'jobbet', 'paddan', 'iptv'];
  var NAMN = {hemma: 'Hemma', jobbet: 'Jobbet', paddan: 'Paddan', iptv: 'IPTV'};
  var touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  var $ = function (id) { return document.getElementById(id); };
  var root = document.documentElement;

  // WebKit (Safari och alla webbläsare på iPhone/iPad) ritar en ram som skalats ner med transform i full storlek
  // (1920 × 1080 gånger skärmens täthet, 3× på iPhone) – flera hundra MB för hemskärmens lager, och sidan kraschar.
  // Där får ramen sin riktiga storlek och sidan inuti zoomas (CSS zoom, shim.js), så att allt ritas i rätt storlek.
  // ?zoom=1 / ?zoom=0 tvingar läget (för tester).
  var ua = navigator.userAgent;
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var webkit = ios || (/AppleWebKit/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua));
  var zq = /[?&]zoom=([01])/.exec(location.search);
  var ZOOM = zq ? zq[1] === '1' : webkit;
  window.WEBB_zoomMode = ZOOM;
  window.WEBB_mobil = ios;
  var scaleNow = 1;
  window.WEBB_scale = function () { return scaleNow; };

  // MARK: - Inställningar (webb.skal, webb.strom; flikarnas egna ligger under webb.<flik>:)

  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var skal = read('webb.skal', {});
  if (skal.rotate === undefined) skal.rotate = true;
  if (skal.remote === undefined) skal.remote = false;
  function saveSkal() { write('webb.skal', skal); }

  // MARK: - Flikarna

  var frames = {}, cur = '';

  /**
   * Webben alltid kopplad i Connect (connect-webb.js): en flik som inte är startad lyssnar inte själv. Skalet lyssnar
   * på flikens sök- och fjärrkanal (reläet och reserven ntfy.sh) och startar fliken i bakgrunden när Connect hör av
   * sig. Fliken läser sedan de senaste minuternas meddelanden (since) och svarar, utan att den syns.
   */
  var Vakt = (function () {
    var RELAYS = ['https://orti-relay.ynafcop90.workers.dev/', 'https://ntfy.sh/'], es = {};
    function stop(f) { (es[f] || []).forEach(function (x) { try { x.close(); } catch (e) {} }); delete es[f]; }
    function start() {
      if (!window.ConnectWebb || !window.EventSource) return;
      var t = ConnectWebb.topics();
      ['hemma', 'jobbet'].forEach(function (f) {
        if (frames[f] || es[f] || !t[f]) return;
        var ch = t[f].s + '-tv,' + t[f].r + '-tv';
        es[f] = RELAYS.map(function (rl) {
          var x = new EventSource(rl + ch + '/sse');
          x.onmessage = function (e) {
            var m = null;
            try { m = JSON.parse(e.data); } catch (y) { return; }
            if (m && m.event === 'message' && !frames[f]) frame(f);
          };
          return x;
        });
      });
    }
    return {start: start, stop: stop, restart: function () { Object.keys(es).forEach(stop); start(); }};
  })();

  function frame(f) {
    if (frames[f]) return frames[f];
    Vakt.stop(f);
    var el = document.createElement('iframe');
    el.src = 'ram.html?flik=' + f;
    el.title = NAMN[f];
    el.allow = 'autoplay; fullscreen; picture-in-picture; screen-wake-lock; microphone';
    el.setAttribute('allowfullscreen', '');
    $('stage').appendChild(el);
    frames[f] = el;
    place();
    return el;
  }

  function show(f, focus) {
    if (FLIKAR.indexOf(f) < 0) f = 'hemma';
    var el = frame(f);
    cur = f;
    // Agenten följer fliken (Yuri 2026-12-15): Jobbet → S.E.L.M.A, Hemma och IPTV → O.R.T.I.
    if (window.OrtiAgent && OrtiAgent.plats) OrtiAgent.plats(f === 'jobbet' ? 'jobb' : 'hem');
    if (window.OrtiUtseende && OrtiUtseende.plats) OrtiUtseende.plats(f === 'jobbet' ? 'jobb' : 'hem');
    rumColor();
    // iPhone/iPad: bara fliken som syns ligger kvar i minnet (telefonen orkar inte tre hemskärmar samtidigt).
    if (ios) for (var o in frames) if (o !== f) { frames[o].remove(); delete frames[o]; }
    for (var k in frames) frames[k].classList.toggle('on', k === f);
    var tabs = $('tabs').children;
    for (var i = 0; i < tabs.length; i++) tabs[i].setAttribute('aria-selected', tabs[i].getAttribute('data-flik') === f ? 'true' : 'false');
    // Hemma (tv/) har TV:ns egna skärmsläckare (O.R.T.I. – Kärnan, Command Center): webbens väntar då (vila.js).
    if (window.OrtiVila) OrtiVila.block('hemma-tv', f === 'hemma');
    skal.flik = f;
    saveSkal();
    // Årshjulet hör till jobbet: knappen syns bara på fliken Jobbet.
    $('b-arshjul').hidden = f !== 'jobbet';
    $('b-lager').hidden = f !== 'jobbet';
    if (location.hash !== '#' + f) history.replaceState(null, '', '#' + f);
    document.title = 'O.R.T.I. · ' + NAMN[f];
    Vakt.start();
    if (focus !== false && !touch) setTimeout(function () { try { el.contentWindow.focus(); } catch (e) {} }, 50);
    tell(f, {webb: 'vakna'});
  }

  function tell(f, msg) { var el = frames[f]; if (el && el.contentWindow) el.contentWindow.postMessage(msg, '*'); }

  /** En tangent till fliken som syns (som fjärrkontrollen). */
  function press(key) {
    var el = frames[cur];
    if (!el) return;
    try {
      if (el.contentWindow.WEBB_press) { el.contentWindow.WEBB_press(key); return; }
    } catch (e) {}
    tell(cur, {webb: 'tangent', key: key});
  }

  // MARK: - Storleken: ramen skalas till det som finns; telefonen stående vrider allt

  var dockad = true;
  // Kanterna runt TV-bilden (när skärmen inte är 16:9) får rummets färg från fliken som syns, inte svart.
  var rumFor = {};
  window.WEBB_rum = function (w, c) {
    for (var k in frames) { try { if (frames[k].contentWindow === w) rumFor[k] = c; } catch (e) {} }
    rumColor();
  };
  function rumColor() { var st = $('stage'); if (st) st.style.backgroundColor = rumFor[cur] || '#02060D'; }
  function place() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var vrid = skal.rotate && touch && vh > vw;
    root.classList.toggle('vriden', vrid);
    var W = vrid ? vh : vw, H = vrid ? vw : vh;
    var app = $('app');
    app.style.width = W + 'px';
    app.style.height = H + 'px';
    var bar = $('bar').offsetHeight || 52;
    // Räcker höjden till både listen och bilden ligger listen ovanför; annars flyter den ovanpå och göms.
    dockad = H - W * 9 / 16 >= bar - 4;
    root.classList.toggle('flytande', !dockad);
    var top = dockad ? bar : 0, h = H - top;
    var stage = $('stage');
    stage.style.top = top + 'px';
    var s = Math.min(W / 1920, h / 1080), x = (W - 1920 * s) / 2, y = (h - 1080 * s) / 2;
    scaleNow = s;
    for (var k in frames) {
      var st = frames[k].style;
      if (ZOOM) {
        st.width = Math.round(1920 * s) + 'px';
        st.height = Math.round(1080 * s) + 'px';
        st.transform = 'translate(' + x + 'px,' + y + 'px)';
        try { if (frames[k].contentWindow.WEBB_zoom) frames[k].contentWindow.WEBB_zoom(s); } catch (e) {}
      } else st.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
      // Skärpan efter den nya storleken (tv-web.js: kontrollrummet ritas i den upplösning som syns).
      try { if (frames[k].contentWindow.WEBB_res) frames[k].contentWindow.WEBB_res(); } catch (e) {}
    }
    rumColor();
    if (dockad) root.classList.remove('gomd');
  }
  window.addEventListener('resize', place);
  window.addEventListener('orientationchange', function () { setTimeout(place, 250); });

  // Listen som flyter göms efter en stund; musen överst, en tryckning på randen eller i listen tar fram den.
  var hideAt = 0;
  function barUp() {
    root.classList.remove('gomd');
    clearTimeout(hideAt);
    // Listen göms bara på pekskärmar och i helskärm; på Macen i ett fönster ligger den kvar (annars syns inte flikarna).
    var full = !!(document.fullscreenElement || document.webkitFullscreenElement);
    if (!dockad && (touch || full)) hideAt = setTimeout(function () { if (!$('sheet').hidden || barHover) return barUp(); root.classList.add('gomd'); }, 3500);
  }
  var barHover = false;
  $('bar').addEventListener('pointerenter', function () { barHover = true; barUp(); });
  $('bar').addEventListener('pointerleave', function () { barHover = false; barUp(); });
  $('peek').addEventListener('pointerenter', barUp);
  $('peek').addEventListener('pointerdown', barUp);
  document.addEventListener('mousemove', function (e) { if (e.clientY < 30) barUp(); });

  // MARK: - Listen

  $('tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-flik]');
    if (b) { show(b.getAttribute('data-flik')); barUp(); }
  });
  $('b-back').addEventListener('click', function () { press('Escape'); barUp(); });
  $('b-remote').addEventListener('click', function () { remote(!!$('remote').hidden); barUp(); });
  $('b-set').addEventListener('click', openSheet);

  var fsEl = root;
  var canFull = !!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen);
  if (!canFull) $('b-full').hidden = true;
  $('b-full').addEventListener('click', function () {
    var on = document.fullscreenElement || document.webkitFullscreenElement;
    if (on) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else (fsEl.requestFullscreen || fsEl.webkitRequestFullscreen).call(fsEl);
  });

  // MARK: - Fjärrkontrollen: håll in en pil så upprepas den

  function remote(on) {
    $('remote').hidden = !on;
    $('b-remote').classList.toggle('on', on);
  }
  var repeat = 0;
  function stopRepeat() { clearTimeout(repeat); clearInterval(repeat); repeat = 0; }
  $('remote').addEventListener('pointerdown', function (e) {
    var b = e.target.closest('button[data-key]');
    if (!b) return;
    e.preventDefault();
    var key = b.getAttribute('data-key');
    press(key);
    if (navigator.vibrate) navigator.vibrate(8);
    if (/^Arrow/.test(key)) {
      stopRepeat();
      repeat = setTimeout(function () { repeat = setInterval(function () { press(key); }, 110); }, 420);
    }
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { $('remote').addEventListener(t, stopRepeat); });
  $('r-hide').addEventListener('click', function () { remote(false); });

  // Tangenter som hamnar i skalet (inte i ramen) går vidare till fliken.
  document.addEventListener('keydown', function (e) {
    if (!$('connect').hidden && e.key === 'Escape') { closeConnect(); return; }
    if (!$('sheet').hidden) { if (e.key === 'Escape') closeSheet(); return; }
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (/^(Arrow(Up|Down|Left|Right)|Enter|Escape|Backspace)$/.test(e.key)) {
      e.preventDefault();
      press(e.key);
      try { frames[cur].contentWindow.focus(); } catch (x) {}
    }
  });

  // MARK: - Från flikarna: byt flik, öppna en länk som webbläsaren stoppade

  window.addEventListener('message', function (e) {
    var d = e.data;
    if (!d || d.webb !== 'skal') return;
    if (d.typ === 'flik' && FLIKAR.indexOf(d.flik) >= 0) show(d.flik);
    else if (d.typ === 'lank' && /^https:\/\//.test(d.url)) toast((d.titel || 'Sidan') + ' öppnas i en ny flik.', 'Öppna', d.url);
    else if (d.typ === 'spotify') { openSheet(); setTimeout(function () { var x = $('s-spotify-sec'); if (x) x.scrollIntoView({block: 'start'}); }, 60); }
  });

  var toastAt = 0;
  function toast(text, action, url) {
    var t = $('toast');
    t.textContent = '';
    var s = document.createElement('span');
    s.textContent = text;
    t.appendChild(s);
    if (action) {
      var a = document.createElement('a');
      a.textContent = action;
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.addEventListener('click', function () { t.hidden = true; });
      t.appendChild(a);
    }
    t.hidden = false;
    clearTimeout(toastAt);
    toastAt = setTimeout(function () { t.hidden = true; }, 7000);
  }

  // MARK: - Inställningar

  function openSheet() {
    $('sheet').hidden = false;
    var st = read('webb.strom', null);
    $('s-strom').value = st ? st.url.replace(/\/+$/, '') + '#' + st.secret : '';
    $('s-strom-msg').textContent = st ? 'Inlagd.' : 'Inte inlagd: IPTV spelar bara där servern själv har https och tillåter webbsidor.';
    $('s-strom-msg').className = 'msg' + (st ? ' ok' : '');
    $('s-rotate').checked = !!skal.rotate;
    $('s-remote').checked = !!skal.remote;
    drawSpotify();
    var rt = window.TvNycklar ? TvNycklar.remTopic() : '';
    $('s-rem').value = rt;
    $('s-rem-msg').textContent = rt ? 'Inlagd: Jobbet lyssnar på ' + rt + '.' : 'Inte inlagd: Jobbet här har ett eget ämne som iPhonen inte skickar till.';
    $('s-rem-msg').className = 'msg' + (rt ? ' ok' : '');
    drawKeys();
    $('s-forget').textContent = 'Glöm allt i den här webbläsaren';
    $('s-forget').dataset.sure = '';
    $('s-install').textContent = installHint();
    drawValv();
    drawTvKeys();
  }
  function closeSheet() {
    $('sheet').hidden = true;
    if (!touch) try { frames[cur].contentWindow.focus(); } catch (e) {}
  }
  $('s-close').addEventListener('click', closeSheet);
  $('sheet').addEventListener('click', function (e) { if (e.target === $('sheet')) closeSheet(); });

  function drawKeys() {
    var d = read('webb.delat', {}), ul = $('s-keys');
    ul.textContent = '';
    var host = /^https?:\/\/([^\/?#@]+@)?([^\/?#:]+)/i.exec(String(d.iptv || ''));
    [['IPTV', d.iptv ? (host ? host[2] : 'inlagd') : ''], ['TMDB', d.tmdb ? '•••• ' + String(d.tmdb).slice(-4) : ''],
      ['Claude', d.claude ? 'inlagd' : ''], ['Plex', d.plex ? 'kopplad' : ''], ['Stremio', d.stremio ? 'kopplad' : '']].forEach(function (r) {
      var li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
      a.textContent = r[0];
      b.textContent = r[1] || 'saknas';
      li.className = r[1] ? 'set' : '';
      li.appendChild(a);
      li.appendChild(b);
      ul.appendChild(li);
    });
  }

  /** "https://x.workers.dev#hemlighet" → {url, secret}, eller null. */
  function parseStrom(line) {
    var m = /^\s*(https:\/\/[^\s#]+?)\/?#([A-Za-z0-9_-]{16,128})\s*$/.exec(line || '');
    return m ? {url: m[1] + '/', secret: m[2]} : null;
  }

  // MARK: Spotify (spotify-web.js): Client ID från Yuris Spotify-app, inloggning en gång per webbläsare
  function drawSpotify() {
    $('s-spotify-id').value = WebSpotify.clientId();
    $('s-spotify-redirect').textContent = WebSpotify.redirect();
    var m = $('s-spotify-msg'), on = WebSpotify.connected();
    m.textContent = !WebSpotify.configured() ? 'Inte kopplad.' : on ? 'Inloggad. Rutan visar det som spelas på ditt Spotify-konto.' + (WebSpotify.error() ? ' ' + WebSpotify.error() : '') : 'Client ID inlagt, inte inloggad.';
    m.className = 'msg' + (on ? ' ok' : '');
    $('s-spotify-login').textContent = on ? 'Logga ut' : 'Logga in på Spotify';
  }
  $('s-spotify-save').addEventListener('click', function () {
    var id = $('s-spotify-id').value.trim();
    if (id && !/^[0-9a-f]{32}$/i.test(id)) { $('s-spotify-msg').textContent = 'Client ID är 32 tecken (0–9, a–f), från Spotify-appens Settings.'; $('s-spotify-msg').className = 'msg err'; return; }
    WebSpotify.setClientId(id);
    if (window.Valv && Valv.on()) Valv.sync();
    drawSpotify();
  });
  $('s-spotify-login').addEventListener('click', function () {
    if (WebSpotify.connected()) { WebSpotify.logout(); drawSpotify(); reloadAll(); return; }
    WebSpotify.login(location.href).catch(function (e) { $('s-spotify-msg').textContent = e.message; $('s-spotify-msg').className = 'msg err'; });
  });

  $('s-rem-save').addEventListener('click', function () {
    var msg = $('s-rem-msg'), t = TvNycklar.setRemTopic($('s-rem').value);
    if (t === null) { msg.textContent = 'Hittar inget orti-rem-… i det du klistrade in. Kopiera hela raden som stickan visar.'; msg.className = 'msg err'; return; }
    msg.textContent = t ? 'Sparad. Jobbet laddas om och hämtar påminnelserna (de senaste 12 timmarna).' : 'Borttagen.';
    msg.className = 'msg ok';
    if (window.Valv && Valv.on()) Valv.sync();
    reloadAll();
  });

  $('s-strom-save').addEventListener('click', function () {
    var msg = $('s-strom-msg'), line = $('s-strom').value.trim();
    if (!line) {
      write('webb.strom', null);
      msg.textContent = 'Borttagen.';
      msg.className = 'msg';
      reloadAll();
      return;
    }
    var st = parseStrom(line);
    if (!st) { msg.textContent = 'Raden ska se ut som https://….workers.dev#hemlighet (som skriptet skrev ut).'; msg.className = 'msg err'; return; }
    msg.textContent = 'Provar servern…';
    msg.className = 'msg';
    fetch(st.url + st.secret + '/', {cache: 'no-store'}).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok) throw new Error('fel svar');
      write('webb.strom', st);
      msg.textContent = 'Sparad. Proxyn svarar.';
      if (window.Valv && Valv.on()) Valv.sync();
      msg.className = 'msg ok';
      reloadAll();
      testIptv(st, msg);
    }).catch(function () {
      msg.textContent = 'Servern svarade inte med den hemligheten. Kontrollera raden.';
      msg.className = 'msg err';
    });
  });

  /** IPTV-länken (om den finns) genom proxyn: Xtream-inloggningen, annars början av M3U-listan. */
  function testIptv(st, msg) {
    var link = String(read('webb.delat', {}).iptv || '').trim();
    if (!link) { msg.textContent += ' Lägg in IPTV-länken i fliken IPTV (Inställningar) så provas den också.'; return; }
    var via = function (u) { var a = new URL(u); return st.url + st.secret + '/' + a.protocol.slice(0, -1) + '/' + a.host + a.pathname + a.search; };
    var x = /^(https?:\/\/[^\/?#]+)\/(?:get|player_api)\.php\?(.*)$/i.exec(link), q = x ? new URLSearchParams(x[2]) : null;
    var xt = q && q.get('username') && q.get('password');
    var url = xt ? x[1] + '/player_api.php?username=' + encodeURIComponent(q.get('username')) + '&password=' + encodeURIComponent(q.get('password')) : link;
    var port = (/^https?:\/\/[^\/?#]+:(\d+)/.exec(link) || [])[1];
    msg.textContent += ' Provar IPTV-länken…';
    fetch(via(url), {headers: xt ? {} : {Range: 'bytes=0-4095'}, cache: 'no-store'}).then(function (r) {
      return r.text().then(function (t) { return {status: r.status, text: t}; });
    }).then(function (r) {
      var good = xt ? /"user_info"/.test(r.text) && !/"auth"\s*:\s*0/.test(r.text) : /#EXTM3U/.test(r.text);
      if (good) { msg.textContent = 'Sparad. Proxyn och IPTV-servern svarar – IPTV fungerar i webbläsaren.'; msg.className = 'msg ok'; return; }
      msg.textContent = 'Proxyn svarar, men IPTV-servern gav inte listan (HTTP ' + r.status + ').'
        + (port && port !== '80' && port !== '443' ? ' Servern använder port ' + port + ', som Cloudflare kan stoppa.' : '');
      msg.className = 'msg err';
    }).catch(function () {
      msg.textContent = 'Proxyn svarar, men IPTV-servern gick inte att nå genom den.';
      msg.className = 'msg err';
    });
  }

  $('s-rotate').addEventListener('change', function () { skal.rotate = this.checked; saveSkal(); place(); });
  $('s-remote').addEventListener('change', function () { skal.remote = this.checked; saveSkal(); remote(this.checked); });
  // Mobilvyn (mobil.html): byggd för iPhone och iPad, men går att öppna här också. På pekskärmar finns knappen i listen.
  // Till mobilvyn med den flik som hör ihop med den som syns: Jobbet → Jobbet, IPTV → Live.
  // HUL:s årshjul i Claude (sidan med hjulet, ärendena och importen från Excel) i en ny flik
  $('b-arshjul').addEventListener('click', function () { window.open('https://claude.ai/artifact/DKBw7fNRDwkyS4hJQs31BR', '_blank', 'noopener'); });
  // HUL Lagerkarta: adressen ligger i valvet (jobb.lagerkarta.url), inte i repot. Saknas den frågar knappen efter den.
  $('b-lager').addEventListener('click', function () { if (window.Valv) Valv.openJobbLink('lagerkarta.url', 'HUL Lagerkarta'); });
  // Hushållsbudgeten: egen sida i webben, beloppen krypterade i valvet (budget.js).
  $('b-budget').addEventListener('click', function () { location.href = (window.WEBB_home || String)('budget.html'); });
  $('b-mobil').hidden = false;
  $('b-mobil').addEventListener('click', function () { location.href = (window.WEBB_home || String)('mobil.html') + '#' + (cur === 'jobbet' ? 'jobb' : cur === 'iptv' ? 'iptv' : 'hem'); });
  $('s-mobil').addEventListener('click', function () { location.href = (window.WEBB_home || String)('mobil.html'); });
  $('s-reload').addEventListener('click', function () { reloadAll(); closeSheet(); });
  $('s-forget').addEventListener('click', function () {
    var b = this;
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Säker? Tryck igen – nycklar och inställningar försvinner'; return; }
    var gone = [];
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (/^webb\./.test(k)) gone.push(k); }
    gone.forEach(function (k) { localStorage.removeItem(k); });
    location.reload();
  });

  function reloadAll() {
    for (var k in frames) { frames[k].remove(); delete frames[k]; }
    show(cur || 'hemma', false);
  }

  function installHint() {
    var standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
    if (standalone) return 'My TV körs som app.';
    var ua = navigator.userAgent;
    if (/iPhone|iPad/.test(ua)) return 'Som app på iPhone: Dela-knappen → Lägg till på hemskärmen.';
    if (/Android/.test(ua)) return 'Som app på Android: menyn ⋮ → Installera app (eller Lägg till på startskärmen).';
    if (/Edg\//.test(ua) || /Chrome\//.test(ua)) return 'Som app på Macen: Chromes meny ⋮ → Casta, spara och dela → Installera sidan som app.';
    if (/Safari\//.test(ua)) return 'Som app på Macen: Safari → Arkiv → Lägg till i Dock.';
    return '';
  }

  // MARK: - O.R.T.I. Connect (connect-ram.html: samma app och samma kopplingar som Connect i den här webbläsaren, och
  // med webb/lokal.js direkt kopplad till flikarna här, också när nätet stoppar reläet)

  var CONNECT = 'connect-ram.html';
  var connectIntro = false;   // O.R.T.I.-introt första gången Connect öppnas (intro.js; ramen hoppar över sitt eget)
  function openConnect(hash) {
    if (!connectIntro && window.OrtiIntro && OrtiIntro.again) connectIntro = OrtiIntro.again() || connectIntro;
    var f = $('c-frame');
    // Connect styr webben du har öppen: fliken som syns (IPTV: Hemma). Byts valet läses Connect om.
    var changed = window.ConnectWebb && ConnectWebb.select(cur === 'jobbet' ? 'jobbet' : 'hemma');
    if (hash || !f.getAttribute('src')) f.src = CONNECT + (hash || '');
    else if (changed) f.src = f.src;
    $('connect').hidden = false;
    closeSheet();
  }
  function closeConnect() {
    $('connect').hidden = true;
    drawTvKeys();
    if (!touch) try { frames[cur].contentWindow.focus(); } catch (e) {}
  }
  $('c-close').addEventListener('click', closeConnect);
  $('s-connect').addEventListener('click', function () { openConnect(''); });
  // Agenten (agent.js): knappen visar vem du pratar med och öppnar samtalet, Connects flik O.R.T.I. Agenterna svarar
  // från jobbets TV, så Connect väljer fliken Jobbet (My TV Jobbet (webb)) när den här webbläsaren är den TV:n.
  $('b-agent').addEventListener('click', function () {
    var changed = window.ConnectWebb && ConnectWebb.forAgent && ConnectWebb.forAgent(), f = $('c-frame');
    if (changed || !f.getAttribute('src')) f.src = CONNECT + '#tab=orti';
    else try { f.contentWindow.location.hash = '#tab=orti'; } catch (e) { f.src = CONNECT + '#tab=orti'; }
    if (!connectIntro && window.OrtiIntro && OrtiIntro.again) connectIntro = OrtiIntro.again() || connectIntro;
    $('connect').hidden = false;
    closeSheet();
  });

  /**
   * Fliken som en enhet i Connect: dess sökämne och fjärrämne (tv/search.js, koppla.js), som i TV:ns QR-kod.
   * Fliken startas om den inte är öppen, och den lyssnar sedan så länge My TV är öppet.
   */
  function pair(f) {
    var msg = $('s-connect-msg'), tries = 0;
    msg.textContent = 'Startar ' + NAMN[f] + '…';
    msg.className = 'msg';
    frame(f);
    (function wait() {
      var w = null;
      try { w = frames[f].contentWindow; } catch (e) { w = null; }
      if (w && w.Koppla && w.Koppla.ensure) {
        var st = '', r = '';
        try { st = w.Search && w.Search.ensure ? w.Search.ensure() : ''; } catch (e) { st = ''; }
        try { r = w.Koppla.ensure(); } catch (e) { r = ''; }
        if (!r) { msg.textContent = 'Fliken gav ingen kopplingskod.'; msg.className = 'msg err'; return; }
        msg.textContent = '';
        // k= ger enheten ett namn i Connect (samma format som Connects egen "alla TV:ar"-länk).
        var k = btoa(unescape(encodeURIComponent(JSON.stringify([{s: st || undefined, r: r, n: 'My TV ' + NAMN[f] + ' (webb)', o: 1}]))))
          .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        openConnect('#' + (st ? st + '&r=' : '') + r + '&k=' + k + '&tab=kontroll');
        return;
      }
      if (++tries > 60) { msg.textContent = NAMN[f] + ' startade inte. Prova igen.'; msg.className = 'msg err'; return; }
      setTimeout(wait, 250);
    })();
  }
  $('s-pair-hemma').addEventListener('click', function () { pair('hemma'); });
  $('s-pair-jobbet').addEventListener('click', function () { pair('jobbet'); });

  // MARK: - Nycklar på TV:arna (tvnycklar.js)

  function drawTvKeys() {
    var box = $('tk-list'), tvs = TvNycklar.all(), last = TvNycklar.latest();
    box.textContent = '';
    if (!tvs.length) { var p = document.createElement('p'); p.className = 'msg'; p.textContent = 'Ingen TV hämtad än.'; box.appendChild(p); }
    tvs.forEach(function (t) {
      var c = document.createElement('div');
      c.className = 'tvk';
      var h = document.createElement('div');
      h.className = 'tvkh';
      h.innerHTML = '<b></b><span></span>';
      h.firstChild.textContent = t.name;
      h.lastChild.textContent = 'hämtad ' + TvNycklar.ago(t.at);
      c.appendChild(h);
      var ul = document.createElement('ul');
      ul.className = 'keys';
      t.items.forEach(function (i) {
        var li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
        a.textContent = i[0];
        b.textContent = i[1] ? (i[2] || 'finns') : 'saknas';
        li.className = i[1] ? 'set' : '';
        li.appendChild(a);
        li.appendChild(b);
        ul.appendChild(li);
      });
      c.appendChild(ul);
      box.appendChild(c);
    });
    // "Använd": den senast hämtade TV:n som har värden kvar (knappen här eller Connect).
    takeFrom = null;
    tvs.some(function (t) { var f = TvNycklar.withValues(t.name); if (f) takeFrom = f; return !!f; });
    $('tk-take').hidden = !takeFrom;
    if (takeFrom) $('tk-take').textContent = 'Använd nycklarna från ' + takeFrom.name + (window.Valv && Valv.on() ? ' (sparas i valvet)' : '');
    var pd = TvNycklar.paired();
    $('tk-get').textContent = pd.length ? 'Hämta från ' + (pd.length === 1 ? pd[0].name : 'alla ' + pd.length + ' TV:ar') : 'Koppla TV:arna i Connect';
  }
  var takeFrom = null;
  $('tk-get').addEventListener('click', function () {
    var pd = TvNycklar.paired();
    if (!pd.length) { openConnect(''); toast('Koppla TV:n i Connect (QR-koden på TV:n), sen tillbaka hit.'); return; }
    $('tk-msg').textContent = 'Frågar ' + pd.map(function (d) { return d.name; }).join(', ') + '… (Free My TV ska vara öppen på TV:n)';
    $('tk-msg').className = 'msg';
    TvNycklar.fetchAll(null, function (r) {
      var miss = r.asked - r.answered;
      $('tk-msg').textContent = r.answered ? r.answered + ' av ' + r.asked + ' svarade.' + (miss ? ' De andra: är Free My TV öppen där?' : '') : 'Ingen TV svarade. Free My TV behöver vara öppen på TV:n.';
      $('tk-msg').className = 'msg' + (r.answered ? ' ok' : ' err');
      drawTvKeys();
    });
  });
  $('tk-take').addEventListener('click', function () {
    var last = takeFrom;
    if (!last) return;
    var n = TvNycklar.take(last);
    $('tk-msg').textContent = n + ' nycklar och länkar från ' + last.name + ' är nu i webben. Laddar om…';
    $('tk-msg').className = 'msg ok';
    var done = function () { setTimeout(function () { location.reload(); }, 900); };
    if (window.Valv && Valv.on()) Valv.sync().then(done); else done();
  });
  TvNycklar.listen(function (t) {
    if (!t) return;
    toast('Hämtat från ' + t.name + '. Se Inställningar → Nycklar på TV:arna.');
    if (!$('sheet').hidden) drawTvKeys();
  });

  // MARK: - O.R.T.I.-valvet (valv.js): nycklarna och länkarna på ett ställe
  // Länken till Valvet och kopplingar på grenens adress (pin.js), inte commitens.
  if ($('v-valvet')) $('v-valvet').href = (window.WEBB_home || String)('valvet.html');

  function vmsg(t, c) { $('v-msg').textContent = t || ''; $('v-msg').className = 'msg' + (c ? ' ' + c : ''); }
  var vCreating = false;
  function drawValv() {
    var st = window.Valv && Valv.status();
    $('v-login').hidden = !!st;
    $('v-in').hidden = !st;
    $('v-f2').hidden = !vCreating;
    $('v-go').textContent = vCreating ? 'Skapa valv' : 'Logga in';
    if (st) vmsg(st.err ? 'Fel: ' + st.err : st.at ? 'Inloggad · synkat ' + new Date(st.at).toLocaleString('sv-SE', {weekday: 'short', hour: '2-digit', minute: '2-digit'}) : 'Inloggad', st.err ? 'err' : 'ok');
    $('v-url').placeholder = window.Valv ? Valv.defaultUrl : '';
  }
  $('v-adv').addEventListener('click', function () { $('v-f3').hidden = !$('v-f3').hidden; });
  $('v-login').addEventListener('submit', function (e) { e.preventDefault(); });
  $('v-go').addEventListener('click', function (e) {
    e.preventDefault();
    var p = $('v-p1').value;
    if (vCreating && $('v-p2').value !== p) { vmsg('Fraserna är inte lika.', 'err'); return; }
    vmsg(vCreating ? 'Skapar valvet…' : 'Låser upp…');
    Valv.login(p, $('v-url').value.trim(), vCreating).then(function (r) {
      if (r.nytt) {
        vCreating = true;
        drawValv();
        vmsg('Inget valv med den frasen. Stämmer frasen? Skriv den igen för att skapa ett nytt valv med nycklarna härifrån.');
        $('v-p2').focus();
        return;
      }
      if (!r.ok) { vmsg('Valvet: ' + (r.error || 'fel'), 'err'); return; }
      vmsg(r.created ? 'Valvet är skapat. Spara huvudfrasen i lösenordshanteraren.' : 'Inloggad – nycklarna är hämtade.', 'ok');
      setTimeout(function () { location.reload(); }, 1400);
    }).catch(function (e) { vmsg(e.message, 'err'); });
  });
  $('v-sync').addEventListener('click', function () {
    vmsg('Synkar…');
    Valv.sync().then(function (r) {
      if (!r.ok) { vmsg('Valvet: ' + r.error, 'err'); return; }
      if (r.changed || r.reload) { vmsg('Uppdaterat från valvet.', 'ok'); setTimeout(function () { location.reload(); }, 700); }
      else drawValv();
    });
  });
  $('v-out').addEventListener('click', function () {
    var b = this;
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Säker? Tryck igen'; return; }
    b.dataset.sure = '';
    b.textContent = 'Logga ut här';
    Valv.logout();
    vCreating = false;
    drawValv();
    vmsg('Utloggad på den här enheten.');
  });

  // MARK: - Start

  place();
  remote(!!skal.remote);
  var first = (location.hash || '').slice(1);
  show(FLIKAR.indexOf(first) >= 0 ? first : skal.flik || 'hemma');
  window.addEventListener('hashchange', function () {
    var f = location.hash.slice(1);
    if (FLIKAR.indexOf(f) >= 0 && f !== cur) show(f);
  });
  barUp();

  // Valvet: synka vid start och när My TV kommer tillbaka; kom något nytt laddas flikarna om (de läser nycklarna då).
  if (window.Valv) {
    Valv.listen(function (st) {
      if (!(st.ok && st.changed && !st.reload)) return;
      reloadAll();
      Vakt.restart();   // nya ämnen från valvet
      // Connect (om den har öppnats): läs om listan med TV:arna när den inte syns.
      var cf = $('c-frame');
      if (cf.getAttribute('src') && $('connect').hidden) cf.src = cf.src;
    });
    Valv.auto(function () { location.reload(); });
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register((window.WEBB_home || String)('sw.js')).catch(function () {});
  }
})();
