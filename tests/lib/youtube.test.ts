import { describe, expect, it } from 'vitest';

import {
  PARSER_VERSION,
  buildCaptionFetchUrl,
  buildCaptionUrl,
  classifyAvailability,
  decodeHtmlEntities,
  getTrackName,
  hasCaptionPot,
  isCaptionContentType,
  isTrackTranslatable,
  isYouTubeWatchUrl,
  mergeCuesIntoSegments,
  mergeTranslationFlags,
  normalizeRuntimeCaptionTracks,
  parseJson3,
  parseSrv3,
  parseTranscriptBody,
  parseYouTubeUrl,
  selectEnglishTrack,
  selectVietnameseTrack,
  type CaptionCue,
  type CaptionTrack,
} from '@/lib/youtube';
import {
  ASR_JSON3_LONG_DISPLAY_DURATION,
  ASR_JSON3_MISSING_DURATION,
  ASR_JSON3_PREFIX_SHRINK,
  ASR_JSON3_REPEATED_PHRASE,
  ASR_JSON3_REPEATED_PHRASE_NO_DURATION,
  ASR_JSON3_ROLLING,
  ASR_SRV3,
  EMPTY_SRV3,
  MANUAL_SRV3,
} from '@/tests/fixtures/youtube';

const cue = (startMs: number, endMs: number, text: string): CaptionCue => ({
  startMs,
  endMs,
  text,
});

const VIDEO_ID = 'dQw4w9WgXcQ';

describe('parseYouTubeUrl', () => {
  it.each([
    [`https://www.youtube.com/watch?v=${VIDEO_ID}`, null],
    [`https://youtu.be/${VIDEO_ID}`, null],
    [`https://www.youtube.com/shorts/${VIDEO_ID}`, null],
    [`https://www.youtube.com/embed/${VIDEO_ID}`, null],
    [`https://www.youtube.com/live/${VIDEO_ID}`, null],
    [`https://m.youtube.com/watch?v=${VIDEO_ID}`, null],
    [`https://www.youtube.com/watch?v=${VIDEO_ID}&t=1m30s`, 90_000],
    [`https://www.youtube.com/watch?v=${VIDEO_ID}&t=90`, 90_000],
    [`https://youtu.be/${VIDEO_ID}?t=1h2m3s`, 3_723_000],
  ])('parses %s', (url, startMs) => {
    expect(parseYouTubeUrl(url)).toEqual({ videoId: VIDEO_ID, startMs });
  });

  it('rejects non-YouTube hosts, malformed ids, and junk', () => {
    expect(parseYouTubeUrl(`https://example.com/watch?v=${VIDEO_ID}`)).toBeNull();
    expect(parseYouTubeUrl('https://www.youtube.com/watch?v=too-short')).toBeNull();
    expect(parseYouTubeUrl('https://www.youtube.com/watch')).toBeNull();
    expect(parseYouTubeUrl('not a url')).toBeNull();
    expect(parseYouTubeUrl('')).toBeNull();
  });
});

describe('isYouTubeWatchUrl', () => {
  it('accepts only /watch on YouTube', () => {
    expect(isYouTubeWatchUrl(`https://www.youtube.com/watch?v=${VIDEO_ID}`)).toBe(
      true,
    );
    expect(
      isYouTubeWatchUrl(
        `https://www.youtube.com/watch?app=desktop&v=${VIDEO_ID}`,
      ),
    ).toBe(true);
    expect(isYouTubeWatchUrl(`/watch?v=${VIDEO_ID}`)).toBe(true);
    expect(isYouTubeWatchUrl(`https://youtube.com/watch?v=${VIDEO_ID}`)).toBe(
      true,
    );
  });

  it('rejects shorts, embeds, the home feed and other hosts', () => {
    expect(isYouTubeWatchUrl(`https://www.youtube.com/shorts/${VIDEO_ID}`)).toBe(
      false,
    );
    expect(isYouTubeWatchUrl(`https://www.youtube.com/embed/${VIDEO_ID}`)).toBe(
      false,
    );
    expect(isYouTubeWatchUrl('https://www.youtube.com/')).toBe(false);
    expect(isYouTubeWatchUrl('https://www.youtube.com/@channel')).toBe(false);
    expect(isYouTubeWatchUrl(`https://youtu.be/${VIDEO_ID}`)).toBe(false);
    expect(isYouTubeWatchUrl(`https://example.com/watch?v=${VIDEO_ID}`)).toBe(
      false,
    );
    expect(isYouTubeWatchUrl('')).toBe(false);
    expect(isYouTubeWatchUrl('not a url')).toBe(false);
  });
});

describe('selectEnglishTrack', () => {
  const manualEn = {
    baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=en',
    languageCode: 'en',
    vssId: '.en',
    name: { simpleText: 'English' },
  } satisfies CaptionTrack;
  const asrEn = {
    baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=en&kind=asr',
    languageCode: 'en-US',
    kind: 'asr',
    vssId: 'a.en',
    name: { runs: [{ text: 'English (auto-generated)' }] },
  } satisfies CaptionTrack;
  const spanish = {
    baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=es',
    languageCode: 'es',
    vssId: '.es',
  } satisfies CaptionTrack;

  it('prefers a manual English track over ASR', () => {
    expect(selectEnglishTrack([spanish, asrEn, manualEn])).toEqual({
      track: manualEn,
      kind: 'manual',
    });
  });

  it('falls back to English ASR', () => {
    expect(selectEnglishTrack([spanish, asrEn])).toEqual({
      track: asrEn,
      kind: 'asr',
    });
  });

  it('treats an a.-prefixed vssId as ASR even without kind', () => {
    const implicitAsr = { ...asrEn, kind: undefined };
    expect(selectEnglishTrack([implicitAsr])).toEqual({
      track: implicitAsr,
      kind: 'asr',
    });
  });

  it('returns null when there is no English track', () => {
    expect(selectEnglishTrack([spanish])).toBeNull();
    expect(selectEnglishTrack([])).toBeNull();
    expect(selectEnglishTrack(undefined)).toBeNull();
  });

  it('treats an English track with no kind or vssId as manual', () => {
    const bare = {
      baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=en',
      languageCode: 'en',
    } satisfies CaptionTrack;
    expect(selectEnglishTrack([bare])).toEqual({ track: bare, kind: 'manual' });
  });

  it('keeps list order among manual English tracks (no default signal on timedtext tracks)', () => {
    const manualEnGb = {
      ...manualEn,
      baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=en-GB',
      languageCode: 'en-GB',
      vssId: '.en-GB',
    } satisfies CaptionTrack;
    expect(selectEnglishTrack([manualEnGb, manualEn])).toEqual({
      track: manualEnGb,
      kind: 'manual',
    });
  });
});

describe('selectVietnameseTrack', () => {
  const manualVi = {
    baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=vi',
    languageCode: 'vi',
    vssId: '.vi',
    name: { simpleText: 'Tiếng Việt' },
  } satisfies CaptionTrack;
  const asrVi = {
    baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=vi&kind=asr',
    languageCode: 'vi-VN',
    kind: 'asr',
    vssId: 'a.vi',
  } satisfies CaptionTrack;
  const english = {
    baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=en',
    languageCode: 'en',
    vssId: '.en',
  } satisfies CaptionTrack;

  it('prefers a manual Vietnamese track over ASR', () => {
    expect(selectVietnameseTrack([english, asrVi, manualVi])).toEqual({
      track: manualVi,
      kind: 'manual',
    });
  });

  it('falls back to Vietnamese ASR', () => {
    expect(selectVietnameseTrack([english, asrVi])).toEqual({
      track: asrVi,
      kind: 'asr',
    });
  });

  it('returns null when there is no Vietnamese track', () => {
    expect(selectVietnameseTrack([english])).toBeNull();
    expect(selectVietnameseTrack([])).toBeNull();
    expect(selectVietnameseTrack(undefined)).toBeNull();
  });
});

describe('getTrackName', () => {
  it('reads simpleText and runs[0].text', () => {
    expect(getTrackName({ baseUrl: 'x', languageCode: 'en', name: { simpleText: 'English' } })).toBe(
      'English',
    );
    expect(
      getTrackName({
        baseUrl: 'x',
        languageCode: 'en',
        name: { runs: [{ text: 'English (auto-generated)' }] },
      }),
    ).toBe('English (auto-generated)');
    expect(getTrackName({ baseUrl: 'x', languageCode: 'en' })).toBe('');
  });
});

describe('buildCaptionUrl', () => {
  it('resolves a relative baseUrl against youtube.com', () => {
    const url = buildCaptionUrl('/api/timedtext?v=abc&lang=en', 'srv3');
    expect(url).toBe('https://www.youtube.com/api/timedtext?v=abc&lang=en&fmt=srv3');
  });

  it('accepts a slashless relative baseUrl', () => {
    expect(buildCaptionUrl('api/timedtext?v=abc&lang=en')).toBe(
      'https://www.youtube.com/api/timedtext?v=abc&lang=en&fmt=srv3',
    );
  });

  it('decodes escaped ampersands and keeps existing params', () => {
    const url = buildCaptionUrl(
      'https://www.youtube.com/api/timedtext?v=abc&amp;lang=en&amp;pot=xyz',
      'srv3',
    );
    expect(url).toBe('https://www.youtube.com/api/timedtext?v=abc&lang=en&pot=xyz&fmt=srv3');
  });

  it('replaces an existing fmt instead of appending a second one', () => {
    const url = buildCaptionUrl(
      'https://www.youtube.com/api/timedtext?v=abc&fmt=srv3&lang=en',
      'json3',
    );
    expect(url).toBe('https://www.youtube.com/api/timedtext?v=abc&fmt=json3&lang=en');
  });

  it('defaults to srv3 and returns null for unusable input', () => {
    expect(buildCaptionUrl('https://www.youtube.com/api/timedtext?v=abc')).toBe(
      'https://www.youtube.com/api/timedtext?v=abc&fmt=srv3',
    );
    expect(buildCaptionUrl('')).toBeNull();
    expect(buildCaptionUrl('://bad')).toBeNull();
  });
});

describe('normalizeRuntimeCaptionTracks', () => {
  it('maps the runtime url field onto baseUrl and keeps track metadata', () => {
    const tracks = normalizeRuntimeCaptionTracks([
      {
        url: 'https://www.youtube.com/api/timedtext?v=1&lang=en&pot=abc',
        baseUrl: '',
        languageCode: 'en',
        vssId: '.en',
        name: { simpleText: 'English' },
        isTranslatable: true,
      },
    ]);

    expect(tracks).toEqual([
      {
        baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=en&pot=abc',
        languageCode: 'en',
        vssId: '.en',
        name: { simpleText: 'English' },
        isTranslatable: true,
      },
    ]);
    expect('url' in tracks[0]!).toBe(false);
  });

  it('keeps legacy baseUrl tracks and normalizes name.runs', () => {
    expect(
      normalizeRuntimeCaptionTracks([
        {
          baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=en',
          languageCode: 'en',
          kind: 'asr',
          name: { runs: [{ text: 'English (auto-generated)' }, {}] },
        },
      ]),
    ).toEqual([
      {
        baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=en',
        languageCode: 'en',
        kind: 'asr',
        name: { runs: [{ text: 'English (auto-generated)' }] },
      },
    ]);
  });

  it('drops unusable entries instead of throwing', () => {
    expect(normalizeRuntimeCaptionTracks(null)).toEqual([]);
    expect(normalizeRuntimeCaptionTracks(undefined)).toEqual([]);
    expect(
      normalizeRuntimeCaptionTracks([
        null,
        'not a track',
        {},
        { url: 'https://www.youtube.com/api/timedtext?x=1' },
        { url: 'https://www.youtube.com/api/timedtext?x=1', languageCode: '' },
        42,
      ]),
    ).toEqual([]);
  });
});

describe('hasCaptionPot', () => {
  it('treats a non-empty, non-zero pot as usable', () => {
    expect(
      hasCaptionPot('https://www.youtube.com/api/timedtext?v=1&pot=abc123'),
    ).toBe(true);
  });

  it('rejects missing, empty, zero, and unusable urls', () => {
    expect(hasCaptionPot('https://www.youtube.com/api/timedtext?v=1')).toBe(
      false,
    );
    expect(
      hasCaptionPot('https://www.youtube.com/api/timedtext?v=1&pot='),
    ).toBe(false);
    expect(
      hasCaptionPot('https://www.youtube.com/api/timedtext?v=1&pot=0'),
    ).toBe(false);
    expect(hasCaptionPot('')).toBe(false);
    expect(hasCaptionPot('://bad')).toBe(false);
  });

  it('resolves escaped and relative runtime urls before reading pot', () => {
    expect(
      hasCaptionPot('/api/timedtext?v=1&amp;pot=abc'),
    ).toBe(true);
  });
});

describe('buildCaptionFetchUrl', () => {
  it('keeps pot/potc, forces srv3, and adds the required c=WEB', () => {
    const built = buildCaptionFetchUrl(
      'https://www.youtube.com/api/timedtext?v=1&pot=abc&potc=1&fmt=json3',
    );
    expect(built).not.toBeNull();

    const url = new URL(built!);
    expect(url.searchParams.get('fmt')).toBe('srv3');
    expect(url.searchParams.get('c')).toBe('WEB');
    expect(url.searchParams.get('pot')).toBe('abc');
    expect(url.searchParams.get('potc')).toBe('1');
    expect(url.searchParams.getAll('c')).toEqual(['WEB']);
  });

  it('adds tlang=vi for translated captions', () => {
    const built = buildCaptionFetchUrl(
      'https://www.youtube.com/api/timedtext?v=1&lang=en&pot=abc',
      'srv3',
      'vi',
    );
    expect(built).not.toBeNull();

    const url = new URL(built!);
    expect(url.searchParams.get('lang')).toBe('en');
    expect(url.searchParams.get('tlang')).toBe('vi');
    expect(url.searchParams.getAll('tlang')).toEqual(['vi']);
  });

  it('replaces an existing tlang instead of appending a second one', () => {
    const built = buildCaptionFetchUrl(
      'https://www.youtube.com/api/timedtext?v=1&lang=en&tlang=fr',
      'srv3',
      'vi',
    );
    const url = new URL(built!);
    expect(url.searchParams.getAll('tlang')).toEqual(['vi']);
  });

  it('returns null for unusable input', () => {
    expect(buildCaptionFetchUrl('')).toBeNull();
    expect(buildCaptionFetchUrl('://bad')).toBeNull();
  });
});

describe('mergeTranslationFlags', () => {
  it('fills a missing runtime flag from the matching page track', () => {
    const runtime = [
      {
        baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=en&pot=abc',
        languageCode: 'en',
        vssId: '.en',
      },
    ];
    const page = [
      {
        baseUrl: 'https://www.youtube.com/api/timedtext?v=1&lang=en',
        languageCode: 'en',
        vssId: '.en',
        isTranslatable: true,
      },
    ];

    expect(mergeTranslationFlags(runtime, page)).toEqual([
      {
        ...runtime[0],
        isTranslatable: true,
      },
    ]);
  });

  it('keeps explicit flags and falls back to language when vssId differs', () => {
    const runtime = [
      {
        baseUrl: 'a',
        languageCode: 'en',
        isTranslatable: false,
      },
      {
        baseUrl: 'b',
        languageCode: 'en-GB',
      },
    ];
    const page = [
      {
        baseUrl: 'c',
        languageCode: 'en-GB',
        isTranslatable: true,
      },
    ];

    expect(mergeTranslationFlags(runtime, page)).toEqual([
      runtime[0],
      { ...runtime[1], isTranslatable: true },
    ]);
  });
});

describe('isTrackTranslatable', () => {
  it('requires an explicit isTranslatable=true', () => {
    expect(
      isTrackTranslatable({
        baseUrl: 'https://www.youtube.com/api/timedtext?v=1',
        languageCode: 'en',
        isTranslatable: true,
      }),
    ).toBe(true);
    expect(
      isTrackTranslatable({
        baseUrl: 'https://www.youtube.com/api/timedtext?v=1',
        languageCode: 'en',
        isTranslatable: false,
      }),
    ).toBe(false);
    expect(
      isTrackTranslatable({
        baseUrl: 'https://www.youtube.com/api/timedtext?v=1',
        languageCode: 'en',
      }),
    ).toBe(false);
  });
});

describe('decodeHtmlEntities', () => {
  it('decodes named and numeric entities once', () => {
    expect(decodeHtmlEntities('rock &amp; roll&#39;s &quot;best&quot; &lt;3')).toBe(
      'rock & roll\'s "best" <3',
    );
    expect(decodeHtmlEntities('A &#x26; B &#38; C')).toBe('A & B & C');
  });
});

describe('isCaptionContentType', () => {
  it.each([
    'text/xml',
    'text/xml; charset=UTF-8',
    'application/xml',
    'APPLICATION/XML',
    'application/json',
    'application/json; charset=utf-8',
    'application/ld+json',
  ])('accepts %s caption bodies', (contentType) => {
    expect(isCaptionContentType(contentType)).toBe(true);
  });

  it.each([
    'text/html',
    'text/plain',
    'application/octet-stream',
    'application/javascript',
    '',
    null,
    undefined,
  ])('rejects %s as a caption body', (contentType) => {
    expect(isCaptionContentType(contentType)).toBe(false);
  });
});

describe('classifyAvailability', () => {
  it('maps live, login, blocked, and missing tracks to the error taxonomy', () => {
    expect(classifyAvailability({ isLive: true })).toBe('live-unsupported');
    expect(classifyAvailability({ playabilityStatus: { status: 'LOGIN_REQUIRED' } })).toBe(
      'login-required',
    );
    expect(classifyAvailability({ playabilityStatus: { status: 'UNPLAYABLE' } })).toBe('blocked');
    expect(classifyAvailability({ trackCount: 0 })).toBe('no-captions');
    expect(classifyAvailability({ trackCount: 2, playabilityStatus: { status: 'OK' } })).toBeNull();
  });
});

describe('PARSER_VERSION', () => {
  it('is a positive integer', () => {
    expect(Number.isInteger(PARSER_VERSION)).toBe(true);
    expect(PARSER_VERSION).toBeGreaterThan(0);
  });
});

describe('parseSrv3', () => {
  it('parses <p t d> cues, skips empty a="1", decodes entities, and ends at next.t', () => {
    expect(parseSrv3(MANUAL_SRV3)).toEqual([
      { startMs: 0, endMs: 1200, text: 'Welcome back.' },
      {
        startMs: 1200,
        endMs: 3500,
        // Off screen before the next cue (design spec §6.4 interpolation).
        displayEndMs: 2600,
        text: "Today we're talking about rock & roll.",
      },
      { startMs: 3500, endMs: 5000, text: 'It changed everything.' },
      { startMs: 5000, endMs: 6800, text: 'Ready?' },
    ]);
  });

  it('uses t+d only for the final cue', () => {
    const [first, second] = parseSrv3(`<p t="100" d="900"><s>one</s></p>
<p t="1000" d="400"><s>two</s></p>`);
    expect(first).toEqual({ startMs: 100, endMs: 1000, text: 'one' });
    expect(second).toEqual({ startMs: 1000, endMs: 1400, text: 'two' });
  });

  it('returns no cues for xml without <p> text', () => {
    expect(parseSrv3(EMPTY_SRV3)).toEqual([]);
  });
});

describe('parseJson3', () => {
  it('skips null/aAppend/header events and dedupes rolling windows', () => {
    expect(parseJson3(ASR_JSON3_ROLLING)).toEqual([
      { startMs: 0, endMs: 1000, text: 'hello' },
      { startMs: 1000, endMs: 2000, text: 'world' },
      { startMs: 2000, endMs: 3000, text: 'how' },
      { startMs: 3000, endMs: 4500, text: 'are you' },
      { startMs: 4500, endMs: 6000, text: 'ready' },
      { startMs: 6000, endMs: 7000, text: 'i am ready' },
    ]);
  });

  it('uses the next start for every non-final cue and a fixed fallback for the final cue', () => {
    expect(parseJson3(ASR_JSON3_LONG_DISPLAY_DURATION)).toEqual([
      { startMs: 0, endMs: 2000, text: 'first' },
      { startMs: 2000, endMs: 3000, text: 'second' },
    ]);
  });

  it('parses events with missing dDurationMs and falls back for the last cue', () => {
    expect(parseJson3(ASR_JSON3_MISSING_DURATION)).toEqual([
      { startMs: 0, endMs: 1500, text: 'no duration' },
      { startMs: 1500, endMs: 3000, text: 'still works' },
      { startMs: 3000, endMs: 4000, text: 'last cue' },
    ]);
  });

  it('keeps an identical phrase repeated after a gap', () => {
    expect(parseJson3(ASR_JSON3_REPEATED_PHRASE)).toEqual([
      {
        startMs: 0,
        endMs: 10_000,
        displayEndMs: 1000,
        text: 'we go again',
      },
      { startMs: 10_000, endMs: 11_000, text: 'we go again' },
    ]);
  });

  it('keeps an identical phrase repeated after a gap when dDurationMs is missing', () => {
    expect(parseJson3(ASR_JSON3_REPEATED_PHRASE_NO_DURATION)).toEqual([
      { startMs: 0, endMs: 10_000, text: 'we go again' },
      { startMs: 10_000, endMs: 11_000, text: 'we go again' },
    ]);
  });

  it('does not re-emit the prefix of a shrinking window', () => {
    expect(parseJson3(ASR_JSON3_PREFIX_SHRINK)).toEqual([
      { startMs: 0, endMs: 2000, text: 'alpha beta gamma' },
      { startMs: 2000, endMs: 3000, text: 'delta' },
    ]);
  });

  it.each(['', 'not json', '{"events":', '{"events":"nope"}', 'null'])(
    'returns no cues instead of throwing for malformed input: %s',
    (body) => {
      expect(() => parseJson3(body)).not.toThrow();
      expect(parseJson3(body)).toEqual([]);
    },
  );
});

describe('parseTranscriptBody', () => {
  it('auto-detects srv3 and returns cues plus merged segments', () => {
    const result = parseTranscriptBody(MANUAL_SRV3);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.format).toBe('srv3');
    expect(result.cues).toHaveLength(4);
    expect(result.segments.length).toBeGreaterThan(0);
  });

  it('auto-detects json3', () => {
    const result = parseTranscriptBody(ASR_JSON3_ROLLING);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.format).toBe('json3');
    expect(result.cues[0]).toEqual({ startMs: 0, endMs: 1000, text: 'hello' });
  });

  it.each(['', '   \n  ', EMPTY_SRV3])('reports empty-track for an unusable body', (body) => {
    expect(parseTranscriptBody(body)).toEqual({ ok: false, reason: 'empty-track' });
  });

  it.each(['not a caption body', '{"events":', '{"foo":1}', '{"events":"nope"}'])(
    'reports parse-failed for malformed input',
    (body) => {
      expect(parseTranscriptBody(body)).toEqual({ ok: false, reason: 'parse-failed' });
    },
  );

  it('reports parse-failed when the declared format does not match the body', () => {
    expect(parseTranscriptBody(MANUAL_SRV3, 'json3')).toEqual({
      ok: false,
      reason: 'parse-failed',
    });
    expect(parseTranscriptBody(ASR_JSON3_ROLLING, 'srv3')).toEqual({
      ok: false,
      reason: 'parse-failed',
    });
  });
});

describe('mergeCuesIntoSegments', () => {
  const merged = (...cues: CaptionCue[]) =>
    mergeCuesIntoSegments(cues).map(({ text, startMs }) => [startMs, text]);

  it('cuts at sentence punctuation once a sentence is long enough', () => {
    expect(
      merged(
        cue(0, 4500, 'This is the very first thought of the day.'),
        cue(4500, 9000, 'And this is the second thought we had.'),
        cue(9000, 13_500, 'Then a third one appears out of nowhere.'),
      ),
    ).toEqual([
      [0, 'This is the very first thought of the day.'],
      [4500, 'And this is the second thought we had.'],
      [9000, 'Then a third one appears out of nowhere.'],
    ]);
  });

  it('keeps a very short sentence with its neighbour', () => {
    expect(
      mergeCuesIntoSegments([
        cue(0, 800, 'Hi.'),
        cue(800, 3000, 'How are you today?'),
      ]),
    ).toEqual([
      // The last word of a cue plus the 300 ms tail.
      { id: 'seg_0', startMs: 0, endMs: 3300, text: 'Hi. How are you today?' },
    ]);
  });

  it('cuts at a long pause and keeps a short one inside the sentence', () => {
    expect(
      merged(
        cue(0, 3000, 'the first part of it'),
        cue(6000, 9000, 'and then the second part'),
      ),
    ).toEqual([
      [0, 'the first part of it'],
      [6000, 'and then the second part'],
    ]);
    expect(
      merged(
        cue(0, 3000, 'we really did want to'),
        cue(3200, 6000, 'see all of it'),
      ),
    ).toEqual([[0, 'we really did want to see all of it']]);
  });

  it('prefers a comma over a cut in the middle of a clause', () => {
    expect(
      merged(
        cue(0, 5000, 'When the long winter was finally over for good,'),
        cue(5000, 10_000, 'the whole family drove down to the coast together.'),
      ),
    ).toEqual([
      [0, 'When the long winter was finally over for good,'],
      [5000, 'the whole family drove down to the coast together.'],
    ]);
  });

  it('never runs past 12 s', () => {
    const segments = mergeCuesIntoSegments([
      cue(0, 3000, 'one two three four'),
      cue(3000, 6000, 'five six seven eight'),
      cue(6000, 9000, 'nine ten eleven twelve'),
      cue(9000, 12_000, 'thirteen fourteen fifteen sixteen'),
      cue(12_000, 15_000, 'seventeen eighteen nineteen twenty'),
    ]);

    expect(segments.length).toBeGreaterThan(1);
    for (const segment of segments) {
      expect(segment.endMs - segment.startMs).toBeLessThanOrEqual(12_000);
    }
  });

  it('leaves a short sentence short when real pauses bound it', () => {
    expect(
      merged(
        cue(0, 1200, 'Short.'),
        cue(5000, 9000, 'the next part comes much later'),
      ),
    ).toEqual([
      [0, 'Short.'],
      [5000, 'the next part comes much later'],
    ]);
  });

  it('merges ASR srv3 cues into 4-8s target segments', () => {
    const segments = mergeCuesIntoSegments(parseSrv3(ASR_SRV3));

    expect(segments.map((segment) => segment.text)).toEqual([
      'so today i want to talk about something important that changed how i work',
      'and why it matters so let me explain the whole idea',
    ]);
    expect(segments.map((segment) => segment.id)).toEqual([
      'seg_0',
      'seg_4400',
    ]);
    for (const segment of segments) {
      const duration = segment.endMs - segment.startMs;
      expect(duration).toBeGreaterThanOrEqual(2500);
      expect(duration).toBeLessThanOrEqual(8000);
    }
  });

  it('produces stable seg_<startMs> ids across re-parses', () => {
    const first = parseTranscriptBody(MANUAL_SRV3);
    const second = parseTranscriptBody(MANUAL_SRV3);
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;

    expect(first.segments.map((segment) => segment.id)).toEqual(
      second.segments.map((segment) => segment.id),
    );
    expect(first.segments[0]?.id).toBe('seg_0');
    for (const segment of first.segments) {
      expect(segment.id).toBe(`seg_${segment.startMs}`);
    }
  });
});
