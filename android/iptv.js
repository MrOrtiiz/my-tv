/*
 * IPTV-appen på Android (Xiaomi-stickan på jobbet): det lilla av Samsungs tizen-API som iptv/app.js använder, ovanpå
 * bryggan window.FMTVAndroid (MainActivity). Läses före iptv/:s egna skript (android/iptv.html och den inbyggda kopian),
 * så att koden i iptv/ är densamma som på The Frame. ES5.
 *
 *   getRequestedAppControl()   det Free My TV skickade med: {link, play} (Intent-extra, FMTVAndroid.intentData)
 *   getAppInfo / launch        tillbaka till startskärmen (Free My TV Kontor) när man backar ur appen
 *   exit()                     stänger appen
 *   tvinputdevice.registerKey  behövs inte: MainActivity skickar Samsungs tangentkoder (Tillbaka 10009, kanal, media)
 *
 * En ny öppning medan appen redan körs kommer som händelsen 'appcontrol' (MainActivity.onNewIntent), som på Samsung.
 */
(function () {
  'use strict';
  var A = window.FMTVAndroid;
  if (!A || window.tizen) return;
  var HOME = 'FreeMyTVio.FreeMyTV';   // iptv/app.js frågar efter Free My TV med Samsungs app-id

  function data() {
    var o = {};
    try { o = JSON.parse(A.intentData() || '{}') || {}; } catch (e) {}
    var out = [];
    for (var k in o) if (o.hasOwnProperty(k) && o[k]) out.push({key: k, value: [String(o[k])]});
    return out;
  }

  window.tizen = {
    application: {
      getCurrentApplication: function () {
        return {
          appInfo: {id: 'io.freemytv.iptv'},
          getRequestedAppControl: function () { return {appControl: {data: data()}}; },
          exit: function () { try { A.finishApp(); } catch (e) {} }
        };
      },
      getAppInfo: function (id) {
        if (id === HOME) return {id: HOME};
        throw new Error('NotFoundError');
      },
      launch: function (id, ok, fail) {
        if (id !== HOME) { if (fail) fail(new Error('NotFoundError')); return; }
        try { A.exitHome(); if (ok) ok(); } catch (e) { if (fail) fail(e); }
      }
    },
    tvinputdevice: {registerKey: function () {}}
  };
})();
