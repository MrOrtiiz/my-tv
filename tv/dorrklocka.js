/*
 * Dörrklockans bild på TV:arna hemma (2027-01-01): när någon ringer på dörren och My TV är framme visas kameran uppe till
 * vänster i 30 sekunder, över startsidan, Infotavlan och IPTV-spelaren. Inget ljud.
 *
 *   ringer    event.* med device_class doorbell i Home Assistant (Nest-dörrklockan: event.…_chime). Lyssnar över ropa.js
 *             lilla anslutning (subscribe_entities, bara event och camera), alltså inte när en annan app är framme.
 *   kamera    den vars namn börjar som dörrklockans, annars den som heter entré/dörr, annars husets enda kamera
 *   bild      rörlig bild genom Home Assistant (camera/webrtc/offer). Går det inte på två försök: stillbilder (camera_proxy),
 *             en ny var 3:e sekund. En Nest-kamera med WebRTC har inga riktiga stillbilder; Home Assistant ger då en platshållare.
 *   av/på     Hemskärm → Dörrklockans bild (Prefs 'hass.klocka', på från början). Hemskärm → Prova dörrklockan visar den direkt.
 *
 * Nest-kamerans ordning i erbjudandet (ljud, bild, datakanal) enligt Googles SDM-API. ES5.
 */
var Dorrklocka = (function () {
  'use strict';
  var SEK = 30, VANTA = 9000, FORSOK = 2;
  var lage = {}, attr = {}, box = null, d = {}, uppe = false, dolj = 0, nu = null, still = 0;

  function pa() { return !(typeof Prefs !== 'undefined' && Prefs.hass && Prefs.hass('klocka', true) === false); }
  function el(tag, cls, p, t) { var n = document.createElement(tag); if (cls) n.className = cls; if (t) n.textContent = t; if (p) p.appendChild(n); return n; }

  // MARK: - Lyssna

  /** subscribe_entities: a = alla först, c = ändringar ({'+': {s, a}}), r = borttagna. null = anslutningen stängdes. */
  function handelse(ev) {
    var id, i, c;
    if (!ev) return;
    for (id in ev.a || {}) if (ev.a.hasOwnProperty(id)) { lage[id] = ev.a[id].s; attr[id] = ev.a[id].a || {}; }
    for (id in ev.c || {}) if (ev.c.hasOwnProperty(id)) {
      c = ev.c[id]['+'] || {};
      for (i in c.a || {}) if (c.a.hasOwnProperty(i)) { attr[id] = attr[id] || {}; attr[id][i] = c.a[i]; }
      if (c.s !== undefined && c.s !== lage[id]) { var fore = lage[id]; lage[id] = c.s; if (ringde(id, fore, c.s)) ring(id); }
    }
    for (i = 0; i < (ev.r || []).length; i++) { delete lage[ev.r[i]]; delete attr[ev.r[i]]; }
  }
  /** Ett riktigt tryck: tillståndet är tiden för senaste tryckningen. När givaren kommer tillbaka efter ett avbrott är tiden gammal. */
  function ringde(id, fore, s) {
    if (!/^event\./.test(id) || (attr[id] || {}).device_class !== 'doorbell') return false;
    var t = Date.parse(s);
    if (isNaN(t)) return false;
    return (fore && !isNaN(Date.parse(fore))) || Math.abs(Date.now() - t) < 60000;
  }
  function kamera(id) {
    var k, alla = [], stam = String(id || '').replace(/^event\./, '').replace(/_(chime|ring|doorbell|dorrklocka|klocka|ringklocka)$/, '');
    for (k in lage) if (lage.hasOwnProperty(k) && /^camera\./.test(k) && !/artwork/i.test(k)) alla.push(k);
    for (k = 0; stam && k < alla.length; k++) if (alla[k].indexOf('camera.' + stam) === 0) return alla[k];
    for (k = 0; k < alla.length; k++) if (/entre|entré|dorr|dörr|door/i.test(alla[k] + ' ' + (attr[alla[k]].friendly_name || ''))) return alla[k];
    return alla.length === 1 ? alla[0] : '';
  }

  // MARK: - Rutan

  function bygg() {
    box = el('div'); box.id = 'dorrklocka'; box.setAttribute('role', 'alert');
    d.video = el('video', '', box); d.video.muted = true; d.video.autoplay = true; d.video.setAttribute('playsinline', '');
    d.img = el('img', '', box); d.img.alt = '';
    d.vantar = el('div', 'd-vantar', box);
    var t = el('div', 'd-text', box); d.rub = el('b', '', t); d.under = el('span', '', t);
    d.video.addEventListener('playing', function () {
      if (!nu) return;
      nu.spelar = true; clearTimeout(nu.vakt); stillAv(); box.className = 'on video'; rakna(SEK);
    });
    var to = document.getElementById('toast'); (to && to.parentNode || document.body).appendChild(box);
  }
  function rakna(s) { clearTimeout(dolj); dolj = setTimeout(stopp, s * 1000); }

  function ring(id, prov) {
    if (!prov && !pa()) return;
    if (!box) bygg();
    d.rub.textContent = prov ? 'Ytterdörren' : 'Det ringer på dörren';
    d.under.textContent = prov ? 'Prov, ingen har ringt' : 'Klockan ' + ('0' + new Date().getHours()).slice(-2) + ':' + ('0' + new Date().getMinutes()).slice(-2);
    if (uppe) { rakna(SEK); return; }   // en ringning till: bilden får vara kvar längre
    uppe = true; document.body.classList.add('dorr-uppe');   // Infotavlans musikruta står på samma plats
    box.className = 'on'; d.vantar.textContent = 'Hämtar bilden …';
    rakna(SEK + FORSOK * VANTA / 1000);
    var k = kamera(id);
    if (!k) { d.vantar.textContent = 'Ingen kamera hittades i Home Assistant.'; rakna(12); return; }
    rorlig(k, 1);
  }
  function stopp() {
    clearTimeout(dolj); uppe = false; document.body.classList.remove('dorr-uppe');
    stang(); stillAv();
    if (box) box.className = '';
  }

  // MARK: - Rörlig bild (WebRTC genom Home Assistant)

  function stang() {
    var f = nu; nu = null;
    if (!f) return;
    clearTimeout(f.vakt);
    if (f.sub) Ropa.sluta(f.sub);
    try { if (f.pc) f.pc.close(); } catch (e) {}
    try { d.video.srcObject = null; } catch (e) {}
  }
  function rorlig(k, n) {
    if (!uppe) return;
    if (typeof RTCPeerConnection === 'undefined') { stillbild(k); return; }
    var f = nu = {ko: [], sess: '', spelar: false, sub: 0, pc: null};
    function min() { return nu === f; }
    function miss() {
      if (!min()) return;
      stang();
      if (box) box.className = 'on';
      if (!uppe) return;
      if (n < FORSOK) setTimeout(function () { if (uppe && !nu) rorlig(k, n + 1); }, 500); else stillbild(k);
    }
    function kandidat(c) { Ropa.be({type: 'camera/webrtc/candidate', entity_id: k, session_id: f.sess, candidate: c}); }
    f.vakt = setTimeout(miss, VANTA);
    Ropa.be({type: 'camera/webrtc/get_client_config', entity_id: k}, function (conf) {
      if (!min()) return;
      if (!conf) { stang(); stillbild(k); return; }   // kameran kan inte WebRTC
      try {
        var pc = f.pc = new RTCPeerConnection(conf.configuration || {}), strom = new MediaStream(), val;
        if (pc.addTransceiver) { pc.addTransceiver('audio', {direction: 'recvonly'}); pc.addTransceiver('video', {direction: 'recvonly'}); }
        else val = {offerToReceiveAudio: true, offerToReceiveVideo: true};
        if (conf.dataChannel) pc.createDataChannel(conf.dataChannel);
        pc.ontrack = function (e) {
          if (!min()) return;
          strom.addTrack(e.track);
          if (e.track.kind !== 'video') return;
          d.video.srcObject = strom;
          var p = d.video.play(); if (p && p['catch']) p['catch'](function () {});
        };
        pc.oniceconnectionstatechange = function () { if (pc.iceConnectionState === 'failed') miss(); };
        pc.onicecandidate = function (e) {
          if (!e.candidate || !min()) return;
          var c = {candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex};
          if (f.sess) kandidat(c); else f.ko.push(c);
        };
        pc.createOffer(val).then(function (o) { return pc.setLocalDescription(o).then(function () { return o; }); }).then(function (o) {
          if (!min()) return;
          f.sub = Ropa.strom({type: 'camera/webrtc/offer', entity_id: k, offer: o.sdp}, function (ev) {
            if (!min()) return;
            if (!ev || ev.type === 'error') miss();
            else if (ev.type === 'session') { f.sess = ev.session_id; while (f.ko.length) kandidat(f.ko.shift()); }
            else if (ev.type === 'answer') pc.setRemoteDescription({type: 'answer', sdp: ev.answer})['catch'](miss);
            else if (ev.type === 'candidate' && ev.candidate) pc.addIceCandidate(ev.candidate)['catch'](function () {});
          });
        })['catch'](miss);
      } catch (e) { miss(); }
    });
  }

  // MARK: - Stillbilder

  function stillAv() { clearTimeout(still); still = 0; d.img && (d.img.onload = d.img.onerror = null); }
  function stillbild(k) {
    if (!uppe) return;
    var fel = 0;
    rakna(SEK);
    function igen(ms) { clearTimeout(still); still = setTimeout(hamta, ms); }
    function miss() { if (!uppe) return; if (++fel > 2 && box.className !== 'on still') d.vantar.textContent = 'Kunde inte hämta bilden från dörrklockan.'; igen(3000); }
    function hamta() {
      if (!uppe) return;
      Ropa.be({type: 'auth/sign_path', path: '/api/camera_proxy/' + k, expires: 60}, function (r) {
        if (!uppe) return;
        if (!r || !r.path) { miss(); return; }
        d.img.onload = function () { box.className = 'on still'; fel = 0; igen(3000); };
        d.img.onerror = miss;
        d.img.src = Ropa.adress() + r.path;
      });
    }
    hamta();
  }

  function start() {
    if (!window.Ropa || !Ropa.lyssna) return;
    Ropa.lyssna({type: 'subscribe_entities', include: {domains: ['event', 'camera']}}, handelse);
    document.addEventListener('visibilitychange', function () { if (document.hidden) stopp(); });
  }
  start();
  return {
    pa: pa,
    /** Bara på TV:arna hemma med Home Assistant kopplat (inte Paddan eller webben, som ropa.js). */
    finns: function () { return !window.WEBB && !(window.CONFIG && CONFIG.hemstyr) && !!(window.Hass && Hass.configured()); },
    /** Kan visas här: My TV har kontakt med Home Assistant. */
    klar: function () { return !!(window.Ropa && Ropa.klar && Ropa.klar()); },
    prova: function () { if (this.klar()) { ring('', true); return true; } return false; },
    synlig: function () { return uppe; }
  };
})();
