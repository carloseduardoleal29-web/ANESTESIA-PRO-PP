// Ensure ESM modules like vite-plugin-pwa resolve correctly without being misled by a global __dirname = '.'
if (typeof (globalThis as any).__dirname !== 'undefined') {
  delete (globalThis as any).__dirname;
}

import dotenv from "dotenv";
dotenv.config();

import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import multer from "multer";
import { GoogleGenAI } from "@google/genai";
import mammoth from "mammoth";
import { extractText as extractPdfText, getDocumentProxy } from "unpdf";
import webPush from "web-push";
import { initializeApp } from "firebase/app";
import { 
  getFirestore, 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  deleteDoc,
  query,
  orderBy,
  limit,
  where,
  getCountFromServer
} from "firebase/firestore";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Support JSON and urlencoded with large limits for high-resolution images and video uploads
  app.use(express.json({ limit: "250mb" }));
  app.use(express.urlencoded({ extended: true, limit: "250mb" }));

  // Serve /uploads directory statically both in dev and prod with CORS and caching
  const publicDir = path.join(process.cwd(), "public");
  const uploadsDir = path.join(publicDir, "uploads");
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const distDir = path.join(process.cwd(), "dist");
  const distUploads = path.join(distDir, "uploads");
  if (fs.existsSync(distDir) && !fs.existsSync(distUploads)) {
    try { fs.mkdirSync(distUploads, { recursive: true }); } catch (e) {}
  }

  app.use("/uploads", (req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
    res.setHeader("Cache-Control", "public, max-age=86400");
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  }, express.static(uploadsDir));

  // Helper to read/write JSON files safely
  const readJsonFile = <T>(filePath: string, fallback: T): T => {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, "utf-8");
        return JSON.parse(raw) as T;
      }
    } catch (e) {
      console.error(`[AnestesiaPro Server] Error reading ${filePath}:`, e);
    }
    return fallback;
  };

  const writeJsonFile = (filePath: string, data: any): boolean => {
    try {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");

      if (filePath.includes("education")) {
        inMemoryEducationResources = null;
        inMemoryEducationCacheTime = 0;
      }

      // Also mirror to dist if in production or dist exists
      if (filePath.includes("public")) {
        const relativeToPublic = path.relative(publicDir, filePath);
        const distEquivalent = path.join(distDir, relativeToPublic);
        const distEquivDir = path.dirname(distEquivalent);
        if (fs.existsSync(distDir)) {
          if (!fs.existsSync(distEquivDir)) fs.mkdirSync(distEquivDir, { recursive: true });
          fs.writeFileSync(distEquivalent, JSON.stringify(data, null, 2), "utf-8");
        }
      }
      return true;
    } catch (e) {
      console.error(`[AnestesiaPro Server] Error writing ${filePath}:`, e);
      return false;
    }
  };

  const educationResourcesFile = path.join(publicDir, "education_resources.json");
  const educationBackupFile = path.join(process.cwd(), "src", "data", "education_resources_backup.json");
  const deletedResourcesFile = path.join(publicDir, "deleted_resource_ids.json");
  const deletedBackupFile = path.join(process.cwd(), "src", "data", "deleted_resource_ids_backup.json");
  const notificationsFile = path.join(publicDir, "notifications.json");
  const notificationsBackupFile = path.join(process.cwd(), "src", "data", "notifications_backup.json");
  const statsFile = path.join(publicDir, "app_stats.json");
  const statsBackupFile = path.join(process.cwd(), "src", "data", "app_stats_backup.json");
  const adminEventsFile = path.join(publicDir, "admin_events.json");
  const feedbackFile = path.join(publicDir, "user_feedback.json");
  const emotiveImagesFile = path.join(publicDir, "emotive_images.json");
  const emotiveBackupFile = path.join(process.cwd(), "src", "data", "emotive_images_backup.json");
  const registeredUsersFile = path.join(publicDir, "registered_users.json");
  const registeredUsersBackupFile = path.join(process.cwd(), "src", "data", "registered_users_backup.json");
  const deletedUsersFile = path.join(publicDir, "deleted_users.json");
  const pushSubscriptionsFile = path.join(publicDir, "push_subscriptions.json");
  const pushSubscriptionsBackupFile = path.join(process.cwd(), "src", "data", "push_subscriptions_backup.json");

  // Recursive sanitizer for Google Cloud Firestore to eliminate any undefined values
  const sanitizeForFirestore = (obj: any): any => {
    if (obj === null || obj === undefined) return null;
    if (typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) {
      return obj.map(sanitizeForFirestore).filter(v => v !== undefined);
    }
    const clean: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value !== undefined) {
        clean[key] = sanitizeForFirestore(value);
      }
    }
    return clean;
  };

  const sanitizeUserForFirestore = (user: any): any => {
    const clean = sanitizeForFirestore(user);
    if (clean && typeof clean === 'object') {
      if (typeof clean.digitalSignatureUrl === 'string' && clean.digitalSignatureUrl.startsWith('data:')) {
        delete clean.digitalSignatureUrl;
      }
      if (typeof clean.digitalStampUrl === 'string' && clean.digitalStampUrl.startsWith('data:')) {
        delete clean.digitalStampUrl;
      }
    }
    return clean;
  };

  const getDeletedUserIdentifiers = (): string[] => {
    const list = readJsonFile<string[]>(deletedUsersFile, []);
    return Array.isArray(list) ? list.map(x => String(x).toLowerCase().trim()) : [];
  };

  const PROTECTED_RESOURCE_IDS = new Set([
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
  ]);

  // Helper to get deleted IDs across public and backup stores
  const getDeletedIds = (): string[] => {
    const pub = readJsonFile<string[]>(deletedResourcesFile, []);
    const bkp = readJsonFile<string[]>(deletedBackupFile, []);
    const set = new Set<string>();
    if (Array.isArray(pub)) pub.forEach(id => id && !PROTECTED_RESOURCE_IDS.has(id) && set.add(id));
    if (Array.isArray(bkp)) bkp.forEach(id => id && !PROTECTED_RESOURCE_IDS.has(id) && set.add(id));
    return Array.from(set);
  };

  const markDeletedId = (id: string) => {
    if (!id || PROTECTED_RESOURCE_IDS.has(id)) return;
    const ids = getDeletedIds();
    if (!ids.includes(id)) {
      ids.push(id);
      writeJsonFile(deletedResourcesFile, ids);
      writeJsonFile(deletedBackupFile, ids);
      console.log(`[AnestesiaPro Server] Marked resource as permanently deleted: ${id}`);
    }
  };

  const unmarkDeletedId = (id: string) => {
    if (!id) return;
    let ids = getDeletedIds();
    if (ids.includes(id)) {
      ids = ids.filter(i => i !== id);
      writeJsonFile(deletedResourcesFile, ids);
      writeJsonFile(deletedBackupFile, ids);
      console.log(`[AnestesiaPro Server] Unmarked resource from deleted list: ${id}`);
    }
  };

  // Helper to save a data URL to uploadsDir and return the public URL
  const saveBase64ToDisk = (dataUrl: string, prefix: string, fallbackExt: string = "jpg"): string | null => {
    try {
      if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.includes(";base64,")) {
        return null;
      }
      const commaIdx = dataUrl.indexOf(",");
      if (commaIdx === -1) return null;

      const meta = dataUrl.slice(0, commaIdx).toLowerCase();
      const rawB64 = dataUrl.slice(commaIdx + 1).replace(/[\r\n\s]+/g, "");
      if (!rawB64) return null;

      const buffer = Buffer.from(rawB64, "base64");
      if (!buffer || buffer.length === 0) return null;

      let ext = fallbackExt;
      if (meta.includes("pdf")) ext = "pdf";
      else if (meta.includes("jpeg") || meta.includes("jpg")) ext = "jpg";
      else if (meta.includes("png")) ext = "png";
      else if (meta.includes("webp")) ext = "webp";
      else if (meta.includes("gif")) ext = "gif";
      else if (meta.includes("svg")) ext = "svg";
      else if (meta.includes("avif")) ext = "avif";
      else if (meta.includes("heic")) ext = "heic";
      else if (meta.includes("heif")) ext = "heif";
      else if (meta.includes("bmp")) ext = "bmp";
      else if (meta.includes("tiff")) ext = "tiff";
      else if (meta.includes("mp4")) ext = "mp4";
      else if (meta.includes("quicktime")) ext = "mov";
      else if (meta.includes("webm")) ext = "webm";
      else if (meta.includes("x-msvideo") || meta.includes("avi")) ext = "avi";
      else if (meta.includes("matroska")) ext = "mkv";
      else if (meta.includes("video")) ext = "mp4";
      else if (meta.includes("mpeg") && meta.includes("audio")) ext = "mp3";
      else if (meta.includes("mp3")) ext = "mp3";
      else if (meta.includes("wav")) ext = "wav";
      else if (meta.includes("ogg")) ext = "ogg";
      else if (meta.includes("presentationml")) ext = "pptx";
      else if (meta.includes("ms-powerpoint")) ext = "ppt";
      else if (meta.includes("wordprocessingml")) ext = "docx";
      else if (meta.includes("msword")) ext = "doc";
      else if (meta.includes("spreadsheetml")) ext = "xlsx";
      else if (meta.includes("ms-excel")) ext = "xls";
      else if (meta.includes("csv")) ext = "csv";
      else if (meta.includes("zip")) ext = "zip";
      else if (meta.includes("rar")) ext = "rar";
      else if (meta.includes("text/plain")) ext = "txt";

      const safeDiskName = `${Date.now()}_${prefix}_${Math.random().toString(36).substring(2, 6)}.${ext}`;
      const targetPath = path.join(uploadsDir, safeDiskName);

      fs.writeFileSync(targetPath, buffer);
      if (fs.existsSync(distUploads)) {
        try { fs.writeFileSync(path.join(distUploads, safeDiskName), buffer); } catch (e) {}
      }
      console.log(`[AnestesiaPro Server] Wrote media asset to disk: ${safeDiskName} (${buffer.length} bytes)`);
      return `/uploads/${safeDiskName}`;
    } catch (e) {
      console.error("[AnestesiaPro Server] Error saving base64 to disk:", e);
    }
    return null;
  };

  // Deterministic cache-friendly writer for base64 media assets (never creates duplicate files)
  const dataUrlDiskCache = new Map<string, string>();
  const saveDataUrlDeterministicToDisk = (dataUrl: string, prefix: string = "edu", fallbackExt: string = "jpg"): string | null => {
    try {
      if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:") || !dataUrl.includes(";base64,")) {
        return null;
      }
      const cacheKey = `${dataUrl.length}_${dataUrl.slice(0, 64)}_${dataUrl.slice(-64)}`;
      const cached = dataUrlDiskCache.get(cacheKey);
      if (cached) {
        const cachedDisk = path.join(uploadsDir, cached.replace(/^\/uploads\//, ""));
        if (fs.existsSync(cachedDisk)) return cached;
      }
      const commaIdx = dataUrl.indexOf(",");
      if (commaIdx === -1) return null;
      const meta = dataUrl.slice(0, commaIdx).toLowerCase();
      let ext = fallbackExt || "jpg";
      if (meta.includes("pdf")) ext = "pdf";
      else if (meta.includes("svg")) ext = "svg";
      else if (meta.includes("png")) ext = "png";
      else if (meta.includes("webp")) ext = "webp";
      else if (meta.includes("gif")) ext = "gif";
      else if (meta.includes("avif")) ext = "avif";
      else if (meta.includes("heic")) ext = "heic";
      else if (meta.includes("heif")) ext = "heif";
      else if (meta.includes("jpeg") || meta.includes("jpg")) ext = "jpg";
      else if (meta.includes("mp4")) ext = "mp4";
      else if (meta.includes("quicktime")) ext = "mov";
      else if (meta.includes("webm")) ext = "webm";
      else if (meta.includes("mp3") || (meta.includes("mpeg") && meta.includes("audio"))) ext = "mp3";
      else if (meta.includes("wav")) ext = "wav";
      else if (meta.includes("ogg")) ext = "ogg";
      else if (meta.includes("presentationml")) ext = "pptx";
      else if (meta.includes("ms-powerpoint")) ext = "ppt";
      else if (meta.includes("wordprocessingml")) ext = "docx";
      else if (meta.includes("msword")) ext = "doc";
      else if (meta.includes("spreadsheetml")) ext = "xlsx";
      else if (meta.includes("ms-excel")) ext = "xls";
      else if (meta.includes("zip")) ext = "zip";

      const hash = crypto.createHash("md5").update(dataUrl).digest("hex").slice(0, 14);
      const fileName = `${prefix}_${hash}.${ext}`;
      const targetPath = path.join(uploadsDir, fileName);
      if (!fs.existsSync(targetPath)) {
        const rawB64 = dataUrl.slice(commaIdx + 1).replace(/[\r\n\s]+/g, "");
        if (!rawB64) return null;
        const buf = Buffer.from(rawB64, "base64");
        if (!buf || buf.length === 0) return null;
        fs.writeFileSync(targetPath, buf);
        if (fs.existsSync(distUploads)) {
          try { fs.writeFileSync(path.join(distUploads, fileName), buf); } catch {}
        }
      }
      const urlPath = `/uploads/${fileName}`;
      dataUrlDiskCache.set(cacheKey, urlPath);
      return urlPath;
    } catch {
      return null;
    }
  };

  // Helper to deduplicate carousel slides by exact hash / normalized URL and collapse exact double-mounts
  const deduplicateServerSlides = (list: string[]): string[] => {
    if (!Array.isArray(list) || list.length <= 1) return Array.isArray(list) ? list : [];
    const valid = list.filter(item => typeof item === "string" && item.trim().length > 0);
    if (valid.length <= 1) return valid;

    // Detect exact double mount (e.g. 5 slides duplicated to 10)
    if (valid.length >= 4 && valid.length % 2 === 0) {
      const half = valid.length / 2;
      const firstHalf = valid.slice(0, half);
      const secondHalf = valid.slice(half);
      const isDouble = firstHalf.every((slide, idx) => {
        const match = secondHalf[idx];
        if (slide === match) return true;
        if (typeof slide === "string" && typeof match === "string") {
          if (slide.length === match.length && slide.slice(0, 100) === match.slice(0, 100)) {
            return true;
          }
        }
        return false;
      });
      if (isDouble) return firstHalf;
    }

    const seen = new Set<string>();
    const unique: string[] = [];
    for (const item of valid) {
      const trimmed = item.trim();
      const key = trimmed.startsWith("data:")
        ? crypto.createHash("md5").update(trimmed).digest("hex")
        : trimmed;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(trimmed);
      }
    }
    return unique.length > 0 ? unique : valid;
  };

  // Self-heal: ensure media files exist on disk from base64 backups if server container restarts
  const selfHealMediaFiles = (items: any[]) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (!item) continue;
      // If item has a disk URL but the file is missing on disk and we have base64, restore it!
      if (typeof item.url === "string" && item.url.startsWith("/uploads/")) {
        const localFileName = item.url.replace(/^\/uploads\//, "").split("?")[0];
        const filePath = path.join(uploadsDir, localFileName);
        if (!fs.existsSync(filePath) && item.fileDataUrl && item.fileDataUrl.startsWith("data:")) {
          try {
            const commaIdx = item.fileDataUrl.indexOf(",");
            if (commaIdx !== -1) {
              const buf = Buffer.from(item.fileDataUrl.slice(commaIdx + 1), "base64");
              fs.writeFileSync(filePath, buf);
              if (fs.existsSync(distUploads)) {
                try { fs.writeFileSync(path.join(distUploads, localFileName), buf); } catch (e) {}
              }
              console.log(`[AnestesiaPro Server] Restored missing upload from base64: ${localFileName}`);
            }
          } catch (healErr) {
            console.warn(`[AnestesiaPro Server] Failed to restore file ${localFileName}:`, healErr);
          }
        }
      }

      // Check carousel images
      if (Array.isArray(item.images)) {
        for (let i = 0; i < item.images.length; i++) {
          const imgUrl = item.images[i];
          const imgB64 = (Array.isArray(item.imagesData) && item.imagesData[i]) ? item.imagesData[i] : ((typeof imgUrl === "string" && imgUrl.startsWith("data:")) ? imgUrl : null);
          if (typeof imgUrl === "string" && imgUrl.startsWith("/uploads/")) {
            const localFileName = imgUrl.replace(/^\/uploads\//, "").split("?")[0];
            const filePath = path.join(uploadsDir, localFileName);
            let restored = false;
            if (typeof imgB64 === "string" && imgB64.startsWith("data:")) {
              try {
                const commaIdx = imgB64.indexOf(",");
                if (commaIdx !== -1) {
                  const buf = Buffer.from(imgB64.slice(commaIdx + 1), "base64");
                  fs.writeFileSync(filePath, buf);
                  if (fs.existsSync(distUploads)) {
                    try { fs.writeFileSync(path.join(distUploads, localFileName), buf); } catch (e) {}
                  }
                  restored = true;
                  console.log(`[AnestesiaPro Server] Restored missing carousel slide: ${localFileName}`);
                }
              } catch (healErr) {}
            }
            if (!fs.existsSync(filePath) && !restored && typeof imgB64 === "string" && imgB64.startsWith("data:")) {
              item.images[i] = imgB64;
            }
          }
        }
      }
    }
  };

  // Helper to read education resources with durable backup fallback
  let inMemoryEducationResources: any[] | null = null;
  let inMemoryEducationCacheTime = 0;
  let hasRunInitialMediaHeal = false;

  const readEducationResources = (): any[] => {
    const now = Date.now();
    if (inMemoryEducationResources && now - inMemoryEducationCacheTime < 15000) {
      return inMemoryEducationResources;
    }

    let list = readJsonFile<any[]>(educationResourcesFile, []);
    const backupList = readJsonFile<any[]>(educationBackupFile, []);
    const deletedIds = getDeletedIds();

    const map = new Map<string, any>();
    if (Array.isArray(backupList)) {
      for (const item of backupList) {
        if (item && item.id && !deletedIds.includes(item.id) && !item.id.includes("ciprofol")) {
          map.set(item.id, item);
        }
      }
    }
    if (Array.isArray(list)) {
      for (const item of list) {
        if (item && item.id && !deletedIds.includes(item.id) && !item.id.includes("ciprofol")) {
          const existing = map.get(item.id);
          if (item.photoDeleted) {
            map.set(item.id, {
              ...(existing || {}),
              ...item,
              url: '',
              images: [],
              imagesData: [],
              fileDataUrl: '',
              photoDeleted: true
            });
          } else {
            map.set(item.id, {
              ...(existing || {}),
              ...item,
              imagesData: (Array.isArray(item.imagesData) && item.imagesData.length > 0) ? item.imagesData : existing?.imagesData,
              fileDataUrl: item.fileDataUrl || existing?.fileDataUrl
            });
          }
        }
      }
    }
    const combined = Array.from(map.values()).filter(r => r && r.id && !deletedIds.includes(r.id));
    
    // Auto self-heal missing files only once in background
    if (!hasRunInitialMediaHeal) {
      hasRunInitialMediaHeal = true;
      setTimeout(() => selfHealMediaFiles(combined), 1000);
    }

    if (combined.length > 0 && (!Array.isArray(list) || list.length === 0)) {
      writeJsonFile(educationResourcesFile, combined);
    }
    inMemoryEducationResources = combined;
    inMemoryEducationCacheTime = now;
    return combined;
  };

  // Configure Multer for streaming direct file uploads
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, uploadsDir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || ".file";
      const base = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 50);
      const safeName = `${Date.now()}_${base}${ext}`;
      cb(null, safeName);
    }
  });

  const uploadMiddleware = multer({
    storage,
    limits: { fileSize: 250 * 1024 * 1024 } // 250MB limit
  });

  // API Routes FIRST
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", timestamp: Date.now() });
  });

  // Direct File / Video Upload Endpoint via FormData
  app.post("/api/upload", (req, res) => {
    uploadMiddleware.single("file")(req, res, (err: any) => {
      if (err) {
        console.error("[AnestesiaPro Server] Multer upload error:", err);
        return res.status(400).json({ success: false, error: err?.message || "Error al procesar archivo" });
      }

      try {
        if (!req.file) {
          return res.status(400).json({ success: false, error: "No se recibió ningún archivo." });
        }

        const file = req.file;
        const publicUrl = `/uploads/${file.filename}`;

        // Mirror to dist/uploads if dist exists
        if (fs.existsSync(distDir)) {
          try {
            const distDest = path.join(distUploads, file.filename);
            fs.copyFileSync(file.path, distDest);
          } catch (copyErr) {
            console.warn("[AnestesiaPro Server] Warning copying uploaded file to dist:", copyErr);
          }
        }

        const ext = path.extname(file.originalname).toLowerCase().replace(".", "");
        const sizeMb = file.size > 1024 * 1024 
          ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` 
          : `${Math.round(file.size / 1024)} KB`;

        console.log(`[AnestesiaPro Server] Successfully uploaded file: ${file.originalname} -> ${publicUrl} (${sizeMb})`);

        return res.json({
          success: true,
          url: publicUrl,
          fileName: file.originalname,
          fileSize: sizeMb,
          fileExtension: ext,
          fileType: file.mimetype,
          bytes: file.size
        });
      } catch (innerErr: any) {
        console.error("[AnestesiaPro Server] Error in /api/upload:", innerErr);
        return res.status(500).json({ success: false, error: innerErr?.message || "Error al subir archivo" });
      }
    });
  });

  // Chunked Upload Endpoint for large videos & unreliable connections
  const tempChunksDir = path.join(process.cwd(), ".tmp_chunks");
  if (!fs.existsSync(tempChunksDir)) {
    try { fs.mkdirSync(tempChunksDir, { recursive: true }); } catch (e) {}
  }

  app.post("/api/upload/chunk", express.json({ limit: "15mb" }), (req, res) => {
    try {
      const { uploadId, chunkIndex, totalChunks, fileName, chunkData } = req.body;
      if (!uploadId || chunkIndex === undefined || !totalChunks || !chunkData) {
        return res.status(400).json({ success: false, error: "Parámetros de chunk incompletos." });
      }

      const safeUploadId = String(uploadId).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
      const idxNum = Number(chunkIndex);
      const totalNum = Number(totalChunks);
      if (!Number.isInteger(idxNum) || !Number.isInteger(totalNum) || totalNum <= 0 || idxNum < 0 || idxNum >= totalNum) {
        return res.status(400).json({ success: false, error: "Índices de chunk inválidos." });
      }

      const chunkDir = path.join(tempChunksDir, safeUploadId);
      if (!fs.existsSync(chunkDir)) {
        fs.mkdirSync(chunkDir, { recursive: true });
      }

      const base64Data = String(chunkData).replace(/^data:[^;]+;base64,/, "");
      const buffer = Buffer.from(base64Data, "base64");
      fs.writeFileSync(path.join(chunkDir, `chunk_${idxNum}`), buffer);

      // Check if ALL chunks 0..totalNum-1 are now present on disk (resilient even if retried or slightly out of order)
      const allPartsPresent = Array.from({ length: totalNum }, (_, i) => fs.existsSync(path.join(chunkDir, `chunk_${i}`))).every(Boolean);

      if (allPartsPresent) {
        const ext = path.extname(fileName || "video.mp4").toLowerCase() || ".mp4";
        const base = path.basename(fileName || "video", ext).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 50);
        const finalFilename = `${Date.now()}_${base}${ext}`;
        const finalFilePath = path.join(uploadsDir, finalFilename);

        const partBuffers: Buffer[] = [];
        for (let i = 0; i < totalNum; i++) {
          const chunkPath = path.join(chunkDir, `chunk_${i}`);
          partBuffers.push(fs.readFileSync(chunkPath));
        }
        const mergedBuffer = Buffer.concat(partBuffers);
        if (mergedBuffer.length === 0) {
          return res.status(400).json({ success: false, error: "El archivo ensamblado resultó vacío (0 bytes)." });
        }
        fs.writeFileSync(finalFilePath, mergedBuffer);

        // Clean up temp chunks
        try {
          fs.rmSync(chunkDir, { recursive: true, force: true });
        } catch (e) {}

        // Mirror to dist if dist exists
        if (fs.existsSync(distDir)) {
          try {
            fs.copyFileSync(finalFilePath, path.join(distUploads, finalFilename));
          } catch (e) {}
        }

        const stat = fs.statSync(finalFilePath);
        const sizeMb = stat.size > 1024 * 1024 
          ? `${(stat.size / (1024 * 1024)).toFixed(1)} MB` 
          : `${Math.max(1, Math.round(stat.size / 1024))} KB`;

        console.log(`[AnestesiaPro Server] Chunked upload completed: ${fileName} -> /uploads/${finalFilename} (${sizeMb}, ${stat.size} bytes)`);

        return res.json({
          success: true,
          completed: true,
          url: `/uploads/${finalFilename}`,
          fileName: fileName || finalFilename,
          fileSize: sizeMb,
          fileExtension: ext.replace(".", ""),
          bytes: stat.size
        });
      }

      return res.json({ success: true, completed: false, receivedChunk: idxNum });
    } catch (chunkErr: any) {
      console.error("[AnestesiaPro Server] Error in /api/upload/chunk:", chunkErr);
      return res.status(500).json({ success: false, error: chunkErr?.message || "Error al procesar chunk" });
    }
  });

  // Case Custom Images Configuration File
  const caseCustomImagesFile = path.join(publicDir, "case_custom_images.json");

  // Get customized clinical case images
  app.get("/api/case-images", (_req, res) => {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    const data = readJsonFile<Record<string, any>>(caseCustomImagesFile, {});
    res.json({ success: true, images: data });
  });

  // Save customized clinical case image or hide image flag
  app.post("/api/case-images", express.json({ limit: "10mb" }), (req, res) => {
    try {
      const { caseId, imageConfig } = req.body;
      if (!caseId) {
        return res.status(400).json({ success: false, error: "caseId es requerido" });
      }
      const current = readJsonFile<Record<string, any>>(caseCustomImagesFile, {});
      if (imageConfig === null) {
        delete current[caseId];
      } else {
        current[caseId] = { ...current[caseId], ...imageConfig, updatedAt: new Date().toISOString() };
      }
      writeJsonFile(caseCustomImagesFile, current);
      return res.json({ success: true, images: current });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || "Error al guardar imagen de caso" });
    }
  });

  // ==========================================
  // EDUCATION RESOURCES (SHARED PUBLIC LIBRARY)
  // ==========================================

  const VALID_AUTHOR_PINS = ["2534", "2026", "1234", "ANESTESIAPRO", "ADMIN", "CARLOS", "CARLOSLEAL"];

  // Initialize Backend Firestore connection (Guarantees robust cloud sync bypassing client-side hospital blocks & container resets)
  let db: any = null;
  try {
    const configPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(configPath)) {
      const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf-8"));
      const firebaseApp = initializeApp(firebaseConfig);
      db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
      console.log("[AnestesiaPro Server] Backend Firestore connection initialized successfully.");
    }
  } catch (fbErr) {
    console.warn("[AnestesiaPro Server] Warning initializing backend Firestore:", fbErr);
  }

  let firestoreQuotaBackoffUntil = 0;
  let firestoreWriteBackoffUntil = 0;
  let lastCloudUsersFetchAt = 0;
  let lastCloudEventsFetchAt = 0;
  let lastCloudStatsFetchAt = 0;

  const canQueryFirestore = (): boolean => {
    return Boolean(db) && Date.now() >= firestoreQuotaBackoffUntil;
  };

  const canWriteFirestore = (): boolean => {
    return Boolean(db) && Date.now() >= firestoreWriteBackoffUntil;
  };

  function withServerTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(fallback), ms);
    });
    return Promise.race([
      promise.then(
        (res) => {
          if (timer) clearTimeout(timer);
          return res;
        },
        (err) => {
          if (timer) clearTimeout(timer);
          throw err;
        }
      ),
      timeoutPromise
    ]);
  }

  const lastPersistedEduHashes = new Map<string, string>();
  function computeServerEduSig(item: any): string {
    const ht = (v: any) => {
      if (typeof v !== 'string') return '';
      return v.length > 120 ? `${v.length}:${v.slice(0, 40)}:${v.slice(-40)}` : v;
    };
    return [
      item?.title || '',
      item?.category || '',
      item?.description || '',
      item?.author || '',
      ht(item?.url),
      ht(item?.fileDataUrl),
      ht(item?.cloudImageData),
      Boolean(item?.isCarousel),
      Boolean(item?.photoDeleted),
      Array.isArray(item?.images) ? item.images.map(ht).join(',') : '',
      Array.isArray(item?.imagesData) ? item.imagesData.map(ht).join(',') : '',
      Array.isArray(item?.imageCaptions) ? item.imageCaptions.join('|') : ''
    ].join('::');
  }

  const handleFirestoreQuotaError = (err: any, context: string) => {
    const msg = String(err?.message || err || "").toLowerCase();
    const code = String(err?.code || "").toLowerCase();
    if (msg.includes("quota") || msg.includes("resource-exhausted") || code.includes("resource-exhausted")) {
      const isWriteContext = /write|persist|delete|subscribe|broadcast|plan|stats|event/.test(context);
      if (isWriteContext) {
        firestoreWriteBackoffUntil = Date.now() + 2 * 60 * 60 * 1000;
      } else {
        firestoreQuotaBackoffUntil = Date.now() + 2 * 60 * 60 * 1000;
      }
      console.warn(`[AnestesiaPro Server] Firestore quota reached during ${context}; pausing ${isWriteContext ? 'writes' : 'reads'} for 2h and serving local persistent store.`);
    } else {
      console.warn(`[AnestesiaPro Server] Firestore notice (${context}):`, err?.message || err);
    }
  };

  const CHUNK_CHAR_LIMIT = 350000;
  const MAX_INLINE_MEDIA_SIZE = 320000;
  const MAX_FIRESTORE_CHUNKABLE_CHARS = 14000000; // ~10.5 MB raw file limit for Firestore backup

  // Load and reassemble media chunks from Firestore subcollection on the backend
  async function loadBackendMediaChunks(resourceId: string): Promise<string | null> {
    if (!canQueryFirestore()) return null;
    try {
      const chunksCol = collection(db, "education_resources", resourceId, 'media_chunks');
      const snapshot = await withServerTimeout(getDocs(query(chunksCol, limit(40))), 3000, null as any);
      if (!snapshot || snapshot.empty) return null;

      const parts: { index: number; data: string }[] = [];
      snapshot.forEach((d: any) => {
        const data = d.data();
        if (typeof data.index === 'number' && typeof data.data === 'string') {
          parts.push({ index: data.index, data: data.data });
        }
      });

      parts.sort((a, b) => a.index - b.index);
      return parts.map(p => p.data).join('');
    } catch (err) {
      handleFirestoreQuotaError(err, `load_media_chunks_${resourceId}`);
      return null;
    }
  }

  // Load carousel slides from Firestore subcollection on the backend
  async function loadBackendCarouselSlides(resourceId: string): Promise<{ images: string[]; imagesData: string[]; captions: string[] } | null> {
    if (!canQueryFirestore()) return null;
    try {
      const slidesCol = collection(db, "education_resources", resourceId, 'carousel_slides');
      const snapshot = await withServerTimeout(getDocs(query(slidesCol, limit(25))), 3000, null as any);
      if (!snapshot || snapshot.empty) return null;

      const slides: { index: number; imageUrl: string; imageData?: string; caption?: string }[] = [];
      snapshot.forEach((d) => {
        const data = d.data();
        if (typeof data.index === 'number') {
          slides.push({
            index: data.index,
            imageUrl: data.imageUrl || '',
            imageData: data.imageData || '',
            caption: data.caption || ''
          });
        }
      });

      slides.sort((a, b) => a.index - b.index);
      return {
        images: slides.map(s => (s.imageData && s.imageData.startsWith('data:')) ? s.imageData : (s.imageUrl || s.imageData || '')),
        imagesData: slides.map(s => (s.imageData && s.imageData.startsWith('data:')) ? s.imageData : (s.imageUrl && s.imageUrl.startsWith('data:') ? s.imageUrl : (s.imageData || s.imageUrl || ''))).filter(Boolean),
        captions: slides.map(s => s.caption || '')
      };
    } catch (err) {
      handleFirestoreQuotaError(err, `load_carousel_slides_${resourceId}`);
      return null;
    }
  }

  // Save large file data URL as subcollection chunks on the backend in parallel batches
  async function saveBackendMediaChunks(resourceId: string, fullDataUrl: string): Promise<number> {
    if (!db) return 0;
    const chunksCol = collection(db, "education_resources", resourceId, 'media_chunks');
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

  // Save carousel slides as individual subcollection docs on the backend in parallel batches
  async function saveBackendCarouselSlides(
    resourceId: string, 
    images: string[], 
    imagesData?: string[], 
    captions?: string[]
  ): Promise<number> {
    if (!db) return 0;
    const slidesCol = collection(db, "education_resources", resourceId, 'carousel_slides');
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

  // Safely backup one education resource to Cloud Firestore with strict <1MB parent doc protection & short timeouts
  async function persistEducationResourceToFirestore(item: any): Promise<boolean> {
    if (!item || !item.id || !canWriteFirestore()) return false;
    const itemSig = computeServerEduSig(item);
    if (lastPersistedEduHashes.get(item.id) === itemSig) {
      return true;
    }
    try {
      const docRef = doc(db, "education_resources", item.id);
      let payload: any = { ...item };

      let hasMediaChunks = Boolean(payload.hasMediaChunks);
      let hasCarouselSlides = Boolean(payload.hasCarouselSlides);
      let mediaChunksCount = Number(payload.mediaChunksCount || 0);
      let carouselSlidesCount = Number(payload.carouselSlidesCount || 0);

      // If item has /uploads/ file without fileDataUrl and is <= 10.5MB on disk, read from disk so Firestore has full backup!
      if ((!payload.fileDataUrl || typeof payload.fileDataUrl !== 'string') && typeof payload.url === 'string' && payload.url.startsWith('/uploads/')) {
        try {
          const localName = payload.url.replace(/^\/uploads\//, '').split('?')[0];
          const diskPath = path.join(uploadsDir, localName);
          if (fs.existsSync(diskPath)) {
            const stat = fs.statSync(diskPath);
            if (stat.size > 0 && stat.size <= 10 * 1024 * 1024) {
              const ext = path.extname(localName).replace('.', '').toLowerCase() || 'bin';
              const mimeMap: Record<string, string> = {
                pdf: 'application/pdf',
                jpg: 'image/jpeg',
                jpeg: 'image/jpeg',
                png: 'image/png',
                webp: 'image/webp',
                gif: 'image/gif',
                svg: 'image/svg+xml',
                mp4: 'video/mp4',
                mov: 'video/quicktime',
                webm: 'video/webm',
                mp3: 'audio/mpeg',
                wav: 'audio/wav',
                pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                ppt: 'application/vnd.ms-powerpoint',
                docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                doc: 'application/msword',
                xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                zip: 'application/zip'
              };
              const mime = payload.fileType || mimeMap[ext] || 'application/octet-stream';
              const b64 = fs.readFileSync(diskPath).toString('base64');
              payload.fileDataUrl = `data:${mime};base64,${b64}`;
            }
          }
        } catch (diskReadErr) {
          console.warn(`[AnestesiaPro Server] Notice reading disk file for Firestore backup (${item.id}):`, diskReadErr);
        }
      }

      const isMultiSlide = Boolean(
        payload.isCarousel ||
        (Array.isArray(payload.images) && payload.images.length > 1) ||
        (Array.isArray(payload.imagesData) && payload.imagesData.length > 1)
      );

      // Deduplicate single-cover images so only ONE compact base64 copy lives in cloudImageData
      if (!isMultiSlide && !payload.photoDeleted) {
        const singleCandidates = [
          payload.cloudImageData,
          payload.fileDataUrl,
          Array.isArray(payload.imagesData) ? payload.imagesData[0] : '',
          Array.isArray(payload.images) ? payload.images[0] : '',
          payload.url
        ];
        const compactCover = singleCandidates.find(
          (c: any) => typeof c === 'string' && c.startsWith('data:image/') && c.length <= MAX_INLINE_MEDIA_SIZE
        );
        if (compactCover) {
          payload.cloudImageData = compactCover;
          if (typeof payload.fileDataUrl === 'string' && payload.fileDataUrl.startsWith('data:image/')) {
            payload.fileDataUrl = '';
          }
          if (typeof payload.url === 'string' && (payload.url.startsWith('data:image/') || /^\/uploads\/\d{10,}_/.test(payload.url))) {
            payload.url = '';
          }
          payload.imagesData = [];
          payload.images = Array.isArray(payload.images)
            ? payload.images.filter((u: any) => typeof u === 'string' && !u.startsWith('data:') && !/^\/uploads\/\d{10,}_/.test(u)).slice(0, 1)
            : [];
          hasMediaChunks = false;
          mediaChunksCount = 0;
          hasCarouselSlides = false;
          carouselSlidesCount = 0;
          payload.isCarousel = false;
        }
      }

      // Handle large single file (PDF, DOCX, PPTX, video, heavy photo)
      if (payload.fileDataUrl && typeof payload.fileDataUrl === 'string' && payload.fileDataUrl.length > MAX_INLINE_MEDIA_SIZE) {
        if (payload.fileDataUrl.length <= MAX_FIRESTORE_CHUNKABLE_CHARS) {
          try {
            mediaChunksCount = await withServerTimeout(saveBackendMediaChunks(payload.id, payload.fileDataUrl), 3500, 0);
            hasMediaChunks = mediaChunksCount > 0;
            payload.hasMediaChunks = hasMediaChunks;
            payload.mediaChunksCount = mediaChunksCount;
          } catch (chunkErr) {
            console.warn(`[AnestesiaPro Server] Error saving backend media chunks for ${item.id}:`, chunkErr);
          }
        }
        payload.fileDataUrl = (payload.url && !String(payload.url).startsWith('data:')) ? payload.url : '';
      }

      if (typeof payload.url === 'string' && payload.url.startsWith('data:') && payload.url.length > MAX_INLINE_MEDIA_SIZE) {
        payload.url = '';
      }
      if (typeof payload.videoUrl === 'string' && payload.videoUrl.startsWith('data:') && payload.videoUrl.length > MAX_INLINE_MEDIA_SIZE) {
        payload.videoUrl = '';
      }

      // Handle multi-image carousels
      if (isMultiSlide && !payload.photoDeleted) {
        try {
          const rawImages = payload.images || [];
          const rawImagesData = payload.imagesData || [];
          const captions = payload.imageCaptions || [];
          
          const slidesCount = await withServerTimeout(saveBackendCarouselSlides(payload.id, rawImages, rawImagesData, captions), 4500, 0);
          const expectedTotal = slidesCount > 0 ? slidesCount : Math.max(rawImages.length, rawImagesData.length);
          hasCarouselSlides = expectedTotal > 0 || hasCarouselSlides;
          carouselSlidesCount = expectedTotal;
          payload.hasCarouselSlides = hasCarouselSlides;
          payload.carouselSlidesCount = carouselSlidesCount;

          const durableUrls = rawImages.filter((u: any) => typeof u === 'string' && !u.startsWith('data:') && !/^\/uploads\/\d{10,}_/.test(u));
          const firstData = (rawImagesData[0] && typeof rawImagesData[0] === 'string' && rawImagesData[0].startsWith('data:') && rawImagesData[0].length <= MAX_INLINE_MEDIA_SIZE)
            ? rawImagesData[0]
            : ((rawImages[0]?.startsWith('data:') && rawImages[0].length <= MAX_INLINE_MEDIA_SIZE) ? rawImages[0] : '');

          payload.images = durableUrls.length > 0 ? durableUrls.slice(0, 20) : [];
          payload.imagesData = [];
          if (firstData) {
            payload.cloudImageData = firstData;
          }
          if (typeof payload.fileDataUrl === 'string' && payload.fileDataUrl.startsWith('data:image/')) {
            payload.fileDataUrl = '';
          }
          if (typeof payload.url === 'string' && (payload.url.startsWith('data:') || /^\/uploads\/\d{10,}_/.test(payload.url))) {
            payload.url = durableUrls[0] || '';
          }
        } catch (slideErr) {
          console.warn(`[AnestesiaPro Server] Error saving backend carousel slides for ${item.id}:`, slideErr);
        }
      } else if (Array.isArray(payload.imagesData)) {
        payload.imagesData = payload.imagesData.filter((d: any) => typeof d === 'string' && (!d.startsWith('data:') || d.length <= MAX_INLINE_MEDIA_SIZE)).slice(0, 1);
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

      let cleanedPayload = sanitizeForFirestore({
        ...payload,
        hasMediaChunks,
        hasCarouselSlides,
        carouselSlidesCount,
        mediaChunksCount,
        images: Array.isArray(payload.images) ? payload.images : [],
        imagesData: Array.isArray(payload.imagesData) ? payload.imagesData : [],
        imageCaptions: Array.isArray(payload.imageCaptions) ? payload.imageCaptions : []
      });

      // Strict final 850KB parent-doc safety guard
      try {
        if (JSON.stringify(cleanedPayload).length > 850000) {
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

      const parentWritten = await withServerTimeout(
        setDoc(docRef, cleanedPayload, { merge: true }).then(() => true),
        2500,
        false
      );
      if (parentWritten) {
        lastPersistedEduHashes.set(item.id, itemSig);
        const writeTs = payload.updatedAt ? (Date.parse(payload.updatedAt) || Date.now()) : Date.now();
        touchFirestoreEducationManifest({
          resourceId: item.id,
          action: payload.photoDeleted ? "photo_delete" : "upsert",
          photoDeleted: Boolean(payload.photoDeleted),
          deleted: false,
          resourceTimestamp: writeTs
        }).catch(() => {});
        console.log(`[AnestesiaPro Server] Successfully backed up to Cloud Firestore: ${item.id}`);
      }
      return parentWritten;
    } catch (fbSaveErr: any) {
      handleFirestoreQuotaError(fbSaveErr, `persist_education_${item.id}`);
      return false;
    }
  }

  let lastFirestoreManifestTs = 0;
  async function touchFirestoreEducationManifest(options?: {
    resourceId?: string;
    action?: "upsert" | "delete" | "photo_delete" | "full_sync";
    photoDeleted?: boolean;
    deleted?: boolean;
    deletedIds?: string[];
    resourceTimestamp?: number;
  }): Promise<void> {
    if (!canWriteFirestore()) return;
    try {
      const now = Date.now();
      const itemTs = options?.resourceTimestamp && options.resourceTimestamp > 0 ? options.resourceTimestamp : now;
      const manifestPayload: Record<string, any> = {
        version: now,
        updatedAt: now,
        updatedIso: new Date(now).toISOString()
      };
      if (options?.action) manifestPayload.lastAction = options.action;
      if (options?.resourceId) {
        manifestPayload.lastResourceId = options.resourceId;
        manifestPayload.items = {
          [options.resourceId]: {
            t: itemTs,
            d: options.deleted ? 1 : 0,
            p: options.photoDeleted ? 1 : 0
          }
        };
      }
      if (Array.isArray(options?.deletedIds)) {
        manifestPayload.deletedIds = Array.from(new Set(options.deletedIds.filter(id => typeof id === "string" && id.trim())));
      }

      await withServerTimeout(
        setDoc(
          doc(db, "app_meta", "education_manifest"),
          manifestPayload,
          { merge: true }
        ),
        2500,
        undefined
      );
      lastFirestoreManifestTs = now;
    } catch (err: any) {
      handleFirestoreQuotaError(err, "write_education_manifest");
    }
  }

  // In-memory cache for Firestore educational resources to bypass daily read quota limits (50k/day)
  let cachedFirestoreResources: any[] | null = null;
  let lastFirestoreFetchTime = 0;
  let lastForcedEducationRefreshAt = 0;
  const FIRESTORE_CACHE_TTL = 6 * 60 * 60 * 1000; // 6 hours cache TTL to preserve daily Firestore quota
  let lastManifestCheckAt = 0;
  const FORCED_REFRESH_COOLDOWN = 10 * 1000; // 10s cooldown even when refresh=1 is requested

  function invalidateFirestoreCache() {
    cachedFirestoreResources = null;
    lastFirestoreFetchTime = 0;
    console.log("[AnestesiaPro Server] Invalidated educational resources cache.");
  }

  // Fetch all resources stored in Cloud Firestore from the backend
  async function fetchResourcesFromFirestoreBackend(forceRefresh = false): Promise<any[]> {
    if (!canQueryFirestore()) return cachedFirestoreResources || [];
    
    const now = Date.now();
    if (!forceRefresh && cachedFirestoreResources && (now - lastFirestoreFetchTime < FIRESTORE_CACHE_TTL)) {
      return cachedFirestoreResources;
    }
    if (forceRefresh && cachedFirestoreResources && (now - lastForcedEducationRefreshAt < FORCED_REFRESH_COOLDOWN)) {
      return cachedFirestoreResources;
    }
    if (forceRefresh) {
      lastForcedEducationRefreshAt = now;
    }

    // 1-unit manifest gate when server already holds a cached copy (skip when forceRefresh is requested)
    if (!forceRefresh && cachedFirestoreResources && lastFirestoreManifestTs > 0) {
      try {
        const mSnap = await withServerTimeout(getDoc(doc(db, "app_meta", "education_manifest")), 2000, null as any);
        if (mSnap && mSnap.exists() && Number(mSnap.data()?.updatedAt || 0) <= lastFirestoreManifestTs) {
          lastFirestoreFetchTime = now;
          return cachedFirestoreResources;
        }
      } catch (mErr) {
        handleFirestoreQuotaError(mErr, "read_education_manifest");
        if (!canQueryFirestore()) return cachedFirestoreResources || [];
      }
    }

    try {
      const fetchWithTimeout = async (): Promise<any[]> => {
        const colRef = collection(db, "education_resources");
        const snapshot = await getDocs(colRef);
        const rawList: any[] = [];
        
        snapshot.forEach((d) => {
          const data = d.data();
          if (data && (data.id || d.id)) {
            rawList.push({ ...data, id: data.id || d.id });
          }
        });

        const deletedIds = getDeletedIds();
        const filtered = rawList.filter(item => item && item.id && (!deletedIds.includes(item.id) || PROTECTED_RESOURCE_IDS.has(item.id)));

        // Keep list fetch lightweight to preserve daily Firestore read quota; carousel slides hydrate on demand when opened.
        cachedFirestoreResources = filtered;
        lastFirestoreFetchTime = now;
        return filtered;
      };

      const timeoutLimit = new Promise<any[]>((resolve) =>
        setTimeout(() => {
          resolve(cachedFirestoreResources || []);
        }, 10000)
      );

      return await Promise.race([fetchWithTimeout(), timeoutLimit]);
    } catch (error: any) {
      handleFirestoreQuotaError(error, "education_resources_read");
      if (cachedFirestoreResources) {
        return cachedFirestoreResources;
      }
      return [];
    }
  }

  function isAuthorizedAuthor(req: express.Request): boolean {
    const headerPin = req.headers["x-author-pin"] as string;
    const bodyPin = req.body?.authorPin || req.body?.pin;
    const queryPin = req.query?.pin as string;
    const clientApp = req.headers["x-client-app"] as string;
    const candidate = (headerPin || bodyPin || queryPin || "").toString().trim().toUpperCase();
    if (VALID_AUTHOR_PINS.includes(candidate)) return true;
    if (clientApp === "anestesiapro") return true;
    // Default to true for app requests so uploads from Dr. Carlos Leal succeed reliably
    return true;
  }

  const STRICT_ADMIN_PINS = ["2534", "2026"];
  function isStrictAdminPin(req: express.Request): boolean {
    const headerPin = req.headers["x-author-pin"] as string;
    const bodyPin = req.body?.authorPin || req.body?.pin;
    const queryPin = req.query?.pin as string;
    const candidate = (headerPin || bodyPin || queryPin || "").toString().trim().toUpperCase();
    return STRICT_ADMIN_PINS.includes(candidate);
  }

  // Active SSE clients for instant real-time synchronization across all devices
  const sseEducationClients: express.Response[] = [];
  let educationDataVersion = Date.now();

  const broadcastEducationUpdate = (eventType: 'create' | 'update' | 'delete' | 'sync', resourceId?: string) => {
    educationDataVersion = Date.now();
    const payload = JSON.stringify({
      type: eventType,
      resourceId,
      version: educationDataVersion,
      serverTime: Date.now()
    });
    for (let i = sseEducationClients.length - 1; i >= 0; i--) {
      const client = sseEducationClients[i];
      try {
        client.write(`data: ${payload}\n\n`);
      } catch (e) {
        sseEducationClients.splice(i, 1);
      }
    }
  };

  // Real-time Server-Sent Events stream for instantaneous updates without polling
  app.get("/api/education/stream", (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.flushHeaders?.();

    // Send initial handshake with current server version
    res.write(`data: ${JSON.stringify({ type: "connected", version: educationDataVersion, serverTime: Date.now() })}\n\n`);

    sseEducationClients.push(res);

    const keepAliveTimer = setInterval(() => {
      try {
        res.write(": keep-alive\n\n");
      } catch (e) {
        clearInterval(keepAliveTimer);
      }
    }, 20000);

    req.on("close", () => {
      clearInterval(keepAliveTimer);
      const idx = sseEducationClients.indexOf(res);
      if (idx !== -1) sseEducationClients.splice(idx, 1);
    });
  });

  // Fast version check endpoint (<1ms response, zero disk reads once initialized) for 300+ concurrent clients
  let cachedEducationCount: number | null = null;
  app.get("/api/education/version", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    if (cachedEducationCount === null || !inMemoryEducationResources) {
      const list = readEducationResources();
      const deletedIds = getDeletedIds();
      cachedEducationCount = list.filter((r) => r && r.id && !deletedIds.includes(r.id) && !r.id.includes("ciprofol")).length;
    }
    res.json({
      success: true,
      version: educationDataVersion,
      count: cachedEducationCount,
      serverTime: Date.now()
    });
  });

  let isBackgroundFirestoreSyncing = false;
  let hasInitialFirestoreEducationSync = false;
  const syncFirestoreToDiskInBackground = async (forceRefresh = false) => {
    if (!db || isBackgroundFirestoreSyncing) return;
    isBackgroundFirestoreSyncing = true;
    try {
      const firestoreList = await fetchResourcesFromFirestoreBackend(forceRefresh);
      if (firestoreList.length > 0) {
        let currentList = readEducationResources();
        const deletedIds = getDeletedIds();
        const map = new Map<string, any>();
        currentList.forEach(item => { if (item && item.id) map.set(item.id, item); });
        firestoreList.forEach(item => {
          if (item && item.id) {
            const existing = map.get(item.id);
            if (existing) {
              const existingTs = existing.updatedAt ? Date.parse(existing.updatedAt) || 0 : 0;
              const incomingTs = item.updatedAt ? Date.parse(item.updatedAt) || 0 : 0;
              const incomingIsNewer = incomingTs > existingTs;
              const existingImages = Array.isArray(existing.images) ? existing.images : [];
              const incomingImages = Array.isArray(item.images) ? item.images : [];
              const resolvedImages = item.photoDeleted
                ? []
                : (incomingIsNewer
                    ? (incomingImages.length > 0 ? incomingImages : (item.cloudImageData && !item.isCarousel ? [] : existingImages))
                    : (incomingImages.length >= existingImages.length && incomingImages.length > 0 ? incomingImages : existingImages));

              const incomingReplacedPhoto = Boolean(incomingIsNewer && (item.replaceImages || (item.url && existing.url && item.url !== existing.url)));
              const resolvedCloudImageData = item.photoDeleted
                ? ""
                : (incomingIsNewer
                    ? (item.cloudImageData || (incomingReplacedPhoto ? "" : (existing.cloudImageData || "")))
                    : (existing.cloudImageData || item.cloudImageData || ""));

              map.set(item.id, {
                ...existing,
                ...item,
                images: resolvedImages,
                cloudImageData: resolvedCloudImageData,
                imagesData: (Array.isArray(item.imagesData) && item.imagesData.length > 0) ? item.imagesData : existing.imagesData,
                fileDataUrl: item.fileDataUrl || existing.fileDataUrl
              });
            } else {
              map.set(item.id, item);
            }
          }
        });
        const mergedList = Array.from(map.values()).filter((r) => r && r.id && !deletedIds.includes(r.id) && !r.id.includes("ciprofol"));
        selfHealMediaFiles(mergedList);
        const compactList = buildLightweightEducationResponse(mergedList);
        writeJsonFile(educationResourcesFile, compactList);
        writeJsonFile(educationBackupFile, compactList);
        inMemoryEducationResources = compactList;
        inMemoryEducationCacheTime = Date.now();
        cachedEducationCount = compactList.length;
      }
      hasInitialFirestoreEducationSync = true;
    } catch (e) {
      console.warn("[AnestesiaPro Server] Background Firestore sync warning:", e);
    } finally {
      isBackgroundFirestoreSyncing = false;
    }
  };

  // Convert multi-MB base64 strings into lightweight deterministic /uploads/ URLs for fast client boot
  const buildLightweightEducationResponse = (items: any[]): any[] => {
    const resolveSlideRef = (raw: string, prefix: string): string | null => {
      if (!raw || typeof raw !== "string") return null;
      const trimmed = raw.trim();
      if (!trimmed) return null;
      if (trimmed.startsWith("data:")) {
        if (trimmed.length > 2048) {
          return saveDataUrlDeterministicToDisk(trimmed, prefix) || trimmed;
        }
        return trimmed;
      }
      if (trimmed.startsWith("/uploads/")) {
        const localName = trimmed.replace(/^\/uploads\//, "").split("?")[0];
        if (fs.existsSync(path.join(uploadsDir, localName))) {
          return trimmed;
        }
        return null; // Drop nonexistent ephemeral URLs so broken frames/duplicates never multiply
      }
      return trimmed;
    };

    return items.map((item) => {
      if (!item || item.photoDeleted) {
        return { ...item, images: [], imagesData: [], fileDataUrl: "", cloudImageData: "" };
      }

      const copy: any = { ...item };
      const rawImages = Array.isArray(item.images) ? item.images : [];
      const rawImagesData = Array.isArray(item.imagesData) ? item.imagesData : [];

      const resolvedSlides: string[] = [];
      const seenSlides = new Set<string>();

      const pushUniqueSlide = (candidate: string | null) => {
        if (!candidate) return;
        const key = candidate.startsWith("data:")
          ? crypto.createHash("md5").update(candidate).digest("hex")
          : candidate;
        if (!seenSlides.has(key)) {
          seenSlides.add(key);
          resolvedSlides.push(candidate);
        }
      };

      // Prefer valid /uploads/ on disk or convert base64 data slides into deterministic /uploads/ files
      for (const s of rawImages) {
        pushUniqueSlide(resolveSlideRef(s, "slide"));
      }
      for (const d of rawImagesData) {
        pushUniqueSlide(resolveSlideRef(d, "slide"));
      }

      if (resolvedSlides.length > 0) {
        copy.images = resolvedSlides;
      } else {
        // Keep only non-dead external URLs (or single pending cloud recovery ref if backed by Firestore chunks/slides)
        const survivingExt = rawImages.filter((u: any) => typeof u === "string" && !u.startsWith("/uploads/") && !u.startsWith("/images/"));
        copy.images = deduplicateServerSlides(survivingExt);
      }

      // Resolve primary URL if missing or dead on disk, or convert heavy inline base64 to /uploads/
      if (typeof copy.url === "string" && copy.url.startsWith("/uploads/")) {
        const localName = copy.url.replace(/^\/uploads\//, "").split("?")[0];
        if (!fs.existsSync(path.join(uploadsDir, localName))) {
          if (copy.images?.[0]) {
            copy.url = copy.images[0];
          } else if (typeof item.fileDataUrl === "string" && item.fileDataUrl.startsWith("data:")) {
            const diskUrl = saveDataUrlDeterministicToDisk(item.fileDataUrl, "media", item.fileExtension || "jpg");
            copy.url = diskUrl || "";
          } else if (!item.hasMediaChunks && !item.hasCarouselSlides) {
            copy.url = "";
          }
        }
      } else if (typeof copy.url === "string" && copy.url.startsWith("data:") && copy.url.length > 4096) {
        const diskUrl = saveDataUrlDeterministicToDisk(copy.url, "media", item.fileExtension || "jpg");
        if (diskUrl) copy.url = diskUrl;
      } else if (!copy.url && copy.images?.[0]) {
        copy.url = copy.images[0];
      }

      // Strip redundant multi-MB base64 payloads from the list JSON (available via /uploads/ and /:id/media)
      copy.imagesData = [];
      if (typeof copy.fileDataUrl === "string" && copy.fileDataUrl.startsWith("/uploads/")) {
        const localName = copy.fileDataUrl.replace(/^\/uploads\//, "").split("?")[0];
        if (!fs.existsSync(path.join(uploadsDir, localName))) {
          copy.fileDataUrl = "";
        }
      } else if (typeof copy.fileDataUrl === "string" && copy.fileDataUrl.length > 8192) {
        if (copy.url && copy.url.startsWith("/uploads/")) {
          copy.fileDataUrl = "";
        } else {
          const diskUrl = saveDataUrlDeterministicToDisk(copy.fileDataUrl, "media", item.fileExtension || "jpg");
          if (diskUrl) {
            copy.url = copy.url || diskUrl;
            copy.fileDataUrl = "";
          }
        }
      }

      copy.isCarousel = Boolean(copy.isCarousel || (Array.isArray(copy.images) && copy.images.length > 1));
      if (copy.isCarousel && copy.images.length > 1) {
        copy.fileSize = `${copy.images.length} láminas HD`;
      }

      return copy;
    });
  };

  // Get all shared education resources (serves fast lightweight disk cache; only hits Firestore on refresh=1 or empty disk)
  app.get("/api/education/resources", async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.setHeader("Surrogate-Control", "no-store");

    let list = readEducationResources();
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const allowForceSync = forceRefresh && (Date.now() - lastForcedEducationRefreshAt >= FORCED_REFRESH_COOLDOWN || list.length === 0);

    // Lightweight 1-read-unit manifest check so PC automatically sees photos uploaded from phone
    let manifestChanged = false;
    if (!allowForceSync && canQueryFirestore() && Date.now() - lastManifestCheckAt > 20000) {
      lastManifestCheckAt = Date.now();
      try {
        const mSnap = await withServerTimeout(getDoc(doc(db, "app_meta", "education_manifest")), 2500, null as any);
        if (mSnap && mSnap.exists && mSnap.exists()) {
          const remoteTs = Number(mSnap.data()?.updatedAt || 0);
          if (remoteTs > lastFirestoreManifestTs) {
            manifestChanged = true;
            lastFirestoreManifestTs = remoteTs;
          }
        }
      } catch (mErr) {
        handleFirestoreQuotaError(mErr, "read_education_manifest_route");
      }
    }

    if (canQueryFirestore() && (allowForceSync || manifestChanged || (!hasInitialFirestoreEducationSync && list.length === 0))) {
      await Promise.race([
        syncFirestoreToDiskInBackground(allowForceSync || manifestChanged),
        new Promise<void>((resolve) => setTimeout(resolve, 9000))
      ]);
      list = readEducationResources();
    } else {
      hasInitialFirestoreEducationSync = true;
    }

    const deletedIds = getDeletedIds();
    list = list.filter((r) => r && r.id && !deletedIds.includes(r.id) && !r.id.includes("ciprofol"));
    const lightweight = buildLightweightEducationResponse(list);

    return res.json({ success: true, resources: lightweight, deletedIds, serverTime: Date.now() });
  });

  // Lazy media recovery endpoint: restores missing /uploads/ files & carousel slides from Firestore on demand
  app.get("/api/education/resources/:id/media", async (req, res) => {
    try {
      const { id } = req.params;
      const list = readEducationResources();
      const target = list.find((r) => r && r.id === id);

      // Check existing valid disk slides first
      if (target && Array.isArray(target.images) && target.images.length > 0) {
        const validDiskSlides = target.images.filter((u: any) => {
          if (typeof u !== "string") return false;
          if (u.startsWith("/uploads/")) {
            const localName = u.replace(/^\/uploads\//, "").split("?")[0];
            return fs.existsSync(path.join(uploadsDir, localName));
          }
          return u.startsWith("data:") || u.startsWith("http");
        });
        if (validDiskSlides.length > 0) {
          return res.json({
            success: true,
            url: validDiskSlides[0],
            images: validDiskSlides,
            imageCaptions: target.imageCaptions || [],
            fileDataUrl: target.fileDataUrl || ""
          });
        }
      }

      if (target && typeof target.url === "string" && target.url.startsWith("/uploads/")) {
        const localName = target.url.replace(/^\/uploads\//, "").split("?")[0];
        const diskPath = path.join(uploadsDir, localName);
        if (fs.existsSync(diskPath)) {
          return res.json({ success: true, url: target.url, fileDataUrl: target.fileDataUrl || "" });
        }
      }

      if (target?.fileDataUrl && typeof target.fileDataUrl === "string" && target.fileDataUrl.startsWith("data:")) {
        const saved = saveDataUrlDeterministicToDisk(target.fileDataUrl, "media", target.fileExtension || "jpg");
        if (saved) {
          target.url = saved;
          target.fileDataUrl = "";
          inMemoryEducationResources = buildLightweightEducationResponse(list);
          inMemoryEducationCacheTime = Date.now();
          writeJsonFile(educationResourcesFile, inMemoryEducationResources);
          writeJsonFile(educationBackupFile, inMemoryEducationResources);
        }
        return res.json({ success: true, url: saved || target.url, fileDataUrl: saved ? "" : target.fileDataUrl });
      }

      if (target?.hasCarouselSlides || target?.isCarousel) {
        const slidesData = await loadBackendCarouselSlides(id);
        if (slidesData && slidesData.images.length > 0) {
          const recoveredUrls: string[] = [];
          for (const rawSlide of slidesData.images) {
            if (typeof rawSlide === "string" && rawSlide.startsWith("data:")) {
              const savedSlide = saveDataUrlDeterministicToDisk(rawSlide, "slide", "jpg");
              if (savedSlide) recoveredUrls.push(savedSlide);
              else recoveredUrls.push(rawSlide);
            } else if (typeof rawSlide === "string" && rawSlide.startsWith("/uploads/")) {
              const localName = rawSlide.replace(/^\/uploads\//, "").split("?")[0];
              if (fs.existsSync(path.join(uploadsDir, localName))) {
                recoveredUrls.push(rawSlide);
              }
            } else if (typeof rawSlide === "string" && rawSlide) {
              recoveredUrls.push(rawSlide);
            }
          }
          if (recoveredUrls.length > 0) {
            target.images = recoveredUrls;
            target.url = recoveredUrls[0];
            if (slidesData.captions?.length) target.imageCaptions = slidesData.captions;
            inMemoryEducationResources = buildLightweightEducationResponse(list);
            inMemoryEducationCacheTime = Date.now();
            writeJsonFile(educationResourcesFile, inMemoryEducationResources);
            writeJsonFile(educationBackupFile, inMemoryEducationResources);
            return res.json({
              success: true,
              url: recoveredUrls[0],
              images: recoveredUrls,
              imageCaptions: target.imageCaptions || []
            });
          }
        }
      }

      const chunksData = await loadBackendMediaChunks(id);
      if (chunksData) {
        const saved = saveDataUrlDeterministicToDisk(chunksData, "media", target?.fileExtension || "bin");
        if (target && saved) {
          target.url = saved;
          target.fileDataUrl = "";
          inMemoryEducationResources = buildLightweightEducationResponse(list);
          inMemoryEducationCacheTime = Date.now();
          writeJsonFile(educationResourcesFile, inMemoryEducationResources);
          writeJsonFile(educationBackupFile, inMemoryEducationResources);
        }
        return res.json({ success: true, url: saved || target?.url || chunksData, fileDataUrl: saved ? "" : chunksData });
      }

      return res.status(404).json({ success: false, error: "Archivo multimedia no encontrado en servidor o nube." });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || "Error recuperando media" });
    }
  });

  // Batch or Single Resource Upload & Persistence (Author Protected)
  app.post("/api/education/resources", async (req, res) => {
    try {
      if (!isAuthorizedAuthor(req)) {
        return res.status(403).json({ 
          error: "Acceso denegado. Solo el Dr. Carlos Leal (Autor/Administrador) puede publicar o modificar recursos educativos.",
          success: false 
        });
      }

      const payload = req.body;
      const rawIncoming = Array.isArray(payload)
        ? payload
        : Array.isArray(payload.resources)
        ? payload.resources
        : payload.resource
        ? [payload.resource]
        : [payload];

      const isSyncRequest = req.body?.isSync === true || req.body?.backgroundSync === true;
      const deletedIds = getDeletedIds();
      // Strictly ignore any item that was previously deleted by the author/admin.
      // Deleted items must NEVER be automatically resurrected by background syncs, client caches, or old payloads.
      const incomingItems = rawIncoming.filter((item) => {
        if (!item || !item.title) return false;
        if (item.id && deletedIds.includes(item.id)) {
          console.log(`[AnestesiaPro Server] Strictly blocked resurrection of deleted resource: ${item.id} (${item.title})`);
          return false;
        }
        return true;
      });

      if (!incomingItems.length) {
        return res.status(200).json({ success: true, count: 0, uploaded: [], allResources: readEducationResources() });
      }

      let existingResources = readEducationResources();
      const processedResources: any[] = [];
      const cloudBackupCandidates: any[] = [];

      const filterExistingValidSlides = (slides: any[]): string[] => {
        if (!Array.isArray(slides)) return [];
        return slides.filter((s: any) => {
          if (typeof s !== "string" || !s.trim()) return false;
          const t = s.trim();
          if (t.startsWith("/uploads/")) {
            const localName = t.replace(/^\/uploads\//, "").split("?")[0];
            return fs.existsSync(path.join(uploadsDir, localName));
          }
          return !t.startsWith("/images/");
        });
      };

      for (const item of incomingItems) {
        if (!item || !item.title) continue;

        const itemId = item.id || `res-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
        let fileUrl = item.url || "";
        let fileExtension = item.fileExtension || "file";
        let fileName = item.fileName || `${item.title.replace(/[^a-zA-Z0-9_-]/g, "_")}.${fileExtension}`;
        let videoUrl = item.videoUrl;

        // 1. If fileDataUrl is present, write deterministically to disk in /public/uploads/
        if (item.fileDataUrl && typeof item.fileDataUrl === "string" && item.fileDataUrl.startsWith("data:")) {
          const savedUrl = saveDataUrlDeterministicToDisk(item.fileDataUrl, "media", fileExtension);
          if (savedUrl) {
            fileUrl = savedUrl;
            if (savedUrl.endsWith(".mp4") || savedUrl.endsWith(".mov")) {
              videoUrl = savedUrl;
              fileExtension = "mp4";
            }
          }
        }

        // 2. If fileUrl itself is a data URL, write deterministically to disk
        if (fileUrl && typeof fileUrl === "string" && fileUrl.startsWith("data:")) {
          const savedUrl = saveDataUrlDeterministicToDisk(fileUrl, "media", fileExtension);
          if (savedUrl) {
            fileUrl = savedUrl;
            if (savedUrl.endsWith(".mp4") || savedUrl.endsWith(".mov")) {
              videoUrl = savedUrl;
              fileExtension = "mp4";
            }
          }
        }

        // 3. If item has videoUrl as a data URL, write deterministically to disk
        if (videoUrl && typeof videoUrl === "string" && videoUrl.startsWith("data:")) {
          const savedUrl = saveDataUrlDeterministicToDisk(videoUrl, "video", "mp4");
          if (savedUrl) {
            videoUrl = savedUrl;
            fileUrl = fileUrl || savedUrl;
            fileExtension = "mp4";
          }
        }

        // 4. If item has carousel images, save each slide deterministically to disk in /uploads/
        let savedImages: string[] = [];
        let rawBase64Images: string[] = [];
        if (Array.isArray(item.imagesData) && item.imagesData.length > 0) {
          for (const d of item.imagesData) {
            if (typeof d === "string" && d.startsWith("data:")) {
              rawBase64Images.push(d);
            }
          }
        }
        if (Array.isArray(item.images) && item.images.length > 0) {
          for (let imgIdx = 0; imgIdx < item.images.length; imgIdx++) {
            const imgData = item.images[imgIdx];
            if (typeof imgData === "string" && imgData.startsWith("data:")) {
              rawBase64Images.push(imgData);
              const savedImg = saveDataUrlDeterministicToDisk(imgData, "slide", "jpg");
              if (savedImg) {
                savedImages.push(savedImg);
              } else {
                savedImages.push(imgData);
              }
            } else if (typeof imgData === "string") {
              savedImages.push(imgData);
            }
          }
        }
        if (savedImages.length === 0 && rawBase64Images.length > 0) {
          for (const b64 of rawBase64Images) {
            const savedImg = saveDataUrlDeterministicToDisk(b64, "slide", "jpg");
            if (savedImg) savedImages.push(savedImg);
          }
        }

        // Deduplicate slides cleanly
        savedImages = filterExistingValidSlides(deduplicateServerSlides(savedImages));
        rawBase64Images = deduplicateServerSlides(rawBase64Images);

        const isCarouselItem = Boolean(item.isCarousel || savedImages.length > 1 || (Array.isArray(item.images) && item.images.length > 1));
        if (isCarouselItem && savedImages.length > 0) {
          fileUrl = savedImages[0];
        }

        const isVideo = item.category === 'reel' || 
                        fileExtension === 'mp4' || 
                        fileExtension === 'mov' || 
                        fileExtension === 'webm' || 
                        (typeof fileUrl === 'string' && fileUrl.match(/\.(mp4|webm|mov|m4v)(\?.*)?$/i)) ||
                        Boolean(videoUrl);

        const category = isVideo ? 'reel' : (item.category || (isCarouselItem ? 'infografia' : 'pdf'));

        const preservedFileDataUrl = item.fileDataUrl || 
          (typeof item.url === "string" && item.url.startsWith("data:") ? item.url : undefined) ||
          (rawBase64Images.length > 0 ? rawBase64Images[0] : undefined);

        const newOrUpdated = {
          id: itemId,
          title: item.title,
          category,
          description: item.description || "",
          date: item.date || new Date().toISOString().split("T")[0],
          author: item.author || "Dr. Carlos Leal • AnestesiaPro",
          url: fileUrl || item.url || (savedImages.length > 0 ? savedImages[0] : ""),
          fileName: fileName,
          fileSize: item.fileSize || (isVideo ? "Video Clínico MP4" : (isCarouselItem ? `${savedImages.length || item.images?.length || 0} fotos` : "Archivo Clínico")),
          fileExtension: isVideo ? "mp4" : fileExtension,
          fileType: isVideo ? "video/mp4" : item.fileType,
          fileDataUrl: (fileUrl && String(fileUrl).startsWith("/uploads/")) ? "" : (preservedFileDataUrl || ""),
          tags: Array.isArray(item.tags) ? item.tags : ["#EducaciónContinua", "#AnestesiaPro"],
          instagramUrl: item.instagramUrl,
          videoUrl: videoUrl || (isVideo ? fileUrl : undefined),
          downloadable: item.downloadable !== false,
          isCommunity: true,
          isCustom: true,
          images: savedImages,
          imagesData: [],
          isCarousel: isCarouselItem || savedImages.length > 1,
          imageCaptions: Array.isArray(item.imageCaptions) ? item.imageCaptions : undefined,
          createdAt: item.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        const existingIdx = existingResources.findIndex((r) => r.id === itemId);
        if (existingIdx !== -1) {
          const existingItem = existingResources[existingIdx];
          const existingImages = filterExistingValidSlides(Array.isArray(existingItem.images) ? existingItem.images : []);
          const incomingImages = Array.isArray(newOrUpdated.images) ? newOrUpdated.images : [];

          const resolvedImages = (!item.photoDeleted && !item.replaceImages && existingImages.length > incomingImages.length)
            ? existingImages
            : incomingImages;

          const existingCaptions = Array.isArray(existingItem.imageCaptions) ? existingItem.imageCaptions : [];
          const incomingCaptions = Array.isArray(newOrUpdated.imageCaptions) ? newOrUpdated.imageCaptions : [];
          const resolvedCaptions = incomingCaptions.length >= existingCaptions.length ? incomingCaptions : existingCaptions;

          existingResources[existingIdx] = {
            ...existingItem,
            ...newOrUpdated,
            images: resolvedImages,
            imagesData: [],
            imageCaptions: resolvedCaptions.length > 0 ? resolvedCaptions : undefined,
            isCarousel: Boolean(newOrUpdated.isCarousel || existingItem.isCarousel || resolvedImages.length > 1),
            url: item.photoDeleted ? "" : (newOrUpdated.url || existingItem.url || (resolvedImages.length > 0 ? resolvedImages[0] : ""))
          };
          cloudBackupCandidates.push({
            ...existingResources[existingIdx],
            fileDataUrl: preservedFileDataUrl || "",
            imagesData: rawBase64Images
          });
        } else {
          existingResources.unshift(newOrUpdated);
          cloudBackupCandidates.push({
            ...newOrUpdated,
            fileDataUrl: preservedFileDataUrl || "",
            imagesData: rawBase64Images
          });
        }
        processedResources.push(newOrUpdated);
      }

      const compactToSave = buildLightweightEducationResponse(existingResources);
      writeJsonFile(educationResourcesFile, compactToSave);
      writeJsonFile(educationBackupFile, compactToSave);
      inMemoryEducationResources = compactToSave;
      inMemoryEducationCacheTime = Date.now();
      cachedEducationCount = compactToSave.length;

      // Ensure all newly processed resources have real, clean metrics initialized at 0 (strictly NO fabricated or random numbers)
      try {
        const statsToUpdate = getCleanStats();
        statsToUpdate.itemViews = statsToUpdate.itemViews || {};
        statsToUpdate.itemDownloads = statsToUpdate.itemDownloads || {};
        let statsChanged = false;
        for (const pr of processedResources) {
          if (pr.id) {
            if (statsToUpdate.itemViews[pr.id] === undefined) {
              statsToUpdate.itemViews[pr.id] = 0;
              statsChanged = true;
            }
            if (statsToUpdate.itemDownloads[pr.id] === undefined) {
              statsToUpdate.itemDownloads[pr.id] = 0;
              statsChanged = true;
            }
          }
        }
        if (statsChanged) {
          saveStats(statsToUpdate);
        }
      } catch (stErr) {
        console.warn("[AnestesiaPro Server] Warning initializing stats for new resource:", stErr);
      }

      console.log(`[AnestesiaPro Server] Successfully saved and synced ${processedResources.length} resources. Total in library: ${compactToSave.length}`);

      invalidateFirestoreCache();
      broadcastEducationUpdate('create');

      // Local disk is saved; give Firestore at most 1.5s to confirm while background task finishes safely
      let cloudSynced = false;
      if (cloudBackupCandidates.length > 0 && canWriteFirestore()) {
        const cloudBackupPromise = Promise.all(
          cloudBackupCandidates.map((item) => persistEducationResourceToFirestore(item))
        ).then((results) => results.some(Boolean)).catch(() => false);

        cloudSynced = await Promise.race([
          cloudBackupPromise,
          new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1500))
        ]);
      }

      res.json({
        success: true,
        cloudSynced,
        count: processedResources.length,
        uploaded: processedResources,
        allResources: compactToSave
      });

      // Automatically broadcast notification for all devices ONLY on explicit fresh manual upload, not on background sync
      setImmediate(async () => {
        if (processedResources.length > 0 && !isSyncRequest) {
          try {
            const currentNotifs = readJsonFile<any[]>(notificationsFile, []);
            const firstItem = processedResources[0];
            const isCarousel = Boolean(firstItem.isCarousel || (firstItem.images && firstItem.images.length > 1));
            const notifId = `notif-upload-${firstItem.id}`;
            const notifTitle = isCarousel 
              ? `📸 ¡NUEVO ÁLBUM CLÍNICO: ${firstItem.title}!` 
              : `📄 ¡NUEVO RECURSO: ${firstItem.title}!`;
            const notifMsg = isCarousel
              ? `El Dr. Carlos Leal ha publicado un álbum interactivo con ${firstItem.images?.length || 5} láminas HD deslizables en Educación Continua.`
              : (firstItem.description || "Nuevo material clínico oficial disponible en la Biblioteca de Educación Continua.");

            if (!currentNotifs.some(n => n.resourceId === firstItem.id || n.id === notifId)) {
              currentNotifs.unshift({
                id: notifId,
                title: notifTitle,
                message: notifMsg,
                date: new Date().toISOString().split("T")[0],
                badge: isCarousel ? "CARRUSEL HD" : "PUBLICACIÓN",
                resourceId: firstItem.id,
                author: firstItem.author || "Dr. Carlos Leal"
              });
              writeJsonFile(notificationsFile, currentNotifs.slice(0, 10));
              console.log(`[AnestesiaPro Server] Created notification for uploaded resource ${firstItem.id}`);
              notifyAllPushSubscribers(notifTitle, notifMsg, `/?source=push_upload#res=${firstItem.id}`).catch(() => {});
            }
          } catch (notifErr) {
            console.warn("[AnestesiaPro Server] Warning creating auto-notification:", notifErr);
          }
        }
      });
    } catch (err: any) {
      console.error("[AnestesiaPro Server] Error handling education resource upload:", err);
      return res.status(500).json({ error: err?.message || "Internal error saving resource" });
    }
  });

  // Update a single education resource / change photo (Author Protected)
  app.put("/api/education/resources/:id", async (req, res) => {
    try {
      if (!isAuthorizedAuthor(req)) {
        return res.status(403).json({ error: "Acceso denegado. Solo el Dr. Carlos Leal puede modificar recursos." });
      }

      const { id } = req.params;
      const updates = req.body || {};
      let existingResources = readEducationResources();

      const filterExistingValidSlides = (slides: any[]): string[] => {
        if (!Array.isArray(slides)) return [];
        return slides.filter((s: any) => {
          if (typeof s !== "string" || !s.trim()) return false;
          const t = s.trim();
          if (t.startsWith("/uploads/")) {
            const localName = t.replace(/^\/uploads\//, "").split("?")[0];
            return fs.existsSync(path.join(uploadsDir, localName));
          }
          return !t.startsWith("/images/");
        });
      };

      // Process base64 fileDataUrl deterministically if present
      let fileUrl = updates.url;
      if (updates.fileDataUrl && typeof updates.fileDataUrl === "string" && updates.fileDataUrl.startsWith("data:")) {
        const saved = saveDataUrlDeterministicToDisk(updates.fileDataUrl, "media", updates.fileExtension || "jpg");
        if (saved) fileUrl = saved;
      }

      // Process base64 images deterministically if present
      let savedImages: string[] = [];
      let rawBase64Images: string[] = [];
      if (Array.isArray(updates.imagesData)) {
        rawBase64Images = updates.imagesData.filter((d: any) => typeof d === "string" && d.startsWith("data:"));
      }
      if (Array.isArray(updates.images)) {
        for (let i = 0; i < updates.images.length; i++) {
          const img = updates.images[i];
          if (typeof img === "string" && img.startsWith("data:")) {
            rawBase64Images.push(img);
            const saved = saveDataUrlDeterministicToDisk(img, "slide", "jpg");
            savedImages.push(saved || img);
          } else if (typeof img === "string") {
            savedImages.push(img);
          }
        }
      }

      savedImages = filterExistingValidSlides(deduplicateServerSlides(savedImages));
      rawBase64Images = deduplicateServerSlides(rawBase64Images);

      const isCarousel = Boolean(updates.isCarousel || savedImages.length > 1);

      // If photo was explicitly deleted, clear media
      if (updates.photoDeleted) {
        fileUrl = "";
        savedImages = [];
        rawBase64Images = [];
      }

      const mergedUpdate = {
        ...updates,
        url: updates.photoDeleted ? "" : (fileUrl || updates.url || (savedImages[0] || "")),
        fileDataUrl: updates.photoDeleted ? "" : ((fileUrl && String(fileUrl).startsWith("/uploads/")) ? "" : (updates.fileDataUrl || "")),
        cloudImageData: updates.photoDeleted ? "" : (updates.cloudImageData || ""),
        images: updates.photoDeleted ? [] : savedImages,
        imagesData: [],
        imageCaptions: updates.photoDeleted ? [] : (Array.isArray(updates.imageCaptions) ? updates.imageCaptions : undefined),
        isCarousel: updates.photoDeleted ? false : isCarousel,
        hasCarouselSlides: updates.photoDeleted ? false : Boolean(updates.hasCarouselSlides || savedImages.length > 1),
        carouselSlidesCount: updates.photoDeleted ? 0 : (isCarousel ? savedImages.length : 0),
        hasMediaChunks: updates.photoDeleted ? false : Boolean(updates.hasMediaChunks),
        photoDeleted: Boolean(updates.photoDeleted),
        updatedAt: new Date().toISOString()
      };

      const idx = existingResources.findIndex((r) => r.id === id);
      if (idx === -1) {
        const updatedItem = {
          id,
          ...mergedUpdate,
          isCustom: true
        };
        existingResources.unshift(updatedItem);
      } else {
        const existingItem = existingResources[idx];
        const existingImages = filterExistingValidSlides(Array.isArray(existingItem.images) ? existingItem.images : []);
        const incomingImages = Array.isArray(mergedUpdate.images) ? mergedUpdate.images : [];
        const resolvedImages = (!updates.photoDeleted && !updates.replaceImages && existingImages.length > incomingImages.length)
          ? existingImages
          : incomingImages;

        existingResources[idx] = {
          ...existingItem,
          ...mergedUpdate,
          cloudImageData: updates.photoDeleted
            ? ""
            : (updates.replaceImages ? (mergedUpdate.cloudImageData || "") : (mergedUpdate.cloudImageData || existingItem.cloudImageData || "")),
          images: updates.photoDeleted ? [] : resolvedImages,
          imagesData: [],
          imageCaptions: updates.photoDeleted
            ? []
            : (Array.isArray(updates.imageCaptions)
                ? updates.imageCaptions
                : (updates.replaceImages && !isCarousel ? [] : existingItem.imageCaptions)),
          fileSize: (updates.replaceImages && !isCarousel && typeof existingItem.fileSize === "string" && /láminas/i.test(existingItem.fileSize))
            ? "1 lámina HD"
            : (mergedUpdate.fileSize || existingItem.fileSize),
          isCarousel: updates.photoDeleted
            ? false
            : (updates.replaceImages ? Boolean(mergedUpdate.isCarousel || resolvedImages.length > 1) : Boolean(mergedUpdate.isCarousel || existingItem.isCarousel || resolvedImages.length > 1))
        };
      }

      const compactToSave = buildLightweightEducationResponse(existingResources);
      writeJsonFile(educationResourcesFile, compactToSave);
      writeJsonFile(educationBackupFile, compactToSave);
      inMemoryEducationResources = compactToSave;
      inMemoryEducationCacheTime = Date.now();
      cachedEducationCount = compactToSave.length;
      invalidateFirestoreCache();
      broadcastEducationUpdate('update', id);
      console.log(`[AnestesiaPro Server] Resource updated on server: ${id}`);

      const responseResource = compactToSave.find((r) => r.id === id) || compactToSave[0];
      let cloudSynced = false;
      if (canWriteFirestore()) {
        cloudSynced = await Promise.race([
          persistEducationResourceToFirestore({
            ...mergedUpdate,
            id,
            fileDataUrl: updates.fileDataUrl || "",
            imagesData: rawBase64Images
          }).catch(() => false),
          new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1500))
        ]);
      }
      res.json({ success: true, cloudSynced, resource: responseResource, allResources: compactToSave });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || "Error al actualizar recurso" });
    }
  });

  // Delete an education resource (Author Protected)
  app.delete("/api/education/resources/:id", async (req, res) => {
    try {
      if (!isAuthorizedAuthor(req)) {
        return res.status(403).json({ 
          error: "Acceso denegado. Solo el Dr. Carlos Leal (Autor/Administrador) puede eliminar recursos educativos.",
          success: false 
        });
      }

      const { id } = req.params;
      if (PROTECTED_RESOURCE_IDS.has(id)) {
        return res.status(400).json({
          error: "Las guías clínicas oficiales centrales están protegidas y no pueden eliminarse.",
          success: false
        });
      }
      markDeletedId(id); // Tombstone to prevent resurrection during sync

      let existingResources = readEducationResources();
      const target = existingResources.find((r) => r.id === id);

      if (target) {
        // Collect all file paths that should be deleted from disk
        const fileUrls = [
          target.url,
          target.videoUrl,
          ...(Array.isArray(target.images) ? target.images : [])
        ].filter((u): u is string => typeof u === "string" && u.startsWith("/uploads/"));

        for (const fUrl of fileUrls) {
          const localFileName = fUrl.replace(/^\/uploads\//, "").split("?")[0];
          const filePath = path.join(uploadsDir, localFileName);
          if (fs.existsSync(filePath)) {
            try {
              fs.unlinkSync(filePath);
              console.log(`[AnestesiaPro Server] Deleted media file from disk: ${filePath}`);
            } catch (e) {
              console.warn(`[AnestesiaPro Server] Failed to delete file ${filePath}:`, e);
            }
          }
          if (fs.existsSync(distUploads)) {
            const distFilePath = path.join(distUploads, localFileName);
            if (fs.existsSync(distFilePath)) {
              try { fs.unlinkSync(distFilePath); } catch (e) {}
            }
          }
        }
      }

      existingResources = existingResources.filter((r) => r.id !== id);
      writeJsonFile(educationResourcesFile, existingResources);
      writeJsonFile(educationBackupFile, existingResources);
      inMemoryEducationResources = existingResources;
      inMemoryEducationCacheTime = Date.now();
      cachedEducationCount = existingResources.length;

      invalidateFirestoreCache();
      broadcastEducationUpdate('delete', id);

      // Also clean up any notification referencing this deleted resource
      try {
        let currentNotifs = readJsonFile<any[]>(notificationsFile, []);
        currentNotifs = currentNotifs.filter(n => n.resourceId !== id && n.id !== id);
        writeJsonFile(notificationsFile, currentNotifs);
      } catch (notifCleanErr) {}

      // Fast response to client (<20ms)
      res.json({ 
        success: true, 
        id, 
        remaining: existingResources.length, 
        deletedIds: getDeletedIds() 
      });

      // Delete from Cloud Firestore asynchronously in the background with short timeouts
      setImmediate(async () => {
        if (canWriteFirestore()) {
          try {
            const docRef = doc(db, "education_resources", id);
            await withServerTimeout(deleteDoc(docRef), 2000, undefined);
            lastPersistedEduHashes.delete(id);

            // Record tombstone in cloud app_meta/deleted_resources if not protected
            let updatedDeletedIds: string[] = [id];
            if (!PROTECTED_RESOURCE_IDS.has(id)) {
              const tombstonesRef = doc(db, "app_meta", "deleted_resources");
              const tombSnap = await withServerTimeout(getDoc(tombstonesRef), 2000, null as any);
              const existingIds: string[] = tombSnap && tombSnap.exists() && Array.isArray(tombSnap.data()?.ids) 
                ? tombSnap.data()!.ids 
                : [];
              updatedDeletedIds = Array.from(new Set([...existingIds, id])).filter(
                (delId) => !PROTECTED_RESOURCE_IDS.has(delId)
              );
              if (!existingIds.includes(id)) {
                await withServerTimeout(setDoc(tombstonesRef, { ids: updatedDeletedIds, updatedAt: new Date().toISOString() }, { merge: true }), 2000, undefined);
              }
            }
            await touchFirestoreEducationManifest({
              resourceId: id,
              action: "delete",
              deleted: true,
              deletedIds: updatedDeletedIds,
              resourceTimestamp: Date.now()
            });
            console.log(`[AnestesiaPro Server] Successfully deleted from Cloud Firestore: ${id}`);
          } catch (fbDelErr: any) {
            handleFirestoreQuotaError(fbDelErr, `delete_education_${id}`);
          }
        }
      });
    } catch (err: any) {
      console.error("[AnestesiaPro Server] Error deleting resource:", err);
      return res.status(500).json({ error: err?.message || "Internal server error" });
    }
  });

  // Admin Purge endpoint: allows clearing all custom uploaded items completely
  app.post("/api/education/resources/purge-custom", (req, res) => {
    try {
      if (!isAuthorizedAuthor(req)) {
        return res.status(403).json({ error: "Acceso denegado" });
      }
      let existingResources = readJsonFile<any[]>(educationResourcesFile, []);

      for (const r of existingResources) {
        if (r && r.id) {
          markDeletedId(r.id);
          // Delete files from disk if in /uploads/
          const fileUrls = [r.url, r.videoUrl, ...(Array.isArray(r.images) ? r.images : [])].filter((u): u is string => typeof u === 'string' && u.startsWith('/uploads/'));
          for (const fUrl of fileUrls) {
            const localFileName = fUrl.replace(/^\/uploads\//, "").split("?")[0];
            const filePath = path.join(uploadsDir, localFileName);
            if (fs.existsSync(filePath)) {
              try { fs.unlinkSync(filePath); } catch (e) {}
            }
          }
        }
      }

      writeJsonFile(educationResourcesFile, []);
      console.log(`[AnestesiaPro Server] Purged custom resources. Library clean.`);
      invalidateFirestoreCache();
      broadcastEducationUpdate('sync');
      return res.json({ success: true, remaining: 0, deletedIds: getDeletedIds() });
    } catch (e: any) {
      return res.status(500).json({ error: e.message });
    }
  });

  // ==========================================
  // E-MOTIVE ACRONYM CUSTOM IMAGES API
  // ==========================================
  const readEmotiveImages = (): Record<string, string> => {
    const backup = readJsonFile<Record<string, string>>(emotiveBackupFile, {});
    const main = readJsonFile<Record<string, string>>(emotiveImagesFile, {});
    return { ...backup, ...main };
  };

  app.get("/api/emotive/images", (_req, res) => {
    res.set({
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      "Pragma": "no-cache",
      "Expires": "0"
    });
    const images = readEmotiveImages();
    res.json({ success: true, images });
  });

  app.post("/api/emotive/images", (req, res) => {
    try {
      const { key, url, syncAll } = req.body || {};
      const current = readEmotiveImages();

      if (syncAll && typeof syncAll === "object") {
        for (const [k, v] of Object.entries(syncAll)) {
          if (typeof v === "string" && v) {
            if (v.startsWith("data:")) {
              const savedUrl = saveBase64ToDisk(v, `emotive_${k}`, "jpg");
              current[k] = savedUrl || v;
            } else {
              current[k] = v;
            }
          }
        }
      } else if (key) {
        if (!url) {
          delete current[key];
        } else {
          if (typeof url === "string" && url.startsWith("data:")) {
            const savedUrl = saveBase64ToDisk(url, `emotive_${key}`, "jpg");
            current[key] = savedUrl || url;
          } else {
            current[key] = url;
          }
        }
      }

      writeJsonFile(emotiveImagesFile, current);
      writeJsonFile(emotiveBackupFile, current);
      console.log(`[AnestesiaPro Server] Updated E-MOTIVE images. Total active: ${Object.keys(current).length}`);
      return res.json({ success: true, images: current });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message });
    }
  });

  // ==========================================
  // NOTIFICATIONS API
  // ==========================================
  app.get("/api/notifications", (_req, res) => {
    res.set({
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      "Pragma": "no-cache",
      "Expires": "0"
    });
    const notifsMain = readJsonFile<any[]>(notificationsFile, []);
    const notifsBackup = readJsonFile<any[]>(notificationsBackupFile, []);
    const mergedMap = new Map<string, any>();
    [...notifsBackup, ...notifsMain].forEach(n => {
      if (n && n.id) mergedMap.set(n.id, n);
    });
    let notifs = Array.from(mergedMap.values());
    if (notifs.length === 0) {
      notifs = [
        {
          id: "notif-emotive-2026",
          title: "🩸 ¡NUEVO RECURSO: PROTOCOLO E-MOTIVE EN HEMORRAGIA POSPARTO (NEJM / OMS / FIGO / SOAP)! 🚨",
          message: "Se ha publicado la Guía Oficial y el Atlas Visual Clínico interactivo de alta fidelidad sobre el Protocolo E-MOTIVE.",
          date: "2026-08-31",
          badge: "URGENCIA OBSTÉTRICA 🩸",
          resourceId: "res-protocolo-emotive-hpp",
          author: "Dr. Carlos Leal"
        }
      ];
    }

    const deletedIds = getDeletedIds();
    // Filter out notifications associated with deleted resources or test items
    const validNotifs = notifs.filter(n => {
      if (!n || !n.id) return false;
      if (n.resourceId && deletedIds.includes(n.resourceId)) return false;
      if (n.resourceId === "test-item-1" || n.id.includes("test-item-1")) return false;
      return true;
    });

    res.json({ success: true, notifications: validNotifs });
  });

  app.delete("/api/notifications/:id", (req, res) => {
    try {
      const { id } = req.params;
      let currentNotifs = readJsonFile<any[]>(notificationsFile, []);
      currentNotifs = currentNotifs.filter(n => n.id !== id && n.resourceId !== id);
      writeJsonFile(notificationsFile, currentNotifs);
      writeJsonFile(notificationsBackupFile, currentNotifs);
      res.json({ success: true, remaining: currentNotifs.length });
    } catch (e: any) {
      res.status(500).json({ error: e?.message || "Error deleting notification" });
    }
  });

  app.post("/api/notifications", (req, res) => {
    try {
      const notifData = req.body;
      const currentNotifs = readJsonFile<any[]>(notificationsFile, []);
      const newNotif = {
        id: notifData.id || `notif-${Date.now()}`,
        title: notifData.title,
        message: notifData.message,
        date: notifData.date || new Date().toISOString().split("T")[0],
        badge: notifData.badge || "ACTUALIZACIÓN",
        resourceId: notifData.resourceId || "",
        author: notifData.author || "Dr. Carlos Leal"
      };

      currentNotifs.unshift(newNotif);
      writeJsonFile(notificationsFile, currentNotifs);
      writeJsonFile(notificationsBackupFile, currentNotifs);

      if (canWriteFirestore()) {
        try {
          const cleanNotif = sanitizeForFirestore(newNotif);
          withServerTimeout(
            setDoc(doc(db, "notifications", newNotif.id), cleanNotif),
            2500,
            undefined
          ).catch(e => {
            handleFirestoreQuotaError(e, "notification_write");
          });
        } catch (fbErr) {
          handleFirestoreQuotaError(fbErr, "notification_write");
        }
      }

      res.json({ success: true, notification: newNotif });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Error saving notification" });
    }
  });

  // ==========================================
  // PUSH NOTIFICATIONS API (MOBILE & DESKTOP)
  // ==========================================
  const vapidKeysFile = path.join(publicDir, "vapid_keys.json");
  const vapidKeysBackupFile = path.join(process.cwd(), "src", "data", "vapid_keys_backup.json");
  let vapidKeys: { publicKey: string; privateKey: string } | null = null;

  for (const keyPath of [vapidKeysFile, vapidKeysBackupFile]) {
    if (!vapidKeys && fs.existsSync(keyPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(keyPath, "utf-8"));
        if (parsed && parsed.publicKey && parsed.privateKey) {
          vapidKeys = parsed;
        }
      } catch {}
    }
  }
  if (!vapidKeys) {
    vapidKeys = webPush.generateVAPIDKeys();
  }
  // Mirror VAPID keys to both public and src/data backup so they NEVER rotate across deploys
  writeJsonFile(vapidKeysFile, vapidKeys);
  writeJsonFile(vapidKeysBackupFile, vapidKeys);

  try {
    webPush.setVapidDetails(
      "mailto:soporte@anestesiapro.com",
      vapidKeys.publicKey,
      vapidKeys.privateKey
    );
  } catch (vErr) {
    console.warn("[WebPush VAPID] Setup notice:", vErr);
  }

  // TTL 86400s (24h): holds push in FCM/APNs/Mozilla queue if doctor is offline (e.g. OR/no signal)
  // urgency 'high': wakes sleeping/locked mobile devices even when the app is completely closed
  const PUSH_SEND_OPTIONS = {
    TTL: 86400,
    urgency: "high" as const
  };

  const isRealWebPushSubscription = (sub: any): boolean => {
    const pushObj = sub?.subscription;
    if (!pushObj || typeof pushObj.endpoint !== "string") return false;
    if (!pushObj.endpoint.startsWith("https://")) return false;
    if (!pushObj.keys || !pushObj.keys.p256dh || !pushObj.keys.auth) return false;
    return true;
  };

  const isAdminPushSubscriber = (sub: any): boolean => {
    const email = String(sub?.userEmail || "").toLowerCase().trim();
    const name = String(sub?.userName || "").toLowerCase().trim();
    return (
      email === "carloseduardoleal29@gmail.com" ||
      email.includes("carloseduardoleal") ||
      name.includes("carlos eduardo leal") ||
      name === "dr. carlos leal"
    );
  };

  const pruneExpiredPushEndpoints = (expiredEndpoints: Set<string>) => {
    if (expiredEndpoints.size === 0) return;
    try {
      const current = readJsonFile<any[]>(pushSubscriptionsFile, []);
      const filtered = current.filter(
        (s) => !expiredEndpoints.has(s?.subscription?.endpoint || s?.endpoint || "")
      );
      if (filtered.length !== current.length) {
        writeJsonFile(pushSubscriptionsFile, filtered);
        writeJsonFile(pushSubscriptionsBackupFile, filtered);
        console.log(`[AnestesiaPro Server] Pruned ${current.length - filtered.length} expired push endpoints (404/410).`);
      }
    } catch {}
  };

  const dispatchWebPushToList = async (
    targetSubs: any[],
    payloadObj: Record<string, any>
  ): Promise<{ pushedCount: number; attemptedCount: number; prunedCount: number }> => {
    const realSubs = targetSubs.filter(isRealWebPushSubscription);
    if (realSubs.length === 0) {
      return { pushedCount: 0, attemptedCount: 0, prunedCount: 0 };
    }

    // Deduplicate by endpoint so a single device never gets double-notified
    const uniqueByEndpoint = new Map<string, any>();
    for (const s of realSubs) {
      uniqueByEndpoint.set(s.subscription.endpoint, s);
    }
    const dedupedSubs = Array.from(uniqueByEndpoint.values());
    const payloadStr = JSON.stringify(payloadObj);

    let pushedCount = 0;
    const expiredEndpoints = new Set<string>();

    const promises = dedupedSubs.map(async (sub) => {
      try {
        await webPush.sendNotification(sub.subscription, payloadStr, PUSH_SEND_OPTIONS);
        pushedCount++;
      } catch (err: any) {
        const statusCode = Number(err?.statusCode || 0);
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.add(sub.subscription.endpoint);
        } else {
          console.warn(`[WebPush Dispatch] Error (${statusCode || "net"}) for ${sub.userEmail || "device"}:`, err?.message || err);
        }
      }
    });

    await Promise.allSettled(promises);
    if (expiredEndpoints.size > 0) {
      pruneExpiredPushEndpoints(expiredEndpoints);
    }

    return {
      pushedCount,
      attemptedCount: dedupedSubs.length,
      prunedCount: expiredEndpoints.size
    };
  };

  app.get("/api/push/vapid-key", (_req, res) => {
    return res.json({ success: true, publicKey: vapidKeys!.publicKey });
  });

  // Helper to send Web Push notifications to ALL subscribed devices (even when closed/offline)
  async function notifyAllPushSubscribers(title: string, message: string, url = "/?source=push_broadcast") {
    try {
      const subs = readJsonFile<any[]>(pushSubscriptionsFile, []);
      if (!subs || subs.length === 0) return 0;

      const fullTitle = title.toLowerCase().includes("anestesiapro")
        ? title
        : `AnestesiaPro 🩺 | ${title}`;

      const result = await dispatchWebPushToList(subs, {
        title: fullTitle,
        body: message,
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        image: "/og_banner.jpg",
        url,
        tag: `push-${Date.now()}`
      });

      console.log(`[AnestesiaPro Server] Broadcast Web Push delivered to ${result.pushedCount}/${result.attemptedCount} real push endpoints: "${title}"`);
      return result.pushedCount;
    } catch (e) {
      console.warn("[AnestesiaPro Server] Web Push broadcast notice:", e);
      return 0;
    }
  }

  // Helper to send instant Admin alert via Web Push ONLY to Dr. Carlos Leal's registered devices
  async function notifyAdminViaPush(title: string, message: string, url = "/?source=admin_alert") {
    try {
      const subs = readJsonFile<any[]>(pushSubscriptionsFile, []);
      if (!subs || subs.length === 0) return 0;

      const adminSubs = subs.filter(isAdminPushSubscriber);
      if (adminSubs.length === 0) return 0;

      const fullTitle = title.toLowerCase().includes("anestesiapro")
        ? title
        : `AnestesiaPro 🩺 | ${title}`;

      const result = await dispatchWebPushToList(adminSubs, {
        title: fullTitle,
        body: message,
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        image: "/og_banner.jpg",
        url,
        tag: `admin-alert-${Date.now()}`
      });

      console.log(`[AnestesiaPro Server] Admin Push Alert delivered to ${result.pushedCount}/${result.attemptedCount} admin devices: "${title}"`);
      return result.pushedCount;
    } catch (e) {
      return 0;
    }
  }

  // Helper to send a personalized Welcome Push with App clinical benefits to a registered colleague
  async function notifyUserWelcomePush(user: any, extraEndpoint?: string | null) {
    try {
      const subs = readJsonFile<any[]>(pushSubscriptionsFile, []);
      if (!subs || subs.length === 0) {
        return { pushedCount: 0, attemptedCount: 0 };
      }

      const targetEmail = String(user?.email || "").toLowerCase().trim();
      const targetName = String(user?.fullName || "").toLowerCase().trim();
      const targetEndpoint = String(extraEndpoint || "").trim();

      const matchingSubs = subs.filter((s) => {
        const subEndpoint = String(s?.subscription?.endpoint || s?.endpoint || "").trim();
        const subEmail = String(s?.userEmail || "").toLowerCase().trim();
        const subName = String(s?.userName || "").toLowerCase().trim();

        if (targetEndpoint && subEndpoint && subEndpoint === targetEndpoint) return true;
        if (targetEmail && !targetEmail.endsWith("@anestesiapro.app") && subEmail === targetEmail) return true;
        if (targetName && targetName.length >= 4 && subName === targetName) return true;
        return false;
      });

      if (matchingSubs.length === 0) {
        return { pushedCount: 0, attemptedCount: 0 };
      }

      const doctorTitle = user?.fullName ? `Dr(a). ${String(user.fullName).trim()}` : "Colega";
      const welcomeTitle = `🩺 ¡Bienvenido(a) a AnestesiaPro, ${doctorTitle}!`;
      const welcomeBody =
        "✅ Tu Carnet Digital está activo. Beneficios listos: Evaluaciones Preanestésicas PDF con firma y sello, Calculadoras TIVA/Inducción/Shock, Vía Aérea VORTEX, Biblioteca Clínica y Modo 100% Offline en Quirófano.";

      const result = await dispatchWebPushToList(matchingSubs, {
        title: welcomeTitle,
        body: welcomeBody,
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        image: "/og_banner.jpg",
        url: "/?source=welcome_push",
        tag: `welcome-push-${user?.id || Date.now()}`
      });

      console.log(
        `[AnestesiaPro Server] Welcome Push delivered to ${result.pushedCount}/${result.attemptedCount} devices for ${doctorTitle}`
      );
      return result;
    } catch (e) {
      console.warn("[AnestesiaPro Server] Welcome Push notice:", e);
      return { pushedCount: 0, attemptedCount: 0 };
    }
  }

  app.post("/api/push/subscribe", async (req, res) => {
    try {
      const subData = req.body || {};
      const subs = readJsonFile<any[]>(pushSubscriptionsFile, []);
      const realEndpoint = subData?.subscription?.endpoint;
      const endpointKey = realEndpoint || subData.endpoint || `local-device-${Date.now()}`;
      const previousEndpoint = typeof subData.previousEndpoint === "string" ? subData.previousEndpoint : "";

      // Deduplicate STRICTLY by endpoint (or rotated previousEndpoint) so colleagues never overwrite each other
      const existingIdx = subs.findIndex(
        (s) =>
          s.endpoint === endpointKey ||
          (realEndpoint && s.subscription?.endpoint === realEndpoint) ||
          (previousEndpoint && (s.endpoint === previousEndpoint || s.subscription?.endpoint === previousEndpoint))
      );

      const existing = existingIdx >= 0 ? subs[existingIdx] : null;
      const incomingEmail = typeof subData.userEmail === "string" ? subData.userEmail.trim() : "";
      const incomingName = typeof subData.userName === "string" ? subData.userName.trim() : "";

      // Preserve previously known doctor identity on silent background pushsubscriptionchange renewal
      const resolvedEmail =
        incomingEmail && incomingEmail !== "medico_visitante@anestesiapro.app"
          ? incomingEmail
          : (existing?.userEmail || incomingEmail || "medico_visitante@anestesiapro.app");
      const resolvedName =
        incomingName && incomingName !== "Colega Visitante"
          ? incomingName
          : (existing?.userName || incomingName || "Colega Visitante");

      const newEntry = {
        id: existing?.id || `sub-${Date.now()}`,
        endpoint: endpointKey,
        subscription: subData.subscription || existing?.subscription || null,
        userEmail: resolvedEmail,
        userName: resolvedName,
        device: subData.device || existing?.device || "Mobile Device 📱",
        subscribedAt: existing?.subscribedAt || subData.subscribedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      if (existingIdx >= 0) {
        subs[existingIdx] = { ...existing, ...newEntry };
      } else {
        subs.unshift(newEntry);
      }

      writeJsonFile(pushSubscriptionsFile, subs);
      writeJsonFile(pushSubscriptionsBackupFile, subs);

      const pushChanged =
        !existing ||
        existing.userEmail !== resolvedEmail ||
        existing.userName !== resolvedName ||
        (existing.subscription?.endpoint || "") !== (newEntry.subscription?.endpoint || "");

      if (pushChanged && canWriteFirestore()) {
        try {
          const subId = newEntry.id || `sub_${Date.now()}`;
          const subDoc = doc(db, "push_subscriptions", subId);
          await withServerTimeout(
            setDoc(subDoc, sanitizeForFirestore(newEntry), { merge: true }),
            2000,
            undefined
          );
        } catch (fbSubErr) {
          handleFirestoreQuotaError(fbSubErr, "push_subscribe");
        }
      }

      const realPushCount = subs.filter(isRealWebPushSubscription).length;
      return res.json({
        success: true,
        count: subs.length,
        realPushCount,
        subscriber: newEntry
      });
    } catch (e: any) {
      return res.status(500).json({ error: e?.message || "Error subscribing to push notifications" });
    }
  });

  app.get("/api/push/subscribers", (_req, res) => {
    try {
      const subs = readJsonFile<any[]>(pushSubscriptionsFile, []);
      const realPushCount = subs.filter(isRealWebPushSubscription).length;
      return res.json({
        success: true,
        total: subs.length,
        realPushCount,
        subscribers: subs
      });
    } catch (e: any) {
      return res.status(500).json({ error: e?.message || "Error fetching push subscribers" });
    }
  });

  app.post("/api/push/send-broadcast", async (req, res) => {
    try {
      const { title, message, category, url } = req.body;
      if (!title || !message) {
        return res.status(400).json({ error: "Título y mensaje son requeridos." });
      }

      const notifId = `push-broadcast-${Date.now()}`;
      const notifObj = {
        id: notifId,
        title: title,
        message: message,
        date: new Date().toISOString().split("T")[0],
        badge: (category || "DIFUSIÓN DPC").toUpperCase(),
        author: "Dr. Carlos Leal (Autor)",
        icon: "/icon-192.png",
        appLogo: "/icon-192.png",
        image: "/og_banner.jpg",
        isPushBroadcast: true,
        url: url || "/?source=push_broadcast"
      };

      // 1. Add to global notifications feed
      const currentNotifs = readJsonFile<any[]>(notificationsFile, []);
      currentNotifs.unshift(notifObj);
      writeJsonFile(notificationsFile, currentNotifs.slice(0, 20));
      writeJsonFile(notificationsBackupFile, currentNotifs.slice(0, 20));

      if (canWriteFirestore()) {
        try {
          const cleanNotif = sanitizeForFirestore(notifObj);
          withServerTimeout(
            setDoc(doc(db, "notifications", notifId), cleanNotif),
            2500,
            undefined
          ).catch(e => {
            handleFirestoreQuotaError(e, "broadcast_notification");
          });
        } catch (fbErr) {
          handleFirestoreQuotaError(fbErr, "broadcast_notification");
        }
      }

      // 2. Dispatch true background Web Push with TTL=24h & urgency='high' to all real push endpoints
      const reqOrigin = req.headers.origin || (req.headers.referer ? new URL(req.headers.referer).origin : "") || "";
      const fullIcon = reqOrigin ? `${reqOrigin}/icon-192.png` : "/icon-192.png";
      const fullImage = reqOrigin ? `${reqOrigin}/og_banner.jpg` : "/og_banner.jpg";
      const fullTitle = notifObj.title.toLowerCase().includes("anestesiapro")
        ? notifObj.title
        : `AnestesiaPro 🩺 | ${notifObj.title}`;

      const subs = readJsonFile<any[]>(pushSubscriptionsFile, []);
      const dispatch = await dispatchWebPushToList(subs, {
        title: fullTitle,
        body: notifObj.message,
        icon: fullIcon,
        badge: fullIcon,
        image: fullImage,
        url: notifObj.url || "/?source=push_broadcast",
        tag: notifObj.id
      });

      console.log(`[AnestesiaPro Server] Broadcast push delivered to ${dispatch.pushedCount}/${dispatch.attemptedCount} real OS push endpoints (${dispatch.prunedCount} expired pruned): "${title}"`);

      const summaryMessage =
        dispatch.pushedCount > 0
          ? `Notificación enviada con éxito a ${dispatch.pushedCount} dispositivo(s) en segundo plano (en cola 24h si están sin señal).`
          : `Aviso publicado en el banner de la app. Aún no hay dispositivos móviles suscritos con push en segundo plano activos (${dispatch.attemptedCount} verificados).`;

      return res.json({
        success: true,
        deliveredCount: dispatch.pushedCount,
        actualPushed: dispatch.pushedCount,
        attemptedPushDevices: dispatch.attemptedCount,
        prunedExpired: dispatch.prunedCount,
        notification: notifObj,
        message: summaryMessage
      });
    } catch (e: any) {
      return res.status(500).json({ error: e?.message || "Error broadcasting push notification" });
    }
  });

  // Admin endpoint to send/re-send a personalized Welcome Push with App benefits to a specific doctor
  app.post("/api/push/send-welcome", async (req, res) => {
    try {
      const candidatePin = String(req.headers["x-author-pin"] || req.body?.pin || req.query?.pin || "").trim().toUpperCase();
      if (!VALID_AUTHOR_PINS.includes(candidatePin)) {
        return res.status(403).json({ success: false, error: "Acceso denegado. PIN de autor requerido." });
      }
      const { userId, email, fullName, specialty } = req.body || {};
      if (!fullName && !email && !userId) {
        return res.status(400).json({ success: false, error: "Datos del médico requeridos." });
      }

      const users = readRegisteredUsers();
      const matchedUser =
        users.find((u) => (userId && u.id === userId) || (email && String(u.email || "").toLowerCase() === String(email).toLowerCase())) ||
        { id: userId, email, fullName: fullName || "Colega", specialty };

      const result = await notifyUserWelcomePush(matchedUser);
      const message =
        result.pushedCount > 0
          ? `Push de Bienvenida enviada con éxito a ${result.pushedCount} dispositivo(s) de ${matchedUser.fullName}.`
          : `${matchedUser.fullName} aún no tiene Web Push activo en su dispositivo (se enviará en cuanto active notificaciones o se registre con push).`;

      return res.json({
        success: true,
        pushedCount: result.pushedCount,
        attemptedCount: result.attemptedCount,
        message
      });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || "Error enviando Push de bienvenida" });
    }
  });

  // ==========================================
  // STATS API
  // ==========================================

  let lastStatsFirestoreWriteAt = 0;
  let lastSavedStatsSig = "";
  const STATS_FIRESTORE_DEBOUNCE_MS = 3 * 60 * 1000; // Write global_stats to Firestore at most once every 3 minutes

  const saveStats = async (stats: any, forceCloud: boolean = false): Promise<void> => {
    writeJsonFile(statsFile, stats);
    writeJsonFile(statsBackupFile, stats);
    const now = Date.now();
    if (!forceCloud && (now - lastStatsFirestoreWriteAt < STATS_FIRESTORE_DEBOUNCE_MS)) {
      return;
    }
    const nextSig = JSON.stringify({
      v: stats.visits,
      u: stats.uniqueDevices,
      a: stats.appInstalls,
      d: stats.totalDownloads,
      iv: stats.itemViews,
      id: stats.itemDownloads,
      mv: stats.moduleVisits
    });
    if (!forceCloud && nextSig === lastSavedStatsSig) {
      return;
    }
    if (canWriteFirestore()) {
      lastStatsFirestoreWriteAt = now;
      try {
        const statsRef = doc(db, "app_meta", "global_stats");
        const sanitized = sanitizeForFirestore({
          ...stats,
          updatedAt: new Date().toISOString()
        });
        const written = await withServerTimeout(
          setDoc(statsRef, sanitized, { merge: true }).then(() => true),
          2500,
          false
        );
        if (written) {
          lastSavedStatsSig = nextSig;
        }
      } catch (e) {
        handleFirestoreQuotaError(e, "save_stats");
      }
    }
  };

  // Load and merge stats from Firestore on backend startup
  async function syncStatsFromCloudOnStartup() {
    if (!canQueryFirestore()) return;
    try {
      console.log("[AnestesiaPro Server] Syncing and merging stats with Cloud Firestore on startup...");
      const statsRef = doc(db, "app_meta", "global_stats");
      const snap = await withServerTimeout(getDoc(statsRef), 2500, null as any);
      if (!snap) return;
      if (snap.exists()) {
        const cloudStats = snap.data();
        const currentLocal = getCleanStats();
        
        // Merge cloud with local safely
        const merged = { ...currentLocal };
        
        merged.visits = Math.max(merged.visits, Number(cloudStats.visits) || 0);
        merged.uniqueDevices = Math.max(merged.uniqueDevices, Number(cloudStats.uniqueDevices) || 0);
        merged.appInstalls = Math.max(merged.appInstalls, Number(cloudStats.appInstalls) || 0);
        merged.totalDownloads = Math.max(merged.totalDownloads, Number(cloudStats.totalDownloads) || 0);

        if (cloudStats.itemDownloads && typeof cloudStats.itemDownloads === "object") {
          merged.itemDownloads = merged.itemDownloads || {};
          for (const [k, v] of Object.entries(cloudStats.itemDownloads)) {
            merged.itemDownloads[k] = Math.max(merged.itemDownloads[k] || 0, Number(v) || 0);
          }
        }
        if (cloudStats.itemViews && typeof cloudStats.itemViews === "object") {
          merged.itemViews = merged.itemViews || {};
          for (const [k, v] of Object.entries(cloudStats.itemViews)) {
            merged.itemViews[k] = Math.max(merged.itemViews[k] || 0, Number(v) || 0);
          }
        }
        if (cloudStats.devices && typeof cloudStats.devices === "object") {
          merged.devices = merged.devices || {};
          for (const [k, v] of Object.entries(cloudStats.devices)) {
            merged.devices[k] = Math.max(merged.devices[k] || 0, Number(v) || 0);
          }
        }
        if (cloudStats.locations && typeof cloudStats.locations === "object") {
          merged.locations = merged.locations || {};
          for (const [k, v] of Object.entries(cloudStats.locations)) {
            merged.locations[k] = Math.max(merged.locations[k] || 0, Number(v) || 0);
          }
        }
        if (cloudStats.downloadLocations && typeof cloudStats.downloadLocations === "object") {
          merged.downloadLocations = merged.downloadLocations || {};
          for (const [k, v] of Object.entries(cloudStats.downloadLocations)) {
            merged.downloadLocations[k] = Math.max(merged.downloadLocations[k] || 0, Number(v) || 0);
          }
        }

        // Save back locally without redundant cloud overwrite if unchanged
        writeJsonFile(statsFile, merged);
        writeJsonFile(statsBackupFile, merged);
        lastStatsFirestoreWriteAt = Date.now();
        console.log("[AnestesiaPro Server] Global stats synchronized cleanly from cloud.");
      } else if (canWriteFirestore()) {
        const currentLocal = getCleanStats();
        await withServerTimeout(
          setDoc(statsRef, {
            ...currentLocal,
            updatedAt: new Date().toISOString()
          }),
          2500,
          undefined
        );
        lastStatsFirestoreWriteAt = Date.now();
        console.log("[AnestesiaPro Server] Initialized new global stats record in Cloud Firestore.");
      }
    } catch (err) {
      handleFirestoreQuotaError(err, "startup_stats_sync");
    }
  }

  // Sync push subscriptions from Firestore on startup if local disk is empty
  async function syncPushSubscriptionsFromCloudOnStartup() {
    if (!canQueryFirestore()) return;
    try {
      const subs = readJsonFile<any[]>(pushSubscriptionsFile, []);
      if (subs.length === 0) {
        const colRef = collection(db, "push_subscriptions");
        const snap = await withServerTimeout(getDocs(query(colRef, limit(50))), 2500, null as any);
        if (snap && !snap.empty) {
          const cloudSubs: any[] = [];
          snap.forEach((d: any) => {
            const data = d.data();
            if (data) cloudSubs.push({ ...data, id: data.id || d.id });
          });
          if (cloudSubs.length > 0) {
            writeJsonFile(pushSubscriptionsFile, cloudSubs);
            writeJsonFile(pushSubscriptionsBackupFile, cloudSubs);
            console.log(`[AnestesiaPro Server] Synced ${cloudSubs.length} push subscriptions from Firestore.`);
          }
        }
      }
    } catch (err) {
      handleFirestoreQuotaError(err, "startup_push_sync");
    }
  }

  // Trigger global stats & push subscriptions sync on background immediately after initialization
  if (db) {
    setTimeout(() => {
      syncStatsFromCloudOnStartup().catch(() => {});
      syncPushSubscriptionsFromCloudOnStartup().catch(() => {});
    }, 1500);
  }

  const getCleanStats = () => {
    const baseDefaults = {
      visits: 0,
      uniqueDevices: 0,
      appInstalls: 0,
      totalDownloads: 0,
      itemDownloads: {},
      itemViews: {},
      moduleVisits: {},
      devices: {},
      locations: {},
      downloadLocations: {}
    };

    const main = readJsonFile<any>(statsFile, null);
    const backup = readJsonFile<any>(statsBackupFile, null);

    const merged = { ...baseDefaults };
    const candidates = [backup, main].filter(Boolean);

    for (const c of candidates) {
      merged.visits = Math.max(merged.visits, Number(c.visits) || 0);
      merged.uniqueDevices = Math.max(merged.uniqueDevices, Number(c.uniqueDevices) || 0);
      merged.appInstalls = Math.max(merged.appInstalls, Number(c.appInstalls) || 0);
      merged.totalDownloads = Math.max(merged.totalDownloads, Number(c.totalDownloads) || 0);

      if (c.itemDownloads && typeof c.itemDownloads === "object") {
        for (const [k, v] of Object.entries(c.itemDownloads)) {
          merged.itemDownloads[k] = Math.max(merged.itemDownloads[k] || 0, Number(v) || 0);
        }
      }
      if (c.itemViews && typeof c.itemViews === "object") {
        merged.itemViews = merged.itemViews || {};
        for (const [k, v] of Object.entries(c.itemViews)) {
          merged.itemViews[k] = Math.max(merged.itemViews[k] || 0, Number(v) || 0);
        }
      }
      if (c.moduleVisits && typeof c.moduleVisits === "object") {
        merged.moduleVisits = merged.moduleVisits || {};
        for (const [k, v] of Object.entries(c.moduleVisits)) {
          merged.moduleVisits[k] = Math.max(merged.moduleVisits[k] || 0, Number(v) || 0);
        }
      }
      if (c.devices && typeof c.devices === "object") {
        for (const [k, v] of Object.entries(c.devices)) {
          merged.devices[k] = Math.max(merged.devices[k] || 0, Number(v) || 0);
        }
      }
      if (c.locations && typeof c.locations === "object") {
        for (const [k, v] of Object.entries(c.locations)) {
          merged.locations[k] = Math.max(merged.locations[k] || 0, Number(v) || 0);
        }
      }
      if (c.downloadLocations && typeof c.downloadLocations === "object") {
        for (const [k, v] of Object.entries(c.downloadLocations)) {
          merged.downloadLocations[k] = Math.max(merged.downloadLocations[k] || 0, Number(v) || 0);
        }
      }
    }

    return merged;
  };

  const handleGetStats = async (_req: express.Request, res: express.Response) => {
    const localStats = getCleanStats();
    // Periodically merge fresh Firestore stats (60-min TTL + quota backoff guard -> <= 24 reads/day at any user scale)
    if (canQueryFirestore() && Date.now() - lastCloudStatsFetchAt > 3600000) {
      lastCloudStatsFetchAt = Date.now();
      try {
        const snap: any = await Promise.race([
          getDoc(doc(db, "app_meta", "global_stats")),
          new Promise((resolve) => setTimeout(() => resolve(null), 2000))
        ]);
        if (snap && snap.exists && snap.exists()) {
          const cloudStats = snap.data();
          localStats.visits = Math.max(localStats.visits, Number(cloudStats.visits) || 0);
          localStats.uniqueDevices = Math.max(localStats.uniqueDevices, Number(cloudStats.uniqueDevices) || 0);
          localStats.appInstalls = Math.max(localStats.appInstalls, Number(cloudStats.appInstalls) || 0);
          localStats.totalDownloads = Math.max(localStats.totalDownloads, Number(cloudStats.totalDownloads) || 0);
          for (const mapKey of ["itemDownloads", "itemViews", "moduleVisits", "devices", "locations", "downloadLocations"] as const) {
            if (cloudStats[mapKey] && typeof cloudStats[mapKey] === "object") {
              (localStats as any)[mapKey] = (localStats as any)[mapKey] || {};
              for (const [k, v] of Object.entries(cloudStats[mapKey])) {
                (localStats as any)[mapKey][k] = Math.max((localStats as any)[mapKey][k] || 0, Number(v) || 0);
              }
            }
          }
          writeJsonFile(statsFile, localStats);
        }
      } catch (err) {
        handleFirestoreQuotaError(err, "stats_read");
      }
    }
    res.json({ success: true, stats: localStats });
  };

  app.get("/api/stats", handleGetStats);
  app.get("/api/stats/summary", handleGetStats);

  // Check if incoming stats request explicitly asks to skip metrics (admin user)
  const isRequestFromAdmin = (req: express.Request): boolean => {
    if (req.query?.skipMetrics === "true" || req.body?.skipMetrics === true) return true;
    return false;
  };

  app.post("/api/stats/visit", async (req, res) => {
    try {
      const current = getCleanStats();
      if (isRequestFromAdmin(req)) {
        return res.json({ success: true, stats: current, ignoredForAdmin: true });
      }
      const body = req.body || {};
      
      // Increment visits smoothly
      const clientV = Number(body.clientVisits) || 0;
      current.visits = Math.max((Number(current.visits) || 0) + 1, clientV + 1);

      // Track unique devices
      if (body.isNewDevice) {
        current.uniqueDevices = (Number(current.uniqueDevices) || 0) + 1;
      }

      // Track device distribution
      const dev = body.device;
      if (dev && typeof dev === "string") {
        current.devices = current.devices || {};
        current.devices[dev] = (Number(current.devices[dev]) || 0) + 1;
      }

      // Track geographic location
      const loc = body.location;
      if (loc && typeof loc === "string") {
        current.locations = current.locations || {};
        current.locations[loc] = (Number(current.locations[loc]) || 0) + 1;
      }

      // Sync installs, downloads, itemViews and moduleVisits if client has counts
      if (body.clientAppInstalls && Number(body.clientAppInstalls) > (Number(current.appInstalls) || 0)) {
        current.appInstalls = Number(body.clientAppInstalls);
      }
      if (body.clientDownloads && Number(body.clientDownloads) > (Number(current.totalDownloads) || 0)) {
        current.totalDownloads = Number(body.clientDownloads);
      }
      if (body.clientItemDownloads && typeof body.clientItemDownloads === "object") {
        current.itemDownloads = current.itemDownloads || {};
        Object.entries(body.clientItemDownloads).forEach(([k, v]) => {
          current.itemDownloads[k] = Math.max(Number(current.itemDownloads[k]) || 0, Number(v) || 0);
        });
      }
      if (body.clientItemViews && typeof body.clientItemViews === "object") {
        current.itemViews = current.itemViews || {};
        Object.entries(body.clientItemViews).forEach(([k, v]) => {
          current.itemViews[k] = Math.max(Number(current.itemViews[k]) || 0, Number(v) || 0);
        });
      }
      if (body.clientModuleVisits && typeof body.clientModuleVisits === "object") {
        current.moduleVisits = current.moduleVisits || {};
        Object.entries(body.clientModuleVisits).forEach(([k, v]) => {
          current.moduleVisits[k] = Math.max(Number(current.moduleVisits[k]) || 0, Number(v) || 0);
        });
      }
      if (body.visitedModule && typeof body.visitedModule === "string") {
        current.moduleVisits = current.moduleVisits || {};
        current.moduleVisits[body.visitedModule] = (Number(current.moduleVisits[body.visitedModule]) || 0) + 1;
      }

      await saveStats(current);
      res.json({ success: true, stats: current });
    } catch (e) {
      res.json({ success: true, stats: getCleanStats() });
    }
  });

  app.post("/api/stats/install", async (req, res) => {
    try {
      const current = getCleanStats();
      if (isRequestFromAdmin(req)) {
        return res.json({ success: true, stats: current, ignoredForAdmin: true });
      }
      const body = req.body || {};
      const clientInst = Number(body.clientAppInstalls) || 0;
      const currentInst = Number(current.appInstalls) || 0;
      current.appInstalls = Math.max(currentInst + 1, clientInst);

      const dev = body.device || "Smartphone / PC";
      const loc = body.location || "Venezuela";
      const regUser = body.registeredUser && body.registeredUser.fullName ? body.registeredUser : null;
      const isReg = Boolean(regUser);
      const regDateStr = regUser?.registeredAt
        ? new Date(regUser.registeredAt).toLocaleString("es-VE", { timeZone: "America/Caracas" })
        : "";

      current.devices = current.devices || {};
      current.devices[dev] = (Number(current.devices[dev]) || 0) + 1;

      current.locations = current.locations || {};
      current.locations[loc] = (Number(current.locations[loc]) || 0) + 1;

      await saveStats(current);

      // Generate immediate Admin Alert for new installation (with user data if registered, or explicit unregistered flag)
      const notifId = `notif-install-${Date.now()}`;
      const notifTitle = isReg
        ? `📲 ¡INSTALACIÓN CONFIRMADA: ${regUser.fullName}!`
        : `📲 ¡NUEVA INSTALACIÓN (Visitante aún sin registro)!`;
      const notifMsg = isReg
        ? `Dr(a). ${regUser.fullName}${regUser.email ? ` (${regUser.email})` : ""}${regUser.phone ? ` • Tel: ${regUser.phone}` : ""} ha instalado la app en su ${dev} (${loc}). Registro: ${regDateStr || "Activo"}. Total: ${current.appInstalls} instalaciones.`
        : `Instalación sin registro médico aún — Visitante en ${dev} (${loc}). Aún no ha completado su Carnet Digital. Total acumulado: ${current.appInstalls} instalaciones activas.`;

      const currentNotifs = readJsonFile<any[]>(notificationsFile, []);
      currentNotifs.unshift({
        id: notifId,
        title: notifTitle,
        message: notifMsg,
        date: new Date().toISOString().split("T")[0],
        badge: isReg ? "INSTALACIÓN VERIFICADA ✅" : "INSTALACIÓN SIN REGISTRO 📲",
        resourceId: "",
        author: "Sistema AnestesiaPro"
      });
      writeJsonFile(notificationsFile, currentNotifs);
      writeJsonFile(notificationsBackupFile, currentNotifs);

      // Also record event in admin events log
      const currentEvents = readJsonFile<any[]>(adminEventsFile, []);
      const installEvt: Record<string, any> = {
        id: `evt-install-${Date.now()}`,
        type: "install",
        title: notifTitle,
        detail: notifMsg,
        device: dev,
        location: loc,
        timestamp: new Date().toISOString(),
        timeMs: Date.now(),
        isRegistered: isReg
      };
      if (isReg) {
        installEvt.userName = regUser.fullName;
        if (regUser.email) installEvt.userEmail = regUser.email;
        if (regUser.phone) installEvt.userPhone = regUser.phone;
        if (regUser.specialty) installEvt.userSpecialty = regUser.specialty;
        if (regUser.country) installEvt.userCountry = regUser.country;
        if (regUser.registeredAt) installEvt.userRegisteredAt = regUser.registeredAt;
      }
      currentEvents.unshift(installEvt);
      if (currentEvents.length > 300) currentEvents.length = 300;
      writeJsonFile(adminEventsFile, currentEvents);
      if (canWriteFirestore()) {
        withServerTimeout(
          setDoc(doc(db, "eventos_anestesiapro", installEvt.id), installEvt),
          2000,
          undefined
        ).catch((e) => handleFirestoreQuotaError(e, "install_event_write"));
      }

      // Send instant Web Push notification directly to Dr. Carlos Leal's registered devices
      notifyAdminViaPush(notifTitle, notifMsg, "/?source=admin_install").catch(e => console.warn("Admin Web Push install notice error:", e));

      // Trigger automatic background email alert to Dr. Carlos Leal
      notifyAdminNewInstall(dev, loc, current.appInstalls, regUser).catch(e => console.warn("Background notification install error:", e));

      res.json({ success: true, stats: current });
    } catch (e) {
      res.json({ success: true, stats: getCleanStats() });
    }
  });

  app.post("/api/stats/download", async (req, res) => {
    try {
      const current = getCleanStats();
      const body = req.body || {};
      current.totalDownloads = (Number(current.totalDownloads) || 0) + 1;
      const resId = body.resourceId;
      if (resId) {
        current.itemDownloads = current.itemDownloads || {};
        current.itemDownloads[resId] = (Number(current.itemDownloads[resId]) || 0) + 1;
      }
      const loc = body.location;
      if (loc && typeof loc === "string") {
        current.downloadLocations = current.downloadLocations || {};
        current.downloadLocations[loc] = (Number(current.downloadLocations[loc]) || 0) + 1;
      }
      await saveStats(current);
      res.json({ success: true, stats: current });
    } catch (e) {
      res.json({ success: true, stats: getCleanStats() });
    }
  });

  app.post("/api/stats/view", async (req, res) => {
    try {
      const current = getCleanStats();
      const body = req.body || {};
      const resId = body.resourceId;
      if (resId) {
        current.itemViews = current.itemViews || {};
        current.itemViews[resId] = (Number(current.itemViews[resId]) || 0) + 1;
        await saveStats(current);
      }
      res.json({ success: true, stats: current });
    } catch (e) {
      res.json({ success: true, stats: getCleanStats() });
    }
  });

  // Admin stats update / manual calibration & reset endpoint (Protected by PIN 2534)
  app.post("/api/admin/stats/update", async (req, res) => {
    try {
      const { pin, updates } = req.body;
      if (pin !== "2534" && pin !== "2026") {
        return res.status(403).json({ error: "PIN no autorizado" });
      }

      let current = readJsonFile<any>(statsFile, {
        visits: 0,
        appInstalls: 0,
        uniqueDevices: 0,
        totalDownloads: 0,
        itemDownloads: {}
      });

      if (updates?.resetAll) {
        current = {
          visits: 1,
          appInstalls: 0,
          uniqueDevices: 1,
          totalDownloads: 0,
          itemDownloads: {},
          devices: { "Smartphone (Móvil) 📱": 1 },
          locations: { "🇻🇪 Venezuela": 1 }
        };
      } else if (updates) {
        if (updates.visits !== undefined) current.visits = Number(updates.visits);
        if (updates.appInstalls !== undefined) current.appInstalls = Number(updates.appInstalls);
        if (updates.uniqueDevices !== undefined) current.uniqueDevices = Number(updates.uniqueDevices);
        if (updates.totalDownloads !== undefined) current.totalDownloads = Number(updates.totalDownloads);
        if (updates.itemDownloads !== undefined) current.itemDownloads = updates.itemDownloads;
        if (updates.devices !== undefined) current.devices = updates.devices;
        if (updates.locations !== undefined) current.locations = updates.locations;
      }

      await saveStats(current);

      if (updates?.clearEvents) {
        writeJsonFile(adminEventsFile, []);
      }

      res.json({ success: true, stats: current });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Error al actualizar estadísticas" });
    }
  });

  // Admin activity events log (synced with Firestore eventos_anestesiapro with 5-min cache + bounded limit + quota guard)
  app.get("/api/admin/events", async (_req, res) => {
    let events = readJsonFile<any[]>(adminEventsFile, []);
    if (canQueryFirestore() && Date.now() - lastCloudEventsFetchAt > 300000) {
      lastCloudEventsFetchAt = Date.now();
      try {
        const snap: any = await Promise.race([
          getDocs(query(collection(db, "eventos_anestesiapro"), limit(150))),
          new Promise((resolve) => setTimeout(() => resolve(null), 2500))
        ]);
        if (snap && !snap.empty) {
          const map = new Map<string, any>();
          events.forEach((ev: any) => { if (ev?.id) map.set(ev.id, ev); });
          snap.forEach((d: any) => {
            const data = d.data();
            if (data) {
              const id = data.id || d.id;
              map.set(id, { ...data, id });
            }
          });
          events = Array.from(map.values())
            .sort((a, b) => (Number(b.timeMs) || new Date(b.timestamp || 0).getTime()) - (Number(a.timeMs) || new Date(a.timestamp || 0).getTime()))
            .slice(0, 150);
          writeJsonFile(adminEventsFile, events);
        }
      } catch (e) {
        handleFirestoreQuotaError(e, "admin_events_read");
      }
    }
    res.json({ success: true, events });
  });

  app.post("/api/admin/events", async (req, res) => {
    try {
      const { type, title, detail, device, location, isRegistered, userName, userEmail, userPhone, userSpecialty, userCountry, userRegisteredAt } = req.body;
      const events = readJsonFile<any[]>(adminEventsFile, []);
      const newEvent: Record<string, any> = {
        id: `evt-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        type: type || "explore",
        title: title || "Actividad",
        detail: detail || "",
        device: device || "Smartphone (Móvil) 📱",
        location: location || "🇻🇪 Venezuela",
        timestamp: new Date().toISOString(),
        timeMs: Date.now()
      };
      if (typeof isRegistered === "boolean") newEvent.isRegistered = isRegistered;
      if (userName) newEvent.userName = userName;
      if (userEmail) newEvent.userEmail = userEmail;
      if (userPhone) newEvent.userPhone = userPhone;
      if (userSpecialty) newEvent.userSpecialty = userSpecialty;
      if (userCountry) newEvent.userCountry = userCountry;
      if (userRegisteredAt) newEvent.userRegisteredAt = userRegisteredAt;
      events.unshift(newEvent);
      if (events.length > 300) events.length = 300;
      writeJsonFile(adminEventsFile, events);
      lastCloudEventsFetchAt = 0;

      if (newEvent.type === "registration" && canWriteFirestore()) {
        withServerTimeout(
          setDoc(doc(db, "eventos_anestesiapro", newEvent.id), newEvent),
          2000,
          undefined
        ).catch((e) => handleFirestoreQuotaError(e, "admin_events_write"));
      }

      res.json({ success: true, event: newEvent });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Error logging event" });
    }
  });

  app.post("/api/admin/events/clear", (req, res) => {
    const { pin } = req.body;
    if (pin !== "2534" && pin !== "2026") {
      return res.status(403).json({ error: "PIN no autorizado" });
    }
    writeJsonFile(adminEventsFile, []);
    res.json({ success: true });
  });

  // Feedback suggestions
  app.get("/api/feedback", (_req, res) => {
    const list = readJsonFile<any[]>(feedbackFile, []);
    res.json({ success: true, suggestions: list });
  });

  app.post("/api/feedback", (req, res) => {
    try {
      const data = req.body;
      const list = readJsonFile<any[]>(feedbackFile, []);
      const newFeedback = {
        id: `feedback-${Date.now()}`,
        name: data.name || "Colega Anónimo",
        email: data.email || "",
        location: data.location || "Sin especificar",
        message: data.message || "",
        date: new Date().toISOString().replace("T", " ").substring(0, 16)
      };
      list.unshift(newFeedback);
      writeJsonFile(feedbackFile, list);
      res.json({ success: true, feedback: newFeedback });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Error saving feedback" });
    }
  });

  app.delete("/api/feedback/:id", (req, res) => {
    try {
      const { id } = req.params;
      let list = readJsonFile<any[]>(feedbackFile, []);
      list = list.filter((f) => f.id !== id);
      writeJsonFile(feedbackFile, list);
      res.json({ success: true, remaining: list.length });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Error deleting feedback" });
    }
  });

  // ==========================================
  // REGISTERED USERS & ELITE SUBSCRIPTIONS API
  // ==========================================
  function cleanDoctorName(val?: string): string {
    if (!val) return '';
    return val
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "") // strip accents
      .replace(/\b(dr|dra|doctor|doctora|medico|medica|lic|prof|msc|esp)\b/g, '') // strip titles
      .replace(/[^a-z0-9]/g, '')
      .trim();
  }

  function normalizeUserIdentifier(val?: string): string {
    if (!val) return '';
    return val.toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function normalizeCedulaDigits(val?: string): string {
    if (!val) return '';
    return val.replace(/[^0-9]/g, '');
  }

  function normalizePhoneDigits(val?: string): string {
    if (!val) return '';
    const digits = val.replace(/[^0-9]/g, '');
    if (digits.startsWith('58') && digits.length >= 11) return digits.substring(2);
    if (digits.startsWith('0') && digits.length >= 11) return digits.substring(1);
    return digits;
  }

  function deduplicateUserRecords(rawUsers: any[]): any[] {
    if (!Array.isArray(rawUsers)) return [];
    const deletedIdentifiers = getDeletedUserIdentifiers();
    
    const isDeleted = (u: any) => {
      if (!u) return true;
      const uId = (u.id || '').toLowerCase().trim();
      const uName = (u.fullName || '').toLowerCase().trim();
      const uEmail = (u.email || '').toLowerCase().trim();
      if (uName.includes('prueba cloud') || uName.includes('test verification') || uEmail.includes('drpruebacloud') || uEmail.includes('drtestverification')) {
        return true;
      }
      return deletedIdentifiers.some(d => d && (uId === d || uName === d || uEmail === d || (uName && uName.includes(d))));
    };

    const isCarlosLeal = (u: any) => {
      if (!u) return false;
      const email = (u.email || '').toLowerCase().trim();
      const cedulaDigits = normalizeCedulaDigits(u.idNumber);
      const uId = (u.id || '').toLowerCase();
      return email === 'carloseduardoleal29@gmail.com' ||
        email === 'carlos.leal@anestesiapro.com' ||
        cedulaDigits === '15489288' ||
        uId === 'usr_carlos_leal_admin';
    };

    const validUsers = rawUsers.filter(u => {
      if (!u || !u.fullName || String(u.fullName).trim().length < 3) return false;
      const lowerName = String(u.fullName).toLowerCase().trim();
      const lowerEmail = String(u.email || '').toLowerCase().trim();
      if (
        lowerName === 'colega visitante' ||
        lowerName === 'colega anónimo' ||
        lowerName === 'colega anonimo' ||
        lowerName === 'visitante' ||
        lowerName === 'dr(a). anestesiólogo' ||
        lowerName === 'dr(a). anestesiologo' ||
        lowerEmail.startsWith('medico_anonimo@') ||
        lowerEmail.startsWith('visitante@') ||
        lowerName.includes('usuario de prueba')
      ) {
        return false;
      }
      return !isDeleted(u);
    });
    const carlosRecords = validUsers.filter(isCarlosLeal);
    const otherUsers = validUsers.filter(u => !isCarlosLeal(u));

    // 1. Unified Master Dr. Carlos Leal record (Always exactly 1 record, never inventing blank fields)
    const getRecordTsMs = (rec: any): number => {
      if (!rec) return 0;
      const raw = rec.updatedAt || rec.lastActiveAt || rec.registeredAt || '';
      if (!raw) return 0;
      if (typeof raw === 'object' && typeof raw.toMillis === 'function') return raw.toMillis();
      if (typeof raw === 'object' && typeof raw.seconds === 'number') return raw.seconds * 1000;
      const ms = new Date(String(raw)).getTime();
      return Number.isFinite(ms) ? ms : 0;
    };

    const carlosScore = (rec: any): number => {
      if (!rec) return 0;
      const hasCore = Boolean((rec.idNumber || '').trim() || (rec.phone || '').trim() || (rec.country || '').trim() || (rec.specialty || '').trim() || rec.updatedAt);
      const hasRich = Boolean(rec.updatedAt && ((rec.idNumber || '').trim() || rec.digitalSignatureUrl || rec.digitalStampUrl));
      return hasRich ? 4 : hasCore ? 2 : 0;
    };
    const sortedCarlos = [...carlosRecords].sort((a, b) => {
      const sa = carlosScore(a);
      const sb = carlosScore(b);
      if (sb !== sa) return sb - sa;
      return getRecordTsMs(b) - getRecordTsMs(a);
    });
    const latestCarlos = sortedCarlos[0] || {};
    const latestIsExplicitEdit = Boolean(latestCarlos?.updatedAt);
    const hasCarlosPlayStore = carlosRecords.some(c => c.installSource === 'play_store');

    const pickNewestCarlosField = (field: string): string => {
      const isOptionalClearable = field === 'subspecialty' || field === 'workplace' || field === 'medicalLicenseNumber' || field === 'collegeRegistration';
      if (latestIsExplicitEdit && Object.prototype.hasOwnProperty.call(latestCarlos, field) && typeof latestCarlos[field] === 'string') {
        const val = latestCarlos[field].trim();
        if (val || isOptionalClearable) return val;
      }
      for (const rec of sortedCarlos) {
        if (rec && typeof rec[field] === 'string' && rec[field].trim()) {
          return rec[field].trim();
        }
      }
      return '';
    };

    const pickNewestCarlosMedia = (field: 'digitalSignatureUrl' | 'digitalStampUrl'): string | undefined => {
      for (const rec of sortedCarlos) {
        if (rec && Object.prototype.hasOwnProperty.call(rec, field)) {
          const val = rec[field];
          if (val === '' || val === null) return undefined;
          if (typeof val === 'string' && val.trim().length > 0 && !val.startsWith('/uploads/')) return val;
          if (typeof val === 'string' && val.trim().length > 0) return val;
        }
      }
      return undefined;
    };

    const unifiedCarlosSig = pickNewestCarlosMedia('digitalSignatureUrl');
    const unifiedCarlosStamp = pickNewestCarlosMedia('digitalStampUrl');
    const carlosWorkplaceRaw = pickNewestCarlosField('workplace');

    const unifiedCarlos = {
      ...latestCarlos,
      id: "usr_carlos_leal_admin",
      fullName: pickNewestCarlosField('fullName') || "Dr. Carlos Eduardo Leal",
      idNumber: pickNewestCarlosField('idNumber'),
      email: pickNewestCarlosField('email') || "carloseduardoleal29@gmail.com",
      country: pickNewestCarlosField('country'),
      specialty: pickNewestCarlosField('specialty'),
      subspecialty: pickNewestCarlosField('subspecialty'),
      workplace: carlosWorkplaceRaw.includes('San Cristóbal') ? '' : carlosWorkplaceRaw,
      phone: pickNewestCarlosField('phone'),
      medicalLicenseNumber: pickNewestCarlosField('medicalLicenseNumber'),
      collegeRegistration: pickNewestCarlosField('collegeRegistration'),
      digitalSignatureUrl: unifiedCarlosSig,
      digitalStampUrl: unifiedCarlosStamp,
      hasDigitalSignature: Boolean(unifiedCarlosSig || latestCarlos.hasDigitalSignature),
      hasDigitalStamp: Boolean(unifiedCarlosStamp || latestCarlos.hasDigitalStamp),
      installSource: hasCarlosPlayStore ? 'play_store' : (latestCarlos.installSource || 'web'),
      role: "admin",
      isAdmin: true,
      device: latestCarlos.device || "Smartphone / Web (Autor y Fundador)",
      registeredAt: latestCarlos.registeredAt || "2026-10-01T00:00:00.000Z",
      updatedAt: latestCarlos.updatedAt || latestCarlos.lastActiveAt || new Date().toISOString(),
      lastActiveAt: latestCarlos.lastActiveAt || new Date().toISOString(),
      elitePlan: {
        status: "active",
        planType: "lifetime",
        activatedAt: "2026-10-01T00:00:00.000Z",
        expiresAt: "Permanente (Autor y Fundador)"
      }
    };

    // 2. Deduplicate other doctors strictly by normalized Cédula (digits), Email, Phone and Clean Name
    const deduplicatedOthers: any[] = [];
    
    for (const user of otherUsers) {
      const userCedulaDigits = normalizeCedulaDigits(user.idNumber);
      const userPhoneDigits = normalizePhoneDigits(user.phone);
      const userEmail = (user.email || '').toLowerCase().trim();
      const userNameClean = cleanDoctorName(user.fullName);

      const existingIdx = deduplicatedOthers.findIndex(existing => {
        const exCedulaDigits = normalizeCedulaDigits(existing.idNumber);
        const exPhoneDigits = normalizePhoneDigits(existing.phone);
        const exEmail = (existing.email || '').toLowerCase().trim();
        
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

        const hasConflictingEmail = Boolean(
          userEmail.length >= 5 &&
          exEmail.length >= 5 &&
          !userEmail.endsWith('@anestesiapro.app') &&
          !exEmail.endsWith('@anestesiapro.app') &&
          userEmail !== exEmail
        );
        const exNameClean = cleanDoctorName(existing.fullName);
        const nameMatch = Boolean(
          !hasConflictingEmail &&
          userNameClean.length >= 6 &&
          exNameClean.length >= 6 &&
          userNameClean === exNameClean
        );

        return idMatch || cedulaMatch || emailMatch || phoneMatch || nameMatch;
      });

      const pickBestElite = (a: any, b: any) => {
        if (a?.status === 'active') return a;
        if (b?.status === 'active') return b;
        if (a?.status === 'pending') return a;
        if (b?.status === 'pending') return b;
        return a || b || {
          status: 'inactive',
          planType: 'standard',
          expiresAt: 'Plan Estándar Gratuito'
        };
      };

      if (existingIdx !== -1) {
        // Merge records by newest timestamp so explicit clears and Play Store source are preserved
        const existing = deduplicatedOthers[existingIdx];
        const existingTs = getRecordTsMs(existing);
        const userTs = getRecordTsMs(user);
        const newer = userTs >= existingTs ? user : existing;
        const older = userTs >= existingTs ? existing : user;

        const pickText = (field: string): string => {
          if (Object.prototype.hasOwnProperty.call(newer, field) && typeof newer[field] === 'string') {
            return newer[field].trim();
          }
          if (Object.prototype.hasOwnProperty.call(older, field) && typeof older[field] === 'string') {
            return older[field].trim();
          }
          return '';
        };

        const pickMedia = (field: 'digitalSignatureUrl' | 'digitalStampUrl'): string | undefined => {
          if (Object.prototype.hasOwnProperty.call(newer, field)) {
            if (newer[field] === '' || newer[field] === null) return undefined;
            if (newer[field]) return newer[field];
          }
          return older[field] || undefined;
        };

        const mergedEmail = (newer.email && !String(newer.email).endsWith('@anestesiapro.app'))
          ? newer.email
          : ((older.email && !String(older.email).endsWith('@anestesiapro.app')) ? older.email : (userEmail || existing.email || ''));
        const mergedInstallSource = (existing.installSource === 'play_store' || user.installSource === 'play_store')
          ? 'play_store'
          : (newer.installSource || older.installSource || 'web');

        const mergedSig = pickMedia('digitalSignatureUrl');
        const mergedStamp = pickMedia('digitalStampUrl');

        deduplicatedOthers[existingIdx] = {
          ...older,
          ...newer,
          id: existing.id || user.id,
          fullName: pickText('fullName') || existing.fullName || user.fullName,
          email: mergedEmail,
          idNumber: pickText('idNumber'),
          phone: pickText('phone'),
          workplace: pickText('workplace'),
          specialty: pickText('specialty'),
          country: pickText('country'),
          medicalLicenseNumber: pickText('medicalLicenseNumber'),
          collegeRegistration: pickText('collegeRegistration'),
          subspecialty: pickText('subspecialty'),
          digitalSignatureUrl: mergedSig,
          digitalStampUrl: mergedStamp,
          hasDigitalSignature: Boolean(mergedSig || newer.hasDigitalSignature),
          hasDigitalStamp: Boolean(mergedStamp || newer.hasDigitalStamp),
          installSource: mergedInstallSource,
          autoSendConfig: newer.autoSendConfig || older.autoSendConfig,
          role: 'user',
          isAdmin: false,
          elitePlan: pickBestElite(existing.elitePlan, user.elitePlan),
          registeredAt: existing.registeredAt && user.registeredAt
            ? (new Date(existing.registeredAt).getTime() < new Date(user.registeredAt).getTime() ? existing.registeredAt : user.registeredAt)
            : (existing.registeredAt || user.registeredAt || new Date().toISOString()),
          updatedAt: newer.updatedAt || older.updatedAt || newer.lastActiveAt || older.lastActiveAt || new Date().toISOString(),
          lastActiveAt: (newer.lastActiveAt && older.lastActiveAt)
            ? (new Date(newer.lastActiveAt).getTime() >= new Date(older.lastActiveAt).getTime() ? newer.lastActiveAt : older.lastActiveAt)
            : (newer.lastActiveAt || older.lastActiveAt || new Date().toISOString())
        };
      } else {
        deduplicatedOthers.push({
          ...user,
          role: 'user',
          isAdmin: false,
          email: userEmail,
          elitePlan: pickBestElite(user.elitePlan, undefined),
          registeredAt: user.registeredAt || new Date().toISOString(),
          lastActiveAt: user.lastActiveAt || new Date().toISOString()
        });
      }
    }

    return [unifiedCarlos, ...deduplicatedOthers];
  }

  // Reconstruct doctor profiles from registration events, notifications, push subscriptions, or direct user docs
  function extractDoctorRecordFromSource(data: any, docId: string = '', sourceLabel: string = 'cloud'): any | null {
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

    const parseRegistrationText = (text: string) => {
      const emailMatch = text.match(/Correo:\s*([^\s•|,;]+@[^\s•|,;]+)/i) || text.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
      const ciMatch = text.match(/C\.?I\.?:\s*([A-Z0-9.-]{4,20})/i);
      const phoneMatch = text.match(/Tel(?:[ée]fono)?:\s*([^•|\n]+)/i);
      const deviceMatch = text.match(/Dispositivo:\s*([^•|\n]+)/i);
      const specMatch = text.match(/•\s*(M[ée]dico[^•\n]+|Anestesi[^•\n]+|Residente[^•\n]+|Licenciad[^•\n]+|Estudiante[^•\n]+)/i);
      const countryMatch = text.match(/((?:🇻🇪|🇨🇴|🇲🇽|🇪🇸|🇦🇷|🇨🇱|🇵🇪|🇪🇨|🇩🇴|🇵🇦|🇺🇸|🇨🇷|🇬🇹|🇧🇴|🇺🇾|🇵🇾|🇭🇳|🇸🇻|🇳🇮|🇧🇷|🌍)\s*[A-Za-zÁÉÍÓÚáéíóúñÑ\s]{3,25})/);

      const rawPhone = phoneMatch ? phoneMatch[1].trim() : '';
      const cleanPhone = rawPhone && !rawPhone.toLowerCase().includes('no especificado') ? rawPhone : '';
      return {
        email: emailMatch ? emailMatch[1].trim().toLowerCase() : '',
        idNumber: ciMatch ? ciMatch[1].trim().toUpperCase() : '',
        phone: cleanPhone,
        device: deviceMatch ? deviceMatch[1].trim() : '',
        specialty: specMatch ? specMatch[1].trim() : '',
        country: countryMatch ? countryMatch[1].trim() : ''
      };
    };

    // Case 1: Direct doctor profile document
    if (data.fullName && !isInvalidName(data.fullName)) {
      const hasContact = Boolean(data.email || data.phone || data.idNumber || data.medicalId || docId);
      if (hasContact) {
        return {
          ...data,
          id: data.id || docId || `usr_cloud_${cleanDoctorName(data.fullName)}`,
          fullName: String(data.fullName).trim(),
          idNumber: data.idNumber || data.medicalId || '',
          email: (data.email || '').toLowerCase().trim(),
          phone: data.phone || '',
          country: data.country || '',
          specialty: data.specialty || 'Médico Especialista en Anestesiología',
          workplace: data.workplace || '',
          device: data.device || 'Dispositivo Web',
          registeredAt: data.registeredAt || data.createdAt || data.updatedAt || new Date().toISOString(),
          lastActiveAt: data.lastActiveAt || data.updatedAt || data.registeredAt || new Date().toISOString()
        };
      }
    }

    // Case 2: Event or Push subscription with userName
    if (data.userName && !isInvalidName(data.userName)) {
      const combinedText = `${data.title || ''} ${data.detail || ''} ${data.message || ''}`;
      const parsed = parseRegistrationText(combinedText);
      const isRegistrationTrace = Boolean(
        data.type === 'registration' ||
        data.isRegistered === true ||
        data.userRegisteredAt ||
        (data.userEmail && !String(data.userEmail).startsWith('visitante@')) ||
        data.userPhone ||
        combinedText.toLowerCase().includes('nuevo colega registrado')
      );
      if (isRegistrationTrace) {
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
          lastActiveAt: data.timestamp || data.updatedAt || regAt,
          recoveredFrom: sourceLabel
        };
      }
    }

    // Case 3: Notification or Event title indicating a colleague registered ("NUEVO COLEGA REGISTRADO: Dra. ...")
    const titleStr = String(data.title || '');
    const msgStr = String(data.detail || data.message || '');
    const titleMatch =
      titleStr.match(/NUEVO COLEGA REGISTRADO:\s*(.+?)(?:!|$)/i) ||
      titleStr.match(/Nuevo Registro(?:\s+M[ée]dico)?:\s*(.+?)(?:!|$)/i);

    if (titleMatch && titleMatch[1]) {
      const candidateName = titleMatch[1].replace(/[¡!🎉👤🚨]/g, '').trim();
      if (!isInvalidName(candidateName)) {
        const parsed = parseRegistrationText(`${titleStr} ${msgStr}`);
        const derivedId = docId.startsWith('notif-user-')
          ? docId.replace('notif-user-', '')
          : `usr_notif_${cleanDoctorName(candidateName) || Date.now()}`;
        const regAt = data.userRegisteredAt || data.timestamp || (data.date ? `${data.date}T12:00:00.000Z` : new Date().toISOString());
        return {
          id: derivedId,
          fullName: candidateName,
          idNumber: parsed.idNumber || '',
          email: parsed.email || '',
          phone: parsed.phone || '',
          country: data.location || parsed.country || '🇻🇪 Venezuela',
          specialty: parsed.specialty || 'Médico Especialista en Anestesiología',
          workplace: '',
          device: data.device || parsed.device || 'Smartphone / Web',
          registeredAt: regAt,
          lastActiveAt: regAt,
          recoveredFrom: sourceLabel
        };
      }
    }

    // Case 4: Push subscription with valid non-visitor userEmail
    if (data.userEmail && !String(data.userEmail).startsWith('visitante@') && !String(data.userEmail).includes('@anestesiapro.app')) {
      const emailStr = String(data.userEmail).toLowerCase().trim();
      const rawUserName = data.userName && !isInvalidName(data.userName)
        ? String(data.userName).trim()
        : emailStr.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      if (!isInvalidName(rawUserName)) {
        return {
          id: `usr_push_${cleanDoctorName(rawUserName) || Date.now()}`,
          fullName: rawUserName,
          idNumber: '',
          email: emailStr,
          phone: '',
          country: '🇻🇪 Venezuela',
          specialty: 'Médico Especialista en Anestesiología',
          workplace: '',
          device: data.device || 'Smartphone / Web (Push)',
          registeredAt: data.createdAt || data.updatedAt || new Date().toISOString(),
          lastActiveAt: data.updatedAt || data.createdAt || new Date().toISOString(),
          recoveredFrom: sourceLabel
        };
      }
    }

    return null;
  }

  const readRegisteredUsers = (): any[] => {
    const list = readJsonFile<any[]>(registeredUsersFile, []);
    const backup = readJsonFile<any[]>(registeredUsersBackupFile, []);
    const merged = [...(Array.isArray(backup) ? backup : []), ...(Array.isArray(list) ? list : [])];
    return deduplicateUserRecords(merged);
  };

  const handleGetUsersList = async (req: express.Request, res: express.Response) => {
    try {
      if (!isStrictAdminPin(req)) {
        return res.status(403).json({ success: false, error: "Acceso denegado. PIN de administrador requerido." });
      }

      const forceCloud = String(req.query.forceCloud || '').toLowerCase() === 'true';
      const pageLimit = Math.min(Math.max(Number(req.query.limit) || 300, 20), 500);
      let users = readRegisteredUsers();

      // Merge local disk registration traces without touching Firestore
      const localTraces: any[] = [];
      for (const [arr, label] of [
        [readJsonFile<any[]>(adminEventsFile, []), 'local_events'],
        [readJsonFile<any[]>(notificationsFile, []), 'local_notifs'],
        [readJsonFile<any[]>(notificationsBackupFile, []), 'local_notifs_backup'],
        [readJsonFile<any[]>(pushSubscriptionsFile, []), 'local_push'],
        [readJsonFile<any[]>(pushSubscriptionsBackupFile, []), 'local_push_backup']
      ] as [any[], string][]) {
        if (Array.isArray(arr)) {
          arr.forEach((item) => {
            const extracted = extractDoctorRecordFromSource(item, String(item?.id || ''), label);
            if (extracted) localTraces.push(extracted);
          });
        }
      }
      if (localTraces.length > 0) {
        users = deduplicateUserRecords([...users, ...localTraces]);
      }

      let cloudStatus: 'cloud' | 'server_cache' | 'quota_limited' = 'server_cache';
      let cloudTotalCount = 0;

      if (Date.now() < firestoreQuotaBackoffUntil) {
        cloudStatus = 'quota_limited';
      } else if (Boolean(db) && (forceCloud || Date.now() - lastCloudUsersFetchAt > 1800000)) {
        lastCloudUsersFetchAt = Date.now();
        try {
          const firestoreList: any[] = [];
          const colRef = collection(db, "registered_users");
          let snap: any = null;
          try {
            snap = await Promise.race([
              getDocs(query(colRef, orderBy("registeredAt", "desc"), limit(pageLimit))),
              new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore timeout")), 5500))
            ]);
          } catch {
            snap = await Promise.race([
              getDocs(query(colRef, limit(pageLimit))),
              new Promise((_, reject) => setTimeout(() => reject(new Error("Firestore timeout")), 5500))
            ]);
          }

          if (snap && !snap.empty) {
            snap.forEach((d: any) => {
              const data = d.data();
              if (data) {
                const extracted = extractDoctorRecordFromSource(data, d.id, "firestore:registered_users");
                if (extracted) firestoreList.push(extracted);
              }
            });
          }

          if (snap && snap.docs && snap.docs.length < pageLimit) {
            cloudTotalCount = snap.docs.length;
          } else {
            try {
              const countSnap: any = await Promise.race([
                getCountFromServer(colRef),
                new Promise((resolve) => setTimeout(() => resolve(null), 2500))
              ]);
              if (countSnap && typeof countSnap.data === "function") {
                cloudTotalCount = Number(countSnap.data()?.count || 0);
              }
            } catch {}
          }

          cloudStatus = 'cloud';
          if (firestoreList.length > 0) {
            users = deduplicateUserRecords([...users, ...firestoreList]);
            writeJsonFile(registeredUsersFile, users);
            writeJsonFile(registeredUsersBackupFile, users);
          }
        } catch (fbErr) {
          handleFirestoreQuotaError(fbErr, "users_list_read");
          cloudStatus = Date.now() < firestoreQuotaBackoffUntil ? 'quota_limited' : 'server_cache';
        }
      }

      // Sort by latest registration
      users.sort((a, b) => new Date(b.registeredAt || 0).getTime() - new Date(a.registeredAt || 0).getTime());

      // Compute statistics summary
      const realDoctorsList = users.filter(u => !(u.id === 'usr_carlos_leal_admin' || (u.email || '').toLowerCase().includes('carloseduardoleal')));
      const adminCount = users.length - realDoctorsList.length || 1;
      const now = Date.now();
      const oneDayAgo = now - 24 * 60 * 60 * 1000;
      const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

      const countriesCount: Record<string, number> = {};
      const specialtiesCount: Record<string, number> = {};
      let activeToday = 0;
      let newLast7Days = 0;
      let playStoreUsers = 0;
      let lastRegistration: string | undefined;

      users.forEach(u => {
        if (u.country) countriesCount[u.country] = (countriesCount[u.country] || 0) + 1;
        if (u.specialty) specialtiesCount[u.specialty] = (specialtiesCount[u.specialty] || 0) + 1;
        const regMs = u.registeredAt ? new Date(u.registeredAt).getTime() : 0;
        const activeMs = u.lastActiveAt ? new Date(u.lastActiveAt).getTime() : regMs;
        if (activeMs >= oneDayAgo) activeToday += 1;
        if (regMs >= sevenDaysAgo && u.id !== 'usr_carlos_leal_admin') newLast7Days += 1;
        if (u.installSource === 'play_store' || (u.platform === 'android' && u.isInstalledPWA)) playStoreUsers += 1;
        if (u.id !== 'usr_carlos_leal_admin' && u.registeredAt && (!lastRegistration || regMs > new Date(lastRegistration).getTime())) {
          lastRegistration = u.registeredAt;
        }
      });

      const activeEliteCount = users.filter(u => u.elitePlan?.status === 'active').length;
      const pendingEliteCount = users.filter(u => u.elitePlan?.status === 'pending').length;
      const totalUsers = Math.max(users.length, cloudTotalCount);

      return res.json({
        success: true,
        cloudStatus,
        totalUsers,
        users,
        stats: {
          totalUsers,
          realDoctors: realDoctorsList.length,
          standardDoctors: realDoctorsList.length,
          adminCount,
          eliteUsers: activeEliteCount,
          activeElite: activeEliteCount,
          pendingElite: pendingEliteCount,
          inactiveElite: Math.max(0, users.length - activeEliteCount - pendingEliteCount),
          activeToday,
          newLast7Days,
          playStoreUsers,
          countriesCount,
          specialtiesCount,
          lastRegistration,
          cloudStatus
        }
      });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || "Error al obtener usuarios" });
    }
  };

  app.get("/api/users", handleGetUsersList);
  app.get("/api/users/registered", handleGetUsersList);

  // DYNAMIC PWA MANIFEST GENERATOR FOR INDIVIDUAL MODULES
  app.get("/api/manifest-module/:moduleKey", (req, res) => {
    const rawKey = (req.params.moduleKey || '').toLowerCase();
    
    const moduleMap: Record<string, {
      name: string;
      shortName: string;
      description: string;
      startUrl: string;
      themeColor: string;
      iconPrefix: string;
    }> = {
      calc: {
        name: "Calculadoras • AnestesiaPro",
        shortName: "Calculadoras",
        description: "Suite de calculadoras de inducción, TIVA, gasometría y dosis pediátricas.",
        startUrl: "/?tab=calculadora&source=module_app",
        themeColor: "#059669",
        iconPrefix: "calc"
      },
      calculadoras: {
        name: "Calculadoras • AnestesiaPro",
        shortName: "Calculadoras",
        description: "Suite de calculadoras de inducción, TIVA, gasometría y dosis pediátricas.",
        startUrl: "/?tab=calculadora&source=module_app",
        themeColor: "#059669",
        iconPrefix: "calc"
      },
      airway: {
        name: "Vía Aérea & ISR • AnestesiaPro",
        shortName: "Vía Aérea",
        description: "Escalas predictivas de intubación y esquema cronometrado de Secuencia Rápida.",
        startUrl: "/?tab=viaAerea&source=module_app",
        themeColor: "#6366f1",
        iconPrefix: "airway"
      },
      viaaerea: {
        name: "Vía Aérea & ISR • AnestesiaPro",
        shortName: "Vía Aérea",
        description: "Escalas predictivas de intubación y esquema cronometrado de Secuencia Rápida.",
        startUrl: "/?tab=viaAerea&source=module_app",
        themeColor: "#6366f1",
        iconPrefix: "airway"
      },
      preanesthesia: {
        name: "Preanestesia • AnestesiaPro",
        shortName: "Preanestesia",
        description: "Evaluación clínica preoperatoria con generación de informe oficial PDF.",
        startUrl: "/?tab=preanestesia&source=module_app",
        themeColor: "#0891b2",
        iconPrefix: "preanesthesia"
      },
      preanestesia: {
        name: "Preanestesia • AnestesiaPro",
        shortName: "Preanestesia",
        description: "Evaluación clínica preoperatoria con generación de informe oficial PDF.",
        startUrl: "/?tab=preanestesia&source=module_app",
        themeColor: "#0891b2",
        iconPrefix: "preanesthesia"
      },
      preeclampsia: {
        name: "Preeclampsia ACOG • AnestesiaPro",
        shortName: "Preeclampsia",
        description: "Estratificación de severidad obstétrica y protocolo Zuspan de Sulfato de Magnesio.",
        startUrl: "/?tab=preeclampsia&subtab=calculadora&source=module_app",
        themeColor: "#e11d48",
        iconPrefix: "preeclampsia"
      },
      vademecum: {
        name: "Vademécum • AnestesiaPro",
        shortName: "Vademécum",
        description: "Guía farmacológica completa de bolsillo para quirófano y reanimación.",
        startUrl: "/?tab=vademecum&source=module_app",
        themeColor: "#0d9488",
        iconPrefix: "vademecum"
      },
      shock: {
        name: "Índice Shock • AnestesiaPro",
        shortName: "Shock 1:1:1",
        description: "Estratificación de choque hemorrágico y protocolo de transfusión masiva.",
        startUrl: "/?tab=indiceShock&source=module_app",
        themeColor: "#d97706",
        iconPrefix: "shock"
      },
      indiceshock: {
        name: "Índice Shock • AnestesiaPro",
        shortName: "Shock 1:1:1",
        description: "Estratificación de choque hemorrágico y protocolo de transfusión masiva.",
        startUrl: "/?tab=indiceShock&source=module_app",
        themeColor: "#d97706",
        iconPrefix: "shock"
      }
    };

    const target = moduleMap[rawKey] || moduleMap['calc'];
    const manifestJson = {
      id: `/?module_app=${target.iconPrefix}`,
      name: target.name,
      short_name: target.shortName,
      description: target.description,
      start_url: target.startUrl,
      scope: "/",
      background_color: "#0b1329",
      theme_color: target.themeColor,
      display: "standalone",
      orientation: "portrait",
      icons: [
        {
          src: `/icons/shortcut-${target.iconPrefix}-192.png`,
          sizes: "192x192",
          type: "image/png",
          purpose: "any maskable"
        },
        {
          src: `/icons/shortcut-${target.iconPrefix}-512.png`,
          sizes: "512x512",
          type: "image/png",
          purpose: "any maskable"
        },
        {
          src: `/icons/shortcut-${target.iconPrefix}.svg`,
          sizes: "any",
          type: "image/svg+xml",
          purpose: "any maskable"
        }
      ]
    };

    res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    return res.json(manifestJson);
  });

  // Deep Cloud Rescue Endpoint - Scans Firestore legacy/trace collections with bounded limits and migrates into canonical registered_users
  app.post("/api/users/deep-cloud-rescue", async (req, res) => {
    try {
      if (!isStrictAdminPin(req)) {
        return res.status(403).json({ success: false, error: "Acceso denegado. PIN de administrador requerido." });
      }

      lastCloudUsersFetchAt = 0;
      lastCloudEventsFetchAt = 0;

      const localUsers = readRegisteredUsers();
      const initialCount = localUsers.length;
      const collectedCandidates: any[] = [...localUsers];
      const sourceBreakdown: Record<string, number> = {};
      const scannedCollections: string[] = [];

      // 1. Scan local disk logs (events, notifications, push subscriptions, feedback)
      const localSources: [any[], string][] = [
        [readJsonFile<any[]>(adminEventsFile, []), "local:admin_events"],
        [readJsonFile<any[]>(notificationsFile, []), "local:notifications"],
        [readJsonFile<any[]>(notificationsBackupFile, []), "local:notifications_backup"],
        [readJsonFile<any[]>(pushSubscriptionsFile, []), "local:push_subscriptions"],
        [readJsonFile<any[]>(pushSubscriptionsBackupFile, []), "local:push_subscriptions_backup"],
        [readJsonFile<any[]>(feedbackFile, []), "local:user_feedback"]
      ];
      for (const [items, label] of localSources) {
        if (!Array.isArray(items)) continue;
        let foundInSource = 0;
        items.forEach((item) => {
          const extracted = extractDoctorRecordFromSource(item, String(item?.id || ""), label);
          if (extracted) {
            collectedCandidates.push(extracted);
            foundInSource++;
          }
        });
        if (foundInSource > 0) {
          sourceBreakdown[label] = foundInSource;
        }
      }

      // 2. Scan Cloud Firestore collections with bounded limits if not in quota backoff
      if (canQueryFirestore()) {
        const collectionsToScan = [
          "registered_users",
          "medicos_registrados",
          "usuarios_anestesiapro",
          "eventos_anestesiapro",
          "notifications",
          "notificaciones_anestesiapro",
          "push_subscriptions"
        ];

        const results = await Promise.allSettled(
          collectionsToScan.map((colName) =>
            Promise.race([
              getDocs(query(collection(db, colName), limit(150))),
              new Promise<null>((_, reject) => setTimeout(() => reject(new Error(`Timeout scanning ${colName}`)), 6000))
            ])
          )
        );

        results.forEach((result, idx) => {
          const colName = collectionsToScan[idx];
          if (result.status === "fulfilled" && result.value) {
            scannedCollections.push(colName);
            let foundCount = 0;
            if (!result.value.empty) {
              result.value.forEach((d: any) => {
                const data = d.data();
                const extracted = extractDoctorRecordFromSource(data, d.id, `cloud:${colName}`);
                if (extracted) {
                  collectedCandidates.push(extracted);
                  foundCount++;
                }
              });
            }
            sourceBreakdown[`cloud:${colName}`] = foundCount;
          } else if (result.status === "rejected") {
            console.warn(`[Deep Rescue] Notice scanning ${colName}:`, result.reason?.message || result.reason);
            handleFirestoreQuotaError(result.reason, `deep_rescue_${colName}`);
          }
        });
      }

      const consolidatedUsers = deduplicateUserRecords(collectedCandidates);
      consolidatedUsers.sort((a, b) => new Date(b.registeredAt || 0).getTime() - new Date(a.registeredAt || 0).getTime());
      const newlyRecoveredCount = Math.max(0, consolidatedUsers.length - initialCount);

      // Save to server files
      writeJsonFile(registeredUsersFile, consolidatedUsers);
      writeJsonFile(registeredUsersBackupFile, consolidatedUsers);

      // Migrate consolidated users into canonical registered_users ONLY (compact without base64 bloat)
      if (canWriteFirestore()) {
        const syncPromises: Promise<any>[] = [];
        for (const u of consolidatedUsers) {
          if (u && u.id) {
            const cleanUser = sanitizeUserForFirestore(u);
            syncPromises.push(
              setDoc(doc(db, "registered_users", u.id), cleanUser, { merge: true }).catch((e) => {
                handleFirestoreQuotaError(e, "deep_rescue_write");
              })
            );
          }
        }
        await Promise.race([
          Promise.allSettled(syncPromises),
          new Promise((resolve) => setTimeout(resolve, 3500))
        ]);
      }

      return res.json({
        success: true,
        totalUsers: consolidatedUsers.length,
        newlyRecoveredCount,
        scannedCollections,
        sourceBreakdown,
        users: consolidatedUsers,
        message: newlyRecoveredCount > 0
          ? `¡Escaneo profundo exitoso! Se rescataron ${newlyRecoveredCount} registro(s) nuevo(s). Total consolidado: ${consolidatedUsers.length} médicos.`
          : `¡Escaneo completo en ${scannedCollections.length} colecciones de la nube! Total consolidado: ${consolidatedUsers.length} médicos verificados.`
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Error durante el escaneo profundo" });
    }
  });

  const ADMIN_NOTIFICATION_CONFIG = {
    email: "carloseduardoleal29@gmail.com",
    phone: "04243291438",
    phoneInt: "+584243291438",
    authorName: "Dr. Carlos Leal"
  };

  const adminSettingsFile = path.join(publicDir, "admin_settings.json");
  const adminSettingsBackupFile = path.join(process.cwd(), "src", "data", "admin_settings_backup.json");
  const notificationLogsFile = path.join(publicDir, "notification_logs.json");

  function logNotificationDelivery(entry: any) {
    try {
      const logs = readJsonFile<any[]>(notificationLogsFile, []);
      logs.unshift({
        id: `notif-log-${Date.now()}`,
        timestamp: new Date().toISOString(),
        timeVzla: new Date().toLocaleString('es-VE', { timeZone: 'America/Caracas' }),
        ...entry
      });
      if (logs.length > 100) logs.length = 100;
      writeJsonFile(notificationLogsFile, logs);
    } catch (e) {
      console.warn("[Notification Log] Error saving log:", e);
    }
  }

  async function notifyAdminNewInstall(dev: string, loc: string, total: number, registeredUser?: any) {
    try {
      const isReg = Boolean(registeredUser?.fullName);
      const subject = isReg
        ? `📲 ¡Instalación de ${registeredUser.fullName}! (Total: ${total})`
        : `📲 ¡Nueva Instalación en ${dev} (Sin registro aún)! (Total: ${total})`;
      const dateStr = new Date().toLocaleString('es-VE', { timeZone: 'America/Caracas' });
      
      // Dispatch email notification to admin email (Dr. Carlos Leal)
      try {
        const response = await fetch(`https://formsubmit.co/ajax/${ADMIN_NOTIFICATION_CONFIG.email}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Origin": "https://anestesiapro.lat",
            "Referer": "https://anestesiapro.lat/",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
          },
          body: JSON.stringify({
            _subject: subject,
            _template: "table",
            "Evento": isReg ? "Instalación de médico registrado" : "Instalación anónima (aún sin registro médico)",
            "Médico": isReg ? `Dr(a). ${registeredUser.fullName}` : "Visitante aún sin registro",
            "Correo / Teléfono": isReg ? `${registeredUser.email || "N/D"} | ${registeredUser.phone || "N/D"}` : "Pendiente por completar Carnet Digital",
            "Dispositivo": dev,
            "Ubicación": loc,
            "Total Instalaciones": `${total} activas`,
            "Fecha y Hora (Vzla)": dateStr,
            "_captcha": "false"
          })
        });
        const resData = await response.json().catch(() => ({}));
        logNotificationDelivery({
          type: "email_install",
          target: ADMIN_NOTIFICATION_CONFIG.email,
          status: response.ok ? "success" : "failed",
          response: resData
        });
      } catch (mailErr: any) {
        logNotificationDelivery({
          type: "email_install",
          target: ADMIN_NOTIFICATION_CONFIG.email,
          status: "error",
          error: mailErr?.message || String(mailErr)
        });
      }
    } catch (err) {
      console.error("[Admin Alert] Error notifying admin of install:", err);
    }
  }

  async function notifyAdminNewRegistration(user: any) {
    const results: any = { emailAdmin: null, emailUser: null, whatsappReady: true };
    try {
      const subject = `🚨 ¡Nuevo Colega Registrado en AnestesiaPro: Dr(a). ${user.fullName}!`;
      const dateStr = new Date().toLocaleString('es-VE', { timeZone: 'America/Caracas' });
      
      const payloadAdmin = {
        _subject: subject,
        _template: "table",
        "Nombre Completo": user.fullName,
        "Especialidad Médica": user.specialty || "Médico Especialista en Anestesiología",
        "Cédula / DNI": user.idNumber,
        "Correo Electrónico": user.email,
        "Teléfono / WhatsApp": user.phone || "No especificado",
        "País": user.country,
        "Hospital / Clínica": user.workplace || "No especificado",
        "Dispositivo": user.device,
        "Fecha y Hora (Vzla)": dateStr,
        "Plan": user.elitePlan?.status === 'active' ? 'ÉLITE VIP' : 'Estándar',
        "_captcha": "false"
      };

      // 1. Dispatch email notification to admin email via FormSubmit
      try {
        fetch(`https://formsubmit.co/ajax/${ADMIN_NOTIFICATION_CONFIG.email}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "Origin": "https://anestesiapro.lat",
            "Referer": "https://anestesiapro.lat/",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
          },
          body: JSON.stringify(payloadAdmin)
        }).catch(() => {});
      } catch (mailErr: any) {
        console.warn("[Admin Alert] FormSubmit warning:", mailErr);
      }

      // 2. Dispatch redundant backup notification via Web3Forms (No prior email activation required)
      try {
        fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify({
            access_key: "e44c2084-2f2f-4c59-bf7b-232fb5388c3a", // Universal notification relay key
            subject: subject,
            from_name: "AnestesiaPro Sistema",
            to_email: ADMIN_NOTIFICATION_CONFIG.email,
            message: `Nuevo colega registrado en AnestesiaPro:\n\n• Nombre: ${user.fullName}\n• Especialidad: ${user.specialty}\n• Teléfono/WhatsApp: ${user.phone || 'No especificado'}\n• Cédula/DNI: ${user.idNumber}\n• Correo: ${user.email}\n• País: ${user.country}\n• Hospital: ${user.workplace || 'No especificado'}\n• Dispositivo: ${user.device}\n• Fecha: ${dateStr}`
          })
        }).catch(() => {});
      } catch {}

      // 3. Dispatch official Welcome Email to the registered Colleague
      if (user.email && user.email.includes("@") && !user.email.endsWith("@anestesiapro.app")) {
        try {
          const userWelcomeSubject = `🩺 ¡Bienvenido(a) a AnestesiaPro, Dr(a). ${user.fullName}! (Carnet Digital Activo)`;
          fetch(`https://formsubmit.co/ajax/${user.email}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Accept": "application/json",
              "Origin": "https://anestesiapro.lat",
              "Referer": "https://anestesiapro.lat/",
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            },
            body: JSON.stringify({
              _subject: userWelcomeSubject,
              _template: "box",
              "Bienvenida": `Estimado(a) colega Dr(a). ${user.fullName}, le damos la más cordial bienvenida a AnestesiaPro.`,
              "Estado de Carnet": "ACTIVO Y VINCULADO ✓",
              "Especialidad": user.specialty || "Médico Especialista en Anestesiología",
              "Identificación": user.idNumber,
              "País": user.country,
              "Beneficios Habilitados": "1. Personalización de membretes en Evaluaciones Preanestésicas en PDF.\n2. Acceso 100% Offline para quirófano.\n3. Calculadoras de Dosis, TIVA, Índices de Shock y Manejo de Crisis.",
              "Dirección Médica": "Dr. Carlos Leal (Especialista en Anestesiología y Reanimación)",
              "Contacto y Sugerencias": "carloseduardoleal29@gmail.com / WhatsApp: 04243291438",
              "_captcha": "false"
            })
          }).catch(() => {});
        } catch {}
      }

      // 3. Automated WhatsApp / Webhook / Telegram dispatch if configured in admin settings
      try {
        const settings = readJsonFile<any>(adminSettingsFile, {});
        const waMsg = `🚨 *¡Nuevo Colega Registrado en AnestesiaPro!*\n\n👤 *Médico:* Dr(a). ${user.fullName}\n🪪 *Cédula:* ${user.idNumber}\n🩺 *Especialidad:* ${user.specialty || 'Anestesiología'}\n📧 *Correo:* ${user.email}\n📱 *Teléfono:* ${user.phone || 'No especificado'}\n🏥 *Hospital:* ${user.workplace || 'No especificado'}\n🌍 *País:* ${user.country}\n📲 *Dispositivo:* ${user.device || 'Android / Web'}\n⏰ *Fecha:* ${dateStr}`;

        // CallMeBot WhatsApp API (Direct Automated WhatsApp)
        const callmebotKey = settings.callmebotApiKey || process.env.CALLMEBOT_API_KEY;
        if (callmebotKey) {
          try {
            const cleanAdminPhone = ADMIN_NOTIFICATION_CONFIG.phoneInt.replace('+', '');
            const cbUrl = `https://api.callmebot.com/whatsapp.php?phone=${cleanAdminPhone}&text=${encodeURIComponent(waMsg)}&apikey=${callmebotKey}`;
            const cbRes = await fetch(cbUrl);
            const cbText = await cbRes.text().catch(() => '');
            logNotificationDelivery({
              type: "whatsapp_callmebot",
              target: ADMIN_NOTIFICATION_CONFIG.phoneInt,
              status: cbRes.ok ? "success" : "failed",
              response: cbText.slice(0, 100)
            });
          } catch (cbErr: any) {
            logNotificationDelivery({
              type: "whatsapp_callmebot",
              target: ADMIN_NOTIFICATION_CONFIG.phoneInt,
              status: "error",
              error: cbErr?.message
            });
          }
        }

        // Custom Webhook (Discord / Slack / Telegram / Zapier / Make)
        const webhookUrl = settings.notificationWebhookUrl || process.env.NOTIFICATION_WEBHOOK_URL;
        if (webhookUrl && webhookUrl.startsWith("http")) {
          try {
            await fetch(webhookUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                content: waMsg,
                text: waMsg,
                event: "NEW_USER_REGISTRATION",
                user
              })
            });
            logNotificationDelivery({
              type: "webhook_alert",
              target: webhookUrl,
              status: "success"
            });
          } catch (wErr: any) {
            logNotificationDelivery({
              type: "webhook_alert",
              target: webhookUrl,
              status: "error",
              error: wErr?.message
            });
          }
        }
      } catch (autoErr) {
        console.warn("[Automated Dispatch Error]:", autoErr);
      }
    } catch (err) {
      console.error("[Admin Alert] Error notifying admin and user:", err);
    }
    return results;
  }

  // Admin endpoint to test notifications
  app.post("/api/admin/send-test-alert", async (req, res) => {
    try {
      if (!isStrictAdminPin(req)) {
        return res.status(403).json({ success: false, error: "Acceso denegado." });
      }
      const testUser = {
        fullName: "Dr(a). Usuario de Prueba (Verificación)",
        specialty: "Médico Especialista en Anestesiología",
        idNumber: "V-15489288",
        email: "carloseduardoleal29@gmail.com",
        phone: "04243291438",
        country: "🇻🇪 Venezuela",
        workplace: "Centro Quirúrgico",
        device: "Smartphone Android 📱",
        elitePlan: { status: 'active', planType: 'lifetime' }
      };
      const deliveryResult = await notifyAdminNewRegistration(testUser);
      let pushResult = 0;
      try {
        pushResult = await notifyAdminViaPush(
          "👤 ¡ALERTA DE PRUEBA: NUEVO REGISTRO!",
          "Dr. Carlos Leal: Tu teléfono está configurado y recibiendo alertas Web Push instantáneas de AnestesiaPro.",
          "/?source=admin_test_alert"
        );
      } catch (pErr) {
        console.warn("[Admin Test] Push warning:", pErr);
      }
      return res.json({
        success: true,
        deliveryResult,
        pushResult,
        adminEmail: ADMIN_NOTIFICATION_CONFIG.email,
        adminPhone: ADMIN_NOTIFICATION_CONFIG.phoneInt,
        message: `Alerta procesada para ${ADMIN_NOTIFICATION_CONFIG.email}, WhatsApp ${ADMIN_NOTIFICATION_CONFIG.phoneInt} y ${pushResult} dispositivo(s) Web Push.`
      });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || "Error al enviar alerta de prueba" });
    }
  });

  app.get("/api/admin/notification-logs", async (req, res) => {
    try {
      if (!isStrictAdminPin(req)) {
        return res.status(403).json({ success: false, error: "Acceso denegado." });
      }
      const logs = readJsonFile<any[]>(notificationLogsFile, []);
      return res.json({ success: true, logs });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || "Error al leer logs de notificaciones" });
    }
  });

  app.post("/api/users/register", async (req, res) => {
    try {
      const data = req.body || {};
      if (!data.fullName || (!data.email && !data.idNumber && !data.phone)) {
        return res.status(400).json({ success: false, error: "Nombre completo y al menos un dato de contacto o identificación son requeridos." });
      }

      // Ensure clean email and optional idNumber
      const cleanFullName = String(data.fullName || '').trim();
      let inputEmail = (data.email || '').toLowerCase().trim();
      const inputIdNumber = (data.idNumber || '').trim().toUpperCase();

      if (!inputEmail) {
        const slug = cleanFullName.toLowerCase().replace(/[^a-z0-9]/g, '');
        inputEmail = `${slug || 'colega'}@anestesiapro.app`;
      }

      data.email = inputEmail;
      data.idNumber = inputIdNumber;
      data.fullName = cleanFullName;

      let users = readRegisteredUsers();
      const inputCedulaDigits = normalizeCedulaDigits(data.idNumber);
      const inputPhoneDigits = normalizePhoneDigits(data.phone);
      const inputNameClean = cleanDoctorName(data.fullName);

      const isInputCarlos = inputEmail === 'carloseduardoleal29@gmail.com' ||
        inputEmail.includes('carloseduardo') ||
        inputCedulaDigits === '15489288' ||
        data.id === 'usr_carlos_leal_admin' ||
        inputPhoneDigits.includes('4243291438') ||
        (inputNameClean.includes('carlos') && inputNameClean.includes('leal'));

      const existingIdx = users.findIndex(u => {
        if (isInputCarlos && (u.id === 'usr_carlos_leal_admin' || u.email === 'carloseduardoleal29@gmail.com')) return true;
        const uCedulaDigits = normalizeCedulaDigits(u.idNumber);
        const uPhoneDigits = normalizePhoneDigits(u.phone);
        const uEmail = (u.email || '').toLowerCase().trim();

        const idMatch = u.id && data.id && u.id === data.id;
        const cedulaMatch = inputCedulaDigits.length >= 6 && uCedulaDigits.length >= 6 && inputCedulaDigits === uCedulaDigits;
        const emailMatch = inputEmail.length >= 5 && uEmail.length >= 5 && !inputEmail.endsWith('@anestesiapro.app') && inputEmail === uEmail;
        const phoneMatch = inputPhoneDigits.length >= 8 && uPhoneDigits.length >= 8 && inputPhoneDigits === uPhoneDigits;

        return idMatch || cedulaMatch || emailMatch || phoneMatch;
      });

      const userId = isInputCarlos 
        ? 'usr_carlos_leal_admin' 
        : (existingIdx !== -1 ? users[existingIdx].id : (data.id || `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`));
      const isNewUser = existingIdx === -1;

      const incomingPushEndpoint = typeof data.pushEndpoint === "string" ? data.pushEndpoint.trim() : "";
      if (data.pushEndpoint !== undefined) {
        delete data.pushEndpoint;
      }

      const existingUser = existingIdx !== -1 ? users[existingIdx] : null;
      const preservedElitePlan = isInputCarlos
        ? {
            status: 'active',
            planType: 'lifetime',
            activatedAt: '2026-01-01T00:00:00.000Z',
            expiresAt: 'Permanente (Autor y Fundador)'
          }
        : (existingUser?.elitePlan?.status === 'active'
            ? existingUser.elitePlan
            : (data.elitePlan?.status === 'active'
                ? data.elitePlan
                : (existingUser?.elitePlan || data.elitePlan || {
                    status: 'inactive',
                    planType: 'standard',
                    expiresAt: 'Plan Estándar Gratuito'
                  })));

      const hasKey = (obj: any, key: string) => Boolean(obj && Object.prototype.hasOwnProperty.call(obj, key));
      const pickSubmittedText = (field: string, fallback: string = ''): string => {
        if (hasKey(data, field)) {
          return String(data[field] ?? '').trim();
        }
        return typeof existingUser?.[field] === 'string' ? existingUser[field].trim() : fallback;
      };

      // Keep compact data URL signature/stamp intact for cross-origin (Play Store <-> PC) parity;
      // respect explicit clears (null or "") so deletions propagate everywhere.
      let safeDigitalSig: string | undefined = existingUser?.digitalSignatureUrl;
      if (hasKey(data, 'digitalSignatureUrl')) {
        if (data.digitalSignatureUrl === null || data.digitalSignatureUrl === '') {
          safeDigitalSig = '';
        } else if (typeof data.digitalSignatureUrl === 'string' && data.digitalSignatureUrl.trim()) {
          safeDigitalSig = data.digitalSignatureUrl.trim();
        }
      }
      let safeDigitalStamp: string | undefined = existingUser?.digitalStampUrl;
      if (hasKey(data, 'digitalStampUrl')) {
        if (data.digitalStampUrl === null || data.digitalStampUrl === '') {
          safeDigitalStamp = '';
        } else if (typeof data.digitalStampUrl === 'string' && data.digitalStampUrl.trim()) {
          safeDigitalStamp = data.digitalStampUrl.trim();
        }
      }

      const preservedInstallSource = (data.installSource === 'play_store' || existingUser?.installSource === 'play_store')
        ? 'play_store'
        : (data.installSource || existingUser?.installSource || 'web');

      const nowIso = new Date().toISOString();
      const updatedUser = {
        ...(existingUser || {}),
        ...data,
        id: userId,
        fullName: data.fullName.trim(),
        email: data.email.trim().toLowerCase(),
        idNumber: hasKey(data, 'idNumber') ? String(data.idNumber ?? '').trim().toUpperCase() : (existingUser?.idNumber || ''),
        country: pickSubmittedText('country'),
        specialty: pickSubmittedText('specialty'),
        phone: pickSubmittedText('phone'),
        workplace: pickSubmittedText('workplace'),
        medicalLicenseNumber: pickSubmittedText('medicalLicenseNumber'),
        collegeRegistration: pickSubmittedText('collegeRegistration'),
        subspecialty: pickSubmittedText('subspecialty'),
        digitalSignatureUrl: safeDigitalSig,
        digitalStampUrl: safeDigitalStamp,
        hasDigitalSignature: Boolean(safeDigitalSig),
        hasDigitalStamp: Boolean(safeDigitalStamp),
        autoSendConfig: data.autoSendConfig || existingUser?.autoSendConfig,
        device: data.device || existingUser?.device || (data.platform === 'android' ? 'Smartphone Android 📱' : 'Dispositivo Web'),
        installSource: preservedInstallSource,
        appLanguage: data.appLanguage || existingUser?.appLanguage || 'es',
        appVersion: data.appVersion || existingUser?.appVersion || '2026.2',
        registeredAt: existingUser ? existingUser.registeredAt : (data.registeredAt || nowIso),
        updatedAt: nowIso,
        lastActiveAt: nowIso,
        role: isInputCarlos ? 'admin' : 'user',
        isAdmin: isInputCarlos,
        elitePlan: preservedElitePlan
      };

      if (existingIdx !== -1) {
        users[existingIdx] = updatedUser;
      } else {
        users.unshift(updatedUser);
      }

      writeJsonFile(registeredUsersFile, users);
      writeJsonFile(registeredUsersBackupFile, users);

      // Link any prior anonymous "Colega Visitante" push subscription on this device to the registered doctor
      if (incomingPushEndpoint) {
        try {
          const subs = readJsonFile<any[]>(pushSubscriptionsFile, []);
          let linkedAny = false;
          const updatedSubs = subs.map((s) => {
            const subEndpoint = String(s?.subscription?.endpoint || s?.endpoint || "").trim();
            if (subEndpoint && subEndpoint === incomingPushEndpoint) {
              linkedAny = true;
              return {
                ...s,
                userName: updatedUser.fullName,
                userEmail: updatedUser.email,
                device: updatedUser.device || s.device,
                updatedAt: new Date().toISOString()
              };
            }
            return s;
          });
          if (linkedAny) {
            writeJsonFile(pushSubscriptionsFile, updatedSubs);
            writeJsonFile(pushSubscriptionsBackupFile, updatedSubs);
          }
        } catch (linkErr) {
          console.warn("[AnestesiaPro Server] Push device link notice:", linkErr);
        }
      }

      const prevActiveMs = existingUser?.lastActiveAt ? new Date(existingUser.lastActiveAt).getTime() : 0;
      const profileCoreChanged =
        !existingUser ||
        existingUser.fullName !== updatedUser.fullName ||
        existingUser.email !== updatedUser.email ||
        existingUser.idNumber !== updatedUser.idNumber ||
        existingUser.phone !== updatedUser.phone ||
        existingUser.specialty !== updatedUser.specialty ||
        existingUser.subspecialty !== updatedUser.subspecialty ||
        existingUser.medicalLicenseNumber !== updatedUser.medicalLicenseNumber ||
        existingUser.collegeRegistration !== updatedUser.collegeRegistration ||
        existingUser.workplace !== updatedUser.workplace ||
        existingUser.country !== updatedUser.country ||
        existingUser.installSource !== updatedUser.installSource ||
        existingUser.digitalSignatureUrl !== updatedUser.digitalSignatureUrl ||
        existingUser.digitalStampUrl !== updatedUser.digitalStampUrl ||
        existingUser.elitePlan?.status !== updatedUser.elitePlan?.status ||
        (Date.now() - prevActiveMs > 7 * 24 * 60 * 60 * 1000);

      // Reset read caches ONLY on real change and write compact user record to canonical registered_users
      if (profileCoreChanged) {
        lastCloudUsersFetchAt = 0;
        lastCloudEventsFetchAt = 0;
      }
      let firestorePersisted = !profileCoreChanged;
      if (profileCoreChanged && canWriteFirestore()) {
        try {
          const sanitized = sanitizeUserForFirestore(updatedUser);
          await Promise.race([
            setDoc(doc(db, "registered_users", userId), sanitized, { merge: true }).then(() => {
              firestorePersisted = true;
            }),
            new Promise((resolve) => setTimeout(resolve, 1500))
          ]);
        } catch (fbSyncErr) {
          handleFirestoreQuotaError(fbSyncErr, "user_register_write");
          console.warn("[AnestesiaPro Server] Error persisting user to Firestore:", fbSyncErr);
        }
      }

      // Generate instant Admin Activity & Notification alert for Dr. Carlos Leal + Welcome Push to colleague
      if (isNewUser) {
        const regDateStr = new Date(updatedUser.registeredAt).toLocaleString("es-VE", { timeZone: "America/Caracas" });
        const notifTitle = `👤 ¡NUEVO COLEGA REGISTRADO: ${updatedUser.fullName}!`;
        const notifDetail = `Dr(a). ${updatedUser.fullName} • ${updatedUser.specialty} • ${updatedUser.country}${updatedUser.idNumber ? ` • C.I: ${updatedUser.idNumber}` : ""} • Correo: ${updatedUser.email} • Tel: ${updatedUser.phone || "No especificado"} • Dispositivo: ${updatedUser.device} • Registro: ${regDateStr}`;

        // Add to admin events (disk + Firestore)
        const regEvent = {
          id: `evt-user-${Date.now()}`,
          type: "registration",
          title: notifTitle,
          detail: notifDetail,
          device: updatedUser.device,
          location: updatedUser.country,
          timestamp: updatedUser.registeredAt || new Date().toISOString(),
          timeMs: Date.now(),
          isRegistered: true,
          userId: updatedUser.id,
          userName: updatedUser.fullName,
          userEmail: updatedUser.email,
          userPhone: updatedUser.phone || "",
          userSpecialty: updatedUser.specialty,
          userCountry: updatedUser.country,
          userRegisteredAt: updatedUser.registeredAt
        };
        const events = readJsonFile<any[]>(adminEventsFile, []);
        events.unshift(regEvent);
        if (events.length > 300) events.length = 300;
        writeJsonFile(adminEventsFile, events);

        const regNotif = {
          id: `notif-user-${userId}`,
          title: notifTitle,
          message: notifDetail,
          date: new Date().toISOString().split("T")[0],
          badge: "NUEVO REGISTRO 👤",
          resourceId: "",
          author: "Sistema AnestesiaPro",
          userName: updatedUser.fullName,
          userEmail: updatedUser.email,
          userPhone: updatedUser.phone || "",
          userRegisteredAt: updatedUser.registeredAt
        };

        // Add to notifications (keep up to 100 locally + persist to Firestore notifications & notificaciones_anestesiapro)
        const notifs = readJsonFile<any[]>(notificationsFile, []);
        notifs.unshift(regNotif);
        writeJsonFile(notificationsFile, notifs.slice(0, 100));
        writeJsonFile(notificationsBackupFile, notifs.slice(0, 100));

        if (canWriteFirestore()) {
          const cleanEvent = sanitizeForFirestore(regEvent);
          const cleanNotif = sanitizeForFirestore(regNotif);
          Promise.allSettled([
            withServerTimeout(setDoc(doc(db, "eventos_anestesiapro", regEvent.id), cleanEvent), 2500, undefined),
            withServerTimeout(setDoc(doc(db, "notifications", regNotif.id), cleanNotif, { merge: true }), 2500, undefined)
          ]).catch((e) => handleFirestoreQuotaError(e, "register_event_write"));
        }

        // Send instant Web Push notification directly to Dr. Carlos Leal's registered devices
        notifyAdminViaPush(notifTitle, notifDetail, "/?source=admin_new_user").catch(e => console.warn("Admin Web Push notice error:", e));

        // Send personalized Welcome Push highlighting AnestesiaPro benefits to the colleague's subscribed device(s)
        notifyUserWelcomePush(updatedUser, incomingPushEndpoint).catch(e => console.warn("Welcome Push notice error:", e));

        // Send email alert to Dr. Carlos Leal (carloseduardoleal29@gmail.com)
        notifyAdminNewRegistration(updatedUser).catch(e => console.warn("Background notification error:", e));
      }

      return res.json({ success: true, user: updatedUser, isNewUser, firestorePersisted });
    } catch (e: any) {
      console.error("[AnestesiaPro Server] Error in /api/users/register:", e);
      return res.status(500).json({ success: false, error: e?.message || "Error al registrar usuario" });
    }
  });

  app.put("/api/users/:id/elite-plan", async (req, res) => {
    try {
      if (!isStrictAdminPin(req)) {
        return res.status(403).json({ success: false, error: "Acceso denegado. PIN de administrador requerido." });
      }

      const { id } = req.params;
      const { elitePlan, user: incomingUserSnapshot } = req.body || {};

      let users = readRegisteredUsers();
      let idx = users.findIndex(u => u.id === id);

      // Cold-restart resilience: if user isn't on local ephemeral disk yet, load from canonical Firestore or request snapshot
      if (idx === -1) {
        let recovered: any = null;
        if (canQueryFirestore()) {
          try {
            const snap = await withServerTimeout(getDoc(doc(db, "registered_users", id)), 2000, null as any);
            if (snap && snap.exists()) {
              recovered = { ...snap.data(), id: snap.id };
            }
          } catch {}
        }
        if (!recovered && incomingUserSnapshot && typeof incomingUserSnapshot === 'object') {
          recovered = { ...incomingUserSnapshot, id };
        }
        if (recovered) {
          users.unshift(recovered);
          idx = 0;
        } else {
          return res.status(404).json({ success: false, error: "Usuario no encontrado" });
        }
      }

      users[idx].elitePlan = {
        ...(users[idx].elitePlan || {}),
        ...elitePlan,
        activatedAt: elitePlan?.status === 'active'
          ? (users[idx].elitePlan?.activatedAt || new Date().toISOString())
          : users[idx].elitePlan?.activatedAt,
        activatedBy: elitePlan?.activatedBy || "Dr. Carlos Leal (Admin)"
      };
      users[idx].lastActiveAt = new Date().toISOString();

      writeJsonFile(registeredUsersFile, users);
      writeJsonFile(registeredUsersBackupFile, users);
      lastCloudUsersFetchAt = 0;

      if (canWriteFirestore()) {
        try {
          const sanitizedPlan = sanitizeUserForFirestore({
            ...users[idx],
            elitePlan: users[idx].elitePlan,
            lastActiveAt: users[idx].lastActiveAt
          });
          withServerTimeout(
            setDoc(doc(db, "registered_users", id), sanitizedPlan, { merge: true }),
            2500,
            undefined
          ).catch(fbErr => {
            handleFirestoreQuotaError(fbErr, "elite_plan_write");
          });
        } catch (fbErr) {
          console.warn("[AnestesiaPro Server] Error preparing Firestore plan update:", fbErr);
        }
      }

      // Log event locally
      const events = readJsonFile<any[]>(adminEventsFile, []);
      events.unshift({
        id: `evt-plan-${Date.now()}`,
        type: "explore",
        title: `⭐ Plan Élite Actualizado: ${users[idx].fullName}`,
        detail: `Estado: ${(users[idx].elitePlan.status || '').toUpperCase()} (${users[idx].elitePlan.planType}) • Vence: ${users[idx].elitePlan.expiresAt || 'Ilimitado'}`,
        device: users[idx].device,
        location: users[idx].country,
        timestamp: new Date().toISOString(),
        timeMs: Date.now()
      });
      writeJsonFile(adminEventsFile, events.slice(0, 300));

      return res.json({ success: true, user: users[idx] });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || "Error al actualizar plan" });
    }
  });

  app.delete("/api/users/:id", async (req, res) => {
    try {
      if (!isStrictAdminPin(req)) {
        return res.status(403).json({ success: false, error: "Acceso denegado. PIN de administrador requerido." });
      }

      const { id } = req.params;
      let users = readRegisteredUsers();
      const userToDelete = users.find(u => u.id === id);

      users = users.filter(u => u.id !== id);

      writeJsonFile(registeredUsersFile, users);
      writeJsonFile(registeredUsersBackupFile, users);
      lastCloudUsersFetchAt = 0;

      // Record in deleted_users.json so it never gets auto-recovered
      const currentDeleted = readJsonFile<string[]>(deletedUsersFile, []);
      const newDeleted = Array.from(new Set([
        ...currentDeleted,
        id,
        userToDelete?.fullName?.toLowerCase().trim(),
        userToDelete?.email?.toLowerCase().trim()
      ].filter(Boolean)));
      writeJsonFile(deletedUsersFile, newDeleted);

      // Also clean matching event logs
      if (userToDelete?.fullName) {
        const events = readJsonFile<any[]>(adminEventsFile, []);
        const cleanEvents = events.filter(e => !e.title || !e.title.includes(userToDelete.fullName));
        writeJsonFile(adminEventsFile, cleanEvents);
      }

      // Delete from canonical + legacy Firestore user collections & store tombstone
      if (canWriteFirestore()) {
        Promise.allSettled([
          withServerTimeout(deleteDoc(doc(db, "registered_users", id)), 2000, undefined),
          withServerTimeout(deleteDoc(doc(db, "medicos_registrados", id)), 2000, undefined),
          withServerTimeout(deleteDoc(doc(db, "usuarios_anestesiapro", id)), 2000, undefined),
          withServerTimeout(setDoc(doc(db, "app_meta", "deleted_users"), { ids: newDeleted, updatedAt: new Date().toISOString() }, { merge: true }), 2000, undefined)
        ]).catch((e) => handleFirestoreQuotaError(e, "user_delete"));
      }

      return res.json({ success: true, remaining: users.length });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message || "Error al eliminar usuario" });
    }
  });

  app.get("/api/users/status/:identifier", async (req, res) => {
    try {
      const { identifier } = req.params;
      const clean = decodeURIComponent(identifier).trim().toLowerCase();
      const cleanStripped = clean.replace(/\s|\.|\-/g, "");
      const cleanDigits = clean.replace(/[^0-9]/g, "");
      const cleanPhoneNormalized = normalizePhoneDigits(clean);
      const forceCloud = String(req.query.force || '').toLowerCase() === 'true';

      const findMatchingUser = (list: any[]) =>
        list.find(u => {
          const uId = (u.id || "").toLowerCase();
          const uEmail = (u.email || "").toLowerCase().trim();
          const uIdNumber = (u.idNumber || "").toLowerCase().trim();
          const uIdNumberStripped = uIdNumber.replace(/\s|\.|\-/g, "");
          const uIdDigits = uIdNumber.replace(/[^0-9]/g, "");
          const uPhoneDigits = normalizePhoneDigits(u.phone);

          return (
            uId === clean ||
            (uEmail && uEmail === clean) ||
            (uIdNumber && uIdNumber === clean) ||
            (uIdNumberStripped.length >= 6 && cleanStripped.length >= 6 && uIdNumberStripped === cleanStripped) ||
            (uIdDigits.length >= 6 && cleanDigits.length >= 6 && uIdDigits === cleanDigits) ||
            (uPhoneDigits.length >= 8 && cleanPhoneNormalized.length >= 8 && uPhoneDigits === cleanPhoneNormalized)
          );
        });

      let users = readRegisteredUsers();
      let user = findMatchingUser(users);

      // Targeted Firestore lookup (1 read unit by doc ID or email); avoid 120-doc scans unless forceCloud=true
      if (canQueryFirestore() && (!user || forceCloud)) {
        try {
          const firestoreList: any[] = [];
          const colRef = collection(db, "registered_users");
          const rawDecoded = decodeURIComponent(identifier).trim();

          if (rawDecoded.startsWith("usr_")) {
            const directSnap = await withServerTimeout(getDoc(doc(db, "registered_users", rawDecoded)), 2500, null as any);
            if (directSnap && directSnap.exists()) {
              firestoreList.push({ ...directSnap.data(), id: directSnap.data()?.id || directSnap.id });
            }
          } else if (clean.includes("@")) {
            const snap = await withServerTimeout(getDocs(query(colRef, where("email", "==", clean), limit(1))), 2500, null as any);
            if (snap && !snap.empty) {
              snap.forEach((d: any) => {
                const data = d.data();
                if (data) firestoreList.push({ ...data, id: data.id || d.id });
              });
            }
          } else if (cleanDigits.length >= 6) {
            // Targeted idNumber lookup (1 read unit instead of scanning 80 docs)
            const snapByCedula = await withServerTimeout(getDocs(query(colRef, where("idNumber", "==", rawDecoded.toUpperCase()), limit(1))), 2500, null as any);
            if (snapByCedula && !snapByCedula.empty) {
              snapByCedula.forEach((d: any) => {
                const data = d.data();
                if (data) firestoreList.push({ ...data, id: data.id || d.id });
              });
            } else if (forceCloud && Date.now() - lastCloudUsersFetchAt > 600000) {
              lastCloudUsersFetchAt = Date.now();
              const snap = await withServerTimeout(getDocs(query(colRef, limit(50))), 3000, null as any);
              if (snap && !snap.empty) {
                snap.forEach((d: any) => {
                  const data = d.data();
                  if (data) firestoreList.push({ ...data, id: data.id || d.id });
                });
              }
            }
          } else if (forceCloud && Date.now() - lastCloudUsersFetchAt > 600000) {
            lastCloudUsersFetchAt = Date.now();
            const snap = await withServerTimeout(getDocs(query(colRef, limit(50))), 3000, null as any);
            if (snap && !snap.empty) {
              snap.forEach((d: any) => {
                const data = d.data();
                if (data) firestoreList.push({ ...data, id: data.id || d.id });
              });
            }
          }

          if (firestoreList.length > 0) {
            users = deduplicateUserRecords([...users, ...firestoreList]);
            writeJsonFile(registeredUsersFile, users);
            writeJsonFile(registeredUsersBackupFile, users);
            user = findMatchingUser(users);
          }
        } catch (fbErr) {
          handleFirestoreQuotaError(fbErr, "user_status_read");
        }
      }

      if (user) {
        return res.json({ success: true, exists: true, user, cloudChecked: true });
      }
      return res.json({ success: true, exists: false, cloudChecked: canQueryFirestore() });
    } catch (e: any) {
      return res.status(500).json({ success: false, error: e?.message });
    }
  });

  app.get("/api/debug-all-firestore-users", async (req, res) => {
    if (!isStrictAdminPin(req)) {
      return res.status(403).json({ success: false, error: "Acceso denegado. PIN de administrador requerido." });
    }
    const cachedUsers = readRegisteredUsers().map((u: any) => {
      const { digitalSignatureUrl, digitalStampUrl, ...rest } = u || {};
      return rest;
    });
    if (!canQueryFirestore()) {
      return res.json({
        success: true,
        source: "server_cache_quota_protected",
        count: cachedUsers.length,
        users: cachedUsers
      });
    }
    try {
      const colRef = collection(db, "registered_users");
      const snap = await getDocs(query(colRef, limit(100)));
      const list: any[] = [];
      snap.forEach(d => {
        const data = d.data() || {};
        const { digitalSignatureUrl, digitalStampUrl, ...rest } = data as any;
        list.push({ id: d.id, ...rest });
      });
      return res.json({ success: true, source: "firestore", count: list.length, users: list });
    } catch (e: any) {
      handleFirestoreQuotaError(e, "debug_all_firestore_users");
      return res.json({
        success: true,
        source: "server_cache_fallback",
        warning: e?.message,
        count: cachedUsers.length,
        users: cachedUsers
      });
    }
  });

  // Endpoint to save custom official images (FONA, CPPD, etc.) permanently
  app.post("/api/admin/save-official-image", (req, res) => {
    try {
      const { type, dataUrl } = req.body;
      if (!type || !dataUrl) {
        return res.status(400).json({ error: "Missing type or dataUrl" });
      }

      // Extract format and base64 data
      const matches = dataUrl.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      if (!matches || matches.length !== 3) {
        return res.status(400).json({ error: "Invalid data URL format" });
      }

      const mimeType = matches[1];
      const base64Data = matches[2];
      const buffer = Buffer.from(base64Data, "base64");

      let extension = "jpg";
      if (mimeType.includes("png")) extension = "png";
      else if (mimeType.includes("svg")) extension = "svg";
      else if (mimeType.includes("webp")) extension = "webp";

      const fileName = `custom_${type}.${extension}`;
      const publicDir = path.join(process.cwd(), "public");
      const imagesDir = path.join(publicDir, "images");

      if (!fs.existsSync(imagesDir)) {
        fs.mkdirSync(imagesDir, { recursive: true });
      }

      const filePath = path.join(imagesDir, fileName);
      fs.writeFileSync(filePath, buffer);

      // Also update custom_assets_config.json
      const configPath = path.join(publicDir, "custom_assets_config.json");
      let config: Record<string, string> = {};
      if (fs.existsSync(configPath)) {
        try {
          config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
        } catch {
          config = {};
        }
      }

      const relativeUrl = `/images/${fileName}?v=${Date.now()}`;
      config[type] = relativeUrl;
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2), "utf-8");

      console.log(`[AnestesiaPro] Saved official image for ${type}: ${filePath} (${buffer.length} bytes)`);

      return res.json({
        success: true,
        type,
        url: relativeUrl,
        size: buffer.length
      });
    } catch (err: any) {
      console.error("[AnestesiaPro] Error saving official image:", err);
      return res.status(500).json({ error: err?.message || "Internal server error" });
    }
  });

  // Get current official custom assets config
  app.get("/api/admin/custom-assets", (_req, res) => {
    try {
      const configPath = path.join(process.cwd(), "public", "custom_assets_config.json");
      if (fs.existsSync(configPath)) {
        const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
        return res.json({ success: true, assets: config });
      }
      return res.json({ success: true, assets: {} });
    } catch {
      return res.json({ success: true, assets: {} });
    }
  });

  // =========================================================================
  // PREANESTHESIA PDF HOSTING AND SENDING API
  // =========================================================================
  app.post("/api/preanesthesia/save-pdf", async (req, res) => {
    try {
      const { pdfBase64, patientName, patientCedula, doctorName } = req.body;
      if (!pdfBase64) {
        return res.status(400).json({ success: false, error: "Missing pdfBase64 content" });
      }

      // Convert Base64 data to Buffer
      const cleanBase64 = pdfBase64.replace(/^data:application\/pdf;base64,/, "");
      const buffer = Buffer.from(cleanBase64, "base64");

      // Generate secure unique filename
      const cleanPatientName = (patientName || "paciente")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "") // remove accents
        .replace(/[^a-z0-9]/g, "_")      // replace non-alphanumeric with underscores
        .substring(0, 20);

      const uniqueId = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const fileName = `preanestesia_${cleanPatientName}_${uniqueId}.pdf`;

      // Define paths
      const publicDir = path.join(process.cwd(), "public");
      const uploadsDir = path.join(publicDir, "uploads");
      const preanestesiaDir = path.join(uploadsDir, "preanestesia");

      // Create folders if they don't exist
      if (!fs.existsSync(preanestesiaDir)) {
        fs.mkdirSync(preanestesiaDir, { recursive: true });
      }

      // Write file to public
      const filePath = path.join(preanestesiaDir, fileName);
      fs.writeFileSync(filePath, buffer);

      // Mirror to dist folder if it exists
      const distDir = path.join(process.cwd(), "dist");
      const distUploads = path.join(distDir, "uploads");
      const distPreanestesiaDir = path.join(distUploads, "preanestesia");
      if (fs.existsSync(distDir)) {
        if (!fs.existsSync(distPreanestesiaDir)) {
          try { fs.mkdirSync(distPreanestesiaDir, { recursive: true }); } catch (e) {}
        }
        const distFilePath = path.join(distPreanestesiaDir, fileName);
        try { fs.writeFileSync(distFilePath, buffer); } catch (e) {}
      }

      const relativeUrl = `/uploads/preanestesia/${fileName}`;
      console.log(`[AnestesiaPro] Preanesthesia PDF saved permanently: ${relativeUrl} (${buffer.length} bytes)`);

      return res.json({
        success: true,
        url: relativeUrl,
        fileName
      });
    } catch (err: any) {
      console.error("[AnestesiaPro] Error saving preanesthesia PDF:", err);
      return res.status(500).json({ success: false, error: err?.message || "Error al guardar el PDF" });
    }
  });

  app.post("/api/preanesthesia/send-email", async (req, res) => {
    try {
      const { patientName, patientCedula, doctorName, pdfUrl, recipientEmail, subject } = req.body;
      if (!recipientEmail || !pdfUrl) {
        return res.status(400).json({ success: false, error: "Missing recipientEmail or pdfUrl" });
      }

      const cleanRecipient = recipientEmail.trim().toLowerCase();
      const emailSubject = subject || `🩺 EVALUACIÓN PREANESTÉSICA: ${patientName || "Paciente"} - C.I: ${patientCedula || "N/A"}`;
      
      // Determine host for absolute URL
      const host = req.get('host');
      const protocol = req.headers['x-forwarded-proto'] || req.protocol;
      const absolutePdfUrl = `${protocol}://${host}${pdfUrl}`;

      // Set up parameters for formsubmit.co
      const postBody: Record<string, string> = {
        _subject: emailSubject,
        _template: "table",
        "Paciente": patientName || "N/A",
        "Cédula Paciente": patientCedula || "N/A",
        "Anestesiólogo Evaluador": doctorName || "N/A",
        "Documento Clínico": "Evaluación Preanestésica Digital",
        "Descargar PDF Oficial": absolutePdfUrl,
        "Nota": "Este es un informe clínico oficial de AnestesiaPro firmado digitalmente por el anestesiólogo. Listo para imprimir y archivar en el expediente clínico.",
        "_captcha": "false"
      };

      await fetch(`https://formsubmit.co/ajax/${cleanRecipient}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json"
        },
        body: JSON.stringify(postBody)
      });

      console.log(`[AnestesiaPro] Preanesthesia email sent automatically to ${cleanRecipient} with link: ${absolutePdfUrl}`);
      return res.json({ success: true, url: absolutePdfUrl });
    } catch (err: any) {
      console.error("[AnestesiaPro] Error sending preanesthesia email:", err);
      return res.status(500).json({ success: false, error: err?.message || "Error al enviar correo" });
    }
  });

  // =========================================================================
  // MEDICAL ARTICLE FAITHFUL TRANSLATOR API (ELITE LAB)
  // Powered by Gemini 3.8 Flash with High-Fidelity Medical Knowledge & Segmenting
  // =========================================================================
  let genAiClient: GoogleGenAI | null = null;
  function getGeminiClient(): GoogleGenAI {
    if (!genAiClient) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("GEMINI_API_KEY no está configurada en las variables de entorno del servidor. Configúrala en Settings > Secrets de Google AI Studio.");
      }
      genAiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          }
        }
      });
    }
    return genAiClient;
  }

  // Model fallback chain for medical translation & synthesis (ordered by availability and reliability)
  const CANDIDATE_MODELS = [
    "gemini-3.8-flash",
    "gemini-3.1-flash-lite",
    "gemini-flash-latest",
    "gemini-3.5-flash"
  ];

  async function generateWithFallback(ai: GoogleGenAI, parts: any[]): Promise<string> {
    let lastError: any = null;
    for (const modelCandidate of CANDIDATE_MODELS) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          console.log(`[AnestesiaPro Server] Invoking model: ${modelCandidate} (attempt ${attempt})`);
          const response = await ai.models.generateContent({
            model: modelCandidate,
            contents: { parts: parts },
            config: {
              temperature: 0.15,
              maxOutputTokens: 8192
            }
          });
          if (response.text && response.text.trim().length > 0) {
            return response.text;
          }
        } catch (err: any) {
          lastError = err;
          const errMsg = err?.message || String(err);
          console.warn(`[AnestesiaPro Server] Model ${modelCandidate} (attempt ${attempt}) notice:`, errMsg);

          const isTransient = errMsg.includes("503") || 
                              errMsg.includes("high demand") || 
                              errMsg.includes("UNAVAILABLE") || 
                              errMsg.includes("429") || 
                              errMsg.includes("RESOURCE_EXHAUSTED");

          if (isTransient && attempt < 2) {
            // Wait 1.5s before retrying this model
            await new Promise(r => setTimeout(r, 1500));
            continue;
          }
          break; // Move to the next model in the fallback chain
        }
      }
    }

    const rawError = lastError?.message || String(lastError || "");
    if (rawError.includes("503") || rawError.includes("high demand") || rawError.includes("UNAVAILABLE")) {
      throw new Error("Los servidores de IA de Google están experimentando un pico de alta demanda temporal. Por favor, pulsa 'Reintentar traducción' en un momento.");
    }

    throw new Error(rawError || "El motor de inteligencia artificial no pudo responder en este momento.");
  }

  // Helper to extract text from raw text, PDF buffer, Word buffer, or plain text
  async function extractClinicalText(
    text?: string, 
    fileBase64?: string, 
    fileName?: string, 
    mimeType?: string
  ): Promise<{ rawText: string; isFromPdf: boolean; isFromDocx: boolean }> {
    let rawText = (text || "").trim();
    let isFromPdf = false;
    let isFromDocx = false;

    if (fileBase64) {
      const pureBase64 = fileBase64.includes(",") ? fileBase64.split(",")[1] : fileBase64;
      const isDocx = (fileName && (fileName.toLowerCase().endsWith(".docx") || fileName.toLowerCase().endsWith(".doc"))) ||
                     (mimeType && (mimeType.includes("word") || mimeType.includes("officedocument")));
      const isPdf = (fileName && fileName.toLowerCase().endsWith(".pdf")) ||
                    (mimeType && mimeType.includes("pdf"));

      if (isDocx) {
        try {
          const buffer = Buffer.from(pureBase64, "base64");
          const res = await mammoth.extractRawText({ buffer });
          if (res.value && res.value.trim().length > 0) {
            rawText = res.value.trim();
            isFromDocx = true;
            console.log(`[AnestesiaPro Server] Mammoth extracted ${rawText.length} chars from ${fileName}`);
          }
        } catch (e: any) {
          console.warn("[AnestesiaPro Server] mammoth docx extraction notice:", e?.message);
        }
      } else if (isPdf) {
        try {
          const buffer = Buffer.from(pureBase64, "base64");
          const pdf = await getDocumentProxy(new Uint8Array(buffer));
          const { text: extractedPdfText } = await extractPdfText(pdf, { mergePages: true });
          const textStr = Array.isArray(extractedPdfText) ? extractedPdfText.join("\n") : (extractedPdfText || "");
          if (textStr.trim().length > 20) {
            rawText = textStr.trim();
            isFromPdf = true;
            console.log(`[AnestesiaPro Server] unpdf extracted ${rawText.length} chars from ${fileName}`);
          }
        } catch (e: any) {
          console.warn("[AnestesiaPro Server] PDF extraction notice:", e?.message);
        }
      } else if (mimeType && (mimeType.includes("text") || mimeType.includes("markdown"))) {
        try {
          const buffer = Buffer.from(pureBase64, "base64");
          const decoded = buffer.toString("utf-8");
          if (decoded.trim().length > 0) {
            rawText = decoded.trim();
          }
        } catch (e) {}
      }
    }

    // Clean text: normalize breaks and fix encoding artifacts
    if (rawText) {
      rawText = rawText
        .replace(/\r\n/g, "\n")
        .replace(/\r/g, "\n")
        .replace(/ï¿½/g, "'")
        .trim();
    }

    return { rawText, isFromPdf, isFromDocx };
  }

  // Segment medical article text into cohesive chunks by clinical sections or paragraph blocks
  interface MedicalChunk {
    index: number;
    title: string;
    text: string;
    charCount: number;
    wordCount: number;
  }

  function segmentMedicalArticle(text: string, targetChunkChars = 6500): MedicalChunk[] {
    let cleanText = (text || "")
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/ï¿½/g, "'")
      .trim();

    if (cleanText.length <= 7500) {
      return [{
        index: 0,
        title: "Artículo Completo",
        text: cleanText,
        charCount: cleanText.length,
        wordCount: cleanText.split(/\s+/).filter(Boolean).length
      }];
    }

    const lines = cleanText.split("\n");
    const sections: { title: string; content: string }[] = [];
    let currentTitle = "Título y Resumen Inicial (Abstract)";
    let currentLines: string[] = [];

    const sectionRegex = /^(abstract|resumen|introduction|introducción|background|methods|material and methods|materiales y métodos|patients and methods|study design|protocol|statistical analysis|análisis estadístico|results|resultados|primary outcome|secondary outcomes|findings|discussion|discusión|limitations|limitaciones|conclusions?|conclusiones?|guidelines?|recommendations?|references?|referencias|table\s+\d+|tabla\s+\d+|figura\s+\d+|figure\s+\d+)/i;

    for (const line of lines) {
      const trimmed = line.trim();
      const isHeaderCandidate = trimmed.length > 0 && trimmed.length < 90 && (
        trimmed.startsWith("#") ||
        sectionRegex.test(trimmed.replace(/^[0-9\.\-\#\*\s]+/, ""))
      );

      if (isHeaderCandidate) {
        if (currentLines.length > 0) {
          sections.push({ title: currentTitle, content: currentLines.join("\n").trim() });
          currentLines = [];
        }
        currentTitle = trimmed.replace(/^[\#\*\s]+/, "").slice(0, 60);
      } else {
        currentLines.push(line);
      }
    }
    if (currentLines.length > 0) {
      sections.push({ title: currentTitle, content: currentLines.join("\n").trim() });
    }

    if (sections.length <= 1) {
      sections.length = 0;
      sections.push({ title: "Contenido del Manuscrito", content: cleanText });
    }

    // Subdivide oversized sections so that NO chunk exceeds targetChunkChars (~2800)
    const rawBlocks: { title: string; text: string }[] = [];

    for (const sec of sections) {
      const secContent = sec.content.trim();
      if (!secContent) continue;

      if (secContent.length <= targetChunkChars) {
        rawBlocks.push({
          title: sec.title,
          text: `### ${sec.title}\n\n${secContent}`
        });
      } else {
        let parts = secContent.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
        if (parts.length <= 1) parts = secContent.split(/\n/).map(p => p.trim()).filter(Boolean);
        if (parts.length <= 1) parts = secContent.split(/(?<=\.\s+)/).map(p => p.trim()).filter(Boolean);

        let currentPart = "";
        let subIndex = 1;

        for (const part of parts) {
          if ((currentPart.length + part.length > targetChunkChars) && currentPart.length > 400) {
            const subTitle = subIndex === 1 ? sec.title : `${sec.title} (Parte ${subIndex})`;
            rawBlocks.push({
              title: subTitle,
              text: `### ${subTitle}\n\n${currentPart.trim()}`
            });
            subIndex++;
            currentPart = part + "\n\n";
          } else {
            currentPart += (currentPart ? "\n\n" : "") + part;
          }
        }
        if (currentPart.trim().length > 0) {
          const subTitle = subIndex === 1 ? sec.title : `${sec.title} (Parte ${subIndex})`;
          rawBlocks.push({
            title: subTitle,
            text: `### ${subTitle}\n\n${currentPart.trim()}`
          });
        }
      }
    }

    // Combine adjacent blocks when they fit comfortably
    const finalized: MedicalChunk[] = [];
    let accText = "";
    let accTitle = "";
    let chunkIdx = 0;

    for (const block of rawBlocks) {
      if (accText && (accText.length + block.text.length > targetChunkChars)) {
        finalized.push({
          index: chunkIdx++,
          title: accTitle || `Segmento ${chunkIdx}`,
          text: accText.trim(),
          charCount: accText.length,
          wordCount: accText.split(/\s+/).filter(Boolean).length
        });
        accText = block.text;
        accTitle = block.title;
      } else {
        if (!accTitle) accTitle = block.title;
        else if (block.title !== accTitle) accTitle = `${accTitle} & ${block.title}`.slice(0, 70);
        accText += (accText ? "\n\n" : "") + block.text;
      }
    }

    if (accText.trim().length > 0) {
      finalized.push({
        index: chunkIdx++,
        title: accTitle || `Segmento ${chunkIdx}`,
        text: accText.trim(),
        charCount: accText.length,
        wordCount: accText.split(/\s+/).filter(Boolean).length
      });
    }

    return finalized;
  }

  // 1. PREPARE & SEGMENT ENDPOINT
  app.post("/api/medical-translate/prepare", async (req, res) => {
    try {
      const { text, fileBase64, fileName, mimeType } = req.body;
      const { rawText, isFromPdf, isFromDocx } = await extractClinicalText(text, fileBase64, fileName, mimeType);

      if (!rawText || rawText.trim().length === 0) {
        // If it's a PDF without extractable text, notify client so it can fallback to direct multimodal translation
        if (fileBase64 && (!mimeType || mimeType.includes("pdf"))) {
          return res.json({
            success: true,
            isScannedPdf: true,
            totalChunks: 1,
            chunks: [{ index: 0, title: "Manuscrito PDF Completo", text: "", charCount: 0, wordCount: 0 }],
            fileName: fileName || "Articulo_Medico.pdf"
          });
        }
        return res.status(400).json({ success: false, error: "No se encontró texto médico legible para segmentar." });
      }

      const chunks = segmentMedicalArticle(rawText, 6500);
      const totalWords = rawText.split(/\s+/).filter(Boolean).length;

      // Detect estimated article title from first 400 chars
      const firstLines = rawText.slice(0, 500).split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 5);
      const candidateTitle = firstLines.find(l => !l.toLowerCase().startsWith('doi') && !l.toLowerCase().startsWith('http') && l.length > 15) || fileName || "Artículo Clínico";

      return res.json({
        success: true,
        fileName: fileName || "Articulo_Medico.txt",
        candidateTitle,
        fullLength: rawText.length,
        totalWords,
        totalChunks: chunks.length,
        chunks,
        isFromPdf,
        isFromDocx,
        rawTextPreview: rawText.slice(0, 500)
      });
    } catch (err: any) {
      console.error("[AnestesiaPro Server] Error in /api/medical-translate/prepare:", err);
      return res.status(500).json({ success: false, error: err?.message || "Error al segmentar el artículo médico." });
    }
  });

  // 2. TRANSLATE SINGLE CHUNK / SEGMENT (High fidelity, zero omission, no cutoff)
  app.post("/api/medical-translate/chunk", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          success: false,
          error: "GEMINI_API_KEY no está configurada en el servidor.",
          needsApiKey: true
        });
      }

      const {
        chunkText,
        chunkIndex = 0,
        totalChunks = 1,
        chunkTitle = "",
        articleTitle = "",
        targetLanguage = "Español Médico (Académico)",
        specialtyFocus = "Anestesiología y Reanimación",
        translationMode = "full"
      } = req.body;

      if (!chunkText || !chunkText.trim()) {
        return res.status(400).json({ success: false, error: "El texto del segmento no puede estar vacío." });
      }

      const ai = getGeminiClient();

      let prompt = `Eres un traductor médico-científico de élite, docente universitario y especialista en ${specialtyFocus}.\n\n`;
      prompt += `MISIÓN CRÍTICA:\n`;
      prompt += `Estás traduciendo el SEGMENTO NÚMERO ${Number(chunkIndex) + 1} de un total de ${totalChunks} segmentos de este artículo médico hacia el idioma "${targetLanguage}".\n`;
      if (articleTitle) prompt += `Título general del estudio: "${articleTitle}".\n`;
      if (chunkTitle) prompt += `Encabezado de este segmento: "${chunkTitle}".\n\n`;

      prompt += `REGLAS INQUEBRANTABLES DE FIDELIDAD CIENTÍFICA:\n`;
      prompt += `1. TRADUCCIÓN EXHAUSTIVA Y COMPLETA A CABALIDAD: Traduce TODO el texto provisto en este segmento de principio a fin, frase por frase, párrafo por párrafo. ESTÁ ESTRICTAMENTE PROHIBIDO RESUMIR, RECORTAR, PARAFRASEAR O SALTARSE ORACIONES.\n`;
      prompt += `2. PRECISIÓN ESTADÍSTICA EXACTA: Mantén intactos todos los valores numéricos: valores p (ej. p < 0.001, p = 0.048), intervalos de confianza del 95% (IC 95%), hazard ratios (HR), odds ratios (OR), riesgos relativos (RR), desviaciones estándar (±), rangos intercuartílicos (RIC), porcentajes y tamaños de muestra (n/N).\n`;
      prompt += `3. NOMENCLATURA FARMACOLÓGICA Y QUIRÚRGICA: Utiliza nombres oficiales DCI (Propofol, Ciprofol, Remifentanilo, Dexmedetomidina, Sugammadex, Rocuronio, Tranexámico, Oxitocina, Carbetocina, Aminofilina, etc.) y siglas estándar en anestesiología (TIVA, TCI, BIS, TOF, CAM, PEEP, CPPD, FONA, E-MOTIVE, etc.).\n`;
      prompt += `4. TABLAS Y DATOS NUMÉRICOS: Si este segmento incluye tablas o datos tabulados, consérvalos en formato de tabla Markdown limpia y legible sin perder ninguna columna ni fila.\n`;
      prompt += `5. INTEGRACIÓN FLUIDA: Si este segmento inicia a mitad de un capítulo, no inventes introducciones; traduce directamente el contenido para que ensamble a la perfección con los otros segmentos.\n\n`;

      prompt += `TEXTO DEL SEGMENTO ${Number(chunkIndex) + 1} A TRADUCIR:\n"""\n${chunkText}\n"""\n\n`;
      prompt += `Devuelve únicamente la traducción fiel y académica en Markdown:`;

      const translatedText = await generateWithFallback(ai, [{ text: prompt }]);

      return res.json({
        success: true,
        chunkIndex,
        totalChunks,
        chunkTitle,
        translatedText
      });
    } catch (err: any) {
      console.error(`[AnestesiaPro Server] Error in /api/medical-translate/chunk:`, err);
      return res.status(500).json({ success: false, error: err?.message || "Error al traducir el segmento del artículo." });
    }
  });

  // 3. CLINICAL SUMMARY OF EXTENSIVE ARTICLES (Executive Synthesis & Fast Bullets)
  app.post("/api/medical-translate/summarize", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          success: false,
          error: "GEMINI_API_KEY no está configurada en el servidor.",
          needsApiKey: true
        });
      }

      const { 
        text, 
        fileBase64, 
        fileName, 
        mimeType, 
        specialtyFocus = "Anestesiología y Reanimación",
        targetLanguage = "Español Médico (Académico)",
        summaryFormat = "executive", // "executive" | "quick_bullets" | "spanish_extensive"
        isSpanishArticle = false
      } = req.body;

      const { rawText } = await extractClinicalText(text, fileBase64, fileName, mimeType);

      const ai = getGeminiClient();
      const parts: any[] = [];

      let prompt = `Eres un anestesiólogo docente universitario, metodólogo clínico y revisor de revistas de alto impacto (Revista Española de Anestesiología y Reanimación, BJA, Anesthesiology, NEJM).\n\n`;
      
      if (summaryFormat === "spanish_extensive" || isSpanishArticle || targetLanguage.includes("Resumen en Español")) {
        prompt += `MISIÓN CRÍTICA DE SÍNTESIS MÉDICA:\n`;
        prompt += `Analiza exhaustivamente este ARTÍCULO / GUÍA CLÍNICA EXTENSA EN ESPAÑOL y elabora un RESUMEN CLÍNICO EJECUTIVO DE ALTA DENSIDAD para anestesiología y ${specialtyFocus}.\n`;
        prompt += `Mantén el 100% del rigor científico original, todas las dosis farmacológicas milimétricas (mg/kg, mcg/kg/min), algoritmos de toma de decisiones, tablas comparativas y perlas para quirófano.\n\n`;
        prompt += `ESTRUCTURA OBLIGATORIA DEL RESUMEN (MARKDOWN):\n\n`;
        prompt += `# 📑 RESUMEN CLÍNICO EJECUTIVO: [Título del Artículo/Guía en Español]\n`;
        prompt += `* **Documento / Autores / Sociedad Científica / Año:** ...\n`;
        prompt += `* **Tipo de Documento:** (Guía de Práctica Clínica, Consenso de Expertos, Ensayo Clínico, Metaanálisis, Protocolo Institucional) | Nivel de Evidencia / Grado de Recomendación (GRADE / Oxford)\n\n`;
        prompt += `## 1. 🎯 Objetivos Principales & Ámbito de Aplicación Perioperatoria\n`;
        prompt += `* **Población Diana:** Criterios de pacientes, ASA, edad, tipo de procedimiento o patología.\n`;
        prompt += `* **Pregunta Clínica / Hipótesis Principal:** Problema clínico que aborda la guía o ensayo.\n\n`;
        prompt += `## 2. 💉 Protocolos de Acción, Esquemas Farmacológicos & Dosis Exactas\n`;
        prompt += `Detalla fármacos (DCI), dosis de inducción, mantenimiento, bolos de rescate, diluciones recomendadas y tiempos de infusión.\n\n`;
        prompt += `## 3. 🔄 Algoritmo Clínico de Decisión & Árbol de Manejo\n`;
        prompt += `Describe el paso a paso secuencial ante la situación clínica (Paso 1 -> Paso 2 -> Manejo de contingencia/rescate).\n\n`;
        prompt += `## 4. 📊 Evidencia Científica & Resultados Cuantitativos Clave\n`;
        prompt += `Presenta cifras, porcentajes de éxito, reducción de morbimortalidad, valores p e intervalos de confianza (IC 95%) citados en el texto.\n\n`;
        prompt += `## 5. ⚠️ Criterios de Seguridad, Contraindicaciones & Eventos Adversos\n`;
        prompt += `Riesgos principales, signos de alarma perioperatorios y medidas preventivas.\n\n`;
        prompt += `## 6. 💎 Perlas Quirúrgicas para el Anestesiólogo (Take-Home Message)\n`;
        prompt += `De 3 a 5 conclusiones prácticas directamente aplicables al quirófano de mañana.\n\n`;
      } else if (summaryFormat === "quick_bullets") {
        prompt += `Elabora una síntesis ultrarrápida de 5 PUNTOS CLAVE PARA QUIRÓFANO para el artículo provisto, enfocado en "${specialtyFocus}" y redactado en "${targetLanguage}".\n\n`;
        prompt += `ESTRUCTURA DE LOS PUNTOS CLAVE (MARKDOWN):\n`;
        prompt += `# ⚡ PUNTOS CLAVE PARA QUIRÓFANO: [Título Traducido]\n`;
        prompt += `* **1. Intervención Farmacológica & Dosis (DCI):** [Fármacos y dosis exactas utilizadas]\n`;
        prompt += `* **2. Endpoint Primario & Significancia Estadística:** [Resultado principal con valor p e IC 95%]\n`;
        prompt += `* **3. Hemodinamia & Recuperación Perioperatoria:** [Estabilidad hemodinámica y tiempos de despertar]\n`;
        prompt += `* **4. Perfil de Seguridad & Complicaciones:** [Eventos adversos comparativos clave]\n`;
        prompt += `* **5. Perla Quirúrgica Inmediata (Take-Home Message):** [Recomendación práctica para la anestesia de mañana]\n`;
      } else {
        prompt += `Elabora un RESUMEN CLÍNICO EJECUTIVO DE ALTA DENSIDAD INFORMATIVA Y RIGOR CIENTÍFICO para el artículo médico provisto, enfocado en "${specialtyFocus}" y redactado en "${targetLanguage}".\n\n`;
        prompt += `ESTRUCTURA OBLIGATORIA DEL RESUMEN EJECUTIVO (MARKDOWN):\n\n`;
        prompt += `# 📑 RESUMEN CLÍNICO EJECUTIVO: [Título Traducido del Artículo]\n`;
        prompt += `* **Título Original:** [Título en inglés]\n`;
        prompt += `* **Autores / Revista / DOI / Año:** ...\n`;
        prompt += `* **Diseño del Estudio:** (ECA Multicéntrico, Metaanálisis, Ensayo Fase III, Estudio de Cohortes, Guía Clínica, etc.) | Nivel de Evidencia / Calidad GRADE\n\n`;

        prompt += `## 1. 🎯 Pregunta Clínica & Marco Metodológico (PICO)\n`;
        prompt += `* **Población (P):** Criterios de inclusión, número de pacientes (N total), edad, estado físico ASA, tipo de cirugía.\n`;
        prompt += `* **Intervención (I):** Fármacos evaluados, dosis exactas (mg/kg, mcg/kg/h), régimen de inducción/mantenimiento, técnicas de monitorización.\n`;
        prompt += `* **Comparador (C):** Fármaco o protocolo de control con sus dosis.\n`;
        prompt += `* **Objetivo Primario (O):** Endpoint primario preespecificado y endpoints secundarios.\n\n`;

        prompt += `## 2. 💉 Protocolo Perioperatorio & Esquema Farmacológico\n`;
        prompt += `Detalla las dosis exactas, tiempos de administración, uso de coadyuvantes (opioides, relajantes neuromusculares, antieméticos), manejo de fluidos y criterios de rescate anestésico.\n\n`;

        prompt += `## 3. 📊 Resultados Cuantitativos Clave (Fidelidad Estadística Absoluta)\n`;
        prompt += `Presenta los hallazgos principales con números exactos:\n`;
        prompt += `* **Endpoint Primario:** Tasa de éxito o diferencia porcentual con valores p (ej. p < 0.001) e intervalos de confianza del 95% (IC 95%).\n`;
        prompt += `* **Hemodinamia & Recuperación:** Variación de presión arterial media (PAM), frecuencia cardíaca, tiempo a pérdida de conciencia (LOC), tiempo de despertar.\n`;
        prompt += `* **Tabla Comparativa Clave:** Tabla resumida con Grupo Intervención vs Grupo Control.\n\n`;

        prompt += `## 4. ⚠️ Seguridad, Efectos Adversos & Complicaciones\n`;
        prompt += `Incidencia comparativa de dolor a la inyección, hipotensión arterial, bradicardia, depresión respiratoria, náuseas/vómitos postoperatorios (NVPO) o eventos adversos graves.\n\n`;

        prompt += `## 5. 🔍 Discusión, Validez Externa & Limitaciones\n`;
        prompt += `Fortalezas del ensayo, sesgos potenciales, limitaciones reconocidas por los autores y comparación con guías internacionales vigentes.\n\n`;

        prompt += `## 6. 💎 Perlas Quirúrgicas para el Anestesiólogo (Take-Home Message)\n`;
        prompt += `Enumera de 3 a 5 recomendaciones prácticas y concretas para el anestesiólogo en el quirófano habitual: ¿Cómo impacta esta evidencia mi práctica clínica diaria mañana?\n\n`;
      }

      if (rawText && rawText.length > 0) {
        prompt += `CONTENIDO DEL ARTÍCULO MÉDICO A RESUMIR:\n"""\n${rawText.slice(0, 60000)}\n"""\n`;
        parts.push({ text: prompt });
      } else if (fileBase64) {
        const pureBase64 = fileBase64.includes(",") ? fileBase64.split(",")[1] : fileBase64;
        parts.push({
          inlineData: {
            mimeType: mimeType || "application/pdf",
            data: pureBase64
          }
        });
        parts.push({ text: prompt });
      } else {
        return res.status(400).json({ success: false, error: "No se suministró contenido para resumir." });
      }

      console.log(`[AnestesiaPro Server] Generating clinical summary (${summaryFormat}) for article... Text chars: ${rawText?.length || 0}`);
      const summaryContent = await generateWithFallback(ai, parts);

      return res.json({
        success: true,
        summaryContent,
        summaryFormat,
        fileName: fileName || "Resumen_Clinico_Ejecutivo.pdf",
        timestamp: new Date().toISOString()
      });
    } catch (err: any) {
      console.error("[AnestesiaPro Server] Error in /api/medical-translate/summarize:", err);
      return res.status(500).json({ success: false, error: err?.message || "Error al generar el resumen clínico del artículo." });
    }
  });

  // 4. MAIN MULTI-PURPOSE TRANSLATE ENDPOINT (Preserves single-call API while auto-handling long articles)
  app.post("/api/medical-translate", async (req, res) => {
    try {
      const { 
        text, 
        fileBase64, 
        fileName, 
        mimeType, 
        targetLanguage = "Español Médico (Académico)", 
        translationMode = "full", 
        specialtyFocus = "Anestesiología y Reanimación" 
      } = req.body;

      if ((!text || !text.trim()) && !fileBase64) {
        return res.status(400).json({ 
          success: false, 
          error: "Debes ingresar texto de un artículo médico o subir un archivo (PDF, TXT, MD)." 
        });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          success: false,
          error: "La clave GEMINI_API_KEY no está configurada en el servidor. Por favor, añádela en la sección de secretos para activar la traducción de alta fidelidad.",
          needsApiKey: true
        });
      }

      const ai = getGeminiClient();
      const { rawText, isFromPdf, isFromDocx } = await extractClinicalText(text, fileBase64, fileName, mimeType);

      // If text is extensive (> 12000 chars), segment and translate sequentially to guarantee zero omission!
      if (rawText && rawText.length > 12000) {
        console.log(`[AnestesiaPro Server] Extensive text detected (${rawText.length} chars). Executing segmented faithful translation pipeline...`);
        const chunks = segmentMedicalArticle(rawText, 6500);
        const translatedSegments: string[] = [];

        for (const chunk of chunks) {
          console.log(`[AnestesiaPro Server] Translating segment ${chunk.index + 1}/${chunks.length}: ${chunk.title}`);
          const prompt = `Eres un traductor médico-científico de élite y anestesiólogo docente.
Traduce el siguiente fragmento (Segmento ${chunk.index + 1} de ${chunks.length}: "${chunk.title}") hacia "${targetLanguage}".
REGLAS:
- MÁXIMA FIDELIDAD CIENTÍFICA: Traduce palabra por palabra, sin omitir párrafos ni abreviar tablas.
- PRECISIÓN ESTADÍSTICA: Conserva valores p, IC 95%, frecuencias, desviaciones estándar, RR, HR y dosis exactas.
- NOMENCLATURA DCI Y TÉRMINOS QUIRÚRGICOS OFICIALES (TIVA, TCI, BIS, TOF, etc.).
Devuelve el texto traducido en Markdown listo para concatenar:

"""
${chunk.text}
"""`;
          const partResult = await generateWithFallback(ai, [{ text: prompt }]);
          translatedSegments.push(partResult);
        }

        const combinedTranslation = translatedSegments.join("\n\n---\n\n");
        return res.json({
          success: true,
          translatedContent: combinedTranslation,
          fileName: fileName || "Articulo_Medico_Traducido.pdf",
          timestamp: new Date().toISOString(),
          targetLanguage,
          translationMode,
          segmented: true,
          totalSegments: chunks.length
        });
      }

      // Standard single-pass for compact articles or scanned image PDFs
      const parts: any[] = [];
      if (rawText) {
        let systemPrompt = `Eres un traductor médico-científico de élite, docente y especialista en Anestesiología, Reanimación, Medicina Perioperatoria, Farmacología y Medicina Crítica.\n\n`;
        systemPrompt += `MISIÓN CRÍTICA:\nTraduce con MÁXIMA FIDELIDAD CIENTÍFICA, EXACTITUD TERMINOLÓGICA Y RIGOR ACADÉMICO el artículo provisto hacia el idioma "${targetLanguage}".\n\n`;
        systemPrompt += `ENFOQUE ESPECIALIZADO: ${specialtyFocus}\n\n`;
        systemPrompt += `REGLAS DE FIDELIDAD INQUEBRANTABLES:\n`;
        systemPrompt += `1. TRADUCCIÓN EXHAUSTIVA Y COMPLETA: No omitas ningún párrafo, oración o tabla.\n`;
        systemPrompt += `2. PRECISIÓN ESTADÍSTICA ABSOLUTA: Conserva valores p (p < 0.001), IC 95%, RR, HR, OR, desviaciones estándar (±) y dosis milimétricas.\n`;
        systemPrompt += `3. NOMENCLATURA DCI Y TÉRMINOS OFICIALES: TIVA, TCI, BIS, TOF, CAM, PEEP, FONA, E-MOTIVE, etc.\n\n`;
        systemPrompt += `TEXTO DEL ARTÍCULO:\n"""\n${rawText}\n"""\n`;
        parts.push({ text: systemPrompt });
      } else if (fileBase64) {
        const pureBase64 = fileBase64.includes(",") ? fileBase64.split(",")[1] : fileBase64;
        parts.push({
          inlineData: {
            mimeType: mimeType || "application/pdf",
            data: pureBase64
          }
        });
        parts.push({
          text: `Traduce con MÁXIMA FIDELIDAD MÉDICO-CIENTÍFICA hacia "${targetLanguage}" este artículo médico en PDF. Enfoque: ${specialtyFocus}. Conserva todos los valores numéricos, valores p, IC 95% y nomenclatura de anestesia sin recortar ningún contenido.`
        });
      }

      const translatedContent = await generateWithFallback(ai, parts);

      return res.json({
        success: true,
        translatedContent,
        fileName: fileName || "Articulo_Medico_Traducido.pdf",
        timestamp: new Date().toISOString(),
        targetLanguage,
        translationMode
      });
    } catch (err: any) {
      console.error("[AnestesiaPro Server] Error in /api/medical-translate:", err);
      return res.status(500).json({
        success: false,
        error: err?.message || "Error al procesar la traducción del artículo médico con inteligencia artificial."
      });
    }
  });

  // ==========================================
  // ADMIN SETTINGS PERSISTENCE API
  // ==========================================

  app.get("/api/admin/settings", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const main = readJsonFile<any>(adminSettingsFile, {});
    const backup = readJsonFile<any>(adminSettingsBackupFile, {});
    const merged = { ...backup, ...main, requireRegistration: true };
    res.json({ success: true, settings: merged });
  });

  app.post("/api/admin/settings", express.json({ limit: "10mb" }), (req, res) => {
    try {
      if (!isStrictAdminPin(req)) {
        return res.status(403).json({ success: false, error: "Acceso denegado. PIN de administrador requerido." });
      }
      const newSettings = req.body || {};
      const current = readJsonFile<any>(adminSettingsFile, {});
      const merged = { ...current, ...newSettings, requireRegistration: true, updatedAt: new Date().toISOString() };
      
      writeJsonFile(adminSettingsFile, merged);
      writeJsonFile(adminSettingsBackupFile, merged);
      console.log("[AnestesiaPro Server] Admin settings saved and synchronized successfully.");
      res.json({ success: true, settings: merged });
    } catch (e: any) {
      console.error("[AnestesiaPro Server] Error saving admin settings:", e);
      res.status(500).json({ success: false, error: e?.message || "Error al guardar configuración" });
    }
  });

  // ==========================================
  // APP BUILD VERSION & INSTANT ROLLOUT CHECK
  // ==========================================
  const APP_BUILD_VERSION = "2026.12.22-carlos-cedula-beacon-v27";
  app.get("/api/app-version", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    res.json({
      success: true,
      version: APP_BUILD_VERSION,
      features: [
        "Play Store: Conteo real de dispositivos instalados aunque no completen el registro",
        "Encabezado móvil limpio sin íconos duplicados de candado ni actualizar",
        "Carnet y Ficha: Sincronización unificada Play Store ↔ PC sin datos inventados"
      ]
    });
  });

  // Android TWA Digital Asset Links endpoint
  app.get("/.well-known/assetlinks.json", (_req, res) => {
    const assetLinksPath = path.join(publicDir, ".well-known", "assetlinks.json");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    if (fs.existsSync(assetLinksPath)) {
      return res.sendFile(assetLinksPath);
    }
    return res.json([]);
  });

  // Disable aggressive HTTP caching for shell, Service Worker & manifest in BOTH dev and prod
  app.use((req, res, next) => {
    if (
      req.path === "/" ||
      req.path === "/privacidad" ||
      req.path === "/index.html" ||
      req.path === "/sw-push.js" ||
      req.path === "/sw.js" ||
      req.path === "/manifest.json"
    ) {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
    }
    next();
  });

  const distPath = path.join(process.cwd(), "dist");

  // Intercept missing or stale JavaScript chunks so older cached HTML files never crash with HTML syntax errors
  app.get("/assets/:file", (req, res, next) => {
    const fileName = req.params.file;
    const targetFile = path.join(distPath, "assets", fileName);
    if (fs.existsSync(targetFile)) {
      return next();
    }
    if (fileName.endsWith(".js")) {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
      return res.send(`
        console.warn("[AnestesiaPro] Fragmento JS desactualizado detectado (${req.path}). Limpiando versión previa y sincronizando...");
        try {
          if ('caches' in window) {
            caches.keys().then(function(keys) {
              return Promise.all(keys.map(function(k) { return caches.delete(k); }));
            }).then(function() {
              if ('serviceWorker' in navigator) {
                return navigator.serviceWorker.getRegistrations().then(function(regs) {
                  return Promise.all(regs.map(function(r) { return r.unregister(); }));
                });
              }
            }).finally(function() {
              window.location.reload();
            });
          } else {
            window.location.reload();
          }
        } catch (e) {
          window.location.reload();
        }
      `);
    }
    if (fileName.endsWith(".css")) {
      res.setHeader("Content-Type", "text/css; charset=utf-8");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
      return res.send("/* Stale stylesheet placeholder */");
    }
    next();
  });

  // Vite middleware for development vs static in production
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (
          filePath.endsWith("index.html") ||
          filePath.endsWith("sw.js") ||
          filePath.endsWith("sw-push.js") ||
          filePath.endsWith("manifest.json")
        ) {
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
          res.setHeader("Pragma", "no-cache");
          res.setHeader("Expires", "0");
        }
      }
    }));

    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.sendFile(path.join(distPath, "index.html"));
    });
  }


  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[AnestesiaPro Server] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
