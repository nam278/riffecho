import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  LookupError,
  LookupGlossError,
  clearLookupCache,
  expandWordAt,
  isLookupAiGlossRequest,
  isLookupAiGlossResponse,
  isLookupDictionaryRequest,
  isLookupDictionaryResponse,
  isLookupResult,
  isLookupTextValid,
  isLookupTtsRequest,
  isLookupTtsResponse,
  isSingleWord,
  lookupDictionary,
  lookupText,
  normalizeLookupText,
  wordAtPointInText,
  resolveLookupGlossPlan,
  type LookupDictionary,
  type LookupGlossPlan,
  type LookupTextOptions,
} from '@/lib/lookup';

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function dictionaryPayload() {
  return [
    {
      word: 'try',
      phonetic: '/traɪ/',
      phonetics: [{ text: '/traɪ/' }],
      meanings: [
        {
          partOfSpeech: 'verb',
          definitions: [
            { definition: 'make an attempt', example: 'try again' },
            { definition: 'test something' },
          ],
        },
        {
          partOfSpeech: 'noun',
          definitions: [{ definition: 'an attempt' }],
        },
      ],
    },
  ];
}

const DICTIONARY: LookupDictionary = {
  text: 'try',
  phonetic: '/traɪ/',
  definitions: [
    {
      partOfSpeech: 'verb',
      definition: 'make an attempt',
      example: 'try again',
    },
  ],
};

const ON_DEVICE: LookupGlossPlan = {
  primary: 'on-device',
  fallback: null,
  hint: null,
};

function options(
  overrides: Partial<LookupTextOptions> = {},
): LookupTextOptions {
  return {
    plan: ON_DEVICE,
    dictionary: vi.fn(async () => DICTIONARY),
    translate: vi.fn(async () => 'thử'),
    ...overrides,
  };
}

describe('normalizeLookupText', () => {
  it('collapses whitespace and trims surrounding punctuation', () => {
    expect(normalizeLookupText('  "give   it a try."  ')).toBe('give it a try');
    expect(normalizeLookupText('(word)')).toBe('word');
    expect(normalizeLookupText('well-known')).toBe('well-known');
    expect(normalizeLookupText("don't")).toBe("don't");
  });

  it('enforces the lookup length limits', () => {
    expect(isLookupTextValid('')).toBe(false);
    expect(isLookupTextValid('word')).toBe(true);
    expect(isLookupTextValid('a'.repeat(500))).toBe(true);
    expect(isLookupTextValid('a'.repeat(501))).toBe(false);
  });

  it('distinguishes words from phrases', () => {
    expect(isSingleWord('try')).toBe(true);
    expect(isSingleWord("don't")).toBe(true);
    expect(isSingleWord('well-known')).toBe(true);
    expect(isSingleWord('give it a try')).toBe(false);
  });
});

describe('resolveLookupGlossPlan', () => {
  const base = {
    translationEnabled: true,
    source: 'auto' as const,
    preferAiOverOnDevice: false,
    onDeviceAvailable: true,
  };

  it('keeps the local gloss while transcript translation is off', () => {
    expect(
      resolveLookupGlossPlan({
        ...base,
        translationEnabled: false,
        source: 'ai',
      }),
    ).toEqual(ON_DEVICE);
    expect(
      resolveLookupGlossPlan({
        ...base,
        translationEnabled: false,
        onDeviceAvailable: false,
      }),
    ).toEqual({
      primary: 'none',
      fallback: null,
      hint: 'on-device-unavailable',
    });
  });

  it('uses explicit AI only, with no silent fallback', () => {
    expect(resolveLookupGlossPlan({ ...base, source: 'ai' })).toEqual({
      primary: 'ai',
      fallback: null,
      hint: null,
    });
  });

  it('tries AI before on-device only for auto + Ưu tiên AI', () => {
    expect(
      resolveLookupGlossPlan({
        ...base,
        preferAiOverOnDevice: true,
        onDeviceAvailable: true,
      }),
    ).toEqual({ primary: 'ai', fallback: 'on-device', hint: null });
    expect(
      resolveLookupGlossPlan({
        ...base,
        preferAiOverOnDevice: true,
        onDeviceAvailable: false,
      }),
    ).toEqual({ primary: 'ai', fallback: null, hint: null });
  });

  it('defaults to on-device for auto, on-device and YouTube', () => {
    expect(resolveLookupGlossPlan(base)).toEqual(ON_DEVICE);
    expect(resolveLookupGlossPlan({ ...base, source: 'on-device' })).toEqual(
      ON_DEVICE,
    );
    expect(resolveLookupGlossPlan({ ...base, source: 'youtube' })).toEqual(
      ON_DEVICE,
    );
    expect(
      resolveLookupGlossPlan({ ...base, onDeviceAvailable: false }),
    ).toEqual({
      primary: 'none',
      fallback: null,
      hint: 'on-device-unavailable',
    });
  });
});

describe('lookupDictionary', () => {
  beforeEach(() => {
    clearLookupCache();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearLookupCache();
  });

  it('fetches definitions and phonetics for a word', async () => {
    fetchMock.mockResolvedValue(jsonResponse(dictionaryPayload()));

    const result = await lookupDictionary('  Try. ');

    expect(result).toMatchObject({
      text: 'Try',
      phonetic: '/traɪ/',
    });
    expect(result.definitions).toHaveLength(3);
    expect(result.definitions[0]).toEqual({
      partOfSpeech: 'verb',
      definition: 'make an attempt',
      example: 'try again',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('api.dictionaryapi.dev'),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it('skips the dictionary for phrases', async () => {
    const result = await lookupDictionary('give it a try');

    expect(result).toEqual({
      text: 'give it a try',
      phonetic: null,
      definitions: [],
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a selection over the cap before fetching', async () => {
    await expect(lookupDictionary('a'.repeat(501))).rejects.toMatchObject({
      code: 'too-long',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('treats a dictionary miss as an empty dictionary', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ title: 'Not Found' }, 404));

    await expect(lookupDictionary('try')).resolves.toEqual({
      text: 'try',
      phonetic: null,
      definitions: [],
    });
  });

  it('keeps quota and transport failures for the retry UI', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 429));

    await expect(lookupDictionary('try')).rejects.toMatchObject({
      code: 'rate-limit',
    });
  });

  it('caches a dictionary result for the session', async () => {
    fetchMock.mockResolvedValue(jsonResponse(dictionaryPayload()));

    await lookupDictionary('try');
    await lookupDictionary('try');

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('lookupText', () => {
  beforeEach(() => {
    clearLookupCache();
  });

  afterEach(() => {
    clearLookupCache();
  });

  it('combines dictionary details with the on-device gloss', async () => {
    const dictionary = vi.fn(async () => DICTIONARY);
    const translate = vi.fn(async () => 'thử');
    const result = await lookupText(
      '  Try. ',
      options({ dictionary, translate }),
    );

    expect(result).toEqual({
      text: 'Try',
      translation: 'thử',
      phonetic: '/traɪ/',
      definitions: DICTIONARY.definitions,
      glossSource: 'on-device',
      glossHint: null,
      aiFallback: false,
    });
    expect(dictionary).toHaveBeenCalledWith('Try');
    expect(translate).toHaveBeenCalledWith('on-device', 'Try');
  });

  it('uses on-device for phrases without a dictionary call', async () => {
    const dictionary = vi.fn();
    const translate = vi.fn(async () => 'thử');
    const result = await lookupText(
      'give it a try',
      options({ dictionary, translate }),
    );

    expect(dictionary).not.toHaveBeenCalled();
    expect(translate).toHaveBeenCalledWith('on-device', 'give it a try');
    expect(result).toEqual({
      text: 'give it a try',
      translation: 'thử',
      phonetic: null,
      definitions: [],
      glossSource: 'on-device',
      glossHint: null,
      aiFallback: false,
    });
  });

  it('resolves a phrase through AI without the dictionary', async () => {
    const dictionary = vi.fn();
    const translate = vi.fn(async () => 'thử AI');
    const result = await lookupText(
      'give it a try',
      options({
        plan: { primary: 'ai', fallback: null, hint: null },
        dictionary,
        translate,
      }),
    );

    expect(dictionary).not.toHaveBeenCalled();
    expect(translate).toHaveBeenCalledWith('ai', 'give it a try');
    expect(result).toMatchObject({
      translation: 'thử AI',
      definitions: [],
      glossSource: 'ai',
    });
  });

  it('uses AI when the plan chose it', async () => {
    const translate = vi.fn(async () => 'thử');
    const result = await lookupText(
      'try',
      options({
        plan: { primary: 'ai', fallback: null, hint: null },
        translate,
      }),
    );

    expect(result).toMatchObject({
      translation: 'thử',
      glossSource: 'ai',
      glossHint: null,
      aiFallback: false,
    });
    expect(translate).toHaveBeenCalledWith('ai', 'try');
  });

  it('keeps definitions and explains an explicit AI failure', async () => {
    const translate = vi.fn(async () => {
      throw new LookupGlossError('failed');
    });
    const result = await lookupText(
      'try',
      options({
        plan: { primary: 'ai', fallback: null, hint: null },
        translate,
      }),
    );

    expect(result).toMatchObject({
      translation: null,
      definitions: DICTIONARY.definitions,
      glossSource: 'none',
      glossHint: 'ai-failed',
      aiFallback: false,
    });
  });

  it('points explicit AI without a key at Settings', async () => {
    const translate = vi.fn(async () => {
      throw new LookupGlossError('not-configured');
    });
    const result = await lookupText(
      'try',
      options({
        plan: { primary: 'ai', fallback: null, hint: null },
        translate,
      }),
    );

    expect(result.glossHint).toBe('ai-missing-key');
  });

  it('falls back to on-device after preferred AI fails', async () => {
    const translate = vi.fn(async (source: 'ai' | 'on-device') => {
      if (source === 'ai') {
        throw new LookupGlossError('failed');
      }
      return 'thử';
    });
    const result = await lookupText(
      'try',
      options({
        plan: { primary: 'ai', fallback: 'on-device', hint: null },
        translate,
      }),
    );

    expect(result).toMatchObject({
      translation: 'thử',
      glossSource: 'on-device',
      glossHint: 'ai-failed',
      aiFallback: true,
    });
    expect(translate.mock.calls).toEqual([
      ['ai', 'try'],
      ['on-device', 'try'],
    ]);
  });

  it('marks a missing key when preferred AI falls back', async () => {
    const translate = vi.fn(async (source: 'ai' | 'on-device') => {
      if (source === 'ai') {
        throw new LookupGlossError('not-configured');
      }
      return 'thử';
    });
    const result = await lookupText(
      'try',
      options({
        plan: { primary: 'ai', fallback: 'on-device', hint: null },
        translate,
      }),
    );

    expect(result).toMatchObject({
      glossSource: 'on-device',
      glossHint: 'ai-missing-key',
      aiFallback: true,
    });
  });

  it('explains an on-device failure without losing definitions', async () => {
    const translate = vi.fn(async () => {
      throw new Error('model failed');
    });
    const result = await lookupText('try', options({ translate }));

    expect(result).toMatchObject({
      translation: null,
      definitions: DICTIONARY.definitions,
      glossHint: 'on-device-failed',
    });
  });

  it('keeps a dictionary miss soft when no gloss is available', async () => {
    const result = await lookupText(
      'try',
      options({
        plan: { primary: 'none', fallback: null, hint: 'on-device-unavailable' },
        dictionary: vi.fn(async () => ({
          text: 'try',
          phonetic: null,
          definitions: [],
        })),
      }),
    );

    expect(result).toMatchObject({
      translation: null,
      definitions: [],
      glossSource: 'none',
      glossHint: 'on-device-unavailable',
    });
  });

  it('keeps a translation when the dictionary transport fails', async () => {
    const result = await lookupText(
      'try',
      options({
        dictionary: vi.fn(async () => {
          throw new LookupError('network');
        }),
      }),
    );

    expect(result).toMatchObject({
      translation: 'thử',
      definitions: [],
      phonetic: null,
    });
  });

  it('surfaces a dictionary transport error when there is no gloss', async () => {
    await expect(
      lookupText(
        'try',
        options({
          plan: { primary: 'none', fallback: null, hint: 'on-device-unavailable' },
          dictionary: vi.fn(async () => {
            throw new LookupError('network');
          }),
        }),
      ),
    ).rejects.toMatchObject({ code: 'network' });
  });

  it('caches only results with a translation', async () => {
    const dictionary = vi.fn(async () => DICTIONARY);
    const translate = vi.fn(async () => 'thử');

    await lookupText('try', options({ dictionary, translate }));
    await lookupText('try', options({ dictionary, translate }));
    expect(dictionary).toHaveBeenCalledTimes(1);
    expect(translate).toHaveBeenCalledTimes(1);

    const noGlossDictionary = vi.fn(async () => DICTIONARY);
    const noGlossPlan: LookupGlossPlan = {
      primary: 'none',
      fallback: null,
      hint: 'on-device-unavailable',
    };
    await lookupText(
      'try',
      options({
        plan: noGlossPlan,
        dictionary: noGlossDictionary,
        translate: vi.fn(),
      }),
    );
    await lookupText(
      'try',
      options({
        plan: noGlossPlan,
        dictionary: noGlossDictionary,
        translate: vi.fn(),
      }),
    );
    expect(noGlossDictionary).toHaveBeenCalledTimes(2);
  });

  it('accepts a 500-character phrase and rejects 501', async () => {
    const atLimit = `${'a'.repeat(496)} bcd`;
    const overLimit = `${'a'.repeat(497)} bcd`;

    expect(atLimit).toHaveLength(500);
    expect(overLimit).toHaveLength(501);

    await expect(
      lookupText(atLimit, options({ translate: vi.fn(async () => 'thử') })),
    ).resolves.toMatchObject({ translation: 'thử' });
    await expect(lookupText(overLimit, options())).rejects.toMatchObject({
      code: 'too-long',
    });
  });

  it('rejects an empty or too-long selection before fetching', async () => {
    await expect(lookupText('   ', options())).rejects.toMatchObject({
      code: 'empty',
    });

    const dictionary = vi.fn();
    const translate = vi.fn();
    await expect(
      lookupText('a'.repeat(501), options({ dictionary, translate })),
    ).rejects.toMatchObject({ code: 'too-long' });
    expect(dictionary).not.toHaveBeenCalled();
    expect(translate).not.toHaveBeenCalled();
  });
});

describe('lookup bridge messages', () => {
  it('guards the dictionary request and response', () => {
    expect(
      isLookupDictionaryRequest({ type: 'LOOKUP_DICTIONARY', text: 'try' }),
    ).toBe(true);
    expect(isLookupDictionaryRequest({ type: 'LOOKUP_DICTIONARY' })).toBe(false);
    expect(isLookupDictionaryRequest({ type: 'LOOKUP_TEXT', text: 'try' })).toBe(
      false,
    );

    expect(
      isLookupDictionaryResponse({
        ok: true,
        dictionary: {
          text: 'try',
          phonetic: '/traɪ/',
          definitions: [],
        },
      }),
    ).toBe(true);
    expect(
      isLookupDictionaryResponse({
        ok: true,
        dictionary: { text: 'try', definitions: [] },
      }),
    ).toBe(false);
    expect(
      isLookupDictionaryResponse({ ok: false, error: 'rate-limit' }),
    ).toBe(true);
    expect(
      isLookupDictionaryResponse({ ok: false, error: 'too-long' }),
    ).toBe(true);
    expect(isLookupDictionaryResponse({ ok: false, error: 'boom' })).toBe(
      false,
    );
  });

  it('guards the AI gloss request and response', () => {
    expect(
      isLookupAiGlossRequest({ type: 'LOOKUP_AI_GLOSS', text: 'try' }),
    ).toBe(true);
    expect(isLookupAiGlossRequest({ type: 'LOOKUP_AI_GLOSS' })).toBe(false);
    expect(
      isLookupAiGlossResponse({ ok: true, translation: 'thử' }),
    ).toBe(true);
    expect(isLookupAiGlossResponse({ ok: true, translation: '' })).toBe(false);
    expect(
      isLookupAiGlossResponse({ ok: false, error: 'not-configured' }),
    ).toBe(true);
    expect(isLookupAiGlossResponse({ ok: false, error: 'boom' })).toBe(false);
  });

  it('guards the TTS request and response', () => {
    expect(isLookupTtsRequest({ type: 'LOOKUP_TTS', text: 'try' })).toBe(true);
    expect(isLookupTtsRequest({ type: 'LOOKUP_TTS' })).toBe(false);
    expect(isLookupTtsRequest({ type: 'LOOKUP_TTS', text: 42 })).toBe(false);

    expect(
      isLookupTtsResponse({
        ok: true,
        audioBase64: 'QUJD',
        mimeType: 'audio/wav',
      }),
    ).toBe(true);
    expect(
      isLookupTtsResponse({ ok: true, audioBase64: '', mimeType: 'audio/wav' }),
    ).toBe(false);
    expect(
      isLookupTtsResponse({ ok: true, audioBase64: 'QUJD', mimeType: '' }),
    ).toBe(false);
    expect(
      isLookupTtsResponse({
        ok: true,
        audioBase64: 'QUJD',
        mimeType: 'audio/wav',
        engine: 'kitten',
        hint: 'note',
      }),
    ).toBe(true);
    expect(
      isLookupTtsResponse({
        ok: true,
        audioBase64: 'QUJD',
        mimeType: 'audio/wav',
        engine: 'other',
      }),
    ).toBe(false);
    expect(
      isLookupTtsResponse({
        ok: true,
        audioBase64: 'QUJD',
        mimeType: 'audio/wav',
        hint: 3,
      }),
    ).toBe(false);
    for (const reason of [
      'disabled',
      'not-configured',
      'failed',
      'local-failed',
    ] as const) {
      expect(isLookupTtsResponse({ ok: false, reason })).toBe(true);
    }
    expect(isLookupTtsResponse({ ok: false, reason: 'boom' })).toBe(false);
  });

  it('guards results from the page lookup ports', () => {
    expect(
      isLookupResult({
        text: 'try',
        translation: 'thử',
        phonetic: '/traɪ/',
        definitions: [],
        glossSource: 'on-device',
        glossHint: null,
        aiFallback: false,
      }),
    ).toBe(true);
    expect(
      isLookupResult({
        text: 'try',
        translation: null,
        phonetic: null,
        definitions: [],
        glossSource: 'none',
        glossHint: 'on-device-unavailable',
        aiFallback: false,
      }),
    ).toBe(true);
    expect(
      isLookupResult({
        text: 'try',
        translation: 'thử',
        definitions: [],
        glossSource: 'nope',
        glossHint: null,
        aiFallback: false,
      }),
    ).toBe(false);
  });
});

describe('expandWordAt (#210 tap lookup)', () => {
  it('expands to the word under any caret position inside it', () => {
    const text = 'hello, world';
    expect(expandWordAt(text, 0)).toBe('hello');
    expect(expandWordAt(text, 2)).toBe('hello');
    expect(expandWordAt(text, 5)).toBe('hello');
    expect(expandWordAt(text, 8)).toBe('world');
    expect(expandWordAt(text, text.length)).toBe('world');
  });

  it('keeps internal apostrophes and hyphens, drops edge glue', () => {
    expect(expandWordAt("i don't know", 4)).toBe("don't");
    expect(expandWordAt('a well-known fact', 5)).toBe('well-known');
    expect(expandWordAt("the dogs' owner", 7)).toBe('dogs');
    expect(expandWordAt('tiếng Việt', 7)).toBe('Việt');
  });

  it('returns empty on whitespace/punctuation away from a word', () => {
    expect(expandWordAt('hello,  world', 6)).toBe('');
    expect(expandWordAt('...hi', 1)).toBe('');
    expect(expandWordAt('', 0)).toBe('');
  });
});

describe('wordAtPointInText (tap geometry fallback)', () => {
  const text = 'hello world';
  const rects = [...text].map((_, i) => ({
    left: i * 10,
    right: i * 10 + 10,
    top: 0,
    bottom: 10,
  }));

  it('expands the character containing the point', () => {
    expect(wordAtPointInText(text, rects, 15, 5)).toBe('hello');
    expect(wordAtPointInText(text, rects, 85, 5)).toBe('world');
  });

  it('falls back to the nearest character within tolerance', () => {
    // Just below the line, under the second letter of "world".
    expect(wordAtPointInText(text, rects, 75, 25)).toBe('world');
  });

  it('returns empty far from any character or without rects', () => {
    expect(wordAtPointInText(text, rects, 500, 5)).toBe('');
    expect(wordAtPointInText(text, [], 15, 5)).toBe('');
    expect(wordAtPointInText('', rects, 15, 5)).toBe('');
  });
});

describe('lookupText dictionary partial', () => {
  beforeEach(() => {
    clearLookupCache();
  });

  afterEach(() => {
    clearLookupCache();
  });

  it('fires onDictionaryReady with definitions while the AI gloss is pending', async () => {
    let resolveGloss: ((value: string) => void) | undefined;
    const glossPromise = new Promise<string>((resolve) => {
      resolveGloss = resolve;
    });
    const translate = vi.fn(() => glossPromise);
    const dictionary = vi.fn(async () => DICTIONARY);
    const onDictionaryReady = vi.fn();

    const pending = lookupText(
      'try',
      options({
        plan: { primary: 'ai', fallback: null, hint: null },
        dictionary,
        translate,
        onDictionaryReady,
      }),
    );
    await vi.waitFor(() => {
      expect(onDictionaryReady).toHaveBeenCalledTimes(1);
    });
    expect(onDictionaryReady.mock.calls[0]?.[0]).toMatchObject({
      text: 'try',
      translation: null,
      phonetic: '/traɪ/',
      definitions: DICTIONARY.definitions,
      glossSource: 'none',
    });

    resolveGloss?.('thử');
    const result = await pending;
    expect(result.translation).toBe('thử');
    expect(result.glossSource).toBe('ai');
  });
});
