/*
 * My TV på webben: Connect och webbens flikar pratar direkt med varandra i samma webbläsare (BroadcastChannel),
 * utöver reläet. Läggs först i flikarna (ram.html) och i Connect-ramen (connect-ram.html). Bara webben.
 *
 * Det som skickas till reläet eller ntfy.sh på en fmtv-kanal (POST, med fetch eller XMLHttpRequest) går också ut här,
 * och en lyssnare (EventSource) på samma kanal i en annan ram får det direkt. Så är Connect i My TV alltid kopplad
 * till webben den sitter i, också när nätet stoppar reläet (jobbets nät stoppar workers.dev). Samma meddelande som
 * sedan kommer via nätet släpps (räknat per kanal och innehåll, så att två likadana knapptryck båda går fram).
 */
(function () {
  'use strict';
  if (window.__ortiLokal || !window.BroadcastChannel || !window.EventSource) return;
  window.__ortiLokal = true;

  var bc = new BroadcastChannel('orti-lokal');
  var RELAY = /^https:\/\/(orti-relay\.ynafcop90\.workers\.dev|ntfy\.sh)\/([^\/?#]+)(\/sse)?([?#]|$)/;
  var pending = {};   // "kanal|innehåll" → [tider] för meddelanden som kom lokalt; nätets kopia av dem släpps
  var listeners = []; // {es, topics}
  var mine = new WeakSet();

  function topicOf(url) { var m = RELAY.exec(String(url || '')); return m && !m[3] && m[2].indexOf(',') < 0 && /^fmtv-/.test(m[2]) ? m[2] : ''; }
  function sent(url, body) {
    var t = topicOf(url);
    if (!t || typeof body !== 'string' || !body) return;
    bc.postMessage({topic: t, message: body, time: Math.floor(Date.now() / 1000), id: 'lokal-' + Math.random().toString(36).slice(2, 12)});
  }

  // MARK: - Det som skickas

  var nativeFetch = window.fetch;
  window.fetch = function (input, init) {
    try {
      var url = typeof input === 'string' ? input : input && input.url, method = (init && init.method) || (input && input.method) || 'GET';
      if (String(method).toUpperCase() === 'POST' && init && typeof init.body === 'string') sent(url, init.body);
    } catch (e) {}
    return nativeFetch.apply(this, arguments);
  };
  var XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) { this.__ol = {m: String(method).toUpperCase(), u: url}; return XO.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function (body) {
    try { if (this.__ol && this.__ol.m === 'POST' && typeof body === 'string') sent(this.__ol.u, body); } catch (e) {}
    return XS.apply(this, arguments);
  };

  // MARK: - Det som tas emot

  function key(t, msg) { return t + '|' + msg; }
  function prune(k) { var now = Date.now(), l = pending[k] || []; l = l.filter(function (at) { return now - at < 20000; }); if (l.length) pending[k] = l; else delete pending[k]; return l; }

  var NES = window.EventSource;
  function LES(url, opts) {
    var es = new NES(url, opts), m = RELAY.exec(String(url || ''));
    if (!m || !m[3]) return es;
    var topics = m[2].split(',');
    // Först av alla lyssnare: nätets kopia av något som redan kom lokalt släpps.
    es.addEventListener('message', function (e) {
      if (mine.has(e)) return;
      var d = null;
      try { d = JSON.parse(e.data); } catch (y) { return; }
      if (!d || d.event !== 'message' || !d.topic) return;
      var k = key(d.topic, d.message), l = prune(k);
      if (l.length) { l.shift(); if (!l.length) delete pending[k]; e.stopImmediatePropagation(); }
    });
    // Lokalt levande (ett meddelande kom här nyss): räknas som öppen, och nätets fel visas inte (Connect visar då
    // Ansluten fast reläet inte nås).
    var L = {es: es, topics: topics, at: 0};
    var real = Object.getOwnPropertyDescriptor(NES.prototype, 'readyState');
    function alive() { return Date.now() - L.at < 90000; }
    Object.defineProperty(es, 'readyState', {configurable: true, get: function () {
      var r = real.get.call(es);
      return r !== 2 && alive() ? 1 : r;
    }});
    es.addEventListener('error', function (e) { if (alive() && real.get.call(es) !== 2) e.stopImmediatePropagation(); });
    L.wake = function () {
      var was = alive();
      L.at = Date.now();
      if (!was && real.get.call(es) !== 1) { var o = new Event('open'); es.dispatchEvent(o); }
    };
    listeners.push(L);
    return es;
  }
  LES.prototype = NES.prototype;
  LES.CONNECTING = 0; LES.OPEN = 1; LES.CLOSED = 2;
  window.EventSource = LES;

  bc.onmessage = function (e) {
    var d = e.data;
    if (!d || !d.topic) return;
    // Bara en lyssnare per kanal får det (en TV lyssnar på både reläet och ntfy.sh).
    listeners = listeners.filter(function (x) { return x.es.readyState !== 2; });
    for (var i = 0; i < listeners.length; i++) {
      if (listeners[i].topics.indexOf(d.topic) < 0) continue;
      var k = key(d.topic, d.message);
      (pending[k] = pending[k] || []).push(Date.now());
      var ev = new MessageEvent('message', {data: JSON.stringify({id: d.id, time: d.time, event: 'message', topic: d.topic, message: d.message})});
      mine.add(ev);
      listeners[i].wake();
      listeners[i].es.dispatchEvent(ev);
      return;
    }
  };
})();
