/* Funciona sem internet: tenta sempre a rede primeiro (para teres a versão mais recente)
 * e, se não houver ligação, usa a cópia guardada. Os pedidos ao GitHub nunca são guardados. */
var CACHE = "painel-estudo-v1";
var FICHEIROS = ["./", "index.html", "css/style.css", "js/store.js", "js/sync.js", "js/app.js", "manifest.webmanifest", "icons/icon.svg", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FICHEIROS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.hostname === "api.github.com" || url.hostname.endsWith("githubusercontent.com")) return;
  var tipoFonte = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin !== self.location.origin && !tipoFonte) return;
  e.respondWith(
    fetch(e.request).then(function (r) {
      if (r && (r.ok || r.type === "opaque")) { var copia = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copia); }); }
      return r;
    }).catch(function () {
      return caches.match(e.request, { ignoreSearch: true }).then(function (r) { return r || caches.match("index.html"); });
    })
  );
});
