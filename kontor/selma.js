/*
 * Jobbets TV (kontor/, Kontrollrum v5): kopia av webb/selma-assistent.js. Hemskärm → Utseende → Assistenten → SELMA
 * (kontor/uggla.js) ställer henne mitt i HUD-ringen i stället för atomen, med samma lägen som ugglan. ES5.
 *
 * SELMA som assistent: Midgårdsormen-emblemet mitt i HUD-ringen, levande som ugglan (shared/uggla.js) och med samma
 * gränssnitt.
 *
 *   var s = OrtiSelma.mount(el, {calm: function () { return reduce; }});
 *   s.set('redo'|'lyssnar'|'tanker'|'pratar'|'musik'|'fel'|'klart', 'text');
 *   s.voice(0–1)   talets energi just nu   s.music({bands: [24 × 0–1]}) eller null   s.show(bool)   s.destroy()
 *
 * Bilden är Yuris emblem utan runorna (webb/selma/selma-mitt.webp: 520 × 520, svarta bakgrunden gjord genomskinlig).
 * Allt ljus som rör sig ritas ovanpå: en ljusvåg som löper genom ormen (bara där ormen och ringen finns, source-atop),
 * kärnan som andas, planeterna i sin bana, en gnista längs ytterringen och ett eget uttryck per läge.
 * Minskad rörelse: tiden står still, en stilla bild per läge.
 */
var OrtiSelma = (function () {
  'use strict';

  var W = 520, CX = 260, CY = 264;
  var KEY = {redo: 'idle', lyssnar: 'listen', tanker: 'think', pratar: 'speak', musik: 'music', fel: 'error', klart: 'success'};
  var DEF = {
    idle: ['Redo', 'Här när du behöver mig.'],
    listen: ['Jag lyssnar', 'Mikrofonen är på.'],
    think: ['Jag tänker', 'Svaret tas fram.'],
    speak: ['Jag pratar', 'Svaret läses upp.'],
    music: ['Musik spelas', ''],
    error: ['Något gick inte att nå', ''],
    success: ['Klart', 'Uppgiften är slutförd.']
  };
  var EM = '63, 196, 138', GOLD = '226, 184, 102', RED = '255, 110, 96';

  var BASE = (function () {
    var s = document.getElementsByTagName('script');
    for (var i = s.length - 1; i >= 0; i--) {
      var src = s[i].getAttribute('src') || '';
      if (/(^|\/)selma\.js(\?|$)/.test(src)) return src.replace(/selma\.js(\?.*)?$/, '') + 'selma/';
    }
    return 'selma/';
  })();

  var mq = null;
  try { mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) {}
  var raf = window.requestAnimationFrame ? function (f) { return window.requestAnimationFrame(f); } : function (f) { return setTimeout(function () { f(Date.now()); }, 40); };
  var unraf = window.cancelAnimationFrame ? function (id) { window.cancelAnimationFrame(id); } : clearTimeout;
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  function mount(root, opts) {
    opts = opts || {};
    root.className += ' selma-mitt';
    var canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.style.cssText = 'display:block;width:100%;height:100%';
    root.appendChild(canvas);
    var status = document.createElement('span');
    status.className = 'selma-status';
    status.setAttribute('aria-live', 'polite');
    status.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
    root.appendChild(status);

    var ctx = canvas.getContext('2d'), img = new Image(), ready = false;
    var mode = 'idle', text = '', shown = opts.shown !== false, dead = false;
    var t = 0, last = 0, lastDraw = 0, loop = 0, k = 0, modeAt = 0;
    var voiceT = 0, voiceS = 0, voiceAt = 0, bands = null, bandsAt = 0, sm = [];

    img.onload = function () { ready = true; draw(); };
    img.src = BASE + 'selma-mitt.webp';

    function calm() { return !!(mq && mq.matches) || !!(opts.calm && opts.calm()); }
    function size() {
      var w = root.offsetWidth || 260, dpr = window.devicePixelRatio || 1;
      var want = Math.min(opts.tv ? 0.8 : 2, Math.max(0.3, w * dpr / W));   // TV: lagom upplösning för stickan
      if (Math.abs(want - k) > 0.02) { k = want; canvas.width = canvas.height = Math.round(W * k); }
    }
    function realVoice() { return Date.now() - voiceAt < 400 ? voiceS : -1; }
    function realBands() { return bands && Date.now() - bandsAt < 600 ? sm : null; }

    function glow(x, y, r, col, a) {
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(' + col + ',' + a + ')');
      g.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    function dot(x, y, r, col, a) {
      ctx.globalAlpha = a; ctx.fillStyle = 'rgb(' + col + ')'; ctx.shadowColor = 'rgb(' + col + ')'; ctx.shadowBlur = r * 4 * k;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }
    function ring(r, a0, a1, w, col, a) {
      ctx.globalAlpha = a; ctx.strokeStyle = 'rgb(' + col + ')'; ctx.lineWidth = w; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(CX, CY, r, a0, a1); ctx.stroke(); ctx.globalAlpha = 1;
    }

    function draw() {
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!ready) return;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      var still = calm(), tt = still ? 1.2 : t, since = still ? 9 : t - modeAt;
      var think = mode === 'think', speak = mode === 'speak', listen = mode === 'listen', music = mode === 'music';
      var err = mode === 'error', done = mode === 'success';
      var v = speak ? (realVoice() >= 0 ? realVoice() : 0.35 + 0.3 * Math.sin(tt * 9) * Math.sin(tt * 3.3)) : 0;
      var breath = 0.5 + 0.5 * Math.sin(tt * 1.3);

      // 1. Emblemet, som andas lite
      ctx.globalAlpha = 0.9 + 0.1 * breath;
      ctx.drawImage(img, 0, 0, W, W);
      ctx.globalAlpha = 1;

      // 2. Ljusvågen genom ormen: bara där emblemet har färg (source-atop)
      ctx.globalCompositeOperation = 'source-atop';
      var sp = think ? 2.4 : listen ? 1.2 : 0.55, ang = -Math.PI / 2 + tt * sp;
      for (var i = 0; i < 2; i++) {
        var a = ang + i * Math.PI, x = CX + Math.cos(a) * 168, y = CY + Math.sin(a) * 158;
        glow(x, y, think ? 95 : 80, i ? GOLD : EM, think ? 0.55 : 0.42);
      }
      if (err) { ctx.fillStyle = 'rgba(' + RED + ',' + (0.22 + 0.12 * breath) + ')'; ctx.fillRect(0, 0, W, W); }
      if (done && since < 2.5) {   // en ljusring som sveper utåt en gång
        var rr = 40 + since / 2.5 * 220;
        ctx.globalAlpha = 1 - since / 2.5; ctx.strokeStyle = 'rgb(' + EM + ')'; ctx.lineWidth = 34;
        ctx.beginPath(); ctx.arc(CX, CY, rr, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      }

      // 3. Ljus ovanpå (lighter): kärnan, banorna, gnistan, lägets uttryck
      ctx.globalCompositeOperation = 'lighter';
      // Musik (Yuri 2026-12-15: "musikanimationen ska vara kärnan i mitten"): kärnan pulserar i takt, basen ger slaget
      var mb = 0, ml = 0;
      if (music) {
        var bb = realBands();
        if (bb) { for (i = 0; i < 24; i++) { ml += clamp(bb[i]); if (i < 6) mb += clamp(bb[i]); } ml /= 24; mb /= 6; }
        else { var sl = Math.pow(0.5 + 0.5 * Math.sin(tt * 4.4), 3); mb = 0.25 + 0.6 * sl; ml = 0.3 + 0.25 * Math.sin(tt * 1.7) + 0.2 * sl; }
      }
      var core = err ? RED : speak ? GOLD : '255, 214, 140';
      glow(CX, CY, 38 + 14 * breath + v * 46 + mb * 64 + (think ? 10 * Math.sin(tt * 6) : 0), core, 0.55 + v * 0.4 + mb * 0.4);
      if (music) {
        glow(CX, CY, 70 + ml * 90, EM, 0.18 + ml * 0.35);   // smaragdglöd runt kärnan, följer hela ljudet
        dot(CX, CY, 7 + mb * 9, '255, 236, 196', 0.85 + mb * 0.15);   // den vita kärnan i mitten slår med basen
        ring(30 + mb * 34, 0, Math.PI * 2, 2 + mb * 3, GOLD, 0.25 + mb * 0.6);
        ring(52 + ml * 48, 0, Math.PI * 2, 1.5, EM, 0.15 + ml * 0.45);
      }

      // Planeterna i sin lutande bana runt kärnan
      ctx.save(); ctx.translate(CX, CY + 6); ctx.rotate(0.21);
      for (i = 0; i < 3; i++) {
        var pa = tt * (think ? 1.6 : music ? 0.45 + ml * 0.9 : 0.45) + i * 2.09, px = Math.cos(pa) * 112, py = Math.sin(pa) * 44;
        dot(px, py, 3.4, GOLD, Math.sin(pa) > -0.2 ? 0.95 : 0.45);
      }
      ctx.restore();

      // Gnistan längs ytterringen
      var ga = -Math.PI / 2 - tt * 0.35;
      dot(CX + Math.cos(ga) * 222, CY + Math.sin(ga) * 222, 3, GOLD, 0.9);
      ring(222, ga, ga + 0.5, 2, GOLD, 0.35);

      if (listen) {   // vågor ut från kärnan
        for (i = 0; i < 3; i++) {
          var f = ((tt * 0.6 + i / 3) % 1), r = 40 + f * 170;
          ring(r, 0, Math.PI * 2, 2.5, EM, (1 - f) * 0.6);
        }
      }
      if (think) {    // guldbågar som roterar runt ringen
        for (i = 0; i < 3; i++) { var b = tt * 1.8 + i * 2.09; ring(236, b, b + 0.6, 3, GOLD, 0.7); }
      }
      if (speak) ring(60 + v * 40, 0, Math.PI * 2, 2, GOLD, 0.25 + v * 0.5);
      ctx.globalCompositeOperation = 'source-over';
    }

    function tick(now) {
      loop = 0;
      if (dead || !running()) return;
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (calm()) { if (now - lastDraw > 250) { lastDraw = now; draw(); } }
      else {
        t += dt;
        voiceS += (voiceT - voiceS) * (voiceT > voiceS ? 0.6 : 0.25);
        if (bands) for (var i = 0; i < 24; i++) { var b = clamp(+bands[i] || 0), s = sm[i] || 0; sm[i] = s + (b - s) * (b > s ? 0.55 : 0.2); }
        draw();
      }
      loop = raf(tick);
    }
    function running() { return shown && !document.hidden; }
    function wake() { if (!loop && running() && !dead) { last = 0; loop = raf(tick); } }
    function onVis() { if (document.hidden) { if (loop) { unraf(loop); loop = 0; } } else wake(); }
    document.addEventListener('visibilitychange', onVis);
    if (mq && mq.addListener) mq.addListener(wake);

    function label() {
      var d = DEF[mode];
      status.textContent = 'SELMA: ' + d[0] + (text || d[1] ? '. ' + (text || d[1]) : '');
      canvas.setAttribute('aria-label', status.textContent);
      root.setAttribute('data-state', mode);
    }

    var api = {
      set: function (s, detailText) {
        var m = KEY[s] || (DEF[s] ? s : 'idle'), txt = detailText || '';
        if (m === mode && txt === text) return;
        if (m !== mode) modeAt = t;
        mode = m; text = txt;
        if (m !== 'speak') { voiceT = 0; voiceS = 0; voiceAt = 0; }
        if (m !== 'music') bands = null;
        label();
        if (calm() || !loop) draw();
      },
      voice: function (lv) { voiceT = clamp(+lv || 0); voiceAt = Date.now(); },
      music: function (o) { if (o && o.bands && o.bands.length) { bands = o.bands; bandsAt = Date.now(); } else bands = null; },
      show: function (on) {
        shown = !!on;
        root.setAttribute('aria-hidden', shown ? 'false' : 'true');
        if (shown) { size(); wake(); } else if (loop) { unraf(loop); loop = 0; }
      },
      resize: function () { size(); draw(); },
      state: function () { return mode; },
      running: function () { return !!loop; },
      el: root,
      destroy: function () {
        dead = true;
        if (loop) unraf(loop);
        loop = 0;
        document.removeEventListener('visibilitychange', onVis);
        if (mq && mq.removeListener) mq.removeListener(wake);
        img.onload = null;
        if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
        if (status.parentNode) status.parentNode.removeChild(status);
      }
    };
    label();
    size();
    wake();
    return api;
  }

  return {mount: mount, states: ['redo', 'lyssnar', 'tanker', 'pratar', 'musik', 'fel', 'klart']};
})();
