/* Development service worker — self-destructing.
 *
 * In development, next.config.js rewrites /sw.js to this file, so a service
 * worker left registered by a past production build can never brick localhost.
 * (Serving a 404 at /sw.js would make the browser KEEP the old worker; serving
 * this makes it replace, wipe its caches, unregister, and reload with fresh
 * chunks — no app JavaScript required, so it recovers even a fully broken page.)
 *
 * Production serves the real next-pwa worker generated into public/sw.js; this
 * file is never used there.
 */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: "window" }))
      .then((clients) => clients.forEach((client) => client.navigate(client.url))),
  );
});
