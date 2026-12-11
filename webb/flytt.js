/*
 * My TV på webben flyttar från raw.githack.com till en egen adress (Yuris ja 2026-12-11, granskningen).
 *
 * Varför: raw.githack.com delas av alla GitHub-projekt, så webbläsarens lagring där (nycklarna i webb.*) kan läsas av
 * vilken annan githack-sida som helst. githack visar dessutom en varningssida, och offlinedelen (sw.js) startar inte.
 * På en egen adress har My TV sin egen lagring.
 *
 * Så går flytten till (en gång per webbläsare/app):
 *  - Gamla adressen (raw.githack.com): ett ark "O.R.T.I. har fått en ny adress". Flytta nu → allt i webb.* utom valvets
 *    inloggning och cacher läggs KRYPTERAT i valvet (egen post, samma huvudfras), sedan raderas webb.* här, och sidan
 *    går till nya adressen. Efter det skickar gamla länken alltid vidare. Utan valvinloggning: flytta utan inställningar.
 *  - Nya adressen: inte inloggad i valvet → ett ark som ber om huvudfrasen. Valvet fyller i nycklarna som vanligt, och
 *    flyttposten fyller i resten (favoriter, grupper, utseende, rutor) där inget redan finns.
 * Ingenting skickas i adressen (inga nycklar i länkar eller historik).
 */
(function () {
  'use strict';
  var NY = 'https://orti-hem.pages.dev';
  var GAMMAL = location.hostname === 'raw.githack.com';
  var NYHOST = location.origin === NY || /^localhost$|^127\.0\.0\.1$/.test(location.hostname) && /[?&]flyttest=1/.test(location.search);
  if (!GAMMAL && !NYHOST) return;

  var LS = window.localStorage;
  var file = (/\/webb\/([^\/]*)$/.exec(location.pathname) || [])[1] || 'index.html';
  var kind = /mobil/.test(file) || /iPhone|iPad|Android/.test(navigator.userAgent) ? 'mobil' : 'dator';
  var POST = 'flytt-' + kind, KLAR = 'webb.flytt.klar', FLYTTAD = 'webb.flyttad';

  function get(k) { try { return LS.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { LS.setItem(k, v); } catch (e) {} }
  function dest() { return NY + '/webb/' + file + location.hash; }

  // Gamla adressen efter flytten: direkt vidare (innan något annat hinner köras).
  if (GAMMAL && get(FLYTTAD)) { location.replace(dest()); return; }
  if (NYHOST && get(KLAR)) return;

  // Det som tas med: allt My TV-eget utom valvets inloggning (den görs med huvudfrasen), cacher och versionsminnet.
  function med(k) {
    return /^webb\./.test(k) && !/^webb\.(valv$|valv\.snap$|pin\.|flytt)/.test(k) && !/cache/i.test(k);
  }

  // MARK: - Arket (Apple-stil: systemtypsnitt, frostat glas, 44 pt knappar)

  function sheet(rubrik, text, knappar, falt) {
    var bg = document.createElement('div');
    bg.setAttribute('role', 'dialog');
    bg.setAttribute('aria-modal', 'true');
    bg.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-end;justify-content:center;' +
      'background:rgba(0,0,0,.45);font:17px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text",Inter,system-ui,sans-serif;' +
      'padding:16px;padding-bottom:max(16px,env(safe-area-inset-bottom))';
    var box = document.createElement('div');
    box.style.cssText = 'width:100%;max-width:440px;background:rgba(28,30,36,.92);-webkit-backdrop-filter:blur(24px);' +
      'backdrop-filter:blur(24px);color:#f5f5f7;border-radius:20px;padding:24px 20px 16px;box-shadow:0 20px 60px rgba(0,0,0,.5)';
    var h = document.createElement('h2');
    h.textContent = rubrik;
    h.style.cssText = 'margin:0 0 8px;font-size:22px;font-weight:700;letter-spacing:-.01em';
    var p = document.createElement('p');
    p.textContent = text;
    p.style.cssText = 'margin:0 0 16px;color:#c7c7cc';
    var msg = document.createElement('p');
    msg.setAttribute('aria-live', 'polite');
    msg.style.cssText = 'margin:0 0 12px;color:#ffb340;min-height:0';
    box.appendChild(h); box.appendChild(p);
    var input = null;
    if (falt) {
      input = document.createElement('input');
      input.type = 'password';
      input.autocomplete = 'current-password';
      input.placeholder = falt;
      input.setAttribute('aria-label', falt);
      input.style.cssText = 'width:100%;box-sizing:border-box;font-size:17px;padding:12px 14px;border-radius:12px;border:1px solid #3a3a3c;' +
        'background:#1c1c1e;color:#f5f5f7;margin:0 0 12px';
      box.appendChild(input);
    }
    box.appendChild(msg);
    knappar.forEach(function (k, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = k[0];
      b.style.cssText = 'display:block;width:100%;min-height:50px;margin:0 0 8px;border:0;border-radius:14px;font-size:17px;font-weight:600;' +
        'font-family:inherit;cursor:pointer;' + (i === 0 ? 'background:#e8b04a;color:#02060d' : 'background:#2c2c2e;color:#f5f5f7');
      b.onclick = function () {
        var all = box.querySelectorAll('button');
        Array.prototype.forEach.call(all, function (x) { x.disabled = true; });
        Promise.resolve().then(function () { return k[1](input ? input.value : ''); }).then(function (keep) {
          if (!keep) bg.remove();
        }, function (e) {
          msg.textContent = (e && e.message) || String(e);
          Array.prototype.forEach.call(all, function (x) { x.disabled = false; });
        });
      };
      box.appendChild(b);
    });
    bg.appendChild(box);
    (document.body || document.documentElement).appendChild(bg);
    if (input) input.focus();
  }

  function whenReady(f) {
    if (document.readyState === 'complete') setTimeout(f, 300);
    else window.addEventListener('load', function () { setTimeout(f, 300); });
  }

  // MARK: - Gamla adressen

  function radera() {
    var keys = [];
    for (var i = 0; i < LS.length; i++) { var k = LS.key(i); if (/^webb\./.test(k)) keys.push(k); }
    keys.forEach(function (k) { try { LS.removeItem(k); } catch (e) {} });
    set(FLYTTAD, String(Date.now()));
    try { if (window.caches) caches.keys().then(function (n) { n.forEach(function (x) { caches.delete(x); }); }); } catch (e) {}
  }

  function packa() {
    var o = {};
    for (var i = 0; i < LS.length; i++) { var k = LS.key(i); if (med(k)) o[k] = get(k); }
    return o;
  }

  function flyttaGammal() {
    var V = window.Valv;
    if (!V || !V.on()) {
      return new Promise(function (res) {
        sheet('Flytta utan inställningar?',
          'Den här webbläsaren är inte inloggad i valvet, så favoriter och inställningar kan inte följa med. ' +
          'På nya adressen loggar du in med huvudfrasen, så kommer nycklarna med därifrån.',
          [['Flytta ändå', function () { radera(); location.replace(dest()); return true; }],
            ['Avbryt', function () { return false; }]]);
        res(false);
      });
    }
    var data = packa();
    var json = JSON.stringify({v: 1, at: Date.now(), fran: file, data: data});
    if (json.length > 60000) {
      // Valvet tar högst 64 kB per post: de största posterna (oftast listor som byggs upp igen) får stanna.
      var keys = Object.keys(data).sort(function (a, b) { return (data[b] || '').length - (data[a] || '').length; });
      while (json.length > 60000 && keys.length) {
        delete data[keys.shift()];
        json = JSON.stringify({v: 1, at: Date.now(), fran: file, data: data});
      }
    }
    var post = V.post(POST);
    return V.sync().catch(function () {}).then(function () {
      return post.load();
    }).then(function (r) {
      return post.save(JSON.parse(json), r.rev).catch(function (e) {
        if (e && e.konflikt) return post.save(JSON.parse(json), e.rev);
        throw e;
      });
    }).then(function () {
      radera();
      location.replace(dest());
      return true;
    });
  }

  if (GAMMAL) {
    whenReady(function () {
      try { if (sessionStorage.getItem('webb.flytt.senare')) return; } catch (e) {}
      sheet('O.R.T.I. har fått en ny adress',
        'Den nya adressen är bara din, så ingen annan sida kan läsa dina nycklar. Tryck Flytta nu: favoriter och ' +
        'inställningar följer med krypterat via valvet, och allt raderas härifrån. Lägg sedan nya sidan på hemskärmen.',
        [['Flytta nu', flyttaGammal],
          ['Senare', function () { try { sessionStorage.setItem('webb.flytt.senare', '1'); } catch (e) {} return false; }]]);
    });
    return;
  }

  // MARK: - Nya adressen

  function hamta() {
    var V = window.Valv;
    return Promise.all([V.post('flytt-mobil').load(), V.post('flytt-dator').load()]).then(function (r) {
      // Den här enhetens sort först, sedan den andra för det som fortfarande saknas.
      var mine = kind === 'mobil' ? r[0] : r[1], other = kind === 'mobil' ? r[1] : r[0];
      var n = 0;
      [mine, other].forEach(function (x) {
        var d = x && x.data && x.data.data;
        if (!d) return;
        Object.keys(d).forEach(function (k) {
          if (med(k) && get(k) === null && typeof d[k] === 'string') { set(k, d[k]); n++; }
        });
      });
      return n;
    });
  }

  function klar() { set(KLAR, String(Date.now())); }

  whenReady(function () {
    var V = window.Valv;
    if (!V) return;
    // Valvet och kopplingar har en egen inloggning; där hämtas flytten först efter den (nästa gång My TV öppnas).
    if (V.on() || file === 'valvet.html') {
      if (!V.on()) return;
      hamta().then(function (n) { klar(); if (n) location.reload(); }, function () {});
      return;
    }
    sheet('Välkommen till nya adressen',
      'Skriv din huvudfras till O.R.T.I.-valvet en gång, så kommer nycklar, favoriter och inställningar tillbaka.',
      [['Logga in', function (fras) {
        return V.login(fras).then(function (r) {
          if (r && r.nytt) throw new Error('Inget valv hittades för den frasen. Kontrollera stavningen.');
          return V.sync();
        }).then(hamta).then(function () { klar(); location.reload(); return true; });
      }], ['Inte nu', function () { return false; }]],
      'Huvudfras');
  });
})();
