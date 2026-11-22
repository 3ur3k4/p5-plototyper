// IndexedDB にフォルダのハンドルと小さな設定を置く。ページと Service Worker の両方から使う。

const DB_NAME = 'plototyper';
const DB_VERSION = 1;

function openDb() {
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

async function run(store, mode, fn) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const getHandle = () => run('handles', 'readonly', (s) => s.get('sketchRoot'));
export const setHandle = (handle) => run('handles', 'readwrite', (s) => s.put(handle, 'sketchRoot'));
export const getConfig = (key) => run('config', 'readonly', (s) => s.get(key));
export const setConfig = (key, value) => run('config', 'readwrite', (s) => s.put(value, key));
