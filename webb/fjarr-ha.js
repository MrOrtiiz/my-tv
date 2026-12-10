/**
 * Fjärrkontrollen i mobilvyn (2026-12-10): TV:arna hemma via Home Assistant, som en riktig fjärr.
 *
 * Hem → Fjärr (och Mer → Fjärrkontroll). TV:arna hittas själva i Home Assistant (entitetsregistret): Samsung
 * (samsungtv: The Frame, Freestyle-projektorn), LG (webostv: barnens LG) och Android TV (androidtv_remote). Knapparna:
 * på/av, pilar och OK (håll in för att upprepa), tillbaka, hem, meny, volym, ljud av, kanal, spela/paus, källa,
 * och TV:ns källor och appar (source_list → media_player.select_source).
 *
 *   Samsung      remote.send_command  KEY_UP, KEY_ENTER, KEY_RETURN, KEY_HOME, KEY_VOLUP …  (remote.* på samma enhet)
 *   LG webOS     webostv.button       UP, ENTER, BACK, HOME, VOLUMEUP, INPUT_HUB …
 *   Android TV   remote.send_command  DPAD_UP, DPAD_CENTER, BACK, HOME, VOLUME_UP …
 *   Övriga       media_player.*       bara på/av, volym, ljud av, spela/paus och källor
 *
 * Home Assistant nås som Hej ORTI (hejorti.js): adressen utifrån (Nabu Casa, hemma.hass.fjarr) och token
 * (hemma.hass.token) från valvet, över WebSocket. Fungerar därför även utanför huset. Vald TV: webb.fjarr.
 */
var FjarrHA = (function () {
  'use strict';
  var LS = window.localStorage, KEY = 'webb.fjarr', HASSK = 'webb.valv.hass';
  function read(k, d) { try { var v = JSON.parse(LS.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var KIND = {samsungtv: 'sam', webostv: 'lg', androidtv_remote: 'atv'};
  var KEYS = {
    sam: {up: 'KEY_UP', down: 'KEY_DOWN', left: 'KEY_LEFT', right: 'KEY_RIGHT', ok: 'KEY_ENTER', back: 'KEY_RETURN', home: 'KEY_HOME',
      menu: 'KEY_MENU', volup: 'KEY_VOLUP', voldown: 'KEY_VOLDOWN', mute: 'KEY_MUTE', chup: 'KEY_CHUP', chdown: 'KEY_CHDOWN',
      play: 'KEY_PLAY', pause: 'KEY_PAUSE', source: 'KEY_SOURCE'},
    lg: {up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT', ok: 'ENTER', back: 'BACK', home: 'HOME', menu: 'MENU',
      volup: 'VOLUMEUP', voldown: 'VOLUMEDOWN', mute: 'MUTE', chup: 'CHANNELUP', chdown: 'CHANNELDOWN', play: 'PLAY', pause: 'PAUSE',
      source: 'INPUT_HUB'},
    atv: {up: 'DPAD_UP', down: 'DPAD_DOWN', left: 'DPAD_LEFT', right: 'DPAD_RIGHT', ok: 'DPAD_CENTER', back: 'BACK', home: 'HOME',
      menu: 'MENU', volup: 'VOLUME_UP', voldown: 'VOLUME_DOWN', mute: 'MUTE', chup: 'CHANNEL_UP', chdown: 'CHANNEL_DOWN',
      play: 'MEDIA_PLAY', pause: 'MEDIA_PAUSE'}
  };

  // MARK: - Home Assistant (WebSocket)

  function hass() {
    var h = read(HASSK, {}) || {}, url = String(h['hass.fjarr'] || '').trim();
    if (!url && /^https:/i.test(h['hass.url'] || '')) url = String(h['hass.url']).trim();
    return {url: url.replace(/\/+$/, ''), token: String(h['hass.token'] || '').trim()};
  }
  function ready() { var h = hass(); return !!(h.url && h.token && /^https:\/\//i.test(h.url)); }

  var ws = null, conn = null, nextId = 1, pend = {}, onState = null;
  function connect() {
    if (conn) return conn;
    var h = hass();
    conn = new Promise(function (res, rej) {
      var done = false, t = setTimeout(function () { fail(new Error('Home Assistant svarar inte')); }, 12000);
      function fail(e) { if (!done) { done = true; clearTimeout(t); rej(e); } drop(e); }
      try { ws = new WebSocket(h.url.replace(/^http/i, 'ws') + '/api/websocket'); } catch (e) { fail(new Error('Når inte Home Assistant')); return; }
      ws.onerror = function () { fail(new Error('Når inte Home Assistant')); };
      ws.onclose = function () { fail(new Error('Kontakten med Home Assistant bröts')); };
      ws.onmessage = function (m) {
        var msg; try { msg = JSON.parse(m.data); } catch (e) { return; }
        if (msg.type === 'auth_required') ws.send(JSON.stringify({type: 'auth', access_token: h.token}));
        else if (msg.type === 'auth_invalid') fail(new Error('Fel token till Home Assistant'));
        else if (msg.type === 'auth_ok') { done = true; clearTimeout(t); res(); }
        else if (msg.type === 'result' && pend[msg.id]) {
          var p = pend[msg.id]; delete pend[msg.id];
          if (msg.success) p.res(msg.result); else p.rej(new Error((msg.error && msg.error.message) || 'Home Assistant sa nej'));
        } else if (msg.type === 'event' && msg.event && msg.event.data && onState) onState(msg.event.data);
      };
    });
    return conn;
  }
  function drop(e) {
    if (ws) { try { ws.onclose = ws.onerror = ws.onmessage = null; ws.close(); } catch (x) {} }
    ws = null; conn = null;
    Object.keys(pend).forEach(function (i) { pend[i].rej(e); delete pend[i]; });
  }
  function call(msg) {
    return connect().then(function () {
      return new Promise(function (res, rej) {
        var i = nextId++;
        pend[i] = {res: res, rej: rej};
        msg.id = i;
        ws.send(JSON.stringify(msg));
        setTimeout(function () { if (pend[i]) { delete pend[i]; rej(new Error('Inget svar från Home Assistant')); } }, 10000);
      });
    });
  }
  function service(domain, svc, data) { return call({type: 'call_service', domain: domain, service: svc, service_data: data}); }

  // MARK: - TV:arna

  var tvs = [], states = {};
  function discover() {
    return Promise.all([call({type: 'config/entity_registry/list'}), call({type: 'get_states'})]).then(function (r) {
      var reg = r[0] || [], st = r[1] || [];
      states = {};
      st.forEach(function (s) { states[s.entity_id] = s; });
      var remotes = {};
      reg.forEach(function (e) { if (/^remote\./.test(e.entity_id) && e.device_id && !e.disabled_by) remotes[e.device_id + ':' + e.platform] = e.entity_id; });
      var mp = reg.filter(function (e) { return /^media_player\./.test(e.entity_id) && !e.disabled_by && !e.hidden_by; });
      var known = mp.filter(function (e) { return KIND[e.platform]; });
      var list = known.length ? known : mp.filter(function (e) { var s = states[e.entity_id]; return s && s.attributes && s.attributes.device_class === 'tv'; });
      tvs = list.map(function (e) {
        var s = states[e.entity_id], kind = KIND[e.platform] || 'mp';
        var rem = e.device_id ? remotes[e.device_id + ':' + e.platform] || '' : '';
        if ((kind === 'sam' || kind === 'atv') && !rem) kind = 'mp';
        return {id: e.entity_id, remote: rem, kind: kind, platform: e.platform,
          name: (s && s.attributes && s.attributes.friendly_name) || e.name || e.original_name || e.entity_id};
      }).sort(function (a, b) { return a.name.localeCompare(b.name, 'sv'); });
      return tvs;
    });
  }
  function watch() {
    onState = function (d) { if (d.entity_id && d.new_state && tvs.some(function (t) { return t.id === d.entity_id; })) { states[d.entity_id] = d.new_state; if (ui) ui.status(); } };
    return call({type: 'subscribe_events', event_type: 'state_changed'}).catch(function () {});
  }

  function press(tv, k) {
    var s = states[tv.id] || {}, a = s.attributes || {}, code = KEYS[tv.kind] && KEYS[tv.kind][k];
    if (k === 'power') return service('media_player', /^(off|unavailable|standby)$/.test(s.state || 'off') ? 'turn_on' : 'turn_off', {entity_id: tv.id});
    if (code && (tv.kind === 'sam' || tv.kind === 'atv')) return service('remote', 'send_command', {entity_id: tv.remote, command: code});
    if (code && tv.kind === 'lg') return service('webostv', 'button', {entity_id: tv.id, button: code});
    // Utan knappar: det media_player kan.
    var mp = {volup: 'volume_up', voldown: 'volume_down', play: 'media_play', pause: 'media_pause'}[k];
    if (mp) return service('media_player', mp, {entity_id: tv.id});
    if (k === 'mute') return service('media_player', 'volume_mute', {entity_id: tv.id, is_volume_muted: !a.is_volume_muted});
    return Promise.reject(new Error('Den knappen finns inte för ' + tv.name));
  }

  // MARK: - Fönstret

  var CSS = '' +
    '.fj{position:fixed;inset:0;z-index:2147482000;background:#05090F;color:#E8F2F8;display:flex;flex-direction:column;' +
    'font:15px/1.35 -apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);' +
    '-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:manipulation}' +
    '.fj-top{display:flex;align-items:center;gap:10px;padding:12px 16px 6px}' +
    '.fj-top h2{flex:1;margin:0;font-size:20px;font-weight:650}' +
    '.fj-x{width:36px;height:36px;border-radius:18px;border:0;background:rgba(172,208,225,.12);color:#E8F2F8;font-size:20px;line-height:1}' +
    '.fj-tvs{display:flex;gap:8px;overflow-x:auto;padding:6px 16px 4px;scrollbar-width:none}.fj-tvs::-webkit-scrollbar{display:none}' +
    '.fj-tv{flex:none;border:1px solid rgba(172,208,225,.2);background:none;color:#B9CCD9;border-radius:999px;padding:7px 14px;font:inherit;font-size:14px}' +
    '.fj-tv i{display:inline-block;width:7px;height:7px;border-radius:4px;background:#3B4C5A;margin-right:7px;vertical-align:1px}' +
    '.fj-tv.on i{background:#8FE3B0}.fj-tv.sel{background:#ACD0E1;color:#06101A;border-color:#ACD0E1}' +
    '.fj-st{padding:4px 18px 0;color:#7F96A8;font-size:13px;min-height:18px}' +
    '.fj-body{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:8px 18px 16px;overflow:auto}' +
    '.fj button{-webkit-tap-highlight-color:transparent;cursor:pointer}' +
    '.fj-b{border:0;background:rgba(172,208,225,.1);color:#E8F2F8;border-radius:16px;min-width:64px;height:52px;font:600 14px inherit;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:6px;transition:background .12s,transform .08s}' +
    '.fj-b:active,.fj-b.hit{background:rgba(172,208,225,.28);transform:scale(.96)}' +
    '.fj-b svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}' +
    '.fj-row{display:flex;gap:12px;justify-content:center;width:100%;max-width:360px}' +
    '.fj-row .fj-b{flex:1}' +
    '.fj-row .fj-pow,.fj-pow{flex:none;width:64px;min-width:64px;height:64px;border-radius:32px;background:rgba(255,120,90,.16);color:#FF9D7A}' +
    '.fj-pow.on{background:rgba(143,227,176,.16);color:#8FE3B0}' +
    '.fj-pad{position:relative;width:min(250px,64vw);aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 50% 40%,#142334,#0B1520);border:1px solid rgba(172,208,225,.16);touch-action:none}' +
    '.fj-pad button{position:absolute;border:0;background:none;color:#C9DCE8;display:flex;align-items:center;justify-content:center}' +
    '.fj-pad svg{width:30px;height:30px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}' +
    '.fj-pad .u{left:30%;right:30%;top:0;height:30%}.fj-pad .d{left:30%;right:30%;bottom:0;height:30%}' +
    '.fj-pad .l{top:30%;bottom:30%;left:0;width:30%}.fj-pad .r{top:30%;bottom:30%;right:0;width:30%}' +
    '.fj-pad .ok{left:31%;top:31%;width:38%;height:38%;border-radius:50%;background:#1B2E42;color:#fff;font:700 17px inherit;font-family:inherit;border:1px solid rgba(172,208,225,.22)}' +
    '.fj-pad .ok::after{content:"OK"}' +
    '.fj-pad button.hit{color:#fff}.fj-pad .ok.hit{background:#2B4762}' +
    '.fj-col{display:flex;flex-direction:column;gap:8px;align-items:center}' +
    '.fj-col span{font-size:11px;color:#7F96A8;letter-spacing:.04em}' +
    '.fj-src{display:flex;gap:8px;overflow-x:auto;width:100%;max-width:420px;padding:2px 2px 6px;scrollbar-width:none}.fj-src::-webkit-scrollbar{display:none}' +
    '.fj-src button{flex:none;border:1px solid rgba(172,208,225,.2);background:none;color:#C9DCE8;border-radius:12px;padding:9px 13px;font:inherit;font-size:14px}' +
    '.fj-src button.sel{border-color:#ACD0E1;color:#fff}' +
    '.fj-msg{text-align:center;color:#9DB2C2;max-width:320px}.fj-msg.err{color:#FF9D7A}' +
    '.fj-toast{position:absolute;left:50%;bottom:calc(env(safe-area-inset-bottom) + 18px);transform:translateX(-50%);background:#1B2A3A;color:#fff;padding:9px 14px;border-radius:12px;font-size:14px;opacity:0;transition:opacity .2s;pointer-events:none;max-width:86%}' +
    '.fj-toast.on{opacity:1}';
  var IC = {
    up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>', left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>',
    power: '<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>', back: '<path d="M9 14l-5-5 5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    mute: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l4 6M21 9l-4 6"/>', play: '<path d="M7 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
    source: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>'
  };
  function svg(p) { return '<svg viewBox="0 0 24 24">' + p + '</svg>'; }

  var ui = null;
  function open() {
    if (ui) return;
    if (!document.getElementById('fj-css')) { var st = document.createElement('style'); st.id = 'fj-css'; st.textContent = CSS; document.head.appendChild(st); }
    var root = document.createElement('div'); root.className = 'fj';
    root.innerHTML = '<div class="fj-top"><h2>Fjärrkontroll</h2><button class="fj-x" aria-label="Stäng">×</button></div>' +
      '<div class="fj-tvs"></div><div class="fj-st"></div><div class="fj-body"></div><div class="fj-toast"></div>';
    document.body.appendChild(root);
    var $ = function (s) { return root.querySelector(s); }, body = $('.fj-body'), cur = null, toastT = 0, rep = 0;
    function toast(t) { var e = $('.fj-toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { e.classList.remove('on'); }, 2400); }
    function close() { stopRep(); root.remove(); ui = null; onState = null; drop(new Error('stängd')); document.removeEventListener('visibilitychange', vis); }
    function vis() { if (document.hidden) { stopRep(); drop(new Error('dold')); } else if (cur) start(); }
    $('.fj-x').onclick = close;
    document.addEventListener('visibilitychange', vis);

    function msg(t, err, btn) {
      body.innerHTML = '';
      var p = document.createElement('p'); p.className = 'fj-msg' + (err ? ' err' : ''); p.textContent = t; body.appendChild(p);
      if (btn) { var b = document.createElement('button'); b.className = 'fj-b'; b.style.padding = '0 18px'; b.textContent = btn[0]; b.onclick = btn[1]; body.appendChild(b); }
    }
    function isOn(tv) { var s = states[tv.id]; return !!s && !/^(off|unavailable|standby|unknown)$/.test(s.state); }
    function status() {
      var box = $('.fj-tvs');
      box.innerHTML = '';
      tvs.forEach(function (tv) {
        var b = document.createElement('button');
        b.className = 'fj-tv' + (isOn(tv) ? ' on' : '') + (cur && cur.id === tv.id ? ' sel' : '');
        b.innerHTML = '<i></i>'; b.appendChild(document.createTextNode(tv.name));
        b.onclick = function () { cur = tv; write(KEY, {tv: tv.id}); status(); draw(); };
        box.appendChild(b);
      });
      if (!cur) return;
      var s = states[cur.id] || {}, a = s.attributes || {};
      var txt = isOn(cur) ? 'På' : s.state === 'unavailable' ? 'Svarar inte (avstängd eller utan nät)' : 'Av';
      if (isOn(cur) && (a.app_name || a.source)) txt += ' · ' + (a.app_name || a.source);
      if (isOn(cur) && typeof a.volume_level === 'number') txt += ' · volym ' + Math.round(a.volume_level * 100) + (a.is_volume_muted ? ' (tyst)' : '');
      if (cur.kind === 'mp') txt += ' · bara volym och källor (inga pilar i Home Assistant för den här)';
      $('.fj-st').textContent = txt;
      var pw = root.querySelector('.fj-pow'); if (pw) pw.classList.toggle('on', isOn(cur));
      var src = root.querySelector('.fj-src');
      if (src) Array.prototype.forEach.call(src.children, function (c) { c.classList.toggle('sel', c.textContent === a.source); });
    }
    function send(k, el) {
      if (!cur) return;
      if (el) { el.classList.add('hit'); setTimeout(function () { el.classList.remove('hit'); }, 140); }
      if (navigator.vibrate) try { navigator.vibrate(k === 'ok' ? 14 : 8); } catch (e) {}
      press(cur, k).catch(function (e) { toast(e.message); });
    }
    function stopRep() { clearTimeout(rep); clearInterval(rep); rep = 0; }
    function btn(parent, k, cls, inner, label) {
      var b = document.createElement('button');
      b.className = cls; b.innerHTML = inner; b.setAttribute('aria-label', label || k); b.dataset.k = k;
      var hold = /^(up|down|left|right|volup|voldown)$/.test(k);
      b.addEventListener('pointerdown', function (e) {
        e.preventDefault(); stopRep(); send(k, b);
        if (hold) rep = setTimeout(function () { rep = setInterval(function () { send(k, b); }, 220); }, 450);
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { b.addEventListener(ev, stopRep); });
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      parent.appendChild(b);
      return b;
    }
    function row(cls) { var r = document.createElement('div'); r.className = cls || 'fj-row'; body.appendChild(r); return r; }
    function draw() {
      body.innerHTML = '';
      if (!cur) { msg('Välj en TV.'); return; }
      var r0 = row();
      btn(r0, 'power', 'fj-b fj-pow', svg(IC.power), 'På/av');
      var hasKeys = cur.kind !== 'mp';
      if (hasKeys) {
        var pad = document.createElement('div'); pad.className = 'fj-pad'; body.appendChild(pad);
        btn(pad, 'up', 'u', svg(IC.up), 'Upp'); btn(pad, 'left', 'l', svg(IC.left), 'Vänster'); btn(pad, 'right', 'r', svg(IC.right), 'Höger');
        btn(pad, 'down', 'd', svg(IC.down), 'Ner'); btn(pad, 'ok', 'ok', '', 'OK');   // texten med CSS: Apple-stilen skriver annars om versalerna
        var r1 = row();
        btn(r1, 'back', 'fj-b', svg(IC.back), 'Tillbaka'); btn(r1, 'home', 'fj-b', svg(IC.home), 'Hem'); btn(r1, 'menu', 'fj-b', svg(IC.menu), 'Meny');
        if (KEYS[cur.kind].source) btn(r1, 'source', 'fj-b', svg(IC.source), 'Källa');
      }
      var r2 = row();
      var vol = document.createElement('div'); vol.className = 'fj-col'; r2.appendChild(vol);
      btn(vol, 'volup', 'fj-b', '+', 'Volym upp'); var vs = document.createElement('span'); vs.textContent = 'VOLYM'; vol.appendChild(vs); btn(vol, 'voldown', 'fj-b', '−', 'Volym ner');
      var mid = document.createElement('div'); mid.className = 'fj-col'; r2.appendChild(mid);
      btn(mid, 'mute', 'fj-b', svg(IC.mute), 'Ljud av');
      var pp = document.createElement('div'); pp.className = 'fj-row'; pp.style.gap = '8px'; mid.appendChild(pp);
      btn(pp, 'play', 'fj-b', svg(IC.play), 'Spela'); btn(pp, 'pause', 'fj-b', svg(IC.pause), 'Paus');
      if (hasKeys) {
        var ch = document.createElement('div'); ch.className = 'fj-col'; r2.appendChild(ch);
        btn(ch, 'chup', 'fj-b', '+', 'Kanal upp'); var cs = document.createElement('span'); cs.textContent = 'KANAL'; ch.appendChild(cs); btn(ch, 'chdown', 'fj-b', '−', 'Kanal ner');
      }
      var a = (states[cur.id] || {}).attributes || {};
      if (a.source_list && a.source_list.length) {
        var src = row('fj-src');
        a.source_list.forEach(function (n) {
          var b = document.createElement('button'); b.textContent = n;
          b.onclick = function () { service('media_player', 'select_source', {entity_id: cur.id, source: n}).then(function () { toast(n); }, function (e) { toast(e.message); }); };
          src.appendChild(b);
        });
      }
      status();
    }
    function start() {
      if (!ready()) {
        msg('Fjärren går via Home Assistant. Lägg in Home Assistant utifrån (Nabu Casa-adressen) i Mer, så hittar den TV:arna själv.', false,
          ['Till Mer', function () { close(); if (window.MobilVisa) MobilVisa('mer'); }]);
        return;
      }
      msg('Letar efter TV:arna i Home Assistant …');
      discover().then(function (list) {
        if (!list.length) { msg('Hittade inga TV:ar i Home Assistant. Lägg till Samsung Smart TV och LG webOS TV där (Inställningar → Enheter och tjänster).', true); return; }
        var want = (read(KEY, {}) || {}).tv;
        cur = list.filter(function (t) { return t.id === (cur ? cur.id : want); })[0] || list.filter(isOn)[0] || list[0];
        draw();
        watch();
      }).catch(function (e) { msg(e.message + '.', true, ['Försök igen', start]); });
    }
    ui = {status: status};
    start();
  }

  return {open: open, ready: ready, _press: press, _tvs: function () { return tvs; }};
})();
