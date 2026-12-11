/*
 * Kasta till kontorets TV (2026-12-11, Yuris önskan: slippa byta till Apple TV). Knappen Kasta i listen (index.html):
 * Macen frågar vad som ska visas (hela skärmen, ett fönster eller en flik), och bilden kommer upp i ett fönster ovanpå
 * O.R.T.I. Kontor på stickan (kontor/kasta.js). Stickan byter inte app. Knappen igen, eller Sluta dela, stänger.
 *
 *  - Bilden går direkt Macen → stickan (WebRTC), så de behöver vara på samma wifi (Imperial Command). Handskakningen går
 *    via reläet på stickans vanliga sökämne från Connect (orti.connect, gruppen Jobbet), som "Hämta från TV:n".
 *  - Ljud följer med bara när en flik delas i Chrome (Safari delar inget ljud).
 *  - Finns inte på iPhone/iPad (webbläsaren där kan inte dela skärmen).
 */
var Kasta = (function () {
  'use strict';
  var RELAY = 'https://orti-relay.ynafcop90.workers.dev/', BACKUP = 'https://ntfy.sh/';
  var ICE = [{urls: 'stun:stun.l.google.com:19302'}];
  var pc = null, strom = null, lyss = [], id = '', tv = null, rl = '', vakt = 0;
  var lyssnare = [];

  function rawGet(k) { try { return window.WEBB_raw ? WEBB_raw.get(k) : localStorage.getItem(k); } catch (e) { return null; } }
  function read(k, d) { try { var v = JSON.parse(rawGet(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function rid(n) {
    var abc = 'abcdefghijklmnopqrstuvwxyz0123456789', out = '', b = new Uint8Array(n);
    crypto.getRandomValues(b);
    for (var i = 0; i < n; i++) out += abc.charAt(b[i] % abc.length);
    return out;
  }
  function meddela(text, lage) { lyssnare.forEach(function (f) { try { f(text, lage); } catch (e) {} }); }

  /** Kan den här webbläsaren dela skärmen? (Inte på iPhone/iPad.) */
  function kan() { return !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && window.RTCPeerConnection); }

  /** Kontorets TV i Connect: gruppen Jobbet (kontor), inte webben själv. Annars en som heter som stickan. */
  function kontoret() {
    var c = read('orti.connect', null), list = (c && c.devices || []).filter(function (d) {
      return d && d.s && !d.webb && !/\(webb\)\s*$/.test(d.name || '');
    });
    var hit = list.filter(function (d) { return d.grp === 'kontor'; });
    if (!hit.length) hit = list.filter(function (d) { return /kontor|jobb|office|stick|android|xiaomi/i.test(d.name || ''); });
    return hit[0] || null;
  }

  function skicka(o) {
    var body = JSON.stringify(o), url = rl + tv.s + '-tv?cache=no';
    var opt = {method: 'POST', cache: 'no-store', referrerPolicy: 'no-referrer'};
    if (body.length <= 3800) return fetch(url, Object.assign({body: body}, opt));
    // Reläet tar 4 kB per meddelande: i delar, en i taget (search.js joinPart sätter ihop dem).
    var pid = rid(8), n = Math.ceil(body.length / 3000), i = 0;
    function nasta() {
      if (i >= n) return Promise.resolve();
      var d = body.slice(i * 3000, (i + 1) * 3000);
      return fetch(url, Object.assign({body: JSON.stringify({t: 'part', id: pid, i: i++, n: n, d: d})}, opt)).then(nasta);
    }
    return nasta();
  }

  /** Lyssnar efter stickans svar på mobilämnet (båda reläerna, som tvnycklar.js). */
  function lyssna(svar) {
    var delar = {};
    [rl, RELAY, BACKUP].filter(function (r, i, a) { return r && a.indexOf(r) === i; }).forEach(function (r) {
      var x;
      try { x = new EventSource(r + tv.s + '-ph/sse'); } catch (e) { return; }
      lyss.push(x);
      x.onmessage = function (e) {
        var m, o;
        try { m = JSON.parse(e.data); o = JSON.parse(m.message); } catch (er) { return; }
        if (o && o.t === 'part') {
          if (!o.id || !(o.n > 0) || o.n > 20) return;
          var p = delar[o.id] || (delar[o.id] = []);
          p[o.i] = String(o.d || '');
          for (var i = 0; i < o.n; i++) if (p[i] === undefined) return;
          try { o = JSON.parse(p.join('')); } catch (er) { return; }
        }
        if (o && o.t === 'kasta-svar' && o.id === id) svar(o);
      };
    });
  }
  function slutaLyssna() { lyss.forEach(function (x) { try { x.close(); } catch (e) {} }); lyss = []; }

  function klar(p) {
    return new Promise(function (ok) {
      if (p.iceGatheringState === 'complete') { ok(); return; }
      p.addEventListener('icegatheringstatechange', function () { if (p.iceGatheringState === 'complete') ok(); });
      setTimeout(ok, 3000);
    });
  }

  function stopp(text, lage) {
    clearTimeout(vakt);
    slutaLyssna();
    if (tv && id) skicka({t: 'kasta-slut', id: id}).catch(function () {});
    if (strom) strom.getTracks().forEach(function (t) { t.stop(); });
    if (pc) { try { pc.close(); } catch (e) {} }
    pc = null; strom = null; id = '';
    meddela(text || 'Slutade kasta.', lage || 'av');
  }

  /** Startar. Ska anropas direkt från ett klick (Safari kräver det för skärmdelningen). */
  function start() {
    if (pc) { stopp(); return; }
    if (!kan()) { meddela('Den här webbläsaren kan inte dela skärmen. Använd Chrome eller Safari på Macen.', 'fel'); return; }
    tv = kontoret();
    if (!tv) { meddela('Kontorets TV är inte kopplad här än. Öppna Inställningar → Connect och skanna QR-koden på TV:n.', 'fel'); return; }
    rl = tv.rl || RELAY;
    var chromium = /Chrome|Chromium|Edg\//.test(navigator.userAgent);
    var fraga = {video: {frameRate: {ideal: 30, max: 30}}, audio: chromium};
    if (chromium) fraga.systemAudio = 'include';
    navigator.mediaDevices.getDisplayMedia(fraga).then(function (s) {
      strom = s;
      id = rid(10);
      meddela('Ansluter till ' + tv.name + '…', 'vantar');
      var p = new RTCPeerConnection({iceServers: ICE});
      pc = p;
      s.getTracks().forEach(function (t) {
        if (t.kind === 'video' && 'contentHint' in t) t.contentHint = 'detail';
        t.addEventListener('ended', function () { if (pc === p) stopp(); });
        p.addTrack(t, s);
      });
      p.addEventListener('connectionstatechange', function () {
        if (pc !== p) return;
        if (p.connectionState === 'connected') { p.__var = true; clearTimeout(vakt); meddela('Visas på ' + tv.name + '.', 'pa'); }
        if (p.connectionState === 'failed') stopp(p.__var ? 'Kontakten med ' + tv.name + ' bröts.' : 'Bilden kom inte fram. Är Macen på samma wifi som stickan (Imperial Command)?', 'fel');
      });
      lyssna(function (o) {
        if (pc !== p) return;
        if (o.slut) { stopp('Stängdes på ' + tv.name + '.', 'av'); return; }
        if (o.fel || !o.sdp) { stopp('Stickan svarade: ' + (o.fel || 'inget svar'), 'fel'); return; }
        p.setRemoteDescription({type: 'answer', sdp: o.sdp}).catch(function (e) { stopp('Fel: ' + e.message, 'fel'); });
      });
      return p.createOffer().then(function (o) { return p.setLocalDescription(o); }).then(function () { return klar(p); }).then(function () {
        if (pc !== p) return;
        var fran = /Mac/.test(navigator.platform || navigator.userAgent) ? 'Macen' : 'datorn';
        return skicka({t: 'kasta', id: id, sdp: p.localDescription.sdp, fran: fran});
      }).then(function () {
        vakt = setTimeout(function () {
          if (pc === p && p.connectionState !== 'connected') stopp('Stickan svarade inte. Är O.R.T.I. öppen på kontorets TV, och Macen på samma wifi?', 'fel');
        }, 20000);
      });
    }).catch(function (e) {
      if (e && e.name === 'NotAllowedError') { meddela('Inget delades.', 'av'); return; }
      stopp('Kunde inte dela: ' + (e && e.message || e), 'fel');
    });
  }

  return {
    kan: kan,
    start: start,
    stopp: function () { if (pc) stopp(); },
    pa: function () { return !!pc; },
    tv: kontoret,
    /** f(text, läge): läge = vantar | pa | av | fel */
    andring: function (f) { lyssnare.push(f); }
  };
})();
