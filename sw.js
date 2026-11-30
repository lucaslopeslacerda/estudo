/* Funcionamento offline. Rede primeiro (vês sempre a versão mais recente quando há internet);
 * sem internet, usa a última cópia guardada. Ao alterar ficheiros, sobe o número em CACHE. */
var CACHE = "painel-estudo-v12";
var BASE = ["./", "index.html", "css/style.css", "js/store.js", "js/ia.js", "js/sync.js", "js/faster.js", "js/assistente.js", "js/app.js",
  "manifest.webmanifest", "icons/icon.svg", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(BASE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== self.location.origin) return; // IA, gist e CDNs vão sempre à rede
  // pedidos de navegação não aceitam opções: pede-se o endereço de novo, sempre a confirmar com o servidor
  var pedido = r.mode === "navigate" ? new Request(r.url, { cache: "no-cache", credentials: "same-origin" }) : new Request(r, { cache: "no-cache" });
  e.respondWith(fetch(pedido).then(function (res) {
    if (res && res.ok) { var copia = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, copia); }); }
    return res;
  }).catch(function () {
    return caches.match(r, { ignoreSearch: true }).then(function (m) { return m || caches.match("index.html"); });
  }));
});
