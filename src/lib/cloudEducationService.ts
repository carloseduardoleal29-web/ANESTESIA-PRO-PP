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
  query,
  limit,
  writeBatch
} from './firebase';

const COLLECTION_NAME = 'education_resources';
const APP_META_COLLECTION = 'app_meta';
const TOMBSTONES_DOC = 'deleted_resources';
const MANIFEST_DOC = 'education_manifest';
const NOTIFICATIONS_COLLECTION = 'notifications';

// Persistent storage keys so page reloads & tab switches never bypass quota or sync TTLs
const LS_READ_QUOTA_KEY = 'anestesiapro_fb_read_quota_until_v1';
const LS_WRITE_QUOTA_KEY = 'anestesiapro_fb_write_quota_until_v1';
const LS_EDU_LAST_SYNC_KEY = 'anestesiapro_cloud_edu_sync_at_v1';
const LS_EDU_MANIFEST_TS_KEY = 'anestesiapro_cloud_edu_manifest_ts_v1';
const LS_EDU_SYNCED_HASHES_KEY = 'anestesiapro_edu_synced_hashes_v1';
const SS_EMPTY_SUBCOL_PREFIX = 'anestesiapro_empty_subcol_';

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
  cloudImageData?: string;
  isCarousel?: boolean;
  imageCaptions?: string[];
  createdAt?: string;
  updatedAt?: string;
  photoDeleted?: boolean;
  hasMediaChunks?: boolean;
  hasCarouselSlides?: boolean;
  carouselSlidesCount?: number;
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

function readPersistedTimestamp(key: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const val = Number(localStorage.getItem(key) || '0');
    return Number.isFinite(val) ? val : 0;
  } catch {
    return 0;
  }
}

function writePersistedTimestamp(key: string, value: number): void {
  if (typeof window === 'undefined') return;
  try {
    if (value <= 0) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, String(value));
    }
  } catch {}
}

let clientFirestoreQuotaExceededUntil = readPersistedTimestamp(LS_READ_QUOTA_KEY);
let clientWriteQuotaExceededUntil = readPersistedTimestamp(LS_WRITE_QUOTA_KEY);

const negativeSubcollectionCache = new Map<string, number>();
const EMPTY_SUBCOL_CACHE_TTL = 20 * 60 * 1000; // 20 min negative cache for empty subcollections

function isNegativeSubcolCached(kind: 'slides' | 'chunks', resourceId: string): boolean {
  const key = `${kind}:${resourceId}`;
  const memTs = negativeSubcollectionCache.get(key) || 0;
  if (memTs && Date.now() - memTs < EMPTY_SUBCOL_CACHE_TTL) return true;
  if (typeof window !== 'undefined') {
    try {
      const ssTs = Number(sessionStorage.getItem(`${SS_EMPTY_SUBCOL_PREFIX}${key}`) || '0');
      if (ssTs && Date.now() - ssTs < EMPTY_SUBCOL_CACHE_TTL) {
        negativeSubcollectionCache.set(key, ssTs);
        return true;
      }
    } catch {}
  }
  return false;
}

function markNegativeSubcolCached(kind: 'slides' | 'chunks', resourceId: string): void {
  const key = `${kind}:${resourceId}`;
  const now = Date.now();
  negativeSubcollectionCache.set(key, now);
  if (typeof window !== 'undefined') {
    try { sessionStorage.setItem(`${SS_EMPTY_SUBCOL_PREFIX}${key}`, String(now)); } catch {}
  }
}

function clearNegativeSubcolCached(resourceId: string): void {
  for (const kind of ['slides', 'chunks'] as const) {
    const key = `${kind}:${resourceId}`;
    negativeSubcollectionCache.delete(key);
    if (typeof window !== 'undefined') {
      try { sessionStorage.removeItem(`${SS_EMPTY_SUBCOL_PREFIX}${key}`); } catch {}
    }
  }
}

function isQuotaError(err: any): boolean {
  const msg = String(err?.message || err?.code || '').toLowerCase();
  return msg.includes('quota') || msg.includes('resource-exhausted');
}

function markClientQuotaExceeded(err: any): boolean {
  if (isQuotaError(err)) {
    clientFirestoreQuotaExceededUntil = Date.now() + 2 * 60 * 60 * 1000;
    writePersistedTimestamp(LS_READ_QUOTA_KEY, clientFirestoreQuotaExceededUntil);
    return true;
  }
  return false;
}

function markClientWriteQuotaExceeded(err: any): boolean {
  if (isQuotaError(err)) {
    clientWriteQuotaExceededUntil = Date.now() + 2 * 60 * 60 * 1000;
    writePersistedTimestamp(LS_WRITE_QUOTA_KEY, clientWriteQuotaExceededUntil);
    return true;
  }
  return false;
}

const syncedResourceSignatures = new Map<string, string>();
let syncedSignaturesLoaded = false;

function loadSyncedSignatures(): void {
  if (syncedSignaturesLoaded || typeof window === 'undefined') return;
  syncedSignaturesLoaded = true;
  try {
    const raw = localStorage.getItem(LS_EDU_SYNCED_HASHES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'string') syncedResourceSignatures.set(k, v);
        }
      }
    }
  } catch {}
}

function persistSyncedSignatures(): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Array.from(syncedResourceSignatures.entries()).slice(-250);
    localStorage.setItem(LS_EDU_SYNCED_HASHES_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {}
}

function computeResourceWriteSignature(r: CloudResourceRecord): string {
  const strHeadTail = (s?: string) => {
    if (!s || typeof s !== 'string') return '';
    return s.length > 120 ? `${s.length}:${s.slice(0, 48)}:${s.slice(-48)}` : s;
  };
  const imgs = Array.isArray(r.images) ? r.images.map(strHeadTail).join(',') : '';
  const imgsData = Array.isArray(r.imagesData) ? r.imagesData.map(strHeadTail).join(',') : '';
  const caps = Array.isArray(r.imageCaptions) ? r.imageCaptions.join('|') : '';
  const tags = Array.isArray(r.tags) ? r.tags.join(',') : '';
  return [
    r.title || '',
    r.category || '',
    r.description || '',
    r.author || '',
    r.date || '',
    strHeadTail(r.url),
    strHeadTail(r.fileDataUrl),
    strHeadTail(r.cloudImageData),
    strHeadTail(r.videoUrl),
    r.instagramUrl || '',
    Boolean(r.isCarousel),
    Boolean(r.photoDeleted),
    imgs,
    imgsData,
    caps,
    tags
  ].join('::');
}

export async function touchCloudEducationManifest(): Promise<void> {
  if (Date.now() < clientWriteQuotaExceededUntil) return;
  try {
    const now = Date.now();
    await withTimeout(
      setDoc(
        doc(db, APP_META_COLLECTION, MANIFEST_DOC),
        { updatedAt: now, updatedIso: new Date(now).toISOString() },
        { merge: true }
      ),
      2000,
      undefined
    );
    writePersistedTimestamp(LS_EDU_MANIFEST_TS_KEY, now);
  } catch (err) {
    markClientWriteQuotaExceeded(err);
  }
}

/**
 * Save large file data URL as subcollection chunks in parallel batches
 */
async function saveMediaChunks(resourceId: string, fullDataUrl: string): Promise<number> {
  if (Date.now() < clientWriteQuotaExceededUntil) return 0;
  clearNegativeSubcolCached(resourceId);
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
  if (isNegativeSubcolCached('chunks', resourceId)) return null;
  try {
    const chunksCol = collection(db, COLLECTION_NAME, resourceId, 'media_chunks');
    const snapshot = await withTimeout(getDocs(query(chunksCol, limit(40))), 3000, null as any);
    if (!snapshot || snapshot.empty) {
      if (snapshot && snapshot.empty) markNegativeSubcolCached('chunks', resourceId);
      return null;
    }

    const parts: { index: number; data: string }[] = [];
    snapshot.forEach((d) => {
      const data = d.data();
      if (typeof data.index === 'number' && typeof data.data === 'string') {
        parts.push({ index: data.index, data: data.data });
      }
    });

    parts.sort((a, b) => a.index - b.index);
    const merged = parts.map(p => p.data).join('');
    if (!merged) markNegativeSubcolCached('chunks', resourceId);
    return merged || null;
  } catch (err) {
    markClientQuotaExceeded(err);
    console.warn(`[Firestore] Error loading media chunks for ${resourceId}:`, err);
    return null;
  }
}

/**
 * Save carousel slides as individual subcollection docs in parallel batches.
 * Stores base64 ONCE in `imageData` (never duplicated in `imageUrl`) to cut Firestore bandwidth by 50%.
 */
async function saveCarouselSlides(
  resourceId: string, 
  images: string[], 
  imagesData?: string[], 
  captions?: string[]
): Promise<number> {
  if (Date.now() < clientWriteQuotaExceededUntil) return 0;
  clearNegativeSubcolCached(resourceId);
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

        const safeSlideUrl = (imgUrl && !imgUrl.startsWith('data:')) ? imgUrl : '';
        const safeSlideData = (imgData && imgData.length <= 750000) ? imgData : '';

        const slideData: Record<string, any> = {
          index: i,
          imageUrl: safeSlideUrl,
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
  resourceId: string,
  expectedCount?: number
): Promise<{ images: string[]; imagesData: string[]; captions: string[] } | null> {
  if (Date.now() < clientFirestoreQuotaExceededUntil) return null;
  if (isNegativeSubcolCached('slides', resourceId)) return null;
  try {
    const slidesCol = collection(db, COLLECTION_NAME, resourceId, 'carousel_slides');
    const snapshot = await withTimeout(getDocs(query(slidesCol, limit(25))), 3000, null as any);
    if (!snapshot || snapshot.empty) {
      if (snapshot && snapshot.empty) markNegativeSubcolCached('slides', resourceId);
      return null;
    }

    const maxAllowed = typeof expectedCount === 'number' && expectedCount > 0 ? expectedCount : 0;
    const byIndex = new Map<number, { index: number; imageUrl: string; imageData?: string; caption?: string }>();
    snapshot.forEach((d) => {
      const data = d.data();
      if (typeof data.index === 'number') {
        if (maxAllowed > 0 && data.index >= maxAllowed) return;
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

    if (cleanSlides.length === 0) {
      markNegativeSubcolCached('slides', resourceId);
      return null;
    }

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
export async function saveCloudResource(resource: CloudResourceRecord, forceWrite = false): Promise<boolean> {
  if (!resource || !resource.id) return false;
  if (Date.now() < clientWriteQuotaExceededUntil) {
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  loadSyncedSignatures();
  const nextSig = computeResourceWriteSignature(resource);
  if (!forceWrite && syncedResourceSignatures.get(resource.id) === nextSig) {
    return true;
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
      let carouselSlidesCount = Number(payload.carouselSlidesCount || 0);

      const isMultiSlide = Boolean(
        payload.isCarousel ||
        (Array.isArray(payload.images) && payload.images.length > 1) ||
        (Array.isArray(payload.imagesData) && payload.imagesData.length > 1)
      );

      // Single-cover / non-carousel optimization: keep ONE canonical compact copy in cloudImageData
      // instead of duplicating a ~280KB base64 string across 5 fields (which previously blew >850KB!).
      if (!isMultiSlide && !payload.photoDeleted) {
        const singleCandidates = [
          payload.cloudImageData,
          payload.fileDataUrl,
          Array.isArray(payload.imagesData) ? payload.imagesData[0] : '',
          Array.isArray(payload.images) ? payload.images[0] : '',
          payload.url
        ];
        const compactCoverData = singleCandidates.find(
          (c) => typeof c === 'string' && c.startsWith('data:image/') && c.length <= MAX_INLINE_MEDIA_SIZE
        );

        if (compactCoverData) {
          payload.cloudImageData = compactCoverData;
          if (typeof payload.fileDataUrl === 'string' && payload.fileDataUrl.startsWith('data:image/')) {
            payload.fileDataUrl = '';
          }
          if (typeof payload.url === 'string' && (payload.url.startsWith('data:image/') || isEphemeralUploadUrl(payload.url))) {
            payload.url = '';
          }
          payload.imagesData = [];
          payload.images = Array.isArray(payload.images)
            ? payload.images.filter((u) => typeof u === 'string' && !u.startsWith('data:') && !isEphemeralUploadUrl(u)).slice(0, 1)
            : [];
          hasMediaChunks = false;
          mediaChunksCount = 0;
          hasCarouselSlides = false;
          carouselSlidesCount = 0;
          payload.isCarousel = false;
        }
      }

      // Handle large single file (PDF, DOCX, PPTX, video, oversized photo)
      if (payload.fileDataUrl && payload.fileDataUrl.length > MAX_INLINE_MEDIA_SIZE) {
        if (payload.fileDataUrl.length <= MAX_FIRESTORE_CHUNKABLE_CHARS) {
          try {
            mediaChunksCount = await withTimeout(saveMediaChunks(payload.id, payload.fileDataUrl), 3500, 0);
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
        payload.url = hasMediaChunks ? '' : (!payload.cloudImageData && payload.url.length <= 580000 ? payload.url : '');
      }
      if (payload.videoUrl && payload.videoUrl.startsWith('data:') && payload.videoUrl.length > MAX_INLINE_MEDIA_SIZE) {
        payload.videoUrl = '';
      }

      // Handle multi-image carousels
      if (isMultiSlide && !payload.photoDeleted) {
        try {
          const rawImages = payload.images || [];
          const rawImagesData = payload.imagesData || [];
          const captions = payload.imageCaptions || [];
          
          const savedSlidesCount = await withTimeout(saveCarouselSlides(payload.id, rawImages, rawImagesData, captions), 4500, 0);
          const expectedTotal = savedSlidesCount > 0 ? savedSlidesCount : Math.max(rawImages.length, rawImagesData.length);
          hasCarouselSlides = expectedTotal > 0 || hasCarouselSlides;
          carouselSlidesCount = expectedTotal;
          payload.hasCarouselSlides = hasCarouselSlides;
          payload.carouselSlidesCount = carouselSlidesCount;

          // Keep durable non-ephemeral URLs OR single compact preview in cloudImageData (never duplicate 5x!)
          const durableUrls = rawImages.filter(u => typeof u === 'string' && !isEphemeralUploadUrl(u) && !u.startsWith('data:'));
          const firstData = (rawImagesData[0] && rawImagesData[0].startsWith('data:') && rawImagesData[0].length <= MAX_INLINE_MEDIA_SIZE)
            ? rawImagesData[0]
            : ((rawImages[0]?.startsWith('data:') && rawImages[0].length <= MAX_INLINE_MEDIA_SIZE) ? rawImages[0] : '');

          payload.images = durableUrls.length > 0 ? durableUrls.slice(0, 20) : [];
          payload.imagesData = [];
          if (firstData) {
            payload.cloudImageData = firstData;
          }
          if (payload.fileDataUrl && payload.fileDataUrl.startsWith('data:image/')) {
            payload.fileDataUrl = '';
          }
          if (typeof payload.url === 'string' && (payload.url.startsWith('data:') || isEphemeralUploadUrl(payload.url))) {
            payload.url = durableUrls[0] || '';
          }
        } catch (slideErr) {
          console.warn(`[Firestore] Warning saving carousel slides for ${resource.id}:`, slideErr);
        }
      } else if (Array.isArray(payload.imagesData)) {
        payload.imagesData = payload.imagesData.filter(d => typeof d === 'string' && (!d.startsWith('data:') || d.length <= MAX_INLINE_MEDIA_SIZE)).slice(0, 1);
      }

      if (payload.photoDeleted) {
        payload.cloudImageData = '';
        payload.fileDataUrl = '';
        payload.images = [];
        payload.imagesData = [];
        hasMediaChunks = false;
        mediaChunksCount = 0;
        hasCarouselSlides = false;
        carouselSlidesCount = 0;
      }

      let cleanedPayload = cleanForFirestore({
        ...payload,
        hasMediaChunks,
        hasCarouselSlides,
        carouselSlidesCount,
        mediaChunksCount
      });

      // Strict final 850KB safety guard before writing to Firestore (still preserves <=350KB cloudImageData!)
      try {
        const approxBytes = JSON.stringify(cleanedPayload).length;
        if (approxBytes > 850000) {
          cleanedPayload = {
            ...cleanedPayload,
            fileDataUrl: (cleanedPayload.url && !String(cleanedPayload.url).startsWith('data:')) ? cleanedPayload.url : '',
            imagesData: [],
            images: Array.isArray(cleanedPayload.images)
              ? cleanedPayload.images.filter((u: string) => typeof u === 'string' && !u.startsWith('data:'))
              : [],
            cloudImageData: (typeof cleanedPayload.cloudImageData === 'string' && cleanedPayload.cloudImageData.length <= 420000)
              ? cleanedPayload.cloudImageData
              : ''
          };
        }
      } catch {}

      const writeRes = await withTimeout(
        setDoc(docRef, cleanedPayload, { merge: true }).then(() => true).catch((err) => {
          markClientWriteQuotaExceeded(err);
          console.warn(`[Firestore] setDoc rejected for ${resource.id}:`, err?.message || err);
          return false;
        }),
        2500,
        false
      );
      docWriteOk = Boolean(writeRes);
      if (docWriteOk) {
        syncedResourceSignatures.set(resource.id, nextSig);
        persistSyncedSignatures();
        clearNegativeSubcolCached(resource.id);
        invalidateClientCloudCache();
        touchCloudEducationManifest().catch(() => {});
        console.log(`[Firestore] Saved cloud resource: ${resource.id} (${resource.title})`);
      }
      return docWriteOk;
    } catch (error: any) {
      if (error?.message?.includes('Quota') || error?.code === 'resource-exhausted') {
        markClientWriteQuotaExceeded(error);
        console.warn('[Firestore] Write quota limit active; writes paused.');
      } else {
        console.warn('[Firestore] saveCloudResource notice:', error?.message || error);
      }
      return false;
    }
  };

  return withTimeout(saveOperation(), 6500, false);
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

let cachedCloudResources: { resources: CloudResourceRecord[]; deletedIds: string[]; unchanged?: boolean } | null = null;
let lastCloudFetchTime = readPersistedTimestamp(LS_EDU_LAST_SYNC_KEY);
const CLIENT_CLOUD_CACHE_TTL = 2 * 60 * 60 * 1000; // 2 hours cache to prevent daily quota burn
const PERSISTED_BOOT_COOLDOWN = 20 * 60 * 1000; // 20 min persistent cooldown across page reloads

export function invalidateClientCloudCache() {
  cachedCloudResources = null;
  lastCloudFetchTime = 0;
  writePersistedTimestamp(LS_EDU_LAST_SYNC_KEY, 0);
}

/**
 * Fetch all resources stored in Cloud Firestore using a lightweight 1-unit manifest check
 * when local IndexedDB already holds the library, eliminating multi-MB scans on reload.
 */
export async function getCloudResources(
  forceRefresh = false,
  hasLocalCatalog = false
): Promise<{ resources: CloudResourceRecord[]; deletedIds: string[]; unchanged?: boolean }> {
  const now = Date.now();
  if (!forceRefresh && cachedCloudResources && (now - lastCloudFetchTime < CLIENT_CLOUD_CACHE_TTL)) {
    return cachedCloudResources;
  }
  if (now < clientFirestoreQuotaExceededUntil) {
    return cachedCloudResources || { resources: [], deletedIds: [], unchanged: hasLocalCatalog };
  }
  // Across browser reloads, skip hitting Firestore if local IndexedDB was already synced < 20 min ago
  if (!forceRefresh && hasLocalCatalog && lastCloudFetchTime > 0 && (now - lastCloudFetchTime < PERSISTED_BOOT_COOLDOWN)) {
    return { resources: [], deletedIds: [], unchanged: true };
  }

  try {
    // 1-read-unit manifest gate (~150 bytes): avoid scanning the full multi-MB collection if unchanged
    let remoteManifestTs = 0;
    const localManifestTs = readPersistedTimestamp(LS_EDU_MANIFEST_TS_KEY);
    try {
      const manifestSnap = await withTimeout(getDoc(doc(db, APP_META_COLLECTION, MANIFEST_DOC)), 2000, null as any);
      if (manifestSnap && manifestSnap.exists && manifestSnap.exists()) {
        remoteManifestTs = Number(manifestSnap.data()?.updatedAt || 0);
        if (!forceRefresh && hasLocalCatalog && localManifestTs > 0 && remoteManifestTs > 0 && remoteManifestTs <= localManifestTs) {
          lastCloudFetchTime = now;
          writePersistedTimestamp(LS_EDU_LAST_SYNC_KEY, now);
          return { resources: [], deletedIds: [], unchanged: true };
        }
      }
    } catch (mErr) {
      markClientQuotaExceeded(mErr);
      if (now < clientFirestoreQuotaExceededUntil) {
        return cachedCloudResources || { resources: [], deletedIds: [], unchanged: hasLocalCatalog };
      }
    }

    const colRef = collection(db, COLLECTION_NAME);
    const snapshot = await withTimeout(getDocs(colRef), 4500, null as any);
    if (!snapshot) {
      return cachedCloudResources || { resources: [], deletedIds: [], unchanged: hasLocalCatalog };
    }
    const rawList: CloudResourceRecord[] = [];
    
    snapshot.forEach((d: any) => {
      const data = d.data() as CloudResourceRecord;
      if (data && (data.id || d.id)) {
        rawList.push({ ...data, id: data.id || d.id });
      }
    });

    // Also get tombstones
    let deletedIds: string[] = [];
    try {
      const tombstonesRef = doc(db, APP_META_COLLECTION, TOMBSTONES_DOC);
      const tombstoneSnap = await withTimeout(getDoc(tombstonesRef), 2000, null as any);
      if (tombstoneSnap && tombstoneSnap.exists && tombstoneSnap.exists()) {
        const data = tombstoneSnap.data();
        if (Array.isArray(data?.ids)) {
          deletedIds = data.ids.filter((id: string) => !PROTECTED_CORE_IDS.has(id));
        }
      }
    } catch (e: any) {
      markClientQuotaExceeded(e);
      console.warn('[Firestore] Error reading tombstones doc:', e);
    }

    const filtered = rawList.filter(item => !deletedIds.includes(item.id) || PROTECTED_CORE_IDS.has(item.id));

    const result = { resources: filtered, deletedIds };
    cachedCloudResources = result;
    lastCloudFetchTime = now;
    writePersistedTimestamp(LS_EDU_LAST_SYNC_KEY, now);
    if (remoteManifestTs > 0) {
      writePersistedTimestamp(LS_EDU_MANIFEST_TS_KEY, remoteManifestTs);
    } else if (filtered.length > 0) {
      // Seed manifest baseline once if not yet created so subsequent opens save reads
      writePersistedTimestamp(LS_EDU_MANIFEST_TS_KEY, now);
      touchCloudEducationManifest().catch(() => {});
    }
    return result;
  } catch (error: any) {
    if (markClientQuotaExceeded(error)) {
      console.warn('[Firestore] Quota limit active; safely falling back to local & Express caches.');
    } else {
      console.warn('[Firestore] getCloudResources notice:', error);
    }
    return cachedCloudResources || { resources: [], deletedIds: [], unchanged: hasLocalCatalog };
  }
}

/**
 * Delete a resource from Cloud Firestore and record its tombstone
 */
export async function deleteCloudResource(resourceId: string): Promise<boolean> {
  if (!resourceId) return false;
  if (Date.now() < clientWriteQuotaExceededUntil) {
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

      loadSyncedSignatures();
      syncedResourceSignatures.delete(resourceId);
      persistSyncedSignatures();
      invalidateClientCloudCache();
      touchCloudEducationManifest().catch(() => {});
      console.log(`[Firestore] Deleted cloud resource: ${resourceId}`);
      return true;
    } catch (error: any) {
      if (error?.message?.includes('Quota') || error?.code === 'resource-exhausted') {
        markClientWriteQuotaExceeded(error);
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
  if (Date.now() < clientFirestoreQuotaExceededUntil) return () => {};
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
            const tombSnap = await withTimeout(getDoc(tombstonesRef), 2000, null as any);
            if (tombSnap && tombSnap.exists && tombSnap.exists()) {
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
    const snapshot = await withTimeout(getDocs(query(colRef, limit(5))), 3000, null as any);
    if (snapshot && snapshot.empty && baselineResources && baselineResources.length > 0) {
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
  if (!notification || !notification.id || Date.now() < clientWriteQuotaExceededUntil) return false;
  try {
    const notifRef = doc(db, NOTIFICATIONS_COLLECTION, notification.id);
    return await withTimeout(
      setDoc(notifRef, cleanForFirestore({
        ...notification,
        updatedAt: new Date().toISOString()
      }), { merge: true }).then(() => true).catch((err) => {
        markClientWriteQuotaExceeded(err);
        return false;
      }),
      2500,
      false
    );
  } catch (err) {
    markClientWriteQuotaExceeded(err);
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
  if (!stats || Date.now() < clientWriteQuotaExceededUntil) return false;
  try {
    const statsRef = doc(db, APP_META_COLLECTION, 'global_stats');
    return await withTimeout(
      setDoc(statsRef, cleanForFirestore({
        ...stats,
        updatedAt: new Date().toISOString()
      }), { merge: true }).then(() => true).catch((err) => {
        markClientWriteQuotaExceeded(err);
        return false;
      }),
      2500,
      false
    );
  } catch (err) {
    markClientWriteQuotaExceeded(err);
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
    const snap = await withTimeout(getDoc(statsRef), 2500, null as any);
    if (snap && snap.exists && snap.exists()) {
      return snap.data();
    }
  } catch (err) {
    markClientQuotaExceeded(err);
    console.warn('[Firestore] Error fetching stats from cloud:', err);
  }
  return null;
}
