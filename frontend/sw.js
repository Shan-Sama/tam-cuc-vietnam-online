// Service Worker: lưu sẵn tài nguyên trên máy người chơi để mở game nhanh & mượt
// - Ảnh quân bài, logo, ảnh Kết, font, thư viện CDN: cache-first (tải 1 lần, dùng mãi)
// - index.html / các file .js (config, ws-client, engine, bot-agent...): network-first (luôn lấy bản mới nhất, rớt mạng thì dùng bản đã lưu)
const VERSION = 'tamcuc-v2.4.0';
const ASSET_CACHE = VERSION + '-assets';
const PAGE_CACHE = VERSION + '-pages';

const PRECACHE = [
  './',
  './index.html',
  './config.js',
  './ws-client.js',
  './bot-agent.js', './engine.js', './local-room.js',
  './assets/logo.png',
  './assets/cards/tuong_red.jpg', './assets/cards/tuong_black.jpg',
  './assets/cards/si_red.jpg', './assets/cards/si_black.jpg', './assets/cards/si_black_nu.jpg',
  './assets/cards/tuongv_red.jpg', './assets/cards/tuongv_black.jpg',
  './assets/cards/xe_red.jpg', './assets/cards/xe_black.jpg',
  './assets/cards/phao_red.jpg', './assets/cards/phao_black.jpg',
  './assets/cards/ma_red.jpg', './assets/cards/ma_black.jpg',
  './assets/cards/tot_red.jpg', './assets/cards/tot_black.jpg',
  './assets/ket/ket_doi.jpg', './assets/ket/ket_ba.jpg', './assets/ket/ket_tu.jpg',
  './assets/ket/ket_ngu.jpg', './assets/ket/ket_lon.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(ASSET_CACHE)
      .then(cache => Promise.all(PRECACHE.map(u => cache.add(u).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isPage(url) {
  return url.origin === self.location.origin &&
    (url.pathname.endsWith('/') || url.pathname.endsWith('.html') || url.pathname.endsWith('.js'));
}

function isStaticAsset(url) {
  if (url.origin === self.location.origin) return /\.(png|jpe?g|webp|svg|gif|mp3|ogg|woff2?)$/i.test(url.pathname);
  return /(cdn\.tailwindcss\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(url.hostname);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/') || url.protocol.startsWith('ws')) return;

  if (isPage(url)) {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) { const copy = res.clone(); caches.open(PAGE_CACHE).then(c => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(ASSET_CACHE).then(c => c.put(req, copy)); }
        return res;
      }))
    );
  }
});
