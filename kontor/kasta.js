/*
 * Kasta till kontorets TV (2026-12-11): ORTI webb på Macen (webb/kasta.js, knappen Kasta) visar skärmen, ett fönster
 * eller en flik här, i ett fönster ovanpå O.R.T.I. Kontor. Stickan byter inte app och O.R.T.I. ligger kvar under.
 *
 *  - Bilden går direkt mellan Macen och stickan (WebRTC, samma wifi). Bara handskakningen går via reläet, på stickans
 *    vanliga sökämne (search.js fromPhone: {t: 'kasta', id, sdp} → svar {t: 'kasta-svar', id, sdp} till mobilämnet).
 *  - {t: 'kasta-slut', id} eller att Macen slutar dela stänger fönstret. Tillbaka på fjärrkontrollen gör det också.
 *  - Ingen ny koppling utåt: STUN hos Google bara för att hitta vägen, ingen bild går genom någon server.
 * ES5 (stickans WebView).
 */
var Kasta = (function () {
  'use strict';
  var ICE = [{urls: 'stun:stun.l.google.com:19302'}];
  var pc = null, nu = '', svar = null, box = null, vid = null, lapp = null, lappT = 0;

  function el(tag, css, parent) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (parent) parent.appendChild(e); return e; }

  function bygg() {
    if (box) return;
    box = el('div', 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483000;display:none;align-items:center;justify-content:center;' +
      'background:rgba(2,6,14,.82);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);opacity:0;transition:opacity .35s ease', document.body);
    box.id = 'kasta';
    vid = el('video', 'max-width:94vw;max-height:90vh;width:94vw;height:90vh;object-fit:contain;background:transparent;' +
      '-webkit-filter:drop-shadow(0 24px 60px rgba(0,0,0,.55));filter:drop-shadow(0 24px 60px rgba(0,0,0,.55))', box);
    vid.setAttribute('playsinline', '');
    vid.autoplay = true;
    lapp = el('div', 'position:absolute;left:50%;bottom:2.2vh;-webkit-transform:translateX(-50%);transform:translateX(-50%);padding:10px 22px;' +
      'border-radius:999px;background:rgba(255,255,255,.12);color:#fff;font:600 22px/1.2 -apple-system,"SF Pro Display",Roboto,sans-serif;' +
      'letter-spacing:.2px;transition:opacity .6s ease', box);
  }

  function visa(text) {
    bygg();
    box.style.display = 'flex';
    setTimeout(function () { box.style.opacity = '1'; }, 20);
    lapp.textContent = text;
    lapp.style.opacity = '1';
    clearTimeout(lappT);
    lappT = setTimeout(function () { lapp.style.opacity = '0'; }, 5000);
  }

  function stang() {
    if (pc) { try { pc.close(); } catch (e) {} pc = null; }
    nu = '';
    if (!box) return;
    box.style.opacity = '0';
    setTimeout(function () { if (!pc && box) { box.style.display = 'none'; try { vid.srcObject = null; } catch (e) {} } }, 400);
  }

  /** Väntar tills stickan har hittat sina vägar (eller högst 3 s), så att svaret kan skickas i ett stycke. */
  function klar(p, cb) {
    var gjort = false;
    function en() { if (!gjort) { gjort = true; cb(); } }
    if (p.iceGatheringState === 'complete') { en(); return; }
    p.onicegatheringstatechange = function () { if (p.iceGatheringState === 'complete') en(); };
    setTimeout(en, 3000);
  }

  function erbjudande(o, svara) {
    if (!window.RTCPeerConnection) { svara({t: 'kasta-svar', id: o.id, fel: 'Stickan kan inte ta emot bild (WebRTC saknas).'}); return; }
    stang();
    svar = svara;
    var p = new RTCPeerConnection({iceServers: ICE});
    pc = p;
    nu = String(o.id || '');
    p.ontrack = function (e) {
      if (p !== pc) return;
      var s = e.streams && e.streams[0];
      if (!s) { s = vid && vid.srcObject || new MediaStream(); s.addTrack(e.track); }
      bygg();
      if (vid.srcObject !== s) vid.srcObject = s;
      var spela = vid.play();
      if (spela && spela.catch) spela.catch(function () { vid.muted = true; vid.play(); });
      visa('Från ' + (o.fran || 'Macen') + '  ·  Tillbaka stänger');
    };
    p.onconnectionstatechange = function () {
      if (p === pc && (p.connectionState === 'failed' || p.connectionState === 'closed')) stang();
    };
    p.oniceconnectionstatechange = function () {
      if (p === pc && p.iceConnectionState === 'failed') stang();
    };
    p.setRemoteDescription({type: 'offer', sdp: String(o.sdp || '')})
      .then(function () { return p.createAnswer(); })
      .then(function (a) { return p.setLocalDescription(a); })
      .then(function () {
        klar(p, function () { if (p === pc) svara({t: 'kasta-svar', id: nu, sdp: p.localDescription.sdp}); });
      })
      .catch(function (e) { stang(); svara({t: 'kasta-svar', id: o.id, fel: String(e && e.message || e)}); });
  }

  // Tillbaka på fjärrkontrollen stänger fönstret (före allt annat, så att O.R.T.I. inte också går tillbaka).
  window.addEventListener('keydown', function (e) {
    if (!box || box.style.display === 'none') return;
    var k = e.keyCode, back = k === 4 || k === 8 || k === 27 || k === 10009 || k === 461 || e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack';
    if (!back) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    // Säg till Macen att fönstret stängdes här, så att knappen där slutar dela.
    if (svar && nu) svar({t: 'kasta-svar', id: nu, slut: true});
    stang();
  }, true);

  return {
    /** Ett meddelande från webben (search.js fromPhone); svara skickar till mobilämnet (tellPhone). */
    msg: function (o, svara) {
      if (o.t === 'kasta') erbjudande(o, svara);
      else if (o.t === 'kasta-slut' && (!o.id || o.id === nu)) stang();
    },
    stang: stang,
    pa: function () { return !!pc; }
  };
})();
