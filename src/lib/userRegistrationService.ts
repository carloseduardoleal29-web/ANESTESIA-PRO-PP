import { RegisteredUser, ElitePlanConfig, RegistrationStatsSummary, InstallSource, AppLanguage } from '../types/user';
import { db, doc, setDoc, getDocs, collection, deleteDoc, getDoc, query, where, orderBy, limit, startAfter, getCountFromServer, serverTimestamp } from './firebase';
import { resolveAppUrl } from './statsService';
import { getCurrentPushEndpoint } from './pushNotificationService';
import { isStaticHostingEnvironment } from '../registerServiceWorker';

export type { RegisteredUser, ElitePlanConfig, RegistrationStatsSummary, InstallSource, AppLanguage };

const USER_STORAGE_KEY = 'anestesiapro_registered_user';
const USER_PROMPT_DISMISSED_KEY = 'anestesiapro_user_reg_dismissed_v1';
const PENDING_CLOUD_SYNC_KEY = 'anestesiapro_pending_cloud_sync_v1';
const LAST_ACTIVE_HEARTBEAT_KEY = 'anestesiapro_last_active_heartbeat_v1';
const ADMIN_CRM_CACHE_KEY = 'anestesiapro_admin_crm_cache_v1';
const USER_QUOTA_UNTIL_KEY = 'anestesiapro_fb_user_quota_until_v1';
const USER_QUOTA_HIT_AT_KEY = 'anestesiapro_fb_user_quota_hit_at_v1';
const REG_SETTINGS_CHECKED_AT_KEY = 'anestesiapro_reg_settings_checked_at_v1';
const LAST_SYNCED_PROFILE_SIG_KEY = 'anestesiapro_last_synced_profile_sig_v1';
const APP_VERSION = '2026.2';
const HEARTBEAT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CLIENT_CACHE_TTL_MS = 10 * 60 * 1000;

function buildProfileSyncSignature(user: RegisteredUser): string {
  return [
    user.id || '',
    user.fullName || '',
    user.email || '',
    user.idNumber || '',
    user.phone || '',
    user.country || '',
    user.specialty || '',
    user.workplace || '',
    user.medicalLicenseNumber || '',
    user.collegeRegistration || '',
    user.subspecialty || '',
    user.installSource || '',
    user.elitePlan?.status || '',
    user.elitePlan?.planType || '',
    user.digitalSignatureUrl ? `sig:${user.digitalSignatureUrl.length}` : 'sig:none',
    user.digitalStampUrl ? `stp:${user.digitalStampUrl.length}` : 'stp:none',
    user.updatedAt || ''
  ].join('::');
}

function readSyncedProfileSignature(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(LAST_SYNCED_PROFILE_SIG_KEY) || '';
  } catch {
    return '';
  }
}

function writeSyncedProfileSignature(sig: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LAST_SYNCED_PROFILE_SIG_KEY, sig);
  } catch {}
}

function readUserQuotaUntil(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const val = Number(localStorage.getItem(USER_QUOTA_UNTIL_KEY) || '0');
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

let clientUserFirestoreQuotaUntil = readUserQuotaUntil();

function markUserFirestoreQuotaExceeded(): void {
  const now = Date.now();
  clientUserFirestoreQuotaUntil = now + 60 * 60 * 1000;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(USER_QUOTA_UNTIL_KEY, String(clientUserFirestoreQuotaUntil));
      localStorage.setItem(USER_QUOTA_HIT_AT_KEY, String(now));
    } catch {}
  }
}

let clientUsersCache: {
  timestamp: number;
  users: RegisteredUser[];
  stats: RegistrationStatsSummary;
  lastDocSnapshot: any;
  hasMore: boolean;
} | null = null;

function readPersistentAdminCrmCache(): RegisteredUser[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(ADMIN_CRM_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePersistentAdminCrmCache(users: RegisteredUser[]): void {
  if (typeof window === 'undefined' || !Array.isArray(users) || users.length === 0) return;
  try {
    // Strip large base64 signatures/stamps so localStorage stays compact
    const compact = users.map((u) => {
      const { digitalSignatureUrl, digitalStampUrl, ...rest } = u;
      return rest as RegisteredUser;
    });
    localStorage.setItem(ADMIN_CRM_CACHE_KEY, JSON.stringify(compact));
  } catch {}
}

const PROFILE_MEDIA_COL = 'usuarios_anestesiapro';
const MAX_MEDIA_BYTES = 140000;

function getProfileMediaDocId(userId: string): string {
  return `profile_media_${String(userId || '').trim()}`;
}

function buildCloudSafeUserPayload(user: RegisteredUser): Record<string, any> {
  const raw = JSON.parse(JSON.stringify(user || {}));
  raw.hasDigitalSignature = Boolean(user.digitalSignatureUrl);
  raw.hasDigitalStamp = Boolean(user.digitalStampUrl);
  if (typeof raw.digitalSignatureUrl === 'string' && raw.digitalSignatureUrl.startsWith('data:')) {
    delete raw.digitalSignatureUrl;
  }
  if (typeof raw.digitalStampUrl === 'string' && raw.digitalStampUrl.startsWith('data:')) {
    delete raw.digitalStampUrl;
  }
  // Never persist relative /uploads/ paths that break on Play Store / static hosts
  if (typeof raw.digitalSignatureUrl === 'string' && raw.digitalSignatureUrl.startsWith('/uploads/')) {
    delete raw.digitalSignatureUrl;
  }
  if (typeof raw.digitalStampUrl === 'string' && raw.digitalStampUrl.startsWith('/uploads/')) {
    delete raw.digitalStampUrl;
  }
  return raw;
}

async function compressMediaForCloud(dataUrl?: string | null): Promise<string> {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (!dataUrl.startsWith('data:image/')) {
    // Skip relative server paths that don't work cross-origin
    if (dataUrl.startsWith('/uploads/')) return '';
    return dataUrl;
  }
  if (dataUrl.length <= MAX_MEDIA_BYTES) return dataUrl;
  if (typeof document === 'undefined') return '';
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 360;
          let w = img.naturalWidth || img.width || maxDim;
          let h = img.naturalHeight || img.height || 180;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve('');
          ctx.drawImage(img, 0, 0, w, h);
          const png = canvas.toDataURL('image/png');
          if (png.length <= MAX_MEDIA_BYTES) return resolve(png);
          const webp = canvas.toDataURL('image/webp', 0.78);
          if (webp.length <= MAX_MEDIA_BYTES) return resolve(webp);
          const jpg = canvas.toDataURL('image/jpeg', 0.72);
          return resolve(jpg.length <= MAX_MEDIA_BYTES ? jpg : '');
        } catch {
          resolve('');
        }
      };
      img.onerror = () => resolve('');
      img.src = dataUrl;
    } catch {
      resolve('');
    }
  });
}

/**
 * Stores compact signature & stamp in a dedicated Firestore doc outside registered_users
 * so Play Store and PC web share them seamlessly without bloating Admin list queries.
 */
async function saveProfileMediaToCloud(
  userId: string,
  digitalSignatureUrl: string | undefined | null,
  digitalStampUrl: string | undefined | null,
  updatedAtIso: string
): Promise<boolean> {
  if (!db || !userId || Date.now() < clientUserFirestoreQuotaUntil) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    const [sig, stamp] = await Promise.all([
      compressMediaForCloud(digitalSignatureUrl),
      compressMediaForCloud(digitalStampUrl)
    ]);
    const payload = {
      type: 'profile_media',
      ownerId: userId,
      digitalSignatureUrl: sig,
      digitalStampUrl: stamp,
      updatedAt: updatedAtIso
    };
    const ok = await Promise.race([
      setDoc(doc(db, PROFILE_MEDIA_COL, getProfileMediaDocId(userId)), payload, { merge: true }).then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3000))
    ]);
    return ok;
  } catch (err: any) {
    if (String(err?.message || err?.code || '').toLowerCase().includes('quota') || err?.code === 'resource-exhausted') {
      markUserFirestoreQuotaExceeded();
    }
    return false;
  }
}

async function loadProfileMediaFromCloud(
  userId: string
): Promise<{ digitalSignatureUrl?: string; digitalStampUrl?: string; updatedAt?: string } | null> {
  if (!db || !userId || Date.now() < clientUserFirestoreQuotaUntil) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    const snap = await Promise.race([
      getDoc(doc(db, PROFILE_MEDIA_COL, getProfileMediaDocId(userId))),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000))
    ]);
    if (snap && snap.exists()) {
      const data = snap.data() as any;
      if (data && data.type === 'profile_media') {
        return {
          digitalSignatureUrl: typeof data.digitalSignatureUrl === 'string' ? data.digitalSignatureUrl : undefined,
          digitalStampUrl: typeof data.digitalStampUrl === 'string' ? data.digitalStampUrl : undefined,
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined
        };
      }
    }
  } catch (err: any) {
    if (String(err?.message || err?.code || '').toLowerCase().includes('quota') || err?.code === 'resource-exhausted') {
      markUserFirestoreQuotaExceeded();
    }
  }
  return null;
}

function getProfileTimestampMs(p?: Partial<RegisteredUser> | null): number {
  if (!p) return 0;
  const raw = p.updatedAt || p.lastActiveAt || p.registeredAt || '';
  if (!raw) return 0;
  if (typeof raw === 'object' && typeof (raw as any).toMillis === 'function') {
    return (raw as any).toMillis();
  }
  if (typeof raw === 'object' && typeof (raw as any).seconds === 'number') {
    return (raw as any).seconds * 1000;
  }
  const ms = new Date(String(raw)).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Pulls the latest profile + signature/stamp for the active user directly from Firestore
 * (2 targeted reads max, 3s timeout, quota-safe) so Play Store & PC web always stay identical.
 */
export async function pullLatestUserProfileFromCloud(
  userIdOverride?: string,
  options?: { applyToPreanesthesia?: boolean }
): Promise<RegisteredUser | null> {
  if (typeof window === 'undefined' || !db || Date.now() < clientUserFirestoreQuotaUntil) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const local = getStoredUserProfile();
  const targetId = (userIdOverride || local?.id || '').trim();
  if (!targetId) return null;

  try {
    const [profileSnap, mediaData] = await Promise.all([
      Promise.race([
        getDoc(doc(db, 'registered_users', targetId)),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000))
      ]),
      loadProfileMediaFromCloud(targetId)
    ]);

    if (!profileSnap || !profileSnap.exists()) {
      if (mediaData && local) {
        const mergedMediaOnly: RegisteredUser = {
          ...local,
          digitalSignatureUrl: mediaData.digitalSignatureUrl !== undefined ? (mediaData.digitalSignatureUrl || undefined) : local.digitalSignatureUrl,
          digitalStampUrl: mediaData.digitalStampUrl !== undefined ? (mediaData.digitalStampUrl || undefined) : local.digitalStampUrl,
          hasDigitalSignature: Boolean(mediaData.digitalSignatureUrl ?? local.digitalSignatureUrl),
          hasDigitalStamp: Boolean(mediaData.digitalStampUrl ?? local.digitalStampUrl)
        };
        saveStoredUserProfile(mergedMediaOnly);
        return mergedMediaOnly;
      }
      return null;
    }

    const rawCloud = { ...(profileSnap.data() as any), id: (profileSnap.data() as any)?.id || profileSnap.id } as RegisteredUser;
    const cloudMs = getProfileTimestampMs(rawCloud);
    const localMs = getProfileTimestampMs(local);
    const mediaMs = mediaData?.updatedAt ? new Date(mediaData.updatedAt).getTime() : 0;

    // Resolve signature & stamp accurately (including explicit deletions via empty string "")
    const resolvedSig =
      mediaData && mediaData.digitalSignatureUrl !== undefined && (!local || mediaMs >= localMs || !local.digitalSignatureUrl)
        ? (mediaData.digitalSignatureUrl || undefined)
        : (rawCloud.digitalSignatureUrl && !rawCloud.digitalSignatureUrl.startsWith('/uploads/')
            ? rawCloud.digitalSignatureUrl
            : (local?.digitalSignatureUrl || undefined));

    const resolvedStamp =
      mediaData && mediaData.digitalStampUrl !== undefined && (!local || mediaMs >= localMs || !local.digitalStampUrl)
        ? (mediaData.digitalStampUrl || undefined)
        : (rawCloud.digitalStampUrl && !rawCloud.digitalStampUrl.startsWith('/uploads/')
            ? rawCloud.digitalStampUrl
            : (local?.digitalStampUrl || undefined));

    const isCloudNewer = !local || cloudMs >= localMs;
    const baseWinner = isCloudNewer ? rawCloud : local!;
    const other = isCloudNewer ? local : rawCloud;
    const mergedInstallSource: InstallSource =
      rawCloud.installSource === 'play_store' || local?.installSource === 'play_store'
        ? 'play_store'
        : (baseWinner.installSource || other?.installSource || 'web');

    const resolvedUser: RegisteredUser = {
      ...(other || {}),
      ...baseWinner,
      id: targetId,
      fullName: baseWinner.fullName || other?.fullName || '',
      email: baseWinner.email || other?.email || '',
      idNumber: baseWinner.idNumber !== undefined ? baseWinner.idNumber : (other?.idNumber || ''),
      phone: baseWinner.phone !== undefined ? baseWinner.phone : (other?.phone || ''),
      country: baseWinner.country !== undefined ? baseWinner.country : (other?.country || ''),
      specialty: baseWinner.specialty !== undefined ? baseWinner.specialty : (other?.specialty || ''),
      subspecialty: baseWinner.subspecialty !== undefined ? baseWinner.subspecialty : (other?.subspecialty || ''),
      workplace: baseWinner.workplace !== undefined ? baseWinner.workplace : (other?.workplace || ''),
      medicalLicenseNumber: baseWinner.medicalLicenseNumber !== undefined ? baseWinner.medicalLicenseNumber : (other?.medicalLicenseNumber || ''),
      collegeRegistration: baseWinner.collegeRegistration !== undefined ? baseWinner.collegeRegistration : (other?.collegeRegistration || ''),
      digitalSignatureUrl: resolvedSig,
      digitalStampUrl: resolvedStamp,
      hasDigitalSignature: Boolean(resolvedSig),
      hasDigitalStamp: Boolean(resolvedStamp),
      installSource: mergedInstallSource,
      elitePlan: pickBestElitePlan(rawCloud.elitePlan, local?.elitePlan),
      updatedAt: (cloudMs >= localMs ? rawCloud.updatedAt : local?.updatedAt) || new Date().toISOString()
    };

    saveStoredUserProfile(resolvedUser);
    writeSyncedProfileSignature(buildProfileSyncSignature(resolvedUser));

    if (options?.applyToPreanesthesia !== false) {
      try {
        const licenseStr = (resolvedUser.medicalLicenseNumber || '').trim();
        const colStr = (resolvedUser.collegeRegistration || '').trim();
        const textPayload = {
          doctorName: resolvedUser.fullName || '',
          doctorCedula: resolvedUser.idNumber || '',
          doctorLicense: colStr ? (licenseStr ? `${licenseStr} | Col. ${colStr}` : `Col. ${colStr}`) : licenseStr,
          doctorPhone: resolvedUser.phone || '',
          doctorSpecialty: resolvedUser.specialty?.trim()
            ? (resolvedUser.subspecialty?.trim() ? `${resolvedUser.specialty.trim()} — ${resolvedUser.subspecialty.trim()}` : resolvedUser.specialty.trim())
            : ''
        };
        const textJson = JSON.stringify(textPayload);
        localStorage.setItem('anestesiapro_doctor_text_creds_v1', textJson);
        sessionStorage.setItem('anestesiapro_doctor_text_creds_v1', textJson);
        localStorage.setItem('anestesiapro_doctor_default_credentials_v1', JSON.stringify({
          ...textPayload,
          doctorSignatureDataUrl: resolvedUser.digitalSignatureUrl || null,
          doctorStampDataUrl: resolvedUser.digitalStampUrl || null
        }));
      } catch {}
    }

    return resolvedUser;
  } catch (err: any) {
    if (String(err?.message || err?.code || '').toLowerCase().includes('quota') || err?.code === 'resource-exhausted') {
      markUserFirestoreQuotaExceeded();
    }
    return null;
  }
}

export function invalidateRegisteredUsersCache(): void {
  clientUsersCache = null;
}

export function detectInstallSource(): InstallSource {
  if (typeof window === 'undefined') return 'web';
  try {
    const referrer = (document.referrer || '').toLowerCase();
    const ua = (navigator.userAgent || '').toLowerCase();
    const search = (window.location.search || '').toLowerCase();
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true;

    if (
      referrer.includes('android-app://') ||
      search.includes('source=play_store') ||
      search.includes('utm_source=playstore') ||
      (ua.includes('android') && (ua.includes('; wv)') || isStandalone) && localStorage.getItem('anestesiapro_play_store_twa') === 'true')
    ) {
      try { localStorage.setItem('anestesiapro_play_store_twa', 'true'); } catch {}
      return 'play_store';
    }
    if (isStandalone || localStorage.getItem('anestesiapro_pwa_standalone_recorded') === 'true') {
      return 'pwa';
    }
  } catch {}
  return 'web';
}

export function detectAppLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'es';
  try {
    const stored = (localStorage.getItem('anestesiapro_language') || '').toLowerCase();
    if (stored === 'en' || stored === 'pt' || stored === 'es') return stored;
    const navLang = (navigator.language || 'es').toLowerCase();
    if (navLang.startsWith('en')) return 'en';
    if (navLang.startsWith('pt')) return 'pt';
  } catch {}
  return 'es';
}

function pickBestElitePlan(a?: ElitePlanConfig, b?: ElitePlanConfig): ElitePlanConfig {
  if (a?.status === 'active') return a;
  if (b?.status === 'active') return b;
  if (a?.status === 'pending') return a;
  if (b?.status === 'pending') return b;
  return a || b || {
    status: 'inactive',
    planType: 'standard',
    expiresAt: 'Plan Estándar Gratuito'
  };
}

function setPendingCloudSyncFlag(pending: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (pending) {
      localStorage.setItem(PENDING_CLOUD_SYNC_KEY, 'true');
    } else {
      localStorage.removeItem(PENDING_CLOUD_SYNC_KEY);
    }
  } catch {}
}

export function hasPendingCloudSync(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(PENDING_CLOUD_SYNC_KEY) === 'true';
  } catch {
    return false;
  }
}

// Available countries with medical flags for convenient selection
export const SUPPORTED_COUNTRIES = [
  { code: 'VE', name: 'Venezuela', label: '🇻🇪 Venezuela', phoneCode: '+58' },
  { code: 'CO', name: 'Colombia', label: '🇨🇴 Colombia', phoneCode: '+57' },
  { code: 'MX', name: 'México', label: '🇲🇽 México', phoneCode: '+52' },
  { code: 'ES', name: 'España', label: '🇪🇸 España', phoneCode: '+34' },
  { code: 'AR', name: 'Argentina', label: '🇦🇷 Argentina', phoneCode: '+54' },
  { code: 'CL', name: 'Chile', label: '🇨🇱 Chile', phoneCode: '+56' },
  { code: 'PE', name: 'Perú', label: '🇵🇪 Perú', phoneCode: '+51' },
  { code: 'EC', name: 'Ecuador', label: '🇪🇨 Ecuador', phoneCode: '+593' },
  { code: 'DO', name: 'República Dominicana', label: '🇩🇴 República Dominicana', phoneCode: '+1' },
  { code: 'PA', name: 'Panamá', label: '🇵🇦 Panamá', phoneCode: '+507' },
  { code: 'US', name: 'Estados Unidos', label: '🇺🇸 Estados Unidos', phoneCode: '+1' },
  { code: 'CR', name: 'Costa Rica', label: '🇨🇷 Costa Rica', phoneCode: '+506' },
  { code: 'GT', name: 'Guatemala', label: '🇬🇹 Guatemala', phoneCode: '+502' },
  { code: 'BO', name: 'Bolivia', label: '🇧🇴 Bolivia', phoneCode: '+591' },
  { code: 'UY', name: 'Uruguay', label: '🇺🇾 Uruguay', phoneCode: '+598' },
  { code: 'PY', name: 'Paraguay', label: '🇵🇾 Paraguay', phoneCode: '+595' },
  { code: 'HN', name: 'Honduras', label: '🇭🇳 Honduras', phoneCode: '+504' },
  { code: 'SV', name: 'El Salvador', label: '🇸🇻 El Salvador', phoneCode: '+503' },
  { code: 'NI', name: 'Nicaragua', label: '🇳🇮 Nicaragua', phoneCode: '+505' },
  { code: 'BR', name: 'Brasil', label: '🇧🇷 Brasil', phoneCode: '+55' },
  { code: 'OT', name: 'Otro País', label: '🌍 Otro País', phoneCode: '+' }
];

export const SPECIALTY_OPTIONS = [
  'Médico Especialista en Anestesiología y Reanimación',
  'Médico Residente de Anestesiología (R1 / R2 / R3)',
  'Médico Especialista en Medicina Crítica / UCI',
  'Médico Cirujano / Especialista Quirúrgico',
  'Médico General / Emergenciólogo',
  'Licenciado(a) en Enfermería de Anestesia / Quirófano',
  'Estudiante de Medicina / Pregrado',
  'Otro Profesional de la Salud'
];

const IDB_NAME = 'AnestesiaProUserDB_v2';
const IDB_STORE = 'user_profile_store';

function saveToIndexedDB(key: string, data: any): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) return resolve();
    try {
      const request = window.indexedDB.open(IDB_NAME, 1);
      request.onupgradeneeded = (e: any) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = (e: any) => {
        const db = e.target.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        store.put(data, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      };
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function getFromIndexedDB(key: string): Promise<any> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) return resolve(null);
    try {
      const request = window.indexedDB.open(IDB_NAME, 1);
      request.onupgradeneeded = (e: any) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = (e: any) => {
        const db = e.target.result;
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const getReq = store.get(key);
        getReq.onsuccess = () => resolve(getReq.result || null);
        getReq.onerror = () => resolve(null);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function setPermanentCookie(name: string, value: string, days = 3650): void {
  if (typeof document === 'undefined') return;
  try {
    const expires = new Date(Date.now() + days * 864e5).toUTCString();
    document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
  } catch {}
}

function getPermanentCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const matches = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/([\.$?*|{}\(\)\[\]\\\/\+^])/g, '\\$1') + '=([^;]*)'));
    return matches ? decodeURIComponent(matches[1]) : null;
  } catch {
    return null;
  }
}

export function isCarlosAdminUser(user?: Partial<RegisteredUser> | null): boolean {
  if (!user || typeof user !== 'object') return false;
  const id = String(user.id || '').toLowerCase().trim();
  const email = String(user.email || '').toLowerCase().trim();
  const cedulaDigits = String(user.idNumber || '').replace(/[^0-9]/g, '');
  const phoneDigits = String(user.phone || '').replace(/[^0-9]/g, '');
  const role = String(user.role || '').toLowerCase().trim();

  return Boolean(
    id === 'usr_carlos_leal_admin' ||
    role === 'admin' ||
    user.isAdmin === true ||
    email === 'carloseduardoleal29@gmail.com' ||
    email === 'carlos.leal@anestesiapro.com' ||
    email.includes('carloseduardoleal') ||
    cedulaDigits === '15489288' ||
    (phoneDigits.length >= 10 && phoneDigits.endsWith('4243291438'))
  );
}

export function persistAuthorAdminFlags(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('anestesiapro_is_author_admin', 'true');
    localStorage.setItem('anestesiapro_author_admin', 'true');
    localStorage.setItem('anestesiapro_pin_authorized', 'true');
    localStorage.setItem('anestesiapro_admin_mode', 'true');
    localStorage.setItem('anestesiapro_admin_pin_verified', 'true');
    sessionStorage.setItem('anestesiapro_author_session', 'true');
    sessionStorage.setItem('anestesiapro_pin_authorized', 'true');
    setPermanentCookie('anestesiapro_is_author_admin', 'true');
    setPermanentCookie('anestesiapro_pin_authorized', 'true');
    (window as any).__ANESTESIAPRO_IS_ADMIN__ = true;
  } catch {}
}

function buildMasterCarlosProfile(base?: Partial<RegisteredUser> | null): RegisteredUser {
  const hasExplicit = <K extends keyof RegisteredUser>(key: K): boolean =>
    Boolean(base && Object.prototype.hasOwnProperty.call(base, key) && base[key] !== undefined);
  const hasBase = Boolean(base && Object.keys(base).length > 0);

  return {
    ...(base || {}),
    id: 'usr_carlos_leal_admin',
    fullName: hasExplicit('fullName') ? String(base!.fullName || '').trim() || 'Dr. Carlos Eduardo Leal' : 'Dr. Carlos Eduardo Leal',
    idNumber: hasExplicit('idNumber') ? String(base!.idNumber || '').trim() : '',
    email: hasExplicit('email') ? String(base!.email || '').trim().toLowerCase() || 'carloseduardoleal29@gmail.com' : 'carloseduardoleal29@gmail.com',
    country: hasExplicit('country') ? String(base!.country || '').trim() : '',
    specialty: hasExplicit('specialty') ? String(base!.specialty || '').trim() : '',
    subspecialty: hasExplicit('subspecialty') ? String(base!.subspecialty || '').trim() : '',
    workplace: hasExplicit('workplace') ? String(base!.workplace || '').trim() : '',
    phone: hasExplicit('phone') ? String(base!.phone || '').trim() : '',
    medicalLicenseNumber: hasExplicit('medicalLicenseNumber') ? String(base!.medicalLicenseNumber || '').trim() : '',
    collegeRegistration: hasExplicit('collegeRegistration') ? String(base!.collegeRegistration || '').trim() : '',
    digitalSignatureUrl: hasExplicit('digitalSignatureUrl') ? (base!.digitalSignatureUrl || undefined) : undefined,
    digitalStampUrl: hasExplicit('digitalStampUrl') ? (base!.digitalStampUrl || undefined) : undefined,
    role: 'admin',
    isAdmin: true,
    registeredAt: base?.registeredAt || '',
    // Never stamp Date.now() on an empty synthetic baseline stub, or it overrides real saved Firestore records!
    lastActiveAt: hasBase ? (base?.lastActiveAt || '') : '',
    updatedAt: hasBase ? base?.updatedAt : undefined,
    device: base?.device || 'Smartphone / Web (Autor y Fundador)',
    installSource: base?.installSource || (hasBase ? detectInstallSource() : 'web'),
    elitePlan: {
      status: 'active',
      planType: 'lifetime',
      activatedAt: base?.elitePlan?.activatedAt || '2026-10-01T00:00:00.000Z',
      expiresAt: 'Permanente (Autor y Fundador)'
    }
  };
}

/**
 * Gets the current registered user profile saved in this device's storage
 */
export function getStoredUserProfile(): RegisteredUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const normalizeIfAdmin = (candidate: RegisteredUser): RegisteredUser => {
      if (isCarlosAdminUser(candidate)) {
        const master = buildMasterCarlosProfile(candidate);
        persistAuthorAdminFlags();
        try { localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(master)); } catch {}
        return master;
      }
      return candidate;
    };

    // 1. Primary: localStorage
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.fullName) {
        return normalizeIfAdmin(parsed as RegisteredUser);
      }
    }

    // 2. Fallback: sessionStorage
    const rawSession = sessionStorage.getItem(USER_STORAGE_KEY);
    if (rawSession) {
      const parsed = JSON.parse(rawSession);
      if (parsed && typeof parsed === 'object' && parsed.fullName) {
        try { localStorage.setItem(USER_STORAGE_KEY, rawSession); } catch {}
        return normalizeIfAdmin(parsed as RegisteredUser);
      }
    }

    // 3. Fallback: Permanent Cookie JSON (compact, without heavy base64 images)
    const cookieJson = getPermanentCookie(USER_STORAGE_KEY);
    if (cookieJson) {
      try {
        const parsed = JSON.parse(cookieJson);
        if (parsed && typeof parsed === 'object' && parsed.fullName) {
          const resolved = normalizeIfAdmin(parsed as RegisteredUser);
          try { localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(resolved)); } catch {}
          return resolved;
        }
      } catch {}
    }

    // 4. Fallback: window.name backup
    if (window.name && window.name.includes('__anestesiapro_user__')) {
      try {
        const parsedWin = JSON.parse(window.name);
        if (parsedWin && parsedWin.__anestesiapro_user__ && parsedWin.__anestesiapro_user__.fullName) {
          const resolved = normalizeIfAdmin(parsedWin.__anestesiapro_user__ as RegisteredUser);
          try { localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(resolved)); } catch {}
          return resolved;
        }
      } catch {}
    }

    // 5. Fallback: auxiliary local keys (doctor_user / medico / preanesthesia)
    for (const altKey of ['anestesiapro_doctor_user', 'activeDoctor', 'anestesiapro_medico', 'preanesthesia_doctor_profile']) {
      try {
        const altRaw = localStorage.getItem(altKey);
        if (altRaw) {
          const alt = JSON.parse(altRaw);
          const candidateName = alt?.fullName || alt?.doctorName;
          const candidateEmail = alt?.email || alt?.doctorEmail || '';
          const candidateCedula = alt?.idNumber || alt?.doctorCedula || '';
          if (candidateName && (candidateEmail || candidateCedula || alt?.phone || alt?.doctorPhone)) {
            const rebuilt: RegisteredUser = {
              id: alt?.id || `usr_${Date.now()}`,
              fullName: candidateName,
              email: candidateEmail,
              idNumber: candidateCedula,
              phone: alt?.phone || alt?.doctorPhone || '',
              country: alt?.country || '',
              specialty: alt?.specialty || alt?.doctorSpecialty || '',
              digitalSignatureUrl: alt?.digitalSignatureUrl || alt?.doctorSignatureDataUrl || undefined,
              digitalStampUrl: alt?.digitalStampUrl || alt?.doctorStampDataUrl || undefined,
              registeredAt: alt?.registeredAt || alt?.createdAt || new Date().toISOString(),
              lastActiveAt: new Date().toISOString(),
              elitePlan: alt?.elitePlan || { status: 'inactive', planType: 'standard', expiresAt: 'Plan Estándar Gratuito' }
            };
            const resolved = normalizeIfAdmin(rebuilt);
            try { localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(resolved)); } catch {}
            return resolved;
          }
        }
      } catch {}
    }

    // 6. Fallback: individual redundant keys & persistent cookies
    const name = localStorage.getItem('anestesiapro_reg_user_name') || getPermanentCookie('anestesiapro_user_name');
    const email = localStorage.getItem('anestesiapro_reg_user_email') || getPermanentCookie('anestesiapro_user_email');
    const cedula = localStorage.getItem('anestesiapro_reg_user_cedula') || getPermanentCookie('anestesiapro_user_cedula');
    const phone = localStorage.getItem('anestesiapro_reg_user_phone') || getPermanentCookie('anestesiapro_user_phone');
    const storedId = localStorage.getItem('anestesiapro_reg_user_id') || getPermanentCookie('anestesiapro_user_id');
    const cedulaDigits = String(cedula || '').replace(/[^0-9]/g, '');
    const emailLower = String(email || '').toLowerCase().trim();

    if (
      cedulaDigits === '15489288' ||
      emailLower === 'carloseduardoleal29@gmail.com' ||
      emailLower === 'carlos.leal@anestesiapro.com' ||
      storedId === 'usr_carlos_leal_admin'
    ) {
      const master = buildMasterCarlosProfile({
        fullName: name || undefined,
        email: emailLower || undefined,
        idNumber: cedula || undefined,
        phone: phone || undefined
      });
      persistAuthorAdminFlags();
      try { localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(master)); } catch {}
      return master;
    }

    if (name && (email || cedula || phone)) {
      const savedEliteStatus = getPermanentCookie('anestesiapro_user_elite');
      const rebuilt: RegisteredUser = {
        id: storedId || `usr_${Date.now()}`,
        fullName: name,
        email: email || '',
        idNumber: cedula || '',
        phone: phone || '',
        country: '',
        specialty: '',
        registeredAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
        elitePlan: savedEliteStatus === 'active'
          ? { status: 'active', planType: '1y', expiresAt: 'ilimitado' }
          : { status: 'inactive', planType: 'standard', expiresAt: 'Plan Estándar Gratuito' }
      };
      const resolved = normalizeIfAdmin(rebuilt);
      try { localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(resolved)); } catch {}
      return resolved;
    }

    // 7. Check if author / admin mode is active (Dr. Carlos Leal) across localStorage, sessionStorage & cookies
    const isAuthorDetected =
      localStorage.getItem('anestesiapro_is_author_admin') === 'true' ||
      localStorage.getItem('anestesiapro_author_admin') === 'true' ||
      localStorage.getItem('anestesiapro_pin_authorized') === 'true' ||
      localStorage.getItem('anestesiapro_admin_mode') === 'true' ||
      getPermanentCookie('anestesiapro_is_author_admin') === 'true' ||
      getPermanentCookie('anestesiapro_pin_authorized') === 'true' ||
      sessionStorage.getItem('anestesiapro_author_session') === 'true' ||
      (typeof window !== 'undefined' && (
        window.location.search.includes('carlos=2534') ||
        window.location.search.includes('carlos=2026') ||
        window.location.search.includes('panel=2534')
      ));

    if (isAuthorDetected) {
      const authorProfile = buildMasterCarlosProfile();
      persistAuthorAdminFlags();
      try { localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(authorProfile)); } catch {}
      return authorProfile;
    }

    return null;
  } catch (e) {
    console.warn('[AnestesiaPro User] Error reading stored profile:', e);
    return null;
  }
}

/**
 * Saves or updates the registered user profile across ALL persistent storage layers
 * (LocalStorage, SessionStorage, IndexedDB, 10-year Cookies, and Window.Name)
 * so the device permanently remembers the user profile and NEVER prompts again.
 */
export function saveStoredUserProfile(user: RegisteredUser): void {
  if (typeof window === 'undefined') return;
  try {
    const isAdminUser = isCarlosAdminUser(user);
    const normalizedUser: RegisteredUser = isAdminUser ? buildMasterCarlosProfile(user) : user;

    if (isAdminUser) {
      persistAuthorAdminFlags();
    }

    const json = JSON.stringify(normalizedUser);
    // 1. Primary localStorage
    localStorage.setItem(USER_STORAGE_KEY, json);
    localStorage.setItem('anestesiapro_device_registered', 'true');
    localStorage.setItem('anestesiapro_user_registered_permanently', 'true');
    localStorage.setItem('anestesiapro_reg_user_name', normalizedUser.fullName || '');
    localStorage.setItem('anestesiapro_reg_user_email', normalizedUser.email || '');
    localStorage.setItem('anestesiapro_registered_name', normalizedUser.fullName || '');
    localStorage.setItem('anestesiapro_registered_email', normalizedUser.email || '');
    if (normalizedUser.idNumber) localStorage.setItem('anestesiapro_reg_user_cedula', normalizedUser.idNumber);
    if (normalizedUser.phone) localStorage.setItem('anestesiapro_reg_user_phone', normalizedUser.phone);
    if (normalizedUser.id) localStorage.setItem('anestesiapro_reg_user_id', normalizedUser.id);

    // 2. SessionStorage for current active session
    sessionStorage.setItem(USER_STORAGE_KEY, json);
    sessionStorage.setItem('anestesiapro_device_registered', 'true');

    // 3. Persistent 10-year Cookies: strip heavy base64 signature/stamp so cookie NEVER exceeds browser 4KB limit
    const { digitalSignatureUrl: _sig, digitalStampUrl: _stamp, ...cookieSafeProfile } = normalizedUser;
    const cookieJson = JSON.stringify(cookieSafeProfile);
    if (cookieJson.length < 3500) {
      setPermanentCookie(USER_STORAGE_KEY, cookieJson);
    } else {
      setPermanentCookie(USER_STORAGE_KEY, JSON.stringify({
        id: normalizedUser.id,
        fullName: normalizedUser.fullName,
        email: normalizedUser.email,
        idNumber: normalizedUser.idNumber,
        phone: normalizedUser.phone,
        role: normalizedUser.role,
        isAdmin: normalizedUser.isAdmin,
        elitePlan: normalizedUser.elitePlan
      }));
    }
    setPermanentCookie('anestesiapro_device_registered', 'true');
    setPermanentCookie('anestesiapro_user_name', normalizedUser.fullName || '');
    setPermanentCookie('anestesiapro_user_email', normalizedUser.email || '');
    setPermanentCookie('anestesiapro_user_elite', normalizedUser.elitePlan?.status || 'inactive');
    if (normalizedUser.idNumber) setPermanentCookie('anestesiapro_user_cedula', normalizedUser.idNumber);
    if (normalizedUser.phone) setPermanentCookie('anestesiapro_user_phone', normalizedUser.phone);
    if (normalizedUser.id) setPermanentCookie('anestesiapro_user_id', normalizedUser.id);

    // 4. IndexedDB async backup (deep browser storage with full signature & stamp)
    saveToIndexedDB(USER_STORAGE_KEY, normalizedUser).catch(() => {});

    // 5. Window.Name session memory (compact safe payload)
    try {
      window.name = JSON.stringify({ __anestesiapro_user__: cookieSafeProfile });
    } catch {}

    // Also notify any listeners across the app
    window.dispatchEvent(new CustomEvent('anestesiapro_user_profile_updated', { detail: normalizedUser }));
    if (isAdminUser || normalizedUser.elitePlan?.status === 'active') {
      window.dispatchEvent(new CustomEvent('anestesiapro_elite_unlocked', { detail: { isAuthor: isAdminUser } }));
    }
  } catch (e) {
    console.warn('[AnestesiaPro User] Error saving profile to storage:', e);
  }
}

/**
 * Asynchronously attempts to recover registration from IndexedDB, Cookies, or Server database
 * if local storage was cleared or evicted by the operating system.
 */
export async function autoRestoreRegistrationAsync(): Promise<RegisteredUser | null> {
  if (typeof window === 'undefined') return null;

  const shouldRunHeartbeat = (): boolean => {
    if (hasPendingCloudSync()) return true;
    try {
      const lastBeat = Number(localStorage.getItem(LAST_ACTIVE_HEARTBEAT_KEY) || '0');
      return !lastBeat || (Date.now() - lastBeat) > HEARTBEAT_TTL_MS;
    } catch {
      return false;
    }
  };

  // 1. Check synchronous storage first
  const current = getStoredUserProfile();
  if (current && current.fullName && current.fullName.trim().length >= 3) {
    if (isCarlosAdminUser(current)) {
      persistAuthorAdminFlags();
    }
    saveStoredUserProfile(current);

    // Pull latest cloud profile + signature/stamp ONCE per session so Play Store & PC stay synced
    try {
      const pullKey = `anestesiapro_profile_pulled_${current.id}`;
      if (!sessionStorage.getItem(pullKey) && !hasPendingCloudSync()) {
        sessionStorage.setItem(pullKey, '1');
        pullLatestUserProfileFromCloud(current.id).catch(() => {});
      }
    } catch {}

    if (hasPendingCloudSync()) {
      syncLocalProfileToCloudFirestore(current, true).then((res) => {
        if (res.cloudSynced) {
          try { localStorage.setItem(LAST_ACTIVE_HEARTBEAT_KEY, String(Date.now())); } catch {}
        }
      }).catch(() => {});
    } else if (shouldRunHeartbeat()) {
      const wasActive = current.elitePlan?.status === 'active';
      syncLocalProfileToCloudFirestore(current).then((res) => {
        if (res.cloudSynced) {
          try { localStorage.setItem(LAST_ACTIVE_HEARTBEAT_KEY, String(Date.now())); } catch {}
          if (res.user && res.user.elitePlan?.status === 'active' && !wasActive && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('anestesiapro_user_profile_updated', { detail: res.user }));
            window.dispatchEvent(new CustomEvent('anestesiapro_elite_unlocked', { detail: { isAuthor: false } }));
          }
        }
      }).catch(() => {});
    }
    return current;
  }

  // 2. Deep check in IndexedDB
  try {
    const idbProfile = await getFromIndexedDB(USER_STORAGE_KEY);
    if (idbProfile && idbProfile.fullName && (idbProfile.email || idbProfile.idNumber || idbProfile.phone || isCarlosAdminUser(idbProfile))) {
      saveStoredUserProfile(idbProfile as RegisteredUser);
      if (shouldRunHeartbeat()) {
        syncLocalProfileToCloudFirestore(idbProfile as RegisteredUser).catch(() => {});
      }
      return getStoredUserProfile() || (idbProfile as RegisteredUser);
    }
  } catch {}

  // 3. Check Cookie / LocalStorage identifier against Server API + Cloud Firestore
  try {
    const identifier = getPermanentCookie('anestesiapro_user_email') ||
                       getPermanentCookie('anestesiapro_user_cedula') ||
                       getPermanentCookie('anestesiapro_user_phone') ||
                       localStorage.getItem('anestesiapro_reg_user_email') ||
                       localStorage.getItem('anestesiapro_reg_user_cedula') ||
                       localStorage.getItem('anestesiapro_reg_user_phone');

    if (identifier && identifier.trim().length >= 3) {
      const restoredUser = await lookupUserProfileInCloud(identifier.trim());
      if (restoredUser) {
        saveStoredUserProfile(restoredUser);
        if (shouldRunHeartbeat()) {
          syncLocalProfileToCloudFirestore(restoredUser).catch(() => {});
        }
        return getStoredUserProfile() || restoredUser;
      }
    }
  } catch {}

  return null;
}

/**
 * Looks up a doctor profile across Express backend AND Cloud Firestore (cross-device recovery)
 */
export async function lookupUserProfileInCloud(identifier: string, forceCloud: boolean = false): Promise<RegisteredUser | null> {
  const raw = (identifier || '').trim();
  if (!raw) return null;

  const clean = raw.toLowerCase();
  const cleanStripped = clean.replace(/[\s.\-]/g, '');
  const cleanDigits = clean.replace(/[^0-9]/g, '');
  const cleanPhone = normalizePhoneDigits(clean);

  // Instant recognition for Dr. Carlos Leal (even if cloud/quota is busy)
  const isCarlosIdentifier =
    clean === 'usr_carlos_leal_admin' ||
    clean === 'carloseduardoleal29@gmail.com' ||
    clean === 'carlos.leal@anestesiapro.com' ||
    cleanDigits === '15489288' ||
    (cleanPhone.length >= 10 && cleanPhone.endsWith('4243291438'));

  // 1. Express backend lookup (supports force=true for immediate license verification)
  let serverCheckedCloud = false;
  if (!isStaticHostingEnvironment()) {
    try {
      const res = await fetch(resolveAppUrl(`/api/users/status/${encodeURIComponent(raw)}?force=${forceCloud ? 'true' : 'false'}&_t=${Date.now()}`));
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.exists && data.user) {
          return data.user as RegisteredUser;
        }
        if (data.success && data.cloudChecked) {
          serverCheckedCloud = true;
        }
      }
    } catch {}
  }

  if (isCarlosIdentifier) {
    return buildMasterCarlosProfile();
  }

  // Avoid duplicate Firestore query when Express already queried Firestore for the same identifier
  if (serverCheckedCloud && !forceCloud) return null;

  // 2. Direct Cloud Firestore targeted fallback (respecting quota backoff)
  if (!db || Date.now() < clientUserFirestoreQuotaUntil) return null;

  const matchesDoctor = (u: any): boolean => {
    if (!u || !u.fullName) return false;
    const uId = String(u.id || '').toLowerCase().trim();
    const uEmail = String(u.email || '').toLowerCase().trim();
    const uIdNumber = String(u.idNumber || '').toLowerCase().trim();
    const uIdStripped = uIdNumber.replace(/[\s.\-]/g, '');
    const uIdDigits = uIdNumber.replace(/[^0-9]/g, '');
    const uPhone = normalizePhoneDigits(u.phone);

    return (
      uId === clean ||
      (uEmail.length >= 4 && uEmail === clean) ||
      (uIdNumber.length >= 4 && uIdNumber === clean) ||
      (uIdStripped.length >= 6 && cleanStripped.length >= 6 && uIdStripped === cleanStripped) ||
      (uIdDigits.length >= 6 && cleanDigits.length >= 6 && uIdDigits === cleanDigits) ||
      (uPhone.length >= 8 && cleanPhone.length >= 8 && uPhone === cleanPhone)
    );
  };

  // Direct Firestore targeted lookup (1-2 read units instead of scanning multiple collections)
  try {
    const colRef = collection(db, 'registered_users');

    // 2a. Exact document ID check first (1 read unit)
    if (raw.startsWith('usr_')) {
      const directSnap = await Promise.race([
        getDoc(doc(db, 'registered_users', raw)),
        new Promise<null>((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000))
      ]);
      if (directSnap && directSnap.exists()) {
        const data = { ...directSnap.data(), id: directSnap.data()?.id || directSnap.id };
        if (matchesDoctor(data)) return data as RegisteredUser;
      }
    }

    // 2b. Targeted query by email (1 read unit)
    if (clean.includes('@')) {
      const qEmail = query(colRef, where('email', '==', clean), limit(1));
      const emailSnap = await Promise.race([
        getDocs(qEmail),
        new Promise<null>((_, reject) => setTimeout(() => reject(new Error('timeout')), 3500))
      ]);
      if (emailSnap && !emailSnap.empty) {
        const d = emailSnap.docs[0];
        const data = { ...d.data(), id: d.data()?.id || d.id };
        if (matchesDoctor(data)) return data as RegisteredUser;
      }
    }

    // 2c. Targeted query by idNumber / cedula (1 read unit)
    if (cleanDigits.length >= 6) {
      const qCedula = query(colRef, where('idNumber', '==', raw.toUpperCase()), limit(1));
      const cedulaSnap = await Promise.race([
        getDocs(qCedula),
        new Promise<null>((_, reject) => setTimeout(() => reject(new Error('timeout')), 3500))
      ]);
      if (cedulaSnap && !cedulaSnap.empty) {
        const d = cedulaSnap.docs[0];
        const data = { ...d.data(), id: d.data()?.id || d.id };
        if (matchesDoctor(data)) return data as RegisteredUser;
      }
    }

    // 2d. Bounded scan ONLY when explicitly forced
    if (forceCloud) {
      const snap = await Promise.race([
        getDocs(query(colRef, limit(50))),
        new Promise<null>((_, reject) => setTimeout(() => reject(new Error('timeout')), 4500))
      ]);
      if (snap && !snap.empty) {
        let found: RegisteredUser | null = null;
        snap.forEach((d) => {
          if (found) return;
          const data = { ...d.data(), id: d.data()?.id || d.id };
          if (matchesDoctor(data)) {
            found = data as RegisteredUser;
          }
        });
        if (found) return found;
      }
    }
  } catch (err: any) {
    if (String(err?.message || err?.code || '').toLowerCase().includes('quota') || err?.code === 'resource-exhausted') {
      markUserFirestoreQuotaExceeded();
    }
  }

  return null;
}

/**
 * Ensures any profile stored locally on the user's phone/PC is safely uploaded
 * to Google Cloud Firestore and server backups, recovering any trapped offline registrations.
 */
export async function syncLocalProfileToCloudFirestore(
  profile?: RegisteredUser | null,
  forceSync: boolean = false
): Promise<{
  serverSynced: boolean;
  firestoreSynced: boolean;
  cloudSynced: boolean;
  user?: RegisteredUser;
}> {
  const user = profile || getStoredUserProfile();
  if (!user || !user.fullName || (!user.email && !user.idNumber && !user.phone)) {
    return { serverSynced: false, firestoreSynced: false, cloudSynced: false };
  }

  let serverSynced = false;
  let serverFirestoreSaved = false;
  let firestoreSynced = false;
  const nowIso = new Date().toISOString();
  let finalUser: RegisteredUser = {
    ...user,
    id: user.id || `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    installSource: user.installSource === 'play_store' || detectInstallSource() === 'play_store' ? 'play_store' : (user.installSource || detectInstallSource()),
    appLanguage: user.appLanguage || detectAppLanguage(),
    appVersion: APP_VERSION,
    lastActiveAt: nowIso,
    updatedAt: user.updatedAt || nowIso
  };

  // Skip completely if nothing changed and not expired heartbeat (prevents redundant reads/writes)
  const profileSig = buildProfileSyncSignature(finalUser);
  let lastHeartbeat = 0;
  try { lastHeartbeat = Number(localStorage.getItem(LAST_ACTIVE_HEARTBEAT_KEY) || '0'); } catch {}
  if (!forceSync && !hasPendingCloudSync() && readSyncedProfileSignature() === profileSig && (Date.now() - lastHeartbeat < HEARTBEAT_TTL_MS)) {
    return { serverSynced: true, firestoreSynced: true, cloudSynced: true, user: finalUser };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setPendingCloudSyncFlag(true);
    return { serverSynced: false, firestoreSynced: false, cloudSynced: false, user: finalUser };
  }

  try {
    // 1. Always sync compact signature & stamp directly to dedicated Firestore profile_media doc
    const mediaSyncPromise = saveProfileMediaToCloud(
      finalUser.id,
      finalUser.digitalSignatureUrl,
      finalUser.digitalStampUrl,
      finalUser.updatedAt || nowIso
    );

    // 2. Upload to server backup first with strict 3s timeout
    if (!isStaticHostingEnvironment()) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 3000);
        const srvRes = await fetch(resolveAppUrl('/api/users/register'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(finalUser),
          signal: controller.signal
        });
        clearTimeout(t);
        if (srvRes.ok) {
          const srvData = await srvRes.json();
          if (srvData.success && srvData.user) {
            serverSynced = true;
            serverFirestoreSaved = Boolean(srvData.firestorePersisted);
            finalUser = {
              ...finalUser,
              ...srvData.user,
              // Keep local data URL signature/stamp intact (never replace with relative /uploads path)
              digitalSignatureUrl: finalUser.digitalSignatureUrl ?? srvData.user.digitalSignatureUrl,
              digitalStampUrl: finalUser.digitalStampUrl ?? srvData.user.digitalStampUrl,
              installSource: finalUser.installSource === 'play_store' || srvData.user.installSource === 'play_store' ? 'play_store' : (srvData.user.installSource || finalUser.installSource),
              elitePlan: pickBestElitePlan(srvData.user.elitePlan, finalUser.elitePlan)
            };
            saveStoredUserProfile(finalUser);
          }
        }
      } catch {}
    }

    // 3. Direct Cloud Firestore write (always runs on static/Play Store hosts or when server did not persist)
    if (db && (!serverFirestoreSaved || forceSync) && Date.now() >= clientUserFirestoreQuotaUntil) {
      try {
        const userId = finalUser.id;
        const cleanPayload = buildCloudSafeUserPayload(finalUser);
        const written = await Promise.race([
          setDoc(doc(db, 'registered_users', userId), {
            ...cleanPayload,
            updatedAt: finalUser.updatedAt || nowIso
          }, { merge: true }).then(() => true),
          new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3000))
        ]);
        firestoreSynced = written;
      } catch (err: any) {
        if (String(err?.message || err?.code || '').toLowerCase().includes('quota') || err?.code === 'resource-exhausted') {
          markUserFirestoreQuotaExceeded();
        }
      }
    }

    await mediaSyncPromise;
  } catch (err) {
    console.warn('[AnestesiaPro User] Background profile sync notice:', err);
  }

  const cloudSynced = serverSynced || firestoreSynced;
  setPendingCloudSyncFlag(!cloudSynced);
  if (cloudSynced) {
    writeSyncedProfileSignature(buildProfileSyncSignature(finalUser));
    invalidateRegisteredUsersCache();
    try { localStorage.setItem(LAST_ACTIVE_HEARTBEAT_KEY, String(Date.now())); } catch {}
  }

  return { serverSynced, firestoreSynced, cloudSynced, user: finalUser };
}

/**
 * Flushes any queued offline registration or credential update as soon as connectivity resumes.
 */
export async function flushPendingProfileSync(): Promise<boolean> {
  if (!hasPendingCloudSync()) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (Date.now() < clientUserFirestoreQuotaUntil && isStaticHostingEnvironment()) return false;
  const res = await syncLocalProfileToCloudFirestore();
  return res.cloudSynced;
}

/**
 * Removes the stored user profile (e.g. on manual logout/reset)
 */
export function clearStoredUserProfile(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(USER_STORAGE_KEY);
    localStorage.removeItem('anestesiapro_device_registered');
    localStorage.removeItem('anestesiapro_user_registered_permanently');
    sessionStorage.removeItem(USER_STORAGE_KEY);
    sessionStorage.removeItem('anestesiapro_device_registered');
    window.dispatchEvent(new CustomEvent('anestesiapro_user_profile_updated', { detail: null }));
  } catch (e) {}
}

/**
 * Checks whether this device has an active registered user.
 * Once registered, returns TRUE permanently so the user is NEVER asked again.
 */
export function isUserRegistered(): boolean {
  if (typeof window === 'undefined') return false;

  // 1. Author & Superadmin permanent bypass (Dr. Carlos Leal)
  if (
    localStorage.getItem('anestesiapro_is_author_admin') === 'true' ||
    localStorage.getItem('anestesiapro_author_admin') === 'true' ||
    localStorage.getItem('anestesiapro_pin_authorized') === 'true' ||
    sessionStorage.getItem('anestesiapro_author_session') === 'true' ||
    (window as any).__ANESTESIAPRO_IS_ADMIN__ === true
  ) {
    return true;
  }

  // 2. Strict check: Must have a legitimate stored medical user profile with full name and contact/identifier
  const profile = getStoredUserProfile();
  if (profile && profile.fullName && profile.fullName.trim().length >= 3 && (profile.email || profile.idNumber || profile.phone)) {
    return true;
  }

  return false;
}

/**
 * Checks whether a specific user (or the current stored user) has active Elite Plan access
 */
export function isUserEliteActive(targetUser?: RegisteredUser | null): boolean {
  if (typeof window !== 'undefined') {
    if (
      localStorage.getItem('anestesiapro_is_author_admin') === 'true' ||
      sessionStorage.getItem('anestesiapro_author_session') === 'true'
    ) {
      return true;
    }
  }

  const profile = targetUser !== undefined ? targetUser : getStoredUserProfile();
  if (!profile) return false;
  
  // Dr. Carlos Leal author bypass
  if (profile.role === 'admin' || profile.isAdmin || profile.id === 'usr_carlos_leal_admin' || profile.email === 'carloseduardoleal29@gmail.com') {
    return true;
  }
  if (typeof window !== 'undefined' && localStorage.getItem('anestesiapro_is_author_admin') === 'true') {
    return true;
  }

  if (profile.elitePlan?.status !== 'active') return false;

  // Check expiration if expiresAt is set to a specific date/timestamp
  if (profile.elitePlan?.expiresAt) {
    const expStr = profile.elitePlan.expiresAt.toLowerCase();
    if (!expStr.includes('vitalicio') && !expStr.includes('permanente') && !expStr.includes('ilimitado')) {
      const expTime = new Date(profile.elitePlan.expiresAt).getTime();
      if (!isNaN(expTime) && expTime < Date.now()) {
        return false; // Plan Élite expired
      }
    }
  }

  return true;
}

export function hasActiveElitePlan(targetUser?: RegisteredUser | null): boolean {
  return isUserEliteActive(targetUser);
}

export function activateUserEliteWithCode(code: string): { success: boolean; message: string } {
  if (!code) return { success: false, message: 'Ingresa un código de autorización o PIN de autor válido.' };
  const cleanCode = code.trim().toUpperCase();
  const masterAdminCodes = ['2534', 'CARLOS2534'];

  if (masterAdminCodes.includes(cleanCode)) {
    if (typeof window !== 'undefined') {
      localStorage.setItem('anestesiapro_is_author_admin', 'true');
      sessionStorage.setItem('anestesiapro_author_session', 'true');
    }
    const existingLocal = getStoredUserProfile();
    const profile: RegisteredUser = buildMasterCarlosProfile(existingLocal);
    saveStoredUserProfile(profile);
    // Pull cloud profile so PIN login on a new device loads the real saved Carnet instead of overwriting it
    pullLatestUserProfileFromCloud('usr_carlos_leal_admin').catch(() => {});
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('anestesiapro_user_profile_updated', { detail: profile }));
      window.dispatchEvent(new CustomEvent('anestesiapro_elite_unlocked', { detail: { isAuthor: true } }));
    }
    return { success: true, message: '¡Identidad verificada: Dr. Carlos Leal (Autor Master)! Todos los módulos élite desbloqueados.' };
  }

  return {
    success: false,
    message: 'Código no autorizado. Las licencias Élite se activan directamente por tu cuenta registrada desde la nube: pulsa "Verificar Licencia" si ya fue aprobada.'
  };
}

/**
 * Verifies and refreshes the registered doctor's Élite status directly from the cloud
 * (Express server + Cloud Firestore). Used when Dr. Carlos Leal activates a doctor remotely.
 */
export async function refreshUserEliteStatusFromCloud(forceCloud: boolean = true): Promise<{
  success: boolean;
  isElite: boolean;
  user?: RegisteredUser;
  message: string;
}> {
  const localProfile = getStoredUserProfile();
  const identifier =
    localProfile?.id ||
    localProfile?.email ||
    localProfile?.idNumber ||
    localProfile?.phone ||
    getPermanentCookie('anestesiapro_user_email') ||
    getPermanentCookie('anestesiapro_user_cedula') ||
    getPermanentCookie('anestesiapro_user_phone');

  if (!identifier || !localProfile || !localProfile.fullName) {
    return {
      success: false,
      isElite: false,
      message: 'Primero completa tu registro gratuito (Nombre, Cédula y Correo) para poder vincular y verificar tu licencia.'
    };
  }

  if (isCarlosAdminUser(localProfile)) {
    persistAuthorAdminFlags();
    return {
      success: true,
      isElite: true,
      user: localProfile,
      message: 'Licencia de Autor Fundador activa.'
    };
  }

  // 1. Query Express backend first (uses server cache + targeted lookup without double Firestore calls)
  let cloudUser: RegisteredUser | null = await lookupUserProfileInCloud(
    localProfile.email || localProfile.idNumber || identifier,
    forceCloud
  );

  // 2. Direct Firestore fallback by exact ID ONLY if Express did not find the profile
  if (!cloudUser && forceCloud && db && localProfile.id && Date.now() >= clientUserFirestoreQuotaUntil) {
    try {
      const snap = await Promise.race([
        getDoc(doc(db, 'registered_users', localProfile.id)),
        new Promise<null>((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000))
      ]);
      if (snap && snap.exists()) {
        cloudUser = { ...(snap.data() as RegisteredUser), id: snap.id };
      }
    } catch (err: any) {
      if (String(err?.message || err?.code || '').toLowerCase().includes('quota') || err?.code === 'resource-exhausted') {
        markUserFirestoreQuotaExceeded();
      }
    }
  }

  if (!cloudUser) {
    // Sync local profile strictly when explicitly requested or genuinely pending, never looping on quota limit
    if (forceCloud || hasPendingCloudSync()) {
      syncLocalProfileToCloudFirestore(localProfile).catch(() => {});
    }
    return {
      success: false,
      isElite: isUserEliteActive(localProfile),
      user: localProfile,
      message: 'No pudimos consultar tu registro en la nube en este momento. Verifica tu conexión e intenta de nuevo.'
    };
  }

  const mergedUser: RegisteredUser = {
    ...localProfile,
    ...cloudUser,
    elitePlan: cloudUser.elitePlan || localProfile.elitePlan
  };

  saveStoredUserProfile(mergedUser);
  const eliteNowActive = isUserEliteActive(mergedUser);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('anestesiapro_user_profile_updated', { detail: mergedUser }));
    if (eliteNowActive) {
      window.dispatchEvent(new CustomEvent('anestesiapro_elite_unlocked', { detail: { isAuthor: false } }));
    }
  }

  if (eliteNowActive) {
    return {
      success: true,
      isElite: true,
      user: mergedUser,
      message: '¡Licencia Élite PRO verificada y activada en tu dispositivo!'
    };
  }

  return {
    success: true,
    isElite: false,
    user: mergedUser,
    message: 'Tu perfil está en Plan Estándar Gratuito. Cuando el Dr. Carlos Leal habilite tu licencia institucional, pulsa Verificar nuevamente.'
  };
}

/**
 * Check if the registration prompt was dismissed previously
 */
export function isRegistrationPromptDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(USER_PROMPT_DISMISSED_KEY) === 'true';
}

export function setRegistrationPromptDismissed(): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(USER_PROMPT_DISMISSED_KEY, 'true');
}

/**
 * Detects device info for registration metadata
 */
function getDevicePlatformString(): { device: string; platform: 'android' | 'ios' | 'pc'; isInstalledPWA: boolean } {
  let platform: 'android' | 'ios' | 'pc' = 'pc';
  let device = 'Computadora / PC 💻';
  let isInstalledPWA = false;

  if (typeof window !== 'undefined') {
    const ua = navigator.userAgent || '';
    if (/Android/i.test(ua)) {
      platform = 'android';
      device = 'Smartphone Android 📱';
    } else if (/iPad|iPhone|iPod/.test(ua)) {
      platform = 'ios';
      device = 'iPhone / iPad (iOS) 📱';
    } else if (/Macintosh/i.test(ua)) {
      platform = 'pc';
      device = 'MacBook / Mac 💻';
    } else if (/Windows/i.test(ua)) {
      platform = 'pc';
      device = 'Computadora PC (Windows) 💻';
    }

    try {
      isInstalledPWA = window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as any).standalone === true ||
        document.referrer.includes('android-app://') ||
        localStorage.getItem('anestesiapro_pwa_standalone_recorded') === 'true';
    } catch {}
  }

  return { device, platform, isInstalledPWA };
}

/**
 * Registers or updates a user profile via API and syncs locally
 */
export async function registerUserProfile(formData: {
  fullName: string;
  email?: string;
  idNumber?: string;
  country: string;
  specialty: string;
  phone?: string;
  workplace?: string;
  medicalLicenseNumber?: string;
  collegeRegistration?: string;
  subspecialty?: string;
  digitalSignatureUrl?: string | null;
  digitalStampUrl?: string | null;
  autoSendConfig?: {
    autoSendWhatsApp?: boolean;
    autoSendEmail?: boolean;
    defaultRecipientPhone?: string;
    defaultRecipientEmail?: string;
  };
}): Promise<{ success: boolean; user?: RegisteredUser; isNewUser?: boolean; cloudSynced?: boolean; error?: string }> {
  const existing = getStoredUserProfile();
  const { device, platform, isInstalledPWA } = getDevicePlatformString();
  const installSource = detectInstallSource();
  const appLanguage = detectAppLanguage();

  const userId = existing?.id || `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const cleanName = formData.fullName.trim();
  const rawEmail = (formData.email || '').trim().toLowerCase();
  const slug = cleanName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const resolvedEmail = rawEmail || `${slug || 'colega'}@anestesiapro.app`;
  const nowIso = new Date().toISOString();

  const hasSigKey = Object.prototype.hasOwnProperty.call(formData, 'digitalSignatureUrl');
  const hasStampKey = Object.prototype.hasOwnProperty.call(formData, 'digitalStampUrl');
  const nextSignature = hasSigKey ? (formData.digitalSignatureUrl || undefined) : existing?.digitalSignatureUrl;
  const nextStamp = hasStampKey ? (formData.digitalStampUrl || undefined) : existing?.digitalStampUrl;

  const userPayload: RegisteredUser = {
    id: userId,
    fullName: cleanName,
    email: resolvedEmail,
    idNumber: (formData.idNumber || '').trim().toUpperCase(),
    country: (formData.country || '').trim(),
    specialty: (formData.specialty || '').trim(),
    phone: (formData.phone || '').trim(),
    workplace: (formData.workplace || '').trim(),
    medicalLicenseNumber: (formData.medicalLicenseNumber || '').trim(),
    collegeRegistration: (formData.collegeRegistration || '').trim(),
    subspecialty: (formData.subspecialty || '').trim(),
    digitalSignatureUrl: nextSignature,
    digitalStampUrl: nextStamp,
    hasDigitalSignature: Boolean(nextSignature),
    hasDigitalStamp: Boolean(nextStamp),
    autoSendConfig: formData.autoSendConfig || existing?.autoSendConfig || {
      autoSendWhatsApp: true,
      autoSendEmail: true
    },
    device,
    platform,
    isInstalledPWA,
    installSource: existing?.installSource === 'play_store' || installSource === 'play_store' ? 'play_store' : (existing?.installSource || installSource),
    appLanguage,
    appVersion: APP_VERSION,
    registeredAt: existing?.registeredAt || nowIso,
    lastActiveAt: nowIso,
    updatedAt: nowIso,
    elitePlan: pickBestElitePlan(existing?.elitePlan, {
      status: 'inactive',
      planType: 'standard',
      activatedAt: nowIso,
      expiresAt: 'Plan Estándar Gratuito'
    })
  };

  // Reconocimiento especial e inmediato para el Dr. Carlos Leal (Super Administrador y Autor)
  const isCarlosAdmin = userPayload.email === 'carloseduardoleal29@gmail.com' ||
    userPayload.email === 'carlos.leal@anestesiapro.com' ||
    userPayload.idNumber.replace(/[^0-9]/g, '') === '15489288';
  if (isCarlosAdmin) {
    userPayload.id = 'usr_carlos_leal_admin';
    userPayload.role = 'admin';
    userPayload.isAdmin = true;
    userPayload.fullName = cleanName || 'Dr. Carlos Eduardo Leal';
    userPayload.elitePlan = {
      status: 'active',
      planType: 'lifetime',
      activatedAt: '2026-01-01T00:00:00.000Z',
      expiresAt: 'Permanente (Autor y Superadmin)'
    };
    try {
      localStorage.setItem('anestesiapro_is_author_admin', 'true');
      localStorage.setItem('anestesiapro_author_admin', 'true');
      localStorage.setItem('anestesiapro_pin_authorized', 'true');
      localStorage.setItem('anestesiapro_admin_mode', 'true');
      sessionStorage.setItem('anestesiapro_author_session', 'true');
      (window as any).__ANESTESIAPRO_IS_ADMIN__ = true;
    } catch {}
  }

  // 1. GUARDA DE INMEDIATO EN LOCAL STORAGE + INDEXEDDB
  saveStoredUserProfile(userPayload);
  setPendingCloudSyncFlag(true);

  const isNewUser = !existing;

  // Always push explicit edits directly to Firestore (including Play Store / static hosts + signature/stamp media)
  const backgroundCloudSync = (async (): Promise<{ cloudSynced: boolean }> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { cloudSynced: false };
    }

    let serverSaved = false;
    let serverFirestoreSaved = false;
    let firestoreDirectSaved = false;
    let pushEndpoint: string | null = null;
    try {
      pushEndpoint = await Promise.race([
        getCurrentPushEndpoint(),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 600))
      ]);
    } catch {}

    // Always persist compact signature/stamp to dedicated Firestore doc (survives Play Store ↔ PC web)
    const mediaSavePromise = saveProfileMediaToCloud(
      userPayload.id,
      userPayload.digitalSignatureUrl,
      userPayload.digitalStampUrl,
      userPayload.updatedAt || nowIso
    );

    if (!isStaticHostingEnvironment()) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        const serverRes = await fetch(resolveAppUrl('/api/users/register'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...userPayload, ...(pushEndpoint ? { pushEndpoint } : {}) }),
          signal: controller.signal
        });
        clearTimeout(timer);
        if (serverRes.ok) {
          const serverData = await serverRes.json();
          if (serverData.success && serverData.user) {
            serverSaved = true;
            serverFirestoreSaved = Boolean(serverData.firestorePersisted);
            const mergedPlan = pickBestElitePlan(serverData.user.elitePlan, userPayload.elitePlan);
            userPayload.id = serverData.user.id;
            // Preserve the user's exact submitted text fields & local data URL media (never overwrite with stale/empty)
            userPayload.elitePlan = mergedPlan;
            saveStoredUserProfile(userPayload);
          }
        }
      } catch (srvErr) {
        console.warn('[AnestesiaPro User] Server registration notice:', srvErr);
      }
    }

    // Always write directly to canonical Firestore registered_users doc (Play Store & PC web share the exact same doc)
    if (db && Date.now() >= clientUserFirestoreQuotaUntil && !serverFirestoreSaved) {
      try {
        const finalDocId = userPayload.id;
        const sanitizedPayload = buildCloudSafeUserPayload(userPayload);
        const writeTasks: Promise<any>[] = [
          setDoc(doc(db, 'registered_users', finalDocId), {
            ...sanitizedPayload,
            updatedAt: userPayload.updatedAt || nowIso
          }, { merge: true })
        ];

        if (!serverSaved && isNewUser) {
          const evtId = `evt-client-${finalDocId}-${Date.now()}`;
          writeTasks.push(
            setDoc(doc(db, 'eventos_anestesiapro', evtId), {
              id: evtId,
              type: 'registration',
              title: `👤 ¡NUEVO COLEGA REGISTRADO: ${userPayload.fullName}!`,
              detail: `Dr(a). ${userPayload.fullName} • ${userPayload.specialty || 'Anestesiología'} • ${userPayload.country || 'Sin país'} • Fuente: ${userPayload.installSource} • Correo: ${userPayload.email} • Tel: ${userPayload.phone || 'No especificado'}`,
              device: userPayload.device || 'Dispositivo móvil',
              location: userPayload.country || '',
              timestamp: userPayload.registeredAt || new Date().toISOString(),
              timeMs: Date.now(),
              isRegistered: true,
              userId: finalDocId,
              userName: userPayload.fullName,
              userEmail: userPayload.email || '',
              userPhone: userPayload.phone || '',
              userSpecialty: userPayload.specialty || '',
              userCountry: userPayload.country || '',
              userRegisteredAt: userPayload.registeredAt || new Date().toISOString()
            })
          );
        }

        const fbResults = await Promise.race([
          Promise.allSettled(writeTasks),
          new Promise<PromiseSettledResult<any>[]>((resolve) => setTimeout(() => resolve([]), 2500))
        ]);
        firestoreDirectSaved = Array.isArray(fbResults) && fbResults.slice(0, 1).some((r) => r.status === 'fulfilled');
        const rejected = Array.isArray(fbResults) ? fbResults.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined : undefined;
        if (rejected && (String(rejected.reason?.message || rejected.reason?.code || '').toLowerCase().includes('quota') || rejected.reason?.code === 'resource-exhausted')) {
          markUserFirestoreQuotaExceeded();
        }
      } catch (fbErr: any) {
        if (String(fbErr?.message || fbErr?.code || '').toLowerCase().includes('quota') || fbErr?.code === 'resource-exhausted') {
          markUserFirestoreQuotaExceeded();
        }
        console.warn('[AnestesiaPro User] Aviso guardando directo en Firestore:', fbErr);
      }
    }

    await mediaSavePromise;
    import('./installTrackingService')
      .then(({ reportDeviceInstallBeacon }) =>
        reportDeviceInstallBeacon({
          registeredUserOverride: { id: userPayload.id, fullName: userPayload.fullName }
        })
      )
      .catch(() => {});
    const synced = serverSaved || serverFirestoreSaved || firestoreDirectSaved;
    setPendingCloudSyncFlag(!synced);
    if (synced) {
      writeSyncedProfileSignature(buildProfileSyncSignature(userPayload));
      invalidateRegisteredUsersCache();
      try { localStorage.setItem(LAST_ACTIVE_HEARTBEAT_KEY, String(Date.now())); } catch {}
    }
    return { cloudSynced: synced };
  })();

  // Never freeze the registration modal waiting on cloud (>1.2s): return immediately while sync completes in background
  const quickCheck = await Promise.race([
    backgroundCloudSync,
    new Promise<{ cloudSynced: boolean }>((resolve) => setTimeout(() => resolve({ cloudSynced: false }), 1200))
  ]);

  return { success: true, user: userPayload, isNewUser, cloudSynced: quickCheck.cloudSynced };
}

export function cleanDoctorName(val?: string): string {
  if (!val) return '';
  return val
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents
    .replace(/\b(dr|dra|doctor|doctora|medico|medica|lic|prof|msc|esp)\b/g, '') // strip titles
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

export function normalizePhoneDigits(val?: string): string {
  if (!val) return '';
  const digits = val.replace(/[^0-9]/g, '');
  if (digits.startsWith('58') && digits.length >= 11) return digits.substring(2);
  if (digits.startsWith('0') && digits.length >= 11) return digits.substring(1);
  return digits;
}

/**
 * Helper to normalize and deduplicate users by Cédula (digits), Email, Phone and Clean Name
 */
export function deduplicateClientUsers(rawUsers: RegisteredUser[]): RegisteredUser[] {
  if (!Array.isArray(rawUsers)) return [];

  const normalizeDigits = (val?: string) => (val || '').replace(/[^0-9]/g, '');
  const normalizeEmail = (val?: string) => (val || '').toLowerCase().trim();

  const KNOWN_FAKE_USER_IDS = new Set([
    'usr_1791159033425_q29qi', // seeded placeholder +584121234567
    'usr_1791214914718_9n7e4', // seeded placeholder +584145551234
    'usr_1791452342169_7pqwr', // seeded placeholder +584129876543
    'usr_1792080674460_na01d', // seeded placeholder +58 412 888 9900
    'usr_1792082975628_gcgkq', // seeded placeholder +58 412 777 6655
    'usr_dr_david_solorzano_2026', // fake duplicate +58 414 900 8877
    'usr_dra_katiusca_2026', // fake duplicate without phone
    'usr_elena_rodriguez_2026', // seeded placeholder +58 424 555 8899
    'usr_evt_aanestesiologo', // anonymous placeholder
    'usr_gabriel_perez_col_2026', // seeded placeholder +57 310 987 6543
    'usr_miguel_santos_2026', // seeded placeholder +57 300 444 1122
    'usr_roberto_mendoza_2026', // seeded placeholder +52 55 1234 5678
    'usr_sofia_benitez_2026', // seeded placeholder +58 412 333 7711
    'usr_valentina_morales_2026' // seeded placeholder +58 414 123 4567
  ]);

  const KNOWN_FAKE_EMAILS = new Set([
    'drfernandogutierrez@gmail.com',
    'dr.robertosilva.anestesia@gmail.com',
    'dr.valentina.morales@gmail.com',
    'valentina.morales.anest@gmail.com',
    'carlos.silva.anest@gmail.com',
    'dra.maria.gomez.anest@gmail.com',
    'dr.davidsolorzano.anest@gmail.com',
    'dra.katiusca.anestesia@gmail.com',
    'elena.rodriguez.anestesia@gmail.com',
    'dr.gabrielperez.anest@outlook.com',
    'miguel.santos.anest@medellin.co',
    'dr.roberto.mendoza.anest@gmail.com',
    'sofia.benitez.res@gmail.com',
    'medico_anonimo@anestesiapro.com'
  ]);

  const KNOWN_FAKE_PHONES = new Set([
    '584121234567',
    '584145551234',
    '584129876543',
    '584141234567',
    '584128889900',
    '584127776655',
    '584149008877',
    '584245558899',
    '573109876543',
    '573004441122',
    '525512345678',
    '584123337711'
  ]);

  const isCarlosLeal = (u: RegisteredUser) => {
    if (!u) return false;
    const email = normalizeEmail(u.email);
    const cedulaDigits = normalizeDigits(u.idNumber);
    const uId = (u.id || '').toLowerCase();
    return email === 'carloseduardoleal29@gmail.com' ||
      email === 'carloseduradoleal29@gmail.com' ||
      email === 'carlos.leal@anestesiapro.com' ||
      cedulaDigits === '15489288' ||
      cedulaDigits === '1489288' ||
      uId === 'usr_carlos_leal_admin';
  };

  const validUsers = rawUsers.filter(u => {
    if (!u || !u.fullName || String(u.fullName).trim().length < 3) return false;
    if (isCarlosLeal(u)) return true;
    const lowerId = String(u.id || '').toLowerCase().trim();
    const lowerName = String(u.fullName).toLowerCase().trim();
    const lowerEmail = normalizeEmail(u.email);
    const phoneDigits = normalizePhoneDigits(u.phone);

    if (KNOWN_FAKE_USER_IDS.has(lowerId) || KNOWN_FAKE_EMAILS.has(lowerEmail)) {
      return false;
    }
    if (phoneDigits && KNOWN_FAKE_PHONES.has(phoneDigits)) {
      return false;
    }
    if (
      lowerName === 'colega visitante' ||
      lowerName === 'colega anónimo' ||
      lowerName === 'colega anonimo' ||
      lowerName === 'visitante' ||
      lowerName === 'dr(a). anestesiólogo' ||
      lowerName === 'dr(a). anestesiologo' ||
      lowerEmail.startsWith('medico_anonimo@') ||
      lowerEmail.startsWith('visitante@') ||
      lowerName.includes('usuario de prueba') ||
      lowerName.includes('prueba cloud') ||
      lowerName.includes('test verification')
    ) {
      return false;
    }
    return Boolean(u.email || u.phone || u.idNumber || u.id);
  });
  const carlosRecords = validUsers.filter(isCarlosLeal);
  const otherUsers = validUsers.filter(u => !isCarlosLeal(u));

  // Unified master Dr. Carlos Leal record (Always exactly 1 master entry; real saved records always beat empty synthetic stubs)
  const carlosScore = (c: RegisteredUser): number => {
    const hasCore = Boolean(c.idNumber?.trim() || c.phone?.trim() || c.country?.trim() || c.specialty?.trim() || c.updatedAt);
    const hasRich = Boolean(c.updatedAt && (c.idNumber?.trim() || c.digitalSignatureUrl || c.digitalStampUrl));
    return (hasRich ? 4 : hasCore ? 2 : 0);
  };
  const sortedCarlos = [...carlosRecords].sort((a, b) => {
    const sa = carlosScore(a);
    const sb = carlosScore(b);
    if (sb !== sa) return sb - sa;
    return getProfileTimestampMs(b) - getProfileTimestampMs(a);
  });
  const latestCarlos = sortedCarlos[0];
  const latestCarlosIsExplicitEdit = Boolean(latestCarlos?.updatedAt);
  const pickCarlosField = (field: 'idNumber' | 'country' | 'specialty' | 'subspecialty' | 'workplace' | 'phone' | 'medicalLicenseNumber' | 'collegeRegistration'): string => {
    if (latestCarlosIsExplicitEdit && latestCarlos && Object.prototype.hasOwnProperty.call(latestCarlos, field)) {
      const v = String(latestCarlos[field] || '').trim();
      if (v) return v;
      // Only allow blank on optional fields; for idNumber/country/specialty/phone keep first non-empty saved record if any
      if (field === 'subspecialty' || field === 'workplace' || field === 'medicalLicenseNumber' || field === 'collegeRegistration') {
        return '';
      }
    }
    for (const rec of sortedCarlos) {
      const v = String(rec?.[field] || '').trim();
      if (v) return v;
    }
    return '';
  };
  const bestSig = sortedCarlos.find(c => c.digitalSignatureUrl)?.digitalSignatureUrl;
  const bestStamp = sortedCarlos.find(c => c.digitalStampUrl)?.digitalStampUrl;
  const carlosPlayStore = sortedCarlos.some(c => c.installSource === 'play_store');

  const unifiedCarlos: RegisteredUser = {
    ...(latestCarlos || {}),
    id: 'usr_carlos_leal_admin',
    fullName: latestCarlos?.fullName || 'Dr. Carlos Eduardo Leal',
    idNumber: pickCarlosField('idNumber'),
    email: latestCarlos?.email || 'carloseduardoleal29@gmail.com',
    country: pickCarlosField('country'),
    specialty: pickCarlosField('specialty'),
    subspecialty: pickCarlosField('subspecialty'),
    workplace: pickCarlosField('workplace'),
    phone: pickCarlosField('phone'),
    medicalLicenseNumber: pickCarlosField('medicalLicenseNumber'),
    collegeRegistration: pickCarlosField('collegeRegistration'),
    digitalSignatureUrl: bestSig || undefined,
    digitalStampUrl: bestStamp || undefined,
    installSource: carlosPlayStore ? 'play_store' : (latestCarlos?.installSource || 'web'),
    role: 'admin',
    isAdmin: true,
    device: latestCarlos?.device || 'Smartphone / Web (Autor y Fundador)',
    registeredAt: latestCarlos?.registeredAt || '2026-10-01T00:00:00.000Z',
    lastActiveAt: latestCarlos?.lastActiveAt || '',
    updatedAt: latestCarlos?.updatedAt,
    elitePlan: {
      status: 'active',
      planType: 'lifetime',
      activatedAt: '2026-10-01T00:00:00.000Z',
      expiresAt: 'Permanente (Autor y Fundador)'
    }
  };

  const deduplicatedOthers: RegisteredUser[] = [];

  for (const user of otherUsers) {
    const userCedulaDigits = normalizeDigits(user.idNumber);
    const userPhoneDigits = normalizePhoneDigits(user.phone);
    const userEmail = normalizeEmail(user.email);
    const userNameClean = cleanDoctorName(user.fullName);

    const existingIdx = deduplicatedOthers.findIndex(existing => {
      const exCedulaDigits = normalizeDigits(existing.idNumber);
      const exPhoneDigits = normalizePhoneDigits(existing.phone);
      const exEmail = normalizeEmail(existing.email);
      const exNameClean = cleanDoctorName(existing.fullName);

      const idMatch = Boolean(existing.id && user.id && existing.id === user.id);

      const isPlaceholderId = (raw?: string) => {
        const up = (raw || '').toUpperCase();
        return !up || up.includes('REGISTRADO') || up.startsWith('DOC-');
      };

      const cedulaMatch = Boolean(
        !isPlaceholderId(user.idNumber) &&
        !isPlaceholderId(existing.idNumber) &&
        userCedulaDigits.length >= 6 &&
        exCedulaDigits.length >= 6 &&
        userCedulaDigits === exCedulaDigits
      );

      const emailMatch = Boolean(
        userEmail.length >= 5 &&
        exEmail.length >= 5 &&
        !userEmail.endsWith('@anestesiapro.app') &&
        userEmail === exEmail
      );

      const phoneMatch = Boolean(
        userPhoneDigits.length >= 8 &&
        exPhoneDigits.length >= 8 &&
        userPhoneDigits === exPhoneDigits
      );

      // Only merge by exact normalized name when emails do not conflict
      const hasConflictingEmail = Boolean(
        userEmail.length >= 5 &&
        exEmail.length >= 5 &&
        !userEmail.endsWith('@anestesiapro.app') &&
        !exEmail.endsWith('@anestesiapro.app') &&
        userEmail !== exEmail
      );
      const nameMatch = Boolean(
        !hasConflictingEmail &&
        userNameClean.length >= 6 &&
        exNameClean.length >= 6 &&
        userNameClean === exNameClean
      );

      return idMatch || cedulaMatch || emailMatch || phoneMatch || nameMatch;
    });

    if (existingIdx !== -1) {
      const existing = deduplicatedOthers[existingIdx];
      const userIsNewer = getProfileTimestampMs(user) >= getProfileTimestampMs(existing);
      const newer = userIsNewer ? user : existing;
      const older = userIsNewer ? existing : user;
      const mergedEmail = (newer.email && !newer.email.endsWith('@anestesiapro.app'))
        ? newer.email
        : ((older.email && !older.email.endsWith('@anestesiapro.app')) ? older.email : (newer.email || older.email || ''));
      deduplicatedOthers[existingIdx] = {
        ...older,
        ...newer,
        id: existing.id || user.id,
        fullName: newer.fullName || older.fullName,
        email: mergedEmail,
        idNumber: newer.idNumber !== undefined ? newer.idNumber : (older.idNumber || ''),
        phone: newer.phone !== undefined ? newer.phone : (older.phone || ''),
        workplace: newer.workplace !== undefined ? newer.workplace : (older.workplace || ''),
        specialty: newer.specialty !== undefined ? newer.specialty : (older.specialty || ''),
        country: newer.country !== undefined ? newer.country : (older.country || ''),
        medicalLicenseNumber: newer.medicalLicenseNumber !== undefined ? newer.medicalLicenseNumber : (older.medicalLicenseNumber || ''),
        collegeRegistration: newer.collegeRegistration !== undefined ? newer.collegeRegistration : (older.collegeRegistration || ''),
        subspecialty: newer.subspecialty !== undefined ? newer.subspecialty : (older.subspecialty || ''),
        digitalSignatureUrl: newer.digitalSignatureUrl || older.digitalSignatureUrl,
        digitalStampUrl: newer.digitalStampUrl || older.digitalStampUrl,
        installSource: existing.installSource === 'play_store' || user.installSource === 'play_store' ? 'play_store' : (newer.installSource || older.installSource || 'web'),
        autoSendConfig: newer.autoSendConfig || older.autoSendConfig,
        role: 'user',
        isAdmin: false,
        elitePlan: pickBestElitePlan(existing.elitePlan, user.elitePlan),
        registeredAt: existing.registeredAt && user.registeredAt
          ? (new Date(existing.registeredAt).getTime() < new Date(user.registeredAt).getTime() ? existing.registeredAt : user.registeredAt)
          : (existing.registeredAt || user.registeredAt || ''),
        lastActiveAt: existing.lastActiveAt && user.lastActiveAt
          ? (new Date(existing.lastActiveAt).getTime() > new Date(user.lastActiveAt).getTime() ? existing.lastActiveAt : user.lastActiveAt)
          : (newer.lastActiveAt || older.lastActiveAt || '')
      };
    } else {
      deduplicatedOthers.push({
        ...user,
        role: 'user',
        isAdmin: false,
        email: userEmail,
        elitePlan: pickBestElitePlan(user.elitePlan),
        registeredAt: user.registeredAt || '',
        lastActiveAt: user.lastActiveAt || user.registeredAt || ''
      });
    }
  }

  return [unifiedCarlos, ...deduplicatedOthers];
}

/**
 * Reconstructs a doctor profile from auxiliary Firestore docs (events, notifications, push_subscriptions)
 */
function extractClientDoctorFromSource(data: any, docId: string = ''): RegisteredUser | null {
  if (!data || typeof data !== 'object') return null;
  if (data.type === 'profile_media' || String(docId).startsWith('profile_media_')) return null;

  const isInvalidName = (name?: string) => {
    if (!name) return true;
    const n = String(name).trim().toLowerCase();
    return (
      n.length < 4 ||
      n === 'colega visitante' ||
      n === 'colega anónimo' ||
      n === 'colega anonimo' ||
      n === 'visitante' ||
      n === 'médico' ||
      n === 'medico' ||
      n === 'dr(a). anestesiólogo' ||
      n === 'dr(a). anestesiologo' ||
      n.includes('usuario de prueba') ||
      n.includes('prueba cloud') ||
      n.includes('test verification')
    );
  };

  const parseText = (text: string) => {
    const emailMatch = text.match(/Correo:\s*([^\s•|,;]+@[^\s•|,;]+)/i) || text.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    const ciMatch = text.match(/C\.?I\.?:\s*([A-Z0-9.-]{4,20})/i);
    const phoneMatch = text.match(/Tel(?:[ée]fono)?:\s*([^•|\n]+)/i);
    const deviceMatch = text.match(/Dispositivo:\s*([^•|\n]+)/i);
    const specMatch = text.match(/•\s*(M[ée]dico[^•\n]+|Anestesi[^•\n]+|Residente[^•\n]+|Licenciad[^•\n]+|Estudiante[^•\n]+)/i);
    const countryMatch = text.match(/((?:🇻🇪|🇨🇴|🇲🇽|🇪🇸|🇦🇷|🇨🇱|🇵🇪|🇪🇨|🇩🇴|🇵🇦|🇺🇸|🇨🇷|🇬🇹|🇧🇴|🇺🇾|🇵🇾|🇭🇳|🇸🇻|🇳🇮|🇧🇷|🌍)\s*[A-Za-zÁÉÍÓÚáéíóúñÑ\s]{3,25})/);
    const rawPhone = phoneMatch ? phoneMatch[1].trim() : '';
    return {
      email: emailMatch ? emailMatch[1].trim().toLowerCase() : '',
      idNumber: ciMatch ? ciMatch[1].trim().toUpperCase() : '',
      phone: rawPhone && !rawPhone.toLowerCase().includes('no especificado') ? rawPhone : '',
      device: deviceMatch ? deviceMatch[1].trim() : '',
      specialty: specMatch ? specMatch[1].trim() : '',
      country: countryMatch ? countryMatch[1].trim() : ''
    };
  };

  if (data.fullName && !isInvalidName(data.fullName)) {
    return {
      ...data,
      id: data.id || docId || `usr_cloud_${cleanDoctorName(data.fullName)}`,
      fullName: String(data.fullName).trim(),
      idNumber: data.idNumber || data.medicalId || '',
      email: (data.email || '').toLowerCase().trim(),
      phone: data.phone || '',
      country: data.country || '',
      specialty: data.specialty || '',
      registeredAt: data.registeredAt || data.createdAt || data.updatedAt || new Date().toISOString(),
      lastActiveAt: data.lastActiveAt || data.updatedAt || new Date().toISOString()
    } as RegisteredUser;
  }

  if (data.userName && !isInvalidName(data.userName)) {
    const combinedText = `${data.title || ''} ${data.detail || ''} ${data.message || ''}`;
    const parsed = parseText(combinedText);
    const isTrace = Boolean(
      data.type === 'registration' ||
      data.isRegistered === true ||
      data.userRegisteredAt ||
      (data.userEmail && !String(data.userEmail).startsWith('visitante@')) ||
      data.userPhone ||
      combinedText.toLowerCase().includes('nuevo colega registrado')
    );
    if (isTrace) {
      const regAt = data.userRegisteredAt || data.timestamp || data.createdAt || data.updatedAt || new Date().toISOString();
      const safeEmail = (data.userEmail && !String(data.userEmail).startsWith('visitante@'))
        ? String(data.userEmail).toLowerCase().trim()
        : (parsed.email || '');
      return {
        id: data.userId || `usr_evt_${cleanDoctorName(data.userName) || Date.now()}`,
        fullName: String(data.userName).trim(),
        idNumber: data.idNumber || parsed.idNumber || '',
        email: safeEmail,
        phone: data.userPhone || parsed.phone || '',
        country: data.userCountry || data.location || parsed.country || '🇻🇪 Venezuela',
        specialty: data.userSpecialty || parsed.specialty || 'Médico Especialista en Anestesiología',
        workplace: data.workplace || '',
        device: data.device || parsed.device || 'Smartphone / Web',
        registeredAt: regAt,
        lastActiveAt: data.timestamp || data.updatedAt || regAt
      } as RegisteredUser;
    }
  }

  const titleStr = String(data.title || '');
  const msgStr = String(data.detail || data.message || '');
  const titleMatch =
    titleStr.match(/NUEVO COLEGA REGISTRADO:\s*(.+?)(?:!|$)/i) ||
    titleStr.match(/Nuevo Registro(?:\s+M[ée]dico)?:\s*(.+?)(?:!|$)/i);

  if (titleMatch && titleMatch[1]) {
    const candidateName = titleMatch[1].replace(/[¡!🎉👤🚨]/g, '').trim();
    if (!isInvalidName(candidateName)) {
      const parsed = parseText(`${titleStr} ${msgStr}`);
      const regAt = data.userRegisteredAt || data.timestamp || (data.date ? `${data.date}T12:00:00.000Z` : new Date().toISOString());
      return {
        id: docId.startsWith('notif-user-') ? docId.replace('notif-user-', '') : `usr_notif_${cleanDoctorName(candidateName) || Date.now()}`,
        fullName: candidateName,
        idNumber: parsed.idNumber || '',
        email: parsed.email || '',
        phone: parsed.phone || '',
        country: data.location || parsed.country || '🇻🇪 Venezuela',
        specialty: parsed.specialty || 'Médico Especialista en Anestesiología',
        workplace: '',
        device: data.device || parsed.device || 'Smartphone / Web',
        registeredAt: regAt,
        lastActiveAt: regAt
      } as RegisteredUser;
    }
  }

  if (data.userEmail && !String(data.userEmail).startsWith('visitante@') && !String(data.userEmail).includes('@anestesiapro.app')) {
    const emailStr = String(data.userEmail).toLowerCase().trim();
    const rawName = data.userName && !isInvalidName(data.userName)
      ? String(data.userName).trim()
      : emailStr.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    if (!isInvalidName(rawName)) {
      return {
        id: `usr_push_${cleanDoctorName(rawName) || Date.now()}`,
        fullName: rawName,
        idNumber: '',
        email: emailStr,
        phone: '',
        country: '🇻🇪 Venezuela',
        specialty: 'Médico Especialista en Anestesiología',
        workplace: '',
        device: data.device || 'Smartphone / Web (Push)',
        registeredAt: data.createdAt || data.updatedAt || new Date().toISOString(),
        lastActiveAt: data.updatedAt || data.createdAt || new Date().toISOString()
      } as RegisteredUser;
    }
  }

  return null;
}

/**
 * Fetches all registered users for Dr. Carlos Leal's Admin Panel
 * Combines direct Cloud Firestore data + local server backup for 100% accuracy
 */
function buildStatsSummary(
  allUsers: RegisteredUser[],
  overrides?: Partial<RegistrationStatsSummary>
): RegistrationStatsSummary {
  const realDoctorsList = allUsers.filter(
    u => !(u.id === 'usr_carlos_leal_admin' || (u.email || '').toLowerCase().includes('carloseduardoleal'))
  );
  const adminCount = allUsers.length - realDoctorsList.length || 1;

  const countriesCount: Record<string, number> = {};
  const specialtiesCount: Record<string, number> = {};
  const now = Date.now();
  const oneDayAgo = now - 24 * 60 * 60 * 1000;
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

  let activeToday = 0;
  let newLast7Days = 0;
  let playStoreUsers = 0;
  let lastRegistration: string | undefined;

  allUsers.forEach(u => {
    if (u.country) {
      countriesCount[u.country] = (countriesCount[u.country] || 0) + 1;
    }
    if (u.specialty) {
      specialtiesCount[u.specialty] = (specialtiesCount[u.specialty] || 0) + 1;
    }
    const regMs = u.registeredAt ? new Date(u.registeredAt).getTime() : 0;
    const activeMs = u.lastActiveAt ? new Date(u.lastActiveAt).getTime() : regMs;

    if (activeMs >= oneDayAgo) activeToday += 1;
    if (regMs >= sevenDaysAgo && !isCarlosAdminUser(u)) newLast7Days += 1;
    if (
      u.installSource === 'play_store' ||
      (u.platform === 'android' && u.isInstalledPWA) ||
      (u.device || '').toLowerCase().includes('play store')
    ) {
      playStoreUsers += 1;
    }
    if (!isCarlosAdminUser(u) && u.registeredAt && (!lastRegistration || regMs > new Date(lastRegistration).getTime())) {
      lastRegistration = u.registeredAt;
    }
  });

  const activeEliteCount = allUsers.filter(u => u.elitePlan?.status === 'active').length;
  const pendingEliteCount = allUsers.filter(u => u.elitePlan?.status === 'pending').length;

  return {
    totalUsers: Math.max(allUsers.length, overrides?.totalUsers || 0),
    realDoctors: realDoctorsList.length,
    standardDoctors: realDoctorsList.length,
    adminCount,
    eliteUsers: activeEliteCount,
    activeElite: activeEliteCount,
    pendingElite: pendingEliteCount,
    inactiveElite: Math.max(0, allUsers.length - activeEliteCount - pendingEliteCount),
    activeToday,
    newLast7Days,
    playStoreUsers,
    countriesCount,
    specialtiesCount,
    lastRegistration,
    cloudStatus: overrides?.cloudStatus || 'local_cache',
    hasMore: overrides?.hasMore || false,
    error: overrides?.error
  };
}

/**
 * Fetches registered users for Dr. Carlos Leal's Admin Panel
 * Uses server API + canonical Firestore collection with 3-min cache, quota protection, and real total counts.
 */
export function getCachedRealRegisteredUsers(): RegisteredUser[] {
  const cached = clientUsersCache?.users || readPersistentAdminCrmCache();
  return deduplicateClientUsers([buildMasterCarlosProfile(), ...(Array.isArray(cached) ? cached : [])]);
}

export async function getRegisteredUsersList(
  pin: string = '2534',
  forceCloud: boolean = false,
  pageLimit: number = 300
): Promise<{
  success: boolean;
  users: RegisteredUser[];
  stats: RegistrationStatsSummary;
  lastDocSnapshot?: any;
  hasMore?: boolean;
  error?: string;
}> {
  if (forceCloud && Date.now() < clientUserFirestoreQuotaUntil) {
    try {
      const lastHit = Number(localStorage.getItem(USER_QUOTA_HIT_AT_KEY) || '0');
      // Only allow manual retry if at least 3 minutes have passed since last quota hit
      if (!lastHit || Date.now() - lastHit > 3 * 60 * 1000) {
        clientUserFirestoreQuotaUntil = 0;
        localStorage.removeItem(USER_QUOTA_UNTIL_KEY);
      }
    } catch {}
  }
  if (!forceCloud && clientUsersCache && (Date.now() - clientUsersCache.timestamp) < CLIENT_CACHE_TTL_MS) {
    return {
      success: true,
      users: clientUsersCache.users,
      stats: clientUsersCache.stats,
      lastDocSnapshot: clientUsersCache.lastDocSnapshot,
      hasMore: clientUsersCache.hasMore
    };
  }

  const timeoutMs = forceCloud ? 8500 : 4500;
  const withTimeout = <T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
    Promise.race([
      promise,
      new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))
    ]);

  let serverUsers: RegisteredUser[] = [];
  let serverCloudStatus: RegistrationStatsSummary['cloudStatus'] | undefined;
  let serverTotalCount = 0;

  if (!isStaticHostingEnvironment()) {
    try {
      const url = resolveAppUrl(`/api/users?pin=${encodeURIComponent(pin)}&forceCloud=${forceCloud}&limit=${pageLimit}&_t=${Date.now()}`);
      const res = await withTimeout(
        fetch(url, {
          headers: {
            'x-author-pin': pin,
            'Cache-Control': 'no-cache'
          }
        }),
        timeoutMs,
        null as any
      );
      if (res && res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.users)) {
          serverUsers = data.users;
          serverCloudStatus = data.cloudStatus || data.stats?.cloudStatus;
          serverTotalCount = Number(data.stats?.totalUsers || data.totalUsers || 0);
        }
      }
    } catch (err) {
      console.warn('[AnestesiaPro Admin] Server API fetch note:', err);
    }
  }

  let firestoreUsers: RegisteredUser[] = [];
  let lastDocSnapshot: any = null;
  let firestoreTotalCount = 0;
  let clientCloudSuccess = false;
  let quotaHit = serverCloudStatus === 'quota_limited' || Date.now() < clientUserFirestoreQuotaUntil;

  // Query canonical collection directly on static hosts, when forced, or when server didn't provide live cloud results
  if ((isStaticHostingEnvironment() || forceCloud || serverUsers.length <= 1 || serverCloudStatus !== 'cloud') && db && Date.now() >= clientUserFirestoreQuotaUntil) {
    try {
      const colRef = collection(db, 'registered_users');
      let snap: any = null;
      try {
        snap = await withTimeout(
          getDocs(query(colRef, orderBy('registeredAt', 'desc'), limit(pageLimit))),
          timeoutMs,
          null
        );
      } catch {
        snap = await withTimeout(
          getDocs(query(colRef, limit(pageLimit))),
          timeoutMs,
          null
        );
      }

      if (snap && snap.docs) {
        clientCloudSuccess = true;
        snap.docs.forEach((d: any) => {
          const extracted = extractClientDoctorFromSource(d.data(), d.id);
          if (extracted) firestoreUsers.push(extracted);
        });
        if (snap.docs.length > 0) {
          lastDocSnapshot = snap.docs[snap.docs.length - 1];
        }
      }

      if (snap && snap.docs && snap.docs.length < pageLimit) {
        firestoreTotalCount = snap.docs.length;
      } else {
        try {
          const countSnap = await withTimeout(getCountFromServer(colRef), 3500, null as any);
          if (countSnap && typeof countSnap.data === 'function') {
            firestoreTotalCount = Number(countSnap.data()?.count || 0);
          }
        } catch {}
      }
    } catch (fbErr: any) {
      if (String(fbErr?.message || fbErr?.code || '').toLowerCase().includes('quota') || fbErr?.code === 'resource-exhausted') {
        markUserFirestoreQuotaExceeded();
        quotaHit = true;
      }
      console.warn('[AnestesiaPro Admin] Firestore registered_users fetch note:', fbErr);
    }
  }

  // Founder baseline + persistent CRM local cache so quota limits or server restarts never wipe previously synced doctors
  const ADMIN_BASELINE: RegisteredUser[] = [buildMasterCarlosProfile()];
  const persistentCrmCache = readPersistentAdminCrmCache();
  const accumulatedList: RegisteredUser[] = [
    ...ADMIN_BASELINE,
    ...persistentCrmCache,
    ...serverUsers,
    ...firestoreUsers
  ];

  const allUsers = deduplicateClientUsers(accumulatedList);
  allUsers.sort((a, b) => new Date(b.registeredAt || 0).getTime() - new Date(a.registeredAt || 0).getTime());

  let cloudStatus: RegistrationStatsSummary['cloudStatus'] = 'local_cache';
  if (quotaHit) {
    cloudStatus = 'quota_limited';
  } else if (clientCloudSuccess || serverCloudStatus === 'cloud') {
    cloudStatus = 'cloud';
  } else if (serverUsers.length > 0) {
    cloudStatus = 'server_cache';
  }

  // Persist CRM snapshot whenever we obtained live cloud/server doctors
  if (cloudStatus === 'cloud' || allUsers.length > 1) {
    writePersistentAdminCrmCache(allUsers);
  }

  const effectiveTotal = Math.max(allUsers.length, firestoreTotalCount, serverTotalCount);
  const hasMore = Boolean(lastDocSnapshot && firestoreUsers.length >= pageLimit);

  const stats = buildStatsSummary(allUsers, {
    totalUsers: effectiveTotal,
    cloudStatus,
    hasMore
  });

  clientUsersCache = {
    timestamp: Date.now(),
    users: allUsers,
    stats,
    lastDocSnapshot,
    hasMore
  };

  return {
    success: true,
    users: allUsers,
    stats,
    lastDocSnapshot,
    hasMore
  };
}

/**
 * Loads the next cursor page of doctors from canonical `registered_users`.
 */
export async function loadMoreRegisteredUsersPage(
  currentUsers: RegisteredUser[],
  lastDocSnapshot: any,
  pageLimit: number = 100
): Promise<{
  users: RegisteredUser[];
  stats: RegistrationStatsSummary;
  lastDocSnapshot: any;
  hasMore: boolean;
}> {
  if (!db || !lastDocSnapshot || Date.now() < clientUserFirestoreQuotaUntil) {
    return {
      users: currentUsers,
      stats: buildStatsSummary(currentUsers, { hasMore: false }),
      lastDocSnapshot: null,
      hasMore: false
    };
  }

  try {
    const colRef = collection(db, 'registered_users');
    const q = query(colRef, orderBy('registeredAt', 'desc'), startAfter(lastDocSnapshot), limit(pageLimit));
    const snap = await Promise.race([
      getDocs(q),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500))
    ]);
    if (!snap) {
      return {
        users: currentUsers,
        stats: buildStatsSummary(currentUsers, { cloudStatus: 'offline', hasMore: false }),
        lastDocSnapshot: null,
        hasMore: false
      };
    }
    const nextBatch: RegisteredUser[] = [];
    snap.docs.forEach((d) => {
      const extracted = extractClientDoctorFromSource(d.data(), d.id);
      if (extracted) nextBatch.push(extracted);
    });

    const merged = deduplicateClientUsers([...currentUsers, ...nextBatch]);
    merged.sort((a, b) => new Date(b.registeredAt || 0).getTime() - new Date(a.registeredAt || 0).getTime());
    const nextCursor = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
    const hasMore = snap.docs.length >= pageLimit && Boolean(nextCursor);
    const stats = buildStatsSummary(merged, { cloudStatus: 'cloud', hasMore });

    return {
      users: merged,
      stats,
      lastDocSnapshot: nextCursor,
      hasMore
    };
  } catch (err: any) {
    if (String(err?.message || err?.code || '').toLowerCase().includes('quota') || err?.code === 'resource-exhausted') {
      markUserFirestoreQuotaExceeded();
    }
    return {
      users: currentUsers,
      stats: buildStatsSummary(currentUsers, { cloudStatus: 'quota_limited', hasMore: false }),
      lastDocSnapshot: null,
      hasMore: false
    };
  }
}

/**
 * Dual Server + Client Cloud Firestore Deep Rescue:
 * Scans ALL 7 Firestore collections directly from the browser AND triggers backend deep-cloud-rescue,
 * merging and healing missing doctor profiles into registered_users, medicos_registrados, and usuarios_anestesiapro.
 */
export async function runClientDeepCloudRescue(
  pin: string = '2534',
  existingUsersCount: number = 0
): Promise<{
  success: boolean;
  users: RegisteredUser[];
  newlyRecoveredCount: number;
  scannedCollections: string[];
  message: string;
}> {
  const allCandidates: RegisteredUser[] = [];
  const scannedCollections: string[] = [];

  const serverRescuePromise = (async () => {
    try {
      const res = await fetch(resolveAppUrl('/api/users/deep-cloud-rescue'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-author-pin': pin
        }
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('[DeepRescue] Server endpoint note:', e);
    }
    return null;
  })();

  const clientCollections = [
    'registered_users',
    'medicos_registrados',
    'usuarios_anestesiapro',
    'eventos_anestesiapro',
    'notifications',
    'notificaciones_anestesiapro',
    'push_subscriptions'
  ];

  const clientScansPromise = Promise.allSettled(
    clientCollections.map(async (colName) => {
      if (Date.now() < clientUserFirestoreQuotaUntil) {
        return { colName, extracted: [] as RegisteredUser[] };
      }
      const snap = await Promise.race([
        getDocs(query(collection(db, colName), limit(150))),
        new Promise<null>((_, reject) => setTimeout(() => reject(new Error('timeout')), 7500))
      ]);
      const extracted: RegisteredUser[] = [];
      if (snap && !snap.empty) {
        snap.forEach((d) => {
          const rec = extractClientDoctorFromSource(d.data(), d.id);
          if (rec) extracted.push(rec);
        });
      }
      return { colName, extracted };
    })
  );

  const [serverData, clientScanResults] = await Promise.all([serverRescuePromise, clientScansPromise]);

  if (serverData?.users && Array.isArray(serverData.users)) {
    allCandidates.push(...serverData.users);
  }
  if (Array.isArray(serverData?.scannedCollections)) {
    serverData.scannedCollections.forEach((c: string) => {
      if (!scannedCollections.includes(c)) scannedCollections.push(c);
    });
  }

  clientScanResults.forEach((res) => {
    if (res.status === 'fulfilled' && res.value) {
      if (!scannedCollections.includes(res.value.colName)) {
        scannedCollections.push(res.value.colName);
      }
      allCandidates.push(...res.value.extracted);
    }
  });

  // Ensure baseline doctors + any static JSON are included if needed
  if (allCandidates.length === 0) {
    const fallbackRes = await getRegisteredUsersList(pin, true);
    allCandidates.push(...fallbackRes.users);
  }

  const consolidated = deduplicateClientUsers(allCandidates);
  consolidated.sort((a, b) => new Date(b.registeredAt || 0).getTime() - new Date(a.registeredAt || 0).getTime());

  // Persist any recovered client-only records back to backend & Firestore so they remain healed
  const serverIds = new Set((serverData?.users || []).map((u: any) => u?.id || cleanDoctorName(u?.fullName)));
  const missingFromServer = consolidated.filter((u) => !serverIds.has(u.id) && !serverIds.has(cleanDoctorName(u.fullName)));
  if (missingFromServer.length > 0) {
    Promise.allSettled(
      missingFromServer.map((u) =>
        fetch(resolveAppUrl('/api/users/register'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(u)
        }).catch(() => {})
      )
    ).catch(() => {});
  }

  const baselineCount = existingUsersCount > 0 ? existingUsersCount : (serverData?.users?.length || consolidated.length);
  const newlyRecoveredCount = Math.max(
    Number(serverData?.newlyRecoveredCount || 0),
    consolidated.length - baselineCount
  );

  return {
    success: true,
    users: consolidated,
    newlyRecoveredCount: Math.max(0, newlyRecoveredCount),
    scannedCollections,
    message: newlyRecoveredCount > 0
      ? `¡Escaneo profundo exitoso! Se recuperaron ${newlyRecoveredCount} médico(s) adicional(es) en ${scannedCollections.length} colecciones de la nube (${consolidated.length} en total).`
      : `Escaneo profundo completado en ${scannedCollections.length} colecciones de Firestore (${consolidated.length} médicos verificados).`
  };
}

/**
 * Updates a user's Elite Plan status (Admin Only)
 */
export async function updateAdminUserElitePlan(
  userId: string,
  elitePlan: Partial<ElitePlanConfig>,
  pin: string = '2534',
  userSnapshot?: RegisteredUser
): Promise<{ success: boolean; user?: RegisteredUser; error?: string }> {
  invalidateRegisteredUsersCache();
  const resolvedPlan: ElitePlanConfig = {
    status: elitePlan.status || 'inactive',
    planType: elitePlan.planType || 'standard',
    activatedAt: elitePlan.activatedAt || (elitePlan.status === 'active' ? new Date().toISOString() : undefined),
    expiresAt: elitePlan.expiresAt || 'Plan Estándar Gratuito',
    activatedBy: elitePlan.activatedBy || 'Dr. Carlos Eduardo Leal',
    notes: elitePlan.notes
  };

  // 1. Update local persistent CRM cache & stored profile IMMEDIATELY
  let optimisticUser: RegisteredUser | undefined = userSnapshot
    ? { ...userSnapshot, elitePlan: { ...(userSnapshot.elitePlan || {}), ...resolvedPlan } }
    : undefined;
  try {
    const cached = readPersistentAdminCrmCache();
    if (cached.length > 0) {
      const updatedCache = cached.map((u) => {
        if (u.id === userId) {
          optimisticUser = { ...u, elitePlan: { ...(u.elitePlan || {}), ...resolvedPlan } };
          return optimisticUser;
        }
        return u;
      });
      writePersistentAdminCrmCache(updatedCache);
    }
    const currentLocal = getStoredUserProfile();
    if (currentLocal && currentLocal.id === userId) {
      const updatedLocal: RegisteredUser = { ...currentLocal, elitePlan: { ...(currentLocal.elitePlan || {}), ...resolvedPlan } };
      saveStoredUserProfile(updatedLocal);
      optimisticUser = optimisticUser || updatedLocal;
    }
  } catch {}

  // 2. Dispatch Firestore & Express sync strictly in background with short timeouts
  (async () => {
    if (db && Date.now() >= clientUserFirestoreQuotaUntil) {
      try {
        const payload = JSON.parse(JSON.stringify({
          elitePlan: resolvedPlan,
          lastActiveAt: new Date().toISOString()
        }));
        await Promise.race([
          setDoc(doc(db, 'registered_users', userId), payload, { merge: true }),
          new Promise((resolve) => setTimeout(resolve, 2500))
        ]);
      } catch (e: any) {
        if (String(e?.message || e?.code || '').toLowerCase().includes('quota') || e?.code === 'resource-exhausted') {
          markUserFirestoreQuotaExceeded();
        }
      }
    }

    if (!isStaticHostingEnvironment()) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(resolveAppUrl(`/api/users/${encodeURIComponent(userId)}/elite-plan`), {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'x-author-pin': pin
          },
          body: JSON.stringify({
            elitePlan: resolvedPlan,
            pin,
            user: userSnapshot
          }),
          signal: controller.signal
        });
        clearTimeout(t);
        if (res.ok) {
          const data = await res.json();
          const currentLocal = getStoredUserProfile();
          if (currentLocal && currentLocal.id === userId && data?.user) {
            saveStoredUserProfile(data.user);
          }
        }
      } catch {}
    }
  })().catch(() => {});

  return { success: true, user: optimisticUser };
}

/**
 * Deletes a registered user record (Admin Only) — local-first immediate return
 */
export async function deleteAdminUser(userId: string, pin: string = '2534'): Promise<boolean> {
  invalidateRegisteredUsersCache();
  try {
    const cached = readPersistentAdminCrmCache();
    if (cached.length > 0) {
      writePersistentAdminCrmCache(cached.filter((u) => u.id !== userId));
    }
  } catch {}

  (async () => {
    if (db && Date.now() >= clientUserFirestoreQuotaUntil) {
      try {
        await Promise.race([
          deleteDoc(doc(db, 'registered_users', userId)),
          new Promise((resolve) => setTimeout(resolve, 2000))
        ]);
      } catch (e: any) {
        if (String(e?.message || e?.code || '').toLowerCase().includes('quota') || e?.code === 'resource-exhausted') {
          markUserFirestoreQuotaExceeded();
        }
      }
    }

    if (!isStaticHostingEnvironment()) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 3000);
        await fetch(resolveAppUrl(`/api/users/${encodeURIComponent(userId)}?pin=${encodeURIComponent(pin)}`), {
          method: 'DELETE',
          headers: { 'x-author-pin': pin },
          signal: controller.signal
        });
        clearTimeout(t);
      } catch {}
    }
  })().catch(() => {});

  return true;
}

/**
 * Sync registration settings policy (Cloud Firestore + Backend)
 */
export async function getGlobalRegistrationSettings(): Promise<{ requireRegistration: boolean }> {
  // 1. Try API first (fast and authoritative from Express server)
  if (!isStaticHostingEnvironment()) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2000);
      const res = await fetch('/api/admin/settings', { signal: controller.signal });
      clearTimeout(timeoutId);
      const data = await res.json();
      if (data.success && data.settings && typeof data.settings.requireRegistration === 'boolean') {
        const val = !!data.settings.requireRegistration;
        if (typeof window !== 'undefined') {
          localStorage.setItem('anestesiapro_require_registration', String(val));
        }
        return { requireRegistration: val };
      }
    } catch (e) {}
  }

  // 2. Cached local setting check (6h TTL) so static hosts don't burn a Firestore read on every launch
  if (typeof window !== 'undefined') {
    try {
      const checkedAt = Number(localStorage.getItem(REG_SETTINGS_CHECKED_AT_KEY) || '0');
      const cachedVal = localStorage.getItem('anestesiapro_require_registration');
      if (checkedAt && Date.now() - checkedAt < 6 * 60 * 60 * 1000 && cachedVal !== null) {
        return { requireRegistration: cachedVal !== 'false' };
      }
    } catch {}
  }

  // 3. Try Cloud Firestore with quota guard ONLY if Express backend failed & cache expired
  if (db && Date.now() >= clientUserFirestoreQuotaUntil) {
    try {
      const timeoutPromise = new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error('Firestore timeout')), 2000)
      );
      const metaSnap = await Promise.race([
        getDoc(doc(db, 'app_meta', 'settings')),
        timeoutPromise
      ]);
      if (metaSnap && (metaSnap as any).exists && (metaSnap as any).exists()) {
        const data = (metaSnap as any).data();
        if (data && typeof data.requireRegistration === 'boolean') {
          if (typeof window !== 'undefined') {
            localStorage.setItem('anestesiapro_require_registration', String(data.requireRegistration));
            localStorage.setItem(REG_SETTINGS_CHECKED_AT_KEY, String(Date.now()));
          }
          return { requireRegistration: data.requireRegistration };
        }
      }
    } catch (e: any) {
      if (String(e?.message || e?.code || '').toLowerCase().includes('quota') || e?.code === 'resource-exhausted') {
        markUserFirestoreQuotaExceeded();
      }
    }
  }

  // 3. Fallback to cached or mandatory default (true)
  if (typeof window !== 'undefined') {
    localStorage.setItem('anestesiapro_require_registration', 'true');
  }

  // Default to true (mandatory registration policy requested by author Dr. Carlos Leal: quien no esté registrado no puede entrar)
  return { requireRegistration: true };
}

export async function saveGlobalRegistrationSettings(requireRegistration: boolean, pin: string = '2534'): Promise<boolean> {
  // 1. Save immediately to client storage and notify all active listeners
  if (typeof window !== 'undefined') {
    localStorage.setItem('anestesiapro_require_registration', String(requireRegistration));
    window.dispatchEvent(new CustomEvent('anestesiapro_registration_settings_changed', { 
      detail: { requireRegistration } 
    }));
  }

  // 2. Save in Backend asynchronously (non-blocking)
  const apiSave = fetch('/api/admin/settings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-author-pin': pin
    },
    body: JSON.stringify({ requireRegistration })
  }).catch(() => {});

  // 3. Save in Cloud Firestore asynchronously with timeout (non-blocking)
  const firestoreSave = (async () => {
    try {
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject('timeout'), 2500));
      await Promise.race([
        setDoc(doc(db, 'app_meta', 'settings'), {
          requireRegistration,
          updatedAt: new Date().toISOString()
        }, { merge: true }),
        timeoutPromise
      ]);
    } catch {}
  })();

  // Wait with a small safety ceiling so UI never freezes
  await Promise.race([
    Promise.allSettled([apiSave, firestoreSave]),
    new Promise(resolve => setTimeout(resolve, 800))
  ]);

  return true;
}

/**
 * Exports all registered users to a downloadable CSV file
 */
export function exportUsersToCSV(users: RegisteredUser[]): void {
  if (!users || users.length === 0) {
    return;
  }

  const headers = [
    'ID',
    'Nombre Completo',
    'Cédula / DNI',
    'Correo Electrónico',
    'País',
    'Especialidad / Cargo',
    'Teléfono / WhatsApp',
    'Lugar de Trabajo',
    'Dispositivo',
    'Fuente Instalación',
    'Idioma App',
    'PWA Instalada',
    'Fecha de Registro',
    'Última Actividad',
    'Estado Plan Élite',
    'Tipo de Plan',
    'Fecha Vencimiento',
    'Notas Administrador'
  ];

  const rows = users.map(u => [
    `"${u.id || ''}"`,
    `"${(u.fullName || '').replace(/"/g, '""')}"`,
    `"${(u.idNumber || '').replace(/"/g, '""')}"`,
    `"${(u.email || '').replace(/"/g, '""')}"`,
    `"${(u.country || '').replace(/"/g, '""')}"`,
    `"${(u.specialty || '').replace(/"/g, '""')}"`,
    `"${(u.phone || '').replace(/"/g, '""')}"`,
    `"${(u.workplace || '').replace(/"/g, '""')}"`,
    `"${(u.device || '').replace(/"/g, '""')}"`,
    `"${u.installSource || (u.isInstalledPWA ? 'pwa' : 'web')}"`,
    `"${(u.appLanguage || 'es').toUpperCase()}"`,
    u.isInstalledPWA ? 'Sí' : 'No',
    `"${u.registeredAt ? new Date(u.registeredAt).toLocaleString('es-ES') : ''}"`,
    `"${u.lastActiveAt ? new Date(u.lastActiveAt).toLocaleString('es-ES') : ''}"`,
    `"${u.elitePlan?.status || 'inactive'}"`,
    `"${u.elitePlan?.planType || 'standard'}"`,
    `"${u.elitePlan?.expiresAt || ''}"`,
    `"${(u.elitePlan?.adminNotes || '').replace(/"/g, '""')}"`
  ]);

  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `AnestesiaPro_Colegas_Registrados_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exports all registered users to a raw JSON backup file
 */
export function exportUsersToJSON(users: RegisteredUser[]): void {
  if (!users || users.length === 0) {
    return;
  }
  const jsonStr = JSON.stringify(users, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `AnestesiaPro_Respaldo_Colegas_${new Date().toISOString().split('T')[0]}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Imports a JSON backup exported from another device into the local CRM cache
 * so doctors are immediately available even if Cloud Firestore is on a daily quota pause.
 */
export function importUsersFromJsonBackup(jsonText: string): {
  users: RegisteredUser[];
  stats: RegistrationStatsSummary;
  importedCount: number;
} {
  const parsed = JSON.parse(jsonText);
  const rawList: any[] = Array.isArray(parsed)
    ? parsed
    : (Array.isArray(parsed?.users) ? parsed.users : []);

  if (!Array.isArray(rawList) || rawList.length === 0) {
    throw new Error('El archivo JSON no contiene médicos registrados válidos.');
  }

  const extracted: RegisteredUser[] = [];
  for (const item of rawList) {
    const clean = extractClientDoctorFromSource(item, item?.id || '');
    if (clean) extracted.push(clean);
  }

  if (extracted.length === 0) {
    throw new Error('No se encontraron perfiles médicos válidos en el archivo JSON.');
  }

  const existing = readPersistentAdminCrmCache();
  const merged = deduplicateClientUsers([
    buildMasterCarlosProfile(),
    ...existing,
    ...extracted
  ]);
  merged.sort((a, b) => new Date(b.registeredAt || 0).getTime() - new Date(a.registeredAt || 0).getTime());

  writePersistentAdminCrmCache(merged);
  invalidateRegisteredUsersCache();

  const stats = buildStatsSummary(merged, {
    totalUsers: merged.length,
    cloudStatus: 'local_cache',
    hasMore: false
  });

  return {
    users: merged,
    stats,
    importedCount: extracted.length
  };
}

const COUNTRY_DIAL_CODES: Record<string, string> = {
  venezuela: '58',
  colombia: '57',
  mexico: '52',
  méxico: '52',
  espana: '34',
  españa: '34',
  argentina: '54',
  chile: '56',
  peru: '51',
  perú: '51',
  ecuador: '593',
  dominicana: '1',
  panama: '507',
  panamá: '507',
  'costa rica': '506',
  guatemala: '502',
  bolivia: '591',
  uruguay: '598',
  paraguay: '595',
  honduras: '504',
  'el salvador': '503',
  nicaragua: '505',
  brasil: '55',
  brazil: '55',
  'estados unidos': '1',
  usa: '1',
  'united states': '1'
};

export function normalizePhoneForWhatsApp(phone?: string, country?: string): string {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  if (!digits || digits.length < 7) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0') && digits.length >= 10 && digits.length <= 11) {
    const c = (country || '').toLowerCase();
    for (const [key, code] of Object.entries(COUNTRY_DIAL_CODES)) {
      if (c.includes(key)) {
        return code + digits.slice(1);
      }
    }
    return '58' + digits.slice(1);
  }
  return digits;
}

/**
 * Formats a personalized welcome WhatsApp message URL for a newly registered colleague
 */
export function getWelcomeWhatsAppUrl(user: RegisteredUser, customText?: string): string {
  const cleanPhone = normalizePhoneForWhatsApp(user.phone, user.country);
  const message = customText && customText.trim()
    ? customText.trim()
    : `🩺 *¡Bienvenido(a) a AnestesiaPro, Dr(a). ${user.fullName}!*

Estimado(a) colega, se ha activado exitosamente tu *Carnet Médico Digital* en AnestesiaPro.

📋 *Detalles de tu Perfil:*
• *Nombre:* ${user.fullName}
• *Cédula / DNI:* ${user.idNumber}
• *Especialidad:* ${user.specialty}
• *País:* ${user.country}
• *Lugar de Trabajo:* ${user.workplace || 'No especificado'}

🔑 *Módulos Habilitados:*
✓ Calculadoras de inducción anestésica y dosis ajustadas por peso
✓ Evaluación preanestésica digital con informe PDF
✓ Índice de shock, predicción de vía aérea y escalas médicas
✓ Guías clínicas, atlas anatómico y vademécum

Para consultar la aplicación en cualquier momento ingresa a:
https://anestesiapro.lat

_Dirección Médica de AnestesiaPro (Dr. Carlos Leal)._`;

  if (cleanPhone && cleanPhone.length >= 8) {
    return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
  }
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/**
 * Formats a direct WhatsApp alert URL sent to Dr. Carlos Leal (+58 424-3291438) when a new colleague registers
 */
export function getAdminNotificationWhatsAppUrl(user: RegisteredUser): string {
  const adminPhone = '584243291438'; // Dr. Carlos Leal WhatsApp
  const userCleanPhone = normalizePhoneForWhatsApp(user.phone, user.country);
  
  const message = `🚨 *¡NUEVO COLEGA REGISTRADO EN ANESTESIAPRO!*

👤 *Datos del Médico:*
• *Nombre:* ${user.fullName}
• *Cédula / DNI:* ${user.idNumber}
• *Correo:* ${user.email}
• *Teléfono:* ${user.phone || 'No especificado'}
• *País:* ${user.country}
• *Especialidad:* ${user.specialty}
• *Hospital / Lugar:* ${user.workplace || 'Sin especificar'}
• *Dispositivo:* ${user.device || 'Smartphone / Web'}
• *Fecha:* ${new Date().toLocaleString('es-VE', { timeZone: 'America/Caracas' })}

${userCleanPhone ? `💬 *Chat directo con el colega:* https://wa.me/${userCleanPhone}` : ''}`;

  return `https://wa.me/${adminPhone}?text=${encodeURIComponent(message)}`;
}
