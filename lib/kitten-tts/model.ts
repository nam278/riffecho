/**
 * Kitten TTS model lifecycle: explicit download, exact length + SHA-256
 * verification, all seven files stored in one IndexedDB transaction, and
 * removal on request. Only model bytes live there — no audio, text or
 * learner data is persisted.
 */

import {
  INITIAL_KITTEN_TTS_MODEL_SNAPSHOT,
  KITTEN_TTS_FILES,
  KITTEN_TTS_MODEL_ID,
  KittenTtsModelError,
  kittenTtsModelErrorCopy,
  type KittenTtsFileSpec,
  type KittenTtsModelErrorKind,
  type KittenTtsModelFiles,
  type KittenTtsModelSnapshot,
} from './core';

export const KITTEN_TTS_MODEL_DB_NAME = 'riffecho-kitten-tts';
export const KITTEN_TTS_MODEL_DB_VERSION = 1;
export const KITTEN_TTS_MODEL_STORE = 'model';
export const KITTEN_TTS_MODEL_STORAGE_VERSION = 1;
const META_KEY = '__meta';

export type KittenTtsModelStore = {
  has: () => Promise<boolean>;
  read: () => Promise<KittenTtsModelFiles | null>;
  write: (files: KittenTtsModelFiles) => Promise<void>;
  clear: () => Promise<void>;
};

type StoredMeta = {
  version: number;
  modelId: string;
  savedAt: number;
  bytes: number;
  files: string[];
};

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

function openModelDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(
      KITTEN_TTS_MODEL_DB_NAME,
      KITTEN_TTS_MODEL_DB_VERSION,
    );
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(KITTEN_TTS_MODEL_STORE)) {
        db.createObjectStore(KITTEN_TTS_MODEL_STORE);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onblocked = () =>
      reject(new Error('Kitten TTS model database is blocked'));
    request.onerror = () =>
      reject(request.error ?? new Error('Could not open Kitten TTS store'));
  });
}

/** IndexedDB store shared by the extension pages/offscreen doc and mobile. */
export function createIndexedDbKittenTtsStore(
  factory: IDBFactory | undefined = globalThis.indexedDB,
): KittenTtsModelStore {
  const requireFactory = (): IDBFactory => {
    if (factory === undefined) {
      throw new KittenTtsModelError('unsupported');
    }
    return factory;
  };

  const withStore = async <T>(
    mode: IDBTransactionMode,
    run: (store: IDBObjectStore) => Promise<T> | T,
  ): Promise<T> => {
    let db: IDBDatabase;
    try {
      db = await openModelDb(requireFactory());
    } catch (error) {
      if (error instanceof KittenTtsModelError) throw error;
      throw new KittenTtsModelError(
        'storage',
        error instanceof Error ? error.message : undefined,
      );
    }
    try {
      const tx = db.transaction(KITTEN_TTS_MODEL_STORE, mode);
      const done = transactionDone(tx);
      const store = tx.objectStore(KITTEN_TTS_MODEL_STORE);
      const result = await run(store);
      await done;
      return result;
    } catch (error) {
      if (error instanceof KittenTtsModelError) throw error;
      throw new KittenTtsModelError(
        'storage',
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      db.close();
    }
  };

  const isMeta = (value: unknown): value is StoredMeta =>
    value !== null &&
    typeof value === 'object' &&
    (value as StoredMeta).version === KITTEN_TTS_MODEL_STORAGE_VERSION &&
    (value as StoredMeta).modelId === KITTEN_TTS_MODEL_ID &&
    Array.isArray((value as StoredMeta).files) &&
    KITTEN_TTS_FILES.every((file) =>
      (value as StoredMeta).files.includes(file.path),
    );

  return {
    has: async () => {
      const meta = await withStore('readonly', (store) =>
        requestResult(store.get(META_KEY)),
      );
      return isMeta(meta);
    },

    read: async () => {
      const result = await withStore('readonly', (store) =>
        Promise.all([
          requestResult(store.get(META_KEY)),
          ...KITTEN_TTS_FILES.map((file) =>
            requestResult(store.get(file.path)),
          ),
        ]),
      );
      const meta = result[0];
      if (!isMeta(meta)) {
        return null;
      }
      const files = new Map<string, ArrayBuffer>();
      for (let index = 0; index < KITTEN_TTS_FILES.length; index += 1) {
        const spec = KITTEN_TTS_FILES[index]!;
        const value = result[index + 1];
        if (!(value instanceof ArrayBuffer)) {
          return null;
        }
        files.set(spec.path, value);
      }
      return files;
    },

    write: async (files) => {
      const entries = KITTEN_TTS_FILES.map((file) => ({
        path: file.path,
        buffer: files.get(file.path),
      }));
      if (entries.some((entry) => !(entry.buffer instanceof ArrayBuffer))) {
        throw new KittenTtsModelError('storage');
      }
      const meta: StoredMeta = {
        version: KITTEN_TTS_MODEL_STORAGE_VERSION,
        modelId: KITTEN_TTS_MODEL_ID,
        savedAt: Date.now(),
        bytes: entries.reduce(
          (sum, entry) => sum + (entry.buffer?.byteLength ?? 0),
          0,
        ),
        files: entries.map((entry) => entry.path),
      };
      await withStore('readwrite', (store) => {
        for (const entry of entries) {
          store.put(entry.buffer, entry.path);
        }
        store.put(meta, META_KEY);
      });
    },

    clear: async () => {
      await withStore('readwrite', (store) => {
        store.clear();
      });
    },
  };
}

function abortError(): KittenTtsModelError {
  return new KittenTtsModelError('cancelled');
}

function checkAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted === true) {
    throw abortError();
  }
}

async function sha256Hex(
  buffer: ArrayBuffer,
  subtle: SubtleCrypto | undefined,
): Promise<string> {
  if (subtle === undefined) {
    throw new KittenTtsModelError('unsupported');
  }
  const digest = await subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

async function fetchModelFile(
  file: KittenTtsFileSpec,
  options: {
    fetchImpl: typeof fetch;
    subtle: SubtleCrypto | undefined;
    signal?: AbortSignal;
    onBytes?: (fileBytes: number) => void;
  },
): Promise<ArrayBuffer> {
  const { fetchImpl, subtle, signal, onBytes } = options;
  checkAborted(signal);

  let response: Response;
  try {
    response = await fetchImpl(file.url, {
      method: 'GET',
      signal,
      cache: 'no-store',
    });
  } catch (error) {
    if (signal?.aborted === true) {
      throw abortError();
    }
    throw new KittenTtsModelError(
      'network',
      error instanceof Error ? error.message : undefined,
    );
  }
  if (!response.ok) {
    throw new KittenTtsModelError(
      'network',
      `model download failed (${response.status})`,
    );
  }

  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    const reader = response.body?.getReader();
    if (reader === undefined) {
      const buffer = await response.arrayBuffer();
      checkAborted(signal);
      received = buffer.byteLength;
      onBytes?.(received);
      const bytes = new Uint8Array(buffer);
      const digest = await sha256Hex(bytes.buffer, subtle);
      if (received !== file.bytes || digest !== file.sha256) {
        throw new KittenTtsModelError('checksum');
      }
      return bytes.buffer;
    }
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      checkAborted(signal);
      if (value !== undefined && value.byteLength > 0) {
        chunks.push(value);
        received += value.byteLength;
        onBytes?.(received);
      }
    }
  } catch (error) {
    if (error instanceof KittenTtsModelError) throw error;
    if (signal?.aborted === true) throw abortError();
    throw new KittenTtsModelError(
      'network',
      error instanceof Error ? error.message : undefined,
    );
  }

  checkAborted(signal);
  if (received !== file.bytes) {
    throw new KittenTtsModelError('checksum');
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const digest = await sha256Hex(bytes.buffer, subtle);
  if (digest !== file.sha256) {
    throw new KittenTtsModelError('checksum');
  }
  return bytes.buffer;
}

export type KittenTtsModelDownloadDeps = {
  store: KittenTtsModelStore;
  fetchImpl?: typeof fetch;
  /** Injectable only for tests; production uses the pinned metadata. */
  files?: readonly KittenTtsFileSpec[];
  subtle?: SubtleCrypto;
  signal?: AbortSignal;
  onProgress?: (loadedBytes: number, totalBytes: number) => void;
};

/**
 * Download every pinned file, verify its exact byte length and SHA-256, then
 * store them in one write. Any failure leaves the previous store untouched.
 */
export async function downloadKittenTtsModel(
  deps: KittenTtsModelDownloadDeps,
): Promise<void> {
  const files = deps.files ?? KITTEN_TTS_FILES;
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch?.bind(globalThis);
  if (fetchImpl === undefined) {
    throw new KittenTtsModelError('network');
  }
  const subtle =
    deps.subtle ??
    (typeof crypto !== 'undefined' ? crypto.subtle : undefined);
  const total = files.reduce((sum, file) => sum + file.bytes, 0);
  const buffers = new Map<string, ArrayBuffer>();
  let completed = 0;
  checkAborted(deps.signal);

  for (const file of files) {
    const base = completed;
    const buffer = await fetchModelFile(file, {
      fetchImpl,
      subtle,
      signal: deps.signal,
      onBytes: (fileBytes) => {
        deps.onProgress?.(base + fileBytes, total);
      },
    });
    completed += file.bytes;
    buffers.set(file.path, buffer);
    deps.onProgress?.(completed, total);
  }

  checkAborted(deps.signal);
  try {
    await deps.store.write(buffers);
  } catch (error) {
    if (error instanceof KittenTtsModelError) throw error;
    throw new KittenTtsModelError(
      'storage',
      error instanceof Error ? error.message : undefined,
    );
  }
}

export type KittenTtsModelControllerDeps = {
  store: KittenTtsModelStore;
  fetchImpl?: typeof fetch;
  subtle?: SubtleCrypto;
  files?: readonly KittenTtsFileSpec[];
  downloadImpl?: typeof downloadKittenTtsModel;
};

/**
 * One shared model state machine per app runtime. `probe` only reads local
 * storage; `download` starts only from an explicit tap and `remove` clears
 * the IndexedDB store. Nothing else is persisted.
 */
export class KittenTtsModelController {
  private snapshot: KittenTtsModelSnapshot = INITIAL_KITTEN_TTS_MODEL_SNAPSHOT;
  private readonly listeners = new Set<() => void>();
  private probePromise: Promise<void> | null = null;
  private downloadPromise: Promise<void> | null = null;
  private abort: AbortController | null = null;
  private disposed = false;

  constructor(private readonly deps: KittenTtsModelControllerDeps) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): KittenTtsModelSnapshot => this.snapshot;

  private emit(next: KittenTtsModelSnapshot): void {
    if (this.disposed) return;
    const current = this.snapshot;
    if (
      current.status === next.status &&
      current.progress === next.progress &&
      current.error === next.error
    ) {
      return;
    }
    this.snapshot = next;
    for (const listener of this.listeners) {
      listener();
    }
  }

  /** Read only local storage; never starts a network request. */
  probe(): Promise<void> {
    if (this.disposed || this.snapshot.status === 'downloading') {
      return this.probePromise ?? Promise.resolve();
    }
    if (this.probePromise !== null) {
      return this.probePromise;
    }
    const run = (async () => {
      try {
        const exists = await this.deps.store.has();
        if (this.disposed || this.snapshot.status === 'downloading') return;
        this.emit({
          status: exists ? 'ready' : 'missing',
          progress: exists ? 1 : 0,
          error: null,
        });
      } catch (error) {
        if (this.disposed) return;
        const kind: KittenTtsModelErrorKind =
          error instanceof KittenTtsModelError ? error.kind : 'storage';
        this.emit({
          status: 'error',
          progress: 0,
          error: kittenTtsModelErrorCopy(kind),
        });
      }
    })();
    this.probePromise = run;
    void run.finally(() => {
      if (this.probePromise === run) {
        this.probePromise = null;
      }
    });
    return run;
  }

  /** Explicit learner action: download, verify and store the model. */
  download(): Promise<void> {
    if (this.disposed) return Promise.resolve();
    if (this.downloadPromise !== null) {
      return this.downloadPromise;
    }
    const controller = new AbortController();
    this.abort = controller;
    this.emit({ status: 'downloading', progress: 0, error: null });

    const run = (async () => {
      const signal = controller.signal;
      try {
        const download = this.deps.downloadImpl ?? downloadKittenTtsModel;
        let lastStep = -1;
        await download({
          store: this.deps.store,
          fetchImpl: this.deps.fetchImpl,
          subtle: this.deps.subtle,
          files: this.deps.files,
          signal,
          onProgress: (loaded, total) => {
            if (this.disposed || signal.aborted || total <= 0) return;
            const progress = Math.max(0, Math.min(1, loaded / total));
            const step = Math.round(progress * 100);
            if (step !== lastStep) {
              lastStep = step;
              this.emit({ status: 'downloading', progress, error: null });
            }
          },
        });
        if (this.disposed || signal.aborted) return;
        this.emit({ status: 'ready', progress: 1, error: null });
      } catch (error) {
        if (this.disposed || signal.aborted) return;
        const kind: KittenTtsModelErrorKind =
          error instanceof KittenTtsModelError ? error.kind : 'network';
        if (kind === 'cancelled') {
          this.emit({ status: 'missing', progress: 0, error: null });
          return;
        }
        this.emit({
          status: 'error',
          progress: 0,
          error: kittenTtsModelErrorCopy(kind),
        });
      }
    })();
    this.downloadPromise = run;
    void run.finally(() => {
      if (this.downloadPromise === run) {
        this.downloadPromise = null;
      }
      if (this.abort === controller) {
        this.abort = null;
      }
    });
    return run;
  }

  /** Explicit learner action: remove the cached model (and cancel a download). */
  async remove(): Promise<void> {
    if (this.disposed) return;
    this.abort?.abort();
    this.abort = null;
    try {
      await this.deps.store.clear();
    } catch (error) {
      if (this.disposed) return;
      const kind: KittenTtsModelErrorKind =
        error instanceof KittenTtsModelError ? error.kind : 'storage';
      this.emit({
        status: 'error',
        progress: 0,
        error: kittenTtsModelErrorCopy(kind),
      });
      return;
    }
    if (this.disposed) return;
    this.emit({ status: 'missing', progress: 0, error: null });
  }

  dispose(): void {
    this.disposed = true;
    this.abort?.abort();
    this.abort = null;
    this.listeners.clear();
  }
}
