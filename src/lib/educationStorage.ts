/**
 * AnestesiaPro - Robust Educational Resources Storage & Sync Engine
 * Uses IndexedDB as primary client store (handles large images & PDFs without 5MB quota crashes)
 * with transparent localStorage backup and server API sync.
 */

import { INITIAL_RESOURCES } from '../data/initialEducationResources';
import { resolveAssetUrl } from './logoData';
import { isStaticHostingEnvironment } from '../registerServiceWorker';
import { 
  type CloudResourceRecord,
  getCloudResources, 
  saveCloudResource, 
  deleteCloudResource, 
  batchSaveCloudResources,
  subscribeToCloudResources,
  seedInitialResourcesToFirestore,
  loadMediaChunks,
  loadCarouselSlides
} from './cloudEducationService';

const DB_NAME = 'AnestesiaPro_EducationDB';
const DB_VERSION = 2; // Bumped to force instant schema/cache cleanup across all phones and PCs
const STORE_NAME = 'resources';
const PRIMARY_LOCAL_KEY = 'anestesiapro_education_resources_v2026_clean';
const LEGACY_KEYS = [
  'anestesiapro_education_resources_v2026_stable',
  'anestesiapro_education_resources_v2026_eras',
  'anestesiapro_education_resources_v16',
  'anestesiapro_education_resources_v15',
  'anestesiapro_education_resources_v14',
  'anestesiapro_education_resources'
];

export const PROTECTED_RESOURCE_IDS: string[] = [
  'res-preeclampsia-eclampsia-enfoque-anestesiologico',
  'res-protocolo-emotive-hemorragia-posparto-2026',
  'res-enfoque-vortex-via-aerea-dificil',
  'res-orexina-interruptor-despertar-2026',
  'res-guia-eras-cesarea-2025',
  'res-isr-secuencia-rapida-2025',
  'res-cebranopadol-fase3-2026',
  'res-indice-de-shock',
  'res-aminofilina-teofilina-cppd',
  'res-fona-cricotiroidotomia',
  'res-caso-elaine-bromiley',
  'res-das-2025-urgencias',
  'res-carousel-1794310939986-8d4hg'
];

export const DEFAULT_TOMBSTONES: string[] = [
  'res-bloqueo-peng-cadera-2026',
  'res-modelo-vortex-redar',
  'res-articulo-metaanalisis-aminofilina-2023',
  'res-articulo-estudio-aminofilina-2016',
  'res-ciprofol-hsk3486-hipnotico-gabaa-2026',
  'res-ciprofol-reel-farmacoclinico-2026',
  'res-1789897417281-7jwq5',
  'res-dia-del-anestesiologo-16-octubre-2026',
  'res-1792141910896-91jgz',
  'res-test-speed',
  'test-item-1'
];

/**
 * Strips all legacy static template image paths (/images/...) from resources so that
 * all devices (phones & PCs) only show genuine user-uploaded images.
 */
/**
 * Robust deduplication of carousel slides.
 * Detects and collapses exact double mounts (e.g., 5 slides duplicated to 10 slides)
 * and eliminates duplicate URLs or base64 entries.
 */
export function deduplicateCarouselSlides(list: string[]): string[] {
  if (!Array.isArray(list) || list.length <= 1) return Array.isArray(list) ? list : [];

  const valid = list
    .filter(item => typeof item === 'string' && item.trim().length > 0)
    .map(item => item.trim());
  if (valid.length <= 1) return valid;

  // 1. Detect exact double mount (e.g. 5 slides duplicated to 10)
  if (valid.length >= 4 && valid.length % 2 === 0) {
    const half = valid.length / 2;
    const firstHalf = valid.slice(0, half);
    const secondHalf = valid.slice(half);
    const isDouble = firstHalf.every((slide, idx) => {
      const match = secondHalf[idx];
      if (slide === match) return true;
      if (slide.length === match.length && slide.slice(0, 120) === match.slice(0, 120)) {
        return true;
      }
      return false;
    });
    if (isDouble) {
      return firstHalf;
    }
  }

  // 2. Filter duplicate slides by exact fingerprint (start + middle + end + length for large data URLs)
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const item of valid) {
    const key = item.length > 500
      ? `${item.length}_${item.slice(0, 90)}_${item.slice(Math.floor(item.length / 2), Math.floor(item.length / 2) + 60)}_${item.slice(-90)}`
      : item;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }

  return unique.length > 0 ? unique : valid;
}

const VERIFIED_ROOT_SVGS = new Set([
  '/cppd_aminofilina_infografia.svg',
  '/fona_infografia.svg',
  '/orexina_neuroquimica_infografia.svg',
  '/peng_bloqueo_infografia.svg',
  '/vortex_enfoque_infografia.svg'
]);

export function isEphemeralUploadUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^\/uploads\/(\d{10,}_|media_|edu_)/.test(trimmed);
}

/**
 * Returns true ONLY for URLs that actually resolve to an image asset (never HTML article links).
 */
export function isRenderableImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (
    trimmed.includes('fisiopatologia_arteriopatia') ||
    trimmed.includes('mala_conexion_trofoblastica') ||
    trimmed === '/images/emotive_vdrape.jpg' ||
    trimmed === '/images/bakri_balloon.jpg' ||
    trimmed === '/images/bimanual_massage.jpg'
  ) {
    return false;
  }
  if (VERIFIED_ROOT_SVGS.has(trimmed)) return true;
  if (trimmed.startsWith('/images/') || trimmed.startsWith('/uploads/')) return true;
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('blob:')) return true;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const cleanPath = trimmed.split(/[?#]/)[0].toLowerCase();
    if (/\.(jpg|jpeg|png|webp|gif|svg|avif|bmp)$/i.test(cleanPath)) return true;
    if (
      trimmed.includes('firebasestorage.googleapis.com') ||
      trimmed.includes('storage.googleapis.com') ||
      trimmed.includes('googleusercontent.com') ||
      trimmed.includes('/wp-content/uploads/') ||
      trimmed.includes('cloudinary.com') ||
      trimmed.includes('imgur.com') ||
      trimmed.includes('alt=media')
    ) {
      return true;
    }
    return false;
  }
  return false;
}

export function isDurableClinicalImageUrl(url: unknown): url is string {
  return isRenderableImageUrl(url) && !isEphemeralUploadUrl(url);
}

export function isVerifiedClinicalImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (isRenderableImageUrl(trimmed)) return true;
  return (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://')
  );
}

export function sanitizeResource(item: any): any {
  if (!item || typeof item !== 'object') return item;
  
  let cleanUrl = item.url || '';
  if (typeof cleanUrl === 'string' && cleanUrl.trim() !== '') {
    const trimmed = cleanUrl.trim();
    const isPdf = trimmed.endsWith('.pdf') || trimmed.startsWith('data:application/pdf');
    if (!isPdf && !isVerifiedClinicalImageUrl(trimmed)) {
      cleanUrl = '';
    }
  }

  let cleanImages: string[] = [];
  if (Array.isArray(item.images)) {
    cleanImages = item.images.filter((img: any) => isVerifiedClinicalImageUrl(img));
    cleanImages = deduplicateCarouselSlides(cleanImages);
  }

  let cleanImagesData: string[] = [];
  if (Array.isArray(item.imagesData)) {
    cleanImagesData = item.imagesData.filter((img: any) =>
      typeof img === 'string' &&
      img.trim() !== '' &&
      (img.startsWith('data:image/') || isVerifiedClinicalImageUrl(img))
    );
    cleanImagesData = deduplicateCarouselSlides(cleanImagesData);
  }

  let cleanFileDataUrl = item.fileDataUrl || '';
  if (
    typeof cleanFileDataUrl === 'string' &&
    cleanFileDataUrl.trim() !== '' &&
    !cleanFileDataUrl.startsWith('data:') &&
    !cleanFileDataUrl.endsWith('.pdf') &&
    !isVerifiedClinicalImageUrl(cleanFileDataUrl)
  ) {
    cleanFileDataUrl = '';
  }

  if (item.photoDeleted === true) {
    return {
      ...item,
      url: '',
      images: [],
      imagesData: [],
      imageCaptions: [],
      fileDataUrl: '',
      cloudImageData: '',
      isCarousel: false,
      hasCarouselSlides: false,
      carouselSlidesCount: 0,
      hasMediaChunks: false,
      photoDeleted: true
    };
  }

  let cleanCloudImageData = typeof item.cloudImageData === 'string' ? item.cloudImageData : '';
  if (cleanCloudImageData && !isDurableClinicalImageUrl(cleanCloudImageData)) {
    cleanCloudImageData = '';
  }

  if (!cleanUrl && cleanImages.length > 0) {
    cleanUrl = cleanImages[0];
  }

  const isCarousel = Boolean(item.isCarousel || item.hasCarouselSlides || cleanImages.length > 1 || cleanImagesData.length > 1);
  const fileSize = isCarousel && cleanImages.length > 1 ? `${cleanImages.length} láminas HD` : item.fileSize;

  return {
    ...item,
    url: cleanUrl,
    images: cleanImages,
    imagesData: cleanImagesData,
    imageCaptions: item.imageCaptions,
    fileDataUrl: cleanFileDataUrl,
    ...(cleanCloudImageData ? { cloudImageData: cleanCloudImageData } : {}),
    isCarousel,
    fileSize
  };
}

// Open native IndexedDB safely
function openDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (event: any) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        console.warn('[EducationStorage] IndexedDB open error, falling back to localStorage');
        resolve(null);
      };
    } catch (e) {
      console.warn('[EducationStorage] IndexedDB exception:', e);
      resolve(null);
    }
  });
}

/**
 * Compress an image file to reduce storage footprint (<150KB) and preserve high visual fidelity
 */
export async function compressImageFile(file: File | Blob, maxWidth = 1280, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          if (width > maxWidth || height > maxWidth) {
            if (width > height) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            } else {
              width = Math.round((width * maxWidth) / height);
              height = maxWidth;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(e.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(dataUrl);
        } catch (err) {
          resolve(e.target?.result as string);
        }
      };
      img.onerror = () => resolve(e.target?.result as string);
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Create a lightweight catalog representation of resources for instant localStorage persistence (0ms startup).
 * Strips heavy data: URLs (base64) so it never hits the browser 5MB quota limit,
 * while preserving all metadata, titles, descriptions, categories, authors, tags, and HTTP/uploads URLs.
 */
export function createLightweightCatalog(resources: any[]): any[] {
  if (!Array.isArray(resources)) return [];
  const deleted = getDeletedResourceIds();

  return resources
    .filter(r => r && r.id && !deleted.includes(r.id))
    .map((raw) => {
      const r = sanitizeResource(raw);
      const { fileDataUrl, imagesData, cloudImageData, ...rest } = r;

      // Keep only clean disk/network image URLs, remove any heavy base64 images from localStorage
      let safeImages: string[] = [];
      if (Array.isArray(rest.images)) {
        safeImages = rest.images.filter((img: any) => typeof img === 'string' && !img.startsWith('data:image'));
      }

      // Keep clean url, remove base64 from localStorage
      let safeUrl = rest.url || '';
      if (typeof safeUrl === 'string' && safeUrl.startsWith('data:')) {
        safeUrl = safeImages.length > 0 ? safeImages[0] : '';
      }

      return {
        ...rest,
        url: safeUrl,
        images: safeImages,
        fileDataUrl: '', // Full binary kept in IndexedDB and on server
        imagesData: [], // Full binary kept in IndexedDB and on server
        hasIndexedDBMedia: Boolean(fileDataUrl || cloudImageData || (imagesData && imagesData.length > 0))
      };
    });
}

/**
 * Save an array of resources into IndexedDB (full media) and localStorage (instant metadata catalog)
 * safely without wiping existing items or exceeding browser quotas.
 */
export async function persistResources(resources: any[]): Promise<boolean> {
  if (!Array.isArray(resources)) return false;
  const deleted = getDeletedResourceIds();

  // 1. Save full items (including heavy base64 media) to IndexedDB
  try {
    const db = await openDB();
    if (db) {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      
      await new Promise<void>((resolve) => {
        if (resources.length === 0) return resolve();
        let count = 0;
        for (const rawItem of resources) {
          const item = sanitizeResource(rawItem);
          if (!item || !item.id || deleted.includes(item.id)) {
            count++;
            if (count === resources.length) resolve();
            continue;
          }
          const putReq = store.put(item);
          putReq.onsuccess = () => {
            count++;
            if (count === resources.length) resolve();
          };
          putReq.onerror = () => {
            count++;
            if (count === resources.length) resolve();
          };
        }
      });

      // Explicitly delete any item from store that was permanently removed
      for (const delId of deleted) {
        try { store.delete(delId); } catch {}
      }
    }
  } catch (err) {
    console.warn('[EducationStorage] IndexedDB write notice:', err);
  }

  // 2. Save clean lightweight catalog to localStorage for 0ms instantaneous cold start
  try {
    const lightweight = createLightweightCatalog(resources);
    localStorage.setItem(PRIMARY_LOCAL_KEY, JSON.stringify(lightweight));
    if (resources.length > 0) {
      localStorage.setItem('anestesiapro_edu_has_local_catalog', 'true');
    }
    
    // Clean up bloated legacy keys to guarantee maximal free space in localStorage
    for (const key of LEGACY_KEYS) {
      try {
        localStorage.removeItem(key);
      } catch {}
    }
    return true;
  } catch (err: any) {
    console.warn('[EducationStorage] LocalStorage quota notice, saving minimal representation:', err);
    try {
      // Emergency minimal catalog if localStorage has third-party data filling it
      const minimal = resources
        .filter(r => r && r.id && !deleted.includes(r.id))
        .map(r => ({
          id: r.id,
          title: r.title,
          category: r.category,
          date: r.date,
          author: r.author,
          isCustom: r.isCustom,
          isCommunity: r.isCommunity,
          updatedAt: r.updatedAt
        }));
      localStorage.setItem(PRIMARY_LOCAL_KEY, JSON.stringify(minimal));
      return true;
    } catch (e) {
      console.error('[EducationStorage] Fatal localStorage write error:', e);
      return false;
    }
  }
}

/**
 * Load resources from IndexedDB, migrating legacy localStorage keys if needed
 */
export async function loadStoredResources(): Promise<any[]> {
  const resourceMap = new Map<string, any>();
  const deleted = getDeletedResourceIds();

  // 1. Try IndexedDB
  try {
    const db = await openDB();
    if (db) {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const items = await new Promise<any[]>((resolve) => {
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });

      if (items && Array.isArray(items)) {
        for (const rawItem of items) {
          const item = sanitizeResource(rawItem);
          if (item && item.id) {
            if (deleted.includes(item.id)) {
              // Active purge: remove tombstoned item from IndexedDB right away
              try {
                const delTx = db.transaction(STORE_NAME, 'readwrite');
                delTx.objectStore(STORE_NAME).delete(item.id);
              } catch {}
            } else {
              resourceMap.set(item.id, item);
            }
          }
        }
      }
    }
  } catch (e) {
    console.warn('[EducationStorage] IndexedDB read warning:', e);
  }

  // 2. Check primary localStorage key and add or merge any missing items
  try {
    const primaryData = localStorage.getItem(PRIMARY_LOCAL_KEY);
    if (primaryData) {
      const parsed = JSON.parse(primaryData);
      if (Array.isArray(parsed)) {
        const cleaned: any[] = [];
        for (const rawItem of parsed) {
          const item = sanitizeResource(rawItem);
          if (item && item.id && !deleted.includes(item.id)) {
            cleaned.push(item);
            if (!resourceMap.has(item.id)) {
              resourceMap.set(item.id, item);
            } else {
              const existing = resourceMap.get(item.id);
              const existingImages = Array.isArray(existing.images) ? existing.images : [];
              const itemImages = Array.isArray(item.images) ? item.images : [];
              const resolvedImages = existingImages.length >= itemImages.length ? existingImages : itemImages;

              const existingCaptions = Array.isArray(existing.imageCaptions) ? existing.imageCaptions : [];
              const itemCaptions = Array.isArray(item.imageCaptions) ? item.imageCaptions : [];
              const resolvedCaptions = existingCaptions.length >= itemCaptions.length ? existingCaptions : itemCaptions;

              resourceMap.set(item.id, {
                ...item,
                ...existing,
                fileDataUrl: existing.fileDataUrl || item.fileDataUrl,
                images: resolvedImages,
                imagesData: (Array.isArray(existing.imagesData) && existing.imagesData.length > 0) ? existing.imagesData : item.imagesData,
                imageCaptions: resolvedCaptions.length > 0 ? resolvedCaptions : undefined,
                isCarousel: Boolean(item.isCarousel || existing.isCarousel || resolvedImages.length > 1)
              });
            }
          }
        }
        const needsResave = cleaned.length !== parsed.length || parsed.some((p: any) => p && p.id === 'res-carousel-1794310939986-8d4hg' && (p.images?.length || 0) < 9);
        if (needsResave) {
          localStorage.setItem(PRIMARY_LOCAL_KEY, JSON.stringify(cleaned));
        }
      }
    }
  } catch (e) {}

  // 3. One-time clean-up of legacy localStorage keys so mobile devices never hang or loop-resurrect dead items
  for (const key of LEGACY_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch (e) {}
  }

  const allFound = Array.from(resourceMap.values());
  return allFound;
}

const DELETED_KEYS = 'anestesiapro_deleted_resource_ids';

/**
 * Get IDs of permanently deleted resources.
 * Protected core guides are strictly excluded from ever being treated as deleted.
 */
export function getDeletedResourceIds(): string[] {
  const protectedSet = new Set<string>(PROTECTED_RESOURCE_IDS);
  const set = new Set<string>(DEFAULT_TOMBSTONES.filter(id => !protectedSet.has(id)));
  try {
    const raw = localStorage.getItem(DELETED_KEYS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        let cleaned: string[] = [];
        parsed.forEach(id => {
          if (id && typeof id === 'string' && !protectedSet.has(id)) {
            set.add(id);
            cleaned.push(id);
          }
        });
        // Self-heal localStorage: remove any core clinical guides that were mistakenly saved in tombstones
        if (cleaned.length !== parsed.length) {
          localStorage.setItem(DELETED_KEYS, JSON.stringify(cleaned));
        }
      }
    }
  } catch (e) {}
  return Array.from(set).filter(id => !protectedSet.has(id));
}

/**
 * Record a resource ID as deleted to prevent resurrection on sync or reload.
 * Permanently stores in localStorage tombstones.
 */
export function markResourceAsDeleted(resourceId: string): void {
  if (!resourceId || PROTECTED_RESOURCE_IDS.includes(resourceId)) return;
  try {
    const current = getDeletedResourceIds();
    if (!current.includes(resourceId)) {
      current.push(resourceId);
      localStorage.setItem(DELETED_KEYS, JSON.stringify(current));
    }
  } catch (e) {}
}

/**
 * Permanently delete a resource from both IndexedDB and localStorage
 */
export async function removeStoredResource(resourceId: string, skipCloud = false): Promise<boolean> {
  if (!resourceId) return false;
  if (PROTECTED_RESOURCE_IDS.includes(resourceId)) {
    console.warn('[EducationStorage] Core clinical guide cannot be deleted:', resourceId);
    return false;
  }
  markResourceAsDeleted(resourceId);

  // 1. Delete from IndexedDB
  try {
    const db = await openDB();
    if (db) {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      await new Promise<void>((resolve) => {
        const req = store.delete(resourceId);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
      });
    }
  } catch (err) {
    console.warn('[EducationStorage] Error deleting from IndexedDB:', err);
  }

  // 2. Remove from LocalStorage
  try {
    const raw = localStorage.getItem(PRIMARY_LOCAL_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const remaining = parsed.filter((r: any) => r && r.id !== resourceId);
        localStorage.setItem(PRIMARY_LOCAL_KEY, JSON.stringify(remaining));
      }
    }
    for (const legacyKey of LEGACY_KEYS) {
      try {
        const lRaw = localStorage.getItem(legacyKey);
        if (lRaw) {
          const lParsed = JSON.parse(lRaw);
          if (Array.isArray(lParsed)) {
            const lRemaining = lParsed.filter((r: any) => r && r.id !== resourceId);
            localStorage.setItem(legacyKey, JSON.stringify(lRemaining));
          }
        }
      } catch (e) {}
    }
  } catch (err) {
    console.warn('[EducationStorage] Error deleting from LocalStorage:', err);
  }

  // 3. Delete from Cloud Firestore unless caller handles it explicitly
  if (!skipCloud) {
    try {
      await deleteCloudResource(resourceId, true);
    } catch (cloudErr) {
      console.warn('[EducationStorage] Cloud Firestore delete error:', cloudErr);
    }
  }

  return true;
}

/**
 * Purge all custom user uploaded resources, resetting to built-in items only
 */
export async function purgeAllCustomStoredResources(): Promise<void> {
  try {
    const current = await loadStoredResources();
    for (const item of current) {
      if (item && item.isCustom) {
        await removeStoredResource(item.id);
      }
    }
  } catch (e) {}
}

/**
 * Merge newly fetched server resources with locally saved items
 * Guarantees that deleted resources NEVER revive and that uploaded photos/carousels
 * are preserved with highest priority across devices without stale local caches overwriting cloud updates.
 */
export function mergeResources(builtin: any[], local: any[], server: any[], remoteDeletedIds: string[] = []): any[] {
  const map = new Map<string, any>();
  const protectedSet = new Set<string>(PROTECTED_RESOURCE_IDS);
  const localDeleted = getDeletedResourceIds();
  const deletedSet = new Set<string>(
    [...localDeleted, ...remoteDeletedIds, ...DEFAULT_TOMBSTONES].filter(id => !protectedSet.has(id))
  );

  // 1. Built-in first as foundation (sanitized, only if not in deletedSet)
  for (const rawItem of builtin) {
    const item = sanitizeResource(rawItem);
    if (item && item.id && !deletedSet.has(item.id)) {
      map.set(item.id, { ...item });
    }
  }

  // 2. Server items (Authoritative cloud database across all devices)
  if (Array.isArray(server) && server.length > 0) {
    for (const rawItem of server) {
      const item = sanitizeResource(rawItem);
      if (!item || !item.id || deletedSet.has(item.id)) continue;

      const existing = map.get(item.id);
      if (existing) {
        // Explicit server photoDeleted ALWAYS wins over built-in defaults (even on core guides)
        const isPhotoDeleted = Boolean(item.photoDeleted);

        if (isPhotoDeleted) {
          map.set(item.id, {
            ...existing,
            ...item,
            url: '',
            images: [],
            imagesData: [],
            imageCaptions: [],
            fileDataUrl: '',
            cloudImageData: '',
            isCarousel: false,
            hasCarouselSlides: false,
            carouselSlidesCount: 0,
            hasMediaChunks: false,
            photoDeleted: true,
            updatedAt: item.updatedAt || existing.updatedAt || new Date().toISOString()
          });
          continue;
        }

        const hasServerImages = Array.isArray(item.images) && item.images.length > 0;
        const existingImages = Array.isArray(existing.images) ? existing.images : [];
        const serverImages = Array.isArray(item.images) ? item.images : [];
        const existingDurableImgs = existingImages.filter((u: any) => isDurableClinicalImageUrl(u));
        const serverDurableImgs = serverImages.filter((u: any) => isDurableClinicalImageUrl(u));
        const serverHasTimestamp = Boolean(item.updatedAt && Date.parse(item.updatedAt) > 0);
        // Server is authoritative for carousel/slide counts when it carries a real cloud update
        const resolvedImages = serverHasTimestamp && (serverDurableImgs.length > 0 || hasServerImages || item.cloudImageData)
          ? (serverDurableImgs.length > 0 ? serverDurableImgs : serverImages)
          : (serverDurableImgs.length > 0 && serverDurableImgs.length >= existingDurableImgs.length
              ? serverDurableImgs
              : (existingDurableImgs.length > 0
                  ? existingDurableImgs
                  : (hasServerImages && serverImages.length >= existingImages.length ? serverImages : existingImages)));

        const existingImagesData = Array.isArray(existing.imagesData) ? existing.imagesData : [];
        const serverImagesData = Array.isArray(item.imagesData) ? item.imagesData : [];
        const resolvedImagesData = serverImagesData.length > 0
          ? serverImagesData
          : (serverHasTimestamp && item.isCarousel === false && item.cloudImageData ? [] : existingImagesData);

        const existingCaptions = Array.isArray(existing.imageCaptions) ? existing.imageCaptions : [];
        const serverCaptions = Array.isArray(item.imageCaptions) ? item.imageCaptions : [];
        const resolvedCaptions = serverHasTimestamp && serverCaptions.length > 0
          ? serverCaptions
          : (serverCaptions.length >= existingCaptions.length ? serverCaptions : existingCaptions);

        const serverReplacedPhoto = Boolean(serverHasTimestamp && (item.replaceImages || (item.url && existing.url && item.url !== existing.url)));
        const resolvedCloudImageData = item.cloudImageData || (serverReplacedPhoto ? '' : (existing.cloudImageData || ''));
        const resolvedFileDataUrl = item.fileDataUrl || (serverReplacedPhoto ? '' : (existing.fileDataUrl || ''));

        const serverHasDurableUrl = Boolean(item.url && !isEphemeralUploadUrl(item.url));
        const existingHasDurableUrl = Boolean(existing.url && !isEphemeralUploadUrl(existing.url));
        const resolvedUrl = serverHasDurableUrl
          ? item.url
          : (resolvedImages.length > 0 && !isEphemeralUploadUrl(resolvedImages[0])
              ? resolvedImages[0]
              : (existingHasDurableUrl && !(serverHasTimestamp && item.cloudImageData)
                  ? existing.url
                  : (resolvedCloudImageData || item.url || existing.url || '')));

        const resolvedIsCarousel = serverHasTimestamp
          ? Boolean(item.isCarousel || item.hasCarouselSlides || resolvedImages.length > 1 || resolvedImagesData.length > 1)
          : Boolean(item.isCarousel || existing.isCarousel || resolvedImages.length > 1 || resolvedImagesData.length > 1);

        map.set(item.id, {
          ...existing,
          ...item, // Server overrides built-in defaults for metadata
          url: resolvedUrl,
          images: resolvedImages,
          imagesData: resolvedImagesData,
          imageCaptions: resolvedCaptions.length > 0 ? resolvedCaptions : undefined,
          isCarousel: resolvedIsCarousel,
          hasCarouselSlides: serverHasTimestamp
            ? Boolean(item.hasCarouselSlides || resolvedImages.length > 1)
            : Boolean(item.hasCarouselSlides || existing.hasCarouselSlides),
          fileDataUrl: resolvedFileDataUrl,
          ...(resolvedCloudImageData ? { cloudImageData: resolvedCloudImageData } : {}),
          photoDeleted: false,
          updatedAt: item.updatedAt || existing.updatedAt || new Date().toISOString()
        });
      } else {
        map.set(item.id, { 
          ...item,
          updatedAt: item.updatedAt || new Date().toISOString()
        });
      }
    }
  }

  // 3. Local items (Device IndexedDB & LocalStorage)
  const builtinIds = new Set(INITIAL_RESOURCES.map(b => b.id));
  if (Array.isArray(local)) {
    for (const rawItem of local) {
      const item = sanitizeResource(rawItem);
      if (!item || !item.id || deletedSet.has(item.id)) continue;

      const isCustomOrUserItem = Boolean(item.isCustom || item.isCommunity || !builtinIds.has(item.id));

      const existing = map.get(item.id);
      if (existing) {
        const serverTime = existing.updatedAt ? (Date.parse(existing.updatedAt) || 0) : 0;
        const localTime = item.updatedAt ? (Date.parse(item.updatedAt) || 0) : 0;
        const localIsNewer = localTime > serverTime && localTime > 0;
        const serverIsNewer = serverTime > localTime && serverTime > 0;

        // Timestamp-authoritative photoDeleted: newer photo deletion wipes ALL media,
        // while a strictly newer re-upload cleanly clears an older photoDeleted flag.
        const effectivePhotoDeleted = localIsNewer
          ? Boolean(item.photoDeleted)
          : (serverIsNewer
              ? Boolean(existing.photoDeleted)
              : Boolean(existing.photoDeleted || item.photoDeleted));

        if (effectivePhotoDeleted) {
          map.set(item.id, {
            ...(localIsNewer ? { ...existing, ...item } : { ...item, ...existing }),
            url: '',
            images: [],
            imagesData: [],
            imageCaptions: [],
            fileDataUrl: '',
            cloudImageData: '',
            isCarousel: false,
            hasCarouselSlides: false,
            carouselSlidesCount: 0,
            hasMediaChunks: false,
            photoDeleted: true,
            updatedAt: localIsNewer ? item.updatedAt : (existing.updatedAt || item.updatedAt)
          });
          continue;
        }

        const existingImages = Array.isArray(existing.images) ? existing.images : [];
        const localImages = Array.isArray(item.images) ? item.images : [];
        const existingCaptions = Array.isArray(existing.imageCaptions) ? existing.imageCaptions : [];
        const localCaptions = Array.isArray(item.imageCaptions) ? item.imageCaptions : [];

        // If local is strictly newer (edited on this device just now):
        if (localIsNewer) {
          const localReplacedPhoto = Boolean(item.replaceImages || (item.url && existing.url && item.url !== existing.url));
          const resolvedCloudImageData = item.cloudImageData || (localReplacedPhoto ? '' : (existing.cloudImageData || ''));
          const localHasExplicitImages = Array.isArray(item.images);
          const resolvedImages = localHasExplicitImages ? localImages : existingImages;
          const resolvedImagesData = Array.isArray(item.imagesData) && item.imagesData.length > 0
            ? item.imagesData
            : (item.isCarousel ? existing.imagesData || [] : []);
          const resolvedCaptions = localCaptions.length > 0 ? localCaptions : (item.isCarousel ? existingCaptions : []);
          const resolvedUrl = item.url || resolvedCloudImageData || (resolvedImages[0] || '') || existing.url || '';

          map.set(item.id, {
            ...existing,
            ...item,
            url: resolvedUrl,
            fileDataUrl: item.fileDataUrl || (item.cloudImageData ? '' : existing.fileDataUrl) || '',
            cloudImageData: resolvedCloudImageData,
            imagesData: resolvedImagesData,
            images: resolvedImages,
            imageCaptions: resolvedCaptions.length > 0 ? resolvedCaptions : undefined,
            isCarousel: Boolean(item.isCarousel || resolvedImages.length > 1),
            hasCarouselSlides: Boolean(item.hasCarouselSlides || resolvedImages.length > 1),
            photoDeleted: false,
            updatedAt: item.updatedAt
          });
        } else {
          // Server is newer or same age: server is authoritative for metadata, slide count, and photo deletion!
          const serverHasOwnImages = existingImages.length > 0 || Boolean(existing.cloudImageData) || Boolean(existing.hasCarouselSlides);
          const resolvedImages = (serverIsNewer && serverHasOwnImages)
            ? existingImages
            : (existingImages.length > 0 ? existingImages : localImages);
          const resolvedCaptions = (serverIsNewer && existing.isCarousel === false)
            ? []
            : (existingCaptions.length >= localCaptions.length ? existingCaptions : localCaptions);
          const serverReplacedPhoto = Boolean(serverIsNewer && (existing.replaceImages || (existing.url && item.url && existing.url !== item.url)));
          const resolvedCloudImageData = existing.cloudImageData || (serverReplacedPhoto ? '' : (item.cloudImageData || ''));
          const resolvedImagesData = (Array.isArray(existing.imagesData) && existing.imagesData.length > 0)
            ? existing.imagesData
            : ((serverIsNewer && (existing.isCarousel === false || serverReplacedPhoto))
                ? []
                : ((Array.isArray(item.imagesData) && item.imagesData.length > 0) ? item.imagesData : []));

          const resolvedFileDataUrl = existing.fileDataUrl || (serverReplacedPhoto ? '' : (item.fileDataUrl || ''));
          const resolvedUrl = existing.url || item.url || (resolvedCloudImageData || (resolvedImages.length > 0 ? resolvedImages[0] : (resolvedImagesData.length > 0 ? resolvedImagesData[0] : '')));

          map.set(item.id, {
            ...item,
            ...existing,
            url: resolvedUrl,
            ...(resolvedCloudImageData ? { cloudImageData: resolvedCloudImageData } : {}),
            fileDataUrl: resolvedFileDataUrl,
            imagesData: resolvedImagesData,
            images: resolvedImages,
            imageCaptions: resolvedCaptions.length > 0 ? resolvedCaptions : undefined,
            isCarousel: serverIsNewer
              ? Boolean(existing.isCarousel || resolvedImages.length > 1)
              : Boolean(existing.isCarousel || (item.isCarousel && !existing.cloudImageData) || resolvedImages.length > 1),
            photoDeleted: false
          });
        }
      } else if (isCustomOrUserItem) {
        // Keep user-created/custom resource safe
        map.set(item.id, { ...item, isCustom: true });
      }
    }
  }

  // Final check: eliminate any item that is in deletedSet
  return Array.from(map.values()).filter(item => {
    if (!item || !item.id) return false;
    return !deletedSet.has(item.id);
  });
}

/**
 * Triple-strategy server resource fetching:
 * Strategy 1: Direct Cloud Firestore Database (Cross-device, real-time, zero loss)
 * Strategy 2: Dynamic Express endpoint (/api/education/resources)
 * Strategy 3: Direct static JSON file fallback (/education_resources.json)
 * This guarantees devices ALWAYS receive synced resources in any browser, phone, PC or network condition.
 */
export async function ensureResourceMediaLoaded(resource: any): Promise<any> {
  if (!resource || !resource.id || resource.photoDeleted) return resource;

  const hasInlineData = typeof resource.fileDataUrl === 'string' && resource.fileDataUrl.startsWith('data:');
  const hasInlineImagesData = Array.isArray(resource.imagesData) && resource.imagesData.some((d: any) => typeof d === 'string' && d.startsWith('data:'));
  const hasCloudInline = typeof resource.cloudImageData === 'string' && resource.cloudImageData.startsWith('data:image/');

  if (hasCloudInline && !hasInlineData && !resource.isCarousel) {
    const shouldReplaceUrl = !resource.url || isEphemeralUploadUrl(resource.url);
    resource = {
      ...resource,
      fileDataUrl: resource.cloudImageData,
      url: shouldReplaceUrl ? resource.cloudImageData : resource.url
    };
  }

  const isUploadsUrl = typeof resource.url === 'string' && resource.url.startsWith('/uploads/');
  const isEphemeralUrl = isEphemeralUploadUrl(resource.url);
  const firstCarouselSlide = Array.isArray(resource.images) && resource.images[0] ? resource.images[0] : null;
  const isFirstSlideUploads = typeof firstCarouselSlide === 'string' && firstCarouselSlide.startsWith('/uploads/');
  const isFirstSlideEphemeral = isEphemeralUploadUrl(firstCarouselSlide);

  // Check if /uploads/ file exists on server/static host (skip wasteful 404 HEADs for known-ephemeral URLs on static hosts)
  let diskFileExists = false;
  const skipStaticHead = isStaticHostingEnvironment() && (isEphemeralUrl || isFirstSlideEphemeral);
  if (!skipStaticHead) {
    if (isUploadsUrl) {
      try {
        const headRes = await fetch(resolveAssetUrl(resource.url), { method: 'HEAD', cache: 'no-store' });
        diskFileExists = headRes.ok;
      } catch {
        diskFileExists = false;
      }
    } else if (isFirstSlideUploads) {
      try {
        const headRes = await fetch(resolveAssetUrl(firstCarouselSlide), { method: 'HEAD', cache: 'no-store' });
        diskFileExists = headRes.ok;
      } catch {
        diskFileExists = false;
      }
    }
  }

  const needsCarouselRecovery = Boolean(
    !hasInlineImagesData &&
    (
      resource.hasCarouselSlides ||
      resource.isCarousel ||
      (Array.isArray(resource.images) && resource.images.length > 1)
    ) &&
    (!Array.isArray(resource.images) || resource.images.length === 0 || (isFirstSlideUploads && !diskFileExists) || isFirstSlideEphemeral)
  );

  if ((diskFileExists && !needsCarouselRecovery) || ((hasInlineData || hasInlineImagesData) && !isUploadsUrl && !needsCarouselRecovery)) {
    return resource;
  }

  // Try backend recovery endpoint ONLY when running on Express server (not static hosting)
  if (!isStaticHostingEnvironment() && (isUploadsUrl || resource.hasMediaChunks || needsCarouselRecovery || !hasInlineData)) {
    try {
      const mediaRes = await fetch(`/api/education/resources/${encodeURIComponent(resource.id)}/media`, {
        cache: 'no-store'
      });
      if (mediaRes.ok) {
        const mediaJson = await mediaRes.json();
        if (mediaJson?.success && (mediaJson.fileDataUrl || mediaJson.url || (Array.isArray(mediaJson.images) && mediaJson.images.length > 0))) {
          return {
            ...resource,
            url: mediaJson.url || resource.url,
            images: (Array.isArray(mediaJson.images) && mediaJson.images.length > 0) ? mediaJson.images : resource.images,
            imageCaptions: (Array.isArray(mediaJson.imageCaptions) && mediaJson.imageCaptions.length > 0) ? mediaJson.imageCaptions : resource.imageCaptions,
            fileDataUrl: mediaJson.fileDataUrl || resource.fileDataUrl,
            videoUrl: resource.category === 'reel' ? (mediaJson.url || mediaJson.fileDataUrl || resource.videoUrl) : resource.videoUrl
          };
        }
      }
    } catch {}
  }

  // Direct Firestore carousel_slides fallback (also when /uploads/ slides 404 on static hosts)
  if (needsCarouselRecovery) {
    const slidesData = await loadCarouselSlides(resource.id, resource.carouselSlidesCount).catch(() => null);
    if (slidesData && (slidesData.images.length > 0 || slidesData.imagesData.length > 0)) {
      const resolvedSlides = slidesData.images.length > 0 ? slidesData.images : slidesData.imagesData;
      return {
        ...resource,
        images: resolvedSlides,
        imagesData: slidesData.imagesData.length > 0 ? slidesData.imagesData : resource.imagesData,
        imageCaptions: slidesData.captions.length ? slidesData.captions : resource.imageCaptions,
        url: resolvedSlides[0] || resource.url
      };
    }
  }

  // Direct Firestore chunk fallback (only when resource declares chunks or had an ephemeral /uploads/ URL; bounded by session cache)
  const shouldTryChunks = Boolean(
    resource.hasMediaChunks ||
    (!hasInlineData && !diskFileExists && (isUploadsUrl || !resource.url || resource.category === 'reel'))
  );
  if (shouldTryChunks) {
    const fullMedia = await loadMediaChunks(resource.id).catch(() => null);
    if (fullMedia) {
      return {
        ...resource,
        fileDataUrl: fullMedia,
        url: isUploadsUrl || !resource.url ? fullMedia : resource.url,
        videoUrl: resource.category === 'reel' ? fullMedia : resource.videoUrl
      };
    }
  }

  return resource;
}

export async function fetchServerResources(forceCloud = false): Promise<{ resources: any[]; deletedIds: string[]; unchanged?: boolean }> {
  const mergedMap = new Map<string, any>();
  const combinedDeleted = new Set<string>();
  const isStaticHost = isStaticHostingEnvironment();
  let cloudUnchanged = false;

  const hasLocalCatalog = typeof window !== 'undefined' && Boolean(
    localStorage.getItem('anestesiapro_edu_has_local_catalog') === 'true' ||
    localStorage.getItem(PRIMARY_LOCAL_KEY)
  );

  const withTimeout = <T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
    Promise.race([
      promise,
      new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))
    ]);

  // Strategy 1: Dynamic API endpoint (only when not on static hosting)
  const fetchApi = async (): Promise<{ resources: any[]; deletedIds?: string[] } | null> => {
    if (isStaticHost) return null;
    try {
      const url = `/api/education/resources?t=${Date.now()}${forceCloud ? '&refresh=1' : ''}`;
      const res = await fetch(url, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'x-client-app': 'anestesiapro'
        }
      });
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('[EducationStorage] API fetch notice:', e);
    }
    return null;
  };

  // Strategy 2: Direct Cloud Firestore with 1-unit manifest gate & persistent cache
  const fetchCloud = async (): Promise<{ resources: CloudResourceRecord[]; deletedIds: string[]; unchanged?: boolean } | null> => {
    try {
      return await getCloudResources(forceCloud, hasLocalCatalog);
    } catch (cloudErr) {
      console.warn('[EducationStorage] Cloud Firestore fetch note:', cloudErr);
      return null;
    }
  };

  // Strategy 3: Direct static JSON fallback resolved against active subpath
  const fetchStatic = async (): Promise<{ resources?: any[]; deletedIds?: string[] } | null> => {
    try {
      const staticRes = await fetch(
        isStaticHost ? resolveAssetUrl('education_resources.json') : `${resolveAssetUrl('education_resources.json')}?t=${Date.now()}`,
        isStaticHost ? { cache: 'default' } : {
          cache: 'no-store',
          headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }
        }
      );
      if (staticRes.ok) {
        const staticData = await staticRes.json();
        let deleted: string[] = [];
        try {
          const delRes = await fetch(
            isStaticHost ? resolveAssetUrl('deleted_resource_ids.json') : `${resolveAssetUrl('deleted_resource_ids.json')}?t=${Date.now()}`,
            isStaticHost ? { cache: 'default' } : { cache: 'no-store' }
          );
          if (delRes.ok) {
            const delData = await delRes.json();
            if (Array.isArray(delData)) deleted = delData;
          }
        } catch {}
        return { resources: staticData, deletedIds: deleted };
      }
    } catch (e) {}
    return null;
  };

  let apiValue: { resources: any[]; deletedIds?: string[] } | null = null;
  let staticValue: { resources?: any[]; deletedIds?: string[] } | null = null;
  let cloudFallback: { resources: CloudResourceRecord[]; deletedIds: string[]; unchanged?: boolean } | null = null;

  if (!isStaticHost) {
    apiValue = await withTimeout(fetchApi(), forceCloud ? 10000 : 5000, null);
  }
  const apiHasResources = Boolean(
    apiValue &&
    Array.isArray(apiValue.resources) &&
    apiValue.resources.length > 0
  );

  // On Express hosts where API already served the catalog, also check Firestore when user explicitly forces sync
  if (isStaticHost || !apiHasResources || forceCloud) {
    const [statRes, cloudRes] = await Promise.all([
      apiHasResources ? Promise.resolve(null) : withTimeout(fetchStatic(), 4500, null),
      withTimeout(fetchCloud(), 10500, null)
    ]);
    staticValue = statRes;
    cloudFallback = cloudRes;
    if (cloudRes?.unchanged) {
      cloudUnchanged = true;
    }
  }

  const protectedSet = new Set<string>(PROTECTED_RESOURCE_IDS);

  // Merge results
  const addResources = (list: any[], dels: string[] = []) => {
    if (Array.isArray(dels)) {
      dels.forEach(d => {
        if (d && !protectedSet.has(d)) {
          combinedDeleted.add(d);
        }
      });
    }
    if (Array.isArray(list)) {
      list.forEach(item => {
        const sanitized = sanitizeResource(item);
        if (sanitized && sanitized.id && (!combinedDeleted.has(sanitized.id) || protectedSet.has(sanitized.id))) {
          const existing = mergedMap.get(sanitized.id);
          if (!existing) {
            mergedMap.set(sanitized.id, sanitized);
          } else {
            const existingImages = Array.isArray(existing.images) ? existing.images : [];
            const sanitizedImages = Array.isArray(sanitized.images) ? sanitized.images : [];
            const existingDurable = existingImages.filter((u: any) => isDurableClinicalImageUrl(u));
            const sanitizedDurable = sanitizedImages.filter((u: any) => isDurableClinicalImageUrl(u));
            const resolvedImages = (existingDurable.length > 0 && existingDurable.length >= sanitizedDurable.length)
              ? existingDurable
              : (sanitizedDurable.length > 0
                  ? sanitizedDurable
                  : (existingImages.length >= sanitizedImages.length ? existingImages : sanitizedImages));

            const existingCaptions = Array.isArray(existing.imageCaptions) ? existing.imageCaptions : [];
            const sanitizedCaptions = Array.isArray(sanitized.imageCaptions) ? sanitized.imageCaptions : [];
            const resolvedCaptions = existingCaptions.length >= sanitizedCaptions.length ? existingCaptions : sanitizedCaptions;

            const existingTs = existing.updatedAt ? Date.parse(existing.updatedAt) || 0 : 0;
            const sanitizedTs = sanitized.updatedAt ? Date.parse(sanitized.updatedAt) || 0 : 0;

            const hasValidMergedMedia = Boolean(
              resolvedImages.length > 0 ||
              isDurableClinicalImageUrl(existing.url) ||
              isDurableClinicalImageUrl(sanitized.url) ||
              existing.cloudImageData ||
              sanitized.cloudImageData
            );
            const resolvedPhotoDeleted = sanitizedTs > existingTs
              ? Boolean(sanitized.photoDeleted)
              : (existingTs > sanitizedTs
                  ? Boolean(existing.photoDeleted)
                  : Boolean(existing.photoDeleted || sanitized.photoDeleted));

            if (resolvedPhotoDeleted) {
              mergedMap.set(sanitized.id, {
                ...(sanitizedTs > existingTs ? { ...existing, ...sanitized } : { ...sanitized, ...existing }),
                url: '',
                images: [],
                imagesData: [],
                imageCaptions: [],
                fileDataUrl: '',
                cloudImageData: '',
                isCarousel: false,
                hasCarouselSlides: false,
                carouselSlidesCount: 0,
                hasMediaChunks: false,
                photoDeleted: true
              });
              return;
            }

            const incomingIsNewer = sanitizedTs > existingTs && (hasValidMergedMedia || Boolean(sanitized.photoDeleted));

            const winner = incomingIsNewer ? sanitized : existing;
            const fallback = incomingIsNewer ? existing : sanitized;

            const winnerReplacedPhoto = Boolean(incomingIsNewer && (sanitized.replaceImages || (sanitized.url && existing.url && sanitized.url !== existing.url)));
            const preferredImages = incomingIsNewer
              ? (sanitizedDurable.length > 0 ? sanitizedDurable : (sanitizedImages.length > 0 ? sanitizedImages : (sanitized.cloudImageData && !sanitized.isCarousel ? [] : resolvedImages)))
              : resolvedImages;

            const resolvedCloudImageData = winner.cloudImageData || (winnerReplacedPhoto ? '' : (fallback.cloudImageData || ''));
            const winnerCaptions = (incomingIsNewer && sanitized.isCarousel === false)
              ? []
              : resolvedCaptions;

            const resolvedUrl = incomingIsNewer
              ? (isDurableClinicalImageUrl(sanitized.url) ? sanitized.url
                : (typeof sanitized.url === 'string' && sanitized.url.startsWith('https://')) ? sanitized.url
                : (preferredImages.length > 0 && isDurableClinicalImageUrl(preferredImages[0])) ? preferredImages[0]
                : (resolvedCloudImageData || (isDurableClinicalImageUrl(existing.url) ? existing.url : (sanitized.url || existing.url || ''))))
              : (() => {
                if (isDurableClinicalImageUrl(existing.url)) return existing.url;
                if (typeof existing.url === 'string' && existing.url.startsWith('https://')) return existing.url;
                if (isDurableClinicalImageUrl(sanitized.url)) return sanitized.url;
                if (typeof sanitized.url === 'string' && sanitized.url.startsWith('https://')) return sanitized.url;
                if (resolvedImages.length > 0 && isDurableClinicalImageUrl(resolvedImages[0])) return resolvedImages[0];
                return resolvedCloudImageData || sanitized.url || existing.url || (resolvedImages[0] || '');
              })();

            mergedMap.set(sanitized.id, {
              ...fallback,
              ...winner,
              url: resolvedUrl,
              images: preferredImages,
              imagesData: (winner.imagesData && winner.imagesData.length > 0) ? winner.imagesData : (winner.isCarousel === false && (winner.cloudImageData || winnerReplacedPhoto) ? [] : fallback.imagesData),
              imageCaptions: winnerCaptions.length > 0 ? winnerCaptions : undefined,
              isCarousel: Boolean(preferredImages.length > 1 || (incomingIsNewer ? sanitized.isCarousel : (sanitized.isCarousel || existing.isCarousel))),
              hasCarouselSlides: incomingIsNewer
                ? Boolean(sanitized.hasCarouselSlides || preferredImages.length > 1)
                : Boolean(sanitized.hasCarouselSlides || existing.hasCarouselSlides || preferredImages.length > 1),
              fileDataUrl: winner.fileDataUrl || (winnerReplacedPhoto ? '' : fallback.fileDataUrl),
              ...(resolvedCloudImageData ? { cloudImageData: resolvedCloudImageData } : {}),
              photoDeleted: false
            });
          }
        }
      });
    }
  };

  if (apiValue && Array.isArray(apiValue.resources)) {
    addResources(apiValue.resources, apiValue.deletedIds || []);
  }
  if (cloudFallback && Array.isArray(cloudFallback.resources)) {
    addResources(cloudFallback.resources, cloudFallback.deletedIds || []);
  }
  if (staticValue && Array.isArray(staticValue.resources)) {
    addResources(staticValue.resources, staticValue.deletedIds || []);
  }

  const finalResources = Array.from(mergedMap.values()).filter(r => !combinedDeleted.has(r.id) || protectedSet.has(r.id));
  return { 
    resources: finalResources, 
    deletedIds: Array.from(combinedDeleted).filter(id => !protectedSet.has(id)),
    unchanged: cloudUnchanged && !apiHasResources
  };
}

let lastSyncTimestamp = 0;

/**
 * Full bidirectional synchronization with the server:
 * 1. Reads local stored resources from IndexedDB & LocalStorage
 * 2. Fetches authoritative cloud resources via lightweight API (with static/cloud fallbacks)
 * 3. Merges them with baseline and remoteDeletedIds filters
 * 4. Pushes any local custom resources to server automatically (Admin ONLY, never when unchanged)
 * 5. Persists merged result to IndexedDB & LocalStorage
 * 6. Broadcasts global update event
 */
export async function syncEducationResourcesWithServer(isAdmin: boolean = false, force: boolean = false): Promise<any[]> {
  const now = Date.now();
  if (!force && now - lastSyncTimestamp < 60000) {
    return loadStoredResources();
  }
  lastSyncTimestamp = now;

  try {
    const local = await loadStoredResources();
    const { resources: serverResources, deletedIds: remoteDeletedIds, unchanged } = await fetchServerResources(force);

    if (remoteDeletedIds.length > 0) {
      for (const did of remoteDeletedIds) {
        markResourceAsDeleted(did);
      }
    }

    // Merge baseline, local, and server
    const merged = mergeResources(INITIAL_RESOURCES, local, serverResources, remoteDeletedIds);

    // Push any local custom resources that are pending upload ONLY when Admin and catalog actually fetched
    const deletedIds = getDeletedResourceIds();
    const serverMap = new Map(serverResources.map(s => [s.id, s]));
    const builtinIds = new Set(INITIAL_RESOURCES.map(b => b.id));
    
    const localToPush = (!unchanged && serverResources.length > 0)
      ? merged.filter(m => {
          if (!m || !m.id || deletedIds.includes(m.id)) return false;
          const isCustomItem = Boolean(m.isCustom || m.isCommunity || !builtinIds.has(m.id));
          if (!isCustomItem) return false;
          const srv = serverMap.get(m.id);
          if (!srv) return Boolean(m.pendingUpload); // Only push offline pending uploads if missing remotely
          const srvTime = srv.updatedAt ? new Date(srv.updatedAt).getTime() : 0;
          const locTime = m.updatedAt ? new Date(m.updatedAt).getTime() : 0;
          return locTime > srvTime + 5000;
        })
      : [];

    if (isAdmin && localToPush.length > 0) {
      const unsyncedCloudItems: any[] = [];
      const isStaticHost = isStaticHostingEnvironment();
      for (const singleItem of localToPush) {
        let itemCloudSynced = false;
        if (!isStaticHost) {
          try {
            const itemPayload = { ...singleItem };
            delete itemPayload.pendingUpload;
            const pushRes = await fetch('/api/education/resources', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-author-pin': '2534',
                'x-client-app': 'anestesiapro'
              },
              body: JSON.stringify({
                resources: [itemPayload],
                isSync: true
              })
            });
            if (pushRes.ok) {
              singleItem.pendingUpload = false;
              const pushData = await pushRes.json().catch(() => null);
              itemCloudSynced = Boolean(pushData?.cloudSynced);
            }
          } catch (pushErr) {
            console.warn('[EducationStorage] Auto background sync push notice for item:', singleItem.id, pushErr);
          }
        }
        if (!itemCloudSynced) {
          unsyncedCloudItems.push(singleItem);
        }
      }

      if (unsyncedCloudItems.length > 0) {
        try {
          batchSaveCloudResources(unsyncedCloudItems);
        } catch (cloudBatchErr) {
          console.warn('[EducationStorage] Cloud Firestore batch save error:', cloudBatchErr);
        }
      }
    }

    // Persist locally in IndexedDB and LocalStorage (also purges tombstones)
    await persistResources(merged);

    // Notify components
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('anestesiapro_education_synced', { detail: merged }));
    }

    return merged;
  } catch (err) {
    console.error('[EducationStorage] Sync error, returning local resources:', err);
    return loadStoredResources();
  }
}
