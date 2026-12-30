/* Låtsat hem för förhandsvisningen av stilen Ljus 3D (tools/hem3d/forhandsvisning.html): Hass, Prefs och kärnan som
   hemstyr.js använder, med påhittade lampor, temperaturer och väder. Används aldrig på Paddan. ES5. */
var CONFIG = {hemstyrEnda: true};
var Prefs = {set: function (k, v) { var o = Prefs.alla(); o[k] = v; Prefs._o = o; try { localStorage.setItem('fmtv.prefs', JSON.stringify(o)); } catch (e) {} },
  alla: function () { try { return JSON.parse(localStorage.getItem('fmtv.prefs')) || {}; } catch (e) { return Prefs._o || {}; } }, saverAfter: function () { return 600; }, holoQuality: function () { return 'lite'; }};
var Demo = {vader: 'snowy', natt: false, karna: 'idle'};
var OrtiKarna = {state: function () { return Demo.karna; }, status: function () {}};
var Hass = (function () {
  var S = {}, lyss = [], omr = {};
  function st(id, state, namn, o, a) { a = a || {}; a.friendly_name = namn; S[id] = {entity_id: id, state: state, attributes: a}; if (o) omr[id] = o; }
  st('light.vardagsrum_tak', 'on', 'Taklampan', 'vardagsrum', {brightness: 204}); st('light.vardagsrum_golv', 'on', 'Golvlampan', 'vardagsrum', {brightness: 150});
  st('light.kok', 'on', 'Köksbänken', 'kok', {brightness: 255}); st('light.matsal', 'off', 'Matbordet', 'matsal'); st('light.sovrum', 'off', 'Sänglampan', 'huvudsovrum');
  st('light.flickorna', 'on', 'Taklampan flickorna', 'sovrum', {brightness: 130}); st('light.kimmi', 'off', 'Kimmis lampa', 'kimmi'); st('light.jewel', 'off', 'Jewels lampa', 'jewel');
  st('light.hall', 'off', 'Hallen', 'hallen'); st('light.badrum', 'off', 'Badrummet', 'badrum'); st('light.balkong', 'off', 'Balkongen', 'balkong');
  function t(id, v, o) { st('sensor.' + id + '_temperatur', String(v), 'Temperatur', o, {device_class: 'temperature', unit_of_measurement: '°C'}); }
  t('vardagsrum', 21.4, 'vardagsrum'); t('kimmi', 20.5, 'kimmi'); t('badrum', 23.1, 'badrum'); t('sovrum', 19.2, 'huvudsovrum');
  st('media_player.the_frame', 'on', 'The Frame', 'vardagsrum', {device_class: 'tv', volume_level: 0.2, source_list: ['TV', 'Netflix']});
  st('remote.the_frame', 'on', 'The Frame', 'vardagsrum');
  st('media_player.koket', 'playing', 'Kökshögtalaren', 'kok', {media_title: 'Despacito', media_artist: 'Luis Fonsi', volume_level: 0.35});
  st('vacuum.roborock', 'docked', 'Roborock', 'hallen', {battery_level: 100, fan_speed: 'balanced', fan_speed_list: ['quiet', 'balanced', 'turbo', 'max']}); st('camera.entre', 'idle', 'Entrén', 'entre');
  st('scene.mys', '', 'Mys', '', {}); st('scene.film', '', 'Film', '', {}); st('scene.stada', '', 'Städa', '', {});
  st('person.a', 'home', 'Yuri', '', {device_trackers: ['x']}); st('person.b', 'home', 'Lily', '', {device_trackers: ['x']}); st('person.c', 'not_home', 'Jewel', '', {device_trackers: ['x']});
  st('calendar.familjen', 'off', 'Familjen'); st('sun.sun', 'below_horizon', 'Sun');
  st('sensor.paddan_battery_level', '84', 'Batteri'); st('sensor.paddan_battery_state', 'charging', 'Laddar');
  // Låtsat UniFi: två sändare och några påhittade prylar
  var NE = [], ND = [];
  function sand(id, namn, modell, mac) { ND.push({id: id, name: namn, model: modell, manufacturer: 'Ubiquiti Networks', connections: [['mac', mac]]}); st('sensor.' + id + '_state', 'connected', namn + ' State'); st('device_tracker.' + id, 'home', namn); NE.push({ei: 'sensor.' + id + '_state', di: id, pl: 'unifi', tk: 'device_state'}, {ei: 'device_tracker.' + id, di: id, pl: 'unifi'}); }
  function kl(id, namn, ap, borta) { st('device_tracker.' + id, borta ? 'not_home' : 'home', namn, '', ap && !borta ? {ap_mac: ap, essid: 'Hemma'} : {}); ND.push({id: 'k' + id, name: namn, manufacturer: '', connections: []}); NE.push({ei: 'device_tracker.' + id, di: 'k' + id, pl: 'unifi'}); }
  sand('ap1', 'O.R.T.I Network', 'UX', '02:00:00:00:00:01'); sand('ap2', 'O.R.T.I Kimmi', 'U6 Lite', '02:00:00:00:00:02');
  kl('tel1', 'Telefon 1', '02:00:00:00:00:01'); kl('tel2', 'Telefon 2', '02:00:00:00:00:01'); kl('tv1', 'Tv:n i vardagsrummet', '02:00:00:00:00:01'); kl('tel3', 'Telefon 3', '02:00:00:00:00:02'); kl('platta', 'Läsplattan', '02:00:00:00:00:02'); kl('skrivare', 'Skrivaren', ''); kl('dator', 'Datorn', ''); kl('konsol', 'Spelkonsolen', '', 1);
  // Två utlagda sändare som exempel, bara om inget är utlagt i förhandsvisningen
  if (!Prefs.alla()['hus.el']) Prefs.set('hus.el', {v: 1, proppar: [], punkter: [{id: 1, t: 'router', x: 5.98, y: 10.89, rum: 'hallen'}, {id: 2, t: 'wifi', x: 10.2, y: 14.22, rum: 'kimmi'}]});
  st('weather.smhi_hem', 'snowy', 'Hem', '', {temperature: -2, wind_speed: 14, humidity: 92, attribution: 'SMHI (exempel)'});
  // väder → [grader nu, svängning, vind km/h, fukt, vädret om sju timmar, dagarna]
  var V = {snowy: [-2, -3, 14, 92, 'cloudy', ['sunny', 'partlycloudy', 'cloudy', 'snowy'], 0.6], sunny: [23, -7, 9, 48, 'sunny', ['sunny', 'partlycloudy', 'sunny', 'rainy'], 0], partlycloudy: [17, -5, 14, 58, 'partlycloudy', ['sunny', 'cloudy', 'rainy', 'sunny'], 0],
    cloudy: [9, -3, 20, 76, 'rainy', ['rainy', 'cloudy', 'partlycloudy', 'sunny'], 0], fog: [5, 2, 4, 98, 'cloudy', ['cloudy', 'partlycloudy', 'sunny', 'sunny'], 0], rainy: [11, -2, 25, 88, 'cloudy', ['partlycloudy', 'rainy', 'cloudy', 'sunny'], 1.4],
    'lightning-rainy': [16, -4, 47, 90, 'cloudy', ['rainy', 'partlycloudy', 'sunny', 'sunny'], 3], 'clear-night': [-6, -5, 6, 80, 'clear-night', ['sunny', 'sunny', 'partlycloudy', 'snowy'], 0]};
  function andrat() { for (var i = 0; i < lyss.length; i++) lyss[i](); }
  function prognos(typ) {
    var v = V[Demo.vader], ut = [], i, d = new Date();
    if (typ === 'daily') for (i = 0; i < 5; i++) ut.push({datetime: new Date(d.getTime() + i * 864e5).toISOString(), condition: i ? v[5][i - 1] : Demo.vader, temperature: v[0] + [0, 1, 3, 2, -1][i], templow: v[0] - [6, 5, 4, 5, 7][i]});
    else for (i = 0; i < 24; i++) { var r = i < 7; ut.push({datetime: new Date(d.getTime() + i * 36e5).toISOString(), condition: r ? Demo.vader : v[4], temperature: Math.round((v[0] + v[1] * Math.sin(i / 24 * Math.PI) + Math.sin(i * 0.9) * 0.8) * 10) / 10, precipitation: r ? v[6] : 0}); }
    return ut;
  }
  function svar(t) {
    t = t.toLowerCase();
    var rum = [['kök', 'light.kok', 'köket'], ['vardagsrum', 'light.vardagsrum_tak', 'vardagsrummet'], ['flick', 'light.flickorna', 'flickornas rum'], ['hall', 'light.hall', 'hallen']], i;
    if (/släck|tänd/.test(t)) for (i = 0; i < rum.length; i++) if (t.indexOf(rum[i][0]) >= 0) { var pa = /tänd/.test(t); S[rum[i][1]].state = pa ? 'on' : 'off'; S[rum[i][1]].attributes.brightness = 230; setTimeout(andrat, 50); return 'Klart, nu är det ' + (pa ? 'tänt' : 'släckt') + ' i ' + rum[i][2] + '.'; }
    if (/väd|regn|snö/.test(t)) { var p = prognos('daily')[1]; return 'I morgon blir det ' + {sunny: 'sol', partlycloudy: 'halvklart', cloudy: 'molnigt', rainy: 'regn', snowy: 'snö'}[p.condition] + ', mellan ' + p.templow + ' och ' + p.temperature + ' grader.'; }
    if (/dammsug|städ/.test(t)) { S['vacuum.roborock'].state = 'cleaning'; setTimeout(andrat, 50); return 'Roborock har börjat städa.'; }
    if (/händer|kväll|i dag/.test(t)) return 'Barça spelar klockan ' + ((new Date().getHours() + 2) % 24) + ', och två av er är hemma just nu.';
    return 'Det här är en förhandsvisning, så jag svarar bara på exemplen. På Paddan svarar jag på riktigt.';
  }
  return {
    all: function () { var a = []; for (var k in S) a.push(S[k]); return a; }, state: function (id) { return S[id] || null; }, status: function () { return 'ok'; }, url: function () { return ''; },
    start: function () {}, reconnect: function () {}, onChange: function (f) { lyss.push(f); }, stream: function () { return 0; }, binary: function () {}, end: function () {}, on: function () {}, subscribe: function () {}, andrat: andrat,
    call: function (d, s, data) {
      var ids = [].concat((data || {}).entity_id || []);
      for (var i = 0; i < ids.length; i++) {
        var e = S[ids[i]]; if (!e) continue;
        if (d === 'light') { e.state = s === 'toggle' ? (e.state === 'on' ? 'off' : 'on') : s === 'turn_on' ? 'on' : 'off'; if (data.brightness_pct) e.attributes.brightness = Math.round(data.brightness_pct * 2.55); else if (e.state === 'on' && !e.attributes.brightness) e.attributes.brightness = 220; }
        if (d === 'media_player') { if (/play_pause/.test(s)) e.state = e.state === 'playing' ? 'paused' : 'playing'; if (/turn_|toggle/.test(s)) e.state = e.state === 'off' ? 'on' : 'off'; if (s === 'select_source') e.attributes.source = data.source; if (s === 'volume_mute') e.attributes.is_volume_muted = data.is_volume_muted; if (s === 'volume_set') e.attributes.volume_level = data.volume_level; }
        if (d === 'vacuum') { if (s === 'set_fan_speed') e.attributes.fan_speed = data.fan_speed; else if (s !== 'locate') e.state = s === 'start' ? 'cleaning' : s === 'pause' ? 'paused' : 'docked'; }
        if (d === 'scene') { var m = /film/.test(ids[i]) ? [20, 0] : /mys/.test(ids[i]) ? [35, 30] : [100, 100]; ['light.vardagsrum_tak', 'light.vardagsrum_golv', 'light.kok'].forEach(function (x, n) { var p = m[n > 1 ? 1 : 0]; S[x].state = p ? 'on' : 'off'; S[x].attributes.brightness = p * 2.55; }); }
      }
      setTimeout(andrat, 90);
    },
    request: function (m, done) {
      function klar(r, ms) { setTimeout(function () { done(null, r); }, ms || 30); }
      if (m.type === 'config/area_registry/list') return klar([]);
      if (m.type === 'config/device_registry/list') return klar(ND);
      if (m.type === 'config/entity_registry/list_for_display') { var l = []; for (var k in omr) l.push({ei: k, ai: omr[k]}); return klar({entities: l.concat(NE)}); }
      if (m.type === 'conversation/process') {
        Demo.karna = 'thinking';
        setTimeout(function () { var s = svar(m.text); Demo.karna = 'speaking'; done(null, {conversation_id: 'x', response: {speech: {plain: {speech: s}}}}); setTimeout(function () { Demo.karna = 'idle'; }, 1200 + s.length * 55); }, 1500);
        return;
      }
      if (m.service === 'get_forecasts') { var r = {}; r['weather.smhi_hem'] = {forecast: prognos(m.service_data.type)}; return klar({response: r}); }
      if (m.service === 'get_events') { var n = new Date(); n.setMinutes(0, 0, 0); return klar({response: {'calendar.familjen': {events: [{start: new Date(n.getTime() + 72e5).toISOString(), end: new Date(n.getTime() + 144e5).toISOString(), summary: 'Barça spelar'},
        {start: new Date(n.getTime() + 720e5).toISOString(), end: new Date(n.getTime() + 756e5).toISOString(), summary: 'Lilys utflykt'}]}}}); }
      klar(null);
    },
    prognos: prognos,
    demo: function (vader, natt) {
      Demo.vader = vader; Demo.natt = natt;
      var w = S['weather.smhi_hem'], v = V[vader];
      w.state = vader; w.attributes.temperature = v[0]; w.attributes.wind_speed = v[2]; w.attributes.humidity = v[3];
      S['sun.sun'].state = natt ? 'below_horizon' : 'above_horizon';
    }
  };
})();
