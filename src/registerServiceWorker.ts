// Service Worker Registration and Auto-Update Controller for AnestesiaPro PWA
import { APP_BUILD_VERSION } from './lib/appVersion';

const RELOAD_GUARD_KEY = 'anestesiapro_reloaded_for_version';

async function clearAppCachesOnly(): Promise<void> {
  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch (err) {
    console.warn('[AnestesiaPro SW] Error clearing caches:', err);
  }
}

function safeReloadOnceForVersion(targetVersion: string): void {
  try {
    const alreadyReloaded = sessionStorage.getItem(RELOAD_GUARD_KEY);
    if (alreadyReloaded === targetVersion) {
      return;
    }
    sessionStorage.setItem(RELOAD_GUARD_KEY, targetVersion);
  } catch {
    // Ignore sessionStorage restrictions
  }
  window.location.reload();
}

const VERSION_CHECK_COOLDOWN_MS = 60 * 1000;
let lastVersionCheckAt = 0;

export function isStaticHostingEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').toLowerCase();
  return (
    host.endsWith('.github.io') ||
    host.endsWith('.web.app') ||
    host.endsWith('.firebaseapp.com') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.vercel.app') ||
    host.endsWith('.netlify.app')
  );
}

export async function checkServerAppVersion(force = false): Promise<void> {
  if (typeof window === 'undefined' || !navigator.onLine || isStaticHostingEnvironment()) return;
  const now = Date.now();
  if (!force && now - lastVersionCheckAt < VERSION_CHECK_COOLDOWN_MS) return;
  lastVersionCheckAt = now;
  try {
    const res = await fetch(`/api/app-version?t=${now}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const serverVersion = typeof data?.version === 'string' ? data.version.trim() : '';
    if (serverVersion && serverVersion !== APP_BUILD_VERSION) {
      // Avoid reload loop if this version already triggered a reload in this session
      try {
        if (sessionStorage.getItem(RELOAD_GUARD_KEY) === serverVersion) {
          return;
        }
      } catch {}
      console.log(`[AnestesiaPro AutoUpdate] Nueva versión detectada (${APP_BUILD_VERSION} -> ${serverVersion}). Actualizando...`);
      await clearAppCachesOnly();
      if ('serviceWorker' in navigator) {
        try {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.update().catch(() => {})));
        } catch {}
      }
      safeReloadOnceForVersion(serverVersion);
    }
  } catch {
    // Offline or transient error — ignore silently
  }
}

export function registerSW() {
  if (typeof window === 'undefined') {
    return;
  }

  // Only poll /api/app-version when running on an Express backend server
  if (!isStaticHostingEnvironment()) {
    try {
      setTimeout(() => { checkServerAppVersion(true); }, 2500);
      window.addEventListener('online', () => { checkServerAppVersion(false); });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkServerAppVersion(false);
        }
      });
    } catch {}
  }

  if (!('serviceWorker' in navigator)) {
    return;
  }

  // Desactivar el Service Worker ÚNICAMENTE dentro del iframe de edición del agente
  // para evitar problemas de recarga durante el desarrollo en AI Studio.
  const isInIframe = window.self !== window.top;
  if (isInIframe) {
    console.log('[AnestesiaPro SW] Dentro de iframe de edición de AI Studio; registro de caché en segundo plano pausado.');
    return;
  }

  try {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        console.log('[AnestesiaPro SW] Nuevo Service Worker activado.');
      }
    });

    const registerNativeSW = () => {
      const pathname = window.location.pathname || '/';
      const basePath = pathname.endsWith('/') ? pathname : pathname.substring(0, pathname.lastIndexOf('/') + 1);
      const swPath = `${basePath}sw-push.js`;
      navigator.serviceWorker.register(swPath, {
        scope: basePath,
        updateViaCache: isStaticHostingEnvironment() ? 'imports' : 'none'
      })
        .then((registration) => {
          console.log('[AnestesiaPro SW] Service Worker registrado exitosamente:', registration.scope);

          setInterval(() => {
            if (navigator.onLine) {
              registration.update().catch(() => {});
              checkServerAppVersion();
            }
          }, 30 * 60 * 1000);

          registration.onupdatefound = () => {
            const installingWorker = registration.installing;
            if (installingWorker) {
              installingWorker.onstatechange = () => {
                if (installingWorker.state === 'installed') {
                  if (navigator.serviceWorker.controller) {
                    console.log('[AnestesiaPro SW] Nueva versión disponible.');
                    window.dispatchEvent(new CustomEvent('anestesiapro-update-available', { detail: { registration } }));
                  } else {
                    console.log('[AnestesiaPro SW] Aplicación lista para uso offline.');
                    window.dispatchEvent(new CustomEvent('anestesiapro-offline-ready'));
                  }
                }
              };
            }
          };
        })
        .catch((error) => {
          console.warn('[AnestesiaPro SW] Error al registrar Service Worker:', error);
        });
    };

    if (document.readyState === 'complete') {
      registerNativeSW();
    } else {
      window.addEventListener('load', registerNativeSW);
    }

    return (reloadPage?: boolean) => {
      if (reloadPage) {
        window.location.reload();
      }
    };
  } catch (err) {
    console.warn('[AnestesiaPro SW] Error inicializando registro de Service Worker:', err);
  }
}

/**
 * Forzar actualización limpia de caché si el usuario desea refrescar todo
 */
export async function forceAppUpdate(): Promise<void> {
  try {
    const pathname = window.location.pathname || '/';
    const basePath = pathname.endsWith('/') ? pathname : pathname.substring(0, pathname.lastIndexOf('/') + 1);
    const isStatic = isStaticHostingEnvironment();
    const probeUrl = isStatic ? `${basePath}manifest.json` : `${basePath}manifest.json?t=${Date.now()}`;
    const probe = await fetch(probeUrl, { cache: isStatic ? 'default' : 'no-store' }).catch(() => null);
    if (!probe || !probe.ok || probe.status === 429) {
      // Do NOT wipe offline caches if the host is currently returning 429 or unreachable
      window.location.reload();
      return;
    }

    await clearAppCachesOnly();
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        await reg.unregister();
      }
    }
    try {
      sessionStorage.removeItem(RELOAD_GUARD_KEY);
    } catch {}
  } catch (err) {
    console.warn('Error clearing caches:', err);
  }
  if (isStaticHostingEnvironment()) {
    window.location.href = window.location.origin + window.location.pathname;
  } else {
    window.location.href = window.location.origin + window.location.pathname + '?refresh=' + Date.now();
  }
}
