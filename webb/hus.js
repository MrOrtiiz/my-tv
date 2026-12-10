/*
 * ORTI Hem på webben (vyn 'hus' i mobilvyn, 2026-12-10): huset från Home Assistant, som O.R.T.I. Hem på Paddan
 * (tv/hemstyr.js), fast för iPhone, iPad och Macen och även utanför hemmet.
 *
 *   vägen     Webbappen (https) kan inte nå Home Assistant i hemnätet. Den hämtar en biljett från strömproxyn
 *             (GET <proxy>/<hemlighet>/_ha, samma rad som IPTV) och öppnar sedan wss://<hemreläets tunnel>/ha/ws?t=…
 *             Hemreläet på PC:n (proxy/hem/hem.js) loggar in i Home Assistant med sin egen nyckel och släpper bara
 *             igenom det som behövs här. Webbläsaren har aldrig någon Home Assistant-token.
 *   aldrig    Lås, larm, garage, portar och dörrar syns inte och styrs inte (reläet stoppar dem också).
 *   innehåll  Idag (vädret och kalendrarna i Home Assistant), Hemma (vilka som är hemma; ett tryck ringer telefonen via
 *             script.hitta_telefon), Lampor, Media, Annat (dammsugare, fläktar, gardiner), Scener och O.R.T.I. (Assist,
 *             som går till Claude).
 *   ström     Ansluter när vyn eller rutan Huset i Hem visas och stänger två minuter efter att båda är dolda.
 *
 * window.MobilHus(api) → {draw, show, leave, panel(parent), hemShow, hemLeave}. api: el, svg, toast, Sheet, read, show, HUD.
 */
window.MobilHus = function (api) {
  'use strict';

  var el = api.el, svg = api.svg, toast = api.toast, Sheet = api.Sheet;

  // MARK: - Anslutningen (via strömproxyn och hemreläet)

  var HA = (function () {
    var ws = null, states = {}, status = 'off', note = '', nextId = 1, pending = {}, subId = 0, asking = false;
    var users = 0, retry = 0, timer = 0, stopTimer = 0, notifyTimer = 0, saveTimer = 0, listeners = [];
    // Senast kända läge (bara i den här webbläsaren): vyn ritas direkt när den öppnas, medan anslutningen görs.
    var CACHE = 'webb.hus.senast';
    (function () { var c = api.read(CACHE, null); if (c && c.states) c.states.forEach(function (st) { states[st.entity_id] = st; }); })();
    function save() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        try { localStorage.setItem(CACHE, JSON.stringify({t: Date.now(), states: Object.keys(states).map(function (k) { return states[k]; })})); } catch (e) {}
      }, 2000);
    }

    function strom() { var s = api.read('webb.strom', null); return s && s.url && s.secret ? s : null; }
    function notify() {
      if (notifyTimer) return;
      notifyTimer = setTimeout(function () {
        notifyTimer = 0;
        listeners.forEach(function (f) { try { f(); } catch (e) { if (window.console) console.error(e); } });
      }, 120);
    }
    function setStatus(s, n) { status = s; note = n || ''; notify(); }
    function send(o) { try { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(o)); return true; } } catch (e) {} return false; }
    function failAll(why) { var p = pending; pending = {}; Object.keys(p).forEach(function (k) { try { p[k](why); } catch (e) {} }); }

    function connect() {
      clearTimeout(timer);
      if (!users || ws || asking) return;   // en anslutning i taget (biljetten hämtas bara en gång)
      var s = strom();
      if (!s) { setStatus('nostrom'); return; }
      setStatus('connecting');
      asking = true;
      fetch(s.url.replace(/\/+$/, '') + '/' + encodeURIComponent(s.secret) + '/_ha', {cache: 'no-store'})
        .then(function (r) { if (r.status === 403) throw new Error('fel hemlighet'); return r.json(); })
        .then(function (j) {
          asking = false;
          if (!users || ws) return;
          if (!j || j.ha === undefined) { setStatus('error', 'Strömproxyn behöver uppdateras.'); later(); return; }
          if (!j.ha) { setStatus('nohem', 'Hemreläet på PC:n svarar inte just nu.'); later(); return; }
          open(j.url + '?t=' + encodeURIComponent(j.t));
        })
        .catch(function (e) { asking = false; setStatus('error', /hemlighet/.test(e.message) ? 'Strömproxyns hemlighet stämmer inte.' : 'Ingen kontakt med strömproxyn.'); later(); });
    }
    function open(u) {
      var w, authed = false, fel = '';
      try { w = new WebSocket(u); } catch (e) { setStatus('error', 'Kom inte fram till huset.'); later(); return; }
      ws = w;
      w.onmessage = function (ev) {
        var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.type === 'auth_ok') {
          authed = true; retry = 0;
          request({type: 'get_states'}, function (err, res) {
            if (err || !res) return;
            states = {};
            res.forEach(function (st) { states[st.entity_id] = st; });
            save();
            setStatus('ok');
          });
          subId = nextId++;
          send({id: subId, type: 'subscribe_events', event_type: 'state_changed'});
          return;
        }
        if (m.type === 'orti_fel') { fel = m.message || ''; return; }
        if (m.type === 'event' && m.id === subId && m.event && m.event.data) {
          var d = m.event.data;
          if (d.new_state) states[d.entity_id] = d.new_state; else delete states[d.entity_id];
          save();
          notify();
          return;
        }
        if (m.type === 'result' && pending[m.id]) {
          var cb = pending[m.id]; delete pending[m.id];
          cb(m.success ? null : (m.error && m.error.message) || 'Det gick inte.', m.result);
        }
      };
      w.onclose = function () {
        if (ws !== w) return;
        ws = null; subId = 0;
        failAll('Anslutningen bröts.');
        if (!users) { setStatus('off'); return; }
        setStatus('error', fel || (authed ? 'Anslutningen till huset bröts.' : 'Kom inte fram till huset.'));
        later();
      };
      w.onerror = function () {};
    }
    function later() {
      clearTimeout(timer);
      if (!users) return;
      timer = setTimeout(connect, Math.min(60000, 3000 * Math.pow(2, retry++)));
    }
    function close() { var w = ws; ws = null; subId = 0; failAll('Stängd.'); if (w) { w.onclose = null; try { w.close(); } catch (e) {} } }
    function request(msg, cb) {
      var id = nextId++, o = {}, k;
      for (k in msg) if (msg.hasOwnProperty(k)) o[k] = msg[k];
      o.id = id;
      if (!send(o)) { if (cb) cb('Huset är inte anslutet.'); return; }
      if (cb) {
        pending[id] = cb;
        setTimeout(function () { if (pending[id]) { delete pending[id]; cb('Inget svar från huset.'); } }, 30000);
      }
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      if (users && !ws) { retry = 0; connect(); }
    });

    return {
      /** En vy vill ha huset (vyn ORTI Hem, rutan Huset). */
      use: function () { users++; clearTimeout(stopTimer); if (!ws) { retry = 0; connect(); } },
      /** Vyn döljs: stänger två minuter efter att ingen längre vill ha huset. */
      release: function () {
        users = Math.max(0, users - 1);
        if (users) return;
        clearTimeout(stopTimer);
        stopTimer = setTimeout(function () { if (!users) { clearTimeout(timer); close(); setStatus('off'); } }, 120000);
      },
      retry: function () { retry = 0; close(); connect(); },
      status: function () { return status; },
      note: function () { return note; },
      state: function (id) { return states[id] || null; },
      all: function () { return Object.keys(states).map(function (k) { return states[k]; }); },
      onChange: function (f) { listeners.push(f); },
      /** Visar ett nytt läge direkt (innan Home Assistant svarat), så att ett tryck känns omedelbart. Händelsen
       *  från Home Assistant skriver sedan över det med det riktiga läget. */
      local: function (id, state, attrs) {
        var old = states[id];
        if (!old) return;
        var a = {}, k;
        for (k in old.attributes) if (old.attributes.hasOwnProperty(k)) a[k] = old.attributes[k];
        if (attrs) for (k in attrs) if (attrs.hasOwnProperty(k)) a[k] = attrs[k];
        states[id] = {entity_id: id, state: state || old.state, attributes: a};
        clearTimeout(notifyTimer); notifyTimer = 0;
        listeners.forEach(function (f) { try { f(); } catch (e) {} });
      },
      request: request,
      call: function (domain, service, data, target, cb) {
        var m = {type: 'call_service', domain: domain, service: service, service_data: data || {}};
        if (target) m.target = {entity_id: target};
        request(m, function (err) { if (err) toast(err); if (cb) cb(err); });
      }
    };
  })();

  // MARK: - Hjälpare

  var ICON = {
    lampa: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
    tv: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8 20h8M12 16.5V20"/>',
    hogtalare: '<rect x="6" y="3" width="12" height="18" rx="3"/><circle cx="12" cy="14" r="3"/><circle cx="12" cy="7.5" r="1"/>',
    dammsugare: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3"/><path d="M12 3.5v3"/>',
    flakt: '<circle cx="12" cy="12" r="1.6"/><path d="M12 10.4c0-4 1-6.4 3-6.4s2.6 3-1.4 5.2M13.6 12c4 0 6.4 1 6.4 3s-3 2.6-5.2-1.4M12 13.6c0 4-1 6.4-3 6.4s-2.6-3 1.4-5.2M10.4 12c-4 0-6.4-1-6.4-3s3-2.6 5.2 1.4"/>',
    gardin: '<path d="M3 4h18M5 4v16M19 4v16M5 20c3-4 3-10 1-16M19 20c-3-4-3-10-1-16"/>',
    scen: '<path d="M12 3l2.4 5 5.6.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.6-.8z"/>',
    skript: '<path d="M8 5l11 7-11 7z"/>',
    spela: '<path d="M8 5l11 7-11 7z"/>',
    paus: '<path d="M8 5v14M16 5v14"/>',
    nasta: '<path d="M6 5l9 7-9 7zM18 5v14"/>',
    forra: '<path d="M18 5l-9 7 9 7zM6 5v14"/>',
    strom: '<path d="M12 3v8"/><path d="M6.3 7.5a8 8 0 1 0 11.4 0"/>',
    hem: '<path d="M3.5 11L12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/>',
    uppdatera: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    skicka: '<path d="M5 12h13M13 6l6 6-6 6"/>'
  };
  function domain(id) { return String(id).split('.')[0]; }
  function attr(s) { return (s && s.attributes) || {}; }
  function name(s) { return String(attr(s).friendly_name || s.entity_id.split('.')[1].replace(/_/g, ' ')); }
  function on(s) { return s && (s.state === 'on' || s.state === 'playing' || s.state === 'cleaning' || s.state === 'open' || s.state === 'opening'); }
  function off(s) { return !s || s.state === 'unavailable' || s.state === 'unknown'; }
  function byName(a, b) { return name(a).localeCompare(name(b), 'sv'); }
  function list(dom, f) {
    return HA.all().filter(function (s) { return domain(s.entity_id) === dom && (!f || f(s)); }).sort(byName);
  }
  function hhmm(d) { return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function pct(s) { var b = attr(s).brightness; return b == null ? null : Math.round(b / 2.55); }
  function canDim(s) {
    var m = attr(s).supported_color_modes;
    return !m || m.some(function (x) { return x !== 'onoff'; });
  }
  var WX = {'clear-night': 'Klart', cloudy: 'Mulet', exceptional: 'Ovanligt väder', fog: 'Dimma', hail: 'Hagel',
    lightning: 'Åska', 'lightning-rainy': 'Åska och regn', partlycloudy: 'Växlande molnighet', pouring: 'Skyfall',
    rainy: 'Regn', snowy: 'Snö', 'snowy-rainy': 'Snöblandat regn', sunny: 'Sol', windy: 'Blåsigt', 'windy-variant': 'Blåsigt'};
  var MEDIA = {playing: 'Spelar', paused: 'Pausad', idle: 'Väntar', standby: 'Vilar', on: 'På', off: 'Av', buffering: 'Laddar'};
  var VAC = {cleaning: 'Städar', docked: 'I laddaren', returning: 'Åker hem', paused: 'Pausad', idle: 'Väntar', error: 'Fel'};
  function stateText(s) {
    var d = domain(s.entity_id);
    if (off(s)) return 'Svarar inte';
    if (d === 'light') return s.state === 'on' ? (pct(s) != null ? pct(s) + ' %' : 'På') : 'Av';
    if (d === 'media_player') {
      var a = attr(s), t = a.media_title ? a.media_title + (a.media_artist ? ' · ' + a.media_artist : '') : '';
      return s.state === 'playing' && t ? t : MEDIA[s.state] || s.state;
    }
    if (d === 'vacuum') return VAC[s.state] || s.state;
    if (d === 'cover') return {open: 'Öppen', closed: 'Stängd', opening: 'Öppnas', closing: 'Stängs'}[s.state] || s.state;
    if (d === 'fan') return s.state === 'on' ? (attr(s).percentage ? attr(s).percentage + ' %' : 'På') : 'Av';
    return s.state === 'on' ? 'På' : s.state === 'off' ? 'Av' : s.state;
  }
  function iconFor(s) {
    var d = domain(s.entity_id), a = attr(s);
    if (d === 'light') return ICON.lampa;
    if (d === 'media_player') return a.device_class === 'tv' || /tv|frame/i.test(s.entity_id) ? ICON.tv : ICON.hogtalare;
    if (d === 'vacuum') return ICON.dammsugare;
    if (d === 'fan') return ICON.flakt;
    if (d === 'cover') return ICON.gardin;
    if (d === 'scene') return ICON.scen;
    return ICON.skript;
  }
  function toggle(s) {
    var d = domain(s.entity_id);
    if (HA.status() !== 'ok') { toast('Huset är inte anslutet än.'); return; }
    if (d === 'light' || d === 'fan') HA.local(s.entity_id, s.state === 'on' ? 'off' : 'on');
    if (d === 'light' || d === 'fan') HA.call(d, 'toggle', {}, s.entity_id);
    else if (d === 'media_player') HA.call(d, on(s) || s.state === 'paused' || s.state === 'idle' ? 'turn_off' : 'turn_on', {}, s.entity_id);
    else if (d === 'vacuum') HA.call(d, s.state === 'cleaning' ? 'pause' : 'start', {}, s.entity_id);
    else if (d === 'cover') HA.call(d, s.state === 'open' || s.state === 'opening' ? 'close_cover' : 'open_cover', {}, s.entity_id);
  }

  // MARK: - Prognosen och kalendrarna (tjänster med svar)

  var info = {fc: null, cal: [], at: 0, busy: false};
  function weatherId() {
    var w = list('weather', function (s) { return !off(s); });
    for (var i = 0; i < w.length; i++) if (/smhi/i.test(w[i].entity_id + ' ' + (attr(w[i]).attribution || ''))) return w[i].entity_id;
    return w.length ? w[0].entity_id : '';
  }
  function fetchInfo(force) {
    if (HA.status() !== 'ok' || info.busy) return;
    if (!force && Date.now() - info.at < 900000) return;
    info.busy = true; info.at = Date.now();
    var left = 0, wid = weatherId(), cals = list('calendar', function (s) { return !/veckonummer|week_number/i.test(s.entity_id); }).map(function (s) { return s.entity_id; });
    function done() { if (--left <= 0) { info.busy = false; paint(); } }
    if (wid) {
      left++;
      HA.request({type: 'call_service', domain: 'weather', service: 'get_forecasts', target: {entity_id: wid},
        service_data: {type: 'hourly'}, return_response: true}, function (err, res) {
        var r = !err && res && res.response && res.response[wid];
        info.fc = r && r.forecast ? r.forecast : null;
        done();
      });
    }
    if (cals.length) {
      left++;
      HA.request({type: 'call_service', domain: 'calendar', service: 'get_events', target: {entity_id: cals},
        service_data: {duration: {hours: 36}}, return_response: true}, function (err, res) {
        var all = [], r = !err && res && res.response;
        if (r) Object.keys(r).forEach(function (k) { (r[k] && r[k].events || []).forEach(function (e) { all.push(e); }); });
        all.sort(function (a, b) { return String(a.start).localeCompare(String(b.start)); });
        info.cal = all;
        done();
      });
    }
    if (!left) info.busy = false;
  }
  function whenText(ev) {
    var s = String(ev.start || ''), now = new Date(), tom = new Date(now.getTime() + 86400000);
    var day = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
    if (s.length <= 10) return s === day(now) ? 'I dag' : s === day(tom) ? 'I morgon' : s;
    var d = new Date(s);
    if (isNaN(d.getTime())) return '';
    return (day(d) === day(now) ? '' : day(d) === day(tom) ? 'I morgon ' : d.getDate() + '/' + (d.getMonth() + 1) + ' ') + hhmm(d);
  }

  /** Arkets rubrik (en div, så att arkets egna h3-stil inte gör den liten och grå). */
  function rubrik(parent, text) { var h = el('div', 'hus-arkrubrik', parent, text); h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '3'); return h; }

  // MARK: - Personerna

  /** Personerna, de som är hemma först. */
  function people() { return list('person').sort(function (a, b) { return (b.state === 'home') - (a.state === 'home') || byName(a, b); }); }
  function whereText(s) {
    if (s.state === 'home') return 'Hemma';
    if (s.state === 'not_home') return 'Borta';
    if (off(s)) return 'Okänt';
    return s.state;
  }
  function initials(n) { return n.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase(); }
  function ring(s) {
    var key = s.entity_id.replace(/^person\./, '');
    var b = Sheet.open();
    b.className = 'hus-ark';
    rubrik(b, name(s));
    el('p', 'hus-arktext', b, whereText(s) + '. Vill du att telefonen spelar ett ljud, så att den går att hitta?');
    if (!HA.state('script.hitta_telefon')) {
      el('p', 'hus-arktext dim', b, 'Skriptet hitta_telefon finns inte i Home Assistant än.');
      return;
    }
    var go = el('button', 'hus-knapp primar', b, 'Spela ljud på telefonen');
    go.onclick = function () {
      go.disabled = true;
      HA.call('script', 'hitta_telefon', {person: key}, null, function (err) {
        if (!err) { toast('Telefonen ringer.'); Sheet.close(); } else go.disabled = false;
      });
    };
  }

  // MARK: - Korten (ark) för en enhet

  function slider(parent, label, value, onSet) {
    var w = el('label', 'hus-reglage', parent);
    el('span', '', w, label);
    var out = el('b', '', w, (value || 0) + ' %');
    var r = el('input', '', w);
    r.type = 'range'; r.min = 0; r.max = 100; r.step = 1; r.value = value || 0;
    r.setAttribute('aria-label', label);
    r.oninput = function () { out.textContent = r.value + ' %'; dragging = true; };
    r.onchange = function () { dragging = false; onSet(+r.value); };
    return r;
  }
  function buttons(parent, items) {
    var row = el('div', 'hus-knapprad', parent);
    items.forEach(function (it) {
      var b = el('button', 'hus-rund', row);
      svg(it[0], b);
      b.setAttribute('aria-label', it[1]);
      b.title = it[1];
      b.onclick = it[2];
    });
  }
  function openSheet(id) {
    var s = HA.state(id);
    if (!s) return;
    var d = domain(id), a = attr(s), b = Sheet.open();
    b.className = 'hus-ark';
    var head = el('div', 'hus-arkhuvud', b), ic = el('span', 'hus-ikon' + (on(s) ? ' pa' : ''), head);
    svg(iconFor(s), ic);
    var t = el('div', '', head);
    rubrik(t, name(s));
    el('span', 'hus-arktext', t, stateText(s));
    if (d === 'light') {
      var p = el('button', 'hus-knapp' + (on(s) ? '' : ' primar'), b, on(s) ? 'Släck' : 'Tänd');
      p.onclick = function () { HA.local(id, on(s) ? 'off' : 'on'); HA.call('light', on(s) ? 'turn_off' : 'turn_on', {}, id); Sheet.close(); };
      if (canDim(s)) slider(b, 'Ljusstyrka', on(s) ? pct(s) || 100 : 0, function (v) {
        HA.local(id, v ? 'on' : 'off', v ? {brightness: Math.round(v * 2.55)} : null);
        HA.call('light', v ? 'turn_on' : 'turn_off', v ? {brightness_pct: v} : {}, id);
      });
    } else if (d === 'media_player') {
      if (a.media_title) el('p', 'hus-arktext', b, a.media_title + (a.media_artist ? ' – ' + a.media_artist : ''));
      buttons(b, [[ICON.forra, 'Föregående', function () { HA.call(d, 'media_previous_track', {}, id); }],
        [s.state === 'playing' ? ICON.paus : ICON.spela, s.state === 'playing' ? 'Pausa' : 'Spela', function () { HA.call(d, 'media_play_pause', {}, id); Sheet.close(); }],
        [ICON.nasta, 'Nästa', function () { HA.call(d, 'media_next_track', {}, id); }],
        [ICON.strom, off(s) || s.state === 'off' ? 'Slå på' : 'Stäng av', function () { HA.call(d, s.state === 'off' ? 'turn_on' : 'turn_off', {}, id); Sheet.close(); }]]);
      if (a.volume_level != null) slider(b, 'Volym', Math.round(a.volume_level * 100), function (v) { HA.call(d, 'volume_set', {volume_level: v / 100}, id); });
    } else if (d === 'vacuum') {
      var rad = el('div', 'hus-knapplista', b);
      [['Starta', 'start'], ['Pausa', 'pause'], ['Tillbaka till laddaren', 'return_to_base'], ['Hitta dammsugaren', 'locate']].forEach(function (x) {
        var k = el('button', 'hus-knapp', rad, x[0]);
        k.onclick = function () { HA.call(d, x[1], {}, id); Sheet.close(); };
      });
    } else if (d === 'cover') {
      var rad2 = el('div', 'hus-knapplista', b);
      [['Öppna', 'open_cover'], ['Stoppa', 'stop_cover'], ['Stäng', 'close_cover']].forEach(function (x) {
        var k = el('button', 'hus-knapp', rad2, x[0]);
        k.onclick = function () { HA.call(d, x[1], {}, id); Sheet.close(); };
      });
    } else if (d === 'fan') {
      var f = el('button', 'hus-knapp primar', b, on(s) ? 'Stäng av' : 'Slå på');
      f.onclick = function () { HA.call(d, 'toggle', {}, id); Sheet.close(); };
      if (a.percentage != null) slider(b, 'Hastighet', a.percentage, function (v) { HA.call(d, 'set_percentage', {percentage: v}, id); });
    }
  }

  // MARK: - Vyn

  var root = null, parts = {}, dragging = false, shown = false, convId = null, busy = false, panels = [];

  function tile(parent, s) {
    var t = el('div', 'hus-ruta' + (on(s) ? ' pa' : '') + (off(s) ? ' borta' : ''), parent);
    t.setAttribute('data-d', domain(s.entity_id));
    var ic = el('button', 'hus-ikon', t);
    ic.setAttribute('aria-label', (on(s) ? 'Stäng av ' : 'Slå på ') + name(s));
    svg(iconFor(s), ic);
    ic.onclick = function (e) { e.stopPropagation(); toggle(s); };
    var txt = el('button', 'hus-rutatext', t);
    el('b', '', txt, name(s));
    el('span', '', txt, stateText(s));
    txt.onclick = function () { openSheet(s.entity_id); };
    return t;
  }
  function section(title, extra) {
    var sec = el('section', 'hus-del', root);
    var h = el('div', 'hus-delhuvud', sec);
    el('h2', '', h, title);
    if (extra) el('span', '', h, extra);
    return sec;
  }

  function draw() {
    root = document.getElementById('v-hus');
    root.textContent = '';
    root.classList.add('hus');
    parts.status = el('div', 'hus-status', root);
    parts.body = el('div', 'hus-innehall', root);
    paint();
  }

  function statusLine() {
    var st = HA.status(), box = parts.status;
    box.textContent = '';
    box.className = 'hus-status ' + st;
    if (st === 'ok') { box.hidden = true; return; }
    box.hidden = false;
    var txt = {
      off: 'Ansluter till huset…', connecting: 'Ansluter till huset…',
      nostrom: 'Strömproxyn saknas. ORTI Hem använder samma proxy som IPTV: lägg in den under Mer, Strömproxy.',
      nohem: 'Hemreläet på PC:n svarar inte just nu. Är PC:n igång? Jag försöker igen av mig själv.',
      error: (HA.note() || 'Kom inte fram till huset.') + ' Jag försöker igen av mig själv.'
    }[st] || '';
    el('p', '', box, txt);
    if (st === 'nostrom') { var m = el('button', 'hus-knapp', box, 'Öppna Mer'); m.onclick = function () { api.show('mer'); }; }
    else if (st === 'error' || st === 'nohem') { var r = el('button', 'hus-knapp', box, 'Försök nu'); r.onclick = HA.retry; }
  }

  function paint() {
    paintPanels();
    if (!root || !shown) return;
    if (dragging) return;
    statusLine();
    var body = parts.body;
    if (HA.status() !== 'ok' && !HA.all().length) { body.textContent = ''; return; }
    // Textfältet till O.R.T.I. ritas inte om (skrivet text och samtalet ska stå kvar).
    var keep = parts.orti && parts.orti.parentNode === body ? parts.orti : null;
    if (keep) body.removeChild(keep);
    body.textContent = '';
    var saved = root; root = body;

    // Idag
    var wid = weatherId(), w = wid && HA.state(wid);
    var idag = section('Idag');
    var top = el('div', 'hus-idag', idag);
    if (w) {
      var wx = el('div', 'hus-vader', top);
      el('b', 'hus-grad', wx, attr(w).temperature != null ? Math.round(attr(w).temperature) + '°' : '–');
      el('span', '', wx, WX[w.state] || w.state);
      if (info.fc && info.fc.length) {
        var strip = el('div', 'hus-timmar', wx);
        info.fc.slice(1, 7).forEach(function (f) {
          var c = el('div', '', strip);
          el('span', '', c, hhmm(new Date(f.datetime)));
          el('b', '', c, Math.round(f.temperature) + '°');
        });
      }
    }
    var cal = el('div', 'hus-kal', top);
    var evs = info.cal.filter(function (e) { var end = new Date(e.end || e.start); return isNaN(end) || end > new Date(); }).slice(0, 5);
    if (!evs.length) el('p', 'dim', cal, info.at ? 'Inget i kalendern i dag eller i morgon.' : 'Hämtar kalendern…');
    evs.forEach(function (e) {
      var r = el('div', 'hus-kalrad', cal);
      el('span', '', r, whenText(e));
      el('b', '', r, e.summary || 'Händelse');
    });

    // Hemma
    var ps = people();
    if (ps.length) {
      var home = ps.filter(function (p) { return p.state === 'home'; }).length;
      var hs = section('Hemma', home ? home + ' av ' + ps.length + ' hemma' : 'Ingen hemma');
      var row = el('div', 'hus-folk', hs);
      ps.forEach(function (p) {
        var b = el('button', 'hus-person' + (p.state === 'home' ? ' hemma' : ''), row);
        el('span', 'hus-avatar', b, initials(name(p)));
        el('b', '', b, name(p));
        el('span', '', b, whereText(p));
        b.onclick = function () { ring(p); };
      });
    }

    // Lampor, media, annat
    var lights = list('light');
    if (lights.length) {
      var lit = lights.filter(on).length;
      var ls = section('Lampor', lit ? lit + ' tända' : 'Alla släckta');
      var lg = el('div', 'hus-rutor', ls);
      lights.forEach(function (s) { tile(lg, s); });
      if (lit) {
        var all = el('button', 'hus-lank', ls, 'Släck alla lampor');
        all.onclick = function () {
          var ids = lights.filter(on).map(function (s) { return s.entity_id; });
          ids.forEach(function (i) { HA.local(i, 'off'); });
          HA.call('light', 'turn_off', {}, ids);
        };
      }
    }
    var media = list('media_player', function (s) { return s.state !== 'unavailable'; });
    if (media.length) { var mg = el('div', 'hus-rutor', section('Media')); media.forEach(function (s) { tile(mg, s); }); }
    var other = list('vacuum').concat(list('fan'), list('cover'));
    if (other.length) { var og = el('div', 'hus-rutor', section('Annat')); other.forEach(function (s) { tile(og, s); }); }
    var scenes = list('scene').concat(list('script', function (s) { return s.entity_id !== 'script.hitta_telefon'; }));
    if (scenes.length) {
      var sg = el('div', 'hus-chips', section('Scener'));
      scenes.forEach(function (s) {
        var c = el('button', 'hus-chip', sg);
        svg(iconFor(s), c);
        el('span', '', c, name(s));
        c.onclick = function () { HA.call(domain(s.entity_id), 'turn_on', {}, s.entity_id, function (err) { if (!err) toast(name(s) + ' körs.'); }); };
      });
    }

    // O.R.T.I. (Assist)
    if (keep) body.appendChild(keep); else ortiBox(body);
    root = saved;
  }

  function ortiBox(parent) {
    var sec = el('section', 'hus-del hus-orti', parent);
    var h = el('div', 'hus-delhuvud', sec);
    el('h2', '', h, 'Fråga O.R.T.I.');
    var log = el('div', 'hus-samtal', sec);
    var f = el('form', 'hus-fraga', sec);
    var inp = el('input', '', f);
    inp.placeholder = 'Till exempel: tänd i köket';
    inp.setAttribute('aria-label', 'Fråga O.R.T.I. om huset');
    inp.autocomplete = 'off';
    var go = el('button', 'hus-rund', f);
    go.type = 'submit'; go.setAttribute('aria-label', 'Skicka');
    svg(ICON.skicka, go);
    f.onsubmit = function (e) {
      e.preventDefault();
      var text = inp.value.trim();
      if (!text || busy) return;
      inp.value = '';
      el('p', 'jag', log, text);
      var wait = el('p', 'orti vantar', log, '…');
      busy = true;
      var msg = {type: 'conversation/process', text: text, language: 'sv'};
      if (convId) msg.conversation_id = convId;
      HA.request(msg, function (err, res) {
        busy = false;
        if (wait.parentNode) wait.parentNode.removeChild(wait);
        if (err) { el('p', 'orti fel', log, err); return; }
        if (res && res.conversation_id) convId = res.conversation_id;
        var sp = res && res.response && res.response.speech && res.response.speech.plain && res.response.speech.plain.speech;
        el('p', 'orti', log, sp || 'Klart.');
        log.scrollTop = log.scrollHeight;
      });
    };
    parts.orti = sec;
  }

  // MARK: - Rutan Huset i Hem

  function panel(parent) {
    var p = api.HUD.panel(parent, 'HUSET');
    p.root.classList.add('hus-panel');
    p.root.setAttribute('data-ruta', 'HUSET');
    panels.push(p);
    hemOn();
    paintPanel(p);
    return p;
  }
  function paintPanels() { panels = panels.filter(function (p) { return p.root.isConnected; }); panels.forEach(paintPanel); }
  function paintPanel(p) {
    var b = p.body, st = HA.status();
    b.textContent = '';
    p.stamp.textContent = st === 'ok' ? 'ANSLUTEN' : st === 'connecting' || st === 'off' ? 'ANSLUTER' : 'INTE ANSLUTEN';
    if (st !== 'ok' && !HA.all().length) {
      el('p', 'hint', b, st === 'nostrom' ? 'Behöver strömproxyn (Mer, Strömproxy).' : st === 'nohem' ? 'Hemreläet på PC:n svarar inte just nu.' : 'Ansluter till huset…');
    } else {
      var ps = people(), home = ps.filter(function (x) { return x.state === 'home'; });
      el('p', 'hus-pnamn', b, home.length ? 'Hemma: ' + home.map(name).join(', ') : 'Ingen är hemma');
      var lit = list('light', on).length;
      var w = weatherId() && HA.state(weatherId());
      el('p', 'hint', b, (lit ? lit + (lit === 1 ? ' lampa tänd' : ' lampor tända') : 'Alla lampor släckta') +
        (w && attr(w).temperature != null ? ', ' + Math.round(attr(w).temperature) + '° ute' : ''));
    }
    var go = el('button', 'hbtn wide', b, 'Öppna huset');
    go.onclick = function () { api.show('hus'); };
  }

  var hemUsing = false;
  function hemOn() { if (!hemUsing) { hemUsing = true; HA.use(); } }

  HA.onChange(function () { fetchInfo(false); paint(); });

  return {
    draw: function () { if (!shown) { shown = true; HA.use(); } draw(); fetchInfo(true); },
    show: function () { if (!shown) { shown = true; HA.use(); } paint(); fetchInfo(false); },
    leave: function () { if (shown) { shown = false; HA.release(); } },
    panel: panel,
    /** Fliken Hem visas igen (rutan Huset finns kvar). */
    hemShow: function () { if (panels.length) hemOn(); },
    /** Fliken Hem lämnas: rutan behöver inte längre huset. */
    hemLeave: function () { if (hemUsing) { hemUsing = false; HA.release(); } }
  };
};
