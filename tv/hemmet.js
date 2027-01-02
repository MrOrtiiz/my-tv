/*
 * Hemmet (2026-12-31, Yuri: "bilderna som visas på paddan inte finns på github öppet utan på den lokala"): lägenhetens
 * bilder och ritning kommer från Mac minin hemma (orti-core docs/HEMMET.md, GET <dörren>/hemmet/<fil>), inte från repot. ES5.
 *
 *   Paddan   Biljetten ligger i fmtv.hjarnan (shared/hjarnan.js, Valvet → TV:arna → Paddan → Koppla hjärnan). Allt sparas på
 *            plattan (IndexedDB), så att lägenheten syns även när Mac minin är av. Resten hämtas i lugn och ro efter starten.
 *   webben   Paddan-fliken använder webbens egen biljett (webb.hjarnan, via Tailscale). Inget sparas i webbläsaren:
 *            raw.githack delas med andra sidor.
 *   mappen   Filerna är borttagna ur repot (2026-12-31). Ligger de i mappen på en dator (tools/hem3d/LAGENHETEN.md) används
 *            de som reserv, så att testerna och förhandsvisningen går att köra där.
 *
 * lista.json = {orti: 'hemmet/1', version, filer: {namn: hash}}, gjord av tools/hem3d/hemmet.mjs.
 * Hemmet.data(klar(ok)) laddar window.HEM3D_HUS; Hemmet.skript('inred' | 'modell', klar(ok)) HEM3D_INRED och HUS3D_MODELL;
 * Hemmet.adress(namn, klar(url)) en bild ('' = går inte att hämta); Hemmet.varfor() säger vad som saknas.
 */
var Hemmet = (function () {
  'use strict';
  var ROT = (function () { try { var s = document.currentScript && document.currentScript.src; return s ? s.replace(/[^\/]*$/, '') : ''; } catch (e) { return ''; } })();
  var DATA = {hus: ['hus-data.json', 'HEM3D_HUS', 'hem3d/hus-data.js'], inred: ['inred-data.json', 'HEM3D_INRED', 'hem3d/inred-data.js'], modell: ['hus3d-modell.json', 'HUS3D_MODELL', 'hus3d-modell.js']};
  // Bilderna som får ligga öppet (väder, ugglan): aldrig härifrån
  var PRIVAT = /^(dag|kvall|skugga\d?|l-[a-z]+|n-[a-z]+-[dk])\.webp$|^inred\//;
  var FILNAMN = /^(?:[a-z0-9][a-z0-9-]*\/)?[a-z0-9][a-z0-9_-]*\.(webp|png|json)$/;
  var lista = null, ny = null, db = null, startad = 0, vantar = [], nere = 0, nekad = '', fel = '', urler = {}, laddas = {}, hamtar = false, vilar = null;

  function las(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  /** Adressen och biljetten, eller null. */
  function vag() {
    var c = window.WEBB ? las('webb.hjarnan') : las('fmtv.hjarnan');
    if (!c || typeof c.url !== 'string' || !/^oc_[A-Za-z0-9_-]{16,}$/.test(c.biljett || '')) return null;
    if (window.WEBB ? !/^https:\/\/[a-z0-9.-]+$/i.test(c.url) : !(c.filer instanceof Array) || c.filer.indexOf('hemmet') < 0) return null;
    return c;
  }
  function okLista(l) {
    if (!l || l.orti !== 'hemmet/1' || !l.version || !l.filer) return false;
    for (var k in l.filer) if (!FILNAMN.test(k)) return false;
    return !!l.filer['hus-data.json'];
  }
  /** En fil från Mac minin: klar(svar) eller klar(null). Svarar den inte väntar vi en halv minut innan vi frågar igen. */
  function mac(fil, typ, klar) {
    var c = vag(), x;
    if (!c) { fel = 'Den här skärmen är inte kopplad till Mac minin'; klar(null); return; }
    if (nekad === c.biljett) { klar(null); return; }
    if (Date.now() < nere) { klar(null); return; }
    x = new XMLHttpRequest();
    function slut(v) { if (klar) { var f = klar; klar = null; f(v); } }
    function borta() { nere = Date.now() + 30000; fel = 'Mac minin svarar inte'; slut(null); }
    try {
      x.open('GET', c.url + '/hemmet/' + fil, true);
      x.setRequestHeader('Authorization', 'Bearer ' + c.biljett);
      x.responseType = typ === 'json' ? 'text' : 'blob';
      x.timeout = 15000;
      x.onload = function () {
        if (x.status === 401 || x.status === 403) { nekad = c.biljett; fel = 'Mac minin känner inte igen den här skärmen. Koppla den igen i Valvet'; slut(null); return; }
        if (x.status === 429 || x.status >= 500) { borta(); return; }
        if (x.status !== 200) { fel = 'Filen ' + fil + ' saknas på Mac minin'; slut(null); return; }
        if (typ !== 'json') { slut(x.response); return; }
        var v = null; try { v = JSON.parse(x.responseText); } catch (e) { fel = 'Filen ' + fil + ' går inte att läsa'; }
        slut(v);
      };
      x.onerror = x.ontimeout = borta;
      x.send(null);
    } catch (e) { borta(); }
  }

  // MARK: - Sparat på plattan

  function oppnaDb(klar) {
    if (window.WEBB || !window.indexedDB) { klar(); return; }
    var q, gjort = false;
    function slut(d) { if (!gjort) { gjort = true; db = d || null; klar(); } }
    setTimeout(function () { slut(null); }, 4000);
    try {
      q = indexedDB.open('orti-hemmet', 1);
      q.onupgradeneeded = function () { q.result.createObjectStore('f'); };
      q.onsuccess = function () { slut(q.result); };
      q.onerror = q.onblocked = function () { slut(null); };
    } catch (e) { slut(null); }
  }
  function hittaDb(k, klar) {
    if (!db) { klar(null); return; }
    try {
      var q = db.transaction('f').objectStore('f').get(k);
      q.onsuccess = function () { klar(q.result === undefined ? null : q.result); };
      q.onerror = function () { klar(null); };
    } catch (e) { klar(null); }
  }
  function sparaDb(k, v, klar) {
    if (!db) { if (klar) klar(false); return; }
    try {
      var t = db.transaction('f', 'readwrite');
      t.objectStore('f').put(v, k);
      t.oncomplete = function () { if (klar) klar(true); };
      t.onerror = t.onabort = function () { if (klar) klar(false); };
    } catch (e) { if (klar) klar(false); }
  }
  /** Plattans kopia, annars Mac minin (och spara). l = listan som gäller. */
  function hamta(l, namn, typ, klar) {
    var k = namn + '@' + l.filer[namn];
    hittaDb(k, function (v) {
      if (v) { klar(v); return; }
      mac(namn, typ, function (w) { if (w) sparaDb(k, w); klar(w); });
    });
  }

  // MARK: - Starten och nya versioner

  function start(klar) {
    if (startad === 2) { klar(); return; }
    vantar.push(klar);
    if (startad) return;
    startad = 1;
    function slut() {
      startad = 2;
      var v = vantar; vantar = [];
      for (var i = 0; i < v.length; i++) v[i]();
      if (db) setTimeout(kolla, 20000);
    }
    oppnaDb(function () {
      if (!vag()) { fel = 'Den här skärmen är inte kopplad till Mac minin'; slut(); return; }
      hittaDb('lista', function (l) {
        if (okLista(l)) { lista = l; slut(); return; }
        mac('lista.json', 'json', function (m) { if (okLista(m)) { lista = m; sparaDb('lista', m); } slut(); });
      });
    });
  }
  /** Paddan: finns det en ny version på Mac minin? Hämta det som saknas, en fil i taget, och byt när allt är framme. */
  function kolla() {
    if (!db || hamtar || !vag()) return;
    hamtar = true;
    mac('lista.json', 'json', function (m) {
      if (!okLista(m)) { hamtar = false; return; }
      if (!lista) { lista = m; sparaDb('lista', m); }
      var q, namn = [], k;
      try { q = db.transaction('f').objectStore('f').getAllKeys(); } catch (e) { hamtar = false; return; }
      q.onerror = function () { hamtar = false; };
      q.onsuccess = function () {
        var har = {}, i;
        for (i = 0; i < q.result.length; i++) har[q.result[i]] = 1;
        for (k in m.filer) if (k.indexOf('hemma3d/') !== 0 && !har[k + '@' + m.filer[k]]) namn.push(k);   // hemma3d/ = webbens Hemma i 3D, inte plattans
        i = 0;
        (function nasta() {
          if (i >= namn.length) { klart(m, q.result); return; }
          var f = namn[i++];
          mac(f, /json$/.test(f) ? 'json' : 'blob', function (v) {
            if (!v) { hamtar = false; return; }   // nästa kontroll fortsätter där den slutade
            sparaDb(f + '@' + m.filer[f], v, function (ok) { if (!ok) { hamtar = false; fel = 'Plattans minne är fullt'; return; } setTimeout(nasta, 60); });
          });
        })();
      };
    });
  }
  function klart(m, fanns) {
    var bytt = lista.version !== m.version;
    sparaDb('lista', m, function (ok) {
      hamtar = false;
      if (!ok) return;
      try {   // gamla versioners filer
        var t = db.transaction('f', 'readwrite').objectStore('f'), i, d;
        for (i = 0; i < fanns.length; i++) { d = String(fanns[i]).split('@'); if (d[1] && m.filer[d[0]] !== d[1]) t['delete'](fanns[i]); }
      } catch (e) {}
      if (bytt) ny = m.version;
    });
  }
  setInterval(function () {
    if (startad !== 2 || document.hidden) return;
    if (ny && vilar && vilar()) { ny = null; try { location.reload(); } catch (e) {} return; }
    if (Date.now() - (kolla.at || 0) > 1800000) { kolla.at = Date.now(); kolla(); }
  }, 60000);

  // MARK: - Det sidan frågar efter

  function repo(d, klar) {
    var sc = document.createElement('script');
    sc.src = ROT + d[2];
    sc.onload = function () { klar(!!window[d[1]]); };
    sc.onerror = function () { if (sc.parentNode) sc.parentNode.removeChild(sc); klar(false); };
    document.body.appendChild(sc);
  }
  function skript(vad, klar) {
    var d = DATA[vad];
    if (window[d[1]]) { klar(true); return; }
    if (laddas[vad]) { laddas[vad].push(klar); return; }
    laddas[vad] = [klar];
    function slut(ok) { var v = laddas[vad]; laddas[vad] = null; for (var i = 0; i < v.length; i++) v[i](ok); }
    start(function () {
      if (!lista || !lista.filer[d[0]]) { repo(d, slut); return; }
      hamta(lista, d[0], 'json', function (v) { if (v) { window[d[1]] = v; slut(true); } else repo(d, slut); });
    });
  }
  /** engang: egen adress som den som frågar släpper själv (en bild som läses in en gång). */
  function adress(namn, klar, engang) {
    var oppen = ROT + 'hem3d/' + namn;
    if (window.HEM3D_PAKET && window.HEM3D_PAKET[namn]) { klar(window.HEM3D_PAKET[namn]); return; }
    if (!PRIVAT.test(namn)) { klar(oppen); return; }
    if (!engang && urler[namn]) { klar(urler[namn]); return; }
    start(function () {
      if (!lista || !lista.filer[namn]) { klar(oppen); return; }
      hamta(lista, namn, 'blob', function (b) {
        if (!b) { klar(oppen); return; }
        if (engang) { klar(URL.createObjectURL(b)); return; }
        if (!urler[namn]) urler[namn] = URL.createObjectURL(b);
        klar(urler[namn]);
      });
    });
  }

  return {
    data: function (klar) { skript('hus', klar); }, skript: skript, adress: adress,
    varfor: function () { return fel; },
    /** hemstyr.js: får sidan laddas om nu (plattan vilar)? */
    vila: function (f) { vilar = f; },
    /** Efter kopplingen (shared/hjarnan.js): prova biljetten. klar(ok, varfor) */
    prova: function (klar) { nekad = ''; nere = 0; start(function () { mac('lista.json', 'json', function (l) { var ok = okLista(l); if (ok) kolla(); klar(ok, ok ? '' : fel); }); }); },
    kolla: kolla,
    /** För mobilen och testerna: aldrig biljetten. */
    status: function () { return {kopplad: !!vag(), version: lista ? lista.version : '', ny: ny || '', hamtar: hamtar, sparas: !!db, fel: fel}; }
  };
})();
