/*
 * O.R.T.I. Connect (phone/index.html): mobilens kontrollcentral till Free My TV.
 *
 * Delarna, i den ordning de står här:
 *   Store        localStorage (orti.connect) och de gamla nycklarna, som skrivs kvar så att gamla sidor fungerar
 *   Devices      TV:arna: namn, grupp, favorit, standard-TV, och de två kanalerna per TV (s: sök, r: fjärr)
 *   Link         adressens # och parkopplingslänkar (gamla och nya QR-koder)
 *   Conn         ntfy.sh: en EventSource för alla TV:ar, hello/svar, status per kanal, skicka (i delar när det behövs)
 *   Theme        temat: följer TV:ns färger (festive.js, v4:s nattläge) eller ett eget
 *   UI           flikar, toppanelen, TV-väljaren, livestatus, toast
 *   Remote       Kontroll: fjärren, touchpad, tangentbord, dynamiska knappar
 *   Search       Sök
 *   Orti         O.R.T.I.: kärnan, mikrofonen, frågor och svar (AI-lagret är utbytbart, se AI)
 *   Saved        Sparat (Titta senare på TV:n)
 *   System       enheter, utseende, TV-inställningar, integrationer, diagnostik, om
 *
 * Protokollet är TV:ns eget (tv/search.js, tv/koppla.js); det nya här är valfritt och känns av: en TV som inte
 * rapporterar något får inga knappar eller värden som den inte har. Inga nycklar finns i koden.
 */
(function () {
  'use strict';

  var VERSION = '1.7.1', BUILD = '2026-12-18';
  var RELAY = (/[?&]relay=([^&#]+)/.exec(location.search) || [])[1];
  // Reläet mellan mobilen och TV:arna: Yuris egen server (proxy/relay), samma som CONFIG.relay på TV:arna.
  var DEFAULT_RELAY = 'https://orti-relay.ynafcop90.workers.dev/';
  RELAY = RELAY ? decodeURIComponent(RELAY) : DEFAULT_RELAY;
  if (!/\/$/.test(RELAY)) RELAY += '/';
  // Reserven: ntfy.sh. Mobilen lyssnar på båda och skickar till det relä TV:n senast svarade på (d.rl), så en TV som
  // inte når den egna servern (The Frame, 2026-12-01) fungerar ändå. Med ?relay= används bara det reläet, om inte ?backup= anges (tester).
  var BACKUP_RELAY = (/[?&]backup=([^&#]+)/.exec(location.search) || [])[1];
  BACKUP_RELAY = BACKUP_RELAY ? decodeURIComponent(BACKUP_RELAY) : /[?&]relay=/.test(location.search) ? '' : 'https://ntfy.sh/';
  var RELAYS = !BACKUP_RELAY || BACKUP_RELAY === RELAY ? [RELAY] : [RELAY, BACKUP_RELAY];
  function relayName(r) { return String(r || '').replace(/^https?:\/\//, '').replace(/\/$/, ''); }
  var ST = /^fmtv-[A-Za-z0-9]{10,}$/;          // sök-kanalen (tv/search.js)
  var RT = /^fmtv-r-[A-Za-z0-9]{24}$/;         // fjärrkanalen (tv/koppla.js)
  var GROUPS = [['hemma', 'HEMMA'], ['kontor', 'KONTOR'], ['kompis', 'KOMPIS'], ['ovrigt', 'ÖVRIGT']];
  var BASE_KEYS = ['up', 'down', 'left', 'right', 'ok', 'back'];

  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, parent, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function rid(n) {
    var abc = 'abcdefghijklmnopqrstuvwxyz0123456789', b = new Uint8Array(n), o = '';
    crypto.getRandomValues(b);
    for (var i = 0; i < n; i++) o += abc.charAt(b[i] % abc.length);
    return o;
  }
  /** En rubrik som på TV:ns noder: fyllt band och en linje. */
  function tag(parent, text) { var t = el('div', 'tag', parent); el('span', 'b', t, text); return t; }
  function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) : s; }
  function now() { return Date.now(); }
  function ago(t) {
    if (!t) return 'aldrig';
    var s = Math.round((now() - t) / 1000);
    if (s < 10) return 'nyss';
    if (s < 60) return s + ' s sedan';
    if (s < 3600) return Math.round(s / 60) + ' min sedan';
    return new Date(t).toLocaleString('sv-SE', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
  }
  /** Ämnet i loggar och diagnostik: bara början, ämnet är det som ger tillgång till TV:n. */
  function mask(t) { return t ? t.slice(0, t.indexOf('-r-') > 0 ? 9 : 7) + '…' : '–'; }

  // MARK: - Store

  var KEY = 'orti.connect';
  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function keep(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function raw(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function rawSet(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }

  var PREFS = {tab: 'kontroll', ctlMode: 'pad', themeSync: true, theme: 'standard', anim: true, glow: true, calm: 'system', tts: 'tv',
    ortiLang: 'sv-SE', searchLang: 'sv-SE', recent: [], haptics: true, noMeter: false};
  var S = load(KEY, null);
  if (!S || S.v !== 1) S = {v: 1, devices: [], current: '', def: '', prefs: {}, saved: {}, migrated: false};
  for (var pk in PREFS) if (PREFS.hasOwnProperty(pk) && S.prefs[pk] === undefined) S.prefs[pk] = PREFS[pk];
  if (!S.saved) S.saved = {};
  var P = S.prefs;

  /** Sparar, och skriver de gamla nycklarna (fmtv.tvs, fmtv.topic, fmtv.remote.topic, fmtv.lang) så att en återställd
   *  gammal sida hittar samma TV:ar. */
  function save() {
    var slim = JSON.parse(JSON.stringify(S));
    slim.devices.forEach(function (d) { delete d.live; });
    keep(KEY, slim);
    keep('fmtv.tvs', S.devices.filter(function (d) { return d.s; }).map(function (d) { return {topic: d.s, name: d.name, own: !!d.own}; }));
    var c = Devices.cur();
    if (c && c.s) rawSet('fmtv.topic', c.s);
    var r = c && c.r ? c.r : (S.devices.filter(function (d) { return d.r; })[0] || {}).r;
    if (r) rawSet('fmtv.remote.topic', r);
    rawSet('fmtv.lang', P.searchLang);
  }

  // MARK: - Devices

  var Devices = {
    all: function () { return S.devices; },
    byId: function (id) { for (var i = 0; i < S.devices.length; i++) if (S.devices[i].id === id) return S.devices[i]; return null; },
    byTopic: function (t) { for (var i = 0; i < S.devices.length; i++) { var d = S.devices[i]; if (d.s === t || d.r === t) return d; } return null; },
    cur: function () { return Devices.byId(S.current) || null; },
    make: function (o) {
      var d = {id: 'd' + rid(10), name: o.name || 'TV ' + (S.devices.length + 1), own: !!o.own, grp: o.grp || '', grpOwn: !!o.grpOwn, fav: false,
        s: o.s || '', r: o.r || '', model: '', platform: '', added: now(), last: {s: 0, r: 0}, caps: {}};
      S.devices.push(d);
      return d;
    },
    live: function (d) {
      if (!d.live) d.live = {hel: {s: 0, r: 0}, rep: {s: 0, r: 0}, status: null, ostate: '', keys: null};
      return d.live;
    },
    /** b går upp i a: kanalerna, namnet (ett eget namn vinner), favorit och standard. */
    merge: function (a, b) {
      if (!a || !b || a === b) return a;
      if (!a.s) a.s = b.s;
      if (!a.r) a.r = b.r;
      if (!a.own && b.own) { a.name = b.name; a.own = true; }
      if (!a.grpOwn && b.grpOwn) { a.grp = b.grp; a.grpOwn = true; }
      a.fav = a.fav || b.fav;
      for (var k in b.caps) if (b.caps.hasOwnProperty(k) && a.caps[k] === undefined) a.caps[k] = b.caps[k];
      a.last.s = Math.max(a.last.s || 0, b.last.s || 0); a.last.r = Math.max(a.last.r || 0, b.last.r || 0);
      if (S.def === b.id) S.def = a.id;
      if (S.current === b.id) S.current = a.id;
      if (S.saved[b.id] && !S.saved[a.id]) S.saved[a.id] = S.saved[b.id];
      delete S.saved[b.id];
      S.devices = S.devices.filter(function (x) { return x !== b; });
      return a;
    },
    remove: function (d) {
      S.devices = S.devices.filter(function (x) { return x !== d; });
      delete S.saved[d.id];
      if (S.def === d.id) S.def = '';
      if (S.current === d.id) S.current = (S.devices[0] || {}).id || '';
    },
    /** Lägger till eller hittar TV:n med de här ämnena; två poster för samma TV slås ihop. */
    adopt: function (s, r) {
      var a = s ? Devices.byTopic(s) : null, b = r ? Devices.byTopic(r) : null;
      if (a && b && a !== b) return Devices.merge(a, b);
      var d = a || b;
      if (!d) d = Devices.make({s: s, r: r});
      if (s && !d.s) d.s = s;
      if (r && !d.r) d.r = r;
      return d;
    },
    grpName: function (g) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][0] === g) return GROUPS[i][1]; return ''; },
    /** Gruppen när TV:n inte säger den själv: jobbets TV har O.R.T.I., kompisens projektor heter Projektorn på Android. */
    guessGrp: function (d) {
      var n = (d.name || '').toLowerCase();
      if (d.caps.orti) return 'kontor';
      if (/frame|freestyle|lg|barn/.test(n) || d.platform === 'tizen' || d.platform === 'webos') return 'hemma';
      return '';
    },
    label: function (d) { return d ? d.name : 'Ingen TV'; }
  };

  // Det som fanns före O.R.T.I. Connect: söksidans lista (fmtv.tvs, fmtv.topic) och fjärrsidans ämne (fmtv.remote.topic).
  if (!S.migrated) {
    var oldTvs = load('fmtv.tvs', []), oldTopic = raw('fmtv.topic'), oldRemote = raw('fmtv.remote.topic');
    (Array.isArray(oldTvs) ? oldTvs : []).forEach(function (t) {
      if (!t || !ST.test(t.topic) || Devices.byTopic(t.topic)) return;
      Devices.make({s: t.topic, name: clip(t.name || 'TV', 40), own: !!t.own});
    });
    if (ST.test(oldTopic) && !Devices.byTopic(oldTopic)) Devices.make({s: oldTopic, name: 'TV'});
    if (RT.test(oldRemote) && !Devices.byTopic(oldRemote)) Devices.make({r: oldRemote, name: 'TV (fjärrkontroll)'});
    var cur0 = ST.test(oldTopic) ? Devices.byTopic(oldTopic) : null;
    if (cur0) S.current = cur0.id;
    var ol = raw('fmtv.lang');
    if (/^(sv-SE|es-ES|en-US)$/.test(ol)) P.searchLang = ol;
    S.migrated = true;
  }

  // MARK: - Link

  var Link = {
    /** #fmtv-AAA, #fmtv-r-BBB, #fmtv-AAA&r=fmtv-r-BBB, s=, r=, tab=, k= (alla TV:ar, för hemskärmen på iPhone). */
    parse: function (h) {
      var out = {s: '', r: '', tab: '', k: ''};
      String(h || '').replace(/^#/, '').split('&').forEach(function (part) {
        if (!part) return;
        var i = part.indexOf('='), k = i < 0 ? '' : part.slice(0, i), v = part.slice(i + 1);
        try { v = decodeURIComponent(v); } catch (e) {}
        if (!k) { if (RT.test(v)) out.r = v; else if (ST.test(v)) out.s = v; }
        else if (k === 's' && ST.test(v)) out.s = v;
        else if (k === 'r' && RT.test(v)) out.r = v;
        else if (k === 'tab') out.tab = clip(v, 12);
        else if (k === 'k') out.k = clip(v, 6000);
      });
      return out;
    },
    /** En inklistrad länk eller ett ämne (System → Lägg till enhet). */
    fromText: function (text) {
      text = String(text || '').trim();
      var h = text.indexOf('#') >= 0 ? text.slice(text.indexOf('#')) : text;
      return Link.parse(h);
    },
    pack: function () {
      var list = S.devices.map(function (d) { return {s: d.s || undefined, r: d.r || undefined, n: d.name, g: d.grp || undefined, o: d.own ? 1 : undefined}; });
      return btoa(unescape(encodeURIComponent(JSON.stringify(list)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    },
    unpack: function (k) {
      try {
        var list = JSON.parse(decodeURIComponent(escape(atob(k.replace(/-/g, '+').replace(/_/g, '/')))));
        if (!Array.isArray(list)) return 0;
        var n = 0;
        list.slice(0, 20).forEach(function (x) {
          var s = ST.test(x.s) ? x.s : '', r = RT.test(x.r) ? x.r : '';
          if (!s && !r) return;
          var d = Devices.adopt(s, r);
          if (x.n && !d.own) { d.name = clip(x.n, 40); d.own = !!x.o; }
          if (x.g && !d.grpOwn && Devices.grpName(x.g)) { d.grp = x.g; d.grpOwn = true; }
          n++;
        });
        return n;
      } catch (e) { return 0; }
    },
    /** Adressen för den valda TV:n, som förut: sidan kan sparas som bokmärke eller på hemskärmen. */
    hashFor: function (d) {
      if (!d) return '';
      var parts = [];
      if (d.s) parts.push(d.s);
      if (d.r) parts.push(d.s ? 'r=' + d.r : d.r);
      return parts.length ? '#' + parts.join('&') : '';
    },
    write: function () {
      var h = Link.hashFor(Devices.cur());
      if (location.hash !== h) try { history.replaceState(null, '', location.pathname + location.search + h); } catch (e) {}
    }
  };

  var start = Link.parse(location.hash);
  if (start.k) Link.unpack(start.k);
  if (start.s || start.r) S.current = Devices.adopt(start.s, start.r).id;
  else if (S.def && Devices.byId(S.def)) S.current = S.def;
  if (!Devices.cur() && S.devices.length) S.current = S.devices[0].id;
  var TABS = ['kontroll', 'sok', 'orti', 'sparat', 'system'];
  var tab0 = {fjarr: 'kontroll', remote: 'kontroll', search: 'sok', ai: 'orti', saved: 'sparat'}[start.tab] || start.tab;
  if (TABS.indexOf(tab0) < 0) tab0 = '';
  if (start.r && !start.s && !tab0) tab0 = 'kontroll';   // gamla fjärrkontrollens QR
  save();

  // MARK: - Diagnostics (felloggen, utan ämnen)

  var Diag = {
    errs: [],
    log: function (text) {
      Diag.errs.unshift(new Date().toLocaleTimeString('sv-SE') + '  ' + clip(text, 200));
      if (Diag.errs.length > 30) Diag.errs.length = 30;
      if (UI.tab === 'system') System.drawDiag();
    }
  };

  // MARK: - Pair (kopplingskoden från TV:ns fönster Mobilen, tv/koppla.js)
  //
  // Koden (8 tecken, t.ex. K7QM-4XPA) gäller bara medan fönstret är öppet på TV:n. Mobilen lyssnar på fmtv-p-<kod>-ph,
  // frågar på fmtv-p-<kod>-tv och får TV:ns båda ämnen tillbaka. Inget sparas hos ntfy.sh (cache=no).

  var CODE_RE = /^[A-HJKMNP-Z2-9]{8}$/;
  var Pair = {
    norm: function (text) { return String(text || '').toUpperCase().replace(/[\s\-–]/g, ''); },
    isCode: function (text) { return CODE_RE.test(Pair.norm(text)); },
    run: function (text, done) {
      var c = Pair.norm(text), sent = false, over = false, es;
      if (!CODE_RE.test(c)) { done('Koden ska vara 8 tecken, som K7QM-4XPA.'); return; }
      function end(err, d) { if (over) return; over = true; clearTimeout(timer); clearInterval(again); try { es.close(); } catch (e) {} done(err, d); }
      var timer = setTimeout(function () { end('TV:n svarade inte. Står koden kvar på TV:n och visar TV:n ett meddelande om ntfy.sh? Då är gratiskvoten slut på TV:ns nät: skanna QR-koden i stället.'); }, 20000), again = null;
      function ask() {
        if (over) return;
        var busy = 0;
        RELAYS.forEach(function (rl) {
          fetch(rl + 'fmtv-p-' + c + '-tv?cache=no', {method: 'POST', body: JSON.stringify({t: 'pair'}), cache: 'no-store', referrerPolicy: 'no-referrer'})
            .then(function (r) { if (r.status === 429 && ++busy === RELAYS.length) end('ntfy.sh tar inte emot fler meddelanden från nätet mobilen är på just nu (gratiskvoten, 250 per dag). Byt mellan wifi och mobildata och försök igen.'); })
            .catch(function () { if (!navigator.onLine) end('Mobilen är offline.'); });
        });
      }
      var ess = [];
      es = {close: function () { ess.forEach(function (x) { try { x.close(); } catch (e) {} }); }};
      RELAYS.forEach(function (rl) {
        var x;
        try { x = new EventSource(rl + 'fmtv-p-' + c + '-ph/sse'); } catch (e) { return; }
        ess.push(x);
        x.onopen = function () {
          if (sent) return;
          sent = true;
          // Frågar igen var fjärde sekund: TV:n svarar bara en gång och byter sedan kod, så extra frågor gör inget.
          ask(); again = setInterval(ask, 4000);
        };
        x.onmessage = function (e) { got(e, rl); };
      });
      if (!ess.length) { end('Kunde inte ansluta.'); return; }
      function got(e, rl) {
        var m, o;
        try { m = JSON.parse(e.data); o = JSON.parse(m.message); } catch (x) { return; }
        if (!m || m.event !== 'message' || !o || o.t !== 'paired') return;
        var st = ST.test(o.s || '') ? o.s : '', rt = RT.test(o.r || '') ? o.r : '';
        if (!st && !rt) { end('TV:ns svar gick inte att läsa.'); return; }
        var d = Devices.adopt(st, rt);
        d.rl = rl;
        if (typeof o.tv === 'string' && o.tv && !d.own) d.name = clip(o.tv, 40);
        end(null, d);
      }
    },
    /** Ett litet formulär för koden (Kontroll utan TV, TV-väljaren, System → Lägg till enhet). */
    form: function (parent, after) {
      var sc = el('button', 'btn pri wide scanbtn', parent);
      sc.type = 'button';
      sc.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><span>Skanna QR-koden på TV:n</span>';
      sc.onclick = function () { Scan.open(after); };
      el('div', 'hint', parent, 'eller skriv kopplingskoden som står under QR-koden:').style.margin = '10px 0 6px';
      var f = el('form', 'field', parent), i = el('input', 'inp', f);
      i.placeholder = 'Kopplingskod, t.ex. K7QM-4XPA'; i.autocomplete = 'off'; i.autocapitalize = 'characters'; i.spellcheck = false; i.maxLength = 80;
      i.setAttribute('enterkeyhint', 'go');
      var b = el('button', 'btn pri', f, 'Koppla');
      var n = el('div', 'note', parent);
      f.onsubmit = function (e) {
        e.preventDefault();
        var v = i.value.trim();
        if (!v) return;
        if (!Pair.isCode(v)) {   // en inklistrad länk eller ett ämne fungerar också
          var x = Link.fromText(v);
          if (x.k) Link.unpack(x.k);
          if (!x.s && !x.r && !x.k) { n.className = 'note bad'; n.textContent = 'Det ser inte ut som en kopplingskod eller länk.'; return; }
          if (x.s || x.r) Pair.done(Devices.adopt(x.s, x.r));
          i.value = ''; n.className = 'note good'; n.textContent = 'Tillagd. Väntar på svar från TV:n…';
          if (after) after();
          return;
        }
        b.disabled = true; n.className = 'note'; n.textContent = 'Kopplar…';
        Pair.run(v, function (err, d) {
          b.disabled = false;
          if (err) { n.className = 'note bad'; n.textContent = err; return; }
          i.value = ''; n.className = 'note good'; n.textContent = 'Kopplad till ' + d.name + '.';
          Pair.done(d);
          if (after) after();
        });
      };
      return f;
    },
    done: function (d) {
      S.current = d.id;
      save(); Conn.open(true); Link.write();
      Search.switched(); Saved.switched(); Orti.switched(); Agent.follow();
      Theme.current = ''; Theme.apply();
      Conn.hello(d);
      Motion.haptic(20);
      UI.toast(d.own || !/^TV( \d+)?$/.test(d.name) ? 'Kopplad till ' + d.name + '.' : 'Kopplad. Ansluter till TV:n…');
      UI.render();
    }
  };


  // MARK: - Scan (QR-koden på TV:n, med mobilens kamera i appen)
  //
  // Kameran öppnas bara när knappen trycks och stängs när koden är läst, vid Avbryt eller när appen går i bakgrunden.
  // Bilden lämnar aldrig mobilen. Läsaren: webbläsarens egen (BarcodeDetector, t.ex. Chrome på Android), annars jsQR
  // (phone/vendor/jsQR.min.js, Apache 2.0), som laddas först här.

  var Scan = {
    box: null, video: null, canvas: null, stream: null, timer: 0, det: null, after: null, lib: null,
    open: function (after) {
      Scan.after = after || null;
      Sheet.close();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        UI.toast('Kameran går inte att öppna här. Skriv kopplingskoden i stället.', true); return;
      }
      Scan.build();
      Scan.msg('Startar kameran…');
      navigator.mediaDevices.getUserMedia({video: {facingMode: {ideal: 'environment'}, width: {ideal: 1280}, height: {ideal: 720}}, audio: false}).then(function (st) {
        if (!Scan.box) { st.getTracks().forEach(function (t) { t.stop(); }); return; }
        Scan.stream = st;
        Scan.video.srcObject = st;
        var pl = Scan.video.play(); if (pl && pl.catch) pl.catch(function () {});
        Scan.msg('Rikta kameran mot QR-koden på TV:n.');
        Scan.reader().then(function () { Scan.loop(); }, function () { Scan.msg('QR-läsaren gick inte att ladda. Skriv kopplingskoden i stället.', true); });
      }, function (e) {
        var n = e && e.name;
        Scan.msg(n === 'NotAllowedError' || n === 'SecurityError'
          ? 'Kameran är inte tillåten. iPhone: tryck på aA i adressfältet → Webbplatsinställningar → Kamera → Tillåt, och försök igen. Eller skriv kopplingskoden.'
          : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'Hittade ingen kamera på mobilen.' : 'Kameran gick inte att starta (' + (n || 'okänt fel') + ').', true);
      });
    },
    build: function () {
      Scan.close(true);
      var b = Scan.box = el('div', 'scan', document.body);
      b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', 'Skanna QR-koden');
      var v = Scan.video = el('video', '', b);
      v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.setAttribute('autoplay', ''); v.muted = true;
      var f = el('div', 'finder', b);
      ['tl', 'tr', 'bl', 'br'].forEach(function (c) { el('i', c, f); });
      el('div', 'line', f);
      var top = el('div', 'stop', b);
      var wm = el('div', 'wm', top); el('span', 'mk', wm, 'O.R.T.I.'); wm.appendChild(document.createTextNode('SKANNA'));
      var bot = el('div', 'sbot', b);
      el('div', 'smsg', bot).id = 'scanMsg';
      var row = el('div', 'btnrow', bot);
      var c = el('button', 'btn', row, 'Avbryt'); c.onclick = function () { Scan.close(); };
      var k = el('button', 'btn', row, 'Skriv kod i stället'); k.onclick = function () { Scan.close(); UI.show(Devices.cur() ? 'system' : 'kontroll'); if (Devices.cur()) System.focus('add'); };
      Scan.canvas = document.createElement('canvas');
      requestAnimationFrame(function () { if (Scan.box) Scan.box.classList.add('on'); });
    },
    msg: function (t, bad) { var m = $('scanMsg'); if (!m) return; m.textContent = t; m.className = 'smsg' + (bad ? ' bad' : ''); },
    /** Webbläsarens egen QR-läsare om den finns, annars jsQR. */
    reader: function () {
      if (Scan.det || window.jsQR) return Promise.resolve();
      var native = window.BarcodeDetector && BarcodeDetector.getSupportedFormats
        ? BarcodeDetector.getSupportedFormats().then(function (f) { if (f.indexOf('qr_code') >= 0) Scan.det = new BarcodeDetector({formats: ['qr_code']}); }, function () {})
        : Promise.resolve();
      return native.then(function () {
        if (Scan.det) return;
        return Scan.lib || (Scan.lib = new Promise(function (ok, no) {
          var sc = document.createElement('script');
          sc.src = 'vendor/jsQR.min.js?v=1.5.0';
          sc.onload = function () { window.jsQR ? ok() : no(); };
          sc.onerror = function () { Scan.lib = null; no(); };
          document.head.appendChild(sc);
        }));
      });
    },
    loop: function () {
      if (!Scan.box) return;
      var v = Scan.video;
      var next = function () { if (Scan.box) Scan.timer = setTimeout(Scan.loop, 160); };
      if (!v || v.readyState < 2 || !v.videoWidth) { next(); return; }
      if (Scan.det) {
        Scan.det.detect(v).then(function (codes) { if (codes && codes[0] && Scan.found(codes[0].rawValue)) return; next(); }, next);
        return;
      }
      var w = v.videoWidth, h = v.videoHeight, k = Math.min(1, 800 / Math.max(w, h));
      var cw = Math.round(w * k), chh = Math.round(h * k), c = Scan.canvas;
      if (c.width !== cw) c.width = cw;
      if (c.height !== chh) c.height = chh;
      var g = c.getContext('2d', {willReadFrequently: true});
      g.drawImage(v, 0, 0, cw, chh);
      var r = null;
      try { r = window.jsQR(g.getImageData(0, 0, cw, chh).data, cw, chh, {inversionAttempts: 'attemptBoth'}); } catch (e) {}
      if (r && r.data && Scan.found(r.data)) return;
      next();
    },
    /** En läst kod: kopplar om det är en Free My TV-kod, annars fortsätter läsningen. */
    found: function (text) {
      var x = Link.fromText(text);
      if (!x.s && !x.r && !x.k) { Scan.msg('Det där är inte QR-koden från Free My TV. Rikta mot koden i fönstret Mobilen.', true); return false; }
      if (x.k) Link.unpack(x.k);
      var d = x.s || x.r ? Devices.adopt(x.s, x.r) : Devices.cur();
      Scan.msg('Läst!');
      Motion.haptic(30);
      var after = Scan.after;
      setTimeout(function () {
        Scan.close();
        if (d) Pair.done(d);
        if (after) after(d);
        var tb = {fjarr: 'kontroll'}[x.tab] || x.tab;
        if (TABS.indexOf(tb) >= 0) UI.show(tb, true);
      }, 250);
      return true;
    },
    close: function (quiet) {
      clearTimeout(Scan.timer);
      if (Scan.stream) Scan.stream.getTracks().forEach(function (t) { t.stop(); });
      Scan.stream = null;
      if (Scan.box) { var b = Scan.box; Scan.box = null; if (quiet) b.remove(); else { b.classList.remove('on'); setTimeout(function () { b.remove(); }, 250); } }
      Scan.video = null;
    }
  };

  // MARK: - Conn

  var Conn = {
    es: null, extra: [], key: '', state: 'idle', retry: 0, parts: {},
    /** Reläet för TV:n d: det den senast svarade på, annars det egna. */
    relayFor: function (d) { return d && d.rl && RELAYS.indexOf(d.rl) >= 0 ? d.rl : RELAY; },
    /** Anslutningens läge för det relä TV:n d går via (reserven har inget eget läge: öppen eller återansluter). */
    stateFor: function (d) {
      var rl = Conn.relayFor(d), i = RELAYS.indexOf(rl);
      if (i <= 0) return Conn.state;
      var x = Conn.extra[i - 1];
      return x && x.readyState === 1 ? 'open' : x ? 'reconnecting' : Conn.state;
    },
    topics: function () {
      var t = [];
      S.devices.forEach(function (d) { if (d.s) t.push(d.s + '-ph'); if (d.r) t.push(d.r + '-ph'); });
      return t;
    },
    /**
     * En lyssnare per relä, uppdelad i flera EventSource med högst 8 ämnen var: reläet tar högst 8 ämnen per
     * anslutning (topicsOf i proxy/relay/worker.js), och med fem TV:ar är det tio. Förut gick hela anslutningen till
     * den egna servern fel då, och svaren från TV:n (som går via den egna servern) kom aldrig fram: "Svarar inte".
     * readyState: 1 när alla delar är öppna, 2 när någon stängts för gott, annars 0.
     */
    group: function (rl, t, onopen, onmsg, onclosed) {
      var list = [], g = {list: list, close: function () { list.forEach(function (x) { try { x.close(); } catch (e) {} }); }};
      Object.defineProperty(g, 'readyState', {get: function () {
        var st = 1;
        for (var i = 0; i < list.length; i++) { if (list[i].readyState === 2) return 2; if (list[i].readyState !== 1) st = 0; }
        return list.length ? st : 2;
      }});
      for (var i = 0; i < t.length; i += 8) {
        var x = new EventSource(rl + t.slice(i, i + 8).join(',') + '/sse');
        list.push(x);
        x.onopen = function () { if (g.readyState === 1) onopen(); };
        x.onmessage = function (e) { onmsg(e.data); };
        x.onerror = function () { onclosed(g, this); };
      }
      return g;
    },
    open: function (force) {
      var t = Conn.topics(), key = t.join(',');
      if (!t.length) { Conn.close(); Conn.state = 'idle'; return; }
      if (!force && Conn.es && key === Conn.key && Conn.es.readyState !== 2) return;
      Conn.close();
      Conn.key = key;
      Conn.state = 'connecting';
      var es;
      try {
        es = Conn.group(RELAY, t, function () {
          var was = Conn.state;
          Conn.state = 'open'; Conn.retry = 0;
          UI.render();
          if (was !== 'open') Conn.helloCurrent();
        }, function (data) { Conn.receive(data, RELAY); }, function (g) {
          if (Conn.es !== g) return;
          Conn.state = navigator.onLine ? 'reconnecting' : 'offline';
          UI.render();
          if (g.readyState === 2) {   // stängd för gott: en ny efter en stund
            Conn.retry = Math.min(Conn.retry + 1, 6);
            Diag.log('Anslutningen till reläet stängdes, försöker igen.');
            setTimeout(function () { if (Conn.es === g) Conn.open(true); }, 1000 * Math.pow(2, Conn.retry));
          }
        });
      } catch (e) { Conn.state = 'error'; Diag.log('EventSource: ' + e.message); return; }
      Conn.es = es;
      // Reserven (ntfy.sh): för TV:ar som inte når den egna servern. Öppnar igen av sig själv; inget eget läge.
      RELAYS.slice(1).forEach(function (rl) {
        var x;
        try {
          x = Conn.group(rl, t, function () { UI.render(); Conn.helloVia(rl); }, function (data) { Conn.receive(data, rl); }, function (g) {
            if (g.readyState !== 2 || Conn.extra.indexOf(g) < 0) return;
            setTimeout(function () { if (Conn.extra.indexOf(g) >= 0 && Conn.key) Conn.open(true); }, 30000);
          });
        } catch (e) { Diag.log('EventSource ' + relayName(rl) + ': ' + e.message); Conn.extra.push(null); return; }
        Conn.extra.push(x);
      });
    },
    close: function () {
      if (Conn.es) { try { Conn.es.close(); } catch (e) {} }
      Conn.extra.forEach(function (x) { try { if (x) x.close(); } catch (e) {} });
      Conn.es = null; Conn.extra = []; Conn.key = '';
    },
    join: function (o) {
      if (!o.id || !(o.n > 0) || o.n > 20 || !(o.i >= 0 && o.i < o.n)) return null;
      var p = Conn.parts[o.id] || (Conn.parts[o.id] = {at: now(), d: []});
      p.d[o.i] = String(o.d || '');
      for (var i = 0; i < o.n; i++) if (p.d[i] === undefined) return null;
      delete Conn.parts[o.id];
      try { return JSON.parse(p.d.join('')); } catch (e) { return null; }
    },
    receive: function (data, rl) {
      var m, o;
      try { m = JSON.parse(data); } catch (e) { return; }
      if (!m || m.event !== 'message' || typeof m.message !== 'string' || m.message.length > 8000) return;
      try { o = JSON.parse(m.message); } catch (e) { return; }
      if (o && o.t === 'part') o = Conn.join(o);
      if (!o || typeof o.t !== 'string') return;
      var topic = String(m.topic || '').replace(/-ph$/, ''), d = Devices.byTopic(topic);
      if (!d) return;   // bara TV:ar som är parkopplade här
      var ch = d.s === topic ? 's' : 'r', lv = Devices.live(d);
      if (rl && d.rl !== rl) { d.rl = rl; save(); }
      lv.rep[ch] = now();
      d.last[ch] = now();
      Router.handle(d, ch, o);
      UI.render();
    },
    /** Till TV:n d på kanalen ch. nocache: ntfy sparar inte meddelandet (nycklar, länkar). */
    send: function (d, ch, o, opt) {
      opt = opt || {};
      var topic = d && d[ch];
      if (!topic) return Promise.reject(new Error('ingen kanal'));
      var url = (opt.relay || Conn.relayFor(d)) + topic + '-tv' + (opt.nocache ? '?cache=no' : ''), body = JSON.stringify(o);
      function post(b) { return fetch(url, {method: 'POST', body: b, cache: 'no-store', referrerPolicy: 'no-referrer'}).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r; }); }
      var done;
      if (body.length <= 3800) done = post(body);
      else {
        var id = rid(8), n = Math.ceil(body.length / 3000), chain = Promise.resolve();
        for (var i = 0; i < n; i++) (function (i) { chain = chain.then(function () { return post(JSON.stringify({t: 'part', id: id, i: i, n: n, d: body.slice(i * 3000, (i + 1) * 3000)})); }); })(i);
        done = chain;
      }
      return done.then(function (r) { d.sentAt = now(); return r; }, function (e) {
        if (opt.quiet) throw e;   // hello på ett av flera reläer: ett annat kan gå fram
        Diag.log('Skicka till ' + d.name + ' (' + (ch === 's' ? 'sök' : 'fjärr') + '): ' + e.message);
        if (d === Devices.cur()) UI.toast(navigator.onLine ? 'Kunde inte nå ' + d.name + '.' : 'Mobilen är offline.', true);
        throw e;
      });
    },
    hello: function (d) {
      if (!d) return;
      var lv = Devices.live(d);
      ['s', 'r'].forEach(function (ch) {
        if (!d[ch]) return;
        lv.hel[ch] = now();
        // På alla reläer: TV:n svarar på det den når, och d.rl följer svaret (Conn.receive).
        RELAYS.forEach(function (rl) { Conn.send(d, ch, {t: 'hello'}, {nocache: true, relay: rl, quiet: true}).catch(function () {}); });
      });
      setTimeout(UI.render, 9200);
      UI.render();
    },
    helloCurrent: function () { Conn.hello(Devices.cur()); },
    /** Reserven öppnade: fråga TV:ar som inte svarat än (bara den kanalen, så ntfy.sh får få meddelanden). */
    helloVia: function (rl) {
      S.devices.forEach(function (d) {
        if (Conn.devState(d) === 'connected') return;
        ['s', 'r'].forEach(function (ch) { if (d[ch]) Conn.send(d, ch, {t: 'hello'}, {nocache: true, relay: rl, quiet: true}).catch(function () {}); });
      });
    },
    /** Kanalens läge: ok (svarade på senaste hello), wait (väntar), fail (inget svar), none (finns inte). */
    chState: function (d, ch) {
      if (!d || !d[ch]) return 'none';
      var lv = Devices.live(d);
      if (lv.rep[ch] && lv.rep[ch] >= lv.hel[ch] - 200) return 'ok';
      if (!lv.hel[ch]) return 'wait';
      return now() - lv.hel[ch] < 9000 ? 'wait' : 'fail';
    },
    /** Det som visas för TV:n: connected bara när den faktiskt har svarat. */
    devState: function (d) {
      if (!d) return 'offline';
      if (!navigator.onLine) return 'offline';
      var a = Conn.chState(d, 's'), b = Conn.chState(d, 'r'), st = Conn.stateFor(d);
      if (a === 'ok' || b === 'ok') return st === 'reconnecting' ? 'reconnecting' : 'connected';
      if (st === 'reconnecting') return 'reconnecting';
      if (a === 'wait' || b === 'wait' || st === 'connecting') return 'connecting';
      return 'error';
    }
  };
  var STATE_TEXT = {connected: 'Ansluten', connecting: 'Ansluter…', offline: 'Offline', reconnecting: 'Återansluter…', error: 'Anslutningsfel'};

  // MARK: - Router: det TV:arna svarar

  var Router = {
    handle: function (d, ch, o) {
      var lv = Devices.live(d);
      // Namnet från sök-kanalen gäller (koppla.js och search.js kan kalla samma TV olika saker)
      if (o.tv && typeof o.tv === 'string' && !d.own && (ch === 's' || !d.s) && d.name !== clip(o.tv, 40)) d.name = clip(o.tv, 40);
      if (typeof o.platform === 'string') d.platform = clip(o.platform, 20);
      if (o.status && typeof o.status === 'object') Router.status(d, o.status);
      // Högtidslistans version på TV:n (status hemma och på jobbet, hälsningen hos kompisen): Fest skickar en nyare
      var fr = o.status && typeof o.status.fr === 'number' ? o.status.fr : typeof o.fr === 'number' && o.t !== 'festok' ? o.fr : null;
      if (ch === 's' && fr !== null && fr >= 0) Fest.seen(d, fr);
      // Sök-kanalen
      if (ch === 's') {
        if (typeof o.claude === 'boolean') d.caps.claude = o.claude;
        if (typeof o.plex === 'boolean') d.caps.plex = o.plex;
        if (RT.test(o.rt || '')) Router.link(d, '', o.rt);
        if (o.t === 'fest' || o.t === 'festok') { Fest.fromTv(d, o); return; }
        if (o.t === 'prefs') { System.gotSnap(d, o.s); return; }
        if (o.t === 'tvprefs') { System.gotTvPrefs(d, o); return; }
        if (o.t === 'state') { save(); return; }
        if (o.saved) { System.savedOn(o.say); }
        if (o.t === 'note' || o.t === 'busy' || o.t === 'res') Search.fromTv(d, o);
      } else {
        // Fjärrkanalen
        if (o.t === 'hi') {
          if (typeof o.tmdb === 'boolean') d.caps.tmdb = o.tmdb;
          d.caps.hass = typeof o.hass === 'string' ? o.hass : undefined;   // Home Assistant (bara TV:ar med tv/hass.js)
          d.caps.orti = !!o.orti;
          d.caps.oq = !!o.oq;
          d.caps.om = o.om === 1;   // TV:n visar mobilens mikrofon i kärnan (kontor/orti.js micEvent)
          d.caps.office = o.office === 1;   // O.R.T.I. Office (jobbets TV, kontor/office.js)
          d.caps.fish = o.fish === 1 ? true : o.fish === 0 ? false : undefined;   // Fish Audio-rösten (bara jobbets TV har fish.js)
          lv.keys = Array.isArray(o.keys) ? o.keys.filter(function (k) { return typeof k === 'string'; }).slice(0, 30) : null;
          d.caps.keys = lv.keys;
          if (ST.test(o.st || '')) Router.link(d, o.st, '');
        }
        if (o.t === 'note') Remote.note(d, o);
        if (o.t === 'orti') Orti.answer(d, o);
        if (o.t === 'ostate') { lv.ostate = clip(o.s, 12); Orti.tvState(d); }
        if (o.t === 'office' || o.t === 'otasks' || o.t === 'hulh' || o.t === 'huli' || o.t === 'hulr') OfficeHook.fromTv(d, o);
      }
      if (!d.grpOwn) { var g = (lv.status && Devices.grpName(lv.status.grp)) ? lv.status.grp : Devices.guessGrp(d); if (g) d.grp = g; }
      save();
    },
    /** TV:n berättar sin andra kanal (ny TV-kod): samma TV, även om den kopplades med två QR-koder förut. */
    link: function (d, s, r) {
      var other = Devices.byTopic(s || r);
      if (other && other !== d) { Devices.merge(d, other); UI.toast('Sök och fjärrkontroll för ' + d.name + ' är nu samma TV.'); }
      else if (s && !d.s) d.s = s;
      else if (r && !d.r) d.r = r;
      else return;
      save();
      Conn.open();
      setTimeout(function () { Conn.hello(d); }, 400);
    },
    status: function (d, st) {
      var lv = Devices.live(d), x = {};
      ['grp', 'look', 'fest', 'view', 'orti', 'title', 'saver'].forEach(function (k) { if (typeof st[k] === 'string') x[k] = clip(st[k], 60); });
      x.night = st.night === true;
      ['fa', 'fb'].forEach(function (k) { if (/^\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*$/.test(st[k] || '')) x[k] = st[k].replace(/\s/g, ''); });
      lv.status = x;
      if (x.orti) { lv.ostate = x.orti; }
      d.lastStatus = x;
      if (d === Devices.cur()) { Theme.apply(); Remote.dynamic(); Orti.tvState(d); }
    }
  };

  // MARK: - Theme

  var THEMES = {
    standard: {name: 'O.R.T.I. Standard', acc: '172,208,225', acc2: '236,246,251'},
    v4: {name: 'Kontrollrum v4', acc: '172,208,225', acc2: '236,246,251'},
    v5: {name: 'Kontrollrum v5', acc: '172,208,225', acc2: '236,246,251'},
    barca: {name: 'O.R.T.I. Barça', acc: '220,30,80', acc2: '255,236,170'},
    night: {name: 'Nattläge', acc: '119,164,189', acc2: '211,234,245'},
    alarm: {name: 'Driftstörning', acc: '255,112,104', acc2: '255,236,234'}
  };
  // Dagens färger på TV:n (festive.js) har egna namn; de som inte finns här tas från TV:ns --fa/--fb direkt.
  var FEST_NAMES = {barca: 'Barça', valencia: 'Valencia', christmas: 'Jul', newyear: 'Nyår', lucia: 'Lucia', advent: 'Advent', candles: 'Ljus',
    hearts: 'Alla hjärtans dag', midsummer: 'Midsommar', easter: 'Påsk', valborg: 'Valborg', flags: 'Flaggdag', spain: 'Spanien', colombia: 'Colombia',
    halloween: 'Halloween', 'birthday-g': 'Födelsedag', 'birthday-b': 'Födelsedag', gold: 'Högtid'};
  var Theme = {
    current: 'standard', from: '',
    /** Vad mobilen ska se ut som just nu: TV:ns tema om det följs, annars det valda. */
    pick: function () {
      var d = Devices.cur(), st = d && (Devices.live(d).status || d.lastStatus);
      // Driftstörning på TV:n (jobbets TV, holo4.js h4-alarm): rött tills den är åtgärdad, också med eget tema.
      if (st && st.alarm) return {key: 'alarm', t: THEMES.alarm, from: 'driftstörning på TV:n'};
      if (P.themeSync && st) {
        if (st.night) return {key: 'night', t: THEMES.night, from: 'TV:ns nattläge'};
        if (st.bm) return {key: 'barca', t: THEMES.barca, from: 'TV:ns Barça-läge'};   // när TV:n berättar om Barça-läget (st.bm)
        if (st.fest && st.fa) return {key: 'fest-' + st.fest, t: {name: FEST_NAMES[st.fest] || st.fest, acc: st.fa, acc2: '236,246,251'}, from: 'TV:ns tema'};
        if (st.look === 'v5' || st.look === 'v4') return {key: st.look, t: THEMES[st.look], from: 'TV:ns utseende'};
        return {key: 'standard', t: THEMES.standard, from: 'TV:ns standard'};
      }
      var k = THEMES[P.theme] ? P.theme : 'standard';
      return {key: k, t: THEMES[k], from: P.themeSync ? 'väntar på TV:n' : 'eget val'};
    },
    apply: function () {
      var p = Theme.pick(), r = document.documentElement.style;
      if (p.key === Theme.current && Theme.from === p.from) return;
      Theme.current = p.key; Theme.from = p.from;
      r.setProperty('--acc', p.t.acc);
      r.setProperty('--acc2', p.t.acc2);
      document.body.setAttribute('data-theme', p.key);
      if (UI.tab === 'system') System.drawLook();
    },
    name: function () { return Theme.pick().t.name; }
  };

  // MARK: - Motion (reducerad rörelse, bakgrunden)

  var Motion = {
    mq: window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null,
    calm: function () { return P.calm === 'on' || (P.calm === 'system' && Motion.mq && Motion.mq.matches) || !P.anim; },
    apply: function () {
      document.body.classList.toggle('calm', Motion.calm());
      document.body.classList.toggle('no-glow', !P.glow);
    },
    haptic: function (ms) { if (P.haptics && navigator.vibrate) try { navigator.vibrate(ms || 8); } catch (e) {} }
  };
  if (Motion.mq && Motion.mq.addEventListener) Motion.mq.addEventListener('change', function () { Motion.apply(); Orti.kick(); });

  // MARK: - O.R.T.I. Office Control (bara jobbets TV)

  /**
   * Office Control (phone/office.js) laddas först när den valda TV:n är i gruppen KONTOR och säger att den har
   * O.R.T.I. Office (hi: office 1). TV:arna hemma och kompisens projektor kör alltså ingen ny kod.
   */
  var OfficeHook = {
    loading: false, pending: [],
    want: function (d) { d = d || Devices.cur(); return !!(d && d.caps.office && d.grp === 'kontor'); },
    ensure: function () {
      if (window.OfficeControl || OfficeHook.loading || !OfficeHook.want()) return;
      OfficeHook.loading = true;
      var l = document.createElement('link');
      l.rel = 'stylesheet'; l.href = 'office.css?v=' + VERSION;
      document.head.appendChild(l);
      var sc = document.createElement('script');
      sc.src = 'office.js?v=' + VERSION;
      sc.onload = function () {
        if (!window.OfficeControl) return;
        OfficeControl.init(window.ORTIConnect);
        var p = OfficeHook.pending; OfficeHook.pending = [];
        p.forEach(function (x) { OfficeControl.fromTv(x[0], x[1]); });
        OfficeHook.sync();
      };
      sc.onerror = function () { OfficeHook.loading = false; Diag.log('Office Control gick inte att ladda.'); };
      document.body.appendChild(sc);
    },
    fromTv: function (d, o) {
      if (window.OfficeControl) OfficeControl.fromTv(d, o);
      else if (OfficeHook.want(d)) { if (OfficeHook.pending.length < 12) OfficeHook.pending.push([d, o]); OfficeHook.ensure(); }
    },
    /** Visar eller döljer sektionen efter vald TV och flik. */
    sync: function () {
      var box = $('officeCtl');
      if (!box) return;
      var on = UI.tab === 'orti' && OfficeHook.want();
      box.hidden = !on;
      if (on) { OfficeHook.ensure(); if (window.OfficeControl) OfficeControl.show(Devices.cur()); }
      else if (window.OfficeControl) OfficeControl.hide();
    }
  };

  // MARK: - UI

  var UI = {
    tab: 'kontroll',
    show: function (name, quiet) {
      if (TABS.indexOf(name) < 0) name = 'kontroll';
      UI.tab = name;
      P.tab = name; save();
      Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) { t.classList.toggle('on', t.getAttribute('data-tab') === name); });
      Array.prototype.forEach.call(document.querySelectorAll('#nav button'), function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === name); });
      if (!quiet) Motion.haptic(6);
      if (name === 'system') System.draw();
      if (name === 'sparat') Saved.enter();
      if (name === 'orti') Orti.enter(); else Orti.leave();
      UI.render();
    },
    render: function () {
      var d = Devices.cur(), st = Conn.devState(d);
      $('tvdot').className = 'dot ' + (d ? st : 'offline');
      $('tvname').textContent = d ? d.name : 'Ingen TV vald';
      var sub = d ? STATE_TEXT[st] : 'Parkoppla en TV för att börja';
      if (d && st === 'error') sub = d.name + ' svarar inte. Är Free My TV öppen?';
      if (d && st === 'connected') {
        var lv = Devices.live(d), x = lv.status || {}, bits = [];
        if (x.view) bits.push(VIEW_TEXT[x.view] || x.view);
        if (lv.ostate && d.caps.orti) bits.push('O.R.T.I. ' + (ORTI_TEXT[lv.ostate] || lv.ostate).toLowerCase());
        if (bits.length) sub += ' · ' + bits.join(' · ');
      }
      $('tvstate').textContent = sub;
      var g = d && Devices.grpName(d.grp);
      $('tvgrp').hidden = !g; $('tvgrp').textContent = g || '';
      $('offline').hidden = navigator.onLine;
      Remote.render(); Search.render(); Orti.render(); Saved.render(); UI.live(); OfficeHook.sync();
      if (UI.tab === 'system') System.drawDevices();
    },
    /** Livestatusen: bara det TV:n faktiskt rapporterar. */
    live: function () {
      var box = $('live'), d = Devices.cur(), x = d && Devices.live(d).status;
      box.innerHTML = '';
      if (!d || !x || Conn.devState(d) !== 'connected') { box.hidden = true; return; }
      var items = [];
      if (x.view) items.push(['Visar', VIEW_TEXT[x.view] || x.view]);
      if (x.title) items.push(['Innehåll', x.title]);
      if (x.saver) items.push(['Skärmsläckare', SAVER_TEXT[x.saver] || x.saver]);
      if (x.look) items.push(['Utseende', LOOK_TEXT[x.look] || x.look]);
      if (x.fest) items.push(['Tema', FEST_NAMES[x.fest] || x.fest]);
      if (x.night) items.push(['Läge', 'Natt']);
      var o = Devices.live(d).ostate;
      if (o && d.caps.orti) items.push(['O.R.T.I.', ORTI_TEXT[o] || o]);
      if (!items.length) { box.hidden = true; return; }
      box.hidden = false;
      el('div', 'lbl', box, 'LIVE FRÅN ' + d.name.toUpperCase());
      items.forEach(function (it) { var s = el('span', '', box, it[0] + ' '); el('b', '', s, it[1]); });
    },
    toastTimer: 0,
    toast: function (text, bad) {
      var t = $('toast');
      t.textContent = text; t.className = 'on' + (bad ? ' bad' : '');
      clearTimeout(UI.toastTimer);
      UI.toastTimer = setTimeout(function () { t.className = ''; }, 2600);
    },
    use: function (d) {
      if (!d || d === Devices.cur()) { Sheet.close(); return; }
      Remote.stopRepeat();
      S.current = d.id;
      save();
      Link.write();
      Theme.apply();
      Search.switched(); Saved.switched(); Orti.switched(); Agent.follow();
      Conn.open();
      Conn.hello(d);
      Sheet.close();
      Motion.haptic(12);
      UI.toast('Styr ' + d.name);
      UI.render();
    }
  };
  var VIEW_TEXT = {home: 'Hemskärmen', search: 'Sök', play: 'Uppspelning', saver: 'Skärmsläckare', game: 'Spel', app: 'En app'};
  var SAVER_TEXT = {photos: 'Bilder', clock: 'Klocka', orti: 'O.R.T.I.', neural: 'O.R.T.I. – Neural', barca: 'O.R.T.I. – Barça', hud: 'Kontrollrum',
    atom: 'O.R.T.I. – Kärnan', info: 'Infotavlan', hem: 'O.R.T.I. – Command Center', barnen: 'Barnen', levande: 'Levande kärna', horisont: 'Lugn horisont', matchkvall: 'Matchkväll', instrument: 'Instrument'};
  var LOOK_TEXT = {v5: 'Kontrollrum v5', v4: 'Kontrollrum v4', v3: 'Kontrollrum v3', standard: 'Standard'};
  var ORTI_TEXT = {redo: 'Redo', lyssnar: 'Lyssnar', tanker: 'Tänker', genererar: 'Genererar röst', talar: 'Talar', fel: 'Fel'};

  // MARK: - Sheet (TV-väljaren)

  var Sheet = {
    open: function () {
      var b = $('sheetBody');
      b.innerHTML = '';
      if (!S.devices.length) {
        el('h2', '', b, 'INGA TV:AR ÄN');
        el('p', 'hint', b, 'Tryck på Mobilen på TV:n (eller Sök → Koppla mobilen) och skanna QR-koden med kameran, eller skriv kopplingskoden:');
        Pair.form(b, Sheet.close);
      }
      var groups = GROUPS.map(function (g) { return {k: g[0], n: g[1], list: []}; }).concat([{k: '', n: 'UTAN GRUPP', list: []}]);
      S.devices.forEach(function (d) { for (var i = 0; i < groups.length; i++) if (groups[i].k === (Devices.grpName(d.grp) ? d.grp : '')) { groups[i].list.push(d); return; } });
      groups.forEach(function (g) {
        if (!g.list.length) return;
        g.list.sort(function (a, b) { return (b.fav ? 1 : 0) - (a.fav ? 1 : 0); });
        el('h2', '', b, g.n);
        g.list.forEach(function (d) {
          var p = el('button', 'pick' + (d === Devices.cur() ? ' on' : ''), b), st = Conn.devState(d);
          el('span', 'dot ' + st, p);
          var m = el('span', 'meta', p);
          el('div', 'nm', m, d.name);
          var bits = [STATE_TEXT[st]];
          bits.push(d.s && d.r ? 'Sök + fjärr' : d.s ? 'Sök' : 'Fjärr');
          if (S.def === d.id) bits.push('standard');
          el('div', 's', m, bits.join(' · '));
          if (d.fav) el('span', 'fav', p, '★');
          p.onclick = function () { UI.use(d); };
        });
      });
      var row = el('div', 'btnrow', b); row.style.marginTop = '14px';
      var add = el('button', 'btn', row, 'Koppla en TV till'); add.onclick = function () { Sheet.close(); UI.show('system'); System.focus('add'); };
      var man = el('button', 'btn', row, 'Hantera enheter'); man.onclick = function () { Sheet.close(); UI.show('system'); System.focus('devices'); };
      $('scrim').className = 'scrim on'; $('sheet').className = 'sheet on';
      S.devices.forEach(function (d) { if (Conn.devState(d) !== 'connected') Conn.hello(d); });
    },
    close: function () { $('scrim').className = 'scrim'; $('sheet').className = 'sheet'; }
  };

  // MARK: - Remote (Kontroll)

  var Remote = {
    timer: 0,
    canRemote: function (d) { return !!(d && d.r); },
    has: function (d, k) {
      if (BASE_KEYS.indexOf(k) >= 0) return true;
      var keys = d && (Devices.live(d).keys || d.caps.keys);
      return !!(keys && keys.indexOf(k) >= 0);
    },
    key: function (k) {
      var d = Devices.cur();
      if (!Remote.canRemote(d) || !Remote.has(d, k)) return;
      Conn.send(d, 'r', {t: 'key', k: k}).catch(function () {});
      Motion.haptic(k === 'ok' ? 14 : 8);
      Remote.flash(k);
    },
    flash: function (k) {
      var arc = $('arc-' + k), btn = document.querySelector('.pad [data-k="' + k + '"]');
      [arc, btn].forEach(function (n) { if (!n) return; n.classList.add('on'); clearTimeout(n._t); n._t = setTimeout(function () { n.classList.remove('on'); }, 160); });
    },
    stopRepeat: function () { clearTimeout(Remote.timer); clearInterval(Remote.timer); Remote.timer = 0; },
    bind: function () {
      // Riktningarnas ringmarkeringar
      var g = $('ticks'), NS = 'http://www.w3.org/2000/svg';
      for (var i = 0; i < 60; i++) {
        var a = i / 60 * Math.PI * 2, long = i % 5 === 0, r1 = 143, r2 = long ? 133 : 138;
        var l = document.createElementNS(NS, 'line');
        l.setAttribute('x1', 150 + Math.cos(a) * r1); l.setAttribute('y1', 150 + Math.sin(a) * r1);
        l.setAttribute('x2', 150 + Math.cos(a) * r2); l.setAttribute('y2', 150 + Math.sin(a) * r2);
        l.setAttribute('class', 'tick'); l.setAttribute('stroke-width', long ? 1.4 : 0.7);
        g.appendChild(l);
      }
      Array.prototype.forEach.call(document.querySelectorAll('#pad [data-k], #keys [data-k]'), function (b) {
        var k = b.getAttribute('data-k'), dir = /^(up|down|left|right)$/.test(k);
        b.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          Remote.stopRepeat();
          Remote.key(k);
          if (dir) Remote.timer = setTimeout(function () { Remote.timer = setInterval(function () { Remote.key(k); }, 200); }, 450);
        });
        ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { b.addEventListener(ev, Remote.stopRepeat); });
        b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      });
      $('ctlMode').onclick = function (e) {
        var m = e.target.getAttribute && e.target.getAttribute('data-m');
        if (!m) return;
        P.ctlMode = m; save(); Remote.render();
      };
      Remote.touchpad();
      $('kbdBtn').onclick = function () { var k = $('kbd'); k.hidden = !k.hidden; if (!k.hidden) $('text').focus(); };
      $('textForm').onsubmit = function (e) {
        e.preventDefault();
        var d = Devices.cur(), v = $('text').value;
        if (!Remote.canRemote(d) || !v) return;
        $('textNote').className = 'note'; $('textNote').textContent = 'Skickar till ' + d.name + '…';
        Conn.send(d, 'r', {t: 'text', v: clip(v, 500)}, {nocache: true}).catch(function () {});
      };
      $('textClear').onclick = function () {
        var d = Devices.cur();
        if (!Remote.canRemote(d)) return;
        $('text').value = '';
        Conn.send(d, 'r', {t: 'text', v: ''}, {nocache: true}).catch(function () {});
      };
      $('textSearch').onclick = function () {
        var v = $('text').value.trim();
        if (!v) return;
        UI.show('sok'); $('q').value = v; Search.ask(v);
      };
    },
    touchpad: function () {
      var pad = $('touch'), x0 = 0, y0 = 0, t0 = 0, moved = false, id = null, STEP = 46;
      function mark(x, y, text) {
        var r = pad.getBoundingClientRect();
        if (text) { var tr = el('div', 'trail', pad, text); tr.style.left = (x - r.left - 20) + 'px'; tr.style.top = (y - r.top - 30) + 'px'; setTimeout(function () { tr.remove(); }, 700); }
        else { var rp = el('div', 'ripple', pad); rp.style.left = (x - r.left) + 'px'; rp.style.top = (y - r.top) + 'px'; setTimeout(function () { rp.remove(); }, 520); }
      }
      pad.addEventListener('pointerdown', function (e) { e.preventDefault(); id = e.pointerId; x0 = e.clientX; y0 = e.clientY; t0 = now(); moved = false; try { pad.setPointerCapture(id); } catch (x) {} });
      pad.addEventListener('pointermove', function (e) {
        if (e.pointerId !== id) return;
        var dx = e.clientX - x0, dy = e.clientY - y0;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < STEP) return;
        var k = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
        moved = true; x0 = e.clientX; y0 = e.clientY;
        Remote.key(k);
        mark(e.clientX, e.clientY, {up: '▲', down: '▼', left: '◀', right: '▶'}[k]);
      });
      pad.addEventListener('pointerup', function (e) {
        if (e.pointerId !== id) return;
        id = null;
        if (!moved && now() - t0 < 350) { Remote.key('ok'); mark(e.clientX, e.clientY); }
      });
      pad.addEventListener('pointercancel', function () { id = null; });
    },
    note: function (d, o) {
      if (d !== Devices.cur()) return;
      var say = clip(o.say, 200), bad = !!o.bad;
      if (o.azure) { System.note('azureNote', say, bad); return; }
      if (o.hass) { System.note('hassNote', say, bad); if (!bad) d.caps.hass = 'connecting'; return; }
      if (o.fish) { System.note('fishNote', say, bad); if (o.ok && !bad && /inställt|sparat/.test(say)) d.caps.fish = true; return; }
      if (o.tmdb || /TMDB|nyckel/i.test(say)) { System.note('tmdbNote', say, bad); if (o.tmdb) d.caps.tmdb = true; return; }
      var n = $('textNote'); n.className = 'note' + (bad ? ' bad' : ' good'); n.textContent = say;
    },
    /** Knapparna efter det TV:n visar (när den rapporterar sin vy). */
    dynamic: function () {
      var d = Devices.cur(), x = d && Devices.live(d).status;
      var view = x && x.view;
      $('kbdBtn').classList.toggle('hl', view === 'search');
      Array.prototype.forEach.call(document.querySelectorAll('#keys [data-cap]'), function (b) {
        b.classList.toggle('hl', view === 'play' && /play|pause/.test(b.getAttribute('data-cap')));
      });
    },
    render: function () {
      var d = Devices.cur(), ok = Remote.canRemote(d);
      $('ctlMissing').hidden = ok || !d;
      $('ctl').style.opacity = ok ? '' : '0.4';
      $('ctl').style.pointerEvents = ok ? '' : 'none';
      var pf = $('ctlPair');
      if (!d) {
        $('ctlMissing').hidden = false;
        $('ctlMissing').querySelector('h3').textContent = 'Koppla en TV';
        $('ctlMissingText').textContent = 'Tryck på Mobilen på TV:n (eller Sök → Koppla mobilen) så visas en QR-kod. Skanna den här:';
        if (!pf.firstChild) Pair.form(pf);
      } else if (pf.firstChild && !pf.contains(document.activeElement)) pf.innerHTML = '';
      else if (!ok) {
        $('ctlMissing').querySelector('h3').textContent = 'Fjärrkontrollen är inte kopplad';
        $('ctlMissingText').textContent = d.name + ' är kopplad för sök men inte för fjärrkontroll. På jobbets TV och kompisens projektor: tryck på '
          + 'knappen Mobilen och skanna koden; den läggs till på samma TV. När TV-uppdateringen till O.R.T.I. Connect är ute räcker en QR-kod.';
      }
      var touch = P.ctlMode === 'touch';
      $('padwrap').hidden = touch; $('touch').hidden = !touch;
      Array.prototype.forEach.call($('ctlMode').children, function (b) { b.classList.toggle('on', b.getAttribute('data-m') === P.ctlMode); });
      Array.prototype.forEach.call(document.querySelectorAll('#keys [data-cap]'), function (b) { b.hidden = !Remote.has(d, b.getAttribute('data-cap')); });
      Remote.dynamic();
    }
  };

  // MARK: - Speech (mobilens taligenkänning, inga inspelningar sparas)

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  function listen(lang, h) {
    var rec = new SR(), fin = '', done = false;
    rec.lang = lang; rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
    rec.onstart = function () { if (h.start) h.start(); };
    rec.onresult = function (e) {
      var interim = '';
      fin = '';
      for (var i = 0; i < e.results.length; i++) { if (e.results[i].isFinal) fin += e.results[i][0].transcript; else interim += e.results[i][0].transcript; }
      if (h.interim) h.interim(fin + interim);
    };
    rec.onerror = function (e) { if (h.error) h.error(e.error); };
    rec.onend = function () { if (done) return; done = true; if (h.end) h.end(fin.trim()); };
    try { rec.start(); } catch (e) { done = true; if (h.error) h.error('start'); if (h.end) h.end(''); }
    return rec;
  }

  // MARK: - Search (Sök)

  var Search = {
    results: [], kind: '', q: '', say: '', filter: 'all', pending: '', rec: null, heard: '', openAfter: null,
    canSearch: function (d) { return !!(d && d.s); },
    bind: function () {
      $('ask').onsubmit = function (e) { e.preventDefault(); Search.ask($('q').value); $('q').blur(); };
      Array.prototype.forEach.call($('langs').children, function (b) {
        b.onclick = function () { P.searchLang = b.getAttribute('data-l'); save(); Search.render(); };
      });
      $('sokFilter').onclick = function (e) { var f = e.target.getAttribute && e.target.getAttribute('data-f'); if (f) { Search.filter = f; Search.draw(); } };
      if (!SR) { $('sokMic').onclick = function () { $('q').focus(); }; $('sokHeard').textContent = 'Använd mikrofonen på tangentbordet för att prata.'; }
      else $('sokMic').onclick = function () {
        if (Search.rec) { Search.rec.stop(); return; }
        $('sokMic').classList.add('on'); $('sokHeard').textContent = 'Lyssnar…';
        Search.rec = listen(P.searchLang, {
          interim: function (t) { $('sokHeard').textContent = t ? '"' + t + '"' : 'Lyssnar…'; },
          error: function (er) { $('sokHeard').textContent = er === 'not-allowed' ? 'Mikrofonen är inte tillåten för sidan.' : 'Hörde inget, försök igen.'; },
          end: function (t) { Search.rec = null; $('sokMic').classList.remove('on'); if (t) { $('q').value = t; $('sokHeard').textContent = ''; Search.ask(t); } }
        });
      };
    },
    ask: function (text) {
      text = clip(String(text || '').trim(), 300);
      var d = Devices.cur();
      if (!text || !Search.canSearch(d)) return;
      Search.results = []; Search.kind = 'search'; Search.q = text; Search.pending = 'search';
      Search.setSay('Skickar till ' + d.name + '…', false);
      P.recent = [text].concat((P.recent || []).filter(function (r) { return r.toLowerCase() !== text.toLowerCase(); })).slice(0, 8);
      save();
      Search.draw();
      Conn.send(d, 's', {t: 'ask', q: text}).catch(function () { Search.setSay('Kunde inte nå ' + d.name + '.', false); });
    },
    setSay: function (t, claude) { Search.say = t || ''; var s = $('say'); s.textContent = Search.say; s.className = 'say' + (claude ? '' : ' plain'); },
    /** Sök-kanalens svar: note, busy, res. Titta senare kommer också som res (Saved). */
    fromTv: function (d, o) {
      if (d !== Devices.cur()) return;
      var isLater = Search.pending === 'later' || (o.q === '' && /^(Titta senare|Inget sparat)/.test(o.say || ''));
      if (o.t === 'note') { if (!o.saved && Search.pending !== 'later' && UI.tab !== 'system') Search.setSay(clip(o.say, 300), false); return; }
      if (isLater) { Saved.fromTv(d, o); if (o.t === 'res') Search.pending = ''; return; }
      if (o.t === 'busy') { Search.setSay(clip(o.say, 300) || 'Letar…', false); return; }
      if (o.t === 'res') {
        Search.pending = '';
        Search.kind = 'search';
        Search.results = Search.clean(o.items);
        Search.setSay(clip(o.say, 400) || (Search.results.length ? '' : 'Hittade inget.'), !!o.say);
        Search.draw();
        Search.runPendingOpen('search');
      }
    },
    /** TV:ns titlar, kontrollerade: n namn, y år, k film/serie, p affisch, s platserna, r betyg, o beskrivning (nya TV-koden). */
    clean: function (items) {
      return (Array.isArray(items) ? items : []).slice(0, 30).map(function (r) {
        return {n: clip(r.n, 120), y: +r.y || 0, k: r.k === 'tv' ? 'tv' : 'movie', p: /^\/[A-Za-z0-9_.\-]+$/.test(r.p || '') ? r.p : '',
          s: (Array.isArray(r.s) ? r.s : []).slice(0, 20).map(function (x) { return clip(x, 60); }),
          r: typeof r.r === 'number' && r.r > 0 && r.r <= 10 ? Math.round(r.r * 10) / 10 : 0, o: clip(r.o || '', 400)};
      });
    },
    poster: function (p, w) { if (!p) return null; var i = el('img', 'poster'); i.loading = 'lazy'; i.alt = ''; i.referrerPolicy = 'no-referrer'; i.src = 'https://image.tmdb.org/t/p/' + (w || 'w185') + p; return i; },
    /** En plats i en lista: öppnas på TV:n. Listan måste vara den TV:n har framme; annars hämtas den först. */
    tap: function (list, item, j) {
      var d = Devices.cur();
      if (!d || !d.s) return;
      var i = list.items.indexOf(item), label = item.s[j];
      if (Search.tvList() !== list.kind) {
        Search.openAfter = {kind: list.kind, n: item.n, y: item.y, k: item.k, label: label};
        if (list.kind === 'later') Saved.fetch(); else { Search.pending = 'search'; Conn.send(d, 's', {t: 'ask', q: Search.q}).catch(function () {}); }
        return;
      }
      Conn.send(d, 's', {t: 'open', r: i, s: j}).catch(function () {});
      Motion.haptic(10);
      var msg = /^☆/.test(label) ? 'Sparar i Titta senare…' : /^★/.test(label) ? 'Tar bort från Titta senare…' : 'Öppnar ' + label.split(' · ')[0] + ' på ' + d.name + '…';
      if (list.kind === 'later') Saved.setSay(msg); else Search.setSay(msg, false);
    },
    lastKind: '',
    tvList: function () { return Search.lastKind; },
    runPendingOpen: function (kind) {
      Search.lastKind = kind;
      var w = Search.openAfter;
      if (!w || w.kind !== kind) return;
      Search.openAfter = null;
      var list = kind === 'later' ? Saved.list() : {kind: 'search', items: Search.results};
      for (var i = 0; i < list.items.length; i++) {
        var it = list.items[i];
        if (it.n === w.n && it.y === w.y && it.k === w.k) {
          var j = it.s.indexOf(w.label);
          if (j < 0) for (var x = 0; x < it.s.length; x++) if (it.s[x].split(' · ')[0] === w.label.split(' · ')[0]) { j = x; break; }
          if (j >= 0) Search.tap(list, it, j);
          return;
        }
      }
    },
    draw: function () {
      var list = $('list');
      list.innerHTML = '';
      var items = Search.results.filter(function (r) { return Search.filter === 'all' || r.k === Search.filter; });
      $('sokFilter').hidden = Search.results.length < 2;
      Array.prototype.forEach.call($('sokFilter').children, function (b) { b.classList.toggle('on', b.getAttribute('data-f') === Search.filter); });
      var L = {kind: 'search', items: Search.results};
      items.forEach(function (r) {
        var row = el('div', 'res', list);
        row.appendChild(Search.poster(r.p) || el('div', 'poster'));
        var b = el('div', 'body', row);
        el('div', 't', b, r.n);
        var m = el('div', 'm', b);
        el('span', 'kind', m, r.k === 'tv' ? 'SERIE' : 'FILM');
        if (r.y) el('span', '', m, String(r.y));
        if (r.r) el('span', 'rt', m, '★ ' + r.r.toFixed(1));
        if (r.o) el('div', 'o', b, r.o);
        var chips = el('div', 'chips', b);
        r.s.forEach(function (label, j) {
          var c = el('button', 'chip' + (/^[☆★]/.test(label) ? ' save' : ''), chips, label);
          c.onclick = function () { Search.tap(L, r, j); };
        });
        if (!r.s.length) el('div', 'm', chips, 'Letar var den finns…');
      });
      var rec = (P.recent || []);
      $('recentWrap').hidden = !rec.length || Search.results.length > 0;
      var rc = $('recent'); rc.innerHTML = '';
      rec.forEach(function (t) { var c = el('button', 'chip', rc, t); c.onclick = function () { $('q').value = t; Search.ask(t); }; });
    },
    switched: function () { Search.results = []; Search.pending = ''; Search.lastKind = ''; Search.openAfter = null; Search.setSay('', false); Search.draw(); },
    render: function () {
      var d = Devices.cur(), ok = Search.canSearch(d);
      $('sokMissing').hidden = ok; $('sokApp').hidden = !ok;
      if (!ok) $('sokMissingText').textContent = d ? d.name + ' är bara kopplad som fjärrkontroll. Koppla sök på TV:n: Sök → Koppla mobilen, och skanna QR-koden.' : 'Ingen TV är parkopplad än.';
      Array.prototype.forEach.call($('langs').children, function (b) { b.classList.toggle('on', b.getAttribute('data-l') === P.searchLang); });
    }
  };

  // MARK: - AI (utbytbart lager)
  //
  // I dag finns en leverantör: O.R.T.I. på TV:n (kontor/orti.js), som själv frågar Claude med nyckeln som ligger på
  // TV:n. Mobilen gör inga egna AI-anrop och har inga nycklar. Nya leverantörer (Claude direkt, OpenAI, lokala modeller,
  // en O.R.T.I.-server på Mac mini) läggs till med AI.register och samma ask(d, q, opt, reply) – inga är påslagna.

  var AI = {
    list: [],
    register: function (p) { AI.list.push(p); },
    pick: function (d) { for (var i = 0; i < AI.list.length; i++) if (AI.list[i].enabled && AI.list[i].ready(d)) return AI.list[i]; return null; },
    planned: [
      ['Claude direkt', 'Kräver en server (Mac mini) så att nyckeln inte ligger i mobilen'],
      ['OpenAI', 'Inte konfigurerat'],
      ['Lokala AI-modeller', 'Förberett för O.R.T.I.-servern på Mac mini'],
      ['Fish Audio', 'Finns på jobbets TV (Hemskärm → Röstleverantör), inte i mobilen']
    ]
  };
  AI.register({
    id: 'tv-orti', name: 'O.R.T.I. via TV:n', enabled: true,
    ready: function (d) { return !!(d && d.r && d.caps.orti); },
    ask: function (d, q, opt) {
      var o = {t: 'orti', q: q};
      if (opt.quiet) o.quiet = true;
      if (opt.agent && opt.agent !== 'orti') o.agent = opt.agent;   // SELMA (kontor/orti.js); äldre TV-kod svarar som O.R.T.I.
      return Conn.send(d, 'r', o, {nocache: true});
    }
  });

  // MARK: - Agenten (vem som svarar: O.R.T.I. eller S.E.L.M.A, data/orti-agenter.js)
  //
  // Regeln (Yuri 2026-12-15): O.R.T.I. hemma, S.E.L.M.A på jobbet. Agenten följer TV:n du väljer (gruppen KONTOR →
  // S.E.L.M.A, annars O.R.T.I.). I webbappen (Connect i en ram) säger webben var du är, och Connect följer den.
  //
  // Samma väg för båda: frågan går till TV:n med agent, och TV:n svarar med agent. Valet sparas per enhet
  // (localStorage 'orti.agent', samma som webben i samma webbläsare). Utan filen (gammal cache): bara O.R.T.I.

  var Agent = {
    A: window.OrtiAgenter || null,
    cur: function () { return Agent.A ? Agent.A.valt() : 'orti'; },
    def: function (id) { return Agent.A ? Agent.A.hamta(id || Agent.cur()) : {id: 'orti', namn: 'O.R.T.I.', ikon: ''}; },
    /** Bild från repot: Connect laddas från phone/ (base), bilderna ligger från repots rot. */
    src: function (p) { return p ? new URL('../' + p, document.baseURI).href : ''; },
    bind: function () {
      var box = $('agentPick');
      if (!Agent.A || !box) return;
      box.hidden = false; box.innerHTML = '';
      Agent.A.lista.forEach(function (a) {
        var b = el('button', 'agent', box);
        b.type = 'button'; b.setAttribute('role', 'listitem'); b.setAttribute('data-agent', a.id);
        var im = el('img', '', b); im.src = Agent.src(a.ikon); im.alt = ''; im.width = im.height = 28;
        var t = el('span', 'an', b); el('b', '', t, a.namn); el('small', '', t, a.plats || (a.id === 'selma' ? 'Jobbet' : 'Hemma'));
        b.disabled = true;   // inget val: agenten följer TV:n (gruppen KONTOR → S.E.L.M.A)
      });
      Agent.A.on(function () { Agent.apply(); });
      if (window.parent === window) Agent.follow(); else Agent.apply();
    },
    /** Agenten efter den valda TV:ns grupp (kontor → S.E.L.M.A, annars O.R.T.I.). */
    follow: function () {
      var d = Devices.cur();
      if (Agent.A && Agent.A.plats && d) Agent.A.plats(d.grp || Devices.guessGrp(d) || '');
      Agent.apply();
    },
    apply: function () {
      var a = Agent.def(), n = a.namn;
      document.documentElement.setAttribute('data-agent', a.id);
      Array.prototype.forEach.call(($('agentPick') || {children: []}).children, function (b) {
        var on = b.getAttribute('data-agent') === a.id; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      if ($('ortiMicLbl') && !Orti.rec) $('ortiMicLbl').textContent = 'Prata med ' + n;
      var lb = document.querySelector('#nav [data-tab="orti"] .lbl'); if (lb) lb.textContent = n;
      var sec = $('tab-orti'); if (sec) sec.setAttribute('aria-label', n);
      Orti.render(); Orti.kick();
      if (Orti.state === 'standby') Orti.sub(Orti.log.length ? $('coreSub').textContent : (a.id === 'orti' ? '' : 'Du pratar med ' + n + '.'));
    }
  };

  // MARK: - Orti (fliken O.R.T.I.)

  var Orti = {
    state: 'standby', level: 0, target: 0, raf: 0, last: 0, angle: [0, 0, 0], rec: null, media: null, analyser: null, waitTimer: 0, lastQ: '',
    tv: null,   // mikrofonen till TV:ns kärna: {d, id, timer, buf, n}
    stopping: false, log: [], visible: false, heardText: '',
    bind: function () {
      $('ortiForm').onsubmit = function (e) { e.preventDefault(); var v = $('ortiQ').value; $('ortiQ').value = ''; Orti.ask(v); };
      $('ortiMic').onclick = function () { Orti.mic(); };
      $('ortiStop').onclick = function () { Orti.stop(); };
      $('ttsTarget').onclick = function (e) { var t = e.target.getAttribute && e.target.getAttribute('data-t'); if (t) { P.tts = t; save(); Orti.render(); } };
      Array.prototype.forEach.call($('ortiLangs').children, function (b) { b.onclick = function () { P.ortiLang = b.getAttribute('data-l'); save(); Orti.render(); }; });
      window.addEventListener('resize', function () { Orti.size(); Orti.kick(); });
      if (window.speechSynthesis) try { speechSynthesis.getVoices(); } catch (e) {}
    },
    provider: function () { return AI.pick(Devices.cur()); },
    setState: function (s, sub) {
      Orti.state = s;
      var lab = {standby: 'STANDBY', listening: 'LYSSNAR', processing: 'BEARBETAR', speaking: 'PRATAR', alert: 'FEL'}[s] || 'STANDBY';
      var cs = $('coreState'); cs.textContent = lab; cs.className = 'corestate ' + s;
      if (sub !== undefined) Orti.sub(sub);
      Orti.kick();
    },
    sub: function (t) { $('coreSub').innerHTML = ''; if (t && t.nodeType) $('coreSub').appendChild(t); else $('coreSub').textContent = t || ''; },
    ask: function (q) {
      q = clip(String(q || '').trim(), 300);
      var d = Devices.cur(), p = Orti.provider();
      if (!q || !p) return;
      Orti.lastQ = q;
      Orti.asked = Agent.cur();
      Orti.addLog('q', q);
      Orti.setState('processing', 'Skickar till ' + d.name + '…');
      var quiet = P.tts === 'phone' && !!d.caps.oq;
      p.ask(d, q, {quiet: quiet, agent: Orti.asked}).then(function () {
        Orti.sub('Väntar på svar från ' + Agent.def(Orti.asked).namn + '…');
      }, function () { Orti.fail('Kunde inte nå ' + d.name + '.'); });
      clearTimeout(Orti.waitTimer);
      Orti.waitTimer = setTimeout(function () { if (Orti.state === 'processing') Orti.fail('Inget svar från ' + Agent.def(Orti.asked).namn + '. Är Free My TV öppen på ' + d.name + '?'); }, 35000);
    },
    fail: function (text) {
      clearTimeout(Orti.waitTimer);
      var wrap = el('span');
      el('span', '', wrap, text + ' ');
      if (Orti.lastQ) { var b = el('button', 'chip', wrap, 'Försök igen'); b.style.marginTop = '6px'; b.onclick = function () { Orti.ask(Orti.lastQ); }; }
      Orti.setState('alert', wrap);
    },
    answer: function (d, o) {
      if (d !== Devices.cur()) return;
      var a = clip(o.a, 1200);
      if (Orti.stopping && /^Okej\.?$/i.test(a)) { Orti.stopping = false; return; }
      clearTimeout(Orti.waitTimer);
      // Vem svarade: TV:n säger det (agent). Frågade vi SELMA och TV:n inte känner henne (äldre TV-kod) svarar O.R.T.I.
      var who = o.agent === 'selma' ? 'selma' : 'orti';
      Orti.addLog('a', a, !!o.bad, who);
      if (Orti.asked === 'selma' && who !== 'selma' && !o.bad) UI.toast(d.name + ' har inte SELMA än: O.R.T.I. svarade. TV:n behöver uppdateringen.');
      if (o.bad) { Orti.fail(a); return; }
      if (P.tts === 'phone') Orti.speak(a);
      else {
        var lv = Devices.live(d);
        if (lv.ostate) Orti.tvState(d);
        else Orti.setState('standby', 'Svaret läses upp på ' + d.name + '.');
      }
    },
    /** O.R.T.I.:s läge på TV:n (ny TV-kod skickar det): kärnan följer TV:n när svaret hörs där. */
    tvState: function (d) {
      if (d !== Devices.cur() || P.tts === 'phone' || Orti.rec) return;
      var s = Devices.live(d).ostate;
      if (!s) return;
      var map = {redo: 'standby', lyssnar: 'listening', tanker: 'processing', genererar: 'processing', talar: 'speaking', fel: 'alert'};
      if (s === 'redo' && Orti.state === 'processing') return;   // TV:n är redo innan svaret har kommit hit
      Orti.setState(map[s] || 'standby', s === 'talar' ? Agent.def(Orti.asked || Agent.cur()).namn + ' talar på ' + d.name + '.' : s === 'redo' ? ''
        : s === 'fel' ? Agent.def().namn + ' på ' + d.name + ' rapporterar ett fel (oftast rösten). Svaret står i texten nedan.' : undefined);
    },
    speak: function (text) {
      if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { Orti.setState('standby', 'Mobilen kan inte läsa upp text.'); return; }
      try { speechSynthesis.cancel(); } catch (e) {}
      var u = new SpeechSynthesisUtterance(text), sv = /[åäö]/i.test(text) || /^sv/.test(P.ortiLang);
      u.lang = sv ? 'sv-SE' : /^es/.test(P.ortiLang) ? 'es-ES' : 'en-GB';
      var vs = speechSynthesis.getVoices().filter(function (v) { return v.lang && v.lang.replace('_', '-').indexOf(u.lang.slice(0, 2)) === 0; });
      if (vs.length) u.voice = vs.filter(function (v) { return v.lang.replace('_', '-') === u.lang; })[0] || vs[0];
      u.rate = 1; u.pitch = 0.9;
      u.onstart = function () { Orti.setState('speaking', 'Läser upp på mobilen.'); };
      u.onboundary = function () { Orti.target = 1; };   // ringarna slår på varje ord (där webbläsaren säger till)
      u.onend = u.onerror = function () { if (Orti.state === 'speaking') Orti.setState('standby', ''); };
      speechSynthesis.speak(u);
    },
    stop: function () {
      try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
      var d = Devices.cur(), p = Orti.provider();
      if (p && d) { Orti.stopping = true; p.ask(d, 'tyst', {quiet: true}).catch(function () {}); setTimeout(function () { Orti.stopping = false; }, 8000); }
      clearTimeout(Orti.waitTimer);
      Orti.setState('standby', 'Stoppad.');
    },
    mic: function () {
      if (Orti.rec) { Orti.rec.stop(); return; }
      if (!Orti.provider()) return;
      if (!SR) { $('ortiQ').focus(); Orti.sub('Mobilen har ingen taligenkänning i webbläsaren: använd mikrofonen på tangentbordet.'); return; }
      try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
      Orti.heardText = '';
      var btn = $('ortiMic');
      btn.classList.add('on'); btn.lastChild.textContent = 'Lyssnar… tryck för att sluta';
      var live = el('span', 'miclive', null, 'Mikrofonen används');
      Orti.setState('listening', live);
      Orti.tvMicStart();
      Orti.rec = listen(P.ortiLang, {
        start: function () { if (!P.noMeter) Orti.meter(); },
        interim: function (t) { Orti.heardText = t; $('ortiHeard').textContent = t ? '"' + t + '"' : ''; },
        error: function (er) {
          if (er === 'audio-capture' && Orti.media && !P.noMeter) { P.noMeter = true; save(); }   // mätaren och igenkänningen krockade: utan mätare nästa gång
          Orti.micEnd(false);
          Orti.fail(er === 'not-allowed' ? 'Mikrofonen är inte tillåten för sidan.' : er === 'no-speech' ? 'Hörde inget.' : 'Taligenkänningen avbröts (' + er + ').');
        },
        end: function (t) {
          Orti.micEnd(!!t);
          $('ortiHeard').textContent = '';
          if (t) Orti.ask(t); else if (Orti.state === 'listening') Orti.setState('standby', '');
        }
      });
    },
    micEnd: function (next) {
      Orti.tvMicStop(next);
      Orti.rec = null;
      var btn = $('ortiMic'); btn.classList.remove('on'); btn.lastChild.textContent = 'Prata med ' + Agent.def().namn;
      Orti.unmeter();
    },
    /** TV:ns kärna (jobbets TV, kontor/orti.js): att mikrofonen är på, och dess nivå 0–99 var 40:e ms i paket var 0,6 s
     *  (högst 100 meddelanden i minuten, reläet tar 120). Bara nivåer, aldrig ljud. Utan mätare går paketen tomma, så att
     *  TV:n vet att mikrofonen fortfarande är på. */
    tvMicStart: function () {
      Orti.tvMicStop(false);
      var d = Devices.cur();
      if (!d || !d.r || !d.caps.om) return;
      var m = Orti.tv = {d: d, id: rid(8), buf: [], n: 0, timer: 0};
      Orti.tvTell(m, {s: 'on'});
      m.timer = setInterval(function () {
        if (Orti.analyser) {
          var a = new Uint8Array(Orti.analyser.fftSize), sum = 0;
          Orti.analyser.getByteTimeDomainData(a);
          for (var i = 0; i < a.length; i++) { var v = (a[i] - 128) / 128; sum += v * v; }
          m.buf.push(Math.round(Math.min(1, Math.sqrt(sum / a.length) * 4.5) * 99));
        }
        if (++m.n % 15 === 0) { Orti.tvTell(m, {s: 'lv', l: m.buf}); m.buf = []; }
      }, 40);
    },
    tvMicStop: function (next) {
      var m = Orti.tv;
      if (!m) return;
      clearInterval(m.timer);
      Orti.tv = null;
      Orti.tvTell(m, {s: 'off', q: next ? 1 : 0});
    },
    tvTell: function (m, o) {
      o.t = 'omic'; o.id = m.id;
      Conn.send(m.d, 'r', o, {nocache: true, quiet: true}).catch(function () {});
    },
    /** Mikrofonens riktiga ljudnivå till ringarna, bara medan den lyssnar (inget sparas; bara nivåerna går till TV:ns kärna, tvMicStart). */
    meter: function () {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !(window.AudioContext || window.webkitAudioContext)) return;
      navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}}).then(function (stream) {
        if (!Orti.rec) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
        var C = window.AudioContext || window.webkitAudioContext, ctx = new C(), src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser();
        an.fftSize = 512; src.connect(an);
        Orti.media = {stream: stream, ctx: ctx}; Orti.analyser = an;
      }, function () {});
    },
    unmeter: function () {
      if (Orti.media) { Orti.media.stream.getTracks().forEach(function (t) { t.stop(); }); try { Orti.media.ctx.close(); } catch (e) {} }
      Orti.media = null; Orti.analyser = null;
    },
    addLog: function (who, text, bad, agent) {
      Orti.log.unshift({w: who, t: text, b: !!bad, g: agent || Agent.cur()});
      if (Orti.log.length > 12) Orti.log.length = 12;
      Orti.drawLog();
    },
    drawLog: function () {
      var box = $('ortiLog'); box.innerHTML = '';
      Orti.log.forEach(function (x) { var d = el('div', x.w + (x.b ? ' bad' : '') + ' ag-' + x.g, box); el('span', 'who', d, x.w === 'q' ? 'DU' : Agent.def(x.g).namn); d.appendChild(document.createTextNode(x.t)); });
    },
    switched: function () { Orti.log = []; Orti.drawLog(); clearTimeout(Orti.waitTimer); if (Orti.rec) Orti.rec.stop(); Orti.setState('standby', ''); },
    render: function () {
      var d = Devices.cur(), p = AI.pick(d);
      $('ortiApp').hidden = !p; $('ortiMissing').hidden = !!p;
      if (!p) {
        var withOrti = S.devices.filter(function (x) { return x.caps.orti && x.r; });
        $('ortiMissingText').textContent = !d ? 'Ingen TV är parkopplad än.'
          : !d.r ? d.name + ' är inte kopplad som fjärrkontroll, och O.R.T.I. går genom den kanalen.'
          : 'O.R.T.I. svarar i dag bara på jobbets TV. Röstassistenten hemma väntar på ditt godkännande av förstudien.';
        var j = $('ortiJump'); j.innerHTML = '';
        withOrti.forEach(function (x) { var b = el('button', 'btn', j, 'Byt till ' + x.name); b.onclick = function () { UI.use(x); }; });
      }
      Array.prototype.forEach.call($('ttsTarget').children, function (b) { b.classList.toggle('on', b.getAttribute('data-t') === P.tts); });
      $('ttsHint').textContent = P.tts === 'phone' ? (d && d.caps.oq ? 'TV:n är tyst medan mobilen läser.' : 'TV:n läser också upp tills den har fått TV-uppdateringen.')
        : Agent.def().namn + ':s röst på TV:n.';
      Array.prototype.forEach.call($('ortiLangs').children, function (b) { b.classList.toggle('on', b.getAttribute('data-l') === P.ortiLang); });
    },
    enter: function () { Orti.visible = true; Orti.size(); Orti.kick(); },
    leave: function () { Orti.visible = false; },
    size: function () {
      var c = $('core'), r = c.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 3);
      if (!r.width) return;
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
      Orti.dpr = dpr;
    },
    /** Startar ritandet när fliken syns; med reducerad rörelse en bild per läge. */
    kick: function () {
      if (Orti.raf || !Orti.visible || document.hidden) return;
      Orti.last = 0;
      Orti.raf = requestAnimationFrame(Orti.frame);
    },
    frame: function (t) {
      Orti.raf = 0;
      if (!Orti.visible || document.hidden) return;
      var dt = Orti.last ? Math.min(0.05, (t - Orti.last) / 1000) : 0.016;
      Orti.last = t;
      var calm = Motion.calm(), s = Orti.state;
      // Nivån: mikrofonen när den lyssnar, orden när mobilen läser upp, en lugn andning annars
      var lvl = 0;
      if (s === 'listening' && Orti.analyser) {
        var a = new Uint8Array(Orti.analyser.fftSize); Orti.analyser.getByteTimeDomainData(a);
        var sum = 0; for (var i = 0; i < a.length; i++) { var v = (a[i] - 128) / 128; sum += v * v; }
        lvl = Math.min(1, Math.sqrt(sum / a.length) * 4.5);
      } else if (s === 'speaking') { Orti.target *= 0.9; lvl = Math.max(Orti.target, 0.25 + 0.2 * Math.sin(t / 140)); }
      else if (s === 'processing') lvl = 0.35 + 0.15 * Math.sin(t / 90);
      else lvl = 0.12 + 0.08 * Math.sin(t / 900);
      if (calm) lvl = s === 'standby' ? 0.12 : 0.4;
      Orti.level += (lvl - Orti.level) * Math.min(1, dt * 12);
      var sp = {standby: 0.12, listening: 0.3, processing: 1.7, speaking: 0.45, alert: 0.05}[s] || 0.12;
      if (!calm) { Orti.angle[0] += sp * dt; Orti.angle[1] -= sp * 0.7 * dt; Orti.angle[2] += sp * 1.6 * dt; }
      Orti.draw(t);
      if (!calm) Orti.raf = requestAnimationFrame(Orti.frame);
    },
    draw: function (t) {
      var c = $('core'), g = c.getContext('2d'), W = c.width, H = c.height;
      if (!W) return;
      var cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 * 0.96, L = Orti.level, dpr = Orti.dpr || 1;
      var cs = getComputedStyle(document.documentElement);
      var acc = (cs.getPropertyValue('--acc') || '172,208,225').trim(), ice = (cs.getPropertyValue('--acc2') || '236,246,251').trim();
      var col = Orti.state === 'alert' ? '239,68,68' : Orti.state === 'listening' ? '218,167,70' : acc;
      function rgba(c2, a) { return 'rgba(' + c2 + ',' + a + ')'; }
      g.clearRect(0, 0, W, H);
      g.lineCap = 'round';
      // Ytterring med markeringar
      g.strokeStyle = rgba(col, 0.28); g.lineWidth = 1 * dpr;
      g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
      for (var i = 0; i < 120; i++) {
        var a = i / 120 * Math.PI * 2 + Orti.angle[0] * 0.2, long = i % 10 === 0;
        g.strokeStyle = rgba(col, long ? 0.6 : 0.25); g.lineWidth = (long ? 1.4 : 0.8) * dpr;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.97, cy + Math.sin(a) * R * 0.97); g.lineTo(cx + Math.cos(a) * R * (long ? 0.9 : 0.94), cy + Math.sin(a) * R * (long ? 0.9 : 0.94)); g.stroke();
      }
      // Streckad ring
      g.save(); g.translate(cx, cy); g.rotate(Orti.angle[0]);
      g.setLineDash([2 * dpr, 7 * dpr]); g.strokeStyle = rgba(col, 0.55); g.lineWidth = 1.6 * dpr;
      g.beginPath(); g.arc(0, 0, R * 0.84, 0, Math.PI * 2); g.stroke(); g.restore(); g.setLineDash([]);
      // Bågar som roterar
      g.save(); g.translate(cx, cy); g.rotate(Orti.angle[1]);
      g.strokeStyle = rgba(col, 0.85); g.lineWidth = 3 * dpr; g.shadowColor = rgba(col, 0.9); g.shadowBlur = 12 * dpr;
      for (var k = 0; k < 3; k++) { g.beginPath(); g.arc(0, 0, R * 0.72, k * 2.094, k * 2.094 + 0.9 + L * 0.5); g.stroke(); }
      g.restore();
      // Inre ring, med nivån
      g.save(); g.translate(cx, cy); g.rotate(Orti.angle[2]);
      g.setLineDash([R * 0.18, R * 0.06]); g.strokeStyle = rgba(ice, 0.45); g.lineWidth = 1.2 * dpr;
      g.beginPath(); g.arc(0, 0, R * (0.56 + L * 0.06), 0, Math.PI * 2); g.stroke(); g.restore(); g.setLineDash([]);
      // Ljudet runt kärnan: korta strålar som följer nivån
      var bars = 64;
      for (var b = 0; b < bars; b++) {
        var ang = b / bars * Math.PI * 2, wob = 0.5 + 0.5 * Math.sin(t / 160 + b * 1.7) * Math.sin(t / 230 + b * 0.6);
        var len = R * (0.03 + L * 0.12 * wob);
        g.strokeStyle = rgba(col, 0.35 + L * 0.5); g.lineWidth = 2 * dpr;
        g.beginPath(); g.moveTo(cx + Math.cos(ang) * R * 0.44, cy + Math.sin(ang) * R * 0.44); g.lineTo(cx + Math.cos(ang) * (R * 0.44 + len), cy + Math.sin(ang) * (R * 0.44 + len)); g.stroke();
      }
      // Kärnan
      var rr = R * (0.3 + L * 0.06), gr = g.createRadialGradient(cx, cy, 0, cx, cy, rr * 1.6);
      gr.addColorStop(0, rgba(ice, 0.95)); gr.addColorStop(0.25, rgba(col, 0.7)); gr.addColorStop(0.6, rgba(col, 0.15)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, rr * 1.6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = rgba(col, 0.9); g.lineWidth = 1.5 * dpr; g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.stroke();
      g.fillStyle = 'rgba(7,18,30,0.9)'; g.font = '600 ' + Math.round(R * 0.095) + 'px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(Agent.def().namn, cx, cy);
    }
  };

  // MARK: - Saved (Sparat)

  var Saved = {
    filter: 'all', q: '', sel: null, say: '', loading: false,
    list: function () { var d = Devices.cur(), x = d && S.saved[d.id]; return {kind: 'later', items: x ? x.items : []}; },
    bind: function () {
      $('savFetch').onclick = function () { Saved.fetch(); };
      $('savQ').oninput = function () { Saved.q = $('savQ').value.trim().toLowerCase(); Saved.draw(); };
      $('savFilter').onclick = function (e) { var f = e.target.getAttribute && e.target.getAttribute('data-f'); if (f) { Saved.filter = f; Saved.draw(); } };
    },
    setSay: function (t) { Saved.say = t || ''; $('savSay').textContent = Saved.say; },
    /** Titta senare ligger på TV:n (tv/search.js); den visar listan där också när den hämtas. */
    fetch: function () {
      var d = Devices.cur();
      if (!d || !d.s) return;
      Search.pending = 'later'; Saved.loading = true;
      Saved.setSay('Hämtar Titta senare från ' + d.name + '… (listan öppnas på TV:n också)');
      Conn.send(d, 's', {t: 'later'}).catch(function () { Saved.loading = false; Saved.setSay('Kunde inte nå ' + d.name + '.'); });
    },
    fromTv: function (d, o) {
      if (o.t === 'busy') { Saved.setSay(clip(o.say, 200)); return; }
      if (o.t !== 'res') return;
      Saved.loading = false;
      // En titel vars knapp säger ☆ i Titta senare-listan är inte sparad längre (borttagen härifrån eller på TV:n).
      var items = Search.clean(o.items).filter(function (it) { return !it.s.some(function (l) { return /^☆/.test(l); }); });
      S.saved[d.id] = {at: now(), items: items};
      save();
      Saved.setSay(items.length ? items.length + (items.length === 1 ? ' sparad titel' : ' sparade titlar') + ' på ' + d.name + '.' : (clip(o.say, 200) || 'Inget sparat än.'));
      if (Saved.sel && !items.some(function (x) { return x.n === Saved.sel.n && x.y === Saved.sel.y; })) Saved.sel = null;
      Saved.draw();
      Search.runPendingOpen('later');
    },
    enter: function () {
      var d = Devices.cur(), x = d && S.saved[d.id];
      if (d && d.s && (!x || now() - x.at > 120000) && Conn.devState(d) === 'connected') Saved.fetch();
      Saved.draw();
    },
    switched: function () { Saved.sel = null; Saved.setSay(''); Saved.draw(); },
    draw: function () {
      var g = $('savGrid'), L = Saved.list(), x = Devices.cur() && S.saved[Devices.cur().id];
      g.innerHTML = '';
      Array.prototype.forEach.call($('savFilter').children, function (b) { b.classList.toggle('on', b.getAttribute('data-f') === Saved.filter); });
      var items = L.items.filter(function (it) { return (Saved.filter === 'all' || it.k === Saved.filter) && (!Saved.q || it.n.toLowerCase().indexOf(Saved.q) >= 0); });
      if (!Saved.say && x) $('savSay').textContent = L.items.length + ' sparade · hämtat ' + ago(x.at);
      items.forEach(function (it) {
        var c = el('button', 'card' + (Saved.sel === it ? ' picked' : ''), g);
        var img = Search.poster(it.p, 'w342');
        if (img) { img.className = ''; c.appendChild(img); } else el('div', 'ph', c, it.n);
        var cap = el('div', 'cap', c); el('div', 't', cap, it.n);
        el('div', 'm', cap, (it.k === 'tv' ? 'Serie' : 'Film') + (it.y ? ' · ' + it.y : '') + (it.r ? ' · ★ ' + it.r.toFixed(1) : ''));
        c.onclick = function () { Saved.sel = Saved.sel === it ? null : it; Saved.draw(); };
      });
      if (L.items.length && !items.length) el('p', 'hint', g, 'Inget matchar.');
      if (!L.items.length && x) el('p', 'hint', g, 'Spara filmer och serier från Sök med ☆ Titta senare.');
      Saved.drawDetail(L);
    },
    drawDetail: function (L) {
      var box = $('savDetail'), it = Saved.sel;
      box.innerHTML = '';
      box.hidden = !it;
      if (!it) return;
      tag(box, it.k === 'tv' ? 'Serie' : 'Film');
      var row = el('div', 'res', box); row.style.borderTop = '0'; row.style.paddingTop = '0';
      row.appendChild(Search.poster(it.p) || el('div', 'poster'));
      var b = el('div', 'body', row);
      el('div', 't', b, it.n);
      el('div', 'm', b, (it.y || '') + (it.r ? '  ·  ★ ' + it.r.toFixed(1) : ''));
      if (it.o) el('div', 'o', b, it.o);
      var chips = el('div', 'chips', b);
      it.s.forEach(function (label, j) {
        if (/^★/.test(label)) return;
        var c = el('button', 'chip', chips, 'Öppna · ' + label); c.onclick = function () { Search.tap(L, it, j); };
      });
      var rm = it.s.map(function (l) { return /^★/.test(l); }).indexOf(true);
      if (rm >= 0) {
        var r = el('button', 'btn danger wide', box, 'Ta bort från Titta senare'); r.style.marginTop = '10px';
        r.onclick = function () {
          Search.tap(L, it, rm);
          L.items.splice(L.items.indexOf(it), 1);
          var d = Devices.cur(); if (d && S.saved[d.id]) { S.saved[d.id].items = L.items; save(); }
          Saved.sel = null; Saved.draw();
        };
      }
    },
    render: function () {
      var d = Devices.cur(), ok = !!(d && d.s);
      $('savMissing').hidden = ok; $('savApp').hidden = !ok;
      if (!ok) $('savMissingText').textContent = d ? 'Titta senare finns i TV:ns sök. Koppla sök på ' + d.name + ': Sök → Koppla mobilen.' : 'Ingen TV är parkopplad än.';
    }
  };

  // MARK: - Högtider och nedräkning (festive.js på alla TV:ar)
  //
  // Mobilen håller listan (fmtv.fest) och skickar den till varje TV ({t: 'fest'} på sök-kanalen) när TV:n berättar att
  // den har en äldre (fr i status eller hälsningen). Varje TV visar bara det som gäller dess grupp. Den svenska
  // kalendern nedan är samma som i festive.js; här behövs den bara för att visa dagarna.

  var FEST_WHERE = [['hemma', 'Hemma'], ['kontor', 'Jobbet'], ['kompis', 'Kompisen']];
  var FEST_ANIMS = [['sparkle', 'Gnistor'], ['confetti', 'Konfetti'], ['christmas', 'Snö och slingor'], ['newyear', 'Fyrverkeri'], ['lucia', 'Lucialjus'],
    ['advent', 'Advent'], ['candles', 'Ljuslågor'], ['hearts', 'Hjärtan'], ['hearts-pink', 'Rosa hjärtan'], ['hearts-blue', 'Blå hjärtan'], ['midsummer', 'Blomblad'],
    ['easter', 'Påskfjädrar'], ['valborg', 'Valborgsglöd'], ['flags', 'Blågul konfetti'], ['halloween', 'Fladdermöss'], ['neon', 'Neon'], ['heroes', 'Kosmisk energi']];
  var FEST_THEMES = [['', 'Animationens egna'], ['gold', 'Guld'], ['warm', 'Varm'], ['red', 'Röd'], ['purple', 'Lila'], ['sky', 'Himmelsblå'], ['green', 'Grön'],
    ['fun', 'Glad'], ['christmas', 'Jul'], ['newyear', 'Nyår'], ['lucia', 'Lucia'], ['advent', 'Advent'], ['candles', 'Ljus'], ['hearts', 'Hjärtan'],
    ['hearts-pink', 'Rosa'], ['hearts-blue', 'Blå'], ['midsummer', 'Midsommar'], ['easter', 'Påsk'], ['valborg', 'Valborg'], ['flags', 'Sverige'], ['sami', 'Sápmi'],
    ['spain', 'Spanien'], ['colombia', 'Colombia'], ['halloween', 'Halloween'], ['neon', 'Neon'], ['heroes', 'Hjältar'], ['barca', 'Barça']];
  var FEST_CD = [{id: 'gta', label: 'GTA VI', name: 'GTA VI släpps i dag!', y: 2026, m: 11, d: 19, before: 30, anim: 'neon', theme: '', where: ['hemma', 'kontor', 'kompis']},
    {id: 'avengers', label: 'Avengers: Doomsday', name: 'Avengers: Doomsday har premiär!', y: 2026, m: 12, d: 16, before: 30, anim: 'heroes', theme: '', where: ['hemma', 'kontor', 'kompis']}];
  var MON_SV = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

  var Fest = {
    doc: load('fmtv.fest', null),
    open: '',      // det som är uppfällt: 'cd:<id>', 'own:<id>', 'hol:<namn>'
    sentAt: {},    // d.id → när listan senast skickades (högst var 20:e sekund)
    askedAt: {},
    cur: function () { if (!Fest.doc) Fest.doc = {rev: 0, at: 0, hol: {}, own: [], cd: FEST_CD.map(function (x) { return JSON.parse(JSON.stringify(x)); })}; return Fest.doc; },
    /** Sparar en ändring och skickar den till alla TV:ar som går att nå. */
    changed: function () {
      var c = Fest.cur(), seen = 0;
      S.devices.forEach(function (d) { var f = Devices.live(d).fr; if (typeof f === 'number' && f > seen) seen = f; });
      c.rev = Math.max(c.rev, seen) + 1; c.at = now();
      try { localStorage.setItem('fmtv.fest', JSON.stringify(c)); } catch (e) {}
      Fest.sentAt = {};
      S.devices.forEach(function (d) { if (d.s) Fest.push(d); });
      Fest.draw(null, true);
    },
    push: function (d) {
      if (!Fest.doc || !d.s) return;
      Fest.sentAt[d.id] = now();
      Conn.send(d, 's', {t: 'fest', doc: Fest.doc}, {nocache: true}).catch(function () {});
    },
    /** TV:n berättar vilken lista den har: en äldre får den nya, en nyare (mobilen har tappat sin) hämtas hit. */
    seen: function (d, fr) {
      var lv = Devices.live(d), c = Fest.doc;
      lv.fr = fr;
      if (c && c.rev > fr && now() - (Fest.sentAt[d.id] || 0) > 20000) Fest.push(d);
      else if (fr > (c ? c.rev : 0) && now() - (Fest.askedAt[d.id] || 0) > 20000) { Fest.askedAt[d.id] = now(); Conn.send(d, 's', {t: 'festget'}, {nocache: true}).catch(function () {}); }
      if (UI.tab === 'system') Fest.drawSync();
    },
    fromTv: function (d, o) {
      if (o.t === 'festok') {
        if (typeof o.fr === 'number' && o.fr >= 0) Devices.live(d).fr = o.fr;
        else UI.toast(d.name + ' kunde inte läsa listan med högtider.', true);
        if (UI.tab === 'system') Fest.drawSync();
        return;
      }
      if (o.t === 'fest' && o.doc && typeof o.doc.rev === 'number' && o.doc.rev > (Fest.doc ? Fest.doc.rev : 0)) {
        Fest.doc = {rev: o.doc.rev, at: o.doc.at || 0, hol: o.doc.hol || {}, own: Array.isArray(o.doc.own) ? o.doc.own : [], cd: Array.isArray(o.doc.cd) ? o.doc.cd : []};
        Fest.doc.own.forEach(function (x) { if (!x.id) x.id = rid(6); });
        Fest.doc.cd.forEach(function (x) { if (!x.id) x.id = rid(6); });
        try { localStorage.setItem('fmtv.fest', JSON.stringify(Fest.doc)); } catch (e) {}
        Devices.live(d).fr = o.doc.rev;
        if (UI.tab === 'system') Fest.draw();
      }
    },
    /** Den svenska kalendern ett år (samma som festive.js days()): [{name, t (ms), red, anim, theme}]. */
    calendar: function (y) {
      var out = [];
      function add(dt, n) { return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n); }
      function put(dt, name, red, anim, theme) { out.push({name: name, t: dt.getTime(), red: !!red, anim: anim || 'sparkle', theme: theme || anim || 'gold'}); }
      function fx(m, d, name, red, anim, theme) { put(new Date(y, m - 1, d), name, red, anim, theme); }
      function onOrAfter(m, d, wd) { var t = new Date(y, m - 1, d); return add(t, (wd - t.getDay() + 7) % 7); }
      fx(1, 1, 'Nyårsdagen', true, 'newyear'); fx(1, 5, 'Trettondagsafton', false, 'sparkle', 'gold'); fx(1, 6, 'Trettondedag jul', true, 'sparkle', 'gold');
      fx(2, 6, 'Samernas nationaldag', false, 'confetti', 'sami'); fx(2, 14, 'Alla hjärtans dag', false, 'hearts'); fx(3, 8, 'Internationella kvinnodagen', false, 'sparkle', 'purple');
      fx(3, 25, 'Våffeldagen', false, 'sparkle', 'warm'); fx(4, 1, 'Första april', false, 'confetti', 'fun'); fx(4, 30, 'Valborgsmässoafton', false, 'valborg');
      fx(5, 1, 'Första maj', true, 'sparkle', 'red'); fx(6, 6, 'Sveriges nationaldag', true, 'flags'); fx(7, 20, 'Colombias nationaldag', false, 'confetti', 'colombia');
      fx(10, 4, 'Kanelbullens dag', false, 'sparkle', 'warm'); fx(10, 12, 'Spaniens nationaldag', false, 'confetti', 'spain'); fx(10, 24, 'FN-dagen', false, 'sparkle', 'sky');
      fx(10, 31, 'Halloween', false, 'halloween'); fx(11, 6, 'Gustav Adolfsdagen', false, 'sparkle', 'warm'); fx(11, 7, 'Kladdkakans dag', false, 'sparkle', 'warm');
      fx(11, 10, 'Mårtensafton', false, 'sparkle', 'warm'); fx(12, 9, 'Pepparkakans dag', false, 'sparkle', 'warm'); fx(12, 10, 'Nobeldagen', false, 'sparkle', 'gold');
      fx(12, 13, 'Lucia', false, 'lucia'); fx(12, 24, 'Julafton', false, 'christmas'); fx(12, 25, 'Juldagen', true, 'christmas'); fx(12, 26, 'Annandag jul', true, 'christmas');
      fx(12, 31, 'Nyårsafton', false, 'newyear');
      var a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g2 = Math.floor((b - f + 1) / 3);
      var h = (19 * a + b - dd - g2 + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
      var es = new Date(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
      put(add(es, -47), 'Fettisdagen', false, 'sparkle', 'warm'); put(add(es, -3), 'Skärtorsdagen', false, 'easter'); put(add(es, -2), 'Långfredagen', true, 'easter');
      put(add(es, -1), 'Påskafton', false, 'easter'); put(es, 'Påskdagen', true, 'easter'); put(add(es, 1), 'Annandag påsk', true, 'easter');
      put(add(es, 39), 'Kristi himmelsfärdsdag', true, 'sparkle', 'sky'); put(add(es, 48), 'Pingstafton', false, 'sparkle', 'green'); put(add(es, 49), 'Pingstdagen', true, 'sparkle', 'green');
      var mid = onOrAfter(6, 19, 5); put(mid, 'Midsommarafton', false, 'midsummer'); put(add(mid, 1), 'Midsommardagen', true, 'midsummer');
      var sa = onOrAfter(10, 31, 6); put(add(sa, -1), 'Alla helgons afton', false, 'candles'); put(sa, 'Alla helgons dag', true, 'candles');
      var may = new Date(y, 4, 31); put(add(may, -may.getDay()), 'Mors dag', false, 'hearts-pink'); put(add(onOrAfter(11, 1, 0), 7), 'Fars dag', false, 'hearts-blue');
      var first = onOrAfter(11, 27, 0), names = ['Första advent', 'Andra advent', 'Tredje advent', 'Fjärde advent'];
      for (var j = 0; j < 4; j++) { var adv = add(first, 7 * j), dup = out.some(function (x) { return x.t === adv.getTime(); }); if (!dup) put(adv, names[j], false, 'advent'); }
      return out;
    },
    /** Högtiderna de kommande tolv månaderna, i datumordning. */
    upcoming: function () {
      var t0 = new Date(); t0.setHours(0, 0, 0, 0);
      var end = new Date(t0.getFullYear() + 1, t0.getMonth(), t0.getDate()).getTime(), seen = {}, out = [];
      Fest.calendar(t0.getFullYear()).concat(Fest.calendar(t0.getFullYear() + 1)).forEach(function (x) {
        if (x.t < t0.getTime() || x.t >= end || seen[x.name]) return;
        seen[x.name] = 1; out.push(x);
      });
      out.sort(function (a, b) { return a.t - b.t; });
      return out;
    },
    dateText: function (t) { var d = new Date(t); return d.getDate() + ' ' + MON_SV[d.getMonth()]; },
    isoDate: function (y, m, d) { return y + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d; },
    whereText: function (w) { w = w || []; if (w.length === 3) return 'Överallt'; if (!w.length) return 'Ingenstans'; return FEST_WHERE.filter(function (g) { return w.indexOf(g[0]) >= 0; }).map(function (g) { return g[1]; }).join(' och '); },
    /** Tre knappar Hemma / Jobbet / Kompisen; fn(nya listan). */
    chips: function (parent, on, fn) {
      var r = el('div', 'fchips', parent);
      FEST_WHERE.forEach(function (g) {
        var b = el('button', 'chip' + (on.indexOf(g[0]) >= 0 ? ' on' : ''), r, g[1]);
        b.setAttribute('aria-pressed', on.indexOf(g[0]) >= 0 ? 'true' : 'false');
        b.onclick = function () { var n = on.filter(function (x) { return x !== g[0]; }); if (n.length === on.length) n.push(g[0]); fn(n); };
      });
      return r;
    },
    /** Samma tre knappar i ett formulär: ändrar listan `on` på plats (sparas med Spara). */
    toggles: function (parent, on) {
      var r = el('div', 'fchips', parent);
      FEST_WHERE.forEach(function (g) {
        var b = el('button', 'chip' + (on.indexOf(g[0]) >= 0 ? ' on' : ''), r, g[1]);
        b.onclick = function () { var i = on.indexOf(g[0]); if (i >= 0) on.splice(i, 1); else on.push(g[0]); b.classList.toggle('on', i < 0); };
      });
    },
    select: function (parent, list, cur) {
      var s = el('select', 'sel', parent);
      list.forEach(function (x) { var o = el('option', '', s, x[1]); o.value = x[0]; if ((cur || '') === x[0]) o.selected = true; });
      return s;
    },
    field: function (parent, label, input) { var f = el('label', 'ffield', parent); el('span', 'hlab', f, label); f.appendChild(input); return input; },
    input: function (type, val) { var i = el('input', 'inp'); i.type = type; i.value = val == null ? '' : val; return i; },
    tryOn: function (anim, name, red, theme) {
      var d = Devices.cur();
      if (!d || !d.s) { UI.toast('Välj en TV som är kopplad för sök.', true); return; }
      Conn.send(d, 's', {t: 'festtry', anim: anim, name: name, red: !!red, theme: theme || ''}, {nocache: true}).catch(function () {});
      UI.toast('Visas på ' + d.name + ' i 20 sekunder.');
    },
    host: null,
    /** force: efter en egen ändring (annars ritas inget om medan något fält har fokus). */
    draw: function (host, force) {
      if (host) Fest.host = host;
      host = Fest.host;
      if (!host || !document.body.contains(host)) return;
      if (!force && document.activeElement && host.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) return;
      host.innerHTML = '';
      var c = Fest.cur(), p = System.panel('fest', 'Högtider och nedräkning', host);
      var lead = el('p', 'hint', p, 'Välj var varje dag och nedräkning ska synas. Listan sparas här i mobilen och skickas till TV:arna när de är anslutna; varje TV visar bara det som gäller den.');
      el('span', 'scope tv', lead, 'PÅVERKAR TV:ARNA');
      el('div', 'fsync', p).id = 'festSync';
      Fest.drawSync();

      // Nedräkningar
      el('h3', 'fh', p, 'Nedräkningar');
      if (!c.cd.length) el('p', 'hint', p, 'Inga nedräkningar.');
      c.cd.slice().sort(function (a, b) { return Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(b.y, b.m - 1, b.d); }).forEach(function (x) { Fest.cdRow(p, x); });
      var addCd = el('button', 'btn', p, '+ Ny nedräkning');
      addCd.onclick = function () {
        var t = new Date(now() + 30 * 86400000), x = {id: rid(6), label: 'Ny nedräkning', name: '', y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate(), before: 30, anim: 'sparkle', theme: '', where: ['hemma', 'kontor', 'kompis']};
        c.cd.push(x); Fest.open = 'cd:' + x.id; Fest.changed();
      };

      // Egna dagar
      el('h3', 'fh', p, 'Egna dagar');
      if (!c.own.length) el('p', 'hint', p, 'Inga egna dagar än. En egen dag går före högtiden samma datum.');
      c.own.slice().sort(function (a, b) { return a.m - b.m || a.d - b.d; }).forEach(function (x) { Fest.ownRow(p, x); });
      var addOwn = el('button', 'btn', p, '+ Ny dag');
      addOwn.onclick = function () {
        var t = new Date(), x = {id: rid(6), name: 'Ny dag', m: t.getMonth() + 1, d: t.getDate(), y: 0, red: false, anim: 'sparkle', theme: '', where: ['hemma', 'kontor', 'kompis']};
        c.own.push(x); Fest.open = 'own:' + x.id; Fest.changed();
      };

      // Högtiderna
      el('h3', 'fh', p, 'Högtider och temadagar');
      el('p', 'hint', p, 'De kommande tolv månaderna. Tryck på Hemma, Jobbet eller Kompisen för att slå av eller på dagen där.');
      Fest.upcoming().forEach(function (x) { Fest.holRow(p, x); });
      var rs = el('button', 'btn ghost wide', p, 'Återställ alla högtider');
      rs.onclick = function () { if (confirm('Visa alla högtider överallt med sina vanliga animationer igen? Nedräkningar och egna dagar finns kvar.')) { c.hol = {}; Fest.changed(); } };
    },
    drawSync: function () {
      var n = $('festSync'); if (!n) return; n.innerHTML = '';
      var c = Fest.doc;
      S.devices.forEach(function (d) {
        if (!d.s) return;
        var fr = Devices.live(d).fr, txt = typeof fr !== 'number' ? 'inte hörd av än' : !c || c.rev === 0 ? 'sina vanliga högtider' : fr >= c.rev ? 'uppdaterad' : 'får listan när den är ansluten';
        el('div', 'fsr' + (c && typeof fr === 'number' && fr >= c.rev ? ' ok' : ''), n, d.name + ': ' + txt);
      });
    },
    rowHead: function (p, key, title, sub, red) {
      var box = el('div', 'frow' + (Fest.open === key ? ' open' : ''), p), hd = el('div', 'fhd', box), l = el('div', 'lab', hd);
      var t = el('div', 'ft', l, title); if (red) t.classList.add('red');
      el('span', 's', l, sub);
      hd.onclick = function (ev) { if (ev.target.closest('.fchips')) return; Fest.open = Fest.open === key ? '' : key; Fest.draw(); };
      return {box: box, hd: hd};
    },
    cdRow: function (p, x) {
      var t0 = new Date(); t0.setHours(0, 0, 0, 0);
      var past = new Date(x.y, x.m - 1, x.d).getTime() < t0.getTime();
      var c = Fest.cur(), r = Fest.rowHead(p, 'cd:' + x.id, x.label, Fest.dateText(new Date(x.y, x.m - 1, x.d)) + ' ' + x.y + '  ·  ' + (past ? 'har varit' : 'syns ' + x.before + ' dagar innan') + '  ·  ' + Fest.whereText(x.where));
      if (Fest.open !== 'cd:' + x.id) return;
      var f = el('div', 'fform', r.box);
      var lab = Fest.field(f, 'Text i nedräkningen', Fest.input('text', x.label)); lab.maxLength = 40;
      var nm = Fest.field(f, 'Text på själva dagen', Fest.input('text', x.name)); nm.maxLength = 60; nm.placeholder = x.label + ' i dag!';
      var dt = Fest.field(f, 'Datum', Fest.input('date', Fest.isoDate(x.y, x.m, x.d)));
      var bf = Fest.field(f, 'Syns antal dagar innan', Fest.input('number', x.before)); bf.min = 0; bf.max = 365;
      var an = Fest.field(f, 'Animation på dagen', Fest.select(null, FEST_ANIMS, x.anim));
      var th = Fest.field(f, 'Färger på dagen', Fest.select(null, FEST_THEMES, x.theme));
      el('span', 'hlab', f, 'Visas');
      var where = x.where.slice(); Fest.toggles(f, where);
      var br = el('div', 'btnrow', f);
      var sv = el('button', 'btn pri', br, 'Spara');
      sv.onclick = function () {
        var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(dt.value);
        if (!lab.value.trim() || !m) { UI.toast('Skriv en text och välj ett datum.', true); return; }
        x.label = clip(lab.value.trim(), 40); x.name = clip(nm.value.trim(), 60); x.y = +m[1]; x.m = +m[2]; x.d = +m[3];
        x.before = Math.max(0, Math.min(365, Math.round(+bf.value) || 0)); x.anim = an.value; x.theme = th.value; x.where = where;
        Fest.open = ''; Fest.changed(); UI.toast('Sparat. Skickas till TV:arna.');
      };
      var tr = el('button', 'btn', br, 'Prova på TV:n'); tr.onclick = function () { Fest.tryOn(an.value, nm.value.trim() || lab.value.trim(), false, th.value); };
      var rm = el('button', 'btn danger', br, 'Ta bort');
      rm.onclick = function () { if (!confirm('Ta bort nedräkningen ' + x.label + '?')) return; c.cd = c.cd.filter(function (y) { return y !== x; }); Fest.open = ''; Fest.changed(); };
    },
    ownRow: function (p, x) {
      var c = Fest.cur(), r = Fest.rowHead(p, 'own:' + x.id, x.name, Fest.dateText(new Date(x.y || 2000, x.m - 1, x.d)) + (x.y ? ' ' + x.y : ' varje år') + '  ·  ' + Fest.whereText(x.where), x.red);
      if (Fest.open !== 'own:' + x.id) return;
      var f = el('div', 'fform', r.box);
      var nm = Fest.field(f, 'Namn', Fest.input('text', x.name)); nm.maxLength = 60;
      var yr = x.y || new Date().getFullYear(), dt = Fest.field(f, 'Datum', Fest.input('date', Fest.isoDate(yr, x.m, x.d)));
      var ev = el('label', 'fcheck', f), every = el('input', '', ev); every.type = 'checkbox'; every.checked = !x.y; ev.appendChild(document.createTextNode(' Varje år'));
      var rl = el('label', 'fcheck', f), red = el('input', '', rl); red.type = 'checkbox'; red.checked = !!x.red; rl.appendChild(document.createTextNode(' Röd dag'));
      var an = Fest.field(f, 'Animation', Fest.select(null, FEST_ANIMS, x.anim));
      var th = Fest.field(f, 'Färger', Fest.select(null, FEST_THEMES, x.theme));
      el('span', 'hlab', f, 'Visas');
      var where = x.where.slice(); Fest.toggles(f, where);
      var br = el('div', 'btnrow', f);
      var sv = el('button', 'btn pri', br, 'Spara');
      sv.onclick = function () {
        var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(dt.value);
        if (!nm.value.trim() || !m) { UI.toast('Skriv ett namn och välj ett datum.', true); return; }
        x.name = clip(nm.value.trim(), 60); x.m = +m[2]; x.d = +m[3]; x.y = every.checked ? 0 : +m[1]; x.red = red.checked; x.anim = an.value; x.theme = th.value; x.where = where;
        Fest.open = ''; Fest.changed(); UI.toast('Sparat. Skickas till TV:arna.');
      };
      var tr = el('button', 'btn', br, 'Prova på TV:n'); tr.onclick = function () { Fest.tryOn(an.value, nm.value.trim(), red.checked, th.value); };
      var rm = el('button', 'btn danger', br, 'Ta bort');
      rm.onclick = function () { if (!confirm('Ta bort ' + x.name + '?')) return; c.own = c.own.filter(function (y) { return y !== x; }); Fest.open = ''; Fest.changed(); };
    },
    holRow: function (p, x) {
      var c = Fest.cur(), o = c.hol[x.name] || {off: [], anim: '', theme: ''}, on = FEST_WHERE.map(function (g) { return g[0]; }).filter(function (g) { return o.off.indexOf(g) < 0; });
      var changed = o.anim || o.theme, sub = Fest.dateText(x.t) + (x.red ? '  ·  röd dag' : '') + (changed ? '  ·  ändrad' : '');
      var r = Fest.rowHead(p, 'hol:' + x.name, x.name, sub, x.red);
      Fest.chips(r.hd, on, function (n) {
        var off = FEST_WHERE.map(function (g) { return g[0]; }).filter(function (g) { return n.indexOf(g) < 0; });
        c.hol[x.name] = {off: off, anim: o.anim, theme: o.theme};
        if (!off.length && !o.anim && !o.theme) delete c.hol[x.name];
        Fest.changed();
      });
      if (Fest.open !== 'hol:' + x.name) return;
      var f = el('div', 'fform', r.box);
      var an = Fest.field(f, 'Animation', Fest.select(null, [['', 'Som vanligt']].concat(FEST_ANIMS), o.anim));
      var th = Fest.field(f, 'Färger', Fest.select(null, [['', 'Som vanligt']].concat(FEST_THEMES.slice(1)), o.theme));
      var br = el('div', 'btnrow', f);
      var sv = el('button', 'btn pri', br, 'Spara');
      sv.onclick = function () {
        c.hol[x.name] = {off: o.off, anim: an.value, theme: th.value};
        if (!o.off.length && !an.value && !th.value) delete c.hol[x.name];
        Fest.open = ''; Fest.changed(); UI.toast('Sparat. Skickas till TV:arna.');
      };
      var tr = el('button', 'btn', br, 'Prova på TV:n'); tr.onclick = function () { Fest.tryOn(an.value || x.anim, x.name, x.red, th.value || (an.value ? '' : x.theme)); };
      if (changed) { var rs = el('button', 'btn ghost', br, 'Som vanligt'); rs.onclick = function () { if (o.off.length) c.hol[x.name] = {off: o.off, anim: '', theme: ''}; else delete c.hol[x.name]; Fest.open = ''; Fest.changed(); }; }
    }
  };

  // MARK: - System

  var System = {
    box: null, snap: load('fmtv.snap', null), chosen: load('fmtv.sendTo', {}), asked: null, saved: [], sentText: '', tvp: null,
    focus: function (id) { setTimeout(function () { var n = $('sys-' + id); if (n) { n.scrollIntoView({behavior: 'smooth', block: 'start'}); if (n.tagName === 'DETAILS') n.open = true; } }, 60); },
    note: function (id, text, bad) { var n = $(id); if (!n) return; n.className = 'note' + (bad ? ' bad' : ' good'); n.textContent = text; },
    panel: function (id, title, parent) { var p = el('section', 'panel sect', parent || System.box); p.id = 'sys-' + id; tag(p, title); return p; },
    draw: function () {
      var b = System.box = $('sys');
      b.innerHTML = '';
      el('div', '', b).id = 'sysDevices';
      el('div', '', b).id = 'sysAdd';
      el('div', '', b).id = 'sysLook';
      el('div', '', b).id = 'sysTv';
      el('div', '', b).id = 'sysFest';
      el('div', '', b).id = 'sysInt';
      el('div', '', b).id = 'sysDiag';
      el('div', '', b).id = 'sysAbout';
      System.drawDevices(); System.drawAdd(); System.drawLook(); System.drawTv(); Fest.draw($('sysFest')); System.drawInt(); System.drawDiag(); System.drawAbout();
    },
    openDev: '',
    drawDevices: function () {
      var host = $('sysDevices');
      if (!host || document.activeElement && host.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return;
      host.innerHTML = '';
      var p = System.panel('devices', 'Enheter', host);
      el('span', 'n', p.firstChild, ' ' + S.devices.length);
      if (!S.devices.length) el('p', 'hint', p, 'Inga TV:ar är parkopplade än.');
      GROUPS.concat([['', 'UTAN GRUPP']]).forEach(function (g) {
        var list = S.devices.filter(function (d) { return (Devices.grpName(d.grp) ? d.grp : '') === g[0]; });
        if (!list.length) return;
        el('div', 'hint', p, g[1]).style.cssText = 'letter-spacing:.18em;font-size:11px;margin:12px 0 2px;color:rgb(var(--acc))';
        list.forEach(function (d) { System.devRow(p, d); });
      });
      var row = el('div', 'btnrow', p); row.style.marginTop = '10px';
      var re = el('button', 'btn', row, 'Återanslut alla');
      re.onclick = function () { Conn.open(true); S.devices.forEach(Conn.hello); UI.toast('Återansluter…'); };
    },
    devRow: function (p, d) {
      var st = Conn.devState(d), box = el('div', 'dev' + (System.openDev === d.id ? ' open' : ''), p), hd = el('div', 'hd', box);
      var star = el('button', 'star' + (d.fav ? ' on' : ''), hd); star.setAttribute('aria-label', 'Favorit');
      star.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.2L12 17.4 6.5 20.3l1-6.2L3 9.7l6.2-.9z"/></svg>';
      star.onclick = function () { d.fav = !d.fav; save(); System.drawDevices(); };
      var nm = el('div', 'nm', hd, d.name + (d === Devices.cur() ? '  ·  vald' : '') + (S.def === d.id ? '  ·  standard' : ''));
      var s = el('span', 's', nm);
      var c1 = el('span', 'chan' + (Conn.chState(d, 's') === 'ok' ? ' on' : ''), s, (d.s ? '● ' : '○ ') + 'SÖK');
      var c2 = el('span', 'chan' + (Conn.chState(d, 'r') === 'ok' ? ' on' : ''), s, (d.r ? '● ' : '○ ') + 'FJÄRR');
      c1.title = d.s ? 'Sök-kanalen' : 'Inte kopplad'; c2.title = d.r ? 'Fjärrkanalen' : 'Inte kopplad';
      s.appendChild(document.createTextNode(STATE_TEXT[st] + (d.platform ? ' · ' + d.platform : '')));
      el('span', 'dot ' + st, hd);
      nm.onclick = function () { System.openDev = System.openDev === d.id ? '' : d.id; System.drawDevices(); };
      var tools = el('div', 'tools', box);
      var use = el('button', 'btn pri', tools, 'Styr den här'); use.onclick = function () { UI.use(d); };
      var ren = el('button', 'btn', tools, 'Byt namn');
      ren.onclick = function () { var v = prompt('Namn på TV:n', d.name); if (v && v.trim()) { d.name = clip(v.trim(), 40); d.own = true; save(); UI.render(); System.drawDevices(); } };
      var sel = el('select', 'sel', tools);
      [['', 'Ingen grupp']].concat(GROUPS).forEach(function (g) { var o = el('option', '', sel, g[1]); o.value = g[0]; if ((d.grp || '') === g[0]) o.selected = true; });
      sel.onchange = function () { d.grp = sel.value; d.grpOwn = true; save(); UI.render(); setTimeout(System.drawDevices, 0); };
      var def = el('button', 'btn', tools, S.def === d.id ? 'Inte standard-TV' : 'Gör till standard-TV');
      def.onclick = function () { S.def = S.def === d.id ? '' : d.id; save(); System.drawDevices(); };
      var others = S.devices.filter(function (x) { return x !== d && (!x.s || !d.s) && (!x.r || !d.r); });
      if (others.length) {
        var mg = el('select', 'sel', tools), o0 = el('option', '', mg, 'Slå ihop med…'); o0.value = '';
        others.forEach(function (x) { var o = el('option', '', mg, x.name + (x.s ? ' (sök)' : ' (fjärr)')); o.value = x.id; });
        mg.onchange = function () { var x = Devices.byId(mg.value); if (x && confirm('Är ' + x.name + ' och ' + d.name + ' samma TV? De slås ihop till en.')) { Devices.merge(d, x); save(); Conn.open(true); Conn.hello(d); UI.render(); } System.drawDevices(); };
      }
      var rm = el('button', 'btn danger', tools, 'Ta bort parkopplingen');
      rm.onclick = function () {
        if (!confirm('Ta bort ' + d.name + ' från mobilen? TV:n påverkas inte. Den kan kopplas igen med QR-koden.')) return;
        Devices.remove(d); save(); Conn.open(true); Link.write(); Search.switched(); Saved.switched(); UI.render(); System.drawDevices();
      };
    },
    drawAdd: function () {
      var host = $('sysAdd'); host.innerHTML = '';
      var p = System.panel('add', 'Lägg till enhet', host);
      el('p', 'hint', p, 'På The Frame: tryck på Mobilen uppe till höger. På jobbets TV och kompisens projektor: knappen Mobilen. På alla TV:ar: Sök → Koppla mobilen. Skanna QR-koden med kameran, eller skriv kopplingskoden här:');
      Pair.form(p, function () { System.drawDevices(); });
      el('p', 'hint', p, 'Samma TV slås ihop om den kopplas två gånger. En länk från TV:n går också att klistra in i fältet.');
    },
    drawLook: function () {
      var host = $('sysLook'); if (!host) return; host.innerHTML = '';
      var p = System.panel('look', 'Utseende', host);
      function sw(label, sub, on, fn) {
        var r = el('div', 'row', p), l = el('div', 'lab', r, label); if (sub) el('span', 's', l, sub);
        var b = el('button', 'switch' + (on ? ' on' : ''), r); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.onclick = function () { fn(!on); Motion.apply(); Theme.apply(); System.drawLook(); };
      }
      var pk = Theme.pick();
      var r0 = el('div', 'row', p), l0 = el('div', 'lab', r0, 'Aktivt tema'); el('span', 's', l0, pk.t.name + ' · ' + pk.from);
      el('span', 'scope ph', l0, 'BARA MOBILEN');
      sw('Följ TV:ns tema', 'Utseende och färger följer den valda TV:n: Kontrollrum v4/v5, dagens tema och nattläget. Vid driftstörning blir appen röd', P.themeSync, function (v) { P.themeSync = v; save(); Theme.current = ''; });
      var r1 = el('div', 'row', p); el('div', 'lab', r1, 'Eget mobiltema');
      var s1 = el('select', 'sel', r1);
      Object.keys(THEMES).forEach(function (k) { var o = el('option', '', s1, THEMES[k].name); o.value = k; if (P.theme === k) o.selected = true; });
      s1.disabled = P.themeSync;
      s1.onchange = function () { P.theme = s1.value; save(); Theme.current = ''; Theme.apply(); System.drawLook(); };
      sw('Animationer', 'Roterande ringar och övergångar', P.anim, function (v) { P.anim = v; save(); });
      sw('Ljuseffekter', 'Glöd runt knappar och kärnan', P.glow, function (v) { P.glow = v; save(); });
      var r2 = el('div', 'row', p), l2 = el('div', 'lab', r2, 'Reducerad rörelse'); el('span', 's', l2, Motion.mq && Motion.mq.matches ? 'Systemet: på' : 'Systemet: av');
      var s2 = el('select', 'sel', r2);
      [['system', 'Följ systemet'], ['on', 'Alltid'], ['off', 'Aldrig']].forEach(function (x) { var o = el('option', '', s2, x[1]); o.value = x[0]; if (P.calm === x[0]) o.selected = true; });
      s2.onchange = function () { P.calm = s2.value; save(); Motion.apply(); Orti.kick(); };
      sw('Haptisk återkoppling', navigator.vibrate ? 'Korta vibrationer vid knapptryck' : 'Stöds inte av den här webbläsaren (t.ex. Safari på iPhone)', P.haptics && !!navigator.vibrate, function (v) { P.haptics = v; save(); });
    },
    /** TV-inställningar: det som ändras på TV:n. Kräver TV-koden med tvprefs/settv; utan den bara "Samma inställningar". */
    drawTv: function () {
      var host = $('sysTv'); if (!host) return; host.innerHTML = '';
      var d = Devices.cur(), p = System.panel('tv', 'TV-inställningar', host);
      if (!d || !d.s) { el('p', 'hint', p, 'Kräver att den valda TV:n är kopplad för sök.'); return; }
      var lead = el('p', 'hint', p, 'Ändringarna här påverkar ' + d.name + ', inte mobilen. Free My TV startar om på TV:n när en ändring tas emot.');
      el('span', 'scope tv', lead, 'PÅVERKAR TV:N');
      var t = System.tvp && System.tvp.dev === d.id ? System.tvp : null;
      if (!t) {
        var b = el('button', 'btn wide', p, 'Hämta inställningarna från ' + d.name);
        var n = el('div', 'note', p); n.id = 'tvpNote';
        b.onclick = function () {
          System.note('tvpNote', 'Frågar ' + d.name + '…');
          Conn.send(d, 's', {t: 'tvprefs'}, {nocache: true}).catch(function () {});
          setTimeout(function () { if (!System.tvp || System.tvp.dev !== d.id) System.note('tvpNote', d.name + ' svarade inte på frågan. Antingen är Free My TV inte öppen, eller så har TV:n inte fått TV-uppdateringen för O.R.T.I. Connect än (då finns bara "Samma inställningar på alla TV:ar" nedan).', true); }, 9000);
        };
      } else {
        TVPREFS.forEach(function (x) {
          if (x.need && !(t.opts && t.opts[x.need])) return;
          var opts = x.dyn ? t.opts[x.dyn] : x.k === 'saver' && t.opts && Array.isArray(t.opts.saver) ? x.o.filter(function (o) { return t.opts.saver.indexOf(o[0]) >= 0; }) : x.o;
          var r = el('div', 'row', p), l = el('div', 'lab', r, x.n); if (x.s) el('span', 's', l, x.s);
          var sel = el('select', 'sel', r), cur = t.p[x.k];
          opts.forEach(function (o) { var op = el('option', '', sel, o[1]); op.value = JSON.stringify(o[0]); if (JSON.stringify(cur) === op.value) op.selected = true; });
          sel.onchange = function () {
            var v = JSON.parse(sel.value);
            System.note('tvpNote2', 'Skickar till ' + d.name + '…');
            Conn.send(d, 's', {t: 'settv', k: x.k, v: v}, {nocache: true}).then(function () { t.p[x.k] = v; }, function () {});
          };
        });
        var n2 = el('div', 'note', p); n2.id = 'tvpNote2';
        el('div', 'hint', p, 'Hämtat ' + ago(t.at) + '. Ändringar som görs med TV:ns fjärrkontroll syns här när du hämtar igen.');
        var again = el('button', 'btn', p, 'Hämta igen'); again.onclick = function () { System.tvp = null; System.drawTv(); };
      }
      System.drawSync(p);
    },
    gotTvPrefs: function (d, o) {
      if (!o.p || typeof o.p !== 'object') return;
      var p = {};
      TVPREFS.forEach(function (x) { if (o.p.hasOwnProperty(x.k)) p[x.k] = o.p[x.k]; });
      System.tvp = {dev: d.id, at: now(), p: p, opts: o.opts && typeof o.opts === 'object' ? o.opts : {}};
      if (UI.tab === 'system') System.drawTv();
    },
    // Samma inställningar på alla TV:ar (från den gamla söksidan, oförändrat i sak: getprefs/setprefs i tv/search.js)
    drawSync: function (p) {
      var det = el('details', 'sum', p), sum = el('summary', '', det, 'Samma inställningar på alla TV:ar');
      det.id = 'sys-sync';
      el('p', 'hint', det, 'Hämta inställningarna från en TV (TMDB-nyckel, IPTV-länk, Claude, Plex, Stremio och hemskärmen) och skicka dem till de andra. Favoritapparna följer bara med mellan TV:ar av samma sort. En TV som är avstängd får dem när Free My TV startar (inom 12 timmar; ntfy.sh håller dem så länge).');
      var list = el('div', '', det), d = Devices.cur(), snap = System.snap;
      S.devices.filter(function (x) { return x.s; }).forEach(function (t) {
        var row = el('label', 'tvrow', list), c = el('input', '', row); c.type = 'checkbox';
        var source = snap && snap.topic === t.s;
        c.checked = !source && System.chosen[t.s] !== false; c.disabled = !!source;
        c.onchange = function () { System.chosen[t.s] = c.checked; keep('fmtv.sendTo', System.chosen); System.drawSnap(); };
        var n = el('span', 'n', row, t.name);
        el('span', 'hint', n, source ? '  ·  inställningarna kommer härifrån' : '');
        el('span', 'dot ' + Conn.devState(t), row);
      });
      var row = el('div', 'btnrow', det); row.style.marginTop = '8px';
      var f = el('button', 'btn', row, 'Hämta från ' + (d ? d.name : 'TV:n'));
      var push = el('button', 'btn pri', row, 'Skicka till de valda'); push.id = 'syncPush';
      el('div', 'snap', det).id = 'syncSnap';
      f.onclick = function () {
        if (!d || !d.s) return;
        System.asked = d.s;
        System.drawSnap('Frågar ' + d.name + '…');
        Conn.send(d, 's', {t: 'getprefs'}, {nocache: true}).catch(function () {});
        setTimeout(function () { if (System.asked === d.s) { System.asked = null; System.drawSnap(d.name + ' svarade inte. Free My TV behöver vara öppen där.'); } }, 10000);
      };
      push.onclick = function () {
        var to = System.targets();
        if (!System.snap || !to.length) return;
        var s = JSON.parse(JSON.stringify(System.snap.s)), from = Devices.byTopic(System.snap.topic);
        s.at = now(); s.from = from ? from.name : 'en annan TV';
        push.disabled = true; System.saved = []; System.sentText = '';
        System.drawSnap('Skickar…');
        Promise.all(to.map(function (t) { return Conn.send(t, 's', {t: 'setprefs', s: s}).then(function () { return t.name; }, function () { return null; }); })).then(function (names) {
          var ok = names.filter(Boolean);
          System.drawSnap(System.sentText = ok.length ? 'Skickat till ' + ok.join(' och ') + '. En TV med Free My TV öppen tar dem direkt och startar om; en som är avstängd får dem när Free My TV startar (inom 12 timmar).' : 'Det gick inte att skicka. Har mobilen internet?');
        });
      };
      System.drawSnap();
    },
    targets: function () { return S.devices.filter(function (t) { return t.s && (!System.snap || t.s !== System.snap.topic) && System.chosen[t.s] !== false; }); },
    gotSnap: function (d, s) {
      if (!s || s.v !== 1 || System.asked !== d.s) return;
      System.asked = null; System.saved = []; System.sentText = '';
      System.snap = {topic: d.s, s: s};
      keep('fmtv.snap', System.snap);
      if (UI.tab === 'system') { System.drawTv(); var det = $('sys-sync'); if (det) det.open = true; System.drawSnap('Välj TV:arna och tryck Skicka.'); }
    },
    savedOn: function (line) { System.saved.push(clip(line, 200)); System.drawSnap(System.sentText); },
    drawSnap: function (text) {
      var b = $('syncSnap'), push = $('syncPush');
      if (!b) return;
      if (push) push.disabled = !System.snap || !System.targets().length;
      b.innerHTML = '';
      var snap = System.snap;
      if (!snap && !text) { b.hidden = true; return; }
      b.hidden = false;
      if (snap) {
        var s = snap.s, p = s.prefs || {}, have = [], from = Devices.byTopic(snap.topic);
        if (p.tmdbKey) have.push('TMDB-nyckel');
        if (p.iptv) have.push('IPTV-länk');
        if (s.claude) have.push('Claude');
        if (s.plex) have.push('Plex');
        if (s.stremio) have.push('Stremio');
        have.push('hemskärmen' + (p.shelf ? ' med ' + p.shelf.length + ' favoritappar' : ''));
        el('div', '', b, 'Från ' + (from ? from.name : 'en TV') + ', hämtad ' + ago(s.at) + ': ' + have.join(', ') + '.');
      }
      if (text) el('div', 'hint', b, text);
      System.saved.forEach(function (line) { el('div', '', b, '✓ ' + line); });
    },
    drawInt: function () {
      var host = $('sysInt'); if (!host) return; host.innerHTML = '';
      var d = Devices.cur(), p = System.panel('int', 'Integrationer', host);
      if (!d) { el('p', 'hint', p, 'Välj en TV först.'); return; }
      el('p', 'hint', p, 'Nycklarna skickas direkt till ' + d.name + ' (utan att ntfy.sh sparar dem) och finns bara där, aldrig i mobilen eller på GitHub.');
      function stat(name, sub, val) { var r = el('div', 'row', p), l = el('div', 'lab', r, name); if (sub) el('span', 's', l, sub); el('span', 'hint', r, val); return r; }
      function form(id, ph, go, sub) {
        var det = el('details', 'sum', p); el('summary', '', det, sub);
        var f = el('form', 'field', det), i = el('input', 'inp', f); i.placeholder = ph; i.autocomplete = 'off'; i.autocapitalize = 'off'; i.spellcheck = false;
        el('button', 'btn pri', f, 'Skicka'); el('div', 'note', det).id = id;
        f.onsubmit = function (e) { e.preventDefault(); var v = i.value.replace(/\s+/g, ''); if (go(v, id)) i.value = ''; };
        return det;
      }
      var yes = function (v) { return v === true ? 'Inlagd' : v === false ? 'Saknas' : 'Okänt'; };
      // TMDB
      stat('TMDB', 'Filmtips, affischer och sök', d.r ? yes(d.caps.tmdb) : 'Okänt');
      if (d.r) form('tmdbNote', 'TMDB-nyckel (API Key)', function (v, id) { if (!v) return false; System.note(id, 'Skickar till ' + d.name + '…'); Conn.send(d, 'r', {t: 'tmdb', v: v}, {nocache: true}).catch(function () {}); return true; }, 'Skicka TMDB-nyckel');
      else el('p', 'hint', p, 'TMDB-nyckeln skrivs in på TV:n (Hemskärm → TMDB-nyckel) eller via fjärrkanalen.');
      // IPTV
      stat('IPTV', 'M3U-länk eller Xtream-inloggning', 'Ställs in på TV:n');
      if (d.s) form('iptvNote', 'http://…/get.php?username=…', function (v, id) {
        if (!/^https?:\/\/[^\s\/]+/i.test(v)) { System.note(id, 'Länken ska börja med http:// eller https://.', true); return false; }
        System.note(id, 'Skickat till ' + d.name + '. Svaret syns under Sök.'); Conn.send(d, 's', {t: 'iptv', link: v}, {nocache: true}).catch(function () {}); return true;
      }, 'Skicka IPTV-länk');
      // Claude
      stat('Claude', 'Fria önskemål i sök' + (d.caps.orti ? ' och O.R.T.I.:s fria svar' : ''), d.s ? yes(d.caps.claude) : 'Okänt');
      if (d.s) form('claudeNote', 'sk-ant-…', function (v, id) {
        if (!/^sk-ant-/.test(v)) { System.note(id, 'Det ser inte ut som en Claude-nyckel.', true); return false; }
        System.note(id, 'Nyckeln skickades till ' + d.name + '. Svaret syns under Sök.'); Conn.send(d, 's', {t: 'key', claude: v}, {nocache: true}).catch(function () {}); return true;
      }, 'Skicka Claude-nyckel');
      // Home Assistant (Command Center Hemma): adressen och en långlivad åtkomsttoken, skickas bara till TV:n
      if (d.r && d.caps.hass !== undefined) {
        var hs = d.caps.hass, hsTxt = hs === 'ok' ? 'Ansluten' : hs === 'auth' ? 'Fel token' : hs === 'error' ? 'Ingen kontakt' : hs === 'connecting' ? 'Ansluter' : 'Inte kopplad';
        stat('Home Assistant', 'Husets läge i Command Center', hsTxt);
        var hdet = el('details', 'sum', p); el('summary', '', hdet, 'Koppla Home Assistant');
        el('p', 'hint', hdet, 'Adressen till Home Assistant i hemnätet och en långlivad åtkomsttoken (Home Assistant → din profil → Säkerhet → Långlivade åtkomsttokens).');
        var hf = el('form', 'field', hdet), hu = el('input', 'inp', hf), ht = el('input', 'inp', hf);
        hu.placeholder = 'http://192.168.1.8'; ht.placeholder = 'Token (eyJ…)'; ht.type = 'password';
        [hu, ht].forEach(function (i) { i.autocomplete = 'off'; i.autocapitalize = 'off'; i.spellcheck = false; });
        el('button', 'btn pri', hf, 'Skicka'); el('div', 'note', hdet).id = 'hassNote';
        hf.onsubmit = function (e) {
          e.preventDefault();
          var u = hu.value.replace(/\s+/g, ''), t = ht.value.replace(/\s+/g, '');
          if (!/^https?:\/\/[^\/\s]+/i.test(u)) { System.note('hassNote', 'Adressen ska börja med http://', true); return; }
          if (!t && hs === 'off') { System.note('hassNote', 'Token saknas.', true); return; }
          System.note('hassNote', 'Skickar till ' + d.name + '…');
          Conn.send(d, 'r', {t: 'hass', url: u, token: t}, {nocache: true}).catch(function () {});
          ht.value = '';
        };
      }
      stat('Plex', 'Kopplas på TV:n: Sök → Koppla Plex, sedan plex.tv/link', d.s ? (d.caps.plex === true ? 'Kopplad' : d.caps.plex === false ? 'Inte kopplad' : 'Okänt') : 'Okänt');
      stat('Stremio', 'Kopplas på TV:n med en kod på link.stremio.com', 'På TV:n');
      if (d.caps.orti && d.r) {
        stat('Azure (rösten Mattias)', 'Valfritt för O.R.T.I.', 'På TV:n');
        var det = form('azureNote', 'Azure-nyckel', function (v, id) {
          if (!v) return false; System.note(id, 'Skickar till ' + d.name + '…');
          Conn.send(d, 'r', {t: 'azure', v: v, r: det.querySelector('select').value}, {nocache: true}).catch(function () {}); return true;
        }, 'Skicka Azure-nyckel');
        var sel = el('select', 'sel', det); sel.style.marginTop = '8px';
        [['swedencentral', 'Sweden Central'], ['northeurope', 'North Europe'], ['westeurope', 'West Europe']].forEach(function (x) { el('option', '', sel, x[1]).value = x[0]; });
      }
      // Fish Audio: bara när TV:n har Fish-delen (jobbets TV). Raden kommer från proxy/fish/satt-upp.command.
      if (d.caps.fish !== undefined && d.r) {
        stat('Fish Audio (O.R.T.I.:s röst)', 'Serverraden adress#enhetsnyckel och röst-ID', d.caps.fish ? 'Inställd' : 'Saknas');
        var fd = form('fishNote', 'https://….workers.dev#enhetsnyckel', function (v, id) {
          var vid = fd.querySelector('.fishvid').value.replace(/\s+/g, '');
          if (v && !/^https:\/\/[^\s#]+#[A-Za-z0-9._~-]{16,}$/.test(v)) { System.note(id, 'Raden ska vara https://…, ett # och enhetsnyckeln.', true); return false; }
          if (vid && !/^[A-Za-z0-9_-]{8,64}$/.test(vid)) { System.note(id, 'Röst-ID:t ser inte rätt ut (32 tecken från fish.audio).', true); return false; }
          if (!v && !vid) return false;
          System.note(id, 'Skickar till ' + d.name + '…');
          Conn.send(d, 'r', {t: 'fish', v: v, id: vid}, {nocache: true}).catch(function () {});
          fd.querySelector('.fishvid').value = '';
          return true;
        }, 'Skicka Fish Audio');
        var vi = el('input', 'inp fishvid', fd); vi.placeholder = 'Röst-ID (valfritt)'; vi.autocomplete = 'off'; vi.autocapitalize = 'off'; vi.spellcheck = false; vi.style.marginTop = '8px';
        el('p', 'hint', fd, 'Fish-nyckeln skickas aldrig hit: den ligger bara på din server.');
      }
      tag(p, 'AI och röst').style.marginTop = '16px';
      AI.list.forEach(function (x) { stat(x.name, 'Aktiv leverantör', x.ready(d) ? 'Tillgänglig' : 'Inte på den här TV:n'); });
      AI.planned.forEach(function (x) { stat(x[0], x[1], 'Inte aktiverat'); });
    },
    drawDiag: function () {
      var host = $('sysDiag'); if (!host) return; host.innerHTML = '';
      var p = System.panel('diag', 'Diagnostik', host), d = Devices.cur(), dl = el('dl', 'kv', p);
      function kv(k, v) { el('dt', '', dl, k); el('dd', '', dl, v); }
      kv('Appversion', VERSION + ' (' + BUILD + ')');
      kv('Koden', window.ORTI_LOADER ? (ORTI_LOADER.commit === 'lokal' ? 'Lokal kopia (GitHub gick inte att nå)' : 'Senaste från GitHub · ' + ORTI_LOADER.commit) : 'Gammal hemskärmsapp: öppna appen igen');
      kv('Nätet', navigator.onLine ? 'Online' : 'Offline');
      kv('ntfy-anslutning', {open: 'Öppen', connecting: 'Ansluter', reconnecting: 'Återansluter', offline: 'Offline', idle: 'Ingen TV', error: 'Fel'}[Conn.state] || Conn.state);
      kv('Relä', relayName(RELAY) + (RELAYS.length > 1 ? ' (reserv: ' + RELAYS.slice(1).map(relayName).join(', ') + ')' : ''));
      kv('Hemskärmsläge', standalone() ? 'Ja (installerad)' : 'Nej (webbläsare)');
      S.devices.forEach(function (x) {
        kv(x.name, STATE_TEXT[Conn.devState(x)] + ' · via ' + relayName(Conn.relayFor(x)) + ' · sök ' + (x.s ? ago(x.last.s) : '–') + ' · fjärr ' + (x.r ? ago(x.last.r) : '–'));
      });
      if (d) kv('Senast skickat till ' + d.name, ago(d.sentAt));
      var row = el('div', 'btnrow', p); row.style.marginTop = '10px';
      var re = el('button', 'btn', row, 'Återanslut'); re.onclick = function () { Conn.open(true); if (d) Conn.hello(d); UI.toast('Återansluter…'); };
      var ex = el('button', 'btn', row, 'Exportera diagnostik'); ex.onclick = System.export;
      el('div', 'errlog', p, Diag.errs.length ? Diag.errs.join('\n') : 'Inga fel loggade i den här sessionen.');
    },
    /** Diagnostiken utan ämnen och nycklar: kan delas utan att någon kan styra TV:arna. */
    export: function () {
      var x = {app: 'O.R.T.I. Connect', version: VERSION, build: BUILD, at: new Date().toISOString(), ua: navigator.userAgent, online: navigator.onLine, standalone: standalone(),
        relay: RELAY.replace(/^https?:\/\//, ''), conn: Conn.state, errors: Diag.errs,
        devices: S.devices.map(function (d) { return {name: d.name, grp: d.grp, platform: d.platform, search: mask(d.s), remote: mask(d.r), state: Conn.devState(d), lastSearch: d.last.s ? new Date(d.last.s).toISOString() : null, lastRemote: d.last.r ? new Date(d.last.r).toISOString() : null, caps: {orti: !!d.caps.orti, tmdb: d.caps.tmdb, claude: d.caps.claude, plex: d.caps.plex, keys: d.caps.keys || null}, status: d.lastStatus || null}; })};
      var text = JSON.stringify(x, null, 2);
      if (navigator.share) { navigator.share({title: 'O.R.T.I. Connect diagnostik', text: text}).catch(function () {}); return; }
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { UI.toast('Diagnostiken är kopierad (utan ämnen och nycklar).'); }, function () { UI.toast('Kunde inte kopiera.', true); });
    },
    drawAbout: function () {
      var host = $('sysAbout'); if (!host) return; host.innerHTML = '';
      var p = System.panel('about', 'Om O.R.T.I.', host), dl = el('dl', 'kv', p);
      function kv(k, v) { el('dt', '', dl, k); el('dd', '', dl, v); }
      kv('Version', 'O.R.T.I. Connect ' + VERSION);
      kv('Byggd', BUILD);
      kv('TV:ar', String(S.devices.length));
      kv('Taligenkänning', SR ? 'Finns' : 'Saknas (använd tangentbordets mikrofon)');
      kv('Uppläsning i mobilen', window.speechSynthesis ? 'Finns' : 'Saknas');
      var det = el('details', 'sum', p); el('summary', '', det, 'Ändringslogg');
      CHANGELOG.forEach(function (c) { el('p', 'hint', det, c); });
      var inst = el('details', 'sum', p); inst.id = 'sys-install'; el('summary', '', inst, 'Installera på hemskärmen');
      el('p', 'hint', inst, 'iPhone (Safari): tryck Dela → Lägg till på hemskärmen. Android (Chrome): menyn ⋮ → Installera app / Lägg till på startskärmen. Mac (Safari): Arkiv → Lägg till i Dock; Mac (Chrome): installationsikonen i adressfältet.');
      el('p', 'hint', inst, 'Appen på hemskärmen eller i Dock har egen lagring. Tryck först på knappen nedan, så följer alla dina TV:ar med i adressen, och lägg sedan till sidan direkt.');
      var b = el('button', 'btn wide', inst, 'Förbered: ta med alla TV:ar');
      b.onclick = function () {
        try { history.replaceState(null, '', location.pathname + location.search + Link.hashFor(Devices.cur()) + '&k=' + Link.pack()); } catch (e) {}
        UI.toast('Klart. Lägg till på hemskärmen nu.');
      };
      el('p', 'hint', inst, 'Adressen innehåller då TV:arnas parkopplingar: dela den inte med någon.');
    }
  };
  var TVPREFS = [
    {k: 'h4night', n: 'Nattläge i kontrollrummet', s: '22–07, svagare och lugnare', o: [['auto', 'Auto 22–07'], ['off', 'Av']]},
    {k: 'saver', n: 'Skärmsläckare', o: [['photos', 'Bilder'], ['clock', 'Klocka'], ['orti', 'O.R.T.I.'], ['neural', 'O.R.T.I. – Neural Intelligence'], ['barca', 'O.R.T.I. – Barça'], ['hud', 'Kontrollrum'], ['atom', 'O.R.T.I. – Kärnan'], ['info', 'Infotavlan'], ['hem', 'O.R.T.I. – Command Center'],
      ['levande', 'Levande kärna'], ['horisont', 'Lugn horisont'], ['matchkvall', 'Matchkväll'], ['instrument', 'Instrument']]},
    // Utseendet från My TV på webben (TV:arna hemma, sedan 2026-12-05): temana kommer från TV:n (opts.tema)
    {k: 'tema', n: 'Färgtema', s: 'Samma teman som My TV på webben, i Kontrollrum v4/v5', need: 'tema', dyn: 'tema'},
    {k: 'temaLage', n: 'Färgtemats läge', need: 'tema', o: [['dark', 'Mörkt'], ['light', 'Ljust'], ['tema', 'Temats eget'], ['dygn', 'Följ dygnet']]},
    {k: 'intro', n: 'Intro', need: 'intro', o: [['video', 'Originalet (videon)'], ['karnan', 'Kärnan vaknar'], ['glas', 'Glas och ljus'], ['fart', 'Full fart']]},
    {k: 'introNar', n: 'Visa introt', need: 'intro', o: [['varje', 'Varje start'], ['forsta', 'Bara första gången'], ['aldrig', 'Aldrig']]},
    {k: 'saverAfter', n: 'Skärmsläckare efter', o: [[2, '2 min'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [30, '30 min']]},
    {k: 'o3.panels', n: 'Informationspaneler', s: 'I O.R.T.I.-skärmsläckaren', o: [[true, 'På'], [false, 'Av']]},
    {k: 'holidays', n: 'Automatiska teman', s: 'Högtider och temadagar (festive.js)', o: [[true, 'På'], [false, 'Av']]},
    {k: 'theme', n: 'Ljust/mörkt', o: [['auto', 'Automatiskt'], ['light', 'Ljust'], ['dark', 'Mörkt']]},
    {k: 'dim', n: 'Dämpning', o: [['off', 'Av'], ['low', 'Låg'], ['medium', 'Mellan'], ['high', 'Hög'], ['auto', 'Automatisk']]},
    {k: 'weatherBg', n: 'Väderbakgrund', o: [[true, 'På'], [false, 'Av']]},
    {k: 'barca', n: 'Barça-rutan', o: [[true, 'På'], [false, 'Av']]}
  ];
  var CHANGELOG = [
    '1.7.1 (2026-12-18): Introt följer agenten: med jobbets TV visas S.E.L.M.A:s intro, annars O.R.T.I.:s.',
    '1.7.0 (2026-12-15): O.R.T.I. hemma, S.E.L.M.A på jobbet. Agenten väljs av sig själv efter TV:n: jobbets TV (gruppen KONTOR) svarar som S.E.L.M.A, annars O.R.T.I. Inget eget val längre.',
    '1.6.9 (2026-12-15): Fliken O.R.T.I. har en agentväljare: prata med O.R.T.I. eller SELMA (Samordning, Effektivisering, Logistik, Materialflöden och Analys), som svarar på svenska om verksamhetsstöd, logistik och analys. Svaret visar vem som svarade. SELMA finns på jobbets TV när den har fått uppdateringen.',
    '1.6.8 (2026-12-05): System → TV-inställningar för TV:arna hemma: välj tema (samma 22 teman som My TV på webben) och färgläge, introt (originalet, Kärnan vaknar, Glas och ljus, Full fart) och när det visas, och de nya skärmsläckarna Levande kärna, Lugn horisont, Matchkväll och Instrument.',
    '1.6.7 (2026-12-03): Fungerar med många TV:ar och på flera enheter samtidigt (dator, iPad, mobil): lyssnaren delas upp i grupper om 8 ämnen, som reläet kräver. Svarar inte: frågar igen var 20:e sekund. Jobbets skärmsläckare stängs inte längre av att appen öppnas.',
    '1.6.6 (2026-12-03): Office → Kodlås: välj en knappföljd som jobbets TV frågar efter i Off Duty, lås och lås upp härifrån, och få en notis när någon slår fel kod.',
    '1.6.5 (2026-12-02): System → Högtider och nedräkning: slå av och på varje högtid, byt animation och färger, lägg till egna dagar och ändra nedräkningarna, och välj för varje sak om den ska synas hemma, på jobbet eller hos kompisen. Prova en animation på TV:n i 20 sekunder.',
    '1.6.4 (2026-12-02): Mobilteman som TV:ns utseenden (Kontrollrum v4 och v5), som följs med Följ TV:ns tema. Appen blir röd vid en driftstörning på jobbets TV. Skärmsläckaren Command Center går att ställa in under Office.',
    '1.6.3 (2026-12-02): Office → Årshjul · HUL (jobbets TV): ändra HUL-ärenden och årshjulets aktiviteter, lägg till och ta bort, och välj vilka ärenden TV:n visar. Visa hela årshjulet på TV:n.',
    '1.6.2 (2026-12-01): Prata med O.R.T.I.: när mikrofonen är på visar jobbets TV LYSSNAR, och kärnan där följer din röst (bara nivån skickas, aldrig ljud).',
    '1.6.1 (2026-12-01): Utseendet Kontrollrum v5 (v4 med O.R.T.I.:s logga, atomen) går att välja för TV:arna hemma.',
    '1.6.0 (2026-12-01): Appen uppdaterar sig själv: hemskärmsappen hämtar alltid senaste versionen när den öppnas, så du behöver aldrig lägga till den igen och kopplingarna ligger kvar. System → Diagnostik → Koden visar vilken version som laddades.',
    '1.5.1 (2026-12-01): ntfy.sh som reserv: når en TV inte den egna servern (The Frame) går kopplingen, fjärren och sök via ntfy.sh i stället. System → Diagnostik visar vilket relä varje TV går via.',
    '1.5.0 (2026-12-01): Home Assistant kopplas till TV:arna hemma (System → Integrationer), och de nya skärmsläckarna O.R.T.I. – Kärnan och Command Center går att välja.',
    '1.4.0 (2026-12-01): O.R.T.I.:s nya identitet: emblemet (atomen) som appikon och i appen, och paletten isblått, stålblått och champagneguld.',
    '1.3.3 (2026-12-01): Använder din egen meddelandeserver (orti-relay) i stället för ntfy.sh, även på mobiler som sparat förra versionen.',
    '1.3.2 (2026-12-01): Kopplingskoden säger till när ntfy.sh:s gratiskvot är slut på nätet.',
    '1.3.1 (2026-12-01): Kopplingskoden frågar TV:n igen var fjärde sekund, så en TV som just tappat nätet hinner svara.',
    '1.3.0 (2026-12-01): Datorläge för Mac (och surfplatta på bredden): menyn till vänster, flikarna bredvid varandra, sökresultaten i två spalter, styr TV:n med Macens piltangenter, Enter och ⌫/Esc, ⌘1–5 byter flik. Lägg till i Dock från Safari.',
    '1.2.1 (2026-11-30): Fish Audio under System → Integrationer för jobbets TV: skicka serverraden och röst-ID:t, TV:n provar servern och säger en testreplik.',
    '1.1.0 (2026-11-30): Skanna QR-koden på TV:n direkt i appen (kameraknappen uppe till vänster om kugghjulet, och i Lägg till enhet). Kopplingskoden från fönstret Mobilen på The Frame.',
    '1.0.0 (2026-11-30): O.R.T.I. Connect. Söksidan och fjärrkontrollen i en app med fem flikar och en gemensam TV-väljare; TV-grupper, favoriter och standard-TV; cirkulär fjärr, touchpad och tangentbord; O.R.T.I.-kärnan med lägen och mikrofonnivå; Titta senare som affischer; TV-inställningar, integrationer och diagnostik; temat följer TV:n; installerbar på hemskärmen. Nycklar skickas utan att ntfy.sh sparar dem.'
  ];
  function standalone() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }

  // MARK: - Layout: toppanelens höjd, tangentbordet

  // Datorläget (Mac, surfplatta på bredden, ≥ 960 punkter): toppanelen och flikarna blir en meny till vänster (connect.css).
  var DESK = window.matchMedia ? matchMedia('(min-width: 960px)') : null;
  function desk() { return !!(DESK && DESK.matches); }
  function layout() {
    var h = $('top').getBoundingClientRect().height;
    document.querySelector('main').style.top = desk() ? '' : h + 'px';
    document.documentElement.style.setProperty('--navtop', Math.round(h) + 'px');
    document.body.classList.toggle('desk', desk());
  }
  if (DESK && DESK.addEventListener) DESK.addEventListener('change', layout);
  if (window.ResizeObserver) new ResizeObserver(layout).observe($('top'));
  window.addEventListener('resize', layout);
  if (window.visualViewport) {
    var vv = window.visualViewport;
    vv.addEventListener('resize', function () {
      var open = vv.height < window.innerHeight - 140;
      document.body.classList.toggle('kbd', open);
      document.querySelector('main').style.bottom = open ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) + 'px' : '';
      $('nav').style.display = open ? 'none' : '';
    });
  }

  // MARK: - Tangentbordet (Mac och andra datorer): styr den valda TV:n utan att klicka

  var KEYMAP = {ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'ok', Backspace: 'back', Escape: 'back'};
  var lastKeyAt = 0;
  document.addEventListener('keydown', function (e) {
    var t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && /^[1-5]$/.test(e.key)) { e.preventDefault(); UI.show(TABS[+e.key - 1]); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;   // Macens egna kortkommandon (⌘R, ⌘W …) får vara
    if (typing) { if (e.key === 'Escape') t.blur(); return; }
    if (document.querySelector('.scan')) { if (e.key === 'Escape') Scan.close(); return; }
    if ($('sheet').classList.contains('on')) { if (e.key === 'Escape') Sheet.close(); return; }
    if (e.key === '/') { e.preventDefault(); UI.show('sok'); setTimeout(function () { $('q').focus(); }, 50); return; }
    if (UI.tab !== 'kontroll') return;
    var d = Devices.cur(), k = KEYMAP[e.key];
    if (e.key === ' ' && Remote.has(d, 'playpause')) k = 'playpause';
    if (!k || !Remote.canRemote(d)) return;
    e.preventDefault();   // också Enter på en knapp med fokus: tangenten går till TV:n, inte till knappen
    var now = Date.now();
    if (e.repeat && now - lastKeyAt < 180) return;   // håll inne en pil: ungefär fem steg i sekunden
    lastKeyAt = now;
    Remote.key(k);
  });

  // MARK: - Start

  $('nav').onclick = function (e) { var b = e.target.closest && e.target.closest('button[data-tab]'); if (b) UI.show(b.getAttribute('data-tab')); };
  $('gear').onclick = function () { UI.show('system'); };
  $('scanBtn').onclick = function () { Scan.open(); };
  $('tvpick').onclick = Sheet.open;
  $('scrim').onclick = Sheet.close;
  Remote.bind(); Search.bind(); Orti.bind(); Agent.bind(); Saved.bind();
  Motion.apply();
  Theme.current = ''; Theme.apply();
  layout();
  UI.show(tab0 || P.tab || 'kontroll', true);
  Link.write();
  Search.draw();
  Orti.setState('standby', '');
  Conn.open();
  if (!Conn.es) UI.render();

  window.addEventListener('online', function () { Conn.open(true); UI.render(); });
  window.addEventListener('offline', function () { Conn.state = 'offline'; UI.render(); });
  document.addEventListener('visibilitychange', function () {
    document.body.classList.toggle('paused', document.hidden);
    if (document.hidden) { Remote.stopRepeat(); if (Orti.rec) Orti.rec.stop(); Scan.close(true); return; }
    // Tillbaka i appen: iOS stänger ofta anslutningen i bakgrunden.
    if (!Conn.es || Conn.es.readyState === 2) Conn.open(true);
    Conn.helloCurrent();
    Orti.kick();
  });
  window.addEventListener('hashchange', function () {
    var x = Link.parse(location.hash);
    if (x.k) Link.unpack(x.k);
    if (x.s || x.r) { var d = Devices.adopt(x.s, x.r); if (d !== Devices.cur()) { save(); UI.use(d); } else { save(); Conn.open(); } }
    var tb = {fjarr: 'kontroll'}[x.tab] || x.tab;
    if (TABS.indexOf(tb) >= 0) UI.show(tb);
  });
  setInterval(function () {
    if (document.hidden) return;
    UI.render();   // omritning (väntar → svarar inte)
    // Svarar inte: fråga igen var 20:e sekund medan appen syns (nätet bytts, TV:n startat om, ett svar som tappats),
    // så att det ordnar sig av sig självt i stället för att stå kvar tills appen öppnas igen.
    var d = Devices.cur();
    if (d && navigator.onLine && Conn.devState(d) === 'error' && now() - (Conn.healAt || 0) > 20000) { Conn.healAt = now(); Conn.helloCurrent(); }
  }, 5000);

  // Appstarten: en gång per session, inte med reducerad rörelse.
  var boot = $('boot'), first = false;
  try { first = !sessionStorage.getItem('orti.booted'); sessionStorage.setItem('orti.booted', '1'); } catch (e) {}
  if (!first || Motion.calm()) boot.className = 'gone';
  else setTimeout(function () { boot.className = 'gone'; }, 1100);

  // För tester i webbläsaren
  window.ORTIConnect = {S: S, Devices: Devices, Conn: Conn, Link: Link, UI: UI, Theme: Theme, Orti: Orti, Scan: Scan, version: VERSION,
    el: el, tag: tag, clip: clip, OfficeHook: OfficeHook, Fest: Fest};
})();
