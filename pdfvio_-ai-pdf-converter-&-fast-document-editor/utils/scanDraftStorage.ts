/**
 * Persistent Storage for Scan Project Drafts.
 * 
 * Combines an instant in-memory reactive store (survives all client-side route
 * transitions between Scan, Home, Tools, Settings) with IndexedDB persistence
 * (survives browser reload & app restarts without 5MB quota constraints).
 * 
 * Never auto-deletes drafts on route navigation.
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

// ---------------------------------------------------------------------------
// 1. MODULE-LEVEL IN-MEMORY DRAFT STORE (Immune to React component unmount)
// ---------------------------------------------------------------------------
let memoryDraftPages: CapturedPage[] = [];
let memoryFolderName: string = 'Scan_Project_01';

export function getMemoryScanDraft(): CapturedPage[] {
  return [...memoryDraftPages];
}

export function setMemoryScanDraft(pages: CapturedPage[], folderName?: string): void {
  if (Array.isArray(pages)) {
    memoryDraftPages = [...pages];
  }
  if (folderName && typeof folderName === 'string') {
    memoryFolderName = folderName;
  }
}

export function getMemoryFolderName(): string {
  return memoryFolderName || 'Scan_Project_01';
}

export function setMemoryFolderName(name: string): void {
  if (name && typeof name === 'string') {
    memoryFolderName = name.trim() || 'Scan_Project_01';
  }
}

export function hasActiveScanDraft(): boolean {
  return memoryDraftPages.length > 0;
}

// ---------------------------------------------------------------------------
// 2. INDEXEDDB PERSISTENCE ENGINE
// ---------------------------------------------------------------------------
function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };

      request.onsuccess = (event: Event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        resolve(db);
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
}

/**
 * Save current scan pages as draft in memory and IndexedDB.
 * CRITICAL: Never deletes draft if an empty array is passed.
 */
export async function saveScanDraft(
  pages: CapturedPage[],
  folderName: string = memoryFolderName
): Promise<boolean> {
  // Always update memory store synchronously first
  setMemoryScanDraft(pages, folderName);

  if (!pages || pages.length === 0) {
    // Do NOT wipe IndexedDB here; explicit clearing only happens via clearScanDraft()
    return true;
  }

  const db = await openDatabase();
  if (!db) {
    try {
      if (pages.length <= 3) {
        sessionStorage.setItem('scan_draft_fallback', JSON.stringify({ pages, folderName }));
      }
    } catch {}
    return false;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_NAME], 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const payload = {
        pages,
        folderName: folderName || memoryFolderName,
        updatedAt: Date.now(),
      };
      const req = store.put(payload, DRAFT_KEY);

      req.onsuccess = () => {
        try { db.close(); } catch {}
        resolve(true);
      };
      req.onerror = (err) => {
        console.warn('[ScanDraftStorage] Failed to save draft to IndexedDB:', err);
        try { db.close(); } catch {}
        resolve(false);
      };
    } catch (err) {
      console.warn('[ScanDraftStorage] Transaction error on save:', err);
      try { db.close(); } catch {}
      resolve(false);
    }
  });
}

/**
 * Load saved scan draft. Checks memory first, then IndexedDB, then sessionStorage fallback.
 */
export async function loadScanDraft(): Promise<CapturedPage[] | null> {
  // If already in memory from this active session, return immediately (0ms)
  if (memoryDraftPages.length > 0) {
    return [...memoryDraftPages];
  }

  const db = await openDatabase();
  if (!db) {
    try {
      const fallback = sessionStorage.getItem('scan_draft_fallback');
      if (fallback) {
        const parsed = JSON.parse(fallback);
        if (Array.isArray(parsed)) {
          memoryDraftPages = parsed;
          return parsed;
        } else if (parsed && Array.isArray(parsed.pages)) {
          memoryDraftPages = parsed.pages;
          if (parsed.folderName) memoryFolderName = parsed.folderName;
          return parsed.pages;
        }
      }
    } catch {}
    return null;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_NAME], 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const request = store.get(DRAFT_KEY);

      request.onsuccess = () => {
        const result = request.result;
        try { db.close(); } catch {}

        if (result) {
          if (Array.isArray(result) && result.length > 0) {
            // Legacy format: raw array of pages
            memoryDraftPages = [...result];
            resolve(result as CapturedPage[]);
          } else if (result.pages && Array.isArray(result.pages) && result.pages.length > 0) {
            // Standard format: object with pages and folderName
            memoryDraftPages = [...result.pages];
            if (result.folderName) {
              memoryFolderName = result.folderName;
            }
            resolve(result.pages as CapturedPage[]);
          } else {
            resolve(null);
          }
        } else {
          resolve(null);
        }
      };

      request.onerror = (err) => {
        console.warn('[ScanDraftStorage] Error loading draft:', err);
        try { db.close(); } catch {}
        resolve(null);
      };
    } catch (err) {
      console.warn('[ScanDraftStorage] Transaction error on load:', err);
      try { db.close(); } catch {}
      resolve(null);
    }
  });
}

/**
 * Explicitly clear saved scan draft.
 * Called ONLY when the user confirms "Clear All Pages" or "Clear Scan Project".
 */
export async function clearScanDraft(): Promise<boolean> {
  memoryDraftPages = [];
  memoryFolderName = 'Scan_Project_01';

  try {
    sessionStorage.removeItem('scan_draft_fallback');
  } catch {}

  const db = await openDatabase();
  if (!db) return true;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction([STORE_NAME], 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.delete(DRAFT_KEY);

      request.onsuccess = () => {
        try { db.close(); } catch {}
        resolve(true);
      };
      request.onerror = () => {
        try { db.close(); } catch {}
        resolve(false);
      };
    } catch {
      try { db.close(); } catch {}
      resolve(false);
    }
  });
}
