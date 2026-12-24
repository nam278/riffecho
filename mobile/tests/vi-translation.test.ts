import { describe, expect, it, vi } from 'vitest';

import {
  clearViTranslationCacheForVideo,
  clearViTranslationCaches,
  loadViTrack,
  parseViCacheRecord,
  VI_CACHE_PREFIX,
  VI_CACHE_TTL_MS,
  viCacheKey,
  viCacheKeysToClear,
  type ViCacheRecord,
} from '@/platform/vi-translation';
import type { TranscriptResult } from '@riff/lib/messages';
import type { StorageAreaLike } from '@riff/lib/storage';
import { PARSER_VERSION } from '@riff/lib/youtube';

const NOW = 10 * VI_CACHE_TTL_MS;
const SEGMENTS = [{ id: 'seg_0', startMs: 0, endMs: 2_000, text: 'Xin chào' }];

function record(overrides: Partial<ViCacheRecord> = {}): ViCacheRecord {
  return {
    version: 1,
    parserVersion: PARSER_VERSION,
    fetchedAt: NOW - 1_000,
    preferNativeVi: true,
    translated: false,
    segments: SEGMENTS,
    ...overrides,
  };
}

const okResult: TranscriptResult = {
  ok: true,
  videoId: 'abc',
  title: 'Video',
  channel: 'Channel',
  durationMs: 60_000,
  thumbnailUrl: 'https://example.com/thumb.jpg',
  track: 'manual',
  lang: 'vi',
  translated: false,
  format: 'srv3',
  segments: SEGMENTS,
  parserVersion: PARSER_VERSION,
};

function fakeArea(entries: Record<string, unknown>): StorageAreaLike & {
  data: Record<string, unknown>;
} {
  const data = { ...entries };
  return {
    data,
    get: async () => ({ ...data }),
    set: async (items) => {
      Object.assign(data, items);
    },
    remove: async (keys) => {
      for (const key of keys) delete data[key];
    },
  };
}

describe('vi cache keys', () => {
  it('uses the mobile:vi:<id> prefix from Appendix B', () => {
    expect(viCacheKey('abc')).toBe('mobile:vi:abc');
    expect(VI_CACHE_PREFIX).toBe('mobile:vi:');
  });

  it('selects only VI keys for clearing', () => {
    expect(
      viCacheKeysToClear(['mobile:vi:a', 'index', 'mobile:vi:b', 'video:a']),
    ).toEqual(['mobile:vi:a', 'mobile:vi:b']);
    expect(viCacheKeysToClear([])).toEqual([]);
  });
});

describe('parseViCacheRecord', () => {
  it('accepts a fresh record fetched with the same preference', () => {
    expect(
      parseViCacheRecord(record(), { preferNativeVi: true, now: NOW }),
    ).toEqual(record());
  });

  it('rejects stale, preference-mismatched and malformed records', () => {
    expect(
      parseViCacheRecord(record({ fetchedAt: NOW - VI_CACHE_TTL_MS }), {
        preferNativeVi: true,
        now: NOW,
      }),
    ).toBeNull();
    expect(
      parseViCacheRecord(record({ preferNativeVi: false }), {
        preferNativeVi: true,
        now: NOW,
      }),
    ).toBeNull();
    expect(parseViCacheRecord(null, { preferNativeVi: true, now: NOW })).toBeNull();
    expect(
      parseViCacheRecord({ version: 2 }, { preferNativeVi: true, now: NOW }),
    ).toBeNull();
    expect(
      parseViCacheRecord(record({ segments: [] }), {
        preferNativeVi: true,
        now: NOW,
      }),
    ).toBeNull();
  });

  it('rejects a track cached by an older parser', () => {
    const { parserVersion: _dropped, ...older } = record();
    expect(
      parseViCacheRecord(older, { preferNativeVi: true, now: NOW }),
    ).toBeNull();
  });

  it('defaults missing cue ids from startMs', () => {
    const parsed = parseViCacheRecord(
      record({
        segments: [{ startMs: 5, endMs: 9, text: 'x' }] as never,
      }),
      { preferNativeVi: true, now: NOW },
    );
    expect(parsed?.segments[0]?.id).toBe('seg_5');
  });
});

describe('loadViTrack', () => {
  it('returns a fresh cache record without fetching', async () => {
    const fetchTranscript = vi.fn();
    const load = await loadViTrack('abc', true, {
      fetchTranscript,
      readRecord: async () => record(),
      now: () => NOW,
    });
    expect(load.ok).toBe(true);
    if (!load.ok) return;
    expect(load.cached).toBe(true);
    expect(load.record.translated).toBe(false);
    expect(fetchTranscript).not.toHaveBeenCalled();
  });

  it('fetches native VI → tlang via the shared transcript fn and writes cache', async () => {
    const fetchTranscript = vi.fn().mockResolvedValue(okResult);
    const writeRecord = vi.fn().mockResolvedValue(undefined);

    const load = await loadViTrack('abc', true, {
      fetchTranscript,
      readRecord: async () => null,
      writeRecord,
      now: () => NOW,
    });

    expect(load.ok).toBe(true);
    expect(fetchTranscript).toHaveBeenCalledWith('abc', {
      fetch: expect.any(Function),
      timeoutMs: expect.any(Number),
      translateTo: 'vi',
      preferNativeVi: true,
    });
    expect(writeRecord).toHaveBeenCalledWith(
      'abc',
      expect.objectContaining({
        version: 1,
        fetchedAt: NOW,
        preferNativeVi: true,
        translated: false,
      }),
    );
  });

  it('retries once on a transient empty track, then succeeds', async () => {
    const fetchTranscript = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, reason: 'empty-track' })
      .mockResolvedValueOnce({ ...okResult, translated: true });
    const load = await loadViTrack('abc', false, {
      fetchTranscript,
      readRecord: async () => null,
      now: () => NOW,
    });
    expect(load.ok).toBe(true);
    if (!load.ok) return;
    expect(load.record.translated).toBe(true);
    expect(fetchTranscript).toHaveBeenCalledTimes(2);
  });

  it('does not retry a definitive failure and passes the reason through', async () => {
    const fetchTranscript = vi
      .fn()
      .mockResolvedValue({ ok: false, reason: 'not-translatable' });
    const load = await loadViTrack('abc', true, {
      fetchTranscript,
      readRecord: async () => null,
      now: () => NOW,
    });
    expect(load).toEqual({ ok: false, reason: 'not-translatable' });
    expect(fetchTranscript).toHaveBeenCalledTimes(1);
  });

  it('treats an ok result with no cues as empty-track failure', async () => {
    const fetchTranscript = vi
      .fn()
      .mockResolvedValue({ ...okResult, segments: [] });
    const load = await loadViTrack('abc', true, {
      fetchTranscript,
      readRecord: async () => null,
      now: () => NOW,
    });
    expect(load).toEqual({ ok: false, reason: 'empty-track' });
    expect(fetchTranscript).toHaveBeenCalledTimes(2);
  });

  it('keeps the track usable when the cache write fails', async () => {
    const fetchTranscript = vi.fn().mockResolvedValue(okResult);
    const load = await loadViTrack('abc', true, {
      fetchTranscript,
      readRecord: async () => null,
      writeRecord: async () => {
        throw new Error('quota exceeded');
      },
      now: () => NOW,
    });
    expect(load.ok).toBe(true);
  });

  it('maps a throwing fetch to fetch-failed after one retry', async () => {
    const fetchTranscript = vi.fn().mockRejectedValue(new Error('boom'));
    const load = await loadViTrack('abc', true, {
      fetchTranscript,
      readRecord: async () => null,
      now: () => NOW,
    });
    expect(load).toEqual({ ok: false, reason: 'fetch-failed' });
    expect(fetchTranscript).toHaveBeenCalledTimes(2);
  });
});

describe('clearing caches', () => {
  it('clear-all removes only mobile:vi keys', async () => {
    const area = fakeArea({
      'mobile:vi:a': record(),
      'mobile:vi:b': record(),
      index: { videoIds: [] },
      'video:a': {},
    });
    await clearViTranslationCaches(area);
    expect(Object.keys(area.data).sort()).toEqual(['index', 'video:a']);
  });

  it('clear-for-video removes only that video key', async () => {
    const area = fakeArea({
      'mobile:vi:a': record(),
      'mobile:vi:b': record(),
    });
    await clearViTranslationCacheForVideo(area, 'a');
    expect(Object.keys(area.data)).toEqual(['mobile:vi:b']);
  });
});
