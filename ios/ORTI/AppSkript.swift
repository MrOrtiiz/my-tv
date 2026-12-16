// JavaScript som appen lägger in i My TV:s sidor (alla ramar, före sidans egna skript).
// Bara i appen: Safari och genvägen på hemskärmen påverkas inte.

import Foundation

enum AppSkript {
    static func kalla(version: String) -> String { flagga(version) + vakenSkarm + ljudet }

    /// Sidorna ser att de körs i appen.
    private static func flagga(_ version: String) -> String {
        """
        window.ORTI_APP = {plattform: 'ios', version: '\(version)'};
        document.documentElement && document.documentElement.classList.add('orti-app');

        """
    }

    /// Håll skärmen tänd (Jobbet, Vila → Håll skärmen tänd): navigator.wakeLock går via appen
    /// (UIApplication.isIdleTimerDisabled), eftersom Wake Lock inte är att lita på i en app-webbvy.
    /// Samma API som förut, så vila.js och tv-web.js är oförändrade. Släpps när sidan döljs, som i webbläsaren.
    private static let vakenSkarm = """
    (function () {
      var h = window.webkit && webkit.messageHandlers && webkit.messageHandlers.orti;
      if (!h) return;
      var n = 0, aktiva = {};
      function skicka(id, pa) { try { h.postMessage({typ: 'vaken', id: id, pa: pa}); } catch (e) {} }
      function Las(id) { this.type = 'screen'; this.released = false; this.onrelease = null; this._id = id; this._l = []; }
      Las.prototype.addEventListener = function (t, f) { if (t === 'release' && f) this._l.push(f); };
      Las.prototype.removeEventListener = function (t, f) { this._l = this._l.filter(function (x) { return x !== f; }); };
      Las.prototype.release = function () {
        if (this.released) return Promise.resolve();
        this.released = true; delete aktiva[this._id]; skicka(this._id, false);
        var self = this, ev = {type: 'release', target: this};
        if (typeof this.onrelease === 'function') { try { this.onrelease(ev); } catch (e) {} }
        this._l.forEach(function (f) { try { f.call(self, ev); } catch (e) {} });
        return Promise.resolve();
      };
      var wl = {request: function () {
        if (document.hidden) return Promise.reject(new DOMException('Sidan syns inte', 'NotAllowedError'));
        var id = Date.now().toString(36) + '-' + (++n) + '-' + Math.random().toString(36).slice(2, 7);
        var l = new Las(id); aktiva[id] = l; skicka(id, true);
        return Promise.resolve(l);
      }};
      try { Object.defineProperty(navigator, 'wakeLock', {value: wl, configurable: true}); } catch (e) {}
      function slappAlla() { Object.keys(aktiva).forEach(function (k) { aktiva[k].release(); }); }
      document.addEventListener('visibilitychange', function () { if (document.hidden) slappAlla(); });
      window.addEventListener('pagehide', slappAlla);
    })();

    """

    /// Ljudet: sidan ber om 'ambient' (Spotify fortsätter när O.R.T.I. öppnas), men då tystnar IPTV med
    /// ljudknappen av och när skärmen låses. Medan en lång video eller ljud med ljud spelar (IPTV, filmer)
    /// blir sessionen 'playback' i stället, så att ljudet fortsätter i bakgrunden. Sedan tillbaka till sidans val.
    /// Hej ORTI:s 'play-and-record' går alltid före. Introt (tyst, 4 s) räknas inte.
    private static let ljudet = """
    (function () {
      var as = navigator.audioSession;
      if (!as) return;
      var p = Object.getPrototypeOf(as), d = Object.getOwnPropertyDescriptor(p, 'type');
      if (!d || !d.get || !d.set) return;
      var onskat = d.get.call(as), spelar = [], sagt = false;
      var h = window.webkit && webkit.messageHandlers && webkit.messageHandlers.orti;
      function satt(t) { try { if (d.get.call(as) !== t) d.set.call(as, t); } catch (e) {} }
      function uppdatera() {
        spelar = spelar.filter(function (m) { return !m.paused && !m.ended && !m.muted && m.isConnected; });
        satt(spelar.length && onskat !== 'play-and-record' ? 'playback' : onskat);
        if (h && sagt !== !!spelar.length) { sagt = !!spelar.length; try { h.postMessage({typ: 'ljud', pa: sagt}); } catch (e) {} }
      }
      try {
        Object.defineProperty(as, 'type', {configurable: true,
          get: function () { return d.get.call(as); },
          set: function (t) { onskat = t; uppdatera(); }});
      } catch (e) { return; }
      function lang(m) { return m.duration === Infinity || m.duration > 60; }
      document.addEventListener('playing', function (e) {
        var m = e.target;
        if (m && (m.tagName === 'VIDEO' || m.tagName === 'AUDIO') && !m.muted && lang(m) && spelar.indexOf(m) < 0) spelar.push(m);
        uppdatera();
      }, true);
      ['pause', 'ended', 'emptied', 'volumechange'].forEach(function (t) {
        document.addEventListener(t, function () { setTimeout(uppdatera, 0); }, true);
      });
    })();

    """
}
