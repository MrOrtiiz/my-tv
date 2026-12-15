/*
 * Agenten på webben (mobilvyn och TV-vyn, 2026-12-15): vem du pratar med, O.R.T.I. eller S.E.L.M.A.
 * Regeln (Yuri 2026-12-15): O.R.T.I. hemma, S.E.L.M.A på jobbet. Vyn säger var du är med OrtiAgent.plats('hem'|'jobb').
 *
 * - Listan och valet kommer från data/orti-agenter.js (OrtiAgenter), samma som O.R.T.I. Connect läser. Valet sparas per
 *   enhet (localStorage 'orti.agent', rått), så att knappen överst, Mer → Agent och Connects flik O.R.T.I. visar samma.
 * - Att prata går som förut genom Connects flik O.R.T.I. (mikrofonen, skriva, svaret på TV:n eller mobilen). Frågan går
 *   till jobbets TV med agent, och TV:n (kontor/orti.js) låter Claude svara som O.R.T.I. eller SELMA. Ingen egen
 *   AI-koppling här, inga nycklar.
 * - När SELMA väljs visas hennes reveal en gång (webb/selma/selma-intro.mp4, lokal fil, utan ljudspår, så att musik som
 *   spelar inte stoppas). Med minskad rörelse (enheten eller Utseende → Rörelse) visas emblemet stilla i stället.
 * - html[data-agent] = vald agent: tema.css ger knappen och statusraden agentens accent, oavsett tema.
 *
 * Laddas efter utseende.js och före mobil.js/app.js. Moderna webbläsare (webb/).
 */
window.OrtiAgent = (function () {
  'use strict';

  var A = window.OrtiAgenter;
  if (!A) return null;
  var lyss = [];

  /** Bilder ligger från repots rot; webben ligger i webb/. */
  function src(p) { return p ? '../' + p : ''; }
  function def(id) { return A.hamta(id || A.valt()); }
  function lugn() { return window.OrtiUtseende ? OrtiUtseende.lugn() : !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function mk(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  // MARK: - Knapparna som visar agenten (mobilvyn: #t-orti, TV-vyn: #b-agent)

  var orig = {};
  function knapp(id) {
    var b = document.getElementById(id);
    if (!b) return;
    if (!(id in orig)) orig[id] = Array.prototype.map.call(b.childNodes, function (n) { return n.cloneNode(true); });
    var a = def();
    b.setAttribute('aria-label', 'Prata med ' + a.namn);
    b.title = 'Prata med ' + a.namn;
    b.textContent = '';
    if (a.id === 'orti') { orig[id].forEach(function (n) { b.appendChild(n.cloneNode(true)); }); b.classList.remove('agent-ikon'); return; }
    b.classList.add('agent-ikon');
    var im = mk('img', 'ag', b); im.src = src(a.ikon); im.alt = ''; im.width = im.height = 30;
    var s = mk('span', '', b, a.namn);
    s.className = 'agn';
  }

  function apply() {
    var a = def();
    document.documentElement.setAttribute('data-agent', a.id);
    knapp('t-orti');
    knapp('b-agent');
    // Statusraden i mobilvyn (mobil-hud.js bar): emblemet, namnet och det fulla namnet följer agenten.
    Array.prototype.forEach.call(document.querySelectorAll('.hbar'), function (r) {
      var em = r.querySelector('img.em'), tg = r.querySelector('.tag'), l = r.querySelector('.l');
      if (em) em.src = a.id === 'orti' ? 'ikoner/emblem.png' : src(a.ikon);
      if (tg) tg.textContent = a.namn;
      if (l && window.WEBB_agentRad && !/BARÇA/.test(l.textContent)) l.textContent = WEBB_agentRad();
      r.classList.toggle('ag-selma', a.id === 'selma');
    });
    lyss.forEach(function (f) { try { f(a); } catch (e) {} });
  }

  // MARK: - Reveal (SELMA): animationen en gång, eller emblemet stilla

  var lager = null, timers = [];
  function later(ms) { timers.push(setTimeout(stang, ms)); }
  function reveal(id) {
    var a = def(id);
    if (!a.reveal && !a.emblem) return;
    if (lager) lager.remove();
    timers.forEach(clearTimeout); timers = [];   // en tidigare reveal får inte stänga den här
    var still = lugn();
    lager = mk('div', 'ag-reveal' + (still ? ' still' : ''), document.body);
    lager.setAttribute('role', 'dialog');
    lager.setAttribute('aria-label', a.namn + ': ' + a.utlast);
    var box = mk('div', 'ag-box', lager), visaUt = still || !a.reveal;
    if (!still && a.reveal) {
      var v = mk('video', '', box);
      v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      v.preload = 'auto'; v.poster = src(a.emblem); v.src = src(a.reveal);
      var bytt = false;
      var still = function () { if (bytt) return; bytt = true; if (v.parentNode) v.replaceWith(bild(a)); later(2200); };
      v.addEventListener('ended', function () { later(900); });
      v.addEventListener('error', still);
      var p = v.play();
      if (p && p.catch) p.catch(still);
    } else {
      box.appendChild(bild(a));
      later(2200);
    }
    if (visaUt) mk('p', 'ag-ut', box, a.utlast);   // introt visar själv vad S.E.L.M.A står för
    var x = mk('button', 'ag-hoppa', lager, 'Fortsätt');
    x.type = 'button';
    x.onclick = stang;
    lager.addEventListener('click', function (e) { if (e.target === lager) stang(); });
    document.addEventListener('keydown', esc);
    setTimeout(function () { try { x.focus({preventScroll: true}); } catch (e) {} }, 50);
    requestAnimationFrame(function () { if (lager) lager.classList.add('in'); });
  }
  function bild(a) { var im = document.createElement('img'); im.src = src(a.emblem); im.alt = ''; im.className = 'ag-emblem'; return im; }
  function esc(e) { if (e.key === 'Escape') stang(); }
  function stang() {
    timers.forEach(clearTimeout); timers = [];
    document.removeEventListener('keydown', esc);
    if (!lager) return;
    var l = lager;
    lager = null;
    l.classList.remove('in');
    setTimeout(function () { l.remove(); }, lugn() ? 0 : 320);
  }

  function valj(id, opts) {
    if (!A.finns(id) || id === A.valt()) { apply(); return; }
    A.valj(id);
    apply();
    if (id !== 'orti' && !(opts && opts.tyst)) reveal(id);
  }

  // MARK: - Platsen avgör agenten (Yuri 2026-12-15: O.R.T.I. hemma, S.E.L.M.A på jobbet, överallt)

  /** Mobilvyn och TV-vyn säger var du är ('hem' eller 'jobb'); agenten följer utan reveal. */
  function plats(p) {
    var id = A.platsAgent(p);
    if (id !== A.valt()) A.valj(id);
    apply();
    return id;
  }

  // MARK: - Agenterna (Mer → Agent i mobilvyn, Utseende i TV-vyn): vem som gäller var, inget val

  /** Visar de två agenterna och var de gäller. opts.prata(): öppna samtalet (Connects flik O.R.T.I.). */
  function picker(container, opts) {
    opts = opts || {};
    var wrap = mk('div', 'ag-pick ag-info', container);
    wrap.setAttribute('role', 'list');
    wrap.setAttribute('aria-label', 'Agenterna');
    var rader = [];
    A.lista.forEach(function (a) {
      var b = mk('div', 'ag-val', wrap);
      b.setAttribute('role', 'listitem');
      b.dataset.agent = a.id;
      var im = mk('img', '', b); im.src = src(a.ikon); im.alt = ''; im.width = im.height = 48;
      var t = mk('span', 'ag-t', b);
      mk('b', '', t, a.namn + '  ·  ' + a.plats);
      mk('small', '', t, a.utlast);
      mk('span', 'ag-roll', t, a.roll);
      rader.push(b);
    });
    function mark() {
      if (!wrap.isConnected) { var k = lyss.indexOf(mark); if (k >= 0) lyss.splice(k, 1); return; }   // arket är stängt
      var id = A.valt();
      rader.forEach(function (b) { b.setAttribute('aria-current', b.dataset.agent === id ? 'true' : 'false'); });
      if (go) go.textContent = 'Prata med ' + def().namn;
    }
    var go = null;
    if (opts.prata) {
      go = mk('button', 'btn primary ag-go', container);
      go.type = 'button';
      go.onclick = function () { opts.prata(); };
    }
    mk('p', 'ag-not', container, 'Hemma pratar du med O.R.T.I., på Jobbet med S.E.L.M.A. Det väljs av sig självt efter var du är. '
      + 'Du pratar i Connects flik O.R.T.I. (mikrofonen eller skriv). Svaren kommer från jobbets TV, med Claude-nyckeln som '
      + 'ligger där. S.E.L.M.A ser inga lager-, order- eller affärssystem. Hej ORTI-rösten (Home Assistant) är O.R.T.I.');
    mark();
    lyss.push(mark);
    return wrap;
  }

  // Byte i en annan flik eller i Connect (samma webbläsare)
  A.on(function () { apply(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply); else apply();

  return {
    lista: A.lista, def: def, valt: A.valt, valj: valj, plats: plats, src: src, picker: picker, reveal: reveal, apply: apply,
    on: function (f) { lyss.push(f); }
  };
})();
