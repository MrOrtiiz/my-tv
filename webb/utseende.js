/*
 * O.R.T.I. – Utseende på webben (mobilvyn och TV-vyn): tema, ljust/mörkt/följ enheten, rörelse, skärmsläckare, intro.
 *
 * - Temavärdena kommer från den gemensamma källan data/orti-teman.js (OrtiTeman). Här blir de CSS-variabler på <html>
 *   (data-tema, data-lage) som webb/tema.css och mobil.css läser. Inga dubbla temadefinitioner per vy.
 * - Ett tema byter bara färger, former och typografi. Originalanimationerna (introvideon, HUD-urtavlan med atomen,
 *   kärnan) får bara nya färger: urtavlan via MobilHud.setPalette, alltid på temats mörka scenyta.
 * - Lägesbytet sker utan omladdning (vy, scroll, formulär och uppspelning står kvar); färgerna glider över på 360/300 ms
 *   (mockupens orti-inspired-themes.html).
 * - Assistenten (mitten av HUD-ringen): 'karna' (atomen, standard), 'uggla' eller 'hjarna' (hjarna.html?mini). Per enhet,
 *   följer inte med valvet. Mobilvyn via MobilHud.setAssist, TV-vyns flik Hemma via webb/tv-web.js (läser webb.utseende).
 * - Sparas i webb.utseende (den här webbläsaren). "Samma tema på alla enheter" lägger tema, läge, rörelse och intro i
 *   valvet (Valv.post('utseende'), krypterat) när valvet är upplåst; "Bara den här enheten" gör ett lokalt undantag.
 *   Skärmsläckaren är alltid per enhet (TV, dator och mobil kan skilja sig).
 *
 * Laddas i <head> före stilmallarna används (ingen blixt i fel tema). Moderna webbläsare (webb/, inte ES5-kravet).
 */
window.OrtiUtseende = (function () {
  'use strict';

  var T = window.OrtiTeman;
  var KEY = 'webb.utseende', SEEN = 'webb.intro.sett';
  var DEF = {
    tema: T.standard, lage: 'auto', rorelse: 'auto',        // rorelse: auto (följer enheten) | full | minskad | pausad
    temaJobb: 'selma',                                       // S.E.L.M.A:s tema (Jobbet); tema = O.R.T.I.:s (Hem, Nöje m.m.)
    temaGarage: '',                                          // Garagets tema; '' = samma som O.R.T.I.:s
    intro: {val: 'original', nar: 'kall'},                   // val: original | karnan | glas | fart; nar: kall | forsta | aldrig
    saver: {val: 'tv-karna', min: 5, av: null},           // av: null = enhetens standard (av på telefoner)
    synk: true,                                              // false = lokalt undantag på den här enheten
    barcaDag: true,                                          // Barça-läge på matchdag (tema + Barça-skärmsläckaren), som The Frame
    assistent: 'karna'                                       // mitten av HUD-ringen i Hem: karna | uggla | hjarna (per enhet)
  };
  var listeners = [], syncRev, syncTimer = 0, matchOn = false;

  // MARK: - Lagring

  function read() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; }
    s = s && typeof s === 'object' ? s : {};
    var o = {};
    Object.keys(DEF).forEach(function (k) {
      var d = DEF[k];
      o[k] = d && typeof d === 'object' ? Object.assign({}, d, s[k] || {}) : (s[k] === undefined ? d : s[k]);
    });
    if (!T.finns(o.tema)) o.tema = T.standard;
    if (!T.finns(o.temaJobb)) o.temaJobb = 'selma';
    if (o.temaGarage && !T.finns(o.temaGarage)) o.temaGarage = '';
    if (['karna', 'uggla', 'hjarna'].indexOf(o.assistent) < 0) o.assistent = 'karna';   // SELMA står i Jobbet, inte här (2026-12-15)
    return o;
  }
  var cfg = read();

  /**
   * Eget tema för O.R.T.I., S.E.L.M.A och Garaget (Yuri 2026-12-18: "Olika teman för orti o Selma ska gå att välja",
   * "Ha en för orti en för Selma o en för garage"). Platsen avgör: vyn säger var du är med plats('hem'|'jobb'|'garage')
   * (Mer och Sök behåller platsen du kom från). Innan dess: agenten (data/orti-agenter.js), adressens #jobb eller
   * senast sparade agent. Medan Utseende är öppet visas temat du väljer för (visa()), så att du ser det direkt.
   */
  var platsNu = null, visas = null;
  function jobb() {
    if (window.OrtiAgenter) return window.OrtiAgenter.valt() === 'selma';
    if (/^#jobb/.test(location.hash || '')) return true;
    if ((location.hash || '').length > 1) return false;
    try { return localStorage.getItem('orti.agent') === 'selma'; } catch (e) { return false; }
  }
  function plats() { return platsNu || (jobb() ? 'jobb' : 'hem'); }
  var NYCKEL = {hem: 'tema', jobb: 'temaJobb', garage: 'temaGarage'};
  function nyckel(p) { return NYCKEL[p] || 'tema'; }
  function temaFor(k) { return cfg[k] || cfg.tema; }
  function aktivId() { return temaFor(visas || nyckel(plats())); }
  function write() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }

  // MARK: - Färger

  function rgb(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function mix(a, b, t) { var x = rgb(a), y = rgb(b); return [0, 1, 2].map(function (i) { return Math.round(x[i] + (y[i] - x[i]) * t); }); }
  function trip(c) { return (typeof c === 'string' ? rgb(c) : c).join(', '); }
  function hex(c) { return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join(''); }

  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  var rq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  function lage() {
    if (T.hamta(aktivId()).endastMorkt) return 'dark';   // SELMA: bara mörkt läge (rymden), valet Ljust står kvar till nästa tema
    return cfg.lage === 'light' || cfg.lage === 'dark' ? cfg.lage : (mq && mq.matches ? 'light' : 'dark');
  }
  // full: Yuri har själv valt rörelse i O.R.T.I. trots enhetens "Minska rörelse" (introt, skärmsläckaren, urtavlan).
  function lugn() { return cfg.rorelse === 'minskad' || cfg.rorelse === 'pausad' || (cfg.rorelse !== 'full' && !!(rq && rq.matches)); }
  function enhetLugn() { return !!(rq && rq.matches); }

  /** Urtavlans palett (mobil-hud.js PAL): temats mörka palett; Kontrollrum = originalet (null). */
  function hudPal(t) {
    if (t.id === 'kontrollrum') return null;
    var d = t.dark;
    // Två accenter (SELMA): ringarna i smaragd, guldet i guld.
    if (t.accent2) return {acc: trip(mix(d.accent, d.text, 0.3)), dim: trip(mix(d.line, d.muted, 0.3)), ice: trip(d.text),
      amb: trip(t.accent2), gold: trip(t.accent2), blue: trip(d.accent)};
    return {acc: trip(mix(d.muted, d.text, 0.35)), dim: trip(mix(d.line, d.muted, 0.3)), ice: trip(d.text),
      amb: trip(d.accent), gold: trip(d.accent), blue: trip(mix(d.muted, d.accent, 0.3))};
  }

  /** Matchdag med Barça-läget på (inte i Kontrollrum: där gör mobil.css som förut, body.barca). */
  function barcaNu(t) { return matchOn && cfg.barcaDag !== false && t.id !== 'kontrollrum'; }
  function vars(t, m) {
    var bar = barcaNu(t), p = bar ? T.matchdag[m] : t[m], d = bar ? T.matchdag.dark : t.dark, st = T.status[m], light = m === 'light';
    var v = {
      '--t-bg': p.bg, '--t-panel': p.panel, '--t-text': p.text, '--t-muted': p.muted, '--t-line': p.line,
      '--t-accent': p.accent, '--t-ink': p.ink, '--t-head': (!bar && t.rubrikFarg) || p.text,
      // Andra accenten (guldet i SELMA); annars samma som accenten, så att regler kan använda den i alla teman.
      '--t-accent2': (!bar && t.accent2) || p.accent,
      '--t-deep': hex(mix(p.bg, p.panel, light ? 0.65 : 0.45)),
      '--t-radius': t.radie + 'px', '--t-radius-s': Math.max(4, Math.round(t.radie * 0.6)) + 'px',
      '--t-font': t.typsnitt, '--t-head-font': t.rubrik,
      '--t-ok': st.ok, '--t-varn': st.varn, '--t-fel': st.fel, '--t-info': st.info,
      '--t-focus': light ? p.accent : hex(mix(p.accent, '#ffffff', 0.25)),
      // Scenen (urtavlan, skärmsläckarna, introna): alltid temats mörka palett, så att ljuset syns
      '--s-bg': d.bg, '--s-panel': d.panel, '--s-text': d.text, '--s-muted': d.muted, '--s-line': d.line, '--s-accent': d.accent, '--s-ink': d.ink,
      // Kontrollrummets variabler i mobil.css (rgb-tripplar), nu ur temat
      '--acc': trip(mix(p.muted, p.text, light ? 0.55 : 0.35)), '--dimc': trip(p.line), '--icec': trip(p.text), '--amb': trip(p.accent),
      '--hdr': hex(mix(p.accent, p.muted, 0.35)), '--hline': p.line, '--frame': p.line, '--pin1': p.panel, '--pin2': hex(mix(p.bg, p.panel, 0.5))
    };
    return v;
  }

  var metaColor, metaScheme;
  function apply(anim) {
    var t = T.hamta(aktivId()), m = lage(), h = document.documentElement;
    if (anim && !lugn()) {
      h.classList.add('tema-byte');
      clearTimeout(apply.t);
      apply.t = setTimeout(function () { h.classList.remove('tema-byte'); }, 420);
    }
    var v = vars(t, m);
    Object.keys(v).forEach(function (k) { h.style.setProperty(k, v[k]); });
    h.setAttribute('data-tema', t.id);
    h.setAttribute('data-design', t.id === 'kontrollrum' ? 'kontrollrum' : 'ny');
    h.setAttribute('data-lage', m);
    h.setAttribute('data-serie', String(t.serie));
    h.setAttribute('data-stil', t.stil);
    h.toggleAttribute('data-lugn', lugn());
    h.toggleAttribute('data-pausad', cfg.rorelse === 'pausad');
    h.toggleAttribute('data-full', cfg.rorelse === 'full');
    h.toggleAttribute('data-matchdag', barcaNu(t));
    h.style.colorScheme = m;
    metaColor = metaColor || document.querySelector('meta[name="theme-color"]');
    metaScheme = metaScheme || document.querySelector('meta[name="color-scheme"]');
    if (metaColor) metaColor.setAttribute('content', t[m].bg);
    if (metaScheme) metaScheme.setAttribute('content', m);
    if (window.MobilHud && MobilHud.setPalette) {
      MobilHud.setLugn(lugn());
      MobilHud.setPalette(hudPal(t));
      MobilHud.setBarca(matchOn && cfg.barcaDag !== false);   // urtavlans Barça-färger på matchdag (som förut)
    }
    if (window.MobilHud && MobilHud.setAssist) MobilHud.setAssist(cfg.assistent);
    listeners.forEach(function (f) { try { f(state()); } catch (e) {} });
  }
  function state() { var t = T.hamta(aktivId()); return {tema: t, lage: lage(), lugn: lugn(), cfg: cfg, matchdag: barcaNu(t)}; }
  /** mobil.js: i dag är det Barça-match (samma regel som förut). */
  function matchdag(on) {
    on = !!on;
    if (window.OrtiVila && OrtiVila.matchdag) OrtiVila.matchdag(on);
    if (on === matchOn) return;
    matchOn = on;
    apply(true);
  }

  function set(patch, opts) {
    Object.keys(patch).forEach(function (k) {
      if (patch[k] && typeof patch[k] === 'object' && cfg[k] && typeof cfg[k] === 'object') cfg[k] = Object.assign({}, cfg[k], patch[k]);
      else cfg[k] = patch[k];
    });
    write();
    apply(true);
    if (!(opts && opts.noSync)) pushLater();
  }

  // MARK: - Synk via valvet (samma tema på alla enheter)

  function shared() { return {tema: cfg.tema, temaJobb: cfg.temaJobb, temaGarage: cfg.temaGarage, lage: cfg.lage, rorelse: cfg.rorelse, intro: cfg.intro, barcaDag: cfg.barcaDag, at: Date.now()}; }
  function canSync() { return cfg.synk && window.Valv && Valv.on && Valv.on() && Valv.post; }
  function pull() {
    if (!canSync()) return Promise.resolve(false);
    return Valv.post('utseende').load().then(function (r) {
      syncRev = r.rev;
      var d = r.data;
      if (!d || !cfg.synk) return false;
      var ch = d.tema !== cfg.tema || (d.temaJobb && d.temaJobb !== cfg.temaJobb) || (typeof d.temaGarage === 'string' && d.temaGarage !== cfg.temaGarage) || d.lage !== cfg.lage || d.rorelse !== cfg.rorelse || JSON.stringify(d.intro) !== JSON.stringify(cfg.intro) ||
        (typeof d.barcaDag === 'boolean' && d.barcaDag !== cfg.barcaDag);
      if (!ch) return false;
      if (T.finns(d.tema)) cfg.tema = d.tema;
      if (T.finns(d.temaJobb)) cfg.temaJobb = d.temaJobb;
      if (typeof d.temaGarage === 'string' && (!d.temaGarage || T.finns(d.temaGarage))) cfg.temaGarage = d.temaGarage;
      if (d.lage) cfg.lage = d.lage;
      if (d.rorelse) cfg.rorelse = d.rorelse;
      if (d.intro) cfg.intro = Object.assign({}, cfg.intro, d.intro);
      if (typeof d.barcaDag === 'boolean') cfg.barcaDag = d.barcaDag;
      write(); apply(true);
      return true;
    }).catch(function () { return false; });
  }
  function pushLater() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(push, 1200);
  }
  function push() {
    if (!canSync()) return Promise.resolve(false);
    var p = Valv.post('utseende');
    return p.save(shared(), syncRev).then(function (w) { syncRev = w.rev; return true; }).catch(function (e) {
      if (e && e.konflikt) { syncRev = e.rev; return p.save(shared(), syncRev).then(function (w) { syncRev = w.rev; return true; }).catch(function () { return false; }); }
      return false;
    });
  }

  // MARK: - O.R.T.I. Connect i en ram (mobilvyn, TV-vyn): Connects egna variabler ur temat, utan att phone/ ändras.
  // Connect är en mörk fjärrkontrollyta, så den får temats mörka palett i båda lägena. En <style> (inte inline), så att
  // Connects egen festfärg från TV:n (connect.js, Theme) fortfarande går före.
  var ramar = [];
  function ram(doc) {
    if (!doc || !doc.documentElement) return;
    if (ramar.indexOf(doc) < 0) ramar.push(doc);
    var t = T.hamta(aktivId()), st = doc.getElementById('webb-tema'), bar = barcaNu(t);
    if (t.id === 'kontrollrum') { if (st) st.remove(); return; }
    if (!st) { st = doc.createElement('style'); st.id = 'webb-tema'; (doc.head || doc.documentElement).appendChild(st); }
    var d = bar ? T.matchdag.dark : t.dark, a2 = (!bar && t.accent2) || d.accent;
    st.textContent = ':root{--acc:' + trip(t.accent2 && !bar ? d.accent : mix(d.muted, d.text, 0.35)) + ';--acc2:' + trip(d.text) + ';--dimc:' + trip(d.line) +
      ';--amber:' + trip(a2) + ';--bg0:' + d.bg + ';--bg1:' + hex(mix(d.bg, d.panel, 0.5)) + ';--bg2:' + d.panel + '}';
  }
  window.OrtiTemaRam = ram;
  listeners.push(function () { ramar = ramar.filter(function (doc) { try { return !!doc.defaultView; } catch (e) { return false; } }); ramar.forEach(ram); });

  // MARK: - Start

  apply(false);
  // Platsen byts (Hem ↔ Jobbet): rätt agents tema glider in. Agentfilen laddas efter den här.
  var senast = aktivId();
  function platsByte() { var id = aktivId(); if (id !== senast) { senast = id; apply(true); } }
  document.addEventListener('DOMContentLoaded', function () {
    if (window.OrtiAgenter) window.OrtiAgenter.on(platsByte);
    platsByte();
  });
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (cfg.lage === 'auto') apply(true); });
  if (rq && rq.addEventListener) rq.addEventListener('change', function () { apply(false); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) pull(); });
  window.addEventListener('load', function () { setTimeout(pull, 1500); });

  return {
    state: state, set: set, apply: apply, matchdag: matchdag, lage: lage, lugn: lugn, enhetLugn: enhetLugn, hudPal: hudPal, pull: pull, push: push,
    cfg: function () { return cfg; },
    /** Temat som gäller där du är nu, och om det är S.E.L.M.A:s (Jobbet). */
    aktiv: function () { return aktivId(); }, jobb: jobb,
    /** Var du är: 'hem' (Hem, Nöje), 'jobb' eller 'garage'. Utan argument: platsen nu. */
    plats: function (p) { if (!p) return plats(); if (NYCKEL[p] && p !== platsNu) { platsNu = p; platsByte(); } return platsNu; },
    /** Utseende: nyckeln (tema | temaJobb | temaGarage) som platsen använder. */
    nyckel: function () { return nyckel(plats()); },
    /** Utseende: visa temat för en nyckel medan arket är öppet; null = tillbaka till platsen. */
    visa: function (k) { visas = NYCKEL.hem === k || NYCKEL.jobb === k || NYCKEL.garage === k ? k : null; platsByte(); },
    on: function (f) { listeners.push(f); },
    sett: function () { try { return !!localStorage.getItem(SEEN); } catch (e) { return false; } },
    markSett: function () { try { localStorage.setItem(SEEN, '1'); } catch (e) {} },
    SEEN: SEEN, KEY: KEY
  };
})();
