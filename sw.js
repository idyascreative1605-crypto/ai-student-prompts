// Makes the app open without internet. Pages are network-first, so a new upload shows at once.
// The API (another origin) and admin.html are never cached.
const PREFIX = "yestest-";
const CACHE = PREFIX + "v1";
const SHELL = ["./", "logo.png", "icon-192.png", "favicon.png", "apple-touch-icon.png", "manifest.webmanifest"];
const FONTS = ["https://fonts.googleapis.com", "https://fonts.gstatic.com"];
const PAGE_TIMEOUT_MS = 5000;

self.addEventListener("install", function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }));
});

self.addEventListener("activate", function (e) {
  // Other projects share this github.io origin: delete only our own old caches.
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.startsWith(PREFIX) && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

async function page(e) {
  const cache = await caches.open(CACHE);
  const net = fetch(e.request).then(async function (res) {
    if (res.ok) await cache.put("./", res.clone());
    return res;
  });
  e.waitUntil(net.catch(function () {}));
  const slow = new Promise(function (ok) { setTimeout(ok, PAGE_TIMEOUT_MS); });
  try {
    const res = await Promise.race([net, slow]);
    if (res) return res;
  } catch (err) {}
  return (await cache.match("./")) || net;
}

async function asset(e) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(e.request);
  const net = fetch(e.request).then(async function (res) {
    if (res.ok || res.type === "opaque") await cache.put(e.request, res.clone());
    return res;
  });
  if (!hit) return net;
  e.waitUntil(net.catch(function () {}));
  return hit;
}

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url), root = new URL("./", self.registration.scope);
  if (e.request.mode === "navigate") {
    if (url.origin === root.origin && (url.pathname === root.pathname || url.pathname === root.pathname + "index.html")) e.respondWith(page(e));
    return;
  }
  const shell = SHELL.slice(1).some(function (f) { return url.href === new URL(f, root).href; });
  if (shell || FONTS.indexOf(url.origin) >= 0) e.respondWith(asset(e));
});
