/*
 * Ropa från Paddan hörs på TV:arna (2026-12-31, Yuri: "ropa funktionen ska även ropa ut på tv i alla rum").
 *
 * Paddan (hem3d-mer.js) skickar händelsen 'orti_ropa' {id, text, rost, till} i Home Assistant (till = namnen på valda TV:ar, annars alla). Varje TV hemma där My TV är framme
 * lyssnar här, visar texten stort överst och läser upp den med husets röst. Det som visas på TV:n fortsätter. TV:n
 * svarar med 'orti_ropa_svar' {id, namn}, så att Paddan kan berätta var ropet kom fram.
 *
 *   ström   En egen liten anslutning som bara får ropen (inte husets alla lägen, som hass.js), så att den kan vara öppen
 *           hela tiden. Den stängs när My TV inte syns (Netflix, IPTV-appen, avstängd TV) och öppnas när My TV är tillbaka.
 *           Ett rop som blivit liggande medan TV:n sov visas inte i efterhand.
 *   ljud    media_source/resolve_media ger ljudfilens adress i Home Assistant (samma röst som i högtalarna).
 *   inte    på Paddan (den ropar), inte på webben.
 *
 *   fler     Dörrklockans bild (dorrklocka.js) använder samma anslutning: lyssna, be, strom och sluta längst ner.
 *
 * Adressen och token: Prefs 'hass.url' och 'hass.token' (som hass.js). ES5.
 */
var Ropa = (function () {
  'use strict';
  var ws = null, n = 1, vantar = {}, prenum = 0, forsok = 0, omTimer = 0, senast = '', ruta = null, dolj = 0, ljud = null, slag = 0, levde = 0;
  var lyssnare = [], strommar = {};   // dorrklocka.js: det den lyssnar på (igen vid varje anslutning) och pågående strömmar

  function pref(k) { return typeof Prefs !== 'undefined' && Prefs.hass ? String(Prefs.hass(k, '') || '').trim() : ''; }
  function url() { return pref('url').replace(/\/+$/, ''); }
  function far() { return !window.WEBB && !(window.CONFIG && CONFIG.hemstyr) && typeof WebSocket !== 'undefined'; }
  function send(o, svar) {
    if (!ws || ws.readyState !== 1) return 0;
    o.id = n++; if (svar) vantar[o.id] = svar;
    try { ws.send(JSON.stringify(o)); } catch (e) {}
    return o.id;
  }

  function koppla() {
    clearTimeout(omTimer);
    if (ws || document.hidden || !far()) return;
    if (!url() || !pref('token')) { omTimer = setTimeout(koppla, 60000); return; }   // valvet kan komma senare
    var w, tok = pref('token');
    try { w = new WebSocket(url().replace(/^http/i, 'ws') + '/api/websocket'); } catch (e) { igen(); return; }
    ws = w; vantar = {}; tomStrommar(); prenum = 0;
    w.onmessage = function (ev) {
      var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (ws !== w) return;
      levde = Date.now();
      if (m.type === 'auth_required') { try { w.send(JSON.stringify({type: 'auth', access_token: tok})); } catch (e) {} }
      else if (m.type === 'auth_ok') { forsok = 0; prenum = send({type: 'subscribe_events', event_type: 'orti_ropa'}); for (var i = 0; i < lyssnare.length; i++) strom(lyssnare[i].msg, lyssnare[i].on); }
      else if (m.type === 'auth_invalid') { stang(); forsok = 7; igen(); }          // fel token: provar sällan
      else if (m.type === 'event' && m.id === prenum && m.event) rop(m.event.data || {});
      else if (strommar[m.id]) { if (m.type === 'event') strommar[m.id](m.event); else if (m.type === 'result' && !m.success) { var s = strommar[m.id]; delete strommar[m.id]; s(null); } }
      else if (vantar[m.id]) { var f = vantar[m.id]; delete vantar[m.id]; f(m.success ? m.result : null); }
    };
    w.onclose = function () { if (ws === w) { ws = null; tomStrommar(); igen(); } };
    w.onerror = function () {};
  }
  function igen() { clearTimeout(omTimer); omTimer = setTimeout(koppla, Math.min(300000, 5000 * Math.pow(2, forsok++))); }
  function stang() { var w = ws; ws = null; tomStrommar(); clearTimeout(omTimer); if (w) { w.onclose = null; try { w.close(); } catch (e) {} } }

  /** Ett anrop som ger flera händelser: on(händelse), on(null) när det nekas eller anslutningen stängs. Ger id, 0 utan anslutning. */
  function strom(msg, on) { var o = {}, k; for (k in msg) if (msg.hasOwnProperty(k)) o[k] = msg[k]; var id = send(o); if (id) strommar[id] = on; return id; }
  function tomStrommar() { var s = strommar, k; strommar = {}; for (k in s) if (s.hasOwnProperty(k)) try { s[k](null); } catch (e) {} }

  function rop(d) {
    var text = String(d.text || '').trim().slice(0, 300), id = String(d.id || '');
    if ((!text && !d.fraga) || id === senast || Date.now() - slag > 12000) return;   // TV:n har sovit: ropet är gammalt
    var namn = window.Search && Search.tvName ? Search.tvName() : (window.CONFIG && CONFIG.tvName) || 'TV';
    if (d.till && !d.till.some(function (x) { return samma(String(x), namn); })) return;   // en annan tv är vald
    senast = id;
    send({type: 'fire_event', event_type: 'orti_ropa_svar', event_data: {id: id, namn: namn}});
    if (d.fraga) return;   // Paddan undrar bara vilka som finns: inget syns eller hörs
    visa(text);
    if (/^tts\./.test(d.rost || '')) {
      send({type: 'media_source/resolve_media', media_content_id: 'media-source://tts/' + d.rost + '?message=' + encodeURIComponent(text) + '&language=sv-SE'},
        function (r) { if (r && r.url) spela(/^https?:/i.test(r.url) ? r.url : url() + r.url); });
    }
  }
  /** Som sammaTv i hem3d-mer.js: "The Frame" och "The Frame Art". */
  function samma(a, b) { a = a.toLowerCase(); b = b.toLowerCase(); return a === b || (Math.min(a.length, b.length) > 3 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0)); }
  function visa(text) {
    if (!ruta) {
      ruta = document.createElement('div'); ruta.id = 'ropa'; ruta.setAttribute('role', 'alert');
      ruta.appendChild(document.createElement('small')); ruta.appendChild(document.createElement('b'));
      ruta.firstChild.textContent = 'Från Paddan';
      var t = document.getElementById('toast'); (t && t.parentNode || document.body).appendChild(ruta);
    }
    ruta.lastChild.textContent = text; ruta.className = ''; void ruta.offsetWidth; ruta.className = 'on';
    clearTimeout(dolj); dolj = setTimeout(function () { ruta.className = ''; }, 12000);
  }
  function spela(adress) {
    try {
      if (ljud) ljud.pause();
      ljud = new Audio(adress); ljud.volume = 1;
      var p = ljud.play(); if (p && p['catch']) p['catch'](function () {});   // får TV:n inte spela syns texten ändå
    } catch (e) {}
  }

  function start() {
    if (!far()) return;
    slag = Date.now();
    setInterval(function () {
      slag = Date.now();
      if (ws && ws.readyState === 1 && slag - levde > 45000) {
        if (slag - levde > 100000) { stang(); koppla(); } else send({type: 'ping'});
      }
    }, 5000);
    document.addEventListener('visibilitychange', function () { if (document.hidden) stang(); else { slag = Date.now(); forsok = 0; stang(); koppla(); } });
    setTimeout(koppla, 4000);   // efter startsidan
  }
  start();
  return {
    klar: function () { return !!(ws && prenum); },
    /** Lyssnar nu och efter varje ny anslutning. */
    lyssna: function (msg, on) { lyssnare.push({msg: msg, on: on}); if (ws && prenum) strom(msg, on); },
    strom: strom,
    sluta: function (id) { if (strommar[id]) { delete strommar[id]; send({type: 'unsubscribe_events', subscription: id}); } },
    /** Ett anrop med ett svar: done(resultat), done(null) vid fel. */
    be: function (msg, done) { if (!send(msg, done) && done) done(null); },
    adress: url
  };
})();
