/**
 * TinyASR model lifecycle: download once on explicit user action, verify the
 * pinned checksums, cache the two gzip files in IndexedDB, and remove them on
 * request. Only model bytes live here — no audio, transcript or learner data.
 *
 * The model files are ~35 MB total; they are kept gzip-compressed in storage
 * and decompressed inside the recognition worker.
 */

import {
  INITIAL_TINYASR_MODEL_SNAPSHOT,
  TINYASR_FILES,
  TINYASR_MODEL_ID,
  TinyasrModelError,
  tinyasrModelErrorCopy,
  type TinyasrFileSpec,
  type TinyasrModelBuffers,
  type TinyasrModelErrorKind,
  type TinyasrModelSnapshot,
} from './core';

export const TINYASR_MODEL_DB_NAME = 'riffecho-tinyasr';
export const TINYASR_MODEL_DB_VERSION = 1;
export const TINYASR_MODEL_STORE = 'models';
export const TINYASR_MODEL_STORAGE_VERSION = 1;

export type TinyasrModelStore = {
  has: () => Promise<boolean>;
  read: () => Promise<TinyasrModelBuffers | null>;
  write: (model: TinyasrModelBuffers) => Promise<void>;
  clear: () => Promise<void>;
};

type StoredMeta = {
  version: number;
  modelId: string;
  savedAt: number;
  bytes: number;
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
      TINYASR_MODEL_DB_NAME,
      TINYASR_MODEL_DB_VERSION,
    );
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TINYASR_MODEL_STORE)) {
        db.createObjectStore(TINYASR_MODEL_STORE);
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onblocked = () =>
      reject(new Error('TinyASR model database is blocked'));
    request.onerror = () =>
      reject(request.error ?? new Error('Could not open TinyASR model store'));
  });
}

/**
 * Browser IndexedDB store shared by the extension pages and the mobile
 * WebView (same origin per app). No Chrome API is used here.
 */
export function createIndexedDbTinyasrStore(
  factory: IDBFactory | undefined = globalThis.indexedDB,
): TinyasrModelStore {
  const requireFactory = (): IDBFactory => {
    if (factory === undefined) {
      throw new TinyasrModelError('unsupported');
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
      if (error instanceof TinyasrModelError) throw error;
      throw new TinyasrModelError(
        'storage',
        error instanceof Error ? error.message : undefined,
      );
    }
    try {
      const tx = db.transaction(TINYASR_MODEL_STORE, mode);
      const done = transactionDone(tx);
      const store = tx.objectStore(TINYASR_MODEL_STORE);
      const result = await run(store);
      await done;
      return result;
    } catch (error) {
      if (error instanceof TinyasrModelError) throw error;
      throw new TinyasrModelError(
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
    (value as StoredMeta).version === TINYASR_MODEL_STORAGE_VERSION &&
    (value as StoredMeta).modelId === TINYASR_MODEL_ID;

  return {
    has: async () => {
      const meta = await withStore('readonly', (store) =>
        requestResult(store.get('meta')),
      );
      return isMeta(meta);
    },

    read: async () => {
      const result = await withStore('readonly', (store) =>
        Promise.all([
          requestResult(store.get('meta')),
          requestResult(store.get('asr')),
          requestResult(store.get('vad')),
        ]),
      );
      const [meta, asr, vad] = result;
      if (!isMeta(meta) || !(asr instanceof ArrayBuffer)) {
        return null;
      }
      if (!(vad instanceof ArrayBuffer)) {
        return null;
      }
      return { asr, vad };
    },

    write: async (model) => {
      const meta: StoredMeta = {
        version: TINYASR_MODEL_STORAGE_VERSION,
        modelId: TINYASR_MODEL_ID,
        savedAt: Date.now(),
        bytes: model.asr.byteLength + model.vad.byteLength,
      };
      await withStore('readwrite', async (store) => {
        // In one transaction so a full disk never leaves a half-written model.
        store.put(model.asr, 'asr');
        store.put(model.vad, 'vad');
        store.put(meta, 'meta');
      });
    },

    clear: async () => {
      await withStore('readwrite', (store) => {
        store.clear();
      });
    },
  };
}

function abortError(): TinyasrModelError {
  return new TinyasrModelError('cancelled');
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
    throw new TinyasrModelError('unsupported');
  }
  const digest = await subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

async function fetchModelFile(
  file: TinyasrFileSpec,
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
    throw new TinyasrModelError(
      'network',
      error instanceof Error ? error.message : undefined,
    );
  }
  if (!response.ok) {
    throw new TinyasrModelError(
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
        throw new TinyasrModelError('checksum');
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
    if (error instanceof TinyasrModelError) throw error;
    if (signal?.aborted === true) throw abortError();
    throw new TinyasrModelError(
      'network',
      error instanceof Error ? error.message : undefined,
    );
  }

  checkAborted(signal);
  if (received !== file.bytes) {
    throw new TinyasrModelError('checksum');
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const digest = await sha256Hex(bytes.buffer, subtle);
  if (digest !== file.sha256) {
    throw new TinyasrModelError('checksum');
  }
  return bytes.buffer;
}

export type TinyasrModelDownloadDeps = {
  store: TinyasrModelStore;
  fetchImpl?: typeof fetch;
  /** Injectable only for tests; production uses the pinned metadata. */
  files?: readonly TinyasrFileSpec[];
  subtle?: SubtleCrypto;
  signal?: AbortSignal;
  /** Total compressed bytes received (both files). */
  onProgress?: (loadedBytes: number, totalBytes: number) => void;
};

/**
 * Download both pinned files, verify their exact byte length and SHA-256, then
 * store them in one write. Any mismatch/failure leaves the previous store
 * untouched (no partial model).
 */
export async function downloadTinyasrModel(
  deps: TinyasrModelDownloadDeps,
): Promise<void> {
  const files = deps.files ?? TINYASR_FILES;
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch?.bind(globalThis);
  if (fetchImpl === undefined) {
    throw new TinyasrModelError('network');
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
    buffers.set(file.id, buffer);
    deps.onProgress?.(completed, total);
  }

  const asr = buffers.get('asr');
  const vad = buffers.get('vad');
  if (asr === undefined || vad === undefined) {
    throw new TinyasrModelError('checksum');
  }
  checkAborted(deps.signal);
  try {
    await deps.store.write({ asr, vad });
  } catch (error) {
    if (error instanceof TinyasrModelError) throw error;
    throw new TinyasrModelError(
      'storage',
      error instanceof Error ? error.message : undefined,
    );
  }
}

export type TinyasrModelControllerDeps = {
  store: TinyasrModelStore;
  /** Extension requests optional host permission here, synchronously in the click. */
  ensurePermission?: () => Promise<boolean>;
  fetchImpl?: typeof fetch;
  subtle?: SubtleCrypto;
  /** Test seams. */
  files?: readonly TinyasrFileSpec[];
  downloadImpl?: typeof downloadTinyasrModel;
};

/**
 * One shared model state machine per app runtime. It never downloads on its
 * own: `probe` only reads local storage, and `download` starts only from an
 * explicit learner action (toggle/download button).
 */
export class TinyasrModelController {
  private snapshot: TinyasrModelSnapshot = INITIAL_TINYASR_MODEL_SNAPSHOT;
  private readonly listeners = new Set<() => void>();
  private probePromise: Promise<void> | null = null;
  private downloadPromise: Promise<void> | null = null;
  private abort: AbortController | null = null;
  private disposed = false;

  constructor(private readonly deps: TinyasrModelControllerDeps) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): TinyasrModelSnapshot => this.snapshot;

  private emit(next: TinyasrModelSnapshot): void {
    if (this.disposed) {
      return;
    }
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
        if (this.disposed || this.snapshot.status === 'downloading') {
          return;
        }
        this.emit({
          status: exists ? 'ready' : 'missing',
          progress: exists ? 1 : 0,
          error: null,
        });
      } catch (error) {
        if (this.disposed) {
          return;
        }
        const kind: TinyasrModelErrorKind =
          error instanceof TinyasrModelError ? error.kind : 'storage';
        this.emit({
          status: 'error',
          progress: 0,
          error: tinyasrModelErrorCopy(kind),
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

  /** Explicit learner action: request host permission (extension) + download. */
  download(): Promise<void> {
    if (this.disposed) {
      return Promise.resolve();
    }
    if (this.downloadPromise !== null) {
      return this.downloadPromise;
    }
    const controller = new AbortController();
    this.abort = controller;
    this.emit({ status: 'downloading', progress: 0, error: null });

    const run = async () => {
      const signal = controller.signal;
      try {
        if (this.deps.ensurePermission !== undefined) {
          let allowed = false;
          try {
            // Called synchronously in the user gesture; the extension must not
            // await anything before chrome.permissions.request.
            allowed = await this.deps.ensurePermission();
          } catch {
            allowed = false;
          }
          if (this.disposed || signal.aborted) {
            return;
          }
          if (!allowed) {
            throw new TinyasrModelError('permission');
          }
        }

        const download =
          this.deps.downloadImpl ?? downloadTinyasrModel;
        let lastStep = -1;
        await download({
          store: this.deps.store,
          fetchImpl: this.deps.fetchImpl,
          subtle: this.deps.subtle,
          files: this.deps.files,
          signal,
          onProgress: (loaded, total) => {
            if (this.disposed || signal.aborted || total <= 0) {
              return;
            }
            const progress = Math.max(0, Math.min(1, loaded / total));
            const step = Math.round(progress * 100);
            if (step !== lastStep) {
              lastStep = step;
              this.emit({ status: 'downloading', progress, error: null });
            }
          },
        });
        if (this.disposed || signal.aborted) {
          return;
        }
        this.emit({ status: 'ready', progress: 1, error: null });
      } catch (error) {
        if (this.disposed || signal.aborted) {
          return;
        }
        const kind: TinyasrModelErrorKind =
          error instanceof TinyasrModelError ? error.kind : 'network';
        if (kind === 'cancelled') {
          this.emit({ status: 'missing', progress: 0, error: null });
          return;
        }
        this.emit({
          status: 'error',
          progress: 0,
          error: tinyasrModelErrorCopy(kind),
        });
      } finally {
        if (this.abort === controller) {
          this.downloadPromise = null;
          this.abort = null;
        }
      }
    };

    const promise = run();
    this.downloadPromise = promise;
    return promise;
  }

  /** Remove the cached model; callers also turn TinyASR off. */
  async remove(): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.abort?.abort();
    this.abort = null;
    this.downloadPromise = null;
    try {
      await this.deps.store.clear();
      if (!this.disposed) {
        this.emit({ status: 'missing', progress: 0, error: null });
      }
    } catch (error) {
      if (this.disposed) {
        return;
      }
      const kind: TinyasrModelErrorKind =
        error instanceof TinyasrModelError ? error.kind : 'storage';
      this.emit({
        status: 'error',
        progress: 0,
        error: tinyasrModelErrorCopy(kind),
      });
    }
  }

  /** Abort any in-flight download and stop notifying (hook/app unmount). */
  dispose(): void {
    this.disposed = true;
    this.abort?.abort();
    this.abort = null;
    this.downloadPromise = null;
    this.listeners.clear();
  }
}
