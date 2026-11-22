// IndexedDB にフォルダのハンドルと小さな設定を置く。ページと Service Worker の両方から使う。

const DB_NAME = 'plototyper';
const DB_VERSION = 1;

import type { SketchRoot } from './folder';

type StoreName = 'handles' | 'config';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles');
      if (!db.objectStoreNames.contains('config')) db.createObjectStore('config');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve((req ? req.result : undefined) as T);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const getHandle = () => run<SketchRoot | undefined>('handles', 'readonly', (s) => s.get('sketchRoot'));
export const setHandle = (handle: FileSystemDirectoryHandle) => run<void>('handles', 'readwrite', (s) => s.put(handle, 'sketchRoot'));
export const getConfig = <T = unknown>(key: string) => run<T | undefined>('config', 'readonly', (s) => s.get(key));
export const setConfig = (key: string, value: unknown) => run<void>('config', 'readwrite', (s) => s.put(value, key));

/** 設定の読み書きだけを使う側に渡す形（インターフェース分離） */
export interface ConfigStore {
  getConfig: <T = unknown>(key: string) => Promise<T | undefined>;
  setConfig: (key: string, value: unknown) => Promise<void>;
}
