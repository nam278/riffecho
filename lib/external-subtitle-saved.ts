/**
 * Saved external subtitles per page (v1.50, #283).
 *
 * Pure, Chrome-free pieces: the saved-record shape and zod validation,
 * size/cue limits, LRU eviction planning, short error copy and the background
 * message contracts. The background owns the IndexedDB store; the content
 * script asks it to load/save/delete/clear through these messages. Corrupt
 * records are dropped and treated as absent; saving never uploads anything.
 */

import { z } from 'zod';

import {
  EXTERNAL_SUBTITLE_MAX_CUES,
  EXTERNAL_SUBTITLE_MAX_FILE_BYTES,
  clampExternalSubtitleOffset,
  externalSubtitlePageKey,
  type ExternalSubtitleTrack,
} from './external-subtitle';

export const EXTERNAL_SUBTITLE_SAVED_VERSION = 1 as const;
/** Oldest pages are evicted above this many saved pages. */
export const EXTERNAL_SUBTITLE_SAVED_MAX_PAGES = 20;
/** Aligned with the parser cue cap so every loadable file can be saved. */
export const EXTERNAL_SUBTITLE_SAVED_MAX_CUES = EXTERNAL_SUBTITLE_MAX_CUES;
/** Serialized UTF-8 size cap for one saved page record (aligned with the 5MB file cap). */
export const EXTERNAL_SUBTITLE_SAVED_MAX_RECORD_BYTES =
  EXTERNAL_SUBTITLE_MAX_FILE_BYTES;
/** Total serialized size cap across every saved page (LRU-evicted). */
export const EXTERNAL_SUBTITLE_SAVED_MAX_TOTAL_BYTES = 25_000_000;
export const EXTERNAL_SUBTITLE_SAVE_DEBOUNCE_MS = 400;
export const EXTERNAL_SUBTITLE_SAVED_MAX_NAME_LENGTH = 300;

/**
 * Backoff between saved-subtitle LOAD attempts while the MV3 worker wakes or
 * the store is briefly unavailable. The sum (14.5 s) covers a slow cold start
 * before giving up until the next visibility/pageshow/video event.
 */
export const EXTERNAL_SUBTITLE_SAVED_LOAD_RETRY_DELAYS_MS = [
  300, 600, 1_200, 2_400, 4_000, 6_000,
] as const;
export const EXTERNAL_SUBTITLE_SAVED_LOAD_RETRY_TOTAL_MS =
  EXTERNAL_SUBTITLE_SAVED_LOAD_RETRY_DELAYS_MS.reduce(
    (total, delay) => total + delay,
    0,
  );

/**
 * Delay before the next LOAD retry after `failures` consecutive failed
 * attempts (count includes the attempt that just failed). Returns `null` when
 * the timer backoff is exhausted; event triggers (visibility/pageshow/video)
 * still retry with a fresh schedule.
 */
export function nextExternalSubtitleSavedLoadRetryDelay(
  failures: number,
): number | null {
  if (!Number.isFinite(failures) || failures < 1) {
    return EXTERNAL_SUBTITLE_SAVED_LOAD_RETRY_DELAYS_MS[0];
  }
  return (
    EXTERNAL_SUBTITLE_SAVED_LOAD_RETRY_DELAYS_MS[Math.floor(failures) - 1] ??
    null
  );
}

export type ExternalSubtitleSavedRecord = {
  version: typeof EXTERNAL_SUBTITLE_SAVED_VERSION;
  pageKey: string;
  primary: ExternalSubtitleTrack;
  /** Optional second line (song sub); absent on pre-#284 records. */
  secondary?: ExternalSubtitleTrack;
  /** Primary-line offset; positive = shown later. */
  offsetSeconds: number;
  /** Secondary-track offset; 0 on pre-#289 records. */
  secondaryOffsetSeconds: number;
  updatedAt: number;
};

export type ExternalSubtitleSavedMeta = {
  pageKey: string;
  updatedAt: number;
  bytes: number;
};

export type ExternalSubtitleSaveErrorCode = 'invalid' | 'too-large';

export function externalSubtitleSaveErrorCopy(code: unknown): string {
  return code === 'too-large'
    ? 'Phụ đề quá lớn để lưu lại.'
    : 'Không lưu được phụ đề cho trang này.';
}

export function externalSubtitleDeleteErrorCopy(): string {
  return 'Không xoá được phụ đề đã lưu của trang này.';
}

const cueSchema = z
  .object({
    startMs: z.number().finite().nonnegative(),
    endMs: z.number().finite().positive(),
    text: z.string().min(1),
  })
  .refine((cue) => cue.endMs > cue.startMs);

const trackSchema = z.object({
  name: z.string().trim().min(1).max(EXTERNAL_SUBTITLE_SAVED_MAX_NAME_LENGTH),
  cues: z
    .array(cueSchema)
    .min(1)
    .max(EXTERNAL_SUBTITLE_SAVED_MAX_CUES),
});

const recordSchema = z.object({
  version: z.literal(EXTERNAL_SUBTITLE_SAVED_VERSION),
  pageKey: z.string().min(1),
  primary: trackSchema,
  secondary: trackSchema.nullable().optional(),
  offsetSeconds: z.number().finite(),
  /** Missing on pre-#289 records; normalized to 0 on read. */
  secondaryOffsetSeconds: z.number().finite().optional(),
  updatedAt: z.number().finite().nonnegative(),
});

/** Serialized UTF-8 byte size of a saved record. */
export function externalSubtitleSavedRecordBytes(
  record: ExternalSubtitleSavedRecord,
): number {
  return new TextEncoder().encode(JSON.stringify(record)).byteLength;
}

function normalizeSavedPageKey(value: unknown): string | null {
  return typeof value === 'string' ? externalSubtitlePageKey(value) : null;
}

/**
 * Stored keys (from `meta`) that normalize to the same stable page key as the
 * requested URL. Used to migrate pre-#291 records saved before query sorting
 * and tracking/token stripping: only the same normalized origin+pathname+
 * meaningful query matches, so pages sharing a path but differing by `?v=`/
 * `?ep=` never collide.
 */
export function matchingExternalSubtitleSavedPageKeys(
  storedKeys: readonly string[],
  requestedPageKey: string,
): string[] {
  const target = externalSubtitlePageKey(requestedPageKey);
  if (target === null) {
    return [];
  }
  const matches = new Set<string>();
  for (const key of storedKeys) {
    if (typeof key !== 'string' || key.length === 0) {
      continue;
    }
    if (externalSubtitlePageKey(key) === target) {
      matches.add(key);
    }
  }
  return [...matches];
}

/**
 * Validate and normalize a saved record read from storage. Returns `null` for
 * corrupt, wrong-version, invalid or oversized records so callers treat them
 * as absent.
 */
export function parseExternalSubtitleSavedRecord(
  value: unknown,
): ExternalSubtitleSavedRecord | null {
  const parsed = recordSchema.safeParse(value);
  if (!parsed.success) {
    return null;
  }
  const pageKey = normalizeSavedPageKey(parsed.data.pageKey);
  if (pageKey === null) {
    return null;
  }
  const secondary = parsed.data.secondary ?? null;
  const secondaryOffsetSeconds =
    parsed.data.secondaryOffsetSeconds === undefined
      ? 0
      : clampExternalSubtitleOffset(parsed.data.secondaryOffsetSeconds);
  const record: ExternalSubtitleSavedRecord = {
    version: EXTERNAL_SUBTITLE_SAVED_VERSION,
    pageKey,
    primary: parsed.data.primary,
    ...(secondary === null ? {} : { secondary }),
    offsetSeconds: clampExternalSubtitleOffset(parsed.data.offsetSeconds),
    secondaryOffsetSeconds,
    updatedAt: parsed.data.updatedAt,
  };
  if (
    externalSubtitleSavedRecordBytes(record) >
    EXTERNAL_SUBTITLE_SAVED_MAX_RECORD_BYTES
  ) {
    return null;
  }
  return record;
}

export type CreateExternalSubtitleSavedRecordResult =
  | { ok: true; record: ExternalSubtitleSavedRecord }
  | { ok: false; error: ExternalSubtitleSaveErrorCode };

function trackCuesOverflow(value: unknown): boolean {
  return (
    value !== null &&
    typeof value === 'object' &&
    Array.isArray((value as { cues?: unknown }).cues) &&
    (value as { cues: unknown[] }).cues.length > EXTERNAL_SUBTITLE_SAVED_MAX_CUES
  );
}

/**
 * Build a validated record from the save request fields. The page key is
 * normalized, the offset clamped/rounded and `updatedAt` stamped by the caller
 * (the background clock). Cue-count or byte overflow reports `too-large`.
 */
export function createExternalSubtitleSavedRecord(
  input: {
    pageKey: unknown;
    primary: unknown;
    secondary?: unknown;
    offsetSeconds: unknown;
    secondaryOffsetSeconds?: unknown;
  },
  updatedAt: number,
): CreateExternalSubtitleSavedRecordResult {
  const pageKey = normalizeSavedPageKey(input.pageKey);
  if (pageKey === null) {
    return { ok: false, error: 'invalid' };
  }
  if (
    typeof input.offsetSeconds !== 'number' ||
    !Number.isFinite(input.offsetSeconds) ||
    typeof updatedAt !== 'number' ||
    !Number.isFinite(updatedAt) ||
    updatedAt < 0
  ) {
    return { ok: false, error: 'invalid' };
  }
  let secondaryOffsetSeconds = 0;
  if (input.secondaryOffsetSeconds !== undefined) {
    if (
      typeof input.secondaryOffsetSeconds !== 'number' ||
      !Number.isFinite(input.secondaryOffsetSeconds)
    ) {
      return { ok: false, error: 'invalid' };
    }
    secondaryOffsetSeconds = input.secondaryOffsetSeconds;
  }
  if (trackCuesOverflow(input.primary) || trackCuesOverflow(input.secondary)) {
    return { ok: false, error: 'too-large' };
  }
  const primary = trackSchema.safeParse(input.primary);
  if (!primary.success) {
    return { ok: false, error: 'invalid' };
  }
  let secondary: ExternalSubtitleTrack | null = null;
  if (input.secondary !== undefined && input.secondary !== null) {
    const parsedSecondary = trackSchema.safeParse(input.secondary);
    if (!parsedSecondary.success) {
      return { ok: false, error: 'invalid' };
    }
    secondary = parsedSecondary.data;
  }
  const record: ExternalSubtitleSavedRecord = {
    version: EXTERNAL_SUBTITLE_SAVED_VERSION,
    pageKey,
    primary: primary.data,
    ...(secondary === null ? {} : { secondary }),
    offsetSeconds: clampExternalSubtitleOffset(input.offsetSeconds),
    secondaryOffsetSeconds: clampExternalSubtitleOffset(
      secondaryOffsetSeconds,
    ),
    updatedAt,
  };
  if (
    externalSubtitleSavedRecordBytes(record) >
    EXTERNAL_SUBTITLE_SAVED_MAX_RECORD_BYTES
  ) {
    return { ok: false, error: 'too-large' };
  }
  return { ok: true, record };
}

/**
 * Pick which existing page keys to evict so the incoming record plus the most
 * recently used others fit both the page-count and total-byte caps. The
 * incoming page always stays and is not double-counted when it already
 * existed. Pure: input is not mutated.
 */
export function planExternalSubtitleSavedEvictions(input: {
  existing: readonly ExternalSubtitleSavedMeta[];
  incoming: ExternalSubtitleSavedMeta;
  maxPages?: number;
  maxTotalBytes?: number;
}): string[] {
  const maxPages = Math.max(
    1,
    input.maxPages ?? EXTERNAL_SUBTITLE_SAVED_MAX_PAGES,
  );
  const maxTotalBytes =
    input.maxTotalBytes ?? EXTERNAL_SUBTITLE_SAVED_MAX_TOTAL_BYTES;

  const byKey = new Map<string, ExternalSubtitleSavedMeta>();
  for (const meta of input.existing) {
    if (
      meta.pageKey === input.incoming.pageKey ||
      typeof meta.pageKey !== 'string' ||
      meta.pageKey.length === 0 ||
      !Number.isFinite(meta.updatedAt) ||
      !Number.isFinite(meta.bytes) ||
      meta.bytes < 0
    ) {
      continue;
    }
    const current = byKey.get(meta.pageKey);
    if (current === undefined || meta.updatedAt > current.updatedAt) {
      byKey.set(meta.pageKey, meta);
    }
  }

  const ordered = [...byKey.values()].sort(
    (left, right) =>
      right.updatedAt - left.updatedAt ||
      left.pageKey.localeCompare(right.pageKey),
  );

  const evicted: string[] = [];
  let keptCount = 1;
  let keptBytes = Math.max(0, input.incoming.bytes);
  for (const meta of ordered) {
    if (keptCount + 1 <= maxPages && keptBytes + meta.bytes <= maxTotalBytes) {
      keptCount += 1;
      keptBytes += meta.bytes;
    } else {
      evicted.push(meta.pageKey);
    }
  }
  return evicted;
}

// ---------------------------------------------------------------------------
// Message contracts
// ---------------------------------------------------------------------------

export type ExternalSubtitleSavedLoadRequest = {
  type: 'LOAD_EXTERNAL_SUBTITLE_SAVED';
  pageKey: string;
};

export type ExternalSubtitleSavedSaveRequest = {
  type: 'SAVE_EXTERNAL_SUBTITLE_SAVED';
  pageKey: string;
  primary: ExternalSubtitleTrack;
  secondary?: ExternalSubtitleTrack | null;
  offsetSeconds: number;
  /** Optional for older content scripts; defaults to 0 in the record. */
  secondaryOffsetSeconds?: number;
};

export type ExternalSubtitleSavedDeleteRequest = {
  type: 'DELETE_EXTERNAL_SUBTITLE_SAVED';
  pageKey: string;
};

export type ExternalSubtitleSavedClearRequest = {
  type: 'CLEAR_EXTERNAL_SUBTITLE_SAVED';
};

export type ExternalSubtitleSavedLoadResponse =
  | { ok: true; record: ExternalSubtitleSavedRecord | null }
  | { ok: false; error: 'invalid' | 'unavailable' };

export type ExternalSubtitleSavedSaveResponse =
  | { ok: true }
  | { ok: false; error: ExternalSubtitleSaveErrorCode | 'unavailable' };

export type ExternalSubtitleSavedDeleteResponse =
  | { ok: true }
  | { ok: false; error: 'invalid' | 'unavailable' };

export type ExternalSubtitleSavedClearResponse =
  | { ok: true }
  | { ok: false; error: 'unavailable' };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isExternalSubtitleSavedLoadRequest(
  value: unknown,
): value is ExternalSubtitleSavedLoadRequest {
  return (
    isRecord(value) &&
    value.type === 'LOAD_EXTERNAL_SUBTITLE_SAVED' &&
    typeof value.pageKey === 'string'
  );
}

export function isExternalSubtitleSavedSaveRequest(
  value: unknown,
): value is ExternalSubtitleSavedSaveRequest {
  if (
    !isRecord(value) ||
    value.type !== 'SAVE_EXTERNAL_SUBTITLE_SAVED' ||
    typeof value.pageKey !== 'string' ||
    typeof value.offsetSeconds !== 'number' ||
    !Number.isFinite(value.offsetSeconds) ||
    (value.secondaryOffsetSeconds !== undefined &&
      (typeof value.secondaryOffsetSeconds !== 'number' ||
        !Number.isFinite(value.secondaryOffsetSeconds)))
  ) {
    return false;
  }
  const primary = value.primary;
  if (
    !isRecord(primary) ||
    typeof primary.name !== 'string' ||
    !Array.isArray(primary.cues)
  ) {
    return false;
  }
  const secondary = value.secondary;
  if (secondary === undefined || secondary === null) {
    return true;
  }
  return (
    isRecord(secondary) &&
    typeof secondary.name === 'string' &&
    Array.isArray(secondary.cues)
  );
}

export function isExternalSubtitleSavedDeleteRequest(
  value: unknown,
): value is ExternalSubtitleSavedDeleteRequest {
  return (
    isRecord(value) &&
    value.type === 'DELETE_EXTERNAL_SUBTITLE_SAVED' &&
    typeof value.pageKey === 'string'
  );
}

export function isExternalSubtitleSavedClearRequest(
  value: unknown,
): value is ExternalSubtitleSavedClearRequest {
  return isRecord(value) && value.type === 'CLEAR_EXTERNAL_SUBTITLE_SAVED';
}

export function isExternalSubtitleSavedLoadResponse(
  value: unknown,
): value is ExternalSubtitleSavedLoadResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    // Shape-only check here: the content script parses/validates the record
    // once with `parseExternalSubtitleSavedRecord` on receipt.
    return value.record === null || isRecord(value.record);
  }
  return (
    value.ok === false &&
    (value.error === 'invalid' || value.error === 'unavailable')
  );
}

export function isExternalSubtitleSavedSaveResponse(
  value: unknown,
): value is ExternalSubtitleSavedSaveResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    return true;
  }
  return (
    value.ok === false &&
    (value.error === 'invalid' ||
      value.error === 'too-large' ||
      value.error === 'unavailable')
  );
}

export function isExternalSubtitleSavedDeleteResponse(
  value: unknown,
): value is ExternalSubtitleSavedDeleteResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    return true;
  }
  return (
    value.ok === false &&
    (value.error === 'invalid' || value.error === 'unavailable')
  );
}

export function isExternalSubtitleSavedClearResponse(
  value: unknown,
): value is ExternalSubtitleSavedClearResponse {
  if (!isRecord(value)) {
    return false;
  }
  if (value.ok === true) {
    return true;
  }
  return value.ok === false && value.error === 'unavailable';
}
