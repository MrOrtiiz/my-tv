/*
 * O.R.T.I. – skärmsläckarna (Levande kärna, Lugn horisont, Matchkväll, Instrument) och de tre extra introna (Kärnan
 * vaknar, Glas och ljus, Full fart) på webben. Stilen i webb/vila.css.
 *
 * Rörelserna är mockupens (orti-screensavers-intros.html) oförändrade: partikelkärnan (70 × 14 punkter på en torus,
 * rotation elapsed × 0,11, lutning 0,65 + sin(elapsed × 0,14) × 0,07, steg högst 50 ms), introts nyckelbilder och tider
 * (2600/1800/2000 ms, märket 0,65 av tiden, ordmärket 650 ms från 0,23, undertiteln 500 ms från 0,45, ljussvepet 1400 ms,
 * ljusspåren 950 ms med 100 ms mellan, lagret tonas från 0,76) och övergången till appen (350 ms). Bara färger (temat),
 * proportionell skala och placering (helskärm) skiljer. Originalintrot (videon, webb/intro.js) är orört och standard.
 *
 * Skärmsläckaren startar efter inställd inaktivitet (Mer → Utseende), aldrig över video som spelar, O.R.T.I. Connect,
 * röst, ett intro eller en dold sida. Första trycket/tangenten/fjärrkontrollknappen väcker bara (går inte vidare).
 * Den visar ingen privat information: klockan, och på Matchkväll Barças nästa match (offentlig).
 */
window.OrtiVila = (function () {
  'use strict';

  var w = window, d = document;
  var U = function () { return w.OrtiUtseende; };
  var reduced = w.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : {matches: false};
  var EASE = 'cubic-bezier(.22,1,.36,1)';
  // Mockupens egna skärmsläckarfärger (bakgrund, yta, accent) för de tolv temana den visade; övriga teman: temats mörka.
  var PAL = {jarvis: ['#06151e', '#102b38', '#92d8f6'], ironman: ['#160e12', '#301c21', '#e3b978'], barca: ['#111b36', '#203456', '#edcb78'],
    iosconcept: ['#151c2d', '#28334c', '#c1ccff'], vice: ['#25172e', '#4a2c48', '#ffb9d1'], racing: ['#111317', '#282d34', '#ff9c8c'],
    holo: ['#0d112b', '#21274e', '#b8b2ff'], matrix: ['#191a17', '#2c2d27', '#ffb28e'], amber: ['#151b16', '#293326', '#ebc887'],
    obsidian: ['#252833', '#34394b', '#c4b4ff'], datacore: ['#0c132b', '#1b2b4b', '#9ebcff'], prism: ['#24374b', '#3b536d', '#b3def4']};

  function el(tag, cls, parent, html) {
    var e = d.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  }
  function framed() { try { return !!w.frameElement; } catch (e) { return true; } }
  function mobil() { return Math.min(w.innerWidth, w.innerHeight) < 700 && !!(w.matchMedia && matchMedia('(pointer: coarse)').matches); }
  function lugn() { return U() ? U().lugn() : reduced.matches; }

  function paint(root) {
    var t = U() ? U().state().tema : null, dk = t ? t.dark : null;
    var p = (t && PAL[t.id]) || (dk ? [dk.bg, dk.panel, dk.accent] : ['#06151e', '#102b38', '#92d8f6']);
    root.style.setProperty('--ss-bg', p[0]);
    root.style.setProperty('--ss-panel', p[1]);
    root.style.setProperty('--ss-accent', p[2]);
    if (dk) {
      root.style.setProperty('--ss-text', dk.text);
      root.style.setProperty('--ss-muted', dk.muted);
      root.style.setProperty('--ss-line', dk.line);
      root.style.setProperty('--ss-ink', dk.ink);
    }
    return p;
  }

  /** Lådan i mockupens storlek, proportionellt så stor som skärmen tillåter. */
  function fit(root) {
    var phone = w.innerHeight > w.innerWidth * 1.15;
    root.dataset.format = phone ? 'phone' : 'tv';
    var bw = phone ? 300 : 1000, bh = phone ? 520 : 562.5;
    var k = Math.min(w.innerWidth / bw, w.innerHeight / bh);
    root.style.setProperty('--ss-k', String(k));
    return k;
  }

  function clockText() {
    try { return new Intl.DateTimeFormat('sv-SE', {hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Stockholm'}).format(new Date()); }
    catch (e) { var n = new Date(); return ('0' + n.getHours()).slice(-2) + ':' + ('0' + n.getMinutes()).slice(-2); }
  }

  // MARK: - Skärmsläckarna (mockupens markup)

  var match = null;
  var MARKUP = {
    karna: '<div class="ss-screen ss-core"><canvas aria-hidden="true"></canvas><div class="ss-corner-brand">O.R.T.I.<span>PERSONAL INTELLIGENCE</span></div><div class="ss-clock-block ss-clock-left"><time></time><span>Din stund att landa.</span></div><div class="ss-screen-bottom"><span>SYSTEM I VILA</span><span class="ss-wake">Tryck för att väcka</span></div></div>',
    horisont: '<div class="ss-screen ss-horizon"><div class="ss-horizon-ribbon ribbon-a"></div><div class="ss-horizon-ribbon ribbon-b"></div><div class="ss-corner-brand">O.R.T.I.<span>TAKE A BREATH</span></div><div class="ss-clock-block ss-clock-center"><time></time><span>Allt kan vänta en stund.</span></div><div class="ss-screen-bottom"><span>LUGNT LÄGE</span><span class="ss-wake">Tryck för att väcka</span></div></div>',
    match: '<div class="ss-screen ss-match"><div class="ss-stadium-glow"></div><div class="ss-corner-brand">O.R.T.I.<span>AFTER HOURS</span></div><div class="ss-match-content"><span class="ss-overline">DIN KLUBB. DIN KVÄLL.</span><h2>FC BARCELONA</h2><p>Més que un club.</p><div class="ss-match-line"></div><span class="ss-fixture"></span></div><time class="ss-match-clock"></time><div class="ss-screen-bottom"><span>SPORT</span><span class="ss-wake">Tryck för att väcka</span></div></div>',
    instrument: '<div class="ss-screen ss-instrument"><div class="ss-instrument-grid"></div><div class="ss-corner-brand">O.R.T.I.<span>STANDBY INTERFACE</span></div><div class="ss-dial"><span class="ss-ring ss-ring-a"></span><span class="ss-ring ss-ring-b"></span><div class="ss-dial-time"><time></time><span>ALL SYSTEMS CALM</span></div></div><div class="ss-screen-bottom"><span>VILA · REDO NÄR DU ÄR</span><span class="ss-wake">Tryck för att väcka</span></div></div>'
  };
  var NAMN = {'tv-karna': 'O.R.T.I. – Kärnan', 'tv-barca': 'O.R.T.I. – Barça', karna: 'Levande kärna', horisont: 'Lugn horisont', match: 'Matchkväll', instrument: 'Instrument'};

  var saverRoot = null, raf = 0, last = 0, elapsed = 0, clockTimer = 0, k = 1, color = '#92d8f6';

  function fixture(root) {
    var f = root.querySelector('.ss-fixture');
    if (!f) return;
    // Riktig match när mobil.js/app.js har en; annars ett tydligt reservläge (inget påhittat).
    f.textContent = match ? match.title.replace(/^FC /, '') + ' · ' + match.when : 'Ingen match inplanerad just nu';
  }

  function draw() {
    if (!saverRoot) return;
    var canvas = saverRoot.querySelector('canvas');
    if (!canvas) return;
    var ctx = canvas.getContext('2d'), rect = canvas.getBoundingClientRect(), cw = rect.width, ch = rect.height;
    if (!ctx || !cw || !ch) return;
    var dpr = Math.min(w.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    ctx.fillStyle = color;
    // Mockupens ritning, ord för ord; punktens radie skalas med lådan (k) så att den är lika stor i förhållande till bilden.
    var phone = saverRoot.dataset.format === 'phone';
    var cx = phone ? cw * .5 : cw * .7, cy = phone ? ch * .42 : ch * .48, size = Math.min(cw * .23, ch * .4), spin = elapsed * .11,
      tilt = .65 + Math.sin(elapsed * .14) * .07, points = [];
    for (var i = 0; i < 70; i++) for (var j = 0; j < 14; j++) {
      var u = i / 70 * Math.PI * 2, v = j / 14 * Math.PI * 2, r = .8 + .24 * Math.cos(v), x = r * Math.cos(u), y = r * Math.sin(u), z = .24 * Math.sin(v),
        rx = x * Math.cos(spin) - y * Math.sin(spin), ry = x * Math.sin(spin) + y * Math.cos(spin);
      points.push({x: cx + rx * size, y: cy + (ry * Math.sin(tilt) - z * Math.cos(tilt)) * size, z: ry * Math.cos(tilt) + z * Math.sin(tilt)});
    }
    points.sort(function (a, b) { return a.z - b.z; });
    points.forEach(function (p) {
      ctx.globalAlpha = .16 + (p.z + 1.1) / 2.2 * .7;
      ctx.beginPath(); ctx.arc(p.x, p.y, (.55 + (p.z + 1.1) / 2.2 * .6) * k, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
  }
  function frame(stamp) {
    raf = 0;
    if (!saverRoot) return;
    if (last) elapsed += Math.min(stamp - last, 50) / 1000;
    last = stamp;
    draw();
    if (!lugn() && !d.hidden && !(U() && U().cfg().rorelse === 'pausad')) raf = requestAnimationFrame(frame);
  }
  function schedule() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0; last = 0;
    draw();
    if (saverRoot && saverRoot.dataset.saver === 'karna' && !lugn() && !d.hidden) raf = requestAnimationFrame(frame);
  }
  function clocks() { if (saverRoot) saverRoot.querySelectorAll('time').forEach(function (t) { t.textContent = clockText(); }); }

  var swallow = 0;
  function eat(e) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); }
  function wakeEvent(e) {
    if (!saverRoot) return;
    eat(e);
    // Väckningen förbrukas: klicket/tangentens "up" som följer går inte vidare till appen bakom.
    swallow = Date.now() + 700;
    hideSaver();
  }
  function swallowAfter(e) { if (Date.now() < swallow) eat(e); }

  // MARK: - TV:ns egna skärmsläckare (O.R.T.I. – Kärnan och O.R.T.I. – Barça), oförändrade
  // TV:ns Hemma-app (ram.html?flik=hemma, samma som TV-vyns flik Hemma) laddas i en osynlig ram på 1920 × 1080 och
  // ombeds visa sin skärmsläckare (tv/ortihud.js OrtiSaver.show). Allt ritas av TV:ns egen kod: 3D-kärnan, Barça-läget
  // med stadion, liveställning, mål och konfetti. Ramen skalas proportionellt till skärmen. Tryck och tangenter når inte
  // ramen; de väcker här.
  var TV = {'tv-karna': 'orti', 'tv-barca': 'barca'};
  function showTvSaver(kind, opts) {
    var root = el('div', 'ss-root ss-tv', d.body);
    root.dataset.saver = kind;
    root.dataset.kind = 'saver';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Skärmsläckare: ' + NAMN[kind] + '. Tryck eller använd en knapp för att väcka.');
    root.tabIndex = -1;
    var f = el('iframe', 'ss-tvram', root);
    f.setAttribute('aria-hidden', 'true');
    f.setAttribute('tabindex', '-1');
    function fitTv() {
      var kk = Math.min(w.innerWidth / 1920, w.innerHeight / 1080);
      f.style.transform = 'translate(-50%, -50%) scale(' + kk + ')';
    }
    fitTv();
    root.fitTv = fitTv;
    saverRoot = root;
    var tries = 0, mode = TV[kind];
    root.poll = setInterval(function () {
      if (saverRoot !== root) { clearInterval(root.poll); return; }
      var cw = null;
      try { cw = f.contentWindow; } catch (e) { cw = null; }
      var ready = cw && cw.OrtiSaver && cw.document && cw.document.body && (mode !== 'barca' || cw.OrtiBarca);
      if (ready) {
        clearInterval(root.poll);
        var ok = false;
        try { ok = cw.OrtiSaver.show(mode); } catch (e) { ok = false; }
        if (ok) { root.classList.add('ss-redo'); return; }
      }
      // Kan inte (ingen WebGL, eller TV-appen laddas inte på 20 s): mockupens Levande kärna i stället
      if (ready || ++tries > 66) { clearInterval(root.poll); r0(root); showSaver('karna', opts); }
    }, 300);
    f.src = 'ram.html?flik=hemma&vila=' + mode;
    root.focus({preventScroll: true});
    if (opts && opts.forhand) idle.last = Date.now();
    return true;
  }
  function r0(root) { if (saverRoot === root) saverRoot = null; clearInterval(root.poll); root.remove(); }

  var matchdag = false;
  function aktuell() {
    var s = U() ? U().cfg() : {saver: {val: 'tv-karna'}, barcaDag: true};
    // Matchdag med Barça-läget på: TV:ns Barça-skärmsläckare, som på The Frame
    return matchdag && s.barcaDag !== false ? 'tv-barca' : s.saver.val;
  }

  function showSaver(kind, opts) {
    if (saverRoot || framed()) return false;
    if (TV[kind]) return showTvSaver(kind, opts);
    kind = MARKUP[kind] ? kind : 'karna';
    var root = el('div', 'ss-root', d.body);
    root.dataset.saver = kind;
    root.dataset.kind = 'saver';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Skärmsläckare: ' + NAMN[kind] + '. Tryck eller använd en knapp för att väcka.');
    root.innerHTML = MARKUP[kind];
    root.tabIndex = -1;
    if (U() && U().cfg().rorelse === 'pausad') root.dataset.paused = 'true';
    if (lugn()) root.setAttribute('data-lugn', '');
    color = paint(root)[2];
    k = fit(root);
    saverRoot = root;
    fixture(root);
    clocks();
    clockTimer = setInterval(clocks, 30000);
    elapsed = 0;
    schedule();
    root.focus({preventScroll: true});
    if (opts && opts.forhand) idle.last = Date.now();
    return true;
  }
  function hideSaver() {
    if (!saverRoot) return;
    var r = saverRoot;
    saverRoot = null;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    clearInterval(clockTimer);
    clearInterval(r.poll);
    idle.last = Date.now();
    if (lugn() || r.classList.contains('ss-tv')) { r.remove(); return; }
    r.classList.add('ss-ut');
    setTimeout(function () { r.remove(); }, 320);
  }

  // MARK: - Inaktivitet och undantag

  var idle = {last: Date.now(), timer: 0, docs: []};
  var blocks = {};
  function activity(e) {
    if (saverRoot) { if (e.type !== 'mousemove' && e.type !== 'pointermove' && e.type !== 'scroll') wakeEvent(e); return; }
    idle.last = Date.now();
  }
  function listen(doc) {
    if (idle.docs.indexOf(doc) >= 0) return;
    idle.docs.push(doc);
    ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(function (t) {
      doc.addEventListener(t, activity, {capture: true, passive: t !== 'pointerdown' && t !== 'keydown' && t !== 'touchstart'});
    });
    ['click', 'keyup', 'pointerup', 'touchend', 'mouseup'].forEach(function (t) { doc.addEventListener(t, swallowAfter, true); });
  }
  /** Ramar med samma ursprung (TV-vyns flikar, Connect): tryck och tangenter där räknas också som aktivitet. */
  function frames() {
    d.querySelectorAll('iframe:not(.ss-tvram)').forEach(function (f) {
      try { if (f.contentDocument && f.contentDocument.documentElement) listen(f.contentDocument); } catch (e) {}
    });
  }
  function playing(doc) {
    try {
      var vs = doc.querySelectorAll('video, audio');
      for (var i = 0; i < vs.length; i++) if (!vs[i].paused && !vs[i].ended && vs[i].readyState > 2) return true;
      var fs = doc.querySelectorAll('iframe:not(.ss-tvram)');
      for (var j = 0; j < fs.length; j++) { try { if (fs[j].contentDocument && playing(fs[j].contentDocument)) return true; } catch (e) {} }
    } catch (e) {}
    return false;
  }
  function blocked() {
    if (d.hidden || introRoot) return true;
    if (w.OrtiIntro && /loading|playing|closing/.test(w.OrtiIntro.state || '')) return true;
    if (d.body.classList.contains('con')) return true;                 // O.R.T.I. Connect öppen (röst, fjärrkontroll)
    var pl = d.getElementById('player');
    if (pl && !pl.hidden) return true;                                  // spelaren öppen
    if (playing(d)) return true;                                        // video eller ljud spelar
    for (var k2 in blocks) if (blocks[k2]) return true;
    return false;
  }
  function pa() {
    var s = U() ? U().cfg().saver : {};
    return s.av === null || s.av === undefined ? !mobil() : !s.av;
  }
  function tick() {
    frames();
    if (saverRoot || !pa()) return;
    var s = U() ? U().cfg().saver : {min: 5};
    if (Date.now() - idle.last >= Math.max(1, s.min || 5) * 60000) {
      if (blocked()) { idle.last = Date.now(); return; }
      showSaver(aktuell());
    }
  }

  // MARK: - Introna (Kärnan vaknar, Glas och ljus, Full fart)

  var INTRO = {
    karnan: {cls: 'intro-reactor', dur: 2600, html: '<div class="ss-reactor-mark"><span></span></div><div class="ss-intro-wordmark">O.R.T.I.</div><div class="ss-intro-subtitle">PERSONAL INTELLIGENCE</div>'},
    glas: {cls: 'intro-glass', dur: 1800, html: '<div class="ss-glass-mark"><span>O</span></div><div class="ss-intro-wordmark">O.R.T.I.</div><div class="ss-intro-subtitle">DIN VÄRLD, SAMLAD.</div><div class="ss-light-sweep"></div>'},
    fart: {cls: 'intro-speed', dur: 2000, html: '<div class="ss-speed-lines"><span></span><span></span><span></span></div><div class="ss-intro-wordmark">O.R.T.I.</div><div class="ss-intro-subtitle">READY FOR YOUR DAY.</div>'}
  };
  var introRoot = null, introRun = null;

  function anim(e, frames, o) { return e && typeof e.animate === 'function' ? e.animate(frames, o) : null; }

  function intro(val, opts) {
    var def = INTRO[val];
    if (!def || framed()) return false;
    if (introRoot) endIntro(true);
    if (lugn()) { w.OrtiIntro && (w.OrtiIntro.state = 'skipped', w.OrtiIntro.reason = 'reduced-motion'); return false; }
    var root = el('div', 'ss-root', d.body);
    root.dataset.kind = 'intro';
    root.dataset.intro = val;
    root.setAttribute('role', 'presentation');
    root.innerHTML = '<div class="ss-screen ss-intro ' + def.cls + '"><div class="ss-intro-layer">' + def.html + '</div></div>';
    var skip = el('button', 'ss-hoppa', root, 'Hoppa över');
    skip.type = 'button';
    paint(root);
    fit(root);
    introRoot = root;
    var run = introRun = {cancelled: false, animations: []};
    if (w.OrtiIntro) { w.OrtiIntro.state = 'playing'; w.OrtiIntro.reason = ''; w.OrtiIntro.skip = function () { endIntro(true); }; }

    var screen = root.querySelector('.ss-screen'), layer = root.querySelector('.ss-intro-layer');
    var duration = def.dur, easing = EASE;
    // Mockupens play(), oförändrad
    var mark = layer.querySelector('.ss-reactor-mark,.ss-glass-mark');
    if (mark) run.animations.push(anim(mark, [{opacity: 0, transform: 'scale(.55) rotate(-35deg)'}, {opacity: 1, transform: 'scale(1.025) rotate(0deg)', offset: .6}, {opacity: 1, transform: 'scale(1) rotate(0deg)'}], {duration: duration * .65, easing: easing, fill: 'both'}));
    run.animations.push(anim(layer.querySelector('.ss-intro-wordmark'), [{opacity: 0, transform: 'translateY(14px)', letterSpacing: '20px'}, {opacity: 1, transform: 'translateY(0)', letterSpacing: screen.classList.contains('intro-speed') ? '7px' : '12px'}], {duration: 650, delay: duration * .23, easing: easing, fill: 'both'}));
    run.animations.push(anim(layer.querySelector('.ss-intro-subtitle'), [{opacity: 0, transform: 'translateY(7px)'}, {opacity: 1, transform: 'translateY(0)'}], {duration: 500, delay: duration * .45, easing: easing, fill: 'both'}));
    var sweep = layer.querySelector('.ss-light-sweep');
    if (sweep) run.animations.push(anim(sweep, [{translate: '-200% 0'}, {translate: '350% 0'}], {duration: 1400, easing: 'ease-in-out', fill: 'both'}));
    layer.querySelectorAll('.ss-speed-lines>span').forEach(function (line, i) {
      run.animations.push(anim(line, [{transform: 'translateX(-160%) scaleX(.3)', opacity: 0}, {transform: 'translateX(0) scaleX(1)', opacity: .7, offset: .55}, {transform: 'translateX(170%) scaleX(1.2)', opacity: 0}], {duration: 950, delay: i * 100, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'both'}));
    });
    run.animations.push(anim(layer, [{opacity: 1, transform: 'scale(1)', offset: 0}, {opacity: 1, transform: 'scale(1)', offset: .76}, {opacity: 0, transform: 'scale(1.045)', offset: 1}], {duration: duration, easing: 'ease', fill: 'both'}));
    if (U() && U().cfg().rorelse === 'pausad') run.animations.forEach(function (a) { if (a) a.pause(); });

    // Hoppa över: knappen, ett tryck eller en tangent (förbrukas, går inte vidare till appen).
    function stop(e) { eat(e); swallow = Date.now() + 700; endIntro(true); }
    skip.onclick = stop;
    root.addEventListener('pointerdown', function (e) { if (e.target !== skip) stop(e); });
    introKey = function (e) { stop(e); };
    d.addEventListener('keydown', introKey, true);
    // Vakt: introt ligger aldrig kvar längre än tiden + 3 s (t.ex. om animationerna inte kan spelas)
    run.guard = setTimeout(function () { endIntro(false); }, duration + 3000);
    var anims = run.animations.filter(Boolean);
    if (!anims.length) { endIntro(false); return true; }
    Promise.all(anims.map(function (a) { return a.finished.catch(function () {}); })).then(function () { if (!run.cancelled) endIntro(false); });
    return true;
  }
  var introKey = null;
  function endIntro(skipped) {
    var run = introRun, root = introRoot;
    if (!root) return;
    introRoot = null; introRun = null;
    if (run) { run.cancelled = true; clearTimeout(run.guard); run.animations.forEach(function (a) { try { a && a.cancel(); } catch (e) {} }); }
    if (introKey) { d.removeEventListener('keydown', introKey, true); introKey = null; }
    root.remove();
    if (w.OrtiIntro) { w.OrtiIntro.state = skipped ? 'skipped' : 'done'; w.OrtiIntro.reason = skipped ? 'skip' : 'ended'; }
    idle.last = Date.now();
    // Mockupens övergång till appen (350 ms), här på den riktiga appen
    var app = d.getElementById('app') || d.getElementById('shell') || d.body.firstElementChild;
    if (!skipped && !lugn() && app) anim(app, [{opacity: .6, transform: 'translateY(8px) scale(.99)'}, {opacity: 1, transform: 'translateY(0) scale(1)'}], {duration: 350, easing: EASE});
  }

  // MARK: - Håll skärmen tänd (Screen Wake Lock; iPhone: iOS 16.4+, som app på hemskärmen iOS 18.4+)
  // Bara när skärmsläckaren är på och valet "Håll skärmen tänd" är gjort (Mer → Utseende), annars låser iOS skärmen
  // efter Autolås innan skärmsläckaren hinner starta. Släpps när sidan döljs; begärs igen när den syns.
  var lock = null;
  function kanVaken() { return !!(navigator.wakeLock && navigator.wakeLock.request); }
  function vaken() {
    var s = U() ? U().cfg().saver : {};
    var vill = kanVaken() && pa() && !!s.vaken && !d.hidden;
    if (vill && !lock) {
      navigator.wakeLock.request('screen').then(function (l) {
        lock = l;
        l.addEventListener('release', function () { if (lock === l) lock = null; });
      }).catch(function () { lock = null; });
    } else if (!vill && lock) {
      var l = lock; lock = null;
      l.release().catch(function () {});
    }
  }

  // MARK: - Start

  function start() {
    listen(d);
    idle.timer = setInterval(tick, 15000);
    w.addEventListener('resize', function () {
      if (saverRoot && saverRoot.fitTv) saverRoot.fitTv();
      else if (saverRoot) { k = fit(saverRoot); draw(); }
      if (introRoot) fit(introRoot);
    });
    d.addEventListener('visibilitychange', function () { if (d.hidden) idle.last = Date.now(); schedule(); vaken(); });
    if (U() && U().on) U().on(function () { vaken(); });
    vaken();
    if (reduced.addEventListener) reduced.addEventListener('change', schedule);
    w.addEventListener('pagehide', function () { if (raf) cancelAnimationFrame(raf); clearInterval(clockTimer); clearInterval(idle.timer); });
  }
  if (!framed()) {
    start();
    // Valt intro vid start (webb/intro.js lämnar över när valet inte är originalvideon)
    if (w.ORTI_INTRO_VAL && d.body) intro(w.ORTI_INTRO_VAL);
  }

  return {
    saver: function (kind, opts) { return showSaver(kind || aktuell(), opts); },
    matchdag: function (on) { matchdag = !!on; },
    stang: hideSaver,
    intro: intro,
    match: function (m) { match = m && m.title ? m : null; if (saverRoot) fixture(saverRoot); },
    block: function (key, on) { blocks[key] = !!on; if (on) idle.last = Date.now(); },
    aktiv: function () { return !!saverRoot; },
    pa: pa, mobil: mobil, kanVaken: kanVaken,
    _state: function () { return {elapsed: elapsed, k: k, idle: Date.now() - idle.last, saver: saverRoot && saverRoot.dataset.saver, intro: !!introRoot}; }
  };
})();
