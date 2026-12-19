/*
 * O.R.T.I.-introt (2026-12-03): Yuris video intro/orti-intro.mp4 (supernovan → ORTI, 4,40 s, 3840 × 2160, 30 fps,
 * utan ljud) en gång när appen startar, som ett eget lager ovanpå allt. Samma fil i tv/, kontor/ och phone/.
 *
 * - Lagret vet ingenting om startsidan: inga ID:n, klasser eller data därifrån. Startsidan laddas och startar som
 *   vanligt bakom lagret, och det som syns efteråt är den riktiga, aktuella startsidan.
 * - Videon spelas oförändrad: hela 16:9-bilden proportionellt (object-fit: contain), resten #02060D. Ingen text,
 *   logga, laddningsindikator eller spelarkontroll ovanpå.
 * - Slutet styrs av videons `ended`. Sista bilden står kvar medan lagret tonas bort (200 ms) och tas sedan bort helt,
 *   med lyssnare, uppspelning och video.
 * - Hoppas över: reducerad rörelse, sidan dold vid start, sidan inbäddad i en egen ram, ingen mp4-uppspelning. Avbryts (appen tar över direkt):
 *   blockerad autoplay, fel i videon, sidan döljs, en knapp/ett tryck (den knappen går inte vidare till appen),
 *   eller vakten nedan när videon inte startar, står still eller aldrig blir klar.
 * - En gång per sidladdning (ny appstart). Omritningar, intern navigering och återkomst till fliken kör inte skriptet
 *   igen.
 *
 * Laddas som första skript i <body> (index.html / app.html). ES5, inga beroenden.
 *
 * Val (2026-12-05, Hemskärm → Intro och Visa introt, eller O.R.T.I. Connect), som My TV på webben:
 * - Intro: originalet (videon ovan, standard) eller något av mockupens tre (orti-screensavers-intros.html, webb/vila.js):
 *   Kärnan vaknar (2,6 s), Glas och ljus (1,8 s), Full fart (2 s). Samma nyckelbilder och tider som mockupen (Web
 *   Animations), lådan 1000 × 562,5 skalad till skärmen, i valt temas färger (fmtv.temaPal, sparad av tema.js), sedan
 *   350 ms in till den riktiga startsidan. Kan TV:n inte spela dem (ingen Web Animations): videon i stället.
 * - Visa introt: vid varje start (standard), bara första gången, eller aldrig.
 * - OrtiIntro.visa(val): förhandsvisning (Hemskärm → Visa introt nu).
 */
(function () {
  'use strict';

  var w = window, d = document;
  if (w.OrtiIntro) return;   // bara en gång per sidladdning

  var SRC = 'intro/orti-intro.mp4';   // relativt sidan (laddarnas <base> pekar på mappen)
  var BG = '#02060D';
  var FADE = 200;          // ms, borttoningen efter sista bilden
  var START_MAX = 6000;    // vakt: videon har inte börjat spela
  var STALL_MAX = 3000;    // vakt: videon står still mitt i
  var HARD_MAX = 20000;    // vakt: lagret ligger aldrig kvar längre än så

  var api = w.OrtiIntro = { state: 'off', reason: '', skip: function () {} };

  // Mockupens tre intron (cssIntro längst ner)
  var INTRO = {
    karnan: {cls: 'intro-reactor', dur: 2600, html: '<div class="oi-reactor-mark"><span></span></div><div class="oi-wordmark">O.R.T.I.</div><div class="oi-subtitle">PERSONAL INTELLIGENCE</div>'},
    glas: {cls: 'intro-glass', dur: 1800, html: '<div class="oi-glass-mark"><span>O</span></div><div class="oi-wordmark">O.R.T.I.</div><div class="oi-subtitle">DIN VÄRLD, SAMLAD.</div><div class="oi-light-sweep"></div>'},
    fart: {cls: 'intro-speed', dur: 2000, html: '<div class="oi-speed-lines"><span></span><span></span><span></span></div><div class="oi-wordmark">O.R.T.I.</div><div class="oi-subtitle">READY FOR YOUR DAY.</div>'}
  };
  var cssRun = null;

  // Valen (data.js Prefs.intro/introNar läser samma nycklar senare)
  var prefs = {};
  try { prefs = JSON.parse(localStorage.getItem('fmtv.prefs') || '{}') || {}; } catch (e) {}
  var VAL = /^(karnan|glas|fart)$/.test(prefs.intro) ? prefs.intro : 'video';
  var NAR = /^(forsta|aldrig)$/.test(prefs.introNar) ? prefs.introNar : 'varje';
  var NU = false;   // "Visa introt nu" med videon: sidan laddas om med den här flaggan
  try { NU = sessionStorage.getItem('fmtv.introNu') === '1'; sessionStorage.removeItem('fmtv.introNu'); } catch (e) {}
  api.visa = function (val) {
    if (val === 'video' || !INTRO[val]) { try { sessionStorage.setItem('fmtv.introNu', '1'); } catch (e) {} try { location.reload(); } catch (e) {} return true; }
    return cssIntro(val);
  };

  function reducedMotion() {
    try { return !!(w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }

  function skipped(reason) { api.state = 'skipped'; api.reason = reason; }

  if (!d.body) { skipped('no-body'); return; }
  if (reducedMotion()) { skipped('reduced-motion'); return; }
  if (d.hidden) { skipped('hidden'); return; }
  // Inbäddad i en annan egen sida (t.ex. flikarna och Connect i My TV på webben): ramen runt äger appstarten, annars
  // skulle introt komma tillbaka vid varje flikbyte. TV:arnas och iPhonens laddare kör sidan överst, inte i en ram.
  try { if (w.frameElement) { skipped('framed'); return; } } catch (e) {}
  // Paddan laddar om sig själv när en ny version finns (android/padda.js): då inget intro.
  var HOPPA = false;
  try { HOPPA = sessionStorage.getItem('fmtv.introHoppa') === '1'; sessionStorage.removeItem('fmtv.introHoppa'); } catch (e) {}
  if (HOPPA && !NU) { skipped('update'); return; }
  if (!NU && NAR === 'aldrig') { skipped('off'); return; }
  if (!NU && NAR === 'forsta') {
    var sett = false;
    try { sett = localStorage.getItem('fmtv.introSett') === '1'; localStorage.setItem('fmtv.introSett', '1'); } catch (e) {}
    if (sett) { skipped('seen'); return; }
  }
  if (VAL !== 'video' && cssIntro(VAL)) return;

  var v = d.createElement('video');
  if (!v.canPlayType || !v.canPlayType('video/mp4')) { skipped('no-mp4'); return; }

  // MARK: - Lagret

  var css = d.createElement('style');
  css.id = 'orti-intro-style';
  css.textContent =
    '#orti-intro{position:fixed;left:0;top:0;right:0;bottom:0;width:auto;height:auto;margin:0;padding:0;border:0;' +
    'box-sizing:border-box;z-index:2147483647;background:' + BG + ';opacity:1;overflow:hidden;cursor:none;' +
    '-webkit-transition:opacity ' + FADE + 'ms linear;transition:opacity ' + FADE + 'ms linear;' +
    '-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;' +
    'transform:none;filter:none;animation:none;display:block;visibility:visible;pointer-events:auto}' +   // ärver inget från body
    // säker visningsyta (iPhone): videon hålls inom den, kanterna fylls med bakgrunden
    '#orti-intro{padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)}' +
    '#orti-intro.orti-intro-out{opacity:0}' +
    '#orti-intro video{display:block;position:static;width:100%;height:100%;margin:0;padding:0;border:0;outline:0;' +
    'background:' + BG + ';-o-object-fit:contain;object-fit:contain;object-position:50% 50%;' +
    'transform:none;filter:none;opacity:0;pointer-events:none}' +
    '#orti-intro.orti-intro-spelar video{opacity:1}' +
    '#orti-intro video::-webkit-media-controls{display:none !important}' +
    '#orti-intro video::-webkit-media-controls-start-playback-button{display:none !important;-webkit-appearance:none}' +
    '#orti-intro video::-webkit-media-controls-overlay-play-button{display:none !important}';

  var box = d.createElement('div');
  box.id = 'orti-intro';
  box.setAttribute('aria-hidden', 'true');

  v.muted = true;
  v.defaultMuted = true;
  v.setAttribute('muted', '');
  v.setAttribute('playsinline', '');
  v.setAttribute('webkit-playsinline', '');
  v.setAttribute('autoplay', '');
  v.setAttribute('preload', 'auto');
  v.setAttribute('disablepictureinpicture', '');
  v.setAttribute('disableremoteplayback', '');
  v.setAttribute('x-webkit-airplay', 'deny');
  v.setAttribute('aria-hidden', 'true');
  v.setAttribute('tabindex', '-1');
  // Android WebView (Paddan) ritar en grå play-ikon som affisch innan första bilden (Yuri 2026-12-19: "play ikonen
  // först sen intron"): en tom genomskinlig affisch, och videon syns först när den spelar.
  v.setAttribute('poster', 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
  v.autoplay = true;
  v.controls = false;
  v.loop = false;
  v.preload = 'auto';
  v.playbackRate = 1;
  v.defaultPlaybackRate = 1;

  box.appendChild(v);
  (d.head || d.documentElement).appendChild(css);
  d.body.appendChild(box);

  // MARK: - Uppspelning och avslut

  var t0 = Date.now(), started = false, done = false, lastTime = -1, lastMove = t0, watch = 0, swallowUp = false;
  var listening = [];

  function on(target, type, fn, capture) {
    target.addEventListener(type, fn, !!capture);
    listening.push([target, type, fn, !!capture]);
  }
  function offAll() {
    for (var i = 0; i < listening.length; i++) {
      try { listening[i][0].removeEventListener(listening[i][1], listening[i][2], listening[i][3]); } catch (e) {}
    }
    listening = [];
  }

  function removeLayer() {
    if (box.parentNode) box.parentNode.removeChild(box);
    if (css.parentNode) css.parentNode.removeChild(css);
    // Lagret är borta ur bilden; först nu släpps videon (ingen återställning till första bilden syns)
    try { v.pause(); } catch (e) {}
    try { v.removeAttribute('src'); v.load(); } catch (e) {}
    api.state = 'done';
  }

  function finish(reason) {
    if (done) return;
    done = true;
    api.reason = reason;
    api.state = 'closing';
    if (watch) { clearInterval(watch); watch = 0; }
    offAll();
    if (swallowUp) holdKeyUp();
    if (reason === 'hidden' || reason === 'pagehide') { removeLayer(); return; }
    box.className += ' orti-intro-out';   // sista bilden står kvar under toningen
    setTimeout(removeLayer, FADE + 40);
  }
  api.skip = function () { finish('skip'); };

  // Knappen som avbröt introt ska inte heller släppas vidare till appen när den släpps upp.
  function holdKeyUp() {
    function up(e) { cleanup(); stop(e); }
    function cleanup() { swallowUp = false; w.removeEventListener('keyup', up, true); clearTimeout(t); }
    var t = setTimeout(cleanup, 1500);
    w.addEventListener('keyup', up, true);
  }

  function stop(e) {
    try { e.preventDefault(); } catch (x) {}
    try { if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else e.stopPropagation(); } catch (x) {}
  }

  on(v, 'playing', function () {
    if (!started) { started = true; api.state = 'playing'; box.className += ' orti-intro-spelar'; }
    lastMove = Date.now();
  });
  on(v, 'timeupdate', function () {
    if (v.currentTime !== lastTime) { lastTime = v.currentTime; lastMove = Date.now(); }
  });
  on(v, 'ended', function () { finish('ended'); });
  on(v, 'error', function () { finish('error'); });

  // Fjärrkontroll, tangentbord, pekskärm och mus: avbryter introt, går inte igenom till appen.
  on(w, 'keydown', function (e) { stop(e); swallowUp = true; finish('skip'); }, true);
  on(w, 'keypress', function (e) { stop(e); }, true);
  on(box, 'touchstart', function (e) { stop(e); finish('skip'); });
  on(box, 'mousedown', function (e) { stop(e); finish('skip'); });
  on(box, 'click', function (e) { stop(e); });
  on(box, 'contextmenu', function (e) { stop(e); });

  // Appen läggs i bakgrunden mitt i introt: lagret bort direkt, så att återkomsten visar appen.
  on(d, 'visibilitychange', function () { if (d.hidden) finish('hidden'); });
  on(w, 'pagehide', function () { finish('pagehide'); });

  // Vakten avgör aldrig ett normalt slut (det gör `ended`); den släpper bara fram appen om videon fastnar.
  watch = setInterval(function () {
    var now = Date.now();
    if (now - t0 > HARD_MAX) finish('timeout');
    else if (!started && now - t0 > START_MAX) finish('slow');
    else if (started && !v.ended && now - lastMove > STALL_MAX) finish('stall');
  }, 250);

  v.src = SRC;
  api.state = 'loading';
  try {
    var p = v.play();
    if (p && typeof p.then === 'function') {
      p.then(null, function (err) {
        if (done) return;
        finish(err && err.name === 'NotAllowedError' ? 'blocked' : 'error');
      });
    }
  } catch (e) { finish('error'); }

  // MARK: - Mockupens tre intron (Kärnan vaknar, Glas och ljus, Full fart)


  function hx(h) {
    h = String(h || '#000').replace('#', '');
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }
  /** color-mix(in srgb, a p, b) – b 'transparent' ger a med genomskinligheten p. */
  function cm(a, p, b) {
    var x = hx(a);
    if (b === 'transparent') return 'rgba(' + x[0] + ',' + x[1] + ',' + x[2] + ',' + p + ')';
    var y = hx(b);
    return 'rgb(' + Math.round(x[0] * p + y[0] * (1 - p)) + ',' + Math.round(x[1] * p + y[1] * (1 - p)) + ',' + Math.round(x[2] * p + y[2] * (1 - p)) + ')';
  }

  function cssIntro(val) {
    var def = INTRO[val];
    if (!def || !d.body || typeof d.body.animate !== 'function') return false;
    if (cssRun) cssRun.end(true);
    var P = null;
    try { P = JSON.parse(localStorage.getItem('fmtv.temaPal') || 'null'); } catch (e) {}
    P = P || {bg: '#02060D', panel: '#0C2033', text: '#C4E4F2', muted: '#8FB0C0', line: '#2A4A5E', accent: '#D9A441'};
    var A = P.accent, B = P.bg;
    var st = d.createElement('style');
    st.textContent =
      '#orti-intro2{position:fixed;left:0;top:0;width:100%;height:100%;z-index:2147483647;overflow:hidden;cursor:none;background:' + B + ';color:' + P.text + ';' +
      'font-family:Inter,"SamsungOne",-apple-system,"Helvetica Neue",Arial,sans-serif;margin:0;padding:0;opacity:1;transform:none;filter:none;animation:none}' +
      '#orti-intro2.oi-glas{background:' + B + ';background:radial-gradient(ellipse at 30% 20%,' + cm(A, 0.18, B) + ',' + B + ' 75%)}' +
      '#orti-intro2 *{box-sizing:border-box}' +
      '#orti-intro2 .oi-screen{position:absolute;left:50%;top:50%;width:1000px;height:562.5px;margin:-281.25px 0 0 -500px}' +
      '#orti-intro2 .oi-layer{position:absolute;left:0;top:0;width:100%;height:100%;display:-webkit-box;display:-webkit-flex;display:flex;-webkit-flex-direction:column;flex-direction:column;' +
      '-webkit-align-items:center;align-items:center;-webkit-justify-content:center;justify-content:center;overflow:hidden}' +
      '#orti-intro2 .oi-layer>*{margin:7.5px 0}' +
      '#orti-intro2 .oi-wordmark{font-size:56px;font-weight:500;letter-spacing:12px;padding-left:12px;position:relative;z-index:2;line-height:1.2}' +
      '#orti-intro2 .oi-subtitle{font-size:8px;letter-spacing:3px;color:' + P.muted + ';position:relative;z-index:2}' +
      '#orti-intro2 .oi-reactor-mark{width:85px;height:85px;border:1px solid ' + A + ';border-radius:50%;position:relative;margin-bottom:9.5px}' +
      '#orti-intro2 .oi-reactor-mark:before{content:"";position:absolute;left:7px;top:7px;right:7px;bottom:7px;border:5px double ' + cm(A, 0.55, 'transparent') + ';border-radius:50%}' +
      '#orti-intro2 .oi-reactor-mark>span{position:absolute;left:50%;top:50%;width:36px;height:36px;margin:-18px 0 0 -18px;border-radius:50%;' +
      'background:radial-gradient(#fff,' + A + ' 20%,' + B + ' 75%);box-shadow:0 0 25px ' + cm(A, 0.3, 'transparent') + '}' +
      '#orti-intro2 .oi-glass-mark{width:85px;height:85px;border-radius:25px;border:1px solid ' + cm(A, 0.5, P.line) + ';' +
      'background:linear-gradient(135deg,' + cm(A, 0.2, P.panel) + ',' + P.panel + ');box-shadow:inset 0 1px 0 rgba(255,255,255,.27),0 12px 30px rgba(0,0,0,.15);position:relative}' +
      '#orti-intro2 .oi-glass-mark>span{position:absolute;left:0;right:0;top:50%;margin-top:-24px;line-height:48px;text-align:center;font-size:40px;color:' + A + ';font-weight:300}' +
      '#orti-intro2 .oi-light-sweep{position:absolute;top:-30%;bottom:-30%;left:0;width:45%;margin:0;background:linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,.086),rgba(255,255,255,0));' +
      'transform:translateX(-200%) rotate(25deg);pointer-events:none}' +
      '#orti-intro2 .oi-speed-lines{position:absolute;left:0;top:0;width:100%;height:100%;margin:0;display:-webkit-box;display:-webkit-flex;display:flex;-webkit-flex-direction:column;flex-direction:column;' +
      '-webkit-justify-content:center;justify-content:center;transform:rotate(-12deg);opacity:.6}' +
      '#orti-intro2 .oi-speed-lines>span{display:block;height:2px;width:55%;margin:8.5px 0 8.5px 20%;background:linear-gradient(90deg,' + cm(A, 0, 'transparent') + ',' + A + ')}' +
      '#orti-intro2 .oi-speed-lines>span:nth-child(2){width:70%;margin-left:5%;height:4px;opacity:.6}' +
      '#orti-intro2 .oi-speed-lines>span:nth-child(3){width:40%;margin-left:35%;opacity:.4}' +
      '#orti-intro2.oi-fart .oi-wordmark{font-weight:700;font-style:italic;letter-spacing:7px}';
    var root = d.createElement('div');
    root.id = 'orti-intro2';
    root.className = 'oi-' + val;
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML = '<div class="oi-screen"><div class="oi-layer">' + def.html + '</div></div>';
    (d.head || d.documentElement).appendChild(st);
    d.body.appendChild(root);
    var screen = root.firstChild, layer = screen.firstChild;
    function fit() {
      var k = Math.min((w.innerWidth || 1920) / 1000, (w.innerHeight || 1080) / 562.5);
      screen.style.webkitTransform = screen.style.transform = 'scale(' + k + ')';
    }
    fit();

    var run = cssRun = {anims: [], done: false}, duration = def.dur, easing = 'cubic-bezier(.22,1,.36,1)';
    function anim(e, frames, o) { if (!e) return; try { var a = e.animate(frames, o); if (a) run.anims.push(a); } catch (x) {} }
    function q(sel) { return layer.querySelector(sel); }
    // Mockupens play(), oförändrad (webb/vila.js)
    anim(q('.oi-reactor-mark') || q('.oi-glass-mark'), [{opacity: 0, transform: 'scale(.55) rotate(-35deg)'}, {opacity: 1, transform: 'scale(1.025) rotate(0deg)', offset: 0.6}, {opacity: 1, transform: 'scale(1) rotate(0deg)'}], {duration: duration * 0.65, easing: easing, fill: 'both'});
    anim(q('.oi-wordmark'), [{opacity: 0, transform: 'translateY(14px)', letterSpacing: '20px'}, {opacity: 1, transform: 'translateY(0)', letterSpacing: val === 'fart' ? '7px' : '12px'}], {duration: 650, delay: duration * 0.23, easing: easing, fill: 'both'});
    anim(q('.oi-subtitle'), [{opacity: 0, transform: 'translateY(7px)'}, {opacity: 1, transform: 'translateY(0)'}], {duration: 500, delay: duration * 0.45, easing: easing, fill: 'both'});
    anim(q('.oi-light-sweep'), [{transform: 'translateX(-200%) rotate(25deg)'}, {transform: 'translateX(350%) rotate(25deg)'}], {duration: 1400, easing: 'ease-in-out', fill: 'both'});
    var lines = layer.querySelectorAll('.oi-speed-lines>span');
    for (var i = 0; i < lines.length; i++) {
      anim(lines[i], [{transform: 'translateX(-160%) scaleX(.3)', opacity: 0}, {transform: 'translateX(0) scaleX(1)', opacity: 0.7, offset: 0.55}, {transform: 'translateX(170%) scaleX(1.2)', opacity: 0}], {duration: 950, delay: i * 100, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'both'});
    }
    anim(layer, [{opacity: 1, transform: 'scale(1)', offset: 0}, {opacity: 1, transform: 'scale(1)', offset: 0.76}, {opacity: 0, transform: 'scale(1.045)', offset: 1}], {duration: duration, easing: 'ease', fill: 'both'});
    if (!run.anims.length) { root.parentNode.removeChild(root); st.parentNode.removeChild(st); cssRun = null; return false; }
    api.state = 'playing'; api.reason = '';

    function halt(e) {
      try { e.preventDefault(); } catch (x) {}
      try { if (e.stopImmediatePropagation) e.stopImmediatePropagation(); else e.stopPropagation(); } catch (x) {}
    }
    function key(e) { halt(e); swallow(); run.end(true); }
    function swallow() {   // knappen som hoppade över går inte vidare till appen när den släpps
      function up(e) { halt(e); clean(); }
      function clean() { w.removeEventListener('keyup', up, true); }
      w.addEventListener('keyup', up, true);
      setTimeout(clean, 1500);
    }
    function press(e) { halt(e); run.end(true); }
    function hidden() { if (d.hidden) run.end(true, true); }
    w.addEventListener('keydown', key, true);
    root.addEventListener('mousedown', press);
    root.addEventListener('touchstart', press);
    d.addEventListener('visibilitychange', hidden);
    w.addEventListener('resize', fit);
    // Vakt: aldrig längre än tiden + 3 s
    var guard = setTimeout(function () { run.end(false); }, duration + 3000);
    var left = run.anims.length;
    for (var j = 0; j < run.anims.length; j++) {
      run.anims[j].onfinish = function () { if (--left <= 0) run.end(false); };
    }
    run.end = function (skipped, now) {
      if (run.done) return;
      run.done = true;
      clearTimeout(guard);
      w.removeEventListener('keydown', key, true);
      d.removeEventListener('visibilitychange', hidden);
      w.removeEventListener('resize', fit);
      for (var k = 0; k < run.anims.length; k++) { try { run.anims[k].cancel(); } catch (x) {} }
      if (root.parentNode) root.parentNode.removeChild(root);
      if (st.parentNode) st.parentNode.removeChild(st);
      if (cssRun === run) cssRun = null;
      api.state = skipped ? 'skipped' : 'done';
      api.reason = skipped ? 'skip' : 'ended';
      // Mockupens övergång in i appen (350 ms från .6 och 8 px), på den riktiga startsidan
      var app = d.getElementById('stage');
      if (!skipped && !now && app && app.animate) {
        try { app.animate([{opacity: 0.6, transform: 'translateY(8px) scale(.99)'}, {opacity: 1, transform: 'translateY(0) scale(1)'}], {duration: 350, easing: easing}); } catch (x) {}
      }
    };
    api.skip = function () { run.end(true); };
    return true;
  }
})();
