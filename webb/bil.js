/*
 * Fliken Garage (id 'bil') i O.R.T.I. på webben (bara webbversionen: webb/mobil.html, inte TV-apparna). Bilarna från MyPeugeot och
 * MyToyota, hämtade av bilservern (proxy/bil, var 15:e minut även när appen är stängd).
 *
 * Valvet (Yuris beslut 2026-12-03, väg B): inloggningarna ligger i O.R.T.I.-valvet, krypterade med huvudfrasen, i en egen
 * post (Valv.post('bil')): {v, url, peugeot: {refresh, at}, toyota: {epost, losen, at}, tank: […], bilar: {<bil>: {tank}}}.
 * Bilservern har en egen krypterad kopia så att den kan hämta när appen är stängd. Kontot hos bilservern räknas fram ur
 * huvudfrasen (Valv.ident('bil')). Försvinner serverns kopia (ny server) skickas inloggningarna dit igen från valvet.
 * Tankningsloggen finns bara i valvet. Inget om bilarna sparas i webbläsaren utom vilken bil som visas.
 *
 * Kartor: OpenStreetMap (Leaflet) i appen, stationer och laddare från OpenStreetMap (Overpass), vägbeskrivning i Apple
 * Kartor. Bensinpriset fyller Yuri i själv när han tankar (inga automatiska priser). Resor: TomTom-nyckeln (Jobbet).
 */
window.MobilBil = function (api) {
  'use strict';

  var el = api.el, toast = api.toast, HUD = api.HUD, Sheet = api.Sheet;
  var DEFAULT_URL = 'https://orti-bil.ynafcop90.workers.dev';
  var HOME = api.ROUTE.a, WORK = api.ROUTE.b;
  var VALD = 'webb.bil.vald';
  var LEAFLET = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
  var OVERPASS = 'https://overpass-api.de/api/interpreter';

  var post = null, vault = {data: null, rev: undefined}, srv = null, view = null, busy = false, restored = {};

  // MARK: - Hjälpare

  function nf(n, d) { return n == null || !isFinite(n) ? '–' : Number(n).toLocaleString('sv-SE', {minimumFractionDigits: d || 0, maximumFractionDigits: d || 0}); }
  function hhmm(ms) { return ms ? api.hhmm(ms) : '–'; }
  function when(ms) {
    if (!ms) return '–';
    var d = new Date(ms), today = new Date();
    if (d.toDateString() === today.toDateString()) return 'idag ' + hhmm(ms);
    return d.getDate() + '/' + (d.getMonth() + 1) + ' ' + hhmm(ms);
  }
  function day(ms) { var d = new Date(ms); return d.getDate() + ' ' + ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'][d.getMonth()]; }
  function km(a, b) {
    var R = 6371, dLat = (b[0] - a[0]) * Math.PI / 180, dLon = (b[1] - a[1]) * Math.PI / 180;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * Math.PI / 180) * Math.cos(b[0] * Math.PI / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function appleMaps(lat, lon, name) { return 'https://maps.apple.com/?daddr=' + lat + ',' + lon + (name ? '&q=' + encodeURIComponent(name) : '') + '&dirflg=d'; }
  function btn(p, cls, label, fn) { var b = el('button', cls, p, label); b.onclick = fn; return b; }
  function rows(p, list) {
    list.forEach(function (x) {
      if (!x) return;
      var r = el('div', 'hrow' + (x[2] ? ' ' + x[2] : ''), p); el('span', 'k', r, x[0]); el('span', 'v', r, x[1]);
    });
  }
  function sec(p, t) { el('div', 'bsec', p, t); }
  function shead(b, t, s) { b.className = 'bsheet'; var h = el('div', 'bshead', b); el('span', 'tag', h, 'O.R.T.I.'); el('b', '', h, t); if (s) el('span', 's', h, s); }
  function field(p, label, value, opts) {
    opts = opts || {};
    var r = el('label', 'bfld' + (opts.cls ? ' ' + opts.cls : ''), p); el('span', '', r, label);
    var i = el(opts.area ? 'textarea' : 'input', '', r);
    if (!opts.area) i.type = opts.type || 'text';
    if (opts.mode) i.inputMode = opts.mode;
    if (opts.auto) i.autocomplete = opts.auto;
    if (opts.ph) i.placeholder = opts.ph;
    i.value = value == null ? '' : value;
    if (opts.ro) i.readOnly = true;
    if (opts.hint) el('small', '', r, opts.hint);
    return i;
  }
  function numIn(v) { var n = parseFloat(String(v || '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : null; }
  function vald() { try { return localStorage.getItem(VALD) || ''; } catch (e) { return ''; } }
  function setVald(k) { try { localStorage.setItem(VALD, k); } catch (e) {} }
  function dold(x) { return !!((vault.data && vault.data.bilar && vault.data.bilar[x.bil]) || {}).dold; }
  /** Bilen med Yuris eget namn (valvet: bilar[<bil>].namn) om han gett den ett. */
  function named(x) {
    var v = (vault.data && vault.data.bilar && vault.data.bilar[x.bil]) || {}, o = x;
    if (v.namn) o = Object.assign({}, o, {namn: v.namn});
    if (v.ikon || o.ikon) o = Object.assign({}, o, {ikon: v.ikon || null});
    return o;
  }
  function bilar() { return ((view && view.bilar) || []).filter(function (x) { return !dold(x); }).map(named); }
  function dolda() { return ((view && view.bilar) || []).filter(dold).map(named); }
  function setDold(x, on) {
    return vaultSave(function (d) { d.bilar[x.bil] = Object.assign({}, d.bilar[x.bil], {dold: on || undefined}); })
      .then(function () { render(); }, function (e) { toast(e.message); });
  }
  function bil() { var b = bilar(), k = vald(); return b.filter(function (x) { return x.bil === k; })[0] || b[0] || null; }
  function fuelCar(b) { return b && b.drivmedel !== 'el'; }
  function DOOR(id) { return {forare: 'Förardörr', passagerare: 'Passagerare', bakvanster: 'Bak vänster', bakhoger: 'Bak höger', baklucka: 'Baklucka', motorhuv: 'Motorhuv'}[id] || id; }
  var WARN = {WasherFluidLow: 'Spolarvätska låg', OilLevelLow: 'Oljenivå låg', EngineOilLevelLow: 'Oljenivå låg', BrakeFluidLow: 'Bromsvätska låg',
    CoolantLevelLow: 'Kylvätska låg', TyrePressureLow: 'Lågt däcktryck', TirePressureLow: 'Lågt däcktryck', OilPressureLow: 'Oljetryck lågt',
    'Low fuel': 'Lite bränsle', 'Low Fuel': 'Lite bränsle', 'Low fuel level': 'Lite bränsle', 'Check engine': 'Motorlampan', 'Tire pressure': 'Däcktryck', 'Low tire pressure': 'Lågt däcktryck',
    'Washer fluid': 'Spolarvätska', 'Low washer fluid': 'Spolarvätska låg', 'Oil': 'Olja', 'Low oil pressure': 'Oljetryck lågt', 'Brake': 'Bromsar', 'Battery': 'Batteri', 'Maintenance': 'Service'};
  function warnName(n) { return WARN[n] || String(n || 'Varning').replace(/([a-z])([A-Z])/g, '$1 $2'); }

  // Var bilen står i ord: Hemma/Jobbet inom 200 m, annars gatan från OpenStreetMap (Nominatim, en gång per plats).
  var places = {};
  function plats(b, done) {
    if (!b.pos) { done(''); return; }
    var at = [b.pos.lat, b.pos.lon];
    if (km(at, HOME.at) < 0.2) { done('Hemma · ' + HOME.name); return; }
    if (km(at, WORK.at) < 0.2) { done('Jobbet · ' + WORK.name); return; }
    if (b.pos.plats && !/^last parked$/i.test(b.pos.plats)) { done(b.pos.plats); return; }
    var k = at[0].toFixed(4) + ',' + at[1].toFixed(4);
    if (places[k]) { done(places[k]); return; }
    fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=sv&lat=' + at[0] + '&lon=' + at[1])
      .then(function (r) { return r.json(); }).then(function (j) {
        var a = j.address || {};
        var street = [a.road || a.pedestrian || a.footway, a.house_number].filter(Boolean).join(' ');
        var town = a.city_district || a.suburb || a.city || a.town || a.village || '';
        places[k] = [street, town].filter(Boolean).join(', ') || (j.display_name || '').split(',').slice(0, 2).join(',');
        done(places[k]);
      }).catch(function () { done(nf(at[0], 4) + ', ' + nf(at[1], 4)); });
  }
  function platsRow(p, b) {
    if (!b.pos) return;
    var r = el('div', 'hrow', p); el('span', 'k', r, 'PLATS'); var v = el('span', 'v', r, '…');
    plats(b, function (t) { v.textContent = String(t).toUpperCase(); });
  }

  // MARK: - Valvet och bilservern

  function vaultLoad() {
    post = post || Valv.post('bil');
    return post.load().then(function (r) {
      vault = {data: r.data || {v: 1, tank: [], bilar: {}}, rev: r.rev};
      vault.data.tank = vault.data.tank || []; vault.data.bilar = vault.data.bilar || {};
      return vault.data;
    });
  }
  /** Ändrar valvets bilpost (change(data)) och sparar; hann en annan enhet före görs ändringen om på det senaste. */
  function vaultSave(change) {
    post = post || Valv.post('bil');
    return (function attempt(left) {
      change(vault.data);
      return post.save(vault.data, vault.rev).then(function (w) { vault.rev = w.rev; return vault.data; }, function (e) {
        if (e.konflikt && left > 0) {
          vault = {data: e.data || {v: 1, tank: [], bilar: {}}, rev: e.rev};
          vault.data.tank = vault.data.tank || []; vault.data.bilar = vault.data.bilar || {};
          return attempt(left - 1);
        }
        throw e;
      });
    })(2);
  }
  function base() { return String((vault.data && vault.data.url) || DEFAULT_URL).replace(/\/+$/, ''); }
  function call(method, path, body) {
    return (srv ? Promise.resolve(srv) : Valv.ident('bil').then(function (s) { srv = s; return s; })).then(function (s) {
      return fetch(base() + '/k/' + s.id + path, {method: method, cache: 'no-store',
        headers: body ? {'X-Bil': s.token, 'Content-Type': 'application/json'} : {'X-Bil': s.token},
        body: body ? JSON.stringify(body) : undefined}).catch(function () {
        throw new Error('når inte bilservern (' + base().replace(/^https?:\/\//, '') + '). Är den uppsatt? Nätet kan också stoppa workers.dev');
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) { var e = new Error(j.error || 'bilservern svarade ' + r.status); e.status = r.status; e.nytt = j.nytt; throw e; }
          return j;
        });
      });
    });
  }
  /** Kontot hos bilservern (skapas första gången) och inloggningarna från valvet om servern saknar dem. */
  function connect() {
    return call('GET', '').catch(function (e) {
      if (e.status === 404) return call('POST', '/konto').then(function () { return call('GET', ''); });
      throw e;
    }).then(function (v) {
      view = v;
      var d = vault.data, jobs = [];
      if (d.peugeot && d.peugeot.refresh && !v.konton.peugeot.on && !restored.peugeot) {
        restored.peugeot = 1;
        jobs.push(call('POST', '/peugeot', {refresh: d.peugeot.refresh}).then(function (r) { view = r; return keepRefresh(r.refresh); }).catch(function () {}));
      }
      if (d.toyota && d.toyota.epost && !v.konton.toyota.on && !restored.toyota) {
        restored.toyota = 1;
        jobs.push(call('POST', '/toyota', {epost: d.toyota.epost, losen: d.toyota.losen}).then(function (r) { view = r; }).catch(function () {}));
      }
      if (v.konton.peugeot.on && !jobs.length) jobs.push(call('GET', '/nycklar').then(function (n) { return n.peugeot && keepRefresh(n.peugeot.refresh); }).catch(function () {}));
      return Promise.all(jobs).then(function () { return view; });
    });
  }
  /** Peugeot byter refresh-token när den förnyas: valvet får alltid den senaste, så att serverns kopia kan återställas. */
  function keepRefresh(tok) {
    if (!tok || (vault.data.peugeot && vault.data.peugeot.refresh === tok)) return Promise.resolve();
    return vaultSave(function (d) { d.peugeot = {refresh: tok, at: Date.now()}; }).catch(function () {});
  }

  // MARK: - Fliken

  var root = null;
  function draw() {
    root = document.getElementById('v-bil');
    root.textContent = '';
    if (!window.Valv || !Valv.on()) {
      bar(root, 'GARAGET');
      var p = HUD.panel(root, 'BILEN  ::  VALVET');
      el('p', 'hint', p.body, 'Bilarna kopplas via O.R.T.I.-valvet: logga in med huvudfrasen först (Mer → O.R.T.I.-valvet).');
      btn(el('div', 'bacts', p.body), 'hplay', 'Till valvet', function () { api.show('mer'); });
      return;
    }
    bar(root, 'GARAGET');
    el('div', 'spin', root);
    busy = true;
    vaultLoad().then(connect).then(function () { busy = false; render(); }, function (e) {
      busy = false;
      root.textContent = '';
      bar(root, 'GARAGET');
      var p = HUD.panel(root, 'BILEN  ::  FEL');
      el('p', 'hint', p.body, 'Bilarna kunde inte hämtas: ' + e.message + '.');
      var a = el('div', 'bacts', p.body);
      btn(a, 'hplay', 'Försök igen', draw);
      btn(a, 'bbtn', 'BILSERVERNS ADRESS', laggTill);
    });
  }
  function bar(p, label) {
    var hb = el('div', 'hbar', p);
    var em = el('img', 'em', hb); em.alt = ''; em.src = 'ikoner/emblem.png';
    el('span', 'tag', hb, 'O.R.T.I.');
    el('span', 'l', hb, label);
  }

  function render() {
    if (!root) return;
    var top = root.scrollTop;
    root.textContent = '';
    var list = bilar(), b = bil();
    bar(root, 'GARAGET  ::  ' + (list.length === 1 ? '1 BIL' : list.length + ' BILAR'));
    valjare(root, list, b);
    if (!b) {
      var p = HUD.panel(root, 'BILEN  ::  INGA BILAR ÄN');
      el('p', 'hint', p.body, 'Koppla MyPeugeot och MyToyota, så hämtas alla bilar på kontona hit.');
      kontoFel(p.body);
      btn(el('div', 'bacts', p.body), 'hplay', 'Lägg till bil', laggTill);
      return;
    }
    snabb(root, b);
    // Rutorna (som i Hem och Jobbet): ordningen och vilka som syns väljs under Ordna rutorna (mobil.js Rutor, vyn 'bil').
    ruta(statusPanel(root, b), 'BILEN');
    ruta(kartaPanel(root, b), 'KARTA');
    ruta(halsaPanel(root, b), 'HÄLSA');
    ruta(dorrPanel(root, b), 'DÖRRAR');
    ruta(resorPanel(root, b), 'RESOR');
    if (api.rutor) api.rutor('bil');
    var f = el('div', 'bfoot', root);
    el('span', '', f, 'Hämtas var 15:e minut · senast ' + when(view.at));
    btn(f, 'bbtn', 'HÄMTA NU', hamta);
    root.scrollTop = top;
  }
  function ruta(p, id) { if (p && p.root) p.root.setAttribute('data-ruta', id); }

  /** Karta: var bilen står, med platsen i ord. */
  function kartaPanel(p, b) {
    var h = HUD.panel(p, 'KARTA  ::  ' + b.namn.toUpperCase(), {stamp: b.pos ? when(b.pos.at || b.at).toUpperCase() : 'POSITION SAKNAS'});
    if (!b.pos) { el('p', 'hint', h.body, 'Bilen har inte skickat någon position.'); return h; }
    var box = el('div', 'bmapwrap', h.body);
    mapIn(box, [b.pos.lat, b.pos.lon], 15).then(function (mp) { if (mp) mp.L.marker([b.pos.lat, b.pos.lon], {icon: dot(mp.L, 'car', b)}).on('click', function () { ikon(b); }).addTo(mp.m); });
    platsRow(h.body, b);
    var a = el('div', 'bacts', h.body);
    btn(a, 'hplay', 'Navigera till bilen', function () { location.href = appleMaps(b.pos.lat, b.pos.lon, b.namn); });
    btn(a, 'bbtn', 'STÖRRE KARTA', function () { karta(b); });
    return h;
  }
  /** Dörrar och fönster: bara det bilen skickar. */
  function dorrPanel(p, b) {
    var open = (b.dorrar || []).filter(function (d) { return d.oppen; }).length + (b.fonster || []).filter(function (d) { return d.oppen; }).length;
    var h = HUD.panel(p, 'DÖRRAR  ::  FÖNSTER OCH LÅS', {stamp: !(b.dorrar || []).length && !b.last ? 'SKICKAS INTE' : open ? open + ' ÖPPEN' + (open > 1 ? 'A' : '') : 'ALLT STÄNGT'});
    if (!(b.dorrar || []).length && !(b.fonster || []).length && !b.last) { el('p', 'hint', h.body, 'Bilen skickar inte dörrar och lås.'); return h; }
    dorrar(h.body, b);
    return h;
  }

  function hamta() {
    toast('Hämtar bilarna …');
    call('POST', '/hamta?djup=1').then(function (v) { view = v; render(); toast('Uppdaterat ' + hhmm(v.at) + '.'); }, function (e) { toast(e.message); });
  }

  /** Bilens egen ikon i liten storlek (bilväljaren och arket Bilens ikon), i kart-temats färger. */
  function mini(p, x, val) {
    var w = el('span', 'bmini t-' + tema(), p), i = el('span', 'bpin car', w);
    i.innerHTML = bilIkon(x, val).html;
    return w;
  }
  function valjare(p, list, cur) {
    var w = el('div', 'bcars');
    p.appendChild(w);
    list.forEach(function (x) {
      var b = el('button', x === cur ? 'on' : '', w);
      var twin = list.filter(function (y) { return y.namn === x.namn; }).length > 1;
      mini(b, x);
      var t = el('div', 't', b);
      el('b', '', t, x.namn.toUpperCase() + (twin ? ' …' + String(x.vin).slice(-4) : ''));
      var lvl = x.bransle && x.bransle.procent != null ? x.bransle.procent : x.el && x.el.procent;
      el('span', '', t, (x.konto === 'peugeot' ? 'MYPEUGEOT' : 'MYTOYOTA') + (lvl != null ? ' · ' + lvl + ' %' : ''));
      b.onclick = function () { setVald(x.bil); render(); };
    });
    var add = el('button', 'add', w); el('b', '', add, '+'); el('span', '', add, 'LÄGG TILL');
    add.onclick = laggTill;
    synlig(w);
  }
  /** Rullar bilraden så att den valda bilen syns. */
  function synlig(w) {
    setTimeout(function () {
      var on = w.querySelector('.on');
      if (!on) return;
      var l = on.getBoundingClientRect().left - w.getBoundingClientRect().left + w.scrollLeft;
      if (l + on.offsetWidth > w.scrollLeft + w.clientWidth || l < w.scrollLeft) w.scrollLeft = Math.max(0, l - (w.clientWidth - on.offsetWidth) / 2);
    }, 0);
  }

  function snabb(p, b) {
    var q = el('div', 'hbtns bq', p);
    var items = [
      fuelCar(b) ? ['Tanka', 'M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M4 20h11M14 9h2.5a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8l-3-3M7 8h5', function () { stationer(b, 'fuel'); }]
        : ['Ladda', 'M13 3L5 14h6l-1 7 8-11h-6z', function () { stationer(b, 'charge'); }],
      fuelCar(b) ? ['Tankat', 'M12 3v12M7 10l5 5 5-5M5 20h14', function () { tankning(b, null); }] : null,
      ['Resor', 'M4 18c4 0 4-12 8-12s4 12 8 12M4 18h16', function () { resor(b); }],
      ['Karta', 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14', function () { karta(b); }],
      ['Detaljer', 'M4 6h16M4 12h16M4 18h10', function () { detaljer(b); }]
    ].filter(Boolean);
    if (anyCmd(b)) items.push(['Styr', 'M12 3v4M12 17v4M3 12h4M17 12h4M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z', function () { kommandon(b); }]);
    items.forEach(function (x) {
      var e = el('button', 'hbtn', q);
      e.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="' + x[1] + '"/></svg>';
      el('span', '', e, x[0].toUpperCase());
      e.onclick = x[2];
    });
  }
  function anyCmd(b) { return b.kan && Object.keys(b.kan).some(function (k) { return b.kan[k]; }); }

  function low(b) {
    if (b.bransle && b.bransle.procent != null) return b.bransle.procent <= 25 || (b.bransle.km != null && b.bransle.km <= 100);
    if (b.el && b.el.procent != null) return b.el.procent <= 20;
    return false;
  }
  function level(b) { return b.bransle && b.bransle.procent != null ? b.bransle : b.el; }

  function gauge(p, b) {
    var lv = level(b) || {}, warn = low(b), isEl = !b.bransle && !!b.el;
    var top = el('div', 'bnow', p);
    var g = el('div', 'bfuel', top);
    el('span', 'bpct' + (warn ? ' warn' : ''), g, lv.procent != null ? lv.procent + ' %' : '–');
    el('span', 'blab', g, isEl ? (b.el.laddar ? 'BATTERI · LADDAR' : 'BATTERI') : 'BRÄNSLE');
    var r = el('div', 'brange', top);
    el('b', warn ? 'warn' : '', r, lv.km != null ? nf(lv.km) : '–');
    el('span', 'bu', r, 'KM RÄCKVIDD');
    var cells = el('div', 'bcells' + (warn ? ' low' : ''), p), on = Math.round((lv.procent || 0) / 100 * 24);
    for (var i = 0; i < 24; i++) el('i', i < on ? 'on' : '', cells);
  }

  function pendingFor(b) { return ((view && view.handelser) || []).filter(function (h) { return h.bil === b.bil; }); }
  function lastPrice(b) {
    var t = (vault.data.tank || []).filter(function (x) { return x.bil === b.bil && x.pris; }).sort(function (x, y) { return y.at - x.at; })[0];
    return t ? t.pris : null;
  }
  function krKm(b) { var p = lastPrice(b), l = consumption(b); return p && l ? p * l / 100 : null; }
  /** l/100 km: bilens eget snitt (Peugeot; Toyotas månad), annars räknat mellan dina tankningar. */
  function consumption(b) {
    if (!fuelCar(b)) return null;
    if (b.snitt) return b.snitt;
    var t = (vault.data.tank || []).filter(function (x) { return x.bil === b.bil && x.liter && x.km; }).sort(function (x, y) { return x.km - y.km; });
    if (t.length < 2) return null;
    var dist = t[t.length - 1].km - t[0].km, lit = t.slice(1).reduce(function (s, x) { return s + x.liter; }, 0);
    return dist > 100 ? Math.round(lit / dist * 1000) / 10 : null;
  }

  function statusPanel(p, b) {
    var h = HUD.panel(p, 'BILEN  ::  ' + b.namn.toUpperCase(), {stamp: when(b.at).toUpperCase(), cls: 'hbil'});
    var body = h.body;
    pendingFor(b).forEach(function (ev) {
      var a = el('div', 'balert', body);
      el('b', '', a, ev.typ === 'laddning' ? 'LADDNING' : 'TANKNING UPPTÄCKT');
      el('span', '', a, when(ev.at) + ' · ' + ev.fran + ' % → ' + ev.till + ' %' + (ev.typ === 'tankning' ? ' · tryck för att fylla i priset' : ''));
      a.onclick = function () { if (ev.typ === 'tankning') tankning(b, ev); else klar(ev); };
    });
    if (low(b) && !pendingFor(b).length) {
      var w = el('div', 'balert', body);
      el('b', '', w, fuelCar(b) ? 'DAGS ATT TANKA' : 'DAGS ATT LADDA');
      el('span', '', w, 'Tryck för närmaste ' + (fuelCar(b) ? 'stationer' : 'laddare'));
      w.onclick = function () { stationer(b, fuelCar(b) ? 'fuel' : 'charge'); };
    }
    gauge(body, b);
    var st = el('div', 'bstate', body);
    if (b.last) el('span', 'bchip' + (b.last === 'last' ? ' ok' : ' bad'), st, b.last === 'last' ? 'LÅST' : 'OLÅST');
    if (b.rorsig != null) el('span', 'bchip', st, b.rorsig ? 'KÖR' + (b.fart ? ' ' + nf(b.fart) + ' KM/H' : '') : 'PARKERAD');
    if (b.motor != null) el('span', 'bchip', st, b.motor ? 'MOTOR PÅ' : 'MOTOR AV');
    if (b.el && b.el.kontakt) el('span', 'bchip', st, b.el.laddar ? 'LADDAR' + (b.el.kvarMin ? ' · ' + Math.round(b.el.kvarMin / 6) / 10 + ' H KVAR' : '') : 'I LADDAREN');
    if (b.larm) el('span', 'bchip', st, 'LARM PÅ');
    var open = (b.dorrar || []).filter(function (d) { return d.oppen; }).concat((b.fonster || []).filter(function (d) { return d.oppen; }));
    if (open.length) el('span', 'bchip bad', st, open.length + ' ÖPPEN' + (open.length > 1 ? 'A' : ''));
    var c = consumption(b), k = krKm(b), w2 = (b.varningar || []);
    rows(body, [
      c ? ['SNITT', nf(c, 1) + ' L/100 KM' + (k ? '  ·  ' + nf(k, 2) + ' KR/KM' : '')] : null,
      b.km != null ? ['MÄTARE', nf(b.km) + ' KM'] : null,
      b.service && (b.service.km != null || b.service.dagar != null) ? ['SERVICE', [b.service.km != null ? 'OM ' + nf(b.service.km) + ' KM' : '', b.service.dagar != null ? nf(b.service.dagar) + ' DAGAR' : ''].filter(Boolean).join(' · ')] : null,
      b.batteri12 != null ? ['12V-BATTERI', nf(b.batteri12) + ' %' + (b.batteri12 < 30 ? ' · LÅGT' : ' · OK'), b.batteri12 < 30 ? 'warn' : ''] : null,
      b.varningar === null ? null : ['VARNINGAR', w2.length ? w2.map(function (x) { return warnName(x.namn).toUpperCase(); }).join(', ') : 'INGA', w2.length ? 'warn' : ''],
    ]);
    platsRow(body, b);
    var a = el('div', 'bacts', body);
    if (fuelCar(b)) btn(a, 'hplay', low(b) ? 'HITTA STATION' : 'TANKA', function () { stationer(b, 'fuel'); });
    else btn(a, 'hplay', 'Hitta laddare', function () { stationer(b, 'charge'); });
    if (b.pos) btn(a, 'bbtn', 'NAVIGERA TILL BILEN', function () { location.href = appleMaps(b.pos.lat, b.pos.lon, b.namn); });
    if (anyCmd(b)) btn(a, 'bbtn', 'STYR BILEN', function () { kommandon(b); });
    else if (b.konto === 'peugeot') btn(a, 'bbtn dis', 'LÅS · MED MAC MINI', function () { toast('Peugeots lås och tuta kräver Mac minin (Home Assistant).'); });
    kontoFel(body, b.konto);
    return h;
  }
  function kontoFel(p, only) {
    ['peugeot', 'toyota'].forEach(function (k) {
      var s = view && view.konton[k];
      if (!s || !s.on || !s.fel || (only && only !== k)) return;
      var e = el('div', 'balert err', p);
      el('b', '', e, (k === 'peugeot' ? 'MYPEUGEOT' : 'MYTOYOTA') + ' SVARAR INTE');
      el('span', '', e, s.fel + (s.at ? ' · senast ok ' + when(s.at) : '') + '. Tryck för att koppla igen.');
      e.onclick = laggTill;
    });
  }

  function halsaPanel(p, b) {
    var w = b.varningar || [];
    var h = HUD.panel(p, 'HÄLSA  ::  SERVICE', {stamp: b.varningar === null ? '' : w.length ? w.length + ' VARNING' + (w.length > 1 ? 'AR' : '') : 'INGA VARNINGAR'});
    halsa(h.body, b, false);
    return h;
  }
  function halsa(p, b, full) {
    if (b.service && (b.service.km != null || b.service.dagar != null)) {
      sec(p, 'SERVICE');
      var sv = el('div', 'bsvc', p);
      var s1 = el('div', '', sv); el('b', '', s1, b.service.km != null ? nf(b.service.km) : '–'); el('span', '', s1, 'KM KVAR');
      var s2 = el('div', '', sv); el('b', '', s2, b.service.dagar != null ? nf(b.service.dagar) : '–'); el('span', '', s2, 'DAGAR KVAR');
      if (b.service.dagar != null) { var bar0 = el('div', 'bbar', p); el('i', '', bar0).style.width = Math.max(3, Math.min(100, b.service.dagar / 365 * 100)) + '%'; }
    }
    var m = [
      b.olja != null ? ['OLJA', nf(b.olja) + ' °C'] : null,
      b.kyl != null ? ['KYLVÄTSKA', nf(b.kyl) + ' °C'] : null,
      b.batteri12 != null ? ['12V-BATTERI', nf(b.batteri12) + ' %'] : null,
      b.ute != null ? ['UTE', nf(b.ute, 0) + ' °C'] : null,
      consumption(b) ? ['FÖRBRUKNING', nf(consumption(b), 1) + ' L/100 KM' + (b.snittKalla ? ' · ' + String(b.snittKalla).toUpperCase() : '')] : null,
      b.resor30 ? ['30 DAGAR', nf(b.resor30.km) + ' KM · ' + nf(b.resor30.liter, 1) + ' L'] : null,
      b.el && b.el.km != null && b.el.kmMedAc ? ['MED AC', nf(b.el.kmMedAc) + ' KM'] : null,
      b.manad ? ['I MÅNADEN', nf(b.manad.km) + ' KM' + (b.manad.liter ? ' · ' + nf(b.manad.liter, 1) + ' L' : '')] : null
    ].filter(Boolean);
    if (m.length) { sec(p, b.drivmedel === 'el' ? 'BATTERI OCH KÖRNING' : 'MOTOR OCH BATTERI'); rows(p, m); }
    sec(p, 'VARNINGSLAMPOR');
    var wl = el('div', 'bwarn', p);
    if (b.varningar === null) {
      var u = el('div', 'na', wl); el('span', '', u, 'Bilen har inte skickat varningar'); el('b', '', u, 'OKÄNT');
    } else if (!b.varningar.length) {
      var ok = el('div', '', wl); el('span', '', ok, 'Inga varningslampor lyser'); el('b', '', ok, 'OK');
    } else b.varningar.forEach(function (x) { var r = el('div', 'bad', wl); el('span', '', r, warnName(x.namn)); el('b', '', r, x.at ? day(x.at).toUpperCase() : 'LYSER'); });
    el('p', 'bnote', p, 'Olja och spolarvätska syns som varning när de är låga, inte som nivå. Däcktryck skickas inte.');
    if (!full) return;
    if ((b.dorrar || []).length || (b.fonster || []).length || b.last) {
      sec(p, 'DÖRRAR, FÖNSTER OCH LARM');
      dorrar(p, b);
    }
  }
  function dorrar(p, b) {
    var dr = el('div', 'bdoors', p);
    var openIds = {};
    (b.dorrar || []).forEach(function (d) { if (d.oppen) openIds[d.id] = 1; });
    dr.innerHTML = '<svg viewBox="0 0 120 220"><rect x="22" y="10" width="76" height="200" rx="30" class="body"/>' +
      '<rect x="32" y="52" width="56" height="34" rx="8" class="glass"/><rect x="32" y="140" width="56" height="26" rx="8" class="glass"/>' +
      '<path d="M20 70v46" class="door' + (openIds.forare ? ' open' : '') + '"/><path d="M100 70v46" class="door' + (openIds.passagerare ? ' open' : '') + '"/>' +
      '<path d="M20 122v40" class="door' + (openIds.bakvanster ? ' open' : '') + '"/><path d="M100 122v40" class="door' + (openIds.bakhoger ? ' open' : '') + '"/>' +
      '<path d="M40 208h40" class="door' + (openIds.baklucka ? ' open' : '') + '"/><path d="M40 12h40" class="door' + (openIds.motorhuv ? ' open' : '') + '"/></svg>';
    var dl = el('div', 'bdl', dr);
    (b.dorrar || []).forEach(function (d) { var r = el('div', d.oppen ? 'bad' : '', dl); el('span', '', r, DOOR(d.id)); el('b', '', r, d.oppen ? 'ÖPPEN' : 'STÄNGD'); });
    (b.fonster || []).forEach(function (d) { var r = el('div', d.oppen ? 'bad' : '', dl); el('span', '', r, 'Fönster ' + DOOR(d.id).toLowerCase()); el('b', '', r, d.oppen ? 'ÖPPET' : 'STÄNGT'); });
    if (b.last) { var l = el('div', '', dl); el('span', '', l, 'Lås'); el('b', '', l, b.last === 'last' ? 'LÅST' : 'OLÅST'); }
    if (b.larm != null) { var a = el('div', '', dl); el('span', '', a, 'Larm'); el('b', '', a, b.larm ? 'PÅ' : 'AV'); }

  }

  function resorPanel(p, b) {
    var h = HUD.panel(p, 'RESOR  ::  KOSTNAD', {stamp: lastPrice(b) ? nf(lastPrice(b), 2) + ' KR/L' : ''});
    resorBody(h.body, b, true);
    return h;
  }
  function month(at) { var d = new Date(at); return d.getFullYear() * 12 + d.getMonth(); }
  function resorBody(p, b, kort) {
    var k = krKm(b), now = month(Date.now());
    var spend = (vault.data.tank || []).filter(function (x) { return x.bil === b.bil && month(x.at) === now; }).reduce(function (s, x) { return s + (x.summa || 0); }, 0);
    var big = el('div', 'bsvc', p);
    var s1 = el('div', '', big); el('b', '', s1, k ? nf(k, 2) : '–'); el('span', '', s1, 'KR PER KM');
    var s2 = el('div', '', big); el('b', 'gold', s2, nf(spend)); el('span', '', s2, 'KR I ' + ['JANUARI', 'FEBRUARI', 'MARS', 'APRIL', 'MAJ', 'JUNI', 'JULI', 'AUGUSTI', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DECEMBER'][new Date().getMonth()]);
    if (!fuelCar(b)) el('p', 'bnote', p, 'Elbilen: kostnaden per km räknas inte än (bara bensin och hybrid).');
    else if (!k) el('p', 'bnote', p, 'Fyll i priset när du tankar (Tankat), så räknas kostnaden per km ut.');
    sec(p, 'PENDLINGEN');
    var pend = el('div', '', p);
    commute(pend, b);
    if (kort) {
      var a = el('div', 'bacts', p);
      btn(a, 'bbtn', 'RÄKNA EN RESA', function () { resor(b); });
      btn(a, 'bbtn', 'ALLA TANKNINGAR', function () { resor(b); });
    }
  }
  function tomtomKey() { return String(api.jpref('tomtomKey', '') || '').trim(); }
  function route(from, to) {
    var key = tomtomKey();
    if (!key) return Promise.reject(new Error('TomTom-nyckeln saknas (Mer → TomTom-nyckel)'));
    return fetch('https://api.tomtom.com/routing/1/calculateRoute/' + from.join(',') + ':' + to.join(',') + '/json?traffic=true&travelMode=car&routeType=fastest&key=' + encodeURIComponent(key))
      .then(function (r) { if (!r.ok) throw new Error('TomTom ' + r.status); return r.json(); })
      .then(function (j) {
        var r = j.routes && j.routes[0], s = r && r.summary; if (!s) throw new Error('ingen väg');
        var pts = [];
        (r.legs || []).forEach(function (l) { (l.points || []).forEach(function (q) { pts.push([q.latitude, q.longitude]); }); });
        return {km: s.lengthInMeters / 1000, min: Math.round(s.travelTimeInSeconds / 60), pts: pts};
      });
  }
  function commute(p, b) {
    var k = krKm(b);
    var r = el('div', '', p);
    rows(r, [['HEM → JOBBET', '…']]);
    route(HOME.at, WORK.at).then(function (x) {
      r.textContent = '';
      rows(r, [
        ['HEM → JOBBET', nf(x.km, 1) + ' KM · ' + x.min + ' MIN' + (k ? ' · ' + nf(x.km * k) + ' KR' : '')],
        k ? ['TUR OCH RETUR', nf(x.km * 2, 1) + ' KM · ' + nf(x.km * 2 * k) + ' KR'] : null,
        k ? ['PER MÅNAD', '21 DAGAR · ' + nf(x.km * 2 * k * 21) + ' KR'] : null
      ]);
    }, function (e) { r.textContent = ''; el('p', 'bnote', r, e.message + '.'); });
  }

  // MARK: - Ark: lägg till bil, konton, PIN

  function laggTill() {
    var b = Sheet.open(laggTill);
    shead(b, 'LÄGG TILL BIL', 'ALLA BILAR PÅ KONTONA HÄMTAS AUTOMATISKT');
    var k = (view && view.konton) || {peugeot: {}, toyota: {}};
    var l = el('div', 'bapps', b);
    [['peugeot', 'MyPeugeot', 'Peugeot (Stellantis)'], ['toyota', 'MyToyota', 'Toyota']].forEach(function (x) {
      var s = k[x[0]] || {}, n = bilar().filter(function (c) { return c.konto === x[0]; }).length;
      var r = el('div', 'bapp' + (s.on ? ' ok' : ''), l);
      var t = el('div', '', r); el('b', '', t, x[1]);
      el('span', '', t, s.on ? (s.fel ? 'Fel: ' + s.fel : 'Kopplad · ' + n + ' bil' + (n === 1 ? '' : 'ar')) : x[2] + ' · inte kopplad');
      if (!s.on) el('em', '', r, 'KOPPLA').onclick = function () { (x[0] === 'peugeot' ? pSec : tSec).scrollIntoView({behavior: 'smooth'}); };
      if (s.on) {
        el('em', 'on', r, 'KOPPLAD');
        var rm = el('em', 'rm', r, 'TA BORT');
        rm.onclick = function () {
          if (!confirm('Ta bort ' + x[1] + ' från O.R.T.I.? Inloggningen tas bort från valvet och bilservern.')) return;
          call('DELETE', '/' + x[0]).then(function (v) {
            view = v; restored[x[0]] = 1;
            return vaultSave(function (d) { delete d[x[0]]; });
          }).then(function () { toast(x[1] + ' borttaget.'); Sheet.pop(); laggTill(); render(); }, function (e) { toast(e.message); });
        };
      }
    });

    var hid = dolda();
    if (hid.length) {
      sec(b, 'DOLDA BILAR');
      var hl = el('div', 'bwarn', b);
      hid.forEach(function (x) {
        var r = el('div', 'na', hl); el('span', '', r, x.namn + ' · …' + String(x.vin).slice(-6));
        var v = el('b', '', r, 'VISA'); v.style.cursor = 'pointer';
        v.onclick = function () { setDold(x, false).then(function () { Sheet.pop(); laggTill(); }); };
      });
    }
    var pSec = el('div', 'bsec', b, 'MYPEUGEOT');
    var pinfo = el('ol', 'bsteps', b);
    ['Gör det här på Macen i Chrome (inte i mobilen: där öppnas MyPeugeot-appen och tar koden).',
      'Tryck Öppna Peugeots inloggning. I den nya fliken: öppna utvecklarverktygen (⌥⌘I), fliken Nätverk, kryssa i Bevara logg och skriv code= i filtret – innan du loggar in.',
      'Logga in med ditt MyPeugeot-konto och godkänn. Sidan blir tom. I Nätverk syns en rad med oauth2redirect (eller authorize med status 302).',
      'Högerklicka raden → Kopiera → Kopiera URL (eller öppna den: Rubriker → location: mymap://oauth2redirect/se?code=…). Klistra in nedan och tryck Koppla direkt – koden gäller bara några minuter.'
    ].forEach(function (t) { el('li', '', pinfo, t); });
    var pa = el('div', 'bacts', b);
    btn(pa, 'bbtn', 'ÖPPNA PEUGEOTS INLOGGNING', function () {
      call('GET', '/peugeot/start').then(function (r) { window.open(r.url, '_blank'); }, function (e) { toast(e.message); });
    });
    var pf = el('div', 'bform', b);
    var code = field(pf, 'KOD', '', {area: true, ph: 'mymap://oauth2redirect/se?code=…'});
    var pb = el('div', 'bacts', b);
    btn(pb, 'hplay', 'Koppla MyPeugeot', function () {
      if (!code.value.trim()) { toast('Klistra in koden först.'); return; }
      toast('Kopplar MyPeugeot …');
      call('POST', '/peugeot', {kod: code.value}).then(function (r) {
        view = r; restored.peugeot = 1;
        return vaultSave(function (d) { d.peugeot = {refresh: r.refresh, at: Date.now()}; });
      }).then(function () { toast('MyPeugeot kopplat: ' + bilar().filter(function (c) { return c.konto === 'peugeot'; }).length + ' bil(ar).'); Sheet.close(); render(); },
        function (e) { toast(e.message); });
    });

    var tSec = el('div', 'bsec', b, 'MYTOYOTA');
    var tf = el('div', 'bform', b);
    var te = field(tf, 'E-POST', (vault.data.toyota && vault.data.toyota.epost) || '', {type: 'email', auto: 'username'});
    var tp = field(tf, 'LÖSENORD', '', {type: 'password', auto: 'current-password'});
    el('p', 'bnote', b, 'Samma inloggning som i MyToyota-appen. Den sparas i valvet (krypterad med huvudfrasen) och som en krypterad kopia hos bilservern, så att bilarna hämtas även när O.R.T.I. är stängt.');
    var tb = el('div', 'bacts', b);
    btn(tb, 'hplay', 'Koppla MyToyota', function () {
      if (!te.value.trim() || !tp.value) { toast('Fyll i e-post och lösenord.'); return; }
      toast('Loggar in hos Toyota …');
      var cred = {epost: te.value.trim(), losen: tp.value};
      call('POST', '/toyota', cred).then(function (r) {
        view = r; restored.toyota = 1;
        return vaultSave(function (d) { d.toyota = {epost: cred.epost, losen: cred.losen, at: Date.now()}; });
      }).then(function () { toast('MyToyota kopplat: ' + bilar().filter(function (c) { return c.konto === 'toyota'; }).length + ' bil(ar).'); Sheet.close(); render(); },
        function (e) { toast(e.message); });
    });

    sec(b, 'KOMMANDON (TOYOTA)');
    el('p', 'bnote', b, view && view.pin ? 'En PIN är vald. Den behövs för att låsa, låsa upp och de andra kommandona.' : 'Välj en PIN (4–8 siffror) innan du kan styra bilarna härifrån.');
    var kf = el('div', 'bform', b);
    var old = view && view.pin ? field(kf, 'NUVARANDE PIN', '', {type: 'password', mode: 'numeric'}) : null;
    var np = field(kf, view && view.pin ? 'NY PIN' : 'PIN', '', {type: 'password', mode: 'numeric'});
    btn(el('div', 'bacts', b), 'bbtn', view && view.pin ? 'BYT PIN' : 'SPARA PIN', function () {
      call('POST', '/pin', {pin: np.value.trim(), gammal: old ? old.value.trim() : ''}).then(function () {
        view.pin = true; toast('PIN sparad.'); Sheet.pop(); laggTill();
      }, function (e) { toast(e.message); });
    });

    sec(b, 'BILSERVERN');
    var sf = el('div', 'bform', b);
    var su = field(sf, 'ADRESS', base(), {hint: 'Från satt-upp.command (proxy/bil). Standard: ' + DEFAULT_URL.replace('https://', '')});
    btn(el('div', 'bacts', b), 'bbtn', 'SPARA ADRESSEN', function () {
      var v = su.value.trim().replace(/\/+$/, '');
      vaultSave(function (d) { if (v && v !== DEFAULT_URL) d.url = v; else delete d.url; }).then(function () {
        srv = null; restored = {}; toast('Sparad.'); Sheet.close(); draw();
      }, function (e) { toast(e.message); });
    });
  }

  // MARK: - Ark: kommandon (Toyota)

  function kommandon(b) {
    var s = Sheet.open(function () { kommandon(b); });
    shead(s, 'STYR ' + b.namn.toUpperCase(), 'KRÄVER TOYOTAS FJÄRRTJÄNSTER · PIN');
    if (!view.pin) {
      el('p', 'hint', s, 'Välj en PIN för kommandon först.');
      btn(el('div', 'bacts', s), 'hplay', 'Välj PIN', laggTill);
      return;
    }
    var f = el('div', 'bform', s);
    var pin = field(f, 'PIN', '', {type: 'password', mode: 'numeric'});
    var g = el('div', 'bcmds', s);
    [['las', 'LÅS'], ['lasupp', 'LÅS UPP'], ['blinkers', 'VARNINGSBLINKERS'], ['lampor', 'LAMPOR'], ['tuta', 'TUTA'], ['baklucka', 'ÖPPNA BAKLUCKAN']].forEach(function (x) {
      if (!b.kan[x[0]]) return;
      btn(g, x[0] === 'lasupp' || x[0] === 'baklucka' ? 'bbtn' : 'hplay', x[1], function () {
        if (!pin.value.trim()) { toast('Skriv PIN först.'); return; }
        if ((x[0] === 'lasupp' || x[0] === 'baklucka') && !confirm(x[1] + ' på ' + b.namn + '?')) return;
        toast('Skickar …');
        call('POST', '/kommando', {bil: b.bil, kommando: x[0], pin: pin.value.trim()}).then(function () {
          toast(x[1].charAt(0) + x[1].slice(1).toLowerCase() + ' skickat. Bilen svarar inom en minut.');
        }, function (e) { toast(e.message); });
      });
    });
    el('p', 'bnote', s, 'Kommandona går via Toyota och kan ta en stund. Fungerar ett kommando inte på din bil svarar Toyota med ett fel.');
  }

  // MARK: - Ark: karta, stationer och laddare

  var leafletP = null;
  function leaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (leafletP) return leafletP;
    leafletP = new Promise(function (ok, no) {
      var c = document.createElement('link'); c.rel = 'stylesheet'; c.href = LEAFLET + 'leaflet.css'; document.head.appendChild(c);
      var s = document.createElement('script'); s.src = LEAFLET + 'leaflet.js';
      s.onload = function () { ok(window.L); }; s.onerror = function () { leafletP = null; no(new Error('kartan kunde inte laddas')); };
      document.head.appendChild(s);
    });
    return leafletP;
  }
  // Kartteman: riktiga kartor utan nyckel. O.R.T.I., Mörk och Ljus är OpenStreetMap (de mörka tonas med CSS i
  // mobil.css), Satellit är Esri World Imagery. (CARTO kräver nyckel sedan 2026 och används inte.)
  var THEMES = {
    orti: {namn: 'O.R.T.I.', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '© OpenStreetMap'},
    // Neon: eget tema i stil med en spel-GPS (mörk lila stad, turkost vatten, rosa GPS-linje). Inga spelkartor eller symboler.
    neon: {namn: 'Neon', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '© OpenStreetMap'},
    mork: {namn: 'Mörk', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '© OpenStreetMap'},
    ljus: {namn: 'Ljus', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attr: '© OpenStreetMap'},
    satellit: {namn: 'Satellit', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attr: 'Bilder © Esri, Maxar, Earthstar Geographics'}
  };
  var TEMA = 'webb.bil.karta';
  function tema() { try { var t = localStorage.getItem(TEMA); return THEMES[t] ? t : 'orti'; } catch (e) { return 'orti'; } }
  function mapIn(p, center, zoom) {
    var box = el('div', 'bmap', p);
    return leaflet().then(function (L) {
      var m = L.map(box, {zoomControl: false, attributionControl: true}).setView(center, zoom || 14), layer = null;
      function use(t) {
        if (layer) m.removeLayer(layer);
        var th = THEMES[t];
        layer = L.tileLayer(th.url, {maxZoom: 19, attribution: th.attr}).addTo(m);
        Object.keys(THEMES).forEach(function (k) { box.classList.toggle('t-' + k, k === t); });
        [].forEach.call(bar.children, function (c) { c.classList.toggle('on', c.getAttribute('data-t') === t); });
        try { localStorage.setItem(TEMA, t); } catch (e) {}
      }
      var bar = el('div', 'bmthemes', box);
      Object.keys(THEMES).forEach(function (k) {
        var b = el('button', '', bar, THEMES[k].namn); b.setAttribute('data-t', k);
        b.onclick = function (e) { e.stopPropagation(); use(k); };
      });
      L.DomEvent.disableClickPropagation(bar);
      use(tema());
      setTimeout(function () { m.invalidateSize(); }, 250);
      return {L: L, m: m, box: box, gps: []};
    }, function (e) { box.textContent = e.message; return null; });
  }
  // Bilen på kartan: en bil från sidan (fastback som 408:an), i O.R.T.I.:s isblå med guldkant.
  var CAR_SVG = '<svg viewBox="0 0 50 30"><path class="sh" d="M4 20.5c0-3 2-4.2 5-4.8l6-1.4c3.2-4.2 7.4-6.3 13-6.3 6.2 0 10.4 2.2 14.2 6.4 2.8.6 4.3 2.1 4.3 4.3v3.3c0 1-.8 1.8-1.8 1.8h-3.2a4.8 4.8 0 0 0-9.4 0H19.4a4.8 4.8 0 0 0-9.4 0H5.8c-1 0-1.8-.8-1.8-1.8z"/>' +
    '<path class="ws" d="M17.5 14.4c2.4-3 5.3-4.3 9.5-4.4v4.4zM29 10c4.2.1 7.3 1.4 10.3 4.4H29z"/>' +
    '<circle class="wh" cx="14.7" cy="23.8" r="3.6"/><circle class="wh" cx="38.2" cy="23.8" r="3.6"/>' +
    '<circle class="hub" cx="14.7" cy="23.8" r="1.3"/><circle class="hub" cx="38.2" cy="23.8" r="1.3"/>' +
    '<path class="lt" d="M43.8 17.4h2"/></svg>';
  // Fler bil-ikoner att välja mellan (Detaljer → Bilens ikon, eller tryck på bilen på kartan). Egna tecknade bilar med
  // tjock kontur, lite i Waze-andan; inga ikoner från Waze. Valet sparas per bil i valvet: bilar[<bil>].ikon = {form, farg}.
  var FORMER = {
    klassisk: {namn: 'Fastback', svg: CAR_SVG},
    bubbla: {namn: 'Bubbla', cartoon: true, svg: '<svg viewBox="0 0 50 30"><path class="sh" d="M7 21.5C7 13 14.5 6.5 25 6.5S43 13 43 21.5v.8c0 1.2-1 2.2-2.2 2.2H9.2C8 24.5 7 23.5 7 22.3z"/>' +
      '<path class="ws" d="M14 15c1.5-3.6 5-5.6 9.5-5.9V15zM26.5 9.1c4.5.3 8 2.3 9.5 5.9h-9.5z"/><path class="gl" d="M11.6 13.2c1.6-2.4 3.7-3.8 6-4.4"/>' +
      '<circle class="wh" cx="15" cy="24.4" r="4.3"/><circle class="wh" cx="35" cy="24.4" r="4.3"/><circle class="hub" cx="15" cy="24.4" r="1.6"/><circle class="hub" cx="35" cy="24.4" r="1.6"/>' +
      '<path class="lt" d="M40.6 18.6h1.6"/></svg>'},
    suv: {namn: 'SUV', cartoon: true, svg: '<svg viewBox="0 0 50 30"><path class="sh" d="M4 23v-7.5c0-1.4.9-2.4 2.3-2.7l4.2-.9 4-5.4c.6-.8 1.5-1.2 2.5-1.2h16.5c1 0 1.9.4 2.5 1.2l4.4 5.4 3.4.9c1.4.4 2.2 1.5 2.2 2.9V23c0 1-.8 1.8-1.8 1.8H5.8C4.8 24.8 4 24 4 23z"/>' +
      '<path class="ws" d="M12.5 12.3l3.4-4.6h7.6v4.6zM26 7.7h7.6l3.7 4.6H26z"/><path class="gl" d="M8 16h5"/>' +
      '<circle class="wh" cx="13.5" cy="24.5" r="4.3"/><circle class="wh" cx="36.5" cy="24.5" r="4.3"/><circle class="hub" cx="13.5" cy="24.5" r="1.6"/><circle class="hub" cx="36.5" cy="24.5" r="1.6"/>' +
      '<path class="lt" d="M44.4 16.4h1.6"/></svg>'},
    sport: {namn: 'Sport', cartoon: true, svg: '<svg viewBox="0 0 50 30"><path class="sh" d="M3 21.5c0-1.6 1-2.6 2.6-3l9-2.3c3.5-3.3 8-5 13.5-5 5 0 9 1.4 12.8 4.3l4.8 1c1.6.4 2.3 1.5 2.3 3v2.3c0 .9-.7 1.6-1.6 1.6H4.6c-.9 0-1.6-.7-1.6-1.6z"/>' +
      '<path class="ws" d="M17.5 16.2c2.6-2 6-3 10-3.1v3.1zM29.5 13.1c3.4.2 6.1 1 8.6 3.1h-8.6z"/><path class="gl" d="M7.5 19.4l5.5-1.4"/>' +
      '<circle class="wh" cx="13" cy="23.6" r="3.8"/><circle class="wh" cx="37.5" cy="23.6" r="3.8"/><circle class="hub" cx="13" cy="23.6" r="1.4"/><circle class="hub" cx="37.5" cy="23.6" r="1.4"/>' +
      '<path class="lt" d="M44.4 18.8h1.8"/></svg>'},
    bricka: {namn: 'Bricka', cartoon: true, mitt: true, svg: '<svg viewBox="0 0 50 30"><circle class="sh" cx="25" cy="15" r="12.5"/>' +
      '<path class="gy" d="M16.5 18.6v-2.3c0-.7.5-1.2 1.1-1.3l1.7-.4 1.9-2.6c.4-.5 1-.8 1.6-.8h4.4c.6 0 1.2.3 1.6.8l1.9 2.6 1.7.4c.6.1 1.1.6 1.1 1.3v2.3c0 .4-.3.7-.7.7h-1.2a1.9 1.9 0 0 0-3.7 0h-4.6a1.9 1.9 0 0 0-3.7 0h-1.2c-.4 0-.7-.3-.7-.7z"/></svg>'},
    pil: {namn: 'Pil', cartoon: true, mitt: true, svg: '<svg viewBox="0 0 50 30"><path class="sh" d="M25 2.5l10.5 23.2c.3.7-.5 1.4-1.1 1L25 21l-9.4 5.7c-.6.4-1.4-.3-1.1-1z"/><path class="gl" d="M24.2 7.5l-4.6 10.3"/></svg>'}
  };
  var FARGER = [
    {id: '', namn: 'Temats'}, {id: '#F4F7FA', namn: 'Vit'}, {id: '#AEB8C2', namn: 'Silver'}, {id: '#2A2F38', namn: 'Svart', mork: true},
    {id: '#E8433A', namn: 'Röd', mork: true}, {id: '#FF8A2B', namn: 'Orange'}, {id: '#FFC83D', namn: 'Gul'}, {id: '#47C46B', namn: 'Grön'},
    {id: '#22C7D6', namn: 'Turkos'}, {id: '#2F7DF6', namn: 'Blå', mork: true}, {id: '#8C5CFF', namn: 'Lila', mork: true}, {id: '#FF5FC8', namn: 'Rosa'}
  ];
  function ikonAv(b) {
    var v = (b && b.ikon) || {}, f = FORMER[v.form] ? v.form : 'klassisk';
    var c = FARGER.filter(function (x) { return x.id === v.farg; })[0] || FARGER[0];
    return {form: f, farg: c.id, mork: !!c.mork};
  }
  /** Bilens ikon som html (span med svg) och var den ska stå på kartan. */
  function bilIkon(b, val) {
    var v = val || ikonAv(b), f = FORMER[v.form];
    var st = v.farg ? ' style="--car:' + v.farg + ';--glyph:' + (v.mork ? '#FFFFFF' : '#0D1622') + '"' : '';
    return {html: '<span class="bcarsvg' + (f.cartoon ? ' cartoon' : '') + ' f-' + v.form + '"' + st + '>' + f.svg + '</span>', anchor: f.mitt ? [25, 15] : [25, 24]};
  }
  function dot(L, cls, label) {
    if (cls === 'car') { var ic = bilIkon(label && named(label)); // alltid valvets senaste val (arken kan öppnas igen med en äldre bil)
      return L.divIcon({className: 'bpin car', html: ic.html, iconSize: [50, 30], iconAnchor: ic.anchor}); }
    return L.divIcon({className: 'bpin ' + cls, html: label ? '<b>' + label + '</b>' : '', iconSize: [24, 24], iconAnchor: [12, 12]});
  }
  /** GPS-linjen: vägen från → till ritad på kartan (TomTom), som en glödande linje. Utan nyckel: fågelvägen, streckad. */
  function gps(mp, from, to, label) {
    if (!mp) return Promise.resolve(null);
    mp.gps.forEach(function (x) { mp.m.removeLayer(x); }); mp.gps = [];
    var info = mp.box.querySelector('.bgpsinfo') || el('div', 'bgpsinfo', mp.box);
    info.textContent = 'GPS · RÄKNAR VÄGEN…';
    var tok = mp.tok = (mp.tok || 0) + 1;
    function draw(pts, dashed) {
      var line = function (cls, w) { return mp.L.polyline(pts, {className: 'bgps ' + cls, weight: w, lineCap: 'round', lineJoin: 'round', dashArray: dashed ? '2 10' : null, interactive: false}).addTo(mp.m); };
      mp.gps = dashed ? [line('core', 3)] : [line('halo', 14), line('glow', 8), line('core', 4), line('tube', 1.5)];
      mp.m.fitBounds(pts, {padding: [36, 36], maxZoom: 16});
    }
    return route(from, to).then(function (r) {
      if (tok !== mp.tok) return null;
      draw(r.pts.length > 1 ? r.pts : [from, to], r.pts.length < 2);
      info.textContent = (label ? label + ' · ' : '') + nf(r.km, 1) + ' KM · ' + r.min + ' MIN';
      return r;
    }, function () {
      if (tok !== mp.tok) return null;
      draw([from, to], true);
      info.textContent = (label ? label + ' · ' : '') + 'FÅGELVÄGEN ' + nf(km(from, to), 1) + ' KM';
      return null;
    });
  }
  function here() {
    return new Promise(function (ok) {
      if (!navigator.geolocation) { ok(null); return; }
      navigator.geolocation.getCurrentPosition(function (p) { ok([p.coords.latitude, p.coords.longitude]); }, function () { ok(null); }, {maximumAge: 120000, timeout: 8000});
    });
  }
  /** Stationer (amenity=fuel) eller laddare (amenity=charging_station) inom 5 km från OpenStreetMap. */
  function nearby(at, kind) {
    var tag = kind === 'charge' ? 'charging_station' : 'fuel';
    var q = '[out:json][timeout:15];(node["amenity"="' + tag + '"](around:5000,' + at[0] + ',' + at[1] + ');way["amenity"="' + tag + '"](around:5000,' + at[0] + ',' + at[1] + '););out center 40;';
    return fetch(OVERPASS, {method: 'POST', body: 'data=' + encodeURIComponent(q), headers: {'Content-Type': 'application/x-www-form-urlencoded'}})
      .then(function (r) { if (!r.ok) throw new Error('OpenStreetMap svarade ' + r.status); return r.json(); })
      .then(function (j) {
        return (j.elements || []).map(function (e) {
          var lat = e.lat != null ? e.lat : e.center && e.center.lat, lon = e.lon != null ? e.lon : e.center && e.center.lon, t = e.tags || {};
          var name = [t.brand || t.operator || t.name, t.brand && t.name && t.name !== t.brand ? t.name : (t['addr:street'] || '')].filter(Boolean).join(' ').trim() || (kind === 'charge' ? 'Laddare' : 'Bensinstation');
          return {id: e.type + '/' + e.id, namn: name, adress: [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' '), lat: lat, lon: lon, km: km(at, [lat, lon]),
            uttag: kind === 'charge' ? (t['socket:type2_combo'] ? 'CCS' : t['socket:type2'] ? 'Typ 2' : '') + (t['socket:type2_combo:output'] ? ' ' + t['socket:type2_combo:output'] : '') : ''};
        }).filter(function (s) { return s.lat != null; }).sort(function (a, b) { return a.km - b.km; });
      });
  }
  function myPrice(stationId) {
    var t = (vault.data.tank || []).filter(function (x) { return x.station && x.station.id === stationId && x.pris; }).sort(function (a, b) { return b.at - a.at; })[0];
    return t ? {pris: t.pris, at: t.at} : null;
  }
  function stationer(b, kind) {
    var s = Sheet.open(function () { stationer(b, kind); }), isCharge = kind === 'charge';
    var lv = level(b) || {};
    shead(s, low(b) ? (isCharge ? 'DAGS ATT LADDA' : 'DAGS ATT TANKA') : (isCharge ? 'LADDARE NÄRA DIG' : 'STATIONER NÄRA DIG'), (lv.procent != null ? lv.procent + ' % · ' : '') + (lv.km != null ? nf(lv.km) + ' KM KVAR' : ''));
    var mapBox = el('div', '', s), list = el('div', '', s);
    el('div', 'spin', list);
    here().then(function (me) {
      var at = me || (b.pos ? [b.pos.lat, b.pos.lon] : HOME.at);
      var from = me ? 'dig' : b.pos ? 'bilen' : 'hemma';
      return Promise.all([nearby(at, kind), mapIn(mapBox, at, 13)]).then(function (r) {
        var st = r[0].slice(0, 8), mp = r[1];
        if (mp) {
          if (me) mp.L.marker(me, {icon: dot(mp.L, 'me')}).addTo(mp.m);
          if (b.pos) mp.L.marker([b.pos.lat, b.pos.lon], {icon: dot(mp.L, 'car', b)}).on('click', function () { ikon(b); }).addTo(mp.m);
          st.forEach(function (x, i) { mp.L.marker([x.lat, x.lon], {icon: dot(mp.L, i === 0 ? 'st best' : 'st', i + 1)}).addTo(mp.m); });
          if (st.length) mp.m.fitBounds(st.slice(0, 5).map(function (x) { return [x.lat, x.lon]; }).concat([at]), {padding: [24, 24]});
        }
        var rowsEl = [];
        function vald(i) {
          rowsEl.forEach(function (r, j) { r.classList.toggle('vald', j === i); });
          gps(mp, at, [st[i].lat, st[i].lon], 'TILL ' + (i + 1));
        }
        list.textContent = '';
        sec(list, 'NÄRMAST ' + from.toUpperCase());
        if (!st.length) el('p', 'hint', list, 'Hittade inga ' + (isCharge ? 'laddare' : 'stationer') + ' inom 5 km.');
        st.forEach(function (x, i) {
          var r0 = el('div', 'bstn' + (i === 0 ? ' best' : ''), list);
          rowsEl.push(r0); r0.onclick = function () { vald(i); };
          el('span', 'nr', r0, String(i + 1));
          var t = el('div', 't', r0); el('b', '', t, x.namn); el('span', '', t, [x.adress, nf(x.km, 1) + ' km', x.uttag].filter(Boolean).join(' · '));
          var pr = el('div', 'p', r0);
          if (!isCharge) { var mp0 = myPrice(x.id); el('b', '', pr, mp0 ? nf(mp0.pris, 2) + ' kr/l' : '—'); el('span', '', pr, mp0 ? 'du betalade ' + day(mp0.at) : 'inget pris än'); }
          btn(r0, 'bgo', 'KÖR', function (e) { e.stopPropagation(); location.href = appleMaps(x.lat, x.lon, x.namn); });
        });
        if (st.length && mp) vald(0);
        el('p', 'bnote', list, (isCharge ? 'Laddarna' : 'Stationerna') + ' kommer från OpenStreetMap. ' + (isCharge ? '' : 'Priset är det du själv fyllde i senast där. ') + 'Tryck på en station för att se vägen dit på kartan. KÖR öppnar Apple Kartor med vägbeskrivning.');
        if (!isCharge) btn(el('div', 'bacts', list), 'hplay', 'Jag har tankat', function () { tankning(b, null, st); });
      });
    }).catch(function (e) { list.textContent = ''; el('p', 'hint', list, 'Kunde inte hämta ' + (isCharge ? 'laddare' : 'stationer') + ': ' + e.message + '.'); });
  }
  function karta(b) {
    var s = Sheet.open(function () { karta(b); });
    shead(s, b.namn.toUpperCase(), b.pos ? 'STOD HÄR ' + when(b.pos.at || b.at).toUpperCase() : 'POSITIONEN SAKNAS');
    if (!b.pos) { el('p', 'hint', s, 'Bilen har inte skickat någon position.'); return; }
    var box = el('div', '', s), car = [b.pos.lat, b.pos.lon];
    Promise.all([mapIn(box, car, 15), here()]).then(function (r) {
      var mp = r[0], me = r[1];
      if (!mp) return;
      mp.L.marker(car, {icon: dot(mp.L, 'car', b)}).on('click', function () { ikon(b); }).addTo(mp.m);
      if (me && km(me, car) > 0.05) { mp.L.marker(me, {icon: dot(mp.L, 'me')}).addTo(mp.m); gps(mp, me, car, 'TILL BILEN'); }
    });
    platsRow(s, b);
    rows(s, [['AVSTÅND HEM', nf(km([b.pos.lat, b.pos.lon], HOME.at), 1) + ' KM']]);
    btn(el('div', 'bacts', s), 'hplay', 'Navigera till bilen', function () { location.href = appleMaps(b.pos.lat, b.pos.lon, b.namn); });
  }

  // MARK: - Ark: tankning

  function klar(ev) { return call('POST', '/handelse/' + ev.id).then(function (v) { view = v; render(); }, function () {}); }
  function tankning(b, ev, known) {
    var s = Sheet.open(function () { tankning(b, ev, known); });
    shead(s, ev ? 'TANKNING UPPTÄCKT' : 'JAG HAR TANKAT', ev ? when(ev.at).toUpperCase() + ' · ' + ev.fran + ' % → ' + ev.till + ' %' : b.namn.toUpperCase());
    sec(s, 'STATION');
    var pick = el('div', 'bpick', s), chosen = null;
    el('div', 'spin', pick);
    var at = ev && ev.pos ? [ev.pos.lat, ev.pos.lon] : b.pos ? [b.pos.lat, b.pos.lon] : HOME.at;
    (known ? Promise.resolve(known) : nearby(at, 'fuel')).then(function (st) {
      pick.textContent = '';
      st = st.slice().sort(function (x, y) { return km(at, [x.lat, x.lon]) - km(at, [y.lat, y.lon]); }).slice(0, 4);
      st.forEach(function (x, i) {
        var r = el('div', 'bpr' + (i === 0 ? ' on' : ''), pick);
        el('i', '', r); var t = el('div', '', r); el('b', '', t, x.namn);
        el('span', '', t, i === 0 && ev ? 'Bilen stod här' : nf(km(at, [x.lat, x.lon]), 1) + ' km bort');
        r.onclick = function () { [].forEach.call(pick.children, function (c) { c.classList.remove('on'); }); r.classList.add('on'); chosen = x; };
        if (i === 0) chosen = x;
      });
      var other = el('div', 'bpr', pick); el('i', '', other); var ot = el('div', '', other); el('b', '', ot, 'Annan station');
      var oname = el('input', 'bother', ot); oname.placeholder = 'Namn (valfritt)';
      other.onclick = function () { [].forEach.call(pick.children, function (c) { c.classList.remove('on'); }); other.classList.add('on'); chosen = {id: '', namn: oname.value || 'Annan station', lat: at[0], lon: at[1]}; };
      oname.oninput = function () { if (chosen && !chosen.id) chosen.namn = oname.value || 'Annan station'; };
    }, function () { pick.textContent = ''; el('p', 'hint', pick, 'Kunde inte hämta stationer i närheten.'); chosen = {id: '', namn: 'Station', lat: at[0], lon: at[1]}; });

    sec(s, 'VAD KOSTADE DET');
    var f = el('div', 'bform', s);
    var tank = (vault.data.bilar[b.bil] || {}).tank;
    var est = ev && tank ? Math.round(tank * (ev.till - ev.fran) / 100 * 10) / 10 : null;
    var lit = field(f, 'LITER', est ? String(est).replace('.', ',') : '', {mode: 'decimal', hint: est ? 'uppskattat från tanken (' + tank + ' l)' : 'från kvittot eller pumpen'});
    var kr = field(f, 'KR / LITER', '', {mode: 'decimal'});
    var sum = field(f, 'TOTALT', '', {mode: 'decimal', cls: 'sum', hint: 'räknas ut, eller skriv totalen så räknas kr/liter ut'});
    var auto = true;
    function upd(src) {
      var l = numIn(lit.value), p = numIn(kr.value), t = numIn(sum.value);
      if (src === 'sum') auto = false;
      if (src !== 'sum' && auto && l && p) sum.value = (Math.round(l * p * 100) / 100).toFixed(2).replace('.', ',');
      if (src === 'sum' && l && t && !p) kr.value = (Math.round(t / l * 100) / 100).toFixed(2).replace('.', ',');
    }
    lit.oninput = function () { upd('lit'); }; kr.oninput = function () { upd('kr'); }; sum.oninput = function () { upd('sum'); };
    var typ = 'Bensin 95';
    var seg = el('div', 'bseg', s);
    ['Bensin 95', 'Bensin 98', 'E85', 'Diesel'].forEach(function (x, i) {
      var e = el('button', i === 0 ? 'on' : '', seg, x);
      e.onclick = function () { [].forEach.call(seg.children, function (c) { c.classList.remove('on'); }); e.classList.add('on'); typ = x; };
    });
    var a = el('div', 'bacts', s);
    btn(a, 'hplay', 'Spara tankningen', function () {
      var l = numIn(lit.value), p = numIn(kr.value), t = numIn(sum.value);
      if (!p && l && t) p = Math.round(t / l * 100) / 100;
      if (!t && l && p) t = Math.round(l * p * 100) / 100;
      if (!l || !p) { toast('Fyll i liter och kr/liter (eller totalen).'); return; }
      var entry = {id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())), bil: b.bil, at: ev ? ev.at : Date.now(), liter: l, pris: p, summa: t, typ: typ,
        km: ev && ev.km != null ? ev.km : b.km, station: chosen ? {id: chosen.id || '', namn: chosen.namn, lat: chosen.lat, lon: chosen.lon} : null};
      vaultSave(function (d) { d.tank = (d.tank || []).concat([entry]).slice(-500); }).then(function () {
        toast('Tankningen sparad: ' + nf(t, 2) + ' kr.');
        if (ev) klar(ev); else render();
        Sheet.close(); resor(b);
      }, function (e) { toast('Sparades inte: ' + e.message); });
    });
    if (ev) btn(a, 'bbtn', 'INTE EN TANKNING', function () { klar(ev); Sheet.close(); });
    btn(a, 'bbtn', 'SENARE', Sheet.close);
    sec(s, 'TANKENS STORLEK');
    var tf = el('div', 'bform', s);
    var ts = field(tf, 'LITER', tank ? String(tank) : '', {mode: 'decimal', hint: 'För att uppskatta litren när en tankning upptäcks (står i instruktionsboken)'});
    ts.onchange = function () {
      var v = numIn(ts.value);
      vaultSave(function (d) { d.bilar[b.bil] = Object.assign({}, d.bilar[b.bil], {tank: v || undefined}); }).then(function () { toast('Tankens storlek sparad.'); }, function (e) { toast(e.message); });
    };
  }

  // MARK: - Ark: resor och kostnad, detaljer

  function resor(b) {
    var s = Sheet.open(function () { resor(b); });
    shead(s, 'RESOR OCH KOSTNAD', b.namn.toUpperCase() + (lastPrice(b) ? ' · SENAST ' + nf(lastPrice(b), 2) + ' KR/L' : ''));
    resorBody(s, b, false);
    sec(s, 'RÄKNA EN RESA');
    var f = el('div', 'bform', s);
    var to = field(f, 'VART', '', {ph: 'Adress eller plats, t.ex. Arlanda'});
    var res = el('div', 'btrip', s);
    btn(el('div', 'bacts', s), 'bbtn', 'RÄKNA', function () {
      var key = tomtomKey(), q = to.value.trim();
      if (!q) return;
      if (!key) { toast('TomTom-nyckeln saknas (Mer → TomTom-nyckel).'); return; }
      res.textContent = '…';
      fetch('https://api.tomtom.com/search/2/geocode/' + encodeURIComponent(q) + '.json?limit=1&countrySet=SE,NO,DK,FI&language=sv-SE&key=' + encodeURIComponent(key))
        .then(function (r) { return r.json(); })
        .then(function (j) {
          var p = j.results && j.results[0] && j.results[0].position;
          if (!p) throw new Error('hittade inte platsen');
          var from = b.pos ? [b.pos.lat, b.pos.lon] : HOME.at;
          return route(from, [p.lat, p.lon]).then(function (x) {
            var k = krKm(b);
            res.textContent = '';
            var t1 = el('div', '', res); el('b', '', t1, nf(x.km) + ' km'); el('span', '', t1, 'ENKEL · ' + x.min + ' MIN');
            var t2 = el('div', '', res); el('b', 'gold', t2, k ? nf(x.km * k) + ' kr' : '–'); el('span', '', t2, 'ENKEL');
            var t3 = el('div', '', res); el('b', '', t3, k ? nf(x.km * 2 * k) + ' kr' : '–'); el('span', '', t3, 'TUR OCH RETUR');
            var lv = level(b);
            if (lv && lv.km != null && x.km > lv.km) el('p', 'bnote warn', res, 'Räckvidden (' + nf(lv.km) + ' km) räcker inte hela vägen – ' + (fuelCar(b) ? 'tanka' : 'ladda') + ' på vägen.');
          });
        }).catch(function (e) { res.textContent = e.message; });
    });
    sec(s, 'TANKNINGAR');
    var mine = (vault.data.tank || []).filter(function (x) { return x.bil === b.bil; }).sort(function (x, y) { return y.at - x.at; });
    var tl = el('div', 'bwarn blog', s);
    if (!mine.length) el('p', 'hint', tl, 'Inga tankningar än.');
    mine.slice(0, 20).forEach(function (x) {
      var q = el('div', '', tl);
      el('span', '', q, day(x.at) + ' · ' + ((x.station && x.station.namn) || 'Station'));
      el('b', '', q, nf(x.liter, 1) + ' l · ' + nf(x.summa, 2) + ' kr');
      q.onclick = function () {
        if (!confirm('Ta bort tankningen ' + day(x.at) + ' (' + nf(x.summa, 2) + ' kr)?')) return;
        vaultSave(function (d) { d.tank = d.tank.filter(function (y) { return y.id !== x.id; }); }).then(function () { Sheet.pop(); resor(b); render(); }, function (e) { toast(e.message); });
      };
    });
    var months = [];
    for (var i = 5; i >= 0; i--) { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push(d); }
    var tot = months.map(function (m) { var k = m.getFullYear() * 12 + m.getMonth(); return mine.filter(function (x) { return month(x.at) === k; }).reduce(function (sum, x) { return sum + (x.summa || 0); }, 0); });
    var max = Math.max.apply(null, tot.concat([1]));
    if (mine.length) {
      var mo = el('div', 'bmonths', s);
      months.forEach(function (m, i2) {
        var c = el('div', '', mo); el('b', '', c, nf(tot[i2]));
        el('i', '', c).style.height = Math.round(tot[i2] / max * 64) + 'px';
        el('span', '', c, ['JAN', 'FEB', 'MAR', 'APR', 'MAJ', 'JUN', 'JUL', 'AUG', 'SEP', 'OKT', 'NOV', 'DEC'][m.getMonth()]);
      });
      el('p', 'bnote', s, 'Tryck på en tankning för att ta bort den. Avstånd och restid från TomTom.');
    }
  }
  /** Ark: välj hur bilen ser ut på kartan (form och färg). Förhandsvisningen följer kart-temat. */
  function ikon(b) {
    var s = Sheet.open(function () { ikon(b); }), cur = ikonAv(named(b));
    shead(s, 'BILENS IKON', b.namn.toUpperCase() + ' PÅ KARTAN');
    // Varje bil har sin egen ikon: välj bil här uppe, sedan form och färg för just den.
    var alla = bilar();
    if (alla.length > 1) {
      var rad = el('div', 'bcars bikonbilar', s);
      alla.forEach(function (x) {
        var o = el('button', x.bil === b.bil ? 'on' : '', rad);
        var ic = mini(o, x); if (x.bil === b.bil) ic.setAttribute('data-nu', '1');
        var t = el('div', 't', o); el('b', '', t, x.namn.toUpperCase()); el('span', '', t, (x.konto === 'peugeot' ? 'MYPEUGEOT' : 'MYTOYOTA'));
        o.onclick = function () { if (x.bil === b.bil) return; Sheet.pop(); ikon(x); };
      });
      synlig(rad);
    }
    var prev = el('div', 'bmap t-' + tema() + ' bikonprev', s), pin = el('div', 'bpin car', prev);
    var lbl = el('div', 'bgpsinfo', prev);
    sec(s, 'FORM');
    var formGrid = el('div', 'bikoner', s);
    sec(s, 'FÄRG');
    var fargRad = el('div', 'bfarger', s);
    el('p', 'bnote', s, 'Valet sparas i valvet och gäller den här bilen på alla kartor. Du kan också trycka på bilen på kartan för att komma hit.');
    function paint() {
      pin.innerHTML = bilIkon(b, cur).html;
      var nu = s.querySelector('.bikonbilar [data-nu] .bpin'); if (nu) nu.innerHTML = bilIkon(b, cur).html;
      lbl.textContent = FORMER[cur.form].namn.toUpperCase() + ' · ' + ((FARGER.filter(function (x) { return x.id === cur.farg; })[0] || FARGER[0]).namn).toUpperCase();
      formGrid.textContent = ''; fargRad.textContent = '';
      Object.keys(FORMER).forEach(function (k) {
        var o = el('button', 'bmap t-' + tema() + (k === cur.form ? ' on' : ''), formGrid);
        var w = el('span', 'bpin car', o); w.innerHTML = bilIkon(b, {form: k, farg: cur.farg, mork: cur.mork}).html;
        el('b', '', o, FORMER[k].namn);
        o.onclick = function () { spara({form: k, farg: cur.farg, mork: cur.mork}); };
      });
      FARGER.forEach(function (c) {
        var o = el('button', 'bfarg' + (c.id === cur.farg ? ' on' : '') + (c.id ? '' : ' auto'), fargRad);
        if (c.id) o.style.background = c.id; else o.textContent = 'A';
        o.title = c.namn; o.setAttribute('aria-label', c.namn);
        o.onclick = function () { spara({form: cur.form, farg: c.id, mork: !!c.mork}); };
      });
    }
    function spara(v) {
      var old = cur; cur = v; paint();
      vaultSave(function (d) {
        d.bilar[b.bil] = Object.assign({}, d.bilar[b.bil], {ikon: v.form === 'klassisk' && !v.farg ? undefined : {form: v.form, farg: v.farg || undefined}});
      }).then(function () { render(); }, function (e) { cur = old; paint(); toast(e.message); });
    }
    paint();
  }

  function detaljer(b) {
    var s = Sheet.open(function () { detaljer(b); });
    shead(s, b.namn.toUpperCase(), 'UPPDATERAD ' + when(b.at).toUpperCase() + (b.ar ? ' · ' + b.ar : ''));
    gauge(s, b);
    halsa(s, b, true);
    sec(s, 'POSITION');
    platsRow(s, b);
    rows(s, [b.pos ? null : ['PLATS', 'OKÄND'], b.km != null ? ['MÄTARE', nf(b.km) + ' KM'] : null,
      ['KONTO', b.konto === 'peugeot' ? 'MYPEUGEOT' : 'MYTOYOTA'], ['DRIVMEDEL', b.drivmedel.toUpperCase()],
      b.vin ? ['VIN (SLUTET)', '…' + String(b.vin).slice(-6)] : null, b.modell ? ['MODELL', String(b.modell).toUpperCase()] : null]);
    var a = el('div', 'bacts', s);
    if (b.pos) btn(a, 'hplay', 'Navigera till bilen', function () { location.href = appleMaps(b.pos.lat, b.pos.lon, b.namn); });
    btn(a, 'bbtn', 'BILENS IKON', function () { ikon(b); });
    btn(a, 'bbtn', 'BYT NAMN', function () {
      var n = prompt('Vad ska bilen heta i O.R.T.I.?', b.namn);
      if (n === null) return;
      n = n.trim();
      vaultSave(function (d) { d.bilar[b.bil] = Object.assign({}, d.bilar[b.bil], {namn: n || undefined}); })
        .then(function () { Sheet.close(); render(); toast(n ? 'Bilen heter nu ' + n + '.' : 'Namnet från appen används igen.'); }, function (e) { toast(e.message); });
    });
    btn(a, 'bbtn', 'DÖLJ BILEN', function () {
      if (!confirm('Dölja ' + b.namn + ' (…' + String(b.vin).slice(-6) + ') i O.R.T.I.? Den går att visa igen under Lägg till bil.')) return;
      Sheet.close(); setDold(b, true).then(function () { toast(b.namn + ' dold.'); });
    });
  }

  return {
    draw: draw,
    /** Kommer tillbaka till fliken: hämta det senaste från bilservern (inget nytt anrop till bilarna). */
    again: function () {
      if (busy || !view || !root) return;
      call('GET', '').then(function (v) { view = v; render(); }, function () {});
    }
  };
};
