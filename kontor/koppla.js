/*
 * Koppla mobilen (kompisens projektor): knappen Mobilen uppe till höger visar en QR-kod. Mobilens kamera (iPhone och
 * Android, ingen app) öppnar phone/fjarr.html, en fjärrkontroll i webbläsaren: pilar, OK, Tillbaka, skriva text i
 * TV:ns textfält och spara TMDB-nyckeln direkt. Meddelandena går genom ntfy.sh på ett hemligt ämne som bara TV:n och
 * mobilen känner till (<ämne>-tv till TV:n, <ämne>-ph till mobilen); inget sparas någon annanstans. ES5.
 * Laddas av android/kompis.js; knappen finns där CONFIG.buttons tar med 'phone'.
 */
var Koppla = (function () {
  'use strict';
  var STORE = 'fmtv.remote';
  var RELAY = (window.CONFIG && CONFIG.relay) || 'https://ntfy.sh/';
  // Reserven (ntfy.sh): TV:n lyssnar på båda och svarar på den egna servern när den når den, annars där mobilen hördes.
  var BACKUP = (window.CONFIG && CONFIG.relayBackup) || 'https://ntfy.sh/';
  var RELAYS = BACKUP && BACKUP !== RELAY ? [RELAY, BACKUP] : [RELAY];
  // O.R.T.I. Connect: QR-koden öppnar appen (phone/index.html, fliken Kontroll) med både sökämnet och fjärrämnet.
  var PAGE = (window.CONFIG && CONFIG.phoneUrl) || 'https://raw.githack.com/MrOrtiiz/my-tv/main/phone/index.html';
  var QRLIB = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
  var KEYS = {left: 37, up: 38, right: 39, down: 40, ok: 13, back: (window.TV && TV.keys && TV.keys.back) || 461};

  var cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { cfg = {}; }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(cfg)); } catch (e) {} }

  function rid(n) {
    var abc = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', out = '', b = null;
    try { b = new Uint8Array(n); window.crypto.getRandomValues(b); } catch (e) { b = null; }
    for (var i = 0; i < n; i++) out += abc.charAt((b ? b[i] : Math.floor(Math.random() * 256)) % abc.length);
    return out;
  }
  function topic() { if (!cfg.topic) { cfg.topic = 'fmtv-r-' + rid(24); save(); } return cfg.topic; }
  function url() {
    var st = window.Search && Search.ensure ? Search.ensure() : '';
    return PAGE + '#' + (st ? st + '&r=' : '') + topic() + '&tab=kontroll';
  }
  /** Fjärrämnet, och att TV:n lyssnar på det (Sök lägger det i sin QR-kod). */
  function ensure() { var had = !!cfg.topic; topic(); if (!had || !es) listen(); return cfg.topic; }
  /** Till mobilen, bara när den har hörts av den senaste halvtimmen (O.R.T.I.:s läge, orti.js). */
  function tell(o) { if (cfg.topic && lastAt && Date.now() - lastAt < 1800000) post(o); }

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  function toast(text) { if (window.FreeMyTV && FreeMyTV.toast) FreeMyTV.toast(text); }

  // MARK: - ntfy

  var es = null, ess = [], from = RELAY, connected = false, lastAt = 0;
  /** Svaret går via den egna servern när TV:n har kontakt med den, annars via reläet mobilen senast hördes på. */
  function via() { return ess[0] && ess[0].readyState === 1 ? RELAY : from; }

  function post(o) {
    try {
      var x = new XMLHttpRequest();
      x.open('POST', via() + topic() + '-ph?cache=no', true);
      x.timeout = 10000;
      x.send(JSON.stringify(o));
    } catch (e) {}
  }

  function listen() {
    if (!window.EventSource) return;
    for (var j = 0; j < ess.length; j++) { try { ess[j].close(); } catch (e) {} }
    ess = [];
    for (var i = 0; i < RELAYS.length; i++) ess.push(listenOn(RELAYS[i], i));
    es = ess[0];
  }
  function listenOn(rl, i) {
    // lastId gäller bara på den egna servern (id:n skiljer sig mellan reläerna)
    var since = i === 0 && cfg.lastId ? encodeURIComponent(cfg.lastId) : '1m';
    var x = new EventSource(rl + topic() + '-tv/sse?since=' + since);
    x.onmessage = function (e) {
      var m = null, o = null;
      try { m = JSON.parse(e.data); } catch (y) { return; }
      if (!m || m.event !== 'message') return;
      if (m.id && i === 0) { cfg.lastId = m.id; save(); }
      if (m.time && Date.now() / 1000 - m.time > 120) return;   // gammalt: inte nu
      try { o = JSON.parse(m.message); } catch (y) { return; }
      if (o) { from = rl; fromPhone(o); }
    };
    return x;
  }

  function press(code) {
    var e = document.createEvent('Event');
    e.initEvent('keydown', true, true);
    Object.defineProperty(e, 'keyCode', {get: function () { return code; }});
    Object.defineProperty(e, 'which', {get: function () { return code; }});
    e.fromPhone = true;   // kodlas.js: mobilens tryck går igenom låset
    (document.activeElement || document).dispatchEvent(e);
  }

  function fish(o) {
    function note(say, bad) { post({t: 'note', say: say, bad: !!bad, fish: true, ok: !bad}); }
    if (!window.FishVoice || !window.Orti || typeof Prefs === 'undefined') { note('Fish Audio finns inte på ' + tvName() + '.', true); return; }
    var line = String(o.v || '').replace(/\s+/g, ''), vid = String(o.id || '').replace(/\s+/g, '');
    if (vid && !/^[A-Za-z0-9_-]{8,64}$/.test(vid)) { note('Röst-ID:t ser inte rätt ut (32 tecken från fish.audio).', true); return; }
    function done(what) {
      if (vid) Prefs.set('orti.fishVoice', vid);
      Prefs.set('orti.provider', 'fish');
      note(what + ' på ' + tvName() + '. O.R.T.I. säger en testreplik nu.');
      Orti.test();
    }
    if (!line) {
      if (!vid) return;
      if (!FishVoice.configured()) { note('Skicka serverraden först (adress#enhetsnyckel).', true); return; }
      done('Röst-ID:t är sparat');
      return;
    }
    var m = /^(https:\/\/[^\s#]+?)\/*#([A-Za-z0-9._~-]{16,200})$/.exec(line);
    if (!m) { note('Raden ska vara adressen (https://…), ett # och enhetsnyckeln.', true); return; }
    note('Provar Fish-servern…');
    FishVoice.check(m[1], m[2], function (err) {
      if (err) { note(err, true); return; }
      Prefs.set('orti.fishServer', m[1]);
      Prefs.set('orti.fishKey', m[2]);
      done('Fish Audio är inställt');
    });
  }

  function tvName() { return (window.CONFIG && CONFIG.tvName) || 'Projektorn'; }

  function fromPhone(o) {
    lastAt = Date.now();
    if (o.t === 'hello') {
      var was = connected;
      connected = true;
      var keys = [];
      for (var kk in KEYS) if (KEYS.hasOwnProperty(kk)) keys.push(kk);
      post({t: 'hi', tv: tvName(), tmdb: !!(window.Data && Data.hasKey()), orti: !!window.Orti, oq: !!(window.Orti && Orti.quiet), om: window.Orti && Orti.micEvent ? 1 : 0, keys: keys,
        office: window.Office ? 1 : 0,
        fish: window.FishVoice ? (FishVoice.configured() ? 1 : 0) : undefined,   // Fish Audio-rösten: inställd (1), finns (0)
        st: window.Search && Search.ensure ? Search.ensure() : undefined, status: window.Search && Search.status ? Search.status() : undefined});
      if (!was) toast('Mobilen är ansluten.');
      if (opened) draw();
      return;
    }
    if (o.t === 'key' && KEYS.hasOwnProperty(o.k)) {
      if (opened && o.k !== 'back') close();   // fönstret med QR-koden går undan när mobilen styr
      press(KEYS[o.k]);
      return;
    }
    if (o.t === 'text') {
      var f = document.activeElement;
      if (f && (f.tagName === 'INPUT' || f.tagName === 'TEXTAREA')) {
        f.value = String(o.v || '');
        try { f.dispatchEvent(new Event('input', {bubbles: true})); } catch (e) {}
        post({t: 'note', say: 'Skrivet på ' + tvName() + '.'});
      } else {
        post({t: 'note', say: 'Inget textfält är öppet på ' + tvName() + '. Öppna fältet med OK först.', bad: true});
      }
      return;
    }
    // O.R.T.I. (orti.js): en fråga från mobilen (talad eller skriven); svaret sägs på TV:n och går tillbaka som text.
    if (o.t === 'orti') {
      if (!window.Orti) { post({t: 'orti', a: 'O.R.T.I. finns inte på ' + tvName() + '.', bad: true}); return; }
      // agent: 'selma' = SELMA svarar (orti.js, sedan 2026-12-15); svaret säger vem som svarade, så att Connect ser det.
      var ag = o.agent === 'selma' ? 'selma' : 'orti';
      Orti.ask(String(o.q || '').slice(0, 300), function (text) { post({t: 'orti', a: text, agent: ag}); }, {quiet: o.quiet === true, agent: ag});
      return;
    }
    // Mobilens mikrofon (O.R.T.I. Connect): på, nivåerna i paket och av, så att kärnan visar LYSSNAR bara när den
    // faktiskt är på och följer hans röst (orti.js micEvent, karna.js). Inget ljud skickas, bara nivåer 0–99.
    if (o.t === 'omic') {
      if (window.Orti && Orti.micEvent) {
        var lv = [];
        for (var li = 0; o.l && li < o.l.length && li < 64; li++) lv.push(Math.max(0, Math.min(99, +o.l[li] || 0)));
        Orti.micEvent({s: o.s === 'on' || o.s === 'off' || o.s === 'lv' ? o.s : '', id: String(o.id || '').slice(0, 16), l: lv, q: o.q === 1 ? 1 : 0});
      }
      return;
    }
    // Azure-nyckeln för rösten Mattias: provas med en kort mening och sparas bara på TV:n.
    if (o.t === 'azure') {
      if (!window.Orti) { post({t: 'note', say: 'O.R.T.I. finns inte på ' + tvName() + '.', bad: true, azure: true}); return; }
      var ak = String(o.v || '').replace(/\s+/g, ''), region = /^[a-z0-9]{3,30}$/.test(o.r || '') ? o.r : 'swedencentral';
      if (!ak) return;
      post({t: 'note', say: 'Provar nyckeln hos Azure…', azure: true});
      Orti.tryAzure(ak, region, function (say, bad) { post({t: 'note', say: say, bad: !!bad, azure: true, ok: !bad}); });
      return;
    }
    // Fish Audio-rösten (fish.js): serverraden adress#enhetsnyckel och/eller röst-ID från mobilen. Servern provas innan
    // något sparas; allt sparas bara på TV:n. Fish-nyckeln själv finns bara på servern och skickas aldrig hit.
    if (o.t === 'fish') { fish(o); return; }
    // O.R.T.I. Office Control (mobilen): läge, fokus, uppdrag och inställningar; svaret är TV:ns läge (officeState).
    if (o.t === 'office') { office(o); return; }
    // HUL:s årshjul (arshjul.js): mobilen läser, ändrar ärenden och aktiviteter, sätter filtret och öppnar hjulet på TV:n.
    if (o.t === 'hul') { hul(o); return; }
    if (o.t === 'tmdb') {
      var key = String(o.v || '').replace(/\s+/g, '');
      if (!window.Data || !Data.checkKey || typeof Prefs === 'undefined') { post({t: 'note', say: 'Hemskärmen är inte klar än. Försök igen.', bad: true}); return; }
      post({t: 'note', say: 'Kontrollerar nyckeln med TMDB…'});
      Data.checkKey(key, function (err) {
        if (err) { post({t: 'note', say: err.rejected ? 'TMDB godtog inte nyckeln.' : 'Nådde inte TMDB: ' + err.message, bad: true}); return; }
        Prefs.set('tmdbKey', key);
        Data.keyChanged();
        post({t: 'note', say: 'TMDB-nyckeln är sparad på ' + tvName() + '. Filmtipsen kommer om en stund.', tmdb: true});
        toast('TMDB-nyckeln är sparad.');
      });
    }
  }

  // MARK: - O.R.T.I. Office Control

  /** Det mobilen kan ändra: varje del kontrollerar själv sina värden (Office.set har en vitlista per inställning). */
  function office(o) {
    if (!window.Office) { post({t: 'office', err: 'O.R.T.I. Office finns inte på ' + tvName() + '.'}); return; }
    var a = String(o.a || ''), ok = true, note = '';
    if (a === 'set') ok = Office.set(String(o.k || ''), o.v);
    else if (a === 'mode') ok = !!window.Lagen && Lagen.choose(String(o.m || ''), o.perm === true);
    else if (a === 'focus' && window.Fokus) {
      var op = String(o.op || '');
      ok = op === 'start' ? Fokus.start(+o.min) : op === 'pause' ? Fokus.pause() : op === 'resume' ? Fokus.resume() : op === 'stop' ? Fokus.stop() : false;
    } else if (a === 'orti' && window.Orti) {
      var k = String(o.k || ''), v = o.v;
      if (k === 'volume' && typeof v === 'number' && v >= 0.1 && v <= 1) Prefs.set('orti.volume', Math.round(v * 100) / 100);
      else if (k === 'on' && typeof v === 'boolean') Prefs.set('orti.on', v);
      else ok = false;
    } else if (a === 'test' && window.Orti && Orti.test) Orti.test();
    else if (a === 'brief' && window.Briefing) { note = Briefing.sayNow(String(o.type || '')) || 'Inget att säga just nu (data saknas).'; }
    else if (a === 'reset') Office.reset();
    else if (a === 'cmdshow' && window.CommandSaver) ok = CommandSaver.show();
    else if (a === 'lock' && window.Kodlas) {   // kodlåset (kodlas.js): ny kod, lås nu, lås upp, ta bort, rensa loggen
      var lo = String(o.op || '');
      ok = lo === 'set' ? Kodlas.setCode(o.seq) : lo === 'now' ? Kodlas.lockNow() : lo === 'open' ? Kodlas.unlock() : lo === 'clear' ? Kodlas.clear() : lo === 'clearlog' ? Kodlas.clearLog() : false;
      if (ok) note = lo === 'set' ? 'Koden är sparad på ' + tvName() + '.' : lo === 'open' ? 'Upplåst på ' + tvName() + '.' : lo === 'now' ? 'Låst.' : '';
    }   // Command Center visas nu (vilken tangent som helst stänger)
    else if (a !== 'get') ok = false;
    officeState(note || (ok ? '' : 'Ändringen godtogs inte.'), ok);
  }

  /** TV:ns Office-läge till mobilen; uppdragen i egna meddelanden (ntfy tar 4 kB per meddelande). */
  function officeState(note, ok) {
    if (!window.Office) return;
    var snap = Office.snapshot();
    post({t: 'office', s: snap, note: note || '', ok: ok !== false, rev: Date.now()});
    if (!window.Uppdrag) return;
    var l = Uppdrag.compact(), parts = Math.max(1, Math.ceil(l.length / 12));
    for (var i = 0; i < parts; i++) post({t: 'otasks', p: i, n: parts, l: l.slice(i * 12, i * 12 + 12), src: i ? undefined : Uppdrag.source()});
  }

  // Ändringar på TV:n (schemat byter läge, fokus tar slut, ett uppdrag bockas av): till mobilen om den hörts nyligen.
  var pushTimer = 0;
  function pushOffice() {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { if (cfg.topic && lastAt && Date.now() - lastAt < 1800000) officeState(''); }, 800);
  }
  var hookTries = 0, hook = setInterval(function () {   // office.js laddas efter den här filen
    if (++hookTries > 120) clearInterval(hook);
    if (!window.Office) return;
    clearInterval(hook);
    Office.on('mode', pushOffice);
    Office.on('focus', pushOffice);
    Office.on('tasks', pushOffice);
    // Kodlåset: fel kod och låst/upplåst går till mobilen även om den inte hörts av på länge (om den är öppen nu)
    Office.on('lock', function () { clearTimeout(pushTimer); pushTimer = setTimeout(function () { if (cfg.topic) officeState(''); }, 800); });
  }, 1000);

  // MARK: - HUL:s årshjul (O.R.T.I. Connect → Office → Årshjul)

  /** a: get | ops (ändringar, sparas i Drive genom årshjulsskriptet) | link (länken till skriptet) | filter | open | close | reload. */
  function hul(o) {
    if (!window.Arshjul) { post({t: 'hulr', ok: false, note: 'Årshjulet finns inte på ' + tvName() + '.'}); return; }
    var a = String(o.a || ''), id = String(o.id || '').slice(0, 20);
    if (a === 'ops') {
      Arshjul.write(o.ops, function (err) {
        post({t: 'hulr', id: id, ok: !err, note: err || 'Sparat i årshjulet.'});   // det nya kommer med onChange
      });
      return;
    }
    if (a === 'link') {
      post({t: 'hulr', id: id, ok: true, note: 'Provar länken …'});
      Arshjul.setLink(String(o.v || '').slice(0, 300), function (err, what) {
        post({t: 'hulr', id: id, ok: !err, note: err || 'Länken är sparad på ' + tvName() + ': ' + what + '.'});
      });
      return;
    }
    if (a === 'filter') { Arshjul.setFilter(o.f); return; }   // onChange skickar det nya
    if (a === 'open') Arshjul.open(o.focus === 'arenden' ? 'arenden' : 'arshjul');
    else if (a === 'close') Arshjul.close();
    else if (a === 'reload') { Arshjul.reload(); post({t: 'hulr', id: id, ok: true, note: 'Hämtar årshjulet på nytt…'}); return; }
    else if (a !== 'get') { post({t: 'hulr', id: id, ok: false, note: 'Okänd begäran.'}); return; }
    hulState();
  }

  /** Hela årshjulet till mobilen: först huvudet, sedan aktiviteterna och ärendena i delar under 3,2 kB (ntfy tar 4 kB). */
  function hulState() {
    if (!window.Arshjul) return;
    var d = Arshjul.doc() || {}, rev = d.rev || 0, h = Arshjul.health();
    var parts = {acts: split(d.acts || []), arenden: split(d.arenden || [])};
    post({t: 'hulh', rev: rev, at: d.at || '', rings: d.rings || [], f: Arshjul.filter(), h: h, open: Arshjul.isOpen(),
      n: {acts: parts.acts.length, arenden: parts.arenden.length}});
    for (var k in parts) {
      if (!parts.hasOwnProperty(k)) continue;
      for (var i = 0; i < parts[k].length; i++) post({t: 'huli', rev: rev, k: k, p: i, n: parts[k].length, l: parts[k][i]});
    }
  }
  function split(l) {
    var out = [], cur = [], size = 0;
    for (var i = 0; i < l.length; i++) {
      var n = JSON.stringify(l[i]).length + 1;
      if (cur.length && size + n > 3200) { out.push(cur); cur = []; size = 0; }
      cur.push(l[i]);
      size += n;
    }
    if (cur.length || !out.length) out.push(cur);
    return out;
  }
  var hulTimer = 0, hulHook = setInterval(function () {   // arshjul.js laddas efter den här filen
    if (!window.Arshjul) return;
    clearInterval(hulHook);
    Arshjul.onChange(function () {
      clearTimeout(hulTimer);
      hulTimer = setTimeout(function () { if (cfg.topic && lastAt && Date.now() - lastAt < 1800000) hulState(); }, 800);
    });
  }, 1000);
  setTimeout(function () { clearInterval(hulHook); }, 120000);

  // MARK: - Fönstret med QR-koden

  var root = null, opened = false;

  function loadQr(done) {
    if (window.qrcode) { done(true); return; }
    var s = document.createElement('script');
    s.src = QRLIB;
    s.onload = s.onerror = function () { done(!!window.qrcode); };
    document.head.appendChild(s);
  }

  // MARK: - Kopplingskoden (O.R.T.I. Connect)
  //
  // 8 tecken (utan I, L, O, 0 och 1) som skrivs in i O.R.T.I. Connect i stället för att skanna QR-koden. TV:n lyssnar på
  // fmtv-p-<kod>-tv bara medan fönstret Mobilen eller Sök → Koppla mobilen visar koden (högst 15 minuter), svarar en gång
  // med sina ämnen på fmtv-p-<kod>-ph (cache=no) och byter sedan kod.

  var CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var code = '', codeEs = null, codeAt = 0, paired = false, owners = {}, codeBusy = false;
  /** Kopplingskoden: en lyssnare per relä, stängs ihop. */
  function codeGroup() {
    var list = [];
    return {list: list, close: function () { for (var i = 0; i < list.length; i++) { try { list[i].close(); } catch (e) {} } }};
  }

  function newCode() {
    var b = null, out = '';
    try { b = new Uint8Array(8); window.crypto.getRandomValues(b); } catch (e) { b = null; }
    for (var i = 0; i < 8; i++) out += CODE_ABC.charAt((b ? b[i] : Math.floor(Math.random() * 256)) % CODE_ABC.length);
    return out;
  }
  function codeText() { return code ? code.slice(0, 4) + '-' + code.slice(4) : ''; }
  /** Sökämnet (search.js) när det finns, så att mobilen får både sök och fjärr. */
  function searchTopic() {
    if (window.Search && Search.ensure) return Search.ensure();
    try { var s = JSON.parse(localStorage.getItem('fmtv.search') || '{}'); return /^fmtv-[A-Za-z0-9]{10,}$/.test(s.topic || '') ? s.topic : undefined; } catch (e) { return undefined; }
  }
  function remoteTopic() { var had = !!cfg.topic; topic(); if (!had || !es) listen(); return cfg.topic; }
  function notify() {
    for (var k in owners) if (owners.hasOwnProperty(k) && typeof owners[k] === 'function') { try { owners[k](); } catch (e) {} }
  }

  function codeListen() {
    codeStop();
    if (!window.EventSource) return;
    code = newCode(); codeAt = Date.now();
    relisten(code);
  }
  function relisten(mine) {
    var grp = codeGroup();
    codeEs = grp;
    for (var i = 0; i < RELAYS.length; i++) grp.list.push(codeOn(RELAYS[i], i, mine, grp));
  }
  function codeOn(rl, i, mine, grp) {
    var x = new EventSource(rl + 'fmtv-p-' + mine + '-tv/sse');
    // Stängd anslutning (t.ex. nätet tappades): lyssna igen på samma kod. ntfy skickar bara nya meddelanden,
    // så TV:ns klocka behövs inte (den går ofta fel på projektorer och sticks).
    x.onerror = function () {
      if (x.readyState !== 2) return;
      setTimeout(function () { if (codeEs === grp && code === mine && grp.list[i] === x) grp.list[i] = codeOn(rl, i, mine, grp); }, 3000);
    };
    x.onmessage = function (e) {
      var m = null, o = null;
      try { m = JSON.parse(e.data); } catch (y) { return; }
      if (!m || m.event !== 'message' || mine !== code) return;
      if (Date.now() - codeAt > 900000) { codeStop(); notify(); return; }
      try { o = JSON.parse(m.message); } catch (y) { return; }
      if (!o || o.t !== 'pair') return;
      if (codeBusy) return;   // mobilen frågar igen var fjärde sekund (på alla reläer)
      codeBusy = true;
      // Svaret: via den egna servern om TV:n har kontakt med den, annars via reläet frågan kom på.
      var back = grp.list[0] && grp.list[0].readyState === 1 ? RELAY : rl;
      var r = new XMLHttpRequest();
      r.open('POST', back + 'fmtv-p-' + mine + '-ph?cache=no', true);
      r.timeout = 10000;
      r.onload = function () {
        codeBusy = false;
        if (r.status >= 200 && r.status < 300) {
          if (mine !== code) return;
          paired = true;
          from = back;
          toast('Mobilen är kopplad.');
          codeListen();   // en kod används bara en gång
          notify();
          return;
        }
        // 429: ntfy.sh:s gratiskvot (250 meddelanden per dag och nät) är slut. Koden gäller fortfarande.
        toast(r.status === 429 ? 'ntfy.sh tar inte emot fler meddelanden från det här nätet just nu (gratiskvoten). Skanna QR-koden i stället.'
          : 'Kunde inte svara mobilen (servern svarade ' + r.status + '). Skanna QR-koden i stället.');
      };
      r.onerror = r.ontimeout = function () { codeBusy = false; toast('Kunde inte svara mobilen. Skanna QR-koden i stället.'); };
      r.send(JSON.stringify({t: 'paired', tv: tvName(), r: remoteTopic(), s: searchTopic()}));
    };
    return x;
  }
  function codeStop() {
    if (codeEs) { try { codeEs.close(); } catch (e) {} }
    codeEs = null; code = '';
  }
  /** Koden medan ett fönster visar den: who = 'koppla' eller 'search', onChange ritar om det fönstret. */
  function pairStart(who, onChange) { owners[who] = onChange || true; if (!codeEs) codeListen(); return codeText(); }
  function pairStop(who) {
    delete owners[who];
    for (var k in owners) if (owners.hasOwnProperty(k)) return;
    codeStop();
  }

  function draw() {
    if (!root) {
      root = el('div', 'koppla', document.getElementById('stage') || document.body);
      root.id = 'koppla';
    }
    root.innerHTML = '';
    var box = el('div', 'kp-box', root);
    el('div', 'kp-title', box, 'Koppla mobilen');
    el('img', 'kp-mark', box).src = 'orti-emblem.png';   // O.R.T.I.:s emblem (claude/orti-identitet.md)
    var q = el('div', 'kp-qr', box);
    loadQr(function (ok) {
      if (!ok) { q.textContent = 'QR-koden gick inte att ladda.'; return; }
      try { var qr = window.qrcode(0, 'M'); qr.addData(url()); qr.make(); q.innerHTML = qr.createSvgTag({cellSize: 8, margin: 2}); } catch (e) {}
    });
    var t = el('div', 'kp-text', box);
    el('div', 'kp-step', t, '1. Öppna kameran på mobilen och rikta den mot QR-koden.');
    el('div', 'kp-step', t, '2. Tryck på länken: O.R.T.I. Connect öppnas och styr ' + tvName() + '.');
    if (code) {
      el('div', 'kp-step', t, 'Eller skriv kopplingskoden i O.R.T.I. Connect:');
      el('div', 'kp-code', t, codeText());
    }
    el('div', 'kp-state' + (connected || paired ? ' on' : ''), t, paired ? '● Mobilen är kopplad' : connected ? '● Mobilen är ansluten' : '○ Väntar på mobilen…');
    el('div', 'kp-hint', box, 'Ingen app behövs. Koden gäller bara medan fönstret är öppet. Tillbaka stänger.');
  }

  function open() {
    listen();
    paired = false;
    pairStart('koppla', function () { if (opened) draw(); });
    draw();
    root.className = 'koppla open';
    opened = true;
  }

  function close() {
    opened = false;
    pairStop('koppla');
    if (root) root.className = 'koppla';
  }

  window.addEventListener('keydown', function (e) {
    if (!opened || e.defaultPrevented) return;   // spelaren (iptv.js, före oss) har redan tagit tangenten
    var k = e.keyCode;
    e.preventDefault();
    e.stopPropagation();
    if (k === 461 || k === 10009 || k === 27 || k === 8 || k === 13 || (window.TV && TV.keys && k === TV.keys.back)) close();
  }, true);

  // Har mobilen kopplats förut lyssnar TV:n från start, så att fjärrkontrollen fungerar direkt.
  if (cfg.topic) setTimeout(listen, 2000);

  return {open: open, close: close, isOpen: function () { return opened; }, ensure: ensure, tell: tell,
    /** Kopplingskoden (O.R.T.I. Connect): search.js visar den också under Sök → Koppla mobilen. */
    pairStart: pairStart, pairStop: pairStop};
})();
