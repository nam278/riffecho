import { beforeEach, describe, expect, it, vi } from 'vitest';

import { resetAiCatalogCache } from '@/state/ai-config';
import { askQuiz } from '@/state/quiz';
import type { AiCompleteFn } from '@/state/ai-translation';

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

const settings = {
  aiProvider: 'gemini' as const,
  aiModel: '',
  aiEffort: '',
  aiManualBaseUrl: '',
};

function storageWithKey(key: string | null) {
  return { getAiKey: vi.fn(async () => key) };
}

beforeEach(() => {
  resetAiCatalogCache();
});

describe('askQuiz (mobile, P2-3)', () => {
  it('unconfigured AI: unavailable and complete never called', async () => {
    const completeFn: AiCompleteFn = vi.fn(async () => {
      throw new Error('must not be called');
    });
    const outcome = await askQuiz({
      sentences: ['One sentence.'],
      settings,
      storage: storageWithKey(null),
      sessionId: 's1',
      completeFn,
    });
    expect(outcome.status).toBe('unavailable');
    if (outcome.status === 'unavailable') {
      expect(outcome.reason).toContain('Chưa cấu hình');
    }
    expect(completeFn).not.toHaveBeenCalled();
  });

  it('sends up to five sentences and returns parsed questions', async () => {
    const completeFn: AiCompleteFn = vi.fn(async () => ({
      text: JSON.stringify(QUESTIONS),
      model: 'gemini-3.5-flash-lite',
      usage: null,
    }));
    const outcome = await askQuiz({
      sentences: [' One. ', 'Two.', 'Three.', 'Four.', 'Five.', 'Six.'],
      settings,
      storage: storageWithKey('test-key'),
      sessionId: 's1',
      completeFn,
      random: () => 0,
    });
    expect(outcome.status).toBe('done');
    if (outcome.status === 'done') {
      expect(
        new Set(outcome.questions.map((question) => question.answer)).size,
      ).toBe(3);
      outcome.questions.forEach((question, index) => {
        expect(question.question).toBe(QUESTIONS[index]!.question);
        expect(question.options[question.answer]).toBe(
          QUESTIONS[index]!.options[QUESTIONS[index]!.answer],
        );
      });
    }
    const input = (
      completeFn as unknown as { mock: { calls: unknown[][] } }
    ).mock.calls[0]?.[1] as {
      apiKey: string;
      model: { id: string };
      messages: { role: string; content: string }[];
    };
    expect(input.apiKey).toBe('test-key');
    expect(input.model.id).toBe('gemini-3.5-flash-lite');
    expect(input.messages[1]?.content).toBe(
      'One.\nTwo.\nThree.\nFour.\nFive.',
    );
  });

  it('maps malformed JSON and provider failures to failed copy', async () => {
    const malformed = await askQuiz({
      sentences: ['One.'],
      settings,
      storage: storageWithKey('k'),
      sessionId: 's1',
      completeFn: vi.fn(async () => ({
        text: 'not json',
        model: 'gemini-3.5-flash-lite',
        usage: null,
      })),
    });
    expect(malformed.status).toBe('failed');

    const failed = await askQuiz({
      sentences: ['One.'],
      settings,
      storage: storageWithKey('k'),
      sessionId: 's1',
      completeFn: vi.fn(async () => {
        throw new Error('socket hang up');
      }),
    });
    expect(failed.status).toBe('failed');
  });
});
