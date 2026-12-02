/**
 * Kodlåset på jobbets TV (2026-12-03, docs/plan-kodlas.md). I Off Duty (lagen.js: före och efter arbetsdagen, lediga
 * dagar, eller valt för hand) frågar TV:n efter Yuris kod när någon trycker på fjärrkontrollen; utan rätt kod händer
 * inget annat (Command Center ligger kvar).
 *
 *  - Koden är en knappföljd, 4–8 tryck av upp, ner, vänster, höger och OK (stickans fjärr har inga siffror). Den väljs
 *    i O.R.T.I. Connect (Office → Schemaläggning → Kodlås) och sparas här bara som SHA-256 med salt (fmtv.office.lock).
 *  - Rätt kod: upplåst tills TV:n stått orörd i lock.idle minuter (5), sedan låst igen så länge Off Duty gäller.
 *  - Fel kod tre gånger: paus 30 s, 2 min och sedan 10 min. Försöken loggas (tid och antal fel) och går till mobilen.
 *  - Mobilens fjärr (koppla.js märker sina tryck med fromPhone) går alltid igenom: Yuri styr hemifrån.
 *  - Jobbappen 1.13.0+ (HomeKeyService, FMTVAndroid.setLock): medan låset är på stoppas Hem, Google TV, appknapparna och
 *    inställningarna, och en annan app som ändå öppnas byts mot Kontor. Äldre jobbapp: låset gäller i Free My TV.
 *
 * ES5. Kodlas.state() går in i Office.snapshot() (mobilen); Office.emit('lock') när något har hänt.
 */
var Kodlas = (function () {
  'use strict';

  var STORE = 'fmtv.office.lock';
  var KEYS = {38: 'U', 40: 'D', 37: 'L', 39: 'R', 13: 'O'};
  var PAUSES = [30, 120, 600];   // sekunder efter var tredje fel kod i följd

  var st = {};
  try { st = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { st = {}; }
  if (!st.log) st.log = [];
  function save() { try { localStorage.setItem(STORE, JSON.stringify(st)); } catch (e) {} }

  var unlocked = false, lastKey = 0, entry = [], box = null, hideT = 0, lastLocked = null, msg = '';

  // MARK: - SHA-256 (ES5; koden och saltet är bara ASCII)

  var K256 = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
    0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
    0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70,
    0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  function sha256(s) {
    var b = [], i, j;
    for (i = 0; i < s.length; i++) b.push(s.charCodeAt(i) & 0xff);
    var bits = b.length * 8;
    b.push(0x80);
    while (b.length % 64 !== 56) b.push(0);
    for (i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (bits >>> (i * 8)) & 0xff);
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = [];
    function rr(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (i = 0; i < b.length; i += 64) {
      for (j = 0; j < 16; j++) w[j] = (b[i + j * 4] << 24) | (b[i + j * 4 + 1] << 16) | (b[i + j * 4 + 2] << 8) | b[i + j * 4 + 3];
      for (j = 16; j < 64; j++) {
        var s0 = rr(w[j - 15], 7) ^ rr(w[j - 15], 18) ^ (w[j - 15] >>> 3), s1 = rr(w[j - 2], 17) ^ rr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
      }
      var a = H[0], c1 = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (j = 0; j < 64; j++) {
        var t1 = (h + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K256[j] + w[j]) | 0;
        var t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & c1) ^ (a & c) ^ (c1 & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = c1; c1 = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + c1) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var out = '';
    for (i = 0; i < 8; i++) out += ('00000000' + (H[i] >>> 0).toString(16)).slice(-8);
    return out;
  }

  // MARK: - Läget

  function now() { return Date.now(); }
  function idleMs() { var m = window.Office ? Office.get('lock.idle') : 5; return (typeof m === 'number' && m >= 1 ? m : 5) * 60000; }
  /** Låset gäller: på, en kod vald, Office på och Off Duty (schemat eller för hand). */
  function active() {
    return !!(st.hash && window.Office && Office.enabled() && Office.get('lock.on') !== false && window.Lagen && Lagen.current().mode === 'off');
  }
  function locked() {
    if (!active()) { unlocked = false; return false; }
    if (unlocked && now() - lastKey < idleMs()) return false;
    unlocked = false;
    return true;
  }
  function pausedFor() { return Math.max(0, Math.ceil(((st.pauseUntil || 0) - now()) / 1000)); }

  /** Jobbappen (HomeKeyService) får veta om låset; den släpper själv om den inte hört något på två minuter. */
  function bridge(on) {
    try { if (window.FMTVAndroid && FMTVAndroid.setLock) FMTVAndroid.setLock(!!on); } catch (e) {}
  }
  function check() {
    var l = locked();
    if (l !== lastLocked) {
      lastLocked = l;
      if (!l) hide();
      if (window.Office) Office.emit('lock');
    }
    bridge(l);
  }

  // MARK: - Skärmen

  function el(tag, cls, parent, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.appendChild(document.createTextNode(text));
    if (parent) parent.appendChild(n);
    return n;
  }
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function draw() {
    if (!box) { box = el('div', '', document.body); box.id = 'kodlas'; }
    box.innerHTML = '';
    var top = el('div', 'kl-top', box);
    el('span', 'kl-badge', top, 'O.R.T.I.');
    el('span', 'kl-name', top, 'OFF DUTY');
    var mid = el('div', 'kl-mid', box);
    el('div', 'kl-title', mid, 'ANGE KOD');
    var dots = el('div', 'kl-dots', mid), n = st.len || 4;
    for (var i = 0; i < n; i++) el('span', 'kl-dot' + (i < entry.length ? ' on' : ''), dots);
    var p = pausedFor();
    if (p) el('div', 'kl-msg bad', mid, 'För många försök · prova igen om ' + Math.floor(p / 60) + ':' + two(p % 60));
    else if (msg) el('div', 'kl-msg' + (/Fel/.test(msg) ? ' bad' : ''), mid, msg);
    el('div', 'kl-hint', box, 'Pilarna och OK · Tillbaka rensar');
    box.className = 'on';
  }
  function hide() {
    clearTimeout(hideT);
    entry = []; msg = '';
    if (box) box.className = '';
  }
  function bump() { clearTimeout(hideT); hideT = setTimeout(hide, 20000); }
  // Pausens nedräkning syns medan skärmen är uppe.
  setInterval(function () { if (box && box.className === 'on' && pausedFor() >= 0 && st.pauseUntil && st.pauseUntil > now() - 1500) draw(); }, 1000);

  // MARK: - Tangenterna

  function isBack(k) { return k === 8 || k === 27 || k === 461 || k === 10009 || (window.TV && TV.keys && k === TV.keys.back); }

  function wrong() {
    st.strikes = (st.strikes || 0) + 1;
    var last = st.log[st.log.length - 1];
    if (last && now() - last.at < 600000) { last.n++; last.at = now(); } else st.log.push({at: now(), n: 1});
    if (st.log.length > 20) st.log = st.log.slice(-20);
    if (st.strikes % 3 === 0) st.pauseUntil = now() + PAUSES[Math.min(PAUSES.length - 1, st.strikes / 3 - 1)] * 1000;
    st.seenFail = now();
    save();
    msg = 'Fel kod';
    if (window.Office) Office.emit('lock');
  }

  function press(k) {
    if (!box || box.className !== 'on') { entry = []; msg = ''; draw(); bump(); return; }   // första trycket visar bara rutan
    bump();
    if (pausedFor()) { draw(); return; }
    if (isBack(k)) { if (entry.length) { entry = []; msg = ''; draw(); } else hide(); return; }
    var c = KEYS[k];
    if (!c) return;
    msg = '';
    entry.push(c);
    if (entry.length < (st.len || 4)) { draw(); return; }
    var ok = sha256(st.salt + entry.join('')) === st.hash;
    entry = [];
    if (ok) {
      st.strikes = 0; st.pauseUntil = 0; save();
      unlocked = true; lastKey = now();
      hide();
      check();
      return;
    }
    wrong();
    draw();
  }

  function onKey(e) {
    if (e.fromPhone) return;   // mobilen (koppla.js): Yuri själv
    if (!locked()) { if (active()) lastKey = now(); return; }
    e.preventDefault();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    e.stopPropagation();
    if (e.type === 'keydown') press(e.keyCode || e.which);
  }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  window.addEventListener('keypress', onKey, true);

  setInterval(check, 5000);
  setTimeout(check, 1500);

  // MARK: - Från mobilen (koppla.js, Office → Kodlås)

  return {
    /** Ny kod: 4–8 av U, D, L, R, O. */
    setCode: function (seq) {
      seq = String(seq || '');
      if (!/^[UDLRO]{4,8}$/.test(seq)) return false;
      var salt = '';
      for (var i = 0; i < 16; i++) salt += Math.floor(Math.random() * 16).toString(16);
      st.salt = salt; st.hash = sha256(salt + seq); st.len = seq.length; st.strikes = 0; st.pauseUntil = 0; st.setAt = now();
      save();
      unlocked = false;
      check();
      if (window.Office) Office.emit('lock');
      return true;
    },
    /** Tar bort koden (låset gör inget utan kod). */
    clear: function () { st.hash = ''; st.salt = ''; st.len = 0; save(); check(); if (window.Office) Office.emit('lock'); return true; },
    lockNow: function () { unlocked = false; hide(); check(); return true; },
    unlock: function () { unlocked = true; lastKey = now(); st.strikes = 0; st.pauseUntil = 0; save(); hide(); check(); return true; },
    clearLog: function () { st.log = []; save(); if (window.Office) Office.emit('lock'); return true; },
    locked: locked,
    active: active,
    /** Till mobilen (Office.snapshot): ingen kod, bara om en finns. */
    state: function () {
      return {set: !!st.hash, len: st.len || 0, active: active(), locked: locked(), pause: pausedFor(), log: st.log.slice(-10),
        until: unlocked && active() ? lastKey + idleMs() : 0, app: !!(window.FMTVAndroid && FMTVAndroid.setLock)};
    },
    _sha: sha256
  };
})();
