/*
 * Home Assistant för hemma-TV:arna (Command Center Hemma, hemcc.js): läser husets lägen direkt från Home Assistant
 * via dess WebSocket-API, så att allt uppdateras när det händer (ingen hämtning var n:e sekund).
 *
 *   koppling  Adressen (t.ex. http://192.168.86.21:8123) och en långlivad åtkomsttoken (Home Assistant → din profil →
 *             Säkerhet → Långlivade åtkomsttokens) skickas från O.R.T.I. Connect (System → Integrationer → Koppla Home Assistant, koppla.js
 *             tar emot meddelandet 'hass') och sparas bara på TV:n (Prefs 'hass.url', 'hass.token'). Aldrig i repot.
 *   ström     Ansluter när Command Center visas (Hass.start) och stänger två minuter efter att den döljs (Hass.stop),
 *             så att TV:n inte håller en öppen anslutning i onödan. Tappas anslutningen försöker den igen (5 s, 10 s …
 *             högst 60 s). Fel token: status 'auth' och inga fler försök förrän en ny token kommer.
 *   data      get_states en gång, sedan subscribe_events state_changed. Hass.state(id), Hass.all(), Hass.status().
 *             Hass.call(domän, tjänst, data) styr (Paddans styrpanel, hemstyr.js); Hass.request(msg, done) ger svar
 *             (t.ex. conversation/process: prata med Claude via Assist).
 *
 * Sidan på TV:arna hemma körs från appens eget ursprung (Tizen, webOS), så ws:// till Home Assistant i hemnätet går.
 * ES5.
 */
var Hass = (function () {
  'use strict';
  var ws = null, states = {}, status = 'off', note = '', nextId = 1, retry = 0, retryTimer = 0, stopTimer = 0;
  var wanted = false, listeners = [], notifyTimer = 0, idStates = 0, idSub = 0;
  var pending = {};   // request(): svar som väntas, id → callback (Paddans styrpanel, hemstyr.js)
  var streams = {};   // stream(): händelser som väntas, id → callback (Assist-flödet för Hej ORTI på Paddan)

  function pref(k) { return typeof Prefs !== 'undefined' && Prefs.hass ? String(Prefs.hass(k, '') || '').trim() : ''; }
  function url() { return pref('url').replace(/\/+$/, ''); }
  function token() { return pref('token'); }
  function configured() { return !!(url() && token()); }
  function wsUrl() { return url().replace(/^http/i, 'ws') + '/api/websocket'; }

  function setStatus(s, n) { status = s; note = n || ''; notify(); }
  function notify() {
    if (notifyTimer) return;
    notifyTimer = setTimeout(function () {   // samlar täta ändringar (sensorer) till en ritning per sekund
      notifyTimer = 0;
      for (var i = 0; i < listeners.length; i++) try { listeners[i](); } catch (e) {}
    }, 1000);
  }
  function send(o) { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); } catch (e) {} }

  function connect() {
    clearTimeout(retryTimer);
    if (!wanted || ws) return;
    if (!configured()) { setStatus('off'); return; }
    if (typeof WebSocket === 'undefined') { setStatus('error', 'TV:n saknar WebSocket'); return; }
    setStatus('connecting');
    try { ws = new WebSocket(wsUrl()); } catch (e) { ws = null; setStatus('error', 'Fel adress'); later(); return; }
    ws.onmessage = function (ev) {
      var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.type === 'event' && streams[m.id]) {
        try { streams[m.id](null, m.event); } catch (e) {}
        return;
      }
      if (m.type === 'result' && streams[m.id]) {
        if (!m.success) { var sc = streams[m.id]; delete streams[m.id]; try { sc((m.error && m.error.message) || 'fel'); } catch (e) {} }
        return;
      }
      if (m.type === 'result' && pending[m.id]) {
        var cb = pending[m.id]; delete pending[m.id];
        try { cb(m.success ? null : (m.error && m.error.message) || 'fel', m.result); } catch (e) {}
        return;
      }
      if (m.type === 'auth_required') send({type: 'auth', access_token: token()});
      else if (m.type === 'auth_ok') {
        retry = 0;
        idStates = nextId++; send({id: idStates, type: 'get_states'});
        idSub = nextId++; send({id: idSub, type: 'subscribe_events', event_type: 'state_changed'});
        setStatus('ok');
      } else if (m.type === 'auth_invalid') {
        setStatus('auth', 'Fel token');
        wanted = false;                     // inga nya försök med samma token
        close();
      } else if (m.type === 'result' && m.id === idStates && m.success && m.result && m.result.length !== undefined) {
        states = {};
        for (var i = 0; i < m.result.length; i++) if (m.result[i] && m.result[i].entity_id) states[m.result[i].entity_id] = m.result[i];
        notify();
      } else if (m.type === 'event' && m.id === idSub && m.event && m.event.data) {
        var d = m.event.data;
        if (d.new_state) states[d.entity_id] = d.new_state; else delete states[d.entity_id];
        notify();
      }
    };
    ws.onclose = function () {
      ws = null;
      for (var sid in streams) if (streams.hasOwnProperty(sid)) { try { streams[sid]('Ingen kontakt med Home Assistant'); } catch (e) {} }
      streams = {}; if (status !== 'auth') { setStatus(wanted ? 'error' : 'off', wanted ? 'Ingen kontakt' : ''); later(); } };
    ws.onerror = function () {};
  }
  function later() {
    clearTimeout(retryTimer);
    if (!wanted) return;
    retryTimer = setTimeout(connect, Math.min(60000, 5000 * Math.pow(2, retry++)));
  }
  function close() { var w = ws; ws = null; if (w) { w.onclose = null; try { w.close(); } catch (e) {} } }

  return {
    /** Ansluter (Command Center visas). */
    start: function () { clearTimeout(stopTimer); wanted = true; if (!ws) { retry = 0; connect(); } },
    /** Stänger om två minuter (Command Center dold), om den inte visas igen dessförinnan. */
    stop: function () {
      clearTimeout(stopTimer);
      stopTimer = setTimeout(function () { wanted = false; clearTimeout(retryTimer); close(); if (status !== 'auth') setStatus('off'); }, 120000);
    },
    /** Ny adress eller token (från mobilen): kopplar om direkt om den används. */
    reconnect: function () { close(); states = {}; retry = 0; if (status === 'auth') status = 'off'; if (wanted) connect(); else notify(); },
    configured: configured,
    url: url,
    /** 'off' (inte kopplad), 'connecting', 'ok', 'auth' (fel token), 'error' (ingen kontakt). */
    status: function () { return configured() ? status : 'off'; },
    note: function () { return note; },
    state: function (id) { return states[id] || null; },
    all: function () { var out = [], k; for (k in states) if (states.hasOwnProperty(k)) out.push(states[k]); return out; },
    onChange: function (fn) { listeners.push(fn); },
    call: function (domain, service, data) { send({id: nextId++, type: 'call_service', domain: domain, service: service, service_data: data || {}}); },
    /** Ett eget anrop med svar (t.ex. conversation/process): msg utan id, done(fel, resultat). Utan anslutning: fel direkt. */
    request: function (msg, done) {
      if (!ws || ws.readyState !== 1 || status !== 'ok') { if (done) done('Ingen kontakt med Home Assistant'); return; }
      var id = nextId++, o = {}, k;
      for (k in msg) if (msg.hasOwnProperty(k)) o[k] = msg[k];
      o.id = id;
      if (done) {
        pending[id] = done;
        setTimeout(function () { if (pending[id]) { delete pending[id]; done('Inget svar'); } }, 30000);
      }
      send(o);
    },
    /**
     * Ett anrop med flera händelser (assist_pipeline/run): on(fel) eller on(null, händelse) för varje händelse tills
     * end(id) eller ett fel. Ger id, eller 0 utan anslutning.
     */
    stream: function (msg, on) {
      if (!ws || ws.readyState !== 1 || status !== 'ok') { on('Ingen kontakt med Home Assistant'); return 0; }
      var id = nextId++, o = {}, k;
      for (k in msg) if (msg.hasOwnProperty(k)) o[k] = msg[k];
      o.id = id;
      streams[id] = on;
      send(o);
      return id;
    },
    end: function (id) { delete streams[id]; },
    /** Binärt till Home Assistant (ljudet till Assist: första byten är stt_binary_handler_id). */
    binary: function (bytes) { try { if (ws && ws.readyState === 1) { ws.send(bytes.buffer || bytes); return true; } } catch (e) {} return false; }
  };
})();
