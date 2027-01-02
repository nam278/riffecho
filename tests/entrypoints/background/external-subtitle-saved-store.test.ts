/**
 * IndexedDB store wrapper (#291): a failed request that also aborts its
 * transaction surfaces the request error and never leaves the transaction
 * rejection unhandled.
 */
import { describe, expect, it } from 'vitest';

import { createIndexedDbExternalSubtitleSavedStore } from '@/entrypoints/background/external-subtitle-saved-store';

function failingFactory(): IDBFactory {
  const requestError = new Error('IndexedDB request failed');
  const txError = new Error('IndexedDB transaction aborted');
  const factory = {
    open() {
      const openRequest: Record<string, unknown> = {};
      queueMicrotask(() => {
        const tx = {
          error: txError,
          oncomplete: null as null | (() => void),
          onerror: null as null | (() => void),
          onabort: null as null | (() => void),
          objectStore() {
            return {
              get() {
                const request: Record<string, unknown> = {};
                queueMicrotask(() => {
                  request.error = requestError;
                  (request.onerror as (() => void) | undefined)?.();
                  // The abort lands after the request rejection is handled,
                  // like a real IDB transaction abort.
                  setTimeout(() => {
                    (tx.onerror as (() => void) | undefined)?.();
                  }, 0);
                });
                return request;
              },
            };
          },
        };
        const db = {
          onversionchange: null as null | (() => void),
          close: () => {},
          transaction: () => tx,
        };
        openRequest.result = db;
        (openRequest.onsuccess as (() => void) | undefined)?.();
      });
      return openRequest;
    },
  };
  return factory as unknown as IDBFactory;
}

describe('createIndexedDbExternalSubtitleSavedStore', () => {
  it('rejects with the request error and handles the later transaction abort', async () => {
    const store = createIndexedDbExternalSubtitleSavedStore(failingFactory());
    await expect(store.get('https://films.example/watch/1')).rejects.toThrow(
      'IndexedDB request failed',
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(true).toBe(true);
  });
});
