/**
 * Panel quiz transport (P2-3): one-shot BYOK call with only the viewed
 * sentences, 20s cutoff, parsed through the shared `lib/quiz` helpers.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  requestQuiz,
  type QuizCompleteFn,
} from '@/features/quiz/quiz';
import type { AiConfig } from '@/features/ai/hooks/useAiConfig';
import { OPENCODE_GO_PROVIDER, manualAiModel } from '@/lib/ai';

const MODEL = manualAiModel(OPENCODE_GO_PROVIDER, 'model')!;
const QUESTIONS = [
  {
    question: 'What happened today?',
    options: ['Talks resumed', 'It snowed', 'A game ended', 'Nobody came'],
    answer: 0,
  },
  {
    question: 'Where did it happen?',
    options: ['In the capital', 'At the beach', 'At school', 'At home'],
    answer: 0,
  },
  {
    question: 'How long will it last?',
    options: ['One hour', 'Two days', 'A week', 'A year'],
    answer: 1,
  },
];

function aiConfig(overrides: Partial<AiConfig> = {}): AiConfig {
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

describe('requestQuiz', () => {
  it('returns unavailable for empty sentences without reading config', async () => {
    const getRequestConfig = vi.fn();
    const outcome = await requestQuiz({
      ai: aiConfig({ getRequestConfig }),
      sentences: ['   '],
    });
    expect(outcome.status).toBe('unavailable');
    expect(getRequestConfig).not.toHaveBeenCalled();
  });

  it('unconfigured AI: unavailable and complete never called', async () => {
    const completeFn: QuizCompleteFn = vi.fn(async () => ({
      text: '[]',
    }));
    const outcome = await requestQuiz({
      ai: aiConfig({ getRequestConfig: async () => null }),
      sentences: ['One sentence.'],
      completeFn,
    });
    expect(outcome.status).toBe('unavailable');
    if (outcome.status === 'unavailable') {
      expect(outcome.reason).toContain('Chưa cấu hình');
    }
    expect(completeFn).not.toHaveBeenCalled();
  });

  it('sends only the viewed sentences (max five) and returns parsed questions', async () => {
    const completeFn: QuizCompleteFn = vi.fn(async () => ({
      text: JSON.stringify(QUESTIONS),
    }));
    const outcome = await requestQuiz({
      ai: aiConfig(),
      sentences: [' One. ', 'Two.', 'Three.', 'Four.', 'Five.', 'Six.'],
      completeFn,
      random: () => 0,
    });
    expect(outcome.status).toBe('done');
    if (outcome.status === 'done') {
      expect(new Set(outcome.questions.map((question) => question.answer)).size).toBe(3);
      outcome.questions.forEach((question, index) => {
        expect(question.question).toBe(QUESTIONS[index]!.question);
        expect(question.options[question.answer]).toBe(
          QUESTIONS[index]!.options[QUESTIONS[index]!.answer],
        );
      });
    }
    const [provider, input] = (
      completeFn as unknown as { mock: { calls: unknown[][] } }
    ).mock.calls[0] as [unknown, Record<string, unknown>];
    expect(provider).toBe(OPENCODE_GO_PROVIDER);
    expect(input.apiKey).toBe('test-key');
    const messages = input.messages as { role: string; content: string }[];
    expect(messages[1]?.content).toBe('One.\nTwo.\nThree.\nFour.\nFive.');
  });

  it('returns failed copy for malformed JSON and provider failures', async () => {
    const malformed = await requestQuiz({
      ai: aiConfig(),
      sentences: ['One.'],
      completeFn: vi.fn(async () => ({ text: 'not json' })),
    });
    expect(malformed.status).toBe('failed');

    const failed = await requestQuiz({
      ai: aiConfig(),
      sentences: ['One.'],
      completeFn: vi.fn(async () => {
        throw new Error('socket hang up');
      }),
    });
    expect(failed.status).toBe('failed');
  });

  it('times out a hung provider at the budget', async () => {
    const outcome = await requestQuiz({
      ai: aiConfig(),
      sentences: ['One.'],
      completeFn: vi.fn(() => new Promise<{ text: string }>(() => undefined)),
      timeoutMs: 20,
    });
    expect(outcome.status).toBe('failed');
  });
});
