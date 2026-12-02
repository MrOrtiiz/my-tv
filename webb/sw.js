/*
 * My TV på webben: nätet först, sparad kopia när nätet inte svarar (så att appen startar även utan nät).
 * Gäller allt från samma ställe (skalet, tv/, kontor/, iptv/), inte andra sajter (väder, TMDB, IPTV-servern).
 */
var CACHE = 'mytv-webb-1';

self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin || req.headers.has('range')) return;
  e.respondWith(fetch(req).then(function (res) {
    if (res.ok && res.type === 'basic') {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(req, {ignoreSearch: false}).then(function (hit) { return hit || Response.error(); });
  }));
});
