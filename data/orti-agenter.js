/*
 * O.R.T.I. – agenterna: vem man pratar med (2026-12-15). En källa för webben (webb/agent.js) och O.R.T.I. Connect
 * (phone/connect.js), som designvärdena i data/orti-teman.js. ES5, så att allt kan läsa samma fil.
 *
 * Agenterna delar samma väg: frågan går från Connect till TV:n ({t:'orti', q, agent}), och TV:n (kontor/orti.js) låter
 * Claude svara med nyckeln som ligger där. Agenten avgör bara vem som svarar: namn, roll, systemtext (på TV:n), röst och
 * bild. Ingen agent har egna kopplingar utöver det TV:n redan har.
 *
 *   orti   O.R.T.I., Ortiz's Responsive Tactical Intelligence. Standard. Som förut.
 *   selma  SELMA: Samordning, Effektivisering, Logistik, Materialflöden och Analys. Lugn kollega för verksamhetsstöd.
 *
 * Regeln (Yuri 2026-12-15): O.R.T.I. är agenten för hemmet och S.E.L.M.A för jobbet, överallt. Agenten väljs alltså av
 * var man är (plats): Jobbet, jobbets TV och TV-gruppen KONTOR → selma; allt annat (Hemma, Garage, Nöje, hemmets TV:ar)
 * → orti. Ingen väljer agent för hand längre. platsAgent(p) ger agenten för en plats.
 *
 * Agenten som gäller just nu sparas per enhet i localStorage 'orti.agent' (rått, utan webbens förled), så att webben och Connect i samma
 * webbläsare visar samma agent. Bilderna ligger i repot (ingen extern adress): sökvägar från repots rot.
 */
(function (root) {
  'use strict';

  var KEY = 'orti.agent';
  var LISTA = [
    {id: 'orti', namn: 'O.R.T.I.', kort: 'O.R.T.I.', utlast: 'Ortiz\'s Responsive Tactical Intelligence',
      roll: 'Assistenten i kontrollrummet: tid, väder, trafik, kalender, Barça och fria frågor.',
      plats: 'Hemma', ikon: 'webb/ikoner/emblem.png', accent: '#D9A441', accent2: '#7FD3EE', tema: 'kontrollrum'},
    {id: 'selma', namn: 'S.E.L.M.A', kort: 'S.E.L.M.A', utlast: 'Samordning, Effektivisering, Logistik, Materialflöden och Analys',
      roll: 'Lugn kollega för verksamhetsstöd, logistik, materialflöden, analys och administration.',
      plats: 'Jobbet', ikon: 'webb/selma/selma-ikon-192.webp', ikonStor: 'webb/selma/selma-ikon-512.webp',
      emblem: 'webb/selma/selma-emblem.webp', ordbild: 'webb/selma/selma-ordbild.webp', reveal: 'webb/selma/selma-intro.mp4',
      accent: '#3FC48A', accent2: '#E2B866', tema: 'selma'}
  ];
  var BY = {};
  for (var i = 0; i < LISTA.length; i++) BY[LISTA[i].id] = LISTA[i];

  /** Agenten för en plats: 'jobb', 'jobbet' eller 'kontor' (TV-gruppen) → selma, allt annat → orti. */
  function platsAgent(p) { return /^(jobb|jobbet|kontor)$/.test(String(p || '')) ? 'selma' : 'orti'; }

  var lyss = [];
  function raw() {
    try { return root.WEBB_raw ? root.WEBB_raw.get(KEY) : root.localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function valt() { var v = raw(); return BY[v] ? v : 'orti'; }
  function valj(id) {
    if (!BY[id]) return;
    try { if (root.WEBB_raw) root.WEBB_raw.set(KEY, id); else root.localStorage.setItem(KEY, id); } catch (e) {}
    for (var j = 0; j < lyss.length; j++) { try { lyss[j](id); } catch (e) {} }
  }
  // En annan flik eller ram i samma webbläsare bytte agent (storage-händelsen kommer bara till de andra).
  if (root.addEventListener) root.addEventListener('storage', function (e) {
    if (e.key !== KEY) return;
    for (var j = 0; j < lyss.length; j++) { try { lyss[j](valt()); } catch (x) {} }
  });

  root.OrtiAgenter = {
    KEY: KEY,
    lista: LISTA,
    hamta: function (id) { return BY[id] || BY.orti; },
    finns: function (id) { return !!BY[id]; },
    standard: 'orti',
    valt: valt,
    valj: valj,
    platsAgent: platsAgent,
    /** Sätter agenten efter platsen (se regeln överst). */
    plats: function (p) { var id = platsAgent(p); if (id !== valt()) valj(id); return id; },
    /** f(id) när agenten byts, här eller i en annan flik i samma webbläsare. */
    on: function (f) { lyss.push(f); }
  };
})(typeof window !== 'undefined' ? window : this);
