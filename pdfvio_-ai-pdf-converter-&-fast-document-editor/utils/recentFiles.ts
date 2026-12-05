import { useState, useEffect, useCallback } from 'react';
import { TOOLS } from '../constants';

export interface RecentFileEntry {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  toolPath: string;
  toolLabel: string;
  timestamp: number;
  hasBlob?: boolean;
}

export const RECENT_FILES_STORAGE_KEY = 'aadhar1page_recent_files_v1';
export const RECENT_FILES_CHANGED_EVENT = 'aadhar1page_recent_files_changed';
const MAX_RECENT_FILES = 10;

const IDB_NAME = 'aadhar1page_recent_blobs_db';
const IDB_STORE = 'files';
const IDB_VERSION = 1;

// Fast in-memory blob cache for instant 0ms viewing right after download
const memoryBlobCache = new Map<string, Blob>();

function openBlobDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putBlobInIdb(id: string, blob: Blob): Promise<void> {
  const db = await openBlobDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    }
  });
}

async function getBlobFromIdb(id: string): Promise<Blob | null> {
  const db = await openBlobDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => {
        const result = req.result;
        db.close();
        resolve(result instanceof Blob ? result : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve(null);
    }
  });
}

async function deleteBlobFromIdb(id: string): Promise<void> {
  const db = await openBlobDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    }
  });
}

async function clearBlobsFromIdb(): Promise<void> {
  const db = await openBlobDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve();
    }
  });
}

export function isPdfFile(fileName: string = '', mimeType: string = ''): boolean {
  const lowerName = fileName.toLowerCase().trim();
  const lowerMime = mimeType.toLowerCase().trim();
  return lowerMime === 'application/pdf' || lowerName.endsWith('.pdf');
}

function inferCurrentToolContext(): { toolPath: string; toolLabel: string } {
  if (typeof window === 'undefined') {
    return { toolPath: '/aadhaar-merge', toolLabel: 'ID Card in 1 Page' };
  }

  const rawHash = window.location.hash || '';
  const cleanPath = rawHash.startsWith('#')
    ? rawHash.slice(1).split('?')[0]
    : window.location.pathname || '/';

  if (['/aadhaar-merge', '/id-merge', '/aadhar-merge', '/aadhaar-card'].includes(cleanPath)) {
    return { toolPath: '/aadhaar-merge', toolLabel: 'ID Card in 1 Page' };
  }

  const matched = TOOLS.find((t) => t.path === cleanPath);
  if (matched) {
    return { toolPath: matched.path, toolLabel: matched.name };
  }

  return { toolPath: '/tools', toolLabel: 'PDF Tool' };
}

export function getRecentFiles(): RecentFileEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_FILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentFileEntry =>
        Boolean(item && typeof item.id === 'string' && typeof item.fileName === 'string')
    );
  } catch {
    return [];
  }
}

export function getRecentFileById(id: string): RecentFileEntry | undefined {
  return getRecentFiles().find((item) => item.id === id);
}

export async function getRecentFileBlob(id: string): Promise<Blob | null> {
  if (!id) return null;
  const cached = memoryBlobCache.get(id);
  if (cached) return cached;
  const fromIdb = await getBlobFromIdb(id);
  if (fromIdb) {
    memoryBlobCache.set(id, fromIdb);
    return fromIdb;
  }
  return null;
}

function saveRecentFiles(entries: RecentFileEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(RECENT_FILES_STORAGE_KEY, JSON.stringify(entries));
    window.dispatchEvent(new CustomEvent(RECENT_FILES_CHANGED_EVENT, { detail: entries }));
  } catch {
    // Ignore storage quota errors
  }
}

export function addRecentFile(input: {
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  toolPath?: string;
  toolLabel?: string;
  blob?: Blob;
}): RecentFileEntry | null {
  if (typeof window === 'undefined') return null;
  const safeName = (input.fileName || '').trim();
  if (!safeName) return null;

  const context = inferCurrentToolContext();
  const entry: RecentFileEntry = {
    id: `rf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    fileName: safeName,
    mimeType: input.mimeType || 'application/pdf',
    sizeBytes:
      typeof input.sizeBytes === 'number' && input.sizeBytes >= 0
        ? input.sizeBytes
        : input.blob?.size || 0,
    toolPath: input.toolPath || context.toolPath,
    toolLabel: input.toolLabel || context.toolLabel,
    timestamp: Date.now(),
    hasBlob: Boolean(input.blob),
  };

  if (input.blob) {
    memoryBlobCache.set(entry.id, input.blob);
    void putBlobInIdb(entry.id, input.blob);
  }

  const existing = getRecentFiles();
  // Deduplicate immediate same-name exports while keeping newest at top
  const duplicateIds: string[] = [];
  const filtered = existing.filter((item) => {
    const isDup = item.fileName === entry.fileName && Date.now() - item.timestamp < 5000;
    if (isDup) duplicateIds.push(item.id);
    return !isDup;
  });

  const combined = [entry, ...filtered];
  const updated = combined.slice(0, MAX_RECENT_FILES);
  const evicted = combined.slice(MAX_RECENT_FILES);

  [...duplicateIds, ...evicted.map((e) => e.id)].forEach((oldId) => {
    memoryBlobCache.delete(oldId);
    void deleteBlobFromIdb(oldId);
  });

  saveRecentFiles(updated);
  return entry;
}

export function removeRecentFile(id: string): void {
  const existing = getRecentFiles();
  memoryBlobCache.delete(id);
  void deleteBlobFromIdb(id);
  saveRecentFiles(existing.filter((item) => item.id !== id));
}

export function clearRecentFiles(): void {
  memoryBlobCache.clear();
  void clearBlobsFromIdb();
  saveRecentFiles([]);
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeTime(timestamp: number, language: 'en' | 'hi' | 'mr' = 'en'): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) {
    return language === 'mr' ? 'आत्ताच' : language === 'hi' ? 'अभी' : 'Just now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return language === 'mr'
      ? `${diffMin} मिनिटांपूर्वी`
      : language === 'hi'
      ? `${diffMin} मिनट पहले`
      : `${diffMin}m ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return language === 'mr'
      ? `${diffHr} तासांपूर्वी`
      : language === 'hi'
      ? `${diffHr} घंटे पहले`
      : `${diffHr}h ago`;
  }
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) {
    return language === 'mr'
      ? `${diffDays} दिवसांपूर्वी`
      : language === 'hi'
      ? `${diffDays} दिन पहले`
      : `${diffDays}d ago`;
  }
  try {
    return new Date(timestamp).toLocaleDateString();
  } catch {
    return '';
  }
}

export function useRecentFiles() {
  const [recentFiles, setRecentFiles] = useState<RecentFileEntry[]>(() => getRecentFiles());

  useEffect(() => {
    const handleChanged = (e: Event) => {
      const custom = e as CustomEvent<RecentFileEntry[]>;
      if (Array.isArray(custom.detail)) {
        setRecentFiles(custom.detail);
      } else {
        setRecentFiles(getRecentFiles());
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === RECENT_FILES_STORAGE_KEY) {
        setRecentFiles(getRecentFiles());
      }
    };

    window.addEventListener(RECENT_FILES_CHANGED_EVENT, handleChanged);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(RECENT_FILES_CHANGED_EVENT, handleChanged);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const remove = useCallback((id: string) => removeRecentFile(id), []);
  const clear = useCallback(() => clearRecentFiles(), []);

  return {
    recentFiles,
    removeRecentFile: remove,
    clearRecentFiles: clear,
  };
}
