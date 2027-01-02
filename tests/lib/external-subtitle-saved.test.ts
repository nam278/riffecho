import { describe, expect, it } from 'vitest';

import {
  EXTERNAL_SUBTITLE_MAX_CUES,
  EXTERNAL_SUBTITLE_MAX_FILE_BYTES,
  type ExternalSubtitleTrack,
} from '@/lib/external-subtitle';
import {
  EXTERNAL_SUBTITLE_SAVED_LOAD_RETRY_DELAYS_MS,
  EXTERNAL_SUBTITLE_SAVED_LOAD_RETRY_TOTAL_MS,
  EXTERNAL_SUBTITLE_SAVED_MAX_CUES,
  EXTERNAL_SUBTITLE_SAVED_MAX_PAGES,
  EXTERNAL_SUBTITLE_SAVED_MAX_RECORD_BYTES,
  EXTERNAL_SUBTITLE_SAVED_MAX_TOTAL_BYTES,
  EXTERNAL_SUBTITLE_SAVED_VERSION,
  createExternalSubtitleSavedRecord,
  externalSubtitleDeleteErrorCopy,
  externalSubtitleSaveErrorCopy,
  externalSubtitleSavedRecordBytes,
  isExternalSubtitleSavedClearRequest,
  isExternalSubtitleSavedDeleteRequest,
  isExternalSubtitleSavedLoadRequest,
  isExternalSubtitleSavedLoadResponse,
  isExternalSubtitleSavedSaveRequest,
  isExternalSubtitleSavedSaveResponse,
  matchingExternalSubtitleSavedPageKeys,
  nextExternalSubtitleSavedLoadRetryDelay,
  parseExternalSubtitleSavedRecord,
  planExternalSubtitleSavedEvictions,
  type ExternalSubtitleSavedMeta,
  type ExternalSubtitleSavedRecord,
} from '@/lib/external-subtitle-saved';

const OVER_RECORD_TEXT = 'x'.repeat(
  EXTERNAL_SUBTITLE_SAVED_MAX_RECORD_BYTES + 64,
);

function track(text = 'Hello'): ExternalSubtitleTrack {
  return {
    name: 'movie.srt',
    cues: [{ startMs: 1_000, endMs: 2_000, text }],
  };
}

function recordFixture(
  overrides: Partial<ExternalSubtitleSavedRecord> = {},
): ExternalSubtitleSavedRecord {
  return {
    version: EXTERNAL_SUBTITLE_SAVED_VERSION,
    pageKey: 'https://films.example/watch/1',
    primary: track(),
    offsetSeconds: 1.2,
    secondaryOffsetSeconds: 0,
    updatedAt: 1_000,
    ...overrides,
  };
}

describe('createExternalSubtitleSavedRecord', () => {
  it('normalizes the page key, clamps the offset and stamps the time', () => {
    const result = createExternalSubtitleSavedRecord(
      {
        pageKey: 'https://Films.Example/watch/1?ep=2#t=10',
        primary: { name: ' movie.srt ', cues: track().cues },
        offsetSeconds: 1.26,
      },
      5_000,
    );
    expect(result).toEqual({
      ok: true,
      record: {
        version: 1,
        pageKey: 'https://films.example/watch/1?ep=2',
        primary: { name: 'movie.srt', cues: track().cues },
        offsetSeconds: 1.3,
        secondaryOffsetSeconds: 0,
        updatedAt: 5_000,
      },
    });

    const clamped = createExternalSubtitleSavedRecord(
      {
        pageKey: 'https://films.example/watch/1',
        primary: track(),
        offsetSeconds: 99_999,
      },
      5_000,
    );
    expect(clamped.ok && clamped.record.offsetSeconds).toBe(3600);
  });

  it('stores the secondary offset clamped to 0.1 s steps and defaults it to 0', () => {
    const both = createExternalSubtitleSavedRecord(
      {
        pageKey: 'https://films.example/watch/1',
        primary: track(),
        offsetSeconds: -1.2,
        secondaryOffsetSeconds: 2.36,
      },
      5_000,
    );
    expect(both).toEqual({
      ok: true,
      record: {
        version: 1,
        pageKey: 'https://films.example/watch/1',
        primary: track(),
        offsetSeconds: -1.2,
        secondaryOffsetSeconds: 2.4,
        updatedAt: 5_000,
      },
    });
    const clamped = createExternalSubtitleSavedRecord(
      {
        pageKey: 'https://films.example/watch/1',
        primary: track(),
        offsetSeconds: 0,
        secondaryOffsetSeconds: -99_999,
      },
      5_000,
    );
    expect(clamped.ok && clamped.record.secondaryOffsetSeconds).toBe(-3600);

    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, '1', null]) {
      expect(
        createExternalSubtitleSavedRecord(
          {
            pageKey: 'https://films.example/watch/1',
            primary: track(),
            offsetSeconds: 0,
            secondaryOffsetSeconds: bad,
          },
          5_000,
        ),
      ).toEqual({ ok: false, error: 'invalid' });
    }
  });

  it('rejects bad input and oversized tracks distinctly', () => {
    const base = {
      pageKey: 'https://films.example/watch/1',
      primary: track(),
      offsetSeconds: 0,
    };
    expect(
      createExternalSubtitleSavedRecord({ ...base, pageKey: 'not a url' }, 1),
    ).toEqual({ ok: false, error: 'invalid' });
    expect(
      createExternalSubtitleSavedRecord(
        { ...base, primary: { name: 'x.srt', cues: [] } },
        1,
      ),
    ).toEqual({ ok: false, error: 'invalid' });
    expect(
      createExternalSubtitleSavedRecord(
        { ...base, offsetSeconds: Number.NaN },
        1,
      ),
    ).toEqual({ ok: false, error: 'invalid' });

    const manyCues = Array.from(
      { length: EXTERNAL_SUBTITLE_SAVED_MAX_CUES + 1 },
      (_, index) => ({
        startMs: index * 1_000,
        endMs: index * 1_000 + 500,
        text: 'x',
      }),
    );
    expect(
      createExternalSubtitleSavedRecord(
        { ...base, primary: { name: 'big.srt', cues: manyCues } },
        1,
      ),
    ).toEqual({ ok: false, error: 'too-large' });

    expect(
      createExternalSubtitleSavedRecord(
        { ...base, primary: track(OVER_RECORD_TEXT) },
        1,
      ),
    ).toEqual({ ok: false, error: 'too-large' });
  });

  it('aligns saved caps with the parser so big movie subtitles still save', () => {
    expect(EXTERNAL_SUBTITLE_SAVED_MAX_CUES).toBe(EXTERNAL_SUBTITLE_MAX_CUES);
    expect(EXTERNAL_SUBTITLE_SAVED_MAX_RECORD_BYTES).toBe(
      EXTERNAL_SUBTITLE_MAX_FILE_BYTES,
    );

    const fullMovieCues = Array.from(
      { length: EXTERNAL_SUBTITLE_MAX_CUES },
      (_, index) => ({
        startMs: index * 1_000,
        endMs: index * 1_000 + 900,
        text: 'line',
      }),
    );
    const saved = createExternalSubtitleSavedRecord(
      {
        pageKey: 'https://films.example/movie/full',
        primary: { name: 'full.srt', cues: fullMovieCues },
        offsetSeconds: 0,
      },
      1,
    );
    expect(saved.ok).toBe(true);

    // The record cap is per record, not per track: a 4MB record fits.
    const nearCap = createExternalSubtitleSavedRecord(
      {
        pageKey: 'https://films.example/movie/near-cap',
        primary: track('x'.repeat(EXTERNAL_SUBTITLE_SAVED_MAX_RECORD_BYTES - 4_000)),
        offsetSeconds: 0,
      },
      1,
    );
    expect(nearCap.ok).toBe(true);
  });
});

describe('parseExternalSubtitleSavedRecord', () => {
  it('round-trips a valid record and normalizes page key and both offsets', () => {
    const record = parseExternalSubtitleSavedRecord(
      recordFixture({
        pageKey: 'https://Films.Example/watch/1#frag',
        offsetSeconds: -12.34,
        secondaryOffsetSeconds: 3.47,
      }),
    );
    expect(record).toEqual(
      recordFixture({
        pageKey: 'https://films.example/watch/1',
        offsetSeconds: -12.3,
        secondaryOffsetSeconds: 3.5,
      }),
    );
    const clamped = parseExternalSubtitleSavedRecord(
      recordFixture({ secondaryOffsetSeconds: 99_999 }),
    );
    expect(clamped?.secondaryOffsetSeconds).toBe(3600);
  });

  it('treats legacy records without a secondary offset as primary offset + 0', () => {
    const legacy: Record<string, unknown> = { ...recordFixture() };
    delete legacy.secondaryOffsetSeconds;
    expect(parseExternalSubtitleSavedRecord(legacy)).toEqual(
      recordFixture({ secondaryOffsetSeconds: 0 }),
    );
  });

  it('drops corrupt or oversized records as absent', () => {
    const bad: unknown[] = [
      null,
      'nope',
      {},
      recordFixture({ version: 2 as 1 }),
      recordFixture({ pageKey: 'javascript:alert(1)' }),
      recordFixture({ offsetSeconds: Number.NaN }),
      recordFixture({
        secondaryOffsetSeconds: Number.NaN,
      }),
      recordFixture({
        secondaryOffsetSeconds: '1' as unknown as number,
      }),
      recordFixture({
        secondaryOffsetSeconds: null as unknown as number,
      }),
      recordFixture({ updatedAt: -1 }),
      recordFixture({
        primary: { name: '', cues: track().cues },
      }),
      recordFixture({
        primary: {
          name: 'movie.srt',
          cues: [{ startMs: 5, endMs: 5, text: 'zero' }],
        },
      }),
      recordFixture({
        primary: {
          name: 'movie.srt',
          cues: [{ startMs: 0, endMs: 10, text: '' }],
        },
      }),
      recordFixture({ primary: track(OVER_RECORD_TEXT) }),
    ];
    for (const value of bad) {
      expect(parseExternalSubtitleSavedRecord(value)).toBeNull();
    }
    expect(externalSubtitleSavedRecordBytes(recordFixture())).toBeGreaterThan(0);
    expect(parseExternalSubtitleSavedRecord(recordFixture())).not.toBeNull();
  });
});

describe('planExternalSubtitleSavedEvictions', () => {
  function meta(pageKey: string, updatedAt: number, bytes = 100): ExternalSubtitleSavedMeta {
    return { pageKey, updatedAt, bytes };
  }

  it('keeps the incoming page plus the newest others within the page cap', () => {
    const existing = [
      meta('https://a/1', 100),
      meta('https://a/2', 400),
      meta('https://a/3', 200),
      meta('https://a/4', 300),
    ];
    const evicted = planExternalSubtitleSavedEvictions({
      existing,
      incoming: meta('https://a/5', 500),
      maxPages: 3,
    });
    expect(evicted).toEqual(['https://a/3', 'https://a/1']);
  });

  it('evicts oldest entries until the total byte budget fits', () => {
    const existing = [
      meta('https://a/1', 100, 500),
      meta('https://a/2', 200, 400),
      meta('https://a/3', 300, 300),
    ];
    const evicted = planExternalSubtitleSavedEvictions({
      existing,
      incoming: meta('https://a/4', 400, 300),
      maxPages: 10,
      maxTotalBytes: 700,
    });
    expect(evicted).toEqual(['https://a/2', 'https://a/1']);
  });

  it('does not double-count the incoming page when it already existed', () => {
    const existing = [
      meta('https://a/1', 100),
      meta('https://a/2', 200),
    ];
    const evicted = planExternalSubtitleSavedEvictions({
      existing,
      incoming: meta('https://a/2', 300),
      maxPages: 2,
    });
    expect(evicted).toEqual([]);
  });

  it('uses the shipped defaults', () => {
    const existing = Array.from(
      { length: EXTERNAL_SUBTITLE_SAVED_MAX_PAGES },
      (_, index) => meta(`https://a/${index}`, index),
    );
    const evicted = planExternalSubtitleSavedEvictions({
      existing,
      incoming: meta('https://a/new', 10_000),
    });
    expect(evicted).toEqual(['https://a/0']);

    const huge = meta(
      'https://a/new',
      10_000,
      EXTERNAL_SUBTITLE_SAVED_MAX_TOTAL_BYTES + 1,
    );
    const evictedAll = planExternalSubtitleSavedEvictions({
      existing,
      incoming: huge,
    });
    expect(evictedAll).toHaveLength(EXTERNAL_SUBTITLE_SAVED_MAX_PAGES);
    expect(EXTERNAL_SUBTITLE_SAVED_MAX_RECORD_BYTES).toBeLessThan(
      EXTERNAL_SUBTITLE_SAVED_MAX_TOTAL_BYTES,
    );
  });
});

describe('external subtitle saved message contracts', () => {
  it('guards the four request types', () => {
    expect(
      isExternalSubtitleSavedLoadRequest({
        type: 'LOAD_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://a/1',
      }),
    ).toBe(true);
    expect(isExternalSubtitleSavedLoadRequest({ type: 'NOPE' })).toBe(false);

    expect(
      isExternalSubtitleSavedSaveRequest({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://a/1',
        primary: track(),
        offsetSeconds: 1,
        secondaryOffsetSeconds: -0.5,
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleSavedSaveRequest({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://a/1',
        primary: track(),
        offsetSeconds: 1,
        secondaryOffsetSeconds: '1',
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleSavedSaveRequest({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://a/1',
        primary: track(),
        offsetSeconds: 1,
        secondaryOffsetSeconds: Number.POSITIVE_INFINITY,
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleSavedSaveRequest({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://a/1',
        primary: track(),
        offsetSeconds: Number.NaN,
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleSavedSaveRequest({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://a/1',
        primary: { name: 'x' },
        offsetSeconds: 1,
      }),
    ).toBe(false);

    expect(
      isExternalSubtitleSavedDeleteRequest({
        type: 'DELETE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://a/1',
      }),
    ).toBe(true);
    expect(isExternalSubtitleSavedClearRequest({ type: 'CLEAR_EXTERNAL_SUBTITLE_SAVED' })).toBe(
      true,
    );
    expect(isExternalSubtitleSavedClearRequest({ type: 'CLEAR_OTHER' })).toBe(
      false,
    );
  });

  it('guards responses and provides short Vietnamese error hints', () => {
    expect(
      isExternalSubtitleSavedLoadResponse({ ok: true, record: recordFixture() }),
    ).toBe(true);
    expect(
      isExternalSubtitleSavedLoadResponse({ ok: true, record: null }),
    ).toBe(true);
    // Shape-only guard: record contents are parsed by the content script.
    expect(
      isExternalSubtitleSavedLoadResponse({ ok: true, record: { version: 9 } }),
    ).toBe(true);
    expect(
      isExternalSubtitleSavedLoadResponse({ ok: true, record: 'bad' }),
    ).toBe(false);
    expect(
      isExternalSubtitleSavedLoadResponse({ ok: false, error: 'unavailable' }),
    ).toBe(true);
    expect(isExternalSubtitleSavedSaveResponse({ ok: true })).toBe(true);
    expect(
      isExternalSubtitleSavedSaveResponse({ ok: false, error: 'too-large' }),
    ).toBe(true);
    expect(
      isExternalSubtitleSavedSaveResponse({ ok: false, error: 'nope' }),
    ).toBe(false);

    expect(externalSubtitleSaveErrorCopy('too-large')).toContain('lớn');
    expect(externalSubtitleSaveErrorCopy('unavailable')).toContain('Không lưu');
    expect(externalSubtitleDeleteErrorCopy()).toContain('Không xoá');
  });

  it('accepts an optional secondary track on the save request only when well-formed', () => {
    expect(
      isExternalSubtitleSavedSaveRequest({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://a/1',
        primary: track(),
        secondary: track('Xin chào'),
        offsetSeconds: 1,
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleSavedSaveRequest({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://a/1',
        primary: track(),
        secondary: null,
        offsetSeconds: 1,
      }),
    ).toBe(true);
    expect(
      isExternalSubtitleSavedSaveRequest({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://a/1',
        primary: track(),
        secondary: { name: 'bad.srt' },
        offsetSeconds: 1,
      }),
    ).toBe(false);
    expect(
      isExternalSubtitleSavedSaveRequest({
        type: 'SAVE_EXTERNAL_SUBTITLE_SAVED',
        pageKey: 'https://a/1',
        primary: track(),
        secondary: 'bad',
        offsetSeconds: 1,
      }),
    ).toBe(false);
  });
});

describe('external subtitle secondary track persistence', () => {
  it('creates and parses a record carrying both slots', () => {
    const secondary = track('Xin chào');
    const created = createExternalSubtitleSavedRecord(
      {
        pageKey: 'https://films.example/watch/1#x',
        primary: track(),
        secondary,
        offsetSeconds: 1.2,
      },
      9_000,
    );
    expect(created).toEqual({
      ok: true,
      record: {
        version: 1,
        pageKey: 'https://films.example/watch/1',
        primary: track(),
        secondary,
        offsetSeconds: 1.2,
        secondaryOffsetSeconds: 0,
        updatedAt: 9_000,
      },
    });
    if (!created.ok) throw new Error('expected valid record');
    expect(parseExternalSubtitleSavedRecord(created.record)).toEqual(
      created.record,
    );
    const primaryOnly = createExternalSubtitleSavedRecord(
      {
        pageKey: 'https://films.example/watch/1',
        primary: track(),
        offsetSeconds: 1.2,
      },
      9_000,
    );
    if (!primaryOnly.ok) throw new Error('expected valid record');
    expect(externalSubtitleSavedRecordBytes(created.record)).toBeGreaterThan(
      externalSubtitleSavedRecordBytes(primaryOnly.record),
    );
  });

  it('keeps old records without a secondary slot readable and drops bad secondary tracks', () => {
    expect(parseExternalSubtitleSavedRecord(recordFixture())).toEqual(
      recordFixture(),
    );

    const badSecondaries: unknown[] = [
      { name: '', cues: track().cues },
      { name: 'vi.srt', cues: [] },
      { name: 'vi.srt' },
      {
        name: 'vi.srt',
        cues: [{ startMs: 5, endMs: 5, text: 'zero' }],
      },
      {
        name: 'vi.srt',
        cues: [{ startMs: 0, endMs: 10, text: '' }],
      },
    ];
    for (const secondary of badSecondaries) {
      expect(
        parseExternalSubtitleSavedRecord({ ...recordFixture(), secondary }),
      ).toBeNull();
    }

    expect(
      createExternalSubtitleSavedRecord(
        {
          pageKey: 'https://films.example/watch/1',
          primary: track(),
          secondary: { name: 'vi.srt', cues: [] },
          offsetSeconds: 0,
        },
        1,
      ),
    ).toEqual({ ok: false, error: 'invalid' });
    expect(
      createExternalSubtitleSavedRecord(
        {
          pageKey: 'https://films.example/watch/1',
          primary: track(),
          secondary: null,
          offsetSeconds: 0,
        },
        1,
      ),
    ).toEqual({
      ok: true,
      record: {
        version: 1,
        pageKey: 'https://films.example/watch/1',
        primary: track(),
        offsetSeconds: 0,
        secondaryOffsetSeconds: 0,
        updatedAt: 1,
      },
    });

    const manyCues = Array.from(
      { length: EXTERNAL_SUBTITLE_SAVED_MAX_CUES + 1 },
      (_, index) => ({
        startMs: index * 1_000,
        endMs: index * 1_000 + 500,
        text: 'x',
      }),
    );
    expect(
      createExternalSubtitleSavedRecord(
        {
          pageKey: 'https://films.example/watch/1',
          primary: track(),
          secondary: { name: 'big.srt', cues: manyCues },
          offsetSeconds: 0,
        },
        1,
      ),
    ).toEqual({ ok: false, error: 'too-large' });
  });

  it('counts the secondary track toward the record byte cap', () => {
    const half = track(
      'x'.repeat(Math.ceil(EXTERNAL_SUBTITLE_SAVED_MAX_RECORD_BYTES / 2)),
    );
    // Each track alone fits; both together exceed the per-record cap.
    const one = createExternalSubtitleSavedRecord(
      {
        pageKey: 'https://films.example/watch/1',
        primary: half,
        offsetSeconds: 0,
      },
      1,
    );
    expect(one.ok).toBe(true);
    const created = createExternalSubtitleSavedRecord(
      {
        pageKey: 'https://films.example/watch/1',
        primary: half,
        secondary: half,
        offsetSeconds: 0,
      },
      1,
    );
    expect(created).toEqual({ ok: false, error: 'too-large' });
  });
});

describe('saved-load retry schedule', () => {
  it('backs off across several seconds before giving up the timer', () => {
    const delays = EXTERNAL_SUBTITLE_SAVED_LOAD_RETRY_DELAYS_MS;
    expect(delays.length).toBeGreaterThanOrEqual(4);
    expect(EXTERNAL_SUBTITLE_SAVED_LOAD_RETRY_TOTAL_MS).toBeGreaterThanOrEqual(
      10_000,
    );
    for (let index = 1; index < delays.length; index += 1) {
      expect(delays[index]).toBeGreaterThan(delays[index - 1]!);
    }
    for (let failures = 1; failures <= delays.length; failures += 1) {
      expect(nextExternalSubtitleSavedLoadRetryDelay(failures)).toBe(
        delays[failures - 1],
      );
    }
    expect(
      nextExternalSubtitleSavedLoadRetryDelay(delays.length + 1),
    ).toBeNull();
    expect(nextExternalSubtitleSavedLoadRetryDelay(0)).toBe(delays[0]);
  });
});

describe('matchingExternalSubtitleSavedPageKeys', () => {
  it('matches legacy keys that normalize to the same stable page key', () => {
    expect(
      matchingExternalSubtitleSavedPageKeys(
        [
          'https://films.example/watch?utm_source=fb&ep=2',
          'https://films.example/watch?ep=2',
          'https://films.example/watch?ep=3',
          'https://films.example/other?ep=2',
          'https://other.example/watch?ep=2',
        ],
        'https://films.example/watch?ep=2&gclid=x',
      ),
    ).toEqual([
      'https://films.example/watch?utm_source=fb&ep=2',
      'https://films.example/watch?ep=2',
    ]);
  });

  it('ignores invalid stored keys and requested URLs', () => {
    expect(
      matchingExternalSubtitleSavedPageKeys(
        ['not a url', 'chrome://extensions', 'https://films.example/watch'],
        'chrome://extensions',
      ),
    ).toEqual([]);
  });
});
