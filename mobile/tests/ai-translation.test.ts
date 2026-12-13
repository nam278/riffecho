import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  aiAutoFallbackHint,
  aiTranslationCacheKey,
  aiTranslationFailureCopy,
  buildAiTranslationBatchMessages,
  buildAiTranslationMessages,
  fnv1a,
  normalizeAiTranslation,
  parseAiTranslationBatch,
  readAiTranslationCache,
  requestAiTranslation,
  requestAiTranslationBatch,
  resetAiTranslationSessionCache,
  writeAiTranslationCache,
  type AiCompleteFn,
} from '@/state/ai-translation';
import {
  GEMINI_PROVIDER,
  staticAiModel,
  type AiCompletion,
} from '@riff/lib/ai';

const model = staticAiModel(GEMINI_PROVIDER, GEMINI_PROVIDER.staticModels![0]!);

function completion(text: string): AiCompletion {
  return { text, model: model.id, usage: null };
}

beforeEach(() => {
  resetAiTranslationSessionCache();
});

describe('messages', () => {
  it('single request carries context only when present', () => {
    const withContext = buildAiTranslationMessages('Hello world.', 'Prev one.');
    expect(withContext[0]?.role).toBe('system');
    expect(withContext[1]?.content).toContain('Câu trước (chỉ ngữ cảnh, không dịch):');
    expect(withContext[1]?.content).toContain('Hello world.');

    const bare = buildAiTranslationMessages('Hello world.');
    expect(bare[1]?.content).toBe('Hello world.');
  });

  it('single request carries the following sentence as context too', () => {
    const messages = buildAiTranslationMessages(
      'Hello world.',
      'Prev one.',
      'Next one.',
    );
    expect(messages[1]?.content).toContain(
      'Câu sau (chỉ ngữ cảnh, không dịch):\nNext one.',
    );
    expect(messages[1]?.content).toContain('Câu cần dịch:\nHello world.');
  });

  it('batch prompt numbers targets with their contexts', () => {
    const messages = buildAiTranslationBatchMessages([
      { text: 'One.', context: 'Zero.', contextAfter: 'Two.' },
      { text: 'Two.', context: 'One.', contextAfter: 'Three.' },
    ]);
    expect(messages[0]?.content).toContain('JSON array gồm 2 chuỗi');
    expect(messages[1]?.content).toContain('1.');
    expect(messages[1]?.content).toContain('Ngữ cảnh: Zero.');
    expect(messages[1]?.content).toContain('Ngữ cảnh sau: Two.');
    expect(messages[1]?.content).toContain('2.');
    expect(messages[1]?.content).toContain('Câu cần dịch: Two.');
    expect(messages[1]?.content).toContain('Ngữ cảnh sau: Three.');
  });
});

describe('parseAiTranslationBatch', () => {
  it('parses a strict array and a fenced array', () => {
    expect(parseAiTranslationBatch('["một", "hai"]', 2)).toEqual(['một', 'hai']);
    expect(parseAiTranslationBatch('```json\n["một", "hai"]\n```', 2)).toEqual([
      'một',
      'hai',
    ]);
  });

  it('rejects prose, wrong length, empty and non-string items', () => {
    expect(parseAiTranslationBatch('Dịch: ["một"]', 1)).toBeNull();
    expect(parseAiTranslationBatch('["một"]', 2)).toBeNull();
    expect(parseAiTranslationBatch('["một", ""]', 2)).toBeNull();
    expect(parseAiTranslationBatch('["một", 2]', 2)).toBeNull();
    expect(parseAiTranslationBatch('không phải json', 1)).toBeNull();
  });
});

describe('normalizeAiTranslation', () => {
  it('strips fences and whitespace', () => {
    expect(normalizeAiTranslation('  ```\nXin chào\n``` ')).toBe('Xin chào');
    expect(normalizeAiTranslation('  Xin chào  ')).toBe('Xin chào');
  });
});

describe('cache key', () => {
  it('is provider|model|effort|base|fnv(context NUL text), whitespace-normalised', () => {
    const key = aiTranslationCacheKey({
      providerId: 'gemini',
      modelId: 'gemini-3.5-flash-lite',
      effort: 'low',
      providerBaseUrl: 'https://example.com/v1',
      text: 'Hello   world.',
      context: 'Prev.',
    });
    expect(key).toBe(
      `gemini|gemini-3.5-flash-lite|low|https://example.com/v1|${fnv1a('Prev.\u0000Hello world.')}`,
    );
  });

  it('differs by context and by config', () => {
    const base = {
      providerId: 'gemini',
      modelId: 'm1',
      effort: 'low',
      text: 'Hello.',
      context: 'A.',
    };
    expect(aiTranslationCacheKey(base)).not.toBe(
      aiTranslationCacheKey({ ...base, context: 'B.' }),
    );
    expect(aiTranslationCacheKey(base)).not.toBe(
      aiTranslationCacheKey({ ...base, effort: 'high' }),
    );
    expect(aiTranslationCacheKey(base)).not.toBe(
      aiTranslationCacheKey({ ...base, providerBaseUrl: 'https://x/v1' }),
    );
    expect(aiTranslationCacheKey(base)).not.toBe(
      aiTranslationCacheKey({ ...base, contextAfter: 'Next.' }),
    );
    // Empty following context keeps the pre-existing key byte-identical.
    expect(aiTranslationCacheKey({ ...base, contextAfter: '' })).toBe(
      aiTranslationCacheKey(base),
    );
  });

  it('matches the known FNV-1a vector for empty input', () => {
    expect(fnv1a('')).toBe('811c9dc5');
  });
});

describe('failure copy', () => {
  it('not-configured points at Settings → AI', () => {
    expect(aiTranslationFailureCopy('not-configured', 'Google Gemini')).toContain(
      'Cài đặt → AI',
    );
  });

  it('auto fallback names YouTube as the source now showing', () => {
    expect(aiAutoFallbackHint('network', 'Google Gemini')).toContain(
      'Đang dùng bản dịch YouTube.',
    );
    expect(aiAutoFallbackHint('network', 'Google Gemini')).toContain(
      'Không kết nối được tới Google Gemini',
    );
  });
});

describe('requests', () => {
  it('single request returns cleaned translation + cache key', async () => {
    const completeFn: AiCompleteFn = vi.fn(async () =>
      completion('```\nXin chào\n```'),
    );
    const result = await requestAiTranslation(
      {
        provider: GEMINI_PROVIDER,
        model,
        effort: 'low',
        apiKey: 'k',
        sessionId: 's',
        text: 'Hello.',
        context: '',
      },
      completeFn,
    );
    expect(result.translation).toBe('Xin chào');
    expect(result.cacheKey).toContain('gemini|gemini-3.5-flash-lite|low|');
    expect(completeFn).toHaveBeenCalledTimes(1);
  });

  it('single request maps an empty completion to null translation', async () => {
    const completeFn: AiCompleteFn = async () => completion('  ');
    const result = await requestAiTranslation(
      {
        provider: GEMINI_PROVIDER,
        model,
        effort: '',
        apiKey: 'k',
        sessionId: 's',
        text: 'Hello.',
        context: '',
      },
      completeFn,
    );
    expect(result.translation).toBeNull();
  });

  it('batch request parses the array; empty targets short-circuit', async () => {
    const completeFn: AiCompleteFn = async () => completion('["một","hai"]');
    const batch = await requestAiTranslationBatch(
      {
        provider: GEMINI_PROVIDER,
        model,
        effort: '',
        apiKey: 'k',
        sessionId: 's',
        targets: [
          { text: 'One.', context: '' },
          { text: 'Two.', context: 'One.' },
        ],
      },
      completeFn,
    );
    expect(batch).toEqual(['một', 'hai']);
    await expect(
      requestAiTranslationBatch(
        {
          provider: GEMINI_PROVIDER,
          model,
          effort: '',
          apiKey: 'k',
          sessionId: 's',
          targets: [],
        },
        completeFn,
      ),
    ).resolves.toEqual([]);
  });
});

describe('session cache', () => {
  it('round-trips and resets', () => {
    writeAiTranslationCache('k', 'v');
    expect(readAiTranslationCache('k')).toBe('v');
    resetAiTranslationSessionCache();
    expect(readAiTranslationCache('k')).toBeUndefined();
  });
});
