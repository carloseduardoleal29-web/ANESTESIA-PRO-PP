import { db, doc, getDoc, setDoc, withFirestoreTimeout } from './firebase';
import { getStoredUserProfile, isCarlosAdminUser } from './userRegistrationService';

export type TrackedInstallSource = 'play_store' | 'pwa';
export type TrackedPlatform = 'android' | 'ios' | 'pc';

export interface TrackedInstallEntry {
  deviceId: string;
  source: TrackedInstallSource;
  platform: TrackedPlatform;
  firstSeenAt: string;
  lastSeenAt: string;
  isRegistered: boolean;
  doctorName?: string;
  userId?: string;
  lang?: string;
}

export interface AppInstallSummary {
  totalPlayStore: number;
  totalPwa: number;
  totalDevices: number;
  unregisteredPlayStore: number;
  unregisteredPwa: number;
  unregisteredTotal: number;
  registeredCount: number;
  devices: TrackedInstallEntry[];
  updatedAt?: string;
  source: 'cloud' | 'local_cache';
}

const META_DOC_COLLECTION = 'app_meta';
const META_DOC_ID = 'play_store_installs';
const DEVICE_UUID_KEY = 'anestesiapro_device_uuid';
const PLAY_STORE_FLAG_KEY = 'anestesiapro_play_store_twa';
const BEACON_STATE_KEY = 'anestesiapro_install_beacon_state_v1';
const SUMMARY_CACHE_KEY = 'anestesiapro_install_summary_cache_v1';
const QUOTA_UNTIL_KEY = 'anestesiapro_fb_read_quota_until_v1';
const TIMEOUT_MS = 3000;

function isQuotaBlocked(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Number(localStorage.getItem(QUOTA_UNTIL_KEY) || '0') > Date.now();
  } catch {
    return false;
  }
}

function handleQuotaErr(err: unknown): void {
  const msg = String((err as any)?.message || (err as any)?.code || '').toLowerCase();
  if (msg.includes('quota') || (err as any)?.code === 'resource-exhausted') {
    try {
      localStorage.setItem(QUOTA_UNTIL_KEY, String(Date.now() + 30 * 60 * 1000));
    } catch {}
  }
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'dev_ssr';
  try {
    let id = (localStorage.getItem(DEVICE_UUID_KEY) || '').trim();
    if (!id || id.length < 6) {
      id = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_UUID_KEY, id);
    }
    return id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

export function detectTrackedPlatform(): TrackedPlatform {
  if (typeof window === 'undefined') return 'pc';
  const ua = (navigator.userAgent || '').toLowerCase();
  if (/iphone|ipad|ipod/.test(ua) || (navigator.maxTouchPoints > 1 && /macintosh/.test(ua))) {
    return 'ios';
  }
  if (/android/.test(ua)) return 'android';
  return 'pc';
}

/**
 * Returns 'play_store' for Play Store TWA / Android WebView installs,
 * 'pwa' for installed standalone PWAs, or null for regular web browser visits.
 */
export function detectTrackedInstallSource(): TrackedInstallSource | null {
  if (typeof window === 'undefined') return null;
  try {
    const referrer = (document.referrer || '').toLowerCase();
    const search = (window.location.search || '').toLowerCase();
    const ua = (navigator.userAgent || '').toLowerCase();
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: minimal-ui)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as any).standalone === true ||
      search.includes('source=pwa') ||
      search.includes('mode=standalone');

    const isPlayStoreSignal =
      referrer.includes('android-app://') ||
      search.includes('source=play_store') ||
      search.includes('utm_source=playstore') ||
      search.includes('play=1') ||
      localStorage.getItem(PLAY_STORE_FLAG_KEY) === 'true' ||
      (ua.includes('android') && ua.includes('; wv)'));

    if (isPlayStoreSignal) {
      try {
        localStorage.setItem(PLAY_STORE_FLAG_KEY, 'true');
      } catch {}
      return 'play_store';
    }

    if (isStandalone) {
      return 'pwa';
    }
  } catch {}
  return null;
}

/**
 * Ultra-low-quota install beacon:
 * - Writes ONLY for Play Store / PWA app installs (not casual web browsers).
 * - Writes AT MOST ONCE per device install, plus once more if registration state changes.
 * - Uses Firestore map-merge so concurrent tester installs never overwrite each other.
 */
export async function reportDeviceInstallBeacon(options?: {
  forceSource?: TrackedInstallSource;
  registeredUserOverride?: { id?: string; fullName?: string } | null;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !db || isQuotaBlocked()) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;

  const detectedSource = options?.forceSource || detectTrackedInstallSource();
  if (!detectedSource) return false;

  const deviceId = getOrCreateDeviceId();
  const platform = detectTrackedPlatform();
  const storedUser = options?.registeredUserOverride !== undefined
    ? options.registeredUserOverride
    : getStoredUserProfile();

  const isRegistered = Boolean(storedUser?.fullName && storedUser.fullName.trim().length >= 3);
  const doctorName = isRegistered
    ? storedUser!.fullName!.trim().slice(0, 60)
    : undefined;
  const userId = isRegistered && storedUser?.id ? String(storedUser.id).slice(0, 60) : undefined;
  const isCarlos = Boolean(storedUser && isCarlosAdminUser(storedUser as any));

  const lang = (() => {
    try {
      return (localStorage.getItem('anestesiapro_language') || navigator.language || 'es').slice(0, 2).toLowerCase();
    } catch {
      return 'es';
    }
  })();

  // Deduplicate writes strictly with localStorage signature
  const desiredSig = `${detectedSource}|${isRegistered ? 1 : 0}|${userId || ''}|${doctorName || ''}`;
  let previousFirstSeen = '';
  try {
    const rawState = localStorage.getItem(BEACON_STATE_KEY);
    if (rawState) {
      const parsed = JSON.parse(rawState);
      previousFirstSeen = typeof parsed?.f === 'string' ? parsed.f : '';
      if (parsed?.sig === desiredSig) {
        return true; // Already synced to Firestore — 0 writes!
      }
    }
  } catch {}

  const nowIso = new Date().toISOString();
  const firstSeenIso = previousFirstSeen || nowIso;

  // Compact entry to keep app_meta/play_store_installs ultra-small (<120 bytes per tester)
  const compactEntry: Record<string, any> = {
    s: detectedSource,
    p: platform,
    f: firstSeenIso,
    l: nowIso,
    r: isRegistered ? 1 : 0,
    lg: lang
  };
  if (doctorName) compactEntry.n = doctorName;
  if (userId) compactEntry.u = userId;
  if (isCarlos) compactEntry.a = 1;

  try {
    const writeOps: Promise<any>[] = [
      setDoc(
        doc(db, META_DOC_COLLECTION, META_DOC_ID),
        {
          version: 1,
          updatedAt: nowIso,
          devices: {
            [deviceId]: compactEntry
          }
        },
        { merge: true }
      )
    ];

    // Emit one-time live activity event for Dr. Carlos's "Notificaciones en Vivo" stream
    // even when the tester has NOT completed Carnet registration.
    if (!previousFirstSeen) {
      const evtId = `evt-inst-${detectedSource}-${deviceId}`;
      const platLabel = platform === 'ios' ? 'iOS' : platform === 'pc' ? 'PC' : 'Android';
      const sourceLabel = detectedSource === 'play_store' ? 'Google Play Store' : 'App PWA';
      writeOps.push(
        setDoc(doc(db, 'eventos_anestesiapro', evtId), {
          id: evtId,
          type: 'install',
          title: isRegistered
            ? `📲 Instalación en ${sourceLabel}: ${doctorName}`
            : `📲 Nueva Instalación ${sourceLabel} (Sin registro aún)`,
          detail: isRegistered
            ? `${doctorName} abrió AnestesiaPro desde ${sourceLabel} (${platLabel}).`
            : `Un dispositivo (${platLabel}) abrió AnestesiaPro desde ${sourceLabel} sin completar su Carnet todavía.`,
          device: `${platLabel} • ${sourceLabel}`,
          location: lang.toUpperCase(),
          timestamp: nowIso,
          timeMs: Date.now(),
          isRegistered,
          ...(doctorName ? { userName: doctorName } : {}),
          ...(userId ? { userId } : {})
        }).catch(() => {})
      );
    }

    await withFirestoreTimeout(Promise.allSettled(writeOps), TIMEOUT_MS, [] as any);

    try {
      localStorage.setItem(BEACON_STATE_KEY, JSON.stringify({ sig: desiredSig, f: firstSeenIso, at: nowIso }));
    } catch {}
    return true;
  } catch (err) {
    handleQuotaErr(err);
    return false;
  }
}

export function getCachedAppInstallSummary(): AppInstallSummary | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SUMMARY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.devices)) {
      return { ...parsed, source: 'local_cache' };
    }
  } catch {}
  return null;
}

function buildSummaryFromRaw(data: any, source: 'cloud' | 'local_cache'): AppInstallSummary {
  const devicesMap = data && typeof data.devices === 'object' && data.devices ? data.devices : {};
  const entries: TrackedInstallEntry[] = [];

  for (const [deviceId, raw] of Object.entries(devicesMap)) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as any;
    const src: TrackedInstallSource = item.s === 'play_store' ? 'play_store' : 'pwa';
    const plat: TrackedPlatform =
      item.p === 'ios' ? 'ios' : item.p === 'pc' ? 'pc' : 'android';
    entries.push({
      deviceId,
      source: src,
      platform: plat,
      firstSeenAt: typeof item.f === 'string' ? item.f : '',
      lastSeenAt: typeof item.l === 'string' ? item.l : '',
      isRegistered: Boolean(item.r === 1 || item.r === true),
      doctorName: typeof item.n === 'string' && item.n.trim() ? item.n.trim() : undefined,
      userId: typeof item.u === 'string' && item.u.trim() ? item.u.trim() : undefined,
      lang: typeof item.lg === 'string' ? item.lg : undefined
    });
  }

  entries.sort((a, b) => {
    const tb = new Date(b.lastSeenAt || b.firstSeenAt || 0).getTime() || 0;
    const ta = new Date(a.lastSeenAt || a.firstSeenAt || 0).getTime() || 0;
    return tb - ta;
  });

  let totalPlayStore = 0;
  let totalPwa = 0;
  let unregisteredPlayStore = 0;
  let unregisteredPwa = 0;
  let registeredCount = 0;

  for (const e of entries) {
    if (e.source === 'play_store') {
      totalPlayStore += 1;
      if (!e.isRegistered) unregisteredPlayStore += 1;
    } else {
      totalPwa += 1;
      if (!e.isRegistered) unregisteredPwa += 1;
    }
    if (e.isRegistered) registeredCount += 1;
  }

  return {
    totalPlayStore,
    totalPwa,
    totalDevices: entries.length,
    unregisteredPlayStore,
    unregisteredPwa,
    unregisteredTotal: unregisteredPlayStore + unregisteredPwa,
    registeredCount,
    devices: entries,
    updatedAt: typeof data?.updatedAt === 'string' ? data.updatedAt : undefined,
    source
  };
}

/**
 * Fetches the single compact app_meta/play_store_installs document (1 Firestore read max).
 * Admin-only on-demand read when opening Médicos Registrados or pressing Actualizar.
 */
export async function fetchAppInstallSummary(forceCloud: boolean = false): Promise<AppInstallSummary> {
  const cached = getCachedAppInstallSummary();
  if (!forceCloud && cached) {
    const ageMs = cached.updatedAt ? Date.now() - new Date(cached.updatedAt).getTime() : Infinity;
    if (ageMs < 5 * 60 * 1000) {
      return cached;
    }
  }

  if (typeof window === 'undefined' || !db || isQuotaBlocked() || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return cached || buildSummaryFromRaw({}, 'local_cache');
  }

  try {
    const snap = await withFirestoreTimeout(
      getDoc(doc(db, META_DOC_COLLECTION, META_DOC_ID)),
      TIMEOUT_MS,
      null as any
    );
    if (snap && snap.exists()) {
      const summary = buildSummaryFromRaw(snap.data(), 'cloud');
      try {
        localStorage.setItem(SUMMARY_CACHE_KEY, JSON.stringify(summary));
      } catch {}
      return summary;
    }
    return cached || buildSummaryFromRaw({}, 'cloud');
  } catch (err) {
    handleQuotaErr(err);
    return cached || buildSummaryFromRaw({}, 'local_cache');
  }
}
