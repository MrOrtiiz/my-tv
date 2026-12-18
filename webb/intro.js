/*
 * Webbens kopia (webb/index.html = TV-vyn, webb/mobil.html = mobilvyn): som phone/intro.js, men med videon från
 * ../phone/intro/ och OrtiIntro.again(), som spelar introt igen i skalet. Ramarna (tv/, kontor/, Connect) hoppar själva
 * över sitt intro, så skalet spelar det: när My TV öppnas och första gången O.R.T.I. Connect öppnas (Yuris önskan
 * 2026-12-03).
 *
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
 */
(function () {
  'use strict';

  var w = window, d = document;
  if (w.OrtiIntro) return;   // skriptet bara en gång per sidladdning; en gång till via OrtiIntro.again()

  /** Webben: introt spelas igen i skalet (O.R.T.I. Connect öppnas, mobil.js/app.js). true när det visas (också om det
   *  redan visades), false när det hoppades över (reducerad rörelse, dold sida). */
  function again() {
    var s = w.OrtiIntro && w.OrtiIntro.state;
    if (s === 'loading' || s === 'playing' || s === 'closing') return true;
    run();
    return w.OrtiIntro.state !== 'skipped';
  }

  /**
   * O.R.T.I.-introt hemma, S.E.L.M.A-introt på jobbet (Yuri 2026-12-18: "ORTI ska ha ORTI agenten och intro och SELMA
   * ska ha SELMA agenten och intro överallt"). Vid start avgör vyn appen öppnas i (#jobb i mobilvyn, #jobbet eller
   * senaste fliken i TV-vyn); när Connect öppnas senare avgör agenten som gäller där (data/orti-agenter.js).
   */
  var startat = false;
  function selmaHar() {
    if (startat && w.OrtiAgenter) return w.OrtiAgenter.valt() === 'selma';
    var h = String(location.hash || '');
    if (/^#jobb/.test(h)) return true;
    if (h.length > 1) return false;
    if (/index\.html$|\/webb\/$/.test(location.pathname)) {
      try { return (JSON.parse(localStorage.getItem('webb.skal') || '{}') || {}).flik === 'jobbet'; } catch (e) {}
    }
    return false;
  }

  function run() {

  var SRC = selmaHar() ? 'selma/selma-intro.mp4' : '../phone/intro/orti-intro.mp4';   // O.R.T.I.: samma video som mobilappen
  var BG = '#02060D';
  var FADE = 200;          // ms, borttoningen efter sista bilden
  var START_MAX = 6000;    // vakt: videon har inte börjat spela
  var STALL_MAX = 3000;    // vakt: videon står still mitt i
  var HARD_MAX = 20000;    // vakt: lagret ligger aldrig kvar längre än så

  var api = w.OrtiIntro = { state: 'off', reason: '', skip: function () {}, again: again };

  function reducedMotion() {
    // Mer → Utseende → Rörelse → Full: Yuris eget val att visa introt ändå (webb.utseende)
    try { if ((JSON.parse(localStorage.getItem('webb.utseende') || 'null') || {}).rorelse === 'full') return false; } catch (e) {}
    try { return !!(w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }

  function skipped(reason) { api.state = 'skipped'; api.reason = reason; }

  if (!d.body) { skipped('no-body'); return; }
  if (reducedMotion()) { skipped('reduced-motion'); return; }
  if (d.hidden) { skipped('hidden'); return; }
  // Inbäddad i en annan egen sida (t.ex. flikarna och Connect i My TV på webben): ramen runt äger appstarten, annars
  // skulle introt komma tillbaka vid varje flikbyte. TV:arnas och iPhonens laddare kör sidan överst, inte i en ram.
  try { if (w.frameElement) { skipped('framed'); return; } } catch (e) {}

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
    'transform:none;filter:none;opacity:1;pointer-events:none}' +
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
    box.className = 'orti-intro-out';   // sista bilden står kvar under toningen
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
    if (!started) { started = true; api.state = 'playing'; }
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
  }

  // Mer → Utseende → Intro (webb/utseende.js, sparat i webb.utseende): när det visas och vilken startsekvens.
  // Originalvideon spelas som förut; ett annat val spelas av webb/vila.js (laddas direkt efter den här filen).
  // OrtiIntro.again() (förhandsvisningen, Connect) påverkas inte.
  function choice() {
    var c = null;
    try { c = JSON.parse(localStorage.getItem('webb.utseende') || 'null'); } catch (e) { c = null; }
    var i = (c && c.intro) || {};
    return {val: i.val || 'original', nar: i.nar || 'kall'};
  }
  function seen() { try { return !!localStorage.getItem('webb.intro.sett'); } catch (e) { return false; } }
  var ch = choice();
  if (ch.nar === 'aldrig' || (ch.nar === 'forsta' && seen())) {
    w.OrtiIntro = { state: 'skipped', reason: 'setting', skip: function () {}, again: again };
  } else if (ch.val !== 'original' && !selmaHar()) {   // de andra startsekvenserna är O.R.T.I.:s; jobbet får S.E.L.M.A:s video
    w.OrtiIntro = { state: 'skipped', reason: 'other-intro', skip: function () {}, again: again, val: ch.val };
    w.ORTI_INTRO_VAL = ch.val;
  } else {
    run();
  }
  try { if (w.OrtiIntro.reason !== 'setting' && !w.frameElement) localStorage.setItem('webb.intro.sett', '1'); } catch (e) {}
  startat = true;
})();
