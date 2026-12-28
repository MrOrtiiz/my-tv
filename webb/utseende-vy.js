/*
 * Mer → Utseende (webben): tema med förhandsvisning, ljust/mörkt/följ enheten, rörelse, skärmsläckare, intro och synk.
 * Ritar i ett ark: mobilvyns Sheet (mobil.js) eller ett eget ark i TV-vyn (app.js). Allt sparas direkt via
 * OrtiUtseende.set (webb/utseende.js); inget laddas om, så vyn, scrollen och uppspelningen står kvar.
 */
window.OrtiUtseendeVy = (function () {
  'use strict';

  var U = window.OrtiUtseende, T = window.OrtiTeman;
  var BOCK = '<path d="M5 12.5l4.5 4.5L19 7.5"/>';
  var SOL = '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>';
  var MANE = '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>';
  var AUTO = '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8 20h8M12 16.5V20"/>';

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function svg(path, parent) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = path;
    if (parent) parent.appendChild(s);
    return s;
  }

  /** En rad segmentknappar (role=radiogroup); piltangenter flyttar valet. */
  function seg(parent, label, items, value, onpick) {
    var g = el('div', 'seg', parent);
    g.setAttribute('role', 'radiogroup');
    g.setAttribute('aria-label', label);
    var bs = items.map(function (it) {
      var b = el('button', '', g);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      if (it[2]) svg(it[2], b);
      el('span', '', b, it[1]);
      b.onclick = function () { pick(it[0]); };
      return b;
    });
    function mark(v) {
      items.forEach(function (it, i) {
        bs[i].setAttribute('aria-checked', it[0] === v ? 'true' : 'false');
        bs[i].tabIndex = it[0] === v ? 0 : -1;
      });
    }
    function pick(v) { mark(v); onpick(v); }
    g.addEventListener('keydown', function (e) {
      var i = items.map(function (x) { return x[0]; }).indexOf(value());
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') i = (i + 1) % items.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') i = (i + items.length - 1) % items.length;
      else return;
      e.preventDefault(); pick(items[i][0]); bs[i].focus();
    });
    mark(value());
    return g;
  }
  function toggle(parent, title, sub, on, onchange) {
    var r = el('div', 'ut-rad', parent);
    var t = el('span', '', r);
    el('b', '', t, title);
    if (sub) el('small', '', t, sub);
    var b = el('button', 'vxl', r);
    b.type = 'button';
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-label', title);
    b.setAttribute('aria-checked', on ? 'true' : 'false');
    b.onclick = function () {
      var v = b.getAttribute('aria-checked') !== 'true';
      b.setAttribute('aria-checked', v ? 'true' : 'false');
      onchange(v);
    };
    return r;
  }
  function select(parent, title, sub, opts, value, onchange) {
    var r = el('label', 'ut-rad', parent);
    var t = el('span', '', r);
    el('b', '', t, title);
    if (sub) el('small', '', t, sub);
    var s = el('select', '', r);
    opts.forEach(function (o) { var op = el('option', '', s, o[1]); op.value = String(o[0]); });
    s.value = String(value);
    s.onchange = function () { onchange(s.value); };
    return r;
  }

  function preview(t, lage) {
    var p = t[lage], pv = el('span', 'pv');
    pv.style.background = p.bg;
    var parts = [['p1', p.panel], ['p2', p.panel], ['p3', 'color-mix(in srgb, ' + p.accent + ' 30%, ' + p.panel + ')'],
      ['dot', p.accent], ['bar', p.text], ['bar2', p.muted]];
    parts.forEach(function (x) {
      var i = el('i', x[0], pv);
      i.style.background = x[1];
      if (x[0] === 'p1' || x[0] === 'p2' || x[0] === 'p3') { i.style.borderRadius = Math.min(10, t.radie / 2) + 'px'; i.style.border = '1px solid ' + p.line; }
    });
    return pv;
  }

  function draw(body, ctx) {
    var st = U.state(), cfg = st.cfg;
    var root = el('div', 'ut', body);
    el('h3', '', root, 'Tema');
    // Eget tema för O.R.T.I. (Hem, Nöje, TV-vyns Hemma), S.E.L.M.A (Jobbet) och Garaget (Yuri 2026-12-18).
    // Väljaren börjar där du är. Medan arket är öppet syns temat du väljer för, så att du ser resultatet direkt.
    var vem = U.nyckel ? U.nyckel() : 'tema';
    if (U.visa) {
      U.visa(vem);
      // Arket stängt eller bytt sida: tillbaka till platsens tema.
      var vakt = setInterval(function () { if (!root.isConnected || !root.offsetParent) { clearInterval(vakt); U.visa(null); } }, 400);
    }
    seg(root, 'Tema för', [['tema', 'O.R.T.I.'], ['temaJobb', 'S.E.L.M.A'], ['temaGarage', 'Garage']], function () { return vem; },
      function (v) { vem = v; if (U.visa) U.visa(v); mark(); sub(); });
    var tsub = el('p', 'ut-sub', root);
    function sub() {
      tsub.textContent = (vem === 'temaJobb' ? 'Gäller Jobbet (S.E.L.M.A). ' : vem === 'temaGarage' ? 'Gäller Garaget. ' : 'Gäller Hem, Nöje och TV-vyns Hemma (O.R.T.I.). ')
        + 'Rutorna visar temat i ' + (st.lage === 'light' ? 'ljust' : 'mörkt') + ' läge.';
    }
    sub();

    var cards = [];
    [[3, 'Agenter'], [1, 'Första serien'], [2, 'Referensinspirerade'], [0, 'Tidigare']].forEach(function (s) {
      el('div', 'ut-serie', root, s[1]);
      var grid = el('div', 'ut-grid', root);
      grid.setAttribute('role', 'radiogroup');
      grid.setAttribute('aria-label', 'Tema, ' + s[1].toLowerCase());
      T.lista.filter(function (t) { return t.serie === s[0]; }).forEach(function (t) {
        var b = el('button', 'ut-tema', grid);
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.dataset.id = t.id;
        b.appendChild(preview(t, st.lage));
        el('b', '', b, t.namn);
        el('small', '', b, t.endastMorkt ? 'Rymd, smaragd och guld. Bara mörkt' : t.serie === 0 ? 'O.R.T.I.:s kontrollrum' : t.stil === 'mono' ? 'Instrument, monospace' : t.stil === 'serif' ? 'Serif-rubriker' : 'Hörn ' + t.radie + ' px');
        svg(BOCK, el('span', 'bock', b));
        b.onclick = function () { var p = {}; p[vem] = t.id; U.set(p); if (U.visa) U.visa(vem); mark(); };
        cards.push(b);
      });
    });
    function mark() {
      var id = U.cfg()[vem] || U.cfg().tema;
      cards.forEach(function (b) { b.setAttribute('aria-checked', b.dataset.id === id ? 'true' : 'false'); });
    }
    mark();

    el('h3', '', root, 'Färgläge');
    seg(root, 'Färgläge', [['light', 'Ljust', SOL], ['dark', 'Mörkt', MANE], ['auto', 'Följ enheten', AUTO]],
      function () { return U.cfg().lage; }, function (v) {
        U.set({lage: v});
        var l = U.lage();
        root.querySelectorAll('.ut-tema').forEach(function (b) {
          var old = b.querySelector('.pv');
          b.replaceChild(preview(T.hamta(b.dataset.id), l), old);
        });
        var sub = root.querySelector('.ut-sub');
        if (sub) sub.textContent = 'Gäller hela appen. Rutorna visar temat i ' + (l === 'light' ? 'ljust' : 'mörkt') + ' läge.';
      });

    el('h3', '', root, 'Assistenten');
    var asub = el('p', 'ut-sub', root);
    function aText() {
      var v = U.cfg().assistent;
      asub.textContent = v === 'uggla' ? 'Ugglan står mitt i ringen i stället för atomen och visar O.R.T.I.:s läge. Tryck på den för att flyga in i hjärnan.'
        : v === 'hjarna' ? 'O.R.T.I.:s hjärna roterar mitt i ringen: hela O.R.T.I. som ljuspunkter i en glassfär. Tryck på den för att öppna hjärnan.'
        : 'Atomkärnan mitt i ringen, som på The Frame.';
    }
    aText();
    seg(root, 'Assistenten', [['karna', 'Kärnan'], ['uggla', 'Ugglan'], ['hjarna', 'Hjärnan']],
      function () { return U.cfg().assistent || 'karna'; }, function (v) { U.set({assistent: v}, {noSync: true}); aText(); });
    el('p', 'ut-sub', root, 'Gäller Hem i mobilvyn och fliken Hemma i TV-vyn på den här enheten. I Jobbet står S.E.L.M.A alltid i mitten. TV:arna har sitt eget val (Hemskärm → Utseende).').style.marginTop = '8px';

    // Agenten: vem du pratar med (agent.js, samma val som Connects flik O.R.T.I.)
    if (window.OrtiAgent) {
      el('h3', '', root, 'Agenterna');
      el('p', 'ut-sub', root, 'O.R.T.I. hemma, S.E.L.M.A på jobbet. Temat väljs för sig.');
      OrtiAgent.picker(root, ctx && ctx.prata ? {prata: ctx.prata} : {});
    }

    el('h3', '', root, 'Rörelse');
    var rsub = el('p', 'ut-sub', root);
    function rText() {
      var enh = U.enhetLugn && U.enhetLugn(), r = U.cfg().rorelse;
      rsub.textContent = enh && r === 'auto'
        ? 'Din enhet har Minska rörelse på (iPhone: Inställningar → Hjälpmedel → Rörelse). Därför hoppas introt över, skärmsläckaren och kärnan står still. Välj Full för att visa rörelserna i O.R.T.I. ändå.'
        : r === 'full' ? 'Introt, skärmsläckaren och kärnan rör sig, även om enheten har Minska rörelse på.'
        : 'Minskad och Pausad stoppar introt, kärnans rotation och övergångarna.';
    }
    rText();
    seg(root, 'Rörelse', [['auto', 'Enheten'], ['full', 'Full'], ['minskad', 'Minskad'], ['pausad', 'Pausad']],
      function () { return U.cfg().rorelse; }, function (v) { U.set({rorelse: v}); rText(); });

    el('h3', '', root, 'Matchdag');
    var ml = el('div', 'list', root);
    toggle(ml, 'Barça-läge på matchdag', 'Som på The Frame: Barças färger i hela appen och Barça-skärmsläckaren den dag Barça spelar.',
      cfg.barcaDag !== false, function (v) { U.set({barcaDag: v}); });

    el('h3', '', root, 'Skärmsläckare');
    var V = window.OrtiVila;
    var sl = el('div', 'list', root);
    toggle(sl, 'Använd skärmsläckare', V && V.mobil() ? 'Startar när du inte rört appen på den inställda tiden. Av från början på telefoner.' : 'Startar inte under video, Connect eller röst.',
      !V || V.pa(), function (v) { U.set({saver: {av: !v}}, {noSync: true}); });
    if (V && V.kanVaken()) toggle(sl, 'Håll skärmen tänd', 'Medan O.R.T.I. är öppen och skärmsläckaren på. Annars låser telefonen sig efter Autolås-tiden innan skärmsläckaren hinner starta.',
      !!cfg.saver.vaken, function (v) { U.set({saver: {vaken: v}}, {noSync: true}); });
    select(sl, 'Utseende', 'De två första är TV:ns egna, med samma rörelser som på The Frame', [['tv-karna', 'O.R.T.I. – Kärnan (TV:ns)'], ['tv-barca', 'O.R.T.I. – Barça (TV:ns)'],
      ['karna', 'Levande kärna'], ['horisont', 'Lugn horisont'], ['match', 'Matchkväll'], ['instrument', 'Instrument']],
      cfg.saver.val, function (v) { U.set({saver: {val: v}}, {noSync: true}); });
    select(sl, 'Startar efter', 'Utan tryck, tangent eller fjärrkontroll', [[1, '1 minut'], [2, '2 minuter'], [5, '5 minuter'], [10, '10 minuter'], [15, '15 minuter'], [30, '30 minuter']],
      cfg.saver.min, function (v) { U.set({saver: {min: Number(v)}}, {noSync: true}); });
    var sk = el('div', 'ut-knappar', sl);
    var sb = el('button', 'btn', sk, 'Visa nu');
    sb.type = 'button';
    sb.onclick = function () { if (V) { if (ctx.sheet) ctx.sheet.close(); V.saver(U.cfg().saver.val, {forhand: true}); } };

    el('h3', '', root, 'Intro');
    var il = el('div', 'list', root);
    select(il, 'Startsekvens', '', [['original', 'Supernovan (original, 4,4 s)'], ['karnan', 'Kärnan vaknar (2,6 s)'], ['glas', 'Glas och ljus (1,8 s)'], ['fart', 'Full fart (2 s)']],
      cfg.intro.val, function (v) { U.set({intro: {val: v}}); });
    select(il, 'Visas', 'Aldrig vid flikbyten eller när appen kommer tillbaka', [['kall', 'Vid varje start'], ['forsta', 'Bara första gången'], ['aldrig', 'Aldrig']],
      cfg.intro.nar, function (v) { U.set({intro: {nar: v}}); });
    var ik = el('div', 'ut-knappar', il);
    var ib = el('button', 'btn', ik, 'Spela förhandsvisning');
    ib.type = 'button';
    ib.onclick = function () {
      var val = U.cfg().intro.val;
      if (ctx.sheet) ctx.sheet.close();
      if (val === 'original') { if (window.OrtiIntro && OrtiIntro.again) OrtiIntro.again(); }
      else if (V) V.intro(val, {forhand: true});
    };

    el('h3', '', root, 'Dina enheter');
    var dl = el('div', 'list', root);
    var valvOn = !!(window.Valv && Valv.on && Valv.on());
    toggle(dl, 'Samma utseende på alla enheter', valvOn ? 'Tema, färgläge, rörelse och intro följer med valvet.' : 'Följer med valvet när du är inloggad där. Av = bara den här enheten.',
      cfg.synk, function (v) { U.set({synk: v}, {noSync: true}); if (v) U.pull().then(function (ch) { if (!ch) U.push(); }); });
    el('p', 'ut-sub', root, 'Skärmsläckaren ställs in per enhet.').style.marginTop = '10px';
    return root;
  }

  /** Öppnar Utseende i ett ark. ctx.sheet: mobilvyns Sheet; utan det används ett eget ark. */
  function open(ctx) {
    ctx = ctx || {};
    if (ctx.sheet) {
      var body = ctx.sheet.open(function () { open(ctx); });
      draw(body, ctx);
      if (ctx.after) ctx.after();
      return;
    }
    var bg = el('div', 'ut-ark', document.body);
    bg.setAttribute('role', 'dialog');
    bg.setAttribute('aria-modal', 'true');
    bg.setAttribute('aria-label', 'Utseende');
    var box = el('div', 'ut-box', bg);
    var bar = el('div', 'ut-bar', box);
    el('b', '', bar, 'Utseende');
    var x = el('button', 'btn', bar, 'Klar');
    x.type = 'button';
    var prev = document.activeElement;
    function close() { bg.remove(); document.removeEventListener('keydown', key, true); if (prev && prev.focus) prev.focus(); }
    function key(e) { if (e.key === 'Escape') { e.preventDefault(); close(); } }
    x.onclick = close;
    bg.addEventListener('click', function (e) { if (e.target === bg) close(); });
    document.addEventListener('keydown', key, true);
    draw(box, {sheet: {close: close}});
    x.focus();
  }

  return {open: open, draw: draw};
})();
