/**
 * Background message handlers for saved external subtitles (v1.50, #283; #291).
 *
 * The extension-owned IndexedDB lives in the background; content scripts ask
 * it to load/save/delete and Settings ask it to clear the whole store. Every
 * record is validated and normalized here, corrupt records are treated as
 * absent, and LRU eviction keeps the store within its page/byte caps. Loads
 * also migrate records saved under the pre-#291 page key (query param order /
 * tracking tokens) to the stable normalized key. Store mutations are
 * serialized so concurrent saves never race on listMeta + put/eviction. Store
 * failures map to a short `unavailable` response so the content script keeps
 * showing the current subtitle.
 */

import { externalSubtitlePageKey } from '@/lib/external-subtitle';
import {
  createExternalSubtitleSavedRecord,
  externalSubtitleSavedRecordBytes,
  matchingExternalSubtitleSavedPageKeys,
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

/** Pre-#289 records carry one offset only; the secondary offset defaults to 0. */
function lacksSecondaryOffsetField(raw: unknown): boolean {
  return (
    raw !== null &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    !('secondaryOffsetSeconds' in raw)
  );
}

export function createExternalSubtitleSavedHandlers(
  store: ExternalSubtitleSavedStore,
  options: { now?: () => number } = {},
): ExternalSubtitleSavedHandlers {
  const now = options.now ?? Date.now;

  // All store work (including a load's legacy scan + re-key) runs one task at
  // a time so listMeta + put/eviction cannot interleave between two saves.
  let chain: Promise<void> = Promise.resolve();
  const serialize = <T>(task: () => Promise<T>): Promise<T> => {
    const result = chain.then(task, task);
    chain = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };

  const resolveLegacyRecord = async (
    normalized: string,
  ): Promise<{
    record: ExternalSubtitleSavedRecord;
    legacyKeys: string[];
  } | null> => {
    const meta = await store.listMeta();
    const storedKeys = meta
      .map((entry) => entry.pageKey)
      .filter((key): key is string => typeof key === 'string');
    const candidates = matchingExternalSubtitleSavedPageKeys(
      storedKeys,
      normalized,
    ).filter((key) => key !== normalized);
    let best: { sourceKey: string; record: ExternalSubtitleSavedRecord } | null =
      null;
    for (const sourceKey of candidates) {
      let raw: unknown | null;
      try {
        raw = await store.get(sourceKey);
      } catch {
        continue;
      }
      if (raw === null || raw === undefined) {
        continue;
      }
      const record = parseExternalSubtitleSavedRecord(raw);
      if (record === null || record.pageKey !== normalized) {
        continue;
      }
      if (
        best === null ||
        record.updatedAt > best.record.updatedAt ||
        (record.updatedAt === best.record.updatedAt &&
          sourceKey.localeCompare(best.sourceKey) < 0)
      ) {
        best = { sourceKey, record };
      }
    }
    if (best === null) {
      return null;
    }
    return { record: best.record, legacyKeys: candidates };
  };

  const tryRekeyLegacy = async (
    normalized: string,
    legacyKeys: readonly string[],
    record: ExternalSubtitleSavedRecord,
  ): Promise<ExternalSubtitleSavedRecord> => {
    const rekeyed: ExternalSubtitleSavedRecord = {
      ...record,
      pageKey: normalized,
    };
    const meta: ExternalSubtitleSavedMeta = {
      pageKey: normalized,
      updatedAt: rekeyed.updatedAt,
      bytes: externalSubtitleSavedRecordBytes(rekeyed),
    };
    try {
      await store.put(rekeyed, meta, legacyKeys);
    } catch {
      // Re-keying is best-effort: the loaded record is still usable.
    }
    return rekeyed;
  };

  const loadRecord = async (
    normalized: string,
  ): Promise<ExternalSubtitleSavedLoadResponse> => {
    const raw = await store.get(normalized);
    if (raw !== null && raw !== undefined) {
      const record = parseExternalSubtitleSavedRecord(raw);
      if (record === null || record.pageKey !== normalized) {
        try {
          await store.remove(normalized);
        } catch {
          // A failed cleanup still treats the corrupt record as absent.
        }
        return { ok: true, record: null };
      }
      if (lacksSecondaryOffsetField(raw)) {
        // Best-effort migration of pre-#289 records to the two-offset shape;
        // the loaded record is usable even if the write fails.
        try {
          await store.put(
            record,
            {
              pageKey: normalized,
              updatedAt: record.updatedAt,
              bytes: externalSubtitleSavedRecordBytes(record),
            },
            [],
          );
        } catch {
          // Ignore: the parsed record still returns with secondary offset 0.
        }
      }
      return { ok: true, record };
    }
    const legacy = await resolveLegacyRecord(normalized);
    if (legacy === null) {
      return { ok: true, record: null };
    }
    const rekeyed = await tryRekeyLegacy(
      normalized,
      legacy.legacyKeys,
      legacy.record,
    );
    return { ok: true, record: rekeyed };
  };

  const removeRecord = async (normalized: string): Promise<void> => {
    await store.remove(normalized);
    const meta = await store.listMeta();
    const storedKeys = meta
      .map((entry) => entry.pageKey)
      .filter((key): key is string => typeof key === 'string');
    const legacyKeys = matchingExternalSubtitleSavedPageKeys(
      storedKeys,
      normalized,
    ).filter((key) => key !== normalized);
    for (const key of legacyKeys) {
      await store.remove(key);
    }
  };

  return {
    load(pageKey) {
      return serialize(async (): Promise<ExternalSubtitleSavedLoadResponse> => {
        const normalized = normalizePageKey(pageKey);
        if (normalized === null) {
          return { ok: false, error: 'invalid' };
        }
        try {
          return await loadRecord(normalized);
        } catch {
          return { ok: false, error: 'unavailable' };
        }
      });
    },

    save(request) {
      return serialize(async (): Promise<ExternalSubtitleSavedSaveResponse> => {
        const created = createExternalSubtitleSavedRecord(
          {
            pageKey: request.pageKey,
            primary: request.primary,
            secondary: request.secondary ?? null,
            offsetSeconds: request.offsetSeconds,
            secondaryOffsetSeconds: request.secondaryOffsetSeconds,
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
      });
    },

    remove(pageKey) {
      return serialize(async (): Promise<ExternalSubtitleSavedDeleteResponse> => {
        const normalized = normalizePageKey(pageKey);
        if (normalized === null) {
          return { ok: false, error: 'invalid' };
        }
        try {
          await removeRecord(normalized);
          return { ok: true };
        } catch {
          return { ok: false, error: 'unavailable' };
        }
      });
    },

    clear() {
      return serialize(async (): Promise<ExternalSubtitleSavedClearResponse> => {
        try {
          await store.clear();
          return { ok: true };
        } catch {
          return { ok: false, error: 'unavailable' };
        }
      });
    },
  };
}
