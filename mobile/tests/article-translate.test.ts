/**
 * Article paragraph translation (#221, mobile spec §6.10): the
 * rule-11 gate for non-YouTube text on mobile. AI runs only on an
 * explicit AI source or `auto` + Ưu tiên AI (the shared lookup gloss
 * plan); every insufficient branch returns a visible reason with
 * ZERO network calls (and, for the no-AI-route branches, not even a
 * key read) — paragraph text is never sent silently.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ nativeFetch: vi.fn() }));

vi.mock('@/platform/native-http', () => ({
  nativeFetch: mocks.nativeFetch,
}));

import type { AiCompleteFn } from '@/state/ai-translation';
import {
  articleParagraphAnswerKey,
  createArticleParagraphCache,
  translateArticleParagraph,
  type ArticleTranslateSettings,
} from '@/state/article-translate';
import type { LookupSettingsSnapshot } from '@/state/lookup';
import { resetAiCatalogCache } from '@/state/ai-config';
import { sentenceExplanationCacheKey } from '@riff/lib/sentence-explain';

function baseSettings(
  overrides: Partial<LookupSettingsSnapshot> = {},
): ArticleTranslateSettings {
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

function storageWithAnswer(
  answer: string | null,
  write: (cacheKey: string, text: string) => Promise<void> = async () =>
    undefined,
) {
  return {
    getAiKey: vi.fn(async () => 'test-key'),
    getAiAnswer: vi.fn(async () => answer),
    putAiAnswer: vi.fn(write),
  };
}

const PARAGRAPH = 'Climate talks resume today in the capital.';

beforeEach(() => {
  vi.clearAllMocks();
  resetAiCatalogCache();
  mocks.nativeFetch.mockImplementation(async () =>
    new Response(
      JSON.stringify({
        choices: [{ message: { content: 'Các cuộc đàm phán khí hậu tiếp tục hôm nay.' } }],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ),
  );
});

describe('rule-11 gate: insufficient branches make no network call', () => {
  it('auto without Ưu tiên AI: visible reason, no key read, no fetch', async () => {
    const storage = storageWithKey('test-key');
    const outcome = await translateArticleParagraph({
      text: PARAGRAPH,
      settings: baseSettings({ translationSource: 'auto' }),
      storage,
      sessionId: 's1',
    });

    expect(outcome.status).toBe('unavailable');
    if (outcome.status === 'unavailable') {
      expect(outcome.reason).toContain('Ưu tiên AI');
    }
    expect(storage.getAiKey).not.toHaveBeenCalled();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('youtube source: visible reason, no key read, no fetch', async () => {
    const storage = storageWithKey('test-key');
    const outcome = await translateArticleParagraph({
      text: PARAGRAPH,
      settings: baseSettings({ translationSource: 'youtube' }),
      storage,
      sessionId: 's1',
    });

    expect(outcome.status).toBe('unavailable');
    if (outcome.status === 'unavailable') {
      expect(outcome.reason).toContain('YouTube');
    }
    expect(storage.getAiKey).not.toHaveBeenCalled();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('translation disabled: visible reason, no key read, no fetch', async () => {
    const storage = storageWithKey('test-key');
    const outcome = await translateArticleParagraph({
      text: PARAGRAPH,
      settings: baseSettings({ translationEnabled: false }),
      storage,
      sessionId: 's1',
    });

    expect(outcome.status).toBe('unavailable');
    if (outcome.status === 'unavailable') {
      expect(outcome.reason).toContain('Chưa bật dịch');
    }
    expect(storage.getAiKey).not.toHaveBeenCalled();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('explicit AI without a key: not-configured reason, still no fetch', async () => {
    const storage = storageWithKey(null);
    const outcome = await translateArticleParagraph({
      text: PARAGRAPH,
      settings: baseSettings(),
      storage,
      sessionId: 's1',
    });

    expect(outcome.status).toBe('unavailable');
    if (outcome.status === 'unavailable') {
      expect(outcome.reason).toContain('Chưa cấu hình');
    }
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });
});

describe('translateArticleParagraph with AI configured', () => {
  it('explicit AI sends exactly the tapped paragraph and returns its translation', async () => {
    const seen: Array<{ role: string; content: string }> = [];
    let calls = 0;
    const completeFn: AiCompleteFn = async (_provider, input) => {
      calls += 1;
      for (const message of input.messages) {
        seen.push({ role: message.role, content: message.content });
      }
      return {
        text: 'Các cuộc đàm phán khí hậu tiếp tục hôm nay.',
        model: 'gemini-3.5-flash-lite',
        usage: null,
      };
    };

    const outcome = await translateArticleParagraph({
      text: PARAGRAPH,
      settings: baseSettings(),
      storage: storageWithKey('test-key'),
      sessionId: 's1',
      completeFn,
    });

    expect(outcome).toEqual({
      status: 'done',
      text: 'Các cuộc đàm phán khí hậu tiếp tục hôm nay.',
    });
    expect(calls).toBe(1);
    expect(seen).toHaveLength(2);
    // Payload exclusivity (#221, pinned like #222): the user
    // message is exactly the tapped paragraph — no neighbour text,
    // no context, no history rides along.
    expect(seen[1]).toEqual({ role: 'user', content: PARAGRAPH });
    expect(seen[1]?.content).not.toContain('unrelated-front-door text');
  });

  it('auto + Ưu tiên AI with a key also translates', async () => {
    const outcome = await translateArticleParagraph({
      text: PARAGRAPH,
      settings: baseSettings({
        translationSource: 'auto',
        preferAiOverOnDevice: true,
      }),
      storage: storageWithKey('test-key'),
      sessionId: 's1',
    });

    expect(outcome.status).toBe('done');
    expect(mocks.nativeFetch).toHaveBeenCalled();
  });

  it('maps a transport failure to a visible failed reason', async () => {
    const completeFn: AiCompleteFn = async () => {
      throw new Error('socket boom');
    };
    const outcome = await translateArticleParagraph({
      text: PARAGRAPH,
      settings: baseSettings(),
      storage: storageWithKey('test-key'),
      sessionId: 's1',
      completeFn,
    });

    expect(outcome.status).toBe('failed');
    if (outcome.status === 'failed') {
      expect(outcome.reason.length).toBeGreaterThan(0);
    }
  });

  it('reuses a persisted paragraph translation without calling the provider', async () => {
    const completeFn: AiCompleteFn = vi.fn(async () => {
      throw new Error('must not be called');
    });
    const outcome = await translateArticleParagraph({
      text: PARAGRAPH,
      settings: baseSettings(),
      storage: storageWithAnswer('Bản dịch lưu trên máy.'),
      sessionId: 's1',
      completeFn,
    });

    expect(outcome).toEqual({ status: 'done', text: 'Bản dịch lưu trên máy.' });
    expect(completeFn).not.toHaveBeenCalled();
  });

  it('persists a new translation under the resolved model identity', async () => {
    const write = vi.fn(async () => undefined);
    const outcome = await translateArticleParagraph({
      text: PARAGRAPH,
      settings: baseSettings(),
      storage: storageWithAnswer(null, write),
      sessionId: 's1',
    });

    expect(outcome.status).toBe('done');
    expect(write).toHaveBeenCalledTimes(1);
    const [cacheKey, text] = write.mock.calls[0] as unknown as [
      string,
      string,
    ];
    expect(cacheKey).toContain('reader-paragraph');
    expect(cacheKey).toContain(PARAGRAPH);
    expect(text).toBe('Các cuộc đàm phán khí hậu tiếp tục hôm nay.');
  });

  it('serves the live translation when the answer cache fails', async () => {
    const outcome = await translateArticleParagraph({
      text: PARAGRAPH,
      settings: baseSettings(),
      storage: {
        getAiKey: vi.fn(async () => 'test-key'),
        getAiAnswer: vi.fn(async () => {
          throw new Error('read failed');
        }),
        putAiAnswer: vi.fn(async () => {
          throw new Error('write failed');
        }),
      },
      sessionId: 's1',
    });

    expect(outcome).toEqual({
      status: 'done',
      text: 'Các cuộc đàm phán khí hậu tiếp tục hôm nay.',
    });
  });

  it('keeps explanation and paragraph-translation identities apart', () => {
    const parts = {
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      effort: '',
      baseUrl: 'https://example.test/v1',
      text: PARAGRAPH,
    };
    const paragraphKey = articleParagraphAnswerKey(parts);
    // The shared identity puts the answer family in the kind slot, so
    // two families can never reuse each other's answer for the same
    // provider/model/text.
    expect(paragraphKey.split('\u0000')[4]).toBe('reader-paragraph');
    expect(sentenceExplanationCacheKey(parts).split('\u0000')[4]).toBe(
      'explain',
    );
    expect(paragraphKey).toContain(parts.model);
    expect(paragraphKey).toContain(PARAGRAPH);
    expect(paragraphKey).not.toBe(sentenceExplanationCacheKey(parts));
  });
});

describe('createArticleParagraphCache', () => {
  it('serves the same index+text, misses on changed text, and clears on demand', () => {
    const cache = createArticleParagraphCache();
    cache.set(1, 'Alpha text.', 'Bản dịch alpha.');
    expect(cache.get(1, 'Alpha text.')).toBe('Bản dịch alpha.');
    expect(cache.get(1, 'Changed text.')).toBeUndefined();
    expect(cache.get(2, 'Alpha text.')).toBeUndefined();

    cache.clear();
    expect(cache.get(1, 'Alpha text.')).toBeUndefined();
  });
});
