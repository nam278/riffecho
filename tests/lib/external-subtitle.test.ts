import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import {
  EXTERNAL_SUBTITLE_MAX_CUES,
  EXTERNAL_SUBTITLE_MAX_FILE_BYTES,
  EXTERNAL_SUBTITLE_MAX_ZIP_ENTRY_BYTES,
  EXTERNAL_SUBTITLE_OFFSET_MAX_SECONDS,
  EXTERNAL_SUBTITLE_OFFSET_MIN_SECONDS,
  ExternalSubtitleError,
  clampExternalSubtitleOffset,
  decodeExternalSubtitleBytes,
  externalSubtitleErrorCopy,
  externalSubtitleOffsetDirection,
  externalSubtitlePageKey,
  formatExternalSubtitleOffset,
  inspectExternalSubtitleFile,
  externalSubtitleOffsetRowVisibility,
  parseExternalSubtitle,
  parseExternalSubtitleText,
  selectExternalSubtitleCue,
  selectExternalSubtitleCueAt,
  selectExternalSubtitleCuesAt,
  unzipExternalSubtitleEntries,
  type ExternalSubtitleCue,
} from '@/lib/external-subtitle';

const encoder = new TextEncoder();

function bytes(text: string): Uint8Array {
  return encoder.encode(text);
}

function zip(files: Record<string, string | Uint8Array>): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const [name, value] of Object.entries(files)) {
    entries[name] = typeof value === 'string' ? bytes(value) : value;
  }
  return zipSync(entries);
}

function expectCode(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(ExternalSubtitleError);
    expect((error as ExternalSubtitleError).code).toBe(code);
    return;
  }
  throw new Error(`expected ExternalSubtitleError(${code})`);
}

describe('decodeExternalSubtitleBytes', () => {
  it('decodes UTF-8 with and without a BOM', () => {
    expect(decodeExternalSubtitleBytes(bytes('Xin chào'))).toBe('Xin chào');
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...bytes('Xin chào')]);
    expect(decodeExternalSubtitleBytes(withBom)).toBe('Xin chào');
  });

  it('decodes UTF-16 LE and BE with a BOM', () => {
    const le = new Uint8Array([0xff, 0xfe, 0x48, 0x00, 0x69, 0x00]);
    expect(decodeExternalSubtitleBytes(le)).toBe('Hi');
    const be = new Uint8Array([0xfe, 0xff, 0x00, 0x48, 0x00, 0x69]);
    expect(decodeExternalSubtitleBytes(be)).toBe('Hi');
  });

  it('falls back to Windows-1258 before Windows-1252 and composes Vietnamese', () => {
    // 0xEA = ê, 0xF2 = combining dot below in CP1258; UTF-8 rejects both.
    const vi = Uint8Array.from([0x56, 0x69, 0xea, 0xf2, 0x74]);
    expect(decodeExternalSubtitleBytes(vi)).toBe('Việt');
    // 0xD0 is Đ in CP1258 (Ð in Windows-1252), proving 1258 wins.
    expect(decodeExternalSubtitleBytes(Uint8Array.from([0xd0]))).toBe('Đ');
    // 0xE9 is é in both old Windows encodings.
    expect(decodeExternalSubtitleBytes(Uint8Array.from([0x63, 0x61, 0x66, 0xe9]))).toBe(
      'café',
    );
  });

  it('composes NFC on every successful encoding path', () => {
    const decomposed = 'Vie\u0302\u0323t';
    expect(decomposed.normalize('NFC')).toBe('Việt');
    // Plain UTF-8, UTF-8 with BOM, and UTF-16 LE/BE with BOM.
    expect(decodeExternalSubtitleBytes(bytes(decomposed))).toBe('Việt');
    const utf8Bom = new Uint8Array([0xef, 0xbb, 0xbf, ...bytes(decomposed)]);
    expect(decodeExternalSubtitleBytes(utf8Bom)).toBe('Việt');
    const le = [0xff, 0xfe];
    const be = [0xfe, 0xff];
    for (let i = 0; i < decomposed.length; i += 1) {
      const code = decomposed.charCodeAt(i);
      le.push(code & 0xff, code >> 8);
      be.push(code >> 8, code & 0xff);
    }
    expect(decodeExternalSubtitleBytes(Uint8Array.from(le))).toBe('Việt');
    expect(decodeExternalSubtitleBytes(Uint8Array.from(be))).toBe('Việt');
  });
});

describe('parseExternalSubtitleText', () => {
  it('parses SRT cues, cleaning basic tags/entities and preserving newlines', () => {
    const cues = parseExternalSubtitleText(
      [
        '1',
        '00:00:01,000 --> 00:00:03,500',
        'Hello <i>world</i>',
        'Second line &amp; more',
        '',
        '2',
        '00:00:04,000 --> 00:00:05,000',
        '   ',
        '',
        '3',
        '00:00:06,000 --> 00:00:07,000',
        '{\\an8}Talk <font color="#fff">now</font>',
      ].join('\r\n'),
    );

    expect(cues).toEqual([
      {
        startMs: 1_000,
        endMs: 3_500,
        text: 'Hello world\nSecond line & more',
      },
      { startMs: 6_000, endMs: 7_000, text: 'Talk now' },
    ]);
  });

  it('parses VTT header, notes, style blocks, cue IDs, settings and short timestamps', () => {
    const cues = parseExternalSubtitleText(
      [
        'WEBVTT - demo',
        'Kind: captions',
        '',
        'NOTE this comment is ignored',
        '00:00:00.000 --> 00:00:01.000',
        'still ignored',
        '',
        'STYLE',
        '::cue { color: white }',
        '',
        'intro',
        '00:01.000 --> 00:02.500 align:start position:10%',
        '<v Speaker>Hi <b>there</b>',
        'second &lt;3',
        '',
        '00:01:03.000 --> 00:01:04.000',
        'Later',
      ].join('\n'),
    );

    expect(cues).toEqual([
      {
        startMs: 1_000,
        endMs: 2_500,
        text: 'Hi there\nsecond <3',
      },
      { startMs: 63_000, endMs: 64_000, text: 'Later' },
    ]);
  });

  it('accepts a WEBVTT header immediately followed by a cue and sorts cues by start', () => {
    const cues = parseExternalSubtitleText(
      [
        'WEBVTT',
        '00:00:06.000 --> 00:00:07.000',
        'second',
        '',
        '00:00:01.000 --> 00:00:02.000',
        'first',
      ].join('\n'),
    );
    expect(cues.map((cue) => cue.text)).toEqual(['first', 'second']);
  });

  it('skips malformed or backwards cues and accepts comma/dot timestamps', () => {
    const cues = parseExternalSubtitleText(
      [
        '00:00:01.000 --> 00:00:01.000',
        'zero length',
        '',
        '00:00:05,000 --> 00:00:04,500',
        'backwards',
        '',
        'bad --> time',
        'broken',
        '',
        '00:00:06,000 --> 00:00:07,000',
        'kept',
      ].join('\n'),
    );
    expect(cues).toEqual([{ startMs: 6_000, endMs: 7_000, text: 'kept' }]);
  });

  it('reports empty, invalid and cue-less files clearly', () => {
    expectCode(() => parseExternalSubtitleText('  \n\n '), 'empty-file');
    expectCode(() => parseExternalSubtitleText('just some text'), 'invalid-format');
    expectCode(
      () =>
        parseExternalSubtitleText(
          '00:00:01,000 --> 00:00:02,000\n<i></i>',
        ),
      'no-cues',
    );
  });

  it('caps the number of cues', () => {
    const lines: string[] = [];
    for (let index = 0; index < EXTERNAL_SUBTITLE_MAX_CUES + 1; index += 1) {
      const stamp = (seconds: number) =>
        `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(
          Math.floor((seconds % 3600) / 60),
        ).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')},000`;
      lines.push(
        `${stamp(index * 2)} --> ${stamp(index * 2 + 1)}`,
        `line ${index}`,
        '',
      );
    }
    expectCode(() => parseExternalSubtitleText(lines.join('\n')), 'too-large');
  });
});

describe('selectExternalSubtitleCue', () => {
  const cues: ExternalSubtitleCue[] = [
    { startMs: 0, endMs: 1_000, text: 'one' },
    { startMs: 2_000, endMs: 3_000, text: 'two' },
    { startMs: 5_000, endMs: 6_000, text: 'three' },
  ];

  it('picks the active cue at start, middle and end boundaries', () => {
    expect(selectExternalSubtitleCue(cues, 0)?.text).toBe('one');
    expect(selectExternalSubtitleCue(cues, 999)?.text).toBe('one');
    expect(selectExternalSubtitleCue(cues, 1_000)).toBeNull();
    expect(selectExternalSubtitleCue(cues, 1_999)).toBeNull();
    expect(selectExternalSubtitleCue(cues, 2_000)?.text).toBe('two');
    expect(selectExternalSubtitleCue(cues, 5_999)?.text).toBe('three');
    expect(selectExternalSubtitleCue(cues, 6_000)).toBeNull();
    expect(selectExternalSubtitleCue(cues, -1)).toBeNull();
    expect(selectExternalSubtitleCue(cues, Number.NaN)).toBeNull();
  });

  it('prefers the latest started cue but falls back to an overlapping older cue', () => {
    const overlapping: ExternalSubtitleCue[] = [
      { startMs: 0, endMs: 10_000, text: 'long' },
      { startMs: 2_000, endMs: 4_000, text: 'short' },
    ];
    expect(selectExternalSubtitleCue(overlapping, 3_000)?.text).toBe('short');
    expect(selectExternalSubtitleCue(overlapping, 5_000)?.text).toBe('long');
  });
});

describe('external subtitle offset', () => {
  it('clamps to ±3600 s, rounds to 0.1 s and treats NaN as 0', () => {
    expect(clampExternalSubtitleOffset(1.26)).toBe(1.3);
    expect(clampExternalSubtitleOffset(-0.04)).toBe(-0);
    expect(clampExternalSubtitleOffset(9999)).toBe(
      EXTERNAL_SUBTITLE_OFFSET_MAX_SECONDS,
    );
    expect(clampExternalSubtitleOffset(-9999)).toBe(
      EXTERNAL_SUBTITLE_OFFSET_MIN_SECONDS,
    );
    expect(clampExternalSubtitleOffset(Number.NaN)).toBe(0);
    expect(clampExternalSubtitleOffset(1.2)).toBe(1.2);
  });

  it('formats the signed value in seconds and names its direction', () => {
    expect(formatExternalSubtitleOffset(1.2)).toBe('+1.2 s');
    expect(formatExternalSubtitleOffset(-0.3)).toBe('-0.3 s');
    expect(formatExternalSubtitleOffset(0)).toBe('0.0 s');
    expect(externalSubtitleOffsetDirection(2)).toBe('later');
    expect(externalSubtitleOffsetDirection(-2)).toBe('earlier');
    expect(externalSubtitleOffsetDirection(0)).toBe('exact');
  });

  it('shifts cue lookup by the offset: positive shows cues later', () => {
    const cues: ExternalSubtitleCue[] = [
      { startMs: 1_000, endMs: 2_000, text: 'hello' },
    ];
    // +1 s: the cue appears at 2 s and ends at 3 s.
    expect(selectExternalSubtitleCueAt(cues, 1_500, 1)).toBeNull();
    expect(selectExternalSubtitleCueAt(cues, 2_000, 1)?.text).toBe('hello');
    expect(selectExternalSubtitleCueAt(cues, 2_999, 1)?.text).toBe('hello');
    expect(selectExternalSubtitleCueAt(cues, 3_000, 1)).toBeNull();
    // -1 s: the cue appears at 0 s and ends at 1 s.
    expect(selectExternalSubtitleCueAt(cues, 0, -1)?.text).toBe('hello');
    expect(selectExternalSubtitleCueAt(cues, 999, -1)?.text).toBe('hello');
    expect(selectExternalSubtitleCueAt(cues, 1_000, -1)).toBeNull();
  });
});

describe('external subtitle two-line offset selection', () => {
  const primaryCues: ExternalSubtitleCue[] = [
    { startMs: 1_000, endMs: 2_000, text: 'primary one' },
    { startMs: 4_000, endMs: 5_000, text: 'primary two' },
  ];
  const secondaryCues: ExternalSubtitleCue[] = [
    { startMs: 1_000, endMs: 2_000, text: 'secondary one' },
    { startMs: 4_000, endMs: 5_000, text: 'secondary two' },
  ];

  it('uses the primary offset for the primary line and the secondary offset for the secondary line', () => {
    // At 1.2 s:
    // - primary +1 s shows nothing yet (starts at 2 s)
    // - secondary -0.5 s has already started at 0.5 s and ends at 1.5 s
    const lines = selectExternalSubtitleCuesAt({
      primaryCues,
      secondaryCues,
      timeMs: 1_200,
      primaryOffsetSeconds: 1,
      secondaryOffsetSeconds: -0.5,
    });
    expect(lines.primary).toBeNull();
    expect(lines.secondary?.text).toBe('secondary one');

    // At 2.5 s primary +1 s is showing; secondary -0.5 s ended at 1.5 s.
    const later = selectExternalSubtitleCuesAt({
      primaryCues,
      secondaryCues,
      timeMs: 2_500,
      primaryOffsetSeconds: 1,
      secondaryOffsetSeconds: -0.5,
    });
    expect(later.primary?.text).toBe('primary one');
    expect(later.secondary).toBeNull();
  });

  it('keeps lines independent when offsets are equal, opposite or absent', () => {
    const same = selectExternalSubtitleCuesAt({
      primaryCues,
      secondaryCues: null,
      timeMs: 1_500,
      primaryOffsetSeconds: 0,
      secondaryOffsetSeconds: 9,
    });
    expect(same.primary?.text).toBe('primary one');
    expect(same.secondary).toBeNull();

    const onlySecondary = selectExternalSubtitleCuesAt({
      primaryCues: null,
      secondaryCues,
      timeMs: 1_500,
      primaryOffsetSeconds: 9,
      secondaryOffsetSeconds: 0,
    });
    expect(onlySecondary.primary).toBeNull();
    expect(onlySecondary.secondary?.text).toBe('secondary one');
  });

  it('shows the secondary offset row only for a real secondary track that is not replaced by AI', () => {
    expect(
      externalSubtitleOffsetRowVisibility({
        hasPrimaryTrack: true,
        hasSecondaryTrack: false,
        aiActive: false,
      }),
    ).toEqual({ primary: true, secondary: false });
    expect(
      externalSubtitleOffsetRowVisibility({
        hasPrimaryTrack: true,
        hasSecondaryTrack: true,
        aiActive: false,
      }),
    ).toEqual({ primary: true, secondary: true });
    expect(
      externalSubtitleOffsetRowVisibility({
        hasPrimaryTrack: true,
        hasSecondaryTrack: true,
        aiActive: true,
      }),
    ).toEqual({ primary: true, secondary: false });
    expect(
      externalSubtitleOffsetRowVisibility({
        hasPrimaryTrack: false,
        hasSecondaryTrack: true,
        aiActive: false,
      }),
    ).toEqual({ primary: false, secondary: true });
    expect(
      externalSubtitleOffsetRowVisibility({
        hasPrimaryTrack: false,
        hasSecondaryTrack: true,
        aiActive: true,
      }),
    ).toEqual({ primary: false, secondary: false });
  });
});

describe('ZIP and file loading', () => {
  const srt = [
    '1',
    '00:00:01,000 --> 00:00:02,000',
    'First',
  ].join('\n');
  const vtt = [
    'WEBVTT',
    '',
    '00:01.000 --> 00:02.000',
    'Second',
  ].join('\n');

  it('loads a single .srt or .vtt file', () => {
    const track = parseExternalSubtitle('movie.srt', bytes(srt));
    expect(track.name).toBe('movie.srt');
    expect(track.cues).toEqual([
      { startMs: 1_000, endMs: 2_000, text: 'First' },
    ]);
    const result = inspectExternalSubtitleFile('movie.vtt', bytes(vtt));
    expect(result.kind).toBe('track');
    if (result.kind === 'track') {
      expect(result.track.cues[0]?.text).toBe('Second');
    }
  });

  it('lists valid files inside a ZIP and skips junk entries', () => {
    const archive = zip({
      'movie.srt': srt,
      'nested/other.vtt': vtt,
      '__MACOSX/._movie.srt': 'junk',
      'nested/._other.vtt': 'junk',
      'readme.txt': 'ignore me',
    });
    const entries = unzipExternalSubtitleEntries(archive);
    expect(entries.map((entry) => entry.name)).toEqual([
      'movie.srt',
      'nested/other.vtt',
    ]);

    const result = inspectExternalSubtitleFile('pack.zip', archive);
    expect(result.kind).toBe('choose');
    if (result.kind === 'choose') {
      expect(result.entries.map((entry) => entry.name)).toEqual([
        'movie.srt',
        'nested/other.vtt',
      ]);
      const chosen = parseExternalSubtitle(
        result.entries[1]!.name,
        result.entries[1]!.bytes,
      );
      expect(chosen.cues[0]?.text).toBe('Second');
    }
  });

  it('auto-loads a ZIP with exactly one valid subtitle', () => {
    const archive = zip({ 'sub/movie.srt': srt, '.___': 'x', 'x.txt': 'y' });
    const result = inspectExternalSubtitleFile('one.zip', archive);
    expect(result.kind).toBe('track');
    if (result.kind === 'track') {
      expect(result.track.cues[0]?.text).toBe('First');
    }
  });

  it('reports corrupt, empty and oversized archives/files clearly', () => {
    expectCode(
      () => inspectExternalSubtitleFile('empty.zip', bytes('not a zip')),
      'invalid-zip',
    );
    expectCode(
      () =>
        inspectExternalSubtitleFile(
          'junk.zip',
          zip({ '__MACOSX/._x.srt': 'junk', 'readme.txt': 'no' }),
        ),
      'zip-empty',
    );
    expectCode(
      () => inspectExternalSubtitleFile('movie.txt', bytes(srt)),
      'unsupported-type',
    );
    expectCode(
      () => inspectExternalSubtitleFile('empty.srt', new Uint8Array()),
      'empty-file',
    );
    expectCode(
      () =>
        inspectExternalSubtitleFile(
          'big.srt',
          new Uint8Array(EXTERNAL_SUBTITLE_MAX_FILE_BYTES + 1),
        ),
      'too-large',
    );

    const huge = new Uint8Array(EXTERNAL_SUBTITLE_MAX_ZIP_ENTRY_BYTES + 1);
    const bomb = zipSync({ 'big.srt': huge });
    expectCode(
      () => inspectExternalSubtitleFile('bomb.zip', bomb),
      'too-large',
    );
  });

  it('provides Vietnamese error copy for every code', () => {
    expect(externalSubtitleErrorCopy(new ExternalSubtitleError('too-large'))).toContain(
      'lớn',
    );
    expect(
      externalSubtitleErrorCopy(new ExternalSubtitleError('invalid-format')),
    ).toContain('định dạng');
    expect(externalSubtitleErrorCopy(new Error('boom'))).toContain('Không');
  });
});

describe('externalSubtitlePageKey', () => {
  it('normalizes the URL, drops the fragment and sorts query params', () => {
    expect(
      externalSubtitlePageKey('https://Example.COM/movie/1?ep=2#t=10'),
    ).toBe('https://example.com/movie/1?ep=2');
    expect(
      externalSubtitlePageKey(
        'https://films.example/watch?b=2&a=1&ep=3#frag',
      ),
    ).toBe('https://films.example/watch?a=1&b=2&ep=3');
    expect(externalSubtitlePageKey('http://localhost:3000/watch/abc')).toBe(
      'http://localhost:3000/watch/abc',
    );
    expect(
      externalSubtitlePageKey('https://films.example/watch?') ,
    ).toBe('https://films.example/watch');
  });

  it('drops tracking and volatile auth/session/expiry params but keeps meaningful ids', () => {
    expect(
      externalSubtitlePageKey(
        'https://films.example/watch?v=abc123&utm_source=news&utm_medium=email&fbclid=1&gclid=2&yclid=3&msclkid=4&mc_cid=5&mc_eid=6&igshid=7&_ga=8&_gl=9&ref=10&ref_src=11&token=12&access_token=13&expires=14&expire=15&sig=16&signature=17&auth=18&authkey=19&session=20&sessionid=21&phpsessid=22&nonce=23#t=5',
      ),
    ).toBe('https://films.example/watch?v=abc123');
    expect(
      externalSubtitlePageKey(
        'https://films.example/episode?id=42&ep=3&episode=3&p=2&watch=1&server=eu&utm_campaign=x',
      ),
    ).toBe(
      'https://films.example/episode?ep=3&episode=3&id=42&p=2&server=eu&watch=1',
    );
  });

  it('keeps distinct pages sharing a pathname but differing by meaningful query id', () => {
    const one = externalSubtitlePageKey(
      'https://films.example/watch?v=one&utm_source=a',
    );
    const two = externalSubtitlePageKey(
      'https://films.example/watch?v=two&utm_source=a',
    );
    expect(one).toBe('https://films.example/watch?v=one');
    expect(two).toBe('https://films.example/watch?v=two');
    expect(one).not.toBe(two);
  });

  it('treats the same page with rotating volatile params as one key', () => {
    const first = externalSubtitlePageKey(
      'https://films.example/watch?ep=2&token=aaa&utm_source=x',
    );
    const second = externalSubtitlePageKey(
      'https://films.example/watch?token=bbb&ep=2#player',
    );
    expect(first).toBe('https://films.example/watch?ep=2');
    expect(second).toBe(first);
  });

  it('returns null for invalid or non-web URLs', () => {
    expect(externalSubtitlePageKey('not a url')).toBeNull();
    expect(externalSubtitlePageKey('chrome://extensions')).toBeNull();
  });
});
