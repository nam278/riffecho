/**
 * Extension-owned IndexedDB store for saved external subtitles (v1.50, #283).
 *
 * Two object stores keyed by the normalized page URL: `records` holds the
 * validated saved record (tracks + primary/secondary offsets) and `meta` holds the small
 * `{ updatedAt, bytes }` index used to plan LRU eviction without reading every
 * subtitle. All writes (put + evictions) happen in one transaction. No cue
 * bytes ever touch `chrome.storage.local` or leave the device.
 */

import type { ExternalSubtitleSavedMeta, ExternalSubtitleSavedRecord } from '@/lib/external-subtitle-saved';

import type { ExternalSubtitleSavedStore } from './external-subtitle-saved';

export const EXTERNAL_SUBTITLE_SAVED_DB_NAME = 'riffecho-external-subtitle';
export const EXTERNAL_SUBTITLE_SAVED_DB_VERSION = 1;
export const EXTERNAL_SUBTITLE_SAVED_RECORDS_STORE = 'records';
export const EXTERNAL_SUBTITLE_SAVED_META_STORE = 'meta';

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function openSavedSubtitleDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(
      EXTERNAL_SUBTITLE_SAVED_DB_NAME,
      EXTERNAL_SUBTITLE_SAVED_DB_VERSION,
    );
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(EXTERNAL_SUBTITLE_SAVED_RECORDS_STORE)) {
        db.createObjectStore(EXTERNAL_SUBTITLE_SAVED_RECORDS_STORE);
      }
      if (!db.objectStoreNames.contains(EXTERNAL_SUBTITLE_SAVED_META_STORE)) {
        db.createObjectStore(EXTERNAL_SUBTITLE_SAVED_META_STORE);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onblocked = () =>
      reject(new Error('External subtitle database is blocked'));
    request.onerror = () =>
      reject(request.error ?? new Error('Could not open external subtitle store'));
  });
}

function isMeta(value: unknown): value is ExternalSubtitleSavedMeta {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const meta = value as Partial<ExternalSubtitleSavedMeta>;
  return (
    typeof meta.pageKey === 'string' &&
    typeof meta.updatedAt === 'number' &&
    Number.isFinite(meta.updatedAt) &&
    typeof meta.bytes === 'number' &&
    Number.isFinite(meta.bytes) &&
    meta.bytes >= 0
  );
}

export function createIndexedDbExternalSubtitleSavedStore(
  factory: IDBFactory | undefined = globalThis.indexedDB,
): ExternalSubtitleSavedStore {
  const withStores = async <T>(
    storeNames: string[],
    mode: IDBTransactionMode,
    run: (stores: IDBObjectStore[]) => Promise<T> | T,
  ): Promise<T> => {
    if (factory === undefined) {
      throw new Error('IndexedDB unavailable');
    }
    const db = await openSavedSubtitleDb(factory);
    try {
      const tx = db.transaction(storeNames, mode);
      const done = transactionDone(tx);
      const stores = storeNames.map((name) => tx.objectStore(name));
      try {
        const result = await run(stores);
        await done;
        return result;
      } catch (error) {
        // A failed request usually aborts the transaction too; observe that
        // rejection so it cannot surface as an unhandled promise rejection.
        done.catch(() => undefined);
        throw error;
      }
    } finally {
      db.close();
    }
  };

  return {
    get: async (pageKey) => {
      const raw = await withStores(
        [EXTERNAL_SUBTITLE_SAVED_RECORDS_STORE],
        'readonly',
        (stores) => requestResult(stores[0]!.get(pageKey)),
      );
      return raw === undefined ? null : raw;
    },

    listMeta: async () => {
      const all = await withStores(
        [EXTERNAL_SUBTITLE_SAVED_META_STORE],
        'readonly',
        (stores) => requestResult(stores[0]!.getAll()),
      );
      return Array.isArray(all) ? all.filter(isMeta) : [];
    },

    put: async (record: ExternalSubtitleSavedRecord, meta, evict) => {
      await withStores(
        [EXTERNAL_SUBTITLE_SAVED_RECORDS_STORE, EXTERNAL_SUBTITLE_SAVED_META_STORE],
        'readwrite',
        (stores) => {
          const records = stores[0]!;
          const metas = stores[1]!;
          for (const key of evict) {
            records.delete(key);
            metas.delete(key);
          }
          records.put(record, record.pageKey);
          metas.put(meta, meta.pageKey);
        },
      );
    },

    remove: async (pageKey) => {
      await withStores(
        [EXTERNAL_SUBTITLE_SAVED_RECORDS_STORE, EXTERNAL_SUBTITLE_SAVED_META_STORE],
        'readwrite',
        (stores) => {
          stores[0]!.delete(pageKey);
          stores[1]!.delete(pageKey);
        },
      );
    },

    clear: async () => {
      await withStores(
        [EXTERNAL_SUBTITLE_SAVED_RECORDS_STORE, EXTERNAL_SUBTITLE_SAVED_META_STORE],
        'readwrite',
        (stores) => {
          stores[0]!.clear();
          stores[1]!.clear();
        },
      );
    },
  };
}
