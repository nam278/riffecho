// @vitest-environment happy-dom
/**
 * Quiz hiểu bài drawer/dialog (P2-3, owner 2027-01-02): the Xem footer
 * button opens it, the shared QuizPanel runs inside and closing resets
 * the round.
 */
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({ narrow: false }));
vi.mock('@/features/ai/hooks/useNarrowPanel', () => ({
  useNarrowPanel: () => env.narrow,
}));

import {
  QuizDialog,
  type QuizDialogProps,
} from '@/features/quiz/components/QuizDialog';
import type { QuizOutcome } from '@/lib/quiz';

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});

let root: Root | null = null;
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  env.narrow = false;
});

const QUESTIONS = [
  {
    question: 'What happened today?',
    options: ['Talks resumed', 'It snowed', 'A game ended', 'Nobody came'],
    answer: 1,
  },
  {
    question: 'Where did it happen?',
    options: ['In the capital', 'At the beach', 'At school', 'At home'],
    answer: 2,
  },
  {
    question: 'How long will it last?',
    options: ['One hour', 'Two days', 'A week', 'A year'],
    answer: 3,
  },
];

async function render(patch: Partial<QuizDialogProps> = {}) {
  const onOpenChange = vi.fn();
  const onAsk = vi.fn(
    async (): Promise<QuizOutcome> => ({
      status: 'done',
      questions: QUESTIONS,
    }),
  );
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await act(async () =>
    root!.render(
      createElement(QuizDialog, {
        open: true,
        onOpenChange,
        sentences: ['One sentence.', 'Two sentences.'],
        onAsk,
        ...patch,
      }),
    ),
  );
  const press = async (label: string) => {
    const buttons = [...document.querySelectorAll('button')];
    const node =
      buttons.find((candidate) => candidate.textContent?.trim() === label) ??
      buttons.find((candidate) => candidate.getAttribute('aria-label') === label);
    expect(node).toBeTruthy();
    await act(async () => node!.click());
  };
  return { onAsk, onOpenChange, press };
}

describe('QuizDialog', () => {
  it.each([
    ['drawer of a narrow panel', true],
    ['dialog of a wide panel', false],
  ])(
    'opens as the %s, asks for three questions and closes from Đóng',
    async (_name, narrow) => {
      env.narrow = narrow;
      const { onAsk, onOpenChange, press } = await render();

      expect(document.querySelector('[role="dialog"]')?.textContent).toContain(
        'Quiz hiểu bài',
      );
      expect(document.querySelector('[data-quiz]')).not.toBeNull();

      await press('Hỏi tôi 3 câu');
      expect(onAsk).toHaveBeenCalledWith([
        'One sentence.',
        'Two sentences.',
      ]);
      expect(document.body.textContent).toContain('What happened today?');
      expect(document.body.textContent).toContain('1. What happened today?');

      await press('Đóng');
      expect(onOpenChange).toHaveBeenCalledWith(false);
    },
  );

  it('starts a fresh round after the dialog was closed and reopened', async () => {
    const { onAsk, press } = await render();
    await press('Hỏi tôi 3 câu');
    expect(onAsk).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain('What happened today?');

    await act(async () =>
      root!.render(
        createElement(QuizDialog, {
          open: false,
          onOpenChange: () => undefined,
          sentences: ['One sentence.'],
          onAsk,
        }),
      ),
    );
    await act(async () =>
      root!.render(
        createElement(QuizDialog, {
          open: true,
          onOpenChange: () => undefined,
          sentences: ['One sentence.'],
          onAsk,
        }),
      ),
    );
    expect(document.body.textContent).not.toContain('What happened today?');
    expect(document.body.textContent).toContain('Hỏi tôi 3 câu');
  });
});
