// WAV PHONE 离线缓存。发布新版本时把 VERSION 改一下即可让用户更新。
// 打开速度：页面本身「先用缓存秒开，后台再取新版」，不必每次等网络下载整页。
const VERSION = 'wavphone-v1.15';
const CORE = ['./', './index.html', './dcf-luts.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

// 安装时绕过浏览器 HTTP 缓存（GitHub Pages 默认缓存 10 分钟），保证 index.html 和 dcf-luts.js 是同一版
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // 页面：缓存优先立即返回，同时后台更新缓存（下次打开就是新版）
  if (req.mode === 'navigate') {
    e.respondWith(caches.open(VERSION).then(async c => {
      const hit = await c.match('./index.html');
      const net = fetch(req).then(r => { if (r && r.ok) c.put('./index.html', r.clone()); return r; });
      if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
      return net.catch(() => c.match('./index.html'));
    }));
    return;
  }
  // 其他同源静态资源：缓存优先。只查当前版本的缓存，旧版本留下的 dcf-luts.js 等不会被拿来配新页面
  e.respondWith(caches.open(VERSION).then(c => c.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
    if (r && r.ok) c.put(req, r.clone());
    return r;
  }))));
});
