/* global self, caches, fetch, URL, Request, __SHELL_FILES__ */
const VERSION = '1008edae375a1895ad36';
const FILES = ["assets/index-DOVA068k.js","assets/index-DkXu_wUf.css","assets/mindmap-vendor-B4yXnMPz.js","assets/mindmap-vendor-BNjmgm1_.css","assets/rolldown-runtime-Dl_DZoUm.js","icon-192.png","icon-512.png","index.html","manifest.webmanifest"];
const scope = self.registration.scope;
const prefix = 'dharmanote-shell:' + scope + ':';
const cacheName = prefix + VERSION;
const urls = FILES.map((file) => new URL(file, scope).href);
const shell = new URL('index.html', scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(urls.map((url) => new Request(url, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.hash = '';
  if (url.origin !== new URL(scope).origin) return;
  const target = event.request.mode === 'navigate' && (url.href === scope || url.href === shell)
    ? shell : urls.includes(url.href) ? url.href : null;
  if (target) event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(target)) ?? fetch(event.request);
  })());
});

self.addEventListener('message', (event) => {
  if (event.data !== 'CHECK_SHELL' || !event.ports[0]) return;
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const matches = await Promise.all(urls.map((url) => cache.match(url)));
    event.ports[0].postMessage({ ready: matches.every(Boolean), version: VERSION });
  })());
});
