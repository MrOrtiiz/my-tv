/*
 * O.R.T.I. Hem: styrpanelen för hela huset (Home Assistant), för Paddan (plattan hemma). Laddas bara där
 * (android/padda.js); The Frame, projektorn och barnens LG har den inte, fast filen ligger i tv/.
 *
 *   koppling  Samma som Command Center Hemma: tv/hass.js med adressen och en långlivad token, skickade från
 *             O.R.T.I. Connect (System → Integrationer → Koppla Home Assistant) eller inskrivna i panelen när den
 *             inte är kopplad (connectForm). Sparas bara på plattan. Panelen håller anslutningen öppen.
 *   styrning  Lampor (av/på och ljusstyrka), media (av/på, volym, spela/pausa), dammsugare (starta, pausa, docka),
 *             fläktar och scener/skript. Hass.call(domän, tjänst, data).
 *   aldrig    Lås, larm, garage, portar och dörrar visas inte och styrs inte, inte ens via O.R.T.I. (Yuris regel).
 *   O.R.T.I.  Fältet till höger skickar texten till Home Assistants Assist (conversation/process), som går till
 *             Claude. Svaret visas i samtalet; samma samtal fortsätter tills panelen stängs.
 *   pek       Byggd för pekskärm: en tryckning på en ruta tänder/släcker, ljusstyrkan sätts där man trycker på stapeln.
 *             Tillbaka (Androids bakåtknapp) stänger panelen eller lämnar textfältet.
 *
 * HemStyr.open(), close(), isOpen(). ES5.
 */
var HemStyr = (function () {
  'use strict';

  var root = null, opened = false, built = false, convId = null, busy = false, clockTimer = 0;
  var els = {};
  var NEVER = /^(lock|alarm_control_panel)\./;
  var NEVER_CLASS = /^(garage|garage_door|door|gate)$/;
  var SHOW = /^(light|media_player|vacuum|fan|scene|script|cover)\./;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function name(s) { return (s.attributes && s.attributes.friendly_name) || s.entity_id; }
  function domain(id) { return id.split('.')[0]; }
  function allowed(s) {
    if (!s || !SHOW.test(s.entity_id) || NEVER.test(s.entity_id)) return false;
    if (s.state === 'unavailable') return false;
    if (domain(s.entity_id) === 'cover') {
      var dc = (s.attributes && s.attributes.device_class) || '';
      if (!dc || NEVER_CLASS.test(dc)) return false;   // bara gardiner, persienner och markiser
    }
    return true;
  }
  function byName(a, b) { return name(a).localeCompare(name(b), 'sv'); }
  function pct(s) { var b = s.attributes && s.attributes.brightness; return b ? Math.round(b / 2.55) : 0; }
  function call(d, svc, data) { if (window.Hass) Hass.call(d, svc, data); }

  var STATE_SV = {on: 'På', off: 'Av', playing: 'Spelar', paused: 'Pausad', idle: 'Väntar', standby: 'Vilar',
    docked: 'Dockad', cleaning: 'Städar', returning: 'På väg hem', error: 'Fel', unknown: '–', open: 'Öppen', closed: 'Stängd'};
  function sv(state) { return STATE_SV[state] || state; }

  // MARK: - Bygga

  function build() {
    if (built) return;
    built = true;
    root = el('div', 'hemstyr');
    root.id = 'hemstyr';

    var top = el('div', 'hs-top');
    var brand = el('div', 'hs-brand');
    brand.appendChild(el('span', 'hs-dot'));
    brand.appendChild(el('span', 'hs-title', 'O.R.T.I. HEM'));
    els.status = el('span', 'hs-status', '');
    brand.appendChild(els.status);
    top.appendChild(brand);
    els.clock = el('div', 'hs-clock', '');
    top.appendChild(els.clock);
    var acts = el('div', 'hs-acts');
    acts.appendChild(button('hs-btn', 'Släck allt', function () {
      var list = window.Hass ? Hass.all() : [];
      for (var i = 0; i < list.length; i++) if (domain(list[i].entity_id) === 'light' && list[i].state === 'on' && allowed(list[i])) call('light', 'turn_off', {entity_id: list[i].entity_id});
    }));
    acts.appendChild(button('hs-btn hs-tv', 'My TV ›', close));
    top.appendChild(acts);
    root.appendChild(top);

    var body = el('div', 'hs-body');
    els.grid = el('div', 'hs-grid');
    body.appendChild(els.grid);

    var chat = el('div', 'hs-chat');
    chat.appendChild(el('div', 'hs-head', 'O.R.T.I.'));
    els.log = el('div', 'hs-log');
    say('orti', 'Hej! Säg vad du vill göra i huset, till exempel "tänd köksbänken" eller "starta dammsugaren".');
    chat.appendChild(els.log);
    var form = el('div', 'hs-form');
    els.input = el('input', 'hs-input');
    els.input.type = 'text';
    els.input.placeholder = 'Skriv till O.R.T.I. …';
    els.input.setAttribute('enterkeyhint', 'send');
    els.input.onkeydown = function (e) { if (e.keyCode === 13) { e.preventDefault(); send(); } };
    form.appendChild(els.input);
    form.appendChild(button('hs-send', 'Skicka', send));
    chat.appendChild(form);
    body.appendChild(chat);
    root.appendChild(body);

    // Tangenterna i panelen (textfältet) ska inte nå hemskärmen (home.js lyssnar på document).
    root.addEventListener('keydown', function (e) { e.stopPropagation(); }, false);
    root.addEventListener('keyup', function (e) { e.stopPropagation(); }, false);
    document.body.appendChild(root);
    if (window.Hass) Hass.onChange(function () { if (opened) render(); });
  }

  function button(cls, text, fn) {
    var b = el('div', cls, text);
    b.setAttribute('role', 'button');
    b.onclick = function (e) { if (e) e.stopPropagation(); fn(); };
    return b;
  }

  // MARK: - Rutorna

  function render() {
    if (!root) return;
    var st = window.Hass ? Hass.status() : 'off';
    els.status.textContent = st === 'ok' ? 'KOPPLAD' : st === 'connecting' ? 'ANSLUTER …' : st === 'auth' ? 'FEL TOKEN'
      : st === 'error' ? 'INGEN KONTAKT' : 'INTE KOPPLAD';
    els.status.className = 'hs-status ' + (st === 'ok' ? 'ok' : 'bad');
    var g = els.grid;
    while (g.firstChild) g.removeChild(g.firstChild);
    if (st !== 'ok') {
      var info = el('div', 'hs-empty');
      info.appendChild(el('div', 'hs-empty-big', st === 'connecting' ? 'Ansluter till Home Assistant …'
        : st === 'auth' ? 'Fel token – skapa en ny och koppla igen' : 'Home Assistant är inte kopplad'));
      if (st === 'connecting') info.appendChild(el('div', 'hs-empty-small', window.Hass ? Hass.url() : ''));
      else info.appendChild(connectForm());
      g.appendChild(info);
      return;
    }
    var all = Hass.all(), groups = {light: [], media_player: [], vacuum: [], fan: [], cover: [], scene: []};
    for (var i = 0; i < all.length; i++) {
      if (!allowed(all[i])) continue;
      var d = domain(all[i].entity_id);
      if (d === 'script') d = 'scene';
      if (groups[d]) groups[d].push(all[i]);
    }
    section('Belysning', groups.light.sort(byName), lightTile);
    section('Media', groups.media_player.sort(byName), mediaTile);
    section('Städning', groups.vacuum.sort(byName), vacuumTile);
    section('Fläktar', groups.fan.sort(byName), fanTile);
    section('Gardiner', groups.cover.sort(byName), coverTile);
    section('Scener', groups.scene.sort(byName), sceneTile);
  }

  /**
   * Koppla direkt på plattan (i stället för O.R.T.I. Connect): adressen och en långlivad token, som skrivs in här och
   * sparas bara på plattan (Prefs 'hass.url', 'hass.token'), som när Connect skickar dem.
   */
  function connectForm() {
    var f = el('div', 'hs-connect');
    f.appendChild(el('div', 'hs-empty-small', 'Skapa en token i Home Assistant: ditt namn → Säkerhet → Långlivade åtkomsttokens → Skapa token. Klistra in den här.'));
    var url = el('input', 'hs-field');
    url.type = 'text';
    url.value = (window.Hass && Hass.url()) || 'http://192.168.86.44';
    url.placeholder = 'Adress, t.ex. http://192.168.86.44';
    var tok = el('input', 'hs-field');
    tok.type = 'password';
    tok.placeholder = 'Långlivad token';
    tok.setAttribute('autocomplete', 'off');
    f.appendChild(url);
    f.appendChild(tok);
    var note = el('div', 'hs-note', '');
    f.appendChild(button('hs-btn hs-tv hs-go', 'Koppla', function () {
      var u = (url.value || '').trim().replace(/\/+$/, ''), t = (tok.value || '').trim();
      if (!/^https?:\/\//.test(u)) { note.textContent = 'Adressen ska börja med http:// eller https://'; return; }
      if (t.length < 20) { note.textContent = 'Klistra in hela token'; return; }
      if (typeof Prefs === 'undefined') return;
      Prefs.set('hass.url', u);
      Prefs.set('hass.token', t);
      tok.value = '';
      note.textContent = 'Ansluter …';
      if (window.Hass) { Hass.reconnect(); Hass.start(); }
      setTimeout(render, 300);
    }));
    f.appendChild(note);
    return f;
  }

  function section(title, list, make) {
    if (!list.length) return;
    els.grid.appendChild(el('div', 'hs-sec', title.toUpperCase()));
    var row = el('div', 'hs-row');
    for (var i = 0; i < list.length; i++) row.appendChild(make(list[i]));
    els.grid.appendChild(row);
  }

  function tile(s, on, sub) {
    var t = el('div', 'hs-tile' + (on ? ' on' : ''));
    t.appendChild(el('div', 'hs-name', name(s)));
    t.appendChild(el('div', 'hs-sub', sub));
    return t;
  }

  function lightTile(s) {
    var on = s.state === 'on', p = pct(s);
    var t = tile(s, on, on ? (p ? p + ' %' : 'På') : 'Av');
    t.onclick = function () { call('light', 'toggle', {entity_id: s.entity_id}); };
    var modes = s.attributes && s.attributes.supported_color_modes;
    var dims = !modes || !(modes.length === 1 && modes[0] === 'onoff');
    if (dims) {
      var bar = el('div', 'hs-bar'), fill = el('div', 'hs-fill');
      fill.style.width = (on ? p : 0) + '%';
      bar.appendChild(fill);
      bar.onclick = function (e) {
        e.stopPropagation();
        var r = bar.getBoundingClientRect(), x = (e.clientX - r.left) / (r.width || 1);
        var v = Math.max(5, Math.min(100, Math.round(x * 100 / 5) * 5));
        fill.style.width = v + '%';
        call('light', 'turn_on', {entity_id: s.entity_id, brightness_pct: v});
      };
      t.appendChild(bar);
    }
    return t;
  }

  function mediaTile(s) {
    var a = s.attributes || {}, off = s.state === 'off' || s.state === 'standby';
    var what = a.media_title ? (a.media_artist ? a.media_artist + ' – ' : '') + a.media_title : (a.app_name || sv(s.state));
    var t = tile(s, !off, what);
    var ctl = el('div', 'hs-ctl');
    ctl.appendChild(button('hs-k', '⏻', function () { call('media_player', off ? 'turn_on' : 'turn_off', {entity_id: s.entity_id}); }));
    if (!off) {
      ctl.appendChild(button('hs-k', '−', function () { call('media_player', 'volume_down', {entity_id: s.entity_id}); }));
      ctl.appendChild(button('hs-k', '+', function () { call('media_player', 'volume_up', {entity_id: s.entity_id}); }));
      ctl.appendChild(button('hs-k', '⏯', function () { call('media_player', 'media_play_pause', {entity_id: s.entity_id}); }));
    }
    t.appendChild(ctl);
    return t;
  }

  function vacuumTile(s) {
    var busyNow = s.state === 'cleaning' || s.state === 'returning';
    var t = tile(s, busyNow, sv(s.state) + (s.attributes && s.attributes.battery_level ? ' · ' + s.attributes.battery_level + ' %' : ''));
    var ctl = el('div', 'hs-ctl');
    ctl.appendChild(button('hs-k wide', s.state === 'cleaning' ? 'Pausa' : 'Starta', function () {
      call('vacuum', s.state === 'cleaning' ? 'pause' : 'start', {entity_id: s.entity_id});
    }));
    ctl.appendChild(button('hs-k wide', 'Docka', function () { call('vacuum', 'return_to_base', {entity_id: s.entity_id}); }));
    t.appendChild(ctl);
    return t;
  }

  function fanTile(s) {
    var t = tile(s, s.state === 'on', sv(s.state));
    t.onclick = function () { call('fan', 'toggle', {entity_id: s.entity_id}); };
    return t;
  }

  function coverTile(s) {
    var t = tile(s, s.state === 'open', sv(s.state));
    var ctl = el('div', 'hs-ctl');
    ctl.appendChild(button('hs-k wide', 'Upp', function () { call('cover', 'open_cover', {entity_id: s.entity_id}); }));
    ctl.appendChild(button('hs-k wide', 'Ner', function () { call('cover', 'close_cover', {entity_id: s.entity_id}); }));
    t.appendChild(ctl);
    return t;
  }

  function sceneTile(s) {
    var t = tile(s, false, domain(s.entity_id) === 'script' ? 'Skript' : 'Scen');
    t.onclick = function () {
      var d = domain(s.entity_id);
      call(d, 'turn_on', {entity_id: s.entity_id});
    };
    return t;
  }

  // MARK: - O.R.T.I. (Assist → Claude)

  function say(who, text) {
    var m = el('div', 'hs-msg ' + who, text);
    els.log.appendChild(m);
    while (els.log.childNodes.length > 40) els.log.removeChild(els.log.firstChild);
    els.log.scrollTop = els.log.scrollHeight;
    return m;
  }

  function send() {
    var text = (els.input.value || '').trim();
    if (!text || busy) return;
    els.input.value = '';
    say('me', text);
    if (!window.Hass || Hass.status() !== 'ok') { say('orti bad', 'Home Assistant är inte kopplad än.'); return; }
    busy = true;
    var wait = say('orti wait', '…');
    var msg = {type: 'conversation/process', text: text, language: 'sv'};
    if (convId) msg.conversation_id = convId;
    Hass.request(msg, function (err, res) {
      busy = false;
      if (wait.parentNode) wait.parentNode.removeChild(wait);
      if (err) { say('orti bad', 'Det gick inte: ' + err); return; }
      if (res && res.conversation_id) convId = res.conversation_id;
      var sp = res && res.response && res.response.speech && res.response.speech.plain && res.response.speech.plain.speech;
      say('orti', sp || 'Klart.');
    });
  }

  // MARK: - Öppna och stänga

  function tick() {
    var d = new Date(), h = d.getHours(), m = d.getMinutes();
    if (els.clock) els.clock.textContent = (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
    // Command Center (hemcc.js) stänger anslutningen två minuter efter att den döljs: panelen håller den öppen.
    if (opened && window.Hass) Hass.start();
  }

  function open() {
    build();
    opened = true;
    convId = null;
    root.className = 'hemstyr on';
    if (window.Hass) Hass.start();
    tick();
    clearInterval(clockTimer);
    clockTimer = setInterval(tick, 10000);
    render();
  }

  function close() {
    if (!root) return;
    opened = false;
    root.className = 'hemstyr';
    clearInterval(clockTimer);
    try { els.input.blur(); } catch (e) {}
  }

  // Tillbaka (Androids bakåtknapp: 461, Esc): lämnar textfältet, annars stänger panelen.
  window.addEventListener('keydown', function (e) {
    if (!opened) return;
    var k = e.keyCode;
    if (k === 461 || k === 10009 || k === 27 || (window.TV && TV.keys && k === TV.keys.back)) {
      e.preventDefault();
      e.stopPropagation();
      if (document.activeElement === els.input) els.input.blur(); else close();
    }
  }, true);

  return {open: open, close: close, isOpen: function () { return opened; }};
})();
