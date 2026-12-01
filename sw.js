/* 오프라인 캐시 (앱 파일만, 책 정보 API는 네트워크) */
const CACHE = 'uri-bookworm-v5';
const ASSETS = ['./', './index.html', './styles.css', './manifest.webmanifest', './db.js', './charts.js', './lookup.js', './app.js', './views.js', './zxing.min.js', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './Code.gs'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 네트워크 우선(최신 버전 반영) → 실패 시 캐시
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
