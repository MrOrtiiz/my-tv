/*
 * My TV på webben: Spotify (WebSpotify). Spotify-rutan på stickan läser Spotifys mediasession i Android
 * (kontor/spotify.js via FMTVAndroid.mediaState). En webbläsare har ingen sådan, så här frågar webben Spotify
 * själv: Spotifys Web API visar vad som spelas på ditt konto, var det än spelas (stickan, mobilen, datorn), och kan
 * pausa, spela och byta låt. Samma ruta på alla plattformar: TV-vyns Jobbet (tv-web.js ger kontor/spotify.js
 * mediaState/mediaCover/mediaControl härifrån) och mobilvyns Jobbet.
 *
 * Inloggningen: Yuris egen Spotify-app (developer.spotify.com, Development Mode, kräver Premium), PKCE utan hemlighet.
 * Client ID ligger i webb.delat.spotifyId (och i valvet). Varje webbläsare loggar in en gång; nycklarna
 * (webb.spotify) stannar i den webbläsaren, eftersom Spotify byter ut dem vid varje förnyelse.
 * Tillbaka från Spotify: webb/spotify.html. Ringen som följer musiken går inte här (Spotify ger ingen ljudnivå).
 */
window.WebSpotify = (function () {
  'use strict';
  var KEY = 'webb.spotify', SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing';
  var API = 'https://api.spotify.com/v1/', AUTH = 'https://accounts.spotify.com/';
  var st = {active: false}, cover = '', at = 0, timer = 0, users = 0, err = '', busy = false, backoff = 0, listeners = [];

  function read(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function clientId() { return String((read('webb.delat', {}) || {}).spotifyId || '').trim(); }
  function setClientId(id) { var d = read('webb.delat', {}) || {}; if (id) d.spotifyId = id; else delete d.spotifyId; write('webb.delat', d); }
  function tokens() { return read(KEY, null); }
  /** Adressen Spotify skickar tillbaka till: spotify.html bredvid den här sidan (måste stå exakt så i Spotify-appen). */
  function redirect() {
    var u = new URL('spotify.html', location.href.replace(/[?#].*$/, ''));
    if (!/\/webb\/spotify\.html$/.test(u.pathname)) u = new URL('webb/spotify.html', u);
    return u.href;
  }

  function b64url(buf) {
    var s = '', b = new Uint8Array(buf);
    for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function random(n) { var b = new Uint8Array(n); crypto.getRandomValues(b); return b64url(b); }

  /** Till Spotifys inloggning (hela sidan); tillbaka till back efteråt. */
  function login(back) {
    var id = clientId();
    if (!id) return Promise.reject(new Error('Lägg in Client ID först.'));
    var verifier = random(48), state = random(12);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)).then(function (h) {
      write('webb.spotify.login', {verifier: verifier, state: state, back: back || location.href, redirect: redirect()});
      var q = new URLSearchParams({client_id: id, response_type: 'code', redirect_uri: redirect(), scope: SCOPES,
        code_challenge_method: 'S256', code_challenge: b64url(h), state: state});
      (window.top || window).location.href = AUTH + 'authorize?' + q.toString();
    });
  }

  /** spotify.html: koden från Spotify → nycklar. Svarar adressen att gå tillbaka till. */
  function finish(params) {
    var l = read('webb.spotify.login', null);
    write('webb.spotify.login', null);
    if (params.get('error')) return Promise.reject(new Error(params.get('error') === 'access_denied' ? 'Du avbröt inloggningen.' : 'Spotify: ' + params.get('error')));
    if (!l || params.get('state') !== l.state) return Promise.reject(new Error('Inloggningen gick inte att känna igen. Försök igen.'));
    return token({grant_type: 'authorization_code', code: params.get('code'), redirect_uri: l.redirect, code_verifier: l.verifier}).then(function () { return l.back; });
  }

  function token(form) {
    form.client_id = clientId();
    return fetch(AUTH + 'api/token', {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams(form).toString()})
      .then(function (r) { return r.json().then(function (j) { return {r: r, j: j}; }); })
      .then(function (x) {
        if (!x.r.ok || !x.j.access_token) {
          if (x.j && x.j.error === 'invalid_grant') write(KEY, null);
          throw new Error(x.j && (x.j.error_description || x.j.error) || 'Spotify svarade ' + x.r.status);
        }
        var old = tokens() || {};
        var t = {access: x.j.access_token, refresh: x.j.refresh_token || old.refresh, exp: Date.now() + (x.j.expires_in || 3600) * 1000};
        write(KEY, t);
        return t.access;
      });
  }

  var refreshing = null;
  function access() {
    var t = tokens();
    if (!t || !t.refresh) return Promise.reject(new Error('inte inloggad'));
    if (t.access && t.exp - Date.now() > 60000) return Promise.resolve(t.access);
    if (!refreshing) refreshing = token({grant_type: 'refresh_token', refresh_token: t.refresh}).then(function (a) { refreshing = null; return a; }, function (e) { refreshing = null; throw e; });
    return refreshing;
  }

  function call(method, path, body) {
    return access().then(function (a) {
      return fetch(API + path, {method: method, headers: {Authorization: 'Bearer ' + a, 'Content-Type': 'application/json'}, body: body ? JSON.stringify(body) : undefined});
    });
  }

  function emit() { listeners.forEach(function (f) { try { f(st); } catch (e) {} }); }

  /** Vad som spelas: samma form som stickans mediasession (FMTVAndroid.mediaState). */
  function poll() {
    clearTimeout(timer);
    if (!users || document.hidden || !connected()) { if (users) timer = setTimeout(poll, 5000); return; }
    timer = setTimeout(poll, backoff || 3000);
    if (busy) return;
    busy = true;
    call('GET', 'me/player?additional_types=episode').then(function (r) {
      busy = false;
      if (r.status === 204) { st = {active: false}; cover = ''; err = ''; backoff = 0; emit(); return; }
      if (r.status === 429) { backoff = Math.min(60000, (+(r.headers.get('Retry-After') || 5)) * 1000); return; }
      if (r.status === 403) { err = 'Spotify sa nej (403). Står ditt konto under Users Management i Spotify-appen?'; emit(); return; }
      if (!r.ok) { err = 'Spotify svarade ' + r.status; emit(); return; }
      return r.json().then(function (j) {
        backoff = 0; err = '';
        var it = j && j.item;
        if (!it) { st = {active: false}; emit(); return; }
        var imgs = (it.album && it.album.images) || it.images || (it.show && it.show.images) || [];
        cover = imgs.length ? imgs[0].url : '';
        st = {active: true, playing: !!j.is_playing, title: it.name || '', artist: (it.artists || []).map(function (a) { return a.name; }).join(', ') || (it.show && it.show.name) || '',
          album: (it.album && it.album.name) || '', artKey: it.id || it.uri || it.name, position: j.progress_ms || 0, duration: it.duration_ms || 0,
          device: j.device && j.device.name || '', app: 'Spotify'};
        at = Date.now();
        emit();
      });
    }).catch(function (e) {
      busy = false;
      if (/inte inloggad/.test(e.message)) { st = {active: false}; emit(); return; }
      err = e.message; emit();
    });
  }

  /** Stickans mediaState: positionen räknas fram mellan frågorna, så tiden rör sig jämnt. */
  function state() {
    var s = {};
    for (var k in st) s[k] = st[k];
    if (s.active && s.playing && at) s.position = Math.min(s.duration || 0, (s.position || 0) + (Date.now() - at));
    s.perm = connected();
    return s;
  }

  /** play, pause, toggle, next, previous. true direkt; Spotify svarar efteråt (kräver Premium). */
  function control(action) {
    if (!connected()) return false;
    if (action === 'toggle' || action === 'playpause') action = st.playing ? 'pause' : 'play';
    var m = {play: ['PUT', 'me/player/play'], pause: ['PUT', 'me/player/pause'], next: ['POST', 'me/player/next'], previous: ['POST', 'me/player/previous'], prev: ['POST', 'me/player/previous']}[action];
    if (!m) return false;
    if (action === 'play' || action === 'pause') { st.position = state().position; at = Date.now(); st.playing = action === 'play'; emit(); }
    call(m[0], m[1]).then(function (r) {
      if (r.status === 403) err = 'Spotify låter bara Premium-konton styra uppspelningen.';
      else if (r.status === 404) err = 'Ingen Spotify-enhet är aktiv just nu.';
      setTimeout(poll, 700);
    }).catch(function (e) { err = e.message; emit(); });
    return true;
  }

  function connected() { return !!(clientId() && tokens() && tokens().refresh); }
  function logout() { write(KEY, null); st = {active: false}; cover = ''; emit(); }

  /** En ruta som vill ha det som spelas: frågorna går bara medan någon lyssnar. */
  function use(fn) {
    if (fn) listeners.push(fn);
    users++;
    poll();
    return function () { users = Math.max(0, users - 1); if (fn) listeners = listeners.filter(function (f) { return f !== fn; }); };
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && users) poll(); });

  return {
    clientId: clientId, setClientId: setClientId, redirect: redirect, login: login, finish: finish, logout: logout,
    connected: connected, configured: function () { return !!clientId(); }, error: function () { return err; },
    use: use, state: state, cover: function () { return cover; }, control: control
  };
})();
