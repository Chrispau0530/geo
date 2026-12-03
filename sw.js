// Caché mínimo de la interfaz para que el cascarón cargue sin conexión.
const CACHE_NAME = 'geopwa-v4';
const ASSETS = ['./', './index.html', './styles.css', './app.js', './manifest.json', './icon-192.png'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) {
        return cache.addAll(ASSETS);
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (cacheNames) {
        return Promise.all(cacheNames
          .filter(function (cacheName) {
            return cacheName !== CACHE_NAME;
          })
          .map(function (cacheName) {
            return caches.delete(cacheName);
          }));
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') {
    return;
  }

  event.respondWith(
    caches.match(event.request)
      .then(function (cachedResponse) {
        if (cachedResponse) {
          return cachedResponse;
        }

        return fetch(event.request).catch(function (error) {
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html').then(function (offlinePage) {
              if (offlinePage) {
                return offlinePage;
              }
              throw error;
            });
          }
          throw error;
        });
      })
  );
});
