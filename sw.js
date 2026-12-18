// 설치 가능하게 하는 최소 서비스 워커(오프라인 캐시: 앱 화면만)
const C = 'goat-app-v5';
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(['app.html', 'manifest.json', 'icon-192.png']))));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
