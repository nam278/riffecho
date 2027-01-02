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
  clampExternalSubtitleOffset,
  externalSubtitlePageKey,
  type ExternalSubtitleTrack,
} from './external-subtitle';

export const EXTERNAL_SUBTITLE_SAVED_VERSION = 1 as const;
/** Oldest pages are evicted above this many saved pages. */
export const EXTERNAL_SUBTITLE_SAVED_MAX_PAGES = 20;
export const EXTERNAL_SUBTITLE_SAVED_MAX_CUES = 5_000;
/** Serialized UTF-8 size cap for one saved page record. */
export const EXTERNAL_SUBTITLE_SAVED_MAX_RECORD_BYTES = 1_500_000;
/** Total serialized size cap across every saved page (LRU-evicted). */
export const EXTERNAL_SUBTITLE_SAVED_MAX_TOTAL_BYTES = 12_000_000;
export const EXTERNAL_SUBTITLE_SAVE_DEBOUNCE_MS = 400;
export const EXTERNAL_SUBTITLE_SAVED_MAX_NAME_LENGTH = 300;

export type ExternalSubtitleSavedRecord = {
  version: typeof EXTERNAL_SUBTITLE_SAVED_VERSION;
  pageKey: string;
  primary: ExternalSubtitleTrack;
  /** Optional second line (song sub); absent on pre-#284 records. */
  secondary?: ExternalSubtitleTrack;
  offsetSeconds: number;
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
  const record: ExternalSubtitleSavedRecord = {
    version: EXTERNAL_SUBTITLE_SAVED_VERSION,
    pageKey,
    primary: parsed.data.primary,
    ...(secondary === null ? {} : { secondary }),
    offsetSeconds: clampExternalSubtitleOffset(parsed.data.offsetSeconds),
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
    typeof value.offsetSeconds !== 'number'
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
    return (
      value.record === null ||
      parseExternalSubtitleSavedRecord(value.record) !== null
    );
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
