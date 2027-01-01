/* 네이버웹툰 올인원 레이더 — Service Worker
 * 전략
 *  - data.json · works.json · index.html · manifest · 탐색 요청: network-first (네트워크가 항상 우선, 실패 시에만 캐시 폴백)
 *  - works.json(전체 작품 목록 1,619편)도 network-first 캐시 대상
 *  - images/ · icons/: cache-first (한 번 받은 실제 사진은 오프라인에서도 즉시 표시)
 * 버전은 아래 CACHE_NAME 상수만 올리면 이전 캐시가 activate에서 정리됩니다.
 */
const CACHE_NAME = 'nw-radar-v7';
const CORE_ASSETS = [
  './',
  './index.html',
  './data.json',
  './works.json',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

function isMedia(url) {
  return url.pathname.indexOf('/images/') !== -1 || url.pathname.indexOf('/icons/') !== -1;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; // 외부 상품 이미지(s3.marpple.co · image.aladin.co.kr · image-comic.pstatic.net)는 SW를 거치지 않고 브라우저가 직접 로드

  // 이미지·아이콘: cache-first + 오프라인 지원
  if (isMedia(url)) {
    event.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // 데이터·셸: network-first (항상 최신 네트워크 우선, 실패 시에만 캐시 폴백)
  event.respondWith(
    fetch(req, { cache: 'no-store' })
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => {
        if (hit) return hit;
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      }))
  );
});
