/* Keeps the site's files on the visitor's phone so later visits open at once,
   even on weak Wi-Fi. Prices are never served from here: assets/data/menu.json
   always goes to the network.
   tools/stamp_version.py rewrites the hash below whenever photos, fonts or this
   file change, which throws the old copies away. */
"use strict";
var PREFIX = "andrea-menu-", CACHE = PREFIX + "a051a63c";
var ROOT = new URL("./", self.location).href;

self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (names) {
    return Promise.all(names.map(function (n) { if (n.indexOf(PREFIX) === 0 && n !== CACHE) return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

function keep(key, res) {
  if (!res.ok || res.type !== "basic") return res;
  var copy = res.clone();
  caches.open(CACHE).then(function (c) {
    return c.put(key, copy).then(function () {
      if (key.indexOf("?v=") < 0) return;
      var path = key.split("?")[0]; // drop older versions of the same css/js file
      return c.keys().then(function (ks) {
        return Promise.all(ks.map(function (k) { if (k.url !== key && k.url.split("?")[0] === path) return c.delete(k); }));
      });
    });
  }).catch(function () {}); // storage full: the site simply works from the network
  return res;
}

self.addEventListener("fetch", function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || (u.origin + u.pathname).indexOf(ROOT) !== 0) return;
  var key = u.origin + u.pathname; // never includes the "#…" part of a private link

  if (r.mode === "navigate") { // pages: newest first, saved copy if the network is slow or down
    var net = fetch(r).then(function (res) { return keep(key, res); });
    e.waitUntil(net.catch(function () {}));
    e.respondWith(caches.match(key).then(function (saved) {
      if (!saved) return net;
      return Promise.race([net, new Promise(function (ok) { setTimeout(ok, 1200, saved.clone()); })]).catch(function () { return saved; });
    }));
    return;
  }
  var versioned = /^\?v=\w+$/.test(u.search);
  if (!versioned && !/\/assets\/(img|fonts)\//.test(u.pathname)) return;
  if (versioned) key += u.search;
  e.respondWith(caches.open(CACHE).then(function (c) { return c.match(key); }).catch(function () {}).then(function (saved) {
    return saved || fetch(r).then(function (res) { return keep(key, res); });
  }));
});
