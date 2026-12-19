// Web Push Notification Service for AnestesiaPro PWA
// Enables background push notifications to users' mobile phones and desktop devices.
import { isStaticHostingEnvironment } from '../registerServiceWorker';
import { resolveAssetUrl } from './logoData';

export interface PushSubscriber {
  endpoint: string;
  userEmail?: string;
  userName?: string;
  device?: string;
  subscribedAt: string;
}

export function playNotificationSound() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    
    // Crisp two-tone medical alert chime: 880Hz (A5) -> 1318.5Hz (E6)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, now);
    gain1.gain.setValueAtTime(0.22, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.22);

    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1318.5, now + 0.10);
    gain2.gain.setValueAtTime(0.28, now + 0.10);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.10);
    osc2.stop(now + 0.42);
  } catch (e) {
    console.warn('[Push Service] Audio chime unavailable:', e);
  }
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  return Notification.permission;
}

function areUint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Solicits Notification permission from the doctor and registers the push subscription with the backend
 */
export async function requestPushPermissionAndSubscribe(
  userInfo?: { email?: string; name?: string },
  options?: { silent?: boolean }
): Promise<{
  success: boolean;
  permission: NotificationPermission;
  message: string;
}> {
  if (typeof window === 'undefined') {
    return { success: false, permission: 'denied', message: 'Navegador no compatible.' };
  }

  const silent = Boolean(options?.silent);

  try {
    let permission: NotificationPermission = 'Notification' in window ? Notification.permission : 'denied';
    if (permission === 'default' && 'Notification' in window) {
      if (silent) {
        return { success: false, permission, message: 'Permiso pendiente.' };
      }
      permission = await Notification.requestPermission();
    }

    if (permission !== 'granted') {
      return {
        success: false,
        permission,
        message: 'Permiso de notificaciones no concedido. Puedes habilitarlo en el icono de candado de tu navegador.'
      };
    }

    // Play confirmation chime only on explicit user action
    if (!silent) {
      playNotificationSound();
    }

    // Register subscription with service worker and verify VAPID key match so background pushes never fail
    let subscriptionData: PushSubscriptionJSON | null = null;
    if ('serviceWorker' in navigator) {
      try {
        let reg = await navigator.serviceWorker.getRegistration();
        if (!reg) {
          reg = await navigator.serviceWorker.register(resolveAssetUrl('sw-push.js'), { updateViaCache: 'none' });
        }
        await navigator.serviceWorker.ready;

        if (reg && reg.pushManager) {
          // Always fetch current server VAPID public key to verify existing subscription matches
          let applicationServerKey: Uint8Array | undefined;
          if (!isStaticHostingEnvironment()) {
            try {
              const vRes = await fetch('/api/push/vapid-key', { cache: 'no-store' });
              const vData = await vRes.json();
              if (vData.success && vData.publicKey) {
                applicationServerKey = urlBase64ToUint8Array(vData.publicKey);
              }
            } catch (vErr) {
              console.warn('[Push Service] VAPID key fetch notice:', vErr);
            }
          }

          let sub = await reg.pushManager.getSubscription();
          if (sub && applicationServerKey) {
            const existingKeyBuf = sub.options?.applicationServerKey;
            const existingKey = existingKeyBuf ? new Uint8Array(existingKeyBuf) : null;
            if (!existingKey || !areUint8ArraysEqual(existingKey, applicationServerKey)) {
              try {
                await sub.unsubscribe();
              } catch {}
              sub = null;
            }
          }

          if (!sub && applicationServerKey) {
            sub = await reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey
            });
          }

          if (sub) {
            subscriptionData = sub.toJSON();
          }
        }
      } catch (swErr) {
        console.warn('[Push Service] SW pushManager setup notice:', swErr);
      }
    }

    // Resolve actual user identity from stored profile — NEVER default anonymous users to Dr. Carlos Leal
    let resolvedEmail = userInfo?.email || '';
    let resolvedName = userInfo?.name || '';
    try {
      const rawProfile = localStorage.getItem('anestesiapro_registered_user');
      if (rawProfile) {
        const parsed = JSON.parse(rawProfile);
        if (!resolvedEmail && parsed?.email) resolvedEmail = parsed.email;
        if (!resolvedName && parsed?.fullName) resolvedName = parsed.fullName;
      }
      if (!resolvedEmail) {
        resolvedEmail = localStorage.getItem('anestesiapro_reg_user_email') || localStorage.getItem('anestesiapro_registered_email') || '';
      }
      if (!resolvedName) {
        resolvedName = localStorage.getItem('anestesiapro_reg_user_name') || localStorage.getItem('anestesiapro_registered_name') || '';
      }
    } catch {}

    // Send registration to server backend
    const hasRealPushKeys = Boolean(
      subscriptionData &&
      subscriptionData.endpoint &&
      subscriptionData.keys &&
      subscriptionData.keys.p256dh &&
      subscriptionData.keys.auth
    );

    const payload = {
      subscription: hasRealPushKeys ? subscriptionData : null,
      endpoint: subscriptionData?.endpoint || `local-device-${Date.now()}`,
      isRealWebPush: hasRealPushKeys,
      userEmail: resolvedEmail || 'medico_visitante@anestesiapro.app',
      userName: resolvedName || 'Colega Visitante',
      device: navigator.userAgent.includes('Android')
        ? 'Android 📱'
        : /iPhone|iPad|iPod/i.test(navigator.userAgent)
        ? 'iPhone/iPad 📱'
        : 'PC/Mac 💻',
      subscribedAt: new Date().toISOString()
    };

    try {
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch {}

    localStorage.setItem('anestesiapro_push_enabled', 'true');
    if (typeof window !== 'undefined' && window.dispatchEvent) {
      window.dispatchEvent(new CustomEvent('anestesiapro_push_status_changed'));
    }

    // Only fire a confirmation notification when user explicitly clicked to enable notifications
    if (!silent) {
      const greetingName = resolvedName ? ` ${resolvedName}` : ' colega';
      await triggerTestPushNotification(
        'AnestesiaPro 🩺 | Notificaciones Activas',
        `¡Listo${greetingName}! Recibirás alertas clínicas incluso con la app cerrada.`
      );
    }

    return {
      success: true,
      permission: 'granted',
      message: hasRealPushKeys
        ? '¡Notificaciones en segundo plano activadas con éxito! Te llegarán incluso con la app cerrada.'
        : 'Notificaciones habilitadas en este navegador. En iPhone/iPad, añade la app a tu Pantalla de Inicio para recibir alertas con la app cerrada.'
    };
  } catch (err: any) {
    console.error('[Push Service] Error activando notificaciones:', err);
    return {
      success: false,
      permission: typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'denied',
      message: err?.message || 'Error al solicitar el permiso de notificaciones.'
    };
  }
}

/**
 * Triggers an immediate test notification on the local device
 */
export async function triggerTestPushNotification(title?: string, body?: string): Promise<boolean> {
  const notifTitle = title || 'AnestesiaPro 🩺 | Alerta Académica Oficial';
  const notifBody = body || '✨ Dr. Carlos Leal: Nueva actualización clínica disponible en AnestesiaPro.';

  // Always play audible alert sound
  playNotificationSound();

  // Prompt for permission if default
  if (typeof window !== 'undefined' && 'Notification' in window) {
    if (Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {}
    }
  }

  // Always notify in-app components & banner
  if (typeof window !== 'undefined' && window.dispatchEvent) {
    window.dispatchEvent(new CustomEvent('anestesiapro_new_notification_published'));
  }

  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  const origin = window.location.origin || '';
  const appLogoUrl = origin ? origin + '/icon-192.png' : '/icon-192.png';

  try {
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.showNotification) {
          await (reg.showNotification as any)(notifTitle, {
            body: notifBody,
            icon: appLogoUrl,
            badge: appLogoUrl,
            image: origin ? origin + '/og_banner.jpg' : undefined,
            vibrate: [250, 100, 250, 100, 250],
            requireInteraction: true,
            tag: 'test-push-' + Date.now(),
            actions: [
              { action: 'open_app', title: '🩺 Abrir AnestesiaPro' },
              { action: 'dismiss', title: 'Cerrar' }
            ],
            data: { url: '/?source=test_push' }
          });
          return true;
        }
      } catch {}
    }

    new Notification(notifTitle, {
      body: notifBody,
      icon: appLogoUrl,
      badge: appLogoUrl,
      image: origin ? origin + '/og_banner.jpg' : undefined
    });

    return true;
  } catch (e) {
    console.warn('[Push Service] Test notification fallback error:', e);
    return false;
  }
}

/**
 * Broadcasts a push notification to all medical users from the Author Panel
 */
export async function broadcastPushNotification(data: {
  title: string;
  message: string;
  category?: string;
  url?: string;
}): Promise<{ success: boolean; deliveredCount: number; message: string }> {
  try {
    // 1. Immediately trigger the alert chime and local notification so the author receives it right away
    await triggerTestPushNotification(data.title, data.message);

    const res = await fetch('/api/push/send-broadcast', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    const result = await res.json();
    if (result.success) {
      if (typeof window !== 'undefined' && window.dispatchEvent) {
        window.dispatchEvent(new CustomEvent('anestesiapro_new_notification_published'));
      }

      const realCount = typeof result.actualPushed === 'number'
        ? result.actualPushed
        : (typeof result.deliveredCount === 'number' ? result.deliveredCount : 0);

      return {
        success: true,
        deliveredCount: realCount,
        message: result.message || `Notificación push enviada a ${realCount} dispositivos activos en segundo plano.`
      };
    }
    return {
      success: false,
      deliveredCount: 0,
      message: result.error || 'Error al enviar difusión.'
    };
  } catch (err: any) {
    return {
      success: false,
      deliveredCount: 0,
      message: err?.message || 'Error de conexión con el servidor de notificaciones.'
    };
  }
}

/**
 * Returns the browser's current active Web Push endpoint URL (if already subscribed) without prompting the user.
 */
export async function getCurrentPushEndpoint(): Promise<string | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg || !reg.pushManager) return null;
    const sub = await reg.pushManager.getSubscription();
    return sub?.endpoint || null;
  } catch {
    return null;
  }
}

/**
 * Displays a local Welcome Push Notification detailing AnestesiaPro's clinical benefits & features.
 */
export async function triggerWelcomePushNotification(fullName?: string): Promise<boolean> {
  const doctorLabel = fullName && fullName.trim() ? `Dr(a). ${fullName.trim()}` : 'colega';
  const title = `🩺 ¡Bienvenido(a) a AnestesiaPro, ${doctorLabel}!`;
  const body =
    '✅ Tu Carnet Digital está activo. Beneficios listos en tu equipo: Preanestesia PDF con firma y sello, Calculadoras TIVA/Inducción/Shock, Vía Aérea VORTEX, Biblioteca Clínica y Modo 100% Offline en Quirófano.';
  return triggerTestPushNotification(title, body);
}

/**
 * Sends a targeted Welcome Push (with App benefits) from the Admin Panel to a registered doctor.
 */
export async function sendWelcomePushFromAdmin(user: {
  id?: string;
  email?: string;
  fullName: string;
  specialty?: string;
  pin?: string;
}): Promise<{ success: boolean; pushedCount: number; message: string }> {
  try {
    const res = await fetch('/api/push/send-welcome', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-author-pin': user.pin || '2534'
      },
      body: JSON.stringify({
        userId: user.id,
        email: user.email,
        fullName: user.fullName,
        specialty: user.specialty,
        pin: user.pin || '2534'
      })
    });
    const data = await res.json();
    return {
      success: Boolean(data.success),
      pushedCount: Number(data.pushedCount) || 0,
      message: data.message || data.error || 'Push de bienvenida procesada.'
    };
  } catch (err: any) {
    return {
      success: false,
      pushedCount: 0,
      message: err?.message || 'Error enviando Push de bienvenida.'
    };
  }
}

