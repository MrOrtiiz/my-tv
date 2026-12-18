/*
 * O.R.T.I. 2.0 – Apple-stilen: text i vanlig skrift i stället för spärrade versaler (TV:arna och webben).
 *
 * Yuris regel 2026-12-05: allt ska se ut som en Apple-produkt; HUD:en stannar bara kring atomen.
 * window.ORTI_APPLE säger till holo4.js att panelernas rubriker på canvas (Cykler, Vecka, Favoriter) ritas i Apple-stil.
 * OrtiApple.label('CYKLER  ::  TID') ger 'Cykler'; 'FAVORITER  ::  15' ger 'Favoriter 15'; '0 H 00 MIN' ger '0 h 00 min'.
 * Texter i DOM som bara består av versaler skrivs om på samma sätt i de rutor som räknas upp i ZON (inte i HUD:en).
 * ES5, så att gamla TV:ar kan läsa den.
 */
var ORTI_APPLE = true;
var OrtiApple = (function () {
  'use strict';
  var EGNA = ['O.R.T.I.', 'SELMA', 'FC', 'IPTV', 'TV', 'ES', 'EN', 'SV', 'ÖVR', 'HD', 'UHD', '4K', 'SVT', 'TV4', 'HBO', 'ESPN', 'DAZN', 'NBA',
    'NHL', 'NFL', 'BBC', 'CNN', 'F1', 'UEFA', 'VAR', 'PS5', 'HDMI', 'AI', 'USB', 'GB', 'MB', 'EPG', 'M3U', 'ICA', 'SL', 'SJ'];
  var NAMN = {'BARÇA': 'Barça', 'BARCELONA': 'Barcelona', 'UPPSALA': 'Uppsala', 'LALIGA': 'LaLiga', 'SPOTIFY': 'Spotify'};

  function caps(s) { return /[A-ZÅÄÖÉÇÑ]/.test(s) && s === s.toUpperCase() && /[A-ZÅÄÖÉÇÑ]{2}/.test(s); }

  function word(w, first) {
    if (EGNA.indexOf(w) >= 0) return w;
    if (NAMN[w]) return NAMN[w];
    var l = w.toLowerCase();
    return first ? l.charAt(0).toUpperCase() + l.slice(1) : l;
  }

  /** 'SYSTEM  ::  HEMMA' → 'System', 'VECKA 49  ::  78 %' → 'Vecka 49, 78 %', 'FAVORITER  ::  15' → 'Favoriter 15'. */
  function label(s) {
    s = String(s);
    if (!caps(s)) return s;
    var parts = s.split(/\s*::\s*/), head = parts[0], rest = parts.slice(1).join(' ');
    if (rest && /^[\d\s.,%\/:–-]+$/.test(rest)) head += (/\d/.test(head) ? ', ' : ' ') + rest;
    var w = head.replace(/\s+/g, ' ').replace(/^\s|\s$/g, '').split(' ');
    for (var i = 0; i < w.length; i++) w[i] = word(w[i], i === 0);
    return w.join(' ');
  }

  // Rutorna där texten skrivs om (HUD:en kring atomen ligger på canvas och rörs inte här).
  var ZON = ['h4sys', 'h4bar', 'barca', 'wxtop', 'barcapill', 'countdown', 'trafik', 'spotify', 'kalender', 'o-agenda', 'o-mission', 'o-system', 'o-perf'];

  function walk(node) {
    if (node.nodeType === 1 && (/^(SCRIPT|STYLE|CANVAS|SVG|INPUT|TEXTAREA)$/i.test(node.nodeName) ||
        (node.classList && node.classList.contains('hcore')))) return;   // HUD-urtavlan på webben rörs inte
    if (node.nodeType === 3) {
      var t = node.nodeValue;
      if (t && caps(t)) { var n = label(t); if (n !== t) node.nodeValue = n; }
      return;
    }
    for (var c = node.firstChild; c; c = c.nextSibling) walk(c);
  }

  function inHud(n) {
    for (; n && n.nodeType !== 9; n = n.parentNode) if (n.classList && n.classList.contains('hcore')) return true;
    return false;
  }

  function watch() {
    if (!window.MutationObserver) return;
    // Webbens sidor (mobil.html, index.html) sätter ORTI_APPLE_HELA: där gäller hela sidan utom HUD-urtavlan.
    var zon = window.ORTI_APPLE_HELA ? [document.body] : ZON;
    for (var i = 0; i < zon.length; i++) {
      var el = typeof zon[i] === 'string' ? document.getElementById(zon[i]) : zon[i];
      if (!el || el.getAttribute('data-apple')) continue;
      el.setAttribute('data-apple', '1');
      walk(el);
      new MutationObserver(function (list) {
        for (var j = 0; j < list.length; j++) {
          if (inHud(list[j].target)) continue;
          if (list[j].type === 'characterData') walk(list[j].target);
          for (var k = 0; k < list[j].addedNodes.length; k++) walk(list[j].addedNodes[k]);
        }
      }).observe(el, {childList: true, subtree: true, characterData: true});
    }
  }

  // Rutorna skapas efter hand (holo4.js, office.js): leta igen några gånger i början.
  var tries = 0;
  (function again() { watch(); if (++tries < 20) setTimeout(again, 1500); })();

  return {label: label, caps: caps};
})();
