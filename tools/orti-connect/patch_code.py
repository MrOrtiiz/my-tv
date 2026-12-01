"""Kopplingskoden på alla TV:ar (Yuris val 2026-12-01: "Alla TV:ar"): fönstret Mobilen (koppla.js) och Sök → Koppla
mobilen (search.js) i tv/, kontor/ och kompis/. Kör från repots rot."""
import pathlib, sys, re

BLOCK = r"""  // MARK: - Kopplingskoden (O.R.T.I. Connect)
  //
  // 8 tecken (utan I, L, O, 0 och 1) som skrivs in i O.R.T.I. Connect i stället för att skanna QR-koden. TV:n lyssnar på
  // fmtv-p-<kod>-tv bara medan fönstret Mobilen eller Sök → Koppla mobilen visar koden (högst 15 minuter), svarar en gång
  // med sina ämnen på fmtv-p-<kod>-ph (cache=no) och byter sedan kod.

  var CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var code = '', codeEs = null, codeAt = 0, paired = false, owners = {};

  function newCode() {
    var b = null, out = '';
    try { b = new Uint8Array(8); window.crypto.getRandomValues(b); } catch (e) { b = null; }
    for (var i = 0; i < 8; i++) out += CODE_ABC.charAt((b ? b[i] : Math.floor(Math.random() * 256)) % CODE_ABC.length);
    return out;
  }
  function codeText() { return code ? code.slice(0, 4) + '-' + code.slice(4) : ''; }
  /** Sökämnet (search.js) när det finns, så att mobilen får både sök och fjärr. */
  function searchTopic() {
    if (window.Search && Search.ensure) return Search.ensure();
    try { var s = JSON.parse(localStorage.getItem('fmtv.search') || '{}'); return /^fmtv-[A-Za-z0-9]{10,}$/.test(s.topic || '') ? s.topic : undefined; } catch (e) { return undefined; }
  }
  function remoteTopic() { var had = !!cfg.topic; topic(); if (!had || !es) listen(); return cfg.topic; }
  function notify() {
    for (var k in owners) if (owners.hasOwnProperty(k) && typeof owners[k] === 'function') { try { owners[k](); } catch (e) {} }
  }

  function codeListen() {
    codeStop();
    if (!window.EventSource) return;
    code = newCode(); codeAt = Date.now();
    var mine = code;
    codeEs = new EventSource(RELAY + 'fmtv-p-' + mine + '-tv/sse');
    codeEs.onmessage = function (e) {
      var m = null, o = null;
      try { m = JSON.parse(e.data); } catch (x) { return; }
      if (!m || m.event !== 'message' || mine !== code) return;
      if (m.time && Date.now() / 1000 - m.time > 120) return;
      if (Date.now() - codeAt > 900000) { codeStop(); notify(); return; }
      try { o = JSON.parse(m.message); } catch (x) { return; }
      if (!o || o.t !== 'pair') return;
      var x = new XMLHttpRequest();
      x.open('POST', RELAY + 'fmtv-p-' + mine + '-ph?cache=no', true);
      x.timeout = 10000;
      x.send(JSON.stringify({t: 'paired', tv: tvName(), r: remoteTopic(), s: searchTopic()}));
      paired = true;
      toast('Mobilen är kopplad.');
      codeListen();   // en kod används bara en gång
      notify();
    };
  }
  function codeStop() {
    if (codeEs) { try { codeEs.close(); } catch (e) {} }
    codeEs = null; code = '';
  }
  /** Koden medan ett fönster visar den: who = 'koppla' eller 'search', onChange ritar om det fönstret. */
  function pairStart(who, onChange) { owners[who] = onChange || true; if (!codeEs) codeListen(); return codeText(); }
  function pairStop(who) {
    delete owners[who];
    for (var k in owners) if (owners.hasOwnProperty(k)) return;
    codeStop();
  }

"""

DRAW_NEW = """    var t = el('div', 'kp-text', box);
    el('div', 'kp-step', t, '1. Öppna kameran på mobilen och rikta den mot QR-koden.');
    el('div', 'kp-step', t, '2. Tryck på länken: O.R.T.I. Connect öppnas och styr ' + tvName() + '.');
    if (code) {
      el('div', 'kp-step', t, 'Eller skriv kopplingskoden i O.R.T.I. Connect:');
      el('div', 'kp-code', t, codeText());
    }
    el('div', 'kp-state' + (connected || paired ? ' on' : ''), t, paired ? '● Mobilen är kopplad' : connected ? '● Mobilen är ansluten' : '○ Väntar på mobilen…');
    el('div', 'kp-hint', box, 'Ingen app behövs. Koden gäller bara medan fönstret är öppet. Tillbaka stänger.');
"""
DRAW_OLD = """    var t = el('div', 'kp-text', box);
    el('div', 'kp-step', t, '1. Öppna kameran på mobilen (iPhone eller Android).');
    el('div', 'kp-step', t, '2. Rikta den mot koden och tryck på länken.');
    el('div', 'kp-step', t, '3. Styr projektorn, skriv text eller spara TMDB-nyckeln från mobilen.');
    el('div', 'kp-state' + (connected ? ' on' : ''), t, connected ? '● Mobilen är ansluten' : '○ Väntar på mobilen…');
    el('div', 'kp-hint', box, 'Ingen app behövs. Tillbaka stänger.');
"""
OPEN_NEW = """  function open() {
    listen();
    paired = false;
    pairStart('koppla', function () { if (opened) draw(); });
    draw();"""
CLOSE_NEW = """  function close() {
    opened = false;
    pairStop('koppla');"""


def sub1(s, old, new, path):
    if s.count(old) != 1:
        sys.exit('%s: %d träffar för %r' % (path, s.count(old), old[:70]))
    return s.replace(old, new)


def koppla(folder):
    p = pathlib.Path(folder) / 'koppla.js'
    s = p.read_text()
    if folder == 'tv':
        a = s.index('  // MARK: - Kopplingskoden (O.R.T.I. Connect)\n')
        b = s.index('  // MARK: - Fönstret med QR-koden\n')
        s = s[:a] + BLOCK + s[b:]
        s = sub1(s, """  function open() {
    listen();
    paired = false;
    codeListen();
    draw();""", OPEN_NEW, p)
        s = sub1(s, """  function close() {
    opened = false;
    codeStop();""", CLOSE_NEW, p)
    else:
        s = sub1(s, '  function draw() {\n', BLOCK + '  function draw() {\n', p)
        s = sub1(s, DRAW_OLD, DRAW_NEW, p)
        s = sub1(s, """  function open() {
    listen();
    draw();""", OPEN_NEW, p)
        s = sub1(s, """  function close() {
    opened = false;""", CLOSE_NEW, p)
    s = re.sub(r"  return \{open: open, close: close, isOpen: function \(\) \{ return opened; \}(.*?)\};\n",
               lambda m: "  return {open: open, close: close, isOpen: function () { return opened; }" + m.group(1)
               + ",\n    /** Kopplingskoden (O.R.T.I. Connect): search.js visar den också under Sök → Koppla mobilen. */\n"
               + "    pairStart: pairStart, pairStop: pairStop};\n", s, count=1)
    if 'pairStart: pairStart' not in s:
        sys.exit('%s: return' % p)
    p.write_text(s)
    c = pathlib.Path(folder) / 'koppla.css'
    cs = c.read_text()
    if 'kp-code' not in cs:
        cs = cs.replace(".koppla .kp-box { position: absolute; left: 50%; top: 50%; width: 1080px; margin-left: -540px; margin-top: -300px; height: 600px;",
                        ".koppla .kp-box { position: absolute; left: 50%; top: 50%; width: 1180px; margin-left: -590px; margin-top: -340px; height: 680px;")
        cs += """/* Kopplingskoden (O.R.T.I. Connect): stor och lätt att läsa av från soffan */
.koppla .kp-code { margin: -10px 0 0; font-size: 64px; font-weight: 700; letter-spacing: 10px; color: #5FE6EB; font-variant-numeric: tabular-nums; }
"""
        c.write_text(cs)


def search(folder):
    p = pathlib.Path(folder) / 'search.js'
    s = p.read_text()
    s = sub1(s, """  function draw() {
    if (!box || !opened) return;
""", """  function draw() {
    if (!box || !opened) return;
    // Kopplingskoden (koppla.js) bara medan Koppla mobilen visas
    if (!(panel && panel.kind === 'phone') && window.Koppla && Koppla.pairStop) Koppla.pairStop('search');
""", p)
    old = "      el('div', 'ptext', b, 'Skanna med mobilens kamera och lägg sidan på hemskärmen."
    i = s.index(old)
    j = s.index('\n', i) + 1
    line = s[i:j]
    s = s[:i] + """      var pcode = window.Koppla && Koppla.pairStart ? Koppla.pairStart('search', function () { if (opened && panel && panel.kind === 'phone') draw(); }) : '';
      if (pcode) {
        el('div', 'ptext', b, 'Eller skriv kopplingskoden i O.R.T.I. Connect:');
        el('div', 'code pair', b, pcode);
      }
""" + line + s[j:]
    s = sub1(s, """  function close() {
    if (!opened) return;
    opened = false;
""", """  function close() {
    if (!opened) return;
    opened = false;
    if (window.Koppla && Koppla.pairStop) Koppla.pairStop('search');
""", p)
    p.write_text(s)


for f in ('tv', 'kontor', 'kompis'):
    koppla(f)
    search(f)
print('ok')
