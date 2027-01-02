/**
 * Background message handlers for saved external subtitles (v1.50, #283).
 *
 * The extension-owned IndexedDB lives in the background; content scripts ask
 * it to load/save/delete and Settings ask it to clear the whole store. Every
 * record is validated and normalized here, corrupt records are treated as
 * absent, and LRU eviction keeps the store within its page/byte caps. Store
 * failures map to a short `unavailable` response so the content script keeps
 * showing the current subtitle.
 */

import { externalSubtitlePageKey } from '@/lib/external-subtitle';
import {
  createExternalSubtitleSavedRecord,
  externalSubtitleSavedRecordBytes,
  parseExternalSubtitleSavedRecord,
  planExternalSubtitleSavedEvictions,
  type ExternalSubtitleSavedClearResponse,
  type ExternalSubtitleSavedDeleteResponse,
  type ExternalSubtitleSavedLoadResponse,
  type ExternalSubtitleSavedMeta,
  type ExternalSubtitleSavedRecord,
  type ExternalSubtitleSavedSaveRequest,
  type ExternalSubtitleSavedSaveResponse,
} from '@/lib/external-subtitle-saved';

export type ExternalSubtitleSavedStore = {
  get: (pageKey: string) => Promise<unknown | null>;
  listMeta: () => Promise<ExternalSubtitleSavedMeta[]>;
  put: (
    record: ExternalSubtitleSavedRecord,
    meta: ExternalSubtitleSavedMeta,
    evict: readonly string[],
  ) => Promise<void>;
  remove: (pageKey: string) => Promise<void>;
  clear: () => Promise<void>;
};

export type ExternalSubtitleSavedHandlers = {
  load: (pageKey: string) => Promise<ExternalSubtitleSavedLoadResponse>;
  save: (
    request: ExternalSubtitleSavedSaveRequest,
  ) => Promise<ExternalSubtitleSavedSaveResponse>;
  remove: (pageKey: string) => Promise<ExternalSubtitleSavedDeleteResponse>;
  clear: () => Promise<ExternalSubtitleSavedClearResponse>;
};

function normalizePageKey(pageKey: string): string | null {
  return externalSubtitlePageKey(pageKey);
}

export function createExternalSubtitleSavedHandlers(
  store: ExternalSubtitleSavedStore,
  options: { now?: () => number } = {},
): ExternalSubtitleSavedHandlers {
  const now = options.now ?? Date.now;

  return {
    async load(pageKey) {
      const normalized = normalizePageKey(pageKey);
      if (normalized === null) {
        return { ok: false, error: 'invalid' };
      }
      try {
        const raw = await store.get(normalized);
        if (raw === null || raw === undefined) {
          return { ok: true, record: null };
        }
        const record = parseExternalSubtitleSavedRecord(raw);
        if (record === null || record.pageKey !== normalized) {
          try {
            await store.remove(normalized);
          } catch {
            // A failed cleanup still treats the corrupt record as absent.
          }
          return { ok: true, record: null };
        }
        return { ok: true, record };
      } catch {
        return { ok: false, error: 'unavailable' };
      }
    },

    async save(request) {
      const created = createExternalSubtitleSavedRecord(
        {
          pageKey: request.pageKey,
          primary: request.primary,
          secondary: request.secondary ?? null,
          offsetSeconds: request.offsetSeconds,
        },
        now(),
      );
      if (!created.ok) {
        return { ok: false, error: created.error };
      }
      const record = created.record;
      const meta: ExternalSubtitleSavedMeta = {
        pageKey: record.pageKey,
        updatedAt: record.updatedAt,
        bytes: externalSubtitleSavedRecordBytes(record),
      };
      try {
        const existing = await store.listMeta();
        const evict = planExternalSubtitleSavedEvictions({
          existing,
          incoming: meta,
        });
        await store.put(record, meta, evict);
        return { ok: true };
      } catch {
        return { ok: false, error: 'unavailable' };
      }
    },

    async remove(pageKey) {
      const normalized = normalizePageKey(pageKey);
      if (normalized === null) {
        return { ok: false, error: 'invalid' };
      }
      try {
        await store.remove(normalized);
        return { ok: true };
      } catch {
        return { ok: false, error: 'unavailable' };
      }
    },

    async clear() {
      try {
        await store.clear();
        return { ok: true };
      } catch {
        return { ok: false, error: 'unavailable' };
      }
    },
  };
}
