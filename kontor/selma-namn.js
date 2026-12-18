/*
 * Jobbets TV heter S.E.L.M.A (Yuri 2026-12-15: "allt på stickan ska nu heta SELMA istället för ORTI, i command center ska
 * selma chippet vara istället för ORTI"). Bara kontor/; hemma-TV:arna och kompisens projektor heter fortfarande O.R.T.I.
 *
 * I stället för att skriva om hundratals rader byts namnet där det visas:
 *  - text i sidan (textnoder och alt/aria-label/title), också det som ritas senare (MutationObserver);
 *  - text som ritas på canvas (fillText/strokeText): kontrollrummets ringar, Command Center, skärmsläckarna;
 *  - O.R.T.I.:s emblem (orti-emblem.png) → SELMA:s emblem (selma/selma-mitt.webp).
 * Rösten och Claude-svaren heter SELMA i kontor/orti.js (NAME). Koden, nycklar och inställningar är orörda.
 * ES5. Laddas först i <head>, före allt som ritar.
 */
var SelmaNamn = (function () {
  'use strict';
  var UT = 'Samordning, Effektivisering, Logistik, Materialflöden och Analys';
  var IKON = 'selma/selma-mitt.webp';   // emblemet utan runor, genomskinlig bakgrund
  var RE = [
    [/ORTIZ'S RESPONSIVE TACTICAL INTELLIGENCE/g, UT.toUpperCase()],
    [/Ortiz's [Rr]esponsive [Tt]actical [Ii]ntelligence/g, UT],
    [/O\.R\.T\.I\.?/g, 'S.E.L.M.A'],
    [/\bORTI\b/g, 'S.E.L.M.A'],
    [/\bOrti\b/g, 'S.E.L.M.A'],
    [/\bSELMA\b/g, 'S.E.L.M.A'],
    [/\bSelma\b/g, 'S.E.L.M.A']   // Yuri 2026-12-15: "S.E.L.M.A ska det stå"
  ];
  var TEST = /O\.R\.T\.I|ORTI\b|Orti\b|ORTIZ'S|Ortiz's|\bSELMA\b|\bSelma\b/;
  var TAL = /O\.R\.T\.I\.?|S\.E\.L\.M\.A\.?|\bORTI\b|\bOrti\b|\bSELMA\b/g;

  function byt(s) {
    if (typeof s !== 'string' || !TEST.test(s)) return s;
    for (var i = 0; i < RE.length; i++) s = s.replace(RE[i][0], RE[i][1]);
    return s;
  }
  /** Det som sägs: "Selma", så att rösten inte bokstaverar S.E.L.M.A. */
  function tal(s) { return typeof s === 'string' ? s.replace(TAL, 'Selma') : s; }

  // Canvas: allt som ritas som text
  try {
    var P = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
    if (P && P.fillText && !P.fillText._selma) {
      var f = P.fillText, st = P.strokeText, mt = P.measureText;
      P.fillText = function (t) { arguments[0] = byt(t); return f.apply(this, arguments); };
      P.strokeText = function (t) { arguments[0] = byt(t); return st.apply(this, arguments); };
      P.measureText = function (t) { arguments[0] = byt(t); return mt.apply(this, arguments); };
      P.fillText._selma = true;
    }
  } catch (e) {}

  // Sidan: text, attribut och emblemet
  var ATTR = ['alt', 'aria-label', 'title', 'placeholder'];
  function img(el) {
    var s = el.getAttribute && el.getAttribute('src');
    if (s && /(^|\/)orti-emblem\.png(\?|$)/.test(s)) el.setAttribute('src', IKON);
  }
  function el1(el) {
    if (el.nodeType !== 1) return;
    for (var i = 0; i < ATTR.length; i++) {
      var v = el.getAttribute(ATTR[i]);
      if (v && TEST.test(v)) el.setAttribute(ATTR[i], byt(v));
    }
    if (el.tagName === 'IMG') img(el);
  }
  function walk(n) {
    if (!n) return;
    if (n.nodeType === 3) { if (TEST.test(n.nodeValue)) n.nodeValue = byt(n.nodeValue); return; }
    if (n.nodeType !== 1 || n.tagName === 'SCRIPT' || n.tagName === 'STYLE') return;
    el1(n);
    for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
  }
  function titel() { if (TEST.test(document.title)) document.title = byt(document.title); }

  function start() {
    walk(document.body);
    titel();
    if (!window.MutationObserver) { setInterval(function () { walk(document.body); }, 3000); return; }
    new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (m.type === 'characterData') { if (TEST.test(m.target.nodeValue)) m.target.nodeValue = byt(m.target.nodeValue); }
        else if (m.type === 'attributes') el1(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
      }
      titel();
    }).observe(document.documentElement, {childList: true, subtree: true, characterData: true, attributes: true,
      attributeFilter: ['alt', 'aria-label', 'title', 'placeholder', 'src']});
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);

  return {byt: byt, tal: tal, ikon: IKON, utlast: UT};
})();
