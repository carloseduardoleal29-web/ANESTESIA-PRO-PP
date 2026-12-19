// Professional Native Push & Instant Cache-First PWA Service Worker for AnestesiaPro
const CACHE_NAME = 'anestesiapro-pwa-v2026.12.19-cache-first-v23';
let swRateLimitedUntil = 0;
const CORE_SHELL_URLS = [
  './',
  './index.html',
  './manifest.json?v=2026',
  './pwa-192x192.png?v=2026',
  './pwa-512x512.png?v=2026',
  './app_logo.jpg?v=2026'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_SHELL_URLS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        );
      })
      .then(() => self.clients.claim())
  );
});

// Cache-First / Stale-While-Revalidate with strict 200-OK & anti-429 guard
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = event.request.url;

  // Never cache Firestore, Auth, SW script, manifest, AI Studio internal or API routes
  if (
    url.includes('firestore.googleapis.com') ||
    url.includes('identitytoolkit') ||
    url.includes('/api/') ||
    url.includes('/sw-push.js') ||
    url.includes('/sw.js') ||
    url.includes('/manifest.json') ||
    url.includes('/.well-known/') ||
    url.includes('/@vite/') ||
    url.includes('/@react-refresh')
  ) {
    return;
  }

  // Navigation requests: serve cached shell IMMEDIATELY (0ms network wait), refresh silently unless rate-limited
  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cachedPage =
          (await cache.match('./index.html')) ||
          (await cache.match('./')) ||
          (await cache.match(event.request, { ignoreSearch: true }));

        if (cachedPage && Date.now() < swRateLimitedUntil) {
          return cachedPage;
        }

        const networkUpdate = fetch(event.request)
          .then(async (networkResponse) => {
            if (networkResponse && networkResponse.status === 429) {
              swRateLimitedUntil = Date.now() + 5 * 60 * 1000;
              return networkResponse;
            }
            if (networkResponse && networkResponse.ok && networkResponse.status === 200) {
              const clone = networkResponse.clone();
              const textPreview = await networkResponse.clone().text().catch(() => '');
              if (textPreview.includes('AnestesiaPro') && !textPreview.includes('Rate limit exceeded')) {
                await cache.put('./index.html', clone);
              }
            }
            return networkResponse;
          })
          .catch(() => null);

        if (cachedPage) {
          event.waitUntil(networkUpdate);
          return cachedPage;
        }

        const fresh = await networkUpdate;
        if (fresh && fresh.ok && fresh.status === 200) {
          return fresh;
        }
        return fresh || new Response('Sin conexión y sin caché previa.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      })()
    );
    return;
  }

  // Static assets (JS, CSS, PNG, SVG, JPG, WOFF2): Cache-First to eliminate repeated server hits
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cachedAsset = await cache.match(event.request, { ignoreSearch: true });
      if (cachedAsset) {
        return cachedAsset;
      }
      if (Date.now() < swRateLimitedUntil) {
        return Response.error();
      }
      try {
        const networkResponse = await fetch(event.request);
        if (networkResponse && networkResponse.status === 429) {
          swRateLimitedUntil = Date.now() + 5 * 60 * 1000;
          return networkResponse;
        }
        if (networkResponse && networkResponse.ok && networkResponse.status === 200 && networkResponse.type === 'basic') {
          await cache.put(event.request, networkResponse.clone());
        }
        return networkResponse;
      } catch (err) {
        return cachedAsset || Response.error();
      }
    })()
  );
});

// Helper to guarantee full absolute HTTPS URLs for Firefox, Chrome, Safari, and Edge
function getAbsoluteUrl(urlPath) {
  const origin = self.location ? self.location.origin : '';
  if (!urlPath) return origin + '/icon-192.png';
  if (urlPath.startsWith('http://') || urlPath.startsWith('https://')) return urlPath;
  if (urlPath.startsWith('/')) return origin + urlPath;
  return origin + '/' + urlPath;
}

function swUrlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

// Push notification handling with resilient Android/iOS background fallback
self.addEventListener('push', function (event) {
  const defaultLogo = getAbsoluteUrl('/icon-192.png');
  const defaultBanner = getAbsoluteUrl('/og_banner.jpg');

  let payload = {
    title: 'AnestesiaPro 🩺',
    body: 'Nueva actualización y alerta clínica disponible.',
    icon: defaultLogo,
    badge: defaultLogo,
    image: defaultBanner,
    url: '/?source=push_notification',
    tag: 'anestesiapro-push-' + Date.now()
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch (e) {
      try {
        const textData = event.data.text();
        if (textData) payload.body = textData;
      } catch (err) {}
    }
  }

  let rawTitle = payload.title || 'AnestesiaPro 🩺';
  let finalTitle = rawTitle;
  if (!rawTitle.toLowerCase().includes('anestesiapro')) {
    finalTitle = `AnestesiaPro 🩺 | ${rawTitle}`;
  }

  const tag = payload.tag || 'anestesiapro-push-' + Date.now();
  const targetUrl = payload.url || '/?source=push_notification';

  const richOptions = {
    body: payload.body,
    icon: getAbsoluteUrl(payload.icon),
    badge: getAbsoluteUrl(payload.badge || payload.icon),
    image: getAbsoluteUrl(payload.image),
    requireInteraction: true,
    vibrate: [250, 100, 250, 100, 250],
    tag,
    renotify: true,
    silent: false,
    timestamp: Date.now(),
    actions: [
      { action: 'open_app', title: '🩺 Abrir AnestesiaPro' },
      { action: 'dismiss', title: 'Cerrar' }
    ],
    data: { url: targetUrl }
  };

  // Minimal fallback for iOS Safari PWA / strict Android OEMs that reject image/actions/requireInteraction
  const minimalOptions = {
    body: payload.body,
    icon: getAbsoluteUrl(payload.icon),
    badge: getAbsoluteUrl(payload.badge || payload.icon),
    tag,
    data: { url: targetUrl }
  };

  event.waitUntil(
    self.registration
      .showNotification(finalTitle, richOptions)
      .catch(() => self.registration.showNotification(finalTitle, minimalOptions))
  );
});

// Auto-renew push subscription if the browser rotates keys/endpoints while app is closed
self.addEventListener('pushsubscriptionchange', function (event) {
  event.waitUntil(
    (async () => {
      try {
        let applicationServerKey = event.oldSubscription && event.oldSubscription.options
          ? event.oldSubscription.options.applicationServerKey
          : null;

        if (!applicationServerKey) {
          const res = await fetch('/api/push/vapid-key', { cache: 'no-store' });
          const data = await res.json();
          if (data && data.success && data.publicKey) {
            applicationServerKey = swUrlBase64ToUint8Array(data.publicKey);
          }
        }

        if (!applicationServerKey) return;

        const newSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey
        });

        const subJson = newSub.toJSON();
        await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subscription: subJson,
            endpoint: subJson.endpoint,
            previousEndpoint: event.oldSubscription ? event.oldSubscription.endpoint : undefined,
            subscribedAt: new Date().toISOString()
          })
        });
      } catch (err) {
        // Silent recovery — will re-sync on next app open
      }
    })()
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const action = event.action;
  if (action === 'dismiss') {
    return;
  }
  const targetUrl = (event.notification.data && event.notification.data.url) ? event.notification.data.url : '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          if ('navigate' in client) {
            client.navigate(targetUrl);
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
