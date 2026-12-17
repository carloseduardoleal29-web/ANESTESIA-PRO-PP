import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  updateDoc,
  addDoc,
  deleteDoc, 
  onSnapshot, 
  query, 
  where,
  orderBy, 
  limit,
  startAfter,
  getCountFromServer,
  serverTimestamp, 
  writeBatch, 
  getDocFromServer 
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase App safely
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// Initialize Firestore specifying database ID
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

// Verify connection at most once every 24h per device without draining daily read quota
let bootConnectionPromise: Promise<void> | null = null;
const FB_BOOT_TEST_TTL_MS = 24 * 60 * 60 * 1000;
export async function testConnection() {
  if (bootConnectionPromise) return bootConnectionPromise;
  if (typeof window !== 'undefined') {
    try {
      if (sessionStorage.getItem('anestesiapro_fb_boot_tested') === 'true') {
        return;
      }
      const lastTestedAt = Number(localStorage.getItem('anestesiapro_fb_boot_tested_at') || '0');
      if (lastTestedAt && (Date.now() - lastTestedAt) < FB_BOOT_TEST_TTL_MS) {
        sessionStorage.setItem('anestesiapro_fb_boot_tested', 'true');
        return;
      }
      sessionStorage.setItem('anestesiapro_fb_boot_tested', 'true');
      localStorage.setItem('anestesiapro_fb_boot_tested_at', String(Date.now()));
    } catch {}
  }
  bootConnectionPromise = (async () => {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
    } catch (error) {
      if (error instanceof Error && error.message.includes('offline')) {
        console.warn('Firestore client offline or checking connection:', error.message);
      }
    }
  })();
  return bootConnectionPromise;
}

testConnection();

// Export Firestore utilities
export {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  getCountFromServer,
  serverTimestamp,
  writeBatch,
  getDocFromServer
};

export enum OperationType {
  CREATE = 'create',
  READ = 'read',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export function handleFirestoreError(error: unknown, operation: OperationType | string, path: string | null = null) {
  const errMsg = error instanceof Error ? error.message : String(error);
  if (errMsg.toLowerCase().includes('missing or insufficient permissions')) {
    const errInfo = {
      error: errMsg,
      operationType: operation,
      path,
      authInfo: {
        userId: auth.currentUser?.uid || null,
        email: auth.currentUser?.email || null,
        emailVerified: auth.currentUser?.emailVerified ?? null,
        isAnonymous: auth.currentUser?.isAnonymous ?? null,
        tenantId: auth.currentUser?.tenantId || null,
        providerInfo: auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email
        })) || []
      }
    };
    console.error('Firestore Error: ', JSON.stringify(errInfo));
    throw new Error(JSON.stringify(errInfo));
  }
  console.warn(`Firestore ${operation} error on ${path || 'database'}:`, error);
}

