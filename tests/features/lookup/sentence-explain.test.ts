/**
 * Panel sentence explanation transport (#236): one-shot BYOK call
 * behind the "Giải thích câu này" offer card. Unconfigured AI and
 * non-sentence text make ZERO network calls (and non-sentence text
 * does not even read the config); a configured call sends exactly
 * the selected sentence through the shared prompt.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  requestSentenceExplanation,
  type SentenceExplanationCompleteFn,
} from '@/features/lookup/sentence-explain';
import type { AiConfig } from '@/features/ai/hooks/useAiConfig';
import { OPENCODE_GO_PROVIDER, manualAiModel } from '@/lib/ai';
import { clearSentenceExplanationCache } from '@/lib/sentence-explain';

beforeEach(() => {
  clearSentenceExplanationCache();
});

const SENTENCE = 'Climate talks resume today in the capital.';
const MODEL = manualAiModel(OPENCODE_GO_PROVIDER, 'model')!;

function aiConfig(
  overrides: Partial<AiConfig> = {},
): AiConfig {
  return {
    sessionId: 'session-1',
    providerLabel: OPENCODE_GO_PROVIDER.label,
    revision: 1,
    probeConfigured: async () => true,
    getRequestConfig: async () => ({
      provider: OPENCODE_GO_PROVIDER,
      model: MODEL,
      effort: 'low',
      apiKey: 'test-key',
    }),
    ...overrides,
  };
}

describe('requestSentenceExplanation gating', () => {
  it('unconfigured AI: unavailable with the configured-AI copy, complete never called', async () => {
    const completeFn: SentenceExplanationCompleteFn = vi.fn(async () => {
      throw new Error('must not be called');
    });
    const outcome = await requestSentenceExplanation({
      ai: aiConfig({ getRequestConfig: async () => null }),
      text: SENTENCE,
      completeFn,
    });
    expect(outcome.status).toBe('unavailable');
    if (outcome.status === 'unavailable') {
      expect(outcome.reason).toContain('Chưa cấu hình');
    }
    expect(completeFn).not.toHaveBeenCalled();
  });

  it('non-sentence text: unavailable without even reading the config', async () => {
    const getRequestConfig = vi.fn(async () => ({
      provider: OPENCODE_GO_PROVIDER,
      model: MODEL,
      effort: '',
      apiKey: 'test-key',
    }));
    const completeFn: SentenceExplanationCompleteFn = vi.fn(async () => {
      throw new Error('must not be called');
    });
    const outcome = await requestSentenceExplanation({
      ai: aiConfig({ getRequestConfig }),
      text: 'climate',
      completeFn,
    });
    expect(outcome.status).toBe('unavailable');
    expect(getRequestConfig).not.toHaveBeenCalled();
    expect(completeFn).not.toHaveBeenCalled();
  });
});

describe('requestSentenceExplanation call', () => {
  it('sends exactly the normalized sentence with the shared prompt and returns the normalized answer', async () => {
    const completeFn: SentenceExplanationCompleteFn = vi.fn(async () => ({
      text: '  Nghĩa: đàm phán khí hậu tiếp tục hôm nay.  ',
    }));
    const outcome = await requestSentenceExplanation({
      ai: aiConfig(),
      text: '  Climate   talks resume today in the capital. ',
      completeFn,
    });
    expect(outcome).toEqual({
      status: 'done',
      text: 'Nghĩa: đàm phán khí hậu tiếp tục hôm nay.',
    });
    expect(completeFn).toHaveBeenCalledTimes(1);
    const [provider, input] = (
      completeFn as unknown as { mock: { calls: unknown[][] } }
    ).mock.calls[0] as [unknown, Record<string, unknown>];
    expect(provider).toBe(OPENCODE_GO_PROVIDER);
    expect(input.apiKey).toBe('test-key');
    expect(input.effort).toBe('low');
    expect(input.sessionId).toBe('session-1');
    const messages = input.messages as { role: string; content: string }[];
    expect(messages).toHaveLength(2);
    expect(messages[0]?.role).toBe('system');
    expect(messages[0]?.content).toContain('ngữ pháp');
    expect(messages[1]).toEqual({ role: 'user', content: SENTENCE });
  });

  it('reuses an in-session answer for the same model identity + normalized text', async () => {
    const completeFn: SentenceExplanationCompleteFn = vi.fn(async () => ({
      text: 'Nghĩa: đàm phán khí hậu tiếp tục hôm nay.',
    }));
    const ai = aiConfig();

    const first = await requestSentenceExplanation({
      ai,
      text: SENTENCE,
      completeFn,
    });
    const second = await requestSentenceExplanation({
      ai,
      text: `  ${SENTENCE}  `,
      completeFn,
    });

    expect(first).toEqual(second);
    expect(completeFn).toHaveBeenCalledTimes(1);
  });

  it('does not reuse an answer for a different sentence', async () => {
    const completeFn: SentenceExplanationCompleteFn = vi.fn(async () => ({
      text: 'Nghĩa: một câu khác.',
    }));
    const ai = aiConfig();

    await requestSentenceExplanation({ ai, text: SENTENCE, completeFn });
    await requestSentenceExplanation({
      ai,
      text: 'The minister announced a new plan today.',
      completeFn,
    });

    expect(completeFn).toHaveBeenCalledTimes(2);
  });

  it('reads a persisted answer without calling the provider', async () => {
    const completeFn: SentenceExplanationCompleteFn = vi.fn(async () => ({
      text: 'must not be called',
    }));
    const read = vi.fn(async () => 'Nghĩa: bản lưu trên máy.');
    const outcome = await requestSentenceExplanation({
      ai: aiConfig(),
      text: SENTENCE,
      completeFn,
      cache: { read, write: vi.fn(async () => undefined) },
    });

    expect(outcome).toEqual({ status: 'done', text: 'Nghĩa: bản lưu trên máy.' });
    expect(read).toHaveBeenCalledTimes(1);
    expect(completeFn).not.toHaveBeenCalled();
  });

  it('persists a new answer under the model identity', async () => {
    const completeFn: SentenceExplanationCompleteFn = vi.fn(async () => ({
      text: 'Nghĩa: đàm phán khí hậu tiếp tục hôm nay.',
    }));
    const write = vi.fn(async () => undefined);
    await requestSentenceExplanation({
      ai: aiConfig(),
      text: SENTENCE,
      completeFn,
      cache: { read: vi.fn(async () => null), write },
    });

    expect(write).toHaveBeenCalledTimes(1);
    const [cacheKey, answer] = write.mock.calls[0] as unknown as [
      string,
      string,
    ];
    expect(cacheKey).toContain(MODEL.id);
    expect(cacheKey).toContain(SENTENCE);
    expect(answer).toBe('Nghĩa: đàm phán khí hậu tiếp tục hôm nay.');
  });

  it('serves the live answer when the persistent cache fails', async () => {
    const completeFn: SentenceExplanationCompleteFn = vi.fn(async () => ({
      text: 'Nghĩa: vẫn trả lời được.',
    }));
    const outcome = await requestSentenceExplanation({
      ai: aiConfig(),
      text: SENTENCE,
      completeFn,
      cache: {
        read: vi.fn(async () => {
          throw new Error('storage read failed');
        }),
        write: vi.fn(async () => {
          throw new Error('storage write failed');
        }),
      },
    });

    expect(outcome).toEqual({ status: 'done', text: 'Nghĩa: vẫn trả lời được.' });
    expect(completeFn).toHaveBeenCalledTimes(1);
  });

  it('maps a provider failure to the failed outcome with copy', async () => {
    const completeFn: SentenceExplanationCompleteFn = vi.fn(async () => {
      throw new Error('socket hang up');
    });
    const outcome = await requestSentenceExplanation({
      ai: aiConfig(),
      text: SENTENCE,
      completeFn,
    });
    expect(outcome.status).toBe('failed');
    if (outcome.status === 'failed') {
      expect(outcome.reason.length).toBeGreaterThan(0);
    }
  });

  it('passes the self-declared level into the system prompt', async () => {
    const completeFn: SentenceExplanationCompleteFn = vi.fn(async () => ({
      text: 'Nghĩa: đàm phán tiếp tục.',
    }));
    await requestSentenceExplanation({
      ai: aiConfig(),
      text: SENTENCE,
      level: 'b1',
      completeFn,
    });
    const input = (
      completeFn as unknown as { mock: { calls: unknown[][] } }
    ).mock.calls[0]?.[1] as {
      messages: { role: string; content: string }[];
    };
    expect(input.messages[0]?.content).toContain('B1');
  });

  it('"Giải thích khác" bypasses the cache and keeps the first cached answer', async () => {
    const completeFn: SentenceExplanationCompleteFn = vi
      .fn(async () => ({ text: 'Nghĩa: câu trả lời đầu.' }))
      .mockResolvedValueOnce({ text: 'Nghĩa: câu trả lời đầu.' })
      .mockResolvedValueOnce({ text: 'Nghĩa: câu trả lời khác.' });
    const read = vi.fn(async () => null as string | null);
    const write = vi.fn(async () => undefined);
    const ai = aiConfig();

    const first = await requestSentenceExplanation({
      ai,
      text: SENTENCE,
      completeFn,
      cache: { read, write },
    });
    expect(first).toEqual({ status: 'done', text: 'Nghĩa: câu trả lời đầu.' });
    expect(read).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledTimes(1);

    const again = await requestSentenceExplanation({
      ai,
      text: SENTENCE,
      again: true,
      completeFn,
      cache: { read, write },
    });
    expect(again).toEqual({ status: 'done', text: 'Nghĩa: câu trả lời khác.' });
    expect(read).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledTimes(1);
    expect(completeFn).toHaveBeenCalledTimes(2);

    const reopened = await requestSentenceExplanation({
      ai,
      text: SENTENCE,
      completeFn,
      cache: { read, write },
    });
    expect(reopened).toEqual({ status: 'done', text: 'Nghĩa: câu trả lời đầu.' });
    expect(completeFn).toHaveBeenCalledTimes(2);
  });

  it('cuts off a hung provider at the timeout budget instead of hanging', async () => {
    const completeFn: SentenceExplanationCompleteFn = vi.fn(
      () => new Promise<{ text: string }>(() => undefined),
    );
    const outcome = await requestSentenceExplanation({
      ai: aiConfig(),
      text: SENTENCE,
      completeFn,
      timeoutMs: 20,
    });
    expect(outcome.status).toBe('failed');
  });
});
