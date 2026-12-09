/* Faith Invaders service worker — makes the installed app work offline.
 * The whole game is one HTML file, so caching the shell means everything works without a network.
 * Generated into dist/web/sw.js by scripts/build.mjs (the cache name changes with every build). */
const CACHE = 'faith-invaders-__CACHE_VERSION__';
const SHELL = __SHELL__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('faith-invaders-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // the highscore API: always the network, never a cached list
  if (new URL(req.url).pathname.includes('/api/')) return;
  // the Android APK download (~70 MB) and the apps' update check: straight from the network, never cached
  const path = new URL(req.url).pathname;
  if (path.endsWith('.apk') || path.endsWith('/app-version.json')) return;

  // The game page: network first so a new version arrives as soon as you're online,
  // the cached copy when offline (query strings like ?autostart=1 share the same page).
  // Other pages (privacy.html, datenschutz.html) are left to the network so they never
  // overwrite the cached game.
  if (req.mode === 'navigate') {
    const scope = new URL(self.registration.scope).pathname;
    const page = new URL(req.url).pathname;
    if (page !== scope && page !== `${scope}index.html`) return;
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./'))),
    );
    return;
  }

  // Icons, manifest, favicon: cache first.
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
