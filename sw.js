// Service Worker for TabiPay (Offline Resilient Travel & Settlement Engine)
const CACHE_NAME = "tabipay-demo-cache-v1";

const PRECACHE_URLS = [
  './',
  'index.html',
  'itinerary.html',
  'map.html',
  'style.css',
  'demo-mock.js',
  'app.js',
  'manifest.json'
];

// Install: Cache all core UI assets for zero-signal operation
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      console.log('[SW] Precaching core assets for complete offline resilience');
      return cache.addAll(PRECACHE_URLS).catch((err) => {
        console.warn('[SW] Some precache assets failed to load:', err);
      });
    })
  );
});

// Activate: Cleanup old caches & claim clients immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('[SW] Deleting old cache:', key);
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: Network-First with Secure Cache Fallback
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Skip non-GET requests (e.g. POST sync)
  if (req.method !== 'GET') {
    return;
  }

  // API calls: Network-First for /api/trip/<id>/details to allow offline viewing
  if (url.pathname.includes('/api/trip/') && url.pathname.endsWith('/details')) {
    event.respondWith(
      fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(req, responseToCache);
            });
          }
          return networkResponse;
        })
        .catch(async () => {
          console.log('[SW] Network unreachable, serving cached trip details:', req.url);
          const cachedResponse = await caches.match(req);
          if (cachedResponse) {
            return cachedResponse;
          }
          return new Response(JSON.stringify({ 
            success: false, 
            offline: true, 
            error: "オフラインです。端末内の安全キャッシュを確認してください。" 
          }), {
            status: 503,
            headers: new Headers({ 'Content-Type': 'application/json; charset=utf-8' })
          });
        })
    );
    return;
  }

  // API calls: Network-First for /api/trip/<id>/status with safe offline active fallback
  if (url.pathname.includes('/api/trip/') && url.pathname.endsWith('/status')) {
    event.respondWith(
      fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(req, responseToCache);
            });
          }
          return networkResponse;
        })
        .catch(async () => {
          console.log('[SW] Network unreachable, serving fallback trip status:', req.url);
          const cachedResponse = await caches.match(req);
          if (cachedResponse) {
            return cachedResponse;
          }
          // 圏外時は公開中としてオフライン閲覧を安全に許可
          return new Response(JSON.stringify({ 
            success: true, 
            offline: true,
            accessibility: { accessible: true, status: "active", reason: "", expiresAt: "" }
          }), {
            status: 200,
            headers: new Headers({ 'Content-Type': 'application/json; charset=utf-8' })
          });
        })
    );
    return;
  }

  // Skip any other /api/ calls from service worker caching
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // Static Assets & Navigation: Network-First with Cache Fallback
  event.respondWith(
    fetch(req)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(req, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        console.log('[SW] Network failed, serving static asset from cache:', req.url);
        const cachedResponse = await caches.match(req);
        if (cachedResponse) {
          return cachedResponse;
        }

        // Fallback for navigation requests (HTML pages)
        if (req.mode === 'navigate') {
          if (url.pathname.includes('itinerary')) {
            const fallbackItinerary = await caches.match('itinerary.html');
            if (fallbackItinerary) return fallbackItinerary;
          }
          const fallbackIndex = await caches.match('index.html');
          if (fallbackIndex) return fallbackIndex;
        }

        return new Response('オフラインです。電波の届く場所で再接続してください。', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: new Headers({ 'Content-Type': 'text/plain; charset=utf-8' })
        });
      })
  );
});
