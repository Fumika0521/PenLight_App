import { MyPart } from '../types';
import { isNative } from './platform';
import { storageGet, storageSet } from './storage';

// ── IndexedDB (web) ──────────────────────────────────────────
const DB_NAME = 'lightdeco_db';
const STORE = 'myparts';
const VERSION = 1;

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAllMyPartsIDB(): Promise<MyPart[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () =>
      resolve((req.result as MyPart[]).sort((a, b) => b.createdAt - a.createdAt));
    req.onerror = () => reject(req.error);
  });
}

async function saveMyPartIDB(part: MyPart): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(part);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteMyPartIDB(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ── Filesystem (native) ─────────────────────────────────────
const FS_KEY = 'myparts';

async function getAllMyPartsFS(): Promise<MyPart[]> {
  const json = await storageGet(FS_KEY);
  if (!json) return [];
  try {
    return (JSON.parse(json) as MyPart[]).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

async function saveMyPartFS(part: MyPart): Promise<void> {
  const parts = await getAllMyPartsFS();
  const idx = parts.findIndex((p) => p.id === part.id);
  if (idx >= 0) {
    parts[idx] = part;
  } else {
    parts.unshift(part);
  }
  await storageSet(FS_KEY, JSON.stringify(parts));
}

async function deleteMyPartFS(id: string): Promise<void> {
  const parts = await getAllMyPartsFS();
  await storageSet(FS_KEY, JSON.stringify(parts.filter((p) => p.id !== id)));
}

// ── Public API ──────────────────────────────────────────────
export async function saveMyPart(part: MyPart): Promise<void> {
  return isNative ? saveMyPartFS(part) : saveMyPartIDB(part);
}

export async function getAllMyParts(): Promise<MyPart[]> {
  return isNative ? getAllMyPartsFS() : getAllMyPartsIDB();
}

export async function deleteMyPart(id: string): Promise<void> {
  return isNative ? deleteMyPartFS(id) : deleteMyPartIDB(id);
}

// マイグレーション用: 常に IndexedDB から読む（native の初回起動時に使用）
export async function getAllMyPartsFromIDB(): Promise<MyPart[]> {
  return getAllMyPartsIDB();
}
