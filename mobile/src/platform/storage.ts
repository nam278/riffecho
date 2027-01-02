import {
  createRiffStorage,
  type RiffStorage,
  type StorageAreaLike,
} from '@riff/lib/storage';

import {
  createSecureRoutingArea,
  pluginSecureStore,
} from './secure-storage';

const STORE = 'kv';
const DB_VERSION = 1;
const DEFAULT_DB_NAME = 'riffecho-mobile';

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction failed'));
    transaction.onabort = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function openDatabase(dbName: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const request = indexedDB.open(dbName, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (settled) {
        db.close();
        return;
      }
      settled = true;
      resolve(db);
    };
    request.onerror = () => {
      if (settled) return;
      settled = true;
      reject(request.error ?? new Error('IndexedDB open failed'));
    };
    request.onblocked = () => {
      if (settled) return;
      settled = true;
      reject(new Error('IndexedDB open blocked'));
    };
  });
}

function normalizedKeys(
  keys?: string | string[] | null,
): string[] | null {
  if (keys === undefined || keys === null) return null;
  return Array.isArray(keys) ? keys : [keys];
}

export type IndexedDbArea = StorageAreaLike & {
  getBytesInUse(keys?: string | string[] | null): Promise<number>;
};

export function createIndexedDbArea(
  dbName = DEFAULT_DB_NAME,
): IndexedDbArea {
  let database: Promise<IDBDatabase> | null = null;
  const changeListeners = new Set<
    (changes: Record<string, unknown>) => void
  >();
  const notifyChanged = (changes: Record<string, unknown>) => {
    for (const listener of [...changeListeners]) {
      try {
        listener(changes);
      } catch {
        // A listener must not break the write that just committed.
      }
    }
  };

  function db(): Promise<IDBDatabase> {
    if (database === null) {
      const opening = openDatabase(dbName);
      database = opening;
      opening.catch(() => {
        if (database === opening) database = null;
      });
    }
    return database;
  }

  async function get(
    keys?: string | string[] | null,
  ): Promise<Record<string, unknown>> {
    const wanted = normalizedKeys(keys);
    const handle = await db();
    const transaction = handle.transaction(STORE, 'readonly');
    const store = transaction.objectStore(STORE);

    if (wanted === null) {
      const [allKeys, allValues] = await Promise.all([
        requestResult(store.getAllKeys()),
        requestResult(store.getAll()),
      ]);
      const entries: Record<string, unknown> = {};
      allKeys.forEach((key, index) => {
        const value = allValues[index];
        if (value !== undefined) entries[String(key)] = value;
      });
      return entries;
    }

    const values = await Promise.all(
      wanted.map((key) => requestResult(store.get(key))),
    );
    const entries: Record<string, unknown> = {};
    wanted.forEach((key, index) => {
      const value = values[index];
      if (value !== undefined) entries[key] = value;
    });
    return entries;
  }

  async function set(items: Record<string, unknown>): Promise<void> {
    const handle = await db();
    const transaction = handle.transaction(STORE, 'readwrite');
    const store = transaction.objectStore(STORE);
    for (const [key, value] of Object.entries(items)) {
      store.put(value, key);
    }
    await transactionDone(transaction);
    notifyChanged(
      Object.fromEntries(
        Object.entries(items).map(([key, value]) => [
          key,
          { newValue: value },
        ]),
      ),
    );
  }

  async function remove(keys: string | string[]): Promise<void> {
    const handle = await db();
    const transaction = handle.transaction(STORE, 'readwrite');
    const store = transaction.objectStore(STORE);
    for (const key of Array.isArray(keys) ? keys : [keys]) {
      store.delete(key);
    }
    await transactionDone(transaction);
    notifyChanged(
      Object.fromEntries(
        (Array.isArray(keys) ? keys : [keys]).map((key) => [key, {}]),
      ),
    );
  }

  async function getBytesInUse(
    keys?: string | string[] | null,
  ): Promise<number> {
    const entries = await get(keys);
    const encoder = new TextEncoder();
    let bytes = 0;
    for (const [key, value] of Object.entries(entries)) {
      bytes += encoder.encode(key).byteLength;
      bytes += encoder.encode(JSON.stringify(value)).byteLength;
    }
    return bytes;
  }

  return {
    get,
    set,
    remove,
    getBytesInUse,
    onChanged: {
      addListener(listener) {
        changeListeners.add(listener);
      },
      removeListener(listener) {
        changeListeners.delete(listener);
      },
    },
  };
}

/**
 * Mobile storage limits: IndexedDB has far more room than the extension's
 * ~10 MB local storage area. Videos: 100 and 30 MB (owner 2027-01-02, down
 * from 200), so that videos **Tự chuyển video** opens unattended do not push
 * studied ones and their progress out (2026-12-24). AI caches (owner
 * decision 2026-12-14): 100 videos, 10,000 entries per video, 2,000 persisted
 * answers and a 90-day TTL. Mẫu câu lessons: 100 videos.
 */
export const MOBILE_STORAGE_LIMITS = {
  maxVideos: 100,
  maxVideoBytes: 30 * 1024 * 1024,
  maxAiTranslationVideos: 100,
  maxAiTranslationEntries: 10_000,
  maxAiAnswers: 2_000,
  aiCacheTtlMs: 90 * 24 * 60 * 60 * 1000,
  maxLessons: 100,
} as const;

export function createMobileStorage(
  area: StorageAreaLike = createIndexedDbArea(),
): RiffStorage {
  return createRiffStorage(area, { limits: MOBILE_STORAGE_LIMITS });
}

/**
 * Shared area so raw-key writers (dictation sessions) hit the same DB.
 * `ai:key:*` records route to Keychain/Keystore (spec §7.5); everything
 * else stays in IndexedDB.
 */
export const mobileStorageArea: IndexedDbArea = createSecureRoutingArea(
  createIndexedDbArea(),
  pluginSecureStore,
);

export const mobileStorage = createMobileStorage(mobileStorageArea);
