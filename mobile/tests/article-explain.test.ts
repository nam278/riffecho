/**
 * Sentence explanation on the original page (#222, mobile spec
 * §6.10): the pure sentence-like detector that routes a settled
 * selection away from the #220 lookup sheet, and the one-shot BYOK
 * call behind the "Giải thích câu này" affordance. The transport
 * seam is the same injected `completeFn` the article translation
 * tests use: unconfigured AI (and non-sentence text) makes ZERO
 * network calls, and a configured call sends exactly the selected
 * sentence — no article context, no history.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ nativeFetch: vi.fn() }));

vi.mock('@/platform/native-http', () => ({
  nativeFetch: mocks.nativeFetch,
}));

import {
  buildSentenceExplanationMessages,
  clearSentenceExplanationCache,
  explainArticleSentence,
  isSentenceLikeSelection,
  normalizeSentenceSelection,
  resolveSelectionRoute,
  type ArticleSentenceExplanationOutcome,
} from '@/state/article-explain';
import type { AiCompleteFn } from '@/state/ai-translation';
import { resetAiCatalogCache } from '@/state/ai-config';

const SENTENCE = 'Climate talks resume today in the capital.';

function aiSettings() {
  return {
    aiProvider: 'gemini' as const,
    aiModel: '',
    aiEffort: '',
    aiManualBaseUrl: '',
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

beforeEach(() => {
  vi.clearAllMocks();
  clearSentenceExplanationCache();
  resetAiCatalogCache();
  mocks.nativeFetch.mockImplementation(async () =>
    new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: 'Câu nói về đàm phán khí hậu tiếp tục hôm nay.',
            },
          },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ),
  );
});

afterEach(() => {
  vi.useRealTimers();
});

describe('isSentenceLikeSelection (pure detector, §6.10)', () => {
  it.each([
    ['Climate talks resume today.', true],
    ['Climate talks resume today in the capital.', true],
    ['Is the heavy rain falling outside tonight?', true],
    ['What a remarkable achievement for the whole team!', true],
    ['She said "we will win this match today."', true],
    ['The minister announced a new plan on Monday morning.', true],
    ['Thank you.', true],
    ['One two three.', true],
    ['Climate talks', true],
    ['Climate talks resume', true],
  ])('classifies %j as sentence-like=%s', (text, expected) => {
    expect(isSentenceLikeSelection(text)).toBe(expected);
  });

  it.each([
    ['climate', 'single word tap'],
    ['', 'empty selection'],
    ['   ', 'whitespace only'],
  ])('classifies %j as not sentence-like (%s)', (text) => {
    expect(isSentenceLikeSelection(text)).toBe(false);
  });

  it('ignores surrounding whitespace and internal punctuation when judging', () => {
    expect(
      isSentenceLikeSelection('  Dr. Lee said the results were   clear.  '),
    ).toBe(true);
  });
});

describe('resolveSelectionRoute (#236 Player transcript selections)', () => {
  const SENTENCE_LIKE = 'Climate talks resume today in the capital.';

  it('routes a sentence-like selection to explain only when AI is configured', () => {
    expect(
      resolveSelectionRoute({ text: SENTENCE_LIKE, aiConfigured: true }),
    ).toBe('explain');
    expect(
      resolveSelectionRoute({ text: SENTENCE_LIKE, aiConfigured: false }),
    ).toBe('lookup');
  });

  it('keeps single-word selections on lookup even when AI is configured', () => {
    for (const text of ['climate', 'Thanks.', 'hello']) {
      expect(resolveSelectionRoute({ text, aiConfigured: true })).toBe(
        'lookup',
      );
    }
  });
});

describe('normalizeSentenceSelection', () => {
  it('collapses whitespace, trims, and caps at the shared 500-char selection limit', () => {
    expect(normalizeSentenceSelection('  a  b\nc\t')).toBe('a b c');
    const long = 'word '.repeat(200);
    expect(normalizeSentenceSelection(long).length).toBe(500);
  });
});

describe('buildSentenceExplanationMessages', () => {
  it('asks for meaning plus notable grammar in exactly two messages', () => {
    const messages = buildSentenceExplanationMessages(SENTENCE);
    expect(messages).toHaveLength(2);
    expect(messages[0]?.role).toBe('system');
    expect(messages[0]?.content).toContain('nghĩa');
    expect(messages[0]?.content).toContain('ngữ pháp');
    expect(messages[1]?.role).toBe('user');
  });

  it('sends the selected sentence as the exact user payload', () => {
    const messages = buildSentenceExplanationMessages(
      '  Climate   talks resume today. ',
    );
    expect(messages[1]?.content).toBe('Climate talks resume today.');
  });
});

describe('explainArticleSentence gating: zero network when not applicable', () => {
  it('no AI key: unavailable with the configured-AI copy, complete never called', async () => {
    const completeFn: AiCompleteFn = vi.fn(async () => {
      throw new Error('must not be called');
    });
    const storage = storageWithKey(null);

    const outcome: ArticleSentenceExplanationOutcome =
      await explainArticleSentence({
        text: SENTENCE,
        settings: aiSettings(),
        storage,
        sessionId: 's1',
        completeFn,
      });

    expect(outcome.status).toBe('unavailable');
    if (outcome.status === 'unavailable') {
      expect(outcome.reason).toContain('Chưa cấu hình');
    }
    expect(completeFn).not.toHaveBeenCalled();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });

  it('non-sentence text: unavailable without even a key read or transport call', async () => {
    const completeFn: AiCompleteFn = vi.fn(async () => {
      throw new Error('must not be called');
    });
    const storage = storageWithKey('test-key');

    const outcome = await explainArticleSentence({
      text: 'climate',
      settings: aiSettings(),
      storage,
      sessionId: 's1',
      completeFn,
    });

    expect(outcome.status).toBe('unavailable');
    expect(storage.getAiKey).not.toHaveBeenCalled();
    expect(completeFn).not.toHaveBeenCalled();
    expect(mocks.nativeFetch).not.toHaveBeenCalled();
  });
});

describe('explainArticleSentence with AI configured', () => {
  it('reuses an in-session answer for the same model identity + normalized text', async () => {
    const completeFn: AiCompleteFn = vi.fn(async () => ({
      text: 'Nghĩa: đàm phán khí hậu tiếp tục hôm nay.',
      model: 'gemini-3.5-flash-lite',
      usage: null,
    }));
    const storage = storageWithKey('test-key');

    const first = await explainArticleSentence({
      text: SENTENCE,
      settings: aiSettings(),
      storage,
      sessionId: 's1',
      completeFn,
    });
    const second = await explainArticleSentence({
      text: `  ${SENTENCE}  `,
      settings: aiSettings(),
      storage,
      sessionId: 's1',
      completeFn,
    });

    expect(first).toEqual(second);
    expect(completeFn).toHaveBeenCalledTimes(1);
  });

  it('sends exactly the selected sentence (no context, no history) and returns the answer', async () => {
    const seen: Array<{ role: string; content: string }> = [];
    let calls = 0;
    const completeFn: AiCompleteFn = async (_provider, input) => {
      calls += 1;
      for (const message of input.messages) {
        seen.push({ role: message.role, content: message.content });
      }
      return {
        text: 'Nghĩa: đàm phán khí hậu tiếp tục hôm nay. Chú ý thì hiện tại tiếp diễn.',
        model: 'gemini-3.5-flash-lite',
        usage: null,
      };
    };
    const storage = storageWithKey('test-key');

    const outcome = await explainArticleSentence({
      text: `  ${SENTENCE}  `,
      settings: aiSettings(),
      storage,
      sessionId: 's1',
      completeFn,
    });

    expect(outcome).toEqual({
      status: 'done',
      text: 'Nghĩa: đàm phán khí hậu tiếp tục hôm nay. Chú ý thì hiện tại tiếp diễn.',
    });
    expect(calls).toBe(1);
    expect(seen).toHaveLength(2);
    expect(seen[1]).toEqual({ role: 'user', content: SENTENCE });
    // Nothing but the sentence leaves the device as user content: no
    // neighbouring article text can ride along in this payload.
    expect(seen[1]?.content).not.toContain('unrelated-front-door text');
  });

  it('strips a markdown fence from the answer', async () => {
    const completeFn: AiCompleteFn = async () => ({
      text: '```\nNghĩa của câu là đàm phán tiếp tục.\n```',
      model: 'gemini-3.5-flash-lite',
      usage: null,
    });

    const outcome = await explainArticleSentence({
      text: SENTENCE,
      settings: aiSettings(),
      storage: storageWithKey('test-key'),
      sessionId: 's1',
      completeFn,
    });

    expect(outcome).toEqual({
      status: 'done',
      text: 'Nghĩa của câu là đàm phán tiếp tục.',
    });
  });

  it('maps an empty answer to the existing empty-response AI copy', async () => {
    const completeFn: AiCompleteFn = async () => ({
      text: '   ',
      model: 'gemini-3.5-flash-lite',
      usage: null,
    });

    const outcome = await explainArticleSentence({
      text: SENTENCE,
      settings: aiSettings(),
      storage: storageWithKey('test-key'),
      sessionId: 's1',
      completeFn,
    });

    expect(outcome.status).toBe('failed');
    if (outcome.status !== 'done') {
      expect(outcome.reason).toContain('trả về nội dung rỗng');
    }
  });

  it('maps a provider failure to the existing AI failure copy', async () => {
    const completeFn: AiCompleteFn = async () => {
      throw new Error('socket boom');
    };

    const outcome = await explainArticleSentence({
      text: SENTENCE,
      settings: aiSettings(),
      storage: storageWithKey('test-key'),
      sessionId: 's1',
      completeFn,
    });

    expect(outcome.status).toBe('failed');
    if (outcome.status !== 'done') {
      expect(outcome.reason).toContain('Gemini');
      expect(outcome.reason).toContain('Thử lại');
    }
  });

  it('times out instead of hanging when the provider never answers', async () => {
    vi.useFakeTimers();
    let seenSignal: AbortSignal | undefined;
    const completeFn: AiCompleteFn = async (_provider, input) => {
      seenSignal = input.signal;
      return new Promise(() => undefined);
    };

    const outcomePromise = explainArticleSentence({
      text: SENTENCE,
      settings: aiSettings(),
      storage: storageWithKey('test-key'),
      sessionId: 's1',
      completeFn,
      timeoutMs: 1_000,
    });
    // Let the probe/resolve microtasks reach the transport call.
    await vi.advanceTimersByTimeAsync(0);
    expect(seenSignal).toBeDefined();

    await vi.advanceTimersByTimeAsync(1_000);
    const outcome = await outcomePromise;

    expect(outcome.status).toBe('failed');
    if (outcome.status !== 'done') {
      expect(outcome.reason).toContain('Không kết nối được tới');
      expect(outcome.reason).toContain('Kiểm tra mạng rồi thử lại');
    }
    expect(seenSignal?.aborted).toBe(true);
  });

  it('reuses a persisted answer without calling the provider', async () => {
    const completeFn: AiCompleteFn = vi.fn(async () => {
      throw new Error('must not be called');
    });
    const outcome = await explainArticleSentence({
      text: SENTENCE,
      settings: aiSettings(),
      storage: storageWithAnswer('Nghĩa: bản lưu trên máy.'),
      sessionId: 's1',
      completeFn,
    });

    expect(outcome).toEqual({ status: 'done', text: 'Nghĩa: bản lưu trên máy.' });
    expect(completeFn).not.toHaveBeenCalled();
  });

  it('persists a new answer under the resolved model identity', async () => {
    const write = vi.fn(async () => undefined);
    const outcome = await explainArticleSentence({
      text: SENTENCE,
      settings: aiSettings(),
      storage: storageWithAnswer(null, write),
      sessionId: 's1',
    });

    expect(outcome.status).toBe('done');
    expect(write).toHaveBeenCalledTimes(1);
    const [cacheKey, answer] = write.mock.calls[0] as unknown as [
      string,
      string,
    ];
    expect(cacheKey).toContain(SENTENCE);
    expect(answer).toBe('Câu nói về đàm phán khí hậu tiếp tục hôm nay.');
  });

  it('serves the live answer when the answer cache fails', async () => {
    const outcome = await explainArticleSentence({
      text: SENTENCE,
      settings: aiSettings(),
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
      text: 'Câu nói về đàm phán khí hậu tiếp tục hôm nay.',
    });
  });
});
