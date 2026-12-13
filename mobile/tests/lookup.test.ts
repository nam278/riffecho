/**
 * Mobile lookup (#183): gloss-plan routing (AI only on explicit AI /
 * auto + Ưu tiên AI), dictionary caps + session cache over native
 * HTTP, multi-word skipping the dictionary, the 500-char cap, and the
 * no-key hint path. The shared `lib/lookup` orchestrator owns ordering
 * and its memory-only result cache.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { clearLookupCache, lookupDictionary } from '@riff/lib/lookup';

const mocks = vi.hoisted(() => ({ nativeFetch: vi.fn() }));

vi.mock('@/platform/native-http', () => ({
  nativeFetch: mocks.nativeFetch,
}));

import {
  createMobileLookup,
  resolveMobileLookupGlossPlan,
  type LookupSettingsSnapshot,
} from '@/state/lookup';
import { resetAiCatalogCache } from '@/state/ai-config';

const dictionaryPayload = [
  {
    word: 'hello',
    phonetic: '',
    phonetics: [{ text: '' }, { text: '/həˈləʊ/' }],
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          { definition: 'def n1', example: 'ex n1' },
          { definition: 'def n2' },
          { definition: 'def n3 extra' },
        ],
      },
      {
        partOfSpeech: 'verb',
        definitions: [{ definition: 'def v1' }, { definition: 'def v2' }],
      },
      {
        partOfSpeech: 'interjection',
        definitions: [{ definition: 'def i1' }, { definition: 'def i2' }],
      },
      {
        partOfSpeech: 'adjective',
        definitions: [{ definition: 'def a1 should be capped out' }],
      },
    ],
  },
];

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function baseSettings(
  overrides: Partial<LookupSettingsSnapshot> = {},
): LookupSettingsSnapshot {
  return {
    translationEnabled: true,
    translationSource: 'ai',
    preferAiOverOnDevice: false,
    aiProvider: 'gemini',
    aiModel: '',
    aiEffort: '',
    aiManualBaseUrl: '',
    ...overrides,
  };
}

function storageWithKey(key: string | null) {
  return { getAiKey: vi.fn(async () => key) };
}

beforeEach(() => {
  vi.clearAllMocks();
  clearLookupCache();
  resetAiCatalogCache();
  mocks.nativeFetch.mockImplementation(async (url: string) => {
    if (url.includes('api.dictionaryapi.dev')) {
      return jsonResponse(200, dictionaryPayload);
    }
    if (url.includes('chat/completions')) {
      return jsonResponse(200, {
        choices: [{ message: { content: 'nghĩa tiếng Việt' } }],
      });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
});

describe('resolveMobileLookupGlossPlan', () => {
  it('routes explicit AI and auto + Ưu tiên AI to AI, everything else to none', () => {
    expect(
      resolveMobileLookupGlossPlan(
        baseSettings({ translationSource: 'ai' }),
      ).primary,
    ).toBe('ai');
    expect(
      resolveMobileLookupGlossPlan(
        baseSettings({
          translationSource: 'auto',
          preferAiOverOnDevice: true,
        }),
      ).primary,
    ).toBe('ai');
    // A legacy stored on-device source resolves as auto on mobile.
    expect(
      resolveMobileLookupGlossPlan(
        baseSettings({
          translationSource: 'on-device',
          preferAiOverOnDevice: true,
        }),
      ).primary,
    ).toBe('ai');
    expect(
      resolveMobileLookupGlossPlan(
        baseSettings({ translationSource: 'auto' }),
      ).primary,
    ).toBe('none');
    expect(
      resolveMobileLookupGlossPlan(
        baseSettings({ translationSource: 'youtube' }),
      ).primary,
    ).toBe('none');
    expect(
      resolveMobileLookupGlossPlan(
        baseSettings({
          translationSource: 'ai',
          translationEnabled: false,
        }),
      ).primary,
    ).toBe('none');
  });
});

describe('lookupDictionary via injected fetch (shared lib, no fork)', () => {
  it('caps at 3 meanings × 2 definitions (6) with phonetic fallback', async () => {
    const dictionary = await lookupDictionary('hello', mocks.nativeFetch);
    expect(dictionary.phonetic).toBe('/həˈləʊ/');
    expect(dictionary.definitions).toHaveLength(6);
    expect(dictionary.definitions.map((d) => d.partOfSpeech)).toEqual([
      'noun',
      'noun',
      'verb',
      'verb',
      'interjection',
      'interjection',
    ]);
    expect(dictionary.definitions[0]?.example).toBe('ex n1');
  });

  it('never calls the dictionary for multi-word text', async () => {
    const dictionary = await lookupDictionary(
      'give it a try',
      mocks.nativeFetch,
    );
    expect(dictionary.definitions).toEqual([]);
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('treats a 404 as a soft empty dictionary and caches it', async () => {
    mocks.nativeFetch.mockImplementation(async () =>
      jsonResponse(404, { title: 'No Definitions Found' }),
    );
    const first = await lookupDictionary('zzqq', mocks.nativeFetch);
    const second = await lookupDictionary('zzqq', mocks.nativeFetch);
    expect(first.definitions).toEqual([]);
    expect(second.definitions).toEqual([]);
    expect(mocks.nativeFetch).toHaveBeenCalledTimes(1);
  });

  it('throws rate-limit on 429 and too-long beyond 500 chars (no fetch)', async () => {
    mocks.nativeFetch.mockImplementation(async () => jsonResponse(429, {}));
    await expect(
      lookupDictionary('hello', mocks.nativeFetch),
    ).rejects.toMatchObject({ code: 'rate-limit' });
    const callsBefore = mocks.nativeFetch.mock.calls.length;
    await expect(
      lookupDictionary('x'.repeat(501), mocks.nativeFetch),
    ).rejects.toMatchObject({ code: 'too-long' });
    expect(mocks.nativeFetch.mock.calls.length).toBe(callsBefore);
  });
});

describe('createMobileLookup', () => {
  it('single word: dictionary definitions + AI gloss', async () => {
    const lookup = createMobileLookup({
      storage: storageWithKey('test-key'),
      settings: baseSettings(),
      sessionId: 'session-1',
    });
    const result = await lookup('hello');
    expect(result.translation).toBe('nghĩa tiếng Việt');
    expect(result.glossSource).toBe('ai');
    expect(result.definitions.length).toBeGreaterThan(0);
    expect(result.phonetic).toBe('/həˈləʊ/');
  });

  it('phrase: AI gloss without any dictionary request', async () => {
    const lookup = createMobileLookup({
      storage: storageWithKey('test-key'),
      settings: baseSettings(),
      sessionId: 'session-1',
    });
    const result = await lookup('give it a try');
    expect(result.translation).toBe('nghĩa tiếng Việt');
    expect(result.definitions).toEqual([]);
    const urls = mocks.nativeFetch.mock.calls.map((call) => String(call[0]));
    expect(urls.some((url) => url.includes('dictionaryapi.dev'))).toBe(false);
    expect(urls.some((url) => url.includes('chat/completions'))).toBe(true);
  });

  it('AI source without a key keeps definitions and the missing-key hint', async () => {
    const lookup = createMobileLookup({
      storage: storageWithKey(null),
      settings: baseSettings(),
      sessionId: 'session-1',
    });
    const result = await lookup('hello');
    expect(result.translation).toBeNull();
    expect(result.glossSource).toBe('none');
    expect(result.glossHint).toBe('ai-missing-key');
    expect(result.definitions.length).toBeGreaterThan(0);
    const urls = mocks.nativeFetch.mock.calls.map((call) => String(call[0]));
    expect(urls.some((url) => url.includes('chat/completions'))).toBe(false);
  });

  it('youtube source never calls AI', async () => {
    const lookup = createMobileLookup({
      storage: storageWithKey('test-key'),
      settings: baseSettings({ translationSource: 'youtube' }),
      sessionId: 'session-1',
    });
    const result = await lookup('hello');
    expect(result.translation).toBeNull();
    expect(result.glossSource).toBe('none');
    const urls = mocks.nativeFetch.mock.calls.map((call) => String(call[0]));
    expect(urls.some((url) => url.includes('chat/completions'))).toBe(false);
  });

  it('blocks >500 chars before any network call', async () => {
    const lookup = createMobileLookup({
      storage: storageWithKey('test-key'),
      settings: baseSettings(),
      sessionId: 'session-1',
    });
    await expect(lookup('x'.repeat(501))).rejects.toMatchObject({
      code: 'too-long',
    });
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('serves a repeat lookup with a gloss from the session cache', async () => {
    const lookup = createMobileLookup({
      storage: storageWithKey('test-key'),
      settings: baseSettings(),
      sessionId: 'session-1',
    });
    await lookup('hello');
    const callsAfterFirst = mocks.nativeFetch.mock.calls.length;
    const again = await lookup('hello');
    expect(again.translation).toBe('nghĩa tiếng Việt');
    expect(mocks.nativeFetch.mock.calls.length).toBe(callsAfterFirst);
  });
});
