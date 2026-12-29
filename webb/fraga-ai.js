/*
 * Fråga AI:n hemma (O3-207, 2026-12-29): en ruta där du skriver en fråga och AI:n på Mac minin svarar med text.
 * Mer → Fråga AI:n hemma, i mobilvyn och TV-vyn.
 *
 * - Vägen: HjarnanWebb.fragaAI → hjärnans dörr via Tailscale → AI-växeln → modellen på Mac minin. Rutan sätter alltid
 *   farLamnaHuset till false, så en fråga härifrån går aldrig till någon AI i molnet.
 * - Varje fråga är fristående: AI:n ser inte de tidigare. Samtalet finns bara i minnet på sidan, sparas inte och följer
 *   inte med valvet.
 * - Svaret ritas som text (aldrig som HTML).
 */
window.OrtiFraga = (function () {
  'use strict';
  var MAX = 8000;
  var samtal = [];          // [{fraga, svar, fel, ms}], bara så länge sidan är öppen
  var vy = null, pagar = null;

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  /** Vad som visas när det inte blev något svar. */
  function felText(status, fel) {
    if (status === 401) return 'Hjärnan känner inte igen webben längre. Koppla den igen i Valvet och kopplingar.';
    if (status === 403) return 'Webben har inte fått lov att fråga AI:n än. Det slås på en gång på Mac minin.';
    if (status === 404) return 'Hjärnan är inte uppdaterad med AI-växeln än.';
    if (status === 413) return 'Frågan är för lång. Korta ner den och försök igen.';
    if (status === 429) return 'AI:n har fullt upp just nu. Försök igen om en stund.';
    if (status === 503) return fel === 'Hjärnan svarar inte' ? 'Hjärnan på Mac minin svarar inte just nu.' : 'AI:n på Mac minin är inte igång just nu.';
    if (status === 504) return 'AI:n hann inte svara. Prova en kortare fråga.';
    return 'Något gick fel (' + status + '). Försök igen.';
  }

  /** Modellens enkla märkning: **fetstil**, rubriker och punktlistor. Allt annat visas som det är. */
  function rita(text, parent) {
    text.split('\n').forEach(function (rad) {
      var p = /^\s*[*-]\s+(.*)$/.exec(rad), h = /^#{1,6}\s+(.*)$/.exec(rad);
      var r = el('div', p ? 'fa-punkt' : 'fa-rad', parent);
      var t = p ? p[1] : h ? '**' + h[1].replace(/\*\*/g, '') + '**' : rad;
      t.split(/(\*\*[^*]+\*\*)/).forEach(function (bit) {
        var b = /^\*\*([^*]+)\*\*$/.exec(bit);
        if (b) el('b', '', r, b[1]); else if (bit) r.appendChild(document.createTextNode(bit));
      });
    });
  }

  function ritaSamtal() {
    if (!vy) return;
    vy.lista.textContent = '';
    if (!samtal.length) el('p', 'fa-tom', vy.lista, 'Skriv en fråga, till exempel: Hur länge kokar man ett löskokt ägg?');
    samtal.forEach(function (s) {
      el('div', 'fa-fraga', vy.lista, s.fraga);
      var a = el('div', 'fa-svar' + (s.fel ? ' fel' : ''), vy.lista);
      if (s.svar) {
        rita(s.svar, a);
        if (s.avkortat) el('small', '', a, 'Svaret blev för långt och klipptes av.');
        el('small', '', a, 'AI:n hemma, ' + (s.ms / 1000).toFixed(1).replace('.', ',') + ' s');
      } else a.textContent = s.fel || 'Tänker…';
    });
    vy.lista.scrollTop = vy.lista.scrollHeight;
    vy.skicka.textContent = pagar ? 'Stoppa' : 'Fråga';
  }

  function skicka() {
    if (pagar) { pagar.abort(); return; }
    var text = vy.falt.value.trim();
    if (!text) { vy.falt.focus(); return; }
    var s = {fraga: text}, start = Date.now(), stopp = new AbortController();
    samtal.push(s);
    pagar = stopp;
    vy.falt.value = '';
    ritaSamtal();
    HjarnanWebb.fragaAI(text, stopp.signal).then(function (r) {
      if (r.status === 200 && r.body && typeof r.body.svar === 'string' && r.body.svar) {
        s.svar = r.body.svar; s.avkortat = !!r.body.avkortat; s.ms = Date.now() - start;
      } else s.fel = felText(r.status, r.body && r.body.fel);
    }, function () {
      s.fel = stopp.signal.aborted ? 'Stoppad.' : 'Når inte hjärnan. Kontrollera att Tailscale är på i den här enheten.';
    }).then(function () { pagar = null; ritaSamtal(); });
  }

  function open() {
    if (vy) return;
    var fore = document.activeElement;
    var bg = el('div', 'ut-ark fa-ark', document.body), box = el('div', 'ut-box fa-box', bg);
    bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-label', 'Fråga AI:n hemma');
    var bar = el('div', 'ut-bar', box);
    el('b', '', bar, 'Fråga AI:n hemma');
    var x = el('button', 'btn', bar, 'Klar');
    x.type = 'button';
    var lista = el('div', 'fa-lista', box);
    lista.setAttribute('aria-live', 'polite');
    var form = el('form', 'fa-form', box), falt = el('textarea', '', form), knapp = el('button', 'btn fa-skicka', form, 'Fråga');
    falt.rows = 2; falt.maxLength = MAX; falt.placeholder = 'Skriv din fråga'; falt.setAttribute('aria-label', 'Din fråga');
    knapp.type = 'submit';
    el('p', 'fa-fot', box, 'Frågan går bara till Mac minin hemma och sparas inte. AI:n minns inte förra frågan och kan ha fel, så dubbelkolla sådant som är viktigt.');
    vy = {lista: lista, falt: falt, skicka: knapp};

    // Tangentbordet på iPhone täcker sidan: rutan får höjden av det som syns.
    var vv = window.visualViewport;
    function passa() { bg.style.height = vv.height + 'px'; bg.style.top = vv.offsetTop + 'px'; bg.style.bottom = 'auto'; }
    if (vv) { vv.addEventListener('resize', passa); vv.addEventListener('scroll', passa); passa(); }

    function close() {
      if (pagar) pagar.abort();
      if (vv) { vv.removeEventListener('resize', passa); vv.removeEventListener('scroll', passa); }
      document.removeEventListener('keydown', key, true);
      bg.remove(); vy = null;
      if (fore && fore.focus) fore.focus();
    }
    // Tangenterna stannar i rutan: annars styr pilarna och Enter TV-vyn bakom.
    function key(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.target === falt && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.stopPropagation(); if (!pagar) skicka(); return; }
      if (bg.contains(e.target)) e.stopPropagation();
    }
    x.onclick = close;
    bg.addEventListener('click', function (e) { if (e.target === bg) close(); });
    form.addEventListener('submit', function (e) { e.preventDefault(); skicka(); });
    document.addEventListener('keydown', key, true);

    if (!window.HjarnanWebb || !HjarnanWebb.on()) {
      falt.disabled = knapp.disabled = true;
      el('p', 'fa-tom', lista, 'Den här webbläsaren är inte kopplad till hjärnan än. Öppna Mer, sedan Valvet och kopplingar, och synka valvet.');
      x.focus();
      return;
    }
    ritaSamtal();
    falt.focus();
  }

  return {open: open};
})();
