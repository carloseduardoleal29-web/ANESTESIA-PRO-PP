// Professional Native Push & Auto-Updating PWA Service Worker for AnestesiaPro
const CACHE_NAME = 'anestesiapro-pwa-v2026.12.17-perf-quota-v7';


self.addEventListener('install', () => {
  self.skipWaiting();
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
      .then(async () => {
        const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of allClients) {
          client.postMessage({ type: 'AP_SW_ACTIVATED', version: CACHE_NAME });
        }
      })
  );
});

// Network-first with offline fallback fetch handler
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
    url.includes('/@vite/') ||
    url.includes('/@react-refresh')
  ) {
    return;
  }

  // Navigation requests: always fetch freshest index from network when online (no-store)
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' })
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request).then((res) => res || caches.match('./index.html') || caches.match('./')))
    );
    return;
  }

  // Static assets: Network-first with cache fallback
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(() => caches.match(event.request))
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
