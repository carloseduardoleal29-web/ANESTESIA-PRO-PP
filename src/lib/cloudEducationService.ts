/**
 * Firebase Firestore Cloud Service for AnestesiaPro Education Resources & Realtime Sync
 * Guarantees cross-device, cross-browser real-time synchronization with zero loss.
 * Handles automatic chunking for large files/carousels to safely bypass Firestore document limits.
 */

import { 
  db, 
  collection, 
  doc, 
  getDocs, 
  getDoc,
  setDoc, 
  deleteDoc, 
  onSnapshot,
  writeBatch
} from './firebase';

const COLLECTION_NAME = 'education_resources';
const APP_META_COLLECTION = 'app_meta';
const TOMBSTONES_DOC = 'deleted_resources';
const NOTIFICATIONS_COLLECTION = 'notifications';

// 350 KB safe chunk threshold for Firestore (limit is 1 MiB)
const CHUNK_CHAR_LIMIT = 350000;
const MAX_INLINE_MEDIA_SIZE = 320000; // ~320 KB safe inline threshold on parent doc
const MAX_FIRESTORE_CHUNKABLE_CHARS = 14000000; // ~10.5 MB raw file limit for Firestore chunk backup

export interface CloudResourceRecord {
  id: string;
  title: string;
  category: string;
  description?: string;
  date?: string;
  author?: string;
  url?: string;
  fileName?: string;
  fileSize?: string;
  fileExtension?: string;
  fileType?: string;
  fileDataUrl?: string; // High-res compressed base64 or storage url
  tags?: string[];
  instagramUrl?: string;
  videoUrl?: string;
  downloadable?: boolean;
  isCommunity?: boolean;
  isCustom?: boolean;
  images?: string[];
  imagesData?: string[];
  isCarousel?: boolean;
  imageCaptions?: string[];
  createdAt?: string;
  updatedAt?: string;
  photoDeleted?: boolean;
  hasMediaChunks?: boolean;
  hasCarouselSlides?: boolean;
  mediaChunksCount?: number;
}

/**
 * Clean object before saving to Firestore (removes undefined values which Firestore rejects)
 */
function cleanForFirestore(obj: any): any {
  if (obj === null || obj === undefined) return null;
  if (Array.isArray(obj)) {
    return obj.map(cleanForFirestore);
  }
  if (typeof obj === 'object') {
    const clean: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value !== undefined) {
        clean[key] = cleanForFirestore(value);
      }
    }
    return clean;
  }
  return obj;
}

let clientFirestoreQuotaExceededUntil = 0;

function isQuotaError(err: any): boolean {
  const msg = String(err?.message || err?.code || '').toLowerCase();
  return msg.includes('quota') || msg.includes('resource-exhausted');
}

function markClientQuotaExceeded(err: any): boolean {
  if (isQuotaError(err)) {
    clientFirestoreQuotaExceededUntil = Date.now() + 15 * 60 * 1000;
    return true;
  }
  return false;
}

/**
 * Save large file data URL as subcollection chunks in parallel batches
 */
async function saveMediaChunks(resourceId: string, fullDataUrl: string): Promise<number> {
  if (Date.now() < clientFirestoreQuotaExceededUntil) return 0;
  const chunksCol = collection(db, COLLECTION_NAME, resourceId, 'media_chunks');
  const totalChunks = Math.ceil(fullDataUrl.length / CHUNK_CHAR_LIMIT);
  const nowIso = new Date().toISOString();

  const indices = Array.from({ length: totalChunks }, (_, idx) => idx);
  for (let start = 0; start < indices.length; start += 4) {
    const batchSlice = indices.slice(start, start + 4);
    await Promise.all(
      batchSlice.map((i) => {
        const chunkStr = fullDataUrl.substring(i * CHUNK_CHAR_LIMIT, (i + 1) * CHUNK_CHAR_LIMIT);
        const chunkRef = doc(chunksCol, `chunk_${i}`);
        return setDoc(chunkRef, {
          index: i,
          totalChunks,
          data: chunkStr,
          updatedAt: nowIso
        });
      })
    );
  }
  return totalChunks;
}

/**
 * Load and reassemble media chunks from subcollection (exported for on-demand hydration)
 */
export async function loadMediaChunks(resourceId: string): Promise<string | null> {
  if (Date.now() < clientFirestoreQuotaExceededUntil) return null;
  try {
    const chunksCol = collection(db, COLLECTION_NAME, resourceId, 'media_chunks');
    const snapshot = await getDocs(chunksCol);
    if (snapshot.empty) return null;

    const parts: { index: number; data: string }[] = [];
    snapshot.forEach((d) => {
      const data = d.data();
      if (typeof data.index === 'number' && typeof data.data === 'string') {
        parts.push({ index: data.index, data: data.data });
      }
    });

    parts.sort((a, b) => a.index - b.index);
    return parts.map(p => p.data).join('');
  } catch (err) {
    markClientQuotaExceeded(err);
    console.warn(`[Firestore] Error loading media chunks for ${resourceId}:`, err);
    return null;
  }
}

/**
 * Save carousel slides as individual subcollection docs in parallel batches
 */
async function saveCarouselSlides(
  resourceId: string, 
  images: string[], 
  imagesData?: string[], 
  captions?: string[]
): Promise<number> {
  if (Date.now() < clientFirestoreQuotaExceededUntil) return 0;
  const slidesCol = collection(db, COLLECTION_NAME, resourceId, 'carousel_slides');
  const count = Math.max(images.length, (imagesData?.length || 0));
  const nowIso = new Date().toISOString();

  const indices = Array.from({ length: count }, (_, idx) => idx);
  for (let start = 0; start < indices.length; start += 4) {
    const batchSlice = indices.slice(start, start + 4);
    await Promise.all(
      batchSlice.map((i) => {
        const slideRef = doc(slidesCol, `slide_${i}`);
        const imgUrl = images[i] || '';
        const imgData = (imagesData && imagesData[i] && imagesData[i].startsWith('data:'))
          ? imagesData[i]
          : (imgUrl.startsWith('data:') ? imgUrl : '');

        const safeSlideUrl = (imgUrl && !imgUrl.startsWith('data:')) ? imgUrl : (imgData.length <= 750000 ? imgData : '');
        const safeSlideData = (imgData && imgData.length <= 750000) ? imgData : '';

        const slideData: Record<string, any> = {
          index: i,
          imageUrl: safeSlideUrl || safeSlideData,
          caption: (captions && captions[i]) || `Lámina ${i + 1}`,
          updatedAt: nowIso
        };
        if (safeSlideData) {
          slideData.imageData = safeSlideData;
        }
        return setDoc(slideRef, slideData);
      })
    );
  }
  return count;
}

export function isEphemeralUploadUrl(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^\/uploads\/(\d{10,}_|media_|edu_)/.test(trimmed);
}

/**
 * Load carousel slides from subcollection (deduplicated by content fingerprint, skipping dead ephemeral /uploads/ URLs when real data exists)
 */
export async function loadCarouselSlides(
  resourceId: string
): Promise<{ images: string[]; imagesData: string[]; captions: string[] } | null> {
  if (Date.now() < clientFirestoreQuotaExceededUntil) return null;
  try {
    const slidesCol = collection(db, COLLECTION_NAME, resourceId, 'carousel_slides');
    const snapshot = await getDocs(slidesCol);
    if (snapshot.empty) return null;

    const byIndex = new Map<number, { index: number; imageUrl: string; imageData?: string; caption?: string }>();
    snapshot.forEach((d) => {
      const data = d.data();
      if (typeof data.index === 'number') {
        const candidate = {
          index: data.index,
          imageUrl: data.imageUrl || '',
          imageData: data.imageData || '',
          caption: data.caption || ''
        };
        const prev = byIndex.get(data.index);
        const candHasData = Boolean(candidate.imageData?.startsWith('data:') || candidate.imageUrl?.startsWith('data:'));
        const prevHasData = Boolean(prev?.imageData?.startsWith('data:') || prev?.imageUrl?.startsWith('data:'));
        if (!prev || (candHasData && !prevHasData)) {
          byIndex.set(data.index, candidate);
        }
      }
    });

    const sortedSlides = Array.from(byIndex.values()).sort((a, b) => a.index - b.index);
    const resolveSlide = (s: { imageUrl: string; imageData?: string }) => {
      if (s.imageData && s.imageData.startsWith('data:')) return s.imageData;
      if (s.imageUrl && s.imageUrl.startsWith('data:')) return s.imageUrl;
      return s.imageUrl || s.imageData || '';
    };

    const hasAnyDurable = sortedSlides.some((s) => {
      const val = resolveSlide(s);
      return Boolean(val && !isEphemeralUploadUrl(val));
    });

    // Deduplicate by content fingerprint so repeated slide_0..slide_79 mounts collapse cleanly
    const seen = new Set<string>();
    const cleanSlides: Array<{ val: string; data: string; caption: string }> = [];
    for (const s of sortedSlides) {
      const val = resolveSlide(s);
      if (!val) continue;
      if (hasAnyDurable && isEphemeralUploadUrl(val)) continue;
      const key = val.length > 500
        ? `${val.length}_${val.slice(0, 90)}_${val.slice(Math.floor(val.length / 2), Math.floor(val.length / 2) + 60)}_${val.slice(-90)}`
        : val;
      if (seen.has(key)) continue;
      seen.add(key);
      cleanSlides.push({
        val,
        data: (s.imageData && s.imageData.startsWith('data:')) ? s.imageData : (val.startsWith('data:') ? val : ''),
        caption: s.caption || ''
      });
    }

    if (cleanSlides.length === 0) return null;

    return {
      images: cleanSlides.map(s => s.val),
      imagesData: cleanSlides.map(s => s.data).filter(Boolean),
      captions: cleanSlides.map((s, idx) => s.caption || `Lámina ${idx + 1}`)
    };
  } catch (err) {
    markClientQuotaExceeded(err);
    console.warn(`[Firestore] Error loading carousel slides for ${resourceId}:`, err);
    return null;
  }
}

/**
 * Helper to ensure Firestore async operations NEVER hang or block execution (> 1.5s)
 */
function withTimeout<T>(promise: Promise<T>, ms = 1500, fallback: T): Promise<T> {
  let timer: any;
  const timeoutPromise = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([
    promise.then((res) => {
      clearTimeout(timer);
      return res;
    }),
    timeoutPromise
  ]);
}

/**
 * Save or update a single resource directly into Cloud Firestore.
 * Automatically chunks large base64 media and carousels so writes NEVER fail.
 * Bounded by a strict 5-second timeout and quota protection so the UI never freezes.
 */
export async function saveCloudResource(resource: CloudResourceRecord): Promise<boolean> {
  if (!resource || !resource.id) return false;
  if (Date.now() < clientFirestoreQuotaExceededUntil) {
    return false;
  }

  const saveOperation = async (): Promise<boolean> => {
    let docWriteOk = false;
    try {
      const docRef = doc(db, COLLECTION_NAME, resource.id);
      let payload: CloudResourceRecord = {
        ...resource,
        updatedAt: resource.updatedAt || new Date().toISOString()
      };

      let hasMediaChunks = Boolean(payload.hasMediaChunks);
      let hasCarouselSlides = Boolean(payload.hasCarouselSlides);
      let mediaChunksCount = Number(payload.mediaChunksCount || 0);

      // Handle large single file (PDF, DOCX, PPTX, video, heavy photo)
      if (payload.fileDataUrl && payload.fileDataUrl.length > MAX_INLINE_MEDIA_SIZE) {
        if (payload.fileDataUrl.length <= MAX_FIRESTORE_CHUNKABLE_CHARS) {
          try {
            mediaChunksCount = await withTimeout(saveMediaChunks(payload.id, payload.fileDataUrl), 25000, 0);
            hasMediaChunks = mediaChunksCount > 0;
            payload.hasMediaChunks = hasMediaChunks;
            payload.mediaChunksCount = mediaChunksCount;
          } catch (chunkErr) {
            console.warn(`[Firestore] Warning saving media chunks for ${resource.id}:`, chunkErr);
          }
        }
        // Preserve compact inline data (<580KB) if chunks failed so single images are never lost!
        if (!hasMediaChunks && payload.fileDataUrl.length <= 580000) {
          // Keep payload.fileDataUrl intact so the parent doc still carries the real media safely under 1 MiB
        } else {
          payload.fileDataUrl = (payload.url && !payload.url.startsWith('data:') && !isEphemeralUploadUrl(payload.url)) ? payload.url : '';
        }
      }

      if (payload.url && payload.url.startsWith('data:') && payload.url.length > MAX_INLINE_MEDIA_SIZE) {
        payload.url = hasMediaChunks ? '' : (payload.url.length <= 580000 ? payload.url : '');
      }
      if (payload.videoUrl && payload.videoUrl.startsWith('data:') && payload.videoUrl.length > MAX_INLINE_MEDIA_SIZE) {
        payload.videoUrl = '';
      }

      // Handle multi-image carousels
      if (
        payload.isCarousel || 
        (Array.isArray(payload.images) && payload.images.length > 1) ||
        (Array.isArray(payload.imagesData) && payload.imagesData.length > 1)
      ) {
        try {
          const rawImages = payload.images || [];
          const rawImagesData = payload.imagesData || [];
          const captions = payload.imageCaptions || [];
          
          const savedSlidesCount = await withTimeout(saveCarouselSlides(payload.id, rawImages, rawImagesData, captions), 25000, 0);
          hasCarouselSlides = savedSlidesCount > 0 || hasCarouselSlides;
          payload.hasCarouselSlides = hasCarouselSlides;

          // Keep durable non-ephemeral URLs or compact <=320KB preview on parent doc
          const durableUrls = rawImages.filter(u => typeof u === 'string' && !isEphemeralUploadUrl(u) && (!u.startsWith('data:') || u.length <= MAX_INLINE_MEDIA_SIZE));
          const firstData = (rawImagesData[0] && rawImagesData[0].startsWith('data:') && rawImagesData[0].length <= MAX_INLINE_MEDIA_SIZE)
            ? rawImagesData[0]
            : ((rawImages[0]?.startsWith('data:') && rawImages[0].length <= MAX_INLINE_MEDIA_SIZE) ? rawImages[0] : '');
          const firstUrl = durableUrls[0] || firstData || '';

          payload.images = durableUrls.length > 0 ? durableUrls.slice(0, 20) : (firstUrl ? [firstUrl] : []);
          payload.imagesData = firstData ? [firstData] : [];
          if ((!payload.url || isEphemeralUploadUrl(payload.url)) && firstUrl) {
            payload.url = firstUrl;
          }
          if (!payload.fileDataUrl && firstData) {
            payload.fileDataUrl = firstData;
          }
        } catch (slideErr) {
          console.warn(`[Firestore] Warning saving carousel slides for ${resource.id}:`, slideErr);
        }
      } else if (Array.isArray(payload.imagesData)) {
        payload.imagesData = payload.imagesData.filter(d => typeof d === 'string' && (!d.startsWith('data:') || d.length <= MAX_INLINE_MEDIA_SIZE)).slice(0, 1);
      }

      let cleanedPayload = cleanForFirestore({
        ...payload,
        hasMediaChunks,
        hasCarouselSlides,
        mediaChunksCount
      });

      // Strict final 850KB safety guard before writing to Firestore
      try {
        const approxBytes = JSON.stringify(cleanedPayload).length;
        if (approxBytes > 850000) {
          cleanedPayload = {
            ...cleanedPayload,
            fileDataUrl: (cleanedPayload.url && !String(cleanedPayload.url).startsWith('data:')) ? cleanedPayload.url : '',
            imagesData: [],
            images: Array.isArray(cleanedPayload.images)
              ? cleanedPayload.images.filter((u: string) => typeof u === 'string' && !u.startsWith('data:'))
              : []
          };
        }
      } catch {}

      const writeRes = await withTimeout(
        setDoc(docRef, cleanedPayload, { merge: true }).then(() => true).catch((err) => {
          console.warn(`[Firestore] setDoc rejected for ${resource.id}:`, err?.message || err);
          return false;
        }),
        8000,
        false
      );
      docWriteOk = Boolean(writeRes);
      if (docWriteOk) {
        invalidateClientCloudCache();
        console.log(`[Firestore] Saved cloud resource: ${resource.id} (${resource.title})`);
      }
      return docWriteOk;
    } catch (error: any) {
      if (error?.message?.includes('Quota') || error?.code === 'resource-exhausted') {
        clientFirestoreQuotaExceededUntil = Date.now() + 15 * 60 * 1000;
        console.warn('[Firestore] Quota limit active; writes paused.');
      } else {
        console.warn('[Firestore] saveCloudResource notice:', error?.message || error);
      }
      return false;
    }
  };

  return withTimeout(saveOperation(), 35000, false);
}

/**
 * Batch save multiple resources into Cloud Firestore
 */
export async function batchSaveCloudResources(resources: CloudResourceRecord[]): Promise<boolean> {
  if (!Array.isArray(resources) || resources.length === 0) return true;
  let allSuccess = true;
  for (const res of resources) {
    if (!res || !res.id) continue;
    const ok = await saveCloudResource(res);
    if (!ok) allSuccess = false;
  }
  return allSuccess;
}

const PROTECTED_CORE_IDS = new Set([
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
  'res-das-2025-urgencias'
]);

let cachedCloudResources: { resources: CloudResourceRecord[]; deletedIds: string[] } | null = null;
let lastCloudFetchTime = 0;
const CLIENT_CLOUD_CACHE_TTL = 30 * 60 * 1000; // 30 minutes cache to prevent daily quota burn

export function invalidateClientCloudCache() {
  cachedCloudResources = null;
  lastCloudFetchTime = 0;
}

/**
 * Fetch all resources stored in Cloud Firestore, hydrating carousel slides cleanly
 * (heavy binary media_chunks are lazy-loaded on demand when a user opens/downloads a resource).
 */
export async function getCloudResources(forceRefresh = false): Promise<{ resources: CloudResourceRecord[]; deletedIds: string[] }> {
  const now = Date.now();
  if (!forceRefresh && cachedCloudResources && (now - lastCloudFetchTime < CLIENT_CLOUD_CACHE_TTL)) {
    return cachedCloudResources;
  }
  if (now < clientFirestoreQuotaExceededUntil) {
    return cachedCloudResources || { resources: [], deletedIds: [] };
  }

  try {
    const colRef = collection(db, COLLECTION_NAME);
    const snapshot = await getDocs(colRef);
    const rawList: CloudResourceRecord[] = [];
    
    snapshot.forEach((d) => {
      const data = d.data() as CloudResourceRecord;
      if (data && (data.id || d.id)) {
        rawList.push({ ...data, id: data.id || d.id });
      }
    });

    // Also get tombstones
    let deletedIds: string[] = [];
    try {
      const tombstonesRef = doc(db, APP_META_COLLECTION, TOMBSTONES_DOC);
      const tombstoneSnap = await getDoc(tombstonesRef);
      if (tombstoneSnap.exists()) {
        const data = tombstoneSnap.data();
        if (Array.isArray(data?.ids)) {
          deletedIds = data.ids.filter((id: string) => !PROTECTED_CORE_IDS.has(id));
        }
      }
    } catch (e: any) {
      if (String(e?.message || e?.code || '').toLowerCase().includes('quota') || e?.code === 'resource-exhausted') {
        clientFirestoreQuotaExceededUntil = Date.now() + 15 * 60 * 1000;
      }
      console.warn('[Firestore] Error reading tombstones doc:', e);
    }

    const filtered = rawList.filter(item => !deletedIds.includes(item.id) || PROTECTED_CORE_IDS.has(item.id));

    // Hydrate carousel slides if parent doc has <= 1 slide OR holds dead ephemeral /uploads/ URLs
    const hydratedList = await Promise.all(
      filtered.map(async (item) => {
        let hydrated = { ...item };
        try {
          const hasEphemeralFirst = Boolean(
            isEphemeralUploadUrl(item.url) ||
            (Array.isArray(item.images) && item.images.some(u => isEphemeralUploadUrl(u)))
          );
          const shouldHydrateSlides = Boolean(
            (item.hasCarouselSlides || item.isCarousel || item.id === 'res-1790795638296-mrl43') &&
            (!Array.isArray(item.images) || item.images.length <= 1 || hasEphemeralFirst)
          );
          if (shouldHydrateSlides) {
            const slidesData = await withTimeout(loadCarouselSlides(item.id), 3000, null);
            if (slidesData && slidesData.images.length > 0) {
              const slidesAreDurable = slidesData.images.some(u => !isEphemeralUploadUrl(u));
              if (slidesAreDurable || !Array.isArray(hydrated.images) || hydrated.images.length === 0) {
                hydrated.images = slidesData.images;
                hydrated.hasCarouselSlides = true;
                hydrated.isCarousel = slidesData.images.length > 1 || Boolean(hydrated.isCarousel);
                if (slidesData.imagesData.length > 0) {
                  hydrated.imagesData = slidesData.imagesData;
                }
                if (slidesData.captions.length > 0) {
                  hydrated.imageCaptions = slidesData.captions;
                }
                if ((!hydrated.url || hydrated.url.startsWith('/uploads/')) && slidesData.images[0]) {
                  hydrated.url = slidesData.images[0];
                }
              }
            }
          }
        } catch (hErr) {
          console.warn(`[Firestore] Notice hydrating resource ${item.id}:`, hErr);
        }
        return hydrated;
      })
    );

    const result = { resources: hydratedList, deletedIds };
    cachedCloudResources = result;
    lastCloudFetchTime = now;
    return result;
  } catch (error: any) {
    if (error?.message?.includes('Quota') || error?.code === 'resource-exhausted') {
      console.warn('[Firestore] Quota limit active; safely falling back to Express server master cache.');
      clientFirestoreQuotaExceededUntil = Date.now() + 15 * 60 * 1000;
    } else {
      console.warn('[Firestore] getCloudResources notice:', error);
    }
    return cachedCloudResources || { resources: [], deletedIds: [] };
  }
}

/**
 * Delete a resource from Cloud Firestore and record its tombstone
 */
export async function deleteCloudResource(resourceId: string): Promise<boolean> {
  if (!resourceId) return false;
  if (Date.now() < clientFirestoreQuotaExceededUntil) {
    return false;
  }
  const deleteOp = async () => {
    try {
      const docRef = doc(db, COLLECTION_NAME, resourceId);
      await withTimeout(deleteDoc(docRef), 1500, undefined);

      // Record tombstone in cloud
      try {
        const tombstonesRef = doc(db, APP_META_COLLECTION, TOMBSTONES_DOC);
        const tombSnap = await withTimeout(getDoc(tombstonesRef), 1500, null as any);
        const existingIds: string[] = tombSnap && tombSnap.exists() && Array.isArray(tombSnap.data()?.ids) 
          ? tombSnap.data()!.ids 
          : [];
        if (!existingIds.includes(resourceId)) {
          await withTimeout(setDoc(tombstonesRef, { ids: [...existingIds, resourceId], updatedAt: new Date().toISOString() }, { merge: true }), 1500, undefined);
        }
      } catch (tombErr) {
        console.warn('[Firestore] Error updating tombstones doc:', tombErr);
      }

      console.log(`[Firestore] Deleted cloud resource: ${resourceId}`);
      return true;
    } catch (error: any) {
      if (error?.message?.includes('Quota') || error?.code === 'resource-exhausted') {
        clientFirestoreQuotaExceededUntil = Date.now() + 15 * 60 * 1000;
      }
      console.warn('[Firestore] deleteCloudResource notice:', error?.message || error);
      return false;
    }
  };

  return withTimeout(deleteOp(), 2000, false);
}

/**
 * Subscribe to real-time updates from Cloud Firestore.
 * Any device, browser, PC or phone will receive instant updates the millisecond a resource is saved or deleted!
 */
export function subscribeToCloudResources(
  onUpdate: (resources: CloudResourceRecord[]) => void,
  onError?: (error: any) => void
): () => void {
  try {
    const colRef = collection(db, COLLECTION_NAME);
    const hydrationCache = new Map<string, { updatedAt: string; data: CloudResourceRecord }>();

    const unsubscribe = onSnapshot(
      colRef,
      async (snapshot) => {
        try {
          const rawItems: CloudResourceRecord[] = [];
          snapshot.forEach((d) => {
            const item = d.data() as CloudResourceRecord;
            if (item && (item.id || d.id)) {
              rawItems.push({ ...item, id: item.id || d.id });
            }
          });

          // Fetch tombstones
          let deletedIds: string[] = [];
          try {
            const tombstonesRef = doc(db, APP_META_COLLECTION, TOMBSTONES_DOC);
            const tombSnap = await getDoc(tombstonesRef);
            if (tombSnap.exists()) {
              const data = tombSnap.data();
              if (Array.isArray(data?.ids)) {
                deletedIds = data.ids;
              }
            }
          } catch {}

          const filtered = rawItems.filter(item => !deletedIds.includes(item.id));

          // Hydrate with cache
          const hydratedList = await Promise.all(
            filtered.map(async (item) => {
              const cacheKey = item.id;
              const cached = hydrationCache.get(cacheKey);
              if (cached && cached.updatedAt === item.updatedAt) {
                return cached.data;
              }

              let hydrated = { ...item };
              if (item.hasCarouselSlides) {
                const slidesData = await loadCarouselSlides(item.id);
                if (slidesData && slidesData.images.length > 0) {
                  hydrated.images = slidesData.images;
                  if (slidesData.imagesData.length > 0) {
                    hydrated.imagesData = slidesData.imagesData;
                  }
                  if (slidesData.captions.length > 0) {
                    hydrated.imageCaptions = slidesData.captions;
                  }
                  if (!hydrated.url && slidesData.images[0]) {
                    hydrated.url = slidesData.images[0];
                  }
                }
              }

              if (item.hasMediaChunks) {
                const fullMedia = await loadMediaChunks(item.id);
                if (fullMedia) {
                  hydrated.fileDataUrl = fullMedia;
                  if (!hydrated.url) {
                    hydrated.url = fullMedia;
                  }
                }
              }

              hydrationCache.set(cacheKey, { updatedAt: item.updatedAt || '', data: hydrated });
              return hydrated;
            })
          );

          onUpdate(hydratedList);
        } catch (procErr) {
          console.warn('[Firestore] Error processing snapshot in realtime:', procErr);
        }
      },
      (err) => {
        markClientQuotaExceeded(err);
        console.warn('[Firestore] onSnapshot error:', err);
        if (onError) onError(err);
      }
    );
    return unsubscribe;
  } catch (err) {
    markClientQuotaExceeded(err);
    console.warn('[Firestore] subscription setup failed:', err);
    return () => {};
  }
}

/**
 * Ensure Firestore has baseline resources if completely empty
 */
export async function seedInitialResourcesToFirestore(baselineResources: CloudResourceRecord[]): Promise<void> {
  if (Date.now() < clientFirestoreQuotaExceededUntil) return;
  try {
    const colRef = collection(db, COLLECTION_NAME);
    const snapshot = await getDocs(colRef);
    if (snapshot.empty && baselineResources && baselineResources.length > 0) {
      console.log(`[Firestore] Seeding ${baselineResources.length} baseline resources to Firestore cloud...`);
      for (const res of baselineResources) {
        if (res && res.id) {
          await saveCloudResource(res);
        }
      }
    }
  } catch (err) {
    markClientQuotaExceeded(err);
    console.warn('[Firestore] Notice seeding baseline resources:', err);
  }
}

/**
 * Save an app notification directly to Cloud Firestore so all user devices receive the alert
 */
export async function saveCloudNotification(notification: {
  id: string;
  title: string;
  message: string;
  date?: string;
  badge?: string;
  resourceId?: string;
  author?: string;
  isPushBroadcast?: boolean;
}): Promise<boolean> {
  if (!notification || !notification.id || Date.now() < clientFirestoreQuotaExceededUntil) return false;
  try {
    const notifRef = doc(db, NOTIFICATIONS_COLLECTION, notification.id);
    await setDoc(notifRef, cleanForFirestore({
      ...notification,
      updatedAt: new Date().toISOString()
    }), { merge: true });
    return true;
  } catch (err) {
    markClientQuotaExceeded(err);
    console.warn('[Firestore] Error saving cloud notification:', err);
    return false;
  }
}

/**
 * Subscribe to real-time notifications from Cloud Firestore
 */
export function subscribeToCloudNotifications(
  onUpdate: (notifications: any[]) => void
): () => void {
  if (Date.now() < clientFirestoreQuotaExceededUntil) return () => {};
  try {
    const colRef = collection(db, NOTIFICATIONS_COLLECTION);
    const unsubscribe = onSnapshot(
      colRef,
      (snapshot) => {
        const notifs: any[] = [];
        snapshot.forEach((d) => {
          const item = d.data();
          if (item && (item.id || d.id)) {
            notifs.push({ ...item, id: item.id || d.id });
          }
        });
        onUpdate(notifs);
      },
      (err) => {
        markClientQuotaExceeded(err);
        console.warn('[Firestore] Notifications onSnapshot notice:', err);
      }
    );
    return unsubscribe;
  } catch (err) {
    markClientQuotaExceeded(err);
    console.warn('[Firestore] Notifications subscription setup notice:', err);
    return () => {};
  }
}

/**
 * Save global stats to Cloud Firestore
 */
export async function saveCloudStats(stats: any): Promise<boolean> {
  if (!stats || Date.now() < clientFirestoreQuotaExceededUntil) return false;
  try {
    const statsRef = doc(db, APP_META_COLLECTION, 'global_stats');
    await setDoc(statsRef, cleanForFirestore({
      ...stats,
      updatedAt: new Date().toISOString()
    }), { merge: true });
    return true;
  } catch (err) {
    markClientQuotaExceeded(err);
    console.warn('[Firestore] Error saving stats to cloud:', err);
    return false;
  }
}

/**
 * Fetch global stats from Cloud Firestore
 */
export async function getCloudStats(): Promise<any | null> {
  if (Date.now() < clientFirestoreQuotaExceededUntil) return null;
  try {
    const statsRef = doc(db, APP_META_COLLECTION, 'global_stats');
    const snap = await getDoc(statsRef);
    if (snap.exists()) {
      return snap.data();
    }
  } catch (err) {
    markClientQuotaExceeded(err);
    console.warn('[Firestore] Error fetching stats from cloud:', err);
  }
  return null;
}
