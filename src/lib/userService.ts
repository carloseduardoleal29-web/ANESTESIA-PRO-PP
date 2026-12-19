import { DoctorUser } from '../types/user';
import { db, withFirestoreTimeout } from './firebase';
import { doc, setDoc } from 'firebase/firestore';
import { resolveAppUrl } from './statsService';
import { resolveAssetUrl } from './logoData';
import { isStaticHostingEnvironment } from '../registerServiceWorker';
import { getRegisteredUsersList } from './userRegistrationService';

const LOCAL_STORAGE_KEY = 'anestesiapro_doctor_user';
const BACKUP_USERS_URL = 'registered_users.json';
const USERS_COLLECTION = 'registered_users';
const USER_QUOTA_UNTIL_KEY = 'anestesiapro_fb_user_quota_until_v1';
const LAST_DOC_SIG_KEY = 'anestesiapro_last_doctor_svc_sig_v1';

function readPersistedQuotaUntil(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const v = Number(localStorage.getItem(USER_QUOTA_UNTIL_KEY) || '0');
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

let clientUserSvcQuotaUntil = readPersistedQuotaUntil();

function markUserSvcQuotaExceeded(): void {
  clientUserSvcQuotaUntil = Date.now() + 60 * 60 * 1000;
  if (typeof window !== 'undefined') {
    try { localStorage.setItem(USER_QUOTA_UNTIL_KEY, String(clientUserSvcQuotaUntil)); } catch {}
  }
}

function getDoctorSignature(u: DoctorUser): string {
  return [
    u.id || '',
    u.fullName || '',
    u.email || '',
    u.idNumber || '',
    u.phone || '',
    u.specialty || '',
    u.country || '',
    u.elitePlan?.status || ''
  ].join('|');
}

function isQuotaErr(e: any): boolean {
  const msg = String(e?.message || e?.code || '').toLowerCase();
  return msg.includes('quota') || msg.includes('resource-exhausted');
}

function stripHeavyFieldsForFirestore(user: DoctorUser): Record<string, any> {
  const copy: Record<string, any> = { ...user };
  if (typeof copy.digitalSignatureUrl === 'string' && copy.digitalSignatureUrl.startsWith('data:')) {
    delete copy.digitalSignatureUrl;
  }
  if (typeof copy.digitalStampUrl === 'string' && copy.digitalStampUrl.startsWith('data:')) {
    delete copy.digitalStampUrl;
  }
  return JSON.parse(JSON.stringify(copy));
}

export function getLocalActiveDoctor(): DoctorUser | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY) || localStorage.getItem('activeDoctor');
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Error reading local active doctor:', e);
  }
  return null;
}

export function saveLocalActiveDoctor(user: DoctorUser): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(user));
    localStorage.setItem('activeDoctor', JSON.stringify(user));
  } catch (e) {
    console.error('Error saving local active doctor:', e);
  }
}

export async function verifyCloudUserByEmail(email: string): Promise<DoctorUser | null> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) return null;

  // 1. Express server status endpoint (server-cached, zero wasted client Firestore reads)
  if (!isStaticHostingEnvironment()) {
    try {
      const res = await fetch(resolveAppUrl(`/api/users/status/${encodeURIComponent(cleanEmail)}`));
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.exists && data.user) {
          const found = data.user as DoctorUser;
          saveLocalActiveDoctor(found);
          return found;
        }
      }
    } catch (e) {
      console.warn('Server status verification fallback:', e);
    }
  }

  // 2. Respaldo estático local
  try {
    const res = await fetch(resolveAssetUrl(BACKUP_USERS_URL));
    if (res.ok) {
      const users: DoctorUser[] = await res.json();
      const found = users.find(u => (u.email || '').toLowerCase() === cleanEmail);
      if (found) {
        saveLocalActiveDoctor(found);
        return found;
      }
    }
  } catch (e) {
    console.warn('Could not verify against backup users:', e);
  }
  return null;
}

export async function syncDoctorToFirestore(user: DoctorUser): Promise<void> {
  const userId = user.id || `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const normalizedUser: DoctorUser = { ...user, id: userId };
  saveLocalActiveDoctor(normalizedUser);

  const sig = getDoctorSignature(normalizedUser);
  try {
    if (localStorage.getItem(LAST_DOC_SIG_KEY) === sig) return;
  } catch {}
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  // Dispatch server + Firestore sync strictly in background with short timeouts
  (async () => {
    let serverFirestoreSaved = false;
    if (!isStaticHostingEnvironment()) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(resolveAppUrl('/api/users/register'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(normalizedUser),
          signal: controller.signal
        });
        clearTimeout(t);
        if (res.ok) {
          const data = await res.json();
          if (data?.firestorePersisted) serverFirestoreSaved = true;
        }
      } catch {}
    }

    if (!serverFirestoreSaved && db && Date.now() >= Math.max(clientUserSvcQuotaUntil, readPersistedQuotaUntil())) {
      try {
        const payload = stripHeavyFieldsForFirestore({
          ...normalizedUser,
          medicalId: normalizedUser.idNumber || 'No especificado',
          updatedAt: new Date().toISOString()
        } as any);
        const ok = await withFirestoreTimeout(
          setDoc(doc(db, USERS_COLLECTION, userId), payload, { merge: true }).then(() => true),
          2500,
          false
        );
        if (ok) {
          try { localStorage.setItem(LAST_DOC_SIG_KEY, sig); } catch {}
        }
      } catch (e) {
        if (isQuotaErr(e)) markUserSvcQuotaExceeded();
        console.warn('Could not sync user to Firestore:', e);
      }
    } else if (serverFirestoreSaved) {
      try { localStorage.setItem(LAST_DOC_SIG_KEY, sig); } catch {}
    }
  })().catch(() => {});
}

export async function autoRescueFromLocalStorage(): Promise<DoctorUser | null> {
  const local = getLocalActiveDoctor();
  if (local && local.email) {
    return local;
  }

  return null;
}

export async function registerDoctorInCloud(user: DoctorUser): Promise<DoctorUser> {
  const userId = user.id || `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const completeUser: DoctorUser = {
    ...user,
    id: userId,
    registeredAt: user.registeredAt || new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
    isPro: Boolean(user.isAdmin || user.id === 'usr_carlos_leal_admin'),
    elitePlan: (user.isAdmin || user.id === 'usr_carlos_leal_admin') ? {
      status: 'active',
      planType: 'lifetime',
      expiresAt: 'Permanente (Autor y Fundador)'
    } : {
      status: 'inactive',
      planType: 'standard',
      expiresAt: 'Plan Estándar Gratuito'
    }
  };

  saveLocalActiveDoctor(completeUser);

  // Sync to Express + Firestore in background with short timeouts so UI never blocks
  (async () => {
    let serverFirestoreSaved = false;
    if (!isStaticHostingEnvironment()) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(resolveAppUrl('/api/users/register'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(completeUser),
          signal: controller.signal
        });
        clearTimeout(t);
        if (res.ok) {
          const data = await res.json();
          if (data?.user) {
            saveLocalActiveDoctor(data.user);
          }
          if (data?.firestorePersisted) {
            serverFirestoreSaved = true;
          }
        }
      } catch (e) {
        console.warn('Server register fallback:', e);
      }
    }

    if (!serverFirestoreSaved && db && Date.now() >= Math.max(clientUserSvcQuotaUntil, readPersistedQuotaUntil())) {
      try {
        const payload = stripHeavyFieldsForFirestore({
          ...completeUser,
          medicalId: completeUser.idNumber || 'No especificado',
          updatedAt: new Date().toISOString()
        } as any);
        const ok = await withFirestoreTimeout(
          setDoc(doc(db, USERS_COLLECTION, userId), payload, { merge: true }).then(() => true),
          2500,
          false
        );
        if (ok) {
          try { localStorage.setItem(LAST_DOC_SIG_KEY, getDoctorSignature(completeUser)); } catch {}
        }
      } catch (e) {
        if (isQuotaErr(e)) markUserSvcQuotaExceeded();
        console.warn('Register doctor Firestore write fallback:', e);
      }
    }
  })().catch(() => {});

  return completeUser;
}

export async function getAllDoctors(): Promise<DoctorUser[]> {
  try {
    const res = await getRegisteredUsersList('2534', false);
    if (res?.success && Array.isArray(res.users)) {
      return res.users as DoctorUser[];
    }
  } catch (e) {
    console.warn('Could not fetch all doctors:', e);
  }

  return [];
}

export async function getNotifications(): Promise<any[]> {
  if (!isStaticHostingEnvironment()) {
    try {
      const res = await fetch(resolveAppUrl('/api/notifications'));
      if (res.ok) {
        const data = await res.json();
        if (data?.success && Array.isArray(data.notifications)) {
          return data.notifications;
        }
      }
    } catch (e) {
      console.warn('Error fetching notifications from API:', e);
    }
  }

  try {
    const res = await fetch(resolveAssetUrl('notifications.json'));
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {
    console.warn('Error fetching local notifications:', e);
  }
  return [];
}

export async function getAdminEvents(): Promise<any[]> {
  if (!isStaticHostingEnvironment()) {
    try {
      const res = await fetch(resolveAppUrl('/api/admin/events'));
      if (res.ok) {
        const data = await res.json();
        if (data?.success && Array.isArray(data.events)) {
          return data.events;
        }
      }
    } catch (e) {
      console.warn('Error fetching events from API:', e);
    }
  }

  try {
    const res = await fetch(resolveAssetUrl('admin_events.json'));
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {
    console.warn('Error fetching local events:', e);
  }
  return [];
}

export async function sendBroadcastNotification(title: string, message: string): Promise<any> {
  const notifId = `push-broadcast-${Date.now()}`;
  const newNotif = {
    id: notifId,
    title,
    message,
    date: new Date().toISOString().slice(0, 10),
    badge: 'DIFUSIÓN DPC',
    author: 'Dr. Carlos Leal (Autor)',
    isPushBroadcast: true,
    url: './?source=push_broadcast'
  };

  // 1. Send via Express broadcast endpoint (updates feed + dispatches real Web Push + writes safely to Firestore)
  if (!isStaticHostingEnvironment()) {
    try {
      const res = await fetch(resolveAppUrl('/api/push/send-broadcast'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-author-pin': '2534'
        },
        body: JSON.stringify({
          title,
          message,
          category: 'DIFUSIÓN DPC',
          url: '/?source=push_broadcast'
        })
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.notification) {
          return data.notification;
        }
      }
    } catch (e) {
      console.warn('Could not send broadcast via server API:', e);
    }
  }

  // 2. Disparar notificación nativa de navegador / Service Worker si está soportado
  const iconUrl = resolveAssetUrl('pwa-192x192.png');
  try {
    if ('Notification' in window) {
      if (Notification.permission === 'granted') {
        if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
          navigator.serviceWorker.ready.then(registration => {
            registration.showNotification(title, {
              body: message,
              icon: iconUrl,
              badge: iconUrl,
              vibrate: [200, 100, 200]
            } as any);
          });
        } else {
          new Notification(title, { body: message, icon: iconUrl });
        }
      } else if (Notification.permission !== 'denied') {
        Notification.requestPermission().then(permission => {
          if (permission === 'granted') {
            new Notification(title, { body: message, icon: iconUrl });
          }
        });
      }
    }
  } catch (e) {
    console.warn('Native notification trigger error:', e);
  }

  return newNotif;
}
