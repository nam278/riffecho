// @vitest-environment happy-dom
/** The end of a Nghe chép video, below a queue longer than the panel. */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { DictationSummary } from '@/features/dictation/components/DictationSummary';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('the recap', () => {
  it('comes into view when it appears, and only then', async () => {
    const scrolled = vi.fn();
    HTMLElement.prototype.scrollIntoView = function (options) {
      scrolled(this.textContent, options);
    };
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    const show = (disabled: boolean) =>
      act(async () =>
        root.render(
          createElement(DictationSummary, {
            summary: {
              total: 3,
              attempted: 3,
              correct: 4,
              words: 6,
              near: 0,
              revealed: 0,
              skipped: 0,
            },
            disabled,
            onRestart: () => {},
          }),
        ),
      );

    await show(false);
    await show(true);

    expect(scrolled).toHaveBeenCalledTimes(1);
    expect(scrolled.mock.calls[0]![0]).toContain('Xong cả video');
    expect(scrolled.mock.calls[0]![1]).toEqual({ block: 'start' });
    await act(async () => root.unmount());
  });
});
