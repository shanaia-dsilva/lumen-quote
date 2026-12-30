const prefix = 'ida-lume-shell-';
const version = prefix + 'WORKBENCH_VERSION';
const offlinePage = '/offline-workbench';
const assets = [offlinePage, '/assets/workbench.css', '/assets/cloud.css', '/assets/cloud.js',
  '/assets/workbench.js', '/assets/pricing.js', '/assets/drawing-files.js', '/assets/offline-drafts.js',
  '/ida-lume.webmanifest', '/favicon.ico', '/assets/app-icon-192.png', '/assets/app-icon-512.png'];

self.addEventListener('install', event => event.waitUntil(caches.open(version).then(cache => cache.addAll(assets))));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await Promise.all((await caches.keys()).filter(key => key.startsWith(prefix) && key !== version).map(key => caches.delete(key)));
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate' && ['/app', '/preview', offlinePage].includes(url.pathname)) {
    event.respondWith(fetch(request).catch(async () => (await caches.open(version)).match(offlinePage)));
  } else if (assets.includes(url.pathname) && url.pathname !== offlinePage) {
    event.respondWith((async () => {
      const cache = await caches.open(version);
      return await cache.match(url.pathname) || fetch(request);
    })());
  }
});
