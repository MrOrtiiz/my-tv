/*
 * Ugglan 8F Observatören: O.R.T.I.:s personliga uttryck (docs/uggla.md). En egen komponent bredvid atomkärnan; den
 * ritar ingenting i holo4.js, intron eller skärmsläckarna och ändrar inte deras rörelser.
 *
 * Rörelserna är tagna rakt ur referensen ORTI-Claude-paket/animation/orti-animation-kallfragment.html (5 dec 2026):
 * samma ljusbanor, samma tider, samma former, allt ljus inne i ugglans egen silhuett (source-atop). Det enda som är
 * ändrat är var energin kommer ifrån: referensens påhittade tal och musik är ersatta av de riktiga nivåerna när appen
 * har dem (voice, music). Saknas de används referensens egna rörelse som ett dekorativt reservläge, och statustexten
 * säger det (den påstår aldrig att den följer basen eller rösten då).
 *
 *   var v = OrtiUggla.mount(el, {detail: 'tv'|'dator'|'mobil'});
 *   v.set('redo'|'lyssnar'|'tanker'|'pratar'|'musik'|'fel'|'klart', 'text under rubriken');
 *   v.voice(0–1)                       talets energi just nu (bara medan det spelas)
 *   v.music({bands: [24 × 0–1], level}) musikens band just nu, eller null = går inte att läsa (dekorativt läge)
 *   v.show(true|false)                 tona fram / ned (ritar inte när den är dold)
 *   v.destroy()                        stoppar bildloopen och tar bort lyssnarna
 *
 * Minskad rörelse (prefers-reduced-motion eller opts.calm()): tiden står still, en stilla bild per läge, högst fyra
 * bilder i sekunden. Bilden laddas lokalt från shared/uggla/ (PNG med alfakanal, ingen ruta bakom). ES5.
 */
var OrtiUggla = (function () {
  'use strict';

  var W = 1000, H = 870;   // referensens rityta
  var KEY = {redo: 'idle', lyssnar: 'listen', tanker: 'think', pratar: 'speak', musik: 'music', fel: 'error', klart: 'success'};
  // Namn och färger som i referensen; texterna utan "simulerad".
  var DEF = {
    idle: ['Redo', 'Här när du behöver mig.', '#70dffb'],
    listen: ['Jag lyssnar', 'Mikrofonen är på.', '#70dffb'],
    think: ['Jag tänker', 'Svaret tas fram.', '#70dffb'],
    speak: ['Jag pratar', 'Svaret läses upp.', '#ffbd59'],
    music: ['Musik spelas', '', '#bd9bff'],
    error: ['Ett fel har upptäckts', 'Något gick inte att nå.', '#ff806c'],
    success: ['Klart', 'Uppgiften är slutförd.', '#87e6bf']
  };
  // Ugglans ljusbanor (referensen, i bildens 0–1-koordinater).
  var PATHS = [[[.11, .16], [.27, .23], [.41, .30], [.49, .45], [.50, .65], [.50, .82]], [[.89, .16], [.73, .23], [.59, .30], [.51, .45], [.50, .65], [.50, .82]],
    [[.12, .47], [.23, .56], [.34, .62], [.50, .65], [.67, .62], [.77, .56], [.88, .47]], [[.22, .69], [.35, .72], [.50, .65], [.65, .72], [.78, .69]],
    [[.19, .30], [.33, .27], [.50, .22], [.67, .27], [.81, .30]]];
  var PALETTE = ['#70e8ff', '#d7a1ff', '#ffbf67', '#9be9d8'];

  // Bildens mapp: bredvid det här skriptet (shared/uggla/), så att den fungerar från tv/, kontor/ och webb/.
  var BASE = (function () {
    var s = document.getElementsByTagName('script');
    for (var i = s.length - 1; i >= 0; i--) {
      var src = s[i].getAttribute('src') || '';
      if (/(^|\/)uggla\.js(\?|$)/.test(src) && /shared\//.test(src)) return src.replace(/uggla\.js(\?.*)?$/, '') + 'uggla/';
    }
    return '../shared/uggla/';
  })();

  var mq = null;
  try { mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) {}

  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  }
  function setClass(e, c, on) {
    var has = (' ' + e.className + ' ').indexOf(' ' + c + ' ') >= 0;
    if (on && !has) e.className = (e.className ? e.className + ' ' : '') + c;
    if (!on && has) e.className = (' ' + e.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, '');
  }
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  var raf = window.requestAnimationFrame ? function (f) { return window.requestAnimationFrame(f); } : function (f) { return setTimeout(function () { f(Date.now()); }, 33); };
  var unraf = window.cancelAnimationFrame ? function (id) { window.cancelAnimationFrame(id); } : function (id) { clearTimeout(id); };

  function mount(host, opts) {
    opts = opts || {};
    var detail = opts.detail || 'dator';
    var fps = detail === 'tv' ? 30 : 60;
    var root = el('div', 'uggla uggla-' + detail, host);
    var canvas = el('canvas', 'uggla-canvas', root);
    canvas.setAttribute('role', 'img');
    var status = el('div', 'uggla-status', root);
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    var nameEl = el('strong', 'uggla-name', status), detailEl = el('span', 'uggla-detail', status);
    var ctx = canvas.getContext('2d');
    var img = new Image(), ready = false;

    var mode = 'idle', text = '', shown = opts.shown !== false, dead = false;
    var t = 0, last = 0, lastDraw = 0, loop = 0, paus = 0, k = 0;
    var voiceT = 0, voiceS = 0, voiceAt = 0;
    var bands = null, bandsAt = 0, sm = [];

    function calm() { return !!(mq && mq.matches) || !!(opts.calm && opts.calm()); }

    // Rityta: referensens 1000 × 870, i den upplösning som faktiskt syns (TV: högst hälften, gamla stickor).
    function size() {
      var w = root.offsetWidth || 400, dpr = window.devicePixelRatio || 1;
      var want = Math.min(detail === 'tv' ? 0.5 : 1, Math.max(0.25, w * dpr / W));
      if (Math.abs(want - k) > 0.02) {
        k = want;
        canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
      }
      var big = w * dpr > 640 && detail !== 'tv';
      var src = BASE + (big ? 'observatoren-1254.png' : 'observatoren-720.png');
      if (img.getAttribute('data-src') !== src) {
        ready = false;
        img.onload = function () { ready = true; draw(); };
        img.setAttribute('data-src', src);
        img.src = src;
      }
    }

    // MARK: - Ritningen (referensens draw(), med riktiga nivåer där de finns)

    function line(x1, y1, x2, y2, c, a, w) {
      ctx.globalAlpha = a === undefined ? 1 : a; ctx.strokeStyle = c; ctx.lineWidth = w || 1;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.globalAlpha = 1;
    }
    function dot(x, y, r, c, a) {
      ctx.globalAlpha = a === undefined ? 1 : a; ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = r * 5 * k;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }

    /** Musikens band just nu (0–1), eller null när de inte går att läsa (dekorativt läge). */
    function realBands() { return bands && Date.now() - bandsAt < 600 ? sm : null; }
    /** Talets energi just nu, eller -1 när ingen nivå kommer (dekorativt läge). */
    function realVoice() { return Date.now() - voiceAt < 400 ? voiceS : -1; }

    function draw() {
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!ready || !img.naturalWidth) return;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      var talking = mode === 'speak', thinking = mode === 'think', err = mode === 'error', listening = mode === 'listen', done = mode === 'success';
      var music = mode === 'music';
      var rb = music ? realBands() : null, rv = talking ? realVoice() : -1;
      var beatPhase = (t * 112 / 60) % 1, beat = Math.exp(-beatPhase * 9), melody = (1 + Math.sin(t * 5.7) * Math.sin(t * 2.9)) / 2;
      if (rb) {   // riktig musik: basen ger slaget, mellanregistret melodin
        beat = clamp((rb[0] + rb[1] + rb[2]) / 3 * 1.3);
        melody = clamp((rb[6] + rb[8] + rb[10] + rb[12]) / 4 * 1.4);
      }
      var c = DEF[mode][2], breath = Math.sin(t * 1.6);
      var rhythm = rv >= 0 ? rv : Math.min(1, Math.pow(Math.max(0, Math.sin(t * 7.7) * .55 + Math.sin(t * 12.3) * .25 + .25), 2));
      var sz = 790 * (1 + (music ? .012 * beat : talking ? .007 * rhythm : .003 * breath)), dx = 500 - sz / 2, dy = 420 - sz / 2;
      function X(u) { return dx + u * sz; }
      function Y(v) { return dy + v * sz; }
      ctx.save();
      if (music) {
        var groove = Math.sin(t * 112 / 60 * Math.PI), tilt = .035 * groove;
        ctx.translate(500 + 7 * groove, 420 - 8 * beat); ctx.rotate(tilt); ctx.scale(1 + .008 * beat, 1 - .012 * beat); ctx.translate(-500, -420);
      }
      ctx.save(); ctx.globalAlpha = .94 + .03 * breath; ctx.drawImage(img, dx, dy, sz, sz); ctx.restore();
      ctx.save(); ctx.globalCompositeOperation = 'source-atop';
      function light(u, v, r, color, opacity) {
        var g = ctx.createRadialGradient(X(u), Y(v), 0, X(u), Y(v), r * sz);
        g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = opacity; ctx.fillStyle = g; ctx.fillRect(X(u) - r * sz, Y(v) - r * sz, r * sz * 2, r * sz * 2); ctx.globalAlpha = 1;
      }
      var i, j, row;
      // Allt ljus ligger inne i ugglans silhuett.
      for (j = 0; j < PATHS.length; j++) {
        var p = PATHS[j], kk;
        for (kk = 0; kk < p.length - 1; kk++) line(X(p[kk][0]), Y(p[kk][1]), X(p[kk + 1][0]), Y(p[kk + 1][1]), c, thinking ? .22 : .07, 1.3);
        var count = music ? 6 : thinking ? 5 : listening ? 3 : talking ? 2 : 1;
        for (i = 0; i < count; i++) {
          var f = (t * (music ? .32 : thinking ? .44 : listening ? .27 : .12) + i / count + j * .17) % 1, pos = f * (p.length - 1),
            k2 = Math.min(p.length - 2, Math.floor(pos)), a = pos - k2;
          var u = p[k2][0] + (p[k2 + 1][0] - p[k2][0]) * a, v = p[k2][1] + (p[k2 + 1][1] - p[k2][1]) * a;
          dot(X(u), Y(v), music ? 1.8 + 2 * beat : thinking ? 3 : 2, music ? (i % 2 ? '#70dffb' : '#e0a4ff') : c, .45 + .25 * (1 + Math.sin(t * 3 + i)) / 2);
        }
      }
      if (music) {
        var phrase = Math.floor(t * 112 / 60 / 4), accent = PALETTE[phrase % PALETTE.length];
        light(.5, .70, .25, '#ffc45c', .16 + .58 * beat);
        light(.365, .405, .16, accent, .15 + .28 * melody); light(.635, .405, .16, PALETTE[(phrase + 1) % 4], .15 + .28 * (1 - melody));
        // Ljusnoderna som rullar genom kinderna.
        for (row = 0; row < 5; row++) for (i = 0; i < 20; i++) {
          var cu = .19 + i * .032, cv = .49 + row * .046 + .022 * Math.sin(i * .62 - t * 5 + row);
          var energy = Math.min(1, (.19 + .45 * beat + .30 * (1 + Math.sin(i * .50 - t * 6 + row)) / 2) * (1 - Math.abs(i - 9.5) / 14));
          dot(X(cu), Y(cv), 1.3 + 2.6 * energy, PALETTE[(row + phrase) % 4], energy);
        }
        // Tunna ljusband över pannan och kinderna.
        for (j = 0; j < 3; j++) {
          ctx.beginPath();
          for (i = 0; i <= 36; i++) {
            var ru = .18 + i * .018, rv2 = .26 + j * .16 + .027 * Math.sin(i * .19 - t * 3 + j) + .012 * beat * Math.cos(i * .5);
            if (i === 0) ctx.moveTo(X(ru), Y(rv2)); else ctx.lineTo(X(ru), Y(rv2));
          }
          ctx.strokeStyle = PALETTE[(j + phrase) % 4]; ctx.lineWidth = 1.5; ctx.globalAlpha = .22 + .20 * melody; ctx.stroke(); ctx.globalAlpha = 1;
        }
        // Equalizern: varje öga blir sitt eget spektrum längs sin bärnstensfärgade båge. Inget utanför ögonen.
        for (var eye = 0; eye < 2; eye++) {
          var eu = eye === 0 ? .365 : .635, ev = .405;
          ctx.save(); ctx.beginPath();
          if (ctx.ellipse) ctx.ellipse(X(eu), Y(ev), sz * .103, sz * .085, 0, 0, Math.PI * 2);
          else { ctx.save(); ctx.translate(X(eu), Y(ev)); ctx.scale(1, .085 / .103); ctx.arc(0, 0, sz * .103, 0, Math.PI * 2); ctx.restore(); }
          ctx.clip();
          var bins = 23;
          for (i = 0; i < bins; i++) {
            var angle = .12 + (Math.PI - .24) * i / (bins - 1), en;
            if (rb) en = Math.min(1, .12 + .88 * (rb[Math.round(i * 23 / 22)] || 0));   // riktiga band
            else {
              var low = Math.exp(-Math.pow((i - 6) / 6, 2)) * beat;
              var mid = (1 + Math.sin(t * 5.2 + i * .64 + eye * .7) * Math.cos(t * 2.7 - i * .23)) / 2;
              var high = (1 + Math.sin(t * 11.1 + i * 1.7 + eye)) / 2;
              en = Math.min(1, .12 + .46 * low + .35 * mid + .16 * high);
            }
            var r0 = .054, r1 = r0 + .009 + .025 * en;
            var u0 = eu + Math.cos(angle) * r0, v0 = ev + Math.sin(angle) * r0 * .90;
            var u1 = eu + Math.cos(angle) * r1, v1 = ev + Math.sin(angle) * r1 * .90;
            var col = i % 5 === 0 ? '#b9efff' : en > .70 ? '#ffe3a3' : '#ffb949';
            ctx.shadowColor = col; ctx.shadowBlur = (6 + en * 5) * k;
            line(X(u0), Y(v0), X(u1), Y(v1), col, .55 + .40 * en, sz * .0031);
            ctx.shadowBlur = 0;
            dot(X(eu + Math.cos(angle) * (r1 + .004)), Y(ev + Math.sin(angle) * (r1 + .004) * .90), 1.2, col, .35 + .35 * en);
          }
          ctx.restore();
        }
        // Basens ringar stannar inne i silhuetten.
        for (j = 0; j < 2; j++) {
          var ph = (beatPhase + j * .5) % 1;
          ctx.strokeStyle = j ? '#70dffb' : '#ffbd59'; ctx.lineWidth = 1.6; ctx.globalAlpha = (1 - ph) * .38 * (rb ? .4 + .6 * beat : 1);
          ctx.beginPath(); ctx.arc(X(.5), Y(.70), sz * (.025 + ph * .25), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        }
        // En kort blinkning en gång per fras, utan blixtar.
        var winkTime = t % 8, wink = winkTime > 6.8 && winkTime < 7.25 ? Math.sin((winkTime - 6.8) / .45 * Math.PI) : 0;
        if (wink > 0) {
          ctx.save(); ctx.globalAlpha = .94 * wink; ctx.fillStyle = '#061521'; ctx.beginPath();
          if (ctx.ellipse) ctx.ellipse(X(.635), Y(.405), sz * .082, sz * .068, 0, 0, Math.PI * 2); else ctx.arc(X(.635), Y(.405), sz * .075, 0, Math.PI * 2);
          ctx.fill(); ctx.globalAlpha = wink; ctx.strokeStyle = '#ffca6c'; ctx.shadowColor = '#ffbf59'; ctx.shadowBlur = 14 * k; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(X(.575), Y(.407)); ctx.quadraticCurveTo(X(.635), Y(.445), X(.695), Y(.407)); ctx.stroke(); ctx.restore();
        }
      } else if (talking) {
        light(.365, .405, .16, '#ffb645', .12 + .55 * rhythm); light(.635, .405, .16, '#ffb645', .12 + .55 * rhythm);
        light(.50, .695, .18, '#ffbb59', .18 + .65 * rhythm);
        // Rösten går genom ugglans eget nät i kinderna.
        for (row = 0; row < 3; row++) for (i = 0; i < 18; i++) {
          var su = .22 + i * .032, sv = .54 + row * .055 + Math.sin(i * .65 + t * 7 + row) * .014 * rhythm;
          dot(X(su), Y(sv), 1.3 + 2 * rhythm, '#ffca73', (.15 + .7 * rhythm) * (1 - Math.abs(i - 8.5) / 12));
        }
      } else if (listening) {
        var lp = (1 + Math.sin(t * 2.7)) / 2;
        light(.365, .405, .16, '#73e8ff', .10 + .16 * lp); light(.635, .405, .16, '#73e8ff', .10 + .16 * lp); light(.5, .53, .27, '#70dffb', .08 + .1 * lp);
      } else if (thinking) {
        var scan = (t * .21) % 1, g = ctx.createLinearGradient(0, Y(scan - .06), 0, Y(scan + .06));
        g.addColorStop(0, 'rgba(112,223,251,0)'); g.addColorStop(.5, 'rgba(112,223,251,.24)'); g.addColorStop(1, 'rgba(112,223,251,0)');
        ctx.fillStyle = g; ctx.fillRect(dx, Y(scan - .06), sz, sz * .12);
        light(.5 + .18 * Math.cos(t * 2), .42 + .18 * Math.sin(t * 2), .18, '#70dffb', .22);
      } else if (err) {
        var ep = .16 + .18 * (1 + Math.sin(t * 2.4)) / 2;
        light(.365, .405, .19, '#ff684f', ep + .20); light(.635, .405, .19, '#ff684f', ep + .20); light(.5, .70, .30, '#ff684f', ep);
        for (i = 0; i < 12; i++) dot(X(.24 + i * .047), Y(.57 + .08 * Math.sin(i * .8)), 2.6, '#ff806c', .35 + .4 * (1 + Math.sin(t * 2.4 + i * .3)) / 2);
      } else if (done) {
        light(.5, .65, .38, '#87e6bf', .22 + .12 * (1 + Math.sin(t * 1.8)) / 2); light(.365, .405, .13, '#87e6bf', .16); light(.635, .405, .13, '#87e6bf', .16);
      } else light(.5, .57, .38, '#70dffb', .035 + .035 * (1 + breath) / 2);
      ctx.restore();
      ctx.restore();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    // MARK: - Bildloopen

    function tick(now) {
      loop = 0;
      if (dead) return;
      if (!running()) return;
      var c = calm(), gap = c ? 250 : 1000 / fps - 2;
      if (now - lastDraw >= gap) {
        var dt = last ? Math.min((now - last) / 1000, .05) : 0;
        last = now; lastDraw = now;
        if (!c) t += dt;
        // Talet: snabbt upp, lugnare ner (som kärnan). Musikens band: samma utjämning som Spotify-rutan.
        voiceS += (voiceT - voiceS) * (voiceT > voiceS ? .6 : .25);
        if (bands) for (var i = 0; i < 24; i++) { var b = clamp(+bands[i] || 0), s = sm[i] || 0; sm[i] = s + (b - s) * (b > s ? .55 : .2); }
        draw();
      }
      // Lugnt läge (Superlätt) ritar fyra bilder i sekunden: vänta med en timer, annars håller webbläsaren igång hela skärmen
      // 60 gånger i sekunden för ingenting (Paddan 2026-12-30: uppmätt i Chrome: 37 % av huvudtråden i vila, efter ändringen under 5 %).
      if (c) { loop = -1; paus = setTimeout(function () { paus = 0; loop = raf(tick); }, 235); } else loop = raf(tick);
    }
    function stanna() { if (paus) { clearTimeout(paus); paus = 0; } else if (loop) unraf(loop); loop = 0; }
    function running() { return shown && !document.hidden; }
    function wake() { if (!loop && running() && !dead) { last = 0; loop = raf(tick); } }
    function onVis() { if (document.hidden) stanna(); else wake(); }
    document.addEventListener('visibilitychange', onVis);
    if (mq && mq.addListener) mq.addListener(wake);

    function label() {
      var d = DEF[mode];
      nameEl.textContent = d[0];
      detailEl.textContent = text || d[1];
      canvas.setAttribute('aria-label', 'O.R.T.I., ugglan Observatören: ' + d[0] + (text || d[1] ? '. ' + (text || d[1]) : ''));
      root.setAttribute('data-state', mode);
    }

    var api = {
      set: function (s, detailText) {
        var m = KEY[s] || (DEF[s] ? s : 'idle');
        var txt = detailText || '';
        if (m === mode && txt === text) return;
        mode = m; text = txt;
        if (m !== 'speak') { voiceT = 0; voiceS = 0; voiceAt = 0; }   // talreaktionen stannar när talet slutar
        if (m !== 'music') bands = null;
        label();
        if (calm() || !loop) draw();
      },
      voice: function (lv) { voiceT = clamp(+lv || 0); voiceAt = Date.now(); },
      music: function (o) { if (o && o.bands && o.bands.length) { bands = o.bands; bandsAt = Date.now(); } else bands = null; },
      show: function (on) {
        on = !!on;
        if (on === shown) return;
        shown = on;
        setClass(root, 'off', !on);
        root.setAttribute('aria-hidden', on ? 'false' : 'true');
        if (on) { size(); wake(); } else stanna();
      },
      resize: function () { size(); draw(); },
      state: function () { return mode; },
      /** Talet/musiken: riktig nivå eller dekorativt reservläge just nu. För tester och statustexten. */
      source: function () {
        return mode === 'speak' ? (realVoice() >= 0 ? 'tal' : 'dekorativ') : mode === 'music' ? (realBands() ? 'musik' : 'dekorativ') : '';
      },
      running: function () { return !!loop; },
      el: root,
      destroy: function () {
        dead = true;
        stanna();
        document.removeEventListener('visibilitychange', onVis);
        if (mq && mq.removeListener) mq.removeListener(wake);
        img.onload = null;
        if (root.parentNode) root.parentNode.removeChild(root);
      }
    };
    setClass(root, 'off', !shown);
    label();
    size();
    wake();
    return api;
  }

  return {mount: mount, states: ['redo', 'lyssnar', 'tanker', 'pratar', 'musik', 'fel', 'klart'], base: BASE};
})();
