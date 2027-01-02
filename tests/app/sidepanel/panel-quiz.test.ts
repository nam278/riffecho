// @vitest-environment happy-dom
/** The Quiz button in Xem's panel footer opens the QuizDialog. */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { PanelFooter } from '@/app/sidepanel/components/panel-footer';
import type { PanelController } from '@/app/sidepanel/use-panel-controller';
import { PRACTICE_MODE_CAPABILITIES } from '@/lib/modes';

beforeAll(() => {
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  document.body.innerHTML = '';
});

describe('PanelFooter quiz trigger', () => {
  it('shows Quiz beside the Xem hint when captions exist and opens the dialog', async () => {
    const setQuizOpen = vi.fn();
    const panel = {
      away: false,
      controlsDisabled: false,
      dictation: { complete: false, summary: { attempted: 0, total: 0 } },
      dictationGame: { enabled: false, profile: null, play: null },
      modeCapabilities: PRACTICE_MODE_CAPABILITIES.watch,
      recorder: { stage: 'idle' },
      setQuizOpen,
      view: {
        activeSegmentId: 'a',
        paused: false,
        segments: [
          { id: 'a', startMs: 0, endMs: 4_000, text: 'we went to the beach early' },
        ],
      },
      watchSegmentId: 'a',
    } as unknown as PanelController;
    const root = createRoot(document.body.appendChild(document.createElement('div')));
    await act(async () =>
      root.render(createElement(PanelFooter, { panel })),
    );

    const quiz = [...document.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Quiz',
    )!;
    expect(quiz).toBeTruthy();
    expect(quiz.getAttribute('aria-haspopup')).toBe('dialog');
    await act(async () => quiz.click());
    expect(setQuizOpen).toHaveBeenCalledWith(true);

    await act(async () => root.unmount());
  });
});
