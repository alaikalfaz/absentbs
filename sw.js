// =============================================
// Service Worker - E-ABSEN MI NU TBS KUDUS
// Version: 2.0 - PWA Offline Support
// =============================================

const CACHE_NAME = 'eabsen-tbs-v2';
const OFFLINE_URL = '/';

// Assets to pre-cache
const PRECACHE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json'
];

// External resources to cache on first use
const EXTERNAL_CACHE = [
  'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjPYryxoUxqyRIrWLkqi-iiss1qJ4lLV2GCxVU9CztIr72jMEuQY_uhZqW7f6W3B6qPyeIx0Xudo2N-2ONum9QXx6PkB3Mqcawgll42jWpXjSk7GKqSVmCgYvD3h2CdqrhaHyV0y6he047FE2FwhBObL2HbUNhv-ZgiwEdTWAfrFcpfrw/s220/LOGO%20TBS.png',
  'https://yayasantbskudus.com/wp-content/uploads/2024/10/mi59-1.jpg'
];

// Install event - pre-cache core assets
self.addEventListener('install', (event) => {
  console.log('[SW] Installing Service Worker v2...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[SW] Pre-caching core assets');
        return cache.addAll(PRECACHE_ASSETS);
      })
      .then(() => self.skipWaiting())
      .catch((err) => {
        console.log('[SW] Pre-cache failed (non-critical):', err);
        return self.skipWaiting();
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating Service Worker v2...');
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => {
              console.log('[SW] Deleting old cache:', name);
              return caches.delete(name);
            })
        );
      })
      .then(() => self.clients.claim())
  );
});

// Fetch event - Network first, fallback to cache
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests (POST to Google Apps Script, etc.)
  if (request.method !== 'GET') return;

  // Skip Google Apps Script API calls - always go to network
  if (url.hostname === 'script.google.com') return;
  if (url.hostname === 'script.googleusercontent.com') return;

  // For navigation requests (HTML pages)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Cache the latest version
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          return response;
        })
        .catch(() => {
          // Offline - serve from cache
          return caches.match(OFFLINE_URL).then((cached) => {
            return cached || new Response('Offline - Tidak ada koneksi internet', {
              status: 503,
              headers: { 'Content-Type': 'text/html; charset=utf-8' }
            });
          });
        })
    );
    return;
  }

  // For images (logo, etc.) - Cache first, then network
  if (request.destination === 'image' || EXTERNAL_CACHE.some(u => request.url.includes(u))) {
    event.respondWith(
      caches.match(request)
        .then((cached) => {
          if (cached) return cached;
          return fetch(request)
            .then((response) => {
              if (response.ok) {
                const clone = response.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
              }
              return response;
            })
            .catch(() => new Response('', { status: 404 }));
        })
    );
    return;
  }

  // For other assets (JS, CSS, fonts) - Stale while revalidate
  event.respondWith(
    caches.match(request)
      .then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response.ok) {
              const clone = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
            }
            return response;
          })
          .catch(() => cached || new Response('', { status: 404 }));

        return cached || networkFetch;
      })
  );
});

// Listen for messages from the app
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data === 'CLEAR_CACHE') {
    caches.delete(CACHE_NAME).then(() => {
      console.log('[SW] Cache cleared');
    });
  }
});
