import type { RecallIndex } from './format';
import type { IndexStore } from './updater';

/** Stores the index in IndexedDB (no size limit issues, no extra permission). */
const DB = 'safeaisle';
const STORE = 'index';
const KEY = 'current';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then((db) =>
    new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
    }).finally(() => db.close()),
  );
}

export const idbStore: IndexStore = {
  load: () => run<RecallIndex | undefined>('readonly', (s) => s.get(KEY)).then((v) => v ?? null),
  save: (index) => run('readwrite', (s) => s.put(index, KEY)).then(() => undefined),
};
