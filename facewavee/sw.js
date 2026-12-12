// Facewavee — service worker: installable, offline-capable PWA.
// Paths are relative so it works under a GitHub Pages sub-path (/user.github.io/repo/).
const VERSION = 'fwp-2.5.1';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './js/main.js',
  './js/core/util.js', './js/core/gl.js', './js/core/shaders.js', './js/core/effects.js', './js/core/document.js',
  './js/core/brush.js', './js/core/view.js', './js/core/io.js', './js/core/looks.js', './js/core/frames.js', './js/core/retro.js',
  './js/ui/ui.js', './js/ui/icons.js', './js/ui/overlay.js',
  './js/tools/base.js', './js/tools/retouch.js', './js/tools/reshape.js', './js/tools/patch.js', './js/tools/filters.js', './js/tools/layout.js',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first: always load the newest deployed files when online; fall back to the cache offline.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const key = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const r = await fetch(req, { cache: 'no-cache' });
      if (r && r.ok && r.type === 'basic') cache.put(key, r.clone());
      return r;
    } catch (_) {
      const hit = await cache.match(key, { ignoreSearch: true });
      return hit || new Response('Offline', { status: 503, statusText: 'Offline' });
    }
  })());
});
