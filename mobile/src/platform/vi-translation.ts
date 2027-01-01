/**
 * Vietnamese caption track for mobile (#181, spec §8.2 bước 6 / Appendix
 * B): the whole VI track (native VI track first when the learner asks,
 * then YouTube `tlang=vi`) fetched through the shared
 * `fetchAndroidTranscript` over the native HTTP bridge, cached under
 * `mobile:vi:<videoId>` for 7 days. One automatic retry on transient
 * failures, mirroring the extension (`shouldRetryYouTubeTranslation`).
 * EN transcript and progress are never touched by a VI failure.
 */
import {
  TRANSCRIPT_FETCH_TIMEOUT_MS,
  fetchAndroidTranscript,
} from '@riff/lib/background-transcript';
import type { Segment, TranscriptFailureReason } from '@riff/lib/messages';
import {
  TRANSCRIPT_TTL_MS,
  type StorageAreaLike,
} from '@riff/lib/storage';
import { shouldRetryYouTubeTranslation } from '@riff/lib/translation';
import { PARSER_VERSION } from '@riff/lib/youtube';

import { nativeFetch } from './native-http';
import { mobileStorageArea } from './storage';

export const VI_CACHE_PREFIX = 'mobile:vi:';
/** Appendix B: the VI track cache lives 7 days, like EN transcripts. */
export const VI_CACHE_TTL_MS = TRANSCRIPT_TTL_MS;

export function viCacheKey(videoId: string): string {
  return `${VI_CACHE_PREFIX}${videoId}`;
}

export type ViCacheRecord = {
  version: 1;
  /** Lines cut by another parser version are refetched. */
  parserVersion: number;
  fetchedAt: number;
  /** The preference the track was fetched with; a change refetches. */
  preferNativeVi: boolean;
  /** `true` = YouTube `tlang=vi` machine translation, `false` = native VI. */
  translated: boolean;
  segments: Segment[];
};

function isSegmentLike(value: unknown): value is Segment {
  if (typeof value !== 'object' || value === null) return false;
  const segment = value as Record<string, unknown>;
  return (
    typeof segment.startMs === 'number' &&
    Number.isFinite(segment.startMs) &&
    typeof segment.endMs === 'number' &&
    Number.isFinite(segment.endMs) &&
    typeof segment.text === 'string'
  );
}

/**
 * Validate a stored record for use: right version, fetched with the
 * current preference, inside the 7-day TTL, with at least one cue.
 * Anything else (missing/corrupt/stale) is a cache miss.
 */
export function parseViCacheRecord(
  value: unknown,
  input: { preferNativeVi: boolean; now: number },
): ViCacheRecord | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  if (record.version !== 1) return null;
  if (record.parserVersion !== PARSER_VERSION) return null;
  if (
    typeof record.fetchedAt !== 'number' ||
    !Number.isFinite(record.fetchedAt)
  ) {
    return null;
  }
  if (input.now - record.fetchedAt >= VI_CACHE_TTL_MS) return null;
  if (record.preferNativeVi !== input.preferNativeVi) return null;
  if (typeof record.translated !== 'boolean') return null;
  if (!Array.isArray(record.segments) || record.segments.length === 0) {
    return null;
  }
  const segments: Segment[] = [];
  for (const segment of record.segments) {
    if (!isSegmentLike(segment)) return null;
    segments.push({
      id:
        typeof segment.id === 'string' && segment.id.length > 0
          ? segment.id
          : `seg_${segment.startMs}`,
      startMs: segment.startMs,
      endMs: segment.endMs,
      text: segment.text,
    });
  }
  return {
    version: 1,
    parserVersion: PARSER_VERSION,
    fetchedAt: record.fetchedAt,
    preferNativeVi: input.preferNativeVi,
    translated: record.translated,
    segments,
  };
}

export function viCacheKeysToClear(keys: Iterable<string>): string[] {
  return [...keys].filter((key) => key.startsWith(VI_CACHE_PREFIX));
}

export type ViTrackLoad =
  | { ok: true; record: ViCacheRecord; cached: boolean }
  | { ok: false; reason: TranscriptFailureReason };

export type ViTrackDeps = {
  fetchImpl?: typeof fetch;
  fetchTranscript?: typeof fetchAndroidTranscript;
  readRecord?: (videoId: string) => Promise<unknown>;
  writeRecord?: (videoId: string, record: ViCacheRecord) => Promise<void>;
  now?: () => number;
};

const defaultReadRecord = async (videoId: string): Promise<unknown> => {
  const stored = await mobileStorageArea.get([viCacheKey(videoId)]);
  return stored[viCacheKey(videoId)];
};

const defaultWriteRecord = async (
  videoId: string,
  record: ViCacheRecord,
): Promise<void> => {
  await mobileStorageArea.set({ [viCacheKey(videoId)]: record });
};

export async function loadViTrack(
  videoId: string,
  preferNativeVi: boolean,
  deps: ViTrackDeps = {},
): Promise<ViTrackLoad> {
  const now = deps.now ?? Date.now;

  try {
    const cached = parseViCacheRecord(await (deps.readRecord ?? defaultReadRecord)(videoId), {
      preferNativeVi,
      now: now(),
    });
    if (cached !== null) return { ok: true, record: cached, cached: true };
  } catch {
    // A cache read failure is a miss; the network path still runs.
  }

  const fetchTranscript = deps.fetchTranscript ?? fetchAndroidTranscript;
  const fetchOptions = {
    fetch: deps.fetchImpl ?? nativeFetch,
    timeoutMs: TRANSCRIPT_FETCH_TIMEOUT_MS,
    translateTo: 'vi' as const,
    preferNativeVi,
  };

  // One automatic retry on transient empty/transport failures, then the
  // reason surfaces as a hint — the EN transcript is unaffected either way.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const result = await fetchTranscript(videoId, fetchOptions).catch(() => ({
      ok: false as const,
      reason: 'fetch-failed' as const,
    }));
    if (!result.ok) {
      if (attempt === 0 && shouldRetryYouTubeTranslation(result.reason)) {
        continue;
      }
      return result;
    }
    if (result.segments.length === 0) {
      if (attempt === 0) continue;
      return { ok: false, reason: 'empty-track' };
    }
    const record: ViCacheRecord = {
      version: 1,
      parserVersion: PARSER_VERSION,
      fetchedAt: now(),
      preferNativeVi,
      translated: result.translated ?? false,
      segments: result.segments,
    };
    try {
      await (deps.writeRecord ?? defaultWriteRecord)(videoId, record);
    } catch {
      // A cache write failure must not discard a usable VI track.
    }
    return { ok: true, record, cached: false };
  }
  return { ok: false, reason: 'fetch-failed' };
}

/** Settings → Hiển thị → Bản dịch "Xoá cache bản dịch": every `mobile:vi:*` record. */
export async function clearViTranslationCaches(
  area: StorageAreaLike = mobileStorageArea,
): Promise<void> {
  const keys = viCacheKeysToClear(Object.keys(await area.get()));
  if (keys.length > 0) await area.remove(keys);
}

/** Dịch sheet: drop only this video's cached VI track (next load refetches). */
export async function clearViTranslationCacheForVideo(
  area: StorageAreaLike,
  videoId: string,
): Promise<void> {
  await area.remove([viCacheKey(videoId)]);
}
