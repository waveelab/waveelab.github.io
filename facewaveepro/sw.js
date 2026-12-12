// Facewavee Pro — offline cache (all paths relative so it works under a GitHub Pages sub-path).
const CACHE = 'fwp-v2.0.0';
const FILES = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png',
  './js/main.js',
  './js/core/util.js', './js/core/gl.js', './js/core/shaders.js', './js/core/effects.js', './js/core/document.js',
  './js/core/brush.js', './js/core/view.js', './js/core/io.js', './js/core/looks.js', './js/core/frames.js', './js/core/collage.js',
  './js/ui/ui.js', './js/ui/icons.js', './js/ui/overlay.js',
  './js/tools/base.js', './js/tools/retouch.js', './js/tools/reshape.js', './js/tools/patch.js', './js/tools/filters.js', './js/tools/layout.js',
];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// network first (so updates arrive), cache as fallback when offline
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
