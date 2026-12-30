/*
 * O.R.T.I. – Valvet och kopplingar (webb/valvet.html).
 *
 *  - Valvet: vilka nycklar och länkar som ligger i O.R.T.I.-valvet (webb/valv.js). Bara namnen, aldrig värdena.
 *  - Kopplingar: allt O.R.T.I. är kopplat till (webb/kopplingar.json, publikt: vad den gör och vilka valvnycklar den
 *    använder). Konto, e-post och anteckningar per koppling skrivs in här och sparas krypterat i valvets kopplingsbok
 *    (Valv.book), så att t.ex. GitHub-e-posten aldrig glöms bort. Egna kopplingar kan läggas till.
 *  - TV:arna: jämför valvet med TV:arna som är kopplade i den här webbläsarens Connect (getprefs, samma väg som
 *    Connect), och skickar valvets nycklar till en TV (setprefs med TV:ns egna inställningar + valvets, så att inget
 *    annat på TV:n ändras) eller tar en TV:s nycklar till valvet. Kompisens projektor får aldrig något.
 */
(function () {
  'use strict';

  // MARK: - Det som kan ligga i valvet

  // [valvets namn, etikett, sort, grupp]
  var FIELDS = [
    ['iptv', 'IPTV-länk', 'länk', 'Delat'],
    ['tmdb', 'TMDB-nyckel', 'nyckel', 'Delat'],
    ['claude', 'Claude-nyckel', 'nyckel', 'Delat'],
    ['plex', 'Plex-inloggning', 'nyckel', 'Delat'],
    ['stremio', 'Stremio-inloggning', 'nyckel', 'Delat'],
    ['spotifyId', 'Spotify Client ID', 'nyckel', 'Delat'],
    ['strom', 'Strömproxyn (adress och hemlighet)', 'nyckel', 'Delat'],
    ['hjarnan.webb', 'Hjärnan för webben (adress och biljett, via Tailscale)', 'nyckel', 'Delat'],
    ['jobb.kal.url', 'Kalenderlänk', 'länk', 'Jobbet'],
    ['jobb.kal.on', 'Valda kalendrar', 'val', 'Jobbet'],
    ['jobb.tomtomKey', 'TomTom-nyckel', 'nyckel', 'Jobbet'],
    ['jobb.hul.url', 'Årshjulslänk', 'länk', 'Jobbet'],
    ['jobb.lagerkarta.url', 'HUL Lagerkarta', 'länk', 'Jobbet'],
    ['jobb.remTopic', 'Mission Control-ämne', 'länk', 'Jobbet'],
    ['jobb.orti.engine', 'Röstmotor', 'val', 'O.R.T.I.:s röst'],
    ['jobb.orti.azureKey', 'Azure-nyckel', 'nyckel', 'O.R.T.I.:s röst'],
    ['jobb.orti.azureRegion', 'Azure-region', 'val', 'O.R.T.I.:s röst'],
    ['jobb.orti.azureVoice', 'Svensk röst', 'val', 'O.R.T.I.:s röst'],
    ['jobb.orti.azureVoiceEn', 'Engelsk röst', 'val', 'O.R.T.I.:s röst'],
    ['jobb.orti.fishServer', 'Fish-mellanservern', 'länk', 'O.R.T.I.:s röst'],
    ['jobb.orti.fishKey', 'Fish-enhetsnyckel', 'nyckel', 'O.R.T.I.:s röst'],
    ['jobb.orti.fishVoice', 'Fish-röst', 'val', 'O.R.T.I.:s röst'],
    ['jobb.orti.fishModel', 'Fish-modell', 'val', 'O.R.T.I.:s röst'],
    ['hemma.kal.url', 'Kalenderlänk (privat)', 'länk', 'Hemma'],
    ['hemma.kal.on', 'Valda kalendrar', 'val', 'Hemma'],
    ['hemma.kal.extra', 'Egna kalenderlänkar (lag, Formel 1 …)', 'länk', 'Hemma'],
    ['hemma.hass.url', 'Home Assistant-adress', 'länk', 'Hemma'],
    ['hemma.hass.token', 'Home Assistant-token', 'nyckel', 'Hemma'],
    ['hemma.hass.fjarr', 'Home Assistant utifrån (Nabu Casa)', 'länk', 'Hemma'],
    ['hemma.hemstyr.anpassa', 'O.R.T.I. Hem: ordning, namn och utseende (Paddan)', 'val', 'Hemma'],
    ['hemma.bilder.url', 'Paddan-bilder (skärmsläckarens bilder från Drive)', 'länk', 'Hemma'],
    ['hemma.gast.namn', 'Gäst-wifi: nätverkets namn (QR-koden på Paddan)', 'val', 'Hemma'],
    ['hemma.gast.losen', 'Gäst-wifi: lösenord (QR-koden på Paddan)', 'nyckel', 'Hemma'],
    ['hemma.hus.mobler', 'Huset: möblerna på husritningen (Paddan och Macen)', 'val', 'Hemma'],
    ['hemma.hus.sparade', 'Huset: sparade inredningar (Paddan)', 'val', 'Hemma'],
    ['hemma.lista.url', 'Hemmalistan: databasens adress (Lista på Paddan)', 'länk', 'Hemma'],
    ['hemma.lista.key', 'Hemmalistan: publik nyckel (Lista på Paddan)', 'nyckel', 'Hemma'],
    ['connect.tvs', 'TV:arna som kopplats i Connect', 'val', 'O.R.T.I. Connect'],
    ['webb.topics', 'Webbens kopplingskoder (samma i alla webbläsare)', 'val', 'O.R.T.I. Connect'],
    ['connect.hus', 'Kanalen där TV:arna anmäler sig', 'val', 'O.R.T.I. Connect']
  ];
  var LABEL = {};
  FIELDS.forEach(function (f) { LABEL[f[0]] = f[1]; });

  // Var valvets nycklar bor på en TV (snapshot() i tv/search.js och kontor/search.js): i fmtv.prefs eller i cfg.
  // grupp: alla TV:ar, bara Hemma (tv/) eller bara Jobbet (kontor/). Bara webben: strömproxyn, Spotify, Mission Control.
  var TVMAP = [
    {v: 'iptv', p: 'iptv', g: 'alla'}, {v: 'tmdb', p: 'tmdbKey', g: 'alla'},
    {v: 'claude', c: 'claude', g: 'alla'}, {v: 'plex', c: 'plex', g: 'alla'}, {v: 'stremio', c: 'stremio', g: 'alla'},
    {v: 'hemma.kal.url', p: 'kal.url', g: 'hemma'}, {v: 'hemma.kal.on', p: 'kal.on', g: 'hemma'},
    // Home Assistant (2026-12-08): TV:arna hemma och Paddan (tv/hass.js läser hass.url och hass.token i fmtv.prefs)
    {v: 'hemma.hass.url', p: 'hass.url', g: 'hemma'}, {v: 'hemma.hass.token', p: 'hass.token', g: 'hemma'},
    // O.R.T.I. Hems Anpassa på Paddan (tv/hemstyr.js, 2026-12-18)
    {v: 'hemma.hemstyr.anpassa', p: 'hemstyr.anpassa', g: 'hemma'},
    {v: 'hemma.bilder.url', p: 'bilder.url', g: 'hemma'},
    // Gäst-wifi i O.R.T.I. Hem (Paddan, 2026-12-19)
    {v: 'hemma.gast.namn', p: 'gast.namn', g: 'hemma'}, {v: 'hemma.gast.losen', p: 'gast.losen', g: 'hemma'},
    {v: 'hemma.hus.mobler', p: 'hus.mobler', g: 'hemma'},
    // Paddans tillägg (tv/hem3d-mer.js, 2026-12-30)
    {v: 'hemma.hus.sparade', p: 'hus.sparade', g: 'hemma'},
    {v: 'hemma.lista.url', p: 'lista.url', g: 'hemma'}, {v: 'hemma.lista.key', p: 'lista.key', g: 'hemma'}
  ];
  ['kal.url', 'kal.on', 'tomtomKey', 'hul.url', 'orti.engine', 'orti.azureKey', 'orti.azureRegion', 'orti.azureVoice',
    'orti.azureVoiceEn', 'orti.fishServer', 'orti.fishKey', 'orti.fishVoice', 'orti.fishModel'].forEach(function (k) {
    TVMAP.push({v: 'jobb.' + k, p: k, g: 'jobbet'});
  });
  // O.R.T.I.:s röst på The Frame (tv/orti.js, 2026-12-09): samma Fish-fält går också till TV:arna hemma
  // (shared/valvtv.js hämtar dem bara från valvet till TV:n).
  ['orti.fishServer', 'orti.fishKey', 'orti.fishVoice', 'orti.fishModel'].forEach(function (k) {
    TVMAP.push({v: 'jobb.' + k, p: k, g: 'hemma'});
  });
  var WEB_ONLY = {strom: 1, spotifyId: 1, 'jobb.remTopic': 1, 'hemma.kal.extra': 1, 'hemma.hass.fjarr': 1, 'jobb.lagerkarta.url': 1, 'hjarnan.webb': 1};

  // Privata uppgifter per koppling (kopplingsboken). En koppling kan lägga till egna i kopplingar.json (uppgifter).
  var PRIV = [{id: 'konto', label: 'Konto / användarnamn'}, {id: 'epost', label: 'E-post'}, {id: 'anteckning', label: 'Anteckning', multi: true}];

  var RELAY = 'https://orti-relay.ynafcop90.workers.dev/', BACKUP = 'https://ntfy.sh/';
  var TVGRP = 'webb.valvet.tvgrupp', TVST = 'webb.valvet.tvstatus';

  // MARK: - Hjälpare

  var LS = window.localStorage;
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function read(k, d) { try { var v = JSON.parse(LS.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function filled(v) { return v !== undefined && v !== null && v !== '' && !(typeof v === 'object' && !Object.keys(v).length); }
  function sortKeys(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return o;
    var r = {};
    Object.keys(o).sort().forEach(function (k) { r[k] = sortKeys(o[k]); });
    return r;
  }
  function same(a, b) { return JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b)); }
  function rid(n) { var s = '', c = 'abcdefghijklmnopqrstuvwxyz0123456789'; for (var i = 0; i < n; i++) s += c[Math.floor(Math.random() * c.length)]; return s; }
  function when(at) {
    if (!at) return '';
    var m = Math.round((Date.now() - at) / 60000);
    if (m < 2) return 'nyss';
    if (m < 60) return m + ' min sedan';
    return new Date(at).toLocaleString('sv-SE', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
  }
  var toastT = 0;
  function toast(t) {
    var b = $('toast');
    b.textContent = t;
    b.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { b.classList.remove('on'); }, 2800);
  }

  // MARK: - Läget

  var REG = {kategorier: [], kopplingar: []}, BOOK = null, bookErr = '', tab = '', filter = '', cat = '';

  function loggedIn() { return !!(window.Valv && Valv.on()); }
  function inVault() { var o = loggedIn() ? Valv.contents() : {}, r = {}; Object.keys(o).forEach(function (k) { if (filled(o[k])) r[k] = true; }); return r; }

  function drawState() {
    var st = loggedIn() ? Valv.status() : null, s = $('state');
    $('login').hidden = !!st;
    $('sync').hidden = !st;
    s.className = st && st.err ? 'err' : '';
    s.textContent = !st ? 'Inte inloggad – kopplingarna syns, men inte valvet' :
      st.err ? 'Valvet: ' + st.err : st.at ? 'Inloggad · synkat ' + when(st.at) : 'Inloggad';
  }

  function show(t) {
    tab = t;
    Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) { b.classList.toggle('on', b.dataset.t === t); });
    ['valv', 'kopp', 'tv'].forEach(function (k) { $('v-' + k).classList.toggle('on', k === t); });
    if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t);
    draw();
  }
  function draw() {
    drawState();
    if (tab === 'valv') drawValv();
    else if (tab === 'kopp') drawKopp();
    else drawTv();
  }

  // MARK: - Valvet

  /** Vilka kopplingar som använder valvnyckeln k. */
  function usedBy(k) {
    return REG.kopplingar.filter(function (x) { return (x.nycklar || []).indexOf(k) >= 0; }).map(function (x) { return x.namn; });
  }

  // Till hjärnan (orti-core på Mac minin, 2026-12-23): de privata nycklarna som ETT paket i urklippet, som
  // ~/ORTI-server/flytta-nycklar.sh på Mac minin läser och sparar krypterat. Inga jobbnycklar (SELMA) och inte
  // Home Assistant-nyckeln (stannar på PC:n). Värdena visas aldrig; paketet ligger bara i urklippet.
  var HJARNAN = ['iptv', 'tmdb', 'claude', 'plex', 'stremio', 'strom', 'hemma.kal.url', 'hemma.gast.losen'];
  function hjarnPaket(o) {
    var p = {};
    HJARNAN.forEach(function (k) {
      var x = o[k];
      if (!filled(x)) return;
      if (k === 'strom') { if (x.url) p['strom.url'] = String(x.url); if (x.secret) p['strom.secret'] = String(x.secret); return; }
      p[k] = typeof x === 'string' ? x : JSON.stringify(x);
    });
    return p;
  }
  function kopieraTillHjarnan() {
    var p = hjarnPaket(Valv.contents()), n = Object.keys(p).length;
    if (!n) { toast('Inga av nycklarna finns i valvet'); return; }
    var text = JSON.stringify({orti: 'hjarnan/1', nycklar: p});
    function klart() { toast(n + ' nycklar kopierade. Kör skriptet på Mac minin nu.'); }
    // Först det gamla sättet (fungerar i Safari och i inbyggda webbläsare), sedan Clipboard API.
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '0'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.value = ''; document.body.removeChild(ta);
    if (ok) { klart(); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(klart, function () { toast('Kunde inte kopiera. Prova i Safari eller Chrome.'); });
    else toast('Webbläsaren kan inte kopiera');
  }
  window.__hjarnPaket = hjarnPaket;

  /** Hjärnan för webben (hjarnan-webb.js): koppla med paketet från Mac minin, visa om den nås. Biljetten visas aldrig. */
  function drawHjarnanWebb(v) {
    if (!window.HjarnanWebb) return;
    var box = el('div', 'card hjarnan', v), st = HjarnanWebb.status();
    el('h3', '', box, 'Hjärnan för webben och mobilen');
    el('p', 'dim', box, !st.on ? 'Inte kopplad. Webben använder valvet.' :
      st.av ? 'Hjärnan sa nej till webbens biljett (' + st.err + '). Kör kopplingen på Mac minin igen.' :
      st.nas ? 'Nås via Tailscale ✓ · ' + st.antal + ' nycklar hämtas därifrån' + (st.err ? ' · ' + st.err : '') :
      st.at ? 'Kopplad, men nås inte från den här enheten just nu (' + st.err + '). Valvet används. Är Tailscale på?' : 'Kopplad. Kollar…');
    var row = el('div', 'actions', box);
    var b = el('button', st.on ? 'ghost' : 'pri', row, st.on ? 'Koppla igen' : 'Koppla hjärnan');
    b.type = 'button';
    b.onclick = function () {
      var f = el('div', '', box);
      el('p', 'dim', f, 'Klistra in paketet som Mac minin lade i urklippet (koppla-tv.sh webben). Det visas inte.');
      var inp = el('input', '', f); inp.type = 'password'; inp.autocomplete = 'off'; inp.placeholder = 'Klistra in här'; inp.style.width = '100%';
      var go = el('button', 'pri', f, 'Koppla'); go.type = 'button';
      go.onclick = function () {
        var t = inp.value; inp.value = ''; go.disabled = true;
        HjarnanWebb.koppla(t).then(function (r) {
          toast(r.err || (r.nas ? (r.av ? 'Hjärnan sa nej till biljetten.' : 'Kopplad. Nycklarna hämtas från hjärnan.') : 'Sparad, men hjärnan nås inte härifrån just nu. Valvet används.'));
          draw();
        });
      };
      b.disabled = true; inp.focus();
    };
    if (st.on) {
      var p = el('button', 'ghost', row, 'Prova nu'); p.type = 'button';
      p.onclick = function () { p.disabled = true; HjarnanWebb.hamta(true).then(function () { draw(); }); };
      var u = el('button', 'ghost', row, 'Koppla ur'); u.type = 'button';
      u.onclick = function () { HjarnanWebb.kopplaUr(); toast('Webben använder bara valvet nu.'); draw(); };
    }
  }

  function drawValv() {
    var v = $('v-valv');
    v.innerHTML = '';
    if (!loggedIn()) { el('p', 'dim', v, 'Logga in ovanför för att se vad som ligger i valvet.'); return; }
    var have = inVault(), known = {}, tvs = read(TVST, {});
    FIELDS.forEach(function (f) { known[f[0]] = 1; });
    var n = Object.keys(have).length, keys = FIELDS.filter(function (f) { return f[2] !== 'val'; });
    var missing = keys.filter(function (f) { return !have[f[0]]; }).length;

    var stats = el('div', 'stats', v);
    function stat(num, text, warn) { var s = el('div', 'stat' + (warn ? ' warn' : ''), stats); el('b', '', s, String(num)); el('span', '', s, text); }
    stat(n, 'nycklar, länkar och val i valvet');
    stat(missing, 'nycklar och länkar saknas', missing > 0);
    stat(REG.kopplingar.filter(function (x) { return x.status === 'aktiv'; }).length, 'aktiva kopplingar');
    el('p', 'dim', v, 'Värdena visas aldrig här. De finns krypterade i valvet och i dina webbläsare som är inloggade.');
    var hb = el('button', 'ghost', el('p', '', v), 'Kopiera nycklarna till hjärnan');
    hb.type = 'button';
    hb.title = 'Kopierar de privata nycklarna (inte jobbets, inte Home Assistant) till urklippet för Mac minin';
    hb.addEventListener('click', kopieraTillHjarnan);
    drawHjarnanWebb(v);

    var groups = [];
    FIELDS.forEach(function (f) { if (groups.indexOf(f[3]) < 0) groups.push(f[3]); });
    groups.forEach(function (g) {
      el('h3', '', v, g);
      var rows = el('div', 'rows', v);
      FIELDS.filter(function (f) { return f[3] === g; }).forEach(function (f) {
        var on = !!have[f[0]], row = el('div', 'row', rows);
        el('span', 'dot' + (on ? ' on' : ''), row);
        var m = el('div', 'main', row);
        el('div', 'n', m, f[1]);
        var by = usedBy(f[0]);
        el('div', 's', m, (on ? 'I valvet' : f[2] === 'val' ? 'Inte valt' : 'Saknas') + (by.length ? ' · används av ' + by.join(', ') : ''));
        var r = el('div', 'r', row);
        if (WEB_ONLY[f[0]]) el('span', 'tag', r, 'bara webben');
        else Object.keys(tvs).forEach(function (name) {
          var st = tvs[name].keys && tvs[name].keys[f[0]];
          if (!st) return;
          el('span', 'tag' + (st === 'samma' ? ' on' : st === 'annan' ? ' gold' : ' off'), r,
            name + (st === 'samma' ? ' ✓' : st === 'annan' ? ' ≠' : ' –'));
        });
      });
    });

    var extra = Object.keys(have).filter(function (k) { return !known[k]; });
    if (extra.length) {
      el('h3', '', v, 'Övrigt i valvet');
      var rows = el('div', 'rows', v);
      extra.forEach(function (k) {
        var row = el('div', 'row', rows);
        el('span', 'dot on', row);
        el('div', 'n', el('div', 'main', row), k);
      });
    }
    el('p', 'dim', v, '✓ samma som valvet · ≠ annat värde än valvet · – saknas på TV:n. TV:arnas läge uppdateras under fliken TV:arna.').style.marginTop = '14px';
  }

  // MARK: - Kopplingarna

  function cats() {
    var list = REG.kategorier.slice();
    if (BOOK && BOOK.egna.length) list.push({id: 'egna', namn: 'Egna'});
    return list;
  }
  function all() {
    var egna = BOOK ? BOOK.egna.map(function (x) {
      return {id: x.id, namn: x.namn, kategori: 'egna', status: 'aktiv', vad: x.vad || '', var: [], konto: '', nycklar: [], egen: true, registrerad: x.at ? new Date(x.at).toISOString().slice(0, 10) : ''};
    }) : [];
    return REG.kopplingar.concat(egna);
  }
  function privFields(x) {
    var list = PRIV.map(function (p) { return {id: p.id, label: p.label, multi: p.multi}; });
    (x.uppgifter || []).forEach(function (u) {
      var hit = list.filter(function (p) { return p.id === u.id; })[0];
      if (hit) { hit.label = u.label || hit.label; hit.viktig = !!u.viktig; }
      else list.splice(list.length - 1, 0, {id: u.id, label: u.label, viktig: !!u.viktig});
    });
    return list;
  }
  function note(x) { return (BOOK && BOOK.not[x.id]) || {}; }
  /** Uppgifter som är markerade viktiga men saknas i kopplingsboken. */
  function needs() {
    if (!BOOK) return [];
    var out = [];
    REG.kopplingar.forEach(function (x) {
      privFields(x).forEach(function (p) { if (p.viktig && !filled(note(x)[p.id])) out.push({x: x, p: p}); });
    });
    return out;
  }

  function drawKopp() {
    var v = $('v-kopp');
    v.innerHTML = '';
    var need = needs();
    if (need.length) {
      var b = el('div', 'banner', v);
      el('b', '', b, 'Saknas i kopplingsboken: ');
      el('span', '', b, need.length + (need.length === 1 ? ' uppgift. ' : ' uppgifter. '));
      el('br', '', b);
      need.forEach(function (n) {
        var a = el('button', '', b, n.p.label);
        a.onclick = function () { cat = ''; filter = ''; drawKopp(); var d = $('k-' + n.x.id); if (d) { d.open = true; d.scrollIntoView({behavior: 'smooth', block: 'center'}); var i = $('f-' + n.x.id + '-' + n.p.id); if (i) setTimeout(function () { i.focus(); }, 300); } };
      });
    }
    if (!loggedIn()) el('p', 'dim', v, 'Logga in för att se och skriva konton, e-post och anteckningar. De sparas krypterat i valvet.');
    else if (bookErr) el('p', 'msg err', v, 'Kopplingsboken: ' + bookErr);

    var tools = el('div', 'tools', v), q = el('input', '', tools);
    q.type = 'search'; q.placeholder = 'Sök bland ' + all().length + ' kopplingar'; q.value = filter;
    q.oninput = function () { filter = q.value; drawList(); };
    if (loggedIn()) { var add = el('button', 'ghost', tools, '+ Ny'); add.onclick = newForm; }
    var chips = el('div', 'chips', v);
    [{id: '', namn: 'Alla'}].concat(cats()).forEach(function (c) {
      var b2 = el('button', cat === c.id ? 'on' : '', chips, c.namn);
      b2.onclick = function () { cat = c.id; drawKopp(); };
    });
    var list = el('div', '', v);
    list.id = 'k-list';
    drawList();
    el('p', 'dim', v, 'Listan uppdaterades ' + (REG.uppdaterad || '') + '. Nya kopplingar läggs till här när de byggs.').style.marginTop = '16px';
  }

  function drawList() {
    var list = $('k-list');
    if (!list) return;
    list.innerHTML = '';
    var f = filter.trim().toLowerCase(), have = inVault();
    var items = all().filter(function (x) {
      if (cat && x.kategori !== cat) return false;
      if (!f) return true;
      var n = note(x), text = [x.namn, x.vad, x.konto, (x.var || []).join(' '), n.konto, n.epost, n.anteckning].join(' ').toLowerCase();
      return text.indexOf(f) >= 0;
    });
    cats().forEach(function (c) {
      var mine = items.filter(function (x) { return x.kategori === c.id; });
      if (!mine.length) return;
      el('h3', '', list, c.namn);
      mine.forEach(function (x) { card(list, x, have); });
    });
    if (!items.length) el('p', 'dim', list, 'Inga kopplingar matchar.');
  }

  function card(list, x, have) {
    var d = el('details', 'k', list), sum = el('summary', '', d);
    d.id = 'k-' + x.id;
    var keys = x.nycklar || [], ok = keys.filter(function (k) { return have[k]; }).length;
    var dotCls = x.status === 'planerad' ? 'dot' : !keys.length || !loggedIn() ? 'dot on' : ok === keys.length ? 'dot on' : 'dot warn';
    el('span', dotCls, sum).style.marginTop = '6px';
    var m = el('div', 'main', sum);
    el('div', 'n', m, x.namn);
    el('div', 's', m, x.vad);
    var miss = privFields(x).filter(function (p) { return p.viktig && BOOK && !filled(note(x)[p.id]); });
    if (miss.length) el('div', 'need', m, 'Saknas: ' + miss.map(function (p) { return p.label; }).join(', '));
    el('span', 'chev', sum, '›');

    var body = el('div', 'body', d), dl = el('dl', '', body);
    function pair(k, fill) { el('dt', '', dl, k); var dd = el('dd', '', dl); fill(dd); }
    if (x.status === 'planerad') pair('Läge', function (dd) { el('span', 'tag gold', dd, 'Planerad'); });
    if ((x.var || []).length) pair('Var', function (dd) { x.var.forEach(function (w) { el('span', 'tag', dd, w); }); });
    if (x.konto) pair('Konto', function (dd) { dd.textContent = x.konto; });
    if (keys.length) pair('I valvet', function (dd) {
      keys.forEach(function (k) {
        var on = have[k];
        el('span', 'tag' + (!loggedIn() ? '' : on ? ' on' : ' gold'), dd, (LABEL[k] || k) + (!loggedIn() ? '' : on ? ' ✓' : ' saknas'));
      });
    });
    if (x.utanforValvet) pair('Utanför valvet', function (dd) { dd.textContent = x.utanforValvet; });
    if ((x.filer || []).length) pair('Kod', function (dd) { x.filer.forEach(function (p, i) { if (i) dd.appendChild(document.createTextNode(' · ')); el('span', 'file', dd, p); }); });
    if (x.registrerad) pair('Loggad', function (dd) { dd.textContent = x.registrerad; });

    var priv = el('div', 'priv', body);
    if (!loggedIn()) { el('div', 'lock', priv, '🔒 Logga in i valvet för att se och skriva konto, e-post och anteckningar.'); return; }
    if (!BOOK) { el('div', 'lock', priv, bookErr ? 'Kopplingsboken gick inte att läsa: ' + bookErr : 'Hämtar kopplingsboken…'); return; }
    var n = note(x), inputs = {};
    privFields(x).forEach(function (p) {
      var lab = el('label', p.viktig ? 'viktig' : '', priv, p.label + (p.viktig ? ' (viktig)' : ''));
      var i = el(p.multi ? 'textarea' : 'input', '', lab);
      if (!p.multi) { i.type = /epost/.test(p.id) ? 'email' : 'text'; i.autocomplete = 'off'; i.autocapitalize = 'off'; i.spellcheck = false; }
      i.id = 'f-' + x.id + '-' + p.id;
      i.value = n[p.id] || '';
      inputs[p.id] = i;
    });
    var row = el('div', 'btns', priv), save = el('button', 'pri', row, 'Spara i valvet'), msg = el('p', 'msg', priv);
    if (n.at) msg.textContent = 'Sparat ' + when(n.at) + '.';
    save.onclick = function () {
      var val = {};
      Object.keys(inputs).forEach(function (k) { var t = inputs[k].value.trim(); if (t) val[k] = t; });
      save.disabled = true;
      msg.className = 'msg'; msg.textContent = 'Krypterar och sparar…';
      Valv.book.update(function (b) {
        if (Object.keys(val).length) { val.at = Date.now(); b.not[x.id] = val; } else delete b.not[x.id];
      }).then(function (b) {
        BOOK = b;
        save.disabled = false;
        msg.className = 'msg ok'; msg.textContent = 'Sparat i valvet (krypterat).';
        toast(x.namn + ': sparat i valvet');
        var top = document.querySelector('.banner');
        if (top || needs().length) { var open = d.open; drawKopp(); var d2 = $('k-' + x.id); if (d2) d2.open = open; }
      }, function (e) { save.disabled = false; msg.className = 'msg err'; msg.textContent = e.message; });
    };
    if (x.egen) {
      var del = el('button', 'btn', row, 'Ta bort kopplingen');
      del.onclick = function () {
        if (!del.dataset.sure) { del.dataset.sure = '1'; del.textContent = 'Tryck igen för att ta bort'; return; }
        Valv.book.update(function (b) { b.egna = b.egna.filter(function (y) { return y.id !== x.id; }); delete b.not[x.id]; })
          .then(function (b) { BOOK = b; toast('Borttagen'); drawKopp(); }, function (e) { msg.className = 'msg err'; msg.textContent = e.message; });
      };
    }
  }

  function newForm() {
    var v = $('v-kopp'), box = el('div', 'card', null);
    v.insertBefore(box, v.querySelector('.tools'));
    el('h2', '', box, 'Ny koppling');
    el('p', 'dim', box, 'För något som inte står i listan, t.ex. ett konto du skapat. Sparas krypterat i valvet, inte i det publika repot.');
    var f = el('div', 'priv', box);
    function inp(label, multi) { var l = el('label', '', f, label), i = el(multi ? 'textarea' : 'input', '', l); if (!multi) i.type = 'text'; return i; }
    var namn = inp('Namn'), vad = inp('Vad den gör', true), konto = inp('Konto / användarnamn'), epost = inp('E-post'), ant = inp('Anteckning', true);
    var row = el('div', 'btns', box), ok = el('button', 'pri', row, 'Spara i valvet'), no = el('button', 'btn', row, 'Avbryt'), msg = el('p', 'msg', box);
    no.onclick = function () { box.remove(); };
    ok.onclick = function () {
      var name = namn.value.trim();
      if (!name) { msg.className = 'msg err'; msg.textContent = 'Skriv ett namn.'; return; }
      var id = 'egen-' + rid(8), at = Date.now(), n = {at: at};
      if (konto.value.trim()) n.konto = konto.value.trim();
      if (epost.value.trim()) n.epost = epost.value.trim();
      if (ant.value.trim()) n.anteckning = ant.value.trim();
      ok.disabled = true; msg.className = 'msg'; msg.textContent = 'Sparar…';
      Valv.book.update(function (b) { b.egna.push({id: id, namn: name, vad: vad.value.trim(), at: at}); b.not[id] = n; })
        .then(function (b) { BOOK = b; cat = 'egna'; toast(name + ' är sparad i valvet'); drawKopp(); },
          function (e) { ok.disabled = false; msg.className = 'msg err'; msg.textContent = e.message; });
    };
    namn.focus();
  }

  // MARK: - TV:arna

  /** TV:arna i den här webbläsarens Connect (utan webbens egna flikar), med Connects grupp. */
  function tvs() {
    var c = read('orti.connect', null);
    return (c && c.devices || []).filter(function (d) { return d && d.s && !/\(webb\)\s*$/.test(d.name || ''); })
      .map(function (d) { return {id: d.id, name: d.name || 'TV', s: d.s, rl: d.rl || '', grp: d.grp || ''}; });
  }
  /** Hemma, Jobbet, kompis (aldrig) eller '' (inte valt). Connects grupp gäller; annars det som valts här. */
  function groupOf(d) {
    if (d.grp === 'kompis') return 'kompis';
    if (d.grp === 'hemma') return 'hemma';
    if (d.grp === 'kontor') return 'jobbet';
    return read(TVGRP, {})[d.s] || '';
  }

  var snaps = {}, busyTv = {};

  /** Jämför valvet med TV:ns inställningar: {nyckel: 'samma'|'annan'|'saknas'} för det som hör till TV:ns grupp. */
  function compare(snap, grp) {
    var vals = Valv.contents(), out = {};
    TVMAP.forEach(function (m) {
      if (m.g !== 'alla' && m.g !== grp) return;
      var tvv = m.p ? (snap.prefs || {})[m.p] : snap[m.c], vv = vals[m.v];
      if (!filled(vv) && !filled(tvv)) return;
      out[m.v] = !filled(tvv) ? 'saknas' : !filled(vv) ? 'bara-tv' : same(tvv, vv) ? 'samma' : 'annan';
    });
    return out;
  }
  function remember(d, keys) {
    var st = read(TVST, {});
    st[d.name] = {at: Date.now(), keys: keys};
    write(TVST, st);
  }

  function ask(d, cb) {
    busyTv[d.s] = 'Frågar ' + d.name + '…';
    drawTv();
    TvNycklar.ask(d, function (snap) {
      delete busyTv[d.s];
      if (snap) {
        snaps[d.s] = snap;
        TvNycklar.remember({name: d.name, at: snap.at || Date.now(), s: snap});
        var g = groupOf(d);
        if (g && g !== 'kompis') remember(d, compare(snap, g));
      }
      if (cb) cb(snap);
      drawTv();
    });
  }

  /** Skickar meddelandet o till TV:n (som Connect: delar över 3800 tecken), på båda reläerna. */
  function post(d, o) {
    var body = JSON.stringify(o), msgs = [];
    if (body.length <= 3800) msgs = [body];
    else {
      var id = rid(8), n = Math.ceil(body.length / 3000);
      for (var i = 0; i < n; i++) msgs.push(JSON.stringify({t: 'part', id: id, i: i, n: n, d: body.slice(i * 3000, (i + 1) * 3000)}));
    }
    var relays = [d.rl || RELAY, RELAY, BACKUP].filter(function (r, i, a) { return r && a.indexOf(r) === i; });
    return Promise.all(relays.map(function (rl) {
      return msgs.reduce(function (p, m) {
        return p.then(function () {
          return fetch(rl + d.s + '-tv?cache=no', {method: 'POST', body: m, cache: 'no-store', referrerPolicy: 'no-referrer'})
            .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); });
        });
      }, Promise.resolve()).then(function () { return true; }, function () { return false; });
    })).then(function (r) { if (r.indexOf(true) < 0) throw new Error('reläet svarade inte'); });
  }

  /** Väntar på TV:ns kvitto (note med saved = at) i högst 15 sekunder. */
  function receipt(d, at, cb, ms) {
    var es = [], over = false;
    function end(ok, text) { if (over) return; over = true; es.forEach(function (x) { try { x.close(); } catch (e) {} }); cb(ok, text); }
    [d.rl || RELAY, RELAY, BACKUP].filter(function (r, i, a) { return r && a.indexOf(r) === i; }).forEach(function (rl) {
      var x;
      try { x = new EventSource(rl + d.s + '-ph/sse'); } catch (e) { return; }
      es.push(x);
      x.onmessage = function (e) {
        var m, o;
        try { m = JSON.parse(e.data); o = JSON.parse(m.message); } catch (er) { return; }
        if (o && o.t === 'note' && o.saved === at) end(!o.bad, o.say);
      };
    });
    setTimeout(function () { end(false); }, ms || 15000);
  }

  /** Lägger valvets nycklar (de som hör till TV:ns grupp) i TV:ns egna inställningar och skickar tillbaka dem. */
  function push(d) {
    var g = groupOf(d), snap = snaps[d.s];
    if (!snap || !g || g === 'kompis') return;
    var vals = Valv.contents(), s = JSON.parse(JSON.stringify(snap)), changed = [];
    s.prefs = s.prefs || {};
    TVMAP.forEach(function (m) {
      if (m.g !== 'alla' && m.g !== g) return;
      var vv = vals[m.v];
      if (!filled(vv)) return;   // finns inte i valvet: TV:n behåller sitt
      var cur = m.p ? s.prefs[m.p] : s[m.c];
      if (same(cur, vv)) return;
      if (m.p) s.prefs[m.p] = vv; else s[m.c] = vv;
      changed.push(LABEL[m.v] || m.v);
    });
    if (!changed.length) { toast(d.name + ' har redan allt från valvet'); return; }
    s.at = Date.now();
    s.from = 'O.R.T.I.-valvet';
    busyTv[d.s] = 'Skickar ' + changed.length + ' till ' + d.name + '…';
    drawTv();
    receipt(d, s.at, function (ok) {
      delete busyTv[d.s];
      if (ok) {
        snaps[d.s] = s;
        remember(d, compare(s, g));
        toast(d.name + ' fick valvets nycklar och startar om');
      } else toast(d.name + ' svarade inte. Är Free My TV öppen där?');
      drawTv();
    });
    post(d, {t: 'setprefs', s: s}).catch(function (e) { delete busyTv[d.s]; toast('Kunde inte skicka: ' + e.message); drawTv(); });
  }

  /**
   * Kopplar valvet till TV:n (2026-12-09): skickar valvets id, token och nyckel (inte huvudfrasen) över det egna reläet,
   * bara det (inte ntfy.sh). TV:n sparar dem och hämtar sedan valvet själv (shared/valvtv.js): gruppens nycklar kommer
   * dit av sig själva, och det som läggs in på TV:n går till valvet. Kompisens projektor får det aldrig.
   */
  function linkValv(d, quiet) {
    var g = groupOf(d), c = Valv.share();
    if (!c || !g || g === 'kompis') return;
    var at = Date.now();
    busyTv[d.s] = 'Kopplar valvet till ' + d.name + '…';
    drawTv();
    receipt(d, at, function (ok, text) {
      delete busyTv[d.s];
      if (!quiet || !ok) toast(text || (d.name + ' svarade inte. Är Free My TV öppen där?'));
      if (ok) ask(d);
      drawTv();
    });
    var body = JSON.stringify({t: 'valv', at: at, c: c});
    fetch(RELAY + d.s + '-tv?cache=no', {method: 'POST', body: body, cache: 'no-store', referrerPolicy: 'no-referrer'})
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); })
      .catch(function (e) { delete busyTv[d.s]; toast('Kunde inte skicka till ' + d.name + ': ' + e.message); drawTv(); });
  }

  /**
   * Hjärnan (Core del 2 steg 2, 2026-12-26): projektorn, och Paddan sedan 2026-12-31. Paketet kommer från Mac minin
   * (orti-core/drift/koppla-tv.sh lägger det i urklippet och visar det aldrig) och skickas till TV:n över reläet,
   * som valvets uppgifter. Sparas inte här. TV:n (shared/hjarnan.js) hämtar sedan sina nycklar från hjärnan själv.
   */
  /** Vilken enhet hjärnan ser TV:n som. TV:ns eget namn (efter Kolla) gäller, annars namnet i Connect, som Yuri kan ha ändrat. */
  var HJARNAN_TV = {'Projektorn': 'projektorn', 'Paddan': 'paddan'};   // Paddan får inga nycklar, bara lägenhetens bilder (2026-12-31)
  function hjarnanEnhet(d) {
    var g = groupOf(d), eget = snaps[d.s] && snaps[d.s].from, n = String(d.name || '');
    if (g === 'kompis' || g === 'jobbet') return '';
    if (eget) return HJARNAN_TV.hasOwnProperty(eget) ? HJARNAN_TV[eget] : '';
    return /projektor|freestyle/i.test(n) ? 'projektorn' : /padda|platta|abilia/i.test(n) ? 'paddan' : '';
  }
  function hjarnanPaket(text) {
    var o;
    try { o = JSON.parse(String(text || '').trim()); } catch (e) { return null; }
    if (!o || o.orti !== 'hjarnan-tv/1' || typeof o.url !== 'string' || !/^oc_[A-Za-z0-9_-]{16,}$/.test(o.biljett || '') ||
      Object.prototype.toString.call(o.nycklar) !== '[object Array]') return null;
    var filer = Object.prototype.toString.call(o.filer) === '[object Array]' && o.filer.length === 1 && o.filer[0] === 'hemmet' ? ['hemmet'] : undefined;
    if (!o.nycklar.length && !filer) return null;
    return {url: o.url, biljett: o.biljett, nycklar: o.nycklar.slice(0, 8), filer: filer, enhet: String(o.enhet || '')};
  }
  function linkHjarnan(d, text) {
    var c = hjarnanPaket(text);
    if (!c) { toast('Det där är inte paketet från Mac minin. Kör kopplingen där igen och klistra in direkt.'); return; }
    if ((c.enhet || 'projektorn') !== hjarnanEnhet(d)) { toast('Paketet är till ' + (c.enhet || 'projektorn') + ', inte ' + d.name + '.'); return; }
    var at = Date.now();
    busyTv[d.s] = 'Kopplar hjärnan till ' + d.name + '…';
    drawTv();
    receipt(d, at, function (ok, text2) {
      delete busyTv[d.s];
      toast(text2 || (d.name + ' svarade inte. Är Free My TV öppen där?'));
      if (ok) ask(d);
      drawTv();
    }, 30000);
    var body = JSON.stringify({t: 'hjarnan', at: at, c: {url: c.url, biljett: c.biljett, nycklar: c.nycklar, filer: c.filer}});
    fetch(RELAY + d.s + '-tv?cache=no', {method: 'POST', body: body, cache: 'no-store', referrerPolicy: 'no-referrer'})
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); })
      .catch(function (e) { delete busyTv[d.s]; toast('Kunde inte skicka till ' + d.name + ': ' + e.message); drawTv(); });
  }

  /** Tar TV:ns nycklar till webben och valvet (fyller i och ersätter; tar aldrig bort). */
  function take(d) {
    var snap = snaps[d.s];
    if (!snap) return;
    var n = TvNycklar.take({name: d.name, at: snap.at || Date.now(), s: snap});
    toast('Synkar ' + n + ' från ' + d.name + ' till valvet…');
    Valv.sync().then(function (r) {
      if (!r.ok) { toast('Valvet: ' + r.error); return; }
      var g = groupOf(d);
      if (g && g !== 'kompis') remember(d, compare(snap, g));
      toast(d.name + ': nycklarna ligger nu i valvet');
      draw();
    });
  }

  function drawTv() {
    if (tab !== 'tv') return;
    var v = $('v-tv');
    v.innerHTML = '';
    if (!loggedIn()) { el('p', 'dim', v, 'Logga in ovanför för att koppla valvet till TV:arna.'); return; }
    var list = tvs();
    el('p', 'dim', v, 'Koppla valvet en gång per TV: sedan hämtar TV:n sina nycklar själv var 15:e minut och lägger nya i valvet. ' +
      'Det kräver Free My TV från 2026-12-09 och en TV vars webbläsare klarar kryptering; annars fungerar Skicka valvet hit som förut.');
    el('p', 'dim', v, 'TV:arna som är kopplade i O.R.T.I. Connect i den här webbläsaren. Free My TV behöver vara öppen på TV:n. ' +
      'Skicka valvet lägger valvets nycklar på TV:n och låter allt annat där vara; TV:n startar om. Kompisens projektor får aldrig dina nycklar.');
    if (!list.length) {
      var c = el('div', 'card', v);
      el('p', 'dim', c, 'Inga TV:ar är kopplade här än. Öppna My TV → Inställningar → O.R.T.I. Connect och koppla TV:arna med QR-koden, och kom sedan tillbaka.');
      return;
    }
    var row0 = el('div', 'btns', v), all2 = el('button', 'pri', row0, 'Kolla alla TV:ar');
    row0.style.margin = '0 0 14px';
    all2.onclick = function () { list.forEach(function (d) { if (groupOf(d) !== 'kompis') ask(d); }); };
    var all3 = el('button', 'btn', row0, 'Koppla valvet till alla');
    all3.title = 'TV:arna hämtar sedan valvet själva (inte kompisens projektor)';
    all3.onclick = function () { list.forEach(function (d) { var g = groupOf(d); if (g && g !== 'kompis') linkValv(d, true); }); };
    var st = read(TVST, {});
    list.forEach(function (d) {
      var g = groupOf(d), card = el('div', 'card tv', v), head = el('div', 'head', card);
      el('span', 'dot' + (snaps[d.s] ? ' on' : ''), head);
      el('span', 'n', head, d.name);
      if (g === 'kompis') {
        el('span', 'tag', head, 'Kompisen');
        el('p', 'dim', card, 'Kompisens projektor får inga nycklar från valvet.').style.margin = '8px 0 0';
        return;
      }
      if (d.grp === 'hemma' || d.grp === 'kontor') el('span', 'tag on', head, g === 'hemma' ? 'Hemma' : 'Jobbet');
      else {
        var sel = el('select', '', head);
        [['', 'Välj grupp'], ['hemma', 'Hemma'], ['jobbet', 'Jobbet'], ['kompis', 'Får inget']].forEach(function (o) {
          var op = el('option', '', sel, o[1]); op.value = o[0]; if (o[0] === g) op.selected = true;
        });
        sel.onchange = function () { var m = read(TVGRP, {}); m[d.s] = sel.value; write(TVGRP, m); drawTv(); };
      }
      if (snaps[d.s] && snaps[d.s].valv) el('span', 'tag on', head, 'Valvet kopplat ✓');
      if (snaps[d.s] && snaps[d.s].hjarnan) el('span', 'tag on', head, 'Hjärnan kopplad ✓');
      var info = st[d.name], diff = el('div', 'diff', card);
      if (busyTv[d.s]) el('p', 'msg', diff, busyTv[d.s]);
      else if (info && info.keys) {
        var ks = info.keys, cnt = {samma: 0, annan: 0, saknas: 0, 'bara-tv': 0};
        Object.keys(ks).forEach(function (k) { cnt[ks[k]]++; });
        el('div', 'dim', diff, cnt.samma + ' som i valvet · ' + cnt.annan + ' skiljer sig · ' + cnt.saknas + ' saknas på TV:n' +
          (cnt['bara-tv'] ? ' · ' + cnt['bara-tv'] + ' bara på TV:n' : '') + ' · kollad ' + when(info.at)).style.margin = '0 0 6px';
        Object.keys(ks).forEach(function (k) {
          var s = ks[k];
          if (s === 'samma') return;
          el('span', 'tag' + (s === 'annan' ? ' gold' : s === 'saknas' ? '' : ' on'), diff,
            (LABEL[k] || k) + (s === 'annan' ? ' ≠' : s === 'saknas' ? ' saknas' : ' bara på TV:n'));
        });
      } else el('div', 'dim', diff, 'Inte kollad än.');
      var row = el('div', 'btns', card), a = el('button', 'btn', row, 'Kolla');
      a.disabled = !!busyTv[d.s];
      a.onclick = function () { ask(d); };
      var lv = el('button', snaps[d.s] && snaps[d.s].valv ? 'btn' : 'pri', row, snaps[d.s] && snaps[d.s].valv ? 'Koppla valvet igen' : 'Koppla valvet');
      lv.disabled = !g || !!busyTv[d.s];
      lv.title = !g ? 'Välj grupp först' : 'TV:n hämtar sedan valvet själv';
      lv.onclick = function () { linkValv(d); };
      var p = el('button', 'btn', row, 'Skicka valvet hit');
      p.disabled = !snaps[d.s] || !g || !!busyTv[d.s];
      p.title = !snaps[d.s] ? 'Kolla TV:n först' : !g ? 'Välj grupp först' : '';
      p.onclick = function () { push(d); };
      if (hjarnanEnhet(d)) {   // hjärnan: projektorn (nycklar) och Paddan (lägenhetens bilder)
        var hb = el('button', snaps[d.s] && snaps[d.s].hjarnan ? 'btn' : 'pri', row, snaps[d.s] && snaps[d.s].hjarnan ? 'Koppla hjärnan igen' : 'Koppla hjärnan');
        hb.disabled = !!busyTv[d.s];
        hb.title = hjarnanEnhet(d) === 'paddan' ? 'Paddan hämtar sedan lägenhetens bilder från Mac minin' : 'Projektorn hämtar sedan sina nycklar från hjärnan på Mac minin (valvet finns kvar som reserv)';
        hb.onclick = function () {
          var box = el('div', 'hjarnan', card);
          el('p', 'dim', box, 'Klistra in paketet som Mac minin lade i urklippet (koppla-tv.sh). Det visas inte och sparas inte här.');
          var inp = el('input', '', box);
          inp.type = 'password'; inp.autocomplete = 'off'; inp.placeholder = 'Klistra in här'; inp.style.width = '100%';
          var go = el('button', 'pri', box, 'Skicka till ' + (hjarnanEnhet(d) === 'paddan' ? 'Paddan' : 'projektorn'));
          go.onclick = function () { var v = inp.value; inp.value = ''; box.remove(); linkHjarnan(d, v); };
          hb.disabled = true;
          inp.focus();
        };
      }
      var t = el('button', 'btn', row, 'Ta TV:ns nycklar till valvet');
      t.disabled = !snaps[d.s] || !g || !!busyTv[d.s];
      t.onclick = function () {
        if (!t.dataset.sure) { t.dataset.sure = '1'; t.textContent = 'Tryck igen: TV:ns värden ersätter valvets'; return; }
        take(d);
      };
    });
  }

  // MARK: - Start

  function loadBook() {
    if (!loggedIn()) { BOOK = null; return; }
    Valv.book.load().then(function (r) { BOOK = r.data; bookErr = ''; draw(); }, function (e) { bookErr = e.message; draw(); });
  }

  $('back').href = (window.WEBB_home || String)('index.html');
  $('lf').addEventListener('submit', function (e) { e.preventDefault(); });
  $('lgo').addEventListener('click', function (e) {
    e.preventDefault();
    var m = $('lmsg');
    m.className = 'msg'; m.textContent = 'Låser upp…';
    $('lgo').disabled = true;
    Valv.login($('lp').value, '', false).then(function (r) {
      $('lgo').disabled = false;
      if (r.nytt) { m.className = 'msg err'; m.textContent = 'Inget valv med den frasen. Stämmer den? Ett nytt valv skapas i My TV → Inställningar → O.R.T.I.-valvet.'; return; }
      if (!r.ok) { m.className = 'msg err'; m.textContent = 'Valvet: ' + (r.error || 'fel'); return; }
      m.textContent = '';
      $('lp').value = '';
      loadBook();
      draw();
    }, function (er) { $('lgo').disabled = false; m.className = 'msg err'; m.textContent = er.message; });
  });
  $('sync').onclick = function () {
    toast('Synkar…');
    Valv.sync().then(function (r) { toast(r.ok ? 'Synkat med valvet' : 'Valvet: ' + r.error); loadBook(); draw(); });
  };
  Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) { b.onclick = function () { show(b.dataset.t); }; });

  fetch('kopplingar.json', {cache: 'no-cache'}).then(function (r) { return r.json(); }).then(function (j) { REG = j; draw(); })
    .catch(function () { toast('Kopplingslistan gick inte att läsa'); });
  if (loggedIn()) { Valv.sync().then(function () { draw(); }); loadBook(); }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && loggedIn()) Valv.sync().then(draw); });
  show(({valv: 1, kopp: 1, tv: 1})[(location.hash || '').slice(1)] ? location.hash.slice(1) : 'valv');
})();
