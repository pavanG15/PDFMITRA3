/**
 * Persistent IndexedDB Storage for Scan Project Drafts.
 * Prevents scanned pages from being wiped when users navigate to other pages,
 * tabs, or reload the app. Eliminates the 5MB localStorage quota limit.
 */

export type ScanFilter = 'none' | 'document' | 'magic_color' | 'bw' | 'grayscale';

export interface CapturedPage {
  rawOriginal: string;
  original: string;
  processed: string;
  filter: ScanFilter;
  id: string;
  name: string;
  date: string;
  width: number;
  height: number;
}

const DB_NAME = 'pdfvio_scan_draft_db_v1';
const DB_VERSION = 1;
const STORE_NAME = 'scan_drafts';
const DRAFT_KEY = 'active_scan_project';

let dbInstance: IDBDatabase | null = null;
let dbPromise: Promise<IDBDatabase | null> | null = null;

function getIndexedDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }

  if (dbInstance) {
    return Promise.resolve(dbInstance);
  }

  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };

      request.onsuccess = (event: Event) => {
        dbInstance = (event.target as IDBOpenDBRequest).result;
        resolve(dbInstance);
      };

      request.onerror = (err) => {
        console.warn('[ScanDraftStorage] IndexedDB open error:', err);
        resolve(null);
      };

      request.onblocked = () => {
        console.warn('[ScanDraftStorage] IndexedDB blocked');
        resolve(null);
      };
    } catch (e) {
      console.warn('[ScanDraftStorage] IndexedDB initialization failed:', e);
      resolve(null);
    }
  });

  return dbPromise;
}

/**
 * Save current scan pages as draft in IndexedDB.
 */
export async function saveScanDraft(pages: CapturedPage[]): Promise<boolean> {
  if (!pages || pages.length === 0) {
    return clearScanDraft();
  }

  const db = await getIndexedDB();
  if (!db) {
    // Fallback: try sessionStorage if pages are few
    try {
      if (pages.length <= 4) {
        sessionStorage.setItem('scan_draft_fallback', JSON.stringify(pages));
      }
    } catch {}
    return false;
  }

  return new Promise((resolve) => {
    try {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put(pages, DRAFT_KEY);

      request.onsuccess = () => resolve(true);
      request.onerror = (err) => {
        console.warn('[ScanDraftStorage] Failed to save draft:', err);
        resolve(false);
      };
    } catch (err) {
      console.warn('[ScanDraftStorage] Transaction error on save:', err);
      resolve(false);
    }
  });
}

/**
 * Load saved scan draft from IndexedDB.
 */
export async function loadScanDraft(): Promise<CapturedPage[] | null> {
  const db = await getIndexedDB();
  if (!db) {
    try {
      const fallback = sessionStorage.getItem('scan_draft_fallback');
      if (fallback) {
        return JSON.parse(fallback);
      }
    } catch {}
    return null;
  }

  return new Promise((resolve) => {
    try {
      const transaction = db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(DRAFT_KEY);

      request.onsuccess = () => {
        const result = request.result;
        if (Array.isArray(result) && result.length > 0) {
          resolve(result as CapturedPage[]);
        } else {
          resolve(null);
        }
      };

      request.onerror = () => resolve(null);
    } catch (err) {
      console.warn('[ScanDraftStorage] Transaction error on load:', err);
      resolve(null);
    }
  });
}

/**
 * Explicitly clear saved scan draft.
 */
export async function clearScanDraft(): Promise<boolean> {
  try {
    sessionStorage.removeItem('scan_draft_fallback');
  } catch {}

  const db = await getIndexedDB();
  if (!db) return true;

  return new Promise((resolve) => {
    try {
      const transaction = db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(DRAFT_KEY);

      request.onsuccess = () => resolve(true);
      request.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}
