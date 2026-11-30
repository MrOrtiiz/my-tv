"""TV-sidan för O.R.T.I. Connect: samma ändring i tv/, kompis/ och kontor/ (search.js, koppla.js), plus tv/index.html och
kontor/orti.js. Kör från repots rot. Varje ersättning måste hitta exakt en träff."""
import sys, re, pathlib

GROUP = {'tv': 'hemma', 'kompis': 'kompis', 'kontor': 'kontor'}


def sub1(text, old, new, path):
    n = text.count(old)
    if n != 1:
        sys.exit('%s: %d träffar för %r' % (path, n, old[:70]))
    return text.replace(old, new)


def search(folder):
    p = pathlib.Path(folder) / 'search.js'
    s = p.read_text()
    s = sub1(s, "  var MODEL = 'claude-haiku-5-5';\n",
             "  var MODEL = 'claude-haiku-5-5';\n"
             "  var GROUP = '%s';   // O.R.T.I. Connect: gruppen den här mappen hör till (CLAUDE.md)\n" % GROUP[folder], p)
    # Betyget följer med titeln (visas i mobilen)
    s = sub1(s, "overview: o.overview || '', imdb:", "overview: o.overview || '', rating: +o.vote_average || 0, imdb:", p)
    # En QR-kod: sökämnet och fjärrämnet (koppla.js) i samma adress
    s = sub1(s, "  function phoneUrl() { return PHONE + '#' + topic(); }\n",
             "  function phoneUrl() { return PHONE + '#' + topic() + (window.Koppla && Koppla.ensure ? '&r=' + Koppla.ensure() : ''); }\n", p)
    # Resultaten: betyg och en kort beskrivning; fler titlar får plats (de går i delar)
    s = sub1(s, "    if (body.length > 3800 && o.t === 'res') body = JSON.stringify({t: o.t, q: o.q, say: o.say, items: (o.items || []).slice(0, 5)});\n",
             "    if (body.length > 12000 && o.t === 'res') body = JSON.stringify({t: o.t, q: o.q, say: o.say, items: (o.items || []).slice(0, 8)});\n", p)
    s = sub1(s, "      return {n: t.title, y: t.year, k: t.kind, p: t.poster, s: t.sources.map(",
             "      return {n: t.title, y: t.year, k: t.kind, p: t.poster, r: t.rating ? Math.round(t.rating * 10) / 10 : undefined,\n"
             "        o: t.overview ? String(t.overview).slice(0, 160) : undefined, s: t.sources.map(", p)
    # Livestatus, TV-inställningar och kanalerna till mobilen
    old_hello = ("    if (o.t === 'hello') { tellPhone({t: 'note', say: 'Ansluten till ' + tvName() + '.', claude: claudeOn(), plex: plexOn(), tv: tvName(), platform: TV.name}); "
                 "if (opened && panel && panel.kind === 'phone') draw(); return; }\n")
    new_hello = ("    if (o.t === 'hello') {\n"
                 "      phoneAt = Date.now();\n"
                 "      tellPhone({t: 'note', say: 'Ansluten till ' + tvName() + '.', claude: claudeOn(), plex: plexOn(), tv: tvName(), platform: TV.name,\n"
                 "        rt: window.Koppla && Koppla.ensure ? Koppla.ensure() : undefined, status: phoneStatus()});\n"
                 "      if (opened && panel && panel.kind === 'phone') draw();\n"
                 "      return;\n"
                 "    }\n"
                 "    if (o.t === 'tvprefs') { tellPhone({t: 'tvprefs', tv: tvName(), p: tvPrefs(), opts: tvOpts()}); return; }\n"
                 "    if (o.t === 'settv') { setTvPref(o.k, o.v); return; }\n")
    s = sub1(s, old_hello, new_hello, p)
    block = r'''
  // MARK: - O.R.T.I. Connect: livestatus och TV-inställningar för mobilen (phone/index.html)
  //
  // Bara det TV:n vet: utseendet, dagens tema (festive.js lägger fest-<namn> och --fa/--fb på body), v4:s nattläge, vad
  // som visas och O.R.T.I.:s läge. Skickas när mobilen hälsar och sedan bara när något ändras (en jämförelse här var
  // fjärde sekund, inga nätanrop utan ändring), och bara en halvtimme efter att mobilen senast hördes av.

  var phoneAt = 0, lastState = '';
  function phoneStatus() {
    var b = document.body, c = ' ' + b.className + ' ', m = /(^|\s)fest-([\w-]+)/.exec(b.className), st = {grp: GROUP};
    st.look = c.indexOf(' v4 ') >= 0 ? 'v4' : (typeof Prefs !== 'undefined' && Prefs.look ? Prefs.look() : '');
    if (m) { st.fest = m[2]; st.fa = b.style.getPropertyValue('--fa') || undefined; st.fb = b.style.getPropertyValue('--fb') || undefined; }
    st.night = c.indexOf(' h4-night ') >= 0;
    var saver = document.querySelector('#saver.on, #hud.on, #ambient.on, #ortisaver.on');
    st.view = (window.IPTV && IPTV.playing && IPTV.playing()) ? 'play' : saver ? 'saver' : isOpen() ? 'search' : 'home';
    if (saver && typeof Prefs !== 'undefined' && Prefs.saver) st.saver = saver.id === 'hud' ? 'hud' : Prefs.saver();
    if (window.Orti && Orti.status) { try { st.orti = Orti.status(); } catch (e) {} }
    return st;
  }
  setInterval(function () {
    if (!cfg.topic || !phoneAt || Date.now() - phoneAt > 1800000) return;
    var s = JSON.stringify(phoneStatus());
    if (s === lastState) return;
    lastState = s;
    tellPhone({t: 'state', status: JSON.parse(s)});
  }, 4000);

  // Det mobilen får ändra (System → TV-inställningar): en lista med tillåtna värden, inga nycklar.
  var TV_PREFS = {look: ['standard', 'v3', 'v4'], h4night: ['auto', 'off'], saver: ['photos', 'clock', 'orti', 'neural', 'barca', 'hud'],
    saverAfter: [2, 5, 10, 15, 30], 'o3.panels': [true, false], holidays: [true, false], theme: ['auto', 'light', 'dark'],
    dim: ['off', 'low', 'medium', 'high', 'auto'], weatherBg: [true, false], barca: [true, false]};
  function tvPrefs() {
    var saved = savedPrefs(), out = {};
    for (var k in TV_PREFS) if (TV_PREFS.hasOwnProperty(k)) {
      if (k === 'o3.panels') out[k] = Prefs.o3 ? Prefs.o3('panels', true) !== false : true;
      else if (typeof Prefs[k] === 'function') { try { out[k] = Prefs[k](); } catch (e) { out[k] = saved[k]; } }
      else if (saved.hasOwnProperty(k)) out[k] = saved[k];
    }
    return out;
  }
  function tvOpts() {
    var savers = ['photos', 'clock'];
    if (window.OrtiSaver && OrtiSaver.supported && OrtiSaver.supported()) savers.push('orti', 'neural');
    if (window.OrtiSaver && window.OrtiBarca) savers.push('barca');
    if (window.Hud) savers.push('hud');
    return {saver: savers, v4: !!window.Holo4, h4: !!window.Holo4, o3: !!window.OrtiSaver};
  }
  function setTvPref(k, v) {
    var ok = TV_PREFS.hasOwnProperty(k), allowed = ok ? TV_PREFS[k] : [];
    for (var i = 0, hit = false; i < allowed.length; i++) if (allowed[i] === v) hit = true;
    if (!ok || !hit || typeof Prefs === 'undefined') { tellPhone({t: 'note', say: 'Den inställningen kan inte ändras från mobilen.'}); return; }
    Prefs.set(k, v);
    tellPhone({t: 'note', say: 'Sparat på ' + tvName() + '. Free My TV startar om.', tv: tvName()});
    toast('Inställning från mobilen. Startar om…');
    setTimeout(function () { try { location.reload(); } catch (e) {} }, 1500);
  }

  /** Sökämnet, och att TV:n lyssnar på det (koppla.js lägger det i sin QR-kod, så att en kod räcker). */
  function ensureTopic() { var had = !!cfg.topic; topic(); if (!had || !es) listen(); return cfg.topic; }
'''
    s = sub1(s, "  // MARK: - The same settings on all the TVs\n", block.lstrip('\n') + "\n  // MARK: - The same settings on all the TVs\n", p)
    # Ett meddelande från mobilen räknas som att mobilen hörs av
    s = sub1(s, "  function fromPhone(o) {\n    if (!o || !o.t) return;\n    phoneConnected = true;\n",
             "  function fromPhone(o) {\n    if (!o || !o.t) return;\n    phoneConnected = true;\n    phoneAt = Date.now();\n", p)
    s = sub1(s, "    open: open, close: close, isOpen: isOpen, ask: ask,\n",
             "    open: open, close: close, isOpen: isOpen, ask: ask,\n"
             "    /** O.R.T.I. Connect: sökämnet (koppla.js QR-kod) och livestatusen. */\n"
             "    ensure: ensureTopic, status: phoneStatus,\n", p)
    p.write_text(s)


def koppla(folder):
    p = pathlib.Path(folder) / 'koppla.js'
    s = p.read_text()
    s = sub1(s, "  var PAGE = 'https://raw.githack.com/MrOrtiiz/my-tv/main/phone/fjarr.html';\n",
             "  // O.R.T.I. Connect: QR-koden öppnar appen (phone/index.html, fliken Kontroll) med både sökämnet och fjärrämnet.\n"
             "  var PAGE = (window.CONFIG && CONFIG.phoneUrl) || 'https://raw.githack.com/MrOrtiiz/my-tv/main/phone/index.html';\n", p)
    s = sub1(s, "  var KEYS = {left: 37, up: 38, right: 39, down: 40, ok: 13, back: 461};\n",
             "  var KEYS = {left: 37, up: 38, right: 39, down: 40, ok: 13, back: (window.TV && TV.keys && TV.keys.back) || 461};\n", p)
    s = sub1(s, "  function url() { return PAGE + '#' + topic(); }\n",
             "  function url() {\n"
             "    var st = window.Search && Search.ensure ? Search.ensure() : '';\n"
             "    return PAGE + '#' + (st ? st + '&r=' : '') + topic() + '&tab=kontroll';\n"
             "  }\n"
             "  /** Fjärrämnet, och att TV:n lyssnar på det (Sök lägger det i sin QR-kod). */\n"
             "  function ensure() { var had = !!cfg.topic; topic(); if (!had || !es) listen(); return cfg.topic; }\n"
             "  /** Till mobilen, bara när den har hörts av den senaste halvtimmen (O.R.T.I.:s läge, orti.js). */\n"
             "  function tell(o) { if (cfg.topic && lastAt && Date.now() - lastAt < 1800000) post(o); }\n", p)
    hi_old = re.search(r"      post\(\{t: 'hi', tv: tvName\(\), tmdb: !!\(window\.Data && Data\.hasKey\(\)\)(, orti: !!window\.Orti)?\}\);\n", s)
    if not hi_old:
        sys.exit('%s: hittade inte hi' % p)
    s = s.replace(hi_old.group(0),
                  "      var keys = [];\n"
                  "      for (var kk in KEYS) if (KEYS.hasOwnProperty(kk)) keys.push(kk);\n"
                  "      post({t: 'hi', tv: tvName(), tmdb: !!(window.Data && Data.hasKey()), orti: !!window.Orti, oq: !!(window.Orti && Orti.quiet), keys: keys,\n"
                  "        st: window.Search && Search.ensure ? Search.ensure() : undefined, status: window.Search && Search.status ? Search.status() : undefined});\n")
    if folder == 'kontor':
        s = sub1(s, "      Orti.ask(String(o.q || '').slice(0, 300), function (text) { post({t: 'orti', a: text}); });\n",
                 "      Orti.ask(String(o.q || '').slice(0, 300), function (text) { post({t: 'orti', a: text}); }, {quiet: o.quiet === true});\n", p)
    s = sub1(s, "  return {open: open, close: close, isOpen: function () { return opened; }};\n",
             "  return {open: open, close: close, isOpen: function () { return opened; }, ensure: ensure, tell: tell};\n", p)
    p.write_text(s)


def orti():
    p = pathlib.Path('kontor/orti.js')
    s = p.read_text()
    s = sub1(s, "  function ask(q, reply) {\n", "  function ask(q, reply, opt) {\n    var quiet = !!(opt && opt.quiet);   // O.R.T.I. Connect: svaret läses upp i mobilen\n", p)
    s = sub1(s, "    var r = function (text, lg) { say(text, {reply: reply, prio: 5, lang: lg}); };\n",
             "    var r = function (text, lg) { say(text, {reply: reply, prio: 5, lang: lg, quiet: quiet}); };\n", p)
    s = sub1(s, "      var o2 = {reply: opt.reply, prio: opt.prio, auto: opt.auto, force: opt.force, test: opt.test};\n",
             "      var o2 = {reply: opt.reply, prio: opt.prio, auto: opt.auto, force: opt.force, test: opt.test, quiet: opt.quiet};\n", p)
    s = sub1(s, "    if (opt.reply) opt.reply(text);\n    if (!on()) return false;\n",
             "    if (opt.reply) opt.reply(text);\n    if (opt.quiet) { if (!current) setStatus('redo'); return true; }   // mobilen läser upp\n    if (!on()) return false;\n", p)
    s = sub1(s, "    tag.className = 'orti-tag ' + (on() ? s : 'av');\n",
             "    tag.className = 'orti-tag ' + (on() ? s : 'av');\n"
             "    if (window.Koppla && Koppla.tell) Koppla.tell({t: 'ostate', s: s});   // O.R.T.I. Connect: samma läge i mobilen\n", p)
    s = sub1(s, "    ask: ask,\n", "    ask: ask,\n    /** O.R.T.I. Connect: läget just nu, och att ask kan svara tyst (mobilen läser upp). */\n"
             "    status: function () { return status; }, quiet: true,\n", p)
    p.write_text(s)


def tv_index():
    p = pathlib.Path('tv/index.html')
    s = p.read_text()
    s = sub1(s, '<script src="search.js"></script>\n', '<script src="search.js"></script>\n<script src="koppla.js"></script>\n', p)
    p.write_text(s)


for f in ('tv', 'kompis', 'kontor'):
    search(f)
    koppla(f)
orti()
tv_index()
print('ok')
