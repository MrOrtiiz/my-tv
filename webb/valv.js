/*
 * O.R.T.I.-valvet i webbläsaren (My TV på webben: index.html och mobil.html). Nycklarna och länkarna på ett ställe:
 * en ny webbläsare behöver bara huvudfrasen (eller en kopplingskod från en inloggad enhet), sedan fylls allt i. Ändras något här skickas det till valvet, och de
 * andra webbläsarna får det nästa gång de öppnas (eller kommer tillbaka till My TV).
 *
 * Huvudfrasen → PBKDF2-SHA256 (310 000 varv) → 64 byte: AES-GCM-nyckeln (32) och token till valvet (32), plus valvets
 * id (SHA-256 av frasen). Valvet (proxy/valv) ser bara chiffertext. Frasen själv sparas inte; den härledda nyckeln
 * sparas i den här webbläsaren (webb.valv), som de andra nycklarna redan gör.
 *
 * Det som ligger i valvet (fält → var det bor i webbläsaren):
 *   iptv, tmdb, claude, plex, stremio   webb.delat (delas av flikarna och mobilvyn)
 *   strom                                webb.strom (strömproxyn)
 *   jobb.<fält>                          webb.jobbet:fmtv.prefs: kalenderlänken, kalendrarna, TomTom, O.R.T.I.:s röst
 *   webb.topics                          webbens sök- och fjärrämnen (connect-webb.js): webben är samma enhet överallt
 *   connect.tvs                          TV:arna som kopplats i Connect (Hemma, Jobbet), trevägs: borttagen = borta överallt
 *   connect.hus                          hushållets hemliga kanal där TV:arna anmäler sig (connect-webb.js)
 *   hemma.kal.*                          den privata kalendern: länken, valda kalendrar och egna länkar (kal.extra:
 *                                        lagkalendrar, Formel 1 … som mobilvyns Hem läser via strömproxyn)
 *   hemma.hass.url, hemma.hass.token     Home Assistant (2026-12-08): webb.valv.hass, bara för valvet. Webbens Hemma
 *                                        läser dem inte (sidan är https och når inte HA i hemnätet); TV:arna hemma
 *                                        och Paddan får dem från Valvet och kopplingar → TV:arna → Skicka valvet.
 *   hemma.hass.fjarr                     Home Assistant utifrån (Nabu Casa, https, 2026-12-10): bara webben. Hej ORTI i
 *                                        mobilvyn (hejorti.js) når Assist med den och hemma.hass.token.
 * TV-apparna (The Frame, projektorn, barnens LG, Paddan och jobbstickan) hämtar valvet själva sedan 2026-12-09
 * (shared/valvtv.js), när de har kopplats en gång från Valvet och kopplingar → TV:arna → Koppla valvet.
 */
var Valv = (function () {
  'use strict';

  var DEFAULT_URL = 'https://orti-valv.ynafcop90.workers.dev';
  var KEY = 'webb.valv', SNAP = 'webb.valv.snap';
  var DELAT = ['iptv', 'tmdb', 'claude', 'plex', 'stremio', 'spotifyId'];
  var JOBB = ['kal.url', 'kal.on', 'tomtomKey', 'orti.azureKey', 'orti.azureRegion', 'orti.azureVoice', 'orti.azureVoiceEn',
    'orti.engine', 'orti.fishServer', 'orti.fishKey', 'orti.fishVoice', 'orti.fishModel', 'hul.url'];
  // Mission Control (kontor/uppdrag.js): stickans ämne för påminnelserna, bara om det lagts in för hand (satt).
  var REMK = 'webb.jobbet:fmtv.office.rem';
  var JP = 'webb.jobbet:fmtv.prefs';
  // Hemmas egen kalender (fliken Hemma, tv/kalender.js): den privata, skild från jobbets.
  var HEMMA = ['kal.url', 'kal.on', 'kal.extra'], HP = 'webb.hemma:fmtv.prefs';
  // Home Assistant: adressen och token, bara som valvets kopia (inte i webbens Hemma, som inte når hemnätet).
  var HASS = ['hass.url', 'hass.token', 'hass.fjarr'], HASSK = 'webb.valv.hass';
  var ITER = 310000;

  // Rå lagring: shim.js låter webb.* vara som de är, men här behövs inget förled alls.
  var LS = window.localStorage;
  function read(k, d) { try { var v = JSON.parse(LS.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
  function write(k, v) { try { if (v === null || v === undefined) LS.removeItem(k); else LS.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var enc = new TextEncoder(), dec = new TextDecoder();
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function b64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function unb64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function fromHex(h) { var a = new Uint8Array(h.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; }

  /** Huvudfrasen → {id, token, key (hex)}. Samma fras ger samma valv på alla enheter. */
  function derive(phrase) {
    var p = String(phrase).normalize('NFC').trim();
    return crypto.subtle.digest('SHA-256', enc.encode('orti-valv-id:' + p)).then(function (idBuf) {
      var id = hex(idBuf).slice(0, 32);
      return crypto.subtle.importKey('raw', enc.encode(p), 'PBKDF2', false, ['deriveBits']).then(function (base) {
        return crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('orti-valv:' + id), iterations: ITER}, base, 512);
      }).then(function (bits) {
        var all = hex(bits);
        return {id: id, key: all.slice(0, 64), token: all.slice(64)};
      });
    });
  }

  function aes(keyHex) { return crypto.subtle.importKey('raw', fromHex(keyHex), 'AES-GCM', false, ['encrypt', 'decrypt']); }
  function seal(cfg, obj) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return aes(cfg.key).then(function (k) { return crypto.subtle.encrypt({name: 'AES-GCM', iv: iv}, k, enc.encode(JSON.stringify(obj))); })
      .then(function (ct) { return {iv: b64(iv), data: b64(ct)}; });
  }
  function open(cfg, rec) {
    return aes(cfg.key).then(function (k) { return crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(rec.iv)}, k, unb64(rec.data)); })
      .then(function (pt) { return JSON.parse(dec.decode(pt)); });
  }

  function cfg() { var c = read(KEY, null); return c && c.id && c.key && c.token ? c : null; }
  function base(c) { return String((c && c.url) || DEFAULT_URL).replace(/\/+$/, ''); }

  function req(c, method, body) {
    return fetch(base(c) + '/v/' + c.id, {method: method, cache: 'no-store',
      headers: body ? {'X-Valv': c.token, 'Content-Type': 'application/json'} : {'X-Valv': c.token},
      body: body ? JSON.stringify(body) : undefined}).catch(function () {
      // Nätverksfel (inget svar alls): oftast ett nät som stoppar workers.dev, som jobbets filter.
      throw new Error('når inte valvet (' + base(c).replace(/^https?:\/\//, '') + '). Nätet här verkar stoppa workers.dev – prova via mobilens nät eller hemma');
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { j.status = r.status; return j; });
    });
  }

  // MARK: - Det som ligger i valvet

  function filled(v) { return v !== undefined && v !== null && v !== '' && !(typeof v === 'object' && !Object.keys(v).length); }
  function collect() {
    var o = {}, d = read('webb.delat', {}), s = read('webb.strom', null), j = read(JP, {}) || {};
    DELAT.forEach(function (k) { if (filled(d[k])) o[k] = d[k]; });
    if (s && s.url && s.secret) o.strom = {url: s.url, secret: s.secret};
    JOBB.forEach(function (k) { if (filled(j[k])) o['jobb.' + k] = j[k]; });
    var h = read(HP, {}) || {};
    HEMMA.forEach(function (k) { if (filled(h[k])) o['hemma.' + k] = h[k]; });
    var ha = read(HASSK, {}) || {};
    HASS.forEach(function (k) { if (filled(ha[k])) o['hemma.' + k] = ha[k]; });
    var r = read(REMK, null);
    if (r && r.satt && r.topic) o['jobb.remTopic'] = r.topic;
    if (window.ConnectWebb) {
      o['webb.topics'] = ConnectWebb.topics();
      o['connect.tvs'] = ConnectWebb.tvs();   // också tom: "inga TV:ar" är något annat än "okänt" (äldre versioner)
      o['connect.hus'] = ConnectWebb.hus();
    }
    return o;
  }
  /** Skriver valvets innehåll till webbläsaren; svarar true om strömproxyn ändrades (då behöver sidan laddas om). */
  function apply(o) {
    var d = read('webb.delat', {}), j = read(JP, {}) || {}, s = read('webb.strom', null), stromChanged = false;
    DELAT.forEach(function (k) { if (filled(o[k])) d[k] = o[k]; else delete d[k]; });
    write('webb.delat', d);
    JOBB.forEach(function (k) { if (filled(o['jobb.' + k])) j[k] = o['jobb.' + k]; else delete j[k]; });
    write(JP, j);
    var h = read(HP, {}) || {};
    HEMMA.forEach(function (k) { if (filled(o['hemma.' + k])) h[k] = o['hemma.' + k]; else delete h[k]; });
    write(HP, h);
    var ha = {};
    HASS.forEach(function (k) { if (filled(o['hemma.' + k])) ha[k] = o['hemma.' + k]; });
    write(HASSK, Object.keys(ha).length ? ha : null);
    var r = read(REMK, null) || {};
    if (filled(o['jobb.remTopic']) && r.topic !== o['jobb.remTopic']) write(REMK, {topic: o['jobb.remTopic'], satt: true});
    else if (!filled(o['jobb.remTopic']) && r.satt) write(REMK, {});
    var ns = o.strom && o.strom.url && o.strom.secret ? {url: o.strom.url, secret: o.strom.secret} : null;
    if (JSON.stringify(ns) !== JSON.stringify(s && s.url ? {url: s.url, secret: s.secret} : null)) { write('webb.strom', ns); stromChanged = true; }
    // IPTV-länken finns också som fliken IPTV:s egen (iptv/store.js); den följer med.
    if (filled(o.iptv)) write('webb.iptv:iptv.link', o.iptv); else LS.removeItem('webb.iptv:iptv.link');
    // Connect: webbens ämnen (samma enhet överallt) och TV:arna som kopplats någon annanstans.
    if (window.ConnectWebb) {
      if (filled(o['webb.topics'])) ConnectWebb.setTopics(o['webb.topics']);
      if (filled(o['connect.hus']) && ConnectWebb.setHus(o['connect.hus'])) ConnectWebb.listen();
      if (Array.isArray(o['connect.tvs'])) ConnectWebb.applyTvs(o['connect.tvs']);
      ConnectWebb.devices();
    }
    return stromChanged;
  }
  function same(a, b) { return JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b)); }
  function sortKeys(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return o;
    var r = {};
    Object.keys(o).sort().forEach(function (k) { r[k] = sortKeys(o[k]); });
    return r;
  }

  // MARK: - Synka

  var busy = null, listeners = [];
  function emit(st) { listeners.forEach(function (f) { try { f(st); } catch (e) {} }); }

  /**
   * Hämtar valvet, lägger ihop det med det som ändrats här sedan förra synken (det som ändrats här vinner), skriver
   * resultatet hit och dit. Svarar {ok, changed (något kom från valvet), reload (strömproxyn ändrades), at}.
   */
  function sync() {
    var c = cfg();
    if (!c) return Promise.resolve({ok: false, off: true});
    if (busy) return busy;
    busy = (function attempt(left) {
      return req(c, 'GET').then(function (r) {
        if (r.status === 403) throw new Error('valvet känner inte igen nyckeln – logga in igen');
        if (r.status !== 200 && r.status !== 404) throw new Error(r.error || 'valvet svarade ' + r.status);
        var remoteP = r.status === 404 ? Promise.resolve({}) : open(c, r);
        return remoteP.then(function (remote) {
          var local = collect(), snap = read(SNAP, {}), merged = JSON.parse(JSON.stringify(remote || {})), mine = false;
          var keys = {};
          [local, snap, remote].forEach(function (o) { Object.keys(o || {}).forEach(function (k) { keys[k] = 1; }); });
          Object.keys(keys).forEach(function (k) {
            // Connect sköts nedan; en sida utan connect-webb.js rör inte de nycklarna alls.
            if (k === 'connect.tvs' || ((k === 'webb.topics' || k === 'connect.hus') && !window.ConnectWebb)) return;
            if (!same(local[k], snap[k])) { mine = true; if (filled(local[k])) merged[k] = local[k]; else delete merged[k]; }
          });
          // Connects TV:ar läggs ihop i stället (kopplad på två ställen = båda finns kvar).
          if (window.ConnectWebb) {
            var tvs = ConnectWebb.mergeTvs(local['connect.tvs'], remote['connect.tvs'], snap['connect.tvs']);
            if (!same(local['connect.tvs'], snap['connect.tvs'])) mine = true;
            merged['connect.tvs'] = tvs;
          }
          var changed = !same(merged, local), reload = changed ? apply(merged) : false;
          var push = r.status === 404 || !same(merged, remote);
          if (!push) { write(SNAP, merged); return {ok: true, changed: changed, reload: reload, at: r.at}; }
          return seal(c, merged).then(function (b) {
            b.rev = r.status === 404 ? undefined : r.rev;
            return req(c, 'PUT', b);
          }).then(function (w) {
            if (w.status === 409 && left > 0) return attempt(left - 1);
            if (!w.ok) throw new Error(w.error || 'valvet sparade inte (' + w.status + ')');
            write(SNAP, merged);
            return {ok: true, changed: changed, reload: reload, at: w.at, sent: mine || r.status === 404};
          });
        });
      });
    })(2).then(function (st) {
      busy = null;
      var c2 = cfg();
      if (c2) { c2.at = Date.now(); c2.err = ''; write(KEY, c2); }
      emit(st);
      return st;
    }, function (e) {
      busy = null;
      var c2 = cfg();
      if (c2) { c2.err = e.message; write(KEY, c2); }
      var st = {ok: false, error: e.message};
      emit(st);
      return st;
    });
    return busy;
  }

  /**
   * Loggar in med huvudfrasen (url = valvets adress, tomt = standard). Finns inget valv med frasen svarar den
   * {nytt: true} utan att skapa något, om inte create är satt: då skapas valvet med nycklarna i den här webbläsaren.
   */
  function login(phrase, url, create) {
    if (!window.crypto || !crypto.subtle) return Promise.reject(new Error('webbläsaren saknar kryptering (kräver https)'));
    if (String(phrase || '').trim().length < 10) return Promise.reject(new Error('huvudfrasen behöver minst 10 tecken'));
    return derive(phrase).then(function (d) {
      var c = {id: d.id, key: d.key, token: d.token, url: url ? String(url).replace(/\/+$/, '') : ''};
      return req(c, 'GET').then(function (r) {
        if (r.status === 404 && !create) return {nytt: true};
        if (r.status === 403) throw new Error('fel huvudfras för det här valvet');
        if (r.status !== 200 && r.status !== 404) throw new Error(r.error || 'valvet svarade ' + r.status + ' – är adressen rätt?');
        if (r.status === 404) {
          // Nytt valv: allt som finns i den här webbläsaren skickas dit.
          write(KEY, c);
          write(SNAP, {});
          return sync().then(function (st) { st.created = true; return st; });
        }
        return open(c, r).catch(function () { throw new Error('fel huvudfras'); }).then(function (remote) { return join(c, remote); });
      });
    });
  }

  /** Första gången på enheten: valvet vinner där båda har något; det som bara finns här skickas till valvet. */
  function join(c, remote) {
    write(KEY, c);
    var local = collect(), merged = JSON.parse(JSON.stringify(remote || {}));
    Object.keys(local).forEach(function (k) { if (!filled(merged[k])) merged[k] = local[k]; });
    // Connects TV:ar: både de som finns här och de i valvet.
    if (window.ConnectWebb) {
      merged['connect.tvs'] = ConnectWebb.mergeTvs(local['connect.tvs'], (remote || {})['connect.tvs'], []);
    }
    var reload = apply(merged);
    write(SNAP, remote || {});
    return sync().then(function (st) { st.reload = st.reload || reload; st.changed = true; st.loggedIn = true; return st; });
  }

  // MARK: - Koppla en ny enhet (2026-12-10): kopplingskod och QR-kod i stället för huvudfrasen
  //
  // En inloggad enhet gör en kod på 10 tecken (ABCDE-FGHJK). Koden → PBKDF2 (100 000 varv) → id, nyckel och token för
  // en tillfällig post i valvet, med valvets id, nyckel och token krypterade i (aldrig huvudfrasen). Den nya enheten
  // skriver koden (eller skannar QR-koden, som öppnar My TV med ?koppla=<kod>), läser posten och loggas in. Posten
  // gäller i 10 minuter och skrivs över ("använd") så fort den nya enheten har kopplats eller fönstret stängs.

  var PAIR_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PAIR_TTL = 600000;
  function pairNorm(code) {
    return String(code || '').toUpperCase().split('')
      .filter(function (ch) { return PAIR_ABC.indexOf(ch) >= 0; }).join('');
  }
  function pairCfg(code, url) {
    return crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']).then(function (b) {
      return crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('orti-koppla:v1'), iterations: 100000}, b, 640);
    }).then(function (bits) {
      var h = hex(bits);
      return {id: h.slice(0, 32), key: h.slice(32, 96), token: h.slice(96, 160), url: url || ''};
    });
  }
  function pairBurn(pc) {
    return req(pc, 'GET').then(function (r) {
      if (r.status !== 200) return;
      return seal(pc, {v: 1, used: true}).then(function (b) { b.rev = r.rev; return req(pc, 'PUT', b); });
    }).catch(function () {});
  }
  /** Gör en kopplingskod: {code, link, exp, stop()}. stop() gör koden oanvändbar. */
  function pairStart() {
    var c = cfg();
    if (!c) return Promise.reject(new Error('logga in i valvet här först'));
    var b = crypto.getRandomValues(new Uint8Array(10)), code = '';
    for (var i = 0; i < 10; i++) code += PAIR_ABC[b[i] % PAIR_ABC.length];
    var exp = Date.now() + PAIR_TTL;
    return pairCfg(code, c.url).then(function (pc) {
      return seal(pc, {v: 1, exp: exp, c: {id: c.id, key: c.key, token: c.token, url: c.url || ''}}).then(function (bx) {
        return req(pc, 'PUT', bx);
      }).then(function (w) {
        if (w.status === 409) throw new Error('försök igen');
        if (!w.ok) throw new Error(w.error || 'valvet sparade inte (' + w.status + ')');
        var home = (window.WEBB_home || String)('index.html');
        // Ett valv på en egen adress: adressen följer med i länken (en skriven kod går till standardadressen).
        return {code: code, exp: exp, link: new URL(home, document.baseURI).href + '?koppla=' + code + (c.url ? '&valv=' + encodeURIComponent(c.url) : ''),
          stop: function () { return pairBurn(pc); }};
      });
    });
  }
  /** Kopplar den här enheten med en kod från en annan enhet. Svarar som login (st.loggedIn). */
  function pairJoin(code, url) {
    if (!window.crypto || !crypto.subtle) return Promise.reject(new Error('webbläsaren saknar kryptering (kräver https)'));
    code = pairNorm(code);
    if (code.length !== 10) return Promise.reject(new Error('koden har 10 tecken'));
    url = /^https?:\/\/[^\s]+$/i.test(url || '') ? String(url).replace(/\/+$/, '') : '';
    return pairCfg(code, url).then(function (pc) {
      return req(pc, 'GET').then(function (r) {
        if (r.status === 404 || r.status === 403) throw new Error('koden finns inte – stämmer den?');
        if (r.status !== 200) throw new Error(r.error || 'valvet svarade ' + r.status);
        return open(pc, r).then(function (p) {
          if (!p || p.used || !p.c) throw new Error('koden är redan använd – gör en ny');
          if (p.exp < Date.now()) throw new Error('koden har gått ut – gör en ny');
          var c = {id: p.c.id, key: p.c.key, token: p.c.token, url: p.c.url || ''};
          return req(c, 'GET').then(function (vr) {
            if (vr.status !== 200) throw new Error(vr.error || 'valvet svarade ' + vr.status);
            return open(c, vr);
          }).then(function (remote) {
            pairBurn(pc);
            return join(c, remote);
          });
        });
      });
    });
  }

  function logout() { LS.removeItem(KEY); LS.removeItem(SNAP); emit({ok: true, off: true}); }

  // MARK: - Kopplingsboken (webb/valvet.html): konton, e-post och anteckningar per koppling
  //
  // En egen post i samma valv, med ett eget id och en egen token härledda ur valvets (så att samma huvudfras räcker),
  // och krypterad med samma nyckel. Den ligger skild från nycklarna så att äldre My TV-versioner, som skriver tillbaka
  // bara de nycklar de känner till, aldrig kan radera den. Formen: {v: 1, not: {<koppling>: {<fält>: text, at}},
  // egna: [{id, namn, vad, kategori, at}]}.

  function bookCfg(c) {
    return Promise.all([
      crypto.subtle.digest('SHA-256', enc.encode('orti-valv-bok:' + c.id)),
      crypto.subtle.digest('SHA-256', enc.encode('orti-valv-bok-token:' + c.token))
    ]).then(function (b) { return {id: hex(b[0]).slice(0, 32), token: hex(b[1]), key: c.key, url: c.url}; });
  }
  function bookGet(bc) {
    return req(bc, 'GET').then(function (r) {
      if (r.status === 404) return {data: {v: 1, not: {}, egna: []}, rev: undefined};
      if (r.status !== 200) throw new Error(r.error || 'valvet svarade ' + r.status);
      return open(bc, r).then(function (d) {
        d = d && typeof d === 'object' ? d : {};
        d.v = 1; d.not = d.not || {}; d.egna = d.egna || [];
        return {data: d, rev: r.rev};
      });
    });
  }
  /** Hämtar kopplingsboken: {data, rev}. */
  function bookLoad() {
    var c = cfg();
    if (!c) return Promise.reject(new Error('inte inloggad i valvet'));
    return bookCfg(c).then(bookGet);
  }
  /** Läser senaste boken, låter change(data) ändra den och sparar; försöker igen om en annan enhet hann före. */
  function bookUpdate(change) {
    var c = cfg();
    if (!c) return Promise.reject(new Error('inte inloggad i valvet'));
    return bookCfg(c).then(function (bc) {
      return (function attempt(left) {
        return bookGet(bc).then(function (cur) {
          change(cur.data);
          return seal(bc, cur.data).then(function (b) {
            b.rev = cur.rev;
            return req(bc, 'PUT', b);
          }).then(function (w) {
            if (w.status === 409 && left > 0) return attempt(left - 1);
            if (!w.ok) throw new Error(w.error || 'valvet sparade inte (' + w.status + ')');
            return cur.data;
          });
        });
      })(3);
    });
  }

  // MARK: - Egna poster (t.ex. hushållsbudgeten, webb/budget.js)
  //
  // Som kopplingsboken: en egen post per namn i samma valv, med id och token härledda ur valvets och krypterad med
  // samma nyckel. Innehållet stannar inte i webbläsaren (bara i minnet medan sidan är öppen), och det publika repot
  // har bara koden. Valvet tar högst 64 kB per post, så stora saker delas upp (budgeten: en post per år).

  function postCfg(c, name) {
    return Promise.all([
      crypto.subtle.digest('SHA-256', enc.encode('orti-valv-post:' + name + ':' + c.id)),
      crypto.subtle.digest('SHA-256', enc.encode('orti-valv-post-token:' + name + ':' + c.token))
    ]).then(function (b) { return {id: hex(b[0]).slice(0, 32), token: hex(b[1]), key: c.key, url: c.url}; });
  }
  /**
   * En egen post: load() → {data (null om posten inte finns), rev}; save(data, rev) → {rev, at}. Hann en annan enhet
   * spara emellan blir felet {konflikt: true, data, rev} med det som ligger i valvet nu.
   */
  function post(name) {
    function pc() {
      var c = cfg();
      return c ? postCfg(c, name) : Promise.reject(new Error('inte inloggad i valvet'));
    }
    return {
      load: function () {
        return pc().then(function (p) {
          return req(p, 'GET').then(function (r) {
            if (r.status === 404) return {data: null, rev: undefined};
            if (r.status !== 200) throw new Error(r.error || 'valvet svarade ' + r.status);
            return open(p, r).then(function (d) { return {data: d, rev: r.rev, at: r.at}; });
          });
        });
      },
      save: function (data, rev) {
        return pc().then(function (p) {
          return seal(p, data).then(function (b) {
            b.rev = rev;
            return req(p, 'PUT', b);
          }).then(function (w) {
            if (w.status === 409) {
              return open(p, w).then(function (d) {
                var e = new Error('ändrad på en annan enhet'); e.konflikt = true; e.data = d; e.rev = w.rev; throw e;
              });
            }
            if (w.status === 413) throw new Error('för stort för valvet');
            if (!w.ok) throw new Error(w.error || 'valvet sparade inte (' + w.status + ')');
            return {rev: w.rev, at: w.at};
          });
        });
      }
    };
  }

  /**
   * Ett eget konto hos en annan O.R.T.I.-server (t.ex. bilservern, webb/bil.js): id och token härledda ur valvets, så
   * att samma huvudfras räcker överallt. Servern ser aldrig valvets nyckel: svarar {id, token} (ingen nyckel).
   */
  function ident(name) {
    var c = cfg();
    if (!c) return Promise.reject(new Error('inte inloggad i valvet'));
    return Promise.all([
      crypto.subtle.digest('SHA-256', enc.encode('orti-server:' + name + ':' + c.id)),
      crypto.subtle.digest('SHA-256', enc.encode('orti-server-token:' + name + ':' + c.token))
    ]).then(function (b) { return {id: hex(b[0]).slice(0, 32), token: hex(b[1])}; });
  }

  /** Det som ligger i valvet efter senaste synken (värdena stannar i den här webbläsaren, som de andra nycklarna). */
  function contents() { return read(SNAP, {}) || {}; }

  /** Synkar när sidan öppnas, när den kommer tillbaka, och var tredje minut medan den syns. */
  function auto(onReload) {
    function go() {
      if (!cfg() || document.hidden) return;
      sync().then(function (st) { if (st.reload && onReload) onReload(st); });
    }
    go();
    document.addEventListener('visibilitychange', go);
    setInterval(go, 180000);
  }

  return {
    on: function () { return !!cfg(); },
    status: function () { var c = cfg(); return c ? {url: base(c), at: c.at || 0, err: c.err || ''} : null; },
    defaultUrl: DEFAULT_URL,
    login: login, logout: logout, sync: sync, auto: auto,
    pair: {start: pairStart, join: pairJoin, norm: pairNorm},
    /** Namnen på det som ligger i valvet (aldrig värdena). */
    names: function () { var o = contents(); return Object.keys(o).filter(function (k) { return filled(o[k]); }).sort(); },
    contents: contents,
    book: {load: bookLoad, update: bookUpdate},
    post: post,
    ident: ident,
    /** Valvets id, token och nyckel (inte huvudfrasen), för att koppla valvet till en TV (valvet.js → shared/valvtv.js). */
    share: function () { var c = cfg(); return c ? {id: c.id, key: c.key, token: c.token, url: c.url || ''} : null; },
    listen: function (f) { listeners.push(f); }
  };
})();
